// E297: Edgars Fenster (lokal im Programm, auf dem Xeneon Edge). Reines JavaScript ohne Build-Schritt.
// Darf nur Edgars Befehle aufrufen (capabilities/edgar.json). Alles, was aus dem Dorf oder vom Modell kommt, wird
// als Text in DOM-Knoten gesetzt – nie als HTML (kein innerHTML mit fremden Inhalten).
'use strict';

const aufruf = (befehl, args) => window.__TAURI_INTERNALS__.invoke(befehl, args);
const $ = (id) => document.getElementById(id);

function el(tag, klasse, text) {
  const e = document.createElement(tag);
  if (klasse) e.className = klasse;
  if (text !== undefined && text !== null) e.textContent = String(text);
  return e;
}

// ---------------------------------------------------------------- Markdown (sichere Teilmenge, nur DOM-Knoten)

function inline(ziel, text) {
  // **fett**, *kursiv*, `code`, [Text](https://…)
  const muster = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https:\/\/[^)\s]+\)|\*[^*\s][^*]*\*)/g;
  let rest = 0;
  for (const m of text.matchAll(muster)) {
    if (m.index > rest) ziel.append(text.slice(rest, m.index));
    const t = m[0];
    if (t.startsWith('**')) ziel.append(el('strong', '', t.slice(2, -2)));
    else if (t.startsWith('`')) ziel.append(el('code', '', t.slice(1, -1)));
    else if (t.startsWith('[')) {
      const i = t.indexOf('](');
      const a = el('a', '', t.slice(1, i));
      a.href = t.slice(i + 2, -1);
      a.rel = 'noreferrer';
      ziel.append(a);
    } else ziel.append(el('em', '', t.slice(1, -1)));
    rest = m.index + t.length;
  }
  if (rest < text.length) ziel.append(text.slice(rest));
  return ziel;
}

