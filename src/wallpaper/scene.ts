import { CREATURES, RARE_NIGHT_ID, type Creature } from '../world/creatures';
import { creatureSprite, spriteCanvas, veilleurSprite } from '../world/sprite';
import { clamp, mulberry32, makeNoise2D, fbm, type Rng } from '../world/rng';
import { isDeepNight, moonPhase, now, sunAltitude, sunTimes, weatherAt, type Weather } from '../os/time';
import { css, hex, mix, type RGB } from './color';

/**
 * Le fond d'écran de Lucarne : une scène en pixel art, rendue en basse résolution puis agrandie
 * sans lissage. Plans en parallaxe (ciel, archipel, île, premier plan), lumière qui suit l'heure réelle,
 * lanternes et fenêtre éclairées la nuit, reflets dans l'eau, météo, créatures animées.
 */
export interface SceneOptions {
  layout: 'desktop' | 'phone';
  reducedMotion: boolean;
  aurora: boolean;
  veilleur: number;
  forceNight: boolean;
}
export interface SceneCallbacks {
  onCreatureClick?: (id: string) => void;
  onRareSeen?: () => void;
}

// --- Palettes par altitude du soleil ------------------------------------------------
const KEYS = [
  'skyTop', 'skyMid', 'skyBot', 'far2', 'far1', 'hill', 'hillDark', 'hillLight', 'tree', 'treeDark', 'sea', 'seaDeep', 'seaLight',
  'grass', 'grassDark', 'grassLight', 'dirt', 'dirtDark', 'stone', 'stoneLight', 'stoneDark', 'wood', 'woodDark', 'roof', 'cloud', 'cloudShadow', 'leaf', 'leafDark', 'leafLight',
  'sand', 'sandDark', 'sandLight',
] as const;
type Key = (typeof KEYS)[number];
type Pal = Record<Key, RGB> & { darken: number };

const STOP = (alt: number, darken: number, cols: string): [number, string[], number] => [alt, cols.trim().split(/\s+/), darken];
const PAL_STOPS: [number, string[], number][] = [
  // nuit profonde
  STOP(-30, 0.55, `#060a1a #0d1633 #1a2648 #182241 #121a33 #101a2a #0a111d #1f3247 #0b1620 #060d14 #0c1829 #08101d #34527a
    #18332a #0e2219 #27503a #261c20 #171115 #333544 #4c5163 #1f2029 #35261f #201614 #261f2c #263152 #18203b #14301f #0b1d13 #22482d`),
  // heure bleue
  STOP(-8, 0.38, `#121a3c #2b2c5c #5e4775 #3a3561 #2b2a4d #262741 #1b1b30 #4d4266 #191a2e #101120 #2e2f58 #1f2142 #8a6aa0
    #283a35 #1b2a26 #3e5a44 #3e2c2e #29191d #4a4a5c #6a6a80 #2e2e3c #4a3430 #301f1c #3a2c3c #3e3a66 #2a284a #213a2c #14261c #35583c`),
  // coucher
  STOP(-1.5, 0.18, `#2a3266 #865877 #ee9467 #7a5878 #5e4668 #3f3653 #2b2439 #9a6070 #24243a #161626 #3d3c66 #2a2a4c #f3a070
    #3d4a36 #293424 #7d7c48 #5a3a34 #3c2622 #6a5e66 #9a8a84 #463c44 #6a4434 #46281e #6a3838 #e8a080 #9a6078 #2f4a30 #1d3020 #6a7a40`),
  // heure dorée
  STOP(5, 0.05, `#4c6aa2 #c09ea2 #f4c690 #9c98b0 #7c809c #5a6a58 #3e4a42 #c8b07c #2e4838 #1e3228 #4c6a8a #3a5674 #f4d4a2
    #5c7a3a #3c5430 #a8b060 #6c4a36 #4a3226 #7c7a7e #aaa69c #565258 #7c5636 #553a26 #8c4a3a #f8e0c4 #c4a0a0 #3c6a3e #264a2c #8cb050`),
  // jour
  STOP(18, 0, `#5a8cc0 #9cc0d8 #dce6de #a2b6c6 #88a2b6 #5e8060 #44604a #a2ba7a #2e5a3e #1e402e #4a88a0 #2e6a84 #d4eaea
    #5e8a3a #3e6a2e #a8c260 #6e5038 #4e3828 #8a8680 #b6b2a6 #5a5650 #7a5636 #553a26 #8a4a3a #f4f6f2 #bccad6 #3e7a3e #285a30 #8cc054`),
  STOP(50, 0, `#4a86c4 #96c2e2 #e2ecea #a8bccc #8ea8bc #628662 #46644c #aac27e #2e5e40 #1e4230 #4a8ea6 #2e6e88 #dcf0f0
    #62903c #406e2e #b0c866 #6e5038 #4e3828 #8e8a84 #bab6aa #5c5852 #7c5838 #563b27 #8e4c3c #fafcf8 #c2d0dc #407e40 #2a5e32 #90c656`),
];

const SAND = [
  '#3a3c4c #25262f #4e5062',
  '#6c6074 #4a3e54 #8c7c8e',
  '#c8947a #8c5e52 #eab494',
  '#e2c28e #b08c60 #f6deb0',
  '#d9caa2 #ad9c76 #eee4c4',
  '#ddd0a8 #b2a27c #f2eaca',
];
PAL_STOPS.forEach((st, i) => st[1].push(...SAND[i].split(' ')));

/** Hachage entier → [0, 1). */
function h2(x: number, y: number, s: number) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Bruit cellulaire (Worley) : sert à découper la roche en blocs et facettes. */
function worley(x: number, y: number, cw: number, ch: number) {
  const cx = Math.floor(x / cw);
  const cy = Math.floor(y / ch);
  let d1 = 9;
  let d2 = 9;
  let id = 0;
  for (let gy = cy - 1; gy <= cy + 1; gy++)
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      const fx = (gx + 0.15 + 0.7 * h2(gx, gy, 1)) * cw;
      const fy = (gy + 0.15 + 0.7 * h2(gx, gy, 2)) * ch;
      const d = Math.hypot((x + 0.5 - fx) / cw, (y + 0.5 - fy) / ch);
      if (d < d1) {
        d2 = d1;
        d1 = d;
        id = gx * 7919 + gy * 104729;
      } else if (d < d2) d2 = d;
    }
  return { d1, d2, id };
}
const mossNoise = makeNoise2D(5151);

function paletteAt(alt: number, w: Weather): Pal {
  let i = 1;
  while (i < PAL_STOPS.length - 1 && alt > PAL_STOPS[i][0]) i++;
  const [a0, c0, d0] = PAL_STOPS[i - 1];
  const [a1, c1, d1] = PAL_STOPS[i];
  const t = clamp((alt - a0) / (a1 - a0));
  const pal = { darken: d0 + (d1 - d0) * t } as Pal;
  const grey = hex(alt < -4 ? '#1c2232' : '#8e98a2');
  KEYS.forEach((k, j) => {
    const col = mix(hex(c0[j]), hex(c1[j]), t);
    const cloudy = k.startsWith('sky') || k === 'sea' || k === 'seaLight' || k.startsWith('far') ? w.cloud * 0.45 : w.cloud * 0.18;
    pal[k] = mix(col, grey, cloudy);
  });
  return pal;
}

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const dith = (x: number, y: number) => BAYER4[(((y % 4) + 4) % 4) * 4 + (((x % 4) + 4) % 4)];

function activeNow(c: Creature, phase: 'night' | 'twilight' | 'day'): boolean {
  if (c.activity === 'nocturne') return phase === 'night';
  if (c.activity === 'diurne') return phase !== 'night';
  return phase === 'twilight' || phase === 'night';
}
const RARITY_WEIGHT: Record<string, number> = { commune: 6, 'peu commune': 3, rare: 1.2, légendaire: 0.3, unique: 0 };
function weightedPick(list: Creature[], r: Rng): Creature {
  const total = list.reduce((a, c) => a + RARITY_WEIGHT[c.rarity], 0);
  let x = r() * total;
  for (const c of list) {
    x -= RARITY_WEIGHT[c.rarity];
    if (x <= 0) return c;
  }
  return list[list.length - 1];
}

interface Inst {
  c: Creature;
  x: number;
  y: number;
  baseY: number;
  vx: number;
  dir: 1 | -1;
  t: number;
  frame: number;
  state: 'move' | 'pause' | 'under' | 'jump';
  timer: number;
  minX: number;
  maxX: number;
  alpha: number;
  visible: boolean;
  jump?: { x0: number; span: number; h: number; t: number; dur: number };
  special?: boolean;
}
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  kind: 'smoke' | 'leaf' | 'fly' | 'mote' | 'splash' | 'spark';
}

type Ctx = CanvasRenderingContext2D;
const M = 10; // marge de parallaxe (pixels basse résolution)
const FLOWERS = ['#f2c14e', '#e8a0c8', '#f3ead6', '#c9a6ff', '#ff8f6a'];
const vcache = new Map<string, HTMLCanvasElement>();

export class IslandScene {
  private ctx: Ctx;
  private W = 0;
  private H = 0;
  private dpr = 1;
  private S = 3;
  private LW = 0;
  private LH = 0;
  private hY = 0;
  /** Ligne d'eau au pied de l'île (plan moyen). */
  private bY = 0;
  /** Côté d'où vient la lumière : 1 = de la gauche, -1 = de la droite. */
  private ls = 1;
  private tint: RGB = [255, 240, 200];
  private peak = { x: 0, y: 0 };
  private shore = { x0: 0, x1: 0 };
  private itC!: HTMLCanvasElement;
  private vig!: HTMLCanvasElement;
  private gY = 0;
  private wY = 0;
  private buf!: HTMLCanvasElement;
  private b!: Ctx;
  private skyL!: HTMLCanvasElement;
  private islL!: HTMLCanvasElement;
  private fgL!: HTMLCanvasElement;
  private clouds: { c: HTMLCanvasElement; x: number; y: number; v: number }[] = [];
  private stars: { x: number; y: number; b: number; big: boolean; tw: number }[] = [];
  private inst: Inst[] = [];
  private parts: Particle[] = [];
  private drops: { x: number; y: number; v: number }[] = [];
  private pal!: Pal;
  private alt = 0;
  private nf = 0;
  private weather!: Weather;
  private sunPos = { x: 0, y: 0, vis: false };
  private moonPos = { x: 0, y: 0, vis: false };
  private props = {
    lanterns: [] as { x: number; y: number }[],
    cabin: { x: 0, y: 0, w: 0, h: 0 },
    chimney: { x: 0, y: 0 },
    flag: { x: 0, y: 0 },
    lighthouse: { x: 0, y: 0 },
    mushrooms: [] as { x: number; y: number }[],
    treeX: 0,
  };
  private raf = 0;
  private last = 0;
  private t = 0;
  private staticAt = 0;
  private running = false;
  private lowPower: boolean;
  private rng: Rng = mulberry32(11);
  private phaseName: 'night' | 'twilight' | 'day' = 'day';
  private phaseKey = '';
  private rotateTimer = 25;
  private rare: Inst | null = null;
  private rareTimer = 6;
  private target = { x: 0, y: 0 };
  private par = { x: 0, y: 0 };
  private off = { sky: 0, isl: 0, fg: 0 };
  private dirty = true;

  constructor(
    private canvas: HTMLCanvasElement,
    private opts: SceneOptions,
    private cb: SceneCallbacks = {},
  ) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D indisponible');
    this.ctx = ctx;
    const nav = navigator as Navigator & { deviceMemory?: number };
    this.lowPower = (nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4;
    this.resize();
  }

