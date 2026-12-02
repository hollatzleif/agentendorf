import { expect, test, type Page } from '@playwright/test';

/** E257: Fenster (Tabs) – öffnen, wechseln, Zustand bleibt (Bibliothek-Suche als Entwurf), schließen, Handy-Übersicht */
async function anmelden(page: Page) {
  await page.addInitScript(() => localStorage.setItem('dorf-ansicht', 'liste'));
  await page.goto('/');
  await page.getByLabel('Passwort').fill('e2e-Passwort-sehr-lang-1');
  await page.getByRole('button', { name: 'Ins Dorf' }).click();
  await expect(page.getByTestId('dorf-leinwand').or(page.getByRole('heading', { name: 'Dorfplatz' }))).toBeVisible();
}

test('Fenster: Mittelklick öffnet im Hintergrund, Wechsel behält den Zustand, Schließen, gemerkt nach Neuladen', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'Leiste am Desktop; Handy-Übersicht unten');
  await anmelden(page);
  const leiste = page.getByRole('tablist', { name: 'Offene Fenster' });
  await expect(leiste.getByTestId('tab')).toHaveCount(1);
  // Heute öffnen, dort Text in ein Feld tippen (Entwurf)
  await page.goto('/heute');
  const feld = page.locator('input[data-todo-neu]').first();
  await feld.fill('Entwurf bleibt stehen');
  // Mittelklick auf den Bibliothek-Link → neuer Tab im Hintergrund
  await page.getByRole('link', { name: 'Bibliothek', exact: true }).first().click({ button: 'middle' });
  await expect(leiste.getByTestId('tab')).toHaveCount(2);
  await expect(page).toHaveURL(/\/heute$/);
  // wechseln → Bibliothek, zurück → Entwurf ist noch da (Seite blieb gemountet)
  await leiste.getByTestId('tab').nth(1).click();
  await expect(page).toHaveURL(/\/bibliothek$/);
  await expect(leiste.getByTestId('tab').nth(1)).toHaveAttribute('aria-selected', 'true');
  await leiste.getByTestId('tab').nth(0).click();
  await expect(page).toHaveURL(/\/heute$/);
  await expect(page.locator('input[data-todo-neu]').first()).toHaveValue('Entwurf bleibt stehen');
  // Strg+Klick auf einen internen Link → weiterer Tab
  await page.getByRole('link', { name: 'Einstellungen', exact: true }).first().click({ modifiers: ['Control'] });
  await expect(leiste.getByTestId('tab')).toHaveCount(3);
  // gemerkt
  await page.reload();
  await expect(leiste.getByTestId('tab')).toHaveCount(3);
  await expect(page).toHaveURL(/\/heute$/);
  // schließen (×) des aktiven Tabs → zuletzt benutzter wird aktiv
  await leiste.getByRole('button', { name: /zumachen/ }).first().click();
  await expect(leiste.getByTestId('tab')).toHaveCount(2);
  await expect(page).not.toHaveURL(/\/heute$/);
  // „+“ → neues Fenster mit dem Dorf
  await leiste.getByRole('button', { name: 'Neuer Tab' }).click();
  await expect(leiste.getByTestId('tab')).toHaveCount(3);
  await expect(page).toHaveURL(/\/$/);
});

test('Fenster am Handy: Knopf mit Anzahl, Übersicht mit Kacheln, wechseln', async ({ page }, info) => {
  test.skip(info.project.name !== 'handy', 'Handy');
  await anmelden(page);
  await page.goto('/heute');
  await page.evaluate(() => localStorage.setItem('dorf-tabs', JSON.stringify({ tabs: [{ id: 'a1', url: '/heute' }, { id: 'b1', url: '/bibliothek' }], aktiv: 'a1', zuletzt: ['a1', 'b1'] })));
  await page.reload();
  const knopf = page.getByTestId('tab-knopf');
  await expect(knopf).toBeVisible();
  await expect(knopf).toContainText('2');
  await knopf.click();
  const ue = page.getByRole('dialog', { name: 'Offene Fenster' });
  await expect(ue.getByTestId('tab-kachel')).toHaveCount(2);
  await ue.getByTestId('tab-kachel').nth(1).locator('.tab-kachel-flaeche').click();
  await expect(page).toHaveURL(/\/bibliothek$/);
  const breit = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(breit).toBeLessThanOrEqual(1);
});
