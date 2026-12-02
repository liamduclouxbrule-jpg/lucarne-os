import { test, expect } from '@playwright/test';
import { boot, openViaUI, trackErrors } from './helpers';

test('échecs : je joue e4 au clic-clic, Mochi répond', async ({ page }) => {
  const errors = trackErrors(page);
  await boot(page);
  await openViaUI(page, 'chess');
  const board = page.locator('.board');
  await expect(board).toBeVisible();
  await board.locator('[data-sq="e2"]').click();
  await expect(board.locator('.bd-target')).toHaveCount(2);
  await board.locator('[data-sq="e4"]').click();
  await expect(page.locator('.ch-move')).toHaveCount(2, { timeout: 8000 });
  expect(errors).toEqual([]);
});

test('échecs : glisser-déposer et problème du jour', async ({ page }) => {
  await boot(page);
  await openViaUI(page, 'chess');
  const from = await page.locator('[data-sq="g1"]').boundingBox();
  const to = await page.locator('[data-sq="f3"]').boundingBox();
  await page.mouse.move(from!.x + from!.width / 2, from!.y + from!.height / 2);
  await page.mouse.down();
  await page.mouse.move(to!.x + 10, to!.y + 10, { steps: 6 });
  await page.mouse.move(to!.x + to!.width / 2, to!.y + to!.height / 2, { steps: 3 });
  await page.mouse.up();
  await expect(page.locator('.ch-move').first()).toHaveText(/Cf3/);
  await page.getByRole('tab', { name: 'Problèmes' }).click();
  await expect(page.locator('.ch-puzzle-head')).toContainText('mat en');
  await page.getByRole('tab', { name: 'Parties célèbres' }).click();
  await expect(page.locator('.ch-famous').first()).toContainText('Immortelle');
});
