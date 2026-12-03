import { z } from 'zod';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { auth, UnauthorizedError } from '@modelcontextprotocol/sdk/client/auth.js';
import { APP_NAME, appWerkzeugName, type AppEinstellung, type AppInfo, type AppTat, type AppWerkzeugInfo } from '@dorf/shared';
import type { DB } from '../db.js';
import type { Uhr } from '../uhr.js';
import type { LiveHub } from '../live.js';
import { DorfFehler } from '../fehler.js';
import { AppOAuth, oauthLesen, oauthSchreiben, STATE_GUELTIG_MS } from './oauth.js';

/**
 * E262 – Fremde Apps über MCP. Das Dorf ist selbst der MCP-Client: Agenten bekommen die Werkzeuge der App als
 * Dorf-Werkzeuge `app_<app>__<werkzeug>`, jeder Aufruf geht durch die WerkzeugKiste (Leine, Log, Fremdinhalt-Hülle).
 * Einstellungen in dorf_stand 'apps', Geheimnisse nur in app_geheimnisse (nie im Vault, Log oder in Antworten).
 */
const SCHLUESSEL = 'apps';
export const APPS_MAX = 20;
export const AUFRUF_MS = 30_000;
export const LISTE_MS = 15_000;
/** so lange gilt die Werkzeugliste einer App, bevor sie neu geholt wird */
export const LISTE_GUELTIG_MS = 10 * 60_000;
export const WERKZEUGE_JE_APP_MAX = 80;
export const BESCHREIBUNG_MAX = 1200;
export const SCHEMA_MAX = 16_000;
/** so viel Text aus einer Antwort geht ans Modell */
export const ANTWORT_MAX = 60_000;

const Einstellung = z.object({
  name: z.string().regex(APP_NAME),
  titel: z.string().min(1).max(60),
  symbol: z.string().min(1).max(8),
  url: z.string().max(500),
  anmeldung: z.enum(['oauth', 'token', 'keine']),
  an: z.boolean(),
  buergermeister: z.boolean(),
  schreiben: z.enum(['direkt', 'freigabe', 'nie']),
  leseHinweiseVertrauen: z.boolean(),
  aus: z.array(z.string().max(200)).max(200),
  erstellt: z.string(),
});

/** https überall; http nur für den eigenen Rechner (Tests, Entwicklung) */
export function adressePruefen(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return 'Keine gültige Adresse.';
  }
  if (u.username || u.password) return 'Zugangsdaten gehören nicht in die Adresse – trag sie als Token ein.';
  if (u.protocol === 'https:') return null;
  if (u.protocol === 'http:' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost')) return null;
  return 'Nur https-Adressen.';
}

export interface AppWerkzeug {
  app: string;
  name: string;
  dorfName: string;
  beschreibung: string;
  schema: Record<string, unknown>;
  lesend: boolean;
}

interface RohWerkzeug {
  name: string;
  description?: string;
  inputSchema: Record<string, unknown>;
  annotations?: { readOnlyHint?: boolean; title?: string };
}

/** Werkzeuge einer App prüfen und benennen: Schema muss ein Objekt sein, Größen begrenzt, Namen eindeutig */
export function werkzeugeAufbereiten(app: AppEinstellung, roh: RohWerkzeug[]): { werkzeuge: AppWerkzeug[]; verworfen: string[] } {
  const werkzeuge: AppWerkzeug[] = [];
  const verworfen: string[] = [];
  const vergeben = new Set<string>();
  for (const t of roh.slice(0, WERKZEUGE_JE_APP_MAX)) {
    if (typeof t?.name !== 'string' || !t.name || t.name.length > 200) {
      verworfen.push(String(t?.name ?? '?').slice(0, 60));
      continue;
    }
    const schema = t.inputSchema && typeof t.inputSchema === 'object' && t.inputSchema.type === 'object' ? t.inputSchema : null;
    if (!schema || JSON.stringify(schema).length > SCHEMA_MAX) {
      verworfen.push(t.name);
      continue;
    }
    let dorfName = appWerkzeugName(app.name, t.name);
    for (let i = 2; vergeben.has(dorfName); i++) dorfName = `${appWerkzeugName(app.name, t.name).slice(0, 60)}_${i}`;
    vergeben.add(dorfName);
    werkzeuge.push({
      app: app.name,
      name: t.name,
      dorfName,
      beschreibung: `[${app.titel}] ${(t.description ?? t.annotations?.title ?? '').replace(/\s+/g, ' ').trim()}`.slice(0, BESCHREIBUNG_MAX),
      schema: { ...schema, type: 'object', properties: (schema.properties as Record<string, unknown>) ?? {} },
      lesend: app.leseHinweiseVertrauen && t.annotations?.readOnlyHint === true,
    });
  }
  if (roh.length > WERKZEUGE_JE_APP_MAX) verworfen.push(`… ${roh.length - WERKZEUGE_JE_APP_MAX} weitere (Obergrenze ${WERKZEUGE_JE_APP_MAX})`);
  return { werkzeuge, verworfen };
}

