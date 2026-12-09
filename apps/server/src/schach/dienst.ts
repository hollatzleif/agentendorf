import { Readable } from 'node:stream';
import { createInterface } from 'node:readline';
import zlib from 'node:zlib';
import { Chess } from 'chess.js';
import { z } from 'zod';
import {
  BERICHT_KLASSEN,
  KLASSE_NAG,
  KLASSE_TEXT,
  type BerichtKlasse,
  MAIA_STUFEN,
  MOTIV_THEMEN,
  MOTIV_TEXT,
  partieGenauigkeit,
  pgnSchreiben,
  phase as phaseVon,
  SCHACH_STANDARD,
  type FehlerMotiv,
  type Phase,
  type SchachEinstellungen,
  type SchachEndspiel,
  type SchachEroeffnung,
  type SchachFehlerEintrag,
  type SchachFehlerStatistik,
  type SchachPartieInfo,
  type SchachPartieSpeichern,
  type SchachRaetsel,
  type SchachRaetselStand,
  type SchachRepertoire,
  type ZugEinstufung,
} from '@dorf/shared/schach';
import type { DB } from '../db.js';
import { DorfFehler } from '../fehler.js';
import type { LiveHub } from '../live.js';
import type { Uhr } from '../uhr.js';
import type { VaultDienst } from '../vault/dienst.js';
import { tagIn } from '../zeit.js';
import { naechsteWiederholung, type Bewertung } from '../karten.js';
import type { ServerEngine } from './engine.js';
import { repertoireLesen } from './repertoire.js';

/**
 * E279–E281 Schachhaus. Partien liegen als PGN im Vault (Schachhaus/partien/), die DB führt Kennzahlen, den Fehlerkatalog,
 * die Rätsel (Lichess-Auszug, CC0, + Leifs eigene Fehler) und den Wiederholungs-Stand (SM-2 wie die Karteikarten).
 * Nach draußen geht nur, was Leif anstößt: Rätsel-Import (database.lichess.org), Eröffnungs-Explorer und Endspiel-
 * Datenbank (Lichess, nur die Stellung als FEN) – mit Zwischenspeicher, damit dieselbe Stellung nicht zweimal abgefragt wird.
 */
export const SCHACH_GEBAEUDE = 'Schachhaus';
export const RAETSEL_URL = 'https://database.lichess.org/lichess_db_puzzle.csv.zst';
export const EXPLORER_URL = 'https://explorer.lichess.ovh/masters';
export const TABLEBASE_URL = 'https://tablebase.lichess.ovh/standard';
/** so viele Lichess-Rätsel übernimmt der Import höchstens (beliebt, oft gespielt, Rating sicher) */
export const RAETSEL_MAX = 400_000;
export const RAETSEL_FILTER = { minBeliebtheit: 80, minGespielt: 300, maxAbweichung: 100 };
const EINSTELLUNGEN = 'schach_einstellungen';
const RAETSEL_ELO = 'schach_raetsel_elo';
const IMPORT_STAND = 'schach_raetsel_import';
const CACHE_TAGE = 30;
const TAG = 86_400_000;

const EinstellungenZod = z
  .object({
    elo: z.number().int().min(400).max(2800),
    gegner: z.enum(['stockfish', 'maia']),
    maiaElo: z.number().int().refine((x) => (MAIA_STUFEN as readonly number[]).includes(x), 'Maia gibt es für 1100 bis 1900 in Hunderter-Schritten'),
    lernmodus: z.boolean(),
    urteilSofort: z.boolean(),
    leiste: z.boolean(),
    berichtAuto: z.boolean(),
  })
  .strict();

const ZugUrteilZod = z
  .object({
    einstufung: z.enum(['bester', 'gut', 'ungenau', 'fehler', 'patzer']),
    verlust: z.number().min(0).max(100),
    motiv: z.enum(Object.keys(MOTIV_TEXT) as [FehlerMotiv, ...FehlerMotiv[]]).nullable(),
    besterSan: z.string().max(12).nullable(),
    besterUci: z.string().regex(/^[a-h][1-8][a-h][1-8][qrbn]?$/).nullable(),
    text: z.string().max(600),
  })
  .strict();

const Uci = z.string().regex(/^[a-h][1-8][a-h][1-8][qrbn]?$/);
const WertZod = z.union([z.object({ cp: z.number().min(-100_000).max(100_000) }).strict(), z.object({ matt: z.number().int().min(-500).max(500) }).strict()]);
const PhaseZod = z.enum(['eroeffnung', 'mittelspiel', 'endspiel']);
const KlasseZod = z.enum(BERICHT_KLASSEN as unknown as [BerichtKlasse, ...BerichtKlasse[]]);
/** E288: Bericht je Zug (beide Seiten) */
const ZugBerichtZod = z
  .object({
    klasse: KlasseZod,
    text: z.string().max(900),
    verlust: z.number().min(0).max(100),
    chance: z.number().min(0).max(100),
    besterSan: z.string().max(12).nullable(),
    besterUci: Uci.nullable(),
    pvSan: z.array(z.string().min(2).max(10)).max(12),
    wert: WertZod,
    phase: PhaseZod,
  })
  .strict();
const Prozent = z.number().min(0).max(100).nullable();
const JePhase = z.object({ eroeffnung: Prozent, mittelspiel: Prozent, endspiel: Prozent }).strict();
const Zahlen = z.record(KlasseZod, z.number().int().min(0).max(600));
const PartieBerichtZod = z
  .object({
    tiefe: z.number().int().min(1).max(40),
    buchGeprueft: z.boolean(),
    erstellt: z.number().int().min(0),
    genauigkeit: z.object({ w: Prozent, b: Prozent }).strict(),
    phasen: z.object({ w: JePhase, b: JePhase }).strict(),
    zahlen: z.object({ w: Zahlen, b: Zahlen }).strict(),
  })
  .strict();

