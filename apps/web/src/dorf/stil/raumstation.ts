import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { DekoArt } from '@dorf/shared';
import { Bausatz, giebel, glas, halbkugel, ikosaeder, kasten, kegel, kugel, quader, scheibe, torus, zylinder, type TeilOpt } from '../bausatz';
import { BODEN, FELD, PLATZ, schachfigur } from '../modelle';
import type { Bauer, DekoBauer, DorfStil, FigurTeil, FigurTeile, GebaeudeArt, Kostuem, Umland, UmlandKontext } from './typ';
import { beweglich, drehend, fahrzeugAus, fenster, flamme, grundplatte, himmelskoerper, kleintier, kreisend, kuppel, pendelnd, pendler, pulsierend, ringsum, schild, turmUhr, umlandAus, wippend } from './teile';

/**
 * E270 – Raumstation: das Dorf ist ein Deck im All. Module, Kuppeln und Röhren mit weißen Hüllen, farbigen Bändern und
 * Warnstreifen; das Rathaus ist die Kommandozentrale, der Kirchturm ein Kommunikationsturm mit Radar, der Hafen ein Raumdock.
 * Der Bürgermeister ist der Kommandant, die Agenten sind Astronauten im Raumanzug, auf den Deckbahnen fahren Rover,
 * Lastenschweber und Transportroboter. Rundherum: Reling mit Schleusentoren, Solarsegel, ein drehender Andockring, ein
 * angedocktes Shuttle – und am Himmel die Erde.
 */

const F = {
  huelle: '#eef1f5', // weiße Hülle
  huelle2: '#d2d9e1', // Spanten, zweite Hüllenfarbe
  panel: '#aeb8c4', // Paneele, Verkleidungen
  stahl: '#98a2ae', // immer metallisch (st)
  dunkel: '#586270', // Sockel, Rahmen, Dichtungen
  tief: '#262d38', // Anzeigen, Reifen, Schwarz der Warnstreifen
  deck: '#7d8896',
  deckHell: '#94a0ad',
  deck2: '#6a7583',
  orange: '#f08a2c', // Akzent 1
  blau: '#2f6fd0', // Akzent 2
  tuerkis: '#2fa7a0',
  gelb: '#f2c230', // Warnstreifen, Post
  rot: '#d8433a',
  gold: '#d9a441', // Goldfolie – immer metallisch (go)
  solar: '#1c3c86', // Solarzellen – immer glänzend (so)
  gruen: '#4cae5a', // Hydrokultur – immer flach (gr)
  gruen2: '#2f8a4a',
  wasser: '#39b9dc', // Wasser/Kühlmittel – glänzend (ws)
  cyan: '#62e4f2', // Leuchtstreifen (cy)
  warm: '#ffd38a', // Lampen (wm)
  alarm: '#ff5a4a', // Positionslichter (al)
  kurs: '#5dfc8a', // grüne Anzeigen (ku)
};
const PI = Math.PI;
const PI2 = Math.PI * 2;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
type Geo = THREE.BufferGeometry;

// ---- Materialien: immer über diese Kürzel, damit je Farbe nur EIN Material entsteht ---------------------------------
const st = (b: Bausatz, g: Geo, x: number, y: number, z: number, o: TeilOpt = {}) => b.teil(g, F.stahl, x, y, z, { ...o, metall: true });
const go = (b: Bausatz, g: Geo, x: number, y: number, z: number, o: TeilOpt = {}) => b.teil(g, F.gold, x, y, z, { ...o, metall: true });
const so = (b: Bausatz, g: Geo, x: number, y: number, z: number, o: TeilOpt = {}) => b.teil(g, F.solar, x, y, z, { ...o, glanz: true });
const ws = (b: Bausatz, g: Geo, x: number, y: number, z: number, o: TeilOpt = {}) => b.teil(g, F.wasser, x, y, z, { ...o, glanz: true, keinSchatten: true });
const gr = (b: Bausatz, g: Geo, x: number, y: number, z: number, o: TeilOpt = {}) => b.teil(g, F.gruen, x, y, z, { ...o, flach: true });
const gd = (b: Bausatz, g: Geo, x: number, y: number, z: number, o: TeilOpt = {}) => b.teil(g, F.gruen2, x, y, z, { ...o, flach: true });
const cy = (b: Bausatz, g: Geo, x: number, y: number, z: number, o: TeilOpt = {}) => b.teil(g, F.cyan, x, y, z, { ...o, leuchten: F.cyan, keinSchatten: true });
const wm = (b: Bausatz, g: Geo, x: number, y: number, z: number, o: TeilOpt = {}) => b.teil(g, F.warm, x, y, z, { ...o, leuchten: F.warm, keinSchatten: true });
const al = (b: Bausatz, g: Geo, x: number, y: number, z: number, o: TeilOpt = {}) => b.teil(g, F.alarm, x, y, z, { ...o, leuchten: F.alarm, keinSchatten: true });
const ku = (b: Bausatz, g: Geo, x: number, y: number, z: number, o: TeilOpt = {}) => b.teil(g, F.kurs, x, y, z, { ...o, leuchten: F.kurs, keinSchatten: true });
/** durchsichtige Röhre/Kuppel */
const gl = (b: Bausatz, g: Geo, x: number, y: number, z: number, o: TeilOpt = {}) => b.teil(g, '#cfeaf5', x, y, z, { ...o, glanz: true, transparent: 0.32, keinSchatten: true });

// ---- Bausteine der Station ----------------------------------------------------------------------------------------

/** Grundstück: Deckplatten mit Fugen und gelben Eckmarken */
function deck(b: Bausatz, flaeche = F.deckHell, platten = 6) {
  grundplatte(b, { rand: F.deck, flaeche, kante: F.dunkel, fugen: F.deck2, platten });
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      b.teil(quader(0.34, 0.006, 0.05), F.gelb, sx * 1.88, BODEN + 0.014, sz * 2.05, { keinSchatten: true });
      b.teil(quader(0.05, 0.006, 0.34), F.gelb, sx * 2.05, BODEN + 0.014, sz * 1.88, { keinSchatten: true });
    }
}
/** Laufsteg vom Gehsteig zur Schleuse: dunkle Bahn mit Leuchtkanten */
function steg(b: Bausatz, z0: number, x = 0, breite = 0.7) {
  const z1 = PLATZ / 2 - 0.3;
  if (z1 <= z0) return;
  const l = z1 - z0;
  b.teil(quader(breite, 0.012, l), F.deck2, x, BODEN + 0.014, (z0 + z1) / 2, { keinSchatten: true });
  for (const s of [-1, 1]) cy(b, quader(0.03, 0.008, l), x + s * (breite / 2 + 0.03), BODEN + 0.016, (z0 + z1) / 2);
  const n = Math.max(1, Math.round(l / 0.4));
  for (let i = 0; i < n; i++) b.teil(quader(breite - 0.16, 0.004, 0.03), F.deck, x, BODEN + 0.022, z0 + ((i + 0.5) * l) / n, { keinSchatten: true });
}
/** Stab zwischen zwei Punkten (Streben, Seile, Leitungen) */
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _y = new THREE.Vector3(0, 1, 0);
const _d = new THREE.Vector3();
function stab(b: Bausatz, p: [number, number, number], q: [number, number, number], r: number, farbe: string, o: TeilOpt = {}, seg = 5) {
  _d.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
  const l = Math.round(_d.length() * 50) / 50;
  if (l < 0.02) return;
  _q.setFromUnitVectors(_y, _d.normalize());
  _e.setFromQuaternion(_q, 'XYZ');
  b.teil(zylinder(r, r, l, seg), farbe, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, { ...o, rx: _e.x, ry: _e.y, rz: _e.z });
}
const stange = (b: Bausatz, p: [number, number, number], q: [number, number, number], r = 0.018) => stab(b, p, q, r, F.stahl, { metall: true });

/** Liegendes Röhrenmodul (Achse x oder z), Mitte (x, y, z), mit Ringspanten und gewölbten Enden */
function roehre(b: Bausatz, x: number, y: number, z: number, r: number, lang: number, achse: 'x' | 'z', farbe: string, o: { spant?: string; kappe?: string | false; n?: number } = {}) {
  const rot: TeilOpt = achse === 'x' ? { rz: PI / 2 } : { rx: PI / 2 };
  b.teil(zylinder(r, r, lang, 16), farbe, x, y, z, rot);
  const n = o.n ?? Math.max(2, Math.round(lang / 0.7) + 1);
  for (let i = 0; i < n; i++) {
    const t = -lang / 2 + 0.07 + (i * (lang - 0.14)) / (n - 1);
    b.teil(zylinder(r * 1.035, r * 1.035, 0.07, 16), o.spant ?? F.huelle2, achse === 'x' ? x + t : x, y, achse === 'x' ? z : z + t, rot);
  }
  if (o.kappe !== false)
    for (const s of [-1, 1]) b.teil(kugel(r * 0.985, 16, 8), o.kappe ?? farbe, achse === 'x' ? x + (s * lang) / 2 : x, y, achse === 'x' ? z : z + (s * lang) / 2, achse === 'x' ? { sx: 0.32 } : { sz: 0.32 });
}
/** Bullauge */
const auge = (b: Bausatz, x: number, y: number, z: number, ry: number, d = 0.32) => fenster(b, x, y, z, ry, { rund: true, w: d, rahmen: F.dunkel });
/** eckiges Fenster mit dunklem Rahmen */
const luke = (b: Bausatz, x: number, y: number, z: number, ry: number, w = 0.4, h = 0.5) => fenster(b, x, y, z, ry, { w, h, rahmen: F.dunkel });

/** Luftschleuse: runder Rahmen, zweiflügeliges Schott mit Warnstreifen, Statuslicht, Bedienfeld, kleine Rampe. Blick +z */
function schleuse(b: Bausatz, x: number, z: number, ry = 0, o: { y0?: number; farbe?: string; w?: number; h?: number; rampe?: boolean } = {}) {
  const w = o.w ?? 0.6;
  const h = o.h ?? 0.92;
  b.mit(x, o.y0 ?? BODEN, z, ry, () => {
    b.teil(kasten(w + 0.28, h + 0.18, 0.14, 0.1), F.dunkel, 0, (h + 0.14) / 2, 0);
    b.teil(kasten(w + 0.1, h + 0.05, 0.1, 0.07), F.huelle2, 0, h / 2 + 0.01, 0.04);
    for (const s of [-1, 1]) {
      b.teil(kasten(w / 2 - 0.012, h - 0.06, 0.06, 0.03), o.farbe ?? F.huelle, s * (w / 4 + 0.004), h / 2, 0.08);
      b.teil(kasten(0.13, 0.2, 0.02, 0.04), glas(), s * (w / 4), h * 0.68, 0.112);
    }
    b.teil(quader(0.02, h - 0.06, 0.02), F.tief, 0, h / 2, 0.112);
    for (let i = 0; i < 6; i++) b.teil(quader((w - 0.04) / 6, 0.07, 0.012), i % 2 ? F.gelb : F.tief, -w / 2 + 0.02 + ((i + 0.5) * (w - 0.04)) / 6, 0.11, 0.115, { keinSchatten: true });
    cy(b, kasten(0.2, 0.04, 0.03, 0.01), 0, h + 0.075, 0.07);
    b.teil(kasten(0.1, 0.18, 0.04, 0.012), F.tief, w / 2 + 0.22, h * 0.56, 0.03);
    cy(b, quader(0.06, 0.05, 0.01), w / 2 + 0.22, h * 0.6, 0.053);
    al(b, quader(0.03, 0.03, 0.01), w / 2 + 0.22, h * 0.49, 0.053);
    if (o.rampe !== false) {
      b.teil(kasten(w + 0.3, 0.04, 0.3, 0.012), F.panel, 0, 0.018, 0.2);
      for (const s of [-1, 1]) b.teil(quader(0.03, 0.008, 0.3), F.gelb, s * (w / 2 + 0.1), 0.04, 0.2, { keinSchatten: true });
    }
  });
}

/** Solarpaneel: Mitte (x, y, z), Breite w (entlang x), Tiefe d, um die x-Achse um `neig` gekippt (0 = liegt flach) */
function solar(b: Bausatz, x: number, y: number, z: number, w: number, d: number, neig = 0, ry = 0) {
  b.mit(x, y, z, ry, () => {
    const p = (v: number, hoch: number): [number, number] => [v * Math.sin(neig) + hoch * Math.cos(neig), v * Math.cos(neig) - hoch * Math.sin(neig)];
    b.teil(kasten(w, 0.035, d, 0.01), F.huelle2, 0, 0, 0, { rx: -neig });
    const [hy, hz] = p(0, 0.02);
    so(b, quader(w - 0.06, 0.012, d - 0.06), 0, hy, hz, { rx: -neig });
    const nx = Math.max(1, Math.round(w / 0.3));
    const [ly, lz] = p(0, 0.029);
    for (let i = 1; i < nx; i++) b.teil(quader(0.014, 0.006, d - 0.06), F.huelle2, -w / 2 + (i * w) / nx, ly, lz, { rx: -neig, keinSchatten: true });
    const nd = Math.max(1, Math.round(d / 0.3));
    for (let i = 1; i < nd; i++) {
      const [yy, zz] = p(-d / 2 + (i * d) / nd, 0.029);
      b.teil(quader(w - 0.06, 0.006, 0.014), F.huelle2, 0, yy, zz, { rx: -neig, keinSchatten: true });
    }
  });
}
/** Solarpaneel auf einem Mast, das langsam der Sonne folgt (2 Farben) */
function sonnenfolger(b: Bausatz, x: number, y: number, z: number, w: number, d: number, ry = 0, neig = -0.55, mast = 0.3) {
  st(b, zylinder(0.03, 0.04, mast, 6), x, y + mast / 2, z);
  b.lebendig(x, y + mast + 0.02, z, (u) => solar(u, 0, 0, 0, w, d, neig), (obj, t) => void (obj.rotation.y = Math.sin(t * 0.22) * 0.45), ry);
}
/** Antennenmast mit Querstäben und rotem Positionslicht */
function antenne(b: Bausatz, x: number, y: number, z: number, h: number, licht = true) {
  st(b, zylinder(0.014, 0.024, h, 5), x, y + h / 2, z);
  for (const [t, l] of [[0.5, 0.26], [0.68, 0.18], [0.84, 0.11]] as const) st(b, quader(l, 0.014, 0.014), x, y + h * t, z);
  if (licht) al(b, kugel(0.035, 6, 5), x, y + h + 0.02, z);
}
/** Parabolschüssel auf kurzem Fuß (Gelenk bei x/y/z), um `neig` nach vorn (+z) gekippt */
function schuessel(b: Bausatz, x: number, y: number, z: number, r: number, neig = 0.6, ry = 0, farbe = F.huelle) {
  b.mit(x, y, z, ry, () => {
    const a = (t: number): [number, number, number] => [0, t * Math.cos(neig), t * Math.sin(neig)];
    st(b, zylinder(r * 0.08, r * 0.11, r * 0.5, 6), 0, -r * 0.25, 0);
    b.teil(zylinder(r, r * 0.2, r * 0.36, 14), farbe, ...a(r * 0.18), { rx: neig });
    b.teil(zylinder(r * 0.88, r * 0.88, 0.012, 14), F.huelle2, ...a(r * 0.368), { rx: neig, keinSchatten: true });
    st(b, zylinder(0.012, 0.012, r * 0.7, 4), ...a(r * 0.7), { rx: neig });
    b.teil(kugel(r * 0.1, 6, 5), F.orange, ...a(r * 1.06));
  });
}
/** Drehender Radarbalken (3 Farben) – Fuß bei (x, y, z) */
function radar(b: Bausatz, x: number, y: number, z: number, s = 1, tempo = 0.9) {
  st(b, zylinder(0.05 * s, 0.07 * s, 0.28 * s, 6), x, y + 0.14 * s, z);
  drehend(
    b,
    x,
    y + 0.28 * s,
    z,
    (u) => {
      u.teil(zylinder(0.07 * s, 0.07 * s, 0.1 * s, 8), F.dunkel, 0, 0.05 * s, 0);
      u.teil(kasten(0.95 * s, 0.3 * s, 0.07 * s, 0.03), F.huelle, 0, 0.25 * s, 0, { rx: -0.22 });
      u.teil(quader(0.9 * s, 0.03 * s, 0.02), F.orange, 0, 0.36 * s, 0.045 * s);
      u.teil(quader(0.9 * s, 0.03 * s, 0.02), F.orange, 0, 0.15 * s, 0.085 * s);
      u.teil(quader(0.03 * s, 0.03 * s, 0.3 * s), F.dunkel, 0, 0.25 * s, 0.17 * s);
    },
    { achse: 'y', tempo },
  );
}
/** Stehender Tank mit Bändern und Ventil */
function tank(b: Bausatz, x: number, y: number, z: number, r: number, h: number, farbe: string) {
  b.teil(zylinder(r, r, h, 12), farbe, x, y + r * 0.5 + h / 2, z);
  for (const s of [0, 1]) b.teil(kugel(r, 12, 8), farbe, x, y + r * 0.5 + s * h, z, { sy: 0.5 });
  for (const t of [0.25, 0.75]) b.teil(zylinder(r * 1.03, r * 1.03, 0.04, 12), F.dunkel, x, y + r * 0.5 + h * t, z);
  st(b, zylinder(r * 0.16, r * 0.16, 0.1, 6), x, y + r + h + 0.03, z);
  b.teil(zylinder(r * 0.8, r * 0.9, 0.06, 10), F.dunkel, x, y + 0.03, z);
}
/** Gasflasche / Kanister */
function kanister(b: Bausatz, x: number, y: number, z: number, farbe: string, s = 1) {
  b.teil(zylinder(0.09 * s, 0.09 * s, 0.34 * s, 8), farbe, x, y + 0.17 * s, z);
  b.teil(kugel(0.09 * s, 8, 6), farbe, x, y + 0.34 * s, z, { sy: 0.6 });
  st(b, zylinder(0.03 * s, 0.03 * s, 0.08 * s, 6), x, y + 0.42 * s, z);
  b.teil(zylinder(0.093 * s, 0.093 * s, 0.03 * s, 8), F.huelle, x, y + 0.2 * s, z);
}
/** Frachtkiste mit Eckbeschlägen und Etikett */
function fracht(b: Bausatz, x: number, y: number, z: number, farbe: string, s = 1, ry = 0.2) {
  b.mit(x, y, z, ry, () => {
    b.teil(kasten(0.34, 0.28, 0.34, 0.03), farbe, 0, 0.14, 0);
    for (const sx of [-1, 1]) b.teil(quader(0.03, 0.285, 0.35), F.dunkel, sx * 0.13, 0.14, 0, { keinSchatten: true });
    b.teil(quader(0.12, 0.08, 0.01), F.huelle, 0, 0.16, 0.172, { keinSchatten: true });
  }, s);
}
/** Warnband: gelb-schwarze Streifen entlang lokal x */
function warnband(b: Bausatz, x: number, y: number, z: number, lang: number, ry = 0, hoch = 0.07, tief = 0.014) {
  const n = Math.max(2, Math.round(lang / 0.13));
  b.mit(x, y, z, ry, () => {
    for (let i = 0; i < n; i++) b.teil(quader(lang / n, hoch, tief), i % 2 ? F.gelb : F.tief, -lang / 2 + ((i + 0.5) * lang) / n, 0, 0, { keinSchatten: true });
  });
}
/** Blinkendes Positionslicht (ein bewegliches Teil, eine Farbe) */
function blinker(b: Bausatz, x: number, y: number, z: number, art: 'rot' | 'cyan' | 'warm' = 'rot', s = 1, tempo = 3) {
  pulsierend(b, x, y, z, (u) => (art === 'rot' ? al : art === 'cyan' ? cy : wm)(u, kugel(0.05 * s, 8, 6), 0, 0, 0), { von: 0.3, bis: 1.3, tempo });
}
/** Decklampe: Mast, Leuchtkopf, Lichtschein */
function leuchte(b: Bausatz, x: number, z: number, h = 1.1, y0 = BODEN) {
  b.teil(zylinder(0.06, 0.08, 0.08, 8), F.dunkel, x, y0 + 0.04, z);
  st(b, zylinder(0.022, 0.028, h, 6), x, y0 + h / 2, z);
  b.teil(zylinder(0.09, 0.05, 0.05, 8), F.huelle, x, y0 + h + 0.065, z);
  wm(b, zylinder(0.06, 0.06, 0.05, 8), x, y0 + h + 0.015, z);
  b.licht(x, y0 + h, z, 1.7);
}
/** Anzeige: dunkle Tafel mit heller Schrift */
const anzeige = (b: Bausatz, text: string, x: number, y: number, z: number, ry: number, w: number, h: number, schrift = '#8fefff') =>
  schild(b, text, x, y, z, ry, w, h, { grund: F.tief, schrift, rahmen: F.dunkel });
/** Pflanzkübel mit Hydrokultur (baum = Bäumchen) */
function pflanze(b: Bausatz, x: number, y: number, z: number, s = 1, baum = false) {
  b.mit(x, y, z, 0, () => {
    b.teil(zylinder(0.17, 0.13, 0.22, 8), F.huelle2, 0, 0.11, 0);
    cy(b, zylinder(0.176, 0.176, 0.02, 8), 0, 0.16, 0);
    if (baum) {
      b.teil(zylinder(0.03, 0.04, 0.42, 5), F.dunkel, 0, 0.42, 0);
      gr(b, ikosaeder(0.27, 1), 0, 0.8, 0);
      gd(b, ikosaeder(0.18, 1), 0.15, 0.64, 0.08);
      gd(b, ikosaeder(0.15, 1), -0.13, 0.68, -0.06);
    } else {
      gr(b, ikosaeder(0.2, 1), 0, 0.33, 0);
      gd(b, ikosaeder(0.13, 1), 0.1, 0.4, 0.06);
    }
  }, s);
}
/** Sitzbank: weiße Schale, orange Polster */
function sitzbank(b: Bausatz, x: number, z: number, ry = 0, y0 = BODEN) {
  b.mit(x, y0, z, ry, () => {
    b.teil(kasten(0.8, 0.07, 0.28, 0.03), F.huelle, 0, 0.26, 0);
    b.teil(kasten(0.74, 0.04, 0.22, 0.02), F.orange, 0, 0.31, 0);
    b.teil(kasten(0.8, 0.26, 0.05, 0.02), F.huelle, 0, 0.42, -0.13, { rx: -0.15 });
    for (const s of [-1, 1]) st(b, quader(0.04, 0.24, 0.22), s * 0.3, 0.12, 0);
  });
}
/** Holo-Sockel: darauf schwebt und dreht sich fn (eine Farbe wäre ideal) */
function holo(b: Bausatz, x: number, y: number, z: number, fn: (u: Bausatz) => void, hoch = 0.5, dreh = 0.6) {
  b.teil(zylinder(0.15, 0.2, 0.12, 10), F.dunkel, x, y + 0.06, z);
  cy(b, zylinder(0.12, 0.12, 0.02, 10), x, y + 0.125, z);
  wippend(b, x, y + hoch, z, fn, { hub: 0.04, dreh, tempo: 1.4 });
}
/** kleine Flugdrohne, Nase +x (dunkel + Leuchtauge + optionale Last) */
function drohne(u: Bausatz, last?: string) {
  u.teil(kasten(0.24, 0.07, 0.18, 0.03), F.dunkel, 0, 0, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) u.teil(zylinder(0.085, 0.085, 0.012, 8), F.dunkel, sx * 0.14, 0.05, sz * 0.13);
  cy(u, kugel(0.03, 6, 5), 0.12, 0, 0);
  if (last) u.teil(kasten(0.15, 0.11, 0.15, 0.02), last, 0, -0.1, 0);
}
/** Lüftungsschlot (Austritt für Dampf) – gibt den Austrittspunkt zurück */
function schlot(b: Bausatz, x: number, y: number, z: number, h = 0.45, r = 0.13) {
  b.teil(zylinder(r, r * 1.15, h, 10), F.panel, x, y + h / 2, z);
  b.teil(zylinder(r * 1.2, r * 1.2, 0.06, 10), F.dunkel, x, y + h, z);
  b.teil(zylinder(r * 0.8, r * 0.8, 0.02, 10), F.tief, x, y + h + 0.035, z, { keinSchatten: true });
  return V(x, y + h + 0.12, z);
}

// ---- Gebäude --------------------------------------------------------------------------------------------

/** Rathaus = Kommandozentrale: Trommel mit Bullaugen, Brückendeck mit Fensterband, blaue Kuppel, Radar */
const rathaus: Bauer = (b) => {
  deck(b);
  steg(b, 1.62, 0, 0.9);
  const y0 = BODEN;
  const mz = -0.4;
  b.teil(zylinder(1.72, 1.82, 0.26, 24), F.dunkel, 0, y0 + 0.13, mz);
  b.teil(zylinder(1.58, 1.58, 1.55, 24), F.huelle, 0, y0 + 1.03, mz);
  b.teil(zylinder(1.61, 1.61, 0.07, 24), F.huelle2, 0, y0 + 0.44, mz);
  b.teil(zylinder(1.6, 1.6, 0.16, 24), F.blau, 0, y0 + 1.6, mz);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * PI2 + PI2 / 24;
    if (Math.abs(Math.sin(a)) < 0.45 && Math.cos(a) > 0) continue; // vorn sitzt der Vorbau
    auge(b, Math.sin(a) * 1.58, y0 + 1.02, mz + Math.cos(a) * 1.58, a, 0.34);
  }
  // Brückendeck mit Fensterband
  b.teil(zylinder(1.82, 1.58, 0.24, 24), F.huelle2, 0, y0 + 1.93, mz);
  b.teil(zylinder(1.82, 1.82, 0.56, 24), F.huelle, 0, y0 + 2.33, mz);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * PI2;
    luke(b, Math.sin(a) * 1.82, y0 + 2.33, mz + Math.cos(a) * 1.82, a, 0.46, 0.28);
  }
  b.teil(zylinder(1.88, 1.88, 0.08, 24), F.orange, 0, y0 + 2.65, mz);
  // Kuppel mit Rippen und Laterne
  kuppel(b, 0, y0 + 2.69, mz, 1.74, F.blau, { sy: 0.6 });
  for (let i = 0; i < 4; i++) b.teil(torus(1.75, 0.028), F.huelle, 0, y0 + 2.69, mz, { ry: (i * PI) / 4, sy: 0.6 });
  b.teil(zylinder(0.42, 0.5, 0.3, 12), F.huelle, 0, y0 + 3.82, mz);
  for (let i = 0; i < 6; i++) luke(b, Math.sin((i * PI) / 3) * 0.455, y0 + 3.84, mz + Math.cos((i * PI) / 3) * 0.455, (i * PI) / 3, 0.2, 0.13);
  b.teil(zylinder(0.5, 0.44, 0.07, 12), F.orange, 0, y0 + 4.0, mz);
  radar(b, 0, y0 + 4.03, mz, 1.0);
  antenne(b, -0.95, y0 + 3.45, mz - 0.6, 1.3, false);
  blinker(b, -0.95, y0 + 4.8, mz - 0.6);
  // Vorbau mit Schleuse
  b.teil(kasten(1.36, 1.5, 0.7, 0.14), F.huelle, 0, y0 + 0.75, 1.22);
  b.teil(kasten(1.44, 0.1, 0.78, 0.04), F.orange, 0, y0 + 1.5, 1.22);
  schleuse(b, 0, 1.57, 0, { w: 0.66 });
  anzeige(b, 'KOMMANDO', 0, y0 + 1.27, 1.585, 0, 0.95, 0.17);
  for (const s of [-1, 1]) {
    warnband(b, s * 0.69, y0 + 0.5, 1.22, 0.6, PI / 2, 0.08);
    leuchte(b, s * 1.05, 1.6, 1.0);
  }
  // Seitenmodule: links Schüssel, rechts Tank und Sonnenfolger
  for (const s of [-1, 1]) {
    roehre(b, s * 1.95, y0 + 0.62, mz, 0.5, 0.8, 'x', F.huelle2, { spant: F.panel, n: 2 });
    auge(b, s * 1.95, y0 + 0.72, mz + 0.49, 0, 0.28);
    b.teil(kasten(0.7, 0.14, 0.9, 0.04), F.dunkel, s * 1.95, y0 + 0.07, mz);
  }
  schuessel(b, -1.95, y0 + 1.42, mz, 0.38, 0.55, -0.7);
  sonnenfolger(b, 1.95, y0 + 1.1, mz + 0.1, 0.8, 0.5, 0.6);
  const dampf = schlot(b, 1.75, y0 + 1.05, mz - 0.75, 0.6, 0.11);
  // Holo-Modell der Station
  holo(b, -1.85, y0, 1.45, (u) => {
    cy(u, torus(0.2, 0.022), 0, 0, 0, { rx: PI / 2 });
    cy(u, kugel(0.07, 8, 6), 0, 0, 0);
    for (let i = 0; i < 3; i++) cy(u, quader(0.4, 0.012, 0.012), 0, 0, 0, { ry: (i * PI) / 3 });
  });
  pflanze(b, 1.95, y0, 1.25, 1.0, true);
  return { rauch: [dampf], hoehe: 5.3, anker: { fahne: [2.15, BODEN, 2.05] } };
};