function markdown(text) {
  const wurzel = el('div', 'md');
  const zeilen = String(text || '').replace(/\r/g, '').split('\n');
  let i = 0;
  while (i < zeilen.length) {
    const z = zeilen[i];
    if (!z.trim()) { i++; continue; }
    if (z.startsWith('```')) {
      const code = [];
      i++;
      while (i < zeilen.length && !zeilen[i].startsWith('```')) code.push(zeilen[i++]);
      i++;
      wurzel.append(el('pre', '', code.join('\n')));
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
        liste.append(inline(el('li'), zeilen[i].replace(/^\s*([-*•]|\d+[.)])\s+/, '').replace(/^\[( |x)\]\s*/i, (m) => (/x/i.test(m) ? '☑ ' : '☐ '))));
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
    const absatz = [];
    while (i < zeilen.length && zeilen[i].trim() && !/^(#{1,3}\s|```|>|\s*\||\s*([-*•]|\d+[.)])\s)/.test(zeilen[i])) absatz.push(zeilen[i++]);
    const p = el('p');
    absatz.forEach((t, n) => { if (n) p.append(el('br')); inline(p, t); });
    wurzel.append(p);
  }
  return wurzel;
}

// ---------------------------------------------------------------- Lage, Uhr

function lageSetzen() {
  const quer = window.innerWidth / Math.max(1, window.innerHeight) >= 1.4;
  $('app').className = quer ? 'lage-quer' : 'lage-hoch';
}
window.addEventListener('resize', lageSetzen);
lageSetzen();

const zweistellig = (n) => String(n).padStart(2, '0');
function uhrZeigen() {
  const d = new Date();
  $('uhr').textContent = `${zweistellig(d.getHours())}:${zweistellig(d.getMinutes())}`;
  $('lage-text').textContent = d.toLocaleDateString('de-AT', { weekday: 'short', day: 'numeric', month: 'short' });
}
setInterval(uhrZeigen, 1000);
uhrZeigen();

// ---------------------------------------------------------------- Figur

const figur = $('figur');
const figurStand = { zustand: 'bereit', bis: 0, x: 40, letzteTat: Date.now(), blasenText: '' };
const NACHT = () => { const h = new Date().getHours(); return h >= 22 || h < 7; };

function blase(text, art) {
  const b = $('blase');
  if (!text) { b.hidden = true; return; }
  b.hidden = false;
  b.className = 'blase' + (art ? ' ' + art : '');
  b.textContent = '';
  if (text === '…') {
    const p = el('span', 'punkte');
    p.append(el('span', '', '•'), el('span', '', '•'), el('span', '', '•'));
    b.append(p);
  } else b.textContent = text;
}

function gehenNach(x) {
  x = Math.max(12, Math.min(80, x));
  if (Math.abs(x - figurStand.x) < 1) return;
  figur.classList.toggle('links-schauen', x < figurStand.x);
  figur.classList.toggle('rechts-schauen', x >= figurStand.x);
  figur.classList.add('geht');
  figurStand.x = x;
  figur.style.setProperty('--x', x + '%');
  clearTimeout(gehenNach.t);
  gehenNach.t = setTimeout(() => figur.classList.remove('geht'), 2600);
}

/** sichtbarer Zustand: der vom Kopf (bereit/denkt/arbeitet) oder ein kurzer (freut/zeigt/fehler) */
function figurZeigen(kopf) {
  const jetzt = Date.now();
  if (kopf !== 'bereit') figurStand.letzteTat = jetzt;
  let z = kopf;
  if (kopf === 'bereit' && jetzt < figurStand.bis) z = figurStand.zustand;
  else if (kopf === 'bereit') {
    const ruhe = jetzt - figurStand.letzteTat;
    if (ruhe > (NACHT() ? 3 : 10) * 60_000) z = 'schlaeft';
  }
  if (figur.dataset.z !== z) {
    figur.dataset.z = z;
    figur.className = figur.className.replace(/zustand-\S+/g, '').trim() + ' zustand-' + z;
    $('app').dataset.zustand = z;
    if (z === 'arbeitet') gehenNach(68);
    if (z === 'zeigt') { figur.classList.remove('links-schauen'); figur.classList.add('rechts-schauen'); }
  }
  if (z === 'denkt') blase('…', 'denken');
  else if (z === 'arbeitet') blase(figurStand.blasenText || 'Moment …');
  else if (z === 'fehler') blase('Hm?');
  else if (z === 'freut') blase('Erledigt!');
  else if (z === 'zeigt') blase('Schau mal →');
  else blase('');
}

function kurzerZustand(z, ms) {
  figurStand.zustand = z;
  figurStand.bis = Date.now() + ms;
  figurStand.letzteTat = Date.now();
}

// umherlaufen, wenn nichts zu tun ist
setInterval(() => {
  if (figur.dataset.z !== 'bereit' || Math.random() < 0.35) return;
  gehenNach(14 + Math.random() * 46);
}, 5200);

figur.addEventListener('click', () => {
  figurStand.letzteTat = Date.now();
  figur.classList.add('winkt');
  setTimeout(() => figur.classList.remove('winkt'), 2100);
  blase(NACHT() ? 'Noch wach?' : 'Hallo Leif!');
  setTimeout(() => figurZeigen(letzterStand.zustand || 'bereit'), 2200);
});

// ---------------------------------------------------------------- Werkzeuge in Worten

const WERKZEUG = {
  dorf_heute: () => '📋 schaut in deinen Tag',
  todos_lesen: () => '✅ liest die To-dos',
  todo_anlegen: (e) => `➕ To-do: ${e.text || ''}`,
  todo_erledigt: (e) => (e.erledigt === false ? '↩ öffnet ein To-do wieder' : '✔ hakt ein To-do ab'),
  termine_lesen: () => '📅 schaut in den Kalender',
  termin_anlegen: (e) => `📅 trägt ein: ${e.titel || ''} · ${e.datum || ''}${e.zeit ? ' ' + e.zeit : ''}`,
  uhren_lesen: () => '⏱ schaut auf die Uhren',
  uhr: (e) => `⏱ ${({ pomodoro: 'Pomodoro', timer: `Timer ${e.minuten || ''} min`, wecker: `Wecker ${e.zeit || ''}` })[e.aktion] || e.aktion}${e.titel ? ' – ' + e.titel : ''}`,
  buergermeister_auftrag: () => '🏛 gibt dem Bürgermeister einen Auftrag',
  buergermeister_stand: () => '🏛 fragt beim Bürgermeister nach',
  notiz: () => '📝 notiert etwas',
  fristen_lesen: () => '🎓 schaut auf die Fristen',
  post_lesen: () => '✉ liest die Post',
  freigaben_lesen: () => '🔐 schaut auf die Freigaben',
  gewohnheiten_lesen: () => '🔁 schaut auf die Gewohnheiten',
  merken: () => '🧠 merkt sich etwas',
  WebSearch: (e) => `🔎 sucht: ${e.query || ''}`,
  WebFetch: (e) => `🌐 liest ${(e.url || '').replace(/^https?:\/\//, '').slice(0, 60)}`,
};
const werkzeugText = (name, e) => (WERKZEUG[name] ? WERKZEUG[name](e || {}) : `⚙ ${name}`);

// ---------------------------------------------------------------- Verlauf

let seit = 0;
let letzterStand = {};
const verlauf = $('verlauf');
let liveKnoten = null;

function unten() {
  return verlauf.scrollHeight - verlauf.scrollTop - verlauf.clientHeight < 60;
}

function leerZeigen() {
  if (verlauf.children.length) return;
  const l = el('div', 'leer-chat');
  l.append(el('p', '', 'Hallo, ich bin Edgar. 👋'), el('p', '', 'Sag mir einfach, was ich tun soll – To-dos, Termine, Timer, oder ich geb dem Bürgermeister einen Auftrag fürs Dorf.'));
  verlauf.append(l);
}

function eintragZeigen(e) {
  verlauf.querySelector('.leer-chat')?.remove();
  let k;
  if (e.von === 'leif') k = el('div', 'nachricht leif', e.text);
  else if (e.von === 'edgar') { k = el('div', 'nachricht edgar'); k.append(markdown(e.text)); }
  else if (e.von === 'werkzeug') k = el('div', 'tat', werkzeugText(e.text, e.karte));
  else if (e.von === 'karte') {
    k = el('div', 'tat', `🖼 zeigt: ${e.text || KARTEN_TITEL[e.karte?.art] || 'etwas'}`);
    const b = el('button', '', 'nochmal');
    b.type = 'button';
    b.addEventListener('click', () => aufruf('edgar_buehne', { karte: e.karte }).then(abfragen));
    k.append(b);
  } else if (e.von === 'fehler') k = el('div', 'nachricht fehler', e.text);
  else k = el('div', 'nachricht hinweis', e.text);
  verlauf.append(k);
}

async function abfragen() {
  let n;
  try {
    n = await aufruf('edgar_neues', { seit });
  } catch (err) {
    return;
  }
  const warUnten = unten();
  if (n.neuBegonnen) { verlauf.textContent = ''; liveKnoten = null; }
  for (const e of n.eintraege) {
    if (liveKnoten && e.von === 'edgar') { liveKnoten.remove(); liveKnoten = null; }
    eintragZeigen(e);
    if (e.nr > seit && seit > 0) {
      if (e.von === 'edgar') kurzerZustand('freut', 2200);
      if (e.von === 'karte') kurzerZustand('zeigt', 3500);
      if (e.von === 'fehler') kurzerZustand('fehler', 6000);
      if (e.von === 'werkzeug') figurStand.blasenText = werkzeugText(e.text, e.karte).replace(/^\S+\s/, '');
    }
  }
  seit = n.nr;
  // entstehende Antwort
  if (n.live) {
    if (!liveKnoten) { liveKnoten = el('div', 'nachricht edgar live'); verlauf.append(liveKnoten); }
    liveKnoten.textContent = '';
    liveKnoten.append(markdown(n.live));
  } else if (liveKnoten) { liveKnoten.remove(); liveKnoten = null; }
  if (warUnten || n.eintraege.some((e) => e.von === 'leif')) verlauf.scrollTop = verlauf.scrollHeight;
  leerZeigen();
  const arbeitet = n.zustand !== 'bereit' || n.wartend > 0;
  $('stopp').hidden = !arbeitet;
  $('wartet').hidden = !n.wartend;
  $('wartet').textContent = n.wartend ? `Noch ${n.wartend} Nachricht${n.wartend > 1 ? 'en' : ''} in der Schlange` : '';
  if (n.buehneNr !== letzterStand.buehneNr) buehneZeigen(n.buehne);
  letzterStand = n;
  figurZeigen(n.zustand);
}

(function schleife() {
  abfragen().finally(() => setTimeout(schleife, letzterStand.zustand && letzterStand.zustand !== 'bereit' ? 300 : 1200));
})();

// ---------------------------------------------------------------- Eingabe

const textfeld = $('text');
function hoeheAnpassen() {
  textfeld.style.height = 'auto';
  textfeld.style.height = Math.min(textfeld.scrollHeight, 160) + 'px';
}
textfeld.addEventListener('input', hoeheAnpassen);
textfeld.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); senden(); }
});
$('eingabe').addEventListener('submit', (e) => { e.preventDefault(); senden(); });
$('stopp').addEventListener('click', () => aufruf('edgar_stopp').then(abfragen));
$('schnell').addEventListener('click', (e) => {
  const t = e.target.closest('button')?.dataset.text;
  if (t) senden(t);
});

