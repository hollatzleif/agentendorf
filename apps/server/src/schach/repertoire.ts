import { createHash } from 'node:crypto';
import { Chess } from 'chess.js';
import type { SchachRepertoireStellung } from '@dorf/shared/schach';

/**
 * E281 – Eröffnungs-Repertoire aus PGN (Schachhaus/repertoire/weiss.pgn bzw. schwarz.pgn, in Obsidian oder jedem
 * Schachprogramm gepflegt). Varianten in Klammern werden mitgelesen. Jede Stellung, in der Leif am Zug ist, wird eine
 * Karte: „Was spielst du hier?“ → der Zug aus dem Repertoire. Eigener kleiner Leser, weil chess.js Varianten verwirft.
 */

type Token = { art: 'zug' | 'auf' | 'zu' | 'kopf' | 'ende'; text: string };

function zerlegen(pgn: string): Token[] {
  const t: Token[] = [];
  let i = 0;
  while (i < pgn.length) {
    const c = pgn[i]!;
    if (c === '{') {
      const e = pgn.indexOf('}', i);
      i = e < 0 ? pgn.length : e + 1;
    } else if (c === ';') {
      const e = pgn.indexOf('\n', i);
      i = e < 0 ? pgn.length : e + 1;
    } else if (c === '[') {
      const e = pgn.indexOf(']', i);
      t.push({ art: 'kopf', text: pgn.slice(i + 1, e < 0 ? pgn.length : e) });
      i = e < 0 ? pgn.length : e + 1;
    } else if (c === '(') (t.push({ art: 'auf', text: '(' }), i++);
    else if (c === ')') (t.push({ art: 'zu', text: ')' }), i++);
    else if (/\s/.test(c)) i++;
    else {
      let j = i;
      while (j < pgn.length && !/[\s(){};[]/.test(pgn[j]!)) j++;
      const w = pgn.slice(i, j);
      i = j;
      if (/^(1-0|0-1|1\/2-1\/2|\*)$/.test(w)) t.push({ art: 'ende', text: w });
      else if (/^\$\d+$/.test(w) || /^\d+\.+$/.test(w)) continue;
      else {
        const z = w.replace(/^\d+\.+/, '').replace(/[!?]+$/, '');
        if (z) t.push({ art: 'zug', text: z });
      }
    }
  }
  return t;
}

export function repertoireLesen(pgn: string, farbe: 'w' | 'b', datei: string): { stellungen: SchachRepertoireStellung[]; fehler: string[] } {
  const fehler: string[] = [];
  const stellungen = new Map<string, SchachRepertoireStellung>();
  const tokens = zerlegen(pgn);
  let startFen: string | undefined;
  let linie = '';
  let partieNr = 0;
  // Stapel: je Klammer-Ebene die Stellung VOR dem letzten Zug der Ebene darüber
  let brett = new Chess();
  let vorLetztem: string | null = null;
  const stapel: { fen: string; vorLetztem: string | null }[] = [];
  const neuePartie = () => {
    brett = startFen ? new Chess(startFen) : new Chess();
    vorLetztem = null;
    stapel.length = 0;
  };
  let inPartie = false;
  for (const tk of tokens) {
    if (tk.art === 'kopf') {
      const m = tk.text.match(/^(\w+)\s+"(.*)"$/);
      if (inPartie) {
        inPartie = false;
        startFen = undefined;
        linie = '';
      }
      if (m?.[1] === 'FEN') startFen = m[2];
      if (m?.[1] === 'Event' || m?.[1] === 'Opening' || m?.[1] === 'Linie') linie = m[2] ?? linie;
      continue;
    }
    if (!inPartie) {
      inPartie = true;
      partieNr++;
      neuePartie();
    }
    if (tk.art === 'ende') {
      inPartie = false;
      startFen = undefined;
      linie = '';
      continue;
    }
    if (tk.art === 'auf') {
      stapel.push({ fen: brett.fen(), vorLetztem });
      // Variante ersetzt den letzten Zug: zurück vor ihn
      if (vorLetztem) brett = new Chess(vorLetztem);
      continue;
    }
    if (tk.art === 'zu') {
      const s = stapel.pop();
      if (s) {
        brett = new Chess(s.fen);
        vorLetztem = s.vorLetztem;
      }
      continue;
    }
    const vor = brett.fen();
    let m;
    try {
      m = brett.move(tk.text);
    } catch {
      m = null;
    }
    if (!m) {
      if (fehler.length < 20) fehler.push(`${datei}, Partie ${partieNr}: Zug „${tk.text}“ ist in dieser Stellung nicht möglich.`);
      continue;
    }
    if (m.color === farbe) {
      const schluessel = vor.split(' ').slice(0, 4).join(' ');
      const id = createHash('sha256').update(`${farbe}|${schluessel}`).digest('hex').slice(0, 16);
      const da = stellungen.get(id);
      if (da && da.uci !== `${m.from}${m.to}${m.promotion ?? ''}`) {
        if (fehler.length < 20) fehler.push(`${datei}: In derselben Stellung stehen zwei Züge (${da.san} und ${m.san}) – es gilt ${da.san}.`);
      } else if (!da)
        stellungen.set(id, { id, fen: vor, san: m.san, uci: `${m.from}${m.to}${m.promotion ?? ''}`, linie: linie || `Linie ${partieNr}`, farbe, faellig: null });
    }
    vorLetztem = vor;
  }
  return { stellungen: [...stellungen.values()], fehler };
}
