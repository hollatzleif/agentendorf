import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

/**
 * E297/E299: Edgars lokales Fenster im Programm (apps/programm/einrichten/edgar/). Die Seite läuft hier ohne Tauri –
 * `__TAURI_INTERNALS__.invoke` ist nachgebaut und spielt Edgar (Kopf + Dorf) nach. Geprüft: Einrichtung, Anordnung
 * quer/hochkant, Chat mit Taten, Karte auf der Bühne, Leifs Klicks gehen als edgar_aktion raus, fremder Text wird
 * nie als HTML gesetzt; E299: 3D-Figur (und der flache Rückfall ohne WebGL), sofortige Anzeige, fließende Antwort,
 * Warten auf Neues, eigene Rückfragen. Mit E2E_BILDER=<ordner> legt der Test Fotos ab.
 *
 * Im Programm kommt die Seite von tauri://localhost. Module laden nicht von file:// – darum liefert der Test den
 * Ordner unter einer erfundenen Adresse aus.
 */
const HIER = path.dirname(fileURLToPath(import.meta.url));
const ORDNER = path.resolve(HIER, '../../programm/einrichten/edgar');
const SEITE = 'http://edgar.lokal/index.html';
const TYP: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.txt': 'text/plain' };

type Stand = { gekoppelt: boolean; claude: string | null; alt?: boolean; langsamSenden?: number; langsamAktion?: number; aktionKaputt?: boolean; stoppKaputt?: boolean };

async function oeffnen(page: Page, stand: Stand) {
  await page.route('http://edgar.lokal/**', (route) => {
    const datei = path.join(ORDNER, new URL(route.request().url()).pathname);
    if (!datei.startsWith(ORDNER) || !existsSync(datei)) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ contentType: TYP[path.extname(datei)] ?? 'application/octet-stream', body: readFileSync(datei) });
  });
  await page.addInitScript((st) => {
    const w = window as unknown as Record<string, unknown>;
    const aufrufe: { befehl: string; args: unknown }[] = [];
    let nr = 0;
    let zustand = 'bereit';
    let live = '';
    let buehne: unknown = null;
    let buehneNr = 0;
    const eintraege: Record<string, unknown>[] = [];
    const neu = (von: string, text: string, karte?: unknown) => eintraege.push({ nr: ++nr, von, text, zeit: Date.now(), karte });
    const todos = [
      { id: 't1', titel: 'Mathe Übung 3', faellig: '2026-12-17', wichtig: true, erledigt: false, schritte: [] },
      { id: 't2', titel: 'Tee kaufen', faellig: null, wichtig: false, erledigt: false, schritte: [] },
    ];
    const haende: Record<string, unknown> = { antrag: null, erlaubnis: null, letztes: null };
    w.__haende = haende;
    w.__aufrufe = aufrufe;
    // Testhilfe: Edgar „schreibt“ gerade (entstehende Antwort) bzw. ist fertig
    w.__live = (text: string) => { live = text; zustand = text ? 'denkt' : zustand; };
    w.__antwort = (text: string) => { live = ''; neu('edgar', text); zustand = 'bereit'; };
    // Testhilfe: ein beliebiger Eintrag im Verlauf (auch einer, den das Modell verbogen hat)
    w.__eintrag = (von: string, text: unknown, karte?: unknown) => neu(von, text as string, karte);
    const kennung = () => JSON.stringify([nr, zustand, live, buehneNr, haende]);
    const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
    w.__TAURI_INTERNALS__ = {
      invoke: async (befehl: string, args: Record<string, unknown> = {}) => {
        aufrufe.push({ befehl, args });
        switch (befehl) {
          case 'edgar_stand':
            return { ...st, dorf: 'https://dorf.example/', edge: false, version: '0.1.0', betriebssystem: 'windows' };
          case 'edgar_neues': {
            const seit = Number(args.seit);
            // wie das Programm (E299): mit Kennung warten, bis sich etwas ändert; `alt` = Programm vor E299 (antwortet sofort)
            if (!st.alt && args.kennung && args.warten) {
              const ende = Date.now() + Math.min(Number(args.warten), 2000);
              let gewartet = false;
              w.__offen = ((w.__offen as number) ?? 0) + 1;
              while (Date.now() < ende && kennung() === args.kennung && seit === nr) {
                gewartet = true;
                await pause(15);
              }
              w.__offen = (w.__offen as number) - 1;
              // eine offene Abfrage, die eine Änderung beendet hat (nicht die Wartezeit)
              if (gewartet && Date.now() < ende) w.__geweckt = ((w.__geweckt as number) ?? 0) + 1;
            }
            const antwort: Record<string, unknown> = { eintraege: eintraege.filter((e) => (e.nr as number) > seit), neuBegonnen: false, nr, zustand, live, wartend: 0, buehne, buehneNr, haende };
            if (!st.alt) antwort.kennung = kennung();
            return antwort;
          }
          case 'edgar_senden': {
            if (st.langsamSenden) await pause(st.langsamSenden);
            if (String(args.text).includes('[kaputt]')) throw 'Edgar hat schon zehn Sachen vor sich – kurz warten.';
            neu('leif', String(args.text));
            zustand = 'denkt';
            setTimeout(() => {
              neu('werkzeug', 'todo_anlegen', { text: 'Tee kaufen' });
              buehne = { art: 'todos', titel: 'Deine To-dos', text: null, chatId: null };
              buehneNr++;
              neu('karte', 'Deine To-dos', buehne);
              neu('edgar', 'Erledigt! **Tee kaufen** steht drauf.\n\n- eins\n- zwei\n\n<img src=x onerror="window.__boese=1">');
              zustand = 'bereit';
            }, 300);
            return null;
          }
          case 'edgar_dorf':
            if (args.art === 'start') return { todosHeute: 2, freigaben: 1, termin: { zeit: '14:00', titel: 'Mathe VO' }, fokus: null, buergermeister: { laeuft: false } };
            if (args.art === 'todos') return { todos };
            if (args.art === 'heute') return { zeilen: [{ art: 'termin', zeit: '14:00', text: 'Mathe VO' }, { art: 'todo', id: 't1', text: 'Mathe Übung 3', erledigt: todos[0]!.erledigt }, { art: 'frist', text: 'Abgabe Statistik' }] };
            if (args.art === 'freigaben') return { freigaben: [{ id: 'f1', titel: 'Datei in Uni schreiben', gebaeude: 'Uni', text: 'Notizen ablegen' }] };
            return {};
          case 'edgar_aktion':
            if (st.langsamAktion) await pause(st.langsamAktion);
            if (st.aktionKaputt) throw 'Das Dorf antwortet nicht.';
            if ((args as { art: string }).art === 'todo_erledigt') todos[0]!.erledigt = (args as { daten: { erledigt: boolean } }).daten.erledigt;
            return null;
          case 'edgar_erlauben': {
            const a = haende.antrag as { nonce: string; was: string; minuten: number } | null;
            if (!a || a.nonce !== args.nonce) throw 'Diese Anfrage gilt nicht mehr.';
            haende.antrag = null;
            if (args.ja) haende.erlaubnis = { was: a.was, bis: Date.now() + a.minuten * 60_000, frei: false };
            return null;
          }
          case 'edgar_stopp':
            if (st.stoppKaputt) throw 'Der Kopf antwortet nicht.';
            zustand = 'bereit';
            return null;
          case 'edgar_notaus':
            haende.erlaubnis = null;
            haende.antrag = null;
            return null;
          case 'edgar_pc_bild':
            return 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><rect width="160" height="90" fill="#3a6"/></svg>');
          case 'edgar_protokoll':
            return [{ zeit: Date.now(), tat: 'klicken', text: 'Klick bei 10/20.', bild: '1.jpg' }];
          case 'edgar_sperrliste':
            return { eigene: '', eingebaut: ['bitwarden', '=edgar'], kuerzel: 'CommandOrControl+Alt+Space' };
          case 'edgar_buehne':
            buehne = args.karte ?? null;
            buehneNr++;
            return null;
          default:
            return null;
        }
      },
    };
  }, stand);
  await page.goto(SEITE);
}

