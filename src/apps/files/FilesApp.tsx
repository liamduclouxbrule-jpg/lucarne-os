import { useEffect, useMemo, useState } from 'react';
import type { AppProps } from '../../os/apps';
import { openApp } from '../../os/apps';
import { useOS, useUI } from '../../os/store';
import { checkPassword, discover } from '../../os/secrets';
import { Glyph } from '../../os/icons';
import { useElementWidth } from '../../os/hooks';
import { sfx } from '../../os/sound';
import { useVfs } from '../../content/useVfs';
import { canonicalPath, displayPath, fileSize, getNode, hasHidden, HOME, isInsideLocked, listDir, normalizePath, parentPath, type VNode } from '../../content/vfs';
import { imageDataUrl } from '../../content/images';
import { relativeDays } from '../../content/calendar';
import { NOTES } from '../../content/notes';
import { MORSE } from '../../content/notes';
import { RepairPuzzle } from './RepairPuzzle';
import './files.css';

const PLACES: [string, string][] = [
  ['Accueil', HOME],
  ['Documents', `${HOME}/Documents`],
  ['Notes', `${HOME}/Notes`],
  ['Images', `${HOME}/Images`],
  ['Relevés', `${HOME}/Relevés`],
  ['Échecs', `${HOME}/Échecs`],
  ['Veilleur', `${HOME}/Veilleur`],
];

function Thumb({ n }: { n: VNode }) {
  if (n.kind === 'image') {
    const src = n.dataUrl ?? (n.image ? imageDataUrl(n.image) : '');
    return <img className="fx-thumb-img" src={src} alt="" loading="lazy" draggable={false} />;
  }
  return (
    <span className={`fx-thumb-icon is-${n.kind}${n.locked ? ' is-locked' : ''}${n.special ? ' is-special' : ''}`} aria-hidden="true">
      <FileArt n={n} />
    </span>
  );
}

