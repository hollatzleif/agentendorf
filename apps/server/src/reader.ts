import type { FastifyInstance } from 'fastify';
import crypto from 'node:crypto';
import path from 'node:path';
import { z } from 'zod';
import type { ReaderInfo } from '@dorf/shared';
import type { VaultDienst } from './vault/dienst.js';
import { versionVon } from './vault/dienst.js';
import type { Uhr } from './uhr.js';
import type { Rueckgaengig } from './agenten/rueckgaengig.js';
import type { RechenraumKlient } from './agenten/rechenraum.js';
import { dateiStempel } from './agenten/hilfen.js';
import { DorfFehler } from './fehler.js';

/**
 * E259 – Reader: Dokumente wie in Acrobat ändern. PDF (Markieren, Unterstreichen, Notiz, Freihand, Seiten drehen/löschen/
 * umsortieren, Text ersetzen) und Word (Text ersetzen) gehen über den Rechenraum (dorfwerk.py, PyMuPDF/python-docx – ohne
 * Netz, ohne Vault); Markdown/Text ersetzt das Dorf selbst. Jede Änderung: alte Fassung ins Archiv, neue Fassung mit
 * basisVersion (Konfliktkopie statt Überschreiben), „Rückgängig“ (binärsicher: datei_ersetzt).
 * Dieselbe Funktion nutzt der Bibliothekar (E260, Werkzeug stelle_aendern) – nur für die Datei seines Popups.
 */
export const TEXT_AENDERBAR = new Set(['.md', '.txt', '.csv', '.json', '.html', '.tex']);
export const MAX_DOKUMENT = 50 * 1024 * 1024;

const Punkt = z.tuple([z.number().finite(), z.number().finite()]);
const Rechteck = z.tuple([z.number().finite(), z.number().finite(), z.number().finite(), z.number().finite()]);
const Farbe = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const Seite = z.number().int().min(1).max(5000);
/** E272: Kennung einer Anmerkung aus dem Reader (steht als NM im PDF – Rückgängig/Radierer finden sie darüber wieder) */
const Kennung = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
export const ReaderOperation = z.discriminatedUnion('art', [
  z.object({ art: z.literal('markieren'), seite: Seite, id: Kennung.optional(), rechtecke: z.array(Rechteck).min(1).max(200), farbe: Farbe.optional(), notiz: z.string().max(4000).optional() }),
  z.object({ art: z.literal('unterstreichen'), seite: Seite, id: Kennung.optional(), rechtecke: z.array(Rechteck).min(1).max(200), farbe: Farbe.optional() }),
  z.object({ art: z.literal('durchstreichen'), seite: Seite, id: Kennung.optional(), rechtecke: z.array(Rechteck).min(1).max(200), farbe: Farbe.optional() }),
  z.object({ art: z.literal('notiz'), seite: Seite, id: Kennung.optional(), punkt: Punkt, text: z.string().min(1).max(4000) }),
  z.object({ art: z.literal('freihand'), seite: Seite, id: Kennung.optional(), pfade: z.array(z.array(Punkt).min(2).max(5000)).min(1).max(100), farbe: Farbe.optional(), breite: z.number().min(0.3).max(20).optional() }),
  z.object({ art: z.literal('entfernen'), seite: Seite, id: Kennung }),
  z.object({ art: z.literal('drehen'), seite: Seite, grad: z.union([z.literal(90), z.literal(180), z.literal(270)]) }),
  z.object({ art: z.literal('loeschen'), seite: Seite }),
  z.object({ art: z.literal('reihenfolge'), seiten: z.array(Seite).min(1).max(5000) }),
  z.object({ art: z.literal('text_ersetzen'), seite: Seite.optional(), alt: z.string().min(1).max(20_000), neu: z.string().max(20_000), rechteck: Rechteck.optional() }),
]);
export type ReaderOp = z.infer<typeof ReaderOperation>;

export interface ReaderDienste {
  vault: VaultDienst;
  uhr: Uhr;
  rechenraum: () => RechenraumKlient | null | undefined;
  rueckgaengig: Rueckgaengig;
}

const endung = (p: string) => path.posix.extname(p).toLowerCase();

