import * as THREE from 'three';
import type { DekoArt } from '@dorf/shared';
import { Bausatz, giebel, halbkugel, ikosaeder, kasten, kegel, kugel, quader, scheibe, torus, zylinder } from '../bausatz';
import { BODEN, FELD, PLATZ, schachfigur } from '../modelle';
import { jahreszeit, type Jahreszeit } from '../jahreszeit';
import type { Bauer, DekoBauer, DorfStil, GebaeudeArt, Kostuem, WaldSorte } from './typ';
import { drehend, dunkler, fachwerk, fahrzeugAus, fass, fenster, flamme, grundplatte, heller, kiste, kleintier, kreisend, pendelnd, pendler, pulsierend, rad, satteldach, schild, tier, turmUhr, umlandAus, wehend, wippend } from './teile';

/**
 * E270 – Märchenwald: ein Bilderbuch-Dorf. Das Rathaus ist ein Zauberschloss mit bunten Spitztürmchen, die Uni eine
 * Zauberschule, die Bibliothek ein Baum voller Bücher, die Post ein Eulen-Postamt, die Bank eine Zwergen-Schatzhöhle.
 * Pilzhäuser, krumme Hexenhäuschen, runde Türen, Laternen mit Glühwürmchen. Der Bürgermeister ist ein Zauberer, die
 * Agenten sind Wichtel (blaue Mütze = api, rote = Abo), auf den Wegen rollen Kürbiskutschen und Schneckenwagen.
 * Draußen: Riesenpilze, ein Regenbogen, die Bohnenranke in die Wolken, ein Einhorn – und auf dem Hügel schläft ein Drache.
 */

const M = {
  rinde: '#7a5236',
  rindeDunkel: '#523524',
  holzHell: '#c2925a',
  creme: '#fff4dc',
  putz: '#f6e3c0',
  putzRosa: '#f4cfc0',
  stein: '#b6ada0',
  steinDunkel: '#8b8377',
  pflaster: '#d2c3a4',
  moos: '#6dab4c',
  moosDunkel: '#4b8a40',
  gras: '#93cf62',
  rot: '#d9483b',
  orange: '#f0913a',
  gold: '#f4c544',
  tuerkis: '#3fa9a3',
  blau: '#4c78c8',
  violett: '#8656b8',
  rosa: '#ef8fb0',
  lebkuchen: '#a9683a',
  eisen: '#4b4a55',
  dunkel: '#33262e',
  licht: '#fff6b0',
  glut: '#ffd23e',
  wasser: '#59b9e2',
};
const REGENBOGEN = [M.rot, M.orange, M.gold, M.moos, M.blau, M.violett];
const DACHFARBEN = [M.rot, M.violett, M.tuerkis, M.orange, M.blau];
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const B = BODEN;

// ---- Helfer ---------------------------------------------------------------------------------------------

/** Grundstück: helles Pflaster außen, Wiese innen, Moospolster und Grasbüschel an den hinteren Rändern */
function platz(b: Bausatz, flaeche = M.gras, fugen = false) {
  grundplatte(b, { rand: M.pflaster, flaeche, kante: M.steinDunkel, ...(fugen ? { fugen: dunkler(flaeche, 0.07), platten: 8 } : {}) });
  for (const [x, z, s] of [[-2.2, -2.25, 1.2], [2.25, -2.2, 1], [-2.28, 0.3, 0.8], [2.3, -0.6, 0.9], [0.4, -2.3, 0.7]] as const) b.teil(kugel(0.17 * s, 7, 5), M.moos, x, 0.15, z, { sy: 0.35 });
}
/** Trittsteine vom Gehsteig zur Tür */
function trittsteine(b: Bausatz, z0: number, x = 0, farbe = M.stein) {
  let i = 0;
  for (let z = PLATZ / 2 - 0.5; z > z0 + 0.1; z -= 0.34, i++) b.teil(zylinder(0.15 + (i % 2) * 0.03, 0.17, 0.03, 8), i % 2 ? farbe : heller(farbe, 0.05), x + (i % 2 ? 0.1 : -0.08), B + 0.012, z, { keinSchatten: true });
}
/** Blume: Stiel, Blüte, goldene Mitte */
function blume(b: Bausatz, x: number, y: number, z: number, farbe: string, s = 1) {
  b.teil(zylinder(0.012 * s, 0.014 * s, 0.2 * s, 4), M.moosDunkel, x, y + 0.1 * s, z, { keinSchatten: true });
  b.teil(kugel(0.055 * s, 6, 4), farbe, x, y + 0.22 * s, z, { sy: 0.6 });
  b.teil(kugel(0.024 * s, 5, 4), M.gold, x, y + 0.245 * s, z);
}
/** Blumen im Bogen/Haufen: Liste aus [x, z] */
function blumen(b: Bausatz, y: number, liste: readonly (readonly [number, number])[], farben: string[] = [M.rosa, M.creme, M.gold], s = 1) {
  liste.forEach(([x, z], i) => blume(b, x, y, z, farben[i % farben.length]!, s * (0.85 + (i % 3) * 0.15)));
}
/** Fliegenpilz o. Ä.: Stiel, Kappe mit Tupfen (Kappe mit name → Dach) */
function pilz(b: Bausatz, x: number, y: number, z: number, s = 1, farbe = M.rot, o: { name?: string; punkte?: boolean; leuchten?: boolean } = {}) {
  b.teil(zylinder(0.05 * s, 0.075 * s, 0.24 * s, 7), M.creme, x, y + 0.12 * s, z);
  b.teil(zylinder(0.17 * s, 0.15 * s, 0.025 * s, 9), M.putz, x, y + 0.235 * s, z);
  b.teil(halbkugel(0.19 * s, 10), farbe, x, y + 0.24 * s, z, { sy: 0.78, ...(o.name ? { name: o.name } : {}), ...(o.leuchten ? { leuchten: farbe } : {}) });
  if (o.punkte !== false)
    for (let i = 0; i < 5; i++) {
      const a = i * 1.26 + s;
      const r = i === 4 ? 0 : 0.12 * s;
      b.teil(kugel(0.028 * s, 5, 4), M.creme, x + Math.sin(a) * r, y + 0.24 * s + (i === 4 ? 0.145 : 0.095) * s, z + Math.cos(a) * r, { sy: 0.5 });
    }
}
/** Runde Tür (Unterkante y0): Steinbogen, Bretter, Eisenbänder, Knauf in der Mitte, Trittstufe */
function rundtuer(b: Bausatz, x: number, z: number, ry: number, farbe: string, o: { r?: number; y0?: number; rahmen?: string; stufe?: string | false } = {}) {
  const r = o.r ?? 0.42;
  b.mit(x, o.y0 ?? B, z, ry, () => {
    b.teil(zylinder(r + 0.1, r + 0.1, 0.09, 16), o.rahmen ?? M.stein, 0, r + 0.02, 0, { rx: Math.PI / 2 });
    b.teil(zylinder(r, r, 0.08, 16), farbe, 0, r + 0.02, 0.03, { rx: Math.PI / 2 });
    for (const i of [-1, 0, 1]) b.teil(quader(0.016, Math.sqrt(r * r - (i * r * 0.48) ** 2) * 2 - 0.05, 0.012), dunkler(farbe, 0.12), i * r * 0.48, r + 0.02, 0.071, { keinSchatten: true });
    for (const s of [-1, 1]) {
      b.teil(quader(r * 1.05, 0.04, 0.014), M.eisen, -r * 0.36, r + 0.02 + s * r * 0.5, 0.074);
      b.teil(kugel(0.022, 5, 4), M.eisen, -r * 0.8, r + 0.02 + s * r * 0.5, 0.08);
    }
    b.teil(torus(0.05, 0.012), M.gold, 0, r + 0.02, 0.085, { metall: true });
    b.teil(kugel(0.03, 6, 5), M.gold, 0, r + 0.02, 0.09, { metall: true });
    if (o.stufe !== false) b.teil(zylinder(r * 0.95, r * 1.05, 0.06, 10), o.stufe ?? M.steinDunkel, 0, 0.03, 0.16, { sz: 0.55 });
  });
}
/** Fenster mit Blumenkasten und bunten Läden */
function fensterl(b: Bausatz, x: number, y: number, z: number, ry: number, o: { w?: number; h?: number; rahmen?: string; laeden?: string; kasten?: boolean; bogen?: boolean; rund?: boolean } = {}) {
  const w = o.w ?? 0.32;
  const h = o.h ?? 0.4;
  fenster(b, x, y, z, ry, { w, h, rahmen: o.rahmen ?? M.rinde, kreuz: !o.rund, bogen: o.bogen, rund: o.rund });
  b.mit(x, y, z, ry, () => {
    if (o.laeden) for (const s of [-1, 1]) {
      b.teil(kasten(w * 0.5, h + 0.06, 0.03, 0.01), o.laeden, s * (w * 0.78 + 0.05), 0, 0.02);
      b.teil(kugel(0.025, 5, 4), M.creme, s * (w * 0.78 + 0.05), 0.04, 0.04);
    }
    if (o.kasten !== false) {
      const yy = -(o.rund ? w / 2 : h / 2) - 0.1;
      b.teil(kasten(w + 0.16, 0.09, 0.13, 0.02), M.rinde, 0, yy, 0.08);
      for (let i = -1; i <= 1; i++) {
        b.teil(kugel(0.05, 5, 4), M.moosDunkel, i * w * 0.38, yy + 0.07, 0.09);
        b.teil(kugel(0.035, 5, 4), i ? M.rosa : M.gold, i * w * 0.38 + 0.02, yy + 0.115, 0.11);
      }
    }
  });
}
/**
 * Spitzes Märchendach ('dach'): Krempe, Kegel mit Schindelringen und eine krumme Spitze mit goldener Kugel.
 * Gibt die Spitze zurück.
 */
function spitzdach(b: Bausatz, x: number, y: number, z: number, r: number, h: number, farbe: string, o: { name?: string; neig?: number; knauf?: boolean; ecken?: number; ry?: number } = {}) {
  const name = o.name ?? 'dach';
  const zweit = name === 'dach' ? 'dach2' : name;
  const n = o.ecken ?? 10;
  const neig = o.neig ?? 0.35;
  let spitze = V(x, y + h, z);
  b.mit(x, y, z, o.ry ?? 0, () => {
    b.teil(zylinder(r * 0.98, r * 1.1, 0.08, n), dunkler(farbe, 0.09), 0, 0.03, 0, { name: zweit });
    const h1 = h * 0.82;
    b.teil(kegel(r, h1, n), farbe, 0, 0.06 + h1 / 2, 0, { name });
    for (const k of [0.3, 0.55]) b.teil(zylinder(r * (1 - k) * 0.98 + 0.012, r * (1 - k) + 0.04, 0.05, n), dunkler(farbe, 0.09), 0, 0.06 + h1 * k, 0, { name: zweit });
    // krumme Spitze
    const yb = 0.06 + h1 * 0.68;
    const hh = h * 0.42;
    b.teil(kegel(r * 0.3, hh, 7), farbe, -Math.sin(neig) * hh * 0.5, yb + Math.cos(neig) * hh * 0.5, 0, { rz: neig, name });
    const sx = -Math.sin(neig) * hh;
    const sy = yb + Math.cos(neig) * hh;
    if (o.knauf !== false) b.teil(kugel(Math.max(0.05, r * 0.09), 7, 5), M.gold, sx, sy + 0.02, 0, { metall: true });
    const c = Math.cos(o.ry ?? 0);
    const s = Math.sin(o.ry ?? 0);
    spitze = V(x + sx * c, y + sy, z - sx * s);
  });
  return spitze;
}
/** Wimpel an der Dachspitze, weht */
function wimpel(b: Bausatz, p: THREE.Vector3, farbe: string, zweit = M.gold) {
  b.teil(zylinder(0.012, 0.015, 0.42, 5), M.rindeDunkel, p.x, p.y + 0.2, p.z);
  wehend(b, p.x, p.y + 0.36, p.z, (u) => {
    u.teil(giebel(0.2, 0.36, 0.012), farbe, 0.01, 0, 0, { rz: -Math.PI / 2 });
    u.teil(quader(0.035, 0.2, 0.016), zweit, 0.05, 0, 0);
  }, { achse: 'y', staerke: 0.5, tempo: 2.1 });
}
/** Runder Turm mit Sockel, Gesims, Efeu-Tupfen und Spitzdach; gibt die Dachspitze zurück */
function turm(b: Bausatz, x: number, z: number, r: number, h: number, farbe: string, dach: string, o: { y0?: number; dachH?: number; neig?: number; name?: string; fenster?: number[]; winkel?: number; sockel?: string } = {}) {
  const y0 = o.y0 ?? B;
  b.teil(zylinder(r, r * 1.07, h, 12), farbe, x, y0 + h / 2, z);
  if (o.sockel !== '') b.teil(zylinder(r * 1.12, r * 1.2, 0.22, 12), o.sockel ?? M.stein, x, y0 + 0.11, z);
  b.teil(zylinder(r * 1.16, r * 1.02, 0.14, 12), dunkler(farbe, 0.06), x, y0 + h - 0.05, z);
  const a = o.winkel ?? 0;
  for (const fy of o.fenster ?? []) fenster(b, x + Math.sin(a) * r * 1.02, y0 + fy, z + Math.cos(a) * r * 1.02, a, { w: Math.min(0.26, r * 0.6), h: 0.42, rahmen: M.stein, bogen: true });
  return spitzdach(b, x, y0 + h, z, r * 1.32, o.dachH ?? r * 3.2, dach, { neig: o.neig, name: o.name });
}
/** Glühwürmchen-Laterne: krummer Pfahl mit Haken, das Glas pendelt, darin leuchten zwei Würmchen */
function laterne(b: Bausatz, x: number, y: number, z: number, o: { h?: number; ry?: number; licht?: number } = {}) {
  const h = o.h ?? 1.25;
  b.mit(x, y, z, o.ry ?? 0, () => {
    b.teil(zylinder(0.03, 0.045, h, 6), M.rindeDunkel, 0, h / 2, 0, { rz: 0.05 });
    b.teil(zylinder(0.02, 0.025, 0.3, 5), M.rindeDunkel, 0.08, h + 0.02, 0, { rz: -1.1 });
    b.teil(kugel(0.045, 6, 4), M.moos, -0.02, 0.03, 0.03, { sy: 0.5 });
    haengeglas(b, 0.21, h + 0.09, 0);
  });
  b.licht(x, y + h - 0.1, z, o.licht ?? 2.0);
}
/** Das pendelnde Laternenglas allein (Aufhängung = x/y/z) */
function haengeglas(b: Bausatz, x: number, y: number, z: number, s = 1) {
  pendelnd(b, x, y, z, (u) => {
    u.teil(zylinder(0.006, 0.006, 0.1 * s, 4), M.eisen, 0, -0.05 * s, 0);
    u.teil(zylinder(0.05 * s, 0.05 * s, 0.03 * s, 7), M.eisen, 0, -0.1 * s, 0);
    u.teil(kugel(0.085 * s, 8, 6), M.licht, 0, -0.2 * s, 0, { leuchten: M.glut, sy: 1.15 });
  }, { winkel: 0.16, tempo: 1.5 });
}
/** Schwarm Glühwürmchen: ein paar Leuchtpunkte, die gemeinsam kreisen und auf und ab tanzen (ein Zeichenaufruf) */
function gluehwuermchen(b: Bausatz, x: number, y: number, z: number, r = 0.5, n = 5, farbe = M.licht, glut = M.glut) {
  b.lebendig(x, y, z, (u) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + i;
      u.teil(kugel(0.03, 5, 4), farbe, Math.cos(a) * r * (0.5 + ((i * 37) % 10) / 20), ((i * 53) % 10) / 14 - 0.3, Math.sin(a) * r * (0.5 + ((i * 17) % 10) / 20), { leuchten: glut, keinSchatten: true });
    }
  }, (obj, t) => {
    obj.rotation.y = t * 0.45;
    obj.position.y = Math.sin(t * 1.1) * 0.12;
    obj.rotation.z = Math.sin(t * 0.7) * 0.25;
  });
}
/** Schmetterling: flattert im Kreis um (x, y, z) */
function falter(b: Bausatz, x: number, y: number, z: number, r: number, farbe: string, tempo = 0.9) {
  b.lebendig(x, y, z, (u) => {
    for (const s of [-1, 1]) {
      u.teil(kugel(0.05, 5, 4), farbe, 0.015, 0.02, s * 0.045, { sy: 0.18, rx: s * 0.5, keinSchatten: true });
      u.teil(kugel(0.035, 5, 4), farbe, -0.035, 0.015, s * 0.035, { sy: 0.18, rx: s * 0.5, keinSchatten: true });
    }
  }, (obj, t) => {
    const a = t * tempo;
    obj.position.set(Math.cos(a) * r, Math.sin(t * 2.3) * 0.12 + Math.sin(t * 0.7) * 0.1, Math.sin(a) * r * 0.8);
    obj.rotation.y = -a - Math.PI / 2;
    obj.scale.z = 0.35 + Math.abs(Math.sin(t * 11)) * 0.9;
  });
}
/** Wimpelkette zwischen zwei Punkten (hängt leicht durch) */
function wimpelkette(b: Bausatz, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, n = 7, farben = [M.rot, M.gold, M.tuerkis, M.violett]) {
  const ry = -Math.atan2(z1 - z0, x1 - x0);
  const lang = Math.hypot(x1 - x0, z1 - z0);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const y = y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * lang * 0.08;
    b.teil(giebel(lang / n * 0.75, 0.16, 0.012), farben[i % farben.length]!, x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t, { ry, rz: Math.PI, keinSchatten: true });
  }
  for (let i = 0; i < 4; i++) {
    const t = (i + 0.5) / 4;
    const steig = (y1 - y0) / (lang || 1) - Math.cos(t * Math.PI) * Math.PI * 0.08;
    b.teil(quader(lang / 4 + 0.03, 0.012, 0.012), M.rindeDunkel, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * lang * 0.08 + 0.006, z0 + (z1 - z0) * t, { ry, rz: Math.atan(steig), keinSchatten: true });
  }
}
/** Krummer Steinschornstein; gibt den Rauchpunkt zurück */
function kamin(b: Bausatz, x: number, y: number, z: number, h = 0.8, neig = 0.12) {
  for (let i = 0; i < 3; i++) b.teil(kasten(0.3 - i * 0.03, h / 3 + 0.03, 0.3 - i * 0.03, 0.04), i % 2 ? M.steinDunkel : M.stein, x + i * neig * 0.5, y + (i + 0.5) * (h / 3), z, { rz: -neig * i * 0.5 });
  b.teil(kasten(0.34, 0.08, 0.34, 0.03), M.steinDunkel, x + neig, y + h + 0.02, z);
  return V(x + neig, y + h + 0.14, z);
}
/** Efeu/Rosenranke an einer Wand (Blick +z): Blätter schlängeln sich hinauf, dazwischen Blüten */
function ranke(b: Bausatz, x: number, y0: number, z: number, h: number, ry = 0, bluete = M.rosa) {
  b.mit(x, y0, z, ry, () => {
    const n = Math.round(h / 0.13);
    for (let i = 0; i < n; i++) {
      const xx = Math.sin(i * 0.9) * 0.1;
      b.teil(kugel(0.06, 5, 4), i % 3 ? M.moosDunkel : M.moos, xx, i * 0.13 + 0.05, 0.03, { sz: 0.5 });
      if (i % 3 === 1) b.teil(kugel(0.035, 5, 4), bluete, xx + 0.05, i * 0.13 + 0.07, 0.06);
    }
  });
}
/** Hängendes Schild an einem Ausleger (zeigt nach vorn, schaukelt) */
function haengeschild(b: Bausatz, text: string, x: number, y: number, z: number, o: { w?: number; grund?: string; schrift?: string } = {}) {
  const w = o.w ?? 1.0;
  b.teil(quader(w + 0.2, 0.05, 0.05), M.rindeDunkel, x, y + 0.03, z);
  for (const s of [-1, 1]) b.teil(kugel(0.04, 6, 4), M.gold, x + s * (w / 2 + 0.1), y + 0.03, z, { metall: true });
  pendelnd(b, x, y, z, (u) => {
    for (const s of [-1, 1]) u.teil(zylinder(0.008, 0.008, 0.1, 4), M.eisen, s * w * 0.4, -0.05, 0);
    schild(u, text, 0, -0.22, 0, 0, w, 0.24, { grund: o.grund ?? M.creme, schrift: o.schrift ?? M.dunkel, rahmen: M.rinde });
  }, { achse: 'x', winkel: 0.1, tempo: 1.3 });
}
/** Eule: sitzt, der Kopf dreht sich (lebendig) oder ganz still */
function eule(b: Bausatz, x: number, y: number, z: number, ry = 0, s = 1, farbe = M.rinde, lebt = true) {
  b.mit(x, y, z, ry, () => {
    b.teil(kugel(0.1 * s, 8, 6), farbe, 0, 0.11 * s, 0, { sy: 1.2 });
    b.teil(kugel(0.07 * s, 6, 5), M.putz, 0, 0.09 * s, 0.045 * s, { sy: 1.2 });
    for (const q of [-1, 1]) b.teil(kugel(0.05 * s, 5, 4), dunkler(farbe, 0.08), q * 0.085 * s, 0.11 * s, -0.01, { sy: 1.5, sx: 0.5 });
    const kopf = (u: Bausatz) => {
      u.teil(kugel(0.09 * s, 8, 6), farbe, 0, 0.04 * s, 0, { sy: 0.85 });
      for (const q of [-1, 1]) {
        u.teil(kugel(0.036 * s, 6, 5), M.creme, q * 0.04 * s, 0.05 * s, 0.065 * s, { sz: 0.5 });
        u.teil(kugel(0.016 * s, 5, 4), M.dunkel, q * 0.04 * s, 0.05 * s, 0.085 * s);
        u.teil(kegel(0.025 * s, 0.07 * s, 4), farbe, q * 0.06 * s, 0.13 * s, 0, { rz: -q * 0.4 });
      }
      u.teil(kegel(0.018 * s, 0.04 * s, 4), M.gold, 0, 0.025 * s, 0.09 * s, { rx: Math.PI / 2 });
    };
    if (lebt) b.lebendig(0, 0.2 * s, 0, kopf, (obj, t) => {
      const takt = (t * 0.5) % 4;
      obj.rotation.y = takt < 1 ? Math.sin(takt * Math.PI) * 1.4 : takt > 2 && takt < 3 ? -Math.sin((takt - 2) * Math.PI) * 1.2 : 0;
      obj.rotation.z = Math.sin(t * 0.8) * 0.12;
    });
    else b.mit(0, 0.2 * s, 0, 0, () => kopf(b));
  });
}
/** Zaunstück aus krummen Latten (entlang x, Länge lang) */
function lattenzaun(b: Bausatz, x: number, y: number, z: number, lang: number, ry = 0, farbe = M.creme) {
  b.mit(x, y, z, ry, () => {
    const n = Math.max(3, Math.round(lang / 0.17));
    for (let i = 0; i < n; i++) {
      const xx = -lang / 2 + ((i + 0.5) * lang) / n;
      const hh = 0.34 + ((i * 7) % 3) * 0.04;
      b.teil(kasten(0.09, hh, 0.03, 0.012), i % 2 ? farbe : dunkler(farbe, 0.04), xx, hh / 2, 0, { rz: (((i * 13) % 5) - 2) * 0.03 });
      b.teil(kegel(0.055, 0.08, 4), i % 2 ? farbe : dunkler(farbe, 0.04), xx, hh + 0.035, 0, { sz: 0.4 });
    }
    for (const yy of [0.1, 0.26]) b.teil(quader(lang, 0.03, 0.02), M.holzHell, 0, yy, -0.02);
  });
}
/** Kleiner Märchenbaum auf dem Grundstück: geschwungener Stamm, runde Kronen, ein paar Äpfel */
function baeumchen(b: Bausatz, x: number, y: number, z: number, s = 1, frucht: string | null = M.rot) {
  const laub = laubM();
  b.mit(x, y, z, x * 3 + z, () => {
    b.teil(zylinder(0.07, 0.11, 0.5, 6), M.rinde, 0, 0.25, 0, { rz: 0.12 });
    b.teil(zylinder(0.05, 0.07, 0.4, 6), M.rinde, -0.06, 0.65, 0, { rz: -0.2 });
    b.teil(ikosaeder(0.42, 1), laub[0]!, 0, 1.05, 0, { flach: true });
    b.teil(ikosaeder(0.28, 1), laub[1]!, 0.3, 0.85, 0.1, { flach: true });
    b.teil(ikosaeder(0.25, 1), laub[2 % laub.length]!, -0.28, 0.9, -0.1, { flach: true });
    if (frucht) for (const [fx, fy, fz] of [[0.2, 0.95, 0.3], [-0.25, 1.05, 0.25], [0.05, 0.75, 0.36], [0.38, 0.75, 0.2]] as const) b.teil(kugel(0.045, 6, 4), frucht, fx, fy, fz);
  }, s);
}
/** Laubfarben des Märchenwalds je Jahreszeit (satt und ein wenig bunt) */
function laubM(j: Jahreszeit = jahreszeit()): string[] {
  switch (j) {
    case 'fruehling':
      return ['#7fd45a', '#f7b6cf', '#9be06a', '#6cc552'];
    case 'herbst':
      return ['#f0913a', '#d9612a', '#f4c544', '#c8452c'];
    case 'winter':
      return ['#e4edf2', '#cfdde6', '#a9c4b4', '#f1f6f9'];
    default:
      return ['#5cba4e', '#4aa648', '#78c95a', '#3f9a52'];
  }
}

// ---- Gebäude --------------------------------------------------------------------------------------------

/** Rathaus = Zauberschloss „Sternenstaub“: rosa Mauern, fünf Türmchen mit bunten Spitzdächern, rundes Goldtor */
const rathaus: Bauer = (b) => {
  platz(b, M.pflaster, true);
  const mz = -0.55;
  // Hauptbau mit Sockel, Gesimsen und Zuckerguss-Zinnen
  b.teil(kasten(2.72, 0.3, 2.02, 0.04), M.stein, 0, B + 0.15, mz);
  b.teil(kasten(2.5, 1.95, 1.8, 0.06), M.putzRosa, 0, B + 1.12, mz);
  b.teil(kasten(2.6, 0.08, 1.9, 0.03), M.creme, 0, B + 1.22, mz);
  b.teil(kasten(2.66, 0.14, 1.96, 0.04), M.creme, 0, B + 2.08, mz);
  for (let i = 0; i < 9; i++) {
    const x = -1.2 + i * 0.3;
    if (Math.abs(x) > 0.5) b.teil(kasten(0.17, 0.2, 0.14, 0.04), M.creme, x, B + 2.24, mz + 0.9);
    b.teil(kasten(0.17, 0.2, 0.14, 0.04), M.creme, x, B + 2.24, mz - 0.9);
  }
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) b.teil(kasten(0.14, 0.2, 0.17, 0.04), M.creme, s * 1.25, B + 2.24, mz - 0.6 + i * 0.3);
  // Torhaus mit Giebel, Rosenfenster und Goldstern
  const gz = mz + 0.95;
  b.teil(kasten(1.2, 2.55, 0.56, 0.05), M.putz, 0, B + 1.28, gz);
  b.teil(kasten(1.3, 0.1, 0.64, 0.03), M.creme, 0, B + 2.55, gz);
  spitzdach(b, 0, B + 2.58, gz, 0.78, 1.5, M.violett, { ecken: 4, ry: Math.PI / 4, neig: 0.3 });
  rundtuer(b, 0, gz + 0.29, 0, M.rot, { r: 0.46, rahmen: M.gold, stufe: M.stein });
  b.teil(kasten(1.0, 0.07, 0.5, 0.02), M.stein, 0, B + 0.035, gz + 0.55);
  fenster(b, 0, B + 1.72, gz + 0.29, 0, { rund: true, w: 0.42, rahmen: M.gold });
  for (let i = 0; i < 6; i++) b.teil(quader(0.02, 0.4, 0.02), M.gold, 0, B + 1.72, gz + 0.335, { rz: (i * Math.PI) / 6 });
  b.teil(ikosaeder(0.11, 0), M.gold, 0, B + 2.3, gz + 0.3, { metall: true, flach: true });
  // Balkon über dem Tor
  b.teil(kasten(0.9, 0.06, 0.22, 0.02), M.creme, 0, B + 1.22, gz + 0.36);
  for (let i = -2; i <= 2; i++) b.teil(zylinder(0.02, 0.025, 0.16, 5), M.creme, i * 0.19, B + 1.33, gz + 0.44);
  b.teil(quader(0.9, 0.03, 0.03), M.gold, 0, B + 1.42, gz + 0.44);
  // lange Banner links und rechts vom Tor (wehen)
  for (const s of [-1, 1])
    wehend(b, s * 0.46, B + 2.35, gz + 0.3, (u) => {
      u.teil(quader(0.22, 0.04, 0.03), M.gold, 0, 0, 0);
      u.teil(kasten(0.2, 0.95, 0.014, 0.005), M.violett, 0, -0.49, 0);
      u.teil(ikosaeder(0.06, 0), M.gold, 0, -0.4, 0.012, { sz: 0.3, flach: true });
      u.teil(giebel(0.2, 0.12, 0.014), M.violett, 0, -0.96, 0, { rz: Math.PI });
    }, { staerke: 0.07, tempo: 1.5 });
  // fünf Türme
  const spitzen = [
    turm(b, -1.3, mz + 0.95, 0.4, 2.55, M.putz, M.rot, { fenster: [1.0, 1.9], dachH: 1.45, neig: 0.4 }),
    turm(b, 1.3, mz + 0.95, 0.36, 3.05, M.putz, M.tuerkis, { fenster: [1.2, 2.3], dachH: 1.4, neig: -0.35 }),
    turm(b, -1.25, mz - 0.9, 0.42, 3.4, M.putz, M.tuerkis, { fenster: [2.6], winkel: -Math.PI / 2, dachH: 1.5, neig: 0.3 }),
    turm(b, 1.25, mz - 0.9, 0.38, 2.8, M.putz, M.rot, { fenster: [2.1], winkel: Math.PI / 2, dachH: 1.3, neig: -0.4 }),
  ];
  const haupt = turm(b, 0, mz - 0.25, 0.58, 2.35, M.putzRosa, M.violett, { y0: B + 2.1, fenster: [0.85, 1.6], dachH: 2.15, neig: 0.28, sockel: M.creme });
  for (const s of [-1, 1]) fenster(b, s * 0.6, B + 3.4, mz - 0.25, (s * Math.PI) / 2, { w: 0.24, h: 0.42, rahmen: M.stein, bogen: true });
  spitzen.forEach((p, i) => wimpel(b, p, i % 2 ? M.gold : M.rosa, i % 2 ? M.rot : M.gold));
  // goldener Stern auf dem Hauptturm dreht sich, Glühwürmchen umtanzen ihn
  drehend(b, haupt.x, haupt.y + 0.3, haupt.z, (u) => {
    u.teil(ikosaeder(0.15, 0), M.gold, 0, 0, 0, { leuchten: M.glut, flach: true });
    for (let i = 0; i < 4; i++) u.teil(kegel(0.05, 0.2, 4), M.gold, Math.sin((i * Math.PI) / 2) * 0.2, 0, Math.cos((i * Math.PI) / 2) * 0.2, { rx: (Math.cos((i * Math.PI) / 2) * Math.PI) / 2, rz: (-Math.sin((i * Math.PI) / 2) * Math.PI) / 2, leuchten: M.glut });
  }, { achse: 'y', tempo: 0.9 });
  b.teil(zylinder(0.012, 0.012, 0.3, 4), M.gold, haupt.x, haupt.y + 0.13, haupt.z, { metall: true });
  b.licht(haupt.x, haupt.y + 0.3, haupt.z, 2.6);
  gluehwuermchen(b, 0, B + 4.6, mz - 0.25, 1.0, 7);
  // Fenster am Hauptbau
  for (const s of [-1, 1]) {
    fensterl(b, s * 0.74, B + 0.75, mz + 0.9, 0, { w: 0.26, h: 0.42, rahmen: M.creme, bogen: true });
    fenster(b, s * 0.74, B + 1.68, mz + 0.9, 0, { w: 0.24, h: 0.4, rahmen: M.creme, bogen: true });
    for (const fz of [-0.45, 0.25]) fenster(b, s * 1.25, B + 1.6, mz + fz, (s * Math.PI) / 2, { w: 0.24, h: 0.42, rahmen: M.creme, bogen: true });
    ranke(b, s * 0.98, B + 0.3, mz + 0.91, 1.7, 0, s < 0 ? M.rosa : M.rot);
    // Laternen am Tor, Formschnitt-Bäumchen, Rosenbeete
    b.teil(quader(0.26, 0.04, 0.04), M.gold, s * 0.72, B + 1.1, gz + 0.3);
    haengeglas(b, s * 0.82, B + 1.09, gz + 0.3, 1.1);
    b.licht(s * 0.82, B + 0.9, gz + 0.35, 2.0);
    b.teil(zylinder(0.16, 0.13, 0.2, 8), M.steinDunkel, s * 1.95, B + 0.1, 1.2);
    b.teil(kegel(0.2, 0.55, 8), M.moosDunkel, s * 1.95, B + 0.45, 1.2);
    b.teil(kugel(0.11, 7, 5), M.moos, s * 1.95, B + 0.78, 1.2);
    b.teil(kasten(0.9, 0.1, 0.34, 0.04), M.rinde, s * 1.5, B + 0.05, 1.62 - 0.9);
    blumen(b, B + 0.08, [[s * 1.2, 0.72], [s * 1.45, 0.76], [s * 1.7, 0.7], [s * 1.85, 0.78]], [M.rosa, M.creme, M.rot]);
  }
  // roter Teppich mit Goldrand bis zum Gehsteig
  b.teil(quader(0.62, 0.012, 1.25), M.rot, 0, B + 0.012, 1.55, { keinSchatten: true });
  for (const s of [-1, 1]) b.teil(quader(0.04, 0.014, 1.25), M.gold, s * 0.31, B + 0.013, 1.55, { keinSchatten: true });
  falter(b, -1.5, B + 0.75, 0.9, 0.45, M.gold);
  const schlot = kamin(b, 0.72, B + 2.1, mz - 0.55, 0.75);
  return { rauch: [schlot], hoehe: 7.0, anker: { fahne: [2.15, B, 2.05] } };
};

