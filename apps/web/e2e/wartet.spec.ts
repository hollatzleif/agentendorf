import { expect, test, type Page } from '@playwright/test';
import { appleAn } from './apple-hilfe';

/**
 * E264/E265: neue Antworten sind ungelesen und stehen in „Wartet auf dich“; „Gesehen“ nimmt sie heraus, fällige To-dos
 * lassen sich dort abhaken; Chats anheften und archivieren (Archiv-Schalter zeigt sie wieder).
 */
const ORIGIN = `http://127.0.0.1:${process.env.E2E_PORT ?? 3999}`;

async function anmelden(page: Page) {
  await page.addInitScript(() => localStorage.setItem('dorf-ansicht', 'liste'));
  await page.goto('/');
  await page.getByLabel('Passwort').fill('e2e-Passwort-sehr-lang-1');
  await page.getByRole('button', { name: 'Ins Dorf' }).click();
  await expect(page.getByRole('heading', { name: 'Dorfplatz' })).toBeVisible();
}

async function frageStellen(page: Page, frage: string): Promise<string> {
  const r = await page.request.post('/api/aktionen/starten', { headers: { origin: ORIGIN }, data: { id: 'Rathaus/frage-stellen', eingaben: { frage } } });
  expect(r.ok()).toBe(true);
  return ((await r.json()) as { chatId: string }).chatId;
}

for (const design of ['dorf', 'apple'] as const) {
  test(`E265 ${design}: Wartet auf dich – Ergebnis gesehen, To-do erledigt`, async ({ page }, info) => {
    test.setTimeout(90_000);
    if (design === 'apple') await appleAn(page);
    await anmelden(page);
    const kennung = `w${design}${info.project.name}${Date.now().toString(36)}`;
    await frageStellen(page, `Ergebnis ${kennung}`);
    const heute = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Vienna' }).format(new Date());
    const t = await page.request.post('/api/todos', { headers: { origin: ORIGIN }, data: { titel: `Fällig ${kennung}`, faellig: heute } });
    expect(t.ok()).toBe(true);

    await page.goto('/wartet');
    await expect(page.getByRole('heading', { name: /Wartet auf dich/ }).first()).toBeVisible();
    const ergebnisse = page.getByTestId('wartet-ergebnisse');
    const eintrag = ergebnisse.locator('li', { hasText: kennung });
    await expect(eintrag).toBeVisible({ timeout: 30_000 });
    await eintrag.getByRole('button', { name: /gesehen$/ }).click();
    await expect(page.locator('.wartet li', { hasText: `Ergebnis ${kennung}` })).toHaveCount(0);

    const faellig = page.getByTestId('wartet-faellig').locator('li', { hasText: `Fällig ${kennung}` });
    await expect(faellig).toBeVisible();
    await faellig.getByRole('button', { name: /erledigt$/ }).click();
    await expect(page.getByTestId('wartet-faellig').locator('li', { hasText: `Fällig ${kennung}` })).toHaveCount(0);
  });
}

test('E264: Chat anheften und archivieren', async ({ page }, info) => {
  test.setTimeout(90_000);
  await anmelden(page);
  const kennung = `a${info.project.name}${Date.now().toString(36)}`;
  const id = await frageStellen(page, `Archivtest ${kennung}`);
  await page.goto(`/chats/${id}`);
  await expect(page.getByText(/Lauf 1: fertig/)).toBeVisible({ timeout: 30_000 });
  const titel = (await (await page.request.get(`/api/chats/${id}`)).json()).titel as string;

  await page.goto('/gebaeude/Rathaus?reiter=chats');
  await page.getByLabel('Chats durchsuchen').fill(kennung);
  const zeile = page.getByTestId('chat-eintrag').filter({ hasText: kennung });
  await expect(zeile).toHaveCount(1);
  await zeile.getByRole('button', { name: `${titel} anheften` }).click();
  await expect(zeile).toHaveClass(/angeheftet/);
  await zeile.getByRole('button', { name: `${titel} archivieren` }).click();
  // Suche findet Archiviertes trotzdem – ohne Suche ist es weg, mit Archiv-Schalter wieder da
  await page.getByLabel('Chats durchsuchen').fill('');
  await expect(page.getByTestId('chat-eintrag').filter({ hasText: kennung })).toHaveCount(0);
  await page.getByRole('checkbox', { name: 'Archiv', exact: true }).click();
  await expect(page.getByTestId('chat-eintrag').filter({ hasText: kennung })).toHaveCount(1);
  await page.getByTestId('chat-eintrag').filter({ hasText: kennung }).getByRole('button', { name: `${titel} aus dem Archiv holen` }).click();
  await expect(page.getByTestId('chat-eintrag').filter({ hasText: kennung })).toHaveCount(0);
  // aufräumen: ein angehefteter Chat stünde sonst in allen späteren Tests oben im Rathaus
  const r = await page.request.patch(`/api/chats/${id}`, { headers: { origin: ORIGIN }, data: { angeheftet: false } });
  expect(r.ok()).toBe(true);
});
