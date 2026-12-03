import { expect, test, type Page } from '@playwright/test';

/**
 * E267: Aufräumen – Öffnen eines Gebäudes wird gezählt, ausgeblendete Gebäude verschwinden aus der Gebäude-Liste,
 * ausgeblendete Reiter aus dem Gebäude (der offene bleibt). Zustand wird am Ende zurückgesetzt.
 */
const ORIGIN = `http://127.0.0.1:${process.env.E2E_PORT ?? 3999}`;

async function anmelden(page: Page) {
  await page.addInitScript(() => localStorage.setItem('dorf-ansicht', 'liste'));
  await page.goto('/');
  await page.getByLabel('Passwort').fill('e2e-Passwort-sehr-lang-1');
  await page.getByRole('button', { name: 'Ins Dorf' }).click();
  await expect(page.getByRole('heading', { name: 'Dorfplatz' })).toBeVisible();
}

test('E267: Aufräumen – Nutzung zählen, Gebäude und Reiter ausblenden', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'eine Ansicht reicht – gemeinsamer Zustand auf dem Server');
  test.setTimeout(90_000);
  await anmelden(page);
  const g = (await (await page.request.get('/api/gebaeude')).json()) as { id: string; name: string }[];
  const ziel = g.find((x) => x.id === 'Bibliothek') ?? g.find((x) => x.id !== 'Rathaus')!;
  const imRaster = page.locator('.gebaeude-raster').getByText(ziel.name, { exact: true });
  await expect(imRaster).toBeVisible();
  try {
    await page.goto(`/gebaeude/${encodeURIComponent(ziel.id)}`);
    await expect(page.getByRole('heading', { name: ziel.name }).first()).toBeVisible();

    await page.goto('/einstellungen');
    const karte = page.getByTestId('aufraeumen-einstellungen');
    await expect(karte).toBeVisible();
    const zeile = karte.locator('tr', { has: page.getByLabel(`${ziel.name} ausblenden`, { exact: true }) });
    // 30-Tage-Spalte zählt den Besuch eben (Puffer wird vor dem Laden gesendet)
    await expect(zeile.locator('td').nth(1)).not.toHaveText('0');

    // Reiter ausblenden: Gebäude aufklappen, „Chats“ aus
    await zeile.getByRole('button').first().click();
    await karte.getByLabel(`Reiter Chats in ${ziel.name} ausblenden`).check();
    await karte.getByLabel(`${ziel.name} ausblenden`, { exact: true }).check();
    await expect
      .poll(async () => (await (await page.request.get('/api/ausgeblendet')).json()) as { gebaeude: string[]; reiter: string[] })
      .toEqual({ gebaeude: [ziel.id], reiter: [`${ziel.id}/chats`] });

    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Dorfplatz' })).toBeVisible();
    await expect(page.locator('.gebaeude-raster')).toBeVisible();
    await expect(imRaster).toHaveCount(0);

    await page.goto(`/gebaeude/${encodeURIComponent(ziel.id)}`);
    await expect(page.getByRole('heading', { name: ziel.name }).first()).toBeVisible();
    const reiter = page.locator('.geb-reiter');
    await expect(reiter.getByRole('button', { name: 'Aktionen' })).toBeVisible();
    await expect(reiter.getByRole('button', { name: /^Chats/ })).toHaveCount(0);
  } finally {
    await page.request.put('/api/ausgeblendet', { headers: { origin: ORIGIN }, data: { gebaeude: [], reiter: [] } });
  }
});
