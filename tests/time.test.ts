import { describe, it, expect } from 'vitest';
import { moonPhase, sunAltitude, dayPhase, isDeepNight, weatherAt } from '../src/os/time';

describe('temps réel de Velune', () => {
  it('phase lunaire : nouvelle lune du 8 avril 2024 et pleine lune du 17 octobre 2024', () => {
    const nl = moonPhase(new Date(Date.UTC(2024, 3, 8, 18, 21)));
    expect(Math.min(nl, 1 - nl)).toBeLessThan(0.02);
    expect(Math.abs(moonPhase(new Date(Date.UTC(2024, 9, 17, 11, 26))) - 0.5)).toBeLessThan(0.02);
  });
  it('il fait nuit à 23 h et jour à midi', () => {
    const d = new Date(2026, 5, 15, 23, 0);
    expect(dayPhase(d)).toBe('night');
    expect(sunAltitude(new Date(2026, 5, 15, 13, 0))).toBeGreaterThan(30);
    expect(dayPhase(new Date(2026, 11, 15, 12, 30))).toBe('day');
  });
  it('créneau de la créature rare : 22 h – 5 h', () => {
    expect(isDeepNight(new Date(2026, 0, 1, 22, 0))).toBe(true);
    expect(isDeepNight(new Date(2026, 0, 1, 4, 59))).toBe(true);
    expect(isDeepNight(new Date(2026, 0, 1, 5, 0))).toBe(false);
    expect(isDeepNight(new Date(2026, 0, 1, 21, 59))).toBe(false);
  });
  it('la météo est déterministe pour une heure donnée', () => {
    const d = new Date(2026, 2, 3, 12, 10);
    expect(weatherAt(d).kind).toEqual(weatherAt(new Date(2026, 2, 3, 14, 50)).kind);
    expect(weatherAt(d)).toEqual(weatherAt(new Date(2026, 2, 3, 12, 10)));
  });
});
