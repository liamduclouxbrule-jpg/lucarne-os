import { Component, Suspense, useCallback, useRef, type ReactNode } from 'react';
import { APPS, closeWin, type AppProps } from './apps';
import { useOS, useUI, type WinState } from './store';
import { AppIcon, Glyph } from './icons';
import { sfx } from './sound';

export const TASKBAR_H = 64;

class AppErrorBoundary extends Component<{ children: ReactNode }, { error: boolean }> {
  override state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  override render() {
    if (this.state.error)
      return (
        <div className="app-error">
          <p className="title-font">Oups, cette page du carnet s'est froissée.</p>
          <button className="btn" onClick={() => this.setState({ error: false })}>
            Réessayer
          </button>
        </div>
      );
    return this.props.children;
  }
}

export function AppLoading() {
  return (
    <div className="app-loading" role="status" aria-label="Chargement">
      <span className="loader-dot" />
      <span className="loader-dot" />
      <span className="loader-dot" />
    </div>
  );
}

export function AppBody({ win, phone }: { win: WinState; phone: boolean }) {
  const def = APPS[win.app];
  const Comp = def.component;
  const setTitle = useCallback((t: string) => useOS.getState().updateWindow(win.id, { title: t }), [win.id]);
  const close = useCallback(() => closeWin(win.id), [win.id]);
  const props: AppProps = { win, props: win.props ?? {}, setTitle, close, phone };
  return (
    <AppErrorBoundary>
      <Suspense fallback={<AppLoading />}>
        <Comp {...props} />
      </Suspense>
    </AppErrorBoundary>
  );
}

type Edge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

export function computeRect(win: WinState, vw: number, vh: number) {
  if (win.max) return { x: 0, y: 0, w: vw, h: vh };
  if (win.snap === 'left') return { x: 0, y: 0, w: Math.round(vw / 2), h: vh };
  if (win.snap === 'right') return { x: Math.round(vw / 2), y: 0, w: vw - Math.round(vw / 2), h: vh };
  const w = Math.min(win.w, vw);
  const h = Math.min(win.h, vh);
  const x = Math.min(Math.max(win.x, -w + 120), vw - 120);
  const y = Math.min(Math.max(win.y, 0), vh - 44);
  return { x, y, w, h };
}

export function Window({ win, vw, vh }: { win: WinState; vw: number; vh: number }) {
  const focused = useOS((s) => s.focused === win.id);
  const closing = useUI((s) => s.closing.includes(win.id));
  const el = useRef<HTMLDivElement>(null);
  const def = APPS[win.app];
  const rect = computeRect(win, vw, vh);
  const os = useOS.getState;

  const startDrag = (e: React.PointerEvent) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
    const node = el.current!;
    os().focusWindow(win.id);
    const sx = e.clientX;
    const sy = e.clientY;
    let base = { ...rect };
    const wasDocked = win.max || win.snap;
    let moved = false;
    let preview: 'left' | 'right' | 'max' | null = null;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    node.classList.add('is-dragging');
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - sx;
      const dy = ev.clientY - sy;
      if (!moved && Math.hypot(dx, dy) < 4) return;
      if (!moved && wasDocked) {
        const r = win.restore ?? { x: win.x, y: win.y, w: win.w, h: win.h };
        const ratio = (sx - base.x) / base.w;
        base = { x: sx - r.w * ratio, y: sy - 18, w: r.w, h: r.h };
        os().updateWindow(win.id, { max: false, snap: null, ...base, restore: undefined });
      }
      moved = true;
      const nx = base.x + dx;
      const ny = Math.max(0, base.y + dy);
      node.style.transform = `translate3d(${nx}px, ${ny}px, 0)`;
      node.style.width = `${base.w}px`;
      node.style.height = `${base.h}px`;
      const p = ev.clientX < 8 ? 'left' : ev.clientX > vw - 8 ? 'right' : ev.clientY < 6 ? 'max' : null;
      if (p !== preview) {
        preview = p;
        useUI.getState().setSnapPreview(p);
      }
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      node.classList.remove('is-dragging');
      useUI.getState().setSnapPreview(null);
      if (!moved) return;
      const nx = base.x + (ev.clientX - sx);
      const ny = Math.max(0, base.y + (ev.clientY - sy));
      if (preview === 'max') {
        os().updateWindow(win.id, { x: nx, y: ny, w: base.w, h: base.h });
        os().toggleMax(win.id);
      } else if (preview) {
        os().updateWindow(win.id, { x: nx, y: ny, w: base.w, h: base.h });
        os().snapWindow(win.id, preview);
      } else os().updateWindow(win.id, { x: nx, y: ny, w: base.w, h: base.h });
      if (preview) sfx('click');
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  const startResize = (edge: Edge) => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const node = el.current!;
    os().focusWindow(win.id);
    const [minW, minH] = def.min ?? [320, 240];
    const sx = e.clientX;
    const sy = e.clientY;
    const b = { ...rect };
    if (win.max || win.snap) os().updateWindow(win.id, { max: false, snap: null, ...b });
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    node.classList.add('is-dragging');
    let cur = { ...b };
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - sx;
      const dy = ev.clientY - sy;
      let { x, y, w, h } = b;
      if (edge.includes('e')) w = Math.max(minW, b.w + dx);
      if (edge.includes('s')) h = Math.max(minH, b.h + dy);
      if (edge.includes('w')) {
        w = Math.max(minW, b.w - dx);
        x = b.x + b.w - w;
      }
      if (edge.includes('n')) {
        h = Math.max(minH, b.h - dy);
        y = Math.max(0, b.y + b.h - h);
      }
      cur = { x, y, w, h };
      node.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      node.style.width = `${w}px`;
      node.style.height = `${h}px`;
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      node.classList.remove('is-dragging');
      os().updateWindow(win.id, cur);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  if (win.min) return null;
  const docked = win.max || win.snap;
  return (
    <section
      ref={el}
      className={`win${focused ? ' is-focused' : ''}${closing ? ' is-closing' : ''}${docked ? ' is-docked' : ''}`}
      style={{ transform: `translate3d(${rect.x}px, ${rect.y}px, 0)`, width: rect.w, height: rect.h, zIndex: win.z }}
      onPointerDownCapture={() => !focused && os().focusWindow(win.id)}
      aria-label={win.title}
      role="dialog"
      data-app={win.app}
    >
      <header className="win-head" onPointerDown={startDrag} onDoubleClick={(e) => !(e.target as HTMLElement).closest('button') && os().toggleMax(win.id)}>
        <span className="win-icon">
          <AppIcon app={win.app} />
        </span>
        <h2 className="win-title">{win.title}</h2>
        <div className="win-ctrls">
          <button className="win-btn is-min" aria-label="Réduire" title="Réduire (Alt+M)" onClick={() => (sfx('min'), os().minimizeWindow(win.id))}>
            <Glyph name="min" size={14} />
          </button>
          <button className="win-btn is-max" aria-label={docked ? 'Restaurer' : 'Agrandir'} title="Agrandir (Alt+↑)" onClick={() => os().toggleMax(win.id)}>
            <Glyph name={docked ? 'restore' : 'max'} size={14} />
          </button>
          <button className="win-btn is-close" aria-label="Fermer" title="Fermer (Alt+W)" onClick={() => closeWin(win.id)}>
            <Glyph name="close" size={14} />
          </button>
        </div>
      </header>
      <div className="win-body">
        <AppBody win={win} phone={false} />
      </div>
      {!win.max &&
        (['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'] as Edge[]).map((e) => <div key={e} className={`win-rs rs-${e}`} onPointerDown={startResize(e)} />)}
    </section>
  );
}
