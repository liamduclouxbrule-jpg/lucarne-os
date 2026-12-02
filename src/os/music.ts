import { audioContext } from './sound';
import { dayPhase, now, weatherAt } from './time';

/**
 * Musique de fond générative (aucun fichier audio) : cordes pincées synthétisées (Karplus-Strong),
 * nappes douces, réverbération, et un fond de nature (ressac, oiseaux le jour, grillons la nuit).
 * Mélancolique et contemplative ; l'harmonie change entre le jour et la nuit.
 */

const MIDI = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

// Progressions (notes MIDI des accords) — jour : ré dorien lumineux ; nuit : la mineur, plus lent.
const DAY = { tempo: 76, chords: [[50, 57, 62, 65, 69], [48, 55, 60, 64, 67], [46, 53, 58, 62, 65], [45, 52, 57, 60, 64]] };
const NIGHT = { tempo: 60, chords: [[45, 52, 57, 60, 64], [41, 48, 53, 57, 60], [43, 50, 55, 59, 62], [40, 47, 52, 55, 59]] };

let ctx: AudioContext | null = null;
let out: GainNode | null = null;
let duckGain: GainNode | null = null;
let dry: GainNode | null = null;
let wet: GainNode | null = null;
let timer = 0;
let nextTime = 0;
let step = 0;
let volume = 0.5;
let running = false;
let natureNodes: AudioNode[] = [];
const plucks = new Map<number, AudioBuffer>();

function impulse(c: AudioContext, seconds = 3.2): AudioBuffer {
  const len = Math.floor(c.sampleRate * seconds);
  const buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
  }
  return buf;
}

/** Corde pincée par l'algorithme de Karplus-Strong, mise en cache par note. */
function pluckBuffer(c: AudioContext, midi: number): AudioBuffer {
  const cached = plucks.get(midi);
  if (cached) return cached;
  const sr = c.sampleRate;
  const len = Math.floor(sr * 3);
  const buf = c.createBuffer(1, len, sr);
  const d = buf.getChannelData(0);
  const period = Math.max(2, Math.round(sr / MIDI(midi)));
  const decay = 0.996 - Math.max(0, midi - 60) * 0.0004;
  let prevNoise = 0;
  for (let i = 0; i < period; i++) {
    const n = Math.random() * 2 - 1;
    d[i] = (n + prevNoise) * 0.5; // bruit adouci : attaque moins métallique
    prevNoise = n;
  }
  for (let i = period; i < len; i++) d[i] = decay * 0.5 * (d[i - period] + d[i - period - 1 >= 0 ? i - period - 1 : 0]);
  plucks.set(midi, buf);
  return buf;
}

function pluck(c: AudioContext, midi: number, t: number, vel: number, pan = 0) {
  const src = c.createBufferSource();
  src.buffer = pluckBuffer(c, midi);
  const g = c.createGain();
  g.gain.value = vel;
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 2600;
  const p = c.createStereoPanner();
  p.pan.value = pan;
  src.connect(lp).connect(g).connect(p);
  p.connect(dry!);
  p.connect(wet!);
  src.start(t);
  src.stop(t + 3);
}

function pad(c: AudioContext, notes: number[], t: number, dur: number) {
  for (const n of notes.slice(0, 3)) {
    for (const detune of [-6, 6]) {
      const o = c.createOscillator();
      o.type = 'triangle';
      o.frequency.value = MIDI(n - 12);
      o.detune.value = detune;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.018, t + dur * 0.4);
      g.gain.linearRampToValueAtTime(0.0001, t + dur);
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 900;
      o.connect(lp).connect(g).connect(wet!);
      o.start(t);
      o.stop(t + dur + 0.1);
    }
  }
}

function chirp(c: AudioContext, t: number) {
  const o = c.createOscillator();
  const g = c.createGain();
  const f = 2600 + Math.random() * 1800;
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(f * (Math.random() < 0.5 ? 1.4 : 0.7), t + 0.09);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.012, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
  o.connect(g).connect(wet!);
  o.start(t);
  o.stop(t + 0.15);
}

function cricket(c: AudioContext, t: number) {
  for (let k = 0; k < 3; k++) {
    const o = c.createOscillator();
    const g = c.createGain();
    o.frequency.value = 4300 + Math.random() * 300;
    const s = t + k * 0.07;
    g.gain.setValueAtTime(0.0001, s);
    g.gain.exponentialRampToValueAtTime(0.006, s + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, s + 0.05);
    o.connect(g).connect(dry!);
    o.start(s);
    o.stop(s + 0.06);
  }
}

