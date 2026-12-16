import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

/**
 * E297: Edgars lokales Fenster im Programm (apps/programm/einrichten/edgar/). Die Seite läuft hier ohne Tauri –
 * `__TAURI_INTERNALS__.invoke` ist nachgebaut und spielt Edgar (Kopf + Dorf) nach. Geprüft: Einrichtung, Anordnung
 * quer/hochkant, Chat mit Taten, Karte auf der Bühne, Leifs Klicks gehen als edgar_aktion raus, fremder Text wird
 * nie als HTML gesetzt. Mit E2E_BILDER=<ordner> legt der Test Fotos ab.
 */
const SEITE = pathToFileURL(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../programm/einrichten/edgar/index.html')).href;

async function oeffnen(page: Page, stand: { gekoppelt: boolean; claude: string | null }) {
  await page.addInitScript((st) => {
    const w = window as unknown as Record<string, unknown>;
    const aufrufe: { befehl: string; args: unknown }[] = [];
    let nr = 0;
    let zustand = 'bereit';
    let buehne: unknown = null;
    let buehneNr = 0;
    const eintraege: Record<string, unknown>[] = [];
    const neu = (von: string, text: string, karte?: unknown) => eintraege.push({ nr: ++nr, von, text, zeit: Date.now(), karte });
    const todos = [
      { id: 't1', titel: 'Mathe Übung 3', faellig: '2026-12-17', wichtig: true, erledigt: false, schritte: [] },
      { id: 't2', titel: 'Tee kaufen', faellig: null, wichtig: false, erledigt: false, schritte: [] },
    ];
    w.__aufrufe = aufrufe;
    w.__TAURI_INTERNALS__ = {
      invoke: async (befehl: string, args: Record<string, unknown> = {}) => {
        aufrufe.push({ befehl, args });
        switch (befehl) {
          case 'edgar_stand':
            return { ...st, dorf: 'https://dorf.example/', edge: false, version: '0.1.0', betriebssystem: 'windows' };
          case 'edgar_neues': {
            const seit = Number(args.seit);
            return { eintraege: eintraege.filter((e) => (e.nr as number) > seit), neuBegonnen: false, nr, zustand, live: '', wartend: 0, buehne, buehneNr };
          }
          case 'edgar_senden': {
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
            if (args.art === 'freigaben') return { freigaben: [{ id: 'f1', titel: 'Datei in Uni schreiben', gebaeude: 'Uni', text: 'Notizen ablegen' }] };
            return {};
          case 'edgar_aktion':
            if ((args as { art: string }).art === 'todo_erledigt') todos[0]!.erledigt = true;
            return null;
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
    await expect(page.locator('#status')).toContainText('📅 14:00 Mathe VO');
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
    await expect(page.locator('.tat').first()).toHaveText('➕ To-do: Tee kaufen');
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
  await page.getByRole('button', { name: 'Nein' }).click();
  await expect.poll(async () => (await aufrufe(page)).find((a) => a.befehl === 'edgar_aktion')?.args).toEqual({ art: 'freigabe', daten: { id: 'f1', entscheidung: 'nein' } });
});
