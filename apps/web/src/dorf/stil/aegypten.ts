import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { DekoArt } from '@dorf/shared';
import { Bausatz, halbkugel, ikosaeder, kasten, kegel, kugel, pyramide, quader, scheibe, torus, zylinder } from '../bausatz';
import { BODEN, FELD, PLATZ, schachfigur } from '../modelle';
import type { Bauer, DekoBauer, DorfStil, Fahrzeug, FigurTeil, GebaeudeArt, Kostuem, Umland, UmlandKontext } from './typ';
import { drehend, dunkler, felsen, fenster, flamme, grundplatte, heller, kleintier, kreisend, palme, pendelnd, pendler, pulsierend, rad, schild, tier, turmUhr, umlandAus, wehend, wippend } from './teile';

/**
 * E270 – Altes Ägypten: das Rathaus ist der Palast des Pharao mit Pylonen und Kolossen, die Uni das „Haus des Lebens“
 * (Schreiberschule), die Bibliothek ein Papyrus-Archiv unter Tonnengewölben, die Post ein Botenhaus mit Taubenturm, die
 * Bank Schatzkammer und Kornspeicher, die Börse ein Handelshof mit großer Waage, der Kirchturm ein Obelisk-Turm mit Uhr und
 * der Hafen ein Nil-Anleger mit Barke. Der Bürgermeister ist der Pharao, die Agenten Schreiber und Wachen; auf den Wegen
 * ziehen Kamele, Sänften, Streitwagen und Eselkarren. Draußen: Pyramiden, Sphinx, Obelisken-Allee, der Nil, Oasen und die
 * Baustelle einer Pyramide.
 */

const F = {
  sand: '#dfc48c',
  sandHell: '#eedaa9',
  sandDunkel: '#c4a266',
  pflaster: '#d6bd88',
  lehm: '#c99a66',
  lehmHell: '#dbb382',
  lehmDunkel: '#a67a4a',
  kalk: '#f4ead0',
  ton: '#b5653a',
  holz: '#7a5230',
  holzDunkel: '#4c321f',
  schilf: '#c2a85a',
  gold: '#e2b23a',
  tuerkis: '#2aa79b',
  lapis: '#274f9c',
  rot: '#b9452f',
  gruen: '#5f9a48',
  gruenDunkel: '#3f7a3c',
  leinen: '#f5eed9',
  wasser: '#3f9fc0',
  dunkel: '#2a221c',
};
const HAUT = '#c68a5c';
const B = BODEN;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// ---- eigene Grundform: Pyramidenstumpf mit rechteckigem Grundriss (geböschte Mauern, Pylone, Hohlkehlen) ----------------
const stumpfSpeicher = new Map<string, THREE.BufferGeometry>();
/** unten wu × du, oben wo × dob, Höhe h; Mitte im Ursprung */
function stumpf(wu: number, du: number, wo: number, dob: number, h: number) {
  const k = [wu, du, wo, dob, h].map((n) => Math.round(n * 1000)).join(',');
  let g = stumpfSpeicher.get(k);
  if (!g) {
    g = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const oben = p.getY(i) > 0;
      p.setXYZ(i, p.getX(i) * (oben ? wo : wu), p.getY(i) * h, p.getZ(i) * (oben ? dob : du));
    }
    g.computeVertexNormals();
    stumpfSpeicher.set(k, g);
  }
  return g;
}

// ---- Bausteine ------------------------------------------------------------------------------------------

function platz(b: Bausatz, flaeche = F.sandHell, fugen: string | null = F.sand) {
  grundplatte(b, { rand: F.pflaster, flaeche, kante: F.sandDunkel, ...(fugen ? { fugen, platten: 7 } : {}) });
}
/** Plattenweg vom Gehsteig zum Eingang */
function weg(b: Bausatz, z0: number, x = 0, breite = 0.8) {
  const z1 = PLATZ / 2 - 0.32;
  for (let z = z0 + 0.13, i = 0; z < z1; z += 0.27, i++) b.teil(kasten(breite - (i % 2) * 0.06, 0.016, 0.24, 0.006), i % 2 ? F.sand : F.sandDunkel, x, B + 0.012, z, { keinSchatten: true });
}

/** Hohlkehle (ägyptisches Kranzgesims) auf einer Mauerkrone w × d; gibt die Oberkante zurück */
function hohlkehle(b: Bausatz, x: number, y: number, z: number, w: number, d: number, o: { name?: string; h?: number; farbe?: string; streifen?: boolean } = {}) {
  const h = o.h ?? 0.22;
  const f = o.farbe ?? F.sandHell;
  const a = h * 1.3;
  b.teil(kasten(w + 0.07, 0.06, d + 0.07, 0.025), F.sandDunkel, x, y + 0.02, z);
  b.teil(stumpf(w, d, w + a, d + a, h), f, x, y + 0.05 + h / 2, z, { name: o.name });
  b.teil(kasten(w + a + 0.04, 0.06, d + a + 0.04, 0.02), f, x, y + 0.08 + h, z, { name: o.name });
  if (o.streifen !== false) {
    // bemalte Blattstreifen vorn und an den Seiten
    const n = Math.max(3, Math.round(w / 0.2));
    for (let i = 0; i < n; i++) b.teil(quader((w / n) * 0.42, h * 0.82, 0.012), [F.tuerkis, F.rot, F.lapis][i % 3]!, x - w / 2 + ((i + 0.5) * w) / n, y + 0.05 + h / 2, z + d / 2 + a / 4 + 0.006, { rx: 0.57, keinSchatten: true });
    const m = Math.max(3, Math.round(d / 0.2));
    for (const s of [-1, 1])
      for (let i = 0; i < m; i++) b.teil(quader(0.012, h * 0.82, (d / m) * 0.42), [F.tuerkis, F.rot, F.lapis][i % 3]!, x + s * (w / 2 + a / 4 + 0.006), y + 0.05 + h / 2, z - d / 2 + ((i + 0.5) * d) / m, { rz: -s * 0.57, keinSchatten: true });
  }
  return y + 0.11 + h;
}

const ZEICHEN = [F.lapis, F.rot, F.tuerkis];
/** Hieroglyphen-Band aus abstrakten Zeichen (Mitte x/y/z, Blick +z nach Drehung ry); hoch = senkrechtes Band */
function hieroBand(b: Bausatz, x: number, y: number, z: number, ry: number, lang: number, o: { hoch?: boolean; farbe?: string; s?: number } = {}) {
  const s = o.s ?? 1;
  const n = Math.max(2, Math.round(lang / (0.14 * s)));
  const T = 0.012;
  b.mit(x, y, z, ry, () => {
    for (let i = 0; i < n; i++) {
      const t = -lang / 2 + ((i + 0.5) * lang) / n;
      const px = o.hoch ? 0 : t;
      const py = o.hoch ? t : 0;
      const f = o.farbe ?? ZEICHEN[(i * 2 + (i >> 1)) % 3]!;
      const k = { keinSchatten: true };
      switch ((i * 7 + 3) % 6) {
        case 0:
          b.teil(quader(0.025 * s, 0.1 * s, T), f, px, py, 0, k);
          break;
        case 1:
          b.teil(quader(0.07 * s, 0.07 * s, T), f, px, py, 0, k);
          break;
        case 2:
          for (const q of [-1, 1]) b.teil(quader(0.055 * s, 0.03 * s, T), f, px, py + q * 0.03 * s, 0, k);
          break;
        case 3:
          b.teil(quader(0.08 * s, 0.025 * s, T), f, px, py + 0.028 * s, 0, k);
          b.teil(quader(0.03 * s, 0.035 * s, T), f, px, py - 0.03 * s, 0, k);
          break;
        case 4:
          b.teil(zylinder(0.04 * s, 0.04 * s, T, 6), f, px, py, 0, { rx: Math.PI / 2, keinSchatten: true });
          break;
        default:
          b.teil(quader(0.025 * s, 0.11 * s, T), f, px, py, 0, { rz: 0.6, keinSchatten: true });
      }
    }
  });
}

/** Bemalte Säule mit Papyrus- (offene Dolde) oder Lotus-Kapitell (geschlossene Knospe) */
function saeule(b: Bausatz, x: number, z: number, h: number, art: 'papyrus' | 'lotus', y0 = B, r = 0.11) {
  b.teil(zylinder(r * 1.5, r * 1.65, 0.08, 10), F.sandDunkel, x, y0 + 0.04, z);
  b.teil(zylinder(r * 0.84, r, h - 0.42, 10), F.sandHell, x, y0 + 0.08 + (h - 0.42) / 2, z);
  // Farbringe unten und unter dem Kapitell
  [F.tuerkis, F.rot, F.gold].forEach((f, i) => {
    b.teil(zylinder(r * 1.02, r * 1.03, 0.04, 10), f, x, y0 + 0.2 + i * 0.055, z, { keinSchatten: true });
    b.teil(zylinder(r * 0.88, r * 0.89, 0.035, 10), f, x, y0 + h - 0.5 + i * 0.05, z, { keinSchatten: true });
  });
  if (art === 'papyrus') {
    b.teil(zylinder(r * 1.85, r * 0.9, 0.28, 10), F.gruen, x, y0 + h - 0.2, z);
    b.teil(zylinder(r * 1.9, r * 1.9, 0.03, 10), F.gold, x, y0 + h - 0.065, z);
  } else {
    b.teil(kugel(r * 1.25, 10, 6), F.tuerkis, x, y0 + h - 0.22, z, { sy: 1.25 });
    b.teil(zylinder(r * 0.95, r * 1.2, 0.05, 10), F.gold, x, y0 + h - 0.36, z);
  }
  b.teil(kasten(r * 2.3, 0.07, r * 2.3, 0.015), F.sand, x, y0 + h - 0.02, z);
}

/** Obelisk mit goldener Spitze und eingemeißelten Zeichen */
function obelisk(b: Bausatz, x: number, z: number, h: number, o: { y0?: number; w?: number; ry?: number } = {}) {
  const w = o.w ?? 0.3;
  b.mit(x, o.y0 ?? B, z, o.ry ?? 0, () => {
    b.teil(kasten(w * 1.9, 0.12, w * 1.9, 0.02), F.sandDunkel, 0, 0.06, 0);
    b.teil(kasten(w * 1.4, 0.14, w * 1.4, 0.02), F.sand, 0, 0.19, 0);
    b.teil(stumpf(w, w, w * 0.66, w * 0.66, h), F.sandHell, 0, 0.26 + h / 2, 0);
    b.teil(pyramide(w * 0.66, w * 0.85), F.gold, 0, 0.26 + h + w * 0.425, 0, { metall: true });
    const n = Math.round(h / 0.24);
    for (let i = 1; i < n; i++) {
      const yy = 0.26 + (i * h) / n;
      const halb = (w * (1 - (0.34 * i) / n)) / 2 + 0.004;
      for (const s of [-1, 1]) {
        b.teil(quader(w * (i % 2 ? 0.34 : 0.16), 0.05, 0.01), F.sandDunkel, 0, yy, s * halb, { keinSchatten: true });
        b.teil(quader(0.01, 0.05, w * (i % 2 ? 0.16 : 0.34)), F.sandDunkel, s * halb, yy, 0, { keinSchatten: true });
      }
    }
  });
}

/** Statue aus Sandstein mit Königskopftuch: sitzend (Koloss) oder stehend; ibis = Schreibergott mit Schnabel */
function statue(b: Bausatz, x: number, z: number, ry: number, s = 1, o: { sitzend?: boolean; y0?: number; gold?: boolean; ibis?: boolean; stein?: string } = {}) {
  const st = o.stein ?? F.sand;
  b.mit(x, o.y0 ?? B, z, ry, () => {
    b.teil(kasten(0.52, 0.14, 0.64, 0.02), F.sandDunkel, 0, 0.07, 0);
    let kopfY: number;
    if (o.sitzend) {
      b.teil(kasten(0.4, 0.46, 0.34, 0.03), st, 0, 0.37, -0.12);
      b.teil(kasten(0.36, 0.78, 0.08, 0.02), st, 0, 0.53, -0.27);
      b.teil(kasten(0.32, 0.38, 0.16, 0.04), st, 0, 0.33, 0.16);
      b.teil(kasten(0.34, 0.13, 0.4, 0.04), st, 0, 0.58, 0.04);
      b.teil(stumpf(0.3, 0.2, 0.38, 0.22, 0.4), st, 0, 0.84, -0.1);
      for (const q of [-1, 1]) b.teil(kasten(0.08, 0.1, 0.36, 0.03), st, q * 0.17, 0.68, 0.02);
      kopfY = 1.18;
    } else {
      for (const q of [-1, 1]) b.teil(kasten(0.12, 0.56, 0.16, 0.03), st, q * 0.08, 0.42, q * 0.03);
      b.teil(stumpf(0.28, 0.18, 0.38, 0.2, 0.46), st, 0, 0.93, 0);
      for (const q of [-1, 1]) b.teil(kasten(0.08, 0.44, 0.1, 0.03), st, q * 0.23, 0.9, 0);
      b.teil(kasten(0.2, 1.0, 0.08, 0.02), st, 0, 0.64, -0.14);
      kopfY = 1.3;
    }
    b.teil(kugel(0.12, 10, 7), st, 0, kopfY, o.sitzend ? -0.08 : 0.02);
    const kz = o.sitzend ? -0.1 : 0;
    // Kopftuch: breit nach unten, zwei Lappen auf die Brust
    b.teil(stumpf(0.42, 0.2, 0.26, 0.24, 0.3), o.gold ? F.gold : st, 0, kopfY - 0.02, kz - 0.02, o.gold ? { metall: true } : {});
    for (const q of [-1, 1]) b.teil(kasten(0.08, 0.2, 0.05, 0.015), o.gold ? F.gold : st, q * 0.12, kopfY - 0.22, kz + 0.1, o.gold ? { metall: true } : {});
    if (o.gold) for (const yy of [-0.08, 0.02]) b.teil(quader(0.4 - (yy + 0.08) * 0.9, 0.025, 0.012), F.lapis, 0, kopfY + yy, kz + 0.115, { keinSchatten: true });
    if (o.ibis) {
      b.teil(zylinder(0.03, 0.045, 0.14, 6), F.dunkel, 0, kopfY - 0.02, kz + 0.16, { rx: 1.2 });
      b.teil(kegel(0.03, 0.16, 5), F.dunkel, 0, kopfY - 0.11, kz + 0.27, { rx: 2.3 });
    } else b.teil(kasten(0.05, 0.12, 0.05, 0.015), o.gold ? F.lapis : st, 0, kopfY - 0.17, kz + 0.1);
  }, s);
}

/** Schakal-Wächter liegend auf einem Sockel (Blick +z) */
function schakal(b: Bausatz, x: number, z: number, ry: number, y0 = B, s = 1) {
  b.mit(x, y0, z, ry, () => {
    b.teil(kasten(0.34, 0.3, 0.72, 0.02), F.sandDunkel, 0, 0.15, 0);
    b.teil(kasten(0.38, 0.05, 0.76, 0.015), F.sandHell, 0, 0.31, 0);
    b.teil(kasten(0.17, 0.15, 0.5, 0.05), F.dunkel, 0, 0.41, -0.04);
    for (const q of [-1, 1]) b.teil(kasten(0.05, 0.05, 0.24, 0.02), F.dunkel, q * 0.06, 0.36, 0.26);
    b.teil(kasten(0.1, 0.2, 0.1, 0.03), F.dunkel, 0, 0.55, 0.17, { rx: -0.35 });
    b.teil(kasten(0.1, 0.09, 0.16, 0.03), F.dunkel, 0, 0.67, 0.22);
    b.teil(kasten(0.06, 0.05, 0.12, 0.02), F.dunkel, 0, 0.65, 0.34);
    for (const q of [-1, 1]) b.teil(kegel(0.03, 0.14, 4), F.dunkel, q * 0.035, 0.78, 0.18);
    b.teil(kasten(0.115, 0.035, 0.115, 0.01), F.gold, 0, 0.56, 0.175, { rx: -0.35, metall: true });
    b.teil(zylinder(0.02, 0.025, 0.34, 5), F.dunkel, 0, 0.36, -0.42, { rx: 0.25 });
  }, s);
}

/** Feuerschale auf einem Ständer mit flackernder Flamme */
function feuerschale(b: Bausatz, x: number, y: number, z: number, h = 0.75) {
  b.teil(zylinder(0.09, 0.11, 0.05, 8), F.sandDunkel, x, y + 0.025, z);
  b.teil(zylinder(0.028, 0.045, h, 6), F.dunkel, x, y + h / 2, z);
  b.teil(zylinder(0.13, 0.05, 0.09, 8), F.gold, x, y + h + 0.03, z, { metall: true });
  flamme(b, x, y + h + 0.06, z);
}
/** Räucherschale (Rauch-Austritt) */
function raeucherschale(b: Bausatz, x: number, y: number, z: number) {
  b.teil(zylinder(0.025, 0.06, 0.22, 6), F.gold, x, y + 0.11, z, { metall: true });
  b.teil(zylinder(0.1, 0.04, 0.07, 8), F.gold, x, y + 0.25, z, { metall: true });
  b.teil(kugel(0.04, 6, 5), '#ffb02e', x, y + 0.28, z, { leuchten: '#ff7a1a', keinSchatten: true });
  return V(x, y + 0.36, z);
}
/** Lehmofen (Brot) mit glimmender Öffnung – gibt den Rauch-Austritt zurück */
function ofen(b: Bausatz, x: number, y: number, z: number, ry = 0, s = 1) {
  b.mit(x, y, z, ry, () => {
    b.teil(zylinder(0.3, 0.32, 0.12, 10), F.lehmDunkel, 0, 0.06, 0);
    b.teil(halbkugel(0.27, 10), F.ton, 0, 0.12, 0, { sy: 1.05 });
    b.teil(zylinder(0.1, 0.1, 0.04, 8), F.dunkel, 0, 0.22, 0.25, { rx: Math.PI / 2 });
    b.teil(zylinder(0.065, 0.065, 0.045, 8), '#ffb02e', 0, 0.2, 0.252, { rx: Math.PI / 2, leuchten: '#ff7a1a', keinSchatten: true });
    b.teil(zylinder(0.05, 0.07, 0.1, 6), F.lehmDunkel, 0, 0.43, -0.03);
    b.licht(0, 0.25, 0.35, 1.0);
  }, s);
  return V(x, y + 0.52 * s, z);
}

function krug(b: Bausatz, x: number, y: number, z: number, s = 1, farbe = F.ton, band = F.kalk) {
  b.mit(x, y, z, 0, () => {
    b.teil(kugel(0.12, 8, 6), farbe, 0, 0.15, 0, { sy: 1.25 });
    b.teil(zylinder(0.122, 0.122, 0.03, 8), band, 0, 0.18, 0, { keinSchatten: true });
    b.teil(zylinder(0.05, 0.075, 0.1, 8), farbe, 0, 0.33, 0);
    b.teil(zylinder(0.07, 0.055, 0.03, 8), farbe, 0, 0.39, 0);
  }, s);
}
function korb(b: Bausatz, x: number, y: number, z: number, s = 1, inhalt?: string) {
  b.mit(x, y, z, 0, () => {
    b.teil(zylinder(0.15, 0.11, 0.16, 8), F.schilf, 0, 0.08, 0);
    b.teil(zylinder(0.16, 0.16, 0.025, 8), dunkler(F.schilf, 0.08), 0, 0.16, 0);
    if (inhalt) b.teil(halbkugel(0.13, 8), inhalt, 0, 0.15, 0, { sy: 0.55 });
  }, s);
}
function sack(b: Bausatz, x: number, y: number, z: number, s = 1) {
  b.teil(kugel(0.15 * s, 8, 6), F.leinen, x, y + 0.12 * s, z, { sy: 0.85 });
  b.teil(kegel(0.05 * s, 0.08 * s, 5), F.leinen, x, y + 0.27 * s, z);
}
/** Schale mit Gewürzkegel */
function gewuerz(b: Bausatz, x: number, y: number, z: number, farbe: string, s = 1) {
  b.teil(zylinder(0.1 * s, 0.06 * s, 0.05 * s, 8), F.ton, x, y + 0.025 * s, z);
  b.teil(kegel(0.085 * s, 0.13 * s, 8), farbe, x, y + 0.11 * s, z);
}
/** Teppich flach auf dem Boden */
function teppich(b: Bausatz, x: number, y: number, z: number, w: number, d: number, farbe: string, ry = 0) {
  b.mit(x, y, z, ry, () => {
    b.teil(kasten(w, 0.016, d, 0.006), farbe, 0, 0.008, 0, { keinSchatten: true });
    b.teil(quader(w * 0.7, 0.004, d * 0.6), F.leinen, 0, 0.018, 0, { keinSchatten: true });
    b.teil(quader(w * 0.4, 0.004, d * 0.3), F.gold, 0, 0.021, 0, { keinSchatten: true });
  });
}
/** Gestreiftes Sonnensegel; neigung > 0 senkt die Vorderkante (+z); pfosten = Abstand der Tuchmitte zum Boden */
function sonnensegel(b: Bausatz, x: number, y: number, z: number, w: number, d: number, f1: string, f2: string, o: { ry?: number; neigung?: number; pfosten?: number; namen?: boolean } = {}) {
  const n = Math.max(3, Math.round(w / 0.24));
  const a = o.neigung ?? 0;
  b.mit(x, y, z, o.ry ?? 0, () => {
    for (let i = 0; i < n; i++) b.teil(kasten(w / n + 0.004, 0.03, d, 0.008), i % 2 ? f1 : f2, -w / 2 + ((i + 0.5) * w) / n, 0, 0, { rx: a, ...(o.namen ? { name: i % 2 ? 'dach' : 'dach2' } : {}) });
    if (o.pfosten)
      for (const px of [-1, 1])
        for (const pz of [-1, 1]) {
          const oben = -pz * Math.sin(a) * (d / 2 - 0.04);
          const lang = o.pfosten + oben;
          b.teil(zylinder(0.022, 0.028, lang, 5), F.holzDunkel, px * (w / 2 - 0.04), oben - lang / 2, pz * (d / 2 - 0.04) * Math.cos(a));
        }
  });
}
/** Papyrus-Staude: Halme mit Dolden */
function papyrus(b: Bausatz, x: number, z: number, s = 1, rnd: () => number = Math.random, y0 = 0, n = 5) {
  b.mit(x, y0, z, rnd() * 6, () => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const h = 0.5 + rnd() * 0.35;
      const r = 0.04 + rnd() * 0.08;
      b.teil(zylinder(0.011, 0.016, h, 4), F.gruenDunkel, Math.cos(a) * r, h / 2, Math.sin(a) * r, { rz: -Math.cos(a) * 0.14, rx: Math.sin(a) * 0.14, keinSchatten: true });
      b.teil(kegel(0.085, 0.11, 6), i % 2 ? F.gruen : F.schilf, Math.cos(a) * (r + h * 0.14), h + 0.03, Math.sin(a) * (r + h * 0.14), { rx: Math.PI, flach: true });
    }
  }, s);
}
/** Lotus auf dem Wasser: Blatt und Blüte */
function lotus(b: Bausatz, x: number, y: number, z: number, s = 1) {
  b.teil(scheibe(0.09 * s, 8), F.gruenDunkel, x, y + 0.004, z, { keinSchatten: true });
  b.teil(kegel(0.045 * s, 0.07 * s, 6), F.leinen, x + 0.03 * s, y + 0.04 * s, z, { rx: Math.PI, flach: true, keinSchatten: true });
  b.teil(kugel(0.016 * s, 5, 4), F.gold, x + 0.03 * s, y + 0.065 * s, z, { keinSchatten: true });
}
/** kleine Figur als Kulisse (Schüler, Händlerin, Arbeiter) */
function maennchen(b: Bausatz, x: number, y: number, z: number, ry: number, farbe: string, o: { sitzt?: boolean; haar?: string | false; s?: number } = {}) {
  b.mit(x, y, z, ry, () => {
    const h0 = o.sitzt ? 0.06 : 0.22;
    if (o.sitzt) b.teil(kasten(0.2, 0.08, 0.22, 0.03), F.leinen, 0, 0.04, 0.04);
    else for (const q of [-1, 1]) b.teil(quader(0.05, 0.22, 0.05), HAUT, q * 0.04, 0.11, 0);
    b.teil(kasten(0.16, 0.2, 0.11, 0.04), farbe, 0, h0 + 0.1, 0);
    for (const q of [-1, 1]) b.teil(quader(0.04, 0.16, 0.05), HAUT, q * 0.1, h0 + 0.1, 0.02, { rx: o.sitzt ? -0.7 : 0 });
    b.teil(kugel(0.07, 8, 6), HAUT, 0, h0 + 0.27, 0);
    if (o.haar !== false) b.teil(halbkugel(0.076, 8), o.haar ?? F.dunkel, 0, h0 + 0.275, -0.008);
  }, o.s ?? 1);
}
/** Ibis, der im Boden stochert (Blick +x) */
function ibis(b: Bausatz, x: number, z: number, ry = 0, y0 = 0, s = 1) {
  b.mit(x, y0, z, ry, () => {
    for (const q of [-1, 1]) b.teil(quader(0.012, 0.16, 0.012), F.dunkel, 0, 0.08, q * 0.025);
    b.teil(kugel(0.075, 8, 6), F.leinen, 0, 0.21, 0, { sx: 1.5 });
    b.teil(kegel(0.04, 0.1, 5), F.dunkel, -0.13, 0.2, 0, { rz: 1.3 });
    b.lebendig(0.08, 0.24, 0, (u) => {
      u.teil(zylinder(0.016, 0.022, 0.16, 5), F.dunkel, 0.03, 0.07, 0, { rz: -0.4 });
      u.teil(kugel(0.03, 6, 5), F.dunkel, 0.07, 0.15, 0);
      u.teil(kegel(0.012, 0.12, 4), F.dunkel, 0.12, 0.1, 0, { rz: -2.2 });
    }, (obj, t) => {
      const takt = t % 5;
      obj.rotation.z = takt < 1.6 ? -Math.abs(Math.sin(takt * 6)) * 1.1 : Math.sin(t * 2) * 0.05;
    });
  }, s);
}
/** Falke im Gleitflug (für kreisend: Nase +x) */
const falke = (u: Bausatz, s = 1, farbe = '#6b4a2e') => {
  u.teil(kugel(0.07 * s, 6, 5), farbe, 0, 0, 0, { sx: 1.8 });
  u.teil(kegel(0.03 * s, 0.08 * s, 4), F.gold, 0.15 * s, 0, 0, { rz: -Math.PI / 2 });
  for (const q of [-1, 1]) u.teil(kasten(0.13 * s, 0.015 * s, 0.32 * s, 0.005), farbe, -0.01 * s, 0.03 * s, q * 0.19 * s, { rx: -q * 0.22, ry: q * 0.25 });
  u.teil(kasten(0.13 * s, 0.012 * s, 0.1 * s, 0.004), F.leinen, -0.17 * s, 0, 0);
};
/** Wimpel an einem Mast: weht um die Mast-Achse */
function wimpel(b: Bausatz, x: number, y: number, z: number, farbe: string, lang = 0.5, ry = 0) {
  wehend(b, x, y, z, (f) => {
    f.teil(quader(lang, 0.15, 0.012), farbe, lang / 2 + 0.02, 0, 0);
    f.teil(quader(lang * 0.5, 0.05, 0.014), F.gold, lang * 0.75, 0, 0);
  }, { achse: 'y', staerke: 0.35, tempo: 1.3, ry });
}
/** Fahnenmast mit Wimpel (ägyptische Pylone trugen Masten) */
function mast(b: Bausatz, x: number, z: number, h: number, farbe: string, y0 = B) {
  b.teil(zylinder(0.022, 0.035, h, 6), F.holz, x, y0 + h / 2, z);
  b.teil(kugel(0.04, 6, 5), F.gold, x, y0 + h + 0.02, z, { metall: true });
  wimpel(b, x, y0 + h - 0.14, z, farbe);
}
/** Eingang mit geböschten Pfosten, Sturz und kleiner Hohlkehle */
function pforte(b: Bausatz, x: number, z: number, ry: number, o: { w?: number; h?: number; farbe?: string; y0?: number; stufe?: boolean } = {}) {
  const w = o.w ?? 0.5;
  const h = o.h ?? 0.9;
  b.mit(x, o.y0 ?? B, z, ry, () => {
    for (const q of [-1, 1]) b.teil(stumpf(0.14, 0.1, 0.11, 0.1, h + 0.05), F.sandHell, q * (w / 2 + 0.05), (h + 0.05) / 2, 0.03);
    b.teil(kasten(w + 0.36, 0.13, 0.13, 0.02), F.sandHell, 0, h + 0.1, 0.03);
    b.teil(stumpf(w + 0.3, 0.1, w + 0.46, 0.2, 0.1), F.sand, 0, h + 0.215, 0.04);
    for (let i = 0; i < 5; i++) b.teil(quader(0.05, 0.07, 0.012), [F.tuerkis, F.rot, F.lapis][i % 3]!, (i - 2) * ((w + 0.3) / 5), h + 0.215, 0.12, { rx: 0.45, keinSchatten: true });
    b.teil(quader(w, h, 0.03), F.dunkel, 0, h / 2, 0.012);
    b.teil(kasten(w - 0.06, h - 0.04, 0.04, 0.01), o.farbe ?? F.holz, 0, h / 2 - 0.01, 0.035);
    for (const yy of [0.22, 0.72]) b.teil(quader(w - 0.06, 0.035, 0.012), F.holzDunkel, 0, h * yy, 0.06);
    b.teil(torus(0.035, 0.01), F.gold, w / 2 - 0.13, h * 0.48, 0.065, { metall: true });
    if (o.stufe !== false) b.teil(kasten(w + 0.5, 0.06, 0.26, 0.02), F.sandDunkel, 0, 0.03, 0.15);
  });
}
/** Fenster mit Holzgitter */
function gitterfenster(b: Bausatz, x: number, y: number, z: number, ry: number, w = 0.24, h = 0.3, rahmen = F.holzDunkel) {
  fenster(b, x, y, z, ry, { w, h, rahmen, bank: true });
  b.mit(x, y, z, ry, () => {
    for (const q of [-1, 1]) b.teil(quader(0.018, h - 0.02, 0.018), rahmen, q * w * 0.17, 0, 0.05, { keinSchatten: true });
  });
}
/** Außentreppe: steigt entlang lokal +x auf die Höhe h */
function treppe(b: Bausatz, x: number, z: number, ry: number, h: number, breite = 0.4, y0 = B, farbe = F.lehm) {
  const n = Math.max(3, Math.round(h / 0.17));
  const st = h / n;
  b.mit(x, y0, z, ry, () => {
    for (let i = 0; i < n; i++) b.teil(kasten(0.19, (i + 1) * st, breite, 0.012), i % 2 ? farbe : dunkler(farbe, 0.04), i * 0.18, ((i + 1) * st) / 2, 0);
  });
}

