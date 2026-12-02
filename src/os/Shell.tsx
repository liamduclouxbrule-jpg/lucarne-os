import { lazy, Suspense, useEffect, useState } from 'react';
import { Wallpaper } from './Wallpaper';
import { Desktop } from './Desktop';
import { Phone } from './phone/Phone';
import { useIsPhone } from './hooks';
import { useOS, useUI } from './store';
import { isDarkTheme } from './time';
import { isAvailable, openApp } from './apps';
import { sfx } from './sound';
import { setMusicVolume, startMusic, stopMusic } from './music';

const BOOT_MS = 2300;
const Finale = lazy(() => import('./Finale'));
const Welcome = lazy(() => import('./Welcome'));

function useTheme() {
  const pref = useOS((s) => s.settings.theme);
  const finale = useUI((s) => s.finaleActive);
  useEffect(() => {
    const apply = () => {
      const dark = finale || (pref === 'auto' ? isDarkTheme() : pref === 'dark');
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0f1522' : '#f5f0e6');
    };
    apply();
    const id = window.setInterval(apply, 30_000);
    return () => window.clearInterval(id);
  }, [pref, finale]);
}

/** Écran de démarrage : inline dans index.html (visible avant le JS), retiré ici. */
function useBoot(): boolean {
  const [done, setDone] = useState(() => document.documentElement.dataset.boot !== 'play');
  useEffect(() => {
    if (done) {
      document.getElementById('boot')?.remove();
      return;
    }
    const boot = document.getElementById('boot');
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      boot?.classList.add('out');
      useOS.getState().setBootSeen();
      window.setTimeout(() => boot?.remove(), 500);
      setDone(true);
      cleanup();
    };
    const t = window.setTimeout(finish, Math.max(200, BOOT_MS - performance.now()));
    const skip = (e: Event) => {
      if (e instanceof KeyboardEvent && ['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
      finish();
    };
    window.addEventListener('pointerdown', skip);
    window.addEventListener('keydown', skip);
    function cleanup() {
      window.clearTimeout(t);
      window.removeEventListener('pointerdown', skip);
      window.removeEventListener('keydown', skip);
    }
    return cleanup;
  }, [done]);
  return done;
}

function usePipGreeting(ready: boolean) {
  const welcomed = useOS((s) => s.progress.welcomed);
  useEffect(() => {
    if (!ready || !welcomed) return;
    // Lien partagé d'une tier list : on l'ouvre directement
    const tl = /[#&]tl=([A-Za-z0-9-]*)/.exec(location.hash);
    if (tl && isAvailable('bestiary')) {
      openApp('bestiary', { tab: 'tier', tl: tl[1] });
      history.replaceState(null, '', location.pathname + location.search);
      return;
    }
    const returning = useOS.getState().secrets.length > 0 || useOS.getState().progress.notesRead.length > 0;
    const t = window.setTimeout(() => {
      sfx('notify');
      useUI.getState().notify({
        icon: 'pip',
        title: 'Mochi',
        body: returning ? 'Re-bonjour ! Iris n’est toujours pas rentrée… On continue de fouiller ?' : 'Iris n’est pas là… Tu veux jeter un œil ?',
        actions: isAvailable('pip')
          ? [
              { label: 'Jeter un œil', primary: true, run: () => openApp('pip') },
              { label: 'Plus tard', run: () => {} },
            ]
          : undefined,
        timeout: 14000,
      });
    }, 2000);
    return () => window.clearTimeout(t);
  }, [ready, welcomed]);
}

/** Musique de fond : démarre au premier geste (règle des navigateurs), suit le réglage. */
function useMusic() {
  const on = useOS((s) => s.settings.music && s.settings.sound);
  const vol = useOS((s) => s.settings.musicVolume);
  const welcomed = useOS((s) => s.progress.welcomed);
  useEffect(() => setMusicVolume(vol), [vol]);
  useEffect(() => {
    if (!on || !welcomed) {
      stopMusic();
      return;
    }
    if (startMusic()) return;
    const go = () => {
      if (startMusic()) window.removeEventListener('pointerdown', go);
    };
    window.addEventListener('pointerdown', go);
    window.addEventListener('keydown', go);
    return () => {
      window.removeEventListener('pointerdown', go);
      window.removeEventListener('keydown', go);
    };
  }, [on, welcomed]);
}

export function Shell() {
  useTheme();
  const booted = useBoot();
  const phone = useIsPhone();
  usePipGreeting(booted);
  useMusic();
  const finale = useUI((s) => s.finaleActive);
  const welcomed = useOS((s) => s.progress.welcomed);
  return (
    <div className={`shell${booted ? ' is-ready' : ''}${finale ? ' is-finale' : ''}`}>
      <Wallpaper layout={phone ? 'phone' : 'desktop'} />
      {phone ? <Phone /> : <Desktop />}
      {booted && !welcomed && !finale && (
        <Suspense fallback={null}>
          <Welcome />
        </Suspense>
      )}
      {finale && (
        <Suspense fallback={null}>
          <Finale />
        </Suspense>
      )}
    </div>
  );
}
