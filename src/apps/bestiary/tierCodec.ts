import { CREATURES } from '../../world/creatures';

/** Encodage compact d'une tier list dans l'URL : « S0a0b-A0c-… » (indices base 36 sur 2 caractères). */
export const TIERS = ['S', 'A', 'B', 'C', 'D'] as const;
export type Tier = (typeof TIERS)[number];
export type TierState = Record<Tier, string[]>;

export const emptyTiers = (): TierState => ({ S: [], A: [], B: [], C: [], D: [] });

export function encodeTiers(t: TierState): string {
  return TIERS.map((k) => k + t[k].map((id) => CREATURES.findIndex((c) => c.id === id).toString(36).padStart(2, '0')).join('')).join('-');
}

export function decodeTiers(code: string): TierState {
  const out = emptyTiers();
  const used = new Set<string>();
  for (const part of code.split('-')) {
    const k = part[0] as Tier;
    if (!TIERS.includes(k)) continue;
    const body = part.slice(1);
    for (let i = 0; i + 2 <= body.length; i += 2) {
      const idx = parseInt(body.slice(i, i + 2), 36);
      const c = CREATURES[idx];
      if (c && !used.has(c.id)) {
        used.add(c.id);
        out[k].push(c.id);
      }
    }
  }
  return out;
}

export const unranked = (t: TierState) => {
  const placed = new Set(TIERS.flatMap((k) => t[k]));
  return CREATURES.filter((c) => !placed.has(c.id)).map((c) => c.id);
};

/** Extrait la tier list de l'ancre de l'URL (#tl=…). */
export function tiersFromHash(hash: string): TierState | null {
  const m = /[#&]tl=([A-Za-z0-9-]*)/.exec(hash);
  return m ? decodeTiers(m[1]) : null;
}
