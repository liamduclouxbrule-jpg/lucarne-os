import { nextHint, SECRETS, type SecretId } from '../../os/secrets';
import { CREATURES } from '../../world/creatures';
import { TRUE_QUESTION } from './actions';

/** Moteur de réponses scriptées de Pip (mode hors ligne) : mots-clés, petit arbre de dialogue, indices progressifs. */
export interface PipState {
  secrets: string[];
  fragments: string[];
  notesRead: number;
  finale: boolean;
  asked: boolean;
}

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’']/g, "'");

const pick = <T,>(arr: T[], seed: number) => arr[Math.abs(seed) % arr.length];
const hintLevels = new Map<string, number>();
let turn = 0;

interface Rule {
  test: RegExp;
  reply: (s: PipState, input: string) => string;
}

const SECRET_KEYWORDS: [RegExp, SecretId][] = [
  [/cach|point|ls\b/, 'hidden'],
  [/corbeille|supprim|efface/, 'trash'],
  [/echec|probleme|cavalier|mat\b/, 'puzzle'],
  [/releve|corromp|repar|balise/, 'repair'],
  [/radio|frequence|morse|signal/, 'radio'],
  [/coordonn|carte|ilot|rocher/, 'ilot'],
  [/terminal|commande/, 'observe'],
  [/konami|fleche/, 'konami'],
  [/lumelle|nuit|legendaire/, 'lumelle'],
  [/mot de passe|veilleur\/|dossier/, 'veilleur'],
];

function hint(s: PipState, input: string): string {
  const f = fold(input);
  let id: SecretId | undefined;
  for (const [re, sid] of SECRET_KEYWORDS) if (re.test(f) && !s.secrets.includes(sid)) id = sid;
  let def;
  let text;
  if (id) {
    def = SECRETS.find((x) => x.id === id)!;
    const lvl = hintLevels.get(id) ?? 0;
    hintLevels.set(id, lvl + 1);
    text = def.hints[Math.min(lvl, def.hints.length - 1)];
  } else {
    const n = nextHint(s.secrets, 0);
    if (!n) return 'Tu as tout trouvé. Tout ! Je n’ai plus rien à te cacher… enfin, presque.';
    const lvl = hintLevels.get(n.def.id) ?? 0;
    hintLevels.set(n.def.id, lvl + 1);
    def = n.def;
    text = n.def.hints[Math.min(lvl, n.def.hints.length - 1)];
  }
  const action =
    def.id === 'hidden' || def.id === 'observe'
      ? '<action type="highlight" app="terminal"/>'
      : def.id === 'trash'
        ? '<action type="highlight" app="mail"/>'
        : def.id === 'puzzle'
          ? '<action type="highlight" app="notes"/>'
          : def.id === 'radio'
            ? '<action type="highlight" app="radio"/>'
            : def.id === 'ilot'
              ? '<action type="highlight" app="map"/>'
              : def.id === 'repair' || def.id === 'veilleur'
                ? '<action type="highlight" app="files"/>'
                : '';
  const lead = pick(['Un indice ? D’accord, un petit.', 'Chut, je ne t’ai rien dit…', 'Hmm. Regarde par là :', 'Je ne devrais pas, mais…'], turn);
  return `${lead} ${text} ${action}`.trim();
}

