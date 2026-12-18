// E297/E299: Edgars Fenster (lokal im Programm, auf dem Xeneon Edge). Reines JavaScript ohne Build-Schritt.
// Darf nur Edgars Befehle aufrufen (capabilities/edgar.json). Alles, was aus dem Dorf oder vom Modell kommt, wird
// als Text in DOM-Knoten gesetzt – nie als HTML (kein innerHTML). Symbole sind feste Zeichnungen aus index.html.
// E299: Apple-Look, 3D-Figur (figur3d.js, nachgeladen), Warten auf Neues statt Abfragen im Takt, eigene Rückfragen.

const aufruf = (befehl, args) => window.__TAURI_INTERNALS__.invoke(befehl, args);
const $ = (id) => document.getElementById(id);
const app = $('app');

function el(tag, klasse, text) {
  const e = document.createElement(tag);
  if (klasse) e.className = klasse;
  if (text !== undefined && text !== null) e.textContent = String(text);
  return e;
}

const SVG = 'http://www.w3.org/2000/svg';
/** Text in die Zwischenablage – mit Rückfall für Webviews ohne Clipboard-API */
async function kopieren(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (err) {
    const t = document.createElement('textarea');
    t.value = text;
    t.setAttribute('readonly', '');
    t.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
    document.body.append(t);
    t.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
    t.remove();
    return ok;
  }
}
// E315 Der Kreis: das Fenster, aus dem Leif Edgar zuletzt per Kürzel geholt hat ({programm, titel, nr}) – dorthin setzt
// „Einfügen“ einen Block. Name und Titel sind fremder Text: nur als Text bzw. Attribut.
let zielFenster = null;
let zielSchluessel = '';
/** Der Knopf merkt sich die Nummer des Ziels, das auf ihm steht: Wechselt das Ziel, während Leifs Finger schon
 *  unterwegs ist, lehnt das Programm die alte Nummer ab – eingefügt wird nur, wohin der Knopf gezeigt hat. */
function einfuegenBeschriften(b) {
  b.lastChild.textContent = zielFenster?.programm ? `In ${zielFenster.programm} einfügen` : 'Einfügen';
  b.dataset.ziel = String(zielFenster?.nr || 0);
  if (zielFenster?.titel) b.title = `Fenster: ${zielFenster.titel}`;
  else b.removeAttribute('title');
}
/** Was man nicht sieht, steht auch nicht im Block: Steuerzeichen, Breite-null-Zeichen, Richtungsmarken (sie könnten
 *  einen Block anders aussehen lassen, als er im Zielfenster ankommt). Derselbe Filter wie `einfuege_text` in kreis.rs –
 *  Anzeige, „Kopieren“ und „Einfügen“ arbeiten mit demselben Text. Emoji-Verbinder (U+200C/U+200D) bleiben. */
const UNSICHTBAR = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u00AD\u061C\u180E\u200B\u200E\u200F\u202A-\u202E\u2060-\u206F\uFEFF\uFFF9-\uFFFB\u{E0000}-\u{E007F}]/gu;
function sichtbar(text) {
  return String(text).replace(/\r\n/g, '\n').replace(/[\u2028\u2029]/g, '\n').replace(UNSICHTBAR, '');
}
function zielZeigen(z) {
  const s = z ? `${z.nr}\n${z.programm}\n${z.titel}` : '';
  if (s === zielSchluessel) return;
  zielSchluessel = s;
  zielFenster = z || null;
  app.dataset.ziel = z ? 'an' : 'aus';
  document.querySelectorAll('.codeblock .einfuegen:not(.ok)').forEach(einfuegenBeschriften);
}
/** Codeblock mit Knopf „Kopieren“ (erscheint beim Darüberfahren) und – E315 – „Einfügen“ in Leifs Fenster.
 *  `sprache` = das Wort hinter ```; „text“ ist gewöhnlicher Text (eine Mail, ein Absatz) und steht in der Leseschrift. */
function codeBlock(roh, sprache) {
  const text = sichtbar(roh);
  const huelle = el('div', 'codeblock' + (['text', 'txt', 'plain', 'plaintext'].includes(sprache) ? ' prosa' : ''));
  const k = el('button', 'kopieren');
  k.type = 'button';
  k.title = 'Kopieren';
  k.setAttribute('aria-label', 'Code kopieren');
  k.append(ikon('kopie'));
  k.addEventListener('click', async () => {
    const ok = await kopieren(text);
    k.replaceChildren(ikon(ok ? 'haken' : 'x'));
    k.classList.toggle('ok', ok);
    clearTimeout(k.uhr);
    k.uhr = setTimeout(() => { k.replaceChildren(ikon('kopie')); k.classList.remove('ok'); }, 1400);
  });
  // nur Leifs Tipp fügt ein (Befehl edgar_einfuegen) – das Programm holt das Fenster nach vorn und drückt „Einfügen“
  const e = knopf('', 'einfuegen', async () => {
    // ein zweiter Tipp, solange „Eingefügt“ dasteht, fügt nicht noch einmal ein; an der Antwort, die noch fließt,
    // gibt es den Knopf nicht (der Block ist nicht fertig und wird 30-mal je Sekunde neu gesetzt)
    if (e.classList.contains('ok') || e.closest('.nachricht.live')) return;
    let wo;
    try {
      wo = await aufruf('edgar_einfuegen', { text, ziel: Number(e.dataset.ziel) || 0 });
    } catch (err) {
      // das Fenster kann inzwischen zu sein oder das Ziel gewechselt haben – der Stand sagt es, der Knopf zieht nach
      await abfragen().catch(() => {});
      meldung('Nicht eingefügt', String(err));
      return;
    }
    e.classList.add('ok');
    e.firstChild.replaceWith(ikon('haken'));
    // das Programm sagt, wo es gelandet ist (mit dem Fenstertitel von jetzt – fremder Text, nur als Text)
    e.lastChild.textContent = typeof wo === 'string' && wo.trim() ? wo.trim() : 'Eingefügt';
    clearTimeout(e.uhr);
    e.uhr = setTimeout(() => { e.classList.remove('ok'); e.firstChild.replaceWith(ikon('einfuegen')); einfuegenBeschriften(e); }, 2600);
  });
  e.append(ikon('einfuegen'), el('span'));
  einfuegenBeschriften(e);
  huelle.append(el('pre', '', text), k, e);
  return huelle;
}
function ikon(name, klasse) {
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('class', 'ikon' + (klasse ? ' ' + klasse : ''));
  s.setAttribute('aria-hidden', 'true');
  const u = document.createElementNS(SVG, 'use');
  u.setAttribute('href', '#i-' + name);
  s.append(u);
  return s;
}

// ---------------------------------------------------------------- Markdown (sichere Teilmenge, nur DOM-Knoten)

/** Links nur ins Netz – nie auf den eigenen PC (localhost, *.localhost: dort wohnt auch dieses Fenster) */
function linkErlaubt(adresse) {
  try {
    const u = new URL(adresse);
    return u.protocol === 'https:' && u.hostname !== 'localhost' && !u.hostname.endsWith('.localhost') && !u.username && !u.password;
  } catch (e) {
    return false;
  }
}

/** Satzzeichen am Ende gehören zum Satz, nicht zur Adresse – eine schließende Klammer nur, wenn ihr die öffnende fehlt */
function adresseEnde(t) {
  for (;;) {
    const z = t.at(-1);
    if ('.,;:!?]'.includes(z)) t = t.slice(0, -1);
    else if (z === ')' && t.split(')').length > t.split('(').length) t = t.slice(0, -1);
    else return t;
  }
}

function inline(ziel, text) {
  // **fett**, *kursiv*, `code`, [Text](https://…), nackte https-Adressen
  // in der Adresse eines Links darf ein Klammerpaar stehen (…/Linz_(Stadt))
  const muster = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https:\/\/(?:[^()\s]|\([^()\s]*\))+\)|https:\/\/[^\s<>"'`]+|\*[^*\s][^*]*\*)/g;
  let rest = 0;
  for (const m of text.matchAll(muster)) {
    if (m.index > rest) ziel.append(text.slice(rest, m.index));
    let t = m[0];
    if (t.startsWith('https://')) {
      t = adresseEnde(t);
      if (!linkErlaubt(t)) { ziel.append(t); rest = m.index + t.length; continue; }
      const a = el('a', '', t.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, ''));
      a.href = t;
      a.rel = 'noreferrer';
      a.title = t;
      ziel.append(a);
      rest = m.index + t.length;
      continue;
    }
    if (t.startsWith('**')) ziel.append(el('strong', '', t.slice(2, -2)));
    else if (t.startsWith('`')) ziel.append(el('code', '', t.slice(1, -1)));
    else if (t.startsWith('[')) {
      const i = t.indexOf('](');
      const adresse = t.slice(i + 2, -1);
      if (!linkErlaubt(adresse)) ziel.append(t.slice(1, i));
      else {
        const a = el('a', '', t.slice(1, i));
        a.href = adresse;
        a.rel = 'noreferrer';
        ziel.append(a);
      }
    } else ziel.append(el('em', '', t.slice(1, -1)));
    rest = m.index + t.length;
  }
  if (rest < text.length) ziel.append(text.slice(rest));
  return ziel;
}

function markdown(text) {
  const wurzel = el('div', 'md');
  // U+2028/2029 sind für die Muster unten Zeilenenden – hier werden sie echte (sonst käme die Schleife nicht voran)
  const zeilen = String(text || '').replace(/\r/g, '').replace(/[\u2028\u2029]/g, '\n').split('\n');
  let i = 0;
  while (i < zeilen.length) {
    const z = zeilen[i];
    if (!z.trim()) { i++; continue; }
    if (z.startsWith('```')) {
      const sprache = z.slice(3).trim().toLowerCase();
      const code = [];
      i++;
      while (i < zeilen.length && !zeilen[i].startsWith('```')) code.push(zeilen[i++]);
      i++;
      wurzel.append(codeBlock(code.join('\n'), sprache));
      continue;
    }
    const h = /^(#{1,3})\s+(.*)$/.exec(z);
    if (h) { wurzel.append(inline(el('h' + h[1].length), h[2])); i++; continue; }
    if (/^\s*\|/.test(z)) {
      const tab = el('table');
      while (i < zeilen.length && /^\s*\|/.test(zeilen[i])) {
        const zellen = zeilen[i].trim().replace(/^\||\|$/g, '').split('|');
        if (!zellen.every((c) => /^\s*:?-{2,}:?\s*$/.test(c))) {
          const tr = el('tr');
          for (const c of zellen) tr.append(inline(el(tab.rows.length ? 'td' : 'th'), c.trim()));
          tab.append(tr);
        }
        i++;
      }
      wurzel.append(tab);
      continue;
    }
    if (/^\s*([-*•]|\d+[.)])\s+/.test(z)) {
      const geordnet = /^\s*\d/.test(z);
      const liste = el(geordnet ? 'ol' : 'ul');
      while (i < zeilen.length && /^\s*([-*•]|\d+[.)])\s+/.test(zeilen[i])) {
        const roh = zeilen[i].replace(/^\s*([-*•]|\d+[.)])\s+/, '');
        // „- [x] …“: ein eigenes Kästchen statt eines Zeichens aus der Schrift
        const kasten = /^\[( |x)\]\s+/i.exec(roh);
        const li = el('li', kasten ? 'kasten' : '');
        if (kasten) {
          const an = kasten[1] !== ' ';
          const k = el('span', 'kaestchen' + (an ? ' an' : ''));
          k.setAttribute('role', 'img');
          k.setAttribute('aria-label', an ? 'erledigt' : 'offen');
          if (an) k.append(ikon('haken'));
          li.append(k);
        }
        liste.append(inline(li, kasten ? roh.slice(kasten[0].length) : roh));
        i++;
      }
      wurzel.append(liste);
      continue;
    }
    if (z.startsWith('>')) {
      const b = el('blockquote');
      const teile = [];
      while (i < zeilen.length && zeilen[i].startsWith('>')) teile.push(zeilen[i++].replace(/^>\s?/, ''));
      inline(b, teile.join(' '));
      wurzel.append(b);
      continue;
    }
    const absatz = [zeilen[i++]]; // immer mindestens eine Zeile verbrauchen
    while (i < zeilen.length && zeilen[i].trim() && !/^(#{1,3}\s|```|>|\s*\||\s*([-*•]|\d+[.)])\s)/.test(zeilen[i])) absatz.push(zeilen[i++]);
    const p = el('p');
    absatz.forEach((t, n) => { if (n) p.append(el('br')); inline(p, t); });
    wurzel.append(p);
  }
  return wurzel;
}

// ---------------------------------------------------------------- Rückfrage (statt Browser-Dialog)

let frageOffen = null;
/** eigene Rückfrage; liefert true (Ja) oder false. Ohne `nein` nur ein Knopf (Meldung). */
function frage(titel, text, { ja = 'OK', nein = 'Abbrechen', gefahr = false } = {}) {
  frageOffen?.(false);
  $('d-titel').textContent = titel;
  $('d-text').textContent = text || '';
  $('d-ja').textContent = ja;
  $('d-ja').classList.toggle('gefahr', gefahr);
  $('d-nein').textContent = nein || '';
  $('d-nein').hidden = !nein;
  const vorher = document.activeElement;
  $('dialog').hidden = false;
  modalSetzen();
  // bei Gefährlichem liegt der Fokus auf „Abbrechen“ – Enter (auch gehalten) bestätigt nichts
  (gefahr && nein ? $('d-nein') : $('d-ja')).focus();
  return new Promise((fertig) => {
    frageOffen = (antwort) => {
      frageOffen = null;
      $('dialog').hidden = true;
      modalSetzen();
      if (vorher?.isConnected && !vorher.closest('[inert]')) vorher.focus?.();
      fertig(antwort);
    };
  });
}
/** solange ein Blatt oder eine Rückfrage offen ist, ist alles dahinter stillgelegt (kein Tab, kein Tippen in den Chat) */
function modalSetzen() {
  const frageDa = !$('dialog').hidden;
  const blattDa = !$('einrichtung').hidden;
  app.inert = frageDa || blattDa;
  $('einrichtung').inert = frageDa && blattDa;
}
const meldung = (titel, text) => frage(titel, text, { nein: null });
/** führt etwas aus, das Leif angestoßen hat – geht es schief, erfährt er es (nie still) */
/** ein Teil der Anzeige, der scheitert, hält den Rest nicht auf (E300) */
function still(tun) {
  try { tun(); } catch (err) { console.error(err); }
}
async function versuche(tun, titel = 'Das hat nicht geklappt') {
  try {
    return await tun();
  } catch (err) {
    meldung(titel, String(err));
    return undefined;
  }
}
$('d-ja').addEventListener('click', () => frageOffen?.(true));
$('d-nein').addEventListener('click', () => frageOffen?.(false));
$('dialog').addEventListener('pointerdown', (e) => { if (e.target === $('dialog')) frageOffen?.(false); });
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (frageOffen) frageOffen(false);
  else if (!$('einrichtung').hidden) einrichtungZeigen(false);
});

// E305 Finger (der Edge ist ein Touchscreen): nach einem Fingertipp bliebe der Knopf „unter der Maus“ hell stehen –
// „Maus drüber“ gilt darum nur, solange zuletzt wirklich eine Maus (oder ein Stift) am Werk war (edgar.css: .maus)
{
  const wurzel = document.documentElement;
  const zeiger = (e) => {
    const maus = e.pointerType !== 'touch';
    if (wurzel.classList.contains('maus') !== maus) wurzel.classList.toggle('maus', maus);
  };
  addEventListener('pointerdown', zeiger, { capture: true, passive: true });
  addEventListener('pointermove', zeiger, { capture: true, passive: true });
}
// Kein Browser-Menü („Neu laden“, „Drucken“ …) bei Rechtsklick oder langem Fingerdruck – außer dort, wo es nützt:
// im Textfeld und AUF markiertem Text (Kopieren). Eine Markierung irgendwo im Fenster reicht nicht: Sie bleibt stehen,
// und das Menü käme dann auch auf jedem Knopf.
addEventListener('contextmenu', (e) => {
  const ziel = e.target instanceof Element ? e.target : null;
  if (ziel?.closest('textarea, input')) return;
  const auswahl = getSelection();
  if (ziel && auswahl && !auswahl.isCollapsed && String(auswahl).trim() && auswahl.containsNode(ziel, true)) return;
  e.preventDefault();
});

// E313: Links aus dem Chat öffnet das Programm im Browser (nur https) – das Fenster selbst geht nirgendwohin.
// (Vorher lief das über die Navigation des Fensters; die ist jetzt ganz zu, damit auch kein Widget-Rahmen über eine
// Adresse etwas hinaustragen kann.)
function linkKlick(e) {
  const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
  if (!a) return;
  e.preventDefault();
  if (e.type === 'click' && linkErlaubt(a.href)) versuche(() => aufruf('edgar_link', { adresse: a.href }), 'Der Link ließ sich nicht öffnen');
}
addEventListener('click', linkKlick);
addEventListener('auxclick', linkKlick);

// ---------------------------------------------------------------- Lage, Uhr

function lageSetzen() {
  const b = window.innerWidth;
  const h = Math.max(1, window.innerHeight);
  const quer = b / h >= 1.4;
  app.classList.toggle('lage-quer', quer);
  app.classList.toggle('lage-hoch', !quer);
  // kleines Fenster (kein Edge): die leere Bühne macht dem Chat Platz
  app.classList.toggle('eng', quer ? b < 1000 : h < 1000);
  figur.d3?.lage(quer ? 'quer' : 'hoch');
}
/** Bühne belegt (Karte, Bild, Protokoll) oder leer (Uhr) – enge Fenster blenden die leere aus */
function buehneBelegt(an) {
  $('buehne-leeren').hidden = !an;
  app.dataset.buehne = an ? 'voll' : 'leer';
}

const zweistellig = (n) => String(n).padStart(2, '0');
let uhrText = '';
let uhrTag = '';
function uhrZeigen() {
  const d = new Date();
  const t = `${zweistellig(d.getHours())}:${zweistellig(d.getMinutes())}`;
  if (t === uhrText) return;
  uhrText = t;
  if (uhrTag !== d.toDateString()) {
    if (uhrTag) zeitmarkenAuffrischen();
    uhrTag = d.toDateString();
  }
  $('uhr').textContent = t;
  $('lage-text').textContent = d.toLocaleDateString('de-AT', { weekday: 'long', day: 'numeric', month: 'long' });
  // im sehr schmalen Zimmer zeigt das Stylesheet die kurze Fassung
  $('lage-text').dataset.kurz = d.toLocaleDateString('de-AT', { weekday: 'short', day: 'numeric', month: 'short' });
}

// ---------------------------------------------------------------- Figur (3D; flach nur ohne WebGL)

const figur = { d3: null, flach: $('figur') };
const figurStand = { zustand: 'bereit', bis: 0, text: '', x: 50, letzteTat: Date.now(), blasenText: '', gezeigt: '' };
const NACHT = () => { const h = new Date().getHours(); return h >= 22 || h < 7; };
const raum = $('raum');

