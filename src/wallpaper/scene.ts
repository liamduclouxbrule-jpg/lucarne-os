import { CREATURES, RARE_NIGHT_ID, VEILLEUR, type Creature } from '../world/creatures';
import { creatureSVG } from '../world/genome';
import { biomeAt, profile, regionAt, SEA_LEVEL, type Biome, type HabitatId } from '../world/island';
import { mulberry32, clamp, type Rng } from '../world/rng';
import { isDeepNight, moonPhase, now, sunAltitude, sunTimes, weatherAt, type Weather } from '../os/time';
import { css, hex, mix, ramp, type RGB } from './color';

export interface SceneOptions {
  layout: 'desktop' | 'phone';
  reducedMotion: boolean;
  aurora: boolean;
  /** Progression de la finale (0 = absent, 1 = le Veilleur est là). */
  veilleur: number;
  /** Force la nuit (finale). */
  forceNight: boolean;
}

export interface SceneCallbacks {
  onCreatureClick?: (id: string) => void;
  onRareSeen?: () => void;
}

interface Env {
  date: Date;
  alt: number;
  nf: number; // facteur de nuit 0..1
  df: number; // facteur crépusculaire 0..1
  weather: Weather;
  moon: number;
  skyTop: RGB;
  skyBot: RGB;
  sun: { x: number; y: number; visible: boolean };
  moonPos: { x: number; y: number; visible: boolean };
}

interface Inst {
  c: Creature;
  img: HTMLImageElement;
  size: number;
  x: number;
  y: number;
  baseY: number;
  vx: number;
  dir: 1 | -1;
  phase: number;
  minX: number;
  maxX: number;
  timer: number;
  state: 'move' | 'pause' | 'under' | 'jump';
  jump?: { x0: number; span: number; h: number; t: number; dur: number };
  rot: number;
  alpha: number;
  visible: boolean;
  special?: boolean;
}

interface Ripple {
  x: number;
  y: number;
  t: number;
}

const SKY_TOP: [number, RGB][] = [
  [-30, hex('#03060f')],
  [-12, hex('#0a1230')],
  [-6, hex('#1b2452')],
  [-1, hex('#34457c')],
  [4, hex('#5679b4')],
  [12, hex('#6aa6d6')],
  [40, hex('#4a93cf')],
];
const SKY_BOT: [number, RGB][] = [
  [-30, hex('#0b1530')],
  [-12, hex('#1c2c58')],
  [-6, hex('#6c4f80')],
  [-1, hex('#ef8a5c')],
  [4, hex('#f6bf86')],
  [12, hex('#cfe3ea')],
  [40, hex('#d9edf3')],
];

const BIOME_DAY: Record<Biome, RGB> = {
  abysse: hex('#1d5a73'),
  mer: hex('#2b7a8c'),
  recif: hex('#2fa39a'),
  sable: hex('#e3cf98'),
  prairie: hex('#88a957'),
  foret: hex('#3d6a3a'),
  marais: hex('#5f7c56'),
  lande: hex('#9a8a58'),
  roche: hex('#8a8e96'),
  cime: hex('#b9bcc2'),
};
const NIGHT_TINT = hex('#0d1628');
const DUSK_TINT = hex('#ff9466');
const INK = hex('#1b2130');

