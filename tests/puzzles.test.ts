import { describe, it, expect } from 'vitest';
import PUZZLES from '../src/chess/puzzles.json';
import { PIP_PUZZLE } from '../src/chess/pipPuzzle';
import { verify } from '../scripts/gen-puzzles';
import { Position } from '../src/chess/engine/board';

/** Vérification exacte (sans élagage) : mat forcé, pas plus court, clé et suite uniques. */
describe('problèmes d’échecs générés', () => {
  it('au moins 60 problèmes, identifiants et positions uniques', () => {
    expect(PUZZLES.length).toBeGreaterThanOrEqual(60);
    expect(new Set(PUZZLES.map((p) => p.id)).size).toBe(PUZZLES.length);
    expect(new Set(PUZZLES.map((p) => p.fen)).size).toBe(PUZZLES.length);
    expect(PUZZLES.every((p) => p.n === 2 || p.n === 3)).toBe(true);
  });
  it.each(PUZZLES.map((p) => [p.id, p] as const))('%s : solution unique vérifiée', (_id, p) => {
    expect(verify(p.fen, p.n as 2 | 3)).toEqual(p.line);
  });
  it('le problème de Mochi (fragment 1) : mat en 2, clé unique, coup calme', () => {
    expect(verify(PIP_PUZZLE.fen, 2)).toEqual(PIP_PUZZLE.line);
    const pos = new Position(PIP_PUZZLE.fen);
    const m = pos.moveFromUci(PIP_PUZZLE.line[0])!;
    expect(pos.sq[(m >> 7) & 0x7f]).toBe(0);
  });
});
