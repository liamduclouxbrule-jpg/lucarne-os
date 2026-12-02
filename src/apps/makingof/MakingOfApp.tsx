import { useEffect, useMemo, useRef, useState } from 'react';
import type { AppProps } from '../../os/apps';
import { useElementWidth } from '../../os/hooks';
import { EngineClient } from '../../chess/engineClient';
import { Position, START_FEN } from '../../chess/engine/board';
import { toSan } from '../../chess/engine/notation';
import { Game } from '../../chess/engine/game';
import { FAMOUS } from '../../chess/famous';
import { Board } from '../chess/Board';
import data from '../../generated/makingof.json';
import prompt from '../../../docs/PROMPT_LUCARNE.md?raw';
import '../chess/chess.css';
import './makingof.css';

type Tab = 'histoire' | 'chiffres' | 'moteur' | 'decisions' | 'prompt';

const operaFen = (() => {
  const g = new Game();
  for (const san of FAMOUS.find((f) => f.id === 'opera')!.moves.split(' ').slice(0, 24)) g.playSan(san);
  return g.fen();
})();

const POSITIONS = [
  { id: 'opera', label: 'L’Opéra, avant 13. Txd7', fen: operaFen },
  { id: 'kiwipete', label: '« Kiwipete » (test de référence)', fen: 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1' },
  { id: 'start', label: 'Position initiale', fen: START_FEN },
];

const sanLine = (fen: string, ucis: string[]) => {
  const p = new Position(fen);
  const out: string[] = [];
  for (const u of ucis) {
    const m = p.moveFromUci(u);
    if (m === null) break;
    out.push(toSan(p, m, 'fr'));
    p.make(m);
  }
  return out;
};

function EngineThinking() {
  const [posIdx, setPosIdx] = useState(0);
  const [info, setInfo] = useState<{ depth: number; nodes: number; nps: number; score: number; pv: string[]; root: { move: string; score: number }[]; time: number } | null>(null);
  const [history, setHistory] = useState<{ depth: number; nodes: number; time: number }[]>([]);
  const [roots, setRoots] = useState<{ move: string; score: number }[]>([]);
  const engine = useRef<EngineClient | null>(null);
  const fen = POSITIONS[posIdx].fen;
  const pos = useMemo(() => new Position(fen), [fen]);

  useEffect(() => {
    const e = new EngineClient();
    engine.current = e;
    return () => e.dispose();
  }, []);

  useEffect(() => {
    const e = engine.current;
    if (!e) return;
    let alive = true;
    let timer = 0;
    const run = () => {
      e.cancelAll();
      e.go(
        { mode: 'analyse', fen, moves: [], timeMs: 6000, roots: true },
        (i) => {
          if (!alive) return;
          setInfo(i);
          setHistory((h) => [...h.filter((x) => x.depth < i.depth), { depth: i.depth, nodes: i.nodes, time: i.time }]);
        },
        (l) => alive && setRoots(l),
      ).promise.then(() => {
        if (alive) timer = window.setTimeout(() => {
          setHistory([]);
          run();
        }, 4000);
      });
    };
    queueMicrotask(() => {
      setInfo(null);
      setHistory([]);
      setRoots([]);
    });
    run();
    return () => {
      alive = false;
      window.clearTimeout(timer);
      e.cancelAll();
    };
  }, [fen]);

  const pv = info ? sanLine(fen, info.pv) : [];
  const best = info?.pv[0];
  const root = roots.slice(0, 7);
  const deep = roots.find((r) => r.move === best);
  if (deep && !root.includes(deep)) root.push(deep);
  const maxAbs = Math.max(50, ...root.map((r) => Math.abs(r.score)).filter((s) => s < 20000));
  const arrows = info ? info.pv.slice(0, 4).map((u, i) => ({ from: u.slice(0, 2), to: u.slice(2, 4), opacity: 0.95 - i * 0.22 })) : [];
  const maxNodes = Math.max(1, ...history.map((h) => h.nodes));

  return (
    <div className="mo-engine">
      <div className="mo-engine-board">
        <Board pos={pos} flipped={false} interactive={null} arrows={arrows} />
        <div className="mo-pos-pick">
          {POSITIONS.map((p, i) => (
            <button key={p.id} className={`chip${i === posIdx ? ' is-on' : ''}`} onClick={() => setPosIdx(i)}>
              {p.label}
            </button>
          ))}
        </div>
      </div>
      <div className="mo-engine-side">
        <div className="mo-live">
          <span className="mo-pulse" /> Le moteur de Mochi réfléchit en direct, dans un Web Worker.
        </div>
        <div className="mo-kpis">
          <div>
            <strong>{info?.depth ?? '—'}</strong>
            <span>profondeur</span>
          </div>
          <div>
            <strong>{info ? `${Math.round(info.nps / 1000)} k` : '—'}</strong>
            <span>nœuds / s</span>
          </div>
          <div>
            <strong>{info ? (Math.abs(info.score) > 29000 ? 'mat' : (info.score / 100).toFixed(2)) : '—'}</strong>
            <span>évaluation</span>
          </div>
        </div>
        <div className="mo-label">Variante principale</div>
        <div className="mo-pv">{pv.length ? pv.map((s, i) => <span key={i}>{s}</span>) : '…'}</div>
        <div className="mo-label">Arbre simplifié : coups candidats (évaluation rapide) — en jaune, le choix de la recherche profonde</div>
        <div className="mo-tree">
          {root.map((r) => {
            const san = sanLine(fen, [r.move])[0] ?? r.move;
            const s = Math.abs(r.score) > 20000 ? Math.sign(r.score) * maxAbs : r.score;
            return (
              <div key={r.move} className={`mo-branch${r.move === best ? ' is-best' : ''}`}>
                <span className="mo-branch-move">{san}</span>
                <span className="mo-branch-bar">
                  <span style={{ width: `${Math.max(3, ((s + maxAbs) / (2 * maxAbs)) * 100)}%` }} />
                </span>
                <span className="mo-branch-score">{Math.abs(r.score) > 20000 ? 'mat' : (r.score / 100).toFixed(1)}</span>
              </div>
            );
          })}
          {!root.length && <div className="muted small">Évaluation des coups candidats…</div>}
        </div>
        <div className="mo-label">Nœuds explorés par itération (approfondissement itératif)</div>
        <div className="mo-iters">
          {history.map((h) => (
            <div key={h.depth} className="mo-iter" title={`profondeur ${h.depth} : ${h.nodes.toLocaleString('fr-FR')} nœuds`}>
              <span style={{ height: `${Math.max(4, Math.sqrt(h.nodes / maxNodes) * 100)}%` }} />
              <small>{h.depth}</small>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function MakingOfApp(_p: AppProps) {
  const [tab, setTab] = useState<Tab>('histoire');
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const s = data.stats;
  const tabs: [Tab, string][] = [
    ['histoire', 'Chronologie'],
    ['chiffres', 'En chiffres'],
    ['moteur', 'Le moteur pense'],
    ['decisions', 'Décisions'],
    ['prompt', 'Le prompt'],
  ];
  return (
    <div className={`makingof${width && width < 700 ? ' is-narrow' : ''}`} ref={ref}>
      <header className="mo-head">
        <div className="mo-kicker">Couche 4 · les coulisses</div>
        <h2 className="title-font">Comment Lucarne a été construit</h2>
        <p>
          Ce site a été conçu, codé, testé et documenté par <strong>Claude Code</strong>, en autonomie, à partir d’un seul prompt (onglet « Le prompt »). Aucune image, aucun son, aucune
          musique sous droits : l’île, les {s.creatures} créatures, les icônes, la musique et les problèmes d’échecs sont générés par le code. Voici les coulisses, telles quelles.
        </p>
        <div className="tabs mo-tabs" role="tablist">
          {tabs.map(([id, l]) => (
            <button key={id} role="tab" className="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
              {l}
            </button>
          ))}
        </div>
      </header>
      <div className="mo-body scroll">
        {tab === 'histoire' && (
          <ol className="mo-timeline">
            {data.commits.map((c, i) => (
              <li key={c.hash}>
                <span className="mo-dot">{i + 1}</span>
                <div>
                  <div className="mo-commit-subject">{c.subject}</div>
                  <div className="muted small">
                    <code>{c.hash}</code> · {new Date(c.date).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
        {tab === 'chiffres' && (
          <div className="mo-stats">
            {(
              [
                [s.lines.toLocaleString('fr-FR'), 'lignes de code (TS, TSX, CSS)'],
                [s.codeFiles, 'fichiers de code'],
                [s.commits, 'commits'],
                [s.unitTests, 'tests unitaires (Vitest)'],
                [s.e2eTests, 'scénarios E2E (Playwright, desktop + mobile)'],
                [s.puzzles, 'problèmes d’échecs vérifiés'],
                ['4 865 609', 'positions comptées par le test perft 5'],
                [s.secrets, 'secrets'],
                [0, 'image, son ou police propriétaire'],
              ] as [string | number, string][]
            ).map(([v, l]) => (
              <div key={l} className="mo-stat">
                <strong className="title-font">{v}</strong>
                <span>{l}</span>
              </div>
            ))}
            <p className="muted small mo-gen">Statistiques calculées au moment du build, le {new Date(data.generatedAt).toLocaleString('fr-FR')}.</p>
          </div>
        )}
        {tab === 'moteur' && <EngineThinking />}
        {tab === 'decisions' && (
          <ul className="mo-decisions">
            {data.decisions.map((d, i) => (
              <li key={i}>{d.replace(/`/g, '')}</li>
            ))}
          </ul>
        )}
        {tab === 'prompt' && <pre className="mo-prompt">{prompt}</pre>}
      </div>
    </div>
  );
}
