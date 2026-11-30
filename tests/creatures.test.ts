import { describe, it, expect } from 'vitest';
import { CREATURES, VEILLEUR } from '../src/world/creatures';
import { creatureSVG } from '../src/world/genome';
import { imageSVG } from '../src/content/images';

/** Vérifie qu'aucun élément n'a d'attribut en double (fatal pour un SVG chargé comme image). */
function assertNoDuplicateAttrs(svg: string) {
  for (const tag of svg.match(/<[a-zA-Z][^>]*>/g) ?? []) {
    const names = [...tag.matchAll(/\s([a-zA-Z:-]+)="/g)].map((m) => m[1]);
    expect(new Set(names).size, tag).toBe(names.length);
  }
}

describe('créatures procédurales', () => {
  it('40 créatures aux identifiants uniques', () => {
    expect(CREATURES.length).toBe(40);
    expect(new Set(CREATURES.map((c) => c.id)).size).toBe(40);
  });
  it('génération déterministe et SVG bien formé', () => {
    for (const c of [...CREATURES, VEILLEUR]) {
      const a = creatureSVG(c, { uid: 'x' });
      expect(a).toBe(creatureSVG(c, { uid: 'x' }));
      expect(a.startsWith('<svg')).toBe(true);
      assertNoDuplicateAttrs(a);
      assertNoDuplicateAttrs(creatureSVG(c, { uid: 'y', silhouette: true, animated: true, px: 64 }));
    }
  });
  it('des silhouettes différentes pour des graines différentes', () => {
    const set = new Set(CREATURES.map((c) => creatureSVG(c, { uid: 'z' })));
    expect(set.size).toBe(40);
  });
  it('les images générées du disque sont bien formées', () => {
    for (const ref of [{ type: 'photo', creature: 'pieuvrette' }, { type: 'croquis', creature: 'mousselin' }, { type: 'blur' }, { type: 'prints' }, { type: 'veilleur' }] as const) assertNoDuplicateAttrs(imageSVG(ref));
  });
});
