import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import type { AppId } from './appIds';
import { useOS, useUI, type WinState } from './store';
import { sfx } from './sound';

export interface AppProps {
  win: WinState;
  /** Props passées à l'ouverture (fichier, position d'échecs, coordonnées…). */
  props: Record<string, unknown>;
  setTitle: (t: string) => void;
  close: () => void;
  phone: boolean;
}

export interface AppDef {
  id: AppId;
  name: string;
  desc: string;
  keywords: string;
  size: [number, number];
  min?: [number, number];
  singleton: boolean;
  component: LazyExoticComponent<ComponentType<AppProps>>;
  /** Visible dans le lanceur / sur le bureau ? */
  hidden?: () => boolean;
  desktop?: boolean;
}

export const APPS: Record<AppId, AppDef> = {
  pip: {
    id: 'pip',
    name: 'Mochi',
    desc: "L'assistant d'Iris",
    keywords: 'assistant chat aide discuter parler indice',
    size: [420, 600],
    min: [320, 400],
    singleton: true,
    desktop: true,
    component: lazy(() => import('../apps/pip/PipApp')),
  },
  mail: {
    id: 'mail',
    name: 'Courrier',
    desc: 'Les mails d’Iris',
    keywords: 'mail courriel messages lettres corbeille',
    size: [920, 600],
    min: [360, 360],
    singleton: true,
    desktop: true,
    component: lazy(() => import('../apps/mail/MailApp')),
  },
  notes: {
    id: 'notes',
    name: 'Notes',
    desc: 'Les carnets de terrain',
    keywords: 'notes carnet journal texte',
    size: [860, 620],
    min: [360, 360],
    singleton: true,
    desktop: true,
    component: lazy(() => import('../apps/notes/NotesApp')),
  },
  files: {
    id: 'files',
    name: 'Fichiers',
    desc: 'Explorer le disque',
    keywords: 'fichiers dossiers explorateur documents disque',
    size: [820, 540],
    min: [340, 320],
    singleton: false,
    desktop: true,
    component: lazy(() => import('../apps/files/FilesApp')),
  },
  bestiary: {
    id: 'bestiary',
    name: 'Bestiaire',
    desc: '40 créatures de Velune',
    keywords: 'bestiaire créatures animaux espèces tier list classement',
    size: [1040, 680],
    min: [360, 420],
    singleton: true,
    desktop: true,
    component: lazy(() => import('../apps/bestiary/BestiaryApp')),
  },
  map: {
    id: 'map',
    name: 'Carte',
    desc: "L'archipel de Velune",
    keywords: 'carte île map coordonnées régions',
    size: [900, 660],
    min: [340, 380],
    singleton: true,
    desktop: true,
    component: lazy(() => import('../apps/map/MapApp')),
  },
  chess: {
    id: 'chess',
    name: 'Échecs',
    desc: 'Jouer contre Mochi',
    keywords: 'échecs chess jeu partie problème moteur',
    size: [1000, 700],
    min: [360, 480],
    singleton: true,
    desktop: true,
    component: lazy(() => import('../apps/chess/ChessApp')),
  },
  radio: {
    id: 'radio',
    name: 'Radio Velune',
    desc: 'Musique générative',
    keywords: 'radio musique son fréquence morse',
    size: [560, 520],
    min: [340, 420],
    singleton: true,
    desktop: true,
    component: lazy(() => import('../apps/radio/RadioApp')),
  },
  terminal: {
    id: 'terminal',
    name: 'Terminal',
    desc: 'Ligne de commande',
    keywords: 'terminal console commande shell',
    size: [720, 460],
    min: [320, 260],
    singleton: false,
    desktop: true,
    component: lazy(() => import('../apps/terminal/TerminalApp')),
  },
  sketch: {
    id: 'sketch',
    name: 'Croquis',
    desc: 'Dessiner',
    keywords: 'dessin croquis peinture pinceau',
    size: [860, 620],
    min: [340, 420],
    singleton: false,
    desktop: true,
    component: lazy(() => import('../apps/sketch/SketchApp')),
  },
  viewer: {
    id: 'viewer',
    name: 'Visionneuse',
    desc: 'Images et croquis',
    keywords: 'image photo visionneuse',
    size: [720, 560],
    min: [320, 300],
    singleton: false,
    component: lazy(() => import('../apps/viewer/ViewerApp')),
  },
  settings: {
    id: 'settings',
    name: 'Réglages',
    desc: 'Thème, son, réinitialisation',
    keywords: 'réglages paramètres thème son réinitialiser préférences',
    size: [560, 560],
    min: [320, 360],
    singleton: true,
    component: lazy(() => import('../apps/settings/SettingsApp')),
  },
  makingof: {
    id: 'makingof',
    name: 'Making-of',
    desc: 'Les coulisses',
    keywords: 'making-of coulisses construction claude code',
    size: [1000, 700],
    min: [340, 420],
    singleton: true,
    desktop: true,
    hidden: () => !useOS.getState().progress.finale,
    component: lazy(() => import('../apps/makingof/MakingOfApp')),
  },
};

/** Applis terminées et testées (les autres restent masquées). */
export const READY = new Set<AppId>(['settings', 'files', 'notes', 'mail', 'terminal', 'sketch', 'viewer', 'chess', 'bestiary', 'map', 'pip', 'radio', 'makingof']);
export const isAvailable = (id: AppId) => READY.has(id) && !APPS[id].hidden?.();

export const APP_ORDER: AppId[] = ['pip', 'mail', 'notes', 'files', 'bestiary', 'map', 'chess', 'radio', 'terminal', 'sketch', 'makingof', 'settings'];

export const isPhoneViewport = () => typeof window !== 'undefined' && window.innerWidth < 768;

export function openApp(app: AppId, props?: Record<string, unknown>): string | null {
  const def = APPS[app];
  if (!def) return null;
  if (!isAvailable(app)) return null;
  const st = useOS.getState();
  const vw = window.innerWidth;
  const vh = window.innerHeight - 64;
  const w = Math.min(def.size[0], vw - 24);
  const h = Math.min(def.size[1], vh - 24);
  const n = st.windows.filter((x) => !x.min).length;
  const x = Math.max(8, Math.round((vw - w) / 2 + ((n % 6) - 2) * 32));
  const y = Math.max(8, Math.round((vh - h) / 2 + ((n % 6) - 2) * 28));
  sfx('open');
  useUI.getState().setLauncher(false);
  return st.openWindow({ app, title: def.name, x, y, w, h, props }, def.singleton);
}

export function closeWin(id: string) {
  const ui = useUI.getState();
  if (ui.closing.includes(id)) return;
  sfx('close');
  ui.set({ closing: [...ui.closing, id] });
  window.setTimeout(() => {
    useOS.getState().closeWindow(id);
    useUI.getState().set({ closing: useUI.getState().closing.filter((c) => c !== id) });
  }, 150);
}
