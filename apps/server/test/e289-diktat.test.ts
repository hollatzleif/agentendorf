import { describe, expect, it } from 'vitest';
import { ORIGIN, testDorf } from './hilfen.js';
import { kopf } from './etappe7.test.js';

function wav(bytesDaten: number): Buffer {
  const b = Buffer.alloc(44 + bytesDaten);
  b.write('RIFF', 0, 'ascii');
  b.writeUInt32LE(36 + bytesDaten, 4);
  b.write('WAVE', 8, 'ascii');
  b.write('fmt ', 12, 'ascii');
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(16000, 24);
  b.writeUInt32LE(32000, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36, 'ascii');
  b.writeUInt32LE(bytesDaten, 40);
  for (let i = 0; i < bytesDaten / 2; i++) b.writeInt16LE(Math.round(Math.sin(i / 8) * 8000), 44 + i * 2);
  return b;
}

function mitRechenraum(d: Awaited<ReturnType<typeof testDorf>>, text: string) {
  const namen: string[] = [];
  d.agenten.rechenraum = {
    umwandeln: async (name: string) => {
      namen.push(name);
      return { version: '1', typ: 'audio', text, bilder: [], hinweise: [] };
    },
  } as unknown as NonNullable<typeof d.agenten.rechenraum>;
  return namen;
}

const TRANSKRIPT = '## Datei\n- Dauer: 3 s\n\n## Transkript (automatisch, kann Hörfehler enthalten)\n [BLANK_AUDIO] Bitte schreib Anna  wegen Freitag\n';

describe('E289: Diktat in der App', () => {
  it('WAV mit Sitzung → Text; großes Diktat (> 2 MB) erlaubt; Rechenraum bekommt eine .wav', async () => {
    const d = await testDorf();
    const h = await kopf(d);
    const namen = mitRechenraum(d, TRANSKRIPT);
    const r = await d.app.inject({ method: 'POST', url: '/api/sprache', headers: { ...h, 'content-type': 'audio/wav' }, payload: wav(32000) });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ text: 'Bitte schreib Anna wegen Freitag' });
    expect(namen[0]).toMatch(/\.wav$/);

    const gross = await d.app.inject({ method: 'POST', url: '/api/sprache', headers: { ...h, 'content-type': 'audio/wav' }, payload: wav(3 * 1024 * 1024) });
    expect(gross.statusCode).toBe(200);
  });

  it('ohne Rechenraum 503, kein WAV 400, nichts transkribiert 503, über 20 MB 413', async () => {
    const d = await testDorf();
    const h = await kopf(d);
    d.agenten.rechenraum = undefined as unknown as typeof d.agenten.rechenraum;
    const ohne = await d.app.inject({ method: 'POST', url: '/api/sprache', headers: { ...h, 'content-type': 'audio/wav' }, payload: wav(1000) });
    expect(ohne.statusCode).toBe(503);

    mitRechenraum(d, '## Datei\n- Dauer: 1 s\n');
    const kaputt = await d.app.inject({ method: 'POST', url: '/api/sprache', headers: { ...h, 'content-type': 'audio/wav' }, payload: Buffer.from('kein wav, nur text '.repeat(10)) });
    expect(kaputt.statusCode).toBe(400);
    const leer = await d.app.inject({ method: 'POST', url: '/api/sprache', headers: { ...h, 'content-type': 'audio/wav' }, payload: wav(1000) });
    expect(leer.statusCode).toBe(503);

    const zuGross = await d.app.inject({ method: 'POST', url: '/api/sprache', headers: { ...h, 'content-type': 'audio/wav' }, payload: wav(21 * 1024 * 1024) });
    expect(zuGross.statusCode).toBe(413);
  });

  it('ohne Sitzung oder mit fremdem Origin abgelehnt; Geräte-Route bleibt bei 2 MB', async () => {
    const d = await testDorf();
    const h = await kopf(d);
    mitRechenraum(d, TRANSKRIPT);
    const ohneSitzung = await d.app.inject({ method: 'POST', url: '/api/sprache', headers: { origin: ORIGIN, 'content-type': 'audio/wav' }, payload: wav(1000) });
    expect(ohneSitzung.statusCode).toBe(401);
    const fremd = await d.app.inject({ method: 'POST', url: '/api/sprache', headers: { cookie: h.cookie, origin: 'https://boese.test', 'content-type': 'audio/wav' }, payload: wav(1000) });
    expect(fremd.statusCode).toBe(403);
    // Sitzungs-Cookie gilt nicht für die Geräte-API
    const geraet = await d.app.inject({ method: 'POST', url: '/api/geraet/sprache', headers: { ...h, 'content-type': 'audio/wav' }, payload: wav(1000) });
    expect(geraet.statusCode).toBe(401);
  });
});
