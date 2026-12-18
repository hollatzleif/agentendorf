#!/usr/bin/env bash
# E298: Edgars echte Hände (xcap + enigo) unter Xvfb – ohne claude: der MCP-Teil des Programms wird direkt
# angesprochen. Freie Hand wird wie von der App gesetzt; geprüft: ohne Erlaubnis nichts, Foto, Fensterliste,
# Klick ins xterm, Tippen + Enter landen dort, Sperrliste greift, Not-Aus stoppt.
# E315: Der Kreis – Markiertes holen und einfügen mit einem echten Fenster (Tk-Textfeld) und der echten Zwischenablage.
# Braucht: Xvfb, openbox, xterm, python3 (für den Kreis-Teil mit tkinter: python3-tk), ein gebautes Debug-Programm
# (cargo build). Ohne tkinter wird der Kreis-Teil übersprungen – mit KREIS_PFLICHT=1 (CI) ist das ein Fehler.
set -euo pipefail
cd "$(dirname "$0")/.."
BIN=src-tauri/target/debug/agentendorf
[ -x "$BIN" ] || { echo "erst: cargo build --manifest-path apps/programm/src-tauri/Cargo.toml"; exit 1; }
T=$(mktemp -d)
ANZEIGE=:${ANZEIGE_NR:-77}
Xvfb "$ANZEIGE" -screen 0 1600x900x24 >/dev/null 2>&1 &
XPID=$!
trap 'kill $XPID ${WPID:-} ${TPID:-} ${FPID:-} ${KPID:-} 2>/dev/null || true; rm -rf "$T"' EXIT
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

# ───────────── E315 Der Kreis: echtes Fenster, echte Zwischenablage, echte Tasten ─────────────
kill "$TPID" 2>/dev/null || true
TPID=
TK=
for k in python3 python3.12 /usr/bin/python3; do
  if command -v "$k" >/dev/null 2>&1 && "$k" -c 'import tkinter' 2>/dev/null; then TK=$k; break; fi
done
if [ -z "$TK" ]; then
  if [ -n "${KREIS_PFLICHT:-}" ]; then echo "FEHL kein Python mit tkinter (python3-tk) – der Kreis-Test braucht ein Fenster mit Textfeld"; exit 1; fi
  echo "ÜBERSPRUNGEN: Kreis-Test (kein tkinter – apt install python3-tk)"
  exit 0
fi
# ein kleines „Schreibprogramm“: Textfeld mit markiertem Absatz; schreibt seinen Inhalt laufend in eine Datei und
# hört auf eine Steuerdatei (leer = Markierung weg, alles = alles markieren, titel:<x> = Fenstertitel setzen)
cat > "$T/feld.py" <<'PY'
import os, sys, tkinter as tk
inhalt, steuer = sys.argv[1], sys.argv[2]
w = tk.Tk(className="Schreibprogramm")
w.title("Bericht – Schreibprogramm")
w.geometry("700x300+100+100")
t = tk.Text(w)
t.pack(fill="both", expand=True)
t.insert("1.0", "Der markierte Absatz.")
t.tag_add("sel", "1.0", "end-1c")
t.mark_set("insert", "end-1c")
t.focus_force()
def takt():
    if os.path.exists(steuer):
        was = open(steuer).read().strip()
        if was.startswith("titel:"):
            w.title(was[6:])
            w.update_idletasks()
        else:
            t.tag_remove("sel", "1.0", "end")
            if was == "alles":
                t.tag_add("sel", "1.0", "end-1c")
        os.remove(steuer)
    with open(inhalt + ".neu", "w") as f:
        f.write(t.get("1.0", "end-1c"))
    os.replace(inhalt + ".neu", inhalt)
    w.after(100, takt)
takt()
w.mainloop()
PY
DISPLAY=$ANZEIGE "$TK" "$T/feld.py" "$T/feld.txt" "$T/steuer" &
FPID=$!
sleep 2
DISPLAY=$ANZEIGE python3 - "$BIN" "$T" <<'PY'
import json, subprocess, sys, time, os
bin_, t = sys.argv[1], sys.argv[2]
ordner = os.path.join(t, "kreis"); os.makedirs(ordner)
p = subprocess.Popen([bin_, "--edgar-kreis-probe"], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, env={**os.environ, "EDGAR_ORDNER": ordner})
def rufe(**a):
    p.stdin.write(json.dumps(a) + "\n"); p.stdin.flush()
    return json.loads(p.stdout.readline())
def pruefe(ok, was):
    print(("ok   " if ok else "FEHL ") + was)
    if not ok: sys.exit(1)
def ms(): return int(time.time() * 1000)
def feld(): return open(os.path.join(t, "feld.txt")).read()
def steuer(was):
    open(os.path.join(t, "steuer"), "w").write(was)
    for _ in range(50):
        if not os.path.exists(os.path.join(t, "steuer")): return
        time.sleep(0.1)
    pruefe(False, "das Testfenster reagiert nicht")
def warte(bedingung, was):
    for _ in range(40):
        if bedingung(): return pruefe(True, was)
        time.sleep(0.1)
    pruefe(False, was + " – Feld: %r" % feld())

