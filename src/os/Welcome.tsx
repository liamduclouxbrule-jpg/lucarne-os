import { useState } from 'react';
import { useOS } from './store';
import { PipAvatar } from './icons';
import { sfx, unlockAudio } from './sound';
import { startMusic } from './music';
import './welcome.css';

const STEPS = [
  { title: 'Coucou !', text: 'Moi, c’est Mochi, le petit slime qui garde cet ordinateur. Bienvenue sur Lucarne OS !' },
  { title: 'Où suis-je ?', text: 'Ici, c’est l’ordinateur d’Iris, une naturaliste qui étudie les créatures de l’archipel de Velune. Elle est partie il y a trois jours… et n’est pas revenue.' },
  { title: 'Tout fonctionne', text: 'Ouvre les applis comme sur un vrai ordinateur : lis ses mails et ses carnets, explore la carte, joue aux échecs contre moi, écoute la radio.' },
  { title: 'Des créatures à découvrir', text: 'Le bestiaire est presque vide : touche les créatures qui passent sur l’île pour les découvrir. Certaines ne sortent que la nuit, à ta vraie heure !' },
  { title: 'Et des secrets…', text: 'Douze secrets sont cachés partout. Si tu bloques, ouvre ma fenêtre et demande-moi un indice. Je ne donne jamais la réponse, mais j’aide !' },
];

export default function Welcome() {
  const [i, setI] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const last = i === STEPS.length - 1;

  const finish = () => {
    unlockAudio();
    sfx('secret');
    setLeaving(true);
    window.setTimeout(() => {
      useOS.getState().patchProgress({ welcomed: true });
      if (useOS.getState().settings.music && useOS.getState().settings.sound) startMusic();
    }, 450);
  };

  return (
    <div className={`welcome${leaving ? ' is-leaving' : ''}`} role="dialog" aria-label="Bienvenue">
      <div className="wl-card">
        <div className="wl-mochi" key={i}>
          <PipAvatar size={150} />
        </div>
        <div className="wl-bubble" key={`b${i}`}>
          <div className="wl-title title-font">{STEPS[i].title}</div>
          <p>{STEPS[i].text}</p>
        </div>
        <div className="wl-dots" aria-hidden="true">
          {STEPS.map((_, k) => (
            <span key={k} className={k === i ? 'is-on' : ''} />
          ))}
        </div>
        <div className="wl-actions">
          {!last && (
            <button className="btn btn-ghost" onClick={finish}>
              Passer
            </button>
          )}
          {i > 0 && (
            <button className="btn" onClick={() => (sfx('click'), setI(i - 1))}>
              Retour
            </button>
          )}
          <button
            className="btn btn-primary wl-next"
            autoFocus
            onClick={() => {
              unlockAudio();
              if (last) finish();
              else {
                sfx('click');
                setI(i + 1);
              }
            }}
          >
            {last ? 'C’est parti !' : 'Suivant'}
          </button>
        </div>
      </div>
    </div>
  );
}
