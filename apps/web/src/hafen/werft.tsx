// E252: Werft – Vorlagen, Bausteine und Lern-Bot-Varianten im Bot-Formular; Werft-Tafel im Terminal Kielwasser.
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { KRYPTO_BANDIT_STANDARD, KRYPTO_STANDARD, KRYPTO_VORLAGEN, type KryptoBacktest, type KryptoBanditArm, type KryptoEinstellung, type KryptoTerminal } from '@dorf/shared';
import { api, ApiFehler } from '../api';
import { Em, EmText } from './zeichen';

type Setzen = (f: (x: KryptoEinstellung) => KryptoEinstellung) => void;

/** Vorlagen über den Standard legen (Name/Avatar der Vorlage) – nur beim Anlegen */
export function VorlagenWahl({ setzen }: { setzen: Setzen }) {
  const [gewaehlt, setGewaehlt] = useState<string | null>(null);
  return (
    <fieldset className="hafen-vorlagen" data-testid="vorlagen">
      <legend>Vorlage (Startpunkt – alles danach änderbar)</legend>
      <div className="hafen-vorlagen-liste">
        {KRYPTO_VORLAGEN.map((v) => (
          <button
            key={v.schluessel}
            type="button"
            className={`hafen-vorlage${gewaehlt === v.schluessel ? ' an' : ''}`}
            aria-pressed={gewaehlt === v.schluessel}
            title={v.idee}
            data-testid={`vorlage-${v.schluessel}`}
            onClick={() => {
              setGewaehlt(v.schluessel);
              setzen(() => ({ ...v.einstellung(structuredClone(KRYPTO_STANDARD)), name: v.name, avatar: v.avatar }));
            }}
          >
            <b>
              <Em e={v.avatar} /> {v.name}
            </b>
            <small>{v.kurz}</small>
          </button>
        ))}
      </div>
    </fieldset>
  );
}

const num = (v: string) => Number(v);

