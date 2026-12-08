import { expect, test, type Page } from '@playwright/test';
import { DORF_STILE, DORF_STIL_NAMEN, type DorfAntwort, type DorfStatus, type DorfStilId } from '@dorf/shared';

/**
 * E270: Dorf-Stile – jeder Stil ändert nur das Aussehen. Je Stil: lädt ohne Fehler, die Funktions-Anker halten
 * (rotes Frist-Dach, Turmuhr, Fensterglas, Klick auf Gebäude), Zeichenaufrufe im Rahmen. Dazu der Umschalter.
 */
const PW = 'e2e-Passwort-sehr-lang-1';
const ORIGIN = `http://127.0.0.1:${process.env.E2E_PORT ?? 3999}`;
test.describe.configure({ timeout: 240_000, retries: process.env.CI ? 1 : 0 });

interface StilTest {
  bildschirmPunkt(art: string, id?: string): { x: number; y: number } | null;
  zustand(id: string): { rot: boolean; blasen: string; rauch: number } | null;
  uhrzeiger(id: string): { stunde: number[]; minute: number[] } | null;
  figurenAnzahl(): number;
  treffer(e: { clientX: number; clientY: number }): { art: string; id?: string } | null;
  blickAuf(x: number, z: number, abstand?: number): void;
  blickWinkel(x: number, z: number, abstand: number, kipp: number, dreh: number): void;
  modellArten(): Record<string, string>;
  stilStand(): { id: string; aufrufe: number; dreiecke: number; fahrzeuge: number; umland: boolean; glas: number; leben: number; bewohner: number };
}
const d = (page: Page) => page.evaluate(() => (window as unknown as { __dorf: StilTest }).__dorf.stilStand());

async function imDorf(page: Page, pfad: string) {
  await page.goto(pfad);
  await page.getByLabel('Passwort').fill(PW);
  await page.getByRole('button', { name: 'Ins Dorf' }).click();
  await expect(page.getByTestId('dorf-leinwand')).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !!(window as unknown as { __dorf?: StilTest }).__dorf?.bildschirmPunkt('gebaeude', 'Rathaus'), null, { timeout: 60_000 });
}

/** Status mit Frist an der Uni, Arbeit in der Bibliothek und zwei Figuren – damit jeder Stil dasselbe zeigen muss */
async function statusMitLeben(page: Page) {
  await page.route('**/api/dorf/status', async (route) => {
    const r = await route.fetch();
    const j = (await r.json()) as DorfStatus;
    const f = (id: string, gebaeude: string, motor: string, ausloeser: string) => ({ laufId: id, chatId: `c${id}`, gebaeude, titel: 'Test', auftrag: 'Test', motor, modell: 'm', stufe: 'mittel', status: 'laeuft', ausloeser, buergermeister: false, erstellt: new Date().toISOString(), token: 0, kostenUsd: 0 });
    (j as unknown as { figuren: unknown[] }).figuren = [f('s1', 'Uni', 'api', 'leif'), f('s2', 'Bibliothek', 'claude-code', 'buergermeister')];
    j.gebaeude.Uni = { ...(j.gebaeude.Uni ?? {}), frist: { titel: 'Abgabe', frist: new Date(Date.now() + 86_400_000).toISOString() } } as DorfStatus['gebaeude'][string];
    await route.fulfill({ response: r, json: j });
  });
}

