import { audioContext, unlockAudio } from '../../os/sound';
import { dayPhase, now, weatherAt } from '../../os/time';
import { MORSE } from '../../content/notes';

/** Radio Velune : musique générative en Web Audio (aucun fichier), selon l'heure et la météo. */
export interface Station {
  freq: number;
  name: string;
  desc: string;
  kind: 'ressac' | 'canopee' | 'brume' | 'lanterne';
}

export const STATIONS: Station[] = [
  { freq: 89.3, name: 'Ressac', desc: 'Le souffle de la mer et des nappes lentes', kind: 'ressac' },
  { freq: 94.7, name: 'Canopée', desc: 'Notes pincées, échos de forêt', kind: 'canopee' },
  { freq: 99.1, name: 'Brume', desc: 'Accords tenus, très doux', kind: 'brume' },
  { freq: 103.5, name: 'Lanterne', desc: 'Boîte à musique pour veilleurs', kind: 'lanterne' },
];
export const SECRET_FREQ = 106.6;
export const FREQ_MIN = 87.5;
export const FREQ_MAX = 108;
export const MORSE_WORD = 'RNE';

/** Séquence morse : liste de [durée en unités, son ?]. */
export function morseTimeline(word: string): [number, boolean][] {
  const out: [number, boolean][] = [];
  word.split('').forEach((ch, li) => {
    if (li > 0) out.push([3, false]);
    MORSE[ch].split('').forEach((sym, si) => {
      if (si > 0) out.push([1, false]);
      out.push([sym === '·' ? 1 : 3, true]);
    });
  });
  out.push([9, false]); // pause entre les répétitions
  return out;
}

const SCALES = {
  day: [0, 2, 4, 7, 9, 12, 14, 16],
  night: [0, 3, 5, 7, 10, 12, 15, 17],
  dusk: [0, 2, 3, 7, 9, 12, 14, 15],
};

export class RadioEngine {
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private music!: GainNode;
  private staticGain!: GainNode;
  private morseGain!: GainNode;
  private morseOsc!: OscillatorNode;
  private noiseSrc!: AudioBufferSourceNode;
  private filter!: BiquadFilterNode;
  private delay!: DelayNode;
  analyser!: AnalyserNode;
  private timer = 0;
  private nextTime = 0;
  private step = 0;
  private freq = STATIONS[0].freq;
  private morseIdx = 0;
  private morseNext = 0;
  private drone: OscillatorNode[] = [];
  onMorse?: (sym: '·' | '–' | ' ' | null) => void;
  volume = 0.7;

  get running() {
    return !!this.ctx;
  }

  start(): boolean {
    unlockAudio();
    const ctx = audioContext();
    if (!ctx) return false;
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.out.gain.value = this.volume;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.out.connect(this.analyser).connect(ctx.destination);
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 3200;
    this.music = ctx.createGain();
    this.delay = ctx.createDelay(1.5);
    this.delay.delayTime.value = 0.38;
    const fb = ctx.createGain();
    fb.gain.value = 0.32;
    this.music.connect(this.filter).connect(this.out);
    this.music.connect(this.delay);
    this.delay.connect(fb).connect(this.delay);
    this.delay.connect(this.filter);
    // grésillement entre les stations
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noiseSrc = ctx.createBufferSource();
    this.noiseSrc.buffer = buf;
    this.noiseSrc.loop = true;
    const nf = ctx.createBiquadFilter();
    nf.type = 'bandpass';
    nf.frequency.value = 2400;
    nf.Q.value = 0.6;
    this.staticGain = ctx.createGain();
    this.staticGain.gain.value = 0;
    this.noiseSrc.connect(nf).connect(this.staticGain).connect(this.out);
    this.noiseSrc.start();
    // morse
    this.morseOsc = ctx.createOscillator();
    this.morseOsc.frequency.value = 640;
    this.morseGain = ctx.createGain();
    this.morseGain.gain.value = 0;
    const mg = ctx.createGain();
    mg.gain.value = 0;
    this.morseOsc.connect(this.morseGain).connect(mg).connect(this.out);
    (this as unknown as { morseLevel: GainNode }).morseLevel = mg;
    this.morseOsc.start();
    this.nextTime = ctx.currentTime + 0.1;
    this.morseNext = ctx.currentTime + 0.3;
    this.timer = window.setInterval(() => this.tick(), 60);
    this.tune(this.freq);
    return true;
  }

  stop() {
    window.clearInterval(this.timer);
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.out.gain.setTargetAtTime(0, t, 0.05);
    const nodes = [this.noiseSrc, this.morseOsc, ...this.drone];
    window.setTimeout(() => {
      nodes.forEach((n) => {
        try {
          n.stop();
        } catch {
          /* déjà arrêté */
        }
      });
      this.out.disconnect();
    }, 200);
    this.drone = [];
    this.ctx = null;
    this.onMorse?.(null);
  }

  setVolume(v: number) {
    this.volume = v;
    if (this.ctx) this.out.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }

  /** Station la plus proche et force du signal (0..1). */
  static signal(freq: number): { station: Station | null; strength: number; secret: number } {
    let best: Station | null = null;
    let bd = Infinity;
    for (const s of STATIONS) {
      const dd = Math.abs(s.freq - freq);
      if (dd < bd) {
        bd = dd;
        best = s;
      }
    }
    const strength = Math.max(0, 1 - bd / 0.45);
    const secret = Math.max(0, 1 - Math.abs(freq - SECRET_FREQ) / 0.25);
    return { station: strength > 0 ? best : null, strength, secret };
  }