interface LehmOpt {
  w: number;
  d: number;
  h: number;
  x?: number;
  z?: number;
  y0?: number;
  farbe?: string;
  /** bemaltes Sockelband (null = keins) */
  band?: string | null;
  tuerX?: number | false;
  tuer?: string;
  fenster?: number[];
  seiten?: boolean;
  balken?: boolean;
  /** Namen für Dachfläche und Brüstung */
  dach?: [string | undefined, string | undefined];
}
/** Lehmziegelhaus: geböschte Wände, Flachdach mit Brüstung (Dachterrasse), Balkenköpfe, Gitterfenster. Gibt die Dachhöhe zurück */
function lehmhaus(b: Bausatz, o: LehmOpt) {
  const y0 = o.y0 ?? B;
  const f = o.farbe ?? F.lehmHell;
  const { w, d, h } = o;
  const wo = w - 0.1;
  const dd = d - 0.1;
  const [n1, n2] = o.dach ?? ['dach', 'dach2'];
  b.mit(o.x ?? 0, 0, o.z ?? 0, 0, () => {
    b.teil(stumpf(w, d, wo, dd, h), f, 0, y0 + h / 2, 0);
    if (o.band !== null) {
      b.teil(kasten(w + 0.03, 0.26, d + 0.03, 0.02), o.band ?? F.rot, 0, y0 + 0.13, 0);
      b.teil(kasten(w + 0.02, 0.04, d + 0.02, 0.01), F.leinen, 0, y0 + 0.29, 0, { keinSchatten: true });
    }
    // Ziegellagen angedeutet
    for (let yy = 0.55; yy < h - 0.25; yy += 0.4) b.teil(kasten(w - 0.06 * (yy / h) + 0.012, 0.014, d - 0.06 * (yy / h) + 0.012, 0.004), dunkler(f, 0.05), 0, y0 + yy, 0, { keinSchatten: true });
    b.teil(kasten(wo - 0.04, 0.06, dd - 0.04, 0.01), F.sandHell, 0, y0 + h + 0.01, 0, { name: n1 });
    for (const s of [-1, 1]) {
      b.teil(kasten(wo + 0.05, 0.17, 0.1, 0.03), heller(f, 0.05), 0, y0 + h + 0.07, s * (dd / 2 - 0.03), { name: n2 });
      b.teil(kasten(0.1, 0.17, dd - 0.1, 0.03), heller(f, 0.05), s * (wo / 2 - 0.03), y0 + h + 0.07, 0, { name: n2 });
    }
    if (o.balken !== false) {
      const n = Math.max(3, Math.round(w / 0.36));
      for (let i = 0; i < n; i++) for (const s of [-1, 1]) b.teil(zylinder(0.035, 0.035, 0.16, 6), F.holzDunkel, -wo / 2 + 0.16 + (i * (wo - 0.32)) / (n - 1), y0 + h - 0.2, s * (dd / 2 + 0.03), { rx: Math.PI / 2 });
    }
    b.teil(quader(0.22, 0.04, 0.07), F.ton, -wo / 2 - 0.08, y0 + h - 0.02, dd * 0.25);
    if (o.tuerX !== false && o.tuerX !== undefined) pforte(b, o.tuerX, d / 2 - 0.03, 0, { y0, farbe: o.tuer, w: 0.46, h: 0.84 });
    for (const fx of o.fenster ?? []) gitterfenster(b, fx, y0 + h * 0.62, d / 2 - 0.03, 0);
    if (o.seiten !== false) for (const s of [-1, 1]) gitterfenster(b, s * (w / 2 - 0.035), y0 + h * 0.62, 0, (s * Math.PI) / 2);
  });
  return y0 + h + 0.15;
}

// ---- Gebäude --------------------------------------------------------------------------------------------

/** Rathaus = Palast des Pharao: Pylon-Tor mit Fahnenmasten und Kolossen, dahinter die Säulenhalle mit Lichtgaden */
const rathaus: Bauer = (b, _g, rnd) => {
  platz(b);
  weg(b, 1.1, 0, 1.1);
  const hz = -0.95;
  b.teil(stumpf(3.5, 2.3, 3.36, 2.16, 2.0), F.sand, 0, B + 1.0, hz);
  b.teil(kasten(3.58, 0.2, 2.38, 0.03), F.sandDunkel, 0, B + 0.1, hz);
  for (let yy = 0.62; yy < 1.9; yy += 0.42) b.teil(kasten(3.5 - 0.07 * yy + 0.012, 0.014, 2.3 - 0.07 * yy + 0.012, 0.004), F.sandDunkel, 0, B + yy, hz, { keinSchatten: true });
  const dachY = hohlkehle(b, 0, B + 2.0, hz, 3.36, 2.16, { name: 'dach' });
  // Lichtgaden mit Fensterband
  b.teil(kasten(1.7, 0.62, 1.4, 0.03), F.sandHell, 0, dachY + 0.3, hz);
  const obenY = hohlkehle(b, 0, dachY + 0.6, hz, 1.7, 1.4, { name: 'dach2', h: 0.16 });
  for (const fx of [-0.52, 0, 0.52]) fenster(b, fx, dachY + 0.3, hz + 0.7, 0, { w: 0.24, h: 0.32, rahmen: F.sandDunkel });
  for (const s of [-1, 1]) for (const fz of [-0.35, 0.35]) fenster(b, s * 0.85, dachY + 0.3, hz + fz, (s * Math.PI) / 2, { w: 0.24, h: 0.32, rahmen: F.sandDunkel });
  // Halbsäulen und hohe Fenster an den Seiten
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) saeule(b, s * 1.8, hz - 0.8 + i * 0.8, 1.95, i % 2 ? 'lotus' : 'papyrus', B, 0.1);
    for (let i = 0; i < 2; i++) fenster(b, s * 1.715, B + 1.2, hz - 0.4 + i * 0.8, (s * Math.PI) / 2, { w: 0.24, h: 0.5, rahmen: F.sandDunkel });
  }
  // Sonnenscheibe zwischen Hörnern auf dem Dach – glüht in der Nacht
  b.teil(kasten(0.5, 0.1, 0.24, 0.02), F.sandDunkel, 0, obenY + 0.05, hz);
  for (const s of [-1, 1]) b.teil(kegel(0.05, 0.42, 5), F.gold, s * 0.3, obenY + 0.3, hz, { rz: s * 0.45, metall: true });
  b.teil(zylinder(0.3, 0.3, 0.05, 16), F.gold, 0, obenY + 0.42, hz, { rx: Math.PI / 2, metall: true });
  pulsierend(b, 0, obenY + 0.42, hz, (u) => u.teil(zylinder(0.21, 0.21, 0.075, 14), '#ffd66b', 0, 0, 0, { rx: Math.PI / 2, leuchten: '#ffb02e', keinSchatten: true }), { von: 0.9, bis: 1.1, tempo: 1.2 });
  b.licht(0, obenY + 0.42, hz + 0.2, 2.4);
  // Pylon-Türme
  const pz = 0.5;
  for (const s of [-1, 1]) {
    const px = s * 1.22;
    b.teil(stumpf(1.3, 0.7, 1.12, 0.5, 2.9), F.sandHell, px, B + 1.45, pz);
    b.teil(kasten(1.36, 0.16, 0.76, 0.02), F.sandDunkel, px, B + 0.08, pz);
    hohlkehle(b, px, B + 2.9, pz, 1.12, 0.5, { h: 0.2 });
    const vorn = (y: number) => pz + 0.35 - 0.1 * (y / 2.9) + 0.008;
    hieroBand(b, px, B + 2.62, vorn(2.62), 0, 0.9);
    hieroBand(b, px, B + 0.55, vorn(0.55), 0, 1.0);
    // bemaltes Relieffeld: Gestalt unter der Sonnenscheibe
    const k = { rx: -0.034, keinSchatten: true };
    b.teil(quader(0.6, 1.0, 0.012), F.kalk, px, B + 1.5, vorn(1.5), k);
    b.teil(quader(0.6, 0.05, 0.016), F.gold, px, B + 2.02, vorn(2.02), k);
    b.teil(quader(0.6, 0.05, 0.016), F.tuerkis, px, B + 0.98, vorn(0.98), k);
    b.teil(quader(0.15, 0.3, 0.02), F.rot, px - s * 0.06, B + 1.6, vorn(1.6), k);
    b.teil(quader(0.2, 0.2, 0.02), F.leinen, px - s * 0.06, B + 1.36, vorn(1.36), k);
    b.teil(quader(0.05, 0.24, 0.02), F.rot, px - s * 0.1, B + 1.14, vorn(1.14), k);
    b.teil(quader(0.05, 0.24, 0.02), F.rot, px - s * 0.0, B + 1.14, vorn(1.14), k);
    b.teil(quader(0.11, 0.11, 0.02), F.dunkel, px - s * 0.06, B + 1.81, vorn(1.81), k);
    b.teil(quader(0.24, 0.05, 0.02), F.rot, px + s * 0.08, B + 1.68, vorn(1.68), { rx: -0.034, rz: s * 0.5, keinSchatten: true });
    b.teil(quader(0.025, 0.8, 0.02), F.gold, px + s * 0.2, B + 1.45, vorn(1.45), k);
    b.teil(zylinder(0.07, 0.07, 0.02, 10), F.gold, px + s * 0.2, B + 1.9, vorn(1.9), { rx: Math.PI / 2, keinSchatten: true });
    for (const fx of [-0.42, 0.42]) fenster(b, px + fx, B + 2.3, vorn(2.3), 0, { w: 0.12, h: 0.3, rahmen: F.sandDunkel });
    mast(b, px + s * 0.5, pz + 0.43, 3.75, s < 0 ? F.rot : F.tuerkis);
    statue(b, s * 1.3, 1.35, 0, 0.9, { sitzend: true, gold: true });
    feuerschale(b, s * 0.55, B, 1.32, 0.8);
    obelisk(b, s * 2.12, 0.95, 1.9, { w: 0.22 });
  }
  // Tor: Sturz mit geflügelter Sonne, goldene Türflügel halb offen
  b.teil(kasten(1.2, 0.6, 0.46, 0.02), F.sand, 0, B + 1.95, pz);
  hohlkehle(b, 0, B + 2.25, pz, 1.14, 0.46, { h: 0.14 });
  b.teil(quader(1.14, 1.66, 0.06), F.dunkel, 0, B + 0.83, pz - 0.08);
  for (const s of [-1, 1]) {
    b.teil(kasten(0.42, 1.5, 0.05, 0.01), F.gold, s * 0.416, B + 0.77, pz + 0.143, { ry: s * 0.75, metall: true });
    for (const yy of [0.3, 0.77, 1.24]) b.teil(kasten(0.43, 0.07, 0.058, 0.005), F.lapis, s * 0.416, B + yy, pz + 0.143, { ry: s * 0.75 });
    b.teil(kasten(0.4, 0.1, 0.02, 0.01), F.tuerkis, s * 0.33, B + 1.96, pz + 0.24, { rz: s * 0.1 });
    b.teil(kasten(0.36, 0.035, 0.022, 0.005), F.rot, s * 0.33, B + 1.89, pz + 0.24, { rz: s * 0.1 });
  }
  b.teil(zylinder(0.13, 0.13, 0.04, 12), F.gold, 0, B + 1.95, pz + 0.25, { rx: Math.PI / 2, metall: true });
  b.teil(kasten(1.3, 0.07, 0.34, 0.02), F.sandDunkel, 0, B + 0.035, pz + 0.5);
  palme(b, -2.22, -0.05, 0.85, rnd, B);
  palme(b, 2.22, -0.25, 0.75, rnd, B);
  kreisend(b, 0, B + 4.5, hz, 1.5, (u) => falke(u, 1.2), { tempo: 0.5 });
  const r = raeucherschale(b, 1.25, dachY, hz - 0.6);
  return { rauch: [r], hoehe: 4.5, anker: { fahne: [2.15, B, 2.05] } };
};

/** Uni = Haus des Lebens: Schreiberschule mit Säulenvorhalle, Lehrstele und Schülern im Hof */
const uni: Bauer = (b, _g, rnd) => {
  platz(b);
  weg(b, 0.9, 0, 0.9);
  const hz = -1.05;
  b.teil(stumpf(4.0, 1.9, 3.88, 1.8, 1.9), F.kalk, 0, B + 0.95, hz);
  b.teil(kasten(4.03, 0.3, 1.93, 0.02), F.rot, 0, B + 0.15, hz);
  b.teil(kasten(4.02, 0.05, 1.92, 0.01), F.tuerkis, 0, B + 0.33, hz, { keinSchatten: true });
  const dachY = hohlkehle(b, 0, B + 1.9, hz, 3.88, 1.8, { name: 'dach' });
  // Vorhalle: vier bemalte Säulen, Gebälk mit Namen
  for (let i = 0; i < 4; i++) saeule(b, -1.5 + i, 0.5, 1.62, i % 2 ? 'lotus' : 'papyrus');
  b.teil(kasten(3.5, 0.2, 0.3, 0.02), F.sand, 0, B + 1.72, 0.5);
  b.teil(kasten(3.6, 0.08, 0.86, 0.02), F.sandHell, 0, B + 1.86, 0.26, { name: 'dach2' });
  schild(b, 'HAUS DES LEBENS', 0, B + 1.72, 0.66, 0, 1.7, 0.17, { grund: F.kalk, schrift: F.lapis, rahmen: F.gold });
  for (const s of [-1, 1]) hieroBand(b, s * 1.32, B + 1.72, 0.656, 0, 0.6);
  pforte(b, 0, -0.11, 0, { w: 0.56, h: 0.95 });
  for (const fx of [-1.55, -0.9, 0.9, 1.55]) gitterfenster(b, fx, B + 1.1, -0.125, 0, 0.26, 0.36);
  for (const s of [-1, 1]) gitterfenster(b, s * 1.97, B + 1.15, hz, (s * Math.PI) / 2, 0.26, 0.36);
  for (const s of [-1, 1])
    wehend(b, s * 1.0, B + 1.6, 0.52, (f) => {
      f.teil(quader(0.34, 0.62, 0.012), F.lapis, 0, -0.31, 0);
      f.teil(quader(0.34, 0.04, 0.016), F.gold, 0, -0.6, 0);
      hieroBand(f, 0, -0.3, 0.008, 0, 0.42, { hoch: true, farbe: F.gold, s: 0.9 });
    }, { staerke: 0.1 });
  // Lehrstele mit Zeichenreihen, Lehrer und Schüler auf Matten
  b.mit(1.62, B, 1.2, -0.55, () => {
    b.teil(kasten(0.84, 0.12, 0.26, 0.02), F.sandDunkel, 0, 0.06, 0);
    b.teil(kasten(0.7, 0.8, 0.1, 0.03), F.kalk, 0, 0.52, 0);
    b.teil(zylinder(0.35, 0.35, 0.1, 14), F.kalk, 0, 0.9, 0, { rx: Math.PI / 2 });
    for (let i = 0; i < 4; i++) hieroBand(b, 0, 0.3 + i * 0.2, 0.056, 0, 0.56, { farbe: i % 2 ? F.lapis : F.dunkel, s: 0.85 });
  });
  maennchen(b, 1.05, B, 0.95, 0.9, F.leinen, { s: 1.45, haar: false });
  b.teil(zylinder(0.012, 0.012, 0.5, 4), F.gold, 1.22, B + 0.5, 1.02, { rz: -0.9 });
  ([[0.7, 1.3, F.tuerkis], [0.95, 1.66, F.rot], [0.42, 1.62, F.leinen]] as const).forEach(([sx, sz, f]) => {
    b.teil(kasten(0.34, 0.016, 0.34, 0.006), F.schilf, sx, B + 0.008, sz, { keinSchatten: true });
    maennchen(b, sx, B + 0.01, sz, 1.25, f, { sitzt: true, s: 1.25 });
    b.teil(kasten(0.14, 0.014, 0.1, 0.004), F.kalk, sx + 0.13, B + 0.17, sz - 0.04, { rz: 0.4 });
  });
  // Lotusbecken, Ibis und Papyrus links
  b.teil(kasten(1.05, 0.13, 0.74, 0.03), F.sandDunkel, -1.45, B + 0.065, 1.3);
  b.teil(quader(0.88, 0.02, 0.57), F.wasser, -1.45, B + 0.125, 1.3, { glanz: true, keinSchatten: true });
  lotus(b, -1.65, B + 0.135, 1.2);
  lotus(b, -1.25, B + 0.135, 1.42, 0.8);
  papyrus(b, -2.08, 1.3, 0.9, rnd, B);
  ibis(b, -0.82, 1.52, 2.6, B);
  for (const s of [-1, 1]) feuerschale(b, s * 0.78, B, 0.98, 0.72);
  for (const s of [-1, 1]) obelisk(b, s * 2.15, 0.6, 1.5, { w: 0.18 });
  // Unterricht auf dem Dach unter dem Sonnensegel
  sonnensegel(b, -1.15, dachY + 0.78, hz, 1.2, 1.0, F.lapis, F.leinen, { pfosten: 0.78, neigung: 0.08 });
  maennchen(b, -1.35, dachY, hz, 1.2, F.rot, { sitzt: true, s: 1.2 });
  maennchen(b, -0.95, dachY, hz + 0.1, -1.2, F.leinen, { sitzt: true, s: 1.2 });
  korb(b, -1.15, dachY, hz - 0.3, 0.7, F.leinen);
  kleintier(b, 1.5, hz + 0.65, 'katze', '#c9a36a', { y0: dachY, ry: 0.5 });
  const r = raeucherschale(b, 1.5, dachY, hz - 0.5);
  return { rauch: [r], hoehe: 3.3 };
};

/** Bibliothek = Papyrus-Archiv: zwei Tonnengewölbe, Regalnische voller Schriftrollen, Schriftenturm, Schreibergott */
const bibliothek: Bauer = (b, _g, rnd) => {
  platz(b);
  weg(b, 0.85, 0.45, 0.8);
  const vz = -0.65;
  const vl = 2.7;
  const fz = vz + vl / 2;
  ([[-1.05, 'dach'], [0.45, 'dach2']] as const).forEach(([vx, name]) => {
    b.teil(kasten(1.5, 1.5, vl, 0.03), F.kalk, vx, B + 0.75, vz);
    b.teil(kasten(1.54, 0.28, vl + 0.04, 0.02), F.lapis, vx, B + 0.14, vz);
    b.teil(kasten(1.53, 0.04, vl + 0.03, 0.01), F.gold, vx, B + 0.3, vz, { keinSchatten: true });
    b.teil(zylinder(0.76, 0.76, vl - 0.1, 14), F.lehmHell, vx, B + 1.5, vz, { rx: Math.PI / 2, name });
    for (const s of [-1, 1]) {
      b.teil(zylinder(0.8, 0.8, 0.1, 14), F.kalk, vx, B + 1.5, vz + s * (vl / 2 - 0.03), { rx: Math.PI / 2 });
      b.teil(zylinder(0.79, 0.79, 0.08, 14), F.sandDunkel, vx, B + 1.5, vz + s * 0.45, { rx: Math.PI / 2 });
    }
    fenster(b, vx, B + 1.78, fz + 0.02, 0, { rund: true, w: 0.34, rahmen: F.sandDunkel });
    hieroBand(b, vx, B + 1.4, fz + 0.022, 0, 1.2);
  });
  // Regalnische: drei Böden voller Rollen mit farbigen Anhängern
  b.teil(quader(1.1, 0.98, 0.04), F.dunkel, -1.05, B + 0.82, fz + 0.005);
  b.teil(kasten(1.24, 0.07, 0.1, 0.01), F.sandHell, -1.05, B + 1.32, fz + 0.03);
  for (const s of [-1, 1]) b.teil(kasten(0.07, 1.02, 0.1, 0.01), F.sandHell, -1.05 + s * 0.585, B + 0.82, fz + 0.03);
  for (let r = 0; r < 3; r++) {
    b.teil(quader(1.1, 0.035, 0.13), F.holz, -1.05, B + 0.36 + r * 0.31, fz + 0.05);
    for (let i = 0; i < 8; i++) {
      const rx = -1.05 - 0.455 + i * 0.13;
      b.teil(zylinder(0.045, 0.045, 0.14, 6), i % 3 === 1 ? F.sandHell : F.leinen, rx, B + 0.425 + r * 0.31, fz + 0.06, { rx: Math.PI / 2 });
      if ((i + r) % 2 === 0) b.teil(quader(0.03, 0.07, 0.01), [F.rot, F.tuerkis, F.gold][(i + r) % 3]!, rx, B + 0.385 + r * 0.31, fz + 0.135, { keinSchatten: true });
      if (i < 7 && (i + r) % 3 === 0) b.teil(zylinder(0.04, 0.04, 0.13, 6), F.leinen, rx + 0.065, B + 0.5 + r * 0.31, fz + 0.06, { rx: Math.PI / 2 });
    }
  }
  pforte(b, 0.45, fz, 0, { w: 0.52, h: 0.92, farbe: F.holzDunkel });
  for (const gz of [-0.7, 0.3]) gitterfenster(b, -1.81, B + 0.95, vz + gz, -Math.PI / 2);
  // Hängelampe neben der Tür
  b.teil(quader(0.03, 0.03, 0.26), F.holzDunkel, 0.98, B + 1.27, fz + 0.1);
  pendelnd(b, 0.98, B + 1.26, fz + 0.2, (u) => {
    u.teil(zylinder(0.006, 0.006, 0.2, 4), F.gold, 0, -0.1, 0);
    u.teil(kugel(0.05, 6, 5), '#ffcf6b', 0, -0.23, 0, { leuchten: '#ffb02e', keinSchatten: true });
    u.teil(zylinder(0.065, 0.03, 0.04, 6), F.gold, 0, -0.275, 0);
  }, { winkel: 0.2 });
  b.licht(0.98, B + 1.0, fz + 0.2, 1.5);
  // Schriftenturm mit langem Papyrus-Banner
  const tx = 1.72;
  const tz = -0.9;
  b.teil(stumpf(0.95, 0.95, 0.8, 0.8, 3.0), F.sandHell, tx, B + 1.5, tz);
  b.teil(kasten(1.0, 0.2, 1.0, 0.02), F.sandDunkel, tx, B + 0.1, tz);
  const ty = hohlkehle(b, tx, B + 3.0, tz, 0.8, 0.8, { h: 0.18 });
  for (let i = 0; i < 3; i++) {
    const y = 1.0 + i * 0.75;
    fenster(b, tx - 0.2, B + y, tz + 0.475 - 0.025 * y + 0.01, 0, { w: 0.17, h: 0.36, rahmen: F.sandDunkel });
    fenster(b, tx + 0.475 - 0.025 * y + 0.01, B + y, tz, Math.PI / 2, { w: 0.17, h: 0.36, rahmen: F.sandDunkel });
  }
  b.teil(quader(0.03, 0.03, 0.4), F.holzDunkel, tx + 0.2, B + 2.86, tz + 0.55);
  wehend(b, tx + 0.2, B + 2.84, tz + 0.72, (f) => {
    f.teil(quader(0.36, 1.5, 0.012), F.leinen, 0, -0.75, 0);
    for (const yy of [-0.02, -1.48]) f.teil(zylinder(0.03, 0.03, 0.42, 6), F.holz, 0, yy, 0, { rz: Math.PI / 2 });
    for (const q of [-1, 1]) hieroBand(f, q * 0.09, -0.75, 0.008, 0, 1.25, { hoch: true, farbe: q < 0 ? F.lapis : F.rot });
  }, { staerke: 0.07, tempo: 1.2 });
  b.teil(zylinder(0.24, 0.24, 0.04, 14), F.gold, tx, ty + 0.3, tz, { rx: Math.PI / 2, metall: true });
  b.teil(kasten(0.3, 0.08, 0.16, 0.02), F.sandDunkel, tx, ty + 0.04, tz);
  // Schreibergott mit Ibiskopf, Leseplatz unter dem Segel, Körbe voller Rollen
  statue(b, -0.3, 1.2, 0, 0.85, { ibis: true });
  b.teil(kasten(0.62, 0.05, 0.36, 0.015), F.holz, -1.5, B + 0.24, 1.42);
  for (const s of [-1, 1]) b.teil(kasten(0.08, 0.22, 0.3, 0.02), F.holzDunkel, -1.5 + s * 0.24, B + 0.11, 1.42);
  b.teil(kasten(0.42, 0.012, 0.22, 0.004), F.leinen, -1.5, B + 0.272, 1.42);
  for (const s of [-1, 1]) b.teil(zylinder(0.025, 0.025, 0.24, 6), F.leinen, -1.5 + s * 0.22, B + 0.29, 1.42, { rx: Math.PI / 2 });
  for (let i = 0; i < 3; i++) b.teil(quader(0.3, 0.004, 0.014), F.dunkel, -1.5, B + 0.28, 1.36 + i * 0.06, { keinSchatten: true });
  maennchen(b, -1.5, B, 1.08, 0, F.tuerkis, { sitzt: true, s: 1.3 });
  sonnensegel(b, -1.5, B + 1.2, 1.25, 1.15, 0.95, F.tuerkis, F.leinen, { pfosten: 1.2, neigung: 0.12 });
  korb(b, 1.35, B, 1.0, 1.0);
  for (const [dx, dz, a] of [[-0.05, 0, 0.2], [0.05, 0.04, -0.25], [0, -0.05, 0.1]] as const) b.teil(zylinder(0.03, 0.03, 0.3, 6), F.leinen, 1.35 + dx, B + 0.24, 1.0 + dz, { rz: a });
  krug(b, 1.75, B, 1.3, 1.1, F.ton, F.tuerkis);
  feuerschale(b, 1.1, B, 0.92, 0.7);
  papyrus(b, 2.15, 0.55, 0.95, rnd, B);
  papyrus(b, 2.2, 1.05, 0.75, rnd, B);
  pendler(b, 0.55, B, 1.6, 1.1, (u) => ibis(u, 0, 0), { tempo: 0.16 });
  return { rauch: [V(tx, ty + 0.65, tz)], hoehe: 4.0 };
};

const taube = (u: Bausatz, farbe = F.leinen) => {
  u.teil(kugel(0.055, 6, 5), farbe, 0, 0, 0, { sx: 1.6 });
  for (const q of [-1, 1]) u.teil(kasten(0.09, 0.012, 0.17, 0.004), farbe, 0, 0.02, q * 0.11, { rx: -q * 0.3 });
};

/** Post = Botenhaus: Lehmhaus mit Schreibstube auf dem Dach, Taubenturm, Läufer, Packesel */
const post: Bauer = (b) => {
  platz(b);
  weg(b, 0.5, -0.6, 0.8);
  const dy = lehmhaus(b, { w: 2.6, d: 1.9, h: 1.45, x: -0.6, z: -0.5, farbe: F.lehmHell, band: F.rot, tuerX: 0, fenster: [-0.85, 0.85] });
  lehmhaus(b, { w: 1.3, d: 1.3, h: 0.95, x: -1.15, z: -0.7, y0: B + 1.47, farbe: F.kalk, band: null, fenster: [0], dach: ['dach2', 'dach2'], seiten: false });
  schild(b, 'BOTENHAUS', -0.6, B + 1.31, 0.425, 0, 1.0, 0.16, { grund: F.gold, schrift: F.dunkel, rahmen: F.holzDunkel });
  sonnensegel(b, 0.12, B + 2.3, -0.5, 1.0, 1.3, F.gold, F.leinen, { pfosten: 0.8, neigung: 0.1 });
  korb(b, 0.1, dy - 0.11, -0.3, 0.85, F.leinen);
  krug(b, 0.35, dy - 0.11, -0.75, 0.9);
  kleintier(b, -0.1, 0.36, 'taube', F.leinen, { y0: dy + 0.02, ry: 0.4 });
  // Taubenturm aus Lehm mit Fluglöchern und Sitzstangen
  const tx = 1.55;
  const tz = -0.55;
  b.teil(zylinder(0.72, 0.76, 0.14, 10), F.sandDunkel, tx, B + 0.07, tz);
  b.teil(zylinder(0.42, 0.68, 2.3, 10), F.kalk, tx, B + 1.15, tz);
  b.teil(zylinder(0.69, 0.7, 0.2, 10), F.rot, tx, B + 0.24, tz);
  b.teil(halbkugel(0.44, 12), F.lehmHell, tx, B + 2.3, tz, { name: 'dach2', sy: 1.15 });
  b.teil(zylinder(0.07, 0.09, 0.14, 6), F.lehmDunkel, tx, B + 2.85, tz);
  [0.8, 1.4, 2.0].forEach((y, r) => {
    const rr = 0.68 - (0.26 * y) / 2.3;
    for (let i = 0; i < 8; i++)
      b.mit(tx, 0, tz, (i / 8) * Math.PI * 2 + r * 0.4, () => {
        b.teil(zylinder(0.055, 0.055, 0.03, 6), F.dunkel, 0, B + y, rr, { rx: Math.PI / 2, keinSchatten: true });
        b.teil(zylinder(0.012, 0.012, 0.2, 4), F.holzDunkel, 0, B + y - 0.08, rr + 0.07, { rx: Math.PI / 2 });
      });
  });
  b.teil(kugel(0.055, 6, 5), F.leinen, tx + 0.1, B + 1.36, tz + 0.66, { sx: 1.4 });
  kreisend(b, tx, B + 3.15, tz, 0.9, (u) => taube(u), { tempo: 0.95, hub: 0.15 });
  kreisend(b, tx, B + 3.5, tz, 1.35, (u) => taube(u), { tempo: -0.7, hub: 0.2 });
  // Läufer mit Schriftrolle, Packesel an der Tränke
  pendler(b, -0.45, B, 1.5, 1.9, (u) => {
    maennchen(u, 0, 0, 0, Math.PI / 2, F.leinen, { s: 1.4 });
    u.teil(zylinder(0.025, 0.025, 0.2, 6), F.leinen, 0.14, 0.42, 0.12, { rz: 0.5 });
    u.teil(quader(0.2, 0.03, 0.2), F.rot, 0, 0.71, 0);
  }, { tempo: 0.42, huepfen: 0.035 });
  b.mit(0, B, 0, 0, () => tier(b, 1.4, 1.15, 'esel', '#9a8c7c', { ry: 2.5, s: 0.85 }));
  korb(b, 1.28, B + 0.3, 1.02, 0.6, F.leinen);
  korb(b, 1.52, B + 0.3, 1.3, 0.6, F.leinen);
  b.teil(kasten(0.6, 0.18, 0.26, 0.03), F.sandDunkel, 0.75, B + 0.09, 1.62);
  b.teil(quader(0.5, 0.02, 0.16), F.wasser, 0.75, B + 0.175, 1.62, { glanz: true, keinSchatten: true });
  mast(b, -2.15, 0.8, 2.3, F.rot);
  feuerschale(b, -1.2, B, 0.72, 0.7);
  korb(b, 0.0, B, 0.68, 0.95);
  for (const [dx, a] of [[-0.05, 0.2], [0.05, -0.2]] as const) b.teil(zylinder(0.03, 0.03, 0.3, 6), F.leinen, dx, B + 0.24, 0.68, { rz: a });
  for (let i = 0; i < 3; i++) b.teil(kasten(0.22, 0.04, 0.16, 0.01), i % 2 ? F.lehm : F.ton, 0.35, B + 0.02 + i * 0.04, 0.72, { ry: i * 0.3 });
  const r = ofen(b, 0.25, dy - 0.11, -1.1, 0, 0.8);
  return { rauch: [r], hoehe: 3.7 };
};

