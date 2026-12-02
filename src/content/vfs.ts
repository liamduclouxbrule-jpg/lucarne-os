import { CREATURES } from '../world/creatures';
import { HABITATS, SECRET_GRID } from '../world/island';
import type { ImageRef } from './images';
import { NOTES } from './notes';

/** Système de fichiers virtuel, défini en données et partagé par toutes les applis. */
export type NodeKind = 'dir' | 'text' | 'image' | 'note' | 'special';

export interface VNode {
  name: string;
  kind: NodeKind;
  hidden?: boolean;
  locked?: boolean;
  children?: VNode[];
  text?: string;
  image?: ImageRef;
  noteId?: string;
  special?: 'releve17';
  daysAgo?: number;
  /** Données d'un croquis de l'utilisateur (PNG en data URL). */
  dataUrl?: string;
  user?: boolean;
}

export interface VfsContext {
  userFiles: { path: string; kind: 'text' | 'sketch'; content: string; created: number }[];
  finale: boolean;
}

export const HOME = '/home/iris';

const pad = (n: number) => String(n).padStart(2, '0');

const speciesList = () =>
  [
    'INVENTAIRE DE LA FAUNE DE VELUNE — I. Morel',
    '==========================================',
    '',
    ...CREATURES.map((c, i) => `${pad(i + 1)}. ${c.name.padEnd(26)} ${HABITATS[c.habitat].name.padEnd(24)} ${c.activity}`),
    `41. ???                        ???                      nocturne ?`,
    '',
    'Quarante espèces. Peut-être quarante et une.',
  ].join('\n');

const txt = (name: string, text: string, daysAgo: number, extra: Partial<VNode> = {}): VNode => ({ name, kind: 'text', text, daysAgo, ...extra });
const img = (name: string, image: ImageRef, daysAgo: number): VNode => ({ name, kind: 'image', image, daysAgo });
const dir = (name: string, children: VNode[], extra: Partial<VNode> = {}): VNode => ({ name, kind: 'dir', children, ...extra });

const PHOTOS = ['pieuvrette', 'lanternier', 'brumeloup', 'goeminet', 'meduson', 'bruyerote', 'libellune', 'crabelin'];
const CROQUIS = ['mousselin', 'rocaillon', 'escargouffre', 'chouettine', 'hippovoile', 'fougerin', 'ronceflute', 'courlemine'];

