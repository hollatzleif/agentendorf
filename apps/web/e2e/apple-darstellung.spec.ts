import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { appleAn } from './apple-hilfe';

/**
 * Nachtrag 03.12. (Leif: „das sieht kacke aus“) – vier Stellen im Apple-Look:
 * „Aus Ablage“ im Chat, Saxo-Kopfzeile, Reader-Werkzeugleiste, Zahl am „Letzte Chats“-Knopf.
 */
async function anmelden(page: Page) {
  await page.addInitScript(() => localStorage.setItem('dorf-ansicht', 'liste'));
  await page.goto('/');
  await page.getByLabel('Passwort').fill('e2e-Passwort-sehr-lang-1');
  await page.getByRole('button', { name: 'Ins Dorf' }).click();
  await expect(page.getByRole('heading', { name: 'Dorfplatz' })).toBeVisible();
}

async function foto(page: Page, info: TestInfo, name: string) {
  await page.screenshot({ path: info.outputPath(`${name}.png`) });
}

test('Apple: „Aus Ablage“ als runder Knopf neben „+“, Zahl am „Letzte Chats“-Knopf oben rechts', async ({ page }, info) => {
  test.setTimeout(60_000);
  await appleAn(page);
  await anmelden(page);
  const origin = new URL(page.url()).origin;
  const pfad = `Apple-Darstellung-${info.project.name}/notiz-${Date.now()}.md`;
  expect((await page.request.put('/api/vault/datei', { headers: { origin }, data: { pfad, inhalt: '# Notiz', neu: true } })).ok()).toBe(true);
  expect((await page.request.post('/api/ablage', { headers: { origin }, data: { art: 'datei', pfad } })).ok()).toBe(true);
  await page.route('**/api/chats/ungelesen', (r) => r.fulfill({ json: { gesamt: 3, jeGebaeude: {} } }));

  await page.goto('/gebaeude/Rathaus');
  const kennung = `Darstellung ${info.project.name} ${Date.now()}`;
  await page.getByLabel('Neue Aufgabe für den Bürgermeister').fill(kennung);
  await page.getByRole('button', { name: 'Auf den Schreibtisch' }).click();
  await page.locator('.chatliste li').filter({ hasText: kennung }).first().locator('a[href^="/chats/"]').click(); // Chat-Link erscheint erst, wenn der Lauf läuft
  // der Lauf muss nicht fertig sein (in der CI steht er manchmal in der Warteschlange) – die Eingabe genügt
  // Die Ablage ist für alle Tests gemeinsam, und andere Tests leeren sie parallel. Deshalb den Eintrag notfalls neu ablegen.
  await expect(async () => {
    if (!(await page.getByTestId('aus-ablage').filter({ visible: true }).count()))
      await page.request.post('/api/ablage', { headers: { origin }, data: { art: 'datei', pfad } });
    await expect(page.getByTestId('aus-ablage').filter({ visible: true })).toBeVisible({ timeout: 3_000 });
  }).toPass({ timeout: 30_000 });

  const eingabe = page.locator('.chat-eingabe').filter({ visible: true }).first();
  const plus = (await eingabe.locator('.anhang-knopf').first().boundingBox())!;
  const ablage = (await eingabe.getByTestId('aus-ablage').boundingBox())!;
  // gleiche Zeile, gleiche Größe, rechts neben „+“, kein sichtbarer Text
  expect(Math.abs(ablage.y - plus.y)).toBeLessThan(2);
  expect(Math.abs(ablage.width - plus.width)).toBeLessThan(2);
  expect(Math.abs(ablage.height - plus.height)).toBeLessThan(2);
  expect(ablage.x).toBeGreaterThan(plus.x);
  await expect(eingabe.getByTestId('aus-ablage')).toHaveAccessibleName(/Aus Ablage/);
  const feld = (await eingabe.locator('textarea').boundingBox())!;
  expect(feld.x).toBeGreaterThan(ablage.x + ablage.width - 1);
  // die Liste geht noch auf
  await eingabe.getByTestId('aus-ablage').click();
  await expect(page.locator('.aus-ablage-liste')).toBeVisible();
  await foto(page, info, 'chat-aus-ablage');
  await page.keyboard.press('Escape');

  // Zahl ungelesener Chats: rote Plakette oben rechts am Glasknopf, nicht darunter
  const zahl = page.getByTestId('ungelesen-zahl').filter({ visible: true }).first();
  await expect(zahl).toHaveText('3');
  const knopf = (await page.locator('.letzte-chats-apple .a-glasknopf').first().boundingBox())!;
  const z = (await zahl.boundingBox())!;
  expect(z.y).toBeLessThan(knopf.y + knopf.height / 2);
  expect(z.x + z.width).toBeGreaterThan(knopf.x + knopf.width - 4);
  expect(await zahl.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(255, 59, 48)');
});

test('Apple: Saxo-Kopf in einer Zeile mit gleich hohen Knöpfen, „Beträge verbergen“ dabei', async ({ page }, info) => {
  await appleAn(page);
  await page.route('**/api/boerse/saxo', (r) =>
    r.fulfill({
      json: { eingerichtet: true, verbunden: true, stand: { zeit: '2026-12-03T20:20:00Z', waehrung: 'EUR', gesamt: 12345, bar: 100, positionen: [] }, verlauf: [], renditeJahr: null, rendite12Monate: null },
    }),
  );
  await anmelden(page);
  await page.goto('/gebaeude/Boerse?reiter=depot');
  const kopf = page.locator('.saxo-kopf');
  await expect(kopf).toBeVisible();
  const knoepfe = kopf.locator('.saxo-kopf-knoepfe button');
  await expect(knoepfe).toHaveCount(3);
  await expect(knoepfe.nth(0)).toHaveAccessibleName(/Beträge/);
  const b = await Promise.all([0, 1, 2].map((i) => knoepfe.nth(i).boundingBox()));
  for (const x of b) expect(Math.abs(x!.height - b[0]!.height)).toBeLessThan(1);
  if (info.project.name === 'desktop') {
    for (const x of b) expect(Math.abs(x!.y - b[0]!.y)).toBeLessThan(1);
    const titel = (await kopf.locator('h3').boundingBox())!;
    expect(Math.abs(titel.y + titel.height / 2 - (b[0]!.y + b[0]!.height / 2))).toBeLessThan(8);
  }
  // kein eigener Schalter mehr über Saxo
  await expect(page.getByRole('button', { name: /Beträge/ })).toHaveCount(1);
  await kopf.scrollIntoViewIfNeeded();
  await foto(page, info, 'saxo-kopf');
});

/** kleinstes gültiges PDF mit einer Zeile Text */
function pdf(): Buffer {
  const inhalt = 'BT /F1 14 Tf 72 760 Td (Hallo Leif) Tj ET';
  const obj = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${inhalt.length} >>\nstream\n${inhalt}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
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

for (const design of ['apple', 'dorf'] as const) {
  test(`${design}: Reader – Farbpunkte rund, Werkzeuge gleich groß`, async ({ page }, info) => {
    if (design === 'apple') await appleAn(page);
    await anmelden(page);
    const origin = new URL(page.url()).origin;
    const ordner = `Apple-Darstellung-${info.project.name}-${design}`;
    const name = `Blatt-${Date.now()}.pdf`;
    const r = await page.request.post(`/api/vault/hochladen?ordner=${encodeURIComponent(ordner)}`, { headers: { origin }, multipart: { datei: { name, mimeType: 'application/pdf', buffer: pdf() } } });
    expect(r.ok(), await r.text()).toBe(true);
    await page.goto(`/lesen?pfad=${encodeURIComponent(`${ordner}/${name}`)}`);
    const punkte = page.locator('.reader-farbe').filter({ visible: true });
    await expect(punkte).toHaveCount(5);
    for (let i = 0; i < 5; i++) {
      const p = (await punkte.nth(i).boundingBox())!;
      expect(Math.abs(p.width - p.height), `Punkt ${i}: ${p.width}×${p.height}`).toBeLessThan(0.5);
    }
    const w = page.locator('.reader-werkzeug').filter({ visible: true });
    await expect(w).toHaveCount(4);
    const wb = await Promise.all([0, 1, 2, 3].map((i) => w.nth(i).boundingBox()));
    for (const x of wb) {
      expect(Math.abs(x!.width - wb[0]!.width)).toBeLessThan(1);
      expect(Math.abs(x!.height - wb[0]!.height)).toBeLessThan(1);
    }
    // aktiver Farbpunkt behält seine Farbe
    await punkte.nth(2).click();
    expect(await punkte.nth(2).evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(108, 197, 255)');
    await w.nth(1).click();
    await expect(w.nth(1)).toHaveAttribute('aria-pressed', 'true');
    await expect(w.nth(0)).toHaveAttribute('aria-pressed', 'false');
    // nur das gewählte Segment ist hervorgehoben (Apple: helle Fläche; Dorf: Rahmen) – nach dem Übergang
    await page.mouse.move(0, 0);
    await page.waitForTimeout(500);
    if (design === 'apple') {
      const hg = await w.evaluateAll((l) => l.map((e) => getComputedStyle(e).backgroundColor));
      expect(hg[1]).not.toBe(hg[0]);
      expect(hg[0]).toBe(hg[2]);
    }
    await foto(page, info, `reader-${design}`);
  });
}
