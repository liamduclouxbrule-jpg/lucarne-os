import { describe, it, expect } from 'vitest';
import { checkPassword, normalizePassword, SECRETS, TOTAL_SECRETS, nextHint } from '../src/os/secrets';
import { makeSequenceDetector, TOUCH_SEQ } from '../src/os/konami';

describe('secrets', () => {
  it('il y a exactement 12 secrets aux identifiants uniques', () => {
    expect(TOTAL_SECRETS).toBe(12);
    expect(new Set(SECRETS.map((s) => s.id)).size).toBe(12);
    for (const s of SECRETS) expect(s.hints.length).toBeGreaterThan(0);
  });
  it('mot de passe : tolère casse, accents, espaces et tirets', () => {
    expect(checkPassword('nocturne')).toBe(true);
    expect(checkPassword('NOC-TU-RNE')).toBe(true);
    expect(checkPassword(' Noc tu rne ')).toBe(true);
    expect(checkPassword('nocturnes')).toBe(false);
    expect(normalizePassword('Nöc')).toBe('NOC');
  });
  it('indices progressifs : jamais une solution brute, et null quand tout est trouvé', () => {
    const h = nextHint([], 0)!;
    expect(h.def.id).toBe('hidden');
    expect(nextHint(SECRETS.map((s) => s.id))).toBeNull();
    for (const s of SECRETS) for (const hint of s.hints) expect(hint.toUpperCase()).not.toContain('NOCTURNE');
  });
  it('code Konami clavier et équivalent tactile', () => {
    let n = 0;
    const det = makeSequenceDetector(() => n++);
    'ArrowUp ArrowUp ArrowDown ArrowDown ArrowLeft ArrowRight ArrowLeft ArrowRight B A'.split(' ').forEach(det);
    expect(n).toBe(1);
    'ArrowUp ArrowUp ArrowUp ArrowDown ArrowDown ArrowLeft ArrowRight ArrowLeft ArrowRight b a'.split(' ').forEach(det);
    expect(n).toBe(2);
    const touch = makeSequenceDetector(() => n++, TOUCH_SEQ);
    TOUCH_SEQ.forEach(touch);
    expect(n).toBe(3);
  });
});