/** Uni = Zauberschule: krumme Fachwerkhalle mit steilem Dach, Sternwarten-Turm, schwebende Kerzen, Runenkreis */
const uni: Bauer = (b) => {
  platz(b);
  trittsteine(b, 0.5, -0.25);
  const hx = -0.3;
  const hz = -0.75;
  b.teil(kasten(3.2, 1.2, 1.7, 0.05), M.stein, hx, B + 0.6, hz);
  b.teil(kasten(3.28, 0.2, 1.78, 0.03), M.steinDunkel, hx, B + 0.1, hz);
  b.teil(kasten(3.4, 0.12, 1.9, 0.03), M.rindeDunkel, hx, B + 1.22, hz);
  b.teil(kasten(3.36, 0.95, 1.86, 0.04), M.putz, hx, B + 1.75, hz);
  fachwerk(b, 3.36, 0.95, B + 1.28, hz + 0.93, 0, M.rinde, { x: hx, felder: 5 });
  fachwerk(b, 1.86, 0.95, B + 1.28, hz, -Math.PI / 2, M.rinde, { x: hx - 1.68, felder: 2 });
  satteldach(b, 3.36, 1.86, 1.55, B + 2.22, M.violett, { x: hx, z: hz, giebel: M.putz, ueberstand: 0.26, first: M.rindeDunkel });
  // Gaube mit Rundfenster
  b.teil(kasten(0.56, 0.55, 0.6, 0.04), M.putz, hx - 0.6, B + 2.75, hz + 0.72);
  b.teil(giebel(0.7, 0.36, 0.7), dunkler(M.violett, 0.07), hx - 0.6, B + 3.0, hz + 0.72, { name: 'dach2' });
  fenster(b, hx - 0.6, B + 2.78, hz + 1.02, 0, { rund: true, w: 0.3, rahmen: M.rinde });
  // Fenster: unten Bögen mit Blumenkästen, oben Sprossen
  for (const fx of [-1.25, -0.72, 0.72, 1.05]) fensterl(b, hx + fx, B + 0.68, hz + 0.85, 0, { w: 0.26, h: 0.44, rahmen: M.steinDunkel, bogen: true });
  for (let i = 0; i < 5; i++) if (i !== 2) fenster(b, hx - 1.344 + i * 0.672, B + 1.76, hz + 0.95, 0, { w: 0.26, h: 0.36, rahmen: M.rinde, kreuz: true });
  rundtuer(b, hx, hz + 0.86, 0, M.violett, { r: 0.44, rahmen: M.steinDunkel });
  schild(b, 'ZAUBERSCHULE', hx, B + 1.76, hz + 0.97, 0, 0.62, 0.17, { grund: M.dunkel, schrift: M.gold, rahmen: M.gold });
  // Sternwarten-Turm rechts mit Fernrohr
  const tx = 1.62;
  const sp = turm(b, tx, hz + 0.25, 0.52, 3.55, M.putzRosa, M.tuerkis, { fenster: [1.1, 2.2, 3.0], dachH: 1.75, neig: -0.35 });
  for (const yy of [1.5, 2.6]) b.teil(zylinder(0.545, 0.545, 0.06, 12), M.creme, tx, B + yy, hz + 0.25);
  b.teil(zylinder(0.07, 0.1, 0.75, 8), M.gold, tx + 0.34, B + 4.25, hz + 0.6, { rx: 0.75, rz: -0.5, metall: true });
  b.teil(zylinder(0.11, 0.11, 0.06, 8), M.eisen, tx + 0.47, B + 4.5, hz + 0.84, { rx: 0.75, rz: -0.5 });
  // Sternen-Mobile über der Turmspitze
  drehend(b, sp.x, sp.y + 0.28, sp.z, (u) => {
    u.teil(torus(0.26, 0.012), M.gold, 0, 0, 0, { rx: Math.PI / 2, metall: true });
    for (let i = 0; i < 3; i++) u.teil(ikosaeder(0.055, 0), M.licht, Math.cos(i * 2.1) * 0.26, -0.08, Math.sin(i * 2.1) * 0.26, { leuchten: M.glut, flach: true });
    u.teil(torus(0.09, 0.03), M.licht, 0, 0.02, 0, { leuchten: M.glut });
  }, { achse: 'y', tempo: 0.6 });
  b.teil(zylinder(0.01, 0.01, 0.3, 4), M.gold, sp.x, sp.y + 0.14, sp.z);
  // kleines Treppentürmchen links
  const sl = turm(b, hx - 1.7, hz + 0.95, 0.32, 2.0, M.stein, M.rot, { fenster: [1.3], dachH: 1.15, neig: 0.45, sockel: M.steinDunkel });
  wimpel(b, sl, M.gold, M.violett);
  eule(b, hx - 1.7, B + 2.02, hz + 1.3, 0.3, 0.9, M.stein, false);
  // schwebende Kerzen über dem Eingang
  for (const [kx, ky, kz] of [[-0.75, 1.55, 0.75], [-0.1, 1.85, 1.0], [0.4, 1.5, 0.6]] as const)
    wippend(b, hx + kx, B + ky, hz + 0.9 + kz * 0.5, (u) => {
      u.teil(zylinder(0.035, 0.035, 0.2, 6), M.creme, 0, 0, 0);
      u.teil(kegel(0.035, 0.1, 5), M.licht, 0, 0.15, 0, { leuchten: M.glut, keinSchatten: true });
    }, { hub: 0.09, tempo: 1.1 });
  b.licht(hx - 0.1, B + 1.7, hz + 1.3, 2.4);
  // Runenkreis mit Kristallkugel
  b.mit(1.05, B, 1.05, 0, () => {
    b.teil(torus(0.5, 0.025), M.gold, 0, 0.015, 0, { rx: Math.PI / 2, leuchten: M.glut });
    b.teil(torus(0.3, 0.015), M.gold, 0, 0.015, 0, { rx: Math.PI / 2, leuchten: M.glut });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      b.teil(kasten(0.1, 0.16, 0.07, 0.03), M.steinDunkel, Math.sin(a) * 0.5, 0.07, Math.cos(a) * 0.5, { ry: a });
      b.teil(quader(0.04, 0.07, 0.01), M.tuerkis, Math.sin(a) * 0.54, 0.09, Math.cos(a) * 0.54, { ry: a, leuchten: M.tuerkis });
    }
    b.teil(zylinder(0.07, 0.12, 0.34, 7), M.stein, 0, 0.17, 0);
    pulsierend(b, 0, 0.47, 0, (u) => u.teil(kugel(0.14, 10, 8), M.tuerkis, 0, 0, 0, { leuchten: M.tuerkis, glanz: true }), { von: 0.9, bis: 1.12, tempo: 1.6 });
    b.licht(0, 0.5, 0, 1.6);
  });
  // schwebendes Zauberbuch auf dem Pult, Besen an der Wand
  b.mit(-1.75, B, 1.2, 0.5, () => {
    b.teil(zylinder(0.09, 0.14, 0.5, 6), M.rinde, 0, 0.25, 0);
    b.teil(kasten(0.36, 0.05, 0.3, 0.02), M.holzHell, 0, 0.52, 0, { rx: 0.25 });
    wippend(b, 0, 0.82, 0, (u) => {
      for (const s of [-1, 1]) {
        u.teil(kasten(0.2, 0.03, 0.26, 0.01), M.violett, s * 0.095, 0, 0, { rz: s * 0.3 });
        u.teil(kasten(0.18, 0.03, 0.23, 0.01), M.creme, s * 0.09, 0.02, 0, { rz: s * 0.3 });
      }
    }, { hub: 0.07, tempo: 1.4, schaukel: 0.12, dreh: 0.35 });
  });
  for (const [bx, n] of [[0.62, 0.22], [0.8, 0.3]] as const) {
    b.teil(zylinder(0.016, 0.016, 0.95, 5), M.holzHell, hx + bx, B + 0.5, hz + 0.95, { rx: -n });
    b.teil(kegel(0.09, 0.28, 6), M.gold, hx + bx, B + 0.14, hz + 1.06, { rx: Math.PI - n });
  }
  baeumchen(b, -2.0, B, -2.0, 0.85, null);
  const schlot = kamin(b, hx - 0.9, B + 3.0, hz - 0.4, 0.95, -0.12);
  return { rauch: [schlot, V(1.05, B + 0.7, 1.05)], hoehe: 6.0 };
};

/** Bibliothek = der Bücherbaum: hohler Riesenbaum mit Regalen in der Rinde, Lesebalkon und fliegenden Büchern */
const BUCHFARBEN = [M.rot, M.blau, M.gold, M.violett, M.tuerkis];
function buch(b: Bausatz, x: number, y: number, z: number, i: number, ry = 0) {
  b.teil(kasten(0.22, 0.055, 0.16, 0.012), BUCHFARBEN[i % BUCHFARBEN.length]!, x, y, z, { ry });
  b.teil(quader(0.2, 0.035, 0.14), M.creme, x + Math.cos(ry) * 0.012, y, z - Math.sin(ry) * 0.012, { ry });
}
const bibliothek: Bauer = (b) => {
  platz(b);
  trittsteine(b, 1.0, 0.05);
  const tz = -0.45;
  const laub = laubM();
  // Wurzeln
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + 0.35;
    if (Math.abs(Math.sin(a)) < 0.3 && Math.cos(a) > 0) continue;
    b.teil(kugel(0.34, 6, 5), M.rinde, Math.sin(a) * 1.22, B + 0.1, tz + Math.cos(a) * 1.2, { sy: 0.8, flach: true });
    b.teil(kugel(0.2, 6, 4), M.rindeDunkel, Math.sin(a) * 1.6, B + 0.04, tz + Math.cos(a) * 1.55, { sy: 0.6, flach: true });
  }
  // Stamm in zwei Stücken, Borke
  b.teil(zylinder(1.04, 1.3, 1.4, 10), M.rinde, 0, B + 0.7, tz, { flach: true });
  b.teil(zylinder(0.92, 1.04, 2.0, 10), M.rinde, 0, B + 2.4, tz, { flach: true });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + 0.31;
    if (Math.abs(a - TAU) < 0.5 || a < 0.5) continue;
    b.teil(kasten(0.07, 2.6, 0.05, 0.02), M.rindeDunkel, Math.sin(a) * 1.06, B + 1.6, tz + Math.cos(a) * 1.06, { ry: a, rx: -0.1 });
  }
  // Tür mit Vordach aus Moos
  rundtuer(b, 0, tz + 1.2, 0, M.rot, { r: 0.42, rahmen: M.rindeDunkel });
  b.teil(kasten(1.1, 0.07, 0.42, 0.03), M.rindeDunkel, 0, B + 1.08, tz + 1.3, { rx: 0.2 });
  b.teil(kasten(1.04, 0.07, 0.4, 0.03), M.moos, 0, B + 1.13, tz + 1.3, { rx: 0.2 });
  haengeschild(b, 'BÜCHERBAUM', 0, B + 1.52, tz + 1.42, { w: 0.9, grund: M.creme });
  for (const s of [-1, 1]) b.teil(quader(0.04, 0.5, 0.04), M.rindeDunkel, s * 0.5, B + 1.32, tz + 1.42);
  // Regal-Nischen voller Bücher in der Rinde
  const regal = (a: number, y: number, r: number, reihen: number) =>
    b.mit(Math.sin(a) * r, B + y, tz + Math.cos(a) * r, a, () => {
      b.teil(kasten(0.62, reihen * 0.3 + 0.08, 0.14, 0.03), M.dunkel, 0, 0, 0);
      b.teil(zylinder(0.31, 0.31, 0.14, 12), M.dunkel, 0, reihen * 0.15, 0, { rx: Math.PI / 2 });
      for (let k = 0; k < reihen; k++) {
        const yy = -reihen * 0.15 + 0.05 + k * 0.3;
        b.teil(quader(0.6, 0.03, 0.14), M.holzHell, 0, yy - 0.015, 0.02);
        for (let i = 0; i < 6; i++) {
          const hh = 0.17 + ((i * 7 + k * 3) % 4) * 0.02;
          b.teil(quader(0.07, hh, 0.09), BUCHFARBEN[(i + k * 2) % 5]!, -0.24 + i * 0.095, yy + hh / 2, 0.045, { rz: i === 4 && k % 2 ? 0.22 : 0 });
        }
      }
    });
  regal(0.82, 0.95, 1.13, 3);
  regal(-0.82, 0.95, 1.13, 3);
  regal(0.5, 2.5, 0.93, 2);
  regal(-0.55, 2.35, 0.93, 2);
  regal(2.0, 1.3, 1.08, 3);
  // Fenster
  fensterl(b, 0, B + 2.05, tz + 1.0, 0, { rund: true, w: 0.34, rahmen: M.holzHell });
  for (const a of [1.45, -1.5, 2.8]) fenster(b, Math.sin(a) * 1.02, B + 2.15, tz + Math.cos(a) * 1.02, a, { rund: true, w: 0.3, rahmen: M.holzHell });
  // Wendeltreppe aus Brettern um den Stamm
  for (let i = 0; i < 9; i++) {
    const a = 1.15 + i * 0.36;
    const y = 0.42 + i * 0.33;
    const r = 1.32 - y * 0.09;
    b.teil(kasten(0.52, 0.05, 0.26, 0.015), M.holzHell, Math.sin(a) * r, B + y, tz + Math.cos(a) * r, { ry: a + Math.PI / 2 });
    b.teil(zylinder(0.015, 0.015, 0.34, 4), M.rindeDunkel, Math.sin(a) * (r + 0.22), B + y + 0.18, tz + Math.cos(a) * (r + 0.22));
  }
  // Lesebalkon rundum
  b.teil(zylinder(1.32, 1.22, 0.08, 12), M.holzHell, 0, B + 3.42, tz);
  b.teil(torus(1.28, 0.022), M.rindeDunkel, 0, B + 3.78, tz, { rx: Math.PI / 2 });
  for (let i = 0; i < 12; i++) b.teil(zylinder(0.02, 0.02, 0.34, 4), M.rindeDunkel, Math.sin((i / 12) * TAU) * 1.28, B + 3.62, tz + Math.cos((i / 12) * TAU) * 1.28);
  b.teil(zylinder(0.7, 0.92, 0.7, 10), M.rinde, 0, B + 3.75, tz, { flach: true });
  buch(b, 0.6, B + 3.5, tz + 0.95, 0, 0.4);
  buch(b, 0.62, B + 3.56, tz + 0.95, 2, 0.9);
  // Äste und Krone (= Dach)
  for (const [a, n] of [[0.7, 0.75], [2.4, 0.85], [3.9, 0.7], [5.3, 0.8]] as const) b.teil(zylinder(0.14, 0.26, 1.5, 6), M.rinde, Math.sin(a) * 0.6, B + 4.45, tz + Math.cos(a) * 0.6, { rz: -Math.sin(a) * n, rx: Math.cos(a) * n, flach: true });
  b.teil(ikosaeder(1.25, 1), laub[0]!, 0, B + 5.45, tz, { flach: true, name: 'dach' });
  b.teil(ikosaeder(0.9, 1), laub[1]!, -1.15, B + 4.85, tz + 0.25, { flach: true, name: 'dach2' });
  b.teil(ikosaeder(0.95, 1), laub[2 % laub.length]!, 1.1, B + 4.95, tz - 0.3, { flach: true, name: 'dach' });
  b.teil(ikosaeder(0.8, 1), laub[1]!, 0.25, B + 4.75, tz + 1.0, { flach: true, name: 'dach2' });
  b.teil(ikosaeder(0.8, 1), laub[3 % laub.length]!, -0.3, B + 4.9, tz - 1.05, { flach: true, name: 'dach2' });
  for (const [fx, fy, fz] of [[-1.1, 4.3, 0.9], [0.9, 4.25, 0.55], [1.5, 4.5, -0.2], [-0.5, 4.15, 1.25]] as const) b.teil(kugel(0.07, 6, 4), M.rot, fx, B + fy, tz + fz);
  // Laternen in den Ästen, Eule auf dem Aststumpf
  for (const [lx, ly, lz] of [[-1.2, 4.05, 0.75], [1.15, 4.1, 0.6], [0.3, 4.0, 1.5]] as const) {
    haengeglas(b, lx, B + ly, tz + lz, 1.2);
    b.licht(lx, B + ly - 0.25, tz + lz, 2.0);
  }
  b.teil(zylinder(0.07, 0.1, 0.7, 6), M.rinde, -1.3, B + 2.75, tz + 0.35, { rz: 1.25, flach: true });
  eule(b, -1.5, B + 2.84, tz + 0.35, -0.5, 1.15);
  // fliegende Bücher kreisen um die Krone
  for (const [r, y, tp] of [[1.9, 3.3, 0.5], [1.6, 4.0, -0.7]] as const)
    kreisend(b, 0, B + y, tz, r, (u) => {
      for (const s of [-1, 1]) {
        u.teil(kasten(0.2, 0.025, 0.15, 0.008), tp > 0 ? M.rot : M.blau, 0, 0.03, s * 0.07, { rx: -s * 0.55 });
        u.teil(kasten(0.18, 0.025, 0.13, 0.008), M.creme, 0, 0.045, s * 0.065, { rx: -s * 0.55 });
      }
    }, { tempo: tp, hub: 0.2, neigung: 0.1 });
  gluehwuermchen(b, 0.9, B + 1.6, tz + 1.5, 0.45, 5);
  // Bücherstapel, Lesestumpf, Leiter
  for (let i = 0; i < 4; i++) buch(b, -1.55, B + 0.03 + i * 0.058, 1.3, i, i * 0.5);
  for (let i = 0; i < 2; i++) buch(b, -1.25, B + 0.03 + i * 0.058, 1.5, i + 3, 1 + i);
  b.teil(zylinder(0.24, 0.27, 0.3, 8), M.rinde, 1.6, B + 0.15, 1.25, { flach: true });
  b.teil(zylinder(0.22, 0.22, 0.02, 8), M.holzHell, 1.6, B + 0.31, 1.25);
  buch(b, 1.6, B + 0.35, 1.25, 1, 0.4);
  for (const s of [-1, 1]) b.teil(quader(0.035, 1.5, 0.035), M.holzHell, 1.05 + s * 0.14, B + 0.72, tz + 1.45, { rx: -0.3 });
  for (let i = 0; i < 5; i++) b.teil(quader(0.28, 0.03, 0.03), M.holzHell, 1.05, B + 0.25 + i * 0.27, tz + 1.6 - i * 0.083);
  blumen(b, B, [[-0.75, 1.75], [0.8, 1.75], [-1.95, 0.6], [2.0, 0.3]]);
  return { rauch: [V(0.75, B + 3.9, tz - 0.6)], hoehe: 6.9 };
};

/** Post = Eulen-Postamt: Fachwerkhäuschen mit Eulenturm, Briefe an der Leine, Pilz-Briefkasten */
const post: Bauer = (b) => {
  platz(b);
  trittsteine(b, 0.6, -0.6);
  const hx = -0.6;
  const hz = -0.55;
  b.teil(kasten(2.4, 1.0, 1.8, 0.06), M.stein, hx, B + 0.5, hz);
  b.teil(kasten(2.48, 0.2, 1.88, 0.03), M.steinDunkel, hx, B + 0.1, hz);
  b.teil(kasten(2.6, 0.1, 2.0, 0.03), M.rindeDunkel, hx, B + 1.02, hz);
  b.teil(kasten(2.54, 0.85, 1.94, 0.04), M.putz, hx, B + 1.48, hz);
  fachwerk(b, 2.54, 0.85, B + 1.06, hz + 0.97, 0, M.rinde, { x: hx, felder: 4 });
  fachwerk(b, 1.94, 0.85, B + 1.06, hz, -Math.PI / 2, M.rinde, { x: hx - 1.27, felder: 2 });
  satteldach(b, 2.54, 1.94, 1.45, B + 1.9, M.tuerkis, { x: hx, z: hz, giebel: M.putz, ueberstand: 0.25, first: M.rindeDunkel });
  rundtuer(b, hx, hz + 0.91, 0, M.rot, { r: 0.4, rahmen: M.steinDunkel });
  for (const s of [-1, 1]) {
    fensterl(b, hx + s * 0.82, B + 0.62, hz + 0.9, 0, { w: 0.28, h: 0.36, laeden: M.rot });
    fenster(b, hx + s * 0.95, B + 1.5, hz + 0.99, 0, { w: 0.24, h: 0.34, rahmen: M.rinde, kreuz: true });
  }
  // Posthorn und Briefumschlag über der Tür
  b.mit(hx, B + 1.5, hz + 1.0, 0, () => {
    b.teil(kasten(0.5, 0.34, 0.03, 0.01), M.creme, 0, 0, 0);
    for (const s of [-1, 1]) b.teil(quader(0.3, 0.014, 0.012), M.steinDunkel, s * 0.125, 0.07, 0.018, { rz: -s * 0.6 });
    b.teil(kugel(0.045, 7, 5), M.rot, 0, -0.01, 0.025, { sz: 0.4 });
  });
  haengeschild(b, 'EULENPOST', hx, B + 1.22, hz + 1.12, { w: 0.85, grund: M.gold });
  ranke(b, hx - 1.12, B + 0.2, hz + 0.91, 0.8);
  // Eulenturm: hohler Stamm mit Einfluglöchern, Sitzstangen und Eulen
  const tx = 1.5;
  const tz = -0.8;
  b.teil(zylinder(0.44, 0.56, 3.1, 9), M.rinde, tx, B + 1.55, tz, { flach: true });
  b.teil(zylinder(0.62, 0.66, 0.2, 9), M.rindeDunkel, tx, B + 0.1, tz, { flach: true });
  for (const [a, y] of [[0.1, 1.2], [-0.7, 1.9], [0.75, 2.4], [0, 2.75]] as const)
    b.mit(tx + Math.sin(a) * (0.5 - y * 0.02), B + y, tz + Math.cos(a) * (0.5 - y * 0.02), a, () => {
      b.teil(zylinder(0.14, 0.14, 0.06, 10), M.dunkel, 0, 0, 0, { rx: Math.PI / 2 });
      b.teil(torus(0.14, 0.025), M.holzHell, 0, 0, 0.02);
      b.teil(zylinder(0.02, 0.02, 0.34, 5), M.holzHell, 0, -0.2, 0.14, { rx: Math.PI / 2 });
    });
  eule(b, tx + 0.05, B + 1.02, tz + 0.72, 0.1, 1.0, M.rinde);
  eule(b, tx - 0.5, B + 1.72, tz + 0.55, -0.7, 0.9, M.stein);
  eule(b, tx + 0.52, B + 2.22, tz + 0.5, 0.75, 0.8, M.holzHell, false);
  b.teil(zylinder(0.72, 0.6, 0.1, 9), M.holzHell, tx, B + 3.12, tz);
  const sp = spitzdach(b, tx, B + 3.15, tz, 0.72, 1.6, M.tuerkis, { neig: -0.4 });
  wimpel(b, sp, M.rot, M.creme);
  // eine Eule fliegt mit einem Brief ums Dach
  kreisend(b, tx, B + 3.9, tz, 1.15, (u) => {
    u.teil(kugel(0.09, 7, 5), M.rinde, 0, 0, 0, { sx: 1.4 });
    u.teil(kugel(0.07, 6, 5), M.rinde, 0.12, 0.03, 0);
    for (const s of [-1, 1]) u.teil(kugel(0.14, 6, 4), M.rinde, -0.02, 0.03, s * 0.16, { sy: 0.15, sx: 0.6, rx: s * 0.35 });
    u.teil(kasten(0.13, 0.015, 0.09, 0.004), M.creme, 0.02, -0.1, 0);
  }, { tempo: 0.8, hub: 0.25, neigung: 0.15 });
  // Briefe an der Leine zwischen Haus und Pfahl
  b.teil(zylinder(0.03, 0.04, 1.6, 5), M.rindeDunkel, 2.15, B + 0.8, 0.45, { rz: -0.05 });
  b.teil(quader(1.5, 0.012, 0.012), M.rindeDunkel, 1.42, B + 1.5, 0.43);
  for (let i = 0; i < 4; i++)
    wehend(b, 0.92 + i * 0.32, B + 1.5, 0.43, (u) => {
      u.teil(kasten(0.2, 0.14, 0.012, 0.004), i % 2 ? M.creme : M.putzRosa, 0, -0.09, 0);
      u.teil(kugel(0.022, 5, 4), M.rot, 0, -0.08, 0.01);
    }, { staerke: 0.3, tempo: 2.2 });
  // Pilz-Briefkasten, Pakete mit Schleifen, Postsäcke
  pilz(b, 0.85, B, 1.35, 2.6, M.rot);
  b.teil(quader(0.2, 0.035, 0.02), M.dunkel, 0.85, B + 0.42, 1.55);
  b.teil(kasten(0.16, 0.1, 0.012, 0.004), M.creme, 0.9, B + 0.44, 1.56, { rz: 0.3 });
  for (const [px, pz, s, f] of [[-1.95, 1.25, 1.1, M.rot], [-1.6, 1.5, 0.85, M.blau], [-1.85, 1.3, 0.7, M.gold]] as const) {
    const y = f === M.gold ? B + 0.26 : B;
    kiste(b, px, y, pz, s, M.holzHell, px);
    b.teil(quader(0.32 * s, 0.25 * s, 0.04 * s), f, px, y + 0.125 * s, pz, { ry: px });
    b.teil(kugel(0.05 * s, 6, 4), f, px, y + 0.27 * s, pz);
  }
  for (const [sx, sz] of [[1.75, 1.2], [2.0, 0.95]] as const) {
    b.teil(kugel(0.2, 8, 6), M.putz, sx, B + 0.17, sz, { sy: 0.95 });
    b.teil(kegel(0.08, 0.12, 6), M.putz, sx, B + 0.4, sz, { rz: Math.PI });
    b.teil(torus(0.05, 0.015), M.rinde, sx, B + 0.34, sz, { rx: Math.PI / 2 });
  }
  laterne(b, -2.05, B, 1.3, { h: 1.2 });
  blumen(b, B, [[-0.05, 0.6], [0.2, 0.7], [-1.25, 0.65]]);
  const schlot = kamin(b, hx - 0.7, B + 2.55, hz - 0.35, 0.95);
  return { rauch: [schlot], hoehe: 5.3 };
};

/** Marktplatz = Jahrmarkt: Froschbrunnen, Karussell, Buden, Glücksrad, Luftballons und Wimpelketten */
const marktplatz: Bauer = (b) => {
  grundplatte(b, { rand: M.pflaster, flaeche: M.putz, kante: M.steinDunkel, fugen: M.pflaster, platten: 9 });
  // Brunnen: zwei Schalen, obenauf der Froschkönig, aus der oberen Schale plätschert es
  b.mit(0.1, B, 0.15, 0, () => {
    b.teil(zylinder(0.74, 0.8, 0.3, 12), M.stein, 0, 0.15, 0);
    b.teil(zylinder(0.8, 0.8, 0.06, 12), M.steinDunkel, 0, 0.3, 0);
    b.teil(zylinder(0.66, 0.66, 0.03, 12), M.wasser, 0, 0.3, 0, { glanz: true });
    b.teil(zylinder(0.1, 0.2, 0.62, 8), M.stein, 0, 0.6, 0);
    b.teil(zylinder(0.4, 0.14, 0.16, 10), M.stein, 0, 0.94, 0);
    b.teil(zylinder(0.35, 0.35, 0.02, 10), M.wasser, 0, 1.02, 0, { glanz: true });
    b.teil(zylinder(0.1, 0.12, 0.1, 8), M.steinDunkel, 0, 1.07, 0);
    b.teil(kugel(0.13, 8, 6), M.moos, 0, 1.2, 0, { sy: 0.75, sz: 1.15 });
    b.teil(kugel(0.1, 8, 6), M.moos, 0, 1.3, 0.07, { sy: 0.7 });
    for (const s of [-1, 1]) {
      b.teil(kugel(0.04, 6, 5), M.creme, s * 0.06, 1.37, 0.09);
      b.teil(kugel(0.018, 5, 4), M.dunkel, s * 0.06, 1.375, 0.125);
      b.teil(kugel(0.06, 5, 4), M.moosDunkel, s * 0.13, 1.14, 0.03, { sy: 0.6 });
    }
    b.teil(zylinder(0.07, 0.055, 0.05, 6), M.gold, 0, 1.4, 0.04, { metall: true });
    for (let i = 0; i < 5; i++) b.teil(kegel(0.018, 0.05, 4), M.gold, Math.sin(i * 1.26) * 0.06, 1.44, 0.04 + Math.cos(i * 1.26) * 0.06, { metall: true });
    pulsierend(b, 0, 1.0, 0, (u) => {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        u.teil(zylinder(0.014, 0.03, 0.74, 4), M.wasser, Math.sin(a) * 0.47, -0.34, Math.cos(a) * 0.47, { rz: -Math.sin(a) * 0.32, rx: Math.cos(a) * 0.32, transparent: 0.75, keinSchatten: true });
      }
    }, { nurY: true, von: 0.9, bis: 1.04, tempo: 9 });
    for (const [mx, mz] of [[0.3, 0.2], [-0.25, 0.35], [0.1, -0.4]] as const) b.teil(zylinder(0.035, 0.035, 0.012, 6), M.gold, mx, 0.32, mz, { metall: true });
  });
  // Karussell hinten links: das Dach steht, die Tiere drehen sich
  b.mit(-1.3, B, -1.25, 0, () => {
    b.teil(zylinder(0.9, 0.95, 0.1, 12), M.holzHell, 0, 0.05, 0);
    b.teil(zylinder(0.93, 0.93, 0.04, 12), M.rot, 0, 0.04, 0);
    b.teil(zylinder(0.07, 0.08, 1.6, 8), M.gold, 0, 0.9, 0, { metall: true });
    b.teil(zylinder(1.0, 1.0, 0.14, 12), M.creme, 0, 1.68, 0, { name: 'dach2' });
    for (let i = 0; i < 12; i++) b.teil(kugel(0.09, 6, 4), i % 2 ? M.rot : M.gold, Math.sin((i / 12) * TAU) * 1.0, 1.6, Math.cos((i / 12) * TAU) * 1.0);
    b.teil(kegel(1.02, 0.75, 12), M.rot, 0, 2.12, 0, { name: 'dach', flach: true });
    for (let i = 0; i < 6; i++) b.teil(kasten(0.2, 0.02, 1.0, 0.005), M.creme, Math.sin((i / 6) * TAU) * 0.5, 2.135, Math.cos((i / 6) * TAU) * 0.5, { ry: (i / 6) * TAU, rx: 0.64 });
    b.teil(kugel(0.09, 8, 6), M.gold, 0, 2.55, 0, { metall: true });
    wimpel(b, V(0, 2.55, 0), M.gold, M.rot);
    drehend(b, 0, 0.1, 0, (u) => {
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU;
        const y = 0.5 + (i % 2) * 0.16;
        u.mit(Math.sin(a) * 0.64, 0, Math.cos(a) * 0.64, a + Math.PI / 2, () => {
          u.teil(zylinder(0.018, 0.018, 1.5, 5), M.gold, 0, 0.75, 0);
          u.teil(kasten(0.34, 0.16, 0.12, 0.05), M.creme, 0, y, 0);
          u.teil(kasten(0.1, 0.22, 0.09, 0.03), M.creme, 0.15, y + 0.13, 0, { rz: -0.5 });
          u.teil(kasten(0.16, 0.08, 0.08, 0.03), M.creme, 0.24, y + 0.21, 0);
          for (const q of [-0.11, 0.11]) u.teil(quader(0.035, 0.2, 0.035), M.creme, q, y - 0.14, 0, { rz: q * 2 });
          u.teil(kasten(0.14, 0.05, 0.14, 0.02), M.rosa, -0.02, y + 0.09, 0);
          u.teil(quader(0.04, 0.2, 0.03), M.rosa, 0.1, y + 0.16, 0, { rz: -0.5 });
          if (i === 0) u.teil(kegel(0.02, 0.12, 5), M.gold, 0.26, y + 0.3, 0);
        });
      }
    }, { achse: 'y', tempo: 0.55 });
  });
  // Buden mit gestreiften Dächern
  const bude = (x: number, z: number, ry: number, f1: string, ware: (b: Bausatz) => void) =>
    b.mit(x, B, z, ry, () => {
      for (const [sx, sz] of [[-0.52, -0.3], [0.52, -0.3], [-0.52, 0.32], [0.52, 0.32]] as const) b.teil(zylinder(0.03, 0.035, 1.25, 5), M.rindeDunkel, sx, 0.62, sz);
      b.teil(kasten(1.1, 0.5, 0.62, 0.03), M.holzHell, 0, 0.25, 0);
      b.teil(kasten(1.18, 0.05, 0.7, 0.015), M.rinde, 0, 0.52, 0);
      for (let i = 0; i < 6; i++) b.teil(kasten(0.2, 0.05, 0.95, 0.015), i % 2 ? f1 : M.creme, -0.5 + i * 0.2, 1.3, 0.02, { rx: 0.25, name: i % 2 ? 'dach' : 'dach2' });
      for (let i = 0; i < 6; i++) b.teil(kugel(0.1, 6, 4), i % 2 ? f1 : M.creme, -0.5 + i * 0.2, 1.16, 0.48, { sy: 0.7, sz: 0.3, name: i % 2 ? 'dach' : 'dach2' });
      ware(b);
    });
  bude(1.25, -1.35, 0, M.violett, (u) => {
    // Zaubertränke und Kürbisse
    for (let i = 0; i < 5; i++) {
      const f = [M.tuerkis, M.rosa, M.gold][i % 3]!;
      u.teil(kugel(0.06, 6, 5), f, -0.4 + i * 0.2, 0.61, 0.1, { glanz: true });
      u.teil(zylinder(0.02, 0.025, 0.08, 5), f, -0.4 + i * 0.2, 0.69, 0.1, { glanz: true });
    }
    for (const [px, s] of [[-0.3, 1], [0.05, 0.7], [0.32, 0.85]] as const) u.teil(kugel(0.1 * s, 7, 5), M.orange, px, 0.55 + 0.08 * s, -0.14, { sy: 0.8 });
    kiste(u, 0.8, 0, 0.1, 0.8, M.holzHell);
    u.teil(kugel(0.14, 7, 5), M.orange, 0.8, 0.3, 0.1, { sy: 0.8 });
    u.teil(zylinder(0.015, 0.02, 0.06, 4), M.moosDunkel, 0.8, 0.42, 0.1);
  });
  bude(-1.6, 0.75, Math.PI / 2, M.tuerkis, (u) => {
    // Liebesäpfel am Stiel, Brezeln, Lebkuchenherzen
    for (let i = 0; i < 4; i++) {
      u.teil(kugel(0.06, 6, 5), M.rot, -0.4 + i * 0.16, 0.7, -0.12, { glanz: true });
      u.teil(zylinder(0.008, 0.008, 0.14, 4), M.holzHell, -0.4 + i * 0.16, 0.61, -0.12);
    }
    for (const px of [0.2, 0.4]) u.teil(torus(0.06, 0.02), M.lebkuchen, px, 0.57, 0.1, { rx: Math.PI / 2 });
    for (let i = 0; i < 3; i++) u.teil(kugel(0.07, 6, 4), M.lebkuchen, -0.3 + i * 0.2, 0.98, 0.3, { sz: 0.3 });
    u.teil(quader(1.0, 0.012, 0.012), M.rindeDunkel, 0, 1.07, 0.3);
  });
  // Glücksrad
  b.mit(1.8, B, 0.15, -0.5, () => {
    for (const s of [-1, 1]) b.teil(quader(0.05, 1.3, 0.05), M.rinde, s * 0.2, 0.62, -0.08, { rz: s * 0.15 });
    b.teil(kasten(0.6, 0.08, 0.3, 0.02), M.rinde, 0, 0.04, -0.06);
    drehend(b, 0, 1.15, 0, (u) => {
      u.teil(zylinder(0.5, 0.5, 0.05, 12), M.creme, 0, 0, 0, { rx: Math.PI / 2 });
      for (let i = 0; i < 6; i++) u.teil(giebel(0.44, 0.44, 0.02), i % 2 ? M.rot : M.gold, Math.sin((i / 6) * TAU) * 0.44, Math.cos((i / 6) * TAU) * 0.44, 0.022, { rz: Math.PI - (i / 6) * TAU });
      u.teil(kugel(0.06, 7, 5), M.gold, 0, 0, 0.05);
    }, { tempo: 1.1 });
    b.teil(kegel(0.04, 0.12, 4), M.dunkel, 0, 1.72, 0.03, { rz: Math.PI });
  });
  // Laternen mit Wimpelketten rund um den Platz
  for (const [lx, lz] of [[-2.15, -2.1], [2.15, -2.1], [2.15, 1.25]] as const) laterne(b, lx, B, lz, { h: 2.0, ry: lx < 0 ? 0 : Math.PI });
  wimpelkette(b, -2.15, B + 1.95, -2.1, 2.15, B + 1.95, -2.1, 13);
  wimpelkette(b, 2.15, B + 1.95, -2.1, 2.15, B + 1.95, 1.25, 10);
  // Luftballons am Stand
  wippend(b, 0.55, B + 0.6, -1.0, (u) => {
    for (const [bx, by, f] of [[-0.12, 0.85, M.rot], [0.1, 0.95, M.gold], [0, 1.12, M.tuerkis]] as const) {
      u.teil(kugel(0.12, 8, 6), f, bx, by, 0, { sy: 1.2, glanz: true });
      u.teil(zylinder(0.004, 0.004, by - 0.12, 3), M.dunkel, bx / 2, (by - 0.12) / 2, 0, { rz: -bx * 0.6, keinSchatten: true });
    }
  }, { hub: 0.05, tempo: 1.0, schaukel: 0.1 });
  b.teil(kasten(0.14, 0.14, 0.14, 0.03), M.steinDunkel, 0.55, B + 0.07, -1.0);
  kleintier(b, -0.75, 1.35, 'taube', M.stein, { y0: B, ry: 0.6 });
  kleintier(b, 0.9, 1.05, 'taube', M.creme, { y0: B, ry: 2.4 });
  fass(b, 2.0, B, -0.95, 0.9, M.rinde, M.eisen);
  blumen(b, B, [[-2.1, 1.95], [-2.2, -0.5], [0.3, -2.2]]);
  return { rauch: [V(1.25, B + 1.7, -1.5)], hoehe: 3.1, anker: { tafel: { pos: [1.05, B, 2.2], ry: -0.12 } } };
};

