import { useState } from 'react';
import type { AppId } from './appIds';

/**
 * Icônes originales de Lucarne OS : des « vignettes de carnet » — fond coloré, trait d'encre.
 */
const INK = '#1b2130';
const s = { stroke: INK, strokeWidth: 2.2, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };

function Tile({ bg, children, label }: { bg: string; children: React.ReactNode; label?: string }) {
  return (
    <svg viewBox="0 0 48 48" className="app-icon-svg" aria-hidden={label ? undefined : true} role={label ? 'img' : undefined} aria-label={label}>
      <rect x="2" y="2" width="44" height="44" rx="13" fill={bg} {...s} />
      <path d="M8 9 Q24 4 40 9" stroke="#fff" strokeOpacity=".35" strokeWidth="2" fill="none" strokeLinecap="round" />
      {children}
    </svg>
  );
}

/** Le slime original de Lucarne : gelée menthe translucide, un grand œil, une pousse, un cœur ambré. */
function SlimeBody({ uid, awake }: { uid: string; awake: boolean }) {
  return (
    <>
      <defs>
        <radialGradient id={`${uid}b`} cx=".38" cy=".3" r=".8">
          <stop offset="0" stopColor="#e9fff6" />
          <stop offset=".45" stopColor="#9eeccf" />
          <stop offset="1" stopColor="#47b896" />
        </radialGradient>
        <radialGradient id={`${uid}c`}>
          <stop offset="0" stopColor="#fff2b8" />
          <stop offset=".5" stopColor="#ffb347" stopOpacity=".9" />
          <stop offset="1" stopColor="#ffb347" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="24" cy="44.5" rx="15" ry="2.4" fill="#0b3a2e" opacity=".18" />
      <g className="mochi-body">
        <path d="M27 9 q2 -6 7 -6 q-1 5 -7 6Z" fill="#6cbf4a" stroke={INK} strokeWidth="1.4" strokeLinejoin="round" />
        <path d="M24 9 q1 -3 3 -1" fill="none" stroke={INK} strokeWidth="1.4" strokeLinecap="round" />
        <path d="M24 9 C35 9 43 20 43 32 C43 37 41 39 38 40 C36 43 33 41 31 43 C28 45 26 42 24 43 C21 44 19 42 16 43 C13 43 12 41 10 40 C6 39 5 36 5 32 C5 20 13 9 24 9Z" fill={`url(#${uid}b)`} stroke={INK} strokeWidth="2" strokeLinejoin="round" opacity=".97" />
        <ellipse cx="15" cy="17" rx="4.5" ry="2.6" transform="rotate(-35 15 17)" fill="#fff" opacity=".75" />
        <circle cx="12" cy="22" r="1.3" fill="#fff" opacity=".7" />
        <circle cx="31" cy="35" r="5.5" fill={`url(#${uid}c)`} className="mochi-core" />
        <g className="pip-eye">
          <circle cx="24" cy="25" r="7.5" fill="#fffdf4" stroke={INK} strokeWidth="1.8" />
          <circle cx="25" cy="25.8" r="4.4" fill="#2d6f8f" />
          <circle cx="25.4" cy="26.2" r="2.1" fill={INK} />
          <circle cx="22.8" cy="23" r="1.5" fill="#fff" />
        </g>
        <ellipse cx="13.5" cy="31" rx="3" ry="1.7" fill="#ff8fa3" opacity=".55" />
        <ellipse cx="34.5" cy="31" rx="3" ry="1.7" fill="#ff8fa3" opacity=".55" />
        <path d="M21.5 34 q1.2 1.4 2.5 0 q1.3 1.4 2.5 0" fill="none" stroke={INK} strokeWidth="1.4" strokeLinecap="round" />
        {awake &&
          [
            [13, 24],
            [35, 24],
            [17, 15],
            [31, 15],
          ].map(([x, y]) => (
            <g key={`${x}${y}`}>
              <circle cx={x} cy={y} r="2.6" fill="#fff6d8" stroke={INK} strokeWidth="1.1" />
              <circle cx={x + 0.3} cy={y + 0.3} r="1.3" fill="#ffb347" />
            </g>
          ))}
      </g>
    </>
  );
}

