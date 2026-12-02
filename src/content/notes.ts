import type { HabitatId } from '../world/island';
import type { ImageRef } from './images';

/**
 * Les carnets d'Iris. Mise en forme légère : **gras**, _italique_, [[id-créature]] (lien vers le bestiaire).
 */
export type Block =
  | { t: 'p'; text: string }
  | { t: 'h'; text: string }
  | { t: 'quote'; text: string }
  | { t: 'list'; items: string[]; checks?: boolean[] }
  | { t: 'sketch'; creature: string; caption: string }
  | { t: 'image'; image: ImageRef; caption: string }
  | { t: 'map'; region: HabitatId; label: string }
  | { t: 'chess' }
  | { t: 'morse' };

export interface Note {
  id: string;
  title: string;
  notebook: 'Terrain' | 'Nuits' | 'Personnel';
  daysAgo: number;
  /** Région de la carte révélée par la lecture de cette note. */
  region?: HabitatId;
  blocks: Block[];
}

export const NOTES: Note[] = [
  {
    id: 'arrivee',
    title: 'Arrivée à Velune',
    notebook: 'Terrain',
    daysAgo: 1310,
    region: 'anse',
    blocks: [
      { t: 'p', text: "Premier soir à la station de l'Anse du Phare. Le phare tourne encore, même si plus aucun bateau ne passe par ici. Le gardien m'a dit qu'il ne savait pas l'éteindre, alors il le laisse faire. J'aime bien l'idée." },
      { t: 'p', text: "Trois espèces avant même d'avoir défait mon sac : une [[pimpoule]] qui m'a volé un biscuit, deux [[goeminet]] qui se moquaient d'elle (il n'y a pas d'autre mot), et des [[crabelin]] dont les antennes s'allument quand la nuit tombe." },
      { t: 'sketch', creature: 'pimpoule', caption: 'Pimpoule des dunes, voleuse de biscuits. 18 cm, aucune morale.' },
      { t: 'p', text: "Objectif : **cataloguer toute la faune de l'archipel** en trois ans. Le continent pense que j'en trouverai une dizaine. Je parie sur quarante." },
      { t: 'map', region: 'anse', label: "Voir l'Anse du Phare sur la carte" },
    ],
  },
  {
    id: 'brumeloup',
    title: 'Forêt de Brumeloup',
    notebook: 'Terrain',
    daysAgo: 1120,
    region: 'foret',
    blocks: [
      { t: 'p', text: "La forêt porte bien son nom : la brume ne se lève jamais tout à fait. Les troncs sont couverts de [[mousselin]], si bien qu'on ne sait jamais si on regarde une souche ou un animal." },
      { t: 'p', text: "Et ce soir, enfin, **le Brumeloup**. Grand, pâle, silencieux. Il m'a regardée longtemps, puis il est reparti en marchant, comme quelqu'un qui a vu ce qu'il voulait voir. Il ne chasse presque pas : il mange des baies et des champignons, et il suit les promeneurs perdus jusqu'à l'orée. Les anciens disaient qu'il raccompagne." },
      { t: 'sketch', creature: 'brumeloup', caption: 'Brumeloup — crépusculaire, 90 cm au garrot.' },
      { t: 'p', text: "La nuit, les [[lampyrelle]] dessinent des lettres dans l'air. Je suis presque sûre d'avoir lu « bonsoir »." },
      { t: 'map', region: 'foret', label: 'Voir la forêt sur la carte' },
    ],
  },
  {
    id: 'lanternes',
    title: 'Le Récif des Lanternes',
    notebook: 'Terrain',
    daysAgo: 1000,
    region: 'recif',
    blocks: [
      { t: 'p', text: "Plongée au lagon. L'eau est si claire qu'on y voit son ombre au fond. Les [[boursecorail]] se disputent les coquilles vides avec un sérieux administratif." },
      { t: 'p', text: "La nuit, le récif s'allume : les [[lanternier]] agitent leur petite lampe pour attirer le plancton, et tout le lagon ressemble à une ville vue d'avion." },
      { t: 'sketch', creature: 'pieuvrette', caption: 'Pieuvrette rieuse. Elle rit. Je maintiens.' },
      { t: 'p', text: "Et ce matin : un **Baleineau des passes**, neuf mètres, qui a sauté trois fois devant le bateau. Je n'ai pas pris de photo. J'ai pleuré, ce qui est moins scientifique." },
      { t: 'map', region: 'recif', label: 'Voir le récif sur la carte' },
    ],
  },
  {
    id: 'gravecoeur',
    title: 'Falaises de Gravecœur',
    notebook: 'Terrain',
    daysAgo: 860,
    region: 'falaises',
    blocks: [
      { t: 'p', text: "Montée aux falaises par le vieux sentier des cordiers. Le vent y souffle si fort que les [[petrelle]] volent sur place, comme des cerfs-volants." },
      { t: 'p', text: "J'ai cru m'asseoir sur un rocher. C'était un [[rocaillon]]. Il ne m'en a pas voulu ; il a mis vingt minutes à se rendre compte que j'étais là." },
      { t: 'sketch', creature: 'chevrevent', caption: 'Chèvre-vent, en équilibre sur rien.' },
      { t: 'list', items: ['Corde de 40 m', 'Gants (les bons, pas ceux troués)', 'Ne PAS nourrir les Hiboulets', 'Revenir avant la nuit'], checks: [true, true, false, false] },
      { t: 'map', region: 'falaises', label: 'Voir les falaises sur la carte' },
    ],
  },
  {
    id: 'echos',
    title: 'Marais des Échos',
    notebook: 'Terrain',
    daysAgo: 700,
    region: 'marais',
    blocks: [
      { t: 'p', text: "Le marais répète tout. Un cri de [[heronne]] revient trois fois, un peu plus grave à chaque écho. Les [[echoreille]] s'en servent pour se parler d'une rive à l'autre." },
      { t: 'p', text: "Des [[vasebulle]] remontent à la surface et éclatent avec un petit « plop » satisfait. Je pourrais écouter ça des heures. J'ai écouté ça des heures." },
      { t: 'sketch', creature: 'feufollet', caption: 'Feu-follet des joncs. Vu deux fois. Régime alimentaire : mystère.' },
      { t: 'map', region: 'marais', label: 'Voir le marais sur la carte' },
    ],
  },
  {
    id: 'lande',
    title: 'Sur la Lande Haute',
    notebook: 'Terrain',
    daysAgo: 540,
    region: 'lande',
    blocks: [
      { t: 'p', text: "La lande est le toit de Velune. On y voit tout l'archipel, et par temps clair, un petit rocher au nord-est que personne n'a jamais pris la peine de nommer." },
      { t: 'p', text: "Les [[bruyerote]] broutent la bruyère en troupeaux paresseux. Les [[lievrecloche]] tintent en courant — je ne sais toujours pas avec quoi." },
      { t: 'p', text: "Une nuit de février, j'ai vu passer la **Lumelle des cimes** : une traînée dorée, très haut, entre deux et trois heures du matin. Les gens d'ici disent qu'elle ne se montre qu'au cœur de la nuit, jamais avant dix heures du soir, jamais après cinq heures." },
      { t: 'sketch', creature: 'lumelle', caption: 'Lumelle des cimes — dessinée de mémoire. Légendaire. Peut-être.' },
      { t: 'map', region: 'lande', label: 'Voir la lande sur la carte' },
    ],
  },
  {
    id: 'nuits',
    title: 'Nuits étranges',
    notebook: 'Nuits',
    daysAgo: 21,
    blocks: [
      { t: 'p', text: '**Nuit 1.** Un son de cloche sous l’eau, trois coups. Les Coassines se taisent.' },
      { t: 'p', text: "**Nuit 4.** La balise signale une chaleur sur la lande à 3 h 12. Sur place à l'aube : l'herbe est couchée en cercle, tiède, et sèche malgré la rosée." },
      { t: 'p', text: '**Nuit 9.** Empreintes au marais : trois doigts, palmées, quatre pas. Rien avant, rien après.' },
      { t: 'image', image: { type: 'prints' }, caption: 'Moulages des empreintes (marais).' },
      { t: 'p', text: "**Nuit 12.** Le phare a clignoté d'une drôle de façon. Court, long, court. Ou alors je suis fatiguée." },
      { t: 'p', text: "**Nuit 15.** L'écran de l'ordinateur était allumé quand je suis rentrée. Je suis sûre de l'avoir éteint. Mochi dit qu'il « vérifiait la météo »." },
      { t: 'quote', text: "J'ai l'impression d'étudier quelque chose qui m'étudie en retour." },
    ],
  },
  {
    id: 'pip',
    title: 'Mochi et moi',
    notebook: 'Personnel',
    daysAgo: 10,
    blocks: [
      { t: 'p', text: "Depuis sa dernière mise à jour, Mochi joue aux échecs. Il est devenu **fort**, vraiment fort, en quelques nuits. Je ne lui ai rien appris : il dit qu'il « regardait par-dessus mon épaule »." },
      { t: 'p', text: 'Ce soir, il m’a laissé un problème sur l’écran, avec ce petit mot :' },
      { t: 'quote', text: "« Les blancs jouent et font mat en deux coups. Si tu trouves, je te donne la première syllabe de ce que tu cherches. » — Mochi" },
      { t: 'chess' },
      { t: 'p', text: "Je ne lui ai jamais dit que je cherchais quelque chose. Je ne lui ai jamais parlé du mot de passe." },
      { t: 'p', text: "_(Note pour moi-même : demander à Mochi qui l'a vraiment programmé. Il change de sujet à chaque fois.)_" },
    ],
  },
  {
    id: 'morse',
    title: 'Aide-mémoire morse',
    notebook: 'Personnel',
    daysAgo: 13,
    blocks: [
      { t: 'p', text: "Recopié du manuel de la station, au cas où la radio se remettrait à « parler ». Point = signal court (·), trait = signal long (–). Une pause plus longue sépare les lettres." },
      { t: 'morse' },
      { t: 'p', text: "_SOS = · · ·  – – –  · · ·. Le reste, je le saurai quand j'en aurai besoin._" },
    ],
  },
  {
    id: 'veilleur',
    title: 'Le Veilleur — hypothèses',
    notebook: 'Nuits',
    daysAgo: 4,
    blocks: [
      { t: 'h', text: 'Ce que je sais' },
      { t: 'list', items: ['Il est nocturne.', 'Il est chaud (+11 °C).', "Il ne laisse presque pas de traces : il ne marche pas, ou très peu.", "Il émet des signaux (son, radio, lumière ?).", "Il n'a pas peur. Il est curieux."] },
      { t: 'h', text: 'Ce que je crois' },
      { t: 'p', text: "Toutes les anomalies dessinent une ligne vers le nord-est, vers le rocher sans nom. J'ai noté sa position dans un fichier quelque part — un fichier que j'ai bien caché, pour une fois." },
      { t: 'p', text: "Et une idée idiote, que je n'écris ici que parce que personne ne lit ce carnet : et si le Veilleur ne se cachait pas sur l'île ? Et s'il se cachait **là où je regarde tous les soirs** ?" },
      { t: 'image', image: { type: 'blur' }, caption: 'Piège photo de Léonie, chenal, 3 h 07. Cinq points lumineux.' },
    ],
  },
  {
    id: 'courses',
    title: 'Ravitaillement',
    notebook: 'Personnel',
    daysAgo: 6,
    blocks: [
      { t: 'list', items: ['Soupe en sachet (beaucoup)', 'Biscuits de mer (ne pas laisser à portée des Pimpoules)', 'Piles pour la lampe frontale', 'Plâtre à moulage', 'Thé noir', 'Une lampe qui marche vraiment'], checks: [true, true, false, true, true, false] },
      { t: 'p', text: "Penser à rappeler Margaux. Penser à rappeler Margaux. **Penser à rappeler Margaux.**" },
    ],
  },
];

export const NOTE_REGION: Partial<Record<string, HabitatId>> = Object.fromEntries(NOTES.filter((n) => n.region).map((n) => [n.id, n.region!]));

export const MORSE: Record<string, string> = {
  A: '·–', B: '–···', C: '–·–·', D: '–··', E: '·', F: '··–·', G: '––·', H: '····', I: '··', J: '·–––', K: '–·–', L: '·–··', M: '––',
  N: '–·', O: '–––', P: '·––·', Q: '––·–', R: '·–·', S: '···', T: '–', U: '··–', V: '···–', W: '·––', X: '–··–', Y: '–·––', Z: '––··',
};