/** Marktplatz = Basar: Stände unter gestreiften Segeln, Lotusbrunnen, Teppiche, Garküche */
const marktplatz: Bauer = (b, _g, rnd) => {
  grundplatte(b, { rand: F.pflaster, flaeche: '#e6d09e', kante: F.sandDunkel, fugen: F.sand, platten: 9 });
  const stand = (x: number, z: number, ry: number, f1: string, ware: (i: number) => void) =>
    b.mit(x, B, z, ry, () => {
      for (const [sx, sz] of [[-0.52, -0.32], [0.52, -0.32], [-0.52, 0.34], [0.52, 0.34]] as const) b.teil(zylinder(0.025, 0.03, sz < 0 ? 1.4 : 1.12, 5), F.holzDunkel, sx, (sz < 0 ? 1.4 : 1.12) / 2, sz);
      b.teil(kasten(0.98, 0.42, 0.5, 0.03), F.lehm, 0, 0.21, 0);
      b.teil(kasten(1.08, 0.05, 0.6, 0.015), F.holz, 0, 0.445, 0);
      for (let i = 0; i < 6; i++) b.teil(kasten(0.19, 0.035, 0.84, 0.008), i % 2 ? f1 : F.leinen, -0.475 + i * 0.19, 1.27, 0.01, { rx: 0.34, name: i % 2 ? 'dach' : 'dach2' });
      for (let i = 0; i < 4; i++) ware(i);
      b.teil(kasten(0.3, 0.3, 0.02, 0.008), f1, 0, 0.24, 0.262);
      b.teil(quader(0.2, 0.2, 0.024), F.gold, 0, 0.24, 0.262, { keinSchatten: true });
    });
  stand(-1.25, -1.2, 0, F.rot, (i) => gewuerz(b, -0.36 + i * 0.24, 0.47, 0.05, [F.rot, F.gold, F.gruen, F.ton][i]!));
  stand(1.25, -1.2, 0, F.tuerkis, (i) => (i % 2 ? krug(b, -0.36 + i * 0.24, 0.47, 0, 0.6, F.ton, F.tuerkis) : korb(b, -0.36 + i * 0.24, 0.47, 0.03, 0.62, [F.gruen, F.rot][i >> 1]!)));
  stand(-1.55, 0.6, Math.PI / 2, F.lapis, (i) => b.teil(kasten(0.2, 0.1 + (i % 2) * 0.05, 0.36, 0.03), [F.lapis, F.leinen, F.rot, F.gold][i]!, -0.36 + i * 0.24, 0.52 + (i % 2) * 0.025, 0));
  maennchen(b, -1.25, B, -1.68, 0, F.leinen, { s: 1.45 });
  maennchen(b, 1.3, B, -1.68, 0, F.rot, { s: 1.45, haar: F.leinen });
  // Lotusbrunnen: achteckiges Becken, Säule mit goldener Schale, Wasserstrahl
  b.teil(zylinder(0.66, 0.7, 0.3, 8), F.sandHell, 0, B + 0.15, 0.05);
  b.teil(zylinder(0.7, 0.7, 0.06, 8), F.sandDunkel, 0, B + 0.03, 0.05);
  for (let i = 0; i < 8; i++) b.mit(0, 0, 0.05, (i / 8) * Math.PI * 2 + Math.PI / 8, () => b.teil(quader(0.3, 0.1, 0.012), i % 2 ? F.tuerkis : F.lapis, 0, B + 0.17, 0.635, { keinSchatten: true }));
  b.teil(zylinder(0.55, 0.55, 0.02, 8), F.wasser, 0, B + 0.275, 0.05, { glanz: true, keinSchatten: true });
  b.teil(zylinder(0.08, 0.1, 0.62, 8), F.sandHell, 0, B + 0.56, 0.05);
  b.teil(kugel(0.13, 8, 6), F.tuerkis, 0, B + 0.86, 0.05, { sy: 1.1 });
  b.teil(zylinder(0.26, 0.1, 0.08, 10), F.gold, 0, B + 1.0, 0.05, { metall: true });
  pulsierend(b, 0, B + 1.02, 0.05, (u) => {
    u.teil(zylinder(0.025, 0.045, 0.3, 6), '#bfe6f2', 0, 0.15, 0, { transparent: 0.75, keinSchatten: true });
    u.teil(kugel(0.06, 6, 5), '#bfe6f2', 0, 0.32, 0, { transparent: 0.75, keinSchatten: true });
  }, { von: 0.7, bis: 1.15, tempo: 3.1, nurY: true });
  for (const [lx, lz] of [[0.3, 0.3], [-0.32, -0.1], [0.1, -0.33]] as const) lotus(b, lx, B + 0.287, 0.05 + lz, 0.9);
  kleintier(b, 0.45, -0.42, 'katze', '#d9b06a', { y0: B + 0.3, ry: -0.8, s: 0.9 });
  // Teppichhändler vorn rechts, Garküche, Krüge
  teppich(b, 1.35, B + 0.005, 0.95, 0.9, 0.6, F.rot, 0.15);
  teppich(b, 1.5, B + 0.02, 1.2, 0.8, 0.5, F.lapis, -0.2);
  for (let i = 0; i < 3; i++) b.teil(zylinder(0.08, 0.08, 0.7, 8), [F.tuerkis, F.rot, F.gold][i]!, 1.95, B + 0.08 + (i === 2 ? 0.14 : 0), 0.75 + (i === 2 ? 0.08 : i * 0.16), { rz: Math.PI / 2, ry: 0.2 });
  const r = ofen(b, 1.9, B, -0.15, -Math.PI / 2, 0.9);
  b.teil(kugel(0.11, 8, 6), F.dunkel, 1.52, B + 0.13, -0.15, { sy: 0.8 });
  krug(b, 0.55, B, -1.95, 1.1);
  krug(b, 0.25, B, -1.85, 0.85, F.lehm);
  sack(b, -0.3, B, -1.85);
  kleintier(b, -0.55, 1.25, 'huhn', '#e8dcc0', { y0: B, ry: 1.2 });
  kleintier(b, -0.3, 1.45, 'huhn', '#a8683a', { y0: B, ry: -2 });
  // Wimpelkette zwischen den hinteren Ständen
  for (const s of [-1, 1]) b.teil(zylinder(0.02, 0.028, 1.75, 5), F.holzDunkel, s * 0.62, B + 0.875, -1.5);
  wehend(b, 0, B + 1.72, -1.5, (f) => {
    f.teil(quader(1.24, 0.012, 0.012), F.holzDunkel, 0, 0, 0);
    for (let i = 0; i < 7; i++) f.teil(kegel(0.07, 0.16, 3), i % 2 ? F.rot : F.gold, -0.51 + i * 0.17, -0.09, 0, { rx: Math.PI, sz: 0.2, flach: true });
  }, { staerke: 0.22, tempo: 1.5 });
  for (const s of [-1, 1]) feuerschale(b, s * 2.1, B, -2.1, 1.05);
  palme(b, 2.1, -1.35 + rnd() * 0.1, 0.8, rnd, B);
  return { rauch: [r], hoehe: 2.5, anker: { tafel: { pos: [1.05, B, 2.2], ry: -0.12 } } };
};

/** Corpshaus = Bier- und Festhaus: Weinlaube auf dem Dach, Bierkrüge im Gestell, Harfe, Trommel, Wimpelkette */
const corpshaus: Bauer = (b, _g, rnd) => {
  platz(b);
  weg(b, 0.45, 0, 0.9);
  const dy = lehmhaus(b, { w: 3.2, d: 2.0, h: 1.6, z: -0.6, farbe: F.lehm, band: F.tuerkis, tuerX: 0, tuer: F.holzDunkel, fenster: [-1.1, 1.1] });
  const ry = dy - 0.11;
  schild(b, 'BIERHAUS', 0, B + 1.36, 0.375, 0, 0.9, 0.17, { grund: F.gold, schrift: F.dunkel, rahmen: F.holzDunkel });
  // Weinlaube auf der Dachterrasse
  for (const px of [-1.35, -0.25]) for (const pz of [-1.4, -0.1]) b.teil(zylinder(0.03, 0.035, 0.85, 5), F.holz, px, ry + 0.425, pz);
  for (const pz of [-1.4, -0.1]) b.teil(quader(1.3, 0.04, 0.04), F.holzDunkel, -0.8, ry + 0.86, pz);
  for (let i = 0; i < 5; i++) b.teil(quader(0.03, 0.03, 1.5), F.holz, -1.35 + i * 0.275, ry + 0.89, -0.75);
  for (let i = 0; i < 8; i++) b.teil(ikosaeder(0.13 + rnd() * 0.05, 0), i % 2 ? F.gruen : F.gruenDunkel, -1.35 + rnd() * 1.1, ry + 0.95, -1.4 + rnd() * 1.3, { flach: true });
  for (let i = 0; i < 4; i++) b.teil(kugel(0.055, 6, 5), F.lapis, -1.2 + i * 0.3, ry + 0.78, -1.25 + (i % 2) * 0.9, { sy: 1.4 });
  b.teil(zylinder(0.2, 0.2, 0.04, 8), F.holz, -0.8, ry + 0.26, -0.75);
  b.teil(zylinder(0.04, 0.06, 0.26, 6), F.holzDunkel, -0.8, ry + 0.13, -0.75);
  maennchen(b, -1.1, ry, -0.75, 1.57, F.leinen, { sitzt: true, s: 1.25 });
  maennchen(b, -0.5, ry, -0.75, -1.57, F.rot, { sitzt: true, s: 1.25 });
  sonnensegel(b, 0.9, ry + 0.82, -0.6, 1.1, 1.5, F.rot, F.leinen, { pfosten: 0.82, neigung: 0.08 });
  krug(b, 0.75, ry, -1.2, 0.9);
  krug(b, 1.1, ry, -1.05, 0.75, F.lehmDunkel);
  treppe(b, 1.86, 0.32, Math.PI / 2, 1.64);
  // Bierkrüge im Holzgestell
  b.teil(kasten(1.0, 0.05, 0.36, 0.01), F.holz, -1.55, B + 0.26, 0.9);
  for (const s of [-1, 1]) b.teil(kasten(0.06, 0.26, 0.34, 0.01), F.holzDunkel, -1.55 + s * 0.46, B + 0.13, 0.9);
  for (let i = 0; i < 3; i++) krug(b, -1.85 + i * 0.3, B + 0.12, 0.9, 1.25, F.ton, F.tuerkis);
  // Tisch mit Bechern, Hocker
  b.teil(zylinder(0.32, 0.32, 0.05, 10), F.holz, 1.15, B + 0.33, 1.2);
  b.teil(zylinder(0.06, 0.1, 0.3, 6), F.holzDunkel, 1.15, B + 0.15, 1.2);
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1 + 0.4;
    b.teil(zylinder(0.045, 0.035, 0.09, 6), F.ton, 1.15 + Math.cos(a) * 0.17, B + 0.4, 1.2 + Math.sin(a) * 0.17);
    b.teil(zylinder(0.046, 0.046, 0.02, 6), F.leinen, 1.15 + Math.cos(a) * 0.17, B + 0.45, 1.2 + Math.sin(a) * 0.17);
    b.teil(zylinder(0.11, 0.13, 0.2, 8), F.schilf, 1.15 + Math.cos(a) * 0.52, B + 0.1, 1.2 + Math.sin(a) * 0.52);
  }
  // Bogenharfe und Trommel
  b.mit(0.72, B, 0.72, 0.4, () => {
    b.teil(kasten(0.14, 0.12, 0.42, 0.04), F.holz, 0, 0.06, 0);
    b.teil(quader(0.035, 0.9, 0.035), F.holzDunkel, 0, 0.5, -0.26, { rx: -0.3 });
    b.teil(kugel(0.045, 6, 5), F.gold, 0, 0.94, -0.39, { metall: true });
    for (let i = 0; i < 5; i++) b.teil(zylinder(0.004, 0.004, 0.42 + i * 0.09, 3), F.gold, 0, 0.3 + i * 0.05, -0.02 - i * 0.045, { rx: -0.42 });
  });
  b.teil(zylinder(0.15, 0.12, 0.3, 10), F.rot, -0.75, B + 0.15, 0.78);
  b.teil(zylinder(0.155, 0.155, 0.03, 10), F.leinen, -0.75, B + 0.31, 0.78);
  // Wimpelkette über der Fassade
  wehend(b, 0, B + 1.6, 0.5, (f) => {
    f.teil(quader(3.0, 0.012, 0.012), F.holzDunkel, 0, 0, 0);
    for (let i = 0; i < 15; i++) f.teil(kegel(0.07, 0.17, 3), i % 2 ? F.rot : F.gold, -1.4 + i * 0.2, -0.095, 0, { rx: Math.PI, sz: 0.2, flach: true });
  }, { staerke: 0.2, tempo: 1.4 });
  for (const s of [-1, 1]) feuerschale(b, s * 0.74, B, 0.72 + (s > 0 ? 0.45 : 0), 0.7);
  kleintier(b, 0.6, 1.55, 'hund', '#b08a5a', { y0: B, ry: 2.6 });
  const r = ofen(b, -2.03, B, -0.2, 0, 0.95);
  palme(b, 2.2, 1.25, 0.8, rnd, B);
  return { rauch: [r], hoehe: 3.2 };
};

/** Bank = Schatzkammer mit goldener Pyramidenspitze, Schakal-Wächtern und Kornspeichern */
const bank: Bauer = (b) => {
  platz(b);
  weg(b, 0.85, -0.5, 0.9);
  const mx = -0.5;
  const mz = -0.5;
  b.teil(stumpf(2.7, 2.3, 2.36, 1.96, 2.5), F.sand, mx, B + 1.25, mz);
  b.teil(kasten(2.78, 0.22, 2.38, 0.03), F.sandDunkel, mx, B + 0.11, mz);
  for (const yy of [0.7, 1.2]) b.teil(kasten(2.7 - 0.136 * yy + 0.012, 0.014, 2.3 - 0.136 * yy + 0.012, 0.004), F.sandDunkel, mx, B + yy, mz, { keinSchatten: true });
  b.teil(kasten(2.7 - 0.136 * 1.95 + 0.03, 0.1, 2.3 - 0.136 * 1.95 + 0.03, 0.01), F.gold, mx, B + 1.95, mz, { metall: true });
  const oy = hohlkehle(b, mx, B + 2.5, mz, 2.36, 1.96, { name: 'dach2' });
  b.teil(stumpf(1.9, 1.7, 1.6, 1.4, 0.3), F.sandHell, mx, oy + 0.15, mz);
  b.teil(pyramide(1.5, 0.95), F.gold, mx, oy + 0.3 + 0.475, mz, { name: 'dach', metall: true, sz: 0.9 });
  const vorn = (y: number) => mz + 1.15 - 0.068 * y + 0.006;
  // schweres Tor mit Goldbändern und Nieten
  pforte(b, mx, mz + 1.16, 0, { w: 0.74, h: 1.2, farbe: F.holzDunkel });
  for (const yy of [0.3, 0.62, 0.94]) {
    b.teil(quader(0.68, 0.055, 0.014), F.gold, mx, B + yy, mz + 1.225, { metall: true });
    for (let i = -2; i <= 2; i++) b.teil(kugel(0.022, 5, 4), F.gold, mx + i * 0.14, B + yy + 0.1, mz + 1.225, { metall: true });
  }
  for (const s of [-1, 1]) {
    schakal(b, mx + s * 0.86, 1.08, 0);
    fenster(b, mx + s * 0.82, B + 1.6, vorn(1.6), 0, { w: 0.2, h: 0.34, rahmen: F.sandDunkel });
    for (const q of [-1, 1]) b.teil(quader(0.02, 0.38, 0.02), F.gold, mx + s * 0.82 + q * 0.045, B + 1.6, vorn(1.6) + 0.05, { metall: true });
    fenster(b, mx + s * (1.35 - 0.068 * 1.5 + 0.006), B + 1.5, mz, (s * Math.PI) / 2, { w: 0.2, h: 0.34, rahmen: F.sandDunkel });
    hieroBand(b, mx + s * 0.82, B + 1.18, vorn(1.18), 0, 0.5);
  }
  schild(b, 'SCHATZHAUS', mx, B + 2.22, vorn(2.22) + 0.01, 0, 1.3, 0.2, { grund: F.gold, schrift: F.dunkel, rahmen: F.holzDunkel });
  // Kornspeicher: drei Bienenkorb-Silos auf einem Sockel, Leiter
  b.teil(kasten(1.1, 0.14, 3.0, 0.03), F.sandDunkel, 1.62, B + 0.07, -0.5);
  [-1.4, -0.5, 0.4].forEach((sz, i) => {
    const h = 1.0 + (i % 2) * 0.28;
    b.teil(zylinder(0.4, 0.46, h, 10), F.kalk, 1.62, B + 0.14 + h / 2, sz);
    b.teil(zylinder(0.452, 0.458, 0.07, 10), F.rot, 1.62, B + 0.3, sz, { keinSchatten: true });
    b.teil(halbkugel(0.4, 12), F.lehmHell, 1.62, B + 0.14 + h, sz, { sy: 1.3, name: 'dach2' });
    b.teil(zylinder(0.09, 0.11, 0.08, 8), F.lehmDunkel, 1.62, B + 0.14 + h + 0.52, sz);
    b.teil(kasten(0.04, 0.24, 0.2, 0.01), F.holz, 2.06, B + 0.52, sz);
  });
  for (const q of [-1, 1]) b.teil(quader(0.03, 1.35, 0.03), F.holz, 1.62 + q * 0.12, B + 0.75, 1.02, { rx: -0.33 });
  for (let i = 0; i < 5; i++) b.teil(quader(0.24, 0.025, 0.025), F.holzDunkel, 1.62, B + 0.3 + i * 0.24, 1.17 - i * 0.082);
  sack(b, 1.15, B, 1.3);
  sack(b, 1.42, B, 1.5, 0.9);
  sack(b, 1.27, B + 0.2, 1.4, 0.8);
  korb(b, 1.85, B, 1.45, 1.0, F.gold);
  // offene Truhe mit Gold, Goldringe und Barren
  b.mit(-1.9, B, 1.35, 0.5, () => {
    b.teil(kasten(0.46, 0.26, 0.3, 0.02), F.holz, 0, 0.13, 0);
    b.teil(kasten(0.46, 0.08, 0.3, 0.03), F.holzDunkel, 0, 0.36, -0.14, { rx: -0.9 });
    b.teil(kasten(0.38, 0.05, 0.22, 0.02), F.gold, 0, 0.27, 0, { metall: true });
    for (const s of [-1, 1]) b.teil(quader(0.04, 0.27, 0.31), F.gold, s * 0.16, 0.135, 0, { metall: true });
  });
  pulsierend(b, -1.9, B + 0.5, 1.35, (u) => u.teil(ikosaeder(0.035, 0), '#fff1a8', 0, 0, 0, { leuchten: '#ffd66b', keinSchatten: true }), { von: 0.3, bis: 1.4, tempo: 3.2 });
  for (let i = 0; i < 4; i++) b.teil(torus(0.06, 0.02), F.gold, -1.42, B + 0.02 + i * 0.04, 1.6, { rx: Math.PI / 2, metall: true });
  for (let i = 0; i < 3; i++) b.teil(stumpf(0.2, 0.1, 0.15, 0.06, 0.06), F.gold, -1.15 + (i === 2 ? 0.0 : i * 0.0), B + 0.03 + (i === 2 ? 0.06 : 0), 1.42 + (i === 2 ? 0.06 : i * 0.12), { metall: true });
  feuerschale(b, -1.78, B, 0.9, 0.75);
  feuerschale(b, 0.78, B, 0.9, 0.75);
  mast(b, -2.2, -0.3, 2.7, F.lapis);
  kleintier(b, 0.95, 1.62, 'katze', '#d9b06a', { y0: B, ry: -0.6 });
  const r = raeucherschale(b, mx + 0.85, oy, mz - 0.6);
  return { rauch: [r], hoehe: 4.4 };
};

/** Börse = Handelshof: Hof zwischen drei Flügeln, große Waage, Kurstafel, Gewürze, Amphoren, Lastkamel */
const boerse: Bauer = (b) => {
  platz(b);
  b.teil(stumpf(4.0, 1.2, 3.9, 1.1, 1.8), F.kalk, 0, B + 0.9, -1.6);
  b.teil(kasten(4.03, 0.28, 1.23, 0.02), F.lapis, 0, B + 0.14, -1.6);
  const dachY = hohlkehle(b, 0, B + 1.8, -1.6, 3.9, 1.1, { name: 'dach' });
  for (const s of [-1, 1]) {
    b.teil(stumpf(1.15, 2.0, 1.06, 1.92, 1.45), F.lehmHell, s * 1.42, B + 0.725, -0.05);
    b.teil(kasten(1.18, 0.28, 2.03, 0.02), F.lapis, s * 1.42, B + 0.14, -0.05);
    hohlkehle(b, s * 1.42, B + 1.45, -0.05, 1.06, 1.92, { name: 'dach2', h: 0.18 });
    for (const cz of [-0.75, -0.05, 0.65]) saeule(b, s * 0.76, cz, 1.42, 'lotus', B, 0.09);
    for (const cz of [-0.4, 0.3]) fenster(b, s * 0.83, B + 0.95, cz, (-s * Math.PI) / 2, { w: 0.22, h: 0.36, rahmen: F.sandDunkel });
    for (const cz of [-0.55, 0.45]) gitterfenster(b, s * 1.975, B + 0.95, cz, (s * Math.PI) / 2);
    mast(b, s * 1.8, -1.6, 1.3, s < 0 ? F.rot : F.tuerkis, dachY);
  }
  pforte(b, 0, -1.02, 0, { w: 0.6, h: 1.0, farbe: F.holzDunkel });
  schild(b, 'HANDELSHOF', 0, B + 1.55, -1.035, 0, 1.3, 0.18, { grund: F.gold, schrift: F.dunkel, rahmen: F.holzDunkel });
  gitterfenster(b, -1.42, B + 0.95, 0.925, 0);
  // Hofpflaster und die große Waage – der Balken pendelt
  b.teil(zylinder(0.56, 0.56, 0.02, 12), F.sandDunkel, 0, B + 0.012, 0.15, { keinSchatten: true });
  b.teil(zylinder(0.46, 0.46, 0.022, 12), F.tuerkis, 0, B + 0.014, 0.15, { keinSchatten: true });
  b.teil(zylinder(0.4, 0.4, 0.024, 12), F.sandHell, 0, B + 0.016, 0.15, { keinSchatten: true });
  b.teil(zylinder(0.16, 0.2, 0.1, 8), F.sandDunkel, 0, B + 0.05, 0.15);
  b.teil(zylinder(0.03, 0.04, 1.3, 6), F.gold, 0, B + 0.72, 0.15, { metall: true });
  b.teil(kugel(0.055, 6, 5), F.gold, 0, B + 1.42, 0.15, { metall: true });
  pendelnd(b, 0, B + 1.32, 0.15, (u) => {
    u.teil(quader(1.1, 0.035, 0.035), F.gold, 0, 0, 0, { metall: true });
    for (const s of [-1, 1]) {
      for (const q of [-1, 1]) u.teil(zylinder(0.005, 0.005, 0.47, 4), F.gold, s * 0.52 + q * 0.06, -0.23, 0, { rz: q * 0.13, metall: true });
      u.teil(zylinder(0.17, 0.09, 0.05, 10), F.gold, s * 0.52, -0.48, 0, { metall: true });
    }
    u.teil(kegel(0.09, 0.14, 8), F.rot, -0.52, -0.39, 0);
    for (let i = 0; i < 3; i++) u.teil(quader(0.07, 0.05 + i * 0.02, 0.07), F.lapis, 0.44 + i * 0.08, -0.43 + i * 0.01, 0);
  }, { winkel: 0.085, tempo: 0.9 });
  // Kurstafel: steigende Balken und Linie
  b.mit(1.42, B + 0.85, 0.93, 0, () => {
    b.teil(kasten(0.86, 0.8, 0.05, 0.02), F.kalk, 0, 0, 0.02);
    b.teil(kasten(0.92, 0.07, 0.07, 0.02), F.gold, 0, 0.42, 0.025, { metall: true });
    for (let i = 0; i < 5; i++) b.teil(quader(0.09, 0.12 + i * 0.09 - (i === 2 ? 0.08 : 0), 0.014), i % 2 ? F.tuerkis : F.lapis, -0.3 + i * 0.15, -0.3 + (0.12 + i * 0.09 - (i === 2 ? 0.08 : 0)) / 2, 0.052, { keinSchatten: true });
    for (let i = 0; i < 4; i++) b.teil(quader(0.17, 0.02, 0.016), F.rot, -0.225 + i * 0.15, 0.02 + i * 0.075 + (i === 1 ? -0.03 : 0), 0.054, { rz: i === 1 ? -0.25 : 0.55, keinSchatten: true });
    b.teil(kegel(0.035, 0.08, 3), F.rot, 0.33, 0.33, 0.054, { rz: -0.6, sz: 0.3, keinSchatten: true });
  });
  // Gewürzstand unter dem Segel, Amphoren im Hof, Ballen
  b.teil(kasten(0.98, 0.22, 0.32, 0.03), F.lehm, -1.42, B + 0.11, 1.3);
  [F.rot, F.gold, F.gruen, F.ton].forEach((f, i) => gewuerz(b, -1.78 + i * 0.24, B + 0.22, 1.3, f));
  sonnensegel(b, -1.42, B + 1.28, 1.3, 1.1, 0.72, F.rot, F.leinen, { neigung: 0.25, pfosten: 1.28 });
  for (let i = 0; i < 3; i++) krug(b, -0.5, B, -0.65 + i * 0.32, 0.95, i % 2 ? F.lehm : F.ton, F.tuerkis);
  for (let i = 0; i < 2; i++) {
    b.teil(kasten(0.34, 0.2, 0.26, 0.05), F.leinen, 0.5, B + 0.1 + i * 0.2, -0.6 + i * 0.03);
    b.teil(quader(0.03, 0.21, 0.27), F.holzDunkel, 0.5, B + 0.1 + i * 0.2, -0.6 + i * 0.03, { keinSchatten: true });
  }
  sack(b, 0.5, B, -0.2, 0.9);
  b.mit(0, B, 0, 0, () => tier(b, 1.5, 1.5, 'kamel', '#c9a36a', { ry: 2.75, s: 0.8, sattel: F.rot }));
  for (const s of [-1, 1]) feuerschale(b, s * 0.62, B, 1.08, 0.72);
  const r = raeucherschale(b, 0.9, dachY, -1.6);
  return { rauch: [r], hoehe: 3.5 };
};

