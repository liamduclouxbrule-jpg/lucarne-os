import type { Creature } from './creatures';
import { mulberry32, type Rng } from './rng';

/**
 * Créatures en pixel art procédural (grille 32×32, tournées vers la droite, sol à la ligne 30).
 * Formes en volumes (ellipses), ombrage par une lumière venant d'en haut à gauche, tramage de Bayer,
 * rampes de couleurs à décalage de teinte (ombres froides, lumières chaudes), contour coloré sélectif.
 * Deux images d'animation par créature (pas, battement d'ailes, ondulation).
 */
export const SPRITE = 32;

/** Indices de palette : 0 = vide. */
export interface Sprite {
  size: number;
  palette: string[];
  frames: Uint8Array[];
  /** Pixels lumineux (yeux nocturnes, lanternes) pour le halo. */
  glow: string | null;
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => v / 16 - 0.5);

function hsl(h: number, s: number, l: number): string {
  h = ((h % 360) + 360) % 360;
  s = Math.max(0, Math.min(100, s)) / 100;
  l = Math.max(0, Math.min(100, l)) / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const to = (x: number) => Math.round(x * 255).toString(16).padStart(2, '0');
  return `#${to(f(0))}${to(f(8))}${to(f(4))}`;
}

/** Rampe à 5 tons : contour, ombre, moyen, clair, reflet — avec décalage de teinte. */
function ramp(h: number, s: number): string[] {
  return [hsl(h + 25, s * 0.55, 13), hsl(h + 14, s * 0.95, 30), hsl(h, s, 46), hsl(h - 10, s * 0.9, 62), hsl(h - 22, s * 0.7, 80)];
}

type RampId = 0 | 1 | 2; // corps, accent, ventre
interface Shape {
  kind: 'ell' | 'tri' | 'rect';
  ramp: RampId;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  /** Pour les triangles : trois sommets. */
  pts?: [number, number][];
  rot?: number;
  flat?: number; // teinte unie (index de ton) au lieu de l'ombrage
}

const LIGHT = (() => {
  const v = [-0.55, -0.75, 0.6];
  const n = Math.hypot(...v);
  return v.map((x) => x / n);
})();

function inTri(px: number, py: number, [a, b, c]: [number, number][]) {
  const s = (p: [number, number], q: [number, number]) => (px - q[0]) * (p[1] - q[1]) - (p[0] - q[0]) * (py - q[1]);
  const d1 = s(a, b);
  const d2 = s(b, c);
  const d3 = s(c, a);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
}

const pick = <T,>(r: Rng, a: readonly T[]) => a[Math.floor(r() * a.length)];
const rr = (r: Rng, a: number, b: number) => a + (b - a) * r();

interface Built {
  shapes: Shape[];
  eyes: { x: number; y: number; big: boolean }[];
  extras: { x: number; y: number; tone: [RampId | 3, number] }[];
}

/**
 * Construit les volumes d'une image. Cycle de 4 images (0 contact, 1 passage, 2 contact opposé, 3 passage)
 * et une 5e image (4) : la pose de repos, yeux fermés, pour le clignement.
 */
