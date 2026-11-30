import { useMemo, useState } from 'react';
import { mulberry32 } from '../../world/rng';

/**
 * Réparation du relevé 17 : faire pivoter les blocs pour que le signal traverse la grille.
 * Chaque tuile a deux connexions (N=1, E=2, S=4, W=8).
 */
export const N = 1;
export const E = 2;
export const S = 4;
export const W = 8;
const SIZE = 4;
export const ENTRY_ROW = 1;
export const EXIT_ROW = 2;

const rot = (m: number, r: number) => {
  let x = m;
  for (let i = 0; i < ((r % 4) + 4) % 4; i++) x = ((x << 1) | (x >> 3)) & 15;
  return x;
};

/** Grille solution (masques de connexion), lignes de haut en bas. */
const SOLUTION: number[][] = [
  [E | S, S | E, W | S, S | W],
  [W | E, W | N, N | S, N | E],
  [N | E, E | W, N | E, W | E],
  [E | W, N | S, S | W, N | E],
];
export const solutionGrid = () => SOLUTION;

export function flows(grid: number[][]): boolean {
  let r = ENTRY_ROW;
  let c = 0;
  let from = W;
  for (let steps = 0; steps < 40; steps++) {
    const m = grid[r][c];
    if (!(m & from)) return false;
    const out = m & ~from;
    if (out === E && c === SIZE - 1) return r === EXIT_ROW;
    if (out === N) [r, from] = [r - 1, S];
    else if (out === S) [r, from] = [r + 1, N];
    else if (out === E) [c, from] = [c + 1, W];
    else if (out === W) [c, from] = [c - 1, E];
    else return false;
    if (r < 0 || r >= SIZE || c < 0 || c >= SIZE) return false;
  }
  return false;
}

export function scrambled(seed = 17): number[] {
  const r = mulberry32(seed);
  for (;;) {
    const rots = Array.from({ length: SIZE * SIZE }, () => Math.floor(r() * 4));
    if (!flows(applyRot(rots))) return rots;
  }
}

export const applyRot = (rots: number[]) => SOLUTION.map((row, i) => row.map((m, j) => rot(m, rots[i * SIZE + j])));

/** Cases traversées par le signal (pour l'illuminer). */
function litCells(grid: number[][]): Set<string> {
  const lit = new Set<string>();
  let r = ENTRY_ROW;
  let c = 0;
  let from = W;
  for (let steps = 0; steps < 40; steps++) {
    const m = grid[r]?.[c];
    if (m === undefined || !(m & from)) break;
    lit.add(`${r},${c}`);
    const out = m & ~from;
    if (out === N) [r, from] = [r - 1, S];
    else if (out === S) [r, from] = [r + 1, N];
    else if (out === E) [c, from] = [c + 1, W];
    else if (out === W) [c, from] = [c - 1, E];
    else break;
  }
  return lit;
}

function TileSvg({ mask, lit }: { mask: number; lit: boolean }) {
  const ends: [number, number][] = [];
  if (mask & N) ends.push([50, 0]);
  if (mask & E) ends.push([100, 50]);
  if (mask & S) ends.push([50, 100]);
  if (mask & W) ends.push([0, 50]);
  const [a, b] = ends;
  const straight = a && b && (a[0] === b[0] || a[1] === b[1]);
  const d = a && b ? (straight ? `M${a[0]},${a[1]} L${b[0]},${b[1]}` : `M${a[0]},${a[1]} Q50,50 ${b[0]},${b[1]}`) : '';
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <path d={d} className="rp-wire" />
      {lit && <path d={d} className="rp-wire is-lit" />}
      <circle cx="50" cy="50" r="5" className={`rp-node${lit ? ' is-lit' : ''}`} />
    </svg>
  );
}

export function RepairPuzzle({ onSolved }: { onSolved: () => void }) {
  const [rots, setRots] = useState(() => scrambled());
  const [moves, setMoves] = useState(0);
  const grid = useMemo(() => applyRot(rots), [rots]);
  const lit = useMemo(() => litCells(grid), [grid]);
  const solved = flows(grid);

  const turn = (i: number) => {
    if (solved) return;
    const next = [...rots];
    next[i] = (next[i] + 1) % 4;
    setRots(next);
    setMoves((m) => m + 1);
    if (flows(applyRot(next))) window.setTimeout(onSolved, 600);
  };

  return (
    <div className={`repair${solved ? ' is-solved' : ''}`}>
      <p className="muted small">
        Les blocs de données sont intacts, mais mal orientés. Touche un bloc pour le faire pivoter, jusqu'à ce que le signal traverse la grille, de la flèche d'entrée à la flèche de sortie.
      </p>
      <div className="rp-board">
        <span className="rp-arrow is-in" style={{ top: `${(ENTRY_ROW + 0.5) * 25}%` }} aria-hidden="true">
          ▶
        </span>
        <div className="rp-grid" role="grid" aria-label="Blocs du relevé 17">
          {grid.flat().map((m, i) => {
            const r = Math.floor(i / SIZE);
            const c = i % SIZE;
            return (
              <button key={i} className="rp-tile" onClick={() => turn(i)} aria-label={`Bloc ligne ${r + 1}, colonne ${c + 1}`}>
                <TileSvg mask={m} lit={lit.has(`${r},${c}`)} />
              </button>
            );
          })}
        </div>
        <span className="rp-arrow is-out" style={{ top: `${(EXIT_ROW + 0.5) * 25}%` }} aria-hidden="true">
          ▶
        </span>
      </div>
      <div className="muted small">{solved ? 'Signal rétabli !' : `${moves} rotation${moves > 1 ? 's' : ''}`}</div>
    </div>
  );
}
