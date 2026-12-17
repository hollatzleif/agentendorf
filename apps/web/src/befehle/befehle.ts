// E261: Befehls-Register – alles, was sich per Taste/Maustaste auslösen lässt. Feste Befehle stehen hier; dazu kommen
// erzeugte (Seiten, Gebäude × Reiter, Aktionen), deren ID schon sagt, was zu tun ist („seite:/heute“,
// „gebaeude:Uni:noten“, „aktion:Uni/lernen“) – der Wächter braucht für sie also keine Liste.
// Befehle eines Bereichs (reader, chat, atelier, schach) gehen als Ereignis „dorf:befehl“ an die Seite, die gerade offen ist.
import { useQuery } from '@tanstack/react-query';
import { edgarOeffnen, EDGAR_EINRICHTEN } from '../programm/edgar';
import { useSyncExternalStore } from 'react';
import type { AktionInfo, Tastenbelegung as Belegung, Gebaeude } from '@dorf/shared';
import { api } from '../api';
import { navigieren } from '../router';
import { neuerTab, tabNummer, tabSchliessen, tabsZustand, tabWeiter, tabWiederOeffnen } from '../tabs/tabs';
import { schnellDunkelUmschalten } from '../aussehen';
import { SEITEN } from './seiten';
import { ablegen } from '../ablage/Ablage';

export type Bereich = 'global' | 'reader' | 'chat' | 'atelier' | 'schach';
export interface Befehl {
  id: string;
  titel: string;
  gruppe: string;
  bereich: Bereich;
  standard?: string[];
}

const ereignis = (id: string) => window.dispatchEvent(new CustomEvent('dorf:befehl', { detail: id }));
const meldung = (t: string) => window.dispatchEvent(new CustomEvent('dorf:meldung', { detail: t }));
/** E309: Edgar starten (Programm) – fehlt er, zur Einrichtung */
async function edgarStarten() {
  const r = await edgarOeffnen();
  if (r.hinweis) meldung(r.hinweis);
  if (r.einrichten) navigieren(EDGAR_EINRICHTEN);
}
const kirchturm = (body: Record<string, unknown>, text: string) =>
  api('/api/kirchturm', { body })
    .then(() => meldung(text))
    .catch((e: Error) => meldung(e.message));

/** sucht das Feld „Neues To-do“ – auf Heute oder im To-do-Brett; sonst nach Heute und dort fokussieren */
function neuesTodo() {
  const feld = () => [...document.querySelectorAll<HTMLInputElement>('input[data-todo-neu]')].find((x) => x.offsetParent !== null && x.getClientRects().length > 0) ?? null;
  if (feld()) return feld()!.focus();
  navigieren('/heute');
  let n = 0;
  const t = setInterval(() => {
    if (feld() || ++n > 40) {
      clearInterval(t);
      feld()?.focus();
    }
  }, 50);
}

/** was gerade offen ist (Reader/Bibliothek: Datei, Chat) in die Zwischenablage */
function seiteAblegen() {
  const u = new URL(location.href);
  const pfad = u.searchParams.get('pfad');
  if ((u.pathname === '/lesen' || u.pathname === '/bibliothek') && pfad) return void ablegen({ art: 'datei', pfad });
  if (u.pathname.startsWith('/chats/')) return void ablegen({ art: 'chat', chatId: decodeURIComponent(u.pathname.slice(7)) });
  meldung('Hier gibt es nichts abzulegen – öffne eine Datei oder einen Chat.');
}

type Fest = Befehl & { tun?: () => void };
const g = (gruppe: string, bereich: Bereich, l: [string, string, string[] | undefined, (() => void) | undefined][]): Fest[] =>
  l.map(([id, titel, standard, tun]) => ({ id, titel, gruppe, bereich, ...(standard ? { standard } : {}), ...(tun ? { tun } : {}) }));