const aufrufe = (page: Page) => page.evaluate(() => (window as unknown as { __aufrufe: { befehl: string; args: unknown }[] }).__aufrufe);
const box = async (page: Page, sel: string) => (await page.locator(sel).boundingBox())!;

test.beforeEach(({}, info) => test.skip(info.project.name === 'handy', 'Edgar lebt am PC'));

test('E297: ohne claude und Kopplung öffnet die Einrichtung mit Anleitung', async ({ page }) => {
  await oeffnen(page, { gekoppelt: false, claude: null });
  await expect(page.getByRole('heading', { name: 'Edgar einrichten' })).toBeVisible();
  await expect(page.locator('#claude-befehl')).toContainText('irm https://claude.ai/install.ps1 | iex');
  await expect(page.locator('#k-adresse')).toHaveValue('https://dorf.example');
  await page.locator('#k-code').fill('123456');
  await page.getByRole('button', { name: 'Koppeln' }).click();
  expect((await aufrufe(page)).find((a) => a.befehl === 'edgar_koppeln')?.args).toEqual({ adresse: 'https://dorf.example', code: '123456' });
});

for (const lage of ['quer', 'hochkant'] as const) {
  test(`E297: Edgar ${lage} – Chat, Taten, Karte auf der Bühne, Klicks`, async ({ page }) => {
    await page.setViewportSize(lage === 'quer' ? { width: 1600, height: 450 } : { width: 450, height: 1600 });
    await oeffnen(page, { gekoppelt: true, claude: 'C:\\Users\\leif\\.local\\bin\\claude.exe' });
    await expect(page.locator('#einrichtung')).toBeHidden();
    await expect(page.locator('#status')).toContainText('14:00 Mathe VO');
    // Anordnung
    const [z, c, b] = [await box(page, '#zimmer'), await box(page, '#chat'), await box(page, '#buehne')];
    if (lage === 'quer') {
      expect(z.x + z.width).toBeLessThanOrEqual(c.x);
      expect(c.x + c.width).toBeLessThanOrEqual(b.x);
    } else {
      expect(z.y + z.height).toBeLessThanOrEqual(b.y);
      expect(b.y + b.height).toBeLessThanOrEqual(c.y);
    }
    await page.locator('#text').fill('Schreib Tee kaufen auf und zeig mir die To-dos');
    await page.locator('#text').press('Enter');
    await expect(page.locator('.nachricht.leif')).toHaveText('Schreib Tee kaufen auf und zeig mir die To-dos');
    await expect(page.locator('.tat').first()).toHaveText('To-do: Tee kaufen');
    await expect(page.locator('.tat svg.ikon').first()).toBeVisible();
    await expect(page.locator('.nachricht.edgar strong')).toHaveText('Tee kaufen');
    await expect(page.locator('.nachricht.edgar li')).toHaveCount(2);
    // fremder Text bleibt Text
    await expect(page.locator('.nachricht.edgar')).toContainText('<img src=x');
    await expect(page.locator('.nachricht.edgar img')).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { __boese?: number }).__boese)).toBeUndefined();
    // Bühne
    await expect(page.locator('#buehne-titel')).toHaveText('Deine To-dos');
    await expect(page.locator('#buehne-inhalt li')).toHaveCount(2);
    await page.locator('#buehne-inhalt li').first().locator('button.haken').click();
    await expect(page.locator('#buehne-inhalt li').first()).toHaveClass(/erledigt/);
    expect((await aufrufe(page)).find((a) => a.befehl === 'edgar_aktion')?.args).toEqual({ art: 'todo_erledigt', daten: { id: 't1', erledigt: true } });
    if (process.env.E2E_BILDER) await page.screenshot({ path: `${process.env.E2E_BILDER}/edgar-programm-${lage}.png` });
    // Bühne leeren → Uhr
    await page.locator('#buehne-leeren').click();
    await expect(page.locator('#buehne-titel')).toHaveText('Bühne');
    await expect(page.locator('.buehne-leer .gross')).toHaveText(/^\d\d:\d\d$/);
  });
}

