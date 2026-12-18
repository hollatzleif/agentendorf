# Agentendorf – Hinweise für Claude

Persönliche Agenten-Zentrale für **Leif** (einziger Nutzer). Oberfläche, Vault-Texte, Agenten-Anweisungen und Code-Bezeichner sind **deutsch**. Gebaut wird in Etappen (siehe `ENTSCHEIDUNGEN.md` und Abschnitt „Stand“ unten). Vor jeder Etappe: kurzer Plan, offene Fragen, Leifs Freigabe.

## Architektur

```
apps/server     Node + Fastify + SQLite (better-sqlite3). Einstieg: src/start.ts, Zusammenbau: src/dorf.ts, Routen: src/app.ts
  src/auth/       Passwort (Argon2id), Sitzungen (Cookie, nur Hash in DB; Abgleich alle 30 s kappt Verbindungen beendeter Sitzungen, E204), Drossel, TOTP (eigene RFC-6238-Implementierung)
  src/vault/      VaultDienst (einziger Weg zu den Dateien), Pfadregeln, Gebäude-Erkennung, Suche (FTS5), Dateiwächter.
                  pfade.ts (E195): sicherOeffnen/ordnerGriff – jeder Zugriff Ordner für Ordner über Deskriptoren mit O_NOFOLLOW,
                  Symlinks im Vault werden NIE verfolgt (ein Agent mit Shell schreibt dort). Nie readFile(vault.abs(…)) –
                  immer vault.lesen/puffer/text/stat/namen (bzw. statJetzt/namenJetzt)
  src/agenten/    Agenten-Kern (Etappe 2a):
    aktionen.ts     Aktionen = Markdown-Skills in <Gebäude>/aktionen/ (Zod-Frontmatter, Fehler sichtbar; zeitplan, ablage, standard – E60)
    automatik.ts    Zeitplaner (jede Minute, genau einmal je Termin, Auslöser automatik = Motor der Aktion) + Ablage mit Archiv
    zeitplan.ts     „täglich 06:00“, „werktags 07:00, 18:00“, „mo, mi 08:00“ → Termine (Europe/Vienna)
    skills.ts       Skill anlegen/ersetzen (App-Formular, aktion_anlegen des Bürgermeisters – direkt, nur mit Zeitplan per Freigabe) – geprüft wie jede Aktion
    modelle.ts      Stufen klein/mittel/gross (E274: groß = Opus xhigh, Fable nirgends) + Motoren/Notschalter aus 00_Stadtordnung/{modelle,motoren}.md;
                    stufeDarunter: bei Modell-Limit (ModellLimitFehler) macht dienst.ts einmal eine Stufe tiefer weiter (laeufe.ausweich_von)
    leine.ts        DIE Stelle für Regeln: Werkzeugprofil, Schreibregeln, Fremdinhalt-Hülle, Obergrenzen (Helfer, Pläne); seit E185 keine
                    verbotenen Kombinationen mehr (Web darf mit Post/Moodle/Kalender/Fremdinhalten laufen – Leifs Entscheidung)
    werkzeuge.ts    alle Dorf-Werkzeuge mit Leine und werkzeug_log: Vault (lesen/schreiben/aendern/verschieben), Post (lesen, Entwürfe mit
                    Anhang/ändern, nie senden), Termine direkt (termin_*, E185), Adressbuch (kontakt_*), rueckfrage, todo_*, noten_* (E221), depot_* (E222), Kirchturm,
                    Notizen; stempelt fremdinhalt: true, sobald der Lauf Fremdes gelesen hat
    freigaben.ts    Anträge, atomar genau einmal entscheiden, Ausführer, Spiegel in Rathaus/freigaben/ – nur noch echte Außenwirkung + Regeln (E185)
    rueckgaengig.ts „Rückgängig“ statt Freigabe (E185): direkte Taten mit Rückweg (Termin, Skill, Datei) merken, genau einmal zurücknehmen
    dienst.ts       Chats, Läufe, Warteschlange (Obergrenzen je Motor), Ausführung, Verlauf je Motor; Nachrichten-Warteschlange je Chat
                    (E187: nachrichtSenden reiht ein, wenn ein Lauf läuft; Übergabe danach, im api-Motor auch zwischen Werkzeug-Runden)
    kontext.ts      Systemprompt (Stadtordnung, gebaeude.md, neueste Protokolle), Anhänge
    protokolle.ts   Protokoll pro Chat (Fakten aus DB/Log) + Chat-Spiegel in <Gebäude>/chats/
    motor-api.ts    api-Motor: eigene Streaming-Schleife, Beta-Endpunkt (Ausweichmodelle), Verlauf nur anhängen
    motor-claude-code.ts  claude-code-Motor: Auftrag an die Werkstatt, stream-json-Parser
    motor-attrappe.ts     Motor ohne Tokenverbrauch (Tests, DORF_MOTOR_ATTRAPPE=1)
    system.ts       SystemAufrufe: ein api-Aufruf OHNE Werkzeuge mit JSON-Schema-Antwort, verbucht als System-Chat (Einordnung, Zeitung)
    moodle-browser.ts Klient für den Moodle-Browser + Seitenauszug-Text; Werkzeuge moodle_* (werkzeuge.ts), nur mit werkzeuge: [moodle] + fremdinhalte
    rechenraum.ts   Klient für den Rechenraum (+ umwandeln) + Ablage-Ordner (vom Code bestimmt; Bürgermeister: Rathaus/dateien/) + erlaubte
                    Endungen (fertige Dateien: PDF, TeX, DOCX/XLSX/PPTX, ODF, CSV/TXT/MD, PNG/JPG/SVG, ZIP … – nie HTML/Skripte)
    anhaenge.ts     E190: Anhänge in jedem Format – Text direkt, PDF/Bilder nativ, alles andere NUR über den Rechenraum (/umwandeln),
                    Zwischenspeicher <daten>/umwandlung/, immer Fremdinhalt-Hülle, Unbekanntes mit Name/Typ/Größe; auch vault_lesen
    bild.ts         E198: bild_bearbeiten – Vault-Bild im Rechenraum bearbeiten (zuschneiden, Größe, drehen, Format, Hintergrund entfernen,
                    hochskalieren), Ergebnis als NEUE Datei im Ablage-Ordner des Chats; nur mit werkzeuge: [rechenraum]; kein Generieren
    gedaechtnis.ts  Rathaus/memory.md (Bürgermeister pflegt selbst, Archiv, Version) + personality.md (nur per Freigabe) – E61
    meine-todos.ts  E192: eigene To-do-Liste des Bürgermeisters (Rathaus/buergermeister-todos/, eine Datei je Eintrag, „wieder ansehen am“,
                    Bezug zu Aufgabe/Chat); meine_todos_* nur für ihn; nach jedem Lauf übernimmt der Code „Offen“ ohne Dubletten
    werkzeuge-extra.ts E199: neue Werkzeuge in eigener Datei – im Rechenraum (dorfwerk.py): pdf_bearbeiten, diagramm_zeichnen (Graphviz),
                    daten_abfragen (DuckDB), qr_code, karten_anki; nur mit Web: literatur_suchen, doi_bibtex (→ Uni/literatur.bib),
                    verbindung_suchen (Transitous), wetter_vorhersage; für alle: feiertage, umrechnen (EZB); Post: post_anhang_lesen
                    (→ Post/anhaenge/); E212 handschrift_schreiben (Rechenraum). Gruppen/Einstufung in leine-extra.ts, Parser freier
                    Schnittstellen in extra-quellen.ts
    buergermeister.ts     Bürgermeister (Etappe 2b, E185/E186): erledigt Kurzes selbst; aktionen_liste, helfer_starten (max. 5 je Aufgabe),
                          plan_vorlegen (max. 10, Reihenfolge über `nach`, startet sofort – Freigabe nur auf Leifs Wunsch oder wenn groß/teuer),
                          Plan-Ausführung durch den CODE, Abschluss genau einmal, Status der Schreibtisch-Aufgabe
  src/bank.ts     Etappe 7 (E68): Kontoauszüge (CSV-Erkennung, Zuordnung je Format, PDF per Skill), Kategorien (Regeln, Leif, KI),
                  Abos, Budget/Sparziele aus Bank/einstellungen.md, Warnungen; Rechnungen aus Mails → To-do (dorf.ts)
  src/boerse.ts   Etappe 7 (E70): Depot/Watchlist (Boerse/depot.md), EODHD-Schlusskurse (≤ 19 Abrufe/Tag, ISIN → Kürzel gemerkt), EZB Euro/Dollar;
                  E223 Kursverläufe (kurshist:<Kürzel>), Saxo-Symbol → EODHD-Kürzel, /api/boerse/analyse; Rechnungen in packages/shared/src/boerse.ts,
                  App in apps/web/src/boerse/ (Analyse, Rechner, Berater – lazy)
  src/corps.ts    Etappe 7 (E69): Corps-Termine (Hauptkalender per Stichwort), Absenderliste für den Postboten (Corpshaus/einstellungen.md)
  src/kontakte.ts Adressbuch (E186): Rathaus/kontakte.md + Absender im Posteingang + gesendete Mails (kontakt_suchen/kontakt_merken)
  src/coding-erweiterungen.ts E205: Erweiterungen für VS Code im Codehaus – /api/coding/erweiterungen* (Suche NUR in Open VSX vom Dorf aus:
                  feste Adresse OPENVSX_URL, 8 s/1 MB, Zod, nur geprüfte Felder; installieren/entfernen/VSIX ≤ 50 MB → Runner im Coding-Container).
                  Nie den Microsoft-Marketplace anbinden (Nutzungsbedingungen). Kein Agenten-Werkzeug dafür – nur Leifs Klick
  src/atelier.ts  E198 Atelier: /api/atelier/* – öffnen (HEIC/TIFF/SVG nur über den Rechenraum), speichern (nur PNG/JPG/WebP/.atelier,
                  Anfangsbytes geprüft, VaultDienst mit basisVersion → Konfliktkopie), ki (Hintergrund/Hochskalieren im Rechenraum),
                  generieren/fuellen (Cloudflare Workers AI, nur mit CLOUDFLARE_* – der einzige Weg nach draußen, nur auf Leifs Klick)
  src/atelier-bilder.ts E292: Bilder aus dem Internet fürs Atelier – Openverse (feste Adresse OPENVERSE_URL, ohne Schlüssel,
                  100/min · 1000/Tag): /api/atelier/internet/suche|vorschau/:id|holen; Bilder NUR über Openverses thumb-Endpunkt (nie
                  Adressen aus Antworten, redirect: error), Anfangsbytes geprüft, sandbox; holen → Atelier/bilder/internet/ + Lizenz-Notiz.
                  Nur Leifs Klick – kein Agenten-Werkzeug. Sticker: OpenMoji (vite.config.ts stickerPacks → dist/sticker/, nicht im PWA-Vorrat);
                  App: atelier/BildHinzufuegen.tsx (Knopf „＋ Bild“, Internet/Sticker/Datei, gleich freistellen + Frei transformieren)
  src/krypto/     E227 Hafen – Kryptowerk (eigener Container, gleicher Build: dist/kryptowerk.js, eigene SQLite unter /srv/dorf/krypto):
                  quellen.ts (PumpPortal-WS nur newToken/migration, DexScreener ≤ 60/min, RugCheck ≤ 1/2 s – gegen echte Schnittstellen geprüft),
                  kurve.ts (Bonding Curve K = 30·1,073e9, PumpSwap-Pool, Gebühren laut pump.fun/docs/fees), bewertung.ts (12 Prüfmodule,
                  Punkte, Risk-Gate – alles Code), einstellung.ts (Zod), motor.ts (Beobachtung, Paper-Ausführung mit Verzögerung/Slippage/
                  Fehlschlag, TP/SL/Trailing, Protokoll, Kennzahlen, Not-Aus), server.ts (Bearer KRYPTO_GEHEIMNIS).
                  E228: wallet.ts (je Bot eigenes Wallet, AES-256-GCM, Hauptschlüssel nur in krypto.env – nie im Log/LLM/Dorf),
                  ausfuehrung.ts (PumpPortal Local trade-local → nur signieren, wenn das Bot-Wallet zahlt → Leifs RPC), backtest.ts (dieselbe
                  Maschine über die Aufzeichnungen, nur Regel-Bots). Scharf schalten nur mit Passwort/TOTP + „SCHARF“ nach ≥ 24 h Paper.
                  E244: smart.ts (Smart Money über Helius: frühe Käufer, Ergebnisse, Smart-Wallets), quellen.ts Metadaten (nur IPFS) + DexScreener-Boosts.
                  E232: strom.ts – Echtzeit-Kurse per accountSubscribe auf Bonding-Curve-Konten (IDL-Layout, PDA ["bonding-curve", mint], nur
                  Quote SOL) über wss von KRYPTO_RPC_URL; gehaltene Tokens zuerst, ≤ 20 Abos, MB-Grenze je Tag, DexScreener bleibt für Volumen/Filter
  krypto/werft.ts E252: Bausteine – kurveFortschritt, sigmaProzent, Ausstiegsprofil je Position (positionen.profil_json: Variante,
                  Stopps nach Schwankung, Zeit-Stopp), Lern-Bot art bandit (Thompson Sampling, bandit_arme); Vorlagen KRYPTO_VORLAGEN in shared;
                  App: apps/web/src/hafen/werft.tsx (Formular-Teile, Werft-Tafel im Terminal)
  agenten/werkzeuge-hafen.ts E231: hafen_* für Agenten (werkzeuge: [hafen], Helfer-Fähigkeit hafen, Bürgermeister) – Flotte lesen, PAPER-Bots
                  anlegen/ändern/Status (Rückgängig), eigene Paper-Bots löschen (dorf_stand hafen_agentenbots), Backtest (Regeln), Not-Aus (Meldung,
                  Rückgängig = aufheben); nie scharf/auszahlen/Wallet/Leifs Bots löschen/Live ändern
  krypto/dex*.ts  E276–E278 Markt dex (nur Paper): dex.ts (DexMarkt: DexScreener + GeckoTerminal, Solana-Pools, Kurse jede Minute → dex_kurse/
                  dex_tokens; DexWiedergabe für den Backtest), dexstrategie.ts (Filter, Sortierung, Gebühren – PumpSwap/Raydium AMM belegt, sonst
                  DEX_GEBUEHR_ANNAHME 1 %), dexwerk.ts (Ein-/Ausstiege full/split/runner, Paper in USD → SOL, Turnier-Brief → LLM, Gruppe turnier ≤ 50,
                  nie scharf); xbuzz.ts (E277: X-API Counts, nur X_BEARER_TOKEN aus krypto.env, Tagesdeckel, ohne Schlüssel = unbekannt = Cash);
                  backtest-worker.ts (E276: Backtests in worker_threads, Hauptprozess bleibt frei); E290 Turnier-Regeln in dexwerk.ts (Pflicht/Last Call,
                  Crowd-Cap mit Gruppen-Einstellung `stand` gruppe:<g>, Glocke, Runden-Bilanz) + dexHarteSperre in dexstrategie.ts
  krypto/muster/  E235: merkmale.ts (27 Merkmale aus Strom-Ticks, label), gbdt.ts (Gradient Boosting), rl.ts (Q-Agent, Zeitraffer), training.ts
                  (Zeit-Split, Aktiv-Regel mit Token-Bootstrap; E236: 9 Modelle je Schlüssel, signale.ts musterSignale; E241 Archiv muster_archiv, Vergleich auf denselben Testdaten; E243 Ertrags-Modell + ertragLabel, RL lernt nur den Ausstieg; E246 Einstiegs-Regel gelernt: rlEinstiegWaehlen; E247 Einsatz-Staffel rlEinsatz), dienst.ts (Training alle 5 h, muster_modelle, GET/POST /muster) – nur Code, keine Abhängigkeit
  src/krypto-dorf.ts E227: /api/krypto/* (Durchreiche), /intern/krypto/bewerten (LLM für Prompt-Bots, nur JSON, ≤ 0,50 $ je Bot/Tag, Auslöser
                  krypto – nicht im Tagesbudget), Telegram /notaus; App: apps/web/src/hafen/ (Flotte, Terminal „Kielwasser“ /hafen/<id>)
  src/paketwerk.ts E230: /api/paketwerk* → Runner im Container paketwerk (gleiches Image wie der Rechenraum, RECHENRAUM_MODUS=paketwerk,
                  NUR /konsole/*, Internet über paketnetz, schreibt nur /pakete = /srv/dorf/rechenraum-pakete, pip --user); Rechenraum hängt
                  /pakete nur lesend ein (PYTHONUSERBASE). Nur Leifs Klick (App /paketwerk) – Agenten schlagen Befehle vor (Link /paketwerk?befehl=…)
  agenten/renderer.ts E275: Klient für den Renderer-Container (web_rendern in werkzeuge-extra.ts, nur mit web; apps/browser/src/rendern.ts +
                  netzsperre.ts: nur öffentliche Adressen nach DNS-Auflösung, nur GET, kein Moodle-Zugang; RENDER_GEHEIMNIS legt dorf deploy an)
  src/schach/     E279–E281 Schachhaus: dienst.ts (Partien → PGN in Schachhaus/partien/ + Kennzahlen, Fehlerkatalog, Rätsel: eigene
                  `eigen_<n>` + Lichess-Import (zstd-Strom, CC0, ≤ 400 000), SM-2 in schach_stand, Rätsel-Elo, Masters-Explorer/Tablebase mit
                  schach_cache, Maia über den Rechenraum), engine.ts (Stockfish-Kindprozess ≤ Tiefe 20/5 s), repertoire.ts, routen.ts (/api/schach/*);
                  Fakten (Urteil, Motiv, Tipps, Drohungen, Genauigkeit, PGN, UCI-Klient, E288 Spielbericht bericht.ts) in packages/shared/src/schach/ – das Modell erfindet
                  keine Züge; Werkzeuge schach_* (agenten/werkzeuge-schach.ts, leine-schach.ts) nur mit werkzeuge: [schach] + Bürgermeister;
                  App apps/web/src/schach/ (/schach, Bericht.tsx = Spielbericht nach Spielende und im Reiter Partien, lazy: Stockfish-WASM im Worker, chessground – Maße bei pointerdown neu messen);
                  Rechenraum /schach/maia (runner.py: lc0 + Maia 1100–1900, Zug nach Policy gezogen, ≤ 2 Prozesse)
  src/ablage.ts   E258 Zwischenablage: dorf_stand 'zwischenablage' (≤ 50, Live), Datei/Ordner/Chat (gespiegelt)/Text; pfadePruefen –
                  Anhängen bleibt ein Vault-Pfad (JSON anhaenge an Chat-Nachricht, Aktion starten, Schreibtisch)
  src/reader.ts   E259 Reader: /api/reader/info|aendern, dokumentAendern (PDF/Word → Rechenraum dorfwerk.py pdf_aendern/docx_aendern mit
                  PyMuPDF/python-docx; Text direkt), Archiv <Gebäude>/archiv/aenderungen/, basisVersion, Rückgängig datei_ersetzt;
                  E272: Anmerkungen mit `id` (PDF-Schlüssel NM), Op `entfernen`; Leifs Speichern derselben Datei binnen 15 min
                  (BUENDEL_MS) = ein Archiv + ein Rückgängig-Eintrag (rueckgaengig.nachziehen). App: Stift nur Pencil/Maus (Finger
                  verschiebt, Schalter „Finger schreibt“), Verlauf ↶/↷ + Radierer, automatisch speichern ohne Neuladen (PdfReader.tsx)
  src/bibliothekar.ts E260: Sortieren nur bei Neuem (sortierenVorStart als Automatik-vorStart), Zeile für die Morgenzeitung; Werkzeuge
                  stelle_aendern (nur Bibliothekar-Chat, nur seine Datei) und bibliothek_verschieben (Sperrliste VOM_CODE_VERWALTET in
                  leine.ts, ≤ 20/Lauf, Links nachziehen über vault/links.ts, Protokoll Bibliothek/sortieren/) in werkzeuge.ts
  src/apps/       E262: fremde Apps über MCP – dienst.ts (AppDienst: Einstellungen in dorf_stand, MCP-Client mit SDK, Werkzeuge
                  app_<app>__<werkzeug> geprüft/gekappt, fuerLauf, app_taten), oauth.ts (OAuth 2.1 PKCE/DCR, Stand in app_geheimnisse,
                  Migration 29), routen.ts (/api/apps*, Rückleitung ohne Sitzung über state); Werkzeuge in werkzeuge.ts (appAufruf: Notschalter,
                  Schreiben direkt/freigabe/nie, Hülle, Log), Sichtbarkeit nur mit werkzeuge: [app:x] oder Bürgermeister-Schalter
  src/wartet.ts   E265: GET /api/wartet – Freigaben, Rückfragen, ungelesene/fehlgeschlagene Ergebnisse (chats.gelesen, E264), fällige To-dos,
                  offene Wochenreview; nur zusammengesucht, keine eigene Datenhaltung
  src/vorlagen.ts E266: Auftrags-Vorlagen (GET/PUT /api/vorlagen, dorf_stand, ≤ 50, {Platzhalter}) + Vorschläge aus Leifs Schreibtisch-Aufträgen
                  (vorlagenVorschlaege in shared/eingang.ts; dort auch eingangEinordnen – rät To-do/Termin/Notiz/Auftrag ohne KI)
  src/wochenreview.ts E267: Stand der geführten Wochenreview je Planungswoche (GET/PUT /api/wochenreview, dorf_stand; sonntags = kommende Woche)
  src/nutzung.ts  E267: Nutzungszähler je Tag (Tabelle nutzung, Migration 30; POST/GET /api/nutzung, Löschen nach 400 Tagen) + Ausblenden
                  (GET/PUT /api/ausgeblendet: Gebäude/Reiter nur in der Ansicht – nie im 3D-Dorf, nie für Agenten)
  src/tastenkuerzel.ts E261: GET/PUT /api/tastenkuerzel (nur Abweichungen vom Standard, Zod mit kuerzelPruefen aus shared/tasten.ts, Live)
  src/aussehen.ts E224: Aussehen der App (GET/PUT /api/aussehen, Zod, dorf_stand, Live) – Typen/Vorlagen in packages/shared/src/aussehen.ts,
                  Anwenden in apps/web/src/aussehen.ts (CSS-Variablen + data-Attribute an <html>; stil.css: keine festen Farben mehr, color-mix für Tönungen)
  src/schriftprobe.ts E216: Leifs Schriftprobe (Atelier/schriftprobe.json, GET/PUT /api/atelier/schriftprobe, Zod-Grenzen) – handschrift_schreiben
                  schreibt damit in seiner Hand (Standard, wenn vorhanden; stil eigene/einheitlich/ki); Seite /schriftprobe (seiten/Schriftprobe.tsx)
  src/coding.ts   E191 Codehaus: Zugang zu VS Code auf code.<domain> (Einmal-Karte → Cookie dorf_coding, nur Hash, an die Sitzung
                  gebunden), /api/coding (Projekte vom Runner), /api/coding/oeffnen|eintritt; forward_auth-Prüfung in intern.ts
  src/coding-editor.ts E197 Editor im Codehaus: /api/coding/editor/* (Baum, Datei mit basisVersion/409, neu, umbenennen, löschen, hochladen,
                  roh nur als Download, Schnell-/Volltextsuche, Git mit festen Befehlen) + WebSocket /api/coding/terminal – nur Sitzung + Origin,
                  Pfadprüfung, dann Durchreiche an den Runner im Coding-Container; Abmelden kappt die Terminals der Sitzung
  src/todos.ts    To-do-Brett (E65): eine Datei je To-do in Marktplatz/todos/, Version/409, Löschen = Papierkorb, wiederholen (E92), Teilschritte (E119, KI-Vorschlag todo-schritte.ts); App, Telegram /todo, todo_* für alle Agenten
  src/schreibtisch.ts  Aufgaben = Notizen in Rathaus/schreibtisch/ (DB führt Status, Frontmatter spiegelt ihn); App/Telegram starten
                       den Bürgermeister sofort, Notizen aus Obsidian/von Agenten werden nur aufgenommen
  src/telegram/   eigener Bot ohne Bibliothek (fetch, Long Polling): nur EIN gekoppelter Chat, signierte Knöpfe (HMAC) über
                  freigaben.entscheiden, Meldungen schaltbar in 00_Stadtordnung/telegram.md, Weitergeleitetes = Fremdinhalt
  src/uni/        Etappe 3 (E41/E44): JKU sperrt den Moodle-App-Zugang → Termine aus Leifs Google-Kalendern („Moodle-Fristen
                  (automatisch)“ aus seinem Apps-Skript + „JKU Pflicht“; ical.ts mit RRULE, alle 3 h),
                  Fächer/Abgaben = Leifs Ordner unter Uni/faecher/ (abgleich.ts: faecher(), abgaben(), fachAnlegen()).
                  Der App-Weg (moodle.ts, appAbgleichen) bleibt im Code, falls die JKU ihn freischaltet.
                  text.ts: Moodle-HTML → Markdown, Fristen in Linzer Zeit; noten.ts (E98): Uni/noten.md, ECTS-gewichteter Schnitt
  src/post/       Etappe 4: google-oauth.ts (PKCE, Refresh-Token), gmail.ts (REST: profile/list/history/get/drafts – nie senden),
                  postbote.ts (Abruf alle 10 min, Einordnung ohne Werkzeuge, Post/eingang/JJJJ-MM-TT.md, keine Mailtexte)
  src/kalender.ts      Hauptkalender (geheime iCal-Adresse) – nur lesen, nie speichern
  src/kalender-google.ts E75: Marktplatz-Kalender über die Google Calendar API (Leif schreibt per App/Telegram/Cardputer, nie Einladungen;
                       Agenten tragen in Leifs eigenen Kalender direkt ein – termin_*, E185, mit „Rückgängig“; mit Gästen per Freigabe); lernplan (E96)
  src/edgar.ts         E309/E310 Edgar (eigenes Programm am PC, nur über die Geräte-API): Rathaus/edgar/memory.md (Edgar pflegt,
                       GET /api/geraet/edgar/dateien, POST …/memory mit basisVersion) + personality.md (nur Leif); Weg-Modus (dorf_stand
                       edgar_post: weg, Telegram-Post mit Quittung, Anträge für seine Hände 10 min, genau einmal, ≤ 30 Meldungen/h).
                       Telegram: /edgar, Antwort auf Edgars Nachricht (telegram_verlauf 'edgar'), Knöpfe ea:<nonce>:j|n:<HMAC>, Schalter edgar.
                       Der Browser-Edgar (E296: /edge, Werkzeuge zeigen/rathaus_auftrag/edgar_merken) ist seit E309 weg
                       E311 (in geraete.ts): GET /api/geraet/edgar/hinweise (Termin ≤ 10 min, Frist heute, Freigaben, Post mit
                       antwortNoetig, Bürgermeister-Chats aus ?chats=; zustandslos, Schlüssel je Hinweis), /api/geraet/vault/suche|datei
                       (nur Text, ≤ 20 000 Zeichen, fremd-Merker)
  src/kirchturm.ts     E74: Wecker/Timer/Pomodoro/Stoppuhr auf dem Server (Takt 1 s), Klingeln = Live-Ereignis; Glocke nur im Programm
  src/saxo.ts          E73: Saxo OpenAPI nur lesen (Code-Flow, Refresh-Token-Rotation in dorf_stand, nur 4 GET-Pfade); E222 Tagesstände + bewegung(tag), depot_* für Agenten
  src/uni/todo-bruecke.ts E71: Uni-Fristen → To-dos, Abhaken in beide Richtungen (uni_todos); Teilschritte aus Vorlage (E130)
  src/uni/lernziele.ts   E137: Lernziel je Fach pro Woche (Uni/lernziele.md) gegen Fokuszeit ab Montag
  src/karten.ts        E87: Karteikarten (Uni/faecher/<Fach>/karten.md, „Frage :: Antwort“ / „### Frage“), SM-2-Stand in karten_stand
  src/gewohnheiten.ts  E89: Gewohnheiten (Marktplatz/gewohnheiten.md) + Häkchen in gewohnheit_log, Serien; Heute, Telegram, Wochenrückblick
  src/wochenziele.ts   E91: Wochenziele = Obsidian-Checkliste Rathaus/wochenziele/JJJJ-KWnn.md (max. 7); Heute, /ziel, Zeitung, Rückblick
  src/todo-erinnerungen.ts E94: To-do mit erinnerung (Ortszeit) läutet im Kirchturm + Telegram (Erledigt/+1 h/Morgen), alle 30 s, genau einmal
  src/notizen.ts       E95: schnelle Notizen → Rathaus/notizen/JJJJ-MM-TT.md („- HH:MM Text“), /notiz, Palette „notiz …“
  src/zeit.ts          Kalendertage in Wien (tagIn, tagPlus, tagVonJetzt) – nie „jetzt ± 24 h“ für Tage (E111)
  src/statistik.ts     E93: Statistik je Tag (erledigte To-dos, Fokus, Gewohnheiten) aus vorhandenen Daten – Rathaus → Statistik
  src/tagesplan.ts     E84: Tag planen (To-dos nach Dringlichkeit in freie Kalenderlücken, ohne KI)
  src/wochenrueckblick.ts E80: sonntags 18:30 Rathaus/wochenrueckblick/JJJJ-KWnn.md (Fakten + KI-Vorschläge)
  src/wetter.ts        Wetter für Leifs Wohnort Konstanz (WETTER_ORT/WETTER_URL) von Open-Meteo (E59): bei Bedarf, 30 min Zwischenspeicher
  src/morgenzeitung.ts 06:30 Linz: Fakten vom Code + KI-Einleitung → Rathaus/morgenzeitung/, Rathaus-Reiter, Telegram
  src/aufwachen.ts     Bürgermeister wacht zu zufälligen Zeiten auf (alle 3–7 h, 24/7, E56/E181; Termin in dorf_stand): Code prüft ohne KI; Reihenfolge
                       (E192): fällige eigene To-dos → neue Anlässe (Lagebericht) → Rundgang mit 1–3 Katalog-Aktivitäten; ohne Anlass kein KI-Lauf;
                       Tagesbudget; Nachtruhe 22–7 (istNacht, telegram/bot.ts nachtNachholen)
  src/rundgang.ts      E192/E200: Aktivitäten-Katalog (40; 22 davon in rundgang-aktivitaeten.ts) mit Fakten-Sammlern ohne KI (schon
                       Erledigtes zählt nicht als Anlass), Auswahl nach Fälligkeit/Restbudget/Nacht (dorf_stand), 00_Stadtordnung/rundgang.md
                       (Zod, an/ab, Häufigkeit, kosten_usd je Gewicht), Protokoll Rathaus/rundgang/ mit echten Kosten, „Für Leif“ → Morgenzeitung
  src/intern.ts   interner Port 3001 (nur Docker-Netz): Werkzeugaufrufe der Werkstatt per Lauf-Token
  src/geraete.ts  E182: Geräte koppeln (6-stelliger Code, 5 min, einmalig) + Geräte-API /api/geraet/* für den Cardputer (Vertrag
                  apps/cardputer/API.md): NUR Bearer-Schlüssel (sha256 in DB), kein Cookie/Origin; ruft nur vorhandene Dienste
  src/idempotenz.ts  E124/E182: gleiche Vorgangs-ID → gespeicherte Antwort (x-dorf-id der App, X-Vorgang der Geräte); E303: eine Wiederholung
                     während des ersten Versuchs wartet auf dessen Ergebnis
  src/live.ts     WebSocket-Hub: Ereignisse an alle Geräte
  src/dorfplan.ts Etappe 5: Layout des Dorfs (DB, Version, 409 bei Konflikt, neue Gebäude automatisch platzieren) + Status (Rauch/Baustelle/Brief/Frist/Figuren)
  src/cli.ts      Verwaltung (passwort, totp-aus, sitzungen-beenden, db-sichern, vault-ergaenzen)
apps/web        React + Vite, eigener Mini-Router (src/router.ts), TanStack Query, PWA (vite-plugin-pwa)
  src/programm/edgar.ts E309: Knopf „Edgar“ (komponenten/EdgeKnopf.tsx, nur am PC → Befehl edge.fenster): im Programm startet er
                  Edgar.exe, sonst Einstellungen → Edgar & Geräte (Download aus /api/programme → edgar)
  src/komponenten/Markdown.tsx E294: KaTeX (remark-math/rehype-katex) für $…$/$$…$$, vorher matheVorbereiten (packages/shared/src/mathe.ts: \( \[ → $, Geld-$ geschützt, Code unberührt)
  src/komponenten/Diktat.tsx E289: DiktierKnopf (MediaRecorder → WAV 16 kHz mono → POST /api/sprache, Server: spracheErkennen in geraete.ts), Text nur ins Feld
  src/komponenten/EingangFeld.tsx E266: EIN Eingabefeld (Taste E/➕ → Eingang.tsx, Programm-Schnelleingabe), rät per eingangEinordnen, Vorlagen
  src/nutzung.ts  E267: Zähler im Browser bündeln (minütlich/beim Verstecken), useAusgeblendet (Seitenleiste, Dorfplatz, Palette, Reiter)
  src/seiten/Wartet.tsx E265 „Wartet auf dich“; seiten/WochePlanen.tsx mit gefuehrt (/wochenreview, E267)
  src/tabs/       E257 Fenster: tabs.ts (Zustand je Gerät, Keep-alive der 6 zuletzt benutzten, TabKontext → useOrt je Tab), TabLeiste.tsx
  src/ablage/     E258 Zwischenablage: Knopf, Panel, „Aus Ablage“, Ziehen (text/x-dorf-ablage), Chips
  src/reader/     E259/E260: Reader.tsx (/lesen, lazy), PdfReader.tsx (pdf.js + Textebene, Überlagerung offener Änderungen),
                  AuswahlLeiste.tsx (Leiste an jeder Textauswahl, EingabeDialog), Bibliothekar.tsx (Fenster, global über BibliothekarWirt)
  src/befehle/    E261 Tastenkürzel: befehle.ts (Register, ausfuehren, Belegung Server/Gerät), kuerzel.ts (Ereignis → „Mod+K“, „Maus4“),
                  Waechter.tsx (EIN Handler für Tasten/Maustasten/Rad + Hilfe „?“), TastenEinstellungen.tsx; Bereichs-Befehle gehen als
                  Ereignis dorf:befehl an die sichtbare Seite (data-bereich="reader|chat|atelier")
  src/apple/      E240 zweite Oberfläche „Apple“ (html[data-design=apple], Einstellungen → Aussehen → Oberfläche): tokens.css (--a-* hell/dunkel),
                  basis.css (allgemeine Bausteine, :where(…) – ersetzt nur gleich spezifische stil.css-Regeln), seiten-tag/-wissen/finanzen/werkzeuge.css
                  je Bereich, Schale.tsx (Handy Tab-Leiste + „Mehr“-Sheet, Desktop Seitenleiste, Glas-Kopfleiste), Sheet.tsx, design.ts (useDesign),
                  Ikon.tsx/symbole.tsx (eigene Symbole statt SF Symbols; <Ikon e="📅"/> = Emoji im Dorf, Symbol in Apple; IkonText). stil.css bleibt Dorf.
  src/dorf/       Etappe 5: 3D-Dorf (three.js, nur hier nachgeladen; E52–E55)
    szene.ts        DorfSzene: Kamera (OrbitControls), Licht/Schatten, Klicks, Statusanzeigen, Autos, Bau-Hilfen, Testhilfen (window.__dorf)
    modelle.ts      alle Gebäude-/Deko-Modelle aus Grundformen; FELD = 1,25, Grundstück = 4×4 Felder
    bausatz.ts      Teile je Material zu einem Mesh zusammenfassen (Leistung), Materialien/Formen-Zwischenspeicher
    gelaende.ts     Hügel, Seen, Wald (instanziert), Straßen/Wasser-Felder mit Markierung, Zebrastreifen, Uferkante
    figuren.ts      Agenten + Bürgermeister, Wege über Straßen (wege.ts, A*), Blasen (nachts schläft er: Zz)
    wetter.ts       Regen/Schnee/Trübung/Blitze nach dem Server-Wetter (?wetter=regen); jahreszeit.ts Laub/Schnee (?jahreszeit=winter)
    tag.ts          E131: Tafel am Marktplatz (To-dos heute, CanvasTexture) + Fokus-Licht am Kirchturm (?tafel=2/5, ?fokus=1)
    bluete.ts       E112: Blüte sichtbar – Blumen (instanziert), Wiesentönung, Fensterlicht, Fahne am Rathaus, Feuerwerk (?bluete=praechtig, ?fahne, ?feuerwerk)
    stil/           E270 Dorf-Stile (nur Aussehen): typ.ts (DorfStil: Gebäude, Deko, Figuren, Fahrzeuge, Gelände, Himmel, Umland + Anker),
                    teile.ts (Bausteine inkl. Leben: flamme, wehend, drehend, pendelnd, wippend, kreisend, pendler, kleintier),
                    index.ts (stil(), stilAktivieren – je Stil eine Datei, nachgeladen; ?stil=<id>), klassisch.ts + 13 weitere.
                    Pflicht je Stil: Mesh-Namen dach/dach2, Fenster über glas(), Kirchturm mit turmUhr + anker.turm, anker.fahne/tafel.
                    Bausatz.lebendig() = bewegliches Teil (Szene tickt es; ohne Animation Ruhelage); Bewohner = Kulisse in figuren.ts
    bauen.ts        Bau-Modus: Gesten → Layout (Prüfung wie Server: layoutPruefen aus packages/shared)
    DorfAnsicht.tsx Seite: Szene, Knöpfe, Gebäude-Menü (GebaeudeInhalt), Figurenkarte, Bau-Leiste, Speichern mit basisVersion
  src/codeeditor/ E197: Editor im Codehaus (/codehaus/editor, nur dort geladen; Build nach assets/editor/, nicht im PWA-Vorrat)
    monaco.ts       Monaco aus dem eigenen Build (Worker über ?worker, Themen dorf-hell/dorf-dunkel, TS nur Syntaxprüfung)
    CodeEditor.tsx  Seite: Reiter, Speichern (Strg+S, basisVersion → Konflikt-Leiste), Diff-Editor, Schnellsuche (Strg+P), Handy-Bereiche;
                    Testhilfe window.__editor
    Leisten.tsx     Dateibaum, Volltextsuche, Git-Leiste, Coding-Agent (Aktion Codehaus/programmieren, ChatSeite eingebettet), Rückfrage-Fenster
    TerminalFeld.tsx xterm.js ↔ WebSocket /api/coding/terminal
  src/seiten/VsCodeSeite.tsx E205: /codehaus/vscode – das echte VS Code (code.<domain>, eigener Ursprung) im iframe: src = Einmal-Adresse
                  (/api/coding/oeffnen?json=1), sandbox ohne allow-top-navigation, keine postMessage-Brücke; daneben
                  komponenten/Erweiterungen.tsx (Open VSX: suchen, installieren, entfernen, VSIX)
  src/codehaus/vscodeWirt.tsx E317: EIN VS-Code-Rahmen für die ganze App (VsCodeWirt ganz oben in App.tsx, fixed über dem sichtbaren
                  VsCodePlatz der Seite; sonst unsichtbar + inert, nie umgehängt – sonst lädt er neu und VS Code beendet den
                  Erweiterungs-Host); Store useVsCode/vscodeOeffnen/vscodeBeenden; E205-Regeln (sandbox, Einmal-Adresse) gelten weiter
  src/atelier/    E198: Bildeditor (/atelier, nur dort geladen, eigenes atelier.css) – Canvas 2D ohne Bibliothek
    kern.ts         Dokument: Ebenen (je eine Leinwand), Auswahl-Maske, Verlauf (Schnappschüsse, unveränderte Ebenen geteilt),
                    Bildgröße/Arbeitsfläche/Zuschneiden/Drehen, Projekt .atelier (ZIP ohne Kompression, projekt.ts)
    buehne.ts       Ansicht (Zoom, Verschieben), Zeiger (Maus, Stift mit Druck, zwei Finger), alle Werkzeuge, Transformieren, Hilfslinien
    filter.ts       reine Pixel-Funktionen (Anpassungen, Weichzeichnen, Schärfen, Rauschen, Zauberstab-Flutung)
    Atelier.tsx     Oberfläche: Menüs, Optionen, Fenster, Tastenkürzel, Dateien, KI; Testhilfe window.__atelier; teile.tsx Bausteine
apps/werkstatt  eigener Container: unverändertes claude-CLI (Version im Dockerfile gepinnt) + Runner (HTTP, startet
                claude, streamt stream-json) + stdio-MCP-Server "dorf" (reicht Werkzeugaufrufe an intern.ts weiter).
                Baut die claude-Argumente SELBST (auftrag.ts): nur Read/Glob/Grep (+Web wenn erlaubt), kein Bash/Edit/Write,
                --strict-mcp-config, --setting-sources user, kein --bare (bare liest kein Abo-Token).
                E197, nur Profil coding: editor.ts (/editor/* – Dateien strikt unter /arbeit/<projekt>, Symlinks nie verfolgt, O_NOFOLLOW wie
                vault/pfade.ts; Text ≤ 2 MB, Hochladen ≤ 20 MB, Löschen = /arbeit/.papierkorb; rg und git nur mit festen Argumentlisten) und
                terminal.ts (/terminal – Shell am PTY über einen Python-Helfer aus der Standardbibliothek, kein natives Node-Modul, höchstens 8).
                E205, nur Profil coding: erweiterungen.ts (/erweiterungen* – openvscode-server mit festen Argumenten: --list-extensions,
                --install-extension <id|vsix> --force, --uninstall-extension; Kennung streng geprüft – nie Option/Adresse und nie mit Endung .vsix
                (die läse VS Code als Datei im Arbeitsordner), Aufruf in leerem cwd; Schreibendes nacheinander, Warten ≤ 60 s; OPENVSCODE_BIN).
apps/rechenraum eigener Container: pdflatex (texlive), Python (numpy/sympy/scipy/matplotlib), poppler; runner.py nur
                Standardbibliothek. Internes Netz ohne Internet, kein Vault, Arbeitsordner pro Chat, 120 s pro Befehl.
                Image-Kennung = Hash(Dockerfile+runner.py), wird nur ausgeliefert, wenn der Server es nicht hat.
                /bild (E198): Bildbearbeitung für Atelier und bild_bearbeiten – Pillow-Schritte, „Hintergrund entfernen“ (E292: IS-Net
                isnet-general-use, 176 MB, ~870 MB Speicher, Grenze TON_SPEICHER; Rückfall u2netp) und
                „Hochskalieren“ (Real-ESRGAN general-x4v3) über onnxruntime, Modelle mit Prüfsumme im Image (/opt/bild); eigener
                Kindprozess wie /umwandeln, belegt beide Umwandlungs-Plätze (Speicher, Messwerte in runner.py).
                /umwandeln (E190): fremde Dateien → Text/Bilder in eigenem Kindprozess (420 s, 1024 MB Adressraum – kleiner geht nicht, Messwerte in runner.py; Zip-Bomben-Grenzen); dazu ffmpeg,
                whisper.cpp (base-q5_1, im Image), tesseract deu+eng, rsvg, heif-convert, catdoc, xlrd, olefile; python-docx/openpyxl/python-pptx/odfpy.
                E273: Sprache schreibt zuerst Parakeet TDT v3 int8 ab (sprache.py über sherpa-onnx, eigener Prozess, Silero-VAD schneidet an
                Pausen ≤ 30 s, /opt/parakeet mit Prüfsummen, CC-BY-4.0); Ton-Umwandlungen bekommen TON_SPEICHER (2048 MB Adressraum)
                und belegen beide Plätze; Rückfall whisper bei fehlendem Modell/Absturz/leer trotz Ton, Notbremse TRANSKRIPTION=whisper.
                /werkzeug (E199): dorfwerk.py mit JSON-Auftrag statt Shell (PDF mit pypdf/Ghostscript, Graphviz, segno, genanki, DuckDB/pandas),
                einzeln, 120 s, Adressraum 1536 MB (DuckDB reserviert ~1,3 GB, belegt ~80 MB); pip-Pakete mit Prüfsumme; Image-Kennung inkl. dorfwerk.py, handschrift.py, handformel.py, handbewegung.py, hershey/glyphen.json.
                handschrift.py (E212): Graves-Handschriftmodell nur mit NumPy (eigener Leser für model.pt aus /opt/handschrift, keine
                fremden Pickle-Funktionen), Zeilen bewerten/neu erzeugen, Wort für Wort verzerren, Umlaut-Punkte, Durchstreichen → SVG/PNG/PDF.
                handformel.py (E213): Formelsatz von Hand ($…$/LaTeX-Teilmenge oder 3x + 5 = 20 | -5; Brüche, Wurzeln, ∑∫lim, Tabellen
                aus Markdown, Rechenwege am „=“ ausgerichtet) mit Hershey-Einstrichzeichen (hershey/glyphen.json, Danksagung Pflicht).
                handbewegung.py (E217): jeder Strich wird mit einem Bewegungsmodell neu GESCHRIEBEN (Sigma-Lognormal: überlappende
                Stiftbewegungen, Spitzen nur an Umkehrpunkten, Punkte in gleichen Zeitabständen → Strichbreite), eigene Skelette für
                Kleinbuchstaben in Schreibreihenfolge mit Formvarianten, Klammern/Komma/Punkt/≥ wie von Hand, teilweise verbunden
                (unten heraus, schräg hinauf in e i j m n p r u – nie in runde Buchstaben, keine Minimen-Ketten). Echte Striche aus der
                Schriftprobe (Klasse Echt) und Linien aus Hand.linie() (Tabellen, Bruchstriche) bleiben unberührt.
apps/browser    Moodle-Browser (E57): Chromium über playwright-core + Runner (HTTP, Bearer-Geheimnis). leine.ts = DIE Regeln
                (nur Domains aus BROWSER_HOSTS, GET ja außer sesskey/Abmelden, POST nur Anmeldeformular als Seiten-
                navigation oder lesende Moodle-Ajax-Funktionen), browser.ts = Sitzung je Lauf, nummerierte Links,
                automatische Anmeldung (SSO-Knopf + Formular, ein-/zweistufig), Download mit geprüften Weiterleitungen.
                Zugangsdaten nur in /srv/dorf/browser.env (als Datei eingebunden, nicht env_file). Compose-Profil „browser“.
                Tests: leine (pnpm test), gegen nachgebautes Moodle mit Chromium (pnpm --filter @dorf/browser e2e).
apps/programm  Etappe 6 (E66): Tauri-v2-Hülle für Mac/Windows. src-tauri/src/lib.rs (Fenster, Leiste, Schnelleingabe,
                Autostart, Updater, Befehle melden/zaehler_setzen/schnell_schliessen/glocke/glocke_stopp/edge_fenster – zur Laufzeit NUR für den
                Ursprung der Dorf-Adresse freigegeben), adresse.rs (https-Prüfung, Tests), edge.rs (E296: Edge unter den Monitoren finden, Tests),
                einrichten/ (lokale Einrichtungsseite).
                E309: ZWEI Programme aus dieser Crate – „Agentendorf“ (tauri.conf.json) und „Edgar“ (tauri.edgar.conf.json: Kennung
                app.agentendorf.edgar, icons-edgar/; Bau mit `--config tauri.edgar.conf.json` bzw. TAURI_CONFIG). geschwister.rs: Modus
                nur aus der Kennung, programm.txt je Programm, das andere starten (ohne Argumente), Umzug der Edgar-Daten beim ersten
                Start. Edgar-Kern, Not-Aus, Hände nur im Modus Edgar; edge_fenster im Dorf startet nur Edgar.exe. Updates je Programm
                (update_adresse: programme/latest.json bzw. programme/edgar/latest.json).
                E310 Weg-Modus: edgar/weg.rs (Abgleich memory.md ↔ lokales Gedächtnis – bei Konflikt gilt der Vault, Edgars Fassung in
                gedaechtnis.konflikt.md; personality.md nur lesen; Leerlauf GetLastInputInfo bzw. EDGAR_LEERLAUF_MS; Post lesen),
                Edgar::weg_schleife (Faden: Post alle 5 s weg / 30 s da, Abgleich alle 10 min), Befehl edgar_weg (Knopf „Ich gehe“).
                Telegram schickt nur das Dorf – das Programm kennt kein Bot-Token.
                E311: edgar/hinweise.rs (Hinweise genau einmal: hinweise-gesehen.json; Bürgermeister-Aufträge: auftraege.json, vom MCP-
                Prozess gemerkt; Ergebnisse gehen in der Hülle mit Leifs nächster Nachricht an Edgar), edgar/sprache.rs (cpal NUR unter
                Windows, eigener Faden, ≤ 55 s, WAV 16 kHz → Dorf::sprache), Werkzeuge vault_suchen/vault_lesen (nur lesen),
                Kürzel HOLEN_KUERZEL (Zwischenablage NUR hier über arboard – nie ein Werkzeug dafür) und SPRECHEN_KUERZEL in lib.rs.
                E312: edgar/griffe.rs (direkte Griffe OHNE Erlaubnis: pc_medien, pc_lautstaerke, pc_oeffnen – adresse_pruefen, ≤ 5/min –,
                pc_fenster_holen; Not-Aus-Ruhe 60 s; fremde Titel nur in huelle(); probe() = PC-Probe, Befehl edgar_pc_probe), edgar/win.rs
                (nur cfg(windows): Mediensitzung, Core Audio, Fenster – übersetzt, NIE ausgeführt), pc_folge in haende.rs (tat() ohne Foto,
                ein Foto am Ende). Lage-Block: die CLI friert den Systemprompt beim ersten Zug ein → Zeit, Bühne, „unterwegs“, geändertes
                Gedächtnis und nach einem Update die Regeln (sitzung.json: regeln = FNV-1a über SYSTEM) stehen als <lage> vor der Nachricht;
                system_schreiben nur Beständiges. Modell fest `opus` (kopf::MODELL). Windows-Typprüfung des ganzen Crates:
                `cargo check --target x86_64-pc-windows-gnu --lib` (braucht gcc-mingw-w64-x86-64).
                E313 Widgets: edgar/widgets.rs (Ablage <Konfig>/edgar/widgets/<name>.html + .json, ≤ 40 je 60 000 Zeichen; Kaefig =
                Stand der Selbstprüfung + Einmal-Karten; ausliefern(); Bruecke::tun = DIE Stelle für Widget-Rechte), src-tauri/widget/
                (basis.css, laufzeit.js = window.edgar, musik.html, mixer.html, probe.html, anleitung.md fürs Modell, riegel.txt = CSP
                des Widget-Dokuments, OHNE Zeilenende – der e2e-Nachbau liest dieselben Dateien). Regeln für den Käfig: Protokoll
                `edgar-widget`, Rechner IMMER `kaefig`, NIE `localhost` (unter Windows gälte das Dokument für Tauri sonst als lokale
                Seite und dürfte Befehle rufen); `sandbox allow-scripts` im Antwortkopf UND am Rahmen; Dokument nur gegen Einmal-Karte
                (15 s) und nur an das Fenster „edgar“; vor der Probe und bei offenem Käfig wird kein Widget ausgeliefert; Protokoll
                `edgar-kanarie`/Befehl edgar_kanarie = jeder Treffer ist ein Ausbruch; capabilities/edgar.json nie mit `remote`;
                frame-src in tauri.conf.json nur die zwei Käfig-Adressen. Über die Brücke nie: PC-Erlaubnis, Klicken/Tippen, Foto,
                Zwischenablage, Dateien, Kopplung, Post, Freigaben. Edgars Fenster navigiert nie (on_navigation: nur edgar_seite +
                kaefig_adresse, kein Browser-Start; Links über Befehl edgar_link, nur https). Karte im Verlauf = {art: widget, name,
                titel} ohne HTML; `karte_wieder` (mod.rs) für „nochmal“ aus dem Verlauf/Regal. Karte `bild` = neuestes Foto + Stelle
                als Anteile (haende::bild_karte). Selbsttest: Käfig dicht, echtes Widget über die Brücke, Gegenprobe /kontrolle.
                E314 Sofort-Spur und Griffbrett: edgar/sofort.rs (`erkennen` = Leifs GANZE Nachricht ist ein eindeutiger Kurzbefehl →
                `Tat`, im Zweifel None/AnEdgar; `ausfuehren` = DIE Stelle für Sofort-Taten: nur Griffe ohne Erlaubnis (Musik,
                Lautstärke, Programm aus der Liste, https-Seite, Fenster holen) und Leifs Dorf-Klicks (To-do, Notiz, Uhr) – nie klicken,
                tippen, Foto, Zwischenablage, Dateien, Post, Freigaben; `Knopf`/knoepfe.json ≤ 12 je ≤ 6 Schritte, `Tat::worte`
                beschreibt, was Leif bestätigt). mod.rs: `einreihen` leitet Kurzbefehle (nur Leifs eigene Eingabe ohne Kopiertes) in
                `Innen.sofort` → Faden `sofort_schleife` (eigener Condvar, läuft neben Edgars Zug), Eintrag `von: sofort`, Merkliste
                `sofort_merk` (≤ 8) einmal im <lage>-Block; Telegram: `fern` = Karte/Fenster gehen an Edgar, Antwort per
                `api/geraet/edgar/nachricht`. Werkzeug `knopf_anlegen` prüft nur – den Vorschlag legt die App an (`ereignis`),
                Leif entscheidet (Befehle edgar_knopf, edgar_knopf_entscheiden, edgar_knopf_loeschen; `sofort_sperre` serialisiert
                Sofort-Faden und Knopf-Tipps). Fenster: `#schnell` aus `neues().knoepfe`, Band `#knopf-vorschlag`, Zeile `.tat.sofort`;
                ein Knopf-Tipp ist kein Gespräch (keine Zeile, nur Ansage; reine Karte = leere Antwort). Regeln aus dem Review:
                `erkennen_genau` meldet Ein-Wort-Befehle – nach Edgars Frage (`Innen.frage_offen`, gesetzt in `edgar_sagt`) gehen sie
                an Edgar; jeder Vorschlag trägt `knopf_vorschlag_nr`, `knopf_entscheiden(ja, kennung)` lehnt eine alte Nummer ab;
                `Innen.stopps` (Stopp gilt auch dem, was die Sofort-Spur gerade tut), `anhalten(false)` = „Neu anfangen“ ohne Not-Aus;
                Pomodoro fragt erst den Kirchturm (läuft → nur zeigen, pausiert → weiter); `sofort::unsichtbar` filtert Steuer- und
                Richtungszeichen aus allem, was Leif bestätigt; `fuer_leif` übersetzt die Modell-Texte der Griffe (`griffe::F_*`);
                Knopf-Nachricht geht mit Vermerk und `quelle: knopf` an Edgar; `knopf_ausfuehren` gibt bei Abbruch mit, was schon
                geschah. Telegram: Weitergeleitetes erreicht Edgar nie (`anEdgar` in telegram/bot.ts). In Tests nie zwei
                `innen.lock()` in einem Ausdruck (Selbstsperre). `p.fehler` = Einrichtung, `.nachricht.fehler` = Gespräch.
                E315 Der Kreis: edgar/kreis.rs (`holen` = DIE Stelle fürs Strg+C des Holen-Kürzels: vorderes Fenster merken (`Ziel`),
                dort kopieren, Leifs alten Text zurücklegen – nie in Edgars Fenster, gesperrten Fenstern, Terminals (`ist_terminal`:
                Name/Titel `TERMINALS*` UND Fensterklasse `TERMINAL_KLASSEN` über `Pc::fenster_klasse`), VS Code/Fernsteuerungen/
                Web-Terminals (`kein_kopieren`: dort nur das schon Kopierte, eingefügt wird nur EINE Zeile), nie bei Bild/Dateien
                (`Ablage::anderes`) oder vertraulichem Inhalt (`Ablage::geheim`), nie in der Not-Aus-Ruhe; `einfuegen` = DIE Stelle
                fürs Strg+V: nur über Befehl edgar_einfuegen auf Leifs Tipp, Fenster über id+app wiederfinden, nach dem Holen nach
                vorn NOCHMALS prüfen, `einfuege_text` ohne Steuer-/Richtungs-/unsichtbare Zeichen (derselbe Filter wie `sichtbar` in
                edgar.js) und ohne Zeilenende am Schluss; Protokoll nie mit dem Text). Vor JEDEM Tastendruck `Pc::vorderstes`;
                `kreis::sperre()` hält Holen und Einfügen auseinander (Reihenfolge der Sperren: kreis → sofort_sperre → innen).
                `Geholt.hinweis` = warum nicht selbst kopiert wurde (→ `ablageHinweis` über der Eingabe, auch ohne Chip).
                Trait `Ablage` (EchteAblage = EIN gehaltenes arboard-Objekt; Attrappe in Tests), `kreis.json` (Schalter „Markiertes
                mitnehmen“), `probe()` = Zeile „Markiertes“ der PC-Probe. NIE ein MCP-Werkzeug für Zwischenablage oder Einfügen;
                `haende::ablage_tasten` sperrt Edgar Strg/Cmd/Win+C/V/X und Umschalt+Entf (pc_taste, pc_folge).
                mod.rs: `geholt` (Chip `ablage.markiert`, `ziel` mit `nr` – einmal im <lage>-Block, Name/Titel als JSON, nur frisch
                und nie für Telegram), `einfuegen(text, nr)` lehnt eine alte Ziel-Nummer ab, Quelle `markiert`. Fenster: `codeBlock`
                (```text = Fließtext-Block `.prosa`), Knopf `.einfuegen` nur mit `#app[data-ziel=an]`, nie an `.nachricht.live`,
                links UNTER dem Block (nie über „Kopieren“). win.rs: `ablage_folge`, `ablage_anderes`, `ablage_geheim`,
                `fenster_klasse`, `umschalter_los` (wartet, bis Leif das Kürzel loslässt). Leifs Dorf zählt dort wie VS Code (`KEIN_KOPIEREN_*`: Codehaus-Terminal). Schwärzen (haende.rs `schwaerzen`): Maske nach `z`, nur sichtbare gesperrte Fenster, `Pc::durchsichtig` (WS_EX_TRANSPARENT) deckt nicht auf; Dorf/Edgar nicht auf der Sperrliste, `ist_edgar` sperrt Edgars Fenster in `sperre_pruefen` immer. Anfragen gehen nach `weg::ANTRAG_TELEGRAM_NACH_MS` auch ohne Weg-Modus an Telegram. `--edgar-kreis-probe` (nur Debug-Bau)
                treibt den echten Kreis in haende-test.sh (Tk-Fenster, braucht python3-tk; CI mit KREIS_PFLICHT=1).
                Selbsttest (`SELBSTTEST_JS`): `offen` zählt nur Tauris Freigabe-Ablehnung als „verboten“, mit Gegenprobe.
                Update von Hand (Nachtrag E315): Edgars Einstellungen → „Nach Update suchen“ = Befehl edgar_update →
                `update_von_hand` (lib.rs; `installieren: false` fragt, `true` holt und startet neu), `UpdateSperre` (Takt und
                Knopf nie zugleich), `update_fehler` (nie die Dorf-Adresse im Text). Die echte Prüfung ist nur im Release-Bau
                übersetzt: nach Änderungen dort `cargo check --release --lib`. Edgar-Tests: Höhen nie gegen `scrollHeight`
                oder gezeichnete Maße mit knapper Toleranz – `offsetHeight` vorher/nachher vergleichen (CI-Schrift).
                E316 Lesen statt fotografieren: edgar/lesen.rs (`Element` roh aus `Pc::elemente` (Baum; eigene Fenster des Programms samt Inhalt weg) → `aufbereiten` nummeriert, lässt
                Leeres/Bildlaufleisten weg, Passwortfelder ohne Wert und nie setzbar; `Lesung` in lesung.json gilt 3 min; `finden`
                nur GENAU dasselbe (Art+Name+Ort ± 4, um die Fensterverschiebung `Lesung.fx/fy` versetzt; ohne Namen auch Stelle);
                `Pc::element_tat` → `Ausgang::Klicken` = kein Muster, Klick auf die Mitte des Wiedergefundenen mit sperre_pruefen/
                dauer_pruefen; der UIA-Faden prüft Frist-Merker + Not-Aus (`noch`) direkt vor dem Auslösen). Fremdtext (Namen) nur in
                `<fremdinhalt quelle="fenster">` – Meldungen nennen nur Nummer und Art. `danach` liest nur weiter, wenn nicht gesperrt.
                „Ohne Fragen“: dauer.txt schreibt NUR die App (Befehl edgar_dauer), `dauer_fenster` = DIE Stelle (Name aus
                `programm_name(app)`, nie `NIE_DAUER`/Gesperrtes/`kreis::ist_terminal`/`kreis::kein_kopieren`/Klasse #32770/Edgar),
                `Recht { Voll, Dauer }` aus `Haende::recht()` vor jeder Tat; unter Dauer: Klick → oberstes Fenster am Punkt, Tasten →
                vorderes Fenster muss freigegeben sein, Fotos nur `fenster_ansehen` (nur_fenster schwärzt alles andere, zugeschnitten;
                `Blick.ausschnitt`/`fenster_id` für umrechnen/nach_tat), `NUR_MIT_FRAGE` (Kaufen, Löschen …) nie – auch nicht
                per Klick/Enter/Tippen (`dauer_pruefen(.., ausloesen)` liest mit `Pc::unter` Element + 3 Eltern; nicht lesbar = nein),
                Klick nur mit `Pc::punkt_gehoert` ≠ false, keine Tasten über das Fenster hinaus (`tasten_ausserhalb`), Rad = Fenster unter
                dem Zeiger, `Pc::exe` zählt gegen NIE_DAUER; `steuer.json` → roter Rahmen (rahmen_waechter), `dauer_ruhe` 5 min nach
                Not-Aus. Nie in Passwortfelder tippen (Fokus), Tippen stoppt, wenn ein anderes Fenster vorn ist. win.rs: UIA mit Cache
                (EIN BuildUpdatedCache, Baum), eigener Faden mit COM und Frist 8 s, Muster Invoke → Toggle → SelectionItem →
                ExpandCollapse, ValuePattern für Setzen.
                E297 Edgar im Programm: edgar/kopf.rs (unveränderte claude-CLI mit Leifs Abo, Argumente ohne Bash/Edit/Write, stream-json,
                --resume), edgar/mcp.rs (das Programm selbst als MCP-Server `--edgar-mcp`, abgefangen in main.rs), edgar/dorf.rs (NUR Geräte-API,
                gekoppelt wie der Cardputer), edgar/mod.rs (Warteschlange, Arbeiter, Verlauf/Gedächtnis in <Konfig>/edgar/), edgar_fenster.rs
                (lokales Fenster „edgar“ + 22 Befehle, NUR capabilities/edgar.json); Oberfläche einrichten/edgar/ (Figur, Chat, Bühne, reines JS).
                E298 Hände am PC: edgar/haende.rs (pc_* – xcap/enigo; Erlaubnis NUR von der App in erlaubnis.json, Antrag/Not-Aus/
                Sperrliste/Protokoll im Edgar-Ordner; ohne Fensterliste nichts anfassen), edgar/programme.rs (Starten nur aus der selbst
                gesuchten Liste: Steam, Epic, Startmenü, Mac-Apps, .desktop), roter Rahmen „edgar-rahmen“ (zählt nie als Fenster),
                Not-Aus NOTAUS_KUERZEL (E304: mit Umschalt – Strg+Alt ist unter Windows AltGr). Der MCP-Prozess setzt als Erstes
                die DPI-Wahrnehmung (mcp::starten); Edgars eigenes Fenster vorn sperrt Tasten, aber keinen Klick anderswohin. test/haende-test.sh: echte Hände unter Xvfb + openbox (CI).
                E299 Edgars Fenster im Apple-Look: einrichten/edgar/ = index.html (SVG-Symbole als Sprite, keine Emoji), edgar.css,
                start.js (hell/dunkel + Größe vor dem ersten Bild), edgar.js (ES-Modul: Chat, Bühne, Hände, eigene Rückfragen statt
                confirm/alert), figur3d.js (3D-Figur aus Grundformen, Federn, Schonung bei teurem Zeichnen; flache Figur als Rückfall
                ohne WebGL), vendor/ (three.js UNVERÄNDERT aus apps/web/node_modules – Test vergleicht die Bytes; bei three-Update neu
                kopieren). edgar_neues(seit, kennung, warten) wartet auf Änderungen (stand_nr + Condvar in edgar/mod.rs, Hände-Dateien
                alle 200 ms) – die Seite fragt nicht im Takt. Tests laden die Seite über eine nachgebaute Adresse (Module gehen nicht
                von file://). Fremder Text weiter nie als HTML.
                E300: Edgars Fenster lädt nur `/edgar/` (edgar_seite in edgar_fenster.rs); Links nur https über den Systembrowser.
                In edgar.js: jeder Eintrag einzeln abgesichert, die Abfrage-Schleife endet nie (finally); Leifs Klicks nie still
                scheitern lassen (versuche()/knopf()); Haken über hakenKnopf (springt sofort um, bei Fehler zurück).
                E305 Finger: `:hover` in edgar.css immer als `:hover:where(.maus *)` (Klasse an <html>: start.js setzt, edgar.js nimmt sie beim
                Fingertipp weg); Trefferflächen über `button::before` unter `any-pointer: coarse` (::before an Knöpfen ist damit vergeben);
                neue Knöpfe dicht nebeneinander → Breite der Fläche begrenzen. Browser-Menü nur im Textfeld/auf markiertem Text.
                E303: `ebenErledigt`/`mitEben` (edgar.js) – eben hier abgehakte To-dos bleiben 3 min stehen, obwohl das Dorf sie
                nicht mehr nennt (Schlüssel je Ansicht); `ebenSchluessel(ansicht)` gehört in jeden Karten-Vergleich, der sie zeigt.
                `post()` (edgar/dorf.rs) wiederholt nur nach abgerissener Verbindung, nie nach Zeitüberschreitung. Edgar-Tests am
                langsamen Rechner nachstellen: `EDGAR_LANGSAM=4` (drosselt den Browser) – nie auf feste Wartezeiten bauen. KARTE.heute gruppiert nach Art
                (Gruppe = div, nie `section`: das ist der Stil der drei großen Flächen). `tagNaehe` = Fälligkeit in Worten.
                E302: To-do-Kennungen sind Vault-Pfade (`todo_kennung_ok`, nur im JSON-Körper) – alles andere bleibt bei `kennung_ok`.
                Der Nachbau in edgar-programm.spec.ts bildet die Geräte-API wörtlich nach (restMs, Pfad-Kennungen): vor neuen
                Karten `apps/server/src/geraete.ts` lesen. Karten vergleichen ohne laufende Zeit (uhrenNormal, OHNE_ZEIT);
                am Steuer gewinnt das Neuere (karteVorBild). Edgar-Tests nie mit `page.clock` (E307) – nur das Datum vorstellen (`__uhrVor` im E303-Test). `abbrechen` blockiert nie (Windows: taskkill auf eigenem Faden).
                E301: Karten merkt sich das Fenster (kartenMerk, ≤ 16, nur Speicher) – der Takt holt erst neu, wenn die letzte
                Antwort zurück ist; folgt()/leifRollt() entscheiden, ob der Verlauf dem Ende folgt (Leifs Hand geht vor).
                Stopp: `Innen.gestoppt` wird beim Entnehmen der Nachricht zurückgesetzt, kopf::lauf fragt ihn vor und nach dem
                Start ab; gestoppt = nie eine Fehlerzeile. Tests warten auf die Figur (oeffnen()) und 15 s je Erwartung.
                test/selbsttest.sh: Debug-Build unter Xvfb gegen den e2e-Server, prüft die Freigaben. Gebaut in der CI.
apps/cardputer  E184/E193: Firmware für den M5Stack Cardputer Adv (aus HaloOS 0.3, Arduino-ESP32 2.0.17): Startmenü 1 Fernbedienung
                (unverändert) · 2 Agentendorf (WLAN/HTTPS mit eingebetteten Root-CAs, Listen-App über /api/geraet/*, Offline-
                Warteschlange mit X-Vorgang). Logik in src/core/ (läuft auch am PC: host/), Hardware in src/main.cpp.
                Vertrag: API.md. Tests: test/host-test.sh (g++ + Nachbau-Server), test/vertrag_test.py (gegen den echten
                e2e-Server). Bauen: tools/werkzeug.sh + tools/build.sh → release/*.bin, tools/zip.sh → ZIP für Leif (nicht im Repo).
                WLAN (E193): bis 8 Netze mit Vorrang, versteckte Netze direkt versuchen, Wechsel ins Heimnetz. Spracheingabe (E194): Tab in
                jeder Texteingabe, Aufnahme als WAV in Datei (kein PSRAM), Upload an /api/geraet/sprache. Anleitung: ANLEITUNG.md.
apps/coding     Codehaus (E191), eigener Container: openvscode-server (nur lokal, 3100; nach außen das Tor im Runner auf 3000 – so
                kappt das Dorf beim Abmelden offene Verbindungen, E195) + Runner der Werkstatt im Profil „coding“ (4000:
                claude mit Bash/Edit/Write, bypassPermissions, /arbeit/<projekt>, Vault rw) + git, gh, Node, Python, Compiler. Netz
                „codingnetz“ (Internet, erreicht nur Dorf und Caddy). Geheimnisse nur aus /srv/dorf/coding.env (als Datei eingehängt,
                start.sh liest sie). Compose-Profil „coding“; Image nur an Server mit CODING_AN=ja (hat-coding: ja/nein/aus).
                E317: dauer-terminal.sh = Standard-Terminal von VS Code (start.sh trägt es per jq in data/Machine/settings.json ein,
                nur wenn Leif keinen Standard hat): tmux, hängt sich an die älteste freie Sitzung – `claude` darin läuft ohne Gerät
                weiter; tmux.conf (eigene ~/.tmux.conf gewinnt). Test: start-test.sh mit echtem tmux, rauchtest.sh.
                Tests: test/start-test.sh, test/rauchtest.sh <image> (CI), deploy/test/coding-zugang-test.sh (echter Caddyfile).
packages/shared Typen für HTTP und WebSocket (LiveEreignis, VaultEintrag …) + Dorf-Layout-Regeln (dorf.ts) – wird in den Server gebündelt
vault-vorlage   Startinhalt des Vaults (Stadtordnung, gebaeude.md je Gebäude). Wird nur in einen LEEREN Vault kopiert.
deploy          compose.yml, Caddyfile, dorf (Server-Verwaltung), bootstrap.sh (Ersteinrichtung), test/ (Backup-/Deploy-Tests)
```

**Grundsätze**
- Der Server ist die einzige Quelle der Wahrheit. Jede Änderung (auch aus Obsidian über Syncthing) läuft über den Dateiwächter → `LiveHub` → alle Clients invalidieren ihre Queries.
- Alle Dateizugriffe gehen durch `VaultDienst`: Pfadnormalisierung (kein `..`, keine versteckten Segmente, keine Symlinks nach draußen), atomares Schreiben, **Konfliktkopie statt Überschreiben** (`basisVersion` = sha256), Löschen = Papierkorb (`.papierkorb/`).
- Ein Gebäude = Ordner auf oberster Ebene mit `gebaeude.md` (Frontmatter per Zod geprüft; Fehler werden angezeigt, nicht verschluckt).
- `X-Forwarded-For` gilt nur von `VERTRAUTER_PROXY` (im Server `caddy`, `src/proxy.ts`, E195) – Werkstatt, Codehaus, Rechenraum und Browser erreichen `dorf:3000` direkt und zählen mit ihrer echten Adresse.
- Schreibende Anfragen und WebSocket brauchen passende `Origin` (CSRF-Schutz) und ein gültiges Sitzungs-Cookie (`HttpOnly`, `Secure`, `SameSite=Strict`). Einzige Ausnahme: `/api/geraet/*` (E182) – dort gilt nur der Bearer-Schlüssel eines gekoppelten Geräts, und der gilt nirgends sonst.
- Einbetten (E205): Die Dorf-App ist nie einbettbar (`frame-ancestors 'none'`) und bettet nur sich selbst und `code.<domain>` ein (`frame-src`); VS Code darf nur vom Dorf-Ursprung eingebettet werden (`frame-ancestors` im Caddyfile, zweite CSP neben der von VS Code). Der Rahmen bekommt nie `allow-top-navigation`, die App hört auf keine Nachrichten aus ihm.
- Rohdateien aus dem Vault werden mit `Content-Security-Policy: sandbox` ausgeliefert, HTML/SVG nur als Download (Vault-Inhalte können aus fremden Quellen stammen). Anzeigen lässt sich `.html` nur über `/api/vault/seite`: Skripte ja, aber undurchsichtiger Ursprung und kein Netz (E36).
- Geheimnisse nur auf dem Server – nie im Repo, nie im Vault: `/srv/dorf/.env` (Dorf: ANTHROPIC_API_KEY, EODHD_API_KEY, CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN (optional, Atelier), WERKSTATT_GEHEIMNIS, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, GOOGLE_FRISTEN_ICS, GOOGLE_PFLICHT_ICS, GOOGLE_TERMINE_ICS, GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN, MOODLE_KALENDER_URL, MOODLE_URL, MOODLE_TOKEN, RECHENRAUM_GEHEIMNIS), `/srv/dorf/rechenraum.env` (nur RECHENRAUM_GEHEIMNIS), `/srv/dorf/browser.env` (nur Browser-Container: BROWSER_GEHEIMNIS, MOODLE_BENUTZER, MOODLE_PASSWORT, BROWSER_HOSTS, MOODLE_WEB_URL) und `/srv/dorf/werkstatt.env` (Werkstatt: CLAUDE_CODE_OAUTH_TOKEN, WERKSTATT_GEHEIMNIS). Der API-Schlüssel erreicht die Werkstatt nie, das Abo-Token das Dorf nie.
- **Die Leine sitzt im Code** (`agenten/leine.ts`, `werkzeuge.ts`, Werkstatt-Argumente): Agenten haben kein eingebautes Schreiben/Shell. Senden, Abgeben, Zahlen gibt es nicht (nur Entwürfe). Seit E185 gilt Leifs Regel „bestätigen nur, wenn ich einen Plan will“: Was sich zurückholen lässt (Termin im eigenen Kalender, Skill ohne Zeitplan, Datei im eigenen Gebäude), tun Agenten direkt, und Leif bekommt „Rückgängig“ (`rueckgaengig.ts`, App + Telegram). Freigaben (`freigaben.ts`, Ausführung erst nach Leifs Klick) bleiben für Dateien außerhalb des eigenen Gebäudes, Termine mit Gästen, Skills mit Zeitplan, die Persönlichkeit und gewünschte oder große Pläne. Web darf mit Post/Moodle/Kalender/Fremdinhalten zusammen laufen – Leif hat das Abfluss-Risiko bewusst in Kauf genommen (E185); fremde Apps über MCP (E262) schreiben direkt ohne Rückgängig (Leifs Entscheidung) – sichtbar nur mit `werkzeuge: [app:x]`/Bürgermeister-Schalter, Notschalter je App, jede Tat in `app_taten`; jeder Web-Abruf steht im `werkzeug_log`, die Fremdinhalt-Hülle bleibt. Wacht der Bürgermeister von selbst auf, denkt er seit E218 über Leifs Abo (`denken_ueber: abo` in `00_Stadtordnung/aufwachen.md`; `api` = alter Weg mit Budget); Helfer, die er startet, laufen über den Motor ihrer Aktion – meist claude-code/Abo (E56). Alle übrigen KI-Aufrufe ohne Leifs Klick (Post-Einordnung, Zeitung, Rückblick, Bank) gehen über die API mit dem System-Modell (Haiku 5.5, `modelle.md` → `system`) und einer harten Tagesgrenze (`tagesbudget_usd`, Standard 0,50 $; `BudgetErreicht` in `system.ts`); Notschalter `alle_auf` übersteuert alles.
- **Ausnahme Codehaus (E191, Leifs Entscheidung):** Der Motor `coding` läuft im Coding-Container mit Shell, Internet, GitHub (auch pushen/mergen) und beschreibbarem Vault – dort gilt die Leine nur für die Dorf-Werkzeuge, nicht für Bash/Edit/Write. Darum: `motor: coding` nur im Gebäude Codehaus, kein Coding-Skill über App/`aktion_anlegen`, Notschalter nie „coding“, Coding-Helfer des Bürgermeisters nach Fremdinhalten nur mit Leifs Freigabe (E195: Merker `chats.fremd_beruehrt` – Auftrag mit Hülle, hochgeladene/umgewandelte Anhänge, gelesenes Fremdes, Helfer derselben Aufgabe, Plan-Vorgänger; Coding-Helfer selbst zählen nicht). VS Code hat eine eigene Adresse (eigener Ursprung, eigenes Cookie); das Sitzungs-Cookie des Dorfs erreicht den Container nie. `coding.env` (CODING_GEHEIMNIS, VSCODE_TOKEN, CLAUDE_CODE_OAUTH_TOKEN, GH_TOKEN, GIT_NAME, GIT_EMAIL) – nichts aus `.env` erreicht das Codehaus.
- api-Verlauf wird **nur angehängt**, Antworten unverändert zurückgeschickt (Opus 5.5/Fable 5.2 prüfen das).

## Befehle

```bash
pnpm install
pnpm dev                 # Server (3000, tsx watch) + Web (5173, Proxy auf /api)
pnpm --filter @dorf/server cli passwort   # lokales Passwort setzen (Daten in apps/server/daten/)
pnpm typecheck
pnpm test                # Vitest (Server inkl. Ende-zu-Ende über Werkstatt mit Fake-claude, Werkstatt; braucht ripgrep, git, python3 für den Editor E197)
pnpm build
pnpm e2e                 # Playwright, Desktop + Handy, startet eigenen Testserver (Port 3999); WebGL über SwiftShader
                         # Dorf-Debug: /?voll (volle Qualität trotz Software-Grafik), /?animiert (Animation erzwingen)
python3 -m unittest discover -s apps/rechenraum/test   # Rechenraum-Runner
bash deploy/test/backup-test.sh      # braucht restic, sqlite3, jq
bash deploy/test/empfangen-test.sh
bash deploy/test/moodle-anmelden-test.sh
cargo test --manifest-path apps/programm/src-tauri/Cargo.toml   # Programm (braucht libwebkit2gtk-4.1-dev u. a.)
bash apps/programm/test/selbsttest.sh   # Programm-Freigaben (laufender e2e-Server auf 3999, Xvfb)
bash apps/cardputer/test/host-test.sh   # Cardputer-App am PC (g++, python3)
python3 apps/cardputer/test/vertrag_test.py http://127.0.0.1:3999 'e2e-Passwort-sehr-lang-1'   # Geräte-API vs. Firmware (laufender e2e-Server)
bash apps/coding/test/start-test.sh        # Codehaus-Start ohne Docker (vorher pnpm build)
CADDY_BIN=caddy bash deploy/test/coding-zugang-test.sh   # echter Caddyfile + Dorf
shellcheck -x -S warning deploy/dorf deploy/bootstrap.sh deploy/test/*.sh apps/coding/*.sh apps/coding/test/*.sh
```
Lokal: `COOKIE_SICHER=false` setzen, wenn ohne HTTPS getestet wird (Dev-Server über Vite-Proxy braucht das). `DORF_MOTOR_ATTRAPPE=1` ersetzt beide Motoren durch die Attrappe (Befehle in der Nachricht: `[schreibe pfad]`, `[freigabe pfad]`, `[fehler]`, `[limit]`/`[limit claude-opus]` (Modell-Limit, E274), `[warte ms]`, `[pause ms]` (nach den Werkzeugen), `[helfer Gebäude|Auftrag]`, `[plan Gebäude|Titel; …]` (mit Freigabe), `[los Gebäude|Titel; Gebäude|Titel|1]` (Plan ohne Freigabe, dritter Teil = `nach`), `[nachschub]`, `[mathe]` (Antwort mit Formeln, E294), `<<werkzeug name {json}>>`).

**Auf dem Server:** `dorf hilfe`. Deploy = Push auf `main` → GitHub Actions testet, baut das Image, schickt ein Bündel per SSH (erzwungener Befehl `empfangen`) → `dorf empfangen` schaltet um, prüft Gesundheit, rollt bei Fehler zurück.

## Konventionen

- Deutsche Bezeichner (`vaultDienst`, `schreiben`, `Gebaeude`), Umlaute nur in Texten/Kommentaren, nicht in Bezeichnern oder Dateinamen.
- Vorlagendateien im Vault aktualisiert das Dorf nur, wenn sie byte-genau einer früheren Vorlagenfassung entsprechen (Hash in `dorf.ts` eintragen, wenn sich eine Vorlage ändert, die schon ausgeliefert wurde).
- Neue Dateinamen im Vault: ASCII (`dateinameBereinigen`), Agenten-Schema `JJJJ-MM-TT_HHMM_kurztitel.md`.
- DB-Migrationen nur anhängen (`src/db.ts`, `MIGRATIONEN`), nie bestehende ändern.
- Tests sind Pflicht für alles, was Daten verändert oder nach außen wirkt (Leine, Freigaben, Vault-Regeln, Backup). Zeit in Tests über `TestUhr`.
- Nichts erfinden: Wenn eine Schnittstelle (Moodle, Gmail, Claude-Auth) anders funktioniert als angenommen → stoppen und Leif fragen.
- Entscheidungen mit Begründung in `ENTSCHEIDUNGEN.md` festhalten.

## Stand

- [x] Etappe 1 – Fundament (Code fertig und getestet; Deploy auf den Server steht aus, siehe EINRICHTUNG.md)
- [x] Etappe 2a – Agenten-Kern (Code fertig und getestet; echte Läufe beider Motoren erst auf dem Server)
- [x] Etappe 2b – Bürgermeister + Telegram (Code fertig und getestet; Abnahme mit echtem Bot auf dem Server steht aus)
- [x] Etappe 3 – Uni (Code fertig und getestet; Google-Kalender und echte Läufe von Lernen/Abgabe auf dem Server abzunehmen)
- [x] Etappe 4 – Post, Kalender, Aufwachen, Morgenzeitung (Code fertig und getestet; Gmail-Anmeldung und echte Läufe auf dem Server abzunehmen; To-do-Brett kommt mit Etappe 7)
- [x] Etappe 5 – Dorf (3D statt Isometrie, E52; Code fertig und getestet; Abnahme am Handy/PC mit echten Läufen steht aus)
- [x] Nacht 17./18.11. (E56–E59): Bürgermeister 24/7, Spielknöpfe, Helfer-Figuren, Moodle-Browser (läuft auf dem Server; wartet auf `dorf moodle-browser-zugang`, Leine unabhängig geprüft und gegen das echte JKU-Moodle ohne Login getestet), Wetter/Jahreszeiten, Telegram /heute /fristen
- [x] E60 (18.11.): Skills anlegen (App, Obsidian-Vorlage, Bürgermeister per Freigabe), Zeitpläne, Ablage mit Archiv, Häkchen-Brücke, Checkliste (täglich 06:00), Kursübersicht
- [x] E61 (18.11.): Gedächtnis/Persönlichkeit des Bürgermeisters, Rückschau beim Aufwachen, Weitermachen nach Freigabe/Helfer-Ende
- [x] E62 (18.11.): Pläne ohne Antwort nach 10 min automatisch angenommen (nur Pläne; `plan_automatisch_nach_minuten`)
- [x] E63 (18.11.): Spiel-Look für alle Fenster, Reiter und Seiten (nur stil.css)
- [x] E64 (18.11.): Ablehnen mit Begründung (App/Telegram → Bürgermeister), zeitplan_je (Kursübersicht montags je Fach), Frist-Wächter-Knopf
- [x] E65 (18.11.): To-do-Brett auf dem Marktplatz (App-Reiter live, Telegram /todo, todo_* für alle Agenten)
- [x] Etappe 6 – Programme (E66; Code fertig, Selbsttest unter Linux bestanden; Mac/Windows baut die CI – Abnahme an Leifs Geräten steht aus, Signaturschlüssel als GitHub-Secret von Leif)
- [x] Etappe 7 – Gebäude anlegen/eröffnen, Einkaufsladen, Bank, Corpshaus, Börse (E67–E70; Code fertig und getestet; echte Läufe, EODHD-Schlüssel und Bank-Exporte auf dem Server abzunehmen)
- [x] Etappe 8 (18.11.): Uni-Fristen als To-dos (E71), Häuschen/Deko/Kirchturm-Modell (E72), SIX/Franken + Saxo nur lesen (E73), Kirchturm-Uhr mit Glocke im Programm (E74), Google-Kalender auf dem Marktplatz (E75) – Saxo-App und Calendar-API-Freigabe von Leif abzunehmen
- [x] Nacht 18./19.11. (Produktivität, E76–E88): Teil-Bau der Programme (nur Windows), Mein Tag (/heute), Fokus-Statistik + Nicht stören, Lernzeit einplanen, Wochenrückblick, Mail → To-do, Termin aus Text (/termin), Fach-Karten, Tag planen, Befehlspalette (Strg+K), ⭐ wichtig, Karteikarten (/karten), Tagesabschluss 21:00, Gewohnheiten mit Serien (E89), Telegram /plan (E90), Wochenziele (E91), wiederkehrende To-dos (E92), Statistik (E93), Erinnerungen an To-dos (E94), schnelle Notizen (E95), Lernplan bis zur Prüfung (E96), Überfälliges aufräumen (E97), Noten & ECTS (E98), Fokus → Erledigt? (E99), Telegram /woche (E100), Morgenzeitung-Schnellknöpfe (E101), Rückblick-Vorschläge → Wochenziele (E102), Telegram-Kurzformen (E103), /statistik (E104), Prüfungs-Wächter (E105), Gewohnheiten mit Uhrzeit (E106), Stimmung des Tages (E107), /suche (E108), Anschlüsse (E109), Gewohnheiten N× pro Woche (E110), Review-Korrekturen (E111), Das Dorf blüht (E112), Blüte in Zeitung + /noten (E113), Offline-Warteschlange + Lazy Loading (E114), Foto-Notiz + Anleitung (E115), Gewohnheiten bearbeiten (E116), Kursalarm (E117), Review 2 (E118), Teilschritte + KI-Zerlegen + Notiz → To-do (E119), Zeitschätzung (E120), Wochenplan (E121), Fokus je To-do + Schätzung lernen (E122), Jetzt dran (E123), Review 3 (E124), Filter im To-do-Brett (E125), Woche verteilen (E126), To-do aus Text überall (E127), /verteilen (E128), Wochenplanung /planen (E129), Uni-Schritte (E130), Dorf spiegelt den Tag (E131), Feinschliff (E132), Telegram-Schnellknöpfe (E133), Fokus-Ziel (E134), Review 4 (E135), Schritte im Fokus (E136), Lernziel je Fach (E137), Tastenkürzel (E138), /lernen + Lernen in der Zeitung (E139), Prüfungs-Cockpit (E140), Morgen im Blick (E141), Anstoß nach Terminen (E143), Heute neu geordnet (E142), beste Tageszeit (E144), Review 5 (E145), Tag abschließen (E146), Wartet auf … (E147), Gedanken parken (E148), Review 6 (E149), Wartet rundum (E150), Energie je To-do (E151), Aufschiebe-Zähler (E153), Nachbereiten (E154), Rauschen im Fokus (E155), /morgen (E156), Filter Wartet/Verschoben (E158), Tagesleiste (E157), Gewohnheiten im Abschluss (E159), Review 7 (E160), Projekte (E161), Gute Tage (E162), Projekte in Telegram/Zeitung (E163), Feinschliff (E164), Projekte in /planen (E165), Review 8 (E166), /api/projekte (E167), Überschneidungen (E168), Morgen im Abschluss (E169), Etappen (E170), Uni-Gruppe = Fach (E171), Projekte im Plan (E172), Review 9 (E173), Projekte auf Heute (E174), /projekte mit Frist (E175), Review 10 (E176), Palette (E177), Bürgermeister-Kontext (E178), App aktualisiert sich selbst (E179), strict-Grenzen der API (E180), zufälliges Aufwachen (E181)
- [x] E182 (19.11.): Cardputer koppeln + Geräte-API (`/api/geraet/*`, Vertrag `apps/cardputer/API.md`) – Abnahme mit dem echten Gerät steht aus
- [x] E183 (19.11.): Agenten stellen Timer/Wecker/Pomodoro, schreiben Notizen und neue Mail-Entwürfe; Termine nur per Freigabe
- [x] E184 (19.11.): Cardputer-Firmware 1.0 (Fernbedienung + Agentendorf, `apps/cardputer/`) – Host-Test und Vertragsprüfung grün, nie auf echter Hardware gelaufen
- [x] E185–E188 (19.11.): Agenten nehmen Arbeit ab – Freigaben ausgedünnt + „Rückgängig“, Web auch mit Privatem (Leifs Entscheidung), Bürgermeister erledigt Kurzes selbst (Mail in einem Lauf, Adressbuch, Rückfrage), Pläne mit Reihenfolge, Nachrichten-Warteschlange im Chat, Termine direkt, Entwürfe mit Anhang/ändern, vault_aendern/verschieben (ersetzt den Freigabe-Teil von E183)
- [x] E193 (19.11.): Cardputer-Firmware 1.1 – bekannte Netze automatisch (Vorrang, versteckte Netze, Wechsel ins Heimnetz), ZIP mit Anleitung; Host-Test grün (140), nie auf echter Hardware gelaufen
- [x] E192 (19.11.): Der Bürgermeister arbeitet von selbst – eigene To-do-Liste (`meine_todos_*`, Übernahme aus „Offen“), Rundgang mit Aktivitäten-Katalog (18 von 50, `00_Stadtordnung/rundgang.md`, `docs/buergermeister-aktivitaeten.md`), „Leif kennenlernen“, Sammelmeldung in der Morgenzeitung – echte Läufe und Kosten abzunehmen
- [x] E190 (19.11.): Anhänge in allen Formaten – Chat/Schreibtisch/Telegram (auch Sprachnachrichten), Umwandlung nur im Rechenraum (Office, Mail, Archive, Bilder, OCR, Audio-Transkript, Video-Standbilder), Bürgermeister erzeugt Dateien (Rathaus/dateien/) – Abnahme mit echten Dateien auf dem Server steht aus
- [x] E191 (19.11.): Codehaus – VS Code im Browser (code.<Dorf-Adresse>, nur über die Dorf-Anmeldung), Coding-Agenten mit Shell, Internet, GitHub und beschreibbarem Vault (Motor coding, nur im Gebäude Codehaus); Abnahme auf dem Server steht aus (`dorf coding-einrichten`, Image kommt mit dem zweiten Deploy)
- [x] E194 (19.11., Server): Spracheingabe für Geräte – `POST /api/geraet/sprache` (WAV → Text über whisper.cpp im Rechenraum, nichts gespeichert)
- [x] E194 (19.11., Firmware): Cardputer 1.2 – Spracheingabe überall (Tab), Update ohne Neu-Einrichten (Nur-Programm-Datei); Host-Test grün (177), Mikrofon nie am Gerät erprobt
- [x] E195 (19.11.): Review zu E190–E194 – Vault folgt keinen Symlinks mehr (wettlauf-sicher), Coding-Freigabe nicht mehr umgehbar, X-Forwarded-For nur von Caddy, Abmelden kappt VS Code, Rechenraum-Speicher gemessen, Codehaus-Image nur auf Wunsch
- [x] E197 (20.11.): Editor im Codehaus – „wie VS Code“ direkt in der App (Monaco mit Reitern/Diff, Dateibaum, Schnell- und Volltextsuche, Terminal am PTY, Git-Leiste, Coding-Agent daneben; Desktop + Handy); braucht das neue Coding-Image (kommt mit dem Deploy von selbst) – Abnahme auf dem Server steht aus
- [x] E198 (20.11.): Atelier – Bildeditor in der App (Ebenen, Pinsel, Auswahl, Transformieren, Anpassungen, Filter, Text, Formen; Projekt .atelier), Hintergrund entfernen und Hochskalieren im Rechenraum, `bild_bearbeiten` für Agenten, Bilder generieren optional über Cloudflare (`dorf bilder-einrichten`) – Rechenraum-Image hier nicht gebaut, Cloudflare ohne echten Zugang nur gegen Nachbau getestet, Abnahme am Handy/Stift steht aus
- [x] E199 (20.11.): Neue Werkzeuge aus der Ideen-Liste – PDF bearbeiten, Graphviz, DuckDB, QR, Anki-Export (+ Knopf „Für Anki“), Literatur (Crossref/arXiv/Open Library), DOI → BibTeX, Zugverbindungen (Transitous), Wetter 16 Tage, Feiertage AT/BW, Umrechnen (EZB), Gmail-Anhänge – Rechenraum-Image kommt mit dem nächsten Deploy; Transitous-Nutzungsregeln (quelloffen) offen
- [x] E200 (20.11.): Rundgang komplett – 22 weitere Aktivitäten (40 von 50; 9 begründet „bleibt Idee“), Kosten je Gewicht in `rundgang.md`, echte Kosten im Rundgang-Protokoll – echte Läufe und Kosten abzunehmen
- [x] E201 (20.11.): Cardputer 1.3 (1.3.1, E202) – Mikrofon richtig verstärkt (ES8311-PGA/ADC wie M5Unified für andere Geräte), Pegel in dB, kein Hängen nach der Aufnahme (Codec nur in der Hauptschleife, Zeitgrenzen, Gründe), Fortschritt beim Senden; Server hebt leise WAVs an – Host-Test grün (184), nie am Gerät gehört
- [x] E202 (20.11.): Review zu E199–E201 – Fremdes über Rechenraum-Werkzeuge immer gehüllt/gestempelt (`vaultDateiFremd`), `doi_bibtex` nur Uni/Bürgermeister mit Rückgängig und ohne abstract, Rundung, Antwort-Grenze; Cardputer 1.3.1 ohne Leck/Hänger
- [x] E203 (20.11.): Sicherheit – Anmelde-Haken entscheidet über Route ODER dekodierten Pfad (`/%61pi/…` kam vorher ohne Sitzung an die API); sofort ausgeliefert
- [x] E204 (20.11.): Review zu E197/E198 – Terminal mit Gegendruck (Dorf ≤ 1 MB im WebSocket, Runner hält die Shell an), Sitzungsabgleich alle 30 s (CLI/Ablauf kappt Terminals, VS Code, Live), Git-Pfade wörtlich + Prozessgruppe, Atelier „Speichern unter“ fragt vor dem Überschreiben, Bilder nur als geprüftes PNG/JPEG/WebP mit sandbox, `bild_bearbeiten` ersetzt nie, Grenzen (Download, JSON, Rechenraum-Antwort)
- [x] E205 (20.11.): Echtes VS Code in der App (`/codehaus/vscode`, eingebettet, eigener Ursprung bleibt) + Erweiterungen aus Open VSX (suchen, installieren, entfernen, VSIX; nie Microsoft-Marketplace) – braucht das neue Coding-Image und den neuen Caddyfile (kommen mit dem Deploy); Mac-Programm braucht die neue Programm-Version; Abnahme auf dem Server/am Handy steht aus
- [x] E206 (20.11.): Kamera frei mit mittlerer Maustaste (kippen bis zum Horizont, über dem Gelände), Dateien im Seitenfenster des Chats, Cardputer 1.3.2 (Bürgermeister per Sprache direkt, Meldungen bleiben stehen, „Letzte Sprache“ in den Einstellungen)
- [x] E207 (20.11.): Programm lädt Dateien herunter (on_download → Download-Ordner, Meldung, Ordner öffnen), Vorschau für jedes Format über die Rechenraum-Umwandlung (`/api/vault/vorschau`) – Programm-Update nötig
- [x] E208 (20.11.): Cardputer 1.3.3 – Mikrofon-Test (Puffer/s, Pegel), Codec-Register nur auf Wunsch (Vorgabe Software-Verstärkung wie 1.2)
- [x] E209 (20.11.): Cardputer 1.3.4 – Aufnahme nur anhängen, WAV-Kopf erst beim Hochladen (LittleFS schrieb beim Kopf-Überschreiben die ganze Datei neu → „keinen Ton (33 Puffer)“); nie am Gerät gehört
- [x] E210 (21.11.): Antworten des Bürgermeisters – erledigt → „Erledigt:“/„Für dich:“ + höchstens ein Absatz; nur gefragt → kurzer Fließtext (`ANTWORT_AN_LEIF`, kontext.ts); Protokoll-Zusammenfassung in der App eingeklappt
- [x] E211 (22.11.): Telegram-Meldung „Fertig mit Entwurf“ entfernt (Leif braucht sie nicht; Schalter `entwuerfe` ohne Wirkung)
- [x] E212 (22.11.): Handschrift – `handschrift_schreiben` + Atelier-Aktion „In Handschrift schreiben“ (Graves-Modell, MIT, nur NumPy im Rechenraum; ordentlich bis gekritzelt, Umlaute, Durchstreichen, liniert/kariert) – Rechenraum-Image kommt mit dem Deploy
- [x] E213 (22.11.): Handschrift kann Mathe – Formeln ($…$ oder schlicht), Rechenwege am „=“ ausgerichtet, Brüche/Wurzeln/∑∫, Markdown-Tabellen mit Handgitter (handformel.py + Hershey); „=“ wird nicht mehr zu „-“
- [x] E214 (22.11.): Handschrift realistischer – gerade Linien wie GoodNotes (Tabellen, Bruchstriche), ruhigere Formeln, gleichmäßiger Stift, Logik-Zeichen (∧ ∨ ¬ ↔ ⊢ ⊨ ⊤ ⊥ □), Wahrheitstafeln mittig
- [x] E215 (22.11.): Handschrift `stil: einheitlich` (Standard) – EINE Hand für Text, Formeln und Tabellen (Schreiber-Profil je Dokument, jedes Zeichen einmalig verformt, Wortgrundlinien, Unterschneiden); `stil: ki` = KI-Modell für freien Fließtext
- [x] E316 (18.12.): Edgar als Bedienpult, Etappe 5 von 5 – Hände, die lesen statt fotografieren: `pc_lesen` liefert Knöpfe/Felder/Links eines Fensters mit Nummern (Windows UI Automation), `pc_druecken`/`pc_setzen` handeln ohne Maus (ohne Muster: Klick auf die Mitte mit allen Klick-Prüfungen), danach die neue Liste; Fotos auf Wunsch nur vom Fenster; „Ohne Fragen“ je Programm (Edgars Einstellungen → Am PC): dort ohne „Erlauben“, aber nur in genau diesem Fenster, Fotos nur davon, roter Rahmen, nie Terminals/Browser/Explorer/System/Dorf/Gesperrtes/Dialoge/„Kaufen“/„Löschen“, 5 min Ruhe nach dem Not-Aus; 13 Funde eines unabhängigen Reviews eingearbeitet (u. a. Dialoge des Programms bleiben beim Lesen weg, alte Nummern treffen nie eine andere Zeile, „Kaufen“ auch nicht per Klick/Enter, nie in Passwortfelder) – Programm-Update nötig; der UIA-Teil (`win.rs`) ist nur typgeprüft: Zeile „Fenster lesen“ in Leifs PC-Probe entscheidet
- [x] E317 (18.12.): Codehaus läuft weiter – VS Code bleibt in der App offen, während Leif im Dorf woanders ist (ein Rahmen für die ganze App, „Beenden“ schließt es), und das Terminal in VS Code läuft in tmux auf dem Server: ein `claude` darin arbeitet weiter, auch wenn kein Gerät offen ist (Strg+B D lässt los) – Coding-Image kommt mit dem Deploy; die Claude-Erweiterung in der Seitenleiste hängt weiter am offenen Fenster
- [x] E315 (18.12.): Edgar als Bedienpult, Etappe 4 von 5 – der Kreis: Das Holen-Kürzel nimmt mit, was Leif gerade markiert hat (kopiert selbst, sein Kopiertes liegt danach wieder da), und unter Edgars Textblöcken steht „In <Programm> einfügen“ – ein Tipp setzt den Block ins Fenster, aus dem Leif kam; nie in Terminals/gesperrte Fenster, in VS Code/Fernsteuerungen kein Kopieren und nur eine Zeile, Edgar selbst kommt an die Zwischenablage nicht heran (auch nicht über Strg+C/V); Schalter „Markiertes mitnehmen“; dazu „Nach Update suchen“ in Edgars Einstellungen (holt die neue Programm-Version sofort statt im 6-h-Takt); nach Leifs erstem Steam-Versuch: Schwarz nur noch, wo ein gesperrtes Fenster wirklich zu sehen ist (vorher schwärzte ein Dorf hinter Steam alles), Dorf und Edgar nicht mehr gesperrt (Edgars eigenes Fenster fasst er weiter nie an), Anfragen für die Hände nach 30 s ohne Antwort am PC auch per Telegram; 16 Funde eines unabhängigen Reviews eingearbeitet – Programm-Update nötig; unter Xvfb mit echtem Fenster geprüft, der Windows-Teil (Änderungszähler, Fensterklasse, Tasten losgelassen) nur übersetzt: Zeile „Markiertes“ in Leifs PC-Probe. Es folgt E316 Fenster als Text
- [x] E314 (18.12.): Edgar als Bedienpult, Etappe 3 von 5 – Sofort-Spur: eindeutige Kurzbefehle („pause“, „lauter“, „spotify leiser“, „hol spotify“, „start steam“, „timer 10“, „todo …“, „zeig mixer“) erledigt das Programm ohne Modell, auch per Sprache und Telegram und während Edgar arbeitet; Griffbrett: die Knöpfe über der Eingabe handeln direkt, eigene Knöpfe legt Edgar an (`knopf_anlegen`), Leif bestätigt, was das Programm beschreibt; Fehlerzeile im vollen Verlauf nicht mehr gequetscht; 23 Funde eines unabhängigen Reviews eingearbeitet (u. a. Pomodoro-Knopf setzt einen laufenden nicht zurück, ein Wort nach Edgars Frage ist eine Antwort, Vorschlag kann nicht unter dem Finger wechseln, Weitergeleitetes erreicht Edgar per Telegram nie) – Programm-Update nötig; Musik/Mixer/Fenster hängen weiter an `win.rs` (nur übersetzt). Es folgen E315 Einfügen, E316 Fenster als Text
- [x] E313 (18.12.): Edgar als Bedienpult, Etappe 2 von 5 – Widgets: Edgar schreibt kleine Seiten (HTML/CSS/JS) und zeigt sie auf der Bühne, sie bleiben im Regal (Knopf „Widgets“, ohne Modell); mitgeliefert Musik und Lautstärke-Mixer; Bildschirmfoto mit markierter Stelle. Widgets laufen im Käfig (kein Netz, kein Zugriff aufs Fenster, Rechte je Widget, Programme/Seiten erst nach „Erlauben“), Selbstprüfung bei jedem Start – anders als im Plan mit Rechner `kaefig`, Einmal-Karten und Kanarienvogel (unter Windows wäre `localhost` offen gewesen). Programm-Update nötig; der Käfig ist unter Linux (echtes Webview) und Chromium geprüft, unter Windows nie gelaufen: Die Zeile „Widgets“ in Leifs PC-Probe entscheidet. Es folgen E314 Griffbrett/Sofort-Spur, E315 Einfügen, E316 Fenster als Text
- [x] E312 (18.12.): Edgar als Bedienpult, Etappe 1 von 5 – direkte Griffe ohne Erlaubnis (Musik, Lautstärke/Mixer, Seite öffnen, Fenster holen), `pc_folge` (mehrere Schritte, ein Foto), immer Opus, Lage-Block vor jeder Nachricht (die CLI friert den Systemprompt ein), PC-Probe mit Bericht – Programm-Update nötig; der Windows-Teil (`edgar/win.rs`) ist nur übersetzt, nie ausgeführt: Leifs PC-Probe entscheidet. Es folgen E313 Widgets, E314 Griffbrett/Sofort-Spur, E315 Einfügen, E316 Fenster als Text
- [x] E311 (17.12.): Edgar nützlicher ohne Zumüllen – Hinweise über der Eingabe (Termin gleich, Frist heute, Freigabe, wichtige Mail, Bürgermeister fertig; je einmal, höchstens drei, ohne KI), Vault suchen/lesen, Kürzel Strg+Umschalt+Alt+E (Edgar holen + Kopiertes mitgeben) und Strg+Umschalt+Alt+S (sprechen, Spracherkennung des Dorfs) – Programm-Update nötig, Mikrofon und Zwischenablage am echten Windows-PC abzunehmen
- [x] E310 (17.12.): Edgars Weg-Modus – „Ich gehe“ oder 10 min Leerlauf → Edgar meldet sich per Telegram, Aufträge per `/edgar` oder Antwort, PC-Erlaubnis per signiertem Knopf (10 min, genau einmal), memory.md/personality.md aus `Rathaus/edgar/` abgeglichen – Programm-Update nötig, Leerlauf und echter Bot am PC abzunehmen
- [x] E309 (17.12.): Edgar ist ein eigenes Programm (Edgar.exe, eigener Installer, läuft neben dem Agentendorf, übernimmt Kopplung und Verlauf), Browser-Edgar entfernt, Gedächtnis/Persönlichkeit über die Geräte-API – Installer kommt mit der CI, Abnahme an Leifs PC steht aus
- [x] E308 (17.12.): Edgar zu finden – Knopf „Edgar“ mit Aufschrift, Einstellungen „Edgar & Geräte“ mit Schritten und Code, `Rathaus/edgar/memory.md` + `personality.md` (Umbenennung von gedaechtnis.md), Dorf-Edgar verweist bei PC-Wünschen auf den Programm-Edgar, Status-Spalte bei wenig Höhe repariert; als Nächstes E309 Edgar als eigenes Programm, dann E310 Weg-Modus
- [x] E307 (17.12.): Zwei Tests fester (nur Tests): Rust-Test zum Not-Aus wackelte (Not-Aus und Erlaubnis in derselben Millisekunde), E303-Test ohne `page.clock` (stellt nur das Datum vor) – die CI zu E304 und E305/E306 war an Tests rot, E301–E306 gehen erst mit einem grünen Lauf auf den Server
- [x] E306 (17.12.): Edgars Fenster, achte Runde – Wecker zeigt „in 8 Std. 5 Min.“, Browser-Menü nur auf dem markierten Text selbst, Haken-Fläche bleibt in ihrer Zeile, Schnellknöpfe rollen nicht senkrecht; Funde einer unabhängigen Prüfung zu E305 – Programm-Update nötig
- [x] E305 (17.12.): Edgars Fenster, siebte Runde – Finger-Bedienung (der Edge ist ein Touchscreen): Trefferflächen ab 44 px ohne das Bild zu ändern, kein hängendes „Maus drüber“ nach einem Tipp, kein Zoomen mit zwei Fingern, kein Browser-Menü (außer im Textfeld und auf markiertem Text) – Programm-Update nötig, Abnahme am echten Edge steht aus
- [x] E304 (17.12.): Edgars Fenster, sechste Runde – Schreibtisch-Prüfung für Windows: PC-Hände DPI-bewusst (Klicks lagen bei 125/150 % daneben), Not-Aus jetzt **Strg+Umschalt+Alt+Leertaste** (Strg+Alt = AltGr), Klick trotz Edgars eigenem Fenster vorn, Epic-Adressen in Anführungszeichen, claude-Ausgabe ohne UTF-8-Abbruch; Pomodoro mit Balken – Programm-Update nötig, weiter ungeprüft am echten Windows-PC
- [x] E303 (17.12.): Edgars Fenster, fünfte Runde – „Heute“ in Abschnitten (Termine · To-dos · Gewohnheiten, Gewohnheit abhaken), eben Abgehaktes bleibt 3 min stehen und lässt sich zurücknehmen (das Dorf nennt nur offene To-dos), Fälligkeit in Worten statt als Datum, vergangene Termine blass, Klingel-Titel ohne Zeichen; alle Karten gegen `geraete.ts` gelesen; 8 Funde eines dritten Reviews (u. a. keine doppelte Ausführung nach einer Zeitüberschreitung – Programm und Dorf) – Programm-Update nötig
- [x] E302 (17.12.): Edgars Fenster, vierte Runde – To-dos lassen sich abhaken (die Kennung ist der Vault-Pfad; vorher immer „id ungültig“), Uhren-Karte ohne ständigen Neuaufbau, Stoppuhr zählt, Karte gewinnt gegen das Live-Bild, Stopp/Not-Aus ohne Hänger unter Windows (eigener Faden, `claude.cmd` direkt – ungeprüft am echten PC), „Neu anfangen“ mitten im Zug, eine offene Verbindung zum Dorf, Ruhe im Leerlauf; 15 Funde eines dritten Reviews – Programm-Update nötig
- [x] E301 (17.12.): Edgars Fenster, dritte Runde – Karten stehen sofort da (Gedächtnis, Platzhalter, Schilder), Leif kann hochrollen, während eine Antwort fließt, Stopp ohne Fehlerzeile auch unter Windows (`taskkill /T`, ungeprüft am echten PC), langsames Dorf, 18 Funde eines zweiten Reviews; Schonung der Figur + geduldigere Tests, weil die CI zu E299 einmal an einem langsamen Rechner scheiterte (E300 lief grün) – Programm-Update nötig
- [x] E300 (17.12.): Edgars Fenster, zweite Runde – Ruhe-Bühne mit Uhr und „Heute“, kleine Fenster, Haken springen sofort um, Zeitmarken, „Zum Ende“, Adressen als Links, Code kopieren, Figur nickt; 18 Funde eines unabhängigen Reviews behoben (Abfrage-Schleife kann nicht mehr stehen bleiben, Markdown-Endlosschleife, Schonung, WebGL-Verlust, modale Blätter, Fenster lädt nur `/edgar/`) – Programm-Update nötig
- [x] E299 (17.12.): Edgars Fenster im Apple-Look – 3D-Figur (three.js, weiche Bewegungen, winkt, denkt, arbeitet am Tablet, freut sich, schläft), hell/dunkel und Schriftgröße, eigene Symbole statt Emoji, eigene Rückfragen; Nachrichten stehen sofort da, Antworten fließen, das Fenster wartet auf Neues statt im Takt zu fragen – Programm-Update nötig, Abnahme am echten Edge steht aus. Rechenraum-Dockerfile lässt sich derzeit nicht neu bauen (Parakeet-Archiv, siehe ENTSCHEIDUNGEN „Nachtrag Deploy“: vor dem nächsten Umbau `git show e650daf -- apps/rechenraum/Dockerfile | git apply`, Server braucht dann ~8 GB frei)
- [x] E298 (16.12.): Edgars Hände am PC (Etappe 2 von 4) – Programme/Spiele aus der eigenen Liste starten (Steam, Epic, Startmenü), Bildschirm ansehen, klicken, tippen, Tasten nur nach „Erlauben“ auf dem Edge (je Vorhaben ≤ 30 min, freie Hand ≤ 60 min nur über ⚙), Not-Aus Strg+Umschalt+Alt+Leertaste (seit E304)/Maus-Ecke/■, Sperrliste mit Schwärzen, roter Rahmen, Protokoll mit Fotos (7 Tage) – Programm-Update nötig, echte Läufe an Leifs Windows-PC stehen aus
- [x] E297 (16.12.): Edgar als eigenes Programmteil – lebt als Figur im lokalen Fenster auf dem Edge, denkt über Leifs Abo (`claude` am PC), bedient das Dorf über die Geräte-API (koppeln wie der Cardputer), zeigt Karten auf seiner Bühne; Etappe 1 von 4 (PC-Hände, Weg-Modus, mehr Leben folgen) – echte Läufe mit dem Abo und Abnahme am Edge stehen aus
- [x] E296 (16.12.): Edge-Fenster mit Edgar – Knopf (nur PC) öffnet ein zweites Fenster für den Xeneon Edge (Programm: randlos auf dem Edge), darin EIN Chat mit Edgar, der Kurzes selbst erledigt, Dinge groß auf der Bühne zeigt (Dateien, Uhren, To-dos, Termine, Diagramme, Tafel …) und Größeres ans Rathaus gibt (meldet sich, wenn fertig); quer Status · Chat · Bühne, hochkant untereinander; ersetzt E293 – Programm-Update und Abnahme am echten Edge stehen aus
- [x] E295 (11.12.): Atelier-Vorschauen aus Openverse – Bildabrufe mit `Accept: */*` (Openverse antwortete auf `image/…` bei vielen Flickr-Bildern mit 406), Kachel ohne Vorschau zeigt den Titel
- [x] E294 (10.12.): Formeln in jedem Chat mit KaTeX ($…$, $$…$$; Agenten schreiben Mathe immer als LaTeX), Bibliothekar-Fenster aufgeräumt (Verlauf scrollt, Eingabe fest unten)
- [x] E293 (10.12., ersetzt durch E296): Xeneon-Edge-Modus – Knopf neben Ablage/Hell-Dunkel (Dorf + Apple): Normal · quer (2560×720: Navigation links, PDF-Seiten nebeneinander, Text in Spalten, Chat + Datei Seite an Seite, Heute in Spalten) · hochkant (720×2560: einspaltig, Datei unter dem Chat) · automatisch nach Fensterform; nur dieses Gerät – Abnahme am echten Edge steht aus
- [x] E292 (09.12.): Atelier „＋ Bild“ – Bilder im Internet suchen (Openverse, freie CC-Bilder, landen mit Lizenz-Notiz in Atelier/bilder/internet/), Sticker-Packs (OpenMoji), als neue Ebene in die Mitte + gleich transformieren, „Hintergrund gleich entfernen“ mit besserem Modell (IS-Net) – Rechenraum-Image (+176 MB) kommt mit dem Deploy, Abnahme am Gerät steht aus
- [x] E291 (09.12.): Reader mit schwebender Schnellleiste unten (Text · Stift · Radierer), Fensterleiste klebt beim Scrollen oben (Dorf + Apple)
- [x] E290 (09.12.): Turnier-Regeln wie in „Grok Arena 3“ – Pflicht je Runde mit Last Call, mindestHaltenBisPflicht, trailAbProzent, glockeZurRunde, Crowd-Cap der Gruppe mit Überlauf (`hafen_gruppe_einstellen`), junge Coins, LLM-Budget je Bot/Gruppe, Rangliste nach Netto je Runde – an den 40 Bots einzuschalten und auf dem Server abzunehmen
- [x] E289 (09.12.): Diktieren – 🎤 in Chat, Schreibtisch und Eingang; Browser nimmt auf → WAV → `/api/sprache` (Rechenraum/Parakeet wie Cardputer), Text kommt zum Prüfen ins Feld – Abnahme am iPhone/Mac steht aus
- [x] E288 (09.12.): Spielbericht nach jeder Partie – jeder Zug beider Seiten mit Klasse (Brillant … Patzer, Buchzug, Verpasst) und geprüfter Erklärung, Genauigkeit beidseitig und je Phase, Variante zeigen, Nochmal versuchen, Tasten ← →; im PGN als NAG/Kommentar/[%eval]; auch für alte Partien (Reiter Partien); keine Elo-Schätzung
- [x] E287 (08.12.): Gegner in ihrer Stärke – Maia würfelt nur unter fast gleich naheliegenden Zügen (keine zufälligen 3-%-Patzer), Stockfish ab 1320 mit geeichtem `UCI_Elo` (`AnalyseAuftrag.staerke`, nur für den Gegnerzug), Schieber bis 2800 – Rechenraum-Image kommt mit dem Deploy
- [x] E286 (08.12.): Schach-Erklärungen nachprüfbar – Schach wird erwähnt (mit Abwehrzügen), Motive nur, wenn die Engine-Variante Material gewinnt/kostet, `satzPruefen`, tiefer rechnen, „Erklär's mir“ mit allen Fakten, Maia-Satz (`/api/schach/maia/anteil`); Western: Türen/Fenster vor der Scheinfassade (`zf`)
- [x] E285 (08.12.): Alte Chats bekommen neue Werkzeuge – Bürgermeister seine aktuelle Liste, Hafen/Schach die ganze Gruppe (`werkzeugeNachziehen`); der Bürgermeister-Chat kannte hafen_bots_anlegen sonst nie
- [x] E284 (08.12.): Schachhaus mit eigenem 3D-Modell in allen 14 Stilen (Turm-Figur, Gartenschach, Springer als Wetterfahne – je Welt umgedeutet), `schachfigur` in modelle.ts
- [x] E283 (08.12.): Töne im Schachhaus – Zug, Schlagen, Rochade, Schach, Matt-Fanfare, Ende, Rätsel daneben; selbst erzeugt mit WebAudio (schach/klang.ts), an/aus je Gerät
- [x] E282 (08.12.): Schachhaus repariert – Stockfish lud hinter dem Service Worker nie (#-Anhang ging verloren → globIgnores), Engine-Ausfall sofort gemeldet + Neustart + „Nochmal versuchen“, Matt ohne Engine erkannt, Lichess-Datei mit zstd-Skippable-Frame, Brett größer/verstellbar, Endspiel-Karten im Apple-Design
- [x] E279–E281 (08.12.): Schachhaus – Spielen gegen Stockfish (im Browser) oder Maia (menschlich, 1100–1900, im Rechenraum) mit Urteil je Zug, gestuften Tipps, „Was droht?“, Lernmodus, Nachbesprechung + Trainer-Chat; alle Partien als PGN; Fehlerkatalog, Rätsel aus eigenen Fehlern (SM-2) + Lichess-Rätsel mit Rätsel-Elo; Eröffnungen/Repertoire, Endspiel-Trainer mit Tablebase, Trainingsplan montags – Rechenraum-Image mit Maia kommt mit dem Deploy, Lichess-Import und echte Läufe auf dem Server abzunehmen
- [x] E275–E278 (08.12.): „Letzte Chats“ repariert; web_rendern (eigener Renderer-Container, Netzsperre, eingebettetes JSON → Ablage); Hafen-Markt dex (DexScreener + GeckoTerminal, Bausteine wie im Turnier „Grok Arena“, Backtest im Worker); X-Buzz (X-API Counts, `dorf krypto-x-einrichten`); Gruppe turnier (≤ 50 Paper-Bots, `hafen_bots_anlegen`, Brief → LLM in der Persönlichkeit, 0,10 $/Bot/Tag) – echte dex-Läufe, X-Schlüssel und das Nachbauen der 40 Bots auf dem Server abzunehmen
- [x] E274 (07.12.): Fable nirgends mehr – groß = Opus xhigh (Vorlage, Leifs modelle.md einmal umgestellt, bestehende Chats per Migration); Modell-Limit → einmal eine Stufe tiefer weitermachen, Fehlertext deutsch statt „success: …“; Deploy prüft vorher den Platz, schreibt Geheimnis-Dateien nie halb, behält 2 Versionen und räumt ungenutzte Images auf
- [x] E273 (06.12.): Parakeet v3 schreibt ab (Cardputer, Telegram-Sprachnachrichten, Audio/Video) – schneller, ohne „* Musik *“ bei Stille, 25 Sprachen von selbst; whisper als Rückfall; Rechenraum 2 GB – Image (+~700 MB) kommt mit dem Deploy, Abnahme mit echten Aufnahmen steht aus
- [x] E272 (06.12.): Reader mit dem Apple Pencil wie GoodNotes – Pencil schreibt, Finger verschiebt/zoomt, Handballen ignoriert, ↶/↷ statt Karte nach jedem Strich, Radierer, Strichstärken, automatisch speichern (gebündelt: ein Archiv/Rückgängig je 15 min) – Rechenraum-Image kommt mit dem Deploy, Abnahme am iPad steht aus
- [x] E271 (04.12.): Cardputer 1.4.0 – Mikrofon-Test mit Messwerten (Sprache/Ruhe/Abstand in dB, Übersteuerung, Codec-Rückmeldung); Server gibt whisper Deutsch vor (`GERAET_SPRACHE`), Knacks-fester Pegel, erfundene Sätze verworfen; FluidVoice geprüft (nur das Modell Parakeet v3 käme für den Server in Frage, eigene Etappe) – nie am Gerät gelaufen
- [x] E270 (04.12.): Dorf-Stile – 13 neue Welten (Mittelalter, Neonstadt, Raumstation, Planeten, Western, Piraten, Rom, Japan, Ägypten, Atlantis, Märchen, Wikinger, Steampunk) + Klassisch überarbeitet; alles detailreicher und lebendig (bewegte Teile, Figuren mit Kopf-Gelenk, Bewohner); Umschalter in Einstellungen und 🎭 im Dorf – Abnahme an Leifs Geräten (Leistung am Handy) steht aus
- [x] E269 (04.12.): Plakette „Letzte Chats“ verschwindet beim Öffnen (chatDetail liefert ungelesen), Schreibtisch nach letzter Nachricht sortiert
- [x] E268 (03.12.): Apple-Look nachgebessert – „Aus Ablage“ als Symbol-Knopf neben „+“, Saxo-Kopf in einer Zeile, Reader-Farbpunkte rund + Segment-Werkzeuge, rote Plakette an „Letzte Chats“
- [x] E264–E267 (03.12.): Effektiver arbeiten – Ungelesen + Chats anheften/umbenennen/archivieren, „Wartet auf dich“ (Startseite wählbar), ein Eingang für alles (Taste E, rät ohne KI) + Auftrags-Vorlagen mit Vorschlägen, geführte Wochenreview mit Aufräum-Schritt (Stand auf dem Server), Nutzung zählen + Gebäude/Reiter ausblenden – Nutzungszahlen erst nach Wochen aussagekräftig
- [x] E262 (03.12.): Apps über MCP – Notion, Todoist (OAuth), GitHub, Zapier (Token) oder eigene Adresse; Werkzeuge für Bürgermeister/Aktionen mit Hülle und Log, Schreiben direkt (Leifs Entscheidung, kein Rückgängig; je App Freigabe/nie), Rathaus → Apps + Morgenzeitung – echte Anmeldungen auf dem Server abzunehmen
- [x] E263 (03.12.): Chats nach letzter Aktivität (auch Gebäude und Letzte Chats), Suche in Titeln und Nachrichten mit Trefferstelle
- [x] E257–E261 (02.12.): Fenster/Tabs, Zwischenablage, Reader wie Acrobat (PDF markieren/Text ändern über PyMuPDF im Rechenraum, Word, Vollbild), Bibliothekar (Fenster an der Auswahl, stelle_aendern, nächtliches Sortieren mit Sperrliste und Rückgängig), Tastenkürzel für hunderte Befehle inkl. Maustasten – Rechenraum-Image kommt mit dem Deploy; echte Läufe des Bibliothekars und PDF-Änderungen an Leifs Dateien abzunehmen
- [x] E256 (02.12.): Börse – Rest heißt „nicht durch Kurse erklärt“ (das Dorf kennt keine Einzahlungen), Aufschlüsselung Bargeld / Käufe / Geld von außen / außerhalb der eigenen Stände (`restAufschluesseln`)
- [x] E255 (02.12.): Sparplan-Rechner mit Kurs- und Dividendenrendite getrennt + Häkchen „Thesaurierend“ (Dividenden wachsen mit bzw. werden ausgeschüttet), Vergleich mit der anderen Variante
- [x] E254 (02.12.): Börse – Kursgewinn auch nach Saxos letztem Rendite-Tag aus den Positionen (gleiche Stückzahl, Einzahlungen/Käufe zählen nicht; `renditeFortsetzen`/`kursGewinn`), Datenstand unter dem Diagramm, Kerzen-Takt wählbar inkl. 30 min, Auto nie feiner als die Daten
- [x] E253 (01.12.): Börse – Kursgewinn getrennt von Ein-/Auszahlungen (Prozent und Betrag passen zusammen), 24 h aus Saxo-Zwischenständen (alle 30 min, 8 Tage, `saxo_stunden`), Kerzen-Ansicht (Takt nach Spanne, Dochte aus Zwischenständen)
- [x] E252 (29.11.): Werft – Lern-Bot (Thompson Sampling über Varianten, vortrainieren per Backtest), Vorlagen (Abschluss-Jäger, Schwarm-Folger, Volatil-Momentum, Bandit-Lerner), Bausteine Kurven-Fortschritt/Schwarm/Stopps nach Schwankung/Zeit-Stopp, Profil je Position, hafen_vorlagen/hafen_lernbot, Werft-Tafel im Terminal – nur Paper, Gewinn nicht versprochen
- [x] E251 (28.11.): Bewertungs-Formatierer fest (prozent/usd, 12 % CPU), Echtzeit-Strom-Status in `/diagnose`
- [x] E250 (28.11.): Der echte Kryptowerk-Hänger – `tagIn` baute je Aufruf einen Intl-Formatierer, `heute()` rief es je Equity-Minute (60 % der CPU laut Diagnose); ein gemeinsamer Formatierer (36× schneller) + Halbierung
- [x] E249 (28.11.): Diagnose im Kryptowerk – `GET /diagnose` (Zähler + CPU-Profil über den Inspector, Eigenzeit je Funktion) zur Fehlersuche auf dem Server
- [x] E248 (28.11.): Kryptowerk „nicht erreichbar“ – jeder Echtzeit-Kurs las ohne Index alle Positionen aller Zeiten (Antwort 40–50 s); Teilindex `positionen_offen` + `trades_position` + `tokens_erstellt`, Warnung im Log, wenn die Ereignisschleife > 2 s hängt
- [x] E247 (26.11.): RL-Agent staffelt den Einsatz nach Sicherheit (Signal über der gelernten Schwelle, × (1 − 💥)) und vorhergesagtem Kurs nach Gebühren – 20–100 % der Positionsgröße, nie über die Bot-Grenzen (`rlEinsatz`); Zeitraffer vergleicht mit gleich großem Einsatz
- [x] E246 (26.11.): RL-Agent lernt seinen Einstieg selbst – Signal + Schwelle im Zeitraffer auf Hälfte 1 der Testdaten gewählt, auf Hälfte 2 geprüft (`rlEinstiegWaehlen`, `RlModell.einstieg`), gilt im Zeitraffer und live vor p ≥ 0,6/🚀 ≥ 0,3 (kaufte sonst nie); Paper, auch unbestätigt aktiv, ehrlich angezeigt
- [x] E245 (26.11.): Arbeitsanweisungen im Chat ausgeblendet (`anzeige` = nur Leifs Eingabe, Anweisung zugeklappt, ans Modell unverändert) + „Letzte Chats“ in der Kopfleiste (Dorf + Apple, `GET /api/chats/letzte`, ohne System-Chats)
- [x] E244 (26.11.): Hype-Signale je Bot abhakbar (`regeln.signale`): 🔥 DexScreener-Boost/Profil, 🔗 Socials (Pump.fun-Metadaten nur über IPFS/Pinata + DexScreener-Links), 🐋 Smart Money (frühe Käufer über Helius, `smart.ts`, Tagesgrenze, Ergebnisse aus eigenen Kursen) – Punkte, LLM, Terminal; 3 neue Muster-Merkmale (Modelle lernen neu)
- [x] E243 (26.11.): Ertrags-Modell (Meta-Labeling: `ertrag`/`ertragWert` – lohnt sich ein Kauf jetzt nach allen Gebühren mit den Standard-Ausstiegen, Kaufschwelle auf Test-Hälfte 1 gewählt und auf Hälfte 2 geprüft) für Muster-Schicht und RL; RL repariert: Einstieg nach Regel (Ertrags-Modell), gelernt wird nur der Ausstieg
- [x] E242 (26.11.): Muster-Schicht für Regel-/Prompt-Bots (`regeln.musterSchicht`: 🚀-Kauf nur mit steigender 2–5-min-Vorhersage, Kauf-Sperre bei vorhergesagtem Fall, früher raus, wenn es kurz fällt und lang nicht steigt), Archiv nur mit Labels, Kryptowerk 1152 MB / bis 400 000 Zeitpunkte je Training
- [x] E241 (25.11.): Muster-Modell lernt mit allen Beispielen – Beispiel-Archiv `muster_archiv` (fertige Zeitpunkte bleiben nach den 7 Tagen Ticks, ≤ 1 Mio., ≤ 200 000 je Training), fairer Vergleich (gültiges Modell auf denselben Testdaten), Tafel zeigt gültiges und neuestes Training; „🧠 Muster-RL“ wird einmal von selbst angelegt und handelt live auf Paper
- [x] E240 (25.11.): Zweite Oberfläche „Apple Design“ – Einstellungen → Aussehen → Oberfläche Dorf | Apple (sofort, gemeinsam oder je Gerät); ganze App außer der 3D-Szene im Stil von iOS/macOS (Tab-Leiste/Seitenleiste, Glas nur für Bedienelemente, Inset Grouped, Sheets, eigene Symbole, Systemschrift), Dorf-Design unverändert – Abnahme am iPhone/Mac steht aus
- [x] E239 (25.11.): Muster-Kielwasser `/hafen/muster` – Training im Terminal-Stil: Modelle mit Entscheidung, Verlauf über die Trainings, Lernkurve, Merkmale, RL-Zeitraffer mit Markern, Konsole (`GET /muster/verlauf`, Lernkurve/Kapitalkurve ab dem nächsten Training; Charts in `hafen/chart.tsx`)
- [x] E238 (25.11.): Trainings-Konsole des Muster-Modells (was/warum je Modell, RL-Beispiel-Trades mit Q-Werten; live, `/muster/konsole`, `hafen_muster {konsole: true}`, App „🖥️ Konsole“) + Bots der Agenten in eigenem Abschnitt der Flotte mit Abzeichen
- [x] E237 (25.11.): Kursvorhersage 5 s–5 min mit asymmetrischem Fehler (verpasster Fall 3×) + 🚀/💥-Alarm für RL-Bots und Bots mit musterGewicht > 0; Backtest spielt die Aufzeichnung zeitgenau ab (= Paper), Kurse 10 s/5 Tage; Euro neben jedem SOL-Wert; Agenten 10 Bots + RL, Flotte 20
- [x] E236 (25.11.): Muster-Modell mit 9 Signalen – 🚀 Pump, 💥 Absturz, Hoch/Tief 1 und 5 min, Früh-Modelle (≤ 90 s), je einzeln getestet/aktiv; RL-Bot sieht alles, kein Kauf bei Absturz-Risiko, ab 70 % raus
- [x] E235 (24.11.): Hafen – Muster-Modell (Gradient Boosting auf Strom-Trades, alle 5 h, ehrlicher Zeit-Test mit Token-Bootstrap) + RL-Bot nur Paper mit Nachschuss (nie Gewinn), Muster-Rat im Terminal (Gewicht 0 = nur anzeigen), Muster-Meister alle 5 h – echte Daten/Training auf dem Server abzunehmen
- [x] E234 (24.11.): Hafen – Dev-Historie (Serien-Ersteller sperren), Notausstieg bei großem Einzelverkauf (Strom), Kaufdruck der letzten 60 s (Punkte + Filter), Ergebnis je Tag („Tage im Plus“), Hafenmeister prüft mehrere Backtest-Fenster
- [x] E233 (24.11.): Equity-Kerzen im Terminal wählbar 5 s · 15 s · 1 min · 5 min · 15 min (feine Proben im Speicher, 6 h)
- [x] E232 (24.11.): Echtzeit-Kurse im Hafen über den Helius-WebSocket (Bonding Curve, kostenloser Tarif, Tagesgrenze) – Ausstiege in Sekunden, 5-s-Kerzen im Terminal; Backtest hält das Kryptowerk nicht mehr an – Abnahme mit echtem Helius-Zugang steht aus
- [x] E231 (24.11.): Hafen-Werkzeuge für Agenten – Paper-Bots anlegen/ändern/starten mit „Rückgängig“, Auswertung, Backtest, Not-Aus; Hafenmeister (täglich 06:05: eigene Paper-Bots auswerten, Logbuch, schwächste löschen, leicht abgewandelte Nachfolger – höchstens 6 eigene, 2 Prompt) → „⚓ Hafen“ in der Morgenzeitung – nie scharf/auszahlen, nie Leifs Bots
- [x] E230 (24.11.): Paketwerk – Konsole in der App (Einstellungen → 🧪 Paketwerk), mit der Leif Python-Pakete für den Rechenraum installiert (pip --user, eigener Container mit Internet, Rechenraum liest nur); Agenten schlagen Befehle mit Link vor – Container kommt mit dem Deploy
- [x] E229 (24.11.): Rechenraum mit scikit-learn 1.9.1 (Wheels mit Prüfsumme, Datensätze wie load_wine, Rauchtest mit Random Forest) – Image kommt mit dem Deploy
- [x] E228 (24.11.): Hafen – Paper mit PumpPortal-Gebühr, Umsatz/Gebühren nach Art/CSV, Backtest auf den Aufzeichnungen, Wallet je Bot (verschlüsselt), scharf schalten (Passwort/TOTP, 24 h Paper, Budget), echte Trades über PumpPortal Local + Helius, Not-Aus echt, Auszahlen nur an feste Adresse, dorf krypto-* – echte Trades nie getestet (kein echtes Geld), Abnahme mit kleinem Budget
- [x] E227 (24.11.): Hafen – Krypto-Bots für Pump.fun im Paper Trading (Kryptowerk-Container, PumpPortal/DexScreener/RugCheck, Bonding-Curve-Simulation mit Gebühren/Slippage/Verzögerung/Fehlschlägen, Regel- und Prompt-Bots mit Risk-Gate, Protokoll, Flotte mit Vergleich, Terminal „Kielwasser“, Not-Aus in App und Telegram) – kein Live-Trading; Backtest (K5) und Live (eigene Etappe) offen; Abnahme mit echten Läufen auf dem Server
- [x] E226 (24.11.): Börse – Saxo-Positionen mit 0 € (Saxo meldet MarketValueInBaseCurrency als 0 → Stück × Kurs × Umrechnung bzw. anteilig, „≈“, alte Stände beim Lesen repariert), Hinweis für Teile ohne Linie, Analyse im schmalen Gebäude-Fenster (Container-Query, Fenster scrollte selbst → leerer Bereich)
- [x] E225 (24.11.): Börse – Ähnlichkeit (Korrelation), Einstandslinie, Was-wäre-wenn, Mini-Verläufe, Depot-Ziel, CSV, Telegram /depot; Aussehen – 🌙/☀️-Schnellschalter, Navigation unten, Tafeln Glas/schlicht, Buchstabenabstand, Diagramm-Farben, Meine Looks (/api/aussehen/looks)
- [x] E224 (24.11.): Aussehen – Einstellungen → 🎨 Aussehen: 11 Vorlagen (auch dunkel), 13 Farbrollen, 7 Schriften, Größe/Zeilenabstand, Ecken, Schatten, Rahmen, Knöpfe, Hintergrund, Abstände, Startseite, Breite, Tabellen, Bewegung, automatisch dunkel, eigenes CSS, nur dieses Gerät; stil.css über Variablen (Spiel-Look unverändert)
- [x] E223 (24.11.): Börse – Analyse (alle Zeiträume, jeder Teil ein-/ausblendbar, Kennzahlen, Aufteilung, Gewinner/Verlierer, Monats-Heatmap), Kursverläufe über EODHD (im Tageslimit, Saxo-Symbol → Kürzel), Saxo-Reihe bis 10 Jahre, Rechner (Sparplan, Entnahme, Umschichten, Kosten, Sparziel), Aktien-/ETF-Berater (4 Aktionen, Abo + Web), Beträge verbergen – Abnahme mit echtem Depot steht aus
- [x] E222 (23.11.): Saxo-Tagesstände (letzter Stand je Tag, 120 Tage) → Bewegungen (Wert, Kurs %, Käufe/Verkäufe); depot_lesen/depot_bewegungen für alle Agenten; Aktion Boerse/Depot-Tagesbericht (Di–Sa 05:00, Abo, Web) → „📈 Saxo gestern“ ganz unten in der Morgenzeitung – Abnahme mit echtem Depot steht aus
- [x] E221 (23.11.): Agenten pflegen Leifs Notenliste – noten_lesen/noten_eintragen/noten_entfernen für alle (Uni/noten.md über den Notendienst, „sehr gut“ … „nicht genügend“ → 1–5, mit Rückgängig)
- [x] E220 (23.11.): To-do-Brett zugeklappt (Tags/Knöpfe erst aufgeklappt, Titel klappt auf, „✏️ Bearbeiten“), Standard nach Frist mit Abschnitten (Überfällig … Ohne Datum), Sortierung wählbar, Farbstreifen nach Dringlichkeit; Saxo-Prüfkasten mit „Kopieren“
- [x] E219 (23.11.): Saxo-Anmeldung nachvollziehbar – Saxos Grund in der App, bis zu 5 offene Anmeldungen, Rückleitung als Seite (Cookie kommt mit) direkt zur Börse, Redirect URL zum Vergleichen; Leifs DuckDNS-Adresse aus EINRICHTUNG.md entfernt – Abnahme mit Leifs echtem Login steht aus
- [x] E218 (23.11.): Bürgermeister höchstens 0,50 $ am Tag – Aufwachen über Leifs Abo, automatische Aufrufe mit Haiku 5.5 (ohne fallbacks), harte Tagesgrenze für alles, was noch über die API geht (Post wartet bis morgen, kein Fehlversuch); Leifs Klicks („Schritte vorschlagen“) außerhalb des Budgets – Abnahme mit echten Läufen steht aus
- [x] E217 (22.11.): Neue erfundene Hand – Bewegungsmodell (Sigma-Lognormal) statt verbogener Vorlage, eigene Kleinbuchstaben mit Formvarianten, teilweise verbunden, schlichte Klammern, Grundlinie wandert; Abstand-Profil repariert (lange Linien, Komma/Anführungszeichen) – Rechenraum-Image kommt mit dem Deploy
- [x] E216 (22.11.): Schriftprobe – Leif schreibt die Zeichen in der App (`/schriftprobe`, Stift/Finger), danach schreibt `handschrift_schreiben` in seiner echten Hand (Varianten im Wechsel, Tempo → Strichdicke); erfundene Hand mit Auto-Kerning und Gewohnheiten – Abnahme mit Leifs echter Probe steht aus
