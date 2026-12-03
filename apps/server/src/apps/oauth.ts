import crypto from 'node:crypto';
import type { OAuthClientProvider } from '@modelcontextprotocol/sdk/client/auth.js';
import type { OAuthClientInformationMixed, OAuthClientMetadata, OAuthTokens } from '@modelcontextprotocol/sdk/shared/auth.js';
import type { DB } from '../db.js';
import type { Uhr } from '../uhr.js';

/**
 * E262: OAuth-Stand einer App (MCP-Standard: OAuth 2.1 mit PKCE und dynamischer Client-Registrierung) – liegt nur in
 * app_geheimnisse.oauth_json. Den Ablauf (Entdeckung, Registrierung, Code-Tausch, Erneuern) macht das offizielle SDK;
 * dieser Anbieter speichert nur und merkt sich die Anmelde-Adresse, statt den Browser selbst umzuleiten.
 */
export interface OAuthStand {
  client?: OAuthClientInformationMixed;
  tokens?: OAuthTokens;
  /** Ablauf des Zugriffstokens (ms), aus expires_in beim Speichern */
  ablauf?: number;
  verifier?: string;
  /** offene Anmeldung: state → Zeitpunkt (eine Anmeldung gilt 15 min) */
  state?: { wert: string; zeit: number };
}

export const STATE_GUELTIG_MS = 15 * 60_000;

export function oauthLesen(db: DB, name: string): OAuthStand {
  const z = db.prepare('SELECT oauth_json FROM app_geheimnisse WHERE name = ?').get(name) as { oauth_json: string } | undefined;
  try {
    return z ? (JSON.parse(z.oauth_json) as OAuthStand) : {};
  } catch {
    return {};
  }
}

export function oauthSchreiben(db: DB, name: string, f: (s: OAuthStand) => OAuthStand) {
  const neu = f(oauthLesen(db, name));
  db.prepare("INSERT INTO app_geheimnisse (name, token, oauth_json) VALUES (?, NULL, ?) ON CONFLICT(name) DO UPDATE SET oauth_json = excluded.oauth_json").run(
    name,
    JSON.stringify(neu),
  );
}

export class AppOAuth implements OAuthClientProvider {
  /** gesetzt, wenn das SDK zur Anmeldung beim Anbieter schicken will */
  anmeldeUrl: URL | null = null;

  constructor(
    private db: DB,
    private uhr: Uhr,
    private name: string,
    private rueckleitung: string,
  ) {}

  get redirectUrl() {
    return this.rueckleitung;
  }

  get clientMetadata(): OAuthClientMetadata {
    return {
      client_name: 'Agentendorf',
      redirect_uris: [this.rueckleitung],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    };
  }

  state() {
    const wert = crypto.randomBytes(24).toString('base64url');
    oauthSchreiben(this.db, this.name, (s) => ({ ...s, state: { wert, zeit: this.uhr.jetzt() } }));
    return wert;
  }

  clientInformation() {
    return oauthLesen(this.db, this.name).client;
  }

  saveClientInformation(client: OAuthClientInformationMixed) {
    oauthSchreiben(this.db, this.name, (s) => ({ ...s, client }));
  }

  tokens() {
    return oauthLesen(this.db, this.name).tokens;
  }

  saveTokens(tokens: OAuthTokens) {
    const ablauf = typeof tokens.expires_in === 'number' ? this.uhr.jetzt() + tokens.expires_in * 1000 : undefined;
    oauthSchreiben(this.db, this.name, (s) => {
      const { state: _s, verifier: _v, ...rest } = s;
      // manche Anbieter schicken beim Erneuern keinen neuen Refresh-Token – den alten behalten
      const refresh = tokens.refresh_token ?? s.tokens?.refresh_token;
      return { ...rest, tokens: { ...tokens, ...(refresh ? { refresh_token: refresh } : {}) }, ...(ablauf ? { ablauf } : {}) };
    });
  }

  redirectToAuthorization(url: URL) {
    this.anmeldeUrl = url;
  }

  saveCodeVerifier(verifier: string) {
    oauthSchreiben(this.db, this.name, (s) => ({ ...s, verifier }));
  }

  codeVerifier() {
    const v = oauthLesen(this.db, this.name).verifier;
    if (!v) throw new Error('Keine offene Anmeldung (Code-Verifier fehlt).');
    return v;
  }

  invalidateCredentials(scope: 'all' | 'client' | 'tokens' | 'verifier' | 'discovery') {
    oauthSchreiben(this.db, this.name, (s) => {
      if (scope === 'all') return {};
      if (scope === 'client') return { ...s, client: undefined };
      if (scope === 'tokens') return { ...s, tokens: undefined, ablauf: undefined };
      if (scope === 'verifier') return { ...s, verifier: undefined };
      return s;
    });
  }
}