export const PartieZod = z
  .object({
    id: z.string().regex(/^[0-9a-zA-Z-]{8,64}$/),
    farbe: z.enum(['w', 'b']),
    gegner: z.string().min(1).max(60),
    ergebnis: z.enum(['1-0', '0-1', '1/2-1/2', '*']),
    grund: z.string().max(80).optional(),
    modus: z.enum(['spiel', 'endspiel']),
    startFen: z.string().max(100).optional(),
    zuege: z
      .array(
        z
          .object({
            san: z.string().min(2).max(10),
            uci: z.string().regex(/^[a-h][1-8][a-h][1-8][qrbn]?$/),
            fenVorher: z.string().max(100),
            weissProzent: z.number().min(0).max(100).nullable(),
            urteil: ZugUrteilZod.optional(),
            bericht: ZugBerichtZod.optional(),
          })
          .strict(),
      )
      .max(600),
    bericht: PartieBerichtZod.optional(),
  })
  .strict();

function holenMitGrenze(holen: typeof fetch, url: string, ms = 8000) {
  return holen(url, { headers: { accept: 'application/json', 'user-agent': 'Agentendorf-Schachhaus' }, signal: AbortSignal.timeout(ms) });
}

export class Schachhaus {
  private importLaeuft = false;

  constructor(
    private o: {
      db: DB;
      uhr: Uhr;
      vault: VaultDienst;
      hub: LiveHub;
      engine: ServerEngine;
      holen?: typeof fetch;
      /** Quelle des Rätsel-Imports (Standard: database.lichess.org; die Browser-Tests nehmen eine kleine CSV) */
      raetselUrl?: string;
      /** E281: Maia im Rechenraum (lc0) */
      maia?: { zug: (fen: string, elo: number) => Promise<string>; policy?: (fen: string, elo: number) => Promise<{ zug: string; p: number }[]>; da: () => boolean };
    },
  ) {}

  private get holen() {
    return this.o.holen ?? fetch;
  }

  get engine() {
    return this.o.engine;
  }

  private stand<T>(schluessel: string): T | null {
    const z2 = this.o.db.prepare('SELECT wert FROM dorf_stand WHERE schluessel = ?').get(schluessel) as { wert: string } | undefined;
    return z2 ? (JSON.parse(z2.wert) as T) : null;
  }
  private standSetzen(schluessel: string, wert: unknown) {
    this.o.db.prepare('INSERT OR REPLACE INTO dorf_stand (schluessel, wert) VALUES (?, ?)').run(schluessel, JSON.stringify(wert));
  }
  private geaendert() {
    this.o.hub.senden({ typ: 'schach.geaendert' });
  }

  /** Was auf diesem Server geht (für die App) */
  faehigkeiten() {
    return { engine: this.o.engine.verfuegbar, maia: !!this.o.maia?.da() };
  }

  // ---- Einstellungen ----
  einstellungen(): SchachEinstellungen {
    const r = EinstellungenZod.safeParse({ ...SCHACH_STANDARD, ...(this.stand<Partial<SchachEinstellungen>>(EINSTELLUNGEN) ?? {}) });
    return r.success ? r.data : SCHACH_STANDARD;
  }
  einstellungenSetzen(teil: unknown): SchachEinstellungen {
    const neu = EinstellungenZod.parse({ ...this.einstellungen(), ...EinstellungenZod.partial().strict().parse(teil) });
    this.standSetzen(EINSTELLUNGEN, neu);
    this.geaendert();
    return neu;
  }

