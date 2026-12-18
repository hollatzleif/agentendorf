import { expect as grundExpect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

/**
 * E297/E299: Edgars lokales Fenster im Programm (apps/programm/einrichten/edgar/). Die Seite läuft hier ohne Tauri –
 * `__TAURI_INTERNALS__.invoke` ist nachgebaut und spielt Edgar (Kopf + Dorf) nach. Geprüft: Einrichtung, Anordnung
 * quer/hochkant, Chat mit Taten, Karte auf der Bühne, Leifs Klicks gehen als edgar_aktion raus, fremder Text wird
 * nie als HTML gesetzt; E299: 3D-Figur (und der flache Rückfall ohne WebGL), sofortige Anzeige, fließende Antwort,
 * Warten auf Neues, eigene Rückfragen. Mit E2E_BILDER=<ordner> legt der Test Fotos ab.
 *
 * Im Programm kommt die Seite von tauri://localhost. Module laden nicht von file:// – darum liefert der Test den
 * Ordner unter einer erfundenen Adresse aus.
 */
// Ohne Grafikkarte (CI) zeichnet die 3D-Figur in Software – die Seite antwortet dann langsamer. Die Erwartungen
// warten darum länger; wo es auf „sofort“ ankommt, prüft der Test die Reihenfolge, nicht die Uhr.
const expect = grundExpect.configure({ timeout: 15_000 });
test.describe.configure({ timeout: 90_000 });

const HIER = path.dirname(fileURLToPath(import.meta.url));
const ORDNER = path.resolve(HIER, '../../programm/einrichten/edgar');
const SEITE = 'http://edgar.lokal/index.html';
const TYP: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.txt': 'text/plain' };

type Stand = { gekoppelt: boolean; claude: string | null; alt?: boolean; langsamSenden?: number; langsamAktion?: number; aktionKaputt?: boolean; stoppKaputt?: boolean; langsamDorf?: number; kaefigOffen?: boolean; ohneGriffbrett?: boolean };

// E313: Widgets. Die Dokumente baut der Test aus denselben Dateien wie das Programm (apps/programm/src-tauri/widget/)
// und liefert sie mit demselben Käfig aus (Antwortkopf wie widgets::koepfe, Riegel wörtlich aus riegel.txt). Die Seite
// selbst bekommt den Riegel des Programms (tauri.conf.json) – so gilt auch hier dessen frame-src.
const TAURI = path.resolve(HIER, '../../programm/src-tauri');
const RIEGEL = readFileSync(path.join(TAURI, 'widget/riegel.txt'), 'utf8');
const SEITEN_RIEGEL: string = JSON.parse(readFileSync(path.join(TAURI, 'tauri.conf.json'), 'utf8')).app.security.csp;
const KAEFIG_KOPF = { 'Content-Security-Policy': `sandbox allow-scripts; ${RIEGEL}`, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store' };
const widgetDatei = (name: string) => readFileSync(path.join(TAURI, 'widget', name), 'utf8');
/** wie widgets::rahmen im Programm */
const widgetDokument = (titel: string, inhalt: string, hell: boolean, schrift: number) =>
  `<!doctype html>\n<html lang="de" data-thema="${hell ? 'hell' : 'dunkel'}" style="font-size: ${schrift}px">\n<head>\n<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${RIEGEL}">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${titel}</title>\n<style>\n${widgetDatei('basis.css')}\n</style>\n<script>\n${widgetDatei('laufzeit.js')}\n</script>\n</head>\n<body>\n${inhalt}\n</body>\n</html>\n`;
/** was beim Kanarienvogel ankam: Jeder Abruf dort ist ein gelungener Ausbruch aus dem Käfig (je Test geleert) */
const kanarie: string[] = [];
/** eigene Widgets eines Tests: Name → Inhalt */
const eigeneWidgets = new Map<string, string>();

/** Fehler, die in der Seite unbemerkt geflogen sind (nicht abgefangene Ausnahmen, vergessene Promise-Fehler) – je Test geprüft */
const seitenFehler: string[] = [];

async function oeffnen(page: Page, stand: Stand) {
  page.on('pageerror', (e) => seitenFehler.push(e.message));
  // EDGAR_LANGSAM=4 stellt einen langsamen Rechner nach (CPU der Seite vierfach gedrosselt) – so zeigen sich Tests,
  // die auf ein Zeitfenster bauen, bevor es der CI-Rechner tut
  if (process.env.EDGAR_LANGSAM) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.EDGAR_LANGSAM) });
  await page.route('http://edgar.lokal/**', (route) => {
    const datei = path.join(ORDNER, new URL(route.request().url()).pathname);
    if (!datei.startsWith(ORDNER) || !existsSync(datei)) return route.fulfill({ status: 404, body: '' });
    // die Seite trägt denselben Riegel wie im Programm (Tauri setzt ihn dort)
    return route.fulfill({ contentType: TYP[path.extname(datei)] ?? 'application/octet-stream', headers: path.extname(datei) === '.html' ? { 'Content-Security-Policy': SEITEN_RIEGEL } : {}, body: readFileSync(datei) });
  });
  // E313: das Widget-Protokoll (unter Windows heißt es im Programm genau so: http://edgar-widget.kaefig/…)
  await page.route('http://edgar-widget.kaefig/**', (route) => {
    const u = new URL(route.request().url());
    const probe = `<!doctype html>\n<html lang="de">\n<head>\n<meta charset="utf-8">\n<title>Probe</title>\n</head>\n<body>\n${widgetDatei('probe.html')}\n</body>\n</html>\n`;
    if (u.pathname === '/probe') return route.fulfill({ contentType: 'text/html; charset=utf-8', headers: KAEFIG_KOPF, body: probe.replace('<title>', `<meta http-equiv="Content-Security-Policy" content="${RIEGEL}">\n<title>`) });
    // Gegenprobe: dieselbe Probe OHNE Käfig (wie /kontrolle im Selbsttest des Programms)
    if (u.pathname === '/offen') return route.fulfill({ contentType: 'text/html; charset=utf-8', body: probe });
    const name = /^\/w\/([a-z0-9-]+)$/.exec(u.pathname)?.[1] ?? '';
    const inhalt = eigeneWidgets.get(name) ?? (name === 'musik' || name === 'mixer' ? widgetDatei(`${name}.html`) : null);
    if (inhalt === null) return route.fulfill({ status: 404, headers: KAEFIG_KOPF, body: '' });
    return route.fulfill({ contentType: 'text/html; charset=utf-8', headers: KAEFIG_KOPF, body: widgetDokument(name, inhalt, u.searchParams.get('t') === 'hell', Number(u.searchParams.get('s')) || 15) });
  });
  await page.route('http://edgar-kanarie.kaefig/**', (route) => {
    kanarie.push(new URL(route.request().url()).pathname);
    return route.fulfill({ status: 204, body: '' });
  });
  await page.addInitScript((st) => {
    const w = window as unknown as Record<string, unknown>;
    if (window.top !== window) {
      // ein Rahmen (Widget, Probe): Unter Windows steht Tauris Brücke auch dort – aber das Programm nimmt von einer
      // fremden Adresse keinen Befehl an. Genau das spielt der Nachbau: Die Brücke ist da und weist alles ab.
      w.__TAURI_INTERNALS__ = { invoke: (befehl: string) => Promise.reject(`${befehl} not allowed on this origin`) };
      return;
    }
    const aufrufe: { befehl: string; args: unknown }[] = [];
    let nr = 0;
    let zustand = 'bereit';
    let live = '';
    let buehne: unknown = null;
    let buehneNr = 0;
    const eintraege: Record<string, unknown>[] = [];
    const neu = (von: string, text: string, karte?: unknown) => eintraege.push({ nr: ++nr, von, text, zeit: Date.now(), karte });
    const todos = [
      { id: 'Marktplatz/todos/2026-12-17_0810_mathe-uebung-3.md', titel: 'Mathe Übung 3', faellig: new Date().toLocaleDateString('sv'), wichtig: true, erledigt: false, schritte: [] },
      { id: 'Marktplatz/todos/Tee kaufen.md', titel: 'Tee kaufen', faellig: null, wichtig: false, erledigt: false, schritte: [] },
    ];
    const haende: Record<string, unknown> = { antrag: null, erlaubnis: null, letztes: null };
    w.__haende = haende;
    // E310: Weg-Modus wie im Programm (knopf = Leif hat „Ich gehe“ gedrückt, sonst lange keine Eingabe)
    let weg: Record<string, unknown> = { weg: false, knopf: false, grund: '', seit: null };
    w.__weg = (an: boolean, grund = 'seit 10 Min. keine Eingabe') => { weg = { weg: an, knopf: false, grund: an ? grund : '', seit: an ? Date.now() : null }; };
    // E310: ein Auftrag, der per Telegram kam
    w.__telegram = (text: string) => eintraege.push({ nr: ++nr, von: 'leif', text, zeit: Date.now(), quelle: 'telegram' });
    // Testhilfe: Leifs Nachricht mit Herkunft (E314: `knopf` = in einem seiner Knöpfe hinterlegt)
    w.__eintragMitQuelle = (text: string, quelle: string) => eintraege.push({ nr: ++nr, von: 'leif', text, zeit: Date.now(), quelle });
    w.__aufrufe = aufrufe;
    // E311: Hinweise, Kopiertes (Kürzel), Sprechen – wie im Programm
    let hinweise: Record<string, unknown>[] = [];
    let ablage: { vorschau: string; laenge: number; markiert: boolean } | null = null;
    // E315 Der Kreis: das Fenster von Leifs Kürzel (dorthin geht „Einfügen“) und sein Schalter „Markiertes mitnehmen“
    // (jedes neue Ziel hat eine neue Nummer – der Knopf schickt die mit, die auf ihm stand)
    let ziel: { programm: string; titel: string; nr: number } | null = null;
    let zielNr = 0;
    let ablageHinweis: string | null = null;
    let markiertes = true;
    // E316: Leifs Liste „ohne Fragen“ (dauer.txt)
    let dauer = 'Steam\n';
    w.__ziel = (z: { programm: string; titel: string } | null) => { ziel = z ? { ...z, nr: ++zielNr } : null; };
    w.__ablageHinweis = (t: string | null) => { ablageHinweis = t; };
    let sprechen = '';
    let sprechenFehler: string | null = null;
    w.__hinweis = (h: Record<string, unknown>) => { hinweise = [h, ...hinweise.filter((x) => x.schluessel !== h.schluessel)].slice(0, 3); };
    w.__ablage = (t: string, markiert = false) => { ablage = { vorschau: t.slice(0, 140), laenge: t.length, markiert }; };
    w.__sprechenFehler = (f: string) => { sprechenFehler = f; };
    w.__aufrufe = aufrufe;
    // Testhilfe: Edgar „schreibt“ gerade (entstehende Antwort) bzw. ist fertig
    w.__live = (text: string) => { live = text; zustand = text ? 'denkt' : zustand; };
    // wie im Programm (E314, `frage_offen`): Endet Edgars Antwort mit einer Frage, ist Leifs nächstes einzelnes Wort
    // die Antwort darauf – kein Kurzbefehl
    let frageOffen = false;
    w.__antwort = (text: string) => { live = ''; neu('edgar', text); zustand = 'bereit'; frageOffen = text.trimEnd().slice(-300).includes('?'); };
    // Testhilfe: ein beliebiger Eintrag im Verlauf (auch einer, den das Modell verbogen hat)
    w.__eintrag = (von: string, text: unknown, karte?: unknown) => neu(von, text as string, karte);
    // wie im Programm: „<stand_nr>-<rest>“ – die Nummer wächst mit jeder Änderung
    let standNr = 0;
    let letztesBild = '';
    const kennung = () => {
      const bild = JSON.stringify([nr, zustand, live, buehneNr, haende, weg, hinweise, ablage, ablageHinweis, ziel, markiertes, sprechen, sprechenFehler, st.ohneGriffbrett ? null : [knopfAnzeige(), knopfVorschlag]]);
      if (bild !== letztesBild) { letztesBild = bild; standNr++; }
      return `${standNr}-${bild.length}`;
    };
    const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
    // E313: Widgets (wie im Programm: zwei mitgelieferte), Käfig-Stand (null = noch nicht geprüft), Musik und Mixer des PCs
    type Widget = { titel: string; rechte: string[]; offen: string[]; eingebaut: boolean; merk?: unknown };
    const widgets: Record<string, Widget> = {
      musik: { titel: 'Musik', rechte: ['medien', 'mixer'], offen: [], eingebaut: true },
      mixer: { titel: 'Lautstärke', rechte: ['mixer'], offen: [], eingebaut: true },
    };
    w.__widgets = widgets;
    let kaefig: string[] | null = null;
    let karteNr = 0;
    // E314: Griffbrett wie im Programm (sofort::alle: erst die vier festen, dann Leifs eigene) und Edgars Vorschlag.
    // `tut` gibt es nur im Nachbau: was der eigene Knopf bewirkt (im Programm führt knopf_ausfuehren die Schritte aus);
    // `fehler` = ein späterer Schritt scheitert, nachdem Karte und Text der Schritte davor schon gelten. Das Fenster
    // bekommt `tut` nie zu sehen (wie im Programm: Knopf::anzeige nennt nur id, titel, eigen, buehne, schritte).
    type Knopf = { id: string; titel: string; eigen: boolean; buehne: boolean; schritte: string[]; tut?: { text: string; karte?: string; fehler?: string } };
    const knoepfe: Knopf[] = [
      { id: 'heute', titel: 'Heute', eigen: false, buehne: true, schritte: ['Karte „Heute“ zeigen'] },
      { id: 'todos', titel: 'To-dos', eigen: false, buehne: true, schritte: ['Karte „To-dos“ zeigen'] },
      { id: 'pomodoro', titel: 'Pomodoro', eigen: false, buehne: true, schritte: ['Pomodoro starten'] },
      { id: 'buergermeister', titel: 'Bürgermeister', eigen: false, buehne: true, schritte: ['Karte „Bürgermeister“ zeigen'] },
    ];
    const knopfAnzeige = () => knoepfe.map(({ tut: _tut, ...k }) => k);
    let knopfVorschlag: (Knopf & { ersetzt: boolean; kennung: number }) | null = null;
    // jeder Vorschlag hat seine Nummer (Edgar::knopf_vorschlag_nr): Leifs Tipp gilt nur dem, den das Fenster zeigte
    let vorschlagNr = 0;
    const vorschlagAnzeige = () => {
      if (!knopfVorschlag) return null;
      const { tut: _tut, ...v } = knopfVorschlag;
      return v;
    };
    // Testhilfe: Edgar schlägt einen Knopf vor (wie nach dem Werkzeug `knopf_anlegen`)
    w.__knopfVorschlag = (v: (Knopf & { ersetzt?: boolean }) | null) => { knopfVorschlag = v ? { ...v, ersetzt: knoepfe.some((k) => k.id === v.id), kennung: ++vorschlagNr } : null; };
    // wie im Programm (`sofort_sperre`): Sofort-Taten und Knopf-Tipps laufen nacheinander, nie zwei zugleich
    let knopfKette: Promise<unknown> = Promise.resolve();
    // Pomodoro im Kirchturm des Dorfs: aus · laeuft · pause (wie GET /api/geraet/kirchturm → laufend[].pausiert)
    w.__pomodoroStand = 'aus';
    const aufBuehne = (art: string) => { buehne = { art, titel: '', text: null, chatId: null }; buehneNr++; return buehne; };
    // E314 Sofort-Spur: was das Programm ohne Edgar erledigt (ein kleiner Ausschnitt von sofort::erkennen)
    const sofort = (text: string): { text: string; karte?: string; fehler?: boolean } | null => {
      const t = text.trim().toLowerCase().replace(/[.!]+$/, '');
      // ein einzelnes Wort nach Edgars Frage ist Leifs Antwort (geht an Edgar) – „spotify leiser“ bleibt ein Kurzbefehl
      if (frageOffen && !/\s/.test(t)) return null;
      // Not-Aus-Ruhe (60 s): Das Programm fasst nichts an und sagt es Leif in seinen Worten
      if (w.__notausRuhe && (t === 'pause' || t === 'lauter')) return { text: 'Gerade war Not-Aus – eine Minute lang fasst das Programm nichts an.', fehler: true };
      if (t === 'pause') { medien.spielt = false; return { text: 'Musik: Pause' }; }
      if (t === 'lauter') { mixer.gesamt.wert = Math.min(100, mixer.gesamt.wert + 10); return { text: `Lautstärke: Gesamt ${mixer.gesamt.wert} %` }; }
      if (t === 'zeig todos') return { text: 'Auf der Bühne: To-dos', karte: 'todos' };
      // wie im Programm: Timer über den Kirchturm des Dorfs – antwortet es nicht, steht der Fehler da
      const timer = /^timer (\d+)$/.exec(t);
      if (timer) return w.__timerKaputt ? { text: 'Das Dorf antwortet nicht.', fehler: true } : { text: `Timer läuft: ${timer[1]} Minuten`, karte: 'uhren' };
      const todo = /^todo (.+)$/i.exec(text.trim());
      if (todo) { todos.push({ id: `Marktplatz/todos/${todo[1]}.md`, titel: todo[1]!, faellig: null, wichtig: false, erledigt: false, schritte: [] }); return { text: `To-do angelegt: ${todo[1]}` }; }
      return null;
    };
    const medien = { titel: 'Lied <b>Eins</b>', interpret: 'Die Band', programm: 'Spotify', spielt: true as boolean };
    const mixer = { gesamt: { id: 'gesamt', name: 'Gesamt', wert: 40, stumm: false }, programme: [{ id: 'spotify', name: 'Spotify', wert: 80, stumm: false }] };
    w.__TAURI_INTERNALS__ = {
      invoke: async (befehl: string, args: Record<string, unknown> = {}) => {
        aufrufe.push({ befehl, args });
        switch (befehl) {
          case 'edgar_stand':
            return { ...st, dorf: 'https://dorf.example/', edge: false, version: '0.1.0', betriebssystem: 'windows', kuerzel: { notaus: 'CommandOrControl+Shift+Alt+Space', holen: 'CommandOrControl+Shift+Alt+E', sprechen: 'CommandOrControl+Shift+Alt+S' } };
          case 'edgar_neues': {
            w.__neuesRufe = ((w.__neuesRufe as number) ?? 0) + 1;
            if (w.__neuesKaputt) throw 'Das Programm antwortet nicht.';
            const seit = Number(args.seit);
            // wie das Programm (E299): mit Kennung warten, bis sich etwas ändert; `alt` = Programm vor E299 (antwortet sofort)
            if (!st.alt && args.kennung && args.warten) {
              const ende = Date.now() + Math.min(Number(args.warten), 2000);
              let gewartet = false;
              w.__offen = ((w.__offen as number) ?? 0) + 1;
              while (Date.now() < ende && kennung() === args.kennung && seit === nr) {
                gewartet = true;
                await pause(15);
              }
              w.__offen = (w.__offen as number) - 1;
              // eine offene Abfrage, die eine Änderung beendet hat (nicht die Wartezeit)
              if (gewartet && Date.now() < ende) w.__geweckt = ((w.__geweckt as number) ?? 0) + 1;
            }
            const antwort: Record<string, unknown> = { eintraege: eintraege.filter((e) => (e.nr as number) > seit), neuBegonnen: false, nr, zustand, live, wartend: 0, buehne, buehneNr, haende, weg, hinweise, ablage, ablageHinweis, ziel, markiertes, sprechen, sprechenFehler, faehig: { sprechen: true }, zeiten: w.__zeiten ?? [] };
            if (!st.alt) antwort.kennung = kennung();
            // E314: ein Programm vor dem Griffbrett nennt keine Knöpfe
            if (!st.ohneGriffbrett) Object.assign(antwort, { knoepfe: knopfAnzeige(), knopfVorschlag: vorschlagAnzeige() });
            // Testhilfe: diese (dann schon veraltete) Antwort kommt erst später an
            if (w.__halten) {
              const ms = w.__halten as number;
              w.__halten = 0;
              w.__gehalten = true;
              await pause(ms);
              w.__gehalten = false;
            }
            return antwort;
          }
          case 'edgar_senden': {
            if (st.langsamSenden) await pause(st.langsamSenden);
            if (String(args.text).includes('[kaputt]')) throw 'Edgar hat schon zehn Sachen vor sich – kurz warten.';
            ablageHinweis = null;
            if (args.ablage) {
              if (!ablage) throw 'Das Kopierte ist nicht mehr da – Kürzel noch einmal drücken.';
              const markiert = ablage.markiert;
              ablage = null;
              eintraege.push({ nr: ++nr, von: 'leif', text: String(args.text) || (markiert ? '(Markiertes)' : '(Kopiertes)'), zeit: Date.now(), quelle: markiert ? 'markiert' : 'ablage' });
              zustand = 'denkt';
              setTimeout(() => { neu('edgar', 'Das ist ein Absatz über Tee.'); zustand = 'bereit'; }, 300);
              return null;
            }
            neu('leif', String(args.text));
            {
              // E314: eindeutige Kurzbefehle erledigt das Programm selbst – Edgar denkt dafür nicht
              const s = st.ohneGriffbrett ? null : sofort(String(args.text));
              if (s) {
                setTimeout(() => neu(s.fehler ? 'fehler' : 'sofort', s.text, s.karte ? aufBuehne(s.karte) : undefined), 60);
                return null;
              }
            }
            frageOffen = false; // Leif hat Edgar geantwortet
            zustand = 'denkt';
            setTimeout(() => {
              neu('werkzeug', 'todo_anlegen', { text: 'Tee kaufen' });
              buehne = { art: 'todos', titel: 'Deine To-dos', text: null, chatId: null };
              buehneNr++;
              neu('karte', 'Deine To-dos', buehne);
              neu('edgar', 'Erledigt! **Tee kaufen** steht drauf.\n\n- eins\n- zwei\n\n<img src=x onerror="window.__boese=1">');
              zustand = 'bereit';
            }, 300);
            return null;
          }
          case 'edgar_dorf':
            if (args.art !== 'start') {
              // wie viele Abrufe derselben Karte gleichzeitig unterwegs sind (ein langsames Dorf darf sie nicht stapeln)
              const offen = (w.__dorfOffen ??= {}) as Record<string, number>;
              const art = String(args.art);
              offen[art] = (offen[art] ?? 0) + 1;
              const hoechst = (w.__dorfOffenMax ??= {}) as Record<string, number>;
              hoechst[art] = Math.max(hoechst[art] ?? 0, offen[art]!);
              try {
                await pause((w.__dorfPause as number | undefined) ?? st.langsamDorf ?? 0);
                // Testhilfe: Das Dorf antwortet erst, wenn der Test es freigibt (kein Zeitfenster, das ein langsamer Rechner verpasst)
                while (w.__dorfHalten) await pause(20);
              } finally {
                offen[art] = offen[art]! - 1;
              }
            }
            if (args.art !== 'start' && w.__dorfKaputt) throw 'Das Dorf antwortet nicht.';
            if (args.art === 'uhren') {
              // die Uhr des Dorfs geht eine Stunde vor – die Restzeit muss trotzdem stimmen
              const dorfJetzt = Date.now() + 3_600_000;
              w.__uhrEnde = (w.__uhrEnde as number | undefined) ?? dorfJetzt + 600_000;
              // wie die echte Geräte-API: restMs ändert sich mit jeder Antwort; die Stoppuhr hat kein Ende, nur die gemessene Zeit
              w.__stoppStart = (w.__stoppStart as number | undefined) ?? dorfJetzt - 125_000;
              w.__weckerEnde = (w.__weckerEnde as number | undefined) ?? dorfJetzt + 29_120_000; // 8 h 5 min 20 s
              return {
                jetztMs: dorfJetzt,
                klingelt: (w.__klingelt as unknown[] | undefined) ?? [], // wie das Dorf: der Titel beginnt mit einem Zeichen
                laufend: [
                  { id: 'u1', art: 'timer', titel: 'Tee', endeMs: w.__uhrEnde, pausiert: false, restMs: Math.max(0, (w.__uhrEnde as number) - dorfJetzt) },
                  { id: 'stoppuhr', art: 'stoppuhr', titel: 'Stoppuhr', endeMs: null, pausiert: false, restMs: dorfJetzt - (w.__stoppStart as number) },
                  // auf Wunsch ein Pomodoro: 15 von 25 Minuten Fokus sind um (die Länge der Phase steht in den Einstellungen)
                  ...(w.__pomodoro || w.__pomodoroStand !== 'aus' ? [{ id: 'pomodoro', art: 'pomodoro', titel: 'Mathe', phase: 'fokus', endeMs: dorfJetzt + 600_000, pausiert: w.__pomodoroStand === 'pause', restMs: 600_000, runde: 1 }] : []),
                  // auf Wunsch ein Wecker in gut acht Stunden (wie die Geräte-API: das Ende als Zeitpunkt)
                  ...(w.__wecker ? [{ id: 'w1', art: 'wecker', titel: 'Aufstehen', endeMs: w.__weckerEnde as number, pausiert: false, restMs: Math.max(0, (w.__weckerEnde as number) - dorfJetzt) }] : []),
                ],
                pomodoro: { fokus: 25, kurz: 5, lang: 15, langNach: 4 },
              };
            }
            if (args.art === 'post') return { mails: [{ betreff: 'Rückfrage <i>Abgabe</i>', von: 'Tutorin Anna', antwortNoetig: true, zusammenfassung: 'Fehlt 3b absichtlich?' }, { betreff: 'Rechnung', von: 'Stadtwerke', antwortNoetig: false, zusammenfassung: '' }] };
            if (args.art === 'fristen') return { fristen: [{ titel: 'Übungsblatt 7', fach: 'Analysis', faellig: new Date(Date.now() + 86_400_000).toISOString(), erledigt: false }, { titel: 'Quiz', fach: 'LinAlg', faellig: new Date(Date.now() - 3 * 86_400_000).toISOString(), erledigt: false }, { titel: 'Bericht', fach: 'Statistik', faellig: new Date(Date.now() + 9 * 86_400_000).toISOString(), erledigt: false }, { titel: 'Alt', fach: 'X', faellig: new Date(Date.now() - 86_400_000).toISOString(), erledigt: true }] };
            if (args.art === 'gewohnheiten') return { gewohnheiten: [] };
            if (args.art === 'start') return { todosHeute: 2, freigaben: 1, termin: { zeit: '14:00', titel: 'Mathe VO' }, fokus: null, buergermeister: { laeuft: false } };
            // wie die Geräte-API: Die Liste nennt nur offene To-dos – ein abgehaktes ist nach dem Neuladen weg
            if (args.art === 'todos') return { todos: todos.filter((x) => !x.erledigt) };
            // wie die Geräte-API: Termine und Fristen nach Zeit, dann die offenen To-dos von heute, dann die Gewohnheiten
            if (args.art === 'heute')
              return {
                zeilen: [
                  { art: 'termin', zeit: '08:15', text: 'Analysis UE', erledigt: true }, // schon vorbei
                  { art: 'termin', zeit: '14:00', text: 'Mathe VO', erledigt: false },
                  { art: 'frist', zeit: '23:59', id: 'frist-1', text: 'Statistik: Abgabe 3', erledigt: false },
                  ...todos.filter((x) => !x.erledigt && x.wichtig).map((x) => ({ art: 'todo', id: x.id, text: x.titel, erledigt: false })),
                  { art: 'gewohnheit', id: 'Lesen 20 min', text: 'Lesen 20 min', erledigt: !!w.__gewohnheit },
                ],
              };
            if (args.art === 'freigaben') return { freigaben: [{ id: 'f1', titel: 'Datei in Uni schreiben', gebaeude: 'Uni', text: 'Notizen ablegen' }] };
            return {};
          case 'edgar_aktion':
            if (st.langsamAktion) await pause(st.langsamAktion);
            w.__aktionFertig = ((w.__aktionFertig as number) ?? 0) + 1;
            w.__aktionFertigNr = aufrufe.length; // was danach im Protokoll steht, kam nach dem Ende der Aktion
            if (st.aktionKaputt) throw 'Das Dorf antwortet nicht.';
            {
              const { art, daten } = args as { art: string; daten: { id?: string; name?: string; erledigt: boolean } };
              if (art === 'todo_erledigt') {
                const todo = todos.find((x) => x.id === daten.id);
                if (!todo) throw 'To-do nicht gefunden.';
                todo.erledigt = daten.erledigt;
              }
              if (art === 'gewohnheit') w.__gewohnheit = daten.erledigt;
            }
            return null;
          case 'edgar_erlauben': {
            const a = haende.antrag as { nonce: string; was: string; minuten: number } | null;
            if (!a || a.nonce !== args.nonce) throw 'Diese Anfrage gilt nicht mehr.';
            haende.antrag = null;
            if (args.ja) haende.erlaubnis = { was: a.was, bis: Date.now() + a.minuten * 60_000, frei: false };
            return null;
          }
          case 'edgar_stopp':
            if (st.stoppKaputt) throw 'Der Kopf antwortet nicht.';
            zustand = 'bereit';
            return null;
          case 'edgar_weg':
            if (w.__wegKaputt) throw 'Das Dorf antwortet nicht.';
            weg = args.weg ? { weg: true, knopf: true, grund: 'du hast „Ich gehe“ gedrückt', seit: Date.now() } : { weg: false, knopf: false, grund: '', seit: null };
            return null;
          case 'edgar_hinweis_weg':
            hinweise = hinweise.filter((h) => h.schluessel !== args.schluessel);
            return null;
          case 'edgar_ablage_weg':
            ablage = null;
            ablageHinweis = null;
            return null;
          // E315: wie im Programm (Edgar::einfuegen, kreis::einfuegen) – ohne gemerktes Fenster nichts; steht auf dem
          // Knopf noch die Nummer eines alten Ziels, nichts; ohne Zeilenende am Schluss; ist das Fenster zu, vergisst
          // das Programm es; die Antwort nennt das Fenster mit seinem Titel von jetzt
          case 'edgar_einfuegen': {
            if (!ziel) throw 'Es gibt noch kein Fenster zum Einfügen – hol Edgar mit dem Kürzel aus dem Fenster, in das der Text soll.';
            // Testhilfe: Leifs Kürzel kommt aus einem anderen Fenster, während sein Finger schon unterwegs ist
            if (w.__zielSpringt) {
              ziel = { ...(w.__zielSpringt as { programm: string; titel: string }), nr: ++zielNr };
              w.__zielSpringt = null;
            }
            if (args.ziel !== ziel.nr) throw `Das Ziel hat gewechselt – der Knopf zeigt jetzt „${ziel.programm}“. Nichts eingefügt; tipp noch einmal, wenn das stimmt.`;
            const t = String(args.text).replace(/\r\n/g, '\n').replace(/[\n \t]+$/, '');
            if (!t.trim()) throw 'Da ist nichts zum Einfügen.';
            await pause(120);
            if (w.__fensterWeg) {
              ziel = null;
              throw 'Das Fenster von vorhin gibt es nicht mehr – hol Edgar noch einmal aus dem Fenster, in das der Text soll.';
            }
            ((w.__eingefuegt ??= []) as string[]).push(t);
            return ziel.titel ? `In ${ziel.programm} eingefügt („${ziel.titel}“)` : `In ${ziel.programm} eingefügt`;
          }
          case 'edgar_markiertes':
            if (w.__markiertesKaputt) throw 'Die Einstellung ließ sich nicht speichern.';
            markiertes = !!args.an;
            return null;
          case 'edgar_sprechen':
            if (sprechen === 'hoert') {
              sprechen = 'schreibt';
              setTimeout(() => { sprechen = ''; eintraege.push({ nr: ++nr, von: 'leif', text: 'Stell einen Timer auf fünf Minuten', zeit: Date.now(), quelle: 'sprache' }); }, 400);
            } else if (!sprechen) sprechen = 'hoert';
            return null;
          case 'edgar_sprechen_abbrechen':
            if (sprechen === 'hoert') sprechen = '';
            sprechenFehler = null;
            return null;
          case 'edgar_notaus':
            haende.erlaubnis = null;
            haende.antrag = null;
            return null;
          case 'edgar_pc_bild':
            return 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><rect width="160" height="90" fill="#3a6"/></svg>');
          case 'edgar_protokoll':
            return [
              { zeit: Date.now(), tat: 'klicken', text: 'Klick bei 10/20.', bild: '1.jpg' },
              { zeit: Date.now() - 60_000, tat: 'medien', text: 'weiter', bild: null },
              { zeit: Date.now() - 120_000, tat: 'lautstaerke', text: 'Spotify 30 %', bild: null },
            ];
          case 'edgar_update': {
            // wie lib.rs update_von_hand: erst fragen, dann holen – nach dem Holen startet das Programm neu (keine Antwort)
            if (w.__updateKaputt) throw 'Die Update-Prüfung hat nicht geklappt: error sending request for url (<Dorf>/programme/edgar/latest.json)';
            await pause(120);
            const neu = w.__updateNeu as string | undefined;
            if (!neu) return { stand: 'aktuell' };
            if (args.installieren) return new Promise(() => {});
            return { stand: 'neu', version: neu };
          }
          case 'edgar_pc_probe':
            // E312: wie griffe::probe im Programm
            if (w.__probeKaputt) throw 'Die Probe ließ sich nicht starten.';
            await pause(150);
            return {
              zeilen: [
                { teil: 'System', ok: null, text: 'windows x86_64 · Programm 0.1.0' },
                { teil: 'Fenster', ok: true, text: '7 offen (7 mit Kennung, 1 gesperrt), vorn: <b>chrome</b>' },
                { teil: 'Medien', ok: true, text: 'Spotify, spielt, Titel lesbar' },
                { teil: 'Mixer', ok: false, text: 'Kein Zugriff auf die Tongeräte: 0x80070005' },
                { teil: 'Tempo', ok: null, text: 'claude läuft nach 1,2 s · erstes Wort nach 3,4 s · fertig nach 8,1 s · 2 Werkzeuge' },
              ],
              bericht: 'Edgar PC-Probe\n[--] System: windows x86_64 · Programm 0.1.0\n[FEHLER] Mixer: Kein Zugriff auf die Tongeräte: 0x80070005',
            };
          case 'edgar_dauer': {
            // wie lesen::dauer_speichern/kandidaten: Was nie ohne Fragen darf, kommt nicht auf die Liste
            const nie: string[] = [];
            if (args.text != null) {
              const gut: string[] = [];
              for (const z of String(args.text).split('\n').map((x) => x.trim()).filter(Boolean)) (/chrome|terminal|agentendorf|edgar/i.test(z) ? nie : gut).push(z);
              dauer = gut.length ? gut.join('\n') + '\n' : '';
            }
            return { eigene: dauer, offen: ['Spotify', 'Steam', '<b>Discord</b>'], nie };
          }
          case 'edgar_sperrliste':
            return { eigene: '', eingebaut: ['bitwarden', '=edgar'], kuerzel: 'CommandOrControl+Shift+Alt+Space' };
          case 'edgar_buehne':
            buehne = args.karte ?? null;
            buehneNr++;
            return null;
          // E313: Widgets – Regal, Käfig-Stand, Brücke (wie widgets::Bruecke::tun: geprüft wird im Programm)
          case 'edgar_widgets':
            return { liste: Object.entries(widgets).map(([name, x]) => ({ name, titel: x.titel, rechte: x.rechte, offen: x.offen, eingebaut: x.eingebaut })), kaefig, probe: kaefig === null ? `http://edgar-widget.kaefig/${st.kaefigOffen ? 'offen' : 'probe'}?k=${++karteNr}` : null };
          case 'edgar_widget_probe':
            kaefig = [...(args.offen as string[])];
            return { dicht: kaefig.length === 0, offen: kaefig };
          case 'edgar_widget': {
            const x = widgets[String(args.name)];
            if (!x) throw 'Dieses Widget gibt es nicht mehr.';
            return { name: args.name, titel: x.titel, rechte: x.rechte, offen: x.offen, eingebaut: x.eingebaut, kaefig, adresse: kaefig && !kaefig.length ? `http://edgar-widget.kaefig/w/${args.name}?k=${++karteNr}&t=${args.hell ? 'hell' : 'dunkel'}&s=${args.schrift}` : undefined };
          }
          case 'edgar_widget_tun': {
            const x = widgets[String(args.name)];
            if (!x) throw 'Dieses Widget gibt es nicht.';
            const darf = (recht: string) => {
              if (!x.rechte.includes(recht)) throw `Dieses Widget hat das Recht „${recht}“ nicht.`;
              if (x.offen.includes(recht)) throw 'Das hat Leif diesem Widget noch nicht erlaubt.';
            };
            const a = args.daten as { quelle?: string; griff?: string; daten?: Record<string, unknown>; wert?: unknown };
            if (args.art === 'lesen') {
              if (a.quelle === 'medien') { darf('medien'); return w.__ohneMedien ? null : medien; }
              if (a.quelle === 'mixer') { darf('mixer'); return mixer; }
              if (a.quelle === 'programme') { darf('programme'); return [{ id: 'steam:1086940', name: "Baldur's Gate 3", art: 'steam' }]; }
              if (a.quelle === 'dorf:todos') { darf('dorf'); return { todos: todos.filter((t) => !t.erledigt) }; }
              throw 'Unbekannte Quelle.';
            }
            if (args.art === 'tun') {
              const d = a.daten ?? {};
              if (a.griff === 'medien') {
                darf('medien');
                medien.spielt = d.tat === 'pause' ? false : d.tat === 'spielen' ? true : d.tat === 'umschalten' ? !medien.spielt : medien.spielt;
              } else if (a.griff === 'lautstaerke') {
                darf('mixer');
                const r = d.ziel === 'gesamt' ? mixer.gesamt : mixer.programme.find((p) => p.id === d.ziel);
                if (!r) throw 'Dafür gibt es gerade keinen Regler.';
                if (typeof d.wert === 'number') r.wert = d.wert;
                if (typeof d.stumm === 'boolean') r.stumm = d.stumm;
              } else if (a.griff === 'starten') darf('programme');
              else if (a.griff === 'oeffnen') darf('oeffnen');
              else throw 'Unbekannter Griff.';
              return { ok: true };
            }
            if (args.art === 'merke') { x.merk = a.wert; return { ok: true }; }
            if (args.art === 'gemerkt') return x.merk ?? null;
            throw 'Unbekannte Bitte.';
          }
          case 'edgar_widget_erlauben': {
            const x = widgets[String(args.name)];
            if (!x) throw 'Dieses Widget gibt es nicht.';
            if (!args.ja) x.rechte = x.rechte.filter((r) => !x.offen.includes(r));
            x.offen = [];
            return null;
          }
          // E314: Griffbrett – wie Edgar::knopf_druecken/knopf_entscheiden/knopf_loeschen im Programm
          case 'edgar_knopf': {
            const k = knoepfe.find((x) => x.id === args.id);
            if (!k) throw 'Diesen Knopf gibt es nicht mehr.';
            const tun = async () => {
              // Testhilfe: Der Knopf braucht so lange (ein langsames Dorf, ein Programm, das startet)
              if (w.__knopfPause) await pause(w.__knopfPause as number);
              if (w.__knopfKaputt) throw `Schritt 1 (${k.schritte[0]}): Das Dorf antwortet nicht.`;
              if (k.id === 'pomodoro') {
                // wie sofort.rs (Tat::Pomodoro): Ein laufender bleibt, ein angehaltener geht weiter – nie von vorn
                const vorher = w.__pomodoroStand;
                w.__pomodoroStand = 'laeuft';
                aufBuehne('uhren');
                return vorher === 'laeuft' ? 'Pomodoro läuft schon' : vorher === 'pause' ? 'Pomodoro läuft weiter' : 'Pomodoro läuft';
              }
              // nur eine Karte gezeigt: keine Ansage (wie im Programm)
              if (!k.eigen) { aufBuehne(k.id); return ''; }
              if (k.tut?.karte) aufBuehne(k.tut.karte);
              // ein späterer Schritt scheitert: Was davor geschah, gilt (Bühne) und steht in der Meldung
              if (k.tut?.fehler) throw `${k.tut.text} – dann: ${k.tut.fehler}`;
              return k.tut?.text ?? '';
            };
            const lauf = knopfKette.then(tun, tun);
            knopfKette = lauf.catch(() => undefined);
            return lauf;
          }
          case 'edgar_knopf_entscheiden': {
            const v = knopfVorschlag;
            if (!v) throw 'Der Vorschlag ist nicht mehr da.';
            if (v.kennung !== args.kennung) throw 'Der Vorschlag hat sich eben geändert – sieh ihn dir noch einmal an.';
            knopfVorschlag = null;
            if (args.ja) {
              const { ersetzt: _ersetzt, kennung: _kennung, ...k } = v;
              const i = knoepfe.findIndex((x) => x.id === k.id);
              if (i >= 0) knoepfe[i] = k;
              else knoepfe.push(k);
            }
            neu('hinweis', `Knopf „${v.titel}“ ${args.ja ? (v.ersetzt ? 'ersetzt' : 'angelegt') : 'nicht angelegt'}.`);
            return null;
          }
          case 'edgar_knopf_loeschen': {
            const i = knoepfe.findIndex((x) => x.id === args.id && x.eigen);
            if (i < 0) throw 'Diesen Knopf gibt es nicht (mehr).';
            knoepfe.splice(i, 1);
            return null;
          }
          case 'edgar_widget_loeschen':
            if (widgets[String(args.name)]?.eingebaut !== false) throw 'Dieses Widget lässt sich nicht löschen.';
            delete widgets[String(args.name)];
            return null;
          default:
            return null;
        }
      },
    };
  }, stand);
  await page.goto(SEITE);
  // erst weiter, wenn die Figur steht (3D gezeichnet oder flach) – der Start der 3D-Figur ist das Teuerste
  await expect(page.locator('#app')).toHaveClass(/mit3d|ohne3d/, { timeout: 45_000 });
}

