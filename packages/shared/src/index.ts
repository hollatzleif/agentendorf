// Geteilte Typen zwischen Server und Oberfläche.
// Alles, was über HTTP oder WebSocket geht, ist hier beschrieben.

export type Eintragsart = 'datei' | 'ordner';

export interface VaultEintrag {
  pfad: string; // relativ zum Vault, mit "/" getrennt
  name: string;
  art: Eintragsart;
  groesse?: number;
  geaendert?: string; // ISO-Zeit
  kinder?: VaultEintrag[];
}

export interface VaultDatei {
  pfad: string;
  inhalt: string;
  version: string; // sha256 des Inhalts, für Konfliktschutz
  geaendert: string;
}

export interface SchreibErgebnis {
  pfad: string;
  version: string;
  /** true, wenn die Datei inzwischen woanders geändert wurde und deshalb eine Konfliktkopie angelegt wurde */
  konflikt: boolean;
  konfliktPfad?: string;
}

export type GebaeudeStatus = 'offen' | 'geschlossen';

export interface Gebaeude {
  id: string; // Ordnername
  name: string;
  status: GebaeudeStatus;
  beschreibung: string;
  symbol: string;
  reihenfolge: number;
  aktionen: number;
  fehler?: string;
}

export interface Suchtreffer {
  pfad: string;
  titel: string;
  ausschnitt: string;
}

export interface Konflikt {
  pfad: string;
  original: string;
  quelle: 'syncthing' | 'dorf';
  geaendert: string;
}

export interface SitzungInfo {
  id: string;
  geraet: string;
  ip: string;
  erstellt: string;
  zuletzt: string;
  aktuell: boolean;
}

/** E182: gekoppeltes Gerät (Cardputer) – meldet sich mit eigenem Schlüssel nur an der Geräte-API */
export interface GeraetInfo {
  id: string;
  name: string;
  erstellt: string;
  zuletzt: string;
  ip: string;
}

/** E182: Kopplungscode für ein neues Gerät (6 Ziffern, einmalig) */
export interface GeraetKopplung {
  code: string;
  gueltigBis: string;
}

export interface Ich {
  angemeldet: true;
  totpAktiv: boolean;
  version: string;
}

/** Nachrichten Server → Client über WebSocket */
export type LiveEreignis =
  | { typ: 'hallo'; version: string }
  | { typ: 'vault.geaendert'; pfad: string; art: 'angelegt' | 'geaendert' | 'geloescht' }
  | { typ: 'gebaeude.geaendert' }
  | { typ: 'konflikte.geaendert' }
  | { typ: 'sitzung.beendet' }
  | { typ: 'dorf.geaendert'; version: number }
  | { typ: 'todos.geaendert'; liste?: string }
  | { typ: 'bank.geaendert' }
  | { typ: 'boerse.geaendert' }
  | { typ: 'aussehen.geaendert' }
  | { typ: 'tastenkuerzel.geaendert' }
  | { typ: 'vorlagen.geaendert' }
  | { typ: 'wochenreview.geaendert' }
  | { typ: 'schach.geaendert' }
  | { typ: 'ausgeblendet.geaendert' }
  | { typ: 'apps.geaendert' }
  | { typ: 'ablage.geaendert' }
  | { typ: 'kirchturm.geaendert' }
  | { typ: 'kalender.geaendert' }
  | { typ: 'kirchturm.klingelt'; klingel: KirchturmKlingel }
  | AgentenEreignis;

// ---- E74: Kirchturm (Wecker, Timer, Pomodoro, Stoppuhr) ------------------------------------------

export interface KirchturmWecker {
  id: string;
  name: string;
  /** HH:MM in Ortszeit (Europe/Vienna) */
  zeit: string;
  /** Wochentage 0 = So … 6 = Sa; leer = einmalig */
  tage: number[];
  aktiv: boolean;
  schlummerMin: number;
  /** nächstes Klingeln (ISO) – auch nach Schlummern */
  naechster: string | null;
}

export interface KirchturmTimer {
  id: string;
  name: string;
  dauerMs: number;
  status: 'laeuft' | 'pause' | 'fertig';
  /** läuft: Ende (ISO); Pause: Rest in ms */
  ende: string | null;
  restMs: number | null;
}

export interface PomodoroEinstellungen {
  /** E134: Fokus-Ziel pro Tag in Minuten (0/fehlt = kein Ziel) */
  tagesZielMin?: number;
  arbeitMin: number;
  kurzMin: number;
  langMin: number;
  /** nach so vielen Arbeitsrunden kommt die lange Pause */
  langNach: number;
  /** Arbeitsrunden insgesamt (danach Schluss) */
  runden: number;
  /** nächste Phase von selbst starten */
  autoWeiter: boolean;
  /** optional: woran gearbeitet wird (To-do-Titel) */
  thema?: string;
  /** optional: Fach/Gruppe (für die Fokus-Statistik) und das To-do dazu */
  gruppe?: string;
  todoPfad?: string;
  /** Während der Arbeitsphase hält Telegram Meldungen zurück (Standard: an) */
  nichtStoeren?: boolean;
}

export interface FokusStatistik {
  heuteMin: number;
  wocheMin: number;
  /** Arbeitsphasen heute (fertige) */
  heutePomodoros: number;
  /** letzte 7 Tage (Ortszeit), ältester zuerst */
  tage: { tag: string; min: number }[];
  /** Themen bzw. Fächer der letzten 7 Tage, meiste zuerst */
  themen: { thema: string; min: number }[];
  /** Tage in Folge mit mindestens einer fertigen Arbeitsphase (bis heute bzw. gestern) */
  serie: number;
}

export interface KirchturmPomodoro {
  einstellungen: PomodoroEinstellungen;
  phase: 'aus' | 'arbeit' | 'kurz' | 'lang';
  status: 'aus' | 'laeuft' | 'pause' | 'wartet';
  ende: string | null;
  restMs: number | null;
  /** fertige Arbeitsrunden in dieser Sitzung */
  erledigt: number;
}

