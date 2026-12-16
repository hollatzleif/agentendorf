import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

export type DB = Database.Database;

/**
 * Schema-Migrationen. Nur anhängen, nie bestehende ändern.
 * Der Stand steht in PRAGMA user_version.
 */
const MIGRATIONEN: string[] = [
  `
  CREATE TABLE nutzer (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    passwort_hash TEXT NOT NULL,
    totp_geheimnis TEXT,
    totp_aktiv INTEGER NOT NULL DEFAULT 0,
    totp_letzter_zaehler INTEGER,
    geaendert INTEGER NOT NULL
  );
  CREATE TABLE sitzungen (
    id TEXT PRIMARY KEY,            -- sha256 des Cookie-Werts, nie der Wert selbst
    erstellt INTEGER NOT NULL,
    zuletzt INTEGER NOT NULL,
    ablauf INTEGER NOT NULL,
    geraet TEXT NOT NULL DEFAULT '',
    ip TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE login_versuche (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ip TEXT NOT NULL,
    zeit INTEGER NOT NULL,
    erfolg INTEGER NOT NULL
  );
  CREATE INDEX login_versuche_ip_zeit ON login_versuche (ip, zeit);
  CREATE INDEX login_versuche_zeit ON login_versuche (zeit);
  CREATE VIRTUAL TABLE suche USING fts5 (pfad UNINDEXED, titel, inhalt, tokenize = 'unicode61 remove_diacritics 2');
  CREATE TABLE suche_stand (
    pfad TEXT PRIMARY KEY,
    mtime INTEGER NOT NULL,
    groesse INTEGER NOT NULL
  );
  `,
  // 2 – Etappe 2a: Agenten-Kern
  `
  CREATE TABLE chats (
    id TEXT PRIMARY KEY,
    gebaeude TEXT NOT NULL,
    aktion TEXT,
    titel TEXT NOT NULL,
    motor TEXT NOT NULL,
    stufe TEXT NOT NULL,
    modell TEXT NOT NULL,
    cc_sitzung TEXT,
    eingaben_json TEXT NOT NULL DEFAULT '{}',
    anhaenge_json TEXT NOT NULL DEFAULT '[]',   -- Anhang-Muster des ersten Laufs
    werkzeuge_json TEXT NOT NULL DEFAULT '[]',
    fremdinhalte INTEGER NOT NULL DEFAULT 0,
    spiegel_pfad TEXT,
    spiegel_version TEXT,
    protokoll_pfad TEXT,
    erstellt INTEGER NOT NULL,
    geaendert INTEGER NOT NULL
  );
  CREATE INDEX chats_gebaeude ON chats (gebaeude, geaendert);
  CREATE TABLE nachrichten (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chat_id TEXT NOT NULL REFERENCES chats (id) ON DELETE CASCADE,
    lauf_id TEXT,
    rolle TEXT NOT NULL,              -- nutzer | agent | werkzeug | hinweis
    text TEXT NOT NULL DEFAULT '',
    roh_json TEXT,                    -- unveränderter API-Inhalt (für den Verlauf des api-Motors)
    motor TEXT,
    erstellt INTEGER NOT NULL
  );
  CREATE INDEX nachrichten_chat ON nachrichten (chat_id, id);
  CREATE TABLE laeufe (
    id TEXT PRIMARY KEY,
    chat_id TEXT NOT NULL REFERENCES chats (id) ON DELETE CASCADE,
    nummer INTEGER NOT NULL,
    motor TEXT NOT NULL,
    modell TEXT NOT NULL,
    stufe TEXT NOT NULL,
    aufwand TEXT NOT NULL,
    status TEXT NOT NULL,             -- wartet_freigabe | wartend | laeuft | fertig | fehler | abgebrochen
    ausloeser TEXT NOT NULL,          -- klick | zeitplan | buergermeister
    auftrag TEXT NOT NULL,
    erstellt INTEGER NOT NULL,
    start INTEGER,
    ende INTEGER,
    ein_token INTEGER NOT NULL DEFAULT 0,
    aus_token INTEGER NOT NULL DEFAULT 0,
    cache_lesen INTEGER NOT NULL DEFAULT 0,
    cache_schreiben INTEGER NOT NULL DEFAULT 0,
    kosten_usd REAL NOT NULL DEFAULT 0,
    fehler TEXT,
    zusammenfassung TEXT
  );
  CREATE INDEX laeufe_status ON laeufe (status, erstellt);
  CREATE INDEX laeufe_chat ON laeufe (chat_id, nummer);
  CREATE TABLE werkzeug_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lauf_id TEXT NOT NULL,
    chat_id TEXT NOT NULL,
    werkzeug TEXT NOT NULL,
    eingabe_json TEXT NOT NULL,
    ergebnis TEXT NOT NULL,
    erlaubt INTEGER NOT NULL,
    pfad TEXT,
    art TEXT,                         -- gelesen | geschrieben | web | freigabe
    zeit INTEGER NOT NULL
  );
  CREATE INDEX werkzeug_log_lauf ON werkzeug_log (lauf_id);
  CREATE INDEX werkzeug_log_chat_pfad ON werkzeug_log (chat_id, pfad);
  CREATE TABLE freigaben (
    id TEXT PRIMARY KEY,
    lauf_id TEXT,
    chat_id TEXT,
    gebaeude TEXT NOT NULL,
    art TEXT NOT NULL,
    titel TEXT NOT NULL,
    begruendung TEXT NOT NULL DEFAULT '',
    inhalt_json TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'offen', -- offen | abgelehnt | angenommen | ausgefuehrt | fehlgeschlagen
    erstellt INTEGER NOT NULL,
    entschieden INTEGER,
    ergebnis TEXT,
    vault_pfad TEXT
  );
  CREATE INDEX freigaben_status ON freigaben (status, erstellt);
  `,
  // 3 – Etappe 2b: Bürgermeister, Schreibtisch, Pläne, Telegram
  `
  CREATE TABLE schreibtisch (
    id TEXT PRIMARY KEY,
    pfad TEXT NOT NULL UNIQUE,
    titel TEXT NOT NULL,
    quelle TEXT NOT NULL,              -- app | telegram | vault
    status TEXT NOT NULL,              -- neu | in_arbeit | plan_wartet | helfer_laufen | erledigt | beantwortet | abgelehnt | fehler
    chat_id TEXT,                      -- Chat des Bürgermeisters
    erstellt INTEGER NOT NULL,
    geaendert INTEGER NOT NULL
  );
  CREATE TABLE plaene (
    id TEXT PRIMARY KEY,
    schreibtisch_id TEXT,
    chat_id TEXT NOT NULL,             -- Chat des Bürgermeisters
    inhalt_json TEXT NOT NULL,
    status TEXT NOT NULL,              -- wartet | abgelehnt | laeuft | fertig
    freigabe_id TEXT,
    vault_pfad TEXT,
    erstellt INTEGER NOT NULL,
    geaendert INTEGER NOT NULL
  );
  CREATE TABLE plan_helfer (
    plan_id TEXT NOT NULL,
    nr INTEGER NOT NULL,
    chat_id TEXT NOT NULL,
    PRIMARY KEY (plan_id, nr)
  );
  CREATE TABLE telegram_nachrichten (
    freigabe_id TEXT PRIMARY KEY,
    chat_id TEXT NOT NULL,
    message_id INTEGER NOT NULL
  );
  ALTER TABLE chats ADD COLUMN rolle TEXT;
  ALTER TABLE chats ADD COLUMN schreibtisch_id TEXT;
  ALTER TABLE chats ADD COLUMN eltern_chat_id TEXT;
  ALTER TABLE chats ADD COLUMN plan_id TEXT;
  `,
  // 4 – Etappe 3: Uni / Moodle
  `
  CREATE TABLE moodle_kurse (
    id INTEGER PRIMARY KEY,           -- Moodle-Kurs-ID
    name TEXT NOT NULL,
    kurzname TEXT NOT NULL DEFAULT '',
    ordner TEXT NOT NULL UNIQUE,      -- Ordnername unter Uni/faecher/
    url TEXT NOT NULL DEFAULT '',
    aktiv INTEGER NOT NULL DEFAULT 1, -- im aktuellen Semester
    gesehen INTEGER NOT NULL
  );
  CREATE TABLE moodle_dateien (
    schluessel TEXT PRIMARY KEY,      -- Datei-URL ohne Token bzw. aufgabe:<id>
    kurs_id INTEGER NOT NULL,
    pfad TEXT NOT NULL,
    merkmal TEXT NOT NULL,            -- Zeitstempel+Größe aus Moodle bzw. Hash des erzeugten Texts
    version TEXT NOT NULL,            -- sha256 dessen, was das Dorf zuletzt geschrieben hat
    geladen INTEGER NOT NULL
  );
  CREATE TABLE moodle_fristen (
    id TEXT PRIMARY KEY,              -- assign:<id> | event:<id>
    kurs_id INTEGER,
    kurs TEXT NOT NULL DEFAULT '',
    titel TEXT NOT NULL,
    art TEXT NOT NULL,                -- abgabe | test | termin
    frist INTEGER,                    -- ms, NULL = keine Frist
    url TEXT NOT NULL DEFAULT '',
    pfad TEXT,                        -- Ordner der Abgabe im Vault
    abgegeben INTEGER NOT NULL DEFAULT 0,
    gesehen INTEGER NOT NULL
  );
  CREATE INDEX moodle_fristen_frist ON moodle_fristen (frist);
  CREATE TABLE moodle_abgleiche (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    start INTEGER NOT NULL,
    ende INTEGER,
    ok INTEGER,
    fehler TEXT,
    neue_dateien INTEGER NOT NULL DEFAULT 0,
    neue_abgaben INTEGER NOT NULL DEFAULT 0,
    hinweise TEXT NOT NULL DEFAULT ''
  );
  `,
  // 5 – Etappe 3: Erinnerungen an Fristen (Telegram)
  `
  CREATE TABLE moodle_erinnerungen (
    frist_id TEXT NOT NULL,
    stufe TEXT NOT NULL,              -- 3t | 1t | 3h | danach
    frist INTEGER NOT NULL,           -- Frist zum Zeitpunkt der Erinnerung (verschoben → neue Erinnerungen)
    gesendet INTEGER NOT NULL,
    PRIMARY KEY (frist_id, stufe, frist)
  );
  `,
  // 6 – Etappe 3: Termine aus Google-Kalendern (Pflichtvorlesungen haben ein Ende; „läuft gerade“)
  `
  ALTER TABLE moodle_fristen ADD COLUMN ende INTEGER;
  `,
  // 7 – Telegram: Gesprächszusammenhang (welche Bot-Nachricht gehört zu welchem Chat)
  `
  CREATE TABLE telegram_verlauf (
    message_id INTEGER PRIMARY KEY,   -- Nachricht im gekoppelten Chat (vom Bot oder von Leif)
    chat_id TEXT NOT NULL,            -- Dorf-Chat; '' = „/neu“ (Gespräch bewusst beendet)
    zeit INTEGER NOT NULL,
    nr INTEGER NOT NULL               -- Reihenfolge des Austauschs (zuletzt = größte Nummer)
  );
  CREATE INDEX telegram_verlauf_nr ON telegram_verlauf (nr);
  `,
  // 8 – Etappe 4: Post (Gmail) – nur Kopfdaten und Einordnung, keine Mailtexte
  `
  CREATE TABLE post_mails (
    id TEXT PRIMARY KEY,              -- Gmail-Nachrichten-ID
    thread_id TEXT NOT NULL,
    von TEXT NOT NULL DEFAULT '',
    betreff TEXT NOT NULL DEFAULT '',
    datum INTEGER NOT NULL,
    kategorie TEXT,
    wichtig INTEGER,
    antwort_noetig INTEGER,
    zusammenfassung TEXT,
    frist TEXT,
    eingeordnet INTEGER,              -- Zeitpunkt; NULL = wartet auf Einordnung
    versuche INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX post_mails_datum ON post_mails (datum);
  CREATE TABLE post_stand (
    schluessel TEXT PRIMARY KEY,      -- history_id | letzter | datei:<pfad>
    wert TEXT NOT NULL
  );
  `,
  // 9 – Etappe 4: kleiner Zustandsspeicher (Morgenzeitung, Aufwachen)
  `
  CREATE TABLE dorf_stand (
    schluessel TEXT PRIMARY KEY,
    wert TEXT NOT NULL
  );
  `,
  // 10 – Etappe 5: Layout des Dorfs (eine Zeile, Versionsnummer gegen gleichzeitiges Bauen)
  `
  CREATE TABLE dorf_layout (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    inhalt_json TEXT NOT NULL,
    version INTEGER NOT NULL,
    geaendert INTEGER NOT NULL
  );
  `,
  // 11 – Aktionen mit Zeitplan und Ablage, Häkchen-Stand von HTML-Seiten (E60)
  `
  CREATE TABLE automatik_bekannt (
    aktion_id TEXT PRIMARY KEY,
    zeitplan TEXT NOT NULL,
    seit INTEGER NOT NULL           -- ab hier zählen Termine (kein Nachholen für neue/geänderte Zeitpläne)
  );
  CREATE TABLE automatik_termine (
    aktion_id TEXT NOT NULL,
    termin INTEGER NOT NULL,        -- geplanter Zeitpunkt (UTC-ms); genau einmal je Termin
    lauf_id TEXT,
    hinweis TEXT,
    erstellt INTEGER NOT NULL,
    PRIMARY KEY (aktion_id, termin)
  );
  CREATE TABLE ablage_laeufe (
    lauf_id TEXT PRIMARY KEY,
    ziel TEXT NOT NULL,             -- z. B. Bibliothek/00_Checkliste.html (wird ersetzt)
    entwurf TEXT NOT NULL           -- hierhin schreibt der Agent
  );
  CREATE TABLE seiten_stand (
    pfad TEXT PRIMARY KEY,          -- HTML-Seite im Vault
    inhalt_json TEXT NOT NULL,      -- was die Seite speichern ließ (z. B. Häkchen)
    geaendert INTEGER NOT NULL
  );
  `,
  // 12: Wer hat entschieden – Leif oder die Frist (Pläne werden nach N Minuten ohne Antwort automatisch angenommen, E62)
  `
  ALTER TABLE freigaben ADD COLUMN entschieden_von TEXT;
  `,
  // 13: Leifs Grund beim Ablehnen (geht an den Bürgermeister, E64)
  `
  ALTER TABLE freigaben ADD COLUMN grund TEXT;
  `,
  // 14: Bank (Etappe 7) – Buchungen aus Kontoauszügen, Importe, gemerkte Spaltenzuordnungen und Kategorien, Warnungen;
  //     Rechnungen aus Mails (welches To-do wurde für welche Mail angelegt)
  `
  CREATE TABLE bank_buchungen (
    id TEXT PRIMARY KEY,
    datum TEXT NOT NULL,
    betrag REAL NOT NULL,
    waehrung TEXT NOT NULL DEFAULT 'EUR',
    gegenseite TEXT NOT NULL DEFAULT '',
    zweck TEXT NOT NULL DEFAULT '',
    kategorie TEXT NOT NULL DEFAULT 'Sonstiges',
    kategorie_quelle TEXT NOT NULL DEFAULT 'offen',
    datei TEXT NOT NULL,
    importiert INTEGER NOT NULL
  );
  CREATE INDEX bank_buchungen_datum ON bank_buchungen (datum);
  CREATE TABLE bank_importe (
    datei TEXT PRIMARY KEY,
    version TEXT NOT NULL,
    anzahl INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL,
    kopf TEXT,
    fehler TEXT,
    zeit INTEGER NOT NULL
  );
  CREATE TABLE bank_zuordnung (kopf TEXT PRIMARY KEY, zuordnung_json TEXT NOT NULL);
  CREATE TABLE bank_kategorie_merk (schluessel TEXT PRIMARY KEY, kategorie TEXT NOT NULL, quelle TEXT NOT NULL);
  CREATE TABLE bank_warnungen (monat TEXT NOT NULL, kategorie TEXT NOT NULL, stufe INTEGER NOT NULL, zeit INTEGER NOT NULL, PRIMARY KEY (monat, kategorie, stufe));
  ALTER TABLE post_mails ADD COLUMN rechnung_todo TEXT;
  `,
  // 15: Börse (Etappe 7) – Kurse (EODHD), ISIN → Kürzel, Euro/Dollar (EZB), Abrufe je Tag (kostenlose Stufe: 20)
  `
  CREATE TABLE boerse_kurse (symbol TEXT PRIMARY KEY, kurs REAL NOT NULL, vorher REAL, datum TEXT NOT NULL, waehrung TEXT NOT NULL, abgerufen INTEGER NOT NULL);
  CREATE TABLE boerse_zuordnung (isin TEXT NOT NULL, boerse TEXT NOT NULL, symbol TEXT NOT NULL, waehrung TEXT NOT NULL, PRIMARY KEY (isin, boerse));
  CREATE TABLE boerse_fx (datum TEXT PRIMARY KEY, usd_je_eur REAL NOT NULL, abgerufen INTEGER NOT NULL);
  CREATE TABLE boerse_abrufe (tag TEXT PRIMARY KEY, anzahl INTEGER NOT NULL);
  `,
  // 16: Uni-Fristen → To-dos (E71) – welche Frist welches To-do hat, mit dem zuletzt abgeglichenen Stand
  `
  CREATE TABLE uni_todos (frist_id TEXT PRIMARY KEY, pfad TEXT NOT NULL, frist INTEGER NOT NULL, erledigt INTEGER NOT NULL DEFAULT 0);
  `,
  // 17: Börse (E73) – Wechselkurse je Währung (Dollar, Franken); bisherige Dollar-Kurse werden übernommen
  `
  CREATE TABLE boerse_wechselkurse (waehrung TEXT NOT NULL, datum TEXT NOT NULL, je_eur REAL NOT NULL, abgerufen INTEGER NOT NULL, PRIMARY KEY (waehrung, datum));
  INSERT INTO boerse_wechselkurse (waehrung, datum, je_eur, abgerufen) SELECT 'USD', datum, usd_je_eur, abgerufen FROM boerse_fx;
  `,
  // 18: Fokus (Nacht 18./19.11.) – jede Pomodoro-Arbeitsphase (auch abgebrochene ab 1 min) für die Fokus-Statistik
  `
  CREATE TABLE fokus_sitzungen (id INTEGER PRIMARY KEY, start INTEGER NOT NULL, ende INTEGER NOT NULL, minuten REAL NOT NULL, thema TEXT, gruppe TEXT, todo TEXT, vollstaendig INTEGER NOT NULL);
  CREATE INDEX fokus_sitzungen_ende ON fokus_sitzungen (ende);
  `,
  // 19: Karteikarten (Nacht 18./19.11.) – Lernstand je Karte (Karten selbst liegen als Markdown im Fach-Ordner)
  `
  CREATE TABLE karten_stand (id TEXT PRIMARY KEY, fach TEXT NOT NULL, faellig INTEGER NOT NULL, intervall REAL NOT NULL, leichtigkeit REAL NOT NULL, wiederholungen INTEGER NOT NULL, zuletzt INTEGER NOT NULL, erstes TEXT NOT NULL);
  CREATE INDEX karten_stand_fach ON karten_stand (fach, faellig);
  `,
  // 20: Gewohnheiten (Nacht 18./19.11.) – je Gewohnheit und Tag ein Häkchen (die Liste selbst steht in Marktplatz/gewohnheiten.md)
  `
  CREATE TABLE gewohnheit_log (name TEXT NOT NULL, tag TEXT NOT NULL, PRIMARY KEY (name, tag));
  `,
  // 21: Stimmung je Tag (E107) – 1 (mies) bis 5 (super), aus dem Tagesabschluss oder der App
  `
  CREATE TABLE stimmung (tag TEXT PRIMARY KEY, wert INTEGER NOT NULL CHECK (wert BETWEEN 1 AND 5), zeit INTEGER NOT NULL);
  `,
  // 22: Idempotenz für die Offline-Schlange der App (E124) – Eintrags-ID → gespeicherte Antwort, 7 Tage
  `
  CREATE TABLE idempotenz (id TEXT PRIMARY KEY, antwort TEXT NOT NULL, zeit INTEGER NOT NULL);
  `,
  // 23: Geräte (E182) – gekoppelte Geräte wie der Cardputer (nur der sha256 des Schlüssels) und offene Kopplungscodes
  //     (6 Ziffern, 5 min, einmalig; in der DB, damit ein Deploy mitten in der Kopplung den Code nicht verliert)
  `
  CREATE TABLE geraete (id TEXT PRIMARY KEY, name TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, erstellt INTEGER NOT NULL, zuletzt INTEGER NOT NULL, ip TEXT NOT NULL DEFAULT '');
  CREATE TABLE geraete_kopplung (code_hash TEXT PRIMARY KEY, gueltig_bis INTEGER NOT NULL, fehlversuche INTEGER NOT NULL DEFAULT 0);
  `,
  // 24: E185 – Nachrichten-Warteschlange je Chat (Leif schiebt nach, während ein Lauf läuft), „Rückgängig“ statt Freigabe,
  //     Rückfragen der Agenten (Antwort-Knöpfe in Telegram) und Plan-Teilaufgaben, die wegen eines gescheiterten Vorgängers ausfallen
  `
  CREATE TABLE chat_warteschlange (id INTEGER PRIMARY KEY AUTOINCREMENT, chat_id TEXT NOT NULL, text TEXT NOT NULL, ausloeser TEXT NOT NULL, erstellt INTEGER NOT NULL);
  CREATE INDEX chat_warteschlange_chat ON chat_warteschlange (chat_id, id);
  CREATE TABLE rueckgaengig (id TEXT PRIMARY KEY, chat_id TEXT, lauf_id TEXT, gebaeude TEXT NOT NULL, art TEXT NOT NULL, titel TEXT NOT NULL, daten_json TEXT NOT NULL,
                             status TEXT NOT NULL, erstellt INTEGER NOT NULL, ergebnis TEXT);
  CREATE INDEX rueckgaengig_zeit ON rueckgaengig (erstellt);
  CREATE TABLE rueckfragen (id TEXT PRIMARY KEY, chat_id TEXT NOT NULL, frage TEXT NOT NULL, optionen_json TEXT NOT NULL, antwort TEXT, erstellt INTEGER NOT NULL);
  CREATE TABLE plan_uebersprungen (plan_id TEXT NOT NULL, nr INTEGER NOT NULL, grund TEXT NOT NULL, PRIMARY KEY (plan_id, nr));
  `,
  // 25: Review zu E185 – welche Einzelhelfer (ohne Plan) dem Bürgermeister schon gemeldet sind: jeder Abschluss genau einmal,
  //     unabhängig vom Status der Schreibtisch-Aufgabe. Alles, was vor dieser Migration fertig war, gilt als gemeldet.
  `
  CREATE TABLE helfer_gemeldet (chat_id TEXT PRIMARY KEY, zeit INTEGER NOT NULL);
  INSERT INTO helfer_gemeldet (chat_id, zeit)
    SELECT c.id, 0 FROM chats c WHERE c.eltern_chat_id IS NOT NULL AND c.plan_id IS NULL
      AND NOT EXISTS (SELECT 1 FROM laeufe l WHERE l.chat_id = c.id AND l.status IN ('wartet_freigabe', 'wartend', 'laeuft'));
  `,
  // 26: E191 Codehaus – Zugang zu VS Code auf dem Code-Host: eigenes Cookie (nur Hash), gebunden an eine Dorf-Sitzung
  `
  CREATE TABLE coding_zugang (id TEXT PRIMARY KEY, sitzung TEXT NOT NULL, erstellt INTEGER NOT NULL, ablauf INTEGER NOT NULL);
  CREATE INDEX coding_zugang_sitzung ON coding_zugang (sitzung);
  `,
  // 27: E190 – Anhänge je Lauf und je wartender Nachricht (Chat-Anhänge, Telegram-Dateien im laufenden Gespräch)
  `
  ALTER TABLE laeufe ADD COLUMN anhaenge_json TEXT NOT NULL DEFAULT '[]';
  ALTER TABLE chat_warteschlange ADD COLUMN anhaenge_json TEXT NOT NULL DEFAULT '[]';
  `,
  // 28: E195 – hat dieses Gespräch Inhalte von außen gesehen (Auftrag mit Fremdinhalt, hochgeladene/umgewandelte Anhänge,
  // gelesene Mails/Web/Moodle/Kalender/Fremdinhalt-Dateien)? Coding-Helfer starten daraus nur mit Leifs Freigabe (E191).
  `
  ALTER TABLE chats ADD COLUMN fremd_beruehrt INTEGER NOT NULL DEFAULT 0;
  `,
  // 29: E262 – fremde Apps über MCP: Geheimnisse je App (Token bzw. OAuth-Stand: Client, Tokens, Verifier, State) nur hier,
  // nie im Vault/Log; jede schreibende Tat eines Agenten in einer App (Rathaus → Apps, Morgenzeitung)
  `
  CREATE TABLE app_geheimnisse (name TEXT PRIMARY KEY, token TEXT, oauth_json TEXT NOT NULL DEFAULT '{}');
  CREATE TABLE app_taten (
    id INTEGER PRIMARY KEY AUTOINCREMENT, zeit INTEGER NOT NULL, app TEXT NOT NULL, werkzeug TEXT NOT NULL, gebaeude TEXT NOT NULL,
    chat_id TEXT, lauf_id TEXT, eingabe TEXT NOT NULL, ergebnis TEXT NOT NULL, ok INTEGER NOT NULL, weg TEXT NOT NULL
  );
  CREATE INDEX app_taten_zeit ON app_taten (zeit);
  `,
  // 30: E264 – zuletzt gelesen (ungelesen = Antwort eines Modells danach), angeheftet, archiviert; bestehende Chats gelten als gelesen.
  // E267 – Nutzung der App je Tag (Gebäude/Reiter/Seite, nur Zähler) für „Aufräumen“
  `
  ALTER TABLE chats ADD COLUMN gelesen INTEGER;
  ALTER TABLE chats ADD COLUMN angeheftet INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE chats ADD COLUMN archiviert INTEGER NOT NULL DEFAULT 0;
  UPDATE chats SET gelesen = geaendert;
  CREATE INDEX nachrichten_chat_rolle ON nachrichten (chat_id, rolle, erstellt);
  CREATE TABLE nutzung (tag TEXT NOT NULL, schluessel TEXT NOT NULL, anzahl INTEGER NOT NULL, PRIMARY KEY (tag, schluessel));
  `,
  // 31: E274 – Fable nirgends mehr (Leif); bestehende Chats laufen weiter mit Opus. Ausweichen bei Modell-Limit: höchstens einmal je Lauf.
  `
  UPDATE chats SET modell = 'claude-opus-5-5' WHERE modell LIKE 'claude-fable%';
  ALTER TABLE laeufe ADD COLUMN ausweich_von TEXT;
  `,
  // 32: E279–E281 Schachhaus – Partien (PGN liegt im Vault, hier die Kennzahlen), Fehlerkatalog, Rätsel (Lichess-Auszug + eigene
  // Fehler), Wiederholungs-Stand (SM-2) für Rätsel und Repertoire, Zwischenspeicher für Lichess-Explorer/Endspieldatenbank
  // (IF NOT EXISTS: Tests spielen Migrationen ab einem älteren Stand erneut ein)
  `
  CREATE TABLE IF NOT EXISTS schach_partien (
    id TEXT PRIMARY KEY, erstellt INTEGER NOT NULL, pfad TEXT NOT NULL, gegner TEXT NOT NULL, farbe TEXT NOT NULL, ergebnis TEXT NOT NULL,
    modus TEXT NOT NULL, zuege INTEGER NOT NULL, genauigkeit REAL, ungenau INTEGER NOT NULL, fehler INTEGER NOT NULL, patzer INTEGER NOT NULL, daten TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS schach_fehler (
    id INTEGER PRIMARY KEY AUTOINCREMENT, partie_id TEXT NOT NULL, erstellt INTEGER NOT NULL, zug_nr INTEGER NOT NULL, fen TEXT NOT NULL,
    gespielt TEXT NOT NULL, bester TEXT NOT NULL, bester_uci TEXT NOT NULL, verlust REAL NOT NULL, einstufung TEXT NOT NULL, motiv TEXT NOT NULL, phase TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS schach_fehler_partie ON schach_fehler (partie_id);
  CREATE INDEX IF NOT EXISTS schach_fehler_zeit ON schach_fehler (erstellt);
  CREATE TABLE IF NOT EXISTS schach_raetsel (id TEXT PRIMARY KEY, fen TEXT NOT NULL, zuege TEXT NOT NULL, rating INTEGER NOT NULL, themen TEXT NOT NULL, beliebtheit INTEGER NOT NULL);
  CREATE INDEX IF NOT EXISTS schach_raetsel_rating ON schach_raetsel (rating);
  CREATE TABLE IF NOT EXISTS schach_stand (
    id TEXT PRIMARY KEY, art TEXT NOT NULL, faellig INTEGER NOT NULL, intervall REAL NOT NULL, leichtigkeit REAL NOT NULL, wiederholungen INTEGER NOT NULL,
    versuche INTEGER NOT NULL, geloest INTEGER NOT NULL, zuletzt INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS schach_stand_faellig ON schach_stand (art, faellig);
  CREATE TABLE IF NOT EXISTS schach_versuche (id INTEGER PRIMARY KEY AUTOINCREMENT, zeit INTEGER NOT NULL, raetsel TEXT NOT NULL, quelle TEXT NOT NULL, geloest INTEGER NOT NULL, rating INTEGER NOT NULL);
  CREATE INDEX IF NOT EXISTS schach_versuche_zeit ON schach_versuche (zeit);
  CREATE TABLE IF NOT EXISTS schach_cache (schluessel TEXT PRIMARY KEY, wert TEXT NOT NULL, zeit INTEGER NOT NULL);
  `,
  // 33: E296 Edgar im Edge-Fenster – Karten in seinem Dauer-Chat (nur Verweise, die App zeichnet live) und Aufgaben, die er ans
  // Rathaus gegeben hat (gemeldet = Rückmeldung an Edgar ist raus, genau einmal)
  `
  CREATE TABLE IF NOT EXISTS edge_karten (
    id TEXT PRIMARY KEY, chat_id TEXT NOT NULL, lauf_id TEXT, art TEXT NOT NULL, titel TEXT NOT NULL, daten TEXT NOT NULL, von TEXT NOT NULL, erstellt INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS edge_karten_chat ON edge_karten (chat_id, erstellt);
  CREATE TABLE IF NOT EXISTS edge_auftraege (
    schreibtisch_id TEXT PRIMARY KEY, karte_id TEXT NOT NULL, chat_id TEXT NOT NULL, titel TEXT NOT NULL, erstellt INTEGER NOT NULL, gemeldet INTEGER
  );
  `,
];

export function dbOeffnen(datei: string): DB {
  if (datei !== ':memory:') fs.mkdirSync(path.dirname(datei), { recursive: true });
  const db = new Database(datei);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  migrieren(db);
  return db;
}

export function migrieren(db: DB) {
  const stand = db.pragma('user_version', { simple: true }) as number;
  for (let i = stand; i < MIGRATIONEN.length; i++) {
    db.transaction(() => {
      db.exec(MIGRATIONEN[i]!);
      db.pragma(`user_version = ${i + 1}`);
    })();
  }
}
