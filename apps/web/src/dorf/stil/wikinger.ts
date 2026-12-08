import * as THREE from 'three';
import type { DekoArt } from '@dorf/shared';
import { Bausatz, giebel, halbkugel, ikosaeder, kasten, kegel, kugel, quader, scheibe, torus, zylinder } from '../bausatz';
import { BODEN, FELD, PLATZ, schachfigur } from '../modelle';
import { jahreszeit, laubFarben, nadelFarben } from '../jahreszeit';
import type { Bauer, DekoBauer, DorfStil, Fahrzeug, FigurTeil, FigurTeile, GebaeudeArt, Kostuem } from './typ';
import { drehend, dunkler, fahrzeugAus, fass, felsen, fenster, flamme, grundplatte, heller, kiste, kleintier, kreisend, pendelnd, pulsierend, pyramide, rad, ringsum, satteldach, schild, tier, tuer, turmUhr, umlandAus, wand, wehend, wippend } from './teile';

/**
 * E270 – Wikingerdorf am Fjord: Langhäuser mit geschwungenem First und Drachenköpfen, Grassoden-, Schindel- und
 * Strohdächer, bemalte Rundschilde, Felle, Trockengestelle, Feuerschalen und Runensteine. Der Bürgermeister ist der Jarl,
 * die Agenten sind Krieger (Helm ohne Hörner, Rundschild, Axt), auf den Bohlenwegen ziehen Ochsenkarren. Rundherum eine
 * Palisade mit Toren und Wachtürmen, draußen Hügelgräber, Runensteine, verschneite Berge, ein Drachenboot auf dem Fjord
 * und nachts das Nordlicht.
 */

const W = {
  holz: '#6f4e33',
  holzDunkel: '#43301f',
  holzHell: '#a88255',
  holzGrau: '#857a6a',
  teer: '#352a22',
  birke: '#e9e6dc',
  gras: '#6f9c4c',
  grasDunkel: '#557d3b',
  schindel: '#8a6843',
  stroh: '#c7a556',
  stein: '#8f949a',
  steinDunkel: '#696e75',
  steinHell: '#b4b8bb',
  erde: '#8c7a5e',
  rot: '#a83a2e',
  blau: '#2f5f8f',
  ocker: '#d3a43c',
  leinen: '#e7dec6',
  fell: '#b39b78',
  fellDunkel: '#5a4636',
  eisen: '#4c5056',
  eisenHell: '#9aa2aa',
  gold: '#cf9f3a',
  wasser: '#3f86a8',
  glut: '#ff7a1a',
  rune: '#7fe6ff',
  rabe: '#1c1c22',
  fisch: '#b9c4c8',
  bernstein: '#e59a2c',
  dunkel: '#241c16',
};
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const SCHILDFARBEN: [string, string][] = [[W.rot, W.leinen], [W.blau, W.ocker], [W.ocker, W.rot], [W.leinen, W.blau], [W.rot, W.ocker], [W.blau, W.leinen]];

// ---- Bausteine ------------------------------------------------------------------------------------------

function platz(b: Bausatz, flaeche = W.gras) {
  grundplatte(b, { rand: W.erde, flaeche, kante: W.steinDunkel });
}
/** Bohlenweg vom Gehsteig zur Tür */
function bohlenweg(b: Bausatz, z0: number, x = 0, breite = 0.7) {
  const z1 = PLATZ / 2 - 0.3;
  for (let z = z0 + 0.09, i = 0; z < z1; z += 0.17, i++)
    b.teil(kasten(breite + (i % 3) * 0.05, 0.03, 0.14, 0.008), i % 2 ? W.holzHell : W.holzGrau, x + (((i * 7) % 3) - 1) * 0.02, BODEN + 0.015, z, { keinSchatten: true });
}
/** Trittsteine und Grasbüschel, damit das Grundstück lebt */
function hof(b: Bausatz, rnd: () => number, n = 7) {
  for (let i = 0; i < n; i++) {
    const x = (rnd() - 0.5) * 4.0;
    const z = 1.0 + rnd() * 0.75;
    if (i % 2) b.teil(kasten(0.2 + rnd() * 0.12, 0.03, 0.16 + rnd() * 0.08, 0.012), i % 4 === 1 ? W.steinHell : W.stein, x, BODEN + 0.012, z, { ry: rnd() * 3, keinSchatten: true });
    else for (let k = 0; k < 3; k++) b.teil(kegel(0.03, 0.14, 4), W.grasDunkel, x + (k - 1) * 0.045, BODEN + 0.07, z + (k % 2) * 0.03, { flach: true, keinSchatten: true });
  }
}
/** senkrechte Bretterfugen auf einer Wandfläche (Mitte unten bei x/y0/z, Blick nach +z gedreht um ry) */
function bretter(b: Bausatz, w: number, h: number, y0: number, z: number, ry: number, o: { x?: number; farbe?: string } = {}) {
  b.mit(o.x ?? 0, y0, z, ry, () => {
    const n = Math.max(2, Math.round(w / 0.24));
    for (let i = 1; i < n; i++) b.teil(quader(0.022, h - 0.08, 0.02), o.farbe ?? W.holzDunkel, -w / 2 + (i * w) / n, h / 2, 0.004, { keinSchatten: true });
  });
}
/** bemalter Rundschild an einer Wand (Blick nach +z) */
function rundschild(b: Bausatz, x: number, y: number, z: number, ry: number, nr = 0, r = 0.17) {
  const [f1, f2] = SCHILDFARBEN[((nr % SCHILDFARBEN.length) + SCHILDFARBEN.length) % SCHILDFARBEN.length]!;
  b.mit(x, y, z, ry, () => {
    b.teil(zylinder(r, r, 0.03, 12), f1, 0, 0, 0.02, { rx: Math.PI / 2 });
    b.teil(torus(r, 0.016), W.eisen, 0, 0, 0.03);
    b.teil(kugel(r * 0.27, 8, 6), W.eisen, 0, 0, 0.04, { metall: true, sz: 0.7 });
    const m = nr % 4;
    if (m === 0) for (const a of [0, Math.PI / 2]) b.teil(quader(r * 1.85, 0.035, 0.008), f2, 0, 0, 0.037, { rz: a, keinSchatten: true });
    else if (m === 1) b.teil(torus(r * 0.6, 0.014), f2, 0, 0, 0.034, { keinSchatten: true });
    else if (m === 2) for (let i = 0; i < 3; i++) b.teil(quader(r * 1.85, 0.03, 0.008), f2, 0, 0, 0.037, { rz: (i * Math.PI) / 3, keinSchatten: true });
    else b.teil(quader(r * 1.85, r * 0.5, 0.008), f2, 0, 0, 0.037, { rz: 0.5, keinSchatten: true });
  });
}
/** geschnitzter Drachenkopf: Hals steigt bei (x, y, z) auf, der Kopf schaut nach lokal +x */
function drachenkopf(b: Bausatz, x: number, y: number, z: number, ry: number, s = 1, farbe = W.holzDunkel) {
  b.mit(x, y, z, ry, () => {
    b.teil(kasten(0.1, 0.36, 0.09, 0.03), farbe, 0.05, 0.15, 0, { rz: -0.4 });
    b.teil(kasten(0.1, 0.22, 0.09, 0.03), farbe, 0.15, 0.37, 0, { rz: -0.95 });
    b.teil(kasten(0.26, 0.11, 0.1, 0.03), farbe, 0.32, 0.43, 0, { rz: -0.12 });
    b.teil(kasten(0.15, 0.04, 0.08, 0.015), farbe, 0.36, 0.35, 0, { rz: -0.42 });
    b.teil(kegel(0.03, 0.12, 4), farbe, 0.2, 0.53, 0, { rz: 0.6 });
    b.teil(kegel(0.025, 0.09, 4), farbe, 0.1, 0.45, 0, { rz: 0.9 });
    b.teil(quader(0.1, 0.012, 0.03), W.rot, 0.4, 0.39, 0, { rz: -0.28 });
    for (const q of [-1, 1]) b.teil(kugel(0.02, 5, 4), W.gold, 0.33, 0.47, q * 0.052, { metall: true });
  }, s);
}
/** Feuerschale auf drei Eisenbeinen mit lebender Flamme */
function feuerschale(b: Bausatz, x: number, y: number, z: number, o: { s?: number; h?: number; licht?: number } = {}) {
  const h = o.h ?? 0.5;
  b.mit(x, y, z, 0, () => {
    for (let i = 0; i < 3; i++) {
      const a = (i * TAU) / 3;
      b.teil(quader(0.03, h + 0.04, 0.03), W.eisen, Math.sin(a) * 0.1, h / 2, Math.cos(a) * 0.1, { rz: Math.sin(a) * 0.24, rx: -Math.cos(a) * 0.24 });
    }
    b.teil(zylinder(0.18, 0.09, 0.11, 10), W.eisen, 0, h + 0.03, 0);
    b.teil(zylinder(0.15, 0.15, 0.02, 10), W.glut, 0, h + 0.09, 0, { leuchten: W.glut });
    flamme(b, 0, h + 0.08, 0, { s: 1.2, licht: o.licht ?? 1.8 });
  }, o.s ?? 1);
}
/** eine Rune aus Stab und Zweigen (Blick nach +z) */
function rune(b: Bausatz, x: number, y: number, z: number, nr: number, farbe: string, glimmt: boolean, s = 1) {
  const o = glimmt ? { leuchten: farbe, keinSchatten: true } : { keinSchatten: true };
  const m = ((nr % 6) + 6) % 6;
  b.teil(quader(0.016 * s, 0.13 * s, 0.012), farbe, x, y, z, o);
  if (m === 0 || m === 3) b.teil(quader(0.06 * s, 0.014 * s, 0.012), farbe, x + 0.022 * s, y + 0.035 * s, z, { ...o, rz: 0.7 });
  if (m === 0 || m === 4) b.teil(quader(0.06 * s, 0.014 * s, 0.012), farbe, x + 0.022 * s, y - 0.005 * s, z, { ...o, rz: 0.7 });
  if (m === 1) b.teil(quader(0.07 * s, 0.014 * s, 0.012), farbe, x, y + 0.01 * s, z, { ...o, rz: -0.7 });
  if (m === 2 || m === 4) b.teil(quader(0.05 * s, 0.014 * s, 0.012), farbe, x + 0.018 * s, y + 0.045 * s, z, { ...o, rz: -0.75 });
  if (m === 2) b.teil(quader(0.05 * s, 0.014 * s, 0.012), farbe, x + 0.018 * s, y + 0.005 * s, z, { ...o, rz: 0.75 });
  if (m === 5) for (const q of [-1, 1]) b.teil(quader(0.05 * s, 0.014 * s, 0.012), farbe, x + q * 0.018 * s, y + 0.04 * s, z, { ...o, rz: q * 0.8 });
}
function runenzeile(b: Bausatz, x0: number, y: number, z: number, n: number, schritt: number, farbe: string, glimmt = false, s = 1, start = 0) {
  for (let i = 0; i < n; i++) rune(b, x0 + i * schritt, y, z, start + i * 5 + (i % 2), farbe, glimmt, s);
}
/** Runenstein: hoher, flacher Findling mit eingeritzten (rot ausgemalten oder glimmenden) Runen */
function runenstein(b: Bausatz, x: number, y: number, z: number, o: { s?: number; ry?: number; glimmt?: boolean; stein?: string } = {}) {
  const st = o.stein ?? W.stein;
  const f = o.glimmt ? W.rune : W.rot;
  b.mit(x, y, z, o.ry ?? 0, () => {
    b.teil(kasten(0.44, 0.95, 0.17, 0.08), st, 0, 0.45, 0, { rz: 0.04 });
    b.teil(kasten(0.32, 0.32, 0.16, 0.09), st, 0.0, 0.93, 0, { rz: 0.5 });
    b.teil(kasten(0.56, 0.12, 0.3, 0.05), dunkler(st, 0.06), 0, 0.05, 0);
    // Schlangenband als Rahmen, darin zwei Runenzeilen
    for (const q of [-1, 1]) b.teil(quader(0.016, 0.7, 0.012), f, q * 0.16, 0.5, 0.09, o.glimmt ? { leuchten: f, keinSchatten: true } : { keinSchatten: true });
    b.teil(quader(0.32, 0.016, 0.012), f, 0, 0.16, 0.09, o.glimmt ? { leuchten: f, keinSchatten: true } : { keinSchatten: true });
    for (let i = 0; i < 4; i++) rune(b, -0.07 + (i % 2) * 0.14, 0.3 + Math.floor(i / 2) * 0.22 + (i % 2) * 0.05, 0.09, i + (o.glimmt ? 2 : 0), f, !!o.glimmt, 0.95);
    rune(b, 0, 0.78, 0.09, 5, f, !!o.glimmt, 0.9);
  }, o.s ?? 1);
}
/** Trockengestell: Stockfisch an der Stange, schaukelt im Wind */
function trockengestell(b: Bausatz, x: number, y: number, z: number, ry: number, n = 5, w = 1.0) {
  b.mit(x, y, z, ry, () => {
    for (const s of [-1, 1]) for (const q of [-1, 1]) b.teil(quader(0.04, 0.98, 0.04), W.holzGrau, (s * w) / 2, 0.46, q * 0.13, { rx: -q * 0.28 });
    b.teil(zylinder(0.022, 0.022, w + 0.22, 5), W.holzHell, 0, 0.9, 0, { rz: Math.PI / 2 });
    wehend(b, 0, 0.9, 0, (u) => {
      for (let i = 0; i < n; i++) {
        const fx = -w / 2 + 0.12 + (i * (w - 0.24)) / Math.max(1, n - 1);
        u.teil(kasten(0.07, 0.24, 0.025, 0.02), W.fisch, fx, -0.15, 0, { rz: (i % 2 ? 1 : -1) * 0.06 });
        u.teil(kegel(0.045, 0.08, 4), W.fisch, fx, -0.3, 0, { rz: Math.PI, sz: 0.3 });
      }
    }, { staerke: 0.1, tempo: 1.3 });
  });
}
/** aufgespanntes Fell im Rahmen */
function fellrahmen(b: Bausatz, x: number, y: number, z: number, ry: number, farbe = W.fell) {
  b.mit(x, y, z, ry, () => {
    for (const s of [-1, 1]) b.teil(zylinder(0.025, 0.03, 1.05, 5), W.holzGrau, s * 0.38, 0.5, 0, { rz: s * -0.08 });
    for (const yy of [0.2, 0.98]) b.teil(zylinder(0.02, 0.02, 0.86, 5), W.holzGrau, 0, yy, 0, { rz: Math.PI / 2 });
    b.teil(kasten(0.5, 0.56, 0.02, 0.08), farbe, 0, 0.6, 0);
    b.teil(kasten(0.3, 0.3, 0.022, 0.06), dunkler(farbe, 0.08), 0, 0.62, 0.004);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) b.teil(quader(0.14, 0.012, 0.012), W.leinen, sx * 0.3, 0.6 + sy * 0.3, 0, { rz: sx * sy * 0.6, keinSchatten: true });
  });
}
/** Banner an einem Mast: weht, mit goldenem Zeichen */
function bannerMast(b: Bausatz, x: number, y: number, z: number, h: number, farbe: string, o: { ry?: number; zeichen?: string } = {}) {
  b.teil(zylinder(0.025, 0.04, h, 6), W.holzDunkel, x, y + h / 2, z);
  b.teil(kegel(0.04, 0.14, 6), W.gold, x, y + h + 0.07, z, { metall: true });
  b.mit(x, y + h - 0.1, z, o.ry ?? 0, () => {
    b.teil(quader(0.5, 0.035, 0.035), W.holzDunkel, 0.2, 0, 0);
    wehend(b, 0.22, -0.01, 0, (u) => {
      u.teil(quader(0.4, 0.6, 0.016), farbe, 0, -0.3, 0);
      for (const q of [-1, 1]) u.teil(giebel(0.2, 0.16, 0.016), farbe, q * 0.1, -0.6, 0, { rz: Math.PI });
      u.teil(quader(0.4, 0.05, 0.02), o.zeichen ?? W.ocker, 0, -0.07, 0);
      for (const q of [-1, 1]) u.teil(zylinder(0.07, 0.07, 0.022, 10), o.zeichen ?? W.ocker, 0, -0.33, q * 0.001, { rx: Math.PI / 2 });
    }, { staerke: 0.16, tempo: 1.5 });
  });
}
/** fliegender Rabe (Nase nach +x) – für kreisend() */
const rabeFlug = (u: Bausatz, s = 1) => {
  u.teil(kugel(0.06 * s, 6, 5), W.rabe, 0, 0, 0, { sx: 1.7 });
  u.teil(kegel(0.022 * s, 0.08 * s, 4), W.rabe, 0.13 * s, 0.005, 0, { rz: -Math.PI / 2 });
  for (const q of [-1, 1]) u.teil(kasten(0.11 * s, 0.012, 0.24 * s, 0.004), W.rabe, -0.01, 0.03 * s, q * 0.14 * s, { rx: -q * 0.35 });
  u.teil(kasten(0.11 * s, 0.01, 0.07 * s, 0.004), W.rabe, -0.14 * s, 0, 0);
};
/** sitzender Rabe, der ab und zu pickt */
const rabe = (b: Bausatz, x: number, y: number, z: number, ry = 0, s = 1.25) => kleintier(b, x, z, 'taube', W.rabe, { y0: y, ry, s, zweit: W.rabe });
/** Rauchfang auf dem First; gibt den Austrittspunkt zurück */
function rauchfang(b: Bausatz, x: number, y: number, z: number) {
  b.teil(kasten(0.36, 0.16, 0.3, 0.02), W.holzDunkel, x, y + 0.06, z);
  for (const s of [-1, 1]) b.teil(kasten(0.46, 0.04, 0.26, 0.01), W.schindel, x, y + 0.2, z + s * 0.1, { rx: s * 0.6 });
  return V(x, y + 0.32, z);
}
/** kleine Fensterluke mit Holzrahmen und bemalten Läden */
function luke(b: Bausatz, x: number, y: number, z: number, ry: number, laden: string | null = W.rot, w = 0.24, h = 0.3) {
  fenster(b, x, y, z, ry, { w, h, rahmen: W.holzDunkel, kreuz: true, bank: true });
  if (laden)
    b.mit(x, y, z, ry, () => {
      for (const s of [-1, 1]) {
        b.teil(kasten(w * 0.55, h + 0.06, 0.03, 0.01), laden, s * (w / 2 + 0.05 + w * 0.28), 0, 0.02);
        b.teil(quader(w * 0.5, 0.02, 0.01), W.eisen, s * (w / 2 + 0.05 + w * 0.28), 0.07, 0.04, { keinSchatten: true });
      }
    });
}
/** Tür mit geschnitzten Pfosten, Sturzbalken und Giebelbrett */
function portal(b: Bausatz, x: number, z: number, ry: number, farbe = W.holzDunkel, y0 = BODEN, w = 0.5, h = 0.86) {
  tuer(b, x, z, ry, farbe, { w, h, rahmen: W.holzHell, beschlag: W.eisen, stufe: W.stein, y0 });
  b.mit(x, y0, z, ry, () => {
    for (const s of [-1, 1]) {
      b.teil(kasten(0.1, h + 0.16, 0.1, 0.03), W.holzDunkel, s * (w / 2 + 0.13), (h + 0.16) / 2, 0.05);
      for (const yy of [0.25, 0.5, 0.75]) b.teil(kugel(0.028, 6, 4), W.gold, s * (w / 2 + 0.13), h * yy, 0.105, { metall: true });
    }
    b.teil(kasten(w + 0.5, 0.12, 0.12, 0.03), W.holzDunkel, 0, h + 0.2, 0.05);
    b.teil(giebel(w + 0.3, 0.2, 0.06), W.holzHell, 0, h + 0.26, 0.05);
    b.teil(kugel(0.04, 6, 4), W.gold, 0, h + 0.33, 0.09, { metall: true });
  });
}
function korb(b: Bausatz, x: number, y: number, z: number, inhalt: string, s = 1) {
  b.mit(x, y, z, 0, () => {
    b.teil(zylinder(0.13, 0.1, 0.14, 8), W.holzHell, 0, 0.07, 0);
    b.teil(zylinder(0.135, 0.135, 0.025, 8), W.holz, 0, 0.14, 0);
    for (let i = 0; i < 5; i++) b.teil(kugel(0.045, 6, 4), inhalt, Math.sin(i * 1.26) * 0.06, 0.16 + (i === 4 ? 0.04 : 0), Math.cos(i * 1.26) * 0.06 * (i === 4 ? 0 : 1));
  }, s);
}
function sack(b: Bausatz, x: number, y: number, z: number, s = 1, farbe = W.leinen) {
  b.teil(kugel(0.15 * s, 8, 6), farbe, x, y + 0.13 * s, z, { sy: 0.9 });
  b.teil(kegel(0.05 * s, 0.08 * s, 5), farbe, x, y + 0.29 * s, z);
}
function fellstapel(b: Bausatz, x: number, y: number, z: number, n = 3, ry = 0.2) {
  for (let i = 0; i < n; i++) b.teil(kasten(0.42 - i * 0.03, 0.05, 0.3 - i * 0.02, 0.02), i % 2 ? W.fellDunkel : W.fell, x, y + 0.025 + i * 0.05, z, { ry: ry + i * 0.25 });
}
/** Trinkhorn (Spitze nach oben geschwungen), Öffnung nach lokal +x */
function horn(b: Bausatz, x: number, y: number, z: number, ry: number, s = 1) {
  b.mit(x, y, z, ry, () => {
    b.teil(zylinder(0.06, 0.045, 0.14, 8), W.leinen, 0.02, 0, 0, { rz: -1.2 });
    b.teil(zylinder(0.045, 0.028, 0.14, 8), W.leinen, -0.1, 0.045, 0, { rz: -0.8 });
    b.teil(kegel(0.028, 0.14, 6), W.fellDunkel, -0.18, 0.14, 0, { rz: 0.35 });
    b.teil(zylinder(0.064, 0.064, 0.03, 8), W.gold, 0.085, -0.024, 0, { rz: -1.2, metall: true });
  }, s);
}
function axt(b: Bausatz, x: number, y: number, z: number, o: { rz?: number; ry?: number; s?: number } = {}) {
  const rz = o.rz ?? 0;
  b.mit(x, y, z, o.ry ?? 0, () => {
    b.teil(zylinder(0.016, 0.02, 0.55, 5), W.holzHell, -Math.sin(rz) * 0.275, Math.cos(rz) * 0.275, 0, { rz });
    b.teil(kasten(0.15, 0.13, 0.025, 0.01), W.eisenHell, -Math.sin(rz) * 0.47 + Math.cos(rz) * 0.07, Math.cos(rz) * 0.47 + Math.sin(rz) * 0.07, 0, { rz, metall: true });
  }, o.s ?? 1);
}
function speer(b: Bausatz, x: number, y: number, z: number, h = 1.5, rz = 0, _rx = 0) {
  b.teil(zylinder(0.014, 0.016, h, 5), W.holzHell, x - Math.sin(rz) * (h / 2), y + Math.cos(rz) * (h / 2), z, { rz });
  b.teil(kegel(0.03, 0.13, 4), W.eisenHell, x - Math.sin(rz) * (h + 0.05), y + Math.cos(rz) * (h + 0.05), z, { rz, metall: true });
}
function leiter(b: Bausatz, x: number, y: number, z: number, h: number, ry: number, neigung = 0.25) {
  b.mit(x, y, z, ry, () => {
    for (const s of [-1, 1]) b.teil(quader(0.035, h, 0.035), W.holzHell, s * 0.13, (h / 2) * Math.cos(neigung), (-h / 2) * Math.sin(neigung), { rx: -neigung });
    for (let i = 1; i < h / 0.22; i++) b.teil(quader(0.28, 0.03, 0.03), W.holzHell, 0, i * 0.22 * Math.cos(neigung), -i * 0.22 * Math.sin(neigung));
  });
}
/** Hackklotz mit Axt */
function hackklotz(b: Bausatz, x: number, y: number, z: number) {
  b.teil(zylinder(0.15, 0.17, 0.26, 8), W.holzHell, x, y + 0.13, z);
  b.teil(zylinder(0.13, 0.13, 0.01, 8), W.birke, x, y + 0.262, z, { keinSchatten: true });
  axt(b, x + 0.02, y + 0.22, z, { rz: -0.5, s: 0.9 });
}
/** Namensbrett auf zwei Pfosten, schräg an der Grundstücksecke (stört die Figuren nicht) */
function namensbrett(b: Bausatz, text: string, x = -1.95, z = 1.6, ry = 0.3, w = 0.95) {
  b.mit(x, BODEN, z, ry, () => {
    for (const s of [-1, 1]) b.teil(zylinder(0.03, 0.035, 0.62, 5), W.holzDunkel, s * (w / 2 - 0.08), 0.31, -0.02);
    schild(b, text, 0, 0.5, 0.02, 0, w, 0.24, { grund: W.holzHell, schrift: W.dunkel, rahmen: W.holzDunkel });
  });
}

/** Giebelzier: gekreuzte Windbretter, hochgeschwungener First, Drachenköpfe */
function dachZier(b: Bausatz, w: number, d: number, dachH: number, oben: number, u: number, koepfe: number) {
  const first = oben + dachH;
  const D = d / 2 + u;
  const L = Math.hypot(D, dachH);
  const a = Math.atan2(dachH, D);
  const e = 0.42;
  const tc = (L - e) / 2;
  for (const sx of [-1, 1]) for (const s of [-1, 1]) b.teil(kasten(0.07, 0.12, L + e, 0.02), W.holzDunkel, sx * (w / 2 + u + 0.03), first - tc * Math.sin(a) + 0.07, s * tc * Math.cos(a), { rx: s * a });
  const fy = first + 0.12;
  const ra = 0.3;
  const lx = w * 0.19 + u + 0.22;
  b.teil(kasten(w * 0.62, 0.1, 0.13, 0.03), W.holzDunkel, 0, fy, 0);
  for (const sx of [-1, 1]) {
    b.teil(kasten(lx, 0.1, 0.12, 0.03), W.holzDunkel, sx * (w * 0.3 + (Math.cos(ra) * lx) / 2 - 0.02), fy + (Math.sin(ra) * lx) / 2, 0, { rz: sx * ra });
    if (koepfe) drachenkopf(b, sx * (w * 0.3 + Math.cos(ra) * lx - 0.1), fy + Math.sin(ra) * lx - 0.1, 0, sx > 0 ? 0 : Math.PI, koepfe);
  }
}

interface LangOpt {
  w: number;
  d: number;
  /** Wandhöhe */
  h?: number;
  dachH?: number;
  x?: number;
  z?: number;
  y0?: number;
  /** Dachfarbe: W.gras = Grassoden, W.schindel, W.stroh */
  dach?: string;
  wandF?: string;
  /** Tür an der Traufseite vorn (x-Position), 'giebel' = in der Giebelwand +x, false = keine */
  tuer?: number | 'giebel' | false;
  tuerFarbe?: string;
  fensterVorn?: number[];
  fensterHinten?: number[];
  laden?: string | null;
  /** Größe der Drachenköpfe am First (0 = keine) */
  koepfe?: number;
  sockel?: boolean;
  /** x-Position des Rauchfangs, false = keiner */
  rauch?: number | false;
  ueberstand?: number;
  /** Schilde an der Vorderwand: x-Positionen */
  schilde?: number[];
}
/**
 * Langhaus: Bohlenwände auf Feldsteinen, steiles Dach bis tief herunter (First entlang x), gekreuzte Windbretter an den
 * Giebeln, First an den Enden hochgeschwungen mit Drachenköpfen.
 */
