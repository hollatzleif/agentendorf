import { useState } from 'react';
import { EINSTUFUNG_TEXT, EINSTUFUNG_ZEICHEN, KLASSE_TEXT, KLASSE_ZEICHEN, sanDeutsch, type BerichtKlasse, type SchachGespeicherterZug, type ZugEinstufung } from '@dorf/shared/schach';

/**
 * E279 – Verlauf der Gewinnchance aus Leifs Sicht (0–100 %). Eine Linie, 50 % als Mittellinie, Fehler/Patzer/Ungenauigkeiten
 * als Punkte mit Zeichen (Farbe nie allein). Hover/Tippen zeigt den Zug, Klick springt zur Stellung.
 */
const FARBE: Partial<Record<ZugEinstufung, string>> = { ungenau: '#fab219', fehler: '#ec835a', patzer: '#d03b3b' };
/** E288: mit Spielbericht – auch Brillant/Stark/Verpasst, Züge des Gegners als Ring */
const KLASSE_FARBE: Partial<Record<BerichtKlasse, string>> = { brillant: '#1baaa6', stark: '#5c8bb0', ungenau: '#e6a817', verpasst: '#dd6b4a', fehler: '#e58f2a', patzer: '#ca3431' };
function markierung(z: SchachGespeicherterZug): { farbe: string; zeichen: string; text: string } | null {
  if (z.bericht) {
    const f = KLASSE_FARBE[z.bericht.klasse];
    return f ? { farbe: f, zeichen: KLASSE_ZEICHEN[z.bericht.klasse], text: KLASSE_TEXT[z.bericht.klasse] } : null;
  }
  const e = z.urteil?.einstufung;
  const f = e ? FARBE[e] : undefined;
  return f ? { farbe: f, zeichen: EINSTUFUNG_ZEICHEN[e!], text: EINSTUFUNG_TEXT[e!] } : null;
}
const B = 600;
const H = 160;
const R = { l: 46, r: 8, o: 10, u: 18 };

export function Kurve({ zuege, farbe, aktiv, onWahl }: { zuege: SchachGespeicherterZug[]; farbe: 'w' | 'b'; aktiv: number | null; onWahl: (i: number) => void }) {
  const [hover, setHover] = useState<number | null>(null);
  // fehlende Werte (Gegnerzüge) mit dem letzten bekannten auffüllen
  let letzter = 50;
  const punkte = zuege.map((z, i) => {
    if (z.weissProzent !== null) letzter = z.weissProzent;
    const p = farbe === 'w' ? letzter : 100 - letzter;
    return { i, p, z };
  });
  if (punkte.length < 2) return null;
  const x = (i: number) => R.l + (i / (punkte.length - 1)) * (B - R.l - R.r);
  const y = (p: number) => R.o + (1 - p / 100) * (H - R.o - R.u);
  const pfad = punkte.map((q, k) => `${k ? 'L' : 'M'}${x(q.i).toFixed(1)},${y(q.p).toFixed(1)}`).join(' ');
  const zeige = hover ?? aktiv;
  const h = zeige !== null ? punkte[zeige] : null;
  return (
    <figure className="schach-kurve" data-testid="schach-kurve">
      <figcaption className="leise">Deine Gewinnchance im Verlauf</figcaption>
      <svg viewBox={`0 0 ${B} ${H}`} role="img" aria-label="Gewinnchance im Verlauf der Partie" onMouseLeave={() => setHover(null)}>
        {[0, 50, 100].map((p) => (
          <g key={p}>
            <line x1={R.l} x2={B - R.r} y1={y(p)} y2={y(p)} className={p === 50 ? 'mitte' : 'gitter'} />
            <text x={R.l - 6} y={y(p) + 4} textAnchor="end" className="achse">
              {p} %
            </text>
          </g>
        ))}
        <path d={pfad} className="linie" />
        {h && <line x1={x(h.i)} x2={x(h.i)} y1={R.o} y2={H - R.u} className="fadenkreuz" />}
        {punkte.map((q) => {
          const m = markierung(q.z);
          // Züge des Gegners (Leifs Farbe zieht bei geradem/ungeradem Index – aus der Stellung vor dem Zug)
          const gegnerZug = q.z.fenVorher.split(' ')[1] !== farbe;
          return m ? (
            <g key={q.i} className={gegnerZug ? 'gegner' : ''}>
              <circle cx={x(q.i)} cy={y(q.p)} r={5} fill={gegnerZug ? 'var(--flaeche, #fff)' : m.farbe} stroke={m.farbe} strokeWidth={gegnerZug ? 2.5 : 0} className="punkt" />
              <text x={x(q.i)} y={y(q.p) - 9} textAnchor="middle" className="zeichen">
                {m.zeichen}
              </text>
            </g>
          ) : null;
        })}
        {/* breite, unsichtbare Trefferflächen je Zug */}
        {punkte.map((q) => (
          <rect
            key={`t${q.i}`}
            x={x(q.i) - (B - R.l - R.r) / (punkte.length - 1) / 2}
            y={0}
            width={(B - R.l - R.r) / (punkte.length - 1)}
            height={H}
            fill="transparent"
            onMouseEnter={() => setHover(q.i)}
            onClick={() => onWahl(q.i + 1)}
          />
        ))}
      </svg>
      <p className="schach-kurve-info leise" aria-live="polite">
        {h ? (
          <>
            Zug {Math.floor(h.i / 2) + 1}: <strong>{sanDeutsch(h.z.san)}</strong> · {Math.round(h.p)} %
            {markierung(h.z) ? <> · {markierung(h.z)!.text}</> : h.z.bericht ? <> · {KLASSE_TEXT[h.z.bericht.klasse]}</> : h.z.urteil && <> · {EINSTUFUNG_TEXT[h.z.urteil.einstufung]}</>}
          </>
        ) : (
          'Fahr über die Kurve oder tipp einen Punkt an.'
        )}
      </p>
    </figure>
  );
}
