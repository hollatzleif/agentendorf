// E257: Titel und Symbol einer Adresse – für Tabs und die Apple-Kopfleiste (vorher in apple/Schale.tsx)
import type { ChatDetail, Gebaeude } from '@dorf/shared';

export const SEITEN_TITEL: Record<string, string> = {
  '/': 'Dorf',
  '/heute': 'Heute',
  '/wartet': 'Wartet auf dich',
  '/bibliothek': 'Bibliothek',
  '/einstellungen': 'Einstellungen',
  '/planen': 'Woche planen',
  '/wochenreview': 'Wochenreview',
  '/abschluss': 'Tag abschließen',
  '/fokus': 'Fokus',
  '/atelier': 'Atelier',
  '/schach': 'Schachhaus',
  '/anleitung': 'Anleitung',
  '/schriftprobe': 'Schriftprobe',
  '/paketwerk': 'Paketwerk',
  '/codehaus/editor': 'Code-Editor',
  '/codehaus/vscode': 'VS Code',
  '/hafen/muster': 'Muster',
  '/lesen': 'Reader',
};
const SYMBOL: Record<string, string> = {
  '/': '🏘️',
  '/heute': '📅',
  '/wartet': '🔔',
  '/bibliothek': '📚',
  '/einstellungen': '⚙️',
  '/planen': '🗓️',
  '/wochenreview': '🗓️',
  '/abschluss': '🌙',
  '/fokus': '⏱️',
  '/atelier': '🎨',
  '/schach': '♟',
  '/anleitung': '🧭',
  '/schriftprobe': '✍️',
  '/paketwerk': '🧪',
  '/codehaus/editor': '💻',
  '/codehaus/vscode': '💻',
  '/hafen/muster': '🧠',
  '/lesen': '📖',
};

export function seitenTitel(pfad: string, gebaeude?: Gebaeude[]) {
  if (SEITEN_TITEL[pfad]) return SEITEN_TITEL[pfad]!;
  if (pfad.startsWith('/gebaeude/')) {
    const id = decodeURIComponent(pfad.slice('/gebaeude/'.length));
    return gebaeude?.find((g) => g.id === id)?.name ?? id;
  }
  if (pfad.startsWith('/hafen/')) return 'Kielwasser';
  if (pfad.startsWith('/chats/')) return 'Chat';
  return 'Agentendorf';
}

const dateiName = (pfad: string | null) => (pfad ? (pfad.split('/').pop() ?? pfad) : null);

/** Titel und Symbol für einen Tab – mit Gebäude-Namen, Chat-Titel und Dateinamen, wenn bekannt */
export function tabTitel(url: string, o: { gebaeude?: Gebaeude[]; chat?: (id: string) => ChatDetail | undefined }): { titel: string; symbol: string } {
  const u = new URL(url, location.origin);
  const pfad = u.pathname;
  if (pfad.startsWith('/gebaeude/')) {
    const id = decodeURIComponent(pfad.slice('/gebaeude/'.length));
    const g = o.gebaeude?.find((x) => x.id === id);
    const reiter = u.searchParams.get('reiter');
    return { titel: `${g?.name ?? id}${reiter ? ` · ${reiter[0]!.toUpperCase()}${reiter.slice(1)}` : ''}`, symbol: g?.symbol ?? '🏠' };
  }
  if (pfad.startsWith('/chats/')) {
    const c = o.chat?.(decodeURIComponent(pfad.slice('/chats/'.length)));
    return { titel: c?.titel ?? 'Chat', symbol: '💬' };
  }
  if (pfad === '/bibliothek' || pfad === '/lesen') {
    const d = dateiName(u.searchParams.get('pfad'));
    if (d) return { titel: d, symbol: pfad === '/lesen' ? '📖' : '📄' };
  }
  if (pfad.startsWith('/hafen/')) return { titel: seitenTitel(pfad), symbol: '⚓' };
  return { titel: seitenTitel(pfad, o.gebaeude), symbol: SYMBOL[pfad] ?? '📄' };
}
