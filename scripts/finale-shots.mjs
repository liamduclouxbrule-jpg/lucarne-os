import { chromium } from 'playwright';
const out = process.argv[2];
const b = await chromium.launch();
for (const [name, vp, mobile] of [['desktop', { width: 1440, height: 900 }, false], ['mobile', { width: 390, height: 844 }, true]]) {
  const ctx = await b.newContext({ viewport: vp, isMobile: mobile, hasTouch: mobile });
  await ctx.addInitScript(() => localStorage.setItem('lucarne:v1', JSON.stringify({ state: { bootSeen: true, progress: { welcomed: true, fragments: ['NOC', 'TU'] }, secrets: ['puzzle', 'repair', 'radio'] }, version: 1 })));
  const p = await ctx.newPage();
  await p.goto('http://localhost:4173/?heure=23:40');
  await p.waitForTimeout(1500);
  if (mobile) await p.locator('.ph-home [data-app="terminal"]').click(); else { await p.locator('.tb-lucarne').click(); await p.locator('.launcher-app[data-app="terminal"]').click(); }
  await p.locator('.term-input').fill('open Veilleur'); await p.locator('.term-input').press('Enter');
  await p.waitForTimeout(800);
  await p.screenshot({ path: `${out}/pwd-${name}.png` });
  await p.locator('.fx-dialog input').fill('NOCTURNE'); await p.locator('.fx-dialog input').press('Enter');
  await p.waitForTimeout(14500);
  await p.screenshot({ path: `${out}/finale-${name}.png` });
  await p.waitForTimeout(5000);
  await p.screenshot({ path: `${out}/finale2-${name}.png` });
  await ctx.close();
}
await b.close();
