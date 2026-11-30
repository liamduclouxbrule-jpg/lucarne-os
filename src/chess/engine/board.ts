/**
 * Moteur d'échecs de Lucarne — représentation 0x88, hachage de Zobrist, coups pseudo-légaux
 * filtrés par test d'échec. Écrit de zéro, sans bibliothèque.
 */
import { EG_TABLE, MG_TABLE, PHASE_INC } from './pst';

export const WHITE = 0;
export const BLACK = 1;
export const PAWN = 1;
export const KNIGHT = 2;
export const BISHOP = 3;
export const ROOK = 4;
export const QUEEN = 5;
export const KING = 6;
export const BLACK_BIT = 8;

export const typeOf = (p: number) => p & 7;
export const colorOf = (p: number) => p >> 3;

// Encodage d'un coup sur 32 bits
export const F_CAP = 1 << 17;
export const F_EP = 1 << 18;
export const F_CASTLE = 1 << 19;
export const F_DOUBLE = 1 << 20;
export const mFrom = (m: number) => m & 0x7f;
export const mTo = (m: number) => (m >> 7) & 0x7f;
export const mPromo = (m: number) => (m >> 14) & 7;
export const encode = (from: number, to: number, promo = 0, flags = 0) => from | (to << 7) | (promo << 14) | flags;

export const WK = 1;
export const WQ = 2;
export const BK = 4;
export const BQ = 8;

export const sqName = (s: number) => 'abcdefgh'[s & 7] + ((s >> 4) + 1);
export const sqParse = (n: string) => (n.charCodeAt(1) - 49) * 16 + (n.charCodeAt(0) - 97);
export const moveToUci = (m: number) => sqName(mFrom(m)) + sqName(mTo(m)) + (mPromo(m) ? ' nbrq'[mPromo(m) - 1] : '');

export const N_OFF = [-33, -31, -18, -14, 14, 18, 31, 33];
export const K_OFF = [-17, -16, -15, -1, 1, 15, 16, 17];
export const B_DIR = [-17, -15, 15, 17];
export const R_DIR = [-16, -1, 1, 16];

// --- Zobrist (graine fixe → hachage reproductible) ------------------------
function rng32(seed: number) {
  let s = seed >>> 0;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s | 0;
  };
}
const R = rng32(0x9e3779b1);
const Z_PIECE_LO = new Int32Array(16 * 128).map(() => R());
const Z_PIECE_HI = new Int32Array(16 * 128).map(() => R());
const Z_CASTLE_LO = new Int32Array(16).map(() => R());
const Z_CASTLE_HI = new Int32Array(16).map(() => R());
const Z_EP_LO = new Int32Array(8).map(() => R());
const Z_EP_HI = new Int32Array(8).map(() => R());
const Z_SIDE_LO = R();
const Z_SIDE_HI = R();

const CASTLE_MASK = new Int8Array(128).fill(15);
CASTLE_MASK[0] = 15 & ~WQ;
CASTLE_MASK[7] = 15 & ~WK;
CASTLE_MASK[4] = 15 & ~(WK | WQ);
CASTLE_MASK[112] = 15 & ~BQ;
CASTLE_MASK[119] = 15 & ~BK;
CASTLE_MASK[116] = 15 & ~(BK | BQ);

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const MAX_STACK = 1024;
const PIECE_CHARS = ' PNBRQK  pnbrqk';

export class Position {
  sq = new Int8Array(128);
  side = WHITE;
  castle = 0;
  ep = -1;
  half = 0;
  full = 1;
  king = [0, 0];
  hashLo = 0;
  hashHi = 0;
  mg = [0, 0];
  eg = [0, 0];
  phase = 0;
  count = new Int8Array(16);
  // pile d'annulation
  private sp = 0;
  private uMove = new Int32Array(MAX_STACK);
  private uCap = new Int8Array(MAX_STACK);
  private uCastle = new Int8Array(MAX_STACK);
  private uEp = new Int16Array(MAX_STACK);
  private uHalf = new Int16Array(MAX_STACK);
  private uLo = new Int32Array(MAX_STACK);
  private uHi = new Int32Array(MAX_STACK);
  // historique des positions (répétitions)
  histLo = new Int32Array(MAX_STACK + 512);
  histHi = new Int32Array(MAX_STACK + 512);
  histLen = 0;

  constructor(fen = START_FEN) {
    this.load(fen);
  }