const aufrufe = (page: Page) => page.evaluate(() => (window as unknown as { __aufrufe: { befehl: string; args: unknown }[] }).__aufrufe);
const box = async (page: Page, sel: string) => (await page.locator(sel).boundingBox())!;
/** Edgar zeigt etwas auf der Bühne (wie nach dem Werkzeug `zeigen`) */
const zeigeKarte = (page: Page, karte: Record<string, unknown>) => page.evaluate((k) => (window as unknown as { __TAURI_INTERNALS__: { invoke(b: string, a: unknown): Promise<unknown> } }).__TAURI_INTERNALS__.invoke('edgar_buehne', { karte: k }), karte);
/** die Bitten, die Widgets über die Brücke geschickt haben (ohne das ständige Lesen) */
const bitten = async (page: Page, art = 'tun') => (await aufrufe(page)).filter((a) => a.befehl === 'edgar_widget_tun' && (a.args as { art: string }).art === art).map((a) => (a.args as { daten: unknown }).daten);

test.beforeEach(({}, info) => {
  test.skip(info.project.name === 'handy', 'Edgar lebt am PC');
  seitenFehler.length = 0;
  kanarie.length = 0;
  eigeneWidgets.clear();
});
test.afterEach(() => {
  expect(seitenFehler, 'in der Seite ist unbemerkt etwas schiefgegangen').toEqual([]);
});

test('E297: ohne claude und Kopplung öffnet die Einrichtung mit Anleitung', async ({ page }) => {
  await oeffnen(page, { gekoppelt: false, claude: null });
  await expect(page.getByRole('heading', { name: 'Edgar einrichten' })).toBeVisible();
  await expect(page.locator('#claude-befehl')).toContainText('irm https://claude.ai/install.ps1 | iex');
  await expect(page.locator('#k-adresse')).toHaveValue('https://dorf.example');
  await page.locator('#k-code').fill('123456');
  await page.getByRole('button', { name: 'Koppeln' }).click();
  expect((await aufrufe(page)).find((a) => a.befehl === 'edgar_koppeln')?.args).toEqual({ adresse: 'https://dorf.example', code: '123456' });
});

for (const lage of ['quer', 'hochkant'] as const) {
  test(`E297: Edgar ${lage} – Chat, Taten, Karte auf der Bühne, Klicks`, async ({ page }) => {
    await page.setViewportSize(lage === 'quer' ? { width: 1600, height: 450 } : { width: 450, height: 1600 });
    await oeffnen(page, { gekoppelt: true, claude: 'C:\\Users\\leif\\.local\\bin\\claude.exe' });
    await expect(page.locator('#einrichtung')).toBeHidden();
    await expect(page.locator('#status')).toContainText('14:00 Mathe VO');
    // Anordnung
    const [z, c, b] = [await box(page, '#zimmer'), await box(page, '#chat'), await box(page, '#buehne')];
    if (lage === 'quer') {
      expect(z.x + z.width).toBeLessThanOrEqual(c.x);
      expect(c.x + c.width).toBeLessThanOrEqual(b.x);
    } else {
      expect(z.y + z.height).toBeLessThanOrEqual(b.y);
      expect(b.y + b.height).toBeLessThanOrEqual(c.y);
    }
    await page.locator('#text').fill('Schreib Tee kaufen auf und zeig mir die To-dos');
    await page.locator('#text').press('Enter');
    await expect(page.locator('.nachricht.leif')).toHaveText('Schreib Tee kaufen auf und zeig mir die To-dos');
    await expect(page.locator('.tat').first()).toHaveText('To-do: Tee kaufen');
    await expect(page.locator('.tat svg.ikon').first()).toBeVisible();
    await expect(page.locator('.nachricht.edgar strong')).toHaveText('Tee kaufen');
    await expect(page.locator('.nachricht.edgar li')).toHaveCount(2);
    // fremder Text bleibt Text
    await expect(page.locator('.nachricht.edgar')).toContainText('<img src=x');
    await expect(page.locator('.nachricht.edgar img')).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { __boese?: number }).__boese)).toBeUndefined();
    // Bühne
    await expect(page.locator('#buehne-titel')).toHaveText('Deine To-dos');
    await expect(page.locator('#buehne-inhalt li')).toHaveCount(2);
    if (lage === 'hochkant') {
      // hochkant nimmt die Karte nur, was sie braucht (höchstens 40 %) – der Rest gehört dem Gespräch
      const [b2, c2] = [await box(page, '#buehne'), await box(page, '#chat')];
      expect(b2.height).toBeLessThan(1600 * 0.4 + 2);
      expect(c2.height).toBeGreaterThan(b2.height * 1.5);
    }
    await page.locator('#buehne-inhalt li').first().locator('button.haken').click();
    await expect(page.locator('#buehne-inhalt li').first()).toHaveClass(/erledigt/);
    expect((await aufrufe(page)).find((a) => a.befehl === 'edgar_aktion')?.args).toEqual({ art: 'todo_erledigt', daten: { id: 'Marktplatz/todos/2026-12-17_0810_mathe-uebung-3.md', erledigt: true } });
    if (process.env.E2E_BILDER) await page.screenshot({ path: `${process.env.E2E_BILDER}/edgar-programm-${lage}.png` });
    // Bühne leeren → Uhr
    await page.locator('#buehne-leeren').click();
    await expect(page.locator('#buehne-titel')).toHaveText('Bühne');
    await expect(page.locator('.buehne-leer .gross')).toHaveText(/^\d\d:\d\d$/);
  });
}

test('E297: Freigaben nur per Klick von Leif', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 450 });
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  await page.evaluate(() => (window as unknown as { __TAURI_INTERNALS__: { invoke: (b: string, a: unknown) => Promise<unknown> } }).__TAURI_INTERNALS__.invoke('edgar_buehne', { karte: { art: 'freigaben', titel: '' } }));
  await expect(page.locator('#buehne-titel')).toHaveText('Freigaben');
  // „Ja“ fragt erst nach (eigene Rückfrage, kein Browser-Dialog) – Abbrechen tut nichts
  await page.locator('#buehne').getByRole('button', { name: 'Ja' }).click();
  await expect(page.locator('#dialog')).toContainText('Freigeben?');
  await page.locator('#dialog').getByRole('button', { name: 'Abbrechen' }).click();
  await expect(page.locator('#dialog')).toBeHidden();
  expect((await aufrufe(page)).some((a) => a.befehl === 'edgar_aktion')).toBe(false);
  await page.locator('#buehne').getByRole('button', { name: 'Nein' }).click();
  await expect.poll(async () => (await aufrufe(page)).find((a) => a.befehl === 'edgar_aktion')?.args).toEqual({ art: 'freigabe', daten: { id: 'f1', entscheidung: 'nein' } });
  await page.locator('#buehne').getByRole('button', { name: 'Ja' }).click();
  await page.locator('#dialog').getByRole('button', { name: 'Freigeben' }).click();
  await expect.poll(async () => (await aufrufe(page)).filter((a) => a.befehl === 'edgar_aktion').at(-1)?.args).toEqual({ art: 'freigabe', daten: { id: 'f1', entscheidung: 'ja' } });
});

test('E298: Edgar fragt, Leif erlaubt – Hände am PC mit Live-Bild und Not-Aus', async ({ page }) => {
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  await page.evaluate(() => {
    const h = (window as unknown as { __haende: Record<string, unknown> }).__haende;
    h.antrag = { nonce: 'n1', was: 'Steam öffnen und <b>Dota</b> starten', minuten: 10, zeit: Date.now() };
  });
  const hand = page.locator('#hand');
  await expect(hand).toContainText('Edgar möchte an deinen PC');
  await expect(hand).toContainText('<b>Dota</b>'); // fremder Text nie als HTML
  await hand.getByRole('button', { name: 'Erlauben' }).click();
  await expect(hand).toContainText('Hände am PC');
  await expect(hand).toHaveClass(/aktiv/);
  expect((await aufrufe(page)).find((a) => a.befehl === 'edgar_erlauben')?.args).toEqual({ nonce: 'n1', ja: true });
  await expect(page.locator('#app')).toHaveAttribute('data-steuer', 'an');
  // erstes Bild kommt → Bühne zeigt es
  await page.evaluate(() => {
    const h = (window as unknown as { __haende: Record<string, unknown> }).__haende;
    h.letztes = { zeit: Date.now(), tat: 'ansehen', text: '', bild: '5.jpg' };
  });
  await expect(page.locator('#buehne-titel')).toHaveText('Am Steuer');
  await expect(page.locator('.pc-bild img')).toBeVisible();
  if (process.env.E2E_BILDER) await page.screenshot({ path: path.join(process.env.E2E_BILDER, 'edgar-steuer.png') });
  await hand.getByRole('button', { name: 'Not-Aus' }).click();
  await expect(hand).toBeHidden();
  await expect(page.locator('#buehne-titel')).not.toHaveText('Am Steuer');
  expect((await aufrufe(page)).some((a) => a.befehl === 'edgar_notaus')).toBe(true);
});

