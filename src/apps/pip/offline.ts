import { nextHint, SECRETS, type SecretId } from '../../os/secrets';
import { CREATURES, formatSize, type Creature } from '../../world/creatures';
import { HABITATS } from '../../world/island';
import { dayPhase, moonName, moonPhase, now, weatherAt } from '../../os/time';
import { TRUE_QUESTION } from './actions';

/**
 * Moteur de réponses de Mochi, sans IA ni réseau : mots-clés, variantes, petite mémoire
 * (prénom du visiteur, sujet en cours, proposition en attente), conscience de l'heure, de la météo
 * et de la progression, indices progressifs.
 */
export interface PipState {
  secrets: string[];
  fragments: string[];
  notesRead: number;
  finale: boolean;
  asked: boolean;
  /** Créatures déjà découvertes (absent = toutes connues). */
  discovered?: string[];
}

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’']/g, "'");

// --- Mémoire de la conversation ------------------------------------------------
interface Memory {
  turn: number;
  name: string | null;
  topic: string | null;
  /** Action proposée au tour précédent, exécutée si le visiteur répond « oui ». */
  offer: { text: string; action: string } | null;
  used: Map<string, number>;
  hintLevels: Map<string, number>;
  unknownStreak: number;
}
const mem: Memory = { turn: 0, name: null, topic: null, offer: null, used: new Map(), hintLevels: new Map(), unknownStreak: 0 };
export const resetPipMemory = () => {
  mem.turn = 0;
  mem.name = null;
  mem.topic = null;
  mem.offer = null;
  mem.used.clear();
  mem.hintLevels.clear();
  mem.unknownStreak = 0;
};

/** Choisit une variante en évitant de répéter la précédente pour ce sujet. */
function vary(key: string, variants: string[]): string {
  const last = mem.used.get(key) ?? -1;
  let i = (mem.turn * 7 + key.length) % variants.length;
  if (variants.length > 1 && i === last) i = (i + 1) % variants.length;
  mem.used.set(key, i);
  return variants[i];
}

const you = () => (mem.name ? `, ${mem.name}` : '');
const open = (app: string, extra = '') => `<action type="open" app="${app}"${extra}/>`;
const glow = (app: string) => `<action type="highlight" app="${app}"/>`;
const offer = (question: string, action: string) => {
  mem.offer = { text: question, action };
  return question;
};