  // --- pièces ---------------------------------------------------------------
  private add(p: number, s: number) {
    this.sq[s] = p;
    const i = p * 128 + s;
    this.hashLo ^= Z_PIECE_LO[i];
    this.hashHi ^= Z_PIECE_HI[i];
    const c = p >> 3;
    this.mg[c] += MG_TABLE[i];
    this.eg[c] += EG_TABLE[i];
    this.phase += PHASE_INC[p & 7];
    this.count[p]++;
  }
  private remove(p: number, s: number) {
    this.sq[s] = 0;
    const i = p * 128 + s;
    this.hashLo ^= Z_PIECE_LO[i];
    this.hashHi ^= Z_PIECE_HI[i];
    const c = p >> 3;
    this.mg[c] -= MG_TABLE[i];
    this.eg[c] -= EG_TABLE[i];
    this.phase -= PHASE_INC[p & 7];
    this.count[p]--;
  }

  load(fen: string) {
    const [placement, side = 'w', castle = '-', ep = '-', half = '0', full = '1'] = fen.trim().split(/\s+/);
    this.sq.fill(0);
    this.count.fill(0);
    this.mg = [0, 0];
    this.eg = [0, 0];
    this.phase = 0;
    this.hashLo = 0;
    this.hashHi = 0;
    const rows = placement.split('/');
    if (rows.length !== 8) throw new Error('FEN invalide');
    for (let r = 0; r < 8; r++) {
      let f = 0;
      for (const ch of rows[r]) {
        if (/\d/.test(ch)) f += +ch;
        else {
          const idx = PIECE_CHARS.indexOf(ch);
          if (idx <= 0) throw new Error('FEN invalide');
          const s = (7 - r) * 16 + f;
          this.add(idx, s);
          if ((idx & 7) === KING) this.king[idx >> 3] = s;
          f++;
        }
      }
    }
    this.side = side === 'b' ? BLACK : WHITE;
    this.castle = (castle.includes('K') ? WK : 0) | (castle.includes('Q') ? WQ : 0) | (castle.includes('k') ? BK : 0) | (castle.includes('q') ? BQ : 0);
    this.ep = ep === '-' ? -1 : sqParse(ep);
    this.half = +half || 0;
    this.full = +full || 1;
    this.hashLo ^= Z_CASTLE_LO[this.castle];
    this.hashHi ^= Z_CASTLE_HI[this.castle];
    if (this.ep >= 0) {
      this.hashLo ^= Z_EP_LO[this.ep & 7];
      this.hashHi ^= Z_EP_HI[this.ep & 7];
    }
    if (this.side === BLACK) {
      this.hashLo ^= Z_SIDE_LO;
      this.hashHi ^= Z_SIDE_HI;
    }
    this.sp = 0;
    this.histLen = 1;
    this.histLo[0] = this.hashLo;
    this.histHi[0] = this.hashHi;
  }

  fen(): string {
    const rows: string[] = [];
    for (let r = 7; r >= 0; r--) {
      let row = '';
      let empty = 0;
      for (let f = 0; f < 8; f++) {
        const p = this.sq[r * 16 + f];
        if (!p) empty++;
        else {
          if (empty) row += empty;
          empty = 0;
          row += PIECE_CHARS[p];
        }
      }
      if (empty) row += empty;
      rows.push(row);
    }
    const c = (this.castle & WK ? 'K' : '') + (this.castle & WQ ? 'Q' : '') + (this.castle & BK ? 'k' : '') + (this.castle & BQ ? 'q' : '');
    return `${rows.join('/')} ${this.side ? 'b' : 'w'} ${c || '-'} ${this.ep >= 0 ? sqName(this.ep) : '-'} ${this.half} ${this.full}`;
  }

  clone(): Position {
    const p = new Position(this.fen());
    p.histLo.set(this.histLo.subarray(0, this.histLen));
    p.histHi.set(this.histHi.subarray(0, this.histLen));
    p.histLen = this.histLen;
    return p;
  }