function blase(text, art) {
  const b = $('blase');
  const schluessel = (art || '') + '|' + (text || '');
  if (b.dataset.s === schluessel) return;
  b.dataset.s = schluessel;
  if (!text) { b.hidden = true; return; }
  b.hidden = true; // neu einblenden (Feder)
  b.textContent = '';
  if (text === '…') {
    const p = el('span', 'punkte');
    p.append(el('span'), el('span'), el('span'));
    b.append(p);
  } else b.textContent = text;
  void b.offsetWidth;
  b.hidden = false;
}

/** Stelle über dem Kopf (kommt je Bild von der 3D-Figur) */
let ortX = -1;
let ortY = -1;
function ortSetzen(o) {
  const x = Math.round(Math.min(o.breite - 70, Math.max(70, o.x)));
  const y = Math.round(Math.max(52, o.y));
  if (x === ortX && y === ortY) return;
  ortX = x;
  ortY = y;
  raum.style.setProperty('--bx', x + 'px');
  raum.style.setProperty('--by', y + 'px');
}

function flachGehen(x) {
  x = Math.max(16, Math.min(84, x));
  if (Math.abs(x - figurStand.x) < 1) return;
  figur.flach.classList.toggle('links-schauen', x < figurStand.x);
  figur.flach.classList.add('geht');
  figurStand.x = x;
  figur.flach.style.setProperty('--x', x + '%');
  raum.style.setProperty('--bx', x + '%');
  clearTimeout(flachGehen.t);
  flachGehen.t = setTimeout(() => figur.flach.classList.remove('geht'), 2600);
}

const KOPF_TEXT = { bereit: 'bereit', denkt: 'denkt nach …', arbeitet: 'arbeitet …', fehler: 'bereit', schlaeft: 'schläft' };

/** sichtbarer Zustand: der vom Kopf (bereit/denkt/arbeitet) oder ein kurzer (freut/zeigt/fehler) */
function figurZeigen(kopf) {
  const jetzt = Date.now();
  const steuer = !!letzterStand.haende?.erlaubnis;
  if (kopf !== 'bereit') figurStand.letzteTat = jetzt;
  let z = kopf;
  if (kopf === 'bereit' && jetzt < figurStand.bis) z = figurStand.zustand;
  else if (kopf === 'bereit') {
    const ruhe = jetzt - figurStand.letzteTat;
    if (ruhe > (NACHT() ? 3 : 10) * 60_000) z = 'schlaeft';
  }
  if (figurStand.gezeigt !== z) {
    figurStand.gezeigt = z;
    app.dataset.zustand = z;
    figur.d3?.zustand(z);
    figur.flach.className = 'figur zustand-' + z;
    if (!figur.d3 && z === 'arbeitet') flachGehen(62);
    $('zz').hidden = z !== 'schlaeft';
  }
  if (app.dataset.kopf !== kopf) app.dataset.kopf = kopf;
  const zt = steuer ? 'hat die Hände am PC' : z === 'schlaeft' ? 'schläft' : kopf === 'arbeitet' && figurStand.blasenText ? figurStand.blasenText : KOPF_TEXT[kopf] || kopf;
  if ($('zustand-text').textContent !== zt) $('zustand-text').textContent = zt;
  if (z === 'denkt') blase('…', 'denken');
  else if (z === 'arbeitet') blase(steuer ? 'Hände am PC' : figurStand.blasenText || 'Moment …');
  else if (z === 'fehler') blase('Hm?');
  else if (z === 'freut') blase('Erledigt!');
  else if (z === 'zeigt') blase(figurStand.text || 'Schau mal');
  else if (jetzt < figurStand.gruss) blase(NACHT() ? 'Noch wach?' : 'Hallo Leif!');
  else blase('');
}

function kurzerZustand(z, ms, text) {
  figurStand.zustand = z;
  figurStand.text = text || '';
  figurStand.bis = Date.now() + ms;
  figurStand.letzteTat = Date.now();
}

function gruessen() {
  figurStand.letzteTat = Date.now();
  figurStand.gruss = Date.now() + 2200;
  figur.d3?.winken();
  if (!figur.d3) {
    figur.flach.classList.add('winkt');
    setTimeout(() => figur.flach.classList.remove('winkt'), 2100);
  }
  figurZeigen(letzterStand.zustand || 'bereit');
  setTimeout(() => figurZeigen(letzterStand.zustand || 'bereit'), 2300);
}
figur.flach.addEventListener('click', gruessen);

// die flache Figur läuft umher, wenn nichts zu tun ist (die 3D-Figur macht das selbst)
setInterval(() => {
  if (figur.d3 || figurStand.gezeigt !== 'bereit' || Math.random() < 0.4) return;
  flachGehen(20 + Math.random() * 60);
}, 6000);

// Uhr oben und Marken unten liegen über der Figur – sie richtet sich im freien Streifen dazwischen ein
function raenderMelden() {
  const kopf = document.querySelector('.kopfzeile');
  const marken = $('status');
  figur.d3?.raender(kopf.offsetTop + kopf.offsetHeight, marken.offsetHeight);
}
{
  const b = new ResizeObserver(raenderMelden);
  b.observe(document.querySelector('.kopfzeile'));
  b.observe($('status'));
}

// Die Grafik kann wiederkommen (Treiber neu gestartet, PC aus dem Ruhezustand): die flache Figur ist dann nicht
// für immer – nach 1, 5 und 15 Minuten versucht es die 3D-Figur noch einmal.
let figurVersuche = 0;
let figurUhr = 0;
function figurSpaeter() {
  clearTimeout(figurUhr);
  if (figurVersuche >= 3) return;
  figurUhr = setTimeout(() => { if (!figur.d3) figurLaden(true); }, [60_000, 300_000, 900_000][figurVersuche++]);
}
async function figurLaden(nochmal) {
  try {
    if (nochmal) {
      // eine Leinwand, deren Zeichner verloren ging, bekommt keinen neuen – also eine frische
      const alt = $('figur3d');
      const neu = alt.cloneNode(false);
      neu.hidden = false;
      alt.replaceWith(neu);
    }
    const m = await import('./figur3d.js');
    const d3 = m.figurStarten($('figur3d'), {
      ort: ortSetzen,
      beiKlick: gruessen,
      // erst mit dem ersten fertigen Bild einblenden – und Leif begrüßen
      bereit: () => {
        figur.flach.hidden = true;
        app.classList.remove('ohne3d');
        app.classList.add('mit3d');
        figurVersuche = 0;
        if (figurStand.gezeigt === 'bereit' && $('einrichtung').hidden) setTimeout(gruessen, 400);
      },
      // die Grafik hat den Zeichner weggenommen und nicht zurückgegeben
      verloren: () => { figur.d3?.stopp(); flachZeigen(); figurSpaeter(); },
    });
    figur.d3 = d3;
    // ein Neuversuch, der nie ein erstes Bild zeichnet, bliebe sonst halb hängen (flache Figur sichtbar, aber starr)
    // Gezählt wird nur sichtbare Zeit: Ein verborgenes Fenster zeichnet nicht – das ist kein gescheiterter Versuch.
    if (nochmal) {
      let sichtbar = 0;
      const waechter = () => {
        if (figur.d3 !== d3 || app.classList.contains('mit3d')) return;
        if (!document.hidden && ++sichtbar >= 6) { d3.stopp(); flachZeigen(); figurSpaeter(); return; }
        setTimeout(waechter, 5000);
      };
      setTimeout(waechter, 5000);
    }
    figur.d3.hell(document.documentElement.dataset.farbe === 'hell');
    figur.d3.lage(app.classList.contains('lage-quer') ? 'quer' : 'hoch');
    figur.d3.steuer(app.dataset.steuer === 'an');
    raenderMelden();
    if (figurStand.gezeigt) figur.d3.zustand(figurStand.gezeigt);
    window.__edgarFigur = figur.d3; // Testhilfe
  } catch (err) {
    // kein WebGL (oder die Datei fehlt): die flache Figur übernimmt
    flachZeigen();
    figurSpaeter();
  }
}
window.__edgarFigurNeu = () => figurLaden(true); // Testhilfe
function flachZeigen() {
  figur.d3 = null;
  window.__edgarFigur = null;
  figur.flach.hidden = false;
  figur.flach.className = 'figur zustand-' + (figurStand.gezeigt || 'bereit');
  $('figur3d').hidden = true;
  app.classList.remove('mit3d');
  app.classList.add('ohne3d');
  raum.style.setProperty('--bx', '50%');
  raum.style.setProperty('--by', '26%');
}

// ---------------------------------------------------------------- Werkzeuge in Worten: [Symbol, Text]

const WERKZEUG = {
  dorf_heute: () => ['kalender', 'schaut in deinen Tag'],
  todos_lesen: () => ['kreis-haken', 'liest die To-dos'],
  todo_anlegen: (e) => ['plus', `To-do: ${e.text || ''}`],
  todo_erledigt: (e) => (e.erledigt === false ? ['antwort', 'öffnet ein To-do wieder'] : ['haken', 'hakt ein To-do ab']),
  termine_lesen: () => ['kalender', 'schaut in den Kalender'],
  termin_anlegen: (e) => ['kalender', `trägt ein: ${e.titel || ''} · ${e.datum || ''}${e.zeit ? ' ' + e.zeit : ''}`],
  uhren_lesen: () => ['timer', 'schaut auf die Uhren'],
  uhr: (e) => ['timer', `${({ pomodoro: 'Pomodoro', timer: `Timer ${e.minuten || ''} min`, wecker: `Wecker ${e.zeit || ''}` })[e.aktion] || e.aktion}${e.titel ? ' – ' + e.titel : ''}`],
  buergermeister_auftrag: () => ['saeulen', 'gibt dem Bürgermeister einen Auftrag'],
  buergermeister_stand: () => ['saeulen', 'fragt beim Bürgermeister nach'],
  notiz: () => ['stift', 'notiert etwas'],
  fristen_lesen: () => ['hut', 'schaut auf die Fristen'],
  post_lesen: () => ['brief', 'liest die Post'],
  freigaben_lesen: () => ['schloss', 'schaut auf die Freigaben'],
  gewohnheiten_lesen: () => ['wiederholen', 'schaut auf die Gewohnheiten'],
  merken: () => ['funke', 'merkt sich etwas'],
  pc_vorhaben: (e) => ['hand', `fragt dich: ${e.was || ''}`],
  pc_bildschirme: () => ['bildschirm', 'schaut, welche Bildschirme da sind'],
  pc_fenster: () => ['fenster', 'schaut, welche Fenster offen sind'],
  pc_programme: (e) => ['lupe', e.suche ? `sucht „${e.suche}“` : 'schaut, was installiert ist'],
  pc_starten: (e) => {
    const id = String(e.id || '');
    if (id.startsWith('steam:')) return ['start', 'startet ein Steam-Spiel'];
    if (id.startsWith('epic:')) return ['start', `startet ${id.slice(5)} (Epic)`];
    return ['start', `startet ${id.replace(/^[a-z]+\d*:/, '').replace(/^.*\//, '').replace(/\.(lnk|url|app|desktop)$/i, '')}`];
  },
  pc_warten: (e) => ['sanduhr', `wartet ${e.sekunden || ''} s`],
  pc_ansehen: () => ['auge', 'schaut auf den Bildschirm'],
  pc_klicken: (e) => ['zeiger', `${e.doppelt ? 'Doppelklick' : 'klickt'}${e.knopf && e.knopf !== 'links' ? ' (' + e.knopf + ')' : ''}`],
  pc_tippen: (e) => ['tastatur', `tippt: ${(e.text || '').slice(0, 50)}`],
  pc_taste: (e) => ['tastatur', `drückt ${e.tasten || ''}`],
  pc_scrollen: (e) => ['rollen', `scrollt ${e.richtung || ''}`],
  // E312: direkte Griffe
  pc_medien: (e) => [
    ({ pause: 'pause', weiter: 'naechste', zurueck: 'naechste' })[e.tat] || 'start',
    ({ pause: 'hält die Wiedergabe an', spielen: 'lässt weiterspielen', umschalten: 'Wiedergabe an/aus', weiter: 'nächster Titel', zurueck: 'voriger Titel', stopp: 'stoppt die Wiedergabe' })[e.tat] || 'schaut, was läuft',
  ],
  pc_lautstaerke: (e) => {
    const ziel = e.ziel && e.ziel !== 'gesamt' ? ` (${e.ziel})` : '';
    if (e.wert !== undefined && e.wert !== '') return ['ton', `Lautstärke${ziel} auf ${e.wert} %`];
    if (Number(e.aendern)) return ['ton', `${Number(e.aendern) > 0 ? 'lauter' : 'leiser'}${ziel}`];
    if (e.stumm === true) return ['ton', `Ton aus${ziel}`];
    if (e.stumm === false) return ['ton', `Ton an${ziel}`];
    return ['ton', 'schaut auf den Mixer'];
  },
  pc_oeffnen: (e) => ['globus', `öffnet ${(e.adresse || '').replace(/^https?:\/\//, '').split(/[/?#]/)[0].slice(0, 60)} im Browser`],
  pc_fenster_holen: (e) => ['fenster', `${({ minimieren: 'minimiert', maximieren: 'maximiert', links: 'nach links:', rechts: 'nach rechts:', normal: 'normale Größe:' })[e.tat] || 'holt nach vorn:'} ${(e.fenster || '').slice(0, 40)}`],
  pc_folge: () => ['zeiger', 'mehrere Schritte am Stück'],
  // E316: Fenster als Text
  pc_lesen: (e) => ['auge', `liest ${e.fenster ? 'das Fenster ' + e.fenster.slice(0, 40) : 'das Fenster'}${e.suche ? ' (sucht „' + e.suche.slice(0, 40) + '“)' : ''}`],
  pc_druecken: (e) => ['zeiger', `drückt [${e.nr || ''}]`],
  pc_setzen: (e) => ['tastatur', `schreibt in [${e.nr || ''}]: ${(e.text || '').slice(0, 50)}`],
  widget_lesen: (e) => ['raster', e.name ? `liest das Widget „${e.name}“` : 'liest die Widget-Anleitung'],
  // E314
  knopf_anlegen: (e) => ['plus', `schlägt einen Knopf vor: ${e.titel || ''}`],
  WebSearch: (e) => ['lupe', `sucht: ${e.query || ''}`],
  WebFetch: (e) => ['globus', `liest ${(e.url || '').replace(/^https?:\/\//, '').slice(0, 60)}`],
};
/** Text zu einer Tat – was auch immer das Modell als Eingabe geschickt hat (Zahlen, Listen, Unsinn), hier wirft nichts */
function werkzeugText(name, e) {
  if (!Object.hasOwn(WERKZEUG, name)) return ['zahnrad', String(name)];
  const roh = e && typeof e === 'object' ? e : {};
  const eingabe = {};
  for (const [k, v] of Object.entries(roh)) eingabe[k] = v === null || typeof v === 'object' ? '' : typeof v === 'boolean' ? v : String(v);
  try {
    const [symbol, text] = WERKZEUG[name](eingabe);
    return [symbol, String(text)];
  } catch (err) {
    return ['zahnrad', String(name)];
  }
}
function tatZeile(symbol, text) {
  const k = el('div', 'tat');
  k.append(ikon(symbol), el('span', '', text));
  return k;
}

// ---------------------------------------------------------------- Verlauf

let seit = 0;
let letzterStand = {};
let kennung = null;
let erstesMal = true;
let arbeitSeitLeif = false;
const verlauf = $('verlauf');
const offen = []; // Leifs Nachrichten, die schon zu sehen, aber noch nicht bestätigt sind
const live = { knoten: null, ziel: '', gezeigt: 0, rad: 0 };
let tippt = null;

const unten = () => verlauf.scrollHeight - verlauf.scrollTop - verlauf.clientHeight < 80;
const ruhig = window.matchMedia('(prefers-reduced-motion: reduce)');
let amEnde = true; // steht der Verlauf am Ende? Dann bleibt er dort, auch wenn sich die Größe ändert
let zielEndeBis = 0;
let endePruefen = 0;
let letztesTop = 0;
let losBis = 0; // Leif rollt gerade selbst: so lange zieht nichts ans Ende zurück – auch keine fließende Antwort
/** soll der Verlauf dem Ende folgen? (auch mitten im weichen Rollen – aber nie gegen Leifs Hand) */
const folgt = () => performance.now() > losBis && (amEnde || unten());
function leifRollt() {
  if (verlauf.scrollHeight - verlauf.clientHeight < 4) return; // nichts zu rollen
  losBis = performance.now() + 1500;
  amEnde = false;
  zielEndeBis = 0;
  clearTimeout(endePruefen);
  // hat er doch nicht gerollt (Taste am Anschlag), gilt wieder, wo der Verlauf wirklich steht
  endePruefen = setTimeout(() => { amEnde = unten(); runterZeigen(!amEnde); }, 1600);
}
function nachUnten(weich) {
  amEnde = true;
  losBis = 0;
  zielEndeBis = performance.now() + 700; // weiches Rollen ist unterwegs noch nicht „unten“
  letztesTop = verlauf.scrollTop; // von hier geht es nur abwärts – alles darüber war Leif
  verlauf.scrollTo({ top: verlauf.scrollHeight, behavior: weich && !ruhig.matches ? 'smooth' : 'auto' });
  runterZeigen(false);
  // ist das Rollen vorbei, zählt, wo der Verlauf wirklich steht (ein Sprung mittendrin meldet sich nicht immer)
  clearTimeout(endePruefen);
  endePruefen = setTimeout(() => { amEnde = unten(); runterZeigen(!amEnde); }, 900);
}
// Knopf „nach unten“: nur, wenn Leif hochgerollt hat; mit Punkt, wenn inzwischen etwas Neues kam
const runter = $('runter');
function runterZeigen(an, neues) {
  if (!an) runter.classList.remove('neues');
  else if (neues) runter.classList.add('neues');
  runter.classList.toggle('da', an);
  runter.tabIndex = an ? 0 : -1;
}
let rollRad = 0;
verlauf.addEventListener('scroll', () => {
  // sofort (nicht erst im nächsten Bild – dort hätte eine fließende Antwort schon wieder ans Ende gezogen):
  // das weiche Rollen ans Ende geht nur abwärts – geht es aufwärts, war das Leif (auch mitten im Rollen)
  const top = verlauf.scrollTop;
  if (top < letztesTop - 2) {
    zielEndeBis = 0;
    if (performance.now() < losBis + 400) losBis = performance.now() + 1500; // er zieht weiter (Rollbalken, Finger)
    else amEnde = unten();
  }
  letztesTop = top;
  if (rollRad) return;
  rollRad = requestAnimationFrame(() => {
    rollRad = 0;
    const u = unten();
    if (performance.now() < losBis) amEnde = verlauf.scrollHeight - verlauf.scrollTop - verlauf.clientHeight < 2;
    else if (u || performance.now() > zielEndeBis) amEnde = u;
    runterZeigen(!amEnde && !u);
  });
}, { passive: true });
// Leifs Hand am Verlauf: Rad nach oben, Tasten, Finger, Rollbalken – sofort loslassen
verlauf.addEventListener('wheel', (e) => { if (e.deltaY < 0) leifRollt(); }, { passive: true });
verlauf.addEventListener('keydown', (e) => { if (['PageUp', 'ArrowUp', 'Home'].includes(e.key)) leifRollt(); });
let fingerY = null;
verlauf.addEventListener('touchstart', (e) => { fingerY = e.touches[0]?.clientY ?? null; }, { passive: true });
verlauf.addEventListener('touchmove', (e) => {
  const y = e.touches[0]?.clientY;
  if (fingerY !== null && y !== undefined && y > fingerY + 6) leifRollt(); // Finger nach unten = Inhalt nach oben
}, { passive: true });
verlauf.addEventListener('pointerdown', (e) => { if (e.target === verlauf && e.offsetX >= verlauf.clientWidth) leifRollt(); });
// Fenster, Bühne oder Eingabe ändern die Höhe des Verlaufs → das Ende bleibt im Blick
new ResizeObserver(() => { if (amEnde) verlauf.scrollTop = verlauf.scrollHeight; }).observe(verlauf);
runter.addEventListener('click', () => {
  nachUnten(true);
  if (document.activeElement === runter) textfeld.focus(); // der Knopf verschwindet – der Fokus bliebe sonst im Nichts
});

