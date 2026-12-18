import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { TelegramSchnittstelle } from '../src/telegram/api.js';
import { dorfStarten } from '../src/dorf.js';
import { ANTRAG_GILT_MS, EDGAR_GEDAECHTNIS, EDGAR_PERSOENLICHKEIT, MELDUNGEN_JE_STUNDE } from '../src/edgar.js';
import { einstellungenLaden, einstellungenSetzen } from '../src/telegram/einstellungen.js';
import { TestUhr } from '../src/uhr.js';
import { attrappe } from '../src/agenten/motor-attrappe.js';
import { testDorf } from './hilfen.js';
import { kopf } from './etappe7.test.js';

/**
 * E309: Edgar ist ein eigenes Programm – der Browser-Edgar (Aktion, /api/edge, Werkzeuge zeigen/rathaus_auftrag/edgar_merken)
 * ist weg; Gedächtnis und Persönlichkeit kommen über die Geräte-API aus dem Vault.
 * E310: Weg-Modus – Edgar meldet „Leif ist weg“, Leif schreibt ihm per Telegram, Anträge für den PC mit signierten Knöpfen.
 */
const LEIF = '4242';
const MEMO = '# Gedächtnis\n\n- Leif trinkt morgens Tee und mag kurze Antworten ohne Umschweife.\n- Spiele startet er abends über Steam, nie über Epic.';
const offen: { app: { close(): Promise<unknown> } }[] = [];
afterEach(async () => {
  for (const d of offen.splice(0)) await d.app.close();
});

/** dasselbe Dorf noch einmal starten (Aufräumen beim Start) */
async function neuStarten(konfig: Parameters<typeof dorfStarten>[0]) {
  const uhr = new TestUhr();
  const d = await dorfStarten(konfig, { uhr, beobachten: false, motoren: { api: attrappe('api'), 'claude-code': attrappe('claude-code'), coding: attrappe('coding') } });
  return { ...d, uhr, konfig, daten: '' };
}

function nachbau() {
  const aufrufe: { m: string; p: Record<string, unknown> }[] = [];
  let id = 100;
  const api: TelegramSchnittstelle = {
    async aufruf<T>(m: string, p: Record<string, unknown> = {}) {
      aufrufe.push({ m, p });
      if (m === 'sendMessage') return { message_id: ++id } as T;
      return true as T;
    },
    async dateiLaden() {
      return { name: 'x.txt', inhalt: Buffer.from('x') };
    },
  };
  return { api, aufrufe, gesendet: () => aufrufe.filter((a) => a.m === 'sendMessage') };
}

async function aufbau() {
  const n = nachbau();
  const d = await testDorf({ env: { TELEGRAM_CHAT_ID: LEIF, ORIGIN: 'https://dorf.test' }, telegram: n.api });
  offen.push(d);
  const uhr = d.uhr;
  const h = await kopf(d);
  const code = (await d.app.inject({ method: 'POST', url: '/api/geraete/kopplung', headers: h })).json().code as string;
  const token = (await d.app.inject({ method: 'POST', url: '/api/geraet/koppeln', payload: { code, name: 'Edgar' } })).json().token as string;
  const g = { authorization: `Bearer ${token}` };
  const geraet = async (methode: 'GET' | 'POST', url: string, payload?: unknown) => {
    const r = await d.app.inject({ method: methode, url, headers: g, ...(payload !== undefined ? { payload: payload as object } : {}) });
    return { status: r.statusCode, json: r.body ? r.json() : null };
  };
  const bot = d.telegram!;
  let u = 1;
  const nachricht = (m: Record<string, unknown>) => bot.verarbeiten({ update_id: u++, message: { message_id: 1000 + u, chat: { id: Number(LEIF) }, ...m } });
  const knopf = (data: string) => bot.verarbeiten({ update_id: u++, callback_query: { id: `cb${u}`, data, from: { id: Number(LEIF) }, message: { message_id: 1, chat: { id: Number(LEIF) }, text: 'Antrag' } } });
  return { d, n, h, g, geraet, nachricht, knopf, uhr };
}

