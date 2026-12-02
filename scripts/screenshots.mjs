// Captures de la revue visuelle : node scripts/screenshots.mjs <dossier> [scénario]
import { chromium } from 'playwright';
const out = process.argv[2] ?? 'docs/screenshots';
const only = process.argv[3];
const base = process.env.BASE ?? 'http://localhost:4173';
const cases = [
  { name: 'desktop-jour', vp: { width: 1440, height: 900 }, h: '10:30' },
  { name: 'desktop-nuit', vp: { width: 1440, height: 900 }, h: '23:10' },
  { name: 'desktop-crepuscule', vp: { width: 1440, height: 900 }, h: '19:40' },
  { name: 'mobile-jour', vp: { width: 390, height: 844 }, h: '10:30', mobile: true },
  { name: 'mobile-nuit', vp: { width: 390, height: 844 }, h: '23:10', mobile: true },
];
const browser = await chromium.launch();
for (const c of cases) {
  if (only && !c.name.includes(only)) continue;
  const ctx = await browser.newContext({ viewport: c.vp, deviceScaleFactor: 1, isMobile: !!c.mobile, hasTouch: !!c.mobile });
  await ctx.addInitScript(() => localStorage.setItem('lucarne:v1', JSON.stringify({ state: { bootSeen: true, progress: { welcomed: true } }, version: 1 })));
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${base}/?heure=${c.h}`);
  await page.waitForTimeout(3600);
  await page.screenshot({ path: `${out}/${c.name}.png` });
  if (errors.length) console.log(c.name, 'ERREURS', errors);
  await ctx.close();
}
await browser.close();