/** Bausteine: Kurven-Fortschritt, Schwarm, Stopps nach Schwankung, Zeit-Stopp */
export function BausteineFelder({ e, setzen }: { e: KryptoEinstellung; setzen: Setzen }) {
  const sw = e.regeln.schwarm ?? { an: false, minBots: 2, minuten: 10, pflicht: false };
  const vo = e.ausstieg.volatil ?? { an: false, slFaktor: 2, tpFaktor: 3 };
  const zs = e.ausstieg.zeitStopp ?? { minuten: 0, minPlusProzent: 0 };
  const schwarm = (p: Partial<typeof sw>) => setzen((x) => ({ ...x, regeln: { ...x.regeln, schwarm: { ...sw, ...p } } }));
  const volatil = (p: Partial<typeof vo>) => setzen((x) => ({ ...x, ausstieg: { ...x.ausstieg, volatil: { ...vo, ...p } } }));
  const zeit = (p: Partial<typeof zs>) => setzen((x) => ({ ...x, ausstieg: { ...x.ausstieg, zeitStopp: { ...zs, ...p } } }));
  return (
    <fieldset data-testid="bausteine">
      <legend>
        <EmText t="🛠️ Werft-Bausteine" />
      </legend>
      <label title="Wie voll die Bonding Curve ist (0 % = frisch, 100 % = Abschluss auf PumpSwap). Außerhalb des Bereichs kauft der Bot nicht; innerhalb +5 Punkte.">
        Kurve gefüllt ab %
        <input type="number" min={0} max={99} step={1} data-testid="kurve-min" value={e.filter.kurveMinProzent ?? 0} onChange={(ev) => setzen((x) => ({ ...x, filter: { ...x.filter, kurveMinProzent: num(ev.target.value) } }))} />
      </label>
      <label>
        Kurve gefüllt bis %
        <input type="number" min={1} max={100} step={1} data-testid="kurve-max" value={e.filter.kurveMaxProzent ?? 100} onChange={(ev) => setzen((x) => ({ ...x, filter: { ...x.filter, kurveMaxProzent: num(ev.target.value) } }))} />
      </label>
      <label className="hafen-haken" title="Zählt, wie viele andere Bots deiner Flotte denselben Token gerade gekauft haben: +10 Punkte je Bot (höchstens +30).">
        <input type="checkbox" data-testid="schwarm-an" checked={sw.an} onChange={(ev) => schwarm({ an: ev.target.checked })} /> 🐝 Schwarm-Signal
      </label>
      {sw.an && (
        <>
          <label>
            Schwarm: andere Bots mindestens
            <input type="number" min={1} max={10} step={1} value={sw.minBots} onChange={(ev) => schwarm({ minBots: num(ev.target.value) })} />
          </label>
          <label>
            Schwarm: Käufe der letzten min
            <input type="number" min={1} max={120} step={1} value={sw.minuten} onChange={(ev) => schwarm({ minuten: num(ev.target.value) })} />
          </label>
          <label className="hafen-haken" title="Nur kaufen, wenn genug andere Bots schon drin sind (sonst nur Punkte).">
            <input type="checkbox" checked={sw.pflicht} onChange={(ev) => schwarm({ pflicht: ev.target.checked })} /> nur im Schwarm kaufen
          </label>
        </>
      )}
      <label className="hafen-haken" title="Stop-Loss und Trailing = Faktor × Schwankung der letzten 2 min (3–60 %); Take-Profit-Stufen so skaliert, dass die erste bei Faktor × Schwankung liegt. Ohne genug Echtzeit-Ticks gelten die festen Werte.">
        <input type="checkbox" data-testid="volatil-an" checked={vo.an} onChange={(ev) => volatil({ an: ev.target.checked })} /> 🌊 Stopps nach Schwankung
      </label>
      {vo.an && (
        <>
          <label>
            Stop = σ ×
            <input type="number" min={0.5} max={6} step={0.1} value={vo.slFaktor} onChange={(ev) => volatil({ slFaktor: num(ev.target.value) })} />
          </label>
          <label>
            erstes Ziel = σ ×
            <input type="number" min={0.5} max={12} step={0.1} value={vo.tpFaktor} onChange={(ev) => volatil({ tpFaktor: num(ev.target.value) })} />
          </label>
        </>
      )}
      <label title="Läuft ein Trade nach so vielen Minuten nicht mindestens um den Mindest-Gewinn, verkauft der Bot (0 = aus). Spart Zeit und Kapital für bessere Chancen.">
        ⏱️ Zeit-Stopp nach min (0 = aus)
        <input type="number" min={0} max={240} step={1} data-testid="zeitstopp-min" value={zs.minuten} onChange={(ev) => zeit({ minuten: num(ev.target.value) })} />
      </label>
      {zs.minuten > 0 && (
        <label>
          Zeit-Stopp: mindestens +%
          <input type="number" min={-50} max={200} step={0.5} value={zs.minPlusProzent} onChange={(ev) => zeit({ minPlusProzent: num(ev.target.value) })} />
        </label>
      )}
    </fieldset>
  );
}

