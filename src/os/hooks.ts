import { useEffect, useState, useSyncExternalStore } from 'react';
import { now } from './time';

/** Date courante, rafraîchie toutes les `ms` millisecondes. */
export function useNow(ms = 15_000): Date {
  const [d, setD] = useState(now);
  useEffect(() => {
    const id = window.setInterval(() => setD(now()), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return d;
}

const phoneQuery = '(max-width: 767px)';
const subscribePhone = (cb: () => void) => {
  const mq = window.matchMedia(phoneQuery);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
};
export const useIsPhone = () => useSyncExternalStore(subscribePhone, () => window.matchMedia(phoneQuery).matches, () => false);

const motionQuery = '(prefers-reduced-motion: reduce)';
const subscribeMotion = (cb: () => void) => {
  const mq = window.matchMedia(motionQuery);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
};
export const usePrefersReducedMotion = () => useSyncExternalStore(subscribeMotion, () => window.matchMedia(motionQuery).matches, () => false);

/** Largeur d'un conteneur (mise en page adaptative des applis). */
export function useElementWidth<T extends HTMLElement>(): [(el: T | null) => void, number] {
  const [el, setEl] = useState<T | null>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    if (!el) return;
    const ro = new ResizeObserver((e) => setW(e[0].contentRect.width));
    ro.observe(el);
    setW(el.getBoundingClientRect().width);
    return () => ro.disconnect();
  }, [el]);
  return [setEl, w];
}