/** Corpshaus = Gasthaus „Zum gähnenden Drachen“: breites krummes Fachwerk, Gauben, Biergarten, Drache als Wetterfahne */
const corpshaus: Bauer = (b) => {
  platz(b);
  trittsteine(b, 0.7, 0.3);
  const hx = 0.1;
  const hz = -0.6;
  b.teil(kasten(3.1, 1.1, 1.9, 0.06), M.stein, hx, B + 0.55, hz);
  b.teil(kasten(3.18, 0.22, 1.98, 0.03), M.steinDunkel, hx, B + 0.11, hz);
  for (const [sx, sy] of [[-1.3, 0.5], [-0.3, 0.85], [0.9, 0.4], [1.35, 0.8], [-0.9, 0.3]] as const) b.teil(kasten(0.3, 0.16, 0.04, 0.03), M.steinDunkel, hx + sx, B + sy, hz + 0.95);
  b.teil(kasten(3.3, 0.12, 2.1, 0.03), M.rindeDunkel, hx, B + 1.12, hz);
  for (let i = 0; i < 8; i++) b.teil(quader(0.09, 0.1, 0.16), M.rinde, hx - 1.5 + i * 0.43, B + 1.08, hz + 1.03);
  b.teil(kasten(3.26, 1.0, 2.06, 0.04), M.putz, hx, B + 1.66, hz);
  fachwerk(b, 3.26, 1.0, B + 1.17, hz + 1.03, 0, M.rinde, { x: hx, felder: 5 });
  fachwerk(b, 2.06, 1.0, B + 1.17, hz, Math.PI / 2, M.rinde, { x: hx + 1.63, felder: 2 });
  fachwerk(b, 2.06, 1.0, B + 1.17, hz, -Math.PI / 2, M.rinde, { x: hx - 1.63, felder: 2 });
  satteldach(b, 3.26, 2.06, 1.55, B + 2.15, M.rot, { x: hx, z: hz, giebel: M.putz, ueberstand: 0.26, first: M.rindeDunkel });
  // zwei Gauben
  for (const gx of [-0.85, 0.85]) {
    b.teil(kasten(0.5, 0.5, 0.6, 0.04), M.putz, hx + gx, B + 2.66, hz + 0.78);
    b.teil(giebel(0.66, 0.34, 0.72), dunkler(M.rot, 0.07), hx + gx, B + 2.9, hz + 0.78, { name: 'dach2' });
    fenster(b, hx + gx, B + 2.66, hz + 1.08, 0, { w: 0.24, h: 0.28, rahmen: M.rinde, kreuz: true });
  }
  rundtuer(b, hx + 0.2, hz + 0.96, 0, M.moosDunkel, { r: 0.44, rahmen: M.rindeDunkel });
  fensterl(b, hx - 1.05, B + 0.66, hz + 0.95, 0, { w: 0.34, h: 0.38, laeden: M.moosDunkel });
  fensterl(b, hx + 1.12, B + 0.66, hz + 0.95, 0, { w: 0.3, h: 0.38, laeden: M.moosDunkel });
  fenster(b, hx - 0.42, B + 0.7, hz + 0.95, 0, { rund: true, w: 0.26, rahmen: M.rindeDunkel });
  for (let i = 0; i < 5; i++) if (i !== 2) fenster(b, hx - 1.304 + i * 0.652, B + 1.66, hz + 1.05, 0, { w: 0.26, h: 0.38, rahmen: M.rinde, kreuz: true });
  haengeschild(b, 'ZUM GÄHNENDEN DRACHEN', hx + 0.2, B + 1.9, hz + 1.2, { w: 1.5, grund: M.creme });
  for (const s of [-1, 1]) b.teil(quader(0.04, 0.04, 0.18), M.rindeDunkel, hx + 0.2 + s * 0.78, B + 1.93, hz + 1.12);
  // Drache als Wetterfahne auf dem First
  b.teil(zylinder(0.015, 0.02, 0.5, 5), M.eisen, hx, B + 3.98, hz);
  pendelnd(b, hx, B + 4.22, hz, (u) => {
    u.teil(kasten(0.36, 0.11, 0.05, 0.03), M.moosDunkel, 0, 0, 0);
    u.teil(kasten(0.15, 0.1, 0.06, 0.03), M.moosDunkel, 0.24, 0.08, 0);
    u.teil(kegel(0.035, 0.26, 4), M.moosDunkel, -0.3, 0.02, 0, { rz: Math.PI / 2 });
    u.teil(giebel(0.2, 0.2, 0.02), M.gold, -0.02, 0.05, 0);
    for (const q of [-0.1, 0.08]) u.teil(quader(0.03, 0.09, 0.03), M.moosDunkel, q, -0.09, 0);
    u.teil(kegel(0.02, 0.07, 4), M.gold, 0.34, 0.08, 0, { rz: -Math.PI / 2 });
  }, { achse: 'y', winkel: 0.7, tempo: 0.5 });
  // Corps-Fahne an der Stange
  b.teil(zylinder(0.015, 0.02, 1.0, 5), M.rindeDunkel, hx - 1.3, B + 2.0, hz + 1.35, { rx: 0.9 });
  wehend(b, hx - 1.3, B + 2.3, hz + 1.74, (u) => {
    for (const [i, f] of [M.blau, M.creme, M.rot].entries()) u.teil(kasten(0.2, 0.2, 0.012, 0.004), f, 0, -0.1 - i * 0.2, 0);
  }, { staerke: 0.22, tempo: 1.9, achse: 'z' });
  // Musik dringt aus dem Fenster: Noten tanzen
  wippend(b, hx + 1.2, B + 2.2, hz + 1.35, (u) => {
    for (const [nx, ny] of [[0, 0], [0.22, 0.18]] as const) {
      u.teil(kugel(0.04, 6, 4), M.dunkel, nx, ny, 0, { sy: 0.7 });
      u.teil(quader(0.012, 0.15, 0.012), M.dunkel, nx + 0.035, ny + 0.075, 0);
      u.teil(quader(0.07, 0.03, 0.012), M.dunkel, nx + 0.065, ny + 0.14, 0);
    }
  }, { hub: 0.1, tempo: 2.4, schaukel: 0.25 });
  // Biergarten: Stumpftisch mit Krügen, Hocker, Fässer, Laterne
  b.mit(-1.45, B, 1.2, 0, () => {
    b.teil(zylinder(0.4, 0.34, 0.42, 9), M.rinde, 0, 0.21, 0, { flach: true });
    b.teil(zylinder(0.42, 0.42, 0.04, 9), M.holzHell, 0, 0.44, 0);
    for (const [mx, mz] of [[-0.15, 0.1], [0.18, -0.05], [0.02, -0.22]] as const) {
      b.teil(zylinder(0.05, 0.045, 0.11, 7), M.holzHell, mx, 0.52, mz);
      b.teil(kugel(0.052, 6, 4), M.creme, mx, 0.585, mz, { sy: 0.6 });
      b.teil(torus(0.03, 0.01), M.eisen, mx + 0.06, 0.52, mz, {});
    }
    for (const a of [0.6, 2.5, 4.5]) {
      b.teil(zylinder(0.15, 0.17, 0.24, 7), M.rinde, Math.sin(a) * 0.68, 0.12, Math.cos(a) * 0.62, { flach: true });
      b.teil(zylinder(0.14, 0.14, 0.02, 7), M.holzHell, Math.sin(a) * 0.68, 0.25, Math.cos(a) * 0.62);
    }
  });
  fass(b, 1.75, B, 1.0, 1.05, M.rinde, M.eisen);
  fass(b, 2.05, B, 0.75, 1.0, M.rinde, M.eisen);
  fass(b, 1.9, B + 0.36, 0.88, 0.9, M.holzHell, M.eisen);
  kleintier(b, 1.3, 1.3, 'katze', M.orange, { y0: B, ry: 0.6 });
  wimpelkette(b, hx - 1.6, B + 2.05, hz + 1.1, -2.15, B + 1.5, 1.55, 6);
  laterne(b, -2.15, B, 1.55, { h: 1.5 });
  for (const s of [-1, 1]) {
    b.teil(quader(0.2, 0.035, 0.035), M.eisen, hx + 0.2 + s * 0.62, B + 1.02, hz + 1.03, {});
    haengeglas(b, hx + 0.2 + s * 0.7, B + 1.0, hz + 1.05, 0.9);
    b.licht(hx + 0.2 + s * 0.7, B + 0.85, hz + 1.1, 1.8);
  }
  ranke(b, hx + 1.5, B + 0.2, hz + 0.96, 0.9, 0, M.gold);
  blumen(b, B, [[-0.6, 0.5], [-0.35, 0.6], [0.85, 0.5]]);
  const s1 = kamin(b, hx + 1.0, B + 2.9, hz - 0.4, 1.0, 0.12);
  const s2 = kamin(b, hx - 1.1, B + 2.9, hz - 0.3, 0.8, -0.1);
  return { rauch: [s1, s2], hoehe: 4.6 };
};

/** Bank = Schatzhöhle der Zwerge: bemooster Fels mit Tresortür, Lore voller Gold auf Schienen, leuchtende Kristalle */
const bank: Bauer = (b) => {
  platz(b);
  const fz = -0.65;
  // der Fels und seine Mooskappe (= Dach)
  b.teil(ikosaeder(1.55, 1), M.stein, 0, B + 0.85, fz, { flach: true, sy: 1.05 });
  b.teil(ikosaeder(1.05, 1), M.steinDunkel, -1.3, B + 0.5, fz - 0.2, { flach: true });
  b.teil(ikosaeder(1.0, 1), M.steinDunkel, 1.35, B + 0.55, fz + 0.1, { flach: true, sy: 1.1 });
  b.teil(ikosaeder(0.7, 0), M.stein, 0.9, B + 1.9, fz - 0.4, { flach: true });
  b.teil(halbkugel(1.4, 14), M.moos, -0.1, B + 1.7, fz - 0.05, { sy: 0.72, name: 'dach' });
  b.teil(halbkugel(0.8, 12), M.moosDunkel, -1.35, B + 1.1, fz - 0.2, { sy: 0.6, name: 'dach2' });
  b.teil(halbkugel(0.75, 12), M.moosDunkel, 1.4, B + 1.25, fz + 0.05, { sy: 0.6, name: 'dach2' });
  blumen(b, B + 2.62, [[-0.4, fz + 0.3], [0.2, fz - 0.2], [-0.7, fz - 0.3]], [M.creme, M.gold, M.rosa], 1.2);
  pilz(b, -1.4, B + 1.55, fz - 0.1, 1.3, M.rot);
  pilz(b, 0.35, B + 2.6, fz + 0.4, 1.0, M.orange);
  // Stollen-Portal: Balken, Steinbogen, runde Tresortür mit Drehrad
  const pz = fz + 1.42;
  b.teil(kasten(1.5, 1.5, 0.5, 0.06), M.steinDunkel, 0, B + 0.75, pz - 0.22);
  for (const s of [-1, 1]) {
    b.teil(kasten(0.18, 1.4, 0.2, 0.03), M.rinde, s * 0.72, B + 0.7, pz + 0.04, { rz: s * -0.05 });
    b.teil(quader(0.05, 0.5, 0.05), M.rindeDunkel, s * 0.55, B + 1.2, pz + 0.08, { rz: s * 0.8 });
  }
  b.teil(kasten(1.8, 0.2, 0.26, 0.03), M.rinde, 0, B + 1.48, pz + 0.04);
  schild(b, 'ZWERGENBANK', 0, B + 1.48, pz + 0.18, 0, 1.2, 0.15, { grund: M.rindeDunkel, schrift: M.gold, rahmen: M.gold });
  b.teil(zylinder(0.58, 0.58, 0.08, 16), M.stein, 0, B + 0.66, pz, { rx: Math.PI / 2 });
  b.teil(zylinder(0.5, 0.5, 0.1, 16), M.eisen, 0, B + 0.66, pz + 0.03, { rx: Math.PI / 2, metall: true });
  b.teil(torus(0.5, 0.03), M.gold, 0, B + 0.66, pz + 0.08, { metall: true });
  for (let i = 0; i < 10; i++) b.teil(kugel(0.028, 5, 4), M.gold, Math.sin((i / 10) * TAU) * 0.4, B + 0.66 + Math.cos((i / 10) * TAU) * 0.4, pz + 0.085, { metall: true });
  pendelnd(b, 0, B + 0.66, pz + 0.12, (u) => {
    u.teil(torus(0.2, 0.028), M.gold, 0, 0, 0, { metall: true });
    for (let i = 0; i < 3; i++) u.teil(quader(0.4, 0.035, 0.03), M.gold, 0, 0, 0, { rz: (i * Math.PI) / 3, metall: true });
    u.teil(kugel(0.05, 6, 5), M.gold, 0, 0, 0.02, { metall: true });
  }, { winkel: 1.3, tempo: 0.45 });
  for (const s of [-1, 1]) {
    b.teil(quader(0.18, 0.035, 0.035), M.eisen, s * 0.82, B + 1.3, pz + 0.16);
    haengeglas(b, s * 0.88, B + 1.28, pz + 0.18, 1.0);
    b.licht(s * 0.88, B + 1.05, pz + 0.2, 2.0);
  }
  // Fenster der Zwergenstube im Fels
  fenster(b, -1.3, B + 0.75, fz + 0.86, -0.25, { rund: true, w: 0.3, rahmen: M.rinde });
  fenster(b, 1.4, B + 0.85, fz + 1.08, 0.2, { rund: true, w: 0.28, rahmen: M.rinde });
  fenster(b, 0.55, B + 1.95, fz + 0.72, 0.2, { rund: true, w: 0.24, rahmen: M.rinde });
  // Schienen und Lore voller Gold
  for (const s of [-1, 1]) b.teil(quader(3.2, 0.03, 0.03), M.eisen, 0, B + 0.035, 1.5 + s * 0.13, { metall: true });
  for (let i = 0; i < 9; i++) b.teil(quader(0.07, 0.02, 0.42), M.rinde, -1.5 + i * 0.375, B + 0.012, 1.5, { keinSchatten: true });
  pendler(b, 0, B + 0.05, 1.5, 2.3, (u) => {
    u.teil(kasten(0.46, 0.22, 0.32, 0.03), M.rinde, 0, 0.22, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) u.teil(zylinder(0.07, 0.07, 0.03, 8), M.eisen, sx * 0.14, 0.07, sz * 0.15, { rx: Math.PI / 2 });
    for (const sx of [-1, 1]) u.teil(quader(0.03, 0.23, 0.33), M.eisen, sx * 0.2, 0.22, 0);
    u.teil(kugel(0.2, 7, 5), M.gold, 0, 0.32, 0, { sy: 0.5, sz: 0.75, metall: true });
    u.teil(ikosaeder(0.06, 0), M.gold, 0.08, 0.42, 0.04, { metall: true, flach: true });
  }, { tempo: 0.22 });
  // Kristalle wachsen aus dem Fels und glimmen
  for (const [kx, ky, kz, f, s] of [[-1.95, 0.2, 0.55, M.tuerkis, 1], [1.95, 0.2, 0.65, M.violett, 1.1], [0.95, 2.2, fz + 0.1, M.tuerkis, 0.7]] as const) {
    pulsierend(b, kx, B + ky - 0.2, kz, (u) => {
      u.teil(kegel(0.1 * s, 0.5 * s, 5), f, 0, 0.25 * s, 0, { leuchten: f, flach: true });
      u.teil(kegel(0.07 * s, 0.34 * s, 5), f, 0.12 * s, 0.15 * s, 0.03, { leuchten: f, flach: true, rz: -0.5 });
      u.teil(kegel(0.06 * s, 0.3 * s, 5), f, -0.1 * s, 0.14 * s, 0.06, { leuchten: f, flach: true, rz: 0.45 });
    }, { von: 0.92, bis: 1.08, tempo: 1.3 });
    b.licht(kx, B + ky + 0.1, kz, 1.6);
  }
  // Schatztruhe, Münzstapel, Spitzhacke und Schaufel
  b.mit(1.6, B, 0.95, -0.5, () => {
    b.teil(kasten(0.46, 0.26, 0.3, 0.03), M.rinde, 0, 0.13, 0);
    b.teil(kasten(0.46, 0.1, 0.3, 0.04), M.rindeDunkel, 0, 0.37, -0.15, { rx: -1.0 });
    b.teil(kasten(0.38, 0.06, 0.22, 0.02), M.gold, 0, 0.27, 0, { metall: true });
    for (const s of [-1, 1]) b.teil(quader(0.04, 0.27, 0.31), M.eisen, s * 0.16, 0.135, 0);
    b.teil(ikosaeder(0.05, 0), M.rot, 0.08, 0.32, 0.02, { glanz: true, flach: true });
    b.teil(ikosaeder(0.045, 0), M.tuerkis, -0.07, 0.32, -0.02, { glanz: true, flach: true });
  });
  for (let i = 0; i < 7; i++) b.teil(zylinder(0.05, 0.05, 0.018, 7), M.gold, 1.15 + (i % 3) * 0.1, B + 0.01 + Math.floor(i / 3) * 0.018, 1.05 + (i % 2) * 0.07, { metall: true });
  b.teil(quader(0.03, 0.75, 0.03), M.holzHell, -0.95, B + 0.36, pz + 0.12, { rz: 0.25 });
  b.teil(kasten(0.4, 0.05, 0.04, 0.015), M.eisen, -1.04, B + 0.7, pz + 0.12, { rz: 0.25, metall: true });
  b.teil(quader(0.03, 0.7, 0.03), M.holzHell, -1.15, B + 0.34, pz + 0.05, { rz: -0.15 });
  b.teil(kasten(0.14, 0.18, 0.02, 0.01), M.eisen, -1.1, B + 0.06, pz + 0.05, { metall: true });
  // krummes Ofenrohr mit Hütchen
  b.teil(zylinder(0.07, 0.09, 0.7, 7), M.eisen, -0.75, B + 2.75, fz - 0.45, { rz: 0.12 });
  b.teil(kegel(0.16, 0.14, 7), M.eisen, -0.8, B + 3.2, fz - 0.45);
  return { rauch: [V(-0.8, B + 3.2, fz - 0.45)], hoehe: 3.6 };
};

/** Börse = Tauschhaus zum Wunschbrunnen: offener Pavillon mit Goldwaage, Kurstafel, Brunnen und Regenbogen zum Goldtopf */
const boerse: Bauer = (b) => {
  platz(b, M.pflaster, true);
  const px = 0.4;
  const pz = -0.75;
  // achteckiger Pavillon
  b.teil(zylinder(1.42, 1.5, 0.14, 8), M.stein, px, B + 0.07, pz);
  b.teil(zylinder(1.32, 1.36, 0.1, 8), M.holzHell, px, B + 0.17, pz);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + Math.PI / 8;
    const x = px + Math.sin(a) * 1.2;
    const z = pz + Math.cos(a) * 1.2;
    b.teil(zylinder(0.07, 0.09, 1.75, 7), M.rinde, x, B + 1.05, z);
    b.teil(kasten(0.2, 0.08, 0.2, 0.02), M.rindeDunkel, x, B + 1.9, z, { ry: a });
    ranke(b, x, B + 0.2, z, 1.0, a, i % 2 ? M.rosa : M.gold);
    // hintere fünf Seiten: Wände mit Fenstern
    const am = a + Math.PI / 8;
    if (Math.cos(am) < 0.5) {
      b.mit(px + Math.sin(am) * 1.1, B, pz + Math.cos(am) * 1.1, am, () => {
        b.teil(kasten(0.9, 1.7, 0.1, 0.03), M.putz, 0, 1.07, 0);
        b.teil(kasten(0.92, 0.4, 0.13, 0.03), M.holzHell, 0, 0.42, 0);
        fenster(b, 0, 1.2, 0.05, 0, { w: 0.36, h: 0.56, rahmen: M.rinde, bogen: true });
      });
    }
  }
  b.teil(zylinder(1.36, 1.36, 0.14, 8), M.rindeDunkel, px, B + 1.98, pz);
  const sp = spitzdach(b, px, B + 2.04, pz, 1.72, 2.0, M.orange, { ecken: 8, neig: 0.25 });
  // Wetterfahne: Pfeil, der pendelt
  b.teil(zylinder(0.012, 0.015, 0.4, 4), M.eisen, sp.x, sp.y + 0.2, sp.z);
  pendelnd(b, sp.x, sp.y + 0.42, sp.z, (u) => {
    u.teil(quader(0.5, 0.03, 0.02), M.gold, 0, 0, 0, { metall: true });
    u.teil(kegel(0.06, 0.16, 4), M.gold, 0.3, 0, 0, { rz: -Math.PI / 2, metall: true });
    u.teil(giebel(0.16, 0.14, 0.02), M.gold, -0.24, -0.07, 0, { metall: true });
  }, { achse: 'y', winkel: 0.9, tempo: 0.4 });
  // die große Goldwaage in der Mitte (Balken wiegt sich)
  b.teil(zylinder(0.2, 0.26, 0.1, 8), M.rindeDunkel, px, B + 0.27, pz + 0.1);
  b.teil(zylinder(0.035, 0.05, 1.15, 6), M.gold, px, B + 0.85, pz + 0.1, { metall: true });
  b.teil(kugel(0.07, 7, 5), M.gold, px, B + 1.46, pz + 0.1, { metall: true });
  pendelnd(b, px, B + 1.38, pz + 0.1, (u) => {
    u.teil(quader(1.1, 0.04, 0.04), M.gold, 0, 0, 0, { metall: true });
    for (const s of [-1, 1]) {
      for (const q of [-1, 1]) u.teil(zylinder(0.006, 0.006, 0.42, 3), M.eisen, s * 0.52 + q * 0.07, -0.2, 0, { rz: q * 0.3 });
      u.teil(zylinder(0.2, 0.1, 0.06, 10), M.gold, s * 0.52, -0.42, 0, { metall: true });
      u.teil(kugel(0.1, 6, 4), s < 0 ? M.rot : M.tuerkis, s * 0.52, -0.38, 0, { sy: 0.55 });
    }
  }, { winkel: 0.13, tempo: 1.0 });
  // Tresen mit Tauschwaren
  b.teil(kasten(1.5, 0.5, 0.3, 0.04), M.holzHell, px, B + 0.42, pz + 1.08);
  b.teil(kasten(1.6, 0.05, 0.38, 0.015), M.rinde, px, B + 0.69, pz + 1.08);
  for (const [wx, f] of [[-0.55, M.rot], [-0.35, M.gold], [0.45, M.violett], [0.62, M.tuerkis]] as const) b.teil(ikosaeder(0.06, 0), f, px + wx, B + 0.77, pz + 1.1, { glanz: true, flach: true });
  b.teil(kugel(0.12, 7, 5), M.putz, px + 0.1, B + 0.81, pz + 1.05, { sy: 0.9 });
  haengeschild(b, 'TAUSCHHAUS', px, B + 1.92, pz + 1.3, { w: 1.0, grund: M.gold });
  // Kurstafel: Balken und steigende Linie
  b.mit(1.95, B, 0.85, -0.55, () => {
    for (const s of [-1, 1]) b.teil(quader(0.04, 1.2, 0.04), M.rinde, s * 0.32, 0.58, -0.04, { rx: -0.12 });
    b.teil(kasten(0.8, 0.62, 0.04, 0.015), M.dunkel, 0, 0.82, 0);
    b.teil(kasten(0.86, 0.05, 0.06, 0.015), M.rinde, 0, 1.15, 0);
    [0.14, 0.22, 0.18, 0.32, 0.42].forEach((h, i) => b.teil(quader(0.09, h, 0.012), i < 2 ? M.rot : i < 4 ? M.gold : M.moos, -0.28 + i * 0.14, 0.56 + h / 2, 0.025));
    for (let i = 0; i < 4; i++) b.teil(quader(0.17, 0.018, 0.012), M.creme, -0.21 + i * 0.14, 0.82 + i * 0.07, 0.03, { rz: i === 1 ? -0.3 : 0.55 });
    b.teil(kegel(0.035, 0.08, 4), M.creme, 0.3, 1.08, 0.03, { rz: -0.9 });
  });
  // Wunschbrunnen mit Dächlein, der Eimer pendelt, auf dem Wasser funkelt es
  const bx = -1.4;
  const bz = 1.0;
  b.mit(bx, B, bz, 0.2, () => {
    b.teil(zylinder(0.42, 0.47, 0.46, 10), M.stein, 0, 0.23, 0);
    for (let i = 0; i < 10; i++) b.teil(kasten(0.2, 0.1, 0.1, 0.03), i % 2 ? M.steinDunkel : M.stein, Math.sin((i / 10) * TAU) * 0.42, 0.47, Math.cos((i / 10) * TAU) * 0.42, { ry: (i / 10) * TAU });
    b.teil(zylinder(0.34, 0.34, 0.02, 10), M.wasser, 0, 0.42, 0, { glanz: true, leuchten: M.tuerkis });
    for (const s of [-1, 1]) b.teil(quader(0.06, 1.1, 0.06), M.rinde, s * 0.4, 0.85, 0);
    b.teil(zylinder(0.035, 0.035, 0.86, 6), M.rindeDunkel, 0, 1.2, 0, { rz: Math.PI / 2 });
    for (const s of [-1, 1]) b.teil(kasten(1.0, 0.05, 0.42, 0.015), s < 0 ? M.orange : dunkler(M.orange, 0.09), 0, 1.48, s * 0.15, { rx: s * 0.6, name: 'dach2' });
    pendelnd(b, 0.05, 1.2, 0, (u) => {
      u.teil(zylinder(0.006, 0.006, 0.42, 3), M.creme, 0, -0.21, 0);
      u.teil(zylinder(0.08, 0.065, 0.13, 7), M.holzHell, 0, -0.48, 0);
    }, { winkel: 0.14, tempo: 1.7 });
    pulsierend(b, 0, 0.6, 0, (u) => {
      for (const [sx, sy, sz] of [[0.12, 0, 0.05], [-0.1, 0.12, -0.08], [0.02, 0.24, 0.1]] as const) u.teil(ikosaeder(0.035, 0), M.licht, sx, sy, sz, { leuchten: M.glut, flach: true, keinSchatten: true });
    }, { von: 0.5, bis: 1.3, tempo: 2.6 });
    b.licht(0, 0.6, 0, 1.6);
  });
  // Regenbogen vom Brunnen zum Goldtopf
  REGENBOGEN.slice(0, 5).forEach((f, i) => b.teil(torus(0.98 - i * 0.075, 0.04), f, -1.0, B - 0.05, 0.45, { keinSchatten: true }));
  b.teil(kugel(0.17, 8, 6), M.dunkel, -0.02, B + 0.14, 0.45, { sy: 0.85 });
  b.teil(torus(0.13, 0.025), M.dunkel, -0.02, B + 0.26, 0.45, { rx: Math.PI / 2 });
  b.teil(kugel(0.12, 7, 5), M.gold, -0.02, B + 0.27, 0.45, { sy: 0.5, metall: true });
  // Säcke und Kisten zum Tauschen
  kiste(b, 2.0, B, -0.2, 1.0, M.holzHell, 0.3);
  kiste(b, 1.95, B + 0.24, -0.25, 0.75, M.rinde, 0.9);
  b.teil(kugel(0.2, 8, 6), M.putz, -2.0, B + 0.17, -0.3, { sy: 0.95 });
  b.teil(kugel(0.16, 8, 6), M.putz, -1.75, B + 0.13, -0.05, { sy: 0.9 });
  gluehwuermchen(b, px, B + 1.4, pz + 0.3, 0.7, 5);
  return { rauch: [V(px - 0.6, B + 2.75, pz - 0.6)], hoehe: 4.7 };
};

