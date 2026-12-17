import crypto from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { DB } from './db.js';
import type { Uhr } from './uhr.js';
import type { VaultDienst } from './vault/dienst.js';
import { ersetzen, textPruefen } from './agenten/gedaechtnis.js';
import { DorfFehler } from './fehler.js';

/**
 * E309/E310 – Edgar ist ein eigenes Programm auf Leifs PC (apps/programm, Produkt „Edgar“). Er spricht mit dem Dorf nur
 * über die Geräte-API (gekoppelt wie der Cardputer). Hier steht, was das Dorf für ihn hält:
 *
 * - Gedächtnis und Persönlichkeit im Vault (Rathaus/edgar/memory.md pflegt Edgar, personality.md nur Leif). Das Programm
 *   holt beide vor jedem Zug und schreibt das Gedächtnis mit basisVersion zurück (409 bei Leifs gleichzeitiger Änderung).
 * - Weg-Modus (E310): Ist Leif weg (abgemeldet/gesperrt, lange keine Eingabe oder Knopf „Ich gehe“), meldet Edgar das
 *   hierher. Leif schreibt ihm dann über Telegram (/edgar … oder Antwort auf eine seiner Nachrichten); Edgar holt die Post
 *   ab und antwortet über Telegram. Anträge für seine Hände am PC kommen mit signierten Knöpfen (10 min gültig, genau
 *   einmal, nur für den offenen Antrag) – Edgar fragt die Entscheidung ab. Telegram ist nur der Bote: Was Edgar am PC darf,
 *   entscheidet weiter das Programm (haende.rs).
 *
 * Alles in dorf_stand 'edgar_post' (ein Nutzer, wenige Einträge).
 */
export const EDGAR_GEDAECHTNIS = 'Rathaus/edgar/memory.md';
export const EDGAR_PERSOENLICHKEIT = 'Rathaus/edgar/personality.md';
/** bis E308 hieß das Gedächtnis so – wird beim Start einmal umbenannt */
export const EDGAR_GEDAECHTNIS_ALT = 'Rathaus/edgar/gedaechtnis.md';
export const MAX_EDGAR_GEDAECHTNIS = 12_000;
/** Kennung in telegram_verlauf: Nachrichten von Edgar – eine Antwort darauf geht an Edgar */
export const EDGAR_TELEGRAM = 'edgar';
/** So lange gilt ein Antrag per Telegram (Leifs Zusage: 10 min) */
export const ANTRAG_GILT_MS = 10 * 60_000;
/** Schutz vor Schleifen: so viele Telegram-Nachrichten darf Edgar je Stunde schicken */
export const MELDUNGEN_JE_STUNDE = 30;
/** Edgar gilt als erreichbar, wenn er so kürzlich Post abgeholt hat */
export const ERREICHBAR_MS = 2 * 60_000;
const SCHLUESSEL = 'edgar_post';
const POST_MAX = 30;

interface Antrag {
  nonce: string;
  was: string;
  erstellt: number;
  bis: number;
  /** null = offen */
  ja: boolean | null;
}
interface Stand {
  weg: boolean;
  seit: number;
  grund: string;
  /** zuletzt Post abgeholt */
  gesehen: number;
  nachrichten: { id: string; text: string; zeit: number }[];
  antraege: Antrag[];
  meldungen: number[];
}
const LEER: Stand = { weg: false, seit: 0, grund: '', gesehen: 0, nachrichten: [], antraege: [], meldungen: [] };

/** Klartext – den Telegram-Satz (HTML, Knöpfe) baut der Bot */
export type EdgarMeldung = { art: 'weg'; grund: string } | { art: 'nachricht'; text: string } | { art: 'antrag'; nonce: string; was: string; bis: number };

export class EdgarDienst {
  /** Telegram hängt sich hier an (telegram/bot.ts) */
  beiMeldung: ((m: EdgarMeldung) => Promise<void>)[] = [];

  constructor(private o: { db: DB; uhr: Uhr; vault: VaultDienst }) {}

