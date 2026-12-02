import { useOS, useUI } from './store';
import { sfx } from './sound';

export type SecretId =
  | 'konami'
  | 'hidden'
  | 'trash'
  | 'lumelle'
  | 'puzzle'
  | 'expert'
  | 'repair'
  | 'radio'
  | 'ilot'
  | 'observe'
  | 'question'
  | 'veilleur';

export interface SecretDef {
  id: SecretId;
  title: string;
  reward: string;
  /** Indices progressifs (du plus vague au plus précis) — utilisés par Mochi. */
  hints: string[];
}

export const SECRETS: SecretDef[] = [
  {
    id: 'konami',
    title: 'Le code des anciens',
    reward: 'Une aurore se lève sur Velune.',
    hints: [
      'Les vieux joueurs connaissent une incantation faite de flèches…',
      'Haut, haut, bas, bas… tu vois l’idée ? Sur le bureau, au clavier.',
      'Sur téléphone, glisse sur l’écran d’accueil : ↑ ↑ ↓ ↓ ← → ← →, puis touche deux fois.',
    ],
  },
  {
    id: 'hidden',
    title: 'Ce qu’on ne montre pas',
    reward: 'Les fichiers cachés d’Iris sont visibles.',
    hints: [
      'Certains fichiers préfèrent rester discrets. Leur nom commence par un point.',
      'Dans le Terminal, `ls` a une option pour tout montrer.',
      'Essaie `ls -a`, ou coche « fichiers cachés » dans l’explorateur.',
    ],
  },
  {
    id: 'trash',
    title: 'Le mail supprimé',
    reward: 'Un expéditeur sans nom…',
    hints: ['Iris jette parfois des choses trop vite.', 'Le Courrier a une corbeille. Elle n’est pas vide.'],
  },
  {
    id: 'lumelle',
    title: 'La Lumelle des cimes',
    reward: 'Une créature légendaire, vue de tes propres yeux.',
    hints: [
      'Certaines créatures ne sortent qu’au cœur de la nuit.',
      'Entre 22 h et 5 h (ton heure), regarde le ciel du fond d’écran…',
      'Une traînée dorée traverse le ciel la nuit : touche-la.',
    ],
  },
  {
    id: 'puzzle',
    title: 'Le problème de Mochi',
    reward: 'Fragment 1 du mot de passe : NOC',
    hints: [
      'Iris jouait aux échecs contre moi. Elle a gardé un de mes problèmes.',
      'Regarde dans la note « Mochi et moi ».',
      'Les blancs matent en deux coups. Le premier coup n’est pas une prise.',
    ],
  },
  {
    id: 'expert',
    title: 'Échec et mat, Mochi !',
    reward: 'Tu as battu Mochi au niveau Expert.',
    hints: ['Au niveau Expert, je réfléchis vraiment. Bonne chance.', 'Les finales simplifiées sont ton amie.'],
  },
  {
    id: 'repair',
    title: 'Relevé réparé',
    reward: 'Fragment 2 du mot de passe : TU',
    hints: [
      'Un des relevés de la balise est abîmé.',
      'Dans Fichiers → Relevés, ouvre `releve_17.dat`.',
      'Tourne les tuiles pour que le signal traverse la grille de gauche à droite.',
    ],
  },
  {
    id: 'radio',
    title: '106,6 MHz',
    reward: 'Fragment 3 : un message en morse.',
    hints: [
      'La balise a signalé un parasite radio.',
      'Relis les alertes automatiques dans le Courrier : une bande est mentionnée.',
      'Règle Radio Velune vers 106,6 MHz, puis décode avec l’aide-mémoire morse des Notes.',
    ],
  },
  {
    id: 'ilot',
    title: 'L’îlot sans nom',
    reward: 'Une terre absente de toutes les cartes.',
    hints: [
      'La carte d’Iris a des blancs.',
      'Il existe des coordonnées quelque part dans un fichier qu’on ne voit pas tout de suite.',
      'Entre les coordonnées dans le champ « Aller à » de la Carte.',
    ],
  },
  {
    id: 'observe',
    title: 'Commande secrète',
    reward: 'Le Terminal connaît plus de mots qu’il n’en avoue.',
    hints: ['`help` ne dit pas tout.', 'Un fichier caché parle d’un mot que je tape quand l’écran dort.'],
  },
  {
    id: 'question',
    title: 'La bonne question',
    reward: 'Mochi a avoué… un peu.',
    hints: ['Tu m’as déjà demandé qui je suis vraiment ?', 'Et si tu me demandais si c’est moi, le Veilleur ?'],
  },
  {
    id: 'veilleur',
    title: 'Le Veilleur',
    reward: 'Le dossier est ouvert.',
    hints: [
      'Le dossier Veilleur/ attend un mot de passe en trois morceaux.',
      'L’échiquier, le relevé, la radio — dans cet ordre.',
    ],
  },
];

export const TOTAL_SECRETS = SECRETS.length;
export const secretDef = (id: SecretId) => SECRETS.find((s) => s.id === id)!;

type Listener = (id: SecretId) => void;
const listeners = new Set<Listener>();
export const onSecret = (fn: Listener) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** Déclare la découverte d'un secret. Renvoie vrai s'il est nouveau. */
export function discover(id: SecretId): boolean {
  const st = useOS.getState();
  if (!st.addSecret(id)) return false;
  const def = secretDef(id);
  const n = useOS.getState().secrets.length;
  sfx('secret');
  useUI.getState().notify({ title: `Secret ${n}/${TOTAL_SECRETS} · ${def.title}`, body: def.reward, icon: 'secret', timeout: 7000 });
  if (id === 'konami') st.patchProgress({ aurora: true });
  listeners.forEach((l) => l(id));
  return true;
}

/** Prochain secret non trouvé et indice adapté (pour Mochi). */
export function nextHint(found: string[], level = 0): { def: SecretDef; hint: string } | null {
  const order: SecretId[] = ['hidden', 'trash', 'puzzle', 'repair', 'radio', 'veilleur', 'ilot', 'observe', 'konami', 'lumelle', 'question', 'expert'];
  const id = order.find((x) => !found.includes(x));
  if (!id) return null;
  const def = secretDef(id);
  return { def, hint: def.hints[Math.min(level, def.hints.length - 1)] };
}

export const PASSWORD = 'NOCTURNE';
export const normalizePassword = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z]/g, '')
    .toUpperCase();
export const checkPassword = (s: string) => normalizePassword(s) === PASSWORD;