/** Einkaufsladen = Basarstand: offene Ladenfront, Theke mit Körben, großes gestreiftes Segel, hängende Waren */
const einkaufsladen: Bauer = (b, _g, rnd) => {
  platz(b);
  const dy = lehmhaus(b, { w: 3.1, d: 1.7, h: 1.5, z: -0.9, farbe: F.kalk, band: F.rot, fenster: [], dach: ['dach2', 'dach2'] });
  const ry = dy - 0.11;
  lehmhaus(b, { w: 1.3, d: 1.2, h: 0.9, x: -0.8, z: -1.0, y0: B + 1.52, farbe: F.lehmHell, band: null, fenster: [0], seiten: false, dach: ['dach2', 'dach2'] });
  // offene Ladenfront mit Regalen
  b.teil(quader(2.4, 0.95, 0.04), F.dunkel, 0, B + 0.78, -0.06);
  b.teil(kasten(2.56, 0.1, 0.1, 0.02), F.holz, 0, B + 1.3, -0.04);
  for (const s of [-1, 1]) b.teil(kasten(0.1, 1.3, 0.1, 0.02), F.holz, s * 1.25, B + 0.65, -0.04);
  for (let r = 0; r < 2; r++) {
    b.teil(quader(2.3, 0.03, 0.09), F.holz, 0, B + 0.74 + r * 0.28, -0.03);
    for (let i = 0; i < 10; i++) b.teil(zylinder(0.05, 0.04, 0.1, 6), [F.ton, F.tuerkis, F.gold, F.lehm][(i + r) % 4]!, -1.03 + i * 0.23, B + 0.805 + r * 0.28, -0.02);
  }
  // Theke mit Zeichenband und Körben voller Früchte
  b.teil(kasten(2.5, 0.5, 0.42, 0.03), F.lehm, 0, B + 0.25, 0.35);
  b.teil(kasten(2.6, 0.05, 0.5, 0.015), F.holz, 0, B + 0.525, 0.35);
  hieroBand(b, 0, B + 0.28, 0.566, 0, 2.1);
  [F.rot, F.gold, F.gruen, F.ton, F.leinen, F.gruenDunkel].forEach((f, i) => korb(b, -1.0 + i * 0.36, B + 0.55, 0.35, 0.8, f));
  maennchen(b, 0.2, B, 0.0, 0, F.tuerkis, { s: 1.5 });
  kleintier(b, 1.12, 0.36, 'katze', '#3a3028', { y0: B + 0.55, ry: 0.3, s: 0.9 });
  // Segel und Vorderbalken, daran pendeln Zwiebelzopf, Fische und eine Lampe
  sonnensegel(b, 0, B + 1.34, 0.62, 3.0, 1.45, F.rot, F.leinen, { neigung: 0.2, namen: true });
  for (const s of [-1, 1]) b.teil(zylinder(0.028, 0.035, 1.2, 5), F.holzDunkel, s * 1.42, B + 0.6, 1.3);
  b.teil(quader(2.9, 0.04, 0.04), F.holzDunkel, 0, B + 1.19, 1.3);
  pendelnd(b, -0.75, B + 1.17, 1.3, (u) => {
    u.teil(zylinder(0.006, 0.006, 0.12, 3), F.schilf, 0, -0.06, 0);
    for (let i = 0; i < 4; i++) u.teil(kugel(0.045, 6, 5), i % 2 ? F.leinen : F.ton, (i % 2 ? 1 : -1) * 0.025, -0.15 - i * 0.065, 0);
  }, { achse: 'x', winkel: 0.14 });
  pendelnd(b, 0.7, B + 1.17, 1.3, (u) => {
    for (const q of [-1, 1]) {
      u.teil(kugel(0.045, 6, 5), F.wasser, q * 0.06, -0.24 - (q > 0 ? 0.05 : 0), 0, { sy: 2.4, sz: 0.5 });
      u.teil(kegel(0.04, 0.07, 3), F.wasser, q * 0.06, -0.38 - (q > 0 ? 0.05 : 0), 0, { sz: 0.3, flach: true });
    }
    u.teil(quader(0.14, 0.012, 0.012), F.schilf, 0, -0.1, 0);
  }, { achse: 'x', winkel: 0.16, tempo: 1.1 });
  pendelnd(b, 0, B + 1.17, 1.3, (u) => {
    u.teil(zylinder(0.006, 0.006, 0.14, 3), F.gold, 0, -0.07, 0);
    u.teil(kugel(0.05, 6, 5), '#ffcf6b', 0, -0.18, 0, { leuchten: '#ffb02e', keinSchatten: true });
  }, { achse: 'x', winkel: 0.1, tempo: 1.7 });
  b.licht(0, B + 0.95, 1.3, 1.8);
  // Teppich an der Seitenwand weht, Krüge, Rollen, Säcke
  wehend(b, 1.6, B + 1.42, -0.9, (f) => {
    f.teil(quader(0.014, 0.85, 0.7), F.lapis, 0, -0.425, 0);
    for (const yy of [-0.15, -0.42, -0.7]) f.teil(quader(0.018, 0.06, 0.7), yy === -0.42 ? F.leinen : F.gold, 0, yy, 0);
  }, { achse: 'z', staerke: 0.07 });
  krug(b, -1.95, B, 0.4, 1.35);
  krug(b, -1.8, B, 0.85, 1.05, F.lehm, F.tuerkis);
  korb(b, -1.75, B, 1.4, 1.0, F.gruen);
  for (let i = 0; i < 3; i++) b.teil(zylinder(0.08, 0.08, 0.6, 8), [F.tuerkis, F.rot, F.gold][i]!, 1.95, B + 0.3, 0.3 + i * 0.17, { rx: 0.12 });
  sack(b, 1.75, B, 1.45);
  sack(b, 2.0, B, 1.2, 0.85);
  // Dach: Vorratskrüge, Ofen, Schild
  for (let i = 0; i < 3; i++) krug(b, 0.55 + i * 0.3, ry, -1.4, 0.9, i % 2 ? F.lehm : F.ton);
  const r = ofen(b, 1.1, ry, -0.75, 0, 0.8);
  schild(b, 'BASAR', 0.55, dy + 0.22, -0.12, 0, 1.0, 0.26, { grund: F.gold, schrift: F.dunkel, rahmen: F.holzDunkel });
  for (const s of [-1, 1]) b.teil(quader(0.04, 0.3, 0.04), F.holzDunkel, 0.55 + s * 0.4, dy + 0.08, -0.14);
  palme(b, -2.15, -1.6 + rnd() * 0.1, 0.8, rnd, B);
  return { rauch: [r], hoehe: 3.2 };
};

/** Kirchturm = Obelisk-Turm: gestufter Sockel, geböschter Schaft, Uhrgeschoss, goldene Spitze */
const TURM = { tz: -0.45, uhrY: B + 4.1, uhrHalb: 0.76, tuerZ: 0.92, lampeY: B + 1.75 };
const kirchturm: Bauer = (b, _g, rnd) => {
  platz(b);
  weg(b, 0.95, 0, 0.9);
  const tz = TURM.tz;
  b.teil(kasten(2.7, 0.2, 2.7, 0.03), F.sandDunkel, 0, B + 0.1, tz);
  b.teil(kasten(2.3, 0.18, 2.3, 0.03), F.sand, 0, B + 0.29, tz);
  const y0 = B + 0.38;
  b.teil(stumpf(1.8, 1.8, 1.5, 1.5, 3.0), F.sandHell, 0, y0 + 1.5, tz);
  const halb = (y: number) => 0.9 - 0.15 * (y / 3.0) + 0.008;
  for (const yy of [0.9, 2.5]) b.teil(kasten(halb(yy) * 2, 0.06, halb(yy) * 2, 0.01), yy < 1 ? F.tuerkis : F.gold, 0, y0 + yy, tz, { keinSchatten: true });
  for (let k = 0; k < 4; k++)
    b.mit(0, 0, tz, (k * Math.PI) / 2, () => {
      for (const q of [-1, 1]) hieroBand(b, q * 0.48, y0 + 1.7, halb(1.7), 0, 1.3, { hoch: true });
      if (k) fenster(b, 0, y0 + 1.75, halb(1.75), 0, { w: 0.22, h: 0.5, rahmen: F.sandDunkel });
      hieroBand(b, 0, B + 5.75, 0.6 - 0.2 * (0.65 / 2.0) + 0.008, 0, 1.2, { hoch: true, s: 1.2 });
    });
  fenster(b, 0, y0 + 2.05, halb(2.05), 0, { w: 0.22, h: 0.4, rahmen: F.sandDunkel });
  // Uhrgeschoss
  b.teil(kasten(1.64, 0.1, 1.64, 0.02), F.sandDunkel, 0, B + 3.4, tz);
  b.teil(kasten(1.44, 1.4, 1.44, 0.03), F.sand, 0, B + 4.1, tz);
  const ky = hohlkehle(b, 0, B + 4.8, tz, 1.44, 1.44, { name: 'dach2', h: 0.2 });
  const zeiger = turmUhr(b, { tz, y: TURM.uhrY, halb: 0.72, radius: 0.54, grund: '#f8eed2', schrift: F.lapis, rahmen: F.gold, zeiger: F.dunkel });
  // oberer Schaft und goldene Spitze
  b.teil(stumpf(1.2, 1.2, 0.8, 0.8, 2.0), F.sandHell, 0, ky + 1.0, tz);
  b.teil(pyramide(0.92, 1.25), F.gold, 0, ky + 2.0 + 0.625, tz, { name: 'dach', metall: true });
  pulsierend(b, 0, ky + 3.32, tz, (u) => u.teil(ikosaeder(0.07, 0), '#fff1a8', 0, 0, 0, { leuchten: '#ffd66b', keinSchatten: true }), { von: 0.7, bis: 1.3, tempo: 1.6 });
  b.licht(0, ky + 3.1, tz, 2.6);
  pforte(b, 0, tz + 0.9, 0, { w: 0.5, h: 0.95, farbe: F.holzDunkel, y0, stufe: false });
  b.teil(kasten(0.9, 0.1, 0.5, 0.02), F.sandDunkel, 0, B + 0.24, tz + 1.3);
  b.teil(kasten(1.0, 0.1, 0.5, 0.02), F.sandDunkel, 0, B + 0.1, tz + 1.5);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) obelisk(b, sx * 1.14, tz + sz * 1.14, 0.8, { w: 0.15, y0: B + 0.2 });
    feuerschale(b, sx * 0.72, B + 0.2, tz + 1.14 - 0.42, 0.72);
  }
  // Sonnenuhr im Hof
  b.teil(zylinder(0.36, 0.4, 0.14, 12), F.sandHell, 1.7, B + 0.07, 1.25);
  b.teil(zylinder(0.3, 0.3, 0.012, 12), F.kalk, 1.7, B + 0.146, 1.25, { keinSchatten: true });
  for (let i = 0; i < 7; i++) b.mit(1.7, 0, 1.25, -1.2 + i * 0.4, () => b.teil(quader(0.012, 0.004, 0.12), F.lapis, 0, B + 0.154, -0.2, { keinSchatten: true }));
  b.teil(stumpf(0.03, 0.26, 0.03, 0.02, 0.22), F.gold, 1.7, B + 0.26, 1.25, { metall: true });
  schakal(b, -1.75, 1.3, 0.5, B, 0.85);
  palme(b, -2.1, -2.0, 0.9, rnd, B);
  palme(b, 2.15, -1.9, 0.75, rnd, B);
  kreisend(b, 0, ky + 2.6, tz, 1.5, (u) => falke(u, 1.2), { tempo: 0.55, hub: 0.2 });
  kreisend(b, 0, ky + 1.7, tz, 2.1, (u) => falke(u, 1.0), { tempo: -0.4, hub: 0.25 });
  return { rauch: [V(0.72, B + 1.35, tz + 0.72)], hoehe: 8.6, zeiger, anker: { turm: TURM } };
};

/** Codehaus = Werkstatt der Baumeister und Sternkundigen: Sternwarte mit Kuppel, Ringkugel, Zeichentisch, Lot am Dreibein */
const codehaus: Bauer = (b) => {
  platz(b);
  weg(b, 0.45, -0.6, 0.8);
  const dy = lehmhaus(b, { w: 2.5, d: 2.0, h: 1.6, x: -0.6, z: -0.6, farbe: F.kalk, band: F.lapis, tuerX: 0, fenster: [-0.8, 0.8], dach: ['dach2', 'dach2'] });
  const ry = dy - 0.11;
  // glimmende Oberlichter der Rechenkammer
  for (const fx of [-0.8, 0, 0.8]) fenster(b, -0.6 + fx, B + 1.38, 0.36, 0, { w: 0.3, h: 0.1, rahmen: F.holzDunkel, leuchten: '#6fe6d8' });
  // Sternwarte: runder Turm, Umgang, Lapis-Kuppel mit goldenen Sternen
  const tx = 1.42;
  const tz = -0.95;
  b.teil(zylinder(0.6, 0.72, 2.6, 10), F.sandHell, tx, B + 1.3, tz);
  b.teil(zylinder(0.74, 0.78, 0.18, 10), F.sandDunkel, tx, B + 0.09, tz);
  for (const yy of [0.9, 1.8]) b.teil(zylinder(0.72 - 0.046 * yy + 0.006, 0.72 - 0.046 * yy + 0.01, 0.07, 10), yy < 1 ? F.tuerkis : F.gold, tx, B + yy, tz, { keinSchatten: true });
  b.teil(zylinder(0.82, 0.66, 0.14, 10), F.sandDunkel, tx, B + 2.62, tz);
  for (let i = 0; i < 10; i++) b.teil(kasten(0.14, 0.14, 0.07, 0.015), F.sandHell, tx + Math.sin((i * Math.PI) / 5) * 0.78, B + 2.76, tz + Math.cos((i * Math.PI) / 5) * 0.78, { ry: (i * Math.PI) / 5 });
  b.teil(halbkugel(0.6, 14), F.lapis, tx, B + 2.69, tz, { name: 'dach' });
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4;
    const e = 0.25 + ((i * 37) % 10) * 0.1;
    b.teil(ikosaeder(0.035, 0), F.gold, tx + Math.cos(a) * Math.cos(e) * 0.6, B + 2.69 + Math.sin(e) * 0.6, tz + Math.sin(a) * Math.cos(e) * 0.6, { keinSchatten: true });
  }
  b.teil(zylinder(0.018, 0.018, 0.8, 5), F.gold, tx + 0.3, B + 3.25, tz + 0.3, { rz: -0.7, ry: -0.78, metall: true });
  for (const [a, y] of [[0.5, 1.3], [0.25, 2.1]] as const) fenster(b, tx + Math.sin(a) * (0.72 - 0.046 * y + 0.005), B + y, tz + Math.cos(a) * (0.72 - 0.046 * y + 0.005), a, { w: 0.18, h: 0.4, rahmen: F.sandDunkel });
  b.teil(zylinder(0.012, 0.012, 0.5, 4), F.gold, tx, B + 3.5, tz, { metall: true });
  pulsierend(b, tx, B + 3.8, tz, (u) => u.teil(ikosaeder(0.08, 0), '#fff1a8', 0, 0, 0, { leuchten: '#ffd66b', keinSchatten: true }), { von: 0.75, bis: 1.25, tempo: 2.2 });
  b.licht(tx, B + 3.7, tz, 2.0);
  // Ringkugel auf dem Dach dreht sich, Sternkundiger daneben
  b.teil(zylinder(0.03, 0.07, 0.42, 6), F.dunkel, -1.15, ry + 0.21, -1.0);
  drehend(b, -1.15, ry + 0.74, -1.0, (u) => {
    u.teil(torus(0.3, 0.018), F.gold, 0, 0, 0, { metall: true });
    u.teil(torus(0.3, 0.018), F.gold, 0, 0, 0, { rx: Math.PI / 2, metall: true });
    u.teil(torus(0.27, 0.015), F.gold, 0, 0, 0, { ry: Math.PI / 2, rx: 0.4, metall: true });
    u.teil(ikosaeder(0.09, 1), F.tuerkis, 0, 0, 0);
  }, { achse: 'y', tempo: 0.45 });
  maennchen(b, -0.45, ry, -0.9, -1.3, F.lapis, { s: 1.45, haar: false });
  b.teil(kasten(0.5, 0.3, 0.12, 0.02), F.sandHell, -0.2, ry + 0.15, -0.2);
  b.teil(stumpf(0.03, 0.3, 0.03, 0.02, 0.2), F.gold, -0.2, ry + 0.4, -0.2, { metall: true });
  const r = ofen(b, 0.25, ry, -1.2, 0, 0.75);
  // Zeichentisch mit Bauplan, Winkel und Öllampe
  b.mit(0.8, B, 1.15, -0.15, () => {
    for (const s of [-1, 1]) {
      b.teil(quader(0.04, 0.5, 0.04), F.holzDunkel, s * 0.34, 0.25, -0.16, { rx: 0.12 });
      b.teil(quader(0.04, 0.4, 0.04), F.holzDunkel, s * 0.34, 0.2, 0.18, { rx: -0.12 });
    }
    b.teil(kasten(0.86, 0.04, 0.54, 0.01), F.holz, 0, 0.47, 0, { rx: 0.22 });
    b.teil(quader(0.66, 0.008, 0.4), F.leinen, 0, 0.495, 0, { rx: 0.22, keinSchatten: true });
    for (const [px, rz, l] of [[-0.1, 1.0, 0.3], [0.05, -1.0, 0.3], [-0.02, 0, 0.3]] as const) b.teil(quader(l, 0.012, 0.014), F.lapis, px, 0.502 + (rz ? 0 : 0.028), 0.01 + (rz ? 0 : 0.11), { rx: 0.22 + 1.5708, rz, keinSchatten: true });
    b.teil(quader(0.2, 0.012, 0.03), F.gold, 0.24, 0.52, -0.1, { rx: 0.22, metall: true });
    b.teil(quader(0.03, 0.012, 0.16), F.gold, 0.33, 0.508, -0.03, { rx: 0.22, metall: true });
    b.teil(zylinder(0.05, 0.04, 0.05, 6), F.ton, -0.36, 0.56, -0.2);
  });
  flamme(b, 0.47, B + 0.58, 0.9, { s: 0.45, licht: 1.2 });
  // Modell-Pyramide, Lot am Dreibein, Messlatten, Steinblock auf Rollen
  b.teil(kasten(0.56, 0.18, 0.56, 0.02), F.sandDunkel, 1.8, B + 0.09, 1.35);
  b.teil(pyramide(0.46, 0.32), F.sandHell, 1.8, B + 0.34, 1.35, { flach: true });
  b.teil(pyramide(0.12, 0.085), F.gold, 1.8, B + 0.46, 1.35, { metall: true });
  for (let i = 0; i < 3; i++) {
    const a = (i * 2 * Math.PI) / 3 + 0.5;
    b.teil(quader(0.035, 1.18, 0.035), F.holz, -1.78 + Math.sin(a) * 0.16, B + 0.56, 1.2 + Math.cos(a) * 0.16, { rz: Math.sin(a) * 0.28, rx: -Math.cos(a) * 0.28 });
  }
  pendelnd(b, -1.78, B + 1.08, 1.2, (u) => {
    u.teil(zylinder(0.005, 0.005, 0.72, 3), F.dunkel, 0, -0.36, 0);
    u.teil(kegel(0.05, 0.13, 6), F.gold, 0, -0.78, 0, { rx: Math.PI, metall: true });
  }, { winkel: 0.13, tempo: 1.7 });
  for (let i = 0; i < 3; i++) b.teil(quader(0.03, 1.2, 0.03), i % 2 ? F.rot : F.leinen, -1.92 + i * 0.07, B + 0.6, 0.47, { rx: -0.12 });
  b.teil(torus(0.1, 0.03), F.schilf, -1.2, B + 0.03, 0.9, { rx: Math.PI / 2 });
  b.teil(kasten(0.42, 0.3, 0.32, 0.02), F.sandHell, 0.15, B + 0.23, 0.72);
  for (const s of [-1, 1]) b.teil(zylinder(0.04, 0.04, 0.44, 6), F.holz, 0.15 + s * 0.12, B + 0.04, 0.72, { rx: Math.PI / 2 });
  schild(b, 'BAUMEISTER', -0.6, B + 1.2, 0.375, 0, 0.9, 0.13, { grund: F.kalk, schrift: F.lapis, rahmen: F.gold });
  return { rauch: [r], hoehe: 4.1 };
};

/** Atelier = Steinmetz und Wandmaler: bemalte Wand mit Gerüst, halbfertiger Koloss, Farbtöpfe */
const atelier: Bauer = (b) => {
  platz(b);
  weg(b, 0.2, 0.75, 0.8);
  const dy = lehmhaus(b, { w: 2.3, d: 1.8, h: 1.5, x: 0.95, z: -0.75, farbe: F.kalk, band: F.gold, tuerX: -0.2, fenster: [0.6], dach: ['dach2', 'dach2'] });
  sonnensegel(b, 0.95, B + 1.32, 0.82, 2.2, 1.3, F.tuerkis, F.leinen, { neigung: 0.2, pfosten: 1.32, namen: true });
  schild(b, 'WERKSTATT', 1.3, B + 1.34, 0.12, 0, 0.9, 0.14, { grund: F.kalk, schrift: F.rot, rahmen: F.holzDunkel });
  // Malwand: fertige Gestalten links, rechts erst das Raster
  const wz = -1.0;
  b.teil(kasten(1.84, 1.9, 0.22, 0.03), F.kalk, -1.45, B + 0.95, wz);
  b.teil(kasten(1.92, 0.1, 0.3, 0.02), F.sandDunkel, -1.45, B + 1.92, wz);
  b.teil(kasten(1.9, 0.16, 0.28, 0.02), F.sandDunkel, -1.45, B + 0.08, wz);
  const m = wz + 0.116;
  const k = { keinSchatten: true };
  b.teil(quader(1.66, 0.2, 0.012), F.lapis, -1.45, B + 1.7, m, k);
  for (let i = 0; i < 5; i++) b.teil(ikosaeder(0.03, 0), F.gold, -2.1 + i * 0.3, B + 1.7 + (i % 2) * 0.05 - 0.02, m + 0.01, k);
  b.teil(quader(1.1, 0.1, 0.012), F.gruen, -1.73, B + 0.3, m, k);
  b.teil(quader(1.1, 0.05, 0.012), F.wasser, -1.73, B + 0.2, m, k);
  for (const gx of [-2.05, -1.55]) {
    b.teil(quader(0.15, 0.32, 0.014), F.rot, gx, B + 1.08, m, k);
    b.teil(quader(0.21, 0.22, 0.014), F.leinen, gx, B + 0.82, m, k);
    for (const q of [-1, 1]) b.teil(quader(0.05, 0.36, 0.014), F.rot, gx + q * 0.05, B + 0.53, m, k);
    b.teil(quader(0.12, 0.12, 0.014), F.dunkel, gx, B + 1.31, m, k);
    b.teil(quader(0.24, 0.05, 0.014), F.rot, gx + 0.16, B + 1.14, m, { rz: 0.5, keinSchatten: true });
    b.teil(zylinder(0.07, 0.07, 0.014, 10), F.gold, gx + 0.02, B + 1.48, m, { rx: Math.PI / 2, keinSchatten: true });
  }
  for (let i = 0; i < 4; i++) b.teil(quader(0.008, 1.25, 0.008), F.rot, -1.15 + i * 0.16, B + 0.95, m, k);
  for (let i = 0; i < 7; i++) b.teil(quader(0.5, 0.008, 0.008), F.rot, -0.91, B + 0.35 + i * 0.2, m, k);
  b.teil(quader(0.14, 0.3, 0.012), F.sandDunkel, -0.92, B + 1.06, m, k);
  // Gerüst mit Maler und Farbtöpfen
  for (const gx of [-2.2, -0.75]) b.teil(quader(0.05, 1.5, 0.05), F.holz, gx, B + 0.75, wz + 0.5);
  b.teil(kasten(1.55, 0.04, 0.32, 0.01), F.holz, -1.47, B + 0.8, wz + 0.42);
  b.teil(quader(1.45, 0.035, 0.035), F.holzDunkel, -1.47, B + 1.3, wz + 0.5);
  maennchen(b, -1.0, B + 0.82, wz + 0.42, Math.PI, F.leinen, { s: 1.35 });
  [F.rot, F.lapis, F.gold].forEach((f, i) => {
    b.teil(zylinder(0.055, 0.045, 0.09, 6), F.ton, -1.9 + i * 0.16, B + 0.865, wz + 0.42);
    b.teil(zylinder(0.045, 0.045, 0.01, 6), f, -1.9 + i * 0.16, B + 0.912, wz + 0.42, k);
  });
  // halbfertiger Koloss: der Kopf ist schon frei, der Schlägel klopft
  b.teil(kasten(0.72, 0.72, 0.6, 0.03), F.sandHell, -1.2, B + 0.36, 1.15);
  b.teil(kasten(0.56, 0.16, 0.4, 0.04), F.sand, -1.2, B + 0.78, 1.15);
  b.teil(kugel(0.17, 10, 7), F.sand, -1.2, B + 1.0, 1.17);
  b.teil(stumpf(0.54, 0.26, 0.34, 0.3, 0.38), F.sand, -1.2, B + 0.98, 1.12);
  for (let i = 0; i < 7; i++) b.teil(ikosaeder(0.04 + (i % 3) * 0.015, 0), F.sandHell, -1.2 + Math.cos(i * 1.9) * (0.5 + (i % 2) * 0.12), B + 0.03, 1.15 + Math.sin(i * 1.9) * 0.48, { flach: true });
  maennchen(b, -0.52, B, 1.15, -Math.PI / 2, F.rot, { s: 1.45 });
  pendelnd(b, -0.64, B + 0.92, 1.2, (u) => {
    u.teil(quader(0.3, 0.035, 0.035), F.holz, -0.15, 0, 0);
    u.teil(zylinder(0.065, 0.065, 0.13, 8), F.holzDunkel, -0.3, 0, 0);
  }, { achse: 'z', winkel: 0.4, tempo: 5.5 });
  // Farbtöpfe, Pinselkrug, Steinblöcke, kleine Sphinx
  [F.rot, F.lapis, F.gold, F.gruen, F.tuerkis].forEach((f, i) => {
    b.teil(zylinder(0.07, 0.055, 0.11, 8), F.ton, 0.0 + i * 0.17, B + 0.055, 0.42);
    b.teil(zylinder(0.058, 0.058, 0.012, 8), f, 0.0 + i * 0.17, B + 0.113, 0.42, k);
  });
  krug(b, 1.95, B, 0.4, 0.9);
  for (const [a, f] of [[0.25, F.rot], [-0.2, F.lapis], [0.05, F.holz]] as const) b.teil(quader(0.015, 0.3, 0.015), f, 1.95 + a * 0.2, B + 0.5, 0.4, { rz: a });
  b.teil(kasten(0.5, 0.3, 0.36, 0.02), F.sandHell, 1.85, B + 0.15, 1.4);
  b.teil(kasten(0.4, 0.26, 0.3, 0.02), F.sand, 1.5, B + 0.13, 1.6, { ry: 0.4 });
  b.teil(kasten(0.36, 0.24, 0.3, 0.02), F.sand, 1.82, B + 0.42, 1.42, { ry: 0.2 });
  kleintier(b, 1.82, 1.42, 'katze', '#8a8078', { y0: B + 0.54, ry: 2.4, s: 0.9 });
  b.teil(kasten(0.3, 0.16, 0.5, 0.02), F.sandDunkel, 0.2, B + 0.08, 1.5);
  b.teil(kasten(0.16, 0.14, 0.36, 0.05), F.sandHell, 0.2, B + 0.23, 1.47);
  b.teil(kugel(0.075, 8, 6), F.sandHell, 0.2, B + 0.36, 1.63);
  b.teil(stumpf(0.2, 0.1, 0.12, 0.1, 0.16), F.gold, 0.2, B + 0.36, 1.61, { metall: true });
  feuerschale(b, 1.4, B, 0.4, 0.62);
  const r = ofen(b, 1.5, dy - 0.11, -1.1, 0, 0.8);
  return { rauch: [r], hoehe: 3.1 };
};