/** Einkaufsladen = Lebkuchen-Krämerladen: Zuckerguss, Zuckerstangen, Lutscher im Garten, Auslage voller Leckereien */
const einkaufsladen: Bauer = (b) => {
  platz(b);
  // Weg aus Gummidrops
  for (let i = 0; i < 5; i++) b.teil(halbkugel(0.1, 8), [M.rot, M.gold, M.tuerkis, M.rosa, M.violett][i]!, -0.85 + (i % 2 ? 0.14 : -0.1), B, 2.0 - i * 0.3, { sy: 0.55, glanz: true });
  const hz = -0.6;
  b.teil(kasten(3.0, 0.16, 2.0, 0.04), M.creme, 0, B + 0.08, hz);
  b.teil(kasten(2.9, 1.55, 1.9, 0.09), M.lebkuchen, 0, B + 0.78, hz);
  // Zuckerguss: Tupfenreihen an den Kanten
  for (let i = 0; i < 20; i++) b.teil(kugel(0.055, 5, 4), M.creme, -1.42 + i * 0.15, B + 1.5 + (i % 2) * 0.035, hz + 0.96);
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) b.teil(kugel(0.05, 5, 4), M.creme, s * 1.44, B + 0.25 + i * 0.14, hz + 0.95);
  satteldach(b, 2.9, 1.9, 1.4, B + 1.55, M.rosa, { z: hz, giebel: M.lebkuchen, ueberstand: 0.3, first: M.creme, dick: 0.1 });
  // Zuckerguss-Tropfen an der Traufe, ein paar Bonbons auf dem Dach
  for (let i = 0; i < 14; i++) b.teil(kugel(0.07, 5, 4), M.creme, -1.6 + i * 0.246, B + 1.52 - (i % 3) * 0.03, hz + 1.24, { sy: 1.3 + (i % 3) * 0.4 });
  for (const [dx, t, f] of [[-1.0, 0.3, M.rot], [-0.2, 0.6, M.gold], [0.7, 0.25, M.tuerkis], [1.2, 0.65, M.rot], [0.2, 0.2, M.creme], [-0.65, 0.75, M.tuerkis]] as const)
    b.teil(kugel(0.075, 6, 4), f, dx, B + 1.55 + 1.4 * t + 0.1, hz + 1.25 * (1 - t), { sy: 0.6, glanz: true });
  for (const s of [-1, 1]) {
    b.teil(kugel(0.1, 6, 5), M.rot, s * 1.47, B + 2.2, hz + 0.05, { sx: 0.4 });
    b.teil(kugel(0.1, 6, 5), M.rot, s * 1.47, B + 2.2, hz - 0.05, { sx: 0.4 });
    fenster(b, s * 1.46, B + 0.85, hz, (s * Math.PI) / 2, { w: 0.34, h: 0.44, rahmen: M.creme, kreuz: true });
  }
  // Tür zwischen Zuckerstangen
  rundtuer(b, -0.85, hz + 0.95, 0, M.rot, { r: 0.42, rahmen: M.creme, stufe: M.creme });
  for (const s of [-1, 1]) {
    for (let i = 0; i < 9; i++) b.teil(zylinder(0.055, 0.055, 0.125, 7), i % 2 ? M.rot : M.creme, -0.85 + s * 0.62, B + 0.06 + i * 0.12, hz + 1.02);
    b.teil(torus(0.07, 0.05), M.rot, -0.85 + s * 0.55, B + 1.12, hz + 1.02, {});
  }
  // Schaufenster mit Auslage und gestreifter Markise
  b.teil(kasten(1.5, 0.84, 0.06, 0.03), M.creme, 0.6, B + 0.82, hz + 0.95);
  fenster(b, 0.6, B + 0.84, hz + 0.96, 0, { w: 1.3, h: 0.66, rahmen: M.creme, kreuz: true });
  b.teil(kasten(1.6, 0.06, 0.36, 0.015), M.holzHell, 0.6, B + 0.4, hz + 1.12);
  for (const s of [-1, 1]) b.teil(quader(0.05, 0.4, 0.05), M.rinde, 0.6 + s * 0.72, B + 0.2, hz + 1.26, { rx: -0.3 });
  for (let i = 0; i < 8; i++) b.teil(kasten(0.2, 0.04, 0.6, 0.012), i % 2 ? M.rot : M.creme, -0.1 + i * 0.2, B + 1.36, hz + 1.2, { rx: 0.42 });
  for (let i = 0; i < 8; i++) b.teil(kugel(0.1, 6, 4), i % 2 ? M.rot : M.creme, -0.1 + i * 0.2, B + 1.22, hz + 1.48, { sy: 0.6, sz: 0.3 });
  [[M.holzHell, 0.06], [M.holzHell, 0.24], [M.rot, 0.46], [M.rot, 0.6], [M.gold, 0.84], [M.orange, 1.08], [M.tuerkis, 1.26]].forEach(([f, x], i) => b.teil(kugel(i === 5 ? 0.1 : 0.07, 6, 5), f as string, x as number, B + 0.5 + (i === 5 ? 0.02 : 0), hz + 1.12, { sy: i < 2 ? 0.7 : 0.9, sx: i < 2 ? 1.5 : 1 }));
  haengeschild(b, 'KRÄMERLADEN', 0.6, B + 1.92, hz + 1.02, { w: 1.1, grund: M.creme, schrift: M.lebkuchen });
  // Brezel als Ladenzeichen
  b.teil(quader(0.04, 0.04, 0.5), M.eisen, -1.5, B + 1.72, hz + 1.2);
  pendelnd(b, -1.5, B + 1.7, hz + 1.42, (u) => {
    u.teil(zylinder(0.006, 0.006, 0.1, 3), M.eisen, 0, -0.05, 0);
    for (const s of [-1, 1]) u.teil(torus(0.09, 0.028), M.lebkuchen, s * 0.075, -0.2, 0);
    u.teil(torus(0.13, 0.028), M.lebkuchen, 0, -0.27, 0, { sy: 0.8 });
  }, { winkel: 0.2, tempo: 1.6 });
  // Lutscher im Garten (zwei drehen sich), Zuckerwatte-Busch
  for (const [lx, lz, f, hh, dreh] of [[-2.0, 0.85, M.tuerkis, 1.0, true], [2.05, 0.7, M.rosa, 1.2, true], [1.75, 1.45, M.gold, 0.75, false]] as const) {
    b.teil(zylinder(0.022, 0.022, hh, 5), M.creme, lx, B + hh / 2, lz);
    const scheibe2 = (u: Bausatz) => {
      u.teil(zylinder(0.2, 0.2, 0.06, 12), f, 0, 0, 0, { rx: Math.PI / 2, glanz: true });
      u.teil(torus(0.13, 0.022), M.creme, 0, 0, 0.02);
      u.teil(quader(0.14, 0.03, 0.075), M.creme, 0.05, 0.02, 0);
    };
    if (dreh) drehend(b, lx, B + hh + 0.15, lz, scheibe2, { tempo: 0.7 });
    else b.mit(lx, B + hh + 0.15, lz, 0, () => scheibe2(b));
  }
  // Kisten mit Äpfeln, Kürbisse, Milchkanne, die Ladenkatze
  kiste(b, 1.15, B, 1.25, 1.0, M.holzHell, 0.2);
  for (const [ax, az] of [[-0.08, -0.06], [0.07, 0.05], [-0.04, 0.08], [0.08, -0.07]] as const) b.teil(kugel(0.06, 6, 4), M.rot, 1.15 + ax, B + 0.26, 1.25 + az);
  for (const [kx, kz, s] of [[-1.85, 1.5, 1], [-1.6, 1.3, 0.7]] as const) {
    b.teil(kugel(0.17 * s, 8, 6), M.orange, kx, B + 0.13 * s, kz, { sy: 0.78 });
    b.teil(zylinder(0.02, 0.03, 0.08, 5), M.moosDunkel, kx, B + 0.28 * s, kz);
  }
  b.teil(zylinder(0.1, 0.12, 0.3, 8), M.stein, 0.2, B + 0.15, 1.3, { metall: true });
  b.teil(zylinder(0.05, 0.1, 0.1, 8), M.stein, 0.2, B + 0.35, 1.3, { metall: true });
  kleintier(b, -0.15, 0.75, 'katze', M.creme, { y0: B, ry: 0.4, zweit: M.orange });
  laterne(b, 2.1, B, 1.55, { h: 1.15, ry: Math.PI });
  const schlot = kamin(b, 0.9, B + 2.2, hz - 0.45, 0.95);
  b.teil(kugel(0.2, 6, 4), M.creme, 1.0, B + 3.18, hz - 0.45, { sy: 0.35 });
  return { rauch: [schlot], hoehe: 3.6 };
};

/** Kirchturm = Uhrturm im Riesenbaum: Uhrkammer hoch im Stamm, Glockenstube, violettes Spitzdach, Schaukel am Ast */
const TURM = { tz: -0.45, uhrY: B + 4.05, uhrHalb: 0.84, tuerZ: 1.06, lampeY: B + 1.75 };
const kirchturm: Bauer = (b) => {
  platz(b);
  trittsteine(b, 0.8);
  const tz = TURM.tz;
  const laub = laubM();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.4;
    if (Math.abs(Math.sin(a)) < 0.35 && Math.cos(a) > 0) continue;
    b.teil(kugel(0.32, 6, 5), M.rinde, Math.sin(a) * 1.05, B + 0.1, tz + Math.cos(a) * 1.05, { sy: 0.8, flach: true });
    b.teil(kugel(0.18, 6, 4), M.rindeDunkel, Math.sin(a) * 1.4, B + 0.04, tz + Math.cos(a) * 1.4, { sy: 0.6, flach: true });
  }
  // Stamm
  b.teil(zylinder(0.86, 1.14, 1.8, 10), M.rinde, 0, B + 0.9, tz, { flach: true });
  b.teil(zylinder(0.72, 0.86, 1.75, 10), M.rinde, 0, B + 2.67, tz, { flach: true });
  for (let i = 1; i < 10; i++) {
    const a = (i / 10) * TAU;
    b.teil(kasten(0.06, 3.0, 0.05, 0.02), M.rindeDunkel, Math.sin(a) * 0.9, B + 1.7, tz + Math.cos(a) * 0.9, { ry: a, rx: -0.12 });
  }
  rundtuer(b, 0, tz + TURM.tuerZ - 0.02, 0, M.blau, { r: 0.42, rahmen: M.rindeDunkel });
  b.teil(kasten(1.05, 0.07, 0.4, 0.03), M.moos, 0, B + 1.1, tz + 1.12, { rx: 0.22 });
  b.teil(kasten(0.2, 0.2, 0.34, 0.04), M.rindeDunkel, 0, B + 1.98, tz + 0.95);
  fensterl(b, 0, B + 2.75, tz + 0.8, 0, { rund: true, w: 0.3, rahmen: M.holzHell });
  for (const s of [-1, 1]) fenster(b, s * 0.93, B + 1.5, tz, (s * Math.PI) / 2, { rund: true, w: 0.3, rahmen: M.holzHell });
  // Baumpilze als Stufen
  for (let i = 0; i < 6; i++) {
    const a = 0.75 + i * 0.42;
    const r = 1.1 - i * 0.045;
    b.teil(halbkugel(0.2, 8), i % 2 ? M.orange : M.putz, Math.sin(a) * r, B + 0.45 + i * 0.34, tz + Math.cos(a) * r, { sy: 0.4 });
  }
  // Uhrkammer aus Holz, vom Stamm getragen
  b.teil(zylinder(1.12, 0.72, 0.34, 4), M.rinde, 0, B + 3.38, tz, { ry: Math.PI / 4, flach: true });
  b.teil(kasten(1.62, 1.2, 1.62, 0.05), M.holzHell, 0, B + 4.1, tz);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(kasten(0.16, 1.26, 0.16, 0.03), M.rindeDunkel, sx * 0.78, B + 4.1, tz + sz * 0.78);
  b.teil(kasten(1.8, 0.1, 1.8, 0.03), M.rindeDunkel, 0, B + 4.72, tz);
  const zeiger = turmUhr(b, { tz, y: TURM.uhrY, halb: TURM.uhrHalb - 0.04, radius: 0.5, grund: M.creme, schrift: M.dunkel, rahmen: M.gold });
  // Glockenstube: vier Pfosten, die Glocke schwingt
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(zylinder(0.06, 0.07, 0.6, 6), M.rinde, sx * 0.62, B + 5.05, tz + sz * 0.62);
  for (let k = 0; k < 4; k++) b.mit(0, B + 4.77, tz, (k * Math.PI) / 2, () => {
    for (let i = -2; i <= 2; i++) b.teil(zylinder(0.018, 0.018, 0.2, 4), M.holzHell, i * 0.2, 0.1, 0.66);
    b.teil(quader(1.2, 0.03, 0.03), M.rindeDunkel, 0, 0.21, 0.66);
  });
  pendelnd(b, 0, B + 5.32, tz, (u) => {
    u.teil(zylinder(0.1, 0.24, 0.3, 10), M.gold, 0, -0.17, 0, { metall: true });
    u.teil(kugel(0.05, 6, 5), M.gold, 0, -0.36, 0, { metall: true });
  }, { winkel: 0.4, tempo: 2.2 });
  b.teil(kasten(1.75, 0.1, 1.75, 0.03), M.rindeDunkel, 0, B + 5.38, tz);
  const sp = spitzdach(b, 0, B + 5.42, tz, 1.34, 2.6, M.violett, { ecken: 4, ry: Math.PI / 4, neig: 0.3 });
  wimpel(b, sp, M.gold, M.rot);
  // Äste und Laubkugeln rund um die Kammer
  for (const [sx, sz, y, r, i] of [[-1, 1, 3.25, 0.66, 0], [1, 1, 3.4, 0.6, 1], [1, -1, 3.2, 0.7, 2], [-1, -1, 3.5, 0.62, 3], [-1, -1, 5.0, 0.5, 1], [1, 1, 5.05, 0.45, 2], [1, -1, 5.2, 0.42, 0]] as const) {
    const d = y > 4 ? 1.0 : 1.22;
    b.teil(ikosaeder(r, 1), laub[i % laub.length]!, sx * d, B + y, tz + sz * d, { flach: true });
    if (y < 4) b.teil(zylinder(0.07, 0.13, 1.0, 5), M.rinde, sx * 0.72, B + y - 0.25, tz + sz * 0.72, { rz: -sx * 0.9, rx: sz * 0.9, flach: true });
  }
  for (const [lx, lz, ly] of [[-1.3, 1.25, 2.6], [1.3, 1.2, 2.8]] as const) {
    haengeglas(b, lx, B + ly, tz + lz, 1.2);
    b.licht(lx, B + ly - 0.25, tz + lz, 2.0);
  }
  // Schaukel am dicken Ast
  b.teil(zylinder(0.08, 0.13, 1.5, 6), M.rinde, -1.3, B + 2.45, tz + 0.2, { rz: 1.35, flach: true });
  b.teil(ikosaeder(0.4, 1), laub[1]!, -2.05, B + 2.75, tz + 0.2, { flach: true });
  pendelnd(b, -1.72, B + 2.52, tz + 0.2, (u) => {
    for (const s of [-1, 1]) u.teil(zylinder(0.008, 0.008, 1.5, 3), M.creme, 0, -0.75, s * 0.16);
    u.teil(kasten(0.14, 0.035, 0.42, 0.01), M.holzHell, 0, -1.5, 0);
  }, { achse: 'z', winkel: 0.3, tempo: 1.6 });
  // Vögel kreisen um die Spitze, Glühwürmchen am Fuß
  for (const [r, y, tp, f] of [[1.9, 6.2, 0.7, M.blau], [1.5, 6.9, -0.9, M.rot]] as const)
    kreisend(b, 0, B + y, tz, r, (u) => {
      u.teil(kugel(0.06, 6, 4), f, 0, 0, 0, { sx: 1.5 });
      for (const s of [-1, 1]) u.teil(kugel(0.1, 5, 4), f, -0.01, 0.02, s * 0.1, { sy: 0.12, sx: 0.5, rx: s * 0.4 });
      u.teil(kegel(0.03, 0.1, 4), f, -0.12, 0, 0, { rz: Math.PI / 2 });
    }, { tempo: tp, hub: 0.3, neigung: 0.12 });
  gluehwuermchen(b, 1.4, B + 0.9, 1.0, 0.5, 6);
  // Bank aus einem halben Stamm, Pilze, Blumen
  b.teil(zylinder(0.16, 0.16, 0.85, 7), M.rinde, 1.55, B + 0.2, 1.25, { rz: Math.PI / 2, sy: 1, flach: true });
  for (const s of [-1, 1]) b.teil(zylinder(0.09, 0.1, 0.16, 6), M.rindeDunkel, 1.55 + s * 0.3, B + 0.08, 1.25);
  pilz(b, -1.8, B, 1.3, 1.5, M.rot);
  pilz(b, -1.5, B, 1.55, 0.9, M.orange);
  blumen(b, B, [[-1.2, 1.2], [1.0, 1.65], [2.05, 0.7], [-2.1, 0.5]]);
  return { rauch: [V(0.75, B + 3.3, tz - 0.55)], hoehe: 8.6, zeiger, anker: { turm: TURM } };
};

/** Zahnrad (Achse z), Mitte im Ursprung des Bausatzes */
function zahnrad(u: Bausatz, r: number, farbe: string, zaehne = 8) {
  u.teil(zylinder(r, r, 0.05, 12), farbe, 0, 0, 0, { rx: Math.PI / 2, metall: true });
  for (let i = 0; i < zaehne; i++) u.teil(quader(r * 0.32, r * 0.3, 0.05), farbe, Math.sin((i / zaehne) * TAU) * r * 1.08, Math.cos((i / zaehne) * TAU) * r * 1.08, 0, { rz: -(i / zaehne) * TAU, metall: true });
  u.teil(zylinder(r * 0.25, r * 0.25, 0.08, 6), M.dunkel, 0, 0, 0, { rx: Math.PI / 2 });
}
/** Runenstein mit glimmendem Zeichen */
function runenstein(b: Bausatz, x: number, y: number, z: number, ry: number, s = 1, art = 0) {
  b.mit(x, y, z, ry, () => {
    b.teil(kasten(0.3, 0.6, 0.16, 0.07), M.steinDunkel, 0, 0.28, 0, { rz: (art - 1) * 0.07 });
    b.teil(kugel(0.1, 5, 4), M.moos, -0.08, 0.03, 0.06, { sy: 0.5 });
    const g = (w: number, h: number, gx: number, gy: number, rz = 0) => b.teil(quader(w, h, 0.012), M.tuerkis, gx, gy, 0.086, { rz, leuchten: M.tuerkis, keinSchatten: true });
    g(0.03, 0.3, 0, 0.3);
    if (art === 0) { g(0.12, 0.03, 0.04, 0.38, -0.7); g(0.12, 0.03, 0.04, 0.26, -0.7); }
    else if (art === 1) { g(0.14, 0.03, 0, 0.36, 0.6); g(0.14, 0.03, 0, 0.36, -0.6); }
    else { g(0.1, 0.03, 0.045, 0.4, -0.8); g(0.1, 0.03, 0.045, 0.33, 0.8); }
  }, s);
}
/** Codehaus = Zauberwerkstatt: krummer Rundturm mit Hexenhut-Dach, blubbernder Kessel, Runensteine, Zahnräder, Destille */
const codehaus: Bauer = (b) => {
  platz(b);
  trittsteine(b, 0.65, -0.55);
  const cx = -0.55;
  const cz = -0.6;
  b.teil(zylinder(1.0, 1.08, 1.6, 12), M.stein, cx, B + 0.8, cz);
  b.teil(zylinder(1.12, 1.18, 0.24, 12), M.steinDunkel, cx, B + 0.12, cz);
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7 + 0.3;
    b.teil(kasten(0.28, 0.16, 0.06, 0.03), M.steinDunkel, cx + Math.sin(a) * 1.03, B + 0.5 + ((i * 5) % 4) * 0.28, cz + Math.cos(a) * 1.03, { ry: a });
  }
  b.teil(zylinder(1.2, 1.02, 0.22, 12), M.rindeDunkel, cx, B + 1.7, cz);
  b.teil(zylinder(1.14, 1.18, 0.95, 12), M.putz, cx, B + 2.28, cz);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + 0.26;
    b.teil(quader(0.08, 0.95, 0.05), M.rinde, cx + Math.sin(a) * 1.16, B + 2.28, cz + Math.cos(a) * 1.16, { ry: a, rz: i % 2 ? 0.12 : -0.12 });
  }
  // Hexenhut als Dach, mit Sternen
  const sp = spitzdach(b, cx, B + 2.75, cz, 1.5, 2.7, M.blau, { neig: 0.6, ecken: 12 });
  for (const [a, e] of [[0.3, 0.3], [-0.8, 0.5], [1.3, 0.6]] as const) b.teil(ikosaeder(0.09, 0), M.gold, cx + Math.sin(a) * 1.5 * (1 - e) * 0.98, B + 2.83 + 2.2 * e, cz + Math.cos(a) * 1.5 * (1 - e) * 0.98, { flach: true, leuchten: M.glut });
  // ein Kristall umkreist die Hutspitze
  kreisend(b, sp.x, sp.y + 0.1, sp.z, 0.5, (u) => u.teil(ikosaeder(0.11, 0), M.tuerkis, 0, 0, 0, { leuchten: M.tuerkis, flach: true, sy: 1.5 }), { tempo: 1.3, hub: 0.12 });
  // Fenster: oben eine leuchtende Runentafel („Bildschirm“) zwischen zwei Glasfenstern, unten rund
  fenster(b, cx, B + 2.3, cz + 1.17, 0, { w: 0.42, h: 0.5, rahmen: M.rindeDunkel, leuchten: '#9dffc0' });
  for (const [gx, gy, gw] of [[-0.08, 0.14, 0.2], [0.03, 0.05, 0.26], [-0.05, -0.04, 0.16], [0.02, -0.13, 0.22]] as const) b.teil(quader(gw, 0.025, 0.01), M.moosDunkel, cx + gx, B + 2.3 + gy, cz + 1.215, { keinSchatten: true });
  for (const a of [-0.75, 0.75, 1.6, -1.6]) fenster(b, cx + Math.sin(a) * 1.17, B + 2.3, cz + Math.cos(a) * 1.17, a, { w: 0.28, h: 0.42, rahmen: M.rindeDunkel, kreuz: true });
  fensterl(b, cx + Math.sin(0.85) * 1.03, B + 0.95, cz + Math.cos(0.85) * 1.03, 0.85, { rund: true, w: 0.32, rahmen: M.rinde });
  fenster(b, cx + Math.sin(-0.9) * 1.03, B + 0.95, cz + Math.cos(-0.9) * 1.03, -0.9, { rund: true, w: 0.3, rahmen: M.rinde });
  rundtuer(b, cx, cz + 1.04, 0, M.violett, { r: 0.42, rahmen: M.rindeDunkel });
  haengeschild(b, 'ZAUBERWERKSTATT', cx, B + 1.48, cz + 1.3, { w: 1.2, grund: M.dunkel, schrift: M.gold });
  // Anbau: offene Tüftler-Laube mit Werkbank und Zahnrädern
  const lx = 1.3;
  const lz = -1.15;
  for (const [sx, sz] of [[-0.6, 0.55], [0.6, 0.55]] as const) b.teil(zylinder(0.05, 0.06, 1.45, 6), M.rinde, lx + sx, B + 0.72, lz + sz, { rz: sx * 0.06 });
  b.teil(kasten(1.4, 1.5, 0.1, 0.03), M.rinde, lx, B + 0.75, lz - 0.55);
  for (let i = 0; i < 6; i++) b.teil(quader(0.015, 1.5, 0.015), M.rindeDunkel, lx - 0.58 + i * 0.23, B + 0.75, lz - 0.495, { keinSchatten: true });
  for (let i = 0; i < 6; i++) b.teil(kasten(1.6, 0.06, 0.26, 0.015), i % 2 ? M.blau : dunkler(M.blau, 0.09), lx, B + 1.75 - i * 0.075, lz - 0.55 + i * 0.24, { rx: 0.3, name: i % 2 ? 'dach' : 'dach2' });
  b.teil(kasten(1.2, 0.07, 0.42, 0.02), M.holzHell, lx, B + 0.62, lz - 0.25);
  for (const s of [-1, 1]) b.teil(quader(0.06, 0.6, 0.06), M.rindeDunkel, lx + s * 0.5, B + 0.3, lz - 0.1);
  drehend(b, lx - 0.3, B + 1.2, lz - 0.47, (u) => zahnrad(u, 0.22, M.gold), { tempo: 0.9 });
  drehend(b, lx + 0.1, B + 1.03, lz - 0.47, (u) => zahnrad(u, 0.15, M.eisen), { tempo: -1.32 });
  drehend(b, lx + 0.4, B + 1.22, lz - 0.47, (u) => zahnrad(u, 0.17, M.orange, 9), { tempo: 1.16 });
  // Destille: Kolben auf der Werkbank, Kupferrohr zum Turm
  b.teil(kugel(0.14, 8, 6), M.tuerkis, lx + 0.3, B + 0.8, lz - 0.25, { glanz: true, transparent: 0.8 });
  b.teil(zylinder(0.03, 0.04, 0.2, 6), M.tuerkis, lx + 0.3, B + 0.97, lz - 0.25, { glanz: true, transparent: 0.8 });
  b.teil(zylinder(0.022, 0.022, 0.75, 5), M.orange, lx - 0.02, B + 1.2, lz - 0.25, { rz: 1.0, metall: true });
  b.teil(zylinder(0.022, 0.022, 0.5, 5), M.orange, lx - 0.55, B + 1.5, lz - 0.2, { rz: 0.4, metall: true });
  for (const [fx, f] of [[-0.42, M.rot], [-0.26, M.gold], [-0.1, M.violett]] as const) {
    b.teil(kugel(0.055, 6, 5), f, lx + fx, B + 0.71, lz - 0.2, { glanz: true });
    b.teil(zylinder(0.018, 0.022, 0.08, 5), f, lx + fx, B + 0.78, lz - 0.2, { glanz: true });
  }
  haengeglas(b, lx, B + 1.5, lz + 0.3, 1.0);
  b.licht(lx, B + 1.25, lz + 0.3, 1.8);
  // der große Kessel blubbert über dem Feuer
  b.mit(1.3, B, 0.85, 0, () => {
    for (let i = 0; i < 3; i++) b.teil(quader(0.04, 1.15, 0.04), M.rindeDunkel, Math.sin((i * TAU) / 3) * 0.3, 0.55, Math.cos((i * TAU) / 3) * 0.3, { rz: -Math.sin((i * TAU) / 3) * 0.3, rx: Math.cos((i * TAU) / 3) * 0.3 });
    b.teil(zylinder(0.006, 0.006, 0.42, 3), M.eisen, 0, 0.86, 0);
    b.teil(kugel(0.3, 10, 8), M.eisen, 0, 0.42, 0, { sy: 0.82, metall: true });
    b.teil(torus(0.25, 0.03), M.eisen, 0, 0.6, 0, { rx: Math.PI / 2, metall: true });
    b.teil(zylinder(0.23, 0.23, 0.02, 12), '#9dffc0', 0, 0.6, 0, { leuchten: M.moos });
    for (const [sx, sz] of [[0.2, 0.1], [-0.15, 0.15], [0, -0.22]] as const) b.teil(zylinder(0.035, 0.035, 0.3, 5), M.rinde, sx, 0.04, sz, { rz: Math.PI / 2, ry: sx * 4 });
    flamme(b, 0, 0.05, 0, { s: 0.9 });
    pulsierend(b, 0, 0.62, 0, (u) => {
      for (const [bx, by, bz, r] of [[0.08, 0.05, 0.02, 0.06], [-0.1, 0.16, 0.06, 0.045], [0.02, 0.3, -0.08, 0.035], [0.12, 0.42, 0.05, 0.025]] as const) u.teil(kugel(r, 6, 5), '#9dffc0', bx, by, bz, { leuchten: M.moos, transparent: 0.8, keinSchatten: true });
    }, { von: 0.55, bis: 1.25, tempo: 3.2 });
    b.teil(zylinder(0.015, 0.02, 0.8, 5), M.holzHell, 0.18, 0.85, 0.1, { rz: -0.35 });
  });
  // Runensteine im Halbkreis, schwebendes Zauberbuch
  runenstein(b, -2.0, B, 0.6, 0.5, 1.1, 0);
  runenstein(b, -1.75, B, 1.25, 0.3, 0.9, 1);
  runenstein(b, 2.1, B, 0.0, -0.6, 1.0, 2);
  wippend(b, 0.25, B + 0.95, 1.05, (u) => {
    for (const s of [-1, 1]) {
      u.teil(kasten(0.2, 0.03, 0.26, 0.01), M.dunkel, s * 0.095, 0, 0, { rz: s * 0.3 });
      u.teil(kasten(0.18, 0.03, 0.23, 0.01), M.creme, s * 0.09, 0.02, 0, { rz: s * 0.3 });
    }
    u.teil(quader(0.1, 0.012, 0.03), M.tuerkis, 0.09, 0.066, 0, { rz: 0.3, leuchten: M.tuerkis });
  }, { hub: 0.08, tempo: 1.3, schaukel: 0.1, dreh: 0.3 });
  b.teil(zylinder(0.12, 0.16, 0.3, 7), M.steinDunkel, 0.25, B + 0.15, 1.05);
  kleintier(b, -1.25, 0.75, 'katze', M.dunkel, { y0: B, ry: 0.9, zweit: M.eisen });
  b.teil(zylinder(0.08, 0.1, 0.8, 7), M.eisen, cx - 0.7, B + 3.6, cz - 0.6, { rz: 0.15 });
  b.teil(kegel(0.17, 0.15, 7), M.eisen, cx - 0.76, B + 4.05, cz - 0.6);
  return { rauch: [V(1.3, B + 0.9, 0.85), V(cx - 0.76, B + 4.1, cz - 0.6)], hoehe: 6.2 };
};

/** Atelier = Feen-Malwerkstatt: rundes Häuschen unter einer Riesenblüte, Staffelei, Farbtöpfe, eine Fee malt in der Luft */
const atelier: Bauer = (b) => {
  platz(b);
  trittsteine(b, 0.75, -0.45, M.creme);
  const ax = 0.15;
  const az = -0.65;
  b.teil(zylinder(1.28, 1.34, 0.2, 12), M.stein, ax, B + 0.1, az);
  b.teil(zylinder(1.15, 1.22, 1.5, 12), M.creme, ax, B + 0.75, az);
  // Farbkleckse an der Wand
  for (const [a, y, f, r] of [[0.9, 1.15, M.rosa, 0.14], [1.25, 0.6, M.tuerkis, 0.11], [-1.15, 1.0, M.gold, 0.13], [0.35, 1.3, M.violett, 0.08], [-1.5, 0.5, M.rot, 0.1]] as const)
    b.teil(kugel(r, 7, 5), f, ax + Math.sin(a) * 1.17, B + y, az + Math.cos(a) * 1.17, { ry: a, sz: 0.25 });
  // Dach: eine umgestülpte Riesenblüte mit Blütenblättern, obenauf Kelch und Leuchtknospe
  b.teil(zylinder(1.3, 1.2, 0.1, 12), M.moosDunkel, ax, B + 1.52, az);
  b.teil(kegel(1.5, 1.7, 12), M.rosa, ax, B + 2.4, az, { name: 'dach' });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    b.teil(kugel(0.6, 8, 6), i % 2 ? dunkler(M.rosa, 0.06) : heller(M.rosa, 0.05), ax + Math.sin(a) * 1.25, B + 1.75, az + Math.cos(a) * 1.25, { ry: a, sz: 1.0, sy: 0.32, sx: 0.75, rx: 0.5, name: 'dach2' });
  }
  b.teil(kegel(0.36, 0.5, 6), M.moosDunkel, ax, B + 3.2, az, { flach: true });
  b.teil(zylinder(0.03, 0.05, 0.6, 5), M.moosDunkel, ax + 0.08, B + 3.6, az, { rz: -0.3 });
  pulsierend(b, ax + 0.2, B + 3.92, az, (u) => u.teil(kugel(0.12, 8, 6), M.licht, 0, 0, 0, { leuchten: M.glut }), { von: 0.85, bis: 1.2, tempo: 1.8 });
  b.licht(ax + 0.2, B + 3.92, az, 2.2);
  // Tür, großes rundes Atelierfenster, Gaube im Dach
  const ta = -0.55;
  rundtuer(b, ax + Math.sin(ta) * 1.18, az + Math.cos(ta) * 1.18, ta, M.tuerkis, { r: 0.4, rahmen: M.gold });
  fenster(b, ax + Math.sin(0.5) * 1.19, B + 0.85, az + Math.cos(0.5) * 1.19, 0.5, { rund: true, w: 0.66, rahmen: M.gold });
  for (const r of [0, Math.PI / 2]) b.teil(quader(0.62, 0.025, 0.02), M.gold, ax + Math.sin(0.5) * 1.235, B + 0.85, az + Math.cos(0.5) * 1.235, { ry: 0.5, rz: r });
  for (const a of [1.6, -1.7, 2.9]) fensterl(b, ax + Math.sin(a) * 1.19, B + 0.9, az + Math.cos(a) * 1.19, a, { rund: true, w: 0.32, rahmen: M.gold });
  b.teil(kasten(0.5, 0.46, 0.5, 0.05), M.creme, ax, B + 2.15, az + 0.95);
  b.teil(giebel(0.62, 0.3, 0.6), dunkler(M.rosa, 0.06), ax, B + 2.36, az + 0.95, { name: 'dach2' });
  fenster(b, ax, B + 2.15, az + 1.2, 0, { rund: true, w: 0.28, rahmen: M.gold });
  haengeschild(b, 'FEEN-ATELIER', ax + Math.sin(ta) * 1.4, B + 1.42, az + Math.cos(ta) * 1.4, { w: 0.95, grund: M.creme, schrift: M.violett });
  // Staffelei mit Regenbogenbild
  b.mit(1.65, B, 1.05, -0.45, () => {
    for (const s of [-1, 1]) b.teil(quader(0.04, 1.15, 0.04), M.holzHell, s * 0.22, 0.56, 0.05, { rz: s * 0.12 });
    b.teil(quader(0.04, 1.1, 0.04), M.holzHell, 0, 0.52, -0.2, { rx: -0.32 });
    b.teil(quader(0.6, 0.04, 0.06), M.holzHell, 0, 0.42, 0.08);
    b.teil(kasten(0.68, 0.54, 0.03, 0.01), M.creme, 0, 0.74, 0.09);
    b.teil(quader(0.6, 0.14, 0.012), M.moos, 0, 0.55, 0.11);
    REGENBOGEN.slice(0, 5).forEach((f, i) => b.teil(torus(0.2 - i * 0.03, 0.016), f, 0, 0.62, 0.108, { sz: 0.3 }));
    b.teil(quader(0.6, 0.15, 0.014), M.moos, 0, 0.545, 0.114);
    b.teil(kugel(0.045, 6, 4), M.gold, 0.2, 0.92, 0.11, { sz: 0.3 });
  });
  // Farbtöpfe in Regenbogenfarben, ein Klecks davor
  REGENBOGEN.forEach((f, i) => {
    const x = 0.55 + i * 0.19;
    const z = 1.62 - Math.abs(i - 2.5) * 0.06;
    b.teil(zylinder(0.07, 0.06, 0.12, 8), M.holzHell, x, B + 0.06, z);
    b.teil(zylinder(0.06, 0.06, 0.012, 8), f, x, B + 0.123, z, { glanz: true });
  });
  for (const [kx, kz, f, r] of [[0.2, 1.3, M.rosa, 0.22], [-1.55, 1.55, M.tuerkis, 0.18], [1.1, 0.75, M.gold, 0.16], [-0.25, 1.75, M.violett, 0.12]] as const) b.teil(scheibe(r, 10), f, kx, B + 0.012, kz, { keinSchatten: true });
  // Riesenpinsel lehnt am Haus
  b.mit(-1.2, B, -0.05, 0.3, () => {
    b.teil(zylinder(0.045, 0.06, 1.7, 6), M.holzHell, 0, 0.85, 0, { rz: 0.22 });
    b.teil(zylinder(0.075, 0.065, 0.2, 7), M.eisen, -0.21, 1.76, 0, { rz: 0.22, metall: true });
    b.teil(kegel(0.085, 0.36, 7), M.rosa, -0.27, 2.02, 0, { rz: 0.22 });
  });
  // Bilder trocknen an der Leine
  b.teil(zylinder(0.03, 0.04, 1.5, 5), M.rindeDunkel, -2.1, B + 0.75, 0.9);
  b.teil(quader(1.15, 0.012, 0.012), M.rindeDunkel, -1.6, B + 1.42, 0.62, { ry: 0.5 });
  [M.rot, M.gold, M.tuerkis].forEach((f, i) =>
    wehend(b, -1.9 + i * 0.3, B + 1.42, 0.78 - i * 0.165, (u) => {
      u.teil(kasten(0.22, 0.26, 0.012, 0.004), M.creme, 0, -0.14, 0);
      u.teil(kugel(0.07, 6, 4), f, 0, -0.14, 0.006, { sz: 0.15 });
    }, { staerke: 0.25, tempo: 2.0, ry: 0.5 }));
  // die Fee: kreist ums Dach, ihr Stab leuchtet
  kreisend(b, ax, B + 2.5, az, 1.85, (u) => {
    u.teil(kegel(0.08, 0.2, 6), M.violett, 0, -0.02, 0);
    u.teil(kugel(0.06, 7, 5), M.putzRosa, 0, 0.13, 0);
    u.teil(kugel(0.065, 6, 4), M.gold, -0.015, 0.15, 0, { sy: 0.8 });
    for (const s of [-1, 1]) u.teil(kugel(0.13, 6, 4), M.licht, -0.06, 0.1, s * 0.1, { sx: 0.15, sy: 0.9, ry: s * 0.6, transparent: 0.7, leuchten: M.licht, keinSchatten: true });
    u.teil(zylinder(0.006, 0.006, 0.18, 3), M.gold, 0.1, 0.08, 0.04, { rz: -1.0 });
    u.teil(ikosaeder(0.035, 0), M.licht, 0.18, 0.13, 0.04, { leuchten: M.glut, flach: true });
  }, { tempo: 0.75, hub: 0.3, neigung: 0.1 });
  falter(b, -1.6, B + 0.7, 1.3, 0.4, M.rosa);
  falter(b, 1.9, B + 1.5, 0.3, 0.35, M.tuerkis, 1.2);
  blumen(b, B, [[-1.9, 1.5], [-1.65, 1.75], [-1.3, 1.6], [2.1, 1.6], [2.0, -0.3], [-2.05, 0.2], [2.15, 0.6]], [M.rosa, M.gold, M.creme, M.violett], 1.3);
  b.teil(zylinder(0.05, 0.06, 0.5, 6), M.eisen, ax - 0.75, B + 2.5, az - 0.75, { rz: 0.2 });
  b.teil(torus(0.09, 0.03), M.eisen, ax - 0.86, B + 2.8, az - 0.75, {});
  return { rauch: [V(ax - 0.95, B + 2.85, az - 0.75)], hoehe: 4.3 };
};

