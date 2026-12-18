# Einrichtung – Schritt für Schritt

Einmalig. Danach deployt jeder Push auf `main` automatisch.

## 0. Was du brauchst

- Den Hostinger-VPS (frisch mit **Ubuntu 24.04 LTS** aufgesetzt, Root-Zugang)
- Eine kostenlose DuckDNS-Adresse, z. B. `<dein-name>.duckdns.org` (siehe Schritt 1)
- Dieses Repository als **privates** GitHub-Repo (Konto bitte mit 2FA schützen)
- Auf dem Mac: Terminal mit `ssh`

## 1. DuckDNS-Adresse

1. Auf [duckdns.org](https://www.duckdns.org) mit GitHub oder Google anmelden.
2. Unter *sub domain* einen freien Namen eintragen (z. B. `dorf-xy`) → *add domain*.
3. Bei *current ip* die **IP des VPS** eintragen → *update ip*.

Fertig: `<dein-name>.duckdns.org` zeigt auf den Server. Die VPS-IP ist fest, ein Updater ist nicht nötig. Das HTTPS-Zertifikat holt Caddy automatisch von Let's Encrypt (duckdns.org steht auf der Public-Suffix-Liste, die Zertifikatsgrenzen gelten also nur für deine Adresse).

Das DuckDNS-Token brauchst du **nicht** – bitte nirgends eintragen.

Im Folgenden steht `dorf.deine-domain.de` für deine DuckDNS-Adresse.

## 2. Zwei SSH-Schlüssel auf dem Mac

```bash
ls ~/.ssh/id_ed25519.pub || ssh-keygen -t ed25519
```

```bash
ssh-keygen -t ed25519 -f ~/.ssh/dorf-deploy -N "" -C github-actions
```

Der erste ist **deiner** (Anmeldung am Server). Der zweite gehört **GitHub Actions** und darf auf dem Server nur Deploys abliefern.

## 3. Server einrichten (einmal, ca. 5 Minuten)

Repo auf den Mac holen (falls noch nicht da) und das Skript hochladen:

```bash
scp deploy/bootstrap.sh root@<IP>:
```

```bash
scp ~/.ssh/id_ed25519.pub ~/.ssh/dorf-deploy.pub root@<IP>:
```

```bash
ssh root@<IP> bash bootstrap.sh --benutzer leif --ssh-schluessel id_ed25519.pub --deploy-schluessel dorf-deploy.pub --domain dorf.deine-domain.de
```

Am Ende steht ein **Bericht** (CPU, RAM, empfohlene Parallelität, Werte für GitHub). **Wichtig:** Danach sind Root-Login und Passwort-Login aus. Teste in einem zweiten Terminal `ssh leif@dorf.deine-domain.de`, bevor du die Root-Sitzung schließt. (Notfall-Zugang: die Browser-Konsole im Hostinger-Panel.)

Falls im Hostinger-Panel eine eigene Firewall aktiv ist: Ports 22, 80, 443 und 22000 (TCP+UDP) freigeben.

## 4. GitHub-Secrets

Im Repo: *Settings → Secrets and variables → Actions → New repository secret*

| Name | Wert |
|---|---|
| `DEPLOY_HOST` | `dorf.deine-domain.de` |
| `DEPLOY_USER` | `leif` |
| `DEPLOY_SSH_KEY` | Inhalt von `~/.ssh/dorf-deploy` (der **private** Schlüssel, ohne `.pub`) |
| `DEPLOY_KNOWN_HOSTS` | die Zeile(n) aus dem Bericht von Schritt 3 |

Dann unter *Actions → Prüfen und ausliefern → Run workflow* starten (oder etwas auf `main` pushen).

## 5. Passwort setzen und einloggen

```bash
ssh leif@dorf.deine-domain.de
```

```bash
dorf passwort
```

Mindestens 14 Zeichen. Dann `https://dorf.deine-domain.de` öffnen. In *Einstellungen* kannst du den zweiten Faktor (TOTP) einschalten.

**Aufs Handy:** Seite im Browser öffnen → *Zum Startbildschirm hinzufügen* (iPhone: Teilen-Menü; Android: Menü → *App installieren*).

## 6. Agenten-Motoren anmelden

**claude-code-Motor (dein Max-Abo)** – auf dem Server:

```bash
dorf claude-anmelden
```

Es erscheint ein Link: im Browser öffnen, mit deinem Claude-Konto anmelden, das angezeigte Token kopieren und im Terminal einfügen (Eingabe bleibt unsichtbar). Das Token gilt ein Jahr und liegt nur in `/srv/dorf/werkstatt.env`.

**api-Motor (für alles Automatische)** – API-Schlüssel aus der [Claude Console](https://platform.claude.com) (*API Keys → Create Key*):

```bash
dorf api-schluessel
```

Danach im Rathaus die Aktion **Frage stellen** ausprobieren. Im Chat siehst du Motor, Modell und Token, das Protokoll liegt in `Rathaus/protokolle/`.

## 7. Telegram-Bot (Bürgermeister unterwegs)

Ein **eigener, neuer** Bot – nicht der deines Mail-Assistenten.

1. In Telegram **@BotFather** suchen und öffnen → `/newbot` schicken.
2. Namen eingeben, z. B. `Agentendorf`, dann einen Benutzernamen, der auf `bot` endet, z. B. `leifs_agentendorf_bot`.
3. BotFather zeigt ein **Token** (`123456789:AA…`). Kopieren – und **nur** auf dem Server einfügen:

```bash
dorf telegram-einrichten
```

4. Das Skript bittet dich, dem neuen Bot `/start` zu schicken, zeigt dann deinen Namen und deine Chat-ID – mit `ja` bestätigen.

Danach: Eine Textnachricht an den Bot landet als Aufgabe auf dem Schreibtisch, Freigaben kommen mit Ja/Nein-Knöpfen. Schreibst du innerhalb von 60 Minuten weiter, geht das Gespräch mit dem Bürgermeister weiter. Antwortest du auf eine bestimmte Nachricht, geht es in genau diesem Chat weiter. `/neu` startet eine neue Aufgabe. Weitere Befehle (auch im „/“-Menü des Bots): `/heute` (dein Tag: Wetter, Termine, Fristen), `/fristen` (7 Tage, mit Erledigt-Knöpfen), `/status`, `/freigaben`, `/moodle <Fach> [Frage]`. Nachts (22–7 Uhr) kommt nur Dringendes, der Rest um 7 Uhr gesammelt. Welche Meldungen kommen, stellst du unter **Rathaus → Agenten-Einstellungen → Telegram** ein.

## 8. Uni: Fristen, Pflichttermine und deine Fächer

Die JKU sperrt den Zugang für die Moodle-App. Deshalb holt das Dorf nur die **Termine** automatisch, und zwar aus deinen Google-Kalendern. Folien und Übungsblätter legst du selbst ab.

**Fristen und Pflichttermine (einmalig):** Das Dorf liest die zwei Google-Kalender, die dein Moodle-Fristen-Skript nutzt: **„Moodle-Fristen (automatisch)“** (Abgaben ⏰, Prüfungen 📝, ✅ = erledigt) und **„JKU Pflicht“**. Aus „JKU Pflicht“ nimmt es nur Einträge, die mit `Pflicht:` oder `Prüfung:` beginnen.
1. Im Browser auf calendar.google.com: **Zahnrad → Einstellungen** → links den Kalender wählen → **Kalender integrieren** → **Geheime Adresse im iCal-Format** kopieren. Das machst du für beide Kalender. Die Adressen sind geheim, also nirgends weitergeben.
2. Auf dem Server:
   ```bash
   dorf google-kalender
   ```
   Das Skript fragt drei Adressen nacheinander ab: „Moodle-Fristen (automatisch)“, „JKU Pflicht“ und deinen **Hauptkalender**. Der Hauptkalender ist für die Morgenzeitung und wird nur gelesen, nie gespeichert. Enter ohne Eingabe lässt einen Kalender unverändert. Vor dem Speichern lädt das Skript jeden Kalender einmal zur Probe.
3. In der App: **Uni → Studium → Jetzt abgleichen**. Danach geht es automatisch alle 3 Stunden. Angezeigt wird nur, was gerade läuft oder noch kommt (Pflichttermine der nächsten 7 Tage). Erledigtes hakst du in der Liste ab, oder du setzt wie gewohnt ein ✅ vor den Titel im Google-Kalender. Für nicht Abgehaktes erinnert dich der Telegram-Bot (3 Tage, 1 Tag und 3 Stunden vorher, danach fragt er nach), mit Knopf **✅ Erledigt**.

> Dein Skript schickt weiterhin eigene Erinnerungsmails (8, 4 und 2 Stunden vorher). Willst du nur noch Telegram, setz im Skript `NAG_HOURS: []`. Ein Haken im Dorf landet nicht im Google-Kalender (die geheime Adresse ist nur lesbar).

**Fächer:** **Uni → Studium → Fach anlegen** legt `Uni/faecher/<Fach>/` mit `folien/`, `altklausuren/` und `aufgaben/` an. Dort hinein lädst du die Dateien hoch, in der Bibliothek oder per Obsidian:
- Übungsblätter: je Blatt ein Ordner oder direkt das PDF in `aufgaben/`. Erledigte Blätter verschiebst du nach `aufgaben/erledigt/`, dann bietet „Abgabe bearbeiten“ sie nicht mehr an.
- „Lernen“ liest alles im Fach-Ordner: Folien, Altklausuren, Übungen.

> `dorf moodle-anmelden` (der App-Weg) bleibt im Dorf, falls die JKU den App-Zugang je freischaltet.

**Moodle-Browser (Agent, der Moodle selbst durchsieht):** Ein eigener Container mit Chromium meldet sich mit deinem JKU-Login an und darf **nur lesen**. Abgeben, Formulare senden, „als erledigt markieren“ und Abmelden sind technisch gesperrt, ebenso jede Seite außerhalb von jku.at.
1. Auf dem Server (der Dienst `browser` läuft seit dem Deploy vom 18.11.; `dorf status` zeigt ihn):
   ```bash
   dorf moodle-browser-zugang
   ```
   Das Skript fragt Benutzername (k-Nummer) und Passwort, die Eingabe ist unsichtbar. Gespeichert wird nur in `/srv/dorf/browser.env`, die bekommt allein der Browser-Container. Danach meldet es sich zur Probe an und sagt „angemeldet“ oder warum nicht.
2. Was bei der Probe passieren kann:
   - **„Angemeldet – Dashboard …“**: fertig.
   - **„Anmeldung fehlgeschlagen auf access.jku.at/… – <Meldung der JKU>“**: Benutzername oder Passwort stimmen nicht. Führ den Befehl einfach noch einmal aus.
   - **„… zeigt weiterhin die Gast-Ansicht (Anmeldung endete auf <Seite>)“**: Die JKU hat eine Zwischenseite gezeigt, die der Browser nicht kennt, z. B. eine Einwilligung zur Datenweitergabe. Melde dich einmal normal im Browser bei moodle.jku.at an und bestätige sie dort. Klappt es danach immer noch nicht, schick mir die Meldung.
   - Das Passwort wird nur auf Moodles Login-Seite, bei `shibboleth.im.jku.at` und beim „JKU Login Service“ `access.jku.at` eingetragen. Zieht die JKU ihre Anmeldung auf einen anderen Host um, trägst du ihn in `/srv/dorf/browser.env` als `BROWSER_ANMELDE_HOSTS=moodle.jku.at,<neuer-host>` ein. Liegt er außerhalb von jku.at, gehört er beim nächsten `dorf moodle-browser-zugang` auch unter „Erlaubte Domains“. Bitte nur für die echte JKU-Anmeldung.
3. In der App: **Uni → Aktionen → Moodle durchsehen**. Das Fach wählen und optional eine Frage stellen („Was muss ich bis Donnerstag vorbereiten?“). Der Agent holt neue Folien und Blätter nach `Uni/faecher/<Fach>/moodle/` und schreibt eine Übersicht: was ansteht, was schon abgegeben ist, was du vorbereiten solltest.
4. Unterwegs per Telegram: `/moodle CDA was muss ich bis Donnerstag vorbereiten?` startet dasselbe. Nur `/moodle` zeigt deine Fächer.
5. Auch der Bürgermeister kann das bei seinen Rundgängen als Helfer losschicken (über dein Abo).

### Skills (eigene Aktionen), auch mit Zeitplan

- **In der App:** Gebäude → Aktionen → **„+ Neue Aktion“**. Dort trägst du Name, Anweisung, Werkzeuge, optional einen Zeitplan (z. B. `täglich 06:00`) und eine Ergebnis-Datei ein. „Prüfen“ zeigt die fertige Datei oder den Fehler.
- **In Obsidian:** Vorlage `00_Stadtordnung/aktion-vorlage.md` kopieren nach `<Gebäude>/aktionen/<name>.md`.
- **Per Bürgermeister:** „Leg mir einen Skill an, der …“. Er legt einen Vorschlag zur Freigabe vor, angelegt wird erst nach deinem Ja.
- **Vom Handy:** `/aktion` in Telegram zeigt die Skills, die ohne Eingaben laufen; `/aktion Checkliste` startet einen davon.
- **Mitgeliefert:**
  - **Checkliste** (Bibliothek): täglich 06:00 nach `Bibliothek/00_Checkliste.html`, ältere Fassungen in `Bibliothek/archiv/00_Checkliste/`. Deine Häkchen werden im Dorf gespeichert und beim nächsten Lauf berücksichtigt.
  - **Kursübersicht** (Uni): pro Kurs alle Folien laden und `Uni/faecher/<Kurs>/00_Kursuebersicht.html` schreiben.

### Gedächtnis und Persönlichkeit des Bürgermeisters

- `Rathaus/memory.md`: Hier hält er fest, was er gelernt hat. Du kannst mitschreiben, und alte Fassungen liegen in `Rathaus/archiv/memory/`.
- `Rathaus/personality.md`: So tritt er auf. Änderungen schlägt er nur als Freigabe vor, du kannst sie aber jederzeit selbst bearbeiten.
- Nach deinem Ja zu einer seiner Freigaben und wenn seine Helfer fertig sind, arbeitet er im selben Chat von selbst weiter.
- **Was du noch bestätigst (E185):** nur Pläne, die du selbst wolltest („plan mir …“) oder die sehr groß sind (mehr als 5 Helfer, über 2 $), Skills mit Zeitplan, Termine mit Gästen, Dateien außerhalb des Gebäudes eines Agenten und die Persönlichkeit. Alles andere tut er direkt – unter Rathaus → Freigaben → „Ohne Rückfrage erledigt“ und in Telegram kannst du es mit „↩️ Rückgängig“ zurücknehmen.
- **Im Chat weiterschreiben:** Fällt dir etwas ein, während er arbeitet, schreib es dazu. Es wartet als graue Blase und kommt nach dem aktuellen Schritt dran.
- **Adressbuch:** `Rathaus/kontakte.md` (eine Zeile je Kontakt: `- Name <adresse> · Rolle`). Die Agenten suchen dort, im Posteingang und in deinen gesendeten Mails und tragen neue Adressen selbst ein.
- **Vorgelegte Pläne** nimmt das Dorf automatisch an, wenn du nicht innerhalb von 10 Minuten entscheidest. Einstellbar über `plan_automatisch_nach_minuten` in `00_Stadtordnung/aufwachen.md` (0 = nie). Alle anderen Freigaben warten immer auf dich.

### To-do-Brett (Marktplatz)

- Tippst du im Dorf auf den Marktplatz, siehst du deine To-do-Liste, immer aktuell. Dort kannst du abhaken, anlegen (mit Datum), auf den Titel tippen zum Bearbeiten und löschen.
- In Telegram zeigt `/todo` die Liste mit Abhak-Knöpfen, `/todo Milch kaufen` legt ein To-do an.
- Alle Agenten können To-dos anlegen, abhaken, bearbeiten und löschen. Gelöschtes landet im Papierkorb des Vaults.
- Jedes To-do ist eine Datei in `Marktplatz/todos/`, du kannst sie also auch in Obsidian bearbeiten.

### Hafen: Krypto-Bots (Paper Trading)

- **Einrichten musst du nichts.** Mit dem Deploy legt `dorf` das Geheimnis an (`/srv/dorf/krypto.env`), dazu den Datenordner `/srv/dorf/krypto`, und startet den Container `kryptowerk`. Prüfen: `dorf status`.
- **In der App:** Hafen → Flotte → „+ Neuer Bot“. Jeder Bot startet im **Paper Trading**: echte Live-Daten von Pump.fun, aber nur simulierte Trades mit Gebühren, Slippage, Verzögerung und Fehlschlägen. Es gibt kein Wallet und keinen Hebel.
- **Terminal:** „Terminal öffnen“ zeigt den Bot live (Kielwasser).
- **Prompt-Bots** brauchen den API-Schlüssel des Dorfs (`dorf api-schluessel`) und kosten höchstens 0,50 $ je Bot und Tag. Das zählt nicht gegen das Tagesbudget für Post und Zeitung.
- **Not-Aus:** In der App gibt es den roten Knopf, in Telegram `/notaus`. Danach in der App „Not-Aus aufheben“ und jeden Bot einzeln starten.
- **Backtest:** Auf der Bot-Karte „Backtest“ wählen. Er spielt die Aufzeichnungen mit genau diesen Regeln ab. Das geht nur mit Regel-Bots und erst, wenn ein paar Stunden aufgezeichnet sind.
- **Scharf schalten (echtes Geld)**, einmalig auf dem Server einrichten:
  1. Auf helius.dev ein kostenloses Konto anlegen und im Dashboard die Mainnet-„RPC URL“ kopieren. Dann `dorf krypto-rpc` ausführen und die URL einfügen.
  2. `dorf krypto-auszahlung <deine Phantom-Adresse>`: Nur dorthin kann das Dorf auszahlen.
  3. `dorf krypto-hauptschluessel`: den Schlüssel im Passwortmanager sichern. Ohne ihn sind die Bot-Wallets nach einem Serverausfall verloren.

  Danach in der App:
  1. Die Wallet-Adresse des Bots kopieren (Bot-Karte, 👛) und aus Phantom SOL schicken, mindestens Budget + 0,02.
  2. „🎯 Scharf schalten“ wählen, ein Budget setzen, Passwort (und Code) eingeben und SCHARF tippen.

  Voraussetzung: Der Bot lief mindestens 24 h im Paper Trading. Fang klein an, denn Verluste sind echt.
- **Zurück:** „Entschärfen“ (geht ohne offene Positionen) und „Auszahlen“, dann geht das ganze Guthaben an deine feste Adresse.
- **Wallet in Phantom übernehmen** (nur auf dem Server): erst `dorf krypto-wallets`, dann `dorf krypto-export <Adresse>`.
- **Noch nicht dabei:** X-Sentiment (bräuchte einen Grok-Schlüssel von xAI) und KOL-Watch (bräuchte einen PumpPortal-Schlüssel mit Wallet, kostet je Nachricht).

### Programme für Mac und Windows

- **Herunterladen:** Einstellungen → Programme (Mac mit Apple Silicon, Windows).
- **Erster Start:** Die Programme sind nicht signiert.
  - Mac: Systemeinstellungen → Datenschutz & Sicherheit → „Dennoch öffnen“.
  - Windows: „Weitere Informationen“ → „Trotzdem ausführen“.
  - Danach fragt das Programm nach der Dorf-Adresse.
- **Bedienung:** Schnelleingabe mit Strg/⌘ + Umschalt + Leertaste. Das Symbol in der Leiste öffnet das Dorf; dort schaltest du auch den Autostart.
- **Updates kommen von selbst** – aber nur, wenn im GitHub-Repo das Secret `TAURI_SIGNING_PRIVATE_KEY` gesetzt ist. Das ist der private Update-Schlüssel, den du von Claude als Datei bekommen hast.
  - Eintragen: GitHub → Repo → Settings → Secrets and variables → Actions → New repository secret, den Inhalt der Datei einfügen.
  - Danach die Datei im Passwortmanager sichern und sonst löschen.

### Edgar – dein Assistent am PC (eigenes Programm, nur Windows)

Edgar läuft neben dem Agentendorf-Programm, auch wenn das Dorf zu ist (E309). Alles steht auch in der App unter Einstellungen → Edgar & Geräte.

1. **Installieren:** Einstellungen → Edgar & Geräte → „Edgar für Windows herunterladen“, starten („Weitere Informationen“ → „Trotzdem ausführen“).
2. **Claude Code mit deinem Abo** (Edgars Kopf): PowerShell öffnen, `irm https://claude.ai/install.ps1 | iex`, danach einmal `claude` starten und anmelden.
   - Meldet der Installer „not in your PATH“: Edgar findet `claude` trotzdem. Zum Anmelden dann `& "$env:USERPROFILE\.local\bin\claude.exe"`.
   - Soll `claude` überall gehen: den ORDNER `C:\Users\<du>\.local\bin` in der Benutzervariable **Path** ergänzen (nicht als eigene Variable „claude“ und nicht mit `claude.exe` am Ende), danach PowerShell neu öffnen.
3. **Koppeln:** In der App „Code holen“, in Edgar Dorf-Adresse und Code eintragen. Lief Edgar vorher im Agentendorf-Programm, übernimmt er Kopplung und Verlauf beim ersten Start von selbst.
4. **Edge:** Läuft der Xeneon Edge als erweiterter Bildschirm, legt sich Edgar beim Start randlos darauf. Er startet beim Anmelden von selbst (abschaltbar über sein Symbol in der Taskleiste).
5. **Weg-Modus mit Telegram (E310):** Bist du weg, meldet sich Edgar in Telegram; du schreibst ihm mit `/edgar …` oder antwortest auf seine Nachricht. Abschalten: Rathaus → Reiter „Agenten“ → Telegram-Schalter „Edgar am PC“. Fragt Edgar am PC nach „Erlauben“ und du tippst nicht binnen 30 Sekunden, kommt die Frage auch so per Telegram – wer zuerst tippt, gilt.
6. **Kürzel (E311):** `Strg+Umschalt+Alt+E` holt Edgar nach vorn und gibt ihm mit, was du gerade markiert hast – ist nichts markiert, was du zuletzt kopiert hast (seit E315, siehe Punkt 10). `Strg+Umschalt+Alt+S` – sprechen, noch einmal drücken zum Senden. Fürs Sprechen braucht Edgar das Mikrofon: Windows-Einstellungen → Datenschutz und Sicherheit → Mikrofon → „Desktop-Apps den Zugriff auf das Mikrofon erlauben“.
7. **PC-Probe (E312):** In Edgars Einstellungen unter „Am PC“ → „PC-Probe“. Sie prüft, ob Bildschirme, Fenster, Musik und Mixer an deinem PC ansprechbar sind, und zeigt einen Bericht zum Kopieren (ohne Fenster- und Liedtitel). Steht irgendwo „FEHLER“: Bericht an Claude schicken. Musik, Lautstärke, „Seite öffnen“ und „Fenster nach vorn“ macht Edgar ohne „Erlauben“.
8. **Widgets (E313):** Der Knopf mit den vier Kästchen oben in Edgars Fenster öffnet das Regal: „Musik“ (Titel, Zurück/Pause/Weiter, Lautstärke) und „Lautstärke“ (Regler je Programm) sind dabei, weitere baut Edgar auf Zuruf („bau mir ein Widget für …“) – sie liegen danach im Regal und gehen ohne ihn. Will ein Widget Programme starten oder Seiten öffnen, fragt es einmal. Widgets laufen in einem Käfig, den Edgar bei jedem Start selbst prüft; das Ergebnis steht in der PC-Probe als Zeile „Widgets“. Steht dort nicht „Käfig dicht“, bleiben Widgets an diesem PC aus: Bericht an Claude schicken.
9. **Griffbrett und Kurzbefehle (E314):** Die Knöpfe über Edgars Eingabe handeln sofort, ohne dass Edgar nachdenkt. Dasselbe gilt für kurze Befehle, getippt oder gesprochen: „pause“, „lauter“, „Spotify leiser“, „hol Spotify“, „start Steam“, „timer 10“, „todo Milch kaufen“, „notiz …“, „zeig Mixer“. Sie stehen als Zeile mit Blitz im Verlauf; alles andere beantwortet Edgar wie bisher (auch ein einzelnes Wort, wenn er dich gerade etwas gefragt hat). „Neu anfangen“ ist kein Not-Aus – dafür gibt es ■ und das Kürzel. Eigene Knöpfe legt Edgar an („mach mir einen Knopf, der Spotify startet und die To-dos zeigt“) – du siehst vorher, was der Knopf tut, und tippst „Anlegen“. Löschen: Einstellungen → Griffbrett.
10. **Markieren → Edgar → Einfügen (E315):** Markier in einem beliebigen Programm einen Text und drück `Strg+Umschalt+Alt+E`. Edgar kommt nach vorn und hat das Markierte als Chip dabei (was du vorher kopiert hattest, liegt danach wieder in der Zwischenablage; im Windows-Verlauf Win+V steht das Markierte trotzdem). Sag ihm, was er damit tun soll („formulier das freundlicher“, „übersetz das“). Unter dem Textblock in seiner Antwort steht „In <Programm> einfügen“: Ein Tipp setzt den Block dort ein, wo dein Cursor steht, und der Knopf zeigt, in welchem Fenster er gelandet ist. Nicht in Terminals, nicht in gesperrten Fenstern (Bank, Passwörter). Im Dorf, in VS Code, anderen Programmen mit eingebautem Terminal und Fernsteuerungen kopiert das Kürzel nicht selbst (dort vorher Strg+C drücken), und eingefügt wird dort nur eine einzelne Zeile – für mehr nimmst du „Kopieren“. Hat das Kürzel nicht selbst kopiert, steht der Grund über der Eingabe. Liegt ein Kennwort aus einem Passwortmanager in der Zwischenablage, fasst das Programm sie nicht an. War etwas Formatiertes in deiner Zwischenablage, ist danach nur noch der reine Text da. Edgar selbst kommt an die Zwischenablage nicht heran – auch Strg+C/V darf er nicht drücken. Abschalten: Edgars Einstellungen → Am PC → „Markiertes mitnehmen“. Ob dein PC alles dafür hergibt, zeigt die PC-Probe in der Zeile „Markiertes“.
11. **Updates:** Edgar holt sich neue Versionen von selbst (kurz nach dem Start, dann alle sechs Stunden) und startet dann neu. Sofort geht es in seinen Einstellungen (Zahnrad) → „Programm“ → **„Nach Update suchen“**: Er sagt, ob es etwas Neues gibt, lädt es und startet neu. Welche Version läuft, steht ganz unten in den Einstellungen. Den Knopf gibt es ab der Version mit E315 – die holst du noch auf dem alten Weg: Edgar über sein Symbol in der Taskleiste beenden und neu starten, nach etwa 20 Sekunden aktualisiert er sich.
12. **Ohne Fragen und Fenster als Text (E316):** In Edgars Einstellungen → „Am PC“ → „Ohne Fragen“ trägst du Programme ein (offene Programme lassen sich antippen), in denen Edgar ohne „Erlauben“ lesen, klicken und tippen darf – zum Beispiel Steam oder Spotify. Er handelt dann nur in genau diesem Fenster, seine Fotos zeigen nur dieses Fenster, und solange er handelt, steht der rote Rahmen. Nie ohne Fragen: Terminals, Browser, Explorer, Systemwerkzeuge, das Dorf, Gesperrtes, Datei-Dialoge und Knöpfe wie „Kaufen“, „Löschen“ oder „Deinstallieren“; nach dem Not-Aus ruht es fünf Minuten. Außerdem liest Edgar Fenster jetzt als Text (Knöpfe, Felder, Links mit Nummern) und drückt sie direkt, statt nach einem Foto zu klicken – schneller und ohne Verklicken. Wo ein Programm nichts preisgibt (Spiele), schaut er wie bisher aufs Foto. Ob das an deinem PC geht, zeigt die PC-Probe in der Zeile „Fenster lesen“ (vorher ein Programm wie Steam oder den Explorer offen haben).

### Etappe 7: Einkaufsladen, Bank, Corpshaus, Börse

- **Einkaufsladen:** Einkaufsliste (auch `/einkauf` in Telegram) und Wunschliste mit „🔎 Preise“. Sonntags kommt der Essensplan; Vorgaben stehen in `Einkaufsladen/einstellungen.md`.
- **Bank:** Exportiere die Umsätze aus dem Online-Banking als CSV und lade sie unter Bank → Konto hoch. PDF-Auszüge gehen auch, die liest ein Agent.
  - Kennt das Dorf das Format nicht, ordnest du die Spalten einmal zu.
  - Budget und Sparziele stellst du in `Bank/einstellungen.md` ein.
- **Corpshaus:** Trag in `Corpshaus/einstellungen.md` die Absender deines Corps (z. B. `@mein-corps.de`) und Stichworte für Kalendertermine ein.
- **Börse:** Leg dir kostenlos ein Konto auf eodhd.com an und kopier den API-Schlüssel aus dem Dashboard. Dann auf dem Server ausführen:

  ```bash
  dorf boerse-schluessel
  ```

  Positionen trägst du unter Börse → Depot ein (ISIN oder Kürzel, Stück, Einstand). Schweizer Werte: Börse „SIX Schweiz (CHF)“, umgerechnet über den EZB-Kurs.

### Saxo: echter Depotwert und Performance (nur lesen)

Das Dorf liest Kontowert, Positionen und Performance direkt aus deinem Saxo-Konto. Handeln kann es nicht: Der Code kennt nur lesende Abfragen, und die App legst du ohne Handelsrecht an. Stand der Saxo-Doku: 18.11.2026.

1. **Entwicklerkonto anlegen.** Auf <https://www.developer.saxo> ein kostenloses Simulationskonto anlegen („Sign up“). Dein normaler Saxo-Login funktioniert dort nicht.
2. **Live-Konto verbinden.** Im Entwicklerportal: Apps → „Live apps“ → mit deinem echten Saxo-Login anmelden. Danach kannst du Apps für dein echtes Konto anlegen.
   - Kommt „Your account is not activated for this platform“: Das Konto ist eventuell nicht ausreichend eingezahlt, oder Saxo Schweiz schaltet die API für dich nicht frei. Dann bitte bei Saxo nachfragen.
3. **Live-App anlegen.**
   - Name: z. B. „Agentendorf“
   - Redirect URL: `https://<deine-dorf-adresse>/api/boerse/saxo/rueckruf` (genau so; `dorf saxo-einrichten` zeigt sie dir an)
   - Grant Type: **Code** (Authorization Code)
   - Handel **nicht** erlauben. Eine App ohne Handelsrecht zeigt Saxo als „NOT enabled for trading“, sie kann nur lesen.
   - Möglicherweise ruft dich der Saxo-Kundendienst zur Bestätigung an. Laut Saxo musst du in der Zwischenzeit nichts tun.
4. **Schlüssel ins Dorf.** App Key und App Secret der App kopieren und auf dem Server eintragen:

   ```bash
   dorf saxo-einrichten
   ```

5. **Verbinden.** In der App unter Börse → Depot auf „Mit Saxo verbinden“ klicken, bei Saxo anmelden. Danach landest du wieder im Dorf.

**Im Alltag:**
- Das Dorf hält die Verbindung selbst am Leben (Saxo-Tokens leben nur 20–40 Minuten) und holt den Stand alle 30 Minuten.
- Die Performance-Kurve kommt einmal am Tag, die Morgenzeitung zeigt den Saxo-Depotwert.
- Bricht die Verbindung ab, schreibt dir das Dorf einmal per Telegram. Dann einfach neu verbinden. Gründe sind z. B. ein Server, der länger als ~40 Minuten aus war, oder neue Saxo-Bedingungen.
- **Zugriff ganz entziehen:** In SaxoTrader unter Konto → Sonstiges → Anwendungszugriff die App entfernen.

## 9. Post: Gmail verbinden (nur Lesen und Entwürfe) – und der Kalender

Das Dorf liest dein Gmail und legt höchstens **Entwürfe** an. Senden kann es nicht, weil die Anmeldung das gar nicht erlaubt.

**Kalender auf dem Marktplatz (E75):** Dieselbe Anmeldung erlaubt auch den Google Kalender. Damit kannst du auf dem Marktplatz Termine ansehen, anlegen, ändern, verschieben und löschen, mit Serien, Erinnerungen und Farben. Einladungen verschickt das Dorf nie, und Agenten können dort nichts eintragen.
- Warst du schon verbunden, dann einmal im Google-Cloud-Projekt unter **APIs & Dienste → Bibliothek** die **Google Calendar API** aktivieren und danach `dorf gmail-anmelden` erneut ausführen. Bei Google alle Haken setzen.
- Bis dahin zeigt der Kalender deine Termine nur zum Lesen, über die geheime iCal-Adresse (`dorf google-kalender`).

**Google-Cloud-Projekt (einmalig, im Browser):**
1. Öffne **console.cloud.google.com** und melde dich mit dem Gmail-Konto an, das das Dorf lesen soll. Leg oben über die Projektauswahl ein **neues Projekt** an, z. B. `Agentendorf`.
2. Unter **APIs & Dienste → Bibliothek** nach **Gmail API** suchen und auf **Aktivieren** klicken.
3. Unter **OAuth-Zustimmungsbildschirm** (teils „Google Auth Platform“) einstellen:
   - Nutzertyp **Extern**, App-Name `Agentendorf`, deine Mail als Kontakt.
   - Bei **Testnutzer** deine Gmail-Adresse eintragen.
   - Bei **Bereiche/Datenzugriff** `.../auth/gmail.readonly` und `.../auth/gmail.compose` hinzufügen.
4. Unter **Clients** (oder „Anmeldedaten → OAuth-Client-ID erstellen“) als Anwendungstyp **Desktop-App** wählen. Notier dir **Client-ID** und **Clientschlüssel**, aber gib sie nirgends weiter.
5. **Wichtig:** Stell die App auf **In Produktion** (Zielgruppe / Veröffentlichungsstatus). Im Status „Testing“ läuft die Anmeldung laut Google-Foren nach 7 Tagen ab. Google zeigt dann beim Anmelden „App nicht überprüft“. Für deine eigene App klickst du auf **Erweitert → Weiter zu Agentendorf**.

**Auf dem Server:**
```bash
dorf gmail-anmelden
```
Das Skript fragt nach Client-ID und Clientschlüssel und zeigt dann eine Google-Adresse. Die öffnest du im Browser, meldest dich an und erlaubst beide Zugriffe. Danach lädt eine Seite, die nicht erreichbar ist (`127.0.0.1`), das ist richtig so. Kopier die **komplette Adresse** aus der Adresszeile und füg sie im Terminal ein.

Danach in der App: **Post → Eingang → Jetzt abholen**. Ab dann holt das Dorf alle 10 Minuten neue Mails ab, ordnet sie mit dem `api`-Motor (kleine Stufe) ein und hält sie knapp in `Post/eingang/` fest. Telegram-Meldungen zu Mails sind aus, solange du sie nicht unter **Rathaus → Agenten-Einstellungen → Telegram** einschaltest.

Meldet das Dorf irgendwann „Google-Anmeldung abgelaufen oder widerrufen“, führst du `dorf gmail-anmelden` noch einmal aus. Passiert das jede Woche, steht das Projekt noch auf „Testing“.

### Morgenzeitung und Aufwachen

Beides läuft ohne Einrichtung, sobald das Dorf läuft:
- **Morgenzeitung** jeden Morgen um 06:30: im Rathaus (Reiter „Morgenzeitung“, dort auch „Jetzt neu erstellen“), in `Rathaus/morgenzeitung/` und per Telegram.
- **Aufwachen** des Bürgermeisters: rund um die Uhr jede Stunde (E56). Die KI kommt nur zum Einsatz, wenn es etwas Neues gibt, und sonst alle 3 Stunden für einen Rundgang. Tagesbudget 5 $ für diese Läufe über den API-Schlüssel; Helfer, die er losschickt, laufen über dein Abo. Einstellbar in `00_Stadtordnung/aufwachen.md`. Nachts (22–7 Uhr) meldet Telegram nur Dringendes, der Rest kommt um 7 Uhr gesammelt. Zum Ausprobieren: Rathaus → Schreibtisch → „Jetzt aufwachen“.
- **Wetter** (Konstanz, Open-Meteo, ohne Konto) erscheint im Dorf und in der Morgenzeitung, ohne Einrichtung. Anderer Ort: `WETTER_ORT` und die Koordinaten in `WETTER_URL` in `/srv/dorf/.env` setzen (Vorlage in `deploy/compose.yml`).

Für die Einleitung der Zeitung und das Einordnen der Mails braucht das Dorf den API-Schlüssel (`dorf api-schluessel`).

## 10. Vault auf Mac und PCs (Syncthing + Obsidian)

1. Syncthing installieren: Mac `brew install --cask syncthing` (oder syncthing.net), Windows: *Syncthing Windows Setup* von syncthing.net/downloads.
2. Geräte-ID des Servers anzeigen:
   ```bash
   dorf syncthing-id
   ```
3. In Syncthing auf dem Mac: *Gerät hinzufügen* → Server-ID eintragen. Die eigene ID des Macs steht unter *Aktionen → ID anzeigen*.
4. Auf dem Server den Mac koppeln:
   ```bash
   dorf syncthing-geraet <ID-DES-MACS> MacBook
   ```
5. Auf dem Mac erscheint die Freigabe „Agentendorf“ → annehmen, Ordner wählen (z. B. `~/Agentendorf`).
6. In Obsidian: *Ordner als Vault öffnen* → diesen Ordner.

Für Windows-PC und -Laptop ebenso. Konflikte überschreibt Syncthing nie. Es legt `…sync-conflict…`-Dateien an, und die App zeigt sie oben rechts an.

> Falls `dorf syncthing-geraet` meldet, dass ein Befehl unbekannt ist (Syncthing ändert seine Kommandozeile gelegentlich), geht es auch über die Oberfläche: `ssh -L 8384:127.0.0.1:8384 leif@dorf.deine-domain.de`, dann im Browser `http://localhost:8384`.

## 11. Backup prüfen (einmal real)

```bash
dorf backup
```

```bash
dorf restore-test
```

Echte Wiederherstellung üben: eine Testdatei im Vault anlegen, `dorf backup`, Datei löschen, dann

```bash
dorf wiederherstellen latest
```

Danach ist die Datei wieder da. Der vorherige Stand liegt unter `/srv/dorf/vault.vor-wiederherstellung-…` und kann danach gelöscht werden.

Ab dann läuft die Sicherung täglich um 03:30. Es bleiben genau die Stände der letzten 7 Tage.

## 12. Codehaus einrichten (VS Code im Browser + Coding-Agenten)

Im Codehaus programmierst du selbst (VS Code im Browser, mit Terminal, Git und Erweiterungen – am PC, Tablet und Handy) und Agenten programmieren selbstständig: Code schreiben, Befehle ausführen, testen, auf GitHub pushen, Pull Requests anlegen und mergen.

**Was du wissen musst, bevor du es einschaltest**

- Der Coding-Container hat Internet, einen GitHub-Zugang und den **ganzen Vault les- und schreibbar** (deine Entscheidung, E191). Die Leine der anderen Agenten gilt dort nicht für das, was ein Agent in der Shell tut.
- Er bekommt **nur** drei Dinge von dir: dein Claude-Abo-Token, ein GitHub-Token, deinen Git-Namen. Sie liegen in `/srv/dorf/coding.env`. API-Schlüssel, Gmail, Telegram, Moodle, Saxo usw. (`/srv/dorf/.env`) kommen nicht hinein.
- VS Code läuft auf einer eigenen Adresse: `code.` vor deiner Dorf-Adresse, z. B. `code.<dein-name>.duckdns.org`. Bei DuckDNS zeigt jede solche Unteradresse von selbst auf deinen Server – du musst nichts anlegen. Hinein kommt nur, wer im Dorf angemeldet ist.

**Schritt 1 – GitHub-Token anlegen** (im Browser)

1. [github.com](https://github.com) → Profilbild → *Settings* → *Developer settings* → *Personal access tokens* → *Fine-grained tokens* → *Generate new token*.
2. *Repository access*: **Only select repositories** – nur die, an denen Agenten arbeiten sollen.
3. *Permissions* → *Repository permissions*: **Contents: Read and write**, **Pull requests: Read and write**, *Metadata: Read-only* (kommt von selbst). Sollen Agenten auch Dateien unter `.github/workflows/` ändern: zusätzlich **Workflows: Read and write**.
4. Ablaufdatum wählen (z. B. 90 Tage), *Generate token*, das Token (`github_pat_…`) kopieren.

> Für Repositories deines Arbeitgebers: nimm ein eigenes Token nur für diese Repositories – und kläre vorher, ob dein Arbeitgeber Code auf einem privaten Server und KI-Agenten daran erlaubt.

**Schritt 2 – auf dem Server einrichten**

```bash
ssh leif@dorf.deine-domain.de
```

```bash
dorf coding-einrichten
```

Der Befehl fragt der Reihe nach:

1. **Claude-Abo:** Enter übernimmt das Token der Werkstatt (aus `dorf claude-anmelden`). Du kannst auch ein eigenes einfügen.
2. **GitHub-Token:** einfügen (unsichtbar). Der Befehl prüft es bei GitHub und zeigt dein Konto.
3. **Name und E-Mail für Commits:** Enter übernimmt Name und die `…@users.noreply.github.com`-Adresse deines GitHub-Kontos.

Das Dorf startet dabei kurz neu.

**Beim ersten Mal fehlt noch das Image** (VS Code, Compiler – rund 0,5 GB). Es wird nur an Server geschickt, auf denen das Codehaus eingeschaltet ist; der Befehl sagt dann „Das Codehaus-Image … kommt mit dem nächsten Deploy“. Also einmal ausliefern: GitHub → Actions → *Prüfen und ausliefern* → *Run workflow* (oder einfach der nächste Push). Danach startet das Codehaus von selbst – `dorf coding-einrichten` musst du nicht wiederholen. Ist das Image schon da, startet das Codehaus sofort.

**Schritt 3 – ausprobieren**

1. In der App: Dorf → **Codehaus** → **VS Code öffnen**. Ein neuer Tab öffnet `https://code.…`; beim allerersten Mal dauert es ein paar Sekunden (Caddy holt das Zertifikat).
2. Im VS-Code-Terminal:

```bash
gh auth status
```

```bash
gh repo clone <dein-konto>/<repository> /arbeit/<repository>
```

3. Zurück im Dorf: Codehaus → *Aktionen* → **Programmieren** → Projektordner und Auftrag eintragen → Starten. Oder dem Bürgermeister schreiben: „Lass im Codehaus im Projekt … Folgendes bauen: …“.

**Gut zu wissen**

- Projekte liegen auf dem Server unter `/srv/dorf/coding/` (im Container `/arbeit/<projekt>`). Sie sind in der täglichen Sicherung – ohne `node_modules`, `.venv` und Zwischenspeicher.
- Lesezeichen für VS Code: `https://dorf.deine-domain.de/api/coding/oeffnen` (führt über deine Dorf-Anmeldung hinein). Meldest du dich im Dorf ab (oder meldest du ein Gerät ab), ist auch VS Code zu – auch schon offene Fenster verlieren sofort die Verbindung. Auf deinen anderen Geräten verbindet sich VS Code dabei kurz neu; Terminals laufen weiter.
- **Läuft weiter, auch ohne Gerät (E317):** In der App bleibt VS Code offen, während du im Dorf woanders bist („Beenden“ auf der VS-Code-Seite schließt es). Das Terminal in VS Code läuft in tmux auf dem Server (Leiste unten: „läuft auf dem Server weiter“). Starte lange Arbeiten – vor allem `claude` – dort: Sie laufen weiter, wenn du die App schließt, das Gerät wechselst oder dich abmeldest; das nächste Terminal hängt sich wieder an. `Strg+B D` lässt los, ohne zu beenden; `exit` beendet. Die Claude-Erweiterung (Seitenleiste) hängt dagegen am offenen VS-Code-Fenster: Schließt du die App oder lädst VS Code neu, hört sie auf. Ein normales Terminal ohne tmux: im Terminal-Menü „+ ▾“ → „bash“.
- Erweiterungen kommen von [open-vsx.org](https://open-vsx.org) (nicht aus Microsofts Marketplace); einige Microsoft-Erweiterungen gibt es dort nicht.
- Der Bürgermeister startet Coding-Helfer von sich aus. Hat die Aufgabe aber Inhalte von außen gesehen – Mails, Webseiten, Moodle, Kalender, eine weitergeleitete Nachricht, hochgeladene Dateien, sein Lagebericht beim Aufwachen oder das Ergebnis eines Helfers, der so etwas gelesen hat –, fragt dich das Dorf einmal (App/Telegram: „Aktion starten: Programmieren …“). So kann kein eingeschleuster Text einen Agenten mit Shell und GitHub-Zugang losschicken. Schreibst du ihm selbst „bau im Codehaus …“, startet der Helfer sofort.
- Wie viele Coding-Agenten gleichzeitig laufen: Rathaus → Agenten-Einstellungen → „Gleichzeitig coding“ (Standard 1, 0 = aus).
- Speicher: Das Codehaus darf 2 GB nutzen. Mehr oder weniger: `CODING_MEM=3g` in `/srv/dorf/.env`, dann `dorf deploy`.
- Andere Adresse für VS Code: `CODING_DOMAIN=…` in `/srv/dorf/.env`, dann `dorf coding-einrichten`.
- Token tauschen (GitHub-Token läuft ab, anderes Abo): `dorf coding-einrichten` noch einmal – Enter behält, was du nicht ändern willst.

```bash
dorf logs coding
```

```bash
dorf coding-aus
```

**Editor direkt im Dorf (E197):** Codehaus → Reiter **Editor** (oder `/codehaus/editor`). Dort hast du ohne zweiten Tab einen Editor wie in VS Code (Reiter, Suchen/Ersetzen, Minimap, hell/dunkel), den Dateibaum deiner Projekte, ein Terminal, Git (Status, Vergleich, Commit, Push/Pull, Branches) und den Coding-Agenten daneben – auch am Handy. Der Editor braucht den Coding-Container in der Fassung ab E197; nach dem Update kommt das neue Image mit demselben Deploy von selbst (bis dahin sagt der Editor „kommt mit dem nächsten Deploy“). VS Code im Browser bleibt daneben bestehen (Erweiterungen, Debugger).

**VS Code in der App und Erweiterungen (E205):** Codehaus → Reiter **VS Code** → „VS Code in der App öffnen“ (oder `/codehaus/vscode`). Das ist dasselbe VS Code wie im eigenen Tab, nur eingebettet – auch im Programm und am Handy. Du musst dafür nichts einrichten; es kommt mit dem Deploy (neues Coding-Image, neuer Caddyfile – Caddy startet dabei einmal kurz neu).

- **Erweiterungen** suchst und installierst du im selben Reiter oder über 🧩 auf der VS-Code-Seite. Quelle ist Open VSX (open-vsx.org). Erweiterungen, die Microsoft nur im eigenen Marketplace anbietet (Pylance, C/C++, Remote, Copilot …), gibt es dort nicht – der Microsoft-Marketplace darf laut seinen Nutzungsbedingungen nur aus Microsoft-Produkten genutzt werden, darum bindet das Dorf ihn nicht an. Bitte auch keine VSIX-Dateien von dort hochladen.
- Erweiterungen laufen mit vollem Zugriff im Codehaus (Shell, Internet, GitHub-Token, Vault). Installiere nur, was du für vertrauenswürdig hältst; „verifiziert“ heißt nur, dass der Herausgeber echt ist, nicht dass jemand den Code geprüft hat.
- Nach dem Installieren: auf der VS-Code-Seite „↻ Neu laden“. Die Erweiterungen wirken nur im VS Code, nicht im schlanken Editor (Reiter „Editor“).
- **Programm am Mac:** Das eingebettete VS Code braucht die neue Programm-Version (aktualisiert sich von selbst). Mit der alten öffnet sich VS Code stattdessen im normalen Browser – das funktioniert auch.
- Bleibt das eingebettete Fenster leer: „↗ in neuem Tab“ geht immer. Hast du mit `CODING_DOMAIN` eine Adresse gewählt, die keine Unteradresse deines Dorfs ist, bietet die App nur den eigenen Tab an (der Browser schickt sonst keine Cookies ins eingebettete Fenster).

`dorf coding-aus` hält das Codehaus an; Projekte, Einstellungen und Token bleiben.

## 13. Atelier: Bilder bearbeiten (und, wenn du willst, generieren)

Das Atelier ist ohne Einrichtung da: Dorf → **Atelier** → **Bildeditor öffnen**. Bilder aus dem Vault öffnest du im Editor (Datei → Öffnen) oder in der Bibliothek über „Im Atelier bearbeiten“.

- **Hintergrund entfernen** und **Hochskalieren** rechnet der Rechenraum auf deinem Server (ohne Internet, ohne Kosten). Die beiden Modelle kommen mit dem nächsten Rechenraum-Image – also mit dem ersten Deploy nach diesem Stand. Bis dahin sind die Menüpunkte ausgegraut und sagen, warum.
- **Bild generieren** und **generatives Füllen** sind freiwillig und brauchen ein (kostenloses) Cloudflare-Konto:
  1. dash.cloudflare.com → anmelden → links *Workers & Pages* → rechts steht die **Konto-ID**.
  2. Profil (oben rechts) → *API-Tokens* → *Token erstellen* → Vorlage **Workers AI** → erstellen und kopieren.
  3. Auf dem Server:

     ```bash
     dorf bilder-einrichten
     ```

  Frei sind 10 000 „Neuronen“ pro Tag (rund 90 Bilder in 1024 × 1024); danach lehnt Cloudflare bis 00:00 UTC ab – es entstehen keine Kosten, solange du keinen Bezahlplan abschließt. Dabei verlässt der Beschreibungstext das Dorf, beim Füllen auch der gewählte Bildausschnitt. Agenten können keine Bilder generieren.

## 14. Paketwerk: Python-Pakete für den Rechenraum selbst installieren

Fehlt einem Agenten im Rechenraum ein Python-Paket, schreibt er dir den Befehl mit Link „Im Paketwerk öffnen“. Einrichten musst du nichts: das Paketwerk kommt mit dem Deploy (eigener Container, gleiches Image wie der Rechenraum).

1. App → Einstellungen → **🧪 Paketwerk** (oder der Link des Agenten).
2. Befehl prüfen, z. B. `pip install statsmodels==0.14.4`, dann **Ausführen**. Die Ausgabe läuft live mit.
3. Fertig – der Rechenraum findet das Paket sofort (ohne Neustart). Dem Agenten im Chat Bescheid geben.

Gut zu wissen:
- Immer mit fester Version installieren (`paket==1.2.3`), dann rechnen Agenten reproduzierbar.
- Entfernen: in der Paketliste „Entfernen“ (oder `pip uninstall -y paket`).
- Geht nur für Python-Pakete mit fertigen Wheels. Braucht etwas einen Compiler oder ein System-Paket (`apt`), sag Bescheid – das kommt dann ins Rechenraum-Image.
- Der Paketordner `/srv/dorf/rechenraum-pakete` ist nicht im Backup; nach einer Wiederherstellung die Befehle einfach noch einmal ausführen.

## Alltag

```bash
dorf status
```

```bash
dorf logs dorf
```

```bash
dorf rollback
```

`dorf hilfe` zeigt alles.