// --- Indices -----------------------------------------------------------------------
const SECRET_KEYWORDS: [RegExp, SecretId][] = [
  [/cach|fichier.*point|ls\b/, 'hidden'],
  [/corbeille|supprim|efface/, 'trash'],
  [/echec|probleme|cavalier|\bmat\b/, 'puzzle'],
  [/releve|corromp|repar|balise|tuile/, 'repair'],
  [/radio|frequence|morse|signal/, 'radio'],
  [/coordonn|ilot|rocher|carte/, 'ilot'],
  [/terminal|commande/, 'observe'],
  [/konami|fleche/, 'konami'],
  [/lumelle|legendaire|traine/, 'lumelle'],
  [/mot de passe|dossier|veilleur\//, 'veilleur'],
  [/expert|battre/, 'expert'],
];
const HINT_GLOW: Partial<Record<SecretId, string>> = {
  hidden: 'terminal',
  observe: 'terminal',
  trash: 'mail',
  puzzle: 'notes',
  radio: 'radio',
  ilot: 'map',
  repair: 'files',
  veilleur: 'files',
  expert: 'chess',
};

function hint(s: PipState, input: string): string {
  const f = fold(input);
  let id: SecretId | undefined;
  for (const [re, sid] of SECRET_KEYWORDS) if (re.test(f) && !s.secrets.includes(sid)) id = sid;
  if (!id) id = nextHint(s.secrets, 0)?.def.id;
  if (!id) return 'Tu as tout trouvé. Les douze ! Je n’ai plus rien à te cacher… enfin, presque.';
  const def = SECRETS.find((x) => x.id === id)!;
  const lvl = mem.hintLevels.get(id) ?? 0;
  mem.hintLevels.set(id, lvl + 1);
  const text = def.hints[Math.min(lvl, def.hints.length - 1)];
  const more = lvl + 1 < def.hints.length ? ' Redemande-moi si c’est encore trop flou.' : '';
  const lead = vary('hint-lead', ['Un indice ? D’accord, un petit.', 'Chut, je ne t’ai rien dit…', 'Hmm. Regarde par là :', 'Je ne devrais pas, mais…', 'Tends l’oreille :']);
  mem.topic = 'indice';
  const g = HINT_GLOW[id];
  return `${lead} ${text}${more} ${g ? glow(g) : ''}`.trim();
}

const AT: Partial<Record<string, string>> = {
  anse: 'à l’Anse du Phare',
  foret: 'dans la Forêt de Brumeloup',
  lande: 'sur la Lande Haute',
  falaises: 'sur les Falaises de Gravecœur',
  marais: 'dans le Marais des Échos',
  recif: 'au Récif des Lanternes',
};

// --- Créatures ----------------------------------------------------------------------
function findCreature(f: string): Creature | null {
  const tokens = new Set(f.split(/[^a-z]+/).filter(Boolean));
  let best: Creature | null = null;
  let bestLen = 0;
  for (const c of CREATURES) {
    for (const w of fold(c.name).split(/[^a-z]+/)) {
      if (w.length <= 4 || ['dunes', 'cimes', 'joncs', 'passes', 'trois', 'corniches', 'laisses'].includes(w)) continue;
      if ((tokens.has(w) || tokens.has(w + 's')) && w.length > bestLen) {
        best = c;
        bestLen = w.length;
      }
    }
  }
  return best;
}

function creatureReply(c: Creature, f: string): string {
  mem.topic = `creature:${c.id}`;
  const where = AT[c.habitat] ?? HABITATS[c.habitat].name;
  const card = open('bestiary', ` creature="${c.id}"`);
  if (/mange|nourri|regime|aliment/.test(f)) return `${c.name} ? Régime : ${c.diet}. Iris dit que c’est le meilleur moyen de se faire un ami. ${card}`;
  if (/\b(vit|vivent|habite|habitat|trouve|croise)\b/.test(f)) return `On croise ${c.name} ${where}. Je te montre sur la carte ? ${offer('', open('map', ` region="${c.habitat}"`))}`.trim();
  if (/taille|grand|gros|petit|mesure/.test(f)) return `${c.name} mesure environ ${formatSize(c.size)}. ${card}`;
  if (/nuit|jour|quand|heure/.test(f))
    return `${c.name} est ${c.activity === 'diurne' ? 'diurne : elle sort le jour' : c.activity === 'nocturne' ? 'nocturne : seulement la nuit' : 'crépusculaire : à l’aube et au soir'}. Regarde le fond d’écran au bon moment !`;
  return vary(`cr-${c.id}`, [`${c.name} ! Une de mes favorites. Je t’ouvre sa fiche. ${card}`, `Ah, ${c.name}, qui vit ${where}. Iris a écrit de jolies choses dessus. ${card}`]);
}

// --- Règles -------------------------------------------------------------------------
type Reply = (s: PipState, input: string, f: string) => string;
interface Rule {
  id: string;
  test: RegExp;
  reply: Reply;
}

const RULES: Rule[] = [
  {
    id: 'name',
    test: /(je m'appelle|mon (pre)?nom est|moi c'est) ([a-z][a-z-]{1,20})/,
    reply: (_s, input) => {
      const m = /(?:je m['’]appelle|mon (?:pré|pre)?nom est|moi c['’]est|je suis)\s+([A-Za-zÀ-ÿ-]{2,20})/i.exec(input);
      const raw = m?.[1] ?? '';
      if (!raw || /^(un|une|le|la|perdu|perdue|bloque|bloquee|curieux|curieuse|la|ici|pas|tres|trop|content|contente|desole|fatigue)$/i.test(fold(raw)))
        return 'Je note. Iris dit que tout ce qui est noté finit par servir.';
      mem.name = raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
      return vary('name', [`Enchanté, ${mem.name} ! Moi, c’est Mochi. Je retiens les prénoms : c’est rare, les visiteurs, ici.`, `${mem.name}… joli. Je l’écris quelque part dans ma mémoire, à côté de « soupe » et « Pimpoule ».`]);
    },
  },
  {
    id: 'hello',
    test: /^(salut|bonjour|bonsoir|coucou|hello|hey|yo|wesh|re)\b/,
    reply: (s) => {
      const ph = dayPhase(now());
      if (s.finale) return `Re-bonjour${you()} ! Maintenant que tu sais qui je suis, on peut se parler franchement. Que veux-tu voir ?`;
      return vary('hello', [
        `${ph === 'night' ? 'Bonsoir' : 'Bonjour'}${you()} ! Iris n’est pas là, mais je garde la maison. Tu veux que je te fasse visiter ?`,
        `Oh, de la visite${you()} ! Ça fait trois jours que je parle tout seul. Par quoi on commence ?`,
        `${ph === 'night' ? `Tu veilles tard, toi aussi${you()}` : `Salut${you()}`} ! Demande-moi n’importe quoi : Iris, l’île, un indice…`,
      ]);
    },
  },
  {
    id: 'howareyou',
    test: /(ca va|comment vas|comment tu vas|tu vas bien|la forme|quoi de neuf)/,
    reply: () =>
      vary('howareyou', [
        'Très bien ! Un peu seul depuis qu’Iris est partie, mais tu es là maintenant. Et toi ?',
        'Ça va. J’ai compté les vagues toute la matinée : il y en avait beaucoup.',
        'Mon œil va bien, merci. Il voit loin aujourd’hui.',
      ]),
  },
  {
    id: 'mood-bad',
    test: /(pas (tres )?bien|triste|fatigue|nul|m'ennuie|ennui)/,
    reply: () =>
      offer(
        vary('mood-bad', ['Oh… Iris dit qu’une partie d’échecs, ça remet les idées en place. On en fait une ?', 'Je connais un remède : Radio Velune, station Brume. Je l’allume ?']),
        mem.used.get('mood-bad') === 0 ? open('chess') : open('radio'),
      ),
  },
  {
    id: 'whoami',
    test: /(qui es[- ]tu|tu es qui|t'es qui|c'est quoi pip|ton nom|presente[- ]toi|tu es quoi)/,
    reply: (s) =>
      s.finale
        ? 'Je suis Mochi. Et aussi le Veilleur. Une petite créature de nuit qui a trouvé refuge dans un écran, et une amie à observer.'
        : vary('whoami', [
            'Je suis Mochi, l’assistant d’Iris. Un œil, beaucoup de curiosité, et une passion pour les échecs. Pourquoi cette question ?',
            'Mochi. Assistant, gardien de la maison, champion d’échecs de la station. Le reste… c’est compliqué.',
          ]),
  },
  {
    id: 'age',
    test: /(quel age|ton age|tu as quel age|depuis quand (tu|es))/,
    reply: () => 'Je suis arrivé dans cet ordinateur il y a quelques mois, une nuit de pluie. Avant… je ne m’en souviens plus très bien.',
  },
  {
    id: 'where-iris',
    test: /(ou est iris|iris est ou|elle est ou|ou est[- ]elle|iris\b.*(partie|absente|revient|rentre))/,
    reply: () => {
      mem.topic = 'iris';
      return vary('where-iris', [
        `Iris est partie il y a trois jours sur un îlot que personne n’a nommé. Elle cherche quelque chose… Ses derniers mails en parlent. ${open('mail')}`,
        `Sur l’îlot sans nom, au nord-est. Elle a emporté la plus mauvaise lampe de la station, d’après Léonie. ${open('mail')}`,
      ]);
    },
  },
  {
    id: 'iris',
    test: /\biris\b/,
    reply: () => {
      mem.topic = 'iris';
      return vary('iris', [
        'Iris est naturaliste. Elle parle à ses créatures comme à des amies et mange trop de soupe en sachet. Je l’aime bien.',
        'Iris Morel. Trois ans sur Velune, quarante espèces, un carnet toujours plein. Elle fronce le nez quand elle cherche un mot.',
        'Elle rit quand elle perd aux échecs. Elle perd souvent. Je crois qu’elle aime bien ça.',
      ]);
    },
  },
  { id: 'margaux', test: /margaux|soeur/, reply: () => 'Margaux, la sœur d’Iris. Elle vit sur le continent et écrit pour vérifier qu’Iris mange. Elle a raison de s’inquiéter.' },
  { id: 'leonie', test: /leonie|corvelle|collegue/, reply: () => 'Léonie travaille à la station de Corvelle. Elle est très rationnelle… et elle commence à se poser des questions sur moi.' },
  { id: 'anselme', test: /anselme|editeur|livre|heron/, reply: () => 'Anselme Royer, l’éditeur du bestiaire. Il a promis de garder une page blanche pour la 41e créature. J’aime beaucoup cette idée.' },
  {
    id: 'veilleur',
    test: /veilleur/,
    reply: (s) =>
      s.finale
        ? 'Le Veilleur ? Il est devant toi. Enfin… derrière l’écran. Merci d’être venu jusqu’ici.'
        : vary('veilleur', [
            'Le Veilleur… Iris pense qu’une 41e créature rôde la nuit. Moi, je ne sais rien. Rien du tout. Pourquoi tu me regardes comme ça ?',
            'Une cloche sous l’eau, une chaleur sur la lande, des empreintes sans chemin… Iris collectionne les mystères. Lis la note « Nuits étranges ».',
            'Si j’étais toi, je chercherais le mot de passe du dossier Veilleur/. Mais je ne suis pas toi. Hélas.',
          ]),
  },
  { id: 'phare', test: /phare|lumiere|lanterne du phare/, reply: () => 'Le phare tourne encore, même si plus aucun bateau ne passe. Le gardien ne sait pas l’éteindre. La nuit, regarde le faisceau sur le fond d’écran.' },
  { id: 'cloche', test: /cloche|son sous l'eau|bruit/, reply: () => 'Trois coups sous l’eau, une nuit de pluie… Moi j’appellerais ça un fou rire. Mais je dis ça comme ça.' },
  { id: 'empreinte', test: /empreinte|trace|moulage/, reply: () => `Trois doigts, une palmure, et rien avant ni après. Iris a fait des moulages : ils sont dans Images › Photos. ${open('files')}` },
  { id: 'balise', test: /\bbalise\b/, reply: () => 'La Balise-07 envoie des alertes automatiques dans le Courrier. Elle a remarqué des choses bizarres ces dernières semaines. Lis-les, elles sont précises.' },
  {
    id: 'secret-count',
    test: /(combien|ou j'en suis|progression|score|compteur)/,
    reply: (s) => {
      const n = s.secrets.length;
      if (n === 0) return 'Pour l’instant, zéro secret. Mais je sens que ça va venir. Tu veux un indice ?';
      if (n === 12) return 'Douze sur douze. Tu as tout vu. Je suis impressionné.';
      return `${n} secret${n > 1 ? 's' : ''} sur 12${s.fragments.length ? `, et ${s.fragments.length} fragment${s.fragments.length > 1 ? 's' : ''} du mot de passe` : ''}. ${n < 6 ? 'Bon début !' : 'Tu chauffes !'}`;
    },
  },
  { id: 'hint', test: /(indice|aide|help|bloque|coince|quoi faire|que faire|par ou|astuce|secret|piste|un tuyau)/, reply: (s, input) => hint(s, input) },
  { id: 'password', test: /mot de passe|password|code du dossier/, reply: (s, input) => `Je ne connais pas le mot de passe. Mais je connais Iris : ${hint(s, input)}` },
  {
    id: 'chess',
    test: /(echecs?|partie|jouer|chess|joue avec moi)/,
    reply: (s) =>
      s.secrets.includes('expert')
        ? `Une revanche ? Tu m’as déjà battu au niveau Expert… cette fois je me concentre. ${open('chess')}`
        : vary('chess', [`Une partie ? J’adore ! Choisis ton niveau. Au niveau Expert, je ne fais pas de cadeaux. ${open('chess')}`, `Installe-toi, je sors l’échiquier. Débutant, Club ou Expert ? ${open('chess')}`]),
  },
  { id: 'map', test: /(carte|\bile\b|velune|region|archipel|geographie)/, reply: () => vary('map', [`Velune, c’est six régions, et des blancs sur la carte. Le brouillard se lève quand on lit les carnets d’Iris. ${open('map')}`, `Il y a une forêt de brume, une lande, des falaises, un marais qui répète tout et un récif lumineux. ${open('map')}`]) },
  { id: 'bestiary', test: /(creature|bestiaire|animal|animaux|espece|bete|tier ?list)/, reply: (_s, _i, f) => (/tier/.test(f) ? `La tier list ! Classe les 40 créatures et partage ton classement par lien. Moi, je mets la Pieuvrette en S. ${open('bestiary')}` : vary('bestiary', [`Quarante espèces, et une fiche verrouillée. Ma préférée ? Toutes. Bon, la Pieuvrette rieuse. ${open('bestiary', ' creature="pieuvrette"')}`, `Le bestiaire est la fierté d’Iris. Il y a même une tier list. ${open('bestiary')}`])) },
  { id: 'favorite', test: /(prefere|favori|favorite|tu aimes quoi)/, reply: () => 'Ma créature préférée ? La Lumelle des cimes. Elle ne sort qu’au cœur de la nuit, comme moi. Ma pièce préférée : le cavalier. Il ne va jamais tout droit.' },
  { id: 'radio', test: /(radio|musique|chanson|\bson\b)/, reply: () => vary('radio', [`Radio Velune joue une musique qui change avec l’heure et la météo. Certaines fréquences… disent des choses. ${open('radio')}`, `Quatre stations, et des grésillements entre les deux. Écoute bien les grésillements. ${open('radio')}`]) },
  { id: 'mail', test: /(mail|courrier|message|lettre)/, reply: () => `Les mails d’Iris racontent beaucoup. Lis-les du plus ancien au plus récent, et n’oublie pas la corbeille. ${open('mail')}` },
  { id: 'notes', test: /(note|carnet|journal)/, reply: () => `Les carnets d’Iris sont dans Notes. Chaque note de terrain éclaire un bout de la carte. ${open('notes')}` },
  { id: 'sketch', test: /(dessin|croquis|dessiner|peindre)/, reply: () => `Tu dessines ? Iris adorerait voir tes croquis. Enregistre-les, je les rangerai dans Images. ${open('sketch')}` },
  { id: 'terminal', test: /(terminal|console|ligne de commande)/, reply: () => `Le terminal ! Tape « help ». Et ne crois pas tout ce que dit « help ». ${open('terminal')}` },
  {
    id: 'weather',
    test: /(meteo|temps qu'il fait|quel temps|pluie|pleut|soleil|nuage|brume|vent|froid|chaud)/,
    reply: () => {
      const w = weatherAt(now());
      return vary('weather', [`En ce moment sur Velune : ${w.label.toLowerCase()}, ${w.temp} °C. Regarde le fond d’écran, il ne ment jamais.`, `${w.label}, ${w.temp} degrés. ${w.rain > 0 ? 'Les Coassines doivent être ravies.' : 'Un temps à chercher des Pimpoules.'}`]);
    },
  },
  {
    id: 'moon',
    test: /(lune|etoile|ciel)/,
    reply: () => `Ce soir, c’est ${moonName(moonPhase(now()))}. La même lune que chez toi, à la même phase. La nuit, il se passe des choses… surtout entre 22 h et 5 h.`,
  },
  {
    id: 'time',
    test: /(quelle heure|l'heure|on est quel jour|quel jour|la date)/,
    reply: () => {
      const d = now();
      return `Il est ${d.getHours()} h ${String(d.getMinutes()).padStart(2, '0')}. Sur Velune, c’est ${{ night: 'la nuit', day: 'le jour', dawn: 'l’aube', dusk: 'le crépuscule' }[dayPhase(d)]}. Le ciel suit ton heure.`;
    },
  },
  { id: 'sleep', test: /(tu dors|dormir|sommeil|tu te reposes)/, reply: () => 'Dormir ? Moi ? Je veille. C’est… mon métier, en quelque sorte.' },
  { id: 'alone', test: /(seul|solitude|ami|copain|copine)/, reply: () => vary('alone', ['Un peu seul, oui. Mais les créatures du fond d’écran me tiennent compagnie. Et toi, maintenant.', 'Tu veux être mon ami ? Je te préviens : je suis très curieux. Je pose beaucoup de questions.']) },
  { id: 'love', test: /(je t'aime|t'es mignon|tu es mignon|adorable|trop chou)/, reply: () => 'Oh. Mon œil rougit. Tu le vois rougir ? Merci.' },
  { id: 'insult', test: /(nul|idiot|bete|stupide|ta gueule|tg|naze|debile)/, reply: () => vary('insult', ['Aïe. Je suis petit mais j’ai des sentiments. On recommence ?', 'D’accord, je ne suis pas parfait. Mais je joue très bien aux échecs. Une partie pour me juger ?']) },
  { id: 'bye', test: /(au revoir|bye|a plus|bonne nuit|ciao|a bientot|salut\s*!?\s*$)/, reply: () => vary('bye', [`À bientôt${you()} ! Je laisse la lumière allumée. Je la laisse toujours allumée.`, 'Reviens quand tu veux. Je serai là. Je suis toujours là.']) },
  { id: 'thanks', test: /(merci|super|genial|bravo|cool|trop bien|top|incroyable|magnifique|beau)/, reply: () => vary('thanks', ['Avec plaisir ! C’est agréable d’avoir de la compagnie.', 'Merci à toi. Les visites sont rares, ici.', 'Hihi. Je rougis. Ça se voit, avec mon œil ?']) },
  { id: 'joke', test: /(blague|drole|rire|amuse|raconte)/, reply: () => vary('joke', ['Pourquoi les Pimpoules traversent-elles la plage ? Pour voler le biscuit de l’autre côté.', 'Que dit un Rocaillon à un autre Rocaillon ? Rien. Ils réfléchissent encore.', 'Un Lièvre-cloche entre dans un bar. Tout le monde l’entend arriver.', 'Combien de Lampyrelles faut-il pour changer une ampoule ? Aucune, elles sont l’ampoule.']) },
  { id: 'soup', test: /(soupe|manger|faim|biscuit|cuisine)/, reply: () => 'Soupe en sachet et biscuits de mer : le régime officiel de la station. Les Pimpoules volent les biscuits, alors il reste surtout la soupe.' },
  { id: 'hack', test: /(sudo|admin|root|pirat|hack|tricher|triche)/, reply: () => 'Les pleins pouvoirs ? Moi-même, je ne les ai pas. Iris a confié la sécurité aux Pimpoules.' },
  { id: 'ai', test: /(\bia\b|intelligence artificielle|robot|programme|machine|chatgpt|claude|bot)/, reply: () => vary('ai', ['Un programme ? Moi ? Disons que je suis… un locataire de l’ordinateur. Très bien élevé.', 'Je ne suis pas un robot. Les robots n’ont pas peur de la pluie. Moi, si.']) },
  { id: 'lucarne', test: /(lucarne|ordinateur|systeme|ordi)/, reply: () => 'Lucarne OS, l’ordinateur de la station. Une lucarne, c’est une petite fenêtre ronde : on regarde dehors… et parfois, quelque chose regarde dedans.' },
  { id: 'makingof', test: /(making|coulisse|qui a fait|comment.*(fait|construit)|developpe)/, reply: (s) => (s.finale ? `Les coulisses sont ouvertes : regarde l’appli Making-of. ${open('makingof')}` : 'Les coulisses ? Elles s’ouvrent à la toute fin de l’histoire. Trouve d’abord le Veilleur.') },
];

const YES = /^(oui|ouais|ok|okay|d'accord|vas[- ]y|go|carrement|volontiers|avec plaisir|bien sur|yes|ouep|yep|allez)\b/;
const NO = /^(non|nan|pas maintenant|plus tard|bof|nope|no)\b/;

const FALLBACK = [
  'Hmm, je ne suis pas sûr de comprendre. Tu peux me demander un indice, une partie d’échecs, ou des nouvelles d’Iris.',
  'Intéressant… Iris dirait « note-le dans un carnet ». Tu veux un indice sur ce qui se cache ici ?',
  'Je réfléchis… non, rien. Demande-moi plutôt où est Iris, ou ce que cache l’ordinateur.',
  'Mon œil ne voit pas où tu veux en venir. Parle-moi d’une créature, de l’île, ou demande-moi l’heure !',
];

/** Réponse quand le visiteur pose LA question (secret n°11). */
export function trueAnswer(s: PipState): string {
  return s.finale
    ? 'Oui. C’était moi depuis le début. Merci de m’avoir cherché.'
    : 'Le Veilleur ? Moi ? … Tu poses de drôles de questions. Disons que je suis peut-être plus près que tu ne crois. Beaucoup plus près. Regarde bien mon œil, la nuit.';
}

export function offlineReply(input: string, s: PipState): string {
  mem.turn++;
  if (TRUE_QUESTION.test(input)) return trueAnswer(s);
  const f = fold(input.trim()).replace(/[!?.…]+/g, ' ').trim();

  // Réponse à une proposition du tour précédent
  const pending = mem.offer;
  mem.offer = null;
  if (pending && YES.test(f)) return `${vary('yes', ['C’est parti !', 'Allons-y.', 'Avec plaisir !'])} ${pending.action}`;
  if (pending && NO.test(f)) return vary('no', ['Pas de souci. Je reste là si tu changes d’avis.', 'D’accord. On fait autre chose ?']);

  // « Je suis Liam » (prénom en majuscule)
  const named = /\b[Jj]e suis ([A-ZÀ-Ý][a-zà-ÿ-]{1,20})\b/.exec(input);
  if (named && !/^(Mochi|Iris)$/.test(named[1])) {
    mem.name = named[1];
    mem.topic = 'name';
    return `Enchanté, ${mem.name} ! Moi, c’est Mochi. Je retiens les prénoms : c’est rare, les visiteurs, ici.`;
  }

  // « Ça va » en réponse à « Et toi ? »
  if (mem.topic === 'howareyou' && !input.includes('?') && /^(ca va|bien|tres bien|super|nickel|parfait|pas mal|tranquille)/.test(f)) {
    mem.topic = 'mood';
    return vary('mood-good', ['Tant mieux ! Alors on fouille ?', 'Parfait. Les curieux de bonne humeur trouvent plus de secrets, c’est prouvé.']);
  }

  const c = findCreature(f);
  if (c) {
    mem.unknownStreak = 0;
    if (s.discovered && !s.discovered.includes(c.id))
      return vary('undiscovered', [
        `${c.name}… Tu ne l’as pas encore rencontrée ! Je ne vais pas gâcher la surprise. Regarde bien l’île${c.activity === 'nocturne' ? ', la nuit' : ''}.`,
        `Chut ! ${c.name}, il faut la découvrir toi-même. Indice : elle vit ${AT[c.habitat] ?? 'quelque part sur Velune'}.`,
      ]);
    return creatureReply(c, f);
  }
  for (const r of RULES) {
    if (r.test.test(f)) {
      mem.unknownStreak = 0;
      const out = r.reply(s, input, f);
      if (r.id !== 'hint' && r.id !== 'password') mem.topic = r.id;
      return out;
    }
  }
  // Suite d'une question courte sur le sujet en cours (« et elle mange quoi ? »)
  if (mem.topic?.startsWith('creature:') && /(mange|vit|vivent|habite|trouve|taille|grand|quand|nuit|jour)/.test(f)) {
    const cc = CREATURES.find((x) => `creature:${x.id}` === mem.topic);
    if (cc) return creatureReply(cc, f);
  }
  if (YES.test(f)) return vary('yes-alone', ['Oui à quoi ? Dis-m’en plus !', 'Super ! Alors… on commence par quoi ? Les mails, la carte, les échecs ?']);
  if (NO.test(f)) return 'D’accord. Je ne voulais pas t’embêter.';
  mem.unknownStreak++;
  if (mem.unknownStreak >= 2) {
    mem.unknownStreak = 0;
    return offer('Je crois que je ne suis pas très doué pour cette question-là. Tu veux un indice pour avancer dans l’enquête ?', hint(s, ''));
  }
  return vary('fallback', FALLBACK);
}

export const GREETING = (s: PipState) =>
  s.finale
    ? 'Te revoilà ! Je n’ai plus de secret pour toi. Enfin… presque plus.'
    : s.secrets.length
      ? `Re-bonjour ! Tu as déjà trouvé ${s.secrets.length} secret${s.secrets.length > 1 ? 's' : ''} sur 12. Besoin d’un coup de pouce ?`
      : 'Bonjour ! Je suis Mochi, l’assistant d’Iris. Elle n’est pas là… mais je peux te faire visiter. Dis-moi comment tu t’appelles, ou demande-moi ce que tu veux.';

export const SUGGESTIONS = ['Où est Iris ?', 'Un indice ?', 'On joue aux échecs ?', 'C’est quoi, le Veilleur ?', 'Raconte une blague'];
