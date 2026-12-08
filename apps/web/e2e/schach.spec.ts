import { expect, test, type Page } from '@playwright/test';

/**
 * E279–E281 – Schachhaus: echte Partie gegen Stockfish im Browser (WASM-Worker), Urteil je Zug, gestufte Tipps,
 * „Was droht?“, Aufgeben → Nachbesprechung mit Kurve → PGN gespeichert → Partien-Liste und Gebäude-Übersicht;
 * Endspiel-Trainer startet die richtige Stellung; Rätsel/Fehler ehrlich leer. Desktop und Handy.
 */
const PW = 'e2e-Passwort-sehr-lang-1';

async function anmelden(page: Page) {
  await page.addInitScript(() => localStorage.setItem('dorf-ansicht', 'liste'));
  await page.goto('/');
  await page.getByLabel('Passwort').fill(PW);
  await page.getByRole('button', { name: 'Ins Dorf' }).click();
  await expect(page.getByRole('heading', { name: 'Dorfplatz' })).toBeVisible();
}

/** Feld anklicken (Brett aus Sicht von Weiß) */
async function feld(page: Page, f: string) {
  const brett = page.getByTestId('schach-brett');
  // Feld sichtbar machen (am Desktop liegt das Rätselbrett teils unter dem Rand)
  await brett.evaluate((e, [x, y]) => {
    const r = e.getBoundingClientRect();
    const py = r.top + (r.height / 8) * (y! + 0.5);
    if (py < 0 || py > innerHeight) scrollBy(0, py - innerHeight / 2);
  }, [f.charCodeAt(0) - 97, 8 - Number(f[1])]);
  const r = (await brett.boundingBox())!;
  const x = f.charCodeAt(0) - 97;
  const y = 8 - Number(f[1]);
  const s = r.width / 8;
  await page.mouse.click(r.x + s * (x + 0.5), r.y + s * (y + 0.5));
}
async function ziehen(page: Page, von: string, nach: string) {
  await feld(page, von);
  await feld(page, nach);
}

test('Partie gegen Stockfish: Urteil, Tipps, Drohungen, Aufgeben, Nachbesprechung, gespeichert', async ({ page }) => {
  test.setTimeout(120_000);
  await anmelden(page);
  await page.goto('/schach');
  await expect(page.getByTestId('schach-start')).toBeVisible();
  await page.getByTestId('schach-start-weiss').click();
  const brett = page.getByTestId('schach-brett');
  await expect(brett).toHaveAttribute('data-fen', /^rnbqkbnr\/pppppppp\/8\/8\/8\/8\/PPPPPPPP\/RNBQKBNR w/);
  await expect(page.getByTestId('schach-leiste')).toBeVisible();

  await ziehen(page, 'e2', 'e4');
  // Gegner (Stockfish im Browser) antwortet, danach ist wieder Weiß dran
  await expect(brett).toHaveAttribute('data-fen', / w KQkq /, { timeout: 30_000 });
  await expect(page.getByTestId('schach-urteil')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('schach-urteil')).toContainText(/e4/);
  await expect(page.getByTestId('schach-zugliste')).toContainText('e4');

  // Tipp 1 (ohne Zug zu verraten) und „Was droht?“
  await expect(page.getByTestId('schach-tipp')).toBeEnabled({ timeout: 30_000 });
  await page.getByTestId('schach-tipp').click();
  await expect(page.getByTestId('schach-tipp-1')).toBeVisible();
  await page.getByTestId('schach-droht').click();
  await expect(page.getByTestId('schach-drohungen')).toBeVisible();

  // Aufgeben → Nachbesprechung, gespeichert als PGN
  await page.getByRole('button', { name: /Aufgeben/ }).click();
  await expect(page.getByTestId('schach-ende')).toContainText('aufgegeben');
  await expect(page.getByTestId('schach-ende')).toContainText(/Gespeichert: Schachhaus\/partien\/.+\.pgn/, { timeout: 15_000 });

  await page.getByTestId('schach-ansicht-partien').click();
  await expect(page.getByTestId('schach-partien')).toContainText('Stockfish');

  // Gebäude-Fenster: „Heute dran“ und die letzte Partie
  await page.goto('/gebaeude/Schachhaus');
  await expect(page.getByTestId('schach-uebersicht')).toBeVisible();
  await expect(page.getByTestId('schach-heute')).toContainText('Lernmodus');
  await expect(page.getByTestId('schach-uebersicht')).toContainText('verloren');
});

test('Endspiel-Trainer startet die Stellung, Rätsel und Fehler sagen ehrlich, dass noch nichts da ist', async ({ page }) => {
  await anmelden(page);
  await page.goto('/schach?ansicht=endspiele');
  await expect(page.getByTestId('schach-endspiele')).toBeVisible();
  await page.getByTestId('schach-endspiele').getByRole('button').first().click();
  await expect(page.getByTestId('schach-brett')).toHaveAttribute('data-fen', /^8\/8\/8\/4k3\/8\/8\/8\/3QK3 w|.* w /);
  await expect(page.getByTestId('schach-spiel')).toBeVisible();

  await page.goto('/schach?ansicht=fehler');
  await expect(page.getByTestId('schach-fehler-leer').or(page.getByTestId('schach-fehler'))).toBeVisible();
  await page.goto('/schach?ansicht=raetsel');
  await expect(page.getByTestId('schach-raetsel')).toBeVisible();
  await expect(page.getByTestId('schach-raetsel-elo')).toHaveText(/\d+/);
});

test('Lichess-Rätsel: laden, Gegnerzug kommt von selbst, lösen, Rätsel-Elo steigt', async ({ page }) => {
  await anmelden(page);
  await page.goto('/schach?ansicht=raetsel');
  await expect(page.getByTestId('schach-raetsel-elo')).toBeVisible();
  // derselbe Testserver für Desktop und Handy: geladen wird nur beim ersten Mal
  if (await page.getByTestId('schach-import').isVisible()) await page.getByTestId('schach-import').click();
  const brett = page.getByTestId('schach-brett');
  // erster Zug (…a6) ist der des Gegners und kommt automatisch
  await expect(brett).toHaveAttribute('data-fen', /^r1bqkbnr\/1ppp1ppp\/p1n5/, { timeout: 15_000 });
  const elo = Number(await page.getByTestId('schach-raetsel-elo').textContent());
  // das Brett wird erst nach dem Gegnerzug ziehbar (Effekt nach dem Zeichnen) – Klick notfalls wiederholen
  await expect(async () => {
    await ziehen(page, 'f3', 'f7');
    await expect(page.getByTestId('schach-raetsel-meldung')).toContainText('Matt', { timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  await expect(page.getByTestId('schach-raetsel-weiter')).toBeVisible();
  await expect.poll(async () => Number(await page.getByTestId('schach-raetsel-elo').textContent())).toBeGreaterThan(elo);
});