  // --- attaques -------------------------------------------------------------
  attacked(s: number, by: number): boolean {
    const sq = this.sq;
    const c = by << 3;
    if (by === WHITE) {
      if ((s - 15) & 0x88 ? false : sq[s - 15] === PAWN) return true;
      if ((s - 17) & 0x88 ? false : sq[s - 17] === PAWN) return true;
    } else {
      if ((s + 15) & 0x88 ? false : sq[s + 15] === (PAWN | BLACK_BIT)) return true;
      if ((s + 17) & 0x88 ? false : sq[s + 17] === (PAWN | BLACK_BIT)) return true;
    }
    const kn = KNIGHT | c;
    for (let i = 0; i < 8; i++) {
      const t = s + N_OFF[i];
      if (!(t & 0x88) && sq[t] === kn) return true;
    }
    const kg = KING | c;
    for (let i = 0; i < 8; i++) {
      const t = s + K_OFF[i];
      if (!(t & 0x88) && sq[t] === kg) return true;
    }
    const bq1 = BISHOP | c;
    const qq = QUEEN | c;
    for (let i = 0; i < 4; i++) {
      const d = B_DIR[i];
      let t = s + d;
      while (!(t & 0x88)) {
        const p = sq[t];
        if (p) {
          if (p === bq1 || p === qq) return true;
          break;
        }
        t += d;
      }
    }
    const rq1 = ROOK | c;
    for (let i = 0; i < 4; i++) {
      const d = R_DIR[i];
      let t = s + d;
      while (!(t & 0x88)) {
        const p = sq[t];
        if (p) {
          if (p === rq1 || p === qq) return true;
          break;
        }
        t += d;
      }
    }
    return false;
  }

  inCheck(): boolean {
    return this.attacked(this.king[this.side], this.side ^ 1);
  }

  // --- génération -----------------------------------------------------------
  /** Coups pseudo-légaux écrits dans `buf` à partir de `n`. Renvoie le nouvel indice de fin. */
  gen(buf: Int32Array, n: number, noisyOnly = false): number {
    const sq = this.sq;
    const us = this.side;
    const them = us ^ 1;
    const uc = us << 3;
    const dir = us === WHITE ? 16 : -16;
    const startRank = us === WHITE ? 1 : 6;
    const promoRank = us === WHITE ? 6 : 1;
    for (let s = 0; s < 128; s++) {
      if (s & 0x88) {
        s += 7;
        continue;
      }
      const p = sq[s];
      if (!p || p >> 3 !== us) continue;
      const t = p & 7;
      if (t === PAWN) {
        const rank = s >> 4;
        const to = s + dir;
        if (!sq[to]) {
          if (rank === promoRank) {
            buf[n++] = encode(s, to, QUEEN);
            if (!noisyOnly) {
              buf[n++] = encode(s, to, KNIGHT);
              buf[n++] = encode(s, to, ROOK);
              buf[n++] = encode(s, to, BISHOP);
            }
          } else if (!noisyOnly) {
            buf[n++] = encode(s, to);
            if (rank === startRank && !sq[to + dir]) buf[n++] = encode(s, to + dir, 0, F_DOUBLE);
          }
        }
        for (let k = 0; k < 2; k++) {
          const x = s + dir + (k ? 1 : -1);
          if (x & 0x88) continue;
          const q = sq[x];
          if (q && q >> 3 === them) {
            if (rank === promoRank) {
              buf[n++] = encode(s, x, QUEEN, F_CAP);
              buf[n++] = encode(s, x, KNIGHT, F_CAP);
              buf[n++] = encode(s, x, ROOK, F_CAP);
              buf[n++] = encode(s, x, BISHOP, F_CAP);
            } else buf[n++] = encode(s, x, 0, F_CAP);
          } else if (x === this.ep) buf[n++] = encode(s, x, 0, F_CAP | F_EP);
        }
      } else if (t === KNIGHT || t === KING) {
        const offs = t === KNIGHT ? N_OFF : K_OFF;
        for (let i = 0; i < 8; i++) {
          const x = s + offs[i];
          if (x & 0x88) continue;
          const q = sq[x];
          if (!q) {
            if (!noisyOnly) buf[n++] = encode(s, x);
          } else if (q >> 3 === them) buf[n++] = encode(s, x, 0, F_CAP);
        }
        if (t === KING && !noisyOnly) {
          if (us === WHITE && s === 4) {
            if (this.castle & WK && !sq[5] && !sq[6] && sq[7] === ROOK && !this.attacked(4, them) && !this.attacked(5, them) && !this.attacked(6, them))
              buf[n++] = encode(4, 6, 0, F_CASTLE);
            if (this.castle & WQ && !sq[3] && !sq[2] && !sq[1] && sq[0] === ROOK && !this.attacked(4, them) && !this.attacked(3, them) && !this.attacked(2, them))
              buf[n++] = encode(4, 2, 0, F_CASTLE);
          } else if (us === BLACK && s === 116) {
            if (this.castle & BK && !sq[117] && !sq[118] && sq[119] === (ROOK | BLACK_BIT) && !this.attacked(116, them) && !this.attacked(117, them) && !this.attacked(118, them))
              buf[n++] = encode(116, 118, 0, F_CASTLE);
            if (this.castle & BQ && !sq[115] && !sq[114] && !sq[113] && sq[112] === (ROOK | BLACK_BIT) && !this.attacked(116, them) && !this.attacked(115, them) && !this.attacked(114, them))
              buf[n++] = encode(116, 114, 0, F_CASTLE);
          }
        }
      } else {
        const dirs = t === BISHOP ? B_DIR : t === ROOK ? R_DIR : K_OFF;
        for (let i = 0; i < dirs.length; i++) {
          const d = dirs[i];
          let x = s + d;
          while (!(x & 0x88)) {
            const q = sq[x];
            if (!q) {
              if (!noisyOnly) buf[n++] = encode(s, x);
            } else {
              if (q >> 3 === them) buf[n++] = encode(s, x, 0, F_CAP);
              break;
            }
            x += d;
          }
        }
      }
    }
    void uc;
    return n;
  }

  // --- jouer / annuler --------------------------------------------------------
  /** Joue un coup pseudo-légal. Renvoie faux (et annule) s'il laisse le roi en échec. */
  make(m: number): boolean {
    const from = m & 0x7f;
    const to = (m >> 7) & 0x7f;
    const promo = (m >> 14) & 7;
    const sq = this.sq;
    const p = sq[from];
    const us = this.side;
    const sp = this.sp++;
    this.uMove[sp] = m;
    this.uCastle[sp] = this.castle;
    this.uEp[sp] = this.ep;
    this.uHalf[sp] = this.half;
    this.uLo[sp] = this.hashLo;
    this.uHi[sp] = this.hashHi;

    this.hashLo ^= Z_CASTLE_LO[this.castle];
    this.hashHi ^= Z_CASTLE_HI[this.castle];
    if (this.ep >= 0) {
      this.hashLo ^= Z_EP_LO[this.ep & 7];
      this.hashHi ^= Z_EP_HI[this.ep & 7];
    }
    let cap = 0;
    if (m & F_EP) {
      const cs = to + (us === WHITE ? -16 : 16);
      cap = sq[cs];
      this.remove(cap, cs);
    } else if (m & F_CAP) {
      cap = sq[to];
      this.remove(cap, to);
    }
    this.uCap[sp] = cap;
    this.remove(p, from);
    this.add(promo ? promo | (us << 3) : p, to);
    if (m & F_CASTLE) {
      const rook = ROOK | (us << 3);
      if (to > from) {
        this.remove(rook, from + 3);
        this.add(rook, from + 1);
      } else {
        this.remove(rook, from - 4);
        this.add(rook, from - 1);
      }
    }
    if ((p & 7) === KING) this.king[us] = to;
    this.castle &= CASTLE_MASK[from] & CASTLE_MASK[to];
    this.ep = m & F_DOUBLE ? (from + to) >> 1 : -1;
    this.hashLo ^= Z_CASTLE_LO[this.castle];
    this.hashHi ^= Z_CASTLE_HI[this.castle];
    if (this.ep >= 0) {
      this.hashLo ^= Z_EP_LO[this.ep & 7];
      this.hashHi ^= Z_EP_HI[this.ep & 7];
    }
    this.half = (p & 7) === PAWN || cap ? 0 : this.half + 1;
    if (us === BLACK) this.full++;
    this.side = us ^ 1;
    this.hashLo ^= Z_SIDE_LO;
    this.hashHi ^= Z_SIDE_HI;
    this.histLo[this.histLen] = this.hashLo;
    this.histHi[this.histLen] = this.hashHi;
    this.histLen++;
    if (this.attacked(this.king[us], us ^ 1)) {
      this.unmake();
      return false;
    }
    return true;
  }

  unmake() {
    const sp = --this.sp;
    const m = this.uMove[sp];
    const from = m & 0x7f;
    const to = (m >> 7) & 0x7f;
    const promo = (m >> 14) & 7;
    this.histLen--;
    const us = this.side ^ 1;
    this.side = us;
    const p = this.sq[to];
    this.remove(p, to);
    this.add(promo ? PAWN | (us << 3) : p, from);
    if (m & F_CASTLE) {
      const rook = ROOK | (us << 3);
      if (to > from) {
        this.remove(rook, from + 1);
        this.add(rook, from + 3);
      } else {
        this.remove(rook, from - 1);
        this.add(rook, from - 4);
      }
    }
    const cap = this.uCap[sp];
    if (cap) {
      if (m & F_EP) this.add(cap, to + (us === WHITE ? -16 : 16));
      else this.add(cap, to);
    }
    if ((p & 7) === KING) this.king[us] = from;
    this.castle = this.uCastle[sp];
    this.ep = this.uEp[sp];
    this.half = this.uHalf[sp];
    this.hashLo = this.uLo[sp];
    this.hashHi = this.uHi[sp];
    if (us === BLACK) this.full--;
  }

  makeNull() {
    const sp = this.sp++;
    this.uMove[sp] = 0;
    this.uEp[sp] = this.ep;
    this.uLo[sp] = this.hashLo;
    this.uHi[sp] = this.hashHi;
    this.uHalf[sp] = this.half;
    if (this.ep >= 0) {
      this.hashLo ^= Z_EP_LO[this.ep & 7];
      this.hashHi ^= Z_EP_HI[this.ep & 7];
    }
    this.ep = -1;
    this.side ^= 1;
    this.hashLo ^= Z_SIDE_LO;
    this.hashHi ^= Z_SIDE_HI;
    this.half++;
    this.histLo[this.histLen] = this.hashLo;
    this.histHi[this.histLen] = this.hashHi;
    this.histLen++;
  }

  unmakeNull() {
    const sp = --this.sp;
    this.histLen--;
    this.side ^= 1;
    this.ep = this.uEp[sp];
    this.hashLo = this.uLo[sp];
    this.hashHi = this.uHi[sp];
    this.half = this.uHalf[sp];
  }

  /** Répétition dans l'historique depuis le dernier coup irréversible (`times` occurrences antérieures). */
  repetitions(): number {
    let n = 0;
    const lo = this.hashLo;
    const hi = this.hashHi;
    const stop = Math.max(0, this.histLen - 1 - this.half);
    for (let i = this.histLen - 3; i >= stop; i -= 2) if (this.histLo[i] === lo && this.histHi[i] === hi) n++;
    return n;
  }

  /** Matériel insuffisant pour mater (règles FIDE simplifiées). */
  insufficient(): boolean {
    const c = this.count;
    if (c[PAWN] || c[PAWN | 8] || c[ROOK] || c[ROOK | 8] || c[QUEEN] || c[QUEEN | 8]) return false;
    const wMinor = c[KNIGHT] + c[BISHOP];
    const bMinor = c[KNIGHT | 8] + c[BISHOP | 8];
    if (wMinor + bMinor <= 1) return true;
    if (c[KNIGHT] === 0 && c[KNIGHT | 8] === 0 && c[BISHOP] <= 1 && c[BISHOP | 8] <= 1 && wMinor === 1 && bMinor === 1) {
      // fous de même couleur
      let colors = 0;
      for (let s = 0; s < 128; s++) if (!(s & 0x88) && (this.sq[s] & 7) === BISHOP) colors |= 1 << (((s >> 4) + (s & 7)) & 1);
      return colors !== 3;
    }
    return false;
  }

  /** Liste des coups légaux. */
  legalMoves(): number[] {
    const buf = new Int32Array(256);
    const n = this.gen(buf, 0);
    const out: number[] = [];
    for (let i = 0; i < n; i++) {
      if (this.make(buf[i])) {
        out.push(buf[i]);
        this.unmake();
      }
    }
    return out;
  }

  moveFromUci(uci: string): number | null {
    const from = sqParse(uci.slice(0, 2));
    const to = sqParse(uci.slice(2, 4));
    const promoCh = uci[4];
    const promo = promoCh ? ' nbrq'.indexOf(promoCh) + 1 : 0;
    for (const m of this.legalMoves()) if (mFrom(m) === from && mTo(m) === to && mPromo(m) === promo) return m;
    return null;
  }
}

/** Compte les feuilles de l'arbre des coups légaux (validation du générateur). */
export function perft(pos: Position, depth: number, bufs: Int32Array[] = []): number {
  if (depth === 0) return 1;
  const buf = (bufs[depth] ??= new Int32Array(256));
  const n = pos.gen(buf, 0);
  let total = 0;
  for (let i = 0; i < n; i++) {
    if (!pos.make(buf[i])) continue;
    total += depth === 1 ? 1 : perft(pos, depth - 1, bufs);
    pos.unmake();
  }
  return total;
}
