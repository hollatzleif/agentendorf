import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Chess } from 'chess.js';
import type { DrawShape } from 'chessground/draw';
import type { Key } from 'chessground/types';
import { MOTIV_TEXT, sanDeutsch, uciZug, zugBeurteilen, type FehlerMotiv, type SchachRaetsel, type SchachRaetselStand } from '@dorf/shared/schach';
import { api } from '../api';
import { Brett } from './Brett';
import { analysieren } from './engine';
import { klangFuerZug, klangSpielen } from './klang';

/**
 * E280 – Rätsel: zuerst fällige eigene Fehler (Wiederholung nach Lernkurve), sonst Lichess-Rätsel zu Leifs Schwächen in seiner
 * Stärke. Lichess: der erste Zug gehört dem Gegner, danach abwechselnd. Jedes Matt zählt als richtig (wie auf Lichess); bei
 * eigenen Rätseln zählt auch ein anderer Zug, den die Engine als gleich gut einstuft.
 */
type Phase = 'gegner' | 'dran' | 'pruefen' | 'geloest' | 'falsch';

const sanVon = (fen: string, uci: string) => {
  const m = new Chess(fen).moves({ verbose: true }).find((x) => x.from + x.to + (x.promotion ?? '') === uci);
  return m ? sanDeutsch(m.san) : uci;
};

export function RaetselAnsicht({ motivVorgabe }: { motivVorgabe?: FehlerMotiv | null }) {
  const qc = useQueryClient();
  const [quelle, setQuelle] = useState<'auto' | 'eigen' | 'lichess'>('auto');
  const [motiv, setMotiv] = useState<FehlerMotiv | ''>(motivVorgabe ?? '');
  const [runde, setRunde] = useState(0);
  const stand = useQuery({ queryKey: ['schach', 'raetsel', 'stand'], queryFn: () => api<SchachRaetselStand>('/api/schach/raetsel/stand'), refetchInterval: (q) => (q.state.data?.import.status === 'laeuft' ? 3000 : false) });
  const naechstes = useQuery({
    queryKey: ['schach', 'raetsel', 'naechstes', quelle, motiv, runde],
    queryFn: () => api<{ raetsel: SchachRaetsel | null }>(`/api/schach/raetsel/naechstes?quelle=${quelle}${motiv ? `&motiv=${motiv}` : ''}`),
    staleTime: Infinity,
  });
  const importieren = useMutation({
    mutationFn: () => api('/api/schach/raetsel/import', { methode: 'POST' }),
    onSettled: () => void qc.invalidateQueries({ queryKey: ['schach', 'raetsel', 'stand'] }),
  });
  const s = stand.data;
  const r = naechstes.data?.raetsel ?? null;
  return (
    <div className="schach-raetsel" data-testid="schach-raetsel">
      <div className="karte schach-raetsel-kopf">
        {s && (
          <p>
            Rätsel-Elo <strong data-testid="schach-raetsel-elo">{s.elo}</strong> · heute {s.heute.geloest}/{s.heute.versuche} gelöst · eigene Fehler: {s.faelligEigene} fällig von {s.eigene} ·
            Lichess-Rätsel: {s.lichess.toLocaleString('de')}
          </p>
        )}
        <p className="knopfreihe">
          <select value={quelle} onChange={(e) => setQuelle(e.target.value as typeof quelle)} aria-label="Quelle">
            <option value="auto">Erst meine Fehler, dann passende Rätsel</option>
            <option value="eigen">Nur meine Fehler</option>
            <option value="lichess">Nur Lichess-Rätsel</option>
          </select>
          <select value={motiv} onChange={(e) => setMotiv(e.target.value as FehlerMotiv | '')} aria-label="Thema">
            <option value="">Thema: meine Schwächen</option>
            {(Object.keys(MOTIV_TEXT) as FehlerMotiv[]).map((m) => (
              <option key={m} value={m}>
                {MOTIV_TEXT[m]}
              </option>
            ))}
          </select>
        </p>
        {s && s.lichess === 0 && (
          <p className="leise">
            Noch keine Lichess-Rätsel geladen.{' '}
            <button type="button" className="knopf klein" disabled={s.import.status === 'laeuft' || importieren.isPending} onClick={() => importieren.mutate()} data-testid="schach-import">
              Rätsel holen (~300 MB, einmalig)
            </button>
          </p>
        )}
        {s && s.import.status === 'laeuft' && (
          <p className="leise" data-testid="schach-import-stand">
            Lade Rätsel … {s.import.gelesen.toLocaleString('de')} gelesen, {s.import.uebernommen.toLocaleString('de')} übernommen.
          </p>
        )}
        {s && s.import.status === 'fehler' && <p className="fehler">Rätsel-Import: {s.import.fehler}</p>}
      </div>
      {naechstes.isLoading && <p className="leise">Suche ein Rätsel …</p>}
      {naechstes.data && !r && (
        <p className="karte leise" data-testid="schach-raetsel-leer">
          {quelle === 'eigen' ? 'Keine eigenen Fehler gespeichert – spiel eine Partie, deine Fehler werden zu Rätseln.' : 'Gerade kein passendes Rätsel. Hol die Lichess-Rätsel oder spiel eine Partie.'}
        </p>
      )}
      {r && <RaetselBrett key={`${r.id}-${runde}`} r={r} onWeiter={() => setRunde((x) => x + 1)} />}
    </div>
  );
}

