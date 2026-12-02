import { describe, it, expect } from 'vitest';
import { Game } from '../src/chess/engine/game';
import { Position, START_FEN } from '../src/chess/engine/board';
import { Searcher, mateIn } from '../src/chess/engine/search';
import { FAMOUS } from '../src/chess/famous';
import { bookMove, BOOK_LINES } from '../src/chess/engine/book';
import { toSan, fromSan } from '../src/chess/engine/notation';

describe('règles du jeu', () => {
  it('mat, pat, 50 coups, triple répétition, matériel insuffisant', () => {
    const mate = Game.fromUci(START_FEN, ['f2f3', 'e7e5', 'g2g4', 'd8h4']);
    expect(mate.outcome()).toEqual({ result: '0-1', reason: 'mat' });
    expect(new Game('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').outcome()?.reason).toBe('pat');
    expect(new Game('7k/8/6K1/8/8/8/8/R7 w - - 100 80').outcome()?.reason).toBe('règle des 50 coups');
    const rep = Game.fromUci(START_FEN, ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8']);
    expect(rep.outcome()?.reason).toBe('triple répétition');
    expect(new Game('8/8/4k3/8/8/2K5/8/6N1 w - - 0 1').outcome()?.reason).toBe('matériel insuffisant');
    expect(new Game('8/8/4k3/8/8/2K5/8/6R1 w - - 0 1').outcome()).toBeNull();
  });
  it('roque, prise en passant et promotion au choix', () => {
    const g = Game.fromUci(START_FEN, ['e2e4', 'a7a6', 'e4e5', 'd7d5']);
    expect(g.play('e5d6')?.san).toBe('exd6');
    const c = new Game('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    expect(c.play('e1g1')?.san).toBe('O-O');
    expect(c.play('e8c8')?.san).toBe('O-O-O');
    const p = new Game('8/P6k/8/8/8/8/8/K7 w - - 0 1');
    expect(p.play('a7a8n')?.san).toBe('a8=N');
  });
  it('notation SAN : désambiguïsation, échec, aller-retour', () => {
    const pos = new Position('7k/8/8/8/8/8/8/R5RK w - - 0 1');
    const m = pos.moveFromUci('a1d1')!;
    expect(toSan(pos, m)).toBe('Rad1');
    expect(fromSan(pos, 'Rad1')).toBe(m);
    expect(toSan(pos, pos.moveFromUci('g1g8')!)).toBe('Rxg8+'.replace('x', ''));
    expect(toSan(pos, m, 'fr')).toBe('Tad1');
  });
  it('PGN exporté avec en-têtes et résultat', () => {
    const g = Game.fromUci(START_FEN, ['f2f3', 'e7e5', 'g2g4', 'd8h4']);
    const pgn = g.pgn({ White: 'Visiteur', Black: 'Mochi' });
    expect(pgn).toContain('[White "Visiteur"]');
    expect(pgn).toContain('1. f3 e5 2. g4 Qh4# 0-1');
  });
});

describe('parties célèbres', () => {
  for (const f of FAMOUS) {
    it(`${f.title} (${f.year}) : chaque coup est légal et la partie finit par un mat`, () => {
      const g = new Game();
      const sans = f.moves.split(' ');
      for (const s of sans) expect(g.playSan(s), `${f.id} : ${s}`).not.toBeNull();
      expect(g.outcome()?.reason).toBe('mat');
      expect(g.outcome()?.result).toBe(f.result);
      for (const k of Object.keys(f.notes)) expect(+k).toBeLessThan(sans.length);
    });
  }
});

describe('livre d’ouvertures', () => {
  it('toutes les lignes sont légales', () => {
    for (const line of BOOK_LINES) {
      const g = new Game();
      for (const u of line.split(' ')) expect(g.play(u), line).not.toBeNull();
    }
  });
  it('propose une suite connue', () => {
    expect(['e2e4', 'd2d4', 'c2c4', 'g1f3']).toContain(bookMove([]));
    expect(bookMove(['e2e4', 'e7e5'], () => 0)).toBe('g1f3');
    expect(bookMove(['a2a3'])).toBeNull();
  });
});

describe('recherche', () => {
  it('trouve un mat en 2 et ne détruit pas la position', () => {
    const fen = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';
    const pos = new Position(fen);
    const r = new Searcher().search(pos, { timeMs: 2000 });
    expect(r.uci).toBe('h5f7');
    expect(r.score).toBeGreaterThan(29000);
    expect(pos.fen()).toBe(fen);
  });
  it('ne laisse pas une dame en prise', () => {
    const pos = new Position('rnb1kbnr/pppp1ppp/8/4p1q1/4P3/3P4/PPP2PPP/RNBQKBNR w KQkq - 1 3');
    const r = new Searcher().search(pos, { timeMs: 800 });
    expect(r.uci).toBe('c1g5');
  });
  it('le solveur exact de mats est cohérent', () => {
    expect(mateIn(new Position('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1'), 1)).toBe(true);
    expect(mateIn(new Position('6k1/5pp1/7p/8/8/8/5PPP/3R2K1 w - - 0 1'), 2)).toBe(false);
  });
});