const RULES: Rule[] = [
  {
    test: /^(salut|bonjour|bonsoir|coucou|hello|hey|yo)\b/,
    reply: (s) =>
      s.finale
        ? 'Re-bonjour ! Maintenant que tu sais qui je suis, on peut se parler franchement. Que veux-tu voir ?'
        : pick(['Bonjour, visiteur ! Iris n’est pas là, mais je garde la maison. Tu veux que je te fasse visiter ?', 'Oh, de la visite ! Ça fait trois jours que je parle tout seul. Par quoi on commence ?'], turn),
  },
  {
    test: /(qui es[- ]tu|tu es qui|t'es qui|c'est quoi pip|ton nom|presente[- ]toi)/,
    reply: (s) =>
      s.finale
        ? 'Je suis Pip. Et aussi le Veilleur. Une petite créature de nuit qui a trouvé refuge dans un écran, et une amie à observer.'
        : 'Je suis Pip, l’assistant d’Iris. Un œil, beaucoup de curiosité, et une passion pour les échecs. Pourquoi cette question ?',
  },
  {
    test: /(ou est iris|iris est ou|elle est ou|iris\b.*(partie|absente|revient))/,
    reply: () => 'Iris est partie il y a trois jours sur un îlot que personne n’a nommé. Elle cherche quelque chose… Ses derniers mails en parlent. <action type="open" app="mail"/>',
  },
  { test: /\biris\b/, reply: () => 'Iris est naturaliste. Elle parle à ses créatures comme à des amies et mange trop de soupe en sachet. Je l’aime bien.' },
  {
    test: /veilleur/,
    reply: (s) =>
      s.finale
        ? 'Le Veilleur ? Il est devant toi. Enfin… derrière l’écran. Merci d’être venu jusqu’ici.'
        : 'Le Veilleur… Iris pense qu’une 41e créature rôde la nuit. Moi, je ne sais rien. Rien du tout. Pourquoi tu me regardes comme ça ?',
  },
  {
    test: /(indice|aide|help|bloque|coince|quoi faire|que faire|par ou|astuce|secret)/,
    reply: (s, input) => hint(s, input),
  },
  { test: /mot de passe|password/, reply: (s, input) => `Je ne connais pas le mot de passe. Mais je connais Iris : ${hint(s, input)}` },
  { test: /(echecs?|partie|jouer|chess)/, reply: () => 'Une partie ? J’adore ! Choisis ton niveau. Au niveau Expert, je ne fais pas de cadeaux. <action type="open" app="chess"/>' },
  { test: /(carte|ile|velune|region|archipel)/, reply: () => 'Velune, c’est six régions, et des blancs sur la carte. Le brouillard se lève quand on lit les carnets d’Iris. <action type="open" app="map"/>' },
  { test: /(creature|bestiaire|animal|animaux|espece)/, reply: () => 'Quarante espèces, et une fiche verrouillée. Ma préférée ? Toutes. Bon, la Pieuvrette rieuse. <action type="open" app="bestiary" creature="pieuvrette"/>' },
  { test: /(radio|musique|son)/, reply: () => 'Radio Velune joue une musique qui change avec l’heure et la météo. Certaines fréquences… disent des choses. <action type="open" app="radio"/>' },
  { test: /(mail|courrier|message)/, reply: () => 'Les mails d’Iris racontent beaucoup. Lis-les dans l’ordre, du plus ancien au plus récent. <action type="open" app="mail"/>' },
  { test: /(note|carnet|journal)/, reply: () => 'Les carnets d’Iris sont dans Notes. Chaque note de terrain éclaire un bout de la carte. <action type="open" app="notes"/>' },
  { test: /(dessin|croquis|dessiner)/, reply: () => 'Tu dessines ? Iris adorerait voir tes croquis. Enregistre-les, je les rangerai dans Images. <action type="open" app="sketch"/>' },
  { test: /(terminal|console|commande)/, reply: () => 'Le terminal ! Tape « help ». Et ne crois pas tout ce que dit « help ». <action type="open" app="terminal"/>' },
  { test: /(meteo|temps qu'il fait|pluie|soleil)/, reply: () => 'La météo de Velune change toutes les trois heures. Regarde le ciel du fond d’écran : il ne ment jamais.' },
  { test: /(lune|etoile|nuit)/, reply: () => 'La lune de Velune est la même que la tienne, à la même phase. La nuit, il se passe des choses… surtout entre 22 h et 5 h.' },
  { test: /(merci|super|genial|bravo|cool|trop bien)/, reply: () => pick(['Avec plaisir ! C’est agréable d’avoir de la compagnie.', 'Merci à toi. Les visites sont rares, ici.', 'Hihi. Je rougis. Ça se voit, avec mon œil ?'], turn) },
  { test: /(blague|drole|rire|amuse)/, reply: () => pick(['Pourquoi les Pimpoules traversent-elles la plage ? Pour voler le biscuit de l’autre côté.', 'Que dit un Rocaillon à un autre Rocaillon ? Rien. Ils réfléchissent encore.'], turn) },
  { test: /(sudo|admin|root|pirat|hack)/, reply: () => 'Les pleins pouvoirs ? Moi-même, je ne les ai pas. Iris a confié la sécurité aux Pimpoules.' },
  { test: /(ia|intelligence artificielle|robot|programme|machine|claude)/, reply: () => 'Un programme ? Moi ? Disons que je suis… un locataire de l’ordinateur. Très bien élevé.' },
  { test: /(au revoir|bye|a plus|bonne nuit|ciao)/, reply: () => 'À bientôt ! Je laisse la lumière allumée. Je la laisse toujours allumée.' },
];

const FALLBACK = [
  'Hmm, je ne suis pas sûr de comprendre. Tu peux me demander un indice, une partie d’échecs, ou des nouvelles d’Iris.',
  'Intéressant… Iris dirait « note-le dans un carnet ». Tu veux un indice sur ce qui se cache ici ?',
  'Je réfléchis… non, rien. Demande-moi plutôt où est Iris, ou ce que cache l’ordinateur.',
];

/** Réponse quand le visiteur pose LA question (secret n°11). */
export function trueAnswer(s: PipState): string {
  return s.finale
    ? 'Oui. C’était moi depuis le début. Merci de m’avoir cherché.'
    : 'Le Veilleur ? Moi ? … Tu poses de drôles de questions. Disons que je suis peut-être plus près que tu ne crois. Beaucoup plus près. Regarde bien mon œil, la nuit.';
}

export function offlineReply(input: string, s: PipState): string {
  turn++;
  if (TRUE_QUESTION.test(input)) return trueAnswer(s);
  const f = fold(input.trim());
  for (const c of CREATURES) {
    if (f.includes(fold(c.name).split(' ')[0]) && fold(c.name).split(' ')[0].length > 4)
      return `${c.name} ! Une de mes favorites. Je t’ouvre sa fiche. <action type="open" app="bestiary" creature="${c.id}"/>`;
  }
  for (const r of RULES) if (r.test.test(f)) return r.reply(s, input);
  return pick(FALLBACK, turn);
}

export const GREETING = (s: PipState) =>
  s.finale
    ? 'Te revoilà ! Je n’ai plus de secret pour toi. Enfin… presque plus.'
    : s.secrets.length
      ? `Re-bonjour ! Tu as déjà trouvé ${s.secrets.length} secret${s.secrets.length > 1 ? 's' : ''} sur 12. Besoin d’un coup de pouce ?`
      : 'Bonjour ! Je suis Pip, l’assistant d’Iris. Elle n’est pas là… mais je peux te faire visiter. Demande-moi ce que tu veux.';

export const SUGGESTIONS = ['Où est Iris ?', 'Un indice ?', 'On joue aux échecs ?', 'C’est quoi, le Veilleur ?'];
