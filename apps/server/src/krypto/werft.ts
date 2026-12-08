// E252: Werft – Bausteine für mehr Bot-Arten. Reine Funktionen (Kurven-Fortschritt, Schwankung, Ausstiegsprofil, Lern-Bot);
// motor.ts ruft sie auf und speichert, was sie brauchen (positionen.profil_json, bandit_arme).
//
// Kurven-Fortschritt: Pump.fun-Kurve startet mit 1 073 000 000 virtuellen Token, davon 279 900 000 nie verkaufbar (bleiben in der
// Kurve bis zum Abschluss) → verkaufbar 793 100 000. Fortschritt = verkaufte ÷ verkaufbare Token. Aus dem Kurs folgen die Reserven
// (kurve.ts: vTok = √(K/p)) – dieselben Konstanten wie strom.ts (realTok = vToken − 279,9 Mio.).
//
// Lern-Bot (Thompson Sampling): je Variante zählt die Rendite je geschlossenem Trade nach allen Gebühren (Gewinn ÷ Einsatz, %).
// Annahme normalverteilter Renditen; Vorwissen = `vorwissen` gedachte Trades mit 0 % (zieht frühe Ausreißer zur Mitte).
// Ziehung je Entscheidung: Mittel + Streuung/√(n + vorwissen) · N(0,1) → höchste Ziehung gewinnt. So bekommt jede Variante weiter
// Chancen, die guten aber immer öfter.
import type { KryptoBandit, KryptoBanditArm, KryptoEinstellung, KryptoTakeProfit } from '@dorf/shared';
import { START_TOKEN, K } from './kurve.js';
import type { KDB } from './motor.js';

export const KURVE_RESTTOKEN = 279_900_000;
export const KURVE_VERKAUFBAR = START_TOKEN - KURVE_RESTTOKEN;

/** Füllstand der Bonding Curve in % (0–100) aus dem Kurs in SOL je Token */
export function kurveFortschritt(preisSol: number): number | null {
  if (!(preisSol > 0) || !Number.isFinite(preisSol)) return null;
  const vTok = Math.sqrt(K / preisSol);
  return Math.max(0, Math.min(100, ((START_TOKEN - vTok) / KURVE_VERKAUFBAR) * 100));
}

/** Schwankung der letzten `fensterMs` in %: Streuung der Kursänderungen von Tick zu Tick × √(Anzahl) – null bei < 8 Ticks */
export function sigmaProzent(ticks: { zeit: number; preis: number }[], jetzt: number, fensterMs = 120_000): number | null {
  const l = ticks.filter((t) => t.zeit >= jetzt - fensterMs && t.preis > 0);
  if (l.length < 8) return null;
  const r: number[] = [];
  for (let i = 1; i < l.length; i++) r.push(Math.log(l[i]!.preis / l[i - 1]!.preis));
  const m = r.reduce((a, b) => a + b, 0) / r.length;
  const v = r.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, r.length - 1);
  const s = Math.sqrt(v) * Math.sqrt(r.length) * 100;
  return Number.isFinite(s) ? s : null;
}

/** Ausstiegsprofil einer Position – beim Kauf festgehalten (positionen.profil_json) */
export interface Profil {
  takeProfit: KryptoTakeProfit[];
  stopLossProzent: number;
  trailingProzent: number;
  maxHaltMinuten: number;
  zeitStopp?: { minuten: number; minPlusProzent: number } | null;
  /** Lern-Bot: Name der Variante */
  arm?: string | null;
  /** Schwankung beim Kauf (%), wenn Ausstiege danach gesetzt wurden */
  sigma?: number | null;
}

const klemme = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

/** Profil aus der Einstellung (oder der Variante des Lern-Bots), bei `ausstieg.volatil.an` mit Stopps nach Schwankung */
export function profilBauen(e: KryptoEinstellung, arm: KryptoBanditArm | null, sigma: number | null): Profil {
  const a = e.ausstieg;
  const basis: Profil = arm
    ? { takeProfit: arm.takeProfit.map((t) => ({ ...t })), stopLossProzent: arm.stopLossProzent, trailingProzent: arm.trailingProzent, maxHaltMinuten: arm.maxHaltMinuten, arm: arm.name }
    : { takeProfit: a.takeProfit.map((t) => ({ ...t })), stopLossProzent: a.stopLossProzent, trailingProzent: a.trailingProzent, maxHaltMinuten: a.maxHaltMinuten };
  const zs = a.zeitStopp;
  if (zs && zs.minuten > 0) basis.zeitStopp = { minuten: zs.minuten, minPlusProzent: zs.minPlusProzent };
  const v = a.volatil;
  if (v?.an && sigma != null && sigma > 0) {
    const stop = klemme(v.slFaktor * sigma, 3, 60);
    basis.stopLossProzent = Math.round(stop * 10) / 10;
    basis.trailingProzent = basis.trailingProzent > 0 ? Math.round(stop * 10) / 10 : 0;
    const erste = basis.takeProfit[0]?.beiProzent;
    if (erste) {
      const faktor = klemme(v.tpFaktor * sigma, 3, 500) / erste;
      basis.takeProfit = basis.takeProfit.map((t) => ({ ...t, beiProzent: Math.round(Math.max(1, t.beiProzent * faktor) * 10) / 10 }));
    }
    basis.sigma = Math.round(sigma * 10) / 10;
  }
  return basis;
}

