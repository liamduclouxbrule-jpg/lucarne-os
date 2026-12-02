import { describe, expect, it } from 'vitest';
import { PLACES, SIDES, placesOn, tourArc, tourPoint } from '../src/world/places';

describe('lieux et tour de l’île', () => {
  it('chaque côté a au moins un lieu, la station est au sud', () => {
    for (const s of SIDES) expect(placesOn(s).length).toBeGreaterThan(0);
    expect(PLACES.find((p) => p.id === 'station')?.side).toBe('sud');
  });
  it('le voilier prend le chemin le plus court', () => {
    const a = tourArc('sud', 'est');
    expect(Math.abs(a.a1 - a.a0)).toBeCloseTo(Math.PI / 2);
    const b = tourArc('sud', 'nord');
    expect(Math.abs(b.a1 - b.a0)).toBeCloseTo(Math.PI);
  });
  it('la route reste en mer, autour du centre', () => {
    for (let a = 0; a < 6.3; a += 0.5) {
      const [x, y] = tourPoint(a);
      expect(Math.hypot(x - 0.5, y - 0.5)).toBeGreaterThan(0.3);
    }
  });
});
