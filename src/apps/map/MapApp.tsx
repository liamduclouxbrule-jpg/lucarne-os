import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AppProps } from '../../os/apps';
import { isAvailable, openApp } from '../../os/apps';
import { useOS } from '../../os/store';
import { discover } from '../../os/secrets';
import { sfx } from '../../os/sound';
import { Glyph } from '../../os/icons';
import { useElementWidth } from '../../os/hooks';
import { HABITATS, SECRET_GRID, toGrid, fromGrid, type HabitatId } from '../../world/island';
import { CREATURES } from '../../world/creatures';
import { creatureSVG } from '../../world/genome';
import { NOTES, NOTE_REGION } from '../../content/notes';
import { mulberry32 } from '../../world/rng';
import { generateMap, mapToWorld, MAP_RES, REGION_IDS, worldToMap, type MapData } from './mapRender';
import { PLACES, SIDES, SIDE_ANGLE, SIDE_NAMES, placesOn, tourArc, tourPoint, type PlaceId, type Side } from '../../world/places';
import { useUI } from '../../os/store';
import './map.css';

let cached: MapData | null = null;

interface View {
  s: number; // pixels par unité de carte
  ox: number;
  oy: number;
}

export function parseGoto(input: string): { e: number; n: number } | null {
  const m = /(\d{1,4})(?:[.,]\d+)?\D+?(\d{1,4})/.exec(input.replace(/[EeNn]/g, ' '));
  if (!m) return null;
  const e = +m[1];
  const n = +m[2];
  if (e > 1000 || n > 1000) return null;
  return { e, n };
}
export const isSecretSpot = (e: number, n: number) => Math.hypot(e - SECRET_GRID.e, n - SECRET_GRID.n) <= 30;

function useRevealed(): Set<HabitatId> {
  const read = useOS((s) => s.progress.notesRead);
  const ilot = useOS((s) => s.progress.ilot);
  return useMemo(() => {
    const set = new Set<HabitatId>(['anse']);
    for (const id of read) {
      const r = NOTE_REGION[id];
      if (r) set.add(r);
    }
    if (ilot) set.add('ilot');
    return set;
  }, [read, ilot]);
}

function buildFog(data: MapData, revealed: Set<HabitatId>): HTMLCanvasElement {
  const N = MAP_RES;
  const c = document.createElement('canvas');
  c.width = N;
  c.height = N;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(N, N);
  const r = mulberry32(7);
  const ilotIdx = REGION_IDS.indexOf('ilot');
  for (let k = 0; k < N * N; k++) {
    const reg = data.regions[k];
    if (reg === 255 || reg === ilotIdx) continue;
    const id = REGION_IDS[reg];
    if (revealed.has(id)) continue;
    const a = 0.86 + r() * 0.12;
    img.data[k * 4] = 236;
    img.data[k * 4 + 1] = 229;
    img.data[k * 4 + 2] = 214;
    img.data[k * 4 + 3] = Math.round(a * 255);
  }
  ctx.putImageData(img, 0, 0);
  const soft = document.createElement('canvas');
  soft.width = N;
  soft.height = N;
  const s = soft.getContext('2d')!;
  s.filter = 'blur(4px)';
  s.drawImage(c, 0, 0);
  s.filter = 'none';
  // hachures « terra incognita »
  s.globalCompositeOperation = 'source-atop';
  s.strokeStyle = 'rgba(120,110,90,0.18)';
  s.lineWidth = 1;
  for (let x = -N; x < N; x += 7) {
    s.beginPath();
    s.moveTo(x, 0);
    s.lineTo(x + N, N);
    s.stroke();
  }
  // L'îlot caché : recouvert par la mer voisine (invisible tant que les coordonnées ne sont pas trouvées)
  if (!revealed.has('ilot')) {
    const base = data.base.getContext('2d')!.getImageData(0, 0, N, N).data;
    const sea = s.createImageData(N, N);
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const k = j * N + i;
        if (data.regions[k] !== ilotIdx) continue;
        const src = j * N + Math.max(0, i - 110);
        sea.data[k * 4] = base[src * 4];
        sea.data[k * 4 + 1] = base[src * 4 + 1];
        sea.data[k * 4 + 2] = base[src * 4 + 2];
        sea.data[k * 4 + 3] = 255;
      }
    }
    const tmp = document.createElement('canvas');
    tmp.width = N;
    tmp.height = N;
    tmp.getContext('2d')!.putImageData(sea, 0, 0);
    s.globalCompositeOperation = 'source-over';
    s.filter = 'blur(1.5px)';
    s.drawImage(tmp, 0, 0);
    s.filter = 'none';
  }
  return soft;
}

