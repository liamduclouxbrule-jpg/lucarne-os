/// <reference lib="webworker" />
import { Position } from './board';
import { Searcher } from './search';
import { bookMove } from './book';
import { moveToUci, START_FEN } from './board';

export type Level = 'debutant' | 'club' | 'expert';

export interface GoMessage {
  type: 'go';
  id: number;
  fen: string;
  moves: string[];
  mode: 'play' | 'analyse';
  level?: Level;
  timeMs?: number;
  /** Analyse : envoyer d'abord le score exact (faible profondeur) de chaque coup racine. */
  roots?: boolean;
}

const searcher = new Searcher();

function gaussian() {
  let u = 0;
  let v = 0;
  while (!u) u = Math.random();
  while (!v) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

self.onmessage = (e: MessageEvent<GoMessage | { type: 'stop' } | { type: 'new' }>) => {
  const msg = e.data;
  if (msg.type === 'stop') return searcher.stop();
  if (msg.type === 'new') return searcher.clear();
  const pos = new Position(msg.fen);
  for (const u of msg.moves) {
    const m = pos.moveFromUci(u);
    if (m === null) break;
    pos.make(m);
  }
  const id = msg.id;
  if (msg.mode === 'play') {
    const level = msg.level ?? 'club';
    if (msg.fen === START_FEN && level !== 'debutant') {
      const b = bookMove(msg.moves);
      if (b && pos.moveFromUci(b) !== null) {
        setTimeout(() => self.postMessage({ type: 'bestmove', id, move: b, score: 0, book: true }), 350);
        return;
      }
    }
    if (level === 'debutant' || level === 'club') {
      const depth = level === 'debutant' ? 2 : 3;
      const noise = level === 'debutant' ? 140 : 35;
      const scored = searcher.scoreRootMoves(pos, depth, level === 'debutant' ? 600 : 1200);
      if (!scored.length) return self.postMessage({ type: 'bestmove', id, move: null, score: 0 });
      // un mat en 1 n'échappe pas au niveau Club ; le Débutant peut le rater
      let best = scored[0];
      let bestNoisy = -Infinity;
      for (const s of scored) {
        const v = s.score + gaussian() * noise;
        if (v > bestNoisy) {
          bestNoisy = v;
          best = s;
        }
      }
      if (level === 'club') {
        if (msg.roots) {
    const list = searcher.scoreRootMoves(pos, 3, 1500).map((r) => ({ move: moveToUci(r.move), score: r.score }));
    list.sort((a, b) => b.score - a.score);
    self.postMessage({ type: 'roots', id, list });
  }
  const res = searcher.search(pos, { timeMs: 700, maxDepth: 5 });
        if (Math.abs(res.score) > 29000 || Math.random() < 0.6) best = { move: res.move, score: res.score };
      }
      setTimeout(() => self.postMessage({ type: 'bestmove', id, move: moveToUci(best.move), score: best.score }), level === 'debutant' ? 450 : 150);
      return;
    }
  }
  if (msg.roots) {
    const list = searcher.scoreRootMoves(pos, 3, 1500).map((r) => ({ move: moveToUci(r.move), score: r.score }));
    list.sort((a, b) => b.score - a.score);
    self.postMessage({ type: 'roots', id, list });
  }
  const res = searcher.search(pos, {
    timeMs: msg.timeMs ?? 2500,
    onInfo: (info) => self.postMessage({ type: 'info', id, ...info }),
  });
  self.postMessage({ type: 'bestmove', id, move: res.uci || null, score: res.score, depth: res.depth });
};
