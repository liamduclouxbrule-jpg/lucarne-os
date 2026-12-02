import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AppProps } from '../../os/apps';
import { useOS, useUI } from '../../os/store';
import { discover } from '../../os/secrets';
import { sfx } from '../../os/sound';
import { Glyph, PipAvatar } from '../../os/icons';
import { useElementWidth } from '../../os/hooks';
import { Game } from '../../chess/engine/game';
import { F_CAP, mFrom, mTo, sqName, START_FEN } from '../../chess/engine/board';
import { defenderLoses, mateIn } from '../../chess/engine/search';
import { EngineClient, type Level } from '../../chess/engineClient';
import { FAMOUS } from '../../chess/famous';
import { PIP_PUZZLE } from '../../chess/pipPuzzle';
import PUZZLES from '../../chess/puzzles.json';
import { Board } from './Board';
import './chess.css';

interface Puzzle {
  id: string;
  fen: string;
  n: number;
  line: string[];
}
type Mode = 'play' | 'puzzle' | 'famous';
const LEVELS: [Level, string, string][] = [
  ['debutant', 'Débutant', 'Mochi joue en regardant les nuages.'],
  ['club', 'Club', 'Mochi réfléchit un peu.'],
  ['expert', 'Expert', 'Mochi réfléchit vraiment (2,5 s par coup).'],
];
const ALL_PUZZLES = PUZZLES as Puzzle[];
export const dailyIndex = (d = new Date()) => Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000) % ALL_PUZZLES.length);

const PIP_LINES = {
  start: ['Bonne chance ! Je promets de ne pas lire dans tes pensées.', 'Les blancs, les noirs… moi, je vois surtout des cases.', 'Iris perd souvent. Mais elle rit à chaque fois.'],
  capture: ['Miam.', 'Merci pour ce cadeau !', 'Je le garde dans ma poche.'],
  check: ['Échec ! Pardon, c’était plus fort que moi.', 'Ton roi devrait faire attention.'],
  lost: ['Bravo ! Tu as joué comme une Chouettine : trois yeux sur tout.', 'J’ai perdu… et j’ai appris quelque chose. Merci.'],
  won: ['Échec et mat ! Une autre ?', 'Je gagne celle-ci. Tu prends ta revanche ?'],
  draw: ['Partie nulle. On est quittes !', 'Égalité. Comme deux Rocaillons qui se regardent.'],
};
const pick = (a: string[]) => a[Math.floor(Math.random() * a.length)];

function EvalBar({ score, flipped }: { score: number | null; flipped: boolean }) {
  const s = score ?? 0;
  const mate = Math.abs(s) > 29000;
  const pct = mate ? (s > 0 ? 100 : 0) : 50 + 50 * (2 / (1 + Math.exp(-s / 300)) - 1);
  const label = score === null ? '—' : mate ? `M${Math.ceil((30000 - Math.abs(s)) / 2)}` : (s / 100).toFixed(1);
  return (
    <div className={`evalbar${flipped ? ' is-flipped' : ''}`} aria-label={`Évaluation : ${label}`} title="Évaluation du moteur (point de vue des blancs)">
      <div className="evalbar-white" style={{ height: `${pct}%` }} />
      <span className={`evalbar-label${s >= 0 ? ' is-white' : ''}`}>{label}</span>
    </div>
  );
}

