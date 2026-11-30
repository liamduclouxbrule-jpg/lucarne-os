import { now } from '../os/time';

/** Le monde d'Iris vit 14 ans devant nous : même jour, même mois, autre année. */
export const WORLD_YEAR_OFFSET = 14;

export function worldDate(daysAgo: number, hour = 9, minute = 0): Date {
  const d = now();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d;
}

export const worldYear = (d: Date) => d.getFullYear() + WORLD_YEAR_OFFSET;

export function formatWorldDate(d: Date, withTime = false): string {
  const base = `${d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'long' })} ${worldYear(d)}`;
  return withTime ? `${base}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : base;
}

export function relativeDays(daysAgo: number): string {
  if (daysAgo <= 0) return "aujourd'hui";
  if (daysAgo === 1) return 'hier';
  if (daysAgo < 7) return `il y a ${daysAgo} jours`;
  if (daysAgo < 14) return 'la semaine dernière';
  if (daysAgo < 31) return `il y a ${Math.round(daysAgo / 7)} semaines`;
  return `il y a ${Math.round(daysAgo / 30)} mois`;
}