  pointer(nx: number, ny: number) {
    this.target = { x: clamp(nx, -1, 1), y: clamp(ny, -1, 1) };
  }

  setOptions(o: Partial<SceneOptions>) {
    const before = JSON.stringify([this.opts.layout, this.opts.forceNight]);
    this.opts = { ...this.opts, ...o };
    if (before !== JSON.stringify([this.opts.layout, this.opts.forceNight])) this.resize();
    if (!this.running) this.frame(performance.now(), true);
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    this.W = Math.max(1, Math.round(r.width || window.innerWidth));
    this.H = Math.max(1, Math.round(r.height || window.innerHeight));
    const phone = this.opts.layout === 'phone';
    this.S = phone ? 3 : Math.max(2, Math.min(4, Math.round(this.W / 470)));
    this.LW = Math.ceil(this.W / this.S);
    this.LH = Math.ceil(this.H / this.S);
    this.hY = Math.round(this.LH * (phone ? 0.37 : 0.44));
    this.gY = Math.round(this.LH * (phone ? 0.6 : 0.72));
    this.bY = this.hY + Math.round((this.gY - this.hY) * 0.34);
    this.wY = this.gY + Math.round(this.LH * (phone ? 0.065 : 0.075));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.W * this.dpr);
    this.canvas.height = Math.round(this.H * this.dpr);
    this.buf = document.createElement('canvas');
    this.buf.width = this.LW;
    this.buf.height = this.LH;
    this.b = this.buf.getContext('2d')!;
    this.itC = document.createElement('canvas');
    this.itC.width = this.LW + 2 * M;
    this.itC.height = this.LH;
    this.buildStars();
    this.dirty = true;
    this.phaseKey = '';
    this.frame(performance.now(), true);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const loop = (ts: number) => {
      if (!this.running) return;
      this.frame(ts);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }
  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }
  dispose() {
    this.stop();
  }
  snapshot() {
    return this.canvas;
  }

  click(x: number, y: number): boolean {
    const lx = x / this.S;
    const ly = y / this.S;
    const list = this.rare ? [this.rare, ...this.inst] : this.inst;
    for (let i = list.length - 1; i >= 0; i--) {
      const k = list[i];
      if (!k.visible) continue;
      const sx = k.x + (k.c.zone === 'land' ? this.off.fg : this.off.isl) + M;
      if (lx >= sx + 3 && lx <= sx + 29 && ly >= k.y + 3 && ly <= k.y + 31) {
        if (k.special) this.cb.onRareSeen?.();
        this.cb.onCreatureClick?.(k.c.id);
        this.spark(k.x + 16, k.y + 10, k.c.zone === 'land');
        return true;
      }
    }
    return false;
  }

  // ---------------------------------------------------------------------------
  private buildStars() {
    const r = mulberry32(99);
    this.stars = Array.from({ length: this.lowPower ? 90 : 160 }, () => ({
      x: Math.floor(r() * (this.LW + 2 * M)),
      y: Math.floor(Math.pow(r(), 1.5) * this.LH * 0.48),
      b: 0.35 + r() * 0.65,
      big: r() < 0.05,
      tw: r() * 6.28,
    }));
  }

  private computeEnv() {
    const d = now();
    let alt = sunAltitude(d);
    if (this.opts.forceNight) alt = Math.min(alt, -22);
    this.alt = alt;
    this.weather = weatherAt(d);
    this.pal = paletteAt(alt, this.weather);
    this.nf = clamp((3 - alt) / 14);
    const { rise, set, dayLen } = sunTimes(d);
    const h = d.getHours() + d.getMinutes() / 60;
    const fd = clamp((h - rise) / dayLen);
    const W = this.LW + 2 * M;
    this.sunPos = { x: Math.round(W * (0.12 + 0.76 * fd)), y: Math.round(this.hY - Math.sin(Math.PI * fd) * this.hY * 0.8 + 6), vis: alt > -3 && !this.opts.forceNight };
    const nightLen = 24 - dayLen;
    const tn = h > set ? h - set : h + 24 - set;
    const fn = this.opts.forceNight && alt > -22 ? 0.42 : clamp(tn / nightLen);
    this.moonPos = { x: Math.round(W * (0.15 + 0.7 * fn)), y: Math.round(this.hY - Math.sin(Math.PI * fn) * this.hY * 0.72 + 4), vis: this.nf > 0.3 };
    const src = this.sunPos.vis ? this.sunPos : this.moonPos;
    this.ls = src.x < W / 2 ? 1 : -1;
    this.tint = this.sunPos.vis ? mix(hex('#fff0c8'), hex('#ffa060'), clamp(1 - alt / 10)) : hex('#b8ccff');
  }

  private build() {
    this.computeEnv();
    const p = this.pal;
    const W = this.LW + 2 * M;
    const { LH, hY, gY, wY } = this;
    const phone = this.opts.layout === 'phone';
    const r = mulberry32(42);

    // ===== Ciel ==================================================================
    const sky = document.createElement('canvas');
    sky.width = W;
    sky.height = hY + 2;
    const s = sky.getContext('2d')!;
    const img = s.createImageData(W, hY + 2);
    for (let y = 0; y < hY + 2; y++) {
      const t = y / hY;
      for (let x = 0; x < W; x++) {
        const u = t < 0.55 ? t / 0.55 : (t - 0.55) / 0.45;
        const a = t < 0.55 ? p.skyTop : p.skyMid;
        const b2 = t < 0.55 ? p.skyMid : p.skyBot;
        const steps = 7;
        const q = Math.floor(u * steps + dith(x, y) * 0.999) / steps;
        const c = mix(a, b2, Math.min(1, q));
        const i = (y * W + x) * 4;
        img.data[i] = c[0];
        img.data[i + 1] = c[1];
        img.data[i + 2] = c[2];
        img.data[i + 3] = 255;
      }
    }
    s.putImageData(img, 0, 0);
    if (this.sunPos.vis) {
      const { x, y } = this.sunPos;
      for (const [rad, al] of [
        [30, 0.07],
        [20, 0.09],
        [13, 0.13],
      ] as const) {
        s.fillStyle = `rgba(255,236,190,${al * (1 - this.weather.cloud * 0.7)})`;
        this.disc(s, x, y, rad);
      }
      s.fillStyle = css(mix(hex('#fff6d8'), hex('#ffb070'), clamp(1 - this.alt / 8)));
      this.disc(s, x, y, phone ? 5 : 6);
    }
    if (this.moonPos.vis) this.drawMoon(s, this.moonPos.x, this.moonPos.y, phone ? 5 : 7);
    // archipel lointain (deux plans)
    const n = makeNoise2D(777);
    const layers: [number, RGB, number, number, number][] = [
      [0, mix(p.far2, p.skyBot, 0.35), hY - 1, 0.13, 0.012],
      [1, mix(p.far1, p.skyBot, 0.18), hY, 0.07, 0.025],
    ];
    for (const [layer, col, base, amp, freq] of layers) {
      for (let x = 0; x < W; x++) {
        const v = fbm(n, x * freq + layer * 13.7, layer * 3.1, 4);
        const hgt = (v - (layer ? 0.5 : 0.47)) * LH * amp * 5;
        if (hgt <= 0.5) continue;
        s.fillStyle = css(col);
        s.fillRect(x, Math.round(base - hgt), 1, Math.ceil(hgt) + 2);
        if (hgt > 1.5 && x % 2 === 0) {
          s.fillStyle = css(mix(col, p.skyBot, 0.4));
          s.fillRect(x, Math.round(base - hgt), 1, 1);
        }
      }
    }
    this.skyL = sky;

    // ===== Île et mer =============================================================
    const isl = document.createElement('canvas');
    isl.width = W;
    isl.height = LH;
    const k = isl.getContext('2d')!;
    const bY = this.bY;
    for (let y = hY; y < wY + 2; y++) {
      const t = (y - hY) / (gY - hY);
      for (let x = 0; x < W; x++) {
        const q = Math.floor(t * 6 + dith(x, y)) / 6;
        k.fillStyle = css(mix(mix(p.skyBot, p.sea, 0.55), p.seaDeep, Math.min(1, q)));
        k.fillRect(x, y, 1, 1);
      }
    }
    const ls = this.ls;
    const LX = -ls * 0.62;
    const LY = -0.78;
    const tint = this.tint;
    const islW = Math.round(W * (phone ? 1.45 : 0.98));
    const islX = Math.round(W * (phone ? 0.55 : 0.5) - islW / 2);
    const islH = Math.round(LH * (phone ? 0.22 : 0.3));
    const bump = (u: number, c: number, w: number) => Math.exp(-(((u - c) / w) ** 2));
    const top: number[] = [];
    const elev: number[] = [];
    const sandPx: number[] = [];
    for (let i = 0; i < islW; i++) {
      const u = i / (islW - 1);
      let e = 0.92 * bump(u, 0.6, 0.15) + 0.5 * bump(u, 0.36, 0.15) + 0.4 * bump(u, 0.84, 0.065) + 0.2 * bump(u, 0.13, 0.09) + 0.12 * bump(u, 0.48, 0.3);
      e *= clamp(Math.min(u / 0.07, (1 - u) / 0.035));
      e += (fbm(n, u * 16, 3.3, 4) - 0.5) * 0.14 * clamp(e * 2.5);
      e = Math.max(0, e);
      elev.push(e);
      top.push(e > 0.012 ? Math.round(bY - e * islH) : bY + 1);
      const beach = clamp(1 - e * 3.2) * clamp((0.8 - u) * 8) * (0.55 + 0.45 * fbm(n, u * 9, 8.8, 2));
      sandPx.push(e > 0.012 ? Math.round(beach * 6) : 0);
    }
    const id = k.getImageData(0, 0, W, LH);
    const D = id.data;
    const put = (x: number, y: number, c: RGB) => {
      if (x < 0 || x >= W || y < 0 || y >= LH) return;
      const o = (y * W + x) * 4;
      D[o] = c[0];
      D[o + 1] = c[1];
      D[o + 2] = c[2];
      D[o + 3] = 255;
    };
    const hazeA = 0.1;
    const rockAt = (x: number, y: number, i: number) => {
      const u = i / (islW - 1);
      const sl = (top[Math.min(islW - 1, i + 2)] - top[Math.max(0, i - 2)]) / 4;
      const e = (bY - y) / islH;
      return clamp((e - 0.6) * 3) + clamp((Math.abs(sl) - 0.95) * 1.4) + (u > 0.79 ? 0.85 : 0) + (fbm(n, x * 0.05, y * 0.09, 3) - 0.5) * 1.1;
    };
    for (let i = 0; i < islW; i++) {
      const x = islX + i;
      const ty = top[i];
      if (ty > bY || x < 0 || x >= W) continue;
      const sl = (top[Math.min(islW - 1, i + 7)] - top[Math.max(0, i - 7)]) / 14;
      for (let y = ty; y <= bY; y++) {
        const depth = (y - ty) / Math.max(1, bY - ty);
        const relief = (fbm(n, x * 0.06, y * 0.1 + 20, 3) - 0.5) * 1.6;
        const nx = clamp(sl * 0.9 + relief, -1.2, 1.2) * (1 - depth * 0.4);
        const ny = -1 + depth * 0.75;
        const dot = (nx * LX + ny * LY) / Math.hypot(nx, ny);
        let c: RGB;
        if (bY - y < sandPx[i]) {
          // sable fin : grains clairs et sombres, sable mouillé près de l'eau
          const g = h2(x, y, 5);
          c = bY - y <= 1 ? p.sandDark : g > 0.88 ? p.sandLight : g < 0.1 ? mix(p.sand, p.sandDark, 0.6) : p.sand;
          if (dot > 0.45 && bY - y > 1 && dith(x, y) > 0.5) c = mix(c, p.sandLight, 0.5);
        } else if (rockAt(x, y, i) > 0.55) {
          c = this.rockCol(x, y, nx, ny, LX, LY, tint);
        } else {
          const tex = fbm(n, x * 0.12, y * 0.2, 3);
          const v = dot * 0.85 + (tex - 0.5) * 0.7 + (dith(x, y) - 0.5) * 0.3 - depth * 0.25 - 0.25;
          c = v > 0.62 ? mix(p.hillLight, tint, 0.18) : v > 0.22 ? p.hillLight : v > -0.15 ? p.hill : v > -0.5 ? mix(p.hill, p.hillDark, 0.55) : p.hillDark;
          if (fbm(n, x * 0.04, y * 0.08 + 40, 2) > 0.6) c = mix(c, p.dirt, 0.18);
          if (y === ty && dot > 0.1) c = mix(p.hillLight, tint, 0.4);
          // transition avec le sable : herbe rase
          if (sandPx[i] && bY - y === sandPx[i]) c = mix(c, p.sand, 0.4);
        }
        put(x, y, mix(c, p.skyBot, hazeA + (1 - depth) * 0.04));
      }
    }
    // aiguilles rocheuses au large du cap
    const stacks = phone ? [] : [[0.955, 5, 15], [0.985, 4, 9], [0.925, 3, 6]];
    for (const [fu, sw, sh] of stacks) {
      const cx = Math.round(islX + fu * islW);
      for (let dx = -sw; dx <= sw; dx++) {
        const q = dx / sw;
        const ht = Math.round(sh * (1 - q * q * 0.85) + (h2(cx + dx, 1, 9) - 0.5) * 2);
        for (let y = bY - ht; y <= bY + 1; y++) {
          const ny = -1 + (y - (bY - ht)) / ht * 0.8;
          put(cx + dx, y, mix(this.rockCol(cx + dx, y, q, ny, LX, LY, tint), p.skyBot, hazeA));
        }
      }
    }
    k.putImageData(id, 0, 0);
    // forêt : arbres plantés à différentes profondeurs, dessinés du fond vers l'avant
    const trees: { x: number; y: number; h: number; round: boolean }[] = [];
    for (let j = 0; j < islW * 2.2; j++) {
      const i = Math.floor(r() * islW);
      const u = i / (islW - 1);
      if (top[i] > bY - 4) continue;
      const fm = bump(u, 0.3, 0.17) + 0.8 * bump(u, 0.69, 0.06) + 0.5 * bump(u, 0.12, 0.05) + (fbm(n, u * 11, 1.7, 2) - 0.5) * 1.2;
      if (fm < 0.5) continue;
      const span = bY - sandPx[i] - 3 - top[i];
      const y = Math.round(top[i] + 1 + Math.pow(r(), 1.6) * span * 0.75);
      if (rockAt(islX + i, y, i) > 0.4) continue;
      trees.push({ x: islX + i, y, h: 4 + Math.floor(r() * 5), round: r() < 0.22 && u < 0.55 });
    }
    trees.sort((a, b2) => a.y - b2.y);
    for (const t of trees) this.islandTree(k, t.x, t.y, t.h, t.round);
    // phare et maison du gardien sur le cap
    let li = Math.round(islW * 0.8);
    for (let i = Math.round(islW * 0.8); i < Math.round(islW * 0.88); i++) if (top[i] < top[li]) li = i;
    const lx = islX + li;
    const ly = top[li] + 1;
    const lh = phone ? 11 : 16;
    for (let j = 0; j < lh; j++) {
      const band = Math.floor(j / 3) % 2 === 0;
      const base = hex(band ? '#f2ede2' : '#c8442c');
      const wdt = j < lh * 0.5 ? 2 : 1;
      for (let dx = -wdt; dx <= wdt; dx++) {
        const lit = dx * ls < 0 ? 0.12 : dx * ls > 0 ? -0.3 : 0;
        k.fillStyle = css(mix(lit > 0 ? mix(base, tint, 0.3) : mix(base, hex('#1a1424'), -lit), p.hillDark, this.nf * 0.6));
        k.fillRect(lx + dx, ly - j, 1, 1);
      }
    }
    k.fillStyle = css(p.treeDark);
    k.fillRect(lx - 2, ly - lh - 1, 5, 1);
    k.fillRect(lx - 1, ly - lh - 4, 3, 1);
    k.fillStyle = css(mix(hex('#ffe08a'), p.hillDark, 1 - this.nf));
    k.fillRect(lx - 1, ly - lh - 3, 3, 2);
    const hx = lx - 9 * ls;
    const hy = top[li - 9 * ls] ?? ly;
    for (let j = 0; j < 4; j++)
      for (let dx = 0; dx < 6; dx++) {
        k.fillStyle = css(mix(dx === (ls > 0 ? 5 : 0) ? hex('#b8b0a4') : hex('#ece4d6'), p.hillDark, this.nf * 0.6));
        k.fillRect(hx - 3 + dx, hy - j, 1, 1);
      }
    for (let j = 0; j < 3; j++) {
      k.fillStyle = css(mix(hex('#a04030'), p.hillDark, this.nf * 0.6));
      k.fillRect(hx - 4 + j, hy - 4 - j, 8 - j * 2, 1);
    }
    if (this.nf > 0.4) {
      k.fillStyle = '#ffd37a';
      k.fillRect(hx, hy - 2, 1, 1);
    }
    this.props.lighthouse = { x: lx, y: ly - lh - 2 };
    let pk = 0;
    for (let i = 0; i < islW; i++) if (top[i] < top[pk]) pk = i;
    this.peak = { x: islX + pk, y: top[pk] };
    this.shore = { x0: Math.max(0, islX), x1: Math.min(W, islX + islW) };
    this.islL = isl;

    // ===== Premier plan : la rive, la station d'Iris ============================
    const fg = document.createElement('canvas');
    fg.width = W;
    fg.height = LH;
    const f = fg.getContext('2d')!;
    const gn = makeNoise2D(4242);
    const ground: number[] = [];
    for (let x = 0; x < W; x++) ground.push(gY + Math.round((fbm(gn, x * 0.04, 0.5, 3) - 0.5) * 3));
    for (let x = 0; x < W; x++) {
      const soil = ground[x] + 4 + Math.round(fbm(gn, x * 0.08, 4.4, 2) * 4);
      for (let y = ground[x]; y < wY; y++) {
        let c: RGB;
        if (y < soil) {
          const t = (y - ground[x]) / (soil - ground[x]);
          c = t + dith(x, y) * 0.35 > 0.55 ? p.dirtDark : p.dirt;
          if (y === soil - 1) c = mix(p.dirtDark, hex('#05070c'), 0.3);
        } else {
          // sable fin, plus sombre et mouillé près de l'eau, ombre portée du talus
          const g = h2(x, y, 3);
          const wet = (y - soil) / (wY - soil);
          c = g > 0.9 ? p.sandLight : g < 0.08 ? mix(p.sand, p.sandDark, 0.7) : p.sand;
          if (y - soil < 2) c = mix(c, p.sandDark, 0.55);
          if (wet + dith(x, y) * 0.2 > 0.72) c = mix(c, p.sandDark, 0.75);
          if (wet > 0.9) c = mix(p.sandDark, p.seaDeep, 0.3);
        }
        f.fillStyle = css(c);
        f.fillRect(x, y, 1, 1);
      }
      if (h2(x, 7, 7) < 0.02) {
        f.fillStyle = css(mix(hex('#f4e8e0'), p.sandDark, p.darken));
        f.fillRect(x, soil + 3 + Math.floor(h2(x, 8, 8) * (wY - soil - 6)), 2, 1);
      }
    }
    for (let k2 = 0; k2 < W / 40; k2++) {
      const sx = Math.floor(r() * W);
      const sy = ground[sx] + 2 + Math.floor(r() * 3);
      const sw = 2 + Math.floor(r() * 3);
      f.fillStyle = css(p.stoneDark);
      f.fillRect(sx, sy + 1, sw, 1);
      f.fillStyle = css(p.stone);
      f.fillRect(sx, sy, sw, 1);
      f.fillStyle = css(p.stoneLight);
      f.fillRect(sx, sy, 1, 1);
    }
    f.fillStyle = css(mix(p.woodDark, p.dirtDark, 0.4));
    for (let k2 = 0; k2 < W / 40; k2++) {
      let x = Math.floor(r() * W);
      let y = gY + 2;
      for (let j = 0; j < 8; j++) {
        f.fillRect(x, y, 1, 1);
        x += r() < 0.5 ? 1 : -1;
        y += r() < 0.7 ? 1 : 0;
      }
    }
    for (let x = 0; x < W; x++) {
      const gy = ground[x];
      f.fillStyle = css(p.grassDark);
      f.fillRect(x, gy, 1, 2);
      f.fillStyle = css(p.grass);
      f.fillRect(x, gy - 1, 1, 1);
      const blade = fbm(gn, x * 0.35, 3.3, 2);
      if (blade > 0.5) {
        const h = blade > 0.62 ? 3 : 2;
        for (let j = 1; j <= h; j++) {
          f.fillStyle = css(j === h ? p.grassLight : p.grass);
          f.fillRect(x, gy - 1 - j, 1, 1);
        }
      }
      if (r() < 0.04) {
        f.fillStyle = css(mix(hex(FLOWERS[Math.floor(r() * FLOWERS.length)]), hex('#0a1020'), p.darken * 0.8));
        f.fillRect(x, gy - 3, 1, 1);
      }
    }
    const X = (fx: number) => Math.round(M + fx * this.LW);
    const G = (x: number) => ground[Math.max(0, Math.min(W - 1, x))];
    const L = phone
      ? { tree: 0.88, sign: 0.1, lantern1: 0.22, fence: [0.27, 0.35], cabin: 0.53, flag: 0.73, lantern2: -1, stones: -1 }
      : { tree: 0.19, sign: 0.31, lantern1: 0.39, fence: [0.44, 0.52], cabin: 0.6, flag: 0.72, lantern2: 0.8, stones: 0.9 };
    const cabSc = phone ? 1.1 : 1.45;
    const casters: [number, number, number][] = [
      [X(L.tree) - 4, 8, (phone ? 0.85 : 1.25) * 64],
      [X(L.tree) - 34, 70, (phone ? 0.85 : 1.25) * 40],
      [X(L.cabin) - Math.round(17 * cabSc), Math.round(34 * cabSc), 32 * cabSc],
      [X(L.sign), 2, 13],
      [X(L.flag), 1, 23],
      [X(L.fence[0]), X(L.fence[1]) - X(L.fence[0]), 7],
    ];
    if (L.stones > 0) casters.push([X(L.stones) - 6, 19, 16]);
    for (const lxF of [L.lantern1, L.lantern2]) if (lxF > 0) casters.push([X(lxF), 2, 18]);
    for (const [cx, cw, ch] of casters) this.castShadow(f, cx, cw, ch, G);
    for (const fx of phone ? [0.04, 0.42, 0.97] : [0.05, 0.27, 0.49, 0.69, 0.95]) this.drawBoulder(f, X(fx), wY, 4 + Math.floor(r() * 6), 3 + Math.floor(r() * 4));
    this.drawTree(f, X(L.tree), G(X(L.tree)), phone ? 0.85 : 1.25, r);
    this.props.treeX = X(L.tree);
    this.drawSign(f, X(L.sign), G(X(L.sign)));
    this.drawFence(f, X(L.fence[0]), X(L.fence[1]), G);
    for (let i = 0; i < W / 26; i++) {
      const x = Math.floor(r() * W);
      if (Math.abs(x - X(L.cabin)) < 32) continue;
      this.drawBush(f, x, G(x), r);
    }
    const cab = this.drawCabin(f, X(L.cabin), G(X(L.cabin)), cabSc);
    this.props.cabin = cab;
    this.props.chimney = { x: cab.x + Math.round(cab.w * 0.72) + 1, y: cab.y - Math.round(12 * cabSc * 0.95) - 1 };
    this.props.lanterns = [];
    for (const lxF of [L.lantern1, L.lantern2]) {
      if (lxF < 0) continue;
      const x = X(lxF);
      this.drawPost(f, x, G(x));
      this.props.lanterns.push({ x: x + 3, y: G(x) - 17 });
    }
    this.props.flag = { x: X(L.flag), y: G(X(L.flag)) - 1 };
    f.fillStyle = css(p.woodDark);
    f.fillRect(this.props.flag.x, this.props.flag.y - 22, 1, 22);
    f.fillStyle = css(p.stoneLight);
    f.fillRect(this.props.flag.x, this.props.flag.y - 23, 1, 1);
    if (L.stones > 0) this.drawStones(f, X(L.stones), G(X(L.stones)));
    this.props.mushrooms = [];
    for (let i = 0; i < 4; i++) {
      const x = X(L.tree) + Math.round((i - 1.5) * 7 + r() * 3);
      const y = G(x) - 1;
      f.fillStyle = css(mix(hex('#e8dcc4'), p.dirtDark, this.nf * 0.5));
      f.fillRect(x, y - 1, 1, 2);
      f.fillStyle = css(mix(hex('#5fd6c8'), p.grassDark, 0.2 + this.nf * 0.2));
      f.fillRect(x - 1, y - 2, 3, 1);
      this.props.mushrooms.push({ x, y: y - 2 });
    }
    this.fgL = fg;

    // ===== Nuages =================================================================
    const cr = mulberry32(1234 + now().getHours());
    const count = Math.round((this.lowPower ? 3 : 5) + this.weather.cloud * 6);
    const old = this.clouds;
    this.clouds = Array.from({ length: count }, (_, i) => ({ c: this.makeCloud(22 + Math.floor(cr() * 40), cr), x: old[i]?.x ?? cr() * W, y: 6 + Math.floor(cr() * hY * 0.5), v: 0.6 + cr() * 1.6 }));

    this.vig = document.createElement('canvas');
    this.vig.width = this.LW;
    this.vig.height = LH;
    const vg = this.vig.getContext('2d')!;
    const vr = vg.createRadialGradient(this.LW / 2, LH * 0.45, this.LW * 0.3, this.LW / 2, LH * 0.45, this.LW * 0.85);
    vr.addColorStop(0, 'rgba(6,8,20,0)');
    vr.addColorStop(1, `rgba(6,8,20,${0.28 + this.nf * 0.3})`);
    vg.fillStyle = vr;
    vg.fillRect(0, 0, this.LW, LH);
    this.staticAt = performance.now();
    const phase = this.nf > 0.7 ? 'night' : this.nf > 0.25 ? 'twilight' : 'day';
    const key = `${phase}|${this.opts.layout}|${this.LW}x${this.LH}`;
    if (key !== this.phaseKey) this.spawn(phase);
    this.phaseKey = key;
    this.dirty = false;
  }

  // --- éléments du décor -----------------------------------------------------------
  private disc(c: Ctx, cx: number, cy: number, r: number) {
    for (let y = -r; y <= r; y++) {
      const w = Math.floor(Math.sqrt(r * r - y * y));
      c.fillRect(cx - w, cy + y, w * 2 + 1, 1);
    }
  }

  private drawMoon(s: Ctx, cx: number, cy: number, R: number) {
    const ph = moonPhase(now());
    const lum = 0.08 + 0.16 * (1 - Math.abs(ph - 0.5) * 2);
    const GR = R * 5;
    for (let y = -GR; y <= GR; y++)
      for (let x = -GR; x <= GR; x++) {
        const d = Math.hypot(x, y) / GR;
        if (d > 1) continue;
        const a = lum * 1.6 * Math.pow(1 - d, 2.2);
        if (a < 0.01) continue;
        s.fillStyle = `rgba(210,225,255,${Math.floor((a + dith(x, y) * 0.04) * 40) / 40})`;
        s.fillRect(cx + x, cy + y, 1, 1);
      }
    const tcut = Math.cos(2 * Math.PI * ph);
    const waxing = ph < 0.5;
    for (let y = -R; y <= R; y++) {
      const half = Math.sqrt(R * R - y * y);
      for (let x = -Math.floor(half); x <= Math.floor(half); x++) {
        const xr = half ? x / half : 0;
        const lit = waxing ? xr > tcut : xr < -tcut;
        const crater = (x === -2 && y === -1) || (x === 2 && y === 2) || (x === 1 && y === -3) || (x === -1 && y === 3);
        s.fillStyle = lit ? (crater ? '#c9c6b8' : x + y < -R * 0.6 ? '#fffbea' : '#eee8d6') : 'rgba(40,52,84,0.9)';
        s.fillRect(cx + x, cy + y, 1, 1);
      }
    }
  }

  private makeCloud(w: number, r: Rng): HTMLCanvasElement {
    const h = Math.ceil(w * 0.45);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const x = c.getContext('2d')!;
    const blobs: [number, number, number][] = [];
    const n = 4 + Math.floor(r() * 4);
    for (let i = 0; i < n; i++) {
      const bx = w * (0.15 + 0.7 * (i / (n - 1)));
      const br = h * (0.25 + r() * 0.25) * (1 - Math.abs(i / (n - 1) - 0.5) * 0.7);
      blobs.push([bx, h * 0.65 - br * 0.3, br]);
    }
    const p = this.pal;
    for (let y = 0; y < h; y++)
      for (let xx = 0; xx < w; xx++) {
        let inside = false;
        let top = 1;
        for (const [bx, by, br] of blobs) {
          if (Math.hypot(xx + 0.5 - bx, (y + 0.5 - by) * 1.15) <= br) {
            inside = true;
            top = Math.min(top, (y - (by - br)) / (2 * br));
          }
        }
        if (!inside || y > h * 0.78) continue;
        const shade = y / h + dith(xx, y) * 0.2;
        x.fillStyle = css(shade > 0.62 ? p.cloudShadow : top < 0.22 ? mix(p.cloud, hex('#ffffff'), 0.25) : p.cloud);
        x.fillRect(xx, y, 1, 1);
      }
    return c;
  }

  private drawTree(f: Ctx, x: number, gy: number, sc: number, r: Rng) {
    const p = this.pal;
    const h = Math.round(64 * sc);
    const tw = Math.round(5 * sc);
    for (let y = Math.round(gy - h * 0.55); y < gy + 1; y++) {
      const t = (y - (gy - h * 0.55)) / (h * 0.55);
      const w = Math.round(tw + (t > 0.8 ? (t - 0.8) * 22 * sc : 0));
      for (let i = -Math.floor(w / 2); i <= Math.floor(w / 2); i++) {
        const side = i / Math.max(1, w / 2);
        let c = side < -0.3 ? p.wood : side > 0.4 ? p.woodDark : mix(p.wood, p.woodDark, 0.4);
        if ((y + i * 3) % 7 === 0) c = p.woodDark;
        f.fillStyle = css(c);
        f.fillRect(x + i, y, 1, 1);
      }
    }
    f.fillStyle = css(p.woodDark);
    for (const [dx, dy, len] of [
      [-1, -0.5, 9],
      [1, -0.42, 11],
      [-1, -0.36, 6],
    ] as const) {
      for (let j = 0; j < len * sc; j++) f.fillRect(x + dx * (2 + j), Math.round(gy + dy * h - j * 0.55), 1, 1);
    }
    const blobs: [number, number, number][] = [];
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * Math.PI * 2;
      const rad = (13 + r() * 6) * sc;
      blobs.push([x + Math.cos(a) * rad * 1.1, gy - h * 0.72 + Math.sin(a) * rad * 0.65, (7 + r() * 5) * sc]);
    }
    blobs.push([x, gy - h * 0.75, 14 * sc], [x - 6 * sc, gy - h * 0.62, 10 * sc], [x + 8 * sc, gy - h * 0.64, 10 * sc]);
    for (let y = Math.floor(gy - h - 6); y < Math.ceil(gy - h * 0.38); y++)
      for (let xx = Math.floor(x - 36 * sc); xx < Math.ceil(x + 36 * sc); xx++) {
        let best = -1;
        let nx = 0;
        let ny = 0;
        for (const [bx, by, br] of blobs) {
          const dx = (xx - bx) / br;
          const dy = (y - by) / br;
          const d = dx * dx + dy * dy;
          if (d <= 1 && 1 - d > best) {
            best = 1 - d;
            nx = dx;
            ny = dy;
          }
        }
        if (best < 0) continue;
        const light = -nx * 0.5 * this.ls - ny * 0.7 + 0.3 + dith(xx, y) * 0.35;
        f.fillStyle = css(light > 0.75 ? p.leafLight : light > 0.2 ? p.leaf : p.leafDark);
        f.fillRect(xx, y, 1, 1);
      }
    f.fillStyle = css(p.leafLight);
    for (let i = 0; i < 12; i++) f.fillRect(Math.round(x - 30 * sc + r() * 60 * sc), Math.round(gy - h - 2 + r() * h * 0.5), 1, 1);
  }

  private drawCabin(f: Ctx, x: number, gy: number, sc: number) {
    const p = this.pal;
    const w = Math.round(34 * sc);
    const h = Math.round(20 * sc);
    const x0 = x - Math.round(w / 2);
    const y0 = gy - h;
    for (let i = 0; i < w; i++)
      for (let j = 0; j < 3; j++) {
        f.fillStyle = css((i + j * 2) % 5 === 0 ? p.stoneDark : (i + j) % 3 ? p.stone : p.stoneLight);
        f.fillRect(x0 + i, gy - 3 + j, 1, 1);
      }
    for (let i = 0; i < w; i++)
      for (let j = 0; j < h - 3; j++) {
        let c = Math.floor(i / 3) % 2 ? p.wood : mix(p.wood, p.woodDark, 0.3);
        if (i % 3 === 0) c = p.woodDark;
        const side = this.ls > 0 ? i / w : 1 - i / w;
        c = mix(c, p.woodDark, side * 0.35);
        if (side < 0.08) c = mix(c, this.tint, 0.15);
        if (j < 2) c = mix(c, hex('#05070c'), 0.35); // ombre du débord de toit
        f.fillStyle = css(c);
        f.fillRect(x0 + i, y0 + j, 1, 1);
      }
    const rh = Math.round(12 * sc);
    for (let j = 0; j < rh; j++) {
      const half = Math.round(((j + 1) / rh) * (w / 2 + 3));
      for (let i = -half; i <= half; i++) {
        const shingle = (j % 2 === 0 ? i : i + 1) % 3 === 0;
        f.fillStyle = css(j === rh - 1 ? p.woodDark : shingle ? mix(p.roof, p.woodDark, 0.5) : i * this.ls < 0 ? mix(p.roof, this.tint, 0.18) : mix(p.roof, p.woodDark, 0.18));
        f.fillRect(x + i, y0 - rh + j + 1, 1, 1);
      }
    }
    f.fillStyle = css(p.stoneDark);
    f.fillRect(x0 + Math.round(w * 0.72), y0 - Math.round(rh * 0.95), 4, Math.round(rh * 0.6));
    f.fillStyle = css(p.stone);
    f.fillRect(x0 + Math.round(w * 0.72) - 1, y0 - Math.round(rh * 0.95), 6, 1);
    const dx = x0 + Math.round(w * 0.18);
    const dh = Math.round(11 * sc);
    for (let j = 0; j < dh; j++)
      for (let i = 0; i < 6; i++) {
        f.fillStyle = css(i === 0 || i === 5 || j === 0 ? p.woodDark : i % 2 ? mix(p.woodDark, p.wood, 0.5) : p.woodDark);
        f.fillRect(dx + i, gy - 3 - dh + j, 1, 1);
      }
    f.fillStyle = css(p.stoneLight);
    f.fillRect(dx + 4, gy - 3 - Math.round(5 * sc), 1, 1);
    const wx = x0 + Math.round(w * 0.55);
    const wy = y0 + 3;
    const ww = 9;
    const wh = 7;
    const lit = this.nf > 0.35;
    for (let j = 0; j < wh; j++)
      for (let i = 0; i < ww; i++) {
        const frame = i === 0 || j === 0 || i === ww - 1 || j === wh - 1 || i === 4 || j === 3;
        f.fillStyle = frame ? css(p.woodDark) : lit ? (j > 3 ? '#7fd8f0' : '#aeeaff') : css(mix(p.skyMid, p.sea, 0.4));
        f.fillRect(wx + i, wy + j, 1, 1);
      }
    if (lit) {
      // Mochi, assis devant l'écran : une petite silhouette menthe
      f.fillStyle = '#5fcfb0';
      f.fillRect(wx + 5, wy + 5, 3, 1);
      f.fillRect(wx + 6, wy + 4, 1, 1);
      f.fillStyle = '#ffffff';
      f.fillRect(wx + 6, wy + 5, 1, 1);
    }
    f.fillStyle = css(p.woodDark);
    f.fillRect(wx - 1, wy + wh, ww + 2, 2);
    f.fillStyle = css(p.leaf);
    for (let i = 0; i < ww; i += 2) f.fillRect(wx + i, wy + wh - 1, 1, 1);
    f.fillStyle = css(mix(hex('#e8a0c8'), hex('#0a1020'), p.darken));
    f.fillRect(wx + 1, wy + wh - 2, 1, 1);
    f.fillRect(wx + 6, wy + wh - 2, 1, 1);
    return { x: x0, y: y0, w, h };
  }

  /** Couleur d'un pixel de roche : blocs, fissures, facettes éclairées, arêtes, mousse. */
  private rockCol(x: number, y: number, nx: number, ny: number, lx: number, ly: number, tint: RGB): RGB {
    const p = this.pal;
    const CW = 11;
    const CH = 6;
    const w = worley(x, y, CW, CH);
    const edge = w.d2 - w.d1;
    const macro = fbm(mossNoise, x * 0.035, y * 0.06, 3) - 0.5;
    if (edge < 0.045 && macro < 0.25) return mix(p.stoneDark, hex('#05070c'), 0.35);
    const upEdge = worley(x, y - 1, CW, CH).id !== w.id;
    const fx = nx + (h2(w.id, 0, 7) - 0.5) * 0.8 + macro * 1.4;
    const fy = ny - 0.1 - h2(w.id, 0, 9) * 0.4;
    let d = (fx * lx + fy * ly) / Math.hypot(fx, fy) + (dith(x, y) - 0.5) * 0.22 + macro * 0.6;
    if (upEdge && d > 0.1 && h2(w.id, 2, 3) > 0.35) d += 0.35;
    if (edge < 0.1) d -= 0.3;
    let c = d > 0.85 ? mix(p.stoneLight, tint, 0.3) : d > 0.42 ? p.stoneLight : d > -0.02 ? p.stone : d > -0.42 ? p.stoneDark : mix(p.stoneDark, hex('#05070c'), 0.25);
    c = mix(c, p.dirt, (h2(w.id, 1, 11) - 0.5) * 0.2 + 0.1);
    if (upEdge && fbm(mossNoise, x * 0.08, y * 0.12, 2) > 0.58) c = mix(c, p.grass, 0.55);
    return c;
  }

  private islandTree(k: Ctx, x: number, y: number, h: number, round: boolean) {
    const p = this.pal;
    const ls = this.ls;
    const lit = mix(mix(p.tree, p.hillLight, 0.45), this.tint, 0.12);
    const mid = p.tree;
    const dark = p.treeDark;
    const haze = (c: RGB) => css(mix(c, p.skyBot, 0.12));
    if (round) {
      const rr2 = Math.max(2, Math.round(h * 0.45));
      for (let dy = -rr2; dy <= rr2; dy++)
        for (let dx = -rr2; dx <= rr2; dx++) {
          if (dx * dx + dy * dy > rr2 * rr2 + 1) continue;
          const l = -dx * ls * 0.6 - dy * 0.8 + (dith(x + dx, y + dy) - 0.5) * 1.2;
          k.fillStyle = haze(l > 1 ? lit : l > -0.6 ? mid : dark);
          k.fillRect(x + dx, y - rr2 + dy, 1, 1);
        }
      k.fillStyle = haze(p.woodDark);
      k.fillRect(x, y, 1, 2);
      return;
    }
    for (let j = 0; j < h; j++) {
      const wdt = Math.floor(((j + 1) / h) * 2.4 + (j % 2) * 0.4);
      for (let dx = -wdt; dx <= wdt; dx++) {
        const side = dx * ls;
        k.fillStyle = haze(j === h - 1 && side > 0 ? dark : side < 0 ? lit : side > 0 ? dark : mid);
        k.fillRect(x + dx, y - h + 1 + j, 1, 1);
      }
    }
    k.fillStyle = haze(dark);
    k.fillRect(x, y + 1, 1, 1);
  }

  /** Ombre portée au sol, plus longue quand le soleil est bas. */
  private castShadow(f: Ctx, x: number, w: number, h: number, G: (x: number) => number) {
    const strength = this.sunPos.vis ? clamp(this.alt / 5) * (1 - this.weather.cloud * 0.75) : 0;
    // ombre de contact, toujours présente
    f.fillStyle = 'rgba(5,8,16,0.28)';
    for (let i = -1; i <= w; i++) f.fillRect(x + i, G(x + i), 1, 1);
    if (strength < 0.05) return;
    const len = Math.min(110, (h / Math.tan((Math.max(this.alt, 4) * Math.PI) / 180)) * 0.45);
    const dir = this.ls;
    const start = dir > 0 ? x + w : x;
    for (let d = -Math.round(w * 0.3); d < len; d++) {
      const fade = 1 - Math.max(0, d) / len;
      const xx = start + d * dir;
      const gy = G(xx);
      const rows = fade > 0.5 ? 4 : fade > 0.2 ? 3 : 2;
      for (let j = 0; j < rows; j++) {
        if (dith(xx, j) > fade * 1.4) continue;
        f.fillStyle = `rgba(8,12,30,${0.45 * strength})`;
        f.fillRect(xx, gy - 1 + j, 1, 1);
      }
    }
  }

  private drawBoulder(f: Ctx, cx: number, baseY: number, rw: number, rh: number) {
    const tint = this.tint;
    for (let dy = -rh; dy <= 0; dy++)
      for (let dx = -rw; dx <= rw; dx++) {
        const q = (dx / rw) ** 2 + (dy / rh) ** 2;
        if (q > 1 + (h2(cx + dx, dy, 4) - 0.5) * 0.25) continue;
        const nx = dx / rw;
        const ny = dy / rh;
        let c = this.rockCol(cx + dx + 300, baseY + dy + 300, nx, ny * 1.2 - 0.2, -this.ls * 0.62, -0.78, tint);
        if (dy > -2) c = mix(c, this.pal.seaDeep, 0.45);
        f.fillStyle = css(c);
        f.fillRect(cx + dx, baseY + dy, 1, 1);
      }
  }

  private drawPost(f: Ctx, x: number, gy: number) {
    const p = this.pal;
    f.fillStyle = css(p.woodDark);
    f.fillRect(x, gy - 18, 2, 18);
    f.fillRect(x, gy - 18, 5, 1);
    f.fillStyle = css(p.wood);
    f.fillRect(x, gy - 18, 1, 17);
    f.fillStyle = css(p.stoneDark);
    f.fillRect(x + 2, gy - 17, 3, 1);
    f.fillRect(x + 2, gy - 12, 3, 1);
    f.fillRect(x + 2, gy - 16, 1, 4);
    f.fillRect(x + 4, gy - 16, 1, 4);
  }

  private drawSign(f: Ctx, x: number, gy: number) {
    const p = this.pal;
    f.fillStyle = css(p.woodDark);
    f.fillRect(x, gy - 13, 1, 13);
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 12; i++) {
        if (i === 11 && (j === 0 || j === 3)) continue;
        f.fillStyle = css(j === 0 || j === 3 ? p.woodDark : p.wood);
        f.fillRect(x - 2 + i, gy - 12 + j, 1, 1);
      }
    f.fillStyle = css(mix(p.woodDark, p.dirtDark, 0.5));
    for (let i = 0; i < 7; i += 2) f.fillRect(x + i, gy - 10, 1, 1);
  }

  private drawFence(f: Ctx, x0: number, x1: number, G: (x: number) => number) {
    const p = this.pal;
    for (let x = x0; x <= x1; x++) {
      const gy = G(x);
      if ((x - x0) % 6 === 0) {
        f.fillStyle = css(p.woodDark);
        f.fillRect(x, gy - 8, 2, 8);
        f.fillStyle = css(p.wood);
        f.fillRect(x, gy - 9, 1, 1);
      }
      f.fillStyle = css(p.wood);
      f.fillRect(x, gy - 6, 1, 1);
      f.fillRect(x, gy - 3, 1, 1);
    }
  }

  private drawStones(f: Ctx, x: number, gy: number) {
    const p = this.pal;
    for (const [dx, w, h] of [
      [-6, 5, 13],
      [1, 6, 17],
      [9, 4, 9],
    ] as const) {
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
          if (j === 0 && (i === 0 || i === w - 1)) continue;
          const litEdge = this.ls > 0 ? i === 0 : i === w - 1;
          const darkEdge = this.ls > 0 ? i === w - 1 : i === 0;
          f.fillStyle = css(j < 2 && (i + j) % 2 === 0 ? p.grass : darkEdge ? p.stoneDark : litEdge ? mix(p.stoneLight, this.tint, 0.2) : p.stone);
          f.fillRect(x + dx + i, gy - h + j, 1, 1);
        }
      f.fillStyle = css(p.leafDark);
      f.fillRect(x + dx + 1, gy - Math.round(h * 0.5), 1, 2);
    }
  }

  private drawBush(f: Ctx, x: number, gy: number, r: Rng) {
    const p = this.pal;
    const w = 5 + Math.floor(r() * 6);
    const h = 3 + Math.floor(r() * 3);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const dx = (i - w / 2) / (w / 2);
        const dy = (j - h) / h;
        if (dx * dx + dy * dy > 1) continue;
        const l = -dx * 0.5 * this.ls - dy * 0.6 + dith(x + i, j) * 0.3;
        f.fillStyle = css(l > 0.7 ? p.leafLight : l > 0.3 ? p.leaf : p.leafDark);
        f.fillRect(x + i - Math.floor(w / 2), gy - h + j, 1, 1);
      }
  }

  // --- créatures ------------------------------------------------------------------------
  private spawn(phase: 'night' | 'twilight' | 'day') {
    this.phaseName = phase;
    const r = this.rng;
    const pool = CREATURES.filter((c) => activeNow(c, phase) && c.id !== RARE_NIGHT_ID);
    const phone = this.opts.layout === 'phone';
    const want = { land: phone ? 3 : this.lowPower ? 4 : 5, air: phone ? 2 : 3, sea: 2 };
    const chosen: Creature[] = [];
    for (const zone of ['land', 'air', 'sea'] as const) {
      const zp = pool.filter((c) => c.zone === zone);
      for (let k = 0; k < want[zone] && zp.length; k++) {
        const c = weightedPick(zp, r);
        chosen.push(c);
        zp.splice(zp.indexOf(c), 1);
      }
    }
    this.inst = chosen.map((c) => this.makeInst(c));
  }

  private makeInst(c: Creature): Inst {
    const r = this.rng;
    const W = this.LW + 2 * M;
    const k: Inst = { c, x: 0, y: 0, baseY: 0, vx: 0, dir: r() < 0.5 ? 1 : -1, t: r() * 5, frame: 0, state: 'move', timer: r() * 4, minX: 0, maxX: W - 32, alpha: 0, visible: true };
    if (c.zone === 'land') {
      k.minX = 0;
      k.maxX = this.LW - 32;
      k.x = r() * k.maxX;
      k.vx = (c.kind === 'crawler' ? 3 : 7) + r() * 6;
      k.y = this.gY - 30;
    } else if (c.zone === 'air') {
      k.x = r() * W;
      k.baseY = Math.round(this.hY * (c.kind === 'floater' ? 0.45 : 0.18) + r() * this.hY * 0.35);
      k.vx = c.kind === 'floater' ? 3 + r() * 3 : 9 + r() * 10;
      k.minX = -40;
      k.maxX = W + 8;
    } else {
      k.baseY = Math.round(this.bY + (this.gY - this.bY) * (0.4 + r() * 0.5));
      k.state = c.kind === 'floater' ? 'move' : 'under';
      k.visible = c.kind === 'floater';
      k.vx = c.kind === 'floater' ? 2 : 0;
      k.x = r() * (this.LW - 40);
      k.timer = 2 + r() * 6;
    }
    return k;
  }

  private rotate() {
    this.rotateTimer = 22 + this.rng() * 18;
    const cands = this.inst.filter((k) => k.c.zone !== 'sea' || k.state === 'under');
    if (!cands.length) return;
    const old = cands[Math.floor(this.rng() * cands.length)];
    const shown = new Set(this.inst.map((k) => k.c.id));
    const pool = CREATURES.filter((c) => c.zone === old.c.zone && activeNow(c, this.phaseName) && !shown.has(c.id) && c.id !== RARE_NIGHT_ID);
    if (!pool.length) return;
    const fresh = this.makeInst(weightedPick(pool, this.rng));
    if (fresh.c.zone === 'air') fresh.x = fresh.dir > 0 ? -36 : this.LW + 2 * M + 4;
    this.inst[this.inst.indexOf(old)] = fresh;
  }

  private updateInst(k: Inst, dt: number) {
    const r = this.rng;
    k.t += dt;
    if (k.alpha < 1) k.alpha = Math.min(1, k.alpha + dt * 0.8);
    if (k.c.zone === 'land') {
      k.timer -= dt;
      if (k.timer <= 0) {
        k.state = k.state === 'move' ? 'pause' : 'move';
        k.timer = k.state === 'move' ? 2 + r() * 5 : 1 + r() * 3;
        if (k.state === 'move' && r() < 0.35) k.dir = (k.dir * -1) as 1 | -1;
      }
      if (k.state === 'move') {
        k.x += k.vx * k.dir * dt;
        if (k.x < k.minX) k.dir = 1;
        if (k.x > k.maxX) k.dir = -1;
        k.frame = Math.floor(k.t * (k.c.kind === 'crawler' ? 3 : 5)) % 2;
      } else k.frame = 0;
      k.y = this.gY - 30 + (k.c.kind === 'floater' ? -4 + Math.round(Math.sin(k.t * 2)) : 0);
    } else if (k.c.zone === 'air') {
      k.x += k.vx * k.dir * dt;
      if (k.dir > 0 && k.x > k.maxX) k.x = k.minX;
      if (k.dir < 0 && k.x < k.minX) k.x = k.maxX;
      k.y = Math.round(k.baseY + Math.sin(k.t * (k.c.kind === 'floater' ? 0.8 : 1.4)) * (k.c.kind === 'floater' ? 3 : 6));
      k.frame = Math.floor(k.t * (k.c.kind === 'floater' ? 2 : 6)) % 2;
    } else if (k.c.kind === 'floater') {
      k.x += k.vx * k.dir * dt;
      if (k.x < 0 || k.x > this.LW - 32) k.dir = (k.dir * -1) as 1 | -1;
      k.y = Math.round(k.baseY - 18 + Math.sin(k.t * 1.3) * 1.5);
      k.frame = Math.floor(k.t * 2) % 2;
    } else if (k.state === 'under') {
      k.visible = false;
      k.timer -= dt;
      if (k.timer <= 0) {
        const span = 26 + r() * 40;
        const dir = r() < 0.5 ? 1 : -1;
        k.dir = dir as 1 | -1;
        const x0 = 10 + r() * (this.LW - 20 - span);
        k.jump = { x0: dir > 0 ? x0 : x0 + span, span, h: 10 + r() * 10, t: 0, dur: 1.1 + r() * 0.4 };
        k.state = 'jump';
        this.splash(k.jump.x0, k.baseY);
      }
    } else if (k.jump) {
      const j = k.jump;
      j.t += dt;
      const u = Math.min(1, j.t / j.dur);
      k.x = Math.round(j.x0 + j.span * u * k.dir - 16);
      k.y = Math.round(k.baseY - Math.sin(Math.PI * u) * j.h - 20);
      k.frame = u < 0.5 ? 0 : 1;
      k.visible = true;
      if (u >= 1) {
        this.splash(k.x + 16, k.baseY);
        k.state = 'under';
        k.timer = 5 + r() * 10;
        k.jump = undefined;
      }
    }
  }

  private drawInst(k: Inst, offset: number) {
    if (!k.visible) return;
    const b = this.b;
    const darken = k.c.activity === 'nocturne' ? Math.min(0.15, this.pal.darken) : this.pal.darken * 0.9;
    const sp = spriteCanvas(k.c, k.frame, Math.round(darken * 20) / 20);
    const x = Math.round(k.x + offset);
    if (k.c.zone === 'land') {
      b.fillStyle = 'rgba(0,0,0,0.25)';
      b.fillRect(x + 9, this.gY, 14, 1);
    }
    b.save();
    b.globalAlpha = k.alpha;
    if (k.dir < 0) {
      b.translate(x + 32, k.y);
      b.scale(-1, 1);
      b.drawImage(sp, 0, 0);
    } else b.drawImage(sp, x, k.y);
    b.restore();
    const glow = creatureSprite(k.c).glow;
    if (glow && this.nf > 0.3) {
      b.save();
      b.globalCompositeOperation = 'lighter';
      const g = b.createRadialGradient(x + 16, k.y + 14, 0, x + 16, k.y + 14, 14);
      g.addColorStop(0, `${glow}44`);
      g.addColorStop(1, `${glow}00`);
      b.fillStyle = g;
      b.fillRect(x, k.y, 32, 30);
      b.restore();
    }
  }

  private splash(x: number, y: number) {
    for (let i = 0; i < 8; i++) this.parts.push({ x, y, vx: (this.rng() - 0.5) * 22, vy: -12 - this.rng() * 18, life: 0, max: 0.7, kind: 'splash' });
  }
  private spark(x: number, y: number, land: boolean) {
    for (let i = 0; i < 12; i++) this.parts.push({ x: x + (land ? 0 : 0), y, vx: (this.rng() - 0.5) * 34, vy: (this.rng() - 0.8) * 28, life: 0, max: 0.9, kind: 'spark' });
  }

  // --- image ---------------------------------------------------------------------------------
  private frame(ts: number, force = false) {
    let dt = Math.min(0.1, (ts - this.last) / 1000);
    if (force) dt = 0;
    this.last = ts;
    if (this.opts.reducedMotion) dt *= 0.3;
    this.t += dt;
    if (this.dirty || ts - this.staticAt > 30_000) this.build();
    const { b, LW, LH, hY, t } = this;
    if (this.opts.layout === 'phone') this.target = { x: Math.sin(t * 0.1) * 0.5, y: 0 };
    const e = Math.min(1, dt * 2);
    this.par.x += (this.target.x - this.par.x) * e;
    const px = this.opts.reducedMotion ? 0 : this.par.x;
    this.off = { sky: Math.round(-M - px * 2), isl: Math.round(-M - px * 4), fg: Math.round(-M - px * 8) };

    b.drawImage(this.skyL, this.off.sky, 0);
    const starA = clamp((this.nf - 0.35) * 1.8) * (1 - this.weather.cloud * 0.8);
    if (starA > 0.02) {
      for (const s of this.stars) {
        const a = starA * s.b * (0.5 + 0.5 * Math.sin(t * 1.5 + s.tw));
        if (a < 0.08) continue;
        const sx = s.x + this.off.sky;
        b.fillStyle = `rgba(255,250,232,${a})`;
        b.fillRect(sx, s.y, 1, 1);
        if (s.big && a > 0.5) {
          b.fillStyle = `rgba(255,250,232,${a * 0.45})`;
          b.fillRect(sx - 1, s.y, 3, 1);
          b.fillRect(sx, s.y - 1, 1, 3);
        }
      }
      const cyc = t % 17;
      if (cyc < 0.7 && !this.opts.reducedMotion) {
        const sx = ((Math.floor(t / 17) * 137) % LW) + cyc * 60;
        const sy = 10 + ((Math.floor(t / 17) * 53) % (hY * 0.35)) + cyc * 22;
        for (let i = 0; i < 8; i++) {
          b.fillStyle = `rgba(255,255,240,${starA * (1 - i / 8) * (1 - cyc / 0.7)})`;
          b.fillRect(Math.round(sx - i * 2), Math.round(sy - i * 0.7), 1, 1);
        }
      }
    }
    if (this.opts.aurora) this.drawAurora();
    if (this.sunPos.vis && this.weather.cloud < 0.75) this.drawRays();
    const wind = (0.5 + Math.abs(this.weather.wind)) * (this.weather.wind >= 0 ? 1 : -1);
    const W = LW + 2 * M;
    b.globalAlpha = 0.88;
    for (const c of this.clouds) {
      c.x += c.v * wind * dt;
      if (c.x > W + 4) c.x = -c.c.width - 4;
      if (c.x < -c.c.width - 4) c.x = W + 4;
      b.drawImage(c.c, Math.round(c.x + this.off.sky - px * 2), c.y);
    }
    b.globalAlpha = 1;
    if (this.opts.veilleur > 0) this.drawVeilleur();
    this.drawIsland();
    this.drawSeaShimmer();
    if (this.nf > 0.45) this.drawBeam();
    for (const k of this.inst) this.updateInst(k, dt);
    for (const k of this.inst) if (k.c.zone === 'sea') this.drawInst(k, this.off.isl + M);
    for (const k of this.inst) if (k.c.zone === 'air') this.drawInst(k, this.off.isl + M);
    this.updateRare(dt);
    b.drawImage(this.fgL, this.off.fg, 0);
    this.drawShoreWaves();
    this.drawFlag();
    for (const k of this.inst) if (k.c.zone === 'land') this.drawInst(k, this.off.fg + M);
    this.rotateTimer -= dt;
    if (this.rotateTimer <= 0) this.rotate();
    this.updateParticles(dt);
    if (this.weather.rain > 0) this.drawRain(dt);
    if (this.weather.fog > 0.05) this.drawFog();
    this.drawLights();
    this.drawReflection();
    this.drawWaterLights();
    this.drawGrade();
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.buf, 0, 0, LW, LH, 0, 0, LW * this.S * this.dpr, LH * this.S * this.dpr);
  }

  private drawIsland() {
    const b = this.b;
    const it = this.itC.getContext('2d')!;
    it.clearRect(0, 0, this.itC.width, this.itC.height);
    it.drawImage(this.islL, 0, 0);
    // ombres des nuages qui glissent sur l'île et la mer
    if (this.sunPos.vis && this.weather.cloud < 0.85) {
      it.save();
      it.globalCompositeOperation = 'source-atop';
      it.fillStyle = `rgba(10,18,40,${0.16 * clamp(this.alt / 6)})`;
      for (const c of this.clouds) {
        const cw = c.c.width * 1.3;
        const cx = c.x + cw * 0.4 * this.ls * -0.5;
        const cy = this.bY - 20 + (c.y / this.hY) * 26;
        for (let y = -5; y <= 5; y++) {
          const ww = Math.round(cw * 0.5 * Math.sqrt(1 - (y / 6) ** 2));
          it.fillRect(Math.round(cx + cw / 2 - ww), Math.round(cy + y), ww * 2, 1);
        }
      }
      it.restore();
    }
    b.drawImage(this.itC, this.off.isl, 0);
    // reflet de l'île (et du ciel) dans la mer, ondulé
    const { bY, gY, t } = this;
    const len = gY - bY - 1;
    for (let d = 0; d < len; d++) {
      const dst = bY + 1 + d;
      const wob = Math.round(Math.sin(dst * 0.9 + t * 1.8) * (0.4 + d * 0.05));
      b.globalAlpha = 0.55 * (1 - d / len) + 0.1;
      b.drawImage(this.buf, 0, bY - Math.round(d * 1.15), this.LW, 1, wob, dst, this.LW, 1);
    }
    b.globalAlpha = 1;
    // écume au pied de l'île
    const x0 = this.shore.x0 + this.off.isl;
    const x1 = this.shore.x1 + this.off.isl;
    b.fillStyle = css(mix(this.pal.seaLight, this.pal.cloud, 0.4), 0.75);
    for (let x = Math.max(0, x0); x < Math.min(this.LW, x1); x++) {
      if (Math.sin(x * 0.7 + t * 1.6) + Math.sin(x * 0.23 - t * 0.9) > 0.5) b.fillRect(x, bY + 1, 1, 1);
      if (Math.sin(x * 0.31 - t * 1.2) > 0.85) b.fillRect(x, bY + 3, 2, 1);
    }
  }

  /** Vagues qui montent et redescendent sur le sable de la rive. */
  private drawShoreWaves() {
    const b = this.b;
    const { wY, t, pal: p } = this;
    const water = css(mix(p.sea, p.seaLight, 0.25), 0.6);
    const foam = css(mix(p.seaLight, p.cloud, 0.5), 0.85);
    for (let x = 0; x < this.LW; x++) {
      const wave = 1.6 + 1.6 * Math.sin(t * 0.8 + x * 0.03) + Math.sin(t * 1.5 - x * 0.11) * 0.8;
      const hgt = Math.max(0, Math.round(wave));
      if (!hgt) continue;
      b.fillStyle = water;
      b.fillRect(x, wY - hgt, 1, hgt);
      if (Math.sin(x * 0.9 + t * 2) > -0.3) {
        b.fillStyle = foam;
        b.fillRect(x, wY - hgt - 1, 1, 1);
      }
    }
  }

  /** Colonnes de lumière des lanternes et de la fenêtre dans l'eau, scintillement du soleil. */
  private drawWaterLights() {
    const b = this.b;
    const { wY, LH, t } = this;
    b.save();
    b.globalCompositeOperation = 'lighter';
    if (this.nf > 0.35) {
      const s = clamp((this.nf - 0.35) * 2);
      const srcs = this.props.lanterns.map((l) => ({ x: l.x + this.off.fg, rgb: '255,180,90', a: 0.5 }));
      srcs.push({ x: this.props.cabin.x + this.off.fg + Math.round(this.props.cabin.w * 0.55) + 4, rgb: '140,215,255', a: 0.35 });
      for (const l of srcs)
        for (let y = wY + 1; y < LH; y += 2) {
          const u = (y - wY) / (LH - wY);
          if (Math.sin(y * 1.7 + t * 3 + l.x) < -0.2) continue;
          const wdt = 1 + Math.round(u * 4 * (0.5 + 0.5 * Math.sin(y * 0.6 - t * 2)));
          b.fillStyle = `rgba(${l.rgb},${l.a * s * (1 - u)})`;
          b.fillRect(Math.round(l.x - wdt / 2 + Math.sin(y * 0.8 + t * 2.5)), y, wdt, 1);
        }
    }
    const src = this.sunPos.vis ? this.sunPos : this.moonPos.vis ? this.moonPos : null;
    if (src) {
      const r = mulberry32(Math.floor(t * 6));
      const sx = src.x + this.off.sky;
      b.fillStyle = this.sunPos.vis ? css(this.tint, 0.7) : 'rgba(200,215,255,0.45)';
      for (let i = 0; i < 40; i++) {
        const y = wY + 1 + Math.floor(r() * (LH - wY));
        const spread = 6 + (y - wY) * 0.9;
        b.fillRect(Math.round(sx + (r() - 0.5) * spread * 2), y, 1 + Math.floor(r() * 3), 1);
      }
    }
    b.restore();
  }

  /** Étalonnage final : chaleur de l'heure dorée, vignettage. */
  private drawGrade() {
    const b = this.b;
    const g = clamp(1 - Math.abs(this.alt - 4) / 11) * (this.opts.forceNight ? 0 : 1) * (1 - this.weather.cloud * 0.6);
    if (g > 0.02) {
      b.save();
      b.globalCompositeOperation = 'soft-light';
      b.fillStyle = `rgba(255,150,70,${0.4 * g})`;
      b.fillRect(0, 0, this.LW, this.LH);
      b.restore();
    }
    b.drawImage(this.vig, 0, 0);
  }

  private drawAurora() {
    const b = this.b;
    const { LW, hY, t } = this;
    b.save();
    b.globalCompositeOperation = 'lighter';
    for (const [rgb, a, ph] of [
      ['90,255,190', 0.18, 0],
      ['160,120,255', 0.13, 2],
    ] as const) {
      for (let x = 0; x < LW; x++) {
        const y0 = Math.round(hY * (0.1 + 0.08 * Math.sin(x * 0.03 + t * 0.25 + ph)));
        const hgt = Math.round(hY * (0.22 + 0.1 * Math.sin(x * 0.05 + t * 0.3 + ph)));
        for (let y = 0; y < hgt; y++) {
          const al = a * (y / hgt) * (0.6 + 0.4 * Math.sin(x * 0.2 + t + ph));
          if (dith(x, y) > al * 4) continue;
          b.fillStyle = `rgba(${rgb},${al})`;
          b.fillRect(x, y0 + y, 1, 1);
        }
      }
    }
    b.restore();
  }

  private drawRays() {
    const b = this.b;
    const { x, y } = this.sunPos;
    const sx = x + this.off.sky;
    b.save();
    b.globalCompositeOperation = 'lighter';
    const len = this.LH * 1.1;
    for (let i = 0; i < 6; i++) {
      const a = Math.PI * 0.2 + (i / 6) * Math.PI * 0.6 + Math.sin(this.t * 0.05 + i * 1.7) * 0.05;
      const w = 0.04 + 0.015 * Math.sin(this.t * 0.3 + i);
      const al = 0.045 * (0.6 + 0.4 * Math.sin(this.t * 0.4 + i * 2.1)) * (1 - this.weather.cloud);
      const g = b.createRadialGradient(sx, y, 4, sx, y, len);
      g.addColorStop(0, `rgba(255,236,190,${al})`);
      g.addColorStop(1, 'rgba(255,236,190,0)');
      b.fillStyle = g;
      b.beginPath();
      b.moveTo(sx, y);
      b.lineTo(sx + Math.cos(a - w) * len, y + Math.sin(a - w) * len);
      b.lineTo(sx + Math.cos(a + w) * len, y + Math.sin(a + w) * len);
      b.fill();
    }
    b.restore();
  }

  private drawSeaShimmer() {
    const b = this.b;
    const { hY, gY, LW, t, pal: p } = this;
    const light = mix(p.seaLight, p.sea, 0.25);
    for (let row = this.bY + 3; row < gY; row += 3) {
      const u = (row - hY) / (gY - hY);
      const gap = Math.round(10 + u * 22);
      const len = Math.round(2 + u * 5);
      const off = Math.round((t * (4 + u * 10) * (row % 2 ? 1 : -1)) % gap);
      b.fillStyle = css(light, 0.25 + u * 0.35);
      for (let x = off - gap; x < LW; x += gap) b.fillRect(x + ((row * 7) % gap), row, len, 1);
    }
    const src = this.sunPos.vis ? this.sunPos : this.moonPos.vis ? this.moonPos : null;
    if (src) {
      const r = mulberry32(Math.floor(t * 5));
      const cx = src.x + this.off.isl;
      b.fillStyle = this.sunPos.vis ? 'rgba(255,236,190,0.8)' : 'rgba(225,232,255,0.55)';
      for (let i = 0; i < 26; i++) {
        const y = this.bY + 2 + Math.floor(r() * (gY - this.bY - 2));
        const spread = 4 + (y - hY) * 0.5;
        b.fillRect(Math.round(cx + (r() - 0.5) * spread * 2), y, 1 + Math.floor(r() * 3), 1);
      }
    }
  }

  private drawBeam() {
    const b = this.b;
    const { x, y } = this.props.lighthouse;
    const lx = x + this.off.isl;
    const a = Math.sin(this.t * 0.45);
    const ang = 0.12 + a * 0.22;
    const spread = 0.05 + 0.04 * Math.abs(Math.cos(this.t * 0.45));
    const len = this.LW * 0.6;
    b.save();
    b.globalCompositeOperation = 'lighter';
    const g = b.createRadialGradient(lx, y, 1, lx, y, len);
    g.addColorStop(0, `rgba(255,232,160,${0.12 + 0.2 * Math.abs(a)})`);
    g.addColorStop(1, 'rgba(255,232,160,0)');
    b.fillStyle = g;
    b.beginPath();
    b.moveTo(lx, y);
    b.lineTo(lx + Math.cos(ang - spread) * len, y + Math.sin(ang - spread) * len);
    b.lineTo(lx + Math.cos(ang + spread) * len, y + Math.sin(ang + spread) * len);
    b.fill();
    b.fillStyle = '#fff4c0';
    b.fillRect(lx, y, 1, 1);
    const h = b.createRadialGradient(lx, y, 0, lx, y, 6);
    h.addColorStop(0, 'rgba(255,230,150,0.6)');
    h.addColorStop(1, 'rgba(255,230,150,0)');
    b.fillStyle = h;
    b.fillRect(lx - 6, y - 6, 12, 12);
    b.restore();
  }

  private drawFlag() {
    const b = this.b;
    const fx = this.props.flag.x + this.off.fg + 1;
    const fy = this.props.flag.y - 22;
    const wind = 0.6 + Math.abs(this.weather.wind);
    for (let i = 0; i < 11; i++) {
      const dy = Math.round(Math.sin(this.t * 4 * wind - i * 0.7) * (i / 11) * 1.6);
      for (let j = 0; j < 7; j++) {
        const d = Math.hypot(i - 5, j - 3);
        const c = d < 2.2 ? (d < 1 ? '#ffcf5a' : '#f3ead6') : j === 0 ? '#2f8a86' : '#1f6a6a';
        b.fillStyle = css(mix(hex(c), hex('#0a1020'), this.pal.darken));
        b.fillRect(fx + i, fy + j + dy, 1, 1);
      }
    }
  }

  private updateParticles(dt: number) {
    const b = this.b;
    const r = this.rng;
    const { chimney, treeX } = this.props;
    if (r() < dt * 3) this.parts.push({ x: chimney.x + 1, y: chimney.y, vx: 1 + this.weather.wind * 4, vy: -5, life: 0, max: 4 + r() * 2, kind: 'smoke' });
    if (this.nf < 0.8 && r() < dt * 0.6) this.parts.push({ x: treeX - 20 + r() * 40, y: this.gY - 55, vx: 3, vy: 6, life: 0, max: 8, kind: 'leaf' });
    const night = this.nf > 0.6;
    const kind = night ? 'fly' : 'mote';
    const want = night ? 26 : this.nf < 0.3 ? 14 : 8;
    if (this.parts.filter((q) => q.kind === kind).length < want && r() < 0.3)
      this.parts.push({ x: M + r() * this.LW, y: this.gY - 4 - r() * (night ? 30 : 50), vx: (r() - 0.5) * 6, vy: (r() - 0.5) * 3, life: 0, max: 6 + r() * 6, kind });
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const q = this.parts[i];
      q.life += dt;
      if (q.life > q.max) {
        this.parts.splice(i, 1);
        continue;
      }
      const u = q.life / q.max;
      if (q.kind === 'splash' || q.kind === 'spark') q.vy += 40 * dt;
      if (q.kind === 'leaf') q.vx = 4 + Math.sin(q.life * 3) * 8;
      if (q.kind === 'fly' || q.kind === 'mote') {
        q.vx += Math.sin(q.life * 2 + q.y) * dt * 4;
        q.vy += Math.cos(q.life * 1.7 + q.x) * dt * 3;
      }
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      const off = q.kind === 'splash' ? this.off.isl : this.off.fg;
      const x = Math.round(q.x + off);
      const y = Math.round(q.y);
      if (q.kind === 'smoke') {
        const s = 1 + Math.floor(u * 3);
        b.fillStyle = css(mix(this.pal.cloud, this.pal.cloudShadow, 0.5), 0.45 * (1 - u));
        b.fillRect(x, y, s, s);
      } else if (q.kind === 'leaf') {
        b.fillStyle = css(Math.sin(q.life * 6) > 0 ? this.pal.leafLight : this.pal.leaf);
        b.fillRect(x, y, 1, 1);
        if (q.y > this.gY - 1) q.life = q.max;
      } else if (q.kind === 'fly') {
        const a = 0.5 + 0.5 * Math.sin(q.life * 3);
        b.fillStyle = `rgba(255,226,120,${a})`;
        b.fillRect(x, y, 1, 1);
        b.fillStyle = `rgba(255,210,90,${a * 0.25})`;
        b.fillRect(x - 1, y - 1, 3, 3);
      } else if (q.kind === 'mote') {
        b.fillStyle = `rgba(255,244,200,${0.35 * Math.sin(u * Math.PI)})`;
        b.fillRect(x, y, 1, 1);
      } else {
        b.fillStyle = q.kind === 'spark' ? `rgba(255,224,138,${1 - u})` : css(this.pal.seaLight, 1 - u);
        b.fillRect(x, y, 1, 1);
      }
    }
  }

  private drawRain(dt: number) {
    const b = this.b;
    const n = Math.round(this.weather.rain * (this.lowPower ? 60 : 110));
    while (this.drops.length < n) this.drops.push({ x: Math.random() * this.LW, y: Math.random() * this.LH, v: 120 + Math.random() * 60 });
    b.fillStyle = this.nf > 0.5 ? 'rgba(160,185,220,0.45)' : 'rgba(225,238,250,0.5)';
    const slant = this.weather.wind * 0.3;
    for (const d of this.drops) {
      d.y += d.v * dt;
      d.x += d.v * slant * dt;
      if (d.y > this.wY) {
        d.y = -4;
        d.x = Math.random() * this.LW;
      }
      if (d.x > this.LW) d.x -= this.LW;
      if (d.x < 0) d.x += this.LW;
      b.fillRect(Math.round(d.x), Math.round(d.y), 1, 3);
    }
  }

  private drawFog() {
    const b = this.b;
    const c = mix(this.pal.skyBot, hex('#dfe6ea'), 0.4 - this.nf * 0.3);
    for (let band = 0; band < 3; band++) {
      const y0 = this.hY - 8 + band * 14;
      for (let y = 0; y < 10; y++) {
        b.fillStyle = css(c, this.weather.fog * 0.35 * Math.sin((y / 10) * Math.PI));
        b.fillRect(0, y0 + y, this.LW, 1);
      }
    }
  }

  private drawLights() {
    if (this.nf <= 0.3) return;
    const b = this.b;
    const strength = clamp((this.nf - 0.3) * 1.6);
    b.save();
    b.globalCompositeOperation = 'lighter';
    const glow = (x: number, y: number, rad: number, rgb: string, a: number) => {
      const g = b.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, `rgba(${rgb},${a})`);
      g.addColorStop(1, `rgba(${rgb},0)`);
      b.fillStyle = g;
      b.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    };
    for (const l of this.props.lanterns) {
      const x = l.x + this.off.fg;
      const flick = 0.85 + 0.15 * Math.sin(this.t * 13 + l.x) * Math.sin(this.t * 7.3);
      b.fillStyle = Math.sin(this.t * 17 + l.x) > 0 ? '#ffd36a' : '#ff9a3a';
      b.fillRect(x, l.y + 2, 1, 2);
      glow(x, l.y + 3, 22, '255,170,80', 0.32 * strength * flick);
      glow(x, l.y + 3, 6, '255,220,150', 0.5 * strength * flick);
      b.save();
      b.translate(x, this.gY);
      b.scale(1, 0.22);
      glow(0, 0, 28, '255,170,80', 0.3 * strength * flick);
      b.restore();
    }
    const cab = this.props.cabin;
    glow(cab.x + this.off.fg + Math.round(cab.w * 0.55) + 4, cab.y + 6, 20, '120,210,255', 0.22 * strength);
    b.save();
    b.translate(cab.x + this.off.fg + Math.round(cab.w * 0.55) + 4, this.gY + 1);
    b.scale(1.4, 0.2);
    glow(0, 0, 22, '120,210,255', 0.25 * strength);
    b.restore();
    for (const m of this.props.mushrooms) glow(m.x + this.off.fg, m.y, 5, '95,214,200', 0.35 * strength);
    b.restore();
  }

  private drawReflection() {
    const b = this.b;
    const { wY, gY, LH, LW, t, pal: p } = this;
    for (let y = wY; y < LH; y++) {
      const d = y - wY;
      const src = gY - 1 - Math.round(d * 1.3);
      if (src < 0) break;
      const wobble = Math.round(Math.sin(y * 0.9 + t * 2.2) * (0.6 + d * 0.06));
      b.drawImage(this.buf, 0, src, LW, 1, wobble, y, LW, 1);
    }
    for (let y = wY; y < LH; y++) {
      const u = (y - wY) / (LH - wY);
      b.fillStyle = css(mix(p.sea, p.seaDeep, u), 0.45 + u * 0.3);
      b.fillRect(0, y, LW, 1);
    }
    const r = mulberry32(Math.floor(t * 4));
    b.fillStyle = css(p.seaLight, 0.55);
    for (let i = 0; i < 24; i++) b.fillRect(Math.floor(r() * LW), wY + 1 + Math.floor(r() * (LH - wY)), 2 + Math.floor(r() * 4), 1);
    b.fillStyle = css(p.seaLight, 0.35);
    b.fillRect(0, wY, LW, 1);
  }

  private updateRare(dt: number) {
    if (!isDeepNight() && !this.rare) return;
    if (!this.rare) {
      this.rareTimer -= dt;
      if (this.rareTimer > 0 || !isDeepNight()) return;
      const k = this.makeInst(CREATURES.find((c) => c.id === RARE_NIGHT_ID)!);
      k.special = true;
      k.dir = this.rng() < 0.5 ? 1 : -1;
      k.x = k.dir > 0 ? -36 : this.LW + 2 * M;
      k.vx = 16;
      k.baseY = Math.round(this.hY * (0.15 + this.rng() * 0.2));
      k.alpha = 1;
      this.rare = k;
    }
    const k = this.rare;
    k.t += dt;
    k.x += k.vx * k.dir * dt;
    k.y = Math.round(k.baseY + Math.sin(k.t * 1.2) * 6);
    k.frame = Math.floor(k.t * 6) % 2;
    for (let i = 1; i < 14; i++) {
      const tx = Math.round(k.x + this.off.isl + M + 16 - k.dir * i * 2.2);
      const ty = Math.round(k.baseY + Math.sin((k.t - i * 0.08) * 1.2) * 6 + 15 + Math.sin(i + k.t * 6));
      this.b.fillStyle = `rgba(255,214,110,${0.6 * (1 - i / 14)})`;
      this.b.fillRect(tx, ty, 1, 1);
    }
    this.drawInst(k, this.off.isl + M);
    if ((k.dir > 0 && k.x > this.LW + 2 * M + 4) || (k.dir < 0 && k.x < -40)) {
      this.rare = null;
      this.rareTimer = 22 + this.rng() * 14;
    }
  }

  private drawVeilleur() {
    const sp = veilleurSprite();
    const p = this.opts.veilleur;
    const scale = this.opts.layout === 'phone' ? 2 : 3;
    const size = sp.size * scale;
    const rise = (1 - Math.pow(1 - p, 3)) * size * 0.85;
    const cx = this.peak.x + this.off.isl;
    const y = Math.round(this.peak.y + size * 0.2 - rise + Math.sin(this.t * 0.8) * 1.5);
    const b = this.b;
    const frame = Math.floor(this.t * 0.7) % 7 === 0 ? 1 : 0;
    const key = `v${frame}`;
    let cv = vcache.get(key);
    if (!cv) {
      cv = document.createElement('canvas');
      cv.width = cv.height = sp.size;
      const c = cv.getContext('2d')!;
      const g = sp.frames[frame];
      for (let i = 0; i < g.length; i++) {
        if (!g[i]) continue;
        c.fillStyle = sp.palette[g[i]];
        c.fillRect(i % sp.size, Math.floor(i / sp.size), 1, 1);
      }
      vcache.set(key, cv);
    }
    b.save();
    b.globalCompositeOperation = 'lighter';
    const g = b.createRadialGradient(cx, y + size * 0.5, 0, cx, y + size * 0.5, size);
    g.addColorStop(0, `rgba(255,190,90,${0.25 * p})`);
    g.addColorStop(1, 'rgba(255,190,90,0)');
    b.fillStyle = g;
    b.fillRect(cx - size, y - size * 0.5, size * 2, size * 2);
    b.restore();
    b.save();
    b.globalAlpha = Math.min(1, p * 1.5);
    b.imageSmoothingEnabled = false;
    b.drawImage(cv, Math.round(cx - size / 2), y, size, size);
    b.restore();
  }
}