const imgCache = new Map<string, HTMLImageElement>();
function creatureImage(c: Creature): HTMLImageElement {
  let img = imgCache.get(c.id);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(creatureSVG(c, { uid: 'wp', px: 160 }))}`;
    imgCache.set(c.id, img);
  }
  return img;
}

const creaturePx = (c: Creature) => {
  if (c.id === 'baleineau') return 92;
  return clamp(22 + 8.5 * Math.log2(Math.max(c.size, 3) / 4), 24, 60);
};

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

function activeNow(c: Creature, phase: 'night' | 'twilight' | 'day'): boolean {
  if (c.activity === 'nocturne') return phase === 'night';
  if (c.activity === 'diurne') return phase !== 'night';
  return phase === 'twilight' || phase === 'night';
}

export class IslandScene {
  private ctx: CanvasRenderingContext2D;
  private W = 0;
  private H = 0;
  private dpr = 1;
  private horizon = 0;
  private sky!: HTMLCanvasElement;
  private land!: HTMLCanvasElement;
  private glowSprite!: HTMLCanvasElement;
  private clouds: { c: HTMLCanvasElement; x: number; y: number; speed: number; w: number }[] = [];
  private stars: { x: number; y: number; r: number; tw: number; b: number }[] = [];
  private flies: { x: number; y: number; vx: number; vy: number; ph: number }[] = [];
  private drops: { x: number; y: number; v: number; l: number }[] = [];
  private inst: Inst[] = [];
  private ripples: Ripple[] = [];
  private surface: Float32Array = new Float32Array(0);
  private surfX0 = 0;
  private surfStep = 1;
  private segments = new Map<HabitatId, [number, number][]>();
  private landSpan: [number, number] = [0, 0];
  private forestSpan: [number, number] = [0, 0];
  private lighthouse = { x: 0, y: 0, h: 0 };
  private cabin = { x: 0, y: 0 };
  private env!: Env;
  private raf = 0;
  private last = 0;
  private t = 0;
  private staticAt = 0;
  private phaseKey = '';
  private running = false;
  private lowPower: boolean;
  private slowFrames = 0;
  private rng: Rng = mulberry32(7);
  private rare: Inst | null = null;
  private rareTimer = 6;
  private dirty = true;
  private phaseName: 'night' | 'twilight' | 'day' = 'day';
  private rotateTimer = 25;

  constructor(
    private canvas: HTMLCanvasElement,
    private opts: SceneOptions,
    private cb: SceneCallbacks = {},
  ) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D indisponible');
    this.ctx = ctx;
    const nav = navigator as Navigator & { deviceMemory?: number };
    this.lowPower = (nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4 || opts.layout === 'phone';
    this.glowSprite = this.makeGlow();
    this.resize();
  }

  /** Parallaxe : position du pointeur normalisée (-1..1). */
  private target = { x: 0, y: 0 };
  private par = { x: 0, y: 0 };
  private motes: { x: number; y: number; vx: number; vy: number; r: number; ph: number }[] = [];
  private flock: { x: number; y: number; dir: number; n: number; t: number } | null = null;
  private flockTimer = 8;

  pointer(nx: number, ny: number) {
    this.target = { x: Math.max(-1, Math.min(1, nx)), y: Math.max(-1, Math.min(1, ny)) };
  }

  setOptions(o: Partial<SceneOptions>) {
    const before = JSON.stringify([this.opts.layout, this.opts.forceNight, this.opts.aurora]);
    this.opts = { ...this.opts, ...o };
    if (before !== JSON.stringify([this.opts.layout, this.opts.forceNight, this.opts.aurora])) {
      this.dirty = true;
      this.resize();
    }
    if (!this.running) this.frame(performance.now(), true);
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    const W = Math.max(1, Math.round(r.width || window.innerWidth));
    const H = Math.max(1, Math.round(r.height || window.innerHeight));
    const cap = this.lowPower ? 1.5 : 2;
    const dpr = Math.min(window.devicePixelRatio || 1, cap, Math.sqrt(4_200_000 / (W * H)));
    this.W = W;
    this.H = H;
    this.dpr = dpr;
    this.canvas.width = Math.round(W * dpr);
    this.canvas.height = Math.round(H * dpr);
    this.horizon = Math.round(H * (this.opts.layout === 'phone' ? 0.6 : 0.64));
    this.buildStars();
    this.buildStatic(true);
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

  /** Clic sur le canvas (coordonnées CSS). Renvoie vrai si une créature a été touchée. */
  click(x: number, y: number): boolean {
    const list = this.rare ? [this.rare, ...this.inst] : this.inst;
    for (let i = list.length - 1; i >= 0; i--) {
      const k = list[i];
      if (!k.visible) continue;
      const pad = 8;
      if (x >= k.x - pad && x <= k.x + k.size + pad && y >= k.y - pad && y <= k.y + k.size + pad) {
        if (k.special) this.cb.onRareSeen?.();
        this.cb.onCreatureClick?.(k.c.id);
        k.phase += 3;
        return true;
      }
    }
    return false;
  }

  /** Exposé pour l'appareil photo : image PNG du paysage. */
  snapshot(): HTMLCanvasElement {
    return this.canvas;
  }

  // ---------------------------------------------------------------------------
  private computeEnv(): Env {
    const date = now();
    let alt = sunAltitude(date);
    if (this.opts.forceNight) alt = Math.min(alt, -20);
    const weather = weatherAt(date);
    const nf = clamp((4 - alt) / 16);
    const df = clamp(1 - Math.abs(alt + 1) / 9);
    const top0 = ramp(SKY_TOP, alt);
    const bot0 = ramp(SKY_BOT, alt);
    const grey = hex(nf > 0.5 ? '#151b2b' : '#9aa6b2');
    const skyTop = mix(top0, grey, weather.cloud * 0.45);
    const skyBot = mix(bot0, grey, weather.cloud * 0.35);
    const { rise, set, dayLen } = sunTimes(date);
    const h = date.getHours() + date.getMinutes() / 60;
    const fDay = (h - rise) / dayLen;
    const sunVisible = alt > -3 && !this.opts.forceNight;
    const sun = { x: this.W * (0.1 + 0.8 * clamp(fDay)), y: this.horizon - Math.sin(Math.PI * clamp(fDay)) * this.horizon * 0.78 + 10, visible: sunVisible };
    const nightLen = 24 - dayLen;
    const tn = h > set ? h - set : h + 24 - set;
    const fNight = this.opts.forceNight && alt > -20 ? 0.5 : tn / nightLen;
    const moonPos = { x: this.W * (0.12 + 0.76 * clamp(fNight)), y: this.horizon - Math.sin(Math.PI * clamp(fNight)) * this.horizon * 0.72 + 6, visible: nf > 0.35 };
    return { date, alt, nf, df, weather, moon: moonPhase(date), skyTop, skyBot, sun, moonPos };
  }

  private lit(c: RGB, extraNight = 0.68): RGB {
    const e = this.env;
    let out = mix(c, NIGHT_TINT, e.nf * extraNight);
    out = mix(out, DUSK_TINT, e.df * 0.16);
    return out;
  }

  private buildStars() {
    const r = mulberry32(99);
    const n = this.lowPower ? 140 : 260;
    this.stars = Array.from({ length: n }, () => ({ x: r(), y: Math.pow(r(), 1.4) * 0.9, r: r() < 0.08 ? 1.6 : 0.4 + r() * 0.9, tw: r() * 6.28, b: 0.4 + r() * 0.6 }));
  }

  private makeGlow(): HTMLCanvasElement {
    const g = document.createElement('canvas');
    g.width = g.height = 32;
    const c = g.getContext('2d')!;
    const grad = c.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, 'rgba(255,240,170,1)');
    grad.addColorStop(0.25, 'rgba(255,214,90,.65)');
    grad.addColorStop(1, 'rgba(255,200,80,0)');
    c.fillStyle = grad;
    c.fillRect(0, 0, 32, 32);
    return g;
  }

  private surfaceY(x: number): number {
    const i = (x - this.surfX0) / this.surfStep;
    const i0 = Math.floor(i);
    if (i0 < 0 || i0 >= this.surface.length - 1) return this.horizon;
    const t = i - i0;
    return this.surface[i0] * (1 - t) + this.surface[i0 + 1] * t;
  }

  private buildStatic(spawn = false) {
    this.env = this.computeEnv();
    const e = this.env;
    const { W, H, horizon, dpr } = this;
    const phone = this.opts.layout === 'phone';

    // --- Ciel -------------------------------------------------------------
    const sky = this.sky ?? document.createElement('canvas');
    sky.width = Math.round(W * dpr);
    sky.height = Math.round(horizon * dpr + 2);
    const s = sky.getContext('2d')!;
    s.setTransform(dpr, 0, 0, dpr, 0, 0);
    const g = s.createLinearGradient(0, 0, 0, horizon);
    g.addColorStop(0, css(e.skyTop));
    g.addColorStop(0.75, css(mix(e.skyTop, e.skyBot, 0.6)));
    g.addColorStop(1, css(e.skyBot));
    s.fillStyle = g;
    s.fillRect(0, 0, W, horizon + 1);
    if (e.sun.visible) {
      const sg = s.createRadialGradient(e.sun.x, e.sun.y, 0, e.sun.x, e.sun.y, 260);
      sg.addColorStop(0, `rgba(255,236,190,${0.55 * (1 - e.weather.cloud * 0.6)})`);
      sg.addColorStop(1, 'rgba(255,220,160,0)');
      s.fillStyle = sg;
      s.fillRect(0, 0, W, horizon);
      s.fillStyle = css(mix(hex('#fff4d6'), hex('#ffb070'), e.df));
      s.globalAlpha = 1 - e.weather.cloud * 0.5;
      s.beginPath();
      s.arc(e.sun.x, e.sun.y, phone ? 16 : 22, 0, Math.PI * 2);
      s.fill();
      s.globalAlpha = 1;
    }
    if (e.moonPos.visible) this.drawMoon(s, e.moonPos.x, e.moonPos.y, phone ? 15 : 20, e.moon);
    this.sky = sky;

    // --- Terre & mer --------------------------------------------------------
    const land = this.land ?? document.createElement('canvas');
    land.width = Math.round(W * dpr);
    land.height = Math.round(H * dpr);
    const l = land.getContext('2d')!;
    l.setTransform(dpr, 0, 0, dpr, 0, 0);
    l.clearRect(0, 0, W, H);

    // Mer
    const seaTop = mix(e.skyBot, this.lit(hex('#2c7b8e'), 0.85), 0.55);
    const seaBot = this.lit(hex('#14506a'), 0.9);
    const sg = l.createLinearGradient(0, horizon, 0, H);
    sg.addColorStop(0, css(seaTop));
    sg.addColorStop(1, css(seaBot));
    l.fillStyle = sg;
    l.fillRect(0, horizon, W, H - horizon);

    const islandW = phone ? W * 1.7 : Math.min(W * 0.78, 1500);
    const islandCx = phone ? W * 0.5 : W * 0.56;
    const islandH = phone ? H * 0.16 : H * 0.21;
    const x0 = islandCx - islandW / 2;
    const r = mulberry32(42);

    // Îlots lointains
    const far = mix(e.skyBot, this.lit(hex('#4b6070')), 0.42);
    l.fillStyle = css(far);
    for (const [fx, fw, fh] of [
      [0.06, 0.12, 0.05],
      [0.9, 0.16, 0.07],
      [0.97, 0.06, 0.03],
    ] as const) {
      const cx = W * fx;
      const w = W * fw;
      const hh = H * fh * (phone ? 0.7 : 1);
      l.beginPath();
      l.moveTo(cx - w / 2, horizon + 1);
      l.bezierCurveTo(cx - w / 4, horizon - hh, cx + w / 5, horizon - hh * 1.1, cx + w / 2, horizon + 1);
      l.fill();
    }

    // Crête arrière (une autre coupe du relief)
    const backN = Math.max(60, Math.round(islandW / 6));
    const backP = profile(0.33, backN, 0.2, 0.84);
    const backW = islandW * 0.72;
    const bx0 = islandCx - backW / 2 + islandW * 0.06;
    const hazy = mix(this.lit(hex('#36583a')), e.skyBot, 0.5);
    l.fillStyle = css(hazy);
    l.beginPath();
    l.moveTo(bx0, horizon + 1);
    const backTop: [number, number][] = [];
    for (let i = 0; i < backN; i++) {
      const x = bx0 + (backW * i) / (backN - 1);
      const y = horizon - clamp((backP[i] - SEA_LEVEL) / 0.45, 0, 1.4) * islandH * 1.05;
      backTop.push([x, y]);
      l.lineTo(x, y);
    }
    l.lineTo(bx0 + backW, horizon + 1);
    l.fill();
    // Arbres de la crête arrière
    l.fillStyle = css(mix(hazy, INK, 0.12));
    for (let i = 2; i < backN - 2; i += 1) {
      const [x, y] = backTop[i];
      if (y > horizon - 8 || r() < 0.35) continue;
      const th = 5 + r() * 7;
      l.beginPath();
      l.moveTo(x - th * 0.35, y + 2);
      l.lineTo(x, y - th);
      l.lineTo(x + th * 0.35, y + 2);
      l.fill();
    }

    // Île principale : une coupe ouest-est de la carte, recadrée sur les terres
    const row = 0.47;
    const RAW = 240;
    const raw = profile(row, RAW, 0.1, 0.96);
    let a0 = raw.findIndex((v) => v > SEA_LEVEL);
    let a1 = RAW - 1 - [...raw].reverse().findIndex((v) => v > SEA_LEVEL);
    a0 = Math.max(0, a0 - 3);
    a1 = Math.min(RAW - 1, a1 + 3);
    const px0 = 0.1 + (0.86 * a0) / (RAW - 1);
    const px1 = 0.1 + (0.86 * a1) / (RAW - 1);
    const N = Math.max(140, Math.round(islandW / 4));
    const prof = profile(row, N, px0, px1);
    const peak = Math.max(...prof);
    const pts: { x: number; y: number; b: Biome; reg: HabitatId }[] = [];
    for (let i = 0; i < N; i++) {
      const mx = px0 + ((px1 - px0) * i) / (N - 1);
      const x = x0 + (islandW * i) / (N - 1);
      const hh = prof[i];
      const t = (hh - SEA_LEVEL) / (peak - SEA_LEVEL);
      const y = horizon - Math.sign(t) * Math.pow(Math.abs(t), 1.25) * islandH;
      pts.push({ x, y: Math.min(y, horizon + 2), b: biomeAt(mx, row, hh), reg: regionAt(mx, row) });
    }
    this.surface = new Float32Array(pts.map((p) => p.y));
    this.surfX0 = x0;
    this.surfStep = islandW / (N - 1);
    const landIdx = pts.map((p, i) => (p.y < horizon - 1 ? i : -1)).filter((i) => i >= 0);
    const li0 = landIdx[0] ?? 0;
    const li1 = landIdx[landIdx.length - 1] ?? N - 1;
    this.landSpan = [pts[li0].x + 8, pts[li1].x - 8];
    this.segments.clear();
    let fs = Infinity;
    let fe = -Infinity;
    for (let i = li0; i <= li1; i++) {
      const p = pts[i];
      const arr = this.segments.get(p.reg) ?? [];
      const lastSeg = arr[arr.length - 1];
      if (lastSeg && Math.abs(lastSeg[1] - p.x) <= this.surfStep * 1.5) lastSeg[1] = p.x;
      else arr.push([p.x, p.x]);
      this.segments.set(p.reg, arr);
      if (p.b === 'foret') {
        fs = Math.min(fs, p.x);
        fe = Math.max(fe, p.x);
      }
    }
    this.forestSpan = Number.isFinite(fs) ? [fs, fe] : this.landSpan;
    const islandPath = () => {
      l.beginPath();
      l.moveTo(pts[li0].x - 6, horizon + 1);
      for (let i = li0; i <= li1; i++) l.lineTo(pts[i].x, pts[i].y);
      l.lineTo(pts[li1].x + 6, horizon + 1);
      l.closePath();
    };

    // Reflet de l'île (statique, fondu vers le bas)
    l.save();
    l.beginPath();
    l.moveTo(pts[li0].x, horizon);
    for (let i = li0; i <= li1; i++) l.lineTo(pts[i].x, horizon + (horizon - Math.min(pts[i].y, horizon)) * 0.5);
    l.lineTo(pts[li1].x, horizon);
    l.closePath();
    const rg = l.createLinearGradient(0, horizon, 0, horizon + islandH * 0.55);
    const rc = this.lit(hex('#2d4a35'), 0.9);
    rg.addColorStop(0, css(rc, 0.32 + e.nf * 0.1));
    rg.addColorStop(1, css(rc, 0));
    l.fillStyle = rg;
    l.fill();
    l.restore();

    // Corps de l'île : dégradé vertical, puis biomes en « nappes » le long de la crête
    islandPath();
    const body = l.createLinearGradient(0, horizon - islandH, 0, horizon);
    body.addColorStop(0, css(this.lit(hex('#8a8a5a'))));
    body.addColorStop(0.55, css(this.lit(hex('#5e7444'))));
    body.addColorStop(1, css(this.lit(hex('#34492f'))));
    l.fillStyle = body;
    l.fill();
    l.save();
    islandPath();
    l.clip();
    l.lineCap = 'round';
    l.lineJoin = 'round';
    for (const [w, a] of [
      [islandH * 0.5, 0.35],
      [islandH * 0.22, 0.7],
    ] as const) {
      l.lineWidth = w;
      for (let i = li0; i < li1; i++) {
        const p = pts[i];
        const q = pts[i + 1];
        l.strokeStyle = css(this.lit(BIOME_DAY[p.b === 'sable' ? 'prairie' : p.b]), a);
        l.beginPath();
        l.moveTo(p.x, p.y + w * 0.35);
        l.lineTo(q.x, q.y + w * 0.35);
        l.stroke();
      }
    }
    // Falaises : stries verticales sur les pentes raides
    for (let i = li0 + 1; i < li1; i++) {
      const p = pts[i];
      const slope = Math.abs(pts[i + 1].y - pts[i - 1].y) / (2 * this.surfStep);
      if ((slope > 0.9 && r() < 0.5) || ((p.b === 'roche' || p.b === 'cime') && r() < 0.7)) {
        l.strokeStyle = css(this.lit(hex('#5c6170')), 0.45);
        l.lineWidth = 1.2;
        const len = 8 + r() * islandH * 0.35;
        l.beginPath();
        l.moveTo(p.x, p.y + 4);
        l.lineTo(p.x + (r() - 0.5) * 3, p.y + 4 + len);
        l.stroke();
      }
    }
    // Ombrage vertical
    const shade = l.createLinearGradient(0, horizon - islandH * 1.1, 0, horizon);
    shade.addColorStop(0, 'rgba(255,248,225,0.12)');
    shade.addColorStop(0.5, 'rgba(10,15,30,0)');
    shade.addColorStop(1, `rgba(10,15,30,${0.3 + e.nf * 0.2})`);
    l.fillStyle = shade;
    l.fillRect(x0, horizon - islandH * 1.6, islandW, islandH * 1.7);
    // Touffes de lande et herbes
    for (let i = li0 + 1; i < li1; i++) {
      const p = pts[i];
      if (p.y > horizon - 3) continue;
      if (p.b === 'lande') {
        for (let k = 0; k < 3; k++) {
          l.fillStyle = css(this.lit(r() < 0.55 ? hex('#9a5f8f') : hex('#7a6f3c')), 0.85);
          l.beginPath();
          l.arc(p.x + r() * 4, p.y + 3 + r() * islandH * 0.25, 1.3 + r() * 1.8, 0, Math.PI * 2);
          l.fill();
        }
      } else if (p.b === 'marais' || p.b === 'prairie' || p.b === 'sable') {
        l.strokeStyle = css(this.lit(hex('#476636')), 0.85);
        l.lineWidth = 1;
        l.beginPath();
        l.moveTo(p.x, p.y + 2);
        l.lineTo(p.x + 1.5, p.y - 4 - r() * 5);
        l.moveTo(p.x + 2, p.y + 2);
        l.lineTo(p.x + 3, p.y - 2 - r() * 4);
        l.stroke();
      }
    }
    l.restore();
    // Liseré d'encre sur la crête (style carnet)
    l.strokeStyle = css(this.lit(hex('#1b2130'), 0.3), 0.35);
    l.lineWidth = 1.2;
    l.beginPath();
    for (let i = li0; i <= li1; i++) (i === li0 ? l.moveTo : l.lineTo).call(l, pts[i].x, pts[i].y);
    l.stroke();

    // Arbres
    for (let i = 1; i < N - 1; i++) {
      const p = pts[i];
      if (p.y > horizon - 4) continue;
      if (p.b !== 'foret' && !(p.b === 'prairie' && r() < 0.08) && !(p.b === 'marais' && r() < 0.15)) continue;
      const count = p.b === 'foret' ? 2 + (r() < 0.5 ? 1 : 0) : 1;
      for (let k = 0; k < count; k++) {
        const tx = p.x + (r() - 0.5) * this.surfStep * 1.4;
        const ty = this.surfaceY(tx) + 3 + r() * 5;
        const th = (phone ? 12 : 16) + r() * (phone ? 12 : 18);
        const dark = this.lit(mix(hex('#24452b'), hex('#3c6b3b'), r()));
        const light = this.lit(hex('#5c8f4a'));
        if (r() < 0.75) {
          // conifère
          l.fillStyle = css(dark);
          l.beginPath();
          l.moveTo(tx - th * 0.32, ty);
          l.lineTo(tx, ty - th);
          l.lineTo(tx + th * 0.32, ty);
          l.closePath();
          l.fill();
          l.fillStyle = css(light, 0.35 * (1 - e.nf));
          l.beginPath();
          l.moveTo(tx, ty - th);
          l.lineTo(tx + th * 0.32, ty);
          l.lineTo(tx + th * 0.08, ty);
          l.closePath();
          l.fill();
        } else {
          l.fillStyle = css(dark);
          l.beginPath();
          l.arc(tx, ty - th * 0.45, th * 0.36, 0, Math.PI * 2);
          l.fill();
          l.fillRect(tx - 1, ty - th * 0.2, 2, th * 0.2);
        }
      }
    }

    // Plage
    l.fillStyle = css(this.lit(hex('#e8d6a2')));
    for (const i of [li0, li1]) {
      const p = pts[i];
      l.beginPath();
      l.ellipse(p.x, horizon + 1, 26, 3.5, 0, 0, Math.PI * 2);
      l.fill();
    }

    // Phare (côté est, Anse du Phare) et cabane d'Iris
    let lhI = li1 - 2;
    while (lhI > li0 && horizon - pts[lhI].y < islandH * 0.14) lhI--;
    const lh = pts[lhI];
    this.lighthouse = { x: lh.x, y: lh.y + 2, h: phone ? 34 : 46 };
    this.drawLighthouse(l, this.lighthouse.x, this.lighthouse.y, this.lighthouse.h);
    let cbI = Math.round(li0 + (li1 - li0) * 0.66);
    for (let k = cbI; k < li1 - 6; k++) {
      if (Math.abs(pts[k + 3].y - pts[k].y) < 1.5) {
        cbI = k;
        break;
      }
    }
    this.cabin = { x: pts[cbI].x, y: pts[cbI].y + 2 };
    this.drawCabin(l, this.cabin.x, this.cabin.y, phone ? 0.8 : 1);

    // Brume de l'horizon
    const hz = l.createLinearGradient(0, horizon - 30, 0, horizon + 12);
    hz.addColorStop(0, css(e.skyBot, 0));
    hz.addColorStop(0.7, css(e.skyBot, 0.18 + e.weather.fog * 0.4));
    hz.addColorStop(1, css(e.skyBot, 0));
    l.fillStyle = hz;
    l.fillRect(0, horizon - 30, W, 42);
    this.land = land;

    // --- Nuages -------------------------------------------------------------
    this.buildClouds();

    this.staticAt = performance.now();
    const phase = e.nf > 0.7 ? 'night' : e.nf > 0.25 ? 'twilight' : 'day';
    const key = `${phase}|${this.opts.layout}|${W}x${H}`;
    if (spawn || key !== this.phaseKey) this.spawnCreatures(phase);
    this.phaseKey = key;
    this.dirty = false;
  }

  private drawMoon(s: CanvasRenderingContext2D, x: number, y: number, rad: number, p: number) {
    const halo = s.createRadialGradient(x, y, rad * 0.5, x, y, rad * 6);
    const lum = 0.12 + 0.18 * (1 - Math.abs(p - 0.5) * 2);
    halo.addColorStop(0, `rgba(220,230,255,${lum})`);
    halo.addColorStop(1, 'rgba(220,230,255,0)');
    s.fillStyle = halo;
    s.fillRect(x - rad * 6, y - rad * 6, rad * 12, rad * 12);
    s.fillStyle = 'rgba(40,52,84,0.85)';
    s.beginPath();
    s.arc(x, y, rad, 0, Math.PI * 2);
    s.fill();
    const k = Math.cos(2 * Math.PI * p);
    const right = p < 0.5;
    s.fillStyle = '#f3eedc';
    s.beginPath();
    s.moveTo(x, y - rad);
    s.arc(x, y, rad, -Math.PI / 2, Math.PI / 2, !right);
    s.ellipse(x, y, Math.max(0.01, rad * Math.abs(k)), rad, 0, Math.PI / 2, -Math.PI / 2, right ? k > 0 : k <= 0);
    s.fill();
    // cratères
    s.fillStyle = 'rgba(150,150,170,0.25)';
    for (const [dx, dy, rr] of [
      [-0.3, -0.2, 0.18],
      [0.25, 0.3, 0.12],
      [0.1, -0.45, 0.09],
    ]) {
      s.beginPath();
      s.arc(x + dx * rad, y + dy * rad, rr * rad, 0, Math.PI * 2);
      s.fill();
    }
  }

  private drawLighthouse(l: CanvasRenderingContext2D, x: number, y: number, h: number) {
    const w0 = h * 0.26;
    const w1 = h * 0.17;
    const white = this.lit(hex('#f2ede2'), 0.7);
    const red = this.lit(hex('#d9482b'), 0.7);
    l.fillStyle = css(white);
    l.beginPath();
    l.moveTo(x - w0 / 2, y);
    l.lineTo(x - w1 / 2, y - h);
    l.lineTo(x + w1 / 2, y - h);
    l.lineTo(x + w0 / 2, y);
    l.closePath();
    l.fill();
    l.save();
    l.clip();
    l.fillStyle = css(red);
    for (let k = 0; k < 3; k++) l.fillRect(x - w0, y - h * (0.22 + k * 0.28), w0 * 2, h * 0.11);
    l.restore();
    l.fillStyle = css(this.lit(hex('#2a3140'), 0.5));
    l.fillRect(x - w1 * 0.8, y - h - 3, w1 * 1.6, 3);
    const lamp = this.env.nf > 0.4 ? '#ffe9a8' : css(this.lit(hex('#bfe3ef'), 0.6));
    l.fillStyle = lamp;
    l.fillRect(x - w1 * 0.4, y - h - 9, w1 * 0.8, 6);
    l.fillStyle = css(red);
    l.beginPath();
    l.moveTo(x - w1 * 0.6, y - h - 9);
    l.lineTo(x, y - h - 15);
    l.lineTo(x + w1 * 0.6, y - h - 9);
    l.fill();
  }

  private drawCabin(l: CanvasRenderingContext2D, x: number, y: number, k: number) {
    const w = 22 * k;
    const h = 13 * k;
    l.fillStyle = css(this.lit(hex('#8a5a3c'), 0.75));
    l.fillRect(x - w / 2, y - h, w, h);
    l.fillStyle = css(this.lit(hex('#3d2b25'), 0.75));
    l.beginPath();
    l.moveTo(x - w / 2 - 3, y - h);
    l.lineTo(x, y - h - 10 * k);
    l.lineTo(x + w / 2 + 3, y - h);
    l.fill();
    // La fenêtre : l'écran d'Iris, resté allumé
    l.fillStyle = this.env.nf > 0.4 ? '#9fe3ff' : css(this.lit(hex('#c9dde4'), 0.6));
    l.fillRect(x + 2 * k, y - h + 3 * k, 6 * k, 5 * k);
    if (this.env.nf > 0.4) {
      const g = l.createRadialGradient(x + 5 * k, y - h + 5 * k, 0, x + 5 * k, y - h + 5 * k, 22 * k);
      g.addColorStop(0, 'rgba(150,220,255,.35)');
      g.addColorStop(1, 'rgba(150,220,255,0)');
      l.fillStyle = g;
      l.fillRect(x - 20 * k, y - h - 18 * k, 50 * k, 44 * k);
    }
  }

  private buildClouds() {
    const e = this.env;
    const r = mulberry32(1234 + e.date.getHours());
    const count = Math.round((this.lowPower ? 4 : 6) + e.weather.cloud * (this.lowPower ? 4 : 8));
    const lightC = mix(hex('#ffffff'), e.skyBot, 0.25 + e.nf * 0.55);
    const lightTop = mix(lightC, hex('#fff1dc'), e.df * 0.6);
    const shadowC = mix(lightC, e.skyTop, 0.45);
    const old = this.clouds;
    this.clouds = Array.from({ length: count }, (_, i) => {
      const w = 90 + r() * 200;
      const hgt = w * 0.42;
      const c = document.createElement('canvas');
      const sc = Math.min(this.dpr, 1.5);
      c.width = Math.ceil(w * sc);
      c.height = Math.ceil(hgt * sc);
      const x = c.getContext('2d')!;
      x.scale(sc, sc);
      const puffs = 5 + Math.floor(r() * 5);
      const pp: [number, number, number][] = [];
      for (let k = 0; k < puffs; k++) {
        const px = w * (0.18 + 0.64 * (k / (puffs - 1))) + (r() - 0.5) * 10;
        const pr = hgt * (0.22 + r() * 0.22) * (1 - Math.abs(k / (puffs - 1) - 0.5) * 0.8);
        pp.push([px, hgt * 0.62 - pr * 0.4, pr]);
      }
      x.fillStyle = css(shadowC, 0.92);
      for (const [px, py, pr] of pp) {
        x.beginPath();
        x.arc(px, py + 3, pr, 0, Math.PI * 2);
        x.fill();
      }
      x.fillStyle = css(lightTop, 0.96);
      for (const [px, py, pr] of pp) {
        x.beginPath();
        x.arc(px - 2, py - 2, pr * 0.9, 0, Math.PI * 2);
        x.fill();
      }
      x.fillRect(w * 0.15, hgt * 0.62, w * 0.7, hgt * 0.06);
      const prev = old[i];
      return { c, w, x: prev ? prev.x : r() * (this.W + w) - w, y: 20 + r() * this.horizon * 0.5, speed: 3 + r() * 8 };
    });
  }

  private spawnCreatures(phase: 'night' | 'twilight' | 'day') {
    this.phaseName = phase;
    const r = this.rng;
    const pool = CREATURES.filter((c) => activeNow(c, phase) && c.id !== RARE_NIGHT_ID);
    const want = { land: this.lowPower ? 4 : 6, air: this.lowPower ? 3 : 4, sea: this.lowPower ? 2 : 3 };
    const chosen: Creature[] = [];
    for (const zone of ['land', 'air', 'sea'] as const) {
      const zp = pool.filter((c) => c.zone === zone);
      for (let k = 0; k < want[zone] && zp.length; k++) {
        const c = weightedPick(zp, r);
        chosen.push(c);
        zp.splice(zp.indexOf(c), 1);
      }
    }
    const scale = this.opts.layout === 'phone' ? 0.85 : 1;
    this.inst = chosen.map((c) => this.makeInst(c, scale));
    if (phase === 'night') {
      this.flies = Array.from({ length: this.lowPower ? 16 : 34 }, () => ({
        x: this.forestSpan[0] + r() * (this.forestSpan[1] - this.forestSpan[0] + 40),
        y: 0,
        vx: (r() - 0.5) * 14,
        vy: (r() - 0.5) * 8,
        ph: r() * 6.28,
      }));
      for (const f of this.flies) f.y = this.surfaceY(f.x) - 6 - r() * 40;
    } else this.flies = [];
    const e = this.env;
    const nd = Math.round(e.weather.rain * (this.lowPower ? 120 : 260));
    this.drops = Array.from({ length: nd }, () => ({ x: r() * this.W, y: r() * this.H, v: 380 + r() * 260, l: 8 + r() * 10 }));
  }

  private makeInst(c: Creature, scale: number): Inst {
    const r = this.rng;
    const size = creaturePx(c) * scale;
    const inst: Inst = {
      c,
      img: creatureImage(c),
      size,
      x: 0,
      y: 0,
      baseY: 0,
      vx: 0,
      dir: r() < 0.5 ? 1 : -1,
      phase: r() * 6.28,
      minX: 0,
      maxX: this.W,
      timer: r() * 4,
      state: 'move',
      rot: 0,
      alpha: 1,
      visible: true,
    };
    if (c.zone === 'land') {
      const segs = (this.segments.get(c.habitat) ?? []).filter((s) => s[1] - s[0] > size * 1.5);
      const seg = segs.length ? segs[Math.floor(r() * segs.length)] : this.landSpan;
      inst.minX = Math.max(seg[0], this.landSpan[0]);
      inst.maxX = Math.min(seg[1], this.landSpan[1]) - size;
      if (inst.maxX <= inst.minX) {
        inst.minX = this.landSpan[0];
        inst.maxX = this.landSpan[1] - size;
      }
      inst.x = inst.minX + r() * Math.max(1, inst.maxX - inst.minX);
      inst.vx = (8 + r() * 16) * (c.kind === 'crawler' ? 0.45 : 1);
    } else if (c.zone === 'air') {
      inst.x = r() * this.W;
      inst.baseY = this.horizon * (0.18 + r() * 0.5);
      if (c.kind === 'floater') inst.baseY = this.horizon * (0.35 + r() * 0.4);
      inst.vx = c.kind === 'floater' ? 6 + r() * 8 : 18 + r() * 30;
      inst.minX = -size - 20;
      inst.maxX = this.W + 20;
    } else {
      inst.baseY = this.horizon + (this.H - this.horizon) * (0.18 + r() * 0.55);
      inst.x = r() * (this.W - size);
      inst.state = c.kind === 'floater' ? 'move' : 'under';
      inst.timer = 1 + r() * 6;
      inst.vx = c.kind === 'floater' ? 3 + r() * 4 : 0;
      inst.minX = 0;
      inst.maxX = this.W - size;
      inst.visible = c.kind === 'floater';
    }
    return inst;
  }

  // ---------------------------------------------------------------------------
  private frame(ts: number, force = false) {
    let dt = Math.min(0.1, (ts - this.last) / 1000);
    if (force) dt = 0;
    this.last = ts;
    if (this.opts.reducedMotion) dt *= 0.25;
    this.t += dt;
    // Adaptation : si le rendu peine, on allège.
    if (!force && dt > 0.03) {
      if (++this.slowFrames > 90 && !this.lowPower) {
        this.lowPower = true;
        this.resize();
        return;
      }
    } else if (this.slowFrames > 0) this.slowFrames--;
    if (this.dirty || ts - this.staticAt > 30_000) this.buildStatic();

    const { ctx, W, H, horizon, env: e, t } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (this.opts.layout === 'phone') this.target = { x: Math.sin(this.t * 0.12) * 0.5, y: Math.sin(this.t * 0.09) * 0.3 };
    const ease = Math.min(1, dt * 2.5);
    this.par.x += (this.target.x - this.par.x) * ease;
    this.par.y += (this.target.y - this.par.y) * ease;
    const px = this.opts.reducedMotion ? 0 : this.par.x;
    const py = this.opts.reducedMotion ? 0 : this.par.y;
    ctx.drawImage(this.sky, -6 - px * 6, -4 - py * 3, W + 12, this.sky.height / this.dpr + 8);
    if (this.env.sun.visible && this.env.weather.cloud < 0.8) this.drawRays(ctx, px);

    // Étoiles scintillantes
    const starA = clamp((e.nf - 0.35) * 1.6) * (1 - e.weather.cloud * 0.75);
    if (starA > 0.01) {
      ctx.fillStyle = '#fffbe8';
      for (const s of this.stars) {
        const a = starA * s.b * (0.55 + 0.45 * Math.sin(t * 1.7 + s.tw));
        if (a < 0.04) continue;
        ctx.globalAlpha = a;
        ctx.fillRect(s.x * W, s.y * horizon, s.r, s.r);
      }
      ctx.globalAlpha = 1;
      // étoile filante occasionnelle
      const cyc = t % 13;
      if (cyc < 0.9 && !this.opts.reducedMotion) {
        const sx = ((Math.floor(t / 13) * 397) % W) + cyc * 260;
        const sy = 40 + ((Math.floor(t / 13) * 131) % (horizon * 0.4)) + cyc * 90;
        const gr = ctx.createLinearGradient(sx - 60, sy - 21, sx, sy);
        gr.addColorStop(0, 'rgba(255,255,240,0)');
        gr.addColorStop(1, `rgba(255,255,240,${starA * (1 - cyc / 0.9)})`);
        ctx.strokeStyle = gr;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(sx - 60, sy - 21);
        ctx.lineTo(sx, sy);
        ctx.stroke();
      }
    }

    if (this.opts.aurora) this.drawAurora(ctx);

    // Nuages
    const wind = 0.4 + Math.abs(e.weather.wind);
    const wdir = e.weather.wind >= 0 ? 1 : -1;
    for (const c of this.clouds) {
      c.x += c.speed * wind * wdir * dt;
      if (wdir > 0 && c.x > W + 10) c.x = -c.w - 10;
      if (wdir < 0 && c.x < -c.w - 10) c.x = W + 10;
      ctx.globalAlpha = 0.55 + e.weather.cloud * 0.45;
      ctx.drawImage(c.c, c.x - px * 14, c.y - py * 6, c.w, c.w * 0.42);
    }
    ctx.globalAlpha = 1;

    // Le Veilleur se lève derrière l'île
    if (this.opts.veilleur > 0) this.drawVeilleur(ctx);
    this.updateFlock(dt, ctx, px);
    ctx.drawImage(this.land, -14 - px * 14, -6 - py * 6, W + 28, H + 12);
    this.drawFoam(ctx, px);

    // Faisceau du phare
    if (e.nf > 0.45) this.drawBeam(ctx);

    // Mer animée
    this.drawWaves(ctx);

    // Créatures
    this.updateCreatures(dt);
    this.rotateTimer -= dt;
    if (this.rotateTimer <= 0) this.rotate();
    for (const k of this.inst) if (k.c.zone === 'sea') this.drawInst(ctx, k);
    for (const k of this.inst) if (k.c.zone === 'land') this.drawInst(ctx, k);
    for (const k of this.inst) if (k.c.zone === 'air') this.drawInst(ctx, k);
    this.updateRare(dt, ctx);

    this.drawMotes(ctx, dt);

    // Lucioles
    if (this.flies.length) {
      ctx.globalCompositeOperation = 'lighter';
      for (const f of this.flies) {
        f.ph += dt;
        f.x += (f.vx + Math.sin(f.ph * 1.3) * 10) * dt;
        f.y += (f.vy + Math.cos(f.ph * 0.9) * 8) * dt;
        const sy = this.surfaceY(f.x);
        if (f.y > sy - 3 || f.y < sy - 70) f.vy *= -1;
        if (f.x < this.forestSpan[0] - 30 || f.x > this.forestSpan[1] + 30) f.vx *= -1;
        const a = 0.35 + 0.65 * Math.max(0, Math.sin(f.ph * 2.2));
        ctx.globalAlpha = a;
        ctx.drawImage(this.glowSprite, f.x - 7, f.y - 7, 14, 14);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    // Pluie
    if (this.drops.length) {
      ctx.strokeStyle = e.nf > 0.5 ? 'rgba(180,200,230,0.35)' : 'rgba(235,245,255,0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      const slant = e.weather.wind * 0.25;
      for (const d of this.drops) {
        d.y += d.v * dt;
        d.x += d.v * slant * dt;
        if (d.y > H) {
          d.y = -20;
          d.x = Math.random() * W;
        }
        if (d.x > W) d.x -= W;
        if (d.x < 0) d.x += W;
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x + d.l * slant, d.y + d.l);
      }
      ctx.stroke();
    }

    // Brume
    if (e.weather.fog > 0.05) {
      for (let i = 0; i < 3; i++) {
        const y = horizon - 40 + i * 34;
        const off = ((t * (6 + i * 3)) % (W * 2)) - W;
        const g = ctx.createLinearGradient(0, y - 30, 0, y + 30);
        const c = mix(e.skyBot, hex('#dfe6ea'), 0.5 - e.nf * 0.3);
        g.addColorStop(0, css(c, 0));
        g.addColorStop(0.5, css(c, e.weather.fog * 0.45));
        g.addColorStop(1, css(c, 0));
        ctx.fillStyle = g;
        ctx.fillRect(off, y - 30, W * 2, 60);
        ctx.fillRect(off - W * 2, y - 30, W * 2, 60);
      }
    }

  }

  /** Rayons de soleil : éventails de lumière qui tournent lentement. */
  private drawRays(ctx: CanvasRenderingContext2D, px: number) {
    const { sun, df, weather } = this.env;
    const sx = sun.x - px * 6;
    const sy = sun.y;
    const len = Math.max(this.W, this.H) * 0.9;
    const base = (0.05 + df * 0.05) * (1 - weather.cloud);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * 0.15 + (i / 7) * Math.PI * 0.7 + Math.sin(this.t * 0.05 + i * 1.7) * 0.06;
      const w = 0.035 + 0.02 * Math.sin(this.t * 0.3 + i);
      const g = ctx.createRadialGradient(sx, sy, 10, sx, sy, len);
      const alpha = base * (0.6 + 0.4 * Math.sin(this.t * 0.4 + i * 2.1));
      g.addColorStop(0, `rgba(255,240,200,${alpha})`);
      g.addColorStop(1, 'rgba(255,240,200,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + Math.cos(a - w) * len, sy + Math.sin(a - w) * len);
      ctx.lineTo(sx + Math.cos(a + w) * len, sy + Math.sin(a + w) * len);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /** Pollen le jour, poussière dorée au crépuscule : de petites particules qui flottent. */
  private drawMotes(ctx: CanvasRenderingContext2D, dt: number) {
    const { nf, df } = this.env;
    const want = nf > 0.7 ? 0 : this.lowPower ? 18 : 40;
    while (this.motes.length < want)
      this.motes.push({ x: Math.random() * this.W, y: this.horizon * (0.55 + Math.random() * 0.55), vx: 4 + Math.random() * 10, vy: -2 + Math.random() * 4, r: 0.6 + Math.random() * 1.2, ph: Math.random() * 6.28 });
    if (this.motes.length > want) this.motes.length = want;
    if (!want) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const col = df > 0.3 ? '255,210,140' : '255,236,170';
    for (const m of this.motes) {
      m.ph += dt;
      m.x += (m.vx + Math.sin(m.ph * 0.7) * 6) * dt;
      m.y += (m.vy + Math.cos(m.ph * 0.9) * 4) * dt;
      if (m.x > this.W + 10) m.x = -10;
      if (m.y < this.horizon * 0.45 || m.y > this.H) m.y = this.horizon * (0.55 + Math.random() * 0.55);
      ctx.fillStyle = `rgba(${col},${0.12 + 0.28 * Math.max(0, Math.sin(m.ph * 1.6))})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** Un vol d'oiseaux lointains en V traverse le ciel de temps en temps. */
  private updateFlock(dt: number, ctx: CanvasRenderingContext2D, px: number) {
    if (this.env.nf > 0.6 || this.env.weather.rain > 0.5) return;
    if (!this.flock) {
      this.flockTimer -= dt;
      if (this.flockTimer > 0) return;
      const dir = Math.random() < 0.5 ? 1 : -1;
      this.flock = { x: dir > 0 ? -80 : this.W + 80, y: this.horizon * (0.15 + Math.random() * 0.3), dir, n: 5 + Math.floor(Math.random() * 6), t: 0 };
    }
    const f = this.flock;
    f.t += dt;
    f.x += f.dir * 34 * dt;
    ctx.save();
    ctx.strokeStyle = this.env.nf > 0.3 ? 'rgba(30,30,50,0.7)' : 'rgba(40,50,70,0.55)';
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    for (let i = 0; i < f.n; i++) {
      const row = Math.ceil(i / 2);
      const side = i % 2 ? 1 : -1;
      const bx = f.x - f.dir * row * 14 - px * 10;
      const by = f.y + side * row * 8 + Math.sin(f.t * 2 + i) * 1.5;
      const flap = Math.sin(f.t * 9 + i * 0.8) * 3;
      ctx.beginPath();
      ctx.moveTo(bx - 5, by - flap);
      ctx.quadraticCurveTo(bx - 2, by - 1, bx, by);
      ctx.quadraticCurveTo(bx + 2, by - 1, bx + 5, by - flap);
      ctx.stroke();
    }
    ctx.restore();
    if (f.x < -160 || f.x > this.W + 160) {
      this.flock = null;
      this.flockTimer = 20 + Math.random() * 25;
    }
  }

  /** Écume au pied de l'île : de fines lignes claires qui vont et viennent. */
  private drawFoam(ctx: CanvasRenderingContext2D, px: number) {
    const [a, b] = this.landSpan;
    if (b <= a) return;
    const y = this.horizon + 2;
    ctx.save();
    ctx.strokeStyle = `rgba(255,255,255,${0.35 - this.env.nf * 0.2})`;
    ctx.lineWidth = 1.2;
    for (let k = 0; k < 3; k++) {
      const phase = this.t * 0.8 + k * 2.1;
      const off = Math.sin(phase) * 4 + k * 3;
      ctx.globalAlpha = 0.5 + 0.5 * Math.sin(phase);
      ctx.beginPath();
      for (let x = a - 20; x <= b + 20; x += 18) {
        const yy = y + off + Math.sin(x * 0.05 + this.t * 1.5 + k) * 1.2;
        const sx = x - px * 14;
        ctx.moveTo(sx, yy);
        ctx.lineTo(sx + 9, yy);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawAurora(ctx: CanvasRenderingContext2D) {
    const { W, horizon, t } = this;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const bands = [
      ['80,255,190', 0.22, 0],
      ['150,120,255', 0.16, 2],
      ['90,210,255', 0.14, 4],
    ] as const;
    for (const [rgb, a, ph] of bands) {
      for (let x = 0; x < W; x += 6) {
        const y0 = horizon * (0.12 + 0.1 * Math.sin(x * 0.004 + t * 0.25 + ph) + 0.05 * Math.sin(x * 0.013 - t * 0.4));
        const hgt = horizon * (0.25 + 0.12 * Math.sin(x * 0.009 + t * 0.3 + ph));
        const g = ctx.createLinearGradient(0, y0, 0, y0 + hgt);
        const aa = a * (0.6 + 0.4 * Math.sin(x * 0.02 + t + ph));
        g.addColorStop(0, `rgba(${rgb},0)`);
        g.addColorStop(0.7, `rgba(${rgb},${aa})`);
        g.addColorStop(1, `rgba(${rgb},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(x, y0, 6, hgt);
      }
    }
    ctx.restore();
  }

  private drawBeam(ctx: CanvasRenderingContext2D) {
    const { x, y, h } = this.lighthouse;
    const lx = x;
    const ly = y - h - 6;
    const a = Math.sin(this.t * 0.5);
    const facing = Math.cos(this.t * 0.5);
    const len = this.W * 0.55;
    const ang = Math.PI + (a > 0 ? 0 : Math.PI) + (a > 0 ? -1 : 1) * 0.04;
    const spread = 0.05 + 0.1 * Math.abs(facing);
    const intensity = 0.1 + 0.25 * Math.abs(a);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(lx, ly, 2, lx, ly, len);
    g.addColorStop(0, `rgba(255,236,170,${intensity})`);
    g.addColorStop(1, 'rgba(255,236,170,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.lineTo(lx + Math.cos(ang - spread) * len, ly + Math.sin(ang - spread) * len);
    ctx.lineTo(lx + Math.cos(ang + spread) * len, ly + Math.sin(ang + spread) * len);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 0.9;
    ctx.drawImage(this.glowSprite, lx - 14, ly - 14, 28, 28);
    ctx.restore();
  }

  private drawWaves(ctx: CanvasRenderingContext2D) {
    const { W, H, horizon, t, env: e } = this;
    const rows = this.lowPower ? 12 : 20;
    const light = mix(e.skyBot, hex('#ffffff'), 0.4);
    ctx.lineWidth = 1;
    for (let k = 0; k < rows; k++) {
      const u = (k + 1) / rows;
      const y = horizon + 3 + (H - horizon) * Math.pow(u, 1.7);
      const seg = 8 + u * 46;
      const gap = 40 + u * 120;
      const speed = (6 + u * 22) * (k % 2 ? 1 : -0.6);
      ctx.strokeStyle = css(light, 0.08 + u * 0.16);
      ctx.beginPath();
      const off = ((t * speed + k * 37) % gap) - gap;
      for (let x = off; x < W + gap; x += gap) {
        const wob = Math.sin(t * 1.2 + x * 0.01 + k) * 2 * u;
        ctx.moveTo(x, y + wob);
        ctx.quadraticCurveTo(x + seg / 2, y + wob - 1.5 * u, x + seg, y + wob);
      }
      ctx.stroke();
    }
    // Scintillement sous le soleil ou la lune
    const src = e.sun.visible ? e.sun : e.moonPos.visible ? e.moonPos : null;
    if (src && e.weather.cloud < 0.85) {
      const isSun = src === e.sun;
      const n = this.lowPower ? 40 : 80;
      const r = mulberry32(Math.floor(t * 6));
      ctx.fillStyle = isSun ? 'rgba(255,240,200,0.75)' : `rgba(230,236,255,${0.25 + 0.4 * (1 - Math.abs(e.moon - 0.5) * 2)})`;
      for (let i = 0; i < n; i++) {
        const u = r();
        const y = horizon + 3 + (H - horizon) * u;
        const spread = 18 + u * 110;
        const x = src.x + (r() - 0.5) * spread * 2;
        const w = 3 + u * 16 * r();
        ctx.globalAlpha = 0.3 + r() * 0.7;
        ctx.fillRect(x, y, w, 1.2);
      }
      ctx.globalAlpha = 1;
    }
    // Ronds dans l'eau
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      rp.t += 1 / 60;
      if (rp.t > 1.6) {
        this.ripples.splice(i, 1);
        continue;
      }
      ctx.strokeStyle = css(light, 0.5 * (1 - rp.t / 1.6));
      ctx.beginPath();
      ctx.ellipse(rp.x, rp.y, 6 + rp.t * 30, 2 + rp.t * 6, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  /** Remplace de temps en temps une créature par une autre : l'île change, on découvre de nouvelles espèces. */
  private rotate() {
    this.rotateTimer = 22 + this.rng() * 18;
    const candidates = this.inst.filter((k) => k.c.zone !== 'sea' || k.state === 'under');
    if (!candidates.length) return;
    const old = candidates[Math.floor(this.rng() * candidates.length)];
    const shown = new Set(this.inst.map((k) => k.c.id));
    const pool = CREATURES.filter((c) => c.zone === old.c.zone && activeNow(c, this.phaseName) && !shown.has(c.id) && c.id !== RARE_NIGHT_ID);
    if (!pool.length) return;
    const fresh = this.makeInst(weightedPick(pool, this.rng), this.opts.layout === 'phone' ? 0.85 : 1);
    if (fresh.c.zone === 'air') fresh.x = fresh.dir > 0 ? -fresh.size - 10 : this.W + 10;
    fresh.alpha = 0;
    this.inst[this.inst.indexOf(old)] = fresh;
  }

  private updateCreatures(dt: number) {
    const r = this.rng;
    for (const k of this.inst) {
      k.phase += dt;
      if (k.alpha < 1 && !(k.c.kind === 'floater' && k.c.zone === 'sea')) k.alpha = Math.min(1, k.alpha + dt * 0.8);
      if (k.c.zone === 'land') {
        k.timer -= dt;
        if (k.timer <= 0) {
          k.state = k.state === 'move' ? 'pause' : 'move';
          k.timer = k.state === 'move' ? 2 + r() * 6 : 0.8 + r() * 2.5;
          if (k.state === 'move' && r() < 0.35) k.dir = (k.dir * -1) as 1 | -1;
        }
        if (k.state === 'move') {
          k.x += k.vx * k.dir * dt;
          if (k.x < k.minX) {
            k.x = k.minX;
            k.dir = 1;
          }
          if (k.x > k.maxX) {
            k.x = k.maxX;
            k.dir = -1;
          }
        }
        const footY = this.surfaceY(k.x + k.size / 2);
        const hop = k.state === 'move' ? Math.abs(Math.sin(k.phase * (k.c.kind === 'crawler' ? 4 : 7))) * (k.c.kind === 'crawler' ? 1 : 3) : 0;
        const float = k.c.kind === 'floater' ? 8 + Math.sin(k.phase * 2) * 4 : 0;
        k.y = footY - k.size * 0.93 - hop - float;
      } else if (k.c.zone === 'air') {
        k.x += k.vx * k.dir * dt;
        if (k.dir > 0 && k.x > k.maxX) k.x = k.minX;
        if (k.dir < 0 && k.x < k.minX) k.x = k.maxX;
        const amp = k.c.kind === 'floater' ? 10 : 18;
        k.y = k.baseY + Math.sin(k.phase * (k.c.kind === 'floater' ? 0.8 : 1.6)) * amp;
        k.rot = k.c.kind === 'floater' ? Math.sin(k.phase) * 0.08 : Math.cos(k.phase * 1.6) * 0.12 * k.dir;
      } else if (k.c.kind === 'floater') {
        k.x += k.vx * k.dir * dt;
        if (k.x < k.minX || k.x > k.maxX) k.dir = (k.dir * -1) as 1 | -1;
        k.y = k.baseY - k.size * 0.6 + Math.sin(k.phase * 1.4) * 3;
        k.alpha = 0.85;
      } else {
        // nageurs : plongées et sauts
        if (k.state === 'under') {
          k.visible = false;
          k.timer -= dt;
          if (k.timer <= 0) {
            const span = (80 + r() * 140) * (k.c.id === 'baleineau' ? 1.6 : 1);
            const dir = r() < 0.5 ? 1 : -1;
            const x0 = 40 + r() * (this.W - 80 - span);
            k.dir = dir as 1 | -1;
            k.jump = { x0: dir > 0 ? x0 : x0 + span, span, h: k.c.id === 'baleineau' ? 46 : 40 + r() * 50, t: 0, dur: k.c.id === 'baleineau' ? 2.6 : 1.3 + r() * 0.5 };
            k.baseY = this.horizon + (this.H - this.horizon) * (0.15 + r() * 0.6);
            k.state = 'jump';
            this.ripples.push({ x: k.jump.x0, y: k.baseY, t: 0 });
          }
        } else if (k.jump) {
          const j = k.jump;
          j.t += dt;
          const u = Math.min(1, j.t / j.dur);
          const cx = j.x0 + j.span * u * k.dir;
          const cy = k.baseY - Math.sin(Math.PI * u) * j.h;
          k.x = cx - k.size / 2;
          k.y = cy - k.size / 2;
          k.rot = Math.atan2(-Math.cos(Math.PI * u) * j.h * Math.PI, j.span) * (k.dir > 0 ? 1 : 1);
          k.visible = true;
          if (u >= 1) {
            this.ripples.push({ x: cx, y: k.baseY, t: 0 });
            k.state = 'under';
            k.timer = 4 + r() * 10;
            k.jump = undefined;
          }
        }
      }
    }
  }

  private drawInst(ctx: CanvasRenderingContext2D, k: Inst) {
    if (!k.visible || !k.img.complete || k.img.naturalWidth === 0) return;
    ctx.save();
    ctx.globalAlpha = k.alpha;
    ctx.translate(k.x + k.size / 2, k.y + k.size / 2);
    if (k.rot) ctx.rotate(k.c.zone === 'sea' ? (k.dir > 0 ? k.rot : -k.rot) : k.rot);
    const flap = k.c.kind === 'flyer' ? 1 - Math.abs(Math.sin(k.phase * 7)) * 0.12 : 1;
    ctx.scale(k.dir, flap);
    if (this.env.nf > 0.5 && k.c.activity !== 'nocturne') ctx.filter = 'brightness(0.65)';
    ctx.drawImage(k.img, -k.size / 2, -k.size / 2, k.size, k.size);
    ctx.restore();
  }

  private updateRare(dt: number, ctx: CanvasRenderingContext2D) {
    if (!isDeepNight() && !this.rare) return;
    const lum = CREATURES.find((c) => c.id === RARE_NIGHT_ID)!;
    if (!this.rare) {
      this.rareTimer -= dt;
      if (this.rareTimer > 0 || !isDeepNight()) return;
      const inst = this.makeInst(lum, this.opts.layout === 'phone' ? 1 : 1.15);
      inst.special = true;
      inst.dir = this.rng() < 0.5 ? 1 : -1;
      inst.x = inst.dir > 0 ? -inst.size : this.W;
      inst.vx = 38;
      inst.baseY = this.horizon * (0.22 + this.rng() * 0.25);
      this.rare = inst;
    }
    const k = this.rare;
    k.phase += dt;
    k.x += k.vx * k.dir * dt;
    k.y = k.baseY + Math.sin(k.phase * 1.2) * 22;
    k.rot = Math.cos(k.phase * 1.2) * 0.1;
    // traînée scintillante
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 1; i <= 8; i++) {
      const tx = k.x + k.size / 2 - k.dir * i * 9;
      const ty = k.baseY + Math.sin((k.phase - i * 0.22) * 1.2) * 22 + k.size / 2 + Math.sin(i * 2 + k.phase * 5) * 3;
      ctx.globalAlpha = 0.5 * (1 - i / 9);
      ctx.drawImage(this.glowSprite, tx - 6, ty - 6, 12, 12);
    }
    ctx.globalAlpha = 0.55;
    ctx.drawImage(this.glowSprite, k.x - k.size * 0.3, k.y - k.size * 0.3, k.size * 1.6, k.size * 1.6);
    ctx.restore();
    this.drawInst(ctx, k);
    if ((k.dir > 0 && k.x > this.W + 20) || (k.dir < 0 && k.x < -k.size - 20)) {
      this.rare = null;
      this.rareTimer = 22 + this.rng() * 14;
    }
  }

  private veilleurImg: HTMLImageElement | null = null;
  private drawVeilleur(ctx: CanvasRenderingContext2D) {
    if (!this.veilleurImg) this.veilleurImg = creatureImage(VEILLEUR);
    const img = this.veilleurImg;
    if (!img.complete) return;
    const p = this.opts.veilleur;
    const size = Math.min(this.W, this.H) * 0.42;
    const cx = this.cabin.x || this.W / 2;
    const rise = (1 - Math.pow(1 - p, 3)) * size * 0.75;
    const y = this.horizon - rise + size * 0.25 + Math.sin(this.t * 0.8) * 6;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.5 * p;
    ctx.drawImage(this.glowSprite, cx - size, y - size * 0.6, size * 2, size * 2);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = Math.min(1, p * 1.4);
    ctx.drawImage(img, cx - size / 2, y - size / 2, size, size);
    ctx.restore();
  }
}
