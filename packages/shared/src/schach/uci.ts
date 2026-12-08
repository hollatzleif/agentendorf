import { Chess } from 'chess.js';
import { gewinnchance, uciInfoLesen, type EngineAnalyse, type EngineZeile } from './bewertung.js';

/**
 * E279 – UCI-Treiber für Stockfish, gemeinsam für den Browser (Web Worker) und den Server (Kindprozess). Aufträge laufen
 * strikt nacheinander; ein neuer Auftrag mit `vorrang` bricht den laufenden ab (stop) – so hängt nichts, wenn Leif schnell zieht.
 */
export interface UciKanal {
  senden(zeile: string): void;
  /** Rückruf für jede Ausgabezeile der Engine */
  hoeren(f: (zeile: string) => void): void;
}

export interface AnalyseAuftrag {
  fen: string;
  /** Suchtiefe (Standard 14) */
  tiefe?: number;
  /** oder Zeit in ms (mit `tiefe` zusammen: was zuerst erreicht ist, E286) */
  ms?: number;
  /** Anzahl Varianten (Standard 3) */
  multipv?: number;
  /** E287: Spielstärke für den Gegnerzug – Stockfish begrenzt sich selbst (UCI_LimitStrength/UCI_Elo, geeicht, ab 1320);
   *  gilt nur für diesen Auftrag, danach rechnet die Engine wieder voll. Liefert eine Zeile (den gewählten Zug). */
  staerke?: number;
}

/** E287: Bedenkzeit des begrenzten Gegners (Stockfish eicht UCI_Elo auf Zeit, nicht auf Tiefe) */
export const GEGNER_MS = 1000;

/** Stockfish begrenzt sich selbst erst ab 1320 Elo (UCI_Elo) – ab da geeicht über `staerke` (E287), darunter wählt der Code (zugWaehlen) */
export const STOCKFISH_ELO_MIN = 1320;

/** Suchtiefe für den Computer-Gegner unter 1320 Elo (Näherung, keine geeichte Elo) */
export function gegnerTiefe(elo: number): number {
  return elo < 900 ? 5 : elo < 1300 ? 8 : elo < 1700 ? 11 : elo < 2100 ? 14 : 18;
}

type Wartend = { auftrag: AnalyseAuftrag; fertig: (a: EngineAnalyse) => void; fehler: (e: Error) => void; vorrang?: boolean };

export class UciEngine {
  private bereitP: Promise<void> | null = null;
  private zuhoerer: ((z: string) => void) | null = null;
  private schlange: Wartend[] = [];
  private laeuft = false;
  private abbrechen = false;
  /** Ablehnung des gerade wartenden Schritts (für fehlerMelden) */
  private warteNein: ((e: Error) => void) | null = null;
  private tot: Error | null = null;

  constructor(private kanal: UciKanal) {
    kanal.hoeren((z) => this.zuhoerer?.(z));
  }

  private warteAuf(pruef: (z: string) => boolean, nebenbei?: (z: string) => void, msMax = 30_000): Promise<string> {
    return new Promise((ok, nein) => {
      if (this.tot) return nein(this.tot);
      const t = setTimeout(() => {
        this.zuhoerer = null;
        this.warteNein = null;
        // E282: nach einer abgelaufenen Zeitgrenze ist der Zustand der Engine unklar (sucht sie noch?) – nicht weiterbenutzen
        this.tot = new Error('Die Engine antwortet nicht.');
        nein(this.tot);
      }, msMax);
      this.warteNein = (e) => {
        clearTimeout(t);
        this.zuhoerer = null;
        this.warteNein = null;
        nein(e);
      };
      this.zuhoerer = (z) => {
        nebenbei?.(z);
        if (pruef(z)) {
          clearTimeout(t);
          this.zuhoerer = null;
          this.warteNein = null;
          ok(z);
        }
      };
    });
  }

