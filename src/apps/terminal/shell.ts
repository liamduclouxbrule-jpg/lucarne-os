import { NOTES } from '../../content/notes';
import { baseName, canonicalPath, displayPath, getNode, hasHidden, HOME, isInsideLocked, listDir, normalizePath, type VNode } from '../../content/vfs';
import { formatWorldDate } from '../../content/calendar';
import { moonName, moonPhase, weatherAt } from '../../os/time';
import type { AppId } from '../../os/appIds';

/** Interpréteur du terminal de Lucarne : pur et testable (les effets sont renvoyés, pas exécutés). */

export type LineClass = 'out' | 'err' | 'dim' | 'ok' | 'accent' | 'pip' | 'ascii';
export interface Line {
  text: string;
  cls?: LineClass;
}
export type Effect = { type: 'open'; app: AppId; props?: Record<string, unknown> } | { type: 'openPath'; path: string } | { type: 'secret'; id: 'hidden' | 'observe' };

export interface TermCtx {
  cwd: string;
  root: VNode;
  unlocked: boolean;
  history: string[];
  now: Date;
  secrets: number;
  makingOf: boolean;
}

export interface TermResult {
  out: Line[];
  cwd?: string;
  clear?: boolean;
  effects?: Effect[];
}

export function tokenize(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quote: string | null = null;
  let has = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) {
      if (ch === quote) quote = null;
      else if (ch === '\\' && i + 1 < line.length) cur += line[++i];
      else cur += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      has = true;
    } else if (ch === '\\' && i + 1 < line.length) {
      cur += line[++i];
      has = true;
    } else if (/\s/.test(ch)) {
      if (cur || has) out.push(cur);
      cur = '';
      has = false;
    } else {
      cur += ch;
      has = true;
    }
  }
  if (cur || has) out.push(cur);
  return out;
}

export const APP_ALIASES: Record<string, AppId> = {
  fichiers: 'files',
  files: 'files',
  explorateur: 'files',
  notes: 'notes',
  carnets: 'notes',
  courrier: 'mail',
  mail: 'mail',
  mails: 'mail',
  echecs: 'chess',
  'échecs': 'chess',
  chess: 'chess',
  bestiaire: 'bestiary',
  bestiary: 'bestiary',
  carte: 'map',
  map: 'map',
  pip: 'pip',
  radio: 'radio',
  terminal: 'terminal',
  croquis: 'sketch',
  dessin: 'sketch',
  sketch: 'sketch',
  reglages: 'settings',
  'réglages': 'settings',
  settings: 'settings',
  visionneuse: 'viewer',
  'making-of': 'makingof',
  makingof: 'makingof',
};

export const VISIBLE_COMMANDS: [string, string][] = [
  ['help', 'affiche cette aide'],
  ['ls [-a] [chemin]', 'liste un dossier (-a : tout, même ce qui se cache)'],
  ['cd <chemin>', 'change de dossier'],
  ['cat <fichier>', 'affiche un fichier texte'],
  ['open <appli|fichier>', 'ouvre une appli ou un fichier'],
  ['pwd', 'affiche le dossier courant'],
  ['whoami', 'qui es-tu ?'],
  ['date', 'date et heure de Velune'],
  ['history', 'commandes précédentes'],
  ['clear', 'efface l’écran'],
  ['lucarne', 'fiche du système'],
];

const HIDDEN_COMMANDS = ['sudo', 'observe', 'meteo', 'lune', 'fortune', 'rm', 'exit', 'echo', 'pip', 'mkdir', 'touch', 'vim', 'nano'];
export const ALL_COMMANDS = [...VISIBLE_COMMANDS.map(([c]) => c.split(' ')[0]), ...HIDDEN_COMMANDS];

const FORTUNES = [
  '« Un bestiaire n’est pas une liste. C’est une conversation. » — I. M.',
  '« Ne jamais tourner le dos à une Pimpoule qui a faim. » — proverbe de l’Anse',
  '« La brume ne cache rien. Elle fait attendre. » — dicton de Brumeloup',
  '« Celui qui regarde longtemps finit par être regardé. » — inconnu',
  '« Il y a toujours une 41e espèce. » — Anselme Royer, éditeur',
];

const lines = (s: string, cls?: LineClass): Line[] => s.split('\n').map((text) => ({ text, cls }));