export async function readerInfo(d: ReaderDienste, pfad: string): Promise<ReaderInfo> {
  const st = d.vault.statJetzt(pfad);
  if (!st?.isFile()) throw new DorfFehler(404, `Gibt es nicht: ${pfad}`);
  const e = endung(pfad);
  const art: ReaderInfo['art'] = e === '.pdf' ? 'pdf' : e === '.docx' ? 'docx' : TEXT_AENDERBAR.has(e) ? 'text' : /\.(png|jpe?g|gif|webp|svg)$/.test(e) ? 'bild' : 'sonst';
  const p = st.size <= MAX_DOKUMENT ? await d.vault.puffer(pfad, { max: MAX_DOKUMENT }) : null;
  return {
    pfad,
    art,
    groesse: st.size,
    version: p ? versionVon(p.inhalt) : null,
    aenderbar: (art === 'pdf' || art === 'docx' ? !!d.rechenraum()?.werkzeug : art === 'text') && st.size <= MAX_DOKUMENT,
    rechenraum: !!d.rechenraum(),
  };
}

/** gemeinsame Änderung für Reader und Bibliothekar – gibt die neue Version und den Archivpfad zurück */
/** E272: Reader speichert automatisch – innerhalb von 15 Minuten gibt es je Datei EINE Archivkopie und EINEN Rückgängig-Eintrag */
export const BUENDEL_MS = 15 * 60_000;
export type Buendel = Map<string, { rueckId: string; archiv: string; version: string; bis: number; anzahl: number }>;