/** Hafen = Nil-Anleger: Barke mit gestreiftem Segel, Schaduf, Krokodil, Papyrus, Zollhaus und Leuchtfeuer */
const hafen: Bauer = (b, _g, rnd) => {
  b.teil(kasten(PLATZ, 0.14, PLATZ, 0.05), F.sandDunkel, 0, 0.07, 0);
  b.teil(kasten(PLATZ - 0.1, 0.16, PLATZ - 0.1, 0.04), F.pflaster, 0, 0.08, 0);
  b.teil(quader(PLATZ - 0.7, 0.02, 2.75), F.wasser, 0, 0.172, -0.78, { glanz: true, keinSchatten: true });
  b.teil(kasten(PLATZ - 0.7, 0.22, 1.7, 0.03), F.sandHell, 0, 0.11, 1.3);
  b.teil(kasten(PLATZ - 0.6, 0.12, 0.18, 0.02), F.sandDunkel, 0, 0.22, 0.47);
  for (let i = 0; i < 6; i++) b.teil(quader(0.012, 0.004, 1.5), F.sand, -1.75 + i * 0.7, 0.223, 1.33, { keinSchatten: true });
  // Holzsteg auf Pfählen
  b.teil(kasten(0.7, 0.07, 1.7, 0.01), F.holz, -1.5, B + 0.08, -0.4);
  for (let i = 0; i < 7; i++) b.teil(quader(0.7, 0.004, 0.012), F.holzDunkel, -1.5, B + 0.118, -1.15 + i * 0.25, { keinSchatten: true });
  for (const pz of [0.3, -0.4, -1.1]) for (const s of [-1, 1]) b.teil(zylinder(0.05, 0.05, 0.55, 6), F.holzDunkel, -1.5 + s * 0.3, B + 0.08, pz);
  // Barke: hochgezogener Bug und Heck, Kajüte, gestreiftes Segel – schaukelt
  wippend(b, 0.4, 0.17, -1.0, (u) => {
    u.teil(kasten(1.7, 0.26, 0.6, 0.12), F.holz, 0, 0.12, 0);
    u.teil(kasten(1.76, 0.05, 0.64, 0.02), F.gold, 0, 0.26, 0);
    for (const s of [-1, 1]) {
      u.teil(kasten(0.52, 0.2, 0.34, 0.08), F.holz, s * 0.98, 0.3, 0, { rz: s * 0.55 });
      u.teil(kasten(0.3, 0.13, 0.2, 0.05), F.holz, s * 1.2, 0.58, 0, { rz: s * 1.15 });
      u.teil(kegel(0.1, 0.16, 8), F.gold, s * 1.22, 0.76, 0, { rx: Math.PI });
    }
    u.teil(kasten(0.5, 0.3, 0.42, 0.03), F.leinen, -0.42, 0.44, 0);
    u.teil(kasten(0.58, 0.05, 0.5, 0.02), F.rot, -0.42, 0.62, 0);
    u.teil(zylinder(0.03, 0.04, 1.75, 6), F.holz, 0.2, 1.1, 0);
    for (const yy of [1.02, 1.92]) u.teil(quader(0.035, 0.035, 1.3), F.holz, 0.2, yy, 0);
    u.teil(kasten(0.03, 0.86, 1.2, 0.01), F.leinen, 0.23, 1.47, 0, { name: 'dach' });
    for (const sz of [-0.36, 0, 0.36]) u.teil(quader(0.012, 0.86, 0.14), F.rot, 0.247, 1.47, sz, { name: 'dach2' });
    u.teil(zylinder(0.1, 0.1, 0.014, 10), F.gold, 0.25, 1.5, 0, { rz: Math.PI / 2 });
    u.teil(quader(0.03, 0.9, 0.05), F.holz, -0.95, 0.42, 0.34, { rz: -0.5 });
    for (let i = 0; i < 4; i++) u.teil(quader(0.025, 0.5, 0.03), F.holz, -0.1 + i * 0.25, 0.14, 0.36, { rx: -0.75 });
    u.teil(zylinder(0.07, 0.07, 0.02, 8), F.gold, 0.72, 0.2, 0.305, { rx: Math.PI / 2 });
  }, { hub: 0.025, tempo: 1.0, schaukel: 0.035, ry: 0.1 });
  // Krokodil zieht seine Bahn, Lotus und Papyrus am Ufer
  pendler(b, -0.1, 0.175, -1.9, 2.6, (u) => {
    u.teil(kasten(0.5, 0.07, 0.15, 0.03), F.gruenDunkel, 0, 0.02, 0);
    u.teil(kasten(0.22, 0.05, 0.1, 0.02), F.gruenDunkel, 0.34, 0.025, 0);
    u.teil(kegel(0.06, 0.34, 4), F.gruenDunkel, -0.4, 0.015, 0, { rz: Math.PI / 2, sz: 0.7 });
    for (let i = 0; i < 5; i++) u.teil(kegel(0.022, 0.05, 4), F.gruenDunkel, -0.2 + i * 0.1, 0.07, 0, { flach: true });
    for (const q of [-1, 1]) u.teil(kugel(0.018, 5, 4), F.gold, 0.26, 0.06, q * 0.04);
  }, { tempo: 0.12 });
  for (const [lx, lz] of [[-0.7, -1.55], [1.7, -1.75], [1.9, -0.3], [-2.0, -0.15]] as const) lotus(b, lx, 0.184, lz, 1.1);
  wehend(b, -2.0, 0.17, -1.85, (u) => {
    papyrus(u, 0, 0, 1.2, rnd, 0, 6);
    papyrus(u, 0.28, 0.4, 1.0, rnd, 0, 5);
  }, { achse: 'x', staerke: 0.05, tempo: 1.1 });
  papyrus(b, 1.95, -1.3, 1.0, rnd, 0.17);
  // Schaduf: Hebelarm mit Eimer und Lehmgewicht
  b.mit(1.75, B + 0.04, 0.62, 0, () => {
    for (const q of [-1, 1]) b.teil(quader(0.05, 1.05, 0.05), F.holz, q * 0.12, 0.52, 0, { rz: q * 0.1 });
    b.teil(quader(0.3, 0.04, 0.04), F.holzDunkel, 0, 1.0, 0);
  });
  pendelnd(b, 1.75, B + 1.06, 0.62, (u) => {
    u.teil(quader(0.04, 0.04, 1.7), F.holz, 0, 0, -0.25);
    u.teil(kugel(0.14, 8, 6), F.lehmDunkel, 0, -0.02, 0.58);
    u.teil(zylinder(0.006, 0.006, 0.6, 3), F.dunkel, 0, -0.3, -1.08);
    u.teil(zylinder(0.08, 0.06, 0.12, 8), F.holzDunkel, 0, -0.64, -1.08);
  }, { achse: 'x', winkel: 0.16, tempo: 0.7 });
  // Zollhaus, Amphoren, Ballen, Netz
  const dy = lehmhaus(b, { w: 1.3, d: 0.95, h: 1.05, x: -1.45, z: 1.2, y0: 0.22, farbe: F.kalk, band: F.tuerkis, tuerX: 0.25, fenster: [-0.32], seiten: false, balken: false });
  schild(b, 'NIL-HAFEN', -1.45, dy + 0.2, 1.62, 0, 0.9, 0.2, { grund: F.gold, schrift: F.dunkel, rahmen: F.holzDunkel });
  for (const s of [-1, 1]) b.teil(quader(0.035, 0.26, 0.035), F.holzDunkel, -1.45 + s * 0.38, dy + 0.06, 1.6);
  const r = ofen(b, -1.6, dy - 0.11, 1.05, 0, 0.6);
  for (let i = 0; i < 4; i++) krug(b, -0.45 + i * 0.27, 0.22, 0.85 + (i % 2) * 0.1, 0.95, i % 2 ? F.lehm : F.ton, F.tuerkis);
  b.teil(kasten(0.4, 0.26, 0.3, 0.05), F.leinen, 0.95, 0.35, 1.2);
  b.teil(kasten(0.36, 0.22, 0.28, 0.05), F.leinen, 1.0, 0.59, 1.22, { ry: 0.3 });
  b.teil(quader(0.03, 0.27, 0.31), F.holzDunkel, 0.95, 0.35, 1.2, { keinSchatten: true });
  korb(b, 0.45, 0.22, 1.35, 1.0, F.wasser);
  for (const px of [-0.2, 0.6]) b.teil(zylinder(0.025, 0.03, 0.9, 5), F.holzDunkel, px, 0.67, 1.62);
  for (let i = 0; i < 4; i++) b.teil(quader(0.8, 0.008, 0.008), F.schilf, 0.2, 0.5 + i * 0.16, 1.62, { keinSchatten: true });
  for (let i = 0; i < 6; i++) b.teil(quader(0.008, 0.56, 0.008), F.schilf, -0.15 + i * 0.14, 0.76, 1.62, { keinSchatten: true });
  for (const px of [-0.85, 1.2]) {
    b.teil(zylinder(0.08, 0.1, 0.26, 8), F.sandDunkel, px, 0.35, 0.62);
    b.teil(torus(0.1, 0.022), F.schilf, px, 0.33, 0.62, { rx: Math.PI / 2 });
  }
  ibis(b, 0.25, 0.5, 2.2, 0.28);
  // Leuchtfeuer auf einem Steinpfeiler
  b.teil(stumpf(0.4, 0.4, 0.28, 0.28, 1.1), F.sandHell, 2.08, 0.77, 1.5);
  b.teil(kasten(0.4, 0.07, 0.4, 0.02), F.sandDunkel, 2.08, 1.35, 1.5);
  b.teil(zylinder(0.16, 0.08, 0.1, 8), F.gold, 2.08, 1.43, 1.5, { metall: true });
  flamme(b, 2.08, 1.46, 1.5, { s: 1.4, licht: 2.6 });
  return { rauch: [r], hoehe: 3.0 };
};

/**
 * E284: Schachhaus = Grabkapelle mit Pyramide wie in Deir el-Medina: Kalkhaus mit Brett-Fries (wie ein Senet-Brett), auf dem
 * Dach eine kleine Pyramide mit goldener Spitze und einem goldenen Springer, der sich dreht. Daneben eine große Turm-Figur
 * aus Sandstein, vorn der Brett-Hof aus Lapis und Kalk mit Figuren aus Gold und Granit, ein Senet-Tisch mit Spieler und
 * Fächerträger, Feuerschale, Palme und Katze.
 */
const schachhaus: Bauer = (b, _g, rnd) => {
  platz(b);
  const granit = F.dunkel;
  // Kapelle hinten links mit Pyramide auf dem Dach
  const kx = -0.85;
  const kz = -1.3;
  const h = 1.15;
  const dy = lehmhaus(b, { w: 2.1, d: 1.45, h, x: kx, z: kz, farbe: F.kalk, band: F.lapis, tuerX: 0, fenster: [-0.62, 0.62], dach: ['dach2', 'dach2'] });
  // Brett-Fries auf der Brüstung: zwei Reihen wie ein Senet-Brett
  const fz = kz + (1.45 - 0.1) / 2 + 0.025;
  for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) b.teil(quader(0.145, 0.07, 0.012), (i + j) % 2 ? F.gold : F.lapis, kx - 0.8 + i * 0.145, B + h + 0.035 + j * 0.075, fz, { keinSchatten: true, ...((i + j) % 2 ? { metall: true } : {}) });
  const py = B + h + 0.03;
  b.teil(pyramide(1.45, 1.05), F.sandHell, kx, py + 0.525, kz, { name: 'dach' });
  b.teil(pyramide(0.33, 0.24), F.gold, kx, py + 1.05 - 0.12 + 0.005, kz, { metall: true });
  drehend(b, kx, py + 1.04, kz, (u) => schachfigur(u, 'springer', 0, 0, 0, F.gold, 0.75), { achse: 'y', tempo: 0.3 });
  // große Turm-Figur aus Sandstein hinten rechts, mit goldenen Bändern auf einem Sockel
  const tx = 1.45;
  const tz = -1.2;
  b.teil(kasten(1.15, 0.2, 1.15, 0.03), F.sandDunkel, tx, B + 0.1, tz);
  b.teil(kasten(1.0, 0.05, 1.0, 0.01), F.sand, tx, B + 0.22, tz);
  schild(b, 'SCHACH', tx, B + 0.1, tz + 0.58, 0, 0.8, 0.15, { grund: F.gold, schrift: F.dunkel, rahmen: F.holzDunkel });
  for (const s of [-1, 1]) hieroBand(b, tx + s * 0.58, B + 0.1, tz, s * Math.PI / 2, 0.8, { s: 0.8 });
  schachfigur(b, 'turm', tx, B + 0.245, tz, F.sand, 3.3);
  for (const y of [0.55, 0.95]) b.teil(zylinder(0.32 - y * 0.06, 0.33 - y * 0.06, 0.06, 12), F.gold, tx, B + 0.245 + y, tz, { metall: true });
  b.teil(zylinder(0.34, 0.34, 0.03, 12), F.lapis, tx, B + 0.245 + 0.37 * 3.3, tz, { keinSchatten: true });
  // Brett-Hof vorn: 8 × 8 Platten aus Lapis und Kalk, Rand aus Sandstein
  const feld = 0.2;
  const bx = -0.55;
  const bz = 1.15;
  b.teil(kasten(feld * 8 + 0.2, 0.05, feld * 8 + 0.2, 0.02), F.sandDunkel, bx, B + 0.025, bz);
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 8; j++) b.teil(quader(feld - 0.012, 0.016, feld - 0.012), (i + j) % 2 ? F.lapis : F.kalk, bx - 0.7 + i * feld, B + 0.055, bz - 0.7 + j * feld, { keinSchatten: true });
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) b.teil(pyramide(0.14, 0.12), F.gold, bx + x * 0.86, B + 0.11, bz + z * 0.86, { metall: true });
  const auf = (i: number, j: number) => [bx - 0.7 + i * feld, B + 0.063, bz - 0.7 + j * feld] as const;
  const stellung: [Parameters<typeof schachfigur>[1], number, number, string][] = [
    ['koenig', 6, 7, F.gold], ['turm', 5, 7, F.gold], ['bauer', 5, 6, F.gold], ['bauer', 6, 6, F.gold], ['bauer', 7, 5, F.gold], ['springer', 2, 5, F.gold], ['dame', 3, 4, F.gold],
    ['koenig', 6, 0, granit], ['turm', 0, 0, granit], ['bauer', 0, 1, granit], ['bauer', 5, 1, granit], ['bauer', 6, 1, granit], ['laeufer', 4, 2, granit], ['springer', 5, 2, granit],
  ];
  for (const [art, i, j, f] of stellung) {
    const [x, y, z] = auf(i, j);
    schachfigur(b, art, x, y, z, f, 0.62, f === granit ? Math.PI : 0);
  }
  // Senet-Tisch: 3 × 10 Felder, Spielsteine als Spulen und Kegel; ein Spieler sitzt davor, ein Diener fächelt
  b.mit(1.3, B, 0.95, -Math.PI / 2, () => {
    b.teil(kasten(0.72, 0.05, 0.3, 0.01), F.holz, 0, 0.26, 0);
    for (const q of [-1, 1]) b.teil(quader(0.05, 0.24, 0.24), F.holzDunkel, q * 0.3, 0.12, 0);
    for (let i = 0; i < 10; i++) for (let j = 0; j < 3; j++) b.teil(quader(0.062, 0.008, 0.075), (i + j) % 2 ? F.leinen : F.sandDunkel, -0.29 + i * 0.065, 0.29, -0.08 + j * 0.08, { keinSchatten: true });
    for (const [i, j] of [[1, 0], [3, 2], [4, 1], [8, 0]] as const) b.teil(zylinder(0.022, 0.026, 0.05, 6), F.lapis, -0.29 + i * 0.065, 0.32, -0.08 + j * 0.08);
    for (const [i, j] of [[2, 2], [6, 1], [7, 2]] as const) b.teil(kegel(0.026, 0.07, 6), F.gold, -0.29 + i * 0.065, 0.33, -0.08 + j * 0.08, { metall: true });
  });
  maennchen(b, 0.95, B, 0.95, Math.PI / 2, F.leinen, { sitzt: true, s: 1.25 });
  maennchen(b, 1.75, B, 1.45, -2.4, F.tuerkis, { s: 1.2 });
  pendelnd(b, 1.68, B + 0.62, 1.38, (u) => {
    u.teil(zylinder(0.012, 0.012, 0.6, 4), F.holzDunkel, 0, 0.3, 0);
    u.teil(halbkugel(0.17, 8), F.gruen, 0, 0.62, 0, { rx: Math.PI / 2, sy: 0.25 });
    u.teil(kugel(0.03, 5, 4), F.gold, 0, 0.6, 0, { metall: true });
  }, { achse: 'z', winkel: 0.35, tempo: 1.4 });
  // Weihrauch vor der Kapelle, Feuerschale, Palme, Krüge, Katze
  const r = raeucherschale(b, kx + 0.75, B, kz + 1.05);
  feuerschale(b, 1.95, B, 0.15, 0.7);
  palme(b, -1.95, 0.15, 0.75, rnd, B);
  krug(b, 0.55, B, 0.05, 0.85);
  krug(b, 0.75, B, -0.05, 0.7, F.lehm, F.lapis);
  kleintier(b, -1.65, 0.5, 'katze', '#2a2420', { y0: B, ry: 0.9, s: 0.9 });
  return { rauch: [r], hoehe: Math.max(dy, py + 1.45) };
};

const HAUS_FARBEN = [F.lehmHell, F.kalk, F.lehm, F.sandHell];
const BAND_FARBEN = [F.rot, F.tuerkis, F.lapis, F.gold];
/** Namensstele am Weg */
function namensstele(b: Bausatz, text: string, x: number, z: number, ry = 0) {
  b.mit(x, B, z, ry, () => {
    b.teil(kasten(1.12, 0.1, 0.2, 0.02), F.sandDunkel, 0, 0.05, 0);
    b.teil(kasten(1.02, 0.36, 0.1, 0.03), F.kalk, 0, 0.27, 0);
    b.teil(kasten(1.08, 0.05, 0.14, 0.02), F.gold, 0, 0.47, 0);
    schild(b, text, 0, 0.27, 0.054, 0, 0.92, 0.2, { grund: F.kalk, schrift: F.lapis, rahmen: F.sandDunkel });
  });
}

/** Jedes weitere Gebäude: fünf Hausformen – Terrassenhaus, Stadthaus mit Windfänger, Hofhaus, Villa, Kuppelhaus */
const haus: Bauer = (b, g, rnd) => {
  platz(b, rnd() < 0.5 ? F.sandHell : '#e6d09e');
  const v = Math.floor(rnd() * 5) % 5;
  const f = HAUS_FARBEN[Math.floor(rnd() * 4) % 4]!;
  const band = BAND_FARBEN[Math.floor(rnd() * 4) % 4]!;
  const segel = BAND_FARBEN[Math.floor(rnd() * 4) % 4]!;
  const name = g.name.toUpperCase().slice(0, 14);
  let rauch: THREE.Vector3;
  let hoehe = 3;
  let tx = 0;
  let tz = 0.4;
  if (v === 0) {
    // Terrassenhaus mit Sonnensegel und Außentreppe
    const w = 2.5 + rnd() * 0.3;
    const dy = lehmhaus(b, { w, d: 2.0, h: 1.5, x: -0.25, z: -0.6, farbe: f, band, tuerX: -0.3, fenster: [0.65] });
    sonnensegel(b, -0.6, dy + 0.7, -0.7, 1.3, 1.3, segel, F.leinen, { pfosten: 0.81, neigung: 0.1 });
    treppe(b, -0.25 + w / 2 + 0.2, 0.3, Math.PI / 2, 1.54, 0.38, B, f);
    krug(b, 0.5, dy - 0.11, -1.2, 0.9);
    krug(b, 0.8, dy - 0.11, -1.0, 0.7, F.lehmDunkel);
    maennchen(b, -0.6, dy - 0.11, -0.7, 0.3, segel, { sitzt: true, s: 1.2 });
    rauch = ofen(b, -2.0, B, 0.75, 0.3, 0.85);
    tx = -0.55;
  } else if (v === 1) {
    // zweistöckiges Stadthaus mit Windfänger und Wäscheleine
    lehmhaus(b, { w: 2.2, d: 1.9, h: 1.45, x: -0.3, z: -0.6, farbe: f, band, tuerX: 0.4, fenster: [-0.55], dach: [undefined, undefined] });
    const dy = lehmhaus(b, { w: 1.95, d: 1.7, h: 1.2, x: -0.3, z: -0.68, y0: B + 1.47, farbe: heller(f, 0.03), band: null, fenster: [-0.5, 0.5] });
    b.teil(kasten(0.62, 0.5, 0.62, 0.02), f, 0.1, dy + 0.14, -1.0);
    b.teil(kasten(0.74, 0.06, 0.86, 0.02), F.sandHell, 0.1, dy + 0.5, -0.95, { rx: 0.5, name: 'dach2' });
    b.teil(quader(0.46, 0.26, 0.02), F.dunkel, 0.1, dy + 0.2, -0.685);
    b.teil(kasten(1.0, 0.05, 0.32, 0.01), F.holz, -0.75, B + 1.5, 0.5);
    for (let i = 0; i < 5; i++) b.teil(quader(0.025, 0.24, 0.025), F.holzDunkel, -1.21 + i * 0.23, B + 1.64, 0.64);
    b.teil(quader(1.0, 0.03, 0.03), F.holzDunkel, -0.75, B + 1.76, 0.64);
    for (const bx of [-1.15, -0.35]) b.teil(quader(0.04, 0.3, 0.04), F.holzDunkel, bx, B + 1.36, 0.56, { rx: -0.7 });
    b.teil(zylinder(0.025, 0.03, 1.5, 5), F.holzDunkel, 1.95, B + 0.75, 0.3);
    wehend(b, 1.4, B + 1.42, 0.3, (u) => {
      u.teil(quader(1.1, 0.01, 0.01), F.schilf, 0, 0, 0);
      [F.leinen, segel, F.leinen].forEach((c, i) => u.teil(quader(0.24, 0.3 + (i % 2) * 0.12, 0.012), c, -0.34 + i * 0.32, -0.16 - (i % 2) * 0.06, 0));
    }, { staerke: 0.2, tempo: 1.5 });
    rauch = ofen(b, -1.95, B, 0.7, 0.4, 0.85);
    hoehe = 3.7;
    tx = 0.1;
    tz = 0.35;
  } else if (v === 2) {
    // Hofhaus: Lehmmauer um einen Garten mit Wasserbecken
    lehmhaus(b, { w: 2.3, d: 1.6, h: 1.5, x: -0.75, z: -1.05, farbe: f, band, tuerX: 0.35, fenster: [-0.55] });
    const mauer = (x: number, z: number, lang: number, entlangX: boolean) => {
      b.teil(kasten(entlangX ? lang : 0.16, 0.6, entlangX ? 0.16 : lang, 0.03), f, x, B + 0.3, z);
      b.teil(kasten(entlangX ? lang + 0.04 : 0.22, 0.08, entlangX ? 0.22 : lang + 0.04, 0.035), band, x, B + 0.62, z);
    };
    mauer(1.95, -0.2, 3.5, false);
    mauer(1.25, 1.55, 1.4, true);
    mauer(-1.35, 1.55, 1.3, true);
    mauer(-2.0, 0.65, 1.8, false);
    for (const px of [-0.62, 0.5]) {
      b.teil(kasten(0.24, 0.85, 0.24, 0.03), F.sandHell, px, B + 0.425, 1.55);
      b.teil(pyramide(0.26, 0.14), F.gold, px, B + 0.92, 1.55, { metall: true });
    }
    b.teil(kasten(0.9, 0.12, 0.6, 0.03), F.sandDunkel, 1.2, B + 0.06, 0.6);
    b.teil(quader(0.74, 0.02, 0.44), F.wasser, 1.2, B + 0.115, 0.6, { glanz: true, keinSchatten: true });
    lotus(b, 1.1, B + 0.126, 0.55);
    palme(b, 1.45, -0.6, 0.95, rnd, B);
    papyrus(b, 1.62, 0.95, 0.8, rnd, B);
    rauch = ofen(b, 1.25, B, -1.5, 0, 0.85);
    tx = -0.4;
    tz = -0.25;
  } else if (v === 3) {
    // Villa mit Säulenvorhalle und Gartenbecken
    const dy = lehmhaus(b, { w: 3.0, d: 1.8, h: 1.7, z: -0.8, farbe: f, band, tuerX: 0, fenster: [-1.05, 1.05] });
    for (const s of [-1, 1]) saeule(b, s * 0.6, 0.55, 1.42, s < 0 ? 'lotus' : 'papyrus');
    b.teil(kasten(1.6, 0.14, 0.24, 0.02), F.sand, 0, B + 1.49, 0.55);
    b.teil(kasten(1.7, 0.07, 0.74, 0.02), F.sandHell, 0, B + 1.6, 0.36, { name: 'dach2' });
    hieroBand(b, 0, B + 1.49, 0.675, 0, 1.3);
    b.teil(kasten(1.0, 0.12, 0.6, 0.03), F.sandDunkel, -1.5, B + 0.06, 1.2);
    b.teil(quader(0.84, 0.02, 0.44), F.wasser, -1.5, B + 0.115, 1.2, { glanz: true, keinSchatten: true });
    lotus(b, -1.6, B + 0.126, 1.15);
    lotus(b, -1.32, B + 0.126, 1.3, 0.8);
    papyrus(b, -2.1, 1.25, 0.8, rnd, B);
    palme(b, 2.1, 0.4, 0.9, rnd, B);
    sonnensegel(b, 0.8, dy + 0.7, -0.8, 1.2, 1.2, segel, F.leinen, { pfosten: 0.81, neigung: 0.08 });
    rauch = ofen(b, -0.9, dy - 0.11, -1.1, 0, 0.75);
    hoehe = 3.2;
    tz = 0.1;
  } else {
    // Kuppelhaus: zwei Lehmkuppeln über einem niedrigen Bau
    lehmhaus(b, { w: 2.6, d: 1.9, h: 1.15, z: -0.6, farbe: f, band, tuerX: -0.55, fenster: [0.55], dach: [undefined, undefined] });
    b.teil(halbkugel(0.82, 14), heller(f, 0.04), 0.35, B + 1.22, -0.6, { name: 'dach', sy: 0.95 });
    b.teil(halbkugel(0.46, 12), heller(f, 0.04), -0.8, B + 1.22, -0.65, { name: 'dach2' });
    b.teil(zylinder(0.07, 0.1, 0.12, 6), F.lehmDunkel, 0.35, B + 2.03, -0.6);
    b.teil(zylinder(0.05, 0.07, 0.1, 6), F.lehmDunkel, -0.8, B + 1.7, -0.65);
    for (let i = 0; i < 4; i++) b.teil(zylinder(0.05, 0.05, 0.03, 6), F.dunkel, 0.35 + Math.sin(i * 0.7 - 1) * 0.72, B + 1.55, -0.6 + Math.cos(i * 0.7 - 1) * 0.72, { rx: 1.2, ry: i * 0.7 - 1, keinSchatten: true });
    kleintier(b, 1.4, 1.1, 'ziege', '#e8dcc0', { y0: B, ry: 2.4 });
    b.teil(kegel(0.3, 0.4, 7), F.schilf, 1.85, B + 0.2, 0.6, { flach: true });
    rauch = V(0.35, B + 2.15, -0.6);
    tx = -0.55;
  }
  weg(b, tz + 0.15, tx, 0.7);
  namensstele(b, name, tx + (tx > 0 ? -1.05 : 1.05), 1.62, tx > 0 ? 0.12 : -0.12);
  // Lampe am Eingang, Krüge, ein Tier
  b.teil(zylinder(0.07, 0.09, 0.42, 6), F.sandDunkel, tx - 0.52, B + 0.21, tz + 0.35);
  b.teil(zylinder(0.09, 0.05, 0.06, 6), F.ton, tx - 0.52, B + 0.45, tz + 0.35);
  flamme(b, tx - 0.52, B + 0.47, tz + 0.35, { s: 0.6, licht: 1.4 });
  krug(b, tx + 0.55, B, tz + 0.22, 1.0, rnd() < 0.5 ? F.ton : F.lehm, band);
  if (rnd() < 0.6) korb(b, tx + 0.8, B, tz + 0.5, 0.9, [F.gold, F.gruen, F.rot][Math.floor(rnd() * 3) % 3]!);
  const tierWahl = rnd();
  if (v !== 4) {
    if (tierWahl < 0.35) kleintier(b, -1.5 + rnd() * 0.3, 1.45, 'katze', ['#d9b06a', '#3a3028', '#8a8078'][Math.floor(rnd() * 3) % 3]!, { y0: B, ry: rnd() * 6 });
    else if (tierWahl < 0.6) kleintier(b, 1.3 + rnd() * 0.3, 1.2, 'huhn', '#e8dcc0', { y0: B, ry: rnd() * 6 });
    else if (tierWahl < 0.8) kleintier(b, 1.5, 1.3, 'ente', '#f1ead8', { y0: B, ry: rnd() * 6 });
  }
  if (v !== 2 && v !== 3 && rnd() < 0.6) palme(b, rnd() < 0.5 ? -2.15 : 2.15, -1.9 + rnd() * 0.3, 0.75 + rnd() * 0.2, rnd, B);
  return { rauch: [rauch], hoehe };
};

/** Baustelle: Mauern aus Quadern, Lehmrampe mit Schlitten, Hebebock mit pendelndem Block */
const baustelle: Bauer = (b) => {
  platz(b, F.sand, null);
  // angefangene Mauern aus versetzten Quadern
  const reihe = (x0: number, z0: number, n: number, lagen: number, entlangX: boolean) => {
    for (let l = 0; l < lagen; l++)
      for (let i = 0; i < n - l; i++) {
        const t = (i + 0.5 + l * 0.5) * 0.46;
        b.teil(kasten(entlangX ? 0.44 : 0.34, 0.3, entlangX ? 0.34 : 0.44, 0.02), (i + l) % 2 ? F.sandHell : F.sand, x0 + (entlangX ? t : 0), B + 0.15 + l * 0.3, z0 + (entlangX ? 0 : t));
      }
  };
  reihe(-1.85, -1.6, 8, 4, true);
  reihe(-1.85, -1.3, 5, 3, false);
  reihe(1.8, -1.3, 4, 2, false);
  // Lehmrampe mit Schlitten und Block
  for (let i = 0; i < 5; i++) b.teil(kasten(0.9, 0.16 * (i + 1), 0.42, 0.02), F.lehm, 0.6, B + 0.08 * (i + 1), 0.9 - i * 0.4);
  b.teil(kasten(0.5, 0.05, 0.7, 0.01), F.holz, 0.6, B + 0.62, 0.3, { rx: 0.38 });
  b.teil(kasten(0.44, 0.34, 0.44, 0.02), F.sandHell, 0.6, B + 0.84, 0.28, { rx: 0.38 });
  for (const s of [-1, 1]) b.teil(zylinder(0.008, 0.008, 0.8, 3), F.schilf, 0.6 + s * 0.12, B + 0.95, -0.3, { rx: 1.2 });
  // Hebebock: Dreibein mit Seil, der Block pendelt
  for (let i = 0; i < 3; i++) {
    const a = (i * 2 * Math.PI) / 3 + 0.3;
    b.teil(quader(0.06, 2.3, 0.06), F.holz, -0.75 + Math.sin(a) * 0.42, B + 1.08, 0.2 + Math.cos(a) * 0.42, { rz: Math.sin(a) * 0.38, rx: -Math.cos(a) * 0.38 });
  }
  pendelnd(b, -0.75, B + 2.1, 0.2, (u) => {
    u.teil(zylinder(0.01, 0.01, 1.2, 3), F.schilf, 0, -0.6, 0);
    u.teil(kasten(0.4, 0.3, 0.34, 0.02), F.sandHell, 0, -1.33, 0);
    for (const s of [-1, 1]) u.teil(quader(0.42, 0.02, 0.02), F.schilf, 0, -1.33 + s * 0.08, 0.17);
  }, { winkel: 0.09, tempo: 1.1 });
  // Ziegelstapel, Mörtelwanne, Leiter, Werkzeug, Arbeiter
  for (let l = 0; l < 3; l++) for (let i = 0; i < 3 - l; i++) b.teil(kasten(0.3, 0.12, 0.16, 0.01), l % 2 ? F.lehm : F.lehmDunkel, -1.6 + i * 0.32 + l * 0.16, B + 0.06 + l * 0.12, 1.3);
  b.teil(kasten(0.5, 0.14, 0.34, 0.03), F.holzDunkel, 1.6, B + 0.07, 1.2);
  b.teil(quader(0.42, 0.02, 0.26), F.lehmHell, 1.6, B + 0.135, 1.2, { keinSchatten: true });
  for (const s of [-1, 1]) b.teil(quader(0.03, 1.5, 0.03), F.holz, 1.45 + s * 0.13, B + 0.7, -1.0, { rx: -0.3 });
  for (let i = 0; i < 5; i++) b.teil(quader(0.26, 0.025, 0.025), F.holzDunkel, 1.45, B + 0.2 + i * 0.26, -0.82 - i * 0.08);
  maennchen(b, 1.25, B, 0.45, -0.6, F.leinen, { s: 1.4 });
  maennchen(b, -1.3, B, 0.7, 0.8, F.rot, { s: 1.4, haar: false });
  b.teil(kugel(0.3, 8, 6), F.sandDunkel, 1.9, B + 0.1, 0.3, { sy: 0.5 });
  namensstele(b, 'IM BAU', 0, 1.62);
  return { rauch: [], hoehe: 2.7 };
};