/** Hafen = Schwanensee: Steg mit Laternen, großes Schwanenboot, Seerosen, Perlenmuschel, rundes Bootshäuschen */
const hafen: Bauer = (b) => {
  b.teil(kasten(PLATZ, 0.14, PLATZ, 0.05), M.steinDunkel, 0, 0.07, 0);
  b.teil(kasten(PLATZ - 0.1, 0.16, PLATZ - 0.1, 0.04), M.pflaster, 0, 0.08, 0);
  b.teil(quader(PLATZ - 0.7, 0.02, 2.95), M.wasser, 0, 0.172, -0.7, { glanz: true, keinSchatten: true });
  b.teil(kasten(PLATZ - 0.7, 0.22, 1.5, 0.05), M.gras, 0, 0.11, 1.4);
  for (let i = 0; i < 12; i++) b.teil(kugel(0.14 + (i % 3) * 0.03, 6, 4), i % 2 ? M.stein : M.steinDunkel, -2.0 + i * 0.37, 0.2, 0.66 + (i % 2) * 0.05, { sy: 0.6, flach: true });
  // Steg: hinaus aufs Wasser und quer
  const planken = (x: number, z: number, lang: number, quer: boolean) => {
    const n = Math.round(lang / 0.16);
    for (let i = 0; i < n; i++) b.teil(kasten(quer ? 0.14 : 0.7, 0.05, quer ? 0.6 : 0.14, 0.012), i % 2 ? M.holzHell : dunkler(M.holzHell, 0.05), x + (quer ? -lang / 2 + (i + 0.5) * 0.16 : 0), B + 0.1, z + (quer ? 0 : -lang / 2 + (i + 0.5) * 0.16));
  };
  planken(-1.1, -0.2, 1.9, false);
  planken(-0.45, -1.15, 1.9, true);
  for (const [sx, sz] of [[-1.45, 0.4], [-0.75, 0.4], [-1.45, -0.5], [-0.75, -0.6], [-1.45, -1.45], [0.5, -1.45], [0.5, -0.85], [-0.5, -1.45]] as const) {
    b.teil(zylinder(0.05, 0.06, 0.55, 6), M.rindeDunkel, sx, B + 0.12, sz);
    b.teil(kugel(0.06, 6, 4), M.rinde, sx, B + 0.4, sz);
  }
  for (let i = 0; i < 4; i++) b.teil(quader(0.012, 0.012, 0.48), M.creme, -1.45, B + 0.32 - Math.sin((i + 0.5) * 0.78) * 0.05, 0.18 - i * 0.46, { keinSchatten: true });
  laterne(b, -1.42, B + 0.1, -1.42, { h: 1.0 });
  laterne(b, 0.48, B + 0.1, -1.42, { h: 0.9, ry: Math.PI });
  // das Schwanenboot schaukelt am Steg
  wippend(b, 0.95, 0.18, -0.25, (u) => {
    u.teil(kasten(1.35, 0.34, 0.66, 0.15), M.creme, 0, 0.14, 0);
    u.teil(kasten(1.0, 0.1, 0.46, 0.04), M.rot, -0.05, 0.3, 0);
    u.teil(kasten(0.12, 0.3, 0.44, 0.04), M.rot, -0.45, 0.42, 0);
    for (const s of [-1, 1]) {
      u.teil(kugel(0.5, 8, 6), M.creme, -0.15, 0.42, s * 0.36, { sy: 0.5, sz: 0.14, rz: 0.3 });
      u.teil(kugel(0.36, 7, 5), M.creme, -0.4, 0.56, s * 0.38, { sy: 0.45, sz: 0.12, rz: 0.55 });
    }
    for (const [fy, fr] of [[0.4, 0.5], [0.52, 0.75], [0.6, 1.0]] as const) u.teil(kegel(0.09, 0.4, 5), M.creme, -0.72, fy, 0, { rz: fr, sz: 1.6 });
    // Hals in S-Form, Kopf, Schnabel, Krönchen
    const hals: [number, number, number][] = [[0.62, 0.36, -0.5], [0.72, 0.58, -0.25], [0.74, 0.82, 0.1], [0.68, 1.04, 0.45], [0.6, 1.2, 0.2]];
    for (const [hx, hy, hr] of hals) u.teil(zylinder(0.075, 0.085, 0.3, 7), M.creme, hx, hy, 0, { rz: hr });
    u.teil(kugel(0.12, 8, 6), M.creme, 0.66, 1.32, 0, { sx: 1.25 });
    u.teil(kegel(0.055, 0.2, 5), M.gold, 0.86, 1.28, 0, { rz: -Math.PI / 2 - 0.25 });
    for (const s of [-1, 1]) u.teil(kugel(0.022, 5, 4), M.dunkel, 0.72, 1.36, s * 0.09);
    u.teil(zylinder(0.07, 0.055, 0.05, 6), M.gold, 0.62, 1.44, 0, { metall: true });
    for (let i = 0; i < 5; i++) u.teil(kegel(0.018, 0.05, 4), M.gold, 0.62 + Math.sin(i * 1.26) * 0.06, 1.48, Math.cos(i * 1.26) * 0.06, { metall: true });
    u.teil(kasten(0.1, 0.06, 0.1, 0.02), M.dunkel, 0.3, 0.33, 0);
  }, { hub: 0.035, tempo: 1.1, schaukel: 0.045, ry: 0.12 });
  b.licht(1.5, 1.2, -0.25, 1.8);
  // eine Schwanenmutter zieht mit ihren Küken über den See
  pendler(b, 0.4, 0.18, -1.95, 2.6, (u) => {
    u.teil(kugel(0.14, 7, 5), M.creme, 0, 0.06, 0, { sx: 1.4, sy: 0.75 });
    u.teil(kegel(0.07, 0.16, 5), M.creme, -0.2, 0.12, 0, { rz: 1.0 });
    u.teil(zylinder(0.03, 0.035, 0.22, 5), M.creme, 0.16, 0.2, 0, { rz: -0.3 });
    u.teil(kugel(0.05, 6, 5), M.creme, 0.2, 0.32, 0);
    u.teil(kegel(0.022, 0.07, 4), M.gold, 0.27, 0.31, 0, { rz: -Math.PI / 2 });
    for (const [kx, kz] of [[-0.42, 0.08], [-0.62, -0.06], [-0.8, 0.07]] as const) {
      u.teil(kugel(0.06, 6, 4), M.stein, kx, 0.03, kz, { sx: 1.3, sy: 0.8 });
      u.teil(kugel(0.035, 5, 4), M.stein, kx + 0.07, 0.09, kz);
    }
  }, { tempo: 0.13 });
  // Seerosen, ein Frosch hüpft, Schilf
  for (const [sx, sz, r, bl] of [[-1.95, -0.3, 0.16, true], [-0.2, -0.3, 0.13, false], [1.9, -1.1, 0.17, true], [-1.9, -1.9, 0.14, false], [0.1, -0.55, 0.11, true], [2.0, 0.25, 0.13, false]] as const) {
    b.teil(scheibe(r, 9), sz < -1 ? M.moosDunkel : M.moos, sx, 0.19, sz, { keinSchatten: true });
    if (bl) {
      for (let i = 0; i < 5; i++) b.teil(kugel(0.045, 5, 4), M.rosa, sx + Math.sin(i * 1.26) * 0.045, 0.22, sz + Math.cos(i * 1.26) * 0.045, { sy: 0.7 });
      b.teil(kugel(0.03, 5, 4), M.gold, sx, 0.25, sz);
    }
  }
  b.lebendig(-0.2, 0.2, -0.3, (u) => {
    u.teil(kugel(0.06, 6, 5), M.moosDunkel, 0, 0.04, 0, { sy: 0.7, sx: 1.2 });
    for (const s of [-1, 1]) u.teil(kugel(0.022, 5, 4), M.creme, 0.04, 0.085, s * 0.03);
  }, (obj, t) => {
    const takt = t % 3.5;
    obj.position.y = takt < 0.5 ? Math.sin((takt / 0.5) * Math.PI) * 0.22 : 0;
    obj.rotation.y = Math.floor(t / 3.5) * 1.3;
  });
  for (const [sx, sz] of [[-2.05, 0.35], [-1.85, 0.5], [2.1, -0.4], [2.0, -1.9], [1.75, -2.0], [-2.1, -1.2]] as const) {
    b.teil(zylinder(0.012, 0.016, 0.7, 4), M.moosDunkel, sx, 0.5, sz, { rz: (sx + sz) * 0.05, keinSchatten: true });
    b.teil(zylinder(0.03, 0.03, 0.16, 5), M.rinde, sx - (sx + sz) * 0.016, 0.82, sz);
    b.teil(zylinder(0.01, 0.014, 0.5, 4), M.moos, sx + 0.07, 0.4, sz + 0.05, { rz: -0.15, keinSchatten: true });
  }
  // Perlenmuschel auf dem Felsen: die Mondperle glimmt (hier wird getauscht)
  b.teil(ikosaeder(0.3, 0), M.steinDunkel, 1.95, 0.22, -0.75, { flach: true, sy: 0.6 });
  b.teil(halbkugel(0.2, 10), M.putzRosa, 1.95, 0.36, -0.75, { sy: 0.4, rx: Math.PI });
  b.teil(halbkugel(0.2, 10), M.putzRosa, 1.95, 0.42, -0.86, { sy: 0.4, rx: -1.1 });
  pulsierend(b, 1.95, 0.42, -0.75, (u) => u.teil(kugel(0.08, 8, 6), M.licht, 0, 0, 0, { leuchten: M.licht, glanz: true }), { von: 0.85, bis: 1.15, tempo: 1.5 });
  b.licht(1.95, 0.45, -0.75, 1.5);
  // Bootshäuschen am Ufer
  const hx = 1.55;
  const hzz = 1.05;
  b.teil(zylinder(0.6, 0.66, 0.16, 9), M.stein, hx, B + 0.08, hzz);
  b.teil(zylinder(0.52, 0.56, 1.0, 9), M.putz, hx, B + 0.6, hzz);
  for (let i = 0; i < 9; i++) b.teil(quader(0.05, 1.0, 0.04), M.rinde, hx + Math.sin((i / 9) * TAU + 0.35) * 0.55, B + 0.6, hzz + Math.cos((i / 9) * TAU + 0.35) * 0.55, { ry: (i / 9) * TAU + 0.35 });
  const sp = spitzdach(b, hx, B + 1.1, hzz, 0.82, 1.55, M.tuerkis, { neig: -0.4, ecken: 9 });
  wimpel(b, sp, M.creme, M.rot);
  rundtuer(b, hx + Math.sin(-0.5) * 0.55, hzz + Math.cos(-0.5) * 0.55, -0.5, M.blau, { r: 0.3, rahmen: M.rindeDunkel, stufe: false });
  fenster(b, hx + Math.sin(0.7) * 0.56, B + 0.7, hzz + Math.cos(0.7) * 0.56, 0.7, { rund: true, w: 0.24, rahmen: M.rinde });
  fenster(b, hx + Math.sin(-1.9) * 0.56, B + 0.7, hzz + Math.cos(-1.9) * 0.56, -1.9, { rund: true, w: 0.22, rahmen: M.rinde });
  fenster(b, hx + Math.sin(2.6) * 0.56, B + 0.7, hzz + Math.cos(2.6) * 0.56, 2.6, { rund: true, w: 0.22, rahmen: M.rinde });
  // Schild, Truhe mit Mondmünzen, Angel, Trauerweide
  schild(b, 'SCHWANENSEE', -0.2, B + 0.62, 0.95, 0, 1.0, 0.2, { grund: M.creme, schrift: M.blau, rahmen: M.rinde });
  for (const s of [-1, 1]) b.teil(zylinder(0.03, 0.035, 0.6, 5), M.rindeDunkel, -0.2 + s * 0.4, B + 0.3, 0.93);
  b.mit(0.55, B, 1.2, 0.4, () => {
    b.teil(kasten(0.4, 0.22, 0.26, 0.03), M.rinde, 0, 0.11, 0);
    b.teil(kasten(0.4, 0.08, 0.26, 0.03), M.rindeDunkel, 0, 0.31, -0.13, { rx: -1.0 });
    b.teil(kasten(0.32, 0.05, 0.18, 0.02), M.licht, 0, 0.23, 0, { leuchten: M.glut });
  });
  b.teil(zylinder(0.01, 0.014, 1.2, 4), M.holzHell, -0.9, B + 0.6, -1.3, { rz: -0.9, ry: 0.8 });
  b.mit(-1.75, 0.2, 1.2, 0, () => {
    const laub = laubM();
    b.teil(zylinder(0.09, 0.15, 0.9, 6), M.rinde, 0, 0.45, 0, { rz: 0.15, flach: true });
    b.teil(ikosaeder(0.4, 1), laub[0]!, -0.08, 1.15, 0, { flach: true, sy: 0.7 });
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * TAU;
      b.teil(zylinder(0.035, 0.012, 0.7 + (i % 3) * 0.12, 4), laub[i % 2 ? 1 : 0]!, -0.08 + Math.sin(a) * 0.4, 0.78 - (i % 3) * 0.05, Math.cos(a) * 0.4, { rz: -Math.sin(a) * 0.14, rx: Math.cos(a) * 0.14, keinSchatten: true });
    }
  });
  gluehwuermchen(b, -0.3, 0.75, -0.9, 0.9, 6);
  gluehwuermchen(b, 1.4, 0.7, -1.6, 0.5, 4);
  return { rauch: [V(hx - 0.3, B + 2.0, hzz - 0.3)], hoehe: 3.2 };
};

/** E284 – Schachhaus = Pilzhaus der Brettspieler: karierte Bänder am Stiel, davor ein Wiesenschach mit Holzfiguren, ein Riesen-König und ein Riesen-Springer aus Holz, der verzauberte Springer hüpft */
const schachhaus: Bauer = (b) => {
  platz(b);
  const hx = -1.05;
  const hz = -1.0;
  const kappe = M.rot;
  // Pilzhaus
  b.teil(zylinder(0.95, 1.0, 0.18, 12), M.stein, hx, B + 0.09, hz);
  b.teil(zylinder(0.7, 0.9, 1.35, 12), M.creme, hx, B + 0.68, hz);
  // kariertes Band um den Stiel (Schachbrett, zwei Reihen)
  for (let i = 0; i < 16; i++)
    for (let j = 0; j < 2; j++) {
      const a = (i / 16) * TAU;
      const r = 0.765 - j * 0.02;
      b.teil(quader(0.28, 0.13, 0.02), (i + j) % 2 ? M.dunkel : M.creme, hx + Math.sin(a) * r, B + 1.12 - j * 0.13, hz + Math.cos(a) * r, { ry: a, keinSchatten: true });
    }
  b.teil(zylinder(1.38, 0.74, 0.2, 14), M.putz, hx, B + 1.42, hz);
  b.teil(halbkugel(1.42, 16), kappe, hx, B + 1.5, hz, { sy: 0.72, name: 'dach' });
  for (let i = 0; i < 9; i++) {
    const a = 0.4 + i * 2.35;
    const e = 0.3 + (i % 3) * 0.34;
    b.teil(kugel(0.15 - (i % 3) * 0.025, 7, 5), M.creme, hx + Math.sin(a) * Math.cos(e) * 1.4, B + 1.5 + Math.sin(e) * 1.4 * 0.72, hz + Math.cos(a) * Math.cos(e) * 1.4, { sy: 0.6 });
  }
  rundtuer(b, hx + 0.32, hz + 0.86, 0.35, M.blau, { r: 0.34, rahmen: M.rinde });
  fensterl(b, hx + Math.sin(-0.55) * 0.82, B + 0.62, hz + Math.cos(-0.55) * 0.82, -0.55, { rund: true, w: 0.28, rahmen: M.rinde });
  fenster(b, hx + Math.sin(1.4) * 0.8, B + 0.65, hz + Math.cos(1.4) * 0.8, 1.4, { rund: true, w: 0.26, rahmen: M.rinde });
  haengeschild(b, 'SCHACH', hx + 0.3, B + 1.25, hz + 1.55, { w: 0.7, grund: M.creme, schrift: M.dunkel });
  const schlot = kamin(b, hx - 0.55, B + 2.2, hz - 0.35, 0.6, -0.12);
  // Wiesenschach: 8 × 8 Felder aus Holz und Moos, geschnitzte Figuren
  const feld = 0.2;
  const bx = 0.05;
  const bz = 1.0;
  b.teil(kasten(feld * 8 + 0.14, 0.04, feld * 8 + 0.14, 0.02), M.rinde, bx, B + 0.02, bz);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) b.teil(quader(feld - 0.014, 0.02, feld - 0.014), (i + j) % 2 ? M.rindeDunkel : M.creme, bx - 0.7 + i * feld, B + 0.045, bz - 0.7 + j * feld, { keinSchatten: true });
  const auf = (i: number, j: number) => [bx - 0.7 + i * feld, B + 0.055, bz - 0.7 + j * feld] as const;
  const hell = M.holzHell;
  const dunkel = M.rindeDunkel;
  const stellung: [Parameters<typeof schachfigur>[1], number, number, string][] = [
    ['koenig', 6, 7, hell], ['turm', 5, 7, hell], ['bauer', 5, 6, hell], ['bauer', 6, 6, hell], ['dame', 3, 5, hell], ['laeufer', 2, 6, hell],
    ['koenig', 2, 0, dunkel], ['turm', 3, 0, dunkel], ['bauer', 1, 1, dunkel], ['bauer', 2, 1, dunkel], ['springer', 5, 2, dunkel], ['laeufer', 6, 3, dunkel],
  ];
  for (const [art, i, j, f] of stellung) {
    const [x, y, z] = auf(i, j);
    schachfigur(b, art, x, y, z, f, 0.66, f === dunkel ? Math.PI : 0);
  }
  // der verzauberte Springer hüpft auf seinem Feld
  const [sx, sy, sz] = auf(4, 4);
  wippend(b, sx, sy, sz, (u) => {
    schachfigur(u, 'springer', 0, 0.03, 0, hell, 0.72, -0.4);
  }, { hub: 0.07, tempo: 2.6, schaukel: 0.12 });
  gluehwuermchen(b, sx, sy + 0.5, sz, 0.3, 4);
  // Riesen-König aus Holz mit goldener Krone, auf ihm sitzt die Eule
  const kx = 1.6;
  const kz = -0.85;
  b.teil(zylinder(0.42, 0.48, 0.12, 10), M.stein, kx, B + 0.06, kz);
  schachfigur(b, 'koenig', kx, B + 0.12, kz, M.holzHell, 3.0, 0.4);
  for (let k = 0; k < 6; k++) b.teil(kegel(0.05, 0.12, 4), M.gold, kx + Math.cos((k * TAU) / 6) * 0.25, B + 0.12 + 1.42, kz + Math.sin((k * TAU) / 6) * 0.25, { metall: true });
  eule(b, kx + 0.02, B + 0.12 + 1.83, kz + 0.02, 0.6, 0.9);
  ranke(b, kx - 0.1, B + 0.12, kz + 0.25, 0.6, 0.3);
  // Riesen-Springer aus dunklem Holz, im Gras
  schachfigur(b, 'springer', 1.9, B, 0.75, M.rinde, 2.0, -Math.PI / 2 - 0.4);
  // Laterne, Pilze, Blumen, Falter
  laterne(b, -2.05, B, 0.55, { h: 1.2 });
  pilz(b, -1.95, B, 1.65, 1.2, M.violett);
  pilz(b, -1.65, B, 1.85, 0.7, M.orange);
  pilz(b, 0.35, B, -0.2, 0.9, kappe);
  falter(b, 1.3, B + 0.9, 0.3, 0.45, M.rosa);
  blumen(b, B, [[-2.0, -0.1], [-1.4, 0.4], [2.1, 1.75], [1.2, 1.8], [0.55, -0.7], [2.1, 0.1]], [M.rosa, M.gold, M.creme, M.violett], 1.2);
  return { rauch: [schlot], hoehe: B + 2.95 };
};

// ---- Häuser (auch als Häuschen der Deko) ----------------------------------------------------------------

interface HausErg {
  schlot: THREE.Vector3;
  hoehe: number;
}
const wahl = <T,>(rnd: () => number, a: readonly T[]): T => a[Math.min(a.length - 1, Math.floor(rnd() * a.length))]!;