/** Antwort eines MCP-Werkzeugs → Text (Textteile, strukturierte Daten, Hinweise auf Bilder/Ressourcen), begrenzt */
export function antwortText(r: unknown): { text: string; fehler: boolean } {
  const o = (r ?? {}) as { content?: unknown[]; structuredContent?: unknown; isError?: boolean; toolResult?: unknown };
  const teile: string[] = [];
  for (const c of Array.isArray(o.content) ? o.content : []) {
    const x = c as { type?: string; text?: string; resource?: { uri?: string; text?: string }; uri?: string; name?: string; mimeType?: string };
    if (x.type === 'text' && typeof x.text === 'string') teile.push(x.text);
    else if (x.type === 'resource' && x.resource) teile.push(x.resource.text ?? `(Ressource ${x.resource.uri ?? ''})`);
    else if (x.type === 'resource_link') teile.push(`(Link: ${x.name ?? ''} ${x.uri ?? ''})`);
    else if (x.type) teile.push(`(${x.type}${x.mimeType ? `, ${x.mimeType}` : ''} – nicht übernommen)`);
  }
  if (!teile.length && o.structuredContent !== undefined) teile.push(JSON.stringify(o.structuredContent, null, 1));
  if (!teile.length && o.toolResult !== undefined) teile.push(JSON.stringify(o.toolResult, null, 1));
  let text = teile.join('\n\n').trim() || '(leere Antwort)';
  if (text.length > ANTWORT_MAX) text = `${text.slice(0, ANTWORT_MAX)}\n… (gekürzt, ${text.length} Zeichen)`;
  return { text, fehler: !!o.isError };
}

export class AppDienst {
  private listen = new Map<string, { zeit: number; werkzeuge: AppWerkzeug[]; verworfen: string[] }>();
  private fehler = new Map<string, string>();
  /** für Tests: eigenes fetch (Nachbau-Server) */
  fetchFn?: typeof fetch;

  constructor(
    private o: { db: DB; uhr: Uhr; hub?: LiveHub; rueckleitung: string },
  ) {}

  get rueckleitung() {
    return this.o.rueckleitung;
  }

  // ---- Einstellungen ----
  liste(): AppEinstellung[] {
    const z2 = this.o.db.prepare('SELECT wert FROM dorf_stand WHERE schluessel = ?').get(SCHLUESSEL) as { wert: string } | undefined;
    if (!z2) return [];
    try {
      const r = z.array(Einstellung).safeParse(JSON.parse(z2.wert));
      return r.success ? r.data : [];
    } catch {
      return [];
    }
  }

  einstellung(name: string): AppEinstellung | undefined {
    return this.liste().find((a) => a.name === name);
  }

  private speichern(l: AppEinstellung[]) {
    this.o.db.prepare('INSERT OR REPLACE INTO dorf_stand (schluessel, wert) VALUES (?, ?)').run(SCHLUESSEL, JSON.stringify(l));
    this.o.hub?.senden({ typ: 'apps.geaendert' });
  }