  bereit(): Promise<void> {
    if (!this.bereitP) {
      this.bereitP = (async () => {
        const p = this.warteAuf((z) => z.startsWith('uciok'));
        this.kanal.senden('uci');
        await p;
        const q = this.warteAuf((z) => z.startsWith('readyok'));
        this.kanal.senden('setoption name Hash value 32');
        this.kanal.senden('isready');
        await q;
      })();
    }
    return this.bereitP;
  }

  /** Analyse einer Stellung. `vorrang`: laufende Analyse abbrechen und Wartende verwerfen (Leif hat weitergezogen). */
  analysieren(auftrag: AnalyseAuftrag, vorrang = false): Promise<EngineAnalyse> {
    return new Promise((fertig, fehler) => {
      if (vorrang) {
        for (const w of this.schlange.splice(0)) w.fehler(new Error('abgebrochen'));
        if (this.laeuft) {
          this.abbrechen = true;
          this.kanal.senden('stop');
        }
      }
      this.schlange.push({ auftrag, fertig, fehler, vorrang });
      void this.weiter();
    });
  }

  private async weiter() {
    if (this.laeuft) return;
    const w = this.schlange.shift();
    if (!w) return;
    this.laeuft = true;
    this.abbrechen = false;
    try {
      await this.bereit();
      const a = await this.eineAnalyse(w.auftrag);
      if (this.abbrechen && !w.vorrang) w.fehler(new Error('abgebrochen'));
      else w.fertig(a);
    } catch (e) {
      w.fehler(e as Error);
    } finally {
      this.laeuft = false;
      void this.weiter();
    }
  }

  private async eineAnalyse(a: AnalyseAuftrag): Promise<EngineAnalyse> {
    const c = new Chess(a.fen);
    const amZug = c.turn();
    if (c.isGameOver()) return { fen: c.fen(), tiefe: 0, zeilen: [] };
    const staerke = a.staerke !== undefined ? Math.round(Math.max(STOCKFISH_ELO_MIN, Math.min(3190, a.staerke))) : null;
    const multipv = staerke !== null ? 1 : Math.max(1, Math.min(10, a.multipv ?? 3, c.moves().length));
    const zeilen = new Map<number, EngineZeile & { tiefe: number }>();
    let tiefe = 0;
    const rq = this.warteAuf((z) => z.startsWith('readyok'));
    this.kanal.senden(`setoption name MultiPV value ${multipv}`);
    // E287: Begrenzung nur für diesen Auftrag – ohne `staerke` immer ausdrücklich aus (auch nach einem Abbruch)
    this.kanal.senden(`setoption name UCI_LimitStrength value ${staerke !== null}`);
    if (staerke !== null) this.kanal.senden(`setoption name UCI_Elo value ${staerke}`);
    this.kanal.senden('isready');
    await rq;
    const p = this.warteAuf(
      (z) => z.startsWith('bestmove'),
      (z) => {
        const i = uciInfoLesen(z, amZug);
        if (!i || i.grenze) return;
        tiefe = Math.max(tiefe, i.tiefe);
        zeilen.set(i.multipv, { zug: i.pv[0]!, wert: i.wert, pv: i.pv, tiefe: i.tiefe });
      },
      (a.ms ?? 0) + 60_000,
    );
    this.kanal.senden(`position fen ${a.fen}`);
    // E286: Tiefe UND Zeit zusammen = was zuerst erreicht ist (Stockfish beendet die Suche dann)
    const tiefeBefehl = `depth ${Math.max(1, Math.min(30, a.tiefe ?? 14))}`;
    if (staerke !== null) this.kanal.senden(`go movetime ${Math.round(a.ms ?? GEGNER_MS)}`);
    else this.kanal.senden(a.ms && a.tiefe ? `go ${tiefeBefehl} movetime ${Math.round(a.ms)}` : a.ms ? `go movetime ${Math.round(a.ms)}` : `go ${tiefeBefehl}`);
    const best = await p;
    const liste = [...zeilen.entries()].sort((x, y) => x[0] - y[0]).map(([, z]) => ({ zug: z.zug, wert: z.wert, pv: z.pv }));
    // Absichern: bestmove an die Spitze, falls die Engine unvollständig berichtet hat
    const bm = best.split(/\s+/)[1];
    // E287: Mit Begrenzung wählt Stockfish absichtlich NICHT immer die beste Zeile – nur sein bestmove zählt
    if (staerke !== null) return { fen: c.fen(), tiefe, zeilen: bm && bm !== '(none)' ? [{ zug: bm, wert: zeilen.get(1)?.wert ?? { cp: 0 }, pv: [bm] }] : [] };
    if (bm && bm !== '(none)' && liste[0]?.zug !== bm) {
      const i = liste.findIndex((z) => z.zug === bm);
      if (i > 0) liste.unshift(...liste.splice(i, 1));
      else if (i < 0) liste.unshift({ zug: bm, wert: liste[0]?.wert ?? { cp: 0 }, pv: [bm] });
    }
    return { fen: c.fen(), tiefe, zeilen: liste };
  }

