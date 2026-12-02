import { useEffect, useRef, useState } from 'react';
import { ALONG_SHORE, IslandScene } from '../wallpaper/scene';
import { useOS, useUI } from './store';
import { usePrefersReducedMotion } from './hooks';
import { openApp } from './apps';
import { discover } from './secrets';
import { discoverCreatures } from './discovery';
import { isDarkTheme } from './time';
import { placeById, SIDE_NAMES, type PlaceId, type Side } from '../world/places';
import { sfx } from './sound';

let currentScene: IslandScene | null = null;
/** Accès au paysage (appareil photo, finale). */
export const getScene = () => currentScene;

export function Wallpaper({ layout }: { layout: 'desktop' | 'phone' }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<IslandScene | null>(null);
  const prefersReduced = usePrefersReducedMotion();
  const motionSetting = useOS((s) => s.settings.motion);
  const aurora = useOS((s) => s.progress.aurora);
  const side = useOS((s) => s.progress.side ?? 'sud') as Side;
  const placeId = useOS((s) => s.progress.place ?? null) as PlaceId | null;
  const discovered = useOS((s) => s.progress.discovered);
  const finale = useUI((s) => s.finale);
  const finaleActive = useUI((s) => s.finaleActive);
  const finaleDone = useOS((s) => s.progress.finale);
  const reduced = prefersReduced || motionSetting === 'reduce';
  const [hover, setHover] = useState<{ id: PlaceId; x: number; y: number } | null>(null);
  const place = placeById(placeId);

  useEffect(() => {
    const canvas = ref.current!;
    const st = useOS.getState().progress;
    const scene = new IslandScene(
      canvas,
      { layout, reducedMotion: reduced, aurora, veilleur: 0, forceNight: false, side: (st.side ?? 'sud') as Side, place: (st.place ?? null) as PlaceId | null, discovered: st.discovered },
      {
        onCreatureClick: (id) => {
          const fresh = discoverCreatures([id], 'île');
          if (!fresh.length) openApp('bestiary', { creature: id });
        },
        onRareSeen: () => discover('lumelle'),
        onArrive: (id) => {
          sfx('open');
          useOS.getState().patchProgress((p) => ({ place: id, places: p.places?.includes(id) ? p.places : [...(p.places ?? []), id] }));
        },
      },
    );
    sceneRef.current = scene;
    currentScene = scene;
    if (import.meta.env.DEV) (window as unknown as { __scene: unknown }).__scene = scene;
    scene.start();
    const onResize = () => scene.resize();
    const onVis = () => (document.hidden ? scene.stop() : scene.start());
    const onMove = (e: PointerEvent) => scene.pointer((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pointermove', onMove);
      scene.dispose();
      if (currentScene === scene) currentScene = null;
    };
    // la scène est recréée seulement quand la disposition change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout]);

  useEffect(() => {
    // Après la finale, le Veilleur reste visible la nuit, à demi levé derrière l'île.
    sceneRef.current?.setOptions({ reducedMotion: reduced, aurora, veilleur: finaleActive ? finale : finaleDone && isDarkTheme() ? 0.45 : 0, forceNight: finaleActive });
  }, [reduced, aurora, finale, finaleActive, finaleDone]);

  useEffect(() => {
    sceneRef.current?.setOptions({ side, place: placeId });
    setHover(null);
  }, [side, placeId]);

  useEffect(() => {
    sceneRef.current?.setOptions({ discovered });
  }, [discovered]);

  const along = !!placeId && ALONG_SHORE.includes(placeId);
  // flèches du clavier : longer la berge (seulement quand aucune fenêtre n'a le focus)
  useEffect(() => {
    if (!along) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const t = e.target as HTMLElement | null;
      if (t && t !== document.body && !t.closest('.wp-place')) return;
      e.preventDefault();
      sceneRef.current?.nudge(e.key === 'ArrowLeft' ? -1 : 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [along]);

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const hit = sceneRef.current?.click(e.clientX - r.left, e.clientY - r.top);
    if (hit) setHover(null);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'touch') return;
    const r = e.currentTarget.getBoundingClientRect();
    const h = sceneRef.current?.hover(e.clientX - r.left, e.clientY - r.top) ?? null;
    setHover((old) => (old?.id === h?.id ? old : h));
  };

  const leave = () => {
    sfx('close');
    useOS.getState().patchProgress({ place: null });
  };

  return (
    <>
      <canvas
        ref={ref}
        className={`wallpaper${hover ? ' is-pointing' : ''}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerLeave={() => setHover(null)}
        aria-label={place ? `Paysage : ${place.name}` : `Paysage animé de l'île de Velune, ${SIDE_NAMES[side].toLowerCase()}`}
        role="img"
      />
      {hover && !place && (
        <div className={`wp-pin-label is-${layout}`} style={{ left: hover.x, top: hover.y }} aria-hidden="true">
          <strong>{placeById(hover.id)?.name}</strong>
          <span>Clique pour accoster</span>
        </div>
      )}
      {place && (
        <div className={`wp-place is-${layout}`} role="group" aria-label={place.name}>
          <div className="wp-place-name">
            <span className="wp-place-kicker">{SIDE_NAMES[place.side]}</span>
            <strong>{place.name}</strong>
          </div>
          {along && (
            <span className="wp-along" role="group" aria-label="Longer la berge">
              <button className="btn btn-sm btn-icon" onClick={() => sceneRef.current?.nudge(-1)} aria-label="Longer la berge vers la gauche" title="Longer la berge (←)">
                ◀
              </button>
              <button className="btn btn-sm btn-icon" onClick={() => sceneRef.current?.nudge(1)} aria-label="Longer la berge vers la droite" title="Longer la berge (→)">
                ▶
              </button>
            </span>
          )}
          <button className="btn btn-sm" onClick={leave}>
            Reprendre la mer
          </button>
        </div>
      )}
    </>
  );
}