test('E298: Nein, freie Hand nur nach Rückfrage, Protokoll', async ({ page }) => {
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  await page.evaluate(() => {
    const h = (window as unknown as { __haende: Record<string, unknown> }).__haende;
    h.antrag = { nonce: 'n2', was: 'Mails aufräumen', minuten: 5, zeit: Date.now() };
  });
  await page.locator('#hand').getByRole('button', { name: 'Nein' }).click();
  await expect(page.locator('#hand')).toBeHidden();
  expect((await aufrufe(page)).find((a) => a.befehl === 'edgar_erlauben')?.args).toEqual({ nonce: 'n2', ja: false });
  await page.locator('#knopf-einstellungen').click();
  await expect(page.locator('#notaus-kuerzel')).toHaveText('Strg+Umschalt+Alt+Leertaste');
  await page.getByRole('button', { name: '30 min' }).click();
  await expect(page.locator('#dialog')).toContainText('30 Minuten freie Hand?');
  await page.keyboard.press('Escape'); // Escape = nein
  await expect(page.locator('#dialog')).toBeHidden();
  await expect(page.locator('#einrichtung')).toBeVisible();
  expect((await aufrufe(page)).some((a) => a.befehl === 'edgar_freie_hand')).toBe(false);
  await page.getByRole('button', { name: '30 min' }).click();
  await page.locator('#dialog').getByRole('button', { name: 'Erlauben' }).click();
  await expect.poll(async () => (await aufrufe(page)).find((a) => a.befehl === 'edgar_freie_hand')?.args).toEqual({ minuten: 30 });
  await page.locator('#knopf-einstellungen').click();
  await page.getByRole('button', { name: 'Protokoll' }).click();
  await expect(page.locator('#buehne-titel')).toHaveText('Protokoll (7 Tage)');
  await expect(page.locator('.protokoll')).toContainText('Klick bei 10/20.');
  await page.waitForTimeout(1500); // bleibt stehen, auch wenn abgefragt wird
  await expect(page.locator('#buehne-titel')).toHaveText('Protokoll (7 Tage)');
});

test('E312: direkte Griffe stehen in Worten im Verlauf; PC-Probe mit Bericht zum Kopieren; Tempo der letzten Antwort', async ({ page }) => {
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  // Edgars Griffe als lesbare Zeilen – auch wenn das Modell Unsinn mitschickt
  await page.evaluate(() => {
    const e = (window as unknown as { __eintrag: (von: string, text: string, karte?: unknown) => void }).__eintrag;
    e('werkzeug', 'pc_medien', { tat: 'pause' });
    e('werkzeug', 'pc_medien', {});
    e('werkzeug', 'pc_lautstaerke', { ziel: 'spotify', wert: 30 });
    e('werkzeug', 'pc_lautstaerke', { aendern: -10 });
    e('werkzeug', 'pc_lautstaerke', { stumm: true });
    e('werkzeug', 'pc_oeffnen', { adresse: 'https://open.spotify.com/album/1?x=<img src=x onerror="window.__boese=1">' });
    e('werkzeug', 'pc_fenster_holen', { fenster: 'Spotify', tat: 'links' });
    e('werkzeug', 'pc_folge', { schritte: [{ tat: 'klicken', x: 1, y: 2 }] });
    e('werkzeug', 'pc_lautstaerke', { ziel: { boese: 1 }, wert: [1] });
  });
  const taten = page.locator('#verlauf .tat');
  await expect(taten).toHaveCount(9);
  await expect(taten).toHaveText([
    'hält die Wiedergabe an',
    'schaut, was läuft',
    'Lautstärke (spotify) auf 30 %',
    'leiser',
    'Ton aus',
    'öffnet open.spotify.com im Browser',
    'nach links: Spotify',
    'mehrere Schritte am Stück',
    'schaut auf den Mixer',
  ]);
  expect(await page.evaluate(() => (window as unknown as { __boese?: number }).__boese)).toBeUndefined();

  // Einstellungen: ohne Antwort seit dem Start steht da, was die Probe tut – danach das Tempo der letzten Antwort
  await page.locator('#knopf-einstellungen').click();
  await expect(page.locator('#tempo-text')).toContainText('Prüft Bildschirme');
  await page.getByRole('button', { name: 'Fertig' }).click();
  await page.evaluate(() => {
    const w = window as unknown as { __zeiten: unknown[]; __antwort: (t: string) => void };
    w.__zeiten = [{ wann: Date.now(), laeuftMs: 1200, wortMs: 3400, fertigMs: 8100, werkzeuge: 2 }];
    w.__antwort('Fertig.');
  });
  await expect(page.locator('#verlauf .edgar').last()).toContainText('Fertig.');
  await page.locator('#knopf-einstellungen').click();
  await expect(page.locator('#tempo-text')).toHaveText('Letzte Antwort: erstes Wort nach 3,4 s, fertig nach 8,1 s.');

  // die Probe läuft auf der Bühne: erst „prüft“, dann jede Zeile mit Stand – fremder Text bleibt Text
  await page.getByRole('button', { name: 'PC-Probe' }).click();
  await expect(page.locator('#einrichtung')).toBeHidden();
  await expect(page.locator('#buehne-titel')).toHaveText('PC-Probe');
  await expect(page.locator('#buehne-inhalt')).toContainText('Edgar prüft');
  const zeilen = page.locator('.probe .eintrag');
  await expect(zeilen).toHaveCount(5);
  await expect(zeilen.nth(1)).toHaveAttribute('data-ok', 'ja');
  await expect(zeilen.nth(1)).toContainText('vorn: <b>chrome</b>');
  await expect(zeilen.nth(3)).toHaveAttribute('data-ok', 'nein');
  await expect(zeilen.nth(0)).toHaveAttribute('data-ok', 'egal');
  await expect(page.locator('.probe b')).toHaveCount(0);
  // der Bericht wird kopiert (Leif schickt ihn weiter) – die Testseite hat keine Zwischenablage, also beim Kopieren mitlesen
  await page.evaluate(() => {
    document.addEventListener('copy', () => {
      (window as unknown as { __kopiert: string }).__kopiert = (document.activeElement as HTMLTextAreaElement | null)?.value ?? '';
    });
  });
  await page.getByRole('button', { name: 'Bericht kopieren' }).click();
  await expect(page.getByRole('button', { name: 'Kopiert' })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __kopiert?: string }).__kopiert)).toContain('[FEHLER] Mixer: Kein Zugriff');
  await expect(page.getByRole('button', { name: 'Bericht kopieren' })).toBeVisible();
  // sie bleibt stehen, auch wenn das Fenster weiter abfragt
  await page.waitForTimeout(1200);
  await expect(page.locator('#buehne-titel')).toHaveText('PC-Probe');
  // geht sie nicht, steht der Grund da – und „Noch einmal“ gibt es nach einer gelungenen wieder
  await page.evaluate(() => { (window as unknown as { __probeKaputt: boolean }).__probeKaputt = true; });
  await page.getByRole('button', { name: 'Noch einmal' }).click();
  await expect(page.locator('#buehne-inhalt .karten-fehler')).toHaveText('Die Probe ließ sich nicht starten.');

  // Protokoll: die neuen Taten haben Wort und Zeichen
  await page.locator('#knopf-einstellungen').click();
  await page.getByRole('button', { name: 'Protokoll' }).click();
  await expect(page.locator('.protokoll .eintrag')).toHaveCount(3);
  await expect(page.locator('.protokoll .eintrag').nth(1)).toContainText('Wiedergabe: weiter');
  await expect(page.locator('.protokoll .eintrag').nth(2)).toContainText('Lautstärke: Spotify 30 %');
});

test('E299: 3D-Figur läuft, begrüßt Leif und folgt dem Zustand; ohne WebGL übernimmt die flache Figur', async ({ page, browser }) => {
  await page.setViewportSize({ width: 1600, height: 450 });
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  await expect(page.locator('#app')).toHaveClass(/mit3d/, { timeout: 20_000 });
  await expect(page.locator('canvas#figur3d')).toBeVisible();
  await expect(page.locator('#figur')).toBeHidden();
  type Figur = { stand: () => { zustand: string; bilder: number; aktion: string | null } };
  const figur = () => page.evaluate(() => (window as unknown as { __edgarFigur: Figur }).__edgarFigur.stand());
  await expect.poll(async () => (await figur()).bilder).toBeGreaterThan(2);
  await expect(page.locator('#blase')).toHaveText(/Hallo Leif!|Noch wach\?/);
  // es ist wirklich etwas gezeichnet (nicht nur eine leere Leinwand)
  const farbig = await page.evaluate(async () => {
    const c = document.querySelector('canvas#figur3d') as HTMLCanvasElement;
    // WebGL leert die Leinwand nach jedem Bild → frisch zeichnen und im selben Zug kopieren
    (window as unknown as { __edgarFigur: { vor: (s: number) => void } }).__edgarFigur.vor(0.02);
    const bild = await createImageBitmap(await new Promise<Blob>((r) => c.toBlob((b) => r(b!))));
    const k = new OffscreenCanvas(bild.width, bild.height).getContext('2d')!;
    k.drawImage(bild, 0, 0);
    const d = k.getImageData(0, 0, bild.width, bild.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i]! > 200) n++;
    return n / (d.length / 4);
  });
  expect(farbig).toBeGreaterThan(0.03);
  // Zustand des Kopfs → Figur und Anzeige im Chat-Kopf
  await page.locator('#text').fill('Hallo');
  await page.locator('#text').press('Enter');
  await expect.poll(async () => (await figur()).zustand).toBe('denkt');
  await expect(page.locator('#zustand-text')).toHaveText('denkt nach …');
  await expect(page.locator('.nachricht.edgar strong')).toHaveText('Tee kaufen');
  await expect(page.locator('#app')).toHaveAttribute('data-kopf', 'bereit');
  if (process.env.E2E_BILDER) await page.screenshot({ path: path.join(process.env.E2E_BILDER, 'edgar-3d.png') });

  // ohne WebGL: flache Figur, alles andere geht
  const seite = await browser.newPage({ viewport: { width: 1600, height: 450 } });
  await seite.addInitScript(() => {
    const echt = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, art: string, ...rest: unknown[]) {
      return /webgl/.test(art) ? null : (echt as (...a: unknown[]) => unknown).call(this, art, ...rest);
    } as typeof echt;
  });
  await oeffnen(seite, { gekoppelt: true, claude: '/usr/bin/claude' });
  await expect(seite.locator('#app')).toHaveClass(/ohne3d/, { timeout: 20_000 });
  await expect(seite.locator('#figur')).toBeVisible();
  await expect(seite.locator('#status')).toContainText('14:00 Mathe VO');
  await seite.close();
});

test('E299: Nachricht steht sofort da, Antwort fließt in derselben Blase, Fehler holt den Text zurück', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 450 });
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude', langsamSenden: 700 });
  await expect(page.locator('#status')).toContainText('Mathe VO');
  await expect(page.locator('#senden')).toBeDisabled();
  await page.locator('#text').fill('Was steht an?');
  await expect(page.locator('#senden')).toBeEnabled();
  await page.locator('#text').press('Enter');
  // noch bevor das Programm geantwortet hat
  await expect(page.locator('.nachricht.leif.offen')).toHaveText('Was steht an?');
  await expect(page.locator('#text')).toHaveValue('');
  await expect(page.locator('.nachricht.leif')).toHaveCount(1);
  await expect(page.locator('.nachricht.leif.offen')).toHaveCount(0);
  await expect(page.locator('.nachricht.edgar strong')).toHaveText('Tee kaufen');
  await expect(page.locator('.nachricht.leif')).toHaveCount(1); // nicht doppelt
  // entstehende Antwort: eine Blase, die wächst – und am Ende dieselbe bleibt
  type Hilfen = { __live: (t: string) => void; __antwort: (t: string) => void };
  await page.evaluate(() => (window as unknown as Hilfen).__live('Ich schaue'));
  const liveBlase = page.locator('.nachricht.edgar.live');
  await expect(liveBlase).toHaveText('Ich schaue');
  await liveBlase.evaluate((k) => ((k as HTMLElement).dataset.marke = 'dieselbe'));
  await page.evaluate(() => (window as unknown as Hilfen).__live('Ich schaue **gleich** nach <i>x</i>'));
  await expect(liveBlase).toHaveText('Ich schaue gleich nach <i>x</i>');
  await expect(liveBlase.locator('i')).toHaveCount(0); // fremder Text bleibt Text
  await page.evaluate(() => (window as unknown as Hilfen).__antwort('Ich schaue **gleich** nach. Fertig!'));
  await expect(page.locator('.nachricht.edgar[data-marke="dieselbe"]')).toHaveText('Ich schaue gleich nach. Fertig!');
  await expect(page.locator('.nachricht.edgar.live')).toHaveCount(0);
  await expect(page.locator('.nachricht.edgar')).toHaveCount(2);
  // Senden scheitert → Nachricht verschwindet, Text ist wieder im Feld, Fehler steht da
  await page.locator('#text').fill('Noch was [kaputt]');
  await page.locator('#text').press('Enter');
  await expect(page.locator('.nachricht.fehler')).toContainText('schon zehn Sachen');
  await expect(page.locator('#text')).toHaveValue('Noch was [kaputt]');
  await expect(page.locator('.nachricht.leif')).toHaveCount(1);
});

test('E299: Fenster wartet auf Neues statt im Takt zu fragen – auch mit einem älteren Programm ohne Kennung', async ({ page, browser }) => {
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  await expect(page.locator('#status')).toContainText('Mathe VO');
  const fragen = async (p: Page) => (await aufrufe(p)).filter((a) => a.befehl === 'edgar_neues');
  await page.waitForTimeout(600);
  const vorher = (await fragen(page)).length;
  await page.waitForTimeout(3000);
  const ruhig = (await fragen(page)).length - vorher;
  expect(ruhig, 'in Ruhe höchstens eine Abfrage je Wartezeit').toBeLessThanOrEqual(4);
  const letzte = (await fragen(page)).at(-1)!.args as { kennung: string | null; warten: number };
  expect(letzte.warten).toBe(1500);
  expect(letzte.kennung).toBeTruthy();
  // eine Änderung kommt trotzdem sofort an: Sie beendet die offene Abfrage (nicht erst der nächste Takt)
  const geweckt = () => page.evaluate(() => ((window as unknown as { __geweckt?: number }).__geweckt ?? 0));
  const davor = await geweckt();
  await page.evaluate(async () => {
    const w = window as unknown as { __haende: Record<string, unknown>; __offen?: number; __neuesRufe?: number };
    // (im Programm entsteht ein Antrag nur während eines Zugs – dort läuft der 200-ms-Takt; der Nachbau weckt immer)
    // gleich am Anfang einer FRISCHEN offenen Abfrage – in deren letzten Millisekunden zählte das Ende als Ablauf
    // der Wartezeit, nicht als Wecken (auf einem langsamen CI-Rechner ist das passiert)
    const start = w.__neuesRufe ?? 0;
    while ((w.__neuesRufe ?? 0) === start || !w.__offen) await new Promise((r) => setTimeout(r, 5));
    w.__haende.antrag = { nonce: 'n9', was: 'Rechner öffnen', minuten: 5, zeit: Date.now() };
  });
  await expect(page.locator('#hand')).toContainText('Rechner öffnen');
  await expect.poll(geweckt).toBeGreaterThan(davor);

  // älteres Programm: antwortet sofort und ohne Kennung → die Seite fragt in ruhigem Takt, nicht im Kreis
  const alt = await browser.newPage();
  await oeffnen(alt, { gekoppelt: true, claude: '/usr/bin/claude', alt: true });
  await expect(alt.locator('#status')).toContainText('Mathe VO');
  await alt.waitForTimeout(600);
  const a = (await fragen(alt)).length;
  await alt.waitForTimeout(3000);
  expect((await fragen(alt)).length - a).toBeLessThanOrEqual(6);
  await alt.locator('#text').fill('Hallo');
  await alt.locator('#text').press('Enter');
  await expect(alt.locator('.nachricht.edgar strong')).toHaveText('Tee kaufen');
  await alt.close();
});

test('E299: Aussehen – hell/dunkel und Größe je Gerät, ohne Emoji in der Oberfläche', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  await expect(page.locator('#status')).toContainText('Mathe VO');
  const grund = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const dunkel = await grund();
  await page.locator('#knopf-einstellungen').click();
  await page.locator('#e-farbe').getByRole('button', { name: 'Hell' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-farbe', 'hell');
  expect(await grund()).not.toBe(dunkel);
  await page.locator('#e-groesse button[data-wert="115"]').click();
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe('17.25px');
  // bleibt nach dem Neuladen – und gilt schon vor dem ersten Bild (start.js)
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-farbe', 'hell');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe('17.25px');
  await page.locator('#knopf-einstellungen').click();
  await expect(page.locator('#e-farbe button[aria-pressed="true"]')).toHaveText('Hell');
  await page.keyboard.press('Escape');
  await expect(page.locator('#einrichtung')).toBeHidden();
  // Symbole sind Zeichnungen, keine Emoji
  const text = await page.locator('#app').innerText();
  expect(text).not.toMatch(/\p{Extended_Pictographic}/u);
});

test('E299: Ruhe-Bühne zeigt den Tag; ein Haken springt sofort um und zurück, wenn es im Dorf nicht klappt', async ({ page, browser }) => {
  await page.setViewportSize({ width: 1600, height: 450 });
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude', langsamAktion: 4000 });
  // Ruhe: große Uhr, daneben „Heute“ – die kleine Uhr im Zimmer wäre doppelt, der Kopf der Bühne ist weg
  await expect(page.locator('.buehne-leer .gross')).toHaveText(/^\d\d:\d\d$/);
  await expect(page.locator('.ruhe-heute li')).toHaveCount(5);
  await expect(page.locator('.ruhe-heute')).toContainText('Mathe VO');
  // der Termin von heute früh ist blass, nicht durchgestrichen (das sähe aus wie abgesagt)
  await expect(page.locator('.ruhe-heute li').first()).toHaveClass('vorbei');
  // nach Art geordnet: Termine (samt Frist) · To-dos · Gewohnheiten
  await expect(page.locator('.ruhe-heute .gruppen-kopf')).toHaveText(['Termine', 'To-dos', 'Gewohnheiten']);
  await expect(page.locator('.ruhe-heute .heute-gruppe').first().locator('li')).toHaveCount(3);
  await expect(page.locator('.buehne-kopf')).toBeHidden();
  await expect(page.locator('.kopfzeile .zeit')).toHaveCSS('opacity', '0');
  // Haken: sofort erledigt, obwohl das Dorf noch nicht geantwortet hat
  const zeile = page.locator('.ruhe-heute li').nth(3);
  await zeile.locator('button.haken').click();
  await expect(zeile).toHaveClass(/erledigt/);
  await expect(zeile.locator('button.haken')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => (window as unknown as { __aktionFertig?: number }).__aktionFertig ?? 0), 'der Haken wartet nicht aufs Dorf').toBe(0);
  await expect.poll(async () => (await aufrufe(page)).find((a) => a.befehl === 'edgar_aktion')?.args).toEqual({ art: 'todo_erledigt', daten: { id: 'Marktplatz/todos/2026-12-17_0810_mathe-uebung-3.md', erledigt: true } });
  // nach dem Neuladen bleibt er erledigt stehen, obwohl das Dorf ihn nicht mehr nennt (E303: ein Fehlgriff lässt sich
  // zurücknehmen): erst die Aktion, dann ein neuer Abruf von „Heute“
  await expect.poll(() => page.evaluate(() => (window as unknown as { __aktionFertig?: number }).__aktionFertig ?? 0)).toBe(1);
  // (nicht „Zähler vorher/nachher“: Zwischen dem Ende der Aktion und dem Ablesen kann der Abruf schon passiert sein)
  const heuteNachAktion = () =>
    page.evaluate(() => {
      const w = window as unknown as { __aktionFertigNr?: number; __aufrufe: { befehl: string; args: { art?: string } }[] };
      return w.__aktionFertigNr !== undefined && w.__aufrufe.slice(w.__aktionFertigNr).some((a) => a.befehl === 'edgar_dorf' && a.args.art === 'heute');
    });
  await expect.poll(heuteNachAktion).toBe(true);
  await page.waitForTimeout(300);
  await expect(page.locator('.ruhe-heute li')).toHaveCount(5);
  await expect(page.locator('.ruhe-heute li').nth(3)).toHaveClass(/erledigt/);
  await expect(page.locator('.ruhe-heute li').nth(3)).toContainText('Mathe Übung 3');
  await expect(page.locator('.ruhe-heute li').nth(3).locator('button.haken')).toHaveAttribute('aria-pressed', 'true');

  // klappt es im Dorf nicht: Haken springt zurück, eigene Meldung
  const zwei = await (await browser.newContext({ viewport: { width: 1600, height: 450 } })).newPage();
  await oeffnen(zwei, { gekoppelt: true, claude: '/usr/bin/claude', aktionKaputt: true });
  const z2 = zwei.locator('.ruhe-heute li').nth(3);
  await z2.locator('button.haken').click();
  await expect(zwei.locator('#dialog')).toContainText('Das hat nicht geklappt');
  await expect(z2).not.toHaveClass(/erledigt/);
  await expect(z2.locator('button.haken')).toHaveAttribute('aria-pressed', 'false');
  await zwei.context().close();
});

test('E299: kleines Fenster – alles passt hinein, die leere Bühne macht Platz, der Verlauf bleibt am Ende', async ({ page }) => {
  await page.setViewportSize({ width: 430, height: 780 });
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  await expect(page.locator('#app')).toHaveClass(/eng/);
  await expect(page.locator('#buehne')).toBeHidden();
  await expect(page.locator('.kopfzeile .zeit')).toHaveCSS('opacity', '1');
  const passt = async () => {
    for (const sel of ['#zimmer', '#chat']) {
      const b = await box(page, sel);
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.y + b.height).toBeLessThanOrEqual(780);
    }
    expect(await page.evaluate(() => document.scrollingElement!.scrollTop)).toBe(0);
  };
  await passt();
  // Karte kommt → Bühne erscheint, alles passt weiter, der Verlauf steht am Ende
  await page.locator('#text').fill('Zeig mir die To-dos');
  await page.locator('#text').press('Enter');
  await expect(page.locator('#buehne-titel')).toHaveText('Deine To-dos');
  await expect(page.locator('#buehne')).toBeVisible();
  await passt();
  const b = await box(page, '#buehne');
  expect(b.y + b.height).toBeLessThanOrEqual(780);
  await expect.poll(() => page.evaluate(() => { const v = document.getElementById('verlauf')!; return v.scrollHeight - v.scrollTop - v.clientHeight; })).toBeLessThan(4);
  // quer und schmal: zwei Spalten ohne Bühne
  await page.locator('#buehne-leeren').click();
  await page.setViewportSize({ width: 900, height: 600 });
  await expect(page.locator('#app')).toHaveClass(/lage-quer/);
  await expect(page.locator('#buehne')).toBeHidden();
  const [z, c] = [await box(page, '#zimmer'), await box(page, '#chat')];
  expect(z.x + z.width).toBeLessThanOrEqual(c.x);
  expect(c.x + c.width).toBeLessThanOrEqual(900);
});