function leerZeigen() {
  if (verlauf.children.length) return;
  const l = el('div', 'leer-chat');
  l.append(el('b', '', 'Hallo, ich bin Edgar.'), el('span', '', 'Sag mir einfach, was ich tun soll – To-dos, Termine, Timer, etwas am PC, oder ich geb dem Bürgermeister einen Auftrag fürs Dorf.'));
  verlauf.append(l);
}

// Zeitmarke wie in Nachrichten: nur, wenn seit der letzten Nachricht eine Weile vergangen ist
let letzteZeit = 0;
function zeitmarke(ms) {
  if (!ms) return null;
  const vorher = letzteZeit;
  letzteZeit = ms;
  const d = new Date(ms);
  const v = new Date(vorher);
  if (vorher && ms - vorher < 30 * 60_000 && d.toDateString() === v.toDateString()) return null;
  const k = el('div', 'zeitmarke');
  k.dataset.ms = String(ms);
  k.append(el('b', '', tagWort(d)), ` ${zweistellig(d.getHours())}:${zweistellig(d.getMinutes())}`);
  return k;
}
function tagWort(d) {
  const heute = new Date();
  const gestern = new Date(heute.getFullYear(), heute.getMonth(), heute.getDate() - 1);
  return d.toDateString() === heute.toDateString() ? 'Heute'
    : d.toDateString() === gestern.toDateString() ? 'Gestern'
      : d.toLocaleDateString('de-AT', { weekday: 'short', day: 'numeric', month: 'short' });
}
/** um Mitternacht wird aus „Heute“ „Gestern“ – auch in einem Fenster, das tagelang offen ist */
function zeitmarkenAuffrischen() {
  for (const k of verlauf.querySelectorAll('.zeitmarke[data-ms]')) {
    const wort = tagWort(new Date(Number(k.dataset.ms)));
    if (k.firstElementChild && k.firstElementChild.textContent !== wort) k.firstElementChild.textContent = wort;
  }
}
function anhaengen(k) {
  if (tippt?.parentNode) verlauf.insertBefore(k, tippt);
  else verlauf.append(k);
}
/** ein Fenster, das tagelang offen ist, behält nur die letzten Einträge (das Programm selbst hält 300) */
const MAX_KNOTEN = 400;
function kuerzen() {
  if (!amEnde) return; // nicht unter Leifs Augen wegschneiden, wenn er gerade oben liest
  while (verlauf.children.length > MAX_KNOTEN) verlauf.firstElementChild.remove();
  letztesTop = verlauf.scrollTop; // das Wegschneiden oben ist kein Rollen von Leif
}

// woher Leifs Nachricht kam – E310: per Telegram (Leif war weg), E311: gesprochen bzw. mit Kopiertem,
// E314: in einem seiner Knöpfe hinterlegt (nicht eben getippt)
const QUELLE = { telegram: ['flieger', 'per Telegram'], sprache: ['mikro', 'gesprochen'], ablage: ['kopie', 'mit Kopiertem'], markiert: ['kopie', 'mit Markiertem'], knopf: ['blitz', 'aus deinem Knopf'] };
function quelleMarke(quelle) {
  const [symbol, text] = QUELLE[quelle] || [];
  if (!symbol) return null;
  const q = el('div', 'quelle');
  q.append(ikon(symbol), el('span', '', text));
  return q;
}

/** „nochmal“: eine frühere Karte wieder auf die Bühne */
function nochmalKnopf(karte) {
  const b = el('button', '', 'nochmal');
  b.type = 'button';
  b.addEventListener('click', () => versuche(() => karteVonLeif(karte)));
  return b;
}

function eintragBauen(e) {
  let k;
  if (e.von === 'leif') {
    k = el('div', 'nachricht leif', e.text);
    const q = quelleMarke(e.quelle);
    if (q) k.append(q);
  }
  else if (e.von === 'edgar') { k = el('div', 'nachricht edgar'); k.append(markdown(e.text)); }
  else if (e.von === 'werkzeug') k = tatZeile(...werkzeugText(e.text, e.karte));
  else if (e.von === 'karte') {
    k = tatZeile('bild', `zeigt: ${e.text || KARTEN_TITEL[e.karte?.art] || 'etwas'}`);
    k.append(nochmalKnopf(e.karte));
  } else if (e.von === 'sofort') {
    // E314: vom Programm selbst erledigt (Sofort-Spur) – eine kurze Zeile, keine Sprechblase
    k = tatZeile('blitz', e.text);
    k.classList.add('sofort');
    if (e.karte) k.append(nochmalKnopf(e.karte));
  } else if (e.von === 'fehler') k = el('div', 'nachricht fehler', e.text);
  else k = el('div', e.quelle === 'telegram' ? 'nachricht hinweis telegram' : 'nachricht hinweis', e.text);
  return k;
}

function eintragZeigen(e, neu) {
  verlauf.querySelector('.leer-chat')?.remove();
  // Leifs eigene Nachricht steht schon da → nur bestätigen
  if (e.von === 'leif') {
    const i = offen.findIndex((o) => o.text === e.text);
    if (i >= 0) {
      const k = offen.splice(i, 1)[0].knoten;
      k.classList.remove('offen');
      const q = quelleMarke(e.quelle);
      if (q && !k.querySelector('.quelle')) k.append(q);
      return;
    }
  }
  // die fertige Antwort übernimmt die Blase der entstehenden (kein Springen)
  if (e.von === 'edgar' && live.knoten) {
    const k = live.knoten;
    liveLeeren(false);
    k.className = 'nachricht edgar';
    k.removeAttribute('aria-hidden');
    k.replaceChildren(markdown(e.text));
    // steht inzwischen etwas dahinter (eine Tat), gehört die fertige Antwort ans Ende
    if (k.nextElementSibling && k.nextElementSibling !== tippt) anhaengen(k);
    return;
  }
  if (e.von === 'leif' || e.von === 'edgar') {
    const marke = zeitmarke(e.zeit);
    if (marke) anhaengen(marke);
  }
  const k = eintragBauen(e);
  if (neu) k.classList.add('neu');
  anhaengen(k);
}

// entstehende Antwort: der Text fließt gleichmäßig nach, auch wenn er in Schüben ankommt
function liveLeeren(entfernen) {
  cancelAnimationFrame(live.rad);
  if (entfernen) live.knoten?.remove();
  live.knoten = null;
  live.ziel = '';
  live.gezeigt = 0;
  live.rad = 0;
}
function liveSchritt() {
  live.rad = 0;
  if (!live.knoten) return;
  const offenZeichen = live.ziel.length - live.gezeigt;
  if (offenZeichen <= 0) return;
  // Jedes Mal wird die ganze entstehende Antwort neu gesetzt – das reicht 30-mal je Sekunde (lange Antworten: 15-mal)
  const jetzt = performance.now();
  if (jetzt - (live.zuletzt || 0) < (live.ziel.length > 4000 ? 62 : 30)) { live.rad = requestAnimationFrame(liveSchritt); return; }
  live.zuletzt = jetzt;
  const warUnten = folgt();
  live.gezeigt += ruhig.matches ? offenZeichen : Math.max(1, Math.ceil(offenZeichen / 4));
  const inhalt = markdown(live.ziel.slice(0, live.gezeigt));
  (inhalt.lastElementChild || inhalt).append(el('span', 'cursor'));
  live.knoten.replaceChildren(inhalt);
  if (warUnten) nachUnten(false);
  figur.d3?.spricht();
  if (live.gezeigt < live.ziel.length) live.rad = requestAnimationFrame(liveSchritt);
}
function liveSetzen(text) {
  if (!text.trim()) { if (live.knoten) liveLeeren(true); return; }
  if (!live.knoten) {
    live.knoten = el('div', 'nachricht edgar live neu');
    live.knoten.setAttribute('aria-hidden', 'true'); // angesagt wird die fertige Antwort, nicht jedes Zeichen
    verlauf.querySelector('.leer-chat')?.remove();
    verlauf.append(live.knoten);
  }
  if (!text.startsWith(live.ziel.slice(0, live.gezeigt))) live.gezeigt = 0;
  live.ziel = text;
  if (!live.rad) live.rad = requestAnimationFrame(liveSchritt);
}

function tipptZeigen(an) {
  if (!an) { tippt?.remove(); tippt = null; return; }
  if (!tippt) {
    tippt = el('div', 'nachricht edgar tippt neu');
    tippt.setAttribute('aria-hidden', 'true');
    const p = el('span', 'punkte');
    p.append(el('span'), el('span'), el('span'));
    tippt.append(p);
  }
  if (verlauf.lastElementChild !== tippt) verlauf.append(tippt);
}

let abfrageNr = 0;
/** fragt nach Neuem; `warten` (ms): so lange darf das Programm warten, bis sich etwas ändert. Liefert, ob sich etwas getan hat. */
async function abfragen(warten = 0) {
  let n;
  try {
    n = await aufruf('edgar_neues', { seit, kennung: warten ? kennung : null, warten });
  } catch (err) {
    return null; // das Programm antwortet nicht – die Schleife macht eine Pause
  }
  // zwei Abfragen können sich überholen: eine ältere Antwort darf den neueren Stand nicht zurückdrehen
  abfragen.mitKennung = n.kennung !== undefined;
  const standNr = Number(/^(\d+)-/.exec(String(n.kennung ?? ''))?.[1] ?? NaN);
  if (standNr < abfragen.standNr && !n.neuBegonnen) return false;
  if (!Number.isNaN(standNr)) abfragen.standNr = standNr;
  const merkmal = n.kennung ?? JSON.stringify([n.nr, n.zustand, (n.live || '').length, n.wartend, n.buehneNr, n.haende]);
  const geaendert = merkmal !== abfragen.merkmal;
  abfragen.merkmal = merkmal;
  if (n.kennung !== undefined) kennung = n.kennung;
  abfrageNr++;
  const warUnten = folgt();
  if (n.neuBegonnen) { verlauf.textContent = ''; liveLeeren(false); tippt = null; offen.length = 0; seit = 0; letzteZeit = 0; }
  let neues = 0;
  for (const e of n.eintraege) {
    if (e.nr <= seit) continue; // zwei Abfragen können dasselbe bringen
    const neu = !erstesMal;
    try {
      eintragZeigen(e, neu);
    } catch (err) {
      // ein Eintrag, den die Seite nicht zeigen kann, hält den Rest nicht auf
      anhaengen(el('div', 'nachricht hinweis', '(ein Eintrag ließ sich nicht anzeigen)'));
    }
    neues++;
    if (neu) {
      if (e.von === 'leif') arbeitSeitLeif = false;
      if (e.von === 'werkzeug' || e.von === 'karte') arbeitSeitLeif = true;
      if (e.von === 'edgar') {
        if (arbeitSeitLeif) kurzerZustand('freut', 1700);
        else figur.d3?.stupsen();
      }
      if (e.von === 'karte') kurzerZustand('zeigt', 3500);
      if (e.von === 'fehler') kurzerZustand('fehler', 6000);
      // E314: Die Sofort-Spur hat etwas getan – steht eine Karte dazu auf der Bühne (To-dos, Uhren), gleich nachsehen
      if (e.von === 'sofort') { figur.d3?.stupsen(); karteBald(); }
      if (e.von === 'werkzeug') {
        figurStand.blasenText = werkzeugText(e.text, e.karte)[1];
        // der Eintrag kommt mit der Ankündigung der Tat: gleich einmal nachsehen – und noch einmal, wenn sie durch ist
        if (!/^pc_|^Web/.test(String(e.text))) { tatOffen = true; karteBald(); }
      } else if (tatOffen) { tatOffen = false; karteBald(); }
    }
  }
  if (n.nr >= seit || n.neuBegonnen) seit = n.nr;
  kuerzen();
  liveSetzen(n.live || '');
  const arbeitet = n.zustand !== 'bereit' || n.wartend > 0;
  if (tatOffen && !arbeitet) { tatOffen = false; karteBald(); }
  tipptZeigen(arbeitet && !(n.live || '').trim());
  if (erstesMal) nachUnten(false);
  else if (neues && (warUnten || n.eintraege.some((e) => e.von === 'leif'))) nachUnten(true);
  else if (warUnten && tippt) nachUnten(false);
  else if (neues && !warUnten) runterZeigen(true, true);
  leerZeigen();
  if (!arbeitet && document.activeElement === $('stopp')) textfeld.focus({ preventScroll: true });
  $('stopp').hidden = !arbeitet;
  $('wartet').hidden = !n.wartend;
  $('wartet').textContent = n.wartend ? `Noch ${n.wartend} Nachricht${n.wartend > 1 ? 'en' : ''} in der Schlange` : '';
  wegZeigen(n.weg);
  still(() => hinweiseZeigen(n.hinweise || []));
  still(() => knoepfeZeigen(n.knoepfe));
  still(() => vorschlagZeigen(n.knopfVorschlag || null));
  still(() => ablageZeigen(n.ablage || null, n.ablageHinweis || ''));
  still(() => zielZeigen(n.ziel || null));
  still(() => markiertesZeigen(n.markiertes));
  still(() => sprechenZeigen(n));
  handZeigen(n.haende || {});
  const steuer = !!n.haende?.erlaubnis;
  if ((app.dataset.steuer === 'an') !== steuer) {
    app.dataset.steuer = steuer ? 'an' : 'aus';
    figur.d3?.steuer(steuer);
    steuerSeit = steuer && !erstesMal ? Date.now() : 0;
  }
  // Bühne: Karte · Live-Bild, solange Edgar am Steuer ist · Protokoll (bleibt, bis Leif ✕ tippt)
  const bildName = n.haende?.letztes?.bild || '';
  if (!steuer) { pcWegBis = 0; karteVorBild = null; }
  // Zeigt Edgar etwas, während er am Steuer ist, gewinnt das Neuere: die Karte – bis das nächste Bild kommt.
  // (Vorher blieb das letzte Bildschirmfoto stehen, solange die Erlaubnis lief – bis zu einer Stunde.)
  const karteNeu = !erstesMal && n.buehneNr !== letzterStand.buehneNr;
  if (steuer && karteNeu && buehnenModus === 'pc') {
    if (n.buehne) { karteVorBild = bildName; buehnenModus = 'karte'; pcBildName = ''; }
  } else if (steuer && karteNeu && !n.buehne) karteVorBild = null; // Karte weggeräumt → wieder zusehen
  if (karteVorBild !== null && karteVorBild !== bildName) karteVorBild = null;
  // E313: Steht das Regal offen und Edgar zeigt etwas, gewinnt seine Karte (Leif hat ihn eben darum gebeten)
  if (karteNeu && n.buehne && buehnenModus === 'regal') buehnenModus = 'karte';
  const zusehen = steuer && n.haende.erlaubnis.bis !== pcWegBis && karteVorBild === null;
  // ein Bild aus einer früheren Erlaubnis ist nicht „am Steuer“: Bis zum ersten neuen steht der Hinweis da
  const letztes = steuerSeit && n.haende?.letztes?.zeit < steuerSeit - 2000 ? null : n.haende?.letztes;
  const bildNeu = letztes?.bild && letztes.bild !== pcBildName;
  if (zusehen && buehnenModus !== 'protokoll' && buehnenModus !== 'probe' && buehnenModus !== 'regal' && (buehnenModus !== 'pc' || bildNeu)) pcBildZeigen(letztes, 'pc');
  else if (!steuer && buehnenModus === 'pc') { buehnenModus = 'karte'; pcBildName = ''; buehneZeigen(n.buehne); }
  else if (buehnenModus === 'karte' && (erstesMal || karteNeu)) buehneZeigen(n.buehne);
  letzterStand = n;
  if (erstesMal) verlauf.removeAttribute('aria-busy'); // der erste Schwung ist da – ab jetzt wird Neues angesagt
  erstesMal = false;
  figurZeigen(n.zustand);
  return geaendert || neues > 0;
}

// E310: Weg-Modus – Knopf „Ich gehe“ / „Bin da“ und das Band darüber. Der Knopf springt sofort um (wie die Haken).
let wegAnzeige = null;
function wegZeigen(w) {
  if (!w) return;
  const schluessel = `${w.weg}|${w.knopf}|${w.grund}`;
  if (schluessel === wegAnzeige) return;
  wegAnzeige = schluessel;
  const knopf = $('knopf-weg');
  knopf.setAttribute('aria-pressed', w.weg ? 'true' : 'false');
  knopf.setAttribute('aria-label', w.weg ? 'Bin da' : 'Ich gehe');
  knopf.title = w.weg ? 'Bin da – Edgar antwortet wieder hier' : 'Ich gehe – Edgar antwortet dir per Telegram';
  app.dataset.weg = w.weg ? 'an' : 'aus';
  $('weg').hidden = !w.weg;
  $('weg-text').textContent = w.weg ? `Du bist weg${w.grund ? ` (${w.grund})` : ''} – ich antworte per Telegram.` : '';
}
async function wegSetzen(weg) {
  const alt = letzterStand.weg;
  wegZeigen({ weg, knopf: weg, grund: weg ? 'du hast „Ich gehe“ gedrückt' : '' });
  try {
    await aufruf('edgar_weg', { weg });
    abfragen();
  } catch (err) {
    wegAnzeige = null;
    if (alt) wegZeigen(alt);
    meldung('Das hat nicht geklappt', String(err?.message || err));
  }
}

