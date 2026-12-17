import { expect, test, type Page } from '@playwright/test';
import { appleAn } from './apple-hilfe';

/**
 * E296: Edge-Fenster mit Edgar – quer (Status | Chat | Bühne) und hochkant (Status, Bühne, Chat untereinander), in
 * beiden Looks. Edgar (Attrappe) zeigt eine Tafel, die Karte steht klein im Chat und groß auf der Bühne; Schnellknöpfe
 * zeigen ohne Edgar. Der Knopf „Edge-Fenster“ gibt es nur am PC. Mit E2E_BILDER=<ordner> legt der Test Fotos ab.
 */
async function anmelden(page: Page) {
  await page.addInitScript(() => localStorage.setItem('dorf-ansicht', 'liste'));
  await page.goto('/');
  await page.getByLabel('Passwort').fill('e2e-Passwort-sehr-lang-1');
  await page.getByRole('button', { name: 'Ins Dorf' }).click();
  await expect(page.getByRole('heading', { name: 'Dorfplatz' }).or(page.getByTestId('dorf-leinwand'))).toBeVisible();
}

async function foto(page: Page, name: string) {
  if (process.env.E2E_BILDER) await page.screenshot({ path: `${process.env.E2E_BILDER}/${name}.png` });
}

const box = async (page: Page, id: string) => (await page.getByTestId(id).boundingBox())!;

test('E296: Knopf „Edge-Fenster“ nur am PC', async ({ page }, info) => {
  await anmelden(page);
  if (info.project.name === 'handy') await expect(page.getByTestId('edge-knopf')).toHaveCount(0);
  else await expect(page.getByTestId('edge-knopf').first()).toBeVisible();
});

// E308: Leif fand Edgar nicht – der Knopf trägt jetzt die Aufschrift „Edgar“ (beide Looks), die Einstellungen haben einen
// eigenen Kasten mit den Schritten, und der Code steht dort, wo er geholt wurde.
for (const design of ['dorf', 'apple'] as const) {
  test(`E308 ${design}: Edgar ist zu finden – Knopf mit Aufschrift, Einstellungen „Edgar & Geräte“`, async ({ page }, info) => {
    if (design === 'apple') await appleAn(page);
    await anmelden(page);
    if (info.project.name !== 'handy') {
      const knopf = page.getByRole('button', { name: 'Edgar öffnen' }).first();
      await expect(knopf).toBeVisible();
      await expect(knopf).toContainText('Edgar');
      // die Aufschrift liegt im Knopf und wird nicht abgeschnitten
      const k = (await knopf.boundingBox())!;
      const t = (await knopf.locator('.edge-knopf-text').boundingBox())!;
      expect(t.x).toBeGreaterThanOrEqual(k.x - 0.5);
      expect(t.x + t.width).toBeLessThanOrEqual(k.x + k.width + 0.5);
    }
    await page.goto('/einstellungen?bereich=geraete');
    const kasten = page.locator('#edgar');
    // im Apple-Look ersetzt der Bereichstitel die erste Überschrift; „Geräte“ darunter bleibt sichtbar
    if (design === 'dorf') await expect(kasten.getByRole('heading', { name: 'Edgar' })).toBeVisible();
    else await expect(page.getByRole('heading', { name: 'Edgar & Geräte' })).toBeVisible();
    await expect(page.locator('#geraete').getByRole('heading', { name: 'Geräte' })).toBeVisible();
    await expect(kasten).toContainText('Rathaus/edgar/personality.md');
    await expect(kasten).toContainText('irm https://claude.ai/install.ps1 | iex');
    await kasten.getByRole('button', { name: 'Code holen' }).click();
    await expect(kasten.getByLabel('Kopplungscode')).toHaveText(/^\s*\d{6}\s*$/);
    await expect(page.locator('#geraete').getByLabel('Kopplungscode')).toHaveCount(0);
    await expect(kasten.getByRole('button', { name: 'Edgar öffnen' })).toHaveCount(info.project.name === 'handy' ? 0 : 1);
    // der Link führt zu den Programmen
    await kasten.getByRole('link', { name: 'Programme für Mac und Windows' }).click();
    await expect(page).toHaveURL(/bereich=programme/);
  });
}

