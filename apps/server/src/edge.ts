import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { EDGE_DORF_NACHRICHT, type EdgeKarte, type EdgeKartenDaten, type EdgeStand, type SchreibtischStatus } from '@dorf/shared';
import type { DB } from './db.js';
import type { Uhr } from './uhr.js';
import type { VaultDienst } from './vault/dienst.js';
import type { LiveHub } from './live.js';
import type { Schreibtisch } from './schreibtisch.js';
import type { AgentenDienst } from './agenten/dienst.js';
import type { Buergermeister } from './agenten/buergermeister.js';
import { aktionLaden } from './agenten/aktionen.js';
import { ersetzen } from './agenten/gedaechtnis.js';
import { fremdinhaltHuelle } from './agenten/leine.js';
import { EDGAR_GEDAECHTNIS, EDGAR_PERSOENLICHKEIT, type EdgarHandler } from './agenten/werkzeuge-edgar.js';
import { DorfFehler } from './fehler.js';

/**
 * E296 – Edgar im Edge-Fenster (Leifs Wunsch: EIN Ansprechpartner, EIN Chat, egal worüber; eigene Figur mit eigenem
 * Gedächtnis). Edgar erledigt Kurzes selbst, zeigt Dinge als Karten auf der Bühne und gibt Größeres als Schreibtisch-Aufgabe
 * ans Rathaus. Dieser Dienst hält seinen Dauer-Chat (dorf_stand), die Karten (edge_karten), was gerade groß auf der Bühne
 * steht, und meldet fertige Rathaus-Aufgaben genau einmal in seinen Chat.
 */
export const EDGAR_AKTION = 'Rathaus/edgar';
const STAND_CHAT = 'edge_chat';
const STAND_BUEHNE = 'edge_buehne';
/** So viele Karten liefert GET /api/edge (die neuesten) */
const KARTEN_MAX = 300;
/** Schutz vor Schleifen: so oft weckt das Dorf Edgar je Stunde höchstens von selbst */
export const EDGE_MELDUNGEN_JE_STUNDE = 10;
const ENDE: SchreibtischStatus[] = ['beantwortet', 'erledigt', 'fehler', 'abgelehnt'];

interface KartenZeile {
  id: string;
  chat_id: string;
  lauf_id: string | null;
  art: string;
  titel: string;
  daten: string;
  von: EdgeKarte['von'];
  erstellt: number;
}

/** Was Leif per Schnellknopf ohne KI auf die Bühne holen kann */
export const LeifKarte = z.discriminatedUnion('art', [
  z.object({ art: z.literal('kirchturm') }),
  z.object({ art: z.literal('todos'), filter: z.enum(['heute', 'offen', 'wichtig']).default('heute') }),
  z.object({ art: z.literal('termine'), bereich: z.enum(['heute', 'morgen', 'woche']).default('heute') }),
  z.object({ art: z.literal('heute') }),
  z.object({ art: z.literal('wetter') }),
  z.object({ art: z.literal('noten') }),
  z.object({ art: z.literal('depot') }),
  z.object({ art: z.literal('karteikarten') }),
  z.object({ art: z.literal('freigaben') }),
  z.object({ art: z.literal('datei'), pfad: z.string().min(1).max(500) }),
]);

const LEIF_TITEL: Record<string, string> = {
  kirchturm: 'Uhren',
  todos: 'To-dos',
  termine: 'Termine',
  heute: 'Mein Tag',
  wetter: 'Wetter',
  noten: 'Noten',
  depot: 'Depot',
  karteikarten: 'Karteikarten',
  freigaben: 'Wartet auf dein Ja',
};