const ATELIER_WERKZEUGE: [string, string][] = [
  ['verschieben', 'Verschieben'],
  ['auswahl-rechteck', 'Rechteck-Auswahl'],
  ['auswahl-ellipse', 'Ellipsen-Auswahl'],
  ['lasso', 'Lasso'],
  ['zauberstab', 'Zauberstab'],
  ['zuschneiden', 'Zuschneiden'],
  ['pipette', 'Pipette'],
  ['pinsel', 'Pinsel'],
  ['radierer', 'Radierer'],
  ['fuellen', 'Füllen'],
  ['verlauf', 'Verlauf'],
  ['text', 'Text'],
  ['form', 'Form'],
  ['hand', 'Hand'],
  ['zoom', 'Zoom'],
];

/** feste Befehle mit Standard-Belegung (wie vor E261: g h …, n, f, ?, Strg+K) */
export const FESTE: Fest[] = [
  ...g('Allgemein', 'global', [
    ['palette', 'Befehlspalette', ['Mod+K'], () => window.dispatchEvent(new Event('dorf:palette-umschalten'))],
    ['hilfe', 'Tastenkürzel anzeigen', ['?'], () => window.dispatchEvent(new Event('dorf:tasten-hilfe'))],
    ['todo.neu', 'Neues To-do', ['N'], neuesTodo],
    ['eingang', 'Eingang: To-do, Termin, Notiz oder Auftrag', ['E'], () => window.dispatchEvent(new Event('dorf:eingang'))],
    ['dunkel', 'Hell/Dunkel umschalten', undefined, () => schnellDunkelUmschalten()],
    ['edge.fenster', 'Edgar öffnen (eigenes Programm)', undefined, () => void edgarStarten()],
    ['zurueck', 'Zurück (Verlauf)', undefined, () => history.back()],
    ['vor', 'Vor (Verlauf)', undefined, () => history.forward()],
    ['nach-oben', 'Nach oben scrollen', undefined, () => window.scrollTo({ top: 0, behavior: 'smooth' })],
    ['neu-laden', 'Seite neu laden', undefined, () => location.reload()],
  ]),
  ...g('Fenster (Tabs)', 'global', [
    ['tab.neu', 'Neuer Tab', ['Alt+T'], () => neuerTab('/')],
    ['tab.schliessen', 'Tab schließen', ['Alt+W'], () => tabSchliessen(tabsZustand().aktiv)],
    ['tab.wieder', 'Geschlossenen Tab wieder öffnen', ['Alt+Shift+T'], tabWiederOeffnen],
    ['tab.weiter', 'Nächster Tab', ['Alt+BildRunter'], () => tabWeiter(1)],
    ['tab.zurueck', 'Vorheriger Tab', ['Alt+BildHoch'], () => tabWeiter(-1)],
    ['tab.uebersicht', 'Alle Tabs zeigen', undefined, () => window.dispatchEvent(new Event('dorf:tabs-uebersicht'))],
    ['tab.kopie', 'Tab duplizieren', undefined, () => neuerTab(location.pathname + location.search)],
    ...Array.from({ length: 9 }, (_, i) => [`tab.${i + 1}`, i === 8 ? 'Letzter Tab' : `Tab ${i + 1}`, [`Alt+${i + 1}`], () => tabNummer(i + 1)] as [string, string, string[], () => void]),
  ]),
  ...g('Zwischenablage', 'global', [
    ['ablage.oeffnen', 'Zwischenablage öffnen', ['Alt+V'], () => window.dispatchEvent(new Event('dorf:ablage-oeffnen'))],
    ['ablage.seite', 'Diese Datei/diesen Chat ablegen', undefined, seiteAblegen],
  ]),
  ...g('Kirchturm', 'global', [
    ...[1, 3, 5, 10, 15, 20, 25, 30, 45, 60, 90].map((m) => [`timer.${m}`, `Timer ${m} min`, undefined, () => kirchturm({ befehl: 'timer_start', name: `${m} min`, dauerMs: m * 60_000 }, `⏱️ Timer ${m} min läuft`)] as [string, string, undefined, () => void]),
    ['pomodoro.start', 'Pomodoro starten', undefined, () => kirchturm({ befehl: 'pomodoro', aktion: 'start' }, '🍅 Pomodoro läuft')],
    ['pomodoro.pause', 'Pomodoro pausieren', undefined, () => kirchturm({ befehl: 'pomodoro', aktion: 'pause' }, '🍅 Pause')],
    ['pomodoro.weiter', 'Pomodoro fortsetzen', undefined, () => kirchturm({ befehl: 'pomodoro', aktion: 'weiter' }, '🍅 weiter')],
    ['pomodoro.ueberspringen', 'Pomodoro-Phase überspringen', undefined, () => kirchturm({ befehl: 'pomodoro', aktion: 'ueberspringen' }, '🍅 nächste Phase')],
    ['pomodoro.stopp', 'Pomodoro beenden', undefined, () => kirchturm({ befehl: 'pomodoro', aktion: 'stopp' }, '🍅 beendet')],
    ['stoppuhr.start', 'Stoppuhr starten', undefined, () => kirchturm({ befehl: 'stoppuhr', aktion: 'start' }, '⏱️ Stoppuhr läuft')],
    ['stoppuhr.stopp', 'Stoppuhr anhalten', undefined, () => kirchturm({ befehl: 'stoppuhr', aktion: 'stopp' }, '⏱️ angehalten')],
    ['stoppuhr.runde', 'Stoppuhr: Runde', undefined, () => kirchturm({ befehl: 'stoppuhr', aktion: 'runde' }, '⏱️ Runde')],
    ['stoppuhr.null', 'Stoppuhr zurücksetzen', undefined, () => kirchturm({ befehl: 'stoppuhr', aktion: 'zuruecksetzen' }, '⏱️ zurückgesetzt')],
    ['klingel.aus', 'Alles Klingeln aus', undefined, () => kirchturm({ befehl: 'alle_aus' }, '🔕 Ruhe')],
  ]),
  // E288: Spielbericht im Schachhaus durchgehen
  ...g('Schachhaus', 'schach', [
    ['schach.zurueck', 'Bericht: voriger Zug', ['PfeilLinks'], undefined],
    ['schach.vor', 'Bericht: nächster Zug', ['PfeilRechts'], undefined],
    ['schach.anfang', 'Bericht: zum Anfang', ['Pos1'], undefined],
    ['schach.ende', 'Bericht: zum Ende', ['Ende'], undefined],
    ['schach.fehler', 'Bericht: nächster eigener Fehler', ['F'], undefined],
  ]),
  ...g('Reader', 'reader', [
    ['reader.vollbild', 'Vollbild an/aus', ['F'], undefined],
    ['reader.groesser', 'Vergrößern', ['+', '='], undefined],
    ['reader.kleiner', 'Verkleinern', ['-'], undefined],
    ['reader.breite', 'Seitenbreite', ['0'], undefined],
    ['reader.speichern', 'Änderungen speichern', ['Mod+S'], undefined],
    ['reader.suche', 'Im Dokument suchen', ['Mod+F'], undefined],
    ['reader.auswahl', 'Werkzeug: Text auswählen', ['H'], undefined],
    ['reader.stift', 'Werkzeug: Stift', ['P'], undefined],
    ['reader.notiz', 'Werkzeug: Notiz', ['N'], undefined],
    ['reader.radierer', 'Werkzeug: Radierer', ['R'], undefined],
    ['reader.rueckgaengig', 'Rückgängig (Anmerkungen)', ['Mod+Z'], undefined],
    ['reader.wiederholen', 'Wiederholen (Anmerkungen)', ['Mod+Shift+Z', 'Mod+Y'], undefined],
    ['reader.seite-vor', 'Nächste Seite', ['J'], undefined],
    ['reader.seite-zurueck', 'Vorige Seite', ['K'], undefined],
    ['reader.markieren', 'Auswahl markieren', ['M'], undefined],
    ['reader.unterstreichen', 'Auswahl unterstreichen', ['U'], undefined],
    ['reader.bibliothekar', 'Auswahl: Bibliothekar fragen', ['B'], undefined],
    ['reader.aendern-lassen', 'Auswahl: Ändern lassen', ['Shift+B'], undefined],
    ['reader.ablegen', 'Auswahl ablegen', ['Shift+A'], undefined],
  ]),
  ...g('Chat', 'chat', [
    ['chat.eingabe', 'Ins Eingabefeld', ['I'], undefined],
    ['chat.ablage', 'Aus der Zwischenablage anhängen', undefined, undefined],
    ['chat.ablegen', 'Diesen Chat ablegen', undefined, undefined],
  ]),
  ...g('Atelier', 'atelier', ATELIER_WERKZEUGE.map(([w, t]) => [`atelier.${w}`, `Werkzeug: ${t}`, undefined, undefined] as [string, string, undefined, undefined])),
];
const FEST = new Map(FESTE.map((b) => [b.id, b]));

