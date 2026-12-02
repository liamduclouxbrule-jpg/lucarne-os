import { useEffect, useMemo, useState } from 'react';
import type { AppProps } from '../../os/apps';
import { isAvailable, openApp } from '../../os/apps';
import { useOS } from '../../os/store';
import { Glyph } from '../../os/icons';
import { useElementWidth } from '../../os/hooks';
import { CREATURES, VEILLEUR, creatureById, formatSize, type Creature } from '../../world/creatures';
import { creatureSVG, paletteFor } from '../../world/genome';
import { HABITATS } from '../../world/island';
import { DESCRIPTIONS } from '../../content/bestiary';
import { applyFilters, Filters, type FilterState } from './Filters';
import { TierList } from './TierList';
import './bestiary.css';

const RARITY_STARS: Record<string, number> = { commune: 1, 'peu commune': 2, rare: 3, légendaire: 4, unique: 5 };
const RARITY_CLASS: Record<string, string> = { commune: 'c', 'peu commune': 'pc', rare: 'r', légendaire: 'l', unique: 'u' };
const ACTIVITY_ICON: Record<string, string> = { diurne: 'sun', nocturne: 'moon', crépusculaire: 'cloud' };

const formatFirst = (d: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
  if (!m) return d;
  return new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
};

function Card({ c, locked, onOpen }: { c: Creature; locked?: boolean; onOpen: () => void }) {
  const svg = useMemo(() => creatureSVG(c, { animated: !locked, silhouette: locked, uid: 'bc' + c.id, shadow: true }), [c, locked]);
  const pal = paletteFor(c);
  return (
    <button className={`bs-card${locked ? ' is-locked' : ''}`} onClick={onOpen} style={{ ['--tint' as string]: pal.belly }} data-creature={c.id}>
      <span className="bs-card-art" dangerouslySetInnerHTML={{ __html: svg }} />
      <span className="bs-card-name title-font">{locked ? '???' : c.name}</span>
      <span className="bs-card-meta">
        {locked ? (
          'Fiche verrouillée'
        ) : (
          <>
            <Glyph name={ACTIVITY_ICON[c.activity]} size={12} /> {HABITATS[c.habitat].name}
          </>
        )}
      </span>
      {!locked && (
        <span className={`bs-rarity is-${RARITY_CLASS[c.rarity]}`} aria-label={`Rareté : ${c.rarity}`}>
          {'★'.repeat(RARITY_STARS[c.rarity])} {c.rarity}
        </span>
      )}
    </button>
  );
}

