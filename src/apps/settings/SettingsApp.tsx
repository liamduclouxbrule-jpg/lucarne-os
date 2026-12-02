import { useState } from 'react';
import type { AppProps } from '../../os/apps';
import { STORAGE_KEY, useOS, useUI } from '../../os/store';
import { TOTAL_SECRETS } from '../../os/secrets';
import { LucarneMark } from '../../os/Taskbar';
import './settings.css';

function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {options.map(([v, l]) => (
        <button key={v} role="tab" aria-selected={value === v} className="tab" onClick={() => onChange(v)}>
          {l}
        </button>
      ))}
    </div>
  );
}

export default function SettingsApp(_p: AppProps) {
  const settings = useOS((s) => s.settings);
  const set = useOS((s) => s.setSettings);
  const secrets = useOS((s) => s.secrets.length);
  const [confirm, setConfirm] = useState(false);

  const reset = () => {
    useOS.getState().reset();
    useUI.getState().set({ notices: [], finale: 0, finaleActive: false });
    try {
      localStorage.removeItem(STORAGE_KEY);
      for (const k of Object.keys(localStorage)) if (k.startsWith('lucarne:')) localStorage.removeItem(k);
    } catch {
      /* stockage indisponible */
    }
    location.reload();
  };

  return (
    <div className="settings scroll">
      <div className="set-about">
        <span className="set-logo">
          <LucarneMark size={44} />
        </span>
        <div>
          <div className="title-font set-name">Lucarne OS</div>
          <div className="muted small">Version 4.2 « Brume » · ordinateur d'Iris Morel</div>
        </div>
      </div>
      <section className="set-group">
        <h3>Apparence</h3>
        <div className="set-row">
          <div>
            <div className="set-label">Thème</div>
            <div className="muted small">« Auto » suit le soleil de Velune, donc ton heure.</div>
          </div>
          <Seg label="Thème" value={settings.theme} onChange={(theme) => set({ theme })} options={[['auto', 'Auto'], ['light', 'Jour'], ['dark', 'Nuit']]} />
        </div>
        <div className="set-row">
          <div>
            <div className="set-label">Animations</div>
            <div className="muted small">Réduit le mouvement du paysage et des fenêtres.</div>
          </div>
          <Seg label="Animations" value={settings.motion} onChange={(motion) => set({ motion })} options={[['auto', 'Normales'], ['reduce', 'Réduites']]} />
        </div>
      </section>
      <section className="set-group">
        <h3>Son</h3>
        <div className="set-row">
          <div>
            <div className="set-label">Sons d'interface</div>
            <div className="muted small">Tous synthétisés en direct, aucun fichier audio.</div>
          </div>
          <Seg label="Sons" value={settings.sound ? 'on' : 'off'} onChange={(v) => set({ sound: v === 'on' })} options={[['on', 'Activés'], ['off', 'Coupés']]} />
        </div>
        <div className="set-row">
          <div>
            <div className="set-label">Musique de fond</div>
            <div className="muted small">Cordes pincées et bruits de l’île, composées en direct. Elle change entre le jour et la nuit.</div>
          </div>
          <Seg label="Musique" value={settings.music ? 'on' : 'off'} onChange={(v) => set({ music: v === 'on' })} options={[['on', 'Jouée'], ['off', 'Coupée']]} />
        </div>
        <div className="set-row">
          <div className="set-label">Volume de la musique</div>
          <input type="range" min={0} max={1} step={0.05} value={settings.musicVolume} onChange={(e) => set({ musicVolume: +e.target.value })} aria-label="Volume de la musique" style={{ accentColor: 'var(--accent)', minWidth: 200 }} />
        </div>
      </section>
      <section className="set-group">
        <h3>Fichiers</h3>
        <div className="set-row">
          <div>
            <div className="set-label">Fichiers cachés</div>
            <div className="muted small">Afficher les fichiers dont le nom commence par un point.</div>
          </div>
          <Seg label="Fichiers cachés" value={settings.showHidden ? 'on' : 'off'} onChange={(v) => set({ showHidden: v === 'on' })} options={[['off', 'Masqués'], ['on', 'Visibles']]} />
        </div>
      </section>
      <section className="set-group">
        <h3>Ordinateur d'Iris</h3>
        <p className="muted small">
          Ta progression est enregistrée dans ce navigateur uniquement ({secrets}/{TOTAL_SECRETS} secrets). Aucun cookie, aucun traceur.
        </p>
        {confirm ? (
          <div className="set-confirm">
            <span>Tout effacer : fenêtres, secrets, croquis, progression ?</span>
            <button className="btn btn-primary" onClick={reset}>
              Oui, réinitialiser
            </button>
            <button className="btn btn-ghost" onClick={() => setConfirm(false)}>
              Annuler
            </button>
          </div>
        ) : (
          <button className="btn" onClick={() => setConfirm(true)}>
            Réinitialiser l'ordinateur d'Iris
          </button>
        )}
      </section>
    </div>
  );
}
