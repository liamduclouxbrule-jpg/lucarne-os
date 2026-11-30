import { useEffect, useMemo, useRef, useState } from 'react';
import { PieceSvg, type PieceChar } from '../../chess/pieces';
import { KING, mFrom, mPromo, mTo, sqName, sqParse, type Position } from '../../chess/engine/board';

const CHARS = ' PNBRQK  pnbrqk';

export interface BoardProps {
  pos: Position;
  flipped: boolean;
  /** Le joueur peut-il bouger les pièces de ce camp ? (null = aucune interaction) */
  interactive: 0 | 1 | null;
  lastMove?: { from: string; to: string } | null;
  onMove?: (uci: string) => void;
  arrows?: { from: string; to: string; opacity: number }[];
  hint?: string | null;
  shake?: boolean;
}

interface Drag {
  from: number;
  x: number;
  y: number;
  piece: PieceChar;
}

export function Board({ pos, flipped, interactive, lastMove, onMove, arrows = [], hint, shake }: BoardProps) {
  const [sel, setSel] = useState<number | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [promo, setPromo] = useState<{ from: number; to: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const fen = pos.fen();
  const legal = useMemo(() => (interactive !== null && pos.side === interactive ? pos.legalMoves() : []), [fen, interactive]); // eslint-disable-line react-hooks/exhaustive-deps
  const targets = sel !== null ? legal.filter((m) => mFrom(m) === sel) : [];
  const checkSq = pos.inCheck() ? pos.king[pos.side] : -1;

  useEffect(() => {
    queueMicrotask(() => {
      setSel(null);
      setPromo(null);
    });
  }, [fen]);

  const toXY = (s: number) => {
    const f = s & 7;
    const r = s >> 4;
    return flipped ? { col: 7 - f, row: r } : { col: f, row: 7 - r };
  };
  const sqAt = (clientX: number, clientY: number): number | null => {
    const r = ref.current!.getBoundingClientRect();
    const col = Math.floor(((clientX - r.left) / r.width) * 8);
    const row = Math.floor(((clientY - r.top) / r.height) * 8);
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    return flipped ? row * 16 + (7 - col) : (7 - row) * 16 + col;
  };

  const tryMove = (from: number, to: number) => {
    const cands = legal.filter((m) => mFrom(m) === from && mTo(m) === to);
    if (!cands.length) return false;
    if (cands.length > 1 && cands.some((m) => mPromo(m))) {
      setPromo({ from, to });
      return true;
    }
    onMove?.(sqName(from) + sqName(to));
    setSel(null);
    return true;
  };

  const ownPiece = (s: number) => {
    const p = pos.sq[s];
    return p !== 0 && p >> 3 === interactive && pos.side === interactive;
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (interactive === null || promo) return;
    const s = sqAt(e.clientX, e.clientY);
    if (s === null) return;
    if (sel !== null && s !== sel && tryMove(sel, s)) return;
    if (ownPiece(s)) {
      setSel(s);
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      setDrag({ from: s, x: e.clientX, y: e.clientY, piece: CHARS[pos.sq[s]] as PieceChar });
    } else setSel(null);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (drag) setDrag({ ...drag, x: e.clientX, y: e.clientY });
  };
  const onPointerUp = (e: React.PointerEvent) => {
    if (!drag) return;
    const s = sqAt(e.clientX, e.clientY);
    const from = drag.from;
    setDrag(null);
    if (s !== null && s !== from) tryMove(from, s);
  };

  const squares = [];
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const s = flipped ? row * 16 + (7 - col) : (7 - row) * 16 + col;
      const name = sqName(s);
      const dark = (row + col) % 2 === 1;
      const isLast = lastMove && (lastMove.from === name || lastMove.to === name);
      const target = targets.find((m) => mTo(m) === s);
      squares.push(
        <div
          key={name}
          className={`bd-sq${dark ? ' is-dark' : ''}${isLast ? ' is-last' : ''}${sel === s ? ' is-sel' : ''}${s === checkSq ? ' is-check' : ''}${hint === name ? ' is-hint' : ''}`}
          data-sq={name}
        >
          {col === 0 && <span className="bd-rank">{name[1]}</span>}
          {row === 7 && <span className="bd-file">{name[0]}</span>}
          {target && <span className={`bd-target${pos.sq[s] ? ' is-cap' : ''}`} />}
        </div>,
      );
    }
  }

  const pieces = [];
  const arrivingTo = lastMove ? sqParse(lastMove.to) : -1;
  const arrivingFrom = lastMove ? sqParse(lastMove.from) : -1;
  for (let s = 0; s < 128; s++) {
    if (s & 0x88) continue;
    const p = pos.sq[s];
    if (!p) continue;
    const { col, row } = toXY(s);
    const dragging = drag?.from === s;
    let anim: React.CSSProperties = {};
    if (s === arrivingTo && arrivingFrom >= 0) {
      const a = toXY(arrivingFrom);
      anim = { ['--dx' as string]: `${(a.col - col) * 100}%`, ['--dy' as string]: `${(a.row - row) * 100}%` };
    }
    pieces.push(
      <div
        key={`${s}-${p}-${s === arrivingTo ? lastMove?.from : ''}`}
        className={`bd-piece${dragging ? ' is-ghost' : ''}${s === arrivingTo ? ' is-arriving' : ''}${(p & 7) === KING && s === checkSq ? ' is-checked' : ''}`}
        style={{ transform: `translate(${col * 100}%, ${row * 100}%)`, ...anim }}
      >
        <PieceSvg piece={CHARS[p] as PieceChar} />
      </div>,
    );
  }

  const arrowEls = arrows.map((a, i) => {
    const A = toXY(sqParse(a.from));
    const B = toXY(sqParse(a.to));
    const x1 = A.col + 0.5;
    const y1 = A.row + 0.5;
    const x2 = B.col + 0.5;
    const y2 = B.row + 0.5;
    const len = Math.hypot(x2 - x1, y2 - y1);
    const ux = (x2 - x1) / len;
    const uy = (y2 - y1) / len;
    const ex = x2 - ux * 0.32;
    const ey = y2 - uy * 0.32;
    return (
      <g key={i} opacity={a.opacity}>
        <line x1={x1 + ux * 0.2} y1={y1 + uy * 0.2} x2={ex} y2={ey} className="bd-arrow" />
        <polygon points={`${x2},${y2} ${ex - uy * 0.22},${ey + ux * 0.22} ${ex + uy * 0.22},${ey - ux * 0.22}`} className="bd-arrow-head" />
      </g>
    );
  });

  const boardRect = ref.current?.getBoundingClientRect();
  const sqSize = boardRect ? boardRect.width / 8 : 0;

  return (
    <div
      ref={ref}
      className={`board${shake ? ' is-shake' : ''}${interactive !== null && pos.side === interactive ? ' is-active' : ''}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => setDrag(null)}
      role="grid"
      aria-label="Échiquier"
    >
      {squares}
      <div className="bd-pieces">{pieces}</div>
      {arrows.length > 0 && (
        <svg className="bd-arrows" viewBox="0 0 8 8" aria-hidden="true">
          {arrowEls}
        </svg>
      )}
      {drag && boardRect && (
        <div className="bd-drag" style={{ width: sqSize, height: sqSize, left: drag.x - boardRect.left - sqSize / 2, top: drag.y - boardRect.top - sqSize / 2 }}>
          <PieceSvg piece={drag.piece} />
        </div>
      )}
      {promo && (
        <div className="bd-promo" role="dialog" aria-label="Promotion">
          {(['q', 'r', 'b', 'n'] as const).map((k) => {
            const pc = (pos.side === 0 ? k.toUpperCase() : k) as PieceChar;
            return (
              <button
                key={k}
                className="bd-promo-btn"
                aria-label={`Promouvoir en ${{ q: 'dame', r: 'tour', b: 'fou', n: 'cavalier' }[k]}`}
                onClick={() => {
                  onMove?.(sqName(promo.from) + sqName(promo.to) + k);
                  setPromo(null);
                }}
              >
                <PieceSvg piece={pc} />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
