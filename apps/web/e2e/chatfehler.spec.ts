import { expect, test, type Page } from '@playwright/test';

/** E269: ein geöffneter Chat gilt als gelesen (die Plakette blieb stehen); der Schreibtisch ist nach letzter Nachricht sortiert */
const ORIGIN = `http://127.0.0.1:${process.env.E2E_PORT ?? 3999}`;

async function anmelden(page: Page) {
  await page.addInitScript(() => localStorage.setItem('dorf-ansicht', 'liste'));
  await page.goto('/');
  await page.getByLabel('Passwort').fill('e2e-Passwort-sehr-lang-1');
  await page.getByRole('button', { name: 'Ins Dorf' }).click();
  await expect(page.getByRole('heading', { name: 'Dorfplatz' })).toBeVisible();
}

const ungelesen = async (page: Page, id: string) => ((await (await page.request.get(`/api/chats/${id}`)).json()) as { ungelesen?: boolean }).ungelesen === true;

test('E269: Chat öffnen macht ihn gelesen', async ({ page }) => {
  test.setTimeout(90_000);
  await anmelden(page);
  const r = await page.request.post('/api/aktionen/starten', { headers: { origin: ORIGIN }, data: { id: 'Rathaus/frage-stellen', eingaben: { frage: `Gelesen ${Date.now()}` } } });
  const id = ((await r.json()) as { chatId: string }).chatId;
  await expect.poll(() => ungelesen(page, id), { timeout: 60_000 }).toBe(true);
  await page.goto(`/chats/${id}`);
  await expect.poll(() => ungelesen(page, id), { timeout: 15_000 }).toBe(false);
});

test('E269: Schreibtisch – Aufgabe mit neuer Nachricht rutscht nach oben', async ({ page }, info) => {
  test.setTimeout(120_000);
  await anmelden(page);
  const k = `${info.project.name}${Date.now().toString(36)}`;
  const anlegen = async (text: string) => {
    const r = await page.request.post('/api/schreibtisch', { headers: { origin: ORIGIN }, multipart: { text } });
    expect(r.ok(), await r.text()).toBe(true);
  };
  const aufgaben = async () => (await (await page.request.get('/api/schreibtisch')).json()) as { titel: string; chatId?: string; status: string }[];
  const fertig = (t: string) => expect.poll(async () => (await aufgaben()).find((a) => a.titel.includes(t))?.status, { timeout: 60_000 }).toMatch(/beantwortet|erledigt/);
  await anlegen(`Alt ${k}`);
  await fertig(`Alt ${k}`);
  await anlegen(`Neu ${k}`);
  await fertig(`Neu ${k}`);
  await page.goto('/gebaeude/Rathaus');
  const zeilen = page.locator('.schreibtisch .chatliste li').filter({ hasText: k });
  await expect(zeilen.first()).toContainText(`Neu ${k}`);
  const alt = (await aufgaben()).find((a) => a.titel.includes(`Alt ${k}`))!;
  await page.waitForTimeout(1100);
  const n = await page.request.post(`/api/chats/${alt.chatId}/nachricht`, { headers: { origin: ORIGIN }, data: { text: 'Noch etwas dazu' } });
  expect(n.ok(), await n.text()).toBe(true);
  // ohne Neuladen (Live-Ereignis)
  await expect(zeilen.first()).toContainText(`Alt ${k}`, { timeout: 30_000 });
});
