import { spriteSVG } from './sprite';
import type { Creature } from './creatures';
import { mulberry32, pick, range, type Rng } from './rng';

/**
 * Génome procédural : chaque créature est dessinée en SVG à partir de sa graine.
 * Le même SVG sert au bestiaire (inline, animé) et au fond d'écran (converti en image).
 */

const INK = '#1b2130';
const f = (n: number) => Math.round(n * 10) / 10;

interface P {
  x: number;
  y: number;
}

/** Courbe fermée lisse (Catmull-Rom → Bézier) passant par les points. */
function closedPath(pts: P[]): string {
  const n = pts.length;
  let d = `M${f(pts[0].x)},${f(pts[0].y)}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += `C${f(c1.x)},${f(c1.y)} ${f(c2.x)},${f(c2.y)} ${f(p2.x)},${f(p2.y)}`;
  }
  return d + 'Z';
}

function blob(r: Rng, cx: number, cy: number, rx: number, ry: number, jitter: number, n = 9, squashBottom = 0): string {
  const pts: P[] = [];
  const phase = r() * Math.PI;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + phase * 0.2;
    const k = 1 + (r() - 0.5) * jitter;
    let y = cy + Math.sin(a) * ry * k;
    if (squashBottom && Math.sin(a) > 0) y = cy + Math.sin(a) * ry * k * (1 - squashBottom);
    pts.push({ x: cx + Math.cos(a) * rx * k, y });
  }
  return closedPath(pts);
}

const hsl = (h: number, s: number, l: number, a = 1) =>
  a === 1 ? `hsl(${Math.round(((h % 360) + 360) % 360)} ${Math.round(s)}% ${Math.round(l)}%)` : `hsl(${Math.round(((h % 360) + 360) % 360)} ${Math.round(s)}% ${Math.round(l)}% / ${a})`;

export interface Palette {
  body: string;
  belly: string;
  dark: string;
  accent: string;
  glow: string;
  iris: string;
  hue: number;
}

export function paletteFor(c: Creature): Palette {
  const r = mulberry32(c.seed ^ 0x9e3779b9);
  const hue = c.hue ?? Math.floor(r() * 360);
  const s = range(r, 52, 78);
  const l = range(r, 52, 63);
  const night = c.activity === 'nocturne';
  return {
    hue,
    body: hsl(hue, s, night ? l - 6 : l),
    belly: hsl(hue + 12, s - 18, Math.min(88, l + 22)),
    dark: hsl(hue - 8, s + 5, l - 20),
    accent: hsl(hue + 150 + r() * 60, 78, 60),
    glow: night ? hsl(pick(r, [48, 180, 160, 300]), 95, 70) : hsl(hue + 30, 90, 70),
    iris: night ? pick(r, ['#ffcf5a', '#7ef0e0', '#c3a6ff']) : INK,
  };
}

export interface SvgOptions {
  /** Ajoute les classes d'animation au repos (CSS du bestiaire). */
  animated?: boolean;
  /** Silhouette d'encre uniquement (fiche verrouillée). */
  silhouette?: boolean;
  /** Suffixe d'identifiants (plusieurs instances sur une même page). */
  uid?: string;
  /** Affiche l'ombre au sol. */
  shadow?: boolean;
  /** Taille intrinsèque (nécessaire pour dessiner le SVG sur un canvas). */
  px?: number;
}

let uidCounter = 0;

export function creatureSVG(c: Creature, opts: SvgOptions = {}): string {
  return spriteSVG(c, { animated: opts.animated, silhouette: opts.silhouette, px: opts.px });
}

/** Ancien rendu vectoriel (conservé pour référence, non utilisé). */
export function creatureVectorSVG(c: Creature, opts: SvgOptions = {}): string {
  if (c.id === 'veilleur') return veilleurSVG(opts);
  const r = mulberry32(c.seed);
  const pal = paletteFor(c);
  const id = `cr${c.seed.toString(36)}${opts.uid ?? (uidCounter++).toString(36)}`;
  const sil = !!opts.silhouette;
  const fill = (col: string) => (sil ? INK : col);
  const sk = (o: { s?: string; w?: number | string } = {}) => `stroke="${o.s ?? INK}" stroke-width="${o.w ?? 2.2}" stroke-linejoin="round" stroke-linecap="round"`;
  const stroke = sk();
  const night = c.activity === 'nocturne';

  const back: string[] = [];
  const front: string[] = [];
  const top: string[] = [];
  let body: string;
  let head: { x: number; y: number; r: number };
  let flap = '';
  let flapFront = '';

  // --- Corps selon le type de locomotion ---------------------------------
  if (c.kind === 'walker') {
    const rx = range(r, 19, 27);
    const ry = range(r, 14, 20);
    const cx = 46;
    const cy = 60 - (c.size > 60 ? 4 : 0);
    body = blob(r, cx, cy, rx, ry, 0.18, 9, 0.1);
    const bottom = cy + ry * 0.85;
    const legs = pick(r, [2, 4, 4]);
    const thin = legs === 2 && r() < 0.6;
    for (let i = 0; i < legs; i++) {
      const lx = cx - rx * 0.55 + (rx * 1.1 * i) / Math.max(1, legs - 1) + (legs === 2 ? rx * 0.15 : 0);
      const isBack = legs === 4 ? i % 2 === 1 : i === 0;
      const col = isBack ? pal.dark : pal.body;
      const target = isBack ? back : front;
      if (thin) {
        target.push(`<path d="M${f(lx)},${f(bottom - 4)} L${f(lx + 2)},90 M${f(lx - 3)},91 L${f(lx + 6)},91" fill="none" ${sk({ s: `${fill(pal.accent)}`, w: `2.6` })}/>`);
      } else {
        const w = range(r, 5, 8);
        target.push(`<rect x="${f(lx - w / 2)}" y="${f(bottom - 6)}" width="${f(w)}" height="${f(92 - bottom + 4)}" rx="${f(w / 2)}" fill="${fill(col)}" ${stroke}/>`);
      }
    }
    if (r() < 0.55) {
      const hr = range(r, 10, 14);
      head = { x: cx + rx * 0.78, y: cy - ry * 0.75, r: hr };
    } else {
      head = { x: cx + rx * 0.5, y: cy - ry * 0.25, r: 0 };
    }
    // Queue
    if (r() < 0.7) {
      const tx = cx - rx * 0.9;
      const ty = cy - ry * 0.1;
      const tl = range(r, 12, 24);
      const curl = range(r, -18, 6);
      back.push(`<path d="M${f(tx + 4)},${f(ty)} Q${f(tx - tl * 0.6)},${f(ty + curl)} ${f(tx - tl)},${f(ty - tl * 0.6)}" fill="none" ${sk({ s: `${fill(pal.dark)}`, w: `${f(range(r, 4, 7))}` })}/>`);
      if (r() < 0.5) back.push(`<circle cx="${f(tx - tl)}" cy="${f(ty - tl * 0.6)}" r="${f(range(r, 3.5, 6))}" fill="${fill(pal.accent)}" ${stroke}/>`);
    }
  } else if (c.kind === 'crawler') {
    const cx = 48;
    const cy = 74;
    const shell = r() < 0.45;
    const rx = range(r, 26, 33);
    const ry = range(r, 9, 12);
    body = blob(r, cx, cy, rx, ry, 0.1, 10, 0.25);
    const nlegs = shell ? 0 : pick(r, [6, 8, 10]);
    for (let i = 0; i < nlegs; i++) {
      const lx = cx - rx * 0.8 + (rx * 1.6 * i) / (nlegs - 1);
      (i % 2 ? back : front).push(`<path d="M${f(lx)},${f(cy + 4)} l${f(-2 + (i % 2) * 3)},${f(11)}" ${sk({ s: `${fill(pal.dark)}`, w: `2.4` })} fill="none"/>`);
    }
    if (shell) {
      const sr = range(r, 15, 20);
      const sx = cx - rx * 0.2;
      const sy = cy - ry - sr * 0.55;
      top.push(`<circle cx="${f(sx)}" cy="${f(sy)}" r="${f(sr)}" fill="${fill(pal.accent)}" ${stroke}/>`);
      top.push(`<path d="M${f(sx)},${f(sy)} m-1,0 a2,2 0 1 1 3,1 a5,5 0 1 1 -7,-3 a9,9 0 1 1 12,6" fill="none" ${sk({ s: `${INK}` })} opacity=".55"/>`);
    } else {
      // Segments dorsaux
      const seg = pick(r, [3, 4, 5]);
      for (let i = 0; i < seg; i++) {
        const sx = cx - rx * 0.6 + (rx * 1.1 * i) / (seg - 1);
        top.push(`<path d="M${f(sx)},${f(cy - ry * 0.9)} q3,${f(ry * 0.9)} 0,${f(ry * 1.6)}" fill="none" stroke="${INK}" stroke-opacity=".35" stroke-width="1.6"/>`);
      }
    }
    head = { x: cx + rx * 0.82, y: cy - ry * 0.55, r: range(r, 8, 11) };
    // Antennes
    const ax = head.x + 2;
    const ay = head.y - head.r * 0.6;
    for (const dx of [-5, 3]) {
      const bulb = night ? pal.glow : pal.accent;
      top.push(`<path d="M${f(ax + dx * 0.3)},${f(ay)} Q${f(ax + dx)},${f(ay - 14)} ${f(ax + dx + 6)},${f(ay - 18)}" fill="none" ${stroke}/>`);
      top.push(`<circle cx="${f(ax + dx + 6)}" cy="${f(ay - 18)}" r="${night ? 3.6 : 2.6}" fill="${fill(bulb)}" ${sk({ w: `1.6` })}/>`);
    }
  } else if (c.kind === 'flyer') {
    const cx = 48;
    const cy = 50;
    const rx = range(r, 13, 19);
    const ry = range(r, 11, 15);
    body = blob(r, cx, cy, rx, ry, 0.15, 9);
    const style = pick(r, ['feather', 'feather', 'membrane', 'insect']);
    const wingCol = style === 'insect' ? hsl(pal.hue + 180, 70, 85, 0.55) : pal.dark;
    const wing = (dx: number, scale: number) => {
      const bx = cx + dx;
      const by = cy - ry * 0.3;
      if (style === 'feather') {
        return `<path d="M${f(bx)},${f(by)} C${f(bx - 6 * scale)},${f(by - 30 * scale)} ${f(bx - 30 * scale)},${f(by - 34 * scale)} ${f(bx - 38 * scale)},${f(by - 22 * scale)} C${f(bx - 30 * scale)},${f(by - 20 * scale)} ${f(bx - 34 * scale)},${f(by - 12 * scale)} ${f(bx - 26 * scale)},${f(by - 10 * scale)} C${f(bx - 22 * scale)},${f(by - 2 * scale)} ${f(bx - 10 * scale)},${f(by + 2)} ${f(bx)},${f(by + 6)}Z" fill="${fill(wingCol)}" ${stroke}/>`;
      }
      if (style === 'membrane') {
        return `<path d="M${f(bx)},${f(by)} L${f(bx - 10 * scale)},${f(by - 30 * scale)} L${f(bx - 40 * scale)},${f(by - 26 * scale)} Q${f(bx - 32 * scale)},${f(by - 16 * scale)} ${f(bx - 36 * scale)},${f(by - 8 * scale)} Q${f(bx - 24 * scale)},${f(by - 10 * scale)} ${f(bx - 22 * scale)},${f(by)} Q${f(bx - 12 * scale)},${f(by - 2)} ${f(bx)},${f(by + 6)}Z" fill="${fill(wingCol)}" ${stroke}/>`;
      }
      return `<ellipse cx="${f(bx - 14 * scale)}" cy="${f(by - 16 * scale)}" rx="${f(20 * scale)}" ry="${f(9 * scale)}" transform="rotate(-35 ${f(bx - 14 * scale)} ${f(by - 16 * scale)})" fill="${fill(wingCol)}" ${stroke}/><ellipse cx="${f(bx - 16 * scale)}" cy="${f(by - 2 * scale)}" rx="${f(15 * scale)}" ry="${f(6 * scale)}" transform="rotate(-8 ${f(bx - 16 * scale)} ${f(by - 2 * scale)})" fill="${fill(wingCol)}" ${stroke}/>`;
    };
    flap = wing(6, 0.85);
    flapFront = wing(-2, 1);
    // Queue (plumes)
    if (style === 'feather') back.push(`<path d="M${f(cx - rx * 0.8)},${f(cy + 2)} l-16,6 l3,-8 l-4,-6Z" fill="${fill(pal.accent)}" ${stroke}/>`);
    else if (style === 'insect') back.push(`<ellipse cx="${f(cx - rx - 8)}" cy="${f(cy + 4)}" rx="12" ry="5" fill="${fill(pal.body)}" ${stroke}/>`);
    head = r() < 0.6 ? { x: cx + rx * 0.82, y: cy - ry * 0.65, r: range(r, 8.5, 12) } : { x: cx + rx * 0.45, y: cy - ry * 0.2, r: 0 };
    // Pattes repliées
    front.push(`<path d="M${f(cx - 2)},${f(cy + ry - 1)} l-2,7 M${f(cx + 5)},${f(cy + ry - 1)} l-1,7" ${sk({ s: `${fill(pal.accent)}` })} fill="none"/>`);
  } else if (c.kind === 'swimmer') {
    const cx = 50;
    const cy = 52;
    const tentacles = c.id === 'pieuvrette';
    if (tentacles) {
      const hr = range(r, 19, 23);
      body = blob(r, cx, cy - 10, hr, hr * 0.95, 0.1, 9);
      for (let i = 0; i < 6; i++) {
        const tx = cx - hr * 0.8 + (hr * 1.6 * i) / 5;
        const wav = i % 2 ? 6 : -6;
        (i % 2 ? back : front).push(`<path d="M${f(tx)},${f(cy + 4)} q${wav},12 0,22 q${-wav},8 ${wav / 2},14" fill="none" ${sk({ s: `${INK}`, w: `6.5` })}/><path d="M${f(tx)},${f(cy + 4)} q${wav},12 0,22 q${-wav},8 ${wav / 2},14" fill="none" stroke="${fill(i % 2 ? pal.dark : pal.body)}" stroke-width="3.6" stroke-linecap="round"/>`);
      }
      head = { x: cx + 4, y: cy - 12, r: 0 };
    } else {
      const big = c.size > 300;
      const rx = big ? 36 : range(r, 24, 32);
      const ry = big ? 19 : range(r, 12, 17);
      body = blob(r, cx, cy, rx, ry, 0.08, 10);
      const tx = cx - rx + 2;
      back.push(`<path d="M${f(tx + 4)},${f(cy)} L${f(tx - 14)},${f(cy - 14)} Q${f(tx - 9)},${f(cy)} ${f(tx - 14)},${f(cy + 14)}Z" fill="${fill(pal.accent)}" ${stroke}/>`);
      back.push(`<path d="M${f(cx - 8)},${f(cy - ry + 2)} Q${f(cx - 2)},${f(cy - ry - 14)} ${f(cx + 10)},${f(cy - ry + 1)}" fill="${fill(pal.dark)}" ${stroke}/>`);
      front.push(`<path d="M${f(cx + 2)},${f(cy + 4)} q-4,10 -12,10 q4,-6 2,-10Z" fill="${fill(pal.dark)}" ${stroke}/>`);
      head = { x: cx + rx * 0.55, y: cy - ry * 0.25, r: 0 };
      if (c.id === 'lanternier') {
        top.push(`<path d="M${f(cx + rx * 0.5)},${f(cy - ry)} Q${f(cx + rx + 6)},${f(cy - ry - 22)} ${f(cx + rx + 12)},${f(cy - ry - 4)}" fill="none" ${stroke}/>`);
        top.push(`<circle cx="${f(cx + rx + 12)}" cy="${f(cy - ry - 2)}" r="5" fill="${fill(pal.glow)}" ${stroke}/>`);
      }
      if (c.id === 'hippovoile') {
        top.push(`<path d="M${f(cx - 10)},${f(cy - ry)} Q${f(cx)},${f(cy - ry - 26)} ${f(cx + 14)},${f(cy - ry)}" fill="${fill(hsl(pal.hue + 40, 80, 75, 0.8))}" ${stroke}/>`);
      }
    }
  } else {
    // floater
    const cx = 50;
    const cy = c.zone === 'land' ? 62 : 42;
    const rr = range(r, 16, 23);
    body = blob(r, cx, cy, rr, rr * range(r, 0.8, 1), 0.12, 9);
    const fil = pick(r, ['tentacles', 'strings', 'seeds']);
    const n = 5;
    for (let i = 0; i < n; i++) {
      const tx = cx - rr * 0.7 + (rr * 1.4 * i) / (n - 1);
      if (fil === 'seeds') {
        back.push(`<path d="M${f(cx)},${f(cy - rr * 0.6)} L${f(tx + (tx - cx) * 0.8)},${f(cy - rr - 18)}" stroke="${INK}" stroke-opacity=".5" stroke-width="1.4"/><circle cx="${f(tx + (tx - cx) * 0.8)}" cy="${f(cy - rr - 18)}" r="2.2" fill="${fill(pal.belly)}" ${sk({ w: `1.2` })}/>`);
      } else {
        const len = range(r, 18, 30);
        const w = fil === 'tentacles' ? 4 : 1.6;
        back.push(`<path d="M${f(tx)},${f(cy + rr * 0.6)} q4,${f(len / 3)} -2,${f(len * 0.66)} q-4,${f(len / 4)} 2,${f(len / 3)}" fill="none" stroke="${fill(fil === 'tentacles' ? pal.dark : INK)}" stroke-width="${w}" stroke-linecap="round" opacity="${fil === 'strings' ? 0.6 : 1}"/>`);
      }
    }
    head = { x: cx + rr * 0.25, y: cy - rr * 0.1, r: 0 };
  }

  // --- Tête séparée -------------------------------------------------------
  let headSvg = '';
  if (head.r > 0) {
    headSvg = `<circle cx="${f(head.x)}" cy="${f(head.y)}" r="${f(head.r)}" fill="${fill(pal.body)}" ${stroke}/>`;
    // Oreilles, cornes ou crête
    const extra = c.kind === 'flyer' ? pick(r, ['crest', 'none', 'tufts']) : pick(r, ['ears', 'round', 'horns', 'none', 'ears']);
    const ex = head.x;
    const ey = head.y - head.r * 0.8;
    if (extra === 'ears' || extra === 'tufts') {
      const h = extra === 'tufts' ? 9 : range(r, 10, 16);
      back.push(`<path d="M${f(ex - 6)},${f(ey + 3)} L${f(ex - 9)},${f(ey - h)} L${f(ex + 1)},${f(ey)}Z" fill="${fill(pal.dark)}" ${stroke}/>`);
      top.push(`<path d="M${f(ex - 1)},${f(ey + 2)} L${f(ex + 2)},${f(ey - h)} L${f(ex + 8)},${f(ey + 2)}Z" fill="${fill(pal.body)}" ${stroke}/>`);
    } else if (extra === 'round') {
      back.push(`<circle cx="${f(ex - 5)}" cy="${f(ey - 2)}" r="6" fill="${fill(pal.dark)}" ${stroke}/>`);
      back.push(`<circle cx="${f(ex + 5)}" cy="${f(ey - 3)}" r="6" fill="${fill(pal.body)}" ${stroke}/>`);
    } else if (extra === 'horns') {
      top.push(`<path d="M${f(ex - 3)},${f(ey + 2)} q-6,-12 2,-16 q-2,8 5,13Z" fill="${fill(pal.belly)}" ${stroke}/>`);
    } else if (extra === 'crest') {
      top.push(`<path d="M${f(ex - 4)},${f(ey + 2)} q-2,-12 4,-14 q0,8 3,4 q2,-8 7,-8 q-3,8 -2,18Z" fill="${fill(pal.accent)}" ${stroke}/>`);
    }
  }

  // --- Motifs (découpés dans le corps) ------------------------------------
  const pattern = pick(r, ['spots', 'stripes', 'freckles', 'none', 'band']);
  let patternSvg = '';
  if (!sil && pattern !== 'none') {
    const items: string[] = [];
    if (pattern === 'spots') {
      for (let i = 0; i < 7; i++) items.push(`<circle cx="${f(range(r, 20, 80))}" cy="${f(range(r, 30, 80))}" r="${f(range(r, 2.5, 6))}" fill="${pal.dark}" opacity=".55"/>`);
    } else if (pattern === 'stripes') {
      for (let i = 0; i < 5; i++) {
        const x = 22 + i * 12 + range(r, -2, 2);
        items.push(`<path d="M${f(x)},20 q6,30 -2,70" stroke="${pal.dark}" stroke-width="${f(range(r, 3, 5))}" fill="none" opacity=".5"/>`);
      }
    } else if (pattern === 'freckles') {
      for (let i = 0; i < 16; i++) items.push(`<circle cx="${f(range(r, 20, 80))}" cy="${f(range(r, 30, 80))}" r="1.3" fill="${night ? pal.glow : pal.belly}" opacity=".9"/>`);
    } else {
      items.push(`<rect x="0" y="${f(range(r, 44, 56))}" width="100" height="6" fill="${pal.accent}" opacity=".75"/>`);
    }
    patternSvg = `<g clip-path="url(#${id}b)">${items.join('')}<ellipse cx="50" cy="82" rx="30" ry="12" fill="${pal.belly}" opacity=".85"/></g>`;
  }

  // --- Yeux, joues, bouche --------------------------------------------------
  const eyes: string[] = [];
  const nEyes = c.id === 'chouettine' ? 3 : pick(r, [1, 2, 2, 2, 2, 3]);
  const er = (head.r > 0 ? Math.min(head.r * 0.42, 6) : range(r, 4, 6)) * (night ? 1.35 : 1);
  const hx = head.r > 0 ? head.x + head.r * 0.25 : head.x;
  const hy = head.r > 0 ? head.y - head.r * 0.1 : head.y;
  const eyePos: [number, number, number][] = [];
  if (nEyes === 1) eyePos.push([hx + 1, hy - 1, er * 1.25]);
  else if (nEyes === 2) eyePos.push([hx + er * 0.9, hy - 1, er], [hx - er * 0.9, hy - 2, er * 0.85]);
  else eyePos.push([hx + er, hy, er * 0.85], [hx - er * 0.7, hy - 1, er * 0.8], [hx + er * 0.1, hy - er * 1.5, er * 0.7]);
  for (const [x, y, rr] of eyePos) {
    if (sil) {
      eyes.push(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(rr * 0.55)}" fill="#ffcf5a"/>`);
      continue;
    }
    eyes.push(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(rr)}" fill="#fffdf4" ${sk({ w: `1.8` })}/>`);
    eyes.push(`<circle cx="${f(x + rr * 0.25)}" cy="${f(y + rr * 0.1)}" r="${f(rr * 0.58)}" fill="${pal.iris}"/>`);
    if (night) eyes.push(`<circle cx="${f(x + rr * 0.3)}" cy="${f(y + rr * 0.1)}" r="${f(rr * 0.26)}" fill="${INK}"/>`);
    eyes.push(`<circle cx="${f(x + rr * 0.05)}" cy="${f(y - rr * 0.3)}" r="${f(rr * 0.24)}" fill="#fff"/>`);
  }
  const mouthX = hx + er * 1.6;
  const mouthY = hy + er * 1.3;
  let mouth = '';
  if (!sil) {
    if (c.kind === 'flyer' && head.r > 0 && c.id !== 'grimpaile') {
      mouth = `<path d="M${f(head.x + head.r - 2)},${f(head.y - 1)} l${f(8)},${f(3)} l-8,3Z" fill="${pal.accent}" ${sk({ w: `1.6` })}/>`;
    } else {
      mouth = `<path d="M${f(mouthX - 3)},${f(mouthY)} q3,3 6,0" fill="none" ${sk({ w: `1.6` })}/>`;
    }
    mouth += `<ellipse cx="${f(mouthX - er * 0.6)}" cy="${f(mouthY - 1)}" rx="${f(er * 0.55)}" ry="${f(er * 0.32)}" fill="#ff7a8a" opacity=".45"/>`;
  }

  const glow = night && !sil ? `<circle cx="50" cy="55" r="44" fill="url(#${id}g)"/>` : '';
  const shadow = opts.shadow && c.zone === 'land' ? `<ellipse cx="50" cy="93" rx="30" ry="4" fill="${INK}" opacity=".18"/>` : '';
  const anim = opts.animated;

  const dims = opts.px ? ` width="${opts.px}" height="${opts.px}"` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg"${dims} viewBox="0 0 100 100" class="creature-svg${anim ? ' is-animated' : ''} k-${c.kind}" role="img" aria-label="${c.name}">` +
    `<defs><clipPath id="${id}b"><path d="${body}"/></clipPath>${night ? `<radialGradient id="${id}g"><stop offset="0" stop-color="${pal.glow}" stop-opacity=".45"/><stop offset="1" stop-color="${pal.glow}" stop-opacity="0"/></radialGradient>` : ''}</defs>` +
    glow + shadow +
    `<g class="cr-bob">` +
    (flap ? `<g class="cr-flap cr-flap-back">${flap}</g>` : '') +
    back.join('') +
    `<path d="${body}" fill="${fill(pal.body)}" ${stroke}/>` +
    patternSvg +
    `<path d="${body}" fill="none" ${stroke}/>` +
    headSvg +
    top.join('') +
    `<g class="cr-blink">${eyes.join('')}</g>` +
    mouth +
    front.join('') +
    (flapFront ? `<g class="cr-flap">${flapFront}</g>` : '') +
    `</g></svg>`;
}