  // ---- Partien ----
  async partieSpeichern(roh: unknown): Promise<SchachPartieInfo> {
    const p = PartieZod.parse(roh) as SchachPartieSpeichern;
    const jetzt = this.o.uhr.jetzt();
    // Züge nachspielen: alles muss legal sein, sonst ist die Partie kaputt
    const brett = new Chess(p.startFen);
    for (const [i, zg] of p.zuege.entries()) {
      if (brett.fen() !== new Chess(zg.fenVorher).fen()) throw new DorfFehler(400, `Zug ${i + 1}: Stellung passt nicht zur Partie.`);
      try {
        const m = brett.move({ from: zg.uci.slice(0, 2), to: zg.uci.slice(2, 4), ...(zg.uci[4] ? { promotion: zg.uci[4] } : {}) });
        if (m.san !== zg.san) throw new Error();
      } catch {
        throw new DorfFehler(400, `Zug ${i + 1} (${zg.san}) ist nicht möglich.`);
      }
    }
    const alt = this.o.db.prepare('SELECT pfad, erstellt FROM schach_partien WHERE id = ?').get(p.id) as { pfad: string; erstellt: number } | undefined;
    const erstellt = alt?.erstellt ?? jetzt;
    const meine = p.zuege.filter((zg) => zg.urteil);
    const zahl = (e: ZugEinstufung) => meine.filter((zg) => zg.urteil!.einstufung === e).length;
    const genauigkeit = partieGenauigkeit(meine.map((zg) => zg.urteil!.verlust));
    const datum = new Date(erstellt);
    const tag = tagIn(erstellt);
    const uhrzeit = new Intl.DateTimeFormat('de-AT', { timeZone: 'Europe/Vienna', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(datum).replace(':', '');
    const kurz = p.gegner.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'partie';
    const pfad = alt?.pfad ?? `${SCHACH_GEBAEUDE}/partien/${tag}_${uhrzeit}_${p.modus === 'endspiel' ? 'endspiel-' : ''}${kurz}.pgn`;
    const ich = 'Leif';
    const ersterSchwarz = new Chess(p.startFen).turn() === 'b';
    const pgn = pgnSchreiben({
      kopf: {
        Date: tag.replace(/-/g, '.'),
        Round: '-',
        White: p.farbe === 'w' ? ich : p.gegner,
        Black: p.farbe === 'b' ? ich : p.gegner,
        ...(genauigkeit !== null ? { Annotator: `Schachhaus (Genauigkeit ${genauigkeit} %)` } : {}),
        ...(p.bericht ? { WhiteAccuracy: String(p.bericht.genauigkeit.w ?? '-'), BlackAccuracy: String(p.bericht.genauigkeit.b ?? '-') } : {}),
        ...(p.grund ? { Termination: p.grund } : {}),
      },
      ...(p.startFen ? { startFen: p.startFen, startZugNr: new Chess(p.startFen).moveNumber(), schwarzBeginnt: ersterSchwarz } : {}),
      // E288: mit Bericht beide Seiten (Klasse als NAG, Text, [%eval]); sonst wie bisher Leifs Urteil
      zuege: p.zuege.map((zg) =>
        zg.bericht
          ? {
              san: zg.san,
              ...(KLASSE_NAG[zg.bericht.klasse] ? { nag: KLASSE_NAG[zg.bericht.klasse] } : {}),
              eval: zg.bericht.wert.matt !== undefined ? `#${zg.bericht.wert.matt}` : ((zg.bericht.wert.cp ?? 0) / 100).toFixed(2),
              kommentar: `${KLASSE_TEXT[zg.bericht.klasse]}: ${zg.bericht.text}`,
            }
          : {
              san: zg.san,
              ...(zg.urteil ? { einstufung: zg.urteil.einstufung } : {}),
              ...(zg.urteil && ['ungenau', 'fehler', 'patzer'].includes(zg.urteil.einstufung) ? { kommentar: zg.urteil.text } : {}),
            },
      ),
      ergebnis: p.ergebnis,
    });
    await this.o.vault.schreiben(pfad, pgn);
    const info: SchachPartieInfo = {
      id: p.id,
      erstellt,
      pfad,
      gegner: p.gegner,
      farbe: p.farbe,
      ergebnis: p.ergebnis,
      zuege: p.zuege.length,
      genauigkeit,
      ungenau: zahl('ungenau'),
      fehler: zahl('fehler'),
      patzer: zahl('patzer'),
      modus: p.modus,
    };
    const db = this.o.db;
    db.transaction(() => {
      db.prepare(
        `INSERT OR REPLACE INTO schach_partien (id, erstellt, pfad, gegner, farbe, ergebnis, modus, zuege, genauigkeit, ungenau, fehler, patzer, daten)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(p.id, erstellt, pfad, p.gegner, p.farbe, p.ergebnis, p.modus, p.zuege.length, genauigkeit, info.ungenau, info.fehler, info.patzer, JSON.stringify(p));
      // Fehlerkatalog (E280): Fehler und Patzer dieser Partie neu eintragen; Wiederholungs-Stand alter Einträge bleibt, wenn gleich
      const alteIds = (db.prepare('SELECT id, fen, bester_uci FROM schach_fehler WHERE partie_id = ?').all(p.id) as { id: number; fen: string; bester_uci: string }[]);
      const neueSchluessel = new Set<string>();
      for (const zg of p.zuege) {
        const u = zg.urteil;
        if (!u || (u.einstufung !== 'fehler' && u.einstufung !== 'patzer') || !u.besterUci || !u.besterSan) continue;
        neueSchluessel.add(`${zg.fenVorher}|${u.besterUci}`);
        if (alteIds.some((a) => a.fen === zg.fenVorher && a.bester_uci === u.besterUci)) continue;
        const c = new Chess(zg.fenVorher);
        const r = db
          .prepare('INSERT INTO schach_fehler (partie_id, erstellt, zug_nr, fen, gespielt, bester, bester_uci, verlust, einstufung, motiv, phase) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .run(p.id, jetzt, c.moveNumber(), zg.fenVorher, zg.san, u.besterSan, u.besterUci, u.verlust, u.einstufung, u.motiv ?? 'stellung', phaseVon(c));
        // eigenes Rätsel: erstmals in 12 Stunden fällig (über Nacht wirkt es besser als sofort)
        db.prepare('INSERT OR IGNORE INTO schach_stand (id, art, faellig, intervall, leichtigkeit, wiederholungen, versuche, geloest, zuletzt) VALUES (?, ?, ?, 0, 2.5, 0, 0, 0, ?)').run(
          `eigen_${r.lastInsertRowid}`,
          'eigen',
          jetzt + TAG / 2,
          jetzt,
        );
      }
      for (const a of alteIds)
        if (!neueSchluessel.has(`${a.fen}|${a.bester_uci}`)) {
          db.prepare('DELETE FROM schach_fehler WHERE id = ?').run(a.id);
          db.prepare('DELETE FROM schach_stand WHERE id = ?').run(`eigen_${a.id}`);
        }
    })();
    this.geaendert();
    return info;
  }

  partien(anzahl = 50): SchachPartieInfo[] {
    return (this.o.db.prepare('SELECT * FROM schach_partien ORDER BY erstellt DESC LIMIT ?').all(Math.max(1, Math.min(500, anzahl))) as Record<string, unknown>[]).map((r) => ({
      id: r.id as string,
      erstellt: r.erstellt as number,
      pfad: r.pfad as string,
      gegner: r.gegner as string,
      farbe: r.farbe as 'w' | 'b',
      ergebnis: r.ergebnis as SchachPartieInfo['ergebnis'],
      zuege: r.zuege as number,
      genauigkeit: (r.genauigkeit as number | null) ?? null,
      ungenau: r.ungenau as number,
      fehler: r.fehler as number,
      patzer: r.patzer as number,
      modus: r.modus as 'spiel' | 'endspiel',
    }));
  }

  partie(id: string): SchachPartieSpeichern {
    const r = this.o.db.prepare('SELECT daten FROM schach_partien WHERE id = ?').get(id) as { daten: string } | undefined;
    if (!r) throw new DorfFehler(404, 'Partie nicht gefunden.');
    return JSON.parse(r.daten) as SchachPartieSpeichern;
  }

  partieLoeschen(id: string) {
    const db = this.o.db;
    db.transaction(() => {
      for (const f of db.prepare('SELECT id FROM schach_fehler WHERE partie_id = ?').all(id) as { id: number }[]) db.prepare('DELETE FROM schach_stand WHERE id = ?').run(`eigen_${f.id}`);
      db.prepare('DELETE FROM schach_fehler WHERE partie_id = ?').run(id);
      db.prepare('DELETE FROM schach_partien WHERE id = ?').run(id);
    })();
    this.geaendert();
  }

  // ---- Fehlerkatalog (E280) ----
  private fehlerZeile(r: Record<string, unknown>): SchachFehlerEintrag {
    return {
      id: r.id as number,
      partieId: r.partie_id as string,
      erstellt: r.erstellt as number,
      zugNr: r.zug_nr as number,
      fen: r.fen as string,
      gespielt: r.gespielt as string,
      bester: r.bester as string,
      besterUci: r.bester_uci as string,
      verlust: r.verlust as number,
      einstufung: r.einstufung as ZugEinstufung,
      motiv: r.motiv as FehlerMotiv,
      phase: r.phase as Phase,
    };
  }

  fehlerStatistik(): SchachFehlerStatistik {
    const db = this.o.db;
    const jetzt = this.o.uhr.jetzt();
    const gesamt = (db.prepare('SELECT COUNT(*) AS n FROM schach_fehler').get() as { n: number }).n;
    const partien = (db.prepare("SELECT COUNT(*) AS n FROM schach_partien WHERE modus = 'spiel'").get() as { n: number }).n;
    const je = (seit: number) => new Map((db.prepare('SELECT motiv, COUNT(*) AS n FROM schach_fehler WHERE erstellt >= ? GROUP BY motiv').all(seit) as { motiv: FehlerMotiv; n: number }[]).map((x) => [x.motiv, x.n]));
    const alle = je(0);
    const monat = je(jetzt - 30 * TAG);
    const vormonat = new Map(
      (db.prepare('SELECT motiv, COUNT(*) AS n FROM schach_fehler WHERE erstellt >= ? AND erstellt < ? GROUP BY motiv').all(jetzt - 60 * TAG, jetzt - 30 * TAG) as { motiv: FehlerMotiv; n: number }[]).map((x) => [x.motiv, x.n]),
    );
    const nachMotiv = [...alle.entries()]
      .map(([motiv, anzahl]) => ({ motiv, anzahl, anteil: gesamt ? Math.round((anzahl / gesamt) * 100) : 0, trend: (monat.get(motiv) ?? 0) - (vormonat.get(motiv) ?? 0) }))
      .sort((a, b) => b.anzahl - a.anzahl);
    const nachPhase = (db.prepare('SELECT phase, COUNT(*) AS n FROM schach_fehler GROUP BY phase ORDER BY n DESC').all() as { phase: Phase; n: number }[]).map((x) => ({ phase: x.phase, anzahl: x.n }));
    const letzte = (db.prepare('SELECT * FROM schach_fehler ORDER BY erstellt DESC, id DESC LIMIT 20').all() as Record<string, unknown>[]).map((r) => this.fehlerZeile(r));
    const schwaechen = [...monat.entries()].filter(([m]) => m !== 'stellung').sort((a, b) => b[1] - a[1]).slice(0, 2).map(([m]) => m);
    return { partien, gesamt, nachMotiv, nachPhase, letzte, schwaechen };
  }

  // ---- Rätsel (E280) ----
  raetselElo(): number {
    return this.stand<number>(RAETSEL_ELO) ?? this.einstellungen().elo;
  }

  raetselStand(): SchachRaetselStand {
    const db = this.o.db;
    const jetzt = this.o.uhr.jetzt();
    const v = db.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(geloest), 0) AS g FROM schach_versuche').get() as { n: number; g: number };
    const heute = tagIn(jetzt);
    const kurz = (db.prepare('SELECT zeit, geloest FROM schach_versuche WHERE zeit >= ?').all(jetzt - 2 * TAG) as { zeit: number; geloest: number }[]).filter((x) => tagIn(x.zeit) === heute);
    const h = { n: kurz.length, g: kurz.filter((x) => x.geloest).length };
    const faellig = (db.prepare("SELECT COUNT(*) AS n FROM schach_stand WHERE art = 'eigen' AND faellig <= ?").get(jetzt) as { n: number }).n;
    const eigene = (db.prepare("SELECT COUNT(*) AS n FROM schach_stand WHERE art = 'eigen'").get() as { n: number }).n;
    const lichess = (db.prepare('SELECT COUNT(*) AS n FROM schach_raetsel').get() as { n: number }).n;
    const imp = this.stand<SchachRaetselStand['import']>(IMPORT_STAND) ?? { status: 'keine', gelesen: 0, uebernommen: 0 };
    return {
      elo: Math.round(this.raetselElo()),
      versuche: v.n,
      geloest: v.g,
      heute: { versuche: h.n, geloest: h.g },
      faelligEigene: faellig,
      eigene,
      lichess,
      import: this.importLaeuft ? { ...imp, status: 'laeuft' } : imp.status === 'laeuft' ? { ...imp, status: 'fehler', fehler: 'unterbrochen (Neustart)' } : imp,
    };
  }

  /** Nächstes Rätsel: erst fällige eigene Fehler, dann Lichess-Rätsel zu Leifs Schwächen (oder zum gewünschten Motiv) in seiner Stärke */
  raetselNaechstes(a: { quelle?: 'auto' | 'eigen' | 'lichess'; motiv?: FehlerMotiv; thema?: string } = {}): SchachRaetsel | null {
    const db = this.o.db;
    const jetzt = this.o.uhr.jetzt();
    const quelle = a.quelle ?? 'auto';
    if (quelle !== 'lichess') {
      const r = db
        .prepare(
          `SELECT f.* FROM schach_stand s JOIN schach_fehler f ON s.id = 'eigen_' || f.id WHERE s.art = 'eigen' ${quelle === 'eigen' ? '' : 'AND s.faellig <= ?'} ${a.motiv ? 'AND f.motiv = ?' : ''}
           ORDER BY s.faellig LIMIT 1`,
        )
        .get(...[...(quelle === 'eigen' ? [] : [jetzt]), ...(a.motiv ? [a.motiv] : [])]) as Record<string, unknown> | undefined;
      if (r) {
        const f = this.fehlerZeile(r);
        return {
          id: `eigen_${f.id}`,
          quelle: 'eigen',
          fen: f.fen,
          zuege: [f.besterUci],
          rating: 0,
          themen: [],
          motiv: f.motiv,
          hinweis: `Aus deiner Partie: Du hast ${f.gespielt} gespielt (${MOTIV_TEXT[f.motiv]}). Findest du den besseren Zug?`,
        };
      }
      if (quelle === 'eigen') return null;
    }
    const elo = this.raetselElo();
    const themen = a.thema ? [a.thema] : a.motiv ? MOTIV_THEMEN[a.motiv] : this.fehlerStatistik().schwaechen.flatMap((m) => MOTIV_THEMEN[m]);
    const kuerzlich = jetzt - 30 * TAG;
    for (const breite of [100, 250, 600, 3000]) {
      for (const thema of themen.length ? [...themen, null] : [null]) {
        const r = db
          .prepare(
            `SELECT * FROM schach_raetsel WHERE rating BETWEEN ? AND ? ${thema ? 'AND themen LIKE ?' : ''}
             AND id NOT IN (SELECT raetsel FROM schach_versuche WHERE zeit >= ? AND quelle = 'lichess') ORDER BY random() LIMIT 1`,
          )
          .get(...[Math.round(elo - breite), Math.round(elo + breite), ...(thema ? [`% ${thema} %`] : []), kuerzlich]) as
          | { id: string; fen: string; zuege: string; rating: number; themen: string }
          | undefined;
        if (r) return { id: r.id, quelle: 'lichess', fen: r.fen, zuege: r.zuege.split(' '), rating: r.rating, themen: r.themen.trim().split(' ').filter(Boolean) };
      }
    }
    return null;
  }

  /**
   * Ergebnis eines Rätsels. Lichess-Rätsel: Rätsel-Elo wie Elo (K = 32 für die ersten 30, dann 16; Tipps zählen als halb gelöst).
   * Eigene: Wiederholung nach SM-2 (gelöst ohne Tipp = gut, mit Tipp = schwer, falsch = nochmal).
   */
  raetselErgebnis(id: string, a: { geloest: boolean; tipps?: number }) {
    const db = this.o.db;
    const jetzt = this.o.uhr.jetzt();
    const tipps = a.tipps ?? 0;
    // eigene Rätsel: eigen_<Fehler-ID> – Lichess-Kennungen haben nie einen Unterstrich (dürfen aber mit „e“ beginnen)
    if (id.startsWith('eigen_')) {
      const s = db.prepare('SELECT * FROM schach_stand WHERE id = ?').get(id) as { intervall: number; leichtigkeit: number; wiederholungen: number; versuche: number; geloest: number } | undefined;
      if (!s) throw new DorfFehler(404, 'Rätsel nicht gefunden.');
      const b: Bewertung = !a.geloest ? 'nochmal' : tipps ? 'schwer' : 'gut';
      const n = naechsteWiederholung(s, b);
      db.prepare('UPDATE schach_stand SET faellig = ?, intervall = ?, leichtigkeit = ?, wiederholungen = ?, versuche = versuche + 1, geloest = geloest + ?, zuletzt = ? WHERE id = ?').run(
        jetzt + n.inMs,
        n.intervall,
        n.leichtigkeit,
        n.wiederholungen,
        a.geloest ? 1 : 0,
        jetzt,
        id,
      );
      db.prepare('INSERT INTO schach_versuche (zeit, raetsel, quelle, geloest, rating) VALUES (?, ?, ?, ?, 0)').run(jetzt, id, 'eigen', a.geloest ? 1 : 0);
      this.geaendert();
      return { elo: Math.round(this.raetselElo()), naechsteInTagen: n.intervall };
    }
    const r = db.prepare('SELECT rating FROM schach_raetsel WHERE id = ?').get(id) as { rating: number } | undefined;
    if (!r) throw new DorfFehler(404, 'Rätsel nicht gefunden.');
    const elo = this.raetselElo();
    const anzahl = (db.prepare("SELECT COUNT(*) AS n FROM schach_versuche WHERE quelle = 'lichess'").get() as { n: number }).n;
    const k = anzahl < 30 ? 32 : 16;
    const erwartet = 1 / (1 + 10 ** ((r.rating - elo) / 400));
    const punkte = a.geloest ? (tipps ? 0.5 : 1) : 0;
    const neu = Math.max(400, Math.min(3000, elo + k * (punkte - erwartet)));
    this.standSetzen(RAETSEL_ELO, neu);
    db.prepare('INSERT INTO schach_versuche (zeit, raetsel, quelle, geloest, rating) VALUES (?, ?, ?, ?, ?)').run(jetzt, id, 'lichess', a.geloest ? 1 : 0, r.rating);
    this.geaendert();
    return { elo: Math.round(neu), naechsteInTagen: null };
  }

  /**
   * Lichess-Rätsel holen (≈ 300 MB komprimiert, CC0): Strom → zstd entpacken → CSV zeilenweise → nur beliebte, oft gespielte,
   * sicher bewertete Rätsel (RAETSEL_FILTER), höchstens RAETSEL_MAX. Läuft im Hintergrund; Stand über raetselStand().
   */
  raetselImportStarten(o: { url?: string } = {}): SchachRaetselStand['import'] {
    if (this.importLaeuft) throw new DorfFehler(409, 'Der Import läuft schon.');
    this.importLaeuft = true;
    const stand: SchachRaetselStand['import'] = { status: 'laeuft', gelesen: 0, uebernommen: 0, zeit: this.o.uhr.jetzt() };
    this.standSetzen(IMPORT_STAND, stand);
    this.geaendert();
    void this.raetselImport(o.url ?? this.o.raetselUrl ?? RAETSEL_URL, stand)
      .then(() => {
        stand.status = 'fertig';
      })
      .catch((e: Error) => {
        stand.status = 'fehler';
        stand.fehler = e.message.slice(0, 200);
      })
      .finally(() => {
        this.importLaeuft = false;
        stand.zeit = this.o.uhr.jetzt();
        this.standSetzen(IMPORT_STAND, stand);
        this.geaendert();
      });
    return stand;
  }

  private async raetselImport(url: string, stand: SchachRaetselStand['import']) {
    const r = await this.holen(url, { signal: AbortSignal.timeout(30 * 60_000) });
    if (!r.ok || !r.body) throw new Error(`Lichess: HTTP ${r.status}`);
    const quelle = Readable.fromWeb(r.body as never);
    // Anfang über den Iterator lesen (nicht `once('readable')` + `unshift` – das verlor bei sehr kurzen Antworten Daten).
    // E282: Lichess stellt der Datei ein zstd-Skippable-Frame voran (Magie 0x184D2A50–5F, 4 Byte Länge, Inhalt) – Nodes
    // Entpacker kennt das nicht („Unknown frame descriptor“). Darum alle führenden Skippable-Frames hier überspringen und
    // zstd erst danach an den Anfangsbytes erkennen (28 B5 2F FD), nicht an der Adresse.
    const it = quelle[Symbol.asyncIterator]() as AsyncIterator<Buffer>;
    let vorn = Buffer.alloc(0);
    let zuEnde = false;
    const mindestens = async (n: number) => {
      while (vorn.length < n && !zuEnde) {
        const x = await it.next();
        if (x.done) zuEnde = true;
        else vorn = Buffer.concat([vorn, Buffer.from(x.value)]);
      }
      return vorn.length >= n;
    };
    const istSkippable = () => vorn.length >= 4 && (vorn.readUInt32LE(0) & 0xfffffff0) === 0x184d2a50;
    while ((await mindestens(4)) && istSkippable()) {
      if (!(await mindestens(8))) throw new Error('Lichess: Datei abgeschnitten.');
      let rest = 8 + vorn.readUInt32LE(4);
      while (rest > 0) {
        if (!vorn.length && !(await mindestens(1))) throw new Error('Lichess: Datei abgeschnitten.');
        const weg = Math.min(rest, vorn.length);
        vorn = vorn.subarray(weg);
        rest -= weg;
      }
    }
    if (!vorn.length) throw new Error('Lichess: leere Antwort.');
    const erster = vorn;
    async function* alles() {
      yield erster;
      for (;;) {
        const n = await it.next();
        if (n.done) return;
        yield Buffer.from(n.value);
      }
    }
    const roh = Readable.from(zuEnde ? [erster] : alles(), { objectMode: false });
    const istZstd = erster.length >= 4 && erster.readUInt32LE(0) === 0xfd2fb528;
    const strom = istZstd ? roh.pipe(zlib.createZstdDecompress()) : roh;
    const zeilen = createInterface({ input: strom, crlfDelay: Infinity });
    const db = this.o.db;
    const einfuegen = db.prepare('INSERT OR REPLACE INTO schach_raetsel (id, fen, zuege, rating, themen, beliebtheit) VALUES (?, ?, ?, ?, ?, ?)');
    let stapel: string[][] = [];
    const schreiben = () => {
      db.transaction(() => {
        for (const t of stapel) einfuegen.run(t[0], t[1], t[2], Number(t[3]), ` ${t[7]} `, Number(t[5]));
      })();
      stand.uebernommen += stapel.length;
      stapel = [];
    };
    let kopf = true;
    for await (const zeile of zeilen) {
      if (kopf) {
        kopf = false;
        if (!zeile.startsWith('PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes')) throw new Error('Unerwartetes Format der Rätsel-Datei (Spalten haben sich geändert).');
        continue;
      }
      stand.gelesen++;
      const t = zeile.split(',');
      if (t.length < 8) continue;
      const [, fen, zuege, rating, abw, beliebt, gespielt] = t;
      if (Number(beliebt) < RAETSEL_FILTER.minBeliebtheit || Number(gespielt) < RAETSEL_FILTER.minGespielt || Number(abw) > RAETSEL_FILTER.maxAbweichung) continue;
      if (!fen || !zuege || !/^\d+$/.test(rating ?? '')) continue;
      stapel.push(t);
      if (stapel.length >= 2000) {
        schreiben();
        if (stand.gelesen % 200_000 < 2000) this.standSetzen(IMPORT_STAND, stand);
        await new Promise((ok) => setImmediate(ok));
      }
      if (stand.uebernommen + stapel.length >= RAETSEL_MAX) break;
    }
    if (stapel.length) schreiben();
    zeilen.close();
    roh.destroy();
    quelle.destroy();
  }

  // ---- Eröffnungen, Endspiele (E281) ----
  private cache<T>(schluessel: string): T | null {
    const r = this.o.db.prepare('SELECT wert, zeit FROM schach_cache WHERE schluessel = ?').get(schluessel) as { wert: string; zeit: number } | undefined;
    if (!r || r.zeit < this.o.uhr.jetzt() - CACHE_TAGE * TAG) return null;
    return JSON.parse(r.wert) as T;
  }
  private cacheSetzen(schluessel: string, wert: unknown) {
    this.o.db.prepare('INSERT OR REPLACE INTO schach_cache (schluessel, wert, zeit) VALUES (?, ?, ?)').run(schluessel, JSON.stringify(wert), this.o.uhr.jetzt());
  }

  /** Name der Eröffnung + Statistik der Meisterpartien (Lichess Masters, nur die Stellung geht hinaus) */
  async eroeffnung(fen: string): Promise<SchachEroeffnung> {
    const c = new Chess(fen);
    const schluessel = `eroeffnung|${c.fen().split(' ').slice(0, 4).join(' ')}`;
    const da = this.cache<SchachEroeffnung>(schluessel);
    if (da) return da;
    let r: Response;
    try {
      r = await holenMitGrenze(this.holen, `${EXPLORER_URL}?fen=${encodeURIComponent(c.fen())}&moves=8&topGames=0`);
    } catch (e) {
      throw new DorfFehler(503, `Lichess-Explorer nicht erreichbar (${(e as Error).message}).`);
    }
    if (!r.ok) throw new DorfFehler(503, `Lichess-Explorer: HTTP ${r.status}`);
    const j = z
      .object({
        opening: z.object({ eco: z.string(), name: z.string() }).nullable().optional(),
        moves: z.array(z.object({ uci: z.string(), san: z.string(), white: z.number(), draws: z.number(), black: z.number() })).max(50),
      })
      .parse(await r.json());
    const aus: SchachEroeffnung = {
      eco: j.opening?.eco ?? null,
      name: j.opening?.name ?? null,
      zuege: j.moves.map((m) => ({ uci: m.uci, san: m.san, weiss: m.white, remis: m.draws, schwarz: m.black, partien: m.white + m.draws + m.black })),
      quelle: 'masters',
    };
    this.cacheSetzen(schluessel, aus);
    return aus;
  }

  /** Endspiel-Datenbank (Syzygy über Lichess, bis 7 Steine) – exakter Ausgang und beste Züge */
  async endspiel(fen: string): Promise<SchachEndspiel> {
    const c = new Chess(fen);
    const steine = c.board().flat().filter(Boolean).length;
    if (steine > 7) throw new DorfFehler(400, 'Die Endspiel-Datenbank kennt nur Stellungen mit höchstens 7 Steinen.');
    const schluessel = `endspiel|${c.fen().split(' ').slice(0, 4).join(' ')}`;
    const da = this.cache<SchachEndspiel>(schluessel);
    if (da) return da;
    let r: Response;
    try {
      r = await holenMitGrenze(this.holen, `${TABLEBASE_URL}?fen=${encodeURIComponent(c.fen())}`);
    } catch (e) {
      throw new DorfFehler(503, `Endspiel-Datenbank nicht erreichbar (${(e as Error).message}).`);
    }
    if (!r.ok) throw new DorfFehler(503, `Endspiel-Datenbank: HTTP ${r.status}`);
    const zug = z.object({ uci: z.string(), san: z.string(), category: z.string(), dtz: z.number().nullable(), dtm: z.number().nullable() });
    const j = z.object({ category: z.string(), dtz: z.number().nullable(), dtm: z.number().nullable(), moves: z.array(zug).max(300) }).parse(await r.json());
    const aus: SchachEndspiel = { kategorie: j.category, dtz: j.dtz, dtm: j.dtm, zuege: j.moves.map((m) => ({ uci: m.uci, san: m.san, kategorie: m.category, dtz: m.dtz, dtm: m.dtm })) };
    this.cacheSetzen(schluessel, aus);
    return aus;
  }

  /** Zug von Maia (lc0 im Rechenraum, „go nodes 1“ = so spielen Menschen dieser Stärke) */
  async maiaZug(fen: string, elo: number): Promise<string> {
    if (!this.o.maia?.da()) throw new DorfFehler(503, 'Maia ist nicht eingerichtet (Rechenraum fehlt).');
    if (!(MAIA_STUFEN as readonly number[]).includes(elo)) throw new DorfFehler(400, 'Maia gibt es für 1100 bis 1900 in Hunderter-Schritten.');
    const c = new Chess(fen);
    if (c.isGameOver()) throw new DorfFehler(400, 'Die Partie ist schon vorbei.');
    const zug = (await this.o.maia.zug(c.fen(), elo)).trim();
    const probe = new Chess(c.fen());
    try {
      probe.move({ from: zug.slice(0, 2), to: zug.slice(2, 4), ...(zug[4] ? { promotion: zug[4] } : {}) });
    } catch {
      throw new DorfFehler(502, `Maia schlug einen ungültigen Zug vor (${zug}).`);
    }
    return zug;
  }

  /**
   * E286: Wie oft wählen Spieler dieser Stärke den Zug `uci`? (Maias Policy, nur die fünf häufigsten; sonst null).
   * Fürs Einordnen eines Fehlers („62 % der 1100er spielen hier e3“) – nie fürs Urteil selbst.
   */
  async maiaAnteil(fen: string, elo: number, uci: string): Promise<{ anteil: number | null; haeufigster: { zug: string; p: number } | null }> {
    if (!this.o.maia?.da() || !this.o.maia.policy) throw new DorfFehler(503, 'Maia ist nicht eingerichtet (Rechenraum fehlt).');
    if (!(MAIA_STUFEN as readonly number[]).includes(elo)) throw new DorfFehler(400, 'Maia gibt es für 1100 bis 1900 in Hunderter-Schritten.');
    const c = new Chess(fen);
    if (c.isGameOver()) throw new DorfFehler(400, 'Die Partie ist schon vorbei.');
    const legal = new Set(c.moves({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? '')));
    const liste = (await this.o.maia.policy(c.fen(), elo)).filter((x) => legal.has(x.zug) && Number.isFinite(x.p) && x.p >= 0 && x.p <= 100);
    const eigen = liste.find((x) => x.zug === uci);
    const top = [...liste].sort((a, b) => b.p - a.p)[0] ?? null;
    return { anteil: eigen ? Math.round(eigen.p) : null, haeufigster: top ? { zug: top.zug, p: Math.round(top.p) } : null };
  }

  // ---- Repertoire (E281) ----
  async repertoire(): Promise<SchachRepertoire> {
    const jetzt = this.o.uhr.jetzt();
    const stellungen: SchachRepertoire['stellungen'] = [];
    const fehler: string[] = [];
    for (const [farbe, datei] of [
      ['w', `${SCHACH_GEBAEUDE}/repertoire/weiss.pgn`],
      ['b', `${SCHACH_GEBAEUDE}/repertoire/schwarz.pgn`],
    ] as const) {
      const text = await this.o.vault.text(datei, { max: 2_000_000 }).catch(() => null);
      if (!text) continue;
      const r = repertoireLesen(text, farbe, datei);
      stellungen.push(...r.stellungen);
      fehler.push(...r.fehler);
    }
    const ids = stellungen.map((s) => s.id);
    const stand = new Map<string, number>();
    for (let i = 0; i < ids.length; i += 500) {
      const teil = ids.slice(i, i + 500);
      for (const r of this.o.db.prepare(`SELECT id, faellig FROM schach_stand WHERE art = 'repertoire' AND id IN (${teil.map(() => '?').join(',')})`).all(...teil.map((x) => `r${x}`)) as { id: string; faellig: number }[])
        stand.set(r.id.slice(1), r.faellig);
    }
    for (const s of stellungen) s.faellig = stand.get(s.id) ?? null;
    // neue (nie geübte) und fällige zuerst, dann nach Fälligkeit
    stellungen.sort((a, b) => (a.faellig ?? 0) - (b.faellig ?? 0));
    return { pfad: `${SCHACH_GEBAEUDE}/repertoire/`, fehler, stellungen, faellig: stellungen.filter((s) => s.faellig === null || s.faellig <= jetzt).length };
  }

  repertoireErgebnis(id: string, richtig: boolean) {
    if (!/^[0-9a-f]{16}$/.test(id)) throw new DorfFehler(400, 'Unbekannte Stellung.');
    const db = this.o.db;
    const jetzt = this.o.uhr.jetzt();
    const s = (db.prepare('SELECT * FROM schach_stand WHERE id = ?').get(`r${id}`) as { intervall: number; leichtigkeit: number; wiederholungen: number } | undefined) ?? { intervall: 0, leichtigkeit: 2.5, wiederholungen: 0 };
    const n = naechsteWiederholung(s, richtig ? 'gut' : 'nochmal');
    db.prepare(
      `INSERT INTO schach_stand (id, art, faellig, intervall, leichtigkeit, wiederholungen, versuche, geloest, zuletzt) VALUES (?, 'repertoire', ?, ?, ?, ?, 1, ?, ?)
       ON CONFLICT(id) DO UPDATE SET faellig = excluded.faellig, intervall = excluded.intervall, leichtigkeit = excluded.leichtigkeit, wiederholungen = excluded.wiederholungen,
       versuche = versuche + 1, geloest = geloest + excluded.geloest, zuletzt = excluded.zuletzt`,
    ).run(`r${id}`, jetzt + n.inMs, n.intervall, n.leichtigkeit, n.wiederholungen, richtig ? 1 : 0, jetzt);
    this.geaendert();
    return { naechsteInTagen: n.intervall };
  }
}
