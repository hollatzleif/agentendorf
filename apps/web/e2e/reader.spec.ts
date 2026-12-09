import { expect, test, type Page } from '@playwright/test';
import { appleAn } from './apple-hilfe';

/** E259: Reader – PDF mit Textebene, Auswahl → Markieren/Text ändern → Speichern, Suche, Seiten, Vollbild; Markdown mit Auswahl-Leiste */
async function anmelden(page: Page) {
  await page.addInitScript(() => localStorage.setItem('dorf-ansicht', 'liste'));
  await page.goto('/');
  await page.getByLabel('Passwort').fill('e2e-Passwort-sehr-lang-1');
  await page.getByRole('button', { name: 'Ins Dorf' }).click();
  await expect(page.getByTestId('dorf-leinwand').or(page.getByRole('heading', { name: 'Dorfplatz' }))).toBeVisible();
}

/** kleinstes gültiges PDF mit Helvetica-Text, eine Zeile je Eintrag; je Seite ein Array */
function pdf(seiten: string[][]): Buffer {
  const obj: string[] = [];
  const n = seiten.length;
  obj.push('<< /Type /Catalog /Pages 2 0 R >>');
  obj.push(`<< /Type /Pages /Kids [${seiten.map((_, i) => `${3 + i * 2} 0 R`).join(' ')}] /Count ${n} >>`);
  const font = 3 + n * 2;
  seiten.forEach((zeilen, i) => {
    const inhalt = `BT /F1 14 Tf 72 760 Td ${zeilen.map((z, j) => `${j ? '0 -24 Td ' : ''}(${z}) Tj`).join(' ')} ET`;
    obj.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${font} 0 R >> >> /Contents ${4 + i * 2} 0 R >>`);
    obj.push(`<< /Length ${inhalt.length} >>\nstream\n${inhalt}\nendstream`);
  });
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

test('Reader: PDF auswählen, markieren, Text ändern, speichern; Suche, Seite, Vollbild', async ({ page }, info) => {
  test.setTimeout(90_000);
  await anmelden(page);
  const origin = new URL(page.url()).origin;
  const ordner = `E259-${info.project.name}`;
  const r = await page.request.post(`/api/vault/hochladen?ordner=${encodeURIComponent(ordner)}`, {
    headers: { origin },
    multipart: { datei: { name: 'Blatt.pdf', mimeType: 'application/pdf', buffer: pdf([['Aufgabe 1: Zeigen Sie die Stetigkeit.', 'Abgabe am Montag um 12 Uhr.'], ['Aufgabe 2: Integral berechnen.']]) } },
  });
  expect(r.ok(), await r.text()).toBe(true);
  const pfad = `${ordner}/Blatt.pdf`;

  // ohne Rechenraum ist im Test nichts änderbar – die Antwort des Servers wird hier wie mit Rechenraum gezeigt
  await page.route('**/api/reader/info?*', async (route) => {
    const echt = await route.fetch();
    const j = await echt.json();
    await route.fulfill({ response: echt, json: { ...j, aenderbar: true, rechenraum: true } });
  });
  const gesendet: unknown[] = [];
  await page.route('**/api/reader/aendern', async (route) => {
    const b = route.request().postDataJSON();
    gesendet.push(b);
    await route.fulfill({ json: { pfad, version: b.basisVersion, archiv: 'x', hinweise: [] } });
  });

  // aus der Bibliothek in den Reader
  await page.goto(`/bibliothek?pfad=${encodeURIComponent(pfad)}`);
  await page.locator('.pfadleiste').getByTestId('im-reader').click();
  await expect(page).toHaveURL(/\/lesen\?pfad=/);
  const reader = page.getByTestId('reader');
  await expect(reader.getByTestId('reader-seite')).toContainText('/ 2');
  const zeile = reader.locator('.reader-seite[data-seite="1"] .textLayer span', { hasText: 'Montag' });
  await expect(zeile).toBeVisible({ timeout: 20_000 });

  // auswählen → Leiste → Markieren
  await zeile.selectText();
  const leiste = page.getByTestId('auswahl-leiste');
  await expect(leiste).toBeVisible();
  await leiste.locator('[data-aktion="markieren"]').click();
  // E272: keine Karte mehr – nur der Hinweis „ungespeichert“ oben, gespeichert wird von selbst
  await expect(reader.getByTestId('reader-offen')).toHaveCount(0);
  await expect(reader.getByTestId('reader-speicherstand')).toHaveText('•');
  await expect(reader.locator('.reader-seite[data-seite="1"] .reader-ueberlagerung rect')).toHaveCount(1);

  // Text ändern
  await zeile.selectText();
  await leiste.locator('[data-aktion="text"]').click();
  const dialog = page.getByRole('dialog', { name: 'Text ändern' });
  await dialog.locator('textarea').fill('Abgabe am Dienstag um 14 Uhr.');
  await dialog.getByRole('button', { name: 'OK' }).click();
  // beides geht in EINEM automatischen Speichern (4 s Ruhe)
  await expect(reader.getByTestId('reader-speicherstand')).toHaveText('✓ Gespeichert', { timeout: 15_000 });
  expect(gesendet).toHaveLength(1);
  const ops = (gesendet[0] as { operationen: { art: string; seite?: number; rechtecke?: number[][]; alt?: string; neu?: string; rechteck?: number[] }[]; basisVersion: string }).operationen;
  expect(ops.map((o) => o.art)).toEqual(['markieren', 'text_ersetzen']);
  expect(ops[0]!.seite).toBe(1);
  // PDF-Koordinaten: die Zeile liegt oben auf der Seite (y nahe 760, nicht Bildschirm-Pixel)
  const [x0, y0, x1, y1] = ops[0]!.rechtecke![0]! as [number, number, number, number];
  expect(x0).toBeGreaterThan(60);
  expect(x0).toBeLessThan(90);
  expect(y0).toBeGreaterThan(720);
  expect(y1).toBeLessThan(790);
  expect(x1).toBeGreaterThan(x0);
  expect(ops[1]).toMatchObject({ art: 'text_ersetzen', seite: 1, alt: 'Abgabe am Montag um 12 Uhr.', neu: 'Abgabe am Dienstag um 14 Uhr.' });
  expect((ops[0] as { id?: string }).id).toMatch(/^[A-Za-z0-9_-]+$/);
  // gespeicherte Anmerkungen bleiben sichtbar – kein Neuladen
  await expect(reader.locator('.reader-seite[data-seite="1"] .reader-ueberlagerung rect')).toHaveCount(2);

  // Suche findet Seite 2
  await reader.getByLabel('Im PDF suchen').fill('Integral');
  await reader.getByLabel('Im PDF suchen').press('Enter');
  await expect(reader.getByTestId('reader-treffer')).toContainText('1 Seite');

  // Vollbild (Taste F oder Knopf)
  await reader.getByTestId('reader-vollbild').click();
  await expect(reader).toHaveClass(/vollbild/);
  await reader.getByTestId('reader-vollbild').click();
  await expect(reader).not.toHaveClass(/vollbild/);
  await page.waitForTimeout(800); // Seiten werden in der neuen Breite neu gezeichnet

  // Ablegen aus der Auswahl
  await expect(zeile).toBeAttached({ timeout: 10_000 });
  await zeile.scrollIntoViewIfNeeded();
  await zeile.selectText();
  // Ablegen liegt hinter „›“ (wie bei iOS)
  await expect(leiste.locator('[data-aktion="ablegen"]')).toHaveCount(0);
  await leiste.getByTestId('auswahl-weitere').click();
  await expect(leiste.locator('[data-aktion="unterstreichen"]')).toBeVisible();
  await leiste.locator('[data-aktion="ablegen"]').click();
  await expect(page.getByRole('status').filter({ hasText: 'liegt in der Ablage' })).toBeVisible();
  // kein Überlauf am Handy
  const breit = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(breit).toBeLessThanOrEqual(1);
});

/** E272: Zeiger nachstellen – Pencil (pen), Finger (touch) oder Maus über die Überlagerung einer Seite */
async function ziehen(page: Page, art: 'pen' | 'touch' | 'mouse', von: [number, number], bis: [number, number], seite = 1) {
  await page.evaluate(
    ([art, von, bis, seite]) => {
      const svg = document.querySelector(`.reader-seite[data-seite="${seite}"] .reader-ueberlagerung`)!;
      const b = svg.getBoundingClientRect();
      const ev = (typ: string, x: number, y: number) =>
        svg.dispatchEvent(new PointerEvent(typ, { pointerType: art as string, pointerId: art === 'mouse' ? 1 : 7, isPrimary: true, clientX: b.left + x, clientY: b.top + y, bubbles: true, cancelable: true, buttons: typ === 'pointerup' ? 0 : 1 }));
      ev('pointerdown', von[0], von[1]);
      for (let i = 1; i <= 10; i++) ev('pointermove', von[0] + ((bis[0] - von[0]) * i) / 10, von[1] + ((bis[1] - von[1]) * i) / 10);
      ev('pointerup', bis[0], bis[1]);
    },
    [art, von, bis, seite] as const,
  );
}

test('Reader mit Stift (E272): Pencil schreibt, Finger nicht; ↶/↷, Radierer, automatisch gespeichert ohne Neuladen', async ({ page }, info) => {
  test.setTimeout(90_000);
  await anmelden(page);
  const origin = new URL(page.url()).origin;
  const ordner = `E272-${info.project.name}`;
  const r = await page.request.post(`/api/vault/hochladen?ordner=${encodeURIComponent(ordner)}`, {
    headers: { origin },
    multipart: { datei: { name: 'Notizen.pdf', mimeType: 'application/pdf', buffer: pdf([['Seite eins'], ['Seite zwei'], ['Seite drei']]) } },
  });
  expect(r.ok(), await r.text()).toBe(true);
  const pfad = `${ordner}/Notizen.pdf`;
  await page.route('**/api/reader/info?*', async (route) => {
    const echt = await route.fetch();
    await route.fulfill({ response: echt, json: { ...(await echt.json()), aenderbar: true, rechenraum: true } });
  });
  const gesendet: { basisVersion: string; operationen: { art: string; id?: string; seite?: number; farbe?: string; breite?: number; pfade?: number[][][] }[] }[] = [];
  let n = 0;
  await page.route('**/api/reader/aendern', async (route) => {
    const b = route.request().postDataJSON();
    gesendet.push(b);
    await route.fulfill({ json: { pfad, version: `v${++n}`, archiv: 'x', hinweise: [] } });
  });
  let pdfAbrufe = 0;
  page.on('request', (q) => q.url().includes('/api/vault/roh') && q.url().includes('Notizen.pdf') && pdfAbrufe++);

  await page.goto(`/lesen?pfad=${encodeURIComponent(pfad)}`);
  const reader = page.getByTestId('reader');
  await expect(reader.locator('.reader-seite[data-seite="1"] .reader-ueberlagerung')).toBeAttached({ timeout: 20_000 });
  const striche = reader.locator('.reader-seite[data-seite="1"] .reader-strich');
  await reader.getByRole('button', { name: 'Stift (P)' }).click();
  await reader.getByRole('button', { name: 'Stiftfarbe #1e5ae0' }).click();
  await reader.getByRole('button', { name: 'Strich dick' }).click();

  // Finger schreibt nicht (er verschiebt) – Pencil schon; keine Karte, nichts deckt die Seite zu
  await ziehen(page, 'touch', [60, 60], [200, 120]);
  await expect(striche).toHaveCount(0);
  await ziehen(page, 'pen', [60, 60], [200, 120]);
  await expect(striche).toHaveCount(1);
  await expect(reader.getByTestId('reader-offen')).toHaveCount(0);
  await expect(reader.locator('.reader-rechts')).toHaveCount(0);
  await ziehen(page, 'pen', [60, 200], [220, 260]);
  await expect(striche).toHaveCount(2);

  // ↶ ↷ (Knopf und Tastenkürzel)
  await reader.getByTestId('reader-rueckgaengig').click();
  await expect(striche).toHaveCount(1);
  await reader.getByTestId('reader-wiederholen').click();
  await expect(striche).toHaveCount(2);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(striche).toHaveCount(1);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expect(striche).toHaveCount(2);

  // nach 4 s Ruhe genau ein Speichern mit beiden Strichen – ohne die Seite neu zu laden
  const vorher = pdfAbrufe;
  await expect(reader.getByTestId('reader-speicherstand')).toHaveText('✓ Gespeichert', { timeout: 15_000 });
  expect(gesendet).toHaveLength(1);
  const ops = gesendet[0]!.operationen;
  expect(ops.map((o) => o.art)).toEqual(['freihand', 'freihand']);
  expect(ops[0]).toMatchObject({ seite: 1, farbe: '#1e5ae0', breite: 4 });
  expect(ops[0]!.id).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
  // PDF-Koordinaten (Ursprung unten links): der Strich liegt im oberen Teil der Seite
  expect(ops[0]!.pfade![0]![0]![1]).toBeGreaterThan(600);
  await page.waitForTimeout(500);
  expect(pdfAbrufe).toBe(vorher);
  await expect(striche).toHaveCount(2);

  // ↶ nach dem Speichern → „entfernen“ mit derselben Kennung, auf die neue Version
  await reader.getByTestId('reader-rueckgaengig').click();
  await expect(striche).toHaveCount(1);
  await expect.poll(() => gesendet.length, { timeout: 15_000 }).toBe(2);
  expect(gesendet[1]).toMatchObject({ basisVersion: 'v1', operationen: [{ art: 'entfernen', seite: 1, id: ops[1]!.id }] });

  // Radierer wischt den verbliebenen Strich weg (Maus wie am Desktop) – gewählt über die Schnellleiste unten
  const schnell = reader.getByTestId('reader-schnellleiste');
  await expect(schnell).toBeInViewport();
  await schnell.getByRole('button', { name: 'Radierer' }).click();
  await expect(reader.getByRole('button', { name: 'Radierer (R)' })).toHaveAttribute('aria-pressed', 'true');
  await ziehen(page, 'mouse', [100, 70], [110, 110]);
  await expect(striche).toHaveCount(0);
  await expect.poll(() => gesendet.length, { timeout: 15_000 }).toBe(3);
  expect(gesendet[2]!.operationen).toEqual([{ art: 'entfernen', seite: 1, id: ops[0]!.id }]);

  // „Finger schreibt“ (nur auf Touch-Geräten sichtbar) lässt auch den Finger schreiben
  await schnell.getByRole('button', { name: 'Stift' }).click();
  await expect(schnell.getByRole('button', { name: 'Stift' })).toHaveAttribute('aria-pressed', 'true');
  const finger = reader.getByRole('button', { name: /Finger schreibt/ });
  if (info.project.name === 'handy') {
    await finger.click();
    await ziehen(page, 'touch', [60, 300], [200, 340]);
    await expect(striche).toHaveCount(1);
    await finger.click();
  } else await expect(finger).toHaveCount(0);
});

test('Fensterleiste bleibt beim Scrollen sichtbar', async ({ page }, info) => {
  test.skip(info.project.name === 'handy', 'am Handy gibt es statt der Leiste den Fenster-Knopf im Kopf');
  await anmelden(page);
  await page.goto('/einstellungen');
  const leiste = page.locator('.tab-leiste');
  await expect(leiste).toBeVisible();
  // Seite sicher länger als das Fenster machen, dann ganz nach unten
  await page.evaluate(() => {
    const d = document.createElement('div');
    d.style.height = '3000px';
    document.querySelector('main')!.append(d);
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(200);
  await expect(leiste).toBeInViewport();
  await expect(page.locator('.tab-reiter.aktiv')).toBeInViewport();
});

test('Fensterleiste bleibt beim Scrollen sichtbar – Apple', async ({ page }, info) => {
  test.skip(info.project.name === 'handy', 'am Handy gibt es statt der Leiste den Fenster-Knopf im Kopf');
  await anmelden(page);
  await appleAn(page);
  await page.goto('/einstellungen');
  const leiste = page.locator('.tab-leiste');
  await expect(leiste).toBeVisible();
  await page.evaluate(() => {
    const d = document.createElement('div');
    d.style.height = '3000px';
    document.querySelector('main')!.append(d);
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(200);
  await expect(leiste).toBeInViewport();
  // liegt unter der Glas-Kopfleiste, nicht dahinter
  const kopf = (await page.locator('.a-kopfleiste').boundingBox())!;
  const l = (await leiste.boundingBox())!;
  expect(l.y).toBeGreaterThanOrEqual(kopf.y + kopf.height - 2);
});

test('Reader: Markdown mit Auswahl-Leiste; Bibliothekar-Anfrage geht los', async ({ page }, info) => {
  await anmelden(page);
  const origin = new URL(page.url()).origin;
  const pfad = `E259-${info.project.name}/notiz-${Date.now()}.md`;
  expect((await page.request.put('/api/vault/datei', { headers: { origin }, data: { pfad, inhalt: '# Skript\n\nDie Ableitung von x hoch zwei ist zwei x.', neu: true } })).ok()).toBe(true);
  await page.goto(`/lesen?pfad=${encodeURIComponent(pfad)}`);
  const absatz = page.getByTestId('reader').getByText('Die Ableitung von x hoch zwei');
  await expect(absatz).toBeVisible();
  await page.evaluate(() => window.addEventListener('dorf:bibliothekar', (e) => ((window as unknown as { __bib: unknown }).__bib = (e as CustomEvent).detail)));
  await absatz.selectText();
  await page.getByTestId('auswahl-leiste').locator('[data-aktion="fragen"]').click();
  const d = await page.evaluate(() => (window as unknown as { __bib: { pfad: string; auswahl: string; modus: string } }).__bib);
  expect(d).toMatchObject({ pfad, modus: 'fragen' });
  expect(d.auswahl).toContain('Ableitung');
});

test('Bibliothekar: Stelle markieren → Fenster → „Ändern lassen“ ändert genau diese Datei', async ({ page }, info) => {
  test.setTimeout(90_000);
  await anmelden(page);
  const origin = new URL(page.url()).origin;
  const pfad = `E260-${info.project.name}/skript-${Date.now()}.md`;
  expect((await page.request.put('/api/vault/datei', { headers: { origin }, data: { pfad, inhalt: '# Skript\n\nDie Ableitung von x hoch zwei ist zwei x.', neu: true } })).ok()).toBe(true);
  await page.goto(`/lesen?pfad=${encodeURIComponent(pfad)}`);
  const absatz = page.getByTestId('reader').getByText('Die Ableitung von x hoch zwei');
  await absatz.selectText();
  await page.getByTestId('auswahl-leiste').locator('[data-aktion="aendern-lassen"]').click();
  const fenster = page.getByTestId('bibliothekar');
  await expect(fenster).toBeVisible();
  await expect(fenster.locator('blockquote')).toContainText('Ableitung');
  // die Attrappe führt Werkzeugbefehle aus der Nachricht aus
  await fenster.getByLabel('Änderungswunsch').fill(`<<werkzeug stelle_aendern ${JSON.stringify({ alt: 'ist zwei x.', neu: 'ist 2x.' })}>>`);
  await fenster.getByRole('button', { name: /Ändern lassen/ }).click();
  await expect(fenster.getByText(/Lauf 1: fertig/)).toBeVisible({ timeout: 30_000 });
  await fenster.getByText('🔧 Werkzeuge').click();
  await expect(fenster.getByText(/Geändert in/).first()).toBeVisible();
  // Reader zeigt die neue Fassung (Live-Ereignis)
  await expect(page.getByTestId('reader').getByText('ist 2x.')).toBeVisible({ timeout: 15_000 });
  const d = await (await page.request.get(`/api/vault/datei?pfad=${encodeURIComponent(pfad)}`)).json();
  expect(d.inhalt).toContain('ist 2x.');
  await fenster.getByRole('button', { name: 'Bibliothekar schließen' }).click();
  await expect(fenster).toHaveCount(0);
});

/** Maus-Seitentaste „Zurück“ (Playwright kennt nur links/mitte/rechts) */
async function seitentaste(page: Page) {
  await page.evaluate(() => {
    const ziel = document.elementFromPoint(400, 400) ?? document.body;
    for (const typ of ['mousedown', 'mouseup', 'auxclick']) ziel.dispatchEvent(new MouseEvent(typ, { button: 3, bubbles: true, cancelable: true, clientX: 400, clientY: 400 }));
  });
}

test('Tastenkürzel: Standard „G H“, Maustaste aufnehmen und auslösen, Konflikt, Tab mit Alt+T', async ({ page }, info) => {
  test.skip(info.project.name === 'handy', 'Tastatur und Maus-Seitentasten gibt es am Handy nicht');
  test.setTimeout(90_000);
  await anmelden(page);
  const origin = new URL(page.url()).origin;
  await page.request.put('/api/tastenkuerzel', { headers: { origin }, data: {} });
  const bereit = page.waitForResponse((r) => r.url().endsWith('/api/tastenkuerzel'));
  await page.goto('/bibliothek');
  await bereit;
  await expect(page.getByRole('button', { name: '+ Notiz' })).toBeVisible();
  await page.locator('body').click({ position: { x: 5, y: 300 } });
  // Standard wie vor E261: g dann h → Heute
  await page.keyboard.press('g');
  await page.keyboard.press('h');
  await expect(page).toHaveURL(/\/heute$/);
  // ? zeigt die Übersicht
  await page.keyboard.press('?');
  await expect(page.getByRole('dialog', { name: 'Tastenkürzel' })).toContainText('Befehlspalette');
  await page.keyboard.press('Escape');

  // Einstellungen: Bibliothek auf Maus-Seitentaste (Zurück = Taste 4) legen
  await page.goto('/einstellungen?bereich=tasten');
  const e = page.getByTestId('tasten-einstellungen');
  await e.getByLabel('Befehl suchen').fill('Bibliothek');
  const zeile = e.locator('[data-befehl="seite:/bibliothek"]');
  await expect(zeile).toContainText('G');
  await zeile.getByRole('button', { name: /aufnehmen/ }).click();
  await expect(page.getByTestId('tasten-aufnahme')).toBeVisible();
  await seitentaste(page);
  await expect(zeile.locator('kbd', { hasText: 'Maus Zurück' })).toBeVisible();
  // gespeichert auf dem Server
  expect(await (await page.request.get('/api/tastenkuerzel')).json()).toEqual({ 'seite:/bibliothek': ['G B', 'Maus4'] });
  // Konflikt: Tastenkürzel-Hilfe auch auf N legen → N gehört schon „Neues To-do“
  await e.getByLabel('Befehl suchen').fill('Tastenkürzel anzeigen');
  const hilfe = e.locator('[data-befehl="hilfe"]');
  await hilfe.getByRole('button', { name: /aufnehmen/ }).click();
  await page.keyboard.press('n');
  await expect(hilfe.locator('.tasten-chip.konflikt')).toContainText('auch: Neues To-do');
  await hilfe.getByRole('button', { name: /zurück auf Standard/ }).click();
  await expect(hilfe.locator('.tasten-chip.konflikt')).toHaveCount(0);

  // Maus-Zurück löst jetzt den Befehl aus (statt Browser-Zurück)
  const geladen = page.waitForResponse((r) => r.url().endsWith('/api/tastenkuerzel'));
  await page.goto('/heute');
  await geladen;
  // die Belegung ist geladen, wird aber erst im nächsten Render wirksam
  await expect(async () => {
    await seitentaste(page);
    await expect(page).toHaveURL(/\/bibliothek$/, { timeout: 1000 });
  }).toPass({ timeout: 10_000 });

  // Alt+T: neuer Tab
  const vorher = await page.getByTestId('tab').count();
  await page.keyboard.press('Alt+t');
  await expect(page.getByTestId('tab')).toHaveCount(vorher + 1);
  await page.keyboard.press('Alt+w');
  await expect(page.getByTestId('tab')).toHaveCount(vorher);
  await page.request.put('/api/tastenkuerzel', { headers: { origin }, data: {} });
});

test('Reader im Apple-Look: Auswahl-Leiste als Glas-Menü, lesbar, schmal', async ({ page }, info) => {
  for (const dunkel of [false, true]) {
    await appleAn(page, { dunkel });
    await anmelden(page);
    const origin = new URL(page.url()).origin;
    const pfad = `E259-${info.project.name}/apple-${dunkel ? 'dunkel' : 'hell'}-${Date.now()}.md`;
    expect((await page.request.put('/api/vault/datei', { headers: { origin }, data: { pfad, inhalt: '# Notiz\n\nDie sequence-only model reaches an AUROC of 0.94 in HaCaT.', neu: true } })).ok()).toBe(true);
    await page.goto(`/lesen?pfad=${encodeURIComponent(pfad)}`);
    await page.getByTestId('reader').getByText('AUROC of 0.94').selectText();
    const leiste = page.getByTestId('auswahl-leiste');
    await expect(leiste).toBeVisible();
    const st = await leiste.evaluate((el) => {
      const s = getComputedStyle(el);
      const k = getComputedStyle(el.querySelector('button[data-aktion]')!);
      const symbol = getComputedStyle(el.querySelector('.auswahl-symbol')!).display;
      return { bg: s.backgroundColor, farbe: k.color, symbol, breite: el.getBoundingClientRect().right, knoepfe: el.querySelectorAll('button').length };
    });
    const kanaele = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number);
    const [r, g, b, a = 1] = kanaele(st.bg);
    const [fr] = kanaele(st.farbe);
    expect(a).toBeGreaterThan(0.8); // nicht durchsichtig
    const hellerGrund = (r! + g! + b!) / 3 > 128;
    expect(hellerGrund).toBe(!dunkel);
    expect(dunkel ? fr! > 200 : fr! < 60).toBe(true); // Schrift kontrastiert
    expect(st.symbol).toBe('none'); // kein Emoji
    expect(st.knoepfe).toBeLessThanOrEqual(6);
    expect(st.breite).toBeLessThanOrEqual(page.viewportSize()!.width);
    if (info.project.name === 'desktop') await page.screenshot({ path: `test-results/apple-leiste-${dunkel ? 'dunkel' : 'hell'}.png`, clip: { x: 0, y: 0, width: 1000, height: 400 } });
    await page.context().clearCookies();
  }
});
