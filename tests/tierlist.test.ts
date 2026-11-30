import { describe, it, expect } from 'vitest';
import { decodeTiers, emptyTiers, encodeTiers, tiersFromHash, unranked } from '../src/apps/bestiary/tierCodec';
import { CREATURES } from '../src/world/creatures';

describe('encodage de la tier list dans l’URL', () => {
  it('aller-retour exact, ordre conservé', () => {
    const t = emptyTiers();
    t.S = ['lumelle', 'pieuvrette', 'brumeloup'];
    t.A = ['pimpoule'];
    t.D = ['rocaillon', 'vasebulle'];
    const code = encodeTiers(t);
    expect(code).toMatch(/^[SABCD0-9a-z-]+$/);
    expect(decodeTiers(code)).toEqual(t);
  });
  it('liste vide et toutes les créatures', () => {
    expect(decodeTiers(encodeTiers(emptyTiers()))).toEqual(emptyTiers());
    const t = emptyTiers();
    t.B = CREATURES.map((c) => c.id);
    expect(decodeTiers(encodeTiers(t)).B).toHaveLength(40);
    expect(unranked(t)).toEqual([]);
  });
  it('résiste aux entrées corrompues (doublons, indices hors limites, rangs inconnus)', () => {
    const d = decodeTiers('S0000zz-X01-A01-B0');
    expect(d.S).toEqual([CREATURES[0].id]);
    expect(d.A).toEqual([CREATURES[1].id]);
    expect(d.B).toEqual([]);
    expect(decodeTiers('n’importe quoi')).toEqual(emptyTiers());
  });
  it('lecture depuis l’ancre de l’URL', () => {
    const t = emptyTiers();
    t.C = ['meduson'];
    expect(tiersFromHash(`#tl=${encodeTiers(t)}`)?.C).toEqual(['meduson']);
    expect(tiersFromHash('#autre')).toBeNull();
  });
});