  anlegen(e: { name: string; titel: string; symbol: string; url: string; anmeldung: AppEinstellung['anmeldung']; token?: string }): AppEinstellung {
    if (!APP_NAME.test(e.name)) throw new DorfFehler(400, 'Name: Kleinbuchstaben, Ziffern und Bindestrich (z. B. „notion“).');
    const f = adressePruefen(e.url);
    if (f) throw new DorfFehler(400, f);
    const l = this.liste();
    if (l.some((a) => a.name === e.name)) throw new DorfFehler(409, `Eine App „${e.name}“ gibt es schon.`);
    if (l.length >= APPS_MAX) throw new DorfFehler(400, `Höchstens ${APPS_MAX} Apps.`);
    const neu: AppEinstellung = {
      name: e.name,
      titel: e.titel.trim().slice(0, 60) || e.name,
      symbol: e.symbol.slice(0, 8) || '🔌',
      url: e.url,
      anmeldung: e.anmeldung,
      // E262: Leifs Entscheidung – Schreiben direkt; Notschalter je App; Bürgermeister bekommt sie
      an: true,
      buergermeister: true,
      schreiben: 'direkt',
      leseHinweiseVertrauen: true,
      aus: [],
      erstellt: new Date(this.o.uhr.jetzt()).toISOString(),
    };
    this.o.db.prepare('DELETE FROM app_geheimnisse WHERE name = ?').run(e.name);
    if (e.token) this.tokenSetzen(e.name, e.token);
    this.speichern([...l, neu]);
    return neu;
  }

  aendern(name: string, p: Partial<Pick<AppEinstellung, 'titel' | 'symbol' | 'url' | 'an' | 'buergermeister' | 'schreiben' | 'leseHinweiseVertrauen' | 'aus'>>): AppEinstellung {
    const l = this.liste();
    const i = l.findIndex((a) => a.name === name);
    if (i < 0) throw new DorfFehler(404, 'App nicht gefunden.');
    if (p.url !== undefined) {
      const f = adressePruefen(p.url);
      if (f) throw new DorfFehler(400, f);
    }
    const alt = l[i]!;
    const neu = Einstellung.parse({ ...alt, ...p });
    l[i] = neu;
    // Adresse oder Vertrauen geändert → Werkzeugliste neu holen; neue Adresse → alte Anmeldung gilt nicht mehr
    if (p.url !== undefined || p.leseHinweiseVertrauen !== undefined) this.listen.delete(name);
    if (p.url !== undefined && p.url !== alt.url) oauthSchreiben(this.o.db, name, () => ({}));
    this.speichern(l);
    return neu;
  }

  entfernen(name: string) {
    this.o.db.prepare('DELETE FROM app_geheimnisse WHERE name = ?').run(name);
    this.listen.delete(name);
    this.fehler.delete(name);
    this.speichern(this.liste().filter((a) => a.name !== name));
  }

  tokenSetzen(name: string, token: string) {
    const t = token.trim();
    if (!t || t.length > 4000 || /\s/.test(t)) throw new DorfFehler(400, 'Token ungültig.');
    this.o.db.prepare('INSERT INTO app_geheimnisse (name, token) VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET token = excluded.token').run(name, t);
    this.listen.delete(name);
    this.fehler.delete(name);
    this.o.hub?.senden({ typ: 'apps.geaendert' });
  }

  abmelden(name: string) {
    this.o.db.prepare('DELETE FROM app_geheimnisse WHERE name = ?').run(name);
    this.listen.delete(name);
    this.o.hub?.senden({ typ: 'apps.geaendert' });
  }

  private token(name: string): string | null {
    return (this.o.db.prepare('SELECT token FROM app_geheimnisse WHERE name = ?').get(name) as { token: string | null } | undefined)?.token ?? null;
  }

  verbunden(a: AppEinstellung): boolean {
    if (a.anmeldung === 'keine') return true;
    if (a.anmeldung === 'token') return !!this.token(a.name);
    return !!oauthLesen(this.o.db, a.name).tokens?.access_token;
  }

