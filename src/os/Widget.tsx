import { useMemo } from 'react';
import { useNow } from './hooks';
import { dayPhase, formatTime, moonName, moonPhase, sunTimes, weatherAt } from './time';
import { CREATURES } from '../world/creatures';
import { creatureSVG } from '../world/genome';
import { Glyph } from './icons';
import { openApp } from './apps';
import { useOS } from './store';
import { discoverCreatures } from './discovery';

export function MoonIcon({ phase, size = 18 }: { phase: number; size?: number }) {
  const k = Math.cos(2 * Math.PI * phase);
  const right = phase < 0.5;
  const r = 8;
  const rx = Math.max(0.01, Math.abs(k) * r);
  const sweepOuter = right ? 1 : 0;
  const sweepInner = right ? (k > 0 ? 0 : 1) : k > 0 ? 1 : 0;
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} aria-hidden="true" className="moon-icon">
      <circle cx="10" cy="10" r={r} fill="currentColor" opacity=".18" />
      <path d={`M10 2 A${r} ${r} 0 0 ${sweepOuter} 10 18 A${rx} ${r} 0 0 ${sweepInner} 10 2Z`} fill="currentColor" />
      <circle cx="10" cy="10" r={r} fill="none" stroke="currentColor" strokeWidth="1" opacity=".5" />
    </svg>
  );
}

export const weatherGlyph = (k: string) => (k === 'clair' ? 'sun' : k === 'brume' ? 'fog' : k === 'pluie' || k === 'averse' ? 'rain' : 'cloud');

export function VeluneWidget({ compact = false }: { compact?: boolean }) {
  const d = useNow(10_000);
  const w = weatherAt(d);
  const mp = moonPhase(d);
  const phase = dayPhase(d);
  const st = sunTimes(d);
  const fmtH = (h: number) => `${Math.floor(h)}h${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
  const dayKey = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const species = useMemo(() => {
    const active = CREATURES.filter((c) => (phase === 'night' ? c.activity === 'nocturne' : phase === 'day' ? c.activity === 'diurne' : c.activity === 'crépusculaire'));
    let h = 0;
    for (const ch of dayKey) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return active[h % active.length];
  }, [dayKey, phase]);
  const known = useOS((s) => s.progress.discovered.includes(species.id));
  const svg = useMemo(() => creatureSVG(species, { animated: known, silhouette: !known, uid: 'wdg' }), [species, known]);
  const phaseLabel = { night: 'Nuit', dawn: 'Aube', day: 'Jour', dusk: 'Crépuscule' }[phase];

  return (
    <aside className={`velune-widget${compact ? ' is-compact' : ''}`} aria-label="Velune maintenant">
      <div className="vw-top">
        <div>
          <div className="vw-kicker">Velune · {phaseLabel.toLowerCase()}</div>
          <div className="vw-time title-font">{formatTime(d)}</div>
          <div className="vw-date">{d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
        </div>
        <div className="vw-meta">
          <span title={w.label}>
            <Glyph name={weatherGlyph(w.kind)} size={16} /> {w.label}, {w.temp}°
          </span>
          <span title={`Phase lunaire réelle : ${moonName(mp)}`}>
            <MoonIcon phase={mp} size={16} /> {moonName(mp)}
          </span>
          {!compact && (
            <span>
              <Glyph name="sun" size={16} /> {fmtH(st.rise)} – {fmtH(st.set)}
            </span>
          )}
        </div>
      </div>
      <button className="vw-species" onClick={() => (discoverCreatures([species.id], 'widget').length ? undefined : openApp('bestiary', { creature: species.id }))}>
        <span className="vw-species-art" dangerouslySetInnerHTML={{ __html: svg }} />
        <span className="vw-species-txt">
          <span className="vw-kicker">Espèce du jour</span>
          <span className="vw-species-name title-font">{known ? species.name : 'Espèce mystère'}</span>
          <span className="vw-species-latin">{known ? species.latin : 'Touche pour l’observer'}</span>
        </span>
      </button>
    </aside>
  );
}