test('E297: Freigaben nur per Klick von Leif', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 450 });
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  await page.evaluate(() => (window as unknown as { __TAURI_INTERNALS__: { invoke: (b: string, a: unknown) => Promise<unknown> } }).__TAURI_INTERNALS__.invoke('edgar_buehne', { karte: { art: 'freigaben', titel: '' } }));
  await expect(page.locator('#buehne-titel')).toHaveText('Freigaben');
  // „Ja“ fragt erst nach (eigene Rückfrage, kein Browser-Dialog) – Abbrechen tut nichts
  await page.locator('#buehne').getByRole('button', { name: 'Ja' }).click();
  await expect(page.locator('#dialog')).toContainText('Freigeben?');
  await page.locator('#dialog').getByRole('button', { name: 'Abbrechen' }).click();
  await expect(page.locator('#dialog')).toBeHidden();
  expect((await aufrufe(page)).some((a) => a.befehl === 'edgar_aktion')).toBe(false);
  await page.locator('#buehne').getByRole('button', { name: 'Nein' }).click();
  await expect.poll(async () => (await aufrufe(page)).find((a) => a.befehl === 'edgar_aktion')?.args).toEqual({ art: 'freigabe', daten: { id: 'f1', entscheidung: 'nein' } });
  await page.locator('#buehne').getByRole('button', { name: 'Ja' }).click();
  await page.locator('#dialog').getByRole('button', { name: 'Freigeben' }).click();
  await expect.poll(async () => (await aufrufe(page)).filter((a) => a.befehl === 'edgar_aktion').at(-1)?.args).toEqual({ art: 'freigabe', daten: { id: 'f1', entscheidung: 'ja' } });
});

test('E298: Edgar fragt, Leif erlaubt – Hände am PC mit Live-Bild und Not-Aus', async ({ page }) => {
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  await page.evaluate(() => {
    const h = (window as unknown as { __haende: Record<string, unknown> }).__haende;
    h.antrag = { nonce: 'n1', was: 'Steam öffnen und <b>Dota</b> starten', minuten: 10, zeit: Date.now() };
  });
  const hand = page.locator('#hand');
  await expect(hand).toContainText('Edgar möchte an deinen PC');
  await expect(hand).toContainText('<b>Dota</b>'); // fremder Text nie als HTML
  await hand.getByRole('button', { name: 'Erlauben' }).click();
  await expect(hand).toContainText('Hände am PC');
  await expect(hand).toHaveClass(/aktiv/);
  expect((await aufrufe(page)).find((a) => a.befehl === 'edgar_erlauben')?.args).toEqual({ nonce: 'n1', ja: true });
  await expect(page.locator('#app')).toHaveAttribute('data-steuer', 'an');
  // erstes Bild kommt → Bühne zeigt es
  await page.evaluate(() => {
    const h = (window as unknown as { __haende: Record<string, unknown> }).__haende;
    h.letztes = { zeit: Date.now(), tat: 'ansehen', text: '', bild: '5.jpg' };
  });
  await expect(page.locator('#buehne-titel')).toHaveText('Am Steuer');
  await expect(page.locator('.pc-bild img')).toBeVisible();
  if (process.env.E2E_BILDER) await page.screenshot({ path: path.join(process.env.E2E_BILDER, 'edgar-steuer.png') });
  await hand.getByRole('button', { name: 'Not-Aus' }).click();
  await expect(hand).toBeHidden();
  await expect(page.locator('#buehne-titel')).not.toHaveText('Am Steuer');
  expect((await aufrufe(page)).some((a) => a.befehl === 'edgar_notaus')).toBe(true);
});

