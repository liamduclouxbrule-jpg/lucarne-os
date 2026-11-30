import { test, expect } from '@playwright/test';
import { boot, openViaUI, trackErrors, isMobile } from './helpers';

test('premier démarrage : séquence de boot puis bureau et notification de Pip', async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto('/');
  await expect(page.locator('#boot')).toBeAttached();
  await expect(page.locator('.shell.is-ready')).toBeVisible({ timeout: 5000 });
  await expect(page.locator('.notice').first()).toContainText('Iris n’est pas là', { timeout: 6000 });
  expect(errors).toEqual([]);
});

test('le jour et la nuit suivent l’heure simulée', async ({ page }) => {
  await boot(page, '?heure=23:30');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.goto('/?heure=11:00');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('réglages : ouverture et fermeture', async ({ page }) => {
  const errors = trackErrors(page);
  await boot(page);
  if (isMobile(page)) {
    await openViaUI(page, 'settings');
    await page.locator('.ph-close').click();
  } else {
    await page.locator('.tb-lucarne').click();
    await page.locator('.launcher-app[data-app="settings"]').click();
    const win = page.locator('.win[data-app="settings"]');
    await expect(win).toBeVisible();
    await win.locator('.is-close').click();
    await expect(win).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});
