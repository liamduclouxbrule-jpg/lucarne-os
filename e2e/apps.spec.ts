import { test, expect } from '@playwright/test';
import { boot, openViaUI, trackErrors, isMobile } from './helpers';

const APPS = ['mail', 'notes', 'files', 'terminal', 'sketch', 'chess', 'bestiary', 'map', 'pip', 'radio'];

test('chaque appli s’ouvre sans erreur', async ({ page }) => {
  const errors = trackErrors(page);
  await boot(page);
  for (const app of APPS) {
    await openViaUI(page, app);
    await page.waitForTimeout(300);
  }
  expect(errors).toEqual([]);
});

test('terminal : ls -a révèle les fichiers cachés et le compteur de secrets apparaît', async ({ page }) => {
  await boot(page);
  await expect(page.locator('.secret-counter')).toHaveCount(0);
  await openViaUI(page, 'terminal');
  const input = page.locator('.term-input');
  await input.fill('ls -a');
  await input.press('Enter');
  await expect(page.locator('.term-line', { hasText: '.balise_perdue.txt' })).toBeVisible();
  await expect(page.locator('.secret-counter').first()).toContainText('1/12');
});

test('courrier : la corbeille cache un secret', async ({ page }) => {
  await boot(page);
  await openViaUI(page, 'mail');
  const root = isMobile(page) ? page.locator('.ph-appview') : page.locator('.win[data-app="mail"]');
  await root.getByText('Corbeille').click();
  await root.locator('.ml-row', { hasText: '(sans objet)' }).click();
  await expect(root.getByText(/un qui veille/)).toBeVisible();
  await expect(page.locator('.secret-counter').first()).toContainText('1/12');
});

test('fichiers : le relevé corrompu ouvre le puzzle de réparation', async ({ page }) => {
  await boot(page);
  await openViaUI(page, 'terminal');
  const input = page.locator('.term-input');
  await input.fill('open Relevés/releve_17.dat');
  await input.press('Enter');
  await expect(page.locator('.rp-grid')).toBeVisible();
});
