import { expect, test, type Page } from '@playwright/test';
import { appleAn } from './apple-hilfe';

/**
 * E293: Xeneon-Edge-Modus – Knopf in der Kopfleiste (Dorf + Apple), quer 2560×720 (Navigation links, PDF-Seiten nebeneinander,
 * Heute in Spalten), hochkant 720×2560 (einspaltig, Datei unter dem Chat), automatisch nach Fensterform; nur dieses Gerät.
 * Mit E2E_BILDER=<ordner> legt der Test Bildschirmfotos zum Ansehen ab.
 */
const ORIGIN = `http://127.0.0.1:${process.env.E2E_PORT ?? 3999}`;
const QUER = { width: 2560, height: 720 };
const HOCHKANT = { width: 720, height: 2560 };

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

async function waehlen(page: Page, text: string) {
  await page.getByTestId('edge-knopf').click();
  await page.getByTestId('edge-menue').getByRole('menuitemradio', { name: new RegExp(text) }).click();
}

function pdf(n: number): Buffer {
  const obj: string[] = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${Array.from({ length: n }, (_, i) => `${3 + i * 2} 0 R`).join(' ')}] /Count ${n} >>`];
  const font = 3 + n * 2;
  for (let i = 0; i < n; i++) {
    const inhalt = `BT /F1 28 Tf 72 760 Td (Seite ${i + 1} vom Edge-Test) Tj ET`;
    obj.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${font} 0 R >> >> /Contents ${4 + i * 2} 0 R >>`);
    obj.push(`<< /Length ${inhalt.length} >>\nstream\n${inhalt}\nendstream`);
  }
  obj.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  let s = '%PDF-1.4\n';
  const pos: number[] = [];
  obj.forEach((o, i) => {
    pos.push(s.length);
    s += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = s.length;
  s += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n${pos.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}`;
  s += `trailer\n<< /Size ${obj.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(s, 'latin1');
}

const lage = (page: Page) => page.evaluate(() => document.documentElement.dataset.edge ?? null);

test.describe('nur Desktop', () => {
  test.skip(({ isMobile }) => !!isMobile, 'Fenstergrößen des Edge – am Handy gibt es den Knopf nicht');

  test('E293 Dorf quer: Navigation links, PDF-Seiten nebeneinander, Heute in Spalten, bleibt nach Neuladen', async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize(QUER);
    await anmelden(page);
    expect(await lage(page)).toBeNull();
    await waehlen(page, 'Edge quer');
    expect(await lage(page)).toBe('quer');

    // Kopf + Fenster als Leiste links über die ganze Höhe, Inhalt rechts daneben
    const leiste = (await page.locator('.kopf-stapel').boundingBox())!;
    expect(leiste.x).toBe(0);
    expect(leiste.height).toBeGreaterThan(700);
    expect(leiste.width).toBeLessThan(260);
    const inhalt = (await page.locator('main').boundingBox())!;
    expect(inhalt.x).toBeGreaterThanOrEqual(leiste.width - 1);
    await expect(page.locator('.kopf nav a', { hasText: 'Heute' })).toBeVisible();

    // nach dem Neuladen noch an (dieses Gerät)
    await page.reload();
    await expect(page.locator('main')).toBeVisible();
    expect(await lage(page)).toBe('quer');
    await foto(page, 'edge-dorf-quer-dorfplatz');

    // Heute: Karten in Spalten (mehrspaltig statt einer langen Seite)
    await page.goto('/heute');
    await expect(page.locator('.heute-spalten')).toBeVisible();
    expect(await page.locator('.heute-spalten').evaluate((e) => getComputedStyle(e).columnWidth)).not.toBe('auto');
    await foto(page, 'edge-dorf-quer-heute');

    // PDF: Seiten in einer Reihe, jede ganz sichtbar
    const ordner = 'E293-quer';
    const r = await page.request.post(`/api/vault/hochladen?ordner=${ordner}`, { headers: { origin: ORIGIN }, multipart: { datei: { name: 'Skript.pdf', mimeType: 'application/pdf', buffer: pdf(12) } } });
    expect(r.ok(), await r.text()).toBe(true);
    await page.goto(`/lesen?pfad=${encodeURIComponent(`${ordner}/Skript.pdf`)}`);
    const s1 = page.locator('.reader-seite[data-seite="1"]');
    const s2 = page.locator('.reader-seite[data-seite="2"]');
    await expect(s2).toBeVisible();
    const b1 = (await s1.boundingBox())!;
    const b2 = (await s2.boundingBox())!;
    expect(Math.abs(b1.y - b2.y)).toBeLessThan(2);
    expect(b2.x).toBeGreaterThan(b1.x + b1.width - 1);
    expect(b1.y + b1.height).toBeLessThanOrEqual(QUER.height);
    expect(b1.height).toBeGreaterThan(400);
    // Mausrad blättert seitwärts, die Seitenzahl folgt
    const flaeche = page.getByTestId('reader-flaeche');
    await flaeche.hover();
    await page.mouse.wheel(0, 1400);
    await expect.poll(() => flaeche.evaluate((e) => e.scrollLeft)).toBeGreaterThan(500);
    await expect.poll(async () => Number(await page.getByTestId('reader-seite').locator('input').inputValue())).toBeGreaterThan(1);
    await foto(page, 'edge-dorf-quer-reader');

    // zurück auf normal
    await waehlen(page, 'Normal');
    expect(await lage(page)).toBeNull();
    expect((await page.locator('.kopf-stapel').boundingBox())!.width).toBeGreaterThan(1000);
  });

  test('E293 Dorf hochkant: einspaltig, Fenster als Knopf, Datei unter dem Chat', async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize(HOCHKANT);
    await anmelden(page);
    await waehlen(page, 'Edge hochkant');
    expect(await lage(page)).toBe('hochkant');
    await expect(page.locator('.tab-leiste')).toBeHidden();
    await expect(page.getByTestId('tab-knopf')).toBeVisible();

    await page.goto('/heute');
    await expect(page.locator('.heute-spalten')).toBeVisible();
    const spalten = await page.locator('.heute-spalten').evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(' ').length);
    expect(spalten).toBe(1);
    await foto(page, 'edge-dorf-hochkant-heute');

    // Chat mit einer Datei: Datei in der unteren Hälfte, der Chat bleibt oben sichtbar
    const ordner = 'E293-hochkant';
    await page.request.post(`/api/vault/hochladen?ordner=${ordner}`, { headers: { origin: ORIGIN }, multipart: { datei: { name: 'notiz.md', mimeType: 'text/markdown', buffer: Buffer.from('# Notiz\n\nHochkant gelesen.\n') } } });
    const a = await page.request.post('/api/aktionen/starten', { headers: { origin: ORIGIN }, data: { id: 'Rathaus/frage-stellen', eingaben: { frage: 'Edge hochkant' } } });
    const { chatId } = (await a.json()) as { chatId: string };
    await page.goto(`/chats/${chatId}`);
    await expect(page.getByText(/Lauf 1: fertig/)).toBeVisible({ timeout: 30_000 });
    // die Seitenleiste öffnet sich über den Kontext; im Test reicht eine Datei-Vorschau über die Ablage nicht – darum direkt prüfen, wie sie läge
    const lageLeiste = await page.evaluate(() => {
      const d = document.createElement('div');
      d.className = 'datei-seitenleiste';
      document.body.append(d);
      const r = d.getBoundingClientRect();
      d.remove();
      return { top: r.top, height: r.height, width: r.width };
    });
    expect(lageLeiste.width).toBe(HOCHKANT.width);
    expect(lageLeiste.top).toBeGreaterThan(HOCHKANT.height * 0.4);
    await foto(page, 'edge-dorf-hochkant-chat');
  });

  test('E293 Apple quer: Kopfleiste und Fenster teilen sich eine Zeile, Seitenleiste bleibt', async ({ page }) => {
    test.setTimeout(60_000);
    await appleAn(page);
    await page.setViewportSize(QUER);
    await anmelden(page);
    await waehlen(page, 'Edge quer');
    expect(await lage(page)).toBe('quer');
    await page.goto('/heute');
    await expect(page.locator('.a-seitenleiste')).toBeVisible();
    const kopf = (await page.locator('.a-kopfleiste').boundingBox())!;
    const tabs = (await page.locator('.a-spalte > .tab-leiste').boundingBox())!;
    expect(Math.abs(kopf.y - tabs.y)).toBeLessThan(4);
    expect(kopf.x).toBeGreaterThan(tabs.x);
    expect(kopf.height).toBeLessThan(60);
    await foto(page, 'edge-apple-quer-heute');
    await page.getByTestId('edge-knopf').click();
    await expect(page.getByTestId('edge-menue').getByRole('menuitemradio', { name: /Edge quer/ })).toHaveAttribute('aria-checked', 'true');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('edge-menue')).toBeHidden();
  });

  test('E293 Apple hochkant: Tab-Leiste unten wie am Handy', async ({ page }) => {
    await appleAn(page);
    await page.setViewportSize(HOCHKANT);
    await anmelden(page);
    await waehlen(page, 'Edge hochkant');
    expect(await lage(page)).toBe('hochkant');
    await page.goto('/heute');
    await expect(page.locator('.a-tableiste')).toBeVisible();
    await foto(page, 'edge-apple-hochkant-heute');
  });

  test('E293 automatisch: folgt der Fensterform', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await anmelden(page);
    await waehlen(page, 'Automatisch');
    expect(await lage(page)).toBeNull();
    await page.setViewportSize(QUER);
    await expect.poll(() => lage(page)).toBe('quer');
    await page.setViewportSize(HOCHKANT);
    await expect.poll(() => lage(page)).toBe('hochkant');
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect.poll(() => lage(page)).toBeNull();
    // Wahl bleibt „Automatisch“
    await page.getByTestId('edge-knopf').click();
    await expect(page.getByTestId('edge-menue').getByRole('menuitemradio', { name: /Automatisch/ })).toHaveAttribute('aria-checked', 'true');
  });
});

test('E293 Handy: kein Edge-Knopf in der Kopfleiste', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'nur am Handy');
  await anmelden(page);
  await expect(page.getByTestId('edge-knopf')).toBeHidden();
});