// E311: Hinweise über der Eingabe – Edgar meldet sich von selbst (Termin gleich, Frist heute, Freigabe, wichtige
// Mail, Bürgermeister fertig). Höchstens drei, Leif klickt sie weg oder lässt sie ablaufen. Text nur als Text.
const HINWEIS_SYMBOL = { termin: 'kalender', frist: 'hut', freigabe: 'schloss', post: 'brief', buergermeister: 'saeulen' };
const HINWEIS_KARTE = { termin: 'termine', frist: 'fristen', freigabe: 'freigaben', post: 'post', buergermeister: 'buergermeister' };
const hinweiseGesehen = new Set();
let hinweiseRoh = '';
function karteVonLeif(karte) {
  // Leifs Klick gilt auch, wenn gerade das Live-Bild oder das Protokoll auf der Bühne steht
  if (buehnenModus !== 'karte') { buehnenModus = 'karte'; pcBildName = ''; karteVorBild = letzterStand.haende?.letztes?.bild || ''; }
  return aufruf('edgar_buehne', { karte }).then(() => abfragen());
}
function hinweiseZeigen(liste) {
  const roh = JSON.stringify(liste.map((h) => [h.schluessel, h.titel, h.text]));
  if (roh === hinweiseRoh) return;
  hinweiseRoh = roh;
  const neu = liste.filter((h) => !hinweiseGesehen.has(h.schluessel));
  const zeilen = liste.map((h) => {
    const z = el('div', 'hinweis-zeile');
    z.dataset.art = h.art;
    if (!erstesMal && neu.includes(h)) z.classList.add('neu');
    const was = el('span', 'was');
    was.append(el('b', '', h.titel), el('span', '', h.text));
    was.title = `${h.titel} – ${h.text}`;
    const weg = () => { z.remove(); if (!$('hinweise').childElementCount) $('hinweise').hidden = true; return aufruf('edgar_hinweis_weg', { schluessel: h.schluessel }); };
    const zeigen = knopf('Zeigen', '', async () => {
      // nur der Auftrag hat einen eigenen Titel – Termine, Fristen … zeigt die Bühne als ganze Liste
      const karte = h.art === 'buergermeister' ? { art: 'buergermeister', titel: h.titel, chatId: h.chat_id } : { art: HINWEIS_KARTE[h.art] || 'heute', titel: null };
      await karteVonLeif(karte);
      await weg();
    });
    z.append(ikon(HINWEIS_SYMBOL[h.art] || 'glocke'), was, zeigen, symbolKnopf('x', 'Ausblenden', 'rund', weg));
    return z;
  });
  $('hinweise').replaceChildren(...zeilen);
  $('hinweise').hidden = !zeilen.length;
  for (const h of liste) hinweiseGesehen.add(h.schluessel);
  // Edgar winkt einmal und sagt, worum es geht – nicht beim ersten Bild (das ist kein „neu“)
  if (!erstesMal && neu.length) {
    kurzerZustand('zeigt', 4000, neu[0].titel);
    figur.d3?.winken();
    figurZeigen(letzterStand.zustand || 'bereit');
  }
}

// E311: Kopiertes (Kürzel „Edgar holen“) – wartet als Chip, geht mit der nächsten Nachricht mit
// E315: `markiert` = das Programm hat es beim Kürzel selbst aus Leifs Fenster geholt (sonst lag es schon in der Zwischenablage)
let ablageDa = false;
let ablageMarkiert = false;
/** `hinweis` (E315) = warum das Kürzel nicht selbst kopiert hat oder nichts mitbringt – steht auch ohne Chip da */
function ablageZeigen(a, hinweis) {
  ablageDa = !!a;
  ablageMarkiert = !!a?.markiert;
  const wort = ablageMarkiert ? 'Markiertes' : 'Kopiertes';
  $('ablage').hidden = !a && !hinweis;
  $('ablage').classList.toggle('nur-hinweis', !a && !!hinweis);
  $('ablage-text').textContent = a ? `${wort} mitschicken: „${a.vorschau.replace(/\s+/g, ' ').trim()}${a.laenge > a.vorschau.length ? ' …' : ''}“` : '';
  $('ablage-hinweis').textContent = hinweis || '';
  $('ablage-hinweis').hidden = !hinweis;
  $('ablage-weg').title = a ? 'Nicht mitschicken' : 'Schließen';
  $('ablage-weg').setAttribute('aria-label', a ? `${wort} nicht mitschicken` : 'Hinweis schließen');
  hoeheAnpassen();
}
// E315: Leifs Schalter „Markiertes mitnehmen“ (Einstellungen → Am PC) – springt sofort um, bei Fehler zurück
let markiertesAn;
function markiertesZeigen(an) {
  $('markiertes-reihe').hidden = an === undefined;
  if (an === markiertesAn) return;
  markiertesAn = an;
  $('e-markiertes').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.wert === 'an') === !!an)));
}
$('e-markiertes').addEventListener('click', (e) => {
  const w = e.target.closest('button')?.dataset.wert;
  if (!w || (w === 'an') === markiertesAn) return;
  const vorher = markiertesAn;
  markiertesZeigen(w === 'an');
  versuche(async () => {
    try { await aufruf('edgar_markiertes', { an: w === 'an' }); } catch (err) { markiertesZeigen(vorher); throw err; }
    await abfragen();
  });
});
$('ablage-weg').addEventListener('click', () => versuche(() => { ablageZeigen(null, ''); return aufruf('edgar_ablage_weg').then(() => abfragen()); }));

// E311: Sprechen – Knopf oder Kürzel: drücken, sprechen, noch einmal drücken
let sprechenFaehig = false;
let sprechenZustand = '';
function sprechenZeigen(n) {
  sprechenFaehig = !!n.faehig?.sprechen;
  sprechenZustand = n.sprechen || '';
  const fehler = n.sprechenFehler || '';
  const band = $('sprechen');
  band.hidden = !sprechenZustand && !fehler;
  band.dataset.art = sprechenZustand || (fehler ? 'fehler' : '');
  $('sprechen-text').textContent = sprechenZustand === 'hoert' ? 'Ich höre zu …' : sprechenZustand === 'schreibt' ? 'Ich schreibe mit …' : fehler;
  $('sprechen-los').hidden = sprechenZustand !== 'hoert';
  $('sprechen-weg').hidden = sprechenZustand === 'schreibt';
  $('mikro').setAttribute('aria-pressed', String(sprechenZustand === 'hoert'));
  $('mikro').setAttribute('aria-label', sprechenZustand === 'hoert' ? 'Senden, was ich gesagt habe' : 'Mit Edgar sprechen');
  hoeheAnpassen();
}
const sprechenUmschalten = () => versuche(() => aufruf('edgar_sprechen').then(() => abfragen()));
$('mikro').addEventListener('click', sprechenUmschalten);
$('sprechen-los').addEventListener('click', sprechenUmschalten);
$('sprechen-weg').addEventListener('click', () => versuche(() => aufruf('edgar_sprechen_abbrechen').then(() => abfragen())));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && sprechenZustand === 'hoert' && !frageOffen && $('einrichtung').hidden) versuche(() => aufruf('edgar_sprechen_abbrechen').then(() => abfragen()));
});

// Schleife: das Programm antwortet, sobald sich etwas ändert (E299). Antwortet es sofort (älteres Programm,
// Nachbau im Test), macht die Seite selbst eine kurze Pause.
let schleifeFehler = 0;
async function schleife() {
  const beschaeftigt = letzterStand.zustand && letzterStand.zustand !== 'bereit';
  const warten = beschaeftigt ? 400 : 1500;
  const start = performance.now();
  let pause = 1000;
  try {
    const geaendert = await abfragen(warten);
    if (geaendert === null) {
      // nicht 25-mal je Sekunde gegen ein Programm anrennen, das gerade nicht antwortet; nach ein paar Versuchen sagen
      if (++schleifeFehler === 4) { $('wartet').hidden = false; $('wartet').textContent = 'Das Programm antwortet gerade nicht – ich versuche es weiter.'; }
      return;
    }
    schleifeFehler = 0;
    const gewartet = performance.now() - start >= warten * 0.6;
    // ein Programm mit Kennung wartet selbst – kam die Antwort früh (eine Sofort-Abfrage war schneller), gleich weiter
    // während eine Antwort fließt, weckt jedes Textstück – 20 Abfragen je Sekunde genügen (der Text fließt ohnehin nach)
    pause = geaendert ? (letzterStand.live ? 50 : 16) : gewartet ? 0 : abfragen.mitKennung ? 40 : beschaeftigt ? 250 : 1000;
  } finally {
    // was auch passiert: die Schleife läuft weiter
    setTimeout(schleife, pause);
  }
}

// ---------------------------------------------------------------- Eingabe

const textfeld = $('text');
function hoeheAnpassen() {
  textfeld.style.height = 'auto';
  textfeld.style.height = Math.min(textfeld.scrollHeight, 160) + 'px';
  const leer = !textfeld.value.trim();
  $('senden').disabled = leer && !ablageDa;
  // E311: das Mikro steht da, wo sonst „Senden“ gebraucht würde – nur bei leerem Feld (und während es zuhört)
  $('mikro').hidden = !sprechenFaehig || ((!leer || ablageDa) && sprechenZustand !== 'hoert');
}
function blickAufsFeld() {
  if (!figur.d3) return;
  if (document.activeElement === textfeld && textfeld.value) {
    const r = textfeld.getBoundingClientRect();
    figur.d3.interesse(r.left + r.width / 2, r.top + r.height / 2);
  } else figur.d3.interesse(null);
}
textfeld.addEventListener('input', () => { hoeheAnpassen(); figurStand.letzteTat = Date.now(); blickAufsFeld(); });
textfeld.addEventListener('blur', blickAufsFeld);
let letzteEingabe = '';
textfeld.addEventListener('keydown', (e) => {
  // 229: Enter bestätigt gerade eine Eingabehilfe (IME) – das ist noch kein Senden
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); senden(); }
  // Pfeil hoch im leeren Feld: die letzte Nachricht noch einmal (zum Ändern)
  else if (e.key === 'ArrowUp' && !textfeld.value && letzteEingabe) { e.preventDefault(); textfeld.value = letzteEingabe; hoeheAnpassen(); }
});
// kommt das Fenster nach vorn, kann Leif gleich tippen
window.addEventListener('focus', () => { if ($('einrichtung').hidden && $('dialog').hidden) textfeld.focus(); });
$('eingabe').addEventListener('submit', (e) => { e.preventDefault(); senden(); });
$('stopp').addEventListener('click', () => versuche(() => aufruf('edgar_stopp').then(() => abfragen())));
$('schnell').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b?.dataset.id) knopfDruecken(b);
});
// die schwebende Eingabe verdeckt nichts: der Verlauf bekommt unten so viel Platz, wie sie hoch ist
new ResizeObserver(() => {
  $('chat').style.setProperty('--unten', $('unten').offsetHeight + 'px');
  if (amEnde) verlauf.scrollTop = verlauf.scrollHeight;
}).observe($('unten'));

const ortszeit = () => new Date().toLocaleString('de-AT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

// E314 Griffbrett: Die Knöpfe über der Eingabe handeln ohne Edgar – das Programm führt ihre Schritte selbst aus.
let knoepfeRoh = '';
// welche Knöpfe gerade laufen – nach Kennung, nicht am Knoten: Die Leiste wird neu gebaut, sobald sich die Knöpfe ändern
const knopfLaeuft = new Set();
const knopfKnoten = (id) => [...$('schnell').children].find((x) => x.dataset.id === id);
function knoepfeZeigen(liste) {
  if (!Array.isArray(liste)) return; // ein Programm ohne Griffbrett: die vier festen Knöpfe bleiben stehen
  const roh = JSON.stringify(liste);
  if (roh === knoepfeRoh) return;
  knoepfeRoh = roh;
  $('schnell').replaceChildren(...liste.map((k) => {
    const b = el('button', k.eigen ? 'eigen' : '', k.titel);
    b.type = 'button';
    b.dataset.id = k.id;
    b.title = (k.schritte || []).join(' · ');
    if (knopfLaeuft.has(k.id)) b.setAttribute('aria-disabled', 'true');
    return b;
  }));
  griffbrettListe(liste);
}
async function knopfDruecken(b) {
  const id = b.dataset.id;
  if (knopfLaeuft.has(id)) return;
  const k = (letzterStand.knoepfe || []).find((x) => x.id === id);
  const mitBuehne = k ? k.buehne : ['heute', 'todos', 'pomodoro', 'buergermeister'].includes(id);
  knopfLaeuft.add(id);
  b.setAttribute('aria-disabled', 'true');
  figurStand.letzteTat = Date.now();
  const nrVorher = letzterStand.buehneNr;
  try {
    const text = await aufruf('edgar_knopf', { id, zeit: ortszeit() });
    figur.d3?.nicken();
    // was der Knopf getan hat, sagt Edgar kurz an (nur eine Karte gezeigt: Das Programm schickt dann nichts)
    if (text) kurzerZustand('zeigt', 3200, String(text));
    // legt der Knopf etwas auf die Bühne, gilt Leifs Tipp auch, wenn dort gerade das Live-Bild, das Protokoll oder
    // das Regal steht (erst jetzt umschalten: Scheitert der Knopf, bleibt stehen, was da war)
    const anders = mitBuehne && buehnenModus !== 'karte';
    if (anders) { buehnenModus = 'karte'; pcBildName = ''; karteVorBild = letzterStand.haende?.letztes?.bild || ''; }
    const nr = letzterStand.buehneNr;
    await abfragen();
    // hatte die Abfrage-Schleife den neuen Stand schon (vor dem Umschalten), zeichnet ihn sonst niemand mehr
    if (anders && letzterStand.buehneNr === nr) buehneZeigen(letzterStand.buehne);
    karteBald();
  } catch (err) {
    kurzerZustand('fehler', 5000);
    // Die Schritte davor können schon gewirkt haben (Karte auf der Bühne, Uhr gestellt, To-do angelegt): nachsehen,
    // damit das Fenster zeigt, was wirklich ist – und nicht den Stand von vor dem Tipp
    try {
      await abfragen();
      if (mitBuehne && letzterStand.buehneNr !== nrVorher && letzterStand.buehne && buehnenModus !== 'karte') {
        buehnenModus = 'karte'; pcBildName = ''; karteVorBild = letzterStand.haende?.letztes?.bild || '';
        buehneZeigen(letzterStand.buehne);
      }
    } catch { /* die Meldung unten sagt, was los ist */ }
    karteBald();
    meldung('Das hat nicht geklappt', String(err?.message || err));
  } finally {
    knopfLaeuft.delete(id);
    knopfKnoten(id)?.removeAttribute('aria-disabled');
    b.removeAttribute('aria-disabled');
  }
}

// Edgars Vorschlag für einen neuen Knopf: Was er tut, hat das Programm aus den geprüften Schritten beschrieben
let vorschlagRoh = '';
/** so lange nehmen „Nein“/„Anlegen“ nichts an, wenn der Vorschlag eben unter Leifs Finger gewechselt hat */
const VORSCHLAG_RUHE_MS = 900;
function vorschlagZeigen(v) {
  const roh = JSON.stringify(v);
  if (roh === vorschlagRoh) return;
  const band = $('knopf-vorschlag');
  const gewechselt = !!v && !band.hidden && vorschlagRoh !== '' && vorschlagRoh !== 'null';
  vorschlagRoh = roh;
  if (!v) { band.replaceChildren(); band.hidden = true; return; }
  const kopf = el('div', 'kopf');
  const anzahl = (v.schritte || []).length;
  kopf.append(ikon('plus'), el('b', '', v.ersetzt ? `Knopf „${v.titel}“ ersetzen?` : `Neuer Knopf „${v.titel}“?`),
    el('small', 'anzahl', anzahl === 1 ? '1 Schritt' : `${anzahl} Schritte`));
  const schritte = el('ol', 'schritte');
  for (const s of v.schritte || []) schritte.append(el('li', '', s));
  // Die Kennung geht mit: Das Programm legt nur an, was Leif hier gesehen hat (tauscht Edgar den Vorschlag
  // inzwischen aus, lehnt es ab und zeigt den neuen)
  const frei = gewechselt ? Date.now() + VORSCHLAG_RUHE_MS : 0;
  const entscheiden = async (ja) => {
    if (Date.now() < frei) return;
    try { await aufruf('edgar_knopf_entscheiden', { ja, kennung: v.kennung ?? 0 }); } finally { await abfragen(); }
  };
  const knoepfe = el('div', 'knoepfe');
  knoepfe.append(knopf('Nein', '', () => entscheiden(false)), knopf('Anlegen', 'stark', () => entscheiden(true)));
  if (gewechselt) {
    knoepfe.classList.add('ruht');
    setTimeout(() => knoepfe.classList.remove('ruht'), VORSCHLAG_RUHE_MS);
  }
  band.replaceChildren(kopf, schritte, knoepfe);
  band.hidden = false;
  if (!erstesMal) { kurzerZustand('zeigt', 4000, 'Ein Knopf für dich?'); figur.d3?.winken(); }
}

// Einstellungen: Leifs eigene Knöpfe (löschen)
function griffbrettListe(liste) {
  const eigene = liste.filter((k) => k.eigen);
  const zeilen = eigene.map((k) => {
    const z = el('div', 'reihe');
    const was = el('span');
    was.append(el('b', '', k.titel), el('small', 'leise', (k.schritte || []).join(' · ')));
    z.append(was, knopf('Löschen', 'gefahr', async () => {
      if (!(await frage(`Knopf „${k.titel}“ löschen?`, 'Edgar kann ihn dir jederzeit wieder anlegen.', { ja: 'Löschen', gefahr: true }))) return;
      await aufruf('edgar_knopf_loeschen', { id: k.id });
      await abfragen();
    }));
    return z;
  });
  if (!zeilen.length) zeilen.push(el('p', 'leise', 'Noch keine eigenen Knöpfe.'));
  $('griffbrett-liste').replaceChildren(...zeilen);
}

async function senden(vorgabe) {
  const eingetippt = (vorgabe ?? textfeld.value).trim();
  // E311: mit Kopiertem auch ohne eigenen Text (nicht bei den Schnellknöpfen)
  const ablage = vorgabe === undefined && ablageDa;
  const text = eingetippt || (ablage ? (ablageMarkiert ? '(Markiertes)' : '(Kopiertes)') : '');
  if (!text) return;
  const zeit = ortszeit();
  // sofort zeigen – bestätigt wird, wenn das Programm die Nachricht hat
  verlauf.querySelector('.leer-chat')?.remove();
  const marke = zeitmarke(Date.now());
  if (marke) anhaengen(marke);
  const knoten = el('div', 'nachricht leif offen neu', text);
  const eintrag = { text, knoten };
  offen.push(eintrag);
  anhaengen(knoten);
  nachUnten(true);
  figur.d3?.nicken();
  if (vorgabe === undefined) { letzteEingabe = text; textfeld.value = ''; hoeheAnpassen(); blickAufsFeld(); }
  figurStand.letzteTat = Date.now();
  try {
    await aufruf('edgar_senden', { text: eingetippt, zeit, ablage });
    if (ablage) ablageZeigen(null);
    abfragen();
  } catch (err) {
    const i = offen.indexOf(eintrag);
    if (i >= 0) offen.splice(i, 1);
    knoten.remove();
    if (vorgabe === undefined && !textfeld.value) { textfeld.value = text; hoeheAnpassen(); }
    eintragZeigen({ von: 'fehler', text: String(err) }, true);
    nachUnten(true);
  }
}

// ---------------------------------------------------------------- Bühne

const KARTEN_TITEL = {
  heute: 'Heute', todos: 'To-dos', termine: 'Termine', uhren: 'Uhren', fristen: 'Fristen', post: 'Post',
  freigaben: 'Freigaben', gewohnheiten: 'Gewohnheiten', buergermeister: 'Bürgermeister', tafel: 'Tafel',
};
let buehneTakt = null;
let buehneLauf = 0;

function buehneFrisch() {
  const inhalt = $('buehne-inhalt');
  inhalt.classList.remove('frisch');
  void inhalt.offsetWidth;
  inhalt.classList.add('frisch');
  clearTimeout(buehneFrisch.t);
  buehneFrisch.t = setTimeout(() => inhalt.classList.remove('frisch'), 700);
  return inhalt;
}
let ruheLaden = null; // lädt den „Heute“-Überblick der Ruhe-Bühne neu
let karteLaden = null; // holt die Karte auf der Bühne sofort neu
// Zuletzt Gesehenes je Karte: zeigt Edgar sie wieder, steht sie SOFORT da und wird im Hintergrund aufgefrischt.
// Nur im Speicher dieses Fensters, höchstens 16 Karten.
const kartenMerk = new Map();
function karteMerken(schluessel, roh) {
  kartenMerk.delete(schluessel);
  kartenMerk.set(schluessel, roh);
  if (kartenMerk.size > 16) kartenMerk.delete(kartenMerk.keys().next().value);
}
/** Platzhalter, solange eine Karte das erste Mal lädt (erst nach einem Moment – schnelle Antworten brauchen ihn nicht) */
function geruest() {
  const g = el('div', 'geruest');
  g.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 4; i++) g.append(el('span'));
  return g;
}
let dorfVersatz = 0; // Uhr des Dorfs minus Uhr dieses PCs (ms), zuletzt gemessen
// die Uhrzeit des Dorfs ändert sich mit jeder Antwort – sie zählt nicht als Änderung der Karte
const OHNE_UHRZEIT = (k, v) => (k === 'jetztMs' ? undefined : v);
// für die Frage „hat sich etwas geändert?“: Auch der Start der Stoppuhr zählt nicht (er wird an Ort und Stelle nachgeführt)
const OHNE_ZEIT = (k, v) => (k === 'jetztMs' || k === 'startMs' ? undefined : v);
/** Uhren vom Dorf: Was sich nur mit der Zeit ändert (restMs laufender Uhren), fällt weg – sonst sähe jede Antwort
 *  anders aus und die Karte würde alle paar Sekunden neu gebaut (ein Klick dazwischen ginge verloren, E302). Die
 *  laufende Stoppuhr bekommt ihren Start in der Uhr des Dorfs, damit die Karte selbst weiterzählt. */
