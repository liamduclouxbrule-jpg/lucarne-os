import { useEffect, useMemo, useState } from 'react';
import type { AppProps } from '../../os/apps';
import { isAvailable, openApp } from '../../os/apps';
import { Glyph } from '../../os/icons';
import { useVfs } from '../../content/useVfs';
import { getNode, listDir, normalizePath, parentPath, type VNode } from '../../content/vfs';
import { imageDataUrl, type ImageRef } from '../../content/images';
import './viewer.css';

export default function ViewerApp({ props, win, setTitle }: AppProps) {
  const root = useVfs();
  const [path, setPath] = useState<string | null>(typeof props.path === 'string' ? normalizePath(props.path) : null);
  useEffect(() => {
    if (typeof props.path === 'string') queueMicrotask(() => setPath(normalizePath(props.path as string)));
  }, [props.path, win.nonce]);

  const node = path ? getNode(root, path) : null;
  const siblings = useMemo<VNode[]>(() => (path ? listDir(getNode(root, parentPath(path)) ?? root, false).filter((n) => n.kind === 'image') : []), [root, path]);
  const idx = node ? siblings.findIndex((s) => s.name === node.name) : -1;

  const image = (props.image as ImageRef | undefined) ?? undefined;
  const src = node ? (node.dataUrl ?? (node.image ? imageDataUrl(node.image) : '')) : image ? imageDataUrl(image) : '';
  const title = node?.name ?? (props.title as string | undefined) ?? 'Image';

  useEffect(() => setTitle(`Visionneuse — ${title}`), [title, setTitle]);

  const go = (d: number) => {
    if (!path || siblings.length < 2) return;
    const n = siblings[(idx + d + siblings.length) % siblings.length];
    setPath(`${parentPath(path)}/${n.name}`);
  };

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (!(document.activeElement as HTMLElement | null)?.closest(`[data-app="viewer"]`)) return;
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });

  if (!src) return <div className="empty">Aucune image à afficher.</div>;
  return (
    <div className="viewer">
      <div className="vw-stage">
        <img key={src.length + title} src={src} alt={title} className="vw-img" />
      </div>
      <div className="vw-bar">
        <button className="btn btn-ghost btn-icon" onClick={() => go(-1)} disabled={siblings.length < 2} aria-label="Image précédente">
          <Glyph name="back" />
        </button>
        <span className="vw-name">
          {title}
          {siblings.length > 1 && <span className="muted small"> · {idx + 1}/{siblings.length}</span>}
        </span>
        {node?.user && (
          <>
            {isAvailable('sketch') && (
              <button className="btn btn-sm" onClick={() => openApp('sketch', { path })}>
                Modifier
              </button>
            )}
            <a className="btn btn-sm" href={src} download={node.name}>
              <Glyph name="download" size={14} /> PNG
            </a>
          </>
        )}
        <button className="btn btn-ghost btn-icon" onClick={() => go(1)} disabled={siblings.length < 2} aria-label="Image suivante">
          <Glyph name="chevron" />
        </button>
      </div>
    </div>
  );
}