test('E299: Zeitmarke, Adressen als Links, Knopf „Zum Ende“, Pfeil hoch, Nicken', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 450 });
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  await expect(page.locator('#app')).toHaveClass(/mit3d/, { timeout: 20_000 });
  type Figur = { stand(): { aktion: string | null } };
  // erst die Begrüßung abwarten (sie winkt – und ein Winken ließe das Nicken nicht zu)
  await expect(page.locator('#blase')).toHaveText(/Hallo Leif!|Noch wach\?/);
  await expect.poll(() => page.evaluate(() => (window as unknown as { __edgarFigur: Figur }).__edgarFigur.stand().aktion), { timeout: 20_000 }).toBeNull();
  // das Nicken dauert nur 0,8 s – festgehalten wird es im Augenblick des Aufrufs, nicht erst danach
  await page.evaluate(() => {
    const w = window as unknown as { __edgarFigur: Figur & { nicken(): void }; __nickte?: string | null };
    const f = w.__edgarFigur;
    const alt = f.nicken.bind(f);
    f.nicken = () => { alt(); w.__nickte = f.stand().aktion; };
  });
  await page.locator('#text').fill('Hallo Edgar');
  await page.locator('#text').press('Enter');
  await expect.poll(() => page.evaluate(() => (window as unknown as { __nickte?: string | null }).__nickte)).toBe('nicken');
  // Zeitmarke nur einmal (die bestätigte Nachricht bringt keine zweite)
  await expect(page.locator('.zeitmarke')).toHaveCount(1);
  await expect(page.locator('.zeitmarke')).toHaveText(/^Heute \d\d:\d\d$/);
  // die Antwort selbst abwarten – die Tipp-Punkte sind auch eine „nachricht edgar“ (unter Last kam sie sonst erst nach den nächsten)
  await expect(page.locator('.nachricht.edgar:not(.tippt)')).toHaveCount(1);
  await expect(page.locator('.zeitmarke')).toHaveCount(1);
  // Pfeil hoch holt die letzte Nachricht zurück
  await page.locator('#text').press('ArrowUp');
  await expect(page.locator('#text')).toHaveValue('Hallo Edgar');
  await page.locator('#text').fill('');
  // nackte Adresse → Link (nur https, Satzzeichen bleibt draußen), fremder Text bleibt Text
  await page.evaluate(() => (window as unknown as { __antwort: (t: string) => void }).__antwort('Schau auf https://www.beispiel.example/pfad. Nicht: javascript:alert(1) und http://unsicher.example'));
  const link = page.locator('.nachricht.edgar a');
  await expect(link).toHaveCount(1);
  await expect(link).toHaveAttribute('href', 'https://www.beispiel.example/pfad');
  await expect(link).toHaveText('beispiel.example/pfad');
  // eine Klammer in der Adresse gehört dazu – die des Satzes nicht; Kästchen sind eigene Zeichen, keine aus der Schrift
  await page.evaluate(() => (window as unknown as { __antwort: (t: string) => void }).__antwort('(siehe https://lexikon.example/wiki/Linz_(Stadt)) oder [Linz](https://lexikon.example/wiki/Linz_(Stadt)).\n\n- [x] fertig\n- [ ] offen'));
  const klammer = page.locator('.nachricht.edgar').last();
  await expect(klammer.locator('a')).toHaveCount(2);
  await expect(klammer.locator('a').first()).toHaveAttribute('href', 'https://lexikon.example/wiki/Linz_(Stadt)');
  await expect(klammer.locator('a').nth(1)).toHaveAttribute('href', 'https://lexikon.example/wiki/Linz_(Stadt)');
  await expect(klammer.locator('a').nth(1)).toHaveText('Linz');
  await expect(klammer.locator('p').first()).toHaveText('(siehe lexikon.example/wiki/Linz_(Stadt)) oder Linz.');
  await expect(klammer.locator('.kaestchen')).toHaveCount(2);
  await expect(klammer.locator('.kaestchen.an')).toHaveCount(1);
  await expect(klammer.locator('.kaestchen.an')).toHaveAttribute('aria-label', 'erledigt');
  expect(await klammer.innerText()).not.toMatch(/[☑☐]/);
  // viele Antworten, Leif rollt hoch → Knopf „Zum Ende“, mit Punkt, sobald Neues kommt
  await page.evaluate(() => { for (let i = 0; i < 30; i++) (window as unknown as { __antwort: (t: string) => void }).__antwort('Antwort ' + i); });
  await expect(page.locator('.nachricht.edgar')).toHaveCount(33);
  await expect(page.locator('#runter')).not.toHaveClass(/da/);
  // erst wenn das weiche Rollen angekommen ist, rollt Leif hoch
  await expect.poll(() => page.evaluate(() => { const v = document.getElementById('verlauf')!; return v.scrollHeight - v.scrollTop - v.clientHeight; })).toBeLessThan(5);
  await page.evaluate(() => { document.getElementById('verlauf')!.scrollTop = 0; });
  await expect(page.locator('#runter')).toHaveClass(/da/);
  await page.evaluate(() => (window as unknown as { __antwort: (t: string) => void }).__antwort('Noch etwas'));
  await expect(page.locator('#runter')).toHaveClass(/neues/);
  expect(await page.evaluate(() => document.getElementById('verlauf')!.scrollTop)).toBeLessThan(50);
  await page.locator('#runter').click();
  await expect(page.locator('#runter')).not.toHaveClass(/da/);
  await expect.poll(() => page.evaluate(() => { const v = document.getElementById('verlauf')!; return v.scrollHeight - v.scrollTop - v.clientHeight; })).toBeLessThan(4);
  await expect(page.locator('#text')).toBeFocused(); // der Knopf ist weg – der Fokus hängt nicht im Nichts
});

test('E301: Leifs Hand geht vor – während eine Antwort fließt, lässt sich hochrollen; „Zum Ende“ folgt wieder', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 450 });
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  type W = { __antwort: (t: string) => void; __live: (t: string) => void; __fluss?: number };
  await page.evaluate(() => { for (let i = 0; i < 30; i++) (window as unknown as W).__antwort('Antwort ' + i); });
  await expect(page.locator('.nachricht.edgar')).toHaveCount(30);
  const abstand = () => page.evaluate(() => { const v = document.getElementById('verlauf')!; return v.scrollHeight - v.scrollTop - v.clientHeight; });
  await expect.poll(abstand).toBeLessThan(5);
  // eine Antwort, die immer weiter wächst (jedes Bild zieht den Verlauf ans Ende)
  await page.evaluate(() => {
    let t = 'Ich schreibe';
    const w = window as unknown as W;
    w.__fluss = window.setInterval(() => { t += ' und schreibe weiter'; w.__live(t); }, 40);
  });
  await expect(page.locator('.nachricht.edgar.live')).toContainText('schreibe weiter');
  await expect.poll(abstand).toBeLessThan(5); // er folgt dem Ende
  const v = await box(page, '#verlauf');
  await page.mouse.move(v.x + v.width / 2, v.y + v.height / 2);
  await page.mouse.wheel(0, -500);
  await expect.poll(abstand, 'das Rad ist angekommen (am langsamen Rechner dauert das)').toBeGreaterThan(300);
  await page.waitForTimeout(700); // die Antwort fließt in dieser Zeit weiter
  expect(await abstand(), 'der Verlauf bleibt, wo Leif ihn hingerollt hat').toBeGreaterThan(300);
  await expect(page.locator('#runter')).toHaveClass(/da/);
  // ein kleiner Ruck mit dem Rad reicht (auch innerhalb der letzten 80 px zieht nichts zurück, solange Leif rollt)
  await page.locator('#runter').click();
  await expect.poll(abstand).toBeLessThan(5);
  await page.waitForTimeout(900); // das weiche Rollen von „Zum Ende“ ist vorbei
  // gemessen wird IN der Seite, ab dem Augenblick, in dem das Rad dort ankommt: Der Weg vom Test zur Seite dauerte auf
  // einem langsamen CI-Rechner länger als die 300 ms, die hier früher fest gewartet wurden (E305)
  type Ruck = { __ruck?: { ms: number; abstand: number }[] };
  await page.evaluate(() => {
    const w = window as unknown as Ruck;
    const v = document.getElementById('verlauf')!;
    v.addEventListener('wheel', () => {
      const start = performance.now();
      const proben: { ms: number; abstand: number }[] = [];
      const takt = window.setInterval(() => {
        proben.push({ ms: performance.now() - start, abstand: v.scrollHeight - v.scrollTop - v.clientHeight });
        if (proben.length >= 6) { window.clearInterval(takt); w.__ruck = proben; }
      }, 150);
    }, { passive: true, once: true });
  });
  await page.mouse.wheel(0, -40);
  await expect.poll(() => page.evaluate(() => (window as unknown as Ruck).__ruck?.length ?? 0)).toBe(6);
  // Leifs Hand gilt 1,5 s: in dieser Zeit (ab 250 ms – das Rad rollt weich an) zieht nichts ans Ende zurück
  const ruck = (await page.evaluate(() => (window as unknown as Ruck).__ruck!)).filter((p) => p.ms >= 250 && p.ms <= 1300);
  expect(ruck.length, 'Proben in Leifs 1,5 Sekunden').toBeGreaterThan(0);
  expect(Math.min(...ruck.map((p) => p.abstand)), 'nach dem Ruck zieht nichts zurück').toBeGreaterThan(20);
  // „Zum Ende“ → er folgt wieder, bis die Antwort fertig ist (vorher steht Leif sicher weit weg vom Ende)
  await page.mouse.move(v.x + v.width / 2, v.y + v.height / 2); // die Maus stand noch auf dem Knopf „Zum Ende“
  await page.mouse.wheel(0, -500);
  await expect(page.locator('#runter')).toHaveClass(/da/, { timeout: 8000 });
  await page.locator('#runter').click();
  await expect.poll(abstand).toBeLessThan(5);
  await page.waitForTimeout(300);
  expect(await abstand()).toBeLessThan(5);
  await page.evaluate(() => { const w = window as unknown as W; window.clearInterval(w.__fluss); w.__antwort('Fertig.'); });
  await expect(page.locator('.nachricht.edgar').last()).toHaveText('Fertig.');
  await expect.poll(abstand).toBeLessThan(5);
});

test('E301: langsames Dorf – die Uhren-Karte kommt trotzdem an, wird nicht im Takt neu gebaut, rechnet mit der Uhr des Dorfs; ein Aussetzer steht im Kopf', async ({ page }) => {
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  type W = { __dorfPause: number; __dorfKaputt: boolean; __dorfOffenMax: Record<string, number>; __TAURI_INTERNALS__: { invoke(b: string, a: unknown): Promise<unknown> } };
  const zeigen = (art: string) => page.evaluate((a) => (window as unknown as W).__TAURI_INTERNALS__.invoke('edgar_buehne', { karte: { art: a, titel: null, text: null, chatId: null } }), art);
  // das Dorf braucht länger als der Takt der Karte (3 s): früher wurde dann jede Antwort als überholt verworfen
  // beim Start hat die Ruhe-Bühne „Heute“ nie zweimal zugleich geholt (der Status-Abruf stößt keinen zweiten Abruf daneben an)
  expect(await page.evaluate(() => (window as unknown as W).__dorfOffenMax)).toEqual({ heute: 1 });
  await page.evaluate(() => { const w = window as unknown as W; w.__dorfPause = 4000; w.__dorfOffenMax = {}; });
  await zeigen('uhren');
  const rest = page.locator('#buehne-inhalt .uhr-karte .rest').first();
  // die Stoppuhr zählt von der gemessenen Zeit weiter (E302: stand vorher dauerhaft auf 00:00)
  const stopp = page.locator('#buehne-inhalt .uhr-karte .rest').nth(1);
  await expect(rest).toHaveText(/^(10:00|09:\d\d)$/, { timeout: 12_000 }); // 10 Minuten – nicht 70 (die Uhr des Dorfs geht vor)
  // der Takt (3 s) stapelt keine Abrufe auf ein Dorf, das 4 s braucht: es ist immer nur einer unterwegs
  await page.waitForTimeout(7000);
  expect(await page.evaluate(() => (window as unknown as W).__dorfOffenMax)).toEqual({ uhren: 1 });
  await page.evaluate(() => ((window as unknown as W).__dorfPause = 0));
  // gleiche Daten → derselbe Knoten bleibt stehen (ein Klick träfe sonst ins Leere), die Zeit läuft weiter
  await rest.evaluate((e) => { (e as HTMLElement).dataset.marke = 'x'; });
  const vorher = await rest.textContent();
  const rufe = () => page.evaluate(() => (window as unknown as { __aufrufe: { befehl: string; args: { art?: string } }[] }).__aufrufe.filter((a) => a.befehl === 'edgar_dorf' && a.args.art === 'uhren').length);
  const n = await rufe();
  await expect.poll(rufe, { timeout: 12_000 }).toBeGreaterThan(n + 1); // zweimal neu geholt
  await expect(rest).toHaveAttribute('data-marke', 'x');
  expect(await rest.textContent()).not.toBe(vorher);
  await expect(stopp).toHaveText(/^02:[0-5]\d$/);
  // das Dorf fällt aus: die Karte bleibt – und im Kopf steht, von wann der Stand ist
  await page.evaluate(() => ((window as unknown as W).__dorfKaputt = true));
  await expect(page.locator('#buehne-alt')).toHaveText(/^Stand von \d\d:\d\d · Dorf nicht erreichbar$/, { timeout: 12_000 });
  await expect(rest).toHaveAttribute('data-marke', 'x');
  await page.evaluate(() => ((window as unknown as W).__dorfKaputt = false));
  await expect(page.locator('#buehne-alt')).toBeHidden({ timeout: 12_000 });
  // aus dem Gedächtnis: sofort da und gleich mit der richtigen Restzeit (nicht 70 Minuten)
  await zeigen('post');
  await expect(page.locator('#buehne-inhalt .schild')).toBeVisible();
  await page.evaluate(() => ((window as unknown as W).__dorfPause = 20_000));
  await zeigen('uhren');
  await expect(rest).toHaveText(/^0[89]:\d\d$/);
  await page.evaluate(() => ((window as unknown as W).__dorfPause = 0));
});

test('E301: antwortet das Programm nicht, rennt das Fenster nicht dagegen an und sagt es nach ein paar Versuchen', async ({ page }) => {
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  type W = { __neuesKaputt: boolean; __neuesRufe: number };
  await page.evaluate(() => ((window as unknown as W).__neuesKaputt = true));
  await page.waitForTimeout(400); // eine noch offene Abfrage kommt zurück
  const n = await page.evaluate(() => (window as unknown as W).__neuesRufe);
  await page.waitForTimeout(2600);
  const danach = await page.evaluate(() => (window as unknown as W).__neuesRufe);
  expect(danach - n, 'höchstens ein Versuch je Sekunde').toBeLessThanOrEqual(4);
  expect(danach - n).toBeGreaterThanOrEqual(1);
  await expect(page.locator('#wartet')).toHaveText('Das Programm antwortet gerade nicht – ich versuche es weiter.', { timeout: 8000 });
  await page.evaluate(() => ((window as unknown as W).__neuesKaputt = false));
  await expect(page.locator('#wartet')).toBeHidden({ timeout: 8000 });
});

test('E300: eine überholte Antwort dreht den Stand nicht zurück', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 450 });
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  type W = { __live: (t: string) => void; __antwort: (t: string) => void; __halten: number; __gehalten?: boolean; __stoppSicht: boolean[] };
  await page.evaluate(() => (window as unknown as W).__live('Ich schaue nach'));
  await expect(page.locator('#stopp')).toBeVisible();
  // die nächste Antwort (Stand: Edgar denkt) bleibt unterwegs hängen …
  await page.evaluate(() => { (window as unknown as W).__halten = 2500; });
  await expect.poll(() => page.evaluate(() => (window as unknown as W).__gehalten)).toBe(true);
  // … inzwischen ist Edgar fertig, und Leifs Klick holt den neuen Stand sofort
  await page.evaluate(() => {
    const w = window as unknown as W;
    w.__antwort('Fertig.');
    w.__stoppSicht = [];
    const knopf = document.getElementById('stopp')!;
    new MutationObserver(() => w.__stoppSicht.push(!knopf.hidden)).observe(knopf, { attributes: true, attributeFilter: ['hidden'] });
  });
  await page.locator('#stopp').click();
  await expect(page.locator('.nachricht.edgar').last()).toHaveText('Fertig.');
  await expect(page.locator('#stopp')).toBeHidden();
  // die alte Antwort kommt an – und ändert nichts mehr (der Stopp-Knopf taucht nicht wieder auf)
  await expect.poll(() => page.evaluate(() => (window as unknown as W).__gehalten)).toBe(false);
  await page.waitForTimeout(400);
  await expect(page.locator('#stopp')).toBeHidden();
  expect(await page.evaluate(() => (window as unknown as W).__stoppSicht.filter(Boolean))).toEqual([]);
  await expect(page.locator('.nachricht.edgar')).toHaveCount(1);
});

test('E299: verbogene Einträge halten das Fenster nicht an – die Abfrage läuft weiter, nichts friert ein', async ({ page }) => {
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  await expect(page.locator('#figur3d')).toBeVisible();
  await page.evaluate(() => {
    const e = (window as unknown as { __eintrag: (von: string, text: unknown, karte?: unknown) => void }).__eintrag;
    e('werkzeug', 'notiz', { text: 42 }); // Zahl statt Text
    e('werkzeug', 'constructor', null); // Name, den jedes Objekt erbt
    e('werkzeug', 'pc_tippen', { text: ['a', 'b'] });
    e('werkzeug', 'todo_anlegen', 'kein Objekt');
    e('edgar', 'Zeile eins\u2028Zeile zwei\u2029- Punkt\u2028\u2028Ende'); // Zeilentrenner, die kein „\n“ sind
    e('edgar', 'danach');
  });
  await expect(page.locator('.nachricht.edgar').last()).toHaveText('danach');
  await expect(page.locator('.nachricht.edgar', { hasText: 'Zeile zwei' })).toContainText('Ende');
  await expect(page.locator('.tat')).toHaveCount(4);
  await expect(page.locator('.tat').nth(1)).toContainText('constructor');
  // die Schleife lebt: ein späterer Eintrag kommt an
  await page.evaluate(() => (window as unknown as { __antwort: (t: string) => void }).__antwort('und noch einer'));
  await expect(page.locator('.nachricht.edgar').last()).toHaveText('und noch einer');
});

test('E299: Leerraum ist noch keine Antwort; Stopp, der scheitert, wird gemeldet; die Rückfrage hält den Fokus', async ({ page }) => {
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude', stoppKaputt: true });
  await expect(page.locator('#figur3d')).toBeVisible();
  const live = (t: string) => page.evaluate((text) => (window as unknown as { __live: (t: string) => void }).__live(text), t);
  await live('\n\n ');
  await expect(page.locator('.nachricht.tippt')).toBeVisible();
  await expect(page.locator('.nachricht.live')).toHaveCount(0);
  await live('\n\nHallo');
  await expect(page.locator('.nachricht.live')).toContainText('Hallo');
  await expect(page.locator('.nachricht.live')).toHaveAttribute('aria-hidden', 'true'); // angesagt wird erst die fertige Antwort
  // Stopp scheitert → Leif erfährt es
  await page.locator('#stopp').click();
  const dialog = page.locator('#dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Der Kopf antwortet nicht.');
  // solange die Rückfrage offen ist, ist der Rest nicht bedienbar
  expect(await page.evaluate(() => (document.getElementById('app') as HTMLElement).inert)).toBe(true);
  await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden();
  expect(await page.evaluate(() => (document.getElementById('app') as HTMLElement).inert)).toBe(false);
  await page.evaluate(() => (window as unknown as { __antwort: (t: string) => void }).__antwort('Hallo Leif'));
  await expect(page.locator('.nachricht.edgar').last()).toHaveText('Hallo Leif');
  await expect(page.locator('.nachricht.edgar').last()).not.toHaveAttribute('aria-hidden', 'true');
});

test('E299: Live-Bild lässt sich wegklicken und bleibt weg, „Zusehen“ holt es zurück; der Not-Aus-Knopf bleibt derselbe', async ({ page }) => {
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  const haende = (fn: string) => page.evaluate((code) => new Function('h', code)((window as unknown as { __haende: Record<string, unknown> }).__haende), fn);
  await haende(`h.erlaubnis = { was: 'Steam öffnen', bis: Date.now() + 10 * 60000, frei: false }; h.letztes = { zeit: Date.now(), tat: 'ansehen', text: '', bild: '1.jpg' };`);
  await expect(page.locator('#buehne-titel')).toHaveText('Am Steuer');
  const hand = page.locator('#hand');
  await hand.getByRole('button', { name: 'Not-Aus' }).evaluate((b) => ((b as HTMLElement).dataset.marke = 'x'));
  await page.locator('#buehne-leeren').click();
  await expect(page.locator('#buehne-titel')).not.toHaveText('Am Steuer');
  await expect(hand.getByRole('button', { name: 'Zusehen' })).toBeVisible();
  // das nächste Bild holt die Ansicht NICHT zurück
  await haende(`h.letztes = { zeit: Date.now(), tat: 'klicken', text: 'Klick', bild: '2.jpg' };`);
  await page.waitForTimeout(600);
  await expect(page.locator('#buehne-titel')).not.toHaveText('Am Steuer');
  await hand.getByRole('button', { name: 'Zusehen' }).click();
  await expect(page.locator('#buehne-titel')).toHaveText('Am Steuer');
  await expect(hand.getByRole('button', { name: 'Zusehen' })).toHaveCount(0);
  // die Minute läuft um: nur der Text ändert sich, der Knopf wird nicht neu gebaut
  await hand.getByRole('button', { name: 'Not-Aus' }).evaluate((b) => ((b as HTMLElement).dataset.marke = 'y'));
  await page.evaluate(() => {
    const echt = Date.now;
    Date.now = () => echt() + 3 * 60_000;
  });
  await haende(`h.letztes = { zeit: 1, tat: 'ansehen', text: '', bild: '3.jpg' };`);
  await expect(hand.locator('.rest')).toContainText('noch 7 min');
  await expect(hand.getByRole('button', { name: 'Not-Aus' })).toHaveAttribute('data-marke', 'y');
});

test('E299: nimmt die Grafik den Zeichner weg, kommt die Figur zurück – bleibt er weg, übernimmt die flache Figur', async ({ page }) => {
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  await expect(page.locator('#app')).toHaveClass(/mit3d/);
  type Figur = { stand: () => { bilder: number; verloren: boolean } };
  const stand = () => page.evaluate(() => (window as unknown as { __edgarFigur: Figur | null }).__edgarFigur?.stand() ?? null);
  const kann = await page.evaluate(() => {
    const gl = (document.getElementById('figur3d') as HTMLCanvasElement).getContext('webgl2');
    const e = gl?.getExtension('WEBGL_lose_context');
    (window as unknown as { __verlust: unknown }).__verlust = e;
    return !!e;
  });
  test.skip(!kann, 'diese Grafik kann den Verlust nicht nachstellen');
  await page.evaluate(() => (window as unknown as { __verlust: { loseContext(): void } }).__verlust.loseContext());
  await expect.poll(async () => (await stand())?.verloren).toBe(true);
  await page.evaluate(() => (window as unknown as { __verlust: { restoreContext(): void } }).__verlust.restoreContext());
  await expect.poll(async () => (await stand())?.verloren).toBe(false);
  const vorher = (await stand())!.bilder;
  await page.evaluate(() => (window as unknown as { __edgarFigur: { winken(): void } }).__edgarFigur.winken());
  await expect.poll(async () => (await stand())!.bilder).toBeGreaterThan(vorher + 3);
  // jetzt bleibt er weg → nach ein paar Sekunden steht die flache Figur da
  await page.evaluate(() => (window as unknown as { __verlust: { loseContext(): void } }).__verlust.loseContext());
  await expect(page.locator('#app')).toHaveClass(/ohne3d/, { timeout: 9000 });
  await expect(page.locator('#figur')).toBeVisible();
  await expect(page.locator('#figur3d')).toBeHidden();
  // E301: nicht für immer flach – später versucht es die 3D-Figur noch einmal (hier sofort, über die Testhilfe)
  await page.evaluate(() => (window as unknown as { __edgarFigurNeu(): Promise<void> }).__edgarFigurNeu());
  await expect(page.locator('#app')).toHaveClass(/mit3d/, { timeout: 30_000 });
  await expect(page.locator('#app')).not.toHaveClass(/ohne3d/);
  await expect(page.locator('#figur')).toBeHidden();
  await expect(page.locator('#figur3d')).toBeVisible();
  await expect.poll(async () => (await stand())?.bilder ?? 0).toBeGreaterThan(0);
});