function uhrenNormal(d) {
  for (const u of d?.laufend || []) {
    if (u.pausiert) continue;
    if (u.art === 'stoppuhr') {
      if (u.startMs == null) u.startMs = (d.jetztMs || Date.now() + dorfVersatz) - (u.restMs || 0);
      delete u.restMs;
    } else if (u.endeMs) delete u.restMs;
  }
  return d;
}
// Karten, deren Wörter von der Uhr abhängen („morgen“, „heute abgelaufen“): alle fünf Minuten neu gesetzt, auch wenn
// das Dorf dasselbe schickt – sonst stünde über Nacht „morgen“ an einer Abgabe von heute
const ZEITKARTEN = new Set(['fristen', 'termine', 'todos']);
/** kleiner Hinweis im Kopf der Bühne, wenn die Karte gerade nicht aufgefrischt werden kann */
function buehneAlt(text) {
  const a = $('buehne-alt');
  if (a.textContent !== text) a.textContent = text;
  a.hidden = !text;
}
function buehneAnhalten() {
  buehneAlt('');
  aktivesWidget = null; // was jetzt noch aus einem alten Widget-Rahmen kommt, gilt nicht mehr
  bildBeobachter?.disconnect();
  bildBeobachter = null;
  clearInterval(buehneTakt);
  buehneTakt = null;
  ruheLaden = null;
  karteLaden = null;
  buehneLauf++;
}

function buehneZeigen(karte) {
  buehneAnhalten();
  const lauf = buehneLauf;
  const inhalt = buehneFrisch();
  inhalt.textContent = '';
  buehneBelegt(!!karte);
  if (!karte) {
    $('buehne-titel').textContent = 'Bühne';
    // Ruhe-Bühne: große Uhr, daneben der Tag auf einen Blick (wenn das Dorf etwas für heute hat)
    const ruhe = el('div', 'ruhe');
    const leerK = el('div', 'buehne-leer');
    const innen = el('div');
    const gross = el('div', 'gross');
    const tag = el('div', 'tag');
    innen.append(gross, tag);
    // der nächste Termin steht unter der Uhr; ändert er sich, wird nur diese Zeile neu geschrieben (nicht die Bühne)
    const terminM = el('div', 'marke');
    const terminT = el('span');
    terminM.append(ikon('kalender'), terminT);
    const terminZeigen = () => {
      if (terminT.textContent !== statusText.termin) terminT.textContent = statusText.termin;
      terminM.hidden = !statusText.termin;
    };
    terminZeigen();
    innen.append(terminM);
    leerK.append(innen);
    const heuteK = el('div', 'ruhe-heute');
    heuteK.hidden = true;
    ruhe.append(leerK, heuteK);
    inhalt.append(ruhe);
    let rohHeute = null;
    let heuteNr = 0;
    let heuteGezeigt = 0;
    let heuteUnterwegs = 0;
    const heuteZeigen = (dorfZeilen) => {
      const zeilen = mitEben('ruhe', dorfZeilen); // nur für die Frage „steht etwas da?“ – die Karte fügt selbst ein
      if (zeilen.length) heuteK.replaceChildren(el('div', 'ruhe-titel', 'Heute'), KARTE.heute({ zeilen: dorfZeilen }, () => setTimeout(() => heuteLaden(true), 450), 'ruhe'));
      heuteK.hidden = !zeilen.length;
      ruhe.classList.toggle('mit-heute', zeilen.length > 0);
    };
    // `gleich`: Leif hat eben etwas abgehakt → sofort neu holen; sonst nie zwei Abrufe zugleich
    const heuteLaden = async (gleich) => {
      if (stand.gekoppelt === false) return;
      if (heuteUnterwegs && !gleich) return;
      const meine = ++heuteNr;
      heuteUnterwegs++;
      try {
        const d = await aufruf('edgar_dorf', { art: 'heute', chatId: null });
        if (lauf !== buehneLauf || meine < heuteGezeigt) return;
        heuteGezeigt = meine;
        const zeilen = (d.zeilen || []).slice(0, 7);
        const neu = JSON.stringify(zeilen);
        const mitEbenNeu = neu + ebenSchluessel('ruhe'); // eben Abgehaktes kommt dazu bzw. läuft ab → neu bauen
        if (mitEbenNeu === rohHeute) return;
        rohHeute = mitEbenNeu;
        karteMerken('ruhe|', neu);
        heuteZeigen(zeilen);
      } catch (err) {
        // ein Aussetzer des Dorfs: Der Stand von eben bleibt stehen (die Anordnung springt nicht hin und her)
      } finally {
        heuteUnterwegs--;
      }
    };
    // der Tag von eben steht sofort da (kein Aufspringen, wenn eine Karte zugeht)
    const heuteGemerkt = kartenMerk.get('ruhe|');
    if (heuteGemerkt && stand.gekoppelt !== false) {
      try { heuteZeigen(JSON.parse(heuteGemerkt)); rohHeute = heuteGemerkt + ebenSchluessel('ruhe'); } catch (err) { kartenMerk.delete('ruhe|'); }
    }
    heuteLaden();
    ruheLaden = () => { terminZeigen(); heuteLaden(); };
    let alt = '';
    const zeichnen = () => {
      const d = new Date();
      const t = `${zweistellig(d.getHours())}:${zweistellig(d.getMinutes())}`;
      if (t === alt) return;
      alt = t;
      gross.textContent = t;
      tag.textContent = d.toLocaleDateString('de-AT', { weekday: 'long', day: 'numeric', month: 'long' });
    };
    zeichnen();
    buehneTakt = setInterval(zeichnen, 1000);
    return;
  }
  $('buehne-titel').textContent = karte.titel || KARTEN_TITEL[karte.art] || 'Bühne';
  if (karte.art === 'widget') { widgetZeigen(karte, inhalt, lauf); return; }
  if (karte.art === 'bild') { bildKarteZeigen(karte, inhalt, lauf); return; }
  if (karte.art === 'tafel') {
    const t = markdown(karte.text);
    t.classList.add('tafel');
    // steht der Titel der Karte gleich noch einmal als erste Überschrift da, reicht einer
    const kopf = t.firstElementChild;
    if (kopf && /^H[1-3]$/.test(kopf.tagName) && kopf.textContent.trim().toLowerCase() === String(karte.titel || '').trim().toLowerCase()) kopf.remove();
    inhalt.append(t);
    return;
  }
  let roh = null;
  let knoten = null;
  let ladeNr = 0;
  let gezeigtNr = 0;
  let unterwegs = 0;
  const art = karte.art === 'todos' && /heute/i.test(karte.titel || '') ? 'todos_heute' : karte.art;
  const schluessel = `${art}|${karte.chatId || ''}`;
  const bauen = (d) => (KARTE[karte.art] || (() => leer('Das kann ich hier nicht zeigen.', 'warnung')))(d, () => laden(true), art);
  const vergleich = (d) => JSON.stringify(d, OHNE_ZEIT) + (ZEITKARTEN.has(karte.art) ? `|${Math.floor(Date.now() / 300_000)}` : '') + (karte.art === 'todos' || karte.art === 'heute' ? `|${ebenSchluessel(art)}` : '');
  // `gleich`: Leif hat eben etwas geändert → sofort neu holen. Der Takt dagegen wartet, bis der letzte Abruf zurück
  // ist – bei einem langsamen Dorf käme sonst nie eine Antwort an, weil jede schon wieder überholt wäre.
  const laden = async (gleich) => {
    if (unterwegs && !gleich) return;
    const meine = ++ladeNr;
    unterwegs++;
    try {
      const d = await aufruf('edgar_dorf', { art, chatId: karte.chatId || null });
      // zwei Abrufe können sich überholen: verworfen wird nur, was älter ist als das schon Gezeigte
      if (lauf !== buehneLauf || meine < gezeigtNr) return;
      gezeigtNr = meine;
      buehneAlt('');
      if (art === 'uhren') uhrenNormal(d);
      const neu = vergleich(d);
      standVon = Date.now();
      if (neu === roh) { knoten?.uhrzeit?.(d.jetztMs, d); return; } // nichts geändert → nichts anfassen (kein Flackern, Rollstand bleibt)
      const erstes = roh === null;
      roh = neu;
      karteMerken(schluessel, JSON.stringify(d, OHNE_UHRZEIT));
      const oben = inhalt.scrollTop;
      // Tastatur: Der Knopf, auf dem der Fokus lag, ist gleich weg – sein Nachfolger an derselben Stelle bekommt ihn.
      // Nur für die Tastatur (:focus-visible): Nach einem Klick oder Tipper bliebe der Fokus sonst unsichtbar auf
      // „dem Knopf an Stelle N“ liegen, und eine spätere Leertaste löste einen anderen Knopf aus (etwa „Nein“).
      const FOKUS = 'button, a[href], input, summary';
      const aktiv = document.activeElement;
      const fokusNr = inhalt.contains(aktiv) && aktiv.matches(':focus-visible') ? [...inhalt.querySelectorAll(FOKUS)].indexOf(aktiv) : -1;
      knoten = bauen(d);
      // kam die Karte erst nach dem Einblenden der Bühne (oder nach dem Platzhalter), blendet sie weich ein statt aufzuspringen
      if (erstes && !inhalt.classList.contains('frisch')) knoten.classList.add('weich-ein');
      inhalt.replaceChildren(knoten);
      inhalt.scrollTop = oben;
      if (fokusNr >= 0) {
        const ziele = inhalt.querySelectorAll(FOKUS);
        (ziele[Math.min(fokusNr, ziele.length - 1)] || $('buehne-leeren')).focus({ preventScroll: true });
      }
    } catch (err) {
      if (lauf !== buehneLauf || meine < gezeigtNr) return;
      // steht schon etwas da (aus dem Gedächtnis oder von vorhin), bleibt es stehen – ein Aussetzer des Dorfs leert
      // die Bühne nicht. Aber Leif sieht, dass der Stand nicht frisch ist.
      if (knoten && !knoten.classList.contains('geruest')) {
        buehneAlt(standVon ? `Stand von ${new Date(standVon).toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit' })} · Dorf nicht erreichbar` : 'Dorf nicht erreichbar');
        return;
      }
      roh = null;
      inhalt.replaceChildren(el('p', 'karten-fehler', String(err)));
    } finally {
      unterwegs--;
    }
  };
  let standVon = 0;
  // schon einmal gesehen → sofort zeigen; sonst nach einem Moment ein Platzhalter
  const gemerkt = kartenMerk.get(schluessel);
  if (gemerkt) {
    try {
      const d = JSON.parse(gemerkt);
      knoten = bauen(d);
      roh = vergleich(d);
      inhalt.replaceChildren(knoten);
    } catch (err) {
      kartenMerk.delete(schluessel);
      knoten = null;
    }
  }
  if (!knoten) setTimeout(() => { if (lauf === buehneLauf && roh === null && !inhalt.firstChild) { knoten = geruest(); inhalt.replaceChildren(knoten); } }, 180);
  laden(true);
  karteLaden = () => laden(true);
  let n = 0;
  buehneTakt = setInterval(() => {
    if (document.hidden) return; // Fenster verborgen: nichts zeichnen, nichts holen (beim Wiederkommen sofort frisch)
    n++;
    knoten?.tick?.();
    if (n % (karte.art === 'uhren' ? 12 : 80) === 0) laden(false);
  }, 250);
}
// ---------------------------------------------------------------- E313: Widgets im Käfig

// Ein Widget ist eine kleine Seite, die Edgar selbst geschrieben hat (oder eine mitgelieferte). Sie läuft in einem
// Rahmen im Käfig: leerer Ursprung, kein Netz, kein Zugriff auf dieses Fenster. Reden kann sie nur über Nachrichten –
// dieses Fenster reicht sie an das Programm weiter, und DORT wird geprüft (Rechte des Widgets). Bei jedem Start
// versucht eine Probe auszubrechen; kommt irgendetwas durch, bleiben Widgets für diesen Lauf aus.
const kaefig = { stand: undefined, lauf: null }; // stand: undefined = ungeprüft, sonst die offenen Stellen (leer = dicht)
function kaefigPruefen() {
  if (!kaefig.lauf) {
    kaefig.lauf = (async () => {
      const w = (await aufruf('edgar_widgets')) || {};
      if (Array.isArray(w.kaefig)) { kaefig.stand = w.kaefig; return; }
      if (typeof w.probe !== 'string') throw new Error('Widgets gibt es in diesem Programm nicht.');
      const rahmen = document.createElement('iframe');
      rahmen.className = 'probe-rahmen';
      rahmen.setAttribute('sandbox', 'allow-scripts');
      rahmen.setAttribute('aria-hidden', 'true');
      rahmen.tabIndex = -1;
      const bericht = await new Promise((fertig) => {
        const frist = setTimeout(() => { removeEventListener('message', hoeren); fertig(null); }, 10_000);
        function hoeren(e) {
          if (e.source !== rahmen.contentWindow || e.data?.edgarProbe !== 1) return;
          clearTimeout(frist);
          removeEventListener('message', hoeren);
          fertig(e.data);
        }
        addEventListener('message', hoeren);
        rahmen.src = w.probe;
        document.body.append(rahmen);
      });
      // zuletzt versucht die Probe noch, den Rahmen woandershin zu schicken – was dabei (oder vorher) bis ins Programm
      // kam, weiß das Programm selbst; darum hier nur kurz warten
      if (bericht) await new Promise((ok) => setTimeout(ok, 1200));
      rahmen.remove();
      // keine Antwort (Rechner beim Start überlastet, Rahmen nicht geladen): ungeprüft lassen, später noch einmal
      if (!bericht) throw new Error('Die Sicherheitsprüfung für Widgets hat nicht geantwortet.');
      const offen = Array.isArray(bericht.offen) ? bericht.offen.slice(0, 20).map((x) => String(x).slice(0, 40)) : ['probe-meldung-ungueltig'];
      kaefig.stand = (await aufruf('edgar_widget_probe', { offen })).offen;
    })();
    kaefig.lauf.catch(() => { kaefig.lauf = null; });
  }
  return kaefig.lauf;
}

let aktivesWidget = null; // { name, rahmen } – nur von diesem Rahmen nimmt das Fenster Bitten an
const RECHT_TEXT = { programme: 'Programme starten', oeffnen: 'Seiten im Browser öffnen' };
const RECHT_KURZ = { medien: 'Musik', mixer: 'Lautstärke', dorf: 'Dorf', programme: 'Programme', oeffnen: 'Seiten öffnen' };
const istHell = () => document.documentElement.dataset.farbe === 'hell';
const schriftPx = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 15;

async function widgetZeigen(karte, inhalt, lauf) {
  const huelle = el('div', 'widget');
  inhalt.replaceChildren(huelle);
  const nochmal = () => knopf('Noch einmal', '', () => { if (lauf === buehneLauf) return widgetZeigen(karte, inhalt, lauf); });
  const hinweis = (text, symbol, ...knoepfe) => {
    const l = leer(text, symbol);
    if (knoepfe.length) { const z = el('div', 'zeile'); z.append(...knoepfe); l.append(z); }
    huelle.replaceChildren(l);
  };
  let w;
  try {
    await kaefigPruefen();
    if (lauf !== buehneLauf) return;
    w = await aufruf('edgar_widget', { name: String(karte.name || ''), hell: istHell(), schrift: schriftPx() });
  } catch (err) {
    if (lauf === buehneLauf) hinweis(String(err?.message || err), 'warnung', nochmal());
    return;
  }
  if (lauf !== buehneLauf) return;
  $('buehne-titel').textContent = w.titel || karte.titel || 'Widget';
  if (!w.adresse) {
    hinweis('Widgets sind auf diesem PC aus: Die Sicherheitsprüfung beim Start hat eine offene Stelle gefunden. Einstellungen → PC-Probe zeigt, welche.', 'schloss');
    return;
  }
  const rahmen = document.createElement('iframe');
  rahmen.className = 'widget-rahmen';
  rahmen.setAttribute('sandbox', 'allow-scripts');
  rahmen.setAttribute('referrerpolicy', 'no-referrer');
  rahmen.title = w.titel || 'Widget';
  const teile = [];
  if (Array.isArray(w.offen) && w.offen.length) teile.push(widgetFrage(w, () => { if (lauf === buehneLauf) widgetZeigen(karte, inhalt, lauf); }));
  huelle.replaceChildren(...teile, rahmen);
  aktivesWidget = { name: w.name, rahmen };
  rahmen.src = w.adresse;
}
/** „Dieses Widget möchte …“ – Leif erlaubt es einmal; ändert Edgar das Widget, fragt es neu (das Programm bindet die
 *  Erlaubnis an den Inhalt) */