function langhaus(b: Bausatz, o: LangOpt) {
  const { w, d } = o;
  const h = o.h ?? 1.1;
  const dachH = o.dachH ?? Math.min(1.6, d * 0.72);
  const y0 = o.y0 ?? BODEN;
  const dach = o.dach ?? W.gras;
  const wf = o.wandF ?? W.holz;
  const u = o.ueberstand ?? 0.26;
  const oben = y0 + h;
  const first = oben + dachH;
  let rauch = V(0, first + 0.4, 0);
  b.mit(o.x ?? 0, 0, o.z ?? 0, 0, () => {
    wand(b, w, h, d, wf, { ...(o.sockel === false ? {} : { sockel: W.stein }), y0, r: 0.03 });
    if (o.sockel !== false)
      for (let i = 0; i < Math.round(w / 0.45); i++) b.teil(kasten(0.2, 0.13, 0.1, 0.04), i % 2 ? W.steinHell : W.steinDunkel, -w / 2 + 0.22 + i * 0.45, y0 + 0.09, d / 2 + 0.035);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(kasten(0.13, h + 0.02, 0.13, 0.03), W.holzDunkel, (sx * w) / 2, y0 + h / 2, (sz * d) / 2);
    b.teil(kasten(w + 0.1, 0.09, d + 0.1, 0.02), W.holzDunkel, 0, oben - 0.04, 0);
    bretter(b, w, h, y0, d / 2, 0);
    bretter(b, w, h, y0, -d / 2, Math.PI);
    bretter(b, d, h, y0, 0, Math.PI / 2, { x: w / 2 });
    bretter(b, d, h, y0, 0, -Math.PI / 2, { x: -w / 2 });
    satteldach(b, w, d, dachH, oben, dach, { giebel: dunkler(wf, 0.03), ueberstand: u, dick: dach === W.gras ? 0.14 : dach === W.stroh ? 0.12 : 0.08, first: W.holzDunkel });
    // Traufbalken, Giebelbretter
    for (const s of [-1, 1]) b.teil(kasten(w + 2 * u + 0.06, 0.07, 0.08, 0.02), W.holzDunkel, 0, oben + 0.0, s * (d / 2 + u + 0.02));
    for (const sx of [-1, 1]) for (const k of [-1, 0, 1]) b.teil(quader(0.02, dachH * (1 - Math.abs(k) * 0.5) - 0.12, 0.022), W.holzDunkel, sx * (w / 2 + 0.006), oben + (dachH * (1 - Math.abs(k) * 0.5)) / 2 - 0.02, k * d * 0.24, { keinSchatten: true });
    // gekreuzte Windbretter
    const D = d / 2 + u;
    const L = Math.hypot(D, dachH);
    const a = Math.atan2(dachH, D);
    const e = 0.42;
    const tc = (L - e) / 2;
    for (const sx of [-1, 1]) for (const s of [-1, 1]) b.teil(kasten(0.07, 0.12, L + e, 0.02), W.holzDunkel, sx * (w / 2 + u + 0.03), first - tc * Math.sin(a) + 0.07, s * tc * Math.cos(a), { rx: s * a });
    // geschwungener First mit Drachenköpfen
    const fy = first + 0.12;
    const ra = 0.3;
    const lx = w * 0.19 + u + 0.22;
    b.teil(kasten(w * 0.62, 0.1, 0.13, 0.03), W.holzDunkel, 0, fy, 0);
    for (const sx of [-1, 1]) {
      b.teil(kasten(lx, 0.1, 0.12, 0.03), W.holzDunkel, sx * (w * 0.3 + (Math.cos(ra) * lx) / 2 - 0.02), fy + (Math.sin(ra) * lx) / 2, 0, { rz: sx * ra });
      if (o.koepfe) drachenkopf(b, sx * (w * 0.3 + Math.cos(ra) * lx - 0.1), fy + Math.sin(ra) * lx - 0.1, 0, sx > 0 ? 0 : Math.PI, o.koepfe);
    }
    const th = Math.min(0.86, h - 0.14);
    if (typeof o.tuer === 'number') portal(b, o.tuer, d / 2, 0, o.tuerFarbe, y0, th < 0.8 ? 0.4 : 0.5, th);
    else if (o.tuer === 'giebel') portal(b, w / 2, 0, Math.PI / 2, o.tuerFarbe, y0, th < 0.8 ? 0.4 : 0.5, th);
    const laden = o.laden === undefined ? W.rot : o.laden;
    for (const fx of o.fensterVorn ?? []) luke(b, fx, y0 + h * 0.58, d / 2, 0, laden);
    for (const fx of o.fensterHinten ?? [-w * 0.28, w * 0.28]) luke(b, fx, y0 + h * 0.58, -d / 2, Math.PI, laden);
    for (const sx of [-1, 1]) fenster(b, sx * (w / 2 + 0.005), oben + dachH * 0.32, 0, (sx * Math.PI) / 2, { w: 0.22, h: 0.26, rahmen: W.holzDunkel, kreuz: true });
    (o.schilde ?? []).forEach((sx, i) => rundschild(b, sx, y0 + h * 0.62, d / 2 + 0.01, 0, i + Math.round(w * 3)));
    if (o.rauch !== false) rauch = rauchfang(b, o.rauch ?? -w * 0.22, first + 0.1, 0);
  });
  return { hoehe: first + (o.koepfe ? 0.75 * o.koepfe + 0.35 : 0.4), first, rauch: rauch.add(V(o.x ?? 0, 0, o.z ?? 0)) };
}

// ---- Gebäude --------------------------------------------------------------------------------------------

/** Rathaus = Halle des Jarls: das größte Langhaus, Vorhalle mit geschnitzten Säulen, Banner, Feuerschalen */
const rathaus: Bauer = (b, _g, rnd) => {
  platz(b);
  bohlenweg(b, 1.35, 0, 0.95);
  hof(b, rnd, 6);
  const hz = -0.55;
  const l = langhaus(b, { w: 3.7, d: 2.0, h: 1.3, dachH: 1.8, z: hz, dach: W.schindel, tuer: false, fensterVorn: [-1.05, 1.05], fensterHinten: [-1.2, 0, 1.2], koepfe: 1.5, rauch: -1.0, schilde: [-1.58, 1.58], ueberstand: 0.22 });
  for (const gx of [-0.55, 0, 0.55]) b.teil(kugel(0.055, 8, 6), W.gold, gx, l.first + 0.2, hz, { metall: true });
  // Vorhalle: vier geschnitzte Säulen, Giebeldach zur Straße, Drachenkopf
  b.teil(kasten(1.55, 0.08, 1.0, 0.02), W.holzGrau, 0, BODEN + 0.04, 0.92);
  for (const sx of [-1, 1])
    for (const pz of [0.6, 1.25]) {
      b.teil(zylinder(0.07, 0.085, 1.42, 8), W.holzHell, sx * 0.62, BODEN + 0.71, pz);
      for (const yy of [0.25, 0.72, 1.2]) b.teil(zylinder(0.092, 0.092, 0.05, 8), W.gold, sx * 0.62, BODEN + yy, pz, { metall: true });
    }
  b.mit(0, 0, 0.92, Math.PI / 2, () => satteldach(b, 0.95, 1.4, 0.85, BODEN + 1.42, W.schindel, { ueberstand: 0.14, first: W.holzDunkel }));
  b.teil(giebel(1.4, 0.85, 0.06), W.holz, 0, BODEN + 1.42, 1.3);
  b.teil(kasten(1.6, 0.11, 0.11, 0.03), W.holzDunkel, 0, BODEN + 1.42, 1.32);
  b.teil(zylinder(0.16, 0.16, 0.03, 12), W.gold, 0, BODEN + 1.74, 1.34, { rx: Math.PI / 2, metall: true });
  for (let i = 0; i < 8; i++) b.teil(quader(0.03, 0.1, 0.012), W.gold, Math.sin((i * TAU) / 8) * 0.23, BODEN + 1.74 + Math.cos((i * TAU) / 8) * 0.23, 1.345, { rz: -(i * TAU) / 8, metall: true });
  drachenkopf(b, 0, BODEN + 2.27, 1.42, -Math.PI / 2, 1.15);
  portal(b, 0, hz + 1.0, 0, W.rot, BODEN, 0.62, 0.95);
  // Banner des Jarls, Feuerschalen, Runenstein, Waffenständer
  bannerMast(b, -1.95, BODEN, 1.3, 2.6, W.rot);
  bannerMast(b, 1.8, BODEN, 1.3, 2.6, W.rot, { ry: Math.PI });
  feuerschale(b, -1.0, BODEN, 1.58);
  feuerschale(b, 1.0, BODEN, 1.58);
  runenstein(b, -1.42, BODEN, 0.95, { ry: 0.25, s: 0.95 });
  b.mit(1.45, BODEN, 0.9, -0.12, () => {
    for (const s of [-1, 1]) b.teil(quader(0.05, 0.85, 0.05), W.holzDunkel, s * 0.3, 0.42, 0);
    b.teil(quader(0.7, 0.05, 0.05), W.holzDunkel, 0, 0.8, 0);
    for (const [sx, rz] of [[-0.18, 0.06], [0, -0.04], [0.18, 0.05]] as const) speer(b, sx, 0, 0.07, 1.45, rz);
    rundschild(b, 0, 0.3, 0.1, 0, 4, 0.2);
  });
  rabe(b, 0.75, l.first + 0.18, hz, 0.6);
  kleintier(b, -1.45, 1.68, 'hund', W.fell, { y0: BODEN, ry: -0.5, s: 1.15 });
  return { rauch: [l.rauch], hoehe: l.hoehe, anker: { fahne: [2.15, BODEN, 2.05] } };
};

/** Uni = Skaldenhalle: Sodendach-Halle, davor der Lehrkreis ums Feuer, Runentafel, Hochsitz und Leier */
const uni: Bauer = (b, _g, rnd) => {
  platz(b);
  const hz = -1.0;
  bohlenweg(b, 0.2, -0.95, 0.6);
  const l = langhaus(b, { w: 3.3, d: 1.7, h: 1.2, dachH: 1.55, z: hz, dach: W.gras, tuer: -0.95, fensterVorn: [0.1, 1.05], fensterHinten: [-1.0, 0, 1.0], koepfe: 1.25, rauch: 1.0, laden: W.blau, ueberstand: 0.22 });
  schild(b, 'SKALDENHALLE', 0.55, BODEN + 1.2 + 0.2, hz + 0.85 + 0.25, 0, 1.35, 0.24, { grund: W.leinen, schrift: W.dunkel, rahmen: W.holzDunkel });
  // Lehrkreis: Feuer, Klötze im Halbkreis, Hochsitz des Skalden
  const kx = 0.5;
  const kz = 1.0;
  for (let i = 0; i < 10; i++) b.teil(kasten(0.14, 0.07, 0.11, 0.03), i % 2 ? W.stein : W.steinDunkel, kx + Math.cos((i * TAU) / 10) * 0.24, BODEN + 0.03, kz + Math.sin((i * TAU) / 10) * 0.24, { ry: -(i * TAU) / 10 });
  flamme(b, kx, BODEN + 0.03, kz, { s: 1.25, licht: 2 });
  for (let i = 0; i < 6; i++) {
    const a = -0.35 + i * 0.75;
    if (Math.abs(a - Math.PI * 1.5) < 0.5 || (a > 4.2 && a < 5.2)) continue;
    b.teil(zylinder(0.13, 0.145, 0.2, 8), W.holzHell, kx + Math.cos(a) * 0.78, BODEN + 0.1, kz + Math.sin(a) * 0.72);
    b.teil(zylinder(0.105, 0.105, 0.01, 8), W.birke, kx + Math.cos(a) * 0.78, BODEN + 0.203, kz + Math.sin(a) * 0.72, { keinSchatten: true });
  }
  b.mit(kx, BODEN, 0.18, 0, () => {
    b.teil(kasten(0.46, 0.3, 0.36, 0.03), W.holz, 0, 0.15, 0);
    b.teil(kasten(0.46, 0.75, 0.07, 0.03), W.holzDunkel, 0, 0.62, -0.16);
    b.teil(kasten(0.4, 0.04, 0.3, 0.02), W.fell, 0, 0.32, 0.02);
    for (const s of [-1, 1]) drachenkopf(b, s * 0.21, 0.9, -0.16, s > 0 ? 0 : Math.PI, 0.42);
    runenzeile(b, -0.14, 0.72, -0.12, 4, 0.095, W.ocker);
  });
  // Runentafel zum Lernen, ein Rabe hört zu
  b.mit(1.78, BODEN, 0.5, -0.6, () => {
    for (const s of [-1, 1]) b.teil(quader(0.06, 1.15, 0.06), W.holzDunkel, s * 0.42, 0.57, -0.02);
    b.teil(kasten(0.9, 0.62, 0.05, 0.02), W.holzHell, 0, 0.8, 0);
    b.teil(kasten(0.98, 0.07, 0.09, 0.02), W.holzDunkel, 0, 1.14, 0);
    for (let r = 0; r < 3; r++) runenzeile(b, -0.33, 0.98 - r * 0.18, 0.03, 6, 0.13, W.rot, false, 1.05, r * 2);
    rabe(b, 0.2, 1.175, 0, 0.4);
  });
  // geschnitzter Pfahl mit Leier
  b.mit(-1.85, BODEN, 0.85, 0, () => {
    b.teil(zylinder(0.07, 0.09, 1.55, 8), W.holz, 0, 0.77, 0);
    for (const yy of [0.3, 0.75, 1.2]) b.teil(zylinder(0.095, 0.095, 0.05, 8), W.ocker, 0, yy, 0);
    for (const yy of [0.5, 0.97]) for (const q of [-1, 1]) b.teil(kugel(0.022, 5, 4), W.leinen, q * 0.035, yy, 0.075);
    b.teil(quader(0.5, 0.05, 0.05), W.holzDunkel, 0.2, 1.5, 0);
    pendelnd(b, 0.36, 1.48, 0, (u) => {
      u.teil(zylinder(0.006, 0.006, 0.12, 3), W.holzDunkel, 0, -0.06, 0);
      u.teil(torus(0.12, 0.024), W.holzHell, 0, -0.42, 0);
      for (const q of [-1, 1]) u.teil(quader(0.03, 0.22, 0.03), W.holzHell, q * 0.115, -0.26, 0);
      u.teil(quader(0.28, 0.03, 0.035), W.holzHell, 0, -0.15, 0);
      for (let i = 0; i < 4; i++) u.teil(quader(0.008, 0.3, 0.008), W.gold, -0.06 + i * 0.04, -0.3, 0.012, { metall: true });
    }, { winkel: 0.12, tempo: 1.1 });
  });
  bannerMast(b, 2.05, BODEN, 1.5, 2.2, W.blau, { ry: Math.PI });
  korb(b, 1.2, BODEN, 0.15, W.leinen);
  hof(b, rnd, 4);
  return { rauch: [l.rauch], hoehe: l.hoehe };
};

/** Bibliothek = Runenhaus: gestaffelte Stabbau-Dächer, glimmende Runensteine, Regal voller Rindenrollen */
const bibliothek: Bauer = (b, _g, rnd) => {
  platz(b);
  const hx = -0.45;
  const hz = -0.65;
  bohlenweg(b, 0.6, hx - 0.1, 0.6);
  langhaus(b, { w: 2.7, d: 2.0, h: 1.05, dachH: 0.85, x: hx, z: hz, dach: W.schindel, wandF: W.teer, tuer: -0.1, fensterVorn: [-0.95, 0.8], fensterHinten: [-0.8, 0.8], koepfe: 0, rauch: false, laden: W.ocker, ueberstand: 0.2 });
  const o = langhaus(b, { w: 1.5, d: 1.1, h: 0.75, dachH: 1.0, x: hx, z: hz, y0: BODEN + 1.5, sockel: false, dach: W.schindel, wandF: W.teer, tuer: false, fensterVorn: [-0.4, 0.4], fensterHinten: [0], koepfe: 1.0, rauch: false, laden: null, ueberstand: 0.2 });
  // Dachreiter mit Spitzhelm
  b.teil(kasten(0.42, 0.45, 0.42, 0.03), W.teer, hx, o.first + 0.2, hz);
  b.teil(pyramide(0.66, 0.95), W.schindel, hx, o.first + 0.42 + 0.475, hz, { name: 'dach', flach: true });
  b.teil(kugel(0.05, 8, 6), W.gold, hx, o.first + 1.4, hz, { metall: true });
  schild(b, 'RUNENHAUS', hx - 0.1, BODEN + 1.05 + 0.2, hz + 1.0 + 0.23, 0, 1.15, 0.24, { grund: W.steinHell, schrift: W.dunkel, rahmen: W.holzDunkel });
  kreisend(b, hx, o.first + 0.9, hz, 1.0, (u) => rabeFlug(u, 1.25), { tempo: 0.7, hub: 0.12 });
  // glimmende Runensteine im Halbkreis, darüber schweben Runenkiesel
  runenstein(b, 1.55, BODEN, 0.5, { glimmt: true, ry: -0.4, s: 1.15, stein: W.steinDunkel });
  runenstein(b, 2.0, BODEN, -0.5, { glimmt: true, ry: -0.9, s: 0.95, stein: W.steinDunkel });
  runenstein(b, 1.3, BODEN, 1.45, { glimmt: true, ry: -0.15, s: 0.85, stein: W.steinDunkel });
  b.teil(kasten(0.62, 0.14, 0.46, 0.05), W.stein, 0.55, BODEN + 0.3, 1.25);
  for (const s of [-1, 1]) b.teil(kasten(0.16, 0.24, 0.3, 0.05), W.steinDunkel, 0.55 + s * 0.2, BODEN + 0.12, 1.25);
  b.teil(kasten(0.2, 0.025, 0.26, 0.008), W.holzHell, 0.44, BODEN + 0.385, 1.25, { ry: 0.1 });
  b.teil(kasten(0.2, 0.025, 0.26, 0.008), W.holzHell, 0.66, BODEN + 0.385, 1.25, { ry: -0.1 });
  for (let i = 0; i < 3; i++) b.teil(quader(0.14, 0.004, 0.012), W.dunkel, 0.44, BODEN + 0.4, 1.17 + i * 0.07, { ry: 0.1, keinSchatten: true });
  [[0.38, 0.95, 1.2, 1], [0.72, 1.15, 1.3, 3]].forEach(([px, py, pz, nr]) =>
    wippend(b, px!, BODEN + py!, pz!, (u) => {
      u.teil(kasten(0.15, 0.19, 0.05, 0.035), W.steinDunkel, 0, 0, 0);
      for (const q of [-1, 1]) rune(u, 0, 0, q * 0.03, nr!, W.rune, true, 1.0);
    }, { hub: 0.06, tempo: 0.9 + nr! * 0.1, dreh: 0.5 }),
  );
  // Regal mit Rindenrollen und Runentafeln unter einem Sodendächlein
  b.mit(-1.75, BODEN, 1.1, 0.5, () => {
    for (const s of [-1, 1]) b.teil(kasten(0.06, 1.1, 0.3, 0.015), W.holzDunkel, s * 0.38, 0.55, 0);
    for (const yy of [0.12, 0.45, 0.78]) b.teil(kasten(0.76, 0.04, 0.3, 0.01), W.holz, 0, yy, 0);
    b.teil(kasten(0.76, 1.0, 0.03, 0.01), W.holz, 0, 0.55, -0.14);
    for (let i = 0; i < 5; i++) {
      b.teil(zylinder(0.045, 0.045, 0.26, 6), W.leinen, -0.26 + i * 0.13, 0.52 + (i % 2) * 0.085, 0.01, { rx: Math.PI / 2 });
      b.teil(zylinder(0.048, 0.048, 0.04, 6), W.rot, -0.26 + i * 0.13, 0.52 + (i % 2) * 0.085, 0.06, { rx: Math.PI / 2 });
    }
    for (let i = 0; i < 4; i++) b.teil(kasten(0.07, 0.24, 0.2, 0.01), i % 2 ? W.holzHell : W.steinHell, -0.24 + i * 0.09, 0.92, 0, { rz: i === 3 ? 0.25 : 0 });
    for (let i = 0; i < 3; i++) b.teil(kasten(0.26, 0.05, 0.2, 0.01), i % 2 ? W.steinHell : W.holzHell, 0.14, 0.165 + i * 0.05, 0, { ry: i * 0.2 });
    b.teil(kasten(0.95, 0.07, 0.48, 0.02), W.gras, 0, 1.16, 0.03, { rx: 0.18 });
  });
  // Laterne am Pfahl neben dem Weg
  b.teil(zylinder(0.035, 0.045, 1.35, 6), W.holzDunkel, -1.15, BODEN + 0.67, 1.5);
  b.teil(quader(0.4, 0.04, 0.04), W.holzDunkel, -1.0, BODEN + 1.3, 1.5);
  pendelnd(b, -0.85, BODEN + 1.28, 1.5, (u) => {
    u.teil(zylinder(0.006, 0.006, 0.14, 3), W.eisen, 0, -0.07, 0);
    u.teil(kasten(0.13, 0.17, 0.13, 0.02), W.ocker, 0, -0.23, 0, { leuchten: W.glut });
    for (const yy of [-0.14, -0.32]) u.teil(kasten(0.16, 0.025, 0.16, 0.008), W.eisen, 0, yy, 0);
    u.licht(0, -0.23, 0, 1.6);
  }, { winkel: 0.14, tempo: 1.3 });
  hof(b, rnd, 4);
  return { rauch: [V(hx + 0.9, BODEN + 2.1, hz - 0.5)], hoehe: o.first + 1.6 };
};

/** Post = Rabenschlag: Botenhaus und ein Rabenturm auf Stelzen; Raben kreisen, die Rollen warten auf dem Tisch */
const post: Bauer = (b, _g, rnd) => {
  platz(b);
  const hx = -0.7;
  const hz = -0.6;
  bohlenweg(b, 0.45, hx - 0.3, 0.6);
  const l = langhaus(b, { w: 2.5, d: 1.7, h: 1.2, dachH: 1.35, x: hx, z: hz, dach: W.gras, tuer: -0.3, fensterVorn: [0.65], koepfe: 1.0, rauch: -0.75, laden: W.rot, schilde: [-0.98], ueberstand: 0.22 });
  schild(b, 'RABENPOST', hx + 0.25, BODEN + 1.2 + 0.2, hz + 0.85 + 0.25, 0, 1.15, 0.24, { grund: W.leinen, schrift: W.dunkel, rahmen: W.holzDunkel });
  rabe(b, hx + 0.6, BODEN + 1.53, hz + 1.1, 0.3);
  // Rabenturm
  const tx = 1.45;
  const tz = -0.55;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(zylinder(0.05, 0.065, 2.42, 6), W.holzDunkel, tx + sx * 0.37, BODEN + 1.2, tz + sz * 0.37, { rz: sx * 0.05, rx: -sz * 0.05 });
  for (const sz of [-1, 1]) b.teil(quader(1.05, 0.045, 0.045), W.holz, tx, BODEN + 1.0, tz + sz * 0.39, { rz: sz * 0.55 });
  for (const sx of [-1, 1]) b.teil(quader(0.045, 0.045, 1.05), W.holz, tx + sx * 0.39, BODEN + 1.5, tz, { rx: sx * 0.55 });
  b.teil(kasten(1.2, 0.08, 1.2, 0.02), W.holz, tx, BODEN + 2.42, tz);
  wand(b, 0.86, 0.85, 0.86, W.holzHell, { x: tx, z: tz, y0: BODEN + 2.46, r: 0.03 });
  bretter(b, 0.86, 0.85, BODEN + 2.46, tz + 0.43, 0, { x: tx });
  bretter(b, 0.86, 0.85, BODEN + 2.46, tz, -Math.PI / 2, { x: tx - 0.43 });
  for (const ry of [0, -Math.PI / 2])
    b.mit(tx, BODEN + 2.46, tz, ry, () => {
      for (const [dx, dy] of [[-0.2, 0.26], [0.2, 0.26], [0, 0.6]] as const) {
        b.teil(zylinder(0.085, 0.085, 0.03, 10), W.dunkel, dx, dy, 0.425, { rx: Math.PI / 2 });
        b.teil(zylinder(0.013, 0.013, 0.24, 4), W.holzDunkel, dx, dy - 0.11, 0.53, { rx: Math.PI / 2 });
      }
    });
  b.teil(pyramide(1.35, 1.0), W.schindel, tx, BODEN + 3.31 + 0.5, tz, { name: 'dach', flach: true });
  b.teil(kugel(0.05, 6, 5), W.gold, tx, BODEN + 4.35, tz, { metall: true });
  leiter(b, tx - 0.3, BODEN, tz + 1.15, 2.55, 0, 0.22);
  rabe(b, tx + 0.42, BODEN + 2.46, tz + 0.5, 0.8);
  kreisend(b, tx, BODEN + 4.45, tz, 1.05, (u) => rabeFlug(u, 1.3), { tempo: 0.85, hub: 0.15 });
  kreisend(b, tx - 0.3, BODEN + 3.75, tz + 0.2, 1.7, (u) => rabeFlug(u, 1.15), { tempo: -0.55, hub: 0.1 });
  // Botentisch mit gesiegelten Rollen, Botenhorn am Pfahl
  b.mit(0.45, BODEN, 1.3, 0.12, () => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(quader(0.05, 0.42, 0.05), W.holzDunkel, sx * 0.34, 0.21, sz * 0.16);
    b.teil(kasten(0.85, 0.05, 0.46, 0.012), W.holzHell, 0, 0.44, 0);
    for (let i = 0; i < 4; i++) {
      b.teil(zylinder(0.035, 0.035, 0.26, 6), W.leinen, -0.26 + i * 0.1, 0.5 + (i === 2 ? 0.06 : 0), -0.05 + (i % 2) * 0.03, { rx: Math.PI / 2, ry: i * 0.2 });
      b.teil(zylinder(0.038, 0.038, 0.04, 6), W.rot, -0.26 + i * 0.1, 0.5 + (i === 2 ? 0.06 : 0), -0.05 + (i % 2) * 0.03, { rx: Math.PI / 2 });
    }
    b.teil(kasten(0.22, 0.16, 0.1, 0.04), W.fellDunkel, 0.26, 0.55, 0.02);
    b.teil(quader(0.1, 0.05, 0.012), W.gold, 0.26, 0.56, 0.075, { metall: true });
  });
  b.teil(zylinder(0.035, 0.045, 1.3, 6), W.holzDunkel, -0.15, BODEN + 0.65, 1.55);
  b.teil(quader(0.36, 0.04, 0.04), W.holzDunkel, -0.02, BODEN + 1.25, 1.55);
  pendelnd(b, 0.12, BODEN + 1.23, 1.55, (u) => {
    u.teil(zylinder(0.006, 0.006, 0.16, 3), W.leinen, 0, -0.08, 0);
    horn(u, 0.05, -0.26, 0, 0, 1.5);
  }, { winkel: 0.16, tempo: 1.2 });
  // Botenpony an der Tränke
  b.mit(0, BODEN, 0, 0, () => tier(b, 1.72, 1.45, 'pferd', W.fell, { ry: Math.PI / 2 + 2.6, sattel: W.rot, s: 0.82, maehne: W.fellDunkel }));
  b.teil(kasten(0.6, 0.18, 0.24, 0.03), W.holz, 1.3, BODEN + 0.09, 0.95, { ry: 0.3 });
  b.teil(quader(0.5, 0.02, 0.16), W.wasser, 1.3, BODEN + 0.18, 0.95, { ry: 0.3, glanz: true });
  feuerschale(b, -2.05, BODEN, 1.35, { s: 0.9 });
  korb(b, -1.75, BODEN, 0.75, W.leinen);
  hof(b, rnd, 4);
  return { rauch: [l.rauch], hoehe: 4.7 };
};

/** Marktstand mit gestreiftem Wolltuch */
function stand(b: Bausatz, x: number, z: number, ry: number, f1: string, ware: (b: Bausatz) => void) {
  b.mit(x, BODEN, z, ry, () => {
    for (const [sx, sz] of [[-0.52, -0.3], [0.52, -0.3], [-0.52, 0.32], [0.52, 0.32]] as const) b.teil(zylinder(0.03, 0.035, sz < 0 ? 1.38 : 1.12, 5), W.holzDunkel, sx, (sz < 0 ? 1.38 : 1.12) / 2, sz);
    b.teil(kasten(1.1, 0.06, 0.66, 0.01), W.holzHell, 0, 0.5, 0);
    b.teil(quader(1.0, 0.28, 0.03), W.holz, 0, 0.34, 0.3);
    for (let i = 0; i < 6; i++) b.teil(kasten(0.2, 0.04, 0.84, 0.01), i % 2 ? f1 : W.leinen, -0.5 + i * 0.2, 1.26, 0.02, { rx: 0.3, name: i % 2 ? 'dach' : 'dach2' });
    ware(b);
  });
}

