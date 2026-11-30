/**
 * Génère hors ligne des problèmes « mat en 2 » et « mat en 3 » avec le moteur maison.
 * Positions issues de parties d'entraînement du moteur contre lui-même (bruitées), puis :
 *   1. repérage rapide d'un mat par la recherche alpha-bêta ;
 *   2. vérification EXACTE (sans élagage) : mat en n forcé, pas de mat plus court,
 *      clé unique, et coup de l'attaquant unique à chaque étape de la ligne principale.
 * Usage : tsx scripts/gen-puzzles.ts [graine] [nombre] [fichier]
 */
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { Position, moveToUci, START_FEN, PAWN, KNIGHT, BISHOP, ROOK, QUEEN } from '../src/chess/engine/board';
import { Searcher, mateIn, matingMoves, defenderLoses } from '../src/chess/engine/search';
import { mulberry32 } from '../src/world/rng';

export interface Puzzle {
  id: string;
  fen: string;
  n: 2 | 3;
  line: string[];
}

const VAL = [0, 1, 3, 3, 5, 9, 0];
function material(pos: Position, side: number) {
  let s = 0;
  for (const t of [PAWN, KNIGHT, BISHOP, ROOK, QUEEN]) s += pos.count[t | (side << 3)] * VAL[t];
  return s;
}

/** Vérifie une position et renvoie la ligne principale si le problème est valide. */
export function verify(fen: string, n: 2 | 3): string[] | null {
  const pos = new Position(fen);
  if (pos.inCheck()) return null;
  if (n > 1 && mateIn(pos, n - 1)) return null; // pas de solution plus courte
  const keys = matingMoves(pos, n);
  if (keys.length !== 1) return null; // clé unique
  const line: string[] = [];
  let k: number = n;
  let key = keys[0];
  for (;;) {
    line.push(moveToUci(key));
    pos.make(key);
    if (k === 1) break;
    // défense la plus résistante : un coup qui n'est pas maté en 1 si possible, sinon le premier
    const defenses = pos.legalMoves();
    if (!defenses.length) return null; // mat avant la fin : la ligne n'a pas la bonne longueur
    let chosen = defenses[0];
    let bestResist = -1;
    for (const d of defenses) {
      pos.make(d);
      let resist = 0;
      for (let j = 1; j < k - 1 + 1; j++) {
        if (mateIn(pos, j)) break;
        resist++;
      }
      pos.unmake();
      if (resist > bestResist) {
        bestResist = resist;
        chosen = d;
      }
    }
    line.push(moveToUci(chosen));
    pos.make(chosen);
    k--;
    const next = matingMoves(pos, k);
    if (next.length !== 1) return null; // suite unique le long de la ligne principale
    key = next[0];
  }
  if (!(pos.inCheck() && pos.legalMoves().length === 0)) return null;
  return line;
}

function selfPlayPositions(rand: () => number, searcher: Searcher, out: (fen: string) => boolean) {
  const pos = new Position(START_FEN);
  for (let ply = 0; ply < 160; ply++) {
    const moves = pos.legalMoves();
    if (!moves.length || pos.half >= 100 || pos.repetitions() >= 2 || pos.insufficient()) return;
    if (ply >= 16 && out(pos.fen())) return;
    let m: number;
    if (ply < 6) m = moves[Math.floor(rand() * moves.length)];
    else {
      const scored = searcher.scoreRootMoves(pos, 2, 400);
      let best = scored[0];
      let bv = -Infinity;
      for (const s of scored) {
        const v = s.score + (rand() - 0.5) * 2 * 90;
        if (v > bv) {
          bv = v;
          best = s;
        }
      }
      m = best.move;
    }
    pos.make(m);
  }
}

function main() {
  const seed = Number(process.argv[2] ?? 1);
  const target = Number(process.argv[3] ?? 40);
  const file = process.argv[4] ?? `scripts/puzzles-${seed}.json`;
  const rand = mulberry32(seed);
  const searcher = new Searcher();
  const found: Puzzle[] = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];
  const seen = new Set(found.map((p) => p.fen.split(' ')[0]));
  let games = 0;
  const t0 = Date.now();
  while (found.length < target && games < 4000) {
    games++;
    selfPlayPositions(rand, searcher, (fen) => {
      const pos = new Position(fen);
      const diff = material(pos, pos.side) - material(pos, pos.side ^ 1);
      if (diff > 9 || material(pos, pos.side ^ 1) < 3) return false; // trop déséquilibré : peu intéressant
      const res = searcher.search(pos, { timeMs: 250, maxDepth: 6 });
      if (res.score < 29990 - 6) return false;
      const n = Math.ceil((30000 - res.score) / 2);
      if (n !== 2 && n !== 3) return false;
      const key = fen.split(' ')[0];
      if (seen.has(key)) return true;
      seen.add(key);
      const line = verify(fen, n as 2 | 3);
      if (!line) return true;
      found.push({ id: `g${seed}-${found.length + 1}`, fen, n: n as 2 | 3, line });
      writeFileSync(file, JSON.stringify(found, null, 1));
      console.log(`[${seed}] ${found.length}/${target} mat en ${n} (${games} parties, ${Math.round((Date.now() - t0) / 1000)} s)`);
      return true;
    });
  }
}

if (process.argv[1]?.includes('gen-puzzles')) main();
export { defenderLoses };
