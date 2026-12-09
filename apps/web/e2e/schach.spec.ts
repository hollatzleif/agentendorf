import { expect, test, type Page } from '@playwright/test';
import { appleAn } from './apple-hilfe';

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
  // E283: Gegnerzug klickt, Leifs Matt spielt die Fanfare
  const klaenge = await page.evaluate(() => (globalThis as unknown as { __schachKlang?: string[] }).__schachKlang ?? []);
  expect(klaenge[0]).toBe('zug');
  expect(klaenge.at(-1)).toBe('matt');
  await expect(page.getByTestId('schach-raetsel-weiter')).toBeVisible();
  await expect.poll(async () => Number(await page.getByTestId('schach-raetsel-elo').textContent())).toBeGreaterThan(elo);
});

/** E282: gespeicherte Partie vorlegen (einmal, vor dem ersten Laden) */
async function partieVorlegen(page: Page, startFen: string, id = 'e2e-matt') {
  await page.addInitScript(([fen, id]) => {
    if (sessionStorage.getItem('vorgelegt')) return;
    sessionStorage.setItem('vorgelegt', '1');
    localStorage.setItem(
      'schach-partie',
      JSON.stringify({ id, farbe: 'w', gegnerArt: 'stockfish', gegnerName: 'Stockfish', elo: 1200, maiaElo: 1100, startFen: fen, modus: 'endspiel', zuege: [], ergebnis: '*' }),
    );
  }, [startFen, id] as const);
}

test.describe('E282: wie auf dem Server', () => {
  // Auf dem Server läuft der Service Worker – die anderen Tests sperren ihn. Stockfish kam aus seinem Vorrat ohne #-Anhang
  // und lud deshalb nie: „Die Engine antwortet nicht.“
  test.use({ serviceWorkers: 'allow' });

  test('Stockfish antwortet mit aktivem Service Worker – auch nach einem Absturz des Workers', async ({ page }) => {
    test.setTimeout(120_000);
    await anmelden(page);
    await page.goto('/schach');
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 20_000 }).toBe(true);
    await page.reload();
    await page.getByTestId('schach-start-weiss').click();
    const brett = page.getByTestId('schach-brett');
    await ziehen(page, 'e2', 'e4');
    await expect(brett).toHaveAttribute('data-fen', / w KQkq /, { timeout: 30_000 });
    await expect(page.getByTestId('schach-urteil')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('schach-tipp')).toBeEnabled({ timeout: 30_000 });

    // Worker stirbt → der nächste Auftrag startet einen frischen, der Gegner zieht trotzdem
    await page.evaluate(() => (globalThis as unknown as { __schach: { absturz(): void } }).__schach.absturz());
    await ziehen(page, 'd2', 'd4');
    // die Engine (frisch gestartet) urteilt über d4 – im Lernmodus hält die Partie bei einem Fehler an, sonst zieht der Gegner
    await expect(page.getByTestId('schach-zugliste')).toContainText('d4');
    await expect(page.getByTestId('schach-urteil').filter({ hasText: 'd4' }).or(page.getByTestId('schach-lernmodus'))).toBeVisible({ timeout: 30_000 });
    if (await page.getByTestId('schach-urteil').filter({ hasText: 'd4' }).isVisible()) await expect(brett).toHaveAttribute('data-fen', / w /, { timeout: 30_000 });
    await expect(page.getByTestId('schach-spielfehler')).toHaveCount(0);
  });
});