  /** E282: Die Engine ist ausgefallen (Worker-Fehler, Absturz) – Wartendes sofort mit Grund ablehnen statt 30 s zu warten */
  fehlerMelden(e: Error) {
    this.tot = e;
    this.warteNein?.(e);
    for (const w of this.schlange.splice(0)) w.fehler(e);
  }

  /** Nicht mehr benutzbar (Fehler oder abgelaufene Zeitgrenze) – der Aufrufer startet eine neue Engine */
  get kaputt() {
    return this.tot !== null;
  }

  beenden() {
    try {
      this.kanal.senden('quit');
    } catch {
      // Kanal schon zu
    }
  }
}

/** Wie viele Kandidatenzüge die Engine für den Gegner liefern soll – schwächer = breiter, damit auch schlechte Züge dabei sind. */
export function gegnerVarianten(elo: number): number {
  return elo < 1300 ? 10 : elo < 1700 ? 6 : 4;
}

/** Wie oft der Gegner „patzt“ (gleichverteilt unter allen Kandidaten statt gewichtet): 1000 Elo → 10 %, ab 1500 nie. */
export function patzerChance(elo: number): number {
  return Math.max(0, Math.min(0.15, (1500 - elo) / 5000));
}

/**
 * Zug des Computer-Gegners: Der Code wählt aus den Kandidaten der Engine (gegnerVarianten) – je schwächer, desto eher ein
 * schlechterer Zug: Gewicht = e^(−Verlust / Temperatur), die Temperatur wächst, je tiefer die Elo liegt; dazu mit
 * patzerChance ein beliebiger Kandidat. Eine Näherung an menschliche Stärke – menschenähnlich spielt Maia. `zufall` für Tests.
 */
export function zugWaehlen(analyse: EngineAnalyse, elo: number, zufall: () => number = Math.random): string | null {
  const z = analyse.zeilen;
  if (!z.length) return null;
  if (elo >= 2000 || z.length === 1) return z[0]!.zug;
  if (zufall() < patzerChance(elo)) return z[Math.min(z.length - 1, Math.floor(zufall() * z.length))]!.zug;
  const farbe = new Chess(analyse.fen).turn();
  const best = gewinnchance(z[0]!.wert, farbe);
  // 600 Elo → 22 Punkte Temperatur, 1300 → 6, darüber schmal
  const temp = Math.max(2, 22 - ((Math.max(600, Math.min(2000, elo)) - 600) / 700) * 16);
  const gewichte = z.map((x) => Math.exp(-Math.max(0, best - gewinnchance(x.wert, farbe)) / temp));
  const summe = gewichte.reduce((s, g) => s + g, 0);
  let r = zufall() * summe;
  for (let i = 0; i < z.length; i++) {
    r -= gewichte[i]!;
    if (r <= 0) return z[i]!.zug;
  }
  return z[0]!.zug;
}
