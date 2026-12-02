/**
 * E223 – Rechnungen für die Börse (App und Server): Zeiträume, Kennzahlen, Monatsrenditen, Rechner.
 * Reine Funktionen ohne Netz – die Daten kommen von /api/boerse/analyse. Keine Anlageberatung: nur Arithmetik.
 */
export type Punkt = [string, number]; // [JJJJ-MM-TT, Wert]

export const ZEITRAEUME = ['24H', '1W', '1M', '3M', '6M', 'YTD', '1J', '3J', '5J', 'MAX'] as const;
export type Zeitraum = (typeof ZEITRAEUME)[number];
export const ZEITRAUM_TEXT: Record<Zeitraum, string> = { '24H': '24 Stunden', '1W': '1 Woche', '1M': '1 Monat', '3M': '3 Monate', '6M': '6 Monate', YTD: 'Seit Jahresbeginn', '1J': '1 Jahr', '3J': '3 Jahre', '5J': '5 Jahre', MAX: 'Alles' };

const tagPlus = (tag: string, n: number) => new Date(Date.parse(`${tag}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const monatePlus = (tag: string, n: number) => {
  const d = new Date(`${tag}T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
};

/** Erster Tag des Zeitraums (inklusive) – MAX = null (alles) */
export function zeitraumVon(z: Zeitraum, heute: string): string | null {
  switch (z) {
    case '24H':
      return tagPlus(heute, -1);
    case '1W':
      return tagPlus(heute, -7);
    case '1M':
      return monatePlus(heute, -1);
    case '3M':
      return monatePlus(heute, -3);
    case '6M':
      return monatePlus(heute, -6);
    case 'YTD':
      return `${Number(heute.slice(0, 4)) - 1}-12-31`;
    case '1J':
      return monatePlus(heute, -12);
    case '3J':
      return monatePlus(heute, -36);
    case '5J':
      return monatePlus(heute, -60);
    default:
      return null;
  }
}

/** Ausschnitt [von, bis]; der letzte Punkt VOR `von` kommt als Startwert dazu (sonst fehlt die Änderung am ersten Tag) */
export function schneiden(p: Punkt[], von: string | null, bis?: string | null): Punkt[] {
  const r = p.filter(([d]) => (!von || d >= von) && (!bis || d <= bis));
  if (von) {
    const vor = [...p].reverse().find(([d]) => d < von);
    if (vor && (!r.length || r[0]![0] !== vor[0])) r.unshift(vor);
  }
  return r;
}

export interface Kennzahlen {
  start: number;
  ende: number;
  von: string;
  bis: string;
  differenz: number;
  prozent: number | null;
  /** E253: Gewinn/Verlust durch Kurse (ohne Ein-/Auszahlungen) – nur mit zeitgewichteter Rendite, sonst null */
  gewinn: number | null;
  /** E253: Ein- minus Auszahlungen im Zeitraum (= Wertänderung − Gewinn) – nur mit zeitgewichteter Rendite */
  einzahlungen: number | null;
  hoch: { wert: number; datum: string };
  tief: { wert: number; datum: string };
  /** größter Rückgang vom Hoch, als Anteil (−0,12 = −12 %) */
  maxRueckgang: { anteil: number; von: string; bis: string } | null;
  /** annualisierte Schwankung (Standardabweichung der Tagesrenditen · √252), Anteil */
  volatilitaet: number | null;
  besterTag: { datum: string; anteil: number } | null;
  schlechtesterTag: { datum: string; anteil: number } | null;
  /** Anteil der Tage mit Plus */
  plusTage: number | null;
  /** jährliche Rendite (nur ab 1 Jahr Zeitraum), Anteil */
  proJahr: number | null;
}

/** Kennzahlen einer Wertreihe (Werte > 0). Mit `rendite` (kumulierte zeitgewichtete Rendite) zählen Ein-/Auszahlungen nicht. */
export function kennzahlen(p: Punkt[], rendite?: Punkt[]): Kennzahlen | null {
  const w = p.filter(([, v]) => Number.isFinite(v));
  if (w.length < 2) return null;
  const start = w[0]![1];
  const ende = w.at(-1)![1];
  let hoch = { wert: -Infinity, datum: '' };
  let tief = { wert: Infinity, datum: '' };
  for (const [d, v] of w) {
    if (v > hoch.wert) hoch = { wert: v, datum: d };
    if (v < tief.wert) tief = { wert: v, datum: d };
  }
  // Tagesrenditen: aus der zeitgewichteten Reihe, wenn vorhanden (dann verfälschen Einzahlungen nichts)
  const index: Punkt[] = rendite && rendite.length >= 2 ? rendite.map(([d, r]) => [d, 1 + r]) : w;
  const tage: { datum: string; anteil: number }[] = [];
  for (let i = 1; i < index.length; i++) if (index[i - 1]![1] > 0) tage.push({ datum: index[i]![0], anteil: index[i]![1] / index[i - 1]![1] - 1 });
  let spitze = index[0]!;
  let mdd: Kennzahlen['maxRueckgang'] = null;
  for (const pt of index) {
    if (pt[1] > spitze[1]) spitze = pt;
    const r = spitze[1] > 0 ? pt[1] / spitze[1] - 1 : 0;
    if (r < (mdd?.anteil ?? 0)) mdd = { anteil: r, von: spitze[0], bis: pt[0] };
  }
  const mittel = tage.reduce((s, t) => s + t.anteil, 0) / (tage.length || 1);
  const vol = tage.length >= 5 ? Math.sqrt(tage.reduce((s, t) => s + (t.anteil - mittel) ** 2, 0) / (tage.length - 1)) * Math.sqrt(252) : null;
  const sortiert = [...tage].sort((a, b) => a.anteil - b.anteil);
  const gesamt = rendite && rendite.length >= 2 ? (1 + rendite.at(-1)![1]) / (1 + rendite[0]![1]) - 1 : start ? ende / start - 1 : null;
  const jahre = (Date.parse(w.at(-1)![0]) - Date.parse(w[0]![0])) / (365.25 * 86_400_000);
  const g = rendite && rendite.length >= 2 ? gewinnAusRendite(w, rendite) : null;
  return {
    start,
    ende,
    von: w[0]![0],
    bis: w.at(-1)![0],
    differenz: ende - start,
    prozent: gesamt,
    gewinn: g,
    einzahlungen: g == null ? null : ende - start - g,
    hoch,
    tief,
    maxRueckgang: mdd,
    volatilitaet: vol,
    besterTag: sortiert.at(-1) ?? null,
    schlechtesterTag: sortiert[0] ?? null,
    plusTage: tage.length ? tage.filter((t) => t.anteil > 0).length / tage.length : null,
    proJahr: gesamt != null && jahre >= 1 ? (1 + gesamt) ** (1 / jahre) - 1 : null,
  };
}

/**
 * E253: Gewinn in Geld aus Wertreihe und zeitgewichteter Rendite: je Schritt Wert davor × Rendite des Schritts.
 * Ein-/Auszahlungen bewegen den Wert, aber nicht die Rendite – sie zählen so nicht als Gewinn. Tage nach dem letzten
 * Rendite-Punkt (Saxo rechnet nachts) zählen als reine Kursänderung.
 */
export function gewinnAusRendite(werte: Punkt[], rendite: Punkt[]): number | null {
  const wert = (d: string) => {
    let v: number | null = null;
    for (const [t, x] of werte) {
      if (t > d) break;
      v = x;
    }
    return v;
  };
  let g = 0;
  let schritte = 0;
  for (let i = 1; i < rendite.length; i++) {
    const v = wert(rendite[i - 1]![0]);
    const a = 1 + rendite[i - 1]![1];
    if (v == null || !(a > 0)) continue;
    g += v * ((1 + rendite[i]![1]) / a - 1);
    schritte++;
  }
  if (!schritte) return null;
  const letzte = rendite.at(-1)![0];
  const nach = werte.filter(([d]) => d > letzte);
  const basis = wert(letzte);
  if (nach.length && basis != null) g += nach.at(-1)![1] - basis;
  return g;
}

/** E253: Depotstand für den Kursgewinn – Gesamtwert (mit Bargeld) und je Position Wert + Stückzahl */
export interface Depotstand {
  /** JJJJ-MM-TT oder ISO mit Uhrzeit */
  d: string;
  gesamt: number;
  pos: Record<string, { wert: number; stueck?: number }>;
}

/**
 * E253: Kursgewinn zwischen zwei Ständen bei gleicher Stückzahl: je Position, die in beiden vorkommt, Wert jetzt × (Stück davor ÷
 * Stück jetzt) − Wert davor. Käufe/Verkäufe (Stückzahl ändert sich), neue und verkaufte Positionen und Bargeld (Einzahlungen) zählen nicht.
 */
export function kursGewinn(a: Depotstand, b: Depotstand): number {
  let g = 0;
  for (const [k, vb] of Object.entries(b.pos)) {
    const va = a.pos[k];
    if (!va || !(va.wert > 0) || !(vb.wert > 0)) continue;
    const faktor = va.stueck && vb.stueck ? va.stueck / vb.stueck : 1;
    g += vb.wert * faktor - va.wert;
  }
  return g;
}

/**
 * E256: Woher der Rest kommt (Wertänderung − Kursgewinn) – aus aufeinanderfolgenden Depotständen:
 * - bargeld: Änderung des Bargelds (Gesamtwert − Positionen) – Einzahlungen, Zinsen, Ausschüttungen, Währung; Käufe ziehen hier ab …
 * - handel: … und kommen hier wieder dazu: Wert gekaufter/verkaufter Stücke, neue und verkaufte Positionen
 * - bargeld + handel = Geld, das von außen kam (oder hinausging), inkl. Zinsen/Währung des Bargelds
 * Was danach übrig bleibt, liegt außerhalb der Stände (Saxo-Reihe ohne Tagesstand, unterschiedliche Saxo-Zahlen) – das rechnet die App.
 */
export function restAufschluesseln(staende: Depotstand[]): { bargeld: number; handel: number; schritte: number } {
  const st = [...staende].filter((x) => x.gesamt > 0).sort((a, b) => punktZeit(a.d) - punktZeit(b.d));
  const bar = (x: Depotstand) => x.gesamt - Object.values(x.pos).reduce((s, p) => s + (p.wert > 0 ? p.wert : 0), 0);
  let bargeld = 0;
  let handel = 0;
  for (let i = 1; i < st.length; i++) {
    const a = st[i - 1]!;
    const b = st[i]!;
    bargeld += bar(b) - bar(a);
    for (const [k, vb] of Object.entries(b.pos)) {
      if (!(vb.wert > 0)) continue;
      const va = a.pos[k];
      if (!va || !(va.wert > 0)) handel += vb.wert;
      else if (va.stueck && vb.stueck && va.stueck !== vb.stueck) handel += vb.wert - vb.wert * (va.stueck / vb.stueck);
    }
    for (const [k, va] of Object.entries(a.pos)) if (va.wert > 0 && !((b.pos[k]?.wert ?? 0) > 0)) handel -= va.wert;
  }
  return { bargeld, handel, schritte: Math.max(0, st.length - 1) };
}

/**
 * E253: Zeitgewichtete Rendite über die letzten Saxo-Werte hinaus verlängern (Saxo rechnet sie nachts und hinkt nach):
 * jeder spätere Stand verkettet Kursgewinn ÷ Gesamtwert davor. Ohne Saxo-Reihe beginnt sie beim ersten Stand mit 0.
 */
export function renditeFortsetzen(rendite: Punkt[], staende: Depotstand[]): Punkt[] {
  const r = [...rendite];
  const st = [...staende].filter((x) => x.gesamt > 0).sort((a, b) => punktZeit(a.d) - punktZeit(b.d));
  if (!st.length) return r;
  const letzte = r.at(-1);
  let basis: Depotstand | null = null;
  let wert = letzte ? letzte[1] : 0;
  for (const x of st) {
    if (letzte && punktZeit(x.d) <= punktZeit(letzte[0])) {
      basis = x;
      continue;
    }
    if (!basis) {
      basis = x;
      if (!letzte) r.push([x.d, 0]);
      continue;
    }
    wert = (1 + wert) * (1 + kursGewinn(basis, x) / basis.gesamt) - 1;
    r.push([x.d, wert]);
    basis = x;
  }
  return r;
}

/** E253: Kerze (Eröffnung = Schluss der Kerze davor, Hoch/Tief aus allen Ständen dazwischen) */
export interface BoerseKerze {
  /** Beginn (ms) */
  zeit: number;
  ms: number;
  o: number;
  h: number;
  l: number;
  c: number;
  /** Anzahl Stände in der Kerze */
  n: number;
}

/** Zeitpunkt eines Punkts in ms: Tageswerte (JJJJ-MM-TT) gelten als Schluss des Tages, Zwischenstände tragen ihre Uhrzeit */
export function punktZeit(d: string) {
  return d.length <= 10 ? Date.parse(`${d}T23:59:00Z`) : Date.parse(d);
}

/** E253: Stände zu Kerzen gleicher Länge bündeln (Woche ab Montag, Monat ab dem 1.; sonst feste Länge ab Mitternacht UTC) */
export function kerzenBauen(p: Punkt[], takt: KerzenTakt): BoerseKerze[] {
  const punkte = p.map(([d, v]) => [punktZeit(d), v] as const).filter(([t, v]) => Number.isFinite(t) && Number.isFinite(v)).sort((a, b) => a[0] - b[0]);
  const beginn = (t: number) => {
    const d = new Date(t);
    if (takt === '1Mo') return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
    if (takt === '1Wo') {
      const m = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
      return m - ((d.getUTCDay() + 6) % 7) * 86_400_000;
    }
    const ms = KERZEN_MS[takt];
    return Math.floor(t / ms) * ms;
  };
  const r: BoerseKerze[] = [];
  let vorher: number | null = null;
  for (const [t, v] of punkte) {
    const b = beginn(t);
    const k = r.at(-1);
    if (k && k.zeit === b) {
      k.h = Math.max(k.h, v);
      k.l = Math.min(k.l, v);
      k.c = v;
      k.n++;
    } else {
      const o = vorher ?? v;
      const ms = takt === '1Mo' ? Date.UTC(new Date(b).getUTCFullYear(), new Date(b).getUTCMonth() + 1, 1) - b : takt === '1Wo' ? 7 * 86_400_000 : KERZEN_MS[takt];
      r.push({ zeit: b, ms, o, h: Math.max(o, v), l: Math.min(o, v), c: v, n: 1 });
    }
    vorher = v;
  }
  return r;
}

export const KERZEN_TAKTE = ['30m', '1h', '4h', '1T', '1Wo', '1Mo'] as const;
export type KerzenTakt = (typeof KERZEN_TAKTE)[number];
export const KERZEN_TAKT_TEXT: Record<KerzenTakt, string> = { '30m': '30 Minuten', '1h': '1 Stunde', '4h': '4 Stunden', '1T': '1 Tag', '1Wo': '1 Woche', '1Mo': '1 Monat' };
export const KERZEN_MS: Record<KerzenTakt, number> = { '30m': 1_800_000, '1h': 3_600_000, '4h': 4 * 3_600_000, '1T': 86_400_000, '1Wo': 7 * 86_400_000, '1Mo': 30 * 86_400_000 };
/** höchstens so viele Kerzen (danach die jüngsten) */
export const KERZEN_MAX = 400;

/**
 * E253: passender Kerzen-Takt – nie feiner als die Daten (Median-Abstand der Stände; Tageswerte → mindestens 1 Tag) und höchstens ~150 Kerzen.
 * Zwischenstände kommen alle 30 min: 24 h → 30-min-Kerzen.
 */
export function kerzenTaktFuer(spanneMs: number, abstandMs = 0): KerzenTakt {
  for (const t of KERZEN_TAKTE) if (KERZEN_MS[t] >= abstandMs * 0.9 && spanneMs / KERZEN_MS[t] <= 150) return t;
  return '1Mo';
}

/** E253: typischer Abstand zwischen Ständen (Median, ms) */
export function medianAbstand(p: Punkt[]): number {
  const t = p.map(([d]) => punktZeit(d)).sort((a, b) => a - b);
  const ab: number[] = [];
  for (let i = 1; i < t.length; i++) if (t[i]! > t[i - 1]!) ab.push(t[i]! - t[i - 1]!);
  if (!ab.length) return 0;
  ab.sort((a, b) => a - b);
  return ab[Math.floor(ab.length / 2)]!;
}

/** Monatsrenditen (Anteil) aus einer Index- oder Wertreihe: { 2026: { 1: 0.02, … } } – Monat 1–12 */
export function monatsRenditen(p: Punkt[]): Record<number, Record<number, number>> {
  const ende = new Map<string, number>(); // JJJJ-MM → letzter Wert
  for (const [d, v] of p) ende.set(d.slice(0, 7), v);
  const monate = [...ende.keys()].sort();
  const r: Record<number, Record<number, number>> = {};
  for (let i = 1; i < monate.length; i++) {
    const vor = ende.get(monate[i - 1]!)!;
    if (!vor) continue;
    const [j, m] = monate[i]!.split('-').map(Number) as [number, number];
    (r[j] ??= {})[m] = ende.get(monate[i]!)! / vor - 1;
  }
  return r;
}

/** Jahresrenditen aus Monatsrenditen (verkettet) */
export function jahresRendite(monate: Record<number, number>): number {
  return Object.values(monate).reduce((s, m) => s * (1 + m), 1) - 1;
}

/** Reihe auf 100 am ersten Punkt (Vergleich verschieden großer Werte) */
export function aufHundert(p: Punkt[]): Punkt[] {
  const b = p.find(([, v]) => v > 0)?.[1];
  return b ? p.map(([d, v]) => [d, (v / b) * 100]) : [];
}

/** Mehrere Reihen tageweise addieren (fehlende Tage: letzter bekannter Wert der Reihe) */
export function summieren(reihen: Punkt[][]): Punkt[] {
  const tage = [...new Set(reihen.flatMap((r) => r.map(([d]) => d)))].sort();
  const zeiger = reihen.map(() => 0);
  const letzte: (number | null)[] = reihen.map(() => null);
  return tage.map((tag) => {
    let s = 0;
    reihen.forEach((r, i) => {
      while (zeiger[i]! < r.length && r[zeiger[i]!]![0] <= tag) letzte[i] = r[zeiger[i]!++]![1];
      s += letzte[i] ?? 0;
    });
    return [tag, s] as Punkt;
  });
}

// ---- Rechner ---------------------------------------------------------------------------------------

export interface SparplanZeile {
  jahr: number;
  eingezahlt: number;
  wert: number;
  ertrag: number;
  /** in heutiger Kaufkraft */
  real: number;
  /** E255: bis dahin ausgeschüttete Dividenden (nur ausschüttend – liegen nicht im Wert, sondern auf dem Konto) */
  ausgeschuettet: number;
}
/**
 * Sparplan mit monatlicher Einzahlung, jährlicher Erhöhung (Dynamik), Rendite p. a. nach Kosten, Inflation.
 * E255: `rendite` = Kursrendite; `dividende` = Dividendenrendite p. a. (Standard 0). Thesaurierend (Standard) legt der Fonds die
 * Dividenden selbst wieder an (wächst mit Kurs + Dividende); ausschüttend fließen sie aufs Konto (`ausgeschuettet`) und wachsen nicht mit.
 * Steuern sind nicht eingerechnet.
 */
export function sparplan(o: { start: number; monatlich: number; jahre: number; rendite: number; kosten?: number; dynamik?: number; inflation?: number; dividende?: number; thesaurierend?: boolean }): SparplanZeile[] {
  const zeilen: SparplanZeile[] = [];
  const div = o.dividende ?? 0;
  const thes = o.thesaurierend ?? true;
  const rMonat = (1 + o.rendite + (thes ? div : 0) - (o.kosten ?? 0)) ** (1 / 12) - 1;
  const dMonat = thes ? 0 : (1 + div) ** (1 / 12) - 1;
  let wert = o.start;
  let eingezahlt = o.start;
  let ausgeschuettet = 0;
  let rate = o.monatlich;
  for (let j = 1; j <= Math.min(o.jahre, 80); j++) {
    for (let m = 0; m < 12; m++) {
      ausgeschuettet += wert * dMonat;
      wert = wert * (1 + rMonat) + rate;
      eingezahlt += rate;
    }
    rate *= 1 + (o.dynamik ?? 0);
    zeilen.push({ jahr: j, eingezahlt, wert, ertrag: wert + ausgeschuettet - eingezahlt, real: wert / (1 + (o.inflation ?? 0)) ** j, ausgeschuettet });
  }
  return zeilen;
}

/** Entnahmeplan: wie lange reicht das Kapital bei monatlicher Entnahme (steigt mit der Inflation)? null = länger als 100 Jahre */
export function entnahme(o: { kapital: number; monatlich: number; rendite: number; inflation?: number }): { monate: number | null; verlauf: Punkt[] } {
  const rMonat = (1 + o.rendite) ** (1 / 12) - 1;
  let k = o.kapital;
  let rate = o.monatlich;
  const verlauf: Punkt[] = [['0', k]];
  for (let m = 1; m <= 1200; m++) {
    k = k * (1 + rMonat) - rate;
    if (m % 12 === 0) {
      rate *= 1 + (o.inflation ?? 0);
      verlauf.push([String(m / 12), Math.max(0, k)]);
    }
    if (k <= 0) return { monate: m, verlauf };
  }
  return { monate: null, verlauf };
}

/** Rebalancing: was kaufen/verkaufen, damit die Zielgewichte stimmen (zusätzliches Geld wird mit verteilt) */
export function rebalancing(pos: { name: string; wert: number; ziel: number }[], zusatz = 0, nurKaufen = false): { name: string; jetzt: number; ziel: number; aenderung: number }[] {
  const summeZiel = pos.reduce((s, p) => s + p.ziel, 0) || 1;
  const gesamt = pos.reduce((s, p) => s + p.wert, 0) + zusatz;
  let r = pos.map((p) => ({ name: p.name, jetzt: p.wert, ziel: (gesamt * p.ziel) / summeZiel, aenderung: (gesamt * p.ziel) / summeZiel - p.wert }));
  if (nurKaufen) {
    // nur das Zusatzgeld verteilen – auf die untergewichteten, im Verhältnis ihrer Lücke
    const luecken = r.map((x) => Math.max(0, x.aenderung));
    const summe = luecken.reduce((s, l) => s + l, 0);
    r = r.map((x, i) => ({ ...x, aenderung: summe ? (luecken[i]! / summe) * zusatz : 0 }));
  }
  return r;
}

/** Was laufende Kosten (TER) über die Jahre kosten: Endwert mit und ohne Kosten */
export function kostenEffekt(o: { betrag: number; monatlich?: number; jahre: number; rendite: number; ter: number }) {
  const mit = sparplan({ start: o.betrag, monatlich: o.monatlich ?? 0, jahre: o.jahre, rendite: o.rendite, kosten: o.ter }).at(-1)?.wert ?? o.betrag;
  const ohne = sparplan({ start: o.betrag, monatlich: o.monatlich ?? 0, jahre: o.jahre, rendite: o.rendite }).at(-1)?.wert ?? o.betrag;
  return { mit, ohne, kosten: ohne - mit };
}

/** Konzentration: Anteil der größten Positionen und effektive Anzahl (1 / Σ Anteil²) */
export function konzentration(werte: number[]) {
  const s = werte.reduce((a, b) => a + b, 0);
  if (s <= 0) return null;
  const anteile = werte.map((w) => w / s).sort((a, b) => b - a);
  return { groesste: anteile[0] ?? 0, top3: anteile.slice(0, 3).reduce((a, b) => a + b, 0), effektiv: 1 / anteile.reduce((a, b) => a + b * b, 0) };
}

/** Zinseszins: wie lange bis sich ein Betrag verdoppelt */
export function verdopplungJahre(rendite: number) {
  return rendite > 0 ? Math.log(2) / Math.log(1 + rendite) : null;
}

/** Tagesrenditen an gemeinsamen Tagen – für die Korrelation zweier Reihen */
function renditen(p: Punkt[]): Map<string, number> {
  const r = new Map<string, number>();
  for (let i = 1; i < p.length; i++) if (p[i - 1]![1] > 0) r.set(p[i]![0], p[i]![1] / p[i - 1]![1] - 1);
  return r;
}
/** Korrelation der Tagesrenditen (−1 … 1); null bei weniger als 20 gemeinsamen Tagen */
export function korrelation(a: Punkt[], b: Punkt[]): number | null {
  const ra = renditen(a);
  const rb = renditen(b);
  const x: number[] = [];
  const y: number[] = [];
  for (const [d, v] of ra) {
    const w = rb.get(d);
    if (w !== undefined) {
      x.push(v);
      y.push(w);
    }
  }
  if (x.length < 20) return null;
  const mx = x.reduce((s, v) => s + v, 0) / x.length;
  const my = y.reduce((s, v) => s + v, 0) / y.length;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < x.length; i++) {
    sxy += (x[i]! - mx) * (y[i]! - my);
    sxx += (x[i]! - mx) ** 2;
    syy += (y[i]! - my) ** 2;
  }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
}