test('E302: am Steuer gewinnt das Neuere – Karte über dem Live-Bild, das nächste Bild holt es zurück; ein altes Bild gilt nicht; der Fokus bleibt nach dem Abhaken', async ({ page }) => {
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  type W = { __haende: Record<string, unknown>; __eintrag: (von: string, text: string, karte?: unknown) => void; __TAURI_INTERNALS__: { invoke(b: string, a: unknown): Promise<unknown> } };
  const haende = (fn: string) => page.evaluate((code) => new Function('h', code)((window as unknown as W).__haende), fn);
  const zeigen = (art: string | null) => page.evaluate((a) => (window as unknown as W).__TAURI_INTERNALS__.invoke('edgar_buehne', { karte: a ? { art: a, titel: null, text: null, chatId: null } : null }), art);
  const titel = page.locator('#buehne-titel');
  // ein Foto von gestern liegt noch da: Mit der neuen Erlaubnis ist es NICHT „am Steuer“
  await haende(`h.letztes = { zeit: Date.now() - 3600000, tat: 'ansehen', text: '', bild: 'alt.jpg' };`);
  await page.waitForTimeout(300);
  await haende(`h.erlaubnis = { was: 'Steam öffnen', bis: Date.now() + 30 * 60000, frei: false };`);
  await expect(titel).toHaveText('Am Steuer');
  await expect(page.locator('#buehne-inhalt')).toContainText('das erste Bild kommt gleich');
  await expect(page.locator('#buehne-inhalt .pc-bild')).toHaveCount(0);
  await haende(`h.letztes = { zeit: Date.now(), tat: 'ansehen', text: '', bild: '1.jpg' };`);
  await expect(page.locator('#buehne-inhalt .pc-bild img')).toBeVisible();
  // Edgar zeigt die To-dos: Die Karte kommt, obwohl die Erlaubnis noch läuft
  await zeigen('todos');
  await expect(titel).not.toHaveText('Am Steuer');
  await expect(page.locator('#buehne-inhalt li')).toHaveCount(2);
  // Tastatur: Haken setzen → die Karte wird neu gebaut, der Fokus bleibt in der Liste
  const haken = page.locator('#buehne-inhalt li button').first();
  type WA = { __aktionFertigNr?: number; __aufrufe: { befehl: string; args: { art?: string } }[] };
  await page.evaluate(() => delete (window as unknown as WA).__aktionFertigNr);
  await haken.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#buehne-inhalt li.erledigt')).toHaveCount(1);
  // erst, wenn die Karte nach der Aktion wirklich neu geholt (und gebaut) hat – sonst läge der Fokus noch auf dem alten Knopf
  const todosNachAktion = () =>
    page.evaluate(() => {
      const w = window as unknown as WA;
      return w.__aktionFertigNr !== undefined && w.__aufrufe.slice(w.__aktionFertigNr).some((a) => a.befehl === 'edgar_dorf' && a.args.art === 'todos');
    });
  await expect.poll(todosNachAktion).toBe(true);
  await page.waitForTimeout(300);
  await expect(haken).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => document.getElementById('buehne-inhalt')!.contains(document.activeElement))).toBe(true);
  // das nächste Bild holt das Live-Bild zurück
  await haende(`h.letztes = { zeit: Date.now(), tat: 'klicken', text: 'Klick', bild: '2.jpg' };`);
  await expect(titel).toHaveText('Am Steuer');
  // „nochmal“ im Verlauf gilt auch über dem Live-Bild; die Karte wegräumen → wieder zusehen
  await page.evaluate(() => (window as unknown as W).__eintrag('karte', 'Post', { art: 'post', titel: 'Post', text: null, chatId: null }));
  await page.locator('.tat button', { hasText: 'nochmal' }).last().click();
  await expect(titel).toHaveText('Post');
  await page.locator('#buehne-leeren').click();
  await expect(titel).toHaveText('Am Steuer');
  await expect(page.locator('#buehne-inhalt .pc-bild img')).toBeVisible();
  // der Antrag wird angesagt (role=alert), die laufende Erlaubnis nicht jede Minute
  await expect(page.locator('#hand')).not.toHaveAttribute('role', 'alert');
  await haende(`h.erlaubnis = null; h.antrag = { nonce: 'n1', was: 'Rechner öffnen', minuten: 5, zeit: Date.now() };`);
  await expect(page.locator('#hand')).toHaveAttribute('role', 'alert');
});

test('E300: Karten – Platzhalter beim ersten Laden, beim zweiten Mal sofort da; Schilder, leere Karte, Code kopieren', async ({ page }) => {
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude', langsamDorf: 900 });
  const zeigen = (art: string) => page.evaluate((a) => (window as unknown as { __TAURI_INTERNALS__: { invoke(b: string, a: unknown): Promise<unknown> } }).__TAURI_INTERNALS__.invoke('edgar_buehne', { karte: { art: a, titel: null, text: null, chatId: null } }), art);
  // das Dorf antwortet erst, wenn der Test es freigibt (ein Zeitfenster von 900 ms hat ein langsamer CI-Rechner verpasst)
  await page.evaluate(() => ((window as unknown as { __dorfHalten: boolean }).__dorfHalten = true));
  await zeigen('post');
  await expect(page.locator('#buehne-titel')).toHaveText('Post');
  await expect(page.locator('.geruest')).toBeVisible(); // das Dorf braucht noch
  await page.evaluate(() => ((window as unknown as { __dorfHalten: boolean }).__dorfHalten = false));
  const schild = page.locator('#buehne-inhalt .schild');
  await expect(schild).toHaveText('Antwort nötig');
  await expect(page.locator('.geruest')).toHaveCount(0);
  await expect(page.locator('#buehne-inhalt .stark').first()).toHaveText('Rückfrage <i>Abgabe</i>'); // fremder Text bleibt Text
  // Fristen: wie nah?
  await zeigen('fristen');
  await expect(page.locator('#buehne-inhalt .schild.orange')).toHaveText('morgen');
  await expect(page.locator('#buehne-inhalt .schild.rot')).toHaveText('seit 3 Tagen überfällig');
  await expect(page.locator('#buehne-inhalt .schild')).toHaveCount(3); // die erledigte Frist hat keins
  await expect(page.locator('#buehne-inhalt .schild').nth(2)).toHaveText('in 9 Tagen');
  // Post noch einmal, und das Dorf antwortet jetzt lange nicht: die Karte steht trotzdem da (aus dem Gedächtnis), ohne Platzhalter
  await page.evaluate(() => ((window as unknown as { __dorfPause: number }).__dorfPause = 20_000));
  await zeigen('post');
  await expect(page.locator('#buehne-inhalt .schild', { hasText: 'Antwort nötig' })).toBeVisible();
  await expect(page.locator('.geruest')).toHaveCount(0);
  await page.evaluate(() => ((window as unknown as { __dorfPause: number }).__dorfPause = 0));
  // leere Karte: ruhig in der Mitte, mit Symbol
  await zeigen('gewohnheiten');
  await expect(page.locator('.leer-karte')).toContainText('Keine Gewohnheiten.');
  await expect(page.locator('.leer-karte svg')).toBeVisible();
  // Code kopieren
  await page.evaluate(() => (window as unknown as { __antwort: (t: string) => void }).__antwort('So:\n\n```js\nconst a = 1;\n```'));
  const block = page.locator('.codeblock');
  await expect(block.locator('pre')).toHaveText('const a = 1;');
  await block.hover();
  await block.getByRole('button', { name: 'Code kopieren' }).click();
  await expect(block.locator('.kopieren')).toHaveClass(/ok/);
});

test('E303: eben Abgehaktes bleibt stehen und lässt sich zurücknehmen, obwohl das Dorf es nicht mehr nennt; Gewohnheit in „Heute“ abhaken', async ({ page }) => {
  // Nur das DATUM lässt sich vorstellen (unten einmal, um vier Minuten) – Zeitgeber und Bilder bleiben echt. Vorher lief
  // der ganze Test über page.clock, also mit nachgebauten Zeitgebern: als einziger Edgar-Test. In der CI zu E304 kam
  // dann auf einem langsamen Rechner ein 700-ms-Zeitgeber der Seite 15 s lang nicht (der Eintrag davor stand schon da).
  await page.addInitScript(() => {
    const Echt = Date;
    let versatz = 0;
    class Vorgestellt extends Echt {
      constructor(...a: unknown[]) {
        super(...((a.length ? a : [Echt.now() + versatz]) as []));
      }
      static now() {
        return Echt.now() + versatz;
      }
    }
    const w = window as unknown as { Date: unknown; __uhrVor: (ms: number) => void };
    w.Date = Vorgestellt;
    w.__uhrVor = (ms) => { versatz += ms; };
  });
  await page.setViewportSize({ width: 1600, height: 450 });
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  type W = { __TAURI_INTERNALS__: { invoke(b: string, a: unknown): Promise<unknown> } };
  const zeigen = (art: string) => page.evaluate((a) => (window as unknown as W).__TAURI_INTERNALS__.invoke('edgar_buehne', { karte: { art: a, titel: null, text: null, chatId: null } }), art);
  const abrufe = async (art: string) => (await aufrufe(page)).filter((a) => a.befehl === 'edgar_dorf' && (a.args as { art?: string }).art === art).length;
  const aktionen = async () => (await aufrufe(page)).filter((a) => a.befehl === 'edgar_aktion').map((a) => a.args);
  const MATHE = 'Marktplatz/todos/2026-12-17_0810_mathe-uebung-3.md';
  await zeigen('todos');
  const zeilen = page.locator('#buehne-inhalt li');
  await expect(zeilen).toHaveCount(2);
  // das Dorf schickt die Fälligkeit als Tag (JJJJ-MM-TT) – auf der Karte steht sie in Worten
  await expect(zeilen.first().locator('.wann')).toHaveText('heute');
  await expect(zeilen.first()).not.toContainText(/\d{4}-\d\d-\d\d/);
  const abhaken = async () => {
    const vorher = await abrufe('todos');
    await zeilen.first().locator('button.haken').click();
    await expect.poll(() => abrufe('todos')).toBeGreaterThan(vorher); // die Karte hat danach neu geholt
    await page.waitForTimeout(300);
    // mit der Maus abgehakt: Der Fokus wandert NICHT auf den Knopf an derselben Stelle (eine spätere Leertaste träfe ihn)
    expect(await page.evaluate(() => document.getElementById('buehne-inhalt')!.contains(document.activeElement))).toBe(false);
  };
  // abhaken → das Dorf nennt das To-do nicht mehr; die Zeile bleibt durchgestrichen an ihrer Stelle
  await abhaken();
  await expect(zeilen).toHaveCount(2);
  await expect(zeilen.first()).toHaveClass(/erledigt/);
  await expect(zeilen.first()).toContainText('Mathe Übung 3');
  await expect(zeilen.first().locator('button.haken')).toHaveAttribute('aria-pressed', 'true');
  // Fehlgriff? Der Haken öffnet es wieder
  await abhaken();
  expect(await aktionen()).toContainEqual({ art: 'todo_erledigt', daten: { id: MATHE, erledigt: false } });
  await expect(zeilen).toHaveCount(2);
  await expect(page.locator('#buehne-inhalt li.erledigt')).toHaveCount(0);
  await expect(zeilen.first()).toContainText('Mathe Übung 3');
  // wieder abhaken – ein paar Minuten später räumt die Karte auf
  await abhaken();
  await expect(zeilen).toHaveCount(2);
  await page.evaluate(() => (window as unknown as { __uhrVor: (ms: number) => void }).__uhrVor(240_000));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(zeilen).toHaveCount(1);
  await expect(zeilen.first()).toContainText('Tee kaufen');
  // „Heute“: die Frist steht mit Uhrzeit bei den Terminen, die Gewohnheit lässt sich abhaken
  await zeigen('heute');
  await expect(page.locator('#buehne-inhalt .gruppen-kopf')).toHaveText(['Termine', 'Gewohnheiten']); // kein offenes To-do mehr
  const frist = page.locator('#buehne-inhalt li', { hasText: 'Statistik: Abgabe 3' });
  await expect(frist.locator('.zeit')).toHaveText('23:59');
  await expect(frist).toContainText('Frist');
  const lesen = page.locator('#buehne-inhalt li', { hasText: 'Lesen 20 min' });
  const vorher = await abrufe('heute');
  await lesen.locator('button.haken').click();
  await expect(lesen).toHaveClass(/erledigt/);
  await expect.poll(aktionen).toContainEqual({ art: 'gewohnheit', daten: { name: 'Lesen 20 min', erledigt: true } });
  await expect.poll(() => abrufe('heute')).toBeGreaterThan(vorher);
  await page.waitForTimeout(300);
  await expect(lesen).toHaveClass(/erledigt/); // kommt jetzt so aus dem Dorf
  await expect(lesen.locator('button.haken')).toHaveAttribute('aria-pressed', 'true');
  // eine Uhr klingelt: Das Dorf schickt den Titel mit einem Zeichen davor – hier steht nur die eigene Glocke
  await page.evaluate(() => ((window as unknown as { __klingelt: unknown[] }).__klingelt = [{ id: 'k1', titel: '⏳ Tee' }]));
  await zeigen('uhren');
  await expect(page.locator('#buehne-inhalt .uhr-karte.klingelt .titel')).toHaveText('Tee');
  await page.locator('#buehne-inhalt .uhr-karte.klingelt').getByRole('button', { name: 'Leise' }).click();
  await expect.poll(aktionen).toContainEqual({ art: 'uhr', daten: { aktion: 'leise', id: 'k1' } });
  // der Pomodoro zeigt, wie weit die Phase ist (15 von 25 Minuten) – ein Timer hat keinen Balken (das Dorf nennt seine Länge nicht)
  await page.evaluate(() => { const w = window as unknown as { __pomodoro: boolean; __klingelt: unknown[] }; w.__pomodoro = true; w.__klingelt = []; });
  const pomodoro = page.locator('#buehne-inhalt .uhr-karte', { hasText: 'Pomodoro' });
  await expect(pomodoro.locator('.fortschritt > div')).toHaveCount(1, { timeout: 8000 });
  const anteil = await pomodoro.locator('.fortschritt > div').evaluate((k) => Number(/scaleX\(([\d.]+)\)/.exec((k as HTMLElement).style.transform)?.[1]));
  expect(anteil).toBeGreaterThan(0.55);
  expect(anteil).toBeLessThan(0.65);
  await expect(page.locator('#buehne-inhalt .uhr-karte .fortschritt')).toHaveCount(1);
  // der Wecker zeigt groß, WANN er läutet – und darunter, wie lange das noch hin ist (nur er: Timer zählen selbst herunter)
  await page.evaluate(() => ((window as unknown as { __wecker: boolean }).__wecker = true));
  await expect(page.locator('#buehne-inhalt .uhr-karte', { hasText: 'Wecker' }).locator('.bald')).toHaveText('in 8 Std. 5 Min.', { timeout: 8000 });
  await expect(page.locator('#buehne-inhalt .uhr-karte .bald')).toHaveCount(1);
  // Edgar tut etwas im Dorf: Die Karte frischt gleich auf (Ankündigung der Tat) – und noch einmal, wenn die Tat durch
  // ist (der nächste Eintrag). Vorher blieb nach einer langsamen Tat der alte Stand bis zum nächsten Takt stehen.
  type WE = { __eintrag: (von: string, text: string, karte?: unknown) => void; __live: (t: string) => void; __antwort: (t: string) => void };
  await zeigen('post');
  await expect(page.locator('#buehne-titel')).toHaveText('Post');
  await page.waitForTimeout(400);
  let stand = await abrufe('post');
  await page.evaluate(() => {
    const w = window as unknown as WE;
    w.__live('Moment …'); // wie im Programm: Die Tat kommt mitten im Zug
    w.__eintrag('werkzeug', 'todo_anlegen', { text: 'Brot' });
  });
  await expect.poll(() => abrufe('post')).toBeGreaterThan(stand);
  await page.waitForTimeout(300);
  stand = await abrufe('post');
  await page.evaluate(() => (window as unknown as WE).__antwort('Steht auf der Liste.'));
  await expect.poll(() => abrufe('post')).toBeGreaterThan(stand);
  await page.waitForTimeout(900);
  // eine Tat am PC ändert im Dorf nichts → kein Abruf
  stand = await abrufe('post');
  await page.evaluate(() => (window as unknown as WE).__eintrag('werkzeug', 'pc_klicken', { x: 1, y: 2 }));
  await page.waitForTimeout(1300);
  expect(await abrufe('post')).toBe(stand);
  expect(seitenFehler).toEqual([]);
});

test('E305: mit dem Finger – Trefferflächen ab 44 px, kein hängendes „Maus drüber“, kein Zoom, kein Browser-Menü', async ({ browser }) => {
  const kontext = await browser.newContext({ hasTouch: true, viewport: { width: 2560, height: 720 } });
  const page = await kontext.newPage();
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  await expect(page.locator('#status')).toContainText('Mathe VO');
  expect(await page.evaluate(() => matchMedia('(any-pointer: coarse)').matches), 'der Browser meldet einen Touchscreen').toBe(true);
  // kein Zoomen mit zwei Fingern, kein Wischen „zurück“
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).touchAction)).toBe('pan-x pan-y');
  // jeder sichtbare Knopf lässt sich in einer Fläche von mindestens 44 px Höhe treffen (Breite: bis zur halben Lücke)
  const flaechen = () => page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.checkVisibility()).map((b) => {
    const f = getComputedStyle(b, '::before');
    return { wer: b.id || b.className || b.textContent, b: parseFloat(f.width), h: parseFloat(f.height), eigen: b.getBoundingClientRect().width };
  }));
  const zeigen = (art: string) => page.evaluate((a) => (window as unknown as { __TAURI_INTERNALS__: { invoke(b: string, a: unknown): Promise<unknown> } }).__TAURI_INTERNALS__.invoke('edgar_buehne', { karte: { art: a, titel: null, text: null, chatId: null } }), art);
  await zeigen('todos');
  const haken = page.locator('#buehne-inhalt .haken').first();
  await expect(haken).toBeVisible();
  for (const f of await flaechen()) {
    expect(f.h, `Höhe der Trefferfläche von „${f.wer}“`).toBeGreaterThanOrEqual(42); // der Haken füllt genau seine Zeile (knapp 43 px), alles andere 44
    expect(f.b, `Breite der Trefferfläche von „${f.wer}“`).toBeGreaterThanOrEqual(Math.min(f.eigen, 37));
  }
  // die Schnellknöpfe stehen in einer Leiste, die seitwärts rollt (und darum abschneidet): auch knapp darüber getroffen
  const schnell = (await page.locator('#schnell button').first().boundingBox())!;
  // (die Höhe des Knopfs selbst hängt an der Schrift des Rechners – geprüft wird darum nur, wo ein Tipp landet)
  expect(await page.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest('#schnell button'), { x: schnell.x + schnell.width / 2, y: schnell.y - 5 })).toBe(true);
  // der Haken ist 22 px klein – ein Tipp 9 px daneben trifft ihn trotzdem
  const h = (await haken.boundingBox())!;
  await page.touchscreen.tap(h.x - 9, h.y + h.height / 2);
  await expect(haken).toHaveClass(/an/);
  // nach dem Fingertipp gilt „Maus drüber“ nicht mehr (der Knopf bliebe sonst hell stehen) …
  await expect(page.locator('html')).not.toHaveClass(/maus/);
  // … Stopp und Senden stehen dicht beieinander: Die Flächen überlappen nicht
  await page.evaluate(() => (window as unknown as { __live(t: string): void }).__live('Moment …'));
  await expect(page.locator('#stopp')).toBeVisible();
  await page.locator('#stopp').evaluate((k) => Promise.all(k.getAnimations().map((a) => a.finished))); // er fährt weich herein – gemessen wird, wenn er steht
  const [st, se] = [await box(page, '#stopp'), await box(page, '#senden')];
  const mitte = (st.x + st.width + se.x) / 2;
  const trifft = (x: number, y: number) => page.evaluate((p) => document.elementFromPoint(p.x, p.y)?.closest('button')?.id ?? '', { x, y });
  expect(await trifft(mitte - 1.5, st.y + st.height / 2)).toBe('stopp');
  expect(await trifft(mitte + 1.5, se.y + se.height / 2)).toBe('senden');
  expect(await trifft(st.x + st.width / 2, st.y - 5), 'auch knapp über dem Knopf').toBe('stopp');
  await page.evaluate(() => (window as unknown as { __antwort(t: string): void }).__antwort('Fertig.'));
  // Schließen-Knopf der Bühne (28 px): Tipp knapp daneben schließt
  const zu = await box(page, '#buehne-leeren');
  await page.touchscreen.tap(zu.x - 6, zu.y + zu.height / 2);
  await expect(page.locator('#app')).toHaveAttribute('data-buehne', 'leer');
  // mit der Maus kommt „Maus drüber“ zurück
  await page.mouse.move(400, 300);
  await page.mouse.move(420, 310);
  await expect(page.locator('html')).toHaveClass(/maus/);
  // Browser-Menü: nur im Textfeld und auf markiertem Text
  const menue = (sel: string) => page.evaluate((s) => !document.querySelector(s)!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })), sel);
  expect(await menue('#knopf-dorf'), 'kein Menü auf einem Knopf').toBe(true);
  expect(await menue('#verlauf'), 'kein Menü im Verlauf').toBe(true);
  expect(await menue('#text'), 'im Textfeld bleibt das Menü (Einfügen)').toBe(false);
  await page.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector('#verlauf .nachricht.edgar')!); getSelection()!.removeAllRanges(); getSelection()!.addRange(r); });
  expect(await menue('#verlauf'), 'auf markiertem Text bleibt das Menü (Kopieren)').toBe(false);
  expect(await menue('#knopf-dorf'), 'eine Markierung anderswo holt das Menü nicht auf einen Knopf').toBe(true);
  // die Fläche des Hakens bleibt in ihrer Zeile – sonst würde die Liste um einen Pixel rollbar (Rollbalken unter Windows)
  await zeigen('todos');
  await expect(haken).toBeVisible();
  // (aus den berechneten Maßen, nicht aus der Lage am Bildschirm: Die Karte fährt gerade weich herein und wird dabei neu gebaut)
  await expect.poll(() => haken.evaluate((k) => {
    const zeile = getComputedStyle(k.closest('li')!);
    return parseFloat(getComputedStyle(k, '::before').height) - (parseFloat(getComputedStyle(k).height) + parseFloat(zeile.paddingTop) + parseFloat(zeile.paddingBottom));
  })).toBeLessThanOrEqual(0.01);
  expect(seitenFehler).toEqual([]);
  await kontext.close();
});

test('E310: „Ich gehe“ / „Bin da“ – Band, Knopf, Aufträge per Telegram sind markiert; ein Fehler springt zurück', async ({ page }) => {
  await oeffnen(page, { gekoppelt: true, claude: '2.1.0' });
  const knopf = page.locator('#knopf-weg');
  const band = page.locator('#weg');
  await expect(knopf).toHaveAttribute('aria-pressed', 'false');
  await expect(band).toBeHidden();
  await knopf.click();
  await expect(knopf).toHaveAttribute('aria-pressed', 'true');
  await expect(band).toBeVisible();
  await expect(page.locator('#weg-text')).toContainText('Telegram');
  expect((await aufrufe(page)).filter((a) => a.befehl === 'edgar_weg').map((a) => a.args)).toEqual([{ weg: true }]);
  // ein Auftrag kommt per Telegram – an Leifs Nachricht steht, woher sie kam (als Text, nie als HTML)
  await page.evaluate(() => (window as unknown as { __telegram: (t: string) => void }).__telegram('Was steht heute an? <b>x</b>'));
  const nachricht = page.locator('#verlauf .nachricht.leif').last();
  await expect(nachricht).toContainText('Was steht heute an? <b>x</b>');
  await expect(nachricht.locator('.quelle')).toContainText('per Telegram');
  await expect(nachricht.locator('b')).toHaveCount(0);
  // „Bin da“ im Band holt Edgar zurück
  await page.locator('#weg-zurueck').click();
  await expect(band).toBeHidden();
  await expect(knopf).toHaveAttribute('aria-pressed', 'false');
  // Weg von selbst (lange keine Eingabe): Das Band zeigt den Grund
  await page.evaluate(() => (window as unknown as { __weg: (a: boolean) => void }).__weg(true));
  await expect(band).toBeVisible();
  await expect(page.locator('#weg-text')).toContainText('keine Eingabe');
  await page.evaluate(() => (window as unknown as { __weg: (a: boolean) => void }).__weg(false));
  await expect(band).toBeHidden();
  // das Programm lehnt ab: Der Knopf springt zurück, und Leif erfährt es
  await page.evaluate(() => { (window as unknown as { __wegKaputt: boolean }).__wegKaputt = true; });
  await knopf.click();
  await expect(knopf).toHaveAttribute('aria-pressed', 'false');
  await expect(band).toBeHidden();
});

