import { expect, type Page } from '@playwright/test';

export function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  return errors;
}

export async function boot(page: Page, query = '', skipBoot = true) {
  if (skipBoot) await page.addInitScript(() => localStorage.setItem('lucarne:v1', JSON.stringify({ state: { bootSeen: true, progress: { welcomed: true } }, version: 1 })));
  await page.goto(`/${query}`);
  await expect(page.locator('.shell.is-ready')).toBeVisible();
}

export const isMobile = (page: Page) => (page.viewportSize()?.width ?? 1000) < 768;

/** Ouvre une appli via l'interface (lanceur sur desktop, écran d'accueil sur mobile). */
export async function openViaUI(page: Page, app: string) {
  if (isMobile(page)) {
    if (await page.locator('.ph-appview').isVisible()) await page.locator('.ph-back').click();
    await page.locator(`.ph-home [data-app="${app}"]`).first().click();
    await expect(page.locator(`.ph-appview[data-app="${app}"]`)).toBeVisible();
  } else {
    await page.locator('.tb-lucarne').click();
    await page.locator(`.launcher-app[data-app="${app}"]`).click();
    await expect(page.locator(`.win[data-app="${app}"]`).first()).toBeVisible();
  }
}
