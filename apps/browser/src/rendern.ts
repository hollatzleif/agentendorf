import crypto from 'node:crypto';
import { chromium, type Browser } from 'playwright-core';
import { adresseSperren, type SperrOptionen } from './netzsperre.js';

/**
 * E275: allgemeiner Renderer für Agenten (`web_rendern`). Eigener Container ohne Moodle-Zugang:
 * je Aufruf ein frischer Kontext (keine Cookies, nichts bleibt), nur GET/HEAD, keine Formulare, keine Downloads,
 * kein WebSocket, jede Anfrage durch die Netzsperre (nur öffentliche Adressen).
 */

export class RenderFehler extends Error {}

export interface RenderAuftrag {
  url: string;
  warten_auf?: string;
  klicken?: string[];
  scrollen?: boolean;
}

export interface RenderAntwort {
  schluessel: string;
  url: string;
  typ: string;
  status: number;
  groesse: number;
}

export interface RenderErgebnis {
  url: string;
  titel: string;
  text: string;
  textLaenge: number;
  antworten: RenderAntwort[];
  eingebettet: { schluessel: string; id: string | null; typ: string; groesse: number }[];
  blockiert: string[];
  hinweise: string[];
  /** unter diesem Zeichen liegen Antworten/eingebettetes JSON 5 min zum Abholen bereit */
  abholung: string;
}

const MAX_TEXT = 2 * 1024 * 1024;
const MAX_INHALT = 20 * 1024 * 1024;
const MAX_ANTWORTEN = 200;
const GESAMT_MS = 45_000;
const HALTEN_MS = 5 * 60_000;

export interface RendererOptionen extends SperrOptionen {
  executablePath?: string;
  log?: (t: string) => void;
}

interface Abholung {
  bis: number;
  inhalte: Map<string, { typ: string; daten: Buffer }>;
}

export class Renderer {
  private browser: Browser | null = null;
  private start: Promise<Browser> | null = null;
  private abholungen = new Map<string, Abholung>();
  private laufend = 0;

  constructor(private o: RendererOptionen = {}) {}

  private async browserHolen(): Promise<Browser> {
    if (this.browser?.isConnected()) return this.browser;
    this.start ??= chromium.launch({ headless: true, executablePath: this.o.executablePath, args: ['--disable-dev-shm-usage'] });
    try {
      this.browser = await this.start;
      return this.browser;
    } finally {
      this.start = null;
    }
  }

  private aufraeumen() {
    const jetzt = Date.now();
    for (const [k, a] of this.abholungen) if (a.bis < jetzt) this.abholungen.delete(k);
  }

