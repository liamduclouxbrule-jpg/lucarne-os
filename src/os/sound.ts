import { useOS } from './store';

/** Sons d'interface synthétisés (Web Audio). Aucun fichier audio. Muets avant la 1re interaction. */
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let unlocked = false;

export function audioContext(): AudioContext | null {
  if (!unlocked) return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

export const masterOut = () => master;

export function unlockAudio() {
  if (unlocked) return;
  unlocked = true;
  audioContext();
}

if (typeof window !== 'undefined') {
  const u = () => {
    unlockAudio();
    window.removeEventListener('pointerdown', u, true);
    window.removeEventListener('keydown', u, true);
  };
  window.addEventListener('pointerdown', u, true);
  window.addEventListener('keydown', u, true);
}

type Sfx = 'open' | 'close' | 'click' | 'notify' | 'secret' | 'error' | 'min' | 'move' | 'capture' | 'win' | 'type';

function tone(c: AudioContext, freq: number, start: number, dur: number, type: OscillatorType, vol: number, glide?: number) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, start);
  if (glide) o.frequency.exponentialRampToValueAtTime(glide, start + dur);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(vol, start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g).connect(master!);
  o.start(start);
  o.stop(start + dur + 0.02);
}

function noise(c: AudioContext, start: number, dur: number, vol: number, freq = 1800) {
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const s = c.createBufferSource();
  s.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  const g = c.createGain();
  g.gain.value = vol;
  s.connect(f).connect(g).connect(master!);
  s.start(start);
}

export function sfx(name: Sfx) {
  if (!useOS.getState().settings.sound) return;
  const c = audioContext();
  if (!c || !master) return;
  const t = c.currentTime + 0.005;
  switch (name) {
    case 'open':
      tone(c, 520, t, 0.12, 'sine', 0.12, 780);
      break;
    case 'close':
      tone(c, 620, t, 0.1, 'sine', 0.1, 380);
      break;
    case 'min':
      tone(c, 500, t, 0.12, 'triangle', 0.08, 300);
      break;
    case 'click':
      tone(c, 1200, t, 0.03, 'square', 0.03);
      break;
    case 'type':
      noise(c, t, 0.025, 0.08, 3000);
      break;
    case 'notify':
      tone(c, 880, t, 0.18, 'sine', 0.1);
      tone(c, 1320, t + 0.09, 0.22, 'sine', 0.08);
      break;
    case 'secret':
      [659, 784, 988, 1319].forEach((f, i) => tone(c, f, t + i * 0.08, 0.35, 'triangle', 0.09));
      break;
    case 'error':
      tone(c, 220, t, 0.18, 'sawtooth', 0.05, 160);
      break;
    case 'move':
      noise(c, t, 0.06, 0.35, 900);
      tone(c, 180, t, 0.05, 'sine', 0.12);
      break;
    case 'capture':
      noise(c, t, 0.1, 0.5, 700);
      tone(c, 140, t, 0.08, 'sine', 0.16);
      break;
    case 'win':
      [523, 659, 784, 1047, 1319].forEach((f, i) => tone(c, f, t + i * 0.11, 0.5, 'sine', 0.1));
      break;
  }
}