/** Marktplatz = Thingplatz: Brunnen in der Mitte, Thingstein mit Steinkreis, Stände für Fisch, Felle und Bernstein */
const marktplatz: Bauer = (b, _g, rnd) => {
  grundplatte(b, { rand: W.erde, flaeche: '#a39478', kante: W.steinDunkel });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU;
    b.teil(kasten(0.28, 0.03, 0.2, 0.02), i % 2 ? W.stein : W.steinHell, Math.cos(a) * 0.86, BODEN + 0.012, 0.1 + Math.sin(a) * 0.86, { ry: -a + Math.PI / 2, keinSchatten: true });
  }
  for (let i = 0; i < 18; i++) b.teil(kasten(0.18 + rnd() * 0.14, 0.025, 0.15 + rnd() * 0.1, 0.012), i % 3 ? W.stein : W.steinDunkel, (rnd() - 0.5) * 4.0, BODEN + 0.01, (rnd() - 0.5) * 4.0, { ry: rnd() * 3, keinSchatten: true });
  // Ziehbrunnen mit Sodendach und Drachenpfosten
  b.mit(0, BODEN, 0.1, 0, () => {
    b.teil(zylinder(0.46, 0.52, 0.4, 10), W.stein, 0, 0.2, 0, { flach: true });
    for (let i = 0; i < 9; i++) b.teil(kasten(0.22, 0.1, 0.17, 0.04), i % 2 ? W.steinHell : W.steinDunkel, Math.cos((i * TAU) / 9) * 0.45, 0.43, Math.sin((i * TAU) / 9) * 0.45, { ry: -(i * TAU) / 9 + Math.PI / 2 });
    b.teil(zylinder(0.37, 0.37, 0.02, 12), W.wasser, 0, 0.37, 0, { glanz: true });
    for (const s of [-1, 1]) {
      b.teil(kasten(0.09, 1.3, 0.09, 0.02), W.holzDunkel, s * 0.52, 0.85, 0);
      drachenkopf(b, s * 0.52, 1.62, 0, s > 0 ? 0 : Math.PI, 0.5);
    }
    b.teil(zylinder(0.045, 0.045, 1.1, 6), W.holz, 0, 1.2, 0, { rz: Math.PI / 2 });
    b.teil(quader(0.03, 0.22, 0.03), W.eisen, 0.6, 1.1, 0);
    for (const s of [-1, 1]) b.teil(kasten(1.35, 0.09, 0.5, 0.02), s < 0 ? W.gras : W.grasDunkel, 0, 1.6, s * 0.2, { rx: s * 0.55, name: s < 0 ? 'dach' : 'dach2' });
    b.teil(quader(1.4, 0.06, 0.06), W.holzDunkel, 0, 1.76, 0);
    pendelnd(b, 0.05, 1.2, 0, (u) => {
      u.teil(zylinder(0.008, 0.008, 0.5, 4), W.leinen, 0, -0.25, 0);
      u.teil(zylinder(0.08, 0.065, 0.14, 8), W.holzHell, 0, -0.56, 0);
      u.teil(zylinder(0.084, 0.084, 0.025, 8), W.eisen, 0, -0.52, 0);
    }, { winkel: 0.09, tempo: 1.2, achse: 'x' });
  });
  // Thingstein: flacher Fels mit Stufe, Steinkreis, Stab des Gesetzessprechers
  b.mit(1.4, BODEN, -1.3, 0.3, () => {
    b.teil(ikosaeder(0.55, 0), W.steinDunkel, 0, 0.16, 0, { flach: true, sy: 0.55, sx: 1.25 });
    b.teil(kasten(0.85, 0.1, 0.62, 0.04), W.stein, 0, 0.42, 0);
    b.teil(kasten(0.4, 0.14, 0.3, 0.05), W.steinHell, 0.45, 0.07, 0.45);
    for (let i = 0; i < 6; i++) {
      const a = 2.0 + i * 0.62;
      b.teil(kasten(0.17, 0.36 + (i % 3) * 0.13, 0.13, 0.05), i % 2 ? W.stein : W.steinHell, Math.cos(a) * 0.88, 0.18 + (i % 3) * 0.065, Math.sin(a) * 0.82, { ry: -a, rz: (i % 2 ? 1 : -1) * 0.06 });
    }
    b.teil(zylinder(0.02, 0.026, 1.25, 5), W.holzDunkel, -0.22, 1.08, -0.1);
    b.teil(torus(0.07, 0.016), W.gold, -0.22, 1.76, -0.1, { metall: true });
    runenzeile(b, -0.3, 0.42, 0.315, 6, 0.11, W.rot, false, 0.75);
  });
  runenstein(b, 2.02, BODEN, -0.15, { ry: -1.0, s: 0.95 });
  // Stände
  stand(b, -1.2, -1.25, 0, W.blau, (s) => {
    for (let i = 0; i < 6; i++) {
      s.teil(kasten(0.22, 0.045, 0.075, 0.02), i % 2 ? W.fisch : W.eisenHell, -0.36 + (i % 3) * 0.26, 0.555, -0.1 + Math.floor(i / 3) * 0.2, { ry: 0.3 });
      s.teil(kegel(0.04, 0.07, 4), i % 2 ? W.fisch : W.eisenHell, -0.47 + (i % 3) * 0.26, 0.555, -0.065 + Math.floor(i / 3) * 0.2, { rz: Math.PI / 2, ry: 0.3, sz: 0.3 });
    }
    korb(s, 0.38, 0.53, 0.05, W.fisch, 0.9);
    wehend(s, 0, 1.1, 0.33, (u) => {
      u.teil(quader(1.0, 0.025, 0.025), W.holzDunkel, 0, 0, 0);
      for (let i = 0; i < 4; i++) u.teil(kasten(0.07, 0.24, 0.025, 0.02), W.fisch, -0.33 + i * 0.22, -0.14, 0);
    }, { staerke: 0.09, tempo: 1.4 });
  });
  stand(b, -1.5, 0.8, Math.PI / 2, W.rot, (s) => {
    fellstapel(s, -0.25, 0.53, 0, 3, 0.1);
    for (let i = 0; i < 7; i++) s.teil(ikosaeder(0.045 + (i % 3) * 0.012, 0), W.bernstein, 0.2 + (i % 3) * 0.09, 0.57 + (i === 6 ? 0.06 : 0), -0.1 + Math.floor(i / 3) * 0.1, { glanz: true, flach: true });
    s.teil(kasten(0.3, 0.02, 0.24, 0.008), W.blau, 0.28, 0.535, -0.02);
    s.teil(kasten(0.28, 0.5, 0.03, 0.08), W.fell, -0.3, 0.95, -0.3);
    s.teil(kasten(0.26, 0.46, 0.03, 0.08), W.fellDunkel, 0.1, 0.97, -0.3);
  });
  // Töpferdecke
  b.mit(1.35, BODEN, 0.8, -0.25, () => {
    b.teil(kasten(0.95, 0.02, 0.7, 0.008), W.rot, 0, 0.01, 0);
    for (const q of [-1, 1]) b.teil(quader(0.95, 0.022, 0.05), W.ocker, 0, 0.012, q * 0.27, { keinSchatten: true });
    [[-0.3, -0.12, 0.09], [-0.08, 0.1, 0.07], [0.15, -0.1, 0.1], [0.33, 0.12, 0.06], [-0.32, 0.18, 0.05]].forEach(([px, pz, r], i) => {
      b.teil(kugel(r!, 8, 6), i % 2 ? '#b5653a' : W.fellDunkel, px!, 0.02 + r! * 0.9, pz!, { sy: 1.1 });
      b.teil(zylinder(r! * 0.6, r! * 0.5, r! * 0.6, 8), i % 2 ? '#b5653a' : W.fellDunkel, px!, 0.02 + r! * 2.0, pz!);
    });
  });
  // Wimpelleine über den Platz
  for (const s of [-1, 1]) b.teil(zylinder(0.03, 0.045, 2.0, 6), W.holzDunkel, s * 2.08, BODEN + 1.0, -2.05);
  b.teil(quader(4.16, 0.015, 0.015), W.leinen, 0, BODEN + 1.95, -2.05, { keinSchatten: true });
  wehend(b, 0, BODEN + 1.95, -2.05, (u) => {
    for (let i = 0; i < 11; i++) u.teil(giebel(0.24, 0.3, 0.012), [W.rot, W.ocker, W.blau][i % 3]!, -1.8 + i * 0.36, 0, 0, { rz: Math.PI });
  }, { staerke: 0.2, tempo: 1.6 });
  feuerschale(b, -2.08, BODEN, 1.75, { s: 0.95 });
  feuerschale(b, 2.08, BODEN, 0.75, { s: 0.95 });
  kleintier(b, 0.75, 1.4, 'huhn', W.leinen, { y0: BODEN, ry: 2 });
  fass(b, -0.3, BODEN, -1.95, 0.9, W.holz, W.eisen);
  sack(b, 0.05, BODEN, -1.85, 0.9);
  return { rauch: [V(2.08, BODEN + 1.0, 0.75)], hoehe: 2.6, anker: { tafel: { pos: [1.05, BODEN, 2.2], ry: -0.12 } } };
};

/** Corpshaus = Met-Halle: Strohdach-Halle, Trinkhorn als Zeichen, Spießbraten, Fässer und die lange Tafel */
const corpshaus: Bauer = (b, _g, rnd) => {
  platz(b);
  bohlenweg(b, 0.6, 0, 0.8);
  const hz = -0.6;
  const l = langhaus(b, { w: 3.6, d: 2.0, h: 1.25, dachH: 1.65, z: hz, dach: W.stroh, tuer: 0, tuerFarbe: W.rot, fensterVorn: [-1.15, 1.15], fensterHinten: [-1.1, 0, 1.1], koepfe: 1.35, rauch: 1.0, laden: W.blau, schilde: [-0.62, 0.62, -1.64, 1.64], ueberstand: 0.22 });
  schild(b, 'METHALLE', 0, BODEN + 1.25 + 0.21, hz + 1.0 + 0.25, 0, 1.2, 0.27, { grund: W.ocker, schrift: W.dunkel, rahmen: W.holzDunkel });
  // Trinkhorn am Ausleger
  b.teil(zylinder(0.04, 0.05, 2.0, 6), W.holzDunkel, 2.05, BODEN + 1.0, 0.85);
  b.teil(quader(0.6, 0.05, 0.05), W.holzDunkel, 1.8, BODEN + 1.9, 0.85);
  pendelnd(b, 1.65, BODEN + 1.88, 0.85, (u) => {
    for (const q of [-1, 1]) u.teil(zylinder(0.006, 0.006, 0.2, 3), W.eisen, q * 0.12, -0.1, 0);
    horn(u, 0.06, -0.36, 0, 0, 2.3);
  }, { winkel: 0.14, tempo: 1.1 });
  // lange Tafel mit Bänken, Hörnern und Krügen
  b.mit(-1.3, BODEN, 1.25, 0.06, () => {
    b.teil(kasten(1.05, 0.06, 0.42, 0.012), W.holzHell, 0, 0.42, 0);
    for (const s of [-1, 1]) {
      b.teil(quader(0.06, 0.4, 0.34), W.holz, s * 0.42, 0.2, 0);
      b.teil(kasten(1.05, 0.05, 0.16, 0.012), W.holz, 0, 0.24, s * 0.38);
      for (const q of [-1, 1]) b.teil(quader(0.05, 0.22, 0.12), W.holzDunkel, q * 0.42, 0.11, s * 0.38);
    }
    for (const [mx, mz] of [[-0.32, 0.06], [0.02, -0.08], [0.34, 0.07]] as const) {
      b.teil(zylinder(0.05, 0.045, 0.11, 8), W.holz, mx, 0.505, mz);
      b.teil(zylinder(0.045, 0.045, 0.02, 8), W.leinen, mx, 0.565, mz);
    }
    horn(b, -0.12, 0.5, 0.1, 0.6, 0.9);
    b.teil(kasten(0.2, 0.03, 0.14, 0.01), W.holzDunkel, 0.2, 0.465, -0.02);
    b.teil(kugel(0.06, 6, 5), '#b5714a', 0.2, 0.51, -0.02, { sx: 1.4 });
  });
  // Metfässer
  fass(b, 1.5, BODEN, 1.55, 1, W.holz, W.eisen);
  fass(b, 1.82, BODEN, 1.38, 1, W.holz, W.eisen);
  fass(b, 1.66, BODEN + 0.34, 1.47, 0.85, W.holzHell, W.eisen);
  // Spießbraten über dem Feuer
  b.mit(0.75, BODEN, 1.45, 0, () => {
    for (let i = 0; i < 8; i++) b.teil(kasten(0.12, 0.07, 0.09, 0.03), i % 2 ? W.stein : W.steinDunkel, Math.cos((i * TAU) / 8) * 0.2, 0.03, Math.sin((i * TAU) / 8) * 0.2, { ry: -(i * TAU) / 8 });
    flamme(b, 0, 0.03, 0, { s: 0.95, licht: 1.6 });
    for (const s of [-1, 1]) {
      b.teil(quader(0.04, 0.55, 0.04), W.holzDunkel, s * 0.36, 0.27, 0);
      for (const q of [-1, 1]) b.teil(quader(0.03, 0.12, 0.03), W.holzDunkel, s * 0.36, 0.58, q * 0.03, { rx: q * 0.5 });
    }
    drehend(b, 0, 0.56, 0, (u) => {
      u.teil(zylinder(0.012, 0.012, 0.95, 4), W.eisen, 0, 0, 0, { rz: Math.PI / 2 });
      u.teil(quader(0.025, 0.12, 0.025), W.eisen, 0.46, 0.05, 0);
      u.teil(kasten(0.36, 0.17, 0.17, 0.07), '#b5714a', 0, 0, 0);
      u.teil(kugel(0.075, 6, 5), '#b5714a', 0.22, 0.01, 0);
      for (const sx of [-1, 1]) for (const q of [-1, 1]) u.teil(quader(0.035, 0.09, 0.035), '#b5714a', sx * 0.11, -0.1, q * 0.05);
    }, { achse: 'x', tempo: 0.9 });
  });
  feuerschale(b, -0.62, BODEN, 1.65, { s: 0.9 });
  bannerMast(b, -2.05, BODEN, 0.75, 2.3, W.blau);
  kleintier(b, 1.2, 0.95, 'katze', W.fellDunkel, { y0: BODEN, ry: 0.9 });
  hof(b, rnd, 3);
  return { rauch: [l.rauch], hoehe: l.hoehe };
};

/** Bank = Hortkammer: Grabhügel mit Steinportal, eisenbeschlagene Tür, Wachstube obenauf, Truhe voll Gold und Bernstein */
const bank: Bauer = (b, _g, rnd) => {
  platz(b);
  bohlenweg(b, 1.35, 0, 0.8);
  b.teil(halbkugel(1.85, 16), W.gras, 0, BODEN - 0.02, -0.5, { sy: 0.72, name: 'dach' });
  for (let i = 0; i < 15; i++) {
    const a = 0.62 + (i * (TAU - 1.24)) / 14;
    b.teil(kasten(0.32, 0.24 + (i % 3) * 0.05, 0.22, 0.08), i % 2 ? W.stein : W.steinHell, Math.sin(a) * 1.9, BODEN + 0.12, -0.5 + Math.cos(a) * 1.9, { ry: a });
  }
  // Steinportal
  b.teil(kasten(1.3, 1.5, 0.5, 0.05), W.steinDunkel, 0, BODEN + 0.75, 0.8);
  for (const s of [-1, 1]) {
    b.teil(kasten(0.46, 1.55, 0.5, 0.12), W.steinHell, s * 0.74, BODEN + 0.77, 1.0, { rz: s * 0.03 });
    b.teil(kasten(0.72, 0.95, 0.42, 0.1), W.stein, s * 1.32, BODEN + 0.47, 0.82);
    b.teil(kasten(0.8, 0.14, 0.5, 0.05), W.steinHell, s * 1.32, BODEN + 0.99, 0.82);
    fenster(b, s * 1.32, BODEN + 0.58, 1.03, 0, { w: 0.24, h: 0.26, rahmen: W.steinDunkel });
    for (const q of [-1, 0, 1]) b.teil(quader(0.02, 0.32, 0.02), W.eisen, s * 1.32 + q * 0.07, BODEN + 0.58, 1.085);
  }
  b.teil(kasten(2.15, 0.38, 0.62, 0.13), W.stein, 0, BODEN + 1.66, 1.0);
  runenzeile(b, -0.64, BODEN + 1.66, 1.315, 9, 0.16, W.rune, true, 1.35);
  b.teil(kasten(0.84, 1.18, 0.1, 0.02), W.holzDunkel, 0, BODEN + 0.59, 1.06);
  for (const yy of [0.25, 0.6, 0.95]) {
    b.teil(quader(0.86, 0.07, 0.025), W.eisen, 0, BODEN + yy, 1.115, { metall: true });
    for (let i = -3; i <= 3; i++) b.teil(kugel(0.022, 5, 4), W.gold, i * 0.12, BODEN + yy, 1.13, { metall: true });
  }
  b.teil(kasten(0.18, 0.22, 0.06, 0.02), W.gold, 0.2, BODEN + 0.6, 1.13, { metall: true });
  b.teil(torus(0.075, 0.016), W.eisen, -0.2, BODEN + 0.6, 1.13, { metall: true });
  schild(b, 'HORT', 0, BODEN + 2.0, 1.02, 0, 0.8, 0.26, { grund: W.gold, schrift: W.dunkel, rahmen: W.holzDunkel });
  // Wachstube auf dem Hügel
  const o = langhaus(b, { w: 1.3, d: 1.0, h: 0.62, dachH: 0.8, z: -0.5, y0: BODEN + 1.2, sockel: false, dach: W.schindel, tuer: false, fensterVorn: [-0.3, 0.3], fensterHinten: [0], koepfe: 0.8, rauch: 0.3, laden: null, ueberstand: 0.18 });
  // Drachenpfähle bewachen den Eingang
  for (const s of [-1, 1]) {
    b.teil(zylinder(0.08, 0.1, 1.25, 8), W.holzDunkel, s * 1.2, BODEN + 0.62, 1.6);
    for (const yy of [0.3, 0.8]) b.teil(zylinder(0.105, 0.105, 0.05, 8), W.gold, s * 1.2, BODEN + yy, 1.6, { metall: true });
    drachenkopf(b, s * 1.2, BODEN + 1.2, 1.6, -Math.PI / 2 - s * 0.35, 0.95);
  }
  feuerschale(b, -0.72, BODEN, 1.62, { s: 0.9 });
  feuerschale(b, 0.72, BODEN, 1.62, { s: 0.9 });
  // offene Truhe: Gold, Hacksilber, Bernstein
  b.mit(1.85, BODEN, 1.45, -0.55, () => {
    b.teil(kasten(0.48, 0.26, 0.32, 0.02), W.holz, 0, 0.13, 0);
    b.teil(kasten(0.48, 0.08, 0.32, 0.03), W.holzDunkel, 0, 0.37, -0.15, { rx: -0.9 });
    b.teil(kasten(0.4, 0.06, 0.24, 0.02), W.gold, 0, 0.27, 0, { metall: true });
    for (const s of [-1, 1]) b.teil(quader(0.045, 0.27, 0.33), W.eisen, s * 0.17, 0.135, 0);
    for (let i = 0; i < 4; i++) b.teil(ikosaeder(0.045, 0), W.bernstein, -0.12 + i * 0.08, 0.32, (i % 2) * 0.06 - 0.03, { glanz: true, flach: true });
    pulsierend(b, 0.05, 0.5, 0, (u) => {
      for (const a of [0, Math.PI / 4]) u.teil(kasten(0.2, 0.025, 0.025, 0.01), W.gold, 0, 0, 0, { rz: a, leuchten: W.ocker });
      for (const a of [Math.PI / 2, (Math.PI * 3) / 4]) u.teil(kasten(0.2, 0.025, 0.025, 0.01), W.gold, 0, 0, 0, { rz: a, leuchten: W.ocker });
    }, { von: 0.4, bis: 1.15, tempo: 2.4 });
  });
  for (let i = 0; i < 6; i++) b.teil(zylinder(0.05, 0.05, 0.016, 8), W.gold, 1.4 + (i % 2) * 0.1, BODEN + 0.01 + Math.floor(i / 2) * 0.017, 1.72 + (i % 2) * 0.04, { metall: true });
  kleintier(b, -1.75, 1.5, 'hund', W.fellDunkel, { y0: BODEN, ry: -0.3, s: 1.25 });
  hof(b, rnd, 3);
  return { rauch: [o.rauch], hoehe: o.hoehe };
};

/** Börse = Handelsplatz: offene Halle auf geschnitzten Pfosten, Felle, Bernstein, die große Waage und die Kerbtafel der Kurse */
const boerse: Bauer = (b, _g, rnd) => {
  grundplatte(b, { rand: W.erde, flaeche: '#a39478', kante: W.steinDunkel });
  const hz = -0.5;
  const ph = 1.6;
  b.teil(kasten(3.6, 0.07, 2.2, 0.015), W.holzGrau, 0, BODEN + 0.035, hz);
  for (let i = 1; i < 14; i++) b.teil(quader(0.015, 0.006, 2.15), W.holzDunkel, -1.8 + i * 0.257, BODEN + 0.073, hz, { keinSchatten: true });
  for (const px of [-1.65, 0, 1.65])
    for (const pz of [-0.95, 0.95]) {
      b.teil(kasten(0.15, ph, 0.15, 0.03), W.holzDunkel, px, BODEN + ph / 2, hz + pz);
      for (const yy of [0.35, 1.15]) b.teil(kasten(0.18, 0.06, 0.18, 0.02), W.ocker, px, BODEN + yy, hz + pz);
      if (pz > 0 && px !== 0) for (const q of [-1, 1]) b.teil(quader(0.4, 0.06, 0.06), W.holzDunkel, px + q * 0.15, BODEN + ph - 0.16, hz + pz, { rz: q * 0.8 });
    }
  for (const pz of [-0.95, 0.95]) b.teil(kasten(3.5, 0.13, 0.15, 0.03), W.holzDunkel, 0, BODEN + ph, hz + pz);
  for (const px of [-1.65, 0, 1.65]) b.teil(kasten(0.13, 0.11, 2.0, 0.03), W.holzDunkel, px, BODEN + ph, hz);
  // Rückwand und halbhohe Seitenwände
  wand(b, 3.3, 1.5, 0.12, W.holz, { z: hz - 0.95, r: 0.02 });
  bretter(b, 3.3, 1.5, BODEN, hz - 0.89, 0);
  bretter(b, 3.3, 1.5, BODEN, hz - 1.01, Math.PI);
  for (const fx of [-1.0, 0, 1.0]) {
    luke(b, fx, BODEN + 0.95, hz - 0.89, 0, W.rot);
    luke(b, fx, BODEN + 0.95, hz - 1.01, Math.PI, W.rot);
  }
  for (const s of [-1, 1]) {
    wand(b, 0.12, 0.7, 1.9, W.holz, { x: s * 1.65, z: hz, r: 0.02 });
    rundschild(b, s * 1.72, BODEN + 0.4, hz, (s * Math.PI) / 2, s + 2, 0.2);
  }
  satteldach(b, 3.4, 2.0, 1.15, BODEN + ph + 0.06, W.schindel, { z: hz, ueberstand: 0.26, first: W.holzDunkel });
  b.mit(0, 0, hz, 0, () => dachZier(b, 3.4, 2.0, 1.15, BODEN + ph + 0.06, 0.26, 1.25));
  schild(b, 'HANDELSPLATZ', 0, BODEN + ph + 0.26, hz + 1.0 + 0.29, 0, 1.5, 0.25, { grund: W.leinen, schrift: W.dunkel, rahmen: W.holzDunkel });
  // Tische: Felle links, Bernstein und Hacksilber rechts
  for (const s of [-1, 1])
    b.mit(s * 0.85, BODEN + 0.07, hz + 0.05, 0, () => {
      b.teil(kasten(1.15, 0.06, 0.6, 0.012), W.holzHell, 0, 0.5, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(quader(0.06, 0.5, 0.06), W.holz, sx * 0.48, 0.25, sz * 0.22);
      if (s < 0) {
        fellstapel(b, -0.22, 0.53, 0, 4, 0.1);
        fellstapel(b, 0.3, 0.53, 0.05, 2, -0.3);
      } else {
        b.teil(kasten(0.5, 0.02, 0.4, 0.008), W.blau, -0.2, 0.535, 0);
        for (let i = 0; i < 9; i++) b.teil(ikosaeder(0.045 + (i % 3) * 0.014, 0), W.bernstein, -0.36 + (i % 4) * 0.1, 0.58 + (i > 6 ? 0.07 : 0), -0.1 + Math.floor(i / 4) * 0.1, { glanz: true, flach: true });
        for (let i = 0; i < 4; i++) b.teil(torus(0.045, 0.012), W.eisenHell, 0.25 + (i % 2) * 0.12, 0.545 + i * 0.012, 0.05 - (i % 2) * 0.1, { rx: Math.PI / 2, metall: true });
        b.teil(kasten(0.2, 0.1, 0.14, 0.02), W.holzDunkel, 0.36, 0.58, -0.16);
      }
    });
  // Felle am Balken, Hängelampe
  wehend(b, -0.85, BODEN + ph - 0.07, hz + 0.97, (u) => {
    for (let i = 0; i < 3; i++) {
      u.teil(kasten(0.26, 0.5, 0.03, 0.09), i % 2 ? W.fellDunkel : W.fell, -0.36 + i * 0.36, -0.28, 0);
      u.teil(kasten(0.1, 0.16, 0.03, 0.04), i % 2 ? W.fellDunkel : W.fell, -0.36 + i * 0.36, -0.58, 0);
    }
  }, { staerke: 0.08, tempo: 1.2 });
  pendelnd(b, 0.85, BODEN + ph - 0.07, hz + 0.97, (u) => {
    u.teil(zylinder(0.006, 0.006, 0.2, 3), W.eisen, 0, -0.1, 0);
    u.teil(kasten(0.14, 0.18, 0.14, 0.02), W.ocker, 0, -0.3, 0, { leuchten: W.glut });
    for (const yy of [-0.2, -0.4]) u.teil(kasten(0.17, 0.025, 0.17, 0.008), W.eisen, 0, yy, 0);
    u.licht(0, -0.3, 0, 1.8);
  }, { winkel: 0.12, tempo: 1.2 });
  // die große Waage
  b.mit(-1.5, BODEN, 1.4, 0.25, () => {
    b.teil(kasten(0.36, 0.08, 0.36, 0.02), W.steinDunkel, 0, 0.04, 0);
    b.teil(zylinder(0.035, 0.045, 1.15, 6), W.holzDunkel, 0, 0.62, 0);
    b.teil(kugel(0.05, 6, 5), W.gold, 0, 1.24, 0, { metall: true });
    pendelnd(b, 0, 1.16, 0, (u) => {
      u.teil(quader(0.95, 0.035, 0.035), W.gold, 0, 0, 0, { metall: true });
      for (const s of [-1, 1]) {
        for (const q of [-1, 1]) u.teil(zylinder(0.005, 0.005, 0.42, 3), W.eisen, s * 0.44 + q * 0.06, -0.2, 0, { rz: q * 0.14 });
        u.teil(zylinder(0.16, 0.1, 0.045, 10), W.gold, s * 0.44, -0.42, 0, { metall: true });
      }
      for (let i = 0; i < 3; i++) u.teil(ikosaeder(0.045, 0), W.bernstein, -0.44 + (i - 1) * 0.06, -0.37, (i % 2) * 0.05, { flach: true });
      u.teil(zylinder(0.06, 0.07, 0.08, 6), W.eisen, 0.44, -0.37, 0);
    }, { winkel: 0.1, tempo: 0.9 });
    for (let i = 0; i < 3; i++) {
      b.teil(zylinder(0.05 + i * 0.02, 0.06 + i * 0.02, 0.07 + i * 0.03, 6), W.eisen, 0.3 + i * 0.17, 0.04 + i * 0.015, 0.25);
      b.teil(torus(0.025, 0.008), W.eisen, 0.3 + i * 0.17, 0.1 + i * 0.03, 0.25);
    }
  });
  // Kerbtafel: die Kurse steigen und fallen
  b.mit(1.5, BODEN, 1.35, -0.4, () => {
    for (const s of [-1, 1]) b.teil(quader(0.06, 1.3, 0.06), W.holzDunkel, s * 0.46, 0.65, -0.02);
    b.teil(kasten(0.98, 0.8, 0.05, 0.02), W.teer, 0, 0.85, 0);
    b.teil(kasten(1.06, 0.08, 0.1, 0.02), W.holzDunkel, 0, 1.29, 0);
    b.teil(quader(0.84, 0.02, 0.012), W.leinen, 0, 0.56, 0.03, { keinSchatten: true });
    runenzeile(b, -0.33, 1.15, 0.03, 6, 0.13, W.leinen, false, 0.8);
    pulsierend(b, 0, 0.57, 0.035, (u) => {
      for (const [bx, bh] of [[-0.32, 0.3], [-0.08, 0.42], [0.28, 0.36]] as const) u.teil(quader(0.09, bh, 0.014), W.gras, bx, bh / 2, 0);
    }, { von: 0.75, bis: 1.15, tempo: 1.3, nurY: true });
    pulsierend(b, 0, 0.57, 0.035, (u) => {
      for (const [bx, bh] of [[-0.2, 0.22], [0.1, 0.16]] as const) u.teil(quader(0.09, bh, 0.014), W.rot, bx, bh / 2, 0);
    }, { von: 0.6, bis: 1.3, tempo: 1.9, nurY: true });
  });
  sack(b, 0.35, BODEN, 1.4);
  sack(b, 0.62, BODEN, 1.58, 0.85);
  fass(b, -0.55, BODEN, 1.55, 0.95, W.holz, W.eisen);
  kiste(b, -0.15, BODEN, 1.35, 0.9, W.holzHell, 0.5);
  feuerschale(b, 2.08, BODEN, 0.45, { s: 0.9 });
  hof(b, rnd, 2);
  return { rauch: [V(2.08, BODEN + 1.0, 0.45)], hoehe: BODEN + ph + 1.15 + 1.4 };
};

/** Einkaufsladen = Händlerhütte: Ladenluke mit Klapptheke, gestreiftes Wolltuch, Körbe, Krüge, Handkarren */
const einkaufsladen: Bauer = (b, _g, rnd) => {
  platz(b);
  const hz = -0.65;
  bohlenweg(b, 0.4, -1.05, 0.6);
  const l = langhaus(b, { w: 3.0, d: 1.7, h: 1.25, dachH: 1.3, z: hz, dach: W.schindel, tuer: -1.05, fensterVorn: [], koepfe: 1.0, rauch: -0.4, laden: W.ocker, ueberstand: 0.2 });
  const vz = hz + 0.85;
  b.teil(kasten(1.6, 0.62, 0.06, 0.01), W.dunkel, 0.45, BODEN + 0.82, vz + 0.01);
  fenster(b, 0.45, BODEN + 0.86, vz - 0.02, 0, { w: 1.4, h: 0.4, rahmen: W.holzDunkel });
  b.teil(kasten(1.7, 0.05, 0.14, 0.012), W.holz, 0.45, BODEN + 0.74, vz + 0.1);
  ['#b5653a', W.ocker, W.leinen, W.blau, '#b5653a'].forEach((f, i) => b.teil(zylinder(0.065, 0.05, 0.14, 8), f, -0.15 + i * 0.3, BODEN + 0.83, vz + 0.1));
  b.teil(kasten(1.8, 0.06, 0.5, 0.012), W.holzHell, 0.45, BODEN + 0.46, vz + 0.42);
  for (const s of [-1, 1]) b.teil(quader(0.05, 0.46, 0.05), W.holz, 0.45 + s * 0.82, BODEN + 0.23, vz + 0.62);
  // Brote, Käse, Äpfel, Fisch
  for (let i = 0; i < 3; i++) b.teil(kugel(0.08, 8, 5), '#c58b4a', -0.2 + i * 0.17, BODEN + 0.52, vz + 0.36 + (i % 2) * 0.1, { sy: 0.6, sx: 1.3 });
  for (let i = 0; i < 2; i++) b.teil(zylinder(0.09, 0.09, 0.06, 10), W.ocker, 0.4, BODEN + 0.52 + i * 0.06, vz + 0.42);
  korb(b, 0.72, BODEN + 0.49, vz + 0.4, W.rot, 0.85);
  for (let i = 0; i < 3; i++) b.teil(kasten(0.2, 0.04, 0.07, 0.02), W.fisch, 1.08, BODEN + 0.51, vz + 0.3 + i * 0.1, { ry: 0.2 });
  // Wolltuch-Vordach auf zwei Stangen, daran baumeln Würste, Kräuter und Stockfisch
  for (let i = 0; i < 8; i++) b.teil(kasten(0.23, 0.04, 0.86, 0.01), i % 2 ? W.rot : W.leinen, -0.36 + i * 0.23, BODEN + 1.34, vz + 0.55, { rx: 0.3 });
  for (const s of [-1, 1]) b.teil(zylinder(0.025, 0.03, 1.22, 5), W.holzDunkel, 0.45 + s * 0.88, BODEN + 0.61, vz + 0.93);
  b.teil(quader(1.8, 0.03, 0.03), W.holzDunkel, 0.45, BODEN + 1.2, vz + 0.93);
  wehend(b, 0.45, BODEN + 1.19, vz + 0.93, (u) => {
    for (let i = 0; i < 3; i++) u.teil(kasten(0.06, 0.2, 0.06, 0.025), '#8a3a2e', -0.7 + i * 0.13, -0.13, 0);
    for (let i = 0; i < 3; i++) u.teil(kegel(0.07, 0.22, 5), W.grasDunkel, -0.1 + i * 0.16, -0.13, 0, { rz: Math.PI, flach: true });
    for (let i = 0; i < 3; i++) u.teil(kasten(0.07, 0.24, 0.025, 0.02), W.fisch, 0.45 + i * 0.13, -0.15, 0);
  }, { staerke: 0.1, tempo: 1.3 });
  // Aushang am Pfahl
  b.teil(zylinder(0.04, 0.05, 1.7, 6), W.holzDunkel, -2.05, BODEN + 0.85, 0.85);
  b.teil(quader(0.6, 0.05, 0.05), W.holzDunkel, -1.8, BODEN + 1.62, 0.85);
  pendelnd(b, -1.7, BODEN + 1.6, 0.85, (u) => {
    for (const q of [-1, 1]) u.teil(zylinder(0.006, 0.006, 0.12, 3), W.eisen, q * 0.2, -0.06, 0);
    schild(u, 'HÄNDLER', 0, -0.26, 0.012, 0, 0.6, 0.26, { grund: W.ocker, schrift: W.dunkel, rahmen: W.holzDunkel });
    schild(u, 'HÄNDLER', 0, -0.26, -0.012, Math.PI, 0.6, 0.26, { grund: W.ocker, schrift: W.dunkel, rahmen: W.holzDunkel });
  }, { winkel: 0.13, tempo: 1.3, achse: 'x' });
  // Körbe, Säcke, Krüge, Handkarren
  korb(b, -0.25, BODEN, 1.35, W.rot);
  korb(b, 0.1, BODEN, 1.55, W.ocker, 0.9);
  sack(b, 0.55, BODEN, 1.62, 0.9);
  b.teil(kugel(0.13, 8, 6), '#b5653a', -0.5, BODEN + 0.12, 0.85, { sy: 1.15 });
  b.teil(zylinder(0.07, 0.06, 0.1, 8), '#b5653a', -0.5, BODEN + 0.3, 0.85);
  b.mit(1.85, BODEN, 1.5, 0.5, () => {
    b.teil(kasten(0.55, 0.06, 0.38, 0.012), W.holz, 0, 0.24, 0);
    for (const s of [-1, 1]) {
      b.teil(kasten(0.55, 0.14, 0.03, 0.01), W.holzHell, 0, 0.33, s * 0.19);
      rad(b, 0, 0.16, s * 0.23, 0.16, W.holzDunkel, { speichen: 3 });
      b.teil(quader(0.5, 0.03, 0.03), W.holzDunkel, 0.5, 0.2, s * 0.15, { rz: -0.2 });
    }
    b.teil(quader(0.04, 0.2, 0.04), W.holzDunkel, 0.24, 0.1, 0);
    fass(b, -0.1, 0.27, 0, 0.62, W.holz, W.eisen);
    sack(b, 0.13, 0.27, 0.02, 0.6);
  });
  feuerschale(b, -0.45, BODEN, 0.55, { s: 0.75, h: 0.45 });
  kleintier(b, -1.65, 1.5, 'huhn', '#c58b4a', { y0: BODEN, ry: 0.8 });
  hof(b, rnd, 3);
  return { rauch: [l.rauch], hoehe: l.hoehe };
};

/** Kirchturm = Stabkirchen-Wachturm: gestaffelte Schindeldächer, Drachenköpfe, Turmuhr, Glocke, Wetterfahne, kreisende Raben */
const TURM = { tz: -0.45, uhrY: BODEN + 4.3, uhrHalb: 0.7, tuerZ: 1.05, lampeY: BODEN + 1.3 };
/** quadratischer Dachsaum (halbe Breite unten/oben) – mit ry = π/4 einbauen */
const saum = (unten: number, oben: number, h: number) => zylinder(oben * Math.SQRT2, unten * Math.SQRT2, h, 4);
const kirchturm: Bauer = (b, _g, rnd) => {
  platz(b);
  bohlenweg(b, 1.0, 0, 0.7);
  const tz = TURM.tz;
  const stock = (halb: number, h: number, y0: number, farbe: string, fuge: string) => {
    wand(b, halb * 2, h, halb * 2, farbe, { z: tz, y0, r: 0.03 });
    for (let k = 0; k < 4; k++) b.mit(0, 0, tz, (k * Math.PI) / 2, () => bretter(b, halb * 2, h, y0, halb, 0, { farbe: fuge }));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(zylinder(0.075, 0.085, h, 6), W.holzDunkel, sx * halb, y0 + h / 2, tz + sz * halb);
  };
  b.teil(kasten(2.5, 0.2, 2.5, 0.05), W.stein, 0, BODEN + 0.1, tz);
  for (let i = 0; i < 6; i++) b.teil(kasten(0.3, 0.14, 0.12, 0.04), i % 2 ? W.steinHell : W.steinDunkel, -1.0 + i * 0.4, BODEN + 0.1, tz + 1.26);
  stock(1.05, 1.5, BODEN + 0.18, W.teer, W.holz);
  b.teil(saum(1.5, 0.92, 0.62), W.schindel, 0, BODEN + 1.68 + 0.31, tz, { ry: Math.PI / 4, flach: true, name: 'dach2' });
  stock(0.85, 1.3, BODEN + 2.15, W.teer, W.holz);
  b.teil(saum(1.22, 0.76, 0.5), W.schindel, 0, BODEN + 3.4 + 0.25, tz, { ry: Math.PI / 4, flach: true, name: 'dach' });
  stock(0.7, 1.45, BODEN + 3.6, W.holz, W.holzDunkel);
  b.teil(saum(1.06, 0.6, 0.44), W.schindel, 0, BODEN + 5.0 + 0.22, tz, { ry: Math.PI / 4, flach: true, name: 'dach2' });
  // Drachenköpfe an den Ecken der beiden unteren Dachsäume
  for (const [halb, y, s] of [[1.42, BODEN + 1.72, 0.95], [1.15, BODEN + 3.43, 0.8]] as const)
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2;
      drachenkopf(b, Math.cos(a) * halb * Math.SQRT2 * 0.96, y, tz - Math.sin(a) * halb * Math.SQRT2 * 0.96, a, s);
    }
  // offene Glockenstube
  b.teil(kasten(1.1, 0.09, 1.1, 0.02), W.holzDunkel, 0, BODEN + 5.44, tz);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(kasten(0.1, 0.72, 0.1, 0.02), W.holzDunkel, sx * 0.46, BODEN + 5.82, tz + sz * 0.46);
  for (let k = 0; k < 4; k++)
    b.mit(0, 0, tz, (k * Math.PI) / 2, () => {
      b.teil(quader(0.84, 0.05, 0.05), W.holz, 0, BODEN + 5.68, 0.47);
      for (const q of [-1, 0, 1]) b.teil(quader(0.04, 0.2, 0.04), W.holz, q * 0.22, BODEN + 5.58, 0.47);
    });
  b.teil(kasten(1.14, 0.1, 1.14, 0.02), W.holzDunkel, 0, BODEN + 6.2, tz);
  pendelnd(b, 0, BODEN + 6.15, tz, (u) => {
    u.teil(quader(0.05, 0.12, 0.05), W.holzDunkel, 0, -0.06, 0);
    u.teil(zylinder(0.11, 0.21, 0.28, 10), W.gold, 0, -0.26, 0, { metall: true });
    u.teil(zylinder(0.22, 0.22, 0.03, 10), W.gold, 0, -0.4, 0, { metall: true });
    u.teil(kugel(0.045, 6, 5), W.eisen, 0, -0.44, 0);
  }, { winkel: 0.3, tempo: 1.6, achse: 'x' });
  // Spitzhelm mit vier Giebeln
  b.teil(pyramide(1.36, 2.2), W.schindel, 0, BODEN + 6.25 + 1.1, tz, { name: 'dach', flach: true });
  for (let k = 0; k < 4; k++)
    b.mit(0, 0, tz, (k * Math.PI) / 2, () => {
      b.teil(giebel(0.62, 0.55, 0.14), W.holzDunkel, 0, BODEN + 6.25, 0.6);
      b.teil(giebel(0.42, 0.36, 0.15), W.ocker, 0, BODEN + 6.28, 0.61);
      drachenkopf(b, 0, BODEN + 6.72, 0.62, -Math.PI / 2, 0.62);
    });
  b.teil(zylinder(0.016, 0.022, 0.75, 5), W.eisen, 0, BODEN + 8.8, tz);
  b.teil(kugel(0.06, 8, 6), W.gold, 0, BODEN + 8.5, tz, { metall: true });
  pendelnd(b, 0, BODEN + 9.0, tz, (u) => {
    // Wetterfahne: vergoldetes Drachenschiff
    u.teil(kasten(0.4, 0.07, 0.016, 0.006), W.gold, 0.06, 0, 0, { metall: true });
    u.teil(kasten(0.1, 0.16, 0.016, 0.006), W.gold, 0.27, 0.07, 0, { rz: -0.5, metall: true });
    u.teil(kasten(0.08, 0.13, 0.016, 0.006), W.gold, -0.15, 0.06, 0, { rz: 0.5, metall: true });
    u.teil(giebel(0.2, 0.22, 0.016), W.gold, 0.06, 0.05, 0, { metall: true });
  }, { achse: 'y', winkel: 0.9, tempo: 0.45 });
  const zeiger = turmUhr(b, { tz, y: TURM.uhrY, halb: TURM.uhrHalb, grund: W.leinen, schrift: W.dunkel, rahmen: W.gold, zeiger: W.dunkel });
  // Fenster, Tür, Fackeln
  for (const fx of [-0.62, 0.62]) luke(b, fx, BODEN + 0.98, tz + 1.05, 0, W.rot);
  for (const s of [-1, 1]) {
    luke(b, s * 1.05, BODEN + 0.98, tz, (s * Math.PI) / 2, W.rot);
    rundschild(b, s * 1.06, BODEN + 0.95, tz + 0.62, (s * Math.PI) / 2, s + 3);
    rundschild(b, s * 1.06, BODEN + 0.95, tz - 0.62, (s * Math.PI) / 2, s + 6);
  }
  for (let k = 0; k < 4; k++) b.mit(0, 0, tz, (k * Math.PI) / 2, () => fenster(b, 0, BODEN + 2.95, 0.855, 0, { w: 0.28, h: 0.4, rahmen: W.holzDunkel, bogen: true }));
  portal(b, 0, tz + 1.05, 0, W.rot, BODEN + 0.2, 0.52, 0.82);
  feuerschale(b, -0.78, BODEN, 1.3, { s: 0.9 });
  feuerschale(b, 0.78, BODEN, 1.3, { s: 0.9 });
  // Raben um den Helm
  kreisend(b, 0, BODEN + 7.9, tz, 1.25, (u) => rabeFlug(u, 1.4), { tempo: 0.7, hub: 0.2 });
  kreisend(b, 0, BODEN + 6.9, tz, 1.75, (u) => rabeFlug(u, 1.25), { tempo: -0.5, hub: 0.15 });
  // Vorplatz: Runenstein und kleines Hügelgrab
  runenstein(b, -1.8, BODEN, 1.3, { ry: 0.35, s: 0.9 });
  b.teil(halbkugel(0.42, 10), W.grasDunkel, 1.8, BODEN, 1.25, { sy: 0.55 });
  for (let i = 0; i < 7; i++) b.teil(kasten(0.13, 0.1, 0.1, 0.04), i % 2 ? W.stein : W.steinHell, 1.8 + Math.cos((i * TAU) / 7) * 0.45, BODEN + 0.04, 1.25 + Math.sin((i * TAU) / 7) * 0.45, { ry: i });
  b.teil(kasten(0.14, 0.34, 0.08, 0.04), W.steinHell, 1.8, BODEN + 0.36, 1.25, { rz: 0.08 });
  hof(b, rnd, 3);
  return { rauch: [V(0, BODEN + 6.3, tz)], hoehe: 9.3, zeiger, anker: { turm: TURM } };
};