/** Varianten des Lern-Bots (Thompson Sampling) */
export function VariantenFelder({ e, setzen }: { e: KryptoEinstellung; setzen: Setzen }) {
  const b = e.bandit ?? structuredClone(KRYPTO_BANDIT_STANDARD);
  const arm = (i: number, p: Partial<KryptoBanditArm>) => setzen((x) => ({ ...x, bandit: { ...b, arme: b.arme.map((a, j) => (j === i ? { ...a, ...p } : a)) } }));
  return (
    <fieldset data-testid="varianten">
      <legend>
        <EmText t="🎰 Varianten des Lern-Bots" />
      </legend>
      <p className="leise breit" style={{ margin: 0, gridColumn: '1 / -1' }}>
        Vor jedem Kauf zieht der Bot eine Variante (Thompson Sampling): Varianten mit besserer Rendite nach Gebühren werden immer öfter gezogen, die anderen bekommen weiter Chancen. Filter, Risk-Gate und Limits gelten für alle.
      </p>
      <label title="So viele gedachte Trades mit 0 % stehen am Anfang jeder Variante – zieht frühe Ausreißer zur Mitte.">
        Vorwissen (gedachte Trades)
        <input type="number" min={1} max={20} step={1} value={b.vorwissen} onChange={(ev) => setzen((x) => ({ ...x, bandit: { ...b, vorwissen: num(ev.target.value) } }))} />
      </label>
      <div className="hafen-arme breit" style={{ gridColumn: '1 / -1' }}>
        <div className="hafen-arm kopf" aria-hidden>
          <span>Name</span>
          <span>ab Punkten</span>
          <span>TP +%</span>
          <span>SL −%</span>
          <span>Trail %</span>
          <span>≤ min</span>
          <span />
        </div>
        {b.arme.map((a, i) => (
          <div key={i} className="hafen-arm" data-testid="variante">
            <input aria-label={`Variante ${i + 1} Name`} value={a.name} maxLength={24} onChange={(ev) => arm(i, { name: ev.target.value })} />
            <input aria-label={`Variante ${i + 1} ab Punkten`} type="number" min={0} max={100} value={a.minPunkte} onChange={(ev) => arm(i, { minPunkte: num(ev.target.value) })} />
            <input
              aria-label={`Variante ${i + 1} Take-Profit`}
              value={a.takeProfit.map((t) => t.beiProzent).join('/')}
              title="Stufen mit / getrennt, z. B. 30/80 – die letzte verkauft den Rest"
              onChange={(ev) => {
                const stufen = ev.target.value
                  .split('/')
                  .map((s) => Number(s.trim()))
                  .filter((n) => n > 0)
                  .slice(0, 4);
                if (stufen.length) arm(i, { takeProfit: stufen.map((p, j) => ({ beiProzent: p, verkaufProzent: j === stufen.length - 1 ? 100 : 50 })) });
              }}
            />
            <input aria-label={`Variante ${i + 1} Stop-Loss`} type="number" min={1} max={90} value={a.stopLossProzent} onChange={(ev) => arm(i, { stopLossProzent: num(ev.target.value) })} />
            <input aria-label={`Variante ${i + 1} Trailing`} type="number" min={0} max={90} value={a.trailingProzent} onChange={(ev) => arm(i, { trailingProzent: num(ev.target.value) })} />
            <input aria-label={`Variante ${i + 1} Haltedauer`} type="number" min={1} max={1440} value={a.maxHaltMinuten} onChange={(ev) => arm(i, { maxHaltMinuten: num(ev.target.value) })} />
            <button type="button" className="klein" aria-label={`Variante ${i + 1} entfernen`} disabled={b.arme.length <= 2} onClick={() => setzen((x) => ({ ...x, bandit: { ...b, arme: b.arme.filter((_, j) => j !== i) } }))}>
              ✕
            </button>
          </div>
        ))}
      </div>
      <div className="hafen-knoepfe breit" style={{ gridColumn: '1 / -1' }}>
        {b.arme.length < 10 && (
          <button type="button" className="klein" onClick={() => setzen((x) => ({ ...x, bandit: { ...b, arme: [...b.arme, { name: `Variante ${b.arme.length + 1}`, minPunkte: 60, takeProfit: [{ beiProzent: 40, verkaufProzent: 100 }], stopLossProzent: 20, trailingProzent: 0, maxHaltMinuten: 30 }] } }))}>
            + Variante
          </button>
        )}
        <button type="button" className="klein" onClick={() => setzen((x) => ({ ...x, bandit: structuredClone(KRYPTO_BANDIT_STANDARD) }))}>
          Standard-Varianten
        </button>
      </div>
      <small className="leise breit" style={{ gridColumn: '1 / -1' }}>
        Varianten umbenennen, hinzufügen oder entfernen? Dann im Terminal „Lernstand zurücksetzen“ – sonst bleibt das Gelernte der alten Namen liegen.
      </small>
    </fieldset>
  );
}