/** Uni = Akademie: Hörsaal mit Tonnendach, Sternwarte mit Teleskop, Planetenmodell im Hof */
const uni: Bauer = (b) => {
  deck(b);
  steg(b, 0.2, -0.75, 0.8);
  const y0 = BODEN;
  const hx = -0.65;
  const hz = -0.75;
  b.teil(kasten(2.96, 0.2, 1.76, 0.06), F.dunkel, hx, y0 + 0.1, hz);
  b.teil(kasten(2.9, 1.45, 1.7, 0.2), F.huelle, hx, y0 + 0.725, hz);
  b.teil(kasten(2.94, 0.12, 1.74, 0.05), F.tuerkis, hx, y0 + 1.22, hz);
  b.teil(zylinder(0.86, 0.86, 2.8, 18), F.tuerkis, hx, y0 + 1.42, hz, { rz: PI / 2, sx: 0.62, name: 'dach' });
  for (const s of [-1, 1]) b.teil(kugel(0.84, 14, 8), F.huelle2, hx + s * 1.4, y0 + 1.42, hz, { sx: 0.12, sy: 0.62 });
  for (let i = 0; i < 4; i++) b.teil(zylinder(0.875, 0.875, 0.05, 18), F.huelle, hx - 1.05 + i * 0.7, y0 + 1.42, hz, { rz: PI / 2, sx: 0.62 });
  const fz = hz + 0.85;
  schleuse(b, -0.75, fz, 0);
  anzeige(b, 'AKADEMIE', -0.75, y0 + 1.23, fz + 0.03, 0, 0.95, 0.16);
  for (const fx of [-1.75, 0.05, 0.5]) fenster(b, fx, y0 + 0.74, fz, 0, { w: 0.3, h: 0.62, rahmen: F.dunkel, bank: true });
  for (const fx of [-1.6, -0.9, -0.2]) luke(b, fx, y0 + 0.78, hz - 0.85, PI, 0.34, 0.5);
  auge(b, hx - 1.45, y0 + 0.8, hz, -PI / 2, 0.4);
  antenne(b, -1.8, y0 + 1.92, hz - 0.3, 0.9);
  const dampf = schlot(b, -0.2, y0 + 1.9, hz - 0.35, 0.3, 0.1);
  // Sternwarte
  const ox = 1.5;
  const oz = -0.95;
  b.teil(zylinder(1.0, 1.04, 0.14, 16), F.dunkel, ox, y0 + 0.07, oz);
  b.teil(zylinder(0.9, 0.96, 2.2, 16), F.huelle, ox, y0 + 1.1, oz);
  b.teil(zylinder(0.93, 0.94, 0.1, 16), F.orange, ox, y0 + 1.7, oz);
  b.teil(zylinder(1.02, 0.9, 0.16, 16), F.huelle2, ox, y0 + 2.26, oz);
  kuppel(b, ox, y0 + 2.34, oz, 0.98, F.tuerkis);
  const phi = 0.55;
  b.teil(torus(0.985, 0.07), F.tief, ox, y0 + 2.34, oz, { ry: phi - PI / 2 });
  pendelnd(
    b,
    ox,
    y0 + 2.55,
    oz,
    (u) => {
      const e = 0.75;
      const a = (t: number): [number, number, number] => [0, t * Math.sin(e), t * Math.cos(e)];
      u.teil(zylinder(0.16, 0.19, 1.25, 10), F.huelle, ...a(0.5), { rx: PI / 2 - e });
      u.teil(zylinder(0.2, 0.2, 0.1, 10), F.orange, ...a(1.12), { rx: PI / 2 - e });
      u.teil(zylinder(0.08, 0.08, 0.5, 8), F.orange, 0.2, a(0.45)[1], a(0.45)[2], { rx: PI / 2 - e });
    },
    { achse: 'y', winkel: 0.3, tempo: 0.22, ry: phi },
  );
  for (const [a, yy] of [[0.2, 1.15], [-0.75, 0.85], [-0.75, 1.95], [1.2, 1.3]] as const) auge(b, ox + Math.sin(a) * 0.93, y0 + yy, oz + Math.cos(a) * 0.93, a, 0.3);
  // Planetenmodell im Hof
  const cx = 0.65;
  const cz = 1.1;
  b.teil(zylinder(0.3, 0.36, 0.14, 12), F.dunkel, cx, y0 + 0.07, cz);
  cy(b, zylinder(0.31, 0.31, 0.02, 12), cx, y0 + 0.1, cz);
  st(b, zylinder(0.025, 0.03, 0.55, 6), cx, y0 + 0.4, cz);
  pulsierend(b, cx, y0 + 0.75, cz, (u) => wm(u, kugel(0.13, 10, 8), 0, 0, 0), { von: 0.92, bis: 1.08, tempo: 1.6 });
  b.licht(cx, y0 + 0.75, cz, 1.5);
  drehend(b, cx, y0 + 0.75, cz, (u) => {
    st(u, torus(0.34, 0.008), 0, 0, 0, { rx: PI / 2 });
    u.teil(kugel(0.06, 8, 6), F.blau, 0.34, 0, 0);
  }, { achse: 'y', tempo: 0.9 });
  drehend(b, cx, y0 + 0.75, cz, (u) => {
    st(u, torus(0.52, 0.008), 0, 0, 0, { rx: PI / 2 });
    u.teil(kugel(0.085, 8, 6), F.orange, -0.52, 0, 0);
    st(u, torus(0.13, 0.012), -0.52, 0, 0, { rx: PI / 2 + 0.35 });
  }, { achse: 'y', tempo: 0.4 });
  // Lehrtafel und Lernbank
  b.mit(-2.0, y0, 1.25, 0.6, () => {
    for (const s of [-1, 1]) st(b, zylinder(0.02, 0.02, 0.9, 5), s * 0.3, 0.45, 0);
    anzeige(b, 'E = mc²', 0, 0.78, 0.02, 0, 0.7, 0.36, '#ffffff');
  });
  sitzbank(b, 1.9, 0.75, -PI / 2);
  for (let i = 0; i < 3; i++) b.teil(kasten(0.2, 0.05, 0.15, 0.01), [F.rot, F.blau, F.gelb][i]!, 1.62, y0 + 0.03 + i * 0.05, 1.3, { ry: i * 0.4 });
  return { rauch: [dampf], hoehe: 4.3 };
};

/** Bibliothek = Datenarchiv: runder Turm mit offener Bücherwand, goldenem Kegeldach und Lesesaal */
const bibliothek: Bauer = (b) => {
  deck(b);
  steg(b, 0.62, 1.25, 0.75);
  const y0 = BODEN;
  const tx = -0.7;
  const tz = -0.55;
  const r = 1.15;
  b.teil(zylinder(r + 0.1, r + 0.18, 0.22, 20), F.dunkel, tx, y0 + 0.11, tz);
  b.teil(zylinder(r, r, 3.1, 20), F.huelle, tx, y0 + 1.77, tz);
  for (const yy of [0.5, 3.0]) b.teil(zylinder(r + 0.025, r + 0.025, 0.07, 20), F.huelle2, tx, y0 + yy, tz);
  cy(b, zylinder(r + 0.015, r + 0.015, 0.035, 20), tx, y0 + 3.15, tz);
  b.teil(zylinder(r + 0.14, r, 0.14, 20), F.huelle2, tx, y0 + 3.39, tz);
  go(b, zylinder(0.3, r + 0.16, 0.85, 20), tx, y0 + 3.885, tz, { name: 'dach' });
  b.teil(zylinder(0.3, 0.32, 0.14, 12), F.huelle, tx, y0 + 4.38, tz);
  antenne(b, tx, y0 + 4.45, tz, 0.75);
  // Bücherwand
  const fz = tz + r + 0.08;
  b.teil(kasten(1.16, 2.5, 0.3, 0.05), F.dunkel, tx, y0 + 1.62, fz - 0.14);
  const BUCH = [F.orange, F.blau, F.rot, F.gelb, F.tuerkis, F.huelle2];
  for (let rr = 0; rr < 5; rr++) {
    const yy = y0 + 0.56 + rr * 0.44;
    b.teil(quader(1.04, 0.03, 0.12), F.huelle2, tx, yy, fz + 0.03);
    for (let i = 0; i < 9; i++) {
      if ((i + rr * 2) % 7 === 6) continue;
      const hh = 0.24 + ((i * 7 + rr * 3) % 5) * 0.025;
      b.teil(quader(0.085, hh, 0.09), BUCH[(i + rr * 2) % 6]!, tx - 0.44 + i * 0.11, yy + 0.015 + hh / 2, fz + 0.03, (i + rr) % 6 === 4 ? { rz: 0.16 } : {});
    }
  }
  wm(b, quader(1.0, 0.03, 0.04), tx, y0 + 2.8, fz + 0.03);
  b.licht(tx, y0 + 2.7, fz + 0.2, 2.0);
  anzeige(b, 'ARCHIV', tx, y0 + 3.02, fz + 0.03, 0, 0.8, 0.17);
  for (const a of [-1.05, 1.05]) for (const yy of [1.1, 2.2]) fenster(b, tx + Math.sin(a) * r, y0 + yy, tz + Math.cos(a) * r, a, { w: 0.24, h: 0.6, rahmen: F.dunkel });
  for (const a of [-2.0, 2.0, PI]) auge(b, tx + Math.sin(a) * r, y0 + 1.7, tz + Math.cos(a) * r, a, 0.34);
  // Lesekopf fährt um den Turm
  drehend(b, tx, y0 + 0.92, tz, (u) => {
    st(u, torus(r + 0.07, 0.014), 0, 0, 0, { rx: PI / 2 });
    u.teil(kasten(0.2, 0.16, 0.14, 0.03), F.orange, 0, 0, r + 0.1);
    cy(u, quader(0.12, 0.04, 0.02), 0, 0.02, r + 0.175);
  }, { achse: 'y', tempo: 0.35 });
  // Lesesaal
  const ax = 1.3;
  const az = -0.35;
  b.teil(kasten(1.78, 0.16, 1.98, 0.05), F.dunkel, ax, y0 + 0.08, az);
  b.teil(kasten(1.7, 1.15, 1.9, 0.18), F.huelle, ax, y0 + 0.6, az);
  b.teil(kasten(1.74, 0.1, 1.94, 0.04), F.blau, ax, y0 + 0.98, az);
  schleuse(b, ax - 0.1, az + 0.95, 0, { h: 0.84 });
  luke(b, ax + 0.86, y0 + 0.62, az, PI / 2, 1.0, 0.42);
  luke(b, ax, y0 + 0.62, az - 0.96, PI, 0.9, 0.42);
  // Dachgarten
  b.teil(kasten(1.6, 0.06, 1.8, 0.02), F.panel, ax, y0 + 1.18, az);
  for (const s of [-1, 1]) st(b, quader(1.56, 0.02, 0.02), ax, y0 + 1.42, az + s * 0.86);
  st(b, quader(0.02, 0.02, 1.72), ax + 0.78, y0 + 1.42, az);
  for (const [px, pz] of [[0.76, 0.86], [0.76, -0.86], [-0.76, 0.86], [-0.76, -0.86], [0, 0.86]] as const) st(b, quader(0.025, 0.24, 0.025), ax + px, y0 + 1.31, az + pz);
  pflanze(b, ax + 0.45, y0 + 1.2, az + 0.5, 0.9, true);
  pflanze(b, ax - 0.3, y0 + 1.2, az + 0.55, 0.8);
  sonnenfolger(b, ax + 0.2, y0 + 1.2, az - 0.45, 0.8, 0.5, 0.3);
  const dampf = schlot(b, ax - 0.6, y0 + 1.2, az - 0.6, 0.35, 0.09);
  // Holo-Buch und Leseplatz
  holo(b, -1.95, y0, 1.35, (u) => {
    for (const s of [-1, 1]) cy(u, kasten(0.2, 0.015, 0.27, 0.005), s * 0.1, 0, 0, { rz: s * 0.3 });
    cy(u, quader(0.015, 0.05, 0.27), 0, -0.04, 0);
  }, 0.55, 0.4);
  sitzbank(b, 0.35, 1.5, 0.15);
  b.teil(zylinder(0.16, 0.16, 0.03, 10), F.huelle, 1.05, y0 + 0.32, 1.5);
  st(b, zylinder(0.025, 0.04, 0.32, 6), 1.05, y0 + 0.16, 1.5);
  b.teil(kasten(0.16, 0.03, 0.12, 0.008), F.rot, 1.05, y0 + 0.35, 1.5, { ry: 0.4 });
  return { rauch: [dampf], hoehe: 5.5 };
};

/** Post = Poststelle: gelbes Tonnendach, Schalter, Rohrpost mit fahrender Kapsel, Paketdrohne */
const post: Bauer = (b) => {
  deck(b);
  steg(b, 0.48, -1.2, 0.75);
  const y0 = BODEN;
  const mx = -0.45;
  const mz = -0.5;
  b.teil(kasten(2.9, 0.18, 2.0, 0.05), F.dunkel, mx, y0 + 0.09, mz);
  b.teil(kasten(2.8, 1.45, 1.9, 0.2), F.huelle, mx, y0 + 0.75, mz);
  b.teil(kasten(2.84, 0.16, 1.94, 0.06), F.gelb, mx, y0 + 1.22, mz);
  b.teil(zylinder(0.95, 0.95, 2.7, 18), F.gelb, mx, y0 + 1.45, mz, { rz: PI / 2, sx: 0.5, name: 'dach' });
  for (const s of [-1, 1]) b.teil(kugel(0.93, 14, 8), F.huelle2, mx + s * 1.35, y0 + 1.45, mz, { sx: 0.1, sy: 0.5 });
  for (const t of [-0.9, 0, 0.9]) b.teil(zylinder(0.965, 0.965, 0.05, 18), F.huelle, mx + t, y0 + 1.45, mz, { rz: PI / 2, sx: 0.5 });
  const fz = mz + 0.95;
  schleuse(b, -1.2, fz, 0, { farbe: F.gelb });
  // Briefumschlag über der Tür
  b.teil(kasten(0.44, 0.28, 0.03, 0.02), F.huelle, -1.2, y0 + 1.3, fz + 0.03);
  for (const s of [-1, 1]) b.teil(quader(0.25, 0.022, 0.012), F.rot, -1.2 + s * 0.105, y0 + 1.35, fz + 0.05, { rz: -s * 0.55, keinSchatten: true });
  // Schalter mit Ablage und Briefschlitzen
  fenster(b, 0.15, y0 + 0.8, fz, 0, { w: 0.95, h: 0.46, rahmen: F.dunkel });
  b.teil(kasten(1.15, 0.05, 0.24, 0.02), F.panel, 0.15, y0 + 0.5, fz + 0.12);
  for (let i = 0; i < 3; i++) b.teil(kasten(0.24, 0.05, 0.03, 0.01), F.tief, 0.15 + (i - 1) * 0.33, y0 + 0.33, fz + 0.012);
  schild(b, 'POST', 0.15, y0 + 1.23, fz + 0.03, 0, 0.8, 0.2, { grund: F.gelb, schrift: F.tief, rahmen: F.dunkel });
  for (const fx of [-0.9, -0.2, 0.5]) luke(b, mx + fx, y0 + 0.78, mz - 0.96, PI, 0.36, 0.44);
  auge(b, mx - 1.41, y0 + 0.8, mz, -PI / 2, 0.4);
  // Rohrpost: vom Dach hinüber zum Terminal
  const rz = 0.15;
  gl(b, zylinder(0.09, 0.09, 0.5, 10), 0.55, y0 + 1.95, rz);
  gl(b, zylinder(0.09, 0.09, 1.3, 10), 1.2, y0 + 2.2, rz, { rz: PI / 2 });
  gl(b, zylinder(0.09, 0.09, 1.5, 10), 1.85, y0 + 1.45, rz);
  for (const [jx, jy] of [[0.55, 2.2], [1.85, 2.2], [0.55, 1.72], [1.85, 0.72]] as const) st(b, kugel(0.115, 8, 6), jx, y0 + jy, rz);
  b.teil(kasten(0.46, 0.7, 0.46, 0.06), F.gelb, 1.85, y0 + 0.35, rz);
  b.teil(kasten(0.3, 0.2, 0.03, 0.02), F.tief, 1.85, y0 + 0.45, rz + 0.235);
  cy(b, quader(0.22, 0.05, 0.01), 1.85, y0 + 0.48, rz + 0.255);
  pendler(b, 1.2, y0 + 2.2, rz, 0.95, (u) => {
    u.teil(zylinder(0.06, 0.06, 0.2, 8), F.rot, 0, 0, 0, { rz: PI / 2 });
    u.teil(kugel(0.06, 8, 6), F.rot, 0.1, 0, 0);
  }, { tempo: 0.45 });
  // Drohnenplatz und kreisende Paketdrohne
  b.teil(zylinder(0.5, 0.55, 0.1, 14), F.dunkel, 1.6, y0 + 0.05, -1.5);
  b.teil(torus(0.4, 0.025), F.gelb, 1.6, y0 + 0.105, -1.5, { rx: PI / 2 });
  blinker(b, 1.6, y0 + 0.14, -1.5, 'cyan', 1.2, 2.2);
  kreisend(b, mx + 0.4, y0 + 2.9, mz, 1.45, (u) => drohne(u, F.orange), { tempo: 0.55, hub: 0.12 });
  // Pakete und Postkarre
  fracht(b, 0.75, y0, 1.25, F.orange, 1, 0.2);
  fracht(b, 1.12, y0, 1.38, F.panel, 0.85, -0.3);
  fracht(b, 0.9, y0 + 0.28, 1.3, F.tuerkis, 0.7, 0.6);
  b.mit(-0.25, y0, 1.3, -0.2, () => {
    b.teil(kasten(0.5, 0.22, 0.3, 0.03), F.gelb, 0, 0.24, 0);
    for (const s of [-1, 1]) b.teil(zylinder(0.07, 0.07, 0.04, 8), F.tief, s * 0.17, 0.07, 0.16, { rx: PI / 2 });
    st(b, quader(0.02, 0.3, 0.02), -0.26, 0.4, 0);
    for (let i = 0; i < 4; i++) b.teil(kasten(0.2, 0.13, 0.015, 0.005), F.huelle, -0.12 + i * 0.08, 0.38, 0, { ry: PI / 2, rz: 0.15 });
  });
  schuessel(b, mx - 0.9, y0 + 2.12, mz - 0.2, 0.3, 0.6, 2.4);
  const dampf = schlot(b, mx + 0.3, y0 + 1.86, mz - 0.45, 0.3, 0.09);
  return { rauch: [dampf], hoehe: 3.5 };
};

/** Marktplatz = Promenadendeck: Kioske mit Markisen, Wasserbecken mit schwebendem Globus, Lichterkette */
const marktplatz: Bauer = (b) => {
  deck(b, F.deckHell, 8);
  const y0 = BODEN;
  const mz = 0.05;
  b.teil(zylinder(1.3, 1.3, 0.012, 28), F.panel, 0, y0 + 0.014, mz, { keinSchatten: true });
  cy(b, torus(1.3, 0.014), 0, y0 + 0.02, mz, { rx: PI / 2 });
  // Becken mit Globus
  b.teil(zylinder(0.62, 0.68, 0.3, 16), F.huelle, 0, y0 + 0.15, mz);
  b.teil(zylinder(0.66, 0.66, 0.05, 16), F.orange, 0, y0 + 0.3, mz);
  ws(b, zylinder(0.55, 0.55, 0.02, 16), 0, y0 + 0.315, mz);
  b.teil(zylinder(0.12, 0.2, 0.36, 10), F.dunkel, 0, y0 + 0.42, mz);
  cy(b, zylinder(0.13, 0.13, 0.03, 10), 0, y0 + 0.6, mz);
  for (let i = 0; i < 2; i++) st(b, torus(0.5, 0.014), 0, y0 + 1.1, mz, { ry: (i * PI) / 2 + PI / 4 });
  wippend(b, 0, y0 + 1.1, mz, (u) => {
    u.teil(ikosaeder(0.3, 1), F.blau, 0, 0, 0, { flach: true });
    for (const [a, e, s] of [[0.3, 0.4, 1.2], [2.1, -0.2, 1.0], [3.6, 0.6, 0.9], [4.9, -0.5, 1.1], [1.2, -0.8, 0.7]] as const)
      gr(u, ikosaeder(0.11 * s, 0), Math.cos(e) * Math.sin(a) * 0.25, Math.sin(e) * 0.25, Math.cos(e) * Math.cos(a) * 0.25);
  }, { hub: 0.04, dreh: 0.35 });
  pulsierend(b, 0, y0 + 0.32, mz, (u) => {
    for (let i = 0; i < 6; i++) ws(u, zylinder(0.012, 0.025, 0.32, 5), Math.sin((i * PI) / 3) * 0.4, 0.16, Math.cos((i * PI) / 3) * 0.4);
  }, { von: 0.45, bis: 1.25, tempo: 2.4, nurY: true });
  // Kioske
  const kiosk = (x: number, z: number, ry: number, farbe: string, text: string, ware: () => void) =>
    b.mit(x, y0, z, ry, () => {
      b.teil(kasten(1.1, 0.5, 0.62, 0.08), F.huelle, 0, 0.25, 0);
      b.teil(kasten(1.14, 0.05, 0.68, 0.02), F.panel, 0, 0.52, 0);
      b.teil(quader(1.0, 0.1, 0.012), farbe, 0, 0.3, 0.316);
      cy(b, quader(1.0, 0.02, 0.012), 0, 0.44, 0.316);
      for (const s of [-1, 1]) {
        st(b, zylinder(0.022, 0.022, 0.86, 6), s * 0.52, 0.95, -0.28);
        st(b, zylinder(0.016, 0.016, 0.62, 6), s * 0.52, 0.86, 0.3);
      }
      for (let i = 0; i < 6; i++) b.teil(kasten(0.19, 0.04, 0.84, 0.015), i % 2 ? farbe : F.huelle, -0.475 + i * 0.19, 1.3, 0.02, { rx: 0.22, name: i % 2 ? 'dach' : 'dach2' });
      b.teil(quader(1.16, 0.03, 0.03), F.dunkel, 0, 1.2, 0.44);
      anzeige(b, text, 0, 1.56, -0.3, 0, 0.72, 0.17);
      ware();
    });
  kiosk(-1.25, -1.2, 0, F.orange, 'FRISCH', () => {
    const obst = [F.rot, F.gelb, F.gruen2, F.orange];
    for (let k = 0; k < 3; k++) {
      b.teil(kasten(0.3, 0.07, 0.4, 0.015), F.panel, -0.34 + k * 0.34, 0.58, 0.02);
      for (let i = 0; i < 6; i++) b.teil(kugel(0.055, 6, 5), obst[(k + (i % 2)) % 4]!, -0.42 + k * 0.34 + (i % 2) * 0.13, 0.65, -0.12 + Math.floor(i / 2) * 0.13);
    }
    fracht(b, 0.78, 0, 0.1, F.tuerkis, 0.8, 0.3);
  });
  kiosk(1.25, -1.2, 0, F.blau, 'TECHNIK', () => {
    b.teil(kasten(0.22, 0.16, 0.2, 0.03), F.dunkel, -0.3, 0.63, 0);
    cy(b, quader(0.16, 0.08, 0.01), -0.3, 0.65, 0.105);
    b.teil(kasten(0.16, 0.1, 0.2, 0.02), F.gelb, 0.02, 0.6, 0.05);
    st(b, zylinder(0.012, 0.012, 0.3, 4), 0.02, 0.78, 0.05);
    al(b, kugel(0.025, 6, 5), 0.02, 0.94, 0.05);
    b.teil(kugel(0.08, 8, 6), F.huelle, 0.32, 0.63, 0);
    b.teil(kasten(0.1, 0.03, 0.03, 0.01), F.tief, 0.32, 0.64, 0.07);
    wippend(b, 0.32, 0.86, 0, (u) => cy(u, ikosaeder(0.07, 0), 0, 0, 0), { hub: 0.03, dreh: 1.2 });
    kanister(b, -0.75, 0, 0.15, F.blau, 0.9);
  });
  kiosk(-1.55, 0.75, PI / 2, F.tuerkis, 'IMBISS', () => {
    for (const px of [-0.28, 0.1]) {
      st(b, zylinder(0.1, 0.09, 0.12, 10), px, 0.61, 0);
      b.teil(zylinder(0.085, 0.085, 0.02, 10), F.orange, px, 0.675, 0);
    }
    for (const px of [0.34, 0.44]) b.teil(zylinder(0.045, 0.03, 0.05, 8), F.huelle, px, 0.575, 0.14);
    wm(b, quader(0.9, 0.02, 0.02), 0, 1.16, 0.3);
    b.licht(0, 1.1, 0.3, 1.5);
  });
  // rollender Verkaufsroboter zwischen den Kiosken
  pendler(b, 0, y0, -1.7, 0.9, (u) => {
    u.teil(kasten(0.26, 0.28, 0.24, 0.07), F.huelle2, 0, 0.2, 0);
    u.teil(kasten(0.2, 0.16, 0.2, 0.06), F.huelle2, 0.02, 0.44, 0);
    u.teil(quader(0.02, 0.06, 0.16), F.tief, 0.125, 0.45, 0);
    for (const s of [-1, 1]) u.teil(zylinder(0.06, 0.06, 0.04, 8), F.tief, 0, 0.06, s * 0.13, { rx: PI / 2 });
    u.teil(kasten(0.2, 0.03, 0.3, 0.01), F.orange, 0.16, 0.3, 0);
    cy(u, quader(0.012, 0.025, 0.1), 0.137, 0.455, 0);
  }, { tempo: 0.22 });
  // Lichterkette
  for (const s of [-1, 1]) st(b, zylinder(0.025, 0.035, 1.9, 6), s * 2.0, y0 + 0.95, -1.95);
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const lx = -2.0 + t * 4.0;
    const ly = y0 + 1.85 - Math.sin(t * PI) * 0.3;
    if (i < 8) stab(b, [lx, ly, -1.95], [lx + 0.5, y0 + 1.85 - Math.sin(((i + 1) / 8) * PI) * 0.3, -1.95], 0.006, F.tief, { keinSchatten: true }, 4);
    if (i > 0 && i < 8) wm(b, kugel(0.045, 6, 5), lx, ly - 0.05, -1.95);
    if (i === 2 || i === 4 || i === 6) b.licht(lx, ly - 0.05, -1.95, 1.5);
  }
  pflanze(b, 2.0, y0, 0.1, 1.1, true);
  pflanze(b, 2.02, y0, 1.25, 0.9);
  pflanze(b, -2.0, y0, 1.85, 0.9);
  sitzbank(b, 1.55, 0.65, -PI / 2);
  return { rauch: [V(-1.55, y0 + 1.7, 0.75)], hoehe: 2.6, anker: { tafel: { pos: [1.05, BODEN, 2.2], ry: -0.12 } } };
};

