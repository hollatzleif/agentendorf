import type { KryptoEinstellung, KryptoUebersicht } from '@dorf/shared';

/** E276/E278: Bausteine des Markts dex im Bot-Formular – nur sichtbar, wenn markt = dex. Leer = aus. */
type Gruppe = 'filter' | 'regeln' | 'limits' | 'ausstieg' | 'simulation';

export function DexFelder({ e, setzen }: { e: KryptoEinstellung; setzen: (f: (x: KryptoEinstellung) => KryptoEinstellung) => void }) {
  const wert = (g: Gruppe, k: string) => (e[g] as Record<string, unknown>)[k];
  const feld = (g: Gruppe, k: string, label: string, hilfe?: string) => {
    const v = wert(g, k);
    return (
      <label title={hilfe}>
        {label}
        <input
          type="number"
          step="any"
          data-testid={`dex-${k}`}
          value={typeof v === 'number' ? v : ''}
          placeholder="aus"
          onChange={(ev) =>
            setzen((x) => {
              const neu = { ...(x[g] as Record<string, unknown>) };
              if (ev.target.value === '') delete neu[k];
              else neu[k] = Number(ev.target.value);
              return { ...x, [g]: neu };
            })
          }
        />
      </label>
    );
  };
  const auswahl = <T extends string>(g: Gruppe, k: string, label: string, optionen: [T | '', string][]) => (
    <label>
      {label}
      <select
        data-testid={`dex-${k}`}
        value={String(wert(g, k) ?? '')}
        onChange={(ev) =>
          setzen((x) => {
            const neu = { ...(x[g] as Record<string, unknown>) };
            if (ev.target.value === '') delete neu[k];
            else neu[k] = ev.target.value;
            return { ...x, [g]: neu };
          })
        }
      >
        {optionen.map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </label>
  );
  const rs = e.filter.ruecksetzer60m;
  const xb = e.regeln.signale?.xBuzz;
  return (
    <fieldset data-testid="dex-felder">
      <legend>DEX-Bausteine (Solana-Pools, Kurse jede Minute)</legend>
      {feld('filter', 'minLiquiditaetUsd', 'Liquidität mindestens ($)')}
      {feld('filter', 'maxLiquiditaetUsd', 'Liquidität höchstens ($)')}
      {feld('filter', 'minTxH1', 'Trades 1 h mindestens')}
      {feld('filter', 'minHistorieMinuten', 'Beobachtet seit mindestens (min)', 'So lange muss das Dorf den Token schon jede Minute beobachten, bevor er gekauft wird.')}
      <label title="Kaufen nur im Rücksetzer: so weit unter dem beobachteten 60-min-Hoch (leer = aus).">
        Rücksetzer vom 60-min-Hoch (% von–bis)
        <span style={{ display: 'flex', gap: '0.3rem' }}>
          {(['minProzent', 'maxProzent'] as const).map((k) => (
            <input
              key={k}
              type="number"
              step="any"
              aria-label={`Rücksetzer ${k === 'minProzent' ? 'mindestens' : 'höchstens'}`}
              value={rs?.[k] ?? ''}
              placeholder="aus"
              onChange={(ev) =>
                setzen((x) => {
                  const f = { ...x.filter };
                  const alt = x.filter.ruecksetzer60m ?? { minProzent: 3, maxProzent: 30 };
                  if (ev.target.value === '') delete f.ruecksetzer60m;
                  else f.ruecksetzer60m = { ...alt, [k]: Number(ev.target.value) };
                  return { ...x, filter: f };
                })
              }
            />
          ))}
        </span>
      </label>
      {feld('filter', 'maxAenderungH1', 'Änderung 1 h höchstens (%)', 'Nicht hinterherlaufen.')}
      {feld('filter', 'maxAenderungM5', 'Änderung 5 min höchstens (%)')}
      {feld('filter', 'minAbsAenderungH1', 'Änderung 1 h mindestens als Betrag (%)')}
      {auswahl('regeln', 'sortierung', 'Sortierung', [
        ['', 'trending (Standard)'],
        ['trending', 'trending'],
        ['buzz', 'X-Buzz zuerst'],
        ['volumenSpike', 'Volumen-Sprung'],
        ['juengste', 'jüngster Pool'],
        ['buzzDip', 'Buzz + Rücksetzer'],
      ])}
      {feld('regeln', 'topN', 'Nur die besten N Kandidaten')}
      {feld('regeln', 'taktMinuten', 'Einstiege prüfen alle (min)', 'Ausstiege laufen trotzdem jede Minute.')}
      {feld('limits', 'budgetUsd', 'Budget ($, ersetzt Startkapital)')}
      {feld('limits', 'einsatzProTradeUsd', 'Einsatz je Trade ($)')}
      {feld('limits', 'maxTagesverlustUsd', 'Tagesverlust höchstens ($)')}
      {auswahl('ausstieg', 'stil', 'Ausstiegs-Stil', [
        ['', 'wie Take-Profit-Stufen'],
        ['full', 'full – alles bei TP 1'],
        ['split', 'split – Teil verkaufen, Rest läuft'],
        ['runner', 'runner – wenig verkaufen, Rest läuft'],
      ])}
      {feld('ausstieg', 'tpVerkaufProzent', 'Bei TP 1 verkaufen (%)')}
      {feld('ausstieg', 'runnerTrailProzent', 'Rest: Trailing vom Hoch (%)', 'Nach TP 1 steht der Stopp auf Einstand, dazu dieses Trailing.')}
      {feld('ausstieg', 'liquiditaetNotausUsd', 'Notaus unter Liquidität ($)')}
      {auswahl('simulation', 'gebuehrModell', 'Gebühren', [
        ['', 'realistisch (Standard)'],
        ['realistisch', 'realistisch – Pool-Gebühr + Preiseinfluss'],
        ['flat', 'flat – fester Satz, keine Slippage (Turnier)'],
      ])}
      {e.simulation.gebuehrModell === 'flat' && feld('simulation', 'gebuehrProSeiteProzent', 'Gebühr je Seite (%)')}
      <label title="Braucht X_BEARER_TOKEN auf dem Server (dorf krypto-x-einrichten). Ohne Schlüssel oder nach dem Tagesdeckel bleibt der Bot in Cash.">
        X-Buzz Pflicht: Posts mindestens / in Minuten
        <span style={{ display: 'flex', gap: '0.3rem', alignItems: 'center' }}>
          <input
            type="checkbox"
            aria-label="X-Buzz an"
            data-testid="dex-xbuzz"
            checked={!!xb?.an}
            onChange={(ev) => setzen((x) => ({ ...x, regeln: { ...x.regeln, signale: { boost: false, socials: false, smart: false, ...x.regeln.signale, xBuzz: { minPosts: 5, minuten: 15, ...x.regeln.signale?.xBuzz, an: ev.target.checked } } } }))}
          />
          {(['minPosts', 'minuten'] as const).map((k) => (
            <input
              key={k}
              type="number"
              step={1}
              disabled={!xb?.an}
              aria-label={k === 'minPosts' ? 'X-Posts mindestens' : 'X-Zeitraum Minuten'}
              value={xb?.[k] ?? (k === 'minPosts' ? 5 : 15)}
              onChange={(ev) => setzen((x) => ({ ...x, regeln: { ...x.regeln, signale: { boost: false, socials: false, smart: false, ...x.regeln.signale, xBuzz: { an: true, minPosts: 5, minuten: 15, ...x.regeln.signale?.xBuzz, [k]: Number(ev.target.value) } } } }))}
            />
          ))}
        </span>
      </label>
      <small className="leise" style={{ gridColumn: '1 / -1' }}>
        Pump.fun-Filter (Rug, Dev, Kurve, Alter in Sekunden …) wirken im Markt dex nicht. Gebühren anderer Pools als PumpSwap/Raydium AMM sind angenommen (1 %).
      </small>
    </fieldset>
  );
}

/** Kopfzeile: Markt dex und X-Buzz – nur, wenn das Kryptowerk sie meldet */
export function dexStatusText(u: KryptoUebersicht): string | null {
  const d = u.dex;
  if (!d) return null;
  const teile = [`DEX: ${d.beobachtet} Pools im Blick${d.fehler ? ` (${d.fehler})` : ''}`];
  if (d.xbuzz) teile.push(d.xbuzz.eingerichtet ? `X-Buzz ${d.xbuzz.abfragenHeute} Abfragen heute (${d.xbuzz.usdHeute.toFixed(2)} von ${d.xbuzz.deckelUsd.toFixed(2)} $)${d.xbuzz.fehler ? ` – ${d.xbuzz.fehler}` : ''}` : 'X-Buzz nicht eingerichtet');
  return teile.join(' · ');
}