/** Pilzhaus: dicker Stiel, große Kappe mit Tupfen (= Dach), Gaube in der Kappe */
function pilzhaus(b: Bausatz, rnd: () => number, farbe: string, tuer: string): HausErg {
  const hz = -0.5;
  b.teil(zylinder(1.2, 1.26, 0.18, 12), M.stein, 0, B + 0.09, hz);
  b.teil(zylinder(0.9, 1.14, 1.6, 12), M.creme, 0, B + 0.8, hz);
  b.teil(zylinder(1.02, 0.94, 0.12, 12), M.putz, 0, B + 1.2, hz);
  b.teil(zylinder(1.74, 0.92, 0.24, 14), M.putz, 0, B + 1.62, hz);
  for (let i = 0; i < 14; i++) b.teil(quader(0.02, 0.03, 0.8), M.pflaster, Math.sin((i / 14) * TAU) * 1.3, B + 1.6, hz + Math.cos((i / 14) * TAU) * 1.3, { ry: (i / 14) * TAU, rx: -0.28, keinSchatten: true });
  b.teil(halbkugel(1.8, 16), farbe, 0, B + 1.73, hz, { sy: 0.78, name: 'dach' });
  const r0 = rnd() * 6;
  for (let i = 0; i < 8; i++) {
    const a = r0 + i * 2.4;
    const e = 0.3 + (i % 3) * 0.34;
    if (Math.abs(Math.sin(a)) < 0.35 && Math.cos(a) > 0 && e < 0.6) continue;
    b.teil(kugel(0.17 - (i % 3) * 0.03, 7, 5), M.creme, Math.sin(a) * Math.cos(e) * 1.76, B + 1.73 + Math.sin(e) * 1.76 * 0.78, hz + Math.cos(a) * Math.cos(e) * 1.76, { sy: 0.6 });
  }
  rundtuer(b, 0, hz + 1.08, 0, tuer, { r: 0.42, rahmen: M.rinde });
  for (const a of [-0.95, 0.95]) fensterl(b, Math.sin(a) * 1.0, B + 0.85, hz + Math.cos(a) * 1.0, a, { rund: true, w: 0.3, rahmen: M.rinde });
  for (const a of [2.2, -2.3]) fenster(b, Math.sin(a) * 1.0, B + 0.85, hz + Math.cos(a) * 1.0, a, { rund: true, w: 0.28, rahmen: M.rinde });
  // Gaube
  b.teil(kasten(0.52, 0.5, 0.6, 0.06), M.creme, 0, B + 2.2, hz + 1.42);
  b.teil(giebel(0.66, 0.3, 0.7), dunkler(farbe, 0.08), 0, B + 2.44, hz + 1.42, { name: 'dach2' });
  fenster(b, 0, B + 2.2, hz + 1.72, 0, { rund: true, w: 0.28, rahmen: M.rinde });
  pilz(b, 1.45, B, 0.75, 1.5, farbe);
  pilz(b, 1.7, B, 1.0, 0.9, M.orange);
  return { schlot: kamin(b, -0.8, B + 2.75, hz - 0.45, 0.8, -0.14), hoehe: 3.6 };
}
/** Hexenhäuschen: alles ein wenig schief, sehr steiles Dach, krummer Schlot */
function hexenhaus(b: Bausatz, rnd: () => number, dach: string, putz: string, tuer: string, leben: boolean): HausErg {
  const hz = -0.5;
  const w = 2.3;
  const d = 1.8;
  b.teil(kasten(w + 0.14, 0.34, d + 0.14, 0.05), M.stein, 0, B + 0.17, hz);
  b.teil(kasten(w, 1.5, d, 0.07), putz, 0.02, B + 0.92, hz, { rz: 0.035 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(kasten(0.14, 1.6, 0.14, 0.03), M.rinde, sx * (w / 2 - 0.02) + 0.02, B + 0.9, hz + sz * (d / 2 - 0.02), { rz: 0.035 + sx * 0.03 });
  b.teil(kasten(w + 0.06, 0.1, 0.06, 0.02), M.rinde, 0.02, B + 1.02, hz + d / 2 + 0.01, { rz: 0.035 });
  b.teil(quader(0.07, 0.75, 0.05), M.rinde, 0.75, B + 0.62, hz + d / 2 + 0.01, { rz: 0.6 });
  b.teil(quader(0.07, 0.7, 0.05), M.rinde, -0.9, B + 1.4, hz + d / 2 + 0.01, { rz: -0.55 });
  b.teil(kasten(w + 0.2, 0.1, d + 0.2, 0.03), M.rindeDunkel, 0.03, B + 1.66, hz, { rz: 0.035 });
  satteldach(b, w, d, 1.95, B + 1.68, dach, { z: hz, giebel: putz, ueberstand: 0.32, first: M.rindeDunkel });
  // die Firstenden biegen sich wie ein Hexenhut
  for (const s of [-1, 1]) b.teil(kegel(0.12, 0.5, 6), dach, s * (w / 2 + 0.4), B + 3.82, hz, { rz: -s * 0.9, name: 'dach' });
  rundtuer(b, -0.42, hz + d / 2 + 0.02, 0, tuer, { r: 0.4, rahmen: M.rindeDunkel });
  fensterl(b, 0.62, B + 0.75, hz + d / 2 + 0.03, 0, { w: 0.34, h: 0.4, laeden: tuer });
  fenster(b, 0.2, B + 1.36, hz + d / 2 + 0.04, 0, { rund: true, w: 0.22, rahmen: M.rinde });
  for (const s of [-1, 1]) {
    fenster(b, s * (w / 2 + 0.01) + 0.03, B + 0.85, hz, (s * Math.PI) / 2, { w: 0.3, h: 0.38, rahmen: M.rinde, kreuz: true });
    fenster(b, s * (w / 2 - 0.02), B + 2.25, hz, (s * Math.PI) / 2, { rund: true, w: 0.3, rahmen: M.rinde });
  }
  // Besen an der Wand, Kesselchen, Kürbis
  b.teil(zylinder(0.016, 0.016, 0.95, 5), M.holzHell, 1.0, B + 0.5, hz + d / 2 + 0.12, { rx: -0.2 });
  b.teil(kegel(0.09, 0.28, 6), M.gold, 1.0, B + 0.14, hz + d / 2 + 0.22, { rx: Math.PI - 0.2 });
  b.teil(kugel(0.16, 8, 6), M.eisen, 1.55, B + 0.2, 0.9, { sy: 0.8, metall: true });
  b.teil(zylinder(0.12, 0.12, 0.02, 8), '#9dffc0', 1.55, B + 0.3, 0.9, { leuchten: M.moos });
  if (leben) flamme(b, 1.55, B + 0.02, 0.9, { s: 0.5, licht: 1.2 });
  b.teil(kugel(0.15, 8, 6), M.orange, -1.6, B + 0.12, 0.75, { sy: 0.78 });
  b.teil(zylinder(0.02, 0.03, 0.07, 5), M.moosDunkel, -1.6, B + 0.26, 0.75);
  return { schlot: kamin(b, 0.6, B + 2.55, hz - 0.3, 1.35, 0.24), hoehe: 4.1 };
}
/** Haus im Baumstumpf: Rinde, Jahresringe, obenauf ein Stübchen mit Spitzdach */
function stumpfhaus(b: Bausatz, rnd: () => number, dach: string, putz: string, tuer: string, leben: boolean): HausErg {
  const hz = -0.5;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.4;
    if (Math.abs(Math.sin(a)) < 0.35 && Math.cos(a) > 0) continue;
    b.teil(kugel(0.36, 6, 5), M.rinde, Math.sin(a) * 1.3, B + 0.1, hz + Math.cos(a) * 1.25, { sy: 0.75, flach: true });
  }
  b.teil(zylinder(1.12, 1.4, 1.5, 9), M.rinde, 0, B + 0.75, hz, { flach: true });
  for (let i = 1; i < 9; i++) b.teil(kasten(0.07, 1.4, 0.05, 0.02), M.rindeDunkel, Math.sin((i / 9) * TAU) * 1.24, B + 0.75, hz + Math.cos((i / 9) * TAU) * 1.24, { ry: (i / 9) * TAU, rx: -0.18 });
  b.teil(zylinder(1.2, 1.14, 0.1, 9), M.holzHell, 0, B + 1.54, hz);
  b.teil(torus(1.0, 0.012), M.rinde, 0, B + 1.595, hz, { rx: Math.PI / 2, keinSchatten: true });
  // Stübchen obenauf
  b.teil(zylinder(0.8, 0.84, 0.75, 9), putz, 0, B + 1.95, hz);
  for (let i = 0; i < 9; i++) b.teil(quader(0.07, 0.75, 0.05), M.rinde, Math.sin((i / 9) * TAU + 0.35) * 0.82, B + 1.95, hz + Math.cos((i / 9) * TAU + 0.35) * 0.82, { ry: (i / 9) * TAU + 0.35 });
  for (let i = 0; i < 9; i++) b.teil(zylinder(0.02, 0.02, 0.26, 4), M.rindeDunkel, Math.sin((i / 9) * TAU) * 1.12, B + 1.72, hz + Math.cos((i / 9) * TAU) * 1.12);
  b.teil(torus(1.12, 0.02), M.rindeDunkel, 0, B + 1.86, hz, { rx: Math.PI / 2 });
  spitzdach(b, 0, B + 2.32, hz, 1.16, 2.0, dach, { neig: rnd() < 0.5 ? 0.4 : -0.4, ecken: 9 });
  rundtuer(b, 0, hz + 1.3, 0, tuer, { r: 0.42, rahmen: M.rindeDunkel });
  b.teil(kasten(1.0, 0.07, 0.36, 0.03), M.moos, 0, B + 1.08, hz + 1.36, { rx: 0.22 });
  for (const a of [-0.9, 0.9]) fensterl(b, Math.sin(a) * 1.23, B + 0.9, hz + Math.cos(a) * 1.23, a, { rund: true, w: 0.3, rahmen: M.holzHell });
  fenster(b, 0, B + 1.98, hz + 0.84, 0, { rund: true, w: 0.3, rahmen: M.holzHell });
  for (const a of [1.57, -1.57, 3.14]) fenster(b, Math.sin(a) * 0.84, B + 1.98, hz + Math.cos(a) * 0.84, a, { rund: true, w: 0.26, rahmen: M.holzHell });
  // Aststumpf mit Laterne, Baumpilze
  b.teil(zylinder(0.08, 0.12, 0.8, 6), M.rinde, -1.45, B + 1.25, hz + 0.3, { rz: 1.2, flach: true });
  if (leben) {
    haengeglas(b, -1.75, B + 1.3, hz + 0.3, 1.1);
    b.licht(-1.75, B + 1.05, hz + 0.3, 2.0);
  } else b.teil(kugel(0.09, 7, 5), M.licht, -1.75, B + 1.12, hz + 0.3, { leuchten: M.glut });
  for (let i = 0; i < 4; i++) b.teil(halbkugel(0.18, 8), i % 2 ? M.orange : M.putz, Math.sin(1.5 + i * 0.3) * (1.3 - i * 0.04), B + 0.4 + i * 0.26, hz + Math.cos(1.5 + i * 0.3) * (1.3 - i * 0.04), { sy: 0.4 });
  b.teil(zylinder(0.06, 0.07, 0.6, 6), M.eisen, 0.5, B + 2.9, hz - 0.6, { rz: -0.15 });
  return { schlot: V(0.55, B + 3.25, hz - 0.6), hoehe: 4.6 };
}
/** Türmchenhaus: Rundturm mit Spitzdach und Anbau */
function turmhaus(b: Bausatz, rnd: () => number, dach: string, putz: string, tuer: string): HausErg {
  const tx = -0.75;
  const tz = -0.55;
  const sp = turm(b, tx, tz, 0.85, 2.7, putz, dach, { dachH: 2.3, neig: rnd() < 0.5 ? 0.35 : -0.35, fenster: [1.95] });
  for (const a of [1.2, -1.3, 2.9]) fenster(b, tx + Math.sin(a) * 0.87, B + 1.9, tz + Math.cos(a) * 0.87, a, { w: 0.24, h: 0.42, rahmen: M.stein, bogen: true });
  b.teil(zylinder(0.9, 0.9, 0.07, 12), M.rindeDunkel, tx, B + 1.4, tz);
  rundtuer(b, tx, tz + 0.9, 0, tuer, { r: 0.4, rahmen: M.stein });
  ranke(b, tx - 0.55, B + 0.2, tz + 0.72, 1.4, -0.65);
  wimpel(b, sp, M.gold, tuer);
  // Anbau
  const ax = 0.85;
  const az = -0.7;
  b.teil(kasten(1.7, 0.24, 1.5, 0.04), M.stein, ax, B + 0.12, az);
  b.teil(kasten(1.6, 1.25, 1.4, 0.06), putz, ax, B + 0.72, az);
  fachwerk(b, 1.6, 0.6, B + 0.74, az + 0.7, 0, M.rinde, { x: ax, felder: 3 });
  satteldach(b, 1.6, 1.4, 1.1, B + 1.34, dach, { x: ax, z: az, giebel: putz, ueberstand: 0.24, first: M.rindeDunkel });
  fensterl(b, ax + 0.1, B + 0.72, az + 0.72, 0, { w: 0.34, h: 0.36, laeden: tuer });
  fenster(b, ax + 0.8, B + 0.75, az, Math.PI / 2, { w: 0.3, h: 0.36, rahmen: M.rinde, kreuz: true });
  fenster(b, ax + 0.78, B + 1.75, az, Math.PI / 2, { rund: true, w: 0.24, rahmen: M.rinde });
  fass(b, 1.75, B, 0.45, 0.9, M.rinde, M.eisen);
  return { schlot: kamin(b, ax + 0.35, B + 1.85, az - 0.3, 0.85, 0.12), hoehe: 5.4 };
}
/** Kürbishaus: der Kürbis selbst ist das „Dach“ (wird rot, trägt Schnee) */
function kuerbishaus(b: Bausatz, tuer: string, leben: boolean): HausErg {
  const hz = -0.5;
  b.teil(kugel(1.42, 14, 10), M.orange, 0, B + 1.12, hz, { sy: 0.8, name: 'dach' });
  for (let i = 0; i < 6; i++) b.teil(torus(1.4, 0.075), dunkler(M.orange, 0.07), 0, B + 1.12, hz, { ry: (i * Math.PI) / 6, sy: 0.8, name: 'dach2' });
  b.teil(zylinder(0.1, 0.2, 0.5, 6), M.moosDunkel, 0.06, B + 2.4, hz, { rz: -0.3, flach: true });
  b.teil(kugel(0.5, 7, 5), M.moos, -0.4, B + 2.26, hz + 0.2, { sy: 0.1, sx: 0.8, rz: 0.25 });
  b.teil(kugel(0.4, 7, 5), M.moosDunkel, 0.45, B + 2.2, hz - 0.3, { sy: 0.1, sz: 0.7, rz: -0.3 });
  b.teil(torus(0.14, 0.022), M.moosDunkel, 0.3, B + 2.62, hz, {});
  // Türvorbau, Fenster
  b.teil(kasten(1.0, 1.02, 0.5, 0.12), M.lebkuchen, 0, B + 0.5, hz + 1.02);
  rundtuer(b, 0, hz + 1.27, 0, tuer, { r: 0.4, rahmen: M.creme });
  for (const a of [-0.85, 0.85]) fenster(b, Math.sin(a) * 1.4, B + 1.25, hz + Math.cos(a) * 1.4, a, { rund: true, w: 0.38, rahmen: M.creme });
  for (const a of [-2.0, 2.1]) fenster(b, Math.sin(a) * 1.4, B + 1.2, hz + Math.cos(a) * 1.4, a, { rund: true, w: 0.34, rahmen: M.creme });
  fenster(b, 0, B + 1.85, hz + 1.1, 0, { rund: true, w: 0.26, rahmen: M.creme });
  // Ranken mit kleinen Kürbissen
  for (const [kx, kz, s] of [[1.7, 0.6, 1], [-1.75, 0.4, 0.8], [1.95, 0.0, 0.6]] as const) {
    b.teil(kugel(0.2 * s, 8, 6), M.orange, kx, B + 0.15 * s, kz, { sy: 0.78 });
    b.teil(zylinder(0.02, 0.03, 0.08, 5), M.moosDunkel, kx, B + 0.32 * s, kz);
    b.teil(kugel(0.16, 6, 4), M.moos, kx - 0.2 * Math.sign(kx), B + 0.03, kz + 0.15, { sy: 0.15 });
  }
  b.teil(zylinder(0.07, 0.09, 0.75, 7), M.eisen, -0.75, B + 2.35, hz - 0.5, { rz: 0.2 });
  b.teil(kegel(0.16, 0.14, 7), M.eisen, -0.84, B + 2.8, hz - 0.5);
  if (leben) gluehwuermchen(b, 1.3, B + 1.0, 1.0, 0.45, 5);
  return { schlot: V(-0.84, B + 2.85, hz - 0.5), hoehe: 3.2 };
}
/** Namensschild am krummen Pfahl, links vorn am Grundstück */
function namensschild(b: Bausatz, text: string) {
  b.mit(-2.0, B, 1.55, 0.3, () => {
    b.teil(zylinder(0.035, 0.045, 0.8, 5), M.rindeDunkel, 0, 0.4, 0, { rz: 0.06 });
    schild(b, text, 0.02, 0.64, 0.05, 0, 0.78, 0.2, { grund: M.creme, schrift: M.dunkel, rahmen: M.rinde });
    b.teil(kugel(0.06, 5, 4), M.moos, 0.04, 0.03, 0.05, { sy: 0.5 });
  });
}

/** Jedes weitere Gebäude: Pilzhaus, Hexenhäuschen, Stumpfhaus, Türmchenhaus oder Kürbishaus (fest aus rnd) */
const haus: Bauer = (b, g, rnd) => {
  platz(b);
  const art = Math.min(4, Math.floor(rnd() * 5));
  const dach = wahl(rnd, DACHFARBEN);
  const putz = wahl(rnd, [M.putz, M.putzRosa, M.creme]);
  const tuer = wahl(rnd, [M.rot, M.blau, M.moosDunkel, M.violett, M.tuerkis].filter((f) => f !== dach));
  trittsteine(b, art === 1 ? 0.5 : art === 3 ? 0.45 : 0.95, art === 1 ? -0.42 : art === 3 ? -0.75 : 0);
  const erg = art === 0 ? pilzhaus(b, rnd, wahl(rnd, [M.rot, M.rot, M.violett, M.orange]), tuer) : art === 1 ? hexenhaus(b, rnd, dach, putz, tuer, true) : art === 2 ? stumpfhaus(b, rnd, dach, putz, tuer, true) : art === 3 ? turmhaus(b, rnd, dach, putz, tuer) : kuerbishaus(b, tuer, true);
  namensschild(b, g.name.toUpperCase().slice(0, 14));
  // Garten
  if (art !== 2 && art !== 4) {
    laterne(b, 2.1, B, 1.5, { h: 1.15, ry: Math.PI });
    gluehwuermchen(b, -1.4, B + 0.8, 1.0, 0.4, 4);
  }
  if (rnd() < 0.6) baeumchen(b, 1.95, B, -1.95, 0.85, rnd() < 0.5 ? M.rot : null);
  if (rnd() < 0.5) lattenzaun(b, -1.3, B, 1.72, 1.0, 0, M.creme);
  if (rnd() < 0.5) falter(b, 1.0, B + 0.7, 1.3, 0.4, wahl(rnd, [M.rosa, M.gold, M.tuerkis]));
  blumen(b, B, [[0.75, 1.7], [1.05, 1.55], [-0.8, 1.6], [2.1, 0.4], [-2.15, -0.3]].slice(0, 3 + Math.floor(rnd() * 3)) as [number, number][], [M.rosa, M.gold, M.creme]);
  return { rauch: [erg.schlot], hoehe: erg.hoehe + 0.3 };
};

/** Baustelle: ein Pilzhaus im Bau – Stiel im Astgerüst, die Kappe liegt noch daneben, der Flaschenzug schwingt */
const baustelle: Bauer = (b) => {
  platz(b, M.pflaster);
  b.teil(zylinder(0.92, 1.1, 1.1, 12), M.creme, -0.2, B + 0.55, -0.6);
  b.teil(zylinder(0.86, 0.86, 0.03, 12), M.putz, -0.2, B + 1.11, -0.6);
  b.teil(zylinder(0.36, 0.36, 0.06, 12), M.dunkel, -0.2, B + 0.42, 0.42, { rx: Math.PI / 2 });
  // Gerüst aus Ästen
  for (const [gx, gz] of [[-1.45, 0.45], [1.05, 0.45], [-1.45, -1.65], [1.05, -1.65]] as const) b.teil(zylinder(0.04, 0.05, 2.3, 5), M.rinde, gx, B + 1.15, gz, { rz: gx * 0.02 });
  for (const yy of [1.0, 1.9]) {
    b.teil(kasten(2.6, 0.05, 0.36, 0.01), M.holzHell, -0.2, B + yy, 0.45);
    b.teil(kasten(0.36, 0.05, 2.2, 0.01), M.holzHell, 1.05, B + yy, -0.6);
    b.teil(zylinder(0.025, 0.025, 2.55, 4), M.rinde, -0.2, B + yy + 0.35, 0.47, { rz: Math.PI / 2 });
  }
  b.teil(zylinder(0.025, 0.025, 2.7, 4), M.rinde, -0.2, B + 1.35, 0.5, { rz: 1.2 });
  for (const s of [-1, 1]) b.teil(quader(0.035, 1.3, 0.035), M.holzHell, 1.5 + s * 0.14, B + 0.6, 0.6, { rx: 0.25 });
  for (let i = 0; i < 4; i++) b.teil(quader(0.28, 0.03, 0.03), M.holzHell, 1.5, B + 0.25 + i * 0.28, 0.5 + i * 0.07);
  // die Kappe wartet am Boden
  b.teil(halbkugel(1.0, 12), M.rot, 1.35, B + 0.28, -1.3, { sy: 0.75, rz: -0.45, name: 'dach' });
  for (const [dx, dy, dz] of [[-0.3, 0.75, 0.3], [0.1, 0.85, -0.3], [0.4, 0.55, 0.4]] as const) b.teil(kugel(0.11, 6, 4), M.creme, 1.35 + dx, B + dy, -1.3 + dz, { sy: 0.6 });
  // Flaschenzug: der Stein pendelt
  b.teil(zylinder(0.04, 0.05, 2.9, 5), M.rindeDunkel, -1.45, B + 1.45, 0.45);
  b.teil(zylinder(0.03, 0.035, 1.1, 5), M.rindeDunkel, -1.0, B + 2.82, 0.75, { rz: Math.PI / 2 - 0.25, ry: -0.6 });
  pendelnd(b, -0.62, B + 2.9, 1.0, (u) => {
    u.teil(zylinder(0.006, 0.006, 1.5, 3), M.creme, 0, -0.75, 0);
    u.teil(kasten(0.3, 0.24, 0.26, 0.04), M.stein, 0, -1.6, 0);
  }, { winkel: 0.12, tempo: 1.2 });
  // Wichtelmütze am Gerüst, Fähnchen, Schubkarre, Sandhaufen, Bretter
  b.teil(kegel(0.1, 0.26, 6), M.rot, 1.05, B + 2.42, 0.45, { rz: -0.25 });
  wehend(b, 1.05, B + 2.3, -1.65, (u) => u.teil(giebel(0.18, 0.32, 0.012), M.gold, 0.01, 0.05, 0, { rz: -Math.PI / 2 }), { achse: 'y', staerke: 0.5, tempo: 2.2 });
  b.mit(-1.75, B, -0.5, 0.6, () => {
    b.teil(kasten(0.5, 0.2, 0.34, 0.04), M.rinde, 0, 0.3, 0);
    b.teil(zylinder(0.12, 0.12, 0.05, 8), M.eisen, 0.3, 0.12, 0, { rx: Math.PI / 2 });
    for (const s of [-1, 1]) b.teil(quader(0.5, 0.03, 0.03), M.holzHell, -0.3, 0.3, s * 0.15, { rz: -0.15 });
    for (const [sx, sz] of [[-0.1, 0.05], [0.1, -0.05], [0, 0.08]] as const) b.teil(ikosaeder(0.09, 0), M.stein, sx, 0.44, sz, { flach: true });
  });
  b.teil(kugel(0.36, 8, 6), M.pflaster, -1.6, B + 0.1, 1.2, { sy: 0.55 });
  b.teil(quader(0.03, 0.7, 0.03), M.holzHell, -1.5, B + 0.4, 1.15, { rz: 0.3 });
  for (let i = 0; i < 4; i++) b.teil(kasten(1.0, 0.045, 0.16, 0.01), i % 2 ? M.holzHell : dunkler(M.holzHell, 0.06), 0.3, B + 0.03 + i * 0.046, 1.45, { ry: 0.1 + i * 0.05 });
  laterne(b, 2.1, B, 1.45, { h: 1.1, ry: Math.PI });
  namensschild(b, 'IM BAU');
  return { rauch: [], hoehe: 3.2 };
};

const gebaeude: Record<GebaeudeArt, Bauer> = { rathaus, uni, bibliothek, post, marktplatz, corpshaus, bank, boerse, einkaufsladen, kirchturm, codehaus, atelier, hafen, schachhaus, haus, baustelle };

// ---- Deko -----------------------------------------------------------------------------------------------

/** fester Zufall aus dem Standort (gleiches Häuschen bei jedem Neuaufbau) */
const ortsZufall = (x: number, z: number) => {
  let s = Math.abs(Math.round(x * 8) * 73856093 + Math.round(z * 8) * 19349663) % 2147483646 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

const deko: Record<DekoArt, DekoBauer> = {
  // Häuschen (2 × 2 Felder): kleines Pilz-, Hexen-, Stumpf- oder Kürbishaus
  haeuschen: (b, x, z, ry) => {
    const rnd = ortsZufall(x, z);
    const art = Math.min(3, Math.floor(rnd() * 4));
    const s = art === 0 ? 0.62 : art === 3 ? 0.68 : 0.64;
    const dach = wahl(rnd, DACHFARBEN);
    const tuer = wahl(rnd, [M.rot, M.blau, M.moosDunkel, M.violett].filter((f) => f !== dach));
    b.mit(x, 0.03, z, ry, () =>
      b.mit(0, -B * s, 0.4 * s, 0, () => {
        if (art === 0) pilzhaus(b, rnd, wahl(rnd, [M.rot, M.violett, M.orange, M.rot]), tuer);
        else if (art === 1) hexenhaus(b, rnd, dach, wahl(rnd, [M.putz, M.putzRosa]), tuer, false);
        else if (art === 2) stumpfhaus(b, rnd, dach, M.putz, tuer, false);
        else kuerbishaus(b, tuer, false);
      }, s),
    );
  },
  // Märchenbaum: geschwungener Stamm, runde Krone, Äpfel oder Blüten
  baum: (b, x, z, _ry, rnd) => {
    const laub = laubM();
    const fr = rnd() < 0.5 ? M.rot : rnd() < 0.5 ? M.gold : null;
    b.mit(x, 0, z, rnd() * 6, () => {
      b.teil(zylinder(0.1, 0.17, 0.6, 6), M.rinde, 0, 0.3, 0, { rz: 0.15, flach: true });
      b.teil(zylinder(0.07, 0.1, 0.55, 6), M.rinde, -0.1, 0.8, 0, { rz: -0.25, flach: true });
      b.teil(zylinder(0.04, 0.06, 0.4, 5), M.rinde, 0.22, 0.75, 0, { rz: -1.0, flach: true });
      b.teil(ikosaeder(0.55, 1), laub[Math.floor(rnd() * laub.length)]!, -0.02, 1.4, 0, { flach: true });
      b.teil(ikosaeder(0.36, 1), laub[Math.floor(rnd() * laub.length)]!, 0.42, 1.05, 0.1, { flach: true });
      b.teil(ikosaeder(0.32, 1), laub[Math.floor(rnd() * laub.length)]!, -0.4, 1.15, -0.15, { flach: true });
      if (fr) for (let i = 0; i < 6; i++) b.teil(kugel(0.05, 6, 4), fr, Math.sin(i * 1.1) * 0.5, 1.0 + (i % 3) * 0.2, Math.cos(i * 1.1) * 0.5);
      b.teil(kugel(0.1, 5, 4), M.moos, 0.1, 0.03, 0.12, { sy: 0.4 });
    }, 0.9 + rnd() * 0.3);
  },
  // Zipfeltanne: die Spitze neigt sich wie eine Wichtelmütze
  tanne: (b, x, z, _ry, rnd) => {
    const winter = jahreszeit() === 'winter';
    b.mit(x, 0, z, rnd() * 6, () => {
      b.teil(zylinder(0.07, 0.1, 0.4, 6), M.rindeDunkel, 0, 0.2, 0);
      for (let i = 0; i < 4; i++) b.teil(kegel(0.5 - i * 0.11, 0.62, 7), winter && i > 1 ? '#eef3f6' : i % 2 ? '#2f8a5c' : '#277a52', i * 0.03, 0.62 + i * 0.36, 0, { flach: true, rz: -i * 0.06 });
      b.teil(kegel(0.1, 0.4, 5), winter ? '#eef3f6' : '#2f8a5c', 0.2, 2.0, 0, { flach: true, rz: -0.7 });
      b.teil(kugel(0.04, 5, 4), M.gold, 0.36, 2.12, 0, { metall: true });
    }, 0.85 + rnd() * 0.3);
  },
  // Beerenbusch
  busch: (b, x, z, _ry, rnd) => {
    const laub = laubM();
    const beere = rnd() < 0.5 ? M.rot : M.violett;
    for (let i = 0; i < 3; i++) {
      const px = x + (rnd() - 0.5) * 0.4;
      const pz = z + (rnd() - 0.5) * 0.4;
      const r = 0.2 + rnd() * 0.08;
      b.teil(ikosaeder(r, 1), laub[i % laub.length]!, px, 0.17, pz, { flach: true });
      for (let k = 0; k < 3; k++) b.teil(kugel(0.03, 5, 4), beere, px + Math.sin(k * 2.1 + i) * r * 0.8, 0.2 + k * 0.05, pz + Math.cos(k * 2.1 + i) * r * 0.8);
    }
  },
  // Beet mit Riesenblumen, manchmal flattert ein Schmetterling darüber
  blumen: (b, x, z, ry, rnd) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(zylinder(0.5, 0.54, 0.07, 10), M.rindeDunkel, 0, 0.035, 0);
      for (let i = 0; i < 10; i++) b.teil(kugel(0.07, 5, 4), i % 2 ? M.stein : M.steinDunkel, Math.sin((i / 10) * TAU) * 0.52, 0.05, Math.cos((i / 10) * TAU) * 0.52, { sy: 0.7 });
      const farben = [M.rosa, M.gold, M.violett, M.creme, M.rot];
      for (let i = 0; i < 6; i++) {
        const px = i ? Math.sin(i * 1.26) * 0.3 : 0;
        const pz = i ? Math.cos(i * 1.26) * 0.3 : 0;
        const h = i ? 0.3 + rnd() * 0.2 : 0.62;
        const f = farben[Math.floor(rnd() * farben.length)]!;
        b.teil(zylinder(0.014, 0.018, h, 4), M.moosDunkel, px, h / 2 + 0.05, pz, { keinSchatten: true });
        for (let k = 0; k < 5; k++) b.teil(kugel(i ? 0.05 : 0.075, 5, 4), f, px + Math.sin(k * 1.26) * (i ? 0.055 : 0.085), h + 0.06, pz + Math.cos(k * 1.26) * (i ? 0.055 : 0.085), { sy: 0.5 });
        b.teil(kugel(i ? 0.035 : 0.05, 5, 4), M.gold, px, h + 0.075, pz);
        b.teil(kugel(0.07, 5, 4), M.moos, px + 0.05, h * 0.4, pz, { sy: 0.25, rz: 0.5 });
      }
      if (rnd() < 0.45) falter(b, 0, 0.85, 0, 0.35, farben[Math.floor(rnd() * 3)]!);
    }),
  laterne: (b, x, z, ry) => laterne(b, x, 0, z, { h: 1.3, ry }),
  // Bank aus einem halben Baumstamm mit Herz in der Lehne
  bank: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(zylinder(0.17, 0.17, 0.95, 8), M.rinde, 0, 0.26, 0, { rz: Math.PI / 2, sy: 1, sx: 0.55, flach: true });
      b.teil(kasten(0.95, 0.03, 0.3, 0.01), M.holzHell, 0, 0.345, 0);
      for (const s of [-1, 1]) {
        b.teil(zylinder(0.1, 0.12, 0.22, 7), M.rindeDunkel, s * 0.32, 0.11, 0, { flach: true });
        b.teil(quader(0.05, 0.42, 0.05), M.rinde, s * 0.4, 0.55, -0.15, { rx: -0.12 });
      }
      b.teil(kasten(0.92, 0.26, 0.04, 0.02), M.holzHell, 0, 0.62, -0.17, { rx: -0.12 });
      for (const s of [-1, 1]) b.teil(kugel(0.04, 6, 4), M.rot, s * 0.03, 0.64, -0.145, { sz: 0.3 });
      b.teil(kegel(0.055, 0.07, 4), M.rot, 0, 0.6, -0.14, { rz: Math.PI, sz: 0.3 });
    }),
  // Wunschbrunnen mit Schindeldach, über dem Wasser funkelt es
  brunnen: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(zylinder(0.4, 0.45, 0.42, 10), M.stein, 0, 0.21, 0);
      for (let i = 0; i < 10; i++) b.teil(kasten(0.2, 0.09, 0.1, 0.03), i % 2 ? M.steinDunkel : M.stein, Math.sin((i / 10) * TAU) * 0.4, 0.43, Math.cos((i / 10) * TAU) * 0.4, { ry: (i / 10) * TAU });
      b.teil(zylinder(0.32, 0.32, 0.02, 10), M.wasser, 0, 0.38, 0, { glanz: true });
      for (const s of [-1, 1]) b.teil(quader(0.06, 1.0, 0.06), M.rinde, s * 0.38, 0.75, 0);
      b.teil(zylinder(0.035, 0.035, 0.82, 6), M.rindeDunkel, 0, 1.1, 0, { rz: Math.PI / 2 });
      b.teil(kasten(1.0, 0.05, 0.42, 0.015), M.rot, 0, 1.36, -0.14, { rx: -0.6, name: 'dach' });
      b.teil(kasten(1.0, 0.05, 0.42, 0.015), dunkler(M.rot, 0.08), 0, 1.36, 0.14, { rx: 0.6, name: 'dach2' });
      b.teil(zylinder(0.006, 0.006, 0.4, 3), M.creme, 0.06, 0.9, 0);
      b.teil(zylinder(0.07, 0.06, 0.12, 7), M.holzHell, 0.06, 0.66, 0);
      b.teil(kugel(0.1, 5, 4), M.moos, -0.3, 0.06, 0.34, { sy: 0.5 });
      pulsierend(b, 0, 0.55, 0, (u) => {
        for (const [sx, sy, sz] of [[0.1, 0, 0.05], [-0.1, 0.1, -0.06], [0, 0.2, 0.1]] as const) u.teil(ikosaeder(0.03, 0), M.licht, sx, sy, sz, { leuchten: M.glut, flach: true, keinSchatten: true });
      }, { von: 0.5, bis: 1.3, tempo: 2.6 });
    }),
  // bemooste Findlinge mit einem Kristall
  felsen: (b, x, z, _ry, rnd) =>
    b.mit(x, 0, z, rnd() * 6, () => {
      b.teil(ikosaeder(0.34, 0), M.stein, 0, 0.17, 0, { flach: true, sy: 0.75 });
      b.teil(ikosaeder(0.2, 0), M.steinDunkel, 0.3, 0.1, 0.14, { flach: true, sy: 0.8 });
      b.teil(ikosaeder(0.14, 0), M.stein, -0.26, 0.07, 0.18, { flach: true });
      b.teil(kugel(0.22, 6, 4), M.moos, -0.03, 0.34, -0.02, { sy: 0.3 });
      const f = rnd() < 0.5 ? M.tuerkis : M.violett;
      b.teil(kegel(0.06, 0.3, 5), f, 0.2, 0.3, -0.12, { leuchten: f, flach: true, rz: -0.3 });
      b.teil(kegel(0.04, 0.2, 5), f, 0.28, 0.24, -0.02, { leuchten: f, flach: true, rz: -0.7 });
    }, 1 + rnd() * 0.35),
  // Rosenhecke
  hecke: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      const laub = laubM();
      b.teil(kasten(FELD * 0.98, 0.5, 0.4, 0.16), laub[1]!, 0, 0.25, 0);
      b.teil(kasten(FELD * 0.72, 0.16, 0.32, 0.07), laub[0]!, 0, 0.53, 0);
      for (let i = 0; i < 7; i++) b.teil(kugel(0.045, 5, 4), i % 3 ? M.rosa : M.rot, -0.5 + i * 0.17, 0.2 + ((i * 5) % 4) * 0.1, (i % 2 ? 1 : -1) * 0.2);
    }),
  // Wichtelhütte mit Zipfeldach
  schuppen: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(zylinder(0.4, 0.44, 0.6, 9), M.putz, 0, 0.3, 0);
      for (let i = 0; i < 9; i++) b.teil(quader(0.04, 0.6, 0.03), M.rinde, Math.sin((i / 9) * TAU + 0.35) * 0.42, 0.3, Math.cos((i / 9) * TAU + 0.35) * 0.42, { ry: (i / 9) * TAU + 0.35 });
      rundtuer(b, 0, 0.42, 0, M.blau, { r: 0.19, y0: 0, rahmen: M.rindeDunkel, stufe: false });
      fenster(b, Math.sin(1.2) * 0.43, 0.36, Math.cos(1.2) * 0.43, 1.2, { rund: true, w: 0.14, rahmen: M.rinde });
      spitzdach(b, 0, 0.6, 0, 0.62, 1.0, M.rot, { neig: 0.5, ecken: 9 });
    }),
  zaun: (b, x, z, ry) => lattenzaun(b, x, 0, z, FELD, ry),
  // bemooste Feldsteinmauer mit Efeu
  mauer: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      for (let r = 0; r < 3; r++)
        for (let i = 0; i < 4; i++) b.teil(kasten(FELD / 4 + 0.02, 0.24, 0.32 - r * 0.03, 0.06), (i + r) % 2 ? M.stein : M.steinDunkel, -FELD / 2 + (i + 0.5) * (FELD / 4) + (r % 2 ? 0.06 : -0.04), 0.12 + r * 0.22, 0);
      b.teil(kasten(FELD * 0.7, 0.07, 0.3, 0.03), M.moos, -0.1, 0.72, 0);
      ranke(b, 0.4, 0.05, 0.16, 0.6, 0, M.creme);
    }),
  // Eulen-Briefkasten auf dem Pfahl
  briefkasten: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(zylinder(0.04, 0.055, 0.7, 6), M.rindeDunkel, 0, 0.35, 0, { rz: 0.04 });
      b.teil(zylinder(0.16, 0.1, 0.06, 8), M.rinde, 0, 0.72, 0);
      eule(b, 0, 0.74, 0, 0, 1.6, M.rinde, false);
      b.teil(quader(0.16, 0.025, 0.02), M.dunkel, 0, 0.87, 0.115);
      b.teil(kasten(0.1, 0.07, 0.012, 0.004), M.creme, 0.03, 0.89, 0.125, { rz: 0.3 });
    }),
  // Blumentopf in Teekannenform
  kuebel: (b, x, z, _ry, rnd) => {
    const f = [M.tuerkis, M.rosa, M.gold][Math.floor(rnd() * 3)]!;
    b.teil(kugel(0.2, 9, 7), f, x, 0.17, z, { sy: 0.85, glanz: true });
    b.teil(torus(0.09, 0.025), f, x - 0.22, 0.2, z, { glanz: true });
    b.teil(zylinder(0.025, 0.04, 0.2, 5), f, x + 0.22, 0.24, z, { rz: -0.8, glanz: true });
    b.teil(ikosaeder(0.16, 1), M.moosDunkel, x, 0.38, z, { flach: true });
    blumen(b, 0.36, [[x + 0.07, z + 0.05], [x - 0.08, z + 0.02], [x, z - 0.08]], [M.creme, M.rosa === f ? M.gold : M.rosa, M.violett]);
  },
  holzstapel: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      for (let r = 0; r < 3; r++)
        for (let i = 0; i < 4 - r; i++) {
          b.teil(zylinder(0.09, 0.09, 0.8, 7), r % 2 ? M.rinde : M.rindeDunkel, -0.27 + i * 0.18 + r * 0.09, 0.09 + r * 0.16, 0, { rx: Math.PI / 2 });
          b.teil(zylinder(0.07, 0.07, 0.81, 7), M.holzHell, -0.27 + i * 0.18 + r * 0.09, 0.09 + r * 0.16, 0, { rx: Math.PI / 2 });
        }
      b.teil(zylinder(0.17, 0.2, 0.26, 8), M.rinde, 0.45, 0.13, 0.3, { flach: true });
      b.teil(quader(0.03, 0.42, 0.03), M.holzHell, 0.45, 0.42, 0.3, { rz: 0.4 });
      b.teil(kasten(0.14, 0.09, 0.03, 0.005), M.eisen, 0.37, 0.6, 0.3, { rz: 0.4, metall: true });
      pilz(b, -0.42, 0, 0.42, 0.7, M.rot);
    }),
  wegweiser: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(zylinder(0.04, 0.06, 1.35, 6), M.rindeDunkel, 0, 0.67, 0, { rz: 0.05 });
      schild(b, 'SCHLOSS →', 0.2, 1.15, 0.02, 0, 0.62, 0.17, { grund: M.creme, schrift: M.dunkel, rahmen: M.rinde });
      schild(b, '← JAHRMARKT', -0.2, 0.9, 0.02, 0, 0.66, 0.17, { grund: M.putzRosa, schrift: M.dunkel, rahmen: M.rinde });
      schild(b, 'DRACHE →', 0.16, 0.66, 0.02, 0, 0.5, 0.15, { grund: M.gold, schrift: M.dunkel, rahmen: M.rinde });
      b.teil(kugel(0.06, 6, 5), M.blau, -0.02, 1.4, 0, { sx: 1.3 });
      b.teil(kegel(0.02, 0.05, 4), M.gold, 0.07, 1.41, 0, { rz: -Math.PI / 2 });
      pilz(b, 0.15, 0, 0.1, 0.6, M.rot);
    }),
  // Bienenkorb auf dem Stumpf, die Bienen schwirren
  bienenstock: (b, x, z) => {
    b.teil(zylinder(0.24, 0.27, 0.26, 8), M.rinde, x, 0.13, z, { flach: true });
    for (let i = 0; i < 5; i++) b.teil(zylinder(0.2 - i * 0.04, 0.22 - i * 0.04, 0.09, 10), i % 2 ? M.gold : dunkler(M.gold, 0.08), x, 0.3 + i * 0.085, z);
    b.teil(zylinder(0.035, 0.035, 0.02, 6), M.dunkel, x, 0.33, z + 0.215, { rx: Math.PI / 2 });
    gluehwuermchen(b, x, 0.6, z + 0.2, 0.3, 4, M.gold, M.orange);
  },
  // Froschteich mit Seerose – der Frosch trägt ein Krönchen
  teich: (b, x, z) => {
    b.teil(zylinder(0.56, 0.6, 0.06, 12), M.rindeDunkel, x, 0.03, z);
    b.teil(zylinder(0.49, 0.49, 0.02, 12), M.wasser, x, 0.065, z, { glanz: true });
    for (let i = 0; i < 9; i++) b.teil(kugel(0.08, 5, 4), i % 2 ? M.stein : M.steinDunkel, x + Math.sin((i / 9) * TAU) * 0.55, 0.06, z + Math.cos((i / 9) * TAU) * 0.55, { sy: 0.6 });
    b.teil(scheibe(0.14, 8), M.moos, x + 0.14, 0.08, z - 0.1, { keinSchatten: true });
    b.teil(kugel(0.07, 6, 5), M.moosDunkel, x + 0.14, 0.12, z - 0.1, { sy: 0.7, sx: 1.2 });
    for (const s of [-1, 1]) b.teil(kugel(0.022, 5, 4), M.creme, x + 0.18, 0.17, z - 0.1 + s * 0.03);
    b.teil(zylinder(0.035, 0.028, 0.03, 5), M.gold, x + 0.13, 0.185, z - 0.1, { metall: true });
    b.teil(scheibe(0.09, 8), M.moos, x - 0.2, 0.08, z + 0.12, { keinSchatten: true });
    b.teil(kugel(0.04, 5, 4), M.rosa, x - 0.2, 0.1, z + 0.12, { sy: 0.7 });
    for (let i = 0; i < 3; i++) {
      b.teil(zylinder(0.012, 0.014, 0.45, 4), M.moosDunkel, x - 0.42 + i * 0.05, 0.25, z + 0.26, { keinSchatten: true });
      b.teil(zylinder(0.025, 0.025, 0.12, 5), M.rinde, x - 0.42 + i * 0.05, 0.5, z + 0.26);
    }
  },
  // Pilzgruppe, einer davon leuchtet
  pilze: (b, x, z, _ry, rnd) => {
    for (let i = 0; i < 5; i++) pilz(b, x + (rnd() - 0.5) * 0.7, 0, z + (rnd() - 0.5) * 0.7, 0.7 + rnd() * 0.9, i === 0 ? M.tuerkis : i % 2 ? M.rot : M.orange, { leuchten: i === 0, punkte: i !== 0 });
    b.teil(kugel(0.14, 5, 4), M.moos, x, 0.02, z, { sy: 0.35 });
  },
  // Strohgarben mit Kürbissen
  heuballen: (b, x, z, _ry, rnd) => {
    for (const [dx, dz, s] of [[0, 0, 1], [0.38, 0.22, 0.75]] as const) {
      b.teil(kegel(0.3 * s, 0.75 * s, 8), M.gold, x + dx, 0.37 * s, z + dz, { flach: true });
      b.teil(kegel(0.2 * s, 0.3 * s, 8), dunkler(M.gold, 0.06), x + dx, 0.86 * s, z + dz, { flach: true, rz: Math.PI });
      b.teil(torus(0.14 * s, 0.02), M.rinde, x + dx, 0.68 * s, z + dz, { rx: Math.PI / 2 });
    }
    b.teil(kugel(0.16, 8, 6), M.orange, x - 0.35, 0.12, z + 0.25 + rnd() * 0.1, { sy: 0.78 });
    b.teil(zylinder(0.02, 0.03, 0.07, 5), M.moosDunkel, x - 0.35, 0.26, z + 0.28);
  },
};

