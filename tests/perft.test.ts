import { describe, it, expect } from 'vitest';
import { Position, perft, START_FEN } from '../src/chess/engine/board';

const KIWIPETE = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';
const POS3 = '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1';
const POS4 = 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1';
const POS5 = 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8';

describe('perft — validation du générateur de coups', () => {
  it('position initiale, profondeurs 1 à 5', () => {
    const p = new Position(START_FEN);
    expect([1, 2, 3, 4, 5].map((d) => perft(p, d))).toEqual([20, 400, 8902, 197281, 4865609]);
    expect(p.fen()).toBe(START_FEN);
  });
  it('« Kiwipete », profondeurs 1 à 4', () => {
    const p = new Position(KIWIPETE);
    expect([1, 2, 3, 4].map((d) => perft(p, d))).toEqual([48, 2039, 97862, 4085603]);
  });
  it('position 3 (finale, prise en passant et échecs à la découverte), profondeurs 1 à 5', () => {
    const p = new Position(POS3);
    expect([1, 2, 3, 4, 5].map((d) => perft(p, d))).toEqual([14, 191, 2812, 43238, 674624]);
  });
  it('position 4 (promotions, roques), profondeurs 1 à 4', () => {
    const p = new Position(POS4);
    expect([1, 2, 3, 4].map((d) => perft(p, d))).toEqual([6, 264, 9467, 422333]);
  });
  it('position 5, profondeurs 1 à 3', () => {
    const p = new Position(POS5);
    expect([1, 2, 3].map((d) => perft(p, d))).toEqual([44, 1486, 62379]);
  });
  it('le hachage est restauré après jouer/annuler', () => {
    const p = new Position(KIWIPETE);
    const lo = p.hashLo;
    const hi = p.hashHi;
    perft(p, 3);
    expect([p.hashLo, p.hashHi]).toEqual([lo, hi]);
    expect(p.fen()).toBe(KIWIPETE);
    // même position par deux chemins → même hachage
    const a = new Position();
    for (const u of ['g1f3', 'g8f6', 'b1c3']) a.make(a.moveFromUci(u)!);
    const b = new Position();
    for (const u of ['b1c3', 'g8f6', 'g1f3']) b.make(b.moveFromUci(u)!);
    expect([a.hashLo, a.hashHi]).toEqual([b.hashLo, b.hashHi]);
    expect(new Position(a.fen()).hashLo).toBe(a.hashLo);
  });
});
