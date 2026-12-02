import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { AblageEintrag } from '@dorf/shared';
import type { DB } from './db.js';
import type { LiveHub } from './live.js';
import type { Uhr } from './uhr.js';
import type { VaultDienst } from './vault/dienst.js';
import { DorfFehler } from './fehler.js';
import { chatSpiegeln } from './agenten/protokolle.js';

/**
 * E258 – Zwischenablage: Leif legt Chats, Dateien, Ordner und Textstellen ab und hängt sie in einem anderen Chat (oder am
 * Schreibtisch) wieder an. Gespeichert in dorf_stand 'zwischenablage' (ein Nutzer), höchstens ABLAGE_MAX Einträge, neueste zuerst.
 * Anhängen bleibt, was es immer war: ein Vault-Pfad – ein Chat wird dafür gespiegelt (Markdown in <Gebäude>/chats/).
 */
export const ABLAGE_MAX = 50;
const SCHLUESSEL = 'zwischenablage';

const Neu = z.discriminatedUnion('art', [
  z.object({ art: z.literal('datei'), pfad: z.string().min(1).max(1000) }),
  z.object({ art: z.literal('ordner'), pfad: z.string().min(1).max(1000) }),
  z.object({ art: z.literal('chat'), chatId: z.string().min(1).max(100) }),
  z.object({ art: z.literal('text'), text: z.string().min(1).max(20_000), quelle: z.string().max(1000).optional(), titel: z.string().max(200).optional() }),
]);

export function ablageLesen(db: DB): AblageEintrag[] {
  const z2 = db.prepare('SELECT wert FROM dorf_stand WHERE schluessel = ?').get(SCHLUESSEL) as { wert: string } | undefined;
  if (!z2) return [];
  try {
    const l = JSON.parse(z2.wert) as AblageEintrag[];
    return Array.isArray(l) ? l : [];
  } catch {
    return [];
  }
}
function speichern(db: DB, hub: LiveHub, l: AblageEintrag[]) {
  db.prepare('INSERT OR REPLACE INTO dorf_stand (schluessel, wert) VALUES (?, ?)').run(SCHLUESSEL, JSON.stringify(l.slice(0, ABLAGE_MAX)));
  hub.senden({ typ: 'ablage.geaendert' });
}

/**
 * Vault-Pfade prüfen (Anhängen aus der Ablage, Reader, Bibliothek): jeder muss existieren – unbekannte werden abgelehnt,
 * nicht stillschweigend weggelassen. Ordner sind erlaubt (anhaengeLaden nimmt deren direkte Kinder).
 */
export function pfadePruefen(vault: VaultDienst, pfade: string[]): string[] {
  const aus: string[] = [];
  for (const p of pfade) {
    let st: ReturnType<VaultDienst['statJetzt']> = null;
    try {
      st = vault.statJetzt(p);
    } catch {
      st = null;
    }
    if (!st) throw new DorfFehler(400, `„${p}“ gibt es im Vault nicht (mehr).`);
    if (!aus.includes(p)) aus.push(p);
  }
  return aus;
}

const name = (p: string) => p.split('/').filter(Boolean).pop() ?? p;

export function ablageRouten(app: FastifyInstance, a: { db: DB; hub: LiveHub; vault: VaultDienst; uhr: Uhr }) {
  app.get('/api/ablage', async () => ablageLesen(a.db));

  app.post('/api/ablage', async (req) => {
    const b = Neu.parse(req.body);
    const l = ablageLesen(a.db);
    const zeit = a.uhr.jetzt();
    let e: AblageEintrag;
    if (b.art === 'datei' || b.art === 'ordner') {
      pfadePruefen(a.vault, [b.pfad]);
      const st = a.vault.statJetzt(b.pfad)!;
      if (b.art === 'datei' && !st.isFile()) throw new DorfFehler(400, `„${b.pfad}“ ist keine Datei.`);
      if (b.art === 'ordner' && !st.isDirectory()) throw new DorfFehler(400, `„${b.pfad}“ ist kein Ordner.`);
      e = { id: randomUUID(), art: b.art, pfad: b.pfad, titel: name(b.pfad), gebaeude: b.pfad.split('/')[0], zeit };
    } else if (b.art === 'chat') {
      const c = a.db.prepare('SELECT id, titel, gebaeude FROM chats WHERE id = ?').get(b.chatId) as { id: string; titel: string; gebaeude: string } | undefined;
      if (!c) throw new DorfFehler(404, 'Diesen Chat gibt es nicht.');
      // Anhängen = Vault-Pfad: den Chat jetzt (neu) spiegeln, damit er bis zur letzten Nachricht drin ist
      const pfad = await chatSpiegeln(a.db, a.vault, c.id);
      e = { id: randomUUID(), art: 'chat', chatId: c.id, pfad, titel: c.titel, gebaeude: c.gebaeude, zeit };
    } else {
      const zeile = b.text.replace(/\s+/g, ' ').trim();
      e = { id: randomUUID(), art: 'text', text: b.text, titel: b.titel ?? (zeile.length > 60 ? `${zeile.slice(0, 57)}…` : zeile), ...(b.quelle ? { quelle: b.quelle } : {}), zeit };
    }
    // gleiche Datei / gleicher Chat nur einmal – nach oben holen
    const rest = l.filter((x) => !((e.pfad && x.pfad === e.pfad && x.art !== 'text') || (e.chatId && x.chatId === e.chatId)));
    speichern(a.db, a.hub, [e, ...rest]);
    return e;
  });

  app.delete('/api/ablage/:id', async (req) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    const l = ablageLesen(a.db);
    if (!l.some((x) => x.id === id)) throw new DorfFehler(404, 'Diesen Eintrag gibt es nicht mehr.');
    speichern(
      a.db,
      a.hub,
      l.filter((x) => x.id !== id),
    );
    return { ok: true };
  });

  app.post('/api/ablage/leeren', async () => {
    speichern(a.db, a.hub, []);
    return { ok: true };
  });

  // Chat-Einträge vor dem Anhängen auffrischen (der Chat ging vielleicht weiter)
  app.post('/api/ablage/:id/auffrischen', async (req) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    const l = ablageLesen(a.db);
    const e = l.find((x) => x.id === id);
    if (!e) throw new DorfFehler(404, 'Diesen Eintrag gibt es nicht mehr.');
    if (e.art === 'chat' && e.chatId) {
      const pfad = await chatSpiegeln(a.db, a.vault, e.chatId);
      if (pfad !== e.pfad) speichern(a.db, a.hub, l.map((x) => (x.id === id ? { ...x, pfad } : x)));
      return { ...e, pfad };
    }
    return e;
  });
}
