#!/usr/bin/env bash
# Startet das Programm (Debug) unter Linux mit virtuellem Bildschirm gegen den e2e-Testserver und prüft die Freigaben:
# Die Dorf-Seite darf zaehler_setzen aufrufen, aber nicht adresse_speichern, neu_verbinden oder Plugin-Befehle.
# E309: Danach dasselbe als Programm „Edgar“ (zweite Konfiguration tauri.edgar.conf.json, eigene Kennung und Ordner).
# Braucht: Xvfb, dbus-run-session, laufenden Testserver auf $DORF (Standard http://127.0.0.1:3999).
set -euo pipefail
cd "$(dirname "$0")/../src-tauri"
DORF=${DORF:-http://127.0.0.1:3999}
KONF=$(mktemp -d)
mkdir -p "$KONF/app.agentendorf.dorf"
printf '{"adresse":"%s/","autostart_eingerichtet":true}\n' "$DORF" > "$KONF/app.agentendorf.dorf/einstellungen.json"
BIN=$(mktemp -d)
# beide Programme bauen (dieselbe Crate; TAURI_CONFIG mischt Edgars Konfiguration hinein) und beiseitelegen
cargo build -q && cp target/debug/agentendorf "$BIN/agentendorf"
TAURI_CONFIG="$(cat tauri.edgar.conf.json)" cargo build -q && cp target/debug/agentendorf "$BIN/Edgar"
lauf() { XDG_CONFIG_HOME="$KONF" DORF_PROGRAMM_SELBSTTEST=1 timeout 60 xvfb-run -a dbus-run-session -- "$BIN/${1:-agentendorf}" 2>&1 || true; }
# E309: „Edgar öffnen“ im Dorf startet die gemerkte Edgar-Datei (hier ein Stellvertreter, der nur eine Marke setzt)
mkdir -p "$KONF/app.agentendorf.edgar"
printf '#!/bin/sh\ntouch "%s/edgar-gestartet"\n' "$BIN" > "$BIN/edgar-stellvertreter" && chmod +x "$BIN/edgar-stellvertreter"
printf '%s' "$BIN/edgar-stellvertreter" > "$KONF/app.agentendorf.edgar/programm.txt"
AUS=$(lauf)
echo "$AUS" | grep SELBSTTEST || true
echo "$AUS" | grep -q 'SELBSTTEST zaehler 3' || { echo "FEHLER: erlaubter Befehl kam nicht an"; echo "$AUS" | tail -30; exit 1; }
echo "$AUS" | grep -q 'SELBSTTEST glocke schlag 2' || { echo "FEHLER: Glocke kam nicht an"; echo "$AUS" | tail -30; exit 1; }
echo "$AUS" | grep -q 'SELBSTTEST glocke_stopp' || { echo "FEHLER: glocke_stopp kam nicht an"; echo "$AUS" | tail -30; exit 1; }
echo "$AUS" | grep -q 'SELBSTTEST edge_fenster gestartet' || { echo "FEHLER: edge_fenster startete Edgar nicht"; echo "$AUS" | tail -30; exit 1; }
[ -f "$BIN/edgar-gestartet" ] || { echo "FEHLER: die gemerkte Edgar-Datei wurde nicht gestartet"; exit 1; }
echo "$AUS" | grep -q 'SELBSTTEST zaehler 777' || { echo "FEHLER: ein verbotener Befehl war erlaubt (666) oder der Test lief nicht"; echo "$AUS" | tail -30; exit 1; }
if echo "$AUS" | grep -q 'SELBSTTEST edgar_'; then echo "FEHLER: das Agentendorf-Programm hat Edgars Kern gestartet"; exit 1; fi
grep -q agentendorf "$KONF/app.agentendorf.dorf/programm.txt" || { echo "FEHLER: das Agentendorf-Programm merkt sich seinen Pfad nicht"; exit 1; }
# E297/E309: Edgar als eigenes Programm – übernimmt beim ersten Start die Kopplung aus dem Agentendorf-Programm (dort lief
# er bis E308), öffnet sein Fenster, dessen Seite erreicht ihre Befehle und wartet auf Neues
mkdir -p "$KONF/app.agentendorf.dorf/edgar"
printf '{"dorf":"%s/","token":"%s"}\n' "$DORF" "$(printf 'ab%.0s' $(seq 32))" > "$KONF/app.agentendorf.dorf/edgar/konto.json"
AUS=$(lauf Edgar)
echo "$AUS" | grep SELBSTTEST || true
[ -f "$KONF/app.agentendorf.edgar/edgar/konto.json" ] || { echo "FEHLER: Edgar hat die Kopplung nicht übernommen"; echo "$AUS" | tail -30; exit 1; }
grep -q "$BIN/Edgar" "$KONF/app.agentendorf.edgar/programm.txt" || { echo "FEHLER: Edgar merkt sich seinen Pfad nicht"; exit 1; }
echo "$AUS" | grep -q 'SELBSTTEST edgar_fenster normal' || { echo "FEHLER: Edgars Fenster ging nicht auf"; echo "$AUS" | tail -30; exit 1; }
echo "$AUS" | grep -q 'SELBSTTEST edgar_stand' || { echo "FEHLER: Edgars Seite erreicht ihre Befehle nicht"; echo "$AUS" | tail -30; exit 1; }
# E299: Die neue Seite (Modul, three.js daneben) läuft im echten Webview bis in ihre Warteschleife – auch ohne 3D-Grafik
echo "$AUS" | grep -q 'SELBSTTEST edgar_neues wartet' || { echo "FEHLER: Edgars Seite wartet nicht auf Neues (Skript läuft im Webview nicht durch?)"; echo "$AUS" | tail -30; exit 1; }
# E312: die PC-Probe läuft mit den echten Händen durch (Bildschirm da; Musik und Mixer melden unter Linux ehrlich einen Fehler)
echo "$AUS" | grep -q 'SELBSTTEST probe System:-- claude:FEHLER Bildschirme:ok' || { echo "FEHLER: die PC-Probe lief nicht durch"; echo "$AUS" | tail -30; exit 1; }
echo "$AUS" | grep 'SELBSTTEST probe' | grep -q 'Mixer:FEHLER' || { echo "FEHLER: die PC-Probe meldet den fehlenden Mixer nicht"; echo "$AUS" | tail -30; exit 1; }
# E316: Fenster als Text gibt es nur unter Windows – die Probe sagt es ehrlich (unter Xvfb ein Fehler, kein Absturz)
echo "$AUS" | grep 'SELBSTTEST probe' | grep -q 'Fenster_lesen:FEHLER' || { echo "FEHLER: die PC-Probe hat keine Zeile „Fenster lesen“"; echo "$AUS" | tail -30; exit 1; }
# E313: Der Käfig der Widgets hält am echten Webview – die Probe (Befehle, Netz, Elternfenster, Navigation) kommt nicht
# hinaus. Und die Gegenprobe (dieselbe Probe OHNE Käfig) erreicht den Kanarienvogel: Die Prüfung misst wirklich etwas.
echo "$AUS" | grep -q 'SELBSTTEST kaefig-ergebnis dicht' || { echo "FEHLER: der Käfig der Widgets ist nicht dicht (oder die Probe lief nicht)"; echo "$AUS" | tail -30; exit 1; }
echo "$AUS" | grep 'SELBSTTEST probe' | grep -q 'Widgets:ok' || { echo "FEHLER: die PC-Probe meldet den Käfig nicht als dicht"; echo "$AUS" | tail -30; exit 1; }
echo "$AUS" | grep -q 'SELBSTTEST widget-bruecke mixer lesen mixer' || { echo "FEHLER: ein echtes Widget hat das Programm über die Brücke nicht erreicht"; echo "$AUS" | tail -30; exit 1; }
echo "$AUS" | grep -q 'SELBSTTEST sofort-spur heute zeile' || { echo "FEHLER: ein Kurzbefehl wurde nicht sofort erledigt (Sofort-Spur, E314)"; echo "$AUS" | tail -30; exit 1; }
echo "$AUS" | grep -q 'SELBSTTEST griffbrett todos' || { echo "FEHLER: ein Knopf des Griffbretts hat nichts getan (E314)"; echo "$AUS" | tail -30; exit 1; }
echo "$AUS" | grep -q 'SELBSTTEST kaefig-kontrolle offen:' || { echo "FEHLER: die Gegenprobe ohne Käfig blieb stumm – die Käfig-Prüfung misst nichts"; echo "$AUS" | tail -30; exit 1; }
echo "$AUS" | grep -q 'SELBSTTEST edgar ende' || { echo "FEHLER: Edgar lief nicht bis zum Ende"; echo "$AUS" | tail -30; exit 1; }
if echo "$AUS" | grep -q 'SELBSTTEST zaehler'; then echo "FEHLER: Edgar hat ein Dorf-Fenster geöffnet"; exit 1; fi
# E298: Leif hat Edgar freie Hand gegeben → roter Rahmen um den Bildschirm (Klicks gehen hindurch)
JETZT=$(($(date +%s) * 1000))
printf '{"nonce":"frei-selbsttest","was":"Freie Hand","erteilt":%s,"bis":%s,"frei":true,"abgelehnt":false}\n' "$JETZT" "$((JETZT + 600000))" > "$KONF/app.agentendorf.edgar/edgar/erlaubnis.json"
AUS=$(lauf Edgar)
echo "$AUS" | grep -q 'SELBSTTEST rahmen an' || { echo "FEHLER: der rote Rahmen kam nicht"; echo "$AUS" | tail -30; exit 1; }
# E310: echt gekoppelt – Weg-Modus (Leerlauf nachgestellt) und Gedächtnis-Abgleich mit dem Vault gegen den Testserver
TOKEN=$(python3 - "$DORF" "${DORF_PASSWORT:-e2e-Passwort-sehr-lang-1}" <<'PY'
import json, sys, urllib.request
from http.cookiejar import CookieJar
basis, pw = sys.argv[1], sys.argv[2]
o = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(CookieJar()))
def post(pfad, body, kopf=None):
    r = urllib.request.Request(basis + pfad, json.dumps(body).encode(), {"Content-Type": "application/json", "Origin": basis, **(kopf or {})})
    return json.load(o.open(r))
post("/api/anmeldung", {"passwort": pw})
code = post("/api/geraete/kopplung", {})["code"]
print(post("/api/geraet/koppeln", {"code": code, "name": "Edgar (Selbsttest)"})["token"])
PY
)
[ ${#TOKEN} -ge 32 ] || { echo "FEHLER: Kopplung mit dem Testserver ging nicht"; exit 1; }
printf '{"dorf":"%s/","token":"%s"}\n' "$DORF" "$TOKEN" > "$KONF/app.agentendorf.edgar/edgar/konto.json"
MARKE="selbsttest-$(date +%s)"
printf '# Gedächtnis\n\n- %s: Leif mag Tee und kurze Antworten; Spiele startet er abends über Steam.\n' "$MARKE" > "$KONF/app.agentendorf.edgar/edgar/gedaechtnis.md"
AUS=$(EDGAR_LEERLAUF_MS=700000 lauf Edgar)
echo "$AUS" | grep -E 'SELBSTTEST (weg|abgleich)' || true
echo "$AUS" | grep -q 'SELBSTTEST abgleich Ok(Hochgeladen)' || { echo "FEHLER: Edgars Gedächtnis kam nicht in den Vault"; echo "$AUS" | tail -30; exit 1; }
echo "$AUS" | grep -q 'SELBSTTEST weg gemeldet true' || { echo "FEHLER: der Weg-Modus wurde dem Dorf nicht gemeldet"; echo "$AUS" | tail -30; exit 1; }
geraet() { curl -s -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' "$@"; }
geraet "$DORF/api/geraet/edgar/dateien" | grep -q "$MARKE" || { echo "FEHLER: memory.md im Vault hat Edgars Fassung nicht"; exit 1; }
geraet -X POST -d '{}' "$DORF/api/geraet/edgar/post" | grep -q '"weg":true' || { echo "FEHLER: das Dorf hält Leif nicht für weg"; exit 1; }
[ -s "$KONF/app.agentendorf.edgar/edgar/persoenlichkeit.md" ] || { echo "FEHLER: personality.md kam nicht auf den PC"; exit 1; }
# E311: ein Auftrag an den Bürgermeister (wie über Edgars Werkzeug) – ist er fertig, meldet Edgar es als Hinweis
BM=$(geraet -X POST -H "X-Vorgang: selbsttest-bm-$MARKE" -d '{"text":"Selbsttest: sag kurz Hallo"}' "$DORF/api/geraet/buergermeister" | python3 -c 'import json,sys; print(json.load(sys.stdin)["chatId"])')
for _ in $(seq 1 50); do geraet "$DORF/api/geraet/buergermeister/$BM" | grep -q '"status":"laeuft"' || break; sleep 0.2; done
printf '{"chats":[["%s",%s]]}\n' "$BM" "$(date +%s%3N)" > "$KONF/app.agentendorf.edgar/edgar/auftraege.json"
# zurück am PC (keine Leerlauf-Angabe) → das Dorf erfährt es
AUS=$(lauf Edgar)
echo "$AUS" | grep -q 'SELBSTTEST hinweise 1' || { echo "FEHLER: Edgar hat den fertigen Auftrag nicht als Hinweis bekommen"; echo "$AUS" | tail -30; exit 1; }
grep -q "$BM" "$KONF/app.agentendorf.edgar/edgar/hinweise-gesehen.json" || { echo "FEHLER: der Hinweis wurde nicht als gesehen gemerkt"; exit 1; }
echo "$AUS" | grep -q 'SELBSTTEST weg gemeldet false' || { echo "FEHLER: die Rückkehr wurde dem Dorf nicht gemeldet"; echo "$AUS" | tail -30; exit 1; }
geraet -X POST -d '{}' "$DORF/api/geraet/edgar/post" | grep -q '"weg":false' || { echo "FEHLER: das Dorf hält Leif noch für weg"; exit 1; }
echo "Selbsttest bestanden: erlaubt nur, was freigegeben ist."
