#!/usr/bin/env bash
# Codehaus (E317): ein Terminal in VS Code, das auf dem Server weiterläuft – in tmux.
#
# Schließt Leif VS Code (oder lädt es neu), beendet VS Code die Prozesse seines Fensters; das Programm hier hängt sich
# deshalb an eine tmux-Sitzung, die eigenständig weiterläuft. Ein `claude` darin arbeitet weiter, auch wenn kein Gerät
# das Codehaus offen hat. Beim nächsten Öffnen hängt sich das Terminal an die älteste Sitzung, an der gerade niemand
# hängt – so ist der laufende Stand wieder da; sind alle belegt, beginnt eine neue.
# VS Code startet das hier als Standard-Terminalprofil (start.sh trägt es in die Rechner-Einstellungen ein).
set -u
SHELL=${SHELL:-/bin/bash}
# ohne tmux (sollte im Image nie fehlen): ein gewöhnliches Terminal statt gar keins
command -v tmux >/dev/null 2>&1 || exec "$SHELL" -l
# ohne brauchbares TERM (VS Code setzt immer xterm-256color) verweigert tmux mit „terminal does not support clear“ –
# dann lieber ein gewöhnliches Terminal als ein totes
case "${TERM:-dumb}" in dumb|unknown) exec "$SHELL" -l ;; esac
konf="$HOME/.tmux.conf"
[ -f "$konf" ] || konf="$(cd "$(dirname "$0")" && pwd)/tmux.conf"
frei=$(tmux list-sessions -F '#{session_attached} #{session_created} #{session_name}' 2>/dev/null | awk '$1 == 0 { $1 = ""; print substr($0, 2) }' | sort -n | head -n 1 | cut -d' ' -f2-)
if [ -n "$frei" ]; then
  exec tmux -f "$konf" attach-session -t "=$frei"
fi
exec tmux -f "$konf" new-session