/** Ressac continu (bruit filtré, modulé lentement) et pluie selon la météo. */
function startNature(c: AudioContext) {
  const len = c.sampleRate * 4;
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  let b = 0;
  for (let i = 0; i < len; i++) {
    b = 0.98 * b + 0.02 * (Math.random() * 2 - 1); // bruit brun
    d[i] = b * 6;
  }
  const src = c.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 700;
  const g = c.createGain();
  g.gain.value = 0.05;
  const lfo = c.createOscillator();
  lfo.frequency.value = 0.09;
  const lfoGain = c.createGain();
  lfoGain.gain.value = 0.035;
  lfo.connect(lfoGain).connect(g.gain);
  src.connect(lp).connect(g).connect(dry!);
  src.start();
  lfo.start();
  natureNodes = [src, lfo];
  const w = weatherAt(now());
  if (w.rain > 0) {
    const rain = c.createBufferSource();
    rain.buffer = buf;
    rain.loop = true;
    const hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 3000;
    const rg = c.createGain();
    rg.gain.value = 0.012 * w.rain;
    rain.connect(hp).connect(rg).connect(dry!);
    rain.start();
    natureNodes.push(rain);
  }
}

function tick() {
  const c = ctx;
  if (!c || !running) return;
  const night = dayPhase(now()) === 'night';
  const song = night ? NIGHT : DAY;
  const beat = 60 / song.tempo / 2; // croches
  while (nextTime < c.currentTime + 0.4) {
    const t = nextTime;
    const bar = Math.floor(step / 8);
    const chord = song.chords[Math.floor(bar / 2) % song.chords.length];
    const pos = step % 8;
    if (pos === 0 && bar % 2 === 0) pad(c, chord, t, beat * 16);
    // arpège de guitare, avec des silences pour respirer
    const pattern = night ? [0, -1, 2, -1, 1, -1, 3, -1] : [0, 2, 1, 3, 2, -1, 4, 1];
    const idx = pattern[pos];
    if (idx >= 0 && Math.random() < (night ? 0.75 : 0.85)) pluck(c, chord[idx] + (pos === 0 ? -12 : 0), t + (Math.random() - 0.5) * 0.015, pos === 0 ? 0.32 : 0.2, (Math.random() - 0.5) * 0.6);
    // petite mélodie aiguë, rare
    if (pos === 4 && Math.random() < 0.35) pluck(c, chord[2 + Math.floor(Math.random() * 3)] + 12, t + beat * 0.5, 0.12, 0.3);
    // nature
    if (!night && Math.random() < 0.06) chirp(c, t + Math.random() * beat);
    if (night && Math.random() < 0.12) cricket(c, t + Math.random() * beat);
    nextTime += beat;
    step++;
  }
}

export function startMusic(): boolean {
  if (running) return true;
  const c = audioContext();
  if (!c) return false;
  ctx = c;
  out = c.createGain();
  out.gain.value = 0;
  out.gain.linearRampToValueAtTime(volume * 0.55, c.currentTime + 4); // fondu d'entrée
  duckGain = c.createGain();
  duckGain.gain.value = 1;
  dry = c.createGain();
  dry.gain.value = 0.7;
  wet = c.createGain();
  wet.gain.value = 0.55;
  const rev = c.createConvolver();
  rev.buffer = impulse(c);
  dry.connect(out);
  wet.connect(rev).connect(out);
  out.connect(duckGain).connect(c.destination);
  running = true;
  nextTime = c.currentTime + 0.2;
  step = 0;
  startNature(c);
  timer = window.setInterval(tick, 100);
  return true;
}

export function stopMusic() {
  if (!running || !ctx || !out) return;
  running = false;
  window.clearInterval(timer);
  const o = out;
  const nodes = natureNodes;
  o.gain.setTargetAtTime(0, ctx.currentTime, 0.4);
  window.setTimeout(() => {
    nodes.forEach((n) => {
      try {
        (n as AudioScheduledSourceNode).stop();
      } catch {
        /* déjà arrêté */
      }
    });
    o.disconnect();
  }, 2000);
  natureNodes = [];
}

export function setMusicVolume(v: number) {
  volume = v;
  if (running && ctx && out) out.gain.setTargetAtTime(v * 0.55, ctx.currentTime, 0.2);
}

/** Baisse la musique quand une autre source joue (Radio Velune). */
export function duckMusic(on: boolean) {
  if (ctx && duckGain) duckGain.gain.setTargetAtTime(on ? 0.08 : 1, ctx.currentTime, 0.3);
}

export const isMusicRunning = () => running;
