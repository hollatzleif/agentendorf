import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import type { SchachGespeicherterZug, SchachPartieSpeichern } from '@dorf/shared/schach';
import { cookieAus, ORIGIN, testDorf } from './hilfen.js';
import { passwortSetzen } from '../src/auth/passwort.js';
import { werkzeugprofil, BUERGERMEISTER_WERKZEUGE } from '../src/agenten/leine.js';
import { SCHACH_WERKZEUGE } from '../src/agenten/leine-schach.js';
import { aktionenListe } from '../src/agenten/aktionen.js';

/** E279–E281: Schachhaus über die HTTP-Schnittstelle – Partien als PGN, Fehlerkatalog, Rätsel (eigene + Lichess-Import), Eröffnung, Endspiel, Maia, Repertoire, Werkzeuge. */

const STUNDE = 3_600_000;
const w = (n: string, e: unknown) => `<<werkzeug ${n} ${JSON.stringify(e)}>>`;

async function aufbau(opt: Parameters<typeof testDorf>[0] = {}) {
  const d = await testDorf(opt);
  await passwortSetzen(d.db, d.uhr, 'e280-Passwort-sehr-lang');
  const r = await d.app.inject({ method: 'POST', url: '/api/anmeldung', headers: { origin: ORIGIN }, payload: { passwort: 'e280-Passwort-sehr-lang' } });
  const h = { origin: ORIGIN, cookie: cookieAus(r.headers['set-cookie']) };
  const get = (url: string) => d.app.inject({ url, headers: h });
  const send = (method: 'POST' | 'PUT' | 'DELETE', url: string, payload?: unknown) => d.app.inject({ method, url, headers: h, ...(payload !== undefined ? { payload: payload as object } : {}) });
  return { d, get, send };
}

/** Leif mit Schwarz: 1. e4 e5 2. Lc4 Sc6 3. Dh5 Sf6?? 4. Dxf7# */
function schaefermatt(id = 'partie-01'): SchachPartieSpeichern {
  const c = new Chess();
  const zuege: SchachGespeicherterZug[] = [];
  for (const san of ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#']) {
    const fenVorher = c.fen();
    const m = c.move(san);
    const z: SchachGespeicherterZug = { san: m.san, uci: m.from + m.to, fenVorher, weissProzent: 50 };
    if (m.color === 'b')
      z.urteil =
        san === 'Nf6'
          ? { einstufung: 'patzer', verlust: 50, motiv: 'matt_zugelassen', besterSan: 'g6', besterUci: 'g7g6', text: 'Sf6?? lässt Dxf7# zu.' }
          : { einstufung: 'bester', verlust: 0, motiv: null, besterSan: null, besterUci: null, text: 'Bester Zug.' };
    zuege.push(z);
  }
  return { id, farbe: 'b', gegner: 'Stockfish 1000', ergebnis: '1-0', grund: 'Matt', modus: 'spiel', zuege };
}