const INK = '#1b2130';
function FileArt({ n }: { n: VNode }) {
  const st = { stroke: INK, strokeWidth: 2, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
  if (n.kind === 'dir')
    return (
      <svg viewBox="0 0 48 40">
        <path d="M3 8 a3 3 0 0 1 3 -3 h11 l4 4 h21 a3 3 0 0 1 3 3 v22 a3 3 0 0 1 -3 3 H6 a3 3 0 0 1 -3 -3Z" fill={n.name.startsWith('.') ? '#c9b8e8' : '#f2b134'} {...st} />
        <path d="M3 15 h42" {...st} fill="none" opacity=".5" />
        {n.locked && (
          <g transform="translate(28 17)">
            <rect x="0" y="6" width="14" height="11" rx="2" fill="#f2542d" {...st} strokeWidth={1.6} />
            <path d="M3 6 v-2 a4 4 0 0 1 8 0 v2" fill="none" {...st} strokeWidth={1.6} />
          </g>
        )}
      </svg>
    );
  if (n.kind === 'note')
    return (
      <svg viewBox="0 0 48 40">
        <rect x="10" y="2" width="28" height="36" rx="3" fill="#fbf6ea" {...st} />
        <path d="M15 12 h16 M15 18 h18 M15 24 h12" stroke={INK} strokeWidth="1.4" opacity=".6" />
        <path d="M33 2 v36" stroke="#6c8a2e" strokeWidth="3" />
      </svg>
    );
  const special = n.kind === 'special';
  return (
    <svg viewBox="0 0 48 40">
      <path d="M12 2 h17 l9 9 v27 H12Z" fill={special ? '#e6dcf7' : '#fbf6ea'} {...st} />
      <path d="M29 2 v9 h9" fill="none" {...st} />
      {special ? (
        <path d="M16 18 h6 M24 18 h8 M16 24 h3 M22 24 h10 M16 30 h12" stroke="#8b5cf6" strokeWidth="2.4" strokeDasharray="3 2" />
      ) : (
        <path d="M17 18 h15 M17 24 h15 M17 30 h10" stroke={INK} strokeWidth="1.4" opacity=".55" />
      )}
    </svg>
  );
}

export const morseOf = (word: string) =>
  word
    .split('')
    .map((ch) => MORSE[ch])
    .join('   ');

function PasswordDialog({ onClose }: { onClose: () => void }) {
  const [value, setValue] = useState('');
  const [error, setError] = useState(false);
  const fragments = useOS((s) => s.progress.fragments);
  const radio = useOS((s) => s.secrets.includes('radio'));
  const slots = [
    { label: "L'échiquier", value: fragments.includes('NOC') ? 'NOC' : null },
    { label: 'Le relevé', value: fragments.includes('TU') ? 'TU' : null },
    { label: 'La radio', value: radio ? morseOf('RNE') : null, morse: true },
  ];
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (checkPassword(value)) {
      sfx('win');
      useOS.getState().patchProgress({ veilleurOpen: true });
      onClose();
      discover('veilleur');
      useUI.getState().set({ finaleActive: true });
    } else {
      sfx('error');
      setError(true);
      window.setTimeout(() => setError(false), 600);
    }
  };
  return (
    <div className="fx-modal" role="dialog" aria-label="Dossier protégé">
      <form className={`fx-dialog${error ? ' is-shake' : ''}`} onSubmit={submit}>
        <div className="fx-dialog-head">
          <Glyph name="lock" size={22} />
          <h3 className="title-font">Veilleur/ est protégé</h3>
        </div>
        <p className="muted small">« Le mot de passe est en trois morceaux, comme d'habitude. » — Iris</p>
        <div className="fx-slots">
          {slots.map((s) => (
            <div key={s.label} className={`fx-slot${s.value ? ' is-found' : ''}`}>
              <span className="fx-slot-label">{s.label}</span>
              <span className={`fx-slot-value${s.morse ? ' is-morse' : ''}`}>{s.value ?? '?'}</span>
            </div>
          ))}
        </div>
        <input className="field" autoFocus value={value} onChange={(e) => setValue(e.target.value)} placeholder="Mot de passe" aria-label="Mot de passe" autoCapitalize="characters" autoComplete="off" />
        {error && <div className="fx-error">Ce n'est pas ça. Iris est plus maligne que ça.</div>}
        <div className="fx-dialog-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Annuler
          </button>
          <button type="submit" className="btn btn-primary">
            Déverrouiller
          </button>
        </div>
      </form>
    </div>
  );
}

function RepairDialog({ onClose }: { onClose: () => void }) {
  const repaired = useOS((s) => s.progress.repaired);
  const solved = () => {
    useOS.getState().patchProgress((p) => ({ repaired: true, fragments: p.fragments.includes('TU') ? p.fragments : [...p.fragments, 'TU'] }));
    discover('repair');
  };
  return (
    <div className="fx-modal" role="dialog" aria-label="Réparation du relevé 17">
      <div className="fx-dialog is-wide">
        <div className="fx-dialog-head">
          <Glyph name="file" size={22} />
          <h3 className="title-font">releve_17.dat</h3>
        </div>
        {repaired ? (
          <pre className="fx-pre is-restored">{`RELEVÉ 17 — Balise-07 — RESTAURÉ
heure   temp  hygro  vent  son(dB)
03:58   19.8  41     0     62   source lumineuse, 5 points
03:59   20.4  40     0     64   « bonsoir » (?)
04:00   20.1  40     0     61
04:01   12.3  80     6     40
04:03   9.4   89     12    30   reprise normale

-- en-tête caché du bloc 9 --
FRAGMENT 2 : TU`}</pre>
        ) : (
          <RepairPuzzle onSolved={solved} />
        )}
        <div className="fx-dialog-actions">
          <button className="btn" onClick={onClose}>
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}

export default function FilesApp({ props, win, phone, setTitle }: AppProps) {
  const root = useVfs();
  const showHidden = useOS((s) => s.settings.showHidden);
  const unlocked = useOS((s) => s.progress.veilleurOpen);
  const [view, setView] = useState<'grid' | 'list'>(phone ? 'list' : 'grid');
  const [cwd, setCwd] = useState(HOME);
  const [sel, setSel] = useState<string | null>(null);
  const [back, setBack] = useState<string[]>([]);
  const [dialog, setDialog] = useState<'password' | 'repair' | null>(null);
  const [reader, setReader] = useState<string | null>(null);
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const narrow = width > 0 && width < 620;

  // Ouverture avec un chemin (terminal, mail, recherche)
  useEffect(() => {
    const p = typeof props.path === 'string' ? normalizePath(props.path) : null;
    if (!p) return;
    const c = canonicalPath(root, p) ?? p;
    const node = getNode(root, c);
    if (!node) return;
    queueMicrotask(() => {
      if (node.kind === 'dir') {
        if (node.locked && !unlocked) {
          setCwd(parentPath(c));
          setSel(c);
          setDialog('password');
        } else setCwd(c);
      } else {
        setCwd(parentPath(c));
        setSel(c);
        if (node.special === 'releve17') setDialog('repair');
        else if (node.kind === 'text') setReader(c);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [win.nonce, props.path]);

  const dirNode = getNode(root, cwd) ?? root;
  const items = useMemo(() => listDir(dirNode, showHidden), [dirNode, showHidden]);
  const selNode = sel ? getNode(root, sel) : null;

  useEffect(() => {
    setTitle(`Fichiers — ${dirNode.name === '/' ? '/' : dirNode.name === 'iris' ? 'Accueil' : dirNode.name}`);
  }, [dirNode.name, setTitle]);

  useEffect(() => {
    if (showHidden && hasHidden(dirNode)) discover('hidden');
  }, [showHidden, dirNode]);

  const go = (p: string) => {
    if (isInsideLocked(root, p, unlocked)) {
      setSel(p);
      setDialog('password');
      return;
    }
    setBack((b) => [...b, cwd].slice(-30));
    setCwd(p);
    setSel(null);
    setReader(null);
  };

  const open = (n: VNode, p: string) => {
    if (n.kind === 'dir') go(p);
    else if (n.kind === 'image') openApp('viewer', { path: p });
    else if (n.kind === 'note' && n.noteId) openApp('notes', { note: n.noteId });
    else if (n.special === 'releve17') {
      setSel(p);
      setDialog('repair');
    } else {
      setSel(p);
      setReader(p);
    }
  };

  const childPath = (n: VNode) => `${cwd === '/' ? '' : cwd}/${n.name}`;
  const crumbs = displayPath(cwd).split('/').filter(Boolean);

  const preview = selNode && !narrow && selNode.kind !== 'dir' && (
    <aside className="fx-preview scroll">
      <div className="fx-preview-art">
        <Thumb n={selNode} />
      </div>
      <div className="fx-preview-name">{selNode.name}</div>
      <div className="muted small">
        {fileSize(selNode)} · modifié {relativeDays(selNode.daysAgo ?? 0)}
      </div>
      {selNode.kind === 'text' && <pre className="fx-pre is-small">{(selNode.text ?? '').slice(0, 600)}</pre>}
      {selNode.kind === 'note' && <p className="small">{NOTES.find((n) => n.id === selNode.noteId)?.blocks.find((b) => b.t === 'p')?.text.replace(/\*\*|_|\[\[|\]\]/g, '').slice(0, 220)}…</p>}
      <button className="btn btn-sm" onClick={() => open(selNode, sel!)}>
        Ouvrir
      </button>
    </aside>
  );

  return (
    <div className={`files${narrow ? ' is-narrow' : ''}`} ref={ref}>
      {!narrow && (
        <nav className="fx-side" aria-label="Emplacements">
          {PLACES.map(([label, p]) => (
            <button key={p} className={`fx-place${cwd === p ? ' is-on' : ''}`} onClick={() => go(p)}>
              <Glyph name={label === 'Veilleur' && !unlocked ? 'lock' : label === 'Accueil' ? 'home' : 'folder'} size={16} />
              {label}
            </button>
          ))}
          <label className="fx-hidden-toggle">
            <input type="checkbox" checked={showHidden} onChange={(e) => useOS.getState().setSettings({ showHidden: e.target.checked })} />
            Fichiers cachés
          </label>
        </nav>
      )}
      <div className="fx-main">
        <div className="fx-toolbar">
          <button className="btn btn-ghost btn-icon" aria-label="Précédent" disabled={!back.length} onClick={() => {
            const b = [...back];
            const p = b.pop();
            setBack(b);
            if (p) {
              setCwd(p);
              setReader(null);
            }
          }}>
            <Glyph name="back" />
          </button>
          <button className="btn btn-ghost btn-icon" aria-label="Dossier parent" disabled={cwd === '/'} onClick={() => go(parentPath(cwd))}>
            <Glyph name="up" />
          </button>
          <div className="fx-crumbs" aria-label="Chemin">
            {crumbs.map((c, i) => {
              const target = i === 0 && c === '~' ? HOME : normalizePath(crumbs.slice(0, i + 1).join('/').replace(/^~/, HOME), '/');
              return (
                <button key={i} className="fx-crumb" onClick={() => go(target)}>
                  {c === '~' ? 'Accueil' : c}
                </button>
              );
            })}
          </div>
          {narrow && (
            <label className="fx-hidden-toggle is-inline" title="Fichiers cachés">
              <input type="checkbox" checked={showHidden} onChange={(e) => useOS.getState().setSettings({ showHidden: e.target.checked })} />
              <Glyph name="eye" />
            </label>
          )}
          <div className="tabs fx-viewtabs" role="tablist" aria-label="Affichage">
            <button role="tab" className="tab" aria-selected={view === 'grid'} aria-label="Icônes" onClick={() => setView('grid')}>
              <Glyph name="grid" />
            </button>
            <button role="tab" className="tab" aria-selected={view === 'list'} aria-label="Liste" onClick={() => setView('list')}>
              <Glyph name="list" />
            </button>
          </div>
        </div>
        <div className="fx-body">
          {reader ? (
            <div className="fx-reader scroll">
              <div className="fx-reader-head">
                <button className="btn btn-sm" onClick={() => setReader(null)}>
                  <Glyph name="back" size={14} /> Retour
                </button>
                <strong>{getNode(root, reader)?.name}</strong>
              </div>
              <pre className="fx-pre">{getNode(root, reader)?.text}</pre>
            </div>
          ) : (
            <div className={`fx-items scroll is-${view}`} role="listbox" aria-label="Contenu du dossier">
              {items.length === 0 && <div className="empty">Ce dossier est vide.</div>}
              {items.map((n) => {
                const p = childPath(n);
                return (
                  <button
                    key={n.name}
                    role="option"
                    aria-selected={sel === p}
                    className={`fx-item${sel === p ? ' is-sel' : ''}${n.name.startsWith('.') ? ' is-hidden' : ''}`}
                    onClick={(e) => {
                      setSel(p);
                      if (phone || e.detail === 0 || narrow) open(n, p);
                    }}
                    onDoubleClick={() => open(n, p)}
                    title={n.name}
                  >
                    <Thumb n={n} />
                    <span className="fx-item-name">{n.name}</span>
                    {view === 'list' && <span className="fx-item-meta">{n.locked && !unlocked ? 'verrouillé' : fileSize(n)}</span>}
                  </button>
                );
              })}
            </div>
          )}
          {!reader && preview}
        </div>
        <div className="fx-status muted small">
          {items.length} élément{items.length > 1 ? 's' : ''}
          {hasHidden(dirNode) && !showHidden ? ' · certains éléments sont cachés' : ''}
        </div>
      </div>
      {dialog === 'password' && <PasswordDialog onClose={() => setDialog(null)} />}
      {dialog === 'repair' && <RepairDialog onClose={() => setDialog(null)} />}
    </div>
  );
}
