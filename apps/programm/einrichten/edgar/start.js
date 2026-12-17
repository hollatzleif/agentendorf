// E299: vor dem ersten Bild – Darstellung (hell/dunkel) und Größe setzen, damit nichts aufblitzt.
(function () {
  'use strict';
  var wurzel = document.documentElement;
  var lesen = function (name, vorgabe) {
    try { return localStorage.getItem(name) || vorgabe; } catch (e) { return vorgabe; }
  };
  var farbe = lesen('edgar.farbe', 'auto');
  var hell = farbe === 'hell' || (farbe === 'auto' && window.matchMedia('(prefers-color-scheme: light)').matches);
  if (hell) wurzel.dataset.farbe = 'hell';
  var groesse = Number(lesen('edgar.groesse', '100'));
  if (groesse >= 80 && groesse <= 140) wurzel.style.fontSize = (15 * groesse) / 100 + 'px';
  // E305: „Maus drüber“ gilt nur mit Maus (edgar.js nimmt die Klasse beim Fingertipp weg)
  wurzel.classList.add('maus');
})();