test('E298: Nein, freie Hand nur nach Rückfrage, Protokoll', async ({ page }) => {
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  await page.evaluate(() => {
    const h = (window as unknown as { __haende: Record<string, unknown> }).__haende;
    h.antrag = { nonce: 'n2', was: 'Mails aufräumen', minuten: 5, zeit: Date.now() };
  });
  await page.locator('#hand').getByRole('button', { name: 'Nein' }).click();
  await expect(page.locator('#hand')).toBeHidden();
  expect((await aufrufe(page)).find((a) => a.befehl === 'edgar_erlauben')?.args).toEqual({ nonce: 'n2', ja: false });
  await page.locator('#knopf-einstellungen').click();
  await expect(page.locator('#notaus-kuerzel')).toHaveText('Strg+Alt+Leertaste');
  await page.getByRole('button', { name: '30 min' }).click();
  await expect(page.locator('#dialog')).toContainText('30 Minuten freie Hand?');
  await page.keyboard.press('Escape'); // Escape = nein
  await expect(page.locator('#dialog')).toBeHidden();
  await expect(page.locator('#einrichtung')).toBeVisible();
  expect((await aufrufe(page)).some((a) => a.befehl === 'edgar_freie_hand')).toBe(false);
  await page.getByRole('button', { name: '30 min' }).click();
  await page.locator('#dialog').getByRole('button', { name: 'Erlauben' }).click();
  await expect.poll(async () => (await aufrufe(page)).find((a) => a.befehl === 'edgar_freie_hand')?.args).toEqual({ minuten: 30 });
  await page.locator('#knopf-einstellungen').click();
  await page.getByRole('button', { name: 'Protokoll' }).click();
  await expect(page.locator('#buehne-titel')).toHaveText('Protokoll (7 Tage)');
  await expect(page.locator('.protokoll')).toContainText('Klick bei 10/20.');
  await page.waitForTimeout(1500); // bleibt stehen, auch wenn abgefragt wird
  await expect(page.locator('#buehne-titel')).toHaveText('Protokoll (7 Tage)');
});

test('E299: 3D-Figur läuft, begrüßt Leif und folgt dem Zustand; ohne WebGL übernimmt die flache Figur', async ({ page, browser }) => {
  await page.setViewportSize({ width: 1600, height: 450 });
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  await expect(page.locator('#app')).toHaveClass(/mit3d/, { timeout: 20_000 });
  await expect(page.locator('canvas#figur3d')).toBeVisible();
  await expect(page.locator('#figur')).toBeHidden();
  type Figur = { stand: () => { zustand: string; bilder: number; aktion: string | null } };
  const figur = () => page.evaluate(() => (window as unknown as { __edgarFigur: Figur }).__edgarFigur.stand());
  await expect.poll(async () => (await figur()).bilder).toBeGreaterThan(2);
  await expect(page.locator('#blase')).toHaveText(/Hallo Leif!|Noch wach\?/);
  // es ist wirklich etwas gezeichnet (nicht nur eine leere Leinwand)
  const farbig = await page.evaluate(async () => {
    const c = document.querySelector('canvas#figur3d') as HTMLCanvasElement;
    // WebGL leert die Leinwand nach jedem Bild → frisch zeichnen und im selben Zug kopieren
    (window as unknown as { __edgarFigur: { vor: (s: number) => void } }).__edgarFigur.vor(0.02);
    const bild = await createImageBitmap(await new Promise<Blob>((r) => c.toBlob((b) => r(b!))));
    const k = new OffscreenCanvas(bild.width, bild.height).getContext('2d')!;
    k.drawImage(bild, 0, 0);
    const d = k.getImageData(0, 0, bild.width, bild.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i]! > 200) n++;
    return n / (d.length / 4);
  });
  expect(farbig).toBeGreaterThan(0.03);
  // Zustand des Kopfs → Figur und Anzeige im Chat-Kopf
  await page.locator('#text').fill('Hallo');
  await page.locator('#text').press('Enter');
  await expect.poll(async () => (await figur()).zustand).toBe('denkt');
  await expect(page.locator('#zustand-text')).toHaveText('denkt nach …');
  await expect(page.locator('.nachricht.edgar strong')).toHaveText('Tee kaufen');
  await expect(page.locator('#app')).toHaveAttribute('data-kopf', 'bereit');
  if (process.env.E2E_BILDER) await page.screenshot({ path: path.join(process.env.E2E_BILDER, 'edgar-3d.png') });

  // ohne WebGL: flache Figur, alles andere geht
  const seite = await browser.newPage({ viewport: { width: 1600, height: 450 } });
  await seite.addInitScript(() => {
    const echt = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, art: string, ...rest: unknown[]) {
      return /webgl/.test(art) ? null : (echt as (...a: unknown[]) => unknown).call(this, art, ...rest);
    } as typeof echt;
  });
  await oeffnen(seite, { gekoppelt: true, claude: '/usr/bin/claude' });
  await expect(seite.locator('#app')).toHaveClass(/ohne3d/, { timeout: 20_000 });
  await expect(seite.locator('#figur')).toBeVisible();
  await expect(seite.locator('#status')).toContainText('14:00 Mathe VO');
  await seite.close();
});