export interface KirchturmKlingel {
  id: string;
  quelle: 'wecker' | 'timer' | 'pomodoro' | 'erinnerung';
  bezugId: string;
  titel: string;
  text: string;
  /** gelaeut = mehrere Schläge (Wecker), schlag = kurz (Timer, Pomodoro) */
  ton: 'gelaeut' | 'schlag';
  seit: string;
  /** Wecker: Schlummern möglich */
  schlummern: boolean;
  /** E99: Fokus-Runde an einem To-do – „✓ Erledigt“ anbieten */
  todo?: { pfad: string; titel: string };
  /** E99: die ganze Pomodoro-Folge ist vorbei (nicht nur eine Runde) */
  sitzungEnde?: boolean;
}

export interface KirchturmToene {
  /** Glocke auch bei Mitteilungen des Programms (Freigaben, fertige Aufgaben) */
  mitteilungen: boolean;
  /** Wie oft das Geläut beim Wecker wiederholt wird (bis „Aus“) */
  weckerWiederholen: number;
}

export interface KirchturmZustand {
  jetzt: string;
  wecker: KirchturmWecker[];
  timer: KirchturmTimer[];
  vorlagen: { name: string; dauerMs: number }[];
  pomodoro: KirchturmPomodoro;
  stoppuhr: { start: string | null; bisherMs: number; runden: number[] };
  klingelt: KirchturmKlingel[];
  toene: KirchturmToene;
}

/** To-do auf dem Marktplatz (E65): eine Datei in Marktplatz/todos/ */
export interface TodoInfo {
  pfad: string;
  version: string;
  titel: string;
  erledigt: boolean;
  faellig?: string; // JJJJ-MM-TT
  gebaeude?: string;
  /** Gruppe in der Liste (Abteilung im Laden, Amt im Corps …) */
  gruppe?: string;
  /** von einem Agenten mit Fremdinhalten (Mails, Moodle …) angelegt/geändert – Internet-Läufe sehen ihn nicht */
  fremd?: boolean;
  /** ⭐ eines der wichtigsten Dinge (oben auf „Heute“, zuerst beim Tag planen) */
  wichtig?: boolean;
  /** E92: wiederkehrend – täglich, werktags, wöchentlich, monatlich, jährlich, „alle N tage/wochen/monate“ */
  wiederholen?: string;
  /** E94: Erinnerung zur Uhrzeit (Ortszeit Wien, JJJJ-MM-TTTHH:MM) – Kirchturm + Telegram */
  erinnerung?: string;
  /** E94: für welchen Zeitpunkt schon erinnert wurde */
  erinnert?: string;
  /** E119: Teilschritte – Obsidian-Checkliste im Text („- [ ] Schritt“) */
  schritte?: { text: string; erledigt: boolean }[];
  /** E120: geschätzte Dauer in Minuten */
  dauer?: number;
  /** E122: Minuten Fokus (Pomodoro) auf genau dieses To-do – nur in der Antwort von GET /api/todos */
  fokusMin?: number;
  quelle?: string; // „Leif“, „Telegram“ oder der Agent/die Aktion
  erstellt?: string;
  erledigtAm?: string;
  /** E147: wartet auf jemanden/etwas (Person, Antwort); faellig = Nachfass-Tag. Bis dahin „ruht“ das To-do. */
  wartet?: string;
  /** E151: hoch = braucht Konzentration (🧠), niedrig = geht nebenbei (🪶) */
  energie?: 'hoch' | 'niedrig';
  /** E153: wie oft ein fälliges/überfälliges To-do auf später geschoben wurde */
  verschoben?: number;
  /** E160: seit wann gewartet wird (ISO) */
  wartetSeit?: string;
  /** E166: letzte Fokussitzung an diesem To-do (ISO) – zählt bei Projekten als Bewegung */
  fokusZuletzt?: string;
  notiz?: string;
}

export const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;
/** E190: Anhänge an Chat, Schreibtisch und Telegram – je Datei höchstens so groß (Telegram selbst lädt nur bis 20 MB) */
export const MAX_ANHANG_BYTES = 25 * 1024 * 1024;
/** E190: Datei-Kärtchen im Chat (Anhang von Leif oder vom Agenten erzeugte Datei) */
/** E198 Atelier: so groß darf ein gespeichertes Bild oder Projekt höchstens sein */
export const ATELIER_MAX_BYTES = 60 * 1024 * 1024;
/** E198 Atelier: was dieser Server für den Bildeditor kann (Knöpfe ohne Funktion sind ausgegraut und sagen, warum) */
/** E292: Treffer der Bildsuche im Atelier (Openverse) */
export interface AtelierFundstueck {
  id: string;
  titel: string;
  urheber: string | null;
  lizenz: string;
  lizenzUrl: string | null;
  quelleUrl: string | null;
  breite: number | null;
  hoehe: number | null;
}
export interface AtelierSuche {
  treffer: AtelierFundstueck[];
  gesamt: number;
  seiten: number;
}
/** E292: geholtes Bild – liegt im Vault, öffnen über /api/atelier/oeffnen */
export interface AtelierGeholt {
  pfad: string;
  titel: string;
  hinweis: string;
}

export interface AtelierStand {
  /** Rechenraum erreichbar und kann Bilder (HEIC/TIFF öffnen) */
  rechenraum: boolean;
  hintergrund: boolean;
  /** E292: Modell zum Freistellen – isnet (gut) oder u2netp (klein, Rückfall) */
  hintergrundModell: 'isnet' | 'u2netp' | null;
  hochskalieren: boolean;
  heic: boolean;
  skalierenMaxPixel: number;
  /** Cloudflare-Zugang eingerichtet (dorf bilder-einrichten) */
  generieren: boolean;
  maxBytes: number;
}

export interface DateiKarte {
  pfad: string;
  name: string;
  groesse?: number;
}

// ---- Etappe 2a: Agenten ------------------------------------------------------------------------

/** coding (E191): claude-CLI im Codehaus-Container – darf schreiben und Befehle ausführen; nur für Aktionen im Gebäude Codehaus */
export type Motor = 'api' | 'claude-code' | 'coding';
export type Stufe = 'klein' | 'mittel' | 'gross';
export type Aufwand = 'low' | 'medium' | 'high' | 'xhigh' | 'max';
export type LaufStatus = 'wartet_freigabe' | 'wartend' | 'laeuft' | 'fertig' | 'fehler' | 'abgebrochen';
/** klick = Leif; zeitplan = Bürgermeister von selbst (api, Budget); buergermeister = seine Helfer; automatik = Aktion nach eigenem Zeitplan (Motor der Aktion) */
export type Ausloeser = 'klick' | 'zeitplan' | 'buergermeister' | 'automatik';
export type AktionsWerkzeug = 'vault_lesen' | 'vault_suchen' | 'vault_schreiben' | 'web' | 'rechenraum' | 'post' | 'moodle' | 'kalender' | 'hafen' | 'schach' | 'bibliothekar' | 'sortieren' | `app:${string}`;

