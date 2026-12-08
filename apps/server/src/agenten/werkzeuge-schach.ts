import { Chess } from 'chess.js';
import { z } from 'zod';
import {
  EINSTUFUNG_TEXT,
  faktenText,
  gewinnchance,
  MOTIV_TEXT,
  PHASE_TEXT,
  pvSan,
  sanDeutsch,
  sanEnglisch,
  stellungsFakten,
  varianteText,
  wertText,
  zugBeurteilen,
  type EngineAnalyse,
} from '@dorf/shared/schach';
import type { Schachhaus } from '../schach/dienst.js';
import type { SchachWerkzeug } from './leine-schach.js';
import type { WerkzeugAufrufErgebnis, WerkzeugDefinition } from './werkzeuge.js';

/** E279 – Schach-Werkzeuge für den Trainer (und den Bürgermeister). Alles nur lesen/rechnen, nichts nach draußen. */
export const SCHACH_DEFINITIONEN: Record<SchachWerkzeug, Omit<WerkzeugDefinition, 'name'> & { name: SchachWerkzeug }> = {
  schach_stellung: {
    name: 'schach_stellung',
    description:
      'Wertet eine Schachstellung aus: Fakten vom Code (Material, Phase, hängende Figuren, Fesselungen, Königssicherheit, was der Gegner droht) und die besten Züge der Engine (Stockfish) mit Bewertung, Gewinnchance und Hauptvariante. Züge in deutscher Notation (K D T L S). Nutze das IMMER, bevor du über eine Stellung sprichst – erfinde keine Varianten.',
    input_schema: {
      type: 'object',
      properties: {
        fen: { type: 'string', description: 'Stellung als FEN' },
        varianten: { type: 'integer', minimum: 1, maximum: 5, description: 'Wie viele Kandidatenzüge (Standard 3)' },
      },
      required: ['fen'],
      additionalProperties: false,
    },
  },
  schach_zug_pruefen: {
    name: 'schach_zug_pruefen',
    description:
      'Prüft einen Zug in einer Stellung mit der Engine: legal?, Einstufung (bester/gut/ungenau/Fehler/Patzer), Verlust an Gewinnchance, Motiv (z. B. Figur eingestellt, Gabel zugelassen, Matt verpasst), der beste Zug stattdessen und die beste Antwort des Gegners. Für „Was wäre, wenn ich X spiele?“ und bevor du einen Zug empfiehlst.',
    input_schema: {
      type: 'object',
      properties: {
        fen: { type: 'string', description: 'Stellung VOR dem Zug (FEN)' },
        zug: { type: 'string', description: 'Zug in SAN (deutsch Sf3 oder englisch Nf3) oder UCI (g1f3)' },
      },
      required: ['fen', 'zug'],
      additionalProperties: false,
    },
  },
  schach_partien: {
    name: 'schach_partien',
    description:
      'Leifs gespeicherte Partien im Schachhaus: ohne id die Liste (Gegner, Ergebnis, Genauigkeit, Fehler/Patzer); mit id eine Partie Zug für Zug mit den Urteilen des Codes (Einstufung, Motiv, bester Zug) – für Nachbesprechungen.',
    input_schema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Kennung einer Partie (aus der Liste)' },
        anzahl: { type: 'integer', minimum: 1, maximum: 50, description: 'Länge der Liste (Standard 10)' },
      },
      required: [],
      additionalProperties: false,
    },
  },
  schach_fehler: {
    name: 'schach_fehler',
    description:
      'Leifs Fehlerkatalog: Fehler und Patzer aus allen Partien nach Motiv (Figur eingestellt, Gabel zugelassen, Matt übersehen …) und Phase, Trend der letzten 30 Tage, die zwei größten Schwächen, die letzten Fehler mit Stellung, dazu Rätsel-Elo und Stand der Wiederholungen. Für Trainingsempfehlungen.',
    input_schema: { type: 'object', properties: {}, required: [], additionalProperties: false },
  },
};

export interface SchachUmgebung {
  schach?: Schachhaus;
  log(werkzeug: string, eingabe: unknown, ergebnis: string, erlaubt: boolean): void;
}

function fenPruefen(fen: string): Chess {
  try {
    return new Chess(fen);
  } catch (e) {
    throw new Error(`Ungültige FEN: ${(e as Error).message}`);
  }
}

