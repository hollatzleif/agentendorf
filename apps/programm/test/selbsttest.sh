#!/usr/bin/env bash
# Startet das Programm (Debug) unter Linux mit virtuellem Bildschirm gegen den e2e-Testserver und prüft die Freigaben:
# Die Dorf-Seite darf zaehler_setzen aufrufen, aber nicht adresse_speichern, neu_verbinden oder Plugin-Befehle.
# Braucht: Xvfb, dbus-run-session, laufenden Testserver auf $DORF (Standard http://127.0.0.1:3999).
set -euo pipefail
cd "$(dirname "$0")/../src-tauri"
DORF=${DORF:-http://127.0.0.1:3999}
KONF=$(mktemp -d)
mkdir -p "$KONF/app.agentendorf.dorf"
printf '{"adresse":"%s/","autostart_eingerichtet":true}\n' "$DORF" > "$KONF/app.agentendorf.dorf/einstellungen.json"
cargo build -q
lauf() { XDG_CONFIG_HOME="$KONF" DORF_PROGRAMM_SELBSTTEST=1 timeout 60 xvfb-run -a dbus-run-session -- ./target/debug/agentendorf 2>&1 || true; }
AUS=$(lauf)
echo "$AUS" | grep SELBSTTEST || true
echo "$AUS" | grep -q 'SELBSTTEST zaehler 3' || { echo "FEHLER: erlaubter Befehl kam nicht an"; echo "$AUS" | tail -30; exit 1; }
echo "$AUS" | grep -q 'SELBSTTEST glocke schlag 2' || { echo "FEHLER: Glocke kam nicht an"; echo "$AUS" | tail -30; exit 1; }
echo "$AUS" | grep -q 'SELBSTTEST glocke_stopp' || { echo "FEHLER: glocke_stopp kam nicht an"; echo "$AUS" | tail -30; exit 1; }
echo "$AUS" | grep -q 'SELBSTTEST edge_fenster normal' || { echo "FEHLER: edge_fenster kam nicht an"; echo "$AUS" | tail -30; exit 1; }
echo "$AUS" | grep -q 'SELBSTTEST zaehler 777' || { echo "FEHLER: ein verbotener Befehl war erlaubt (666) oder der Test lief nicht"; echo "$AUS" | tail -30; exit 1; }
# E297: Edgar gekoppelt → der Edge-Knopf im Dorf öffnet Edgars lokales Fenster; dessen Seite erreicht ihre Befehle,
# die Dorf-Seite weiterhin keinen davon (zaehler 777)
mkdir -p "$KONF/app.agentendorf.dorf/edgar"
printf '{"dorf":"%s/","token":"%s"}\n' "$DORF" "$(printf 'ab%.0s' $(seq 32))" > "$KONF/app.agentendorf.dorf/edgar/konto.json"
AUS=$(lauf)
echo "$AUS" | grep SELBSTTEST || true
echo "$AUS" | grep -q 'SELBSTTEST edgar_fenster normal' || { echo "FEHLER: Edgars Fenster ging nicht auf"; echo "$AUS" | tail -30; exit 1; }
echo "$AUS" | grep -q 'SELBSTTEST edgar_stand' || { echo "FEHLER: Edgars Seite erreicht ihre Befehle nicht"; echo "$AUS" | tail -30; exit 1; }
# E299: Die neue Seite (Modul, three.js daneben) läuft im echten Webview bis in ihre Warteschleife – auch ohne 3D-Grafik
echo "$AUS" | grep -q 'SELBSTTEST edgar_neues wartet' || { echo "FEHLER: Edgars Seite wartet nicht auf Neues (Skript läuft im Webview nicht durch?)"; echo "$AUS" | tail -30; exit 1; }
echo "$AUS" | grep -q 'SELBSTTEST zaehler 777' || { echo "FEHLER: die Dorf-Seite durfte einen verbotenen Befehl (mit Edgar)"; echo "$AUS" | tail -30; exit 1; }
# E298: Leif hat Edgar freie Hand gegeben → roter Rahmen um den Bildschirm (Klicks gehen hindurch)
JETZT=$(($(date +%s) * 1000))
printf '{"nonce":"frei-selbsttest","was":"Freie Hand","erteilt":%s,"bis":%s,"frei":true,"abgelehnt":false}\n' "$JETZT" "$((JETZT + 600000))" > "$KONF/app.agentendorf.dorf/edgar/erlaubnis.json"
AUS=$(lauf)
echo "$AUS" | grep -q 'SELBSTTEST rahmen an' || { echo "FEHLER: der rote Rahmen kam nicht"; echo "$AUS" | tail -30; exit 1; }
echo "$AUS" | grep -q 'SELBSTTEST zaehler 777' || { echo "FEHLER: mit Rahmen durfte die Dorf-Seite etwas Verbotenes"; echo "$AUS" | tail -30; exit 1; }
echo "Selbsttest bestanden: erlaubt nur, was freigegeben ist."