export default function ChessApp({ props, win, setTitle, phone }: AppProps) {
  const [mode, setMode] = useState<Mode>('play');
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const narrow = phone || (width > 0 && width < 760);
  const [, bump] = useState(0);
  const rerender = useCallback(() => bump((v) => v + 1), []);

  // --- Partie contre Mochi -----------------------------------------------------
  const game = useRef(new Game());
  const [level, setLevel] = useState<Level>('club');
  const [color, setColor] = useState<0 | 1>(0);
  const [thinking, setThinking] = useState(false);
  const [showThink, setShowThink] = useState(false);
  const [analysis, setAnalysis] = useState<{ score: number; pv: string[]; depth: number; nps: number } | null>(null);
  const [pipSays, setPipSays] = useState(pick(PIP_LINES.start));
  const [flipped, setFlipped] = useState(false);
  const [setup, setSetup] = useState(false);
  const engine = useRef<EngineClient | null>(null);
  const analyst = useRef<EngineClient | null>(null);
  const reported = useRef(false);

  useEffect(() => {
    engine.current = new EngineClient();
    analyst.current = new EngineClient();
    return () => {
      engine.current?.dispose();
      analyst.current?.dispose();
    };
  }, []);

  const toWhite = (score: number, side: number) => (side === 0 ? score : -score);

  const finish = useCallback(() => {
    const g = game.current;
    const o = g.outcome();
    if (!o || reported.current) return;
    reported.current = true;
    const playerWon = (o.result === '1-0' && color === 0) || (o.result === '0-1' && color === 1);
    if (o.result === '1/2-1/2') setPipSays(pick(PIP_LINES.draw));
    else if (playerWon) {
      setPipSays(pick(PIP_LINES.lost));
      sfx('win');
      useOS.getState().patchProgress((p) => ({ chessWins: { ...p.chessWins, [level]: p.chessWins[level] + 1 } }));
      if (level === 'expert' && o.reason !== 'abandon') discover('expert');
    } else setPipSays(pick(PIP_LINES.won));
  }, [color, level]);

  const analyse = useCallback(() => {
    const g = game.current;
    if (!analyst.current || g.outcome()) return;
    analyst.current.cancelAll();
    const side = g.pos.side;
    analyst.current.go({ mode: 'analyse', fen: g.startFen, moves: g.moves.map((m) => m.uci), timeMs: 1500 }, (i) =>
      setAnalysis({ score: toWhite(i.score, side), pv: i.pv, depth: i.depth, nps: i.nps }),
    );
  }, []);

  const pipMove = useCallback(async () => {
    const g = game.current;
    const eng = engine.current;
    if (!eng || g.outcome() || g.pos.side === color) return;
    setThinking(true);
    const side = g.pos.side;
    analyst.current?.cancelAll();
    const { promise } = eng.go({ mode: 'play', level, fen: g.startFen, moves: g.moves.map((m) => m.uci), timeMs: 2500 }, (i) =>
      setAnalysis({ score: toWhite(i.score, side), pv: i.pv, depth: i.depth, nps: i.nps }),
    );
    const res = await promise;
    if (game.current !== g) return;
    setThinking(false);
    if (!res.move) return;
    const pm = g.play(res.move);
    if (!pm) return;
    sfx(pm.move & F_CAP ? 'capture' : 'move');
    if (pm.san.includes('+')) setPipSays(pick(PIP_LINES.check));
    else if (pm.move & F_CAP && Math.random() < 0.5) setPipSays(pick(PIP_LINES.capture));
    rerender();
    finish();
    analyse();
  }, [color, level, rerender, finish, analyse]);

  const newGame = (c: 0 | 1, fen = START_FEN) => {
    engine.current?.cancelAll();
    analyst.current?.cancelAll();
    game.current = new Game(fen);
    reported.current = false;
    setColor(c);
    setFlipped(c === 1);
    setAnalysis(null);
    setThinking(false);
    setPipSays(pick(PIP_LINES.start));
    setSetup(false);
    rerender();
  };

  // Mochi joue quand c'est son tour
  useEffect(() => {
    if (mode !== 'play') return;
    const g = game.current;
    if (!g.outcome() && g.pos.side !== color && !thinking) void pipMove();
  });

  useEffect(() => {
    if (mode === 'play') analyse();
  }, [mode, analyse]);

  // Position reçue (pièce jointe d'un mail)
  useEffect(() => {
    if (typeof props.fen === 'string') {
      const fen = props.fen;
      queueMicrotask(() => {
        setMode('play');
        const side = fen.split(' ')[1] === 'b' ? 1 : 0;
        newGame(side as 0 | 1, fen);
      });
    }
    if (props.puzzle === 'pip')
      queueMicrotask(() => {
        setMode('puzzle');
        loadPuzzle({ id: 'pip', fen: PIP_PUZZLE.fen, n: PIP_PUZZLE.moves, line: PIP_PUZZLE.line }, true);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.fen, props.puzzle, win.nonce]);

  const onPlayerMove = (uci: string) => {
    const g = game.current;
    const pm = g.play(uci);
    if (!pm) return;
    sfx(pm.move & F_CAP ? 'capture' : 'move');
    rerender();
    finish();
  };

  const undo = () => {
    const g = game.current;
    engine.current?.cancelAll();
    setThinking(false);
    if (!g.moves.length) return;
    g.undo();
    if (g.moves.length && g.pos.side !== color) g.undo();
    reported.current = false;
    setAnalysis(null);
    rerender();
  };

  const exportPgn = () => {
    const g = game.current;
    const names = { White: color === 0 ? 'Visiteur' : `Mochi (${level})`, Black: color === 1 ? 'Visiteur' : `Mochi (${level})` };
    const blob = new Blob([g.pgn(names)], { type: 'application/x-chess-pgn' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `partie-contre-pip-${new Date().toISOString().slice(0, 10)}.pgn`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  // --- Problèmes ---------------------------------------------------------------
  const [pIdx, setPIdx] = useState(() => dailyIndex());
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [isPip, setIsPip] = useState(false);
  const pGame = useRef<Game | null>(null);
  const [pStatus, setPStatus] = useState<'playing' | 'wrong' | 'solved' | 'shown'>('playing');
  const [hint, setHint] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const solvedList = useOS((s) => s.progress.puzzlesSolved);

  const loadPuzzle = (p: Puzzle, pip = false) => {
    pGame.current = new Game(p.fen);
    setPuzzle(p);
    setIsPip(pip);
    setPStatus('playing');
    setHint(null);
    rerender();
  };
  useEffect(() => {
    if (mode === 'puzzle' && !puzzle) loadPuzzle(ALL_PUZZLES[pIdx]);
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const attackerSide = puzzle ? (puzzle.fen.split(' ')[1] === 'b' ? 1 : 0) : 0;

  const onPuzzleMove = (uci: string) => {
    const g = pGame.current;
    if (!g || !puzzle) return;
    const pm = g.play(uci);
    if (!pm) return;
    sfx(pm.move & F_CAP ? 'capture' : 'move');
    setHint(null);
    rerender();
    const done = Math.ceil(g.moves.length / 2);
    const remaining = puzzle.n - done;
    const o = g.outcome();
    if (o?.reason === 'mat') {
      setPStatus('solved');
      sfx('win');
      if (isPip) {
        useOS.getState().patchProgress((p) => ({ fragments: p.fragments.includes('NOC') ? p.fragments : [...p.fragments, 'NOC'] }));
        discover('puzzle');
        useUI.getState().notify({ icon: 'pip', title: 'Mochi', body: 'Bravo ! Promesse tenue : la première syllabe est « NOC ». Garde-la bien.', timeout: 9000 });
      } else useOS.getState().patchProgress((p) => ({ puzzlesSolved: p.puzzlesSolved.includes(puzzle.id) ? p.puzzlesSolved : [...p.puzzlesSolved, puzzle.id] }));
      return;
    }
    const ok = remaining > 0 && defenderLoses(g.pos.clone(), remaining + 1);
    if (!ok) {
      setPStatus('wrong');
      setShake(true);
      sfx('error');
      window.setTimeout(() => {
        g.undo();
        setShake(false);
        setPStatus('playing');
        rerender();
      }, 750);
      return;
    }
    // réponse du défenseur
    window.setTimeout(() => {
      const lineIdx = g.moves.length;
      const followsLine = g.moves.every((m, i) => puzzle.line[i] === m.uci);
      let reply = followsLine ? puzzle.line[lineIdx] : undefined;
      if (!reply) {
        let best: number | null = null;
        let bestResist = -1;
        for (const d of g.legal()) {
          const c = g.pos.clone();
          c.make(d);
          let resist = 0;
          for (let j = 1; j < remaining; j++) {
            if (mateIn(c, j)) break;
            resist++;
          }
          if (resist > bestResist) {
            bestResist = resist;
            best = d;
          }
        }
        reply = best !== null ? sqName(mFrom(best)) + sqName(mTo(best)) : undefined;
      }
      if (reply) {
        const r = g.play(reply);
        if (r) sfx(r.move & F_CAP ? 'capture' : 'move');
      }
      rerender();
    }, 450);
  };

  const showSolution = async () => {
    if (!puzzle) return;
    const line = puzzle.line.length ? puzzle.line : solveLine(puzzle);
    const g = new Game(puzzle.fen);
    pGame.current = g;
    setPStatus('shown');
    rerender();
    for (const u of line) {
      await new Promise((r) => window.setTimeout(r, 650));
      if (pGame.current !== g) return;
      g.play(u);
      sfx('move');
      rerender();
    }
  };

  const giveHint = () => {
    if (!puzzle) return;
    const g = pGame.current!;
    const line = puzzle.line.length ? puzzle.line : solveLine(puzzle);
    const followsLine = g.moves.every((m, i) => line[i] === m.uci);
    if (followsLine && line[g.moves.length]) setHint(line[g.moves.length].slice(0, 2));
  };

  // --- Parties célèbres ----------------------------------------------------------
  const [fIdx, setFIdx] = useState(0);
  const [fPly, setFPly] = useState(0);
  const [autoplay, setAutoplay] = useState(false);
  const famous = FAMOUS[fIdx];
  const famousStates = useMemo(() => {
    const g = new Game();
    const states = [{ fen: g.fen(), last: null as null | { from: string; to: string }, san: '' }];
    for (const san of famous.moves.split(' ')) {
      const pm = g.playSan(san);
      if (!pm) break;
      states.push({ fen: g.fen(), last: { from: pm.uci.slice(0, 2), to: pm.uci.slice(2, 4) }, san: pm.sanFr });
    }
    return states;
  }, [famous]);
  useEffect(() => {
    if (!autoplay || mode !== 'famous') return;
    if (fPly >= famousStates.length - 1) {
      queueMicrotask(() => setAutoplay(false));
      return;
    }
    const t = window.setTimeout(() => {
      setFPly((p) => p + 1);
      sfx('move');
    }, 1300);
    return () => window.clearTimeout(t);
  }, [autoplay, fPly, famousStates.length, mode]);
  const famousGame = useMemo(() => new Game(famousStates[fPly].fen), [famousStates, fPly]);

  useEffect(() => {
    setTitle(mode === 'play' ? 'Échecs — Partie contre Mochi' : mode === 'puzzle' ? (isPip ? 'Échecs — Le problème de Mochi' : 'Échecs — Problème du jour') : `Échecs — ${famous.title}`);
  }, [mode, isPip, famous.title, setTitle]);

  // --- Rendu ----------------------------------------------------------------------
  const g = game.current;
  const outcome = g.outcome();
  const last = g.lastMove();
  const pvArrows = showThink && analysis ? analysis.pv.slice(0, 3).map((u, i) => ({ from: u.slice(0, 2), to: u.slice(2, 4), opacity: 0.9 - i * 0.28 })) : [];

  let board: React.ReactNode;
  let panel: React.ReactNode;
  if (mode === 'play') {
    board = (
      <div className="ch-board-wrap">
        <EvalBar score={analysis?.score ?? null} flipped={flipped} />
        <Board pos={g.pos} flipped={flipped} interactive={outcome || thinking ? null : color} lastMove={last ? { from: last.uci.slice(0, 2), to: last.uci.slice(2, 4) } : null} onMove={onPlayerMove} arrows={pvArrows} />
      </div>
    );
    panel = (
      <>
        <div className="ch-pip">
          <PipAvatar size={42} />
          <div className="ch-bubble">
            {thinking ? (
              <span className="ch-thinking">
                Mochi réfléchit<span>.</span>
                <span>.</span>
                <span>.</span>
              </span>
            ) : (
              pipSays
            )}
          </div>
        </div>
        {outcome && (
          <div className="ch-result" role="status">
            <strong>{outcome.result === '1/2-1/2' ? 'Partie nulle' : (outcome.result === '1-0') === (color === 0) ? 'Victoire !' : 'Défaite'}</strong>
            <span className="muted small">par {outcome.reason}</span>
          </div>
        )}
        {setup || !g.moves.length ? (
          <div className="ch-setup">
            <div className="ch-label">Niveau de Mochi</div>
            <div className="ch-levels">
              {LEVELS.map(([id, label, desc]) => (
                <button key={id} className={`ch-level${level === id ? ' is-on' : ''}`} onClick={() => setLevel(id)}>
                  <strong>{label}</strong>
                  <span>{desc}</span>
                </button>
              ))}
            </div>
            <div className="ch-label">Tu joues</div>
            <div className="ch-row">
              <button className="btn" onClick={() => newGame(0)}>
                Les blancs
              </button>
              <button className="btn" onClick={() => newGame(1)}>
                Les noirs
              </button>
              <button className="btn btn-ghost" onClick={() => newGame(Math.random() < 0.5 ? 0 : 1)}>
                Au hasard
              </button>
            </div>
          </div>
        ) : (
          <MoveList moves={g.moves.map((m) => m.sanFr)} startBlack={new Game(g.startFen).turn === 1} />
        )}
        <label className="ch-toggle">
          <input type="checkbox" checked={showThink} onChange={(e) => setShowThink(e.target.checked)} />
          Montrer ce que pense le moteur
        </label>
        {showThink && analysis && (
          <div className="ch-analysis small">
            Profondeur {analysis.depth} · {Math.round(analysis.nps / 1000)} k nœuds/s
            <br />
            <span className="muted">Variante : {analysis.pv.slice(0, 6).join(' ')}</span>
          </div>
        )}
        <div className="ch-row ch-actions">
          <button className="btn btn-sm" onClick={undo} disabled={!g.moves.length}>
            <Glyph name="undo" size={14} /> Annuler
          </button>
          <button className="btn btn-sm" onClick={() => setFlipped((f) => !f)}>
            <Glyph name="flip" size={14} /> Retourner
          </button>
          <button className="btn btn-sm" onClick={exportPgn} disabled={!g.moves.length}>
            <Glyph name="download" size={14} /> PGN
          </button>
          <button className="btn btn-sm btn-primary" onClick={() => setSetup(true)}>
            Nouvelle partie
          </button>
        </div>
      </>
    );
  } else if (mode === 'puzzle') {
    const pg = pGame.current;
    board = pg && (
      <div className="ch-board-wrap">
        <Board
          pos={pg.pos}
          flipped={attackerSide === 1}
          interactive={pStatus === 'playing' && pg.pos.side === attackerSide ? (attackerSide as 0 | 1) : null}
          lastMove={pg.lastMove() ? { from: pg.lastMove()!.uci.slice(0, 2), to: pg.lastMove()!.uci.slice(2, 4) } : null}
          onMove={onPuzzleMove}
          hint={hint}
          shake={shake}
        />
      </div>
    );
    panel = puzzle && (
      <>
        <div className="ch-puzzle-head">
          <div className="ch-label">{isPip ? 'Laissé par Mochi dans les notes d’Iris' : `Problème du jour · n° ${pIdx + 1} / ${ALL_PUZZLES.length}`}</div>
          <h3 className="title-font">
            {attackerSide === 0 ? 'Les blancs' : 'Les noirs'} jouent et font mat en {puzzle.n}
          </h3>
          {!isPip && <p className="muted small">Généré hors ligne par le moteur de Mochi : solution unique vérifiée.</p>}
        </div>
        <div className={`ch-status is-${pStatus}`} role="status">
          {pStatus === 'playing' && (pg && pg.moves.length ? 'Bien ! Continue…' : 'À toi de jouer.')}
          {pStatus === 'wrong' && 'Pas tout à fait… essaie encore.'}
          {pStatus === 'solved' && (isPip ? 'Résolu ! Fragment 1 : NOC' : 'Résolu ! Bravo.')}
          {pStatus === 'shown' && 'Voici la solution.'}
        </div>
        <div className="ch-row ch-actions">
          <button className="btn btn-sm" onClick={giveHint} disabled={pStatus !== 'playing'}>
            Indice
          </button>
          <button className="btn btn-sm" onClick={() => loadPuzzle(puzzle, isPip)}>
            Recommencer
          </button>
          {!isPip && (
            <button className="btn btn-sm" onClick={showSolution}>
              Solution
            </button>
          )}
        </div>
        {!isPip && (
          <div className="ch-row ch-actions">
            <button
              className="btn btn-sm btn-ghost"
              onClick={() => {
                const i = (pIdx - 1 + ALL_PUZZLES.length) % ALL_PUZZLES.length;
                setPIdx(i);
                loadPuzzle(ALL_PUZZLES[i]);
              }}
            >
              <Glyph name="back" size={14} /> Précédent
            </button>
            <button
              className="btn btn-sm btn-ghost"
              onClick={() => {
                const i = (pIdx + 1) % ALL_PUZZLES.length;
                setPIdx(i);
                loadPuzzle(ALL_PUZZLES[i]);
              }}
            >
              Suivant <Glyph name="chevron" size={14} />
            </button>
          </div>
        )}
        {!isPip && <div className="muted small">{solvedList.length} problème{solvedList.length > 1 ? 's' : ''} résolu{solvedList.length > 1 ? 's' : ''} au total.</div>}
        {isPip && (
          <button className="btn btn-sm btn-ghost" onClick={() => { setIsPip(false); loadPuzzle(ALL_PUZZLES[pIdx]); }}>
            Vers le problème du jour
          </button>
        )}
      </>
    );
  } else {
    const st = famousStates[fPly];
    board = (
      <div className="ch-board-wrap">
        <Board pos={famousGame.pos} flipped={false} interactive={null} lastMove={st.last} />
      </div>
    );
    const note = famous.notes[fPly - 1];
    panel = (
      <>
        <div className="ch-famous-list">
          {FAMOUS.map((f, i) => (
            <button
              key={f.id}
              className={`ch-famous${i === fIdx ? ' is-on' : ''}`}
              onClick={() => {
                setFIdx(i);
                setFPly(0);
                setAutoplay(false);
              }}
            >
              <strong className="title-font">{f.title}</strong>
              <span className="muted small">{f.year}</span>
            </button>
          ))}
        </div>
        <div className="ch-famous-meta small">
          <strong>{famous.white}</strong> – <strong>{famous.black}</strong>
          <br />
          <span className="muted">
            {famous.event}, {famous.year} · {famous.result}
          </span>
        </div>
        <div className="ch-comment" aria-live="polite">
          {fPly === 0 ? famous.intro : (note ?? <span className="muted">{`${Math.ceil(fPly / 2)}${fPly % 2 ? '.' : '…'} ${st.san}`}</span>)}
        </div>
        <div className="ch-row ch-actions">
          <button className="btn btn-sm btn-icon" onClick={() => setFPly(0)} aria-label="Début">
            ⏮
          </button>
          <button className="btn btn-sm btn-icon" onClick={() => setFPly((p) => Math.max(0, p - 1))} aria-label="Coup précédent">
            <Glyph name="back" size={14} />
          </button>
          <button className="btn btn-sm btn-primary" onClick={() => setAutoplay((a) => !a)}>
            {autoplay ? <Glyph name="pause" size={14} /> : <Glyph name="play" size={14} />} {autoplay ? 'Pause' : 'Rejouer'}
          </button>
          <button className="btn btn-sm btn-icon" onClick={() => setFPly((p) => Math.min(famousStates.length - 1, p + 1))} aria-label="Coup suivant">
            <Glyph name="chevron" size={14} />
          </button>
          <button className="btn btn-sm btn-icon" onClick={() => setFPly(famousStates.length - 1)} aria-label="Fin">
            ⏭
          </button>
        </div>
        <MoveList moves={famousStates.slice(1).map((s) => s.san)} current={fPly - 1} onPick={(i) => setFPly(i + 1)} />
      </>
    );
  }

  return (
    <div className={`chess${narrow ? ' is-narrow' : ''}`} ref={ref}>
      <div className="ch-main">{board}</div>
      <aside className="ch-side scroll">
        <div className="tabs" role="tablist" aria-label="Mode">
          {(
            [
              ['play', 'Partie'],
              ['puzzle', 'Problèmes'],
              ['famous', 'Parties célèbres'],
            ] as [Mode, string][]
          ).map(([m, l]) => (
            <button key={m} role="tab" aria-selected={mode === m} className="tab" onClick={() => setMode(m)}>
              {l}
            </button>
          ))}
        </div>
        {panel}
      </aside>
    </div>
  );
}

function solveLine(p: Puzzle): string[] {
  return p.line;
}

function MoveList({ moves, startBlack = false, current, onPick }: { moves: string[]; startBlack?: boolean; current?: number; onPick?: (i: number) => void }) {
  const ref = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const list = ref.current;
    const el = (list?.querySelector('.is-current') ?? list?.lastElementChild) as HTMLElement | null;
    if (list && el) list.scrollTop = Math.max(0, el.offsetTop - list.clientHeight / 2);
  }, [moves.length, current]);
  const rows: { n: number; w?: [string, number]; b?: [string, number] }[] = [];
  let i = 0;
  let n = 1;
  if (startBlack && moves.length) {
    rows.push({ n, b: [moves[0], 0] });
    i = 1;
    n++;
  }
  for (; i < moves.length; i += 2, n++) rows.push({ n, w: [moves[i], i], b: moves[i + 1] ? [moves[i + 1], i + 1] : undefined });
  const cell = (c?: [string, number]) =>
    c ? (
      <button className={`ch-move${current === c[1] ? ' is-current' : ''}`} onClick={() => onPick?.(c[1])} disabled={!onPick}>
        {c[0]}
      </button>
    ) : (
      <span />
    );
  return (
    <ol className="ch-moves scroll" ref={ref} aria-label="Coups joués">
      {rows.map((r) => (
        <li key={r.n}>
          <span className="ch-move-n">{r.n}.</span>
          {cell(r.w)}
          {cell(r.b)}
        </li>
      ))}
      {!moves.length && <li className="muted small">Aucun coup pour l’instant.</li>}
    </ol>
  );
}