/** Forme humaine rarissime : un enfant en capuche de gelée (sa « pousse » et son cœur ambré trahissent qui il est). */
export function MochiHuman({ size = 40 }: { size?: number }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} className="pip-avatar is-human" aria-hidden="true">
      <ellipse cx="24" cy="45" rx="12" ry="2" fill="#0b3a2e" opacity=".18" />
      <path d="M13 46 q0 -11 11 -11 q11 0 11 11Z" fill="#6fd2b1" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
      <circle cx="24" cy="40" r="2.3" fill="#ffb347" className="mochi-core" />
      <path d="M24 5 C34 5 39 13 39 22 C39 30 33 35 24 35 C15 35 9 30 9 22 C9 13 14 5 24 5Z" fill="#9eeccf" stroke={INK} strokeWidth="1.8" />
      <path d="M27 6 q2 -5 6 -5 q-1 4 -6 5Z" fill="#6cbf4a" stroke={INK} strokeWidth="1.2" />
      <path d="M13.5 24 C13.5 16 18 12 24 12 C30 12 34.5 16 34.5 24 C34.5 30 30 33 24 33 C18 33 13.5 30 13.5 24Z" fill="#ffe2cc" stroke={INK} strokeWidth="1.4" />
      <path d="M14 20 q5 -6 10 -2 q4 -5 10 2 q-3 -7 -10 -7 q-7 0 -10 7Z" fill="#2f6b5a" />
      <g className="pip-eye">
        <circle cx="20" cy="24" r="1.8" fill={INK} />
        <circle cx="28" cy="24" r="1.8" fill={INK} />
        <circle cx="19.5" cy="23.4" r=".6" fill="#fff" />
        <circle cx="27.5" cy="23.4" r=".6" fill="#fff" />
      </g>
      <ellipse cx="17.5" cy="27.5" rx="2" ry="1.1" fill="#ff8fa3" opacity=".6" />
      <ellipse cx="30.5" cy="27.5" rx="2" ry="1.1" fill="#ff8fa3" opacity=".6" />
      <path d="M22.5 29 q1.5 1.3 3 0" fill="none" stroke={INK} strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

/** Une chance sur 25, une fois par visite : Mochi apparaît sous sa forme humaine. */
export const HUMAN_FORM = typeof window !== 'undefined' && Math.random() < 0.04;

let avatarSeq = 0;
export function PipAvatar({ size = 40, awake = false, human = HUMAN_FORM }: { size?: number; awake?: boolean; human?: boolean }) {
  const [uid] = useState(() => `mo${(avatarSeq++).toString(36)}`);
  if (human && !awake) return <MochiHuman size={size} />;
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} className="pip-avatar" aria-hidden="true">
      <SlimeBody uid={uid} awake={awake} />
    </svg>
  );
}