export interface AktionEingabe {
  name: string;
  typ: 'text' | 'langtext' | 'auswahl' | 'datei';
  beschriftung?: string;
  pflicht: boolean;
  optionen?: string[];
  /** Auswahl, die der Server liefert (z. B. Kurse aus Moodle) */
  quelle?: AktionQuelle;
  /** Wert für automatische Läufe (Zeitplan) und Vorbelegung im Formular */
  standard?: string;
}

export type AktionQuelle = 'uni.faecher' | 'uni.abgaben' | 'post.mails';
export interface QuellenOption {
  wert: string;
  beschriftung: string;
}

export interface AktionInfo {
  id: string; // "<Gebäude>/<datei ohne .md>"
  gebaeude: string;
  pfad: string;
  name: string;
  beschreibung: string;
  motor: Motor;
  stufe: Stufe;
  eingaben: AktionEingabe[];
  werkzeuge: AktionsWerkzeug[];
  fremdinhalte: boolean;
  freigabeVorStart: boolean;
  rolle?: 'buergermeister' | 'assistent';
  /** Läuft von selbst, z. B. „täglich 06:00“ */
  zeitplan?: string;
  /** Zeitplan läuft für jeden Wert dieser Eingabe (z. B. „fach“) einmal */
  zeitplanJe?: string;
  /** nächster automatischer Lauf (ISO) */
  naechsterLauf?: string;
  /** Ergebnis-Datei, die bei jedem Lauf ersetzt wird (alte Fassung → archiv/) */
  ablage?: string;
  fehler?: string;
}

export interface LaufInfo {
  id: string;
  chatId: string;
  nummer: number;
  motor: Motor;
  modell: string;
  stufe: Stufe;
  status: LaufStatus;
  ausloeser: Ausloeser;
  auftrag: string;
  erstellt: string;
  start?: string;
  ende?: string;
  einToken: number;
  ausToken: number;
  cacheLesen: number;
  cacheSchreiben: number;
  kostenUsd: number;
  fehler?: string;
  /** E190: Dateien, die Leif diesem Lauf angehängt hat */
  anhaenge?: DateiKarte[];
  /** E190: Dateien, die der Lauf im Vault abgelegt hat (rechenraum_ablegen, vault_schreiben) */
  dateien?: DateiKarte[];
}

export interface ChatInfo {
  id: string;
  gebaeude: string;
  aktion?: string;
  titel: string;
  motor: Motor;
  stufe: Stufe;
  modell: string;
  erstellt: string;
  geaendert: string;
  status?: LaufStatus; // Status des letzten Laufs
  spiegelPfad?: string;
  protokollPfad?: string;
  rolle?: string;
  schreibtischId?: string;
  elternChatId?: string;
  planId?: string;
  /** E263: letzte Nachricht von Leif oder einem Modell (ohne Arbeitsanweisung, ohne Protokoll) */
  vorschau?: string;
  von?: 'nutzer' | 'agent';
  /** E263: bei einer Suche die passende Stelle aus einer Nachricht (wenn der Titel nicht schon passt) */
  treffer?: string;
  /** E264: ein Modell hat geantwortet, seit Leif zuletzt hineingesehen hat */
  ungelesen?: boolean;
  angeheftet?: boolean;
  archiviert?: boolean;
}

export interface ChatNachricht {
  id: number;
  laufId?: string;
  rolle: 'nutzer' | 'agent' | 'werkzeug' | 'hinweis';
  text: string;
  erstellt: string;
  /**
   * E245: erste Nachricht einer Aktion/eines Helfers – `text` ist die ganze Arbeitsanweisung (geht so an das Modell), die App
   * zeigt stattdessen nur das, was Leif eingegeben hat (bzw. den Auftrag des Bürgermeisters)
   */
  anzeige?: string;
}

/** E245: einer der letzten Chats, in denen Leif geschrieben oder ein Modell geantwortet hat (Kopfleiste „Letzte Chats“) */
export interface LetzterChat {
  id: string;
  gebaeude: string;
  titel: string;
  /** Zeit der letzten Nachricht von Leif oder einem Modell */
  zuletzt: string;
  von: 'nutzer' | 'agent';
  /** Anfang der letzten Nachricht (ohne Arbeitsanweisung) */
  vorschau: string;
  status?: LaufStatus;
  ungelesen?: boolean;
}

export interface ChatDetail extends ChatInfo {
  nachrichten: ChatNachricht[];
  laeufe: LaufInfo[];
  /** E185: Nachrichten, die Leif während eines Laufs nachgeschoben hat – werden nach dem aktuellen Schritt übergeben */
  wartend: { id: number; text: string; erstellt: string; anhaenge?: DateiKarte[] }[];
}

/** E185: etwas, das ein Agent ohne Rückfrage getan hat und das Leif mit einem Klick zurücknehmen kann */
export interface RueckgaengigInfo {
  id: string;
  chatId?: string;
  gebaeude: string;
  art: string;
  titel: string;
  status: 'offen' | 'zurueckgenommen' | 'fehlgeschlagen';
  erstellt: string;
  ergebnis?: string;
}

export type FreigabeStatus = 'offen' | 'abgelehnt' | 'angenommen' | 'ausgefuehrt' | 'fehlgeschlagen';
export interface FreigabeInfo {
  id: string;
  laufId?: string;
  chatId?: string;
  gebaeude: string;
  art: string;
  titel: string;
  begruendung: string;
  inhalt: unknown;
  status: FreigabeStatus;
  erstellt: string;
  entschieden?: string;
  ergebnis?: string;
  /** true, wenn nicht Leif, sondern die Frist entschieden hat (E62) */
  automatisch?: boolean;
  /** Leifs Begründung beim Ablehnen (E64) */
  grund?: string;
}

