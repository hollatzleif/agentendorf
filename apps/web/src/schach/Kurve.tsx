import { useState } from 'react';
import { EINSTUFUNG_TEXT, EINSTUFUNG_ZEICHEN, sanDeutsch, type SchachGespeicherterZug, type ZugEinstufung } from '@dorf/shared/schach';

/**
 * E279 – Verlauf der Gewinnchance aus Leifs Sicht (0–100 %). Eine Linie, 50 % als Mittellinie, Fehler/Patzer/Ungenauigkeiten
 * als Punkte mit Zeichen (Farbe nie allein). Hover/Tippen zeigt den Zug, Klick springt zur Stellung.
 */
const FARBE: Partial<Record<ZugEinstufung, string>> = { ungenau: '#fab219', fehler: '#ec835a', patzer: '#d03b3b' };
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
          const e = q.z.urteil?.einstufung;
          const f = e ? FARBE[e] : undefined;
          return f ? (
            <g key={q.i}>
              <circle cx={x(q.i)} cy={y(q.p)} r={5} fill={f} className="punkt" />
              <text x={x(q.i)} y={y(q.p) - 9} textAnchor="middle" className="zeichen">
                {EINSTUFUNG_ZEICHEN[e!]}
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
            {h.z.urteil && <> · {EINSTUFUNG_TEXT[h.z.urteil.einstufung]}</>}
          </>
        ) : (
          'Fahr über die Kurve oder tipp einen Punkt an.'
        )}
      </p>
    </figure>
  );
}