describe('Schachhaus (E279–E281)', () => {
  it('Einstellungen: Standard 1000 Elo, prüfen, Fähigkeiten', async () => {
    const { get, send } = await aufbau();
    expect((await get('/api/schach/einstellungen')).json()).toMatchObject({ elo: 1000, gegner: 'stockfish', lernmodus: true });
    expect((await send('PUT', '/api/schach/einstellungen', { elo: 1200, gegner: 'maia', maiaElo: 1100 })).json()).toMatchObject({ elo: 1200, gegner: 'maia' });
    expect((await send('PUT', '/api/schach/einstellungen', { maiaElo: 1150 })).statusCode).toBe(400);
    expect((await send('PUT', '/api/schach/einstellungen', { unbekannt: 1 })).statusCode).toBe(400);
    expect((await get('/api/schach/faehigkeiten')).json()).toEqual({ engine: true, maia: false });
  });

  it('Partie speichern: PGN im Vault, Fehler im Katalog, eigenes Rätsel nach 12 h fällig, ersetzen/löschen', async () => {
    const { d, get, send } = await aufbau();
    const r = await send('PUT', '/api/schach/partien/partie-01', schaefermatt());
    expect(r.statusCode, r.body).toBe(200);
    const info = r.json();
    expect(info).toMatchObject({ zuege: 7, patzer: 1, fehler: 0, ergebnis: '1-0' });
    expect(info.pfad).toMatch(/^Schachhaus\/partien\/\d{4}-\d\d-\d\d_\d{4}_stockfish-1000\.pgn$/);
    const pgn = fs.readFileSync(path.join(d.vault.wurzel, info.pfad), 'utf8');
    expect(pgn).toContain('[Black "Leif"]');
    expect(pgn).toContain('Nf6 $4 {Sf6?? lässt Dxf7# zu.}');
    expect(pgn).toContain('Qxf7# 1-0');

    const f = (await get('/api/schach/fehler')).json();
    expect(f).toMatchObject({ partien: 1, gesamt: 1, schwaechen: ['matt_zugelassen'] });
    expect(f.letzte[0]).toMatchObject({ gespielt: 'Nf6', bester: 'g6', motiv: 'matt_zugelassen', phase: 'eroeffnung' });

    // eigenes Rätsel: noch nicht fällig, nach 12 h schon
    expect((await get('/api/schach/raetsel/naechstes?quelle=auto')).json().raetsel).toBeNull();
    expect((await get('/api/schach/raetsel/naechstes?quelle=eigen')).json().raetsel).toMatchObject({ quelle: 'eigen', zuege: ['g7g6'] });
    d.uhr.vor(13 * STUNDE);
    const raetsel = (await get('/api/schach/raetsel/naechstes')).json().raetsel;
    expect(raetsel).toMatchObject({ id: expect.stringMatching(/^eigen_\d+$/), motiv: 'matt_zugelassen' });
    expect(raetsel.hinweis).toContain('Nf6');
    const e = (await send('POST', `/api/schach/raetsel/${raetsel.id}`, { geloest: true })).json();
    expect(e.naechsteInTagen).toBeGreaterThanOrEqual(1);
    expect((await get('/api/schach/raetsel/stand')).json()).toMatchObject({ versuche: 1, geloest: 1, eigene: 1, faelligEigene: 0 });

    // dieselbe Partie nochmal speichern ersetzt (gleiche Datei, kein doppelter Fehler)
    const r2 = await send('PUT', '/api/schach/partien/partie-01', schaefermatt());
    expect(r2.json().pfad).toBe(info.pfad);
    expect((await get('/api/schach/fehler')).json().gesamt).toBe(1);
    expect((await get('/api/schach/partien')).json()).toHaveLength(1);
    expect((await get('/api/schach/partien/partie-01')).json().zuege).toHaveLength(7);

    expect((await send('DELETE', '/api/schach/partien/partie-01')).statusCode).toBe(200);
    expect((await get('/api/schach/fehler')).json().gesamt).toBe(0);
    expect((await get('/api/schach/raetsel/stand')).json().eigene).toBe(0);
  });

  it('Partie mit unmöglichem Zug oder falscher Stellung wird abgelehnt', async () => {
    const { send } = await aufbau();
    const p = schaefermatt('partie-02');
    p.zuege[2] = { ...p.zuege[2]!, uci: 'f1a6', san: 'Ba6' };
    expect((await send('PUT', '/api/schach/partien/partie-02', p)).statusCode).toBe(400);
    const q = schaefermatt('partie-03');
    q.zuege[3] = { ...q.zuege[3]!, fenVorher: new Chess().fen() };
    expect((await send('PUT', '/api/schach/partien/partie-03', q)).statusCode).toBe(400);
    expect((await send('PUT', '/api/schach/partien/anders', schaefermatt('partie-04'))).statusCode).toBe(400);
  });

  it('Lichess-Rätsel: Import (zstd) mit Filter, Auswahl nach Schwäche und Stärke, Rätsel-Elo', async () => {
    const zeilen = [
      'PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags',
      'e1x,r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR b KQkq - 3 3,a7a6 f3f7,1050,75,95,5000,mateIn1 short,https://lichess.org/x,',
      'a2,r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR b KQkq - 3 3,a7a6 f3f7,1000,75,40,5000,fork short,https://lichess.org/x,', // unbeliebt
      'a3,r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR b KQkq - 3 3,a7a6 f3f7,2400,75,95,5000,fork long,https://lichess.org/x,',
      'a4,r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR b KQkq - 3 3,a7a6 f3f7,980,75,95,9000,fork short,https://lichess.org/x,',
    ];
    const zst = zlib.zstdCompressSync(Buffer.from(zeilen.join('\n') + '\n'));
    const urls: string[] = [];
    const holen = (async (url: string) => {
      urls.push(url);
      return new Response(new Blob([zst]).stream(), { status: 200 });
    }) as unknown as typeof fetch;
    const { d, get, send } = await aufbau({ schachHolen: holen });
    expect((await send('POST', '/api/schach/raetsel/import')).json().status).toBe('laeuft');
    expect((await send('POST', '/api/schach/raetsel/import')).statusCode).toBe(409);
    await expect.poll(async () => (await get('/api/schach/raetsel/stand')).json().import.status, { timeout: 15_000 }).not.toBe('laeuft');
    const st = (await get('/api/schach/raetsel/stand')).json();
    expect(st.import).toMatchObject({ status: 'fertig', gelesen: 4, uebernommen: 3 });
    expect(st.lichess).toBe(3);
    expect(urls[0]).toBe('https://database.lichess.org/lichess_db_puzzle.csv.zst');

    // nach Thema (Gabel) in Leifs Stärke: nur a4 (a3 ist zu schwer, a2 nicht übernommen)
    const r = (await get('/api/schach/raetsel/naechstes?quelle=lichess&thema=fork')).json().raetsel;
    expect(r).toMatchObject({ id: 'a4', zuege: ['a7a6', 'f3f7'], themen: ['fork', 'short'] });
    const e1 = (await send('POST', '/api/schach/raetsel/a4', { geloest: true })).json().elo;
    expect(e1).toBeGreaterThan(1000);
    // Lichess-Kennung mit „e“ am Anfang ist KEIN eigenes Rätsel (eigene heißen eigen_<n>)
    const e2 = (await send('POST', '/api/schach/raetsel/e1x', { geloest: false })).json().elo;
    expect(e2).toBeLessThan(e1);
    // kürzlich gespielte kommen nicht wieder
    expect((await get('/api/schach/raetsel/naechstes?quelle=lichess&thema=fork')).json().raetsel?.id).not.toBe('a4');
    expect((await get('/api/schach/raetsel/stand')).json().heute).toEqual({ versuche: 2, geloest: 1 });
    expect((await send('POST', '/api/schach/raetsel/unbekannt', { geloest: true })).statusCode).toBe(404);
    expect(d.db.prepare('SELECT themen FROM schach_raetsel WHERE id = ?').get('a4')).toEqual({ themen: ' fork short ' });
  });

  it('E282: Import überspringt das zstd-Skippable-Frame vor der Lichess-Datei (auch über Stück-Grenzen)', async () => {
    const csv = [
      'PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags',
      'b1,r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR b KQkq - 3 3,a7a6 f3f7,1050,75,95,5000,mateIn1 short,https://lichess.org/x,',
    ];
    const zst = zlib.zstdCompressSync(Buffer.from(csv.join('\n') + '\n'));
    // wie die echte Datei: 50 2A 4D 18, Länge 4, 4 Byte Inhalt – dazu ein zweites, längeres Skippable-Frame (Magie …5F)
    const skip1 = Buffer.from([0x50, 0x2a, 0x4d, 0x18, 4, 0, 0, 0, 1, 2, 3, 4]);
    const skip2 = Buffer.concat([Buffer.from([0x5f, 0x2a, 0x4d, 0x18, 20, 0, 0, 0]), Buffer.alloc(20, 7)]);
    const alles = Buffer.concat([skip1, skip2, zst]);
    for (const schnitte of [[alles.length], [3, 10, 25, alles.length]]) {
      const holen = (async () => {
        let ab = 0;
        const teile = schnitte.map((bis) => {
          const t = alles.subarray(ab, bis);
          ab = bis;
          return t;
        });
        return new Response(
          new ReadableStream({
            start(c) {
              for (const t of teile) c.enqueue(new Uint8Array(t));
              c.close();
            },
          }),
          { status: 200 },
        );
      }) as unknown as typeof fetch;
      const { get, send } = await aufbau({ schachHolen: holen });
      await send('POST', '/api/schach/raetsel/import');
      await expect.poll(async () => (await get('/api/schach/raetsel/stand')).json().import.status, { timeout: 15_000 }).not.toBe('laeuft');
      expect((await get('/api/schach/raetsel/stand')).json().import).toMatchObject({ status: 'fertig', gelesen: 1, uebernommen: 1 });
    }
  });

  it('Import bricht bei fremdem Format sauber ab', async () => {
    const holen = (async () => new Response('a,b,c\n1,2,3\n', { status: 200 })) as unknown as typeof fetch;
    const { get, send } = await aufbau({ schachHolen: holen });
    await send('POST', '/api/schach/raetsel/import');
    await expect.poll(async () => (await get('/api/schach/raetsel/stand')).json().import.status, { timeout: 15_000 }).not.toBe('laeuft');
    expect((await get('/api/schach/raetsel/stand')).json().import).toMatchObject({ status: 'fehler', fehler: expect.stringContaining('Format') });
  });

  it('Eröffnung und Endspiel über Lichess (mit Zwischenspeicher), Maia geprüft', async () => {
    const urls: string[] = [];
    const holen = (async (url: string) => {
      urls.push(url);
      if (url.startsWith('https://explorer.lichess.ovh/masters'))
        return Response.json({ opening: { eco: 'C50', name: 'Italian Game' }, moves: [{ uci: 'f8c5', san: 'Bc5', white: 10, draws: 5, black: 3 }] });
      if (url.startsWith('https://tablebase.lichess.ovh/standard'))
        return Response.json({ category: 'win', dtz: 1, dtm: 17, moves: [{ uci: 'a1a8', san: 'Ra8#', category: 'loss', dtz: 0, dtm: 0 }] });
      return new Response('nein', { status: 404 });
    }) as unknown as typeof fetch;
    const maiaFens: string[] = [];
    const { get, send } = await aufbau({
      schachHolen: holen,
      schachMaia: async (fen) => {
        maiaFens.push(fen);
        return fen.includes(' w ') ? 'e2e4\n' : 'h7h1';
      },
    });
    const ital = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3';
    const e = (await get(`/api/schach/eroeffnung?fen=${encodeURIComponent(ital)}`)).json();
    expect(e).toMatchObject({ eco: 'C50', name: 'Italian Game', zuege: [{ san: 'Bc5', partien: 18 }] });
    await get(`/api/schach/eroeffnung?fen=${encodeURIComponent(ital)}`);
    expect(urls.filter((u) => u.includes('explorer'))).toHaveLength(1);

    const end = '6k1/8/8/8/8/8/6PP/R5K1 w - - 0 1';
    expect((await get(`/api/schach/endspiel?fen=${encodeURIComponent(end)}`)).json()).toMatchObject({ kategorie: 'win', zuege: [{ san: 'Ra8#', kategorie: 'loss' }] });
    expect((await get(`/api/schach/endspiel?fen=${encodeURIComponent(new Chess().fen())}`)).statusCode).toBe(400);
    expect((await get('/api/schach/eroeffnung?fen=kaputt')).statusCode).toBe(400);

    expect((await get('/api/schach/faehigkeiten')).json().maia).toBe(true);
    expect((await send('POST', '/api/schach/maia', { fen: new Chess().fen(), elo: 1100 })).json()).toEqual({ zug: 'e2e4' });
    expect((await send('POST', '/api/schach/maia', { fen: new Chess().fen(), elo: 1050 })).statusCode).toBe(400);
    const c = new Chess();
    c.move('e4');
    expect((await send('POST', '/api/schach/maia', { fen: c.fen(), elo: 1500 })).statusCode).toBe(502); // ungültiger Vorschlag
  });

  it('Repertoire aus dem Vault mit Wiederholung', async () => {
    const { d, get, send } = await aufbau();
    fs.mkdirSync(path.join(d.vault.wurzel, 'Schachhaus/repertoire'), { recursive: true });
    fs.writeFileSync(path.join(d.vault.wurzel, 'Schachhaus/repertoire/schwarz.pgn'), '[Event "Gegen e4"]\n\n1. e4 e5 2. Nf3 Nc6 (2... d6) 3. Bc4 Bc5 *\n');
    const r = (await get('/api/schach/repertoire')).json();
    expect(r.stellungen.map((s: { san: string }) => s.san)).toEqual(['e5', 'Nc6', 'Bc5']);
    expect(r.fehler).toEqual(['Schachhaus/repertoire/schwarz.pgn: In derselben Stellung stehen zwei Züge (Nc6 und d6) – es gilt Nc6.']);
    expect(r.faellig).toBe(3);
    await send('POST', `/api/schach/repertoire/${r.stellungen[0].id}`, { richtig: true });
    expect((await get('/api/schach/repertoire')).json().faellig).toBe(2);
    expect((await send('POST', '/api/schach/repertoire/xyz', { richtig: true })).statusCode).toBe(400);
  });

  it('Werkzeuge: nur mit werkzeuge: [schach] bzw. für den Bürgermeister; rechnen mit der echten Engine', async () => {
    expect(werkzeugprofil({ werkzeuge: [], fremdinhalte: false }).dorf.some((n) => n.startsWith('schach_'))).toBe(false);
    expect(werkzeugprofil({ werkzeuge: ['schach'], fremdinhalte: false }).dorf).toEqual(expect.arrayContaining([...SCHACH_WERKZEUGE]));
    expect(BUERGERMEISTER_WERKZEUGE).toEqual(expect.arrayContaining([...SCHACH_WERKZEUGE]));

    const { d, send } = await aufbau();
    await send('PUT', '/api/schach/partien/partie-01', schaefermatt());
    fs.writeFileSync(
      path.join(d.vault.wurzel, 'Schachhaus/aktionen/test.md'),
      `---\nname: test\nwerkzeuge: [schach]\n---\n${[
        w('schach_stellung', { fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR b KQkq - 3 3', varianten: 2 }),
        w('schach_zug_pruefen', { fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR b KQkq - 3 3', zug: 'a6' }),
        w('schach_zug_pruefen', { fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR b KQkq - 3 3', zug: 'Ke6' }),
        w('schach_partien', {}),
        w('schach_partien', { id: 'partie-01' }),
        w('schach_fehler', {}),
      ].join('\n')}\n`,
    );
    const r = await d.agenten.aktionStarten('Schachhaus/test', {});
    await d.agenten.leerlauf();
    const t = d.agenten.chatDetail(r.chatId).nachrichten.filter((n) => n.rolle === 'werkzeug').map((n) => n.text);
    expect(t).toHaveLength(6);
    expect(t[0]).toContain('Dxf7# wäre Matt');
    expect(t[1]).toMatch(/Patzer/);
    expect(t[1]).toContain('Dxf7#');
    expect(t[2]).toMatch(/nicht (möglich|legal)/);
    expect(t[3]).toContain('Stockfish 1000');
    expect(t[4]).toContain('Sf6');
    expect(t[5]).toMatch(/Matt zugelassen|matt/i);
  }, 60_000);

  it('Vorlagen-Aktionen des Schachhauses (Trainer, Trainingsplan) sind gültig', async () => {
    const { d } = await aufbau();
    const a = await aktionenListe(d.vault, 'Schachhaus');
    const namen = a.map((x) => [x.id, x.fehler ?? null]);
    expect(namen).toEqual(expect.arrayContaining([['Schachhaus/trainer', null], ['Schachhaus/trainingsplan', null]]));
    const plan = a.find((x) => x.id === 'Schachhaus/trainingsplan')!;
    expect(plan.zeitplan).toBeTruthy();
    expect(plan.ablage).toBe('Schachhaus/00_Trainingsplan.md');
  });
});