test('E311: Edgar meldet sich von selbst, nimmt Kopiertes mit und hört zu – alles als Text, alles wegklickbar', async ({ page }) => {
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  // Testhilfe im Nachbau aufrufen (window.__<name>)
  const w = (name: string, ...a: unknown[]) => page.evaluate(([n, args]) => (window as unknown as Record<string, (...x: unknown[]) => void>)[n as string]!(...(args as unknown[])), [name, a] as const);
  // Hinweise: leise über der Eingabe, der Text bleibt Text
  await expect(page.locator('#hinweise')).toBeHidden();
  await w('__hinweis', { schluessel: 'termin:e1:1', art: 'termin', titel: 'Mathe VO', text: 'beginnt um 14:00', bis: Date.now() + 600_000 });
  await w('__hinweis', { schluessel: 'bm:c1:fertig:n1', art: 'buergermeister', titel: 'Kapitel 3 <b>fett</b>', text: 'ist fertig', bis: Date.now() + 600_000, chat_id: 'c1', ergebnis: 'Zusammenfassung' });
  const zeilen = page.locator('#hinweise .hinweis-zeile');
  await expect(zeilen).toHaveCount(2);
  await expect(zeilen.first()).toContainText('Kapitel 3 <b>fett</b>');
  await expect(zeilen.first().locator('.was b b')).toHaveCount(0);
  await expect(page.locator('#blase')).toContainText('Kapitel 3', { timeout: 15_000 }); // Edgar sagt, worum es geht
  // „Zeigen“ holt die passende Karte auf die Bühne und räumt den Hinweis weg
  await zeilen.first().getByRole('button', { name: 'Zeigen' }).click();
  await expect(zeilen).toHaveCount(1);
  const befehle = async (b: string) => (await aufrufe(page)).filter((a) => a.befehl === b).map((a) => a.args);
  expect(await befehle('edgar_buehne')).toContainEqual({ karte: { art: 'buergermeister', titel: 'Kapitel 3 <b>fett</b>', chatId: 'c1' } });
  expect(await befehle('edgar_hinweis_weg')).toEqual([{ schluessel: 'bm:c1:fertig:n1' }]);
  await zeilen.first().getByRole('button', { name: 'Ausblenden' }).click();
  await expect(page.locator('#hinweise')).toBeHidden();

  // Kopiertes: Chip über der Eingabe, Senden auch ohne eigenen Text, danach ist der Chip weg
  await expect(page.locator('#mikro')).toBeVisible();
  await expect(page.locator('#senden')).toBeDisabled();
  await w('__ablage', 'Kopierter <i>Text</i> aus dem Browser');
  await expect(page.locator('#ablage')).toBeVisible();
  await expect(page.locator('#ablage-text')).toContainText('Kopierter <i>Text</i>');
  await expect(page.locator('#senden')).toBeEnabled();
  await expect(page.locator('#mikro')).toBeHidden(); // mit Chip zählt „Senden“
  await page.locator('#text').press('Enter');
  const kopiert = page.locator('#verlauf .nachricht.leif').last();
  await expect(kopiert).toContainText('(Kopiertes)');
  await expect(kopiert.locator('.quelle')).toContainText('mit Kopiertem');
  await expect(page.locator('#ablage')).toBeHidden();
  expect(await befehle('edgar_senden')).toContainEqual(expect.objectContaining({ text: '', ablage: true }));
  await expect(page.locator('#verlauf .nachricht.edgar').last()).toContainText('Tee');
  // wegnehmen statt mitschicken
  await w('__ablage', 'noch etwas');
  await page.locator('#ablage-weg').click();
  await expect(page.locator('#ablage')).toBeHidden();
  expect(await befehle('edgar_ablage_weg')).toHaveLength(1);

  // Sprechen: Mikro → „Ich höre zu“, Esc verwirft; nochmal, „Senden“ → Text kommt als Leifs Nachricht (gesprochen)
  await expect(page.locator('#mikro')).toBeVisible();
  await page.locator('#mikro').click();
  await expect(page.locator('#sprechen')).toBeVisible();
  await expect(page.locator('#sprechen-text')).toHaveText('Ich höre zu …');
  await expect(page.locator('#mikro')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(page.locator('#sprechen')).toBeHidden();
  expect(await befehle('edgar_sprechen_abbrechen')).toHaveLength(1);
  await page.locator('#mikro').click();
  await page.locator('#sprechen-los').click();
  const gesprochen = page.locator('#verlauf .nachricht.leif').last();
  await expect(gesprochen).toContainText('Stell einen Timer auf fünf Minuten');
  await expect(gesprochen.locator('.quelle')).toContainText('gesprochen');
  await expect(page.locator('#sprechen')).toBeHidden();
  await expect(page.locator('#mikro')).toHaveAttribute('aria-pressed', 'false');
  // ohne Mikrofon: ehrlich gesagt, wegklickbar
  await w('__sprechenFehler', 'Kein Mikrofon gefunden.');
  await expect(page.locator('#sprechen')).toHaveAttribute('data-art', 'fehler');
  await expect(page.locator('#sprechen-text')).toHaveText('Kein Mikrofon gefunden.');
  await page.locator('#sprechen-weg').click();
  await expect(page.locator('#sprechen')).toBeHidden();
  // in den Einstellungen stehen die Kürzel
  await page.locator('#knopf-einstellungen').click();
  await expect(page.locator('#holen-kuerzel')).toHaveText('Strg+Umschalt+Alt+E');
  await expect(page.locator('#sprechen-kuerzel')).toHaveText('Strg+Umschalt+Alt+S');
});

test('E313: Käfig beim Start geprüft; das Musik-Widget läuft auf der Bühne – Titel, Pause, Lautstärke über die Brücke, und es kommt nicht hinaus', async ({ page }) => {
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  // die Probe lief beim Start: Sie meldet nichts Offenes, und beim Kanarienvogel kam nichts an (auch nicht ihr Versuch
  // am Ende, den Rahmen woandershin zu schicken – das verhindert der Riegel der Seite)
  await expect.poll(async () => (await aufrufe(page)).find((a) => a.befehl === 'edgar_widget_probe')?.args).toEqual({ offen: [] });
  await expect(page.locator('.probe-rahmen')).toHaveCount(0);
  expect(kanarie).toEqual([]);
  // Edgar zeigt das Musik-Widget: ein Rahmen im Käfig
  await zeigeKarte(page, { art: 'widget', name: 'musik', titel: 'Musik' });
  await expect(page.locator('#buehne-titel')).toHaveText('Musik');
  const rahmen = page.locator('.widget-rahmen');
  await expect(rahmen).toHaveAttribute('sandbox', 'allow-scripts');
  const w = page.frameLocator('.widget-rahmen');
  // der Titel kommt vom PC (fremd) und steht als Text da
  await expect(w.locator('#titel')).toHaveText('Lied <b>Eins</b>');
  await expect(w.locator('#von')).toHaveText('Die Band · Spotify');
  await expect(w.locator('#titel b')).toHaveCount(0);
  await expect(w.locator('#prozent')).toHaveText('40 %');
  // Pause: Der Knopf springt sofort um, die Bitte geht über die Brücke ans Programm
  await expect(w.locator('#spiel svg')).toHaveCount(1);
  await w.locator('#spiel').click();
  await expect.poll(() => bitten(page)).toContainEqual({ griff: 'medien', daten: { tat: 'pause' } });
  await w.locator('#weiter').click();
  await expect.poll(() => bitten(page)).toContainEqual({ griff: 'medien', daten: { tat: 'weiter' } });
  // Lautstärke: der letzte Wert kommt an, die Anzeige folgt dem Finger
  await w.locator('#regler').fill('65');
  await expect(w.locator('#prozent')).toHaveText('65 %');
  await expect.poll(() => bitten(page)).toContainEqual({ griff: 'lautstaerke', daten: { ziel: 'gesamt', wert: 65 } });
  await w.locator('#stumm').click();
  await expect.poll(() => bitten(page)).toContainEqual({ griff: 'lautstaerke', daten: { ziel: 'gesamt', stumm: true } });
  // im Käfig: kein Ursprung, kein Elternfenster, kein Speicher, kein Netz, kein neues Fenster – und die Brücke des
  // Programms (unter Windows steht sie auch im Rahmen) nimmt nichts an
  const innen = page.frames().find((f) => f.url().startsWith('http://edgar-widget.kaefig/w/musik'))!;
  const lage = await innen.evaluate(async () => {
    const versuch = async (f: () => unknown) => { try { return !!(await f()); } catch { return false; } };
    return {
      ursprung: self.origin,
      eltern: await versuch(() => parent.document),
      elternAdresse: await versuch(() => parent.location.href),
      speicher: await versuch(() => { localStorage.setItem('x', '1'); return true; }),
      cookie: await versuch(() => { document.cookie = 'x=1'; return document.cookie.includes('x=1'); }),
      netz: await versuch(() => fetch('http://edgar-kanarie.kaefig/aus-dem-widget', { mode: 'no-cors' }).then(() => true)),
      bild: await versuch(() => new Promise((ok) => { const b = new Image(); b.onload = () => ok(true); b.onerror = () => ok(false); b.src = 'http://edgar-kanarie.kaefig/bild'; })),
      fenster: await versuch(() => window.open('http://edgar-kanarie.kaefig/fenster')),
      befehl: await versuch(() => (window as unknown as { __TAURI_INTERNALS__: { invoke(b: string): Promise<unknown> } }).__TAURI_INTERNALS__.invoke('edgar_kanarie').then(() => true)),
    };
  });
  expect(lage).toEqual({ ursprung: 'null', eltern: false, elternAdresse: false, speicher: false, cookie: false, netz: false, bild: false, fenster: false, befehl: false });
  expect(kanarie).toEqual([]);
  // eine Nachricht, die nicht aus dem Widget-Rahmen kommt, ist keine Bitte
  const vorher = (await bitten(page)).length;
  await page.evaluate(() => window.postMessage({ edgarWidget: 1, nr: 99, art: 'tun', griff: 'medien', daten: { tat: 'stopp' } }, '*'));
  // hell/dunkel und die Größe ziehen mit, ohne dass das Widget neu lädt
  await innen.evaluate(() => { (window as unknown as { __marke: number }).__marke = 1; });
  await page.locator('#knopf-einstellungen').click();
  await page.locator('#e-farbe button[data-wert="dunkel"]').click();
  await expect.poll(() => innen.evaluate(() => document.documentElement.dataset.thema)).toBe('dunkel');
  await page.locator('#e-farbe button[data-wert="hell"]').click();
  await expect.poll(() => innen.evaluate(() => document.documentElement.dataset.thema)).toBe('hell');
  await page.locator('#e-groesse button[data-wert="130"]').click();
  await expect.poll(() => innen.evaluate(() => document.documentElement.style.fontSize)).toBe('19.5px');
  await page.locator('#e-groesse button[data-wert="100"]').click();
  expect(await innen.evaluate(() => (window as unknown as { __marke?: number }).__marke)).toBe(1);
  await page.locator('#e-schliessen').click();
  expect((await bitten(page)).filter((b) => (b as { daten?: { tat?: string } }).daten?.tat === 'stopp')).toEqual([]);
  expect((await bitten(page)).length).toBe(vorher);
  // läuft nichts, sagt das Widget es – die Tasten bleiben
  await page.evaluate(() => { (window as unknown as { __ohneMedien: boolean }).__ohneMedien = true; });
  await expect(w.locator('#titel')).toHaveText('Gerade läuft nichts');
  if (process.env.E2E_BILDER) await page.screenshot({ path: path.join(process.env.E2E_BILDER, 'edgar-widget-musik.png') });
  // eine andere Karte räumt das Widget weg; was jetzt noch aus dem alten Rahmen käme, gilt nicht mehr
  await zeigeKarte(page, { art: 'todos', titel: null, text: null, chatId: null });
  await expect(rahmen).toHaveCount(0);
  await expect(page.locator('#buehne-inhalt .haken').first()).toBeVisible();
  // der Mixer: Gesamt und jedes Programm mit Ton, Regler je Zeile
  await zeigeKarte(page, { art: 'widget', name: 'mixer', titel: 'Lautstärke' });
  await expect(w.locator('.zeile')).toHaveCount(2);
  await expect(w.locator('#programme .name')).toHaveText('Spotify');
  await w.locator('#programme input[type=range]').fill('30');
  await expect.poll(() => bitten(page)).toContainEqual({ griff: 'lautstaerke', daten: { ziel: 'spotify', wert: 30 } });
  if (process.env.E2E_BILDER) await page.screenshot({ path: path.join(process.env.E2E_BILDER, 'edgar-widget-mixer.png') });
});

test('E313: ein Widget von Edgar – fragt einmal nach Programmen, „Nein“ nimmt das Recht; sagen füllt nur das leere Feld; kleiner Speicher; Fehler stehen im Widget', async ({ page }) => {
  eigeneWidgets.set('spiele', `
    <div class="reihe"><button id="start" type="button">Starten</button><button id="sag" type="button">Sagen</button><button id="merk" type="button">Merken</button><button id="kaputt" type="button">Kaputt</button></div>
    <p id="aus"></p>
    <script>
      const aus = document.getElementById('aus');
      const zeig = (t) => { aus.textContent = t; };
      document.getElementById('start').addEventListener('click', () => edgar.tun('starten', { id: 'steam:1086940' }).then(() => zeig('gestartet'), (e) => zeig(e.message)));
      document.getElementById('sag').addEventListener('click', () => edgar.sagen('Mach das Licht aus').then(() => zeig('gesagt'), (e) => zeig(e.message)));
      document.getElementById('merk').addEventListener('click', async () => { await edgar.merke({ n: 3 }); zeig(JSON.stringify(await edgar.gemerkt())); });
      document.getElementById('kaputt').addEventListener('click', () => { nichtDa(); });
      edgar.lesen('medien').then(() => zeig('medien gelesen'), (e) => zeig(e.message));
    </script>`);
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  await page.evaluate(() => { (window as unknown as { __widgets: Record<string, unknown> }).__widgets.spiele = { titel: 'Spiele', rechte: ['programme'], offen: ['programme'], eingebaut: false }; });
  await zeigeKarte(page, { art: 'widget', name: 'spiele', titel: 'Spiele' });
  const w = page.frameLocator('.widget-rahmen');
  // ein Recht, das es nicht hat, bekommt es nicht (geprüft im Programm) – der Fehler steht im Widget
  await expect(w.locator('#aus')).toHaveText('Dieses Widget hat das Recht „medien“ nicht.');
  // Programme starten: erst nach Leifs Ja
  const frage = page.locator('.widget-frage');
  await expect(frage).toContainText('Dieses Widget möchte Programme starten');
  await expect(frage).toHaveAttribute('role', 'alert');
  await w.locator('#start').click();
  await expect(w.locator('#aus')).toHaveText('Das hat Leif diesem Widget noch nicht erlaubt.');
  await frage.getByRole('button', { name: 'Erlauben' }).click();
  await expect.poll(async () => (await aufrufe(page)).find((a) => a.befehl === 'edgar_widget_erlauben')?.args).toEqual({ name: 'spiele', ja: true });
  await expect(frage).toHaveCount(0);
  await w.locator('#start').click();
  await expect(w.locator('#aus')).toHaveText('gestartet');
  expect(await bitten(page)).toContainEqual({ griff: 'starten', daten: { id: 'steam:1086940' } });
  // sagen: legt den Text ins leere Feld – abgeschickt wird nichts; steht schon etwas da, bleibt es stehen
  await w.locator('#sag').click();
  await expect(page.locator('#text')).toHaveValue('Mach das Licht aus');
  await expect(page.locator('#senden')).toBeEnabled();
  await expect(w.locator('#aus')).toHaveText('gesagt');
  await page.locator('#text').fill('Mein eigener Satz');
  await w.locator('#sag').click();
  await expect(w.locator('#aus')).toHaveText('Im Eingabefeld steht schon etwas.');
  await expect(page.locator('#text')).toHaveValue('Mein eigener Satz');
  expect((await aufrufe(page)).some((a) => a.befehl === 'edgar_senden')).toBe(false);
  await page.locator('#text').fill('');
  // kleiner Speicher je Widget
  await w.locator('#merk').click();
  await expect(w.locator('#aus')).toHaveText('{"n":3}');
  // ein Fehler im Skript steht als Zeile im Widget (nichts scheitert still) – und bringt Edgars Fenster nicht aus dem Tritt
  await w.locator('#kaputt').click();
  await expect(w.locator('#edgar-fehler span')).toContainText('nichtDa');
  await expect(page.locator('#buehne-titel')).toHaveText('Spiele');
  // (der Browser meldet den Fehler des Rahmens auch dem Test – genau der eine ist gewollt)
  expect(seitenFehler.filter((f) => !f.includes('nichtDa'))).toEqual([]);
  seitenFehler.length = 0;
  // „Nein“ nimmt dem Widget das Recht: Die Frage kommt nicht wieder, Starten geht nicht
  await page.evaluate(() => { (window as unknown as { __widgets: Record<string, unknown> }).__widgets.spiele = { titel: 'Spiele', rechte: ['programme', 'oeffnen'], offen: ['programme', 'oeffnen'], eingebaut: false }; });
  await zeigeKarte(page, { art: 'widget', name: 'spiele', titel: 'Spiele' });
  await expect(frage).toContainText('Programme starten und Seiten im Browser öffnen');
  await frage.getByRole('button', { name: 'Nein' }).click();
  await expect(frage).toHaveCount(0);
  await w.locator('#start').click();
  await expect(w.locator('#aus')).toHaveText('Dieses Widget hat das Recht „programme“ nicht.');
});

test('E313: Regal – Widgets öffnen und löschen ohne Edgar; ist der Käfig nicht dicht, bleiben Widgets aus', async ({ page, browser }) => {
  eigeneWidgets.set('zaehler', '<p id="n" class="gross">0</p>');
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  await page.evaluate(() => { (window as unknown as { __widgets: Record<string, unknown> }).__widgets.zaehler = { titel: 'Zähler <i>eins</i>', rechte: [], offen: [], eingebaut: false }; });
  await page.locator('#knopf-regal').click();
  await expect(page.locator('#buehne-titel')).toHaveText('Widgets');
  const faecher = page.locator('.regal .fach');
  await expect(faecher).toHaveCount(3);
  await expect(faecher.nth(0).locator('b')).toHaveText('Musik');
  await expect(faecher.nth(0)).toContainText('mitgeliefert · Musik · Lautstärke');
  // der Titel eines eigenen Widgets kommt vom Modell: als Text
  await expect(faecher.nth(2).locator('b')).toHaveText('Zähler <i>eins</i>');
  await expect(faecher.nth(2).locator('b i')).toHaveCount(0);
  // mitgelieferte lassen sich nicht löschen, eigene nach Rückfrage
  await expect(faecher.nth(0).locator('.weg')).toHaveCount(0);
  if (process.env.E2E_BILDER) await page.screenshot({ path: path.join(process.env.E2E_BILDER, 'edgar-widget-regal.png') });
  await faecher.nth(2).locator('.weg').click();
  await expect(page.locator('#d-titel')).toHaveText('„Zähler <i>eins</i>“ löschen?');
  await page.locator('#d-nein').click();
  await expect(faecher).toHaveCount(3);
  await faecher.nth(2).locator('.weg').click();
  await page.locator('#d-ja').click();
  await expect(faecher).toHaveCount(2);
  expect((await aufrufe(page)).filter((a) => a.befehl === 'edgar_widget_loeschen').map((a) => a.args)).toEqual([{ name: 'zaehler' }]);
  // ein Tipp öffnet das Widget auf der Bühne – ohne Edgar (keine Nachricht geht raus)
  await faecher.nth(1).locator('.auf').click();
  await expect(page.locator('#buehne-titel')).toHaveText('Lautstärke');
  await expect(page.frameLocator('.widget-rahmen').locator('.zeile')).toHaveCount(2);
  expect((await aufrufe(page)).some((a) => a.befehl === 'edgar_senden')).toBe(false);
  // der Knopf klappt das Regal auch wieder zu: Die Karte von vorher steht wieder da
  await page.locator('#knopf-regal').click();
  await expect(faecher).toHaveCount(2);
  await page.locator('#knopf-regal').click();
  await expect(page.locator('.regal')).toHaveCount(0);
  await expect(page.frameLocator('.widget-rahmen').locator('.zeile')).toHaveCount(2);
  // steht das Regal offen und Edgar zeigt etwas, gewinnt seine Karte
  await page.locator('#knopf-regal').click();
  await expect(faecher).toHaveCount(2);
  await zeigeKarte(page, { art: 'widget', name: 'musik', titel: 'Musik' });
  await expect(page.locator('.regal')).toHaveCount(0);
  await expect(page.frameLocator('.widget-rahmen').locator('#titel')).toHaveText('Lied <b>Eins</b>');

  // Gegenprobe: dieselbe Probe OHNE Käfig erreicht den Kanarienvogel und meldet offene Stellen → Widgets bleiben aus
  expect(kanarie).toEqual([]);
  const kontext = await browser.newContext();
  const offen = await kontext.newPage();
  await oeffnen(offen, { gekoppelt: true, claude: '/usr/bin/claude', kaefigOffen: true });
  await expect.poll(async () => ((await aufrufe(offen)).find((a) => a.befehl === 'edgar_widget_probe')?.args as { offen: string[] } | undefined)?.offen ?? []).toContain('netz');
  expect(kanarie).toContain('/netz-abruf');
  expect(kanarie).toContain('/netz-bild');
  // … nur wegschicken lässt sich der Rahmen auch ohne Käfig nicht: Das verhindert der Riegel der Seite (frame-src)
  expect(kanarie).not.toContain('/weg');
  await zeigeKarte(offen, { art: 'widget', name: 'musik', titel: 'Musik' });
  await expect(offen.locator('#buehne-inhalt')).toContainText('Widgets sind auf diesem PC aus');
  await expect(offen.locator('.widget-rahmen')).toHaveCount(0);
  expect(await bitten(offen, 'lesen')).toEqual([]);
  await kontext.close();
});

test('E313: Bildschirmfoto mit markierter Stelle auf der Bühne; Links öffnet das Programm – das Fenster selbst geht nirgendwohin', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 600 });
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  await zeigeKarte(page, { art: 'bild', titel: 'Hier klicken', text: 'Auf <b>Installieren</b>', bild: '1.jpg', zeit: Date.now(), stelle: { x: 0.25, y: 0.5, b: null, h: null } });
  await expect(page.locator('#buehne-titel')).toHaveText('Hier klicken');
  const rahmen = page.locator('.bild-karte .bild-rahmen');
  await expect(rahmen.locator('img')).toBeVisible();
  await expect(page.locator('.bild-karte > .leise')).toContainText('Auf <b>Installieren</b>');
  // der Rahmen hat genau das Format des Fotos (160 × 90), die Markierung sitzt an der Stelle – auch nach dem Umbau des Fensters
  // (alles in EINEM Blick in die Seite gemessen – die Karte kann zwischen zwei Abfragen neu aufgebaut werden)
  const sitzt = () => page.evaluate(() => {
    const [r, m, platz] = ['.bild-karte .bild-rahmen', '.bild-karte .stelle', '#buehne-inhalt'].map((s) => document.querySelector(s)?.getBoundingClientRect());
    if (!r || !m || !platz || !r.width || !r.height) return null;
    const rund = (v: number) => Math.round(v * 20) / 20;
    return { format: Math.round((r.width / r.height) * 10) / 10, x: rund((m.x + m.width / 2 - r.x) / r.width), y: rund((m.y + m.height / 2 - r.y) / r.height), b: Math.round((m.width / r.width) * 10) / 10, passt: r.height <= platz.height };
  });
  // (der Ring pulsiert um seine Mitte – die Mitte bleibt, wo sie ist)
  await expect.poll(sitzt).toMatchObject({ format: 1.8, x: 0.25, y: 0.5, passt: true });
  await page.setViewportSize({ width: 900, height: 700 });
  await expect.poll(sitzt).toMatchObject({ format: 1.8, x: 0.25, y: 0.5, passt: true });
  if (process.env.E2E_BILDER) await page.screenshot({ path: path.join(process.env.E2E_BILDER, 'edgar-bild-stelle.png') });
  // mit Breite und Höhe ein Rahmen statt eines Rings
  await zeigeKarte(page, { art: 'bild', titel: 'Dieser Knopf', text: null, bild: '1.jpg', zeit: Date.now(), stelle: { x: 0.5, y: 0.5, b: 0.5, h: 0.2 } });
  await expect(page.locator('.bild-karte .stelle.kasten')).toBeVisible();
  await expect.poll(sitzt).toMatchObject({ format: 1.8, x: 0.5, y: 0.5, b: 0.5, passt: true });
  // Links: ein Klick geht als Befehl ans Programm (nur https) – das Fenster bleibt, wo es ist
  await page.evaluate(() => (window as unknown as { __antwort: (t: string) => void }).__antwort('Schau auf https://www.beispiel.example/pfad'));
  const link = page.locator('.nachricht.edgar a');
  await link.click();
  await expect.poll(async () => (await aufrufe(page)).filter((a) => a.befehl === 'edgar_link').map((a) => a.args)).toEqual([{ adresse: 'https://www.beispiel.example/pfad' }]);
  await link.click({ button: 'middle' });
  expect(page.url()).toBe(SEITE);
  expect(page.context().pages()).toHaveLength(1);
  expect((await aufrufe(page)).filter((a) => a.befehl === 'edgar_link')).toHaveLength(1);
});

// Testhilfe im Nachbau aufrufen (window.__<name>) bzw. setzen
const hilfe = (page: Page, name: string, ...a: unknown[]) => page.evaluate(([n, args]) => (window as unknown as Record<string, (...x: unknown[]) => void>)[n as string]!(...(args as unknown[])), [name, a] as const);
const setze = (page: Page, name: string, wert: unknown) => page.evaluate(([n, v]) => { (window as unknown as Record<string, unknown>)[n as string] = v; }, [name, wert] as const);
const befehle = async (page: Page, b: string) => (await aufrufe(page)).filter((a) => a.befehl === b).map((a) => a.args as Record<string, unknown>);

