import type { VaultEintrag } from '@dorf/shared';
import type { DB } from './db.js';
import type { VaultDienst } from './vault/dienst.js';
import { vomCodeVerwaltet } from './agenten/leine.js';

/**
 * E260 – Bibliothekar „Sortieren“: Vor jedem Zeitplan-Lauf prüft der Code OHNE KI, ob seit dem letzten Lauf neue Dateien
 * dazugekommen sind, die er überhaupt sortieren darf. Keine → kein Lauf (spart das Abo). Die Liste geht als Eingabe mit,
 * damit der Lauf nicht den ganzen Vault absuchen muss.
 */
export const SORTIEREN_AKTION = 'Bibliothek/sortieren';
const MAX_LISTE = 60;

export async function neueUnsortierte(vault: VaultDienst, seit: number): Promise<string[]> {
  const aus: string[] = [];
  const geh = (e: VaultEintrag) => {
    if (e.art === 'datei') {
      if (!vomCodeVerwaltet(e.pfad) && e.pfad.includes('/') && Date.parse(e.geaendert ?? '') > seit) aus.push(e.pfad);
    } else e.kinder?.forEach(geh);
  };
  geh(await vault.baum(''));
  return aus.sort();
}

/** Zeitplan-Prüfung für Bibliothek/sortieren: null = überspringen (mit Grund), sonst die Eingaben für den Lauf */
export async function sortierenVorStart(o: { db: DB; vault: VaultDienst }): Promise<{ ueberspringen: string } | { eingaben: Record<string, string> }> {
  const letzter = o.db
    .prepare("SELECT MAX(l.erstellt) AS t FROM laeufe l JOIN chats c ON c.id = l.chat_id WHERE c.aktion = ? AND l.status = 'fertig'")
    .get(SORTIEREN_AKTION) as { t: number | null } | undefined;
  const neu = await neueUnsortierte(o.vault, letzter?.t ?? 0);
  if (!neu.length) return { ueberspringen: 'übersprungen: nichts Neues zum Sortieren' };
  const liste = neu.slice(0, MAX_LISTE).map((p) => `- ${p}`);
  if (neu.length > MAX_LISTE) liste.push(`- … und ${neu.length - MAX_LISTE} weitere`);
  return { eingaben: { neu: liste.join('\n') } };
}

/** Zeile für die Morgenzeitung aus dem Protokoll von gestern/heute (vom Code gezählt) */
export async function sortierZeilen(vault: VaultDienst, tage: string[]): Promise<string[]> {
  let n = 0;
  for (const t of tage) {
    const d = await vault.text(`Bibliothek/sortieren/${t}.md`).catch(() => null);
    if (d) n += d.split('\n').filter((z) => z.startsWith('- ') && z.includes(' → ')).length;
  }
  return n ? [`📚 Der Bibliothekar hat ${n} ${n === 1 ? 'Datei' : 'Dateien'} einsortiert – jede lässt sich im Rathaus zurücknehmen.`] : [];
}