/** Kurzbeschreibung einer Karte für Edgars Systemprompt („was Leif gerade sieht“) */
export function karteBeschreiben(k: { titel: string; daten: EdgeKartenDaten }): string {
  const d = k.daten;
  switch (d.art) {
    case 'datei':
      return `Datei ${d.pfad}${d.seite ? ` (Seite ${d.seite})` : ''}`;
    case 'tafel':
      return `deine Tafel: ${d.text.replace(/\s+/g, ' ').slice(0, 300)}${d.text.length > 300 ? ' …' : ''}`;
    case 'todos':
      return `To-dos (${d.filter}${d.projekt ? `: ${d.projekt}` : ''})`;
    case 'termine':
      return `Termine (${d.bereich})`;
    case 'diagramm':
      return `Diagramm (${d.form}, ${d.reihen.map((r) => r.name).join(', ')})`;
    case 'aufgabe':
      return `Rathaus-Aufgabe (Schreibtisch ${d.schreibtischId}${d.chatId ? `, Chat ${d.chatId}` : ''})`;
    case 'chat':
      return `Chat ${d.chatId}`;
    default:
      return d.art;
  }
}

export class EdgeDienst implements EdgarHandler {
  constructor(
    private a: {
      db: DB;
      uhr: Uhr;
      vault: VaultDienst;
      hub: LiveHub;
      agenten: AgentenDienst;
      schreibtisch: Schreibtisch;
      buergermeister: Buergermeister;
    },
  ) {
    a.agenten.edgar = this;
    a.agenten.edgarKontext = (chatId) => this.kontext(chatId);
    a.schreibtisch.beiStatus.push((id, status) => this.statusGeaendert(id, status));
  }

  private standLesen(schluessel: string): string | null {
    const z = this.a.db.prepare('SELECT wert FROM dorf_stand WHERE schluessel = ?').get(schluessel) as { wert: string } | undefined;
    return z ? (JSON.parse(z.wert) as string | null) : null;
  }

  private standSchreiben(schluessel: string, wert: string | null) {
    this.a.db.prepare('INSERT OR REPLACE INTO dorf_stand (schluessel, wert) VALUES (?, ?)').run(schluessel, JSON.stringify(wert));
  }

  private geaendert() {
    this.a.hub.senden({ typ: 'edge.geaendert' });
  }

  /** Edgars Dauer-Chat – wird beim ersten Aufruf angelegt (und neu, wenn Leif „neu anfangen“ gewählt oder ihn archiviert hat) */
  async chatId(): Promise<string> {
    const id = this.standLesen(STAND_CHAT);
    if (id && this.a.db.prepare("SELECT 1 FROM chats WHERE id = ? AND rolle = 'assistent' AND archiviert = 0").get(id)) return id;
    const neu = await this.a.agenten.assistentChatAnlegen(EDGAR_AKTION);
    this.standSchreiben(STAND_CHAT, neu);
    this.standSchreiben(STAND_BUEHNE, null);
    return neu;
  }

  /** Name der Figur – steht in der Aktionsdatei, Leif kann ihn ändern */
  async name(): Promise<string> {
    return (await aktionLaden(this.a.vault, EDGAR_AKTION).catch(() => null))?.name ?? 'Edgar';
  }

  private karte(z: KartenZeile): EdgeKarte {
    return { id: z.id, titel: z.titel, daten: JSON.parse(z.daten) as EdgeKartenDaten, erstellt: new Date(z.erstellt).toISOString(), von: z.von };
  }

  async stand(): Promise<EdgeStand> {
    const chatId = await this.chatId();
    const zeilen = this.a.db.prepare('SELECT * FROM edge_karten WHERE chat_id = ? ORDER BY erstellt DESC, rowid DESC LIMIT ?').all(chatId, KARTEN_MAX) as KartenZeile[];
    const karten = zeilen.reverse().map((z) => this.karte(z));
    const b = this.standLesen(STAND_BUEHNE);
    return { chatId, name: await this.name(), buehne: b && karten.some((k) => k.id === b) ? b : null, karten };
  }

  private kartenZeile(id: string) {
    return this.a.db.prepare('SELECT * FROM edge_karten WHERE id = ?').get(id) as KartenZeile | undefined;
  }