test('Matt beendet die Partie auch, wenn die Engine ausfällt; „Nochmal versuchen“ erscheint', async ({ page }) => {
  test.setTimeout(90_000);
  // Engine fällt beim Laden aus (wie ein abgestürzter Worker): Worker meldet sofort einen Fehler
  await page.addInitScript(() => {
    (globalThis as unknown as { Worker: unknown }).Worker = class extends EventTarget {
      onerror: ((e: ErrorEvent) => void) | null = null;
      onmessage: unknown = null;
      onmessageerror: unknown = null;
      constructor() {
        super();
        setTimeout(() => this.onerror?.(new ErrorEvent('error', { message: 'kaputt (Test)' })), 20);
      }
      postMessage() {}
      terminate() {}
    };
  });
  await partieVorlegen(page, '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1');
  await anmelden(page);
  await page.goto('/schach');
  const brett = page.getByTestId('schach-brett');
  await expect(brett).toHaveAttribute('data-fen', /^6k1\/5ppp/);
  // die Engine kann nicht laden → sofortige Meldung mit Knopf (vorher 30 s Stille)
  await expect(page.getByTestId('schach-spielfehler')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('schach-nochmal-versuchen')).toBeVisible();
  await ziehen(page, 'a1', 'a8');
  await expect(page.getByTestId('schach-ende')).toContainText('Gewonnen', { timeout: 20_000 });
  await expect(page.getByTestId('schach-ende')).toContainText('Matt');
  // E283: Matt-Fanfare statt zusätzlichem Ende-Ton
  expect(await page.evaluate(() => (globalThis as unknown as { __schachKlang?: string[] }).__schachKlang)).toEqual(['matt']);
});

test('E288 Spielbericht: beide Seiten bewertet, Tasten, Nochmal versuchen, gespeichert, im Reiter Partien wieder da', async ({ page }) => {
  test.setTimeout(180_000);
  // Weiß hat Matt in 1 (Dg8#) – Leif schlägt stattdessen b7 (Dame weg, Kxb7 ist Schwarz' einziger Zug)
  await partieVorlegen(page, 'k7/pp6/8/8/8/1Q6/8/4K3 w - - 0 1', 'e2e-bericht');
  await anmelden(page);
  await page.goto('/schach');
  const brett = page.getByTestId('schach-brett');
  await expect(brett).toHaveAttribute('data-fen', /^k7\/pp6/);
  await ziehen(page, 'b3', 'b7');
  // Lernmodus fragt nach dem Patzer – weiterspielen; Schwarz schlägt die Dame
  const lern = page.getByTestId('schach-lernmodus');
  await expect(lern.or(brett.and(page.locator('[data-fen^="8/pk6"]')))).toBeVisible({ timeout: 30_000 });
  if (await lern.isVisible()) await lern.getByRole('button', { name: 'Weiterspielen' }).click();
  await expect(brett).toHaveAttribute('data-fen', /^8\/pk6\//, { timeout: 30_000 });
  await page.getByRole('button', { name: /Aufgeben/ }).click();

  // Bericht startet von selbst und füllt sich
  const ende = page.getByTestId('schach-ende');
  await expect(ende).toContainText('aufgegeben');
  await expect(page.getByTestId('schach-bericht-kopf')).toBeVisible({ timeout: 90_000 });
  await expect(ende).toContainText(/Gespeichert: Schachhaus\/partien\/.+\.pgn/, { timeout: 15_000 });
  await expect(page.getByTestId('schach-zugliste').locator('.schach-zug.klasse-patzer')).toHaveCount(1);
  await expect(page.getByTestId('schach-zugliste').locator('.klasse-bester, .klasse-stark')).not.toHaveCount(0);

  // Tasten über das Befehlsregister: Pos1, → = Leifs Zug
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  const karte = page.getByTestId('schach-bericht-zug');
  await expect(karte).toContainText('Patzer');
  await expect(page.getByTestId('schach-bericht-text')).toContainText(/Dg8/);
  await page.getByTestId('schach-variante-zeigen').click();
  await expect(page.getByTestId('schach-variante')).toContainText('Dg8');
  await page.getByRole('button', { name: 'Zurück zur Partie' }).click();

  // Nochmal versuchen: Brett springt auf die Stellung davor, der Mattzug ist richtig
  await page.getByTestId('schach-bericht-nochmal').click();
  await expect(brett).toHaveAttribute('data-fen', /^k7\/pp6\/8\/8\/8\/1Q6/);
  await ziehen(page, 'b3', 'g8');
  await expect(page.getByTestId('schach-versuch')).toContainText(/richtig/, { timeout: 30_000 });

  // gespeichert: der Reiter Partien zeigt denselben Bericht ohne neue Analyse
  await page.goto('/schach?ansicht=partien&partie=e2e-bericht');
  const rb = page.getByTestId('schach-rueckblick');
  await expect(rb.getByTestId('schach-bericht-kopf')).toBeVisible();
  await expect(rb.getByTestId('schach-bericht-starten')).toHaveCount(0);
  await expect(rb.locator('.schach-zugliste .schach-zug.klasse-patzer')).toHaveCount(1);

  // Apple-Design: derselbe Bericht, Abzeichen und Tabelle sichtbar
  await appleAn(page);
  await page.goto('/schach?ansicht=partien&partie=e2e-bericht');
  await expect(page.locator('html')).toHaveAttribute('data-design', 'apple');
  await expect(page.getByTestId('schach-rueckblick').getByTestId('schach-bericht-kopf')).toBeVisible();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('schach-bericht-zug')).toContainText('Patzer');
});

