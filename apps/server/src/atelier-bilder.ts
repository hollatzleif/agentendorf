import path from 'node:path';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import type { AtelierFundstueck, AtelierGeholt, AtelierSuche } from '@dorf/shared';
import { DorfFehler } from './fehler.js';
import type { Konfig } from './konfig.js';
import type { VaultDienst } from './vault/dienst.js';
import { dateinameBereinigen } from './vault/pfade.js';
import { tagIn } from './zeit.js';
import { bildTyp } from './atelier.js';

/**
 * E292 – Bilder aus dem Internet für das Atelier (Openverse: freie Bilder unter Creative-Commons-Lizenzen, ohne Schlüssel).
 *
 * - Das Dorf spricht NUR mit einer festen Adresse (OPENVERSE_URL): Suche, Einzelheiten und Bilder. Auch die Bilder selbst
 *   kommen über Openverse (`/v1/images/<id>/thumb/`, mit `full_size=true` in voller Größe) – das Dorf ruft nie eine Adresse
 *   ab, die in einer Antwort steht. So kann kein Treffer das Dorf zu einer internen Adresse schicken.
 * - Kennungen sind UUIDs (strikt geprüft), Antworten haben Größen- und Zeitgrenzen, Bilder nur PNG/JPEG/WebP nach den
 *   Anfangsbytes (nie SVG/HTML) und werden mit `sandbox` ausgeliefert.
 * - „Holen“ legt das Bild im Vault ab (Atelier/bilder/internet/), daneben eine Notiz mit Titel, Urheber, Lizenz und
 *   Quelle – CC-Lizenzen verlangen die Nennung. Nur auf Leifs Klick; Agenten haben dafür kein Werkzeug.
 * - Ohne Schlüssel erlaubt Openverse 100 Abrufe je Minute und 1000 je Tag (Kopfzeilen x-ratelimit-*, Stand 09.12.2026).
 *   Vorschaubilder merkt sich das Dorf darum eine Weile im Speicher.
 */

export const ATELIER_INTERNET_ORDNER = 'Atelier/bilder/internet';
const SUCHE_MAX = 2 * 1024 * 1024;
const VORSCHAU_MAX = 3 * 1024 * 1024;
export const BILD_HOLEN_MAX = 20 * 1024 * 1024;
const ZEIT_MS = 15_000;
const BILD_ZEIT_MS = 45_000;
const SEITE_GROESSE = 20;
const VORSCHAU_SPEICHER_MAX = 40 * 1024 * 1024;
const BILD_ACCEPT = '*/*'; // E295, siehe bild()

const Uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
const text = (max: number) => z.string().nullish().transform((s) => (s ? s.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : null));
const adresse = z
  .string()
  .nullish()
  .transform((s) => {
    if (!s) return null;
    try {
      const u = new URL(s);
      return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString().slice(0, 500) : null;
    } catch {
      return null;
    }
  });
const Treffer = z.object({
  id: Uuid,
  title: text(200),
  creator: text(120),
  license: z.string().regex(/^[a-z0-9-]{1,20}$/i),
  license_version: text(10),
  license_url: adresse,
  foreign_landing_url: adresse,
  width: z.number().int().positive().nullish(),
  height: z.number().int().positive().nullish(),
  attribution: text(1000),
});
const Suche = z.object({ result_count: z.number().int().nonnegative(), page_count: z.number().int().nonnegative(), results: z.array(z.unknown()).max(100) });

const LIZENZ_NAMEN: Record<string, string> = { cc0: 'CC0', pdm: 'Public Domain', by: 'CC BY', 'by-sa': 'CC BY-SA', 'by-nd': 'CC BY-ND', 'by-nc': 'CC BY-NC', 'by-nc-sa': 'CC BY-NC-SA', 'by-nc-nd': 'CC BY-NC-ND' };
export function lizenzName(l: string, v: string | null) {
  const n = LIZENZ_NAMEN[l.toLowerCase()] ?? l.toUpperCase();
  return l.toLowerCase() === 'cc0' || l.toLowerCase() === 'pdm' || !v ? n : `${n} ${v}`;
}

function fundstueck(t: z.infer<typeof Treffer>): AtelierFundstueck {
  return {
    id: t.id,
    titel: t.title || 'Ohne Titel',
    urheber: t.creator,
    lizenz: lizenzName(t.license, t.license_version),
    lizenzUrl: t.license_url,
    quelleUrl: t.foreign_landing_url,
    breite: t.width ?? null,
    hoehe: t.height ?? null,
  };
}