function widgetFrage(w, danach) {
  const box = el('div', 'hand widget-frage');
  box.setAttribute('role', 'alert');
  const zeichen = el('span', 'zeichen');
  zeichen.append(ikon('hand'));
  const was = el('span', 'was');
  was.append(el('b', '', `Dieses Widget möchte ${w.offen.map((r) => RECHT_TEXT[r] || r).join(' und ')}`), el('span', '', 'Edgar hat es geschrieben. Deine Erlaubnis gilt, bis er es ändert.'));
  const knoepfe = el('span', 'knoepfe');
  const antwort = (ja) => async () => { await aufruf('edgar_widget_erlauben', { name: w.name, ja }); danach(); };
  knoepfe.append(knopf('Nein', 'nein', antwort(false)), knopf('Erlauben', 'haupt', antwort(true)));
  box.append(zeichen, was, knoepfe);
  return box;
}
// die Brücke: Bitten aus dem Widget-Rahmen. Hier wird nur durchgereicht – was erlaubt ist, entscheidet das Programm.
addEventListener('message', (e) => {
  const a = aktivesWidget;
  if (!a || !a.rahmen.isConnected || e.source !== a.rahmen.contentWindow) return;
  const m = e.data;
  if (!m || typeof m !== 'object' || m.edgarWidget !== 1 || !Number.isSafeInteger(m.nr)) return;
  widgetBitte(a, m);
});
async function widgetBitte(a, m) {
  const antworten = (ok, wert) => {
    try {
      a.rahmen.contentWindow?.postMessage(ok ? { edgarAntwort: 1, nr: m.nr, ok: true, wert } : { edgarAntwort: 1, nr: m.nr, ok: false, fehler: String(wert).slice(0, 300) }, '*');
    } catch (err) { /* der Rahmen ist schon weg */ }
  };
  try {
    const art = String(m.art).slice(0, 20);
    if (art === 'sagen') {
      // legt Text nur ins LEERE Eingabefeld – abschicken kann allein Leif
      const text = String(m.text ?? '').trim().slice(0, 1000);
      if (!text) throw new Error('text fehlt');
      if (textfeld.value.trim()) throw new Error('Im Eingabefeld steht schon etwas.');
      textfeld.value = text;
      textfeld.dispatchEvent(new Event('input', { bubbles: true }));
      antworten(true, { ok: true });
      return;
    }
    const roh = JSON.stringify({ quelle: m.quelle, griff: m.griff, daten: m.daten, wert: m.wert }) || '{}';
    if (roh.length > 20_000) throw new Error('Zu groß.');
    antworten(true, await aufruf('edgar_widget_tun', { name: a.name, art, daten: JSON.parse(roh) }));
  } catch (err) {
    antworten(false, err?.message || err);
  }
}
/** hell/dunkel oder die Schriftgröße haben sich geändert → das Widget zieht mit, ohne neu zu laden */
function widgetAussehen() {
  try {
    aktivesWidget?.rahmen.contentWindow?.postMessage({ edgarAussehen: 1, thema: istHell() ? 'hell' : 'dunkel', schrift: schriftPx() }, '*');
  } catch (err) { /* kein Widget offen */ }
}

/** Das Regal: alle Widgets (eigene und mitgelieferte) – öffnen und löschen ohne Edgar */
async function regalZeigen() {
  buehneAnhalten();
  buehnenModus = 'regal';
  pcBildName = '';
  $('buehne-titel').textContent = 'Widgets';
  buehneBelegt(true);
  const lauf = buehneLauf;
  const inhalt = buehneFrisch();
  inhalt.textContent = '';
  let r;
  try {
    r = await aufruf('edgar_widgets');
  } catch (err) {
    if (lauf === buehneLauf) inhalt.replaceChildren(el('p', 'karten-fehler', String(err)));
    return;
  }
  if (lauf !== buehneLauf || buehnenModus !== 'regal') return; // inzwischen zeigt die Bühne etwas anderes
  const raster = el('div', 'regal');
  for (const w of Array.isArray(r.liste) ? r.liste : []) {
    const fach = el('div', 'fach');
    const auf = knopf('', 'auf', () => karteVonLeif({ art: 'widget', name: w.name }));
    const zeichen = el('span', 'zeichen');
    zeichen.append(ikon(w.name === 'musik' ? 'start' : w.name === 'mixer' ? 'ton' : 'funke'));
    const text = el('span', 'text');
    const rechte = (w.rechte || []).map((x) => RECHT_KURZ[x] || x).join(' · ');
    text.append(el('b', '', w.titel || w.name), el('span', 'leise', w.eingebaut ? ['mitgeliefert', rechte].filter(Boolean).join(' · ') : rechte || 'von Edgar'));
    auf.append(zeichen, text);
    auf.setAttribute('aria-label', `${w.titel || w.name} öffnen`);
    fach.append(auf);
    if (!w.eingebaut) {
      fach.append(symbolKnopf('x', `${w.titel || w.name} löschen`, 'rund weg', async () => {
        if (!(await frage(`„${w.titel || w.name}“ löschen?`, 'Edgar kann es jederzeit neu bauen.', { ja: 'Löschen', gefahr: true }))) return;
        await aufruf('edgar_widget_loeschen', { name: w.name });
        if (buehnenModus === 'regal') regalZeigen();
      }));
    }
    raster.append(fach);
  }
  const fuss = el('p', 'leise regal-fuss', 'Sag Edgar, was du brauchst – „bau mir ein Widget für …“. Was er baut, liegt danach hier.');
  inhalt.replaceChildren(raster, fuss);
}

/** Karte „bild“: ein Bildschirmfoto aus dem Protokoll, auf Wunsch mit markierter Stelle („hier klicken“) */
let bildBeobachter = null;
async function bildKarteZeigen(karte, inhalt, lauf) {
  let url;
  try {
    url = await aufruf('edgar_pc_bild', { name: String(karte.bild || '') });
  } catch (err) {
    if (lauf === buehneLauf) inhalt.replaceChildren(leer('Dieses Bildschirmfoto gibt es nicht mehr (Fotos bleiben 7 Tage).', 'bildschirm'));
    return;
  }
  if (lauf !== buehneLauf) return;
  const w = el('div', 'pc-bild bild-karte');
  const platz = el('div', 'bild-platz');
  const rahmen = el('div', 'bild-rahmen');
  const img = document.createElement('img');
  img.alt = karte.titel || 'Bildschirmfoto';
  rahmen.append(img);
  const s = karte.stelle;
  const teil = (v) => typeof v === 'number' && v >= 0 && v <= 1;
  if (s && teil(s.x) && teil(s.y)) {
    const m = el('span', teil(s.b) && teil(s.h) && s.b > 0 && s.h > 0 ? 'stelle kasten' : 'stelle');
    m.style.left = `${s.x * 100}%`;
    m.style.top = `${s.y * 100}%`;
    if (m.classList.contains('kasten')) { m.style.width = `${s.b * 100}%`; m.style.height = `${s.h * 100}%`; }
    m.setAttribute('aria-hidden', 'true');
    rahmen.append(m);
  }
  platz.append(rahmen);
  const unter = [karte.zeit ? uhrzeitAus(karte.zeit) : '', karte.text || ''].filter(Boolean).join(' · ');
  w.append(platz);
  if (unter) w.append(el('div', 'leise', unter));
  // der Rahmen bekommt genau die Größe des eingepassten Bilds – so sitzt die Markierung in jedem Format richtig
  const passen = () => {
    if (!img.naturalWidth || !platz.clientWidth) return;
    const f = Math.min(platz.clientWidth / img.naturalWidth, platz.clientHeight / img.naturalHeight);
    rahmen.style.width = `${Math.floor(img.naturalWidth * f)}px`;
    rahmen.style.height = `${Math.floor(img.naturalHeight * f)}px`;
  };
  img.addEventListener('load', passen);
  img.src = url;
  inhalt.replaceChildren(w);
  bildBeobachter = new ResizeObserver(passen);
  bildBeobachter.observe(platz);
}

// Edgar hat eben etwas getan (To-do angelegt, Timer gestellt …): Karte, „Heute“ und die Marken gleich auffrischen,
// nicht erst mit dem nächsten Takt
let karteBaldUhr = 0;
let tatOffen = false; // Edgar hat eine Tat im Dorf angekündigt, ihr Ende (nächster Eintrag oder Zug-Ende) steht noch aus
function karteBald() {
  clearTimeout(karteBaldUhr);
  karteBaldUhr = setTimeout(() => { karteLaden?.(); statusLaden(); }, 700);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) karteLaden?.(); });
$('buehne-leeren').addEventListener('click', () => {
  if (buehnenModus !== 'karte') {
    // das Live-Bild wegklicken gilt, bis diese Erlaubnis endet (sonst käme es mit dem nächsten Bild sofort wieder)
    if (buehnenModus === 'pc') { pcWegBis = letzterStand.haende?.erlaubnis?.bis || 0; handSchluessel = ''; handZeigen(letzterStand.haende || {}); }
    buehnenModus = 'karte';
    pcBildName = '';
    buehneZeigen(letzterStand.buehne);
    return;
  }
  versuche(() => aufruf('edgar_buehne', { karte: null }).then(() => abfragen()));
});

// ---------------------------------------------------------------- E298: Hände am PC

const uhrzeitAus = (ms) => { const d = new Date(ms); return `${zweistellig(d.getHours())}:${zweistellig(d.getMinutes())}`; };
let handSchluessel = '';
function handZeigen(h) {
  const box = $('hand');
  const weg = !!h.erlaubnis && h.erlaubnis.bis === pcWegBis;
  const restMin = h.erlaubnis ? Math.max(0, Math.ceil((h.erlaubnis.bis - Date.now()) / 60_000)) : 0;
  const restText = h.erlaubnis ? `noch ${restMin} min · ${h.erlaubnis.frei ? 'freie Hand' : h.erlaubnis.was}` : '';
  const schluessel = JSON.stringify([h.antrag?.nonce, h.erlaubnis?.bis, weg]);
  if (schluessel === handSchluessel) {
    // nur die Minute ist um → nur der Text; der Not-Aus-Knopf bleibt derselbe (ein Klick geht nie ins Leere)
    const rest = box.querySelector('.rest');
    if (rest && rest.textContent !== restText) rest.textContent = restText;
    return;
  }
  const vorher = handSchluessel;
  handSchluessel = schluessel;
  const zeichen = el('span', 'zeichen');
  zeichen.append(ikon('hand'));
  const was = el('span', 'was');
  const knoepfe = el('span', 'knoepfe');
  if (h.antrag) {
    was.append(el('b', '', 'Edgar möchte an deinen PC'), el('span', '', `„${h.antrag.was}“ · ${h.antrag.minuten} min`));
    knoepfe.append(knopf('Nein', 'nein', () => entscheiden(h.antrag.nonce, false)), knopf('Erlauben', 'haupt', () => entscheiden(h.antrag.nonce, true)));
    box.className = 'hand';
    box.setAttribute('role', 'alert'); // der Antrag läuft nach 90 s ab – er wird sofort angesagt
    kurzerZustand('zeigt', 4000, 'Darf ich?');
  } else if (h.erlaubnis) {
    was.append(el('b', '', `Hände am PC bis ${uhrzeitAus(h.erlaubnis.bis)}`), el('span', 'rest', restText));
    if (weg) knoepfe.append(knopf('Zusehen', '', () => { pcWegBis = 0; handSchluessel = ''; return abfragen(); }));
    const aus = knopf('Not-Aus', 'notaus', () => aufruf('edgar_notaus').then(() => abfragen()));
    aus.prepend(ikon('stopp'));
    knoepfe.append(aus);
    // nur der Text hat sich geändert (Minute um) → nicht neu einblenden
    box.className = 'hand aktiv';
    box.removeAttribute('role');
    if (vorher && JSON.parse(vorher)[1] === h.erlaubnis.bis) box.style.animation = 'none';
    else box.style.animation = '';
  } else {
    box.hidden = true;
    box.textContent = '';
    return;
  }
  box.replaceChildren(zeichen, was, knoepfe);
  box.hidden = false;
}
async function entscheiden(nonce, ja) {
  try {
    await aufruf('edgar_erlauben', { nonce, ja });
  } catch (err) {
    eintragZeigen({ von: 'fehler', text: String(err) }, true);
    nachUnten(true); // auch wenn Leif gerade weiter oben liest
  }
  handSchluessel = '';
  await abfragen();
}

let buehnenModus = 'karte';
let pcBildName = '';
let pcWegBis = 0; // Leif hat das Live-Bild weggeklickt: gilt für die Erlaubnis mit diesem Ende
let karteVorBild = null; // Name des Bilds, über dem gerade eine neuere Karte liegt (null = keins)
let steuerSeit = 0; // wann diese Erlaubnis begann (0 = unbekannt, z. B. Fenster erst danach geöffnet)
async function pcBildZeigen(letztes, modus) {
  const wechsel = buehnenModus !== modus || !pcBildName;
  buehneAnhalten();
  buehnenModus = modus;
  $('buehne-titel').textContent = modus === 'pc' ? 'Am Steuer' : 'Protokoll';
  buehneBelegt(true);
  const inhalt = wechsel ? buehneFrisch() : $('buehne-inhalt');
  if (!letztes?.bild) {
    inhalt.replaceChildren(leer('Edgar hat die Hände am PC – das erste Bild kommt gleich.', 'bildschirm'));
    return;
  }
  pcBildName = letztes.bild;
  try {
    const url = await aufruf('edgar_pc_bild', { name: letztes.bild });
    if (pcBildName !== letztes.bild) return;
    const unter = `${uhrzeitAus(letztes.zeit)} · ${letztes.text || TAT_TEXT[letztes.tat]?.[1] || letztes.tat}`;
    // gleiches Gerüst → nur das Bild tauschen (kein Flackern beim Zusehen)
    const da = inhalt.querySelector('.pc-bild');
    if (da && !wechsel) {
      da.querySelector('img').src = url;
      da.querySelector('.leise').textContent = unter;
      return;
    }
    const w = el('div', 'pc-bild');
    const img = document.createElement('img');
    img.src = url;
    img.alt = 'Edgars letzter Blick auf den Bildschirm';
    w.append(img, el('div', 'leise', unter));
    inhalt.replaceChildren(w);
  } catch (err) {
    if (pcBildName !== letztes.bild || buehnenModus !== modus) return; // inzwischen steht etwas anderes auf der Bühne
    inhalt.replaceChildren(el('p', 'karten-fehler', String(err)));
  }
}

const TAT_TEXT = {
  vorhaben: ['hand', 'Vorhaben'], ansehen: ['auge', 'angesehen'], klicken: ['zeiger', ''], tippen: ['tastatur', ''], taste: ['tastatur', ''],
  scrollen: ['rollen', 'scrollt'], starten: ['start', 'gestartet'], notaus: ['stopp', 'Not-Aus'],
  medien: ['start', 'Wiedergabe:'], lautstaerke: ['ton', 'Lautstärke:'], oeffnen: ['globus', 'geöffnet:'], fenster: ['fenster', 'Fenster:'], folge: ['zeiger', ''],
  holen: ['kopie', 'Kürzel:'], einfuegen: ['einfuegen', 'Dein Tipp:'],
  lesen: ['auge', 'gelesen:'], druecken: ['zeiger', ''], setzen: ['tastatur', ''],
};
async function protokollZeigen() {
  einrichtungZeigen(false);
  buehneAnhalten();
  buehnenModus = 'protokoll';
  pcBildName = '';
  $('buehne-titel').textContent = 'Protokoll (7 Tage)';
  buehneBelegt(true);
  const lauf = buehneLauf;
  const inhalt = buehneFrisch();
  inhalt.textContent = '';
  let p;
  try {
    p = await aufruf('edgar_protokoll');
  } catch (err) {
    if (lauf === buehneLauf) inhalt.replaceChildren(el('p', 'karten-fehler', String(err)));
    return;
  }
  if (lauf !== buehneLauf || buehnenModus !== 'protokoll') return; // inzwischen zeigt die Bühne etwas anderes
  if (!p.length) { inhalt.append(leer('Edgar hat am PC noch nichts getan.', 'hand')); return; }
  const w = el('div', 'protokoll');
  for (const e of p) {
    const z = el('div', 'eintrag');
    const d = new Date(e.zeit);
    const [symbol, wort] = TAT_TEXT[e.tat] || ['zahnrad', e.tat];
    const was = el('span', 'was');
    was.append(ikon(symbol), el('span', '', [wort, e.text].filter(Boolean).join(' ')));
    z.append(el('span', 'wann', `${d.toLocaleDateString('de-AT', { day: 'numeric', month: 'numeric' })} ${uhrzeitAus(e.zeit)}`), was);
    if (e.bild) z.append(knopf('Bild', '', () => pcBildZeigen(e, 'protokoll')));
    w.append(z);
  }
  inhalt.append(w);
}

/** E312: Tempo der letzten Antwort in Worten (für die Einstellungen) */
function tempoText(zeiten) {
  const z = Array.isArray(zeiten) ? zeiten.at(-1) : null;
  if (!z) return 'Prüft Bildschirme, Fenster, Musik und Mixer – mit Bericht zum Kopieren.';
  const s = (ms) => (Number.isFinite(ms) ? `${(ms / 1000).toLocaleString('de-AT', { maximumFractionDigits: 1 })} s` : '–');
  return `Letzte Antwort: erstes Wort nach ${s(z.wortMs)}, fertig nach ${s(z.fertigMs)}.`;
}
/** E312: PC-Probe – was geht auf diesem PC? Ergebnis auf der Bühne, Bericht zum Kopieren */
async function probeZeigen() {
  einrichtungZeigen(false);
  buehneAnhalten();
  buehnenModus = 'probe';
  pcBildName = '';
  $('buehne-titel').textContent = 'PC-Probe';
  buehneBelegt(true);
  const lauf = buehneLauf;
  const inhalt = buehneFrisch();
  inhalt.replaceChildren(leer('Edgar prüft, was an diesem PC geht …', 'lupe'));
  let p;
  try {
    p = await aufruf('edgar_pc_probe');
  } catch (err) {
    if (lauf === buehneLauf) inhalt.replaceChildren(el('p', 'karten-fehler', String(err)));
    return;
  }
  if (lauf !== buehneLauf || buehnenModus !== 'probe') return; // inzwischen zeigt die Bühne etwas anderes
  const w = el('div', 'protokoll probe');
  for (const z of Array.isArray(p?.zeilen) ? p.zeilen : []) {
    const e = el('div', 'eintrag');
    e.dataset.ok = z.ok === true ? 'ja' : z.ok === false ? 'nein' : 'egal';
    const was = el('span', 'was');
    was.append(ikon(z.ok === true ? 'haken' : z.ok === false ? 'warnung' : 'uhr'), el('span', '', String(z.text ?? '')));
    e.append(el('span', 'wann', String(z.teil ?? '')), was);
    w.append(e);
  }
  const zeile = el('div', 'zeile');
  const k = knopf('Bericht kopieren', '', async () => {
    const ok = await kopieren(String(p?.bericht ?? ''));
    k.textContent = ok ? 'Kopiert' : 'Kopieren ging nicht';
    clearTimeout(k.uhr);
    k.uhr = setTimeout(() => { k.textContent = 'Bericht kopieren'; }, 1600);
  });
  zeile.append(k, knopf('Noch einmal', '', probeZeigen));
  inhalt.replaceChildren(w, zeile);
}