test('E299: Nachricht steht sofort da, Antwort fließt in derselben Blase, Fehler holt den Text zurück', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 450 });
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude', langsamSenden: 700 });
  await expect(page.locator('#status')).toContainText('Mathe VO');
  await expect(page.locator('#senden')).toBeDisabled();
  await page.locator('#text').fill('Was steht an?');
  await expect(page.locator('#senden')).toBeEnabled();
  await page.locator('#text').press('Enter');
  // noch bevor das Programm geantwortet hat
  await expect(page.locator('.nachricht.leif.offen')).toHaveText('Was steht an?', { timeout: 400 });
  await expect(page.locator('#text')).toHaveValue('');
  await expect(page.locator('.nachricht.leif')).toHaveCount(1);
  await expect(page.locator('.nachricht.leif.offen')).toHaveCount(0);
  await expect(page.locator('.nachricht.edgar strong')).toHaveText('Tee kaufen');
  await expect(page.locator('.nachricht.leif')).toHaveCount(1); // nicht doppelt
  // entstehende Antwort: eine Blase, die wächst – und am Ende dieselbe bleibt
  type Hilfen = { __live: (t: string) => void; __antwort: (t: string) => void };
  await page.evaluate(() => (window as unknown as Hilfen).__live('Ich schaue'));
  const liveBlase = page.locator('.nachricht.edgar.live');
  await expect(liveBlase).toHaveText('Ich schaue');
  await liveBlase.evaluate((k) => ((k as HTMLElement).dataset.marke = 'dieselbe'));
  await page.evaluate(() => (window as unknown as Hilfen).__live('Ich schaue **gleich** nach <i>x</i>'));
  await expect(liveBlase).toHaveText('Ich schaue gleich nach <i>x</i>');
  await expect(liveBlase.locator('i')).toHaveCount(0); // fremder Text bleibt Text
  await page.evaluate(() => (window as unknown as Hilfen).__antwort('Ich schaue **gleich** nach. Fertig!'));
  await expect(page.locator('.nachricht.edgar[data-marke="dieselbe"]')).toHaveText('Ich schaue gleich nach. Fertig!');
  await expect(page.locator('.nachricht.edgar.live')).toHaveCount(0);
  await expect(page.locator('.nachricht.edgar')).toHaveCount(2);
  // Senden scheitert → Nachricht verschwindet, Text ist wieder im Feld, Fehler steht da
  await page.locator('#text').fill('Noch was [kaputt]');
  await page.locator('#text').press('Enter');
  await expect(page.locator('.nachricht.fehler')).toContainText('schon zehn Sachen');
  await expect(page.locator('#text')).toHaveValue('Noch was [kaputt]');
  await expect(page.locator('.nachricht.leif')).toHaveCount(1);
});

test('E299: Fenster wartet auf Neues statt im Takt zu fragen – auch mit einem älteren Programm ohne Kennung', async ({ page, browser }) => {
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  await expect(page.locator('#status')).toContainText('Mathe VO');
  const fragen = async (p: Page) => (await aufrufe(p)).filter((a) => a.befehl === 'edgar_neues');
  await page.waitForTimeout(600);
  const vorher = (await fragen(page)).length;
  await page.waitForTimeout(3000);
  const ruhig = (await fragen(page)).length - vorher;
  expect(ruhig, 'in Ruhe höchstens eine Abfrage je Wartezeit').toBeLessThanOrEqual(4);
  const letzte = (await fragen(page)).at(-1)!.args as { kennung: string | null; warten: number };
  expect(letzte.warten).toBe(1500);
  expect(letzte.kennung).toBeTruthy();
  // eine Änderung kommt trotzdem sofort an: Sie beendet die offene Abfrage (nicht erst der nächste Takt)
  const geweckt = () => page.evaluate(() => ((window as unknown as { __geweckt?: number }).__geweckt ?? 0));
  const davor = await geweckt();
  await page.evaluate(async () => {
    const w = window as unknown as { __haende: Record<string, unknown>; __offen?: number };
    // genau dann, wenn eine Abfrage offen ist (zwischen zwei Abfragen liegen nur Millisekunden)
    while (!w.__offen) await new Promise((r) => setTimeout(r, 5));
    w.__haende.antrag = { nonce: 'n9', was: 'Rechner öffnen', minuten: 5, zeit: Date.now() };
  });
  await expect(page.locator('#hand')).toContainText('Rechner öffnen');
  expect(await geweckt()).toBeGreaterThan(davor);

  // älteres Programm: antwortet sofort und ohne Kennung → die Seite fragt in ruhigem Takt, nicht im Kreis
  const alt = await browser.newPage();
  await oeffnen(alt, { gekoppelt: true, claude: '/usr/bin/claude', alt: true });
  await expect(alt.locator('#status')).toContainText('Mathe VO');
  await alt.waitForTimeout(600);
  const a = (await fragen(alt)).length;
  await alt.waitForTimeout(3000);
  expect((await fragen(alt)).length - a).toBeLessThanOrEqual(6);
  await alt.locator('#text').fill('Hallo');
  await alt.locator('#text').press('Enter');
  await expect(alt.locator('.nachricht.edgar strong')).toHaveText('Tee kaufen');
  await alt.close();
});