async function senden(vorgabe) {
  const text = (vorgabe ?? textfeld.value).trim();
  if (!text) return;
  const zeit = new Date().toLocaleString('de-AT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  try {
    await aufruf('edgar_senden', { text, zeit });
    if (vorgabe === undefined) { textfeld.value = ''; hoeheAnpassen(); }
    figurStand.letzteTat = Date.now();
    abfragen();
  } catch (err) {
    eintragZeigen({ von: 'fehler', text: String(err) });
  }
}

// ---------------------------------------------------------------- Bühne

const KARTEN_TITEL = {
  heute: 'Heute', todos: 'To-dos', termine: 'Termine', uhren: 'Uhren', fristen: 'Fristen', post: 'Post',
  freigaben: 'Freigaben', gewohnheiten: 'Gewohnheiten', buergermeister: 'Bürgermeister', tafel: 'Tafel',
};
let buehneTakt = null;

function buehneZeigen(karte) {
  clearInterval(buehneTakt);
  buehneTakt = null;
  const inhalt = $('buehne-inhalt');
  inhalt.textContent = '';
  $('buehne-leeren').hidden = !karte;
  if (!karte) {
    $('buehne-titel').textContent = 'Bühne';
    const leer = el('div', 'buehne-leer');
    const innen = el('div');
    const gross = el('div', 'gross');
    const tag = el('div');
    const naechster = el('div', 'leise');
    innen.append(gross, tag, naechster);
    leer.append(innen);
    inhalt.append(leer);
    const zeichnen = () => {
      const d = new Date();
      gross.textContent = `${zweistellig(d.getHours())}:${zweistellig(d.getMinutes())}`;
      tag.textContent = d.toLocaleDateString('de-AT', { weekday: 'long', day: 'numeric', month: 'long' });
    };
    zeichnen();
    naechster.textContent = statusText.termin || '';
    buehneTakt = setInterval(zeichnen, 1000);
    return;
  }
  $('buehne-titel').textContent = karte.titel || KARTEN_TITEL[karte.art] || 'Bühne';
  if (karte.art === 'tafel') { inhalt.append(markdown(karte.text)); return; }
  const laden = async () => {
    try {
      const d = await aufruf('edgar_dorf', { art: karte.art === 'todos' && /heute/i.test(karte.titel || '') ? 'todos_heute' : karte.art, chatId: karte.chatId || null });
      inhalt.textContent = '';
      inhalt.append(KARTE[karte.art](d, laden));
    } catch (err) {
      inhalt.textContent = '';
      inhalt.append(el('p', 'karten-fehler', String(err)));
    }
  };
  laden();
  buehneTakt = setInterval(laden, karte.art === 'uhren' ? 1000 : 20_000);
}
$('buehne-leeren').addEventListener('click', () => aufruf('edgar_buehne', { karte: null }).then(abfragen));