export default function MapApp({ props, win, setTitle }: AppProps) {
  const [data, setData] = useState<MapData | null>(cached);
  const [progress, setProgress] = useState(cached ? 1 : 0);
  const [sel, setSel] = useState<HabitatId | null>(null);
  const [coords, setCoords] = useState<{ e: number; n: number } | null>(null);
  const [goto, setGoto] = useState('');
  const [marker, setMarker] = useState<{ x: number; y: number } | null>(null);
  const [gotoMsg, setGotoMsg] = useState<string | null>(null);
  const revealed = useRevealed();
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<View>({ s: 1, ox: 0, oy: 0 });
  const fog = useRef<HTMLCanvasElement | null>(null);
  const reveal = useRef<{ id: HabitatId; t0: number } | null>(null);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const narrow = width > 0 && width < 700;
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const dragInfo = useRef<{ x: number; y: number; moved: boolean; pinch?: number } | null>(null);
  const raf = useRef(0);
  const side = useOS((s) => (s.progress.side ?? 'sud') as Side);
  const placesSeen = useOS((s) => s.progress.places ?? ['station']);
  /** Le tour de l'île en voilier, animé sur la carte. */
  const tour = useRef<{ from: Side; to: Side; a0: number; a1: number; t0: number; dur: number; place: PlaceId | null } | null>(null);
  const [sailing, setSailing] = useState<Side | null>(null);

  useEffect(() => {
    if (cached) return;
    let alive = true;
    generateMap((p) => alive && setProgress(p)).then((d) => {
      cached = d;
      if (alive) setData(d);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (data) fog.current = buildFog(data, revealed);
  }, [data, revealed]);

  const fit = useCallback(() => {
    const c = canvas.current;
    if (!c) return;
    const w = c.clientWidth;
    const h = c.clientHeight;
    const s = Math.min(w, h) * 0.98;
    view.current = { s, ox: (w - s) / 2, oy: (h - s) / 2 };
  }, []);

  const focusWorld = useCallback((x: number, y: number, zoom = 1.7) => {
    const c = canvas.current;
    if (!c) return;
    const { u, v } = worldToMap(x, y);
    const s = Math.min(c.clientWidth, c.clientHeight) * zoom;
    view.current = { s, ox: c.clientWidth / 2 - u * s, oy: c.clientHeight / 2 - v * s };
  }, []);

  const draw = useCallback(() => {
    const c = canvas.current;
    if (!c || !data) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = c.clientWidth;
    const h = c.clientHeight;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    const ctx = c.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#e9e0cb';
    ctx.fillRect(0, 0, w, h);
    const { s, ox, oy } = view.current;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(data.base, ox, oy, s, s);
    if (fog.current) {
      ctx.save();
      const rv = reveal.current;
      if (rv) {
        const t = Math.min(1, (performance.now() - rv.t0) / 1600);
        ctx.globalAlpha = 1;
        ctx.drawImage(fog.current, ox, oy, s, s);
        // halo de révélation
        const { u, v } = worldToMap(...HABITATS[rv.id].c);
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = `rgba(255,207,90,${1 - t})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ox + u * s, oy + v * s, 10 + t * s * 0.12, 0, Math.PI * 2);
        ctx.stroke();
        if (t >= 1) reveal.current = null;
      } else ctx.drawImage(fog.current, ox, oy, s, s);
      ctx.restore();
    }
    // Quadrillage de Velune
    ctx.font = '600 10px Atkinson, sans-serif';
    ctx.strokeStyle = 'rgba(40,46,60,0.13)';
    ctx.fillStyle = 'rgba(40,46,60,0.55)';
    ctx.lineWidth = 1;
    for (let g = 0; g <= 1000; g += 100) {
      const a = worldToMap(g / 1000, 0).u * s + ox;
      const b = worldToMap(0, 1 - g / 1000).v * s + oy;
      if (a > 0 && a < w) {
        ctx.beginPath();
        ctx.moveTo(a, 0);
        ctx.lineTo(a, h);
        ctx.stroke();
        ctx.fillText(`E ${g}`, a + 3, 12);
      }
      if (b > 0 && b < h) {
        ctx.beginPath();
        ctx.moveTo(0, b);
        ctx.lineTo(w, b);
        ctx.stroke();
        ctx.fillText(`N ${g}`, 4, b - 3);
      }
    }
    // Étiquettes des régions
    for (const id of REGION_IDS) {
      if (id === 'ilot' && !revealed.has('ilot')) continue;
      const hb = HABITATS[id];
      const { u, v } = worldToMap(hb.c[0], hb.c[1]);
      const x = ox + u * s;
      const y = oy + v * s;
      const known = revealed.has(id);
      ctx.textAlign = 'center';
      ctx.font = `${known ? 'italic 400' : '600'} ${Math.max(12, Math.min(18, s / 40))}px Fraunces, Georgia, serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(245,240,230,0.85)';
      const label = known ? hb.name : '?';
      ctx.strokeText(label, x, y);
      ctx.fillStyle = known ? '#2b2f3a' : '#7c705a';
      ctx.fillText(label, x, y);
      if (sel === id) {
        ctx.strokeStyle = '#f2542d';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(x, y - 5, 26 + Math.sin(performance.now() / 300) * 3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    ctx.textAlign = 'left';
    // --- Navigation : route autour de l'île, bouées des mouillages, lieux aperçus, voilier
    const W2S = (x: number, y: number) => {
      const q = worldToMap(x, y);
      return [ox + q.u * s, oy + q.v * s] as const;
    };
    ctx.save();
    ctx.setLineDash([3, 6]);
    ctx.strokeStyle = 'rgba(27,33,48,0.28)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let a = 0; a <= Math.PI * 2 + 0.01; a += 0.05) {
      const [x, y] = W2S(...tourPoint(a));
      if (a === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    for (const sd of SIDES) {
      const [x, y] = W2S(...tourPoint(SIDE_ANGLE[sd]));
      const here = sd === side && !tour.current;
      ctx.fillStyle = here ? '#f2542d' : '#f5f0e6';
      ctx.strokeStyle = '#1b2130';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = here ? '#fff' : '#1b2130';
      ctx.font = '700 9px Atkinson, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(sd[0].toUpperCase(), x, y + 3);
      ctx.font = '600 10px Atkinson, sans-serif';
      ctx.fillStyle = 'rgba(27,33,48,0.75)';
      ctx.fillText(SIDE_NAMES[sd], x, y + (SIDE_ANGLE[sd] > 0 ? 20 : -12));
    }
    for (const pl of PLACES) {
      if (!placesSeen.includes(pl.id)) continue;
      const [x, y] = W2S(pl.world[0], pl.world[1]);
      ctx.fillStyle = '#ffcf5a';
      ctx.strokeStyle = '#1b2130';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y - 6);
      ctx.lineTo(x + 5, y);
      ctx.lineTo(x, y + 6);
      ctx.lineTo(x - 5, y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.font = 'italic 600 11px Fraunces, Georgia, serif';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(245,240,230,0.9)';
      ctx.textAlign = 'left';
      ctx.strokeText(pl.name, x + 8, y + 4);
      ctx.fillStyle = '#1b2130';
      ctx.fillText(pl.name, x + 8, y + 4);
    }
    // le voilier
    let ba = SIDE_ANGLE[side];
    let dirSign = 1;
    const tr = tour.current;
    if (tr) {
      const u = Math.min(1, (performance.now() - tr.t0) / tr.dur);
      const e = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
      ba = tr.a0 + (tr.a1 - tr.a0) * e;
      dirSign = Math.sign(tr.a1 - tr.a0) || 1;
      // sillage
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let k = 0; k <= 24; k++) {
        const a = tr.a0 + (ba - tr.a0) * (k / 24);
        const [x, y] = W2S(...tourPoint(a));
        if (k === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      if (u >= 1) finishTour();
    }
    {
      const [bx, by] = W2S(...tourPoint(ba));
      const [nx, ny] = W2S(...tourPoint(ba + 0.02 * dirSign));
      const heading = Math.atan2(ny - by, nx - bx);
      const flip = Math.cos(heading) < 0 ? -1 : 1;
      const bob = Math.sin(performance.now() / 300) * 1.2;
      ctx.translate(bx, by + bob);
      ctx.scale(flip, 1);
      ctx.fillStyle = '#7a4a2c';
      ctx.strokeStyle = '#1b2130';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-11, -2);
      ctx.lineTo(11, -2);
      ctx.lineTo(7, 4);
      ctx.lineTo(-8, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-1, -2);
      ctx.lineTo(-1, -22);
      ctx.stroke();
      ctx.fillStyle = '#fbf5e6';
      ctx.beginPath();
      ctx.moveTo(-2, -21);
      ctx.lineTo(-2, -4);
      ctx.lineTo(-13, -4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(1, -19);
      ctx.lineTo(1, -4);
      ctx.lineTo(9, -4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e0503a';
      ctx.fillRect(-1, -25, -6, 3);
    }
    ctx.restore();
    if (marker) {
      const m = worldToMap(marker.x, marker.y);
      const mx = ox + m.u * s;
      const my = oy + m.v * s;
      ctx.strokeStyle = '#f2542d';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(mx - 8, my - 8);
      ctx.lineTo(mx + 8, my + 8);
      ctx.moveTo(mx + 8, my - 8);
      ctx.lineTo(mx - 8, my + 8);
      ctx.stroke();
    }
    // Rose des vents
    ctx.save();
    ctx.translate(w - 38, h - 44);
    ctx.fillStyle = 'rgba(245,240,230,0.9)';
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1b2130';
    ctx.beginPath();
    ctx.moveTo(0, -20);
    ctx.lineTo(5, 0);
    ctx.lineTo(-5, 0);
    ctx.fill();
    ctx.fillStyle = '#f2542d';
    ctx.beginPath();
    ctx.moveTo(0, 20);
    ctx.lineTo(5, 0);
    ctx.lineTo(-5, 0);
    ctx.fill();
    ctx.font = '800 10px Fraunces, serif';
    ctx.fillStyle = '#1b2130';
    ctx.textAlign = 'center';
    ctx.fillText('N', 0, -24 + 0);
    ctx.restore();
  }, [data, revealed, sel, marker, side, placesSeen]);

  /** Arrivée au mouillage : la côte change sur le fond d'écran, les lieux de ce côté apparaissent. */
  const finishTour = () => {
    const tr = tour.current;
    if (!tr) return;
    tour.current = null;
    setSailing(null);
    const st = useOS.getState();
    const seen = st.progress.places ?? ['station'];
    const fresh = placesOn(tr.to).filter((p) => !seen.includes(p.id));
    st.patchProgress({ side: tr.to, place: tr.place, places: [...seen, ...fresh.map((p) => p.id)] });
    sfx(fresh.length ? 'secret' : 'click');
    if (fresh.length)
      useUI.getState().notify({
        icon: 'info',
        title: fresh.length === 1 ? `Nouveau lieu en vue : ${fresh[0].name}` : `${fresh.length} nouveaux lieux en vue`,
        body: `${fresh.map((p) => p.blurb).join(' ')} Clique dessus sur le fond d'écran pour y accoster.`,
        timeout: 7000,
      });
  };

  const startTour = (to: Side, place: PlaceId | null = null) => {
    if (tour.current) return;
    const from = (useOS.getState().progress.side ?? 'sud') as Side;
    if (to === from) {
      useOS.getState().patchProgress({ place });
      return;
    }
    const { a0, a1 } = tourArc(from, to);
    const reduced = useOS.getState().settings.motion === 'reduce' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    tour.current = { from, to, a0, a1, t0: performance.now(), dur: reduced ? 400 : 1400 + Math.abs(a1 - a0) * 900, place };
    useOS.getState().patchProgress({ place: null });
    setSailing(to);
    sfx('open');
  };

  // Boucle de rendu légère (animations de sélection et de révélation)
  useEffect(() => {
    const loop = () => {
      draw();
      raf.current = requestAnimationFrame(loop);
    };
    raf.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf.current);
  }, [draw]);

  useEffect(() => {
    if (!data) return;
    const c = canvas.current;
    if (!c) return;
    const ro = new ResizeObserver(() => fit());
    ro.observe(c);
    fit();
    return () => ro.disconnect();
  }, [data, fit]);

  // Ouverture ciblée (note, mail, bestiaire)
  useEffect(() => {
    if (!data || typeof props.region !== 'string') return;
    const id = props.region as HabitatId;
    queueMicrotask(() => {
      setSel(id);
      focusWorld(HABITATS[id].c[0], HABITATS[id].c[1], 1.6);
    });
  }, [data, props.region, win.nonce, focusWorld]);

  useEffect(() => {
    setTitle(sel ? `Carte — ${revealed.has(sel) ? HABITATS[sel].name : 'Zone inexplorée'}` : 'Carte de Velune');
  }, [sel, revealed, setTitle]);

  const toWorld = (clientX: number, clientY: number) => {
    const r = canvas.current!.getBoundingClientRect();
    const { s, ox, oy } = view.current;
    return mapToWorld((clientX - r.left - ox) / s, (clientY - r.top - oy) / s);
  };

  const zoomAt = (cx: number, cy: number, f: number) => {
    const v = view.current;
    const r = canvas.current!.getBoundingClientRect();
    const px = cx - r.left;
    const py = cy - r.top;
    const ns = Math.max(Math.min(r.width, r.height) * 0.6, Math.min(v.s * f, Math.min(r.width, r.height) * 8));
    const k = ns / v.s;
    view.current = { s: ns, ox: px - (px - v.ox) * k, oy: py - (py - v.oy) * k };
  };

  const onDown = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      dragInfo.current = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, moved: true, pinch: Math.hypot(a.x - b.x, a.y - b.y) };
    } else dragInfo.current = { x: e.clientX, y: e.clientY, moved: false };
  };
  const onMove = (e: React.PointerEvent) => {
    const w = toWorld(e.clientX, e.clientY);
    setCoords(toGrid(w.x, w.y));
    const d = dragInfo.current;
    if (!d || !pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2 && d.pinch) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      zoomAt(mx, my, dist / d.pinch);
      view.current.ox += mx - d.x;
      view.current.oy += my - d.y;
      dragInfo.current = { x: mx, y: my, moved: true, pinch: dist };
      return;
    }
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 5) return;
    view.current.ox += dx;
    view.current.oy += dy;
    dragInfo.current = { x: e.clientX, y: e.clientY, moved: true };
  };
  const onUp = (e: React.PointerEvent) => {
    const d = dragInfo.current;
    pointers.current.delete(e.pointerId);
    if (pointers.current.size > 0) return;
    dragInfo.current = null;
    if (!d || d.moved || !data) return;
    {
      const r = canvas.current!.getBoundingClientRect();
      const { s, ox, oy } = view.current;
      const px = e.clientX - r.left;
      const py = e.clientY - r.top;
      const near = (x: number, y: number, rad: number) => {
        const q = worldToMap(x, y);
        return Math.hypot(ox + q.u * s - px, oy + q.v * s - py) < rad;
      };
      for (const sd of SIDES)
        if (near(...tourPoint(SIDE_ANGLE[sd]), 16)) {
          startTour(sd);
          return;
        }
      for (const pl of PLACES)
        if (placesSeen.includes(pl.id) && near(pl.world[0], pl.world[1], 12)) {
          startTour(pl.side, pl.id);
          return;
        }
    }
    const w = toWorld(e.clientX, e.clientY);
    const { u, v } = worldToMap(w.x, w.y);
    const i = Math.floor(u * MAP_RES);
    const j = Math.floor(v * MAP_RES);
    if (i < 0 || j < 0 || i >= MAP_RES || j >= MAP_RES) return setSel(null);
    const reg = data.regions[j * MAP_RES + i];
    const id = reg === 255 ? null : REGION_IDS[reg];
    if (id === 'ilot' && !revealed.has('ilot')) return setSel(null);
    setSel(id);
    if (id) sfx('click');
  };

  const submitGoto = (e: React.FormEvent) => {
    e.preventDefault();
    const p = parseGoto(goto);
    if (!p) {
      setGotoMsg('Format attendu : E 512 · N 488');
      return;
    }
    const w = fromGrid(p.e, p.n);
    setMarker(w);
    focusWorld(w.x, w.y, 2);
    if (isSecretSpot(p.e, p.n)) {
      if (!useOS.getState().progress.ilot) {
        useOS.getState().patchProgress({ ilot: true });
        reveal.current = { id: 'ilot', t0: performance.now() };
        discover('ilot');
      }
      setSel('ilot');
      setGotoMsg('Une terre absente des cartes…');
    } else setGotoMsg(`E ${p.e} · N ${p.n} : rien de notable ici.`);
  };

  const discovered = useOS((s) => s.progress.discovered);
  const allHere = sel ? CREATURES.filter((c) => c.habitat === sel) : [];
  const selCreatures = allHere.filter((c) => discovered.includes(c.id));
  const unknownHere = allHere.length - selCreatures.length;
  const note = sel ? NOTES.find((n) => n.region === sel) : null;

  return (
    <div className={`map${narrow ? ' is-narrow' : ''}`} ref={wrapRef}>
      <div className="mp-stage">
        <canvas
          ref={canvas}
          className="mp-canvas"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={(e) => pointers.current.delete(e.pointerId)}
          onPointerLeave={() => setCoords(null)}
          onWheel={(e) => zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.15 : 1 / 1.15)}
          role="img"
          aria-label="Carte de l'île de Velune"
        />
        {!data && (
          <div className="mp-loading">
            <div className="title-font">Iris trace la carte…</div>
            <div className="mp-bar">
              <span style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
          </div>
        )}
        <div className="mp-tools">
          <form className="mp-goto" onSubmit={submitGoto}>
            <input className="field" value={goto} onChange={(e) => setGoto(e.target.value)} placeholder="Aller à : E 512 · N 488" aria-label="Aller à des coordonnées" />
            <button className="btn btn-sm" type="submit">
              Aller
            </button>
          </form>
          <div className="mp-zoom">
            <button className="btn btn-sm btn-icon" aria-label="Zoomer" onClick={() => { const r = canvas.current!.getBoundingClientRect(); zoomAt(r.left + r.width / 2, r.top + r.height / 2, 1.3); }}>
              <Glyph name="plus" size={14} />
            </button>
            <button className="btn btn-sm btn-icon" aria-label="Dézoomer" onClick={() => { const r = canvas.current!.getBoundingClientRect(); zoomAt(r.left + r.width / 2, r.top + r.height / 2, 1 / 1.3); }}>
              <Glyph name="min" size={14} />
            </button>
            <button className="btn btn-sm" onClick={() => { fit(); setSel(null); }}>
              Vue d'ensemble
            </button>
          </div>
        </div>
        {gotoMsg && (
          <div className="mp-toast" role="status">
            {gotoMsg}
            <button className="btn btn-ghost btn-sm" onClick={() => setGotoMsg(null)} aria-label="Fermer">
              <Glyph name="close" size={12} />
            </button>
          </div>
        )}
        <div className="mp-nav" role="group" aria-label="Navigation autour de l'île">
          <span className="mp-nav-txt">
            {sailing ? `⛵ En route vers la ${SIDE_NAMES[sailing].toLowerCase()}…` : `⛵ Au mouillage : ${SIDE_NAMES[side].toLowerCase()}. Touche une bouée pour faire le tour de l’île.`}
          </span>
          <span className="mp-nav-btns">
            {SIDES.map((sd) => (
              <button key={sd} className={`btn btn-sm${sd === side ? ' is-here' : ''}`} onClick={() => startTour(sd)} disabled={!!sailing} aria-pressed={sd === side}>
                {sd[0].toUpperCase() + sd.slice(1)}
              </button>
            ))}
          </span>
        </div>
        <div className="mp-coords" aria-live="off">
          {coords ? `E ${coords.e} · N ${coords.n}` : `${revealed.size - (revealed.has('ilot') ? 1 : 0)}/6 régions explorées`}
        </div>
      </div>
      {sel && (
        <aside className="mp-panel scroll">
          <button className="mp-panel-x btn btn-ghost btn-sm" onClick={() => setSel(null)} aria-label="Fermer">
            <Glyph name="close" size={14} />
          </button>
          {revealed.has(sel) ? (
            <>
              <div className="mp-kicker">{HABITATS[sel].biome}</div>
              <h3 className="title-font">{HABITATS[sel].name}</h3>
              {sel === 'ilot' ? (
                <p className="small">Un rocher abrupt que personne n’a jamais nommé. La balise perdue y a émis pendant six jours. Iris y est partie il y a trois jours…</p>
              ) : (
                <>
                  <div className="mp-label">{allHere.length} espèces y vivent · {selCreatures.length} découverte{selCreatures.length > 1 ? 's' : ''}</div>
                  <div className="mp-creatures">
                    {selCreatures.map((c) => (
                      <button key={c.id} className="mp-creature" onClick={() => openApp('bestiary', { creature: c.id })} disabled={!isAvailable('bestiary')} title={c.name}>
                        <span dangerouslySetInnerHTML={{ __html: creatureSVG(c, { uid: 'mp' + c.id }) }} />
                        <span>{c.name}</span>
                      </button>
                    ))}
                    {Array.from({ length: unknownHere }, (_, i) => (
                      <span key={`u${i}`} className="mp-creature is-unknown" title="Pas encore observée">
                        <span>?</span>
                        <span>???</span>
                      </span>
                    ))}
                  </div>
                  {note && (
                    <button className="btn btn-sm" onClick={() => openApp('notes', { note: note.id })}>
                      Lire la note « {note.title} »
                    </button>
                  )}
                </>
              )}
            </>
          ) : (
            <>
              <div className="mp-kicker">Terra incognita</div>
              <h3 className="title-font">Zone inexplorée</h3>
              <p className="small muted">Le brouillard se lèvera quand tu auras lu les carnets d’Iris sur cette région.</p>
            </>
          )}
        </aside>
      )}
    </div>
  );
}
