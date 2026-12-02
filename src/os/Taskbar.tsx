import { useEffect, useRef, useState } from 'react';
import { APPS, isAvailable, openApp } from './apps';
import type { AppId } from './appIds';
import { useOS, useUI } from './store';
import { AppIcon, Glyph } from './icons';
import { useNow } from './hooks';
import { formatTime, moonName, moonPhase, sunTimes, weatherAt } from './time';
import { MoonIcon, weatherGlyph } from './Widget';
import { TOTAL_SECRETS } from './secrets';
import { sfx } from './sound';

const PINNED: AppId[] = ['pip', 'mail', 'notes', 'files', 'bestiary', 'map', 'chess', 'radio'];

export function LucarneMark({ size = 26 }: { size?: number }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" className="lucarne-mark">
      <circle cx="50" cy="50" r="44" fill="none" stroke="currentColor" strokeWidth="8" />
      <path d="M8 50 H92 M50 8 V92" stroke="currentColor" strokeWidth="6" />
      <circle cx="50" cy="50" r="14" fill="#ffb347" stroke="currentColor" strokeWidth="5" />
    </svg>
  );
}

export function SecretCounter({ compact = false }: { compact?: boolean }) {
  const n = useOS((s) => s.secrets.length);
  if (n === 0) return null;
  return (
    <span className={`secret-counter${compact ? ' is-compact' : ''}`} title="Secrets découverts" aria-label={`Secrets : ${n} sur ${TOTAL_SECRETS}`}>
      <Glyph name="star" size={14} /> {compact ? `${n}/${TOTAL_SECRETS}` : `Secrets : ${n}/${TOTAL_SECRETS}`}
    </span>
  );
}

function ClockPopover({ onClose }: { onClose: () => void }) {
  const d = useNow(1000);
  const mp = moonPhase(d);
  const st = sunTimes(d);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && !(e.target as HTMLElement).closest('.tb-clock') && onClose();
    window.addEventListener('pointerdown', h);
    return () => window.removeEventListener('pointerdown', h);
  }, [onClose]);
  const fmtH = (h: number) => `${Math.floor(h)} h ${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
  return (
    <div className="popover clock-pop" ref={ref} role="dialog" aria-label="Horloge et ciel">
      <div className="clock-big title-font">{d.toLocaleTimeString('fr-FR')}</div>
      <div className="clock-date">{d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div>
      <div className="clock-moon">
        <MoonIcon phase={mp} size={44} />
        <div>
          <strong>{moonName(mp)}</strong>
          <div className="muted">illuminée à {Math.round((1 - Math.cos(2 * Math.PI * mp)) * 50)} %</div>
        </div>
      </div>
      <div className="muted small">
        Lever {fmtH(st.rise)} · Coucher {fmtH(st.set)}
        <br />
        Le ciel de Velune suit ton heure et la vraie lune.
      </div>
    </div>
  );
}

export function Taskbar() {
  const windows = useOS((s) => s.windows);
  const focused = useOS((s) => s.focused);
  const sound = useOS((s) => s.settings.sound);
  const music = useOS((s) => s.settings.music);
  const launcher = useUI((s) => s.launcher);
  const highlight = useUI((s) => s.highlight);
  const [clock, setClock] = useState(false);
  const d = useNow(5000);
  const w = weatherAt(d);
  useOS((s) => s.progress.finale);

  const running = Array.from(new Set(windows.map((x) => x.app)));
  const apps = [...PINNED.filter(isAvailable), ...running.filter((a) => !PINNED.includes(a))];

  const onApp = (app: AppId) => {
    const ws = windows.filter((x) => x.app === app).sort((a, b) => b.z - a.z);
    const st = useOS.getState();
    if (!ws.length) return void openApp(app);
    const top = ws[0];
    if (top.id === focused && !top.min) {
      sfx('min');
      st.minimizeWindow(top.id);
    } else st.focusWindow(top.id);
  };

  return (
    <nav className="taskbar" aria-label="Barre des tâches">
      <button
        className={`tb-lucarne${launcher ? ' is-open' : ''}`}
        aria-label="Ouvrir le menu Lucarne (Alt+Espace)"
        aria-expanded={launcher}
        onClick={() => useUI.getState().setLauncher(!launcher)}
      >
        <LucarneMark size={30} />
      </button>
      <div className="tb-apps" role="toolbar" aria-label="Applications">
        {apps.map((a) => {
          const ws = windows.filter((x) => x.app === a);
          const isFocused = ws.some((x) => x.id === focused && !x.min);
          return (
            <button
              key={a}
              className={`tb-app${ws.length ? ' is-running' : ''}${isFocused ? ' is-focused' : ''}${highlight === a ? ' is-highlight' : ''}`}
              onClick={() => onApp(a)}
              aria-label={`${APPS[a].name}${ws.length ? ' (ouverte)' : ''}`}
              title={APPS[a].name}
              data-app={a}
            >
              <span className="tb-app-icon">
                <AppIcon app={a} />
              </span>
              {ws.length > 1 && <span className="tb-count">{ws.length}</span>}
            </button>
          );
        })}
      </div>
      <div className="tb-tray">
        <SecretCounter />
        <span className="tb-weather" title={`Météo de Velune : ${w.label}, ${w.temp} °C`}>
          <Glyph name={weatherGlyph(w.kind)} size={18} />
          <span>{w.temp}°</span>
        </span>
        <button
          className={`tb-icon${music && sound ? ' is-music' : ''}`}
          aria-label={music ? 'Couper la musique' : 'Lancer la musique'}
          title={music ? 'Couper la musique' : 'Lancer la musique'}
          onClick={() => useOS.getState().setSettings(music && sound ? { music: false } : { music: true, sound: true })}
        >
          <Glyph name={music && sound ? 'music' : 'musicoff'} size={18} />
        </button>
        <button
          className="tb-icon"
          aria-label={sound ? 'Couper le son' : 'Activer le son'}
          title={sound ? 'Couper le son' : 'Activer le son'}
          onClick={() => useOS.getState().setSettings({ sound: !sound })}
        >
          <Glyph name={sound ? 'sound' : 'mute'} size={18} />
        </button>
        <button className="tb-clock" onClick={() => setClock((v) => !v)} aria-label="Horloge, date et phase de lune" aria-expanded={clock}>
          <span className="tb-time">{formatTime(d)}</span>
          <span className="tb-date">{d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</span>
        </button>
      </div>
      {clock && <ClockPopover onClose={() => setClock(false)} />}
    </nav>
  );
}