test('E299: Aussehen – hell/dunkel und Größe je Gerät, ohne Emoji in der Oberfläche', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  await expect(page.locator('#status')).toContainText('Mathe VO');
  const grund = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const dunkel = await grund();
  await page.locator('#knopf-einstellungen').click();
  await page.locator('#e-farbe').getByRole('button', { name: 'Hell' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-farbe', 'hell');
  expect(await grund()).not.toBe(dunkel);
  await page.locator('#e-groesse button[data-wert="115"]').click();
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe('17.25px');
  // bleibt nach dem Neuladen – und gilt schon vor dem ersten Bild (start.js)
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-farbe', 'hell');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe('17.25px');
  await page.locator('#knopf-einstellungen').click();
  await expect(page.locator('#e-farbe button[aria-pressed="true"]')).toHaveText('Hell');
  await page.keyboard.press('Escape');
  await expect(page.locator('#einrichtung')).toBeHidden();
  // Symbole sind Zeichnungen, keine Emoji
  const text = await page.locator('#app').innerText();
  expect(text).not.toMatch(/\p{Extended_Pictographic}/u);
});

test('E299: Ruhe-Bühne zeigt den Tag; ein Haken springt sofort um und zurück, wenn es im Dorf nicht klappt', async ({ page, browser }) => {
  await page.setViewportSize({ width: 1600, height: 450 });
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude', langsamAktion: 700 });
  // Ruhe: große Uhr, daneben „Heute“ – die kleine Uhr im Zimmer wäre doppelt, der Kopf der Bühne ist weg
  await expect(page.locator('.buehne-leer .gross')).toHaveText(/^\d\d:\d\d$/);
  await expect(page.locator('.ruhe-heute li')).toHaveCount(3);
  await expect(page.locator('.ruhe-heute')).toContainText('Mathe VO');
  await expect(page.locator('.buehne-kopf')).toBeHidden();
  await expect(page.locator('.kopfzeile .zeit')).toHaveCSS('opacity', '0');
  // Haken: sofort erledigt, obwohl das Dorf noch nicht geantwortet hat
  const zeile = page.locator('.ruhe-heute li').nth(1);
  await zeile.locator('button.haken').click();
  await expect(zeile).toHaveClass(/erledigt/, { timeout: 400 });
  await expect(zeile.locator('button.haken')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await aufrufe(page)).find((a) => a.befehl === 'edgar_aktion')?.args).toEqual({ art: 'todo_erledigt', daten: { id: 't1', erledigt: true } });
  // nach dem Neuladen bleibt er erledigt (kommt jetzt aus dem Dorf)
  await page.waitForTimeout(1400);
  await expect(page.locator('.ruhe-heute li').nth(1)).toHaveClass(/erledigt/);

  // klappt es im Dorf nicht: Haken springt zurück, eigene Meldung
  const zwei = await (await browser.newContext({ viewport: { width: 1600, height: 450 } })).newPage();
  await oeffnen(zwei, { gekoppelt: true, claude: '/usr/bin/claude', aktionKaputt: true });
  const z2 = zwei.locator('.ruhe-heute li').nth(1);
  await z2.locator('button.haken').click();
  await expect(zwei.locator('#dialog')).toContainText('Das hat nicht geklappt');
  await expect(z2).not.toHaveClass(/erledigt/);
  await expect(z2.locator('button.haken')).toHaveAttribute('aria-pressed', 'false');
  await zwei.context().close();
});

test('E299: kleines Fenster – alles passt hinein, die leere Bühne macht Platz, der Verlauf bleibt am Ende', async ({ page }) => {
  await page.setViewportSize({ width: 430, height: 780 });
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  await expect(page.locator('#app')).toHaveClass(/eng/);
  await expect(page.locator('#buehne')).toBeHidden();
  await expect(page.locator('#uhr')).toHaveCSS('opacity', '1');
  const passt = async () => {
    for (const sel of ['#zimmer', '#chat']) {
      const b = await box(page, sel);
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.y + b.height).toBeLessThanOrEqual(780);
    }
    expect(await page.evaluate(() => document.scrollingElement!.scrollTop)).toBe(0);
  };
  await passt();
  // Karte kommt → Bühne erscheint, alles passt weiter, der Verlauf steht am Ende
  await page.locator('#text').fill('Zeig mir die To-dos');
  await page.locator('#text').press('Enter');
  await expect(page.locator('#buehne-titel')).toHaveText('Deine To-dos');
  await expect(page.locator('#buehne')).toBeVisible();
  await passt();
  const b = await box(page, '#buehne');
  expect(b.y + b.height).toBeLessThanOrEqual(780);
  await expect.poll(() => page.evaluate(() => { const v = document.getElementById('verlauf')!; return v.scrollHeight - v.scrollTop - v.clientHeight; })).toBeLessThan(4);
  // quer und schmal: zwei Spalten ohne Bühne
  await page.locator('#buehne-leeren').click();
  await page.setViewportSize({ width: 900, height: 600 });
  await expect(page.locator('#app')).toHaveClass(/lage-quer/);
  await expect(page.locator('#buehne')).toBeHidden();
  const [z, c] = [await box(page, '#zimmer'), await box(page, '#chat')];
  expect(z.x + z.width).toBeLessThanOrEqual(c.x);
  expect(c.x + c.width).toBeLessThanOrEqual(900);
});

