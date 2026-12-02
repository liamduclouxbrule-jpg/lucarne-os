import { useEffect, useMemo, useRef, useState } from 'react';
import { APPS, APP_ORDER, closeWin, isAvailable, openApp } from '../apps';
import type { AppId } from '../appIds';
import { useOS, useUI } from '../store';
import { AppIcon, Glyph } from '../icons';
import { AppBody } from '../Window';
import { Notices } from '../Notices';
import { VeluneWidget, weatherGlyph } from '../Widget';
import { SecretCounter } from '../Taskbar';
import { useNow } from '../hooks';
import { formatTime, weatherAt } from '../time';
import { makeSequenceDetector, TOUCH_SEQ } from '../konami';
import { discover } from '../secrets';
import { useSearch } from '../Launcher';
import { sfx } from '../sound';
import { getScene } from '../Wallpaper';

const DOCK: AppId[] = ['pip', 'mail', 'chess', 'bestiary'];

function StatusBar({ dark }: { dark: boolean }) {
  const d = useNow(10_000);
  const w = weatherAt(d);
  return (
    <div className={`ph-status${dark ? ' is-dark' : ''}`}>
      <span className="ph-time">{formatTime(d)}</span>
      <span className="ph-status-right">
        <SecretCounter compact />
        <span className="ph-weather">
          <Glyph name={weatherGlyph(w.kind)} size={14} /> {w.temp}°
        </span>
        <svg viewBox="0 0 24 12" width="22" height="11" aria-hidden="true">
          <rect x="0.5" y="0.5" width="20" height="11" rx="3" fill="none" stroke="currentColor" />
          <rect x="2.5" y="2.5" width="13" height="7" rx="1.5" fill="currentColor" />
          <rect x="21.5" y="4" width="2" height="4" rx="1" fill="currentColor" />
        </svg>
      </span>
    </div>
  );
}