function noteText(id: string): string {
  const n = NOTES.find((x) => x.id === id);
  if (!n) return '';
  const strip = (s: string) => s.replace(/\*\*|_/g, '').replace(/\[\[(\w+)\]\]/g, '$1');
  return [
    `# ${n.title}`,
    '',
    ...n.blocks.flatMap((b) =>
      b.t === 'p' || b.t === 'h' || b.t === 'quote'
        ? [strip(b.text), '']
        : b.t === 'list'
          ? [...b.items.map((i, k) => `${b.checks ? (b.checks[k] ? '[x] ' : '[ ] ') : '- '}${i}`), '']
          : b.t === 'sketch' || b.t === 'image'
            ? [`[croquis : ${b.caption}]`, '']
            : b.t === 'chess'
              ? ['[diagramme d’échecs — ouvre la note dans Notes pour le voir]', '']
              : b.t === 'morse'
                ? ['[table morse — ouvre la note dans Notes]', '']
                : [],
    ),
  ].join('\n');
}

const GARBLED = `▓▒░ RELEVÉ 17 ░▒▓  [CORROMPU]
03:5█  ▒▒.▒  ░█  ??  ▓▓
0▒:5▓  1█.0  ▒▒  0   ░░ FR▒GM█NT
░▓:0▒  ▓▓▓▓  ██  ▒▒  ▓▒▓
… données désordonnées. Essaie : open releve_17.dat`;

