import { describe, it, expect } from 'vitest';
import { morseTimeline, RadioEngine, SECRET_FREQ, STATIONS, MORSE_WORD } from '../src/apps/radio/radioEngine';
import { MORSE } from '../src/content/notes';

describe('Radio Velune', () => {
  it('le message caché est le fragment 3 en morse', () => {
    expect(MORSE_WORD).toBe('RNE');
    const tl = morseTimeline('RNE');
    const symbols = tl.filter(([, on]) => on).map(([len]) => (len === 1 ? '·' : '–')).join('');
    expect(symbols).toBe(MORSE.R + MORSE.N + MORSE.E);
    expect(tl.filter(([len, on]) => !on && len === 3)).toHaveLength(2); // séparations entre lettres
  });
  it('force du signal : stations, grésillement et fréquence cachée', () => {
    for (const s of STATIONS) expect(RadioEngine.signal(s.freq).strength).toBe(1);
    expect(RadioEngine.signal(91.9).station).toBeNull();
    expect(RadioEngine.signal(SECRET_FREQ).secret).toBe(1);
    expect(RadioEngine.signal(105.9).secret).toBe(0);
    expect(STATIONS.every((s) => Math.abs(s.freq - SECRET_FREQ) > 1)).toBe(true);
  });
});