// ---- Figuren --------------------------------------------------------------------------------------------

const HAUT = '#f5c9a0';

/** Bürgermeister = Zauberer: Sternenhut mit krummer Spitze, langer weißer Bart, Robe mit Goldsaum, Stab mit Leuchtkristall */
const zauberer = (): Kostuem => ({
  hemd: M.violett,
  hose: dunkler(M.violett, 0.12),
  schuhe: M.dunkel,
  augen: M.dunkel,
  ohneGegenstand: true,
  groesse: 1.08,
  extras: ({ koerper, arme, kopf }, teil) => {
    // Robe: Glockenrock mit Goldsaum, Gürtel mit Schnalle, Sterne
    teil(koerper, zylinder(0.17, 0.26, 0.36, 10), M.violett, 0, 0.27, 0);
    teil(koerper, zylinder(0.262, 0.266, 0.04, 10), M.gold, 0, 0.1, 0);
    teil(koerper, kasten(0.335, 0.05, 0.235, 0.02), M.dunkel, 0, 0.44, 0);
    teil(koerper, kasten(0.07, 0.07, 0.02, 0.01), M.gold, 0, 0.44, 0.12, { metall: true });
    for (const [sx, sy] of [[-0.09, 0.62], [0.08, 0.54], [-0.05, 0.3], [0.1, 0.22]] as const) teil(koerper, ikosaeder(0.022, 0), M.gold, sx, sy, sy > 0.5 ? 0.115 : 0.215);
    // Umhang mit Kragen und Spange
    teil(koerper, kasten(0.42, 0.64, 0.04, 0.02), M.blau, 0, 0.42, -0.15, { rx: 0.12 });
    teil(koerper, kasten(0.4, 0.07, 0.28, 0.03), M.blau, 0, 0.74, 0);
    teil(koerper, kugel(0.03, 6, 5), M.gold, 0, 0.73, 0.135, { metall: true });
    for (const a of arme) teil(a, zylinder(0.055, 0.09, 0.14, 7), M.violett, 0, -0.21, 0);
    // Hut
    teil(kopf, zylinder(0.3, 0.31, 0.025, 14), M.blau, 0, 0.1, -0.01, { rx: -0.1 });
    teil(kopf, kegel(0.19, 0.36, 10), M.blau, 0, 0.28, -0.02);
    teil(kopf, kegel(0.085, 0.26, 7), M.blau, -0.08, 0.5, -0.03, { rz: 0.75 });
    teil(kopf, kugel(0.03, 6, 5), M.gold, -0.18, 0.59, -0.03, { metall: true });
    teil(kopf, zylinder(0.185, 0.195, 0.05, 10), M.gold, 0, 0.135, -0.015);
    teil(kopf, ikosaeder(0.035, 0), M.licht, 0.07, 0.3, 0.12, { leuchten: M.glut });
    teil(kopf, ikosaeder(0.024, 0), M.licht, -0.09, 0.22, 0.14, { leuchten: M.glut });
    // Bart, Schnurrbart, buschige Brauen, Haare, Nase
    teil(kopf, kegel(0.13, 0.4, 7), M.creme, 0, -0.26, 0.09, { rx: Math.PI - 0.12 });
    teil(kopf, kasten(0.24, 0.1, 0.08, 0.04), M.creme, 0, -0.09, 0.12);
    for (const s of [-1, 1]) {
      teil(kopf, kasten(0.11, 0.035, 0.03, 0.012), M.creme, s * 0.065, -0.045, 0.165, { rz: s * 0.35 });
      teil(kopf, kasten(0.07, 0.025, 0.025, 0.01), M.creme, s * 0.06, 0.085, 0.15, { rz: -s * 0.3 });
      teil(kopf, kugel(0.075, 6, 5), M.creme, s * 0.15, -0.05, -0.04);
    }
    teil(kopf, kugel(0.032, 6, 5), '#eeb48c', 0, 0, 0.172);
    // Stab mit Kristall
    const hand = arme[1]!;
    teil(hand, zylinder(0.016, 0.022, 0.98, 6), M.rinde, 0.02, -0.08, 0.09);
    teil(hand, torus(0.05, 0.014), M.rinde, 0.02, 0.43, 0.09);
    teil(hand, ikosaeder(0.06, 0), M.tuerkis, 0.02, 0.44, 0.09, { leuchten: M.tuerkis });
  },
});

/** Agenten = Wichtel: blaue Zipfelmütze (api) oder rote (Abo); Helfer tragen Rucksack und Glühwürmchen-Laterne */
const wichtel = (o: { motor: string; helfer: boolean; gebaeude: string }): Kostuem => {
  const farbe = o.motor === 'api' ? M.blau : M.rot;
  const g = o.gebaeude;
  return {
    hemd: farbe,
    hose: M.rindeDunkel,
    schuhe: M.rinde,
    augen: M.dunkel,
    groesse: 0.9,
    extras: ({ koerper, arme, kopf, beine }, teil) => {
      // Zipfelmütze mit Fellrand und Glöckchen
      teil(kopf, zylinder(0.178, 0.185, 0.06, 12), M.creme, 0, 0.09, 0);
      teil(kopf, kegel(0.175, 0.3, 10), farbe, 0, 0.26, 0);
      teil(kopf, kegel(0.08, 0.26, 7), farbe, 0.08, 0.44, -0.03, { rz: -0.85 });
      teil(kopf, kugel(0.035, 6, 5), M.gold, 0.19, 0.51, -0.03, { metall: true });
      // spitze Ohren, rote Wangen, Knollennase, Bart
      for (const s of [-1, 1]) {
        teil(kopf, kegel(0.032, 0.1, 4), HAUT, s * 0.19, 0.02, 0, { rz: -s * 1.15 });
        teil(kopf, kugel(0.026, 6, 4), M.rosa, s * 0.1, -0.035, 0.135);
      }
      teil(kopf, kugel(0.036, 6, 5), '#eeb48c', 0, -0.005, 0.17);
      teil(kopf, kugel(0.105, 8, 6), M.creme, 0, -0.125, 0.07);
      teil(kopf, kegel(0.06, 0.12, 6), M.creme, 0, -0.24, 0.09, { rx: Math.PI });
      // Kragen, Gürtel, Knöpfe, Schnabelschuhe
      teil(koerper, kasten(0.36, 0.05, 0.26, 0.02), M.creme, 0, 0.72, 0);
      teil(koerper, kasten(0.335, 0.05, 0.235, 0.02), M.dunkel, 0, 0.43, 0);
      teil(koerper, kasten(0.07, 0.07, 0.02, 0.01), M.gold, 0, 0.43, 0.12, { metall: true });
      for (const yy of [0.54, 0.63]) teil(koerper, kugel(0.018, 5, 4), M.gold, 0, yy, 0.115, { metall: true });
      for (const bein of beine) teil(bein, kegel(0.035, 0.1, 5), M.rinde, 0, -0.3, 0.13, { rx: 0.9 });
      // je Gebäude: Brille, Posttasche, Schürze, Geldbeutel
      if (g === 'Uni' || g === 'Bibliothek') for (const s of [-1, 1]) teil(kopf, torus(0.04, 0.008), M.gold, s * 0.06, 0.03, 0.165, { metall: true });
      if (g === 'Post') {
        teil(koerper, kasten(0.05, 0.36, 0.25, 0.01), M.rinde, 0, 0.57, 0, { rz: 0.75 });
        teil(koerper, kasten(0.08, 0.16, 0.2, 0.03), M.holzHell, -0.19, 0.4, 0.02);
      }
      if (g === 'Codehaus' || g === 'Atelier') teil(koerper, kasten(0.24, 0.26, 0.02, 0.01), M.holzHell, 0, 0.5, 0.115);
      if (g === 'Bank' || g === 'Boerse') teil(koerper, kugel(0.05, 6, 5), M.gold, 0.14, 0.39, 0.1, { metall: true });
      if (o.helfer) {
        // Rucksack mit Bettrolle, Laterne in der linken Hand
        teil(koerper, kasten(0.26, 0.28, 0.12, 0.04), M.rinde, 0, 0.56, -0.17);
        teil(koerper, kasten(0.2, 0.1, 0.04, 0.02), M.holzHell, 0, 0.5, -0.24);
        teil(koerper, zylinder(0.055, 0.055, 0.32, 7), M.moos, 0, 0.74, -0.17, { rz: Math.PI / 2 });
        const links = arme[0]!;
        teil(links, zylinder(0.008, 0.008, 0.12, 4), M.eisen, -0.02, -0.38, 0.06);
        teil(links, zylinder(0.045, 0.045, 0.025, 6), M.eisen, -0.02, -0.44, 0.06);
        teil(links, kugel(0.065, 8, 6), M.licht, -0.02, -0.52, 0.06, { leuchten: M.glut });
      }
    },
  };
};

/** Bewohner: Fee, Zwerg, Hexe, Kind im roten Umhang, Bäcker, Froschprinz Quakbert, Spielmann, Gärtnerin */
const bewohner = (i: number, rnd: () => number): Kostuem => {
  switch (i % 8) {
    case 0: // Fee
      return {
        hemd: M.rosa, hose: M.creme, schuhe: M.rosa, groesse: 0.84,
        extras: ({ koerper, arme, kopf }, teil) => {
          teil(koerper, zylinder(0.15, 0.27, 0.2, 10), M.rosa, 0, 0.36, 0);
          teil(koerper, zylinder(0.27, 0.28, 0.03, 10), M.creme, 0, 0.26, 0);
          for (const s of [-1, 1]) {
            teil(koerper, kasten(0.22, 0.4, 0.012, 0.006), M.licht, s * 0.15, 0.72, -0.15, { ry: -s * 0.5, rz: -s * 0.35, transparent: 0.7, leuchten: M.licht });
            teil(koerper, kasten(0.16, 0.24, 0.012, 0.006), M.licht, s * 0.13, 0.48, -0.15, { ry: -s * 0.5, rz: s * 0.5, transparent: 0.7, leuchten: M.licht });
          }
          teil(kopf, halbkugel(0.183, 12), M.gold, 0, -0.005, -0.01);
          teil(kopf, kasten(0.3, 0.26, 0.1, 0.05), M.gold, 0, -0.08, -0.12);
          teil(kopf, torus(0.15, 0.02), M.moos, 0, 0.1, 0, { rx: Math.PI / 2 });
          for (let k = 0; k < 5; k++) teil(kopf, kugel(0.03, 5, 4), k % 2 ? M.rosa : M.creme, Math.sin(k * 1.26) * 0.15, 0.115, Math.cos(k * 1.26) * 0.15);
          teil(arme[1]!, zylinder(0.008, 0.008, 0.34, 4), M.gold, 0.02, -0.2, 0.1, { rx: 0.5 });
          teil(arme[1]!, ikosaeder(0.045, 0), M.licht, 0.02, -0.05, 0.19, { leuchten: M.glut });
        },
      };
    case 1: // Zwerg
      return {
        hemd: M.moosDunkel, hose: M.rinde, schuhe: M.dunkel, groesse: 0.74,
        extras: ({ koerper, arme, kopf }, teil) => {
          teil(kopf, kegel(0.18, 0.34, 10), M.rot, 0, 0.26, 0);
          teil(kopf, zylinder(0.182, 0.186, 0.05, 12), M.rot, 0, 0.09, 0);
          teil(kopf, kugel(0.13, 8, 6), M.orange, 0, -0.13, 0.07);
          teil(kopf, kegel(0.12, 0.34, 7), M.orange, 0, -0.3, 0.09, { rx: Math.PI - 0.1 });
          teil(kopf, kugel(0.04, 6, 5), '#eeb48c', 0, -0.005, 0.17);
          for (const s of [-1, 1]) teil(kopf, kasten(0.08, 0.03, 0.03, 0.01), M.orange, s * 0.06, 0.08, 0.15, { rz: -s * 0.3 });
          teil(koerper, kasten(0.34, 0.07, 0.24, 0.02), M.dunkel, 0, 0.43, 0);
          teil(koerper, kasten(0.09, 0.09, 0.02, 0.01), M.gold, 0, 0.43, 0.125, { metall: true });
          teil(arme[1]!, zylinder(0.014, 0.014, 0.5, 5), M.holzHell, 0.02, -0.15, 0.08);
          teil(arme[1]!, kasten(0.3, 0.04, 0.04, 0.015), M.eisen, 0.02, 0.09, 0.08, { metall: true });
        },
      };
    case 2: // Hexe
      return {
        hemd: dunkler(M.violett, 0.2), hose: M.dunkel, schuhe: M.dunkel, haut: '#b9dba0', augen: M.dunkel, groesse: 0.98,
        extras: ({ koerper, arme, kopf }, teil) => {
          teil(koerper, zylinder(0.17, 0.27, 0.38, 9), dunkler(M.violett, 0.2), 0, 0.26, 0);
          teil(koerper, kasten(0.335, 0.045, 0.235, 0.02), M.orange, 0, 0.44, 0);
          teil(kopf, zylinder(0.32, 0.33, 0.025, 12), M.dunkel, 0, 0.1, -0.01, { rx: -0.1 });
          teil(kopf, kegel(0.18, 0.36, 9), M.dunkel, 0, 0.28, -0.02);
          teil(kopf, kegel(0.08, 0.24, 6), M.dunkel, 0.08, 0.49, -0.03, { rz: -0.8 });
          teil(kopf, zylinder(0.178, 0.186, 0.05, 9), M.violett, 0, 0.135, -0.015);
          teil(kopf, kasten(0.06, 0.06, 0.02, 0.008), M.gold, 0, 0.135, 0.17, { metall: true });
          teil(kopf, kegel(0.03, 0.14, 5), '#b9dba0', 0, -0.01, 0.21, { rx: Math.PI / 2 + 0.25 });
          teil(kopf, kugel(0.012, 4, 3), M.moosDunkel, 0.02, 0, 0.26);
          for (const s of [-1, 1]) teil(kopf, kasten(0.06, 0.3, 0.07, 0.025), M.orange, s * 0.16, -0.1, -0.03, { rz: s * 0.12 });
          teil(arme[1]!, zylinder(0.014, 0.014, 0.9, 5), M.holzHell, 0.02, -0.12, 0.09);
          teil(arme[1]!, kegel(0.07, 0.24, 6), M.gold, 0.02, -0.66, 0.09, { rx: Math.PI });
        },
      };
    case 3: // Kind im roten Umhang mit Körbchen
      return {
        hemd: M.creme, hose: M.blau, schuhe: M.rinde, groesse: 0.68,
        extras: ({ koerper, arme, kopf }, teil) => {
          teil(koerper, zylinder(0.16, 0.25, 0.2, 9), M.blau, 0, 0.36, 0);
          teil(koerper, kasten(0.22, 0.2, 0.02, 0.01), M.creme, 0, 0.42, 0.125);
          teil(koerper, kasten(0.42, 0.56, 0.05, 0.03), M.rot, 0, 0.45, -0.15, { rx: 0.14 });
          teil(koerper, kasten(0.4, 0.08, 0.28, 0.03), M.rot, 0, 0.74, 0);
          teil(koerper, kugel(0.025, 5, 4), M.gold, 0, 0.74, 0.14, { metall: true });
          teil(kopf, halbkugel(0.2, 12), M.rot, 0, -0.01, -0.02);
          teil(kopf, kasten(0.36, 0.3, 0.14, 0.06), M.rot, 0, -0.07, -0.11);
          teil(kopf, kegel(0.06, 0.14, 5), M.rot, 0, 0.2, -0.1, { rx: -0.8 });
          for (const s of [-1, 1]) {
            teil(kopf, kugel(0.045, 6, 5), M.gold, s * 0.12, -0.14, 0.09);
            teil(kopf, kugel(0.024, 6, 4), M.rosa, s * 0.1, -0.035, 0.135);
          }
          teil(arme[1]!, kasten(0.17, 0.1, 0.13, 0.03), M.holzHell, 0.02, -0.42, 0.06);
          teil(arme[1]!, torus(0.07, 0.012), M.holzHell, 0.02, -0.36, 0.06, { ry: Math.PI / 2 });
          teil(arme[1]!, kasten(0.15, 0.03, 0.11, 0.01), M.creme, 0.02, -0.365, 0.06);
        },
      };
    case 4: // Bäcker
      return {
        hemd: M.creme, hose: M.stein, schuhe: M.dunkel, groesse: 1.02,
        extras: ({ koerper, arme, kopf }, teil) => {
          teil(kopf, zylinder(0.15, 0.16, 0.12, 10), M.creme, 0, 0.16, 0);
          teil(kopf, kugel(0.17, 9, 7), M.creme, 0, 0.3, 0);
          for (const s of [-1, 1]) {
            teil(kopf, kasten(0.09, 0.035, 0.03, 0.012), M.rinde, s * 0.05, -0.04, 0.165, { rz: s * 0.25 });
            teil(kopf, kugel(0.026, 6, 4), M.rosa, s * 0.1, -0.03, 0.135);
          }
          teil(koerper, kasten(0.26, 0.42, 0.02, 0.01), M.putz, 0, 0.44, 0.118);
          teil(koerper, kasten(0.34, 0.035, 0.24, 0.015), M.putz, 0, 0.5, 0);
          teil(koerper, kasten(0.1, 0.05, 0.03, 0.01), M.rot, 0, 0.73, 0.11);
          for (const [bx, rz] of [[0, 0.5], [0.035, 0.75]] as const) teil(arme[1]!, zylinder(0.03, 0.03, 0.4, 6), M.holzHell, 0.03 + bx, -0.22, 0.1, { rz, rx: 0.3 });
        },
      };
    case 5: // Froschprinz Quakbert
      return {
        hemd: M.tuerkis, hose: M.creme, schuhe: M.moosDunkel, haut: M.moos, augen: M.moos, ohneMund: true, groesse: 0.8,
        extras: ({ koerper, kopf }, teil) => {
          for (const s of [-1, 1]) {
            teil(kopf, kugel(0.065, 8, 6), M.moos, s * 0.085, 0.14, 0.06);
            teil(kopf, kugel(0.045, 8, 6), M.creme, s * 0.085, 0.15, 0.1);
            teil(kopf, kugel(0.02, 6, 5), M.dunkel, s * 0.085, 0.155, 0.14);
            teil(kopf, kugel(0.03, 6, 4), M.rosa, s * 0.12, -0.05, 0.12);
          }
          teil(kopf, kasten(0.2, 0.018, 0.02, 0.008), M.moosDunkel, 0, -0.05, 0.16);
          teil(kopf, kugel(0.1, 8, 6), '#c9e6a0', 0, -0.13, 0.06);
          teil(kopf, zylinder(0.07, 0.055, 0.05, 6), M.gold, 0, 0.2, -0.02, { metall: true });
          for (let k = 0; k < 5; k++) teil(kopf, kegel(0.018, 0.05, 4), M.gold, Math.sin(k * 1.26) * 0.06, 0.245, -0.02 + Math.cos(k * 1.26) * 0.06, { metall: true });
          teil(koerper, kasten(0.4, 0.58, 0.04, 0.02), M.rot, 0, 0.44, -0.15, { rx: 0.12 });
          teil(koerper, kasten(0.4, 0.07, 0.28, 0.03), M.creme, 0, 0.74, 0);
          for (const yy of [0.5, 0.58, 0.66]) teil(koerper, kugel(0.018, 5, 4), M.gold, 0, yy, 0.115, { metall: true });
          teil(koerper, kasten(0.335, 0.04, 0.235, 0.02), M.gold, 0, 0.42, 0);
        },
      };
    case 6: // Spielmann mit Laute
      return {
        hemd: M.tuerkis, hose: M.orange, schuhe: M.rinde, groesse: 1.0,
        extras: ({ koerper, arme, kopf, beine }, teil) => {
          teil(kopf, zylinder(0.2, 0.19, 0.06, 10), M.moosDunkel, 0.02, 0.13, 0, { rz: -0.15 });
          teil(kopf, kegel(0.03, 0.3, 5), M.rot, -0.12, 0.26, -0.06, { rz: 0.5, rx: -0.4 });
          teil(kopf, kasten(0.3, 0.16, 0.12, 0.05), M.rinde, 0, -0.02, -0.11);
          teil(koerper, kasten(0.165, 0.37, 0.225, 0.04), M.orange, -0.08, 0.55, 0);
          teil(koerper, kasten(0.37, 0.06, 0.27, 0.02), M.gold, 0, 0.72, 0);
          teil(beine[0]!, kasten(0.115, 0.3, 0.125, 0.04), M.tuerkis, 0, -0.16, 0);
          teil(arme[1]!, kugel(0.09, 8, 6), M.holzHell, 0.0, -0.36, 0.1);
          teil(arme[1]!, kasten(0.04, 0.3, 0.03, 0.01), M.rinde, -0.08, -0.2, 0.1, { rz: 0.55 });
          teil(arme[1]!, zylinder(0.03, 0.03, 0.012, 8), M.dunkel, 0, -0.36, 0.185, { rx: Math.PI / 2 });
        },
      };
    default: { // Gärtnerin
      const kleid = rnd() < 0.5 ? M.moos : M.violett;
      return {
        hemd: kleid, hose: M.creme, schuhe: M.rinde, groesse: 0.95,
        extras: ({ koerper, arme, kopf }, teil) => {
          teil(koerper, zylinder(0.17, 0.27, 0.34, 9), kleid, 0, 0.28, 0);
          teil(koerper, kasten(0.22, 0.4, 0.02, 0.01), M.creme, 0, 0.38, 0.19, { rx: -0.2 });
          teil(kopf, zylinder(0.34, 0.35, 0.02, 12), M.gold, 0, 0.11, 0, { rx: -0.06 });
          teil(kopf, zylinder(0.15, 0.18, 0.12, 10), M.gold, 0, 0.17, 0);
          teil(kopf, zylinder(0.182, 0.184, 0.035, 10), M.rot, 0, 0.13, 0);
          teil(kopf, kugel(0.035, 5, 4), M.rosa, 0.12, 0.15, 0.13);
          teil(kopf, kasten(0.3, 0.2, 0.12, 0.05), M.rinde, 0, -0.04, -0.11);
          teil(kopf, zylinder(0.035, 0.025, 0.3, 6), M.rinde, 0.1, -0.22, -0.12, { rz: 0.15 });
          teil(arme[1]!, zylinder(0.07, 0.06, 0.13, 8), M.stein, 0.02, -0.42, 0.06, { metall: true });
          teil(arme[1]!, zylinder(0.012, 0.018, 0.2, 5), M.stein, 0.02, -0.38, 0.18, { rx: 1.0, metall: true });
        },
      };
    }
  }
};

// ---- Fahrzeuge ------------------------------------------------------------------------------------------

/** Schatten für alles, was schwebt (bleibt am Boden, während das Gefährt wippt) */
function schwebeSchatten(obj: THREE.Group, lang = 0.5) {
  const sb = new Bausatz();
  sb.teil(scheibe(0.24, 10), '#000000', 0, 0.06, 0, { transparent: 0.18, sx: lang / 0.24, keinSchatten: true });
  obj.add(sb.fertig());
}
/** kleiner Wichtel-Kutscher (sitzt): Mützenfarbe = Wagenfarbe */
function kutscher(b: Bausatz, x: number, y: number, z: number, farbe: string) {
  b.teil(kasten(0.12, 0.16, 0.14, 0.04), M.moosDunkel, x, y + 0.08, z);
  b.teil(kugel(0.065, 8, 6), HAUT, x, y + 0.22, z);
  b.teil(kugel(0.04, 6, 4), M.creme, x + 0.03, y + 0.18, z);
  b.teil(kegel(0.07, 0.16, 7), farbe, x, y + 0.34, z);
  b.teil(kegel(0.03, 0.09, 5), farbe, x - 0.04, y + 0.43, z, { rz: 0.8 });
}
/** Kürbiskutsche mit weißem Pony, goldene Räder drehen sich */
function kuerbiskutsche(farbe: string, i: number) {
  return fahrzeugAus(
    (b) => {
      tier(b, 0.36, 0, 'pferd', i % 2 ? M.creme : '#d9c7a8', { s: 0.6, maehne: farbe, sattel: farbe });
      for (const s of [-1, 1]) b.teil(quader(0.4, 0.02, 0.02), M.gold, 0.1, 0.2, s * 0.09, { metall: true });
      b.teil(kugel(0.24, 10, 8), M.orange, -0.3, 0.38, 0, { sy: 0.85 });
      for (let k = 0; k < 4; k++) b.teil(torus(0.235, 0.022), dunkler(M.orange, 0.07), -0.3, 0.38, 0, { ry: (k * Math.PI) / 4, sy: 0.85 });
      for (const s of [-1, 1]) {
        b.teil(zylinder(0.085, 0.085, 0.02, 10), M.licht, -0.3, 0.42, s * 0.225, { rx: Math.PI / 2, leuchten: M.glut });
        b.teil(torus(0.085, 0.014), M.gold, -0.3, 0.42, s * 0.235, { metall: true });
      }
      b.teil(zylinder(0.03, 0.05, 0.1, 6), M.moosDunkel, -0.3, 0.62, 0, { rz: 0.3 });
      b.teil(torus(0.05, 0.012), M.moosDunkel, -0.24, 0.69, 0);
      b.teil(kugel(0.14, 6, 4), M.moos, -0.36, 0.59, 0.06, { sy: 0.12 });
      b.teil(kasten(0.16, 0.05, 0.2, 0.02), M.gold, -0.03, 0.33, 0, { metall: true });
      kutscher(b, -0.03, 0.35, 0, farbe);
      for (const x of [-0.46, -0.14]) drehend(b, x, 0.13, 0, (u) => { for (const s of [-1, 1]) rad(u, 0, 0, s * 0.2, 0.13, M.gold, { speichen: 3 }); }, { tempo: -7 });
    },
    { tick: (obj, t) => (obj.position.y = Math.abs(Math.sin(t * 8 + i)) * 0.015) },
  );
}
/** Schneckenwagen: eine Riesenschnecke trägt ein Häuschen-Gepäck, die Fühler wackeln, der Leib streckt sich */
function schneckenwagen(farbe: string, i: number) {
  return fahrzeugAus(
    (b) => {
      b.teil(kasten(0.95, 0.12, 0.3, 0.06), M.putz, 0, 0.07, 0);
      b.teil(kasten(0.22, 0.3, 0.2, 0.08), M.putz, 0.42, 0.2, 0, { rz: -0.35 });
      b.teil(kugel(0.11, 8, 6), M.putz, 0.5, 0.36, 0);
      for (const s of [-1, 1]) b.teil(kugel(0.016, 5, 4), M.rosa, 0.58, 0.33, s * 0.06);
      pendelnd(b, 0.52, 0.42, 0, (u) => {
        for (const s of [-1, 1]) {
          u.teil(zylinder(0.012, 0.016, 0.2, 4), M.putz, 0.03, 0.1, s * 0.05, { rz: -0.3 });
          u.teil(kugel(0.03, 6, 5), M.dunkel, 0.06, 0.2, s * 0.05);
        }
      }, { achse: 'x', winkel: 0.3, tempo: 2.6 });
      // Schneckenhaus als Spirale
      b.teil(kugel(0.3, 10, 8), farbe, -0.08, 0.38, 0, { sz: 0.75 });
      for (const [r, x, y] of [[0.3, -0.08, 0.38], [0.2, -0.05, 0.4], [0.1, -0.03, 0.41]] as const) for (const s of [-1, 1]) b.teil(torus(r * 0.8, 0.028), dunkler(farbe, 0.1), x, y, s * (0.19 + (0.3 - r) * 0.25));
      // Gepäck und Kutscher obenauf
      b.teil(kasten(0.2, 0.05, 0.22, 0.02), M.rinde, -0.1, 0.68, 0);
      kutscher(b, -0.06, 0.7, 0, farbe);
      b.teil(kasten(0.12, 0.1, 0.14, 0.03), M.holzHell, -0.36, 0.5, 0, { rz: 0.5 });
      b.teil(zylinder(0.01, 0.012, 0.36, 4), M.rindeDunkel, 0.1, 0.84, 0.08, { rz: -0.5 });
      b.teil(kugel(0.04, 6, 5), M.licht, 0.22, 0.95, 0.08, { leuchten: M.glut });
    },
    {
      tick: (obj, t) => {
        const k = Math.sin(t * 3 + i);
        obj.scale.set(0.85 * (1 + k * 0.05), 0.85 * (1 - k * 0.03), 0.85);
      },
    },
  );
}
/** Fliegender Teppich: schwebt und wellt sich, vorn eine Laterne */
function teppich(farbe: string, i: number) {
  const f = fahrzeugAus(
    (b) => {
      b.teil(kasten(0.95, 0.03, 0.44, 0.012), farbe, 0, 0, 0);
      b.teil(kasten(0.8, 0.034, 0.3, 0.012), M.creme, 0, 0, 0);
      b.teil(kasten(0.68, 0.038, 0.2, 0.012), farbe, 0, 0, 0);
      for (const sx of [-1, 1]) {
        b.teil(kasten(0.05, 0.034, 0.44, 0.01), M.gold, sx * 0.45, 0, 0);
        for (let k = 0; k < 6; k++) b.teil(zylinder(0.008, 0.008, 0.07, 3), M.gold, sx * 0.5, -0.02, -0.19 + k * 0.076, { rz: sx * 0.9 });
      }
      b.teil(ikosaeder(0.05, 0), M.gold, 0.25, 0.03, 0, { sy: 0.2, flach: true });
      // Zauberlehrling im Schneidersitz
      b.teil(kasten(0.2, 0.07, 0.2, 0.03), M.violett, -0.08, 0.05, 0);
      b.teil(kasten(0.14, 0.18, 0.15, 0.04), M.violett, -0.1, 0.17, 0);
      b.teil(kugel(0.07, 8, 6), HAUT, -0.1, 0.33, 0);
      b.teil(zylinder(0.11, 0.11, 0.012, 9), M.blau, -0.1, 0.375, 0);
      b.teil(kegel(0.07, 0.17, 7), M.blau, -0.1, 0.46, 0);
      b.teil(zylinder(0.01, 0.012, 0.3, 4), M.rindeDunkel, 0.32, 0.15, 0.12);
      b.teil(kugel(0.045, 6, 5), M.licht, 0.32, 0.32, 0.12, { leuchten: M.glut });
    },
    {
      tick: (obj, t) => {
        obj.position.y = 0.42 + Math.sin(t * 1.7 + i) * 0.06;
        obj.rotation.z = Math.sin(t * 2.3 + i) * 0.07;
        obj.rotation.x = Math.sin(t * 1.3 + i * 2) * 0.06;
      },
    },
  );
  (f.obj.children[0] as THREE.Group).position.y = 0.42;
  schwebeSchatten(f.obj, 0.45);
  return f;
}
/** Hexenbesen: fliegt höher, Funken stieben aus dem Reisig */
function besen(farbe: string, i: number) {
  const f = fahrzeugAus(
    (b) => {
      b.teil(zylinder(0.016, 0.02, 0.85, 6), M.holzHell, 0.1, 0, 0, { rz: Math.PI / 2 });
      b.teil(kegel(0.11, 0.36, 7), M.gold, -0.46, 0, 0, { rz: -Math.PI / 2 });
      b.teil(zylinder(0.05, 0.05, 0.04, 7), M.rinde, -0.3, 0, 0, { rz: Math.PI / 2 });
      // Hexe
      b.teil(kasten(0.16, 0.2, 0.16, 0.05), farbe, 0, 0.14, 0);
      b.teil(kasten(0.3, 0.2, 0.03, 0.01), farbe, -0.14, 0.14, 0, { ry: Math.PI / 2, rz: 0, rx: 0 });
      for (const s of [-1, 1]) b.teil(quader(0.2, 0.05, 0.05), M.dunkel, 0.08, 0.03, s * 0.07, { rz: -0.3 });
      b.teil(kugel(0.075, 8, 6), '#b9dba0', 0.02, 0.31, 0);
      b.teil(kegel(0.022, 0.08, 4), '#b9dba0', 0.11, 0.3, 0, { rz: -Math.PI / 2 });
      b.teil(zylinder(0.14, 0.14, 0.012, 9), M.dunkel, 0.02, 0.36, 0);
      b.teil(kegel(0.075, 0.2, 7), M.dunkel, 0.02, 0.46, 0);
      b.teil(kegel(0.035, 0.1, 5), M.dunkel, -0.03, 0.57, 0, { rz: 0.9 });
      b.teil(kasten(0.2, 0.1, 0.03, 0.01), M.orange, -0.06, 0.26, 0, { ry: Math.PI / 2 });
      kleintier(b, 0.3, 0, 'katze', M.dunkel, { y0: 0.01, s: 0.5, zweit: M.eisen });
      pulsierend(b, -0.7, 0, 0, (u) => {
        for (const [sx, sy, sz] of [[0, 0, 0], [-0.12, 0.05, 0.05], [-0.22, -0.03, -0.04], [-0.32, 0.03, 0.02]] as const) u.teil(ikosaeder(0.028, 0), M.licht, sx, sy, sz, { leuchten: M.glut, flach: true, keinSchatten: true });
      }, { von: 0.4, bis: 1.3, tempo: 7 });
    },
    {
      tick: (obj, t) => {
        obj.position.y = 0.75 + Math.sin(t * 2.1 + i) * 0.1;
        obj.rotation.z = Math.sin(t * 2.1 + i + 1) * 0.1;
        obj.rotation.x = Math.sin(t * 1.1 + i) * 0.16;
      },
    },
  );
  (f.obj.children[0] as THREE.Group).position.y = 0.75;
  schwebeSchatten(f.obj, 0.4);
  return f;
}