async function begrenzt(r: Response, max: number): Promise<Buffer> {
  const teile: Buffer[] = [];
  let n = 0;
  for await (const t of (r.body ?? []) as AsyncIterable<Uint8Array>) {
    n += t.length;
    if (n > max) {
      await r.body?.cancel().catch(() => undefined);
      throw new DorfFehler(413, `Openverse: Antwort zu groß (über ${Math.round(max / 1024 / 1024)} MB).`);
    }
    teile.push(Buffer.from(t));
  }
  return Buffer.concat(teile);
}

/** „Expected available in 14647 seconds“ bzw. Retry-After → lesbare Wartezeit */
function warteText(r: Response, koerper: string) {
  const s = Number(r.headers.get('retry-after')) || Number(/available in (\d+) seconds/.exec(koerper)?.[1]) || 0;
  if (!s) return 'später';
  if (s < 90) return `in ${s} s`;
  if (s < 5400) return `in ${Math.round(s / 60)} min`;
  return `in etwa ${Math.round(s / 3600)} h`;
}

export function atelierBilderRouten(app: FastifyInstance, a: { konfig: Konfig; vault: VaultDienst; holen?: typeof fetch; jetzt?: () => number }) {
  const holen = a.holen ?? fetch;
  const jetzt = a.jetzt ?? Date.now;
  const basis = a.konfig.openverseUrl;
  /** Vorschaubilder (klein) – zuletzt benutzte zuerst behalten */
  const vorschauen = new Map<string, { inhalt: Buffer; mime: string }>();
  let vorschauBytes = 0;
  const merken = (id: string, w: { inhalt: Buffer; mime: string }) => {
    vorschauen.delete(id);
    vorschauen.set(id, w);
    vorschauBytes += w.inhalt.length;
    for (const [k, v] of vorschauen) {
      if (vorschauBytes <= VORSCHAU_SPEICHER_MAX) break;
      vorschauen.delete(k);
      vorschauBytes -= v.inhalt.length;
    }
  };

  async function abruf(weg: string, max: number, zeit: number, accept: string): Promise<{ r: Response; inhalt: Buffer }> {
    let r: Response;
    try {
      r = await holen(`${basis}${weg}`, { headers: { accept, 'user-agent': 'Agentendorf-Atelier/1.0' }, redirect: 'error', signal: AbortSignal.timeout(zeit) });
    } catch (e) {
      throw new DorfFehler(502, `Openverse ist nicht erreichbar (${(e as Error).name === 'TimeoutError' ? 'keine Antwort' : (e as Error).message}).`);
    }
    if (r.status === 429) {
      const k = (await begrenzt(r, 64 * 1024).catch(() => Buffer.alloc(0))).toString('utf8');
      throw new DorfFehler(429, `Openverse: zu viele Abrufe (ohne Schlüssel 100 je Minute, 1000 je Tag) – wieder möglich ${warteText(r, k)}.`);
    }
    if (!r.ok) {
      await r.body?.cancel().catch(() => undefined);
      if (r.status === 404) throw new DorfFehler(404, 'Openverse: Bild nicht (mehr) gefunden.');
      throw new DorfFehler(502, `Openverse antwortet mit HTTP ${r.status}.`);
    }
    return { r, inhalt: await begrenzt(r, max) };
  }
  const json = async (weg: string) => {
    const { inhalt } = await abruf(weg, SUCHE_MAX, ZEIT_MS, 'application/json');
    try {
      return JSON.parse(inhalt.toString('utf8')) as unknown;
    } catch {
      throw new DorfFehler(502, 'Openverse: Antwort nicht lesbar.');
    }
  };
  // E295: Openverse verhandelt das Format fehlerhaft – bei vielen Flickr-Bildern antwortet /thumb/ auf „Accept: image/…“
  // (auch image/jpeg, obwohl es JPEG liefert) mit 406 „Could not satisfy the request Accept header“; mit */* kommt das Bild.
  // Was ankommt, prüfen ohnehin die Anfangsbytes (bildTyp) – nur PNG/JPEG/WebP werden angenommen.
  const bild = async (id: string, voll: boolean) => {
    const { inhalt } = await abruf(`/v1/images/${id}/thumb/${voll ? '?full_size=true&compressed=false' : ''}`, voll ? BILD_HOLEN_MAX : VORSCHAU_MAX, voll ? BILD_ZEIT_MS : ZEIT_MS, BILD_ACCEPT);
    const mime = bildTyp(inhalt);
    if (!mime) throw new DorfFehler(502, 'Openverse hat kein Bild geliefert, das das Atelier annimmt (nur PNG, JPEG, WebP).');
    return { inhalt, mime };
  };
  const bildAntwort = (reply: FastifyReply, w: { inhalt: Buffer; mime: string }) =>
    reply
      .header('Content-Type', w.mime)
      .header('X-Content-Type-Options', 'nosniff')
      .header('Content-Security-Policy', 'sandbox')
      .header('Cache-Control', 'private, max-age=3600')
      .send(w.inhalt);

  app.get('/api/atelier/internet/suche', async (req): Promise<AtelierSuche> => {
    const q = z
      .object({ q: z.string().trim().min(1).max(200), seite: z.coerce.number().int().min(1).max(50).default(1), art: z.enum(['alle', 'foto', 'grafik']).default('alle') })
      .parse(req.query);
    const frage = new URLSearchParams({ q: q.q, page: String(q.seite), page_size: String(SEITE_GROESSE), mature: 'false' });
    if (q.art === 'foto') frage.set('category', 'photograph');
    if (q.art === 'grafik') frage.set('category', 'illustration,digitized_artwork');
    const roh = Suche.safeParse(await json(`/v1/images/?${frage.toString()}`));
    if (!roh.success) throw new DorfFehler(502, 'Openverse: unerwartete Antwort.');
    const treffer: AtelierFundstueck[] = [];
    for (const t of roh.data.results) {
      const p = Treffer.safeParse(t);
      if (p.success) treffer.push(fundstueck(p.data)); // Unlesbares fällt weg, statt die ganze Suche zu kippen
    }
    return { treffer, gesamt: roh.data.result_count, seiten: roh.data.page_count };
  });

  app.get('/api/atelier/internet/vorschau/:id', async (req, reply) => {
    const { id } = z.object({ id: Uuid }).parse(req.params);
    const gemerkt = vorschauen.get(id);
    if (gemerkt) {
      merken(id, gemerkt);
      return bildAntwort(reply, gemerkt);
    }
    const w = await bild(id, false);
    merken(id, w);
    return bildAntwort(reply, w);
  });

  /** Bild in voller Größe holen und im Vault ablegen (mit Lizenz-Notiz) – danach öffnet es die App wie jedes Vault-Bild */
  app.post('/api/atelier/internet/holen', async (req): Promise<AtelierGeholt> => {
    const { id } = z.object({ id: Uuid }).strict().parse(req.body);
    // Titel, Urheber und Lizenz kommen aus Openverse selbst, nicht aus der Anfrage
    const roh = Treffer.safeParse(await json(`/v1/images/${id}/`));
    if (!roh.success) throw new DorfFehler(502, 'Openverse: unerwartete Antwort zu diesem Bild.');
    const f = fundstueck(roh.data);
    const w = await bild(id, true);
    const endung = w.mime === 'image/png' ? '.png' : w.mime === 'image/webp' ? '.webp' : '.jpg';
    const stamm = dateinameBereinigen(`${tagIn(jetzt())}_${f.titel}`.slice(0, 70)).replace(/\.+$/, '') || 'bild';
    const name = `${stamm}_${id.slice(0, 8)}`;
    const pfad = path.posix.join(ATELIER_INTERNET_ORDNER, name + endung);
    const notiz = [
      '---',
      'quelle: openverse',
      `openverse_id: ${id}`,
      `lizenz: "${f.lizenz}"`,
      '---',
      '',
      `# ${f.titel.replace(/[\r\n#]/g, ' ')}`,
      '',
      `- Bild: [[${name}${endung}]]`,
      `- Urheber: ${f.urheber ?? 'unbekannt'}`,
      `- Lizenz: ${f.lizenz}${f.lizenzUrl ? ` (${f.lizenzUrl})` : ''}`,
      f.quelleUrl ? `- Quelle: ${f.quelleUrl}` : null,
      roh.data.attribution ? `- Nennung: ${roh.data.attribution}` : null,
      '',
      'Gefunden über Openverse. Bei Creative-Commons-Lizenzen (außer CC0/Public Domain) gehört die Nennung zum Bild, wenn du es weitergibst.',
      '',
    ]
      .filter((z) => z !== null)
      .join('\n');
    // Dasselbe Bild schon geholt → das vorhandene nehmen (gleiche Kennung im Namen)
    if (!(await a.vault.stat(pfad))?.isFile()) await a.vault.schreiben(pfad, w.inhalt, { nurNeu: true });
    if (!(await a.vault.stat(path.posix.join(ATELIER_INTERNET_ORDNER, `${name}.md`)))?.isFile())
      await a.vault.schreiben(path.posix.join(ATELIER_INTERNET_ORDNER, `${name}.md`), notiz, { nurNeu: true }).catch(() => undefined);
    const urheber = f.urheber ? ` von ${f.urheber}` : '';
    return { pfad, titel: f.titel, hinweis: `„${f.titel}“${urheber} · ${f.lizenz}` };
  });
}
