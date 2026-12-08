import { DorfFehler } from '../fehler.js';

/**
 * E275: Klient für den Renderer (eigener Container `renderer`, gleiches Image wie der Moodle-Browser, RENDER_MODUS=allgemein).
 * Er rendert öffentliche Seiten samt JavaScript – nur lesen, keine Formulare, keine Logins, nur öffentliche Adressen
 * (Netzsperre im Container). Das Dorf gibt nur die Adresse und Klick-Selektoren weiter.
 */
export interface RenderErgebnis {
  url: string;
  titel: string;
  text: string;
  textLaenge: number;
  antworten: { schluessel: string; url: string; typ: string; status: number; groesse: number }[];
  eingebettet: { schluessel: string; id: string | null; typ: string; groesse: number }[];
  blockiert: string[];
  hinweise: string[];
  abholung: string;
}

export interface RendererKlient {
  rendern(a: { url: string; warten_auf?: string; klicken?: string[]; scrollen?: boolean }): Promise<RenderErgebnis>;
  inhalt(abholung: string, schluessel: string): Promise<{ typ: string; daten: Buffer }>;
}

export function rendererKlient(url: string, geheimnis: string): RendererKlient {
  const basis = url.replace(/\/$/, '');
  async function post<T>(weg: string, daten: Record<string, unknown>, zeitMs: number): Promise<T> {
    let r: Response;
    try {
      r = await fetch(`${basis}${weg}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${geheimnis}` },
        body: JSON.stringify(daten),
        signal: AbortSignal.timeout(zeitMs),
      });
    } catch (e) {
      throw new DorfFehler(503, `Renderer nicht erreichbar (${(e as Error).message}). Auf dem Server: dorf status`);
    }
    if (r.status === 401) throw new DorfFehler(503, 'Renderer lehnt ab (Geheimnis passt nicht) – dorf deploy legt es neu an.');
    const j = (await r.json().catch(() => ({}))) as T & { ok?: boolean; fehler?: string };
    if (!r.ok || j.ok === false) throw new DorfFehler(400, j.fehler ?? `Renderer: HTTP ${r.status}`);
    return j;
  }
  return {
    rendern: (a) => post('/rendern', a, 90_000),
    async inhalt(abholung, schluessel) {
      const r = await post<{ typ: string; daten: string }>('/rendern/inhalt', { abholung, schluessel }, 60_000);
      return { typ: r.typ, daten: Buffer.from(r.daten, 'base64') };
    },
  };
}
