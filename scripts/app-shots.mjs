// Captures d'applis : node scripts/app-shots.mjs <dossier> <app,app,...> [desktop|mobile] [heure]
import { chromium } from 'playwright';
const [out, appsArg, mode = 'desktop', hour = '10:30'] = process.argv.slice(2);
const apps = appsArg.split(',');
const mobile = mode === 'mobile';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 }, isMobile: mobile, hasTouch: mobile });
const extra = JSON.parse(process.env.STATE ?? '{}');
await ctx.addInitScript((extra) => { if (!localStorage.getItem('lucarne:v1')) localStorage.setItem('lucarne:v1', JSON.stringify({ state: { bootSeen: true, ...extra, progress: { welcomed: true, ...(extra.progress ?? {}) } }, version: 1 })); }, extra);
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`http://localhost:4173/?heure=${hour}`);
await page.waitForTimeout(1200);
await page.evaluate(() => document.querySelectorAll('.notice-x').forEach((b) => b.click()));
for (const app of apps) {
  const [id, ...steps] = app.split('|');
  if (mobile) {
    if (await page.locator('.ph-appview').isVisible()) await page.locator('.ph-back').click();
    await page.locator(`.ph-home [data-app="${id}"]`).first().click();
  } else {
    await page.locator('.tb-lucarne').click();
    await page.locator(`.launcher-app[data-app="${id}"]`).click();
    await page.locator(`.win[data-app="${id}"]`).first().dblclick({ position: { x: 300, y: 20 } });
  }
  await page.waitForTimeout(900);
  for (const s of steps) { await page.locator(s).first().click(); await page.waitForTimeout(500); }
  await page.evaluate(() => document.querySelectorAll('.notice-x').forEach((b) => b.click()));
  await page.screenshot({ path: `${out}/app-${mode}-${id}${steps.length ? '-' + steps.length : ''}.png` });
  if (!mobile) await page.locator(`.win[data-app="${id}"] .is-close`).first().click();
  await page.waitForTimeout(250);
}
if (errors.length) console.log('ERREURS', errors);
await browser.close();