/** Codehaus = Runenschmiede: Esse mit Blasebalg, der Hammer schlägt, der Schleifstein dreht, Klingen und Tafeln mit glimmenden Runen */
const codehaus: Bauer = (b, _g, rnd) => {
  platz(b);
  const hx = -1.0;
  const hz = -0.65;
  bohlenweg(b, 0.4, hx - 0.15, 0.6);
  b.teil(kasten(2.3, 0.02, 2.9, 0.008), '#75675a', 1.02, BODEN + 0.01, -0.4, { keinSchatten: true });
  langhaus(b, { w: 1.9, d: 1.7, h: 1.2, dachH: 1.3, x: hx, z: hz, dach: W.gras, tuer: -0.15, fensterVorn: [0.55], fensterHinten: [-0.4, 0.4], koepfe: 1.0, rauch: false, laden: W.blau, ueberstand: 0.2 });
  // Schmiededach über der Esse
  for (const px of [0.3, 2.05]) {
    b.teil(kasten(0.11, 1.5, 0.11, 0.02), W.holzDunkel, px, BODEN + 0.75, -0.4);
    b.teil(kasten(0.11, 1.9, 0.11, 0.02), W.holzDunkel, px, BODEN + 0.95, -1.6);
  }
  b.teil(kasten(2.1, 0.09, 1.55, 0.02), W.schindel, 1.17, BODEN + 1.74, -0.98, { rx: 0.32, name: 'dach2' });
  for (let i = 0; i < 5; i++) b.teil(kasten(2.14, 0.035, 0.07, 0.01), W.holzDunkel, 1.17, BODEN + 1.6 + i * 0.1, -0.36 - i * 0.31, { rx: 0.32 });
  // Esse und Schlot
  b.teil(kasten(0.95, 0.6, 0.72, 0.05), W.stein, 1.25, BODEN + 0.3, -1.05);
  for (let i = 0; i < 4; i++) b.teil(kasten(0.22, 0.13, 0.05, 0.03), i % 2 ? W.steinHell : W.steinDunkel, 0.92 + i * 0.22, BODEN + 0.2 + (i % 2) * 0.2, -0.68);
  b.teil(kasten(0.62, 0.05, 0.42, 0.02), W.glut, 1.25, BODEN + 0.61, -1.02, { leuchten: W.glut });
  for (let i = 0; i < 5; i++) b.teil(ikosaeder(0.06, 0), W.rabe, 1.05 + i * 0.1, BODEN + 0.65, -1.1 + (i % 2) * 0.14, { flach: true });
  flamme(b, 1.25, BODEN + 0.62, -1.02, { s: 1.1, licht: 2.2 });
  b.teil(kasten(0.52, 3.0, 0.46, 0.05), W.steinDunkel, 1.25, BODEN + 1.5, -1.52);
  b.teil(kasten(0.62, 0.1, 0.56, 0.03), W.stein, 1.25, BODEN + 3.02, -1.52);
  b.teil(saum(0.52, 0.28, 0.5), W.steinDunkel, 1.25, BODEN + 1.2, -1.12, { ry: Math.PI / 4, flach: true });
  // Blasebalg
  b.teil(quader(0.26, 0.04, 0.06), W.eisen, 0.72, BODEN + 0.52, -1.05);
  b.teil(kasten(0.5, 0.05, 0.32, 0.015), W.holz, 0.42, BODEN + 0.44, -1.05);
  for (const s of [-1, 1]) b.teil(quader(0.05, 0.42, 0.05), W.holzDunkel, 0.42, BODEN + 0.21, -1.05 + s * 0.12);
  pulsierend(b, 0.42, BODEN + 0.47, -1.05, (u) => {
    u.teil(kasten(0.46, 0.16, 0.28, 0.05), W.fellDunkel, 0, 0.08, 0);
    u.teil(kasten(0.5, 0.04, 0.32, 0.015), W.holz, 0, 0.18, 0);
    u.teil(quader(0.3, 0.03, 0.03), W.holz, -0.36, 0.19, 0);
  }, { von: 0.55, bis: 1.25, tempo: 2.2, nurY: true });
  // Amboss mit glühender Klinge, der Hammer schlägt
  b.mit(1.0, BODEN, 0.35, 0.15, () => {
    b.teil(zylinder(0.2, 0.23, 0.34, 8), W.holz, 0, 0.17, 0);
    b.teil(kasten(0.24, 0.07, 0.16, 0.02), W.eisen, 0, 0.375, 0, { metall: true });
    b.teil(kasten(0.14, 0.08, 0.1, 0.02), W.eisen, 0, 0.44, 0, { metall: true });
    b.teil(kasten(0.36, 0.1, 0.15, 0.02), W.eisen, 0, 0.52, 0, { metall: true });
    b.teil(kegel(0.055, 0.2, 6), W.eisen, 0.27, 0.53, 0, { rz: -Math.PI / 2, metall: true });
    b.teil(quader(0.42, 0.018, 0.05), W.glut, 0.02, 0.58, 0, { ry: 0.5, leuchten: W.glut });
    b.licht(0, 0.6, 0, 1.2);
    b.lebendig(-0.42, 0.66, 0.02, (u) => {
      u.teil(zylinder(0.016, 0.02, 0.44, 5), W.holzHell, 0.2, 0, 0, { rz: Math.PI / 2 });
      u.teil(kasten(0.1, 0.13, 0.1, 0.02), W.eisenHell, 0.42, -0.01, 0, { metall: true });
    }, (obj, t) => {
      const p = (t * 1.5) % 1;
      obj.rotation.z = p < 0.16 ? 0.85 - (p / 0.16) * 0.97 : -0.12 + Math.min(1, (p - 0.16) / 0.6) * 0.97;
    });
  });
  // Schleifstein
  b.mit(1.85, BODEN, 0.95, -0.3, () => {
    for (const s of [-1, 1]) for (const q of [-1, 1]) b.teil(quader(0.05, 0.5, 0.05), W.holzDunkel, q * 0.14, 0.24, s * 0.1, { rz: q * 0.3 });
    b.teil(zylinder(0.02, 0.02, 0.3, 5), W.eisen, 0, 0.42, 0, { rx: Math.PI / 2 });
    drehend(b, 0, 0.42, 0, (u) => {
      u.teil(zylinder(0.24, 0.24, 0.08, 12), W.steinHell, 0, 0, 0, { rx: Math.PI / 2 });
      u.teil(quader(0.4, 0.03, 0.085), W.stein, 0, 0, 0);
      u.teil(quader(0.03, 0.4, 0.085), W.stein, 0, 0, 0);
      u.teil(quader(0.03, 0.16, 0.03), W.eisen, 0, 0.08, 0.17);
    }, { achse: 'z', tempo: 2.2 });
  });
  // Runentafel: Zeilen aus glimmenden Zeichen, die Marke blinkt
  b.mit(-0.1, BODEN, 0.95, 0.2, () => {
    for (const s of [-1, 1]) b.teil(quader(0.05, 1.2, 0.05), W.holzDunkel, s * 0.34, 0.58, -0.05, { rx: -0.12 });
    b.teil(kasten(0.74, 0.58, 0.05, 0.02), '#262b33', 0, 0.88, 0, { rx: -0.12 });
    [[0.3, 0.1], [0.14, 0.24], [0.2, 0.12], [0.08, 0.3], [0.26, 0.08]].forEach(([l1, l2], i) => {
      const y = 1.1 - i * 0.1;
      const z = 0.03 + (0.88 - y) * 0.12;
      const ein = i === 1 || i === 2 ? 0.08 : i === 3 ? 0.16 : 0;
      b.teil(quader(l1!, 0.03, 0.012), W.rune, -0.3 + ein + l1! / 2, y, z, { leuchten: W.rune, keinSchatten: true });
      b.teil(quader(l2!, 0.03, 0.012), i % 2 ? W.ocker : W.rune, -0.26 + ein + l1! + l2! / 2, y, z, { leuchten: i % 2 ? W.ocker : W.rune, keinSchatten: true });
    });
    pulsierend(b, 0.12, 0.6, 0.065, (u) => u.teil(quader(0.05, 0.04, 0.012), W.rune, 0, 0, 0, { leuchten: W.rune, keinSchatten: true }), { von: 0.05, bis: 1.2, tempo: 5 });
    b.licht(0, 0.9, 0.1, 1.3);
  });
  // Klingen mit eingeschmiedeten Runen
  b.mit(0.35, BODEN, 1.5, -0.1, () => {
    for (const s of [-1, 1]) b.teil(quader(0.05, 0.85, 0.05), W.holzDunkel, s * 0.36, 0.42, 0);
    b.teil(quader(0.8, 0.05, 0.05), W.holzDunkel, 0, 0.8, 0);
    for (let i = 0; i < 4; i++) {
      const x = -0.24 + i * 0.16;
      b.teil(quader(0.05, 0.52, 0.014), W.eisenHell, x, 0.46, 0.035, { metall: true });
      b.teil(quader(0.16, 0.03, 0.03), W.gold, x, 0.73, 0.035, { metall: true });
      b.teil(quader(0.014, 0.3, 0.016), W.rune, x, 0.5, 0.037, { leuchten: W.rune, keinSchatten: true });
    }
  });
  // Löschbottich, Kohle, Eisenbarren, Helm auf dem Pfahl
  b.teil(zylinder(0.22, 0.19, 0.3, 10), W.holz, 1.72, BODEN + 0.15, -0.05);
  b.teil(zylinder(0.19, 0.19, 0.02, 10), W.wasser, 1.72, BODEN + 0.29, -0.05, { glanz: true });
  b.teil(zylinder(0.225, 0.225, 0.03, 10), W.eisen, 1.72, BODEN + 0.2, -0.05);
  for (let i = 0; i < 5; i++) b.teil(ikosaeder(0.09 + (i % 2) * 0.03, 0), W.rabe, 1.9 + (i % 2) * 0.12, BODEN + 0.07 + (i > 2 ? 0.1 : 0), -0.75 + i * 0.07, { flach: true });
  for (let i = 0; i < 4; i++) b.teil(kasten(0.26, 0.05, 0.07, 0.01), W.eisen, 0.55, BODEN + 0.03 + Math.floor(i / 2) * 0.05, -0.3 + (i % 2) * 0.09, { metall: true });
  b.teil(zylinder(0.03, 0.04, 0.75, 5), W.holzDunkel, 1.5, BODEN + 0.37, 1.55);
  b.teil(halbkugel(0.13, 10), W.eisenHell, 1.5, BODEN + 0.74, 1.55, { metall: true });
  b.teil(quader(0.03, 0.12, 0.025), W.eisenHell, 1.5, BODEN + 0.7, 1.68, { metall: true });
  hof(b, rnd, 2);
  return { rauch: [V(1.25, BODEN + 3.15, -1.52)], hoehe: 3.9 };
};

/** Atelier = Werkstatt von Weberin und Holzschnitzer: Gewichtswebstuhl, Färbebottiche, Garn auf der Leine, ein halbfertiger Drachensteven */
const atelier: Bauer = (b, _g, rnd) => {
  platz(b);
  const hx = 0.4;
  const hz = -0.7;
  bohlenweg(b, 0.35, hx + 0.75, 0.6);
  const l = langhaus(b, { w: 2.7, d: 1.7, h: 1.25, dachH: 1.3, x: hx, z: hz, dach: W.schindel, wandF: W.holzHell, tuer: 0.75, tuerFarbe: W.blau, fensterVorn: [-0.7], koepfe: 1.1, rauch: -0.6, laden: W.blau, ueberstand: 0.2 });
  // bemaltes Zackenband an der Traufe
  for (let i = 0; i < 12; i++) b.teil(giebel(0.2, 0.12, 0.03), [W.rot, W.ocker, W.blau][i % 3]!, hx - 1.38 + i * 0.25, BODEN + 1.25 + 0.03, hz + 0.85 + 0.26, { rz: Math.PI });
  // Gewichtswebstuhl, an die Wand gelehnt
  b.mit(-0.3, BODEN, 0.72, 0.08, () => {
    for (const s of [-1, 1]) b.teil(quader(0.07, 1.4, 0.07), W.holz, s * 0.44, 0.68, -0.11, { rx: -0.16 });
    b.teil(zylinder(0.05, 0.05, 1.05, 8), W.holzDunkel, 0, 1.3, -0.21, { rz: Math.PI / 2 });
    [W.rot, W.ocker, W.blau, W.rot, W.leinen].forEach((f, i) => b.teil(quader(0.72, 0.1, 0.016), f, 0, 1.2 - i * 0.1, -0.175 + i * 0.016, { rx: -0.16 }));
    for (let i = 0; i < 9; i++) b.teil(quader(0.008, 0.52, 0.008), W.leinen, -0.32 + i * 0.08, 0.5, -0.07, { rx: -0.16, keinSchatten: true });
    b.teil(quader(0.82, 0.03, 0.03), W.holzHell, 0, 0.62, -0.06);
    wehend(b, 0, 0.26, -0.03, (u) => {
      for (let i = 0; i < 9; i++) u.teil(kugel(0.036, 6, 4), W.stein, -0.32 + i * 0.08, -0.05, 0, { sy: 1.35 });
    }, { staerke: 0.14, tempo: 1.1 });
    korb(b, 0.72, 0, 0.08, W.leinen, 0.85);
  });
  // Färberei: drei Bottiche, gefärbtes Garn trocknet auf der Leine
  [W.rot, W.blau, W.ocker].forEach((f, i) => {
    b.teil(zylinder(0.2, 0.17, 0.3, 10), W.holz, -1.9 + i * 0.4, BODEN + 0.15, 1.45 - (i % 2) * 0.28);
    b.teil(zylinder(0.205, 0.205, 0.03, 10), W.eisen, -1.9 + i * 0.4, BODEN + 0.2, 1.45 - (i % 2) * 0.28);
    b.teil(zylinder(0.17, 0.17, 0.02, 10), f, -1.9 + i * 0.4, BODEN + 0.3, 1.45 - (i % 2) * 0.28, { glanz: true });
  });
  b.teil(zylinder(0.014, 0.014, 0.6, 4), W.holzHell, -1.85, BODEN + 0.45, 1.43, { rz: 0.35 });
  for (const px of [-2.1, -0.95]) b.teil(zylinder(0.03, 0.04, 1.3, 5), W.holzDunkel, px, BODEN + 0.65, 0.55);
  b.teil(quader(1.15, 0.015, 0.015), W.leinen, -1.52, BODEN + 1.25, 0.55, { keinSchatten: true });
  wehend(b, -1.52, BODEN + 1.25, 0.55, (u) => {
    [W.rot, W.blau, W.ocker, W.rot].forEach((f, i) => {
      u.teil(kasten(0.18, 0.42 + (i % 2) * 0.1, 0.04, 0.03), f, -0.39 + i * 0.26, -0.22 - (i % 2) * 0.05, 0);
    });
  }, { staerke: 0.18, tempo: 1.5 });
  // Schnitzplatz: Drachensteven auf Böcken, Späne, Klüpfel
  b.mit(1.5, BODEN, 1.35, 0.25, () => {
    for (const s of [-1, 1]) for (const q of [-1, 1]) b.teil(quader(0.05, 0.5, 0.05), W.holzDunkel, s * 0.35, 0.22, q * 0.1, { rx: -q * 0.35 });
    b.teil(zylinder(0.1, 0.12, 0.95, 8), W.holzHell, -0.05, 0.47, 0, { rz: Math.PI / 2 });
    drachenkopf(b, 0.36, 0.42, 0, 0, 1.25, W.holzHell);
    for (let i = 0; i < 9; i++) b.teil(kasten(0.07, 0.012, 0.035, 0.005), W.birke, -0.3 + ((i * 37) % 70) / 100, 0.012, 0.25 + ((i * 53) % 30) / 100, { ry: i * 1.3, keinSchatten: true });
    b.teil(zylinder(0.06, 0.06, 0.12, 8), W.holz, -0.35, 0.56, 0.03, { rz: Math.PI / 2 });
    b.teil(zylinder(0.016, 0.016, 0.2, 5), W.holz, -0.35, 0.56, 0.15, { rx: Math.PI / 2 });
  });
  rundschild(b, 0.95, BODEN + 0.22, 1.7, 0.2, 1, 0.2);
  rundschild(b, 0.62, BODEN + 0.2, 1.62, -0.3, 2, 0.18);
  // Bildstein: bemalt mit Schiff und Wellen
  b.mit(2.05, BODEN, 0.3, -0.7, () => {
    b.teil(kasten(0.55, 0.9, 0.14, 0.06), W.steinHell, 0, 0.45, 0);
    b.teil(zylinder(0.3, 0.3, 0.14, 12), W.steinHell, 0, 0.9, 0, { rx: Math.PI / 2 });
    b.teil(torus(0.24, 0.016), W.rot, 0, 0.9, 0.075, { keinSchatten: true });
    b.teil(kasten(0.32, 0.07, 0.012, 0.01), W.ocker, 0, 0.5, 0.075, { keinSchatten: true });
    b.teil(quader(0.016, 0.24, 0.012), W.ocker, 0, 0.64, 0.075, { keinSchatten: true });
    b.teil(quader(0.24, 0.16, 0.012), W.rot, 0, 0.68, 0.073, { keinSchatten: true });
    for (let i = 0; i < 4; i++) b.teil(quader(0.1, 0.02, 0.012), W.blau, -0.17 + i * 0.115, 0.38 + (i % 2) * 0.03, 0.075, { rz: i % 2 ? 0.3 : -0.3, keinSchatten: true });
    b.teil(quader(0.44, 0.02, 0.012), W.rot, 0, 0.2, 0.075, { keinSchatten: true });
    for (let i = 0; i < 3; i++) rune(b, -0.1 + i * 0.1, 0.9, 0.078, i + 1, W.blau, false, 0.9);
  });
  feuerschale(b, 0.5, BODEN, 0.65, { s: 0.75, h: 0.45 });
  kleintier(b, -0.9, 1.6, 'katze', W.fell, { y0: BODEN, ry: 2.2 });
  hof(b, rnd, 3);
  return { rauch: [l.rauch], hoehe: l.hoehe };
};