const ICONS: Record<AppId, () => React.ReactElement> = {
  files: () => (
    <Tile bg="#f2b134">
      <path d="M10 16 h10 l3 3 h15 v18 a2 2 0 0 1 -2 2 H12 a2 2 0 0 1 -2 -2Z" fill="#fff3d6" {...s} />
      <path d="M10 22 h28" {...s} fill="none" />
      <path d="M27 33 c0 -6 4 -9 8 -9 c0 5 -3 9 -8 9Z M27 33 l5 -5" fill="#6c8a2e" {...s} strokeWidth={1.6} />
    </Tile>
  ),
  notes: () => (
    <Tile bg="#6c8a2e">
      <rect x="13" y="9" width="22" height="30" rx="3" fill="#fbf6ea" {...s} />
      <path d="M17 17 h12 M17 22 h14 M17 27 h9" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
      <path d="M31 9 v30" stroke="#f2542d" strokeWidth="2.6" />
      <path d="M13 13 h-3 M13 20 h-3 M13 27 h-3 M13 34 h-3" {...s} />
    </Tile>
  ),
  mail: () => (
    <Tile bg="#0fa3a3">
      <rect x="9" y="14" width="30" height="21" rx="3" fill="#fbf6ea" {...s} />
      <path d="M10 16 L24 27 L38 16" fill="none" {...s} />
      <circle cx="24" cy="28" r="4.2" fill="#f2542d" {...s} strokeWidth={1.6} />
    </Tile>
  ),
  terminal: () => (
    <Tile bg="#283044">
      <path d="M13 18 l6 5 l-6 5" fill="none" stroke="#7ef0e0" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M22 30 h12" stroke="#ffcf5a" strokeWidth="2.6" strokeLinecap="round" />
    </Tile>
  ),
  sketch: () => (
    <Tile bg="#ff7a8a">
      <path d="M11 33 c6 -10 10 4 15 -6 s7 2 11 -2" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" />
      <path d="M30 10 l7 7 l-14 14 l-8 2 l2 -8Z" fill="#fbf6ea" {...s} />
      <path d="M30 10 l7 7 l-3 3 l-7 -7Z" fill="#f2b134" {...s} strokeWidth={1.6} />
    </Tile>
  ),
  chess: () => (
    <Tile bg="#e8dcc4">
      <path d="M17 38 h16 v-3 h-16Z M19 35 c0 -6 2 -9 6 -12 c-4 1 -6 0 -7 -2 l6 -8 c4 0 9 4 9 12 c0 4 -1 7 -2 10Z" fill="#1d2547" {...s} />
      <circle cx="25" cy="18" r="1.4" fill="#ffcf5a" />
      <path d="M8 40 h8 M32 40 h8" stroke={INK} strokeWidth="1.6" opacity=".4" />
    </Tile>
  ),
  bestiary: () => (
    <Tile bg="#8b5cf6">
      <path d="M12 30 c0 -9 5 -15 12 -15 s12 6 12 15 c0 5 -5 8 -12 8 s-12 -3 -12 -8Z" fill="#ffcf5a" {...s} />
      <path d="M15 17 l-3 -6 l6 3 M33 17 l3 -6 l-6 3" fill="#ffcf5a" {...s} strokeWidth={1.6} />
      <circle cx="20" cy="26" r="3.5" fill="#fff" {...s} strokeWidth={1.4} />
      <circle cx="28" cy="26" r="3.5" fill="#fff" {...s} strokeWidth={1.4} />
      <circle cx="21" cy="26.5" r="1.6" fill={INK} />
      <circle cx="29" cy="26.5" r="1.6" fill={INK} />
      <path d="M21 33 q3 2 6 0" fill="none" {...s} strokeWidth={1.4} />
    </Tile>
  ),
  map: () => (
    <Tile bg="#9fd3c7">
      <path d="M9 13 l10 -3 l10 3 l10 -3 v25 l-10 3 l-10 -3 l-10 3Z" fill="#fbf6ea" {...s} />
      <path d="M19 10 v25 M29 13 v25" stroke={INK} strokeWidth="1.4" opacity=".4" />
      <path d="M14 26 c2 -6 8 -8 12 -6 c5 2 8 0 9 3 c-1 5 -8 7 -13 6 c-4 -1 -8 1 -8 -3Z" fill="#6c8a2e" {...s} strokeWidth={1.4} />
      <path d="M30 18 l2 2 m0 -2 l-2 2" stroke="#f2542d" strokeWidth="2" strokeLinecap="round" />
    </Tile>
  ),
  pip: () => (
    <svg viewBox="0 0 48 48" className="app-icon-svg" aria-hidden="true">
      <rect x="2" y="2" width="44" height="44" rx="13" fill="#1f4d5a" {...s} />
      <g transform="translate(4 3) scale(.83)">
        <PipGlyph />
      </g>
    </svg>
  ),
  radio: () => (
    <Tile bg="#f2542d">
      <path d="M14 16 L32 8" {...s} />
      <rect x="9" y="16" width="30" height="21" rx="4" fill="#fbf6ea" {...s} />
      <circle cx="18" cy="27" r="5" fill="#283044" {...s} strokeWidth={1.6} />
      <circle cx="18" cy="27" r="1.6" fill="#ffcf5a" />
      <path d="M27 23 h8 M27 27 h8 M27 31 h5" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
    </Tile>
  ),
  viewer: () => (
    <Tile bg="#b9d4e8">
      <rect x="10" y="12" width="28" height="24" rx="2" fill="#fbf6ea" {...s} />
      <path d="M12 33 l8 -9 l5 5 l4 -4 l7 8Z" fill="#6c8a2e" {...s} strokeWidth={1.4} />
      <circle cx="31" cy="19" r="3" fill="#f2b134" {...s} strokeWidth={1.4} />
    </Tile>
  ),
  settings: () => (
    <Tile bg="#c9c2b2">
      <path d="M13 15 h22 M13 24 h22 M13 33 h22" {...s} />
      <circle cx="19" cy="15" r="3.5" fill="#f2542d" {...s} strokeWidth={1.6} />
      <circle cx="30" cy="24" r="3.5" fill="#0fa3a3" {...s} strokeWidth={1.6} />
      <circle cx="22" cy="33" r="3.5" fill="#f2b134" {...s} strokeWidth={1.6} />
    </Tile>
  ),
  makingof: () => (
    <Tile bg="#1f3b63">
      <path d="M11 36 V14 a3 3 0 0 1 3 -3 h20 a3 3 0 0 1 3 3 v22Z" fill="#2c5a8f" {...s} />
      <path d="M15 17 h18 M15 22 h12 M15 27 h15" stroke="#cfe3f7" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M10 37 h28" stroke="#ffcf5a" strokeWidth="3" strokeLinecap="round" />
      <path d="M14 37 v-3 M19 37 v-2 M24 37 v-3 M29 37 v-2 M34 37 v-3" stroke={INK} strokeWidth="1.4" />
    </Tile>
  ),
};

