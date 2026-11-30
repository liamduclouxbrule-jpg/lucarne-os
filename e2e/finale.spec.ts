import { test, expect } from '@playwright/test';
import { boot, openViaUI, trackErrors } from './helpers';

test('le mot de passe ouvre Veilleur/ et déclenche la finale', async ({ page }) => {
  const errors = trackErrors(page);
  await boot(page, '?heure=22:30');
  await openViaUI(page, 'terminal');
  const input = page.locator('.term-input');
  await input.fill('open Veilleur');
  await input.press('Enter');
  const pwd = page.locator('.fx-dialog input');
  await pwd.fill('mauvais');
  await pwd.press('Enter');
  await expect(page.locator('.fx-error')).toBeVisible();
  await pwd.fill('noc-tu-rne');
  await pwd.press('Enter');
  await expect(page.locator('.finale')).toBeVisible();
  await expect(page.locator('.fn-line').first()).toBeVisible({ timeout: 5000 });
  await page.locator('.fn-skip').click();
  await expect(page.locator('.fn-card')).toContainText('Le Veilleur');
  await page.getByRole('button', { name: 'Revenir au bureau' }).click();
  await expect(page.locator('.finale')).toHaveCount(0);
  await expect(page.locator('.secret-counter').first()).toContainText('1/12');
  expect(errors).toEqual([]);
});
