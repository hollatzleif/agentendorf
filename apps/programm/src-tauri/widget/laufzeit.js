// E313: Laufzeit für Edgars Widgets. Steht in jedem Widget-Dokument vor dem Widget selbst. Das Widget läuft im Käfig
// (eigener Rahmen ohne Ursprung, kein Netz); mit Edgars Fenster spricht es nur über Nachrichten – und das Programm
// prüft jede davon gegen die Rechte des Widgets.
(() => {
  'use strict';
  const offen = new Map();
  let nr = 0;
  const senden = (art, daten) =>
    new Promise((ok, fehler) => {
      const n = ++nr;
      const frist = setTimeout(() => {
        if (offen.delete(n)) fehler(new Error('Edgar antwortet nicht.'));
      }, 15000);
      offen.set(n, { ok, fehler, frist });
      try {
        parent.postMessage({ edgarWidget: 1, nr: n, art, ...daten }, '*');
      } catch (err) {
        clearTimeout(frist);
        offen.delete(n);
        fehler(new Error('Das lässt sich nicht an Edgar schicken (nur einfache Werte).'));
      }
    });
  addEventListener('message', (ev) => {
    if (ev.source !== parent) return;
    const m = ev.data;
    if (!m || typeof m !== 'object') return;
    if (m.edgarAntwort === 1) {
      const w = offen.get(m.nr);
      if (!w) return;
      offen.delete(m.nr);
      clearTimeout(w.frist);
      if (m.ok) w.ok(m.wert);
      else w.fehler(new Error(String(m.fehler || 'Das ging nicht.')));
    } else if (m.edgarAussehen === 1) {
      document.documentElement.dataset.thema = m.thema === 'hell' ? 'hell' : 'dunkel';
      const px = Number(m.schrift);
      if (px >= 10 && px <= 24) document.documentElement.style.fontSize = px + 'px';
    }
  });

  // Fehler im Widget stehen als Zeile unten – nichts scheitert still
  let fehlerZeile = null;
  const fehlerZeigen = (text) => {
    const t = String(text || 'Unbekannter Fehler').slice(0, 300);
    if (!document.body) return;
    if (!fehlerZeile) {
      fehlerZeile = document.createElement('div');
      fehlerZeile.id = 'edgar-fehler';
      const s = document.createElement('span');
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = 'Edgar sagen';
      b.addEventListener('click', () => {
        senden('sagen', { text: `Das Widget meldet einen Fehler: ${s.textContent}` }).catch(() => {});
        fehlerZeile.remove();
        fehlerZeile = null;
      });
      fehlerZeile.append(s, b);
      document.body.append(fehlerZeile);
    }
    fehlerZeile.firstChild.textContent = t;
  };
  addEventListener('error', (e) => fehlerZeigen(e.message));
  addEventListener('unhandledrejection', (e) => fehlerZeigen(e.reason && e.reason.message ? e.reason.message : e.reason));

  const SYMBOLE = {
    start: '<path d="M8.5 6v12l10-6z"/>',
    pause: '<path d="M9 6v12M15 6v12"/>',
    weiter: '<path d="M6.5 6v12l9-6zM18 6v12"/>',
    zurueck: '<path d="M17.5 6v12l-9-6zM6 6v12"/>',
    stopp: '<rect x="7" y="7" width="10" height="10" rx="2.5" class="voll"/>',
    ton: '<path d="M4.5 9.5h3l4.5-4v13l-4.5-4h-3zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/>',
    stumm: '<path d="M4.5 9.5h3l4.5-4v13l-4.5-4h-3zM15.5 9.5l5 5M20.5 9.5l-5 5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    haken: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    neu: '<path d="M19 12a7 7 0 1 1-2.1-5M19 5v4h-4"/>',
    uhr: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>',
    stern: '<path d="M12 4.5l2.3 4.8 5.2.7-3.8 3.6.9 5.2-4.6-2.5-4.6 2.5.9-5.2L4.5 10l5.2-.7z"/>',
    pfeil: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    fenster: '<rect x="4" y="5.5" width="16" height="13" rx="3"/><path d="M4 9.5h16"/>',
    globus: '<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4a12 12 0 0 1 0 16M12 4a12 12 0 0 0 0 16"/>',
    warnung: '<path d="M12 4.5 21 19.5H3zM12 10v4.5M12 17h.01"/>',
  };

  const abo = (quelle, fn, ms = 2000) => {
    const takt = Math.max(1000, Number(ms) || 2000);
    let an = true;
    let alt;
    let uhr = 0;
    const runde = async () => {
      if (!an) return;
      if (!document.hidden) {
        try {
          const wert = await senden('lesen', { quelle: String(quelle) });
          const neu = JSON.stringify(wert);
          if (an && neu !== alt) {
            alt = neu;
            fn(wert, null);
          }
        } catch (err) {
          if (an && alt !== '!' + err.message) {
            alt = '!' + err.message;
            fn(null, err);
          }
        }
      }
      if (an) uhr = setTimeout(runde, takt);
    };
    runde();
    const stopp = () => {
      an = false;
      clearTimeout(uhr);
    };
    // gleich noch einmal holen (nach einem eigenen Griff), ohne auf den Takt zu warten
    stopp.jetzt = () => {
      clearTimeout(uhr);
      runde();
    };
    return stopp;
  };

  window.edgar = Object.freeze({
    /** einmal lesen: 'medien', 'mixer', 'programme', 'dorf:heute' … */
    lesen: (quelle) => senden('lesen', { quelle: String(quelle) }),
    /** im Takt lesen (mindestens 1 s); fn(wert, fehler) nur bei Änderung. Gibt stopp() zurück, stopp.jetzt() holt sofort. */
    abo,
    /** etwas tun: 'medien', 'lautstaerke', 'starten', 'oeffnen', 'dorf' */
    tun: (griff, daten = {}) => senden('tun', { griff: String(griff), daten }),
    /** Text in Leifs Eingabefeld legen (er schickt ihn selbst ab) */
    sagen: (text) => senden('sagen', { text: String(text) }),
    /** kleiner Speicher je Widget (ein JSON-Wert, höchstens 4000 Zeichen) */
    merke: (wert) => senden('merke', { wert }),
    gemerkt: () => senden('gemerkt', {}),
    /** SVG-Symbol als Element: start, pause, weiter, zurueck, stopp, ton, stumm, plus, minus, haken, x, neu, uhr, stern, pfeil, fenster, globus, warnung */
    symbol(name) {
      const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      s.setAttribute('class', 'ikon');
      s.setAttribute('viewBox', '0 0 24 24');
      s.setAttribute('aria-hidden', 'true');
      s.innerHTML = Object.hasOwn(SYMBOLE, name) ? SYMBOLE[name] : SYMBOLE.warnung;
      return s;
    },
    /** Regler einfärben: den gefüllten Teil der Spur nachziehen (nach jedem Setzen von value aufrufen) */
    regler(el) {
      const min = Number(el.min || 0);
      const max = Number(el.max || 100);
      el.style.setProperty('--wert', `${max > min ? ((Number(el.value) - min) / (max - min)) * 100 : 0}%`);
    },
    fehler: fehlerZeigen,
  });
})();