/** Corpshaus = Mannschaftsmesse „Zum Orbit“: Untertasse auf einem Standfuß, Couleur-Fahne, Lichterkranz */
const corpshaus: Bauer = (b) => {
  deck(b);
  steg(b, 0.8, 0, 0.85);
  const y0 = BODEN;
  const mz = -0.4;
  b.teil(zylinder(1.2, 1.3, 0.2, 20), F.dunkel, 0, y0 + 0.1, mz);
  b.teil(zylinder(1.1, 1.1, 1.0, 20), F.huelle, 0, y0 + 0.6, mz);
  b.teil(zylinder(1.12, 1.12, 0.1, 20), F.blau, 0, y0 + 0.32, mz);
  schleuse(b, 0, mz + 1.1, 0, { farbe: F.orange });
  for (const a of [-1.0, 1.0, 2.2, -2.2, PI]) auge(b, Math.sin(a) * 1.1, y0 + 0.72, mz + Math.cos(a) * 1.1, a, 0.34);
  // Untertasse mit Fensterband
  b.teil(zylinder(1.95, 1.1, 0.4, 24), F.huelle2, 0, y0 + 1.3, mz);
  b.teil(zylinder(1.95, 1.95, 0.5, 24), F.huelle, 0, y0 + 1.75, mz);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * PI2 + PI2 / 32;
    if (Math.abs(a - PI2 / 32) < 0.01 || Math.abs(a - (PI2 - PI2 / 32)) < 0.01) continue; // vorn hängt das Schild
    luke(b, Math.sin(a) * 1.95, y0 + 1.75, mz + Math.cos(a) * 1.95, a, 0.5, 0.26);
  }
  anzeige(b, 'MESSE ZUM ORBIT', 0, y0 + 1.75, mz + 1.96, 0, 1.25, 0.2, '#ffd38a');
  b.teil(zylinder(2.0, 2.0, 0.07, 24), F.blau, 0, y0 + 2.02, mz);
  kuppel(b, 0, y0 + 2.05, mz, 1.95, F.orange, { sy: 0.42 });
  for (let i = 0; i < 3; i++) b.teil(torus(1.96, 0.025), F.huelle, 0, y0 + 2.05, mz, { ry: (i * PI) / 3, sy: 0.42 });
  // Lichter unter der Untertasse, Lauflicht am Rand
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * PI2 + 0.3;
    wm(b, kugel(0.045, 6, 5), Math.sin(a) * 1.5, y0 + 1.24, mz + Math.cos(a) * 1.5);
    if (i % 3 === 0) b.licht(Math.sin(a) * 1.5, y0 + 1.2, mz + Math.cos(a) * 1.5, 1.6);
  }
  drehend(b, 0, y0 + 1.5, mz, (u) => {
    for (let i = 0; i < 8; i++) cy(u, kasten(0.22, 0.05, 0.04, 0.015), Math.sin((i * PI) / 4) * 1.98, 0, Math.cos((i * PI) / 4) * 1.98, { ry: (i * PI) / 4 });
  }, { achse: 'y', tempo: 0.5 });
  // Holo-Krug über der Kuppel
  st(b, zylinder(0.03, 0.04, 0.35, 6), 0, y0 + 3.02, mz);
  wippend(b, 0, y0 + 3.45, mz, (u) => {
    wm(u, zylinder(0.15, 0.13, 0.28, 10), 0, 0, 0);
    wm(u, torus(0.09, 0.022), 0.17, 0, 0);
    u.teil(kugel(0.15, 10, 6), F.huelle, 0, 0.15, 0, { sy: 0.5 });
  }, { hub: 0.04, dreh: 0.7 });
  b.licht(0, y0 + 3.45, mz, 1.8);
  // Couleur-Fahne (blau-weiß-orange) am Mast
  st(b, zylinder(0.02, 0.028, 1.5, 6), -1.15, y0 + 3.2, mz - 0.5);
  b.lebendig(-1.15, y0 + 3.7, mz - 0.5, (u) => {
    [F.blau, F.huelle, F.orange].forEach((f, i) => u.teil(quader(0.62, 0.12, 0.014), f, 0.32, 0.12 - i * 0.12, 0));
  }, (obj, t) => {
    obj.rotation.y = 0.5 + Math.sin(t * 0.9) * 0.25 + Math.sin(t * 2.1) * 0.07;
  });
  const dampf = schlot(b, 1.0, y0 + 2.62, mz - 0.6, 0.35, 0.1);
  // Wimpelkette am Eingang, Stehtisch, Fässer
  for (let i = 0; i < 7; i++) b.teil(kegel(0.06, 0.13, 3), [F.blau, F.huelle, F.orange][i % 3]!, -0.66 + i * 0.22, y0 + 1.12 - Math.sin((i / 6) * PI) * 0.06, mz + 1.18, { rz: PI, sz: 0.2 });
  b.mit(-1.95, y0, 1.4, 0, () => {
    b.teil(zylinder(0.24, 0.24, 0.04, 12), F.huelle, 0, 0.42, 0);
    st(b, zylinder(0.03, 0.05, 0.42, 6), 0, 0.21, 0);
    b.teil(zylinder(0.14, 0.14, 0.03, 10), F.dunkel, 0, 0.015, 0);
    for (const [mx, mz2] of [[-0.08, 0.05], [0.1, -0.04]] as const) {
      b.teil(zylinder(0.045, 0.04, 0.1, 8), F.gelb, mx, 0.49, mz2);
      b.teil(zylinder(0.047, 0.047, 0.025, 8), F.huelle, mx, 0.55, mz2);
    }
    for (const s of [-1, 1]) {
      b.teil(zylinder(0.1, 0.1, 0.05, 10), F.orange, s * 0.36, 0.26, 0.1);
      st(b, zylinder(0.02, 0.03, 0.25, 5), s * 0.36, 0.125, 0.1);
    }
  });
  for (const [fx, fy, fz] of [[1.9, 0.17, 1.1], [1.9, 0.17, 1.5], [1.9, 0.48, 1.3]] as const) {
    go(b, zylinder(0.16, 0.16, 0.36, 10), fx, y0 + fy, fz, { rx: PI / 2 });
    for (const s of [-1, 1]) b.teil(zylinder(0.167, 0.167, 0.03, 10), F.dunkel, fx, y0 + fy, fz + s * 0.11, { rx: PI / 2 });
  }
  return { rauch: [dampf], hoehe: 3.9 };
};

/** Bank = Tresormodul: gepanzerter Block, riesige runde Tresortür mit drehendem Handrad, Goldbarren */
const bank: Bauer = (b) => {
  deck(b);
  steg(b, 0.95, 0, 0.9);
  const y0 = BODEN;
  const mz = -0.4;
  b.teil(kasten(2.9, 0.24, 2.5, 0.06), F.dunkel, 0, y0 + 0.12, mz);
  b.teil(kasten(2.7, 2.2, 2.3, 0.16), F.panel, 0, y0 + 1.2, mz);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(kasten(0.34, 2.28, 0.34, 0.06), F.dunkel, sx * 1.25, y0 + 1.16, mz + sz * 1.05);
  for (const yy of [0.5, 1.72]) b.teil(kasten(2.74, 0.06, 2.34, 0.02), F.huelle2, 0, y0 + yy + 0.2, mz);
  b.teil(kasten(2.9, 0.2, 2.5, 0.05), F.dunkel, 0, y0 + 2.38, mz);
  b.teil(zylinder(1.0, 1.88, 0.7, 4), F.blau, 0, y0 + 2.83, mz, { ry: PI / 4, flach: true, name: 'dach' });
  b.teil(kasten(1.36, 0.1, 1.36, 0.03), F.dunkel, 0, y0 + 3.22, mz);
  antenne(b, 0.4, y0 + 3.27, mz - 0.3, 0.7, false);
  blinker(b, 0.4, y0 + 4.0, mz - 0.3);
  // Tresortür
  const vz = mz + 1.15;
  b.teil(zylinder(0.86, 0.86, 0.1, 24), F.dunkel, 0, y0 + 0.97, vz + 0.02, { rx: PI / 2 });
  st(b, zylinder(0.74, 0.74, 0.14, 24), 0, y0 + 0.97, vz + 0.08, { rx: PI / 2 });
  b.teil(zylinder(0.5, 0.5, 0.04, 24), F.huelle2, 0, y0 + 0.97, vz + 0.15, { rx: PI / 2 });
  for (let i = 0; i < 12; i++) go(b, kugel(0.04, 6, 5), Math.sin((i * PI) / 6) * 0.62, y0 + 0.97 + Math.cos((i * PI) / 6) * 0.62, vz + 0.15);
  for (const yy of [-0.35, 0.35]) b.teil(kasten(0.22, 0.16, 0.16, 0.03), F.dunkel, -0.86, y0 + 0.97 + yy, vz + 0.06);
  drehend(b, 0, y0 + 0.97, vz + 0.22, (u) => {
    go(u, torus(0.27, 0.03), 0, 0, 0);
    for (let i = 0; i < 3; i++) go(u, quader(0.54, 0.04, 0.03), 0, 0, 0, { rz: (i * PI) / 3 });
    go(u, zylinder(0.07, 0.07, 0.1, 8), 0, 0, 0, { rx: PI / 2 });
  }, { achse: 'z', tempo: 0.35 });
  anzeige(b, 'TRESOR', 0, y0 + 2.05, vz + 0.02, 0, 0.82, 0.19, '#ffd38a');
  // vergitterte Fenster
  for (const s of [-1, 1]) {
    luke(b, s * 0.82, y0 + 2.05, vz, 0, 0.28, 0.2);
    for (let i = -1; i <= 1; i++) st(b, quader(0.018, 0.26, 0.018), s * 0.82 + i * 0.08, y0 + 2.05, vz + 0.06);
    for (const fz of [-0.5, 0.4]) {
      luke(b, s * 1.36, y0 + 1.45, mz + fz, (s * PI) / 2, 0.3, 0.36);
      for (let i = -1; i <= 1; i++) st(b, quader(0.018, 0.42, 0.018), s * 1.42, y0 + 1.45, mz + fz + i * 0.09);
    }
  }
  // Überwachungskamera schwenkt
  b.teil(kasten(0.06, 0.06, 0.26, 0.01), F.dunkel, 1.1, y0 + 2.2, vz + 0.12);
  pendelnd(b, 1.1, y0 + 2.12, vz + 0.24, (u) => {
    u.teil(kasten(0.12, 0.1, 0.24, 0.03), F.dunkel, 0, 0, 0.06, { rx: 0.35 });
    al(u, kugel(0.022, 6, 5), 0.03, -0.05, 0.17);
  }, { achse: 'y', winkel: 0.8, tempo: 0.5 });
  // Goldbarren auf der Palette
  b.mit(1.75, y0, 1.35, -0.3, () => {
    b.teil(kasten(0.6, 0.06, 0.44, 0.01), F.dunkel, 0, 0.03, 0);
    [[-0.18, 0], [0, 0], [0.18, 0], [-0.09, 1], [0.09, 1], [0, 2]].forEach(([px, lage]) => {
      for (const pz of [-0.1, 0.1]) go(b, kasten(0.16, 0.075, 0.18, 0.015), px!, 0.1 + lage! * 0.08, pz);
    });
  });
  // Geldautomat mit drehender Münze
  b.mit(-1.85, y0, 1.3, 0.35, () => {
    b.teil(kasten(0.42, 0.95, 0.32, 0.05), F.huelle, 0, 0.475, 0);
    b.teil(kasten(0.3, 0.22, 0.03, 0.02), F.tief, 0, 0.66, 0.16);
    cy(b, quader(0.24, 0.05, 0.01), 0, 0.7, 0.18);
    ku(b, quader(0.14, 0.04, 0.01), -0.04, 0.62, 0.18);
    b.teil(quader(0.2, 0.03, 0.02), F.tief, 0, 0.44, 0.165);
    b.teil(quader(0.3, 0.1, 0.012), F.blau, 0, 0.2, 0.165);
    wippend(b, 0, 1.2, 0, (u) => {
      go(u, zylinder(0.13, 0.13, 0.03, 14), 0, 0, 0, { rx: PI / 2 });
      go(u, torus(0.13, 0.016), 0, 0, 0);
    }, { hub: 0.03, dreh: 1.4 });
  });
  const dampf = schlot(b, -0.95, y0 + 2.48, mz - 0.85, 0.3, 0.09);
  return { rauch: [dampf], hoehe: 4.3 };
};

/** Börse = Handelsturm: Kurstafel mit Kerzen, umlaufendes Tickerband, Pfeil nach oben, Antennenfarm */
const boerse: Bauer = (b) => {
  deck(b);
  steg(b, 0.5, 0, 0.9);
  const y0 = BODEN;
  const mz = -0.5;
  b.teil(kasten(2.6, 0.2, 2.1, 0.05), F.dunkel, 0, y0 + 0.1, mz);
  b.teil(kasten(2.4, 1.3, 1.9, 0.14), F.huelle2, 0, y0 + 0.65, mz);
  b.teil(kasten(2.5, 0.1, 2.0, 0.04), F.orange, 0, y0 + 1.3, mz);
  b.teil(kasten(2.1, 2.3, 1.6, 0.14), F.huelle, 0, y0 + 2.45, mz);
  b.teil(kasten(2.06, 0.5, 1.72, 0.05), F.huelle, 0, y0 + 3.6, mz, { rx: 0.3 });
  b.teil(kasten(2.24, 0.12, 1.95, 0.04), F.blau, 0, y0 + 3.9, mz, { rx: 0.3, name: 'dach' });
  const fz = mz + 0.95;
  schleuse(b, 0, fz, 0, { farbe: F.blau });
  for (const s of [-1, 1]) luke(b, s * 0.8, y0 + 0.7, fz, 0, 0.42, 0.5);
  for (const s of [-1, 1]) for (const yy of [1.9, 2.5, 3.1]) for (const zz of [-0.4, 0.4]) luke(b, s * 1.05, y0 + yy, mz + zz, (s * PI) / 2, 0.36, 0.34);
  for (const yy of [1.9, 2.5, 3.1]) for (const xx of [-0.6, 0, 0.6]) luke(b, xx, y0 + yy, mz - 0.8, PI, 0.36, 0.34);
  // Kurstafel
  const tz = mz + 0.8;
  b.teil(kasten(1.76, 1.24, 0.06, 0.03), F.tief, 0, y0 + 2.5, tz + 0.02);
  const kurs = [0.2, 0.32, 0.26, 0.42, 0.36, 0.52, 0.47, 0.66, 0.6, 0.8];
  kurs.forEach((k, i) => {
    const hoch = i === 0 || k > kurs[i - 1]!;
    const hh = 0.1 + ((i * 5) % 4) * 0.035;
    (hoch ? ku : al)(b, quader(0.08, hh, 0.012), -0.72 + i * 0.16, y0 + 2.0 + k, tz + 0.06);
    (hoch ? ku : al)(b, quader(0.014, hh + 0.12, 0.01), -0.72 + i * 0.16, y0 + 2.0 + k, tz + 0.058);
    if (i > 0) stab(b, [-0.72 + (i - 1) * 0.16, y0 + 2.14 + kurs[i - 1]!, tz + 0.07], [-0.72 + i * 0.16, y0 + 2.14 + k, tz + 0.07], 0.009, F.cyan, { leuchten: F.cyan, keinSchatten: true }, 4);
  });
  b.licht(0, y0 + 2.5, tz + 0.3, 2.2);
  anzeige(b, 'BÖRSE', 0, y0 + 3.36, tz + 0.02, 0, 0.9, 0.2);
  // Tickerband läuft um den Sockel
  drehend(b, 0, y0 + 1.55, mz, (u) => {
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * PI2;
      (i % 3 === 0 ? ku : cy)(u, kasten(0.4, 0.13, 0.03, 0.01), Math.sin(a) * 1.62, 0, Math.cos(a) * 1.62, { ry: a });
    }
  }, { achse: 'y', tempo: -0.3 });
  // Pfeil nach oben
  wippend(b, 0.65, y0 + 4.75, mz - 0.2, (u) => {
    ku(u, quader(0.1, 0.34, 0.05), 0, -0.1, 0);
    ku(u, kegel(0.17, 0.26, 4), 0, 0.2, 0, { sz: 0.3 });
  }, { hub: 0.09, tempo: 1.6 });
  // Antennenfarm
  schuessel(b, -0.6, y0 + 4.28, mz - 0.35, 0.32, 0.5, -0.5);
  schuessel(b, 0.0, y0 + 4.16, mz - 0.1, 0.22, 0.7, 0.6);
  antenne(b, -0.85, y0 + 3.85, mz + 0.2, 0.9, false);
  blinker(b, -0.85, y0 + 4.8, mz + 0.2);
  // Handelskonsolen vor dem Haus
  for (const s of [-1, 1])
    b.mit(s * 1.65, y0, 1.3, -s * 0.4, () => {
      b.teil(kasten(0.42, 0.5, 0.3, 0.05), F.dunkel, 0, 0.25, 0);
      b.teil(kasten(0.44, 0.26, 0.04, 0.015), F.tief, 0, 0.62, -0.04, { rx: -0.35 });
      (s < 0 ? ku : cy)(b, quader(0.36, 0.06, 0.01), 0, 0.66, -0.005, { rx: -0.35 });
      al(b, quader(0.2, 0.04, 0.01), -0.07, 0.57, 0.025, { rx: -0.35 });
      b.teil(kasten(0.36, 0.03, 0.14, 0.01), F.panel, 0, 0.51, 0.09);
    });
  // Abluftrohr an der Turmecke
  b.teil(zylinder(0.1, 0.1, 2.7, 8), F.panel, -1.13, y0 + 2.7, mz - 0.86);
  for (const yy of [1.8, 2.7, 3.6]) st(b, zylinder(0.115, 0.115, 0.05, 8), -1.13, y0 + yy, mz - 0.86);
  return { rauch: [V(-1.13, y0 + 4.15, mz - 0.86)], hoehe: 4.9 };
};

/** Einkaufsladen = Versorgungsladen: Schaufenster, gestreifte Markise, Auslage, Warenkarussell */
const einkaufsladen: Bauer = (b) => {
  deck(b);
  steg(b, 0.45, -1.15, 0.75);
  const y0 = BODEN;
  const mz = -0.55;
  b.teil(kasten(3.2, 0.18, 2.0, 0.05), F.dunkel, 0, y0 + 0.09, mz);
  b.teil(kasten(3.1, 1.5, 1.9, 0.2), F.huelle, 0, y0 + 0.78, mz);
  b.teil(kasten(3.14, 0.14, 1.94, 0.05), F.tuerkis, 0, y0 + 1.36, mz);
  b.teil(kasten(2.9, 0.1, 1.7, 0.04), F.panel, 0, y0 + 1.56, mz);
  const fz = mz + 0.95;
  schleuse(b, -1.15, fz, 0, { farbe: F.tuerkis });
  fenster(b, 0.45, y0 + 0.84, fz, 0, { w: 1.6, h: 0.56, rahmen: F.dunkel });
  for (const fx of [-0.8, 0.2]) luke(b, fx, y0 + 0.8, mz - 0.96, PI, 0.5, 0.4);
  auge(b, 1.56, y0 + 0.85, mz, PI / 2, 0.42);
  // Markise
  for (let i = 0; i < 8; i++) b.teil(kasten(0.235, 0.04, 0.8, 0.015), i % 2 ? F.tuerkis : F.huelle, -0.37 + i * 0.235, y0 + 1.24, fz + 0.36, { rx: 0.3, name: i % 2 ? 'dach' : 'dach2' });
  for (const s of [-1, 1]) st(b, zylinder(0.016, 0.016, 1.1, 6), 0.45 + s * 0.92, y0 + 0.57, fz + 0.72);
  wm(b, quader(1.7, 0.02, 0.02), 0.45, y0 + 1.16, fz + 0.1);
  b.licht(0.45, y0 + 1.05, fz + 0.3, 2.0);
  // Auslage in zwei Stufen
  b.teil(kasten(1.7, 0.5, 0.22, 0.03), F.huelle2, 0.45, y0 + 0.25, fz + 0.16);
  b.teil(kasten(1.7, 0.3, 0.3, 0.03), F.huelle2, 0.45, y0 + 0.15, fz + 0.42);
  const obst = [F.rot, F.gelb, F.gruen2, F.orange];
  for (let k = 0; k < 4; k++) {
    b.teil(kasten(0.34, 0.07, 0.24, 0.012), F.panel, -0.18 + k * 0.42, y0 + 0.33, fz + 0.42);
    for (let i = 0; i < 6; i++) b.teil(kugel(0.05, 6, 5), obst[k]!, -0.3 + k * 0.42 + (i % 3) * 0.12, y0 + 0.4, fz + 0.36 + Math.floor(i / 3) * 0.11);
  }
  for (let i = 0; i < 7; i++) {
    const f = [F.blau, F.orange, F.gelb][i % 3]!;
    if (i % 2) b.teil(kasten(0.14, 0.2, 0.12, 0.02), f, -0.27 + i * 0.24, y0 + 0.6, fz + 0.16);
    else {
      b.teil(zylinder(0.055, 0.055, 0.18, 8), f, -0.27 + i * 0.24, y0 + 0.59, fz + 0.16);
      b.teil(zylinder(0.03, 0.03, 0.05, 6), F.huelle, -0.27 + i * 0.24, y0 + 0.7, fz + 0.16);
    }
  }
  // Reklame auf dem Dach
  for (const s of [-1, 1]) st(b, zylinder(0.025, 0.025, 0.5, 5), 0.3 + s * 0.6, y0 + 1.82, mz + 0.4);
  schild(b, 'LADEN', 0.3, y0 + 2.12, mz + 0.42, 0, 1.4, 0.4, { grund: F.tuerkis, schrift: '#ffffff', rahmen: F.dunkel });
  cy(b, quader(1.4, 0.03, 0.03), 0.3, y0 + 1.86, mz + 0.44);
  const dampf = schlot(b, -1.1, y0 + 1.6, mz - 0.4, 0.4, 0.1);
  sonnenfolger(b, 1.1, y0 + 1.6, mz - 0.45, 0.8, 0.5, 0.2);
  // Warenkarussell
  b.teil(zylinder(0.2, 0.24, 0.08, 10), F.dunkel, -2.0, y0 + 0.04, 1.35);
  st(b, zylinder(0.025, 0.025, 1.1, 6), -2.0, y0 + 0.6, 1.35);
  drehend(b, -2.0, y0 + 0.1, 1.35, (u) => {
    for (let k = 0; k < 3; k++) {
      u.teil(zylinder(0.22 - k * 0.03, 0.22 - k * 0.03, 0.025, 10), F.huelle2, 0, 0.25 + k * 0.32, 0);
      for (let i = 0; i < 5; i++) u.teil(kasten(0.08, 0.14, 0.08, 0.015), (i + k) % 2 ? F.orange : F.blau, Math.sin((i * PI2) / 5) * (0.15 - k * 0.02), 0.33 + k * 0.32, Math.cos((i * PI2) / 5) * (0.15 - k * 0.02));
    }
  }, { achse: 'y', tempo: 0.6 });
  // Schwebekarre und Vorräte
  wippend(b, 1.9, y0 + 0.28, 1.35, (u) => {
    u.teil(kasten(0.42, 0.2, 0.3, 0.04), F.panel, 0, 0, 0);
    cy(u, quader(0.3, 0.02, 0.2), 0, -0.11, 0);
    u.teil(kasten(0.16, 0.14, 0.14, 0.02), F.orange, -0.08, 0.15, 0.02);
    u.teil(kasten(0.13, 0.1, 0.12, 0.02), F.panel, 0.1, 0.14, -0.03);
  }, { hub: 0.035, schaukel: 0.03, tempo: 1.5 });
  for (const [kx, kz, f] of [[2.02, -0.1, F.blau], [2.02, 0.15, F.blau], [2.05, -0.36, F.huelle]] as const) kanister(b, kx, y0, kz, f, 1.05);
  fracht(b, 1.95, y0, -1.1, F.orange, 1.0, 0.1);
  fracht(b, 1.95, y0 + 0.28, -1.1, F.panel, 0.8, 0.5);
  return { rauch: [dampf], hoehe: 3.0 };
};