/** Profil lesen – alte Positionen ohne Profil folgen der aktuellen Einstellung (wie vor E252) */
export function profilVon(json: string | null | undefined, e: KryptoEinstellung): Profil {
  if (json) {
    try {
      return JSON.parse(json) as Profil;
    } catch {
      // kaputtes Profil → Einstellung
    }
  }
  return profilBauen({ ...e, ausstieg: { ...e.ausstieg, volatil: { an: false, slFaktor: 2, tpFaktor: 3 } } }, null, null);
}

/** Text eines Profils („TP +30/+60 % · SL −15 % · Trail 12 % · ≤ 20 min“) */
export function profilText(p: Pick<Profil, 'takeProfit' | 'stopLossProzent' | 'trailingProzent' | 'maxHaltMinuten'>) {
  return `TP +${p.takeProfit.map((t) => t.beiProzent).join('/+')} % · SL −${p.stopLossProzent} %${p.trailingProzent ? ` · Trail ${p.trailingProzent} %` : ''} · ${p.maxHaltMinuten > 0 ? `≤ ${p.maxHaltMinuten} min` : 'ohne Zeitgrenze'}`;
}

// ---- Lern-Bot -------------------------------------------------------------------------------------

export interface ArmStand {
  arm: string;
  n: number;
  summe: number;
  summeQ: number;
  ziehungen: number;
  letzte: number | null;
}

export function banditStaende(db: KDB, botId: string, b: KryptoBandit): ArmStand[] {
  const zeilen = db.prepare('SELECT arm, n, summe, summe_q, ziehungen, letzte FROM bandit_arme WHERE bot_id = ?').all(botId) as { arm: string; n: number; summe: number; summe_q: number; ziehungen: number; letzte: number | null }[];
  return b.arme.map((a) => {
    const z = zeilen.find((x) => x.arm === a.name);
    return { arm: a.name, n: z?.n ?? 0, summe: z?.summe ?? 0, summeQ: z?.summe_q ?? 0, ziehungen: z?.ziehungen ?? 0, letzte: z?.letzte ?? null };
  });
}

/** Mittel (mit Vorwissen zur 0 gezogen) und Streuung je Trade (≥ 5 %, ohne Daten 20 %) */
export function armSchaetzung(s: ArmStand, vorwissen: number) {
  const mittel = s.summe / (s.n + vorwissen);
  const roh = s.n > 1 ? (s.summeQ - (s.summe * s.summe) / s.n) / (s.n - 1) : 400;
  const streuung = Math.sqrt(Math.max(25, roh));
  return { mittel, streuung, unsicher: streuung / Math.sqrt(s.n + vorwissen) };
}

function normal(zufall: () => number) {
  const u = Math.max(1e-12, zufall());
  const v = zufall();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Thompson-Ziehung: Index der Variante mit der höchsten gezogenen Rendite */
export function banditZiehen(staende: ArmStand[], vorwissen: number, zufall: () => number): { index: number; ziehung: number } {
  let beste = 0;
  let besteZ = -Infinity;
  staende.forEach((s, i) => {
    const { mittel, unsicher } = armSchaetzung(s, vorwissen);
    const z = mittel + unsicher * normal(zufall);
    if (z > besteZ) {
      besteZ = z;
      beste = i;
    }
  });
  return { index: beste, ziehung: besteZ };
}

/** Wahrscheinlichkeit, dass jede Variante die beste ist (Monte Carlo, deterministisch) */
export function besteWahrscheinlichkeiten(staende: ArmStand[], vorwissen: number, runden = 400): number[] {
  let x = 0x9e3779b9;
  const zufall = () => {
    x = (x + 0x6d2b79f5) >>> 0;
    let t = x;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const siege = staende.map(() => 0);
  for (let r = 0; r < runden; r++) siege[banditZiehen(staende, vorwissen, zufall).index]!++;
  return siege.map((s) => s / runden);
}

/** eine Ziehung zählen (beim Kauf) */
export function banditGezogen(db: KDB, botId: string, arm: string, zeit: number) {
  db.prepare('INSERT INTO bandit_arme (bot_id, arm, n, summe, summe_q, ziehungen, letzte) VALUES (?, ?, 0, 0, 0, 1, ?) ON CONFLICT (bot_id, arm) DO UPDATE SET ziehungen = ziehungen + 1, letzte = excluded.letzte').run(botId, arm, zeit);
}

/** Ergebnis eines geschlossenen Trades lernen (Rendite nach Gebühren in %) */
export function banditLernen(db: KDB, botId: string, arm: string, renditeProzent: number) {
  const r = Math.max(-100, Math.min(1000, renditeProzent));
  db.prepare('INSERT INTO bandit_arme (bot_id, arm, n, summe, summe_q, ziehungen, letzte) VALUES (?, ?, 1, ?, ?, 0, NULL) ON CONFLICT (bot_id, arm) DO UPDATE SET n = n + 1, summe = summe + excluded.summe, summe_q = summe_q + excluded.summe_q').run(botId, arm, r, r * r);
}

/** Lernstand löschen (neu lernen) */
export function banditZuruecksetzen(db: KDB, botId: string) {
  return db.prepare('DELETE FROM bandit_arme WHERE bot_id = ?').run(botId).changes;
}