  private anlegen(chatId: string, laufId: string | null, titel: string, daten: EdgeKartenDaten, von: EdgeKarte['von'], buehne = true) {
    const id = crypto.randomUUID();
    this.a.db
      .prepare('INSERT INTO edge_karten (id, chat_id, lauf_id, art, titel, daten, von, erstellt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, chatId, laufId, daten.art, titel.slice(0, 120), JSON.stringify(daten), von, this.a.uhr.jetzt());
    if (buehne) this.standSchreiben(STAND_BUEHNE, id);
    this.geaendert();
    return id;
  }

  /** Verweise prüfen, bevor eine Karte entsteht – eine Karte auf nichts hilft Leif nicht */
  private async pruefen(d: EdgeKartenDaten) {
    if (d.art === 'datei') {
      const st = await this.a.vault.stat(d.pfad).catch(() => null);
      if (!st?.isFile()) throw new DorfFehler(404, `Datei ${d.pfad} gibt es nicht (Pfad relativ zum Vault, z. B. aus vault_suchen).`);
    }
    if (d.art === 'chat' && !this.a.db.prepare('SELECT 1 FROM chats WHERE id = ?').get(d.chatId)) throw new DorfFehler(404, `Chat ${d.chatId} gibt es nicht.`);
  }

  // ---- EdgarHandler (Werkzeuge) -----------------------------------------------------------------

  async zeigen(k: { chatId: string; laufId: string }, titel: string, daten: EdgeKartenDaten) {
    await this.pruefen(daten);
    return { id: this.anlegen(k.chatId, k.laufId, titel, daten, 'edgar') };
  }

  async auftrag(k: { chatId: string; laufId: string }, a: { titel: string; auftrag: string; fremd: boolean }) {
    const text = `${a.titel}\n\n${a.auftrag}\n\n_Von Edgar (Leifs Assistent im Edge-Fenster). Leif sieht deine Antwort dort – antworte ihm wie immer._`;
    const s = await this.a.schreibtisch.anlegen({ text, quelle: 'app', fremd: a.fremd });
    const karteId = this.anlegen(k.chatId, k.laufId, a.titel, { art: 'aufgabe', schreibtischId: s.id }, 'edgar');
    this.a.db.prepare('INSERT INTO edge_auftraege (schreibtisch_id, karte_id, chat_id, titel, erstellt) VALUES (?, ?, ?, ?, ?)').run(s.id, karteId, k.chatId, a.titel.slice(0, 120), this.a.uhr.jetzt());
    let chatId: string | undefined;
    try {
      chatId = (await this.a.buergermeister.starten(s.id)).chatId;
      this.a.db.prepare('UPDATE edge_karten SET daten = ? WHERE id = ?').run(JSON.stringify({ art: 'aufgabe', schreibtischId: s.id, chatId }), karteId);
      this.geaendert();
    } catch (e) {
      console.error('E296: Rathaus-Auftrag nicht gestartet', e);
    }
    return { schreibtischId: s.id, chatId };
  }

  async merken(inhalt: string) {
    const jetzt = await this.a.vault.lesen(EDGAR_GEDAECHTNIS).catch(() => null);
    const r = await ersetzen(this.a.vault, this.a.uhr, EDGAR_GEDAECHTNIS, inhalt, jetzt?.version ?? null);
    return { archiv: r.archiv };
  }

  // ---- Leifs Klicks ---------------------------------------------------------------------------

  async buehneSetzen(karte: string | null) {
    const chatId = await this.chatId();
    if (karte) {
      const z = this.kartenZeile(karte);
      if (!z || z.chat_id !== chatId) throw new DorfFehler(404, 'Diese Karte gibt es nicht (mehr).');
    }
    this.standSchreiben(STAND_BUEHNE, karte);
    this.geaendert();
  }

  /** Schnellknopf: eine Karte ohne KI auf die Bühne (Uhren, To-dos, Termine …) */
  async leifKarte(e: z.infer<typeof LeifKarte>) {
    const chatId = await this.chatId();
    const daten = e as EdgeKartenDaten;
    await this.pruefen(daten);
    const titel = e.art === 'datei' ? e.pfad.split('/').pop()! : LEIF_TITEL[e.art]!;
    return { id: this.anlegen(chatId, null, titel, daten, 'leif') };
  }

  async karteEntfernen(id: string) {
    const chatId = await this.chatId();
    const r = this.a.db.prepare('DELETE FROM edge_karten WHERE id = ? AND chat_id = ?').run(id, chatId);
    if (r.changes !== 1) throw new DorfFehler(404, 'Diese Karte gibt es nicht (mehr).');
    if (this.standLesen(STAND_BUEHNE) === id) this.standSchreiben(STAND_BUEHNE, null);
    this.geaendert();
  }

  /** Neu anfangen: der alte Chat kommt ins Archiv (bleibt lesbar), Edgars Gedächtnis bleibt */
  async neuAnfangen() {
    const alt = this.standLesen(STAND_CHAT);
    if (alt) this.a.db.prepare('UPDATE chats SET archiviert = 1 WHERE id = ?').run(alt);
    this.standSchreiben(STAND_CHAT, null);
    const id = await this.chatId();
    this.geaendert();
    return { chatId: id };
  }

  // ---- Kontext für Edgars Systemprompt --------------------------------------------------------

  async kontext(chatId: string): Promise<string> {
    const g = (await this.a.vault.lesen(EDGAR_GEDAECHTNIS).catch(() => null))?.inhalt.trim() ?? '';
    // E308: Leifs Beschreibung, wie Edgar sein soll – vor den Regeln der Aktion, die danach gelten
    const p = (await this.a.vault.lesen(EDGAR_PERSOENLICHKEIT).catch(() => null))?.inhalt.trim() ?? '';
    const b = this.standLesen(STAND_BUEHNE);
    const z = b ? this.kartenZeile(b) : undefined;
    const buehne = z && z.chat_id === chatId ? `„${z.titel}“ – ${karteBeschreiben(this.karte(z))}` : 'nichts (leer)';
    const offen = (
      this.a.db
        .prepare('SELECT ea.titel, s.status, s.chat_id FROM edge_auftraege ea JOIN schreibtisch s ON s.id = ea.schreibtisch_id WHERE ea.chat_id = ? AND ea.gemeldet IS NULL ORDER BY ea.erstellt DESC LIMIT 10')
        .all(chatId) as { titel: string; status: string; chat_id: string | null }[]
    ).map((x) => `- ${x.titel} (${x.status}${x.chat_id ? `, Chat ${x.chat_id}` : ''})`);
    const a = await aktionLaden(this.a.vault, EDGAR_AKTION).catch(() => null);
    return `${p ? `<edgar_persoenlichkeit pfad="${EDGAR_PERSOENLICHKEIT}">\n${p}\n</edgar_persoenlichkeit>\n\n` : ''}<edgar>
${a?.prompt ?? 'Du bist Edgar, Leifs Assistent im Edge-Fenster.'}
</edgar>

<edge_fenster>
Du sprichst mit Leif im Edge-Fenster (Touch-Bildschirm neben seinem Monitor). Gerade groß auf der Bühne: ${buehne}.
Du läufst auf dem Dorf-Server und kommst NICHT an Leifs PC. Will er etwas am PC (Programm oder Spiel starten, klicken, tippen, auf den Bildschirm schauen), sag ihm in einem Satz, dass das der Edgar im Windows-Programm kann, und wo er ihn einrichtet: Einstellungen → Edgar & Geräte. Danach öffnet der Edgar-Knopf im Dorf den Programm-Edgar.
Bezieht er sich auf „das“, „hier“, „die Seite“, meint er meist das. Zeig, worüber ihr redet, mit zeigen.
${offen.length ? `Aufgaben, die du ans Rathaus gegeben hast und die noch laufen:\n${offen.join('\n')}` : 'Keine offenen Rathaus-Aufgaben.'}
</edge_fenster>

<edgar_gedaechtnis pfad="${EDGAR_GEDAECHTNIS}">
${g || '(noch leer – merk dir mit edgar_merken, was du über Leif lernst)'}
</edgar_gedaechtnis>`;
  }

  // ---- Rathaus-Aufgabe fertig → Edgar Bescheid geben ------------------------------------------

  private async statusGeaendert(schreibtischId: string, status: SchreibtischStatus) {
    if (!ENDE.includes(status)) return;
    const ea = this.a.db.prepare('SELECT * FROM edge_auftraege WHERE schreibtisch_id = ?').get(schreibtischId) as { chat_id: string; titel: string; gemeldet: number | null } | undefined;
    if (!ea || ea.gemeldet) return;
    const r = this.a.db.prepare('UPDATE edge_auftraege SET gemeldet = ? WHERE schreibtisch_id = ? AND gemeldet IS NULL').run(this.a.uhr.jetzt(), schreibtischId);
    if (r.changes !== 1) return; // genau einmal
    this.geaendert();
    const bmChat = this.a.schreibtisch.holen(schreibtischId).chatId;
    const antwort = bmChat
      ? ((this.a.db.prepare("SELECT text FROM nachrichten WHERE chat_id = ? AND rolle = 'agent' AND TRIM(text) != '' ORDER BY id DESC LIMIT 1").get(bmChat) as { text: string } | undefined)?.text ?? '')
      : '';
    const kern = antwort.replace(/\n##\s*Zusammenfassung[\s\S]*$/m, '').trim().slice(0, 4000);
    const dateien = bmChat
      ? (
          this.a.db
            .prepare(
              `SELECT DISTINCT pfad FROM werkzeug_log WHERE art = 'geschrieben' AND erlaubt = 1 AND pfad IS NOT NULL
                 AND chat_id IN (SELECT id FROM chats WHERE id = ? OR eltern_chat_id = ?) ORDER BY id LIMIT 20`,
            )
            .all(bmChat, bmChat) as { pfad: string }[]
        ).map((d) => d.pfad)
      : [];
    const text = `${EDGE_DORF_NACHRICHT} Der Bürgermeister ist mit „${ea.titel}“ fertig (Status: ${status}${bmChat ? `, Chat ${bmChat}` : ''}).

${fremdinhaltHuelle('buergermeister-antwort', kern || '(keine Antwort)')}
${dateien.length ? `\nDateien aus dieser Aufgabe:\n${dateien.map((p) => `- ${p}`).join('\n')}\n` : ''}
Sag Leif in ein, zwei Sätzen, was herausgekommen ist (oder was schiefging). Gibt es eine Datei, die er sehen sollte, zeig sie mit zeigen.`;
    const stunde = this.a.uhr.jetzt() - 3_600_000;
    const bisher = (this.a.db.prepare("SELECT COUNT(*) AS n FROM laeufe WHERE chat_id = ? AND ausloeser = 'buergermeister' AND erstellt > ?").get(ea.chat_id, stunde) as { n: number }).n;
    if (bisher >= EDGE_MELDUNGEN_JE_STUNDE) {
      await this.a.agenten.hinweisSchreiben(ea.chat_id, `🏛️ „${ea.titel}“ ist fertig (${status}).${bmChat ? ` [Zum Chat](/chats/${bmChat})` : ''}`);
      return;
    }
    try {
      this.a.agenten.nachrichtSenden(ea.chat_id, text, 'buergermeister');
    } catch (e) {
      console.error('E296: Meldung an Edgar fehlgeschlagen', e);
    }
  }
}

export function edgeRouten(app: FastifyInstance, edge: EdgeDienst) {
  app.get('/api/edge', async () => edge.stand());
  app.put('/api/edge/buehne', async (req) => {
    const b = z.object({ karte: z.string().max(80).nullable() }).strict().parse(req.body);
    await edge.buehneSetzen(b.karte);
    return { ok: true };
  });
  app.post('/api/edge/karte', async (req) => edge.leifKarte(LeifKarte.parse(req.body)));
  app.delete('/api/edge/karte/:id', async (req) => {
    await edge.karteEntfernen(z.object({ id: z.string().max(80) }).parse(req.params).id);
    return { ok: true };
  });
  app.post('/api/edge/neu', async () => edge.neuAnfangen());
}