function build(c: Creature, r0: number, frame: number): Built {
  const r = mulberry32(c.seed ^ r0);
  const k = Math.max(0.62, Math.min(1, 0.55 + Math.log10(Math.max(4, c.size)) * 0.22));
  const shapes: Shape[] = [];
  const eyes: Built['eyes'] = [];
  const extras: Built['extras'] = [];
  const ph = frame % 4;
  const bob = c.kind === 'flyer' ? [0, 0, 1, 0][ph] : [0, -1, 0, -1][ph];
  const wag = [0, 1, 0, -1][ph];
  const E = (ramp: RampId, cx: number, cy: number, rx: number, ry: number, flat?: number, rot = 0) => shapes.push({ kind: 'ell', ramp, cx, cy, rx, ry, flat, rot });
  const T = (ramp: RampId, pts: [number, number][], flat?: number) => shapes.push({ kind: 'tri', ramp, cx: 0, cy: 0, rx: 0, ry: 0, pts, flat });
  const R = (ramp: RampId, x: number, y: number, w: number, h: number, flat?: number) => shapes.push({ kind: 'rect', ramp, cx: x, cy: y, rx: w, ry: h, flat });

  if (c.kind === 'walker') {
    const brx = rr(r, 7.5, 10) * k;
    const bry = rr(r, 5, 6.8) * k;
    const legLen = Math.round(rr(r, 2.5, 4.5) * k + (c.size > 60 ? 2 : 0));
    const by = 30 - legLen - bry + 1 + bob;
    const bx = 15;
    const nLegs = pick(r, [2, 4, 4]);
    // pattes : paires décalées d'un pixel (celle du fond plus sombre), cuisse arrondie et pied
    const pairs = nLegs === 4 ? [bx - brx * 0.5, bx + brx * 0.5] : [bx];
    const top = Math.round(by + bry * 0.35);
    pairs.forEach((px, pi) => {
      [1, 0].forEach((near) => {
        const swing = [-1, 0, 1, 0][ph] * (near ^ pi ? 1 : -1);
        const x = Math.round(px + (near ? 0 : 2) + swing);
        const h = 30 - top + 1;
        R(0, x, top, 2, h, near ? 2 : 1);
        R(0, x + (near ? 0 : 0), 30, 3, 1, near ? 1 : 0);
      });
      E(0, px + 1, top, 3, 2.6);
    });
    // queue
    if (r() < 0.75) {
      const tl = rr(r, 3, 5);
      const tr: RampId = r() < 0.5 ? 0 : 1;
      E(tr, bx - brx - tl * 0.6, by - 2 - tl * 0.3 + wag, tl, 1.6, undefined, -0.6 + wag * 0.15);
      if (r() < 0.5) E(1, bx - brx - tl * 1.4, by - 3 - tl * 0.8 + wag * 1.5, 2.2, 2.2);
    }
    E(0, bx, by, brx, bry);
    E(2, bx + 1, by + bry * 0.45, brx * 0.75, bry * 0.45);
    // tête
    const separate = r() < 0.65;
    const hr = rr(r, 3.8, 5) * k;
    const hx = separate ? bx + brx * 0.85 : bx + brx * 0.55;
    const hy = separate ? by - bry * 0.75 : by - bry * 0.3;
    if (separate) E(0, hx, hy, hr * 1.05, hr);
    const ear = pick(r, ['pointues', 'rondes', 'cornes', 'aucune', 'pointues']);
    if (ear === 'pointues')
      T(0, [
        [hx - 2, hy - hr + 1],
        [hx - 1, hy - hr - 4],
        [hx + 1, hy - hr + 1],
      ]);
    if (ear === 'rondes') E(1, hx - 1.5, hy - hr, 1.8, 1.8);
    if (ear === 'cornes')
      T(2, [
        [hx - 1, hy - hr + 1],
        [hx - 3, hy - hr - 4],
        [hx + 1, hy - hr],
      ], 3);
    eyes.push({ x: Math.round(hx + (separate ? 1 : 2)), y: Math.round(hy - 1), big: c.activity === 'nocturne' });
    extras.push({ x: Math.round(hx + (separate ? hr : 3)), y: Math.round(hy + 1), tone: [3, 0] });
  } else if (c.kind === 'crawler') {
    const shell = r() < 0.45;
    const brx = rr(r, 9, 11) * k;
    const bry = rr(r, 2.8, 3.6);
    const by = 27 + (ph % 2 ? 0 : 0);
    const stretch = ph === 1 ? 1.08 : ph === 3 ? 0.94 : 1;
    const bx = 15 + (ph === 1 ? 1 : 0);
    if (!shell) for (let i = 0; i < 5; i++) R(0, Math.round(bx - brx + 2 + i * brx * 0.42 + (i % 2 === ph % 2 ? 1 : 0)), by + 1, 1, 3, 0);
    E(0, bx, by - (ph === 3 ? 1 : 0), brx * stretch, bry * (2 - stretch));
    E(2, bx, by + 1.5, brx * 0.8, 1.4);
    if (shell) {
      const sr = rr(r, 5.5, 7);
      E(1, bx - 2, by - bry - sr * 0.6 + 2, sr, sr);
      extras.push({ x: Math.round(bx - 2), y: Math.round(by - bry - sr * 0.6 + 2), tone: [1, 0] });
      extras.push({ x: Math.round(bx - 1), y: Math.round(by - bry - sr * 0.6 + 1), tone: [1, 0] });
    } else for (let i = 0; i < 4; i++) extras.push({ x: Math.round(bx - brx * 0.6 + i * brx * 0.4), y: Math.round(by - 1), tone: [0, 1] });
    const hx = bx + brx - 1;
    E(0, hx, by - 2, 3, 2.8);
    // antennes
    for (const dx of [0, 2]) {
      for (let j = 1; j <= 4; j++) extras.push({ x: Math.round(hx + dx + j * 0.5), y: Math.round(by - 4 - j), tone: [0, 0] });
      extras.push({ x: Math.round(hx + dx + 2.5), y: by - 9, tone: c.activity === 'nocturne' ? [3, 1] : [1, 3] });
    }
    eyes.push({ x: Math.round(hx + 1), y: by - 3, big: false });
  } else if (c.kind === 'flyer') {
    const brx = rr(r, 5, 7) * k;
    const bry = rr(r, 4, 5) * k;
    const bx = 15;
    const by = 15 + bob;
    const style = pick(r, ['plumes', 'plumes', 'membrane', 'insecte']);
    const up = ph === 0 || ph === 1;
    const wingRot = [-0.42, 0.05, 0.55, 0.05][ph];
    const wingY = [-4, -1, 3, -1][ph];
    const wing = (back: boolean) => {
      const ox = back ? 2 : -1;
      if (style === 'insecte') {
        E(2, bx + ox - 3, by + (up ? -6 : 3), 6.5, 2.6, back ? 3 : 4, up ? -0.9 : 0.5);
        E(2, bx + ox - 4, by + (up ? -2 : 5), 4.5, 2, back ? 2 : 3, up ? -0.4 : 0.8);
      } else {
        // aile vue de profil : plané (image 0) ou battement bas (image 1), extrémité effilée
        const rot = wingRot;
        const len = (style === 'membrane' ? 8 : 8.5) * (back ? 0.85 : 1);
        const cx = bx + ox - 2;
        const cy = by + wingY - (back ? 1 : 0);
        E(1, cx, cy, len, style === 'membrane' ? 2.8 : 2.4, back ? 1 : undefined, rot);
        const tx = cx - Math.cos(rot) * len * 0.85;
        const ty = cy - Math.sin(rot) * len * 0.85;
        E(1, tx, ty, 3, 1.3, back ? 1 : 2, rot);
        if (!back && style === 'plumes') for (let j = 1; j < 4; j++) E(1, cx - Math.cos(rot) * j * 2.2, cy - Math.sin(rot) * j * 2.2 + 1.6, 1.2, 1, 3, 0);
        if (!back && style === 'membrane') for (let j = 1; j < 4; j++) E(1, cx - Math.cos(rot) * j * 2.4, cy - Math.sin(rot) * j * 2.4 + 2, 1, 1.4, 1, 0);
      }
    };
    wing(true);
    if (style === 'plumes') E(1, bx - brx - 2, by + 1, 4.5, 1.8, undefined, 0.35);
    if (style === 'insecte') E(0, bx - brx - 2, by + 1, 3.5, 2.2, undefined, 0.2);
    E(0, bx, by, brx, bry);
    E(2, bx + 1, by + bry * 0.5, brx * 0.7, bry * 0.4);
    const hx = bx + brx * 0.8;
    const hy = by - bry * 0.6;
    E(0, hx, hy, 3.6 * k + 0.4, 3.4 * k + 0.4);
    if (style !== 'membrane') T(1, [[hx + 3, hy - 1], [hx + 6, hy + 1], [hx + 3, hy + 2]], 3); // bec
    if (style === 'membrane') {
      T(0, [[hx - 2, hy - 2], [hx - 1, hy - 6], [hx + 1, hy - 2]]);
      T(0, [[hx + 1, hy - 2], [hx + 2, hy - 6], [hx + 3, hy - 2]]);
    }
    wing(false);
    eyes.push({ x: Math.round(hx + 1), y: Math.round(hy - 1), big: c.activity === 'nocturne' });
    R(1, Math.round(bx - 1), Math.round(by + bry), 1, 2, 1);
    R(1, Math.round(bx + 2), Math.round(by + bry), 1, 2, 1);
  } else if (c.kind === 'swimmer') {
    const bx = 15;
    const by = 16 + bob;
    if (c.id === 'pieuvrette') {
      E(0, bx, by - 3, 7, 7);
      for (let i = 0; i < 5; i++) {
        const tx = bx - 6 + i * 3;
        for (let j = 0; j < 9; j++) R(0, Math.round(tx + Math.sin(j * 0.7 + i + ph * 1.57) * 1.2), by + 3 + j, 2, 1, j > 6 ? 1 : 2);
      }
      eyes.push({ x: bx + 2, y: by - 3, big: true });
    } else {
      const big = c.size > 300;
      const brx = big ? 12 : rr(r, 8, 10.5) * k;
      const bry = big ? 6.5 : rr(r, 3.5, 5) * k;
      const tail = [-2, 0, 2, 0][ph];
      T(1, [[bx - brx + 2, by], [bx - brx - 5, by - 5 + tail], [bx - brx - 5, by + 5 + tail]]);
      T(1, [[bx - 3, by - bry + 1], [bx + 1, by - bry - 4], [bx + 4, by - bry + 1]]);
      E(0, bx, by, brx, bry);
      E(2, bx + 1, by + bry * 0.45, brx * 0.8, bry * 0.4);
      T(1, [[bx, by + 1], [bx - 3, by + 5], [bx + 3, by + 2]], 1);
      eyes.push({ x: Math.round(bx + brx * 0.6), y: Math.round(by - 1), big: c.activity === 'nocturne' });
      if (c.id === 'lanternier') {
        for (let j = 0; j < 5; j++) extras.push({ x: Math.round(bx + brx * 0.4 + j), y: Math.round(by - bry - j * 0.8), tone: [0, 0] });
        extras.push({ x: Math.round(bx + brx * 0.4 + 5), y: Math.round(by - bry - 4), tone: [3, 1] });
      }
    }
  } else {
    // floater : cloche translucide et filaments
    const bx = 15;
    const by = (c.zone === 'land' ? 22 : 13) + bob;
    const rad = rr(r, 6, 8) * k;
    for (let i = 0; i < 5; i++) {
      const tx = bx - rad * 0.7 + i * rad * 0.35;
      for (let j = 0; j < 8; j++) R(1, Math.round(tx + Math.sin(j * 0.8 + i * 1.3 + ph * 1.57)), Math.round(by + rad * 0.5 + j + (ph === 1 || ph === 2 ? -1 : 0)), 1, 1, j > 4 ? 1 : 2);
    }
    E(0, bx, by, rad, rad * 0.85);
    E(2, bx - 1, by - rad * 0.3, rad * 0.45, rad * 0.3);
    eyes.push({ x: Math.round(bx + 1), y: Math.round(by), big: c.activity === 'nocturne' });
  }
  return { shapes, eyes, extras };
}