test('Töne lassen sich je Gerät ausschalten', async ({ page }) => {
  await anmelden(page);
  await page.goto('/schach');
  const schalter = page.getByTestId('schach-ton');
  await expect(schalter).toBeChecked();
  await schalter.uncheck();
  expect(await page.evaluate(() => localStorage.getItem('schach-ton'))).toBe('aus');
  await page.reload();
  await expect(page.getByTestId('schach-ton')).not.toBeChecked();
  await page.getByTestId('schach-ton').check();
  expect(await page.evaluate(() => localStorage.getItem('schach-ton'))).toBe('an');
});

test('Brett größer ziehen bleibt nach dem Neuladen; Endspiel-Karten im Apple-Design umbrechen sauber', async ({ page }, info) => {
  test.skip(info.project.name === 'handy', 'Griff nur am Desktop');
  await page.setViewportSize({ width: 1600, height: 1000 });
  await appleAn(page, { dunkel: false });
  await anmelden(page);
  await page.goto('/schach?ansicht=endspiele');
  const karten = page.locator('button.schach-endspiel');
  await expect(karten.first()).toBeVisible();
  const boxen = await karten.evaluateAll((l) =>
    l.map((e) => {
      const r = e.getBoundingClientRect();
      const inhalt = [...e.children].every((k) => {
        const c = k.getBoundingClientRect();
        return c.left >= r.left - 1 && c.right <= r.right + 1 && c.bottom <= r.bottom + 1 && c.top >= r.top - 1;
      });
      return { l: r.left, t: r.top, r: r.right, b: r.bottom, inhalt };
    }),
  );
  expect(boxen.every((b) => b.inhalt)).toBe(true);
  for (let i = 0; i < boxen.length; i++)
    for (let j = i + 1; j < boxen.length; j++) {
      const a = boxen[i]!;
      const b = boxen[j]!;
      expect(a.r <= b.l + 1 || b.r <= a.l + 1 || a.b <= b.t + 1 || b.b <= a.t + 1).toBe(true);
    }

  await page.goto('/schach');
  await page.getByTestId('schach-start-weiss').click();
  const brett = page.getByTestId('schach-brett');
  const vorher = (await brett.boundingBox())!.width;
  expect(vorher).toBeGreaterThan(560); // Standard füllt jetzt die Höhe
  const g = (await page.getByTestId('schach-griff').boundingBox())!;
  await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
  await page.mouse.down();
  await page.mouse.move(g.x - 200, g.y + g.height / 2, { steps: 5 });
  await page.mouse.up();
  const kleiner = (await brett.boundingBox())!.width;
  expect(kleiner).toBeLessThan(vorher - 150);
  await page.reload();
  await expect(brett).toBeVisible();
  expect(Math.abs((await brett.boundingBox())!.width - kleiner)).toBeLessThan(4);
  // Doppelklick = Standard
  await page.getByTestId('schach-griff').dblclick();
  await expect.poll(async () => (await brett.boundingBox())!.width).toBeGreaterThan(560);
});
