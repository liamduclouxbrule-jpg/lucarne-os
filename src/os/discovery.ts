import { useOS, useUI } from './store';
import { sfx } from './sound';
import { creatureById } from '../world/creatures';
import { openApp } from './apps';

/** Découverte progressive des créatures : on ne voit dans le bestiaire que celles qu'on a observées. */
export const isDiscovered = (id: string) => useOS.getState().progress.discovered.includes(id);

export function discoverCreatures(ids: string[], source: 'île' | 'carnet' | 'widget' | 'autre' = 'autre'): string[] {
  const known = new Set(useOS.getState().progress.discovered);
  const fresh = [...new Set(ids)].filter((id) => !known.has(id) && creatureById(id) && id !== 'veilleur');
  if (!fresh.length) return [];
  useOS.getState().patchProgress((p) => ({ discovered: [...p.discovered, ...fresh] }));
  const total = useOS.getState().progress.discovered.length;
  sfx('secret');
  const first = creatureById(fresh[0])!;
  useUI.getState().notify({
    icon: 'creature',
    creature: first.id,
    title: fresh.length === 1 ? `Nouvelle créature : ${first.name}` : `${fresh.length} nouvelles créatures`,
    body:
      fresh.length === 1
        ? `Rareté : ${first.rarity}. ${source === 'île' ? 'Observée sur l’île.' : source === 'carnet' ? 'Notée dans les carnets d’Iris.' : ''} Bestiaire : ${total}/40.`
        : `${fresh.map((id) => creatureById(id)!.name).join(', ')}. Bestiaire : ${total}/40.`,
    actions: [{ label: fresh.length === 1 ? 'Voir la fiche' : 'Ouvrir le bestiaire', primary: true, run: () => openApp('bestiary', fresh.length === 1 ? { creature: first.id } : undefined) }],
    timeout: 6500,
  });
  return fresh;
}
