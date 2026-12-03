import crypto from 'node:crypto';
import { z } from 'zod';
import type { FreigabeInfo, FreigabeStatus } from '@dorf/shared';
import type { DB } from '../db.js';
import type { Uhr } from '../uhr.js';
import type { VaultDienst } from '../vault/dienst.js';
import { normalisieren } from '../vault/pfade.js';
import { DorfFehler } from '../fehler.js';

/**
 * Freigaben: Alles mit Außenwirkung oder ohne Rückweg beantragt ein Agent nur (seit E185 nur noch das – was sich
 * zurückholen lässt, tut er direkt, siehe rueckgaengig.ts).
 * Ausgeführt wird erst nach Leifs Klick – vom Dorf selbst, nie vom Agenten.
 * Jede Freigabe kann genau einmal entschieden werden.
 */

export const FREIGABE_ARTEN = {
  datei_loeschen: z.object({ pfad: z.string().min(1) }),
  datei_ueberschreiben: z.object({ pfad: z.string().min(1), inhalt: z.string() }),
  sonstiges: z.object({ beschreibung: z.string().min(1) }),
  lauf_starten: z.object({ laufId: z.string() }),
  // Inhalt enthält zusätzlich den ganzen Plan (für Anzeige in App und Telegram)
  plan_ausfuehren: z.object({ planId: z.string() }).passthrough(),
  // Skill-Vorschlag des Bürgermeisters: der fertige Entwurf (wird beim Ausführen erneut geprüft)
  aktion_anlegen: z.object({ pfad: z.string(), markdown: z.string(), entwurf: z.unknown(), ersetzen: z.boolean().optional() }),
  // Neue personality.md des Bürgermeisters (E61): wird nur geschrieben, wenn die Datei noch der Fassung beim Vorschlag entspricht
  persoenlichkeit_aendern: z.object({ pfad: z.string(), inhalt: z.string(), basisVersion: z.string().nullable() }),
  // E183: Termin-Vorschlag eines Agenten – seit E185 tragen Agenten direkt ein (termin_anlegen); die Art bleibt für alte, noch offene Anträge
  termin_anlegen: z.object({ titel: z.string().min(1), ganztags: z.boolean(), start: z.string(), ende: z.string(), ort: z.string().optional(), beschreibung: z.string() }),
  // E185: Termine mit Gästen ändern/löschen – die einzigen Termin-Freigaben (eigene Termine trägt der Agent direkt ein)
  termin_aendern: z.object({ kalenderId: z.string(), id: z.string(), eingabe: z.object({ kalenderId: z.string(), titel: z.string(), ganztags: z.boolean(), start: z.string(), ende: z.string() }), beschreibung: z.string() }),
  termin_loeschen: z.object({ kalenderId: z.string(), id: z.string(), beschreibung: z.string() }),
  // E262: schreibender Aufruf in einer fremden App, deren Einstellung „mit Freigabe“ ist
  app_aufruf: z.object({ app: z.string(), werkzeug: z.string(), eingabe: z.record(z.string(), z.unknown()), beschreibung: z.string(), gebaeude: z.string().optional(), chatId: z.string().optional() }),
} as const;
export type FreigabeArt = keyof typeof FREIGABE_ARTEN;
/**
 * Arten, die ein Agent selbst beantragen darf. „sonstiges“ gibt es seit E185 nicht mehr (der Ausführer tat nichts –
 * was Leif selbst tun muss, wird ein To-do); alte Einträge bleiben lesbar.
 */
export const AGENTEN_ARTEN = ['datei_loeschen', 'datei_ueberschreiben'] as const;

type Ausfuehrer = (inhalt: never) => Promise<string>;

interface Zeile {
  id: string;
  lauf_id: string | null;
  chat_id: string | null;
  gebaeude: string;
  art: string;
  titel: string;
  begruendung: string;
  inhalt_json: string;
  status: FreigabeStatus;
  erstellt: number;
  entschieden: number | null;
  ergebnis: string | null;
  vault_pfad: string | null;
  entschieden_von: string | null;
  grund: string | null;
}

function info(z: Zeile): FreigabeInfo {
  return {
    id: z.id,
    laufId: z.lauf_id ?? undefined,
    chatId: z.chat_id ?? undefined,
    gebaeude: z.gebaeude,
    art: z.art,
    titel: z.titel,
    begruendung: z.begruendung,
    inhalt: JSON.parse(z.inhalt_json),
    status: z.status,
    erstellt: new Date(z.erstellt).toISOString(),
    entschieden: z.entschieden ? new Date(z.entschieden).toISOString() : undefined,
    ...(z.entschieden_von === 'automatisch' ? { automatisch: true } : {}),
    ...(z.grund ? { grund: z.grund } : {}),
    ergebnis: z.ergebnis ?? undefined,
  };
}

