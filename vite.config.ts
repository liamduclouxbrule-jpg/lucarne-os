/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';

/** En local (dev/preview), /api/chat répond « hors ligne » : Pip utilise ses réponses scriptées. */
const pipOffline = (): Plugin => {
  const mw = (req: { url?: string }, res: { setHeader: (k: string, v: string) => void; end: (s: string) => void; statusCode: number }, next: () => void) => {
    if (!req.url?.startsWith('/api/chat')) return next();
    res.statusCode = 200;
    res.setHeader('x-pip', 'offline');
    res.end('no-key');
  };
  return { name: 'pip-offline', configureServer: (s) => void s.middlewares.use(mw), configurePreviewServer: (s) => void s.middlewares.use(mw) };
};

export default defineConfig({
  plugins: [react(), pipOffline()],
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
  },
  worker: { format: 'es' },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    testTimeout: 120_000,
  },
});
