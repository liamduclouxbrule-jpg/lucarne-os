import { useEffect, useRef } from 'react';
import { IslandScene } from '../wallpaper/scene';
import { useOS, useUI } from './store';
import { usePrefersReducedMotion } from './hooks';
import { openApp } from './apps';
import { discover } from './secrets';

let currentScene: IslandScene | null = null;
/** Accès au paysage (appareil photo, finale). */
export const getScene = () => currentScene;

export function Wallpaper({ layout }: { layout: 'desktop' | 'phone' }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<IslandScene | null>(null);
  const prefersReduced = usePrefersReducedMotion();
  const motionSetting = useOS((s) => s.settings.motion);
  const aurora = useOS((s) => s.progress.aurora);
  const finale = useUI((s) => s.finale);
  const finaleActive = useUI((s) => s.finaleActive);
  const reduced = prefersReduced || motionSetting === 'reduce';

  useEffect(() => {
    const canvas = ref.current!;
    const scene = new IslandScene(
      canvas,
      { layout, reducedMotion: reduced, aurora, veilleur: 0, forceNight: false },
      {
        onCreatureClick: (id) => {
          if (id !== 'lumelle' || useOS.getState().secrets.includes('lumelle')) openApp('bestiary', { creature: id });
        },
        onRareSeen: () => discover('lumelle'),
      },
    );
    sceneRef.current = scene;
    currentScene = scene;
    if (import.meta.env.DEV) (window as unknown as { __scene: unknown }).__scene = scene;
    scene.start();
    const onResize = () => scene.resize();
    const onVis = () => (document.hidden ? scene.stop() : scene.start());
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVis);
      scene.dispose();
      if (currentScene === scene) currentScene = null;
    };
    // la scène est recréée seulement quand la disposition change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout]);

  useEffect(() => {
    sceneRef.current?.setOptions({ reducedMotion: reduced, aurora, veilleur: finale, forceNight: finaleActive });
  }, [reduced, aurora, finale, finaleActive]);

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    sceneRef.current?.click(e.clientX - r.left, e.clientY - r.top);
  };

  return <canvas ref={ref} className="wallpaper" onPointerDown={onPointerDown} aria-label="Paysage animé de l'île de Velune" role="img" />;
}