export interface VerbrauchZeile {
  zeitraum: string; // z. B. 2026-11-16, 2026-W47, 2026-11
  motor: Motor;
  einToken: number;
  ausToken: number;
  cacheLesen: number;
  cacheSchreiben: number;
  kostenUsd: number;
  laeufe: number;
}
export interface Verbrauch {
  tage: VerbrauchZeile[];
  wochen: VerbrauchZeile[];
  monate: VerbrauchZeile[];
}

export interface StufenKonfig {
  stufen: Record<Stufe, { modell: string; aufwand: Aufwand }>;
  /** E218: Modell für automatische Aufrufe ohne Werkzeuge (Post-Einordnung, Zeitung, Rückblick, Bank, Teilschritte) */
  system: { modell: string; aufwand: Aufwand };
  preise: Record<string, { eingabe: number; ausgabe: number }>;
  fehler?: string;
}
/** E191 Codehaus: Stand des Coding-Containers und Projektordner unter /arbeit */
export interface CodingUebersicht {
  /** Runner-Geheimnis, Adresse und VS-Code-Token vorhanden (dorf coding-einrichten gelaufen) */
  eingerichtet: boolean;
  /** Öffentliche Adresse von VS Code (eigener Ursprung), z. B. https://code.dorf.example.de */
  adresse: string | null;
  /** Der Runner im Coding-Container antwortet */
  erreichbar: boolean;
  projekte: { name: string; git: boolean; geaendert: string }[];
  fehler?: string;
  befehl: string;
  /**
   * E205: VS Code lässt sich in der App einbetten (iframe) – nur wenn die Code-Adresse zur selben „Site“ gehört wie das Dorf
   * (Unteradresse des Dorfs, gleiches Schema). Sonst schickt der Browser im eingebetteten Fenster keine Cookies mit.
   */
  einbettbar: boolean;
}

// ---- E205 Erweiterungen für VS Code im Codehaus (Open VSX) ----
/** Kennung, die sich über die App entfernen lässt (herausgeber.name, klein, ohne Unterstrich/weitere Punkte, nie „….vsix“) – wie Dorf und Runner prüfen */
export const erweiterungEntfernbar = (id: string) => id.length <= 200 && /^[a-z0-9][a-z0-9-]*\.[a-z0-9][a-z0-9-]*$/.test(id) && !/\.vsix$/i.test(id);
export interface ErweiterungInstalliert {
  /** herausgeber.name, klein geschrieben */
  id: string;
  version: string;
}
export interface ErweiterungTreffer {
  /** herausgeber.name, klein geschrieben – so installiert sie VS Code */
  id: string;
  name: string;
  herausgeber: string;
  beschreibung: string;
  version: string;
  downloads: number;
  bewertung: number | null;
  /** Open VSX: Der Namensraum gehört nachweislich dem, der veröffentlicht hat (keine Prüfung des Codes) */
  verifiziert: boolean;
  veraltet: boolean;
  /** Lizenz laut Open VSX (SPDX-Kürzel); null = nicht angegeben oder nicht abrufbar */
  lizenz: string | null;
  /** Seite der Erweiterung bei open-vsx.org */
  seite: string;
  /** false: Die Kennung passt nicht zu den Regeln des Dorfs (z. B. Unterstrich) – nur in VS Code selbst installierbar */
  installierbar: boolean;
}
export interface ErweiterungenSuche {
  treffer: ErweiterungTreffer[];
  gesamt: number;
  versatz: number;
}
export interface ErweiterungenStand {
  erweiterungen: ErweiterungInstalliert[];
}
export interface ErweiterungErgebnis extends ErweiterungenStand {
  ok: true;
  /** Ausgabe von VS Code (gekürzt) */
  ausgabe: string;
}

// ---- E197 Editor im Codehaus (Dateien, Suche, Git im Coding-Container) ----
export interface EditorEintrag {
  name: string;
  /** link = Symlink (wird nie verfolgt, nicht zu öffnen) */
  art: 'ordner' | 'datei' | 'link' | 'sonst';
  groesse?: number;
}
export interface EditorBaum {
  pfad: string;
  eintraege: EditorEintrag[];
  gekuerzt: boolean;
}
export interface EditorDatei {
  pfad: string;
  groesse: number;
  /** nur Textdateien bis 2 MB */
  text?: string;
  /** sha256 des geladenen Stands – geht beim Speichern als basisVersion mit (409 statt Überschreiben) */
  version?: string;
  binaer?: boolean;
  zuGross?: boolean;
}
export interface EditorGitStatus {
  ok: boolean;
  git: boolean;
  branch: string;
  upstream: string;
  voraus: number;
  zurueck: number;
  /** x = vorgemerkt (Index), y = Arbeitsordner – wie `git status --porcelain` */
  dateien: { pfad: string; x: string; y: string; alt?: string }[];
  ausgabe?: string;
}
export interface EditorGitAntwort {
  ok: boolean;
  code?: number;
  ausgabe?: string;
}
export interface EditorTreffer {
  pfad: string;
  zeile: number;
  spalte: number;
  text: string;
}
/** Terminal-WebSocket /api/coding/terminal: Browser → Dorf (Text, JSON). Dorf → Browser: Binär = Ausgabe, Text = TerminalMeldung */
export type TerminalEingabe = { typ: 'eingabe'; daten: string } | { typ: 'groesse'; spalten: number; zeilen: number };
export type TerminalMeldung = { typ: 'bereit' } | { typ: 'ende' } | { typ: 'fehler'; text: string };

export interface MotorenKonfig {
  /** Notschalter – nie „coding“ (dort hätte jede Aktion Shell und Vollzugriff); Coding-Läufe lässt er unberührt */
  alleAuf: 'keiner' | Exclude<Motor, 'coding'>;
  parallel: Record<Motor, number>;
  fehler?: string;
}

/** Live-Ereignisse der Agenten (zusätzlich zu LiveEreignis aus Etappe 1) */
export type AgentenEreignis =
  | { typ: 'lauf.status'; laufId: string; chatId: string; status: LaufStatus }
  | { typ: 'lauf.text'; laufId: string; chatId: string; text: string }
  | { typ: 'lauf.werkzeug'; laufId: string; chatId: string; name: string; erlaubt: boolean; kurz: string }
  | { typ: 'chat.geaendert'; chatId: string; gebaeude: string }
  | { typ: 'freigaben.geaendert' }
  | { typ: 'verbrauch.geaendert' }
  | { typ: 'aktionen.geaendert' }
  | { typ: 'konfig.geaendert' }
  | { typ: 'schreibtisch.geaendert' }
  | { typ: 'plaene.geaendert' }
  | { typ: 'uni.geaendert' }
  | { typ: 'post.geaendert' }
  | { typ: 'morgenzeitung.geaendert' };