export class Freigaben {
  private ausfuehrer = new Map<string, Ausfuehrer>();
  beiAenderung: () => void = () => {};
  /** Zuhörer für neue Anträge (z. B. Telegram) */
  readonly beiNeu: ((f: FreigabeInfo) => void | Promise<void>)[] = [];
  /** Zuhörer für Entscheidungen (z. B. Telegram-Nachricht umschreiben, Plan abgelehnt) */
  readonly beiEntscheidung: ((f: FreigabeInfo) => void | Promise<void>)[] = [];
  /** Grund nachgereicht (E64) */
  readonly beiGrund: ((f: FreigabeInfo) => void | Promise<void>)[] = [];

  private async melden(liste: ((f: FreigabeInfo) => void | Promise<void>)[], f: FreigabeInfo) {
    for (const fn of liste) {
      try {
        await fn(f);
      } catch (e) {
        console.error('Freigabe-Zuhörer fehlgeschlagen', e);
      }
    }
  }

  constructor(
    private db: DB,
    private uhr: Uhr,
    private vault: VaultDienst,
  ) {
    this.registrieren('datei_loeschen', async (i: { pfad: string }) => `In den Papierkorb gelegt: ${await this.vault.loeschen(i.pfad)}`);
    this.registrieren('datei_ueberschreiben', async (i: { pfad: string; inhalt: string }) => {
      await this.vault.schreiben(i.pfad, i.inhalt);
      return `Überschrieben: ${i.pfad}`;
    });
    this.registrieren('sonstiges', async () => 'Zur Kenntnis genommen – Leif erledigt das selbst.');
  }

  /** Weitere Ausführer (z. B. lauf_starten, später Mail senden) melden sich hier an. */
  registrieren<A extends FreigabeArt>(art: A, fn: (inhalt: z.infer<(typeof FREIGABE_ARTEN)[A]>) => Promise<string>) {
    this.ausfuehrer.set(art, fn as Ausfuehrer);
  }

  async beantragen(a: { art: string; titel: string; begruendung?: string; inhalt: unknown; gebaeude: string; laufId?: string; chatId?: string }) {
    if (!(a.art in FREIGABE_ARTEN)) throw new DorfFehler(400, `Unbekannte Art „${a.art}“. Erlaubt: ${AGENTEN_ARTEN.join(', ')}.`);
    const inhalt = FREIGABE_ARTEN[a.art as FreigabeArt].parse(a.inhalt);
    if ('pfad' in inhalt) (inhalt as { pfad: string }).pfad = normalisieren(String(inhalt.pfad));
    const id = crypto.randomUUID();
    const jetzt = this.uhr.jetzt();
    this.db
      .prepare(
        `INSERT INTO freigaben (id, lauf_id, chat_id, gebaeude, art, titel, begruendung, inhalt_json, status, erstellt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'offen', ?)`,
      )
      .run(id, a.laufId ?? null, a.chatId ?? null, a.gebaeude, a.art, a.titel.slice(0, 200), (a.begruendung ?? '').slice(0, 4000), JSON.stringify(inhalt), jetzt);
    await this.spiegeln(id);
    this.beiAenderung();
    const neu = this.holen(id);
    await this.melden(this.beiNeu, neu);
    return neu;
  }

  holen(id: string): FreigabeInfo {
    const z = this.db.prepare('SELECT * FROM freigaben WHERE id = ?').get(id) as Zeile | undefined;
    if (!z) throw new DorfFehler(404, 'Freigabe nicht gefunden.');
    return info(z);
  }

  liste(status?: FreigabeStatus | 'erledigt'): FreigabeInfo[] {
    const zeilen =
      status === 'offen'
        ? this.db.prepare("SELECT * FROM freigaben WHERE status = 'offen' ORDER BY erstellt").all()
        : status === 'erledigt'
          ? this.db.prepare("SELECT * FROM freigaben WHERE status != 'offen' ORDER BY entschieden DESC LIMIT 100").all()
          : this.db.prepare('SELECT * FROM freigaben ORDER BY erstellt DESC LIMIT 200').all();
    return (zeilen as Zeile[]).map(info);
  }

  anzahlOffen() {
    return (this.db.prepare("SELECT COUNT(*) AS n FROM freigaben WHERE status = 'offen'").get() as { n: number }).n;
  }

