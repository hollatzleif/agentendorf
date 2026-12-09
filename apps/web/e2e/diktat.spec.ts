import { expect, test, type Page } from '@playwright/test';
import { appleAn } from './apple-hilfe';

/**
 * E289: Diktieren in Chat, Schreibtisch und Eingang – Chromium liefert ein künstliches Mikrofon (Piepton), die App
 * nimmt auf, rechnet in WAV um und schickt es an /api/sprache (hier abgefangen: im e2e-Server gibt es keinen Rechenraum).
 * Der Text landet zum Prüfen im Feld, gesendet wird nichts.
 */
const ORIGIN = `http://127.0.0.1:${process.env.E2E_PORT ?? 3999}`;
const chromiumPfad = process.env.PW_CHROMIUM ?? (process.env.CI ? undefined : '/opt/pw-browsers/chromium');
test.use({
  permissions: ['microphone'],
  launchOptions: {
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    ...(chromiumPfad ? { executablePath: chromiumPfad } : {}),
  },
});

async function anmelden(page: Page) {
  await page.addInitScript(() => localStorage.setItem('dorf-ansicht', 'liste'));
  await page.goto('/');
  await page.getByLabel('Passwort').fill('e2e-Passwort-sehr-lang-1');
  await page.getByRole('button', { name: 'Ins Dorf' }).click();
  await expect(page.getByRole('heading', { name: 'Dorfplatz' })).toBeVisible();
}

/** fängt /api/sprache ab, prüft die WAV und antwortet mit `text` */
async function spracheAbfangen(page: Page, text: string) {
  const empfangen: { kopf: string; rate: number; kanaele: number; bytes: number }[] = [];
  await page.route('**/api/sprache', async (route) => {
    const b = route.request().postDataBuffer()!;
    empfangen.push({ kopf: b.toString('ascii', 0, 4) + b.toString('ascii', 8, 12), rate: b.readUInt32LE(24), kanaele: b.readUInt16LE(22), bytes: b.length });
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ text }) });
  });
  return empfangen;
}

async function diktieren(page: Page, bereich: ReturnType<Page['locator']>) {
  await bereich.getByTestId('diktat-knopf').click();
  await expect(bereich.getByTestId('diktat-laeuft')).toBeVisible();
  await page.waitForTimeout(1600);
  await bereich.getByTestId('diktat-laeuft').click();
  await expect(bereich.getByTestId('diktat-knopf')).toBeEnabled({ timeout: 15_000 });
}

for (const design of ['dorf', 'apple'] as const) {
  test(`E289 ${design}: Diktat im Schreibtisch und im Chat landet im Feld`, async ({ page }, info) => {
    test.setTimeout(90_000);
    if (design === 'apple') await appleAn(page);
    await anmelden(page);
    const empfangen = await spracheAbfangen(page, 'Bitte frag Anna wegen Freitag');

    // Schreibtisch: an vorhandenen Text anhängen, nichts gesendet
    await page.goto('/gebaeude/Rathaus');
    const feld = page.getByLabel('Neue Aufgabe für den Bürgermeister');
    await feld.fill('Kurz:');
    const form = page.locator('form').filter({ has: feld });
    await diktieren(page, form);
    await expect(feld).toHaveValue('Kurz: Bitte frag Anna wegen Freitag');
    expect(empfangen).toHaveLength(1);
    expect(empfangen[0]).toMatchObject({ kopf: 'RIFFWAVE', rate: 16000, kanaele: 1 });
    expect(empfangen[0]!.bytes).toBeGreaterThan(44 + 16000); // > 0,5 s Ton

    // Chat: Diktat im leeren Feld, Verwerfen schickt nichts
    const r = await page.request.post('/api/aktionen/starten', { headers: { origin: ORIGIN }, data: { id: 'Rathaus/frage-stellen', eingaben: { frage: `Diktat ${design} ${info.project.name}` } } });
    const { chatId } = (await r.json()) as { chatId: string };
    await page.goto(`/chats/${chatId}`);
    const eingabe = page.locator('form.chat-eingabe');
    await eingabe.getByTestId('diktat-knopf').click();
    await eingabe.getByRole('button', { name: 'Aufnahme verwerfen' }).click();
    await expect(eingabe.getByTestId('diktat-knopf')).toBeVisible();
    await page.waitForTimeout(500);
    expect(empfangen).toHaveLength(1);
    await diktieren(page, eingabe);
    await expect(eingabe.locator('textarea')).toHaveValue('Bitte frag Anna wegen Freitag');
    expect(empfangen).toHaveLength(2);
    // Knopf sitzt sichtbar in der Leiste (Apple: rund neben Senden)
    const k = (await eingabe.getByTestId('diktat-knopf').boundingBox())!;
    const t = (await eingabe.locator('textarea').boundingBox())!;
    expect(k.width).toBeGreaterThan(20);
    if (design === 'apple') expect(Math.abs(k.y + k.height / 2 - (t.y + t.height - 19))).toBeLessThan(12);
  });
}

test('E289: Diktat im Eingang, Fehler des Servers sichtbar', async ({ page }, info) => {
  test.setTimeout(60_000);
  await anmelden(page);
  await page.route('**/api/sprache', (route) =>
    route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ fehler: 'Die Spracherkennung ist gerade nicht verfügbar (Rechenraum fehlt).' }) }),
  );
  await page.goto('/heute');
  await page.getByRole('button', { name: 'Eingang öffnen' }).first().click();
  const f = page.getByTestId('eingang');
  await diktieren(page, f);
  await expect(f.getByTestId('eingang-hinweis')).toContainText('Rechenraum fehlt');

  await page.unroute('**/api/sprache');
  await spracheAbfangen(page, 'Zahnpasta kaufen');
  await diktieren(page, f);
  await expect(f.getByLabel('Text')).toHaveValue('Zahnpasta kaufen');
  await expect(f.getByRole('radio', { name: /To-do/ })).toHaveAttribute('aria-checked', 'true');
  void info;
});