const gebaeude: Record<GebaeudeArt, Bauer> = { rathaus, uni, bibliothek, post, marktplatz, corpshaus, bank, boerse, einkaufsladen, kirchturm, codehaus, atelier, hafen, schachhaus, haus, baustelle };

// ---- Deko -----------------------------------------------------------------------------------------------

function akazie(b: Bausatz, x: number, z: number, s: number, rnd: () => number) {
  b.mit(x, 0, z, rnd() * 6, () => {
    b.teil(zylinder(0.06, 0.1, 0.9, 6), F.holz, 0.05, 0.45, 0, { rz: -0.12 });
    for (const [ax, ar] of [[0.25, -0.8], [-0.2, 0.7]] as const) b.teil(zylinder(0.03, 0.045, 0.5, 5), F.holz, ax, 0.95, 0, { rz: ar });
    b.teil(ikosaeder(0.62, 1), F.gruenDunkel, 0.1, 1.25, 0, { sy: 0.3, flach: true });
    b.teil(ikosaeder(0.4, 1), F.gruen, -0.25, 1.38, 0.15, { sy: 0.3, flach: true });
    b.teil(ikosaeder(0.36, 1), F.gruen, 0.45, 1.36, -0.2, { sy: 0.3, flach: true });
  }, s);
}
const ortsZufall = (x: number, z: number) => {
  let s = Math.abs(Math.round(x * 8) * 73856093 + Math.round(z * 8) * 19349663) % 2147483646 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

const deko: Record<DekoArt, DekoBauer> = {
  // kleines Lehmhaus (2 × 2 Felder): mit Dachsegel, mit Kuppel oder mit Aufbau
  haeuschen: (b, x, z, ry) => {
    const rnd = ortsZufall(x, z);
    const f = HAUS_FARBEN[Math.floor(rnd() * 4) % 4]!;
    const band = BAND_FARBEN[Math.floor(rnd() * 4) % 4]!;
    const art = rnd();
    b.mit(x, 0, z, ry, () => {
      if (art < 0.4) {
        const dy = lehmhaus(b, { w: 1.6 + rnd() * 0.2, d: 1.25, h: 1.0, z: -0.15, y0: 0.03, farbe: f, band, tuerX: -0.3, fenster: [0.42], seiten: false });
        sonnensegel(b, 0.25, dy + 0.5, -0.15, 0.8, 0.9, band, F.leinen, { pfosten: 0.6, neigung: 0.1 });
      } else if (art < 0.7) {
        lehmhaus(b, { w: 1.7, d: 1.25, h: 0.85, z: -0.15, y0: 0.03, farbe: f, band, tuerX: 0.35, fenster: [-0.4], seiten: false, dach: [undefined, undefined] });
        b.teil(halbkugel(0.5, 12), heller(f, 0.04), -0.25, 0.92, -0.15, { name: 'dach', sy: 0.9 });
        b.teil(zylinder(0.05, 0.07, 0.1, 6), F.lehmDunkel, -0.25, 1.4, -0.15);
      } else {
        lehmhaus(b, { w: 1.65, d: 1.25, h: 0.95, z: -0.15, y0: 0.03, farbe: f, band, tuerX: -0.35, fenster: [0.4], seiten: false });
        lehmhaus(b, { w: 0.8, d: 0.8, h: 0.6, x: 0.35, z: -0.3, y0: 1.0, farbe: heller(f, 0.03), band: null, fenster: [0], seiten: false, balken: false, dach: ['dach2', 'dach2'] });
      }
      krug(b, 0.75, 0, 0.62, 0.8, F.ton, band);
      if (rnd() < 0.5) korb(b, -0.75, 0, 0.6, 0.8, F.gold);
    });
  },
  // Dattelpalme, manchmal eine Schirmakazie
  baum: (b, x, z, _ry, rnd) => (rnd() < 0.72 ? palme(b, x, z, 0.85 + rnd() * 0.3, rnd, 0, { stamm: '#9a7446', wedel: [F.gruen, F.gruenDunkel, '#6fa850'] }) : akazie(b, x, z, 0.85 + rnd() * 0.25, rnd)),
  // hohe schlanke Palme mit Dattelrispen
  tanne: (b, x, z, _ry, rnd) => {
    const s = 1.15 + rnd() * 0.3;
    palme(b, x, z, s, rnd, 0, { stamm: '#8a6a42', wedel: [F.gruenDunkel, F.gruen] });
    for (let i = 0; i < 3; i++) b.teil(kugel(0.07 * s, 6, 5), F.ton, x + Math.cos(i * 2.1) * 0.14 * s, 1.26 * s, z + Math.sin(i * 2.1) * 0.14 * s, { sy: 1.5 });
  },
  busch: (b, x, z, _ry, rnd) => {
    papyrus(b, x - 0.12, z + 0.05, 0.8 + rnd() * 0.3, rnd, 0, 5);
    papyrus(b, x + 0.2, z - 0.12, 0.6 + rnd() * 0.25, rnd, 0, 4);
  },
  // Blumenbeet in einer Lehmziegel-Einfassung: Mohn, Kornblumen, Lotus
  blumen: (b, x, z, ry, rnd) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(1.0, 0.12, 1.0, 0.03), F.lehm, 0, 0.06, 0);
      b.teil(kasten(0.84, 0.13, 0.84, 0.02), '#6b5236', 0, 0.065, 0);
      const bunt = [F.rot, F.lapis, F.leinen, F.gold, '#e88aa0'];
      for (let i = 0; i < 16; i++) {
        const px = -0.3 + (i % 4) * 0.2 + (rnd() - 0.5) * 0.06;
        const pz = -0.3 + Math.floor(i / 4) * 0.2 + (rnd() - 0.5) * 0.06;
        b.teil(kegel(0.05, 0.14, 5), i % 2 ? F.gruen : F.gruenDunkel, px, 0.2, pz, { flach: true, keinSchatten: true });
        if (rnd() < 0.8) b.teil(ikosaeder(0.04, 0), bunt[Math.floor(rnd() * bunt.length) % bunt.length]!, px, 0.29, pz, { keinSchatten: true });
      }
    }),
  // Feuerschale auf einem Steinpfeiler
  laterne: (b, x, z) => {
    b.teil(kasten(0.26, 0.1, 0.26, 0.02), F.sandDunkel, x, 0.05, z);
    b.teil(stumpf(0.18, 0.18, 0.12, 0.12, 0.95), F.sandHell, x, 0.57, z);
    b.teil(quader(0.125, 0.05, 0.125), F.tuerkis, x, 0.8, z, { keinSchatten: true });
    b.teil(zylinder(0.14, 0.06, 0.1, 8), F.gold, x, 1.1, z, { metall: true });
    flamme(b, x, 1.13, z);
  },
  // Steinbank mit Löwenfüßen und Kissen
  bank: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(0.95, 0.08, 0.34, 0.02), F.sandHell, 0, 0.3, 0);
      for (const s of [-1, 1]) {
        b.teil(kasten(0.12, 0.26, 0.3, 0.04), F.sand, s * 0.36, 0.13, 0);
        b.teil(kasten(0.14, 0.06, 0.34, 0.02), F.sandDunkel, s * 0.36, 0.03, 0.02);
      }
      b.teil(kasten(0.6, 0.05, 0.28, 0.025), F.rot, 0, 0.365, 0);
      b.teil(kasten(0.95, 0.3, 0.06, 0.02), F.sandHell, 0, 0.5, -0.15);
      hieroBand(b, 0, 0.52, -0.118, 0, 0.8, { s: 0.8 });
    }),
  // Lotusbrunnen mit Wasserstrahl
  brunnen: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(zylinder(0.46, 0.5, 0.3, 8), F.sandHell, 0, 0.15, 0);
      b.teil(zylinder(0.5, 0.52, 0.06, 8), F.sandDunkel, 0, 0.03, 0);
      b.teil(zylinder(0.47, 0.47, 0.05, 8), F.tuerkis, 0, 0.2, 0, { keinSchatten: true });
      b.teil(zylinder(0.38, 0.38, 0.02, 8), F.wasser, 0, 0.29, 0, { glanz: true, keinSchatten: true });
      b.teil(zylinder(0.05, 0.07, 0.45, 6), F.sandHell, 0, 0.5, 0);
      b.teil(zylinder(0.16, 0.06, 0.07, 8), F.gold, 0, 0.74, 0, { metall: true });
      lotus(b, 0.2, 0.3, 0.14, 0.8);
      pulsierend(b, 0, 0.76, 0, (u) => u.teil(zylinder(0.02, 0.035, 0.22, 5), '#bfe6f2', 0, 0.11, 0, { transparent: 0.75, keinSchatten: true }), { von: 0.6, bis: 1.15, tempo: 3.3, nurY: true });
    }),
  // Sandsteinbrocken, manchmal eine umgestürzte Säulentrommel
  felsen: (b, x, z, _ry, rnd) => {
    felsen(b, x, z, 1 + rnd() * 0.4, rnd, [F.sand, F.sandDunkel, F.sandHell]);
    if (rnd() < 0.4) {
      b.teil(zylinder(0.14, 0.14, 0.4, 8), F.sandHell, x + 0.3, 0.14, z - 0.25, { rz: Math.PI / 2, ry: rnd() * 3 });
      b.teil(zylinder(0.145, 0.145, 0.05, 8), F.tuerkis, x + 0.3, 0.14, z - 0.25, { rz: Math.PI / 2, ry: 0.4, keinSchatten: true });
    }
  },
  // Tamariskenhecke in einer Lehm-Einfassung
  hecke: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(FELD * 0.99, 0.14, 0.46, 0.03), F.lehm, 0, 0.07, 0);
      b.teil(kasten(FELD * 0.96, 0.42, 0.36, 0.13), F.gruenDunkel, 0, 0.34, 0);
      b.teil(kasten(FELD * 0.7, 0.12, 0.28, 0.06), F.gruen, 0, 0.58, 0);
      for (let i = 0; i < 4; i++) b.teil(ikosaeder(0.035, 0), i % 2 ? '#e88aa0' : F.leinen, -0.42 + i * 0.28, 0.5 + (i % 2) * 0.1, 0.19, { keinSchatten: true });
    }),
  // Vorratshütte aus Schilf mit rundem Dach
  schuppen: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(0.95, 0.6, 0.8, 0.03), F.schilf, 0, 0.3, 0);
      for (let i = -3; i <= 3; i++) b.teil(quader(0.014, 0.6, 0.014), dunkler(F.schilf, 0.1), i * 0.13, 0.3, 0.405, { keinSchatten: true });
      for (const yy of [0.18, 0.44]) b.teil(quader(0.97, 0.03, 0.82), F.holzDunkel, 0, yy, 0, { keinSchatten: true });
      b.teil(quader(0.32, 0.46, 0.02), F.dunkel, 0, 0.24, 0.405);
      b.teil(zylinder(0.45, 0.45, 1.05, 10), dunkler(F.schilf, 0.05), 0, 0.58, 0, { rz: Math.PI / 2, name: 'dach' });
      krug(b, 0.62, 0, 0.3, 0.7);
    }),
  // Schilfzaun: Bündel zwischen Pfosten
  zaun: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      for (let i = -2; i <= 2; i++) b.teil(zylinder(0.03, 0.035, 0.6, 5), F.holzDunkel, i * 0.3, 0.3, 0);
      for (let i = 0; i < 12; i++) b.teil(quader(0.07, 0.42 + (i % 3) * 0.04, 0.02), i % 2 ? F.schilf : dunkler(F.schilf, 0.07), -0.57 + i * 0.104, 0.24, 0.012);
      for (const yy of [0.14, 0.38]) b.teil(quader(FELD, 0.03, 0.03), F.holz, 0, yy, 0.03);
    }),
  // Lehmziegelmauer mit bemalter, gerundeter Krone
  mauer: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(stumpf(FELD, 0.36, FELD, 0.3, 0.66), F.lehmHell, 0, 0.33, 0);
      for (const yy of [0.2, 0.42]) b.teil(quader(FELD + 0.01, 0.014, 0.35), F.lehmDunkel, 0, yy, 0, { keinSchatten: true });
      b.teil(kasten(FELD + 0.01, 0.12, 0.36, 0.05), F.kalk, 0, 0.7, 0);
      b.teil(quader(FELD + 0.012, 0.04, 0.365), F.tuerkis, 0, 0.66, 0, { keinSchatten: true });
    }),
  // Botenstele: Krug für Schriftrollen auf einem Steinsockel, darauf sitzt eine Taube
  briefkasten: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(0.3, 0.1, 0.3, 0.02), F.sandDunkel, 0, 0.05, 0);
      b.teil(stumpf(0.24, 0.24, 0.2, 0.2, 0.6), F.sandHell, 0, 0.4, 0);
      hieroBand(b, 0, 0.4, 0.112, 0, 0.42, { hoch: true, s: 0.8 });
      b.teil(kasten(0.3, 0.05, 0.3, 0.02), F.gold, 0, 0.72, 0);
      krug(b, 0, 0.74, 0, 0.8, F.ton, F.rot);
      for (const [dx, a] of [[-0.03, 0.25], [0.03, -0.2]] as const) b.teil(zylinder(0.022, 0.022, 0.22, 6), F.leinen, dx, 1.12, 0, { rz: a });
    }),
  // Tonkrug mit Blütenstaude
  kuebel: (b, x, z) => {
    b.teil(zylinder(0.19, 0.12, 0.3, 10), F.ton, x, 0.15, z);
    b.teil(zylinder(0.195, 0.195, 0.04, 10), F.tuerkis, x, 0.22, z, { keinSchatten: true });
    b.teil(ikosaeder(0.2, 1), F.gruen, x, 0.42, z, { flach: true });
    for (let i = 0; i < 3; i++) b.teil(ikosaeder(0.045, 0), i ? '#e88aa0' : F.leinen, x + Math.cos(i * 2.2) * 0.12, 0.56, z + Math.sin(i * 2.2) * 0.12);
  },
  // Palmholz-Stapel mit Schilfbündeln
  holzstapel: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) b.teil(zylinder(0.09, 0.09, 0.8, 7), r % 2 ? '#9a7446' : F.holz, -0.27 + i * 0.18 + r * 0.09, 0.09 + r * 0.16, 0, { rx: Math.PI / 2 });
      for (let i = 0; i < 2; i++) {
        b.teil(zylinder(0.09, 0.07, 0.75, 6), F.schilf, 0.45, 0.38, 0.2 - i * 0.2, { rz: 0.2 - i * 0.1 });
        b.teil(zylinder(0.095, 0.095, 0.04, 6), F.holzDunkel, 0.45, 0.4, 0.2 - i * 0.2, { rz: 0.2 - i * 0.1 });
      }
    }),
  // Wegstein: kleiner Obelisk mit Schildern
  wegweiser: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      obelisk(b, 0, 0, 1.15, { y0: 0, w: 0.2 });
      schild(b, 'PALAST →', 0.26, 1.02, 0.1, 0, 0.62, 0.17, { grund: F.kalk, schrift: F.lapis, rahmen: F.gold });
      schild(b, '← BASAR', -0.26, 0.76, 0.11, 0, 0.62, 0.17, { grund: F.kalk, schrift: F.rot, rahmen: F.gold });
    }),
  // Bienenröhren aus Ton, gestapelt unter einem Schilfdach
  bienenstock: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(0.7, 0.1, 0.6, 0.02), F.lehmDunkel, 0, 0.05, 0);
      for (let r = 0; r < 3; r++)
        for (let i = 0; i < 3 - (r % 2); i++) {
          const px = -0.2 + i * 0.2 + (r % 2) * 0.1;
          b.teil(zylinder(0.095, 0.095, 0.55, 8), r % 2 ? F.lehm : F.ton, px, 0.2 + r * 0.17, 0, { rx: Math.PI / 2 });
          b.teil(zylinder(0.03, 0.03, 0.56, 6), F.dunkel, px, 0.2 + r * 0.17, 0, { rx: Math.PI / 2, keinSchatten: true });
        }
      b.teil(kasten(0.8, 0.05, 0.7, 0.02), F.schilf, 0, 0.72, 0, { rx: 0.12 });
      for (const s of [-1, 1]) b.teil(quader(0.04, 0.72, 0.04), F.holzDunkel, s * 0.36, 0.36, 0.28);
    }),
  // Lotusteich mit Steinrand, manchmal schwimmt eine Ente
  teich: (b, x, z, _ry, rnd) => {
    b.teil(kasten(1.12, 0.08, 1.12, 0.04), F.sandHell, x, 0.04, z);
    b.teil(quader(0.94, 0.02, 0.94), F.wasser, x, 0.075, z, { glanz: true, keinSchatten: true });
    for (let i = 0; i < 4; i++) lotus(b, x + (rnd() - 0.5) * 0.7, 0.086, z + (rnd() - 0.5) * 0.7, 0.9 + rnd() * 0.4);
    papyrus(b, x - 0.38, z - 0.36, 0.6, rnd, 0.08, 4);
    if (rnd() < 0.5) kleintier(b, x + 0.15, z + 0.15, 'ente', '#f1ead8', { y0: 0.02, ry: rnd() * 6, s: 0.9 });
  },
  // Wüstenkräuter, Aloe und ein Skarabäus-Stein
  pilze: (b, x, z, _ry, rnd) => {
    for (let i = 0; i < 3; i++) {
      const px = x + (rnd() - 0.5) * 0.6;
      const pz = z + (rnd() - 0.5) * 0.6;
      for (let j = 0; j < 5; j++) b.teil(kegel(0.03, 0.2, 4), j % 2 ? F.gruen : '#7fae8a', px + Math.cos(j * 1.26) * 0.04, 0.09, pz + Math.sin(j * 1.26) * 0.04, { rz: -Math.cos(j * 1.26) * 0.6, rx: Math.sin(j * 1.26) * 0.6, flach: true });
    }
    b.teil(kugel(0.07, 8, 6), F.tuerkis, x + 0.1, 0.035, z + 0.2, { sy: 0.6, sx: 1.3, glanz: true });
    b.teil(kugel(0.035, 6, 5), F.tuerkis, x + 0.2, 0.035, z + 0.2, { glanz: true });
    b.teil(zylinder(0.1, 0.11, 0.02, 8), F.sandDunkel, x + 0.12, 0.01, z + 0.2);
  },
  // Getreidegarben, zusammengestellt
  heuballen: (b, x, z, _ry, rnd) => {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + rnd();
      b.teil(kegel(0.16, 0.7, 6), i % 2 ? F.gold : F.schilf, x + Math.cos(a) * 0.16, 0.35, z + Math.sin(a) * 0.16, { rz: -Math.cos(a) * 0.25, rx: Math.sin(a) * 0.25, flach: true });
      b.teil(kegel(0.17, 0.22, 6), F.gold, x + Math.cos(a) * 0.07, 0.75, z + Math.sin(a) * 0.07, { rx: Math.PI, flach: true });
    }
    b.teil(zylinder(0.2, 0.2, 0.03, 6), F.holzDunkel, x, 0.52, z);
    korb(b, x + 0.42, 0, z + 0.25, 0.8, F.gold);
  },
};

// ---- Figuren --------------------------------------------------------------------------------------------

type Teile = Parameters<NonNullable<Kostuem['extras']>>[0];
/** Kohl-Lidstrich */
const kohl = (kopf: THREE.Object3D, teil: FigurTeil) => {
  for (const s of [-1, 1]) {
    teil(kopf, quader(0.075, 0.012, 0.012), F.dunkel, s * 0.07, 0.064, 0.152);
    teil(kopf, quader(0.045, 0.011, 0.012), F.dunkel, s * 0.108, 0.032, 0.14, { ry: s * 0.6 });
  }
};
/** schwarze Perücke (Pagenkopf) mit Stirnband */
const peruecke = (kopf: THREE.Object3D, teil: FigurTeil, band: string | null = F.gold, lang = 0.2) => {
  teil(kopf, halbkugel(0.186, 14), F.dunkel, 0, 0.015, -0.008);
  teil(kopf, kasten(0.37, lang, 0.2, 0.05), F.dunkel, 0, -lang / 2 + 0.03, -0.085);
  for (const s of [-1, 1]) teil(kopf, kasten(0.05, lang, 0.14, 0.02), F.dunkel, s * 0.172, -lang / 2 + 0.04, 0.0);
  teil(kopf, kasten(0.3, 0.05, 0.04, 0.015), F.dunkel, 0, 0.105, 0.145);
  if (band) teil(kopf, zylinder(0.19, 0.19, 0.028, 14), band, 0, 0.075, -0.008);
};
/** gestreiftes Kopftuch */
const kopftuch = (kopf: THREE.Object3D, teil: FigurTeil, f1: string, f2: string, metall = false) => {
  teil(kopf, halbkugel(0.187, 14), f1, 0, 0.015, -0.005, { metall });
  ([[0.045, 0.19], [0.095, 0.172], [0.14, 0.14]] as const).forEach(([y, r]) => teil(kopf, zylinder(r, r, 0.02, 14), f2, 0, y, -0.005));
  for (const s of [-1, 1]) {
    teil(kopf, kasten(0.085, 0.3, 0.07, 0.02), f1, s * 0.158, -0.13, 0.05, { rz: s * 0.1, metall });
    for (let i = 0; i < 4; i++) teil(kopf, quader(0.09, 0.022, 0.074), f2, s * (0.146 + i * 0.008), -0.03 - i * 0.07, 0.05, { rz: s * 0.1 });
  }
  teil(kopf, kasten(0.34, 0.3, 0.06, 0.02), f1, 0, -0.1, -0.15, { metall });
  for (let i = 0; i < 3; i++) teil(kopf, quader(0.345, 0.022, 0.064), f2, 0, -0.03 - i * 0.08, -0.15);
};
/** Schurz mit Gürtel */
const schurz = (koerper: THREE.Object3D, teil: FigurTeil, farbe: string, guertel: string, lang = 0.2) => {
  teil(koerper, kasten(0.35, lang, 0.25, 0.04), farbe, 0, 0.46 - lang / 2, 0);
  teil(koerper, kasten(0.345, 0.05, 0.245, 0.015), guertel, 0, 0.455, 0);
};
/** breiter Halskragen */
const kragen = (koerper: THREE.Object3D, teil: FigurTeil, f1: string, f2: string, metall = false) => {
  teil(koerper, kasten(0.39, 0.07, 0.28, 0.03), f1, 0, 0.705, 0, { metall });
  teil(koerper, kasten(0.41, 0.03, 0.3, 0.012), f2, 0, 0.68, 0);
};

/** Bürgermeister = Pharao: Königskopftuch mit Stirnschlange, Zeremonialbart, Halskragen, Krummstab und Geißel */
const pharao = (): Kostuem => ({
  hemd: HAUT,
  hose: HAUT,
  schuhe: F.gold,
  haut: HAUT,
  augen: F.dunkel,
  ohneGegenstand: true,
  extras: ({ koerper, arme, kopf }, teil) => {
    kopftuch(kopf, teil, F.gold, F.lapis, true);
    teil(kopf, kegel(0.024, 0.1, 5), F.gold, 0, 0.13, 0.175, { metall: true });
    teil(kopf, kugel(0.017, 5, 4), F.rot, 0, 0.168, 0.186);
    teil(kopf, kasten(0.045, 0.13, 0.045, 0.015), F.lapis, 0, -0.215, 0.125, { rx: -0.15 });
    teil(kopf, quader(0.05, 0.016, 0.05), F.gold, 0, -0.26, 0.133);
    kohl(kopf, teil);
    kragen(koerper, teil, F.gold, F.tuerkis, true);
    teil(koerper, quader(0.28, 0.03, 0.012), F.rot, 0, 0.648, 0.113);
    teil(koerper, quader(0.2, 0.03, 0.012), F.lapis, 0, 0.615, 0.113);
    schurz(koerper, teil, F.leinen, F.gold, 0.22);
    teil(koerper, quader(0.1, 0.26, 0.014), F.lapis, 0, 0.32, 0.131);
    for (let i = 0; i < 3; i++) teil(koerper, quader(0.1, 0.022, 0.018), F.gold, 0, 0.24 + i * 0.07, 0.132, { metall: true });
    // Umhang aus feinem Leinen mit Goldsaum
    teil(koerper, kasten(0.36, 0.5, 0.03, 0.012), F.leinen, 0, 0.45, -0.125, { rx: 0.07 });
    teil(koerper, quader(0.36, 0.03, 0.034), F.gold, 0, 0.21, -0.142, { rx: 0.07 });
    for (const a of arme) {
      teil(a, zylinder(0.058, 0.058, 0.04, 8), F.gold, 0, -0.07, 0, { metall: true });
      teil(a, zylinder(0.055, 0.055, 0.035, 8), F.gold, 0, -0.25, 0, { metall: true });
      teil(a, zylinder(0.056, 0.056, 0.012, 8), F.tuerkis, 0, -0.25, 0);
    }
    // Krummstab (rechts) und Geißel (links)
    const r = arme[1]!;
    teil(r, zylinder(0.014, 0.014, 0.72, 6), F.gold, 0.02, -0.16, 0.085, { metall: true });
    for (let i = 0; i < 5; i++) teil(r, zylinder(0.017, 0.017, 0.04, 6), F.lapis, 0.02, -0.42 + i * 0.13, 0.085);
    teil(r, torus(0.05, 0.014), F.gold, 0.02, 0.2, 0.135, { ry: Math.PI / 2, metall: true });
    const l = arme[0]!;
    teil(l, zylinder(0.012, 0.012, 0.34, 6), F.gold, -0.02, -0.2, 0.085, { metall: true });
    for (let i = 0; i < 3; i++) teil(l, quader(0.012, 0.2, 0.012), i === 1 ? F.rot : F.lapis, -0.02, -0.1, 0.11 + i * 0.03, { rx: 0.5 + i * 0.25 });
  },
});

const WACHEN = ['Bank', 'Boerse', 'Hafen', 'Kirchturm', 'Marktplatz', 'Corpshaus', 'Einkaufsladen'];
const HANDWERK = ['Codehaus', 'Atelier'];
/** Agenten = Schreiber (Perücke, Binse, Palette), Wachen (Kopftuch, Schild, Sichelschwert) oder Handwerker; Helfer tragen eine Standarte */
const agent = (o: { motor: string; helfer: boolean; gebaeude: string }): Kostuem => {
  const farbe = o.motor === 'api' ? F.tuerkis : '#e0782a';
  const tief = dunkler(farbe, 0.14);
  const wache = WACHEN.includes(o.gebaeude);
  const handwerk = HANDWERK.includes(o.gebaeude);
  return {
    hemd: wache ? HAUT : farbe,
    hose: HAUT,
    schuhe: '#8a5a32',
    haut: HAUT,
    augen: F.dunkel,
    extras: ({ koerper, arme, kopf }: Teile, teil) => {
      kohl(kopf, teil);
      if (wache) {
        kopftuch(kopf, teil, farbe, F.leinen);
        // gekreuzte Brustbänder, Schurz in der Farbe, Schild auf dem Rücken, Sichelschwert
        for (const s of [-1, 1]) teil(koerper, quader(0.05, 0.36, 0.012), farbe, 0, 0.56, 0.114, { rz: s * 0.7 });
        teil(koerper, zylinder(0.04, 0.04, 0.016, 8), F.gold, 0, 0.56, 0.12, { rx: Math.PI / 2, metall: true });
        schurz(koerper, teil, farbe, F.gold, 0.22);
        teil(koerper, quader(0.09, 0.2, 0.014), F.leinen, 0, 0.33, 0.131);
        teil(koerper, kasten(0.3, 0.4, 0.035, 0.1), '#8a5a32', 0, 0.52, -0.135);
        teil(koerper, zylinder(0.06, 0.06, 0.02, 8), farbe, 0, 0.52, -0.158, { rx: Math.PI / 2 });
        teil(koerper, quader(0.03, 0.3, 0.02), '#c8cdd2', -0.19, 0.32, 0.02, { rx: 0.4, metall: true });
        teil(koerper, quader(0.03, 0.03, 0.1), F.gold, -0.19, 0.44, 0.06, { metall: true });
        for (const a of arme) teil(a, zylinder(0.056, 0.056, 0.035, 8), F.gold, 0, -0.08, 0, { metall: true });
      } else if (handwerk) {
        // kurzes Haar, Stirnband, Lederschürze mit Werkzeugschlaufe
        teil(kopf, halbkugel(0.178, 12), F.dunkel, 0, 0.03, -0.01);
        teil(kopf, zylinder(0.182, 0.182, 0.035, 14), tief, 0, 0.06, -0.005);
        teil(kopf, quader(0.04, 0.12, 0.02), tief, 0.1, -0.02, -0.17, { rz: 0.3 });
        teil(koerper, kasten(0.26, 0.42, 0.02, 0.03), '#8a5a32', 0, 0.48, 0.118);
        schurz(koerper, teil, F.leinen, '#8a5a32', 0.2);
        teil(koerper, quader(0.02, 0.16, 0.02), F.gold, 0.1, 0.4, 0.135, { metall: true });
        teil(koerper, quader(0.06, 0.03, 0.03), F.gold, 0.1, 0.48, 0.135, { metall: true });
        teil(koerper, torus(0.045, 0.012), F.leinen, -0.16, 0.36, 0.06, { ry: Math.PI / 2 });
      } else {
        // Schreiber: Perücke, Binse hinter dem Ohr, weißer Kragen, Schurz, Schreibpalette am Gürtel
        peruecke(kopf, teil, F.gold);
        teil(kopf, zylinder(0.008, 0.008, 0.2, 4), F.schilf, 0.19, 0.03, 0.03, { rx: -0.5 });
        kragen(koerper, teil, F.leinen, tief);
        teil(koerper, quader(0.05, 0.3, 0.012), F.leinen, 0, 0.56, 0.114, { rz: 0.75 });
        schurz(koerper, teil, F.leinen, tief, 0.24);
        teil(koerper, kasten(0.07, 0.16, 0.025, 0.008), F.holz, 0.12, 0.36, 0.134);
        for (const [dy, f] of [[0.04, F.dunkel], [-0.02, F.rot]] as const) teil(koerper, zylinder(0.018, 0.018, 0.012, 6), f, 0.12, 0.36 + dy, 0.15, { rx: Math.PI / 2 });
        if (o.gebaeude === 'Bibliothek' || o.gebaeude === 'Post') {
          // Rollenköcher auf dem Rücken
          teil(koerper, zylinder(0.06, 0.06, 0.34, 8), '#8a5a32', 0.04, 0.56, -0.15, { rz: 0.35 });
          for (const dx of [-0.02, 0.03]) teil(koerper, zylinder(0.022, 0.022, 0.14, 6), F.leinen, 0.1 + dx, 0.76, -0.15 + dx, { rz: 0.35 });
        }
      }
      if (o.helfer) {
        // Helfer des Pharao: goldener Kragen und Standarte mit Sonnenscheibe und Federn
        teil(koerper, kasten(0.4, 0.05, 0.29, 0.02), F.gold, 0, 0.72, 0, { metall: true });
        teil(koerper, zylinder(0.012, 0.014, 0.95, 5), F.holzDunkel, 0.13, 0.9, -0.17);
        teil(koerper, zylinder(0.075, 0.075, 0.02, 10), F.gold, 0.13, 1.42, -0.17, { rx: Math.PI / 2, metall: true });
        for (const s of [-1, 0, 1]) teil(koerper, kasten(0.045, 0.2, 0.012, 0.01), s ? farbe : F.leinen, 0.13 + s * 0.06, 1.56, -0.17, { rz: -s * 0.4 });
        teil(koerper, kasten(0.2, 0.09, 0.012, 0.004), farbe, 0.24, 1.28, -0.17);
        teil(koerper, quader(0.2, 0.02, 0.014), F.gold, 0.24, 1.24, -0.17);
      }
    },
  };
};