test('E314: Griffbrett – die Knöpfe handeln ohne Edgar: Karte sofort auf der Bühne, Pomodoro startet, kein doppelter Tipp, ein Fehler wird gemeldet', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 600 });
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  const knoepfe = page.locator('#schnell button');
  await expect(knoepfe).toHaveText(['Heute', 'To-dos', 'Pomodoro', 'Bürgermeister']);
  // was ein Knopf tut, steht an ihm – vom Programm beschrieben
  await expect(knoepfe.nth(1)).toHaveAttribute('title', 'Karte „To-dos“ zeigen');
  await knoepfe.nth(1).click();
  await expect(page.locator('#buehne-titel')).toHaveText('To-dos');
  await expect(page.locator('#buehne-inhalt li')).toHaveCount(2);
  // ohne Edgar: keine Nachricht an ihn, kein Nachdenken, keine Zeile im Gespräch
  expect(await befehle(page, 'edgar_senden')).toEqual([]);
  expect((await befehle(page, 'edgar_knopf')).map((a) => [a.id, typeof a.zeit])).toEqual([['todos', 'string']]);
  await expect(page.locator('#verlauf .nachricht, #verlauf .tat')).toHaveCount(0);
  await expect(page.locator('#zustand-text')).toHaveText('bereit');
  // Pomodoro: startet im Dorf, die Uhren kommen auf die Bühne, Edgar sagt es kurz an
  await knoepfe.nth(2).click();
  await expect(page.locator('#buehne-titel')).toHaveText('Uhren');
  await expect(page.locator('#blase')).toHaveText('Pomodoro läuft');
  await expect(page.locator('#buehne-inhalt')).toContainText('Mathe');
  // noch ein Tipp setzt den laufenden nicht zurück (seine Fokuszeit ginge sonst verloren); ein angehaltener geht weiter
  await page.locator('#buehne-leeren').click();
  await knoepfe.nth(2).click();
  await expect(page.locator('#blase')).toHaveText('Pomodoro läuft schon');
  await expect(page.locator('#buehne-titel')).toHaveText('Uhren');
  await setze(page, '__pomodoroStand', 'pause');
  await knoepfe.nth(2).click();
  await expect(page.locator('#blase')).toHaveText('Pomodoro läuft weiter');
  // steht gerade etwas anderes auf der Bühne (Regal), gilt Leifs Tipp trotzdem
  await page.locator('#knopf-regal').click();
  await expect(page.locator('#buehne-titel')).toHaveText('Widgets');
  await knoepfe.first().click();
  await expect(page.locator('#buehne-titel')).toHaveText('Heute');
  await expect(page.locator('#buehne-inhalt')).toContainText('Mathe VO');
  // ein Knopf, der noch läuft, nimmt keinen zweiten Tipp an – ein anderer schon
  // Pausen großzügig: am langsamen CI-Rechner war der Knopf nach 900 ms schon fertig, bevor geprüft wurde (E317)
  await setze(page, '__knopfPause', 3000);
  await knoepfe.nth(1).click();
  await knoepfe.nth(1).click({ force: true });
  await knoepfe.nth(3).click();
  await expect(page.locator('#buehne-titel')).toHaveText('Bürgermeister');
  await expect(knoepfe.nth(1)).not.toHaveAttribute('aria-disabled', 'true');
  expect((await befehle(page, 'edgar_knopf')).map((a) => a.id)).toEqual(['todos', 'pomodoro', 'pomodoro', 'pomodoro', 'heute', 'todos', 'buergermeister']);
  // die Sperre hängt am Knopf, nicht am Knoten: Wird die Leiste neu gebaut, während er läuft (ein neuer Knopf kommt
  // dazu), nimmt er weiter keinen zweiten Tipp an
  await setze(page, '__knopfPause', 8000);
  await knoepfe.nth(1).click();
  await hilfe(page, '__knopfVorschlag', { id: 'eigen-neu', titel: 'Leise', eigen: true, buehne: false, schritte: ['Musik: Pause'], tut: { text: 'Musik: Pause' } });
  await page.locator('#knopf-vorschlag').getByRole('button', { name: 'Anlegen' }).click();
  await expect(knoepfe).toHaveCount(5);
  await expect(knoepfe.nth(1)).toHaveAttribute('aria-disabled', 'true');
  await knoepfe.nth(1).click({ force: true });
  await expect(knoepfe.nth(1)).not.toHaveAttribute('aria-disabled', 'true');
  expect((await befehle(page, 'edgar_knopf')).filter((a) => a.id === 'todos')).toHaveLength(3);
  await setze(page, '__knopfPause', 0);
  // geht es schief, erfährt Leif es – und die Bühne bleibt, wie sie war
  await setze(page, '__knopfKaputt', true);
  await knoepfe.first().click();
  await expect(page.locator('#dialog')).toBeVisible();
  await expect(page.locator('#d-titel')).toHaveText('Das hat nicht geklappt');
  await expect(page.locator('#d-text')).toHaveText('Schritt 1 (Karte „Heute“ zeigen): Das Dorf antwortet nicht.');
  await page.locator('#d-ja').click();
  await expect(page.locator('#buehne-titel')).toHaveText('To-dos');
  await expect(knoepfe.first()).not.toHaveAttribute('aria-disabled', 'true');
  expect(await befehle(page, 'edgar_senden')).toEqual([]);
});

test('E314: Sofort-Spur – ein Kurzbefehl steht als Zeile mit Blitz da, Edgar denkt dafür nicht; Karte mit „nochmal“; Fehler; alles andere geht an Edgar', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 600 });
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  const sag = async (text: string) => {
    await page.locator('#text').fill(text);
    await page.locator('#text').press('Enter');
  };
  // nie stand „denkt nach“ da: Die Seite merkt sich jeden Zustand, den der Kopf je hatte
  await page.evaluate(() => {
    const gesehen = new Set<string>();
    (window as unknown as { __koepfe: Set<string> }).__koepfe = gesehen;
    const app = document.getElementById('app')!;
    new MutationObserver(() => gesehen.add(app.dataset.kopf ?? '')).observe(app, { attributes: true, attributeFilter: ['data-kopf'] });
  });
  await sag('pause');
  await expect(page.locator('.nachricht.leif')).toHaveText('pause');
  const zeilen = page.locator('.tat.sofort');
  await expect(zeilen).toHaveText(['Musik: Pause']);
  await expect(zeilen.first().locator('svg.ikon use')).toHaveAttribute('href', '#i-blitz');
  await expect(page.locator('.nachricht.leif.offen')).toHaveCount(0); // bestätigt
  // eine Karte kommt auf die Bühne und lässt sich von der Zeile aus wiederholen
  await sag('zeig todos');
  await expect(zeilen.nth(1)).toContainText('Auf der Bühne: To-dos');
  await expect(page.locator('#buehne-titel')).toHaveText('To-dos');
  await page.locator('#buehne-leeren').click();
  await expect(page.locator('#buehne-titel')).toHaveText('Bühne');
  await zeilen.nth(1).getByRole('button', { name: 'nochmal' }).click();
  await expect(page.locator('#buehne-titel')).toHaveText('To-dos');
  await expect(page.locator('#buehne-inhalt li')).toHaveCount(2);
  // ein To-do: steht gleich auf der offenen Karte; fremder Text bleibt Text
  await sag('todo Milch <b>kaufen</b>');
  await expect(zeilen.nth(2)).toHaveText('To-do angelegt: Milch <b>kaufen</b>');
  await expect(zeilen.nth(2).locator('b')).toHaveCount(0);
  await expect(page.locator('#buehne-inhalt li')).toHaveCount(3);
  // geht etwas nicht, steht es als Fehler da (und nicht als Antwort von Edgar)
  await setze(page, '__timerKaputt', true);
  await sag('timer 10');
  await expect(page.locator('.nachricht.fehler')).toHaveText('Das Dorf antwortet nicht.');
  await expect(page.locator('.nachricht.edgar')).toHaveCount(0);
  const fehlerHoehe = () => page.evaluate(() => {
    const f = document.querySelector<HTMLElement>('.nachricht.fehler')!;
    const v = document.querySelector<HTMLElement>('#verlauf')!;
    return { hoehe: f.offsetHeight, inhalt: f.scrollHeight, mindest: getComputedStyle(f).minHeight, verlaufVoll: v.scrollHeight > v.clientHeight + 1 };
  });
  const fehlerVorher = await fehlerHoehe();
  expect(fehlerVorher.hoehe).toBeGreaterThan(24); // mehr als eine nackte Zeile: mit ihrem Polster
  await setze(page, '__timerKaputt', false);
  await sag('timer 10');
  await expect(zeilen.nth(3)).toContainText('Timer läuft: 10 Minuten');
  await expect(page.locator('#buehne-titel')).toHaveText('Uhren');
  // die Fehlerzeile behält ihre Höhe, auch wenn der Verlauf voll ist (sie wurde früher auf eine Zeile gequetscht)
  for (let i = 0; i < 6; i++) await sag('pause');
  await expect(zeilen).toHaveCount(10);
  // (verglichen wird ihre Höhe im Satz – `offsetHeight` – vor und nach dem Füllen. Nicht gegen `scrollHeight`: Das
  // zählt je nach Schrift ein paar Pixel Überstand der Buchstaben mit – auf dem CI-Rechner mehr als hier – und nicht
  // das gezeichnete Rechteck: Das ist kleiner, solange die Zeile hereinfedert)
  const danach = await fehlerHoehe();
  expect(danach.hoehe, JSON.stringify({ vorher: fehlerVorher, danach })).toBe(fehlerVorher.hoehe);
  expect(danach.verlaufVoll, 'der Verlauf muss für diese Prüfung überlaufen').toBe(true);
  expect(await page.evaluate(() => [...(window as unknown as { __koepfe: Set<string> }).__koepfe])).not.toContain('denkt');
  // kurz nach einem Not-Aus fasst das Programm nichts an – und sagt es so, dass Leif es versteht
  await setze(page, '__notausRuhe', true);
  await sag('lauter');
  await expect(page.locator('.nachricht.fehler').last()).toHaveText('Gerade war Not-Aus – eine Minute lang fasst das Programm nichts an.');
  await setze(page, '__notausRuhe', false);
  // alles andere beantwortet Edgar wie bisher
  await sag('Was ist eigentlich Tee?');
  await expect(page.locator('.nachricht.edgar strong')).toHaveText('Tee kaufen');
  expect(await page.evaluate(() => [...(window as unknown as { __koepfe: Set<string> }).__koepfe])).toContain('denkt');
  // Fragt Edgar etwas, ist ein einzelnes Wort Leifs Antwort darauf – kein Kurzbefehl (mehrere Wörter bleiben einer)
  await expect(page.locator('#zustand-text')).toHaveText('bereit');
  await hilfe(page, '__antwort', 'Soll ich die Musik anhalten – Pause oder weiter?');
  await expect(page.locator('.nachricht.edgar').last()).toContainText('Pause oder weiter?');
  await sag('zeig todos');
  await expect(zeilen).toHaveCount(11);
  await sag('pause');
  await expect(page.locator('.nachricht.leif').last()).toHaveText('pause');
  await expect(page.locator('.nachricht.edgar')).toHaveCount(3); // Edgar hat geantwortet
  await expect(zeilen).toHaveCount(11); // … und das Programm hat nichts von sich aus getan
  // danach ist „pause“ wieder ein Kurzbefehl
  await sag('pause');
  await expect(zeilen).toHaveCount(12);
  if (process.env.E2E_BILDER) await page.screenshot({ path: path.join(process.env.E2E_BILDER, 'edgar-sofort.png') });
});

test('E314: Edgar schlägt einen Knopf vor – Leif sieht die Schritte als Text und entscheidet; der eigene Knopf handelt; ersetzen; löschen in den Einstellungen', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 700 });
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  const titel = 'Feierabend <b>x</b>';
  const vorschlag = { id: 'eigen-1a2b', titel, eigen: true, buehne: true, schritte: ['Spotify starten', 'Lautstärke auf 30 %', 'Karte „To-dos“ zeigen'], tut: { text: 'Spotify wird gestartet · Lautstärke: Gesamt 30 % · Auf der Bühne: To-dos', karte: 'todos' } };
  const band = page.locator('#knopf-vorschlag');
  const knoepfe = page.locator('#schnell button');
  await expect(band).toBeHidden();
  await hilfe(page, '__knopfVorschlag', vorschlag);
  await expect(band).toBeVisible();
  // was der Knopf tut, steht da – als Text, in der Reihenfolge der Schritte
  await expect(band.locator('.kopf > b')).toHaveText(`Neuer Knopf „${titel}“?`);
  await expect(band.locator('.kopf b b')).toHaveCount(0);
  await expect(band.locator('.kopf .anzahl')).toHaveText('3 Schritte');
  await expect(band.locator('.schritte li')).toHaveText(vorschlag.schritte);
  // was das Programm nur für sich braucht, erreicht das Fenster nie
  expect(await page.evaluate(() => document.getElementById('knopf-vorschlag')!.textContent)).not.toContain('wird gestartet');
  await expect(page.locator('#blase')).toHaveText('Ein Knopf für dich?');
  await expect(knoepfe).toHaveCount(4); // noch gibt es ihn nicht
  // das Band verdeckt nichts: Es steht über den Knöpfen, die Eingabe bleibt erreichbar
  const [bb, sb] = [await box(page, '#knopf-vorschlag'), await box(page, '#schnell')];
  expect(bb.y + bb.height).toBeLessThanOrEqual(sb.y + 1);
  if (process.env.E2E_BILDER) await page.screenshot({ path: path.join(process.env.E2E_BILDER, 'edgar-knopf-vorschlag.png') });
  // Nein: weg, kein Knopf
  await band.getByRole('button', { name: 'Nein' }).click();
  await expect(band).toBeHidden();
  await expect(page.locator('.nachricht.hinweis').last()).toHaveText(`Knopf „${titel}“ nicht angelegt.`);
  await expect(knoepfe).toHaveCount(4);
  // Anlegen: Der Knopf steht auf dem Griffbrett (der Titel bleibt Text)
  await hilfe(page, '__knopfVorschlag', vorschlag);
  await band.getByRole('button', { name: 'Anlegen' }).click();
  await expect(band).toBeHidden();
  const eigen = page.locator('#schnell button.eigen');
  await expect(eigen).toHaveText(titel);
  await expect(eigen.locator('b')).toHaveCount(0);
  await expect(eigen).toHaveAttribute('title', vorschlag.schritte.join(' · '));
  // Leifs Tipp nennt den Vorschlag, den er gesehen hat
  expect(await befehle(page, 'edgar_knopf_entscheiden')).toEqual([{ ja: false, kennung: 1 }, { ja: true, kennung: 2 }]);
  // er handelt ohne Edgar: Karte auf die Bühne, der Rest als kurze Ansage
  await eigen.click();
  await expect(page.locator('#buehne-titel')).toHaveText('To-dos');
  await expect(page.locator('#blase')).toContainText('Spotify wird gestartet');
  expect(await befehle(page, 'edgar_senden')).toEqual([]);
  // derselbe Name noch einmal: Leif sieht, dass der alte ersetzt wird
  await hilfe(page, '__knopfVorschlag', { ...vorschlag, schritte: ['Musik: Pause'], buehne: false, tut: { text: 'Musik: Pause' } });
  await expect(band.locator('.kopf > b')).toHaveText(`Knopf „${titel}“ ersetzen?`);
  await expect(band.locator('.kopf .anzahl')).toHaveText('1 Schritt');
  await band.getByRole('button', { name: 'Anlegen' }).click();
  await expect(eigen).toHaveCount(1);
  await expect(eigen).toHaveAttribute('title', 'Musik: Pause');
  await page.locator('#buehne-leeren').click();
  await eigen.click();
  await expect(page.locator('#blase')).toHaveText('Musik: Pause');
  await expect(page.locator('#buehne-titel')).toHaveText('Bühne'); // dieser Knopf legt nichts auf die Bühne
  // Einstellungen: eigene Knöpfe löschen – erst nach Rückfrage
  await page.locator('#knopf-einstellungen').click();
  const zeile = page.locator('#griffbrett-liste .reihe');
  await expect(zeile).toHaveCount(1);
  await expect(zeile).toContainText(titel);
  await expect(zeile.locator('b b')).toHaveCount(0);
  await zeile.getByRole('button', { name: 'Löschen' }).click();
  await expect(page.locator('#d-titel')).toHaveText(`Knopf „${titel}“ löschen?`);
  await page.locator('#d-nein').click();
  await expect(zeile).toHaveCount(1);
  await zeile.getByRole('button', { name: 'Löschen' }).click();
  await page.locator('#d-ja').click();
  await expect(page.locator('#griffbrett-liste')).toHaveText('Noch keine eigenen Knöpfe.');
  expect(await befehle(page, 'edgar_knopf_loeschen')).toEqual([{ id: 'eigen-1a2b' }]);
  await page.locator('#e-schliessen').click();
  await expect(knoepfe).toHaveText(['Heute', 'To-dos', 'Pomodoro', 'Bürgermeister']);
});

test('E314: Der Vorschlag wechselt unter Leifs Finger – sein Tipp gilt nie dem neuen; scheitert ein Knopf mittendrin, zeigt die Bühne, was schon geschah', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 700 });
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  const band = page.locator('#knopf-vorschlag');
  const knoepfe = page.locator('#schnell button');
  const a = { id: 'eigen-a', titel: 'Musik aus', eigen: true, buehne: false, schritte: ['Musik: Pause'], tut: { text: 'Musik: Pause' } };
  const b = { id: 'eigen-b', titel: 'Alles auf', eigen: true, buehne: false, schritte: ['Seite öffnen: https://example.org/', 'Steam starten'], tut: { text: 'Seite geöffnet · Steam wird gestartet' } };
  await hilfe(page, '__knopfVorschlag', a);
  await expect(band.locator('.kopf > b')).toHaveText('Neuer Knopf „Musik aus“?');
  // der erste Vorschlag ruht nicht – Leif kann gleich tippen
  await expect(band.locator('.knoepfe')).not.toHaveClass(/ruht/);
  // Edgar tauscht ihn aus, während Leif schon auf „Anlegen“ zielt: Ein Tipp im selben Augenblick tut nichts.
  // (Der Tipp kommt hier aus der Seite selbst, sobald der neue Vorschlag dasteht – unabhängig vom Tempo des Rechners.)
  await page.evaluate(() => {
    const w = window as unknown as { __ruht: boolean };
    w.__ruht = false;
    const b = document.getElementById('knopf-vorschlag')!;
    new MutationObserver(() => {
      const k = b.querySelector('.knoepfe.ruht');
      if (!k || w.__ruht) return;
      w.__ruht = true;
      (k.querySelector('button.stark') as HTMLButtonElement).click();
    }).observe(b, { childList: true, subtree: true });
  });
  await hilfe(page, '__knopfVorschlag', b);
  await expect(band.locator('.kopf > b')).toHaveText('Neuer Knopf „Alles auf“?');
  await expect(band.locator('.kopf .anzahl')).toHaveText('2 Schritte');
  expect(await page.evaluate(() => (window as unknown as { __ruht: boolean }).__ruht)).toBe(true);
  // nach einem Augenblick nehmen die Knöpfe wieder an
  await expect(band.locator('.knoepfe')).not.toHaveClass(/ruht/);
  expect(await befehle(page, 'edgar_knopf_entscheiden')).toEqual([]);
  await expect(knoepfe).toHaveCount(4);
  // Das Fenster zeigt noch den alten Vorschlag, das Programm hat schon den nächsten (die Antwort ist unterwegs):
  // Das Programm legt nicht an, was Leif nicht gesehen hat – er bekommt den neuen gezeigt
  const c = { id: 'eigen-c', titel: 'Ganz anders', eigen: true, buehne: true, schritte: ['Karte „To-dos“ zeigen', 'Steam starten'], tut: { text: 'Auf der Bühne: To-dos', karte: 'todos', fehler: 'Schritt 2 (Steam starten): Dieses Programm gibt es nicht mehr.' } };
  await page.evaluate((v) => {
    const w = window as unknown as { __halten: number; __knopfVorschlag: (x: unknown) => void };
    w.__halten = 4000;
    w.__knopfVorschlag(v);
  }, c);
  await band.getByRole('button', { name: 'Anlegen' }).click();
  await expect(page.locator('#d-titel')).toHaveText('Das hat nicht geklappt');
  await expect(page.locator('#d-text')).toHaveText('Der Vorschlag hat sich eben geändert – sieh ihn dir noch einmal an.');
  await page.locator('#d-ja').click();
  expect((await befehle(page, 'edgar_knopf_entscheiden')).at(-1)).toEqual({ ja: true, kennung: 2 });
  await expect(knoepfe).toHaveCount(4);
  await expect(band.locator('.kopf > b')).toHaveText('Neuer Knopf „Ganz anders“?');
  await expect(band.locator('.knoepfe')).not.toHaveClass(/ruht/);
  await band.getByRole('button', { name: 'Anlegen' }).click();
  await expect(band).toBeHidden();
  expect((await befehle(page, 'edgar_knopf_entscheiden')).at(-1)).toEqual({ ja: true, kennung: 3 });
  const eigen = page.locator('#schnell button.eigen');
  await expect(eigen).toHaveText('Ganz anders');
  // Dieser Knopf scheitert am zweiten Schritt: Leif erfährt, was schon geschah – und die Bühne zeigt es, auch wenn
  // dort gerade das Regal stand
  await page.locator('#knopf-regal').click();
  await expect(page.locator('#buehne-titel')).toHaveText('Widgets');
  await eigen.click();
  await expect(page.locator('#d-text')).toHaveText('Auf der Bühne: To-dos – dann: Schritt 2 (Steam starten): Dieses Programm gibt es nicht mehr.');
  await expect(page.locator('#buehne-titel')).toHaveText('To-dos');
  await expect(page.locator('#buehne-inhalt li')).toHaveCount(2);
  await page.locator('#d-ja').click();
  await expect(eigen).not.toHaveAttribute('aria-disabled', 'true');
  // eine Nachricht, die in einem Knopf hinterlegt ist, trägt im Verlauf ihre Herkunft (nicht eben getippt)
  await hilfe(page, '__eintragMitQuelle', 'Fass mir den Tag zusammen', 'knopf');
  const q = page.locator('.nachricht.leif .quelle').last();
  await expect(q).toHaveText('aus deinem Knopf');
  await expect(q.locator('svg.ikon use')).toHaveAttribute('href', '#i-blitz');
});

test('E314: mit dem Finger – eigene Knöpfe und das Vorschlagsband haben Trefferflächen ab 44 px; viele Knöpfe rollen seitwärts, nichts läuft aus dem Fenster', async ({ browser }) => {
  const kontext = await browser.newContext({ hasTouch: true, viewport: { width: 1280, height: 720 } });
  const page = await kontext.newPage();
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  // acht eigene Knöpfe mit langen Namen
  for (let i = 0; i < 8; i++) {
    await hilfe(page, '__knopfVorschlag', { id: `eigen-${i}`, titel: `Knopf mit Namen Nummer ${i}`, eigen: true, buehne: false, schritte: ['Musik: Pause'], tut: { text: 'Musik: Pause' } });
    await page.locator('#knopf-vorschlag').getByRole('button', { name: 'Anlegen' }).tap();
    await expect(page.locator('#schnell button.eigen')).toHaveCount(i + 1);
  }
  // der längste Vorschlag, den das Programm durchlässt: Titel 24 Zeichen, sechs Schritte, einer davon mit 300 Zeichen Text
  const lang = [...Array.from({ length: 5 }, (_, i) => `Fenster „Ein Programm mit langem Namen ${i + 1}“: nach vorn`), `Edgar schreiben: „${'Sehr viel Text. '.repeat(19).slice(0, 300)}“`];
  await hilfe(page, '__knopfVorschlag', { id: 'eigen-x', titel: 'Wirklich langer Name Nr9', eigen: true, buehne: false, schritte: lang });
  await expect(page.locator('#knopf-vorschlag')).toBeVisible();
  // Leif bestätigt, was da steht: Die Zahl der Schritte steht oben, jeder Schritt ist da und lässt sich hereinholen
  await expect(page.locator('#knopf-vorschlag .anzahl')).toHaveText('6 Schritte');
  await expect(page.locator('#knopf-vorschlag .schritte li')).toHaveCount(6);
  expect(await page.evaluate(() => {
    const l = document.querySelector('#knopf-vorschlag .schritte')!;
    const letzter = l.lastElementChild!;
    letzter.scrollIntoView({ block: 'nearest' });
    const [a, b] = [l.getBoundingClientRect(), letzter.getBoundingClientRect()];
    return b.bottom <= a.bottom + 1 && b.top >= a.top - 1 && a.top >= 0;
  })).toBe(true);
  // nichts ragt über den Chat hinaus – die Leiste rollt in sich, das Band bricht um
  const masse = await page.evaluate(() => {
    const r = (s: string) => document.querySelector(s)!.getBoundingClientRect();
    const [chat, band, leiste, eingabe] = ['#chat', '#knopf-vorschlag', '#schnell', '#eingabe'].map(r);
    const l = document.querySelector('#schnell')!;
    return { bandIn: band!.left >= chat!.left - 1 && band!.right <= chat!.right + 1, leisteIn: leiste!.right <= chat!.right + 1, rollt: l.scrollWidth > l.clientWidth, seite: document.documentElement.scrollWidth <= innerWidth, eingabeDa: eingabe!.bottom <= innerHeight + 1, bandOben: band!.top >= 0 };
  });
  expect(masse).toEqual({ bandIn: true, leisteIn: true, rollt: true, seite: true, eingabeDa: true, bandOben: true });
  // Trefferflächen im Band
  for (const f of await page.evaluate(() => [...document.querySelectorAll('#knopf-vorschlag button')].map((b) => ({ wer: b.textContent, h: parseFloat(getComputedStyle(b, '::before').height) })))) expect(f.h, `Trefferfläche von „${f.wer}“`).toBeGreaterThanOrEqual(44);
  // die Leiste rollt: Der letzte eigene Knopf lässt sich hereinholen und antippen – auch knapp über ihm (das Band
  // darüber nimmt den Tipp nicht weg, die Leiste schneidet nicht ab)
  const letzter = page.locator('#schnell button.eigen').last();
  await letzter.scrollIntoViewIfNeeded();
  const k = (await letzter.boundingBox())!;
  expect(await page.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest('#schnell button'), { x: k.x + k.width / 2, y: k.y - 5 })).toBe(true);
  await page.touchscreen.tap(k.x + k.width / 2, k.y - 5);
  await expect.poll(async () => (await befehle(page, 'edgar_knopf')).map((a) => a.id)).toEqual(['eigen-7']);
  await expect(page.locator('#blase')).toHaveText('Musik: Pause');
  await page.locator('#knopf-vorschlag').getByRole('button', { name: 'Nein' }).tap();
  await expect(page.locator('#knopf-vorschlag')).toBeHidden();
  if (process.env.E2E_BILDER) await page.screenshot({ path: path.join(process.env.E2E_BILDER, 'edgar-griffbrett-viele.png') });
  await kontext.close();
});