function liste(spalten) {
  return el('ul', 'liste' + (spalten ? ' spalten' : ''));
}
function knopf(text, klasse, bei) {
  const b = el('button', klasse, text);
  b.type = 'button';
  // nicht `disabled`: das nähme dem Knopf den Fokus (Tastatur!) – er nimmt nur währenddessen keinen zweiten Klick an
  let unterwegs = false;
  b.addEventListener('click', async () => {
    if (unterwegs) return;
    unterwegs = true;
    b.setAttribute('aria-disabled', 'true');
    try { await bei(); } catch (err) { meldung('Das hat nicht geklappt', String(err)); } finally {
      unterwegs = false;
      b.removeAttribute('aria-disabled');
    }
  });
  return b;
}
function symbolKnopf(symbol, name, klasse, bei) {
  const b = knopf('', klasse, bei);
  b.append(ikon(symbol));
  b.title = name;
  b.setAttribute('aria-label', name);
  return b;
}
/** Haken, der sofort umspringt (die Zeile gleich mit) – klappt es im Dorf nicht, springt er zurück */
function hakenKnopf(an, bei, zeile) {
  let ist = !!an;
  const zeigen = (frisch) => {
    b.classList.toggle('an', ist);
    b.classList.toggle('frisch', !!frisch);
    b.setAttribute('aria-pressed', String(ist));
    b.title = ist ? 'Wieder öffnen' : 'Erledigt';
    b.setAttribute('aria-label', b.title);
    zeile?.classList.toggle('erledigt', ist);
  };
  const b = symbolKnopf('haken', '', 'haken', async () => {
    ist = !ist;
    zeigen(true);
    if (ist) figur.d3?.stupsen();
    try { await bei(ist); } catch (err) { ist = !ist; zeigen(false); throw err; }
  });
  zeigen(false);
  return b;
}
/** leere Karte: ruhig in der Mitte, mit Symbol */
function leer(text, symbol = 'kreis-haken') {
  const w = el('div', 'leer-karte');
  const z = el('span', 'zeichen');
  z.append(ikon(symbol));
  w.append(z, el('p', '', text));
  return w;
}
/** kleines farbiges Schild (Stand eines Auftrags, „Antwort nötig“ …) */
function schild(text, farbe) {
  return el('span', 'schild' + (farbe ? ' ' + farbe : ''), text);
}
/** Fälligkeit eines To-dos (das Dorf schickt nur den Tag, „JJJJ-MM-TT“) in Worten → [Text, Farbe]; anderes bleibt stehen */
function tagNaehe(tag, jetzt = Date.now()) {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(String(tag ?? ''));
  if (!m) return [String(tag ?? ''), ''];
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const tage = Math.round((d.getTime() - new Date(jetzt).setHours(0, 0, 0, 0)) / 86_400_000);
  if (tage < -1) return [`seit ${-tage} Tagen überfällig`, 'rot'];
  if (tage === -1) return ['seit gestern überfällig', 'rot'];
  if (tage === 0) return ['heute', 'orange'];
  if (tage === 1) return ['morgen', ''];
  if (tage < 7) return [d.toLocaleDateString('de-AT', { weekday: 'long' }), ''];
  return [d.toLocaleDateString('de-AT', { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date(jetzt).getFullYear() ? { year: 'numeric' } : {}) }), ''];
}
/** Frist in Worten: wie dringend ist sie? → [Text, Farbe] */
function fristNaehe(faellig, jetzt = Date.now()) {
  const ms = new Date(faellig).getTime();
  if (Number.isNaN(ms)) return ['', ''];
  const tage = Math.round((new Date(ms).setHours(0, 0, 0, 0) - new Date(jetzt).setHours(0, 0, 0, 0)) / 86_400_000);
  if (ms < jetzt) return tage === 0 ? ['heute abgelaufen', 'rot'] : [`seit ${-tage} Tag${tage === -1 ? '' : 'en'} überfällig`, 'rot'];
  if (tage === 0) return ['heute', 'rot'];
  if (tage === 1) return ['morgen', 'orange'];
  if (tage <= 3) return [`in ${tage} Tagen`, 'orange'];
  return [`in ${tage} Tagen`, ''];
}
function neben(...teile) {
  const n = el('div', 'neben');
  n.append(...teile.filter(Boolean));
  return n;
}
/** wie lange noch, in Worten: „in 8 Std. 5 Min.“, „in 12 Min.“, „gleich“ (für den Wecker – dort steht groß die Uhrzeit) */
const inWorten = (ms) => {
  const min = Math.round(Math.max(0, ms) / 60_000);
  if (min < 1) return 'gleich';
  const h = Math.floor(min / 60);
  const m = min % 60;
  return 'in ' + (h ? `${h} Std.${m ? ` ${m} Min.` : ''}` : `${m} Min.`);
};
const restText = (ms) => {
  const s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600);
  return h ? `${h}:${zweistellig(Math.floor((s % 3600) / 60))}:${zweistellig(s % 60)}` : `${zweistellig(Math.floor(s / 60))}:${zweistellig(s % 60)}`;
};

// To-dos, die Leif eben hier abgehakt hat: Das Dorf listet nur offene – nach dem Neuladen wäre die Zeile weg und ein
// Fehlgriff nicht mehr zurückzunehmen. Sie bleibt darum noch ein paar Minuten durchgestrichen an ihrer Stelle stehen
// (nur in diesem Fenster, nur im Speicher); der Haken öffnet das To-do wieder. Gemerkt wird je Ansicht – die Stelle
// in der Liste „To-dos“ sagt nichts über „To-dos heute“ oder die sieben Zeilen der Ruhe-Bühne.
const EBEN_MS = 180_000;
const ebenErledigt = new Map(); // „<ansicht>|<id>“ → { zeile, stelle, bis }; Ansicht = todos · todos_heute · heute · ruhe
function ebenMerken(wo, zeile, stelle, erledigt) {
  const k = `${wo}|${zeile.id}`;
  if (erledigt) ebenErledigt.set(k, { zeile: { ...zeile, erledigt: true }, stelle, bis: Date.now() + EBEN_MS });
  else ebenErledigt.delete(k);
}
/** die Zeilen des Dorfs, dazu das eben Erledigte, das das Dorf nicht mehr nennt (an seiner alten Stelle) */
function mitEben(wo, zeilen) {
  const aus = [...zeilen];
  const da = new Set(aus.map((z) => z.id));
  const dazu = [];
  for (const [k, e] of ebenErledigt) {
    if (e.bis < Date.now()) { ebenErledigt.delete(k); continue; }
    if (k.startsWith(wo + '|') && !da.has(e.zeile.id)) dazu.push(e);
  }
  for (const e of dazu.sort((a, b) => a.stelle - b.stelle)) aus.splice(Math.min(e.stelle, aus.length), 0, e.zeile);
  return aus;
}
/** ändert sich, sobald etwas eben Erledigtes dazukommt oder abläuft – dann wird die Karte neu gebaut */
const ebenSchluessel = (wo) => {
  const jetzt = Date.now();
  let s = '';
  for (const [k, e] of ebenErledigt) if (e.bis >= jetzt && k.startsWith(wo + '|')) s += k + ',';
  return s;
};

const KARTE = {
  todos(d, neu, wo = 'todos') {
    const l = liste(true);
    mitEben(wo, d.todos || []).forEach((t, stelle) => {
      const li = el('li', t.erledigt ? 'erledigt' : '');
      li.append(hakenKnopf(t.erledigt, async (erledigt) => {
        await aufruf('edgar_aktion', { art: 'todo_erledigt', daten: { id: t.id, erledigt } });
        ebenMerken(wo, t, stelle, erledigt);
        setTimeout(neu, 450); // erst nach der kleinen Haken-Bewegung neu aufbauen
      }, li));
      const h = el('div', 'haupttext');
      const titel = el('div');
      if (t.wichtig) { const s = el('span', 'stern'); s.append(ikon('stern')); titel.append(s); }
      titel.append(t.titel);
      h.append(titel);
      // fällig in Worten („heute“, „morgen“, „Freitag“, „seit gestern überfällig“) statt als nacktes Datum
      const [wann, farbe] = t.faellig && !t.erledigt ? tagNaehe(t.faellig) : ['', ''];
      const schritte = t.schritte?.length ? `${t.schritte.filter((s) => s.erledigt).length}/${t.schritte.length} Schritte` : '';
      if (wann || schritte) {
        const n = el('div', 'neben');
        if (wann) n.append(el('span', farbe ? 'wann ' + farbe : 'wann', wann));
        if (wann && schritte) n.append(el('span', '', '·'));
        if (schritte) n.append(el('span', '', schritte));
        h.append(n);
      }
      li.append(h);
      l.append(li);
    });
    return l.children.length ? l : leer('Keine offenen To-dos.', 'kreis-haken');
  },
  heute(d, neu, wo = 'heute') {
    const zeilen = mitEben(wo, d.zeilen || []);
    if (!zeilen.length) return leer('Heute steht nichts an.', 'kalender');
    const zeile = (z, stelle) => {
      // ein Termin, der vorbei ist, wird blass – durchgestrichen sähe er aus wie abgesagt
      const li = el('li', !z.erledigt ? '' : z.art === 'termin' ? 'vorbei' : 'erledigt');
      const h = el('div', 'haupttext');
      h.append(el('div', '', z.text));
      if ((z.art === 'todo' || z.art === 'gewohnheit') && z.id) {
        // To-dos und Gewohnheiten haben vorn den Haken (wie auf ihren eigenen Karten)
        li.append(hakenKnopf(z.erledigt, async (erledigt) => {
          if (z.art === 'todo') {
            await aufruf('edgar_aktion', { art: 'todo_erledigt', daten: { id: z.id, erledigt } });
            ebenMerken(wo, z, stelle, erledigt);
          } else await aufruf('edgar_aktion', { art: 'gewohnheit', daten: { name: z.id, erledigt } });
          setTimeout(neu, 450);
        }, li));
        if (z.zeit) h.append(el('div', 'neben', z.zeit));
      } else {
        // alles andere: Uhrzeit oder Symbol
        const zeit = el('span', 'zeit', z.zeit || '');
        if (!z.zeit) zeit.append(ikon(({ todo: 'kreis-haken', frist: 'sanduhr', gewohnheit: 'wiederholen', termin: 'kalender' })[z.art] || 'kalender'));
        li.append(zeit);
        if (z.art === 'frist' && z.zeit) { const n = el('div', 'neben'); n.append(ikon('sanduhr'), 'Frist'); h.append(n); }
      }
      li.append(h);
      return li;
    };
    // nach Art geordnet (in der Reihenfolge des Dorfs): Termine samt Fristen · To-dos · Gewohnheiten
    const GRUPPEN = [['Termine', ['termin', 'frist']], ['To-dos', ['todo']], ['Gewohnheiten', ['gewohnheit']]];
    const teile = GRUPPEN.map(([titel]) => [titel, []]);
    zeilen.forEach((z, stelle) => {
      const i = GRUPPEN.findIndex(([, arten]) => arten.includes(z.art));
      teile[i < 0 ? 0 : i][1].push(zeile(z, stelle));
    });
    const volle = teile.filter(([, k]) => k.length);
    if (volle.length === 1) {
      const l = liste(true);
      l.append(...volle[0][1]);
      return l;
    }
    const w = el('div', 'heute-gruppen');
    for (const [titel, knoten] of volle) {
      const g = el('div', 'heute-gruppe');
      g.setAttribute('role', 'group');
      g.setAttribute('aria-label', titel);
      const kopf = el('div', 'gruppen-kopf', titel);
      kopf.setAttribute('aria-hidden', 'true'); // die Gruppe trägt den Namen schon
      const l = liste(false);
      l.append(...knoten);
      g.append(kopf, l);
      w.append(g);
    }
    return w;
  },
  termine(d) {
    const l = liste(true);
    let tag = '';
    for (const t of d.termine || []) {
      if (t.datum !== tag) {
        tag = t.datum;
        l.append(el('li', 'kopf', new Date(t.datum + 'T12:00').toLocaleDateString('de-AT', { weekday: 'long', day: 'numeric', month: 'long' })));
      }
      const li = el('li');
      li.append(el('span', t.zeit ? 'zeit' : 'zeit ganz', t.zeit || 'ganztags'));
      const h = el('div', 'haupttext');
      h.append(el('div', '', t.titel));
      if (t.ort || t.ende) h.append(el('div', 'neben', [t.ende ? 'bis ' + t.ende : '', t.ort].filter(Boolean).join(' · ')));
      li.append(h);
      l.append(li);
    }
    return l.children.length ? l : leer('Keine Termine in den nächsten 14 Tagen.', 'kalender');
  },
  uhren(d, neu) {
    const w = el('div', 'uhren');
    // Abstand zur Uhr des Dorfs; ohne Angabe (Karte aus dem Gedächtnis) gilt der zuletzt gemessene, bis die Antwort da ist
    if (d.jetztMs) dorfVersatz = d.jetztMs - Date.now();
    let versatz = dorfVersatz;
    uhrenNormal(d);
    const ticks = [];
    const nachId = new Map();
    let endeGemeldet = false;
    for (const k of d.klingelt || []) {
      const u = el('div', 'uhr-karte klingelt');
      const rest = el('div', 'rest');
      rest.append(ikon('glocke'));
      // das Dorf stellt dem Titel ein Zeichen voran (🔔 ⏰ ⏳) – hier steht dafür schon die Glocke
      u.append(rest, el('div', 'titel', String(k.titel ?? '').replace(/^[\p{Extended_Pictographic}\uFE0F\s]+/u, '') || 'Es klingelt'));
      const kn = el('div', 'knoepfe-zeile');
      kn.style.justifyContent = 'center';
      kn.append(knopf('Leise', '', async () => { await aufruf('edgar_aktion', { art: 'uhr', daten: { aktion: 'leise', id: k.id } }); neu(); }));
      u.append(kn);
      w.append(u);
    }
    for (const u of d.laufend || []) {
      const k = el('div', 'uhr-karte');
      const art = el('div', 'art');
      art.append(ikon(u.art === 'wecker' ? 'glocke' : 'timer'), el('span', '', ({ pomodoro: 'Pomodoro', timer: 'Timer', wecker: 'Wecker', stoppuhr: 'Stoppuhr' })[u.art] + (u.phase && u.art === 'pomodoro' ? ' · ' + ({ fokus: 'Fokus', kurz: 'Pause', lang: 'lange Pause' })[u.phase] : '')));
      const rest = el('div', 'rest');
      nachId.set(u.id, u);
      // Pomodoro: Balken für die laufende Phase (ihre Länge steht in den Einstellungen, die das Dorf mitschickt)
      const phaseMs = u.art === 'pomodoro' ? Number(d.pomodoro?.[u.phase]) * 60_000 : 0;
      const balken = phaseMs > 0 ? el('div', 'fortschritt' + (u.pausiert ? ' pause' : '')) : null;
      const fuellung = balken ? balken.appendChild(el('div')) : null;
      let anteilGezeigt = -1;
      // Wecker: groß steht, WANN er läutet – darunter, wie lange das noch hin ist
      const bald = u.art === 'wecker' && u.endeMs ? el('div', 'bald') : null;
      const zeigen = () => {
        const dorfJetzt = Date.now() + versatz;
        const ms = u.pausiert ? u.restMs : u.art === 'stoppuhr' ? dorfJetzt - (u.startMs ?? dorfJetzt) : (u.endeMs || 0) - dorfJetzt;
        // abgelaufen: gleich nachsehen, was das Dorf dazu sagt (es klingelt) – nicht erst mit dem nächsten Takt
        if (!u.pausiert && u.art !== 'stoppuhr' && u.endeMs && ms <= 0 && !endeGemeldet) { endeGemeldet = true; setTimeout(neu, 500); }
        const t = u.art === 'wecker' && u.endeMs ? new Date(u.endeMs).toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit' }) : restText(ms);
        if (rest.textContent !== t) rest.textContent = t;
        if (bald) {
          const b = inWorten(ms);
          if (bald.textContent !== b) bald.textContent = b;
        }
        if (fuellung) {
          const anteil = Math.round(Math.min(1, Math.max(0, 1 - ms / phaseMs)) * 500) / 500;
          if (anteil !== anteilGezeigt) { anteilGezeigt = anteil; fuellung.style.transform = `scaleX(${anteil})`; }
        }
      };
      zeigen();
      ticks.push(zeigen);
      k.append(art, rest, el('div', 'titel', u.titel || ''));
      if (bald) k.append(bald);
      if (balken) k.append(balken);
      const kn = el('div', 'knoepfe');
      const tun = (aktion) => async () => { await aufruf('edgar_aktion', { art: 'uhr', daten: { aktion, id: u.id } }); neu(); };
      if (u.art !== 'wecker') kn.append(u.pausiert ? symbolKnopf('start', 'Weiter', '', tun('weiter')) : symbolKnopf('pause', 'Pause', '', tun('pause')));
      if (u.art === 'pomodoro') kn.append(symbolKnopf('naechste', 'Nächste Phase', '', tun('naechste')));
      kn.append(symbolKnopf('stopp', 'Stopp', 'gefahr', tun('stopp')));
      k.append(kn);
      w.append(k);
    }
    if (!w.children.length) return leer('Gerade läuft keine Uhr. Sag z. B. „Timer 10 Minuten Tee“.', 'timer');
    w.tick = () => ticks.forEach((t) => t());
    // gleiche Daten wie eben: nur die Uhr des Dorfs und der Start der Stoppuhr werden nachgeführt
    w.uhrzeit = (jetztMs, frisch) => {
      if (jetztMs) versatz = dorfVersatz = jetztMs - Date.now();
      for (const f of frisch?.laufend || []) {
        const u = nachId.get(f.id);
        if (u && f.startMs != null) u.startMs = f.startMs;
      }
    };
    return w;
  },
  fristen(d) {
    const l = liste(true);
    for (const f of d.fristen || []) {
      const li = el('li', f.erledigt ? 'erledigt' : '');
      li.append(el('span', 'zeit', new Date(f.faellig).toLocaleDateString('de-AT', { day: 'numeric', month: 'numeric' })));
      const h = el('div', 'haupttext');
      h.append(el('div', '', f.titel));
      const [naehe, farbe] = f.erledigt ? ['', ''] : fristNaehe(f.faellig);
      const zeile = neben(f.fach ? el('span', '', f.fach) : null, naehe ? schild(naehe, farbe) : null);
      if (zeile.children.length) h.append(zeile);
      li.append(h);
      l.append(li);
    }
    return l.children.length ? l : leer('Keine Fristen in den nächsten 14 Tagen.', 'sanduhr');
  },
  post(d) {
    const l = liste(false);
    for (const m of d.mails || []) {
      const li = el('li');
      const h = el('div', 'haupttext');
      h.append(el('div', 'stark', m.betreff), neben(el('span', '', m.von), m.antwortNoetig ? schild('Antwort nötig', 'orange') : null));
      if (m.zusammenfassung) h.append(el('div', 'mehr', m.zusammenfassung));
      li.append(h);
      l.append(li);
    }
    return l.children.length ? l : leer('Keine neue Post.', 'brief');
  },
  freigaben(d, neu) {
    const l = liste(false);
    for (const f of d.freigaben || []) {
      const li = el('li');
      const h = el('div', 'haupttext');
      h.append(el('div', 'stark', f.titel));
      if (f.gebaeude) h.append(el('div', 'neben', f.gebaeude));
      if (f.text) h.append(el('div', 'mehr', f.text));
      const kn = el('div', 'knoepfe-zeile');
      // Freigaben entscheidet nur Leif – hier per Klick, nie Edgar
      kn.append(
        knopf('Nein', 'nein', async () => { await aufruf('edgar_aktion', { art: 'freigabe', daten: { id: f.id, entscheidung: 'nein' } }); neu(); }),
        knopf('Ja', 'ja', async () => { if (await frage('Freigeben?', `„${f.titel}“`, { ja: 'Freigeben' })) { await aufruf('edgar_aktion', { art: 'freigabe', daten: { id: f.id, entscheidung: 'ja' } }); neu(); } }),
      );
      h.append(kn);
      li.append(h);
      l.append(li);
    }
    return l.children.length ? l : leer('Keine offenen Freigaben.', 'schloss');
  },
  gewohnheiten(d, neu) {
    const l = liste(true);
    for (const g of d.gewohnheiten || []) {
      const li = el('li', g.erledigt ? 'erledigt' : '');
      li.append(hakenKnopf(g.erledigt, async (erledigt) => { await aufruf('edgar_aktion', { art: 'gewohnheit', daten: { name: g.name, erledigt } }); setTimeout(neu, 450); }, li));
      const h = el('div', 'haupttext');
      h.append(el('div', '', g.name));
      if (g.serie) h.append(neben(ikon('flamme'), el('span', '', `${g.serie} Tage`)));
      li.append(h);
      l.append(li);
    }
    return l.children.length ? l : leer('Keine Gewohnheiten.', 'wiederholen');
  },
  buergermeister(d) {
    const STAND = { laeuft: 'arbeitet', fertig: 'fertig', fehler: 'Fehler', wartet: 'wartet auf dich' };
    if (d.chats) {
      const l = liste(false);
      for (const c of d.chats) {
        const li = el('li');
        li.append(el('span', 'zeit', c.zeit || ''));
        const h = el('div', 'haupttext');
        h.append(el('div', '', c.titel), neben(schild(STAND[c.status] || String(c.status ?? ''), ({ laeuft: 'blau puls', fertig: 'gruen', fehler: 'rot', wartet: 'orange' })[c.status] || '')));
        li.append(h);
        l.append(li);
      }
      return l.children.length ? l : leer('Noch keine Aufträge.', 'saeulen');
    }
    const w = el('div', 'bm');
    const st = el('div', 'stand');
    st.append(ikon('saeulen'), el('span', '', ({ laeuft: 'Der Bürgermeister arbeitet …', fertig: 'Fertig', fehler: 'Fehler', wartet: 'Wartet auf dich' })[d.status] || d.status));
    w.append(st);
    for (const m of d.nachrichten || []) {
      const n = el('div', 'nachricht ' + (m.von === 'du' ? 'leif' : 'edgar'));
      if (m.von === 'du') n.textContent = m.text;
      else n.append(markdown(m.text));
      w.append(n);
    }
    return w;
  },
};