export async function dokumentAendern(
  d: ReaderDienste,
  o: { pfad: string; basisVersion?: string; operationen: ReaderOp[]; wer: string; chatId?: string; laufId?: string; buendel?: Buendel },
): Promise<{ pfad: string; version: string; archiv: string; hinweise: string[]; konflikt?: string }> {
  const pfad = o.pfad;
  const e = endung(pfad);
  const alt = await d.vault.puffer(pfad, { max: MAX_DOKUMENT });
  if (!alt) throw new DorfFehler(404, `Gibt es nicht: ${pfad}`);
  const altVersion = versionVon(alt.inhalt);
  if (o.basisVersion && o.basisVersion !== altVersion) throw new DorfFehler(409, `${path.posix.basename(pfad)} wurde inzwischen geändert – neu laden und noch einmal versuchen.`);
  let neu: Buffer;
  let hinweise: string[] = [];
  if (TEXT_AENDERBAR.has(e)) {
    let text = alt.inhalt.toString('utf8');
    for (const op of o.operationen) {
      if (op.art !== 'text_ersetzen') throw new DorfFehler(400, 'Bei Textdateien geht nur „Text ersetzen“.');
      const n = text.split(op.alt).length - 1;
      if (n !== 1) throw new DorfFehler(409, n ? `Die Stelle kommt ${n}× vor – markier etwas mehr, damit sie eindeutig ist.` : 'Die Stelle steht so nicht (mehr) in der Datei.');
      text = text.replace(op.alt, () => op.neu);
    }
    neu = Buffer.from(text, 'utf8');
  } else if (e === '.pdf' || e === '.docx') {
    const raum = d.rechenraum();
    if (!raum?.werkzeug) throw new DorfFehler(503, 'Der Rechenraum ist auf diesem Server nicht eingerichtet – PDF und Word lassen sich dann nur lesen.');
    if (e === '.docx' && o.operationen.some((x) => x.art !== 'text_ersetzen')) throw new DorfFehler(400, 'Bei Word-Dateien geht nur „Text ersetzen“.');
    const id = `reader-${crypto.randomUUID()}`;
    const ein = `.dorfwerk/ein/1_dokument${e}`;
    try {
      await raum.schreiben(id, ein, alt.inhalt);
      const erg = await raum.werkzeug(id, { art: e === '.pdf' ? 'pdf_aendern' : 'docx_aendern', eingaben: [ein], namen: [path.posix.basename(pfad)], operationen: o.operationen, name: `geaendert${e}` });
      if (!erg.ok || !erg.dateien[0]) throw new DorfFehler(400, erg.fehler ?? 'Der Rechenraum konnte das Dokument nicht ändern.');
      neu = await raum.lesen(id, erg.dateien[0]);
      hinweise = (erg.text ?? '').split('\n').filter((x) => x.startsWith('Hinweis:')).map((x) => x.slice(8).trim());
    } finally {
      await raum.aufraeumen(id).catch(() => undefined);
    }
  } else throw new DorfFehler(400, 'Dieses Format lässt sich im Reader nicht ändern (nur PDF, Word und Textdateien).');

  const gebaeude = pfad.includes('/') ? pfad.split('/')[0]! : 'Bibliothek';
  const titel = (n: number) => `${o.wer} hat ${path.posix.basename(pfad)} geändert (${n} ${n === 1 ? 'Änderung' : 'Änderungen'})`;
  const jetzt = d.uhr.jetzt();
  // gebündelt nur, wenn die Datei noch genau so ist, wie wir sie zuletzt hinterlassen haben, und der Eintrag noch offen ist
  const b = o.buendel?.get(pfad);
  if (b && b.bis > jetzt && b.version === altVersion && d.rueckgaengig.holen(b.rueckId).status === 'offen') {
    const r = await d.vault.schreiben(pfad, neu, { basisVersion: altVersion });
    if (r.konflikt) return { pfad, version: r.version, archiv: b.archiv, hinweise, konflikt: r.konfliktPfad };
    const anzahl = b.anzahl + o.operationen.length;
    if (d.rueckgaengig.nachziehen(b.rueckId, { titel: titel(anzahl), daten: { pfad, archiv: b.archiv, version: r.version } })) {
      o.buendel!.set(pfad, { ...b, version: r.version, bis: jetzt + BUENDEL_MS, anzahl });
      return { pfad, version: r.version, archiv: b.archiv, hinweise };
    }
    // Eintrag inzwischen zurückgenommen: dann ein neuer – mit dem Stand vor DIESER Änderung als Archiv
    const archiv = `${gebaeude}/archiv/aenderungen/${dateiStempel(jetzt)}_${crypto.randomUUID().slice(0, 6)}_${path.posix.basename(pfad)}`;
    await d.vault.schreiben(archiv, alt.inhalt, { nurNeu: true });
    const neuEintrag = await d.rueckgaengig.merken({ art: 'datei_ersetzt', titel: titel(o.operationen.length), daten: { pfad, archiv, version: r.version }, gebaeude, leise: true });
    o.buendel!.set(pfad, { rueckId: neuEintrag.id, archiv, version: r.version, bis: jetzt + BUENDEL_MS, anzahl: o.operationen.length });
    return { pfad, version: r.version, archiv, hinweise };
  }
  const archiv = `${gebaeude}/archiv/aenderungen/${dateiStempel(jetzt)}_${crypto.randomUUID().slice(0, 6)}_${path.posix.basename(pfad)}`;
  await d.vault.schreiben(archiv, alt.inhalt, { nurNeu: true });
  const r = await d.vault.schreiben(pfad, neu, { basisVersion: altVersion });
  if (r.konflikt) return { pfad, version: r.version, archiv, hinweise, konflikt: r.konfliktPfad };
  const eintrag = await d.rueckgaengig.merken({
    art: 'datei_ersetzt',
    titel: titel(o.operationen.length),
    daten: { pfad, archiv, version: r.version },
    gebaeude,
    ...(o.chatId ? { chatId: o.chatId } : {}),
    ...(o.laufId ? { laufId: o.laufId } : {}),
    leise: true,
  });
  o.buendel?.set(pfad, { rueckId: eintrag.id, archiv, version: r.version, bis: jetzt + BUENDEL_MS, anzahl: o.operationen.length });
  return { pfad, version: r.version, archiv, hinweise };
}

export function readerRouten(app: FastifyInstance, d: ReaderDienste) {
  const buendel: Buendel = new Map();
  app.get('/api/reader/info', async (req) => readerInfo(d, z.object({ pfad: z.string().min(1).max(1000) }).parse(req.query).pfad));
  app.post('/api/reader/aendern', { bodyLimit: 8 * 1024 * 1024 }, async (req) => {
    const b = z.object({ pfad: z.string().min(1).max(1000), basisVersion: z.string().max(100).optional(), operationen: z.array(ReaderOperation).min(1).max(500) }).parse(req.body);
    return dokumentAendern(d, { ...b, wer: 'Leif', buendel });
  });
}