// ---- Etappe 2b: Bürgermeister, Schreibtisch, Pläne ---------------------------------------------

export type SchreibtischStatus = 'neu' | 'in_arbeit' | 'plan_wartet' | 'helfer_laufen' | 'erledigt' | 'beantwortet' | 'abgelehnt' | 'fehler';
export interface SchreibtischAufgabe {
  id: string;
  pfad: string;
  titel: string;
  quelle: 'app' | 'telegram' | 'vault' | 'aufwachen';
  status: SchreibtischStatus;
  chatId?: string;
  planId?: string;
  erstellt: string;
  /** E269: letzte Nachricht im Chat der Aufgabe (sonst erstellt) – danach ist die Liste sortiert */
  zuletzt?: string;
}

/** E192: Eintrag auf der eigenen To-do-Liste des Bürgermeisters (Rathaus/buergermeister-todos/) */
export interface BuergermeisterTodo {
  pfad: string;
  version: string;
  titel: string;
  erledigt: boolean;
  /** „wieder ansehen am“ (JJJJ-MM-TT); ohne Datum sofort fällig */
  wiederAm?: string;
  faellig: boolean;
  /** Woher der Punkt stammt: Schreibtisch-Aufgabe oder Chat */
  bezug?: string;
  chatId?: string;
  quelle?: string;
  /** so oft beim Aufwachen vorgelegt, ohne dass sich etwas getan hat */
  vorgelegt?: number;
  erstellt?: string;
  erledigtAm?: string;
  notiz?: string;
}

/** E192: Stand des Aktivitäten-Katalogs für den Rundgang (00_Stadtordnung/rundgang.md) */
export interface RundgangStand {
  /** Fehler in rundgang.md (dann gelten die Standardwerte) */
  fehler: string | null;
  jeRundgang: number;
  /** E200: geschätzte Kosten je Gewicht (US-Dollar), einstellbar in rundgang.md (kosten_usd) */
  kosten: { klein: number; mittel: number; gross: number };
  aktivitaeten: { id: string; titel: string; gruppe: string; haeufigkeit: string; aktiv: boolean; gewicht: 'klein' | 'mittel' | 'gross'; nachts: boolean; zuletzt: string | null }[];
}

export interface PlanTeilaufgabe {
  titel: string;
  gebaeude: string;
  aktion?: string;
  eingaben?: Record<string, string>;
  auftrag: string;
  stufe: Stufe;
  motor: Motor;
  modell: string;
  kostenUsd: number; // nur api-Motor, sonst 0
  /** E185: Nummern (ab 1) der Teilaufgaben, die vorher fertig sein müssen – ihre Ergebnisse bekommt der Helfer mit */
  nach?: number[];
  /** E185: Zusatz-Fähigkeiten eines freien Helfers (web, post, kalender, moodle, rechenraum) */
  faehigkeiten?: string[];
}
export interface PlanInhalt {
  planId: string;
  zusammenfassung: string;
  begruendung: string;
  teilaufgaben: PlanTeilaufgabe[];
  kostenUsd: number;
  hinweis: string;
  /** Ohne Entscheidung wird der Plan zu diesem Zeitpunkt automatisch angenommen (E62); fehlt → nie */
  automatischUm?: string;
  /** E185: ohne Leifs Klick gestartet (er bestätigt nur Pläne, die er selbst wollte, und sehr große) */
  ohneFreigabe?: boolean;
}
export interface PlanInfo extends PlanInhalt {
  status: 'wartet' | 'abgelehnt' | 'laeuft' | 'fertig';
  chatId: string;
  schreibtischId?: string;
  vaultPfad?: string;
  erstellt: string;
  helfer: { nr: number; chatId: string; titel: string; status?: LaufStatus }[];
  /** E185: Teilaufgaben, die nicht gestartet wurden, weil ein Vorgänger gescheitert ist */
  uebersprungen?: { nr: number; grund: string }[];
}

export interface TelegramStatus {
  tokenGesetzt: boolean;
  chatGekoppelt: boolean;
  laeuft: boolean;
  letzterFehler?: string;
  einstellungen: TelegramEinstellungen;
}
export interface TelegramEinstellungen {
  freigaben: boolean;
  entwuerfe: boolean;
  fehler: boolean;
  beendet: boolean;
  mails: boolean;
  moodle: boolean;
  erinnerungen: boolean;
  morgenzeitung: boolean;
  /** Etappe 7: Budget-Warnungen der Bank */
  bank: boolean;
  /** Nacht 18./19.11.: Tagesabschluss um 21 Uhr (erledigt, Fokus, ⭐ für morgen) */
  abend: boolean;
  /** E143: nach einem Termin „Jetzt dran“ für die freie Zeit danach (höchstens 3× am Tag) */
  luecken: boolean;
  /** E310: Edgar am PC schreibt per Telegram (Weg-Modus, Antworten, Erlauben-Knöpfe für seine Hände) */
  edgar: boolean;
}

// ---- Etappe 3: Uni -------------------------------------------------------------------------------

export interface UniFrist {
  id: string;
  kursId: number | null;
  kurs: string;
  titel: string;
  art: 'abgabe' | 'test' | 'termin' | 'pflicht';
  frist: string | null; // ISO – Frist bzw. Beginn
  ende: string | null; // ISO – nur bei Terminen mit Dauer (z. B. Pflichtvorlesung)
  url: string;
  pfad: string | null;
  abgegeben: boolean;
}

export interface UniKurs {
  id: number;
  name: string;
  ordner: string; // Vault-Pfad Uni/faecher/<…>
  url: string;
  aktiv: boolean;
}

export interface UniAbgleich {
  start: string;
  ende: string | null;
  ok: boolean | null;
  fehler: string | null;
  neueDateien: number;
  neueFristen: number;
  hinweise: string[];
}

