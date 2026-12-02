import { describe, expect, it } from 'vitest';
import { gewinnAusRendite, kennzahlen, kerzenBauen, kerzenTaktFuer, kursGewinn, medianAbstand, renditeFortsetzen, schneiden, zeitraumVon, type Depotstand, type Punkt } from '@dorf/shared';
import { testDorf } from './hilfen.js';
import { kopf } from './etappe7.test.js';

/** E253: Gewinn ohne Ein-/Auszahlungen, 24 h aus Zwischenständen (alle 30 min, 8 Tage), Kerzen */
describe('Börse: Gewinn ohne Einzahlungen (E253)', () => {
  it('Einzahlung hebt den Wert, nicht den Gewinn – Prozent und Geld haben dasselbe Vorzeichen', () => {
    // Tag 1→2: Kurs −1 % (10 000 → 9 900), Tag 2→3: 1 000 eingezahlt, Kurs ±0 → 10 900
    const werte: Punkt[] = [
      ['2026-11-23', 10_000],
      ['2026-11-24', 9_900],
      ['2026-11-25', 10_900],
    ];
    const rendite: Punkt[] = [
      ['2026-11-23', 0.1],
      ['2026-11-24', 0.1 * 0.99 + -0.01],
      ['2026-11-25', 0.1 * 0.99 + -0.01],
    ];
    const k = kennzahlen(werte, rendite)!;
    expect(k.differenz).toBeCloseTo(900);
    expect(k.prozent!).toBeCloseTo(-0.01, 6);
    expect(k.gewinn!).toBeCloseTo(-100, 6);
    expect(k.einzahlungen!).toBeCloseTo(1000, 6);
    // ohne Rendite-Reihe (einzelne Position): kein Gewinn getrennt
    expect(kennzahlen(werte)!.gewinn).toBeNull();
  });

  it('Tage nach dem letzten Rendite-Punkt zählen als Kursänderung', () => {
    const g = gewinnAusRendite(
      [
        ['2026-11-23', 1000],
        ['2026-11-24', 1010],
        ['2026-11-25', 1030],
      ],
      [
        ['2026-11-23', 0],
        ['2026-11-24', 0.01],
      ],
    );
    expect(g).toBeCloseTo(30);
  });
});

describe('Börse: Kursgewinn aus den Positionen (E253)', () => {
  const st = (d: string, gesamt: number, pos: Depotstand['pos']): Depotstand => ({ d, gesamt, pos });
  it('Einzahlung und Kauf zählen nicht – nur Kursbewegung bei gleicher Stückzahl', () => {
    const a = st('2026-11-28', 10_000, { A: { wert: 6000, stueck: 60 }, B: { wert: 3000, stueck: 10 } });
    // A +1 %, B: 5 Stück dazugekauft bei gleichem Kurs, 1000 eingezahlt (Bargeld), C neu
    const b = st('2026-11-29', 12_560, { A: { wert: 6060, stueck: 60 }, B: { wert: 4500, stueck: 15 }, C: { wert: 500, stueck: 1 } });
    expect(kursGewinn(a, b)).toBeCloseTo(60, 6);
  });

  it('Saxos Rendite hinkt nach → mit den Tagesständen fortgeschrieben; Prozent und Kursgewinn haben dasselbe Vorzeichen', () => {
    // Saxo-Rendite bis 26.11.; danach −1 % Kurs und 600 eingezahlt
    const saxo: Punkt[] = [
      ['2026-11-25', 0.05],
      ['2026-11-26', 0.05],
    ];
    const tage = [
      st('2026-11-26', 10_000, { A: { wert: 9000, stueck: 90 } }),
      st('2026-11-27', 10_510, { A: { wert: 8910, stueck: 90 } }),
    ];
    const r = renditeFortsetzen(saxo, tage);
    expect(r.at(-1)![0]).toBe('2026-11-27');
    expect(r.at(-1)![1]).toBeCloseTo(1.05 * (1 - 90 / 10_000) - 1, 9);
    const k = kennzahlen(
      [
        ['2026-11-25', 10_000],
        ['2026-11-26', 10_000],
        ['2026-11-27', 10_510],
      ],
      r,
    )!;
    expect(k.prozent!).toBeLessThan(0);
    expect(k.gewinn!).toBeCloseTo(-90, 6);
    expect(k.einzahlungen!).toBeCloseTo(600, 6);
  });

  it('ohne Saxo-Reihe (Zwischenstände) beginnt die Rendite beim ersten Stand mit 0', () => {
    const r = renditeFortsetzen([], [st('2026-12-01T08:00', 1000, { A: { wert: 900, stueck: 9 } }), st('2026-12-01T08:30', 1009, { A: { wert: 909, stueck: 9 } })]);
    expect(r).toEqual([
      ['2026-12-01T08:00', 0],
      ['2026-12-01T08:30', expect.closeTo(0.009, 9)],
    ]);
  });
});