function liste(spalten) {
  return el('ul', 'liste' + (spalten ? ' spalten' : ''));
}
function knopf(text, klasse, bei) {
  const b = el('button', klasse, text);
  b.type = 'button';
  b.addEventListener('click', async () => {
    b.disabled = true;
    try { await bei(); } catch (err) { alert(String(err)); } finally { b.disabled = false; }
  });
  return b;
}
function leer(text) {
  return el('p', 'leise', text);
}
const restText = (ms) => {
  const s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600);
  return h ? `${h}:${zweistellig(Math.floor((s % 3600) / 60))}:${zweistellig(s % 60)}` : `${zweistellig(Math.floor(s / 60))}:${zweistellig(s % 60)}`;
};

const KARTE = {
  todos(d, neu) {
    const l = liste(true);
    for (const t of d.todos || []) {
      const li = el('li', t.erledigt ? 'erledigt' : '');
      li.append(knopf(t.erledigt ? '✓' : '', 'haken' + (t.erledigt ? ' an' : ''), async () => {
        await aufruf('edgar_aktion', { art: 'todo_erledigt', daten: { id: t.id, erledigt: !t.erledigt } });
        neu();
      }));
      const h = el('div', 'haupttext');
      h.append(el('div', '', (t.wichtig ? '⭐ ' : '') + t.titel));
      if (t.faellig || t.schritte?.length) h.append(el('div', 'neben', [t.faellig, t.schritte?.length ? `${t.schritte.filter((s) => s.erledigt).length}/${t.schritte.length} Schritte` : ''].filter(Boolean).join(' · ')));
      li.append(h);
      l.append(li);
    }
    return l.children.length ? l : leer('Keine offenen To-dos. 🎉');
  },
  heute(d, neu) {
    const l = liste(true);
    for (const z of d.zeilen || []) {
      const li = el('li', z.erledigt ? 'erledigt' : '');
      li.append(el('span', 'zeit', z.zeit || ({ todo: '☐', frist: '⏳', gewohnheit: '🔁', termin: '📅' })[z.art] || ''));
      li.append(el('div', 'haupttext', z.text));
      if (z.art === 'todo' && z.id) li.append(knopf(z.erledigt ? '↩' : '✓', '', async () => { await aufruf('edgar_aktion', { art: 'todo_erledigt', daten: { id: z.id, erledigt: !z.erledigt } }); neu(); }));
      l.append(li);
    }
    return l.children.length ? l : leer('Heute steht nichts an.');
  },
  termine(d) {
    const l = liste(true);
    let tag = '';
    for (const t of d.termine || []) {
      if (t.datum !== tag) {
        tag = t.datum;
        const kopf = el('li', 'neben', new Date(t.datum + 'T12:00').toLocaleDateString('de-AT', { weekday: 'long', day: 'numeric', month: 'long' }));
        kopf.style.background = 'transparent';
        kopf.style.border = 'none';
        l.append(kopf);
      }
      const li = el('li');
      li.append(el('span', 'zeit', t.zeit || 'ganztags'));
      const h = el('div', 'haupttext');
      h.append(el('div', '', t.titel));
      if (t.ort || t.ende) h.append(el('div', 'neben', [t.ende ? 'bis ' + t.ende : '', t.ort].filter(Boolean).join(' · ')));
      li.append(h);
      l.append(li);
    }
    return l.children.length ? l : leer('Keine Termine in den nächsten 14 Tagen.');
  },
  uhren(d, neu) {
    const w = el('div', 'uhren');
    const versatz = (d.jetztMs || Date.now()) - Date.now();
    for (const k of d.klingelt || []) {
      const u = el('div', 'uhr-karte klingelt');
      u.append(el('div', 'rest', '🔔'), el('div', '', k.titel));
      const kn = el('div', 'knoepfe');
      kn.append(knopf('Leise', '', async () => { await aufruf('edgar_aktion', { art: 'uhr', daten: { aktion: 'leise', id: k.id } }); neu(); }));
      u.append(kn);
      w.append(u);
    }
    for (const u of d.laufend || []) {
      const k = el('div', 'uhr-karte');
      const rest = u.pausiert ? u.restMs : u.art === 'stoppuhr' ? Date.now() + versatz - (u.startMs || Date.now()) : (u.endeMs || 0) - (Date.now() + versatz);
      k.append(el('div', 'neben', ({ pomodoro: '🍅 Pomodoro', timer: '⏱ Timer', wecker: '⏰ Wecker', stoppuhr: '⏱ Stoppuhr' })[u.art] + (u.phase && u.art === 'pomodoro' ? ' · ' + ({ fokus: 'Fokus', kurz: 'Pause', lang: 'lange Pause' })[u.phase] : '')));
      k.append(el('div', 'rest', u.art === 'wecker' && u.endeMs ? new Date(u.endeMs).toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit' }) : restText(rest)));
      k.append(el('div', '', u.titel || ''));
      const kn = el('div', 'knoepfe');
      const tun = (aktion) => async () => { await aufruf('edgar_aktion', { art: 'uhr', daten: { aktion, id: u.id } }); neu(); };
      if (u.art !== 'wecker') kn.append(u.pausiert ? knopf('▶', '', tun('weiter')) : knopf('⏸', '', tun('pause')));
      if (u.art === 'pomodoro') kn.append(knopf('⏭', '', tun('naechste')));
      kn.append(knopf('■', '', tun('stopp')));
      k.append(kn);
      w.append(k);
    }
    return w.children.length ? w : leer('Gerade läuft keine Uhr. Sag z. B. „Timer 10 Minuten Tee“.');
  },
  fristen(d) {
    const l = liste(true);
    for (const f of d.fristen || []) {
      const li = el('li', f.erledigt ? 'erledigt' : '');
      li.append(el('span', 'zeit', new Date(f.faellig).toLocaleDateString('de-AT', { day: 'numeric', month: 'numeric' })));
      const h = el('div', 'haupttext');
      h.append(el('div', '', f.titel), el('div', 'neben', f.fach || ''));
      li.append(h);
      l.append(li);
    }
    return l.children.length ? l : leer('Keine Fristen in den nächsten 14 Tagen.');
  },
  post(d) {
    const l = liste(false);
    for (const m of d.mails || []) {
      const li = el('li');
      const h = el('div', 'haupttext');
      h.append(el('div', '', (m.antwortNoetig ? '↩ ' : '') + m.betreff), el('div', 'neben', m.von), el('div', '', m.zusammenfassung || ''));
      li.append(h);
      l.append(li);
    }
    return l.children.length ? l : leer('Keine neue Post.');
  },
  freigaben(d, neu) {
    const l = liste(false);
    for (const f of d.freigaben || []) {
      const li = el('li');
      const h = el('div', 'haupttext');
      h.append(el('div', '', f.titel), el('div', 'neben', f.gebaeude || ''), el('div', '', f.text || ''));
      const kn = el('div', 'knoepfe-zeile');
      // Freigaben entscheidet nur Leif – hier per Klick, nie Edgar
      kn.append(
        knopf('Ja', 'ja', async () => { if (confirm(`„${f.titel}“ freigeben?`)) { await aufruf('edgar_aktion', { art: 'freigabe', daten: { id: f.id, entscheidung: 'ja' } }); neu(); } }),
        knopf('Nein', 'nein', async () => { await aufruf('edgar_aktion', { art: 'freigabe', daten: { id: f.id, entscheidung: 'nein' } }); neu(); }),
      );
      h.append(kn);
      li.append(h);
      l.append(li);
    }
    return l.children.length ? l : leer('Keine offenen Freigaben.');
  },
  gewohnheiten(d, neu) {
    const l = liste(true);
    for (const g of d.gewohnheiten || []) {
      const li = el('li', g.erledigt ? 'erledigt' : '');
      li.append(knopf(g.erledigt ? '✓' : '', 'haken' + (g.erledigt ? ' an' : ''), async () => { await aufruf('edgar_aktion', { art: 'gewohnheit', daten: { name: g.name, erledigt: !g.erledigt } }); neu(); }));
      const h = el('div', 'haupttext');
      h.append(el('div', '', g.name), el('div', 'neben', g.serie ? `🔥 ${g.serie} Tage` : ''));
      li.append(h);
      l.append(li);
    }
    return l.children.length ? l : leer('Keine Gewohnheiten.');
  },
  buergermeister(d) {
    if (d.chats) {
      const l = liste(false);
      for (const c of d.chats) {
        const li = el('li');
        li.append(el('span', 'zeit', c.zeit || ''));
        const h = el('div', 'haupttext');
        h.append(el('div', '', c.titel), el('div', 'neben', ({ laeuft: '⚙ arbeitet', fertig: '✓ fertig', fehler: '⚠ Fehler', wartet: '⏳ wartet auf dich' })[c.status] || c.status));
        li.append(h);
        l.append(li);
      }
      return l.children.length ? l : leer('Noch keine Aufträge.');
    }
    const w = el('div', 'bm');
    w.append(el('div', 'neben', ({ laeuft: '⚙ Der Bürgermeister arbeitet …', fertig: '✓ Fertig', fehler: '⚠ Fehler', wartet: '⏳ Wartet auf dich' })[d.status] || d.status));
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
async function statusLaden() {
  const s = $('status');
  if (!stand.gekoppelt) { s.textContent = 'Nicht mit dem Dorf gekoppelt – ⚙'; return; }
  try {
    const d = await aufruf('edgar_dorf', { art: 'start', chatId: null });
    statusText.termin = d.termin ? `Als Nächstes: ${d.termin.zeit} ${d.termin.titel}` : '';
    const teile = [];
    if (d.todosHeute) teile.push(`${d.todosHeute} To-do${d.todosHeute > 1 ? 's' : ''} heute`);
    if (d.termin) teile.push(`📅 ${d.termin.zeit} ${d.termin.titel}`);
    if (d.fokus) teile.push(`⏱ ${restText(d.fokus.restSek * 1000)}`);
    if (d.freigaben) teile.push(`🔐 ${d.freigaben} Freigabe${d.freigaben > 1 ? 'n' : ''}`);
    if (d.buergermeister?.laeuft) teile.push('🏛 Bürgermeister arbeitet');
    s.textContent = teile.join(' · ') || 'Alles ruhig im Dorf.';
  } catch (err) {
    s.textContent = String(err);
  }
}

// ---------------------------------------------------------------- Einrichtung

let stand = {};
async function standLaden() {
  stand = await aufruf('edgar_stand');
  $('claude-haken').textContent = stand.claude ? '✓' : '○';
  $('claude-text').textContent = stand.claude ? `Gefunden: ${stand.claude}. Angemeldet bist du, wenn \`claude\` im Terminal ohne Anmeldung startet.` : 'Die claude-Kommandozeile ist auf diesem PC nicht zu finden.';
  $('claude-anleitung').hidden = !!stand.claude;
  $('claude-befehl').textContent = stand.betriebssystem === 'windows' ? 'irm https://claude.ai/install.ps1 | iex\nclaude' : 'curl -fsSL https://claude.ai/install.sh | bash\nclaude';
  $('dorf-haken').textContent = stand.gekoppelt ? '✓' : '○';
  if (stand.dorf && !$('k-adresse').value) $('k-adresse').value = stand.dorf.replace(/\/$/, '');
  $('entkoppeln').hidden = !stand.gekoppelt;
  $('k-los').textContent = stand.gekoppelt ? 'Neu koppeln' : 'Koppeln';
  $('e-version').textContent = `Programm ${stand.version} · ${stand.edge ? 'Xeneon Edge erkannt' : 'kein Edge erkannt – normales Fenster'}`;
  statusLaden();
  return stand;
}

function einrichtungZeigen(an) {
  $('einrichtung').hidden = !an;
  $('e-fehler').textContent = '';
  if (an) standLaden();
}
$('knopf-einstellungen').addEventListener('click', () => einrichtungZeigen(true));
$('e-schliessen').addEventListener('click', () => einrichtungZeigen(false));
$('knopf-dorf').addEventListener('click', () => aufruf('edgar_dorf_zeigen'));
$('claude-pruefen').addEventListener('click', standLaden);
$('koppeln').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('e-fehler').textContent = '';
  $('k-los').disabled = true;
  try {
    await aufruf('edgar_koppeln', { adresse: $('k-adresse').value, code: $('k-code').value });
    $('k-code').value = '';
    await standLaden();
  } catch (err) {
    $('e-fehler').textContent = String(err);
  } finally {
    $('k-los').disabled = false;
  }
});
$('entkoppeln').addEventListener('click', async () => {
  if (!confirm('Edgar vom Dorf trennen?')) return;
  await aufruf('edgar_entkoppeln');
  standLaden();
});
$('neu-anfangen').addEventListener('click', async () => {
  if (!confirm('Gespräch neu anfangen? Der Verlauf ist dann weg.')) return;
  await aufruf('edgar_neu');
  seit = 0;
  abfragen();
});

standLaden().then((s) => { if (!s.gekoppelt || !s.claude) einrichtungZeigen(true); }).catch(() => {});
setInterval(statusLaden, 60_000);
textfeld.focus();