/** Ein Fach = Ordner unter Uni/faecher/ (selbst angelegt oder aus Moodle) */
export interface UniFach {
  name: string; // Ordnername
  titel: string; // Anzeigename (Moodle-Kursname, sonst Ordnername)
  ordner: string; // Uni/faecher/<name>
  moodleUrl: string | null;
}

export interface UniUebersicht {
  /** irgendeine Quelle eingerichtet (Kalender-Export oder App-Zugang) */
  verbunden: boolean;
  kalender: boolean;
  /** Google-Kalender eingerichtet: Fristen (vom Skript gefüllt) bzw. Pflichttermine */
  google: { fristen: boolean; pflicht: boolean };
  appZugang: boolean;
  moodleUrl: string | null;
  laeuft: boolean;
  letzter: UniAbgleich | null;
  naechster: string | null;
  kurse: UniKurs[];
  faecher: UniFach[];
  fristen: UniFrist[];
}

// ---- Etappe 4: Post ----------------------------------------------------------------------------

export interface PostMail {
  id: string;
  threadId: string;
  von: string;
  betreff: string;
  datum: string; // ISO
  kategorie: string | null;
  wichtig: boolean;
  antwortNoetig: boolean;
  zusammenfassung: string | null;
  frist: string | null;
  eingeordnet: boolean;
}

export interface PostUebersicht {
  verbunden: boolean;
  einordnungMoeglich: boolean;
  laeuft: boolean;
  letzter: { zeit: number; ok: boolean; fehler: string | null; neu: number; eingeordnet: number } | null;
  mails: PostMail[];
}

export interface MorgenzeitungInfo {
  datum: string; // JJJJ-MM-TT
  pfad: string;
  inhalt: string; // Markdown
  erstellt: string; // ISO
}
export interface MorgenzeitungUebersicht {
  aktuell: MorgenzeitungInfo | null;
  aeltere: { datum: string; pfad: string }[];
  naechste: string | null;
  laeuft: boolean;
}

export * from './dorf.js';

// ---- Etappe 6: Programme ------------------------------------------------------------------------
export interface ProgrammeInfo {
  vorhanden: boolean;
  version?: string;
  erstellt?: string;
  mac?: { datei: string; url: string };
  windows?: { datei: string; url: string };
  /** E309: Edgar als eigenes Programm (nur Windows) */
  edgar?: { datei: string; url: string; version: string };
}

// ---- Etappe 7: Bank -----------------------------------------------------------------------------
export interface BankBuchung {
  id: string;
  datum: string; // JJJJ-MM-TT
  betrag: number; // negativ = Ausgabe
  waehrung: string;
  gegenseite: string;
  zweck: string;
  kategorie: string;
  vonLeif: boolean;
}
export interface BankAbo {
  gegenseite: string;
  betrag: number;
  rhythmus: 'monatlich' | 'jährlich';
  letzte: string;
  naechste: string;
  anzahl: number;
  kategorie: string;
  proMonat: number;
}
export interface BankSparziel {
  name: string;
  ziel: number;
  gespart: number;
  prozent: number;
  bis?: string;
}
export interface BankDatei {
  datei: string;
  anzahl: number;
  status: 'ok' | 'zuordnung';
  fehler?: string;
  zeit: string;
  /** nur bei status „zuordnung“: Kopfzeile und Beispielzeilen zum Zuordnen */
  spalten?: { kennung: string; kopf: string[]; beispiel: string[][] };
}
export interface BankMonat {
  monat: string;
  monate: string[];
  einnahmen: number;
  ausgaben: number;
  saldo: number;
  kategorien: { kategorie: string; betrag: number; budget?: number }[];
  buchungen: BankBuchung[];
  abos: BankAbo[];
  sparziele: BankSparziel[];
  dateien: BankDatei[];
  kategorienListe: string[];
  fehler?: string;
}

// ---- Etappe 7: Corpshaus ------------------------------------------------------------------------
export interface CorpsUebersicht {
  termine: { start: string; ende?: string; ganztags: boolean; titel: string }[];
  stichworte: string[];
  absender: string[];
  kalenderEingerichtet: boolean;
  fehler?: string;
}

// ---- Etappe 7: Börse ----------------------------------------------------------------------------
export interface BoerseWert {
  index: number;
  name: string;
  isin?: string;
  symbol?: string;
  stueck?: number;
  einstand?: number; // je Stück, Euro
  kurs?: number; // in der Handelswährung
  waehrung?: string;
  datum?: string; // Tag des Schlusskurses
  veraenderungProzent?: number; // zum Handelstag davor
  wertEur?: number;
  gewinnEur?: number;
  gewinnProzent?: number;
  /** E117 Kursalarm-Grenzen (Währung des Kurses) */
  alarmUnter?: number;
  alarmUeber?: number;
}
/** E73: eine Position aus dem Saxo-Konto (Werte in Kontowährung, wenn Saxo sie liefert) */
export interface SaxoPosition {
  name: string;
  symbol?: string;
  art?: string;
  waehrung?: string;
  stueck?: number;
  einstand?: number;
  kurs?: number;
  verzoegerungMin?: number;
  wert?: number;
  gewinn?: number;
  tagProzent?: number;
  /** E226: Wert nachgerechnet (Saxo meldete 0) */
  geschaetzt?: boolean;
  /** E226: Kurs nicht von Saxo, sondern letzter Schlusskurs (EODHD) */
  kursQuelle?: string;
}

export interface SaxoUebersicht {
  eingerichtet: boolean;
  verbunden: boolean;
  /** E219: Redirect URL, die das Dorf an Saxo schickt – muss genau so in der Saxo-App stehen */
  rueckleitung?: string;
  /** E219: Anmelde-Server (live.logonvalidation.net = echtes Konto, sim.… = Simulation) */
  anmeldeServer?: string;
  verbundenSeit?: string;
  stand?: { zeit: string; waehrung: string; gesamt: number | null; bar: number | null; positionen: SaxoPosition[] };
  /** Kontowert je Tag (letzte 12 Monate) */
  verlauf: { datum: string; wert: number }[];
  /** zeitgewichtete Rendite als Anteil (0,05 = 5 %) */
  renditeJahr: number | null;
  rendite12Monate: number | null;
  fehler?: string;
}

