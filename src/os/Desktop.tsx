import { useEffect, useMemo, useState } from 'react';
import { APPS, APP_ORDER, closeWin, isAvailable, openApp } from './apps';
import { useOS, useUI } from './store';
import { AppIcon } from './icons';
import { Window, TASKBAR_H } from './Window';
import { Taskbar } from './Taskbar';
import { Launcher } from './Launcher';
import { Notices } from './Notices';
import { VeluneWidget } from './Widget';
import { makeSequenceDetector } from './konami';
import { discover } from './secrets';
import { sfx } from './sound';

function useViewport() {
  const [vp, setVp] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  useEffect(() => {
    const h = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', h);
    return () => window.removeEventListener('resize', h);
  }, []);
  return vp;
}

const isTyping = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
};

function DesktopIcons() {
  const [sel, setSel] = useState<string | null>(null);
  useOS((s) => s.progress.finale);
  const highlight = useUI((s) => s.highlight);
  const apps = APP_ORDER.filter((a) => APPS[a].desktop && isAvailable(a));
  return (
    <div className="desk-icons" role="list" aria-label="Icônes du bureau">
      {apps.map((a) => (
        <div role="listitem" key={a}>
          <button
            className={`desk-icon${sel === a ? ' is-sel' : ''}${highlight === a ? ' is-highlight' : ''}`}
            data-app={a}
            onClick={(e) => {
              setSel(a);
              // un seul clic suffit au toucher ; double-clic à la souris
              if (e.detail === 0 || (e.nativeEvent as PointerEvent).pointerType === 'touch') openApp(a);
            }}
            onDoubleClick={() => openApp(a)}
            onBlur={() => setSel((s) => (s === a ? null : s))}
            title={`${APPS[a].name} — ${APPS[a].desc} (double-clic)`}
          >
            <span className="desk-icon-img">
              <AppIcon app={a} />
            </span>
            <span className="desk-icon-label">{APPS[a].name}</span>
          </button>
        </div>
      ))}
    </div>
  );
}

function Switcher() {
  const idx = useUI((s) => s.switcher);
  const windows = useOS((s) => s.windows);
  const list = useMemo(() => [...windows].sort((a, b) => b.z - a.z), [windows]);
  if (idx === null || list.length === 0) return null;
  const cur = list[idx % list.length];
  return (
    <div className="switcher" role="listbox" aria-label="Fenêtres ouvertes">
      {list.map((w) => (
        <div key={w.id} className={`switcher-item${w.id === cur.id ? ' is-sel' : ''}`} role="option" aria-selected={w.id === cur.id}>
          <span className="switcher-icon">
            <AppIcon app={w.app} />
          </span>
          <span className="switcher-title">{w.title}</span>
        </div>
      ))}
    </div>
  );
}

export function Desktop() {
  const windows = useOS((s) => s.windows);
  const snapPreview = useUI((s) => s.snapPreview);
  const vp = useViewport();
  const vh = vp.h - TASKBAR_H;

  useEffect(() => {
    const konami = makeSequenceDetector(() => discover('konami'));
    const sortedWins = () => [...useOS.getState().windows].sort((a, b) => b.z - a.z);
    const down = (e: KeyboardEvent) => {
      const os = useOS.getState();
      const ui = useUI.getState();
      if (!isTyping(e.target)) konami(e.key);
      if (e.key === 'Escape') {
        if (ui.switcher !== null) ui.set({ switcher: null });
        else if (ui.launcher) ui.setLauncher(false);
        return;
      }
      if (!e.altKey) return;
      const f = os.focused;
      const k = e.key.toLowerCase();
      if (e.code === 'Space' || k === ' ') {
        e.preventDefault();
        ui.setLauncher(!ui.launcher);
      } else if (k === 'j' || e.code === 'Backquote' || k === '²') {
        e.preventDefault();
        if (sortedWins().length) ui.set({ switcher: (ui.switcher ?? 0) + 1 });
      } else if (f && k === 'w') {
        e.preventDefault();
        closeWin(f);
      } else if (f && k === 'm') {
        e.preventDefault();
        sfx('min');
        os.minimizeWindow(f);
      } else if (f && e.key === 'ArrowUp') {
        e.preventDefault();
        os.toggleMax(f);
      } else if (f && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault();
        os.snapWindow(f, e.key === 'ArrowLeft' ? 'left' : 'right');
      }
    };
    const up = (e: KeyboardEvent) => {
      const ui = useUI.getState();
      if (e.key === 'Alt' && ui.switcher !== null) {
        const list = sortedWins();
        const w = list[ui.switcher % list.length];
        if (w) useOS.getState().focusWindow(w.id);
        ui.set({ switcher: null });
      }
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  return (
    <div className="desktop">
      <div className="desk-area" style={{ bottom: TASKBAR_H }}>
        <DesktopIcons />
        <VeluneWidget />
        {snapPreview && <div className={`snap-preview is-${snapPreview}`} aria-hidden="true" />}
        {windows.map((w) => (
          <Window key={w.id} win={w} vw={vp.w} vh={vh} />
        ))}
      </div>
      <Launcher />
      <Taskbar />
      <Notices />
      <Switcher />
    </div>
  );
}