function RaetselBrett({ r, onWeiter }: { r: SchachRaetsel; onWeiter: () => void }) {
  const qc = useQueryClient();
  // Lichess: Leif spielt die Seite, die NACH dem ersten Zug am Zug ist
  const leif = r.quelle === 'lichess' ? (new Chess(r.fen).turn() === 'w' ? 'b' : 'w') : new Chess(r.fen).turn();
  const [schritt, setSchritt] = useState(0);
  const [fen, setFen] = useState(r.fen);
  const [letzter, setLetzter] = useState<[string, string] | null>(null);
  const [phase, setPhase] = useState<Phase>(r.quelle === 'lichess' ? 'gegner' : 'dran');
  const [tipps, setTipps] = useState(0);
  const [meldung, setMeldung] = useState('');
  const [ergebnis, setErgebnis] = useState<{ elo: number; naechsteInTagen: number | null } | null>(null);
  const fertig = useRef(false);
  const vorRef = useRef(r.fen);

  const melden = useMutation({
    mutationFn: (geloest: boolean) => api<{ elo: number; naechsteInTagen: number | null }>(`/api/schach/raetsel/${r.id}`, { body: { geloest, tipps } }),
    onSuccess: (e) => {
      setErgebnis(e);
      void qc.invalidateQueries({ queryKey: ['schach', 'raetsel', 'stand'] });
    },
  });

  const ziehe = (f: string, uci: string) => {
    klangSpielen(klangFuerZug(f, uci));
    const c = new Chess(f);
    c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), ...(uci[4] ? { promotion: uci[4] } : {}) });
    setFen(c.fen());
    setLetzter([uci.slice(0, 2), uci.slice(2, 4)]);
    return c.fen();
  };

  // Gegnerzug automatisch
  useEffect(() => {
    if (phase !== 'gegner') return;
    const uci = r.zuege[schritt];
    if (!uci) return;
    const t = setTimeout(() => {
      ziehe(fen, uci);
      setSchritt((x) => x + 1);
      setPhase('dran');
    }, 600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const abschliessen = (geloest: boolean) => {
    if (fertig.current) return;
    fertig.current = true;
    setPhase(geloest ? 'geloest' : 'falsch');
    if (!geloest) klangSpielen('falsch');
    melden.mutate(geloest);
  };

  const zug = async (uci: string) => {
    if (phase !== 'dran') return;
    const soll = r.zuege[schritt]!;
    const c = new Chess(fen);
    const m = uciZug(c, uci);
    if (!m) return;
    const vorher = fen;
    vorRef.current = fen;
    const nach = ziehe(fen, uci);
    const matt = new Chess(nach).isCheckmate();
    const richtig = uci === soll || matt;
    if (!richtig && r.quelle === 'eigen') {
      // anderer Zug: gleich gut laut Engine?
      setPhase('pruefen');
      try {
        const a = await analysieren({ fen: vorher, tiefe: 14, multipv: 3 }, true);
        const b = await analysieren({ fen: nach, tiefe: 14, multipv: 1 });
        const u = zugBeurteilen(vorher, uci, a, b);
        if (u && (u.einstufung === 'bester' || u.einstufung === 'gut')) {
          setMeldung(`Auch gut! Die Engine hatte ${sanVon(vorher, soll)} im Sinn.`);
          return abschliessen(true);
        }
        setFen(vorher);
        setMeldung(`${u ? u.text : 'Nicht der richtige Zug.'} Lösung: ${sanVon(vorher, soll)}.`);
      } catch {
        setFen(vorher);
        setMeldung(`Nicht der richtige Zug. Lösung: ${sanVon(vorher, soll)}.`);
      }
      return abschliessen(false);
    }
    if (!richtig) {
      setFen(vorher);
      setMeldung(`Nicht der richtige Zug. Lösung: ${sanVon(vorher, soll)}.`);
      return abschliessen(false);
    }
    const weiter = schritt + 1;
    if (weiter >= r.zuege.length || matt) {
      setMeldung(matt ? 'Matt! Gelöst.' : 'Gelöst!');
      return abschliessen(true);
    }
    setSchritt(weiter);
    setPhase('gegner');
  };

  const loesungZeigen = () => {
    const ziel = r.zuege[schritt];
    if (phase !== 'dran' || !ziel) return;
    abschliessen(false);
    setMeldung(`Lösung: ${sanVon(fen, ziel)}`);
  };

  const soll = r.zuege[schritt];
  const pfeile = useMemo<DrawShape[]>(() => {
    if (!soll) return [];
    if (phase === 'falsch' || (phase === 'dran' && tipps >= 2)) return [{ orig: soll.slice(0, 2) as Key, dest: soll.slice(2, 4) as Key, brush: 'green' }];
    if (phase === 'dran' && tipps === 1) return [{ orig: soll.slice(0, 2) as Key, brush: 'green' }];
    return [];
  }, [soll, phase, tipps]);

  return (
    <div className="schach-spiel">
      <div className="schach-brett-spalte">
        <Brett fen={fen} ausSicht={leif} ziehbar={phase === 'dran' ? leif : null} letzterZug={letzter} pfeile={pfeile} onZug={(u) => void zug(u)} />
      </div>
      <div className="schach-seite">
        <div className="karte">
          <p>
            <strong>{leif === 'w' ? 'Weiß' : 'Schwarz'} am Zug</strong> {r.quelle === 'lichess' ? <span className="leise">· Lichess-Rätsel {r.rating}</span> : <span className="leise">· aus deiner Partie</span>}
          </p>
          {r.hinweis && <p>{r.hinweis}</p>}
          {r.quelle === 'lichess' && phase !== 'dran' && phase !== 'gegner' && r.themen.length > 0 && <p className="leise">Themen: {r.themen.join(', ')}</p>}
          {phase === 'gegner' && <p className="leise">Der Gegner zieht …</p>}
          {phase === 'pruefen' && <p className="leise">Prüfe deinen Zug …</p>}
          {meldung && (
            <p className={phase === 'geloest' ? 'erfolg' : phase === 'falsch' ? 'fehler' : ''} data-testid="schach-raetsel-meldung">
              {meldung}
            </p>
          )}
          {ergebnis && (
            <p className="leise">
              Rätsel-Elo jetzt {ergebnis.elo}
              {ergebnis.naechsteInTagen !== null && ` · kommt wieder in ${ergebnis.naechsteInTagen} Tag${ergebnis.naechsteInTagen === 1 ? '' : 'en'}`}
            </p>
          )}
          <p className="knopfreihe">
            {phase === 'dran' && (
              <>
                <button type="button" className="knopf" disabled={tipps >= 2} onClick={() => setTipps((t) => t + 1)} data-testid="schach-raetsel-tipp">
                  💡 Tipp {tipps ? `(${tipps}/2)` : ''}
                </button>
                <button type="button" className="knopf" onClick={loesungZeigen}>
                  Lösung zeigen
                </button>
              </>
            )}
            {(phase === 'geloest' || phase === 'falsch') && (
              <button type="button" className="knopf haupt" onClick={onWeiter} data-testid="schach-raetsel-weiter">
                Nächstes Rätsel
              </button>
            )}
          </p>
        </div>
      </div>
    </div>
  );
}
