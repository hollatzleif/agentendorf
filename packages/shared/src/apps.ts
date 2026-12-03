// E262: Fremde Apps über MCP (Model Context Protocol) – das Dorf ist selbst der MCP-Client und reicht die Werkzeuge der
// App an seine Agenten weiter (mit Leine, Log und Fremdinhalt-Hülle). Geheimnisse (Tokens) erreichen die App nie.

export type AppAnmeldung = 'oauth' | 'token' | 'keine';
/** Was Agenten mit schreibenden Werkzeugen der App dürfen: direkt (Leifs Standard), nur nach Freigabe, gar nicht */
export type AppSchreiben = 'direkt' | 'freigabe' | 'nie';

export interface AppVorlage {
  id: string;
  titel: string;
  symbol: string;
  url: string;
  anmeldung: AppAnmeldung;
  /** kurzer Hinweis zur Anmeldung (z. B. wo der Token herkommt) */
  hinweis: string;
  /** offizielle Doku des Anbieters, aus der die Adresse stammt */
  doku: string;
  /** Platzhalter in der Adresse, den Leif selbst ausfüllt (z. B. Zapier: eigene Server-Adresse) */
  eigeneAdresse?: true;
}

export interface AppEinstellung {
  /** Kurzname: Kleinbuchstaben/Ziffern/Bindestrich – Werkzeuge heißen app_<name>__<werkzeug> */
  name: string;
  titel: string;
  symbol: string;
  url: string;
  anmeldung: AppAnmeldung;
  /** Notschalter: aus = keine Werkzeuge, laufende Aufrufe werden abgewiesen */
  an: boolean;
  /** Der Bürgermeister hat die Werkzeuge immer (sonst nur Aktionen mit `werkzeuge: [app:<name>]`) */
  buergermeister: boolean;
  schreiben: AppSchreiben;
  /** Die App kennzeichnet lesende Werkzeuge (readOnlyHint) – nur wenn Leif dem traut, gelten sie als lesend */
  leseHinweiseVertrauen: boolean;
  /** einzeln abgeschaltete Werkzeuge (Originalnamen) */
  aus: string[];
  erstellt: string;
}

export interface AppWerkzeugInfo {
  /** Name in der App */
  name: string;
  /** Name im Dorf (app_<app>__<werkzeug>) */
  dorfName: string;
  beschreibung: string;
  lesend: boolean;
  aus: boolean;
}

export interface AppInfo extends AppEinstellung {
  verbunden: boolean;
  /** Token läuft ab (OAuth) – ISO */
  tokenAblauf?: string;
  fehler?: string;
  werkzeuge?: AppWerkzeugInfo[];
  /** schreibende Aufrufe der letzten 24 h */
  tatenHeute: number;
}

/** Eine schreibende Aktion eines Agenten in einer App (Rathaus → Apps, Morgenzeitung) */
export interface AppTat {
  id: number;
  zeit: string;
  app: string;
  werkzeug: string;
  gebaeude: string;
  chatId?: string;
  eingabe: string;
  ergebnis: string;
  ok: boolean;
  weg: 'direkt' | 'freigabe';
}

export const APP_NAME = /^[a-z][a-z0-9-]{0,23}$/;

/** Name eines Werkzeugs im Dorf: app_<app>__<werkzeug>, nur [a-zA-Z0-9_-], höchstens 64 Zeichen (Grenze der Claude-API) */
export function appWerkzeugName(app: string, werkzeug: string): string {
  const w = werkzeug.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `app_${app.replace(/-/g, '_')}__${w}`.slice(0, 64);
}

/**
 * Geprüfte Vorlagen (E262). Adressen nur aus der offiziellen Doku des Anbieters – „nichts erfinden“.
 * Was hier fehlt, trägt Leif mit eigener Adresse ein.
 */
export const APP_KATALOG: AppVorlage[] = [
  {
    id: 'notion',
    titel: 'Notion',
    symbol: '📓',
    url: 'https://mcp.notion.com/mcp',
    anmeldung: 'oauth',
    hinweis: 'Anmelden mit deinem Notion-Konto (OAuth). Die Agenten sehen nur, was du Notion dabei freigibst.',
    doku: 'https://developers.notion.com/docs/get-started-with-mcp',
  },
  {
    id: 'todoist',
    titel: 'Todoist',
    symbol: '✅',
    url: 'https://ai.todoist.net/mcp',
    anmeldung: 'oauth',
    hinweis: 'Anmelden mit deinem Todoist-Konto (OAuth).',
    doku: 'https://developer.todoist.com/api/v1/todoist-mcp.md',
  },
  {
    id: 'github',
    titel: 'GitHub',
    symbol: '🐙',
    url: 'https://api.githubcopilot.com/mcp/',
    anmeldung: 'token',
    hinweis:
      'Persönlicher Zugriffstoken (GitHub → Settings → Developer settings → Personal access tokens), möglichst „fine-grained“ und nur für die nötigen Repos. Nur lesen: Adresse auf …/mcp/readonly ändern.',
    doku: 'https://github.com/github/github-mcp-server/blob/main/docs/remote-server.md',
  },
  {
    id: 'zapier',
    titel: 'Zapier',
    symbol: '⚡',
    url: 'https://mcp.zapier.com/api/v1/connect',
    anmeldung: 'token',
    hinweis:
      'Auf mcp.zapier.com einen Server anlegen, als Client „Other“ wählen und den Verbindungs-Token kopieren (wird nur einmal gezeigt). Welche Apps und Aktionen die Agenten nutzen können, stellst du dort ein.',
    doku: 'https://docs.zapier.com/mcp/get-started/authentication',
  },
];
