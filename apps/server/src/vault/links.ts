import path from 'node:path';
import type { VaultEintrag } from '@dorf/shared';
import type { VaultDienst } from './dienst.js';

/**
 * E260: Wird eine Datei verschoben, zeigen Links in anderen Notizen ins Leere. Obsidian-Wikilinks nur mit Namen ([[Skript]])
 * bleiben gültig, solange der Name bleibt; umgeschrieben werden
 *  - relative Markdown-Links `](../folien/skript.pdf)` (auch `](<…>)` und %20),
 *  - Links mit vollem Vault-Pfad `](Uni/folien/skript.pdf)` und `[[Uni/folien/skript]]` / `[[Uni/folien/skript.pdf|…]]`.
 * Nur .md-Dateien, nie in chats/, protokolle/, archiv/ (Verlauf bleibt, wie er war). Schreiben mit basisVersion.
 */
const NICHT = /(^|\/)(chats|protokolle|archiv)(\/|$)/;
const MAX_NOTIZEN = 5000;

async function notizen(vault: VaultDienst): Promise<string[]> {
  const aus: string[] = [];
  const geh = (e: VaultEintrag) => {
    if (aus.length >= MAX_NOTIZEN) return;
    if (e.art === 'datei') {
      if (e.pfad.endsWith('.md') && !NICHT.test(e.pfad)) aus.push(e.pfad);
    } else e.kinder?.forEach(geh);
  };
  geh(await vault.baum(''));
  return aus;
}

const kodieren = (p: string) => p.split('/').map((t) => encodeURI(t).replace(/\(/g, '%28').replace(/\)/g, '%29')).join('/');
function entschluesseln(t: string) {
  try {
    return decodeURI(t);
  } catch {
    return t;
  }
}

/** ersetzt Links auf `alt` durch Links auf `neu` in einem Notiztext (gibt den neuen Text oder null zurück) */
export function linksErsetzen(notiz: string, text: string, alt: string, neu: string): string | null {
  const ordner = path.posix.dirname(notiz);
  const ohneEnd = (p: string) => p.replace(/\.md$/, '');
  let geaendert = false;
  // Markdown-Links: ](ziel) oder ](<ziel>), ggf. mit #anker
  let t = text.replace(/\]\((<[^>\n]+>|[^)\s]+)\)/g, (m, rohZiel: string) => {
    const spitz = rohZiel.startsWith('<');
    const roh = spitz ? rohZiel.slice(1, -1) : rohZiel;
    if (/^[a-z][a-z0-9+.-]*:/i.test(roh) || roh.startsWith('#')) return m;
    const [ziel, anker] = roh.split('#', 2) as [string, string | undefined];
    const dek = entschluesseln(ziel);
    const relativ = path.posix.normalize(path.posix.join(ordner === '.' ? '' : ordner, dek));
    let neuZiel: string | null = null;
    if (relativ === alt) neuZiel = path.posix.relative(ordner === '.' ? '' : ordner, neu) || path.posix.basename(neu);
    else if (dek === alt) neuZiel = neu; // voller Vault-Pfad
    if (neuZiel === null) return m;
    geaendert = true;
    const z = spitz ? `<${neuZiel}>` : kodieren(neuZiel);
    return `](${z}${anker !== undefined ? `#${anker}` : ''})`;
  });
  // Wikilinks mit vollem Pfad: [[Uni/x/skript]] oder [[Uni/x/skript.pdf|Text]]
  t = t.replace(/\[\[([^\]|#\n]+)((?:#[^\]|\n]*)?(?:\|[^\]\n]*)?)\]\]/g, (m, ziel: string, rest: string) => {
    if (!ziel.includes('/')) return m;
    if (ziel === alt) return (geaendert = true), `[[${neu}${rest}]]`;
    if (ziel === ohneEnd(alt) && alt.endsWith('.md')) return (geaendert = true), `[[${ohneEnd(neu)}${rest}]]`;
    return m;
  });
  return geaendert ? t : null;
}

/** alle Notizen durchgehen; gibt die geänderten Pfade zurück */
export async function linksNachziehen(vault: VaultDienst, alt: string, neu: string): Promise<string[]> {
  const geaendert: string[] = [];
  const name = path.posix.basename(alt);
  for (const n of await notizen(vault)) {
    const d = await vault.lesen(n).catch(() => null);
    if (!d || !d.inhalt.includes(name.replace(/\.md$/, '')) && !d.inhalt.includes(encodeURI(name))) continue;
    const t = linksErsetzen(n, d.inhalt, alt, neu);
    if (t === null) continue;
    const r = await vault.schreiben(n, t, { basisVersion: d.version });
    if (!r.konflikt) geaendert.push(n);
  }
  return geaendert;
}

/**
 * die verschobene Notiz selbst: ihre relativen Links gelten ab dem neuen Ordner. „ordner/datei“ ohne ./ ist mehrdeutig
 * (Obsidian: Vault-Pfad oder relativ) – umgeschrieben wird nur, was relativ zum ALTEN Ordner wirklich existiert.
 */
export function eigeneLinksAnpassen(text: string, alt: string, neu: string, gibtEs: (p: string) => boolean): string | null {
  const a = path.posix.dirname(alt);
  const b = path.posix.dirname(neu);
  if (a === b) return null;
  let geaendert = false;
  const t = text.replace(/\]\((<[^>\n]+>|[^)\s]+)\)/g, (m, rohZiel: string) => {
    const spitz = rohZiel.startsWith('<');
    const roh = spitz ? rohZiel.slice(1, -1) : rohZiel;
    if (/^[a-z][a-z0-9+.-]*:/i.test(roh) || roh.startsWith('#') || roh.startsWith('/')) return m;
    const [ziel, anker] = roh.split('#', 2) as [string, string | undefined];
    const dek = entschluesseln(ziel);
    const absolut = path.posix.normalize(path.posix.join(a === '.' ? '' : a, dek));
    if (absolut.startsWith('..') || !gibtEs(absolut)) return m;
    const z = path.posix.relative(b === '.' ? '' : b, absolut);
    if (z === dek) return m;
    geaendert = true;
    return `](${spitz ? `<${z}>` : kodieren(z)}${anker !== undefined ? `#${anker}` : ''})`;
  });
  return geaendert ? t : null;
}
