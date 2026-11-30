import { registerSearch, type SearchItem } from '../os/search';
import { useOS } from '../os/store';
import { buildTree, displayPath, searchTree } from './vfs';
import { openPath } from './useVfs';
import { MAILS } from './mails';
import { NOTES } from './notes';
import { openApp, isAvailable } from '../os/apps';

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

registerSearch(async (q) => {
  const s = useOS.getState();
  const out: SearchItem[] = [];
  if (isAvailable('files')) {
    const root = buildTree({ userFiles: s.userFiles, finale: s.progress.finale });
    for (const r of searchTree(root, q, s.settings.showHidden).slice(0, 5))
      out.push({ key: `f-${r.path}`, label: r.node.name, sub: `Fichier · ${displayPath(r.path)}`, kind: 'file', run: () => openPath(r.path) });
  }
  if (isAvailable('notes'))
    for (const n of NOTES.filter((n) => fold(n.title + ' ' + JSON.stringify(n.blocks)).includes(q)).slice(0, 3))
      out.push({ key: `n-${n.id}`, label: n.title, sub: `Notes · carnet ${n.notebook}`, kind: 'note', app: 'notes', run: () => openApp('notes', { note: n.id }) });
  if (isAvailable('mail'))
    for (const m of MAILS.filter((m) => m.folder !== 'trash' && fold(m.subject + ' ' + m.from + ' ' + m.body).includes(q)).slice(0, 3))
      out.push({ key: `m-${m.id}`, label: m.subject, sub: `Courrier · ${m.from}`, kind: 'mail', app: 'mail', run: () => openApp('mail', { mail: m.id }) });
  return out;
});