  async rendern(auftrag: RenderAuftrag): Promise<RenderErgebnis> {
    this.aufraeumen();
    if (this.laufend >= 2) throw new RenderFehler('Der Renderer ist gerade belegt – bitte gleich noch einmal.');
    const grund = await adresseSperren(auftrag.url, this.o);
    if (grund) throw new RenderFehler(`Adresse gesperrt: ${grund}`);
    if (!/^https?:/i.test(auftrag.url)) throw new RenderFehler('Nur http(s)-Adressen.');
    const klicken = (auftrag.klicken ?? []).slice(0, 10);
    this.laufend++;
    const browser = await this.browserHolen();
    const k = await browser.newContext({
      locale: 'de-AT',
      timezoneId: 'Europe/Vienna',
      viewport: { width: 1366, height: 900 },
      acceptDownloads: false,
      serviceWorkers: 'block',
      javaScriptEnabled: true,
    });
    const blockiert: string[] = [];
    const hinweise: string[] = [];
    const antworten: RenderAntwort[] = [];
    const inhalte = new Map<string, { typ: string; daten: Buffer }>();
    const sperren = (z: string) => {
      if (blockiert.length < 50) blockiert.push(z);
    };
    try {
      k.setDefaultTimeout(20_000);
      await k.route('**/*', async (route) => {
        const r = route.request();
        const m = r.method();
        if (m !== 'GET' && m !== 'HEAD') {
          sperren(`${m} ${r.url().slice(0, 140)} – nur lesen (kein Formular, kein Absenden)`);
          return route.abort('blockedbyclient');
        }
        const g = await adresseSperren(r.url(), this.o);
        if (g) {
          sperren(`${r.url().slice(0, 140)} – ${g}`);
          return route.abort('blockedbyclient');
        }
        return route.continue();
      });
      await k.routeWebSocket(/.*/, (ws) => ws.close());
      const page = await k.newPage();
      page.on('popup', (p) => void p.close().catch(() => undefined));
      page.on('response', (res) => {
        const art = res.request().resourceType();
        if ((art !== 'xhr' && art !== 'fetch') || antworten.length >= MAX_ANTWORTEN) return;
        const typ = res.headers()['content-type'] ?? '';
        const eintrag: RenderAntwort = { schluessel: `a${antworten.length + 1}`, url: res.url().slice(0, 500), typ, status: res.status(), groesse: 0 };
        antworten.push(eintrag);
        void res
          .body()
          .then((b) => {
            eintrag.groesse = b.length;
            if (b.length <= MAX_INHALT) inhalte.set(eintrag.schluessel, { typ, daten: b });
          })
          .catch(() => undefined);
      });
      const ende = Date.now() + GESAMT_MS;
      const rest = () => Math.max(1000, ende - Date.now());
      await page.goto(auftrag.url, { waitUntil: 'domcontentloaded', timeout: rest() });
      await page.waitForLoadState('networkidle', { timeout: Math.min(8000, rest()) }).catch(() => hinweise.push('Seite wurde nicht ganz ruhig (networkidle) – Text kann unvollständig sein.'));
      if (auftrag.warten_auf) {
        await page.waitForSelector(auftrag.warten_auf, { timeout: Math.min(15_000, rest()) }).catch(() => hinweise.push(`„${auftrag.warten_auf}“ ist nicht erschienen.`));
      }
      for (const sel of klicken) {
        try {
          const ziel = page.locator(sel).first();
          const verboten = await ziel.evaluate((el) => {
            const e = el as HTMLElement & { type?: string; form?: HTMLFormElement | null };
            if (e.tagName === 'FORM') return true;
            if ((e.tagName === 'BUTTON' || e.tagName === 'INPUT') && (e.type ?? '').toLowerCase() === 'submit' && e.form) return true;
            return false;
          }, undefined, { timeout: Math.min(8000, rest()) });
          if (verboten) {
            hinweise.push(`Klick auf „${sel}“ abgelehnt: Formular absenden ist nicht erlaubt.`);
            continue;
          }
          await ziel.click({ timeout: Math.min(8000, rest()) });
          await page.waitForLoadState('networkidle', { timeout: Math.min(5000, rest()) }).catch(() => undefined);
        } catch (e) {
          hinweise.push(`Klick auf „${sel}“ ging nicht: ${(e as Error).message.split('\n')[0]}`);
        }
      }
      if (auftrag.scrollen) {
        let vorher = -1;
        for (let i = 0; i < 30 && Date.now() < ende - 2000; i++) {
          const hoehe = await page.evaluate(() => {
            window.scrollTo(0, document.body.scrollHeight);
            return document.body.scrollHeight;
          });
          if (hoehe === vorher) break;
          vorher = hoehe;
          await page.waitForTimeout(700);
        }
      }
      const seite = await page.evaluate(() => {
        const skripte = [...document.querySelectorAll('script[type="application/json"], script[type="application/ld+json"]')].map((s) => ({
          id: s.id || null,
          typ: s.getAttribute('type') ?? '',
          text: s.textContent ?? '',
        }));
        return { titel: document.title, text: document.body?.innerText ?? '', url: location.href, skripte };
      });
      const eingebettet = seite.skripte.map((s, i) => {
        const daten = Buffer.from(s.text, 'utf8');
        const schluessel = `e${i + 1}`;
        if (daten.length <= MAX_INHALT) inhalte.set(schluessel, { typ: 'application/json', daten });
        return { schluessel, id: s.id, typ: s.typ, groesse: daten.length };
      });
      const abholung = crypto.randomBytes(12).toString('hex');
      this.abholungen.set(abholung, { bis: Date.now() + HALTEN_MS, inhalte });
      return {
        url: seite.url,
        titel: seite.titel.slice(0, 300),
        text: seite.text.slice(0, MAX_TEXT),
        textLaenge: seite.text.length,
        antworten,
        eingebettet,
        blockiert,
        hinweise,
        abholung,
      };
    } catch (e) {
      if (e instanceof RenderFehler) throw e;
      throw new RenderFehler(`Seite ließ sich nicht laden: ${(e as Error).message.split('\n')[0]}`);
    } finally {
      this.laufend--;
      await k.close().catch(() => undefined);
    }
  }

  /** eine mitgeschnittene Antwort bzw. ein eingebettetes JSON abholen */
  inhalt(abholung: string, schluessel: string): { typ: string; daten: Buffer } {
    this.aufraeumen();
    const a = this.abholungen.get(abholung);
    if (!a) throw new RenderFehler('Abholung abgelaufen (5 min) – Seite bitte neu rendern.');
    const x = a.inhalte.get(schluessel);
    if (!x) throw new RenderFehler(`Unbekannter Schlüssel ${schluessel} (oder größer als 20 MB).`);
    return x;
  }

  async beenden() {
    await this.browser?.close().catch(() => undefined);
    this.browser = null;
  }
}