  stand(): Stand {
    const z = this.o.db.prepare('SELECT wert FROM dorf_stand WHERE schluessel = ?').get(SCHLUESSEL) as { wert: string } | undefined;
    try {
      return { ...LEER, ...(z ? (JSON.parse(z.wert) as Partial<Stand>) : {}) };
    } catch {
      return { ...LEER };
    }
  }

  private speichern(s: Stand) {
    const jetzt = this.o.uhr.jetzt();
    s.antraege = s.antraege.filter((a) => a.bis > jetzt - 24 * 3_600_000).slice(-20);
    s.meldungen = s.meldungen.filter((t) => t > jetzt - 3_600_000);
    s.nachrichten = s.nachrichten.slice(-POST_MAX);
    this.o.db.prepare('INSERT INTO dorf_stand (schluessel, wert) VALUES (?, ?) ON CONFLICT(schluessel) DO UPDATE SET wert = excluded.wert').run(SCHLUESSEL, JSON.stringify(s));
  }

  private async melden(m: EdgarMeldung) {
    for (const f of this.beiMeldung) await f(m).catch(() => undefined);
  }

  // ---- Dateien im Vault ----

  async dateien() {
    const lesen = async (p: string) => {
      const d = await this.o.vault.lesen(p).catch(() => null);
      return d ? { pfad: p, text: d.inhalt, version: d.version } : null;
    };
    return { memory: await lesen(EDGAR_GEDAECHTNIS), personality: await lesen(EDGAR_PERSOENLICHKEIT) };
  }

  async memorySchreiben(text: string, basisVersion: string | null) {
    const t = text.trim();
    const f = textPruefen(t, MAX_EDGAR_GEDAECHTNIS);
    if (f) throw new DorfFehler(400, f);
    const r = await ersetzen(this.o.vault, this.o.uhr, EDGAR_GEDAECHTNIS, `${t}\n`, basisVersion);
    return { version: r.version };
  }

  // ---- Weg-Modus ----

  async wegSetzen(weg: boolean, grund: string) {
    const s = this.stand();
    const jetzt = this.o.uhr.jetzt();
    s.gesehen = jetzt;
    if (s.weg === weg) {
      this.speichern(s);
      return { weg, seit: s.seit };
    }
    s.weg = weg;
    s.seit = jetzt;
    s.grund = grund;
    if (!weg) s.antraege = s.antraege.map((a) => (a.ja === null ? { ...a, bis: Math.min(a.bis, jetzt) } : a)); // zurück → offene Anträge entscheidet Leif am PC
    this.speichern(s);
    if (weg) await this.melden({ art: 'weg', grund });
    return { weg, seit: jetzt };
  }

  /** Edgar schickt Leif eine Telegram-Nachricht (Antwort, Bericht) */
  async nachricht(text: string) {
    const s = this.stand();
    const jetzt = this.o.uhr.jetzt();
    s.meldungen = s.meldungen.filter((t) => t > jetzt - 3_600_000);
    if (s.meldungen.length >= MELDUNGEN_JE_STUNDE) throw new DorfFehler(429, `Höchstens ${MELDUNGEN_JE_STUNDE} Telegram-Nachrichten je Stunde.`);
    s.meldungen.push(jetzt);
    s.gesehen = jetzt;
    this.speichern(s);
    await this.melden({ art: 'nachricht', text });
    return { ok: true };
  }

  /** Antrag für Edgars Hände auch per Telegram (Knöpfe signiert der Bot) */
  async antrag(nonce: string, was: string) {
    const s = this.stand();
    const jetzt = this.o.uhr.jetzt();
    if (s.antraege.some((a) => a.nonce === nonce)) return { ok: true, bis: s.antraege.find((a) => a.nonce === nonce)!.bis };
    const a: Antrag = { nonce, was, erstellt: jetzt, bis: jetzt + ANTRAG_GILT_MS, ja: null };
    s.antraege.push(a);
    s.gesehen = jetzt;
    this.speichern(s);
    await this.melden({ art: 'antrag', nonce, was, bis: a.bis });
    return { ok: true, bis: a.bis };
  }