test('E299: Zeitmarke, Adressen als Links, Knopf „Zum Ende“, Pfeil hoch, Nicken', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 450 });
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  await expect(page.locator('#app')).toHaveClass(/mit3d/, { timeout: 20_000 });
  type Figur = { stand(): { aktion: string | null } };
  await expect.poll(() => page.evaluate(() => (window as unknown as { __edgarFigur: Figur }).__edgarFigur.stand().aktion), { timeout: 15_000 }).toBeNull();
  await page.locator('#text').fill('Hallo Edgar');
  await page.locator('#text').press('Enter');
  expect(await page.evaluate(() => (window as unknown as { __edgarFigur: Figur }).__edgarFigur.stand().aktion)).toBe('nicken');
  // Zeitmarke nur einmal (die bestätigte Nachricht bringt keine zweite)
  await expect(page.locator('.zeitmarke')).toHaveCount(1);
  await expect(page.locator('.zeitmarke')).toHaveText(/^Heute \d\d:\d\d$/);
  await expect(page.locator('.nachricht.edgar')).toHaveCount(1);
  await expect(page.locator('.zeitmarke')).toHaveCount(1);
  // Pfeil hoch holt die letzte Nachricht zurück
  await page.locator('#text').press('ArrowUp');
  await expect(page.locator('#text')).toHaveValue('Hallo Edgar');
  await page.locator('#text').fill('');
  // nackte Adresse → Link (nur https, Satzzeichen bleibt draußen), fremder Text bleibt Text
  await page.evaluate(() => (window as unknown as { __antwort: (t: string) => void }).__antwort('Schau auf https://www.beispiel.example/pfad. Nicht: javascript:alert(1) und http://unsicher.example'));
  const link = page.locator('.nachricht.edgar a');
  await expect(link).toHaveCount(1);
  await expect(link).toHaveAttribute('href', 'https://www.beispiel.example/pfad');
  await expect(link).toHaveText('beispiel.example/pfad');
  // viele Antworten, Leif rollt hoch → Knopf „Zum Ende“, mit Punkt, sobald Neues kommt
  await page.evaluate(() => { for (let i = 0; i < 30; i++) (window as unknown as { __antwort: (t: string) => void }).__antwort('Antwort ' + i); });
  await expect(page.locator('.nachricht.edgar')).toHaveCount(32);
  await expect(page.locator('#runter')).not.toHaveClass(/da/);
  await page.evaluate(() => { document.getElementById('verlauf')!.scrollTop = 0; });
  await expect(page.locator('#runter')).toHaveClass(/da/);
  await page.evaluate(() => (window as unknown as { __antwort: (t: string) => void }).__antwort('Noch etwas'));
  await expect(page.locator('#runter')).toHaveClass(/neues/);
  expect(await page.evaluate(() => document.getElementById('verlauf')!.scrollTop)).toBeLessThan(50);
  await page.locator('#runter').click();
  await expect(page.locator('#runter')).not.toHaveClass(/da/);
  await expect.poll(() => page.evaluate(() => { const v = document.getElementById('verlauf')!; return v.scrollHeight - v.scrollTop - v.clientHeight; })).toBeLessThan(4);
});

test('E299: verbogene Einträge halten das Fenster nicht an – die Abfrage läuft weiter, nichts friert ein', async ({ page }) => {
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  await expect(page.locator('#figur3d')).toBeVisible();
  await page.evaluate(() => {
    const e = (window as unknown as { __eintrag: (von: string, text: unknown, karte?: unknown) => void }).__eintrag;
    e('werkzeug', 'notiz', { text: 42 }); // Zahl statt Text
    e('werkzeug', 'constructor', null); // Name, den jedes Objekt erbt
    e('werkzeug', 'pc_tippen', { text: ['a', 'b'] });
    e('werkzeug', 'todo_anlegen', 'kein Objekt');
    e('edgar', 'Zeile eins\u2028Zeile zwei\u2029- Punkt\u2028\u2028Ende'); // Zeilentrenner, die kein „\n“ sind
    e('edgar', 'danach');
  });
  await expect(page.locator('.nachricht.edgar').last()).toHaveText('danach');
  await expect(page.locator('.nachricht.edgar', { hasText: 'Zeile zwei' })).toContainText('Ende');
  await expect(page.locator('.tat')).toHaveCount(4);
  await expect(page.locator('.tat').nth(1)).toContainText('constructor');
  // die Schleife lebt: ein späterer Eintrag kommt an
  await page.evaluate(() => (window as unknown as { __antwort: (t: string) => void }).__antwort('und noch einer'));
  await expect(page.locator('.nachricht.edgar').last()).toHaveText('und noch einer');
});

test('E299: Leerraum ist noch keine Antwort; Stopp, der scheitert, wird gemeldet; die Rückfrage hält den Fokus', async ({ page }) => {
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude', stoppKaputt: true });
  await expect(page.locator('#figur3d')).toBeVisible();
  const live = (t: string) => page.evaluate((text) => (window as unknown as { __live: (t: string) => void }).__live(text), t);
  await live('\n\n ');
  await expect(page.locator('.nachricht.tippt')).toBeVisible();
  await expect(page.locator('.nachricht.live')).toHaveCount(0);
  await live('\n\nHallo');
  await expect(page.locator('.nachricht.live')).toContainText('Hallo');
  await expect(page.locator('.nachricht.live')).toHaveAttribute('aria-hidden', 'true'); // angesagt wird erst die fertige Antwort
  // Stopp scheitert → Leif erfährt es
  await page.locator('#stopp').click();
  const dialog = page.locator('#dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Der Kopf antwortet nicht.');
  // solange die Rückfrage offen ist, ist der Rest nicht bedienbar
  expect(await page.evaluate(() => (document.getElementById('app') as HTMLElement).inert)).toBe(true);
  await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden();
  expect(await page.evaluate(() => (document.getElementById('app') as HTMLElement).inert)).toBe(false);
  await page.evaluate(() => (window as unknown as { __antwort: (t: string) => void }).__antwort('Hallo Leif'));
  await expect(page.locator('.nachricht.edgar').last()).toHaveText('Hallo Leif');
  await expect(page.locator('.nachricht.edgar').last()).not.toHaveAttribute('aria-hidden', 'true');
});