// ---------------------------------------------------------------- Status (aus dem Dorf)

const statusText = { termin: '' };
function marke(symbol, text) {
  const m = el('span', 'marke' + (symbol ? '' : ' nur-text'));
  if (symbol) m.append(ikon(symbol));
  m.append(el('span', '', text));
  return m;
}
let statusRoh = '';
async function statusLaden() {
  const s = $('status');
  let marken;
  if (!stand.gekoppelt) marken = [[null, 'Nicht mit dem Dorf gekoppelt']];
  else {
    try {
      const d = await aufruf('edgar_dorf', { art: 'start', chatId: null });
      statusText.termin = d.termin ? `Als Nächstes: ${d.termin.zeit} ${d.termin.titel}` : '';
      marken = [];
      if (d.todosHeute) marken.push(['kreis-haken', `${d.todosHeute} To-do${d.todosHeute > 1 ? 's' : ''} heute`]);
      if (d.termin) marken.push(['kalender', `${d.termin.zeit} ${d.termin.titel}`]);
      if (d.fokus) marken.push(['timer', restText(d.fokus.restSek * 1000)]);
      if (d.freigaben) marken.push(['schloss', `${d.freigaben} Freigabe${d.freigaben > 1 ? 'n' : ''}`]);
      if (d.buergermeister?.laeuft) marken.push(['saeulen', 'Bürgermeister arbeitet']);
      if (!marken.length) marken.push([null, 'Alles ruhig im Dorf']);
      ruheLaden?.();
    } catch (err) {
      marken = [['warnung', String(err)]];
    }
  }
  const roh = JSON.stringify(marken);
  if (roh === statusRoh) return;
  statusRoh = roh;
  s.replaceChildren(...marken.map(([symbol, text]) => marke(symbol, text)));
}

// ---------------------------------------------------------------- Einrichtung

let stand = {};
async function standLaden() {
  stand = await aufruf('edgar_stand');
  $('claude-haken').dataset.an = stand.claude ? 'ja' : 'nein';
  $('claude-text').textContent = stand.claude ? `Gefunden: ${stand.claude}. Angemeldet bist du, wenn \`claude\` im Terminal ohne Anmeldung startet.` : 'Die claude-Kommandozeile ist auf diesem PC nicht zu finden.';
  $('claude-anleitung').hidden = !!stand.claude;
  $('claude-befehl').textContent = stand.betriebssystem === 'windows' ? 'irm https://claude.ai/install.ps1 | iex\nclaude' : 'curl -fsSL https://claude.ai/install.sh | bash\nclaude';
  $('dorf-haken').dataset.an = stand.gekoppelt ? 'ja' : 'nein';
  if (stand.dorf && !$('k-adresse').value) $('k-adresse').value = stand.dorf.replace(/\/$/, '');
  $('entkoppeln').hidden = !stand.gekoppelt;
  $('k-los').textContent = stand.gekoppelt ? 'Neu koppeln' : 'Koppeln';
  $('e-version').textContent = `Programm ${stand.version} · ${stand.edge ? 'Xeneon Edge erkannt' : 'kein Edge erkannt – normales Fenster'}`;
  $('tempo-text').textContent = tempoText(letzterStand.zeiten);
  statusLaden();
  return stand;
}

// „Nach Update suchen“: Edgars Oberfläche steckt im Programm – jede Neuerung ist ein Programm-Update, und der Takt
// (kurz nach dem Start, dann alle sechs Stunden) ist Leif zu langsam, wenn er weiß, dass etwas Neues da ist.
// Erst fragen, damit er liest, was kommt; dann holen – danach startet das Programm neu und antwortet nicht mehr.
const UPDATE_RUHE = 'Edgar sucht auch von selbst: kurz nach dem Start und dann alle sechs Stunden.';
let updateLaeuft = false;
function updateText(text, fehler = false) {
  const t = $('update-text');
  t.textContent = text;
  t.dataset.art = fehler ? 'fehler' : '';
}
async function updateSuchen() {
  if (updateLaeuft) return;
  updateLaeuft = true;
  const b = $('update-suchen');
  // nicht `disabled` (nähme dem Knopf den Fokus) – er nimmt nur währenddessen keinen zweiten Tipp an
  b.setAttribute('aria-disabled', 'true');
  updateText('Fragt das Dorf …');
  try {
    const r = await aufruf('edgar_update', { installieren: false });
    if (r?.stand === 'neu') {
      updateText(`Version ${String(r.version ?? '')} gefunden – wird geladen, Edgar startet gleich neu …`);
      await aufruf('edgar_update', { installieren: true });
      // hier kommt nur an, wer nicht neu gestartet wurde: Der Takt hat die Version inzwischen selbst eingespielt
      updateText(`Du hast schon die neueste Version (${stand.version ?? '?'}).`);
    } else if (r?.stand === 'entwicklung') updateText('Entwicklungs-Bau – hier gibt es nichts zu aktualisieren.');
    else updateText(`Du hast schon die neueste Version (${stand.version ?? '?'}).`);
  } catch (err) {
    updateText(String(err), true);
  } finally {
    updateLaeuft = false;
    b.removeAttribute('aria-disabled');
  }
}
$('update-suchen').addEventListener('click', updateSuchen);
updateText(UPDATE_RUHE);

function einrichtungZeigen(an) {
  const war = !$('einrichtung').hidden;
  $('einrichtung').hidden = !an;
  $('e-fehler').textContent = '';
  if (an && !war && !updateLaeuft) updateText(UPDATE_RUHE); // die Meldung vom letzten Mal ist alt
  modalSetzen();
  if (an) {
    standLaden().catch((err) => { $('e-fehler').textContent = String(err); });
    sperrlisteLaden();
    aussehenZeigen();
    if (!war) $('e-schliessen').focus();
  } else if (war) textfeld.focus();
}
/** E316: Liste „ohne Fragen“ – erst beim Aufklappen (fragt die offenen Fenster ab) */
async function dauerLaden(text) {
  try {
    const d = await aufruf('edgar_dauer', { text: text ?? null });
    $('dauer-eigene').value = d.eigene;
    const drin = new Set(d.eigene.split('\n').map((z) => z.trim().toLowerCase()).filter(Boolean));
    const offen = $('dauer-offen');
    offen.replaceChildren();
    for (const name of d.offen) {
      if (drin.has(String(name).toLowerCase())) continue;
      const k = el('button', 'dauer-plus', '+ ' + name);
      k.type = 'button';
      k.addEventListener('click', () => {
        const t = $('dauer-eigene');
        t.value = (t.value.trim() ? t.value.trim() + '\n' : '') + name;
        k.remove();
        offen.hidden = offen.childElementCount === 0;
      });
      offen.append(k);
    }
    offen.hidden = offen.childElementCount === 0;
    $('dauer-nie').textContent = d.nie.length ? 'Nicht übernommen – geht nie ohne Fragen: ' + d.nie.join(', ') : '';
    $('dauer-nie').hidden = !d.nie.length;
    if (text != null) $('dauer-speichern').textContent = 'Gespeichert';
  } catch (err) {
    $('e-fehler').textContent = String(err);
  }
}
async function sperrlisteLaden(text) {
  try {
    const s = await aufruf('edgar_sperrliste', { text: text ?? null });
    $('sperr-eigene').value = s.eigene;
    $('sperr-eingebaut').textContent = 'Eingebaut: ' + s.eingebaut.map((x) => x.replace(/^=/, '')).join(', ');
    $('notaus-kuerzel').textContent = kuerzelText(s.kuerzel);
    if (stand.kuerzel) {
      $('holen-kuerzel').textContent = kuerzelText(stand.kuerzel.holen);
      $('sprechen-kuerzel').textContent = kuerzelText(stand.kuerzel.sprechen);
    }
    $('sprechen-hilfe').hidden = stand.betriebssystem !== 'windows';
  } catch (err) {
    $('e-fehler').textContent = String(err);
  }
}

function kuerzelText(k) {
  const mac = stand.betriebssystem === 'macos';
  return String(k).replace('CommandOrControl', mac ? '⌘' : 'Strg').replace('Shift', mac ? '⇧' : 'Umschalt').replace('Space', 'Leertaste').replace('Alt', mac ? '⌥' : 'Alt');
}

// Darstellung (hell/dunkel) und Größe – je Gerät (start.js setzt sie vor dem ersten Bild)
const merken = (name, wert) => { try { localStorage.setItem(name, wert); } catch (e) { /* ohne Speicher gilt es bis zum Schließen */ } };
const gemerkt = (name, vorgabe) => { try { return localStorage.getItem(name) || vorgabe; } catch (e) { return vorgabe; } };
const hellSystem = window.matchMedia('(prefers-color-scheme: light)');
function farbeAnwenden() {
  const wahl = gemerkt('edgar.farbe', 'auto');
  const hell = wahl === 'hell' || (wahl === 'auto' && hellSystem.matches);
  if (hell) document.documentElement.dataset.farbe = 'hell';
  else delete document.documentElement.dataset.farbe;
  figur.d3?.hell(hell);
  widgetAussehen();
}
hellSystem.addEventListener('change', farbeAnwenden);
function aussehenZeigen() {
  const farbe = gemerkt('edgar.farbe', 'auto');
  const groesse = gemerkt('edgar.groesse', '100');
  $('e-farbe').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.wert === farbe)));
  $('e-groesse').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.wert === groesse)));
}
$('e-farbe').addEventListener('click', (e) => {
  const w = e.target.closest('button')?.dataset.wert;
  if (!w) return;
  merken('edgar.farbe', w);
  farbeAnwenden();
  aussehenZeigen();
});
$('e-groesse').addEventListener('click', (e) => {
  const w = e.target.closest('button')?.dataset.wert;
  if (!w) return;
  merken('edgar.groesse', w);
  document.documentElement.style.fontSize = (15 * Number(w)) / 100 + 'px';
  aussehenZeigen();
  widgetAussehen();
});

$('sperr-speichern').addEventListener('click', () => sperrlisteLaden($('sperr-eigene').value));
$('dauer').addEventListener('toggle', () => { if ($('dauer').open) dauerLaden(); });
$('dauer-speichern').addEventListener('click', () => dauerLaden($('dauer-eigene').value));
$('dauer-eigene').addEventListener('input', () => { $('dauer-speichern').textContent = 'Speichern'; });
$('protokoll-zeigen').addEventListener('click', protokollZeigen);
$('probe-zeigen').addEventListener('click', probeZeigen);
document.querySelectorAll('button.frei').forEach((b) => b.addEventListener('click', async () => {
  const m = Number(b.dataset.min);
  const ja = await frage(`${m} Minuten freie Hand?`, 'Edgar darf dann ohne Nachfragen ansehen, klicken und tippen. Die Sperrliste und der Not-Aus gelten weiter.', { ja: 'Erlauben' });
  if (!ja) return;
  try {
    await aufruf('edgar_freie_hand', { minuten: m });
    einrichtungZeigen(false);
    abfragen();
  } catch (err) {
    $('e-fehler').textContent = String(err);
  }
}));
$('knopf-einstellungen').addEventListener('click', () => einrichtungZeigen($('einrichtung').hidden));
$('e-schliessen').addEventListener('click', () => einrichtungZeigen(false));
$('einrichtung').addEventListener('pointerdown', (e) => { if (e.target === $('einrichtung')) einrichtungZeigen(false); });
$('knopf-weg').addEventListener('click', () => wegSetzen($('knopf-weg').getAttribute('aria-pressed') !== 'true'));
$('weg-zurueck').addEventListener('click', () => wegSetzen(false));
$('knopf-dorf').addEventListener('click', () => versuche(() => aufruf('edgar_dorf_zeigen')));
$('knopf-regal').addEventListener('click', () => (buehnenModus === 'regal' ? $('buehne-leeren').click() : regalZeigen()));
$('claude-pruefen').addEventListener('click', () => versuche(standLaden));
$('koppeln').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('e-fehler').textContent = '';
  $('k-los').disabled = true;
  try {
    await aufruf('edgar_koppeln', { adresse: $('k-adresse').value, code: $('k-code').value });
    $('k-code').value = '';
    kartenMerk.clear(); // vielleicht ein anderes Dorf: nichts von vorher zeigen
    await standLaden();
    if (buehnenModus === 'karte') buehneZeigen(letzterStand.buehne);
  } catch (err) {
    $('e-fehler').textContent = String(err);
  } finally {
    $('k-los').disabled = false;
  }
});
$('entkoppeln').addEventListener('click', async () => {
  if (!(await frage('Edgar vom Dorf trennen?', 'Er kann dann nichts mehr im Dorf tun, bis du ihn neu koppelst.', { ja: 'Trennen', gefahr: true }))) return;
  await versuche(() => aufruf('edgar_entkoppeln'));
  kartenMerk.clear(); // nichts aus dem alten Dorf zeigen
  await standLaden().catch(() => {});
  if (buehnenModus === 'karte') buehneZeigen(letzterStand.buehne); // die Karte von eben bliebe sonst stehen
});
$('neu-anfangen').addEventListener('click', async () => {
  if (!(await frage('Gespräch neu anfangen?', 'Der Verlauf ist dann weg. Was Edgar sich gemerkt hat, bleibt.', { ja: 'Neu anfangen', gefahr: true }))) return;
  try {
    await aufruf('edgar_neu');
  } catch (err) {
    meldung('Das hat nicht geklappt', String(err));
    return;
  }
  seit = 0;
  letzteZeit = 0;
  verlauf.textContent = '';
  liveLeeren(false);
  tippt = null;
  offen.length = 0;
  abfragen();
});

// ---------------------------------------------------------------- Start

window.addEventListener('resize', lageSetzen);
lageSetzen();
setInterval(uhrZeigen, 1000);
uhrZeigen();
hoeheAnpassen();
schleife();
standLaden().then((s) => { if (!s.gekoppelt || !s.claude) einrichtungZeigen(true); }).catch(() => {});
setInterval(statusLaden, 60_000);
// der Zustand hängt auch an der Uhr (kurze Zustände laufen ab, nach langer Ruhe schläft er)
setInterval(() => figurZeigen(letzterStand.zustand || 'bereit'), 500);
textfeld.focus();
// die 3D-Figur kommt nach dem ersten Bild – Chat und Bühne sind sofort da
requestAnimationFrame(() => setTimeout(figurLaden, 0));
// E313: die Käfig-Probe für Widgets läuft nach dem Start im Hintergrund (ein Widget auf der Bühne wartet auf sie)
setTimeout(() => kaefigPruefen().catch(() => {}), 600);
