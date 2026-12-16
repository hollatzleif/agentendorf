import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Readable } from 'node:stream';
import { MAX_ANHANG_BYTES } from '@dorf/shared';
import { z } from 'zod';
import type { AktionInfo } from '@dorf/shared';
import type { VaultDienst } from '../vault/dienst.js';
import type { Uhr } from '../uhr.js';
import type { DB } from '../db.js';
import type { LiveHub } from '../live.js';
import type { AgentenDienst } from './dienst.js';
import { aktionenListe } from './aktionen.js';
import { motorenLaden, motorenSetzen, stufeSetzen, stufenLaden } from './modelle.js';
import { verbrauchAuswerten } from './verbrauch.js';
import type { Schreibtisch } from '../schreibtisch.js';
import type { Buergermeister } from './buergermeister.js';
import { DorfFehler } from '../fehler.js';
import type { Automatik } from './automatik.js';
import { skillAnlegen, skillPruefen } from './skills.js';
import { pfadePruefen } from '../ablage.js';

export function agentenRouten(
  app: FastifyInstance,
  d: { agenten: AgentenDienst; vault: VaultDienst; uhr: Uhr; db: DB; hub: LiveHub; schreibtisch: Schreibtisch; buergermeister: Buergermeister; automatik?: Automatik },
) {
  const { agenten, vault } = d;

  app.get('/api/aktionen', async (req): Promise<AktionInfo[]> => {
    const { gebaeude } = z.object({ gebaeude: z.string().optional() }).parse(req.query);
    // Prompt und Kopf bleiben auf dem Server
    // E296: Edgar ist keine Aktion zum Starten – er wohnt im Edge-Fenster
    return (await aktionenListe(vault, gebaeude)).filter((a) => a.rolle !== 'assistent').map(({ kopf: _k, prompt: _p, anhaenge: _a, ...info }) => {
      const naechsterLauf = d.automatik?.naechster(info);
      return naechsterLauf ? { ...info, naechsterLauf } : info;
    });
  });

  app.get('/api/aktionen/quelle', async (req) => {
    const q = z.object({ name: z.enum(['uni.faecher', 'uni.abgaben', 'post.mails']) }).parse(req.query);
    return agenten.quellen(q.name);
  });

  // Skill anlegen (App-Formular): wird wie jede Aktion geprüft, dann als Markdown-Datei gespeichert
  app.post('/api/aktionen/neu', async (req) => {
    const r = await skillAnlegen(vault, req.body);
    return { id: r.id, pfad: r.pfad };
  });
  // Vorschau: Prüfen ohne Speichern (zeigt das Markdown)
  app.post('/api/aktionen/pruefen', async (req) => {
    const s = await skillPruefen(vault, req.body);
    return { pfad: s.pfad, markdown: s.markdown };
  });

  app.post('/api/aktionen/starten', async (req) => {
    const b = z.object({ id: z.string(), eingaben: z.record(z.string(), z.string()).default({}), anhaenge: z.array(z.string().max(1000)).max(20).default([]) }).parse(req.body);
    // E258: Dateien/Chats aus der Zwischenablage gleich mitgeben (Vault-Pfade, geprüft)
    const extra = pfadePruefen(vault, b.anhaenge);
    return agenten.aktionStarten(b.id, b.eingaben, 'klick', extra.length ? { extraAnhaenge: extra } : undefined);
  });

  app.get('/api/chats', async (req) => {
    const q = z
      .object({ gebaeude: z.string().optional(), q: z.string().max(100).optional(), archiv: z.enum(['1', 'true']).optional() })
      .parse(req.query);
    return agenten.chatListe({ gebaeude: q.gebaeude, q: q.q, archiv: !!q.archiv });
  });
  // E264: ungelesen, gelesen markieren, umbenennen/anheften/archivieren
  app.get('/api/chats/ungelesen', async () => agenten.ungelesen());
  app.post('/api/chats/alle-gelesen', async (req) => agenten.alleGelesen(z.object({ gebaeude: z.string().max(100).optional() }).parse(req.body ?? {}).gebaeude));
  app.post('/api/chats/:id/gelesen', async (req) => {
    agenten.chatGelesen(z.object({ id: z.string() }).parse(req.params).id);
    return { ok: true };
  });
  app.patch('/api/chats/:id', async (req) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    const b = z.object({ titel: z.string().max(200).optional(), angeheftet: z.boolean().optional(), archiviert: z.boolean().optional() }).strict().parse(req.body);
    return agenten.chatAendern(id, b);
  });
  // E245: Kopfleiste „Letzte Chats“
  app.get('/api/chats/letzte', async (req) => agenten.letzteChats(z.object({ anzahl: z.coerce.number().int().min(1).max(20).default(5) }).parse(req.query).anzahl));
  app.get('/api/chats/:id', async (req) => agenten.chatDetail(z.object({ id: z.string() }).parse(req.params).id));
  // E190: Text + Dateien (multipart) oder nur Text (JSON) – läuft gerade etwas, kommt beides in die Warteschlange
  app.post('/api/chats/:id/nachricht', async (req) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    if (req.isMultipart()) {
      agenten.chatZeile(id); // 404 vor dem Speichern
      const e = await anhaengeEmpfangen(req, vault, (name, strom) => agenten.anhangSpeichern(id, name, strom));
      if (e.text.length > 100_000) throw new DorfFehler(400, 'Die Nachricht ist zu lang.');
      return agenten.nachrichtSenden(id, e.text, 'klick', [...e.anhaenge, ...e.pfade]);
    }
    // E258: JSON mit Vault-Pfaden (aus der Zwischenablage) – jeder Pfad muss existieren
    const b = z.object({ text: z.string().max(100_000), anhaenge: z.array(z.string().max(1000)).max(20).default([]) }).parse(req.body);
    agenten.chatZeile(id);
    return agenten.nachrichtSenden(id, b.text, 'klick', pfadePruefen(vault, b.anhaenge));
  });
  // E185: wartende Nachricht wieder herausnehmen
  app.delete('/api/chats/:id/wartend/:nr', async (req) => {
    const p = z.object({ id: z.string(), nr: z.coerce.number().int() }).parse(req.params);
    agenten.wartendeLoeschen(p.id, p.nr);
    return { ok: true };
  });
  app.post('/api/laeufe/:id/abbrechen', async (req) => {
    agenten.abbrechen(z.object({ id: z.string() }).parse(req.params).id);
    return { ok: true };
  });
  app.get('/api/laeufe/aktiv', async () => agenten.aktiveLaeufe());

  // E265: Rückfrage in der App beantworten (wie der Telegram-Knopf: genau einmal)
  app.post('/api/rueckfragen/:id', async (req) => {
    const { id } = z.object({ id: z.string().max(40) }).parse(req.params);
    const { nr } = z.object({ nr: z.number().int().min(0).max(9) }).parse(req.body);
    return agenten.rueckfrageBeantworten(id, nr);
  });
  app.get('/api/freigaben', async (req) => {
    const { status } = z.object({ status: z.enum(['offen', 'erledigt']).optional() }).parse(req.query);
    return agenten.freigaben.liste(status);
  });
  app.post('/api/freigaben/:id/entscheiden', async (req) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    const { annehmen, grund } = z.object({ annehmen: z.boolean(), grund: z.string().max(2000).optional() }).parse(req.body);
    return agenten.freigaben.entscheiden(id, annehmen, 'leif', grund);
  });

  // E185: was Agenten ohne Rückfrage getan haben – und der Knopf, der es genau einmal zurücknimmt
  app.get('/api/rueckgaengig', async () => agenten.rueckgaengig.liste());
  app.post('/api/rueckgaengig/:id', async (req) => agenten.rueckgaengig.zuruecknehmen(z.object({ id: z.string() }).parse(req.params).id));

  app.get('/api/verbrauch', async () => verbrauchAuswerten(d.db, d.uhr.jetzt()));

  app.get('/api/einstellungen/agenten', async () => ({ modelle: await stufenLaden(vault), motoren: await motorenLaden(vault) }));
  app.put('/api/einstellungen/stufe', async (req) => {
    const b = z
      .object({ stufe: z.enum(['klein', 'mittel', 'gross']), modell: z.string(), aufwand: z.enum(['low', 'medium', 'high', 'xhigh', 'max']) })
      .parse(req.body);
    await stufeSetzen(vault, b.stufe, b.modell, b.aufwand);
    d.hub.senden({ typ: 'konfig.geaendert' });
    return stufenLaden(vault);
  });
  app.put('/api/einstellungen/motoren', async (req) => {
    const b = z
      .object({
        alleAuf: z.enum(['keiner', 'api', 'claude-code']),
        parallel: z.object({ 'claude-code': z.number().int().min(0).max(10), api: z.number().int().min(0).max(20), coding: z.number().int().min(0).max(3).optional() }),
      })
      .parse(req.body);
    await motorenSetzen(vault, b);
    d.hub.senden({ typ: 'konfig.geaendert' });
    agenten.anstossen();
    return motorenLaden(vault);
  });

  // ---- Schreibtisch und Pläne (Etappe 2b) -----------------------------------------------------
  app.get('/api/schreibtisch', async () => d.schreibtisch.liste());

  /** Neue Aufgabe (Text + Dateien, multipart oder JSON) – der Bürgermeister legt sofort los. */
  app.post('/api/schreibtisch', async (req) => {
    let text = '';
    let anhaenge: string[] = [];
    if (req.isMultipart()) {
      const e = await anhaengeEmpfangen(req, vault, (name, strom) => d.schreibtisch.anhangSpeichern(name, strom));
      text = e.text;
      anhaenge = [...e.anhaenge, ...e.pfade];
    } else {
      const b = z.object({ text: z.string(), anhaenge: z.array(z.string().max(1000)).max(20).default([]) }).parse(req.body);
      text = b.text;
      anhaenge = pfadePruefen(vault, b.anhaenge);
    }
    const a = await d.schreibtisch.anlegen({ text, quelle: 'app', anhaenge });
    await d.buergermeister.starten(a.id, 'klick');
    return d.schreibtisch.holen(a.id);
  });

  app.post('/api/schreibtisch/:id/bearbeiten', async (req) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    const a = d.schreibtisch.holen(id);
    if (a.status !== 'neu') throw new DorfFehler(409, 'Diese Aufgabe ist schon in Arbeit oder erledigt.');
    await d.buergermeister.starten(id, 'klick');
    return d.schreibtisch.holen(id);
  });

  app.get('/api/plaene', async () => d.buergermeister.plaene());
  app.get('/api/plaene/:id', async (req) => d.buergermeister.planInfo(z.object({ id: z.string() }).parse(req.params).id));
}

