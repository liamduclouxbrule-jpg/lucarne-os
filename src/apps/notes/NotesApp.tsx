import { Fragment, useEffect, useMemo, useState } from 'react';
import type { AppProps } from '../../os/apps';
import { isAvailable, openApp } from '../../os/apps';
import { useOS } from '../../os/store';
import { discoverCreatures } from '../../os/discovery';
import { Glyph } from '../../os/icons';
import { useElementWidth } from '../../os/hooks';
import { NOTES, MORSE, type Block, type Note } from '../../content/notes';
import { imageDataUrl } from '../../content/images';
import { formatWorldDate, relativeDays, worldDate } from '../../content/calendar';
import { creatureById } from '../../world/creatures';
import { creatureSVG } from '../../world/genome';
import { HABITATS } from '../../world/island';
import { Diagram } from '../../chess/pieces';
import { PIP_PUZZLE } from '../../chess/pipPuzzle';
import './notes.css';

export function Inline({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|_[^_]+_|\[\[[a-z]+\]\])/g);
  return (
    <>
      {parts.map((p, i) => {
        if (p.startsWith('**')) return <strong key={i}>{p.slice(2, -2)}</strong>;
        if (p.startsWith('_') && p.endsWith('_') && p.length > 2) return <em key={i}>{p.slice(1, -1)}</em>;
        if (p.startsWith('[[')) {
          const c = creatureById(p.slice(2, -2));
          if (!c) return <Fragment key={i}>{p}</Fragment>;
          return isAvailable('bestiary') ? (
            <button key={i} className="nt-creature-link" onClick={() => openApp('bestiary', { creature: c.id })}>
              {c.name}
            </button>
          ) : (
            <strong key={i}>{c.name}</strong>
          );
        }
        return <Fragment key={i}>{p}</Fragment>;
      })}
    </>
  );
}

function Sketch({ id, caption }: { id: string; caption: string }) {
  const c = creatureById(id);
  const svg = useMemo(() => (c ? creatureSVG(c, { animated: true, uid: 'nt' + id }) : ''), [c, id]);
  if (!c) return null;
  return (
    <figure className="nt-sketch">
      <div className="nt-sketch-art" dangerouslySetInnerHTML={{ __html: svg }} />
      <figcaption>
        <Inline text={caption} />
      </figcaption>
    </figure>
  );
}

function PipPuzzleBlock() {
  const solved = useOS((s) => s.secrets.includes('puzzle'));
  return (
    <div className="nt-chess">
      <Diagram fen={PIP_PUZZLE.fen} size={208} />
      <div className="nt-chess-side">
        <div className="title-font">Les blancs jouent et matent en {PIP_PUZZLE.moves}.</div>
        <p className="muted small">Recopié de l'écran, au crayon, à 2 h du matin.</p>
        {solved ? (
          <div className="nt-fragment">
            <span className="muted small">Mochi a tenu parole :</span>
            <strong>Fragment 1 : NOC</strong>
          </div>
        ) : (
          <button className="btn btn-primary btn-sm" onClick={() => openApp('chess', { puzzle: 'pip' })} disabled={!isAvailable('chess')}>
            Résoudre dans Échecs
          </button>
        )}
      </div>
    </div>
  );
}

function MorseTable() {
  return (
    <div className="nt-morse" role="table" aria-label="Alphabet morse">
      {Object.entries(MORSE).map(([l, m]) => (
        <div key={l} className="nt-morse-cell" role="row">
          <strong role="cell">{l}</strong>
          <span role="cell">{m}</span>
        </div>
      ))}
    </div>
  );
}