  /** Genau einmal: der Statuswechsel ist atomar; ein zweiter Klick (oder ein zweites Gerät) bekommt 409. */
  async entscheiden(id: string, annehmen: boolean, von: 'leif' | 'automatisch' = 'leif', grund?: string): Promise<FreigabeInfo> {
    const jetzt = this.uhr.jetzt();
    const g = !annehmen && grund?.trim() ? grund.trim().slice(0, 2000) : null;
    const r = this.db
      .prepare("UPDATE freigaben SET status = ?, entschieden = ?, entschieden_von = ?, grund = ? WHERE id = ? AND status = 'offen'")
      .run(annehmen ? 'angenommen' : 'abgelehnt', jetzt, von, g, id);
    if (r.changes !== 1) {
      this.holen(id); // 404, falls es sie nicht gibt
      throw new DorfFehler(409, 'Diese Freigabe wurde schon entschieden.');
    }
    if (annehmen) {
      const f = this.holen(id);
      const fn = this.ausfuehrer.get(f.art);
      let status: FreigabeStatus = 'ausgefuehrt';
      let ergebnis: string;
      try {
        if (!fn) throw new Error(`Kein Ausführer für „${f.art}“.`);
        ergebnis = await fn(f.inhalt as never);
      } catch (e) {
        status = 'fehlgeschlagen';
        ergebnis = (e as Error).message;
      }
      this.db.prepare('UPDATE freigaben SET status = ?, ergebnis = ? WHERE id = ?').run(status, ergebnis.slice(0, 2000), id);
    }
    await this.spiegeln(id);
    this.beiAenderung();
    const f = this.holen(id);
    await this.melden(this.beiEntscheidung, f);
    return f;
  }

  /**
   * Grund nachreichen (Telegram: erst ❌, dann ein Satz) – nur für abgelehnte Freigaben ohne Grund, genau einmal.
   * Danach bekommen die Zuhörer die Freigabe erneut (der Bürgermeister macht mit dem Grund weiter).
   */
  async grundNachreichen(id: string, grund: string): Promise<FreigabeInfo> {
    const g = grund.trim().slice(0, 2000);
    if (!g) throw new DorfFehler(400, 'Grund ist leer.');
    const r = this.db.prepare("UPDATE freigaben SET grund = ? WHERE id = ? AND status = 'abgelehnt' AND grund IS NULL").run(g, id);
    if (r.changes !== 1) {
      this.holen(id);
      throw new DorfFehler(409, 'Für diese Freigabe gibt es schon einen Grund oder sie wurde nicht abgelehnt.');
    }
    await this.spiegeln(id);
    this.beiAenderung();
    const f = this.holen(id);
    await this.melden(this.beiGrund, f);
    return f;
  }

  /** Markdown-Spiegel in Rathaus/freigaben/ (für Obsidian). */
  private async spiegeln(id: string) {
    const f = this.holen(id);
    const z = this.db.prepare('SELECT vault_pfad FROM freigaben WHERE id = ?').get(id) as { vault_pfad: string | null };
    const d = new Date(this.db.prepare('SELECT erstellt FROM freigaben WHERE id = ?').pluck().get(id) as number);
    const pad = (n: number) => String(n).padStart(2, '0');
    const pfad =
      z.vault_pfad ??
      `Rathaus/freigaben/${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}_${f.art.replace(/_/g, '-')}-${id.slice(0, 8)}.md`;
    const text = `---
titel: ${JSON.stringify(f.titel)}
art: ${f.art}
status: ${f.status}
gebaeude: ${f.gebaeude}
erstellt: ${f.erstellt}
${f.entschieden ? `entschieden: ${f.entschieden}\n` : ''}---

# Freigabe: ${f.titel}

**Status:** ${f.status}${f.automatisch ? ' (automatisch – keine Antwort innerhalb der Frist)' : ''}${f.ergebnis ? ` – ${f.ergebnis}` : ''}${f.grund ? `

**Leifs Grund:** ${f.grund}` : ''}

## Begründung des Agenten
${f.begruendung || '–'}

## Inhalt
\`\`\`json
${JSON.stringify(f.inhalt, null, 2)}
\`\`\`

*Entschieden wird in der App (Rathaus → Freigaben), nicht in dieser Datei.*
`;
    await this.vault.schreiben(pfad, text);
    if (!z.vault_pfad) this.db.prepare('UPDATE freigaben SET vault_pfad = ? WHERE id = ?').run(pfad, id);
  }
}