/**
 * E190: multipart mit Feld „text“ und beliebig vielen Dateien (je höchstens MAX_ANHANG_BYTES, zusammen höchstens 20).
 * Ist eine Datei zu groß, wird nichts übernommen (schon gespeicherte Dateien → Papierkorb) und die Meldung nennt sie.
 */
async function anhaengeEmpfangen(req: FastifyRequest, vault: VaultDienst, speichern: (name: string, strom: Readable) => Promise<string>) {
  let text = '';
  const anhaenge: string[] = [];
  // E258: Vault-Pfade aus der Zwischenablage als Feld „pfad“ (mehrfach) – geprüft, nichts wird kopiert
  const pfadeRoh: string[] = [];
  try {
    for await (const teil of req.parts({ limits: { fileSize: MAX_ANHANG_BYTES, files: 20 } })) {
      if (teil.type === 'file') {
        try {
          anhaenge.push(await speichern(teil.filename || 'datei', teil.file));
        } catch (e) {
          if ((e as { status?: number }).status === 413 || teil.file.truncated)
            throw new DorfFehler(413, `„${teil.filename}“ ist größer als ${MAX_ANHANG_BYTES / 1024 / 1024} MB – so große Dateien nimmt das Dorf nicht an.`);
          throw e;
        }
      } else if (teil.fieldname === 'text') text = String(teil.value ?? '');
      else if (teil.fieldname === 'pfad' && pfadeRoh.length < 20) pfadeRoh.push(String(teil.value ?? '').slice(0, 1000));
    }
  } catch (e) {
    for (const p of anhaenge) await vault.loeschen(p).catch(() => undefined);
    if ((e as { code?: string }).code === 'FST_FILES_LIMIT') throw new DorfFehler(413, 'Höchstens 20 Dateien auf einmal.');
    throw e;
  }
  let pfade: string[];
  try {
    pfade = pfadePruefen(vault, pfadeRoh);
  } catch (e) {
    for (const p of anhaenge) await vault.loeschen(p).catch(() => undefined);
    throw e;
  }
  return { text, anhaenge, pfade };
}