function Detail({ c, onBack }: { c: Creature; onBack: () => void }) {
  const svg = useMemo(() => creatureSVG(c, { animated: true, uid: 'bd' + c.id, shadow: true }), [c]);
  const pal = paletteFor(c);
  const rows: [string, string][] = [
    ['Habitat', c.id === 'veilleur' ? 'Îlot sans nom (et ailleurs…)' : `${HABITATS[c.habitat].name} — ${HABITATS[c.habitat].biome}`],
    ['Rareté', c.rarity],
    ['Régime', c.diet],
    ['Taille', c.size ? formatSize(c.size) : 'variable'],
    ['Activité', c.activity],
    ['Première observation', formatFirst(c.first)],
  ];
  return (
    <article className="bs-detail scroll" style={{ ['--tint' as string]: pal.belly, ['--tint-strong' as string]: pal.body }}>
      <button className="btn btn-ghost btn-sm" onClick={onBack}>
        <Glyph name="back" size={14} /> Toutes les fiches
      </button>
      <div className="bs-detail-grid">
        <div className="bs-detail-art" dangerouslySetInnerHTML={{ __html: svg }} />
        <div className="bs-detail-txt">
          <div className="bs-kicker">Fiche n° {c.id === 'veilleur' ? 41 : CREATURES.indexOf(c) + 1}</div>
          <h2 className="title-font bs-detail-name">{c.name}</h2>
          <div className="bs-latin">{c.latin}</div>
          <p className="bs-desc">{DESCRIPTIONS[c.id]}</p>
          <dl className="bs-stats">
            {rows.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          {isAvailable('map') && c.id !== 'veilleur' && (
            <button className="btn btn-sm" onClick={() => openApp('map', { region: c.habitat })}>
              <Glyph name="eye" size={14} /> Voir son habitat sur la carte
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export default function BestiaryApp({ props, win, setTitle }: AppProps) {
  const [tab, setTab] = useState<'cards' | 'tier'>(props.tab === 'tier' ? 'tier' : 'cards');
  const [current, setCurrent] = useState<string | null>(typeof props.creature === 'string' ? props.creature : null);
  const [filters, setFilters] = useState<FilterState>({ habitats: [], rarities: [], activities: [], sizes: [], q: '', sort: 'nom' });
  const finale = useOS((s) => s.progress.finale);
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const [lockedMsg, setLockedMsg] = useState(false);

  useEffect(() => {
    queueMicrotask(() => {
      if (typeof props.creature === 'string') {
        setTab('cards');
        setCurrent(props.creature);
      }
      if (props.tab === 'tier') setTab('tier');
    });
  }, [props.creature, props.tab, win.nonce]);

  const discovered = useOS((s) => s.progress.discovered);
  const list = useMemo(() => applyFilters(CREATURES.filter((c) => discovered.includes(c.id)), filters), [filters, discovered]);
  const remaining = CREATURES.length - discovered.filter((id) => CREATURES.some((c) => c.id === id)).length;
  const cur = current ? creatureById(current) : null;
  const showVeilleur = !filters.q && !filters.habitats.length && !filters.rarities.length && !filters.activities.length && !filters.sizes.length;

  useEffect(() => {
    setTitle(tab === 'tier' ? 'Bestiaire — Tier list' : cur ? `Bestiaire — ${cur.name}` : 'Bestiaire de Velune');
  }, [tab, cur, setTitle]);

  return (
    <div className={`bestiary${width && width < 640 ? ' is-narrow' : ''}`} ref={ref}>
      <div className="bs-head">
        <div className="tabs" role="tablist" aria-label="Vue">
          <button role="tab" className="tab" aria-selected={tab === 'cards'} onClick={() => setTab('cards')}>
            Fiches
          </button>
          <button role="tab" className="tab" aria-selected={tab === 'tier'} onClick={() => setTab('tier')}>
            Tier list
          </button>
        </div>
        <span className="bs-progress" title={`${CREATURES.length - remaining} créatures découvertes sur ${CREATURES.length}`}>
          <span className="bs-progress-bar">
            <span style={{ width: `${((CREATURES.length - remaining) / CREATURES.length) * 100}%` }} />
          </span>
          <span className="small">
            <strong>{CREATURES.length - remaining}</strong>/{CREATURES.length} découvertes
          </span>
        </span>
      </div>
      {tab === 'tier' ? (
        <div className="bs-body scroll">
          <TierList initial={typeof props.tl === 'string' ? props.tl : undefined} />
        </div>
      ) : cur && (cur.id === 'veilleur' ? finale : discovered.includes(cur.id)) ? (
        <Detail c={cur} onBack={() => setCurrent(null)} />
      ) : (
        <div className="bs-body scroll">
          <Filters value={filters} onChange={setFilters} />
          <div className="bs-grid">
            {list.map((c) => (
              <Card key={c.id} c={c} onOpen={() => setCurrent(c.id)} />
            ))}
            {showVeilleur && (
              <Card
                c={VEILLEUR}
                locked={!finale}
                onOpen={() => {
                  if (finale) setCurrent('veilleur');
                  else setLockedMsg(true);
                }}
              />
            )}
          </div>
          {lockedMsg && (
            <div className="bs-locked-note" role="status">
              <Glyph name="lock" size={16} /> « Fiche n° 41 : je n’ai encore rien écrit ici. Page blanche, comme dit Anselme. » — Iris
              <button className="btn btn-ghost btn-sm" onClick={() => setLockedMsg(false)} aria-label="Fermer">
                <Glyph name="close" size={12} />
              </button>
            </div>
          )}
          {remaining > 0 && !filters.q && (
            <div className="bs-remaining">
              <strong>Encore {remaining} créature{remaining > 1 ? 's' : ''} à découvrir.</strong> Touche celles qui passent sur l’île, lis les carnets d’Iris, explore la carte… Certaines ne sortent que la nuit.
            </div>
          )}
          {!list.length && <div className="empty">Aucune créature ne correspond à ces filtres.</div>}
        </div>
      )}
    </div>
  );
}