function PipGlyph() {
  return <SlimeBody uid="moicon" awake={false} />;
}

export function AppIcon({ app }: { app: AppId }) {
  const I = ICONS[app];
  return <I />;
}

/** Petits pictogrammes d'interface (trait seul, couleur courante). */
export function Glyph({ name, size = 16 }: { name: string; size?: number }) {
  const p = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const paths: Record<string, React.ReactNode> = {
    close: <path d="M5 5 L15 15 M15 5 L5 15" {...p} />,
    min: <path d="M5 13 H15" {...p} />,
    max: <rect x="5" y="5" width="10" height="10" rx="2" {...p} />,
    restore: <path d="M7 7 h8 v8 h-8Z M5 13 V5 h8" {...p} />,
    search: <path d="M9 4 a5 5 0 1 0 0.01 0Z M13 13 L17 17" {...p} />,
    back: <path d="M12 4 L6 10 L12 16" {...p} />,
    chevron: <path d="M8 5 L13 10 L8 15" {...p} />,
    sound: <path d="M4 8 h3 l4 -3 v10 l-4 -3 h-3Z M14 7 q2 3 0 6" {...p} />,
    mute: <path d="M4 8 h3 l4 -3 v10 l-4 -3 h-3Z M14 8 l4 4 M18 8 l-4 4" {...p} />,
    star: <path d="M10 3 l2 5 h5 l-4 3 l2 5 l-5 -3 l-5 3 l2 -5 l-4 -3 h5Z" {...p} />,
    folder: <path d="M3 6 h5 l2 2 h7 v8 H3Z" {...p} />,
    file: <path d="M5 3 h7 l3 3 v11 H5Z M12 3 v3 h3" {...p} />,
    image: <path d="M3 5 h14 v10 H3Z M4 14 l4 -4 l3 3 l2 -2 l4 3" {...p} />,
    lock: <path d="M5 9 h10 v8 H5Z M7 9 V6 a3 3 0 0 1 6 0 v3" {...p} />,
    eye: <path d="M2 10 q8 -8 16 0 q-8 8 -16 0Z M10 8 a2 2 0 1 0 .01 0" {...p} />,
    grid: <path d="M4 4 h5 v5 H4Z M11 4 h5 v5 h-5Z M4 11 h5 v5 H4Z M11 11 h5 v5 h-5Z" {...p} />,
    list: <path d="M4 5 h12 M4 10 h12 M4 15 h12" {...p} />,
    up: <path d="M10 15 V5 M5 10 l5 -5 l5 5" {...p} />,
    trash: <path d="M4 6 h12 M8 6 V4 h4 v2 M6 6 l1 11 h6 l1 -11" {...p} />,
    undo: <path d="M7 5 L3 9 L7 13 M3 9 h9 a4 4 0 0 1 0 8 h-2" {...p} />,
    redo: <path d="M13 5 L17 9 L13 13 M17 9 H8 a4 4 0 0 0 0 8 h2" {...p} />,
    download: <path d="M10 3 v10 M6 9 l4 4 l4 -4 M4 16 h12" {...p} />,
    save: <path d="M4 4 h10 l2 2 v10 H4Z M7 4 v4 h6 V4 M7 16 v-5 h6 v5" {...p} />,
    flip: <path d="M6 4 v12 M6 4 l-3 3 M14 16 V4 M14 16 l3 -3" {...p} />,
    send: <path d="M3 10 L17 4 L12 17 L10 11Z" {...p} />,
    moon: <path d="M14 13 a6 6 0 1 1 -6 -9 a5 5 0 0 0 6 9Z" {...p} />,
    sun: <path d="M10 6 a4 4 0 1 0 .01 0 M10 1 v2 M10 17 v2 M1 10 h2 M17 10 h2 M4 4 l1.5 1.5 M14.5 14.5 L16 16 M4 16 l1.5 -1.5 M14.5 5.5 L16 4" {...p} />,
    cloud: <path d="M6 15 a3.5 3.5 0 0 1 0 -7 a4.5 4.5 0 0 1 8.5 1 a3 3 0 0 1 0 6Z" {...p} />,
    rain: <path d="M6 12 a3.5 3.5 0 0 1 0 -7 a4.5 4.5 0 0 1 8.5 1 a3 3 0 0 1 0 6Z M7 15 l-1 2 M11 15 l-1 2 M15 15 l-1 2" {...p} />,
    fog: <path d="M3 7 h14 M5 10 h12 M3 13 h14 M6 16 h9" {...p} />,
    play: <path d="M6 4 L16 10 L6 16Z" {...p} />,
    pause: <path d="M6 4 v12 M14 4 v12" {...p} />,
    plus: <path d="M10 4 v12 M4 10 h12" {...p} />,
    attach: <path d="M14 8 l-5 5 a2 2 0 0 1 -3 -3 l6 -6 a3.5 3.5 0 0 1 5 5 l-6 6" {...p} />,
    reply: <path d="M8 5 L3 10 L8 15 M3 10 h8 a6 6 0 0 1 6 6" {...p} />,
    home: <path d="M3 10 L10 3 L17 10 M5 8 v9 h10 V8" {...p} />,
    music: <path d="M8 15 V4 l8 -2 v11 M8 15 a2.5 2.5 0 1 1 -.01 0 M16 13 a2.5 2.5 0 1 1 -.01 0" {...p} />,
    musicoff: <path d="M8 15 V4 l8 -2 v11 M8 15 a2.5 2.5 0 1 1 -.01 0 M16 13 a2.5 2.5 0 1 1 -.01 0 M3 3 L17 17" {...p} />,
  };
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} aria-hidden="true" className="glyph">
      {paths[name] ?? null}
    </svg>
  );
}