describe('Börse: 24 h und Kerzen (E253)', () => {
  it('24 h startet beim Vortag; Zwischenstände mit Uhrzeit lassen sich schneiden', () => {
    expect(zeitraumVon('24H', '2026-12-01')).toBe('2026-11-30');
    const st: Punkt[] = [
      ['2026-11-30T08:00', 1],
      ['2026-11-30T12:00', 2],
      ['2026-12-01T09:00', 3],
    ];
    expect(schneiden(st, '2026-11-30T10:00').map(([d]) => d)).toEqual(['2026-11-30T08:00', '2026-11-30T12:00', '2026-12-01T09:00']);
  });

  it('Kerzen: Eröffnung = Schluss davor, Hoch/Tief aus den Ständen, Woche ab Montag', () => {
    const p: Punkt[] = [
      ['2026-11-30T08:00', 100],
      ['2026-11-30T08:30', 104],
      ['2026-11-30T09:10', 97],
      ['2026-11-30T09:40', 99],
      ['2026-11-30T10:05', 101],
    ];
    const k = kerzenBauen(p, '1h');
    expect(k.map((x) => [x.o, x.h, x.l, x.c, x.n])).toEqual([
      [100, 104, 100, 104, 2],
      [104, 104, 97, 99, 2],
      [99, 101, 99, 101, 1],
    ]);
    // Tageswerte gelten als Tagesschluss: Mo 30.11. + Di 1.12. in einer Woche, So 29.11. in der Woche davor
    const w = kerzenBauen(
      [
        ['2026-11-29', 10],
        ['2026-11-30', 12],
        ['2026-12-01', 11],
      ],
      '1Wo',
    );
    expect(w).toHaveLength(2);
    expect(new Date(w[1]!.zeit).toISOString().slice(0, 10)).toBe('2026-11-30');
    expect(w[1]).toMatchObject({ o: 10, h: 12, l: 10, c: 11 });
    const H = 3_600_000;
    const T = 86_400_000;
    // Zwischenstände alle 30 min: 24 h → 30-min-Kerzen
    expect(kerzenTaktFuer(T, H / 2)).toBe('30m');
    expect(kerzenTaktFuer(4 * T, H / 2)).toBe('1h');
    // nur Tageswerte: nie feiner als 1 Tag (sonst Stunden-Kerzen mit Lücken)
    expect(kerzenTaktFuer(2 * T, T)).toBe('1T');
    expect(kerzenTaktFuer(60 * T, T)).toBe('1T');
    expect(kerzenTaktFuer(365 * T, T)).toBe('1Wo');
    expect(kerzenTaktFuer(5 * 365 * T, T)).toBe('1Mo');
    expect(medianAbstand(p)).toBe(30 * 60_000);
    // 30-min-Kerzen: jede halbe Stunde eine eigene Kerze
    expect(kerzenBauen(p, '30m')).toHaveLength(5);
  });
});

