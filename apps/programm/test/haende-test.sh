#!/usr/bin/env bash
# E298: Edgars echte Hände (xcap + enigo) unter Xvfb – ohne claude: der MCP-Teil des Programms wird direkt
# angesprochen. Freie Hand wird wie von der App gesetzt; geprüft: ohne Erlaubnis nichts, Foto, Fensterliste,
# Klick ins xterm, Tippen + Enter landen dort, Sperrliste greift, Not-Aus stoppt.
# Braucht: Xvfb, openbox, xterm, python3, ein gebautes Debug-Programm (cargo build).
set -euo pipefail
cd "$(dirname "$0")/.."
BIN=src-tauri/target/debug/agentendorf
[ -x "$BIN" ] || { echo "erst: cargo build --manifest-path apps/programm/src-tauri/Cargo.toml"; exit 1; }
T=$(mktemp -d)
ANZEIGE=:${ANZEIGE_NR:-77}
Xvfb "$ANZEIGE" -screen 0 1600x900x24 >/dev/null 2>&1 &
XPID=$!
trap 'kill $XPID ${WPID:-} ${TPID:-} 2>/dev/null || true; rm -rf "$T"' EXIT
sleep 1
# ohne Fenstermanager gibt es keine Fensterliste (dann fasst Edgar nichts an) – openbox ist klein
DISPLAY=$ANZEIGE openbox >/dev/null 2>&1 &
WPID=$!
sleep 1
DISPLAY=$ANZEIGE xterm -geometry 100x30+100+100 -title "Notizen-Test" -e sh -c "cat > '$T/getippt.txt'" &
TPID=$!
sleep 1.5
DISPLAY=$ANZEIGE python3 - "$BIN" "$T" <<'PY'
import json, subprocess, sys, time, os
bin_, t = sys.argv[1], sys.argv[2]
ordner = os.path.join(t, "edgar"); os.makedirs(ordner)
p = subprocess.Popen([bin_, "--edgar-mcp"], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, env={**os.environ, "EDGAR_ORDNER": ordner})
nr = 0
def rufe(name, args=None):
    global nr; nr += 1
    p.stdin.write(json.dumps({"jsonrpc": "2.0", "id": nr, "method": "tools/call", "params": {"name": name, "arguments": args or {}}}) + "\n"); p.stdin.flush()
    a = json.loads(p.stdout.readline())["result"]
    return a["isError"], a["content"]
def ms(): return int(time.time() * 1000)
def pruefe(ok, was):
    print(("ok   " if ok else "FEHL ") + was)
    if not ok: sys.exit(1)

fehler, inhalt = rufe("pc_ansehen")
pruefe(fehler and "Erlaubnis" in inhalt[0]["text"], "ohne Erlaubnis kein Foto")
# wie die App bei „Freie Hand 10 min“
json.dump({"nonce": "frei-test", "was": "Freie Hand", "erteilt": ms(), "bis": ms() + 600000, "frei": True, "abgelehnt": False}, open(os.path.join(ordner, "erlaubnis.json"), "w"))
fehler, inhalt = rufe("pc_bildschirme")
pruefe(not fehler and "1600" in inhalt[0]["text"], "Bildschirm 1600×900 erkannt: " + inhalt[0]["text"])
fehler, inhalt = rufe("pc_ansehen")
pruefe(not fehler and inhalt[0]["type"] == "image" and len(inhalt[0]["data"]) > 1000, "Foto als Bild: " + inhalt[1]["text"][:60])
fehler, inhalt = rufe("pc_fenster")
# Titel liest xcap aus _NET_WM_NAME (xterm setzt ihn nicht immer) – der Programmname reicht hier
pruefe(not fehler and "XTerm" in inhalt[0]["text"], "Fensterliste kennt das xterm")
# Bild 1280×720 bei 1600×900 → Faktor 1,25; xterm liegt bei 100/100
fehler, inhalt = rufe("pc_klicken", {"x": 200, "y": 150, "ansehen": False})
pruefe(not fehler, "Klick ins xterm: " + inhalt[0]["text"])
fehler, inhalt = rufe("pc_tippen", {"text": "hallo edgar", "ansehen": False})
pruefe(not fehler, "getippt")
fehler, inhalt = rufe("pc_taste", {"tasten": "enter"})
pruefe(not fehler and inhalt[0]["type"] == "image", "Enter + Foto danach")
time.sleep(0.5)
getippt = open(os.path.join(t, "getippt.txt")).read()
pruefe(getippt == "hallo edgar\n", "im xterm angekommen: %r" % getippt)
# eigene Sperrliste: das xterm
open(os.path.join(ordner, "sperrliste.txt"), "w").write("xterm\n")
fehler, inhalt = rufe("pc_tippen", {"text": "nein"})
pruefe(fehler and "Gesperrt" in inhalt[0]["text"], "Sperrliste greift")
fehler, inhalt = rufe("pc_ansehen")
pruefe(not fehler and "geschwärzt" in inhalt[1]["text"], "gesperrtes Fenster geschwärzt")
# Not-Aus
json.dump({"zeit": ms()}, open(os.path.join(ordner, "notaus.json"), "w"))
fehler, inhalt = rufe("pc_ansehen")
pruefe(fehler and "Erlaubnis" in inhalt[0]["text"], "nach Not-Aus nichts mehr")
prot = [json.loads(z) for z in open(os.path.join(ordner, "protokoll", "protokoll.jsonl"))]
pruefe(len([z for z in prot if z.get("bild")]) >= 4, "Protokoll mit Fotos: %d Einträge" % len(prot))
p.stdin.close(); p.wait(5)
print("HÄNDE-TEST BESTANDEN")
PY
