import { expect, test, type Page } from '@playwright/test';
import { appleAn } from './apple-hilfe';

/**
 * E266: Ein Eingang für alles – Taste E bzw. ➕ öffnet das Fenster, der Code rät die Art (änderbar), Enter legt an.
 * Vorlagen: in den Einstellungen anlegen, im Eingang wählen – der Platzhalter ist markiert und wird überschrieben.
 */
const ORIGIN = `http://127.0.0.1:${process.env.E2E_PORT ?? 3999}`;

async function anmelden(page: Page) {
  await page.addInitScript(() => localStorage.setItem('dorf-ansicht', 'liste'));
  await page.goto('/');
  await page.getByLabel('Passwort').fill('e2e-Passwort-sehr-lang-1');
  await page.getByRole('button', { name: 'Ins Dorf' }).click();
  await expect(page.getByRole('heading', { name: 'Dorfplatz' })).toBeVisible();
}

for (const design of ['dorf', 'apple'] as const) {
  test(`E266 ${design}: Eingang rät die Art, Leif kann sie ändern`, async ({ page }, info) => {
    test.setTimeout(60_000);
    if (design === 'apple') await appleAn(page);
    await anmelden(page);
    const kennung = `e${design}${info.project.name}${Date.now().toString(36)}`;
    await page.goto('/heute');
    if (info.project.name === 'handy') await page.getByRole('button', { name: 'Eingang öffnen' }).first().click();
    else {
      await page.waitForLoadState('networkidle');
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await page.keyboard.press('e');
    }
    const f = page.getByTestId('eingang');
    await expect(f.getByLabel('Text')).toBeFocused();

    await f.getByLabel('Text').fill(`Zahnpasta kaufen ${kennung}`);
    await expect(f.getByRole('radio', { name: /To-do/ })).toHaveAttribute('aria-checked', 'true');
    await f.getByLabel('Text').fill(`Recherchier Flüge nach Wien ${kennung}`);
    await expect(f.getByRole('radio', { name: /Bürgermeister/ })).toHaveAttribute('aria-checked', 'true');
    await expect(f.getByTestId('eingang-hinweis')).toContainText('Geraten: Bürgermeister');
    // Leif entscheidet anders: doch ein To-do
    await f.getByRole('radio', { name: /To-do/ }).click();
    await f.getByLabel('Text').press('Enter');
    await expect(f).toBeHidden();
    const todos = (await (await page.request.get('/api/todos')).json()) as { titel: string }[];
    expect(todos.some((t) => t.titel.includes(kennung))).toBe(true);

    // Notiz per Präfix
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Eingang öffnen' }).first().click();
    await f.getByLabel('Text').fill(`notiz: Gedanke ${kennung}`);
    await expect(f.getByRole('radio', { name: /Notiz/ })).toHaveAttribute('aria-checked', 'true');
    await f.getByLabel('Text').press('Enter');
    await expect(f).toBeHidden();
    const notizen = await (await page.request.get('/api/notizen/heute')).text();
    expect(notizen).toContain(`Gedanke ${kennung}`);
  });
}

test('E266: Vorlage anlegen und im Eingang mit Platzhalter nutzen', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'Vorlagen sind für alle Geräte gemeinsam – ein Lauf genügt');
  test.setTimeout(60_000);
  await anmelden(page);
  const alt = await (await page.request.get('/api/vorlagen')).json();
  try {
    await page.request.put('/api/vorlagen', { headers: { origin: ORIGIN }, data: [] });
    await page.goto('/einstellungen#vorlagen');
    const v = page.getByTestId('vorlagen');
    await v.getByLabel('Neue Vorlage: Titel').fill('Skript kurz');
    await v.getByLabel('Neue Vorlage: Text').fill('Fass {datei} in 5 Punkten zusammen');
    await v.getByRole('button', { name: '+ Vorlage' }).click();
    await expect(v.getByLabel('Titel Skript kurz')).toBeVisible();

    await page.keyboard.press('e');
    const f = page.getByTestId('eingang');
    await f.getByRole('button', { name: 'Skript kurz' }).click();
    await expect(f.getByRole('radio', { name: /Bürgermeister/ })).toHaveAttribute('aria-checked', 'true');
    // Platzhalter offen → nicht abschicken
    await f.getByLabel('Text').press('End');
    await f.getByRole('button', { name: 'Abschicken' }).click();
    await expect(f.getByTestId('eingang-hinweis')).toContainText('Noch offen: {datei}');
    // markierten Platzhalter überschreiben
    await f.getByLabel('Text').fill('Fass {datei} in 5 Punkten zusammen');
    await f.getByLabel('Text').evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(5, 12));
    await f.getByLabel('Text').pressSequentially('Uni/skript.pdf');
    await expect(f.getByLabel('Text')).toHaveValue('Fass Uni/skript.pdf in 5 Punkten zusammen');
    await expect(f.getByTestId('eingang-hinweis')).not.toContainText('Platzhalter');
  } finally {
    await page.request.put('/api/vorlagen', { headers: { origin: ORIGIN }, data: alt });
  }
});