const TUCH = [F.rot, F.tuerkis, F.lapis, F.gold, '#b06a8a', F.gruen];
/** Bewohner: Bäuerin mit Krug, Priester, Händler, Kind, Arbeiter, Tänzerin, Fischer */
const bewohner = (i: number, rnd: () => number): Kostuem => {
  const f = TUCH[Math.floor(rnd() * TUCH.length) % TUCH.length]!;
  const haut = [HAUT, '#b87a4e', '#d09a6a'][Math.floor(rnd() * 3) % 3]!;
  const grund = { haut, augen: F.dunkel, hose: haut, schuhe: '#8a5a32' };
  switch (i % 7) {
    case 0: // Bäuerin mit Wasserkrug auf dem Kopf
      return {
        ...grund,
        hemd: F.leinen,
        extras: ({ koerper, arme, kopf }, teil) => {
          kohl(kopf, teil);
          peruecke(kopf, teil, f, 0.3);
          teil(kopf, zylinder(0.09, 0.09, 0.03, 8), F.schilf, 0, 0.2, 0);
          teil(kopf, kugel(0.125, 8, 6), F.ton, 0, 0.34, 0);
          teil(kopf, zylinder(0.05, 0.07, 0.08, 8), F.ton, 0, 0.5, 0);
          teil(kopf, zylinder(0.122, 0.122, 0.03, 8), F.kalk, 0, 0.36, 0);
          teil(koerper, kasten(0.35, 0.34, 0.25, 0.04), F.leinen, 0, 0.3, 0);
          teil(koerper, kasten(0.345, 0.05, 0.245, 0.015), f, 0, 0.455, 0);
          for (const s of [-1, 1]) teil(koerper, quader(0.045, 0.2, 0.012), f, s * 0.09, 0.62, 0.114);
          teil(arme[0]!, zylinder(0.055, 0.055, 0.03, 8), F.gold, 0, -0.24, 0, { metall: true });
        },
      };
    case 1: // Priester: kahl, langes weißes Gewand, Leopardenfell, Räuchergefäß
      return {
        ...grund,
        hemd: F.leinen,
        hose: F.leinen,
        extras: ({ koerper, arme, kopf }, teil) => {
          kohl(kopf, teil);
          teil(koerper, kasten(0.36, 0.36, 0.26, 0.04), F.leinen, 0, 0.28, 0);
          teil(koerper, kasten(0.13, 0.5, 0.26, 0.03), '#d9a84a', 0.02, 0.5, 0, { rz: 0.6 });
          for (const [dx, dy] of [[-0.08, 0.6], [0.02, 0.5], [0.1, 0.4], [-0.02, 0.44]] as const) teil(koerper, kugel(0.018, 5, 4), F.dunkel, dx, dy, 0.128);
          kragen(koerper, teil, F.gold, F.lapis, true);
          teil(koerper, kasten(0.1, 0.1, 0.012, 0.01), F.gold, 0, 0.62, 0.116, { metall: true });
          teil(arme[1]!, zylinder(0.012, 0.012, 0.3, 5), F.gold, 0.02, -0.3, 0.14, { rx: 1.2, metall: true });
          teil(arme[1]!, zylinder(0.05, 0.03, 0.05, 6), F.gold, 0.02, -0.25, 0.3, { metall: true });
          teil(arme[1]!, kugel(0.025, 5, 4), '#ffb02e', 0.02, -0.21, 0.3, { leuchten: '#ff7a1a' });
        },
      };
    case 2: // Händler: gestreiftes Gewand, Wickeltuch, Bart, Geldbeutel, Stoffballen
      return {
        ...grund,
        hemd: f,
        extras: ({ koerper, arme, kopf }, teil) => {
          teil(kopf, zylinder(0.17, 0.195, 0.13, 12), F.leinen, 0, 0.11, -0.02);
          teil(kopf, zylinder(0.1, 0.17, 0.05, 12), F.leinen, 0, 0.2, -0.02);
          teil(kopf, quader(0.39, 0.03, 0.02), f, 0, 0.08, 0.12);
          teil(kopf, kasten(0.16, 0.1, 0.06, 0.03), F.dunkel, 0, -0.13, 0.12);
          teil(koerper, kasten(0.36, 0.34, 0.26, 0.04), f, 0, 0.3, 0);
          for (const dx of [-0.1, 0, 0.1]) teil(koerper, quader(0.035, 0.6, 0.012), F.leinen, dx, 0.44, 0.132);
          teil(koerper, kasten(0.37, 0.06, 0.27, 0.02), F.gold, 0, 0.45, 0);
          teil(koerper, kugel(0.05, 6, 5), '#8a5a32', -0.15, 0.38, 0.1);
          teil(arme[0]!, zylinder(0.06, 0.06, 0.36, 8), TUCH[(i + 2) % TUCH.length]!, -0.04, 0.02, 0, { rx: Math.PI / 2 });
        },
      };
    case 3: // Kind mit Jugendlocke, Amulett und Ball
      return {
        ...grund,
        hemd: haut,
        groesse: 0.66,
        extras: ({ koerper, arme, kopf }, teil) => {
          teil(kopf, kasten(0.05, 0.26, 0.06, 0.02), F.dunkel, 0.165, -0.06, 0.02, { rz: -0.15 });
          teil(kopf, kugel(0.035, 6, 5), F.dunkel, 0.19, -0.2, 0.02);
          teil(kopf, kugel(0.04, 6, 5), F.dunkel, 0.14, 0.1, 0.0);
          schurz(koerper, teil, F.leinen, f, 0.18);
          teil(koerper, torus(0.11, 0.008), F.gold, 0, 0.69, 0.02, { rx: 1.2 });
          teil(koerper, kugel(0.025, 6, 5), F.tuerkis, 0, 0.6, 0.118, { glanz: true });
          teil(arme[1]!, kugel(0.07, 8, 6), f, 0.02, -0.36, 0.06);
          teil(arme[1]!, zylinder(0.071, 0.071, 0.02, 8), F.leinen, 0.02, -0.36, 0.06);
        },
      };
    case 4: // Arbeiter: Schurz, Stirntuch, Tragekorb mit Steinen, Schlägel
      return {
        ...grund,
        hemd: haut,
        extras: ({ koerper, arme, kopf }, teil) => {
          teil(kopf, halbkugel(0.18, 12), F.leinen, 0, 0.04, -0.01);
          teil(kopf, kasten(0.3, 0.18, 0.04, 0.015), F.leinen, 0, -0.06, -0.16);
          teil(kopf, zylinder(0.184, 0.184, 0.03, 14), f, 0, 0.06, -0.008);
          schurz(koerper, teil, F.leinen, '#8a5a32', 0.2);
          teil(koerper, zylinder(0.15, 0.11, 0.3, 8), F.schilf, 0, 0.58, -0.2);
          for (const [dx, dz] of [[-0.05, 0], [0.05, 0.03], [0, -0.05]] as const) teil(koerper, ikosaeder(0.06, 0), F.sandHell, dx, 0.76, -0.2 + dz);
          for (const s of [-1, 1]) teil(koerper, quader(0.03, 0.3, 0.012), '#8a5a32', s * 0.1, 0.6, 0.114);
          teil(arme[1]!, quader(0.03, 0.03, 0.28), F.holz, 0, -0.33, 0.12);
          teil(arme[1]!, zylinder(0.055, 0.055, 0.12, 8), F.holzDunkel, 0, -0.33, 0.26);
        },
      };
    case 5: // Tänzerin: langes Haar mit Goldperlen, Lotus im Haar, wehende Schärpe, Rahmenrassel
      return {
        ...grund,
        hemd: f,
        extras: ({ koerper, arme, kopf }, teil) => {
          kohl(kopf, teil);
          peruecke(kopf, teil, F.gold, 0.36);
          for (const s of [-1, 1]) for (let j = 0; j < 3; j++) teil(kopf, kugel(0.018, 5, 4), F.gold, s * 0.2, -0.08 - j * 0.09, 0.02, { metall: true });
          teil(kopf, kegel(0.045, 0.08, 6), F.leinen, 0, 0.13, 0.15, { rx: Math.PI + 0.5 });
          teil(kopf, kugel(0.016, 5, 4), F.gold, 0, 0.15, 0.17);
          teil(koerper, kasten(0.35, 0.3, 0.25, 0.04), F.leinen, 0, 0.32, 0);
          teil(koerper, kasten(0.355, 0.06, 0.255, 0.02), F.gold, 0, 0.45, 0, { metall: true });
          teil(koerper, kasten(0.07, 0.34, 0.02, 0.01), f, -0.16, 0.3, 0.1, { rz: 0.25 });
          teil(koerper, kasten(0.07, 0.3, 0.02, 0.01), f, -0.12, 0.3, -0.12, { rz: 0.4 });
          kragen(koerper, teil, F.gold, F.tuerkis, true);
          for (const a of arme) teil(a, zylinder(0.055, 0.055, 0.03, 8), F.gold, 0, -0.22, 0, { metall: true });
          teil(arme[1]!, zylinder(0.012, 0.012, 0.16, 5), F.gold, 0.02, -0.38, 0.06, { metall: true });
          teil(arme[1]!, torus(0.05, 0.01), F.gold, 0.02, -0.5, 0.06, { metall: true });
        },
      };
    default: // Fischer: Schilfhut, Netz über der Schulter, Fisch an der Leine
      return {
        ...grund,
        hemd: haut,
        extras: ({ koerper, arme, kopf }, teil) => {
          teil(kopf, kegel(0.27, 0.16, 10), F.schilf, 0, 0.17, 0);
          teil(kopf, zylinder(0.1, 0.1, 0.02, 8), dunkler(F.schilf, 0.1), 0, 0.1, 0);
          schurz(koerper, teil, F.leinen, f, 0.2);
          teil(koerper, kasten(0.14, 0.5, 0.27, 0.03), F.schilf, -0.05, 0.52, 0, { rz: -0.6 });
          teil(koerper, kugel(0.09, 6, 5), F.schilf, -0.2, 0.4, -0.1);
          teil(arme[1]!, zylinder(0.006, 0.006, 0.16, 3), F.dunkel, 0.02, -0.4, 0.06);
          teil(arme[1]!, kasten(0.08, 0.2, 0.04, 0.018), F.wasser, 0.02, -0.56, 0.06, { glanz: true });
          teil(arme[1]!, kegel(0.04, 0.07, 3), F.wasser, 0.02, -0.68, 0.06, { glanz: true });
        },
      };
  }
};

// ---- Fahrzeuge ------------------------------------------------------------------------------------------

interface Bein {
  x: number;
  z: number;
  h: number;
  farbe: string;
  dick?: number;
}
/** Gefährt mit schreitenden Beinen und drehenden Rädern (Fahrtrichtung +x) */
function gefaehrt(o: { koerper(b: Bausatz): void; beine?: Bein[]; raeder?: { x: number; y: number; z: number; bauen(b: Bausatz): void }[]; schritt?: number; wippen?: number }): Fahrzeug {
  const innen = new THREE.Group();
  const kb = new Bausatz();
  o.koerper(kb);
  const koerper = kb.fertig();
  innen.add(koerper);
  const beine = (o.beine ?? []).map((bn) => {
    const bb = new Bausatz();
    const d = bn.dick ?? 0.05;
    bb.teil(quader(d, bn.h, d), bn.farbe, 0, -bn.h / 2, 0);
    bb.teil(quader(d + 0.014, 0.04, d + 0.014), bn.farbe, 0.008, -bn.h + 0.02, 0);
    const g = bb.fertig();
    g.position.set(bn.x, bn.h, bn.z);
    innen.add(g);
    return g;
  });
  const raeder = (o.raeder ?? []).map((r) => {
    const rb = new Bausatz();
    r.bauen(rb);
    const g = rb.fertig();
    g.position.set(r.x, r.y, r.z);
    innen.add(g);
    return g;
  });
  innen.scale.setScalar(0.85);
  const obj = new THREE.Group();
  obj.add(innen);
  const w = o.schritt ?? 7;
  return {
    obj,
    tick: (t) => {
      beine.forEach((g, i) => (g.rotation.z = Math.sin(t * w + (i % 2 ? Math.PI : 0) + (i >> 1) * 0.9) * 0.42));
      for (const r of raeder) r.rotation.z = -t * 3.2;
      koerper.position.y = Math.abs(Math.sin(t * w)) * (o.wippen ?? 0.014);
    },
  };
}
const FELLE = ['#c9a36a', '#b8905a', '#d8b98a', '#a8825a'];
const ROSSE = ['#8a5a3a', '#4a3a30', '#e8e2d2', '#5a4030'];
const vierBeine = (x: number, lang: number, breit: number, h: number, farbe: string, z = 0, dick = 0.05): Bein[] => [
  { x: x - lang / 2, z: z - breit, h, farbe, dick },
  { x: x - lang / 2, z: z + breit, h, farbe, dick },
  { x: x + lang / 2, z: z + breit, h, farbe, dick },
  { x: x + lang / 2, z: z - breit, h, farbe, dick },
];
function kamelRumpf(b: Bausatz, f: string, h = 0.5) {
  b.teil(kasten(0.5, 0.2, 0.22, 0.08), f, 0, h + 0.08, 0);
  b.teil(kugel(0.12, 8, 6), f, -0.03, h + 0.22, 0, { sy: 0.95 });
  b.teil(quader(0.075, 0.38, 0.085), f, 0.27, h + 0.28, 0, { rz: -0.4 });
  b.teil(kasten(0.2, 0.09, 0.1, 0.03), f, 0.42, h + 0.47, 0);
  b.teil(kasten(0.07, 0.06, 0.09, 0.02), dunkler(f, 0.1), 0.52, h + 0.45, 0);
  for (const q of [-1, 1]) {
    b.teil(kegel(0.02, 0.05, 4), f, 0.36, h + 0.54, q * 0.04);
    b.teil(kugel(0.011, 4, 3), F.dunkel, 0.46, h + 0.5, q * 0.052);
  }
  b.teil(quader(0.03, 0.22, 0.03), dunkler(f, 0.1), -0.27, h + 0.02, 0, { rz: 0.35 });
}
function pferdRumpf(b: Bausatz, f: string, x: number, z: number, h = 0.36, esel = false) {
  const m = dunkler(f, 0.16);
  b.mit(x, 0, z, 0, () => {
    b.teil(kasten(0.46, 0.2, 0.18, 0.07), f, 0, h + 0.08, 0);
    b.teil(quader(0.09, 0.28, 0.1), f, 0.22, h + 0.24, 0, { rz: -0.55 });
    b.teil(kasten(0.2, 0.1, 0.1, 0.03), f, 0.34, h + 0.38, 0);
    for (const q of [-1, 1]) {
      b.teil(kegel(0.02, esel ? 0.13 : 0.06, 4), f, 0.27, h + (esel ? 0.5 : 0.46), q * 0.035);
      b.teil(kugel(0.011, 4, 3), F.dunkel, 0.38, h + 0.41, q * 0.052);
    }
    if (!esel) b.teil(quader(0.04, 0.26, 0.03), m, 0.16, h + 0.3, 0, { rz: -0.55 });
    b.teil(quader(0.035, 0.22, 0.035), m, -0.25, h + 0.04, 0, { rz: 0.5 });
  });
}

/** Kamel mit Reiter und Gepäck */
function kamelReiter(farbe: string, i: number): Fahrzeug {
  const f = FELLE[i % FELLE.length]!;
  return gefaehrt({
    koerper: (b) => {
      kamelRumpf(b, f);
      b.teil(kasten(0.32, 0.14, 0.27, 0.03), farbe, -0.03, 0.72, 0);
      b.teil(kasten(0.34, 0.03, 0.29, 0.01), F.gold, -0.03, 0.655, 0);
      for (const q of [-1, 1]) {
        for (let j = 0; j < 4; j++) b.teil(quader(0.02, 0.06, 0.01), F.gold, -0.15 + j * 0.08, 0.62, q * 0.146);
        b.teil(quader(0.05, 0.2, 0.05), F.leinen, 0.03, 0.74, q * 0.14, { rz: 0.3 });
        b.teil(kasten(0.14, 0.13, 0.1, 0.03), q < 0 ? F.schilf : F.leinen, -0.2, 0.68, q * 0.17);
      }
      b.teil(kasten(0.15, 0.22, 0.17, 0.05), F.leinen, -0.03, 0.9, 0);
      b.teil(kugel(0.065, 8, 6), HAUT, -0.02, 1.07, 0);
      b.teil(kugel(0.08, 8, 6), farbe, -0.03, 1.11, 0, { sy: 0.65 });
      b.teil(kasten(0.03, 0.14, 0.13, 0.01), farbe, -0.09, 1.02, 0);
      b.teil(zylinder(0.008, 0.008, 0.42, 4), F.holzDunkel, 0.1, 0.92, 0.1, { rz: -0.9 });
      b.teil(zylinder(0.005, 0.005, 0.4, 3), F.rot, 0.25, 0.92, 0.03, { rz: -1.0 });
    },
    beine: vierBeine(0, 0.38, 0.07, 0.52, f),
    schritt: 5.5,
    wippen: 0.02,
  });
}
/** Sänfte mit vier Trägern */
function saenfte(farbe: string): Fahrzeug {
  const traeger: [number, number][] = [[-0.42, -0.19], [-0.42, 0.19], [0.42, -0.19], [0.42, 0.19]];
  return gefaehrt({
    koerper: (b) => {
      for (const q of [-1, 1]) b.teil(quader(1.12, 0.03, 0.03), F.holzDunkel, 0, 0.5, q * 0.13);
      b.teil(kasten(0.48, 0.07, 0.32, 0.02), F.gold, 0, 0.5, 0, { metall: true });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(zylinder(0.012, 0.012, 0.36, 5), F.gold, sx * 0.21, 0.71, sz * 0.14, { metall: true });
      b.teil(kasten(0.54, 0.06, 0.38, 0.03), farbe, 0, 0.91, 0);
      b.teil(pyramide(0.3, 0.1), F.gold, 0, 0.99, 0, { metall: true });
      b.teil(kasten(0.02, 0.3, 0.3, 0.008), farbe, -0.22, 0.72, 0);
      for (const q of [-1, 1]) b.teil(kasten(0.2, 0.3, 0.012, 0.005), F.leinen, -0.12, 0.72, q * 0.15);
      b.teil(kasten(0.15, 0.2, 0.15, 0.05), F.leinen, 0.02, 0.64, 0);
      b.teil(kugel(0.06, 8, 6), HAUT, 0.02, 0.8, 0);
      b.teil(halbkugel(0.066, 8), F.dunkel, 0.02, 0.805, -0.008);
      b.teil(zylinder(0.067, 0.067, 0.014, 8), F.gold, 0.02, 0.83, -0.008);
      for (const [x, z] of traeger) {
        b.teil(kasten(0.1, 0.18, 0.09, 0.03), HAUT, x, 0.37, z);
        b.teil(kasten(0.11, 0.09, 0.1, 0.02), F.leinen, x, 0.27, z);
        b.teil(kugel(0.055, 6, 5), HAUT, x, 0.52, z);
        b.teil(halbkugel(0.058, 8), F.dunkel, x, 0.525, z);
        b.teil(quader(0.03, 0.14, 0.03), HAUT, x, 0.44, z - Math.sign(z) * 0.05);
      }
    },
    beine: traeger.flatMap(([x, z]) => [{ x, z: z - 0.025, h: 0.26, farbe: HAUT, dick: 0.04 }, { x, z: z + 0.025, h: 0.26, farbe: HAUT, dick: 0.04 }]),
    schritt: 8,
    wippen: 0.01,
  });
}
/** Streitwagen: zwei Pferde mit Federbusch, Wagenkorb, Lenker */
function streitwagen(farbe: string, i: number): Fahrzeug {
  const f = ROSSE[i % ROSSE.length]!;
  const speichenrad = (rb: Bausatz) => rad(rb, 0, 0, 0, 0.17, F.holzDunkel, { speichen: 3, reif: F.gold });
  return gefaehrt({
    koerper: (b) => {
      for (const q of [-1, 1]) {
        pferdRumpf(b, f, 0.28, q * 0.095);
        b.teil(kegel(0.03, 0.12, 5), farbe, 0.56, 0.85, q * 0.095);
        b.teil(kasten(0.2, 0.1, 0.19, 0.02), farbe, 0.26, 0.52, q * 0.095);
        b.teil(zylinder(0.004, 0.004, 0.62, 3), F.dunkel, 0.28, 0.72, q * 0.07, { rz: Math.PI / 2 - 0.1 });
      }
      b.teil(quader(0.6, 0.025, 0.025), F.holzDunkel, 0.0, 0.3, 0);
      b.teil(quader(0.03, 0.03, 0.4), F.holzDunkel, -0.34, 0.17, 0);
      b.teil(kasten(0.28, 0.03, 0.3, 0.01), F.holz, -0.34, 0.2, 0);
      b.teil(kasten(0.03, 0.26, 0.32, 0.02), farbe, -0.2, 0.34, 0);
      for (const q of [-1, 1]) b.teil(kasten(0.26, 0.2, 0.02, 0.01), farbe, -0.32, 0.31, q * 0.15);
      b.teil(quader(0.034, 0.03, 0.33), F.gold, -0.2, 0.47, 0, { metall: true });
      b.teil(zylinder(0.06, 0.06, 0.012, 8), F.gold, -0.183, 0.34, 0, { rz: Math.PI / 2, metall: true });
      b.teil(kasten(0.13, 0.24, 0.14, 0.04), F.leinen, -0.36, 0.48, 0);
      b.teil(kugel(0.06, 8, 6), HAUT, -0.36, 0.66, 0);
      b.teil(halbkugel(0.066, 8), farbe, -0.36, 0.665, 0);
      b.teil(kasten(0.02, 0.1, 0.12, 0.008), farbe, -0.42, 0.62, 0);
      for (const q of [-1, 1]) b.teil(quader(0.14, 0.035, 0.035), HAUT, -0.28, 0.54, q * 0.06);
      b.teil(zylinder(0.03, 0.03, 0.2, 6), F.gold, -0.44, 0.4, 0.13, { rz: 0.3, metall: true });
    },
    beine: [...vierBeine(0.28, 0.3, 0.05, 0.37, f, -0.095, 0.045), ...vierBeine(0.28, 0.3, 0.05, 0.37, f, 0.095, 0.045)],
    raeder: [-1, 1].map((q) => ({ x: -0.34, y: 0.17, z: q * 0.2, bauen: speichenrad })),
    schritt: 10,
    wippen: 0.018,
  });
}
/** Eselkarren mit Krügen und Säcken */
function eselkarren(farbe: string, i: number): Fahrzeug {
  const f = ['#9a8c7c', '#8a7a68', '#b0a290'][i % 3]!;
  const scheibenrad = (rb: Bausatz) => {
    rb.teil(zylinder(0.15, 0.15, 0.04, 10), F.holz, 0, 0, 0, { rx: Math.PI / 2 });
    rb.teil(quader(0.28, 0.04, 0.05), F.holzDunkel, 0, 0, 0);
    rb.teil(quader(0.04, 0.28, 0.05), F.holzDunkel, 0, 0, 0);
  };
  return gefaehrt({
    koerper: (b) => {
      pferdRumpf(b, f, 0.3, 0, 0.28, true);
      b.teil(kasten(0.16, 0.05, 0.2, 0.02), farbe, 0.28, 0.48, 0);
      for (const q of [-1, 1]) b.teil(quader(0.5, 0.022, 0.022), F.holzDunkel, 0.05, 0.27, q * 0.1);
      b.teil(kasten(0.52, 0.05, 0.36, 0.01), F.holz, -0.34, 0.24, 0);
      for (const q of [-1, 1]) b.teil(kasten(0.52, 0.12, 0.025, 0.008), F.schilf, -0.34, 0.32, q * 0.18);
      b.teil(kasten(0.025, 0.12, 0.36, 0.008), F.schilf, -0.6, 0.32, 0);
      if (i % 2) {
        krug(b, -0.46, 0.26, -0.07, 0.6);
        krug(b, -0.46, 0.26, 0.08, 0.55, F.lehm, F.tuerkis);
        krug(b, -0.3, 0.26, 0.0, 0.6, F.ton, farbe);
      } else {
        sack(b, -0.46, 0.26, -0.06, 0.6);
        sack(b, -0.44, 0.26, 0.09, 0.55);
        b.teil(kasten(0.2, 0.14, 0.3, 0.05), farbe, -0.3, 0.33, 0);
      }
      b.teil(kasten(0.12, 0.18, 0.15, 0.04), farbe, -0.14, 0.4, 0);
      b.teil(kugel(0.06, 8, 6), HAUT, -0.14, 0.55, 0);
      b.teil(kegel(0.11, 0.08, 8), F.schilf, -0.14, 0.63, 0);
      b.teil(zylinder(0.006, 0.006, 0.36, 3), F.holzDunkel, 0.0, 0.5, 0.06, { rz: -1.1 });
    },
    beine: vierBeine(0.3, 0.3, 0.05, 0.29, f, 0, 0.045),
    raeder: [-1, 1].map((q) => ({ x: -0.36, y: 0.15, z: q * 0.21, bauen: scheibenrad })),
    schritt: 9,
    wippen: 0.012,
  });
}

// ---- Umland ---------------------------------------------------------------------------------------------

/** Große Sphinx (Blick +x): Löwenleib, Königskopf, Stele zwischen den Pranken, zwei Feuerschalen */
function sphinx(b: Bausatz, x: number, y: number, z: number, ry: number, s: number) {
  b.mit(x, y, z, ry, () => {
    b.teil(kasten(7.6, 0.5, 3.2, 0.08), F.sandDunkel, 0, 0.25, 0);
    b.teil(kasten(4.4, 1.5, 1.9, 0.45), F.sand, -0.9, 1.25, 0);
    for (const q of [-1, 1]) {
      b.teil(kugel(0.95, 10, 7), F.sand, -2.2, 1.25, q * 0.72, { sx: 1.25 });
      b.teil(kasten(1.7, 0.42, 0.5, 0.15), F.sand, -1.9, 0.71, q * 1.2);
      b.teil(kasten(2.7, 0.52, 0.56, 0.18), F.sand, 2.2, 0.76, q * 0.62);
      for (let i = 0; i < 3; i++) b.teil(quader(0.03, 0.2, 0.03), F.sandDunkel, 3.56, 0.66, q * 0.62 + (i - 1) * 0.16, { keinSchatten: true });
      b.teil(kasten(0.42, 1.0, 0.5, 0.1), F.sandHell, 1.68, 2.35, q * 0.6);
      b.teil(quader(0.03, 0.09, 0.2), F.dunkel, 1.96, 3.42, q * 0.22, { keinSchatten: true });
      for (let i = 0; i < 4; i++) b.teil(quader(0.06, 0.07, 0.4 - i * 0.03), F.lapis, 1.25, 2.6 + i * 0.3, q * (0.98 - i * 0.1), { keinSchatten: true });
    }
    b.teil(stumpf(1.5, 1.8, 1.1, 1.3, 1.5), F.sand, 1.2, 2.0, 0);
    b.teil(kasten(1.0, 1.1, 0.95, 0.28), F.sandHell, 1.45, 3.3, 0);
    b.teil(stumpf(0.85, 2.2, 1.05, 1.3, 1.5), F.sand, 1.15, 3.15, 0);
    b.teil(kasten(1.07, 0.14, 1.32, 0.04), F.gold, 1.17, 3.78, 0, { metall: true });
    b.teil(kasten(0.14, 0.26, 0.2, 0.05), F.sandHell, 1.98, 3.25, 0);
    b.teil(quader(0.03, 0.04, 0.36), F.sandDunkel, 1.96, 3.0, 0, { keinSchatten: true });
    b.teil(kasten(0.24, 0.5, 0.26, 0.06), F.sandHell, 1.86, 2.55, 0);
    b.teil(torus(0.5, 0.1), F.sand, -3.0, 0.95, 0.95, { rx: Math.PI / 2 });
    b.teil(kasten(0.16, 1.05, 0.72, 0.04), F.kalk, 2.5, 1.02, 0);
    for (const q of [-1, 1]) hieroBand(b, 2.59, 1.05, q * 0.16, Math.PI / 2, 0.8, { hoch: true, s: 1.6 });
    for (const q of [-1, 1]) {
      b.teil(zylinder(0.12, 0.2, 1.0, 6), F.dunkel, 3.3, 1.0, q * 1.3);
      b.teil(zylinder(0.4, 0.16, 0.24, 8), F.gold, 3.3, 1.6, q * 1.3, { metall: true });
      flamme(b, 3.3, 1.66, q * 1.3, { s: 3.2, licht: false });
    }
  }, s);
}