/** Drachenboot (Bug nach +x, Wasserlinie bei y = 0): Klinkerrumpf, Drachenkopf, Schilde an der Bordwand, gestreiftes Segel */
function drachenboot(u: Bausatz, o: { segel?: string | null; name?: boolean } = {}) {
  const segel = o.segel === undefined ? W.rot : o.segel;
  u.teil(kasten(1.5, 0.3, 0.6, 0.13), W.holz, 0, 0.1, 0);
  u.teil(kasten(1.54, 0.05, 0.64, 0.02), W.holzDunkel, 0, 0.26, 0);
  u.teil(kasten(1.47, 0.025, 0.625, 0.01), W.holzDunkel, 0, 0.13, 0, { keinSchatten: true });
  for (const s of [-1, 1]) {
    u.teil(kasten(0.52, 0.26, 0.44, 0.1), W.holz, s * 0.88, 0.2, 0, { rz: s * 0.45 });
    u.teil(kasten(0.5, 0.05, 0.46, 0.02), W.holzDunkel, s * 0.9, 0.33, 0, { rz: s * 0.45 });
    u.teil(kasten(0.12, 0.52, 0.1, 0.04), W.holzDunkel, s * 1.12, 0.52, 0, { rz: -s * 0.25 });
  }
  drachenkopf(u, 1.14, 0.7, 0, 0, 1.0);
  u.teil(torus(0.1, 0.035), W.holzDunkel, -1.24, 0.86, 0);
  for (let i = -2; i <= 2; i++) u.teil(quader(0.08, 0.03, 0.52), W.holzHell, i * 0.27, 0.2, 0);
  u.teil(zylinder(0.03, 0.045, 1.75, 6), W.holzDunkel, 0.05, 1.05, 0);
  u.teil(zylinder(0.022, 0.022, 1.3, 5), W.holzDunkel, 0.05, 1.86, 0, { rx: Math.PI / 2 });
  if (segel) for (let i = 0; i < 5; i++) u.teil(kasten(0.035, 1.0, 0.235, 0.008), i % 2 ? W.leinen : segel, 0.1, 1.34, -0.47 + i * 0.235, o.name ? { name: i % 2 ? 'dach2' : 'dach' } : {});
  for (const s of [-1, 1]) u.teil(zylinder(0.006, 0.006, 1.66, 3), W.leinen, 0.05 + s * 0.53, 1.25, 0, { rz: s * 0.68, keinSchatten: true });
  for (let i = -2; i <= 2; i++)
    for (const q of [-1, 1]) {
      u.teil(zylinder(0.1, 0.1, 0.025, 10), (i + 2) % 2 ? W.ocker : W.rot, i * 0.27, 0.25, q * 0.33, { rx: Math.PI / 2 });
      u.teil(kugel(0.03, 6, 4), W.holzDunkel, i * 0.27, 0.25, q * 0.35);
    }
  u.teil(quader(0.05, 0.5, 0.1), W.holzHell, -0.82, 0.08, 0.35, { rz: 0.25 });
}

/** Hafen = Steg mit Drachenboot: das Schiff wiegt sich am Bohlensteg, Stockfisch trocknet, das Leuchtfeuer brennt */
const hafen: Bauer = (b) => {
  b.teil(kasten(PLATZ, 0.14, PLATZ, 0.05), W.steinDunkel, 0, 0.07, 0);
  b.teil(kasten(PLATZ - 0.1, 0.16, PLATZ - 0.1, 0.04), W.erde, 0, 0.08, 0);
  b.teil(quader(PLATZ - 0.7, 0.02, 2.75), W.wasser, 0, 0.172, -0.78, { glanz: true, keinSchatten: true });
  // Kiesufer und Bohlenkai
  b.teil(kasten(PLATZ - 0.7, 0.22, 1.7, 0.03), '#a39478', 0, 0.11, 1.3);
  b.teil(kasten(PLATZ - 0.6, 0.1, 0.2, 0.03), W.holzDunkel, 0, 0.21, 0.47);
  for (let i = 0; i < 12; i++) b.teil(kasten(0.14 + (i % 3) * 0.05, 0.05, 0.12, 0.03), i % 2 ? W.stein : W.steinHell, -2.0 + i * 0.36, 0.2, 0.3 + (i % 2) * 0.04, { ry: i });
  for (let i = 0; i < 13; i++) b.teil(kasten(0.2, 0.04, 0.72, 0.008), i % 2 ? W.holzHell : W.holzGrau, -2.05 + i * 0.215, BODEN + 0.06, 0.93 + (i % 3) * 0.015);
  // Steg auf Pfählen
  for (let i = 0; i < 9; i++) b.teil(kasten(0.74, 0.05, 0.19, 0.008), i % 2 ? W.holzHell : W.holzGrau, -1.5 + (i % 2) * 0.015, BODEN + 0.09, 0.42 - i * 0.21);
  for (const pz of [0.3, -0.38, -1.05, -1.38])
    for (const s of [-1, 1]) {
      b.teil(zylinder(0.055, 0.065, 0.8 + (pz < -1 ? 0.2 : 0), 6), W.holzDunkel, -1.5 + s * 0.38, BODEN + 0.1 + (pz < -1 ? 0.1 : 0), pz);
      if (pz < -1) b.teil(torus(0.065, 0.02), W.leinen, -1.5 + s * 0.38, BODEN + 0.45, pz, { rx: Math.PI / 2 });
    }
  // Leuchtfeuer am Stegende
  b.teil(zylinder(0.05, 0.07, 1.5, 6), W.holzDunkel, -1.95, BODEN + 0.55, -1.55);
  b.teil(zylinder(0.17, 0.09, 0.14, 8), W.eisen, -1.95, BODEN + 1.36, -1.55);
  b.teil(zylinder(0.14, 0.14, 0.02, 8), W.glut, -1.95, BODEN + 1.435, -1.55, { leuchten: W.glut });
  flamme(b, -1.95, BODEN + 1.43, -1.55, { s: 1.4, licht: 2.6 });
  // Drachenboot und Ruderboot
  wippend(b, 0.62, 0.2, -1.0, (u) => drachenboot(u, { name: true }), { hub: 0.025, tempo: 1.1, schaukel: 0.035, ry: 0.08 });
  wippend(b, -0.6, 0.2, 0.0, (u) => {
    u.teil(kasten(0.66, 0.15, 0.28, 0.07), W.holzHell, 0, 0.04, 0);
    u.teil(kasten(0.5, 0.05, 0.18, 0.02), W.holzDunkel, 0, 0.1, 0);
    for (const s of [-1, 1]) u.teil(kasten(0.14, 0.14, 0.14, 0.05), W.holzHell, s * 0.34, 0.1, 0, { rz: s * 0.5 });
    for (const q of [-1, 1]) u.teil(quader(0.5, 0.02, 0.035), W.holzDunkel, 0.05, 0.14, q * 0.1, { ry: q * 0.15 });
  }, { hub: 0.03, tempo: 1.5, schaukel: 0.06, ry: 0.6 });
  // Fischerhütte, Trockengestell, Ware
  const l = langhaus(b, { w: 1.2, d: 0.9, h: 0.8, dachH: 0.75, x: 1.55, z: 1.05, y0: BODEN + 0.04, dach: W.gras, tuer: -0.22, fensterVorn: [0.32], fensterHinten: [0], koepfe: 0.7, rauch: 0.25, laden: W.blau, ueberstand: 0.16 });
  trockengestell(b, -0.25, BODEN + 0.06, 1.35, 0, 6, 1.15);
  fass(b, 0.62, BODEN + 0.06, 0.9, 0.95, W.holz, W.eisen);
  fass(b, 0.42, BODEN + 0.04, 1.6, 0.8, W.holzHell, W.eisen);
  b.mit(-1.15, BODEN + 0.04, 1.55, 0.3, () => {
    b.teil(kasten(0.36, 0.2, 0.28, 0.02), W.holzHell, 0, 0.1, 0);
    for (let i = 0; i < 5; i++) b.teil(ikosaeder(0.05, 0), W.bernstein, -0.1 + (i % 3) * 0.1, 0.22, -0.05 + Math.floor(i / 3) * 0.1, { glanz: true, flach: true });
  });
  b.teil(torus(0.13, 0.04), W.leinen, -0.85, BODEN + 0.12, 0.85, { rx: Math.PI / 2 });
  b.teil(torus(0.09, 0.035), W.leinen, -0.85, BODEN + 0.18, 0.85, { rx: Math.PI / 2 });
  // Netz zum Trocknen
  for (const px of [0.0, 0.85]) b.teil(zylinder(0.025, 0.03, 0.9, 5), W.holzGrau, px, BODEN + 0.5, 0.62);
  for (let i = 0; i < 5; i++) b.teil(quader(0.85, 0.008, 0.008), W.leinen, 0.425, BODEN + 0.35 + i * 0.12, 0.62, { keinSchatten: true });
  for (let i = 0; i < 8; i++) b.teil(quader(0.008, 0.5, 0.008), W.leinen, 0.06 + i * 0.105, BODEN + 0.59, 0.62, { rz: 0.2, keinSchatten: true });
  schild(b, 'HAFEN', -2.02, BODEN + 0.9, 0.75, 0.25, 0.6, 0.22, { grund: W.holzHell, schrift: W.dunkel, rahmen: W.holzDunkel });
  for (const s of [-1, 1]) b.teil(quader(0.045, 0.95, 0.045), W.holzDunkel, -2.02 + s * 0.24, BODEN + 0.47, 0.73 - s * 0.06);
  kleintier(b, -1.12, -1.38, 'taube', W.birke, { y0: BODEN + 0.7, s: 1.25, ry: 1, zweit: W.steinHell });
  return { rauch: [l.rauch], hoehe: 3.1 };
};

/** E284 – Schachhaus = Langhaus der Brettspieler: Spieltisch mit geschnitztem Brett (wie beim Hnefatafl), ein großer geschnitzter König und Turm, Schachbrett-Banner */
const schachhaus: Bauer = (b, _g, rnd) => {
  platz(b);
  const hx = -0.35;
  const hz = -1.0;
  const l = langhaus(b, { w: 2.8, d: 1.5, h: 1.15, dachH: 1.15, x: hx, z: hz, dach: W.gras, wandF: W.holz, tuer: 0.55, fensterVorn: [-0.75], koepfe: 1.0, rauch: -0.7, laden: W.blau, ueberstand: 0.2 });
  rundschild(b, hx + 1.15, BODEN + 0.62, hz + 0.76, 0, 3, 0.16);
  bohlenweg(b, hz + 0.95, hx + 0.55, 0.55);
  // Spieltisch: Bock-Tisch, darauf ein geschnitztes 8 × 8-Brett mit Rand wie beim Hnefatafl
  const tx = -0.85;
  const tz = 0.85;
  const feld = 0.13;
  b.mit(tx, BODEN, tz, 0, () => {
    for (const s of [-1, 1]) {
      b.teil(kasten(0.08, 0.4, 0.9, 0.02), W.holzDunkel, s * 0.5, 0.2, 0);
      b.teil(kasten(0.3, 0.05, 1.1, 0.01), W.holz, s * 0.85, 0.24, 0);
      for (const q of [-1, 1]) b.teil(quader(0.06, 0.22, 0.06), W.holzDunkel, s * 0.85, 0.11, q * 0.45);
      b.teil(kasten(0.32, 0.03, 0.7, 0.01), W.fell, s * 0.85, 0.28, 0.05, { keinSchatten: true });
    }
    b.teil(kasten(1.3, 0.06, 1.3, 0.02), W.holzHell, 0, 0.43, 0);
    b.teil(kasten(feld * 8 + 0.1, 0.04, feld * 8 + 0.1, 0.015), W.holzDunkel, 0, 0.48, 0);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) b.teil(quader(feld - 0.008, 0.015, feld - 0.008), (i + j) % 2 ? W.teer : W.birke, -3.5 * feld + i * feld, 0.505, -3.5 * feld + j * feld, { keinSchatten: true });
    const weiss = W.birke;
    const schwarz = W.holzDunkel;
    const stellung: [Parameters<typeof schachfigur>[1], number, number, string][] = [
      ['koenig', 4, 7, weiss], ['turm', 0, 7, weiss], ['springer', 5, 5, weiss], ['bauer', 3, 4, weiss], ['bauer', 4, 6, weiss], ['laeufer', 2, 5, weiss],
      ['koenig', 4, 0, schwarz], ['dame', 3, 0, schwarz], ['turm', 7, 0, schwarz], ['springer', 2, 2, schwarz], ['bauer', 4, 3, schwarz], ['bauer', 5, 1, schwarz],
    ];
    for (const [art, i, j, f] of stellung) schachfigur(b, art, -3.5 * feld + i * feld, 0.513, -3.5 * feld + j * feld, f, 0.46, f === schwarz ? Math.PI : 0);
    // Trinkhörner und ein Becher Met
    horn(b, 0.5, 0.46, 0.5, 0.4, 0.8);
    b.teil(zylinder(0.05, 0.04, 0.1, 8), W.holz, -0.52, 0.51, -0.5);
  });
  // Geschnitzter Riesen-König auf einem Baumstumpf, daneben ein Turm aus Birke
  b.teil(zylinder(0.32, 0.38, 0.24, 9), W.holz, 1.55, BODEN + 0.12, 0.55);
  b.teil(zylinder(0.3, 0.3, 0.01, 9), W.holzHell, 1.55, BODEN + 0.245, 0.55, { keinSchatten: true });
  schachfigur(b, 'koenig', 1.55, BODEN + 0.24, 0.55, W.holzHell, 2.4, 0.3);
  for (let i = 0; i < 3; i++) rune(b, 1.55 + Math.sin(0.3) * 0.25 - 0.05 + i * 0.05, BODEN + 0.7, 0.55 + Math.cos(0.3) * 0.25, i + 2, W.rot, false, 0.6);
  schachfigur(b, 'turm', 1.85, BODEN, -0.35, W.birke, 1.7, 0.2);
  schachfigur(b, 'springer', 1.95, BODEN, 1.5, W.holz, 1.3, -Math.PI / 2 - 0.3);
  // Banner mit Schachbrett weht am Mast, Rabe kreist, Feuerschale
  b.teil(zylinder(0.025, 0.04, 2.3, 6), W.holzDunkel, -2.0, BODEN + 1.15, 0.0);
  b.teil(kegel(0.04, 0.14, 6), W.gold, -2.0, BODEN + 2.37, 0.0, { metall: true });
  b.teil(quader(0.5, 0.035, 0.035), W.holzDunkel, -1.8, BODEN + 2.2, 0.0);
  wehend(b, -1.78, BODEN + 2.19, 0.0, (u) => {
    for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) u.teil(quader(0.13, 0.13, 0.016), (i + j) % 2 ? W.rot : W.leinen, -0.13 + i * 0.13, -0.08 - j * 0.13, 0);
    for (const q of [-1, 1]) u.teil(giebel(0.2, 0.14, 0.016), W.rot, q * 0.1, -0.6, 0, { rz: Math.PI });
  }, { staerke: 0.16, tempo: 1.5 });
  feuerschale(b, 0.5, BODEN, 1.65, { s: 0.75, h: 0.45 });
  kreisend(b, 1.55, BODEN + 2.6, 0.55, 0.9, (u) => rabeFlug(u, 1.1), { tempo: 0.6, hub: 0.15 });
  rabe(b, 1.85, BODEN + 0.88, -0.35, 1.2);
  kleintier(b, 0.35, 0.7, 'katze', W.fell, { y0: BODEN, ry: -0.8 });
  fass(b, -2.0, BODEN, 1.55, 0.85, W.holz, W.eisen);
  hof(b, rnd, 3);
  return { rauch: [l.rauch], hoehe: l.hoehe };
};

/** Speicher auf Stelzen (Stabbur) */
function stabbur(b: Bausatz, x: number, z: number, dach: string) {
  b.mit(x, BODEN, z, 0, () => {
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        b.teil(zylinder(0.07, 0.1, 0.55, 6), W.holzDunkel, sx * 0.32, 0.275, sz * 0.32);
        b.teil(kasten(0.26, 0.05, 0.26, 0.02), W.steinHell, sx * 0.32, 0.57, sz * 0.32);
      }
    b.teil(kasten(1.0, 0.1, 1.0, 0.02), W.holzDunkel, 0, 0.64, 0);
    wand(b, 0.85, 0.55, 0.85, W.holz, { y0: 0.68, r: 0.03 });
    wand(b, 1.06, 0.5, 1.06, W.holz, { y0: 1.22, r: 0.03 });
    for (let k = 0; k < 4; k++) b.mit(0, 0, 0, (k * Math.PI) / 2, () => bretter(b, 1.06, 0.5, 1.22, 0.53, 0));
    satteldach(b, 1.06, 1.06, 0.7, 1.72, dach, { ueberstand: 0.16, giebel: W.holz, first: W.holzDunkel });
    b.teil(kasten(0.3, 0.44, 0.04, 0.01), W.holzDunkel, 0, 0.92, 0.435);
    fenster(b, 0, 1.47, 0.53, 0, { w: 0.2, h: 0.2, rahmen: W.holzDunkel });
    leiter(b, 0, 0, 0.76, 0.8, 0, 0.35);
  });
}

/** Jedes weitere Gebäude: fünf deutlich verschiedene Höfe (fest aus rnd) */
const haus: Bauer = (b, g, rnd) => {
  platz(b);
  const art = Math.floor(rnd() * 5) % 5;
  const dach = [W.gras, W.schindel, W.stroh][Math.floor(rnd() * 3) % 3]!;
  const wf = [W.holz, W.holzGrau, W.teer, W.holzHell][Math.floor(rnd() * 4) % 4]!;
  const laden = [W.rot, W.blau, W.ocker][Math.floor(rnd() * 3) % 3]!;
  let hoehe = 3;
  let rauch = V(0, 3, 0);
  if (art === 0) {
    // breites Langhaus
    bohlenweg(b, 0.45, -0.6, 0.6);
    const l = langhaus(b, { w: 2.7 + rnd() * 0.5, d: 1.8, h: 1.2, z: -0.6, dach, wandF: wf, tuer: -0.6, fensterVorn: [0.5], koepfe: 1.0, laden, schilde: [1.1], ueberstand: 0.2 });
    hoehe = l.hoehe;
    rauch = l.rauch;
  } else if (art === 1) {
    // Giebel zur Straße
    bohlenweg(b, 1.0, 0, 0.6);
    b.mit(0, 0, -0.35, -Math.PI / 2, () => {
      const l = langhaus(b, { w: 2.6, d: 2.0, h: 1.25, dachH: 1.5, dach, wandF: wf, tuer: 'giebel', fensterVorn: [-0.6, 0.5], fensterHinten: [-0.6, 0.5], koepfe: 1.1, laden, ueberstand: 0.2 });
      hoehe = l.hoehe;
      rauch = V(-l.rauch.z, l.rauch.y, l.rauch.x - 0.35);
    });
    for (const s of [-1, 1]) rundschild(b, s * 0.62, BODEN + 1.0, 0.96, 0, s + 2);
  } else if (art === 2) {
    // Erdhaus: Sodenwälle, das Dach reicht fast bis zum Boden, hölzerner Eingangsgiebel
    bohlenweg(b, 1.05, 0, 0.6);
    const l = langhaus(b, { w: 2.7, d: 2.3, h: 0.7, dachH: 1.7, z: -0.5, dach: W.gras, wandF: W.grasDunkel, tuer: false, fensterVorn: [], fensterHinten: [], koepfe: 0.9, ueberstand: 0.12 });
    wand(b, 0.95, 1.05, 0.56, wf, { z: 0.72, r: 0.03 });
    b.teil(giebel(1.05, 0.52, 0.56), dunkler(wf, 0.03), 0, BODEN + 1.05, 0.72);
    for (const s of [-1, 1]) b.teil(kasten(0.78, 0.08, 0.7, 0.02), s < 0 ? W.gras : W.grasDunkel, s * 0.3, BODEN + 1.33, 0.72, { rz: -s * 0.78, name: 'dach2' });
    portal(b, 0, 1.0, 0, laden, BODEN, 0.44, 0.76);
    for (const s of [-1, 1]) {
      fenster(b, s * 0.95, BODEN + 0.45, 0.66, 0, { w: 0.24, h: 0.22, rahmen: W.holzDunkel, kreuz: true });
      fenster(b, s * 0.485, BODEN + 0.62, 0.72, (s * Math.PI) / 2, { w: 0.2, h: 0.24, rahmen: W.holzDunkel });
    }
    hoehe = l.hoehe;
    rauch = l.rauch;
  } else if (art === 3) {
    // Wohnhaus mit Stabbur
    bohlenweg(b, 0.45, -0.9, 0.6);
    const l = langhaus(b, { w: 2.1, d: 1.7, h: 1.2, x: -0.75, z: -0.6, dach, wandF: wf, tuer: -0.15, fensterVorn: [0.55], koepfe: 1.0, laden, ueberstand: 0.2 });
    stabbur(b, 1.45, -0.55, dach);
    hoehe = l.hoehe;
    rauch = l.rauch;
  } else {
    // Haus unterm Kielboot: Feldsteinmauern, als Dach ein umgedrehter Schiffsrumpf
    bohlenweg(b, 0.5, 0.55, 0.6);
    wand(b, 2.9, 1.0, 1.6, W.stein, { z: -0.5, sockel: W.steinDunkel, r: 0.08 });
    for (let i = 0; i < 9; i++) b.teil(kasten(0.3, 0.2, 0.06, 0.04), i % 2 ? W.steinHell : W.steinDunkel, -1.2 + (i % 5) * 0.6 + (i > 4 ? 0.3 : 0), BODEN + 0.35 + (i > 4 ? 0.3 : 0), 0.3);
    b.teil(kasten(3.4, 1.05, 1.95, 0.5), W.teer, 0, BODEN + 1.42, -0.5, { name: 'dach' });
    for (const yy of [1.2, 1.5]) b.teil(kasten(3.42, 0.03, 1.97 - (yy - 1.2) * 0.5, 0.012), W.holz, 0, BODEN + yy, -0.5, { keinSchatten: true });
    b.teil(kasten(3.3, 0.12, 0.1, 0.03), W.holzDunkel, 0, BODEN + 1.97, -0.5);
    for (const s of [-1, 1]) b.teil(kasten(0.6, 0.12, 0.1, 0.03), W.holzDunkel, s * 1.82, BODEN + 1.82, -0.5, { rz: -s * 0.75 });
    drachenkopf(b, 1.95, BODEN + 1.55, -0.5, 0, 0.9);
    portal(b, 0.55, 0.3, 0, laden, BODEN, 0.46, 0.78);
    luke(b, -0.65, BODEN + 0.6, 0.3, 0, laden);
    for (const fx of [-0.7, 0.7]) luke(b, fx, BODEN + 0.6, -1.3, Math.PI, laden);
    for (const s of [-1, 1]) fenster(b, s * 1.45, BODEN + 0.6, -0.5, (s * Math.PI) / 2, { w: 0.24, h: 0.26, rahmen: W.holzDunkel, kreuz: true });
    rauch = rauchfang(b, -0.8, BODEN + 1.98, -0.5);
    hoehe = BODEN + 2.5;
  }
  namensbrett(b, g.name.toUpperCase().slice(0, 14));
  // etwas Hofleben
  const extra = Math.floor(rnd() * 5) % 5;
  const ex = art === 1 ? 1.75 : 1.6;
  if (extra === 0) trockengestell(b, ex, BODEN, 1.4, 0.15, 4, 0.8);
  else if (extra === 1) fellrahmen(b, ex, BODEN, 1.3, -0.45, rnd() < 0.5 ? W.fell : W.fellDunkel);
  else if (extra === 2) {
    hackklotz(b, ex, BODEN, 1.4);
    for (let r = 0; r < 2; r++) for (let i = 0; i < 3 - r; i++) b.teil(zylinder(0.08, 0.08, 0.55, 6), i % 2 ? W.birke : W.holzHell, ex - 0.75 + i * 0.16 + r * 0.08, BODEN + 0.08 + r * 0.14, 1.55, { rx: Math.PI / 2 });
  } else if (extra === 3) {
    b.teil(zylinder(0.025, 0.03, 0.4, 5), W.holzDunkel, ex + 0.25, BODEN + 0.2, 1.25);
    kleintier(b, ex - 0.1, 1.4, rnd() < 0.5 ? 'ziege' : 'schaf', rnd() < 0.5 ? W.leinen : W.fell, { y0: BODEN, ry: 2.6, s: 1.2 });
  } else {
    feuerschale(b, ex, BODEN, 1.45, { s: 0.85 });
    fass(b, ex - 0.45, BODEN, 1.6, 0.85, W.holz, W.eisen);
  }
  hof(b, rnd, 4);
  return { rauch: [rauch], hoehe: hoehe + 0.2 };
};

/** Baustelle: Ständerwerk eines Langhauses, Dreibein mit schwebendem Balken, Sodenstapel und Absperrseil */
const baustelle: Bauer = (b, _g, rnd) => {
  platz(b, W.erde);
  b.teil(kasten(3.0, 0.18, 1.95, 0.04), W.stein, 0, BODEN + 0.09, -0.5);
  b.teil(kasten(2.72, 0.19, 1.66, 0.03), W.erde, 0, BODEN + 0.09, -0.5);
  for (const px of [-1.4, -0.47, 0.47, 1.4]) for (const sz of [-1, 1]) b.teil(quader(0.11, 1.2, 0.11), W.holzHell, px, BODEN + 0.78, -0.5 + sz * 0.87);
  for (const sz of [-1, 1]) b.teil(quader(3.0, 0.1, 0.11), W.holzHell, 0, BODEN + 1.4, -0.5 + sz * 0.87);
  for (const px of [-1.4, -0.47, 0.47])
    for (const s of [-1, 1]) b.teil(quader(0.08, 1.5, 0.08), W.holz, px, BODEN + 1.4 + 0.55, -0.5 + s * 0.46, { rx: -s * 0.7 });
  b.teil(quader(2.0, 0.08, 0.08), W.holz, -0.47, BODEN + 2.52, -0.5);
  for (let i = 0; i < 4; i++) b.teil(quader(0.03, 0.9 + (i % 2) * 0.2, 0.2), W.holzGrau, -1.46, BODEN + 0.65 + (i % 2) * 0.1, -1.15 + i * 0.22);
  leiter(b, -0.9, BODEN, 0.85, 1.55, 0, 0.3);
  // Dreibein hebt einen Balken
  for (let i = 0; i < 3; i++) {
    const a = (i * TAU) / 3 + 0.5;
    b.teil(quader(0.06, 2.6, 0.06), W.holzDunkel, 1.25 + Math.sin(a) * 0.35, BODEN + 1.25, -0.5 + Math.cos(a) * 0.35, { rz: Math.sin(a) * 0.27, rx: -Math.cos(a) * 0.27 });
  }
  pendelnd(b, 1.25, BODEN + 2.45, -0.5, (u) => {
    u.teil(zylinder(0.008, 0.008, 1.0, 3), W.leinen, 0, -0.5, 0);
    u.teil(quader(0.95, 0.1, 0.1), W.holzHell, 0, -1.05, 0, { ry: 0.5 });
  }, { winkel: 0.07, tempo: 0.9 });
  // Sodenstapel, Stämme, Sägebock, Hackklotz
  for (let i = 0; i < 4; i++) b.teil(kasten(0.5, 0.09, 0.34, 0.03), i % 2 ? W.gras : W.grasDunkel, 1.75, BODEN + 0.045 + i * 0.09, 1.0, { ry: i * 0.12 });
  for (let r = 0; r < 2; r++) for (let i = 0; i < 3 - r; i++) b.teil(zylinder(0.09, 0.09, 1.1, 6), i % 2 ? W.holz : W.holzHell, -1.55, BODEN + 0.09 + r * 0.16, 1.05 + i * 0.19 + r * 0.09, { rz: Math.PI / 2 });
  b.mit(0.3, BODEN, 1.3, 0.2, () => {
    for (const s of [-1, 1]) for (const q of [-1, 1]) b.teil(quader(0.04, 0.5, 0.04), W.holzDunkel, s * 0.3, 0.22, q * 0.09, { rx: -q * 0.4 });
    b.teil(zylinder(0.07, 0.07, 0.9, 6), W.birke, 0, 0.42, 0, { rz: Math.PI / 2 });
    b.teil(kasten(0.5, 0.1, 0.012, 0.004), W.eisenHell, 0.1, 0.52, 0, { rz: 0.5, metall: true });
  });
  hackklotz(b, 1.1, BODEN, 1.5);
  // Absperrseil mit roten Tuchfetzen
  for (const px of [-1.25, 0, 1.25]) b.teil(zylinder(0.03, 0.035, 0.55, 5), W.holzDunkel, px, BODEN + 0.27, 1.8);
  b.teil(quader(2.5, 0.015, 0.015), W.leinen, 0, BODEN + 0.5, 1.8, { keinSchatten: true });
  wehend(b, 0, BODEN + 0.5, 1.8, (u) => {
    for (let i = 0; i < 6; i++) u.teil(quader(0.07, 0.16, 0.01), W.rot, -1.0 + i * 0.4, -0.08, 0);
  }, { staerke: 0.3, tempo: 1.8 });
  namensbrett(b, 'IM BAU', -1.95, 1.45, 0.3, 0.8);
  hof(b, rnd, 3);
  return { rauch: [], hoehe: 2.9 };
};

