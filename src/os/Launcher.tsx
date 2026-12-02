import { useEffect, useMemo, useRef, useState } from 'react';
import { APPS, APP_ORDER, isAvailable, openApp } from './apps';
import { AppIcon, Glyph, PipAvatar } from './icons';
import { useOS, useUI } from './store';
import { CREATURES } from '../world/creatures';
import { searchExtra, type SearchItem } from './search';

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

export function useSearch(q: string): SearchItem[] {
  const [extra, setExtra] = useState<SearchItem[]>([]);
  const nq = norm(q.trim());
  useEffect(() => {
    let alive = true;
    if (nq.length < 2) {
      Promise.resolve().then(() => alive && setExtra([]));
      return;
    }
    searchExtra(nq).then((r) => alive && setExtra(r));
    return () => {
      alive = false;
    };
  }, [nq]);
  return useMemo(() => {
    if (!nq) return [];
    const apps: SearchItem[] = APP_ORDER.filter(isAvailable)
      .filter((a) => norm(`${APPS[a].name} ${APPS[a].keywords}`).includes(nq))
      .map((a) => ({ key: `app-${a}`, label: APPS[a].name, sub: APPS[a].desc, kind: 'app', app: a, run: () => openApp(a) }));
    const creatures: SearchItem[] = isAvailable('bestiary')
      ? CREATURES.filter((c) => useOS.getState().progress.discovered.includes(c.id) && norm(c.name + ' ' + c.latin).includes(nq))
          .slice(0, 5)
          .map((c) => ({ key: `cr-${c.id}`, label: c.name, sub: `Bestiaire · ${c.latin}`, kind: 'creature', app: 'bestiary', run: () => openApp('bestiary', { creature: c.id }) }))
      : [];
    return [...apps, ...creatures, ...extra].slice(0, 12);
  }, [nq, extra]);
}

export function Launcher() {
  const open = useUI((s) => s.launcher);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const results = useSearch(q);
  useOS((s) => s.progress.finale);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => input.current?.focus(), 30);
    const h = (e: PointerEvent) => {
      if (!panel.current?.contains(e.target as Node) && !(e.target as HTMLElement).closest('.tb-lucarne')) useUI.getState().setLauncher(false);
    };
    window.addEventListener('pointerdown', h);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('pointerdown', h);
      setQ('');
      setSel(0);
    };
  }, [open]);

  if (!open) return null;
  const apps = APP_ORDER.filter(isAvailable);
  const run = (i: SearchItem) => {
    i.run();
    useUI.getState().setLauncher(false);
  };

  return (
    <div className="launcher" ref={panel} role="dialog" aria-label="Menu Lucarne">
      <div className="launcher-head">
        <PipAvatar size={34} />
        <div>
          <div className="title-font launcher-title">L'ordinateur d'Iris</div>
          <div className="muted small">Iris Morel · naturaliste, archipel de Velune</div>
        </div>
      </div>
      <label className="launcher-search">
        <Glyph name="search" size={18} />
        <input
          ref={input}
          value={q}
          placeholder="Chercher une appli, une créature, un fichier…"
          aria-label="Rechercher"
          onChange={(e) => {
            setQ(e.target.value);
            setSel(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setSel((s) => Math.min(s + 1, results.length - 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setSel((s) => Math.max(0, s - 1));
            } else if (e.key === 'Enter' && results[sel]) run(results[sel]);
          }}
        />
      </label>
      {q ? (
        <ul className="launcher-results" role="listbox" aria-label="Résultats">
          {results.length === 0 && <li className="muted small launcher-empty">Rien trouvé. Iris range parfois mal ses affaires…</li>}
          {results.map((r, i) => (
            <li key={r.key} role="option" aria-selected={i === sel}>
              <button className={`launcher-row${i === sel ? ' is-sel' : ''}`} onClick={() => run(r)} onMouseEnter={() => setSel(i)}>
                <span className="launcher-row-icon">{r.app ? <AppIcon app={r.app} /> : <Glyph name="file" size={20} />}</span>
                <span>
                  <span className="launcher-row-label">{r.label}</span>
                  <span className="launcher-row-sub">{r.sub}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="launcher-grid">
          {apps.map((a) => (
            <button key={a} className="launcher-app" onClick={() => openApp(a)} data-app={a}>
              <span className="launcher-app-icon">
                <AppIcon app={a} />
              </span>
              <span className="launcher-app-name">{APPS[a].name}</span>
            </button>
          ))}
        </div>
      )}
      <div className="launcher-foot muted small">
        <span>
          <kbd>Alt</kbd>+<kbd>Espace</kbd> menu · <kbd>Alt</kbd>+<kbd>J</kbd> fenêtres · <kbd>Alt</kbd>+<kbd>←</kbd>/<kbd>→</kbd> ancrer · <kbd>Échap</kbd> fermer
        </span>
      </div>
    </div>
  );
}