function umland(k: UmlandKontext): Umland {
  const { minX, maxX, minZ, maxZ } = k.grenzen;
  const mx = k.mitte.x;
  const mz = k.mitte.z;
  const rnd = k.rnd;
  const boden = (x: number, z: number) => Math.max(0, k.hoehe(x, z));
  const tief = (x: number, z: number, r: number) => Math.min(k.hoehe(x, z), k.hoehe(x - r, z - r), k.hoehe(x + r, z - r), k.hoehe(x - r, z + r), k.hoehe(x + r, z + r));
  const objekte: THREE.Object3D[] = [];
  const ticks: ((t: number) => void)[] = [];
  // goldene Pyramidenspitzen glühen nachts
  const glut = new THREE.MeshStandardMaterial({ color: F.gold, roughness: 0.3, metalness: 0.55, emissive: new THREE.Color('#ffb02e'), emissiveIntensity: 0.12 });
  const spitze = (x: number, y: number, z: number, basis: number, h: number) => {
    const g = new THREE.ConeGeometry(basis * Math.SQRT1_2, h, 4, 1);
    g.rotateY(Math.PI / 4);
    const m = new THREE.Mesh(g, glut);
    m.position.set(x, y + h / 2, z);
    m.userData.eigen = true;
    objekte.push(m);
  };
  const eigen = (bauen: (b: Bausatz) => void) => {
    const eb = new Bausatz();
    bauen(eb);
    const g = eb.fertig();
    objekte.push(g);
    return g;
  };
  const u = umlandAus(
    (b) => {
      // ---- die drei großen Pyramiden hinter dem Dorf, mit Steinlagen und Nebenpyramiden ----
      const gross = [
        { x: mx - 14, z: minZ - 21, s: 15 },
        { x: mx + 4, z: minZ - 28, s: 20 },
        { x: mx + 22, z: minZ - 20, s: 11 },
      ];
      for (const p of gross) {
        const h = p.s * 0.64;
        const y = Math.max(-0.3, tief(p.x, p.z, p.s / 2)) - 0.2;
        b.teil(pyramide(p.s, h), F.sand, p.x, y + h / 2, p.z, { flach: true });
        if (!k.sparsam)
          for (let j = 1; j < 8; j++) {
            const t = j / 8.6;
            const w = p.s * (1 - t) + 0.1;
            b.teil(quader(w, 0.09, w), F.sandDunkel, p.x, y + h * t, p.z, { keinSchatten: true });
          }
        spitze(p.x, y + h * 0.88 + 0.02, p.z, p.s * 0.125, h * 0.125);
        b.teil(kasten(p.s * 0.2, 0.9, 1.2, 0.05), F.sandHell, p.x, y + 0.5 + (boden(p.x, p.z + p.s / 2) - y) , p.z + p.s / 2 + 0.5);
      }
      for (let i = 0; i < 3; i++) {
        const qx = mx - 25 + i * 3.6;
        const qz = minZ - 14.5 - i * 0.6;
        const qy = tief(qx, qz, 1.6) - 0.1;
        b.teil(pyramide(3.3, 2.2), F.sandHell, qx, qy + 1.1, qz, { flach: true });
        spitze(qx, qy + 1.94, qz, 0.42, 0.28);
      }
      for (const [fx, fz, r, tp] of [[mx + 4, minZ - 28, 5, 0.25], [mx - 14, minZ - 21, 4, -0.2]] as const) kreisend(b, fx, 16, fz, r, (f) => falke(f, 5), { tempo: tp, hub: 0.8 });

      // ---- Prozessionsweg mit Obelisken und Widder-Sphingen zum Pylon-Tor ----
      const a = k.ausgaenge.find((q) => q.dz < 0) ?? { x: mx, z: minZ, dx: 0, dz: -1 };
      for (let j = 0; j < 4; j++) {
        const z = minZ - 5.8 - j * 2.7;
        b.teil(kasten(1.9, 0.08, 2.5, 0.02), j % 2 ? F.sandHell : F.pflaster, a.x, boden(a.x, z) + 0.03, z, { keinSchatten: true });
        for (const s of [-1, 1]) {
          const x = a.x + s * 1.75;
          const y = boden(x, z) - 0.05;
          if (j % 2 === 0) obelisk(b, x, z, 3.6, { y0: y, w: 0.46 });
          else
            b.mit(x, y, z, (-s * Math.PI) / 2, () => {
              b.teil(kasten(0.6, 0.4, 1.2, 0.03), F.sandDunkel, 0, 0.2, 0);
              b.teil(kasten(0.36, 0.34, 0.9, 0.12), F.sand, 0, 0.57, -0.05);
              for (const q of [-1, 1]) b.teil(kasten(0.1, 0.1, 0.4, 0.03), F.sand, q * 0.11, 0.45, 0.42);
              b.teil(kasten(0.26, 0.3, 0.26, 0.08), F.sandHell, 0, 0.86, 0.36);
              for (const q of [-1, 1]) b.teil(torus(0.09, 0.035), F.sandDunkel, q * 0.15, 0.88, 0.34, { ry: Math.PI / 2 });
            });
        }
      }
      {
        const z = minZ - 16.8;
        const y = boden(a.x, z) - 0.1;
        for (const s of [-1, 1]) {
          const px = a.x + s * 2.0;
          b.teil(stumpf(2.6, 1.3, 2.2, 0.95, 4.6), F.sandHell, px, y + 2.3, z);
          hohlkehle(b, px, y + 4.6, z, 2.2, 0.95, { h: 0.34 });
          hieroBand(b, px, y + 3.6, z + 0.62, 0, 1.8, { s: 2 });
          hieroBand(b, px, y + 1.2, z + 0.67, 0, 2.0, { s: 2 });
          b.teil(zylinder(0.05, 0.08, 6.2, 6), F.holz, px + s * 0.6, y + 3.1, z + 0.85);
          wimpel(b, px + s * 0.6, y + 6.0, z + 0.85, s < 0 ? F.rot : F.tuerkis, 1.1);
        }
        b.teil(kasten(1.6, 0.9, 0.8, 0.03), F.sand, a.x, y + 3.3, z);
        b.teil(zylinder(0.3, 0.3, 0.06, 12), F.gold, a.x, y + 3.3, z + 0.42, { rx: Math.PI / 2, metall: true });
      }

      // ---- Sphinx links vom Dorf, schaut zum Dorf ----
      const sx = minX - 12.5;
      const sz = mz + (maxZ - minZ) * 0.1;
      sphinx(b, sx, tief(sx, sz, 3) - 0.15, sz, 0, 1.15);
      kreisend(b, sx, 9, sz, 3.5, (f) => falke(f, 4), { tempo: 0.3, hub: 0.6 });

      // ---- der Nil: Wasserband rechts am Dorf, grüne Ufer, Papyrus, Palmen, Brücke, Schaduf ----
      const nx = maxX + 2.75;
      const nl = maxZ - minZ + 7;
      b.teil(quader(2.0, 0.06, nl), F.wasser, nx, 0.05, mz, { glanz: true, keinSchatten: true });
      for (const s of [-1, 1]) {
        b.teil(kasten(0.55, 0.12, nl + 0.6, 0.05), F.gruen, nx + s * 1.2, 0.05, mz);
        b.teil(kasten(0.5, 0.06, nl + 1.4, 0.03), F.gruenDunkel, nx + s * 1.62, 0.03, mz, { keinSchatten: true });
        b.teil(zylinder(1.7, 1.7, 0.06, 14), F.wasser, nx, 0.05, mz + s * (nl / 2 + 0.6), { glanz: true, keinSchatten: true });
        b.teil(zylinder(2.15, 2.2, 0.09, 14), F.gruen, nx, 0.03, mz + s * (nl / 2 + 0.6));
      }
      const br = k.ausgaenge.find((q) => q.dx > 0);
      if (br) {
        b.teil(kasten(3.2, 0.14, 1.35, 0.03), F.sandHell, nx, 0.2, br.z);
        for (const s of [-1, 1]) {
          b.teil(kasten(3.0, 0.2, 0.1, 0.03), F.sand, nx, 0.36, br.z + s * 0.62);
          for (const q of [-1, 1]) obelisk(b, nx + q * 1.55, br.z + s * 0.62, 1.1, { y0: 0.1, w: 0.2 });
          b.teil(kasten(0.3, 0.3, 1.1, 0.03), F.sandDunkel, nx + s * 0.5, 0.06, br.z);
        }
      }
      const frei = (z: number) => !br || Math.abs(z - br.z) > 1.4;
      for (let z = mz - nl / 2 + 0.6, i = 0; z < mz + nl / 2; z += k.sparsam ? 3.4 : 1.7, i++) {
        if (!frei(z)) continue;
        papyrus(b, nx + (i % 2 ? -1 : 1) * (0.92 + rnd() * 0.15), z + rnd() * 0.6, 1.0 + rnd() * 0.5, rnd, 0.06, 5);
        if (i % 2 === 0) palme(b, nx + 1.75 + rnd() * 0.3, z + rnd(), 0.9 + rnd() * 0.4, rnd, 0.04);
        if (i % 3 === 0) lotus(b, nx + (rnd() - 0.5) * 1.2, 0.082, z + 0.5, 1.6);
        if (i % 5 === 2) ibis(b, nx - 1.22, z + 0.3, rnd() * 6, 0.11, 1.5);
      }
      {
        const z0 = mz + nl * 0.28;
        const zz = frei(z0) ? z0 : z0 + 2.2;
        b.mit(nx - 1.3, 0.1, zz, 0, () => {
          for (const q of [-1, 1]) b.teil(quader(0.07, 1.5, 0.07), F.holz, 0, 0.75, q * 0.16, { rx: q * 0.1 });
          b.teil(quader(0.05, 0.05, 0.42), F.holzDunkel, 0, 1.45, 0);
        });
        pendelnd(b, nx - 1.3, 1.62, zz, (f) => {
          f.teil(quader(2.4, 0.05, 0.05), F.holz, 0.3, 0, 0);
          f.teil(kugel(0.2, 8, 6), F.lehmDunkel, -0.85, -0.02, 0);
          f.teil(zylinder(0.008, 0.008, 0.9, 3), F.dunkel, 1.45, -0.45, 0);
          f.teil(zylinder(0.11, 0.08, 0.16, 8), F.holzDunkel, 1.45, -0.95, 0);
        }, { achse: 'z', winkel: 0.17, tempo: 0.65 });
        maennchen(b, nx - 1.75, 0.1, zz + 0.3, Math.PI / 2, F.leinen, { s: 1.6 });
      }
      wippend(b, nx + 0.3, 0.08, mz - nl * 0.3, (f) => {
        f.teil(kasten(1.1, 0.14, 0.34, 0.07), F.schilf, 0, 0.05, 0);
        for (const s of [-1, 1]) f.teil(kasten(0.3, 0.1, 0.2, 0.04), F.schilf, s * 0.62, 0.15, 0, { rz: s * 0.6 });
        maennchen(f, 0.1, 0.1, 0, 0, F.leinen, { s: 1.5 });
        f.teil(zylinder(0.008, 0.008, 1.1, 3), F.holzDunkel, 0.2, 0.6, 0.3, { rx: 0.7 });
      }, { hub: 0.02, schaukel: 0.05, tempo: 1.1, ry: 1.4 });

      // ---- Oase vorn links: Teich, Palmen, Zelte, Lagerfeuer, rastende Kamele ----
      const ox = minX - 9.5;
      const oz = maxZ + 9;
      const oy = tief(ox, oz, 2.2);
      b.teil(zylinder(4.4, 4.8, 0.3, 14), F.gruen, ox, oy - 0.08, oz);
      b.teil(zylinder(2.1, 2.1, 0.06, 14), F.wasser, ox, oy + 0.1, oz, { glanz: true, keinSchatten: true });
      for (let i = 0; i < (k.sparsam ? 6 : 11); i++) {
        const w = (i / 11) * Math.PI * 2 + rnd() * 0.3;
        const r = 2.7 + rnd() * 1.3;
        palme(b, ox + Math.cos(w) * r, oz + Math.sin(w) * r, 1.3 + rnd() * 0.7, rnd, oy + 0.05);
        if (i % 3 === 0) papyrus(b, ox + Math.cos(w + 0.4) * 2.2, oz + Math.sin(w + 0.4) * 2.2, 1.6, rnd, oy + 0.1, 5);
      }
      for (const [tx, tz, f] of [[3.2, 3.4, F.rot], [5.0, 1.6, F.lapis]] as const) {
        const ty = boden(ox + tx, oz + tz);
        b.teil(pyramide(1.9, 1.3), F.leinen, ox + tx, ty + 0.65, oz + tz, { flach: true });
        b.teil(pyramide(1.94, 0.5), f, ox + tx, ty + 0.25, oz + tz, { flach: true });
        b.teil(pyramide(0.5, 0.36), f, ox + tx, ty + 1.2, oz + tz, { flach: true });
      }
      {
        const fx = ox + 3.6;
        const fz = oz + 1.5;
        const fy = boden(fx, fz);
        for (let i = 0; i < 5; i++) b.teil(ikosaeder(0.12, 0), F.sandDunkel, fx + Math.cos(i * 1.26) * 0.34, fy + 0.06, fz + Math.sin(i * 1.26) * 0.34, { flach: true });
        flamme(b, fx, fy + 0.05, fz, { s: 2.6, licht: false });
        b.mit(0, fy, 0, 0, () => {
          tier(b, fx + 1.4, fz - 1.0, 'kamel', FELLE[0]!, { ry: 2.6, s: 1.5, sattel: F.rot });
          tier(b, fx - 0.4, fz + 1.7, 'kamel', FELLE[2]!, { ry: -1.2, s: 1.4, sattel: F.tuerkis });
        });
        maennchen(b, fx + 0.6, fy, fz + 0.4, -2.2, F.lapis, { sitzt: true, s: 1.8 });
        maennchen(b, fx - 0.7, fy, fz - 0.2, 1.3, F.leinen, { sitzt: true, s: 1.8 });
      }
      // Palmen und Fischerboot an den Seen
      k.seen.forEach((s, n) => {
        for (let i = 0; i < (k.sparsam ? 4 : 7); i++) {
          const w = rnd() * Math.PI * 2;
          const px = s.x + Math.cos(w) * (s.r + 1.6 + rnd());
          const pz = s.z + Math.sin(w) * (s.r + 1.6 + rnd());
          palme(b, px, pz, 1.2 + rnd() * 0.8, rnd, k.hoehe(px, pz));
        }
        if (n === 0)
          wippend(b, s.x + s.r * 0.3, -0.16, s.z, (f) => {
            f.teil(kasten(1.5, 0.2, 0.5, 0.09), F.holz, 0, 0.06, 0);
            for (const q of [-1, 1]) f.teil(kasten(0.4, 0.14, 0.28, 0.05), F.holz, q * 0.85, 0.2, 0, { rz: q * 0.6 });
            f.teil(zylinder(0.025, 0.03, 1.3, 5), F.holzDunkel, 0, 0.8, 0);
            f.teil(kasten(0.02, 0.8, 0.9, 0.008), F.leinen, 0.03, 0.95, 0);
            f.teil(quader(0.012, 0.8, 0.14), F.rot, 0.045, 0.95, 0);
          }, { hub: 0.03, schaukel: 0.04, tempo: 0.9, ry: 0.7 });
      });

      // ---- Sanddünen am Horizont ----
      if (!k.sparsam)
        for (let i = 0; i < 14; i++) {
          const w = rnd() * Math.PI * 2;
          const r = 36 + rnd() * 30;
          const dx = mx + Math.cos(w) * r;
          const dz = mz + Math.sin(w) * r * 0.9;
          if (dz < minZ - 10 && Math.abs(dx - mx) < 30) continue;
          b.teil(ikosaeder(1, 1), i % 2 ? '#ead29c' : '#e3c88e', dx, k.hoehe(dx, dz) - 0.2, dz, { sx: 6 + rnd() * 6, sy: 1.3 + rnd() * 1.2, sz: 3 + rnd() * 3, ry: rnd() * 3, flach: true });
        }

      // ---- Baustelle einer Stufenpyramide mit Lehmrampe, Hebebock und Arbeitern ----
      const bx = maxX + 16;
      const bz = minZ - 6;
      const by = Math.max(-0.2, tief(bx, bz, 4.5)) - 0.2;
      [9, 7.2, 5.4, 3.6].forEach((s, j) => {
        b.teil(stumpf(s, s, s - 0.5, s - 0.5, 1.2), j % 2 ? F.sand : F.sandHell, bx, by + 0.6 + j * 1.2, bz);
        b.teil(quader(s - 0.3, 0.06, s - 0.3), F.sandDunkel, bx, by + 1.2 + j * 1.2, bz, { keinSchatten: true });
      });
      for (let i = 0; i < 7; i++) b.teil(kasten(0.7, 0.5, 0.7, 0.03), i % 2 ? F.sandHell : F.sand, bx - 1.2 + (i % 4) * 0.75, by + 5.05 + (i > 3 ? 0.5 : 0), bz - 0.8 + (i > 3 ? 0.4 : 0) + (i % 2) * 0.75);
      for (let i = 0; i < 9; i++) b.teil(kasten(1.9, (i + 1) * 0.4, 1.02, 0.02), i % 2 ? F.lehm : F.lehmHell, bx, by + (i + 1) * 0.2, bz + 11.6 - i * 1.0);
      for (let i = 0; i < 3; i++) {
        const w = (i * 2 * Math.PI) / 3 + 0.4;
        b.teil(quader(0.12, 3.4, 0.12), F.holz, bx + 1.0 + Math.sin(w) * 0.6, by + 6.3, bz + 0.6 + Math.cos(w) * 0.6, { rz: Math.sin(w) * 0.36, rx: -Math.cos(w) * 0.36 });
      }
      pendelnd(b, bx + 1.0, by + 7.8, bz + 0.6, (f) => {
        f.teil(zylinder(0.02, 0.02, 1.7, 3), F.schilf, 0, -0.85, 0);
        f.teil(kasten(0.7, 0.5, 0.6, 0.03), F.sandHell, 0, -1.95, 0);
      }, { winkel: 0.1, tempo: 0.9 });
      if (!k.sparsam) {
        for (const [wx, wz, wy, f] of [[-1.5, 0.4, 4.8, F.leinen], [0.2, -1.2, 4.8, F.rot], [3.0, 3.2, 2.4, F.leinen], [-3.6, 3.8, 1.2, F.leinen], [1.6, 12.6, 0, F.rot], [-1.8, 9.5, 0, F.leinen]] as const)
          maennchen(b, bx + wx, wy ? by + wy : boden(bx + wx, bz + wz), bz + wz, wx * 2, f, { s: 1.9, haar: wx > 0 ? false : F.dunkel });
        for (let i = 0; i < 6; i++) {
          const qx = bx - 4 + (i % 3) * 0.8;
          const qz = bz + 7.5 + Math.floor(i / 3) * 0.8;
          b.teil(kasten(0.7, 0.5, 0.7, 0.03), i % 2 ? F.sandHell : F.sand, qx, boden(qx, qz) + 0.25, qz);
        }
      }
      // der Schlitten mit dem Steinblock wird die Rampe hinaufgezogen
      const schlitten = eigen((e) => {
        e.teil(kasten(1.0, 0.1, 1.5, 0.02), F.holz, 0, 0.05, 0);
        e.teil(kasten(0.9, 0.7, 0.9, 0.03), F.sandHell, 0, 0.45, 0.1);
        for (const q of [-1, 1]) {
          e.teil(zylinder(0.012, 0.012, 1.6, 3), F.schilf, q * 0.3, 0.4, -1.5, { rx: Math.PI / 2 - 0.1 });
          maennchen(e, q * 0.35, 0, -2.2, Math.PI, F.leinen, { s: 1.9 });
          maennchen(e, q * 0.4, 0, -3.0, Math.PI, q < 0 ? F.rot : F.leinen, { s: 1.9, haar: false });
        }
      });
      ticks.push((t) => {
        const p = (t * 0.045) % 1.15;
        const q = Math.min(1, p);
        schlitten.position.set(bx, by + 0.4 + q * 3.3, bz + 11.6 - q * 8.2);
        schlitten.rotation.x = 0.38;
        schlitten.visible = p < 1.08;
      });

      // ---- Karawane zieht vor dem Dorf vorbei ----
      const n = k.sparsam ? 2 : 4;
      for (let i = 0; i < n; i++) {
        const kamel = eigen((e) => {
          tier(e, 0, 0, 'kamel', FELLE[i % FELLE.length]!, { s: 1.5, sattel: [F.rot, F.tuerkis, F.lapis, F.gold][i % 4]! });
          for (const q of [-1, 1]) e.teil(kasten(0.34, 0.3, 0.2, 0.06), i % 2 ? F.leinen : F.schilf, -0.05, 1.2, q * 0.28);
          if (i === 0) {
            maennchen(e, 1.1, 0, 0.1, Math.PI / 2, F.lapis, { s: 1.8 });
            e.teil(zylinder(0.015, 0.015, 1.5, 4), F.holzDunkel, 1.2, 0.75, 0.35);
          } else krug(e, -0.1, 1.3, 0, 1.2);
        });
        const ax = (maxX - minX) / 2 - 1;
        ticks.push((t) => {
          const w = t * 0.045 - i * 0.26;
          const x = mx + Math.cos(w) * ax;
          const z = maxZ + 9.8 + Math.sin(w) * 2.3;
          kamel.position.set(x, boden(x, z) + Math.abs(Math.sin(t * 4 + i)) * 0.05, z);
          kamel.rotation.y = -Math.atan2(Math.cos(w) * 2.3, -Math.sin(w) * ax);
        });
      }

      // ---- Segelbarke fährt den Nil auf und ab ----
      const von = br && br.z - (mz - nl / 2) > mz + nl / 2 - br.z ? mz - nl / 2 + 1 : br ? br.z + 2.2 : mz - nl / 2 + 1;
      const bis = br && br.z - (mz - nl / 2) > mz + nl / 2 - br.z ? br.z - 2.2 : mz + nl / 2 - 1;
      const barke = eigen((e) => {
        e.teil(kasten(1.5, 0.22, 0.5, 0.1), F.holz, 0, 0.1, 0);
        e.teil(kasten(1.56, 0.04, 0.54, 0.02), F.gold, 0, 0.22, 0);
        for (const s of [-1, 1]) {
          e.teil(kasten(0.46, 0.16, 0.28, 0.06), F.holz, s * 0.86, 0.26, 0, { rz: s * 0.55 });
          e.teil(kegel(0.08, 0.14, 6), F.gold, s * 1.08, 0.55, 0, { rx: Math.PI });
        }
        e.teil(kasten(0.4, 0.24, 0.34, 0.03), F.leinen, -0.35, 0.36, 0);
        e.teil(zylinder(0.025, 0.035, 1.5, 5), F.holz, 0.2, 0.95, 0);
        e.teil(kasten(0.025, 0.75, 1.0, 0.008), F.leinen, 0.22, 1.25, 0);
        for (const sz of [-0.3, 0, 0.3]) e.teil(quader(0.012, 0.75, 0.12), F.rot, 0.236, 1.25, sz);
        maennchen(e, -0.75, 0.2, 0, Math.PI / 2, F.leinen, { s: 1.3 });
      });
      ticks.push((t) => {
        const w = t * 0.07;
        const kk = 0.5 - 0.5 * Math.cos(w);
        barke.position.set(nx + 0.15, 0.07 + Math.sin(t * 1.3) * 0.015, von + (bis - von) * kk);
        barke.rotation.y = Math.sin(w) > 0 ? -Math.PI / 2 : Math.PI / 2;
        barke.rotation.z = Math.sin(t * 1.1) * 0.03;
      });
    },
    {
      objekte,
      tick: (t) => {
        for (const f of ticks) f(t);
      },
      nacht: (dunkel) => {
        glut.emissiveIntensity = 0.12 + dunkel * 1.5;
      },
    },
  );
  return u;
}

// ---- Stil -----------------------------------------------------------------------------------------------

/** Palmkrone als EINE Geometrie (für den instanzierten Wald) */
function wedelKrone(n = 7, lang = 0.85) {
  const teile: THREE.BufferGeometry[] = [];
  for (let i = 0; i < n; i++) {
    const g = new THREE.ConeGeometry(0.13, lang, 4);
    g.scale(1, 1, 0.3);
    g.translate(0, lang / 2, 0);
    g.rotateZ(-1.2 - (i % 2) * 0.3);
    g.rotateY((i / n) * Math.PI * 2);
    teile.push(g);
  }
  return mergeGeometries(teile) ?? teile[0]!;
}

const aegypten: DorfStil = {
  id: 'aegypten',
  gebaeude,
  deko,
  figur: { agent, buergermeister: pharao, bewohner },
  fahrzeug: (farbe, i) => (i % 4 === 0 ? kamelReiter(farbe, i) : i % 4 === 1 ? eselkarren(farbe, i) : i % 4 === 2 ? streitwagen(farbe, i) : saenfte(farbe)),
  fahrzeugFarben: [F.rot, F.tuerkis, F.lapis, F.gold, F.leinen, F.gruen, '#b06a8a', F.ton],
  gelaende: {
    // Sand; in den Senken am Wasser fruchtbares Grün, auf den Höhen rötlicher Fels
    boden: (h) => ({ farbe: h < -0.03 ? '#8fb060' : h < 0.6 ? '#e2c789' : h < 2.2 ? '#dcbd7c' : '#d2ab72' }),
    ufer: '#7fa858',
    see: '#3a93b5',
    wasserFeld: { oben: '#49a3bf', grund: '#2c6f85', steine: [F.sand, F.sandDunkel], schilf: '#6f9f4a', seerosen: true },
    huegel: 0.7,
    wald: [
      {
        anteil: 0.5,
        groesse: [0.8, 1.4],
        teile: [
          { geo: () => new THREE.CylinderGeometry(0.06, 0.1, 1.5, 6), farben: ['#8a6a42', '#7a5c38', '#9a7446'], y: 0.75, flach: false },
          { geo: () => wedelKrone(), farben: [F.gruen, F.gruenDunkel, '#6fa850', '#4f8a40'], y: 1.48 },
          { geo: () => new THREE.IcosahedronGeometry(0.11, 0), farben: [F.ton, '#8a5a32'], y: 1.42 },
        ],
      },
      {
        anteil: 0.18,
        groesse: [0.8, 1.3],
        teile: [
          { geo: () => new THREE.CylinderGeometry(0.05, 0.1, 0.9, 6), farben: [F.holz], y: 0.45, flach: false },
          { geo: () => new THREE.IcosahedronGeometry(0.65, 1).scale(1, 0.28, 1), farben: ['#6f8f45', '#5f8040', '#7a9a50'], y: 1.0 },
        ],
      },
      {
        anteil: 0.17,
        groesse: [0.5, 1.1],
        teile: [{ geo: () => new THREE.IcosahedronGeometry(0.32, 0).scale(1, 0.7, 1), farben: ['#8a9a55', '#9aa565', '#a8a060'], y: 0.18 }],
      },
      {
        anteil: 0.15,
        groesse: [0.6, 1.5],
        teile: [{ geo: () => new THREE.IcosahedronGeometry(0.38, 0).scale(1.2, 0.6, 1), farben: [F.sandDunkel, '#b89a66', '#cdb07a'], y: 0.1 }],
      },
    ],
    waldDichte: 0.4,
    strasse: {
      belag: '#d3b57e',
      markierung: null,
      zebra: null,
      bordstein: '#b99b63',
      // festgetretener Sandweg: Steinplatten in der Mitte, Karrenspuren, ein paar Kiesel
      extra: (b, f) => {
        for (let i = 0; i < 5; i++) b.teil(kasten(0.2 + f.rnd() * 0.12, 0.012, 0.16 + f.rnd() * 0.1, 0.004), f.rnd() < 0.5 ? '#dcc18c' : '#c4a66e', (f.rnd() - 0.5) * 1.0, 0.052, (f.rnd() - 0.5) * 1.0, { ry: f.rnd() * 0.6, keinSchatten: true });
        if (f.grad <= 2) for (const s of [-1, 1]) b.teil(quader(f.ow ? FELD : 0.045, 0.004, f.ow ? 0.045 : FELD), '#bfa06a', f.ow ? 0 : s * 0.21, 0.0525, f.ow ? s * 0.21 : 0, { keinSchatten: true });
        if (f.rnd() < 0.3) b.teil(ikosaeder(0.035, 0), F.sandDunkel, (f.rnd() - 0.5) * 1.0, 0.06, (f.rnd() - 0.5) * 1.0, { flach: true, keinSchatten: true });
      },
    },
    blumen: ['#e88aa0', F.leinen, '#6f8fd8', F.gold],
  },
  himmel: {
    tag: '#c9e4ee',
    abend: '#f3a86a',
    nacht: '#0f1838',
    licht: { obenTag: '#fff3da', obenNacht: '#4a5a9a', bodenTag: '#d9b97c', bodenNacht: '#2a2236', sonne: '#ffe6b8', mond: '#b9c6ff' },
    sterne: 'nachts',
    wolken: '#fff6e6',
    voegel: '#3a3028',
    sicht: 1.25,
    fensterLicht: '#ffb04a',
    glas: '#4a3c30',
    rauch: '#efe4cf',
  },
  umland,
  wetter: 'aus',
  jahreszeiten: false,
};
export default aegypten;