/** E223: alles für die Analyse der Börse – Zeiträume, Positionen, Kursverläufe (die Rechnungen macht die App) */
export interface BoerseAnalyse {
  saxo: {
    verbunden: boolean;
    waehrung: string;
    /** Kontowert je Tag (Saxo-Performance, bis zu 10 Jahre) + zeitgewichtete Rendite seit Beginn der Reihe (Anteil) */
    verlauf: { datum: string; wert: number; rendite: number | null }[];
    /** letzter Stand je Tag seit dem Verbinden (E222) */
    tage: { tag: string; gesamt: number | null; positionen: SaxoPosition[] }[];
    /** E253: Zwischenstände der letzten 8 Tage (alle 30 min): Kontowert + Wert je Position (Symbol, sonst Name) */
    stunden?: { zeit: number; gesamt: number | null; werte: Record<string, number>; stueck?: Record<string, number> }[];
    /** jetzt */
    positionen: SaxoPosition[];
    bar: number | null;
    gesamt: number | null;
    /** E226: was Saxo je Position wirklich liefert (Zahlen/kurze Texte aus NetPositionBase/-View) – zur Diagnose */
    roh?: { name: string; felder: Record<string, string | number | boolean> }[];
  } | null;
  /** eigenes Depot (Boerse/depot.md) */
  eigen: BoerseWert[];
  watchlist: BoerseWert[];
  /** Schlusskurse je EODHD-Kürzel (aufsteigend), so weit geladen */
  historien: Record<string, { waehrung: string; punkte: [string, number][]; stand: string }>;
  /** Saxo-Symbol → EODHD-Kürzel (automatisch abgeleitet oder von Leif gesetzt) */
  zuordnung: Record<string, { kuerzel: string; eigen: boolean; fehler?: string }>;
  eodhd: boolean;
  abrufeHeute: number;
  abrufeMax: number;
}

export interface BoerseUebersicht {
  eingerichtet: boolean;
  positionen: BoerseWert[];
  watchlist: BoerseWert[];
  gesamtEur: number;
  einstandEur: number;
  abrufeHeute: number;
  abrufeMax: number;
  letzter?: { zeit: number; abgerufen: number; offen: number; fehler: string | null };
  dollarJeEuro?: { datum: string; kurs: number };
  /** EZB: Einheiten der Währung je Euro (Dollar, Franken) */
  wechselkurse?: { waehrung: string; datum: string; kurs: number }[];
  fehler?: string;
}


// ---- E75: Kalender auf dem Marktplatz (Leifs Google Calendar) -----------------------------------

export interface KalenderInfo {
  id: string;
  name: string;
  farbe: string;
  primaer: boolean;
  /** Leif darf hier Termine anlegen/ändern */
  schreibbar: boolean;
}

export interface KalenderTermin {
  id: string;
  kalenderId: string;
  titel: string;
  /** ganztags: JJJJ-MM-TT; sonst ISO mit Zeit */
  start: string;
  /** ganztags: JJJJ-MM-TT (exklusiv, wie bei Google); sonst ISO */
  ende: string;
  ganztags: boolean;
  ort?: string;
  beschreibung?: string;
  /** Teil einer Serie: ID der Serie */
  serieId?: string;
  /** Serie: RRULE (nur wenn bekannt) */
  wiederholung?: string;
  /** Erinnerungen in Minuten vorher (Popup); null = Standard des Kalenders */
  erinnerungen?: number[] | null;
  farbe?: string;
  link?: string;
  teilnehmer?: number;
  /** quelle uni = Uni-Frist (nur anzeigen); ical = nur lesbar (Google-API nicht verbunden) */
  quelle: 'google' | 'uni' | 'ical';
  schreibbar: boolean;
}

export interface KalenderAntwort {
  /** google = voll (lesen + schreiben), ical = nur lesen über die geheime Adresse, aus = nichts eingerichtet */
  modus: 'google' | 'ical' | 'aus';
  hinweis?: string;
  kalender: KalenderInfo[];
  termine: KalenderTermin[];
}
export * from './termintext.js';

/** Uni: Stand je Fach (Nacht 18./19.11.) */
export interface FachStand {
  name: string;
  titel: string;
  ordner: string;
  moodleUrl: string | null;
  offeneAbgaben: number;
  naechsteFrist: { titel: string; frist: string; art: 'abgabe' | 'test' } | null;
  fokus7Tage: number;
  /** E137: Fokus dieser Woche (ab Montag, Wien) und Lernziel in Minuten (aus Uni/lernziele.md) */
  fokusWoche?: number;
  lernzielMin?: number;
}

/** E140: Prüfungs-Cockpit – eine anstehende Prüfung mit allem, was zur Vorbereitung zählt */
export interface PruefungStand {
  id: string;
  titel: string;
  fach: string;
  frist: string;
  /** Kalendertage bis zur Prüfung (Wien), 0 = heute */
  tage: number;
  todo?: { pfad: string; titel: string; schritteFertig: number; schritte: number; naechster?: string };
  fokus14Tage: number;
  /** fach = Ordnername der Karten (für den Link) */
  karten?: { gesamt: number; gelernt: number; faellig: number; fach: string };
  lernzielMin?: number;
  /** E145: kein Fach im Uni-Ordner gefunden – dann gibt es keinen „Lernen“-Knopf */
  ohneFach?: boolean;
}

/** Karteikarten (Nacht 18./19.11.) */
export interface KartenFach {
  fach: string;
  gesamt: number;
  /** heute dran: fällige Wiederholungen + neue bis zum Tageslimit */
  faellig: number;
  neu: number;
  /** sitzt (Abstand ≥ 21 Tage) */
  gelernt: number;
}
export interface KarteFaellig {
  id: string;
  fach: string;
  frage: string;
  antwort: string;
  neu: boolean;
}

/** Gewohnheiten (Nacht 18./19.11.) */
export interface GewohnheitStand {
  name: string;
  symbol: string;
  tage: 'täglich' | 'werktags' | 'wochenende' | ('so' | 'mo' | 'di' | 'mi' | 'do' | 'fr' | 'sa')[] | string;
  /** E110: bei „Nx pro woche“ – Serie zählt Wochen, Stand dieser Woche */
  serieEinheit?: 'wochen';
  wocheStand?: { erledigt: number; ziel: number };
  /** E106: Erinnerung zur Uhrzeit (HH:MM, Wien) */
  uhrzeit?: string;
  heuteFaellig: boolean;
  heuteErledigt: boolean;
  serie: number;
  /** letzte 7 Tage, ältester zuerst */
  woche: { tag: string; faellig: boolean; erledigt: boolean }[];
}

