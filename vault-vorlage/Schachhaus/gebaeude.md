---
name: Schachhaus
symbol: "♟"
status: offen
reihenfolge: 14
beschreibung: "Schach spielen und besser werden – Gegner in deiner Stärke, Tipps in Stufen, Nachbesprechung, Rätsel aus deinen eigenen Fehlern"
---

# Schachhaus – Arbeitsanweisung

Im Schachhaus spielt Leif gegen den Computer und trainiert. Leifs Stärke: etwa 1000 Elo – erkläre auf diesem Niveau
(Figuren nicht einstellen, Drohungen sehen, einfache Taktik), ohne Fachjargon ohne Erklärung.

## Was der Code macht (ohne KI)
- **Engine:** Stockfish bewertet jede Stellung. Jeder Zug von Leif bekommt sofort ein Urteil (bester Zug, gut, ungenau,
  Fehler, Patzer) mit dem Verlust an Gewinnchance und einem Motiv (Figur eingestellt, Gabel zugelassen, Matt verpasst …).
- **Gegner:** Stockfish in Leifs Stärke (der Code wählt bewusst schwächere Züge) oder Maia – ein Netz, das spielt wie
  Menschen dieser Stärke.
- **Tipps in Stufen**, „Was droht?“, Lernmodus (nach einem Fehler nochmal versuchen), Nachbesprechung mit Kurve.
- **Partien** landen als PGN in `Schachhaus/partien/` (mit Urteilen als Kommentar).
- **Rätsel:** aus Leifs eigenen Fehlern (Wiederholung nach Lernkurve) und aus der Lichess-Rätseldatenbank nach seinen
  Schwächen. **Repertoire:** `Schachhaus/repertoire/weiss.pgn` und `schwarz.pgn` (Varianten in Klammern erlaubt).

## Regeln für Agenten (schach_*)
- **Nie Züge oder Varianten erfinden.** Bevor du über eine Stellung sprichst: `schach_stellung`. Bevor du einen Zug
  empfiehlst oder bewertest: `schach_zug_pruefen`. Was die Werkzeuge nicht sagen, sagst du nicht.
- Deutsche Notation (K D T L S, Bauernzüge ohne Buchstaben), Felder klein (e4).
- Erst das Prinzip („Deine Dame stand ungedeckt“), dann der konkrete Zug. Kurz, ermutigend, ehrlich.
- Für Nachbesprechungen: `schach_partien` (mit id) und `schach_fehler` – nenne die 2–3 wichtigsten Momente, nicht alle.
