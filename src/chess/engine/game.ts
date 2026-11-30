import { mFrom, mTo, moveToUci, Position, START_FEN, WHITE } from './board';
import { toSan, fromSan } from './notation';

export interface PlayedMove {
  uci: string;
  san: string;
  sanFr: string;
  move: number;
  fen: string;
}

export type Outcome = { result: '1-0' | '0-1' | '1/2-1/2'; reason: 'mat' | 'pat' | 'règle des 50 coups' | 'triple répétition' | 'matériel insuffisant' | 'abandon' } | null;

/** Partie en cours : règles complètes, historique, fin de partie, PGN. */
export class Game {
  readonly startFen: string;
  pos: Position;
  moves: PlayedMove[] = [];
  resigned: 0 | 1 | null = null;

  constructor(fen = START_FEN) {
    this.startFen = fen;
    this.pos = new Position(fen);
  }

  static fromUci(fen: string, ucis: string[]): Game {
    const g = new Game(fen);
    for (const u of ucis) g.play(u);
    return g;
  }

  get turn() {
    return this.pos.side;
  }
  fen() {
    return this.pos.fen();
  }
  legal(): number[] {
    return this.pos.legalMoves();
  }
  targetsFrom(sq: number): number[] {
    return this.legal().filter((m) => mFrom(m) === sq);
  }
  lastMove(): PlayedMove | undefined {
    return this.moves[this.moves.length - 1];
  }

  play(uci: string): PlayedMove | null {
    if (this.outcome()) return null;
    const m = this.pos.moveFromUci(uci);
    if (m === null) return null;
    const san = toSan(this.pos, m, 'en');
    const sanFr = toSan(this.pos, m, 'fr');
    this.pos.make(m);
    const pm = { uci: moveToUci(m), san, sanFr, move: m, fen: this.pos.fen() };
    this.moves.push(pm);
    return pm;
  }

  playSan(san: string): PlayedMove | null {
    const m = fromSan(this.pos, san);
    return m === null ? null : this.play(moveToUci(m));
  }

  undo(): boolean {
    if (!this.moves.length) return false;
    this.moves.pop();
    this.pos.unmake();
    this.resigned = null;
    return true;
  }

  outcome(): Outcome {
    if (this.resigned !== null) return { result: this.resigned === WHITE ? '0-1' : '1-0', reason: 'abandon' };
    const p = this.pos;
    if (p.legalMoves().length === 0) return p.inCheck() ? { result: p.side === WHITE ? '0-1' : '1-0', reason: 'mat' } : { result: '1/2-1/2', reason: 'pat' };
    if (p.half >= 100) return { result: '1/2-1/2', reason: 'règle des 50 coups' };
    if (p.repetitions() >= 2) return { result: '1/2-1/2', reason: 'triple répétition' };
    if (p.insufficient()) return { result: '1/2-1/2', reason: 'matériel insuffisant' };
    return null;
  }

  pgn(meta: Record<string, string> = {}): string {
    const o = this.outcome();
    const tags: Record<string, string> = { Event: 'Partie amicale', Site: 'Station de l’Anse du Phare, Velune', Date: new Date().toISOString().slice(0, 10).replace(/-/g, '.'), Round: '-', White: '?', Black: '?', Result: o?.result ?? '*', ...meta };
    if (this.startFen !== START_FEN) {
      tags.SetUp = '1';
      tags.FEN = this.startFen;
    }
    const head = Object.entries(tags)
      .map(([k, v]) => `[${k} "${v}"]`)
      .join('\n');
    const startPos = new Position(this.startFen);
    let num = startPos.full;
    let white = startPos.side === WHITE;
    const parts: string[] = [];
    this.moves.forEach((m, i) => {
      if (white) parts.push(`${num}.`);
      else if (i === 0) parts.push(`${num}...`);
      parts.push(m.san);
      if (!white) num++;
      white = !white;
    });
    parts.push(o?.result ?? '*');
    const lines: string[] = [];
    let line = '';
    for (const t of parts) {
      if ((line + ' ' + t).length > 80) {
        lines.push(line);
        line = t;
      } else line = line ? `${line} ${t}` : t;
    }
    lines.push(line);
    return `${head}\n\n${lines.join('\n')}\n`;
  }
}

export const squareOf = (m: number) => ({ from: mFrom(m), to: mTo(m) });
