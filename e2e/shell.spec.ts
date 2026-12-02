import { test, expect } from '@playwright/test';
import { boot, openViaUI, trackErrors, isMobile } from './helpers';

test('premier démarrage : boot, visite guidée de Mochi, puis notification', async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto('/');
  await expect(page.locator('#boot')).toBeAttached();
  await expect(page.locator('.shell.is-ready')).toBeVisible({ timeout: 5000 });
  await expect(page.locator('.welcome')).toBeVisible();
  for (let k = 0; k < 4; k++) await page.locator('.wl-next').click();
  await expect(page.locator('.wl-next')).toHaveText('C’est parti !');
  await page.locator('.wl-next').click();
  await expect(page.locator('.welcome')).toHaveCount(0);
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

test('code Konami (clavier ou gestes tactiles) : une aurore et un secret', async ({ page }) => {
  await boot(page);
  if (isMobile(page)) {
    const box = (await page.locator('.ph-home').boundingBox())!;
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height * 0.45;
    const swipe = async (dx: number, dy: number) => {
      await page.mouse.move(cx, cy);
      await page.mouse.down();
      await page.mouse.move(cx + dx, cy + dy, { steps: 4 });
      await page.mouse.up();
    };
    for (const [dx, dy] of [[0, -80], [0, -80], [0, 80], [0, 80], [-80, 0], [80, 0], [-80, 0], [80, 0]]) await swipe(dx, dy);
    await page.mouse.click(cx, cy);
    await page.mouse.click(cx, cy + 5);
  } else {
    for (const k of ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a']) await page.keyboard.press(k);
  }
  await expect(page.locator('.secret-counter').first()).toContainText('1/12');
  await expect(page.locator('.notice', { hasText: 'aurore' })).toBeVisible();
});

test('gestionnaire de fenêtres : ancrage clavier, réduction et restauration', async ({ page }) => {
  test.skip(isMobile(page), 'desktop uniquement');
  await boot(page);
  await openViaUI(page, 'notes');
  const win = page.locator('.win[data-app="notes"]');
  await page.keyboard.press('Alt+ArrowLeft');
  await expect(win).toHaveClass(/is-docked/);
  await win.locator('.is-min').click();
  await expect(win).toHaveCount(0);
  await page.locator('.tb-app[data-app="notes"]').click();
  await expect(win).toBeVisible();
  await win.locator('.win-head').dblclick({ position: { x: 300, y: 20 } });
  await expect(win).not.toHaveClass(/is-docked/);
});
