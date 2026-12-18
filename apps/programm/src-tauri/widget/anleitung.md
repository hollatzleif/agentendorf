# Widgets schreiben

Ein Widget ist ein Stück HTML mit eigenem <style> und <script> – alles in einem Text, nichts nachladen. Es läuft in einem Käfig auf deiner Bühne: kein Netz, keine fremden Skripte, Bilder nur als data:-Adresse, kein localStorage. Baukasten (Farben, Knöpfe, Regler) und das Objekt `edgar` stehen schon bereit; du schreibst nur, was in <body> gehört.

zeigen {art:"widget", name:"kurzer-name", titel:"Titel", html:"…", rechte:[…]} legt es an (oder ersetzt es) und zeigt es. Später reicht zeigen {art:"widget", name}. Leif findet alle im Regal und öffnet sie ohne dich – bau sie so, dass sie allein funktionieren.

## edgar (im Widget)
- await edgar.lesen(quelle)
  - 'medien' → {titel, interpret, programm, spielt} oder null
  - 'mixer' → {gesamt: {id, name, wert, stumm}, programme: [{id, name, wert, stumm}]}
  - 'programme' → [{id, name, art}]
  - 'dorf:heute', 'dorf:todos', 'dorf:termine', 'dorf:uhren', 'dorf:fristen', 'dorf:gewohnheiten' → wie deine Werkzeuge
- edgar.abo(quelle, (wert, fehler) => …, ms) – liest im Takt (mindestens 1000 ms), ruft nur bei Änderung. Gibt stopp() zurück; stopp.jetzt() holt sofort.
- await edgar.tun(griff, daten)
  - 'medien' {tat: 'pause' | 'spielen' | 'umschalten' | 'weiter' | 'zurueck' | 'stopp'}
  - 'lautstaerke' {ziel: 'gesamt' | id, wert: 0–100} oder {aendern: ±n} oder {stumm: true | false}
  - 'starten' {id} – id aus 'programme'
  - 'oeffnen' {adresse: 'https://…'}
  - 'dorf' {art: 'todo_erledigt', daten: {id, erledigt}} · {art: 'todo_anlegen', daten: {text}} · {art: 'gewohnheit', daten: {name, erledigt}} · {art: 'uhr', daten: {aktion: 'stopp' | 'pause' | 'weiter', id}} · {art: 'uhr_start', daten: {aktion: 'timer', minuten, titel}} oder {aktion: 'pomodoro', titel} · {art: 'notiz', daten: {text}}
- edgar.sagen(text) – legt Text in Leifs Eingabefeld (er schickt selbst ab).
- await edgar.merke(wert), await edgar.gemerkt() – kleiner Speicher je Widget (ein JSON-Wert, höchstens 4000 Zeichen).
- edgar.symbol(name) – SVG-Element: start, pause, weiter, zurueck, stopp, ton, stumm, plus, minus, haken, x, neu, uhr, stern, pfeil, fenster, globus, warnung. Keine Emoji.
- edgar.regler(input) – färbt die Spur eines <input type="range"> (nach jedem Setzen von value aufrufen).
- edgar.fehler(text) – Fehlerzeile unten. Fang Fehler von lesen/tun ab und zeig sie so.

## Rechte (rechte: […])
medien, mixer, dorf – ohne Frage. programme (lesen und starten) und oeffnen (Seite im Browser) erlaubt Leif einmal je Widget; änderst du das Widget, fragt es neu. Nimm nur, was das Widget braucht. Kein Widget kann klicken, tippen, den Bildschirm sehen, Dateien lesen, Post oder Freigaben anfassen.

## Aussehen
- Klassen: .reihe .spalte .mitte .platz .raster .karte .kurz · .gross .leise .klein .zahl .gut .schlecht .achtung · button (.haupt .rot .rund, .rund.gross; aria-pressed="true" = gewählt) · ul.liste · .balken > i mit style="--wert: 40%" · .schild · .leer
- Farben: var(--text), --text2, --flaeche2, --fuellung, --blau, --gruen, --rot, --orange. Hell/dunkel und Schriftgröße kommen von selbst.
- Der Platz ist meist breit und niedrig (etwa 900 × 600), manchmal schmal und hoch – bau flexibel, ohne feste Breiten.
- Fremden Text immer mit textContent setzen, nie als HTML.

## Vorlagen
widget_lesen {name: "musik"} und {name: "mixer"} zeigen den Quelltext der mitgelieferten Widgets.