  tune(freq: number) {
    this.freq = freq;
    if (!this.ctx) return;
    const { strength, secret } = RadioEngine.signal(freq);
    const t = this.ctx.currentTime;
    this.music.gain.setTargetAtTime(strength * 0.9, t, 0.08);
    this.staticGain.gain.setTargetAtTime(Math.max(0, 0.22 * (1 - Math.max(strength, secret)) + 0.02), t, 0.08);
    const ml = (this as unknown as { morseLevel: GainNode }).morseLevel;
    ml.gain.setTargetAtTime(secret * 0.5, t, 0.08);
    if (secret <= 0) this.onMorse?.(null);
    this.updateDrone();
  }

  private mood() {
    const d = now();
    const ph = dayPhase(d);
    const w = weatherAt(d);
    return { scale: ph === 'night' ? SCALES.night : ph === 'day' ? SCALES.day : SCALES.dusk, tempo: ph === 'night' ? 0.62 : ph === 'day' ? 0.4 : 0.5, bright: ph === 'day' ? 3800 : 1800, rain: w.rain, ph };
  }

  private updateDrone() {
    if (!this.ctx) return;
    const { station } = RadioEngine.signal(this.freq);
    const want = station && (station.kind === 'brume' || station.kind === 'ressac') ? station.kind : null;
    const cur = this.drone.length ? (this.drone[0] as unknown as { kind?: string }).kind : null;
    if (want === cur) return;
    this.drone.forEach((o) => {
      try {
        o.stop(this.ctx!.currentTime + 0.5);
      } catch {
        /* */
      }
    });
    this.drone = [];
    if (!want) return;
    const base = want === 'brume' ? 110 : 82.41;
    const { scale } = this.mood();
    for (const iv of [0, scale[2], scale[4], 12]) {
      const o = this.ctx.createOscillator();
      o.type = want === 'brume' ? 'sine' : 'triangle';
      o.frequency.value = base * Math.pow(2, iv / 12);
      o.detune.value = (Math.random() - 0.5) * 12;
      const g = this.ctx.createGain();
      g.gain.value = 0;
      g.gain.setTargetAtTime(0.045, this.ctx.currentTime, 1.5);
      o.connect(g).connect(this.music);
      o.start();
      (o as unknown as { kind: string }).kind = want;
      this.drone.push(o);
    }
  }

  private note(freq: number, t: number, dur: number, type: OscillatorType, vol: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.music);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private tick() {
    const ctx = this.ctx;
    if (!ctx) return;
    const ahead = ctx.currentTime + 0.25;
    const m = this.mood();
    this.filter.frequency.setTargetAtTime(m.bright, ctx.currentTime, 0.5);
    const { station } = RadioEngine.signal(this.freq);
    while (this.nextTime < ahead) {
      const t = this.nextTime;
      const s = this.step++;
      const root = 220;
      const r = Math.random();
      if (station?.kind === 'canopee') {
        if (r < 0.7) this.note(root * Math.pow(2, m.scale[Math.floor(Math.random() * m.scale.length)] / 12), t, 0.6, 'triangle', 0.09);
        if (s % 8 === 0) this.note(root / 2, t, 1.4, 'sine', 0.08);
      } else if (station?.kind === 'lanterne') {
        if (s % 2 === 0 || r < 0.3) this.note(root * 2 * Math.pow(2, m.scale[(s * 3 + (s >> 3)) % m.scale.length] / 12), t, 0.9, 'sine', 0.07);
      } else if (station?.kind === 'ressac') {
        if (r < 0.18) this.note(root * Math.pow(2, m.scale[Math.floor(Math.random() * 5)] / 12), t, 2.2, 'sine', 0.05);
      } else if (station?.kind === 'brume') {
        if (r < 0.1) this.note(root * 1.5 * Math.pow(2, m.scale[Math.floor(Math.random() * m.scale.length)] / 12), t, 3, 'sine', 0.035);
      }
      if (m.rain > 0 && Math.random() < m.rain * 0.4 && station) this.note(2000 + Math.random() * 3000, t, 0.03, 'sine', 0.015);
      this.nextTime += m.tempo * (station?.kind === 'brume' ? 1.6 : 1);
    }
    // morse
    const tl = MORSE_TIMELINE;
    const unit = 0.13;
    while (this.morseNext < ahead) {
      const [len, on] = tl[this.morseIdx % tl.length];
      const t = this.morseNext;
      if (on) {
        this.morseGain.gain.setValueAtTime(0, t);
        this.morseGain.gain.linearRampToValueAtTime(1, t + 0.008);
        this.morseGain.gain.setValueAtTime(1, t + len * unit - 0.01);
        this.morseGain.gain.linearRampToValueAtTime(0, t + len * unit);
      }
      const sym: '·' | '–' | ' ' = on ? (len === 1 ? '·' : '–') : ' ';
      const delayMs = Math.max(0, (t - ctx.currentTime) * 1000);
      if (on || len >= 3) window.setTimeout(() => RadioEngine.signal(this.freq).secret > 0 && this.onMorse?.(sym), delayMs);
      this.morseNext += len * unit;
      this.morseIdx++;
    }
  }
}

const MORSE_TIMELINE = morseTimeline(MORSE_WORD);
