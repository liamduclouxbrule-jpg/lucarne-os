import { hashString, mulberry32 } from '../world/rng';

/**
 * Heure réelle du visiteur, éventuellement simulée via `?heure=HH:MM` (captures, tests, curieux).
 * L'heure simulée avance normalement à partir de la valeur donnée.
 */
let offsetMs = 0;
(function initOverride() {
  if (typeof location === 'undefined') return;
  const m = /[?&]heure=(\d{1,2})(?::|h|%3A)?(\d{2})?/.exec(location.search);
  if (!m) return;
  const now = new Date();
  const target = new Date(now);
  target.setHours(Math.min(23, +m[1]), m[2] ? Math.min(59, +m[2]) : 0, 0, 0);
  offsetMs = target.getTime() - now.getTime();
})();

export const now = () => new Date(Date.now() + offsetMs);
export const setTimeOffsetForTests = (ms: number) => {
  offsetMs = ms;
};

export type DayPhase = 'night' | 'dawn' | 'day' | 'dusk';

const dayOfYear = (d: Date) => Math.floor((d.getTime() - new Date(d.getFullYear(), 0, 0).getTime()) / 86400000);

/** Lever/coucher (heures décimales) selon la saison, latitude tempérée fictive de Velune. */
export function sunTimes(d: Date) {
  const doy = dayOfYear(d);
  const dayLen = 12 + 3.6 * Math.sin((2 * Math.PI * (doy - 80)) / 365);
  const noon = 13.2;
  return { rise: noon - dayLen / 2, set: noon + dayLen / 2, dayLen };
}

/** Altitude du soleil en degrés (approximation lisse, -40..+65). */
export function sunAltitude(d: Date): number {
  const h = d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
  const { rise, set, dayLen } = sunTimes(d);
  const maxAlt = 25 + dayLen * 2.6;
  if (h >= rise && h <= set) return maxAlt * Math.sin((Math.PI * (h - rise)) / dayLen);
  const nightLen = 24 - dayLen;
  const t = h > set ? h - set : h + 24 - set;
  return -40 * Math.sin((Math.PI * t) / nightLen);
}

export function dayPhase(d: Date = now()): DayPhase {
  const alt = sunAltitude(d);
  if (alt > 5) return 'day';
  if (alt < -7) return 'night';
  return d.getHours() < 12 ? 'dawn' : 'dusk';
}

export const isDarkTheme = (d: Date = now()) => sunAltitude(d) < -2;

/** Créneau du secret n°4 : la créature rare n'apparaît qu'entre 22 h et 5 h (heure réelle). */
export const isDeepNight = (d: Date = now()) => d.getHours() >= 22 || d.getHours() < 5;

/** Phase lunaire réelle : 0 = nouvelle lune, 0.5 = pleine lune. */
export function moonPhase(d: Date = now()): number {
  const synodic = 29.530588853;
  const ref = Date.UTC(2000, 0, 6, 18, 14);
  const days = (d.getTime() - ref) / 86400000;
  const p = (days / synodic) % 1;
  return p < 0 ? p + 1 : p;
}

export function moonName(p: number): string {
  const names = [
    'nouvelle lune',
    'premier croissant',
    'premier quartier',
    'lune gibbeuse croissante',
    'pleine lune',
    'lune gibbeuse décroissante',
    'dernier quartier',
    'dernier croissant',
  ];
  return names[Math.round(p * 8) % 8];
}

export type WeatherKind = 'clair' | 'voile' | 'nuageux' | 'brume' | 'pluie' | 'averse';

export interface Weather {
  kind: WeatherKind;
  label: string;
  cloud: number; // 0..1 couverture
  rain: number; // 0..1
  fog: number; // 0..1
  wind: number; // -1..1 (vers l'est positif)
  temp: number; // °C
}

const LABELS: Record<WeatherKind, string> = {
  clair: 'Ciel clair',
  voile: 'Voilé',
  nuageux: 'Nuageux',
  brume: 'Brume',
  pluie: 'Pluie fine',
  averse: 'Averses',
};

/** Météo procédurale de Velune : change toutes les 3 h, identique pour tous à la même heure. */
export function weatherAt(d: Date = now()): Weather {
  const block = Math.floor(d.getHours() / 3);
  const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}-${block}`;
  const r = mulberry32(hashString(key));
  const roll = r();
  const kind: WeatherKind = roll < 0.34 ? 'clair' : roll < 0.55 ? 'voile' : roll < 0.72 ? 'nuageux' : roll < 0.83 ? 'brume' : roll < 0.95 ? 'pluie' : 'averse';
  const base = { clair: [0.12, 0, 0], voile: [0.35, 0, 0.08], nuageux: [0.7, 0, 0.05], brume: [0.4, 0, 0.6], pluie: [0.8, 0.45, 0.15], averse: [0.9, 0.9, 0.1] }[kind];
  const doy = dayOfYear(d);
  const season = Math.sin((2 * Math.PI * (doy - 110)) / 365);
  const alt = sunAltitude(d);
  const temp = Math.round(14 + season * 7 + Math.max(-4, Math.min(5, alt / 9)) + (r() - 0.5) * 3 - base[1] * 3);
  return { kind, label: LABELS[kind], cloud: base[0], rain: base[1], fog: base[2], wind: (r() - 0.5) * 2, temp };
}

export const formatTime = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

export const formatDateLong = (d: Date) =>
  d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
