import { test, expect } from '@playwright/test';
import { boot, openViaUI, trackErrors, isMobile } from './helpers';

test('Mochi hors ligne répond, agit sur l’OS et garde son secret', async ({ page }) => {
  const errors = trackErrors(page);
  await boot(page);
  await openViaUI(page, 'pip');
  const input = page.locator('.pip-input input');
  const idle = () => expect(page.locator('.pip-dot.is-busy')).toHaveCount(0, { timeout: 15000 });
  await input.fill('Est-ce que c’est toi le Veilleur ?');
  await input.press('Enter');
  await expect(page.locator('.pip-msg.is-assistant').last()).toContainText('plus près', { timeout: 15000 });
  await idle();
  await expect(page.locator('.secret-counter').first()).toContainText('1/12', { timeout: 5000 });
  await input.fill('Une blague ?');
  await input.press('Enter');
  await idle();
  await input.fill('On joue aux échecs ?');
  await input.press('Enter');
  await idle();
  if (isMobile(page)) await expect(page.locator('.ph-appview[data-app="chess"]')).toBeVisible({ timeout: 5000 });
  else await expect(page.locator('.win[data-app="chess"]')).toBeVisible({ timeout: 5000 });
  expect(errors).toEqual([]);
});
