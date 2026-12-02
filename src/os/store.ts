import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { AppId } from './appIds';

export const STORAGE_KEY = 'lucarne:v1';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface WinState extends Rect {
  id: string;
  app: AppId;
  title: string;
  z: number;
  min: boolean;
  max: boolean;
  snap: 'left' | 'right' | null;
  restore?: Rect;
  props?: Record<string, unknown>;
  /** Incrémenté quand on rouvre une fenêtre unique avec de nouvelles props. */
  nonce?: number;
}

export interface Settings {
  sound: boolean;
  theme: 'auto' | 'light' | 'dark';
  motion: 'auto' | 'reduce';
  showHidden: boolean;
  music: boolean;
  musicVolume: number;
}

export interface UserFile {
  path: string;
  kind: 'text' | 'sketch';
  content: string;
  created: number;
}

export interface Progress {
  notesRead: string[];
  mailsRead: string[];
  fragments: string[];
  finale: boolean;
  aurora: boolean;
  ilot: boolean;
  veilleurOpen: boolean;
  chessWins: { debutant: number; club: number; expert: number };
  puzzlesSolved: string[];
  repaired: boolean;
  pipAsked: boolean;
  /** Créatures découvertes (visibles dans le bestiaire). */
  discovered: string[];
  /** Visite guidée de Mochi déjà vue. */
  welcomed: boolean;
  /** Côté de l'île d'où l'on regarde (mouillage du voilier). */
  side: 'sud' | 'est' | 'nord' | 'ouest';
  /** Lieu où l'on a accosté (null : au large). */
  place: string | null;
  /** Lieux aperçus en faisant le tour de l'île. */
  places: string[];
}

export interface OSState {
  bootSeen: boolean;
  windows: WinState[];
  zTop: number;
  focused: string | null;
  settings: Settings;
  secrets: string[];
  progress: Progress;
  userFiles: UserFile[];
  visitorId: string;
  chat: { day: string; count: number };
  // actions
  setBootSeen: () => void;
  setSettings: (s: Partial<Settings>) => void;
  addSecret: (id: string) => boolean;
  patchProgress: (p: Partial<Progress> | ((p: Progress) => Partial<Progress>)) => void;
  markRead: (kind: 'notesRead' | 'mailsRead', id: string) => void;
  saveUserFile: (f: UserFile) => void;
  deleteUserFile: (path: string) => void;
  bumpChat: () => number;
  // fenêtres
  openWindow: (w: Omit<WinState, 'id' | 'z' | 'min' | 'max' | 'snap'>, singleton: boolean) => string;
  closeWindow: (id: string) => void;
  focusWindow: (id: string) => void;
  updateWindow: (id: string, patch: Partial<WinState>) => void;
  minimizeWindow: (id: string) => void;
  toggleMax: (id: string) => void;
  snapWindow: (id: string, side: 'left' | 'right' | null) => void;
  closeAll: () => void;
  reset: () => void;
}

export const initialProgress = (): Progress => ({
  notesRead: [],
  mailsRead: [],
  fragments: [],
  finale: false,
  aurora: false,
  ilot: false,
  veilleurOpen: false,
  chessWins: { debutant: 0, club: 0, expert: 0 },
  puzzlesSolved: [],
  repaired: false,
  pipAsked: false,
  discovered: ['pimpoule', 'goeminet', 'crabelin'],
  welcomed: false,
  side: 'sud',
  place: null,
  places: ['station'],
});

const initialSettings = (): Settings => ({ sound: true, theme: 'auto', motion: 'auto', showHidden: false, music: true, musicVolume: 0.5 });

const newId = () => Math.random().toString(36).slice(2, 10);
const today = () => new Date().toISOString().slice(0, 10);

