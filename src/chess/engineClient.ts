import type { GoMessage, Level } from './engine/worker';
import type { SearchInfo } from './engine/search';

export type { Level };
export type EngineInfo = SearchInfo & { id: number };

/** Client du moteur exécuté dans un Web Worker. */
export class EngineClient {
  private w!: Worker;
  private seq = 0;
  private pending = new Map<
    number,
    { resolve: (r: { move: string | null; score: number; book?: boolean }) => void; onInfo?: (i: EngineInfo) => void; onRoots?: (l: { move: string; score: number }[]) => void }
  >();

  constructor() {
    this.spawn();
  }

  private spawn() {
    this.w = new Worker(new URL('./engine/worker.ts', import.meta.url), { type: 'module' });
    this.w.onmessage = (e) => {
      const d = e.data;
      const p = this.pending.get(d.id);
      if (!p) return;
      if (d.type === 'info') p.onInfo?.(d);
      else if (d.type === 'roots') p.onRoots?.(d.list);
      else if (d.type === 'bestmove') {
        this.pending.delete(d.id);
        p.resolve(d);
      }
    };
  }

  go(msg: Omit<GoMessage, 'type' | 'id'>, onInfo?: (i: EngineInfo) => void, onRoots?: (l: { move: string; score: number }[]) => void) {
    const id = ++this.seq;
    const promise = new Promise<{ move: string | null; score: number; book?: boolean }>((resolve) => {
      this.pending.set(id, { resolve, onInfo, onRoots });
      this.w.postMessage({ ...msg, type: 'go', id });
    });
    return { id, promise };
  }

  stop() {
    this.w.postMessage({ type: 'stop' });
  }

  /** Abandonne les résultats en attente : le worker (occupé par une recherche synchrone) est redémarré. */
  cancelAll() {
    if (!this.pending.size) return;
    this.pending.clear();
    this.w.terminate();
    this.spawn();
  }

  dispose() {
    this.pending.clear();
    this.w.terminate();
  }
}