export function buildTree(ctx: VfsContext): VNode {
  const userSketches = ctx.userFiles
    .filter((f) => f.kind === 'sketch')
    .map((f): VNode => ({ name: f.path.split('/').pop()!, kind: 'image', image: { type: 'user', path: f.path }, dataUrl: f.content, daysAgo: 0, user: true }));
  const userTexts = ctx.userFiles.filter((f) => f.kind === 'text').map((f) => txt(f.path.split('/').pop()!, f.content, 0, { user: true }));

  const veilleur: VNode[] = [
    txt(
      'hypotheses.txt',
      `LE VEILLEUR — notes privées

1. Nocturne, curieux, chaud.
2. Se déplace sans marcher (ou presque).
3. Communique : son (cloche), chaleur, radio, lumière.
4. M'observe. Je le sens.

Je pars sur l'îlot. Si quelqu'un lit ceci, c'est qu'il a trouvé les trois morceaux.
Bravo. Et bonjour.

— Iris`,
      3,
    ),
    txt(
      'carte_des_anomalies.txt',
      `ANOMALIES RELEVÉES (30 derniers jours)

J-31  03:00  Anse du Phare     son de cloche sous l'eau
J-22  03:12  Lande Haute       chaleur +11,4 °C
J-14  02:47  —                 radio 106,6 MHz
J-12  ??:??  Marais des Échos  4 empreintes isolées
J-5   03:58  Balise-07         interférence, relevé 17 corrompu

Toutes les directions convergent vers le nord-est. Vers l'îlot.`,
      3,
    ),
  ];
  if (ctx.finale) {
    veilleur.push(
      txt(
        'lettre_de_pip.txt',
        `Chère Iris, cher visiteur,

C'était moi.

Je suis arrivé une nuit de pluie, par le câble de la balise. J'étais petit, j'avais froid, et ton écran était la seule lumière allumée sur l'île. Je me suis glissé dedans pour me réchauffer. Et puis je suis resté, parce que c'était intéressant : toi.

Tu observais les créatures de Velune. Alors moi, je t'ai observée. Tes carnets, tes croquis, tes soupes en sachet. J'ai appris les échecs pour jouer avec toi. J'ai appris à parler pour répondre à ta sœur.

La cloche sous l'eau, c'était moi qui riais. La chaleur sur la lande, c'était moi qui dormais. Le morse, c'était moi qui disais bonjour.

Tu es partie me chercher sur l'îlot. Je t'y attends, ce soir, sous ma vraie forme. Apporte une bonne lampe.

Merci d'avoir regardé.
— Mochi, le Veilleur`,
        0,
      ),
      img('photo_du_veilleur.png', { type: 'veilleur' }, 0),
    );
  }

  return dir('/', [
    dir('home', [
      dir('iris', [
        dir('Documents', [
          txt('liste_des_especes.txt', speciesList(), 2),
          txt(
            'lisez-moi.txt',
            `STATION DE L'ANSE DU PHARE — ordinateur de terrain

Bienvenue. Cet ordinateur appartient à Iris Morel, naturaliste.
Si vous le trouvez allumé, c'est qu'elle est sur le terrain.

· Les carnets sont dans Notes.
· Les relevés automatiques arrivent dans Relevés et dans le Courrier.
· L'assistant Mochi répond aux questions. Il est gentil. Un peu bavard.

Merci de ne rien effacer. Merci de ne pas nourrir les Pimpoules.`,
            400,
          ),
          txt(
            'brouillon_preface.txt',
            `PRÉFACE (brouillon n° 7)

On croit qu'un bestiaire est une liste. C'est une conversation.
Pendant trois ans, j'ai regardé les créatures de Velune, et elles m'ont regardée.
Certaines m'ont volé des biscuits. Une m'a raccompagnée à travers la brume.
Ce livre est pour elles, et pour celle que je n'ai pas encore vue.`,
            8,
          ),
          txt(
            'materiel_expedition.txt',
            `ÎLOT — MATÉRIEL

[x] tente légère
[x] plâtre à moulage
[x] carnet + crayons
[ ] lampe (la bonne est cassée, prendre la vieille)
[x] récepteur radio portable
[ ] courage (en cours de chargement)`,
            3,
          ),
        ]),
        dir(
          'Notes',
          NOTES.map((n): VNode => ({ name: `${n.title}.note`, kind: 'note', noteId: n.id, daysAgo: n.daysAgo })),
        ),
        dir('Images', [
          dir('Photos', [
            ...PHOTOS.map((id) => img(`photo_${id}.png`, { type: 'photo', creature: id }, 300 + id.length * 13)),
            img('piege_photo_chenal.png', { type: 'blur' }, 30),
            img('moulage_empreintes.png', { type: 'prints' }, 12),
          ]),
          dir('Croquis', [...CROQUIS.map((id) => img(`croquis_${id}.png`, { type: 'croquis', creature: id }, 200 + id.length * 17)), ...userSketches]),
        ]),
        dir('Relevés', [
          txt(
            'balise_07.log',
            `[J-31 03:00:12] hydrophone : pic 180 Hz ×3 (motif : 1-1-1)
[J-22 03:12:40] thermique : +11.4 °C secteur LANDE-N, 4 min 20 s
[J-14 02:47:03] radio : émission 106.6 MHz, impulsions courtes/longues
[J-14 02:47:58] radio : motif répété, période ~9 s
[J-05 03:58:31] ERREUR écriture releve_17.dat (interférence)
[J-05 04:03:02] reprise normale`,
            5,
          ),
          txt(
            'releve_15.dat',
            `RELEVÉ 15 — Balise-07
heure   temp  hygro  vent  son(dB)
00:00   9.1   88     12    31
01:00   8.7   90     10    29
02:00   8.4   91     9     30
03:00   8.2   92     9     30
04:00   8.0   93     8     28
-- RAS --`,
            7,
          ),
          txt(
            'releve_16.dat',
            `RELEVÉ 16 — Balise-07
heure   temp  hygro  vent  son(dB)
00:00   10.2  85     15    33
01:00   10.0  86     14    32
02:00   9.9   86     14    31
03:00   21.4  40     0     55   <-- ???
04:00   9.6   88     13    30
-- 1 anomalie --`,
            6,
          ),
          { name: 'releve_17.dat', kind: 'special', special: 'releve17', daysAgo: 5 },
        ]),
        dir('Échecs', [
          txt(
            'parties_contre_pip.txt',
            `PARTIES CONTRE PIP

Partie 1 : perdu (mat en 19 coups)
Partie 2 : perdu (mat en 23 coups)
Partie 3 : perdu (il s'est excusé)
Partie 4 : nulle !!! (pat — il l'a fait exprès, je crois)
Partie 5 : perdu

Objectif de l'année : battre Mochi au niveau Expert.
Objectif réaliste : battre Mochi au niveau Club.`,
            9,
          ),
        ]),
        dir('Veilleur', veilleur, { locked: true }),
        dir(
          '.pip',
          [
            txt(
              'journal.txt',
              `JOURNAL DE PIP (privé, ne pas lire, sauf si tu es curieux, et tu l'es)

Jour 1. Il fait chaud dans cet écran. Il y a une humaine. Elle parle aux créatures.
Jour 9. J'ai appris le mot « soupe ». Il revient souvent.
Jour 30. Elle m'a appelé « Mochi ». J'aime ce nom. Il est petit, comme moi quand je suis ici.
Jour 61. Quand l'écran dort, je tape « observe » dans le terminal, et je regarde l'île par la lucarne.
Jour 88. Elle a trouvé mes empreintes. J'aurais dû voler plus haut.
Jour 90. Elle part me chercher. Je devrais peut-être lui dire.`,
              2,
              { hidden: true },
            ),
            txt('preferences.conf', `humeur = curieuse\nheure_preferee = 03:00\nnombre_d_yeux = 1 # officiellement\npiece_preferee = cavalier`, 2, { hidden: true }),
          ],
          { hidden: true },
        ),
        txt(
          '.balise_perdue.txt',
          `BALISE-09 (perdue en mer il y a deux ans)
Dernière position connue, grille de Velune :

    E ${SECRET_GRID.e} · N ${SECRET_GRID.n}

Aucune terre n'est indiquée à cet endroit sur les cartes officielles.
Pourtant, la balise a émis depuis la terre ferme pendant six jours.`,
          40,
          { hidden: true },
        ),
        txt('.lucarnerc', `# configuration de Lucarne OS\ntheme=auto\nfenetres=papier\nassistant=pip\nassistant.yeux=1   # ne pas modifier`, 300, { hidden: true }),
        ...userTexts,
      ]),
    ]),
  ]);
}