/** Le Veilleur : la vraie forme de Mochi, un grand slime de nuit aux cinq yeux. */
function veilleurSVG(opts: SvgOptions): string {
  const sil = !!opts.silhouette;
  const id = `vl${opts.uid ?? (uidCounter++).toString(36)}`;
  const body = sil ? INK : `url(#${id}body)`;
  const eyes = [
    [50, 48, 9.5],
    [33, 56, 5],
    [67, 56, 5],
    [40, 36, 3.8],
    [60, 36, 3.8],
  ]
    .map(([x, y, rr]) =>
      sil
        ? `<circle cx="${x}" cy="${y}" r="${rr * 0.6}" fill="#ffcf5a"/>`
        : `<circle cx="${x}" cy="${y}" r="${rr}" fill="#fff6d8" stroke="${INK}" stroke-width="1.6"/><circle cx="${x + rr * 0.15}" cy="${y + rr * 0.1}" r="${rr * 0.55}" fill="#ffb347"/><circle cx="${x - rr * 0.1}" cy="${y - rr * 0.3}" r="${rr * 0.2}" fill="#fff"/>`,
    )
    .join('');
  const dims = opts.px ? ` width="${opts.px}" height="${opts.px}"` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg"${dims} viewBox="0 0 100 100" class="creature-svg${opts.animated ? ' is-animated' : ''} k-floater" role="img" aria-label="${sil ? 'Créature inconnue' : 'Le Veilleur'}">` +
    `<defs><radialGradient id="${id}body" cx=".4" cy=".3" r=".85"><stop offset="0" stop-color="#7fe0c4"/><stop offset=".45" stop-color="#2f7f86"/><stop offset="1" stop-color="#16304a"/></radialGradient><radialGradient id="${id}halo"><stop offset="0" stop-color="#ffcf5a" stop-opacity=".35"/><stop offset="1" stop-color="#ffcf5a" stop-opacity="0"/></radialGradient><radialGradient id="${id}core"><stop offset="0" stop-color="#fff2b8"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient></defs>` +
    (sil ? '' : `<circle cx="50" cy="52" r="48" fill="url(#${id}halo)"/>`) +
    `<g class="cr-bob"><path d="M56,18 q4,-12 14,-12 q-2,10 -14,12Z" fill="${sil ? INK : '#6cbf4a'}" stroke="${INK}" stroke-width="2"/>` +
    `<path d="M50,18 C74,18 90,40 90,66 C90,76 86,80 80,82 C76,88 70,84 66,88 C60,92 56,86 50,88 C44,90 40,86 34,88 C28,88 26,84 20,82 C12,80 10,74 10,66 C10,40 26,18 50,18Z" fill="${body}" stroke="${INK}" stroke-width="2.2"/>` +
    (sil ? '' : `<ellipse cx="30" cy="36" rx="9" ry="5" transform="rotate(-35 30 36)" fill="#fff" opacity=".35"/><circle cx="64" cy="74" r="10" fill="url(#${id}core)"/><g fill="#ffcf5a" opacity=".8"><circle cx="26" cy="72" r="1.2"/><circle cx="74" cy="66" r="1.4"/><circle cx="44" cy="78" r="1.1"/></g>`) +
    `<g class="cr-blink">${eyes}</g></g></svg>`;
}

/** URL de données pour dessiner une créature sur canvas. */
export const creatureDataUrl = (c: Creature) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(creatureSVG(c, { uid: 'w', px: 128 }))}`;