const gebaeude: Record<GebaeudeArt, Bauer> = { rathaus, uni, bibliothek, post, marktplatz, corpshaus, bank, boerse, einkaufsladen, kirchturm, codehaus, atelier, hafen, schachhaus, haus, baustelle };

// ---- Deko -----------------------------------------------------------------------------------------------

/** fester Zufall aus dem Standort (Deko-Bauer mit eigenem Aussehen je Platz) */
function ortZufall(x: number, z: number) {
  let s = Math.abs(Math.round(x * 8) * 73856093 + Math.round(z * 8) * 19349663) % 2147483646 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
const birkenLaub = () => {
  const jz = jahreszeit();
  return jz === 'herbst' ? ['#e8c03a', '#d9a62e', '#f2d04e'] : jz === 'winter' ? ['#dfe8ee', '#c9d6de', '#eef3f6'] : jz === 'fruehling' ? ['#a5d86a', '#93cc5c', '#b4e07a'] : ['#8fc45a', '#7db850', '#9ccc66'];
};
const fichtenGruen = () => {
  const nf = nadelFarben();
  return jahreszeit() === 'winter' ? nf : { unten: ['#2f6b4a', '#2a5f44', '#356f50'], oben: ['#356f50', '#3d7a58', '#2f6b4a'] };
};

const deko: Record<DekoArt, DekoBauer> = {
  // kleines Langhaus (2 × 2 Felder)
  haeuschen: (b, x, z, ry) => {
    const rnd = ortZufall(x, z);
    const art = rnd();
    const tx = rnd() < 0.5 ? -0.28 : 0.28;
    b.mit(x, 0.03 - BODEN, z, ry, () => {
      langhaus(b, {
        w: 1.4 + rnd() * 0.15,
        d: 1.15,
        z: -0.12,
        h: 0.74,
        dachH: 0.85 + rnd() * 0.2,
        dach: art < 0.45 ? W.gras : art < 0.75 ? W.schindel : W.stroh,
        wandF: [W.holz, W.holzGrau, W.teer, W.holzHell][Math.floor(rnd() * 4) % 4]!,
        tuer: tx,
        fensterVorn: [-tx * 1.3],
        fensterHinten: [0],
        koepfe: 0.6,
        laden: [W.rot, W.blau, W.ocker][Math.floor(rnd() * 3) % 3]!,
        ueberstand: 0.16,
        rauch: -tx,
      });
      if (rnd() < 0.5) fass(b, 0.82, BODEN, 0.62, 0.7, W.holz, W.eisen);
      else rundschild(b, -tx * 1.3, BODEN + 0.2, 0.62, 0.1, Math.floor(rnd() * 6), 0.15);
    });
  },
  // Birke: weißer Stamm mit dunklen Narben, lichtes Laub
  baum: (b, x, z, _ry, rnd) => {
    const laub = birkenLaub();
    b.mit(x, 0, z, rnd() * 6, () => {
      b.teil(zylinder(0.05, 0.085, 1.15, 6), W.birke, 0, 0.57, 0, { rz: 0.04 });
      for (let i = 0; i < 4; i++) b.teil(quader(0.07, 0.025, 0.02), W.dunkel, (i % 2 ? 1 : -1) * 0.02, 0.2 + i * 0.22, 0.06 - (i % 2) * 0.12, { keinSchatten: true });
      b.teil(zylinder(0.02, 0.035, 0.4, 5), W.birke, 0.13, 1.0, 0, { rz: -0.9 });
      b.teil(ikosaeder(0.4, 1), laub[Math.floor(rnd() * laub.length) % laub.length]!, 0, 1.45, 0, { flach: true, sy: 1.15 });
      b.teil(ikosaeder(0.28, 1), laub[Math.floor(rnd() * laub.length) % laub.length]!, 0.26, 1.2, 0.1, { flach: true });
      b.teil(ikosaeder(0.25, 1), laub[Math.floor(rnd() * laub.length) % laub.length]!, -0.22, 1.25, -0.12, { flach: true });
      b.teil(ikosaeder(0.2, 1), laub[0]!, 0.05, 1.82, 0.02, { flach: true });
    }, 0.9 + rnd() * 0.35);
  },
  // hohe Fichte mit vier Etagen
  tanne: (b, x, z, _ry, rnd) => {
    const nf = fichtenGruen();
    b.mit(x, 0, z, rnd() * 6, () => {
      b.teil(zylinder(0.06, 0.1, 0.45, 6), W.holzDunkel, 0, 0.22, 0);
      for (let i = 0; i < 4; i++) b.teil(kegel(0.5 - i * 0.11, 0.7, 7), (i >= 2 ? nf.oben : nf.unten)[i % 3]!, 0, 0.7 + i * 0.4, 0, { flach: true });
    }, 0.95 + rnd() * 0.4);
  },
  // Heidelbeerbusch
  busch: (b, x, z, _ry, rnd) => {
    for (let i = 0; i < 3; i++) {
      const px = x + (rnd() - 0.5) * 0.4;
      const pz = z + (rnd() - 0.5) * 0.4;
      b.teil(ikosaeder(0.2 + rnd() * 0.08, 1), i % 2 ? W.grasDunkel : '#4a7040', px, 0.16, pz, { flach: true, sy: 0.8 });
      for (let k = 0; k < 3; k++) b.teil(kugel(0.028, 5, 4), W.blau, px + Math.sin(k * 2.1 + i) * 0.15, 0.24 + (k % 2) * 0.05, pz + Math.cos(k * 2.1 + i) * 0.15);
    }
  },
  // Heidekraut zwischen Feldsteinen
  blumen: (b, x, z, ry, rnd) =>
    b.mit(x, 0, z, ry, () => {
      for (let i = 0; i < 9; i++) b.teil(kasten(0.16, 0.09, 0.12, 0.04), i % 2 ? W.stein : W.steinHell, Math.cos((i * TAU) / 9) * 0.46, 0.04, Math.sin((i * TAU) / 9) * 0.46, { ry: i });
      const bunt = ['#b07ac8', '#c890d8', '#e8e2f0', '#f2d04e', '#9a66b8'];
      for (let i = 0; i < 11; i++) {
        const a = rnd() * TAU;
        const r = rnd() * 0.34;
        b.teil(kegel(0.07, 0.2, 5), W.grasDunkel, Math.cos(a) * r, 0.1, Math.sin(a) * r, { flach: true });
        b.teil(kegel(0.045, 0.14, 5), bunt[Math.floor(rnd() * bunt.length) % bunt.length]!, Math.cos(a) * r, 0.24, Math.sin(a) * r, { flach: true });
      }
    }),
  // Feuerkorb auf geschnitztem Pfahl
  laterne: (b, x, z) => {
    b.teil(kasten(0.24, 0.1, 0.24, 0.03), W.steinDunkel, x, 0.05, z);
    b.teil(zylinder(0.04, 0.055, 1.15, 6), W.holzDunkel, x, 0.62, z);
    for (const yy of [0.4, 0.9]) b.teil(zylinder(0.062, 0.062, 0.045, 6), W.ocker, x, yy, z);
    b.teil(zylinder(0.13, 0.07, 0.14, 8), W.eisen, x, 1.25, z);
    b.teil(zylinder(0.105, 0.105, 0.02, 8), W.glut, x, 1.325, z, { leuchten: W.glut });
    flamme(b, x, 1.32, z, { s: 1.05, licht: 2.0 });
  },
  // Spaltbohlen-Bank mit Fell
  bank: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(0.95, 0.08, 0.32, 0.03), W.holz, 0, 0.3, 0);
      for (const s of [-1, 1]) {
        b.teil(zylinder(0.11, 0.12, 0.27, 7), W.holzDunkel, s * 0.34, 0.135, 0);
        b.teil(kasten(0.06, 0.34, 0.3, 0.02), W.holzDunkel, s * 0.48, 0.42, 0);
        b.teil(kugel(0.04, 6, 5), W.ocker, s * 0.48, 0.62, 0);
      }
      b.teil(kasten(0.4, 0.035, 0.34, 0.02), W.fell, -0.1, 0.355, 0.0, { ry: 0.1 });
    }),
  // Ziehbrunnen mit Sodendach, der Eimer pendelt
  brunnen: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(zylinder(0.38, 0.43, 0.38, 10), W.stein, 0, 0.19, 0, { flach: true });
      for (let i = 0; i < 8; i++) b.teil(kasten(0.2, 0.09, 0.15, 0.04), i % 2 ? W.steinHell : W.steinDunkel, Math.cos((i * TAU) / 8) * 0.37, 0.41, Math.sin((i * TAU) / 8) * 0.37, { ry: -(i * TAU) / 8 + Math.PI / 2 });
      b.teil(zylinder(0.3, 0.3, 0.02, 10), W.wasser, 0, 0.35, 0, { glanz: true });
      for (const s of [-1, 1]) b.teil(kasten(0.07, 1.05, 0.07, 0.02), W.holzDunkel, s * 0.42, 0.72, 0);
      b.teil(zylinder(0.035, 0.035, 0.9, 6), W.holz, 0, 1.02, 0, { rz: Math.PI / 2 });
      for (const s of [-1, 1]) b.teil(kasten(1.05, 0.07, 0.4, 0.02), s < 0 ? W.gras : W.grasDunkel, 0, 1.3, s * 0.15, { rx: s * 0.55 });
      pendelnd(b, 0.05, 1.02, 0, (u) => {
        u.teil(zylinder(0.007, 0.007, 0.42, 4), W.leinen, 0, -0.21, 0);
        u.teil(zylinder(0.07, 0.055, 0.12, 8), W.holzHell, 0, -0.47, 0);
      }, { winkel: 0.1, tempo: 1.3, achse: 'x' });
    }),
  // bemooster Findling, manchmal mit eingeritzter Rune
  felsen: (b, x, z, _ry, rnd) => {
    felsen(b, x, z, 1 + rnd() * 0.4, rnd, [W.stein, W.steinDunkel, W.steinHell]);
    b.teil(ikosaeder(0.16, 0), W.grasDunkel, x + 0.05, 0.26, z - 0.02, { flach: true, sy: 0.35 });
    if (rnd() < 0.4) b.mit(x - 0.02, 0.2, z + 0.26, 0, () => rune(b, 0, 0, 0, Math.floor(rnd() * 6), W.rot, false, 1.2));
  },
  // Reisigwall mit Beeren
  hecke: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(FELD * 0.98, 0.42, 0.38, 0.14), '#4a7040', 0, 0.22, 0);
      b.teil(kasten(FELD * 0.72, 0.14, 0.3, 0.06), W.grasDunkel, 0.05, 0.47, 0);
      for (let i = -2; i <= 2; i++) b.teil(zylinder(0.025, 0.03, 0.62, 5), W.holzGrau, i * 0.28, 0.31, 0.02);
      for (let i = 0; i < 7; i++) b.teil(kugel(0.03, 5, 4), i % 2 ? W.rot : W.blau, -0.5 + i * 0.17, 0.3 + (i % 3) * 0.09, 0.19 - (i % 2) * 0.38);
    }),
  // Vorratshütte mit Sodendach und Fellen
  schuppen: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(0.95, 0.62, 0.8, 0.03), W.holz, 0, 0.31, 0);
      bretter(b, 0.95, 0.62, 0, 0.4, 0);
      for (const sx of [-1, 1]) b.teil(kasten(0.09, 0.66, 0.09, 0.02), W.holzDunkel, sx * 0.47, 0.33, 0.4);
      b.teil(kasten(0.34, 0.46, 0.035, 0.01), W.holzDunkel, -0.15, 0.24, 0.41);
      b.teil(kasten(1.12, 0.12, 0.62, 0.03), W.gras, 0, 0.74, 0.22, { rx: 0.55 });
      b.teil(kasten(1.12, 0.12, 0.62, 0.03), W.grasDunkel, 0, 0.74, -0.22, { rx: -0.55 });
      b.teil(kasten(1.18, 0.08, 0.1, 0.03), W.holzDunkel, 0, 0.94, 0);
      b.teil(kasten(0.24, 0.34, 0.03, 0.07), W.fell, 0.25, 0.36, 0.42);
    }),
  // Skigard: schräge Spaltlatten zwischen Pfostenpaaren
  zaun: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      for (const px of [-0.42, 0.0, 0.42]) for (const q of [-1, 1]) b.teil(zylinder(0.022, 0.028, 0.62, 5), W.holzGrau, px, 0.31, q * 0.035);
      for (let k = 0; k < 5; k++) b.teil(quader(FELD * 1.02, 0.035, 0.03), k % 2 ? W.holzHell : W.holzGrau, 0, 0.14 + k * 0.1, 0, { rz: 0.16 });
    }),
  // Palisadenstück aus angespitzten Stämmen
  mauer: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      for (let i = 0; i < 6; i++) {
        const h = 0.74 + ((i * 3) % 4) * 0.045;
        const px = -FELD / 2 + (i + 0.5) * (FELD / 6);
        b.teil(zylinder(0.095, 0.105, h, 6), i % 2 ? W.holz : W.holzDunkel, px, h / 2, 0);
        b.teil(kegel(0.095, 0.2, 6), W.holzHell, px, h + 0.1, 0);
      }
      b.teil(quader(FELD, 0.07, 0.05), W.holzDunkel, 0, 0.5, 0.1);
    }),
  // Rabenpfahl: Botenkästchen unter einem Dächlein, obenauf sitzt ein Rabe
  briefkasten: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(zylinder(0.04, 0.055, 0.82, 6), W.holzDunkel, 0, 0.41, 0);
      b.teil(kasten(0.34, 0.24, 0.24, 0.03), W.holzHell, 0, 0.92, 0);
      b.teil(kasten(0.2, 0.035, 0.02, 0.008), W.dunkel, 0, 0.97, 0.125);
      for (const s of [-1, 1]) b.teil(kasten(0.26, 0.035, 0.32, 0.01), W.schindel, s * 0.1, 1.1, 0, { rz: -s * 0.5 });
      b.teil(zylinder(0.04, 0.04, 0.02, 8), W.rot, 0, 0.87, 0.125, { rx: Math.PI / 2 });
      b.teil(zylinder(0.03, 0.03, 0.2, 6), W.leinen, 0.2, 0.86, 0.05, { rx: Math.PI / 2 });
      // Rabe
      b.teil(kugel(0.06, 6, 5), W.rabe, 0, 1.25, 0, { sx: 1.35 });
      b.teil(kugel(0.04, 6, 5), W.rabe, 0.07, 1.31, 0);
      b.teil(kegel(0.015, 0.06, 4), W.rabe, 0.13, 1.305, 0, { rz: -Math.PI / 2 });
      b.teil(kasten(0.1, 0.012, 0.05, 0.004), W.rabe, -0.1, 1.23, 0, { rz: 0.3 });
    }),
  // Holzbottich mit Kräutern
  kuebel: (b, x, z) => {
    b.teil(zylinder(0.19, 0.16, 0.26, 9), W.holz, x, 0.13, z);
    for (const yy of [0.06, 0.2]) b.teil(zylinder(0.195, 0.185, 0.025, 9), W.eisen, x, yy, z);
    b.teil(ikosaeder(0.19, 1), W.grasDunkel, x, 0.34, z, { flach: true, sy: 0.8 });
    for (let i = 0; i < 4; i++) b.teil(kegel(0.03, 0.16, 4), i % 2 ? '#b07ac8' : '#f2d04e', x + Math.sin(i * 1.6) * 0.09, 0.5, z + Math.cos(i * 1.6) * 0.09, { flach: true });
  },
  // Birkenscheite und der Hackklotz
  holzstapel: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      for (let r = 0; r < 3; r++)
        for (let i = 0; i < 4 - r; i++) {
          b.teil(zylinder(0.09, 0.09, 0.8, 7), (i + r) % 2 ? W.birke : W.holzHell, -0.27 + i * 0.18 + r * 0.09, 0.09 + r * 0.16, 0, { rx: Math.PI / 2 });
          b.teil(zylinder(0.07, 0.07, 0.81, 7), W.holzHell, -0.27 + i * 0.18 + r * 0.09, 0.09 + r * 0.16, 0, { rx: Math.PI / 2 });
        }
      for (const s of [-1, 1]) b.teil(quader(0.04, 0.6, 0.04), W.holzDunkel, s * 0.48, 0.3, 0);
      hackklotz(b, 0.42, 0, 0.42);
    }),
  // Wegweiser mit Drachenkopf
  wegweiser: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(zylinder(0.045, 0.06, 1.35, 6), W.holzDunkel, 0, 0.67, 0);
      drachenkopf(b, 0, 1.28, 0, 0, 0.5);
      schild(b, 'THING →', 0.22, 1.1, 0.05, 0, 0.62, 0.18, { grund: W.holzHell, schrift: W.dunkel, rahmen: W.holzDunkel });
      schild(b, '← FJORD', -0.22, 0.84, 0.05, 0, 0.62, 0.18, { grund: W.holzHell, schrift: W.dunkel, rahmen: W.holzDunkel });
      b.teil(kasten(0.2, 0.08, 0.16, 0.03), W.stein, 0.05, 0.04, 0.08);
    }),
  // Klotzbeute: ausgehöhlter Stamm mit Sodendeckel, daneben ein Honigtopf
  bienenstock: (b, x, z) => {
    b.teil(kasten(0.4, 0.06, 0.4, 0.02), W.steinDunkel, x, 0.03, z);
    b.teil(zylinder(0.19, 0.2, 0.62, 9), W.holz, x, 0.37, z);
    for (const yy of [0.2, 0.52]) b.teil(zylinder(0.2, 0.205, 0.03, 9), W.holzDunkel, x, yy, z);
    b.teil(kegel(0.27, 0.22, 9), W.gras, x, 0.79, z, { flach: true });
    b.teil(quader(0.1, 0.035, 0.02), W.dunkel, x, 0.3, z + 0.2);
    b.teil(zylinder(0.07, 0.06, 0.1, 8), '#b5653a', x + 0.3, 0.05, z + 0.15);
    b.teil(zylinder(0.055, 0.055, 0.015, 8), W.bernstein, x + 0.3, 0.105, z + 0.15, { glanz: true });
  },
  // Weiher mit Schilf und Ente
  teich: (b, x, z, ry, rnd) => {
    b.teil(zylinder(0.56, 0.6, 0.06, 12), W.erde, x, 0.03, z);
    b.teil(zylinder(0.48, 0.48, 0.02, 12), W.wasser, x, 0.065, z, { glanz: true });
    for (let i = 0; i < 7; i++) b.teil(kasten(0.15, 0.08, 0.12, 0.04), i % 2 ? W.stein : W.steinHell, x + Math.cos(i * 0.9 + 1) * 0.53, 0.06, z + Math.sin(i * 0.9 + 1) * 0.53, { ry: i });
    for (let i = 0; i < 5; i++) {
      b.teil(zylinder(0.01, 0.012, 0.42 + (i % 2) * 0.1, 4), W.grasDunkel, x - 0.38 + i * 0.05, 0.24, z + 0.22 + (i % 2) * 0.05, { keinSchatten: true });
      if (i % 2) b.teil(zylinder(0.02, 0.02, 0.1, 5), W.fellDunkel, x - 0.38 + i * 0.05, 0.48, z + 0.27);
    }
    kleintier(b, x + 0.1, z - 0.05, 'ente', W.fell, { y0: -0.02, ry: ry + rnd() * 3, s: 0.9 });
  },
  // Fliegenpilze am Baumstumpf
  pilze: (b, x, z, _ry, rnd) => {
    b.teil(zylinder(0.13, 0.16, 0.16, 7), W.holzGrau, x, 0.08, z);
    b.teil(zylinder(0.11, 0.11, 0.01, 7), W.holzHell, x, 0.162, z, { keinSchatten: true });
    for (let i = 0; i < 4; i++) {
      const a = rnd() * TAU;
      const px = x + Math.cos(a) * (0.22 + rnd() * 0.12);
      const pz = z + Math.sin(a) * (0.22 + rnd() * 0.12);
      const s = 0.7 + rnd() * 0.6;
      b.teil(zylinder(0.028 * s, 0.038 * s, 0.14 * s, 6), W.leinen, px, 0.07 * s, pz);
      b.teil(halbkugel(0.09 * s, 9), i % 3 ? W.rot : '#b5653a', px, 0.13 * s, pz, { sy: 0.8 });
      if (i % 3) for (let k = 0; k < 3; k++) b.teil(kugel(0.012 * s, 4, 3), W.leinen, px + Math.sin(k * 2.1) * 0.045 * s, 0.185 * s, pz + Math.cos(k * 2.1) * 0.045 * s);
    }
  },
  // Heureiter: Heu trocknet auf dem Stangengerüst
  heuballen: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      for (const px of [-0.42, 0, 0.42]) b.teil(zylinder(0.025, 0.03, 0.95, 5), W.holzGrau, px, 0.47, 0);
      for (let k = 0; k < 3; k++) {
        b.teil(quader(FELD * 0.92, 0.025, 0.025), W.holzGrau, 0, 0.3 + k * 0.26, 0);
        b.teil(kasten(FELD * 0.86, 0.2, 0.2 - k * 0.02, 0.08), k % 2 ? dunkler(W.stroh, 0.05) : W.stroh, 0, 0.24 + k * 0.26, 0);
      }
      b.teil(quader(0.03, 0.95, 0.03), W.holzHell, 0.62, 0.45, 0.16, { rz: 0.22 });
    }),
};

// ---- Figuren --------------------------------------------------------------------------------------------

const HAAR = { blond: '#d9b662', rot: '#b5562a', braun: '#6a4326', grau: '#b9b4a8', schwarz: '#2a2420', weiss: '#e8e4d8' };
const HAARE = [HAAR.blond, HAAR.rot, HAAR.braun, HAAR.schwarz, HAAR.grau];
const textZahl = (s: string) => {
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 9973;
  return h;
};

function haare(t: FigurTeile, teil: FigurTeil, farbe: string, o: { lang?: boolean; zoepfe?: boolean; knoten?: boolean } = {}) {
  teil(t.kopf, halbkugel(0.183, 12), farbe, 0, 0.012, -0.014);
  teil(t.kopf, kasten(0.31, o.lang ? 0.32 : 0.17, 0.11, 0.045), farbe, 0, o.lang ? -0.12 : -0.045, -0.115);
  if (o.zoepfe)
    for (const s of [-1, 1]) {
      teil(t.kopf, zylinder(0.036, 0.026, 0.3, 6), farbe, s * 0.155, -0.21, 0.03);
      teil(t.kopf, kugel(0.03, 6, 4), W.rot, s * 0.155, -0.37, 0.03);
    }
  if (o.knoten) teil(t.kopf, kugel(0.075, 8, 6), farbe, 0, 0.1, -0.16);
}
function bart(t: FigurTeile, teil: FigurTeil, farbe: string, o: { lang?: boolean; zopf?: boolean } = {}) {
  teil(t.kopf, kasten(0.25, o.lang ? 0.21 : 0.13, 0.11, 0.05), farbe, 0, o.lang ? -0.155 : -0.115, 0.1);
  teil(t.kopf, kasten(0.16, 0.04, 0.05, 0.018), farbe, 0, -0.04, 0.162);
  for (const s of [-1, 1]) teil(t.kopf, kasten(0.05, 0.15, 0.1, 0.02), farbe, s * 0.145, -0.05, 0.06);
  if (o.zopf) {
    teil(t.kopf, zylinder(0.03, 0.018, 0.14, 6), farbe, 0, -0.31, 0.13);
    teil(t.kopf, kugel(0.022, 6, 4), W.gold, 0, -0.39, 0.13, { metall: true });
  }
}
/** Spangenhelm – ohne Hörner */
function helm(t: FigurTeile, teil: FigurTeil, brille: boolean) {
  teil(t.kopf, halbkugel(0.19, 12), W.eisenHell, 0, 0.06, 0, { metall: true });
  teil(t.kopf, zylinder(0.196, 0.196, 0.04, 12), W.gold, 0, 0.07, 0, { metall: true });
  teil(t.kopf, kasten(0.035, 0.03, 0.39, 0.01), W.gold, 0, 0.245, 0, { metall: true });
  teil(t.kopf, quader(0.035, 0.15, 0.03), W.eisenHell, 0, 0.0, 0.185, { metall: true });
  teil(t.kopf, kegel(0.035, 0.07, 6), W.gold, 0, 0.285, 0, { metall: true });
  if (brille) for (const s of [-1, 1]) teil(t.kopf, torus(0.045, 0.01), W.gold, s * 0.065, 0.03, 0.172, { metall: true });
  teil(t.kopf, kasten(0.33, 0.16, 0.1, 0.03), W.eisen, 0, -0.06, -0.125);
}
function guertel(t: FigurTeile, teil: FigurTeil, farbe = W.fellDunkel) {
  teil(t.koerper, kasten(0.345, 0.055, 0.245, 0.02), farbe, 0, 0.42, 0);
  teil(t.koerper, kasten(0.06, 0.07, 0.02, 0.008), W.gold, 0, 0.42, 0.125, { metall: true });
}
/** Tunika: Schoß bis über die Oberschenkel, Borten an Saum und Hals */
function tunika(t: FigurTeile, teil: FigurTeil, farbe: string, borte: string) {
  teil(t.koerper, kasten(0.335, 0.13, 0.235, 0.03), farbe, 0, 0.33, 0);
  teil(t.koerper, kasten(0.34, 0.035, 0.24, 0.012), borte, 0, 0.285, 0);
  teil(t.koerper, kasten(0.16, 0.035, 0.03, 0.01), borte, 0, 0.715, 0.1);
  teil(t.koerper, quader(0.035, 0.12, 0.012), borte, 0, 0.65, 0.112);
  for (const a of t.arme) teil(a, kasten(0.1, 0.035, 0.11, 0.012), borte, 0, -0.26, 0);
}
function wadenwickel(t: FigurTeile, teil: FigurTeil, farbe = W.leinen) {
  for (const bein of t.beine) {
    teil(bein, kasten(0.118, 0.11, 0.128, 0.03), farbe, 0, -0.23, 0);
    teil(bein, quader(0.12, 0.012, 0.13), W.fellDunkel, 0, -0.21, 0);
    teil(bein, quader(0.12, 0.012, 0.13), W.fellDunkel, 0, -0.255, 0);
  }
}
function umhang(t: FigurTeile, teil: FigurTeil, farbe: string, lang = 0.58) {
  teil(t.koerper, kasten(0.39, lang, 0.05, 0.02), farbe, 0, 0.73 - lang / 2, -0.14, { rx: 0.08 });
}
function armschild(t: FigurTeile, teil: FigurTeil, f1: string, f2: string, muster = 0, r = 0.17) {
  const a = t.arme[0]!;
  teil(a, zylinder(r, r, 0.03, 12), f1, -0.075, -0.18, 0.02, { rz: Math.PI / 2 });
  teil(a, zylinder(r + 0.012, r + 0.012, 0.016, 12), W.eisen, -0.07, -0.18, 0.02, { rz: Math.PI / 2 });
  teil(a, kugel(0.05, 8, 6), W.eisenHell, -0.095, -0.18, 0.02, { metall: true });
  teil(a, quader(0.012, r * 1.8, 0.045), f2, -0.093, -0.18, 0.02, { rx: muster % 2 ? 0.78 : 0 });
  if (muster % 3) teil(a, quader(0.012, 0.045, r * 1.8), f2, -0.093, -0.18, 0.02, { rx: muster % 2 ? 0.78 : 0 });
}
function handaxt(t: FigurTeile, teil: FigurTeil, lang = 0.56) {
  const a = t.arme[1]!;
  teil(a, zylinder(0.016, 0.019, lang, 5), W.holzHell, 0.02, -0.43 + lang / 2, 0.09);
  teil(a, kasten(0.025, 0.13, 0.15, 0.01), W.eisenHell, 0.02, -0.43 + lang - 0.1, 0.17, { metall: true });
  teil(a, kasten(0.02, 0.18, 0.03, 0.008), W.eisenHell, 0.02, -0.43 + lang - 0.1, 0.245, { metall: true });
}

/** Bürgermeister = Jarl: Pelzumhang, goldener Stirnreif, geflochtener Bart, Rabenstab */
const jarl = (): Kostuem => ({
  hemd: '#8a2a2a',
  hose: '#3a3340',
  schuhe: W.fellDunkel,
  ohneMund: true,
  ohneGegenstand: true,
  extras: (t, teil) => {
    haare(t, teil, HAAR.blond, { lang: true });
    bart(t, teil, HAAR.blond, { lang: true, zopf: true });
    for (const s of [-1, 1]) teil(t.kopf, kasten(0.07, 0.022, 0.03, 0.008), HAAR.blond, s * 0.06, 0.075, 0.158, { rz: -s * 0.2 });
    // Stirnreif mit Stein
    teil(t.kopf, zylinder(0.186, 0.186, 0.04, 14), W.gold, 0, 0.1, -0.005, { metall: true });
    teil(t.kopf, kugel(0.028, 6, 5), W.bernstein, 0, 0.1, 0.18, { glanz: true });
    for (const s of [-1, 1]) teil(t.kopf, kegel(0.02, 0.05, 4), W.gold, s * 0.07, 0.14, 0.168, { metall: true });
    tunika(t, teil, '#8a2a2a', W.gold);
    guertel(t, teil);
    wadenwickel(t, teil, '#c9bfa8');
    // Pelzumhang mit Fibel
    umhang(t, teil, W.fellDunkel, 0.64);
    teil(t.koerper, kasten(0.36, 0.5, 0.03, 0.02), W.fell, 0, 0.43, -0.165, { rx: 0.08 });
    teil(t.koerper, kasten(0.47, 0.12, 0.35, 0.055), W.fell, 0, 0.745, 0);
    for (const s of [-1, 1]) teil(t.koerper, kugel(0.085, 8, 6), W.fell, s * 0.2, 0.74, 0);
    teil(t.koerper, zylinder(0.04, 0.04, 0.02, 8), W.gold, 0.13, 0.74, 0.17, { rx: Math.PI / 2, metall: true });
    // Halsring, Armreife
    teil(t.koerper, torus(0.075, 0.014), W.gold, 0, 0.7, 0.075, { rx: 1.1, metall: true });
    for (const a of t.arme) teil(a, zylinder(0.06, 0.06, 0.035, 8), W.gold, 0, -0.2, 0, { metall: true });
    // Schwert am Gürtel
    teil(t.koerper, quader(0.04, 0.36, 0.03), W.fellDunkel, -0.2, 0.26, -0.05, { rx: 0.45 });
    teil(t.koerper, quader(0.035, 0.035, 0.13), W.gold, -0.2, 0.42, 0.03, { metall: true });
    teil(t.koerper, kugel(0.03, 6, 5), W.gold, -0.2, 0.5, 0.07, { metall: true });
    // Rabenstab in der Rechten
    const a = t.arme[1]!;
    teil(a, zylinder(0.016, 0.02, 0.92, 6), W.holzDunkel, 0.02, -0.06, 0.09);
    for (const yy of [0.2, 0.32]) teil(a, zylinder(0.026, 0.026, 0.025, 6), W.gold, 0.02, yy, 0.09, { metall: true });
    teil(a, kugel(0.05, 6, 5), W.rabe, 0.02, 0.45, 0.09);
    teil(a, kugel(0.034, 6, 5), W.rabe, 0.02, 0.5, 0.13);
    teil(a, kegel(0.014, 0.05, 4), W.gold, 0.02, 0.495, 0.18, { rx: Math.PI / 2, metall: true });
    for (const s of [-1, 1]) teil(a, kasten(0.012, 0.05, 0.1, 0.004), W.rabe, 0.02 + s * 0.045, 0.46, 0.05, { rz: s * 0.4 });
  },
});