/** Kirchturm = Kommunikationsturm: leuchtende Uhr, orange Kragen, drehende Radarschüssel, Funkwellen an der Spitze */
const TURM = { tz: -0.3, uhrY: BODEN + 4.35, uhrHalb: 0.76, tuerZ: 0.86, lampeY: BODEN + 1.58 };
const kirchturm: Bauer = (b) => {
  deck(b);
  steg(b, 0.6, 0, 0.8);
  const y0 = BODEN;
  const tz = TURM.tz;
  b.teil(zylinder(1.36, 1.46, 0.18, 8), F.dunkel, 0, y0 + 0.09, tz, { ry: PI / 8 });
  b.teil(kasten(1.7, 1.25, 1.7, 0.16), F.huelle2, 0, y0 + 0.8, tz);
  b.teil(kasten(1.76, 0.1, 1.76, 0.04), F.orange, 0, y0 + 1.42, tz);
  schleuse(b, 0, tz + 0.85, 0, { h: 0.9 });
  for (const s of [-1, 1]) auge(b, s * 0.86, y0 + 0.8, tz, (s * PI) / 2, 0.4);
  // Schaft mit Gitterstreben
  b.teil(kasten(1.1, 2.3, 1.1, 0.1), F.huelle, 0, y0 + 2.57, tz);
  for (const yy of [1.95, 2.55, 3.15]) b.teil(kasten(1.14, 0.05, 1.14, 0.02), F.huelle2, 0, y0 + yy, tz);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      stange(b, [sx * 0.8, y0 + 1.47, tz + sz * 0.8], [sx * 0.62, y0 + 3.62, tz + sz * 0.62], 0.028);
      b.teil(kasten(0.14, 0.1, 0.14, 0.02), F.dunkel, sx * 0.8, y0 + 1.5, tz + sz * 0.8);
    }
  for (let k = 0; k < 4; k++)
    b.mit(0, 0, tz, (k * PI) / 2, () => {
      stange(b, [-0.76, y0 + 1.9, 0.76], [0.66, y0 + 2.75, 0.67], 0.016);
      stange(b, [0.76, y0 + 1.9, 0.76], [-0.66, y0 + 2.75, 0.67], 0.016);
      stange(b, [-0.7, y0 + 2.75, 0.69], [0.7, y0 + 2.75, 0.69], 0.016);
      auge(b, 0, y0 + 3.2, 0.55, 0, 0.3);
      if (k !== 0) auge(b, 0, y0 + 2.2, 0.55, 0, 0.3);
    });
  anzeige(b, 'FUNKTURM', 0, y0 + 1.9, tz + 0.56, 0, 0.8, 0.16);
  // Uhrenkasten
  b.teil(kasten(1.5, 0.12, 1.5, 0.04), F.dunkel, 0, y0 + 3.66, tz);
  b.teil(kasten(1.44, 1.4, 1.44, 0.12), F.huelle2, 0, y0 + 4.35, tz);
  const zeiger = turmUhr(b, { tz, y: TURM.uhrY, halb: 0.72, radius: 0.5, grund: '#101a2c', schrift: '#8fefff', rahmen: F.stahl, zeiger: '#ffffff', leuchten: true, ziffern: 'striche' });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cy(b, quader(0.035, 1.2, 0.035), sx * 0.7, y0 + 4.35, tz + sz * 0.7);
  b.teil(kasten(1.56, 0.1, 1.56, 0.04), F.dunkel, 0, y0 + 5.08, tz);
  // Kragen (Dach), Plattform, Mast
  b.teil(zylinder(0.5, 1.04, 0.75, 8), F.orange, 0, y0 + 5.5, tz, { ry: PI / 8, flach: true, name: 'dach' });
  b.teil(zylinder(0.86, 0.8, 0.08, 12), F.panel, 0, y0 + 5.92, tz);
  for (let i = 0; i < 8; i++) st(b, quader(0.022, 0.24, 0.022), Math.sin((i * PI) / 4) * 0.8, y0 + 6.07, tz + Math.cos((i * PI) / 4) * 0.8);
  st(b, torus(0.8, 0.014), 0, y0 + 6.19, tz, { rx: PI / 2 });
  b.teil(zylinder(0.14, 0.22, 1.5, 8), F.huelle, 0, y0 + 6.7, tz);
  for (const yy of [6.3, 6.9]) b.teil(zylinder(0.2, 0.2, 0.06, 8), F.orange, 0, y0 + yy, tz);
  schuessel(b, 0.34, y0 + 6.55, tz + 0.2, 0.3, 1.15, 0.9);
  schuessel(b, -0.3, y0 + 6.95, tz - 0.2, 0.24, 1.2, -2.2);
  schuessel(b, -0.3, y0 + 6.4, tz + 0.25, 0.2, 1.1, -0.8);
  // drehende Radarschüssel
  b.teil(zylinder(0.3, 0.2, 0.1, 10), F.dunkel, 0, y0 + 7.5, tz);
  drehend(b, 0, y0 + 7.55, tz, (u) => {
    u.teil(kasten(0.5, 0.1, 0.12, 0.03), F.dunkel, 0.2, 0.08, 0);
    u.teil(kasten(0.1, 0.34, 0.1, 0.03), F.dunkel, 0.42, 0.22, 0);
    u.teil(zylinder(0.52, 0.1, 0.2, 14), F.huelle, 0.5, 0.42, 0, { rz: -1.0 });
    u.teil(zylinder(0.012, 0.012, 0.4, 4), F.orange, 0.72, 0.56, 0, { rz: -1.0 });
    u.teil(kugel(0.05, 6, 5), F.orange, 0.89, 0.67, 0);
  }, { achse: 'y', tempo: 0.7 });
  // Spitze mit Positionslicht und Funkwellen
  st(b, zylinder(0.016, 0.03, 1.5, 5), 0, y0 + 8.3, tz);
  for (const [t, l] of [[8.3, 0.3], [8.6, 0.2]] as const) st(b, quader(l, 0.014, 0.014), 0, y0 + t, tz);
  blinker(b, 0, y0 + 9.1, tz, 'rot', 1.3, 2.4);
  b.lebendig(0, y0 + 8.85, tz, (u) => cy(u, torus(0.3, 0.012), 0, 0, 0, { rx: PI / 2 }), (obj, t) => {
    const k = (t * 0.6) % 1;
    obj.scale.setScalar(0.3 + k * 1.6);
    obj.position.y = k * 0.25;
  });
  // Abspannseile
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      stab(b, [sx * 0.6, y0 + 5.95, tz + sz * 0.6], [sx * 2.0, y0 + 0.12, tz + sz * 1.8], 0.008, F.tief, { keinSchatten: true }, 4);
      b.teil(kasten(0.18, 0.14, 0.18, 0.03), F.dunkel, sx * 2.0, y0 + 0.07, tz + sz * 1.8);
    }
  // Bodenstation: Schaltschrank, kleine Schüssel, Kabeltrommel
  b.teil(kasten(0.4, 0.7, 0.3, 0.04), F.panel, -1.55, y0 + 0.35, 0.7);
  cy(b, quader(0.24, 0.05, 0.01), -1.55, y0 + 0.55, 0.855);
  ku(b, quader(0.05, 0.05, 0.01), -1.63, y0 + 0.42, 0.855);
  al(b, quader(0.05, 0.05, 0.01), -1.5, y0 + 0.42, 0.855);
  schuessel(b, 1.5, y0 + 0.42, 0.75, 0.34, 0.7, 0.5);
  b.teil(zylinder(0.2, 0.2, 0.05, 10), F.orange, -1.2, y0 + 0.2, 1.35, { rx: PI / 2, ry: 0.4 });
  b.teil(zylinder(0.1, 0.1, 0.2, 8), F.tief, -1.2, y0 + 0.2, 1.35, { rx: PI / 2, ry: 0.4 });
  kreisend(b, 0, y0 + 6.2, tz, 1.55, (u) => drohne(u), { tempo: 0.5, hub: 0.2 });
  const dampf = schlot(b, 0.66, y0 + 1.46, tz - 0.66, 0.3, 0.08);
  return { rauch: [dampf], hoehe: 9.4, zeiger, anker: { turm: TURM } };
};

/** Codehaus = Code-Labor: sechseckiger Rechenkern, Bildschirmwand mit Codezeilen, blinkende Serverschränke, Roboterarm */
const codehaus: Bauer = (b) => {
  deck(b);
  steg(b, 0.75, -0.5, 0.75);
  const y0 = BODEN;
  const cx = -0.5;
  const cz = -0.45;
  const R = 1.3;
  const sechs: TeilOpt = { ry: PI / 6, flach: true };
  b.teil(zylinder(R + 0.12, R + 0.2, 0.2, 6), F.dunkel, cx, y0 + 0.1, cz, sechs);
  b.teil(zylinder(R, R, 1.9, 6), F.huelle, cx, y0 + 1.15, cz, sechs);
  b.teil(zylinder(R + 0.03, R + 0.03, 0.08, 6), F.dunkel, cx, y0 + 1.72, cz, sechs);
  b.teil(zylinder(R + 0.1, R, 0.16, 6), F.dunkel, cx, y0 + 2.16, cz, sechs);
  b.teil(kegel(R + 0.1, 0.9, 6), F.tuerkis, cx, y0 + 2.69, cz, { ...sechs, name: 'dach' });
  // Datenkristall mit Bit-Ring
  drehend(b, cx, y0 + 3.4, cz, (u) => {
    cy(u, ikosaeder(0.17, 0), 0, 0, 0);
    cy(u, torus(0.42, 0.014), 0, -0.05, 0, { rx: PI / 2 });
    for (let i = 0; i < 4; i++) cy(u, kasten(0.08, 0.08, 0.08, 0.01), Math.sin((i * PI) / 2) * 0.42, -0.05, Math.cos((i * PI) / 2) * 0.42);
  }, { achse: 'y', tempo: 1.0 });
  b.licht(cx, y0 + 3.4, cz, 2.0);
  const fl = R * 0.866;
  schleuse(b, cx, cz + fl, 0, { farbe: F.tuerkis });
  anzeige(b, '</> CODE', cx, y0 + 1.36, cz + fl + 0.02, 0, 0.9, 0.2, F.kurs);
  // Bildschirmwand (rechte Schrägfläche)
  b.mit(cx + Math.sin(PI / 3) * fl, y0 + 1.0, cz + Math.cos(PI / 3) * fl, PI / 3, () => {
    b.teil(kasten(1.06, 1.26, 0.06, 0.03), F.tief, 0, 0, 0.02);
    const zeilen: [number, number, number][] = [[0, 0.5, 0], [0.1, 0.32, 1], [0.1, 0.58, 0], [0.2, 0.3, 2], [0.2, 0.44, 0], [0.1, 0.22, 1], [0, 0.4, 0], [0, 0.16, 2]];
    zeilen.forEach(([ein, lang, art], i) => [cy, ku, wm][art]!(b, quader(lang, 0.05, 0.012), -0.44 + ein + lang / 2, 0.47 - i * 0.13, 0.056));
    pulsierend(b, 0.28, -0.44, 0.06, (u) => cy(u, quader(0.07, 0.06, 0.012), 0, 0, 0), { von: 0.05, bis: 1, tempo: 5 });
  });
  b.licht(cx + 1.2, y0 + 1.0, cz + 0.8, 2.0);
  // Fenster auf den übrigen Flächen
  for (const a of [-PI / 3, (-2 * PI) / 3, (2 * PI) / 3, PI]) {
    const px = cx + Math.sin(a) * fl;
    const pz = cz + Math.cos(a) * fl;
    if (a === -PI / 3) for (const d of [-0.28, 0.28]) fenster(b, px + Math.cos(a) * d, y0 + 0.95, pz - Math.sin(a) * d, a, { w: 0.34, h: 0.7, rahmen: F.dunkel });
    else auge(b, px, y0 + 1.05, pz, a, 0.44);
  }
  // Serverschränke mit Lauflicht, Kühlturm
  for (let i = 0; i < 3; i++) {
    const sx = 1.0 + i * 0.5;
    b.teil(kasten(0.44, 1.25, 0.5, 0.04), F.tief, sx, y0 + 0.63, -1.6);
    for (let r = 0; r < 6; r++) for (let c = 0; c < 3; c++) [cy, ku, al][(r * 2 + c + i) % 3 === 2 && (r + c) % 3 ? 2 : (r + c + i) % 2]!(b, quader(0.06, 0.03, 0.01), sx - 0.12 + c * 0.12, y0 + 0.22 + r * 0.17, -1.345);
    b.teil(quader(0.36, 0.012, 0.012), F.dunkel, sx, y0 + 1.16, -1.345);
  }
  pendler(b, 1.5, y0 + 1.33, -1.42, 1.25, (u) => cy(u, kasten(0.22, 0.05, 0.2, 0.02), 0, 0, 0), { tempo: 0.7 });
  b.teil(zylinder(0.26, 0.4, 1.0, 12), F.panel, 1.9, y0 + 0.5, -0.55);
  b.teil(zylinder(0.29, 0.29, 0.06, 12), F.dunkel, 1.9, y0 + 1.0, -0.55);
  stab(b, [1.0, y0 + 0.03, -1.3], [0.45, y0 + 0.03, -0.95], 0.025, F.orange);
  stab(b, [1.5, y0 + 0.03, -1.3], [1.75, y0 + 0.03, -0.85], 0.025, F.orange);
  stab(b, [1.9, y0 + 0.03, -0.2], [1.2, y0 + 0.03, 0.75], 0.02, F.tief);
  // Werkbank mit Roboterarm, Rechner und halbfertigem Roboter
  b.mit(1.3, y0, 1.1, -0.15, () => {
    b.teil(kasten(1.1, 0.06, 0.5, 0.02), F.panel, 0, 0.44, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) st(b, quader(0.04, 0.42, 0.04), sx * 0.48, 0.21, sz * 0.2);
    b.teil(kasten(0.28, 0.02, 0.2, 0.008), F.tief, -0.3, 0.48, 0.05);
    b.teil(kasten(0.28, 0.2, 0.02, 0.008), F.tief, -0.3, 0.57, -0.06, { rx: -0.25 });
    ku(b, quader(0.2, 0.03, 0.006), -0.32, 0.61, -0.055, { rx: -0.25 });
    cy(b, quader(0.14, 0.03, 0.006), -0.35, 0.55, -0.04, { rx: -0.25 });
    b.teil(kasten(0.14, 0.16, 0.12, 0.03), F.huelle2, 0.05, 0.55, 0.05);
    b.teil(kugel(0.07, 8, 6), F.huelle, 0.05, 0.7, 0.05);
    cy(b, quader(0.08, 0.02, 0.01), 0.05, 0.71, 0.115);
    b.teil(zylinder(0.08, 0.1, 0.08, 8), F.dunkel, 0.42, 0.51, 0);
    pendelnd(b, 0.42, 0.55, 0, (u) => {
      u.teil(kasten(0.07, 0.45, 0.07, 0.02), F.orange, 0, 0.22, 0);
      u.teil(kugel(0.055, 8, 6), F.dunkel, 0, 0.45, 0);
      u.teil(kasten(0.36, 0.06, 0.06, 0.02), F.orange, -0.16, 0.45, 0);
      u.teil(kasten(0.04, 0.14, 0.04, 0.01), F.dunkel, -0.33, 0.38, 0);
    }, { achse: 'z', winkel: 0.2, tempo: 1.1 });
  });
  antenne(b, cx + 0.7, y0 + 2.2, cz - 0.6, 0.9);
  return { rauch: [V(1.9, y0 + 1.15, -0.55)], hoehe: 3.9 };
};

/** Atelier = Kunstmodul: Sheddach mit Nordlicht, bunte Kleckse auf der Hülle, Staffelei, Mobile, Malroboter */
const atelier: Bauer = (b) => {
  deck(b);
  steg(b, 0.55, 0.6, 0.75);
  const y0 = BODEN;
  const mx = 0.25;
  const mz = -0.5;
  b.teil(kasten(2.9, 0.18, 2.1, 0.05), F.dunkel, mx, y0 + 0.09, mz);
  b.teil(kasten(2.8, 1.5, 2.0, 0.18), F.huelle, mx, y0 + 0.78, mz);
  const steil = Math.atan2(0.55, 0.465);
  for (let i = 0; i < 3; i++) {
    const tx = mx - 0.93 + i * 0.93;
    b.teil(giebel(0.93, 0.55, 1.96), F.gelb, tx, y0 + 1.5, mz, { name: 'dach' });
    b.teil(quader(0.5, 0.02, 1.6), glas(), tx + 0.2325 + 0.012, y0 + 1.775 + 0.01, mz, { rz: -steil });
    b.teil(quader(0.6, 0.012, 1.7), F.dunkel, tx + 0.2325 + 0.005, y0 + 1.775 + 0.004, mz, { rz: -steil, keinSchatten: true });
  }
  const fz = mz + 1.0;
  schleuse(b, 0.6, fz, 0, { farbe: F.orange });
  fenster(b, -0.55, y0 + 0.86, fz, 0, { w: 1.0, h: 0.72, rahmen: F.dunkel, kreuz: true, bank: true });
  anzeige(b, 'ATELIER', 0.6, y0 + 1.28, fz + 0.02, 0, 0.8, 0.17, '#ffd38a');
  // Farbkleckse und Regenbogenstreifen
  const BUNT = [F.rot, F.orange, F.gelb, F.tuerkis, F.blau];
  for (const [kx, ky, kr, f] of [[1.28, 0.95, 0.16, 0], [1.42, 0.6, 0.11, 2], [1.18, 0.5, 0.08, 4], [1.5, 1.2, 0.09, 3], [1.12, 1.25, 0.06, 1], [-1.02, 0.3, 0.1, 3]] as const) {
    b.teil(kugel(kr, 10, 6), BUNT[f]!, kx, y0 + ky, fz, { sz: 0.1 });
    b.teil(quader(kr * 0.3, kr * 1.5, 0.012), BUNT[f]!, kx + kr * 0.3, y0 + ky - kr * 0.9, fz + 0.004, { keinSchatten: true });
  }
  BUNT.forEach((f, i) => b.teil(quader(1.9, 0.06, 0.012), f, mx + 1.41, y0 + 1.25 - i * 0.07, mz, { ry: PI / 2, keinSchatten: true }));
  BUNT.forEach((f, i) => b.teil(quader(0.9, 0.045, 0.012), f, -0.55, y0 + 0.36 - i * 0.05, fz + 0.004, { keinSchatten: true }));
  for (const fzz of [-0.5, 0.4]) luke(b, mx - 1.41, y0 + 0.85, mz + fzz, -PI / 2, 0.5, 0.5);
  // Staffelei mit Bild der Erde
  b.mit(-1.8, y0, 1.25, 0.55, () => {
    for (const s of [-1, 1]) st(b, quader(0.035, 1.1, 0.035), s * 0.2, 0.54, 0.05, { rz: s * 0.12 });
    st(b, quader(0.035, 1.05, 0.035), 0, 0.5, -0.18, { rx: -0.3 });
    b.teil(kasten(0.62, 0.5, 0.03, 0.01), F.huelle, 0, 0.75, 0.09);
    b.teil(quader(0.54, 0.42, 0.012), F.tief, 0, 0.75, 0.105);
    b.teil(zylinder(0.13, 0.13, 0.012, 14), F.blau, -0.06, 0.72, 0.116, { rx: PI / 2 });
    b.teil(zylinder(0.05, 0.05, 0.014, 8), F.gruen2, -0.09, 0.75, 0.118, { rx: PI / 2 });
    b.teil(zylinder(0.04, 0.04, 0.012, 10), F.gelb, 0.17, 0.88, 0.116, { rx: PI / 2 });
    b.teil(quader(0.2, 0.012, 0.012), F.orange, 0.12, 0.62, 0.116, { rz: 0.5 });
  });
  // Malroboter
  b.teil(zylinder(0.12, 0.15, 0.14, 8), F.dunkel, -1.15, y0 + 0.07, 1.55);
  pendelnd(b, -1.15, y0 + 0.14, 1.55, (u) => {
    u.teil(kasten(0.07, 0.5, 0.07, 0.02), F.huelle2, 0, 0.25, 0);
    u.teil(kasten(0.4, 0.06, 0.06, 0.02), F.huelle2, -0.17, 0.5, 0);
    u.teil(zylinder(0.012, 0.012, 0.2, 4), F.rot, -0.4, 0.5, -0.06, { rx: PI / 2 });
    u.teil(kugel(0.03, 6, 5), F.rot, -0.4, 0.5, -0.17);
  }, { achse: 'y', winkel: 0.22, tempo: 1.3 });
  // Mobile
  st(b, zylinder(0.022, 0.03, 1.55, 6), 1.95, y0 + 0.78, 1.3);
  b.teil(zylinder(0.12, 0.15, 0.06, 8), F.dunkel, 1.95, y0 + 0.03, 1.3);
  drehend(b, 1.95, y0 + 1.55, 1.3, (u) => {
    u.teil(quader(0.7, 0.014, 0.014), F.blau, 0, 0, 0);
    u.teil(quader(0.014, 0.014, 0.5), F.blau, 0, 0.05, 0);
    u.teil(kasten(0.12, 0.12, 0.12, 0.02), F.blau, 0, -0.2, -0.25, { ry: 0.6 });
    u.teil(kugel(0.075, 8, 6), F.rot, 0.35, -0.16, 0);
    u.teil(torus(0.07, 0.02), F.rot, 0, -0.12, 0.25);
    u.teil(kegel(0.08, 0.16, 4), F.gelb, -0.35, -0.2, 0);
    u.teil(kugel(0.045, 6, 5), F.gelb, 0, 0.1, 0);
  }, { achse: 'y', tempo: 0.5 });
  // Skulptur, Farbdosen
  b.teil(kasten(0.4, 0.3, 0.4, 0.03), F.panel, 2.0, y0 + 0.15, -0.2);
  b.teil(torus(0.22, 0.06), F.orange, 2.0, y0 + 0.58, -0.2, { ry: 0.5 });
  b.teil(kugel(0.11, 8, 6), F.tuerkis, 2.0, y0 + 0.92, -0.2);
  BUNT.forEach((f, i) => {
    b.teil(zylinder(0.065, 0.065, 0.14, 8), F.huelle2, -0.75 + i * 0.17, y0 + 0.07, 1.25 + (i % 2) * 0.12);
    b.teil(zylinder(0.055, 0.055, 0.012, 8), f, -0.75 + i * 0.17, y0 + 0.146, 1.25 + (i % 2) * 0.12);
  });
  // Brennofen-Schlot hinter dem Haus
  b.teil(zylinder(0.13, 0.15, 2.3, 8), F.panel, -1.36, y0 + 1.15, -1.25);
  for (const yy of [0.8, 1.6]) st(b, zylinder(0.16, 0.16, 0.05, 8), -1.36, y0 + yy, -1.25);
  return { rauch: [V(-1.36, y0 + 2.45, -1.25)], hoehe: 3.2 };
};

/** kleines Raumschiff, Nase +x (weiß, blaue Schale = „Dach“, Kanzel, Triebwerksglut) */
function schiff(u: Bausatz) {
  u.teil(kasten(1.5, 0.34, 0.5, 0.16), F.huelle, 0, 0, 0);
  u.teil(kegel(0.2, 0.5, 10), F.huelle, 0.95, 0, 0, { rz: -PI / 2, sz: 1.15 });
  u.teil(kasten(0.95, 0.1, 0.52, 0.04), F.blau, -0.1, 0.16, 0, { name: 'dach' });
  u.teil(kasten(0.36, 0.17, 0.34, 0.07), glas(), 0.5, 0.14, 0);
  for (const s of [-1, 1]) {
    u.teil(kasten(0.7, 0.04, 0.62, 0.015), F.huelle, -0.3, -0.05, s * 0.5, { ry: s * 0.35 });
    u.teil(kasten(0.34, 0.045, 0.14, 0.015), F.blau, -0.47, -0.05, s * 0.78, { ry: s * 0.35, name: 'dach' });
    u.teil(zylinder(0.11, 0.13, 0.42, 10), F.blau, -0.68, 0.0, s * 0.22, { rz: PI / 2, name: 'dach' });
    cy(u, zylinder(0.09, 0.09, 0.03, 10), -0.9, 0, s * 0.22, { rz: PI / 2 });
    u.teil(quader(0.5, 0.03, 0.04), F.huelle, 0.05, -0.26, s * 0.2);
    for (const sx of [-0.15, 0.25]) u.teil(quader(0.03, 0.12, 0.03), F.huelle, sx, -0.2, s * 0.2);
  }
  u.teil(kasten(0.34, 0.36, 0.04, 0.015), F.blau, -0.55, 0.32, 0, { rz: 0.45, name: 'dach' });
}

/** Hafen = Raumdock: Landeplatz mit Lauflicht, schwebendes Schiff, Ladekran, Kontrollturm, Kühlmittelrinne */
const hafen: Bauer = (b) => {
  grundplatte(b, { rand: F.deck, flaeche: F.deck2, kante: F.dunkel, fugen: F.dunkel, platten: 6 });
  const y0 = BODEN;
  // Kühlmittelrinne (das „Wasser“ des Hafens)
  b.teil(kasten(4.1, 0.1, 0.5, 0.03), F.dunkel, 0, y0 + 0.03, -1.9);
  ws(b, quader(3.9, 0.02, 0.34), 0, y0 + 0.085, -1.9);
  for (const sx of [-1.2, 0, 1.2]) st(b, quader(0.06, 0.03, 0.5), sx, y0 + 0.1, -1.9);
  // Landeplatz
  const px = 0.25;
  const pz = -0.35;
  const pr = 1.45;
  b.teil(zylinder(pr, pr + 0.06, 0.06, 28), F.panel, px, y0 + 0.03, pz);
  b.teil(torus(pr - 0.14, 0.03), F.gelb, px, y0 + 0.062, pz, { rx: PI / 2 });
  b.teil(torus(0.55, 0.022), F.huelle, px, y0 + 0.062, pz, { rx: PI / 2 });
  for (let i = 0; i < 4; i++) b.teil(quader(0.5, 0.008, 0.07), F.huelle, px + Math.cos((i * PI) / 2 + PI / 4) * 0.92, y0 + 0.064, pz + Math.sin((i * PI) / 2 + PI / 4) * 0.92, { ry: -((i * PI) / 2 + PI / 4), keinSchatten: true });
  for (let i = 0; i < 12; i++) cy(b, zylinder(0.035, 0.035, 0.03, 6), px + Math.sin((i * PI) / 6) * pr, y0 + 0.075, pz + Math.cos((i * PI) / 6) * pr);
  drehend(b, px, y0 + 0.11, pz, (u) => {
    for (let k = 0; k < 3; k++) wm(u, kugel(0.055 - k * 0.012, 6, 5), Math.sin(k * 0.26) * (pr - 0.14), 0, Math.cos(k * 0.26) * (pr - 0.14));
  }, { achse: 'y', tempo: 1.3 });
  cy(b, zylinder(0.3, 0.3, 0.01, 14), px, y0 + 0.066, pz);
  b.licht(px, y0 + 0.3, pz, 2.6);
  wippend(b, px, y0 + 0.8, pz, schiff, { hub: 0.06, schaukel: 0.025, tempo: 1.1, ry: -0.5 });
  // Kontrollturm
  const kx = -1.8;
  const kz = -1.15;
  b.teil(zylinder(0.3, 0.36, 0.12, 8), F.dunkel, kx, y0 + 0.06, kz);
  b.teil(zylinder(0.2, 0.26, 1.6, 8), F.huelle2, kx, y0 + 0.8, kz);
  b.teil(zylinder(0.55, 0.36, 0.5, 8), F.huelle, kx, y0 + 1.85, kz);
  for (let i = 0; i < 8; i++) luke(b, kx + Math.sin((i * PI) / 4 + PI / 8) * 0.44, y0 + 1.9, kz + Math.cos((i * PI) / 4 + PI / 8) * 0.44, (i * PI) / 4 + PI / 8, 0.28, 0.22);
  b.teil(zylinder(0.3, 0.64, 0.24, 8), F.blau, kx, y0 + 2.22, kz, { name: 'dach' });
  antenne(b, kx, y0 + 2.34, kz, 0.7, false);
  blinker(b, kx, y0 + 3.08, kz);
  // Ladekran
  b.teil(kasten(0.5, 0.2, 0.5, 0.04), F.dunkel, 1.95, y0 + 0.1, -1.4);
  b.teil(kasten(0.26, 2.1, 0.26, 0.04), F.gelb, 1.95, y0 + 1.25, -1.4);
  warnband(b, 1.95, y0 + 0.5, -1.265, 0.26, 0, 0.3);
  pendelnd(b, 1.95, y0 + 2.36, -1.4, (u) => {
    u.teil(kasten(1.7, 0.12, 0.14, 0.03), F.gelb, -0.6, 0, 0);
    u.teil(kasten(0.3, 0.2, 0.2, 0.03), F.gelb, 0.25, 0, 0);
    u.teil(quader(0.014, 0.55, 0.014), F.tief, -1.3, -0.3, 0);
    u.teil(kasten(0.14, 0.06, 0.14, 0.01), F.tief, -1.3, -0.58, 0);
    u.teil(kasten(0.34, 0.26, 0.3, 0.03), F.orange, -1.3, -0.74, 0);
  }, { achse: 'y', winkel: 0.3, tempo: 0.3, ry: 0.75 });
  // Treibstofftanks mit Schlauch
  tank(b, -1.85, y0, 0.55, 0.26, 0.5, F.tuerkis);
  tank(b, -1.9, y0, 1.2, 0.2, 0.34, F.huelle);
  stab(b, [-1.6, y0 + 0.2, 0.55], [-1.1, y0 + 0.04, 0.3], 0.03, F.orange);
  stab(b, [-1.1, y0 + 0.04, 0.3], [-0.75, y0 + 0.08, -0.1], 0.03, F.orange);
  // Frachtcontainer mit Münz-Siegel (Krypto-Handel)
  for (const [fx, fy, fz, f, s, ry] of [[1.75, 0, 1.2, F.blau, 1.25, 0.1], [1.3, 0, 1.45, F.huelle2, 1.0, -0.2], [1.72, 0.35, 1.22, F.orange, 0.9, 0.4]] as const) {
    fracht(b, fx, y0 + fy, fz, f, s, ry);
    go(b, zylinder(0.07 * s, 0.07 * s, 0.014, 12), fx + Math.sin(ry) * 0.18 * s - Math.cos(ry) * 0.09 * s, y0 + fy + 0.19 * s, fz + Math.cos(ry) * 0.18 * s + Math.sin(ry) * 0.09 * s, { rx: PI / 2, rz: -ry });
  }
  holo(b, 0.75, y0, 1.55, (u) => {
    wm(u, zylinder(0.13, 0.13, 0.03, 14), 0, 0, 0, { rx: PI / 2 });
    wm(u, torus(0.17, 0.012), 0, 0, 0);
  }, 0.5, 1.2);
  // Docktafel
  for (const s of [-1, 1]) st(b, zylinder(0.02, 0.02, 0.8, 5), -0.75 + s * 0.42, y0 + 0.4, 1.6);
  anzeige(b, 'RAUMDOCK', -0.75, y0 + 0.72, 1.6, 0, 0.9, 0.2);
  for (const sx of [-0.6, 1.0]) {
    b.teil(kasten(0.2, 0.12, 0.14, 0.03), F.dunkel, sx, y0 + 0.06, pz + pr + 0.12);
    b.teil(quader(0.2, 0.03, 0.14), F.gelb, sx, y0 + 0.125, pz + pr + 0.12, { keinSchatten: true });
  }
  return { rauch: [V(-1.85, y0 + 1.2, 0.55)], hoehe: 3.4 };
};