  // ---- OAuth ----
  /** Anmeldung beginnen: gibt die Adresse beim Anbieter zurück (oder null, wenn schon angemeldet) */
  async anmelden(name: string): Promise<{ url: string | null }> {
    const a = this.einstellung(name);
    if (!a) throw new DorfFehler(404, 'App nicht gefunden.');
    if (a.anmeldung !== 'oauth') throw new DorfFehler(400, 'Diese App meldet sich mit einem Token an.');
    // frisch anfangen (alte Tokens weg, Client-Registrierung behalten – erneutes Registrieren ließe frühere Zugänge verwaist)
    oauthSchreiben(this.o.db, name, (s) => ({ client: s.client }));
    const p = new AppOAuth(this.o.db, this.o.uhr, name, this.o.rueckleitung);
    try {
      const r = await auth(p, { serverUrl: a.url, ...(this.fetchFn ? { fetchFn: this.fetchFn } : {}) });
      if (r === 'AUTHORIZED') return { url: null };
    } catch (e) {
      throw new DorfFehler(502, `Anmeldung bei ${a.titel} nicht möglich: ${(e as Error).message}`.slice(0, 400));
    }
    if (!p.anmeldeUrl) throw new DorfFehler(502, `${a.titel} hat keine Anmelde-Adresse genannt.`);
    return { url: p.anmeldeUrl.toString() };
  }

  /** Rückleitung vom Anbieter: state → App, Code gegen Token tauschen */
  async rueckleitungVerarbeiten(code: string, state: string): Promise<AppEinstellung> {
    const jetzt = this.o.uhr.jetzt();
    const a = this.liste().find((x) => {
      const s = oauthLesen(this.o.db, x.name).state;
      return x.anmeldung === 'oauth' && s && s.wert === state && jetzt - s.zeit < STATE_GUELTIG_MS;
    });
    if (!a) throw new DorfFehler(400, 'Anmeldung unbekannt oder abgelaufen – bitte noch einmal „Anmelden“ tippen.');
    oauthSchreiben(this.o.db, a.name, (s) => ({ ...s, state: undefined })); // genau einmal
    const p = new AppOAuth(this.o.db, this.o.uhr, a.name, this.o.rueckleitung);
    const r = await auth(p, { serverUrl: a.url, authorizationCode: code, ...(this.fetchFn ? { fetchFn: this.fetchFn } : {}) });
    if (r !== 'AUTHORIZED') throw new DorfFehler(502, 'Anmeldung nicht abgeschlossen.');
    this.listen.delete(a.name);
    this.fehler.delete(a.name);
    this.o.hub?.senden({ typ: 'apps.geaendert' });
    return a;
  }

  // ---- Verbindung ----
  private async verbinden(a: AppEinstellung): Promise<Client> {
    const token = a.anmeldung === 'token' ? this.token(a.name) : null;
    if (a.anmeldung === 'token' && !token) throw new Error('Kein Token eingetragen.');
    const authProvider = a.anmeldung === 'oauth' ? new AppOAuth(this.o.db, this.o.uhr, a.name, this.o.rueckleitung) : undefined;
    const transport = new StreamableHTTPClientTransport(new URL(a.url), {
      ...(authProvider ? { authProvider } : {}),
      ...(token ? { requestInit: { headers: { Authorization: `Bearer ${token}` } } } : {}),
      ...(this.fetchFn ? { fetch: this.fetchFn } : {}),
    });
    const client = new Client({ name: 'agentendorf', version: '1.0.0' });
    try {
      await client.connect(transport, { timeout: LISTE_MS });
    } catch (e) {
      await client.close().catch(() => undefined);
      throw e instanceof UnauthorizedError ? new Error('Anmeldung abgelaufen oder abgelehnt – bitte neu anmelden.') : e;
    }
    return client;
  }

