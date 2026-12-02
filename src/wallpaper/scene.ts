import { CREATURES, RARE_NIGHT_ID, type Creature } from '../world/creatures';
import { creatureSprite, spriteCanvas, veilleurSprite } from '../world/sprite';
import { clamp, mulberry32, makeNoise2D, fbm, type Rng } from '../world/rng';
import { isDeepNight, moonPhase, now, sunAltitude, sunTimes, weatherAt, type Weather } from '../os/time';
import { css, hex, mix, type RGB } from './color';
import { placesOn, type PlaceId, type Side } from '../world/places';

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
  /** Côté de l'île vu depuis la mer. */
  side: Side;
  /** Lieu où l'on a accosté (vue rapprochée), ou null au large. */
  place: PlaceId | null;
  /** Créatures déjà découvertes (les autres portent une petite bulle « ? »). */
  discovered?: string[];
}

/** Lieux où l'on peut longer la berge en bateau (entre deux bouées). */
export const ALONG_SHORE: PlaceId[] = ['station', 'ponton', 'phare'];
export interface SceneCallbacks {
  onCreatureClick?: (id: string) => void;
  onRareSeen?: () => void;
  /** Le voilier a accosté à ce lieu. */
  onArrive?: (id: PlaceId) => void;
}

/** Relief de l'île vue de chaque côté : collines [centre, largeur, hauteur], caps rocheux, plages, forêts. */
interface SideCfg {
  bumps: [number, number, number][];
  capes: [number, number][];
  beach: [number, number][];
  forest: [number, number, number][];
  lighthouse: { u: number; scale: number } | null;
  keeper: boolean;
  pierLeft: boolean;
  stacks: [number, number, number][];
  sheep: [number, number] | null;
}
const SIDE_CFG: Record<Side, SideCfg> = {
  sud: {
    bumps: [[0.6, 0.15, 0.92], [0.36, 0.15, 0.5], [0.84, 0.065, 0.4], [0.13, 0.09, 0.2], [0.48, 0.3, 0.12]],
    capes: [[0.86, 0.07]],
    beach: [[0, 0.8]],
    forest: [[0.36, 0.12, 1], [0.69, 0.06, 0.8], [0.12, 0.05, 0.5]],
    lighthouse: { u: 0.84, scale: 1 },
    keeper: true,
    pierLeft: true,
    stacks: [[0.955, 5, 15], [0.985, 4, 9], [0.925, 3, 6]],
    sheep: [0.42, 0.75],
  },
  est: {
    bumps: [[0.5, 0.075, 0.5], [0.24, 0.16, 0.7], [0.8, 0.13, 1], [0.62, 0.2, 0.2]],
    capes: [[0.5, 0.085]],
    beach: [[0.05, 0.36]],
    forest: [[0.22, 0.1, 1], [0.86, 0.07, 0.8]],
    lighthouse: { u: 0.5, scale: 1.35 },
    keeper: true,
    pierLeft: false,
    stacks: [[0.585, 4, 11], [0.61, 3, 6], [0.4, 3, 7]],
    sheep: [0.12, 0.34],
  },
  nord: {
    bumps: [[0.42, 0.15, 1], [0.68, 0.13, 0.56], [0.17, 0.09, 0.3], [0.88, 0.07, 0.28]],
    capes: [[0.42, 0.11], [0.06, 0.05]],
    beach: [[0.76, 0.96]],
    forest: [[0.56, 0.06, 0.7], [0.84, 0.06, 0.8], [0.14, 0.05, 0.6]],
    lighthouse: { u: 0.07, scale: 0.7 },
    keeper: false,
    pierLeft: false,
    stacks: [[0.02, 3, 8], [0.33, 3, 6]],
    sheep: null,
  },
  ouest: {
    bumps: [[0.66, 0.15, 0.95], [0.26, 0.12, 0.45], [0.88, 0.07, 0.35], [0.47, 0.3, 0.1]],
    capes: [[0.9, 0.05]],
    beach: [[0.3, 0.62]],
    forest: [[0.22, 0.1, 1], [0.74, 0.1, 0.8]],
    lighthouse: null,
    keeper: false,
    pierLeft: false,
    stacks: [[0.97, 4, 10]],
    sheep: [0.3, 0.42],
  },
};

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
  seed: number;
  /** Petit saut en cours (créatures terrestres). */
  hop?: { t: number; dur: number; h: number };
  hopY: number;
  /** Regard en arrière pendant une pause. */
  look: number;
  lastStep: number;
}
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  kind: 'smoke' | 'leaf' | 'fly' | 'mote' | 'splash' | 'spark' | 'dust' | 'ripple' | 'ismoke' | 'wake' | 'wake2' | 'spray' | 'drip';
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
  private fgL: HTMLCanvasElement | null = null;
  /** Lieux visibles depuis la mer (coordonnées du plan de l'île). */
  private placePts: { id: PlaceId; x: number; y: number }[] = [];
  /** Créatures vues de loin, minuscules, sur le rivage. */
  private tiny: { c: Creature; home: number; x: number; y: number; flat: boolean; dir: number; t: number; walk: boolean; timer: number }[] = [];
  /** Lumières ponctuelles (cristaux, runes, fenêtres) par plan. */
  private glows: { x: number; y: number; r: number; rgb: string; a: number; layer: 'isl' | 'fg'; always: boolean }[] = [];
  private beamLayer: 'isl' | 'fg' | null = null;
  private boatHome = { x: 0, y: 0 };
  private closeBoat = { x: 0, y: 0 };
  private sail: { t: number; dur: number; x0: number; y0: number; x1: number; y1: number; id: PlaceId; done: boolean } | null = null;
  private trans: { t: number; dur: number; kind: 'fade' | 'zoom' | 'slide'; dir: number; zx: number; zy: number } | null = null;
  private prevC: HTMLCanvasElement | null = null;
  private hoverId: PlaceId | null = null;
  private splashSpots: number[] = [];
  private drips: { x: number; y: number }[] = [];
  /** Berge plus large que l'écran : marge de chaque côté, position de la caméra, du bateau. */
  private ext = 0;
  private fgW = 0;
  private camX = 0;
  private boatX = 0;
  private boatTarget = 0;
  private boatDir = 1;
  private limits: [number, number] = [0, 0];
  private groundFull: number[] = [];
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
    ichim: { x: 0, y: 0 },
    pier: { x: 0, y: 0 },
    antenna: { x: 0, y: 0 },
  };
  private sheep: { hx: number; x: number; t: number; dir: number }[] = [];
  private topArr: number[] = [];
  private islX0 = 0;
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
    const prev = { side: this.opts.side, place: this.opts.place };
    this.opts = { ...this.opts, ...o };
    if (prev.side !== this.opts.side || prev.place !== this.opts.place) this.changeView(prev.side, prev.place);
    if (before !== JSON.stringify([this.opts.layout, this.opts.forceNight])) this.resize();
    if (!this.running) this.frame(performance.now(), true);
  }

  /** Changement de point de vue : on garde l'image précédente pour une transition. */
  private changeView(fromSide: Side, fromPlace: PlaceId | null) {
    const c = document.createElement('canvas');
    c.width = this.LW;
    c.height = this.LH;
    c.getContext('2d')!.drawImage(this.buf, 0, 0);
    this.prevC = c;
    const order: Side[] = ['sud', 'est', 'nord', 'ouest'];
    let kind: 'fade' | 'zoom' | 'slide' = 'fade';
    let zx = this.LW / 2;
    let zy = this.LH / 2;
    let dir = 1;
    if (this.opts.place && !fromPlace) {
      kind = 'zoom';
      const pt = this.placePts.find((q) => q.id === this.opts.place);
      if (pt) {
        zx = pt.x + this.off.isl;
        zy = pt.y - 4;
      }
    } else if (!this.opts.place && fromSide !== this.opts.side) {
      kind = 'slide';
      const d = (order.indexOf(this.opts.side) - order.indexOf(fromSide) + 4) % 4;
      dir = d === 3 ? -1 : 1;
    }
    this.trans = { t: 0, dur: kind === 'zoom' ? 1.3 : kind === 'slide' ? 1.5 : 1, kind, dir, zx, zy };
    this.sail = null;
    this.hoverId = null;
    this.layout();
    this.dirty = true;
    this.phaseKey = '';
  }

  /** Lignes d'horizon selon la vue : au large (l'île au milieu, la mer devant) ou à terre (la rive devant). */
  private layout() {
    const phone = this.opts.layout === 'phone';
    const LH = this.LH;
    if (this.opts.place) {
      this.hY = Math.round(LH * (phone ? 0.37 : 0.44));
      this.gY = Math.round(LH * (phone ? 0.6 : 0.72));
      this.bY = this.hY;
      this.wY = this.gY + Math.round(LH * (phone ? 0.065 : 0.075));
    } else {
      this.hY = Math.round(LH * (phone ? 0.33 : 0.4));
      this.bY = Math.round(LH * (phone ? 0.5 : 0.62));
      this.gY = LH;
      this.wY = LH + 10;
    }
    this.boatHome = phone ? { x: Math.round(this.LW * 0.72), y: Math.round(LH * 0.58) } : { x: Math.round(this.LW * 0.2), y: LH - 16 };
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    this.W = Math.max(1, Math.round(r.width || window.innerWidth));
    this.H = Math.max(1, Math.round(r.height || window.innerHeight));
    const phone = this.opts.layout === 'phone';
    this.S = phone ? 3 : Math.max(2, Math.min(4, Math.round(this.W / 470)));
    this.LW = Math.ceil(this.W / this.S);
    this.LH = Math.ceil(this.H / this.S);
    this.layout();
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

  /** Lieu sous le pointeur (vue du large). */
  hover(x: number, y: number): { id: PlaceId; x: number; y: number } | null {
    const hit = this.placeAt(x / this.S, y / this.S);
    this.hoverId = hit?.id ?? null;
    return hit ? { id: hit.id, x: (hit.x + this.off.isl) * this.S, y: (hit.y - 18) * this.S } : null;
  }

  private placeAt(lx: number, ly: number) {
    if (this.opts.place || this.sail || this.trans) return null;
    for (const pt of this.placePts) {
      const sx = pt.x + this.off.isl;
      if (Math.abs(lx - sx) < 13 && ly > pt.y - 24 && ly < pt.y + 5) return pt;
    }
    return null;
  }

  click(x: number, y: number): boolean {
    const lx = x / this.S;
    const ly = y / this.S;
    const pt = this.placeAt(lx, ly);
    if (pt) {
      this.startSail(pt.id);
      return true;
    }
    const sailTo = this.canSail() && ly > this.wY + 2 ? clamp(lx - this.off.fg + this.ext, this.limits[0], this.limits[1]) : null;
    const list = this.rare ? [this.rare, ...this.inst] : this.inst;
    for (let i = list.length - 1; i >= 0; i--) {
      const k = list[i];
      if (!k.visible) continue;
      if (k.c.zone === 'land' && !this.opts.place) continue;
      const sx = k.x + (k.c.zone === 'land' ? this.off.fg : this.off.isl) + M;
      if (lx >= sx + 3 && lx <= sx + 29 && ly >= k.y + 3 && ly <= k.y + 31) {
        if (k.special) this.cb.onRareSeen?.();
        this.cb.onCreatureClick?.(k.c.id);
        this.spark(k.x + 16, k.y + 10, k.c.zone === 'land');
        return true;
      }
    }
    if (sailTo !== null) {
      this.boatTarget = sailTo;
      return true;
    }
    return false;
  }

  /** Le voilier part du mouillage et traverse la baie jusqu'au lieu choisi. */
  startSail(id: PlaceId) {
    const pt = this.placePts.find((q) => q.id === id);
    if (!pt || this.sail) return;
    const x1 = pt.x + this.off.isl;
    this.sail = { t: 0, dur: this.opts.reducedMotion ? 1.2 : 4, x0: this.boatHome.x, y0: this.boatHome.y, x1, y1: this.bY + 3, id, done: false };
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
    const { LH, hY } = this;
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
      const low = clamp(1 - this.alt / 12);
      const cl = 1 - this.weather.cloud * 0.7;
      const haloC = mix(hex('#fff2d0'), hex('#ffa868'), low);
      // halo diffus (tramé), plus large et plus orangé près de l'horizon
      const GR = Math.round((phone ? 40 : 60) * (1 + low * 0.4));
      for (let dy = -GR; dy <= GR; dy++)
        for (let dx = -GR; dx <= GR; dx++) {
          const d = Math.hypot(dx, dy * (1 + low * 0.4)) / GR;
          if (d > 1) continue;
          const a = (0.5 * Math.pow(1 - d, 3) + 0.35 * Math.exp(-d * 12)) * cl;
          const q = Math.floor((a + dith(dx, dy) * 0.05) * 30) / 30;
          if (q <= 0) continue;
          s.fillStyle = css(haloC, q);
          s.fillRect(x + dx, y + dy, 1, 1);
        }
      // lueur de l'horizon sous un soleil bas
      if (low > 0.25)
        for (let yy = hY - 26; yy < hY + 2; yy++)
          for (let xx = 0; xx < W; xx++) {
            const a = (low - 0.25) * 0.5 * Math.exp(-Math.abs(xx - x) / 110) * ((yy - (hY - 26)) / 26);
            if (a < 0.02 || dith(xx, yy) > a * 6) continue;
            s.fillStyle = css(mix(hex('#ffb070'), hex('#ff7a50'), low), Math.min(0.6, a * 1.6));
            s.fillRect(xx, yy, 1, 1);
          }
      // disque : assombrissement centre-bord, légèrement aplati près de l'horizon
      const R = phone ? 5 : 7;
      const core = mix(hex('#fffdf2'), hex('#ffe0a0'), low * 0.8);
      const rim = mix(hex('#ffe6a8'), hex('#ff8a50'), low);
      for (let dy = -R; dy <= R; dy++)
        for (let dx = -R; dx <= R; dx++) {
          const d = Math.hypot(dx, dy / (1 - low * 0.12)) / R;
          if (d > 1) continue;
          s.fillStyle = css(mix(core, rim, Math.pow(d, 2.4) + (dith(dx, dy) - 0.5) * 0.1));
          s.fillRect(x + dx, y + dy, 1, 1);
        }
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

    this.glows = [];
    this.drips = [];
    this.splashSpots = [];
    if (!this.opts.place) {
      this.props.lanterns = [];
      this.props.cabin = { x: 0, y: 0, w: 0, h: 0 };
      this.props.chimney = { x: -999, y: 0 };
      this.props.flag = { x: 0, y: 0 };
      this.props.mushrooms = [];
      this.props.treeX = -999;
      this.props.antenna = { x: -999, y: 0 };
    }
    if (this.opts.place) {
      this.buildCloseSea();
      this.fgL = this.buildPlace(this.opts.place, r);
    } else {
      this.buildIsland(n, r);
      this.fgL = null;
    }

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
    const key = `${phase}|${this.opts.layout}|${this.LW}x${this.LH}|${this.opts.side}|${this.opts.place}`;
    if (key !== this.phaseKey) this.spawn(phase);
    this.phaseKey = key;
    this.dirty = false;
  }

  /** L'île vue du large, depuis le côté choisi. */
  private buildIsland(n: ReturnType<typeof makeNoise2D>, r: Rng) {
    const p = this.pal;
    const W = this.LW + 2 * M;
    const { LH, hY } = this;
    const phone = this.opts.layout === 'phone';
    this.placePts = [];
    const isl = document.createElement('canvas');
    isl.width = W;
    isl.height = LH;
    const k = isl.getContext('2d')!;
    const bY = this.bY;
    const cfg = SIDE_CFG[this.opts.side];
    const places = placesOn(this.opts.side);
    for (let y = hY; y < LH; y++) {
      const t = (y - hY) / (LH - hY);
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
    const islW = Math.round(W * (phone ? 1.12 : 0.98));
    const islX = Math.round(W * (phone ? 0.53 : 0.5) - islW / 2);
    const islH = Math.round(LH * (phone ? 0.2 : 0.3));
    const bump = (u: number, c: number, w: number) => Math.exp(-(((u - c) / w) ** 2));
    const capes: [number, number][] = [...cfg.capes, ...places.filter((q) => q.id === 'grotte').map((q) => [q.u, 0.075] as [number, number])];
    const inR = (u: number, list: [number, number][]) => list.some(([c, w]) => Math.abs(u - c) < w);
    const inB = (u: number, list: [number, number][]) => list.some(([a2, b2]) => u >= a2 && u <= b2);
    // relief brut, puis aménagé autour des lieux (crique plate, plateau, falaise)
    const raw: number[] = [];
    for (let i = 0; i < islW; i++) {
      const u = i / (islW - 1);
      let e = cfg.bumps.reduce((acc, [c, w, h]) => acc + h * bump(u, c, w), 0);
      e *= clamp(Math.min(u / 0.07, (1 - u) / 0.05));
      e += (fbm(n, u * 16, 3.3, 4) - 0.5) * 0.14 * clamp(e * 2.5);
      raw.push(Math.max(0, e));
    }
    for (const pl of places) {
      const ic = Math.round(pl.u * (islW - 1));
      const eC = raw[ic];
      for (let i = 0; i < islW; i++) {
        const d = Math.abs(i / (islW - 1) - pl.u);
        const wgt = (r0: number, r1: number) => {
          const q = clamp((r1 - d) / (r1 - r0));
          return q * q * (3 - 2 * q);
        };
        if (pl.id === 'station' || pl.id === 'ponton') {
          const w = wgt(0.035, 0.12);
          raw[i] = raw[i] * (1 - w) + Math.min(raw[i], 0.04) * w;
        } else if (pl.id === 'menhirs') {
          const w = wgt(0.03, 0.08);
          raw[i] = raw[i] * (1 - w) + Math.max(eC, 0.45) * w;
        } else if (pl.id === 'grotte') {
          const w = wgt(0.03, 0.1);
          raw[i] = raw[i] * (1 - w) + Math.max(raw[i], 0.42) * w;
        }
      }
    }
    const top: number[] = [];
    const elev: number[] = [];
    const sandPx: number[] = [];
    for (let i = 0; i < islW; i++) {
      const u = i / (islW - 1);
      const e = raw[i];
      elev.push(e);
      top.push(e > 0.012 ? Math.round(bY - e * islH) : bY + 1);
      const beach = clamp(1 - e * 3.2) * (inB(u, cfg.beach) ? 1 : 0) * (0.55 + 0.45 * fbm(n, u * 9, 8.8, 2));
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
      return clamp((e - 0.6) * 3) + clamp((Math.abs(sl) - 0.95) * 1.4) + (inR(u, capes) ? 0.85 : 0) + (fbm(n, x * 0.05, y * 0.09, 3) - 0.5) * 1.1;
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
    const stacks = phone ? cfg.stacks.slice(0, 1) : cfg.stacks;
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
      const fm = cfg.forest.reduce((acc, [c, w, h]) => acc + h * bump(u, c, w), 0) + (fbm(n, u * 11, 1.7, 2) - 0.5) * 1.2;
      if (fm < 0.5) continue;
      if (places.some((q) => Math.abs(u - q.u) < 0.05)) continue;
      const span = bY - sandPx[i] - 3 - top[i];
      const y = Math.round(top[i] + 1 + Math.pow(r(), 1.6) * span * 0.75);
      if (rockAt(islX + i, y, i) > 0.4) continue;
      trees.push({ x: islX + i, y, h: 4 + Math.floor(r() * 5), round: r() < 0.22 && u < 0.55 });
    }
    trees.sort((a, b2) => a.y - b2.y);
    for (const t of trees) this.islandTree(k, t.x, t.y, t.h, t.round);
    // ===== Phare, maison du gardien, ponton =====================================
    const night = (c: string | RGB) => mix(typeof c === 'string' ? hex(c) : c, hex('#0b1222'), Math.min(0.75, p.darken * 1.35));
    const P = (x: number, y: number, c: RGB, w = 1, h = 1) => {
      k.fillStyle = css(mix(c, p.skyBot, 0.07));
      k.fillRect(x, y, w, h);
    };
    const shadeCol = (c: RGB, q: number) => (q > 0.45 ? mix(c, tint, 0.28) : q < -0.65 ? mix(c, hex('#0b0e1c'), 0.5) : q < -0.2 ? mix(c, hex('#0b0e1c'), 0.28) : c);
    this.beamLayer = null;
    this.props.lighthouse = { x: -999, y: 0 };
    this.props.ichim = { x: -999, y: 0 };
    if (cfg.lighthouse) {
    const LHc = cfg.lighthouse!;
    let li = Math.round(islW * (LHc.u - 0.04));
    for (let i = Math.round(islW * (LHc.u - 0.04)); i < Math.round(islW * (LHc.u + 0.04)); i++) if (top[i] < top[li]) li = i;
    const lx = islX + li;
    const ly = top[li] + 1;
    const S1 = (phone ? 0.72 : 1) * LHc.scale;
    const H = Math.round(30 * S1);
    const baseW = Math.round((phone ? 6 : 8) * Math.max(1, LHc.scale * 0.9));
    const topW = Math.round((phone ? 4 : 5) * Math.max(1, LHc.scale * 0.9));
    const lit = this.nf > 0.4;
    for (let j = 0; j < H; j++) {
      const wdt = Math.round(baseW + ((topW - baseW) * j) / H);
      const x0 = lx - Math.floor(wdt / 2);
      for (let i = 0; i < wdt; i++) {
        const q = -(((i + 0.5) / wdt) * 2 - 1) * ls;
        let c: RGB;
        if (j < 3) c = (i + j * 2) % 4 === 0 ? night('#6e6a66') : night('#9a958c');
        else c = Math.floor((j - 3) / 5) % 2 === 0 ? night('#f1ece0') : night('#c4402c');
        P(x0 + i, ly - j, shadeCol(c, q));
      }
      // fenêtres étroites
      if (j === Math.round(H * 0.35) || j === Math.round(H * 0.68)) P(lx, ly - j, lit ? hex('#ffcf6a') : night('#2a3346'), 1, 2);
    }
    // porte cintrée et marche
    P(lx - 1, ly - 6, night('#4a3020'), 2, 3);
    P(lx - 1, ly - 7, night('#2a1a12'), 2, 1);
    P(lx - 2, ly, night('#8a857c'), 4, 1);
    // balcon et garde-corps
    const yG = ly - H;
    P(lx - Math.floor(topW / 2) - 2, yG, night('#262833'), topW + 4, 1);
    for (let i = 0; i < topW + 4; i += 2) P(lx - Math.floor(topW / 2) - 2 + i, yG - 1, night('#33363f'));
    P(lx - Math.floor(topW / 2) - 2, yG - 2, night('#33363f'), topW + 4, 1);
    // lanterne vitrée
    const lw = topW - 1;
    const lx0 = lx - Math.floor(lw / 2);
    for (let j = 1; j <= 4; j++)
      for (let i = 0; i < lw; i++) {
        const frame = i === 0 || i === lw - 1;
        const c = frame ? night('#22242c') : lit ? (j === 2 || j === 3 ? hex('#fff6d0') : hex('#ffd77a')) : mix(p.skyMid, hex('#ffffff'), i === 1 && j === 2 ? 0.7 : 0.25);
        P(lx0 + i, yG - 2 - j, c);
      }
    // dôme, épi et girouette
    P(lx0 - 1, yG - 7, shadeCol(night('#a33a2a'), 0), lw + 2, 1);
    P(lx0, yG - 8, night('#8a2e22'), lw, 1);
    P(lx0 + 1, yG - 9, night('#6e2418'), Math.max(1, lw - 2), 1);
    P(lx, yG - 11, night('#22242c'), 1, 2);
    P(lx - 1, yG - 12, night('#22242c'), 3, 1);
    this.props.lighthouse = { x: lx, y: yG - 4 };

    if (cfg.keeper) {
    // maison du gardien : murs chaulés, toit d'ardoise, cheminée, volets
    const hw = phone ? 11 : 15;
    const hcx = lx - Math.round((phone ? 12 : 17) * ls);
    const hx0 = hcx - Math.floor(hw / 2);
    let hb = bY;
    for (let i = 0; i < hw; i++) hb = Math.min(hb, top[Math.max(0, Math.min(islW - 1, hx0 + i - islX))]);
    hb += 1;
    for (let i = 0; i < hw; i++) {
      const g = top[Math.max(0, Math.min(islW - 1, hx0 + i - islX))];
      for (let y = hb; y <= g + 1; y++) P(hx0 + i, y, night((i + y) % 3 ? '#7c776e' : '#5e5a54'));
    }
    const wh = phone ? 5 : 7;
    for (let j = 0; j < wh; j++)
      for (let i = 0; i < hw; i++) {
        const q = -(((i + 0.5) / hw) * 2 - 1) * ls;
        const corner = i === 0 || i === hw - 1;
        P(hx0 + i, hb - 1 - j, shadeCol(night(corner ? '#b9b2a4' : (i * 3 + j) % 11 === 0 ? '#ddd5c6' : '#ece6da'), q * 0.8));
      }
    P(hx0, hb - wh, mix(night('#ece6da'), hex('#05070c'), 0.35), hw, 1); // ombre du toit
    const rh2 = phone ? 4 : 6;
    for (let j = 0; j < rh2; j++) {
      const w2 = hw + 2 - j * 2;
      for (let i = 0; i < w2; i++) {
        const xx = hx0 - 1 + j + i;
        const tile = (i + (j % 2)) % 3 === 0;
        const q = -(((i + 0.5) / w2) * 2 - 1) * ls;
        P(xx, hb - wh - 1 - j, shadeCol(night(j === rh2 - 1 ? '#3a3f4c' : tile ? '#3e4452' : '#55607a'), q));
      }
    }
    // cheminée
    const chx = hx0 + (ls > 0 ? hw - 4 : 2);
    P(chx, hb - wh - rh2 - 2, night('#7c776e'), 2, 4);
    P(chx - 1, hb - wh - rh2 - 3, night('#5e5a54'), 4, 1);
    this.props.ichim = { x: chx + 1, y: hb - wh - rh2 - 4 };
    // porte, fenêtres à volets bleus
    const doorX = hx0 + Math.floor(hw / 2) - 1;
    P(doorX, hb - 4, night('#3e6a8a'), 2, 4);
    P(doorX, hb - 5, night('#2a2a30'), 2, 1);
    for (const wx of [hx0 + 2, hx0 + hw - 4]) {
      P(wx - 1, hb - wh + 2, night('#2f6a8a'), 1, 2);
      P(wx + 2, hb - wh + 2, night('#2f6a8a'), 1, 2);
      P(wx, hb - wh + 2, lit ? hex('#ffcf6a') : night('#33405a'), 2, 2);
      if (!lit) P(wx, hb - wh + 2, mix(p.skyMid, hex('#ffffff'), 0.4));
      P(wx - 1, hb - wh + 4, night('#8a857c'), 4, 1);
    }
    // sentier vers le phare
    const pa = Math.min(hcx, lx);
    const pb = Math.max(hcx, lx);
    for (let x = pa; x <= pb; x++) {
      const g = top[Math.max(0, Math.min(islW - 1, x - islX))];
      if (x % 3 !== 0) P(x, g, night('#a8956e'));
    }
    // petite clôture du jardin
    for (let i = 0; i < 8; i++) {
      const xx = hx0 - ls * (2 + i);
      const g = top[Math.max(0, Math.min(islW - 1, xx - islX))];
      if (i % 2 === 0) P(xx, g - 3, night('#6a4a30'), 1, 3);
      P(xx, g - 2, night('#7c5838'));
    }

    }
      this.beamLayer = 'isl';
      if (this.opts.side === 'est') {
        const ph = places.find((q) => q.id === 'phare');
        if (ph) this.placePts.push({ id: 'phare', x: lx, y: ly });
      }
    }
    // ponton de bois et barque à l'extrémité ouest
    this.props.pier = { x: -999, y: 0 };
    if (cfg.pierLeft) {
    let firstI = 0;
    while (firstI < islW && top[firstI] > bY) firstI++;
    const pierX1 = islX + firstI + 3;
    const pierX0 = pierX1 - (phone ? 16 : 26);
    for (let x = pierX0; x <= pierX1; x++) {
      P(x, bY - 1, night(x % 3 === 0 ? '#5c4028' : '#8a6440'));
      P(x, bY, night('#4a3220'));
      if ((x - pierX0) % 6 === 0) P(x, bY + 1, night('#3a2618'), 1, 3);
    }
    P(pierX0 + 2, bY - 4, night('#4a3220'), 1, 3);
    this.props.pier = { x: pierX0 - 9, y: bY };
    }
    let pk = 0;
    for (let i = 0; i < islW; i++) if (top[i] < top[pk]) pk = i;
    this.peak = { x: islX + pk, y: top[pk] };
    this.shore = { x0: Math.max(0, islX), x1: Math.min(W, islX + islW) };
    this.topArr = top;
    this.islX0 = islX;
    // moutons dans les prés dégagés
    this.sheep = [];
    const sr = mulberry32(77);
    const sheepR = cfg.sheep ?? [0, 0];
    for (let tries = 0; tries < 400 && cfg.sheep && this.sheep.length < (phone ? 4 : 8); tries++) {
      const i = Math.floor(islW * (sheepR[0] + sr() * (sheepR[1] - sheepR[0])));
      if (rockAt(islX + i, top[i] + 1, i) > 0.3 || top[i] > bY - 6) continue;
      if (trees.some((t) => Math.abs(t.x - (islX + i)) < 3 && Math.abs(t.y - top[i]) < 6)) continue;
      this.sheep.push({ hx: islX + i, x: islX + i, t: sr() * 10, dir: sr() < 0.5 ? 1 : -1 });
    }
    // lieux visibles de ce côté
    for (const pl of places) {
      if (pl.id === 'phare') continue;
      const i = Math.round(pl.u * (islW - 1));
      const x = islX + i;
      const g = pl.id === 'grotte' ? bY : top[i];
      this.drawMiniPlace(k, pl.id, x, g);
      this.placePts.push({ id: pl.id, x, y: g });
    }
    this.islL = isl;

  }

  /** La station d'Iris vue de près. */
  private buildStation(f: Ctx, r: Rng) {
    const p = this.pal;
    const W = this.LW + 2 * M;
    const { wY } = this;
    const phone = this.opts.layout === 'phone';
    const ground = this.groundStrip(f, 'grass', r);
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
    this.props.lanterns = [];
    const cab = this.drawCabin(f, X(L.cabin), G(X(L.cabin)), cabSc);
    this.props.cabin = cab;
    this.props.chimney = { x: cab.x + Math.round(cab.w * 0.72) + 1, y: cab.y - Math.round(12 * cabSc * 0.95) - 1 };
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

  }

  // --- éléments du décor -----------------------------------------------------------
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
    // --- détails : nœuds du bois, gouttière, mousse du toit, volets, rideaux, perron, lampe, antenne, bois, tonneau
    const knot = mulberry32(8);
    f.fillStyle = css(mix(p.woodDark, hex('#05070c'), 0.2));
    for (let i = 0; i < w; i += 1) if (knot() < 0.08) f.fillRect(x0 + i, y0 + 3 + Math.floor(knot() * (h - 7)), 1, 1);
    f.fillStyle = css(mix(p.stoneDark, hex('#05070c'), 0.2));
    f.fillRect(x0 - 2, y0, w + 4, 1);
    f.fillRect(this.ls > 0 ? x0 + w + 1 : x0 - 2, y0, 1, h - 2);
    for (let i = -Math.round(w / 2); i <= Math.round(w / 2); i++)
      if (knot() < 0.22) {
        const j = rh - 2 - Math.floor(knot() * 3);
        const half = Math.round(((j + 1) / rh) * (w / 2 + 3));
        if (Math.abs(i) > half) continue;
        f.fillStyle = css(knot() < 0.5 ? p.leaf : p.leafDark);
        f.fillRect(x + i, y0 - rh + j + 1, 1 + Math.floor(knot() * 2), 1);
      }
    // volets et rideaux
    f.fillStyle = css(mix(hex('#2f7a78'), hex('#0b1222'), p.darken));
    f.fillRect(wx - 3, wy, 2, wh);
    f.fillRect(wx + ww + 1, wy, 2, wh);
    f.fillStyle = css(mix(hex('#1f5856'), hex('#0b1222'), p.darken));
    for (let j = 1; j < wh; j += 2) {
      f.fillRect(wx - 3, wy + j, 2, 1);
      f.fillRect(wx + ww + 1, wy + j, 2, 1);
    }
    f.fillStyle = lit ? 'rgba(255,214,150,0.9)' : css(mix(hex('#e8dcc8'), hex('#0b1222'), p.darken));
    f.fillRect(wx + 1, wy + 1, 1, 2);
    f.fillRect(wx + ww - 2, wy + 1, 1, 2);
    // perron de pierre
    f.fillStyle = css(p.stone);
    f.fillRect(dx - 2, gy - 3, 10, 1);
    f.fillStyle = css(p.stoneLight);
    f.fillRect(dx - 1, gy - 2, 8, 1);
    f.fillStyle = css(p.stoneDark);
    f.fillRect(dx - 2, gy - 1, 10, 1);
    // lampe murale près de la porte
    const lampX = dx + 8;
    const lampY = gy - 3 - dh + 1;
    f.fillStyle = css(p.woodDark);
    f.fillRect(lampX, lampY, 2, 1);
    f.fillStyle = lit ? '#ffd36a' : css(mix(hex('#c8b890'), hex('#0b1222'), p.darken));
    f.fillRect(lampX + 1, lampY + 1, 1, 2);
    this.props.lanterns.push({ x: lampX + 1, y: lampY - 1 });
    // antenne de la station d'Iris sur le toit
    const ax = x0 + Math.round(w * (this.ls > 0 ? 0.3 : 0.7));
    const ay = y0 - Math.round(rh * 0.55);
    f.fillStyle = css(mix(hex('#8a8e96'), hex('#0b1222'), p.darken));
    f.fillRect(ax, ay - 16, 1, 16);
    f.fillRect(ax - 2, ay - 12, 5, 1);
    f.fillRect(ax - 1, ay - 8, 3, 1);
    f.fillStyle = css(mix(hex('#d8dce2'), hex('#0b1222'), p.darken));
    f.fillRect(ax + 2, ay - 5, 3, 1);
    f.fillRect(ax + 3, ay - 6, 2, 1);
    f.fillRect(ax + 4, ay - 7, 1, 1);
    this.props.antenna = { x: ax, y: ay - 17 };
    // tas de bois sur le côté
    const wpx = this.ls > 0 ? x0 + w + 3 : x0 - 13;
    const N = (h: string) => css(mix(hex(h), hex('#0b1222'), p.darken));
    for (let row = 0; row < 3; row++)
      for (let i = 0; i < 3 - (row === 2 ? 1 : 0); i++) {
        const lx2 = wpx + i * 4 + (row % 2) * 2;
        const ly2 = gy - 4 - row * 3;
        // bûche vue de bout : écorce sombre, bois clair, cerne
        f.fillStyle = N('#4a2e1a');
        f.fillRect(lx2, ly2, 4, 4);
        f.fillStyle = N('#d8aa6c');
        f.fillRect(lx2 + 1, ly2, 2, 1);
        f.fillRect(lx2, ly2 + 1, 4, 2);
        f.fillRect(lx2 + 1, ly2 + 3, 2, 1);
        f.fillStyle = N('#a87444');
        f.fillRect(lx2 + 1, ly2 + 1, 2, 2);
        f.fillStyle = N('#d8aa6c');
        f.fillRect(lx2 + 1 + (i % 2), ly2 + 1 + (row % 2), 1, 1);
      }
    // encadrement et poignée de la porte
    f.fillStyle = css(mix(p.wood, this.tint, 0.25));
    f.fillRect(dx - 1, gy - 4 - dh, 1, dh + 1);
    f.fillRect(dx + 6, gy - 4 - dh, 1, dh + 1);
    f.fillRect(dx - 1, gy - 4 - dh, 8, 1);
    f.fillStyle = css(mix(p.woodDark, hex('#05070c'), 0.3));
    f.fillRect(dx + 1, gy - 2 - dh, 1, dh - 2);
    f.fillRect(dx + 3, gy - 2 - dh, 1, dh - 2);
    f.fillStyle = N('#e8c060');
    f.fillRect(dx + 4, gy - 3 - Math.round(dh / 2), 1, 1);
    // tonneau à eau de pluie
    const bx2 = this.ls > 0 ? x0 - 7 : x0 + w + 2;
    for (let j = 0; j < 7; j++)
      for (let i = 0; i < 5; i++) {
        const band = j === 1 || j === 5;
        const q = this.ls > 0 ? i : 4 - i;
        f.fillStyle = css(band ? mix(hex('#4a4a52'), hex('#0b1222'), p.darken) : q === 0 ? mix(p.wood, this.tint, 0.2) : q >= 3 ? p.woodDark : p.wood);
        f.fillRect(bx2 + i, gy - 7 + j, 1, 1);
      }
    f.fillStyle = css(mix(p.sea, p.seaDeep, 0.3));
    f.fillRect(bx2 + 1, gy - 7, 3, 1);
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

  // ===========================================================================
  // Voilier, lieux vus du large, lieux vus de près
  // ===========================================================================

  /** Couleur assombrie selon l'heure (pour les teintes fixes : peintures, bois, chaux). */
  private nightCol(c: string | RGB): RGB {
    return mix(typeof c === 'string' ? hex(c) : c, hex('#0b1222'), Math.min(0.75, this.pal.darken * 1.35));
  }

  /** Voilier en pixel art, dessiné à n'importe quelle échelle (s = 1 : coque de 26 px). */
  private drawSailboat(b: Ctx, x: number, y: number, s: number, dir: number, t: number) {
    const N = (h: string) => css(this.nightCol(h));
    const L = Math.max(6, Math.round(26 * s));
    const hh = Math.max(2, Math.round(5 * s));
    const mastH = Math.max(6, Math.round(32 * s));
    const bob = Math.sin(t * 1.6) * 1.2 * s;
    y = Math.round(y + bob);
    x = Math.round(x);
    // ombre et clapot sous la coque
    b.fillStyle = 'rgba(8,14,30,0.35)';
    b.fillRect(x - Math.round(L / 2) + 1, y + 1, L - 2, 1);
    for (let j = 0; j < hh; j++) {
      const rake = j / hh;
      const left = Math.round(x - L / 2 + (dir > 0 ? rake * 2 * s + j * 0.4 : j * 1.6 * s + rake * 3));
      const right = Math.round(x + L / 2 - (dir > 0 ? j * 1.6 * s + rake * 3 : rake * 2 * s + j * 0.4));
      b.fillStyle = j === 0 ? N('#efe6d2') : j === 1 ? N('#a8402e') : N(j % 2 ? '#2e4a6e' : '#27405e');
      b.fillRect(left, y - hh + j, Math.max(1, right - left), 1);
    }
    const mx = Math.round(x - dir * L * 0.06);
    const top = y - hh - mastH;
    b.fillStyle = N('#5a3a22');
    b.fillRect(mx, top, 1, mastH);
    // grand-voile (vers la poupe) qui se gonfle doucement
    const belly = Math.sin(t * 0.9) * 0.6;
    const mainW = L * 0.46;
    for (let j = 1; j < mastH - 2; j++) {
      const w = Math.round((j / mastH) * mainW + Math.sin((j / mastH) * Math.PI) * (1.2 + belly) * s * 2);
      if (w <= 0) continue;
      const lit = this.ls * -dir > 0;
      b.fillStyle = N(j % 7 === 0 ? '#d8cfbc' : lit ? '#fbf5e6' : '#e6dcc6');
      b.fillRect(dir > 0 ? mx - w : mx + 1, top + j, w, 1);
    }
    b.fillStyle = N('#5a3a22');
    b.fillRect(dir > 0 ? mx - Math.round(mainW) : mx, top + mastH - 2, Math.round(mainW) + 1, 1);
    // foc (vers la proue)
    const jibW = L * 0.34;
    for (let j = 3; j < mastH - 3; j++) {
      const w = Math.round(((j - 3) / (mastH - 6)) * jibW);
      if (w <= 0) continue;
      b.fillStyle = N('#d9cfba');
      b.fillRect(dir > 0 ? mx + 1 : mx - w, top + j, w, 1);
    }
    // flamme en tête de mât
    const fl = Math.max(2, Math.round(4 * s));
    for (let i = 0; i < fl; i++) {
      b.fillStyle = N('#e0503a');
      b.fillRect(mx - dir * (i + 1), top + Math.round(Math.sin(t * 6 - i) * 0.6), 1, 1);
    }
  }

  /** Lieux vus de loin, posés sur le rivage de l'île. */
  private drawMiniPlace(k: Ctx, id: PlaceId, x: number, g: number) {
    const N = (h: string) => css(this.nightCol(h));
    const P = (xx: number, yy: number, c: string, w = 1, h = 1) => {
      k.fillStyle = c;
      k.fillRect(xx, yy, w, h);
    };
    const lit = this.nf > 0.4;
    if (id === 'station') {
      // grand arbre
      for (let dy = -5; dy <= 5; dy++)
        for (let dx = -5; dx <= 5; dx++) {
          if (dx * dx + dy * dy > 26) continue;
          const l = -dx * this.ls - dy;
          P(x - 15 + dx, g - 11 + dy, N(l > 3 ? '#7aa84a' : l > -2 ? '#4a7a36' : '#2e5a2a'));
        }
      P(x - 15, g - 6, N('#5a3a22'), 2, 6);
      // cabane : murs, toit, fenêtre, porte
      for (let i = 0; i < 11; i++) P(x - 5 + i, g - 7, N(i % 3 === 0 ? '#5a3e28' : '#7a5636'), 1, 7);
      P(this.ls > 0 ? x + 4 : x - 5, g - 7, N('#4a3220'), 2, 7);
      for (let j = 0; j < 5; j++) P(x - 7 + j, g - 8 - j, N(j % 2 ? '#7a3e30' : '#8c4a3a'), 15 - j * 2, 1);
      P(x + 3, g - 12, N('#6e6a66'), 2, 3);
      P(x + 1, g - 5, lit ? '#aeeaff' : N('#33405a'), 2, 2);
      P(x - 3, g - 4, N('#3a2618'), 2, 4);
      // drapeau et lanternes
      P(x + 10, g - 12, N('#3a2618'), 1, 12);
      P(x + 11, g - 12 + (Math.floor(this.t * 2) % 2), N('#1f6a6a'), 3, 2);
      for (const lx of [x - 8, x + 15]) {
        P(lx, g - 6, N('#3a2618'), 1, 6);
        P(lx, g - 7, lit ? '#ffcf6a' : N('#5a5048'), 1, 1);
        this.glows.push({ x: lx, y: g - 7, r: 8, rgb: '255,170,80', a: 0.5, layer: 'isl', always: false });
      }
      if (lit) this.glows.push({ x: x + 2, y: g - 4, r: 8, rgb: '140,215,255', a: 0.35, layer: 'isl', always: false });
      if (this.props.ichim.x < -900) this.props.ichim = { x: x + 4, y: g - 14 };
    } else if (id === 'ponton') {
      P(x + 3, g - 5, N('#6a7888'), 7, 5);
      P(x + 2, g - 6, N('#3a3f4c'), 9, 1);
      P(x + 5, g - 3, lit ? '#ffcf6a' : N('#2a3346'), 1, 1);
      for (let i = 0; i < 4; i++) P(x + 11 + i, g - 4 + (i % 2), N('#c8c0a8'));
      for (let xx = x - 24; xx <= x + 2; xx++) {
        P(xx, this.bY - 1, N(xx % 3 === 0 ? '#5c4028' : '#8a6440'));
        if ((xx - x) % 6 === 0) P(xx, this.bY, N('#3a2618'), 1, 3);
      }
      this.props.pier = { x: x - 34, y: this.bY };
    } else if (id === 'menhirs') {
      const hs = [4, 6, 5, 7, 4, 5];
      hs.forEach((h, i) => {
        const sx = x - 12 + i * 5;
        P(sx, g - h, N(this.ls > 0 ? '#c8c2b4' : '#8a857c'), 1, h);
        P(sx + 1, g - h, N(this.ls > 0 ? '#8a857c' : '#c8c2b4'), 1, h);
        if (lit && i % 2 === 0) {
          P(sx, g - h + 2, '#7ef0e0', 1, 1);
          this.glows.push({ x: sx, y: g - h + 2, r: 5, rgb: '126,240,224', a: 0.45, layer: 'isl', always: false });
        }
      });
    } else if (id === 'grotte') {
      for (let dy = 0; dy < 6; dy++) {
        const w = Math.round(4 * Math.sqrt(1 - ((5 - dy) / 6) ** 2));
        P(x - w, g - 6 + dy, dy < 2 ? '#0a0e1a' : '#121a2c', w * 2 + 1, 1);
      }
      P(x - 1, g - 2, '#5fe0d0', 1, 1);
      P(x + 2, g - 1, '#b090ff', 1, 1);
      this.glows.push({ x, y: g - 3, r: 9, rgb: '95,224,208', a: 0.5, layer: 'isl', always: true });
    }
  }

  /** Mer et horizon vus depuis un lieu de l'île (plus d'île devant soi). */
  private buildCloseSea() {
    const p = this.pal;
    const W = this.LW + 2 * M;
    const { LH, hY, gY } = this;
    const isl = document.createElement('canvas');
    isl.width = W;
    isl.height = LH;
    const k = isl.getContext('2d')!;
    for (let y = hY; y < LH; y++) {
      const t = (y - hY) / (gY - hY);
      for (let x = 0; x < W; x++) {
        const q = Math.floor(Math.min(1, t) * 6 + dith(x, y)) / 6;
        k.fillStyle = css(mix(mix(p.skyBot, p.sea, 0.55), p.seaDeep, Math.min(1, q)));
        k.fillRect(x, y, 1, 1);
      }
    }
    this.islL = isl;
    this.topArr = [];
    this.shore = { x0: 0, x1: 0 };
    this.sheep = [];
    this.props.pier = { x: -999, y: 0 };
    this.peak = { x: Math.round(this.LW * 0.62), y: hY + 2 };
  }

  /** Sol d'un lieu vu de près : herbe et terre, sable, ou roche. Renvoie la hauteur du sol par colonne. */
  private groundStrip(f: Ctx, kind: 'grass' | 'sand' | 'rock', r: Rng): number[] {
    f.save();
    f.setTransform(1, 0, 0, 1, 0, 0);
    const ground = this.groundStripFull(f, kind, r);
    f.restore();
    this.groundFull = ground;
    return ground.slice(this.ext);
  }

  private groundStripFull(f: Ctx, kind: 'grass' | 'sand' | 'rock', r: Rng): number[] {
    const p = this.pal;
    const W = this.fgW || this.LW + 2 * M;
    const { gY, wY } = this;
    const gn = makeNoise2D(4242 + kind.length);
    const ground: number[] = [];
    const amp = kind === 'rock' ? 8 : kind === 'sand' ? 5 : 3;
    for (let x = 0; x < W; x++) ground.push(gY + Math.round((fbm(gn, x * (kind === 'rock' ? 0.07 : 0.04), 0.5, 3) - 0.5) * amp));
    const LX = -this.ls * 0.62;
    for (let x = 0; x < W; x++) {
      const soil = ground[x] + 4 + Math.round(fbm(gn, x * 0.08, 4.4, 2) * 4);
      for (let y = ground[x]; y < wY; y++) {
        let c: RGB;
        if (kind === 'rock') {
          const sl = (ground[Math.min(W - 1, x + 2)] - ground[Math.max(0, x - 2)]) / 4;
          c = this.rockCol(x + 500, y, clamp(sl, -1, 1), y - ground[x] < 2 ? -1 : -0.3, LX, -0.78, this.tint);
          if (wY - y < 4) c = mix(c, p.seaDeep, 0.45);
          if (wY - y < 6 && h2(x, y, 4) < 0.15) c = mix(p.leafDark, p.seaDeep, 0.3); // algues
        } else if (kind === 'grass' && y < soil) {
          const t = (y - ground[x]) / (soil - ground[x]);
          c = t + dith(x, y) * 0.35 > 0.55 ? p.dirtDark : p.dirt;
          if (y === soil - 1) c = mix(p.dirtDark, hex('#05070c'), 0.3);
        } else {
          const g = h2(x, y, 3);
          const top = kind === 'sand' ? ground[x] : soil;
          const wet = (y - top) / (wY - top);
          c = g > 0.9 ? p.sandLight : g < 0.08 ? mix(p.sand, p.sandDark, 0.7) : p.sand;
          if (kind === 'sand' && y - top < 2) c = mix(c, p.sandLight, 0.4);
          if (kind === 'grass' && y - soil < 2) c = mix(c, p.sandDark, 0.55);
          if (wet + dith(x, y) * 0.2 > 0.72) c = mix(c, p.sandDark, 0.75);
          if (wet > 0.9) c = mix(p.sandDark, p.seaDeep, 0.3);
        }
        f.fillStyle = css(c);
        f.fillRect(x, y, 1, 1);
      }
      if (kind !== 'rock' && h2(x, 7, 7) < 0.02) {
        f.fillStyle = css(mix(hex('#f4e8e0'), p.sandDark, p.darken));
        f.fillRect(x, soil + 3 + Math.floor(h2(x, 8, 8) * Math.max(1, wY - soil - 6)), 2, 1);
      }
    }
    if (kind === 'grass') {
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
    } else if (kind === 'sand') {
      // oyats : touffes d'herbe des dunes
      for (let i = 0; i < W / 16; i++) {
        const x = Math.floor(r() * W);
        const gy = ground[x];
        const n = 3 + Math.floor(r() * 4);
        for (let j = 0; j < n; j++) {
          const h = 3 + Math.floor(r() * 5);
          const lean = r() < 0.5 ? -1 : 1;
          for (let y = 0; y < h; y++) {
            f.fillStyle = css(y > h - 2 ? p.grassLight : j % 2 ? p.grass : mix(p.grass, p.sand, 0.3));
            f.fillRect(x + j - 2 + (y > h / 2 ? lean : 0), gy - y, 1, 1);
          }
        }
      }
    } else {
      // flaques entre les rochers
      for (let i = 0; i < W / 70; i++) {
        const x = Math.floor(r() * W);
        const w = 6 + Math.floor(r() * 8);
        const y = ground[x] + 3;
        f.fillStyle = css(mix(p.sea, p.skyMid, 0.35));
        f.fillRect(x, y, w, 1);
        f.fillStyle = css(mix(p.seaDeep, p.sea, 0.5));
        f.fillRect(x + 1, y + 1, w - 2, 1);
        f.fillStyle = css(p.seaLight, 0.8);
        f.fillRect(x + 2, y, 2, 1);
      }
    }
    return ground;
  }

  /** Construit le premier plan d'un lieu vu de près. */
  private buildPlace(id: PlaceId, r: Rng): HTMLCanvasElement {
    const W = this.LW + 2 * M;
    const along = ALONG_SHORE.includes(id);
    this.ext = along ? Math.round(this.LW * (this.opts.layout === 'phone' ? 1.2 : 0.9)) : 0;
    this.fgW = W + 2 * this.ext;
    const fg = document.createElement('canvas');
    fg.width = this.fgW;
    fg.height = this.LH;
    const f = fg.getContext('2d')!;
    f.translate(this.ext, 0);
    this.props.lanterns = [];
    this.props.cabin = { x: 0, y: 0, w: 0, h: 0 };
    this.props.chimney = { x: -999, y: 0 };
    this.props.flag = { x: 0, y: 0 };
    this.props.mushrooms = [];
    this.props.treeX = -999;
    this.props.antenna = { x: -999, y: 0 };
    this.props.lighthouse = { x: -999, y: 0 };
    this.beamLayer = null;
    this.closeBoat = { x: Math.round(M + this.LW * 0.36), y: this.wY + 10 };
    if (id === 'station') this.buildStation(f, r);
    else if (id === 'phare') this.buildPhare(f, r);
    else if (id === 'ponton') this.buildPonton(f, r);
    else if (id === 'menhirs') this.buildMenhirs(f, r);
    else this.buildGrotte(f, r);
    f.setTransform(1, 0, 0, 1, 0, 0);
    if (along) this.decorateBanks(f, id, r);
    this.boatX = this.closeBoat.x + this.ext;
    this.boatTarget = this.boatX;
    this.camX = this.ext;
    this.limits = along ? [70, this.fgW - 70] : [this.boatX, this.boatX];
    return fg;
  }

  /** Les berges de part et d'autre du lieu, jusqu'aux pointes rocheuses qui ferment la baie. */
  private decorateBanks(f: Ctx, id: PlaceId, r: Rng) {
    const p = this.pal;
    const g = this.groundFull;
    const G = (x: number) => g[Math.max(0, Math.min(g.length - 1, x))];
    const W = this.LW + 2 * M;
    const segs: [number, number][] = [
      [40, this.ext - 10],
      [this.ext + W + 10, this.fgW - 40],
    ];
    const N = (h: string) => css(this.nightCol(h));
    for (const [a, b] of segs) {
      const span = b - a;
      if (id === 'station') {
        for (let i = 0; i < 2; i++) {
          const x = Math.round(a + span * (0.25 + i * 0.45) + (r() - 0.5) * 20);
          this.castShadow(f, x - 4, 8, 60, G);
          this.drawTree(f, x, G(x), 0.75 + r() * 0.35, r);
        }
        for (let i = 0; i < span / 22; i++) {
          const x = Math.round(a + r() * span);
          this.drawBush(f, x, G(x), r);
        }
        // banc de bois tourné vers la mer
        const bx = Math.round(a + span * 0.55);
        f.fillStyle = N('#7c5838');
        f.fillRect(bx, G(bx) - 6, 14, 2);
        f.fillRect(bx, G(bx) - 10, 14, 2);
        f.fillStyle = N('#553a26');
        f.fillRect(bx + 1, G(bx) - 4, 1, 4);
        f.fillRect(bx + 12, G(bx) - 4, 1, 4);
        f.fillRect(bx + 1, G(bx) - 10, 1, 4);
        f.fillRect(bx + 12, G(bx) - 10, 1, 4);
      } else if (id === 'ponton') {
        for (let i = 0; i < span / 60; i++) {
          // bois flotté
          const x = Math.round(a + r() * span);
          const len = 12 + Math.floor(r() * 16);
          for (let j = 0; j < len; j++) {
            f.fillStyle = N(j % 5 === 0 ? '#8a7a64' : '#b8a88c');
            f.fillRect(x + j, G(x + j) + 2 + Math.round(Math.sin(j * 0.3)), 1, 2);
          }
        }
        for (let i = 0; i < 2; i++) {
          // casiers à crabes empilés
          const x = Math.round(a + span * (0.3 + i * 0.4));
          for (let k = 0; k < 2; k++) {
            f.fillStyle = N('#5a4a3a');
            f.fillRect(x + k * 3, G(x) - 6 - k * 5, 9, 5);
            f.fillStyle = N('#a89a80');
            for (let q = 1; q < 9; q += 2) f.fillRect(x + k * 3 + q, G(x) - 5 - k * 5, 1, 3);
          }
        }
        // ganivelle (barrière de dune)
        const fx0 = Math.round(a + span * 0.1);
        for (let x = fx0; x < fx0 + 50; x++) if (x % 3 === 0) {
          f.fillStyle = N('#9a8060');
          f.fillRect(x, G(x) - 7, 1, 7);
        }
      } else {
        for (let i = 0; i < span / 40; i++) {
          const x = Math.round(a + r() * span);
          this.drawBoulder(f, x, this.wY - (r() < 0.5 ? 0 : 3), 5 + Math.floor(r() * 9), 4 + Math.floor(r() * 7));
        }
      }
    }
    // pointes rocheuses qui ferment la baie à gauche et à droite
    const LX = -this.ls * 0.62;
    for (const side of [-1, 1]) {
      const w = 60;
      for (let i = 0; i < w; i++) {
        const x = side < 0 ? i : this.fgW - 1 - i;
        const u = i / w;
        const h = Math.round(80 * Math.pow(1 - u, 0.8) * (0.85 + 0.3 * h2(x, 1, 3)));
        for (let y = G(x) - h; y < this.wY; y++) {
          const depth = (y - (G(x) - h)) / Math.max(1, this.wY - G(x) + h);
          let c = this.rockCol(x + 3000, y, -side * (0.5 + u), -0.4 - (1 - depth) * 0.4, LX, -0.78, this.tint);
          if (y - (G(x) - h) < 2) c = mix(c, p.grass, 0.6);
          if (depth > 0.8) c = mix(c, p.seaDeep, 0.4);
          f.fillStyle = css(c);
          f.fillRect(x, y, 1, 1);
        }
      }
    }
    this.splashSpots.push(30 - this.ext, this.fgW - 30 - this.ext);
  }

  /** Longer la berge : le bateau glisse vers la gauche ou la droite (dans les limites de la baie). */
  nudge(dir: -1 | 1) {
    if (!this.canSail()) return;
    this.boatTarget = clamp(this.boatX + dir * this.LW * 0.55, this.limits[0], this.limits[1]);
  }
  canSail() {
    return !!this.opts.place && ALONG_SHORE.includes(this.opts.place) && this.ext > 0;
  }

  private buildPhare(f: Ctx, r: Rng) {
    const p = this.pal;
    const phone = this.opts.layout === 'phone';
    const ground = this.groundStrip(f, 'rock', r);
    const X = (fx: number) => Math.round(M + fx * this.LW);
    const G = (x: number) => ground[Math.max(0, Math.min(ground.length - 1, x))];
    const N = (h: string) => this.nightCol(h);
    const lit = this.nf > 0.4;
    const ls = this.ls;
    const tint = this.tint;
    const shade = (c: RGB, q: number) => (q > 0.55 ? mix(c, tint, 0.3) : q > 0.2 ? c : q > -0.35 ? mix(c, hex('#0b0e1c'), 0.18) : mix(c, hex('#0b0e1c'), 0.42));
    // --- la tour
    const cx = X(phone ? 0.7 : 0.72);
    let gb = this.LH;
    for (let i = -16; i <= 16; i++) gb = Math.min(gb, G(cx + i));
    gb += 2;
    const H = Math.round(this.LH * (phone ? 0.5 : 0.6));
    const bw = phone ? 24 : 34;
    const tw = phone ? 16 : 22;
    this.castShadow(f, cx - bw / 2, bw, H, G);
    for (let j = 0; j < H; j++) {
      const w = Math.round(bw + ((tw - bw) * j) / H);
      const x0 = cx - Math.floor(w / 2);
      const y = gb - j;
      for (let i = 0; i < w; i++) {
        const q = -(((i + 0.5) / w) * 2 - 1) * ls;
        let c: RGB;
        if (j < 10) c = (Math.floor(i / 5) + Math.floor(j / 3)) % 2 === 0 && j % 3 !== 0 ? N('#8e8980') : N(j % 3 === 0 ? '#5e5a54' : '#a29d94');
        else c = Math.floor((j - 10) / 22) % 2 === 0 ? N('#f2ede2') : N('#c4402c');
        if (j >= 10 && (j - 10) % 22 === 0) c = mix(c, hex('#0b0e1c'), 0.25);
        let col = shade(c, q + (dith(i, j) - 0.5) * 0.15);
        if (q > 0.7 && q < 0.85) col = mix(col, hex('#ffffff'), 0.18); // reflet
        f.fillStyle = css(col);
        f.fillRect(x0 + i, y, 1, 1);
      }
    }
    // porte cintrée et marches
    const dw = phone ? 6 : 8;
    const dh = phone ? 11 : 15;
    for (let j = 0; j < dh; j++)
      for (let i = 0; i < dw; i++) {
        const arch = j > dh - 3 && (i === 0 || i === dw - 1);
        if (arch) continue;
        f.fillStyle = css(i === 0 || i === dw - 1 || j === dh - 1 ? N('#2a1a12') : i % 2 ? N('#5a3a22') : N('#4a2e1a'));
        f.fillRect(cx - dw / 2 + i, gb - 10 - j + 9, 1, 1);
      }
    f.fillStyle = css(N('#e8c060'));
    f.fillRect(cx + dw / 2 - 2, gb - 6, 1, 1);
    f.fillStyle = css(N('#8a857c'));
    f.fillRect(cx - dw / 2 - 3, gb + 1, dw + 6, 2);
    // fenêtres
    for (const fr of [0.32, 0.55, 0.78]) {
      const wy = gb - Math.round(H * fr);
      f.fillStyle = css(N('#22242c'));
      f.fillRect(cx - 2, wy - 6, 4, 7);
      f.fillStyle = lit ? '#ffcf6a' : css(mix(p.skyMid, hex('#ffffff'), 0.3));
      f.fillRect(cx - 1, wy - 5, 2, 5);
      if (lit) this.glows.push({ x: cx, y: wy - 3, r: 8, rgb: '255,200,110', a: 0.3, layer: 'fg', always: false });
    }
    // balcon
    const yG = gb - H;
    const gw = tw + 12;
    f.fillStyle = css(N('#22242c'));
    f.fillRect(cx - gw / 2, yG, gw, 3);
    f.fillStyle = css(N('#3a3d48'));
    f.fillRect(cx - gw / 2, yG + 3, gw, 1);
    for (let i = 0; i <= gw; i += 3) f.fillRect(cx - gw / 2 + i, yG - 6, 1, 6);
    f.fillRect(cx - gw / 2, yG - 7, gw + 1, 1);
    // lanterne vitrée et lentille
    const lw = tw - 6;
    const lh = phone ? 12 : 16;
    for (let j = 0; j < lh; j++)
      for (let i = 0; i < lw; i++) {
        const mull = i % 5 === 0 || i === lw - 1;
        let c: RGB;
        if (mull) c = N('#22242c');
        else if (lit) c = Math.abs(i - lw / 2) < 3 && j > 3 && j < lh - 3 ? hex('#fffbe8') : hex('#ffd77a');
        else {
          c = mix(p.skyMid, hex('#ffffff'), 0.25 + (i + j) * 0.012);
          if ((i - j + 40) % 9 === 0) c = mix(c, hex('#ffffff'), 0.5);
          if (Math.abs(i - lw / 2) < 3 && j > 4 && j < lh - 4) c = mix(hex('#c89a40'), p.skyMid, 0.3);
        }
        f.fillStyle = css(c);
        f.fillRect(cx - Math.floor(lw / 2) + i, yG - 1 - lh + j, 1, 1);
      }
    // dôme, épi, girouette
    const dy0 = yG - 1 - lh;
    for (let j = 0; j < 6; j++) {
      const w = lw + 4 - j * 3;
      if (w <= 0) break;
      for (let i = 0; i < w; i++) {
        const q = -(((i + 0.5) / w) * 2 - 1) * ls;
        f.fillStyle = css(shade(N(j === 0 ? '#6e2418' : '#a33a2a'), q));
        f.fillRect(cx - Math.floor(w / 2) + i, dy0 - 1 - j, 1, 1);
      }
    }
    f.fillStyle = css(N('#22242c'));
    f.fillRect(cx, dy0 - 12, 1, 6);
    f.fillRect(cx - 4, dy0 - 11, 9, 1);
    f.fillRect(cx + 3, dy0 - 12, 2, 1);
    this.props.lighthouse = { x: cx, y: yG - 1 - lh / 2 };
    this.beamLayer = 'fg';
    // --- maison du gardien
    const hx = X(phone ? 0.3 : 0.4);
    const hw = phone ? 46 : 70;
    const wh = phone ? 24 : 34;
    const rh = phone ? 18 : 26;
    const x0 = hx - Math.floor(hw / 2);
    let hb = this.LH;
    for (let i = 0; i < hw; i++) hb = Math.min(hb, G(x0 + i));
    hb += 1;
    this.castShadow(f, x0, hw, wh + rh, G);
    for (let i = 0; i < hw; i++) for (let y = hb; y <= G(x0 + i) + 1; y++) {
      f.fillStyle = css(N((i + y) % 4 ? '#7c776e' : '#5e5a54'));
      f.fillRect(x0 + i, y, 1, 1);
    }
    for (let j = 0; j < wh; j++)
      for (let i = 0; i < hw; i++) {
        const q = -(((i + 0.5) / hw) * 2 - 1) * ls * 0.7;
        const quoin = (i < 4 || i >= hw - 4) && Math.floor(j / 4) % 2 === (i < 4 ? 0 : 1);
        let c = N(quoin ? '#a8a294' : h2(i, j, 2) < 0.06 ? '#d8d0c0' : '#efe9dd');
        if (j > wh - 3) c = mix(c, hex('#05070c'), 0.3);
        f.fillStyle = css(shade(c, q));
        f.fillRect(x0 + i, hb - 1 - j, 1, 1);
      }
    for (let j = 0; j < rh; j++) {
      const w = hw + 6 - Math.round((j / rh) * (hw * 0.55));
      for (let i = 0; i < w; i++) {
        const q = -(((i + 0.5) / w) * 2 - 1) * ls;
        const tile = (i + (Math.floor(j / 2) % 2) * 3) % 6 === 0 || j % 2 === 0;
        f.fillStyle = css(shade(N(j === 0 ? '#2e323c' : tile ? '#3e4452' : '#55607a'), q));
        f.fillRect(hx - Math.floor(w / 2) + i, hb - wh - 1 - j, 1, 1);
      }
    }
    const chx = hx + Math.round(hw * 0.28 * (ls > 0 ? 1 : -1));
    f.fillStyle = css(N('#7c776e'));
    f.fillRect(chx, hb - wh - rh - 4, 6, rh * 0.6);
    f.fillStyle = css(N('#5e5a54'));
    f.fillRect(chx - 1, hb - wh - rh - 5, 8, 2);
    this.props.chimney = { x: chx + 3, y: hb - wh - rh - 6 };
    const door = hx - 4;
    f.fillStyle = css(N('#2a2a30'));
    f.fillRect(door - 1, hb - 17, 10, 17);
    f.fillStyle = css(N('#3e6a8a'));
    f.fillRect(door, hb - 16, 8, 16);
    f.fillStyle = css(N('#2f5a78'));
    for (let j = 0; j < 16; j += 4) f.fillRect(door, hb - 16 + j, 8, 1);
    f.fillStyle = css(N('#e8c060'));
    f.fillRect(door + 6, hb - 8, 1, 1);
    for (const wx of [x0 + 9, x0 + hw - 19]) {
      f.fillStyle = css(N('#2f6a8a'));
      f.fillRect(wx - 3, hb - wh + 8, 3, 12);
      f.fillRect(wx + 10, hb - wh + 8, 3, 12);
      f.fillStyle = css(N('#22242c'));
      f.fillRect(wx, hb - wh + 8, 10, 12);
      f.fillStyle = lit ? '#ffcf6a' : css(mix(p.skyMid, hex('#ffffff'), 0.35));
      f.fillRect(wx + 1, hb - wh + 9, 3, 4);
      f.fillRect(wx + 6, hb - wh + 9, 3, 4);
      f.fillRect(wx + 1, hb - wh + 14, 3, 5);
      f.fillRect(wx + 6, hb - wh + 14, 3, 5);
      f.fillStyle = css(N('#8a857c'));
      f.fillRect(wx - 1, hb - wh + 20, 12, 2);
      f.fillStyle = css(N('#e88a6a'));
      for (let i = 0; i < 10; i += 2) f.fillRect(wx + i, hb - wh + 19, 1, 1);
      if (lit) this.glows.push({ x: wx + 5, y: hb - wh + 14, r: 16, rgb: '255,190,100', a: 0.3, layer: 'fg', always: false });
    }
    this.props.lanterns.push({ x: door + 11, y: hb - 20 });
    f.fillStyle = css(N('#22242c'));
    f.fillRect(door + 10, hb - 21, 3, 1);
    // rochers battus par les vagues
    for (const fx of phone ? [0.06, 0.48, 0.95] : [0.05, 0.2, 0.55, 0.9, 0.98]) this.drawBoulder(f, X(fx), this.wY, 7 + Math.floor(r() * 8), 5 + Math.floor(r() * 6));
    this.splashSpots = (phone ? [0.06, 0.48, 0.95] : [0.05, 0.2, 0.55, 0.9]).map((fx) => X(fx));
  }

  private buildPonton(f: Ctx, r: Rng) {
    const p = this.pal;
    const phone = this.opts.layout === 'phone';
    const ground = this.groundStrip(f, 'sand', r);
    const X = (fx: number) => Math.round(M + fx * this.LW);
    const G = (x: number) => ground[Math.max(0, Math.min(ground.length - 1, x))];
    const N = (h: string) => this.nightCol(h);
    const lit = this.nf > 0.4;
    const ls = this.ls;
    const W = this.LW + 2 * M;
    // ponton : planches sur pilotis jusqu'au large
    const px0 = X(phone ? 0.52 : 0.5);
    const deck = this.gY - 4;
    this.castShadow(f, px0, W - px0, 6, G);
    for (let x = px0; x < W; x++) {
      if ((x - px0) % 14 === 0) {
        f.fillStyle = css(N('#3a2618'));
        f.fillRect(x, deck, 2, this.wY - deck);
        f.fillStyle = css(N('#4a3220'));
        f.fillRect(x, deck - 4, 2, 4);
      }
      const plank = Math.floor((x - px0) / 4) % 2;
      f.fillStyle = css(N(plank ? '#9a7048' : '#8a6440'));
      f.fillRect(x, deck, 1, 2);
      f.fillStyle = css(N('#4a3220'));
      f.fillRect(x, deck + 2, 1, 1);
      if ((x - px0) % 4 === 0) {
        f.fillStyle = css(N('#5c4028'));
        f.fillRect(x, deck, 1, 2);
      }
    }
    f.fillStyle = css(N('#5c4028'));
    f.fillRect(px0, deck - 5, W - px0, 1);
    // lanterne au bout du ponton
    const lpx = X(phone ? 0.9 : 0.84);
    this.drawPost(f, lpx, deck);
    this.props.lanterns.push({ x: lpx + 3, y: deck - 17 });
    // goélands posés sur les pilotis
    for (const gx of [px0 + 28, px0 + 70]) {
      f.fillStyle = css(N('#f4f2ea'));
      f.fillRect(gx, deck - 7, 3, 2);
      f.fillRect(gx + 2, deck - 8, 1, 1);
      f.fillStyle = css(N('#e8a040'));
      f.fillRect(gx + 3, deck - 8, 1, 1);
    }
    // cabane de pêcheur sur pilotis
    const hx = X(phone ? 0.24 : 0.27);
    const hw = phone ? 40 : 54;
    const wh = phone ? 22 : 30;
    const x0 = hx - Math.floor(hw / 2);
    const hb = G(hx) - 6;
    this.castShadow(f, x0, hw, wh + 14, G);
    for (const sx of [x0 + 2, x0 + hw - 4, x0 + Math.floor(hw / 2)]) {
      f.fillStyle = css(N('#3a2618'));
      f.fillRect(sx, hb, 2, G(sx) - hb + 1);
    }
    for (let j = 0; j < wh; j++)
      for (let i = 0; i < hw; i++) {
        const q = ls > 0 ? i / hw : 1 - i / hw;
        let c = N(Math.floor(i / 4) % 3 === 0 ? '#6a7888' : Math.floor(i / 4) % 3 === 1 ? '#7a8898' : '#647282');
        if (i % 4 === 0) c = N('#4a5462');
        if (h2(i, j, 9) < 0.05) c = mix(c, hex('#a89a80'), 0.5);
        f.fillStyle = css(mix(c, hex('#0b0e1c'), q * 0.3));
        f.fillRect(x0 + i, hb - j, 1, 1);
      }
    // toit de tôle en pente
    for (let i = -3; i < hw + 3; i++) {
      const rise = Math.round(((ls > 0 ? hw - i : i) / hw) * 7);
      const yy = hb - wh - 1 - rise;
      for (let y = yy + 2; y < hb - wh + 1; y++) {
        if (i < 0 || i >= hw) break;
        f.fillStyle = css(N('#647282'));
        f.fillRect(x0 + i, y, 1, 1);
      }
      f.fillStyle = css(N(i % 3 === 0 ? '#5a4a44' : h2(i, 1, 3) < 0.15 ? '#9a5a3a' : '#7a6a64'));
      f.fillRect(x0 + i, yy, 1, 2);
    }
    // porte, fenêtre, filets et flotteurs
    f.fillStyle = css(N('#3a3f4c'));
    f.fillRect(x0 + 6, hb - 18, 9, 18);
    f.fillStyle = css(N('#2a2e38'));
    f.fillRect(x0 + 7, hb - 17, 7, 17);
    f.fillStyle = css(N('#22242c'));
    f.fillRect(x0 + hw - 18, hb - wh + 8, 10, 8);
    f.fillStyle = lit ? '#ffcf6a' : css(mix(p.skyMid, hex('#ffffff'), 0.3));
    f.fillRect(x0 + hw - 17, hb - wh + 9, 8, 6);
    if (lit) this.glows.push({ x: x0 + hw - 13, y: hb - wh + 12, r: 16, rgb: '255,190,100', a: 0.3, layer: 'fg', always: false });
    const netX = ls > 0 ? x0 + hw + 2 : x0 - 16;
    for (let j = 0; j < 18; j++)
      for (let i = 0; i < 14; i++) if ((i + j) % 3 === 0 || (i - j + 30) % 3 === 0) {
        f.fillStyle = css(N('#a8a08a'), 0.8);
        f.fillRect(netX + i, hb - wh + 4 + j + Math.round(Math.sin(i * 0.4) * 1.5), 1, 1);
      }
    for (let i = 0; i < 4; i++) {
      f.fillStyle = css(N(i % 2 ? '#f2ede2' : '#d84a34'));
      f.fillRect(netX + 1 + i * 4, hb - wh + 3, 2, 2);
    }
    // tonneaux, caisses, barque retournée
    const cxB = x0 + hw + (ls > 0 ? 20 : -30);
    for (let i = 0; i < 2; i++)
      for (let j = 0; j < 7; j++) {
        f.fillStyle = css(j === 1 || j === 5 ? N('#4a4a52') : N(i ? '#7c5838' : '#8a6440'));
        f.fillRect(cxB + i * 7, G(cxB) - 7 + j, 6, 1);
      }
    f.fillStyle = css(N('#9a7a4a'));
    f.fillRect(cxB + 15, G(cxB + 15) - 6, 8, 6);
    f.fillStyle = css(N('#6a4a2a'));
    f.fillRect(cxB + 15, G(cxB + 15) - 6, 8, 1);
    f.fillRect(cxB + 18, G(cxB + 15) - 6, 1, 6);
    const bx = X(0.07);
    for (let i = 0; i < 26; i++) {
      const hgt = Math.round(5 * Math.sin(((i + 0.5) / 26) * Math.PI));
      f.fillStyle = css(N(i % 2 ? '#3a6a8a' : '#356282'));
      f.fillRect(bx + i, G(bx + i) - hgt, 1, hgt);
      f.fillStyle = css(N('#e8e0d0'));
      f.fillRect(bx + i, G(bx + i) - hgt, 1, 1);
    }
    this.closeBoat = { x: X(phone ? 0.95 : 0.93), y: this.wY + 8 };
  }

  private buildMenhirs(f: Ctx, r: Rng) {
    const p = this.pal;
    const phone = this.opts.layout === 'phone';
    const ground = this.groundStrip(f, 'grass', r);
    const X = (fx: number) => Math.round(M + fx * this.LW);
    const G = (x: number) => ground[Math.max(0, Math.min(ground.length - 1, x))];
    const LX = -this.ls * 0.62;
    const stones = phone ? [0.12, 0.32, 0.68, 0.88] : [0.1, 0.22, 0.35, 0.65, 0.78, 0.9];
    const gn2 = makeNoise2D(313);
    // herbes hautes
    for (let i = 0; i < this.LW / 6; i++) {
      const x = Math.floor(r() * (this.LW + 2 * M));
      const h = 4 + Math.floor(r() * 6);
      for (let y = 0; y < h; y++) {
        f.fillStyle = css(y > h - 2 ? p.grassLight : p.grass);
        f.fillRect(x + (y > h * 0.6 ? 1 : 0), G(x) - 1 - y, 1, 1);
      }
    }
    stones.forEach((fx, si) => {
      const cx = X(fx);
      const hgt = Math.round((phone ? 26 : 34) + r() * (phone ? 14 : 22));
      const w = Math.round(9 + r() * 7);
      const gb = G(cx) + 2;
      this.castShadow(f, cx - w / 2, w, hgt, G);
      for (let j = 0; j < hgt; j++) {
        const u = j / hgt;
        const ww = Math.round(w * (u > 0.8 ? Math.sqrt(1 - ((u - 0.8) / 0.2) ** 2) : 1 - u * 0.15) + (h2(cx, j, 5) - 0.5) * 2);
        for (let i = 0; i < ww; i++) {
          const nx = ((i + 0.5) / ww) * 2 - 1;
          let c = this.rockCol(cx * 3 + i, j + si * 50, nx * 0.9 + (fbm(gn2, i * 0.2, j * 0.08 + si, 2) - 0.5) * 0.8, u > 0.85 ? -0.8 : -0.15, LX, -0.78, this.tint);
          if (u < 0.25) c = mix(c, hex('#0b0e1c'), (0.25 - u) * 0.8);
          if (h2(cx + i, Math.floor(j / 3), 8) < 0.04 && u > 0.2) c = mix(c, p.grass, 0.5); // mousse
          if (h2(cx + i, j, 6) < 0.05) c = mix(c, hex('#c8c060'), 0.5); // lichen
          if (j < 3) c = mix(c, p.grassDark, 0.4);
          f.fillStyle = css(c);
          f.fillRect(cx - Math.floor(ww / 2) + i, gb - j, 1, 1);
        }
      }
      // spirale gravée (luit la nuit)
      if (si % 2 === 0) {
        const sy = gb - Math.round(hgt * 0.55);
        const pts: [number, number][] = [];
        for (let a = 0; a < Math.PI * 4; a += 0.35) pts.push([Math.round(cx + Math.cos(a) * a * 0.32), Math.round(sy + Math.sin(a) * a * 0.32)]);
        const glow = this.nf > 0.4;
        f.fillStyle = glow ? '#7ef0e0' : css(mix(p.stoneDark, hex('#05070c'), 0.3));
        for (const [x, y] of pts) f.fillRect(x, y, 1, 1);
        if (glow) this.glows.push({ x: cx, y: sy, r: 14, rgb: '126,240,224', a: 0.45, layer: 'fg', always: false });
      }
    });
    // dolmen central
    const ax = X(0.5);
    const ag = G(ax);
    for (const dx of [-14, 10]) {
      for (let j = 0; j < 12; j++)
        for (let i = 0; i < 5; i++) {
          f.fillStyle = css(this.rockCol(ax + dx + i + 900, j, (i / 5) * 2 - 1, -0.2, LX, -0.78, this.tint));
          f.fillRect(ax + dx + i, ag - 12 + j + 1, 1, 1);
        }
    }
    for (let j = 0; j < 6; j++)
      for (let i = -20; i < 20; i++) {
        f.fillStyle = css(this.rockCol(ax + i + 1200, j + 30, i / 20, j < 2 ? -1 : -0.2, LX, -0.78, this.tint));
        f.fillRect(ax + i, ag - 17 + j, 1, 1);
      }
    this.castShadow(f, ax - 20, 40, 18, G);
    // fleurs sauvages
    for (let i = 0; i < this.LW / 8; i++) {
      const x = Math.floor(r() * (this.LW + 2 * M));
      f.fillStyle = css(mix(hex(FLOWERS[i % FLOWERS.length]), hex('#0a1020'), p.darken * 0.8));
      f.fillRect(x, G(x) - 2 - Math.floor(r() * 3), 1, 1);
    }
  }

  private buildGrotte(f: Ctx, r: Rng) {
    const p = this.pal;
    const phone = this.opts.layout === 'phone';
    const ground = this.groundStrip(f, 'rock', r);
    const W = this.LW + 2 * M;
    const X = (fx: number) => Math.round(M + fx * this.LW);
    const LX = -this.ls * 0.62;
    const gn = makeNoise2D(919);
    // falaise
    const c0 = X(phone ? 0.34 : 0.46);
    const maxH = Math.round(this.LH * (phone ? 0.42 : 0.46));
    const ctop: number[] = [];
    for (let x = 0; x < W; x++) {
      const u = clamp((x - c0) / (this.LW * 0.14));
      const hgt = u <= 0 ? 0 : Math.round(maxH * Math.pow(u, 0.7) * (0.85 + 0.3 * fbm(gn, x * 0.03, 1.1, 3)));
      ctop.push(ground[x] - hgt);
    }
    const mouthX = X(phone ? 0.68 : 0.7);
    const mw = phone ? 34 : 52;
    const mh = phone ? 30 : 42;
    const mouth = (x: number, y: number) => {
      const dx = (x - mouthX) / (mw / 2);
      const dy = (ground[x] - y) / mh;
      return dy >= 0 && dx * dx + dy * dy * (dy > 0.4 ? 1 : 0.3) < 1 && dy < 1;
    };
    for (let x = 0; x < W; x++) {
      for (let y = ctop[x]; y < ground[x]; y++) {
        if (mouth(x, y)) continue;
        const sl = (ctop[Math.min(W - 1, x + 3)] - ctop[Math.max(0, x - 3)]) / 6;
        const depth = (y - ctop[x]) / Math.max(1, ground[x] - ctop[x]);
        // contreforts verticaux, strates obliques, base plus sombre et humide
        const col = fbm(gn, x * 0.045, 0.5, 3) - 0.5;
        const strata = Math.sin(y * 0.35 + x * 0.06 + fbm(gn, x * 0.02, y * 0.02, 2) * 6);
        let c = this.rockCol(x + 2000, y, clamp(sl * 1.5, -1, 1) + col * 2.2, -0.2 - (1 - depth) * 0.3, LX, -0.78, this.tint);
        if (strata > 0.92) c = mix(c, hex('#0b0e1c'), 0.25);
        if (depth > 0.75) c = mix(c, mix(p.seaDeep, hex('#0b0e1c'), 0.5), (depth - 0.75) * 1.4);
        if (fbm(gn, x * 0.15, y * 0.02, 2) > 0.62 && depth < 0.6) c = mix(c, p.leafDark, 0.35); // coulures de mousse
        if (y - ctop[x] < 2 && ctop[x] < ground[x] - 3) c = y === ctop[x] ? p.grassLight : p.grass;
        f.fillStyle = css(c);
        f.fillRect(x, y, 1, 1);
      }
      // lierre qui pend du haut de la falaise
      if (ctop[x] < ground[x] - 10 && h2(x, 3, 3) < 0.18) {
        const len = 3 + Math.floor(h2(x, 4, 4) * 14);
        for (let j = 0; j < len; j++) {
          f.fillStyle = css(j % 3 === 0 ? p.leafLight : p.leaf);
          f.fillRect(x, ctop[x] + 1 + j, 1, 1);
        }
      }
    }
    // intérieur de la grotte : obscurité, cristaux, champignons
    for (let x = mouthX - mw / 2; x <= mouthX + mw / 2; x++)
      for (let y = ground[x] - mh; y < ground[x]; y++) {
        if (!mouth(x, y)) continue;
        const d = Math.hypot((x - mouthX) / (mw / 2), (ground[x] - y) / mh);
        f.fillStyle = css(mix(hex('#04060e'), hex('#16203a'), clamp(d * 1.1 - 0.2)));
        f.fillRect(x, y, 1, 1);
      }
    const cr = mulberry32(31);
    for (let i = 0; i < 9; i++) {
      const x = Math.round(mouthX - mw * 0.38 + cr() * mw * 0.76);
      const h = 3 + Math.floor(cr() * 7);
      const col = cr() < 0.5 ? ['#5fe0d0', '#a8fff4', '#2a8a84'] : ['#b090ff', '#e4d4ff', '#6a4ab8'];
      for (let j = 0; j < h; j++) {
        const w = Math.max(1, Math.round((1 - j / h) * 2));
        f.fillStyle = col[j === h - 1 ? 1 : 0];
        f.fillRect(x - Math.floor(w / 2), ground[x] - 1 - j, w, 1);
        f.fillStyle = col[2];
        f.fillRect(x + Math.ceil(w / 2), ground[x] - 1 - j, 1, 1);
      }
      this.glows.push({ x, y: ground[x] - h, r: 10, rgb: col === undefined ? '95,224,208' : col[0] === '#5fe0d0' ? '95,224,208' : '176,144,255', a: 0.4, layer: 'fg', always: true });
    }
    // stalactites
    for (let i = 0; i < 7; i++) {
      const x = Math.round(mouthX - mw * 0.35 + (i / 6) * mw * 0.7);
      let yTop = ground[x] - mh;
      while (yTop < ground[x] && mouth(x, yTop) === false) yTop++;
      const len = 3 + Math.floor(cr() * 6);
      for (let j = 0; j < len; j++) {
        f.fillStyle = css(mix(p.stoneDark, hex('#05070c'), 0.3));
        f.fillRect(x - (j < len / 2 ? 1 : 0), yTop + j, j < len / 2 ? 2 : 1, 1);
      }
      this.drips.push({ x, y: yTop + len });
    }
    this.glows.push({ x: mouthX, y: ground[mouthX] - mh * 0.35, r: mw * 0.9, rgb: '95,224,208', a: 0.22, layer: 'fg', always: true });
    for (const fx of phone ? [0.05, 0.2] : [0.06, 0.16, 0.3]) this.drawBoulder(f, X(fx), this.wY, 6 + Math.floor(r() * 7), 4 + Math.floor(r() * 5));
    this.splashSpots = (phone ? [0.05, 0.2] : [0.06, 0.16, 0.3]).map((fx) => X(fx));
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
    this.tiny = [];
    if (!this.opts.place) {
      const land = chosen.filter((c) => c.zone === 'land');
      const pts = this.placePts;
      if (pts.length)
        land.forEach((c, i) => {
          const pt = pts[i % pts.length];
          this.tiny.push({ c, home: pt.x, x: pt.x + (r() - 0.5) * 18, y: pt.y, flat: pt.id === 'grotte', dir: r() < 0.5 ? 1 : -1, t: r() * 5, walk: r() < 0.5, timer: r() * 3 });
        });
      this.inst = chosen.filter((c) => c.zone !== 'land').map((c) => this.makeInst(c));
      return;
    }
    this.inst = chosen.map((c) => this.makeInst(c));
  }

  private makeInst(c: Creature): Inst {
    const r = this.rng;
    const W = this.LW + 2 * M;
    const k: Inst = { c, x: 0, y: 0, baseY: 0, vx: 0, dir: r() < 0.5 ? 1 : -1, t: r() * 5, frame: 0, state: 'move', timer: r() * 4, minX: 0, maxX: W - 32, alpha: 0, visible: true, seed: r() * 100, hopY: 0, look: 0, lastStep: -1 };
    if (c.zone === 'land') {
      k.minX = this.opts.place ? -this.ext + 70 : 0;
      k.maxX = this.LW - 32 + (this.opts.place ? this.ext - 70 : 0);
      k.x = this.ext ? r() * (this.LW - 32) : k.minX + r() * (k.maxX - k.minX);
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
    const cands = this.inst.filter((k) => (k.c.zone !== 'sea' || k.state === 'under') && (k.c.zone !== 'land' || !!this.opts.place));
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
        k.timer = k.state === 'move' ? 2 + r() * 5 : 1.5 + r() * 3.5;
        if (k.state === 'move' && r() < 0.35) k.dir = (k.dir * -1) as 1 | -1;
        if (k.state === 'pause' && r() < 0.45) k.look = 0.6 + r() * 0.8;
      }
      const walkRate = k.c.kind === 'crawler' ? 4 : k.c.kind === 'floater' ? 3 : 7;
      if (k.state === 'move') {
        k.x += k.vx * k.dir * dt * (k.hop ? 1.6 : 1);
        if (k.x < k.minX) k.dir = 1;
        if (k.x > k.maxX) k.dir = -1;
        k.frame = Math.floor(k.t * walkRate) % 4;
        // un pas : un peu de poussière derrière soi
        if (k.c.kind === 'walker' && (k.frame === 0 || k.frame === 2) && k.frame !== k.lastStep && r() < 0.35)
          this.parts.push({ x: k.x + 16 - k.dir * 8, y: this.gY - 1, vx: -k.dir * (3 + r() * 4), vy: -2 - r() * 3, life: 0, max: 0.6, kind: 'dust' });
        k.lastStep = k.frame;
        if (!k.hop && k.c.kind === 'walker' && k.c.size < 60 && r() < dt * 0.12) k.hop = { t: 0, dur: 0.42, h: 4 + r() * 3 };
      } else {
        // repos : respiration, clignement des yeux, coup d'œil en arrière
        const blinkPhase = (k.t + k.seed) % 3.4;
        k.frame = blinkPhase < 0.14 ? 4 : Math.floor((k.t + k.seed) * 0.8) % 7 === 0 ? 1 : 0;
      }
      if (k.hop) {
        k.hop.t += dt;
        const u = k.hop.t / k.hop.dur;
        k.hopY = -Math.round(Math.sin(Math.PI * Math.min(1, u)) * k.hop.h);
        k.frame = u < 0.5 ? 1 : 3;
        if (u >= 1) {
          k.hop = undefined;
          k.hopY = 0;
          for (let i = 0; i < 4; i++) this.parts.push({ x: k.x + 10 + r() * 12, y: this.gY - 1, vx: (r() - 0.5) * 14, vy: -3 - r() * 4, life: 0, max: 0.5, kind: 'dust' });
        }
      }
      if (k.look > 0) k.look -= dt;
      k.y = this.gY - 30 + k.hopY + (k.c.kind === 'floater' ? -4 + Math.round(Math.sin(k.t * 2)) : 0);
    } else if (k.c.zone === 'air') {
      k.x += k.vx * k.dir * dt;
      if (k.dir > 0 && k.x > k.maxX) k.x = k.minX;
      if (k.dir < 0 && k.x < k.minX) k.x = k.maxX;
      if (k.c.kind === 'floater') {
        k.y = Math.round(k.baseY + Math.sin(k.t * 0.8 + k.seed) * 3);
        k.frame = Math.floor(k.t * 3) % 4;
      } else {
        // vol réaliste : battements en montant, plané en redescendant
        const w = k.t * 0.7 + k.seed;
        k.y = Math.round(k.baseY + Math.sin(w) * 7 + Math.sin(k.t * 2.3) * 0.6);
        const climbing = Math.cos(w) < 0.15;
        k.frame = climbing ? Math.floor(k.t * 11) % 4 : 0;
      }
    } else if (k.c.kind === 'floater') {
      k.x += k.vx * k.dir * dt;
      if (k.x < 0 || k.x > this.LW - 32) k.dir = (k.dir * -1) as 1 | -1;
      k.y = Math.round(k.baseY - 18 + Math.sin(k.t * 1.3) * 1.5);
      k.frame = Math.floor(k.t * 3) % 4;
      if (r() < dt * 0.5) this.parts.push({ x: k.x + 16, y: k.baseY, vx: 0, vy: 0, life: 0, max: 1.6, kind: 'ripple' });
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
      k.frame = Math.floor(u * 8) % 4;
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
      const sh = 14 + k.hopY; // l'ombre rétrécit pendant le saut
      b.fillStyle = `rgba(0,0,0,${0.28 + k.hopY * 0.02})`;
      b.fillRect(x + 16 - Math.round(sh / 2) - this.ls * 2, this.gY, sh, 1);
      b.fillRect(x + 16 - Math.round(sh / 2) + 2 - this.ls * 2, this.gY + 1, sh - 4, 1);
    }
    b.save();
    b.globalAlpha = k.alpha;
    const face = k.look > 0 ? -k.dir : k.dir;
    if (face < 0) {
      b.translate(x + 32, k.y);
      b.scale(-1, 1);
      b.drawImage(sp, 0, 0);
    } else b.drawImage(sp, x, k.y);
    b.restore();
    if (this.isNew(k.c.id)) this.drawNewMark(x, k.y + this.spriteTop(k.c), x + 16);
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

  private isNew(id: string) {
    return !!this.opts.discovered && !this.opts.discovered.includes(id);
  }

  private tops = new Map<string, number>();
  /** Première ligne non vide du sprite (pour poser la bulle juste au-dessus de la tête). */
  private spriteTop(c: Creature) {
    let t = this.tops.get(c.id);
    if (t === undefined) {
      const g = creatureSprite(c).frames[0];
      t = 0;
      while (t < 31 && !g.subarray(t * 32, t * 32 + 32).some((v) => v)) t++;
      this.tops.set(c.id, t);
    }
    return t;
  }

  /** Bulle « ? » dorée et scintillements au-dessus d'une créature encore inconnue. */
  private drawNewMark(x: number, top: number, cx: number) {
    const b = this.b;
    const bob = Math.round(Math.sin(this.t * 3 + x) * 1);
    const bx = cx - 4;
    const by = top - 13 + bob;
    b.fillStyle = 'rgba(20,16,30,0.85)';
    b.fillRect(bx + 1, by, 7, 1);
    b.fillRect(bx, by + 1, 9, 7);
    b.fillRect(bx + 1, by + 8, 7, 1);
    b.fillRect(bx + 3, by + 9, 3, 1);
    b.fillRect(bx + 4, by + 10, 1, 1);
    b.fillStyle = '#ffd25a';
    b.fillRect(bx + 1, by + 1, 7, 7);
    b.fillRect(bx + 4, by + 8, 1, 1);
    b.fillStyle = '#fff2b8';
    b.fillRect(bx + 1, by + 1, 7, 1);
    b.fillStyle = '#3a2410';
    // « ? » en pixels
    b.fillRect(bx + 3, by + 2, 3, 1);
    b.fillRect(bx + 6, by + 3, 1, 1);
    b.fillRect(bx + 5, by + 4, 1, 1);
    b.fillRect(bx + 4, by + 5, 1, 1);
    b.fillRect(bx + 4, by + 7, 1, 1);
    // scintillements autour
    for (let i = 0; i < 3; i++) {
      const ph = (this.t * 1.3 + i / 3 + x * 0.01) % 1;
      if (ph > 0.5) continue;
      const a = Math.sin(ph * Math.PI * 2);
      const sx = Math.round(cx + Math.cos(i * 2.1 + x) * 14);
      const sy = Math.round(top + 6 + Math.sin(i * 2.1 + x) * 8);
      b.fillStyle = `rgba(255,226,140,${a})`;
      b.fillRect(sx, sy, 1, 1);
      if (a > 0.6) {
        b.fillRect(sx - 1, sy, 3, 1);
        b.fillRect(sx, sy - 1, 1, 3);
      }
    }
  }

  private splash(x: number, y: number) {
    this.parts.push({ x, y, vx: 0, vy: 0, life: 0, max: 1.4, kind: 'ripple' }, { x, y, vx: 0, vy: 0, life: -0.3, max: 1.4, kind: 'ripple' });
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
    // le bateau glisse le long de la berge, la caméra le suit
    if (this.opts.place && this.ext) {
      const d = this.boatTarget - this.boatX;
      if (Math.abs(d) > 0.5) {
        this.boatDir = d > 0 ? 1 : -1;
        this.boatX += Math.sign(d) * Math.min(Math.abs(d), (this.opts.reducedMotion ? 160 : 42) * Math.max(dt, 0) * (0.35 + Math.min(1, Math.abs(d) / 40)));
        if (this.rng() < 0.6) this.parts.push({ x: this.boatX - this.ext - this.boatDir * 10 + (this.rng() - 0.5) * 3, y: this.closeBoat.y + 1, vx: -this.boatDir * 3, vy: 0, life: 0, max: 1.2, kind: 'wake2' });
      }
      const camT = clamp(this.boatX - M - this.LW * 0.42, 0, 2 * this.ext);
      this.camX += (camT - this.camX) * Math.min(1, dt * 2.2);
    }
    this.off = { sky: Math.round(-M - px * 2), isl: Math.round(-M - px * 4), fg: Math.round(-M - px * 8 + this.ext - this.camX) };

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
    const close = !!this.opts.place && !!this.fgL;
    this.drawIsland();
    this.drawSeaShimmer();
    if (this.nf > 0.45 && this.beamLayer === 'isl') this.drawBeam();
    for (const k of this.inst) if (close || k.c.zone !== 'land') this.updateInst(k, dt);
    for (const k of this.inst) if (k.c.zone === 'sea') this.drawInst(k, this.off.isl + M);
    for (const k of this.inst) if (k.c.zone === 'air') this.drawInst(k, this.off.isl + M);
    this.updateRare(dt);
    if (close) {
      const ft = this.itC.getContext('2d')!;
      ft.clearRect(0, 0, this.itC.width, this.itC.height);
      ft.drawImage(this.fgL!, -Math.round(this.camX), 0);
      this.cloudShadows(ft, this.gY - 6, 14, 0);
      b.drawImage(this.itC, this.off.fg - this.ext + Math.round(this.camX), 0);
      this.drawShoreWaves();
      if (this.props.flag.x) this.drawFlag();
      for (const k of this.inst) if (k.c.zone === 'land') this.drawInst(k, this.off.fg + M);
      if (this.nf > 0.45 && this.beamLayer === 'fg') this.drawBeam();
      this.drawPlaceLife(dt);
    } else {
      this.drawMarkers();
      this.drawSail(dt);
    }
    this.rotateTimer -= dt;
    if (this.rotateTimer <= 0) this.rotate();
    this.updateParticles(dt);
    if (this.weather.rain > 0) this.drawRain(dt);
    const fog = this.opts.place === 'menhirs' ? Math.max(0.55, this.weather.fog) : this.weather.fog;
    if (fog > 0.05) this.drawFog(fog);
    this.drawLights();
    if (close) {
      this.drawReflection();
      this.drawSailboat(b, this.boatX - this.ext + this.off.fg, this.closeBoat.y, this.opts.layout === 'phone' ? 0.6 : 0.8, this.boatDir, t);
      if (this.ext) this.drawBuoys();
    }
    this.drawWaterLights();
    this.drawGrade();
    this.drawTransition(dt);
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
    this.cloudShadows(it, this.bY - 20, 26, 0);
    if (!this.opts.place) this.drawIslandLife(it);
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
      if ((this.topArr[x - this.off.isl - this.islX0] ?? bY + 1) > bY) continue;
      if (Math.sin(x * 0.7 + t * 1.6) + Math.sin(x * 0.23 - t * 0.9) > 0.5) b.fillRect(x, bY + 1, 1, 1);
      if (Math.sin(x * 0.31 - t * 1.2) > 0.85) b.fillRect(x, bY + 3, 2, 1);
    }
  }

  /** Ombres des nuages qui glissent sur un plan (seulement là où il y a déjà du dessin). */
  private cloudShadows(c: Ctx, y0: number, span: number, shift: number) {
    if (!this.sunPos.vis || this.weather.cloud > 0.9) return;
    c.save();
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = `rgba(10,18,40,${0.18 * clamp(this.alt / 6)})`;
    for (const cl of this.clouds) {
      const cw = cl.c.width * 1.4;
      const cx = cl.x + shift - this.ls * cw * 0.25;
      const cy = y0 + (cl.y / this.hY) * span;
      for (let y = -6; y <= 6; y++) {
        const ww = Math.round(cw * 0.5 * Math.sqrt(1 - (y / 7) ** 2));
        for (let x = -ww; x < ww; x += 1) if (Math.abs(x) < ww - 3 || dith(x, y) > 0.5) c.fillRect(Math.round(cx + cw / 2 + x), Math.round(cy + y), 1, 1);
      }
    }
    c.restore();
  }

  /** La vie sur l'île : barque qui tangue, moutons qui broutent, goélands autour du phare, fumée. */
  private drawIslandLife(c: Ctx) {
    const { t, pal: p } = this;
    const night = (h: string) => css(mix(hex(h), hex('#0b1222'), Math.min(0.75, p.darken * 1.35)));
    this.drawTiny(c);
    // barque
    if (this.props.pier.x < -900) return this.drawGulls(c);
    const bx = this.props.pier.x;
    const by = this.props.pier.y + Math.round(Math.sin(t * 1.3) * 0.8);
    const tilt = Math.sin(t * 1.3 + 0.8) > 0.4 ? 1 : 0;
    c.fillStyle = night('#7a4a2c');
    c.fillRect(bx, by - 1, 9, 1);
    c.fillStyle = night('#5a3420');
    c.fillRect(bx + 1, by, 7, 1);
    c.fillStyle = night('#e8e0d0');
    c.fillRect(bx, by - 2 + tilt, 1, 1);
    c.fillRect(bx + 8, by - 2 + (1 - tilt), 1, 1);
    c.fillStyle = night('#3a2618');
    c.fillRect(bx + 4, by - 9, 1, 8);
    c.fillStyle = night('#e8e0d0');
    c.fillRect(bx + 5, by - 8, 2, 1);
    c.fillRect(bx + 5, by - 7, 3, 1);
    c.fillRect(bx + 5, by - 6, 3, 1);
    c.fillRect(bx + 5, by - 5, 2, 1);
    c.fillStyle = css(mix(p.seaLight, p.cloud, 0.4), 0.5);
    if (Math.sin(t * 1.3) > 0) c.fillRect(bx - 1, by + 1, 11, 1);
    // moutons
    for (const sh of this.sheep) {
      sh.t += 1 / 60;
      const walking = Math.sin(sh.t * 0.4) > 0.6;
      if (walking) sh.x += sh.dir * 0.04;
      if (Math.abs(sh.x - sh.hx) > 6) sh.dir = -sh.dir;
      const xi = Math.round(sh.x);
      const g = this.topArr[Math.max(0, Math.min(this.topArr.length - 1, xi - this.islX0))];
      const head = Math.sin(sh.t * 0.9) > 0 && !walking ? 1 : 0; // tête baissée : il broute
      c.fillStyle = night('#f2ede2');
      c.fillRect(xi, g - 2, 3, 2);
      c.fillStyle = night('#2a2a30');
      c.fillRect(sh.dir > 0 ? xi + 3 : xi - 1, g - 2 + head, 1, 1);
    }
    this.drawGulls(c);
  }

  private drawGulls(c: Ctx) {
    const { t, pal: p } = this;
    const night = (h: string) => css(mix(hex(h), hex('#0b1222'), Math.min(0.75, p.darken * 1.35)));
    const lh = this.props.lighthouse;
    if (lh.x > -900 && this.rng() < 0.05 && this.props.ichim.x > -900) this.parts.push({ x: this.props.ichim.x, y: this.props.ichim.y, vx: 0.6 + this.weather.wind * 2, vy: -2.5, life: 0, max: 4, kind: 'ismoke' });
    if (lh.x < -900) return;
    for (let i = 0; i < 3; i++) {
      const a = t * (0.35 + i * 0.07) + i * 2.1;
      const gx = Math.round(lh.x + Math.cos(a) * (16 + i * 7));
      const gy = Math.round(lh.y - 10 - i * 4 + Math.sin(a * 2) * 3);
      const up = Math.floor(t * (5 + i)) % 2 === 0;
      c.fillStyle = this.nf > 0.6 ? 'rgba(40,46,64,0.9)' : night('#f4f2ea');
      c.fillRect(gx, gy, 1, 1);
      c.fillRect(gx - 1, gy + (up ? -1 : 0), 1, 1);
      c.fillRect(gx + 1, gy + (up ? -1 : 0), 1, 1);
      c.fillRect(gx - 2, gy + (up ? -2 : 1), 1, 1);
      c.fillRect(gx + 2, gy + (up ? -2 : 1), 1, 1);
    }
  }

  /** Les créatures vues de loin : minuscules, elles vont et viennent autour des lieux. */
  private drawTiny(c: Ctx) {
    const dt = 1 / 60;
    const darken = Math.round(this.pal.darken * 0.9 * 20) / 20;
    c.save();
    c.imageSmoothingEnabled = false;
    for (const tc of this.tiny) {
      tc.t += dt;
      tc.timer -= dt;
      if (tc.timer <= 0) {
        tc.walk = !tc.walk;
        tc.timer = tc.walk ? 2 + this.rng() * 3 : 1 + this.rng() * 2.5;
        if (tc.walk && this.rng() < 0.4) tc.dir = -tc.dir;
      }
      if (tc.walk) {
        tc.x += tc.dir * 0.07;
        if (Math.abs(tc.x - tc.home) > 13) tc.dir = tc.x > tc.home ? -1 : 1;
      }
      const xi = Math.round(tc.x);
      const g = tc.flat ? tc.y : this.topArr[Math.max(0, Math.min(this.topArr.length - 1, xi - this.islX0))] ?? tc.y;
      const frame = tc.walk ? Math.floor(tc.t * 7) % 4 : tc.t % 3.4 < 0.14 ? 4 : 0;
      const sp = spriteCanvas(tc.c, frame, darken);
      const S = 11;
      c.save();
      c.translate(xi, g - S + 1);
      if (tc.dir < 0) {
        c.translate(S, 0);
        c.scale(-1, 1);
      }
      c.drawImage(sp, 0, 0, 32, 32, 0, 0, S, S);
      c.restore();
      if (this.isNew(tc.c.id)) {
        // de loin : une étincelle dorée qui clignote au-dessus de la créature inconnue
        const on = Math.floor(tc.t * 2.5) % 2 === 0;
        c.fillStyle = on ? '#ffd25a' : 'rgba(255,210,90,0.5)';
        c.fillRect(xi + 5, g - S - 3, 1, 2);
        c.fillRect(xi + 5, g - S, 1, 1);
        if (on) {
          c.fillStyle = 'rgba(255,240,180,0.7)';
          c.fillRect(xi + 4, g - S - 2, 3, 1);
        }
      }
    }
    c.restore();
  }

  /** Repères au-dessus des lieux où l'on peut accoster. */
  private drawMarkers() {
    const b = this.b;
    this.placePts.forEach((pt, i) => {
      const hov = this.hoverId === pt.id;
      const x = pt.x + this.off.isl;
      const y = Math.round(pt.y - 16 - (hov ? 2 : 0) + Math.sin(this.t * 2 + i) * 1.5);
      b.fillStyle = 'rgba(10,14,30,0.55)';
      for (let d = 2; d < 9; d += 2) b.fillRect(x, y + 3 + d, 1, 1);
      b.fillStyle = 'rgba(10,14,30,0.75)';
      b.fillRect(x - 1, y - 3, 3, 1);
      b.fillRect(x - 2, y - 2, 5, 3);
      b.fillRect(x - 1, y + 1, 3, 1);
      b.fillRect(x, y + 2, 1, 1);
      b.fillStyle = hov ? '#ffcf5a' : '#fff6dc';
      b.fillRect(x - 1, y - 2, 3, 3);
      b.fillRect(x, y - 3 + 1, 1, 1);
      b.fillStyle = hov ? '#ffffff' : '#ffcf5a';
      b.fillRect(x, y - 1, 1, 1);
      if (hov) {
        const rr = 6 + (this.t * 8) % 6;
        b.fillStyle = `rgba(255,207,90,${0.6 - ((this.t * 8) % 6) / 10})`;
        for (let a = 0; a < 16; a++) b.fillRect(Math.round(x + Math.cos((a / 16) * Math.PI * 2) * rr), Math.round(y + Math.sin((a / 16) * Math.PI * 2) * rr * 0.6), 1, 1);
      }
    });
  }

  /** Le voilier au mouillage, ou en route vers un lieu. */
  private drawSail(dt: number) {
    const b = this.b;
    const phone = this.opts.layout === 'phone';
    const base = phone ? 0.75 : 1;
    const sl = this.sail;
    if (!sl) {
      this.drawSailboat(b, this.boatHome.x, this.boatHome.y, base, 1, this.t);
      return;
    }
    sl.t += dt;
    const u = clamp(sl.t / sl.dur);
    const e = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
    const cx = (sl.x0 + sl.x1) / 2 + (sl.x1 - sl.x0) * 0.15;
    const cy = sl.y0 - (sl.y0 - sl.y1) * 0.2;
    const x = (1 - e) ** 2 * sl.x0 + 2 * (1 - e) * e * cx + e * e * sl.x1;
    const y = (1 - e) ** 2 * sl.y0 + 2 * (1 - e) * e * cy + e * e * sl.y1;
    const sc = base * (1 - 0.78 * Math.pow(e, 0.8));
    const dir = sl.x1 >= sl.x0 ? 1 : -1;
    if (this.rng() < 0.8) this.parts.push({ x: x - dir * 12 * sc + (this.rng() - 0.5) * 2, y: y + 1, vx: -dir * 2, vy: 0, life: 0, max: 1.6 * sc + 0.4, kind: 'wake' });
    this.drawSailboat(b, x, y, sc, dir, this.t);
    if (u >= 1 && !sl.done) {
      sl.done = true;
      this.cb.onArrive?.(sl.id);
    }
  }

  /** Vie propre à chaque lieu vu de près : goélands, gouttes, embruns. */
  private drawPlaceLife(dt: number) {
    const b = this.b;
    const r = this.rng;
    if (this.opts.place === 'phare') {
      const lh = this.props.lighthouse;
      for (let i = 0; i < 4; i++) {
        const a = this.t * (0.3 + i * 0.05) + i * 1.7;
        const gx = Math.round(lh.x + this.off.fg + Math.cos(a) * (40 + i * 16));
        const gy = Math.round(lh.y + 10 + i * 8 + Math.sin(a * 2) * 5);
        const up = Math.floor(this.t * (4 + i)) % 2 === 0;
        b.fillStyle = this.nf > 0.6 ? 'rgba(40,46,64,0.9)' : css(this.nightCol('#f4f2ea'));
        b.fillRect(gx - 1, gy, 3, 1);
        b.fillRect(gx - 3, gy + (up ? -2 : 1), 2, 1);
        b.fillRect(gx + 2, gy + (up ? -2 : 1), 2, 1);
        b.fillRect(gx - 5, gy + (up ? -3 : 2), 2, 1);
        b.fillRect(gx + 4, gy + (up ? -3 : 2), 2, 1);
      }
    }
    for (const x of this.splashSpots)
      if (r() < dt * 1.2) for (let i = 0; i < 10; i++) this.parts.push({ x: x + (r() - 0.5) * 10, y: this.wY - 3, vx: (r() - 0.5) * 18, vy: -14 - r() * 22, life: 0, max: 0.9, kind: 'spray' });
    for (const d of this.drips) if (r() < dt * 0.5) this.parts.push({ x: d.x, y: d.y, vx: 0, vy: 2, life: 0, max: 1.2, kind: 'drip' });
  }

  /** Bouées rouges et blanches qui marquent les limites de la baie. */
  private drawBuoys() {
    const b = this.b;
    for (const lim of this.limits) {
      const x = Math.round(lim - this.ext + this.off.fg + (lim < this.fgW / 2 ? -22 : 22));
      const y = Math.round(this.closeBoat.y - 2 + Math.sin(this.t * 1.7 + lim) * 1.2);
      for (let j = 0; j < 9; j++) {
        const w = j < 2 ? 1 : j < 4 ? 3 : 5;
        b.fillStyle = css(this.nightCol(j === 8 ? '#2a2a30' : Math.floor(j / 2) % 2 ? '#f2ede2' : '#d23a2a'));
        b.fillRect(x - Math.floor(w / 2), y - 9 + j, w, 1);
      }
      b.fillStyle = css(this.pal.seaLight, 0.6);
      b.fillRect(x - 4, y, 9, 1);
      if (this.nf > 0.4 && Math.floor(this.t * 1.5 + lim) % 2 === 0) {
        b.fillStyle = '#ff6a4a';
        b.fillRect(x, y - 10, 1, 1);
      }
    }
  }

  private drawTransition(dt: number) {
    const tr = this.trans;
    if (!tr || !this.prevC) return;
    const b = this.b;
    tr.t += Math.max(dt, this.opts.reducedMotion ? 0.05 : 0);
    const u = clamp(tr.t / tr.dur);
    const e = u * u * (3 - 2 * u);
    b.save();
    b.imageSmoothingEnabled = false;
    b.globalAlpha = 1 - e;
    if (tr.kind === 'zoom') {
      const z = 1 + e * 2.6;
      b.drawImage(this.prevC, tr.zx - tr.zx * z, tr.zy - tr.zy * z, this.LW * z, this.LH * z);
    } else if (tr.kind === 'slide') b.drawImage(this.prevC, Math.round(-tr.dir * e * this.LW * 0.55), 0);
    else b.drawImage(this.prevC, 0, 0);
    b.restore();
    if (u >= 1) {
      this.trans = null;
      this.prevC = null;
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
    const close = !!this.opts.place;
    const y0 = close ? wY : this.bY + 2;
    const y1 = close ? LH : Math.min(LH, this.bY + 70);
    if (this.nf > 0.35) {
      const s = clamp((this.nf - 0.35) * 2);
      const srcs = close ? this.props.lanterns.map((l) => ({ x: l.x + this.off.fg, rgb: '255,180,90', a: 0.5 })) : [];
      if (close && this.props.cabin.w) srcs.push({ x: this.props.cabin.x + this.off.fg + Math.round(this.props.cabin.w * 0.55) + 4, rgb: '140,215,255', a: 0.35 });
      for (const g of this.glows) if (g.layer === (close ? 'fg' : 'isl')) srcs.push({ x: g.x + (close ? this.off.fg : this.off.isl), rgb: g.rgb, a: 0.35 });
      if (!close && this.props.lighthouse.x > -900) srcs.push({ x: this.props.lighthouse.x + this.off.isl, rgb: '255,220,140', a: 0.45 });
      for (const l of srcs)
        for (let y = y0 + 1; y < y1; y += 2) {
          const u = (y - y0) / (y1 - y0);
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
        const y = y0 + 1 + Math.floor(r() * (LH - y0));
        const spread = 6 + (y - y0) * 0.9;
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
    // scintillement en croix et reflets d'objectif
    const cl = 1 - this.weather.cloud;
    const gl = 12 + Math.sin(this.t * 1.3) * 3;
    for (let i = 3; i < gl; i++) {
      const a = 0.35 * (1 - i / gl) * cl;
      b.fillStyle = `rgba(255,244,214,${a})`;
      b.fillRect(sx + i, y, 1, 1);
      b.fillRect(sx - i, y, 1, 1);
      b.fillRect(sx, y + i * 0.7, 1, 1);
      b.fillRect(sx, y - i * 0.7, 1, 1);
    }
    const vx = this.LW / 2 - sx;
    const vy = this.LH * 0.45 - y;
    for (const [f, rad, rgb, al] of [
      [0.45, 2, '255,220,160', 0.1],
      [0.8, 5, '160,220,255', 0.05],
      [1.25, 3, '255,180,140', 0.07],
      [1.6, 9, '190,255,210', 0.035],
    ] as const) {
      const fx = Math.round(sx + vx * f);
      const fy = Math.round(y + vy * f);
      b.fillStyle = `rgba(${rgb},${al * cl})`;
      for (let dy = -rad; dy <= rad; dy++) {
        const w = Math.floor(Math.sqrt(rad * rad - dy * dy));
        b.fillRect(fx - w, fy + dy, w * 2 + 1, 1);
      }
    }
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
    const big = this.beamLayer === 'fg';
    const lx = x + (big ? this.off.fg : this.off.isl);
    const a = Math.sin(this.t * 0.45);
    // de près, le faisceau balaie tout le ciel ; de loin, il rase la mer
    const ang = big ? Math.PI + 0.1 + (a * 0.5 + 0.5) * (Math.PI - 0.2) : 0.12 + a * 0.22;
    const spread = (big ? 0.08 : 0.05) + 0.04 * Math.abs(Math.cos(this.t * 0.45));
    const len = this.LW * (big ? 1.1 : 0.6);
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
    if (chimney.x > -900 && r() < dt * 3) this.parts.push({ x: chimney.x + 1, y: chimney.y, vx: 1 + this.weather.wind * 4, vy: -5, life: 0, max: 4 + r() * 2, kind: 'smoke' });
    if (treeX > -900 && this.nf < 0.8 && r() < dt * 0.6) this.parts.push({ x: treeX - 20 + r() * 40, y: this.gY - 55, vx: 3, vy: 6, life: 0, max: 8, kind: 'leaf' });
    const night = this.nf > 0.6;
    const kind = night ? 'fly' : 'mote';
    const want = night ? 26 : this.nf < 0.3 ? 14 : 8;
    if (this.opts.place && this.parts.filter((q) => q.kind === kind).length < want && r() < 0.3)
      this.parts.push({ x: M + this.camX - this.ext + r() * this.LW, y: this.gY - 4 - r() * (night ? 30 : 50), vx: (r() - 0.5) * 6, vy: (r() - 0.5) * 3, life: 0, max: 6 + r() * 6, kind });
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const q = this.parts[i];
      q.life += dt;
      if (q.life > q.max) {
        this.parts.splice(i, 1);
        continue;
      }
      const u = q.life / q.max;
      if (q.kind === 'splash' || q.kind === 'spark' || q.kind === 'spray') q.vy += 40 * dt;
      if (q.kind === 'drip') q.vy += 60 * dt;
      if (q.kind === 'leaf') q.vx = 4 + Math.sin(q.life * 3) * 8;
      if (q.kind === 'fly' || q.kind === 'mote') {
        q.vx += Math.sin(q.life * 2 + q.y) * dt * 4;
        q.vy += Math.cos(q.life * 1.7 + q.x) * dt * 3;
      }
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      if (q.life < 0) continue;
      const off = q.kind === 'wake' ? 0 : q.kind === 'splash' || q.kind === 'ripple' || q.kind === 'ismoke' ? this.off.isl : this.off.fg;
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
      } else if (q.kind === 'wake' || q.kind === 'wake2') {
        b.fillStyle = css(mix(this.pal.seaLight, this.pal.cloud, 0.5), 0.7 * (1 - u));
        b.fillRect(x, y, 1 + (u < 0.3 ? 1 : 0), 1);
        b.fillRect(x, y + Math.round(u * 3), 1, 1);
        b.fillRect(x, y - Math.round(u * 2), 1, 1);
      } else if (q.kind === 'spray') {
        b.fillStyle = css(mix(this.pal.seaLight, this.pal.cloud, 0.6), 0.85 * (1 - u));
        b.fillRect(x, y, 1, 1);
      } else if (q.kind === 'drip') {
        b.fillStyle = 'rgba(160,240,230,0.7)';
        b.fillRect(x, y, 1, 2);
      } else if (q.kind === 'dust') {
        b.fillStyle = css(mix(this.pal.dirt, this.pal.sandLight, 0.5), 0.6 * (1 - u));
        b.fillRect(x, y, 1 + (u < 0.4 ? 1 : 0), 1);
      } else if (q.kind === 'ripple') {
        const rx = 3 + u * 14;
        const ry = rx * 0.25;
        b.fillStyle = css(this.pal.seaLight, 0.5 * (1 - u));
        for (let a = 0; a < 20; a++) {
          const ang = (a / 20) * Math.PI * 2;
          b.fillRect(Math.round(x + Math.cos(ang) * rx), Math.round(y + Math.sin(ang) * ry), 1, 1);
        }
      } else if (q.kind === 'ismoke') {
        b.fillStyle = css(mix(this.pal.cloudShadow, this.pal.skyBot, 0.3), 0.3 * (1 - u));
        b.fillRect(x, y, 1 + Math.floor(u * 3), 1 + Math.floor(u * 2));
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

  private drawFog(amount: number) {
    const b = this.b;
    const c = mix(this.pal.skyBot, hex('#dfe6ea'), 0.4 - this.nf * 0.3);
    const base = this.opts.place ? this.gY - 40 : this.hY - 8;
    for (let band = 0; band < 3; band++) {
      const y0 = base + band * 14;
      const drift = Math.round(Math.sin(this.t * 0.1 + band) * 8);
      for (let y = 0; y < 10; y++) {
        b.fillStyle = css(c, amount * 0.35 * Math.sin((y / 10) * Math.PI));
        b.fillRect(drift - 10, y0 + y, this.LW + 20, 1);
      }
    }
  }

  private drawLights() {
    const b = this.b;
    const strength = clamp((this.nf - 0.3) * 1.6);
    b.save();
    b.globalCompositeOperation = 'lighter';
    const glow = (x: number, y: number, rad: number, rgb: string, a: number) => {
      if (a <= 0.003) return;
      const g = b.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, `rgba(${rgb},${a})`);
      g.addColorStop(1, `rgba(${rgb},0)`);
      b.fillStyle = g;
      b.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    };
    // lumières ponctuelles : cristaux (toujours), runes, fenêtres, lanternes lointaines
    for (const g of this.glows) {
      const pulse = 0.85 + 0.15 * Math.sin(this.t * 1.7 + g.x * 0.3);
      const a = g.always ? g.a * (0.45 + 0.55 * strength) * pulse : g.a * strength * pulse;
      glow(g.x + (g.layer === 'fg' ? this.off.fg : this.off.isl), g.y, g.r, g.rgb, a);
    }
    if (this.nf <= 0.3) {
      b.restore();
      return;
    }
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
    if (cab.w) glow(cab.x + this.off.fg + Math.round(cab.w * 0.55) + 4, cab.y + 6, 20, '120,210,255', 0.22 * strength);
    if (cab.w) {
      b.save();
      b.translate(cab.x + this.off.fg + Math.round(cab.w * 0.55) + 4, this.gY + 1);
      b.scale(1.4, 0.2);
      glow(0, 0, 22, '120,210,255', 0.25 * strength);
      b.restore();
    }
    for (const m of this.props.mushrooms) glow(m.x + this.off.fg, m.y, 5, '95,214,200', 0.35 * strength);
    if (this.props.antenna.x > -900 && Math.floor(this.t * 1.2) % 2 === 0) {
      b.fillStyle = '#ff5a4a';
      b.fillRect(this.props.antenna.x + this.off.fg, this.props.antenna.y, 1, 1);
      glow(this.props.antenna.x + this.off.fg, this.props.antenna.y, 5, '255,80,60', 0.5 * strength);
    }
    // fenêtres de la maison du gardien
    if (!this.opts.place && this.props.ichim.x > -900) glow(this.props.ichim.x + this.off.isl - 3 * this.ls, this.props.ichim.y + 12, 10, '255,200,110', 0.15 * strength);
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
    k.frame = Math.floor(k.t * 10) % 4;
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
