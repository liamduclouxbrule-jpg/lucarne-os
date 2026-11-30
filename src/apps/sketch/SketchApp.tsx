import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppProps } from '../../os/apps';
import { useOS, useUI } from '../../os/store';
import { Glyph } from '../../os/icons';
import { sfx } from '../../os/sound';
import { HOME, getNode, normalizePath } from '../../content/vfs';
import { currentTree } from '../../content/useVfs';
import './sketch.css';

const CW = 1200;
const CH = 840;
const PAPER = '#fbf7ee';
type Tool = 'pen' | 'brush' | 'marker' | 'eraser';
interface Stroke {
  tool: Tool;
  color: string;
  size: number;
  pts: [number, number, number][]; // x, y, pression
}

const COLORS = ['#1b2130', '#f2542d', '#0fa3a3', '#f2b134', '#6c8a2e', '#8b5cf6', '#ff7a8a', '#7a5537', '#ffffff'];
const TOOLS: [Tool, string][] = [
  ['pen', 'Plume'],
  ['brush', 'Pinceau'],
  ['marker', 'Feutre'],
  ['eraser', 'Gomme'],
];

function drawStroke(ctx: CanvasRenderingContext2D, s: Stroke) {
  const p = s.pts;
  if (!p.length) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = s.tool === 'eraser' ? PAPER : s.color;
  ctx.fillStyle = ctx.strokeStyle;
  ctx.globalAlpha = s.tool === 'marker' ? 0.45 : s.tool === 'brush' ? 0.9 : 1;
  if (s.tool === 'marker') ctx.globalCompositeOperation = 'multiply';
  if (p.length === 1) {
    ctx.beginPath();
    ctx.arc(p[0][0], p[0][1], s.size / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }
  if (s.tool === 'brush') {
    // largeur variable selon la pression / vitesse
    for (let i = 1; i < p.length; i++) {
      const [x0, y0, w0] = p[i - 1];
      const [x1, y1, w1] = p[i];
      ctx.lineWidth = s.size * (0.35 + 0.65 * ((w0 + w1) / 2));
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
  } else {
    ctx.lineWidth = s.tool === 'marker' ? s.size * 1.6 : s.size;
    ctx.beginPath();
    ctx.moveTo(p[0][0], p[0][1]);
    for (let i = 1; i < p.length - 1; i++) {
      const mx = (p[i][0] + p[i + 1][0]) / 2;
      const my = (p[i][1] + p[i + 1][1]) / 2;
      ctx.quadraticCurveTo(p[i][0], p[i][1], mx, my);
    }
    ctx.lineTo(p[p.length - 1][0], p[p.length - 1][1]);
    ctx.stroke();
  }
  ctx.restore();
}

export default function SketchApp({ props, win, phone, setTitle }: AppProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [tool, setTool] = useState<Tool>('pen');
  const [color, setColor] = useState(COLORS[0]);
  const [size, setSize] = useState(6);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [redo, setRedo] = useState<Stroke[]>([]);
  const [base, setBase] = useState<HTMLImageElement | null>(null);
  const [name, setName] = useState(() => `croquis_${new Date().toISOString().slice(0, 10)}_${Math.floor(Math.random() * 900 + 100)}.png`);
  const [saving, setSaving] = useState(false);
  const cur = useRef<Stroke | null>(null);
  const last = useRef<{ x: number; y: number; t: number } | null>(null);

  useEffect(() => setTitle(`Croquis — ${name}`), [name, setTitle]);

  // Ouvrir un croquis existant
  useEffect(() => {
    if (typeof props.path !== 'string') return;
    const p = normalizePath(props.path);
    const n = getNode(currentTree(), p);
    if (!n?.dataUrl) return;
    const img = new Image();
    img.onload = () => {
      setBase(img);
      setStrokes([]);
      setRedo([]);
      setName(n.name);
    };
    img.src = n.dataUrl;
  }, [props.path, win.nonce]);

  const redraw = useCallback(
    (list: Stroke[]) => {
      const ctx = canvas.current?.getContext('2d');
      if (!ctx) return;
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = PAPER;
      ctx.fillRect(0, 0, CW, CH);
      if (base) ctx.drawImage(base, 0, 0, CW, CH);
      for (const s of list) drawStroke(ctx, s);
    },
    [base],
  );

  useEffect(() => redraw(strokes), [strokes, redraw]);

  const toCanvas = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * CW, y: ((e.clientY - r.top) / r.height) * CH };
  };

  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const { x, y } = toCanvas(e);
    cur.current = { tool, color, size, pts: [[x, y, e.pressure || 0.6]] };
    last.current = { x, y, t: performance.now() };
    const ctx = canvas.current!.getContext('2d')!;
    drawStroke(ctx, cur.current);
  };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = cur.current;
    if (!s) return;
    const ctx = canvas.current!.getContext('2d')!;
    const events = (e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent]) as PointerEvent[];
    for (const ev of events) {
      const r = canvas.current!.getBoundingClientRect();
      const x = ((ev.clientX - r.left) / r.width) * CW;
      const y = ((ev.clientY - r.top) / r.height) * CH;
      const l = last.current!;
      const t = performance.now();
      const speed = Math.hypot(x - l.x, y - l.y) / Math.max(1, t - l.t);
      const pr = ev.pointerType === 'pen' ? ev.pressure : Math.max(0.15, Math.min(1, 1.1 - speed * 0.35));
      s.pts.push([x, y, pr]);
      last.current = { x, y, t };
    }
    // dessin incrémental des derniers segments
    const tail: Stroke = { ...s, pts: s.pts.slice(-Math.min(s.pts.length, events.length + 2)) };
    if (s.tool === 'marker') {
      redraw(strokes);
      drawStroke(ctx, s);
    } else drawStroke(ctx, tail);
  };
  const up = () => {
    const s = cur.current;
    if (!s) return;
    cur.current = null;
    setStrokes((l) => [...l, s]);
    setRedo([]);
  };

  const undo = () => {
    if (!strokes.length) return;
    setRedo((r) => [...r, strokes[strokes.length - 1]]);
    setStrokes((l) => l.slice(0, -1));
  };
  const doRedo = () => {
    if (!redo.length) return;
    setStrokes((l) => [...l, redo[redo.length - 1]]);
    setRedo((r) => r.slice(0, -1));
  };

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (useOS.getState().focused !== win.id) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) doRedo();
        else undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        doRedo();
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });

  const exportUrl = (scale = 1) => {
    const c = canvas.current!;
    if (scale === 1) return c.toDataURL('image/png');
    const t = document.createElement('canvas');
    t.width = Math.round(CW * scale);
    t.height = Math.round(CH * scale);
    t.getContext('2d')!.drawImage(c, 0, 0, t.width, t.height);
    return t.toDataURL('image/png');
  };

  const save = () => {
    const clean = name.replace(/[/\\]/g, '_').replace(/\.png$/i, '') + '.png';
    const url = exportUrl(0.75);
    if (url.length > 1_600_000) {
      useUI.getState().notify({ icon: 'info', title: 'Croquis trop lourd', body: 'Le disque d’Iris est presque plein. Télécharge-le plutôt en PNG.', timeout: 5000 });
      return;
    }
    try {
      useOS.getState().saveUserFile({ path: `${HOME}/Images/Croquis/${clean}`, kind: 'sketch', content: url, created: Date.now() });
      setName(clean);
      sfx('notify');
      useUI.getState().notify({ icon: 'info', title: 'Croquis enregistré', body: `Images › Croquis › ${clean}`, timeout: 4000 });
    } catch {
      useUI.getState().notify({ icon: 'info', title: 'Enregistrement impossible', body: 'Le stockage du navigateur est plein.', timeout: 5000 });
    }
    setSaving(false);
  };

  const download = () => {
    canvas.current!.toBlob((b) => {
      if (!b) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = name.endsWith('.png') ? name : `${name}.png`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }, 'image/png');
  };

  return (
    <div className={`sketch${phone ? ' is-phone' : ''}`}>
      <div className="sk-toolbar" role="toolbar" aria-label="Outils de dessin">
        <div className="tabs sk-tools" role="tablist" aria-label="Outil">
          {TOOLS.map(([t, l]) => (
            <button key={t} role="tab" aria-selected={tool === t} className="tab" onClick={() => setTool(t)}>
              {l}
            </button>
          ))}
        </div>
        <div className="sk-colors" role="radiogroup" aria-label="Couleur">
          {COLORS.map((c) => (
            <button key={c} role="radio" aria-checked={color === c} aria-label={`Couleur ${c}`} className={`sk-swatch${color === c ? ' is-on' : ''}`} style={{ background: c }} onClick={() => setColor(c)} />
          ))}
          <label className="sk-custom" title="Autre couleur">
            <input type="color" value={color} onChange={(e) => setColor(e.target.value)} aria-label="Couleur personnalisée" />
          </label>
        </div>
        <label className="sk-size">
          <span className="sk-size-dot" style={{ width: Math.max(4, size / 2), height: Math.max(4, size / 2), background: tool === 'eraser' ? 'var(--ink-3)' : color }} />
          <input type="range" min={1} max={40} value={size} onChange={(e) => setSize(+e.target.value)} aria-label="Épaisseur" />
        </label>
        <div className="sk-actions">
          <button className="btn btn-ghost btn-icon" onClick={undo} disabled={!strokes.length} aria-label="Annuler (Ctrl+Z)" title="Annuler (Ctrl+Z)">
            <Glyph name="undo" />
          </button>
          <button className="btn btn-ghost btn-icon" onClick={doRedo} disabled={!redo.length} aria-label="Rétablir (Ctrl+Y)" title="Rétablir (Ctrl+Y)">
            <Glyph name="redo" />
          </button>
          <button className="btn btn-ghost btn-icon" onClick={() => (setStrokes([]), setRedo([]), setBase(null))} aria-label="Tout effacer" title="Tout effacer">
            <Glyph name="trash" />
          </button>
          <button className="btn btn-sm" onClick={() => setSaving(true)}>
            <Glyph name="save" size={14} /> Enregistrer
          </button>
          <button className="btn btn-sm" onClick={download}>
            <Glyph name="download" size={14} /> PNG
          </button>
        </div>
      </div>
      <div className="sk-stage">
        <canvas ref={canvas} width={CW} height={CH} className="sk-canvas" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-label="Feuille de dessin" />
      </div>
      {saving && (
        <div className="sk-save" role="dialog" aria-label="Enregistrer le croquis">
          <form
            className="sk-save-box"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <label className="small">
              Nom du fichier (dans Images › Croquis)
              <input className="field" autoFocus value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <div className="sk-save-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setSaving(false)}>
                Annuler
              </button>
              <button type="submit" className="btn btn-primary">
                Enregistrer
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