const cache = new Map<string, Sprite>();

export function creatureSprite(c: Creature): Sprite {
  if (c.id === 'veilleur') return veilleurSprite();
  const hit = cache.get(c.id);
  if (hit) return hit;
  const r = mulberry32(c.seed ^ 0x51f15e);
  const hue = c.hue ?? Math.floor(r() * 360);
  const rare = c.rarity === 'rare' || c.rarity === 'légendaire';
  const sat = rare ? rr(r, 55, 70) : rr(r, 30, 52);
  const accentHue = hue + pick(r, [-45, -30, 35, 50, 160]);
  const ramps = [ramp(hue, sat), ramp(accentHue, Math.min(70, sat + (rare ? 12 : 4))), ramp(hue + 20, sat * 0.4 + 8)];
  const nocturnal = c.activity === 'nocturne';
  const glowCol = nocturnal ? pick(r, ['#ffd36a', '#7ef0e0', '#c9a6ff']) : null;
  // palette : 0 vide, 1-5 corps, 6-10 accent, 11-15 ventre, 16 blanc d'œil, 17 pupille, 18 lueur, 19 joue
  const palette = ['', ...ramps[0], ...ramps[1], ...ramps[2], '#f3efe2', '#11141d', glowCol ?? '#fff7d6', '#ff8f9e'];
  const pattern = pick(r, ['taches', 'rayures', 'aucun', 'mouchetures', 'aucun']);
  const frames: Uint8Array[] = [];
  for (let f = 0; f < 5; f++) {
    const { shapes, eyes, extras } = build(c, 0x1234, f);
    const blink = f === 4;
    const grid = new Uint8Array(SPRITE * SPRITE);
    const owner = new Int16Array(SPRITE * SPRITE).fill(-1);
    shapes.forEach((sh, si) => {
      for (let y = 0; y < SPRITE; y++)
        for (let x = 0; x < SPRITE; x++) {
          const px = x + 0.5;
          const py = y + 0.5;
          let inside: boolean;
          let nx = 0;
          let ny = 0;
          if (sh.kind === 'ell') {
            const co = Math.cos(sh.rot ?? 0);
            const si2 = Math.sin(sh.rot ?? 0);
            const dx = px - sh.cx;
            const dy = py - sh.cy;
            nx = (dx * co + dy * si2) / sh.rx;
            ny = (-dx * si2 + dy * co) / sh.ry;
            inside = nx * nx + ny * ny <= 1;
          } else if (sh.kind === 'rect') inside = x >= sh.cx && x < sh.cx + sh.rx && y >= sh.cy && y < sh.cy + sh.ry;
          else inside = inTri(px, py, sh.pts!);
          if (!inside) continue;
          let tone: number;
          if (sh.flat !== undefined) tone = sh.flat;
          else if (sh.kind === 'ell') {
            const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
            const v = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
            const d = v * 3.1 + BAYER[(y & 3) * 4 + (x & 3)] * 0.38;
            tone = Math.max(1, Math.min(4, Math.floor(d) + 1));
          } else tone = 2;
          grid[y * SPRITE + x] = 1 + sh.ramp * 5 + tone;
          owner[y * SPRITE + x] = si;
        }
    });
    // motifs sur le corps (rampe 0, tons moyens)
    const pr = mulberry32(c.seed ^ 0xbeef);
    for (let y = 0; y < SPRITE; y++)
      for (let x = 0; x < SPRITE; x++) {
        const v = grid[y * SPRITE + x];
        if (v < 2 || v > 5) continue;
        const h = (Math.sin(x * 12.9898 + y * 78.233 + c.seed) * 43758.5453) % 1;
        if (pattern === 'taches' && ((x * 7 + y * 13 + (c.seed & 15)) % 23 < 3)) grid[y * SPRITE + x] = 6 + 2;
        else if (pattern === 'rayures' && (x + (c.seed & 3)) % 5 === 0) grid[y * SPRITE + x] = Math.max(2, v - 1);
        else if (pattern === 'mouchetures' && Math.abs(h) < 0.07) grid[y * SPRITE + x] = 6 + 4;
      }
    void pr;
    for (const e of extras) {
      if (e.x < 0 || e.y < 0 || e.x >= SPRITE || e.y >= SPRITE) continue;
      const [rmp, t] = e.tone;
      grid[e.y * SPRITE + e.x] = rmp === 3 ? (t === 1 ? 18 : 19) : 1 + rmp * 5 + t;
    }
    // yeux
    for (const e of eyes) {
      const set = (x: number, y: number, v: number) => x >= 0 && y >= 0 && x < SPRITE && y < SPRITE && (grid[y * SPRITE + x] = v);
      if (blink) {
        set(e.x, e.y + (e.big || nocturnal ? 1 : 0), 2);
        set(e.x + 1, e.y + (e.big || nocturnal ? 1 : 0), 2);
      } else if (nocturnal) {
        set(e.x, e.y, 18);
        set(e.x + 1, e.y, 18);
        set(e.x, e.y + 1, 18);
        set(e.x + 1, e.y + 1, 17);
      } else if (e.big) {
        set(e.x, e.y, 16);
        set(e.x + 1, e.y, 16);
        set(e.x, e.y + 1, 16);
        set(e.x + 1, e.y + 1, 17);
      } else {
        set(e.x, e.y, 16);
        set(e.x + 1, e.y, 17);
      }
    }
    // contour coloré : plus sombre en bas et à droite (lumière en haut à gauche)
    const out = grid.slice();
    for (let y = 0; y < SPRITE; y++)
      for (let x = 0; x < SPRITE; x++) {
        if (grid[y * SPRITE + x]) continue;
        const n = [grid[y * SPRITE + x - 1], grid[y * SPRITE + x + 1], y > 0 ? grid[(y - 1) * SPRITE + x] : 0, y < SPRITE - 1 ? grid[(y + 1) * SPRITE + x] : 0];
        if ((x > 0 && n[0]) || (x < SPRITE - 1 && n[1]) || n[2] || n[3]) out[y * SPRITE + x] = 1;
      }
    // les bords éclairés (haut-gauche) gardent un contour plus doux
    for (let y = 1; y < SPRITE; y++)
      for (let x = 1; x < SPRITE; x++) {
        const v = out[y * SPRITE + x];
        if (v === 1 && !grid[(y + 1 < SPRITE ? y + 1 : y) * SPRITE + x] && grid[y * SPRITE + x + 1] && x + 1 < SPRITE && grid[y * SPRITE + x + 1] >= 3 && grid[y * SPRITE + x + 1] <= 5 && y < 14) out[y * SPRITE + x] = 2;
      }
    frames.push(out);
  }
  const sprite: Sprite = { size: SPRITE, palette, frames, glow: glowCol };
  cache.set(c.id, sprite);
  return sprite;
}