  /** Werkzeugliste einer App (zwischengespeichert, `frisch` holt neu) */
  async werkzeuge(name: string, frisch = false): Promise<{ werkzeuge: AppWerkzeug[]; verworfen: string[] }> {
    const a = this.einstellung(name);
    if (!a) throw new DorfFehler(404, 'App nicht gefunden.');
    const alt = this.listen.get(name);
    if (!frisch && alt && this.o.uhr.jetzt() - alt.zeit < LISTE_GUELTIG_MS) return alt;
    const client = await this.verbinden(a).catch((e: Error) => {
      this.fehler.set(name, e.message.slice(0, 300));
      throw e;
    });
    try {
      const roh: RohWerkzeug[] = [];
      let cursor: string | undefined;
      for (let seite = 0; seite < 5; seite++) {
        const r = await client.listTools(cursor ? { cursor } : {}, { timeout: LISTE_MS });
        roh.push(...(r.tools as RohWerkzeug[]));
        cursor = r.nextCursor;
        if (!cursor || roh.length > WERKZEUGE_JE_APP_MAX) break;
      }
      const auf = werkzeugeAufbereiten(a, roh);
      this.listen.set(name, { zeit: this.o.uhr.jetzt(), ...auf });
      this.fehler.delete(name);
      return auf;
    } catch (e) {
      this.fehler.set(name, (e as Error).message.slice(0, 300));
      throw e;
    } finally {
      await client.close().catch(() => undefined);
    }
  }

  /** Ein Werkzeug der App aufrufen (die Leine sitzt in der WerkzeugKiste) */
  async aufrufen(name: string, werkzeug: string, eingabe: Record<string, unknown>): Promise<{ text: string; fehler: boolean }> {
    const a = this.einstellung(name);
    if (!a) throw new DorfFehler(404, 'App nicht gefunden.');
    if (!a.an) throw new DorfFehler(403, `${a.titel} ist ausgeschaltet (Notschalter).`);
    const client = await this.verbinden(a);
    try {
      const r = await client.callTool({ name: werkzeug, arguments: eingabe }, undefined, { timeout: AUFRUF_MS });
      return antwortText(r);
    } finally {
      await client.close().catch(() => undefined);
    }
  }

  /**
   * Werkzeuge für einen Lauf: alle eingeschalteten, verbundenen Apps aus `namen`; schreibende fallen weg, wenn die App
   * „nie schreiben“ hat; einzeln abgeschaltete fallen weg. Eine App, die nicht antwortet, fehlt nur in diesem Lauf.
   */
  async fuerLauf(namen: string[]): Promise<{ werkzeuge: AppWerkzeug[]; hinweise: string[] }> {
    const werkzeuge: AppWerkzeug[] = [];
    const hinweise: string[] = [];
    for (const n of [...new Set(namen)]) {
      const a = this.einstellung(n);
      if (!a || !a.an) continue;
      if (!this.verbunden(a)) {
        hinweise.push(`${a.titel}: nicht angemeldet`);
        continue;
      }
      try {
        const l = await this.werkzeuge(n);
        werkzeuge.push(...l.werkzeuge.filter((w) => !a.aus.includes(w.name) && (w.lesend || a.schreiben !== 'nie')));
      } catch (e) {
        hinweise.push(`${a.titel}: ${(e as Error).message.slice(0, 160)}`);
      }
    }
    return { werkzeuge, hinweise };
  }

  /** Apps, die der Bürgermeister immer hat (nur angemeldete – sonst stünde in jedem seiner Chats ein Hinweis) */
  buergermeisterApps(): string[] {
    return this.liste()
      .filter((a) => a.an && a.buergermeister && this.verbunden(a))
      .map((a) => a.name);
  }

  // ---- Taten (schreibende Aufrufe) ----
  tatMerken(t: { app: string; werkzeug: string; gebaeude: string; chatId?: string; laufId?: string; eingabe: unknown; ergebnis: string; ok: boolean; weg: 'direkt' | 'freigabe' }) {
    this.o.db
      .prepare('INSERT INTO app_taten (zeit, app, werkzeug, gebaeude, chat_id, lauf_id, eingabe, ergebnis, ok, weg) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(
        this.o.uhr.jetzt(),
        t.app,
        t.werkzeug,
        t.gebaeude,
        t.chatId ?? null,
        t.laufId ?? null,
        JSON.stringify(t.eingabe ?? {}).slice(0, 2000),
        t.ergebnis.slice(0, 1000),
        t.ok ? 1 : 0,
        t.weg,
      );
    this.o.hub?.senden({ typ: 'apps.geaendert' });
  }