// E308: Leifs Edge bei wenig Höhe (~1300×300): ein langer Termin verbreiterte die Status-Spalte (Text links abgeschnitten,
// Rollbalken) und das ⋯-Menü wurde von der Spalte abgeschnitten.
for (const design of ['dorf', 'apple'] as const) {
  test(`E308 ${design}: Status-Spalte bei wenig Höhe – langer Termin mit „…“, Menü ganz sichtbar`, async ({ page }, info) => {
    test.skip(info.project.name === 'handy', 'Das Edge-Fenster gibt es nur am PC');
    if (design === 'apple') await appleAn(page);
    const start = new Date(Date.now() + 3600_000).toISOString();
    const ende = new Date(Date.now() + 2 * 3600_000).toISOString();
    await page.route(/\/api\/kalender\?/, (r) =>
      r.fulfill({ json: { modus: 'google', kalender: [], termine: [{ id: 't1', kalenderId: 'k', titel: 'Prüfung: AI UE – Quiz Topic 04 (Einheit 8/11, DL-Gruppe 344.108)', start, ende, ganztags: false }] } }),
    );
    await page.setViewportSize({ width: 1301, height: 296 });
    await anmelden(page);
    await page.goto('/edge');
    const status = page.getByTestId('edge-status');
    const chip = page.getByTestId('edge-status-termin');
    await expect(chip).toBeVisible();
    // die Spalte rollt nicht seitwärts, der Termin passt hinein und beginnt am linken Rand
    expect(await status.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
    const s = (await status.boundingBox())!;
    const c = (await chip.boundingBox())!;
    expect(c.x).toBeGreaterThanOrEqual(s.x);
    expect(c.x + c.width).toBeLessThanOrEqual(s.x + s.width + 0.5);
    const text = chip.locator('.edge-chip-text');
    expect(await text.evaluate((e) => getComputedStyle(e).textOverflow)).toBe('ellipsis');
    expect(await text.evaluate((e) => e.getBoundingClientRect().left - (e.parentElement as HTMLElement).getBoundingClientRect().left)).toBeGreaterThan(0);
    // das Menü steht ganz im Fenster und lässt sich bedienen
    await status.getByRole('button', { name: 'Menü' }).click();
    const menue = page.getByRole('menu');
    await expect(menue.getByRole('menuitem', { name: 'Chat im Hauptfenster' })).toBeVisible();
    const m = (await menue.boundingBox())!;
    expect(m.x).toBeGreaterThanOrEqual(0);
    expect(m.y).toBeGreaterThanOrEqual(0);
    expect(m.x + m.width).toBeLessThanOrEqual(1301);
    expect(m.y + m.height).toBeLessThanOrEqual(296);
    // Klick auf den Menüpunkt landet wirklich dort (nichts liegt darüber)
    const mitte = await menue.getByRole('menuitem', { name: 'Neu anfangen' }).evaluate((e) => {
      const r = e.getBoundingClientRect();
      return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.textContent?.trim();
    });
    expect(mitte).toBe('Neu anfangen');
    await foto(page, `e308-edge-klein-${design}`);
    await page.keyboard.press('Escape');
    await expect(menue).toHaveCount(0);
  });
}

for (const design of ['dorf', 'apple'] as const) {
  for (const lage of ['quer', 'hochkant'] as const) {
    test(`E296 ${design} ${lage}: Edgar zeigt eine Tafel auf der Bühne`, async ({ page }, info) => {
      test.skip(info.project.name === 'handy', 'Das Edge-Fenster gibt es nur am PC');
      test.setTimeout(90_000);
      if (design === 'apple') await appleAn(page);
      await page.setViewportSize(lage === 'quer' ? { width: 1600, height: 450 } : { width: 450, height: 1600 });
      await anmelden(page);
      await page.goto('/edge');
      const fenster = page.getByTestId('edge-fenster');
      await expect(fenster).toHaveAttribute('data-lage', lage);
      // keine Kopfleiste/Navigation des Dorfs
      await expect(page.locator('header.kopf, .a-tableiste, .a-seitenleiste')).toHaveCount(0);

      const merke = `Tafel-${design}-${lage}-${Date.now()}`;
      const zeigen = JSON.stringify({ titel: merke, art: 'tafel', text: `## ${merke}\n\nDrei Punkte: $a^2+b^2=c^2$` });
      await page.getByTestId('edge-feld').fill(`Zeig mir das bitte <<werkzeug zeigen ${zeigen}>>`);
      await page.getByTestId('edge-feld').press('Enter');
      await expect(page.getByTestId('edge-frage').last()).toContainText('Zeig mir das bitte');

      // Karte klein im Chat, groß auf der Bühne (live über edge.geaendert)
      const buehne = page.getByTestId('edge-buehne');
      const kopf = buehne.locator('.edge-buehne-kopf h2');
      await expect(kopf).toHaveText(merke, { timeout: 30_000 });
      await expect(buehne.locator('.katex').first()).toBeVisible();
      const klein = page.getByTestId('edge-karte-klein').filter({ hasText: merke });
      await expect(klein).toBeVisible();
      await expect(page.getByTestId('edge-denkt')).toHaveCount(0, { timeout: 30_000 });

      // Anordnung
      const st = await box(page, 'edge-status');
      const b = await box(page, 'edge-buehne');
      const v = await box(page, 'edge-verlauf');
      const vp = page.viewportSize()!;
      if (lage === 'quer') {
        expect(st.x + st.width).toBeLessThanOrEqual(v.x + 1);
        expect(v.x + v.width).toBeLessThanOrEqual(b.x + 1);
        expect(b.width).toBeGreaterThan(vp.width * 0.4);
      } else {
        expect(st.y + st.height).toBeLessThanOrEqual(b.y + 1);
        expect(b.y + b.height).toBeLessThanOrEqual(v.y + 1);
        expect(b.height).toBeGreaterThan(vp.height * 0.3);
      }
      // nichts läuft aus dem Fenster
      const breite = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight]);
      expect(breite[0]).toBeLessThanOrEqual(vp.width);
      expect(breite[1]).toBeLessThanOrEqual(vp.height);
      // die Eingabe liegt unten im Chat und ist sichtbar
      await expect(page.getByTestId('edge-feld')).toBeInViewport();
      await foto(page, `e296-${design}-${lage}-tafel`);

      // Schnellknopf: To-dos ohne Edgar
      await page.getByTestId('edge-schnell-todos').click();
      await expect(kopf).toHaveText('To-dos');
      // ältere Karte wieder groß
      await klein.click();
      await expect(kopf).toHaveText(merke);
      // Bühne leeren
      await buehne.getByRole('button', { name: 'Bühne leeren' }).click();
      await expect(buehne).toContainText('dir Dinge');

      // Diagramm
      const dia = JSON.stringify({ titel: `Fokus ${lage}`, art: 'diagramm', form: 'balken', einheit: 'min', reihen: [{ name: 'Fokus', werte: [{ x: 'Mo', y: 50 }, { x: 'Di', y: 75 }, { x: 'Mi', y: 20 }] }, { name: 'Ziel', werte: [{ x: 'Mo', y: 60 }, { x: 'Di', y: 60 }, { x: 'Mi', y: 60 }] }] });
      await page.getByTestId('edge-feld').fill(`<<werkzeug zeigen ${dia}>>`);
      await page.getByTestId('edge-feld').press('Enter');
      await expect(buehne.getByRole('heading', { name: `Fokus ${lage}` })).toBeVisible({ timeout: 30_000 });
      await expect(buehne.locator('.edge-diagramm rect')).toHaveCount(6);
      await expect(buehne.locator('.edge-legende')).toContainText('Ziel');
      await foto(page, `e296-${design}-${lage}-diagramm`);
    });
  }
}