/** Wochenziele (E91) */
export interface Wochenziele {
  woche: string;
  pfad: string;
  ziele: { text: string; erledigt: boolean }[];
}
export interface WochenzieleStand extends Wochenziele {
  letzte: { woche: string; ziele: { text: string; erledigt: boolean }[] };
  /** für die Planung am Sonntag */
  naechste: { woche: string; ziele: { text: string; erledigt: boolean }[] };
}

/** Statistik (E93) */
export interface Statistik {
  tage: { tag: string; erledigt: number; fokusMin: number; gewohnheitenFaellig: number; gewohnheitenErledigt: number; /** E107: 1–5 */ stimmung: number | null }[];
  summen: { erledigt: number; erledigtWoche: number; fokusMin: number; fokusMinWoche: number; gewohnheitenQuote: number | null; stimmungSchnitt: number | null; aktiveTage: number };
  /** E144: Fokusminuten je Stunde (0–23, Wien) im Zeitraum */
  fokusJeStunde?: number[];
  /** E144: beste 2-Stunden-Spanne (erst ab 2 h Fokus insgesamt) */
  besteZeit?: { von: number; bis: number; min: number } | null;
}

/** Noten & ECTS (E98) */
export interface NotenStand {
  faecher: { fach: string; ects: number; note: number | 'bestanden' | null; semester?: string }[];
  /** ECTS-gewichtet über benotete, bestandene Fächer (1–4) */
  schnitt: number | null;
  ectsBestanden: number;
  ectsOffen: number;
  zielEcts: number | null;
  /** Fächer aus Uni/faecher/, die noch nicht in der Liste stehen */
  vorschlaege: string[];
}

/** Anschlüsse (E109) – nur Ja/Nein, nie Geheimnisse */
export interface Anschluss {
  name: string;
  symbol: string;
  ok: boolean;
  /** z. B. Kalender nur über iCal (lesen), Saxo eingerichtet aber nicht angemeldet */
  teilweise?: boolean;
  wofuer: string;
  /** Befehl auf dem Server */
  befehl: string;
  hinweis?: string;
}
export * from './tagesbudget.js';
export * from './todotext.js';
export * from './fachname.js';
export * from './tasten.js';
export * from './projekte.js';
export * from './einsichten.js';
export * from './etappen.js';
export * from './boerse.js';
export * from './eingang.js';

/** E267: Aufräumen – Nutzung je Gebäude/Reiter/Seite und was Leif ausgeblendet hat */
export interface NutzungEintrag {
  /** gebaeude:<id> · reiter:<id>/<reiter> · seite:<pfad> */
  schluessel: string;
  anzahl: number;
  /** letzter Tag (JJJJ-MM-TT) */
  zuletzt: string;
}
export interface NutzungAntwort {
  tage: number;
  ab: string;
  /** erster gezählter Tag überhaupt (null = noch nichts gezählt) */
  seit: string | null;
  eintraege: NutzungEintrag[];
}
export interface Ausgeblendet {
  gebaeude: string[];
  /** <Gebäude-ID>/<Reiter> */
  reiter: string[];
}

/** E267: Schritte der Wochenreview (/planen, /wochenreview) */
export const WOCHENREVIEW_SCHRITTE = ['rueckblick', 'ziele', 'aufraeumen', 'verteilen', 'gewohnheiten'] as const;
export type WochenreviewSchritt = (typeof WOCHENREVIEW_SCHRITTE)[number];
export interface WochenreviewStand {
  /** Montag der Planungswoche (sonntags: die kommende) */
  woche: string;
  schritte: WochenreviewSchritt[];
  /** Zeitpunkt „Review fertig“ */
  fertig?: number;
}
export * from './aussehen.js';
export * from './krypto.js';

/** E258: Eintrag der Zwischenablage – Datei/Ordner/Chat werden als Vault-Pfad angehängt, Text als Zitat */
export interface AblageEintrag {
  id: string;
  art: 'datei' | 'ordner' | 'chat' | 'text';
  titel: string;
  /** Vault-Pfad (bei Chats: der Markdown-Spiegel) */
  pfad?: string;
  chatId?: string;
  gebaeude?: string;
  text?: string;
  /** woher der Text stammt (Vault-Pfad) */
  quelle?: string;
  zeit: number;
}

/** E259: Reader – was sich mit einem Dokument machen lässt */
export interface ReaderInfo {
  pfad: string;
  art: 'pdf' | 'docx' | 'text' | 'bild' | 'sonst';
  groesse: number;
  /** sha256 des Inhalts (basisVersion beim Ändern); null bei sehr großen Dateien */
  version: string | null;
  /** ändern möglich (PDF/Word brauchen den Rechenraum) */
  aenderbar: boolean;
  rechenraum: boolean;
}
export * from './apps.js';

/** E265: „Wartet auf dich“ – alles, was eine Entscheidung oder einen Blick von Leif braucht; Erledigtes verschwindet */
export interface WartetAuf {
  gesamt: number;
  freigaben: { id: string; titel: string; art: string; gebaeude: string; erstellt: string; chatId?: string }[];
  rueckfragen: { id: string; chatId: string; chatTitel: string; gebaeude: string; frage: string; optionen: string[]; erstellt: string }[];
  /** Chats mit neuer Antwort oder fehlgeschlagenem Lauf seit Leifs letztem Blick */
  ergebnisse: { chatId: string; titel: string; gebaeude: string; vorschau: string; zeit: string; fehler?: true }[];
  /** offene To-dos, die heute fällig oder überfällig sind (inkl. Nachfass-Tag bei „wartet auf“) */
  faellig: { pfad: string; version: string; titel: string; faellig: string; ueberfaellig: boolean; wichtig?: boolean; wartet?: string }[];
  /** E267: sonntags/montags, solange die Wochenreview der Planungswoche offen ist (Montag als JJJJ-MM-TT) */
  wochenreview?: string;
}
export * from './mathe.js';