function BlockView({ b }: { b: Block }) {
  switch (b.t) {
    case 'p':
      return (
        <p>
          <Inline text={b.text} />
        </p>
      );
    case 'h':
      return <h3 className="nt-h">{b.text}</h3>;
    case 'quote':
      return (
        <blockquote className="nt-quote">
          <Inline text={b.text} />
        </blockquote>
      );
    case 'list':
      return (
        <ul className={`nt-list${b.checks ? ' is-check' : ''}`}>
          {b.items.map((it, i) => (
            <li key={i} className={b.checks?.[i] ? 'is-done' : ''}>
              {b.checks && <span className="nt-box" aria-hidden="true">{b.checks[i] ? '✓' : ''}</span>}
              <Inline text={it} />
            </li>
          ))}
        </ul>
      );
    case 'sketch':
      return <Sketch id={b.creature} caption={b.caption} />;
    case 'image':
      return (
        <figure className="nt-image">
          <button className="nt-image-btn" onClick={() => openApp('viewer', { image: b.image, title: b.caption })} disabled={!isAvailable('viewer')}>
            <img src={imageDataUrl(b.image)} alt={b.caption} loading="lazy" />
          </button>
          <figcaption>{b.caption}</figcaption>
        </figure>
      );
    case 'map':
      return isAvailable('map') ? (
        <button className="btn btn-sm nt-maplink" onClick={() => openApp('map', { region: b.region })}>
          <Glyph name="eye" size={14} /> {b.label}
        </button>
      ) : null;
    case 'chess':
      return <PipPuzzleBlock />;
    case 'morse':
      return <MorseTable />;
  }
}

function NoteView({ note }: { note: Note }) {
  const d = worldDate(note.daysAgo);
  return (
    <article className="nt-paper">
      <div className="nt-meta">
        <span className="chip">{note.notebook}</span>
        {note.region && <span className="chip">{HABITATS[note.region].name}</span>}
        <span className="muted small">
          {formatWorldDate(d)} · {relativeDays(note.daysAgo)}
        </span>
      </div>
      <h2 className="nt-title title-font">{note.title}</h2>
      {note.blocks.map((b, i) => (
        <BlockView key={i} b={b} />
      ))}
      <div className="nt-sign">— I. M.</div>
    </article>
  );
}

export default function NotesApp({ props, win, setTitle }: AppProps) {
  const read = useOS((s) => s.progress.notesRead);
  const [current, setCurrent] = useState<string | null>(null);
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const narrow = width === 0 || width < 640;

  useEffect(() => {
    if (typeof props.note === 'string') queueMicrotask(() => setCurrent(props.note as string));
  }, [props.note, win.nonce]);

  const selected = NOTES.find((n) => n.id === (current ?? (narrow ? null : NOTES[0].id)));

  useEffect(() => {
    if (!selected) return;
    useOS.getState().markRead('notesRead', selected.id);
    // Les créatures croisées dans le carnet entrent dans le bestiaire
    const ids = selected.blocks.flatMap((b) => (b.t === 'sketch' ? [b.creature] : 'text' in b ? [...b.text.matchAll(/\[\[([a-z]+)\]\]/g)].map((m) => m[1]) : b.t === 'list' ? b.items.flatMap((i) => [...i.matchAll(/\[\[([a-z]+)\]\]/g)].map((m) => m[1])) : []));
    window.setTimeout(() => discoverCreatures(ids, 'carnet'), 900);
    setTitle(`Notes — ${selected.title}`);
  }, [selected, setTitle]);

  const groups = ['Terrain', 'Nuits', 'Personnel'] as const;
  const list = (
    <nav className="nt-list-pane scroll" aria-label="Carnets">
      {groups.map((g) => (
        <section key={g}>
          <h3 className="nt-group">Carnet « {g} »</h3>
          {NOTES.filter((n) => n.notebook === g).map((n) => (
            <button key={n.id} className={`nt-item${selected?.id === n.id ? ' is-on' : ''}`} onClick={() => setCurrent(n.id)}>
              <span className="nt-item-title">
                {!read.includes(n.id) && <span className="nt-unread" aria-label="non lue" />}
                {n.title}
              </span>
              <span className="nt-item-date">{relativeDays(n.daysAgo)}</span>
            </button>
          ))}
        </section>
      ))}
    </nav>
  );

  return (
    <div className={`notes${narrow ? ' is-narrow' : ''}`} ref={ref}>
      {(!narrow || !selected) && list}
      {selected && (
        <div className="nt-reader scroll">
          {narrow && (
            <button className="btn btn-ghost btn-sm nt-back" onClick={() => setCurrent(null)}>
              <Glyph name="back" size={14} /> Carnets
            </button>
          )}
          <NoteView note={selected} />
        </div>
      )}
    </div>
  );
}
