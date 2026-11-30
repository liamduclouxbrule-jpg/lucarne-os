/** Fusionne les problèmes générés (scripts/puzzles-*.json) → src/chess/puzzles.json, et choisit le problème de Pip. */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Position } from '../src/chess/engine/board';
import type { Puzzle } from './gen-puzzles';

const all: Puzzle[] = [];
const seen = new Set<string>();
for (const f of readdirSync('scripts').filter((f) => /^puzzles-\d+\.json$/.test(f)).sort()) {
  for (const p of JSON.parse(readFileSync(`scripts/${f}`, 'utf8')) as Puzzle[]) {
    const k = p.fen.split(' ').slice(0, 2).join(' ');
    if (seen.has(k)) continue;
    seen.add(k);
    all.push(p);
  }
}
// Problème de Pip : mat en 2, trait aux blancs, clé « calme » (ni prise ni échec)
const quiet = (p: Puzzle) => {
  const pos = new Position(p.fen);
  const m = pos.moveFromUci(p.line[0])!;
  const cap = pos.sq[(m >> 7) & 0x7f] !== 0;
  pos.make(m);
  const check = pos.inCheck();
  return !cap && !check;
};
const pipIdx = all.findIndex((p) => p.n === 2 && p.fen.includes(' w ') && quiet(p));
const pip = all.splice(pipIdx, 1)[0];
const twos = all.filter((p) => p.n === 2);
const threes = all.filter((p) => p.n === 3);
const mixed: Puzzle[] = [];
while (twos.length || threes.length) {
  if (twos.length) mixed.push(twos.shift()!);
  if (threes.length) mixed.push(threes.shift()!);
}
const out = mixed.map((p, i) => ({ id: `p${String(i + 1).padStart(2, '0')}`, fen: p.fen, n: p.n, line: p.line }));
writeFileSync('src/chess/puzzles.json', JSON.stringify(out));
const ts = readFileSync('src/chess/pipPuzzle.ts', 'utf8').replace(
  /export const PIP_PUZZLE = \{[\s\S]*?\};/,
  `export const PIP_PUZZLE = {\n  fen: '${pip.fen}',\n  moves: 2,\n  line: ${JSON.stringify(pip.line)},\n};`,
);
writeFileSync('src/chess/pipPuzzle.ts', ts);
console.log(`${out.length} problèmes (${out.filter((p) => p.n === 2).length} mats en 2, ${out.filter((p) => p.n === 3).length} mats en 3) ; problème de Pip : ${pip.fen} ${pip.line.join(' ')}`);