/** E284: Schachhaus = Schach-Modul: Trommel mit Brett-Band und blauer Kuppel, Röhrenmodul, schwebendes Holo-Brett, König-Statue */
const schachhaus: Bauer = (b) => {
  deck(b);
  const y0 = BODEN;
  const mx = -0.85;
  const mz = -0.95;
  const r = 1.05;
  steg(b, mz + r + 0.3, mx, 0.7);
  // Trommel mit Brett-Band (hell/dunkel) unter der Kuppel
  b.teil(zylinder(r + 0.1, r + 0.16, 0.2, 24), F.dunkel, mx, y0 + 0.1, mz);
  b.teil(zylinder(r, r, 1.2, 24), F.huelle, mx, y0 + 0.8, mz);
  b.teil(zylinder(r + 0.03, r + 0.03, 0.06, 24), F.huelle2, mx, y0 + 0.42, mz);
  for (let reihe = 0; reihe < 2; reihe++)
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * PI2;
      b.teil(quader(0.27, 0.13, 0.03), (i + reihe) % 2 ? F.tief : F.huelle, mx + Math.sin(a) * (r + 0.012), y0 + 1.19 + reihe * 0.135, mz + Math.cos(a) * (r + 0.012), { ry: a, keinSchatten: true });
    }
  b.teil(zylinder(r + 0.05, r + 0.05, 0.06, 24), F.dunkel, mx, y0 + 1.43, mz);
  kuppel(b, mx, y0 + 1.46, mz, r - 0.02, F.blau, { sy: 0.8 });
  b.teil(zylinder(0.2, 0.24, 0.1, 10), F.huelle2, mx, y0 + 1.46 + (r - 0.02) * 0.8, mz);
  antenne(b, mx + 0.1, y0 + 2.36, mz, 0.6, false);
  blinker(b, mx + 0.1, y0 + 2.98, mz);
  schleuse(b, mx, mz + r - 0.02, 0, { farbe: F.huelle });
  anzeige(b, 'SCHACH', mx, y0 + 1.03, mz + r + 0.05, 0, 0.6, 0.15);
  for (const a of [-0.75, 0.75]) auge(b, mx + Math.sin(a) * r, y0 + 0.75, mz + Math.cos(a) * r, a, 0.3);
  // Röhrenmodul nach rechts hinten, mit Bullaugen und Dampfschlot
  roehre(b, 0.75, y0 + 0.5, -1.45, 0.4, 1.7, 'x', F.huelle, { spant: F.huelle2 });
  for (const sx of [0.4, 1.1]) {
    b.teil(kasten(0.2, 0.12, 0.5, 0.03), F.dunkel, sx, y0 + 0.06, -1.45);
    auge(b, sx, y0 + 0.5, -1.05, 0, 0.24);
  }
  b.teil(quader(1.3, 0.04, 0.05), F.blau, 0.75, y0 + 0.88, -1.45, { name: 'dach' });
  const rauch = schlot(b, 1.35, y0 + 0.86, -1.5, 0.3, 0.1);
  // Projektor mit schwebendem Holo-Brett vorn rechts
  const px = 0.95;
  const pz = 0.75;
  b.teil(zylinder(0.42, 0.5, 0.14, 16), F.dunkel, px, y0 + 0.07, pz);
  b.teil(zylinder(0.36, 0.36, 0.03, 16), F.huelle2, px, y0 + 0.15, pz);
  cy(b, torus(0.3, 0.02), px, y0 + 0.17, pz, { rx: PI / 2 });
  cy(b, zylinder(0.12, 0.12, 0.02, 12), px, y0 + 0.17, pz);
  for (let k = 0; k < 4; k++) {
    const a = (k * PI) / 2 + PI / 4;
    gl(b, zylinder(0.015, 0.06, 0.62, 5), px + Math.cos(a) * 0.15, y0 + 0.48, pz + Math.sin(a) * 0.15, { rz: Math.cos(a) * 0.35, rx: -Math.sin(a) * 0.35 });
  }
  b.licht(px, y0 + 0.9, pz, 2.2);
  const feld = 0.16;
  wippend(b, px, y0 + 0.88, pz, (u) => {
    u.teil(kasten(feld * 8 + 0.1, 0.03, feld * 8 + 0.1, 0.012), F.dunkel, 0, -0.02, 0);
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 8; j++) {
        const x = -0.56 + i * feld;
        const z = -0.56 + j * feld;
        if ((i + j) % 2) cy(u, quader(feld - 0.012, 0.012, feld - 0.012), x, 0.002, z);
        else u.teil(quader(feld - 0.012, 0.012, feld - 0.012), F.tief, x, 0.002, z, { keinSchatten: true });
      }
    const stellung: [Parameters<typeof schachfigur>[1], number, number, string][] = [
      ['koenig', 6, 7, F.huelle], ['turm', 5, 7, F.huelle], ['bauer', 6, 6, F.huelle], ['springer', 2, 5, F.huelle], ['dame', 3, 4, F.huelle],
      ['koenig', 6, 0, F.orange], ['turm', 0, 0, F.orange], ['bauer', 5, 1, F.orange], ['laeufer', 4, 2, F.orange], ['springer', 5, 2, F.orange],
    ];
    for (const [art, i, j, f] of stellung) schachfigur(u, art, -0.56 + i * feld, 0.008, -0.56 + j * feld, f, 0.42, f === F.orange ? PI : 0);
  }, { hub: 0.05, tempo: 1.1, dreh: 0.25 });
  // König-Statue auf Sockel vorn links (Weißer König im Raumanzug-Weiß)
  b.teil(kasten(0.6, 0.22, 0.6, 0.05), F.dunkel, -1.7, y0 + 0.11, 1.35);
  warnband(b, -1.7, y0 + 0.18, 1.655, 0.6);
  schachfigur(b, 'koenig', -1.7, y0 + 0.22, 1.35, F.huelle, 2.0);
  // Zuschauerbank, Pflanze, Leuchte
  sitzbank(b, 0.95, 1.85, PI);
  pflanze(b, -0.05, y0, 0.55, 0.9);
  leuchte(b, 1.95, -0.35);
  kanister(b, 1.95, y0, 0.25, F.orange, 0.9);
  return { rauch: [rauch], hoehe: 3.2 };
};

const AKZENT = [F.blau, F.orange, F.tuerkis, F.gelb];
/** Jedes weitere Gebäude: Wohnmodul in fünf Bauarten (fest aus rnd), Akzentfarbe zufällig */
const haus: Bauer = (b, g, rnd) => {
  deck(b);
  const y0 = BODEN;
  const form = Math.floor(rnd() * 5) % 5;
  const akzent = AKZENT[Math.floor(rnd() * AKZENT.length) % AKZENT.length]!;
  const name = g.name.toUpperCase().slice(0, 14);
  let dampf = V(0, 2, 0);
  let hoehe = 3;
  let tuerX = 0;
  let tuerZ = 0.6;
  let mast: [number, number, number] = [0, 2, 0];
  if (form === 0) {
    // Röhrenmodul auf Lagern mit farbiger Rückenschale
    const cz = -0.5;
    const cyy = y0 + 0.85;
    for (const s of [-1, 1]) b.teil(kasten(0.5, 0.4, 1.7, 0.06), F.dunkel, s * 0.9, y0 + 0.2, cz);
    roehre(b, 0, cyy, cz, 0.95, 2.9, 'x', F.huelle);
    b.teil(zylinder(1.02, 1.02, 2.2, 16), akzent, 0, cyy + 0.56, cz, { rz: PI / 2, sx: 0.46, name: 'dach' });
    b.teil(kasten(1.0, 1.45, 0.6, 0.12), F.huelle2, 0, y0 + 0.72, cz + 0.95);
    for (const s of [-1, 1]) {
      auge(b, s * 0.98, cyy + 0.12, cz + 0.94, 0, 0.36);
      auge(b, s * 0.55, cyy + 0.12, cz - 0.94, PI, 0.36);
    }
    tuerZ = cz + 1.25;
    dampf = schlot(b, -1.0, cyy + 0.95, cz - 0.2, 0.3, 0.09);
    mast = [1.15, cyy + 0.95, cz];
    hoehe = 2.8;
  } else if (form === 1) {
    // Kuppelhaus
    const cz = -0.4;
    b.teil(zylinder(1.5, 1.56, 0.16, 20), F.dunkel, 0, y0 + 0.08, cz);
    b.teil(zylinder(1.4, 1.4, 0.85, 20), F.huelle, 0, y0 + 0.55, cz);
    b.teil(zylinder(1.43, 1.43, 0.08, 20), F.huelle2, 0, y0 + 0.94, cz);
    kuppel(b, 0, y0 + 0.98, cz, 1.4, akzent, { sy: 0.8 });
    for (let i = 0; i < 3; i++) b.teil(torus(1.41, 0.025), F.huelle, 0, y0 + 0.98, cz, { ry: (i * PI) / 3 + 0.3, sy: 0.8 });
    b.teil(zylinder(0.3, 0.36, 0.12, 10), F.huelle, 0, y0 + 2.12, cz);
    for (const a of [-1.1, 1.1, 2.0, -2.0, PI]) auge(b, Math.sin(a) * 1.4, y0 + 0.58, cz + Math.cos(a) * 1.4, a, 0.36);
    b.teil(kasten(0.95, 1.4, 0.6, 0.12), F.huelle2, 0, y0 + 0.7, cz + 1.4);
    tuerZ = cz + 1.7;
    dampf = schlot(b, 0, y0 + 2.16, cz, 0.22, 0.09);
    mast = [-0.75, y0 + 1.85, cz - 0.4];
    hoehe = 2.9;
  } else if (form === 2) {
    // Containerstapel mit Dachterrasse
    b.teil(kasten(2.96, 0.14, 1.76, 0.04), F.dunkel, 0, y0 + 0.07, -0.55);
    b.teil(kasten(2.9, 1.15, 1.7, 0.1), F.huelle, 0, y0 + 0.62, -0.55);
    for (let i = 0; i < 12; i++) if (i < 1 || i > 5) b.teil(quader(0.03, 0.95, 0.02), F.huelle2, -1.32 + i * 0.24, y0 + 0.62, 0.305, { keinSchatten: true });
    b.teil(kasten(2.94, 0.08, 1.74, 0.03), F.dunkel, 0, y0 + 1.2, -0.55);
    b.teil(kasten(1.7, 1.0, 1.5, 0.1), F.huelle2, -0.55, y0 + 1.74, -0.6);
    b.teil(kasten(1.95, 0.1, 1.75, 0.04), akzent, -0.55, y0 + 2.32, -0.6, { rx: 0.08, name: 'dach' });
    for (const fx of [-0.95, -0.2]) luke(b, fx, y0 + 1.78, 0.15, 0, 0.42, 0.42);
    luke(b, 0.75, y0 + 0.7, 0.3, 0, 0.8, 0.44);
    luke(b, -1.41, y0 + 1.78, -0.6, -PI / 2, 0.6, 0.4);
    // Terrasse
    for (const [ax, az, bx, bz] of [[0.35, 0.28, 1.42, 0.28], [1.42, 0.28, 1.42, -1.38], [1.42, -1.38, 0.35, -1.38]] as const) stange(b, [ax, y0 + 1.52, az], [bx, y0 + 1.52, bz], 0.014);
    for (const [px, pz] of [[0.9, 0.28], [1.42, 0.28], [1.42, -0.55], [1.42, -1.38], [0.9, -1.38]] as const) st(b, quader(0.025, 0.3, 0.025), px, y0 + 1.38, pz);
    pflanze(b, 1.1, y0 + 1.24, -1.0, 0.9, true);
    b.teil(kasten(0.3, 0.05, 0.3, 0.02), akzent, 0.8, y0 + 1.44, -0.2);
    st(b, zylinder(0.02, 0.02, 0.2, 5), 0.8, y0 + 1.34, -0.2);
    // Leiter
    for (const s of [-1, 1]) st(b, quader(0.02, 1.1, 0.02), 1.48, y0 + 0.7, -0.9 + s * 0.12);
    for (let i = 0; i < 5; i++) st(b, quader(0.02, 0.02, 0.24), 1.48, y0 + 0.3 + i * 0.2, -0.9);
    tuerX = -0.65;
    tuerZ = 0.3;
    dampf = schlot(b, -1.1, y0 + 2.3, -1.0, 0.3, 0.09);
    mast = [-0.2, y0 + 2.36, -1.0];
    hoehe = 3.3;
  } else if (form === 3) {
    // Kapselturm mit Ringbalkon und Anbau
    const cx = 0.35;
    const cz = -0.5;
    b.teil(zylinder(1.05, 1.12, 0.16, 16), F.dunkel, cx, y0 + 0.08, cz);
    b.teil(zylinder(0.92, 0.92, 2.5, 16), F.huelle, cx, y0 + 1.4, cz);
    for (const yy of [0.5, 2.5]) b.teil(zylinder(0.945, 0.945, 0.07, 16), F.huelle2, cx, y0 + yy, cz);
    b.teil(zylinder(1.25, 1.1, 0.08, 16), F.panel, cx, y0 + 1.5, cz);
    st(b, torus(1.22, 0.014), cx, y0 + 1.8, cz, { rx: PI / 2 });
    for (let i = 0; i < 10; i++) st(b, quader(0.022, 0.28, 0.022), cx + Math.sin((i * PI) / 5) * 1.22, y0 + 1.67, cz + Math.cos((i * PI) / 5) * 1.22);
    b.teil(zylinder(0.36, 1.0, 0.62, 16), akzent, cx, y0 + 2.96, cz, { name: 'dach' });
    b.teil(zylinder(0.3, 0.36, 0.1, 10), F.huelle, cx, y0 + 3.3, cz);
    for (const [a, yy] of [[0.9, 0.95], [-0.9, 0.95], [0, 2.1], [1.3, 2.1], [-1.3, 2.1], [2.5, 1.0], [-2.5, 2.1]] as const) auge(b, cx + Math.sin(a) * 0.92, y0 + yy, cz + Math.cos(a) * 0.92, a, 0.34);
    roehre(b, -1.35, y0 + 0.58, -0.75, 0.52, 1.2, 'z', F.huelle2, { spant: F.panel });
    b.teil(kasten(0.6, 0.5, 0.5, 0.08), F.huelle2, -0.75, y0 + 0.5, -0.75);
    auge(b, -1.35, y0 + 0.66, -0.12, 0, 0.36);
    tuerX = cx;
    tuerZ = cz + 0.92;
    dampf = schlot(b, -1.35, y0 + 1.05, -1.0, 0.3, 0.08);
    mast = [cx, y0 + 3.35, cz];
    hoehe = 4.2;
  } else {
    // Wohnblock mit Tonnendach und Gewächshaus-Kuppel
    const hx = -0.8;
    const hz = -0.55;
    b.teil(kasten(1.86, 0.14, 1.96, 0.04), F.dunkel, hx, y0 + 0.07, hz);
    b.teil(kasten(1.8, 1.35, 1.9, 0.16), F.huelle, hx, y0 + 0.7, hz);
    b.teil(zylinder(0.97, 0.97, 1.74, 16), akzent, hx, y0 + 1.32, hz, { rx: PI / 2, sx: 0.96, sy: 1, sz: 1, name: 'dach' });
    for (const s of [-1, 1]) b.teil(kugel(0.94, 14, 8), F.huelle2, hx, y0 + 1.32, hz + s * 0.87, { sz: 0.1 });
    luke(b, hx - 0.91, y0 + 0.75, hz, -PI / 2, 0.7, 0.44);
    auge(b, hx, y0 + 1.75, hz + 0.96, 0, 0.36);
    // Gewächshaus
    const gx = 1.15;
    const gz = -0.5;
    b.teil(zylinder(1.02, 1.08, 0.3, 16), F.huelle2, gx, y0 + 0.15, gz);
    cy(b, zylinder(1.03, 1.03, 0.03, 16), gx, y0 + 0.22, gz);
    b.teil(zylinder(0.92, 0.92, 0.04, 16), F.dunkel, gx, y0 + 0.3, gz);
    for (const [px, pz, s] of [[0, 0, 1.3], [0.45, 0.2, 0.9], [-0.4, 0.3, 1.0], [-0.2, -0.45, 0.8], [0.4, -0.4, 1.0]] as const) {
      (s > 0.95 ? gr : gd)(b, ikosaeder(0.24 * s, 1), gx + px, y0 + 0.45 + s * 0.12, gz + pz);
      if (s > 1.2) {
        b.teil(zylinder(0.03, 0.04, 0.5, 5), F.dunkel, gx + px, y0 + 0.55, gz + pz);
        gr(b, ikosaeder(0.3, 1), gx + px, y0 + 0.95, gz + pz);
      }
    }
    b.teil(kugel(0.04, 6, 5), F.rot, gx + 0.3, y0 + 0.62, gz + 0.38);
    b.teil(kugel(0.04, 6, 5), F.gelb, gx - 0.45, y0 + 0.66, gz + 0.1);
    gl(b, halbkugel(1.0, 18), gx, y0 + 0.3, gz);
    for (let i = 0; i < 2; i++) st(b, torus(1.0, 0.014), gx, y0 + 0.3, gz, { ry: (i * PI) / 2 + 0.4 });
    b.teil(kasten(0.5, 0.5, 0.4, 0.08), F.huelle2, 0.12, y0 + 0.4, gz);
    tuerX = hx;
    tuerZ = hz + 0.95;
    dampf = schlot(b, hx - 0.4, y0 + 2.2, hz - 0.3, 0.25, 0.08);
    mast = [hx + 0.4, y0 + 2.26, hz - 0.3];
    hoehe = 3.0;
  }
  schleuse(b, tuerX, tuerZ, 0, { farbe: akzent });
  anzeige(b, name, tuerX, y0 + 1.25, tuerZ + 0.03, 0, Math.min(1.0, 0.3 + name.length * 0.07), 0.15);
  steg(b, tuerZ + 0.02, tuerX, 0.7);
  // Leben am Haus: Positionslicht, dazu Sonnenfolger oder Radar; manchmal die Stationskatze
  antenne(b, mast[0], mast[1], mast[2], 0.7, false);
  blinker(b, mast[0], mast[1] + 0.74, mast[2], rnd() < 0.5 ? 'rot' : 'cyan', 1, 2 + rnd() * 2);
  const ex = tuerX > 0.2 ? -1.75 : 1.75;
  if (rnd() < 0.55) sonnenfolger(b, ex, y0, 1.2, 0.7, 0.5, tuerX > 0.2 ? 0.4 : -0.4, -0.6, 0.7);
  else {
    tank(b, ex, y0, 1.15, 0.2, 0.34, akzent);
    radar(b, ex * 0.98, y0 + 0.95, 1.15, 0.45, 1.4);
  }
  leuchte(b, tuerX + (tuerX > 0.2 ? 0.75 : -0.75), Math.min(1.7, tuerZ + 0.55), 0.95);
  const fx = tuerX > 0.2 ? 1.95 : -1.95;
  if (rnd() < 0.6) pflanze(b, fx, y0, 1.55, 1.0, rnd() < 0.5);
  else fracht(b, fx, y0, 1.5, akzent, 0.9, 0.4);
  if (rnd() < 0.45) kleintier(b, tuerX + (tuerX > 0.2 ? -0.7 : 0.7), 1.55, rnd() < 0.6 ? 'katze' : 'hund', rnd() < 0.5 ? F.orange : F.panel, { y0, ry: rnd() * 6, zweit: F.dunkel });
  return { rauch: [dampf], hoehe: hoehe + 0.8 };
};

/** Baustelle: Gitterrahmen eines künftigen Moduls, halbe Hülle, Bauroboter mit Platte, Schweißfunken, Absperrung */
const baustelle: Bauer = (b) => {
  grundplatte(b, { rand: F.deck, flaeche: F.deck2, kante: F.dunkel, fugen: F.dunkel, platten: 5 });
  const y0 = BODEN;
  const xs = [-1.2, 0, 1.2];
  const zs = [-1.35, -0.2];
  for (const x of xs) for (const z of zs) st(b, quader(0.07, 2.25, 0.07), x, y0 + 1.12, z);
  for (const yy of [1.12, 2.22]) {
    for (const z of zs) st(b, quader(2.47, 0.06, 0.06), 0, y0 + yy, z);
    for (const x of xs) st(b, quader(0.06, 0.06, 1.2), x, y0 + yy, -0.775);
  }
  stange(b, [-1.2, y0 + 1.12, -1.35], [0, y0 + 2.22, -1.35], 0.022);
  stange(b, [1.2, y0 + 1.12, -1.35], [0, y0 + 2.22, -1.35], 0.022);
  stange(b, [0, y0, -0.2], [1.2, y0 + 1.12, -0.2], 0.022);
  stange(b, [1.2, y0, -1.35], [1.2, y0 + 1.12, -0.2], 0.022);
  // halbe Hülle
  b.teil(kasten(1.15, 1.0, 0.06, 0.03), F.huelle, -0.6, y0 + 0.58, -0.16);
  b.teil(kasten(0.06, 1.0, 1.1, 0.03), F.huelle, -1.24, y0 + 0.58, -0.775);
  b.teil(kasten(1.15, 1.0, 0.06, 0.03), F.huelle2, -0.6, y0 + 0.58, -1.39);
  b.teil(kasten(1.15, 1.0, 0.06, 0.03), F.huelle2, 0.6, y0 + 0.58, -1.39);
  b.teil(kasten(0.06, 0.95, 1.1, 0.03), F.huelle, -1.24, y0 + 1.68, -0.775);
  auge(b, -0.6, y0 + 0.62, -0.13, 0, 0.36);
  // Arbeitsbühne
  b.teil(kasten(1.2, 0.05, 1.12, 0.01), F.panel, 0.6, y0 + 1.17, -0.775);
  warnband(b, 0.6, y0 + 1.2, -0.2, 1.2, 0, 0.07, 0.08);
  b.teil(kasten(0.3, 0.2, 0.22, 0.03), F.rot, 0.95, y0 + 1.3, -0.95);
  flamme(b, 0.02, y0 + 1.16, -0.2, { s: 0.5, farbe: '#dff6ff', glut: F.cyan, kern: '#ffffff', licht: 1.4 });
  // Bauroboter mit Kranarm
  b.teil(kasten(0.6, 0.24, 0.5, 0.05), F.gelb, 1.7, y0 + 0.26, 0.65);
  for (const s of [-1, 1]) b.teil(kasten(0.7, 0.16, 0.14, 0.06), F.tief, 1.7, y0 + 0.08, 0.65 + s * 0.25);
  al(b, kugel(0.035, 6, 5), 1.92, y0 + 0.42, 0.8);
  pendelnd(b, 1.7, y0 + 0.4, 0.65, (u) => {
    u.teil(kasten(0.1, 1.35, 0.1, 0.03), F.gelb, -0.17, 0.65, 0, { rz: 0.25 });
    u.teil(kasten(0.95, 0.08, 0.08, 0.02), F.gelb, -0.78, 1.3, 0);
    u.teil(quader(0.012, 0.34, 0.012), F.tief, -1.2, 1.12, 0);
    u.teil(kasten(0.5, 0.4, 0.04, 0.01), F.huelle, -1.2, 0.76, 0);
  }, { achse: 'y', winkel: 0.35, tempo: 0.35, ry: -0.5 });
  kreisend(b, 0, y0 + 2.85, -0.7, 1.3, (u) => drohne(u, F.gelb), { tempo: 0.7, hub: 0.15 });
  // Absperrung
  for (const sx of [-1.15, 0, 1.15]) {
    b.teil(kasten(0.14, 0.06, 0.2, 0.02), F.dunkel, sx, y0 + 0.03, 1.5);
    st(b, quader(0.04, 0.5, 0.04), sx, y0 + 0.28, 1.5);
  }
  warnband(b, 0, y0 + 0.44, 1.5, 2.36, 0, 0.1, 0.03);
  for (const sx of [-1.15, 1.15]) blinker(b, sx, y0 + 0.59, 1.5, 'warm', 1.1, 2.6);
  schild(b, 'IM BAU', 0, y0 + 0.72, 1.5, 0, 0.7, 0.2, { grund: F.gelb, schrift: F.tief, rahmen: F.dunkel });
  // Material
  for (let r = 0; r < 2; r++) for (let i = 0; i < 3 - r; i++) st(b, zylinder(0.07, 0.07, 0.9, 8), -1.75 + i * 0.15 + r * 0.075, y0 + 0.07 + r * 0.13, 0.75, { rx: PI / 2 });
  for (let i = 0; i < 3; i++) b.teil(kasten(0.6, 0.04, 0.45, 0.01), i % 2 ? F.huelle : F.huelle2, 0.3, y0 + 0.03 + i * 0.045, 0.6, { ry: i * 0.12 });
  fracht(b, -0.75, y0, 0.75, F.orange, 1.0, 0.3);
  return { rauch: [], hoehe: 3.2 };
};

const gebaeude: Record<GebaeudeArt, Bauer> = { rathaus, uni, bibliothek, post, marktplatz, corpshaus, bank, boerse, einkaufsladen, kirchturm, codehaus, atelier, hafen, schachhaus, haus, baustelle };

// ---- Deko -----------------------------------------------------------------------------------------------