pruefe(feld() == "Der markierte Absatz.", "Testfenster steht")
# Leif hat vorher etwas anderes kopiert – das muss danach wieder in der Zwischenablage liegen
pruefe(rufe(tat="setzen", text="Leifs alter Text").get("ok") is True, "Zwischenablage gefüllt")
r = rufe(tat="holen")
pruefe(r["markiert"] is True and r["text"] == "Der markierte Absatz.", "Kürzel holt das Markierte: %r" % r)
pruefe(r["ziel"] is not None and "schreibprogramm" in (r["ziel"]["app"] + r["ziel"]["titel"]).lower(), "Fenster gemerkt: %r" % r["ziel"])
pruefe(r["danach"] == "Leifs alter Text", "Leifs Zwischenablage liegt wieder da: %r" % r["danach"])
pruefe(feld() == "Der markierte Absatz.", "im Fenster hat sich nichts geändert")
# nichts markiert → es bleibt beim Kopierten (wie vor E315), nichts geht kaputt
steuer("leer")
r = rufe(tat="holen")
pruefe(r["markiert"] is False and r["text"] == "Leifs alter Text" and r["ziel"] is not None, "ohne Markierung: das schon Kopierte: %r" % r)
# gerade war Not-Aus → kein Tastendruck (auch wenn etwas markiert ist), kein Einfügen
steuer("alles")
json.dump({"zeit": ms()}, open(os.path.join(ordner, "notaus.json"), "w"))
r = rufe(tat="holen")
pruefe(r["markiert"] is False and r["text"] == "Leifs alter Text" and "Not-Aus" in (r.get("hinweis") or ""), "nach Not-Aus kein Kopieren, mit Grund: %r" % r)
r = rufe(tat="einfuegen", app="schreibprogramm", text="NEIN")
pruefe("Not-Aus" in r.get("fehler", ""), "nach Not-Aus kein Einfügen: %r" % r)
os.remove(os.path.join(ordner, "notaus.json"))
# das Fenster heißt nun wie ein Programm mit eingebautem Terminal: Das Kürzel kopiert dort nicht selbst (und sagt es),
# und eingefügt wird nur eine einzelne Zeile – mehrere könnten in einem Terminal etwas ausführen
steuer("titel:main.rs – projekt – Visual Studio Code")
time.sleep(0.5)
r = rufe(tat="holen")
pruefe(r["markiert"] is False and r["text"] == "Leifs alter Text" and "nicht selbst" in (r.get("hinweis") or ""), "Programm mit Terminal: kein Kopieren, mit Grund: %r" % r)
r = rufe(tat="einfuegen", app="schreibprogramm", text="git reset --hard\ngit push -f")
pruefe("einzelne Zeile" in r.get("fehler", ""), "dorthin nur eine Zeile: %r" % r)
time.sleep(0.3)
pruefe(feld() == "Der markierte Absatz.", "im Fenster ist nichts angekommen")
steuer("titel:Bericht – Schreibprogramm")
time.sleep(0.5)
steuer("leer")
# Leifs Tipp auf „Einfügen“: der Block landet an der Schreibmarke – ohne Zeilenende am Schluss; die Meldung nennt das Fenster
r = rufe(tat="einfuegen", app="schreibprogramm", text=" Neu eingesetzt.\n\n")
pruefe("eingefügt" in r.get("ok", "") and "Bericht" in r.get("ok", ""), "Einfügen gemeldet, mit Fenstertitel: %r" % r)
warte(lambda: feld() == "Der markierte Absatz. Neu eingesetzt.", "im Fenster angekommen")
# im Protokoll steht, DASS – nie der Text
prot = open(os.path.join(ordner, "protokoll", "protokoll.jsonl")).read()
pruefe('"holen"' in prot and '"einfuegen"' in prot and "Absatz" not in prot and "eingesetzt" not in prot, "Protokoll ohne den Text")
p.stdin.close(); p.wait(5)
print("KREIS-TEST TEIL 1 BESTANDEN")
PY
# ein Terminal vorn: Dort heißt Strg+C „abbrechen“, und Eingefügtes würde ausgeführt → nichts drücken, nichts einfügen
DISPLAY=$ANZEIGE xterm -geometry 80x20+300+200 -title "Eingabe-Test" -e sh -c "cat > '$T/konsole.txt'" &
KPID=$!
sleep 1.5
DISPLAY=$ANZEIGE python3 - "$BIN" "$T" "$KPID" <<'PY'
import json, subprocess, sys, time, os
bin_, t, kpid = sys.argv[1], sys.argv[2], int(sys.argv[3])
ordner = os.path.join(t, "kreis")
p = subprocess.Popen([bin_, "--edgar-kreis-probe"], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, env={**os.environ, "EDGAR_ORDNER": ordner})
def rufe(**a):
    p.stdin.write(json.dumps(a) + "\n"); p.stdin.flush()
    return json.loads(p.stdout.readline())
def pruefe(ok, was):
    print(("ok   " if ok else "FEHL ") + was)
    if not ok: sys.exit(1)
rufe(tat="setzen", text="Leifs alter Text")
r = rufe(tat="holen")
pruefe(r["markiert"] is False and r["ziel"] is None and r["text"] == "Leifs alter Text", "Terminal vorn: nichts gedrückt, nichts gemerkt: %r" % r)
r = rufe(tat="einfuegen", app="xterm", text="rm -rf /")
pruefe("nichts ein" in r.get("fehler", ""), "ins Terminal wird nie eingefügt: %r" % r)
time.sleep(0.5)
try:
    os.kill(kpid, 0); lebt = True
except OSError:
    lebt = False
pruefe(lebt and open(os.path.join(t, "konsole.txt")).read() == "", "im Terminal ist nichts angekommen (kein Strg+C, kein Text)")
p.stdin.close(); p.wait(5)
print("KREIS-TEST BESTANDEN")
PY
