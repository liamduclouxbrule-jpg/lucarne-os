import { useMemo } from 'react';
import { useOS } from '../os/store';
import { buildTree, getNode, normalizePath, type VNode } from './vfs';
import { openApp } from '../os/apps';

export function useVfs(): VNode {
  const userFiles = useOS((s) => s.userFiles);
  const finale = useOS((s) => s.progress.finale);
  return useMemo(() => buildTree({ userFiles, finale }), [userFiles, finale]);
}

export const currentTree = () => {
  const s = useOS.getState();
  return buildTree({ userFiles: s.userFiles, finale: s.progress.finale });
};

/** Ouvre un chemin dans la bonne appli. */
export function openPath(path: string): boolean {
  const root = currentTree();
  const p = normalizePath(path);
  const n = getNode(root, p);
  if (!n) return false;
  if (n.kind === 'note' && n.noteId) openApp('notes', { note: n.noteId });
  else if (n.kind === 'image') openApp('viewer', { path: p });
  else openApp('files', { path: p });
  return true;
}