/** fester Zufall aus dem Ort (Deko sieht nach jedem Umbau gleich aus) */
function ortZufall(x: number, z: number) {
  let s = Math.abs(Math.round(x * 8) * 73856093 + Math.round(z * 8) * 19349663) % 2147483646 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
/** kleine Schleuse für Wohnkapseln */
const luk = (b: Bausatz, x: number, z: number, farbe: string) => schleuse(b, x, z, 0, { y0: 0.05, w: 0.42, h: 0.68, farbe, rampe: false });

const deko: Record<DekoArt, DekoBauer> = {
  // Wohnkapsel (2 × 2 Felder) in vier Bauarten
  haeuschen: (b, x, z, ry) => {
    const rnd = ortZufall(x, z);
    const art = Math.floor(rnd() * 4) % 4;
    const akzent = AKZENT[Math.floor(rnd() * 4) % 4]!;
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(2.3, 0.06, 2.3, 0.02), F.deck, 0, 0.03, 0);
      for (const s of [-1, 1]) cy(b, quader(0.03, 0.008, 0.5), s * 0.3, 0.064, 0.88);
      if (art === 0) {
        // Kuppel
        b.teil(zylinder(0.88, 0.94, 0.5, 14), F.huelle, 0, 0.3, -0.15);
        b.teil(zylinder(0.91, 0.91, 0.07, 14), F.huelle2, 0, 0.55, -0.15);
        kuppel(b, 0, 0.58, -0.15, 0.88, akzent, { sy: 0.78 });
        for (let i = 0; i < 2; i++) b.teil(torus(0.885, 0.02), F.huelle, 0, 0.58, -0.15, { ry: i * (PI / 2) + 0.4, sy: 0.78 });
        b.teil(kasten(0.66, 0.92, 0.5, 0.1), F.huelle2, 0, 0.5, 0.62);
        luk(b, 0, 0.87, akzent);
        for (const a of [-1.2, 1.2, 2.4, -2.4]) auge(b, Math.sin(a) * 0.9, 0.36, -0.15 + Math.cos(a) * 0.9, a, 0.26);
        antenne(b, 0, 1.26, -0.15, 0.5);
      } else if (art === 1) {
        // Röhre
        for (const s of [-1, 1]) b.teil(kasten(0.3, 0.3, 1.1, 0.05), F.dunkel, s * 0.55, 0.18, -0.2);
        roehre(b, 0, 0.66, -0.2, 0.6, 1.75, 'x', F.huelle, { n: 3 });
        b.teil(zylinder(0.66, 0.66, 1.3, 14), akzent, 0, 1.0, -0.2, { rz: PI / 2, sx: 0.48, name: 'dach' });
        b.teil(kasten(0.64, 0.96, 0.45, 0.1), F.huelle2, 0, 0.52, 0.42);
        luk(b, 0, 0.645, akzent);
        for (const s of [-1, 1]) auge(b, s * 0.62, 0.72, 0.385, 0, 0.26);
        antenne(b, -0.75, 1.24, -0.2, 0.45);
      } else if (art === 2) {
        // Container mit Aufbau
        b.teil(kasten(1.8, 0.8, 1.15, 0.08), F.huelle, 0, 0.46, -0.25);
        for (let i = 0; i < 7; i++) if (i !== 1 && i !== 2) b.teil(quader(0.025, 0.66, 0.02), F.huelle2, -0.75 + i * 0.25, 0.46, 0.33, { keinSchatten: true });
        b.teil(kasten(1.9, 0.08, 1.25, 0.03), akzent, 0, 0.9, -0.25, { rx: 0.05, name: 'dach' });
        b.teil(kasten(0.75, 0.5, 0.8, 0.07), F.huelle2, 0.45, 1.17, -0.3);
        b.teil(kasten(0.85, 0.07, 0.9, 0.03), akzent, 0.45, 1.45, -0.3, { rx: 0.05, name: 'dach' });
        luk(b, -0.4, 0.325, akzent);
        luke(b, 0.45, 0.52, 0.33, 0, 0.5, 0.32);
        luke(b, 0.45, 1.18, 0.105, 0, 0.4, 0.24);
        antenne(b, -0.6, 0.95, -0.5, 0.6);
      } else {
        // Kapsel
        b.teil(zylinder(0.7, 0.76, 0.12, 12), F.dunkel, 0, 0.1, -0.15);
        b.teil(zylinder(0.62, 0.66, 1.3, 12), F.huelle, 0, 0.75, -0.15);
        for (const yy of [0.5, 1.2]) b.teil(zylinder(0.665, 0.665, 0.06, 12), F.huelle2, 0, yy, -0.15);
        b.teil(zylinder(0.22, 0.68, 0.46, 12), akzent, 0, 1.63, -0.15, { name: 'dach' });
        b.teil(zylinder(0.2, 0.22, 0.08, 8), F.huelle, 0, 1.9, -0.15);
        luk(b, 0, 0.5, akzent);
        for (const [a, yy] of [[-1.1, 0.85], [1.1, 0.85], [0, 1.2], [2.3, 0.9], [-2.3, 0.9]] as const) auge(b, Math.sin(a) * 0.64, yy, -0.15 + Math.cos(a) * 0.64, a, 0.24);
        antenne(b, 0, 1.94, -0.15, 0.4);
      }
      if (rnd() < 0.5) pflanze(b, 0.82, 0.05, 0.85, 0.75, rnd() < 0.4);
      else kanister(b, -0.85, 0.05, 0.8, akzent, 0.8);
    });
  },
  // Bäumchen im Hydrokultur-Becken
  baum: (b, x, z, _ry, rnd) =>
    b.mit(x, 0, z, rnd() * 6, () => {
      b.teil(zylinder(0.42, 0.48, 0.2, 10), F.huelle2, 0, 0.1, 0);
      cy(b, zylinder(0.435, 0.435, 0.025, 10), 0, 0.15, 0);
      b.teil(zylinder(0.36, 0.36, 0.02, 10), F.dunkel, 0, 0.2, 0);
      b.teil(zylinder(0.05, 0.075, 0.62, 6), F.dunkel, 0, 0.5, 0);
      gr(b, ikosaeder(0.4, 1), 0, 1.02, 0);
      gd(b, ikosaeder(0.28, 1), 0.24, 0.82, 0.1);
      gd(b, ikosaeder(0.25, 1), -0.2, 0.86, -0.12);
      gr(b, ikosaeder(0.22, 1), 0.02, 1.34, 0.02);
    }, 0.9 + rnd() * 0.25),
  // Solarbaum: Mast mit drei Etagen Paneelen
  tanne: (b, x, z, _ry, rnd) =>
    b.mit(x, 0, z, rnd() * 6, () => {
      b.teil(zylinder(0.14, 0.18, 0.1, 8), F.dunkel, 0, 0.05, 0);
      st(b, zylinder(0.035, 0.06, 1.75, 6), 0, 0.9, 0);
      for (let k = 0; k < 3; k++)
        for (let i = 0; i < 4; i++) {
          const a = (i * PI) / 2 + k * 0.7;
          const lang = 0.5 - k * 0.1;
          const r = lang / 2 + 0.04;
          so(b, kasten(lang, 0.02, 0.28 - k * 0.05, 0.006), Math.sin(a) * r, 0.62 + k * 0.46 - 0.05, Math.cos(a) * r, { ry: a - PI / 2, rz: -0.28 });
        }
      cy(b, kugel(0.05, 6, 5), 0, 1.8, 0);
    }, 0.9 + rnd() * 0.25),
  busch: (b, x, z, _ry, rnd) => {
    b.teil(kasten(0.7, 0.16, 0.5, 0.05), F.huelle2, x, 0.08, z);
    for (let i = 0; i < 3; i++) (i % 2 ? gd : gr)(b, ikosaeder(0.2 + rnd() * 0.07, 1), x - 0.2 + i * 0.2, 0.28, z + (rnd() - 0.5) * 0.12);
    b.teil(kugel(0.035, 6, 4), F.rot, x + 0.08, 0.42, z + 0.1);
    b.teil(kugel(0.035, 6, 4), F.rot, x - 0.18, 0.4, z - 0.06);
  },
  // Hochbeet mit Pflanzenlicht
  blumen: (b, x, z, ry, rnd) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(0.98, 0.16, 0.98, 0.04), F.huelle2, 0, 0.08, 0);
      b.teil(quader(0.86, 0.02, 0.86), F.dunkel, 0, 0.165, 0, { keinSchatten: true });
      const bunt = [F.rot, F.gelb, F.orange, F.huelle];
      for (let i = 0; i < 9; i++) {
        const px = -0.28 + (i % 3) * 0.28;
        const pz = -0.28 + Math.floor(i / 3) * 0.28;
        gr(b, ikosaeder(0.09, 0), px, 0.22, pz);
        if (rnd() < 0.75) b.teil(kugel(0.04, 6, 4), bunt[Math.floor(rnd() * 4) % 4]!, px + 0.03, 0.32, pz);
      }
      for (const s of [-1, 1]) st(b, quader(0.025, 0.5, 0.025), s * 0.46, 0.4, -0.46);
      wm(b, quader(0.94, 0.03, 0.04), 0, 0.66, -0.46);
    }),
  laterne: (b, x, z) => {
    leuchte(b, x, z, 1.25, 0);
    cy(b, zylinder(0.035, 0.035, 0.04, 6), x, 0.5, z);
  },
  bank: (b, x, z, ry) => sitzbank(b, x, z, ry, 0),
  // Trinkwasser-Spender: Becken, Glaskugel, pulsierender Strahl
  brunnen: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(zylinder(0.42, 0.48, 0.3, 12), F.huelle, 0, 0.15, 0);
      b.teil(zylinder(0.45, 0.45, 0.05, 12), F.blau, 0, 0.3, 0);
      ws(b, zylinder(0.36, 0.36, 0.02, 12), 0, 0.315, 0);
      b.teil(zylinder(0.07, 0.11, 0.5, 8), F.huelle2, 0, 0.5, 0);
      gl(b, kugel(0.17, 10, 8), 0, 0.86, 0);
      cy(b, kugel(0.07, 8, 6), 0, 0.86, 0);
      pulsierend(b, 0, 0.32, 0, (u) => {
        for (let i = 0; i < 4; i++) ws(u, zylinder(0.012, 0.022, 0.3, 5), Math.sin((i * PI) / 2) * 0.24, 0.15, Math.cos((i * PI) / 2) * 0.24);
      }, { von: 0.4, bis: 1.2, tempo: 2.6, nurY: true });
    }),
  // eingefangener Meteorit mit Kristallen und Probenfähnchen
  felsen: (b, x, z, _ry, rnd) =>
    b.mit(x, 0, z, rnd() * 6, () => {
      b.teil(ikosaeder(0.34, 0), F.dunkel, 0, 0.2, 0, { flach: true, sy: 0.75 });
      b.teil(ikosaeder(0.2, 0), F.tief, 0.28, 0.12, 0.14, { flach: true });
      b.teil(ikosaeder(0.14, 0), F.dunkel, -0.26, 0.08, 0.18, { flach: true });
      for (const [kx, kz, s] of [[0.05, 0.1, 1], [-0.12, -0.05, 0.7], [0.2, -0.1, 0.6]] as const) cy(b, kegel(0.05 * s, 0.24 * s, 5), kx, 0.42 * (0.6 + s * 0.4), kz, { rz: kx * 2 });
      st(b, zylinder(0.008, 0.008, 0.4, 4), -0.3, 0.3, -0.2);
      b.teil(quader(0.12, 0.07, 0.008), F.gelb, -0.24, 0.46, -0.2);
    }, 1 + rnd() * 0.4),
  // Pflanztrog
  hecke: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(FELD * 0.98, 0.24, 0.4, 0.05), F.huelle2, 0, 0.12, 0);
      cy(b, quader(FELD * 0.9, 0.02, 0.41), 0, 0.18, 0);
      gr(b, kasten(FELD * 0.92, 0.32, 0.32, 0.12), 0, 0.38, 0);
      gd(b, kasten(FELD * 0.66, 0.12, 0.26, 0.05), 0, 0.57, 0);
    }),
  // Lagercontainer
  schuppen: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(1.0, 0.72, 0.82, 0.04), F.orange, 0, 0.4, 0);
      for (let i = -3; i <= 3; i++) b.teil(quader(0.02, 0.62, 0.012), F.dunkel, i * 0.14, 0.4, 0.412, { keinSchatten: true });
      for (const s of [-1, 1]) b.teil(kasten(0.06, 0.74, 0.84, 0.02), F.dunkel, s * 0.48, 0.4, 0);
      b.teil(kasten(1.02, 0.05, 0.84, 0.02), F.dunkel, 0, 0.77, 0);
      for (const s of [-1, 1]) st(b, quader(0.02, 0.5, 0.02), s * 0.05, 0.4, 0.425);
      b.teil(quader(0.2, 0.12, 0.012), F.huelle, 0.26, 0.56, 0.418, { keinSchatten: true });
      for (const s of [-1, 1]) b.teil(kasten(0.1, 0.05, 0.84, 0.02), F.tief, s * 0.36, 0.025, 0);
    }),
  // Geländer mit Leuchtstreifen
  zaun: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      for (let i = -1; i <= 1; i++) b.teil(kasten(0.07, 0.56, 0.07, 0.02), F.huelle, i * (FELD / 2 - 0.04), 0.28, 0);
      st(b, quader(FELD, 0.03, 0.03), 0, 0.3, 0);
      b.teil(kasten(FELD, 0.045, 0.06, 0.015), F.huelle2, 0, 0.56, 0);
      cy(b, quader(FELD - 0.1, 0.012, 0.062), 0, 0.53, 0);
    }),
  // Schott mit Warnstreifen
  mauer: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(FELD, 0.14, 0.4, 0.03), F.dunkel, 0, 0.07, 0);
      b.teil(kasten(FELD, 0.7, 0.3, 0.05), F.panel, 0, 0.45, 0);
      for (const s of [-1, 1]) {
        warnband(b, 0, 0.72, s * 0.152, FELD - 0.06, 0, 0.08);
        for (let i = -2; i <= 2; i++) st(b, kugel(0.02, 5, 4), i * 0.26, 0.3, s * 0.152);
      }
      b.teil(kasten(FELD + 0.02, 0.05, 0.34, 0.015), F.huelle2, 0, 0.82, 0);
    }),
  // Rohrpost-Terminal
  briefkasten: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(zylinder(0.1, 0.13, 0.08, 8), F.dunkel, 0, 0.04, 0);
      st(b, zylinder(0.03, 0.035, 0.7, 6), 0, 0.4, 0);
      b.teil(kasten(0.34, 0.3, 0.26, 0.06), F.gelb, 0, 0.88, 0);
      b.teil(kasten(0.22, 0.04, 0.02, 0.008), F.tief, 0, 0.93, 0.132);
      cy(b, quader(0.16, 0.03, 0.01), 0, 0.83, 0.132);
      gl(b, zylinder(0.06, 0.06, 0.34, 8), 0, 1.2, -0.04);
      b.teil(zylinder(0.045, 0.045, 0.12, 8), F.rot, 0, 1.14, -0.04);
      st(b, zylinder(0.07, 0.07, 0.03, 8), 0, 1.38, -0.04);
    }),
  kuebel: (b, x, z) => {
    pflanze(b, x, 0, z, 1.0);
    b.teil(kugel(0.045, 6, 4), F.gelb, x + 0.08, 0.5, z + 0.05);
  },
  // Rohrstapel mit Gasflaschen
  holzstapel: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) (r === 1 ? (bb: Bausatz, g: Geo, px: number, py: number, pz: number, o: TeilOpt) => bb.teil(g, F.panel, px, py, pz, o) : st)(b, zylinder(0.09, 0.09, 0.8, 8), -0.27 + i * 0.18 + r * 0.09, 0.09 + r * 0.16, 0, { rx: PI / 2 });
      for (const s of [-1, 1]) b.teil(kasten(0.06, 0.2, 0.06, 0.01), F.dunkel, s * 0.4, 0.1, 0.25);
      kanister(b, 0.5, 0, 0.3, F.blau, 0.9);
      kanister(b, 0.5, 0, 0.08, F.orange, 0.9);
    }),
  // Wegweiser mit Anzeigen
  wegweiser: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(zylinder(0.09, 0.12, 0.08, 8), F.dunkel, 0, 0.04, 0);
      st(b, zylinder(0.03, 0.035, 1.3, 6), 0, 0.68, 0);
      anzeige(b, 'DOCK →', 0.22, 1.14, 0.02, 0, 0.62, 0.17);
      anzeige(b, '← DECK 1', -0.22, 0.88, 0.02, 0, 0.66, 0.17, '#ffd38a');
      cy(b, kugel(0.05, 6, 5), 0, 1.36, 0);
    }),
  // Drohnen-Nest: sechseckiger Stock, zwei Drohnen kreisen
  bienenstock: (b, x, z) => {
    for (let i = 0; i < 3; i++) b.teil(zylinder(0.24 - i * 0.03, 0.26 - i * 0.03, 0.2, 6), i % 2 ? F.huelle : F.gelb, x, 0.2 + i * 0.2, z, { flach: true });
    b.teil(zylinder(0.2, 0.28, 0.1, 6), F.dunkel, x, 0.05, z, { flach: true });
    b.teil(kegel(0.2, 0.14, 6), F.dunkel, x, 0.77, z, { flach: true });
    for (let i = 0; i < 3; i++) b.teil(zylinder(0.04, 0.04, 0.02, 6), F.tief, x + 0.02, 0.22 + i * 0.2, z + 0.225 - i * 0.027, { rx: PI / 2 });
    b.teil(kasten(0.2, 0.02, 0.14, 0.006), F.panel, x, 0.13, z + 0.3);
    b.lebendig(x, 0.95, z, (u) => {
      for (const s of [-1, 1]) {
        u.teil(kasten(0.07, 0.035, 0.05, 0.01), F.tief, s * 0.36, s * 0.06, 0);
        u.teil(quader(0.12, 0.008, 0.03), F.tief, s * 0.36, s * 0.06 + 0.025, 0);
      }
    }, (obj, t) => {
      obj.rotation.y = t * 1.6;
      obj.position.y = Math.sin(t * 2.3) * 0.06;
    });
  },
  // Kühlbecken
  teich: (b, x, z) => {
    b.teil(zylinder(0.58, 0.62, 0.12, 14), F.huelle2, x, 0.06, z);
    b.teil(zylinder(0.52, 0.52, 0.02, 14), F.dunkel, x, 0.115, z);
    ws(b, zylinder(0.5, 0.5, 0.02, 14), x, 0.125, z);
    cy(b, torus(0.5, 0.012), x, 0.132, z, { rx: PI / 2 });
    so(b, zylinder(0.1, 0.1, 0.012, 8), x + 0.15, 0.14, z - 0.12);
    so(b, zylinder(0.07, 0.07, 0.012, 8), x - 0.2, 0.14, z + 0.1);
    st(b, zylinder(0.035, 0.035, 0.36, 6), x - 0.42, 0.2, z - 0.3);
    st(b, zylinder(0.035, 0.035, 0.22, 6), x - 0.34, 0.37, z - 0.24, { rz: PI / 2, ry: 0.65 });
  },
  // Leuchtpilze im Zuchtkasten
  pilze: (b, x, z, _ry, rnd) => {
    b.teil(kasten(0.8, 0.1, 0.6, 0.03), F.dunkel, x, 0.05, z);
    for (let i = 0; i < 5; i++) {
      const px = x + (rnd() - 0.5) * 0.6;
      const pz = z + (rnd() - 0.5) * 0.4;
      const s = 0.7 + rnd() * 0.7;
      b.teil(zylinder(0.025 * s, 0.035 * s, 0.14 * s, 6), F.huelle, px, 0.1 + 0.07 * s, pz);
      (i % 2 ? ku : cy)(b, halbkugel(0.085 * s, 10), px, 0.1 + 0.13 * s, pz);
    }
  },
  // Vorratsrollen in Goldfolie
  heuballen: (b, x, z, _ry, rnd) =>
    b.mit(x, 0, z, rnd() * 3, () => {
      for (const [bx, by, bz, l] of [[0, 0.24, 0, 0.6], [0.02, 0.24, 0.5, 0.55], [0.01, 0.64, 0.25, 0.5]] as const) {
        go(b, zylinder(0.24, 0.24, l, 12), bx, by, bz, { rz: PI / 2 });
        for (const s of [-1, 1]) b.teil(zylinder(0.247, 0.247, 0.035, 12), F.tief, bx + s * l * 0.28, by, bz, { rz: PI / 2 });
      }
      for (const s of [-1, 1]) b.teil(kasten(0.08, 0.08, 0.9, 0.02), F.dunkel, s * 0.2, 0.03, 0.25);
    }),
};

// ---- Figuren --------------------------------------------------------------------------------------------

const HAUT = ['#f5c9a0', '#e8b088', '#c98d62', '#8d5a3c', '#f2d3b4'];
const HAAR = ['#3a2a20', '#6b4a2c', '#d9b25a', '#1d1d24', '#b5532a', '#c9ccd2'];
const NAVY = '#1f2f55';
const GRAU = '#c9ccd2';

function haare(k: THREE.Object3D, teil: FigurTeil, farbe: string, art: 'kurz' | 'lang' | 'dutt' | 'zopf' | 'zoepfe') {
  teil(k, kugel(0.178, 12, 8), farbe, 0, 0.035, -0.03);
  if (art === 'lang') teil(k, kasten(0.3, 0.26, 0.1, 0.04), farbe, 0, -0.1, -0.12);
  if (art === 'dutt') teil(k, kugel(0.07, 8, 6), farbe, 0, 0.21, -0.08);
  if (art === 'zopf') teil(k, kasten(0.07, 0.26, 0.07, 0.03), farbe, 0, -0.1, -0.19, { rx: 0.3 });
  if (art === 'zoepfe') for (const s of [-1, 1]) teil(k, kugel(0.065, 8, 6), farbe, s * 0.19, 0.0, -0.02);
}
const metall = (teil: FigurTeil, farbe: string) => (e: THREE.Object3D, g: Geo, x: number, y: number, z: number, o: { rx?: number; ry?: number; rz?: number } = {}) => teil(e, g, farbe, x, y, z, { ...o, metall: true });
const licht = (teil: FigurTeil, farbe: string) => (e: THREE.Object3D, g: Geo, x: number, y: number, z: number, o: { rx?: number; ry?: number; rz?: number } = {}) => teil(e, g, farbe, x, y, z, { ...o, leuchten: farbe });

/** Bürgermeister = Kommandant: dunkelblaue Uniform, Schirmmütze mit Abzeichen, Schulterstücke, Orden, kurzer Umhang, Datenpad */
const kommandant = (): Kostuem => ({
  hemd: NAVY,
  hose: '#1a2644',
  schuhe: '#15181f',
  ohneGegenstand: true,
  extras: ({ koerper, arme, beine, kopf }: FigurTeile, teil) => {
    const gold = metall(teil, F.gold);
    haare(kopf, teil, GRAU, 'kurz');
    teil(kopf, zylinder(0.186, 0.18, 0.07, 14), NAVY, 0, 0.145, 0);
    teil(kopf, zylinder(0.22, 0.19, 0.05, 14), F.huelle, 0, 0.205, 0);
    teil(kopf, kasten(0.22, 0.02, 0.14, 0.008), '#15181f', 0, 0.118, 0.15, { rx: 0.25 });
    gold(kopf, zylinder(0.188, 0.188, 0.022, 14), 0, 0.122, 0);
    gold(kopf, kugel(0.032, 8, 6), 0, 0.165, 0.18);
    teil(kopf, kasten(0.15, 0.03, 0.03, 0.012), GRAU, 0, -0.045, 0.165);
    for (const s of [-1, 1]) teil(kopf, quader(0.06, 0.014, 0.01), GRAU, s * 0.06, 0.075, 0.158, { rz: -s * 0.15 });
    // Kragen, Knopfreihen, Gürtel mit Schnalle, Orden, Stern
    teil(koerper, kasten(0.3, 0.05, 0.2, 0.02), F.huelle, 0, 0.735, 0);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) gold(koerper, kugel(0.014, 6, 4), s * 0.045, 0.67 - i * 0.07, 0.113);
    teil(koerper, kasten(0.33, 0.045, 0.23, 0.015), '#15181f', 0, 0.42, 0);
    gold(koerper, kasten(0.06, 0.05, 0.02, 0.008), 0, 0.42, 0.115);
    [F.rot, F.gelb, F.cyan].forEach((f, i) => teil(koerper, quader(0.03, 0.026, 0.01), f, -0.125 + i * 0.032, 0.66, 0.113));
    gold(koerper, zylinder(0.03, 0.03, 0.012, 5), 0.11, 0.655, 0.113, { rx: PI / 2 });
    teil(koerper, quader(0.33, 0.02, 0.012), F.gold, 0, 0.5, 0.112, { rz: 0.0, metall: true });
    // Schulterstücke, Ärmelstreifen
    arme.forEach((a) => {
      gold(a, kasten(0.13, 0.03, 0.13, 0.012), 0, 0.02, 0);
      for (const yy of [-0.22, -0.255]) gold(a, kasten(0.1, 0.014, 0.11, 0.005), 0, yy, 0);
    });
    beine.forEach((bein, i) => gold(bein, quader(0.012, 0.28, 0.035), (i ? 1 : -1) * 0.058, -0.16, 0));
    // kurzer Umhang mit Goldkante
    teil(koerper, kasten(0.36, 0.46, 0.04, 0.02), NAVY, 0, 0.5, -0.135, { rx: 0.08 });
    gold(koerper, quader(0.36, 0.02, 0.045), 0, 0.285, -0.152);
    // Datenpad
    teil(arme[1]!, kasten(0.2, 0.14, 0.02, 0.01), F.tief, 0.02, -0.34, 0.08);
    licht(teil, F.cyan)(arme[1]!, quader(0.16, 0.1, 0.008), 0.02, -0.34, 0.093);
  },
});

/** Agent = Astronaut: Helm mit Visier, Lebenserhaltung, Streifen in der Motorfarbe (api blau, Abo orange); Helfer mit Jetpack und Goldvisier */
const astronaut = (o: { motor: string; helfer: boolean; gebaeude: string }): Kostuem => {
  const farbe = o.motor === 'api' ? F.blau : F.orange;
  let h = 0;
  for (const c of o.gebaeude) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const abz = [F.rot, F.gelb, F.tuerkis, F.gruen2, F.tief][h % 5]!;
  return {
    hemd: F.huelle,
    hose: F.huelle2,
    schuhe: F.panel,
    haut: farbe,
    kopf: false,
    ohneMund: true,
    extras: ({ koerper, arme, beine, kopf }: FigurTeile, teil) => {
      const stahl = metall(teil, F.stahl);
      const gold = metall(teil, F.gold);
      // Helm, Visier (Helfer: Gold), Glanzlicht, Streifen über den Scheitel
      teil(kopf, kugel(0.2, 16, 12), F.huelle, 0, 0.01, 0);
      const visier = o.helfer ? gold(kopf, kugel(0.165, 14, 10), 0, 0.015, 0.075) : teil(kopf, kugel(0.165, 14, 10), '#16233f', 0, 0.015, 0.075, { glanz: true });
      visier.scale.set(1, 0.82, 0.9);
      teil(kopf, kasten(0.065, 0.02, 0.01, 0.004), F.huelle, -0.06, 0.07, 0.204, { rz: 0.5 });
      teil(kopf, kugel(0.012, 5, 4), F.huelle, 0.05, 0.03, 0.218);
      teil(kopf, torus(0.2, 0.016), farbe, 0, 0.01, 0, { ry: PI / 2 });
      stahl(kopf, zylinder(0.13, 0.15, 0.06, 12), 0, -0.17, 0);
      teil(kopf, kasten(0.05, 0.07, 0.08, 0.015), F.dunkel, 0.2, 0.06, 0.02);
      licht(teil, F.cyan)(kopf, quader(0.035, 0.035, 0.01), 0.2, 0.06, 0.065);
      stahl(kopf, zylinder(0.006, 0.006, 0.16, 4), -0.15, 0.24, -0.05);
      licht(teil, F.alarm)(kopf, kugel(0.018, 6, 4), -0.15, 0.33, -0.05);
      // Lebenserhaltung auf dem Rücken
      teil(koerper, kasten(0.28, 0.36, 0.12, 0.04), F.huelle2, 0, 0.6, -0.16);
      teil(koerper, kasten(0.2, 0.05, 0.125, 0.01), farbe, 0, 0.71, -0.162);
      teil(koerper, kasten(0.12, 0.1, 0.02, 0.008), F.dunkel, 0, 0.56, -0.225);
      // Brustkasten mit Knöpfen, Gürtel
      teil(koerper, kasten(0.17, 0.11, 0.04, 0.012), F.panel, 0, 0.6, 0.115);
      teil(koerper, kugel(0.014, 6, 4), F.rot, -0.05, 0.615, 0.138);
      teil(koerper, kugel(0.014, 6, 4), F.gelb, -0.01, 0.615, 0.138);
      licht(teil, F.cyan)(koerper, quader(0.04, 0.025, 0.008), 0.045, 0.615, 0.137);
      teil(koerper, quader(0.11, 0.012, 0.008), F.dunkel, 0, 0.575, 0.137);
      teil(koerper, kasten(0.33, 0.04, 0.23, 0.012), farbe, 0, 0.41, 0);
      stahl(koerper, kasten(0.05, 0.045, 0.02, 0.006), 0, 0.41, 0.115);
      // Schulterkappen, Armstreifen, Gebäude-Abzeichen
      arme.forEach((a, i) => {
        teil(a, kugel(0.07, 8, 6), farbe, 0, 0, 0);
        teil(a, kasten(0.1, 0.03, 0.11, 0.01), farbe, 0, -0.23, 0);
        if (!i) teil(a, quader(0.012, 0.055, 0.055), abz, -0.05, -0.1, 0);
      });
      beine.forEach((bein) => {
        teil(bein, kasten(0.118, 0.05, 0.128, 0.015), farbe, 0, -0.14, 0);
        teil(bein, kasten(0.12, 0.03, 0.13, 0.01), F.dunkel, 0, -0.275, 0);
      });
      if (o.helfer) {
        // Jetpack: zwei Goldtanks mit Düsen und Glut, Steuerarm
        for (const s of [-1, 1]) {
          gold(koerper, zylinder(0.06, 0.06, 0.34, 8), s * 0.2, 0.6, -0.17);
          gold(koerper, kugel(0.06, 8, 6), s * 0.2, 0.77, -0.17);
          teil(koerper, zylinder(0.035, 0.055, 0.07, 8), F.dunkel, s * 0.2, 0.4, -0.17);
          licht(teil, F.cyan)(koerper, kegel(0.04, 0.14, 6), s * 0.2, 0.31, -0.17, { rx: PI });
        }
        teil(koerper, quader(0.03, 0.03, 0.2), F.dunkel, 0.2, 0.62, -0.05);
        gold(kopf, torus(0.2, 0.016), 0, 0.01, 0, { rx: PI / 2 });
      }
    },
  };
};

