import { useEffect, useRef, useState } from 'react';
import { useOS, useUI } from './store';
import { openApp } from './apps';
import { PipAvatar } from './icons';
import { sfx } from './sound';
import { openPath } from '../content/useVfs';
import { HOME } from '../content/vfs';
import './finale.css';

const LINES = [
  'Le dossier s’ouvre. Il ne contient presque rien.',
  'Une lettre. Et une photo, prise ce soir, depuis l’îlot.',
  'Sur l’île, quelque chose se lève. Doucement.',
  'Cinq yeux s’ouvrent dans la nuit. Ils te regardent — avec curiosité, pas avec crainte.',
];

/** La finale : le Veilleur apparaît sur l'île, et Mochi avoue. */
export default function Finale() {
  const [step, setStep] = useState(0); // 0..LINES.length = lignes, LINES.length+1 = Mochi, +2 = carte finale
  const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const raf = useRef(0);

  useEffect(() => {
    // Ranger les fenêtres et assombrir
    const os = useOS.getState();
    os.windows.forEach((w) => !w.min && os.minimizeWindow(w.id));
    sfx('secret');
    const pace = reduce ? 600 : 2600;
    const timers = [1, 2, 3, 4, 5, 6].map((k) => window.setTimeout(() => setStep(k), 500 + pace * k * (k > 4 ? 1.15 : 1)));
    return () => timers.forEach(window.clearTimeout);
  }, [reduce]);

  // Le Veilleur se lève à partir de la 3e ligne
  useEffect(() => {
    if (step < 3) return;
    const t0 = performance.now();
    const dur = reduce ? 300 : 6000;
    const tick = () => {
      const p = Math.min(1, (performance.now() - t0) / dur);
      if (p > useUI.getState().finale) useUI.getState().set({ finale: p });
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [step >= 3, reduce]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (step === LINES.length + 1) {
      useOS.getState().patchProgress({ finale: true });
      sfx('notify');
    }
    if (step === LINES.length + 2) sfx('win');
  }, [step]);

  const skip = () => {
    useOS.getState().patchProgress({ finale: true });
    useUI.getState().set({ finale: 1 });
    setStep(LINES.length + 2);
  };
  const close = (then?: () => void) => {
    useUI.getState().set({ finaleActive: false, finale: 0 });
    then?.();
  };

  return (
    <div className="finale" role="dialog" aria-label="Le Veilleur">
      <div className={`fn-lines${step > LINES.length ? ' is-past' : ''}`} aria-live="polite">
        {LINES.slice(0, Math.min(step, LINES.length)).map((l, i) => (
          <p key={i} className={`fn-line${i === Math.min(step, LINES.length) - 1 && step <= LINES.length ? ' is-current' : ''}`}>
            {l}
          </p>
        ))}
      </div>
      {step >= LINES.length + 1 && (
        <div className="fn-pip">
          <PipAvatar size={64} awake />
          <div className="fn-bubble">
            <strong>Mochi</strong>
            <p>C’était moi. Depuis le début.</p>
            <p>Je suis arrivé une nuit de pluie, par le câble de la balise. L’écran d’Iris était la seule lumière allumée. Je m’y suis glissé pour me réchauffer… et je suis resté, pour la regarder vivre.</p>
            <p>Merci d’avoir regardé, toi aussi.</p>
          </div>
        </div>
      )}
      {step >= LINES.length + 2 && (
        <div className="fn-card">
          <div className="fn-kicker">Fiche n° 41 débloquée · Secret 12/12</div>
          <h2 className="title-font">Le Veilleur</h2>
          <p className="small">Ici vit ce que l’on n’a pas encore vu. Il a choisi l’écran d’Iris comme fenêtre sur le monde.</p>
          <div className="fn-actions">
            <button className="btn btn-primary" onClick={() => close(() => openPath(`${HOME}/Veilleur/lettre_de_pip.txt`))}>
              Lire la lettre de Mochi
            </button>
            <button className="btn" onClick={() => close(() => openApp('bestiary', { creature: 'veilleur' }))}>
              Voir sa fiche
            </button>
            <button className="btn" onClick={() => close(() => openApp('makingof'))}>
              Les coulisses (Making-of)
            </button>
            <button className="btn btn-ghost" onClick={() => close()}>
              Revenir au bureau
            </button>
          </div>
        </div>
      )}
      {step < LINES.length + 2 && (
        <button className="fn-skip btn btn-ghost btn-sm" onClick={skip}>
          Passer
        </button>
      )}
    </div>
  );
}