/** Sprünge wie vor E261 („g h“ …) – als Standard-Belegung erzeugter Befehle */
export const STANDARD_DYNAMISCH: Record<string, string[]> = {
  'seite:/heute': ['G H'],
  'seite:/wartet': ['G A'],
  'seite:/': ['G D'],
  'seite:/gebaeude/Marktplatz?reiter=todo': ['G T'],
  'seite:/gebaeude/Marktplatz?reiter=wochenplan': ['G W'],
  'seite:/gebaeude/Marktplatz?reiter=kalender': ['G K'],
  'seite:/planen': ['G P'],
  'seite:/gebaeude/Uni': ['G U'],
  'seite:/gebaeude/Rathaus': ['G R'],
  'seite:/bibliothek': ['G B'],
  'seite:/fokus': ['F'],
};

export function bereichVon(id: string): Bereich {
  return FEST.get(id)?.bereich ?? 'global';
}

/** Befehl ausführen (feste: tun oder Ereignis; erzeugte: aus der ID) */
export function ausfuehren(id: string) {
  const f = FEST.get(id);
  if (f) return f.tun ? f.tun() : ereignis(id);
  if (id.startsWith('seite:')) return navigieren(id.slice(6));
  if (id.startsWith('neuer-tab:')) return void neuerTab(id.slice(10));
  if (id.startsWith('gebaeude:')) {
    const [, geb, reiter] = id.split(':');
    return navigieren(`/gebaeude/${encodeURIComponent(geb!)}${reiter ? `?reiter=${encodeURIComponent(reiter)}` : ''}`);
  }
  if (id.startsWith('aktion:')) {
    const a = id.slice(7);
    return navigieren(`/gebaeude/${encodeURIComponent(a.split('/')[0]!)}?reiter=aktionen&aktion=${encodeURIComponent(a)}`);
  }
}