/** SVG à pixels nets (une ligne de rectangles fusionnés par couleur), deux images animées en CSS. */
export function spriteSVG(c: Creature, opts: { animated?: boolean; silhouette?: boolean; px?: number } = {}): string {
  const s = creatureSprite(c);
  const frameSvg = (g: Uint8Array) => {
    let out = '';
    for (let y = 0; y < s.size; y++) {
      let x = 0;
      while (x < s.size) {
        const v = g[y * s.size + x];
        if (!v) {
          x++;
          continue;
        }
        let w = 1;
        while (x + w < s.size && g[y * s.size + x + w] === v) w++;
        const col = opts.silhouette ? (s.palette[v] === s.glow ? '#ffd36a' : '#12151f') : s.palette[v];
        out += `<rect x="${x}" y="${y}" width="${w}" height="1" fill="${col}"/>`;
        x += w;
      }
    }
    return out;
  };
  const dims = opts.px ? ` width="${opts.px}" height="${opts.px}"` : '';
  const anim = opts.animated && !opts.silhouette;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg"${dims} viewBox="0 0 ${s.size} ${s.size}" shape-rendering="crispEdges" class="creature-svg pixel${anim ? ' is-animated' : ''}" role="img" aria-label="${opts.silhouette ? 'Créature inconnue' : c.name}">` +
    `<g class="px-f0">${frameSvg(s.frames[0])}</g>` +
    (anim ? `<g class="px-f1">${frameSvg(s.frames[2])}</g>` : '') +
    `</svg>`
  );
}