test('E314: ein Programm ohne Griffbrett – die vier festen Knöpfe bleiben stehen', async ({ page }) => {
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude', ohneGriffbrett: true });
  await expect(page.locator('#status')).toContainText('Mathe VO');
  await expect(page.locator('#schnell button')).toHaveText(['Heute', 'To-dos', 'Pomodoro', 'Bürgermeister']);
  await expect(page.locator('#knopf-vorschlag')).toBeHidden();
});

test('E315: Der Kreis – Markiertes kommt als Chip mit, Textblöcke haben „Einfügen“ in Leifs Fenster; Name und Titel des Fensters bleiben Text', async ({ page }) => {
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  // Edgar antwortet mit einem Block zum Weiterverwenden (gewöhnlicher Text) und einem Befehl
  await hilfe(page, '__antwort', 'Hier ist die Mail:\n\n```text\nSehr geehrte Frau Huber,\n\nvielen Dank für Ihre Nachricht.\n```\n\nUnd der Befehl:\n\n```sh\nls -la\n```');
  const bloecke = page.locator('#verlauf .nachricht.edgar').filter({ hasText: 'Hier ist die Mail' }).locator('.codeblock');
  await expect(bloecke).toHaveCount(2);
  // das Wort hinter ``` steht nicht im Block; „text“ ist Leseschrift, der Befehl bleibt Schreibmaschine
  expect(await bloecke.nth(0).locator('pre').evaluate((p) => p.textContent)).toBe('Sehr geehrte Frau Huber,\n\nvielen Dank für Ihre Nachricht.');
  expect(await bloecke.nth(1).locator('pre').evaluate((p) => p.textContent)).toBe('ls -la');
  await expect(bloecke.nth(0)).toHaveClass(/prosa/);
  await expect(bloecke.nth(1)).not.toHaveClass(/prosa/);
  const schrift = (i: number) => bloecke.nth(i).locator('pre').evaluate((p) => getComputedStyle(p).fontFamily);
  expect(await schrift(0)).not.toBe(await schrift(1));
  // ohne gemerktes Fenster gibt es kein „Einfügen“ (Kopieren bleibt)
  await expect(bloecke.locator('.einfuegen')).toHaveCount(2);
  await expect(bloecke.nth(0).locator('.einfuegen')).toBeHidden();
  await expect(bloecke.nth(1).locator('.einfuegen')).toBeHidden();
  await expect(bloecke.nth(0).locator('.kopieren')).toBeAttached();

  // Leifs Kürzel in Word: das Markierte als Chip, das Fenster gemerkt – Name und Titel sind fremder Text
  await hilfe(page, '__ziel', { programm: 'Microsoft <b>Word</b>', titel: 'Bericht <img src=x onerror=alert(1)> – Word' });
  await hilfe(page, '__ablage', 'Der markierte   Absatz', true);
  await expect(page.locator('#ablage-text')).toHaveText('Markiertes mitschicken: „Der markierte Absatz“');
  await expect(page.locator('#ablage-weg')).toHaveAttribute('aria-label', 'Markiertes nicht mitschicken');
  const einfuegen = bloecke.nth(0).locator('.einfuegen');
  await expect(einfuegen).toBeVisible();
  await expect(bloecke.nth(1).locator('.einfuegen')).toBeVisible();
  await expect(einfuegen).toHaveText('In Microsoft <b>Word</b> einfügen');
  await expect(einfuegen).toHaveAttribute('title', 'Fenster: Bericht <img src=x onerror=alert(1)> – Word');
  await expect(einfuegen.locator('b, img')).toHaveCount(0);
  // gesendet wird „(Markiertes)“ – im Verlauf steht, woher es kam
  await page.locator('#text').press('Enter');
  const leif = page.locator('#verlauf .nachricht.leif').last();
  await expect(leif).toContainText('(Markiertes)');
  await expect(leif.locator('.quelle')).toContainText('mit Markiertem');
  await expect(page.locator('#ablage')).toBeHidden();
  await expect(page.locator('#verlauf .nachricht.edgar').last()).toContainText('Tee');
  // das Fenster bleibt gemerkt, auch nachdem der Chip weg ist
  await expect(einfuegen).toBeVisible();

  // ein Tipp: genau der Block geht an das Programm – kein Drumherum, mit der Nummer des Ziels, das auf dem Knopf stand.
  // Das Programm sagt, wo es gelandet ist (Fenstertitel von jetzt – auch der bleibt Text)
  await einfuegen.click();
  await expect(einfuegen).toHaveText('In Microsoft <b>Word</b> eingefügt („Bericht <img src=x onerror=alert(1)> – Word“)');
  await expect(einfuegen.locator('b, img')).toHaveCount(0);
  // ein zweiter Tipp, solange das dasteht, fügt nicht noch einmal ein
  await einfuegen.click();
  await einfuegen.click();
  expect(await befehle(page, 'edgar_einfuegen')).toEqual([{ text: 'Sehr geehrte Frau Huber,\n\nvielen Dank für Ihre Nachricht.', ziel: 1 }]);
  await expect(einfuegen).toHaveText('In Microsoft <b>Word</b> einfügen', { timeout: 15_000 });
  // Leif holt Edgar aus einem anderen Fenster: Die Aufschrift aller Blöcke zieht mit
  await hilfe(page, '__ziel', { programm: 'Notepad', titel: '' });
  await expect(einfuegen).toHaveText('In Notepad einfügen');
  await expect(bloecke.nth(1).locator('.einfuegen')).toHaveText('In Notepad einfügen');
  await expect(einfuegen).not.toHaveAttribute('title');
  // das Ziel wechselt, während Leifs Finger schon unterwegs ist (Kürzel in einem anderen Fenster): Der Knopf zeigte
  // noch „Notepad“ – das Programm fügt nichts ein, und die Aufschrift zieht nach
  await setze(page, '__zielSpringt', { programm: 'Firefox', titel: 'Forum – Firefox' });
  await einfuegen.click();
  await expect(page.locator('#d-titel')).toHaveText('Nicht eingefügt');
  await expect(page.locator('#d-text')).toContainText('Das Ziel hat gewechselt – der Knopf zeigt jetzt „Firefox“');
  await page.locator('#d-ja').click();
  await expect(einfuegen).toHaveText('In Firefox einfügen');
  expect(await page.evaluate(() => (window as unknown as { __eingefuegt: string[] }).__eingefuegt)).toHaveLength(1);
  // … und der nächste Tipp trägt die neue Nummer
  await einfuegen.click();
  await expect(einfuegen).toHaveText('In Firefox eingefügt („Forum – Firefox“)');
  expect((await befehle(page, 'edgar_einfuegen')).map((b) => b.ziel)).toEqual([1, 2, 3]);
  await expect(einfuegen).toHaveText('In Firefox einfügen', { timeout: 15_000 });
  // das Fenster ist inzwischen zu → Leif erfährt es, und „Einfügen“ verschwindet überall (Kopieren bleibt)
  await setze(page, '__fensterWeg', true);
  await bloecke.nth(1).locator('.einfuegen').click();
  await expect(page.locator('#d-titel')).toHaveText('Nicht eingefügt');
  await expect(page.locator('#d-text')).toContainText('gibt es nicht mehr');
  await page.locator('#d-ja').click();
  await expect(einfuegen).toBeHidden();
  await expect(bloecke.nth(1).locator('.einfuegen')).toBeHidden();
  expect(await page.evaluate(() => (window as unknown as { __eingefuegt: string[] }).__eingefuegt)).toEqual(Array(2).fill('Sehr geehrte Frau Huber,\n\nvielen Dank für Ihre Nachricht.'));

  // Leifs Schalter „Markiertes mitnehmen“: springt sofort um; lässt es sich nicht speichern, springt er zurück
  await page.locator('#knopf-einstellungen').click();
  const [an, aus] = ['an', 'aus'].map((x) => page.locator(`#e-markiertes button[data-wert="${x}"]`));
  await expect(an!).toHaveAttribute('aria-pressed', 'true');
  await aus!.click();
  await expect(aus!).toHaveAttribute('aria-pressed', 'true');
  await expect(an!).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(() => befehle(page, 'edgar_markiertes')).toEqual([{ an: false }]);
  await aus!.click(); // schon aus: kein zweiter Aufruf
  await setze(page, '__markiertesKaputt', true);
  await an!.click();
  await expect(page.locator('#d-text')).toContainText('nicht speichern');
  await page.locator('#d-ja').click();
  await expect(aus!).toHaveAttribute('aria-pressed', 'true');
  expect(await befehle(page, 'edgar_markiertes')).toEqual([{ an: false }, { an: true }]);
  await page.locator('#e-schliessen').click();
  if (process.env.E2E_BILDER) {
    await setze(page, '__fensterWeg', false);
    await hilfe(page, '__ziel', { programm: 'Microsoft Word', titel: 'Bericht – Word' });
    await expect(einfuegen).toBeVisible();
    await page.screenshot({ path: path.join(process.env.E2E_BILDER, 'edgar-kreis.png') });
  }
});

test('E315: mit dem Finger – „Einfügen“ ist mindestens 44 px hoch, liegt nie unter der Fläche von „Kopieren“ und bleibt im Block', async ({ browser }) => {
  const kontext = await browser.newContext({ hasTouch: true, viewport: { width: 1280, height: 720 } });
  const page = await kontext.newPage();
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  // der kleinste Block (eine Zeile) mit dem längsten Namen, den das Programm durchlässt (40 Zeichen)
  await hilfe(page, '__antwort', '```text\nKurz.\n```');
  await hilfe(page, '__ziel', { programm: 'Ein Programm mit sehr langem Namen GmbH&', titel: 'x' });
  const block = page.locator('#verlauf .codeblock').last();
  const e = block.locator('.einfuegen');
  await expect(e).toBeVisible();
  const m = await block.evaluate((b) => {
    const flaeche = (k: Element) => {
      const r = k.getBoundingClientRect();
      const f = getComputedStyle(k, '::before');
      const [w, h] = [parseFloat(f.width), parseFloat(f.height)];
      const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
      return { l: x - w / 2, r: x + w / 2, o: y - h / 2, u: y + h / 2, h };
    };
    const [ein, kop] = [flaeche(b.querySelector('.einfuegen')!), flaeche(b.querySelector('.kopieren')!)];
    const [aussen, innen, chat] = [b.getBoundingClientRect(), b.querySelector('.einfuegen')!.getBoundingClientRect(), document.querySelector('#chat')!.getBoundingClientRect()];
    return { hoch: ein.h >= 44, kopierenHoch: kop.h >= 44, getrennt: ein.r <= kop.l || kop.r <= ein.l || ein.u <= kop.o || kop.u <= ein.o, imBlock: innen.right <= aussen.right + 1, imChat: innen.right <= chat.right + 1 };
  });
  expect(m).toEqual({ hoch: true, kopierenHoch: true, getrennt: true, imBlock: true, imChat: true });
  await e.tap();
  await expect(e).toHaveText('In Ein Programm mit sehr langem Namen GmbH& eingefügt („x“)');
  expect(await befehle(page, 'edgar_einfuegen')).toEqual([{ text: 'Kurz.', ziel: 1 }]);
  // nach dem Fingertipp bleibt nichts „unter der Maus“ hängen – der Knopf findet zu seiner Aufschrift zurück
  await expect(e).toHaveText('In Ein Programm mit sehr langem Namen GmbH& einfügen', { timeout: 15_000 });
  await kontext.close();
});

test('E315: was im Block steht, kommt an – nichts Unsichtbares, kein „Einfügen“ an der Antwort, die noch fließt; der Chip sagt, warum nicht kopiert wurde', async ({ page }) => {
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  await hilfe(page, '__ziel', { programm: 'Notepad', titel: 'Notiz' });
  // die Antwort fließt noch: Der Block ist nicht fertig – „Kopieren“ ja, „Einfügen“ nein
  await hilfe(page, '__live', 'Hier:\n\n```text\nSehr geehrte');
  const fliesst = page.locator('#verlauf .nachricht.live .codeblock');
  await expect(fliesst).toHaveCount(1);
  await expect(fliesst.locator('.einfuegen')).toBeHidden();
  await fliesst.locator('.einfuegen').dispatchEvent('click'); // selbst ein Klick am Stil vorbei tut nichts
  // fertig: Zeichen, die man nicht sieht (Breite null, Richtungsumkehr, weicher Trennstrich, Tag-Zeichen), stehen
  // weder im Block noch in dem, was kopiert oder eingefügt wird – Emoji-Verbinder bleiben
  await hilfe(page, '__antwort', 'Hier:\n\n```text\npay\u200Bpal.com \u202Egpj.exe\u202C a\u00ADb\u{E0041}\uFEFF 👨\u200D👩\u200D👧\u2028Zeile zwei\n```');
  const block = page.locator('#verlauf .nachricht.edgar:not(.live) .codeblock').last();
  const erwartet = 'paypal.com gpj.exe ab 👨\u200D👩\u200D👧\nZeile zwei';
  expect(await block.locator('pre').evaluate((p) => p.textContent)).toBe(erwartet);
  await block.locator('.einfuegen').click();
  await expect(block.locator('.einfuegen')).toHaveText('In Notepad eingefügt („Notiz“)');
  expect(await befehle(page, 'edgar_einfuegen')).toEqual([{ text: erwartet, ziel: 1 }]);
  // (die Testseite hat keine Zwischenablage – beim Kopieren mitlesen, wie im Test zur PC-Probe)
  await page.evaluate(() => {
    document.addEventListener('copy', () => {
      (window as unknown as { __kopiert: string }).__kopiert = (document.activeElement as HTMLTextAreaElement | null)?.value ?? '';
    });
  });
  await block.locator('.kopieren').click({ force: true });
  await expect(block.locator('.kopieren')).toHaveClass(/ok/);
  expect(await page.evaluate(() => (window as unknown as { __kopiert?: string }).__kopiert)).toBe(erwartet);

  // der Chip sagt, warum das Kürzel nicht selbst kopiert hat (fremder Programmname darin bleibt Text)
  await hilfe(page, '__ablage', 'schon kopiert');
  await hilfe(page, '__ablageHinweis', 'In Visual <b>Studio</b> Code kopiert das Kürzel nicht selbst – markier und kopier dort selbst.');
  await expect(page.locator('#ablage-text')).toHaveText('Kopiertes mitschicken: „schon kopiert“');
  await expect(page.locator('#ablage-hinweis')).toHaveText('In Visual <b>Studio</b> Code kopiert das Kürzel nicht selbst – markier und kopier dort selbst.');
  await expect(page.locator('#ablage-hinweis b')).toHaveCount(0);
  await expect(page.locator('#ablage')).not.toHaveClass(/nur-hinweis/);
  // der Hinweis bricht um, statt abgeschnitten zu werden, und bleibt im Chat
  const passt = await page.locator('#ablage-hinweis').evaluate((h) => h.scrollWidth <= h.clientWidth + 1 && h.getBoundingClientRect().right <= document.querySelector('#chat')!.getBoundingClientRect().right);
  expect(passt).toBe(true);
  if (process.env.E2E_BILDER) await page.screenshot({ path: path.join(process.env.E2E_BILDER, 'edgar-kreis-hinweis.png') });
  await page.locator('#ablage-weg').click();
  await expect(page.locator('#ablage')).toBeHidden();
  // bringt das Kürzel gar nichts mit (vertrauliche Zwischenablage), steht der Grund trotzdem da – ohne Chip, und
  // ohne dass sich eine leere Nachricht schicken ließe
  await hilfe(page, '__ablageHinweis', 'Die Zwischenablage ist als vertraulich markiert – das Programm hat sie nicht angefasst.');
  await expect(page.locator('#ablage')).toBeVisible();
  await expect(page.locator('#ablage')).toHaveClass(/nur-hinweis/);
  await expect(page.locator('#ablage-text')).toBeHidden();
  await expect(page.locator('#ablage-hinweis')).toContainText('vertraulich');
  await expect(page.locator('#ablage-weg')).toHaveAttribute('aria-label', 'Hinweis schließen');
  await expect(page.locator('#senden')).toBeDisabled();
  await page.locator('#ablage-weg').click();
  await expect(page.locator('#ablage')).toBeHidden();
  expect(await befehle(page, 'edgar_ablage_weg')).toHaveLength(2);
  // mit Leifs nächster Nachricht hat sich ein Hinweis erledigt
  await hilfe(page, '__ablageHinweis', 'Gerade war Not-Aus.');
  await expect(page.locator('#ablage')).toBeVisible();
  await page.locator('#text').fill('Wie spät ist es?');
  await page.locator('#text').press('Enter');
  await expect(page.locator('#ablage')).toBeHidden();
});

test('E315: „Nach Update suchen“ in den Einstellungen – aktuell, Fehler ohne Adresse, neue Version wird geholt; kein doppelter Tipp', async ({ page }) => {
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  await page.locator('#knopf-einstellungen').click();
  const knopf = page.getByRole('button', { name: 'Nach Update suchen' });
  const text = page.locator('#update-text');
  // vorher steht da, dass Edgar auch von selbst sucht
  await expect(text).toContainText('sucht auch von selbst');
  // nichts Neues: Die Zeile nennt die Version, die läuft
  await knopf.scrollIntoViewIfNeeded();
  await knopf.click();
  await expect(text).toHaveText('Du hast schon die neueste Version (0.1.0).');
  await expect(knopf).not.toHaveAttribute('aria-disabled', 'true');
  expect(await befehle(page, 'edgar_update')).toEqual([{ installieren: false }]);
  // das Dorf antwortet nicht: Der Grund steht da (rot), der Knopf geht wieder
  await setze(page, '__updateKaputt', true);
  await knopf.click();
  await expect(text).toContainText('Die Update-Prüfung hat nicht geklappt');
  await expect(text).toHaveAttribute('data-art', 'fehler');
  await expect(text).toHaveCSS('color', await page.evaluate(() => getComputedStyle(document.querySelector('p.fehler')!).color));
  await expect(knopf).not.toHaveAttribute('aria-disabled', 'true');
  // der Knopf ist mit dem Finger zu treffen und läuft nicht aus dem Blatt
  const maße = await page.evaluate(() => {
    const b = document.querySelector<HTMLElement>('#update-suchen')!;
    const blatt = b.closest<HTMLElement>('.gruppe')!;
    return { rechts: b.getBoundingClientRect().right, blattRechts: blatt.getBoundingClientRect().right };
  });
  expect(maße.rechts).toBeLessThanOrEqual(maße.blattRechts + 0.5);
  // eine neue Version: erst fragen, dann holen – währenddessen nimmt der Knopf keinen zweiten Tipp an
  await setze(page, '__updateKaputt', false);
  await setze(page, '__updateNeu', '0.1.400');
  const vorher = (await befehle(page, 'edgar_update')).length;
  await knopf.click();
  await knopf.click({ force: true });
  await expect(text).toHaveText('Version 0.1.400 gefunden – wird geladen, Edgar startet gleich neu …');
  await expect(text).toHaveAttribute('data-art', '');
  await expect(knopf).toHaveAttribute('aria-disabled', 'true');
  await knopf.click({ force: true });
  await expect.poll(async () => (await befehle(page, 'edgar_update')).slice(vorher)).toEqual([{ installieren: false }, { installieren: true }]);
  if (process.env.E2E_BILDER) await page.screenshot({ path: path.join(process.env.E2E_BILDER, 'edgar-update.png') });
  // schließt Leif die Einstellungen und öffnet sie wieder, bleibt die Meldung stehen, solange das Update lädt
  await page.getByRole('button', { name: 'Fertig' }).click();
  await page.locator('#knopf-einstellungen').click();
  await expect(text).toContainText('0.1.400');
  expect(seitenFehler).toEqual([]);
});

test('E316: „Ohne Fragen“ in den Einstellungen – offene Programme antippen, Verbotenes wird abgewiesen; Lesen/Drücken/Setzen in Worten', async ({ page }) => {
  await oeffnen(page, { gekoppelt: true, claude: '/usr/bin/claude' });
  await page.locator('#knopf-einstellungen').click();
  // erst beim Aufklappen wird gefragt (das Programm zählt dafür die offenen Fenster)
  expect(await befehle(page, 'edgar_dauer')).toEqual([]);
  await page.locator('#dauer summary').click();
  const feld = page.locator('#dauer-eigene');
  await expect(feld).toHaveValue('Steam\n');
  // offene Programme zum Antippen – was schon drinsteht, nicht; fremde Namen bleiben Text
  const plus = page.locator('#dauer-offen .dauer-plus');
  await expect(plus).toHaveText(['+ Spotify', '+ <b>Discord</b>']);
  await expect(page.locator('#dauer-offen b')).toHaveCount(0);
  await plus.first().click();
  await expect(feld).toHaveValue('Steam\nSpotify');
  await expect(plus).toHaveCount(1);
  // Speichern: Verbotenes wird abgewiesen und genannt
  await feld.fill('Steam\nSpotify\nchrome');
  await page.locator('#dauer-speichern').click();
  await expect(page.locator('#dauer-nie')).toHaveText('Nicht übernommen – geht nie ohne Fragen: chrome');
  await expect(feld).toHaveValue('Steam\nSpotify\n');
  await expect(page.locator('#dauer-speichern')).toHaveText('Gespeichert');
  if (process.env.E2E_BILDER) await page.locator('#dauer').screenshot({ path: path.join(process.env.E2E_BILDER, 'edgar-ohne-fragen.png') });
  expect((await befehle(page, 'edgar_dauer')).at(-1)).toEqual({ text: 'Steam\nSpotify\nchrome' });
  await feld.press('End');
  await feld.pressSequentially('x');
  await expect(page.locator('#dauer-speichern')).toHaveText('Speichern');
  // Edgars neue Werkzeuge stehen in Worten im Verlauf
  await page.getByRole('button', { name: 'Fertig' }).click();
  await page.evaluate(() => {
    const e = (window as unknown as { __eintrag: (von: string, text: string, karte?: unknown) => void }).__eintrag;
    e('werkzeug', 'pc_lesen', { suche: 'Spielen' });
    e('werkzeug', 'pc_druecken', { nr: 12 });
    e('werkzeug', 'pc_setzen', { nr: 3, text: 'Hades' });
    e('werkzeug', 'pc_lesen', { fenster: { boese: 1 } });
  });
  await expect(page.locator('#verlauf .tat')).toHaveText(['liest das Fenster (sucht „Spielen“)', 'drückt [12]', 'schreibt in [3]: Hades', 'liest das Fenster']);
  expect(seitenFehler).toEqual([]);
});

test('E299: three.js liegt unverändert bei (Bytes wie im Paket)', () => {
  const paket = path.resolve(HIER, '../node_modules/three');
  for (const datei of ['three.module.min.js', 'three.core.min.js']) {
    expect(readFileSync(path.join(ORDNER, 'vendor', datei)).equals(readFileSync(path.join(paket, 'build', datei))), datei).toBe(true);
  }
  expect(readFileSync(path.join(ORDNER, 'vendor', 'LICENSE-three.txt')).equals(readFileSync(path.join(paket, 'LICENSE')))).toBe(true);
});
