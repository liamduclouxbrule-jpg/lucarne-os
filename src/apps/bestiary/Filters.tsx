import { ACTIVITY_LIST, RARITY_ORDER, SIZE_CLASSES, sizeClass, type Activity, type Creature, type Rarity } from '../../world/creatures';
import { VISIBLE_HABITATS, type HabitatId } from '../../world/island';
import { Glyph } from '../../os/icons';

export interface FilterState {
  habitats: HabitatId[];
  rarities: Rarity[];
  activities: Activity[];
  sizes: string[];
  q: string;
  sort: 'nom' | 'taille' | 'rareté' | 'date';
}

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

export function applyFilters(list: Creature[], f: FilterState): Creature[] {
  const q = fold(f.q.trim());
  const out = list.filter(
    (c) =>
      (!f.habitats.length || f.habitats.includes(c.habitat)) &&
      (!f.rarities.length || f.rarities.includes(c.rarity)) &&
      (!f.activities.length || f.activities.includes(c.activity)) &&
      (!f.sizes.length || f.sizes.includes(sizeClass(c.size))) &&
      (!q || fold(`${c.name} ${c.latin} ${c.diet}`).includes(q)),
  );
  const by: Record<FilterState['sort'], (a: Creature, b: Creature) => number> = {
    nom: (a, b) => a.name.localeCompare(b.name, 'fr'),
    taille: (a, b) => a.size - b.size,
    rareté: (a, b) => RARITY_ORDER.indexOf(b.rarity) - RARITY_ORDER.indexOf(a.rarity),
    date: (a, b) => a.first.localeCompare(b.first),
  };
  return out.sort(by[f.sort]);
}

const SHORT: Partial<Record<HabitatId, string>> = { anse: 'Anse', foret: 'Forêt', lande: 'Lande', falaises: 'Falaises', marais: 'Marais', recif: 'Récif' };

function toggle<T>(arr: T[], v: T): T[] {
  return arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];
}

export function Filters({ value: f, onChange, compact = false }: { value: FilterState; onChange: (f: FilterState) => void; compact?: boolean }) {
  const groups: [string, string[], keyof FilterState, (v: string) => string][] = [
    ['Habitat', VISIBLE_HABITATS.map((h) => h.id), 'habitats', (v) => SHORT[v as HabitatId] ?? v],
    ['Rareté', RARITY_ORDER.filter((r) => r !== 'unique'), 'rarities', (v) => v],
    ['Activité', ACTIVITY_LIST, 'activities', (v) => v],
    ['Taille', [...SIZE_CLASSES], 'sizes', (v) => v],
  ];
  const active = f.habitats.length + f.rarities.length + f.activities.length + f.sizes.length;
  return (
    <div className={`bs-filters${compact ? ' is-compact' : ''}`}>
      <div className="bs-filter-top">
        <label className="bs-search">
          <Glyph name="search" size={16} />
          <input value={f.q} onChange={(e) => onChange({ ...f, q: e.target.value })} placeholder="Chercher une créature…" aria-label="Chercher une créature" />
        </label>
        <label className="bs-sort">
          <span className="sr-only">Trier par</span>
          <select className="field" value={f.sort} onChange={(e) => onChange({ ...f, sort: e.target.value as FilterState['sort'] })} aria-label="Trier par">
            <option value="nom">Nom</option>
            <option value="taille">Taille</option>
            <option value="rareté">Rareté</option>
            <option value="date">Observation</option>
          </select>
        </label>
        {active > 0 && (
          <button className="btn btn-ghost btn-sm" onClick={() => onChange({ ...f, habitats: [], rarities: [], activities: [], sizes: [] })}>
            Effacer ({active})
          </button>
        )}
      </div>
      <div className="bs-chips">
        {groups.map(([label, values, key, show]) => (
          <div key={label} className="bs-chip-group" role="group" aria-label={label}>
            <span className="bs-chip-label">{label}</span>
            {values.map((v) => {
              const on = (f[key] as string[]).includes(v);
              return (
                <button key={v} className={`chip${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => onChange({ ...f, [key]: toggle(f[key] as string[], v) })}>
                  {show(v)}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
