import http from 'node:http';
import type { AddressInfo } from 'node:net';
import zlib from 'node:zlib';

export const TOKEN = 'abcdef0123456789abcdef0123456789';

interface Datei {
  inhalt: Buffer;
  geaendert: number;
  groesse?: number; // abweichende gemeldete Größe (z. B. 200 MB, ohne sie zu liefern)
  kaputt?: boolean;
}

/** Nachgebauter Moodle-Server (REST + webservice/pluginfile.php), so wie die Moodle-App ihn sieht. */
export async function moodleAttrappe(port = 0) {
  const s = {
    funktionen: [
      'core_webservice_get_site_info',
      'core_course_get_enrolled_courses_by_timeline_classification',
      'core_course_get_contents',
      'mod_assign_get_assignments',
      'mod_assign_get_submission_status',
      'core_calendar_get_action_events_by_timesort',
    ],
    kurse: [
      { id: 11, fullname: 'Computational Data Analytics', shortname: 'CDA', semester: 'inprogress' },
      { id: 12, fullname: 'Statistik / UE', shortname: 'STAT', semester: 'inprogress' },
      { id: 9, fullname: 'Altes Fach', shortname: 'ALT', semester: 'past' },
    ],
    dateien: new Map<string, Datei>(),
    abschnitte: {} as Record<number, unknown[]>,
    aufgaben: {} as Record<number, unknown[]>,
    abgegeben: new Set<number>(),
    ereignisse: [] as unknown[],
    aufrufe: [] as { funktion: string; params: Record<string, string> }[],
    downloads: [] as string[],
    /** Kalender-Export (iCal), abrufbar mit authtoken=e2e */
    ics: 'BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n',
    /** Google-Kalender (geheime iCal-Adressen) */
    /** E280: kleine Lichess-Rätsel-CSV (unkomprimiert) für die Browser-Tests */
    raetsel: '',
    google: { fristen: 'BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n', pflicht: 'BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n' },
  };
  let basis = '';
  const datei = (pfad: string, d: Datei) => {
    s.dateien.set(pfad, d);
    return {
      type: 'file',
      filename: pfad.split('/').pop(),
      filepath: '/',
      filesize: d.groesse ?? d.inhalt.length,
      // So liefert Moodle die Adresse in Webservice-Antworten: ohne Token, mit forcedownload
      fileurl: `${basis}/webservice/pluginfile.php${encodeURI(pfad)}?forcedownload=1`,
      timemodified: d.geaendert,
    };
  };

  const server = http.createServer((req, res) => {
    const u = new URL(req.url!, basis);
    const g = /^\/calendar\/ical\/(fristen|pflicht)\/private-e2e\/basic\.ics$/.exec(u.pathname);
    if (g) return void res.writeHead(200, { 'content-type': 'text/calendar; charset=utf-8' }).end(s.google[g[1] as 'fristen' | 'pflicht']);
    if (u.pathname === '/lichess/raetsel.csv') return void res.writeHead(200, { 'content-type': 'text/csv' }).end(s.raetsel);
    if (u.pathname.startsWith('/_openverse/')) return void openverseAttrappe(u, res); // E292
    if (u.pathname === '/calendar/export_execute.php') {
      if (u.searchParams.get('authtoken') !== 'e2e') return void res.writeHead(403).end('Ungültig');
      return void res.writeHead(200, { 'content-type': 'text/calendar; charset=utf-8' }).end(s.ics);
    }
    if (u.pathname.startsWith('/webservice/pluginfile.php')) {
      if (u.searchParams.get('token') !== TOKEN) return void res.writeHead(403).end('{"error":"invalidtoken"}');
      const pfad = decodeURIComponent(u.pathname.slice('/webservice/pluginfile.php'.length));
      const d = s.dateien.get(pfad);
      s.downloads.push(pfad);
      if (!d) return void res.writeHead(404).end();
      if (d.kaputt) return void res.writeHead(500).end();
      return void res.writeHead(200, { 'content-type': 'application/pdf' }).end(d.inhalt);
    }
    if (u.pathname !== '/webservice/rest/server.php' || req.method !== 'POST') return void res.writeHead(404).end();
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      const p = Object.fromEntries(new URLSearchParams(body));
      const antwort = (j: unknown) => res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(j));
      if (p.wstoken !== TOKEN) return antwort({ exception: 'moodle_exception', errorcode: 'invalidtoken', message: 'Invalid token - token not found' });
      const f = p.wsfunction!;
      s.aufrufe.push({ funktion: f, params: p });
      if (!s.funktionen.includes(f)) return antwort({ exception: 'webservice_access_exception', errorcode: 'accessexception', message: 'Access control exception' });
      switch (f) {
        case 'core_webservice_get_site_info':
          return antwort({ sitename: 'JKU Moodle', userid: 7, fullname: 'Leif Test', functions: s.funktionen.map((name) => ({ name, version: '2024' })) });
        case 'core_course_get_enrolled_courses_by_timeline_classification':
          return antwort({ courses: s.kurse.filter((k) => k.semester === p.classification).map(({ semester: _s, ...k }) => k), nextoffset: 0 });
        case 'core_course_get_contents':
          return antwort(s.abschnitte[Number(p.courseid)] ?? []);
        case 'mod_assign_get_assignments': {
          const ids = Object.entries(p)
            .filter(([k]) => k.startsWith('courseids['))
            .map(([, v]) => Number(v));
          return antwort({ courses: ids.map((id) => ({ id, assignments: s.aufgaben[id] ?? [] })), warnings: [] });
        }
        case 'mod_assign_get_submission_status':
          return antwort({ lastattempt: { submission: { status: s.abgegeben.has(Number(p.assignid)) ? 'submitted' : 'new' } } });
        case 'core_calendar_get_action_events_by_timesort':
          return antwort({ events: s.ereignisse });
      }
      return antwort({ exception: 'x', errorcode: 'unbekannt', message: f });
    });
  });
  await new Promise<void>((r) => server.listen(port, '127.0.0.1', r));
  basis = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { s, basis, datei, schliessen: () => new Promise<void>((r) => server.close(() => r())) };
}

