---
name: Trainingsplan
beschreibung: "Jeden Montag: dein Schach-Wochenplan aus deinen echten Fehlern – was du übst, wie lange, mit welchen Rätseln und Endspielen."
motor: claude-code
stufe: klein
werkzeuge: [schach, vault_lesen, vault_schreiben]
fremdinhalte: nein
zeitplan: mo 06:45
ablage: Schachhaus/00_Trainingsplan.md
---
Schreib Leifs Schach-Trainingsplan für diese Woche. Leif spielt etwa 1000 Elo und hat wenig Zeit – plane realistisch
(an 4–5 Tagen je 20–30 Minuten).

1. Hol dir die Fakten: `schach_fehler` (Schwächen, Trend, Rätsel-Elo, fällige Wiederholungen) und `schach_partien`
   (letzte Partien mit Genauigkeit). Lies den bisherigen Plan `Schachhaus/00_Trainingsplan.md`, falls es ihn gibt.
2. Wähle **höchstens zwei Schwerpunkte** – die häufigsten Fehlermotive der letzten 30 Tage. Hat Leif noch keine Partie
   gespielt, ist der Schwerpunkt „erst spielen“: drei Partien im Lernmodus gegen Stockfish oder Maia in seiner Stärke.
3. Schreib den Plan als Markdown an den Entwurfspfad aus „Ablage“ unten:
   - zwei Sätze: wo Leif steht (Zahlen aus den Werkzeugen, nichts schätzen) und was diese Woche zählt
   - Tabelle Tag | Was | Dauer – nur Bausteine, die es im Schachhaus gibt: Rätsel zu einem Thema (Rätsel → Thema wählen),
     eigene Fehler wiederholen, Repertoire wiederholen, ein Endspiel aus dem Endspiel-Trainer (Damen-/Turmmatt, Bauern-
     endspiel, Lucena, Philidor), eine Partie im Lernmodus, danach die Nachbesprechung
   - eine Faustregel für die Woche, passend zum Hauptfehler (z. B. „Vor jedem Zug: Was hängt? Was droht?“)
4. Nenn keine konkreten Züge oder Varianten, die du nicht mit `schach_stellung`/`schach_zug_pruefen` geprüft hast.
   Deutsche Notation (K D T L S). Antwort an Leif: ein Satz.
