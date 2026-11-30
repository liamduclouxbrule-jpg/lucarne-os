import { clamp, fbm, makeNoise2D, smoothstep } from './rng';

/** Graine du monde : la même île pour tout le monde. */
export const WORLD_SEED = 0x5e1a7e;

export type HabitatId = 'anse' | 'foret' | 'lande' | 'falaises' | 'marais' | 'recif' | 'ilot';

export interface Habitat {
  id: HabitatId;
  name: string;
  biome: string;
  /** Centre de la région, coordonnées normalisées (0..1, y vers le bas). */
  c: [number, number];
  color: string;
}

export const HABITATS: Record<HabitatId, Habitat> = {
  anse: { id: 'anse', name: 'Anse du Phare', biome: 'plage et prairie côtière', c: [0.68, 0.6], color: '#e9c46a' },
  foret: { id: 'foret', name: 'Forêt de Brumeloup', biome: 'forêt de brume', c: [0.38, 0.38], color: '#4f772d' },
  lande: { id: 'lande', name: 'Lande Haute', biome: 'lande et tourbières', c: [0.52, 0.48], color: '#a68a64' },
  falaises: { id: 'falaises', name: 'Falaises de Gravecœur', biome: 'falaises et éboulis', c: [0.61, 0.29], color: '#8d99ae' },
  marais: { id: 'marais', name: 'Marais des Échos', biome: 'marais et roselières', c: [0.33, 0.6], color: '#588157' },
  recif: { id: 'recif', name: 'Récif des Lanternes', biome: 'lagon et récif corallien', c: [0.5, 0.76], color: '#2a9d8f' },
  ilot: { id: 'ilot', name: 'Îlot sans nom', biome: 'rocher isolé', c: [0.865, 0.135], color: '#6d597a' },
};

export const HABITAT_LIST: Habitat[] = Object.values(HABITATS);
export const VISIBLE_HABITATS = HABITAT_LIST.filter((h) => h.id !== 'ilot');

/** Coordonnées « grille de Velune » affichées dans la Carte : E = x*1000, N = (1-y)*1000. */
export const toGrid = (x: number, y: number) => ({ e: Math.round(x * 1000), n: Math.round((1 - y) * 1000) });
export const fromGrid = (e: number, n: number) => ({ x: e / 1000, y: 1 - n / 1000 });
/** Les coordonnées cachées (secret n°9). */
export const SECRET_GRID = toGrid(HABITATS.ilot.c[0], HABITATS.ilot.c[1]);

export const SEA_LEVEL = 0.3;

const noise = makeNoise2D(WORLD_SEED);
const noise2 = makeNoise2D(WORLD_SEED ^ 0xabcdef);

const bump = (x: number, y: number, c: [number, number], r: number) => {
  const d = Math.hypot(x - c[0], y - c[1]) / r;
  return d >= 1 ? 0 : (1 - d * d) * (1 - d * d);
};

/** Hauteur normalisée (0 = abysses, SEA_LEVEL = rivage, 1 = sommet). */
export function heightAt(x: number, y: number): number {
  const wx = (fbm(noise2, x * 3.2, y * 3.2, 4) - 0.5) * 0.3;
  const wy = (fbm(noise2, x * 3.2 + 7.3, y * 3.2 - 2.1, 4) - 0.5) * 0.3;
  const dx = x - 0.52 + wx;
  const dy = (y - 0.55 + wy) * 1.18;
  const d = Math.sqrt(dx * dx + dy * dy);
  const base = 1 - smoothstep(0.08, 0.36, d);
  const n = fbm(noise, x * 6, y * 6, 5);
  let h = base * (0.3 + 0.42 * n) + 0.06 + (n - 0.5) * 0.12;
  h += 0.2 * bump(x, y, HABITATS.lande.c, 0.16) * base;
  h += 0.28 * bump(x, y, HABITATS.falaises.c, 0.12) * base;
  h -= 0.18 * bump(x, y, HABITATS.marais.c, 0.14) * base;
  h -= 0.05 * bump(x, y, HABITATS.recif.c, 0.1);
  // L'îlot isolé : un petit rocher abrupt.
  const ilot = 0.62 * bump(x, y, HABITATS.ilot.c, 0.045) + 0.12 * bump(x, y, HABITATS.ilot.c, 0.08);
  h = Math.max(h, ilot + 0.08 * n);
  return clamp(h);
}

/** Région (habitat) la plus proche — n'a de sens que sur terre ou eaux côtières. */
export function regionAt(x: number, y: number): HabitatId {
  if (Math.hypot(x - HABITATS.ilot.c[0], y - HABITATS.ilot.c[1]) < 0.09) return 'ilot';
  let best: HabitatId = 'anse';
  let bd = Infinity;
  for (const h of VISIBLE_HABITATS) {
    const d = Math.hypot(x - h.c[0], (y - h.c[1]) * 1.1);
    if (d < bd) {
      bd = d;
      best = h.id;
    }
  }
  return best;
}

export type Biome = 'abysse' | 'mer' | 'recif' | 'sable' | 'prairie' | 'foret' | 'marais' | 'lande' | 'roche' | 'cime';

export function biomeAt(x: number, y: number, h = heightAt(x, y)): Biome {
  const reg = regionAt(x, y);
  if (h < SEA_LEVEL) {
    if (reg === 'recif' && h > SEA_LEVEL - 0.09 && fbm(noise2, x * 22, y * 22, 2) > 0.48) return 'recif';
    return h < SEA_LEVEL - 0.08 ? 'abysse' : 'mer';
  }
  if (h < SEA_LEVEL + 0.025) return reg === 'marais' ? 'marais' : 'sable';
  if (h > 0.78) return 'cime';
  switch (reg) {
    case 'foret':
      return h > 0.68 ? 'roche' : 'foret';
    case 'marais':
      return h > 0.5 ? 'foret' : 'marais';
    case 'falaises':
      return h > 0.44 ? 'roche' : 'lande';
    case 'lande':
      return h > 0.7 ? 'roche' : 'lande';
    case 'ilot':
      return 'roche';
    case 'recif':
      return h > 0.45 ? 'lande' : 'prairie';
    default:
      return h > 0.6 ? 'lande' : 'prairie';
  }
}

/** Coupe du relief d'ouest en est, utilisée pour la silhouette du fond d'écran. */
export function profile(row: number, samples: number, x0 = 0.12, x1 = 0.94): number[] {
  const out: number[] = [];
  for (let i = 0; i < samples; i++) {
    const x = x0 + ((x1 - x0) * i) / (samples - 1);
    let acc = 0;
    for (let k = -2; k <= 2; k++) acc += heightAt(x, row + k * 0.012);
    out.push(acc / 5);
  }
  return out;
}
