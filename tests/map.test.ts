import { describe, it, expect } from 'vitest';
import { parseGoto, isSecretSpot } from '../src/apps/map/MapApp';
import { SECRET_GRID, heightAt, HABITATS, SEA_LEVEL, toGrid, fromGrid } from '../src/world/island';

describe('carte de Velune', () => {
  it('lit les coordonnées sous plusieurs formes', () => {
    expect(parseGoto('E 865 · N 865')).toEqual({ e: 865, n: 865 });
    expect(parseGoto('865, 865')).toEqual({ e: 865, n: 865 });
    expect(parseGoto('e512 n488')).toEqual({ e: 512, n: 488 });
    expect(parseGoto('bonjour')).toBeNull();
    expect(parseGoto('5000 3')).toBeNull();
  });
  it('les coordonnées cachées pointent sur l’îlot, qui est bien une terre', () => {
    expect(isSecretSpot(SECRET_GRID.e, SECRET_GRID.n)).toBe(true);
    expect(isSecretSpot(500, 500)).toBe(false);
    const w = fromGrid(SECRET_GRID.e, SECRET_GRID.n);
    expect(heightAt(w.x, w.y)).toBeGreaterThan(SEA_LEVEL);
    expect(toGrid(w.x, w.y)).toEqual(SECRET_GRID);
  });
  it('chaque région visible est sur la terre ferme', () => {
    for (const h of Object.values(HABITATS)) if (h.id !== 'recif') expect(heightAt(h.c[0], h.c[1]), h.id).toBeGreaterThan(SEA_LEVEL);
  });
});