for (const id of DORF_STILE) {
  test(`Stil ${id}: lädt, Anker halten, Leistung im Rahmen`, async ({ page }, info) => {
    // alle Stile am Desktop; am Handy reichen der klassische und zwei neue (Software-Grafik ist langsam)
    test.skip(info.project.name === 'handy' && !['klassisch', 'mittelalter', 'atlantis'].includes(id), 'am Handy nur drei Stile');
    const fehler: string[] = [];
    page.on('pageerror', (e) => fehler.push(String(e)));
    page.on('console', (m) => {
      if (m.type() === 'error' && !/401|Failed to load resource/.test(m.text())) fehler.push(m.text());
    });
    await statusMitLeben(page);
    await imDorf(page, `/?stil=${id}`);
    await expect.poll(async () => (await d(page)).id, { timeout: 60_000 }).toBe(id);
    const stand = await d(page);
    // Leistung: höchstens das Anderthalbfache des alten klassischen Dorfs bei voller Qualität (660 Aufrufe) + Leben
    expect(stand.aufrufe, 'Zeichenaufrufe').toBeLessThan(1500);
    expect(stand.dreiecke, 'Dreiecke').toBeLessThan(2_500_000);
    expect(stand.glas, 'Fenster aus dem gemeinsamen Glas (leuchten nachts)').toBeGreaterThan(5);
    expect(stand.leben, 'bewegliche Teile').toBeGreaterThan(10);
    if (id !== 'klassisch') expect(stand.umland, 'Wahrzeichen im Umland').toBe(true);
    // Frist färbt das Dach rot, die Uhr-Blase steht
    await expect.poll(() => page.evaluate(() => (window as unknown as { __dorf: StilTest }).__dorf.zustand('Uni')), { timeout: 30_000 }).toMatchObject({ rot: true });
    // Turmuhr: vier Zifferblätter mit Zeigern
    const zeiger = await page.evaluate(() => (window as unknown as { __dorf: StilTest }).__dorf.uhrzeiger('Kirchturm'));
    expect(zeiger?.stunde).toHaveLength(4);
    expect(zeiger?.minute).toHaveLength(4);
    // E284: das Schachhaus hat sein eigenes Modell (nicht das allgemeine Haus)
    expect((await page.evaluate(() => (window as unknown as { __dorf: StilTest }).__dorf.modellArten())).Schachhaus).toBe('schachhaus');
    // Figuren stehen da
    await expect.poll(() => page.evaluate(() => (window as unknown as { __dorf: StilTest }).__dorf.figurenAnzahl())).toBe(2);
    // jedes Gebäude ist anklickbar (steil von oben – sonst verdeckt ein hohes Nachbarhaus die Mitte)
    const dorf = (await (await page.request.get('/api/dorf')).json()) as DorfAntwort;
    for (const [g, p] of Object.entries(dorf.layout.gebaeude)) {
      await page.evaluate(([x, z]) => (window as unknown as { __dorf: StilTest }).__dorf.blickWinkel(x, z, 14, 0.12, 0), [p.x + 2, p.z + 2] as const);
      const t = await page.evaluate((name) => {
        const s = (window as unknown as { __dorf: StilTest }).__dorf;
        const pkt = s.bildschirmPunkt('gebaeude', name);
        return pkt ? s.treffer({ clientX: pkt.x, clientY: pkt.y }) : null;
      }, g);
      expect(t, `Klick auf ${g}`).toMatchObject({ art: 'gebaeude', id: g });
    }
    // echter Klick öffnet die Knöpfe des Gebäudes
    const rh = dorf.layout.gebaeude.Rathaus!;
    await page.evaluate(([x, z]) => (window as unknown as { __dorf: StilTest }).__dorf.blickAuf(x, z, 14), [rh.x + 2, rh.z + 2] as const);
    const pkt = (await page.evaluate(() => (window as unknown as { __dorf: StilTest }).__dorf.bildschirmPunkt('gebaeude', 'Rathaus')))!;
    await page.mouse.click(pkt.x, pkt.y);
    await expect(page.getByRole('button', { name: 'Auswahl aufheben' })).toBeVisible();
    if (info.project.name === 'desktop') await page.screenshot({ path: info.outputPath(`stil-${id}.png`) });
    expect(fehler, fehler.join('\n')).toEqual([]);
  });
}

test('Stil umschalten: Knopf im Dorf und Einstellungen, Wahl bleibt', async ({ page }) => {
  const setzen = (stil: DorfStilId) => page.request.put('/api/aussehen', { headers: { origin: ORIGIN }, data: { dorfStil: stil } });
  await imDorf(page, '/');
  try {
    expect((await d(page)).id).toBe('klassisch');
    await page.getByRole('button', { name: /^Dorf-Stil:/ }).click();
    const wahl = page.getByRole('dialog', { name: 'Dorf-Stil' });
    await expect(wahl.getByRole('button')).toHaveCount(DORF_STILE.length);
    await wahl.getByRole('button', { name: new RegExp(DORF_STIL_NAMEN.mittelalter.name) }).click();
    await expect.poll(async () => (await d(page)).id, { timeout: 60_000 }).toBe('mittelalter');
    await expect(page.getByRole('button', { name: `Dorf-Stil: ${DORF_STIL_NAMEN.mittelalter.name}` })).toBeVisible();
    // gespeichert: nach dem Neuladen weiter Mittelalter, und der Server kennt die Wahl
    expect(((await (await page.request.get('/api/aussehen')).json()) as { dorfStil: string }).dorfStil).toBe('mittelalter');
    await page.reload();
    await page.waitForFunction(() => !!(window as unknown as { __dorf?: StilTest }).__dorf?.bildschirmPunkt('gebaeude', 'Rathaus'), null, { timeout: 60_000 });
    await expect.poll(async () => (await d(page)).id, { timeout: 60_000 }).toBe('mittelalter');
    // Einstellungen → Aussehen: dieselbe Wahl, dort zurück auf Klassisch
    await page.goto('/einstellungen');
    const gruppe = page.getByRole('group', { name: 'Dorf-Stil' });
    await gruppe.scrollIntoViewIfNeeded();
    await expect(gruppe.getByRole('button', { name: new RegExp(DORF_STIL_NAMEN.mittelalter.name) })).toHaveAttribute('aria-pressed', 'true');
    await gruppe.getByRole('button', { name: new RegExp(DORF_STIL_NAMEN.klassisch.name) }).click();
    await expect.poll(async () => ((await (await page.request.get('/api/aussehen')).json()) as { dorfStil: string }).dorfStil).toBe('klassisch');
  } finally {
    await setzen('klassisch');
  }
});
