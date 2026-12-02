import { useEffect, useRef, useState } from 'react';
import type { AppProps } from '../../os/apps';
import { useOS } from '../../os/store';
import { discover } from '../../os/secrets';
import { Glyph } from '../../os/icons';
import { useNow } from '../../os/hooks';
import { dayPhase, weatherAt } from '../../os/time';
import { FREQ_MAX, FREQ_MIN, RadioEngine, STATIONS } from './radioEngine';
import { duckMusic } from '../../os/music';
import './radio.css';

let engine: RadioEngine | null = null;
let lastFreq = STATIONS[0].freq;

export default function RadioApp(_p: AppProps) {
  const [on, setOn] = useState(() => !!engine?.running);
  const [freq, setFreq] = useState(lastFreq);
  const [vol, setVol] = useState(engine?.volume ?? 0.7);
  const [tape, setTape] = useState<string>('');
  const sound = useOS((s) => s.settings.sound);
  const canvas = useRef<HTMLCanvasElement>(null);
  const dial = useRef<HTMLDivElement>(null);
  const heard = useRef(0);
  const d = useNow(30_000);
  const sig = RadioEngine.signal(freq);
  const phase = { night: 'nuit', day: 'jour', dawn: 'aube', dusk: 'crépuscule' }[dayPhase(d)];

  useEffect(() => {
    lastFreq = freq;
    engine?.tune(freq);
  }, [freq]);

  useEffect(() => {
    if (!sound && engine?.running) {
      engine.stop();
      queueMicrotask(() => setOn(false));
    }
  }, [sound]);

  useEffect(() => {
    if (!engine) return;
    engine.onMorse = (sym) => setTape((t) => (sym === null ? '' : (t + sym).slice(-34)));
    return () => {
      if (engine) engine.onMorse = undefined;
    };
  }, [on]);

  // Arrêt à la fermeture de la fenêtre
  useEffect(
    () => () => {
      engine?.stop();
      engine = null;
      duckMusic(false);
    },
    [],
  );

  // Écoute prolongée de la fréquence cachée → secret
  useEffect(() => {
    if (!on || sig.secret < 0.6) {
      heard.current = 0;
      return;
    }
    const id = window.setInterval(() => {
      heard.current += 0.5;
      if (heard.current >= 3) discover('radio');
    }, 500);
    return () => window.clearInterval(id);
  }, [on, sig.secret]);

  // Visualiseur
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      const c = canvas.current;
      if (c) {
        const ctx = c.getContext('2d')!;
        const w = (c.width = c.clientWidth * Math.min(2, devicePixelRatio));
        const h = (c.height = c.clientHeight * Math.min(2, devicePixelRatio));
        ctx.clearRect(0, 0, w, h);
        const bars = 48;
        const data = new Uint8Array(128);
        if (engine?.running) engine.analyser.getByteFrequencyData(data);
        for (let i = 0; i < bars; i++) {
          const v = engine?.running ? data[Math.floor((i / bars) * 90)] / 255 : 0.04 + 0.03 * Math.sin(i + performance.now() / 600);
          const bh = Math.max(2, v * h * 0.9);
          const x = (i / bars) * w;
          const g = ctx.createLinearGradient(0, h, 0, h - bh);
          g.addColorStop(0, '#ffb347');
          g.addColorStop(1, sig.secret > 0.3 ? '#7ef0e0' : '#ff7a55');
          ctx.fillStyle = g;
          ctx.fillRect(x + 1, h - bh, w / bars - 2, bh);
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [sig.secret]);

  const power = () => {
    if (on) {
      engine?.stop();
      engine = null;
      duckMusic(false);
      setOn(false);
      setTape('');
      return;
    }
    if (!sound) useOS.getState().setSettings({ sound: true });
    engine = new RadioEngine();
    engine.volume = vol;
    if (engine.start()) {
      duckMusic(true);
      engine.tune(freq);
      setOn(true);
    }
  };

  const fromPointer = (clientX: number) => {
    const r = dial.current!.getBoundingClientRect();
    const u = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
    setFreq(Math.round((FREQ_MIN + u * (FREQ_MAX - FREQ_MIN)) * 10) / 10);
  };
  const nudge = (dv: number) => setFreq((f) => Math.round(Math.min(FREQ_MAX, Math.max(FREQ_MIN, f + dv)) * 10) / 10);
  const pct = ((freq - FREQ_MIN) / (FREQ_MAX - FREQ_MIN)) * 100;
  const w = weatherAt(d);

  return (
    <div className={`radio${on ? ' is-on' : ''}`}>
      <div className="rd-face">
        <div className="rd-top">
          <div>
            <div className="rd-brand title-font">Radio Velune</div>
            <div className="rd-mood small">
              Ambiance : {phase}, {w.label.toLowerCase()}
            </div>
          </div>
          <button className={`rd-power${on ? ' is-on' : ''}`} onClick={power} aria-pressed={on} aria-label={on ? 'Éteindre la radio' : 'Allumer la radio'}>
            <span className="rd-led" /> {on ? 'Marche' : 'Arrêt'}
          </button>
        </div>
        <div className="rd-display">
          <div className="rd-freq" aria-live="polite">
            {freq.toFixed(1).replace('.', ',')} <span>MHz</span>
          </div>
          <div className="rd-station">
            {!on ? 'Appuie sur « Marche »' : sig.secret > 0.35 ? 'Signal non identifié' : sig.station ? sig.station.name : '… grésillements …'}
            <span className="rd-station-desc">{on && sig.secret <= 0.35 && sig.station ? sig.station.desc : on && sig.secret > 0.35 ? 'Impulsions courtes et longues, répétées' : ''}</span>
          </div>
          <canvas ref={canvas} className="rd-viz" aria-hidden="true" />
          {on && sig.secret > 0.35 && (
            <div className="rd-tape" aria-label="Signal décodé en points et traits">
              {tape || '…'}
            </div>
          )}
          <div className="rd-meter" title="Force du signal">
            <span style={{ width: `${Math.round(Math.max(sig.strength, sig.secret) * 100)}%` }} />
          </div>
        </div>
        <div
          className="rd-dial"
          ref={dial}
          onPointerDown={(e) => {
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            fromPointer(e.clientX);
          }}
          onPointerMove={(e) => e.buttons && fromPointer(e.clientX)}
        >
          {Array.from({ length: 21 }, (_, i) => 88 + i).map((f) => (
            <span key={f} className={`rd-tick${f % 2 === 0 ? ' is-major' : ''}`} style={{ left: `${((f - FREQ_MIN) / (FREQ_MAX - FREQ_MIN)) * 100}%` }}>
              {f % 4 === 0 && f < 108 && <span className="rd-tick-l">{f}</span>}
            </span>
          ))}
          <span className="rd-needle" style={{ left: `${pct}%` }} />
        </div>
        <input
          className="sr-only-range"
          type="range"
          min={FREQ_MIN}
          max={FREQ_MAX}
          step={0.1}
          value={freq}
          onChange={(e) => setFreq(+e.target.value)}
          aria-label="Fréquence (MHz)"
        />
        <div className="rd-controls">
          <button className="btn btn-sm btn-icon" onClick={() => nudge(-0.1)} aria-label="Fréquence −0,1">
            <Glyph name="back" size={14} />
          </button>
          <div className="rd-presets">
            {STATIONS.map((s) => (
              <button key={s.freq} className={`chip${Math.abs(freq - s.freq) < 0.05 ? ' is-on' : ''}`} onClick={() => setFreq(s.freq)}>
                {s.freq.toFixed(1).replace('.', ',')} · {s.name}
              </button>
            ))}
          </div>
          <button className="btn btn-sm btn-icon" onClick={() => nudge(0.1)} aria-label="Fréquence +0,1">
            <Glyph name="chevron" size={14} />
          </button>
        </div>
        <label className="rd-volume">
          <Glyph name="sound" size={16} />
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={vol}
            onChange={(e) => {
              setVol(+e.target.value);
              engine?.setVolume(+e.target.value);
            }}
            aria-label="Volume de la radio"
          />
        </label>
      </div>
    </div>
  );
}