/** Agent = Krieger: Spangenhelm ohne Hörner, Rundschild, Axt. api = blau, Abo = rostrot; Helfer tragen Horn und Banner */
const krieger = (o: { motor: string; helfer: boolean; gebaeude: string }): Kostuem => {
  const api = o.motor === 'api';
  const farbe = api ? '#2f66a8' : '#c2552a';
  const zweit = api ? W.leinen : W.ocker;
  const n = textZahl(o.gebaeude);
  const g = o.gebaeude.toLowerCase();
  const schmied = g.includes('code');
  const bote = g.includes('post');
  const gelehrt = g.includes('uni') || g.includes('biblio');
  const mitBart = n % 3 !== 2;
  return {
    hemd: farbe,
    hose: '#5a4a3a',
    schuhe: W.fellDunkel,
    ohneMund: mitBart,
    ohneGegenstand: true,
    extras: (t, teil) => {
      helm(t, teil, n % 2 === 0);
      if (mitBart) bart(t, teil, HAARE[n % 4]!, { lang: n % 2 === 1, zopf: n % 4 === 1 });
      else for (const s of [-1, 1]) teil(t.kopf, zylinder(0.03, 0.022, 0.26, 6), HAARE[n % 4]!, s * 0.15, -0.2, 0.04);
      // Kettenhemd unter der Tunika, Borte, Gürtel
      teil(t.koerper, kasten(0.335, 0.13, 0.235, 0.03), W.eisen, 0, 0.33, 0);
      teil(t.koerper, kasten(0.34, 0.04, 0.24, 0.012), farbe, 0, 0.375, 0);
      teil(t.koerper, quader(0.05, 0.26, 0.012), zweit, 0, 0.57, 0.112);
      teil(t.koerper, kasten(0.18, 0.04, 0.03, 0.01), zweit, 0, 0.715, 0.1);
      guertel(t, teil);
      wadenwickel(t, teil);
      for (const s of [-1, 1]) teil(t.koerper, kugel(0.075, 8, 6), W.fell, s * 0.2, 0.725, 0);
      for (const a of t.arme) teil(a, zylinder(0.058, 0.058, 0.03, 8), W.gold, 0, -0.22, 0, { metall: true });
      armschild(t, teil, farbe, zweit, n);
      const a = t.arme[1]!;
      if (schmied) {
        // Runenschmied: Lederschürze, Hammer
        teil(t.koerper, kasten(0.27, 0.38, 0.02, 0.02), W.fellDunkel, 0, 0.47, 0.118);
        teil(a, zylinder(0.016, 0.019, 0.4, 5), W.holzHell, 0.02, -0.26, 0.09);
        teil(a, kasten(0.09, 0.1, 0.16, 0.02), W.eisenHell, 0.02, -0.08, 0.09, { metall: true });
      } else if (gelehrt) {
        // Runenstab mit glimmendem Zeichen
        teil(a, zylinder(0.016, 0.02, 0.9, 6), W.holzDunkel, 0.02, -0.07, 0.09);
        teil(a, kasten(0.09, 0.13, 0.03, 0.02), W.steinDunkel, 0.02, 0.42, 0.09);
        teil(a, quader(0.016, 0.09, 0.034), W.rune, 0.02, 0.42, 0.09, { leuchten: W.rune });
        teil(a, quader(0.05, 0.014, 0.034), W.rune, 0.03, 0.44, 0.09, { leuchten: W.rune, rz: 0.7 });
      } else handaxt(t, teil);
      if (bote) {
        // Rabe auf der Schulter, Botenrolle am Gürtel
        teil(t.koerper, kugel(0.055, 6, 5), W.rabe, 0.2, 0.83, -0.01);
        teil(t.koerper, kugel(0.036, 6, 5), W.rabe, 0.2, 0.885, 0.04);
        teil(t.koerper, kegel(0.013, 0.05, 4), W.ocker, 0.2, 0.88, 0.09, { rx: Math.PI / 2 });
        teil(t.koerper, zylinder(0.03, 0.03, 0.18, 6), W.leinen, 0.12, 0.4, 0.13, { rz: Math.PI / 2 });
      }
      if (o.helfer) {
        // Bote des Jarls: ockerfarbener Umhang, Signalhorn, Banner auf dem Rücken
        umhang(t, teil, W.ocker, 0.5);
        teil(t.koerper, zylinder(0.045, 0.028, 0.15, 7), W.leinen, -0.19, 0.36, 0.1, { rz: 1.0 });
        teil(t.koerper, kegel(0.028, 0.1, 6), W.fellDunkel, -0.26, 0.44, 0.1, { rz: 0.45 });
        teil(t.koerper, zylinder(0.012, 0.012, 0.85, 5), W.holzDunkel, 0.12, 0.98, -0.17);
        teil(t.koerper, kasten(0.26, 0.2, 0.014, 0.005), W.ocker, 0.26, 1.28, -0.17);
        teil(t.koerper, quader(0.26, 0.05, 0.016), W.rot, 0.26, 1.28, -0.17);
        teil(t.koerper, kegel(0.02, 0.07, 5), W.gold, 0.12, 1.44, -0.17, { metall: true });
      } else umhang(t, teil, dunkler(farbe, 0.12), 0.42);
    },
  };
};

const WOLLE = ['#4f6f8a', '#7a8a4a', '#8a5a3a', '#6a5a7a', '#9a6a3a', '#5a7a6a'];
/** Dorfleute: Schildmaid, Fischer, Weberin, Kind, Skalde, Schmied, Jäger */
const bewohner = (i: number, rnd: () => number): Kostuem => {
  const wolle = WOLLE[Math.floor(rnd() * WOLLE.length) % WOLLE.length]!;
  const haar = HAARE[Math.floor(rnd() * 4) % 4]!;
  switch (i % 7) {
    case 0: // Schildmaid: Zöpfe, Stirnband, Schild auf dem Rücken, Speer
      return {
        hemd: wolle,
        hose: '#5a4a3a',
        schuhe: W.fellDunkel,
        extras: (t, teil) => {
          haare(t, teil, haar, { zoepfe: true });
          teil(t.kopf, zylinder(0.185, 0.185, 0.03, 12), W.rot, 0, 0.09, -0.005);
          tunika(t, teil, wolle, W.ocker);
          guertel(t, teil);
          wadenwickel(t, teil);
          teil(t.koerper, zylinder(0.19, 0.19, 0.03, 12), W.rot, 0, 0.56, -0.15, { rx: Math.PI / 2 });
          teil(t.koerper, zylinder(0.2, 0.2, 0.016, 12), W.eisen, 0, 0.56, -0.145, { rx: Math.PI / 2 });
          teil(t.koerper, kugel(0.05, 8, 6), W.eisenHell, 0, 0.56, -0.175, { metall: true });
          teil(t.koerper, quader(0.34, 0.04, 0.012), W.leinen, 0, 0.56, -0.168);
          const a = t.arme[1]!;
          teil(a, zylinder(0.014, 0.016, 1.15, 5), W.holzHell, 0.02, 0.0, 0.09);
          teil(a, kegel(0.03, 0.13, 4), W.eisenHell, 0.02, 0.64, 0.09, { metall: true });
        },
      };
    case 1: // Fischer: Kapuze, kurzer Bart, Fische am Haken
      return {
        hemd: '#5f7480',
        hose: '#4a4238',
        schuhe: W.fellDunkel,
        ohneMund: true,
        extras: (t, teil) => {
          teil(t.kopf, halbkugel(0.195, 12), '#8a7a5a', 0, 0.0, -0.02);
          teil(t.kopf, kasten(0.34, 0.2, 0.14, 0.05), '#8a7a5a', 0, -0.08, -0.12);
          teil(t.kopf, kegel(0.07, 0.16, 6), '#8a7a5a', 0, 0.2, -0.1, { rx: -0.9 });
          teil(t.koerper, kasten(0.42, 0.1, 0.3, 0.045), '#8a7a5a', 0, 0.735, 0);
          bart(t, teil, haar);
          tunika(t, teil, '#5f7480', W.leinen);
          guertel(t, teil);
          for (const bein of t.beine) teil(bein, kasten(0.125, 0.2, 0.135, 0.03), W.fellDunkel, 0, -0.2, 0);
          const a = t.arme[1]!;
          teil(a, zylinder(0.006, 0.006, 0.12, 3), W.leinen, 0.02, -0.37, 0.06);
          for (const q of [-1, 1]) {
            teil(a, kasten(0.03, 0.2, 0.07, 0.02), W.fisch, 0.02 + q * 0.025, -0.52, 0.06 + q * 0.03, { rx: q * 0.12 });
            teil(a, kegel(0.04, 0.07, 4), W.fisch, 0.02 + q * 0.025, -0.65, 0.06 + q * 0.05, { rx: Math.PI });
          }
          teil(t.koerper, zylinder(0.012, 0.012, 1.0, 4), W.holzHell, -0.12, 0.85, -0.15, { rz: 0.15 });
        },
      };
    case 2: // Weberin: Kopftuch, Trägerrock mit Schalenfibeln und Perlenkette, Spindel
      return {
        hemd: W.leinen,
        hose: wolle,
        schuhe: W.fellDunkel,
        extras: (t, teil) => {
          haare(t, teil, haar, { knoten: true });
          teil(t.kopf, halbkugel(0.19, 12), W.leinen, 0, 0.03, -0.03);
          teil(t.kopf, kasten(0.3, 0.14, 0.06, 0.03), W.leinen, 0, -0.03, -0.15);
          // langer Rock und Trägerschürze
          teil(t.koerper, kasten(0.36, 0.3, 0.26, 0.05), wolle, 0, 0.26, 0);
          teil(t.koerper, kasten(0.37, 0.035, 0.27, 0.012), W.ocker, 0, 0.12, 0);
          teil(t.koerper, kasten(0.3, 0.42, 0.02, 0.02), wolle, 0, 0.5, 0.115);
          teil(t.koerper, kasten(0.3, 0.42, 0.02, 0.02), wolle, 0, 0.5, -0.115);
          for (const s of [-1, 1]) {
            teil(t.koerper, quader(0.04, 0.1, 0.012), wolle, s * 0.1, 0.72, 0.115);
            teil(t.koerper, kugel(0.03, 6, 5), W.gold, s * 0.1, 0.68, 0.13, { metall: true });
          }
          for (let k = 0; k < 5; k++) teil(t.koerper, kugel(0.016, 5, 4), [W.bernstein, W.blau, W.rot][k % 3]!, -0.07 + k * 0.035, 0.655 - Math.sin((k / 4) * Math.PI) * 0.03, 0.132);
          const a = t.arme[1]!;
          teil(a, zylinder(0.008, 0.008, 0.3, 4), W.holzHell, 0.02, -0.45, 0.07);
          teil(a, kugel(0.045, 6, 5), W.leinen, 0.02, -0.42, 0.07, { glanz: false });
          teil(a, zylinder(0.035, 0.035, 0.02, 8), W.steinHell, 0.02, -0.58, 0.07);
          teil(t.arme[0]!, kugel(0.075, 7, 5), W.birke, -0.02, -0.3, 0.08);
        },
      };
    case 3: // Kind mit Holzschwert und Wuschelhaar
      return {
        hemd: '#6f9c4c',
        hose: '#8a7a5a',
        schuhe: W.fellDunkel,
        groesse: 0.68,
        extras: (t, teil) => {
          teil(t.kopf, halbkugel(0.19, 10), HAAR.rot, 0, 0.01, -0.01);
          for (let k = 0; k < 5; k++) teil(t.kopf, kegel(0.05, 0.1, 5), HAAR.rot, Math.sin(k * 1.3) * 0.11, 0.17, Math.cos(k * 1.3) * 0.09 - 0.02, { rz: -Math.sin(k * 1.3) * 0.6, rx: Math.cos(k * 1.3) * 0.6 });
          for (const s of [-1, 1]) teil(t.kopf, kugel(0.012, 4, 3), '#c98a6a', s * 0.1, -0.02, 0.14);
          tunika(t, teil, '#6f9c4c', W.ocker);
          guertel(t, teil, W.leinen);
          const a = t.arme[1]!;
          teil(a, kasten(0.03, 0.4, 0.05, 0.01), W.holzHell, 0.02, -0.12, 0.09);
          teil(a, quader(0.03, 0.035, 0.16), W.holzHell, 0.02, -0.27, 0.09);
          const l = t.arme[0]!;
          teil(l, zylinder(0.12, 0.12, 0.025, 10), W.holzHell, -0.07, -0.2, 0.02, { rz: Math.PI / 2 });
          teil(l, quader(0.012, 0.2, 0.035), W.rot, -0.086, -0.2, 0.02);
        },
      };
    case 4: // Skalde: blauer Mantel, Kappe mit Feder, Leier
      return {
        hemd: '#3a4f7a',
        hose: '#5a4a3a',
        schuhe: W.fellDunkel,
        extras: (t, teil) => {
          haare(t, teil, haar, { lang: true });
          teil(t.kopf, halbkugel(0.19, 12), W.rot, 0, 0.07, 0, {});
          teil(t.kopf, zylinder(0.196, 0.196, 0.04, 12), W.fell, 0, 0.08, 0);
          teil(t.kopf, kegel(0.025, 0.24, 4), W.leinen, 0.13, 0.26, -0.04, { rz: -0.5, rx: -0.3 });
          teil(t.kopf, kasten(0.15, 0.035, 0.045, 0.015), haar, 0, -0.035, 0.162);
          tunika(t, teil, '#3a4f7a', W.ocker);
          guertel(t, teil);
          wadenwickel(t, teil);
          umhang(t, teil, '#2c3a5c', 0.6);
          teil(t.koerper, zylinder(0.035, 0.035, 0.02, 8), W.gold, 0.14, 0.72, 0.12, { rx: Math.PI / 2, metall: true });
          // Leier
          const a = t.arme[1]!;
          teil(a, kasten(0.03, 0.14, 0.2, 0.03), W.holzHell, 0.03, -0.36, 0.12);
          for (const q of [-1, 1]) teil(a, quader(0.025, 0.2, 0.025), W.holzHell, 0.03, -0.2, 0.12 + q * 0.085);
          teil(a, quader(0.025, 0.025, 0.22), W.holzHell, 0.03, -0.1, 0.12);
          for (let k = 0; k < 4; k++) teil(a, quader(0.006, 0.24, 0.006), W.gold, 0.045, -0.22, 0.07 + k * 0.034, { metall: true });
        },
      };
    case 5: // Schmied: Glatze, mächtiger Bart, Lederschürze, Hammer
      return {
        hemd: '#7a6a5a',
        hose: '#4a4238',
        schuhe: W.fellDunkel,
        ohneMund: true,
        groesse: 1.06,
        extras: (t, teil) => {
          bart(t, teil, HAAR.schwarz, { lang: true, zopf: true });
          for (const s of [-1, 1]) teil(t.kopf, kasten(0.08, 0.025, 0.03, 0.008), HAAR.schwarz, s * 0.06, 0.08, 0.158, { rz: -s * 0.25 });
          teil(t.kopf, zylinder(0.178, 0.178, 0.03, 12), W.fellDunkel, 0, 0.1, 0);
          teil(t.koerper, kasten(0.28, 0.46, 0.02, 0.02), W.fellDunkel, 0, 0.45, 0.118);
          for (const s of [-1, 1]) teil(t.koerper, quader(0.03, 0.14, 0.012), W.fellDunkel, s * 0.1, 0.7, 0.115);
          guertel(t, teil, '#2a2420');
          for (const a of t.arme) teil(a, kasten(0.1, 0.1, 0.11, 0.03), W.fellDunkel, 0, -0.24, 0);
          const a = t.arme[1]!;
          teil(a, zylinder(0.017, 0.02, 0.42, 5), W.holzHell, 0.02, -0.25, 0.09);
          teil(a, kasten(0.1, 0.11, 0.18, 0.02), W.eisenHell, 0.02, -0.06, 0.09, { metall: true });
          teil(t.arme[0]!, quader(0.02, 0.3, 0.02), W.eisen, -0.02, -0.4, 0.06, { rx: 0.2 });
        },
      };
    default: // Jäger: Pelzmütze, Bogen und Köcher
      return {
        hemd: '#6f7a4a',
        hose: '#5a4a3a',
        schuhe: W.fellDunkel,
        extras: (t, teil) => {
          haare(t, teil, haar);
          teil(t.kopf, halbkugel(0.2, 10), W.fell, 0, 0.05, 0);
          teil(t.kopf, zylinder(0.205, 0.205, 0.07, 10), W.fellDunkel, 0, 0.075, 0);
          bart(t, teil, haar);
          tunika(t, teil, '#6f7a4a', W.fellDunkel);
          guertel(t, teil);
          wadenwickel(t, teil, W.fell);
          teil(t.koerper, kasten(0.44, 0.1, 0.32, 0.05), W.fell, 0, 0.735, 0);
          teil(t.koerper, zylinder(0.045, 0.04, 0.34, 6), W.fellDunkel, 0.1, 0.62, -0.15, { rz: -0.35 });
          for (let k = 0; k < 3; k++) teil(t.koerper, kegel(0.018, 0.07, 4), [W.rot, W.leinen, W.ocker][k]!, 0.14 + k * 0.022, 0.84, -0.15 + (k - 1) * 0.02);
          const a = t.arme[1]!;
          teil(a, torus(0.3, 0.012), W.holzHell, 0.02, -0.2, 0.1, { ry: Math.PI / 2 });
          teil(a, quader(0.006, 0.006, 0.6), W.leinen, 0.02, -0.2, 0.1);
        },
      };
  }
};

// ---- Fahrzeuge ------------------------------------------------------------------------------------------

const TIERFELL = ['#8a5a3a', '#c9b18a', '#4a3a30', '#b98a5a', '#e0d8c4'];
/** Scheibenrad, das sich dreht (Fahrt nach +x) */
function scheibenrad(b: Bausatz, x: number, y: number, z: number, r: number) {
  drehend(b, x, y, z, (u) => {
    u.teil(zylinder(r, r, 0.045, 10), W.holz, 0, 0, 0, { rx: Math.PI / 2 });
    u.teil(quader(r * 1.7, 0.035, 0.055), W.holzDunkel, 0, 0, 0);
    u.teil(quader(0.035, r * 1.7, 0.055), W.holzDunkel, 0, 0, 0);
  }, { achse: 'z', tempo: -6 });
}
/** Bein, das beim Gehen schwingt (Drehpunkt = Hüfte) */
function schritt(b: Bausatz, x: number, y: number, z: number, lang: number, farbe: string, seite: number, dick = 0.07) {
  b.lebendig(x, y, z, (u) => u.teil(quader(dick, lang, dick), farbe, 0, -lang / 2, 0), (obj, t) => void (obj.rotation.z = Math.sin(t * 8) * 0.55 * seite));
}
function kopfMitHaar(b: Bausatz, x: number, y: number, z: number, haar: string, helmAuf = false) {
  b.teil(kugel(0.07, 8, 6), '#f0c8a0', x, y, z);
  if (helmAuf) {
    b.teil(halbkugel(0.078, 8), W.eisenHell, x, y + 0.015, z, { metall: true });
    b.teil(quader(0.02, 0.07, 0.02), W.eisenHell, x + 0.075, y, z, { metall: true });
  } else b.teil(halbkugel(0.076, 8), haar, x - 0.008, y + 0.008, z);
  b.teil(kasten(0.05, 0.07, 0.1, 0.02), haar, x + 0.045, y - 0.06, z);
}

/** Ochsenkarren mit Scheibenrädern: Fässer und Felle oder Säcke, der Fuhrmann sitzt vorn */
function ochsenkarren(farbe: string, i: number) {
  return fahrzeugAus(
    (b) => {
      tier(b, 0.34, 0, 'ochse', TIERFELL[i % TIERFELL.length]!, { s: 0.64 });
      b.teil(quader(0.05, 0.04, 0.3), W.holzDunkel, 0.5, 0.45, 0);
      for (const s of [-1, 1]) b.teil(quader(0.5, 0.025, 0.025), W.holzDunkel, 0.18, 0.3, s * 0.12, { rz: 0.28 });
      pendelnd(b, 0.13, 0.4, 0, (u) => u.teil(quader(0.025, 0.2, 0.025), W.fellDunkel, 0, -0.1, 0), { achse: 'x', winkel: 0.5, tempo: 3 });
      b.teil(kasten(0.6, 0.05, 0.4, 0.01), W.holz, -0.36, 0.25, 0);
      for (const s of [-1, 1]) {
        b.teil(kasten(0.6, 0.15, 0.03, 0.01), W.holzHell, -0.36, 0.34, s * 0.2);
        for (const px of [-0.6, -0.36, -0.12]) b.teil(quader(0.035, 0.24, 0.035), W.holzDunkel, px, 0.36, s * 0.215);
        scheibenrad(b, -0.38, 0.17, s * 0.245, 0.17);
      }
      b.teil(kasten(0.03, 0.15, 0.4, 0.01), W.holzHell, -0.655, 0.34, 0);
      if (i % 2) {
        fass(b, -0.5, 0.28, -0.04, 0.58, W.holz, W.eisen);
        b.teil(kasten(0.26, 0.07, 0.32, 0.03), W.fell, -0.27, 0.32, 0);
        b.teil(kasten(0.24, 0.06, 0.3, 0.03), W.fellDunkel, -0.26, 0.38, 0.01, { ry: 0.2 });
        b.teil(kasten(0.2, 0.05, 0.26, 0.03), farbe, -0.27, 0.43, 0);
      } else {
        for (const [sx, sz] of [[-0.52, -0.07], [-0.4, 0.08], [-0.26, -0.05]] as const) b.teil(kugel(0.11, 7, 5), W.leinen, sx, 0.37, sz, { sy: 1.15 });
        b.teil(kasten(0.36, 0.05, 0.36, 0.02), farbe, -0.4, 0.5, 0, { rz: 0.06 });
      }
      // Fuhrmann
      b.teil(kasten(0.13, 0.2, 0.18, 0.04), farbe, -0.1, 0.46, 0);
      b.teil(kasten(0.15, 0.06, 0.2, 0.03), W.fell, -0.1, 0.56, 0);
      kopfMitHaar(b, -0.09, 0.66, 0, HAARE[i % 4]!);
      b.teil(quader(0.012, 0.4, 0.012), W.holzHell, 0.02, 0.6, 0.12, { rz: -0.9 });
    },
    { tick: (obj, t) => void (obj.position.y = Math.abs(Math.sin(t * 6 + i)) * 0.014) },
  );
}
/** Reiter auf dem Fjordpony: Umhang weht, Schild auf dem Rücken, Speer mit Wimpel */
function ponyReiter(farbe: string, i: number) {
  return fahrzeugAus(
    (b) => {
      tier(b, 0, 0, 'pferd', ['#d9c08a', '#c9a86a', '#8a6a4a', '#e0d0a8'][i % 4]!, { s: 0.8, maehne: i % 2 ? W.dunkel : W.leinen, sattel: W.fell });
      b.teil(kasten(0.15, 0.22, 0.2, 0.05), farbe, 0, 0.67, 0);
      b.teil(kasten(0.17, 0.06, 0.22, 0.03), W.fell, 0, 0.78, 0);
      for (const s of [-1, 1]) b.teil(kasten(0.07, 0.24, 0.07, 0.02), '#5a4a3a', 0.03, 0.47, s * 0.13, { rz: 0.2 });
      kopfMitHaar(b, 0.01, 0.88, 0, HAARE[(i + 1) % 4]!, true);
      wehend(b, -0.08, 0.76, 0, (u) => u.teil(kasten(0.03, 0.34, 0.24, 0.01), dunkler(farbe, 0.1), 0, -0.17, 0), { achse: 'z', staerke: 0.3, tempo: 4 });
      b.teil(zylinder(0.11, 0.11, 0.025, 10), W.leinen, -0.12, 0.66, 0, { rz: Math.PI / 2 });
      b.teil(kugel(0.03, 6, 4), W.eisenHell, -0.14, 0.66, 0, { metall: true });
      b.teil(zylinder(0.011, 0.011, 1.0, 5), W.holzHell, 0.06, 0.9, -0.15);
      b.teil(kegel(0.025, 0.1, 4), W.eisenHell, 0.06, 1.45, -0.15, { metall: true });
      wehend(b, 0.06, 1.34, -0.15, (u) => u.teil(quader(0.2, 0.08, 0.01), farbe, -0.1, 0, 0), { achse: 'y', staerke: 0.5, tempo: 5 });
    },
    { tick: (obj, t) => void ((obj.position.y = Math.abs(Math.sin(t * 9 + i)) * 0.03), (obj.rotation.z = Math.sin(t * 9 + i) * 0.015)) },
  );
}
/** Händler zieht seinen Handkarren – im Winter einen Schlitten */
function handkarren(farbe: string, i: number) {
  const schlitten = jahreszeit() === 'winter';
  return fahrzeugAus(
    (b) => {
      // der Zieher
      for (const s of [-1, 1]) schritt(b, 0.36, 0.3, s * 0.05, 0.3, '#5a4a3a', s);
      b.teil(kasten(0.15, 0.26, 0.2, 0.04), farbe, 0.37, 0.42, 0, { rz: -0.15 });
      b.teil(kasten(0.17, 0.06, 0.22, 0.03), W.fell, 0.39, 0.55, 0);
      kopfMitHaar(b, 0.41, 0.66, 0, HAARE[(i + 2) % 4]!);
      b.teil(halbkugel(0.08, 8), i % 2 ? W.fell : W.rot, 0.405, 0.675, 0);
      for (const s of [-1, 1]) {
        b.teil(quader(0.07, 0.2, 0.06), farbe, 0.33, 0.42, s * 0.13, { rz: -0.7 });
        b.teil(quader(0.44, 0.022, 0.022), W.holzDunkel, 0.1, 0.33, s * 0.14, { rz: 0.12 });
      }
      // Karren oder Schlitten
      const y = schlitten ? 0.14 : 0.24;
      b.teil(kasten(0.52, 0.045, 0.36, 0.01), W.holz, -0.36, y, 0);
      for (const s of [-1, 1]) {
        b.teil(kasten(0.52, 0.1, 0.025, 0.01), W.holzHell, -0.36, y + 0.07, s * 0.18);
        if (schlitten) {
          b.teil(kasten(0.66, 0.035, 0.035, 0.012), W.holzDunkel, -0.34, 0.02, s * 0.15);
          b.teil(quader(0.14, 0.03, 0.03), W.holzDunkel, -0.03, 0.06, s * 0.15, { rz: 0.7 });
          for (const px of [-0.52, -0.2]) b.teil(quader(0.03, 0.12, 0.03), W.holzDunkel, px, 0.08, s * 0.15);
        } else scheibenrad(b, -0.36, 0.14, s * 0.215, 0.14);
      }
      if (!schlitten) b.teil(quader(0.03, 0.22, 0.03), W.holzDunkel, -0.58, 0.11, 0);
      const art = i % 3;
      if (art === 0) {
        // Stockfisch und Körbe
        b.teil(zylinder(0.09, 0.07, 0.12, 8), W.stroh, -0.48, y + 0.09, 0.05);
        for (let k = 0; k < 4; k++) b.teil(kasten(0.2, 0.03, 0.05, 0.012), W.fisch, -0.26, y + 0.05 + (k % 2) * 0.03, -0.1 + k * 0.06, { ry: 0.2 });
      } else if (art === 1) {
        // Felle
        b.teil(kasten(0.42, 0.07, 0.3, 0.03), W.fell, -0.36, y + 0.06, 0);
        b.teil(kasten(0.38, 0.06, 0.28, 0.03), W.fellDunkel, -0.35, y + 0.12, 0.01, { ry: 0.15 });
        b.teil(kasten(0.3, 0.05, 0.26, 0.03), W.leinen, -0.37, y + 0.17, 0, { ry: -0.1 });
      } else {
        // Brennholz
        for (let k = 0; k < 5; k++) b.teil(zylinder(0.045, 0.045, 0.44, 6), k % 2 ? W.birke : W.holzHell, -0.36, y + 0.07 + (k > 2 ? 0.08 : 0), -0.1 + (k % 3) * 0.1 + (k > 2 ? 0.05 : 0), { rz: Math.PI / 2 });
      }
      b.teil(kasten(0.2, 0.035, 0.37, 0.01), farbe, -0.5, y + 0.2, 0, { rz: 0.1 });
    },
    { tick: (obj, t) => void (obj.position.y = Math.abs(Math.sin(t * 8 + i)) * 0.012) },
  );
}