const pz = (n: number | null | undefined, d = 1) => (n == null ? '–' : `${n >= 0 ? '+' : ''}${n.toLocaleString('de-DE', { maximumFractionDigits: d })} %`);

/** Terminal: Werft-Tafel (Bausteine, Profile der Positionen, Schwarm, Lernstand) */
export function WerftTafel({ t }: { t: KryptoTerminal }) {
  const w = t.werft;
  const qc = useQueryClient();
  const [meldung, setMeldung] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  if (!w || (!w.bausteine.length && !w.positionen.length && !w.schwarm.length && !w.bandit)) return null;
  const b = t.bot;
  const tun = async (f: () => Promise<string>) => {
    setLaeuft(true);
    setMeldung(null);
    try {
      setMeldung(await f());
      await qc.invalidateQueries({ queryKey: ['krypto'] });
    } catch (x) {
      setMeldung(x instanceof ApiFehler ? x.message : String(x));
    } finally {
      setLaeuft(false);
    }
  };
  const zuruecksetzen = () =>
    tun(async () => {
      if (!window.confirm('Lernstand dieses Lern-Bots löschen? Alle Varianten fangen wieder bei null an.')) return 'abgebrochen';
      const r = await api<{ geloescht: number }>(`/api/krypto/bots/${b.id}/lernstand/zuruecksetzen`, { methode: 'POST' });
      return `Lernstand gelöscht (${r.geloescht} Varianten).`;
    });
  const vortrainieren = () =>
    tun(async () => {
      let j = await api<KryptoBacktest>('/api/krypto/backtests', { methode: 'POST', body: { einstellung: b.einstellung, vonStunden: 72, lernenFuer: b.id } });
      for (let i = 0; i < 600 && j.status === 'laeuft'; i++) {
        await new Promise((r) => setTimeout(r, 1000));
        j = await api<KryptoBacktest>(`/api/krypto/backtests/${j.id}`);
      }
      if (j.status === 'fehler') throw new Error(j.fehler ?? 'Backtest fehlgeschlagen');
      const k = j.ergebnis?.kennzahlen;
      return `Vortraining fertig: ${k?.trades ?? 0} Trades auf 72 h Aufzeichnung (${pz(k?.gewinnProzent)}) – gelernt übernommen.`;
    });
  const max = w.bandit ? Math.max(5, ...w.bandit.arme.map((a) => Math.abs(a.mittelProzent) + a.streuungProzent / Math.sqrt(a.n + w.bandit!.vorwissen))) : 5;
  return (
    <section className="kw-tafel kw-werft" aria-label="Werft" data-testid="kw-werft">
      <div className="kw-chart-kopf">
        <h3>
          <Em e="🛠️" /> Werft
        </h3>
        <div className="kw-werft-chips" data-testid="werft-bausteine">
          {w.bausteine.map((x) => (
            <span key={x} className="kw-pille">
              {x}
            </span>
          ))}
        </div>
      </div>

      {w.bandit && (
        <div className="kw-bandit" data-testid="werft-bandit">
          <div className="kw-chart-kopf">
            <span className="mono leise" style={{ fontSize: '0.74rem' }}>
              🎰 Lernstand · {w.bandit.trades} geschlossene Trades · Vorwissen {w.bandit.vorwissen}
            </span>
            {b.modus === 'paper' && (
              <span className="kw-zeile">
                <button type="button" className="kw-knopf" disabled={laeuft} onClick={() => void vortrainieren()} title="Spielt die letzten 72 h Aufzeichnung mit diesem Bot ab und übernimmt, was die Varianten dabei gelernt haben">
                  {laeuft ? 'läuft …' : '⏩ Vortrainieren'}
                </button>
                <button type="button" className="kw-knopf" disabled={laeuft} onClick={() => void zuruecksetzen()}>
                  ↺ Lernstand zurücksetzen
                </button>
              </span>
            )}
          </div>
          <ul className="kw-arme">
            {w.bandit.arme.map((a) => {
              const u = a.streuungProzent / Math.sqrt(a.n + w.bandit!.vorwissen);
              const lage = (v: number) => 50 + (v / max) * 50;
              return (
                <li key={a.name} data-testid="werft-arm" title={`${a.profil}\nab ${a.minPunkte} Punkten · ${a.ziehungen}× gezogen${a.letzteZiehung ? ` · zuletzt ${new Date(a.letzteZiehung).toLocaleTimeString('de-AT')}` : ''}`}>
                  <span className="kw-arm-name">
                    <b>{a.name}</b>
                    <small className="leise">{a.profil}</small>
                  </span>
                  <span className="kw-arm-balken" aria-label={`Rendite ${pz(a.mittelProzent)} ± ${u.toFixed(1)} %`}>
                    <i className="null" />
                    <i className="band" style={{ left: `${Math.max(0, lage(a.mittelProzent - u))}%`, width: `${Math.min(100, lage(a.mittelProzent + u)) - Math.max(0, lage(a.mittelProzent - u))}%` }} />
                    <i className={`punkt ${a.mittelProzent >= 0 ? 'plus' : 'minus'}`} style={{ left: `${lage(a.mittelProzent)}%` }} />
                  </span>
                  <span className="mono">{pz(a.mittelProzent)}</span>
                  <span className="mono leise">
                    n {a.n} · {a.ziehungen}×
                  </span>
                  <span className="kw-arm-p" title="Wahrscheinlichkeit, dass diese Variante die beste ist">
                    <i style={{ width: `${Math.round(a.besteWahrscheinlichkeit * 100)}%` }} />
                    <b className="mono">{Math.round(a.besteWahrscheinlichkeit * 100)} %</b>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {w.positionen.length > 0 && (
        <ul className="kw-eintraege" data-testid="werft-positionen">
          {w.positionen.map((p) => (
            <li key={p.id}>
              <span className="mono">{p.symbol}</span>
              <span className="kw-kurve" title={p.kurveProzent == null ? 'Kurve unbekannt' : `Bonding Curve ${p.kurveProzent.toFixed(0)} % gefüllt`}>
                <i style={{ width: `${p.kurveProzent ?? 0}%` }} />
              </span>
              <span className="mono" style={{ fontSize: '0.74rem' }}>
                {p.variante ? `🎰 ${p.variante} · ` : ''}SL −{p.stopProzent} %{p.trailingProzent ? ` · Trail ${p.trailingProzent} %` : ''} · TP +{p.tpProzent.join('/+')} % · ≤ {p.maxHaltMinuten} min{p.zeitStopp ? ` · ⏱️ ${p.zeitStopp}` : ''}
                {p.sigmaProzent != null ? ` · σ ${p.sigmaProzent} %` : ''} · <b className={(p.plusProzent ?? 0) >= 0 ? 'plus' : 'minus'}>{pz(p.plusProzent)}</b>
              </span>
            </li>
          ))}
        </ul>
      )}

      {w.schwarm.length > 0 && (
        <div className="kw-werft-chips" data-testid="werft-schwarm" title="Tokens, die andere Bots deiner Flotte gerade gekauft haben">
          <span className="leise mono" style={{ fontSize: '0.72rem' }}>
            🐝 Schwarm:
          </span>
          {w.schwarm.map((s) => (
            <span key={s.mint} className="kw-token">
              {s.symbol} <b>{s.bots}</b>
            </span>
          ))}
        </div>
      )}
      {meldung && (
        <p className="mono" role="status" style={{ fontSize: '0.76rem', margin: '0.4rem 0 0' }}>
          {meldung}
        </p>
      )}
    </section>
  );
}