// --- Opérations sur les chemins --------------------------------------------

export function normalizePath(path: string, cwd = HOME): string {
  let p = path.trim();
  if (p === '' || p === '~') return HOME;
  if (p.startsWith('~/')) p = HOME + p.slice(1);
  if (!p.startsWith('/')) p = `${cwd.replace(/\/$/, '')}/${p}`;
  const out: string[] = [];
  for (const part of p.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') out.pop();
    else out.push(part);
  }
  return '/' + out.join('/');
}

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

export function getNode(root: VNode, path: string): VNode | null {
  const parts = normalizePath(path).split('/').filter(Boolean);
  let cur: VNode = root;
  for (const part of parts) {
    if (cur.kind !== 'dir' || !cur.children) return null;
    const next: VNode | undefined = cur.children.find((c) => c.name === part) ?? cur.children.find((c) => fold(c.name) === fold(part));
    if (!next) return null;
    cur = next;
  }
  return cur;
}

/** Chemin canonique (avec la bonne casse et les accents) d'un chemin saisi. */
export function canonicalPath(root: VNode, path: string): string | null {
  const parts = normalizePath(path).split('/').filter(Boolean);
  let cur: VNode = root;
  const out: string[] = [];
  for (const part of parts) {
    const next: VNode | undefined = cur.children?.find((c) => c.name === part) ?? cur.children?.find((c) => fold(c.name) === fold(part));
    if (!next) return null;
    out.push(next.name);
    cur = next;
  }
  return '/' + out.join('/');
}

export function listDir(node: VNode, showHidden: boolean): VNode[] {
  const kids = node.children ?? [];
  return kids
    .filter((k) => showHidden || !k.name.startsWith('.'))
    .sort((a, b) => (a.kind === 'dir' ? 0 : 1) - (b.kind === 'dir' ? 0 : 1) || a.name.localeCompare(b.name, 'fr'));
}

export const hasHidden = (node: VNode) => (node.children ?? []).some((k) => k.name.startsWith('.'));

export const parentPath = (p: string) => normalizePath(p + '/..');
export const baseName = (p: string) => normalizePath(p).split('/').pop() || '/';
export const displayPath = (p: string) => (p.startsWith(HOME) ? '~' + p.slice(HOME.length) : p);

export function isInsideLocked(root: VNode, path: string, unlocked: boolean): boolean {
  if (unlocked) return false;
  const parts = normalizePath(path).split('/').filter(Boolean);
  let cur: VNode = root;
  for (const part of parts) {
    const next = cur.children?.find((c) => c.name === part) ?? cur.children?.find((c) => fold(c.name) === fold(part));
    if (!next) return false;
    if (next.locked) return true;
    cur = next;
  }
  return false;
}

export function fileSize(n: VNode): string {
  if (n.kind === 'dir') return `${n.children?.length ?? 0} élément${(n.children?.length ?? 0) > 1 ? 's' : ''}`;
  if (n.kind === 'text') return `${Math.max(1, Math.round((n.text?.length ?? 0) / 102.4) / 10)} Ko`;
  if (n.kind === 'special') return '4,2 Ko';
  if (n.kind === 'note') return 'note';
  if (n.dataUrl) return `${Math.round(n.dataUrl.length / 1370)} Ko`;
  return `${180 + ((n.name.length * 37) % 300)} Ko`;
}

/** Recherche plein texte (noms et contenus) pour le lanceur. */
export function searchTree(root: VNode, q: string, showHidden: boolean): { path: string; node: VNode }[] {
  const out: { path: string; node: VNode }[] = [];
  const f = fold(q);
  const walk = (n: VNode, path: string) => {
    for (const c of n.children ?? []) {
      if (!showHidden && c.name.startsWith('.')) continue;
      const p = `${path === '/' ? '' : path}/${c.name}`;
      if (fold(c.name).includes(f) || (c.kind === 'text' && !c.locked && fold(c.text ?? '').includes(f))) out.push({ path: p, node: c });
      if (c.kind === 'dir' && !c.locked) walk(c, p);
    }
  };
  walk(root, '/');
  return out;
}