  taten(f: { seit?: number; bis?: number; anzahl?: number } = {}): AppTat[] {
    return (
      this.o.db
        .prepare('SELECT * FROM app_taten WHERE zeit >= ? AND zeit < ? ORDER BY id DESC LIMIT ?')
        .all(f.seit ?? 0, f.bis ?? Number.MAX_SAFE_INTEGER, Math.min(500, f.anzahl ?? 200)) as {
        id: number;
        zeit: number;
        app: string;
        werkzeug: string;
        gebaeude: string;
        chat_id: string | null;
        eingabe: string;
        ergebnis: string;
        ok: number;
        weg: 'direkt' | 'freigabe';
      }[]
    ).map((t) => ({
      id: t.id,
      zeit: new Date(t.zeit).toISOString(),
      app: t.app,
      werkzeug: t.werkzeug,
      gebaeude: t.gebaeude,
      ...(t.chat_id ? { chatId: t.chat_id } : {}),
      eingabe: t.eingabe,
      ergebnis: t.ergebnis,
      ok: !!t.ok,
      weg: t.weg,
    }));
  }

  /** Morgenzeitung: was Agenten in den letzten 24 h in Leifs Apps geschrieben haben, je App gezählt */
  zeitungsZeilen(): string[] {
    const t = this.taten({ seit: this.o.uhr.jetzt() - 86_400_000, anzahl: 500 });
    const je = new Map<string, AppTat[]>();
    for (const x of t) je.set(x.app, [...(je.get(x.app) ?? []), x]);
    return [...je.entries()].map(([app, l]) => {
      const e = this.einstellung(app);
      const werk = new Map<string, number>();
      for (const x of l) werk.set(x.werkzeug, (werk.get(x.werkzeug) ?? 0) + 1);
      const fehl = l.filter((x) => !x.ok).length;
      return `${e?.symbol ?? '🔌'} ${e?.titel ?? app}: ${l.length} ${l.length === 1 ? 'Aktion' : 'Aktionen'} (${[...werk.entries()].map(([w, n]) => (n > 1 ? `${w} ×${n}` : w)).join(', ')})${fehl ? ` – ${fehl} fehlgeschlagen` : ''}`;
    });
  }

  /** Übersicht für die App – nie Geheimnisse */
  async infos(mitWerkzeugen = false): Promise<AppInfo[]> {
    const tag = this.o.uhr.jetzt() - 86_400_000;
    const zaehler = new Map(
      (this.o.db.prepare('SELECT app, COUNT(*) AS n FROM app_taten WHERE zeit >= ? GROUP BY app').all(tag) as { app: string; n: number }[]).map((x) => [x.app, x.n]),
    );
    const aus: AppInfo[] = [];
    for (const a of this.liste()) {
      const verbunden = this.verbunden(a);
      const ablauf = a.anmeldung === 'oauth' ? oauthLesen(this.o.db, a.name).ablauf : undefined;
      let werkzeuge: AppWerkzeugInfo[] | undefined;
      if (mitWerkzeugen && verbunden) {
        const l = await this.werkzeuge(a.name).catch(() => null);
        if (l) werkzeuge = l.werkzeuge.map((w) => ({ name: w.name, dorfName: w.dorfName, beschreibung: w.beschreibung.replace(/^\[[^\]]*\]\s*/, ''), lesend: w.lesend, aus: a.aus.includes(w.name) }));
      } else {
        const l = this.listen.get(a.name);
        if (l) werkzeuge = l.werkzeuge.map((w) => ({ name: w.name, dorfName: w.dorfName, beschreibung: w.beschreibung.replace(/^\[[^\]]*\]\s*/, ''), lesend: w.lesend, aus: a.aus.includes(w.name) }));
      }
      const fehler = this.fehler.get(a.name);
      aus.push({
        ...a,
        verbunden,
        ...(ablauf ? { tokenAblauf: new Date(ablauf).toISOString() } : {}),
        ...(fehler ? { fehler } : {}),
        ...(werkzeuge ? { werkzeuge } : {}),
        tatenHeute: zaehler.get(a.name) ?? 0,
      });
    }
    return aus;
  }
}