/** Image de sprite pour le canvas (navigateur), mise en cache par créature et par image. */
const canvasCache = new Map<string, HTMLCanvasElement>();
export function spriteCanvas(c: Creature, frame: number, darken = 0): HTMLCanvasElement {
  const key = `${c.id}:${frame}:${darken.toFixed(2)}`;
  const hit = canvasCache.get(key);
  if (hit) return hit;
  const s = creatureSprite(c);
  const cv = document.createElement('canvas');
  cv.width = cv.height = s.size;
  const ctx = cv.getContext('2d')!;
  const img = ctx.createImageData(s.size, s.size);
  const g = s.frames[frame % s.frames.length];
  for (let i = 0; i < g.length; i++) {
    const v = g[i];
    if (!v) continue;
    const hex = s.palette[v];
    const n = parseInt(hex.slice(1), 16);
    const keep = hex === s.glow ? 1 : 1 - darken;
    img.data[i * 4] = ((n >> 16) & 255) * keep;
    img.data[i * 4 + 1] = ((n >> 8) & 255) * keep;
    img.data[i * 4 + 2] = (n & 255) * Math.min(1, keep + darken * 0.25);
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  canvasCache.set(key, cv);
  return cv;
}

/** Le Veilleur : grand slime de nuit (40×40), cinq yeux d'ambre, un cœur qui luit, une pousse. */
export function veilleurSprite(): Sprite {
  const hit = cache.get('veilleur');
  if (hit) return hit;
  const N = 40;
  // 1 contour, 2-5 corps (sombre→clair), 6 reflet, 7 blanc d'œil, 8 iris ambre, 9 pupille, 10 cœur, 11 feuille sombre, 12 feuille claire, 13 halo du cœur
  const palette = ['', '#0b1424', '#15304a', '#1f4f63', '#2f7f86', '#58b8a8', '#a8f0dc', '#fff4d0', '#ffb347', '#1a1208', '#fff2b8', '#3e7a2a', '#7cc44e', '#d99a3a'];
  const frames: Uint8Array[] = [];
  for (let f = 0; f < 2; f++) {
    const g = new Uint8Array(N * N);
    const cx = 20;
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const top = 9;
        const bottom = 35 + Math.round(Math.sin(x * 0.9 + f * 1.4) * 1.3);
        if (y < top || y > bottom) continue;
        const t = (y - top) / (bottom - top);
        const half = 17 * Math.sqrt(Math.min(1, t * 1.9)) * (t > 0.85 ? 1 - (t - 0.85) * 0.6 : 1);
        if (Math.abs(x + 0.5 - cx) > half) continue;
        const nx = (x + 0.5 - cx) / 17;
        const ny = (y - 20) / 14;
        const v = Math.max(0, -nx * 0.55 - ny * 0.75 + 0.55) + BAYER[(y & 3) * 4 + (x & 3)] * 0.25;
        g[y * N + x] = v > 1.15 ? 5 : v > 0.8 ? 4 : v > 0.45 ? 3 : 2;
      }
    // reflet
    for (const [x, y] of [[11, 14], [12, 13], [13, 13], [10, 15], [11, 15]]) g[y * N + x] = 6;
    // pousse
    for (const [x, y, v] of [[21, 8, 11], [22, 7, 11], [23, 6, 12], [24, 5, 12], [25, 5, 12], [24, 6, 11], [22, 8, 11]]) g[y * N + x] = v;
    // cœur
    for (let y = 27; y <= 30; y++) for (let x = 24; x <= 27; x++) g[y * N + x] = (x === 25 || x === 26) && (y === 28 || y === 29) ? 10 : 13;
    // yeux
    const eye = (x: number, y: number, big: boolean) => {
      const blink = f === 1 && !big;
      if (big) {
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (Math.abs(dx) + Math.abs(dy) < 4) g[(y + dy) * N + x + dx] = 7;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) g[(y + dy) * N + x + dx + 1] = 8;
        g[y * N + x + 1] = 9;
        g[(y - 1) * N + x - 1] = 7;
      } else if (blink) {
        g[y * N + x] = 8;
        g[y * N + x + 1] = 8;
      } else {
        g[y * N + x] = 7;
        g[y * N + x + 1] = 8;
        g[(y + 1) * N + x] = 8;
        g[(y + 1) * N + x + 1] = 9;
      }
    };
    eye(19, 20, true);
    eye(11, 23, false);
    eye(27, 23, false);
    eye(14, 15, false);
    eye(24, 15, false);
    // contour
    const out = g.slice();
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        if (g[y * N + x]) continue;
        if ((x > 0 && g[y * N + x - 1]) || (x < N - 1 && g[y * N + x + 1]) || (y > 0 && g[(y - 1) * N + x]) || (y < N - 1 && g[(y + 1) * N + x])) out[y * N + x] = 1;
      }
    frames.push(out);
  }
  const s: Sprite = { size: N, palette, frames, glow: '#ffb347' };
  cache.set('veilleur', s);
  return s;
}