/** Bewohner der Station: Techniker, Wissenschaftlerin, Kind, Koch, Wartungsroboter, Pilotin, Gärtner, Frachtarbeiter */
function bewohner(i: number, rnd: () => number): Kostuem {
  const typ = [0, 1, 3, 2, 4, 5, 6, 7, 3, 0][i % 10]!;
  const haut = HAUT[Math.floor(rnd() * HAUT.length) % HAUT.length]!;
  const haar = HAAR[Math.floor(rnd() * HAAR.length) % HAAR.length]!;
  switch (typ) {
    case 0: // Techniker im orangen Overall
      return {
        hemd: F.orange,
        hose: F.orange,
        schuhe: F.tief,
        haut,
        extras: ({ koerper, arme, beine, kopf }, teil) => {
          const stahl = metall(teil, F.stahl);
          haare(kopf, teil, haar, 'kurz');
          teil(kopf, zylinder(0.14, 0.186, 0.09, 12), F.blau, 0, 0.15, 0);
          teil(kopf, kasten(0.2, 0.02, 0.13, 0.008), F.blau, 0, 0.11, 0.16, { rx: 0.2 });
          teil(koerper, kasten(0.325, 0.03, 0.225, 0.008), F.huelle, 0, 0.61, 0);
          teil(koerper, kasten(0.1, 0.08, 0.02, 0.008), F.dunkel, 0.08, 0.67, 0.113);
          teil(koerper, kasten(0.34, 0.05, 0.24, 0.012), F.tief, 0, 0.41, 0);
          teil(koerper, kasten(0.07, 0.1, 0.04, 0.01), F.dunkel, -0.12, 0.36, 0.12);
          stahl(koerper, quader(0.02, 0.12, 0.02), 0.12, 0.36, 0.125);
          teil(koerper, kasten(0.05, 0.04, 0.03, 0.008), F.gelb, 0.12, 0.3, 0.125);
          beine.forEach((bein) => teil(bein, kasten(0.118, 0.06, 0.128, 0.015), F.dunkel, 0, -0.15, 0));
          arme.forEach((a) => teil(a, kasten(0.1, 0.03, 0.11, 0.01), F.huelle, 0, -0.2, 0));
          stahl(arme[1]!, quader(0.03, 0.03, 0.24), 0, -0.33, 0.1);
          stahl(arme[1]!, torus(0.035, 0.012), 0, -0.33, 0.24, { rx: PI / 2 });
        },
      };
    case 1: // Wissenschaftlerin im Laborkittel
      return {
        hemd: F.huelle,
        hose: '#34405a',
        schuhe: F.dunkel,
        haut,
        extras: ({ koerper, arme, kopf }, teil) => {
          haare(kopf, teil, haar, 'dutt');
          for (const s of [-1, 1]) teil(kopf, torus(0.04, 0.008), F.tief, s * 0.062, 0.03, 0.165);
          teil(kopf, quader(0.04, 0.008, 0.008), F.tief, 0, 0.03, 0.17);
          teil(koerper, kasten(0.34, 0.2, 0.24, 0.04), F.huelle, 0, 0.3, 0);
          teil(koerper, quader(0.012, 0.5, 0.012), F.huelle2, 0, 0.47, 0.118);
          teil(koerper, kasten(0.16, 0.06, 0.02, 0.01), F.tuerkis, 0, 0.71, 0.108);
          teil(koerper, kasten(0.08, 0.07, 0.015, 0.005), F.huelle2, -0.09, 0.6, 0.115);
          teil(koerper, quader(0.012, 0.06, 0.012), F.rot, -0.105, 0.645, 0.12);
          teil(koerper, quader(0.012, 0.06, 0.012), F.blau, -0.08, 0.645, 0.12);
          teil(koerper, kasten(0.05, 0.06, 0.01, 0.004), F.gelb, 0.1, 0.58, 0.115);
          teil(arme[1]!, kasten(0.18, 0.13, 0.02, 0.01), F.tief, 0.02, -0.33, 0.08);
          licht(teil, F.cyan)(arme[1]!, quader(0.14, 0.09, 0.008), 0.02, -0.33, 0.093);
        },
      };
    case 2: // Koch
      return {
        hemd: F.huelle,
        hose: '#4a5568',
        schuhe: F.tief,
        haut,
        extras: ({ koerper, arme, kopf }, teil) => {
          haare(kopf, teil, haar, 'kurz');
          teil(kopf, zylinder(0.15, 0.16, 0.16, 12), F.huelle, 0, 0.21, 0);
          teil(kopf, kugel(0.19, 10, 8), F.huelle, 0, 0.33, 0);
          teil(kopf, kasten(0.14, 0.03, 0.03, 0.012), haar, 0, -0.045, 0.165);
          teil(koerper, kasten(0.3, 0.42, 0.02, 0.01), F.huelle2, 0, 0.42, 0.115);
          teil(koerper, kasten(0.2, 0.07, 0.2, 0.03), F.rot, 0, 0.73, 0.02);
          for (const s of [-1, 1]) for (let i = 0; i < 2; i++) teil(koerper, kugel(0.014, 6, 4), F.dunkel, s * 0.05, 0.66 - i * 0.07, 0.127);
          const stahl = metall(teil, F.stahl);
          stahl(arme[1]!, zylinder(0.012, 0.012, 0.3, 5), 0.02, -0.3, 0.14, { rx: PI / 2 });
          stahl(arme[1]!, kugel(0.045, 8, 6), 0.02, -0.3, 0.3);
        },
      };
    case 3: // Kind mit Spielzeugrakete
      return {
        hemd: i % 2 ? F.gelb : F.tuerkis,
        hose: F.blau,
        schuhe: F.rot,
        haut,
        groesse: 0.68,
        extras: ({ koerper, arme, kopf }, teil) => {
          haare(kopf, teil, haar, i % 2 ? 'zoepfe' : 'kurz');
          teil(kopf, kugel(0.18, 12, 8), F.rot, 0, 0.06, -0.01).scale.set(1, 0.7, 1);
          teil(kopf, kasten(0.18, 0.02, 0.12, 0.008), F.rot, 0, 0.1, 0.15, { rx: 0.15 });
          for (const s of [-1, 1]) teil(kopf, kugel(0.026, 6, 5), '#f0a890', s * 0.1, -0.035, 0.14);
          teil(koerper, kasten(0.14, 0.14, 0.015, 0.02), F.huelle, 0, 0.58, 0.113);
          teil(koerper, kugel(0.03, 6, 5), F.orange, 0, 0.58, 0.122);
          teil(koerper, kasten(0.24, 0.26, 0.1, 0.04), F.orange, 0, 0.58, -0.15);
          for (const s of [-1, 1]) teil(koerper, quader(0.03, 0.3, 0.012), F.dunkel, s * 0.1, 0.6, 0.113);
          teil(arme[1]!, zylinder(0.04, 0.04, 0.16, 8), F.huelle, 0.02, -0.34, 0.1, { rx: PI / 2 });
          teil(arme[1]!, kegel(0.04, 0.08, 8), F.rot, 0.02, -0.34, 0.22, { rx: PI / 2 });
          for (const s of [-1, 1]) teil(arme[1]!, kasten(0.015, 0.07, 0.06, 0.004), F.rot, 0.02 + s * 0.045, -0.34, 0.04);
        },
      };
    case 4: // Wartungsroboter
      return {
        hemd: F.panel,
        hose: F.dunkel,
        schuhe: F.tief,
        haut: F.dunkel,
        kopf: false,
        ohneMund: true,
        groesse: 0.9,
        extras: ({ koerper, arme, beine, kopf }, teil) => {
          const stahl = metall(teil, F.stahl);
          teil(kopf, kasten(0.3, 0.24, 0.26, 0.07), F.huelle2, 0, 0, 0);
          teil(kopf, kasten(0.24, 0.1, 0.04, 0.03), F.tief, 0, 0.02, 0.118);
          for (const s of [-1, 1]) licht(teil, F.cyan)(kopf, kugel(0.03, 8, 6), s * 0.06, 0.02, 0.135);
          for (const s of [-1, 1]) stahl(kopf, zylinder(0.035, 0.035, 0.04, 8), s * 0.165, 0, 0, { rz: PI / 2 });
          stahl(kopf, zylinder(0.008, 0.008, 0.16, 4), 0.08, 0.2, 0);
          licht(teil, F.alarm)(kopf, kugel(0.025, 6, 5), 0.08, 0.29, 0);
          stahl(kopf, zylinder(0.06, 0.08, 0.06, 8), 0, -0.15, 0);
          teil(koerper, kasten(0.2, 0.14, 0.02, 0.01), F.tief, 0, 0.6, 0.113);
          licht(teil, F.kurs)(koerper, quader(0.04, 0.03, 0.008), -0.05, 0.63, 0.125);
          licht(teil, F.warm)(koerper, quader(0.04, 0.03, 0.008), 0.01, 0.63, 0.125);
          licht(teil, F.cyan)(koerper, quader(0.12, 0.02, 0.008), 0, 0.57, 0.125);
          teil(koerper, kasten(0.33, 0.04, 0.23, 0.01), F.gelb, 0, 0.41, 0);
          arme.forEach((a) => stahl(a, kugel(0.065, 8, 6), 0, 0, 0));
          beine.forEach((bein) => stahl(bein, kugel(0.055, 8, 6), 0, -0.15, 0.02));
          teil(arme[1]!, kasten(0.2, 0.12, 0.1, 0.02), F.rot, 0.02, -0.4, 0.04);
          stahl(arme[1]!, quader(0.1, 0.02, 0.02), 0.02, -0.33, 0.04);
        },
      };
    case 5: // Pilotin mit Fliegerjacke und Kopfhörer
      return {
        hemd: '#5a4636',
        hose: F.tuerkis,
        schuhe: F.tief,
        haut,
        extras: ({ koerper, arme, kopf }, teil) => {
          haare(kopf, teil, haar, 'zopf');
          teil(kopf, torus(0.18, 0.014), F.tief, 0, 0.02, 0, { ry: 0 });
          for (const s of [-1, 1]) teil(kopf, zylinder(0.05, 0.05, 0.04, 8), F.tief, s * 0.175, 0, 0, { rz: PI / 2 });
          teil(kopf, quader(0.012, 0.012, 0.14), F.tief, 0.16, -0.06, 0.07);
          teil(koerper, kasten(0.34, 0.07, 0.24, 0.03), '#e9dcc0', 0, 0.72, 0);
          teil(koerper, kasten(0.2, 0.09, 0.2, 0.03), F.gelb, 0, 0.74, 0.03);
          teil(koerper, quader(0.012, 0.3, 0.012), F.gold, 0, 0.55, 0.113, { metall: true });
          teil(koerper, zylinder(0.035, 0.035, 0.012, 8), F.orange, -0.09, 0.64, 0.113, { rx: PI / 2 });
          teil(koerper, kasten(0.34, 0.05, 0.24, 0.015), '#e9dcc0', 0, 0.4, 0);
          arme.forEach((a) => teil(a, kasten(0.1, 0.04, 0.11, 0.012), '#e9dcc0', 0, -0.26, 0));
          teil(arme[1]!, kugel(0.1, 10, 8), F.huelle, 0.05, -0.36, 0.06);
          teil(arme[1]!, kugel(0.07, 8, 6), '#16233f', 0.05, -0.355, 0.11, { glanz: true });
        },
      };
    case 6: // Gärtner der Hydrokultur
      return {
        hemd: '#8fb8c9',
        hose: '#4a5568',
        schuhe: F.gruen2,
        haut,
        extras: ({ koerper, arme, kopf }, teil) => {
          haare(kopf, teil, haar, 'kurz');
          teil(kopf, zylinder(0.3, 0.3, 0.02, 14), '#e9dcc0', 0, 0.13, 0);
          teil(kopf, zylinder(0.15, 0.17, 0.1, 12), '#e9dcc0', 0, 0.18, 0);
          teil(kopf, zylinder(0.172, 0.172, 0.03, 12), F.gruen2, 0, 0.15, 0);
          teil(kopf, kasten(0.16, 0.1, 0.05, 0.03), haar, 0, -0.1, 0.13);
          teil(koerper, kasten(0.28, 0.44, 0.02, 0.01), F.gruen2, 0, 0.44, 0.115);
          teil(koerper, kasten(0.14, 0.09, 0.02, 0.008), F.gruen, 0, 0.48, 0.125);
          for (const s of [-1, 1]) teil(koerper, quader(0.025, 0.14, 0.012), F.gruen2, s * 0.09, 0.7, 0.113);
          teil(arme[1]!, zylinder(0.06, 0.045, 0.09, 8), F.orange, 0.02, -0.36, 0.08);
          teil(arme[1]!, ikosaeder(0.07, 0), F.gruen, 0.02, -0.27, 0.08);
          teil(arme[1]!, kugel(0.025, 6, 4), F.rot, 0.05, -0.22, 0.09);
        },
      };
    default: // Frachtarbeiter mit Warnweste und Helm
      return {
        hemd: F.gelb,
        hose: '#34405a',
        schuhe: F.tief,
        haut,
        extras: ({ koerper, arme, beine, kopf }, teil) => {
          haare(kopf, teil, haar, 'kurz');
          const helm = teil(kopf, kugel(0.19, 12, 8), F.orange, 0, 0.06, 0);
          helm.scale.set(1, 0.75, 1);
          teil(kopf, kasten(0.2, 0.02, 0.1, 0.008), F.orange, 0, 0.09, 0.17);
          teil(kopf, kasten(0.04, 0.03, 0.3, 0.01), F.huelle, 0, 0.2, 0);
          const stahl = metall(teil, F.stahl);
          for (const yy of [0.5, 0.62]) stahl(koerper, kasten(0.325, 0.025, 0.225, 0.006), 0, yy, 0);
          for (const s of [-1, 1]) stahl(koerper, quader(0.03, 0.2, 0.012), s * 0.09, 0.66, 0.113);
          teil(koerper, kasten(0.33, 0.045, 0.23, 0.012), F.tief, 0, 0.41, 0);
          beine.forEach((bein) => stahl(bein, kasten(0.115, 0.02, 0.125, 0.006), 0, -0.24, 0));
          arme.forEach((a) => teil(a, kugel(0.052, 8, 6), F.dunkel, 0, -0.31, 0));
          teil(arme[1]!, kasten(0.17, 0.22, 0.02, 0.008), '#8a6a42', 0.02, -0.34, 0.08);
          teil(arme[1]!, kasten(0.14, 0.17, 0.008, 0.004), F.huelle, 0.02, -0.345, 0.093);
        },
      };
  }
}

// ---- Fahrzeuge ------------------------------------------------------------------------------------------

/** Achse mit zwei Stollenrädern, die sich drehen (eine Farbe) */
function radachse(b: Bausatz, x: number, y: number, halb: number, r: number, tempo: number) {
  b.lebendig(x, y, 0, (u) => {
    for (const s of [-1, 1]) {
      u.teil(zylinder(r, r, 0.09, 10), F.tief, 0, 0, s * halb, { rx: PI / 2 });
      for (let i = 0; i < 6; i++) u.teil(quader(r * 0.42, r * 0.36, 0.1), F.tief, Math.cos((i * PI) / 3) * r * 0.95, Math.sin((i * PI) / 3) * r * 0.95, s * halb, { rz: (i * PI) / 3 });
    }
  }, (obj, t) => void (obj.rotation.z = -t * tempo));
}
const rover = (farbe: string, i: number) =>
  fahrzeugAus(
    (b) => {
      b.teil(kasten(0.98, 0.07, 0.3, 0.02), F.dunkel, 0, 0.2, 0);
      for (const ax of [-0.35, 0, 0.35]) {
        radachse(b, ax, 0.11, 0.2, 0.1, 9);
        st(b, quader(0.035, 0.1, 0.36), ax, 0.15, 0);
        for (const s of [-1, 1]) b.teil(zylinder(0.045, 0.045, 0.1, 6), F.huelle2, ax, 0.11, s * 0.2, { rx: PI / 2 });
      }
      // Druckkabine mit Frontscheibe
      b.teil(kasten(0.46, 0.25, 0.34, 0.09), farbe, 0.2, 0.36, 0);
      b.teil(kasten(0.2, 0.15, 0.3, 0.06), glas(), 0.36, 0.4, 0);
      b.teil(kasten(0.2, 0.1, 0.35, 0.03), glas(), 0.14, 0.4, 0);
      b.teil(quader(0.47, 0.03, 0.345), F.huelle, 0.2, 0.3, 0);
      for (const s of [-1, 1]) {
        wm(b, kugel(0.03, 6, 5), 0.435, 0.3, s * 0.11);
        al(b, quader(0.012, 0.03, 0.05), -0.492, 0.22, s * 0.11);
      }
      b.teil(kasten(0.34, 0.02, 0.3, 0.006), F.huelle2, 0.16, 0.492, 0);
      so(b, quader(0.3, 0.012, 0.26), 0.16, 0.502, 0);
      if (i % 2) {
        go(b, zylinder(0.13, 0.13, 0.42, 10), -0.25, 0.37, 0, { rz: PI / 2 });
        for (const s of [-1, 1]) b.teil(zylinder(0.137, 0.137, 0.03, 10), F.dunkel, -0.25 + s * 0.13, 0.37, 0, { rz: PI / 2 });
      } else {
        b.teil(kasten(0.2, 0.17, 0.26, 0.02), F.orange, -0.14, 0.32, 0);
        b.teil(kasten(0.2, 0.22, 0.26, 0.02), F.panel, -0.36, 0.345, 0);
        b.teil(quader(0.42, 0.02, 0.03), F.tief, -0.25, 0.46, 0, { keinSchatten: true });
      }
      st(b, zylinder(0.006, 0.006, 0.4, 4), -0.03, 0.65, 0.12);
      blinker(b, -0.03, 0.86, 0.12, 'rot', 0.55, 3 + (i % 3));
    },
    { tick: (obj, t) => ((obj.position.y = Math.abs(Math.sin(t * 6 + i)) * 0.012), void (obj.rotation.z = Math.sin(t * 3 + i) * 0.012)) },
  );
const schweber = (farbe: string, i: number) =>
  fahrzeugAus(
    (b) => {
      b.teil(kasten(1.0, 0.1, 0.4, 0.045), farbe, 0, 0.2, 0);
      b.teil(kasten(0.96, 0.03, 0.36, 0.01), F.dunkel, 0, 0.14, 0);
      for (const sx of [-0.3, 0.3]) cy(b, kasten(0.24, 0.02, 0.26, 0.008), sx, 0.12, 0);
      // Kanzel
      b.teil(kasten(0.22, 0.1, 0.32, 0.04), F.huelle, 0.36, 0.28, 0);
      b.teil(kugel(0.13, 10, 8), glas(), 0.34, 0.33, 0, { sy: 0.8 });
      wm(b, quader(0.012, 0.03, 0.2), 0.502, 0.21, 0);
      // Fracht
      const ladung = [F.orange, F.panel, F.tuerkis, F.gelb];
      b.teil(kasten(0.26, 0.2, 0.3, 0.02), ladung[i % 4]!, -0.02, 0.35, 0);
      b.teil(kasten(0.24, 0.24, 0.3, 0.02), ladung[(i + 1) % 4]!, -0.3, 0.37, 0);
      if (i % 2) b.teil(kasten(0.2, 0.14, 0.22, 0.02), ladung[(i + 2) % 4]!, -0.04, 0.52, 0);
      for (const sx of [-0.3, -0.02]) b.teil(quader(0.03, 0.26, 0.31), F.tief, sx, 0.37, 0, { keinSchatten: true });
      // Gondeln mit Glut
      for (const s of [-1, 1]) {
        b.teil(zylinder(0.05, 0.06, 0.3, 8), F.dunkel, -0.36, 0.2, s * 0.23, { rz: PI / 2 });
        cy(b, zylinder(0.04, 0.04, 0.02, 8), -0.52, 0.2, s * 0.23, { rz: PI / 2 });
        warnband(b, 0.1, 0.2, s * 0.202, 0.4, 0, 0.05);
      }
      // Rundumlicht
      st(b, zylinder(0.012, 0.012, 0.16, 4), 0.2, 0.4, -0.14);
      drehend(b, 0.2, 0.5, -0.14, (u) => {
        wm(u, kasten(0.09, 0.04, 0.03, 0.01), 0.03, 0, 0);
        wm(u, kugel(0.025, 6, 5), 0, 0, 0);
      }, { achse: 'y', tempo: 6 });
    },
    {
      tick: (obj, t) => {
        obj.position.y = 0.07 + Math.sin(t * 2.2 + i) * 0.035;
        obj.rotation.x = Math.sin(t * 1.3 + i) * 0.035;
        obj.rotation.z = Math.sin(t * 1.7 + i) * 0.02;
      },
    },
  );
const transporter = (farbe: string, i: number) =>
  fahrzeugAus(
    (b) => {
      for (const s of [-1, 1]) {
        b.teil(kasten(0.62, 0.14, 0.1, 0.065), F.tief, 0, 0.07, s * 0.17);
        for (const ax of [-0.2, 0, 0.2]) st(b, zylinder(0.04, 0.04, 0.105, 8), ax, 0.07, s * 0.17, { rx: PI / 2 });
      }
      b.teil(kasten(0.52, 0.2, 0.28, 0.06), farbe, -0.02, 0.24, 0);
      b.teil(quader(0.525, 0.03, 0.285), F.huelle, -0.02, 0.2, 0);
      // Pakete auf dem Rücken
      b.teil(kasten(0.22, 0.17, 0.22, 0.02), i % 2 ? F.panel : F.orange, -0.14, 0.42, 0);
      b.teil(kasten(0.15, 0.11, 0.15, 0.02), i % 2 ? F.gelb : F.huelle2, -0.15, 0.56, 0.01, { ry: 0.3 });
      b.teil(quader(0.025, 0.18, 0.225), F.tief, -0.14, 0.425, 0, { keinSchatten: true });
      // Hals und Kopf (schaut sich um)
      st(b, zylinder(0.03, 0.04, 0.14, 6), 0.16, 0.4, 0);
      pendelnd(b, 0.16, 0.47, 0, (u) => {
        u.teil(kasten(0.16, 0.12, 0.2, 0.04), F.huelle2, 0, 0.06, 0);
        u.teil(quader(0.02, 0.06, 0.16), F.tief, 0.075, 0.07, 0);
        for (const s of [-1, 1]) cy(u, quader(0.012, 0.03, 0.035), 0.087, 0.07, s * 0.04);
      }, { achse: 'y', winkel: 0.7, tempo: 1.3 });
      for (const s of [-1, 1]) {
        st(b, quader(0.16, 0.025, 0.025), 0.3, 0.26, s * 0.1);
        b.teil(kasten(0.04, 0.05, 0.05, 0.01), F.dunkel, 0.39, 0.26, s * 0.1);
      }
      wm(b, quader(0.012, 0.03, 0.12), 0.245, 0.2, 0);
      st(b, zylinder(0.005, 0.005, 0.3, 4), -0.26, 0.48, -0.1);
      al(b, kugel(0.02, 6, 4), -0.26, 0.64, -0.1);
    },
    { massstab: 0.8, tick: (obj, t) => ((obj.rotation.x = Math.sin(t * 5 + i) * 0.02), void (obj.position.y = Math.abs(Math.sin(t * 10 + i)) * 0.006)) },
  );

// ---- Gelände --------------------------------------------------------------------------------------------