/** E292: Openverse nachgebaut (Browser-Tests) – zwei Treffer, das Bild ist ein rotes PNG 200 × 100 */
export const OPENVERSE_ID = '8a3c1e52-9f0d-4b7a-a1c2-3d4e5f607182';
function crc32(b: Buffer) {
  let c = ~0;
  for (const x of b) {
    c ^= x;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return ~c >>> 0;
}
export function pngFarbe(b: number, h: number, [r, g, bl, a]: [number, number, number, number]) {
  const teil = (typ: string, daten: Buffer) => {
    const l = Buffer.alloc(4);
    l.writeUInt32BE(daten.length);
    const td = Buffer.concat([Buffer.from(typ, 'ascii'), daten]);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc32(td));
    return Buffer.concat([l, td, c]);
  };
  const kopf = Buffer.alloc(13);
  kopf.writeUInt32BE(b, 0);
  kopf.writeUInt32BE(h, 4);
  kopf.set([8, 6, 0, 0, 0], 8);
  const zeile = Buffer.concat([Buffer.from([0]), Buffer.alloc(b * 4).map((_, i) => [r, g, bl, a][i % 4]!)]);
  const roh = Buffer.concat(Array.from({ length: h }, () => zeile));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), teil('IHDR', kopf), teil('IDAT', zlib.deflateSync(roh)), teil('IEND', Buffer.alloc(0))]);
}
const OPENVERSE_BILD = pngFarbe(200, 100, [220, 30, 30, 255]);
function openverseAttrappe(u: URL, res: http.ServerResponse) {
  const treffer = (id: string, titel: string) => ({
    id,
    title: titel,
    creator: 'Sk8 Fan',
    license: 'by',
    license_version: '2.0',
    license_url: 'https://creativecommons.org/licenses/by/2.0/',
    foreign_landing_url: 'https://example.org/skateboard',
    width: 200,
    height: 100,
    attribution: '"Skateboard" by Sk8 Fan is licensed under CC BY 2.0.',
  });
  const weg = u.pathname.slice('/_openverse'.length);
  const json = (o: unknown) => res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(o));
  if (weg === '/v1/images/') return json({ result_count: 2, page_count: 1, results: [treffer(OPENVERSE_ID, 'Skateboard'), treffer('11111111-2222-4333-8444-555555555555', 'Board')] });
  const m = /^\/v1\/images\/([0-9a-f-]{36})\/(thumb\/)?$/.exec(weg);
  if (m && m[2]) return void res.writeHead(200, { 'content-type': 'image/png' }).end(OPENVERSE_BILD);
  if (m) return json(treffer(m[1]!, m[1] === OPENVERSE_ID ? 'Skateboard' : 'Board'));
  res.writeHead(404).end('{}');
}