describe('E309: Browser-Edgar ist weg', () => {
  it('keine /api/edge mehr, keine Edgar-Werkzeuge, die unveränderte alte Aktion wandert in den Papierkorb', async () => {
    const d = await testDorf();
    expect(await d.vault.existiert('Rathaus/aktionen/edgar.md')).toBe(false); // nicht mehr in der Vorlage
    // alte Aktion so, wie E296 sie ausgeliefert hat (test/vorlagen-alt/edgar-e296.md)
    const altInhalt = fs.readFileSync(path.join(__dirname, 'vorlagen-alt', 'edgar-e296.md'), 'utf8');
    fs.mkdirSync(path.join(d.vault.wurzel, 'Rathaus/aktionen'), { recursive: true });
    fs.writeFileSync(path.join(d.vault.wurzel, 'Rathaus/aktionen/edgar.md'), altInhalt);
    await d.app.close();
    const d2 = await neuStarten(d.konfig);
    offen.push(d2);
    expect(await d2.vault.existiert('Rathaus/aktionen/edgar.md')).toBe(false);
    const h = await kopf(d2);
    expect((await d2.app.inject({ url: '/api/edge', headers: h })).statusCode).toBe(404);
    const { WERKZEUG_DEFINITIONEN } = await import('../src/agenten/werkzeuge.js');
    for (const n of ['zeigen', 'rathaus_auftrag', 'edgar_merken']) expect(n in WERKZEUG_DEFINITIONEN).toBe(false);
  });

  it('eine von Leif geänderte alte Aktion bleibt liegen – startet aber nicht', async () => {
    const d = await testDorf();
    const altInhalt = fs.readFileSync(path.join(__dirname, 'vorlagen-alt', 'edgar-e296.md'), 'utf8');
    fs.mkdirSync(path.join(d.vault.wurzel, 'Rathaus/aktionen'), { recursive: true });
    fs.writeFileSync(path.join(d.vault.wurzel, 'Rathaus/aktionen/edgar.md'), `${altInhalt}\nMeine Ergänzung.\n`);
    await d.app.close();
    const d2 = await neuStarten(d.konfig);
    offen.push(d2);
    expect(await d2.vault.existiert('Rathaus/aktionen/edgar.md')).toBe(true);
    await expect(d2.agenten.aktionStarten('Rathaus/edgar', {})).rejects.toThrow(/eigenes Programm/);
  });
});

describe('E309: Gedächtnis und Persönlichkeit über die Geräte-API', () => {
  it('liest beide, schreibt das Gedächtnis mit Version und Archiv, 409 bei Leifs gleichzeitiger Änderung', async () => {
    const x = await aufbau();
    expect((await x.d.app.inject({ url: '/api/geraet/edgar/dateien' })).statusCode).toBe(401);
    const a = await x.geraet('GET', '/api/geraet/edgar/dateien');
    expect(a.status).toBe(200);
    expect(a.json.memory.pfad).toBe(EDGAR_GEDAECHTNIS);
    expect(a.json.personality.text).toContain('# Wer Edgar ist');
    const w = await x.geraet('POST', '/api/geraet/edgar/memory', { text: MEMO, basisVersion: a.json.memory.version });
    expect(w.status, JSON.stringify(w.json)).toBe(200);
    expect((await x.d.vault.lesen(EDGAR_GEDAECHTNIS)).inhalt).toBe(`${MEMO}\n`);
    // mit alter Version → 409 (Leif hat dazwischen geschrieben)
    const k = await x.geraet('POST', '/api/geraet/edgar/memory', { text: `${MEMO}\n- Überschrieben.`, basisVersion: a.json.memory.version });
    expect(k.status).toBe(409);
    // die Persönlichkeit schreibt nie Edgar
    expect((await x.geraet('POST', '/api/geraet/edgar/personality', { text: 'x' })).status).toBe(404);
    expect((await x.d.vault.lesen(EDGAR_PERSOENLICHKEIT)).inhalt).toContain('# Wer Edgar ist');
    // zu lang
    expect((await x.geraet('POST', '/api/geraet/edgar/memory', { text: 'x'.repeat(12_500), basisVersion: w.json.version })).status).toBe(400);
  });
});

