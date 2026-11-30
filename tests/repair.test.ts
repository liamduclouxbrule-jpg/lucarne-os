import { describe, it, expect } from 'vitest';
import { flows, scrambled, applyRot, solutionGrid } from '../src/apps/files/RepairPuzzle';

describe('réparation du relevé 17', () => {
  it('la grille solution laisse passer le signal', () => {
    expect(flows(solutionGrid())).toBe(true);
  });
  it('la position de départ est mélangée (non résolue) et résoluble', () => {
    const rots = scrambled();
    expect(flows(applyRot(rots))).toBe(false);
    expect(flows(applyRot(rots.map(() => 0)))).toBe(true);
  });
});