describe('Saxo-Zwischenstände (E253)', () => {
  it('jeder Abruf merkt Kontowert und Werte je Position, höchstens 8 Tage; Analyse liefert sie', async () => {
    const AUTH = 'https://live.logonvalidation.net';
    const depot = { gesamt: 12500 };
    let n = 0;
    const holen = (async (eingabe: string | URL | Request) => {
      const url = String(eingabe);
      const json = (x: unknown) => new Response(JSON.stringify(x), { status: 200, headers: { 'Content-Type': 'application/json' } });
      if (url === `${AUTH}/token`) {
        n++;
        return json({ access_token: `a${n}`, expires_in: 1200, refresh_token: `r${n}`, refresh_token_expires_in: 2400 });
      }
      const pfad = new URL(url).pathname.replace('/openapi', '');
      if (pfad === '/port/v1/clients/me') return json({ ClientKey: 'CK', DefaultCurrency: 'CHF' });
      if (pfad === '/port/v1/balances/me') return json({ TotalValue: depot.gesamt, CashBalance: 500, Currency: 'CHF' });
      if (pfad === '/port/v1/netpositions/me')
        return json({ Data: [{ NetPositionId: 'N', NetPositionBase: { Amount: 10, AssetType: 'Stock' }, NetPositionView: { CurrentPrice: 1200, MarketValueInBaseCurrency: depot.gesamt - 500 }, DisplayAndFormat: { Description: 'Nestlé', Symbol: 'NESN:xswx', Currency: 'CHF' } }] });
      if (pfad === '/hist/v4/performance/timeseries') return json({ Balance: { AccountValue: [] }, TimeWeighted: { Accumulated: [] } });
      return new Response('{}', { status: 404 });
    }) as typeof fetch;
    const d = await testDorf({ saxoHolen: holen, env: { SAXO_APP_KEY: 'APPKEY', SAXO_APP_SECRET: 'APPSECRET' } });
    const h = await kopf(d);
    const { url } = (await d.app.inject({ method: 'POST', url: '/api/boerse/saxo/anmelden', headers: h })).json() as { url: string };
    await d.app.inject({ url: `/api/boerse/saxo/rueckruf?code=C&state=${encodeURIComponent(new URL(url).searchParams.get('state')!)}` });
    await d.saxo.aktualisieren(true);
    const start = d.uhr.jetzt();
    for (let i = 1; i <= 3; i++) {
      for (let m = 0; m < 3; m++) {
        d.uhr.vor(10 * 60_000);
        await d.saxo.erneuern();
      }
      depot.gesamt += 100;
      await d.saxo.aktualisieren(true);
    }
    const a = d.saxo.analyse()!;
    expect(a.stunden!.map((x) => x.gesamt)).toEqual([12500, 12600, 12700, 12800]);
    expect(a.stunden![3]!.werte['NESN:xswx']).toBe(12300);
    expect(a.stunden![3]!.stueck?.['NESN:xswx']).toBe(10);
    expect(a.stunden![0]!.zeit).toBe(start);
    // nach 8 Tagen sind die alten weg
    for (let m = 0; m < 8 * 24 * 6 + 1; m++) {
      d.uhr.vor(10 * 60_000);
      await d.saxo.erneuern();
    }
    await d.saxo.aktualisieren(true);
    expect(d.saxo.analyse()!.stunden).toHaveLength(1);
  });
});

describe('Börse: Rest aufschlüsseln (E256)', () => {
  it('Kauf aus Bargeld ergibt zusammen 0, Einzahlung und Zinsen landen im Bargeld', async () => {
    const { restAufschluesseln } = await import('@dorf/shared');
    const st = (d: string, gesamt: number, pos: Record<string, { wert: number; stueck?: number }>) => ({ d, gesamt, pos });
    // Tag 1: 1000 bar + A 9000 (90 Stk); Tag 2: 500 eingezahlt; Tag 3: 1000 in A gekauft (10 Stk, Kurs gleich) + 3 Zinsen
    const r = restAufschluesseln([
      st('2026-11-27', 10_000, { A: { wert: 9000, stueck: 90 } }),
      st('2026-11-28', 10_500, { A: { wert: 9000, stueck: 90 } }),
      st('2026-11-29', 10_503, { A: { wert: 10_000, stueck: 100 } }),
    ]);
    expect(r.handel).toBeCloseTo(1000, 6);
    expect(r.bargeld).toBeCloseTo(500 + 3 - 1000, 6);
    expect(r.bargeld + r.handel).toBeCloseTo(503, 6);
    expect(r.schritte).toBe(2);
  });
});