  /**
   * Post abholen: Leifs Nachrichten (per Telegram) und entschiedene Anträge. `quittung` = ids, die Edgar schon hat (aus
   * dem letzten Abruf) – erst dann fallen sie weg; geht eine Antwort verloren, kommen sie beim nächsten Mal noch einmal.
   */
  post(quittung: string[]) {
    const s = this.stand();
    const jetzt = this.o.uhr.jetzt();
    const q = new Set(quittung);
    s.nachrichten = s.nachrichten.filter((n) => !q.has(n.id));
    s.antraege = s.antraege.filter((a) => !(a.ja !== null && q.has(`antrag:${a.nonce}`)));
    s.gesehen = jetzt;
    this.speichern(s);
    return {
      weg: s.weg,
      nachrichten: s.nachrichten,
      entscheidungen: s.antraege.filter((a) => a.ja !== null).map((a) => ({ id: `antrag:${a.nonce}`, nonce: a.nonce, ja: a.ja })),
    };
  }

  // ---- Telegram (Leif) ----

  /** Leif schreibt Edgar per Telegram */
  vonLeif(text: string) {
    const s = this.stand();
    const jetzt = this.o.uhr.jetzt();
    s.nachrichten.push({ id: crypto.randomUUID(), text: text.slice(0, 4000), zeit: jetzt });
    this.speichern(s);
    return { erreichbar: jetzt - s.gesehen < ERREICHBAR_MS, gesehen: s.gesehen, weg: s.weg };
  }

  /** Leifs Knopf Erlauben/Nein – genau einmal, nur innerhalb von 10 min */
  entscheiden(nonce: string, ja: boolean): 'ok' | 'abgelaufen' | 'schon' | 'unbekannt' {
    const s = this.stand();
    const a = s.antraege.find((x) => x.nonce === nonce);
    if (!a) return 'unbekannt';
    if (a.ja !== null) return 'schon';
    if (this.o.uhr.jetzt() > a.bis) return 'abgelaufen';
    a.ja = ja;
    this.speichern(s);
    return 'ok';
  }

  /** Status für /edgar ohne Text */
  status() {
    const s = this.stand();
    return { weg: s.weg, seit: s.seit, gesehen: s.gesehen, erreichbar: this.o.uhr.jetzt() - s.gesehen < ERREICHBAR_MS, wartend: s.nachrichten.length };
  }
}

/** Geräte-API für das Programm Edgar (nur Bearer-Schlüssel eines gekoppelten Geräts, wie alles unter /api/geraet/) */
export function edgarGeraetRouten(app: FastifyInstance, edgar: EdgarDienst, schreiben: <T>(pfad: string, f: (req: FastifyRequest) => Promise<T>) => void) {
  app.get('/api/geraet/edgar/dateien', async () => edgar.dateien());
  schreiben('/api/geraet/edgar/memory', async (req) => {
    const b = z.object({ text: z.string().max(MAX_EDGAR_GEDAECHTNIS + 1000), basisVersion: z.string().max(100).nullable() }).parse(req.body);
    return edgar.memorySchreiben(b.text, b.basisVersion);
  });
  schreiben('/api/geraet/edgar/weg', async (req) => {
    const b = z.object({ weg: z.boolean(), grund: z.string().max(80).default('') }).parse(req.body);
    return edgar.wegSetzen(b.weg, b.grund.replace(/[\u0000-\u001f]/g, ''));
  });
  schreiben('/api/geraet/edgar/nachricht', async (req) => {
    const b = z.object({ text: z.string().min(1).max(3500) }).parse(req.body);
    return edgar.nachricht(b.text);
  });
  schreiben('/api/geraet/edgar/antrag', async (req) => {
    const b = z.object({ nonce: z.string().regex(/^[0-9a-f]{16}$/), was: z.string().min(1).max(500) }).parse(req.body);
    return edgar.antrag(b.nonce, b.was);
  });
  // kein „schreiben“: die Quittung macht den Abruf wiederholbar
  app.post('/api/geraet/edgar/post', async (req) => {
    const b = z.object({ quittung: z.array(z.string().max(100)).max(100).default([]) }).parse(req.body ?? {});
    return edgar.post(b.quittung);
  });
}