function zeilenText(a: EngineAnalyse): string[] {
  const farbe = new Chess(a.fen).turn();
  return a.zeilen.map((z, i) => {
    const san = pvSan(a.fen, z.pv, 8);
    return `${i + 1}. ${sanDeutsch(san[0] ?? z.zug)} (${wertText(z.wert)}, Gewinnchance für die Seite am Zug ${Math.round(gewinnchance(z.wert, farbe))} %): ${varianteText(a.fen, san)}`;
  });
}

/** Zug aus SAN (deutsch/englisch) oder UCI → UCI; null, wenn nicht legal */
export function zugFinden(c: Chess, eingabe: string): string | null {
  const roh = eingabe.trim().replace(/[!?]+$/, '');
  if (/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(roh)) {
    const m = c.moves({ verbose: true }).find((x) => `${x.from}${x.to}${x.promotion ?? ''}` === roh);
    return m ? roh : null;
  }
  for (const versuch of [roh, sanEnglisch(roh), roh.replace(/0/g, 'O')]) {
    const m = c.moves({ verbose: true }).find((x) => x.san === versuch || x.san.replace(/[+#]$/, '') === versuch.replace(/[+#]$/, ''));
    if (m) return `${m.from}${m.to}${m.promotion ?? ''}`;
  }
  return null;
}

export async function schachAufrufen(name: SchachWerkzeug, eingabe: unknown, u: SchachUmgebung): Promise<WerkzeugAufrufErgebnis> {
  const s = u.schach;
  if (!s) {
    const t = 'Das Schachhaus ist nicht eingerichtet.';
    u.log(name, eingabe, t, false);
    return { ok: false, text: t };
  }
  try {
    switch (name) {
      case 'schach_stellung': {
        const e = z.object({ fen: z.string().max(100), varianten: z.number().int().min(1).max(5).default(3) }).parse(eingabe);
        const c = fenPruefen(e.fen);
        const f = stellungsFakten(c.fen());
        const a = c.isGameOver() ? null : await s.engine.analysieren({ fen: c.fen(), tiefe: 16, multipv: e.varianten });
        const text = [`Stellung: ${c.fen()}`, faktenText(f), ...(a ? [`Engine (Tiefe ${a.tiefe}, Werte aus Sicht von Weiß):`, ...zeilenText(a)] : ['Die Partie ist vorbei.'])].join('\n');
        u.log(name, eingabe, a ? `beste ${a.zeilen[0]?.zug}` : 'vorbei', true);
        return { ok: true, text };
      }
      case 'schach_zug_pruefen': {
        const e = z.object({ fen: z.string().max(100), zug: z.string().min(2).max(12) }).parse(eingabe);
        const c = fenPruefen(e.fen);
        const uci = zugFinden(c, e.zug);
        if (!uci) {
          const legal = c.moves().map(sanDeutsch).join(', ');
          const t = `Der Zug „${e.zug}“ ist in dieser Stellung nicht möglich. Mögliche Züge: ${legal}`;
          u.log(name, eingabe, 'nicht legal', true);
          return { ok: true, text: t };
        }
        const vorher = await s.engine.analysieren({ fen: c.fen(), tiefe: 16, multipv: 3 });
        const nach = new Chess(c.fen());
        nach.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), ...(uci[4] ? { promotion: uci[4] } : {}) });
        const nachher = nach.isGameOver() ? null : await s.engine.analysieren({ fen: nach.fen(), tiefe: 16, multipv: 1 });
        const r = zugBeurteilen(c.fen(), uci, vorher, nachher);
        if (!r) throw new Error('Zug konnte nicht beurteilt werden.');
        const text = [
          `Zug ${sanDeutsch(r.san)}: ${EINSTUFUNG_TEXT[r.einstufung]} · Gewinnchance ${r.gewinnchanceVorher} % → ${r.gewinnchanceNachher} % (Verlust ${r.verlust} Punkte) · Bewertung ${wertText(r.vorher)} → ${wertText(r.nachher)} (Sicht Weiß)`,
          r.motiv ? `Motiv: ${MOTIV_TEXT[r.motiv]}` : '',
          `Urteil des Codes: ${r.text}`,
          r.bester && r.bester.uci !== uci ? `Bester Zug: ${sanDeutsch(r.bester.san)} – ${varianteText(c.fen(), r.bester.pvSan)}` : '',
          r.antwort ? `Beste Antwort des Gegners danach: ${varianteText(nach.fen(), r.antwort.pvSan)}` : nach.isCheckmate() ? 'Der Zug setzt matt.' : nach.isGameOver() ? 'Danach ist die Partie zu Ende (Remis).' : '',
          `Phase: ${PHASE_TEXT[r.phase]}`,
        ]
          .filter(Boolean)
          .join('\n');
        u.log(name, eingabe, `${r.einstufung} (${r.verlust})`, true);
        return { ok: true, text };
      }
      case 'schach_partien': {
        const e = z.object({ id: z.string().max(64).optional(), anzahl: z.number().int().min(1).max(50).default(10) }).parse(eingabe);
        if (!e.id) {
          const l = s.partien(e.anzahl);
          const text = l.length
            ? l.map((p) => `- ${p.id} · ${new Date(p.erstellt).toISOString().slice(0, 10)} · ${p.farbe === 'w' ? 'Weiß' : 'Schwarz'} gegen ${p.gegner} · ${p.ergebnis} · ${p.zuege} Halbzüge · Genauigkeit ${p.genauigkeit ?? '–'} % · ${p.ungenau} ungenau, ${p.fehler} Fehler, ${p.patzer} Patzer · ${p.pfad}`).join('\n')
            : 'Noch keine Partien gespeichert.';
          u.log(name, eingabe, `${l.length} Partien`, true);
          return { ok: true, text };
        }
        const p = s.partie(e.id);
        const zeilen = p.zuege.map((zg, i) => {
          const c = new Chess(zg.fenVorher);
          const nr = `${c.moveNumber()}${c.turn() === 'w' ? '.' : '…'}`;
          const u2 = zg.urteil;
          return `${nr} ${sanDeutsch(zg.san)}${u2 ? ` – ${EINSTUFUNG_TEXT[u2.einstufung]}${u2.verlust >= 5 ? ` (−${Math.round(u2.verlust)})` : ''}${u2.motiv ? `, ${MOTIV_TEXT[u2.motiv]}` : ''}${u2.besterSan && u2.einstufung !== 'bester' && u2.einstufung !== 'gut' ? `, besser ${sanDeutsch(u2.besterSan)}` : ''}${u2.verlust >= 5 ? ` [FEN vorher: ${zg.fenVorher}]` : ''}` : ''}${i === p.zuege.length - 1 ? '' : ''}`;
        });
        const text = [`Partie ${p.id}: Leif mit ${p.farbe === 'w' ? 'Weiß' : 'Schwarz'} gegen ${p.gegner}, Ergebnis ${p.ergebnis}${p.grund ? ` (${p.grund})` : ''}`, ...zeilen].join('\n');
        u.log(name, eingabe, `${p.zuege.length} Züge`, true);
        return { ok: true, text };
      }
      case 'schach_fehler': {
        const st = s.fehlerStatistik();
        const r = s.raetselStand();
        const text = [
          `Partien: ${st.partien} · Fehler/Patzer gesamt: ${st.gesamt}`,
          `Nach Motiv: ${st.nachMotiv.map((m) => `${MOTIV_TEXT[m.motiv]} ${m.anzahl} (${m.anteil} %, Trend 30 Tage ${m.trend > 0 ? '+' : ''}${m.trend})`).join('; ') || '–'}`,
          `Nach Phase: ${st.nachPhase.map((p) => `${PHASE_TEXT[p.phase]} ${p.anzahl}`).join('; ') || '–'}`,
          `Größte Schwächen (30 Tage): ${st.schwaechen.map((m) => MOTIV_TEXT[m]).join(', ') || '–'}`,
          `Rätsel: Elo ${r.elo}, ${r.geloest}/${r.versuche} gelöst, heute ${r.heute.geloest}/${r.heute.versuche}, eigene Fehler-Rätsel ${r.eigene} (fällig ${r.faelligEigene}), Lichess-Rätsel ${r.lichess}`,
          'Letzte Fehler:',
          ...st.letzte.slice(0, 10).map((f) => `- Zug ${f.zugNr}: ${sanDeutsch(f.gespielt)} statt ${sanDeutsch(f.bester)} · ${MOTIV_TEXT[f.motiv]} · −${Math.round(f.verlust)} · ${f.fen}`),
        ].join('\n');
        u.log(name, eingabe, `${st.gesamt} Fehler`, true);
        return { ok: true, text };
      }
    }
  } catch (e) {
    const t = (e as Error).message;
    u.log(name, eingabe, t, false);
    return { ok: false, text: t };
  }
}
