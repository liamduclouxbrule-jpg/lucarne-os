import { biomeAt, heightAt, regionAt, SEA_LEVEL, type Biome, type HabitatId } from '../../world/island';
import { fbm, makeNoise2D } from '../../world/rng';
import { WORLD_SEED as WORLD } from '../../world/island';

/** Rendu cartographique de l'île : aquarelle sur papier, ombrage du relief, côtes à l'encre. */
export const MAP_RES = 420;
export const VIEW = { x0: 0.14, y0: 0.07, size: 0.83 }; // fenêtre du monde représentée (inclut l'îlot)

const COL: Record<Biome, [number, number, number]> = {
  abysse: [120, 166, 184],
  mer: [158, 199, 206],
  recif: [104, 193, 180],
  sable: [234, 218, 172],
  prairie: [182, 199, 132],
  foret: [104, 145, 88],
  marais: [138, 164, 132],
  lande: [192, 170, 124],
  roche: [160, 155, 146],
  cime: [214, 209, 199],
};

export interface MapData {
  base: HTMLCanvasElement;
  heights: Float32Array;
  regions: Uint8Array; // index dans REGION_IDS, 255 = pleine mer
}

export const REGION_IDS: HabitatId[] = ['anse', 'foret', 'lande', 'falaises', 'marais', 'recif', 'ilot'];

const grain = makeNoise2D(WORLD ^ 0x1234);

export const worldToMap = (x: number, y: number) => ({ u: (x - VIEW.x0) / VIEW.size, v: (y - VIEW.y0) / VIEW.size });
export const mapToWorld = (u: number, v: number) => ({ x: VIEW.x0 + u * VIEW.size, y: VIEW.y0 + v * VIEW.size });

/** Génère la carte par tranches (pour ne pas bloquer l'interface). */
export function generateMap(onProgress: (p: number) => void): Promise<MapData> {
  const N = MAP_RES;
  const heights = new Float32Array(N * N);
  const regions = new Uint8Array(N * N);
  const canvas = document.createElement('canvas');
  canvas.width = N;
  canvas.height = N;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(N, N);
  let row = 0;
  return new Promise((resolve) => {
    const step = () => {
      const t0 = performance.now();
      while (row < N && performance.now() - t0 < 12) {
        const v = (row + 0.5) / N;
        for (let col = 0; col < N; col++) {
          const u = (col + 0.5) / N;
          const { x, y } = mapToWorld(u, v);
          const h = heightAt(x, y);
          heights[row * N + col] = h;
          const reg = regionAt(x, y);
          regions[row * N + col] = h < SEA_LEVEL - 0.1 && reg !== 'ilot' ? 255 : REGION_IDS.indexOf(reg);
        }
        row++;
      }
      onProgress(row / N);
      if (row < N) requestAnimationFrame(step);
      else {
        paint(img, heights);
        ctx.putImageData(img, 0, 0);
        resolve({ base: canvas, heights, regions });
      }
    };
    requestAnimationFrame(step);
  });
}

function paint(img: ImageData, H: Float32Array) {
  const N = MAP_RES;
  const d = img.data;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const k = j * N + i;
      const h = H[k];
      const { x, y } = mapToWorld((i + 0.5) / N, (j + 0.5) / N);
      const b = biomeAt(x, y, h);
      let [r, g, bl] = COL[b];
      // ombrage du relief (lumière du nord-ouest)
      const hx = H[k + (i < N - 1 ? 1 : 0)] - H[k - (i > 0 ? 1 : 0)];
      const hy = H[k + (j < N - 1 ? N : 0)] - H[k - (j > 0 ? N : 0)];
      const land = h >= SEA_LEVEL;
      let shade = land ? 1 - (hx + hy) * 9 : 1;
      if (!land) {
        // dégradé de profondeur et vaguelettes
        const depth = Math.min(1, (SEA_LEVEL - h) / 0.25);
        shade = 1.06 - depth * 0.22;
      }
      // grain d'aquarelle
      const n = fbm(grain, i / 14, j / 14, 3) - 0.5;
      shade += n * 0.12;
      // côte à l'encre : voisin de l'autre côté du rivage
      let coast = false;
      if (land) {
        for (const o of [1, -1, N, -N]) {
          const h2 = H[k + o];
          if (h2 !== undefined && h2 < SEA_LEVEL) coast = true;
        }
      }
      // courbes de niveau discrètes
      const contour = land && Math.floor(h * 22) !== Math.floor(H[k + (i < N - 1 ? 1 : 0)] * 22);
      if (coast) {
        r = 40;
        g = 46;
        bl = 60;
        shade = 1;
      } else if (contour) shade *= 0.9;
      d[k * 4] = Math.max(0, Math.min(255, r * shade));
      d[k * 4 + 1] = Math.max(0, Math.min(255, g * shade));
      d[k * 4 + 2] = Math.max(0, Math.min(255, bl * shade));
      d[k * 4 + 3] = 255;
    }
  }
}