export const useOS = create<OSState>()(
  persist(
    (set, get) => ({
      bootSeen: false,
      windows: [],
      zTop: 10,
      focused: null,
      settings: initialSettings(),
      secrets: [],
      progress: initialProgress(),
      userFiles: [],
      visitorId: newId() + newId(),
      chat: { day: today(), count: 0 },

      setBootSeen: () => set({ bootSeen: true }),
      setSettings: (s) => set((st) => ({ settings: { ...st.settings, ...s } })),
      addSecret: (id) => {
        if (get().secrets.includes(id)) return false;
        set((st) => ({ secrets: [...st.secrets, id] }));
        return true;
      },
      patchProgress: (p) => set((st) => ({ progress: { ...st.progress, ...(typeof p === 'function' ? p(st.progress) : p) } })),
      markRead: (kind, id) =>
        set((st) => (st.progress[kind].includes(id) ? st : { progress: { ...st.progress, [kind]: [...st.progress[kind], id] } })),
      saveUserFile: (f) => set((st) => ({ userFiles: [...st.userFiles.filter((u) => u.path !== f.path), f] })),
      deleteUserFile: (path) => set((st) => ({ userFiles: st.userFiles.filter((u) => u.path !== path) })),
      bumpChat: () => {
        const c = get().chat;
        const next = c.day === today() ? { day: c.day, count: c.count + 1 } : { day: today(), count: 1 };
        set({ chat: next });
        return next.count;
      },

      openWindow: (w, singleton) => {
        const st = get();
        if (singleton) {
          const existing = st.windows.find((x) => x.app === w.app);
          if (existing) {
            const z = st.zTop + 1;
            set({
              zTop: z,
              focused: existing.id,
              windows: st.windows.map((x) =>
                x.id === existing.id ? { ...x, z, min: false, props: w.props ?? x.props, nonce: (x.nonce ?? 0) + (w.props ? 1 : 0), title: w.title || x.title } : x,
              ),
            });
            return existing.id;
          }
        }
        const id = `${w.app}-${newId()}`;
        const z = st.zTop + 1;
        set({ zTop: z, focused: id, windows: [...st.windows, { ...w, id, z, min: false, max: false, snap: null, nonce: 0 }] });
        return id;
      },
      closeWindow: (id) =>
        set((st) => {
          const windows = st.windows.filter((w) => w.id !== id);
          const top = windows.filter((w) => !w.min).sort((a, b) => b.z - a.z)[0];
          return { windows, focused: st.focused === id ? (top?.id ?? null) : st.focused };
        }),
      focusWindow: (id) =>
        set((st) => {
          const w = st.windows.find((x) => x.id === id);
          if (!w) return st;
          if (st.focused === id && w.z === st.zTop && !w.min) return st;
          const z = st.zTop + 1;
          return { zTop: z, focused: id, windows: st.windows.map((x) => (x.id === id ? { ...x, z, min: false } : x)) };
        }),
      updateWindow: (id, patch) => set((st) => ({ windows: st.windows.map((w) => (w.id === id ? { ...w, ...patch } : w)) })),
      minimizeWindow: (id) =>
        set((st) => {
          const windows = st.windows.map((w) => (w.id === id ? { ...w, min: true } : w));
          const top = windows.filter((w) => !w.min).sort((a, b) => b.z - a.z)[0];
          return { windows, focused: top?.id ?? null };
        }),
      toggleMax: (id) =>
        set((st) => ({
          windows: st.windows.map((w) => {
            if (w.id !== id) return w;
            if (w.max || w.snap) return { ...w, max: false, snap: null, ...(w.restore ?? {}), restore: undefined };
            return { ...w, max: true, restore: { x: w.x, y: w.y, w: w.w, h: w.h } };
          }),
        })),
      snapWindow: (id, side) =>
        set((st) => ({
          windows: st.windows.map((w) => {
            if (w.id !== id) return w;
            const restore = w.max || w.snap ? w.restore : { x: w.x, y: w.y, w: w.w, h: w.h };
            return { ...w, snap: side, max: false, restore };
          }),
        })),
      closeAll: () => set({ windows: [], focused: null }),
      reset: () =>
        set({
          bootSeen: false,
          windows: [],
          focused: null,
          settings: initialSettings(),
          secrets: [],
          progress: initialProgress(),
          userFiles: [],
          chat: { day: today(), count: 0 },
        }),
    }),
    {
      name: STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => {
        try {
          const k = '__lucarne_test__';
          localStorage.setItem(k, '1');
          localStorage.removeItem(k);
          return localStorage;
        } catch {
          const mem = new Map<string, string>();
          return { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v), removeItem: (k) => void mem.delete(k) };
        }
      }),
      partialize: (s) => ({
        bootSeen: s.bootSeen,
        windows: s.windows,
        zTop: s.zTop,
        focused: s.focused,
        settings: s.settings,
        secrets: s.secrets,
        progress: s.progress,
        userFiles: s.userFiles,
        visitorId: s.visitorId,
        chat: s.chat,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<OSState>;
        return {
          ...current,
          ...p,
          settings: { ...current.settings, ...(p.settings ?? {}) },
          progress: { ...current.progress, ...(p.progress ?? {}) },
        };
      },
    },
  ),
);

// --- État éphémère (non persisté) ------------------------------------------

export interface Notice {
  id: string;
  title: string;
  body?: string;
  icon?: 'pip' | 'secret' | 'mail' | 'info' | 'chess' | 'creature';
  creature?: string;
  actions?: { label: string; run: () => void; primary?: boolean }[];
  timeout?: number;
}

export interface UIState {
  launcher: boolean;
  switcher: number | null;
  snapPreview: 'left' | 'right' | 'max' | null;
  notices: Notice[];
  highlight: string | null;
  finale: number; // 0..1
  finaleActive: boolean;
  closing: string[];
  setLauncher: (v: boolean) => void;
  setSnapPreview: (v: UIState['snapPreview']) => void;
  notify: (n: Omit<Notice, 'id'>) => string;
  dismiss: (id: string) => void;
  setHighlight: (id: string | null) => void;
  set: (p: Partial<UIState>) => void;
}

export const useUI = create<UIState>()((set) => ({
  launcher: false,
  switcher: null,
  snapPreview: null,
  notices: [],
  highlight: null,
  finale: 0,
  finaleActive: false,
  closing: [],
  setLauncher: (v) => set({ launcher: v }),
  setSnapPreview: (v) => set({ snapPreview: v }),
  notify: (n) => {
    const id = newId();
    set((s) => ({ notices: [...s.notices.slice(-3), { ...n, id }] }));
    return id;
  },
  dismiss: (id) => set((s) => ({ notices: s.notices.filter((n) => n.id !== id) })),
  setHighlight: (id) => set({ highlight: id }),
  set: (p) => set(p),
}));
