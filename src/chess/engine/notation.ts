import { BISHOP, F_CAP, F_CASTLE, KING, KNIGHT, mFrom, mPromo, mTo, PAWN, QUEEN, ROOK, sqName, type Position } from './board';

const EN = ['', '', 'N', 'B', 'R', 'Q', 'K'];
const FR = ['', '', 'C', 'F', 'T', 'D', 'R'];

/** Notation algébrique (SAN) d'un coup légal. `lang` : 'en' (PGN) ou 'fr' (affichage). */
export function toSan(pos: Position, m: number, lang: 'en' | 'fr' = 'en'): string {
  const letters = lang === 'fr' ? FR : EN;
  const from = mFrom(m);
  const to = mTo(m);
  const piece = pos.sq[from] & 7;
  let san: string;
  if (m & F_CASTLE) san = to > from ? 'O-O' : 'O-O-O';
  else {
    const cap = (m & F_CAP) !== 0;
    if (piece === PAWN) {
      san = (cap ? sqName(from)[0] + 'x' : '') + sqName(to);
      const pr = mPromo(m);
      if (pr) san += '=' + letters[pr];
    } else {
      let dis = '';
      const others = pos.legalMoves().filter((x) => x !== m && mTo(x) === to && (pos.sq[mFrom(x)] & 7) === piece);
      if (others.length) {
        const sameFile = others.some((x) => (mFrom(x) & 7) === (from & 7));
        const sameRank = others.some((x) => mFrom(x) >> 4 === from >> 4);
        if (!sameFile) dis = sqName(from)[0];
        else if (!sameRank) dis = sqName(from)[1];
        else dis = sqName(from);
      }
      san = letters[piece] + dis + (cap ? 'x' : '') + sqName(to);
    }
  }
  pos.make(m);
  if (pos.inCheck()) san += pos.legalMoves().length === 0 ? '#' : '+';
  pos.unmake();
  return san;
}

const clean = (s: string) => s.replace(/[+#!?]/g, '').replace(/0/g, 'O').replace(/^([NBRQK])/, '$1');

/** Retrouve un coup légal à partir de sa notation SAN (anglaise). */
export function fromSan(pos: Position, san: string): number | null {
  const target = clean(san.trim());
  for (const m of pos.legalMoves()) if (clean(toSan(pos, m, 'en')) === target) return m;
  // tolérance : promotion sans « = »
  for (const m of pos.legalMoves()) if (clean(toSan(pos, m, 'en')).replace('=', '') === target.replace('=', '')) return m;
  return null;
}

export const PIECE_TYPES = { PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING };
