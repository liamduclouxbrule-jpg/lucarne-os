import { F_CAP, KING, mFrom, mPromo, mTo, moveToUci, PAWN, QUEEN, type Position } from './board';
import { evaluate } from './eval';
import { PIECE_VALUE } from './pst';

/**
 * Recherche : negamax alpha-bêta (PVS), approfondissement itératif, table de transposition
 * (Zobrist), quiescence, MVV-LVA, coups killer, heuristique d'historique, extension d'échec,
 * élagage du coup nul et réductions des coups tardifs.
 */
export const MATE = 30000;
export const INF = 32000;
const MAX_PLY = 96;
const TT_BITS = 20;
const TT_SIZE = 1 << TT_BITS;
const TT_MASK = TT_SIZE - 1;
const EXACT = 1;
const LOWER = 2;
const UPPER = 3;

export interface SearchInfo {
  depth: number;
  score: number;
  mate: number | null;
  nodes: number;
  nps: number;
  time: number;
  pv: string[];
  /** Scores (approximatifs) des coups racine à la dernière itération complète. */
  root: { move: string; score: number }[];
}

export interface SearchOptions {
  timeMs: number;
  maxDepth?: number;
  onInfo?: (i: SearchInfo) => void;
  /** Coups racine autorisés (UCI). */
  only?: string[];
}

export interface SearchResult {
  move: number;
  uci: string;
  score: number;
  depth: number;
  pv: string[];
  nodes: number;
  root: { move: string; score: number }[];
}

export class Searcher {
  private ttLo = new Int32Array(TT_SIZE);
  private ttHi = new Int32Array(TT_SIZE);
  private ttMove = new Int32Array(TT_SIZE);
  private ttScore = new Int16Array(TT_SIZE);
  private ttDepth = new Int8Array(TT_SIZE);
  private ttFlag = new Int8Array(TT_SIZE);
  private killers = new Int32Array(MAX_PLY * 2);
  private history = new Int32Array(16 * 128);
  private pv: Int32Array[] = Array.from({ length: MAX_PLY + 1 }, () => new Int32Array(MAX_PLY + 1));
  private pvLen = new Int32Array(MAX_PLY + 1);
  private bufs: Int32Array[] = Array.from({ length: MAX_PLY + 1 }, () => new Int32Array(256));
  private scores: Int32Array[] = Array.from({ length: MAX_PLY + 1 }, () => new Int32Array(256));
  private nodes = 0;
  private deadline = 0;
  private stopped = false;
  private externalStop = false;
  private rootScores = new Map<number, number>();
  private only: Set<number> | null = null;
  private pos!: Position;

  stop() {
    this.externalStop = true;
  }

  clear() {
    this.ttLo.fill(0);
    this.ttHi.fill(0);
    this.ttMove.fill(0);
    this.ttDepth.fill(0);
    this.ttFlag.fill(0);
    this.history.fill(0);
  }

  search(pos: Position, opts: SearchOptions): SearchResult {
    this.pos = pos;
    this.nodes = 0;
    this.stopped = false;
    this.externalStop = false;
    this.killers.fill(0);
    for (let i = 0; i < this.history.length; i++) this.history[i] >>= 2;
    const start = performance.now();
    this.deadline = start + opts.timeMs;
    const legal = pos.legalMoves();
    this.only = opts.only ? new Set(legal.filter((m) => opts.only!.includes(moveToUci(m)))) : null;
    const candidates = this.only ? [...this.only] : legal;
    let best: SearchResult = { move: candidates[0] ?? 0, uci: candidates[0] ? moveToUci(candidates[0]) : '', score: 0, depth: 0, pv: [], nodes: 0, root: [] };
    if (candidates.length === 0) return best;
    const maxDepth = Math.min(opts.maxDepth ?? 64, MAX_PLY - 8);
    let prev = 0;
    for (let depth = 1; depth <= maxDepth; depth++) {
      this.rootScores.clear();
      // fenêtre d'aspiration
      let alpha = -INF;
      let beta = INF;
      if (depth >= 5) {
        alpha = prev - 40;
        beta = prev + 40;
      }
      let score: number;
      for (;;) {
        score = this.alphaBeta(depth, alpha, beta, 0, true, true);
        if (this.stopped) break;
        if (score <= alpha) alpha = Math.max(-INF, alpha - 200);
        else if (score >= beta) beta = Math.min(INF, beta + 200);
        else break;
        if (alpha <= -INF + 1 && beta >= INF - 1) {
          score = this.alphaBeta(depth, -INF, INF, 0, true, true);
          break;
        }
      }
      if (this.stopped && depth > 1) break;
      prev = score;
      const pvMoves: string[] = [];
      for (let i = 0; i < this.pvLen[0]; i++) pvMoves.push(moveToUci(this.pv[0][i]));
      const bestMove = this.pvLen[0] > 0 ? this.pv[0][0] : best.move;
      const root = [...this.rootScores.entries()].map(([m, s]) => ({ move: moveToUci(m), score: s })).sort((a, b) => b.score - a.score);
      best = { move: bestMove, uci: moveToUci(bestMove), score, depth, pv: pvMoves, nodes: this.nodes, root };
      const time = performance.now() - start;
      opts.onInfo?.({
        depth,
        score,
        mate: Math.abs(score) > MATE - 200 ? Math.ceil((MATE - Math.abs(score)) / 2) * Math.sign(score) : null,
        nodes: this.nodes,
        nps: Math.round(this.nodes / Math.max(1, time / 1000)),
        time,
        pv: pvMoves,
        root,
      });
      if (this.stopped) break;
      if (Math.abs(score) > MATE - depth) break;
      if (candidates.length === 1 && depth >= 3) break;
      if (time > opts.timeMs * 0.55) break;
    }
    best.nodes = this.nodes;
    return best;
  }

  /** Score exact (fenêtre complète) de chaque coup racine à faible profondeur — pour les niveaux bruités. */
  scoreRootMoves(pos: Position, depth: number, timeMs: number): { move: number; score: number }[] {
    this.pos = pos;
    this.stopped = false;
    this.externalStop = false;
    this.deadline = performance.now() + timeMs;
    const out: { move: number; score: number }[] = [];
    for (const m of pos.legalMoves()) {
      pos.make(m);
      const sc = -this.alphaBeta(Math.max(0, depth - 1), -INF, INF, 1, true, true);
      pos.unmake();
      out.push({ move: m, score: this.stopped ? 0 : sc });
    }
    return out;
  }

  private checkTime() {
    if (this.externalStop || performance.now() > this.deadline) this.stopped = true;
  }

  private ttProbe(): number {
    const i = this.pos.hashLo & TT_MASK;
    return this.ttLo[i] === this.pos.hashLo && this.ttHi[i] === this.pos.hashHi && this.ttFlag[i] ? i : -1;
  }

  private ttStore(depth: number, flag: number, score: number, move: number, ply: number) {
    const i = this.pos.hashLo & TT_MASK;
    if (this.ttFlag[i] && this.ttDepth[i] > depth && this.ttLo[i] === this.pos.hashLo && flag !== EXACT) return;
    let s = score;
    if (s > MATE - MAX_PLY) s += ply;
    else if (s < -MATE + MAX_PLY) s -= ply;
    this.ttLo[i] = this.pos.hashLo;
    this.ttHi[i] = this.pos.hashHi;
    this.ttMove[i] = move;
    this.ttScore[i] = s;
    this.ttDepth[i] = depth;
    this.ttFlag[i] = flag;
  }

  private scoreMoves(buf: Int32Array, sc: Int32Array, n: number, ttMove: number, ply: number) {
    const sq = this.pos.sq;
    const k1 = this.killers[ply * 2];
    const k2 = this.killers[ply * 2 + 1];
    for (let i = 0; i < n; i++) {
      const m = buf[i];
      if (m === ttMove) sc[i] = 2_000_000;
      else if (m & F_CAP) {
        const victim = sq[mTo(m)] & 7 || PAWN;
        const attacker = sq[mFrom(m)] & 7;
        sc[i] = 1_000_000 + PIECE_VALUE[victim] * 10 - attacker;
      } else if (mPromo(m) === QUEEN) sc[i] = 950_000;
      else if (m === k1) sc[i] = 900_000;
      else if (m === k2) sc[i] = 800_000;
      else sc[i] = this.history[sq[mFrom(m)] * 128 + mTo(m)];
    }
  }

  private pick(buf: Int32Array, sc: Int32Array, i: number, n: number) {
    let best = i;
    for (let j = i + 1; j < n; j++) if (sc[j] > sc[best]) best = j;
    if (best !== i) {
      const tm = buf[i];
      buf[i] = buf[best];
      buf[best] = tm;
      const ts = sc[i];
      sc[i] = sc[best];
      sc[best] = ts;
    }
  }

  private hasNonPawn(side: number): boolean {
    const c = this.pos.count;
    const o = side << 3;
    return c[2 | o] + c[3 | o] + c[4 | o] + c[5 | o] > 0;
  }

  private alphaBeta(depth: number, alpha: number, beta: number, ply: number, pvNode: boolean, allowNull: boolean): number {
    const pos = this.pos;
    this.pvLen[ply] = ply;
    if ((++this.nodes & 2047) === 0) this.checkTime();
    if (this.stopped) return 0;
    if (ply > 0) {
      if (pos.half >= 100 || pos.repetitions() > 0 || pos.insufficient()) return 0;
      alpha = Math.max(alpha, -MATE + ply);
      beta = Math.min(beta, MATE - ply - 1);
      if (alpha >= beta) return alpha;
    }
    if (ply >= MAX_PLY - 2) return evaluate(pos);
    const inCheck = pos.inCheck();
    if (inCheck) depth++;
    if (depth <= 0) return this.quiesce(alpha, beta, ply);

    let ttMove = 0;
    const ti = this.ttProbe();
    if (ti >= 0) {
      ttMove = this.ttMove[ti];
      if (!pvNode && this.ttDepth[ti] >= depth) {
        let s = this.ttScore[ti];
        if (s > MATE - MAX_PLY) s -= ply;
        else if (s < -MATE + MAX_PLY) s += ply;
        const f = this.ttFlag[ti];
        if (f === EXACT || (f === LOWER && s >= beta) || (f === UPPER && s <= alpha)) return s;
      }
    }

    // Élagage du coup nul
    if (!pvNode && !inCheck && allowNull && depth >= 3 && this.hasNonPawn(pos.side) && evaluate(pos) >= beta) {
      const R = depth > 6 ? 3 : 2;
      pos.makeNull();
      const s = -this.alphaBeta(depth - 1 - R, -beta, -beta + 1, ply + 1, false, false);
      pos.unmakeNull();
      if (this.stopped) return 0;
      if (s >= beta) return s > MATE - MAX_PLY ? beta : s;
    }

    const buf = this.bufs[ply];
    const sc = this.scores[ply];
    const n = pos.gen(buf, 0);
    this.scoreMoves(buf, sc, n, ttMove, ply);
    let legal = 0;
    let best = -INF;
    let bestMove = 0;
    const origAlpha = alpha;
    for (let i = 0; i < n; i++) {
      this.pick(buf, sc, i, n);
      const m = buf[i];
      if (ply === 0 && this.only && !this.only.has(m)) continue;
      const moving = pos.sq[mFrom(m)];
      if (!pos.make(m)) continue;
      legal++;
      const quiet = !(m & F_CAP) && !mPromo(m);
      const givesCheck = pos.inCheck();
      let s: number;
      if (legal === 1) s = -this.alphaBeta(depth - 1, -beta, -alpha, ply + 1, pvNode, true);
      else {
        let r = 0;
        if (depth >= 3 && legal > 3 && quiet && !inCheck && !givesCheck && (moving & 7) !== KING) {
          r = 1 + (legal > 8 ? 1 : 0) + (depth > 7 && legal > 14 ? 1 : 0);
          if (pvNode) r = Math.max(0, r - 1);
        }
        s = -this.alphaBeta(depth - 1 - r, -alpha - 1, -alpha, ply + 1, false, true);
        if (s > alpha && r > 0) s = -this.alphaBeta(depth - 1, -alpha - 1, -alpha, ply + 1, false, true);
        if (s > alpha && s < beta) s = -this.alphaBeta(depth - 1, -beta, -alpha, ply + 1, true, true);
      }
      pos.unmake();
      if (this.stopped) return 0;
      if (ply === 0) this.rootScores.set(m, s);
      if (s > best) {
        best = s;
        bestMove = m;
        if (s > alpha) {
          alpha = s;
          const row = this.pv[ply];
          row[ply] = m;
          const next = this.pv[ply + 1];
          for (let j = ply + 1; j < this.pvLen[ply + 1]; j++) row[j] = next[j];
          this.pvLen[ply] = Math.max(ply + 1, this.pvLen[ply + 1]);
          if (s >= beta) {
            if (quiet) {
              if (this.killers[ply * 2] !== m) {
                this.killers[ply * 2 + 1] = this.killers[ply * 2];
                this.killers[ply * 2] = m;
              }
              this.history[moving * 128 + mTo(m)] += depth * depth;
            }
            break;
          }
        }
      }
    }
    if (legal === 0) return inCheck ? -MATE + ply : 0;
    this.ttStore(depth, best <= origAlpha ? UPPER : best >= beta ? LOWER : EXACT, best, bestMove, ply);
    return best;
  }

  private quiesce(alpha: number, beta: number, ply: number): number {
    const pos = this.pos;
    if ((++this.nodes & 2047) === 0) this.checkTime();
    if (this.stopped) return 0;
    if (ply >= MAX_PLY - 1) return evaluate(pos);
    const inCheck = pos.inCheck();
    let stand = -INF;
    if (!inCheck) {
      stand = evaluate(pos);
      if (stand >= beta) return stand;
      if (stand > alpha) alpha = stand;
    }
    const buf = this.bufs[ply];
    const sc = this.scores[ply];
    const n = pos.gen(buf, 0, !inCheck);
    this.scoreMoves(buf, sc, n, 0, ply);
    let legal = 0;
    for (let i = 0; i < n; i++) {
      this.pick(buf, sc, i, n);
      const m = buf[i];
      if (!inCheck && !mPromo(m)) {
        const victim = pos.sq[mTo(m)] & 7 || PAWN;
        if (stand + PIECE_VALUE[victim] + 200 < alpha) continue;
      }
      if (!pos.make(m)) continue;
      legal++;
      const s = -this.quiesce(-beta, -alpha, ply + 1);
      pos.unmake();
      if (this.stopped) return 0;
      if (s > alpha) {
        alpha = s;
        if (s >= beta) return s;
      }
    }
    if (inCheck && legal === 0) return -MATE + ply;
    return alpha;
  }
}

const mateBufs: Int32Array[] = Array.from({ length: 16 }, () => new Int32Array(256));

function hasLegal(pos: Position, buf: Int32Array): boolean {
  const cnt = pos.gen(buf, 0);
  for (let i = 0; i < cnt; i++) {
    if (pos.make(buf[i])) {
      pos.unmake();
      return true;
    }
  }
  return false;
}

/** Mat forcé en ≤ n coups pour le camp au trait ? Recherche exacte, sans aucun élagage hasardeux. */
export function mateIn(pos: Position, n: number, depth = 0): boolean {
  const buf = mateBufs[depth * 2];
  const cnt = pos.gen(buf, 0);
  for (let i = 0; i < cnt; i++) {
    const m = buf[i];
    if (!pos.make(m)) continue;
    let ok: boolean;
    if (n === 1) ok = pos.inCheck() && !hasLegal(pos, mateBufs[depth * 2 + 1]);
    else ok = defenderLoses(pos, n, depth);
    pos.unmake();
    if (ok) return true;
  }
  return false;
}

/** Le camp au trait (défenseur) est-il maté, ou maté en ≤ n-1 coups de l'attaquant quoi qu'il joue ? */
export function defenderLoses(pos: Position, n: number, depth = 0): boolean {
  const buf = mateBufs[depth * 2 + 1];
  const cnt = pos.gen(buf, 0);
  let legal = 0;
  for (let i = 0; i < cnt; i++) {
    if (!pos.make(buf[i])) continue;
    legal++;
    const ok = n > 1 && mateIn(pos, n - 1, depth + 1);
    pos.unmake();
    if (!ok) return false;
  }
  if (legal === 0) return pos.inCheck();
  return true;
}

/** Coups de l'attaquant qui forcent le mat en ≤ n (pour vérifier l'unicité d'une solution). */
export function matingMoves(pos: Position, n: number): number[] {
  const out: number[] = [];
  for (const m of pos.legalMoves()) {
    pos.make(m);
    const ok = defenderLoses(pos, n, 1);
    pos.unmake();
    if (ok) out.push(m);
  }
  return out;
}