test('E299: Live-Bild lässt sich wegklicken und bleibt weg, „Zusehen“ holt es zurück; der Not-Aus-Knopf bleibt derselbe', async ({ page }) => {
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  const haende = (fn: string) => page.evaluate((code) => new Function('h', code)((window as unknown as { __haende: Record<string, unknown> }).__haende), fn);
  await haende(`h.erlaubnis = { was: 'Steam öffnen', bis: Date.now() + 10 * 60000, frei: false }; h.letztes = { zeit: Date.now(), tat: 'ansehen', text: '', bild: '1.jpg' };`);
  await expect(page.locator('#buehne-titel')).toHaveText('Am Steuer');
  const hand = page.locator('#hand');
  await hand.getByRole('button', { name: 'Not-Aus' }).evaluate((b) => ((b as HTMLElement).dataset.marke = 'x'));
  await page.locator('#buehne-leeren').click();
  await expect(page.locator('#buehne-titel')).not.toHaveText('Am Steuer');
  await expect(hand.getByRole('button', { name: 'Zusehen' })).toBeVisible();
  // das nächste Bild holt die Ansicht NICHT zurück
  await haende(`h.letztes = { zeit: Date.now(), tat: 'klicken', text: 'Klick', bild: '2.jpg' };`);
  await page.waitForTimeout(600);
  await expect(page.locator('#buehne-titel')).not.toHaveText('Am Steuer');
  await hand.getByRole('button', { name: 'Zusehen' }).click();
  await expect(page.locator('#buehne-titel')).toHaveText('Am Steuer');
  await expect(hand.getByRole('button', { name: 'Zusehen' })).toHaveCount(0);
  // die Minute läuft um: nur der Text ändert sich, der Knopf wird nicht neu gebaut
  await hand.getByRole('button', { name: 'Not-Aus' }).evaluate((b) => ((b as HTMLElement).dataset.marke = 'y'));
  await page.evaluate(() => {
    const echt = Date.now;
    Date.now = () => echt() + 3 * 60_000;
  });
  await haende(`h.letztes = { zeit: 1, tat: 'ansehen', text: '', bild: '3.jpg' };`);
  await expect(hand.locator('.rest')).toContainText('noch 7 min');
  await expect(hand.getByRole('button', { name: 'Not-Aus' })).toHaveAttribute('data-marke', 'y');
});

test('E299: nimmt die Grafik den Zeichner weg, kommt die Figur zurück – bleibt er weg, übernimmt die flache Figur', async ({ page }) => {
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  await expect(page.locator('#app')).toHaveClass(/mit3d/);
  type Figur = { stand: () => { bilder: number; verloren: boolean } };
  const stand = () => page.evaluate(() => (window as unknown as { __edgarFigur: Figur | null }).__edgarFigur?.stand() ?? null);
  const kann = await page.evaluate(() => {
    const gl = (document.getElementById('figur3d') as HTMLCanvasElement).getContext('webgl2');
    const e = gl?.getExtension('WEBGL_lose_context');
    (window as unknown as { __verlust: unknown }).__verlust = e;
    return !!e;
  });
  test.skip(!kann, 'diese Grafik kann den Verlust nicht nachstellen');
  await page.evaluate(() => (window as unknown as { __verlust: { loseContext(): void } }).__verlust.loseContext());
  await expect.poll(async () => (await stand())?.verloren).toBe(true);
  await page.evaluate(() => (window as unknown as { __verlust: { restoreContext(): void } }).__verlust.restoreContext());
  await expect.poll(async () => (await stand())?.verloren).toBe(false);
  const vorher = (await stand())!.bilder;
  await page.evaluate(() => (window as unknown as { __edgarFigur: { winken(): void } }).__edgarFigur.winken());
  await expect.poll(async () => (await stand())!.bilder).toBeGreaterThan(vorher + 3);
  // jetzt bleibt er weg → nach ein paar Sekunden steht die flache Figur da
  await page.evaluate(() => (window as unknown as { __verlust: { loseContext(): void } }).__verlust.loseContext());
  await expect(page.locator('#app')).toHaveClass(/ohne3d/, { timeout: 9000 });
  await expect(page.locator('#figur')).toBeVisible();
  await expect(page.locator('#figur3d')).toBeHidden();
});

test('E299: three.js liegt unverändert bei (Bytes wie im Paket)', () => {
  const paket = path.resolve(HIER, '../node_modules/three');
  for (const datei of ['three.module.min.js', 'three.core.min.js']) {
    expect(readFileSync(path.join(ORDNER, 'vendor', datei)).equals(readFileSync(path.join(paket, 'build', datei))), datei).toBe(true);
  }
  expect(readFileSync(path.join(ORDNER, 'vendor', 'LICENSE-three.txt')).equals(readFileSync(path.join(paket, 'LICENSE')))).toBe(true);
});