/**
 * „Was wäre wenn“: Einmalbetrag am Tag `von` (erster Kurs ab dann) und/oder monatlich ab dann (erster Kurs jedes Monats)
 * in einen Wert mit Kursreihe `p` – was wäre es am letzten Kurs wert? Ohne Kosten, Steuern und Dividenden.
 */
export function wasWaereWenn(p: Punkt[], o: { von: string; einmal: number; monatlich: number }) {
  const ab = p.filter(([d]) => d >= o.von);
  if (!ab.length) return null;
  let stueck = ab[0]![1] > 0 ? o.einmal / ab[0]![1] : 0;
  let eingezahlt = o.einmal;
  if (o.monatlich > 0) {
    let monat = '';
    for (const [d, k] of ab) {
      if (d.slice(0, 7) !== monat && k > 0) {
        monat = d.slice(0, 7);
        stueck += o.monatlich / k;
        eingezahlt += o.monatlich;
      }
    }
  }
  const ende = ab.at(-1)!;
  const wert = stueck * ende[1];
  const verlauf: Punkt[] = [];
  let s = ab[0]![1] > 0 ? o.einmal / ab[0]![1] : 0;
  let monat = '';
  for (const [d, k] of ab) {
    if (o.monatlich > 0 && d.slice(0, 7) !== monat && k > 0) {
      monat = d.slice(0, 7);
      s += o.monatlich / k;
    }
    verlauf.push([d, s * k]);
  }
  return { start: ab[0]![0], ende: ende[0], eingezahlt, wert, gewinn: wert - eingezahlt, prozent: eingezahlt ? wert / eingezahlt - 1 : null, verlauf };
}
