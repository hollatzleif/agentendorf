import { expect, test, type Page } from '@playwright/test';
import { appleAn } from './apple-hilfe';

/**
 * E245: Arbeitsanweisungen im Chat ausgeblendet (nur Leifs Eingabe sichtbar, die Anweisung ist zugeklappt) und „Letzte Chats“
 * in der Kopfleiste – Dorf und Apple: beim Überfahren die 5 letzten Chats, Klick springt hinein.
 */
const ORIGIN = `http://127.0.0.1:${process.env.E2E_PORT ?? 3999}`;
const PW = 'e2e-Passwort-sehr-lang-1';

async function anmelden(page: Page) {
  await page.addInitScript(() => localStorage.setItem('dorf-ansicht', 'liste'));
  await page.goto('/');
  await page.getByLabel('Passwort').fill(PW);
  await page.getByRole('button', { name: 'Ins Dorf' }).click();
  await expect(page.getByRole('heading', { name: 'Dorfplatz' })).toBeVisible();
}

async function frageStellen(page: Page, frage: string): Promise<string> {
  const r = await page.request.post('/api/aktionen/starten', { headers: { origin: ORIGIN }, data: { id: 'Rathaus/frage-stellen', eingaben: { frage } } });
  expect(r.ok()).toBe(true);
  return ((await r.json()) as { chatId: string }).chatId;
}

for (const design of ['dorf', 'apple'] as const) {
  test(`E245 ${design}: Arbeitsanweisung ausgeblendet, Letzte Chats springen in den Chat`, async ({ page }, info) => {
    test.setTimeout(90_000);
    if (design === 'apple') await appleAn(page);
    await anmelden(page);
    const kennung = `${design}-${info.project.name}-${Date.now()}`;
    const alt = await frageStellen(page, `Erste Frage ${kennung}`);
    const neu = await frageStellen(page, `Zweite Frage ${kennung}`);

    // Chat: nur die Frage sichtbar, die Anweisung zugeklappt
    await page.goto(`/chats/${neu}`);
    await expect(page.getByText(/Lauf 1: fertig/)).toBeVisible({ timeout: 30_000 });
    const erste = page.locator('.nachricht.nutzer').first();
    await expect(erste.getByTestId('auftrag-anzeige')).toHaveText(`Zweite Frage ${kennung}`);
    const anweisung = erste.getByTestId('arbeitsanweisung');
    await expect(anweisung).not.toHaveAttribute('open', '');
    await expect(anweisung.locator('.nutzer-text, p').first()).toBeHidden();
    await anweisung.locator('summary').click();
    await expect(anweisung).toHaveAttribute('open', '');

    // Letzte Chats: Überfahren zeigt die Liste, Klick auf den älteren Chat springt dorthin
    const letzte = page.getByTestId('letzte-chats').first();
    await expect(letzte).toBeVisible();
    // Desktop: Überfahren öffnet; Handy (Touch): Antippen
    if (info.project.name === 'handy') await letzte.getByRole('button', { name: 'Letzte Chats' }).click();
    else await letzte.getByRole('button', { name: 'Letzte Chats' }).hover();
    const eintraege = page.getByTestId('letzter-chat');
    await expect(eintraege.first()).toBeVisible();
    expect(await eintraege.count()).toBeLessThanOrEqual(8);
    // E275: Titel nie gestaucht/abgeschnitten, Vorschau darunter ohne Überlappung
    const masse = await page.locator('.letzte-chats-eintrag').evaluateAll((els) =>
      els.map((el) => {
        const t = el.querySelector('.letzte-chats-titel')!.getBoundingClientRect();
        const v = el.querySelector('.letzte-chats-vorschau')!.getBoundingClientRect();
        const e = el.getBoundingClientRect();
        const zeile = parseFloat(getComputedStyle(el.querySelector('.letzte-chats-titel')!).lineHeight) || 16;
        return { titel: t.height, zeile, ueberlapp: t.bottom - v.top, unten: v.bottom - e.bottom };
      }),
    );
    for (const m of masse) {
      expect(m.titel).toBeGreaterThanOrEqual(m.zeile - 1);
      expect(m.ueberlapp).toBeLessThanOrEqual(0.5);
      expect(m.unten).toBeLessThanOrEqual(0.5);
    }
    // keine Arbeitsanweisung in der Vorschau
    await expect(page.locator('.letzte-chats-liste')).not.toContainText('So arbeitest du');
    const ziel = eintraege.filter({ hasText: `Erste Frage ${kennung}` });
    await expect(ziel).toHaveCount(1);
    await ziel.click();
    await expect(page).toHaveURL(new RegExp(`/chats/${alt}$`));
    await expect(page.locator('.letzte-chats-liste')).toHaveCount(0);
  });
}

/** E263: alter Chat mit neuer Nachricht rückt nach oben; Suche findet auch Text in Nachrichten (nicht nur im Titel) */
test('E263: Chats nach Aktivität, Suche in Nachrichten', async ({ page }, info) => {
  test.setTimeout(90_000);
  await anmelden(page);
  const kennung = `e263${info.project.name}${Date.now()}`;
  const alt = await frageStellen(page, `Alter Chat ${kennung}`);
  const neu = await frageStellen(page, `Neuer Chat ${kennung}`);
  // erst beide Läufe fertig – sonst kommt die Antwort im neuen Chat nach dem Nachtrag und schiebt ihn wieder nach oben (CI)
  for (const id of [alt, neu]) {
    await expect
      .poll(async () => {
        const c = (await (await page.request.get(`/api/chats/${id}`)).json()) as { laeufe?: { status: string }[] };
        return (c.laeufe ?? []).length > 0 && c.laeufe!.every((l) => ['fertig', 'fehler', 'abgebrochen'].includes(l.status));
      }, { timeout: 30_000 })
      .toBe(true);
  }
  // neue Nachricht in den alten Chat (läuft noch etwas, kommt sie in die Warteschlange – zählt auch als Aktivität)
  const r = await page.request.post(`/api/chats/${alt}/nachricht`, { headers: { origin: ORIGIN }, data: { text: `Nachtrag Zauberwort${kennung}` } });
  expect(r.ok()).toBe(true);

  await page.goto('/gebaeude/Rathaus?reiter=alle-chats');
  const eintraege = page.getByTestId('chat-eintrag');
  await expect(eintraege.first()).toContainText(`Alter Chat ${kennung}`, { timeout: 15_000 });

  await page.getByRole('textbox', { name: 'Chats durchsuchen' }).or(page.getByRole('searchbox', { name: 'Chats durchsuchen' })).first().fill(`Zauberwort${kennung}`);
  await expect(eintraege).toHaveCount(1, { timeout: 10_000 });
  await expect(eintraege.first().getByTestId('chat-treffer')).toContainText(`Zauberwort${kennung}`);
});
