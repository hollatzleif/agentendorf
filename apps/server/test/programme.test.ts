import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { passwortSetzen } from '../src/auth/passwort.js';
import { cookieAus, ORIGIN, testDorf } from './hilfen.js';

describe('Programme für Mac und Windows (Etappe 6)', () => {
  it('ohne Programme: Übersicht leer, latest.json 204; mit Programmen: Download, Update-Datei mit eigener Adresse', async () => {
    const d = await testDorf();
    await passwortSetzen(d.db, d.uhr, 'ein-langes-test-passwort-1');
    const r = await d.app.inject({ method: 'POST', url: '/api/anmeldung', headers: { origin: ORIGIN }, payload: { passwort: 'ein-langes-test-passwort-1' } });
    const h = { origin: ORIGIN, cookie: cookieAus(r.headers['set-cookie']) };
    expect((await d.app.inject({ url: '/api/programme' })).statusCode).toBe(401);
    expect((await d.app.inject({ url: '/api/programme', headers: h })).json()).toEqual({ vorhanden: false });
    expect((await d.app.inject({ url: '/programme/latest.json' })).statusCode).toBe(204);

    const ordner = path.join(d.konfig.datenDir, 'programme');
    fs.mkdirSync(ordner, { recursive: true });
    fs.writeFileSync(path.join(ordner, 'Agentendorf_0.1.7_aarch64.dmg'), 'DMG');
    fs.writeFileSync(path.join(ordner, 'Agentendorf.app.tar.gz'), 'TGZ');
    fs.writeFileSync(path.join(ordner, 'Agentendorf_0.1.7_x64-setup.exe'), 'EXE');
    fs.writeFileSync(
      path.join(ordner, 'programme.json'),
      JSON.stringify({
        version: '0.1.7',
        erstellt: '2026-11-18T10:00:00Z',
        mac: { installer: 'Agentendorf_0.1.7_aarch64.dmg', update: 'Agentendorf.app.tar.gz', signatur: 'SIG-MAC' },
        windows: { installer: 'Agentendorf_0.1.7_x64-setup.exe', update: 'Agentendorf_0.1.7_x64-setup.exe', signatur: 'SIG-WIN' },
      }),
    );
    expect((await d.app.inject({ url: '/api/programme', headers: h })).json()).toEqual({
      vorhanden: true,
      version: '0.1.7',
      erstellt: '2026-11-18T10:00:00Z',
      mac: { datei: 'Agentendorf_0.1.7_aarch64.dmg', url: '/programme/datei/Agentendorf_0.1.7_aarch64.dmg' },
      windows: { datei: 'Agentendorf_0.1.7_x64-setup.exe', url: '/programme/datei/Agentendorf_0.1.7_x64-setup.exe' },
    });
    const u = (await d.app.inject({ url: '/programme/latest.json' })).json();
    expect(u).toMatchObject({
      version: '0.1.7',
      pub_date: '2026-11-18T10:00:00Z',
      platforms: {
        'darwin-aarch64': { signature: 'SIG-MAC', url: `${ORIGIN}/programme/datei/Agentendorf.app.tar.gz` },
        'windows-x86_64': { signature: 'SIG-WIN', url: `${ORIGIN}/programme/datei/Agentendorf_0.1.7_x64-setup.exe` },
      },
    });
    const dl = await d.app.inject({ url: '/programme/datei/Agentendorf_0.1.7_aarch64.dmg' });
    expect(dl.statusCode).toBe(200);
    expect(dl.body).toBe('DMG');
    expect(dl.headers['content-disposition']).toContain('attachment');
    // nichts außerhalb des Ordners, kein Manifest, keine versteckten Dateien
    for (const n of ['programme.json', '..%2Fdorf.db', '.versteckt', '%2E%2E%2Fdorf.db']) expect((await d.app.inject({ url: `/programme/datei/${n}` })).statusCode).toBe(404);
  });
});