describe('E310: Weg-Modus über Telegram', () => {
  it('weg → Meldung; Leif schreibt per /edgar und per Antwort; Post mit Quittung; Edgar antwortet', async () => {
    const x = await aufbau();
    expect((await x.geraet('POST', '/api/geraet/edgar/weg', { weg: true, grund: 'PC gesperrt' })).status).toBe(200);
    const weg = x.n.gesendet().at(-1)!.p;
    expect(String(weg.text)).toContain('Du bist weg');
    expect(String(weg.text)).toContain('PC gesperrt');
    // zweimal weg = nur eine Meldung
    await x.geraet('POST', '/api/geraet/edgar/weg', { weg: true, grund: 'PC gesperrt' });
    expect(x.n.gesendet().filter((m) => String(m.p.text).includes('Du bist weg'))).toHaveLength(1);

    await x.nachricht({ text: '/edgar Starte bitte Steam' });
    expect(String(x.n.gesendet().at(-1)!.p.text)).toContain('An Edgar weitergegeben');
    // einfach weiterschreiben, solange Leif weg ist → auch an Edgar (nicht an den Bürgermeister)
    await x.nachricht({ text: 'Und dann Musik an' });
    expect(x.d.schreibtisch.liste()).toHaveLength(0);
    // Antwort auf seine Nachricht → an Edgar
    await x.nachricht({ text: 'Danke', reply_to_message: { message_id: Number(weg.message_id ?? 101) } });

    const p1 = await x.geraet('POST', '/api/geraet/edgar/post', { quittung: [] });
    expect(p1.json.weg).toBe(true);
    expect(p1.json.nachrichten.map((m: { text: string }) => m.text)).toEqual(['Starte bitte Steam', 'Und dann Musik an', 'Danke']);
    // ohne Quittung kommen sie noch einmal (Antwort verloren) – mit Quittung nicht mehr
    expect((await x.geraet('POST', '/api/geraet/edgar/post', {})).json.nachrichten).toHaveLength(3);
    expect((await x.geraet('POST', '/api/geraet/edgar/post', { quittung: p1.json.nachrichten.map((m: { id: string }) => m.id) })).json.nachrichten).toHaveLength(0);

    // E314: Weitergeleitetes ist nicht von Leif – auch mit „/edgar“ davor kommt es nicht bei Edgar an (er führt Kurzbefehle sofort aus)
    await x.nachricht({ text: '/edgar start steam', forward_date: 1 });
    expect(String(x.n.gesendet().at(-1)!.p.text)).toContain('Weitergeleitetes gebe ich nicht an Edgar');
    await x.nachricht({ text: '/edgar pause', forward_origin: { type: 'user' } });
    expect((await x.geraet('POST', '/api/geraet/edgar/post', {})).json.nachrichten).toHaveLength(0);

    // Edgar antwortet – als Klartext (kein HTML aus seinem Text)
    expect((await x.geraet('POST', '/api/geraet/edgar/nachricht', { text: 'Steam läuft <b>jetzt</b>.' })).status).toBe(200);
    expect(String(x.n.gesendet().at(-1)!.p.text)).toBe('🧑‍💻 <b>Edgar</b>\nSteam läuft &lt;b&gt;jetzt&lt;/b&gt;.');

    // zurück: Text an Telegram geht wieder an den Bürgermeister
    await x.geraet('POST', '/api/geraet/edgar/weg', { weg: false });
    await x.nachricht({ text: 'Wie viele Gebäude hat das Dorf?' });
    await x.d.agenten.leerlauf();
    expect(x.d.schreibtisch.liste()).toHaveLength(1);
  });

  it('Antrag für den PC: signierte Knöpfe, genau einmal, 10 min, falsche Signatur zählt nicht', async () => {
    const x = await aufbau();
    expect((await x.geraet('POST', '/api/geraet/edgar/antrag', { nonce: 'zz', was: 'x' })).status).toBe(400);
    expect((await x.geraet('POST', '/api/geraet/edgar/antrag', { nonce: '0123456789abcdef', was: 'Steam öffnen <script>' })).status).toBe(200);
    const msg = x.n.gesendet().at(-1)!.p;
    expect(String(msg.text)).toContain('Steam öffnen &lt;script&gt;');
    const knoepfe = (msg.reply_markup as { inline_keyboard: { callback_data: string }[][] }).inline_keyboard[0]!;
    const ja = knoepfe[0]!.callback_data;
    expect(ja).toMatch(/^ea:0123456789abcdef:j:/);
    // falsche Signatur
    await x.knopf(ja.replace(/:[^:]+$/, ':AAAAAAAAAAAAAAAA'));
    expect((await x.geraet('POST', '/api/geraet/edgar/post', {})).json.entscheidungen).toHaveLength(0);
    // Nein-Knopf mit Ja-Signatur zählt auch nicht
    await x.knopf(ja.replace(':j:', ':n:'));
    expect((await x.geraet('POST', '/api/geraet/edgar/post', {})).json.entscheidungen).toHaveLength(0);
    await x.knopf(ja);
    await x.knopf(knoepfe[1]!.callback_data); // danach „Nein“ – schon entschieden
    const p = await x.geraet('POST', '/api/geraet/edgar/post', {});
    expect(p.json.entscheidungen).toEqual([{ id: 'antrag:0123456789abcdef', nonce: '0123456789abcdef', ja: true }]);
    expect((await x.geraet('POST', '/api/geraet/edgar/post', { quittung: ['antrag:0123456789abcdef'] })).json.entscheidungen).toHaveLength(0);

    // nach 10 min: abgelaufen
    await x.geraet('POST', '/api/geraet/edgar/antrag', { nonce: 'fedcba9876543210', was: 'Spiel starten' });
    const ja2 = (x.n.gesendet().at(-1)!.p.reply_markup as { inline_keyboard: { callback_data: string }[][] }).inline_keyboard[0]![0]!.callback_data;
    x.uhr.vor(ANTRAG_GILT_MS + 1000);
    await x.knopf(ja2);
    expect(x.n.aufrufe.filter((a) => a.m === 'answerCallbackQuery').at(-1)!.p.text).toMatch(/Abgelaufen/);
    expect((await x.geraet('POST', '/api/geraet/edgar/post', {})).json.entscheidungen).toHaveLength(0);
  });

  it('Schalter „edgar“ aus → Edgar schreibt nicht; höchstens 30 Nachrichten je Stunde', async () => {
    const x = await aufbau();
    await einstellungenSetzen(x.d.vault, { ...(await einstellungenLaden(x.d.vault)), edgar: false });
    const vorher = x.n.gesendet().length;
    await x.geraet('POST', '/api/geraet/edgar/weg', { weg: true });
    await x.geraet('POST', '/api/geraet/edgar/nachricht', { text: 'Hallo' });
    expect(x.n.gesendet().length).toBe(vorher);
    for (let i = 1; i < MELDUNGEN_JE_STUNDE; i++) expect((await x.geraet('POST', '/api/geraet/edgar/nachricht', { text: `n${i}` })).status).toBe(200);
    expect((await x.geraet('POST', '/api/geraet/edgar/nachricht', { text: 'zu viel' })).status).toBe(429);
    x.uhr.vor(3_600_000 + 1);
    expect((await x.geraet('POST', '/api/geraet/edgar/nachricht', { text: 'wieder' })).status).toBe(200);
  });

  it('/edgar ohne Text sagt, ob Edgar erreichbar ist; ohne Abruf gilt er als nicht erreichbar', async () => {
    const x = await aufbau();
    await x.nachricht({ text: '/edgar' });
    expect(String(x.n.gesendet().at(-1)!.p.text)).toContain('nicht erreichbar');
    await x.geraet('POST', '/api/geraet/edgar/post', {});
    await x.nachricht({ text: '/edgar' });
    expect(String(x.n.gesendet().at(-1)!.p.text)).toContain('Am PC, du bist da.');
    await x.nachricht({ text: '/edgar Hallo' });
    expect(String(x.n.gesendet().at(-1)!.p.text)).toContain('An Edgar weitergegeben');
  });
});
