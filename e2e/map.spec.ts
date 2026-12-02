import { test, expect } from '@playwright/test';
import { boot, openViaUI } from './helpers';

test('carte : les coordonnées cachées révèlent l’îlot (secret)', async ({ page }) => {
  await boot(page);
  await openViaUI(page, 'map');
  await expect(page.locator('.mp-loading')).toHaveCount(0, { timeout: 15000 });
  await page.locator('.mp-goto input').fill('E 865 · N 865');
  await page.locator('.mp-goto button').click();
  await expect(page.locator('.mp-toast')).toContainText('absente des cartes');
  await expect(page.locator('.secret-counter').first()).toContainText('1/12');
  await expect(page.locator('.mp-panel')).toContainText('Îlot sans nom');
});

test('bestiaire : fiche détaillée et tier list au toucher', async ({ page }) => {
  await boot(page);
  await openViaUI(page, 'bestiary');
  await page.locator('[data-creature="pimpoule"]').click();
  await expect(page.locator('.bs-detail-name')).toHaveText('Pimpoule des dunes');
  await page.getByRole('tab', { name: 'Tier list' }).click();
  await page.locator('.tl-pool [data-token="goeminet"]').click();
  await page.locator('.tl-label').first().click();
  await expect(page.locator('[data-drop="S"] [data-token="goeminet"]')).toBeVisible();
});
