/** Jeu de pièces original de Lucarne : silhouettes géométriques à l'encre. */
export type PieceChar = 'P' | 'N' | 'B' | 'R' | 'Q' | 'K' | 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

const BASE = 'M10 39 h25 a2 2 0 0 1 2 2 v1 H8 v-1 a2 2 0 0 1 2 -2Z';

const SHAPES: Record<string, string> = {
  p: `M22.5 9 a5.5 5.5 0 0 1 3.6 9.7 c3 1.6 5 4.4 5.4 7.8 h-3.5 c1.6 3.6 3 7.5 4 12.5 H13 c1 -5 2.4 -8.9 4 -12.5 h-3.5 c.4 -3.4 2.4 -6.2 5.4 -7.8 A5.5 5.5 0 0 1 22.5 9Z ${BASE}`,
  r: `M12 9 h4 v4 h4 v-4 h5 v4 h4 v-4 h4 v8 l-3 3 v13 l3 6 H12 l3 -6 v-13 l-3 -3Z ${BASE}`,
  n: `M14 39 c-.5 -6 2 -10 6.5 -13.5 c-3 .3 -5.5 1.8 -7.5 4 c-2 .2 -3.3 -1 -3 -3 c1 -4.5 4.5 -9 8 -12.5 l-1 -4.5 l4 2.5 l1.5 -3.5 l2 4.2 c6.5 2.3 10.2 9 10 17 c0 3.5 -.6 6.6 -1.5 9.3Z ${BASE}`,
  b: `M22.5 6 a3 3 0 0 1 1.6 5.5 c5.4 3.2 8.4 8.6 7.4 14 c-.4 2 -1.6 3.6 -3.4 4.6 c.6 2.8 1.8 5.8 3.4 8.9 H13 c1.6 -3.1 2.8 -6.1 3.4 -8.9 c-1.8 -1 -3 -2.6 -3.4 -4.6 c-1 -5.4 2 -10.8 7.4 -14 A3 3 0 0 1 22.5 6Z ${BASE}`,
  q: `M9 14 a2.5 2.5 0 1 1 .1 0 l4.4 12 l3.5 -15 a2.5 2.5 0 1 1 2 0 l3.5 13.5 l3.5 -13.5 a2.5 2.5 0 1 1 2 0 l3.5 15 l4.4 -12 a2.5 2.5 0 1 1 .1 0 l-3 25 H12Z ${BASE}`,
  k: `M21 4 h3 v3 h3 v3 h-3 v4 c6 .8 11 4.5 11 10 c0 4.5 -2.6 8.6 -5 15 H13 c-2.4 -6.4 -5 -10.5 -5 -15 c0 -5.5 5 -9.2 11 -10 v-4 h-3 v-3 h3Z ${BASE}`,
};

const DETAILS: Record<string, string> = {
  p: '',
  r: 'M15 20 h15 M15 33 h15',
  n: 'M23.5 14.5 a1.2 1.2 0 1 0 .1 0 M17 24 c2 -1 4 -1.5 6 -1',
  b: 'M24 15 l-4 6 M15.5 30.5 h14',
  q: 'M12.5 33 h20',
  k: 'M12.5 33 h20 M17 22 c3.5 -2 7.5 -2 11 0',
};

export function PieceSvg({ piece, className }: { piece: PieceChar; className?: string }) {
  const white = piece === piece.toUpperCase();
  const k = piece.toLowerCase();
  return (
    <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
      <path d={SHAPES[k]} fill={white ? '#f8f2e4' : '#262d3f'} stroke={white ? '#1b2130' : '#0e121c'} strokeWidth="1.6" strokeLinejoin="round" />
      {DETAILS[k] && <path d={DETAILS[k]} fill="none" stroke={white ? '#1b2130' : '#d9d2c0'} strokeWidth="1.3" strokeLinecap="round" opacity={white ? 0.7 : 0.6} />}
    </svg>
  );
}

export const PIECE_NAMES: Record<string, string> = { p: 'pion', n: 'cavalier', b: 'fou', r: 'tour', q: 'dame', k: 'roi' };

/** Petit diagramme statique d'une position FEN. */
export function Diagram({ fen, size = 240, flipped = false }: { fen: string; size?: number; flipped?: boolean }) {
  const rows = fen.split(' ')[0].split('/');
  const cells: { sq: string; piece: PieceChar | null; dark: boolean }[] = [];
  rows.forEach((row, r) => {
    let f = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) {
        for (let i = 0; i < +ch; i++) {
          cells.push({ sq: 'abcdefgh'[f] + (8 - r), piece: null, dark: (r + f) % 2 === 1 });
          f++;
        }
      } else {
        cells.push({ sq: 'abcdefgh'[f] + (8 - r), piece: ch as PieceChar, dark: (r + f) % 2 === 1 });
        f++;
      }
    }
  });
  const ordered = flipped ? [...cells].reverse() : cells;
  return (
    <div className="diagram" style={{ width: size, height: size }} role="img" aria-label="Diagramme d'échecs">
      {ordered.map((c) => (
        <div key={c.sq} className={`diagram-sq${c.dark ? ' is-dark' : ''}`}>
          {c.piece && <PieceSvg piece={c.piece} />}
        </div>
      ))}
    </div>
  );
}