describe('Teil-Bau (Mac fiel aus)', () => {
  it('die alte Mac-Fassung bleibt zum Herunterladen, wird aber nicht als Update angeboten', async () => {
    const fs = await import('node:fs');
    const os = await import('node:os');
    const path = await import('node:path');
    const { updateDatei, programmeInfo } = await import('../src/programme.js');
    const o = fs.mkdtempSync(path.join(os.tmpdir(), 'programme-'));
    for (const f of ['Agentendorf_0.1.9_aarch64.dmg', 'Agentendorf.app.tar.gz', 'Agentendorf_0.2.0_x64-setup.exe']) fs.writeFileSync(path.join(o, f), 'x');
    fs.writeFileSync(
      path.join(o, 'programme.json'),
      JSON.stringify({
        version: '0.2.0',
        mac: { installer: 'Agentendorf_0.1.9_aarch64.dmg', update: 'Agentendorf.app.tar.gz', signatur: 'alt', version: '0.1.9' },
        windows: { installer: 'Agentendorf_0.2.0_x64-setup.exe', update: 'Agentendorf_0.2.0_x64-setup.exe', signatur: 'neu' },
      }),
    );
    expect(Object.keys(updateDatei(o, 'https://dorf.test')!.platforms)).toEqual(['windows-x86_64']);
    expect(programmeInfo(o)).toMatchObject({ mac: { datei: 'Agentendorf_0.1.9_aarch64.dmg' }, windows: { datei: 'Agentendorf_0.2.0_x64-setup.exe' } });
  });
});

describe('E309: Edgar als eigenes Programm', () => {
  it('Download in der Übersicht, eigene Update-Datei; das Agentendorf-Programm bekommt nie Edgar als Update', async () => {
    const fs = await import('node:fs');
    const os = await import('node:os');
    const path = await import('node:path');
    const { updateDatei, programmeInfo } = await import('../src/programme.js');
    const o = fs.mkdtempSync(path.join(os.tmpdir(), 'programme-'));
    expect(updateDatei(o, 'https://dorf.test', 'edgar')).toBeNull();
    for (const f of ['Agentendorf_0.3.0_x64-setup.exe', 'Edgar_0.3.0_x64-setup.exe']) fs.writeFileSync(path.join(o, f), 'x');
    fs.writeFileSync(
      path.join(o, 'programme.json'),
      JSON.stringify({
        version: '0.3.0',
        windows: { installer: 'Agentendorf_0.3.0_x64-setup.exe', update: 'Agentendorf_0.3.0_x64-setup.exe', signatur: 'SIG-DORF' },
        edgar: { installer: 'Edgar_0.3.0_x64-setup.exe', update: 'Edgar_0.3.0_x64-setup.exe', signatur: 'SIG-EDGAR' },
      }),
    );
    expect(programmeInfo(o).edgar).toEqual({ datei: 'Edgar_0.3.0_x64-setup.exe', url: '/programme/datei/Edgar_0.3.0_x64-setup.exe', version: '0.3.0' });
    expect(updateDatei(o, 'https://dorf.test')!.platforms).toEqual({ 'windows-x86_64': { signature: 'SIG-DORF', url: 'https://dorf.test/programme/datei/Agentendorf_0.3.0_x64-setup.exe' } });
    expect(updateDatei(o, 'https://dorf.test', 'edgar')!.platforms).toEqual({ 'windows-x86_64': { signature: 'SIG-EDGAR', url: 'https://dorf.test/programme/datei/Edgar_0.3.0_x64-setup.exe' } });
    // alte Edgar-Fassung (Bau fiel aus): zum Herunterladen ja, als Update nein
    fs.writeFileSync(
      path.join(o, 'programme.json'),
      JSON.stringify({ version: '0.3.1', edgar: { installer: 'Edgar_0.3.0_x64-setup.exe', update: 'Edgar_0.3.0_x64-setup.exe', signatur: 'SIG-EDGAR', version: '0.3.0' } }),
    );
    expect(programmeInfo(o).edgar?.version).toBe('0.3.0');
    expect(updateDatei(o, 'https://dorf.test', 'edgar')).toBeNull();
  });

  it('/programme/edgar/latest.json ohne Anmeldung', async () => {
    const d = await testDorf();
    expect((await d.app.inject({ url: '/programme/edgar/latest.json' })).statusCode).toBe(204);
    const ordner = path.join(d.konfig.datenDir, 'programme');
    fs.mkdirSync(ordner, { recursive: true });
    fs.writeFileSync(path.join(ordner, 'Edgar_0.3.0_x64-setup.exe'), 'EXE');
    fs.writeFileSync(path.join(ordner, 'programme.json'), JSON.stringify({ version: '0.3.0', edgar: { installer: 'Edgar_0.3.0_x64-setup.exe', update: 'Edgar_0.3.0_x64-setup.exe', signatur: 'S' } }));
    const r = await d.app.inject({ url: '/programme/edgar/latest.json' });
    expect(r.statusCode).toBe(200);
    expect(r.json().platforms['windows-x86_64'].url).toBe(`${ORIGIN}/programme/datei/Edgar_0.3.0_x64-setup.exe`);
    expect((await d.app.inject({ url: '/programme/latest.json' })).statusCode).toBe(204);
  });
});