/** Titel für jede ID (auch ohne geladene Liste – Hilfe-Fenster, Konflikte) */
export function titelVon(id: string): string {
  const f = FEST.get(id);
  if (f) return f.titel;
  if (id.startsWith('seite:')) return SEITEN.find((s) => s[2] === id.slice(6))?.[1] ?? id.slice(6);
  if (id.startsWith('neuer-tab:')) return `In neuem Tab: ${SEITEN.find((s) => s[2] === id.slice(10))?.[1] ?? id.slice(10)}`;
  if (id.startsWith('gebaeude:')) {
    const [, geb, reiter] = id.split(':');
    return reiter ? `${geb} → ${reiter}` : geb!;
  }
  if (id.startsWith('aktion:')) return `Aktion ${id.slice(7)}`;
  return id;
}

/** alle Befehle für Einstellungen (erzeugte brauchen Gebäude, Reiter und Aktionen) */
export function alleBefehle(o: { gebaeude: Gebaeude[]; reiter: (id: string) => readonly (readonly [string, string])[]; aktionen: AktionInfo[] }): Befehl[] {
  const aus: Befehl[] = FESTE.map(({ tun: _t, ...b }) => b);
  for (const [, titel, url] of SEITEN) {
    aus.push({ id: `seite:${url}`, titel, gruppe: 'Seiten', bereich: 'global', ...(STANDARD_DYNAMISCH[`seite:${url}`] ? { standard: STANDARD_DYNAMISCH[`seite:${url}`] } : {}) });
    aus.push({ id: `neuer-tab:${url}`, titel: `${titel} (neuer Tab)`, gruppe: 'Seiten in neuem Tab', bereich: 'global' });
  }
  for (const geb of o.gebaeude) {
    aus.push({ id: `gebaeude:${geb.id}`, titel: `${geb.name} öffnen`, gruppe: `Gebäude: ${geb.name}`, bereich: 'global' });
    for (const [k, t] of o.reiter(geb.id)) aus.push({ id: `gebaeude:${geb.id}:${k}`, titel: `${geb.name} → ${t.replace(/^\S+\s/, '')}`, gruppe: `Gebäude: ${geb.name}`, bereich: 'global' });
  }
  for (const a of o.aktionen) aus.push({ id: `aktion:${a.id}`, titel: `${a.name} (${a.gebaeude})`, gruppe: 'Aktionen', bereich: 'global' });
  // Standard-Sprünge auf Gebäude („g u“, „g r“) stehen als Seiten-Befehle; doppelte IDs vermeiden
  const ids = new Set<string>();
  return aus.filter((b) => (ids.has(b.id) ? false : (ids.add(b.id), true)));
}