// ---- Umland ---------------------------------------------------------------------------------------------

/** Nordlicht: ein Band aus leuchtenden Streifen, das langsam wogt (eigene Geometrie, ohne Nebel) */
function nordlichtBand(breite: number, hoehe: number, farbeUnten: string, farbeOben: string, phase: number) {
  const n = 48;
  const geo = new THREE.PlaneGeometry(breite, hoehe, n, 3);
  const pos = geo.attributes.position!;
  const farben = new Float32Array(pos.count * 3);
  const unten = new THREE.Color(farbeUnten);
  const oben = new THREE.Color(farbeOben);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const v = pos.getY(i) / hoehe + 0.5;
    const rand = Math.min(1, (1 - Math.abs(pos.getX(i) / (breite / 2))) * 4);
    // unten hell und scharf, nach oben auslaufend
    const hell = (v < 0.12 ? v / 0.12 : Math.pow(1 - (v - 0.12) / 0.88, 1.6)) * rand;
    c.copy(unten).lerp(oben, v).multiplyScalar(hell);
    farben.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(farben, 3));
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData.eigen = true;
  mesh.frustumCulled = false;
  mesh.visible = false;
  const x0 = Float32Array.from({ length: pos.count }, (_, i) => pos.getX(i));
  const y0 = Float32Array.from({ length: pos.count }, (_, i) => pos.getY(i));
  const tick = (t: number) => {
    for (let i = 0; i < pos.count; i++) {
      const x = x0[i]!;
      const w = Math.sin(x * 0.07 + t * 0.22 + phase) * 5 + Math.sin(x * 0.19 - t * 0.31 + phase * 2) * 2.2;
      pos.setZ(i, w);
      pos.setY(i, y0[i]! + Math.sin(x * 0.05 + t * 0.17 + phase) * 1.6 * (y0[i]! > 0 ? 1.4 : 0.6));
    }
    pos.needsUpdate = true;
  };
  tick(0);
  return { mesh, mat, tick };
}

function berg(b: Bausatz, x: number, y: number, z: number, r: number, h: number, ry: number, schnee = 0.42) {
  b.mit(x, y, z, ry, () => {
    b.teil(kegel(r, h, 6), W.steinDunkel, 0, h / 2, 0, { flach: true, keinSchatten: true });
    b.teil(kegel(r * 0.62, h * 0.6, 5), '#6f7a84', r * 0.42, h * 0.3, r * 0.2, { flach: true, keinSchatten: true });
    b.teil(kegel(r * 0.5, h * 0.45, 5), '#59636c', -r * 0.5, h * 0.22, -r * 0.15, { flach: true, keinSchatten: true });
    b.teil(kegel(r * schnee * 1.03, h * schnee, 6), '#f1f6fa', 0, h * (1 - schnee / 2) + 0.02, 0, { flach: true, keinSchatten: true });
    b.teil(kegel(r * 0.62 * 0.36, h * 0.6 * 0.34, 5), '#f1f6fa', r * 0.42, h * 0.6 * 0.83 + 0.02, r * 0.2, { flach: true, keinSchatten: true });
  });
}

function wachturm(b: Bausatz, x: number, z: number, ry: number) {
  b.mit(x, 0, z, ry, () => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(zylinder(0.09, 0.12, 3.3, 6), W.holzDunkel, sx * 0.62, 1.6, sz * 0.62, { rz: sx * 0.07, rx: -sz * 0.07 });
    for (const s of [-1, 1]) {
      b.teil(quader(0.06, 1.9, 0.06), W.holz, 0, 1.3, s * 0.64, { rz: 0.72 });
      b.teil(quader(0.06, 1.9, 0.06), W.holz, s * 0.64, 1.3, 0, { rx: 0.72 });
    }
    b.teil(kasten(1.7, 0.1, 1.7, 0.02), W.holz, 0, 3.05, 0);
    for (let i = 0; i < 4; i++)
      b.mit(0, 0, 0, (i * Math.PI) / 2, () => {
        b.teil(kasten(1.7, 0.42, 0.06, 0.02), W.holzHell, 0, 3.32, 0.83);
        for (const sx of [-0.5, 0, 0.5]) rundschild(b, sx, 3.32, 0.87, 0, i + Math.round(sx * 2 + 1), 0.17);
      });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(quader(0.08, 1.15, 0.08), W.holzDunkel, sx * 0.78, 3.65, sz * 0.78);
    b.teil(pyramide(2.25, 1.15), W.schindel, 0, 4.2, 0, { ry: Math.PI / 4, flach: true });
    b.teil(kegel(0.07, 0.4, 5), W.holzDunkel, 0, 5.5, 0);
    leiter(b, 0, 0, 0.75, 3.1, 0, 0.12);
    // Feuerkorb des Wächters
    b.teil(zylinder(0.16, 0.1, 0.16, 8), W.eisen, 0.35, 3.26, 0.3);
    b.teil(zylinder(0.13, 0.13, 0.02, 8), W.glut, 0.35, 3.345, 0.3, { leuchten: W.glut });
    flamme(b, 0.35, 3.34, 0.3, { s: 1.5, licht: false });
  });
}

function signalfeuer(b: Bausatz, x: number, y: number, z: number) {
  b.mit(x, y, z, 0, () => {
    b.teil(zylinder(1.3, 1.6, 0.5, 9), W.stein, 0, 0.2, 0, { flach: true });
    for (let i = 0; i < 9; i++) b.teil(kasten(0.5, 0.3, 0.4, 0.1), i % 2 ? W.steinHell : W.steinDunkel, Math.cos((i * TAU) / 9) * 1.35, 0.42, Math.sin((i * TAU) / 9) * 1.35, { ry: -(i * TAU) / 9 });
    for (let i = 0; i < 7; i++) b.teil(zylinder(0.09, 0.11, 2.3, 6), i % 2 ? W.holz : W.holzDunkel, Math.cos((i * TAU) / 7) * 0.45, 1.45, Math.sin((i * TAU) / 7) * 0.45, { rz: Math.cos((i * TAU) / 7) * 0.38, rx: -Math.sin((i * TAU) / 7) * 0.38 });
    for (let r = 0; r < 3; r++) for (const s of [-1, 1]) b.teil(zylinder(0.08, 0.08, 1.3 - r * 0.2, 6), W.birke, r % 2 ? s * 0.3 : 0, 0.55 + r * 0.16, r % 2 ? 0 : s * 0.3, r % 2 ? { rx: Math.PI / 2 } : { rz: Math.PI / 2 });
    b.teil(zylinder(0.5, 0.5, 0.04, 8), W.glut, 0, 1.0, 0, { leuchten: W.glut });
    flamme(b, 0, 1.6, 0, { s: 7, licht: false });
    flamme(b, 0.25, 1.2, 0.2, { s: 4, licht: false });
    flamme(b, -0.25, 1.1, -0.15, { s: 3.4, licht: false });
  });
}

function grabhuegel(b: Bausatz, x: number, y: number, z: number, r: number, mitStein: boolean) {
  b.mit(x, y, z, 0, () => {
    b.teil(halbkugel(r, 12), W.gras, 0, -0.05, 0, { sy: 0.55, flach: true });
    b.teil(halbkugel(r * 0.7, 10), W.grasDunkel, 0.1, r * 0.2, 0.05, { sy: 0.5, flach: true });
    const n = Math.round(r * 5.5);
    for (let i = 0; i < n; i++) b.teil(kasten(0.34, 0.3, 0.26, 0.09), i % 3 ? W.stein : W.steinHell, Math.cos((i * TAU) / n) * (r + 0.05), 0.1, Math.sin((i * TAU) / n) * (r + 0.05), { ry: i * 1.3 });
    if (mitStein) runenstein(b, 0, r * 0.52, 0, { s: 1.9, ry: 0.3 });
    else {
      // Eingang aus Findlingen
      for (const s of [-1, 1]) b.teil(kasten(0.3, 0.9, 0.36, 0.08), W.steinDunkel, s * 0.42, 0.42, r * 0.82);
      b.teil(kasten(1.25, 0.28, 0.5, 0.08), W.stein, 0, 0.98, r * 0.82);
      b.teil(quader(0.54, 0.76, 0.1), W.dunkel, 0, 0.4, r * 0.8);
    }
  });
}

const umland: NonNullable<DorfStil['umland']> = (k) => {
  const g = k.grenzen;
  const bodenY = (x: number, z: number) => Math.max(0, k.hoehe(x, z));
  const baender: ReturnType<typeof nordlichtBand>[] = [];
  const u = umlandAus(
    (b) => {
      // Palisade aus angespitzten Stämmen mit Wehrgang, Toren und Wachtürmen
      const ph = 1.75;
      ringsum(
        k,
        2.4,
        FELD * 2,
        (x, z, ry, lang, tor) =>
          b.mit(x, 0, z, ry, () => {
            if (tor) {
              for (const s of [-1, 1]) {
                const tx = s * (lang / 2 - 0.36);
                for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(zylinder(0.1, 0.12, 3.4, 6), W.holzDunkel, tx + sx * 0.28, 1.7, sz * 0.36);
                b.teil(kasten(0.6, 2.5, 0.74, 0.02), W.holz, tx, 1.25, 0);
                b.teil(kasten(0.86, 0.1, 1.0, 0.02), W.holzDunkel, tx, 2.75, 0);
                b.teil(kasten(0.8, 0.36, 0.06, 0.02), W.holzHell, tx, 2.98, -0.46);
                b.teil(pyramide(1.25, 0.9), W.schindel, tx, 3.85, 0, { ry: Math.PI / 4, flach: true });
                rundschild(b, tx, 2.98, -0.5, Math.PI, s > 0 ? 0 : 1, 0.2);
                rundschild(b, tx, 1.7, -0.39, Math.PI, s > 0 ? 2 : 3, 0.24);
                // Fackel am Tor
                b.teil(quader(0.04, 0.4, 0.04), W.holzDunkel, tx - s * 0.36, 1.5, -0.42, { rx: -0.3 });
                flamme(b, tx - s * 0.36, 1.7, -0.5, { s: 1.5, licht: false });
                // offener Torflügel
                b.teil(kasten(0.07, 1.9, 0.62, 0.02), W.holzHell, tx - s * 0.36, 0.98, 0.62);
                for (const yy of [0.5, 1.5]) b.teil(quader(0.085, 0.07, 0.62), W.eisen, tx - s * 0.36, yy, 0.62);
              }
              // Sturzbalken mit Drachenköpfen, Runenbrett
              b.teil(kasten(lang - 0.6, 0.2, 0.26, 0.04), W.holzDunkel, 0, 2.45, 0);
              b.teil(kasten(lang - 1.2, 0.3, 0.06, 0.02), W.holzHell, 0, 2.48, -0.15);
              b.mit(0, 2.48, -0.185, Math.PI, () => runenzeile(b, -0.42, 0, 0, 5, 0.21, W.rot, false, 1.5));
              for (const s of [-1, 1]) drachenkopf(b, s * 0.3, 2.62, -0.2, Math.PI / 2, 1.1);
              return;
            }
            if (k.sparsam) {
              b.teil(kasten(lang + 0.02, ph, 0.2, 0.03), W.holz, 0, ph / 2, 0);
              const n = Math.round(lang / 0.42);
              for (let i = 0; i < n; i++) b.teil(kegel(0.13, 0.3, 4), W.holzHell, -lang / 2 + ((i + 0.5) * lang) / n, ph + 0.15, 0);
            } else {
              const n = Math.round(lang / 0.22);
              for (let i = 0; i < n; i++) {
                const h = ph + ((i * 7) % 5) * 0.045;
                const px = -lang / 2 + ((i + 0.5) * lang) / n;
                b.teil(zylinder(0.105, 0.115, h, 6), i % 3 === 0 ? W.holzDunkel : i % 3 === 1 ? W.holz : W.holzGrau, px, h / 2, 0);
                b.teil(kegel(0.105, 0.26, 6), W.holzHell, px, h + 0.13, 0);
              }
            }
            // Querriegel außen, Wehrgang innen
            b.teil(quader(lang, 0.09, 0.05), W.holzDunkel, 0, 1.2, -0.13);
            b.teil(kasten(lang + 0.02, 0.07, 0.6, 0.01), W.holzHell, 0, 1.05, 0.4);
            for (const s of [-1, 1]) {
              b.teil(quader(0.08, 1.05, 0.08), W.holzDunkel, s * (lang / 2 - 0.15), 0.52, 0.62);
              b.teil(quader(0.06, 0.7, 0.06), W.holzDunkel, s * (lang / 2 - 0.15), 0.72, 0.38, { rx: -0.75 });
            }
            b.teil(quader(lang, 0.05, 0.05), W.holzDunkel, 0, 1.45, 0.67);
          }),
        (x, z) => wachturm(b, x, z, 0),
      );

      // Runensteine an den Ausfallstraßen, dazu je eine Feuerschale
      k.ausgaenge.forEach((a, i) => {
        const qx = a.dz !== 0 ? 1 : 0;
        const qz = a.dx !== 0 ? 1 : 0;
        const px = a.x + a.dx * 5.6 + qx * 1.7;
        const pz = a.z + a.dz * 5.6 + qz * 1.7;
        const ry = Math.atan2(a.dx, a.dz) + (i % 2 ? 0.25 : -0.2);
        runenstein(b, px, bodenY(px, pz) - 0.05, pz, { s: 2.4, ry, glimmt: i % 2 === 0 });
        for (let j = 0; j < 5; j++) b.teil(kasten(0.3, 0.2, 0.26, 0.08), j % 2 ? W.stein : W.steinHell, px + Math.cos(j * 1.3) * 0.7, bodenY(px, pz) + 0.06, pz + Math.sin(j * 1.3) * 0.7, { ry: j });
        const fx = a.x + a.dx * 5.0 - qx * 1.7;
        const fz = a.z + a.dz * 5.0 - qz * 1.7;
        b.mit(fx, bodenY(fx, fz), fz, 0, () => {
          for (let j = 0; j < 3; j++) b.teil(zylinder(0.035, 0.045, 1.25, 5), W.holzDunkel, Math.cos((j * TAU) / 3) * 0.2, 0.58, Math.sin((j * TAU) / 3) * 0.2, { rz: Math.cos((j * TAU) / 3) * 0.3, rx: -Math.sin((j * TAU) / 3) * 0.3 });
          b.teil(zylinder(0.26, 0.14, 0.2, 8), W.eisen, 0, 1.2, 0);
          b.teil(zylinder(0.21, 0.21, 0.02, 8), W.glut, 0, 1.305, 0, { leuchten: W.glut });
          flamme(b, 0, 1.3, 0, { s: 2.2, licht: false });
        });
      });

      // Hügelgräber hinter dem Dorf: drei Grabhügel, Schiffssetzung, kreisende Raben
      const hx = k.mitte.x + (g.maxX - g.minX) * 0.18;
      const hz = g.minZ - 9.5;
      grabhuegel(b, hx, bodenY(hx, hz), hz, 2.3, false);
      grabhuegel(b, hx - 4.6, bodenY(hx - 4.6, hz - 1.2), hz - 1.2, 1.7, true);
      grabhuegel(b, hx + 4.2, bodenY(hx + 4.2, hz - 0.6), hz - 0.6, 1.4, true);
      for (let i = 0; i < 16; i++) {
        // Steine im Umriss eines Schiffs
        const a = (i / 16) * TAU;
        const sx = hx - 1 + Math.cos(a) * 3.0;
        const sz = hz + 4.6 + Math.sin(a) * 1.0 * Math.sign(Math.sin(a)) * Math.sign(Math.sin(a));
        const spitz = Math.abs(Math.cos(a));
        b.teil(kasten(0.3, 0.45 + spitz * 0.75, 0.24, 0.08), i % 2 ? W.stein : W.steinHell, sx, bodenY(sx, sz) + 0.2 + spitz * 0.36, sz, { ry: a });
      }
      kreisend(b, hx, bodenY(hx, hz) + 4.2, hz, 2.8, (v) => rabeFlug(v, 2.2), { tempo: 0.5, hub: 0.4 });
      kreisend(b, hx - 1, bodenY(hx, hz) + 5.4, hz, 4.2, (v) => rabeFlug(v, 2.0), { tempo: -0.38, hub: 0.5 });

      // Signalfeuer auf den Anhöhen
      const feuer: [number, number][] = [[g.maxX + 10, g.minZ - 5], [g.minX - 10, k.mitte.z + 3]];
      for (const [fx, fz] of feuer) signalfeuer(b, fx, bodenY(fx, fz) - 0.1, fz);

      // Fjord: Drachenboote auf dem großen See, Bootshaus und Steg am kleinen
      const seen = [...k.seen].sort((p, q) => q.r - p.r);
      const gross = seen[0];
      const klein = seen[1];
      if (gross) {
        b.lebendig(gross.x, -0.2, gross.z, (v) => v.mit(0, 0, 0, 0, () => drachenboot(v, { segel: W.rot }), 1.55), (obj, t) => {
          const a = t * 0.11;
          obj.position.set(Math.cos(a) * gross.r * 0.5, Math.sin(t * 1.1) * 0.07, Math.sin(a) * gross.r * 0.42);
          obj.rotation.y = -(a + Math.PI / 2);
          obj.rotation.x = Math.sin(t * 0.9) * 0.05;
        });
        if (!k.sparsam)
          wippend(b, gross.x - gross.r * 0.72, -0.2, gross.z + gross.r * 0.1, (v) => v.mit(0, 0, 0, 0, () => drachenboot(v, { segel: null }), 1.0), { hub: 0.05, schaukel: 0.04, ry: 1.1 });
        // Fels im Wasser mit Rabe
        felsen(b, gross.x + gross.r * 0.1, gross.z - gross.r * 0.05, 2.2, k.rnd, [W.stein, W.steinDunkel, W.steinHell], -0.3);
      }
      if (klein) {
        const w = Math.atan2(k.mitte.x - klein.x, k.mitte.z - klein.z);
        b.mit(klein.x + Math.sin(w) * (klein.r + 0.4), 0, klein.z + Math.cos(w) * (klein.r + 0.4), w, () => {
          // Steg ins Wasser (lokal −z = zum See)
          for (let i = 0; i < 12; i++) b.teil(kasten(0.9, 0.06, 0.22, 0.01), i % 2 ? W.holzHell : W.holzGrau, 0, 0.12, 0.6 - i * 0.24);
          for (const pz of [0.4, -0.6, -1.6, -2.1]) for (const s of [-1, 1]) b.teil(zylinder(0.07, 0.08, 1.0, 6), W.holzDunkel, s * 0.46, -0.1, pz);
          // Naust (Bootshaus) mit Sodendach
          b.teil(kasten(1.7, 0.9, 2.3, 0.03), W.holz, 2.0, 0.45, 1.2);
          b.teil(quader(1.2, 0.75, 0.06), W.dunkel, 2.0, 0.38, 0.04);
          for (const s of [-1, 1]) b.teil(kasten(1.25, 0.14, 2.6, 0.03), s < 0 ? W.gras : W.grasDunkel, 2.0 + s * 0.48, 1.25, 1.2, { rz: -s * 0.75 });
          b.teil(kasten(0.1, 0.1, 2.75, 0.02), W.holzDunkel, 2.0, 1.72, 1.2);
          drachenkopf(b, 2.0, 1.75, -0.2, Math.PI / 2, 0.8);
          b.mit(-1.9, 0, 1.0, 0.3, () => trockengestell(b, 0, 0, 0, 0, 6, 1.5), 1.4);
          b.mit(-1.6, 0, 2.6, -0.2, () => trockengestell(b, 0, 0, 0, 0, 5, 1.3), 1.3);
          for (const [fx, fz] of [[1.0, 1.4], [0.7, 2.2]] as const) fass(b, fx, 0, fz, 1.3, W.holz, W.eisen);
        });
        wippend(b, klein.x + Math.sin(w + 0.5) * klein.r * 0.45, -0.22, klein.z + Math.cos(w + 0.5) * klein.r * 0.45, (v) => {
          v.teil(kasten(1.3, 0.26, 0.5, 0.1), W.holz, 0, 0.1, 0);
          v.teil(kasten(1.34, 0.05, 0.54, 0.02), W.holzDunkel, 0, 0.23, 0);
          for (const s of [-1, 1]) v.teil(kasten(0.1, 0.5, 0.1, 0.03), W.holzDunkel, s * 0.68, 0.36, 0, { rz: -s * 0.3 });
          v.teil(kasten(0.16, 0.34, 0.2, 0.05), W.blau, -0.1, 0.4, 0);
          v.teil(kugel(0.09, 7, 5), '#f0c8a0', -0.1, 0.66, 0);
          v.teil(halbkugel(0.1, 8), W.fell, -0.1, 0.68, 0);
          v.teil(zylinder(0.012, 0.012, 1.5, 4), W.holzHell, 0.3, 0.75, 0.2, { rz: -1.0 });
        }, { hub: 0.04, schaukel: 0.05, ry: w });
      }

      // nahe Felszacken und der Kranz verschneiter Berge
      const nah: [number, number, number, number][] = [
        [g.minX - 19, g.minZ - 13, 7, 13],
        [g.minX - 25, k.mitte.z - 2, 8, 16],
        [k.mitte.x - 12, g.minZ - 24, 8, 15],
        [g.maxX + 6, g.minZ - 26, 9, 18],
        [g.maxX + 24, k.mitte.z - 4, 8, 14],
      ];
      nah.forEach(([bx, bz, r, h], i) => {
        if (k.seen.some((s) => Math.hypot(s.x - bx, s.z - bz) < s.r + r)) return;
        berg(b, bx, bodenY(bx, bz) - 1.5, bz, r, h, i * 1.1, 0.4);
      });
      const n = k.sparsam ? 9 : 17;
      for (let i = 0; i < n; i++) {
        // Lücke nach vorn (+z), damit der Blick ins Dorf frei bleibt
        const a = Math.PI * (0.78 + (i / (n - 1)) * 1.44);
        const R = 78 + ((i * 37) % 17);
        berg(b, k.mitte.x + Math.cos(a) * R, -3, k.mitte.z + Math.sin(a) * R, 20 + ((i * 13) % 11), 30 + ((i * 29) % 19), i * 0.9, 0.46);
      }
    },
    {
      tick: (t) => {
        for (const n of baender) if (n.mesh.visible) n.tick(t);
      },
      nacht: (dunkel) => {
        const o = Math.max(0, (dunkel - 0.45) / 0.55);
        for (const n of baender) {
          n.mat.opacity = o * 0.85;
          n.mesh.visible = o > 0.02;
        }
      },
    },
  );
  // Nordlicht über den Bergen im Norden (−z)
  const farben: [string, string, number, number, number][] = [
    ['#3dffa0', '#3a6cff', 150, 26, 0],
    ['#66ffcc', '#a050ff', 110, 20, 2.1],
    ['#2de08a', '#ff5aa8', 90, 16, 4.0],
  ];
  if (!k.sparsam || true)
    farben.forEach(([unten, oben, breite, hoehe, phase], i) => {
      const n = nordlichtBand(breite, hoehe, unten, oben, phase);
      n.mesh.position.set(k.mitte.x + (i - 1) * 26, 34 + i * 7, g.minZ - 62 - i * 14);
      n.mesh.rotation.x = -0.25;
      n.mesh.rotation.y = (i - 1) * 0.22;
      baender.push(n);
      u.gruppe.add(n.mesh);
    });
  const alt = u.entsorgen;
  return {
    ...u,
    entsorgen: () => {
      for (const n of baender) {
        n.mesh.removeFromParent();
        n.mesh.geometry.dispose();
        n.mat.dispose();
      }
      alt?.();
    },
  };
};

// ---- Stil -----------------------------------------------------------------------------------------------

const wikinger: DorfStil = {
  id: 'wikinger',
  gebaeude,
  deko,
  figur: { agent: krieger, buergermeister: jarl, bewohner },
  fahrzeug: (farbe, i) => (i % 3 === 0 ? ochsenkarren(farbe, i) : i % 3 === 1 ? ponyReiter(farbe, i) : handkarren(farbe, i)),
  fahrzeugFarben: [W.rot, W.blau, W.ocker, '#4f7a5a', '#8a5a7a', W.leinen, '#c2552a', '#3f6f7a'],
  gelaende: {
    // Wiese am Fjord → Heide → nackter Fels → ewiger Schnee
    boden: (h, jz) => {
      const winter = jz === 'winter';
      const farbe = h > 3.4 ? '#8b9198' : h > 2.0 ? (jz === 'herbst' ? '#a08a58' : '#8a9a62') : jz === 'herbst' ? '#a3b060' : jz === 'fruehling' ? '#86bd62' : jz === 'winter' ? '#93ad7c' : '#7fb35c';
      const schnee = winter ? Math.min(0.96, 0.66 + Math.max(0, h) * 0.12) : h > 4.2 ? Math.min(0.95, (h - 4.2) * 0.9) : 0;
      return { farbe, schnee };
    },
    ufer: '#9a9488',
    see: '#2f6f8f',
    wasserFeld: { oben: '#3f86a8', grund: '#24566e', steine: [W.stein, W.steinDunkel], schilf: '#6f8a4a', seerosen: false },
    huegel: 1.5,
    get wald() {
      const nf = fichtenGruen();
      const laub = birkenLaub();
      return [
        {
          // hohe Fichte
          anteil: 0.42,
          groesse: [0.6, 1.15] as [number, number],
          teile: [
            { geo: () => new THREE.CylinderGeometry(0.07, 0.11, 0.6, 6), farben: ['#5a4030'], y: 0.3, flach: false },
            { geo: () => new THREE.ConeGeometry(0.52, 1.1, 7), farben: nf.unten, y: 1.0 },
            { geo: () => new THREE.ConeGeometry(0.4, 1.0, 7), farben: nf.oben, y: 1.6 },
            { geo: () => new THREE.ConeGeometry(0.26, 0.9, 7), farben: nf.oben, y: 2.2 },
          ],
        },
        {
          // schlanke Jungfichte
          anteil: 0.2,
          groesse: [0.5, 0.9] as [number, number],
          teile: [
            { geo: () => new THREE.CylinderGeometry(0.05, 0.07, 0.4, 5), farben: ['#5a4030'], y: 0.2, flach: false },
            { geo: () => new THREE.ConeGeometry(0.3, 1.9, 6), farben: nf.unten, y: 1.25 },
          ],
        },
        {
          // Birke
          anteil: 0.28,
          groesse: [0.6, 1.0] as [number, number],
          teile: [
            { geo: () => new THREE.CylinderGeometry(0.05, 0.08, 1.2, 6), farben: [W.birke], y: 0.6, flach: false },
            { geo: () => new THREE.BoxGeometry(0.1, 0.05, 0.1), farben: [W.dunkel], y: 0.5 },
            { geo: () => new THREE.IcosahedronGeometry(0.42, 1), farben: laub, y: 1.5 },
            { geo: () => new THREE.IcosahedronGeometry(0.26, 1), farben: laub, y: 1.95 },
          ],
        },
        {
          // Findling
          anteil: 0.1,
          groesse: [0.5, 1.3] as [number, number],
          teile: [
            { geo: () => new THREE.IcosahedronGeometry(0.45, 0), farben: [W.stein, W.steinDunkel, W.steinHell], y: 0.2 },
            { geo: () => new THREE.IcosahedronGeometry(0.2, 0), farben: [W.grasDunkel], y: 0.52 },
          ],
        },
      ];
    },
    strasse: {
      belag: '#7d6c56',
      markierung: null,
      zebra: null,
      bordstein: '#6a5a48',
      // Bohlenweg: Planken quer zur Fahrtrichtung zwischen zwei Längsbalken; an Kreuzungen Feldsteinpflaster
      extra: (b, f) => {
        if (f.grad >= 3) {
          for (let i = 0; i < 12; i++) b.teil(kasten(0.2 + f.rnd() * 0.12, 0.014, 0.17 + f.rnd() * 0.1, 0.006), [W.stein, W.steinDunkel, W.steinHell][i % 3]!, (f.rnd() - 0.5) * 1.05, 0.052, (f.rnd() - 0.5) * 1.05, { ry: f.rnd() * 3, keinSchatten: true });
          return;
        }
        const laengsX = f.ow || !f.ns;
        for (let i = 0; i < 6; i++) {
          const p = -FELD / 2 + (i + 0.5) * (FELD / 6);
          const lang = 0.92 + f.rnd() * 0.1;
          b.teil(kasten(laengsX ? 0.175 : lang, 0.014, laengsX ? lang : 0.175, 0.004), i % 2 ? '#9a8262' : '#8a7354', laengsX ? p : (f.rnd() - 0.5) * 0.04, 0.052, laengsX ? (f.rnd() - 0.5) * 0.04 : p, { keinSchatten: true });
        }
        for (const s of [-1, 1]) b.teil(quader(laengsX ? FELD : 0.06, 0.02, laengsX ? 0.06 : FELD), '#5f4c38', laengsX ? 0 : s * 0.52, 0.056, laengsX ? s * 0.52 : 0, { keinSchatten: true });
      },
    },
    blumen: ['#e8e2f0', '#b98ad0', '#f2d04e'],
  },
  himmel: {
    tag: '#b9d3e0',
    abend: '#e8a48a',
    nacht: '#081424',
    licht: { obenTag: '#d6e8f5', obenNacht: '#3f5a94', bodenTag: '#6a8060', bodenNacht: '#182420', sonne: '#fff2de', mond: '#a8c4ff' },
    sterne: 'nachts',
    wolken: '#f2f5f7',
    voegel: '#1d1d24',
    sicht: 0.95,
    fensterLicht: '#ffa94d',
    glas: '#bfae84',
    rauch: '#d9d6d0',
  },
  umland,
  wetter: 'normal',
  jahreszeiten: true,
};
export default wikinger;