/** mehrere Grundformen zu EINER Geometrie (für den instanzierten „Wald“) */
function verbunden(teile: [THREE.BufferGeometry, number, number, number, number?, number?][]): THREE.BufferGeometry {
  return mergeGeometries(
    teile.map(([g, x, y, z, ry = 0, rz = 0]) => {
      if (rz) g.rotateZ(rz);
      if (ry) g.rotateY(ry);
      return g.translate(x, y, z);
    }),
    false,
  );
}
const wald = [
  // Antennenmast mit Querträgern und rotem Positionslicht
  {
    anteil: 0.3,
    groesse: [0.7, 1.25] as [number, number],
    teile: [
      { geo: () => verbunden([[new THREE.CylinderGeometry(0.025, 0.06, 2.4, 5), 0, 0, 0], [new THREE.BoxGeometry(0.5, 0.025, 0.025), 0, 0.5, 0], [new THREE.BoxGeometry(0.025, 0.025, 0.36), 0, 0.8, 0], [new THREE.CylinderGeometry(0.16, 0.2, 0.12, 6), 0, -1.14, 0]]), farben: ['#98a2ae', '#aeb8c4', '#8792a0'], y: 1.2 },
      { geo: () => new THREE.SphereGeometry(0.06, 6, 5), farben: [F.alarm], y: 2.44, leuchten: F.alarm },
    ],
  },
  // Solarbaum
  {
    anteil: 0.32,
    groesse: [0.7, 1.15] as [number, number],
    teile: [
      { geo: () => new THREE.CylinderGeometry(0.04, 0.08, 1.5, 5), farben: ['#aeb8c4', '#d2d9e1'], y: 0.75 },
      {
        geo: () => {
          const t: [THREE.BufferGeometry, number, number, number, number?, number?][] = [];
          for (let k = 0; k < 2; k++) for (let i = 0; i < 4; i++) {
            const a = (i * PI) / 2 + k * 0.78;
            const lang = 0.62 - k * 0.16;
            t.push([new THREE.BoxGeometry(lang, 0.025, 0.32 - k * 0.06), Math.cos(a) * (lang / 2 + 0.05), k * 0.5, -Math.sin(a) * (lang / 2 + 0.05), a, -0.3]);
          }
          return verbunden(t);
        },
        farben: [F.solar, '#24489a', '#183270'],
        y: 1.0,
      },
      { geo: () => new THREE.SphereGeometry(0.05, 6, 5), farben: [F.cyan], y: 1.56, leuchten: F.cyan },
    ],
  },
  // Hydrokultur-Kuppel: Sockel, Grün, Rippen
  {
    anteil: 0.28,
    groesse: [0.7, 1.2] as [number, number],
    teile: [
      { geo: () => new THREE.CylinderGeometry(0.5, 0.56, 0.2, 10), farben: ['#d2d9e1', '#eef1f5'], y: 0.1 },
      { geo: () => verbunden([[new THREE.IcosahedronGeometry(0.34, 1), 0, 0, 0], [new THREE.IcosahedronGeometry(0.2, 0), 0.22, -0.08, 0.1], [new THREE.IcosahedronGeometry(0.18, 0), -0.2, -0.1, -0.12]]), farben: [F.gruen, F.gruen2, '#6cc46a'], y: 0.46, flach: true },
      { geo: () => verbunden([[new THREE.TorusGeometry(0.5, 0.018, 4, 14, PI), 0, 0, 0], [new THREE.TorusGeometry(0.5, 0.018, 4, 14, PI), 0, 0, 0, PI / 2], [new THREE.TorusGeometry(0.5, 0.018, 4, 14, PI), 0, 0, 0, PI / 4], [new THREE.TorusGeometry(0.5, 0.018, 4, 14, PI), 0, 0, 0, -PI / 4]]), farben: ['#eef1f5'], y: 0.2 },
    ],
  },
  // Leuchtbake
  {
    anteil: 0.1,
    groesse: [0.8, 1.1] as [number, number],
    teile: [
      { geo: () => new THREE.CylinderGeometry(0.07, 0.11, 0.5, 6), farben: [F.gelb, F.orange], y: 0.25 },
      { geo: () => new THREE.CylinderGeometry(0.06, 0.06, 0.16, 6), farben: [F.cyan], y: 0.58, leuchten: F.cyan },
    ],
  },
];

// ---- Umland ---------------------------------------------------------------------------------------------

function umland(k: UmlandKontext): Umland {
  const { minX, maxX, minZ, maxZ } = k.grenzen;
  const mx = k.mitte.x;
  const mz = k.mitte.z;
  const h = (x: number, z: number) => k.hoehe(x, z);

  // die Erde: Ozean, Kontinente, Wolkenbänder, Lufthülle – dreht sich langsam
  const erdR = 26;
  const erde = himmelskoerper({ farbe: '#2a63c4', r: erdR, pos: [mx - 78, 30, mz - 96], leuchten: 0.5 });
  erde.rotation.z = 0.4;
  const eigen = (m: THREE.Mesh) => ((m.userData.eigen = true), m);
  const landMat = new THREE.MeshStandardMaterial({ color: '#4c9a52', roughness: 1, fog: false, emissive: new THREE.Color('#4c9a52'), emissiveIntensity: 0.4, flatShading: true });
  const sandMat = new THREE.MeshStandardMaterial({ color: '#c9b072', roughness: 1, fog: false, emissive: new THREE.Color('#c9b072'), emissiveIntensity: 0.4, flatShading: true });
  const eisMat = new THREE.MeshStandardMaterial({ color: '#f4f8ff', roughness: 1, fog: false, emissive: new THREE.Color('#f4f8ff'), emissiveIntensity: 0.5, flatShading: true });
  const land: [number, number, number, number, number][] = [
    [0.3, 0.4, 7.5, 5, 0], [0.5, 1.0, 5, 6, 0], [0.75, 0.6, 3.5, 3, 1], [-0.2, 2.2, 6, 8, 0], [0.1, 2.5, 5, 4, 1], [-0.5, 3.6, 4.5, 4, 0],
    [0.45, 4.3, 8, 5, 0], [0.2, 4.9, 4, 5, 1], [-0.45, 5.6, 3.5, 3, 0], [0.7, 3.2, 4, 3, 0], [-0.1, 0.9, 3, 3, 1],
  ];
  for (const [breite, laenge, w, t, sand] of land) {
    const m = eigen(new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), sand ? sandMat : landMat));
    m.position.set(Math.cos(breite) * Math.cos(laenge) * erdR * 0.985, Math.sin(breite) * erdR * 0.985, Math.cos(breite) * Math.sin(laenge) * erdR * 0.985);
    m.lookAt(0, 0, 0);
    m.scale.set(w, t, 1.1);
    erde.add(m);
  }
  // Wolkenfelder
  for (let i = 0; i < 14; i++) {
    const breite = (k.rnd() - 0.5) * 1.9;
    const laenge = k.rnd() * PI2;
    const m = eigen(new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), eisMat));
    m.position.set(Math.cos(breite) * Math.cos(laenge) * erdR * 1.005, Math.sin(breite) * erdR * 1.005, Math.cos(breite) * Math.sin(laenge) * erdR * 1.005);
    m.lookAt(0, 0, 0);
    m.rotateZ(k.rnd() * 3);
    m.scale.set(3 + k.rnd() * 5, 1 + k.rnd() * 1.4, 0.6);
    erde.add(m);
  }
  for (const s of [-1, 1]) {
    const m = eigen(new THREE.Mesh(new THREE.SphereGeometry(erdR * 0.36, 12, 6), eisMat));
    m.position.y = s * erdR * 0.955;
    m.scale.y = 0.25;
    erde.add(m);
  }
  const huelle = eigen(new THREE.Mesh(new THREE.SphereGeometry(erdR * 1.06, 32, 20), new THREE.MeshBasicMaterial({ color: '#7fd0ff', transparent: true, opacity: 0.16, side: THREE.BackSide, fog: false, depthWrite: false })));
  const erdGruppe = new THREE.Group();
  erdGruppe.position.copy(erde.position);
  erde.position.set(0, 0, 0);
  erdGruppe.add(erde, huelle);
  // kleiner Mond dahinter
  const mond = himmelskoerper({ farbe: '#c9ccd2', r: 3.2, pos: [mx + 70, 44, mz - 120], leuchten: 0.45 });

  // Flugkörper auf niedriger Bahn ums Dorf
  const radius = Math.max(maxX - minX, maxZ - minZ) / 2 + 7;
  const satellit = beweglich((b) => {
    go(b, kasten(0.5, 0.5, 0.7, 0.06), 0, 0, 0);
    for (const s of [-1, 1]) {
      st(b, zylinder(0.03, 0.03, 0.4, 5), s * 0.45, 0, 0, { rz: PI / 2 });
      so(b, kasten(1.3, 0.03, 0.6, 0.01), s * 1.3, 0, 0);
      for (let i = -1; i <= 1; i++) b.teil(quader(0.02, 0.035, 0.6), F.huelle2, s * 1.3 + i * 0.33, 0, 0, { keinSchatten: true });
    }
    b.teil(halbkugel(0.26, 10), F.huelle, 0, 0.3, 0.1, { rx: -0.5 });
    al(b, kugel(0.05, 6, 5), 0, -0.3, 0.3);
  }, [0, 0, 0]);
  const kapsel = beweglich((b) => {
    b.teil(zylinder(0.22, 0.5, 0.6, 12), F.huelle, 0, 0, 0, { rz: -PI / 2 });
    b.teil(zylinder(0.5, 0.45, 0.14, 12), F.dunkel, -0.37, 0, 0, { rz: -PI / 2 });
    b.teil(zylinder(0.4, 0.4, 0.5, 10), F.huelle2, -0.68, 0, 0, { rz: PI / 2 });
    b.teil(zylinder(0.505, 0.505, 0.05, 12), F.orange, -0.2, 0, 0, { rz: PI / 2 });
    for (const s of [-1, 1]) so(b, kasten(0.4, 0.02, 0.9, 0.008), -0.7, 0, s * 0.85);
    cy(b, zylinder(0.16, 0.24, 0.12, 8), -0.98, 0, 0, { rz: PI / 2 });
    wm(b, kugel(0.05, 6, 5), 0.2, 0.15, 0);
  }, [0, 0, 0]);
  const frachter = beweglich((b) => {
    b.teil(kasten(1.5, 0.34, 0.5, 0.1), F.huelle2, 0, 0, 0);
    b.teil(kasten(0.4, 0.26, 0.4, 0.1), F.blau, 0.62, 0.22, 0);
    for (let i = 0; i < 3; i++) b.teil(kasten(0.3, 0.26, 0.42, 0.02), [F.orange, F.gelb, F.tuerkis][i]!, -0.5 + i * 0.34, 0.28, 0);
    for (const s of [-1, 1]) cy(b, zylinder(0.08, 0.1, 0.08, 8), -0.78, 0, s * 0.14, { rz: PI / 2 });
    al(b, kugel(0.04, 6, 5), 0, -0.2, 0);
  }, [0, 0, 0]);
  const flieger = k.sparsam ? [satellit] : [satellit, kapsel, frachter];

  return umlandAus(
    (b) => {
      // Reling ums Deck, Schleusentore an den Straßen, Pylone an den Ecken
      ringsum(
        k,
        2.3,
        2.5,
        (x, z, ry, lang, tor) =>
          b.mit(x, h(x, z), z, ry, () => {
            if (tor) {
              for (const s of [-1, 1]) {
                b.teil(kasten(0.34, 1.7, 0.4, 0.08), F.huelle, s * 0.86, 0.85, 0);
                b.teil(kasten(0.36, 0.12, 0.42, 0.03), F.orange, s * 0.86, 1.3, 0);
                cy(b, quader(0.04, 1.0, 0.03), s * 0.68, 0.7, 0.2);
                cy(b, quader(0.04, 1.0, 0.03), s * 0.68, 0.7, -0.2);
              }
              b.teil(kasten(2.1, 0.3, 0.46, 0.08), F.huelle2, 0, 1.82, 0);
              warnband(b, 0, 1.82, 0.232, 1.9, 0, 0.1);
              warnband(b, 0, 1.82, -0.232, 1.9, 0, 0.1);
              al(b, kugel(0.07, 8, 6), 0, 2.03, 0);
              for (const s of [-1, 1]) b.teil(kasten((lang - 2.06) / 2, 0.5, 0.12, 0.03), F.panel, s * (lang / 4 + 0.52), 0.25, 0);
            } else {
              b.teil(kasten(lang, 0.12, 0.3, 0.03), F.dunkel, 0, 0.06, 0);
              for (const s of [-1, 1]) b.teil(kasten(0.1, 0.62, 0.12, 0.03), F.huelle, s * (lang / 2 - 0.05), 0.4, 0);
              b.teil(kasten(lang, 0.06, 0.09, 0.02), F.huelle2, 0, 0.7, 0);
              st(b, quader(lang, 0.03, 0.03), 0, 0.42, 0);
              cy(b, quader(lang - 0.3, 0.02, 0.1), 0, 0.13, 0);
            }
          }),
        (x, z) =>
          b.mit(x, h(x, z), z, 0, () => {
            b.teil(zylinder(0.3, 0.38, 0.3, 8), F.dunkel, 0, 0.15, 0);
            b.teil(zylinder(0.2, 0.24, 1.5, 8), F.huelle, 0, 1.05, 0);
            b.teil(zylinder(0.25, 0.25, 0.1, 8), F.orange, 0, 1.3, 0);
            b.teil(zylinder(0.26, 0.2, 0.1, 8), F.huelle2, 0, 1.85, 0);
            blinker(b, 0, 2.0, 0, 'cyan', 1.6, 2);
          }),
      );

      // Andockring hinten links: großes Rad, dreht sich langsam
      const rx0 = minX - 7.5;
      const rz0 = minZ - 7.5;
      const ry0 = h(rx0, rz0);
      const nabe = 6.2;
      b.mit(rx0, ry0, rz0, PI / 4, () => {
        b.teil(zylinder(1.5, 1.8, 0.5, 10), F.dunkel, 0, 0.25, -0.6);
        b.teil(kasten(1.3, nabe, 0.9, 0.2), F.huelle, 0, nabe / 2, -0.9);
        for (let i = 1; i < 6; i++) b.teil(kasten(1.36, 0.1, 0.96, 0.03), i % 2 ? F.huelle2 : F.orange, 0, i * 1.0, -0.9);
        for (let i = 1; i < 5; i++) for (const s of [-1, 1]) cy(b, quader(0.14, 0.2, 0.02), s * 0.3, i * 1.0 + 0.5, -0.44);
        for (const s of [-1, 1]) stab(b, [s * 2.2, 0, -0.9], [s * 0.6, nabe * 0.7, -0.9], 0.07, F.stahl, { metall: true });
        b.teil(zylinder(0.7, 0.7, 1.6, 12), F.huelle2, 0, nabe, -0.5, { rx: PI / 2 });
        b.lebendig(0, nabe, 0.25, (u) => {
          const R = 4.3;
          u.teil(torus(R, 0.42), F.huelle, 0, 0, 0);
          u.teil(torus(R, 0.1), F.orange, 0, 0, 0.42);
          u.teil(zylinder(0.85, 0.85, 0.7, 12), F.huelle, 0, 0, 0, { rx: PI / 2 });
          u.teil(zylinder(0.5, 0.5, 0.2, 12), F.blau, 0, 0, 0.42, { rx: PI / 2 });
          for (let i = 0; i < 6; i++) {
            const a = (i * PI) / 3;
            u.teil(zylinder(0.14, 0.14, R - 1.1, 6), F.huelle2, Math.cos(a) * (R / 2 + 0.2), Math.sin(a) * (R / 2 + 0.2), 0, { rz: a + PI / 2 });
            const m = a + PI / 6;
            u.teil(kasten(1.5, 1.0, 1.1, 0.16), i % 2 ? F.huelle2 : F.panel, Math.cos(m) * R, Math.sin(m) * R, 0, { rz: m + PI / 2 });
            cy(u, quader(0.9, 0.16, 0.02), Math.cos(m) * R, Math.sin(m) * R, 0.56, { rz: m + PI / 2 });
            al(u, kugel(0.09, 6, 5), Math.cos(a) * (R + 0.46), Math.sin(a) * (R + 0.46), 0);
          }
        }, (obj, t) => void (obj.rotation.z = t * 0.09));
      });

      // angedockte Raumfähre hinten: Startplatz, Versorgungsturm, Triebwerke glimmen
      const sx = mx + 2.5;
      const sz = minZ - 8;
      b.mit(sx, h(sx, sz), sz, -0.25, () => {
        b.teil(zylinder(3.0, 3.2, 0.3, 16), F.dunkel, 0, 0.15, 0);
        b.teil(zylinder(2.7, 2.7, 0.04, 16), F.deck2, 0, 0.31, 0);
        b.teil(torus(2.3, 0.05), F.gelb, 0, 0.33, 0, { rx: PI / 2 });
        for (let i = 0; i < 8; i++) cy(b, kugel(0.08, 6, 5), Math.cos((i * PI) / 4) * 2.85, 0.34, Math.sin((i * PI) / 4) * 2.85);
        // Rumpf
        b.teil(zylinder(0.85, 0.95, 4.2, 14), F.huelle, 0, 3.1, 0);
        b.teil(zylinder(0.3, 0.85, 1.3, 14), F.huelle, 0, 5.85, 0);
        b.teil(kugel(0.3, 10, 8), F.dunkel, 0, 6.5, 0);
        b.teil(zylinder(0.96, 0.96, 0.24, 14), F.orange, 0, 4.3, 0);
        b.teil(zylinder(0.97, 0.97, 0.1, 14), F.blau, 0, 2.0, 0);
        b.teil(kasten(0.9, 0.5, 0.2, 0.08), F.tief, 0, 5.1, 0.72, { rx: -0.2 });
        for (const yy of [2.6, 3.2, 3.8]) b.teil(zylinder(0.14, 0.14, 0.04, 8), F.tief, 0, yy, 0.9, { rx: PI / 2 });
        // Flügel und Leitwerk
        for (const s of [-1, 1]) {
          b.teil(giebel(2.4, 2.6, 0.14), F.huelle2, s * 1.2, 1.1, -0.2, { sx: 0.5 * s });
          b.teil(kasten(0.16, 1.2, 0.5, 0.05), F.orange, s * 1.75, 1.3, -0.2);
        }
        b.teil(kasten(0.14, 1.8, 1.3, 0.04), F.huelle2, 0, 1.9, -1.2, { rx: -0.3 });
        // Triebwerke
        for (const [ex, ez] of [[0, 0.4], [-0.42, -0.25], [0.42, -0.25]] as const) {
          b.teil(zylinder(0.22, 0.36, 0.6, 10), F.dunkel, ex, 0.75, ez);
          pulsierend(b, ex, 0.5, ez, (u) => cy(u, kegel(0.26, 0.5, 8), 0, -0.2, 0, { rx: PI }), { von: 0.7, bis: 1.15, tempo: 3.5 });
        }
        // Versorgungsturm mit Brücke
        for (const [tx, tz] of [[-2.3, -0.5], [-2.3, 0.5], [-3.0, -0.5], [-3.0, 0.5]] as const) st(b, quader(0.08, 5.6, 0.08), tx, 2.8, tz);
        for (let i = 1; i < 6; i++) {
          b.teil(kasten(0.86, 0.06, 1.16, 0.02), F.panel, -2.65, i * 0.95, 0);
          stange(b, [-3.0, i * 0.95 - 0.95, 0.5], [-2.3, i * 0.95, 0.5], 0.03);
        }
        b.teil(kasten(1.5, 0.3, 0.5, 0.06), F.huelle2, -1.6, 4.5, 0);
        warnband(b, -1.6, 4.5, 0.26, 1.4, 0, 0.1);
        blinker(b, -2.65, 5.75, 0, 'rot', 2, 2.4);
        tank(b, 2.4, 0.3, -1.4, 0.5, 1.3, F.huelle2);
        tank(b, 3.0, 0.3, -0.5, 0.4, 1.0, F.orange);
      });

      // Sonnensegel-Feld links: große Paneele folgen der Sonne
      const segel = k.sparsam ? 3 : 5;
      for (let i = 0; i < segel; i++) {
        const z = minZ + ((i + 0.5) / segel) * (maxZ - minZ);
        const x = minX - 5.6 - (i % 2) * 2.4;
        b.mit(x, h(x, z), z, 0, () => {
          b.teil(zylinder(0.4, 0.5, 0.3, 8), F.dunkel, 0, 0.15, 0);
          sonnenfolger(b, 0, 0.3, 0, 2.8, 1.7, PI / 2 + (i % 2) * 0.2, -0.5, 1.9);
        });
      }

      // Funkstation hinten rechts: große Schüssel, Tanks, Leuchtfeuer
      const fx = maxX + 5.5;
      const fz = minZ - 4.5;
      b.mit(fx, h(fx, fz), fz, -0.5, () => {
        b.teil(kasten(2.2, 0.9, 1.8, 0.14), F.huelle, 0, 0.45, 0);
        b.teil(kasten(2.3, 0.1, 1.9, 0.04), F.tuerkis, 0, 0.92, 0);
        for (let i = -1; i <= 1; i++) luke(b, i * 0.6, 0.5, 0.9, 0, 0.4, 0.34);
        st(b, zylinder(0.16, 0.24, 1.2, 8), 0, 1.5, 0);
        pendelnd(b, 0, 2.1, 0, (u) => schuessel(u, 0, 0, 0, 1.4, 0.75, 0), { achse: 'y', winkel: 0.5, tempo: 0.25 });
        tank(b, 1.8, 0, 0.3, 0.45, 1.5, F.huelle2);
        tank(b, 1.8, 0, -0.7, 0.45, 1.2, F.blau);
        antenne(b, -0.8, 0.97, -0.6, 1.6);
      });

      if (!k.sparsam) {
        // ferner Ausleger: Träger mit riesigen Sonnensegeln hinter dem Dorf
        const ax = mx - 3;
        const az = minZ - 17;
        b.mit(ax, h(ax, az), az, 0.12, () => {
          for (const s of [-1, 1]) {
            b.teil(kasten(0.7, 7.5, 0.7, 0.1), F.huelle2, s * 6, 3.75, 0);
            stab(b, [s * 6, 0, 2.2], [s * 6, 5.5, 0], 0.08, F.stahl, { metall: true });
          }
          b.teil(kasten(26, 0.5, 0.5, 0.1), F.huelle, 0, 7.6, 0);
          for (let i = -12; i <= 12; i += 2) stab(b, [i, 7.4, 0.2], [i + 2, 7.8, 0.2], 0.03, F.panel);
          b.lebendig(0, 7.6, 0, (u) => {
            for (let i = 0; i < 6; i++) {
              const px = -11 + i * 4.4;
              for (const s of [-1, 1]) {
                so(u, kasten(3.8, 0.06, 2.6, 0.02), px, 0, s * 1.75);
                go(u, quader(3.9, 0.07, 0.08), px, 0, s * 0.42);
                for (let j = -1; j <= 1; j++) u.teil(quader(0.04, 0.07, 2.6), F.huelle2, px + j * 0.95, 0, s * 1.75, { keinSchatten: true });
              }
            }
          }, (obj, t) => void (obj.rotation.x = -0.5 + Math.sin(t * 0.15) * 0.18));
          for (const s of [-1, 1]) blinker(b, s * 13, 7.95, 0, 'rot', 2.2, 1.6 + s * 0.3);
        });
      }

      // vorn und rechts bleibt es niedrig: Frachtplätze, Landelichter, Kühlbecken
      const plaetze: [number, number, number][] = [
        [maxX + 4.6, mz + 1.5, 0.3],
        [maxX + 4.2, maxZ - 0.5, -0.2],
        [mx - 4, maxZ + 4.6, 0.1],
        [mx + 4.5, maxZ + 4.4, -0.3],
      ];
      plaetze.forEach(([px, pz, ry], i) => {
        if (k.seen.some((s) => Math.hypot(s.x - px, s.z - pz) < s.r + 1.5)) return;
        b.mit(px, h(px, pz), pz, ry, () => {
          b.teil(kasten(2.6, 0.08, 2.0, 0.03), F.deck2, 0, 0.04, 0);
          for (const s of [-1, 1]) warnband(b, 0, 0.085, s * 0.95, 2.5, 0, 0.01, 0.1);
          for (const [cx, cz] of [[-1.2, -0.9], [1.2, -0.9], [-1.2, 0.9], [1.2, 0.9]] as const) cy(b, kugel(0.06, 6, 5), cx, 0.1, cz);
          if (i % 2) {
            fracht(b, -0.6, 0.08, -0.2, F.orange, 1.2, 0.1);
            fracht(b, 0.5, 0.08, 0.2, F.tuerkis, 1.1, -0.3);
            kanister(b, 0.9, 0.08, -0.6, F.gelb, 1.1);
          } else {
            b.teil(zylinder(0.8, 0.86, 0.2, 14), F.huelle2, 0, 0.18, 0);
            ws(b, zylinder(0.7, 0.7, 0.02, 14), 0, 0.285, 0);
            cy(b, torus(0.7, 0.02), 0, 0.29, 0, { rx: PI / 2 });
            kanister(b, -1.0, 0.08, 0.6, F.blau, 1.1);
          }
        });
      });
      // Landelichter als Lauflinie nach vorn hinaus
      for (let i = 0; i < 7; i++) {
        const lx = mx + 0.6;
        const lz = maxZ + 2.9 + i * 0.9;
        for (const s of [-1, 1]) (i % 2 ? cy : wm)(b, kasten(0.16, 0.06, 0.16, 0.02), lx + s * 1.1, h(lx, lz) + 0.04, lz);
      }
    },
    {
      objekte: [erdGruppe, mond, ...flieger],
      tick: (t) => {
        erde.rotation.y = t * 0.02;
        flieger.forEach((f, i) => {
          const tempo = [0.11, -0.075, 0.05][i]!;
          const r = radius + i * 3.5;
          const a = t * tempo + i * 2.1;
          f.position.set(mx + Math.cos(a) * r, 7.5 + i * 1.6 + Math.sin(t * 0.4 + i) * 0.5, mz + Math.sin(a) * r * 0.8);
          f.rotation.y = -a + (tempo > 0 ? -PI / 2 : PI / 2);
          f.rotation.z = Math.sin(t * 0.5 + i) * 0.12;
          if (i === 0) f.rotation.x = t * 0.2;
        });
      },
      nacht: (dunkel) => {
        landMat.emissiveIntensity = 0.4 + dunkel * 0.25;
        sandMat.emissiveIntensity = 0.4 + dunkel * 0.25;
      },
    },
  );
}

// ---- Der Stil -------------------------------------------------------------------------------------------

const raumstation: DorfStil = {
  id: 'raumstation',
  gebaeude,
  deko,
  figur: { agent: astronaut, buergermeister: kommandant, bewohner },
  fahrzeug: (farbe, i) => (i % 3 === 0 ? rover(farbe, i) : i % 3 === 1 ? schweber(farbe, i) : transporter(farbe, i)),
  fahrzeugFarben: [F.huelle, F.orange, F.blau, F.gelb, F.tuerkis, F.rot, F.huelle2, F.panel],
  gelaende: {
    // Deckplatten: je Höhenstufe ein etwas anderer Stahlton
    boden: (h) => ({ farbe: h < 0.25 ? '#566170' : ['#4c5665', '#606b7a', '#525c6b', '#687382'][Math.floor(h * 2.2) % 4]! }),
    ufer: '#d2d9e1',
    see: '#2fb4dc',
    wasserFeld: { oben: '#39b9dc', grund: '#1f6f98', steine: [F.huelle2, F.panel], schilf: null, seerosen: false },
    huegel: 0.22,
    wald,
    waldDichte: 0.3,
    strasse: {
      belag: '#2f3642',
      markierung: '#f2c230',
      zebra: '#eef1f5',
      bordstein: '#aeb8c4',
      // Leuchtstreifen am Rand, Plattenfugen, Bolzen an Kreuzungen
      extra: (b, f) => {
        if (f.grad <= 2) {
          for (const s of [-1, 1]) cy(b, quader(f.ow ? FELD * 0.7 : 0.035, 0.006, f.ow ? 0.035 : FELD * 0.7), f.ow ? 0 : s * 0.5, 0.053, f.ow ? s * 0.5 : 0);
          b.teil(quader(f.ow ? 0.02 : FELD, 0.004, f.ow ? FELD : 0.02), '#222831', 0, 0.052, 0, { keinSchatten: true });
        } else {
          for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) cy(b, zylinder(0.05, 0.05, 0.008, 8), x * 0.5, 0.054, z * 0.5);
          b.teil(torus(0.24, 0.015), '#f2c230', 0, 0.054, 0, { rx: PI / 2, keinSchatten: true });
        }
      },
    },
    blumen: false,
  },
  himmel: {
    tag: '#060914',
    abend: '#150f2a',
    nacht: '#02030a',
    licht: { obenTag: '#e6edff', obenNacht: '#b4c2f2', bodenTag: '#66728c', bodenNacht: '#4a5680', sonne: '#fff7ea', mond: '#b4c8ff' },
    sterne: 'immer',
    wolken: null,
    voegel: null,
    sicht: 1.8,
    fensterLicht: '#ffd38a',
    glas: '#7fd0ea',
    rauch: '#eaf6fb',
  },
  umland,
  wetter: 'aus',
  jahreszeiten: false,
};

export default raumstation;
