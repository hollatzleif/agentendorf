import { expect, test, type Page } from '@playwright/test';

/** E258: Zwischenablage – Datei und Chat ablegen, Panel, im Chat „Aus Ablage“ anhängen und senden, Karte hineinziehen */
async function anmelden(page: Page) {
  await page.addInitScript(() => localStorage.setItem('dorf-ansicht', 'liste'));
  await page.goto('/');
  await page.getByLabel('Passwort').fill('e2e-Passwort-sehr-lang-1');
  await page.getByRole('button', { name: 'Ins Dorf' }).click();
  await expect(page.getByTestId('dorf-leinwand').or(page.getByRole('heading', { name: 'Dorfplatz' }))).toBeVisible();
}

test('Zwischenablage: ablegen, Panel, im Chat anhängen (Knopf und Ziehen)', async ({ page }, info) => {
  test.setTimeout(90_000);
  await anmelden(page);
  const origin = new URL(page.url()).origin;
  await page.request.post('/api/ablage/leeren', { headers: { origin }, data: {} });
  const ordner = `E258-${info.project.name}`;
  const datei = `${ordner}/skript-${Date.now()}.md`;
  expect((await page.request.put('/api/vault/datei', { headers: { origin }, data: { pfad: datei, inhalt: '# Skript\n\nKapitel 1', neu: true } })).ok()).toBe(true);
  // Datei in der Bibliothek ablegen
  await page.goto(`/bibliothek?pfad=${encodeURIComponent(datei)}`);
  await page.locator('.pfadleiste').getByTestId('ablegen').click();
  await expect(page.getByRole('status').filter({ hasText: 'liegt in der Ablage' })).toBeVisible();
  // Chat anlegen (Schreibtisch) und ablegen
  await page.goto('/gebaeude/Rathaus');
  const titel = `Ablage-Test ${info.project.name} ${Date.now()}`;
  await page.getByLabel('Neue Aufgabe für den Bürgermeister').fill(titel);
  await page.getByRole('button', { name: 'Auf den Schreibtisch' }).click();
  const zeile = page.locator('.chatliste li', { hasText: titel });
  await expect(zeile.getByRole('link', { name: titel })).toHaveAttribute('href', /\/chats\//);
  await zeile.getByRole('link', { name: titel }).click();
  await expect(page.getByText(/Lauf 1: fertig/)).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Diesen Chat in die Zwischenablage legen' }).click();
  // Panel zeigt beide
  await page.getByTestId('ablage-knopf').click();
  const panel = page.getByRole('dialog', { name: 'Zwischenablage' });
  await expect(panel.getByTestId('ablage-eintrag')).toHaveCount(2);
  await expect(panel).toContainText(titel);
  await expect(panel).toContainText('skript-');
  if (info.project.name === 'desktop') {
    // Karte in den Chat ziehen → Chip über dem Eingabefeld
    await panel.getByTestId('ablage-eintrag').filter({ hasText: 'skript-' }).dragTo(page.locator('section.chat .nachrichten'));
    await expect(page.getByTestId('ablage-chip')).toHaveCount(1);
    await page.getByTestId('ablage-chip').getByRole('button').click();
    await expect(page.getByTestId('ablage-chip')).toHaveCount(0);
  }
  await panel.getByRole('button', { name: 'Schließen' }).click();
  // „Aus Ablage“ → Datei anhängen und senden
  await page.getByTestId('aus-ablage').click();
  await page.getByRole('listbox', { name: 'Aus der Zwischenablage anhängen' }).locator('label', { hasText: /skript-/ }).click();
  await expect(page.getByTestId('ablage-chip')).toHaveCount(1);
  await page.getByPlaceholder('Weiter im Gespräch …').fill('Fass das Skript zusammen');
  const gesendet = page.waitForRequest((r) => r.url().includes('/nachricht') && r.method() === 'POST');
  await page.getByRole('button', { name: 'Senden' }).click();
  const anfrage = await gesendet;
  const blase = page.locator('.nachricht.nutzer', { hasText: 'Fass das Skript zusammen' });
  try {
    await expect(blase.locator('.datei-karte', { hasText: /skript-/ })).toBeVisible({ timeout: 30_000 });
  } catch (e) {
    // Diagnose für die CI: was ging raus, was steht im Chat?
    const chatId = decodeURIComponent(new URL(page.url()).pathname.split('/').pop() ?? '');
    const c = await (await page.request.get(`/api/chats/${chatId}`)).json();
    console.log('DIAGNOSE gesendet', anfrage.postData()?.slice(0, 500), 'antwort', await (await anfrage.response())?.text());
    console.log('DIAGNOSE chat', JSON.stringify({ nachrichten: c.nachrichten?.slice(-3), laeufe: c.laeufe?.slice(-2), wartend: c.wartend }).slice(0, 3000));
    console.log('DIAGNOSE seite', (await page.locator('.nachrichten').innerText()).slice(-800));
    throw e;
  }
  if (info.project.name === 'handy') {
    const breit = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(breit).toBeLessThanOrEqual(1);
  }
});