// ---- Gelände, Himmel ------------------------------------------------------------------------------------

const mischen = (a: string, b: string, t: number) => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;

/** mehrere Geometrien zu einer (für Wald-Teile mit Tupfen/Kronen aus mehreren Stücken) */
function vereint(teile: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let n = 0;
  const roh = teile.map((g) => {
    const r = g.index ? g.toNonIndexed() : g;
    n += r.getAttribute('position').count;
    return r;
  });
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  let o = 0;
  for (const g of roh) {
    pos.set(g.getAttribute('position').array as Float32Array, o);
    nor.set(g.getAttribute('normal').array as Float32Array, o);
    o += g.getAttribute('position').count * 3;
  }
  const aus = new THREE.BufferGeometry();
  aus.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  aus.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  for (const g of new Set([...teile, ...roh])) g.dispose();
  return aus;
}
const wald = (): WaldSorte[] => {
  const laub = laubM();
  const winter = jahreszeit() === 'winter';
  const nadel = winter ? ['#2a6e4a', '#2f7a50'] : ['#2f8a5c', '#277a52', '#3a9a66'];
  return [
    // Märchenbaum: krummer Stamm, Krone aus drei Ballen
    {
      anteil: 0.34,
      groesse: [0.6, 1.2],
      teile: [
        { geo: () => vereint([new THREE.CylinderGeometry(0.08, 0.14, 0.7, 6).rotateZ(0.14).translate(0, 0.35, 0), new THREE.CylinderGeometry(0.05, 0.08, 0.5, 5).rotateZ(-0.3).translate(-0.02, 0.85, 0)]), farben: [M.rinde, M.rindeDunkel], y: 0 },
        { geo: () => vereint([new THREE.IcosahedronGeometry(0.5, 1).translate(0, 1.35, 0), new THREE.IcosahedronGeometry(0.32, 1).translate(0.4, 1.05, 0.1), new THREE.IcosahedronGeometry(0.3, 1).translate(-0.36, 1.1, -0.12)]), farben: laub, y: 0 },
      ],
    },
    // Riesenpilz
    {
      anteil: 0.13,
      groesse: [0.6, 1.7],
      teile: [
        { geo: () => new THREE.CylinderGeometry(0.1, 0.17, 0.9, 7), farben: [M.creme, M.putz], y: 0.45, flach: false },
        { geo: () => new THREE.SphereGeometry(0.62, 10, 5, 0, TAU, 0, Math.PI / 2).scale(1, 0.75, 1), farben: [M.rot, M.rot, M.violett, M.orange, M.rot], y: 0.85, flach: false },
        { geo: () => vereint([0, 1, 2, 3, 4, 5].map((k) => new THREE.SphereGeometry(k === 5 ? 0.1 : 0.085, 6, 4).scale(1, 0.5, 1).translate(k === 5 ? 0 : Math.sin(k * 1.26) * 0.4, k === 5 ? 0.46 : 0.33, k === 5 ? 0 : Math.cos(k * 1.26) * 0.4))), farben: [M.creme], y: 0.85, flach: false },
      ],
    },
    // Trauerweide: runde Krone, darunter ein Vorhang aus Zweigen
    {
      anteil: 0.15,
      groesse: [0.7, 1.25],
      teile: [
        { geo: () => new THREE.CylinderGeometry(0.09, 0.15, 0.9, 6), farben: [M.rindeDunkel], y: 0.45 },
        { geo: () => vereint([new THREE.SphereGeometry(0.7, 9, 5, 0, TAU, 0, Math.PI / 2).scale(1, 0.75, 1).translate(0, 1.0, 0), ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => new THREE.ConeGeometry(0.16, 0.85 + (k % 3) * 0.12, 4).rotateX(Math.PI).translate(Math.sin(k * 0.7) * 0.58, 0.62 - (k % 3) * 0.05, Math.cos(k * 0.7) * 0.58))]), farben: winter ? ['#dfe8ee', '#cfdde6'] : jahreszeit() === 'herbst' ? ['#e0b84a', '#c9a23e'] : ['#8fcf6a', '#a5d86a', '#7cc25e'], y: 0 },
      ],
    },
    // Zipfeltanne mit geneigter Spitze
    {
      anteil: 0.3,
      groesse: [0.6, 1.15],
      teile: [
        { geo: () => new THREE.CylinderGeometry(0.07, 0.1, 0.4, 6), farben: [M.rindeDunkel], y: 0.2 },
        { geo: () => vereint([new THREE.ConeGeometry(0.48, 0.8, 7).translate(0, 0.75, 0), new THREE.ConeGeometry(0.36, 0.7, 7).translate(0.02, 1.15, 0)]), farben: nadel, y: 0 },
        { geo: () => vereint([new THREE.ConeGeometry(0.25, 0.6, 7).translate(0.04, 1.55, 0), new THREE.ConeGeometry(0.09, 0.4, 5).rotateZ(-0.7).translate(0.2, 1.92, 0)]), farben: winter ? ['#eef3f6', '#e2eaef'] : nadel, y: 0 },
      ],
    },
    // Feenlicht-Blume: leuchtet auch am Tag ein wenig
    {
      anteil: 0.08,
      groesse: [0.5, 1.0],
      teile: [
        { geo: () => new THREE.CylinderGeometry(0.02, 0.03, 0.6, 4), farben: [M.moosDunkel], y: 0.3 },
        { geo: () => new THREE.SphereGeometry(0.13, 7, 5).scale(1, 1.25, 1), farben: [M.licht, '#ffd9f0', '#c8f4ff'], y: 0.68, flach: false, leuchten: '#fff0a0' },
      ],
    },
  ];
};

// ---- Umland ---------------------------------------------------------------------------------------------

/** eigenes bewegliches Stück fürs Umland */
function stueck(bauen: (b: Bausatz) => void): THREE.Group {
  const b = new Bausatz();
  bauen(b);
  return b.fertig();
}

const umland: NonNullable<DorfStil['umland']> = (k) => {
  const { minX, maxX, minZ, maxZ } = k.grenzen;
  const ticks: ((t: number) => void)[] = [];
  const naechte: ((d: number) => void)[] = [];
  const objekte: THREE.Object3D[] = [];
  const boden = (x: number, z: number) => Math.max(0, k.hoehe(x, z));
  const breite = maxX - minX;
  /** Ort so weit vom Dorf wegschieben, bis er in keinem See liegt */
  const frei = (x: number, z: number, r: number): [number, number] => {
    for (let i = 0; i < 12; i++) {
      const see = k.seen.find((s) => Math.hypot(x - s.x, z - s.z) < s.r + r);
      if (!see) break;
      const dz = z - see.z || 1;
      z += Math.sign(dz) * 1.5;
    }
    return [x, z];
  };

  // ---- der schlafende Drache auf dem Hügel hinter dem Dorf ----
  const [dx, dz] = frei(k.mitte.x + breite * 0.18, minZ - 13, 6);
  const dy = boden(dx, dz);
  const drache = new THREE.Group();
  drache.position.set(dx, dy + 1.1, dz);
  drache.rotation.y = 0.35;
  drache.scale.setScalar(1.25);
  const a0 = 0.5;
  const seg = (i: number) => ({ a: a0 + i * 0.36, r: i < 2 ? 0.6 + i * 0.2 : i < 7 ? 1.0 : Math.max(0.16, 1.0 - (i - 6) * 0.115) });
  const leib = stueck((b) => {
    for (let i = 0; i < 15; i++) {
      const { a, r } = seg(i);
      const R = 2.5 + (i > 9 ? (i - 9) * 0.12 : 0);
      const x = Math.cos(a) * R;
      const z = Math.sin(a) * R;
      b.teil(kugel(r, 9, 7), i % 2 ? M.tuerkis : dunkler(M.tuerkis, 0.04), x, r * 0.8, z, { sy: 0.85, flach: true });
      b.teil(kugel(r * 0.7, 7, 5), M.putz, x * 0.93, r * 0.45, z * 0.93, { sy: 0.7 });
      if (!k.sparsam || i % 2 === 0) b.teil(kegel(r * 0.3, r * 0.7, 4), M.orange, x, r * 1.6, z, { flach: true, ry: -a });
    }
    // Schwanzspitze
    const e = seg(15);
    b.teil(kegel(0.3, 0.7, 4), M.orange, Math.cos(e.a) * 4.2, 0.2, Math.sin(e.a) * 4.2, { rx: Math.PI / 2, ry: -e.a, sz: 0.4, flach: true });
    // gefalteter Flügel auf dem Rücken
    for (let w = 0; w < 3; w++) {
      const a = a0 + 1.25 + w * 0.2;
      // Flügelfinger liegen flach nach hinten über dem Rücken, die Haut dazwischen als breite flache Kegel
      b.teil(kegel(0.75, 2.3 - w * 0.3, 4), w === 1 ? heller(M.violett, 0.06) : M.violett, Math.cos(a) * (2.35 - w * 0.12), 1.72 + w * 0.06, Math.sin(a) * (2.35 - w * 0.12), { rz: 1.22 - w * 0.12, ry: -a - Math.PI / 2 + w * 0.22, sz: 0.16, flach: true });
    }
    // Vorderpranke unter dem Kinn, Hinterbein
    for (const [pa, pr] of [[a0 - 0.15, 3.3], [a0 + 1.9, 3.35]] as const) {
      b.teil(kasten(0.9, 0.4, 0.55, 0.15), M.tuerkis, Math.cos(pa) * pr, 0.2, Math.sin(pa) * pr, { ry: -pa + 1.4 });
      for (let c = -1; c <= 1; c++) b.teil(kegel(0.07, 0.25, 4), M.creme, Math.cos(pa + c * 0.07) * (pr + 0.45), 0.1, Math.sin(pa + c * 0.07) * (pr + 0.45), { rx: Math.PI / 2, ry: -pa + 1.57 });
    }
  });
  // Kopf: ruht auf der Pranke, nickt beim Atmen
  const kopfA = a0 - 0.42;
  const kopf = stueck((b) => {
    b.teil(kasten(1.3, 0.8, 1.05, 0.28), M.tuerkis, 0.1, 0.45, 0);
    b.teil(kasten(1.0, 0.5, 0.8, 0.2), M.tuerkis, 1.0, 0.32, 0);
    b.teil(kasten(0.95, 0.16, 0.74, 0.07), M.putz, 0.95, 0.1, 0);
    for (const s of [-1, 1]) {
      b.teil(kegel(0.12, 0.7, 5), M.creme, -0.45, 1.0, s * 0.32, { rz: 0.9, rx: s * 0.2 });
      b.teil(kegel(0.16, 0.4, 4), M.tuerkis, -0.25, 0.85, s * 0.52, { rx: s * 1.0, flach: true });
      b.teil(kugel(0.2, 7, 5), dunkler(M.tuerkis, 0.06), 0.35, 0.78, s * 0.36, { sy: 0.6 });
      b.teil(quader(0.26, 0.035, 0.04), M.dunkel, 0.42, 0.7, s * 0.5, { rz: -0.1 });
      b.teil(kugel(0.07, 6, 4), M.dunkel, 1.42, 0.5, s * 0.22);
      b.teil(kugel(0.13, 6, 5), M.tuerkis, 1.36, 0.52, s * 0.22);
      for (const zx of [0.75, 1.0, 1.25]) b.teil(kegel(0.035, 0.11, 4), M.creme, zx, 0.15, s * 0.39, { rz: Math.PI });
    }
    for (let i = 0; i < 3; i++) b.teil(kegel(0.11, 0.3, 4), M.orange, -0.3 + i * 0.35, 0.92 - i * 0.02, 0, { flach: true });
  });
  kopf.position.set(Math.cos(kopfA) * 2.9, 0.3, Math.sin(kopfA) * 2.9);
  kopf.rotation.y = -kopfA - Math.PI / 2 - 0.5;
  // Goldschatz, auf dem er liegt
  const hort = stueck((b) => {
    b.teil(ikosaeder(5.2, 1), M.moos, 0, -2.0, 0, { sy: 0.42, flach: true });
    b.teil(zylinder(3.6, 4.2, 0.5, 14), M.gold, 0, -0.2, 0, { metall: true });
    for (let i = 0; i < (k.sparsam ? 10 : 26); i++) {
      const a = k.rnd() * TAU;
      const r = 1.0 + k.rnd() * 3.1;
      if (i % 5 === 0) b.teil(ikosaeder(0.16, 0), [M.rot, M.tuerkis, M.violett][i % 3]!, Math.cos(a) * r, 0.1, Math.sin(a) * r, { glanz: true, flach: true });
      else b.teil(kugel(0.3 + k.rnd() * 0.3, 6, 4), M.gold, Math.cos(a) * r, 0.02, Math.sin(a) * r, { sy: 0.35, metall: true });
    }
    b.teil(zylinder(0.3, 0.2, 0.5, 8), M.gold, 3.3, 0.3, 1.2, { metall: true });
    b.teil(torus(0.32, 0.05), M.gold, 3.3, 0.55, 1.2, { rx: Math.PI / 2, metall: true });
  });
  // Rauchwölkchen aus den Nüstern
  const wolke = new Bausatz();
  wolke.teil(ikosaeder(0.4, 1), '#f3ecf5', 0, 0, 0, { transparent: 0.75, flach: true, keinSchatten: true });
  const wolkeGeo = wolke.fertig();
  const puffs = [0, 1, 2, 3].map(() => wolkeGeo.clone());
  const nase = new THREE.Vector3(1.5, 0.5, 0).applyEuler(kopf.rotation).add(kopf.position);
  drache.add(hort, leib, kopf, wolkeGeo, ...puffs);
  wolkeGeo.visible = false;
  puffs.forEach((p, i) => {
    p.position.copy(nase);
    p.scale.setScalar(0.4 + i * 0.25);
    p.position.y += i * 0.9;
  });
  objekte.push(drache);
  ticks.push((t) => {
    const atem = Math.sin(t * 0.9);
    leib.scale.set(1 + atem * 0.012, 1 + atem * 0.05, 1 + atem * 0.012);
    kopf.position.y = 0.3 + atem * 0.05;
    kopf.rotation.z = atem * 0.025;
    puffs.forEach((p, i) => {
      const ph = (t * 0.14 + i / puffs.length) % 1;
      p.position.set(nase.x + Math.sin(ph * 5 + i) * 0.4 * ph, nase.y + ph * 4.2, nase.z + Math.cos(ph * 4 + i) * 0.3 * ph);
      p.scale.setScalar(Math.sin(ph * Math.PI) * (0.5 + ph * 1.4) + 0.001);
    });
  });

  // ---- die Riesenbohnenranke wächst in die Wolken, obenauf ein Wolkenschlösschen ----
  const [bx, bz] = frei(maxX + 9.5, k.mitte.z - (maxZ - minZ) * 0.2, 3);
  const ranke2 = stueck((b) => {
    const N = k.sparsam ? 22 : 34;
    const pkt = (i: number, ph: number) => {
      const r = 0.55 * (1 - i / (N * 1.6));
      return [Math.cos(i * 0.55 + ph) * r, i * 0.62, Math.sin(i * 0.55 + ph) * r] as const;
    };
    for (const ph of [0, Math.PI]) {
      for (let i = 0; i < N; i++) {
        const [x0, y0, z0] = pkt(i, ph);
        const [x1, y1, z1] = pkt(i + 1, ph);
        const dick = 0.24 * (1 - i / (N * 1.5));
        b.teil(zylinder(dick * 0.92, dick, Math.hypot(x1 - x0, y1 - y0, z1 - z0) + 0.08, 6), ph ? M.moos : M.moosDunkel, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, { rz: -Math.atan2(x1 - x0, y1 - y0), rx: Math.atan2(z1 - z0, y1 - y0), flach: true });
        if (i % 3 === 1) {
          const a = i * 0.55 + ph;
          const s = 1.2 - i / (N * 1.4);
          b.teil(kugel(0.55 * s, 7, 5), i % 2 ? M.gras : M.moos, x0 + Math.cos(a) * 0.7 * s, y0, z0 + Math.sin(a) * 0.7 * s, { sy: 0.14, sz: 0.7, ry: -a, rz: 0.25 });
          if (i % 6 === 1) b.teil(kugel(0.14, 6, 4), M.moosDunkel, x0 + Math.cos(a + 1) * 0.35, y0 - 0.35, z0 + Math.sin(a + 1) * 0.35, { sy: 2.6, flach: true });
        }
      }
    }
    for (let i = 0; i < 6; i++) b.teil(kugel(0.5, 6, 5), M.moosDunkel, Math.cos(i) * 0.7, 0.1, Math.sin(i) * 0.7, { sy: 0.6, flach: true });
    // Wolke und Schlösschen
    const top = N * 0.62;
    for (const [wx, wy, wz, r] of [[0, 0, 0, 1.9], [1.7, -0.2, 0.4, 1.3], [-1.6, -0.1, -0.3, 1.4], [0.5, 0.1, 1.4, 1.2], [-0.4, 0, -1.5, 1.2], [2.6, -0.3, -0.6, 0.9], [-2.6, -0.3, 0.6, 0.9]] as const) b.teil(ikosaeder(r, 1), '#fff6fa', wx, top + wy, wz, { sy: 0.55, flach: true });
    b.teil(kasten(1.4, 1.0, 1.0, 0.08), M.putzRosa, 0, top + 1.3, 0);
    for (const [tx, th, f] of [[-0.8, 1.9, M.rot], [0.8, 1.6, M.tuerkis], [0, 2.4, M.violett]] as const) {
      b.teil(zylinder(0.3, 0.33, th, 8), M.putz, tx, top + 0.8 + th / 2, tx === 0 ? -0.3 : 0.2);
      b.teil(kegel(0.42, 1.0, 8), f, tx, top + 0.8 + th + 0.5, tx === 0 ? -0.3 : 0.2);
      b.teil(quader(0.14, 0.2, 0.02), M.licht, tx, top + 0.6 + th, (tx === 0 ? -0.3 : 0.2) + 0.32, { leuchten: M.glut });
    }
  });
  ranke2.position.set(bx, boden(bx, bz) - 0.1, bz);
  objekte.push(ranke2);
  ticks.push((t) => {
    ranke2.rotation.z = Math.sin(t * 0.35) * 0.012;
    ranke2.rotation.x = Math.sin(t * 0.27 + 1) * 0.01;
  });

  // ---- Regenbogen hinter dem Dorf ----
  const bogen = new THREE.Group();
  const R = Math.max(13, Math.min(19, breite * 0.5));
  const bogenMat: THREE.MeshBasicMaterial[] = [];
  REGENBOGEN.forEach((f, i) => {
    const mat = new THREE.MeshBasicMaterial({ color: f, transparent: true, opacity: 0.5, depthWrite: false, fog: false });
    const m = new THREE.Mesh(new THREE.TorusGeometry(R - i * 0.6, 0.34, 5, k.sparsam ? 28 : 48, Math.PI), mat);
    m.userData.eigen = true;
    bogenMat.push(mat);
    bogen.add(m);
  });
  bogen.position.set(dx - R + 1.5, -0.6, dz - 1.5);
  bogen.rotation.y = 0.1;
  objekte.push(bogen);
  naechte.push((d) => bogenMat.forEach((m) => (m.opacity = 0.5 * (1 - d) + 0.05)));

  // ---- Einhorn trabt über die Wiese ----
  const [ex, ez] = frei(maxX + 4.5, maxZ + 4.5, 4.5);
  const einhorn = stueck((b) => {
    tier(b, 0, 0, 'pferd', M.creme, { s: 2.0, maehne: M.rosa });
    b.mit(0, 0, 0, 0, () => {
      b.teil(kegel(0.03, 0.22, 6), M.gold, 0.47, 1.0, 0, { rz: -0.5, metall: true });
      for (const [i, f] of [M.rosa, M.violett, M.tuerkis].entries()) b.teil(quader(0.035, 0.3, 0.03), f, -0.33 - i * 0.02, 0.42, (i - 1) * 0.035, { rz: 0.6 + i * 0.12 });
      b.teil(quader(0.05, 0.2, 0.05), M.violett, 0.15, 0.82, 0.03, { rz: -0.5 });
    }, 2.0);
  });
  objekte.push(einhorn);
  ticks.push((t) => {
    const a = t * 0.22;
    const x = ex + Math.cos(a) * 3.2;
    const z = ez + Math.sin(a) * 2.4;
    einhorn.position.set(x, boden(x, z) + Math.abs(Math.sin(t * 5)) * 0.14, z);
    einhorn.rotation.y = -(a + Math.PI / 2);
    einhorn.rotation.z = Math.sin(t * 5) * 0.05;
  });
  einhorn.position.set(ex + 3.2, boden(ex + 3.2, ez), ez);
  einhorn.rotation.y = -Math.PI / 2;

  // ---- Feenlichter: Schwärme über den Seen und der Wiese ----
  const lichtOrte: [number, number, number][] = [...k.seen.map((s) => [s.x, 1.6, s.z] as [number, number, number]), [ex, boden(ex, ez) + 1.8, ez], [minX - 8, boden(minX - 8, k.mitte.z + 3) + 3, k.mitte.z + 3]];
  lichtOrte.forEach(([lx, ly, lz], n) => {
    const farbe = [M.licht, '#ffd9f0', '#c8f4ff'][n % 3]!;
    const schwarm = stueck((b) => {
      for (let i = 0; i < (k.sparsam ? 8 : 18); i++) {
        const a = k.rnd() * TAU;
        const r = 0.8 + k.rnd() * 3.2;
        b.teil(ikosaeder(0.09 + k.rnd() * 0.06, 0), farbe, Math.cos(a) * r, (k.rnd() - 0.3) * 2.2, Math.sin(a) * r, { leuchten: farbe, flach: true, keinSchatten: true });
      }
    });
    schwarm.position.set(lx, ly, lz);
    objekte.push(schwarm);
    ticks.push((t) => {
      schwarm.rotation.y = t * (0.12 + n * 0.03) * (n % 2 ? -1 : 1);
      schwarm.position.y = ly + Math.sin(t * 0.6 + n) * 0.35;
    });
    naechte.push((d) => schwarm.scale.setScalar(0.75 + d * 0.5));
  });

  // ---- Rapunzels Turm: der goldene Zopf weht ----
  const [rx, rz] = frei(minX - 11, minZ - 8, 3.5);
  const ry = boden(rx, rz);
  const zopf = stueck((b) => {
    for (let i = 0; i < 16; i++) b.teil(kugel(0.2 - i * 0.004, 6, 5), i % 2 ? M.gold : dunkler(M.gold, 0.06), Math.sin(i * 0.5) * 0.05, -i * 0.3, 0, { sy: 1.1 });
    b.teil(kugel(0.12, 6, 4), M.rosa, 0, -4.85, 0.1);
    b.teil(kegel(0.2, 0.5, 6), M.gold, 0, -5.1, 0, { rz: Math.PI });
  });
  zopf.position.set(rx, ry + 7.7, rz + 1.5);
  objekte.push(zopf);
  ticks.push((t) => {
    zopf.rotation.x = Math.sin(t * 0.9) * 0.04 + 0.03;
    zopf.rotation.z = Math.sin(t * 0.6 + 1) * 0.07;
  });

  const u = umlandAus(
    (b) => {
      // Rapunzelturm
      b.mit(rx, ry, rz, 0, () => {
        b.teil(ikosaeder(2.2, 1), M.moos, 0, -0.5, 0, { sy: 0.4, flach: true });
        b.teil(zylinder(1.0, 1.3, 6.6, 10), M.stein, 0, 3.3, 0, { flach: true });
        for (let i = 0; i < 12; i++) b.teil(kasten(0.5, 0.26, 0.1, 0.04), M.steinDunkel, Math.sin(i * 1.9) * 1.1, 0.8 + i * 0.45, Math.cos(i * 1.9) * 1.1, { ry: i * 1.9 });
        b.teil(zylinder(1.5, 1.0, 0.6, 10), M.rindeDunkel, 0, 6.8, 0);
        b.teil(zylinder(1.45, 1.5, 1.7, 10), M.putzRosa, 0, 7.9, 0);
        for (let i = 0; i < 10; i++) b.teil(quader(0.1, 1.7, 0.06), M.rinde, Math.sin((i / 10) * TAU + 0.3) * 1.48, 7.9, Math.cos((i / 10) * TAU + 0.3) * 1.48, { ry: (i / 10) * TAU + 0.3 });
        b.mit(0, 8.75, 0, 0, () => spitzdach(b, 0, 0, 0, 0.9, 1.6, M.violett, { neig: 0.4 }), 2.1);
        b.teil(kasten(0.7, 0.9, 0.1, 0.05), M.rinde, 0, 7.95, 1.48);
        b.teil(quader(0.5, 0.7, 0.06), M.licht, 0, 7.95, 1.52, { leuchten: M.glut });
        ranke(b, 0.5, 0.2, 1.22, 3.0, 0.2, M.rosa);
        for (let i = 0; i < 6; i++) b.teil(kugel(0.12, 5, 4), M.rosa, Math.sin(i * 1.1) * 1.9, 0.25, Math.cos(i * 1.1) * 1.9);
      });
      // Riesenpilz-Hain mit Wichtelwohnungen
      const [px, pz] = frei(minX - 9, k.mitte.z + (maxZ - minZ) * 0.15, 7.5);
      for (const [ox, oz, s, f, wohnung] of [[0, 0, 17, M.rot, true], [3.2, 1.6, 11, M.violett, true], [-2.4, 2.6, 8, M.orange, false], [1.2, -3.0, 13, M.rot, false], [-3.0, -1.4, 6, M.tuerkis, false], [4.4, -1.6, 5, M.rot, false]] as const) {
        if (k.sparsam && s < 8) continue;
        const x = px + ox;
        const z = pz + oz;
        const y = boden(x, z) - 0.1;
        pilz(b, x, y, z, s, f, { leuchten: f === M.tuerkis });
        if (wohnung) {
          b.mit(x, y, z + 0.068 * s, 0, () => {
            b.teil(zylinder(0.4, 0.4, 0.12, 12), M.rindeDunkel, 0, 0.5, 0, { rx: Math.PI / 2 });
            b.teil(zylinder(0.33, 0.33, 0.14, 12), M.blau, 0, 0.5, 0.01, { rx: Math.PI / 2 });
            b.teil(kugel(0.04, 5, 4), M.gold, 0.1, 0.5, 0.09);
            b.teil(zylinder(0.24, 0.24, 0.1, 10), M.licht, 0.05, 1.3, -0.09, { rx: Math.PI / 2, leuchten: M.glut });
            b.teil(torus(0.24, 0.045), M.rinde, 0.05, 1.3, -0.05);
            b.teil(kasten(0.9, 0.12, 0.4, 0.04), M.stein, 0, 0.04, 0.2);
          }, s / 8);
        }
      }
      // Hexenhaus am Waldrand, mit Zaun und Kürbissen
      const [hx, hz] = frei(minX - 5.5, minZ - 4.2, 3.5);
      b.mit(hx, boden(hx, hz) - B * 1.5 + 0.05, hz, 0.7, () => {
        hexenhaus(b, k.rnd, M.violett, M.putz, M.moosDunkel, true);
        lattenzaun(b, -0.6, B, 1.9, 2.6, 0, M.holzHell);
        lattenzaun(b, 1.9, B, 0.6, 2.4, Math.PI / 2, M.holzHell);
        b.teil(zylinder(0.07, 0.12, 1.5, 5), M.rindeDunkel, -2.0, B + 0.75, -0.5, { rz: 0.12, flach: true });
        for (const [ax, ay, ar] of [[-2.35, 1.5, 0.9], [-1.85, 1.6, -0.7], [-2.2, 1.25, 1.3]] as const) b.teil(zylinder(0.025, 0.05, 0.7, 4), M.rindeDunkel, ax, B + ay, -0.5, { rz: ar });
        b.teil(kugel(0.09, 6, 5), M.dunkel, -1.7, B + 1.92, -0.5, { sx: 1.4 });
      }, 1.5);
      // Feentore an den Ausgängen: Blütenring mit Laternen
      for (const a of k.ausgaenge) {
        const x = a.x + a.dx * 3.4;
        const z = a.z + a.dz * 3.4;
        b.mit(x, boden(x, z), z, a.dx ? Math.PI / 2 : 0, () => {
          b.teil(torus(1.25, 0.1), M.rinde, 0, 1.25, 0);
          for (let i = 0; i < (k.sparsam ? 10 : 20); i++) {
            const w = (i / 20) * TAU + 0.1;
            if (Math.cos(w) < -0.75) continue;
            b.teil(kugel(0.14, 5, 4), i % 2 ? M.moos : M.moosDunkel, Math.sin(w) * 1.25, 1.25 + Math.cos(w) * 1.25, 0.06, { sy: 0.8 });
            if (i % 2) b.teil(kugel(0.08, 5, 4), [M.rosa, M.creme, M.gold][i % 3]!, Math.sin(w) * 1.27, 1.25 + Math.cos(w) * 1.27, 0.14);
          }
          for (const s of [-1, 1]) {
            b.teil(ikosaeder(0.3, 0), M.stein, s * 1.25, 0.15, 0, { flach: true });
            b.teil(kugel(0.11, 7, 5), M.licht, s * 1.25, 0.52, 0, { leuchten: M.glut });
          }
          b.teil(ikosaeder(0.14, 0), M.gold, 0, 2.62, 0, { leuchten: M.glut, flach: true });
        });
      }
      // Wichtelbrücke und Seerosen am ersten See
      const see = k.seen[0];
      if (see) {
        b.mit(see.x, 0, see.z, 0.4, () => {
          for (let i = 0; i < 9; i++) {
            const w = (i / 8 - 0.5) * 1.2;
            b.teil(kasten(0.7, 0.12, 1.2, 0.03), i % 2 ? M.holzHell : M.rinde, Math.sin(w) * see.r * 0.95, 0.25 + Math.cos(w) * 1.3 - 0.75, 0, { rz: -w * 0.8 });
          }
          for (const s of [-1, 1]) b.teil(torus(see.r * 0.6, 0.05), M.rindeDunkel, 0, 0.2, s * 0.55, { sy: 0.55 });
          for (let i = 0; i < 6; i++) {
            const w = i * 1.1;
            b.teil(scheibe(0.35, 8), M.moos, Math.cos(w) * see.r * 0.5, -0.1, 1.6 + Math.sin(w) * see.r * 0.35, { keinSchatten: true });
            if (i % 2) b.teil(kugel(0.14, 5, 4), M.rosa, Math.cos(w) * see.r * 0.5, 0, 1.6 + Math.sin(w) * see.r * 0.35, { sy: 0.7 });
          }
        });
      }
    },
    {
      objekte,
      tick: (t) => {
        for (const f of ticks) f(t);
      },
      nacht: (d) => {
        for (const f of naechte) f(d);
      },
    },
  );
  return u;
};

// ---- Stil -----------------------------------------------------------------------------------------------

const maerchen: DorfStil = {
  id: 'maerchen',
  gebaeude,
  deko,
  figur: { agent: wichtel, buergermeister: zauberer, bewohner },
  fahrzeug: (farbe, i) => (i % 4 === 0 ? kuerbiskutsche(farbe, i) : i % 4 === 1 ? schneckenwagen(farbe, i) : i % 4 === 2 ? teppich(farbe, i) : besen(farbe, i)),
  fahrzeugFarben: [M.rot, M.violett, M.tuerkis, M.blau, M.rosa, M.moosDunkel, M.orange, M.gold],
  gelaende: {
    boden: (h, jz) => {
      if (jz === 'winter') return { farbe: '#a8cf8a', schnee: Math.min(0.95, 0.6 + Math.max(0, h) * 0.15) };
      const t = Math.max(0, Math.min(1, h / 5));
      if (jz === 'herbst') return { farbe: mischen('#a9c95a', '#c9b45a', t) };
      if (jz === 'fruehling') return { farbe: mischen('#8fd862', '#b0e07e', t) };
      return { farbe: mischen('#8ccc5c', '#6fbb6e', t) };
    },
    ufer: '#ead9a6',
    see: '#58b6e0',
    wasserFeld: { oben: '#62bfe6', grund: '#3b8fb8', steine: [M.stein, M.steinDunkel], schilf: M.moosDunkel, seerosen: true },
    huegel: 1.15,
    get wald() {
      return wald();
    },
    strasse: {
      belag: '#c7b08a',
      markierung: null,
      zebra: null,
      bordstein: '#9d927f',
      // runde Kiesel im Sandweg, Grasbüschel und Blümchen am Rand
      extra: (b, f) => {
        for (let i = 0; i < 7; i++) b.teil(zylinder(0.07 + f.rnd() * 0.05, 0.09 + f.rnd() * 0.05, 0.014, 7), f.rnd() < 0.5 ? '#d9c6a2' : '#b39c78', (f.rnd() - 0.5) * 1.0, 0.053, (f.rnd() - 0.5) * 1.0, { keinSchatten: true });
        if (f.grad <= 2) {
          const s = f.rnd() < 0.5 ? -1 : 1;
          const q = (f.rnd() - 0.5) * 0.9;
          const x = f.ow ? q : s * 0.52;
          const z = f.ow ? s * 0.52 : q;
          b.teil(kugel(0.07, 5, 4), M.moos, x, 0.06, z, { sy: 0.5, keinSchatten: true });
          if (f.rnd() < 0.5) b.teil(kugel(0.03, 5, 4), f.rnd() < 0.5 ? M.rosa : M.creme, x + 0.03, 0.1, z, { keinSchatten: true });
        }
      },
    },
    blumen: [M.rosa, M.gold, M.creme, M.violett, M.rot, '#ffffff'],
  },
  himmel: {
    tag: '#c4e8f6',
    abend: '#f7ab8e',
    nacht: '#141a3e',
    licht: { obenTag: '#e8f5ff', obenNacht: '#5c62b0', bodenTag: '#7fb054', bodenNacht: '#20283c', sonne: '#fff1d2', mond: '#bcb8ff' },
    sterne: 'nachts',
    wolken: '#fff5f8',
    voegel: '#3d4c7c',
    fensterLicht: '#ffc65c',
    glas: '#8fc7e8',
    rauch: '#f3ecf5',
  },
  umland,
  wetter: 'normal',
  jahreszeiten: true,
};
export default maerchen;