export function run(raw: string, ctx: TermCtx): TermResult {
  const line = raw.trim();
  if (!line) return { out: [] };
  const [cmd0, ...args] = tokenize(line);
  const cmd = (cmd0 ?? '').toLowerCase();
  const flags = args.filter((a) => a.startsWith('-')).join('');
  const params = args.filter((a) => !a.startsWith('-'));

  const resolve = (p: string) => canonicalPath(ctx.root, normalizePath(p, ctx.cwd)) ?? normalizePath(p, ctx.cwd);

  switch (cmd) {
    case 'help':
      return {
        out: [
          { text: 'Commandes disponibles :', cls: 'accent' },
          ...VISIBLE_COMMANDS.map(([c, d]) => ({ text: `  ${c.padEnd(22)} ${d}` })),
          { text: '' },
          { text: 'Astuces : Tab complète, ↑/↓ parcourent l’historique. Certaines commandes ne sont pas listées…', cls: 'dim' },
        ],
      };
    case 'pwd':
      return { out: [{ text: ctx.cwd }] };
    case 'whoami':
      return { out: lines('visiteur\n(session invitée sur l’ordinateur d’iris — sois gentil avec ses affaires)') };
    case 'date':
      return { out: [{ text: formatWorldDate(ctx.now, true) }, { text: 'Le ciel de Velune suit ton heure et la vraie lune.', cls: 'dim' }] };
    case 'clear':
      return { out: [], clear: true };
    case 'history':
      return { out: ctx.history.map((h, i) => ({ text: `${String(i + 1).padStart(4)}  ${h}` })) };
    case 'echo':
      return { out: [{ text: args.join(' ') }] };
    case 'ls': {
      const path = resolve(params[0] ?? '.');
      const node = getNode(ctx.root, path);
      if (!node) return { out: [{ text: `ls : ${params[0]} : aucun fichier ou dossier de ce nom`, cls: 'err' }] };
      if (node.kind !== 'dir') return { out: [{ text: node.name }] };
      if (isInsideLocked(ctx.root, path, ctx.unlocked)) return { out: [{ text: `ls : ${baseName(path)} : permission refusée (dossier protégé)`, cls: 'err' }] };
      const all = flags.includes('a');
      const items = listDir(node, all);
      const effects: Effect[] = all && hasHidden(node) ? [{ type: 'secret', id: 'hidden' }] : [];
      if (flags.includes('l'))
        return {
          out: items.map((i) => ({
            text: `${i.kind === 'dir' ? 'd' : '-'}${i.locked ? 'r--------' : 'rw-r--r--'}  iris  ${(i.kind === 'dir' ? i.name + '/' : i.name).padEnd(34)}${i.locked ? ' [verrouillé]' : ''}`,
            cls: i.name.startsWith('.') ? 'accent' : i.kind === 'dir' ? 'ok' : undefined,
          })),
          effects,
        };
      if (items.length === 0) return { out: [{ text: '(vide)', cls: 'dim' }], effects };
      return {
        out: [
          ...items.map((i) => ({
            text: `${i.kind === 'dir' ? i.name + '/' : i.name}${i.locked ? '  [verrouillé]' : ''}`,
            cls: (i.name.startsWith('.') ? 'accent' : i.kind === 'dir' ? 'ok' : undefined) as LineClass | undefined,
          })),
        ],
        effects,
      };
    }
    case 'cd': {
      const path = resolve(params[0] ?? '~');
      const node = getNode(ctx.root, path);
      if (!node) return { out: [{ text: `cd : ${params[0]} : aucun dossier de ce nom`, cls: 'err' }] };
      if (node.kind !== 'dir') return { out: [{ text: `cd : ${params[0]} : n’est pas un dossier`, cls: 'err' }] };
      if (isInsideLocked(ctx.root, path, ctx.unlocked))
        return { out: [{ text: `cd : ${node.name} : permission refusée. Ce dossier est protégé par un mot de passe.`, cls: 'err' }, { text: `Essaie : open ${node.name}`, cls: 'dim' }] };
      return { out: [], cwd: path };
    }
    case 'cat': {
      if (!params[0]) return { out: [{ text: 'cat : quel fichier ?', cls: 'err' }] };
      const path = resolve(params[0]);
      const node = getNode(ctx.root, path);
      if (!node) return { out: [{ text: `cat : ${params[0]} : aucun fichier de ce nom`, cls: 'err' }] };
      if (isInsideLocked(ctx.root, path, ctx.unlocked)) return { out: [{ text: `cat : ${params[0]} : permission refusée`, cls: 'err' }] };
      if (node.kind === 'dir') return { out: [{ text: `cat : ${params[0]} : est un dossier`, cls: 'err' }] };
      if (node.kind === 'image') return { out: [{ text: `cat : ${node.name} : c’est une image. Essaie : open ${node.name}`, cls: 'err' }] };
      if (node.kind === 'note') return { out: lines(noteText(node.noteId!)) };
      if (node.kind === 'special') return { out: lines(GARBLED, 'dim') };
      return { out: lines(node.text ?? '') };
    }
    case 'open': {
      const target = params.join(' ');
      if (!target) return { out: [{ text: 'open : ouvrir quoi ? (une appli ou un fichier)', cls: 'err' }] };
      const app = APP_ALIASES[target.toLowerCase()];
      if (app && !(app === 'makingof' && !ctx.makingOf)) return { out: [{ text: `ouverture de ${target}…`, cls: 'dim' }], effects: [{ type: 'open', app }] };
      const path = resolve(target);
      const node = getNode(ctx.root, path);
      if (!node) return { out: [{ text: `open : ${target} : introuvable`, cls: 'err' }] };
      return { out: [{ text: `ouverture de ${node.name}…`, cls: 'dim' }], effects: [{ type: 'openPath', path }] };
    }
    case 'lucarne': {
      const art = [
        '      .-~~~~~-.      ',
        '    .´    |    `.    ',
        '   /      |      \\   ',
        '  |-------◉-------|  ',
        '   \\      |      /   ',
        '    `.    |    .´    ',
        '      `-~~~~~-´      ',
      ];
      const info = [
        'visiteur@lucarne',
        '────────────────',
        'OS        Lucarne OS 4.2 « Brume »',
        'Hôte      Station de l’Anse du Phare',
        'Noyau     carnet-2040.3',
        'Shell     lsh 1.0 (lucarne shell)',
        'Thème     papier & encre',
        `Faune     40 espèces (+1 ?)`,
        `Secrets   ${ctx.secrets}/12`,
        'Assistant Mochi (1 œil, officiellement)',
      ];
      const out: Line[] = [];
      for (let i = 0; i < Math.max(art.length, info.length); i++) out.push({ text: `${(art[i] ?? '').padEnd(23)} ${info[i] ?? ''}`, cls: 'ascii' });
      return { out };
    }
    // --- commandes cachées ---
    case 'sudo':
      return {
        out: [
          { text: '[sudo] mot de passe pour visiteur : ********', cls: 'dim' },
          { text: 'Mochi : Oh ! Tu veux les pleins pouvoirs ? Moi aussi, j’aimerais bien.', cls: 'pip' },
          { text: 'Mochi : Mais ici, même Iris doit demander gentiment aux Pimpoules.', cls: 'pip' },
          { text: 'sudo : visiteur n’est pas dans le fichier sudoers. Cet incident sera signalé à une Pimpoule.', cls: 'err' },
        ],
      };
    case 'rm':
      return { out: [{ text: 'rm : non. Iris a dit « merci de ne rien effacer ». Mochi veille.', cls: 'err' }] };
    case 'mkdir':
    case 'touch':
    case 'vim':
    case 'nano':
      return { out: [{ text: `${cmd} : ce disque est en lecture seule pour les visiteurs. (Le Croquis, lui, enregistre tes dessins.)`, cls: 'err' }] };
    case 'exit':
      return { out: [{ text: 'On ne quitte pas Velune si facilement.', cls: 'pip' }] };
    case 'meteo': {
      const w = weatherAt(ctx.now);
      return { out: [{ text: `Velune : ${w.label.toLowerCase()}, ${w.temp} °C, vent ${Math.abs(w.wind) < 0.3 ? 'faible' : w.wind > 0 ? 'd’ouest' : 'd’est'}.` }] };
    }
    case 'lune': {
      const p = moonPhase(ctx.now);
      const lit = Math.round((1 - Math.cos(2 * Math.PI * p)) * 50);
      return { out: [{ text: `Ce soir : ${moonName(p)} (${lit} % éclairée). La même lune que chez toi.` }] };
    }
    case 'fortune':
      return { out: [{ text: FORTUNES[Math.floor(ctx.now.getTime() / 1000) % FORTUNES.length], cls: 'accent' }] };
    case 'pip':
      return { out: [{ text: params.length ? 'Mochi : Je t’entends ! Mais je parle mieux dans ma propre fenêtre.' : 'Mochi : Oui ?', cls: 'pip' }], effects: [{ type: 'open', app: 'pip' }] };
    case 'observe': {
      const eye = [
        '            .  *    .        *     .     ',
        '     *         .-"""""-.          .      ',
        '        .    .´  .---.  `.     *         ',
        '   .        /   / ◉◉◉ \\   \\        .     ',
        '           |   |  ◉◉  |   |   .          ',
        '     *      \\   `---´   /      *        ',
        '        .    `._     _.´    .            ',
        '  ~~~~~~~~~~~~~~`"""´~~~~~~~~~~~~~~~~~   ',
      ];
      return {
        out: [
          ...eye.map((text) => ({ text, cls: 'ascii' as LineClass })),
          { text: '' },
          { text: 'Mode observation. La lucarne s’ouvre sur l’île…', cls: 'accent' },
          { text: 'Quelque chose, de l’autre côté de l’écran, te regarde aussi. Il a l’air content.', cls: 'pip' },
        ],
        effects: [{ type: 'secret', id: 'observe' }],
      };
    }
    default:
      return { out: [{ text: `${cmd0} : commande inconnue. Tape « help ».`, cls: 'err' }] };
  }
}