function PhoneSearch({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState('');
  const results = useSearch(q);
  return (
    <div className="ph-search-sheet" role="dialog" aria-label="Recherche">
      <div className="ph-search-bar">
        <Glyph name="search" size={18} />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher sur l'ordinateur d'Iris" aria-label="Rechercher" />
        <button className="btn btn-ghost btn-sm" onClick={onClose}>
          Annuler
        </button>
      </div>
      <ul className="ph-search-results">
        {q && results.length === 0 && <li className="muted small">Rien trouvé…</li>}
        {results.map((r) => (
          <li key={r.key}>
            <button
              className="launcher-row"
              onClick={() => {
                r.run();
                onClose();
              }}
            >
              <span className="launcher-row-icon">{r.app ? <AppIcon app={r.app} /> : <Glyph name="file" size={20} />}</span>
              <span>
                <span className="launcher-row-label">{r.label}</span>
                <span className="launcher-row-sub">{r.sub}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Home() {
  const windows = useOS((s) => s.windows);
  const highlight = useUI((s) => s.highlight);
  const [search, setSearch] = useState(false);
  const music = useOS((s) => s.settings.music && s.settings.sound);
  useOS((s) => s.progress.finale);
  const apps = APP_ORDER.filter((a) => isAvailable(a) && !DOCK.includes(a));
  const dock = DOCK.filter(isAvailable);
  const detector = useMemo(() => makeSequenceDetector(() => discover('konami'), TOUCH_SEQ), []);
  const start = useRef<{ x: number; y: number; t: number } | null>(null);

  const launch = (a: AppId) => {
    const w = windows.find((x) => x.app === a);
    if (w) useOS.getState().focusWindow(w.id);
    else openApp(a);
  };

  return (
    <div
      className="ph-home"
      onPointerDown={(e) => (start.current = { x: e.clientX, y: e.clientY, t: performance.now() })}
      onPointerUp={(e) => {
        const s = start.current;
        if (!s) return;
        const dx = e.clientX - s.x;
        const dy = e.clientY - s.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 10) {
          if (!(e.target as HTMLElement).closest('button, input, [role="listitem"], .widget')) {
            detector('tap');
            // un toucher dans le vide atteint le paysage : lieu où accoster, créature…
            getScene()?.click(e.clientX, e.clientY);
          }
        } else if (dist > 28) detector(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'ArrowRight' : 'ArrowLeft') : dy > 0 ? 'ArrowDown' : 'ArrowUp');
        start.current = null;
      }}
    >
      <VeluneWidget compact />
      <div className="ph-pills">
        <button className="ph-searchbtn" onClick={() => setSearch(true)}>
          <Glyph name="search" size={16} /> Chercher
        </button>
        <button
          className={`ph-searchbtn${music ? ' is-on' : ''}`}
          onClick={() => useOS.getState().setSettings(music ? { music: false } : { music: true, sound: true })}
          aria-label={music ? 'Couper la musique' : 'Lancer la musique'}
        >
          <Glyph name={music ? 'music' : 'musicoff'} size={16} /> {music ? 'Musique' : 'Muet'}
        </button>
      </div>
      <div className="ph-grid" role="list">
        {apps.map((a) => (
          <div role="listitem" key={a}>
            <button className={`ph-app${highlight === a ? ' is-highlight' : ''}`} onClick={() => launch(a)} data-app={a}>
              <span className="ph-app-icon">
                <AppIcon app={a} />
              </span>
              <span className="ph-app-name">{APPS[a].name}</span>
            </button>
          </div>
        ))}
      </div>
      <div className="ph-dock" role="toolbar" aria-label="Dock">
        {dock.map((a) => (
          <button key={a} className={`ph-app is-dock${highlight === a ? ' is-highlight' : ''}`} onClick={() => launch(a)} aria-label={APPS[a].name} data-app={a}>
            <span className="ph-app-icon">
              <AppIcon app={a} />
            </span>
          </button>
        ))}
      </div>
      {search && <PhoneSearch onClose={() => setSearch(false)} />}
    </div>
  );
}

function PhoneApp() {
  const windows = useOS((s) => s.windows);
  const focused = useOS((s) => s.focused);
  const closing = useUI((s) => s.closing);
  const win = windows.find((w) => w.id === focused && !w.min);
  const edge = useRef<{ x: number; y: number } | null>(null);
  if (!win) return null;
  const goHome = () => {
    sfx('min');
    useOS.getState().minimizeWindow(win.id);
  };
  return (
    <section
      className={`ph-appview${closing.includes(win.id) ? ' is-closing' : ''}`}
      key={win.id}
      aria-label={win.title}
      data-app={win.app}
      onPointerDown={(e) => {
        edge.current = e.clientX < 22 ? { x: e.clientX, y: e.clientY } : null;
      }}
      onPointerUp={(e) => {
        if (edge.current && e.clientX - edge.current.x > 70 && Math.abs(e.clientY - edge.current.y) < 80) goHome();
        edge.current = null;
      }}
    >
      <header className="ph-appbar">
        <button className="ph-back" onClick={goHome} aria-label="Retour à l'accueil">
          <Glyph name="back" size={20} />
          <span>Accueil</span>
        </button>
        <h2 className="ph-apptitle">{APPS[win.app].name}</h2>
        <button className="ph-close" onClick={() => closeWin(win.id)} aria-label="Fermer l'appli">
          <Glyph name="close" size={18} />
        </button>
      </header>
      <div className="ph-appbody">
        <AppBody win={win} phone />
      </div>
    </section>
  );
}

export function Phone() {
  const focused = useOS((s) => s.focused);
  const windows = useOS((s) => s.windows);
  const appOpen = windows.some((w) => w.id === focused && !w.min);

  // Geste « accueil » : barre du bas
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && focused) useOS.getState().minimizeWindow(focused);
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [focused]);

  return (
    <div className={`phone${appOpen ? ' has-app' : ''}`}>
      <StatusBar dark={!appOpen} />
      {!appOpen && <Home />}
      <PhoneApp />
      <Notices />
      <button
        className="ph-homebar"
        aria-label="Accueil"
        onClick={() => {
          if (focused) useOS.getState().minimizeWindow(focused);
        }}
      />
    </div>
  );
}