// ——— Belegung: Server (alle Geräte) oder „nur dieses Gerät“ ———
const GERAET = 'dorf-tasten-geraet';
type GeraetStand = { aktiv: boolean; belegung: Belegung };
let geraet: GeraetStand = (() => {
  try {
    const g2 = JSON.parse(localStorage.getItem(GERAET) ?? 'null') as GeraetStand | null;
    return g2 && typeof g2.aktiv === 'boolean' && g2.belegung && typeof g2.belegung === 'object' ? g2 : { aktiv: false, belegung: {} };
  } catch {
    return { aktiv: false, belegung: {} };
  }
})();
const zuhoerer = new Set<() => void>();
export function geraetSetzen(g2: GeraetStand) {
  geraet = g2;
  try {
    localStorage.setItem(GERAET, JSON.stringify(g2));
  } catch {
    /* privat */
  }
  zuhoerer.forEach((f) => f());
}
export function useGeraet() {
  return useSyncExternalStore(
    (f) => (zuhoerer.add(f), () => zuhoerer.delete(f)),
    () => geraet,
  );
}

export function useServerBelegung() {
  return useQuery({ queryKey: ['tastenkuerzel'], queryFn: () => api<Belegung>('/api/tastenkuerzel'), staleTime: 60_000 });
}

/** wirksame Abweichungen (Gerät schlägt Server) */
export function useBelegung(): Belegung {
  const s = useServerBelegung();
  const g2 = useGeraet();
  return g2.aktiv ? g2.belegung : (s.data ?? {});
}

/** Standard eines Befehls */
export function standardVon(id: string): string[] {
  return FEST.get(id)?.standard ?? STANDARD_DYNAMISCH[id] ?? [];
}

/** Kürzel → Befehle (nach Bereich), aus Standard + Abweichungen */
export function wirksameKarte(abw: Belegung): Map<string, { id: string; bereich: Bereich }[]> {
  const ids = new Set<string>([...FESTE.map((b) => b.id), ...Object.keys(STANDARD_DYNAMISCH), ...Object.keys(abw)]);
  const karte = new Map<string, { id: string; bereich: Bereich }[]>();
  for (const id of ids) {
    for (const k of abw[id] ?? standardVon(id)) {
      const l = karte.get(k) ?? [];
      l.push({ id, bereich: bereichVon(id) });
      karte.set(k, l);
    }
  }
  return karte;
}