/** Complétion par Tab : renvoie la ligne complétée et les options possibles. */
export function complete(line: string, ctx: TermCtx): { line: string; options: string[] } {
  const tokens = tokenize(line);
  const endsWithSpace = /\s$/.test(line);
  if (tokens.length === 0 || (tokens.length === 1 && !endsWithSpace)) {
    const pre = (tokens[0] ?? '').toLowerCase();
    const opts = VISIBLE_COMMANDS.map(([c]) => c.split(' ')[0]).filter((c) => c.startsWith(pre));
    if (opts.length === 1) return { line: opts[0] + ' ', options: [] };
    return { line, options: opts };
  }
  const cmd = tokens[0].toLowerCase();
  const partial = endsWithSpace ? '' : tokens[tokens.length - 1];
  const head = endsWithSpace ? line : line.slice(0, line.length - partial.length);
  if (cmd === 'open' && !partial.includes('/')) {
    const appOpts = Object.keys(APP_ALIASES).filter((a) => a.startsWith(partial.toLowerCase()) && /^[a-z-]+$/.test(a) && a !== 'makingof' && (a !== 'making-of' || ctx.makingOf));
    if (appOpts.length && partial) {
      if (appOpts.length === 1) return { line: head + appOpts[0], options: [] };
    }
  }
  const slash = partial.lastIndexOf('/');
  const dirPart = slash >= 0 ? partial.slice(0, slash + 1) : '';
  const namePart = slash >= 0 ? partial.slice(slash + 1) : partial;
  const dirPath = normalizePath(dirPart || '.', ctx.cwd);
  const dirNode = getNode(ctx.root, dirPath);
  if (!dirNode || dirNode.kind !== 'dir' || isInsideLocked(ctx.root, dirPath, ctx.unlocked)) return { line, options: [] };
  const fold = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '');
  const kids = listDir(dirNode, namePart.startsWith('.')).filter((k) => fold(k.name).startsWith(fold(namePart)));
  const quote = (s: string) => (/\s/.test(s) ? `"${s}"` : s);
  if (kids.length === 1) {
    const k = kids[0];
    return { line: head + quote(dirPart + k.name) + (k.kind === 'dir' ? '/' : ' '), options: [] };
  }
  if (kids.length > 1) {
    let common = kids[0].name;
    for (const k of kids) while (!k.name.startsWith(common)) common = common.slice(0, -1);
    if (common.length > namePart.length) return { line: head + dirPart + common, options: kids.map((k) => k.name) };
  }
  return { line, options: kids.map((k) => k.name + (k.kind === 'dir' ? '/' : '')) };
}

export const promptFor = (cwd: string) => `visiteur@lucarne:${displayPath(cwd)}$`;
export const INITIAL_CWD = HOME;
