import * as THREE from 'three';
import type { DekoArt } from '@dorf/shared';
import { Bausatz, giebel, glas, halbkugel, ikosaeder, kasten, kegel, kugel, quader, scheibe, torus, zylinder } from '../bausatz';
import { BODEN, FELD, PLATZ, schachfigur } from '../modelle';
import { bodenFarbe, laubFarben, nadelFarben } from '../jahreszeit';
import type { Bauer, DekoBauer, DorfStil, GebaeudeArt, Kostuem } from './typ';
import { drehend, dunkler, fahrzeugAus, fass, felsen, fenster, grundplatte, kiste, kleintier, kreisend, kuppel, pendelnd, pendler, pulsierend, rad, ringsum, satteldach, schild, tuer, turmUhr, umlandAus, wehend, wippend, type FensterOpt } from './teile';

/**
 * E270 – Steampunk: eine viktorianische Dampf-Stadt aus Backstein, Messing und Kupfer. Überall drehen sich Zahnräder,
 * Kessel zischen, Rohre ziehen sich über die Fassaden. Der Bürgermeister ist ein Erfinder mit Zylinder, die Agenten
 * sind Mechaniker, auf dem Kopfsteinpflaster fahren Dampfwagen und Hochräder. Über der Stadt kreist ein Luftschiff,
 * draußen stehen die Fabrik, der Zahnrad-Turm und das Viadukt mit dem Zug.
 */

const F = {
  backstein: '#9c4f3a',
  backsteinHell: '#b4664a',
  backsteinDunkel: '#7b3b2c',
  fuge: '#6a3226',
  sandstein: '#dccaa6',
  sandsteinDunkel: '#b6a27e',
  messing: '#cfa449',
  kupfer: '#b96a3c',
  patina: '#5fa893',
  patinaDunkel: '#4a8c7a',
  eisen: '#3c3e44',
  eisenHell: '#70757e',
  holz: '#6d4831',
  holzDunkel: '#40291b',
  holzHell: '#a87e54',
  schiefer: '#4b505e',
  leder: '#7c4c2c',
  creme: '#f0e6cb',
  pflaster: '#8b8377',
  pflasterHell: '#a39a8b',
  pflasterDunkel: '#6c655b',
  rot: '#a5332f',
  gruen: '#2d5a4b',
  blau: '#2d4a6e',
  rasen: '#7e9c58',
  kohle: '#25252a',
  gaslicht: '#ffd98f',
  glut: '#ffa63a',
  dampf: '#f4f0e6',
  wasser: '#4f9cb8',
};
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const MS = { metall: true } as const;
const LICHT = { leuchten: F.glut } as const;
const P2 = Math.PI / 2;
type P3 = [number, number, number];

// ---- eigene Formen ---------------------------------------------------------------------------------------

const eigeneFormen = new Map<string, THREE.BufferGeometry>();
function eigen(k: string, f: () => THREE.BufferGeometry) {
  let g = eigeneFormen.get(k);
  if (!g) {
    g = f();
    if (g.index) g = g.toNonIndexed();
    g.computeVertexNormals();
    eigeneFormen.set(k, g);
  }
  return g;
}
/** Pyramidenstumpf über dem Rechteck w × d, oben auf k verjüngt (Mansarddach, Sockel, Trichter) – Mitte im Ursprung */
const stumpf = (w: number, d: number, h: number, k: number) =>
  eigen(`st${w},${d},${h},${k}`, () => {
    const g = new THREE.CylinderGeometry(Math.SQRT1_2 * k, Math.SQRT1_2, h, 4, 1);
    g.rotateY(Math.PI / 4);
    g.scale(w, 1, d);
    return g;
  });

// ---- Bausteine -------------------------------------------------------------------------------------------

/** Zahnrad am Ursprung des aktuellen Systems: stehend (Achse z) oder liegend (Achse y) */
function zahnrad(b: Bausatz, r: number, o: { farbe?: string; zaehne?: number; dick?: number; speichen?: number; liegend?: boolean; nabe?: string } = {}) {
  const f = o.farbe ?? F.messing;
  const n = o.zaehne ?? Math.max(8, Math.round(r * 22));
  const d = o.dick ?? Math.max(0.05, r * 0.16);
  const L = !!o.liegend;
  b.teil(torus(r * 0.8, r * 0.13), f, 0, 0, 0, { metall: true, ...(L ? { rx: P2 } : {}) });
  for (let i = 0; i < n; i++) {
    const a = (i * Math.PI * 2) / n;
    if (L) b.teil(quader(r * 0.22, d, r * 0.17), f, Math.cos(a) * r * 0.98, 0, Math.sin(a) * r * 0.98, { ry: -a, metall: true });
    else b.teil(quader(r * 0.22, r * 0.17, d), f, Math.cos(a) * r * 0.98, Math.sin(a) * r * 0.98, 0, { rz: a, metall: true });
  }
  const sp = o.speichen ?? 3;
  for (let i = 0; i < sp; i++) {
    const a = (i * Math.PI) / sp;
    if (L) b.teil(quader(r * 1.6, d * 0.6, r * 0.13), f, 0, 0, 0, { ry: a, metall: true });
    else b.teil(quader(r * 1.6, r * 0.13, d * 0.6), f, 0, 0, 0, { rz: a, metall: true });
  }
  b.teil(zylinder(r * 0.24, r * 0.24, d * 1.5, 8), o.nabe ?? f, 0, 0, 0, { metall: true, ...(L ? {} : { rx: P2 }) });
}
/** Zahnrad, das sich dreht (ein bewegliches Teil) */
function getriebe(b: Bausatz, x: number, y: number, z: number, r: number, tempo: number, o: Parameters<typeof zahnrad>[2] & { ry?: number } = {}) {
  drehend(b, x, y, z, (u) => zahnrad(u, r, o), { achse: o.liegend ? 'y' : 'z', tempo, ry: o.ry ?? 0 });
}

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _a = new THREE.Vector3();
const _oben = new THREE.Vector3(0, 1, 0);
/** Rohr von p nach q (beliebige Richtung), auf Wunsch mit Flanschen an beiden Enden */
function rohr(b: Bausatz, p: P3, q: P3, r = 0.045, farbe = F.kupfer, flansch = false) {
  _a.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
  const l = _a.length();
  if (l < 0.001) return;
  _a.normalize();
  _q.setFromUnitVectors(_oben, _a);
  _e.setFromQuaternion(_q, 'XYZ');
  const dreh = { rx: _e.x, ry: _e.y, rz: _e.z, metall: true };
  b.teil(zylinder(r, r, l, 7), farbe, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, dreh);
  if (flansch) for (const e of [p, q]) b.teil(zylinder(r * 1.55, r * 1.55, 0.035, 8), F.messing, e[0] + _a.x * 0.02 * (e === p ? 1 : -1), e[1] + _a.y * 0.02 * (e === p ? 1 : -1), e[2] + _a.z * 0.02 * (e === p ? 1 : -1), dreh);
}
/** Rohrleitung über mehrere Punkte mit Kniestücken */
function rohrzug(b: Bausatz, punkte: P3[], r = 0.045, farbe = F.kupfer, muffen = true) {
  for (let i = 0; i < punkte.length - 1; i++) rohr(b, punkte[i]!, punkte[i + 1]!, r, farbe);
  for (let i = 1; i < punkte.length - 1; i++) b.teil(kugel(r * 1.3, 6, 5), muffen ? F.messing : farbe, ...punkte[i]!, MS);
}
/** Reihe von Nieten zwischen zwei Punkten */
function nieten(b: Bausatz, p: P3, q: P3, n: number, r = 0.02) {
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    b.teil(kugel(r, 5, 4), F.messing, p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t, MS);
  }
}
/** Dampfwölkchen, das aufsteigt und vergeht (ein bewegliches Teil) – Ruhelage: kleine Wolke über dem Auslass */
function dampf(b: Bausatz, x: number, y: number, z: number, o: { s?: number; tempo?: number; hub?: number; farbe?: string } = {}) {
  const s = o.s ?? 1;
  const tempo = o.tempo ?? 0.45;
  const hub = o.hub ?? 0.7;
  b.lebendig(
    x,
    y,
    z,
    (u) => {
      const f = o.farbe ?? F.dampf;
      u.teil(kugel(0.1 * s, 7, 5), f, 0, 0.1 * s, 0, { transparent: 0.72, keinSchatten: true });
      u.teil(kugel(0.075 * s, 6, 5), f, 0.08 * s, 0.19 * s, 0.03 * s, { transparent: 0.72, keinSchatten: true });
      u.teil(kugel(0.06 * s, 6, 5), f, -0.06 * s, 0.24 * s, -0.04 * s, { transparent: 0.72, keinSchatten: true });
    },
    (obj, t) => {
      const k = (t * tempo) % 1;
      obj.position.y = k * hub * s;
      obj.position.x = Math.sin(k * 3) * 0.08 * s;
      obj.scale.setScalar(k < 0.7 ? 0.35 + k * 1.2 : ((1 - k) / 0.3) * 1.19);
    },
  );
}
/** Gaslaterne aus Gusseisen mit Lichtschein */
function gaslaterne(b: Bausatz, x: number, y0: number, z: number, h = 1.45) {
  b.mit(x, y0, z, 0, () => {
    b.teil(zylinder(0.07, 0.1, 0.14, 8), F.eisen, 0, 0.07, 0);
    b.teil(zylinder(0.028, 0.042, h, 6), F.eisen, 0, h / 2, 0);
    b.teil(zylinder(0.05, 0.05, 0.05, 8), F.messing, 0, h * 0.42, 0, MS);
    b.teil(quader(0.3, 0.022, 0.022), F.eisen, 0, h - 0.14, 0);
    b.teil(zylinder(0.085, 0.05, 0.05, 6), F.eisen, 0, h + 0.02, 0);
    b.teil(zylinder(0.105, 0.07, 0.2, 6), F.gaslicht, 0, h + 0.145, 0, LICHT);
    b.teil(kegel(0.15, 0.11, 6), F.eisen, 0, h + 0.3, 0);
    b.teil(kugel(0.026, 5, 4), F.messing, 0, h + 0.375, 0, MS);
    b.licht(0, h + 0.15, 0, 2.3);
  });
}
/** Wandlaterne an einem Ausleger (Blick nach +z) */
function wandlaterne(b: Bausatz, x: number, y: number, z: number, ry = 0) {
  b.mit(x, y, z, ry, () => {
    b.teil(quader(0.025, 0.025, 0.22), F.eisen, 0, 0.12, 0.11);
    b.teil(zylinder(0.06, 0.04, 0.13, 6), F.gaslicht, 0, 0, 0.2, LICHT);
    b.teil(kegel(0.085, 0.07, 6), F.eisen, 0, 0.1, 0.2);
    b.licht(0, 0, 0.22, 1.7);
  });
}
/** Gemauerter Schornstein mit Messingband; gibt den Rauch-Punkt zurück */
function schlot(b: Bausatz, x: number, y: number, z: number, h = 0.9, r = 0.15) {
  b.teil(zylinder(r * 0.82, r, h, 8), F.backsteinDunkel, x, y + h / 2, z);
  b.teil(zylinder(r * 0.96, r * 0.96, 0.05, 8), F.messing, x, y + h * 0.72, z, MS);
  b.teil(zylinder(r * 1.02, r * 0.86, 0.08, 8), F.eisen, x, y + h, z);
  return V(x, y + h + 0.12, z);
}
/** Kupferner Abzug mit Hut */
function abzug(b: Bausatz, x: number, y: number, z: number, h = 0.5) {
  b.teil(zylinder(0.05, 0.06, h, 7), F.kupfer, x, y + h / 2, z, MS);
  b.teil(kegel(0.11, 0.08, 7), F.kupfer, x, y + h + 0.07, z, MS);
  return V(x, y + h + 0.15, z);
}
/** Druckanzeige (Blick nach +z); lebt = die Nadel zittert (ein bewegliches Teil) */
function manometer(b: Bausatz, x: number, y: number, z: number, ry = 0, r = 0.08, lebt = false) {
  b.mit(x, y, z, ry, () => {
    b.teil(zylinder(r, r, 0.04, 10), F.creme, 0, 0, 0.02, { rx: P2 });
    b.teil(torus(r, r * 0.17), F.messing, 0, 0, 0.04, MS);
    if (lebt)
      b.lebendig(0, 0, 0.048, (u) => u.teil(quader(r * 0.13, r * 0.85, 0.012), F.rot, 0, r * 0.36, 0), (obj, t) => void (obj.rotation.z = Math.sin(t * 1.7) * 0.8 + Math.sin(t * 6.3) * 0.12));
    else b.teil(quader(r * 0.13, r * 0.85, 0.012), F.rot, r * 0.2, r * 0.28, 0.048, { rz: -0.6 });
  });
}
/** Handrad eines Ventils (Achse z) */
function ventil(b: Bausatz, x: number, y: number, z: number, ry = 0, r = 0.08) {
  b.mit(x, y, z, ry, () => {
    b.teil(torus(r, r * 0.2), F.rot, 0, 0, 0.05);
    b.teil(quader(r * 2, r * 0.22, 0.02), F.rot, 0, 0, 0.05);
    b.teil(quader(r * 0.22, r * 2, 0.02), F.rot, 0, 0, 0.05);
    b.teil(zylinder(0.02, 0.02, 0.08, 5), F.eisen, 0, 0, 0.02, { rx: P2 });
  });
}
/** Stehender Kupferkessel mit Bändern, Nieten und Druckanzeige (Fuß bei y) */
function kessel(b: Bausatz, x: number, y: number, z: number, r = 0.3, h = 1.0, o: { ry?: number; lebt?: boolean; farbe?: string } = {}) {
  b.mit(x, y, z, o.ry ?? 0, () => {
    const f = o.farbe ?? F.kupfer;
    for (let i = 0; i < 3; i++) b.teil(quader(0.06, 0.12, 0.06), F.eisen, Math.cos((i * 2 * Math.PI) / 3) * r * 0.8, 0.06, Math.sin((i * 2 * Math.PI) / 3) * r * 0.8);
    b.teil(zylinder(r, r, h, 10), f, 0, 0.1 + h / 2, 0, MS);
    b.teil(halbkugel(r, 10), f, 0, 0.1 + h, 0, { metall: true, sy: 0.7 });
    for (const t of [0.14, 0.86]) {
      b.teil(zylinder(r * 1.04, r * 1.04, 0.05, 10), F.messing, 0, 0.1 + h * t, 0, MS);
      for (let i = 0; i < 8; i++) b.teil(kugel(0.018, 5, 4), F.messing, Math.cos((i * Math.PI) / 4 + 0.3) * r * 1.06, 0.1 + h * t, Math.sin((i * Math.PI) / 4 + 0.3) * r * 1.06, MS);
    }
    manometer(b, 0, 0.1 + h * 0.55, r, 0, r * 0.3, o.lebt);
    b.teil(quader(r * 0.5, r * 0.45, 0.03), F.eisen, 0, 0.1 + h * 0.22, r + 0.005);
    b.teil(quader(r * 0.3, r * 0.2, 0.012), F.glut, 0, 0.1 + h * 0.2, r + 0.022, LICHT);
  });
}
/** Mauerwerk-Block: Backstein mit Lagerfugen, Sandstein-Sockel, Gesims mit Zahnfries und Eckquadern */
function mauerwerk(b: Bausatz, w: number, h: number, d: number, o: { x?: number; z?: number; y0?: number; farbe?: string; sockel?: boolean; gesims?: boolean; ecken?: boolean; fries?: boolean } = {}) {
  const x = o.x ?? 0;
  const z = o.z ?? 0;
  const y0 = o.y0 ?? BODEN;
  b.teil(kasten(w, h, d, 0.03), o.farbe ?? F.backstein, x, y0 + h / 2, z);
  for (let yy = 0.36; yy < h - 0.12; yy += 0.28) b.teil(quader(w + 0.012, 0.014, d + 0.012), F.fuge, x, y0 + yy, z, { keinSchatten: true });
  if (o.sockel !== false) b.teil(kasten(w + 0.1, 0.24, d + 0.1, 0.03), F.sandsteinDunkel, x, y0 + 0.12, z);
  if (o.gesims !== false) {
    b.teil(kasten(w + 0.16, 0.09, d + 0.16, 0.02), F.sandstein, x, y0 + h - 0.02, z);
    if (o.fries !== false) {
      const n = Math.max(3, Math.round(w / 0.2));
      for (let i = 0; i < n; i++) b.teil(quader(0.07, 0.07, 0.05), F.sandstein, x - w / 2 + ((i + 0.5) * w) / n, y0 + h - 0.1, z + d / 2 + 0.03);
    }
  }
  if (o.ecken !== false)
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        for (let yy = 0.36, i = 0; yy < h - 0.25; yy += 0.3, i++) b.teil(quader(i % 2 ? 0.2 : 0.14, 0.15, i % 2 ? 0.14 : 0.2), F.sandstein, x + sx * (w / 2 - 0.045), y0 + yy, z + sz * (d / 2 - 0.045));
}
/** Mansarddach (heißt 'dach') mit flachem Deckel und Messinggitter; gibt die Oberkante zurück */
function mansarde(b: Bausatz, w: number, d: number, h: number, y: number, o: { x?: number; z?: number; farbe?: string; k?: number; name?: string; deckel?: string; gitter?: boolean } = {}) {
  const x = o.x ?? 0;
  const z = o.z ?? 0;
  const k = o.k ?? 0.72;
  b.teil(stumpf(w, d, h, k), o.farbe ?? F.schiefer, x, y + h / 2, z, { name: o.name ?? 'dach' });
  b.teil(kasten(w * k + 0.08, 0.07, d * k + 0.08, 0.02), o.deckel ?? F.patinaDunkel, x, y + h + 0.02, z, { name: 'dach2' });
  if (o.gitter !== false) {
    const gw = w * k - 0.06;
    const gd = d * k - 0.06;
    for (const s of [-1, 1]) {
      b.teil(quader(gw, 0.02, 0.02), F.messing, x, y + h + 0.17, z + (s * gd) / 2, MS);
      b.teil(quader(0.02, 0.02, gd), F.messing, x + (s * gw) / 2, y + h + 0.17, z, MS);
    }
    const n = Math.max(3, Math.round(gw / 0.3));
    for (let i = 0; i <= n; i++) for (const s of [-1, 1]) b.teil(quader(0.02, 0.14, 0.02), F.messing, x - gw / 2 + (i * gw) / n, y + h + 0.11, z + (s * gd) / 2, MS);
  }
  return y + h + 0.06;
}
/** Dachgaube mit Rundfenster auf der vorderen Dachschräge */
function gaube(b: Bausatz, x: number, y: number, z: number) {
  b.teil(quader(0.42, 0.4, 0.4), F.schiefer, x, y + 0.2, z - 0.12);
  b.teil(giebel(0.52, 0.2, 0.46), F.patinaDunkel, x, y + 0.4, z - 0.11);
  fen(b, x, y + 0.22, z + 0.08, 0, { rund: true, w: 0.24, rahmen: F.sandstein });
}
/** Fenster im Stil: Sandsteinrahmen, Rundbogen, Sprossen, Bank */
function fen(b: Bausatz, x: number, y: number, z: number, ry = 0, o: FensterOpt = {}) {
  fenster(b, x, y, z, ry, { w: 0.34, h: 0.52, rahmen: F.sandstein, bogen: !o.rund, kreuz: !o.rund, bank: !o.rund, ...o });
}
/** Buntglas-Rose: rundes Fenster mit Messing-Speichen und farbigen Scheiben */
function rose(b: Bausatz, x: number, y: number, z: number, ry: number, r: number) {
  fenster(b, x, y, z, ry, { rund: true, w: r * 2, rahmen: F.sandstein });
  b.mit(x, y, z, ry, () => {
    for (let i = 0; i < 4; i++) b.teil(quader(r * 2, 0.022, 0.02), F.messing, 0, 0, 0.055, { rz: (i * Math.PI) / 4, metall: true });
    b.teil(torus(r * 0.45, 0.016), F.messing, 0, 0, 0.055, MS);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      b.teil(kugel(r * 0.13, 6, 4), i % 2 ? F.rot : F.patina, Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7, 0.045, { sz: 0.3, leuchten: i % 2 ? F.rot : F.patina });
    }
  });
}
/** Messingschild mit dunklem Grund */
function tafel(b: Bausatz, text: string, x: number, y: number, z: number, ry: number, w: number, h = 0.22, grund = F.gruen) {
  schild(b, text, x, y, z, ry, w, h, { grund, schrift: '#f3d98a', rahmen: F.holzDunkel });
  b.mit(x, y, z, ry, () => {
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) b.teil(kugel(0.018, 5, 4), F.messing, sx * (w / 2 + 0.005), sy * (h / 2 + 0.005), 0.025, MS);
  });
}
/** Aushängeschild, das an einem Eisenarm pendelt (ein bewegliches Teil); Arm ragt nach +z */
function haengeschild(b: Bausatz, text: string, x: number, y: number, z: number, grund = F.gruen) {
  b.teil(quader(0.03, 0.03, 0.6), F.eisen, x, y + 0.02, z + 0.3);
  b.teil(quader(0.02, 0.02, 0.36), F.eisen, x, y - 0.1, z + 0.14, { rx: 0.75 });
  pendelnd(
    b,
    x,
    y,
    z + 0.36,
    (u) => {
      for (const s of [-1, 1]) u.teil(quader(0.012, 0.1, 0.012), F.eisen, 0, -0.05, s * 0.16);
      schild(u, text, 0.012, -0.24, 0, P2, 0.46, 0.26, { grund, schrift: '#f3d98a', rahmen: F.holzDunkel });
      schild(u, text, -0.012, -0.24, 0, -P2, 0.46, 0.26, { grund, schrift: '#f3d98a', rahmen: F.holzDunkel });
    },
    { achse: 'x', winkel: 0.14, tempo: 1.5 },
  );
}
/** Gestreifte Markise (Blick nach +z), Oberkante an der Wand bei (x, y, z) */
function markise(b: Bausatz, x: number, y: number, z: number, w: number, tiefe = 0.6, f1 = F.rot, f2 = F.creme) {
  const n = Math.max(4, Math.round(w / 0.2));
  for (let i = 0; i < n; i++) {
    const f = i % 2 ? f1 : f2;
    b.teil(quader(w / n + 0.004, 0.03, tiefe), f, x - w / 2 + ((i + 0.5) * w) / n, y - tiefe * 0.19, z + tiefe * 0.47, { rx: 0.4 });
    b.teil(quader(w / n + 0.004, 0.1, 0.02), f, x - w / 2 + ((i + 0.5) * w) / n, y - tiefe * 0.42, z + tiefe * 0.93);
  }
  for (const s of [-1, 1]) b.teil(quader(0.02, 0.02, tiefe), F.eisen, x + s * (w / 2), y - tiefe * 0.4, z + tiefe / 2);
}
/** Grundstück: Pflaster mit Fugen und Kanaldeckel (oder Rasen) */
function platz(b: Bausatz, flaeche = F.pflasterHell) {
  grundplatte(b, { rand: F.pflaster, flaeche, kante: F.pflasterDunkel, ...(flaeche === F.rasen ? {} : { fugen: F.pflaster, platten: 8 }) });
  b.teil(zylinder(0.15, 0.15, 0.012, 10), F.eisen, -1.85, BODEN + 0.011, 1.8, { keinSchatten: true });
}
/** Gepflasterter Weg vom Gehsteig zur Tür */
function weg(b: Bausatz, z0: number, x = 0, breite = 0.8) {
  const z1 = PLATZ / 2 - 0.3;
  if (z1 <= z0) return;
  b.teil(quader(breite, 0.014, z1 - z0), F.pflasterHell, x, BODEN + 0.012, (z0 + z1) / 2, { keinSchatten: true });
  for (let zz = z0 + 0.2; zz < z1; zz += 0.3) b.teil(quader(breite, 0.004, 0.02), F.pflaster, x, BODEN + 0.021, zz, { keinSchatten: true });
}
/** Buchsbaumkugel im Kupferkübel */
function buchs(b: Bausatz, x: number, y: number, z: number, s = 1) {
  b.teil(zylinder(0.14 * s, 0.11 * s, 0.2 * s, 8), F.kupfer, x, y + 0.1 * s, z, MS);
  b.teil(zylinder(0.03 * s, 0.03 * s, 0.2 * s, 5), F.holzDunkel, x, y + 0.28 * s, z);
  b.teil(ikosaeder(0.2 * s, 1), '#4d7d46', x, y + 0.5 * s, z, { flach: true });
}
/** Stapel Goldmünzen */
function muenzen(b: Bausatz, x: number, y: number, z: number, n = 4) {
  for (let i = 0; i < n; i++) b.teil(zylinder(0.055, 0.055, 0.018, 8), F.messing, x + Math.sin(i * 2.1) * 0.012, y + 0.009 + i * 0.019, z + Math.cos(i * 1.7) * 0.012, MS);
}
/** Bücherstapel */
function buecher(b: Bausatz, x: number, y: number, z: number, n = 3) {
  const f = [F.rot, F.gruen, F.blau, F.leder];
  for (let i = 0; i < n; i++) b.teil(quader(0.2, 0.05, 0.15), f[i % 4]!, x, y + 0.025 + i * 0.052, z, { ry: i * 0.5 });
}
/** Sack (Kaffee, Kohle, Post) */
function sack(b: Bausatz, x: number, y: number, z: number, farbe = '#c8b48a', s = 1) {
  b.teil(kugel(0.16 * s, 8, 6), farbe, x, y + 0.14 * s, z, { sy: 0.95 });
  b.teil(kegel(0.06 * s, 0.1 * s, 6), farbe, x, y + 0.32 * s, z);
}

/** Halbe Scheibe (Bogen oben, Achse z), in der Höhe auf k gestaucht – Lünette, Radkasten */
const halbscheibe = (r: number, dicke: number, k = 1) =>
  eigen(`hs${r},${dicke},${k}`, () => {
    const g = new THREE.CylinderGeometry(r, r, dicke, 14, 1, false, -Math.PI / 2, Math.PI);
    g.rotateX(-Math.PI / 2);
    g.scale(1, k, 1);
    return g;
  });
/** Freitreppe: n Stufen, oberste an der Wand bei z */
function treppe(b: Bausatz, x: number, z: number, w: number, n: number, farbe = F.sandsteinDunkel) {
  for (let i = 0; i < n; i++) b.teil(quader(w + i * 0.18, (n - i) * 0.07, 0.17), farbe, x, BODEN + (n - i) * 0.035, z + 0.085 + i * 0.17);
}
/** Eingang mit Freitreppe: Tür mit Rundbogen und Messingbeschlag */
function portal(b: Bausatz, x: number, z: number, farbe: string, n = 2, o: { w?: number; h?: number; bogen?: boolean; rahmen?: string } = {}) {
  const w = o.w ?? 0.56;
  treppe(b, x, z, w + 0.4, n);
  tuer(b, x, z, 0, farbe, { w, h: o.h ?? 0.9, rahmen: o.rahmen ?? F.sandstein, bogen: o.bogen !== false, beschlag: F.messing, stufen: 0, y0: BODEN + n * 0.07 });
}
/** Parkbank aus Gusseisen und Holz (Sitz nach +z) */
function sitzbank(b: Bausatz, x: number, y: number, z: number, ry = 0) {
  b.mit(x, y, z, ry, () => {
    for (const s of [-1, 1]) {
      b.teil(quader(0.04, 0.3, 0.3), F.eisen, s * 0.38, 0.15, 0);
      b.teil(quader(0.04, 0.34, 0.04), F.eisen, s * 0.38, 0.45, -0.14);
      b.teil(torus(0.05, 0.012), F.eisen, s * 0.38, 0.33, 0.12, { ry: P2 });
    }
    for (let i = 0; i < 3; i++) b.teil(quader(0.9, 0.025, 0.08), F.holz, 0, 0.3, -0.1 + i * 0.1);
    for (let i = 0; i < 2; i++) b.teil(quader(0.9, 0.08, 0.025), F.holz, 0, 0.44 + i * 0.12, -0.15);
  });
}
/** Vogel für kreisend(): Nase nach +x */
function vogel(u: Bausatz, farbe = F.kohle, s = 1) {
  u.teil(kugel(0.07 * s, 6, 5), farbe, 0, 0, 0, { sx: 1.7 });
  u.teil(quader(0.1 * s, 0.012, 0.42 * s), farbe, -0.01, 0.02, 0);
  u.teil(kegel(0.025 * s, 0.08 * s, 4), F.glut, 0.14 * s, 0, 0, { rz: -P2 });
}
/** Wetterfahne mit Zahnrad, schwenkt im Wind (ein bewegliches Teil) */
function wetterfahne(b: Bausatz, x: number, y: number, z: number, s = 1) {
  b.teil(zylinder(0.015 * s, 0.02 * s, 0.5 * s, 5), F.eisen, x, y + 0.25 * s, z);
  pendelnd(
    b,
    x,
    y + 0.48 * s,
    z,
    (u) => {
      u.teil(quader(0.5 * s, 0.02 * s, 0.02 * s), F.messing, 0, 0, 0, MS);
      u.teil(kegel(0.05 * s, 0.12 * s, 4), F.messing, 0.29 * s, 0, 0, { rz: -P2, metall: true });
      u.teil(quader(0.16 * s, 0.14 * s, 0.012), F.messing, -0.2 * s, 0.03 * s, 0, MS);
      u.mit(0, 0.12 * s, 0, 0, () => zahnrad(u, 0.07 * s, { zaehne: 8, speichen: 2 }));
    },
    { achse: 'y', winkel: 0.9, tempo: 0.35 },
  );
}

// ---- Gebäude --------------------------------------------------------------------------------------------

/** Rathaus = Stadthaus: Backstein mit Mansarddach, Mittelrisalit mit großem Zahnrad-Giebel, Balkon, Dampfkessel */
const rathaus: Bauer = (b) => {
  platz(b);
  const mz = -0.6;
  mauerwerk(b, 3.6, 2.1, 2.2, { z: mz });
  const oben = mansarde(b, 3.74, 2.34, 0.8, BODEN + 2.14, { z: mz });
  for (const gx of [-1.25, 1.25]) gaube(b, gx, BODEN + 2.2, mz + 0.98);
  for (const s of [-1, 1]) {
    for (const yy of [0.85, 1.65]) {
      fen(b, s * 1.2, BODEN + yy, 0.5, 0, yy > 1 ? { h: 0.44 } : {});
      for (const dz of [-0.5, 0.5]) fen(b, s * 1.8, BODEN + yy, mz + dz, s * P2, yy > 1 ? { h: 0.44 } : {});
    }
    for (const fx of [-1.1, 0, 1.1]) if (s < 0) fen(b, fx, BODEN + 1.4, mz - 1.1, Math.PI, { h: 0.6 });
  }
  // Mittelrisalit mit rundem Giebel und dem großen Zahnrad
  const rz = 0.87;
  mauerwerk(b, 1.4, 2.7, 0.5, { z: 0.62, farbe: F.backsteinHell, fries: false, ecken: false });
  for (const s of [-1, 1]) b.teil(quader(0.14, 2.45, 0.08), F.sandstein, s * 0.63, BODEN + 1.46, rz);
  b.teil(halbscheibe(0.74, 0.5), F.sandstein, 0, BODEN + 2.72, 0.62);
  b.teil(halbscheibe(0.62, 0.06), F.creme, 0, BODEN + 2.72, rz + 0.01);
  getriebe(b, 0, BODEN + 2.74, rz + 0.1, 0.6, 0.35, { zaehne: 16, speichen: 3, nabe: F.kupfer });
  getriebe(b, 0.44, BODEN + 2.36, rz + 0.17, 0.24, -0.9, { farbe: F.kupfer, zaehne: 9 });
  b.teil(kugel(0.06, 8, 6), F.messing, 0, BODEN + 3.5, 0.62, MS);
  // Portal, Balkon mit Schild
  portal(b, 0, rz, F.gruen, 2, { w: 0.6, h: 0.92 });
  for (const s of [-1, 1]) {
    b.teil(zylinder(0.06, 0.07, 1.2, 8), F.sandstein, s * 0.56, BODEN + 0.6, rz + 0.3);
    b.teil(quader(0.17, 0.06, 0.17), F.sandsteinDunkel, s * 0.56, BODEN + 0.03, rz + 0.3);
    wandlaterne(b, s * 0.56, BODEN + 1.02, rz + 0.36);
  }
  b.teil(kasten(1.4, 0.08, 0.5, 0.02), F.sandstein, 0, BODEN + 1.26, rz + 0.2);
  for (let i = -3; i <= 3; i++) b.teil(quader(0.02, 0.24, 0.02), F.eisen, i * 0.21, BODEN + 1.42, rz + 0.43);
  b.teil(quader(1.36, 0.025, 0.03), F.messing, 0, BODEN + 1.55, rz + 0.43, MS);
  for (const s of [-1, 1]) b.teil(quader(0.025, 0.025, 0.44), F.messing, s * 0.67, BODEN + 1.55, rz + 0.21, MS);
  tafel(b, 'STADTHAUS', 0, BODEN + 1.41, rz + 0.455, 0, 0.9, 0.17);
  fen(b, 0, BODEN + 1.75, rz, 0, { w: 0.4, h: 0.5 });
  // Laterne auf dem Dach
  b.teil(zylinder(0.3, 0.34, 0.46, 8), F.sandstein, 0, oben + 0.23, mz);
  for (let i = 0; i < 4; i++) fenster(b, Math.sin(i * P2) * 0.31, oben + 0.25, mz + Math.cos(i * P2) * 0.31, i * P2, { w: 0.15, h: 0.24, rahmen: F.sandsteinDunkel });
  kuppel(b, 0, oben + 0.46, mz, 0.38, F.patina, { name: 'dach2', sy: 0.9 });
  wetterfahne(b, 0, oben + 0.78, mz);
  const r1 = schlot(b, -1.15, oben - 0.2, mz - 0.35, 0.95);
  const r2 = schlot(b, 1.15, oben - 0.2, mz - 0.35, 0.95);
  // Dampfkessel der Hausheizung mit Leitung aufs Dach
  kessel(b, 1.52, BODEN, 1.0, 0.26, 0.8, { lebt: true });
  rohrzug(b, [[1.52, BODEN + 1.05, 1.0], [1.52, BODEN + 1.45, 1.0], [1.52, BODEN + 1.45, 0.56], [1.52, BODEN + 2.25, 0.56]]);
  ventil(b, 1.52, BODEN + 1.45, 1.03);
  dampf(b, 1.52, BODEN + 2.25, 0.56, { s: 0.8 });
  buchs(b, -1.3, BODEN, 1.0);
  buchs(b, -1.75, BODEN, 1.0, 0.85);
  // Anschlagtafel
  b.mit(-1.55, BODEN, 1.5, 0.25, () => {
    for (const s of [-1, 1]) b.teil(quader(0.04, 0.7, 0.04), F.eisen, s * 0.3, 0.35, 0);
    b.teil(quader(0.66, 0.4, 0.03), F.holzDunkel, 0, 0.55, 0);
    for (const [px, py, f] of [[-0.18, 0.6, F.creme], [0.12, 0.62, F.creme], [0.14, 0.46, F.sandstein], [-0.14, 0.45, F.creme]] as const) b.teil(quader(0.2, 0.13, 0.01), f, px, py, 0.02);
  });
  for (const s of [-1, 1]) gaslaterne(b, s * 2.05, BODEN, 0.75, 1.5);
  return { rauch: [r1, r2], hoehe: 4.9, anker: { fahne: [2.15, BODEN, 2.05] } };
};

/** Uni = Polytechnikum: Hörsaalbau mit Säulenportal, Observatoriums-Turm mit Kupferkuppel und schwenkendem Fernrohr */
const uni: Bauer = (b) => {
  platz(b, F.rasen);
  weg(b, 0.55, 0.75, 0.95);
  const mz = -0.8;
  const vz = 0.15;
  mauerwerk(b, 3.9, 1.8, 1.9, { z: mz });
  const oben = mansarde(b, 4.02, 2.02, 0.6, BODEN + 1.84, { z: mz, name: 'dach2' });
  for (const fx of [-0.18, 1.72]) fen(b, fx, BODEN + 0.98, vz, 0, { w: 0.36, h: 0.82 });
  for (const fx of [-1.2, 0, 1.2]) fen(b, fx, BODEN + 1.0, mz - 0.95, Math.PI, { h: 0.7 });
  for (const dz of [-0.45, 0.45]) fen(b, 1.95, BODEN + 1.0, mz + dz, P2, { h: 0.7 });
  // Säulenportal
  treppe(b, 0.75, vz + 0.42, 1.5, 2);
  b.teil(quader(1.5, 0.14, 0.44), F.sandsteinDunkel, 0.75, BODEN + 0.07, vz + 0.22);
  tuer(b, 0.75, vz, 0, F.holzDunkel, { w: 0.6, h: 0.95, rahmen: F.sandstein, bogen: true, beschlag: F.messing, stufen: 0, y0: BODEN + 0.14 });
  for (const s of [-1, 1]) {
    b.teil(zylinder(0.075, 0.09, 1.2, 8), F.sandstein, 0.75 + s * 0.58, BODEN + 0.74, vz + 0.36);
    b.teil(quader(0.22, 0.07, 0.22), F.sandstein, 0.75 + s * 0.58, BODEN + 1.37, vz + 0.36);
  }
  b.teil(kasten(1.5, 0.2, 0.5, 0.02), F.sandstein, 0.75, BODEN + 1.5, vz + 0.25);
  b.teil(giebel(1.6, 0.42, 0.5), F.sandstein, 0.75, BODEN + 1.6, vz + 0.25);
  tafel(b, 'POLYTECHNIKUM', 0.75, BODEN + 1.5, vz + 0.51, 0, 1.3, 0.14, F.blau);
  b.mit(0.75, BODEN + 1.76, vz + 0.51, 0, () => zahnrad(b, 0.1, { zaehne: 8, speichen: 2 }));
  // Observatoriums-Turm
  const tx = -1.3;
  const tz = -0.35;
  b.teil(zylinder(0.82, 0.86, 3.0, 14), F.backsteinHell, tx, BODEN + 1.5, tz);
  b.teil(zylinder(0.9, 0.92, 0.24, 14), F.sandsteinDunkel, tx, BODEN + 0.12, tz);
  for (const yy of [1.0, 1.95]) b.teil(zylinder(0.86, 0.86, 0.07, 14), F.sandstein, tx, BODEN + yy, tz);
  for (const yy of [0.5, 0.75, 1.3, 1.6, 2.3, 2.6]) b.teil(zylinder(0.835, 0.845, 0.014, 14), F.fuge, tx, BODEN + yy, tz, { keinSchatten: true });
  for (const a of [-0.75, 0.75]) fen(b, tx + Math.sin(a) * 0.84, BODEN + 1.45, tz + Math.cos(a) * 0.84, a, { w: 0.24, h: 0.5 });
  fen(b, tx, BODEN + 0.62, tz + 0.85, 0, { w: 0.26, h: 0.44 });
  rose(b, tx, BODEN + 2.42, tz + 0.83, 0, 0.27);
  b.teil(zylinder(1.0, 0.86, 0.12, 14), F.sandstein, tx, BODEN + 3.02, tz);
  b.teil(torus(0.96, 0.015), F.messing, tx, BODEN + 3.3, tz, { rx: P2, metall: true });
  for (let i = 0; i < 12; i++) b.teil(quader(0.02, 0.22, 0.02), F.messing, tx + Math.sin((i * Math.PI) / 6) * 0.96, BODEN + 3.19, tz + Math.cos((i * Math.PI) / 6) * 0.96, MS);
  kuppel(b, tx, BODEN + 3.08, tz, 0.84, F.patina, { name: 'dach', knauf: F.messing });
  for (let i = 0; i < 6; i++) b.teil(torus(0.845, 0.014), F.patinaDunkel, tx, BODEN + 3.08, tz, { ry: (i * Math.PI) / 6, name: 'dach2' });
  // Spalt und Fernrohr schwenken gemeinsam
  pendelnd(
    b,
    tx,
    BODEN + 3.08,
    tz,
    (u) => {
      u.teil(quader(0.3, 0.74, 0.07), F.kohle, 0, 0.6, 0.6, { rx: -Math.PI / 4 });
      u.teil(zylinder(0.11, 0.075, 1.0, 8), F.messing, 0, 0.62, 0.52, { rx: 0.7, metall: true });
      u.teil(zylinder(0.125, 0.125, 0.06, 8), F.kupfer, 0, 0.99, 0.83, { rx: 0.7, metall: true });
      u.teil(zylinder(0.09, 0.09, 0.07, 8), F.kupfer, 0, 0.62, 0.52, { rx: 0.7, metall: true });
    },
    { achse: 'y', winkel: 0.7, tempo: 0.22, ry: 0.35 },
  );
  // Dach: Windmesser, Funkenkugel, Schornstein
  b.teil(zylinder(0.015, 0.02, 0.5, 5), F.eisen, 1.45, oben + 0.25, mz);
  drehend(
    b,
    1.45,
    oben + 0.5,
    mz,
    (u) => {
      for (let i = 0; i < 3; i++) {
        const a = (i * 2 * Math.PI) / 3;
        u.teil(quader(0.26, 0.015, 0.015), F.eisen, Math.cos(a) * 0.13, 0, Math.sin(a) * 0.13, { ry: -a });
        u.teil(kugel(0.05, 6, 4), F.messing, Math.cos(a) * 0.26, 0, Math.sin(a) * 0.26, MS);
      }
    },
    { achse: 'y', tempo: 2.4 },
  );
  b.teil(zylinder(0.05, 0.08, 0.5, 6), F.eisen, 0.55, oben + 0.25, mz);
  for (let i = 0; i < 4; i++) b.teil(torus(0.09, 0.02), F.kupfer, 0.55, oben + 0.12 + i * 0.09, mz, { rx: P2, metall: true });
  pulsierend(b, 0.55, oben + 0.6, mz, (u) => u.teil(kugel(0.1, 8, 6), F.gaslicht, 0, 0, 0, LICHT), { von: 0.75, bis: 1.2, tempo: 5 });
  b.licht(0.55, oben + 0.6, mz, 1.5);
  const r = schlot(b, 1.6, oben - 0.2, mz - 0.5, 0.8);
  // Hof: Armillarsphäre, Tafel mit Formeln, Bank
  b.teil(zylinder(0.13, 0.17, 0.5, 8), F.sandstein, -0.2, BODEN + 0.25, 1.25);
  b.teil(zylinder(0.2, 0.2, 0.05, 8), F.sandsteinDunkel, -0.2, BODEN + 0.52, 1.25);
  drehend(
    b,
    -0.2,
    BODEN + 0.85,
    1.25,
    (u) => {
      u.teil(torus(0.26, 0.014), F.messing, 0, 0, 0, MS);
      u.teil(torus(0.26, 0.014), F.messing, 0, 0, 0, { ry: P2, metall: true });
      u.teil(torus(0.26, 0.014), F.messing, 0, 0, 0, { rx: 1.15, metall: true });
      u.teil(kugel(0.09, 8, 6), F.patina, 0, 0, 0);
      u.teil(zylinder(0.008, 0.008, 0.6, 4), F.messing, 0, 0, 0, MS);
    },
    { achse: 'y', tempo: 0.5 },
  );
  b.mit(1.75, BODEN, 1.15, -0.45, () => {
    for (const s of [-1, 1]) b.teil(quader(0.04, 0.95, 0.04), F.holz, s * 0.32, 0.46, -0.06, { rx: -0.14 });
    b.teil(quader(0.04, 0.9, 0.04), F.holz, 0, 0.44, -0.3, { rx: 0.3 });
    b.teil(quader(0.78, 0.5, 0.03), F.gruen, 0, 0.62, 0);
    b.teil(quader(0.84, 0.04, 0.06), F.holzHell, 0, 0.36, 0.02);
    for (const [px, py, pw] of [[-0.12, 0.76, 0.4], [0.05, 0.66, 0.5], [-0.18, 0.56, 0.3], [0.2, 0.47, 0.25]] as const) b.teil(quader(pw, 0.02, 0.006), F.creme, px, py, 0.02, { keinSchatten: true });
    b.teil(torus(0.07, 0.008), F.creme, 0.26, 0.76, 0.02);
  });
  sitzbank(b, -1.3, BODEN, 1.45, 0.2);
  buecher(b, -1.5, BODEN + 0.32, 1.42, 3);
  gaslaterne(b, -2.0, BODEN, 0.95, 1.4);
  gaslaterne(b, 1.95, BODEN, 0.45, 1.4);
  return { rauch: [r], hoehe: 4.7 };
};

/** Bibliothek = Archiv: Kupfer-Tonnendach mit Glasband, Bücherfries, Rohrpost-Röhren und ein Bücheraufzug */
const bibliothek: Bauer = (b) => {
  platz(b);
  weg(b, 0.95, 0, 0.9);
  const mz = -0.55;
  const vz = 0.6;
  mauerwerk(b, 3.1, 2.3, 2.3, { z: mz });
  b.teil(zylinder(1.17, 1.17, 3.04, 14), F.patina, 0, BODEN + 2.32, mz, { rz: P2, sx: 0.6, name: 'dach' });
  for (const s of [-1, 1]) b.teil(halbscheibe(1.2, 0.06, 0.6), F.backsteinDunkel, s * 1.53, BODEN + 2.32, mz, { ry: P2 });
  b.teil(quader(2.6, 0.03, 0.34), glas(), 0, BODEN + 3.02, mz);
  for (let i = -2; i <= 2; i++) b.teil(zylinder(1.19, 1.19, 0.035, 14), F.messing, i * 0.65, BODEN + 2.32, mz, { rz: P2, sx: 0.6, metall: true });
  for (const s of [-1, 1]) rose(b, s * 1.57, BODEN + 2.6, mz, s * P2, 0.22);
  // Fassade: Portal, hohe Fenster, Fries aus Buchrücken
  portal(b, 0, vz, F.holzDunkel, 2, { w: 0.6, h: 0.9 });
  for (const s of [-1, 1]) {
    fen(b, s * 1.05, BODEN + 0.7, vz, 0, { w: 0.5, h: 0.5 });
    for (const fx of [0.5, 1.15]) fen(b, s * fx, BODEN + 1.78, vz, 0, { w: 0.24, h: 0.5 });
    wandlaterne(b, s * 0.55, BODEN + 1.2, vz + 0.02);
    const ruecken = [F.rot, F.gruen, F.blau, F.leder, F.creme];
    for (let i = 0; i < 9; i++) b.teil(quader(0.085, 0.2 + ((i * 7) % 3) * 0.03, 0.05), ruecken[(i * 3 + (s > 0 ? 1 : 0)) % 5]!, s * (0.62 + i * 0.1), BODEN + 1.2 + ((i * 7) % 3) * 0.015, vz + 0.03);
    b.teil(quader(0.95, 0.03, 0.09), F.sandstein, s * 1.02, BODEN + 1.08, vz + 0.04);
    for (const dz of [-0.6, 0.35]) fen(b, s * 1.55, BODEN + 0.85, mz + dz, s * P2, { h: 0.6 });
  }
  tafel(b, 'ARCHIV', 0, BODEN + 1.52, vz + 0.03, 0, 0.8, 0.2);
  // aufgeschlagenes Buch als Wahrzeichen
  b.mit(0, BODEN + 1.98, vz + 0.06, 0, () => {
    b.teil(quader(0.62, 0.36, 0.03), F.leder, 0, 0, 0);
    for (const s of [-1, 1]) {
      b.teil(quader(0.28, 0.32, 0.04), F.creme, s * 0.145, 0, 0.03, { ry: -s * 0.2 });
      for (let i = 0; i < 3; i++) b.teil(quader(0.18, 0.012, 0.006), F.holzDunkel, s * 0.15, 0.08 - i * 0.07, 0.065, { keinSchatten: true });
    }
  });
  // Rohrpost: Leitung über das Dach und Station mit fahrender Büchse
  rohrzug(b, [[-1.6, BODEN + 0.3, 0.2], [-1.6, BODEN + 2.5, 0.2], [-1.0, BODEN + 3.06, 0.2], [1.0, BODEN + 3.06, 0.2], [1.6, BODEN + 2.5, 0.2], [1.6, BODEN + 1.6, 0.2]], 0.05);
  rohrzug(b, [[1.5, BODEN + 1.0, 1.3], [1.5, BODEN + 2.1, 1.3], [1.5, BODEN + 2.1, vz + 0.02]], 0.05);
  b.teil(zylinder(0.15, 0.19, 0.25, 8), F.eisen, 1.5, BODEN + 0.125, 1.3);
  b.teil(zylinder(0.1, 0.1, 0.75, 8), '#d6ebe4', 1.5, BODEN + 0.62, 1.3, { transparent: 0.35, keinSchatten: true });
  for (const yy of [0.26, 1.0]) b.teil(zylinder(0.13, 0.13, 0.05, 8), F.messing, 1.5, BODEN + yy, 1.3, MS);
  b.lebendig(
    1.5,
    BODEN + 0.38,
    1.3,
    (u) => {
      u.teil(zylinder(0.065, 0.065, 0.16, 7), F.kupfer, 0, 0, 0, MS);
      for (const s of [-1, 1]) u.teil(zylinder(0.075, 0.075, 0.03, 7), F.messing, 0, s * 0.08, 0, MS);
    },
    (obj, t) => {
      const k = (t * 0.35) % 1;
      obj.position.y = (k < 0.5 ? k * 2 : 2 - k * 2) ** 2 * 0.5;
    },
  );
  // Bücheraufzug an der rechten Seitenwand
  for (const dz of [-0.2, 0.2]) b.teil(quader(0.03, 2.1, 0.03), F.eisen, 1.6, BODEN + 1.15, mz + 0.3 + dz);
  b.teil(quader(0.05, 0.4, 0.5), F.kohle, 1.56, BODEN + 2.0, mz + 0.3);
  getriebe(b, 1.63, BODEN + 2.32, mz + 0.3, 0.15, 1.2, { ry: P2, zaehne: 8 });
  b.lebendig(
    1.72,
    BODEN + 0.3,
    mz + 0.3,
    (u) => {
      u.teil(quader(0.26, 0.03, 0.42), F.holz, 0, 0, 0);
      buecher(u, 0, 0.015, -0.08, 3);
      buecher(u, 0.02, 0.015, 0.12, 2);
    },
    (obj, t) => void (obj.position.y = (0.5 - 0.5 * Math.cos(t * 0.5)) * 1.55),
  );
  // Lesebank mit Katze, Globus, Bücherkarren
  sitzbank(b, -1.4, BODEN, 1.4, 0.25);
  buecher(b, -1.62, BODEN + 0.32, 1.36, 4);
  kleintier(b, -1.2, 1.45, 'katze', '#d9a05a', { ry: 0.6, y0: BODEN + 0.31 });
  b.teil(zylinder(0.03, 0.09, 0.5, 6), F.holzDunkel, 0.85, BODEN + 0.25, 1.35);
  b.teil(kugel(0.17, 10, 8), F.patina, 0.85, BODEN + 0.66, 1.35);
  b.teil(torus(0.19, 0.012), F.messing, 0.85, BODEN + 0.66, 1.35, { rx: 0.4, metall: true });
  kiste(b, -0.75, BODEN, 1.55, 0.9, F.holz, 0.2);
  buecher(b, -0.75, BODEN + 0.22, 1.55, 3);
  gaslaterne(b, -2.05, BODEN, 0.75, 1.4);
  const r = schlot(b, 0.9, BODEN + 2.6, mz - 0.85, 1.0);
  return { rauch: [r], hoehe: 3.9 };
};

/** Post = Rohrpost- und Telegrafenamt: Schalter mit Markise, Rohrbündel, Telegrafenmast mit winkendem Flügeltelegraf */
const post: Bauer = (b) => {
  platz(b);
  weg(b, 0.6, -1.1, 0.8);
  const mx = -0.5;
  const mz = -0.55;
  const vz = 0.45;
  mauerwerk(b, 2.7, 2.3, 2.0, { x: mx, z: mz });
  const oben = mansarde(b, 2.84, 2.14, 0.7, BODEN + 2.34, { x: mx, z: mz, farbe: F.patina, deckel: F.schiefer });
  gaube(b, mx, BODEN + 2.4, mz + 0.9);
  // Eingang links, Schalter rechts
  portal(b, -1.1, vz, F.rot, 1, { w: 0.5, h: 0.88 });
  b.mit(-1.1, BODEN + 1.42, vz + 0.06, 0, () => {
    b.teil(torus(0.1, 0.028), F.messing, 0, 0, 0, MS);
    b.teil(kegel(0.09, 0.2, 8), F.messing, 0.17, -0.06, 0, { rz: P2, metall: true });
    b.teil(zylinder(0.02, 0.02, 0.1, 6), F.messing, -0.13, -0.04, 0, { rz: P2, metall: true });
  });
  fenster(b, 0, BODEN + 0.95, vz, 0, { w: 0.95, h: 0.62, rahmen: F.sandstein, kreuz: true });
  b.teil(quader(1.15, 0.05, 0.22), F.holz, 0, BODEN + 0.58, vz + 0.1);
  for (const s of [-1, 1]) b.teil(quader(0.04, 0.2, 0.04), F.eisen, s * 0.5, BODEN + 0.47, vz + 0.12, { rx: -0.5 });
  b.teil(quader(0.34, 0.06, 0.02), F.messing, 0, BODEN + 0.42, vz + 0.02, MS);
  b.teil(quader(0.26, 0.02, 0.022), F.kohle, 0, BODEN + 0.42, vz + 0.025);
  markise(b, 0, BODEN + 1.5, vz + 0.02, 1.2, 0.5);
  for (const fx of [-1.1, -0.2, 0.55]) fenster(b, mx + fx + 0.25, BODEN + 1.82, vz, 0, { w: 0.28, h: 0.34, rahmen: F.sandstein, kreuz: true, bank: true });
  tafel(b, 'TELEGRAFENAMT', mx, BODEN + 2.12, vz + 0.03, 0, 1.7, 0.15, F.rot);
  for (const dz of [-0.45, 0.45]) fen(b, mx - 1.35, BODEN + 1.0, mz + dz, -P2, { h: 0.6 });
  haengeschild(b, 'POST', mx - 1.2, BODEN + 1.72, vz, F.rot);
  wandlaterne(b, -0.62, BODEN + 1.2, vz + 0.02);
  // Rohrbündel der Rohrpost: vom Empfangskasten die Wand hinauf und hinüber zum Mast
  b.teil(kasten(0.5, 0.36, 0.24, 0.02), F.messing, 0.62, BODEN + 0.42, vz + 0.13, MS);
  nieten(b, [0.42, BODEN + 0.56, vz + 0.26], [0.82, BODEN + 0.56, vz + 0.26], 5);
  b.teil(quader(0.3, 0.12, 0.02), F.kohle, 0.62, BODEN + 0.4, vz + 0.255);
  for (let i = 0; i < 3; i++) {
    const rx = 0.5 + i * 0.12;
    const ry = BODEN + 2.55 + i * 0.12;
    rohrzug(b, [[rx, BODEN + 0.6, vz + 0.1], [rx, ry, vz + 0.1], [1.55, ry, vz + 0.1], [1.55, ry, -0.3]], 0.04, i === 1 ? F.messing : F.kupfer);
  }
  // Telegrafenmast
  const tx = 1.55;
  const tz = -0.5;
  b.teil(kasten(0.6, 0.2, 0.6, 0.03), F.sandsteinDunkel, tx, BODEN + 0.1, tz);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) rohr(b, [tx + sx * 0.22, BODEN + 0.2, tz + sz * 0.22], [tx + sx * 0.06, BODEN + 3.5, tz + sz * 0.06], 0.025, F.eisen);
  for (let i = 0; i < 5; i++) {
    const y0 = BODEN + 0.3 + i * 0.62;
    const k = 0.22 - (i * 0.62 * 0.16) / 3.3;
    rohr(b, [tx - k, y0, tz + k], [tx + k, y0 + 0.55, tz + k], 0.012, F.eisen);
    rohr(b, [tx + k, y0, tz - k], [tx + k, y0 + 0.55, tz + k], 0.012, F.eisen);
  }
  for (const yy of [2.75, 3.1]) {
    b.teil(quader(1.0, 0.05, 0.05), F.holzDunkel, tx, BODEN + yy, tz);
    for (const dx of [-0.45, -0.25, 0.25, 0.45]) b.teil(zylinder(0.025, 0.03, 0.08, 6), F.creme, tx + dx, BODEN + yy + 0.06, tz);
    for (const dx of [-0.45, -0.25]) rohr(b, [tx + dx, BODEN + yy + 0.1, tz], [mx + 0.6, oben + 0.35, mz], 0.006, F.kohle);
  }
  b.teil(zylinder(0.02, 0.02, 0.5, 5), F.eisen, mx + 0.6, oben + 0.2, mz);
  b.teil(zylinder(0.035, 0.035, 0.8, 6), F.eisen, tx, BODEN + 3.85, tz);
  for (const [dy, tempo, f] of [[3.75, 0.9, F.rot], [4.15, 1.3, F.creme]] as const)
    pendelnd(b, tx, BODEN + dy, tz + 0.05, (u) => {
      u.teil(quader(0.55, 0.08, 0.025), f, 0.26, 0, 0);
      u.teil(quader(0.12, 0.14, 0.025), F.kohle, 0.5, 0, 0);
    }, { achse: 'z', winkel: 0.85, tempo });
  b.teil(kugel(0.06, 8, 6), F.gaslicht, tx, BODEN + 4.3, tz, LICHT);
  b.licht(tx, BODEN + 4.3, tz, 1.8);
  kleintier(b, tx + 0.35, tz, 'taube', '#c9c9cf', { y0: BODEN + 3.12, ry: 2.4 });
  kleintier(b, 0.9, 1.65, 'taube', '#a9aab4', { y0: BODEN, ry: 0.5 });
  // Briefsäule, Pakete, Postsäcke, Sackkarre
  b.teil(zylinder(0.15, 0.17, 0.75, 10), F.rot, -0.15, BODEN + 0.375, 1.45);
  b.teil(halbkugel(0.17, 10), F.rot, -0.15, BODEN + 0.75, 1.45, { sy: 0.6 });
  b.teil(zylinder(0.16, 0.16, 0.04, 10), F.messing, -0.15, BODEN + 0.62, 1.45, MS);
  b.teil(quader(0.16, 0.025, 0.02), F.kohle, -0.15, BODEN + 0.54, 1.6);
  kiste(b, 1.3, BODEN, 1.15, 1.1, F.holzHell, 0.2);
  kiste(b, 1.65, BODEN, 1.3, 0.9, F.holz, 0.7);
  kiste(b, 1.38, BODEN + 0.27, 1.18, 0.75, F.holzHell, 0.5);
  sack(b, 0.6, BODEN, 1.3, F.creme, 1.0);
  sack(b, 0.38, BODEN, 1.55, F.sandstein, 0.85);
  b.mit(1.95, BODEN, 0.75, -0.3, () => {
    b.teil(quader(0.04, 0.9, 0.04), F.eisen, -0.12, 0.45, 0, { rx: -0.25 });
    b.teil(quader(0.04, 0.9, 0.04), F.eisen, 0.12, 0.45, 0, { rx: -0.25 });
    b.teil(quader(0.3, 0.03, 0.2), F.eisen, 0, 0.05, 0.2);
    rad(b, -0.17, 0.09, 0.1, 0.09, F.eisen, { speichen: 2 });
  });
  const r = schlot(b, mx - 0.75, oben - 0.2, mz - 0.3, 0.85);
  return { rauch: [r], hoehe: 4.6 };
};

/** Marktstand: Eisengestell, gestreiftes Tuch ('dach'), Ware und Laterne */
function marktstand(b: Bausatz, x: number, z: number, ry: number, f1: string, ware: 'obst' | 'uhren' | 'flaschen') {
  b.mit(x, BODEN, z, ry, () => {
    for (const [sx, sz] of [[-0.52, -0.3], [0.52, -0.3], [-0.52, 0.32], [0.52, 0.32]] as const) b.teil(quader(0.04, sz < 0 ? 1.4 : 1.15, 0.04), F.eisen, sx, sz < 0 ? 0.7 : 0.575, sz);
    b.teil(quader(1.12, 0.06, 0.66), F.holz, 0, 0.5, 0);
    b.teil(quader(1.1, 0.3, 0.02), F.holzDunkel, 0, 0.33, 0.33);
    for (let i = 0; i < 6; i++) {
      b.teil(quader(0.2, 0.035, 0.92), i % 2 ? f1 : F.creme, -0.5 + i * 0.2, 1.3, 0.02, { rx: 0.27, name: i % 2 ? 'dach' : 'dach2' });
      b.teil(kugel(0.1, 6, 4), i % 2 ? f1 : F.creme, -0.5 + i * 0.2, 1.14, 0.46, { sz: 0.15, sy: 0.9, name: i % 2 ? 'dach' : 'dach2' });
    }
    b.teil(zylinder(0.05, 0.035, 0.1, 6), F.gaslicht, 0.4, 1.0, 0.36, LICHT);
    b.teil(zylinder(0.006, 0.006, 0.14, 4), F.eisen, 0.4, 1.12, 0.36);
    b.licht(0.4, 1.0, 0.36, 1.3);
    if (ware === 'obst') {
      const obst = [F.rot, '#d9a441', F.rasen];
      for (let k = 0; k < 3; k++) {
        b.teil(quader(0.3, 0.08, 0.5), F.holzHell, -0.36 + k * 0.36, 0.57, 0, { rx: 0.12 });
        for (let i = 0; i < 6; i++) b.teil(kugel(0.055, 6, 5), obst[k]!, -0.43 + k * 0.36 + (i % 2) * 0.13, 0.65, -0.16 + Math.floor(i / 2) * 0.16);
      }
    } else if (ware === 'uhren') {
      for (let i = 0; i < 3; i++) {
        b.teil(zylinder(0.09, 0.09, 0.05, 10), F.creme, -0.36 + i * 0.3, 0.64, -0.12, { rx: P2 - 0.3 });
        b.teil(torus(0.09, 0.016), F.messing, -0.36 + i * 0.3, 0.645, -0.1, { rx: -0.3, metall: true });
        b.teil(quader(0.012, 0.07, 0.01), F.kohle, -0.36 + i * 0.3, 0.67, -0.085, { rx: -0.3, rz: i * 1.3 });
      }
      for (const [gx, gz, gr] of [[-0.3, 0.16, 0.09], [-0.05, 0.18, 0.07], [0.2, 0.14, 0.1]] as const) b.mit(gx, 0.55, gz, 0, () => zahnrad(b, gr, { liegend: true, zaehne: 8, speichen: 2 }));
      b.teil(quader(0.12, 0.22, 0.1), F.holzDunkel, 0.42, 0.64, -0.1);
      b.teil(zylinder(0.04, 0.04, 0.012, 8), F.creme, 0.42, 0.7, -0.045, { rx: P2 });
    } else {
      const fl = [F.gruen, F.kupfer, F.blau, F.gruen, F.rot];
      for (let i = 0; i < 8; i++) {
        b.teil(zylinder(0.04, 0.045, 0.16, 6), fl[i % 5]!, -0.42 + (i % 4) * 0.2, 0.61, -0.14 + Math.floor(i / 4) * 0.22, { glanz: true });
        b.teil(zylinder(0.015, 0.02, 0.07, 5), fl[i % 5]!, -0.42 + (i % 4) * 0.2, 0.72, -0.14 + Math.floor(i / 4) * 0.22, { glanz: true });
      }
      b.teil(kugel(0.07, 6, 5), F.messing, 0.42, 0.6, 0.1, MS);
    }
    kiste(b, 0.76, 0, 0.05, 0.8, F.holzHell);
  });
}

/** Marktplatz: Dampf-Brunnen mit drehendem Zahnrad, drei Stände, Litfaßsäule, Drehorgel, Wimpelkette */
const marktplatz: Bauer = (b) => {
  grundplatte(b, { rand: F.pflaster, flaeche: F.pflasterHell, kante: F.pflasterDunkel, fugen: F.pflaster, platten: 10 });
  const bz = 0.15;
  b.teil(zylinder(1.05, 1.05, 0.014, 16), F.sandsteinDunkel, 0, BODEN + 0.012, bz, { keinSchatten: true });
  b.teil(zylinder(0.9, 0.9, 0.016, 16), F.pflaster, 0, BODEN + 0.014, bz, { keinSchatten: true });
  b.mit(0, BODEN, bz, 0, () => {
    b.teil(zylinder(0.62, 0.68, 0.3, 8), F.sandstein, 0, 0.15, 0);
    b.teil(torus(0.6, 0.05), F.sandsteinDunkel, 0, 0.3, 0, { rx: P2 });
    b.teil(zylinder(0.55, 0.55, 0.02, 8), F.wasser, 0, 0.3, 0, { glanz: true, keinSchatten: true });
    b.teil(zylinder(0.15, 0.2, 0.5, 8), F.kupfer, 0, 0.5, 0, MS);
    b.teil(kugel(0.25, 10, 8), F.kupfer, 0, 0.92, 0, MS);
    for (const yy of [0.8, 1.04]) b.teil(zylinder(0.235, 0.235, 0.04, 10), F.messing, 0, yy, 0, MS);
    for (let i = 0; i < 8; i++) b.teil(kugel(0.02, 5, 4), F.messing, Math.cos((i * Math.PI) / 4) * 0.25, 0.92, Math.sin((i * Math.PI) / 4) * 0.25, MS);
    manometer(b, 0, 0.94, 0.24, 0, 0.07);
    for (let i = 0; i < 4; i++) {
      const c = Math.cos(i * P2 + 0.785);
      const s = Math.sin(i * P2 + 0.785);
      rohr(b, [c * 0.2, 0.88, s * 0.2], [c * 0.42, 0.8, s * 0.42], 0.03, F.messing);
    }
    b.teil(zylinder(0.3, 0.1, 0.1, 8), F.messing, 0, 1.18, 0, MS);
    b.teil(zylinder(0.03, 0.03, 0.4, 6), F.eisen, 0, 1.36, 0);
    abzug(b, 0, 1.5, 0, 0.2);
    // Wasserbögen pulsieren gemeinsam
    pulsierend(
      b,
      0,
      0.3,
      0,
      (u) => {
        for (let i = 0; i < 4; i++) {
          const c = Math.cos(i * P2 + 0.785);
          const s = Math.sin(i * P2 + 0.785);
          rohr(u, [c * 0.42, 0.5, s * 0.42], [c * 0.5, 0, s * 0.5], 0.022, F.wasser);
          u.teil(kugel(0.04, 6, 4), F.wasser, c * 0.5, 0.02, s * 0.5, { sy: 0.4 });
        }
      },
      { von: 0.88, bis: 1.04, tempo: 6, nurY: true },
    );
    getriebe(b, 0, 1.32, 0, 0.3, 0.6, { liegend: true, zaehne: 10 });
    dampf(b, 0, 1.78, 0, { s: 0.9 });
  });
  marktstand(b, -1.25, -1.2, 0, F.rot, 'obst');
  marktstand(b, 1.2, -1.2, 0, F.gruen, 'uhren');
  marktstand(b, -1.5, 0.7, P2, F.blau, 'flaschen');
  // Litfaßsäule mit Kupferhaube
  b.mit(1.6, BODEN, 0.35, 0, () => {
    b.teil(zylinder(0.27, 0.3, 0.12, 10), F.sandsteinDunkel, 0, 0.06, 0);
    b.teil(zylinder(0.24, 0.24, 1.15, 10), F.creme, 0, 0.7, 0);
    for (let i = 0; i < 5; i++) b.teil(quader(0.2, 0.28 + (i % 2) * 0.1, 0.012), [F.rot, F.blau, F.sandstein, F.gruen, F.leder][i]!, Math.sin(i * 1.26) * 0.24, 0.6 + (i % 3) * 0.2, Math.cos(i * 1.26) * 0.24, { ry: i * 1.26 });
    b.teil(zylinder(0.29, 0.29, 0.06, 10), F.eisen, 0, 1.3, 0);
    b.teil(kegel(0.3, 0.3, 10), F.patina, 0, 1.48, 0);
    b.teil(kugel(0.04, 6, 5), F.messing, 0, 1.65, 0, MS);
  });
  // Drehorgel auf Rädern, die Kurbel dreht sich
  b.mit(1.7, BODEN, 1.3, -0.5, () => {
    b.teil(kasten(0.5, 0.36, 0.3, 0.03), F.holz, 0, 0.42, 0);
    b.teil(quader(0.44, 0.2, 0.012), F.rot, 0, 0.44, 0.155);
    for (let i = 0; i < 6; i++) b.teil(zylinder(0.018, 0.018, 0.14 + i * 0.025, 5), F.messing, -0.19 + i * 0.075, 0.67 + i * 0.012, 0, MS);
    for (const s of [-1, 1]) rad(b, -0.05, 0.16, s * 0.18, 0.16, F.holzDunkel, { speichen: 3 });
    b.teil(quader(0.04, 0.24, 0.04), F.holzDunkel, 0.2, 0.12, 0);
    drehend(b, 0.27, 0.45, 0, (u) => {
      u.teil(quader(0.02, 0.14, 0.02), F.eisen, 0, 0.06, 0);
      u.teil(zylinder(0.018, 0.018, 0.08, 5), F.messing, 0.04, 0.12, 0, { rz: P2, metall: true });
    }, { achse: 'x', tempo: 3 });
  });
  // Wimpelkette zwischen den Laternen hinten
  for (const s of [-1, 1]) gaslaterne(b, s * 2.0, BODEN, -2.0, 1.6);
  rohr(b, [-2.0, BODEN + 1.72, -2.0], [2.0, BODEN + 1.72, -2.0], 0.008, F.kohle);
  wehend(
    b,
    0,
    BODEN + 1.72,
    -2.0,
    (u) => {
      for (let i = 0; i < 13; i++) u.teil(kegel(0.09, 0.2, 3), i % 2 ? F.rot : F.creme, -1.8 + i * 0.3, -0.11, 0, { rz: Math.PI, sz: 0.2 });
    },
    { staerke: 0.3, tempo: 2.2 },
  );
  kleintier(b, 0.75, 1.15, 'taube', '#a9aab4', { y0: BODEN, ry: 1.2 });
  kleintier(b, -0.55, 1.35, 'taube', '#c9c9cf', { y0: BODEN, ry: -0.6 });
  fass(b, 0.3, BODEN, -1.85, 0.9, F.holz, F.eisen);
  sack(b, -0.2, BODEN, -1.8, '#c8b48a', 0.9);
  return { rauch: [V(0, BODEN + 1.95, bz)], hoehe: 2.7, anker: { tafel: { pos: [1.05, BODEN, 2.2], ry: -0.12 } } };
};

/** Corpshaus = Gentlemen-Club mit Dampfbrauerei: getäfeltes Obergeschoss, Erker mit Farben, kupferner Sudkessel */
const corpshaus: Bauer = (b) => {
  platz(b);
  weg(b, 0.6, -0.45, 0.8);
  const mx = -0.45;
  const mz = -0.55;
  const vz = 0.45;
  mauerwerk(b, 3.0, 1.15, 2.0, { x: mx, z: mz, gesims: false });
  b.teil(kasten(3.16, 0.1, 2.16, 0.02), F.holzDunkel, mx, BODEN + 1.18, mz);
  b.teil(kasten(3.1, 0.98, 2.1, 0.03), F.gruen, mx, BODEN + 1.7, mz);
  for (let i = 0; i <= 10; i++) b.teil(quader(0.04, 0.96, 0.02), F.holzDunkel, mx - 1.5 + i * 0.3, BODEN + 1.7, mz + 1.06);
  for (const s of [-1, 1]) for (let i = 0; i <= 6; i++) b.teil(quader(0.02, 0.96, 0.04), F.holzDunkel, mx + s * 1.56, BODEN + 1.7, mz - 0.99 + i * 0.33);
  satteldach(b, 3.1, 2.1, 1.0, BODEN + 2.19, F.schiefer, { x: mx, z: mz, giebel: F.gruen, ueberstand: 0.2, first: F.patinaDunkel });
  for (const s of [-1, 1]) rose(b, mx + s * 1.56, BODEN + 2.55, mz, s * P2, 0.2);
  // Erdgeschoss: Tür, Butzenfenster
  portal(b, mx, vz, F.holzDunkel, 1, { w: 0.54, h: 0.86 });
  for (const s of [-1, 1]) {
    fenster(b, mx + s * 0.98, BODEN + 0.66, vz, 0, { w: 0.6, h: 0.46, rahmen: F.holzDunkel, kreuz: true, bank: true });
    wandlaterne(b, mx + s * 0.45, BODEN + 0.98, vz + 0.02);
    fenster(b, mx + s * 1.08, BODEN + 1.72, mz + 1.06, 0, { w: 0.3, h: 0.42, rahmen: F.creme, kreuz: true, bank: true });
  }
  fen(b, mx - 1.5, BODEN + 0.7, mz, -P2, { h: 0.44 });
  // Erker mit Kupferhaube und den Farben des Hauses
  b.teil(kasten(0.95, 0.9, 0.34, 0.02), F.creme, mx, BODEN + 1.72, mz + 1.2);
  b.teil(stumpf(1.0, 0.4, 0.14, 0.7), F.holzDunkel, mx, BODEN + 1.2, mz + 1.2, { rx: Math.PI });
  for (const dx of [-0.28, 0, 0.28]) fenster(b, mx + dx, BODEN + 1.75, mz + 1.37, 0, { w: 0.2, h: 0.5, rahmen: F.holzDunkel });
  b.teil(stumpf(1.05, 0.44, 0.3, 0.5), F.patina, mx, BODEN + 2.32, mz + 1.2, { name: 'dach2' });
  b.teil(zylinder(0.015, 0.02, 0.9, 5), F.eisen, mx, BODEN + 2.9, mz + 1.2);
  b.teil(kugel(0.035, 6, 5), F.messing, mx, BODEN + 3.37, mz + 1.2, MS);
  wehend(
    b,
    mx,
    BODEN + 3.3,
    mz + 1.2,
    (u) => {
      for (const [i, f] of [F.gruen, F.creme, F.rot].entries()) u.teil(quader(0.5, 0.1, 0.015), f, 0.26, -0.05 - i * 0.1, 0);
    },
    { achse: 'y', staerke: 0.35, tempo: 2.4 },
  );
  haengeschild(b, 'CLUB', mx - 1.25, BODEN + 1.0, vz);
  // Brauerei: Sudkessel auf gemauertem Ofen, Gärtank, Fässer
  const kx = 1.72;
  const kz = -0.45;
  b.teil(zylinder(0.55, 0.6, 0.5, 10), F.backsteinDunkel, kx, BODEN + 0.25, kz);
  b.teil(quader(0.26, 0.22, 0.04), F.kohle, kx, BODEN + 0.2, kz + 0.58);
  b.teil(quader(0.18, 0.12, 0.02), F.glut, kx, BODEN + 0.18, kz + 0.6, LICHT);
  b.licht(kx, BODEN + 0.25, kz + 0.65, 1.4);
  b.teil(kugel(0.56, 12, 8), F.kupfer, kx, BODEN + 0.85, kz, { sy: 0.8, metall: true });
  for (const yy of [0.62, 1.08]) b.teil(zylinder(yy < 1 ? 0.52 : 0.44, yy < 1 ? 0.52 : 0.44, 0.05, 12), F.messing, kx, BODEN + yy, kz, MS);
  b.teil(zylinder(0.13, 0.3, 0.55, 8), F.kupfer, kx, BODEN + 1.5, kz, MS);
  const rk = abzug(b, kx, BODEN + 1.75, kz, 1.1);
  dampf(b, kx, BODEN + 2.95, kz, { s: 1.1, tempo: 0.4 });
  manometer(b, kx, BODEN + 0.9, kz + 0.55, 0, 0.1, true);
  rohrzug(b, [[kx - 0.5, BODEN + 0.9, kz], [1.15, BODEN + 0.9, kz], [1.15, BODEN + 0.9, kz + 0.3]], 0.045);
  ventil(b, 1.3, BODEN + 0.9, kz + 0.03);
  getriebe(b, 1.07, BODEN + 1.75, mz - 0.4, 0.26, 0.8, { ry: P2, zaehne: 10 });
  getriebe(b, 1.07, BODEN + 1.42, mz - 0.02, 0.2, -1.04, { ry: P2, zaehne: 8, farbe: F.kupfer });
  kessel(b, 1.8, BODEN, 0.75, 0.24, 0.65, { farbe: F.messing, ry: -0.5 });
  rohrzug(b, [[1.8, BODEN + 0.9, 0.75], [1.8, BODEN + 1.25, 0.75], [1.8, BODEN + 1.25, kz + 0.5]], 0.035);
  fass(b, 1.1, BODEN, 1.3, 1.0, F.holz, F.eisen);
  fass(b, 1.42, BODEN, 1.5, 1.0, F.holzHell, F.eisen);
  fass(b, 1.25, BODEN + 0.34, 1.4, 0.9, F.holz, F.eisen);
  // Biergarten
  b.mit(-1.5, BODEN, 1.3, 0.2, () => {
    b.teil(zylinder(0.36, 0.36, 0.05, 10), F.holzHell, 0, 0.44, 0);
    b.teil(zylinder(0.04, 0.05, 0.42, 6), F.eisen, 0, 0.21, 0);
    b.teil(zylinder(0.18, 0.2, 0.03, 8), F.eisen, 0, 0.015, 0);
    for (const [sx, sz] of [[-0.5, 0.1], [0.42, -0.3], [0.2, 0.5]] as const) {
      b.teil(zylinder(0.13, 0.13, 0.05, 8), F.leder, sx, 0.28, sz);
      b.teil(zylinder(0.03, 0.05, 0.26, 5), F.eisen, sx, 0.13, sz);
    }
    for (const [hx, hz] of [[-0.15, 0.05], [0.14, -0.1], [0.05, 0.2]] as const) {
      b.teil(zylinder(0.045, 0.04, 0.11, 7), F.holzHell, hx, 0.52, hz, { glanz: true });
      b.teil(zylinder(0.047, 0.047, 0.025, 7), F.creme, hx, 0.585, hz);
    }
  });
  kleintier(b, -0.95, 1.6, 'hund', '#8a5a3a', { ry: 0.4, y0: BODEN });
  const rs = schlot(b, mx - 0.95, BODEN + 2.6, mz - 0.4, 1.0);
  return { rauch: [rk, rs], hoehe: 4.0 };
};

/** Bank = Tresor-Bank: Sandstein-Sockel, Säulen, flache Kupferkuppel und die runde Panzertür mit drehendem Handrad */
const bank: Bauer = (b) => {
  platz(b);
  const mz = -0.5;
  const vz = 0.65;
  b.teil(kasten(3.1, 0.9, 2.4, 0.03), F.sandsteinDunkel, 0, BODEN + 0.45, mz);
  for (const yy of [0.3, 0.6]) b.teil(quader(3.12, 0.02, 2.42), F.pflasterDunkel, 0, BODEN + yy, mz, { keinSchatten: true });
  mauerwerk(b, 3.0, 1.65, 2.3, { z: mz, y0: BODEN + 0.88, sockel: false, fries: false });
  b.teil(kasten(3.2, 0.2, 2.5, 0.02), F.sandstein, 0, BODEN + 2.63, mz);
  kuppel(b, 0, BODEN + 2.73, mz, 1.05, F.patina, { sy: 0.55, name: 'dach', knauf: F.messing });
  for (let i = 0; i < 8; i++) b.teil(torus(1.055, 0.014), F.patinaDunkel, 0, BODEN + 2.73, mz, { ry: (i * Math.PI) / 8, sy: 0.55, name: 'dach2' });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.teil(quader(0.2, 0.3, 0.2), F.sandstein, sx * 1.48, BODEN + 2.88, mz + sz * 1.13);
    b.teil(kugel(0.09, 8, 6), F.messing, sx * 1.48, BODEN + 3.1, mz + sz * 1.13, MS);
  }
  // Portikus
  b.teil(kasten(3.1, 0.14, 0.75, 0.02), F.sandsteinDunkel, 0, BODEN + 0.07, vz + 0.35);
  b.teil(quader(3.3, 0.07, 0.2), F.sandsteinDunkel, 0, BODEN + 0.035, vz + 0.8);
  for (const sx of [-1.38, -0.82, 0.82, 1.38]) {
    b.teil(quader(0.26, 0.1, 0.26), F.sandstein, sx, BODEN + 0.19, vz + 0.45);
    b.teil(zylinder(0.095, 0.115, 2.05, 10), F.sandstein, sx, BODEN + 1.26, vz + 0.45);
    b.teil(quader(0.28, 0.1, 0.28), F.sandstein, sx, BODEN + 2.33, vz + 0.45);
  }
  b.teil(kasten(3.1, 0.26, 0.6, 0.02), F.sandstein, 0, BODEN + 2.5, vz + 0.3);
  b.teil(giebel(3.1, 0.5, 0.6), F.sandstein, 0, BODEN + 2.63, vz + 0.3);
  tafel(b, 'BANK', 0, BODEN + 2.5, vz + 0.61, 0, 1.0, 0.18);
  b.teil(zylinder(0.15, 0.15, 0.04, 12), F.messing, 0, BODEN + 2.82, vz + 0.61, { rx: P2, metall: true });
  // Panzertür
  b.mit(0, BODEN + 1.02, vz, 0, () => {
    b.teil(zylinder(0.76, 0.76, 0.1, 16), F.eisen, 0, 0, 0.03, { rx: P2 });
    b.teil(zylinder(0.64, 0.64, 0.14, 16), F.eisenHell, 0, 0, 0.1, { rx: P2, metall: true });
    b.teil(torus(0.64, 0.04), F.messing, 0, 0, 0.17, MS);
    b.teil(torus(0.4, 0.02), F.messing, 0, 0, 0.175, MS);
    for (let i = 0; i < 12; i++) b.teil(kugel(0.03, 6, 4), F.messing, Math.cos((i * Math.PI) / 6) * 0.53, Math.sin((i * Math.PI) / 6) * 0.53, 0.175, MS);
    for (let i = 0; i < 4; i++) b.teil(quader(1.22, 0.05, 0.03), F.eisen, 0, 0, 0.18, { rz: (i * Math.PI) / 4 + 0.39 });
    for (const sy of [-1, 1]) b.teil(quader(0.16, 0.22, 0.14), F.eisen, -0.72, sy * 0.3, 0.1);
    drehend(
      b,
      0,
      0,
      0.26,
      (u) => {
        u.teil(torus(0.22, 0.028), F.messing, 0, 0, 0, MS);
        for (let i = 0; i < 3; i++) u.teil(quader(0.44, 0.03, 0.03), F.messing, 0, 0, 0, { rz: (i * Math.PI) / 3, metall: true });
        u.teil(kugel(0.06, 8, 6), F.kupfer, 0, 0, 0.02, MS);
      },
      { tempo: 0.4 },
    );
  });
  // Schließwerk über der Tür, Druckanzeige
  getriebe(b, -0.2, BODEN + 2.08, vz + 0.06, 0.2, 0.7, { zaehne: 9 });
  getriebe(b, 0.15, BODEN + 2.12, vz + 0.06, 0.15, -0.93, { zaehne: 7, farbe: F.kupfer });
  manometer(b, 0.5, BODEN + 2.05, vz + 0.01, 0, 0.1, true);
  // vergitterte Fenster
  for (const s of [-1, 1]) {
    fen(b, s * 1.1, BODEN + 1.55, vz, 0, { w: 0.3, h: 0.5, kreuz: false });
    for (let i = -1; i <= 1; i++) b.teil(quader(0.02, 0.72, 0.02), F.eisen, s * 1.1 + i * 0.09, BODEN + 1.6, vz + 0.07);
    for (const dz of [-0.55, 0.45]) {
      fen(b, s * 1.5, BODEN + 1.6, mz + dz, s * P2, { w: 0.28, h: 0.46, kreuz: false });
      for (let i = -1; i <= 1; i++) b.teil(quader(0.02, 0.66, 0.02), F.eisen, s * 1.57, BODEN + 1.65, mz + dz + i * 0.09);
    }
    gaslaterne(b, s * 2.0, BODEN, 1.5, 1.45);
  }
  // Geldkassette mit Münzen, Barren auf der Palette
  b.mit(1.45, BODEN, 1.62, -0.4, () => {
    b.teil(kasten(0.44, 0.26, 0.3, 0.02), F.eisen, 0, 0.13, 0);
    b.teil(kasten(0.44, 0.07, 0.3, 0.02), F.eisen, 0, 0.38, -0.15, { rx: -1.0 });
    b.teil(quader(0.38, 0.04, 0.24), F.messing, 0, 0.26, 0, MS);
    for (const s of [-1, 1]) b.teil(quader(0.04, 0.27, 0.31), F.messing, s * 0.15, 0.135, 0, MS);
    muenzen(b, 0.34, 0, 0.1, 5);
    muenzen(b, 0.42, 0, -0.06, 3);
    muenzen(b, 0.33, 0, 0.24, 2);
  });
  b.mit(-1.5, BODEN, 1.6, 0.3, () => {
    b.teil(quader(0.5, 0.05, 0.36), F.holz, 0, 0.025, 0);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 3 - r; i++) b.teil(quader(0.13, 0.06, 0.26), F.messing, -0.15 + i * 0.15 + r * 0.075, 0.08 + r * 0.062, 0, MS);
  });
  sack(b, -1.0, BODEN, 1.65, F.sandstein, 0.8);
  const r = abzug(b, 1.25, BODEN + 2.73, mz - 0.75, 0.6);
  return { rauch: [r], hoehe: 3.9 };
};

/** Börse = Ticker-Börse: Halle mit Kupfertonne und Glaslünette, Kurs-Zeiger, Anzeigetafel, Ticker mit Papierstreifen */
const boerse: Bauer = (b) => {
  platz(b);
  const mz = -0.55;
  const vz = 0.5;
  mauerwerk(b, 3.2, 2.0, 2.1, { z: mz, farbe: F.backsteinHell });
  b.teil(zylinder(1.62, 1.62, 2.04, 16), F.patina, 0, BODEN + 2.02, mz, { rx: P2, sx: 1, sz: 0.55, name: 'dach' });
  for (let i = -2; i <= 1; i++) b.teil(zylinder(1.635, 1.635, 0.04, 16), F.messing, 0, BODEN + 2.02, mz + 0.15 + i * 0.5, { rx: P2, sz: 0.55, metall: true });
  b.teil(quader(0.5, 0.03, 1.7), glas(), 0, BODEN + 2.905, mz);
  // Lünette mit Strahlen und dem großen Kurs-Zeiger
  b.teil(halbscheibe(1.64, 0.12, 0.55), F.sandstein, 0, BODEN + 2.02, vz - 0.04);
  b.teil(halbscheibe(1.4, 0.04, 0.55), glas(), 0, BODEN + 2.04, vz + 0.03);
  for (let i = 1; i < 6; i++) {
    const a = (i * Math.PI) / 6;
    rohr(b, [0, BODEN + 2.06, vz + 0.06], [Math.cos(a) * 1.4, BODEN + 2.04 + Math.sin(a) * 1.4 * 0.55, vz + 0.06], 0.015, F.messing);
  }
  manometer(b, 0, BODEN + 2.36, vz + 0.06, 0, 0.3, true);
  // Bögen, Pfeiler, Portal
  for (const s of [-1, 1]) {
    fen(b, s * 1.05, BODEN + 0.86, vz, 0, { w: 0.58, h: 0.72 });
    b.teil(quader(0.14, 1.9, 0.07), F.sandstein, s * 0.52, BODEN + 1.0, vz + 0.02);
    b.teil(quader(0.14, 1.9, 0.07), F.sandstein, s * 1.5, BODEN + 1.0, vz + 0.02);
    wandlaterne(b, s * 0.52, BODEN + 1.1, vz + 0.05);
    for (const dz of [-0.5, 0.45]) fen(b, s * 1.6, BODEN + 1.0, mz + dz, s * P2, { h: 0.7 });
    getriebe(b, s * 1.38, BODEN + 1.74, vz + 0.07, 0.15, s * 0.9, { zaehne: 8, farbe: s < 0 ? F.messing : F.kupfer });
  }
  portal(b, 0, vz, F.holzDunkel, 2, { w: 0.62, h: 0.95 });
  // Anzeigetafel: Klappziffern und Pfeile
  b.mit(0, BODEN + 1.74, vz + 0.03, 0, () => {
    b.teil(kasten(2.3, 0.4, 0.07, 0.02), F.kohle, 0, 0, 0);
    for (const s of [-1, 1]) b.teil(quader(2.32, 0.025, 0.03), F.messing, 0, s * 0.2, 0.04, MS);
    for (let r = 0; r < 3; r++) {
      const y = 0.11 - r * 0.11;
      b.teil(quader(0.5, 0.075, 0.012), F.creme, -0.8, y, 0.04);
      for (let i = 0; i < 4; i++) b.teil(quader(0.11, 0.075, 0.012), F.sandstein, -0.42 + i * 0.13, y, 0.04);
      for (let i = 0; i < 4; i++) b.teil(quader(0.11, 0.075, 0.012), F.creme, 0.22 + i * 0.13, y, 0.04);
      const hoch = r !== 1;
      b.teil(kegel(0.045, 0.07, 3), hoch ? '#6fd08c' : '#e8584a', 0.9, y, 0.045, { rz: hoch ? 0 : Math.PI, leuchten: hoch ? '#3fb86a' : '#d8402f' });
    }
  });
  tafel(b, 'BÖRSE', 0, BODEN + 1.42, vz + 0.6, 0, 0.7, 0.16);
  for (const s of [-1, 1]) b.teil(quader(0.03, 0.03, 0.56), F.eisen, s * 0.3, BODEN + 1.52, vz + 0.3);
  // Ticker unter der Glasglocke, der Papierstreifen flattert in den Korb
  b.mit(1.5, BODEN, 1.3, -0.3, () => {
    b.teil(quader(0.34, 0.6, 0.34), F.holzDunkel, 0, 0.3, 0);
    b.teil(quader(0.4, 0.04, 0.4), F.holz, 0, 0.62, 0);
    b.teil(zylinder(0.14, 0.16, 0.06, 10), F.messing, 0, 0.67, 0, MS);
    b.mit(0, 0.8, 0, 0, () => zahnrad(b, 0.09, { zaehne: 8, speichen: 2 }));
    b.teil(zylinder(0.05, 0.05, 0.06, 8), F.creme, 0.06, 0.74, 0, { rx: P2 });
    b.teil(halbkugel(0.15, 10), '#d6ebe4', 0, 0.7, 0, { transparent: 0.35, keinSchatten: true, sy: 1.3 });
    wehend(
      b,
      -0.17,
      0.72,
      0,
      (u) => {
        u.teil(quader(0.006, 0.34, 0.05), F.creme, 0, -0.17, 0);
        u.teil(quader(0.006, 0.2, 0.05), F.creme, -0.03, -0.42, 0, { rz: -0.3 });
        for (let i = 0; i < 5; i++) u.teil(quader(0.008, 0.012, 0.03), F.kohle, 0, -0.06 - i * 0.07, 0, { keinSchatten: true });
      },
      { achse: 'z', staerke: 0.16, tempo: 3 },
    );
    b.teil(zylinder(0.17, 0.13, 0.2, 8), F.holzHell, -0.36, 0.1, 0);
    b.teil(kugel(0.14, 7, 5), F.creme, -0.36, 0.2, 0, { sy: 0.5 });
  });
  // Bronzestier auf dem Sockel, Zeitungsstapel
  b.mit(-1.5, BODEN, 1.3, 0.35, () => {
    b.teil(quader(0.6, 0.36, 0.34), F.sandstein, 0, 0.18, 0);
    b.teil(quader(0.66, 0.05, 0.4), F.sandsteinDunkel, 0, 0.38, 0);
    b.teil(kasten(0.36, 0.2, 0.18, 0.05), F.messing, 0, 0.64, 0, MS);
    b.teil(kasten(0.16, 0.16, 0.15, 0.04), F.messing, 0.22, 0.6, 0, { metall: true, rz: -0.5 });
    for (const s of [-1, 1]) {
      b.teil(kegel(0.02, 0.1, 4), F.creme, 0.24, 0.72, s * 0.08, { rx: s * 0.7 });
      for (const lx of [-0.13, 0.12]) b.teil(quader(0.045, 0.16, 0.045), F.messing, lx, 0.48, s * 0.06, MS);
    }
    b.teil(quader(0.02, 0.14, 0.02), F.messing, -0.2, 0.68, 0, { rz: -0.6, metall: true });
  });
  for (let i = 0; i < 4; i++) b.teil(quader(0.26, 0.035, 0.18), i % 2 ? F.creme : F.sandstein, -0.85, BODEN + 0.02 + i * 0.036, 1.6, { ry: 0.2 + i * 0.07 });
  // Fahne und Telegrafenleitung auf dem Dach
  b.teil(zylinder(0.018, 0.022, 0.9, 5), F.eisen, 0, BODEN + 3.35, mz - 0.6);
  wehend(b, 0, BODEN + 3.72, mz - 0.6, (u) => {
    u.teil(quader(0.5, 0.26, 0.015), F.rot, 0.26, -0.13, 0);
    u.teil(quader(0.5, 0.06, 0.018), F.creme, 0.26, -0.13, 0);
  }, { achse: 'y', staerke: 0.35, tempo: 2.2 });
  const r = schlot(b, 1.25, BODEN + 2.1, mz - 0.7, 1.1);
  return { rauch: [r], hoehe: 3.7 };
};

/** Einkaufsladen = Kolonialwaren: dunkelgrüne Ladenfront mit Schaufenstern, Markise, Kisten, Säcke, Kaffeeröster */
const einkaufsladen: Bauer = (b) => {
  platz(b);
  weg(b, 0.5, 0, 0.8);
  const mz = -0.6;
  const vz = 0.35;
  mauerwerk(b, 3.1, 2.2, 1.9, { z: mz });
  const oben = mansarde(b, 3.24, 2.04, 0.7, BODEN + 2.24, { z: mz });
  gaube(b, -0.8, BODEN + 2.3, mz + 0.84);
  gaube(b, 0.8, BODEN + 2.3, mz + 0.84);
  // Ladenfront
  b.teil(kasten(3.0, 1.15, 0.12, 0.02), F.gruen, 0, BODEN + 0.6, vz + 0.01);
  b.teil(kasten(3.14, 0.26, 0.18, 0.02), F.gruen, 0, BODEN + 1.3, vz + 0.03);
  tafel(b, 'KOLONIALWAREN', 0, BODEN + 1.3, vz + 0.125, 0, 2.3, 0.17);
  for (const s of [-1, 1]) {
    b.teil(quader(0.98, 0.7, 0.02), glas(), s * 0.95, BODEN + 0.74, vz + 0.075);
    b.teil(quader(1.04, 0.04, 0.05), F.creme, s * 0.95, BODEN + 1.1, vz + 0.08);
    b.teil(quader(1.08, 0.05, 0.12), F.creme, s * 0.95, BODEN + 0.37, vz + 0.1);
    for (const dx of [-0.5, 0, 0.5]) b.teil(quader(0.035, 0.7, 0.04), F.creme, s * 0.95 + dx, BODEN + 0.74, vz + 0.085);
    b.teil(quader(0.94, 0.03, 0.03), F.creme, s * 0.95, BODEN + 0.92, vz + 0.085);
    wandlaterne(b, s * 1.5, BODEN + 1.62, vz + 0.02);
  }
  tuer(b, 0, vz + 0.05, 0, F.holzDunkel, { w: 0.5, h: 0.92, rahmen: F.creme, beschlag: F.messing, stufe: F.sandsteinDunkel });
  b.teil(quader(0.34, 0.34, 0.012), glas(), 0, BODEN + 0.62, vz + 0.125);
  markise(b, 0, BODEN + 1.16, vz + 0.1, 3.0, 0.46);
  for (const fx of [-1.05, 0, 1.05]) {
    fenster(b, fx, BODEN + 1.82, vz, 0, { w: 0.32, h: 0.4, rahmen: F.sandstein, kreuz: true, bank: true });
    b.teil(quader(0.44, 0.08, 0.12), F.holz, fx, BODEN + 1.53, vz + 0.1);
    for (const dx of [-0.13, 0, 0.13]) b.teil(kugel(0.045, 5, 4), dx ? F.rot : F.creme, fx + dx, BODEN + 1.6, vz + 0.1);
  }
  for (const dz of [-0.4, 0.4]) for (const s of [-1, 1]) fen(b, s * 1.55, BODEN + 1.3, mz + dz, s * P2, { h: 0.6 });
  // Auslage vor dem linken Fenster: Dosen, Zuckerhut, Flaschen
  b.teil(quader(0.95, 0.05, 0.24), F.holz, -0.95, BODEN + 0.3, vz + 0.28);
  for (const dx of [-0.4, 0.4]) b.teil(quader(0.04, 0.3, 0.2), F.holzDunkel, -0.95 + dx, BODEN + 0.15, vz + 0.28);
  for (let i = 0; i < 4; i++) b.teil(zylinder(0.05, 0.05, 0.12, 7), [F.rot, F.blau, F.messing, F.rot][i]!, -1.32 + i * 0.13, BODEN + 0.39, vz + 0.26);
  b.teil(kegel(0.07, 0.22, 8), F.creme, -0.72, BODEN + 0.44, vz + 0.28);
  for (let i = 0; i < 2; i++) b.teil(zylinder(0.03, 0.04, 0.2, 6), F.gruen, -0.58 + i * 0.09, BODEN + 0.43, vz + 0.3, { glanz: true });
  // drehender Warenständer vor dem rechten Fenster
  b.teil(zylinder(0.03, 0.1, 0.36, 6), F.eisen, 0.95, BODEN + 0.18, vz + 0.36);
  drehend(
    b,
    0.95,
    BODEN + 0.38,
    vz + 0.36,
    (u) => {
      for (let e = 0; e < 2; e++) {
        u.teil(zylinder(0.2 - e * 0.05, 0.2 - e * 0.05, 0.02, 8), F.messing, 0, e * 0.2, 0, MS);
        for (let i = 0; i < 6; i++) u.teil(zylinder(0.035, 0.035, 0.1, 6), i % 2 ? F.rot : F.blau, Math.cos((i * Math.PI) / 3) * (0.15 - e * 0.05), 0.06 + e * 0.2, Math.sin((i * Math.PI) / 3) * (0.15 - e * 0.05));
      }
      u.teil(kugel(0.04, 6, 5), F.messing, 0, 0.36, 0, MS);
    },
    { achse: 'y', tempo: 0.6 },
  );
  // Kisten mit Früchten, Säcke, Teekisten, Fass
  for (const [kx, kz, f] of [[-1.55, 1.15, '#d9a441'], [-1.15, 1.35, F.rot]] as const) {
    b.teil(quader(0.36, 0.2, 0.3), F.holzHell, kx, BODEN + 0.1, kz, { ry: 0.2 });
    for (let i = 0; i < 6; i++) b.teil(kugel(0.055, 6, 5), f, kx - 0.1 + (i % 3) * 0.1, BODEN + 0.22, kz - 0.06 + Math.floor(i / 3) * 0.12);
  }
  kleintier(b, -1.75, 1.55, 'katze', '#3a3a40', { ry: 0.9, y0: BODEN });
  sack(b, 1.35, BODEN, 1.1, '#c8b48a', 1.05);
  sack(b, 1.68, BODEN, 1.3, '#b89a6a', 0.9);
  b.teil(zylinder(0.1, 0.1, 0.012, 8), F.holzDunkel, 1.35, BODEN + 0.3, 1.1);
  kiste(b, 0.72, BODEN, 1.5, 0.95, F.holz, 0.15);
  kiste(b, 0.74, BODEN + 0.24, 1.5, 0.75, F.holzHell, 0.6);
  fass(b, 1.95, BODEN, 0.75, 0.9, F.holz, F.eisen);
  // Kaffeeröster: kleine Kupfertrommel mit Abzug
  b.mit(1.85, BODEN, 1.65, -0.4, () => {
    for (const s of [-1, 1]) b.teil(quader(0.03, 0.34, 0.2), F.eisen, s * 0.16, 0.17, 0);
    b.teil(zylinder(0.13, 0.13, 0.34, 8), F.kupfer, 0, 0.38, 0, { rz: P2, metall: true });
    b.teil(quader(0.1, 0.06, 0.03), F.glut, 0, 0.2, 0.08, LICHT);
    abzug(b, 0, 0.5, 0, 0.25);
    dampf(b, 0, 0.85, 0, { s: 0.6, farbe: '#d9cdb8' });
  });
  haengeschild(b, 'KAFFEE', -1.62, BODEN + 2.0, vz);
  const r = schlot(b, 1.1, oben - 0.2, mz - 0.3, 0.9);
  return { rauch: [r], hoehe: 3.7 };
};

/** Kirchturm = Uhrturm: offenes Räderwerk-Geschoss mit fünf Zahnrädern, Pendel über der Tür, Glocke, Kupferhelm */
const TURM = { tz: -0.45, uhrY: BODEN + 4.6, uhrHalb: 0.84, tuerZ: 0.97, lampeY: BODEN + 1.5 };
const kirchturm: Bauer = (b) => {
  platz(b);
  weg(b, 0.85, 0, 0.8);
  const tz = TURM.tz;
  mauerwerk(b, 1.9, 2.5, 1.9, { z: tz });
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      b.teil(quader(0.3, 1.7, 0.3), F.sandsteinDunkel, sx * 0.95, BODEN + 0.85, tz + sz * 0.95);
      b.teil(stumpf(0.3, 0.3, 0.3, 0.2), F.sandstein, sx * 0.95, BODEN + 1.85, tz + sz * 0.95);
    }
  portal(b, 0, tz + 0.95, F.holzDunkel, 2, { w: 0.54, h: 0.82 });
  for (const s of [-1, 1]) {
    fen(b, s * 0.95, BODEN + 1.35, tz, s * P2, { h: 0.7, w: 0.3 });
    buchs(b, s * 0.78, BODEN, tz + 1.55, 0.8);
  }
  fen(b, 0, BODEN + 1.35, tz - 0.95, Math.PI, { h: 0.7, w: 0.3 });
  // Pendel in der verglasten Nische über der Tür
  b.teil(quader(0.44, 0.74, 0.04), F.kohle, 0, BODEN + 2.02, tz + 0.955);
  for (const s of [-1, 1]) b.teil(quader(0.05, 0.8, 0.07), F.sandstein, s * 0.24, BODEN + 2.02, tz + 0.96);
  b.teil(quader(0.56, 0.06, 0.08), F.sandstein, 0, BODEN + 2.43, tz + 0.96);
  pendelnd(
    b,
    0,
    BODEN + 2.36,
    tz + 1.0,
    (u) => {
      u.teil(quader(0.022, 0.5, 0.02), F.messing, 0, -0.25, 0, MS);
      u.teil(zylinder(0.09, 0.09, 0.03, 10), F.messing, 0, -0.52, 0, { rx: P2, metall: true });
    },
    { achse: 'z', winkel: 0.3, tempo: 2.6 },
  );
  // offenes Räderwerk-Geschoss
  const ry0 = BODEN + 2.5;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      b.teil(quader(0.26, 1.12, 0.26), F.backsteinDunkel, sx * 0.76, ry0 + 0.56, tz + sz * 0.76);
      nieten(b, [sx * 0.76, ry0 + 0.15, tz + sz * 0.9], [sx * 0.76, ry0 + 1.0, tz + sz * 0.9], 4, 0.025);
    }
  for (let k = 0; k < 4; k++)
    b.mit(0, 0, tz, k * P2, () => {
      b.teil(quader(1.26, 0.03, 0.03), F.eisen, 0, ry0 + 0.14, 0.82);
      b.teil(quader(1.26, 0.05, 0.05), F.eisen, 0, ry0 + 1.04, 0.8);
    });
  b.teil(kasten(1.86, 0.12, 1.86, 0.02), F.sandstein, 0, ry0 + 1.14, tz);
  b.teil(zylinder(0.05, 0.05, 1.1, 6), F.eisen, 0, ry0 + 0.55, tz);
  getriebe(b, 0, ry0 + 0.3, tz, 0.56, 0.5, { liegend: true, zaehne: 14 });
  getriebe(b, -0.22, ry0 + 0.66, tz + 0.62, 0.34, -0.7, { zaehne: 11 });
  getriebe(b, 0.36, ry0 + 0.6, tz + 0.68, 0.22, 1.1, { zaehne: 8, farbe: F.kupfer });
  getriebe(b, 0.62, ry0 + 0.66, tz - 0.1, 0.32, 0.75, { ry: P2, zaehne: 10, farbe: F.kupfer });
  getriebe(b, -0.62, ry0 + 0.66, tz + 0.1, 0.32, -0.75, { ry: -P2, zaehne: 10 });
  // Uhrgeschoss
  const uy0 = ry0 + 1.2;
  mauerwerk(b, 1.66, 1.9, 1.66, { z: tz, y0: uy0, sockel: false, farbe: F.backsteinHell });
  const zeiger = turmUhr(b, { tz, y: TURM.uhrY, halb: 0.83, radius: 0.6, grund: F.creme, schrift: '#3a2a1c', rahmen: F.messing, zeiger: F.kohle, ziffern: 'roemisch' });
  // Glockenstube
  const gy = uy0 + 1.9;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(quader(0.22, 0.72, 0.22), F.sandstein, sx * 0.64, gy + 0.36, tz + sz * 0.64);
  b.teil(kasten(1.62, 0.12, 1.62, 0.02), F.sandstein, 0, gy + 0.76, tz);
  b.teil(quader(1.3, 0.05, 0.05), F.holzDunkel, 0, gy + 0.66, tz);
  pendelnd(
    b,
    0,
    gy + 0.64,
    tz,
    (u) => {
      u.teil(zylinder(0.1, 0.25, 0.3, 10), F.messing, 0, -0.2, 0, MS);
      u.teil(kugel(0.045, 6, 5), F.kohle, 0, -0.4, 0);
    },
    { achse: 'x', winkel: 0.4, tempo: 2.1 },
  );
  // Helm aus Kupfer
  const hy = gy + 0.82;
  b.teil(stumpf(1.72, 1.72, 0.4, 0.62), F.schiefer, 0, hy + 0.2, tz, { name: 'dach2' });
  b.teil(stumpf(1.06, 1.06, 1.7, 0.04), F.patina, 0, hy + 0.4 + 0.85, tz, { name: 'dach' });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(kegel(0.08, 0.42, 6), F.messing, sx * 0.72, hy + 0.36, tz + sz * 0.72, MS);
  b.teil(kugel(0.07, 8, 6), F.messing, 0, hy + 2.12, tz, MS);
  wetterfahne(b, 0, hy + 2.14, tz, 0.9);
  kreisend(b, 0, hy + 1.1, tz, 1.5, (u) => vogel(u), { tempo: 0.9 });
  kreisend(b, 0, hy + 0.2, tz, 1.95, (u) => vogel(u), { tempo: -0.6, hub: 0.15 });
  // Kessel mit Dampfpfeife an der Seite
  kessel(b, 1.5, BODEN, 0.1, 0.22, 0.6);
  rohrzug(b, [[1.5, BODEN + 0.85, 0.1], [1.5, BODEN + 1.1, 0.1], [0.99, BODEN + 1.1, 0.1], [0.99, BODEN + 2.95, 0.1]], 0.04);
  b.teil(zylinder(0.06, 0.04, 0.14, 7), F.messing, 0.99, BODEN + 3.0, 0.1, MS);
  dampf(b, 0.99, BODEN + 3.08, 0.1, { s: 0.8, tempo: 0.6 });
  // Hof: Ersatzzahnrad, Zeiger, Bank, Laternen
  b.mit(-1.55, BODEN + 0.36, 0.2, 0.5, () => zahnrad(b, 0.34, { zaehne: 12, farbe: F.kupfer }));
  b.teil(quader(0.05, 0.8, 0.02), F.kohle, -1.25, BODEN + 0.4, -0.1, { rz: 0.25 });
  sitzbank(b, 1.5, BODEN, 1.25, -0.3);
  for (const s of [-1, 1]) gaslaterne(b, s * 1.9, BODEN, 1.75, 1.4);
  return { rauch: [V(0.99, BODEN + 3.1, 0.1)], hoehe: 9.2, zeiger, anker: { turm: TURM } };
};

/** Keil (rechtwinkliges Dreieck, hohe Seite bei +x) für die Zähne des Sheddachs */
const keil = (w: number, h: number, t: number) =>
  eigen(`kl${w},${h},${t}`, () => {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0);
    s.lineTo(w / 2, 0);
    s.lineTo(w / 2, h);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false });
    g.translate(0, 0, -t / 2);
    return g;
  });
/** Sheddach (Sägezahn) über w × d aus n Zähnen: Schieferschräge ('dach'), senkrechtes Glasband, Giebelkeile */
function sheddach(b: Bausatz, x: number, y: number, z: number, w: number, d: number, n: number, stein: string, farbe = F.schiefer) {
  const zw = w / n;
  const a = 0.5;
  const lang = zw / Math.cos(a);
  const hoch = zw * Math.tan(a);
  for (let i = 0; i < n; i++) {
    const cx = x - w / 2 + (i + 0.5) * zw;
    b.teil(quader(lang, 0.06, d - 0.16), farbe, cx, y + hoch / 2, z, { rz: a, name: i % 2 ? 'dach2' : 'dach' });
    b.teil(quader(0.04, hoch - 0.06, d - 0.2), glas(), cx + zw / 2 - 0.03, y + hoch / 2, z);
    b.teil(quader(0.07, 0.05, d - 0.1), F.eisen, cx + zw / 2 - 0.03, y + hoch, z);
    for (const s of [-1, 1]) b.teil(keil(zw, hoch, 0.1), stein, cx, y, z + s * (d / 2 - 0.05));
  }
  return y + hoch;
}

/** Codehaus = Erfinderwerkstatt: Halle mit Sheddach, Räderwerk an der Wand und die Rechenmaschine mit Lochkarten */
const codehaus: Bauer = (b) => {
  platz(b);
  weg(b, 0.5, -1.2, 0.7);
  const mx = -0.3;
  const mz = -0.6;
  const vz = 0.4;
  mauerwerk(b, 3.1, 1.7, 2.0, { x: mx, z: mz, gesims: false });
  b.teil(quader(3.16, 0.07, 2.06), F.sandstein, mx, BODEN + 1.69, mz);
  const oben = sheddach(b, mx, BODEN + 1.72, mz, 3.1, 2.0, 3, F.backstein);
  // Tür, Bullauge, großes Werkstatttor mit Lichtspalt
  portal(b, -1.2, vz, F.blau, 1, { w: 0.46, h: 0.84 });
  fen(b, -0.55, BODEN + 1.02, vz, 0, { rund: true, w: 0.36, rahmen: F.eisenHell });
  b.teil(quader(1.24, 1.26, 0.06), F.sandsteinDunkel, 0.4, BODEN + 0.63, vz + 0.01);
  for (const s of [-1, 1]) {
    b.teil(quader(0.55, 1.16, 0.05), F.holz, 0.4 + s * 0.29, BODEN + 0.6, vz + 0.04);
    for (const yy of [0.25, 0.95]) b.teil(quader(0.55, 0.05, 0.02), F.eisen, 0.4 + s * 0.29, BODEN + yy, vz + 0.07);
    b.teil(quader(0.3, 0.22, 0.02), glas(), 0.4 + s * 0.29, BODEN + 0.72, vz + 0.068);
    nieten(b, [0.4 + s * 0.08, BODEN + 0.25, vz + 0.085], [0.4 + s * 0.5, BODEN + 0.25, vz + 0.085], 4);
  }
  b.teil(quader(0.025, 1.14, 0.02), F.glut, 0.4, BODEN + 0.6, vz + 0.062, LICHT);
  b.teil(quader(1.5, 0.04, 0.06), F.eisen, 0.4, BODEN + 1.24, vz + 0.05);
  tafel(b, 'ERFINDER-WERKSTATT', 0.25, BODEN + 1.47, vz + 0.03, 0, 1.9, 0.16, F.blau);
  wandlaterne(b, -0.85, BODEN + 1.25, vz + 0.02);
  // Räderwerk an der Fassade
  getriebe(b, -1.56, BODEN + 1.36, vz + 0.07, 0.2, 0.8, { zaehne: 9 });
  getriebe(b, -1.25, BODEN + 1.48, vz + 0.07, 0.13, -1.23, { zaehne: 6, farbe: F.kupfer });
  for (const dz of [-0.5, 0.4]) {
    fen(b, mx - 1.55, BODEN + 1.0, mz + dz, -P2, { h: 0.6 });
    fen(b, mx + 1.55, BODEN + 1.0, mz + dz - 0.3, P2, { h: 0.6, w: 0.3 });
  }
  // hoher Kupferschlot mit Kessel an der rechten Seite
  const sx = 1.5;
  const sz = -0.15;
  b.teil(zylinder(0.2, 0.24, 0.3, 8), F.backsteinDunkel, sx, BODEN + 0.15, sz);
  b.teil(zylinder(0.11, 0.15, 3.2, 8), F.kupfer, sx, BODEN + 1.9, sz, MS);
  for (const yy of [1.0, 2.0, 3.0]) b.teil(zylinder(0.15, 0.15, 0.05, 8), F.messing, sx, BODEN + yy, sz, MS);
  b.teil(zylinder(0.16, 0.12, 0.1, 8), F.eisen, sx, BODEN + 3.5, sz);
  rohr(b, [sx, BODEN + 2.0, sz], [mx + 1.55, BODEN + 1.6, sz], 0.02, F.eisen);
  dampf(b, sx, BODEN + 3.55, sz, { s: 1.2, tempo: 0.38 });
  kessel(b, 1.75, BODEN, -1.0, 0.24, 0.7, { ry: 0.6 });
  rohrzug(b, [[1.75, BODEN + 0.95, -1.0], [1.75, BODEN + 1.2, -1.0], [1.75, BODEN + 1.2, sz], [sx + 0.12, BODEN + 1.2, sz]], 0.035);
  // die Rechenmaschine: Säulen aus Zahlenrädern, Kurbel, Lochkarten
  b.mit(1.1, BODEN, 1.3, -0.2, () => {
    b.teil(quader(1.2, 0.08, 0.5), F.holzDunkel, 0, 0.04, 0);
    for (const px of [-0.5, 0.5]) for (const pz of [-0.19, 0.19]) b.teil(quader(0.04, 0.84, 0.04), F.eisen, px, 0.5, pz);
    b.teil(quader(1.08, 0.05, 0.44), F.eisen, 0, 0.93, 0);
    nieten(b, [-0.48, 0.93, 0.225], [0.48, 0.93, 0.225], 7);
    for (let i = 0; i < 5; i++) {
      const cx = -0.36 + i * 0.18;
      const saeule = (u: Bausatz) => {
        u.teil(zylinder(0.012, 0.012, 0.8, 5), F.eisen, 0, 0.4, 0);
        for (let j = 0; j < 5; j++) {
          u.teil(zylinder(0.07, 0.07, 0.09, 8), (i + j) % 2 ? F.messing : F.kupfer, 0, 0.12 + j * 0.14, 0, MS);
          u.teil(quader(0.016, 0.06, 0.016), F.eisen, 0.068, 0.12 + j * 0.14, 0);
        }
      };
      if (i % 2 === 0) drehend(b, cx, 0.09, 0, saeule, { achse: 'y', tempo: [1.6, -0.9, 0.5][i / 2]! });
      else b.mit(cx, 0.09, 0, i, () => saeule(b));
    }
    drehend(b, 0.56, 0.5, 0, (u) => {
      u.teil(quader(0.03, 0.2, 0.03), F.eisen, 0, 0.09, 0);
      u.teil(zylinder(0.022, 0.022, 0.1, 5), F.holzHell, 0.05, 0.18, 0, { rz: P2 });
    }, { achse: 'x', tempo: 2.2 });
    // Kartenleser und die Kette der Lochkarten
    b.teil(quader(0.2, 0.4, 0.34), F.holz, -0.66, 0.28, 0);
    b.teil(quader(0.22, 0.03, 0.36), F.messing, -0.66, 0.49, 0, MS);
    const karte = (u: Bausatz, x: number, y: number, z: number, rz: number) => {
      u.teil(quader(0.16, 0.008, 0.24), F.creme, x, y, z, { rz });
      for (let k = 0; k < 4; k++) u.teil(quader(0.016, 0.01, 0.016), F.kohle, x + ((k * 7) % 3) * 0.04 - 0.04, y, z - 0.08 + k * 0.05, { rz, keinSchatten: true });
    };
    for (let i = 0; i < 4; i++) karte(b, -0.56 + i * 0.17, 0.97 + (i === 0 ? -0.03 : 0), 0, i === 0 ? 0.5 : 0);
    wehend(b, -0.66, 0.52, 0.19, (u) => {
      for (let i = 0; i < 3; i++) karte(u, 0, -0.1 - i * 0.18, 0.012, P2);
    }, { achse: 'x', staerke: 0.12, tempo: 2 });
  });
  for (let i = 0; i < 5; i++) b.teil(quader(0.24, 0.012, 0.16), F.creme, 0.3, BODEN + 0.008 + i * 0.013, 1.65, { ry: 0.2 + i * 0.1 });
  // Werkbank mit Schraubstock, Bauplan und einem halbfertigen Automaten
  b.mit(-1.5, BODEN, 1.3, 0.25, () => {
    b.teil(quader(0.9, 0.05, 0.42), F.holzHell, 0, 0.44, 0);
    for (const px of [-0.4, 0.4]) for (const pz of [-0.16, 0.16]) b.teil(quader(0.05, 0.42, 0.05), F.holz, px, 0.21, pz);
    b.teil(quader(0.34, 0.008, 0.26), F.blau, -0.2, 0.47, 0.02, { ry: 0.2 });
    for (let i = 0; i < 3; i++) b.teil(quader(0.24, 0.004, 0.012), F.creme, -0.2, 0.476, -0.05 + i * 0.06, { ry: 0.2, keinSchatten: true });
    b.teil(quader(0.1, 0.1, 0.12), F.eisen, 0.36, 0.52, 0.12);
    b.teil(quader(0.03, 0.03, 0.2), F.eisenHell, 0.36, 0.56, 0.2);
    b.teil(kasten(0.2, 0.24, 0.16, 0.03), F.messing, 0.1, 0.59, -0.06, MS);
    b.teil(kugel(0.085, 8, 6), F.messing, 0.1, 0.8, -0.06, MS);
    for (const s of [-1, 1]) b.teil(kugel(0.02, 5, 4), F.gaslicht, 0.1 + s * 0.035, 0.81, 0.02, LICHT);
    b.teil(kegel(0.03, 0.08, 6), F.kupfer, 0.1, 0.92, -0.06, MS);
    b.teil(quader(0.04, 0.2, 0.04), F.messing, 0.23, 0.56, -0.06, { rz: -0.5, metall: true });
    b.mit(-0.36, 0.5, -0.12, 0, () => zahnrad(b, 0.08, { liegend: true, zaehne: 8, speichen: 2 }));
  });
  gaslaterne(b, -2.05, BODEN, 0.6, 1.4);
  return { rauch: [V(sx, BODEN + 3.65, sz)], hoehe: Math.max(3.9, oben + 0.4) };
};

/** Atelier = Fotografie- und Automaten-Atelier: Atelierfenster im Dach, Plattenkamera mit Blitz, tanzender Automat, Staffelei */
const atelier: Bauer = (b) => {
  platz(b);
  weg(b, 0.45, -0.95, 0.7);
  const mx = 0.1;
  const mz = -0.6;
  const vz = 0.35;
  mauerwerk(b, 3.0, 1.5, 1.9, { x: mx, z: mz, farbe: F.backsteinHell });
  // Satteldach: vorn mit drei großen Atelierfenstern
  const dy = BODEN + 1.54;
  const lauf = 1.05;
  const a = Math.atan2(1.0, lauf);
  const lang = Math.hypot(1.0, lauf);
  for (const s of [-1, 1]) b.teil(quader(3.14, 0.07, lang + 0.06), s > 0 ? F.schiefer : dunkler(F.schiefer, 0.05), mx, dy + 0.5, mz + (s * lauf) / 2, { rx: s * a, name: s > 0 ? 'dach' : 'dach2' });
  for (const s of [-1, 1]) b.teil(giebel(2.02, 1.0, 0.08), F.backsteinHell, mx + s * 1.46, dy - 0.02, mz, { ry: P2 });
  b.teil(quader(3.2, 0.07, 0.12), F.patinaDunkel, mx, dy + 1.03, mz, { name: 'dach2' });
  const ny = Math.cos(a) * 0.05;
  const nz = Math.sin(a) * 0.05;
  for (const dx of [-0.98, 0, 0.98]) {
    b.teil(quader(0.82, 0.02, 0.86), glas(), mx + dx, dy + 0.5 + ny, mz + lauf / 2 + nz, { rx: a });
    for (const q of [-0.41, 0, 0.41]) b.teil(quader(0.03, 0.035, 0.9), F.eisen, mx + dx + q, dy + 0.5 + ny, mz + lauf / 2 + nz, { rx: a });
    for (const q of [-0.43, 0.43]) b.teil(quader(0.85, 0.035, 0.03), F.eisen, mx + dx, dy + 0.5 + ny - Math.sin(a) * q, mz + lauf / 2 + nz + Math.cos(a) * q, { rx: a });
  }
  // Tür, Schaufenster mit Lichtbildern
  portal(b, -0.95, vz, F.blau, 1, { w: 0.48, h: 0.84 });
  b.teil(quader(1.5, 0.74, 0.02), glas(), 0.8, BODEN + 0.78, vz + 0.02);
  for (const s of [-1, 1]) {
    b.teil(quader(1.6, 0.05, 0.06), F.creme, 0.8, BODEN + 0.78 + s * 0.39, vz + 0.03);
    b.teil(quader(0.05, 0.8, 0.06), F.creme, 0.8 + s * 0.78, BODEN + 0.78, vz + 0.03);
  }
  b.teil(quader(1.6, 0.05, 0.16), F.sandstein, 0.8, BODEN + 0.36, vz + 0.08);
  for (const [px, f] of [[0.3, F.sandstein], [0.8, F.creme], [1.3, F.sandsteinDunkel]] as const) {
    b.teil(quader(0.34, 0.42, 0.03), F.holzDunkel, px, BODEN + 0.62, vz + 0.13, { rx: -0.15 });
    b.teil(quader(0.26, 0.34, 0.012), f, px, BODEN + 0.62, vz + 0.15, { rx: -0.15 });
    b.teil(kugel(0.05, 6, 5), F.leder, px, BODEN + 0.66, vz + 0.155, { sz: 0.2 });
    b.teil(quader(0.1, 0.1, 0.012), F.leder, px, BODEN + 0.54, vz + 0.17, { rx: -0.15 });
  }
  tafel(b, 'PHOTO-ATELIER', 0.6, BODEN + 1.34, vz + 0.03, 0, 1.6, 0.16, F.blau);
  haengeschild(b, 'KUNST', mx - 1.3, BODEN + 1.3, vz, F.blau);
  wandlaterne(b, -0.45, BODEN + 1.0, vz + 0.02);
  for (const dz of [-0.4, 0.4]) fen(b, mx + 1.5, BODEN + 0.85, mz + dz, P2, { h: 0.56 });
  fen(b, mx - 1.5, BODEN + 0.85, mz - 0.2, -P2, { h: 0.56 });
  // Plattenkamera auf dem Stativ (schaut nach links), Blitzpfanne
  b.mit(1.45, BODEN, 1.3, Math.PI, () => {
    for (let i = 0; i < 3; i++) rohr(b, [Math.cos(i * 2.1) * 0.3, 0, Math.sin(i * 2.1) * 0.3], [0, 0.85, 0], 0.018, F.holzHell);
    b.teil(kasten(0.26, 0.26, 0.28, 0.02), F.holz, -0.05, 0.98, 0);
    for (let i = 0; i < 4; i++) b.teil(quader(0.045, 0.22 - i * 0.025, 0.24 - i * 0.025), i % 2 ? F.rot : dunkler(F.rot, 0.08), 0.1 + i * 0.045, 0.98, 0);
    b.teil(quader(0.03, 0.2, 0.22), F.holz, 0.3, 0.98, 0);
    b.teil(zylinder(0.055, 0.065, 0.1, 8), F.messing, 0.36, 0.98, 0, { rz: P2, metall: true });
    b.teil(zylinder(0.045, 0.045, 0.012, 8), glas(), 0.415, 0.98, 0, { rz: P2 });
    b.teil(kasten(0.3, 0.3, 0.34, 0.08), F.kohle, -0.22, 0.93, 0);
    b.teil(quader(0.02, 1.25, 0.02), F.eisen, 0.1, 0.62, 0.42);
    b.teil(quader(0.2, 0.02, 0.08), F.eisen, 0.1, 1.25, 0.42);
    b.lebendig(0.1, 1.3, 0.42, (u) => u.teil(kugel(0.045, 6, 5), F.gaslicht, 0, 0, 0, LICHT), (obj, t) => {
      const k = (t * 0.22) % 1;
      obj.scale.setScalar(k < 0.03 ? 3.5 : k < 0.07 ? 3.5 * (1 - (k - 0.03) / 0.04) + 0.3 : 0.3);
    });
    b.licht(0.1, 1.3, 0.42, 1.2);
  });
  // der tanzende Automat auf seiner Spieldose
  b.teil(zylinder(0.3, 0.33, 0.16, 12), F.holzDunkel, 0.25, BODEN + 0.08, 1.4);
  b.teil(zylinder(0.32, 0.32, 0.04, 12), F.messing, 0.25, BODEN + 0.13, 1.4, MS);
  drehend(
    b,
    0.25,
    BODEN + 0.16,
    1.4,
    (u) => {
      u.teil(kegel(0.17, 0.3, 10), F.patina, 0, 0.17, 0);
      u.teil(zylinder(0.055, 0.07, 0.18, 8), F.messing, 0, 0.4, 0, MS);
      u.teil(kugel(0.075, 8, 6), F.creme, 0, 0.56, 0);
      u.teil(kegel(0.05, 0.08, 6), F.messing, 0, 0.66, 0, MS);
      for (const s of [-1, 1]) u.teil(quader(0.03, 0.22, 0.03), F.messing, s * 0.11, 0.52, 0, { rz: s * 0.9, metall: true });
      u.teil(torus(0.05, 0.012), F.messing, 0, 0.42, -0.1, { ry: P2, metall: true });
    },
    { achse: 'y', tempo: 0.8 },
  );
  // Staffelei mit Luftschiff-Bild, Farbtöpfe
  b.mit(-1.75, BODEN, 1.25, 0.55, () => {
    for (const s of [-1, 1]) b.teil(quader(0.04, 1.1, 0.04), F.holzHell, s * 0.22, 0.54, 0.04, { rz: s * 0.1 });
    b.teil(quader(0.04, 1.05, 0.04), F.holzHell, 0, 0.5, -0.2, { rx: -0.32 });
    b.teil(quader(0.66, 0.5, 0.03), F.creme, 0, 0.78, 0.08);
    b.teil(quader(0.6, 0.26, 0.012), '#9dc3d4', 0, 0.87, 0.1);
    b.teil(quader(0.6, 0.16, 0.012), F.rasen, 0, 0.63, 0.1);
    b.teil(kugel(0.1, 8, 5), F.kupfer, 0.05, 0.9, 0.1, { sx: 1.9, sz: 0.2 });
    b.teil(quader(0.1, 0.035, 0.014), F.holzDunkel, 0.05, 0.79, 0.105);
    b.teil(quader(0.56, 0.03, 0.08), F.holzHell, 0, 0.5, 0.09);
  });
  for (const [i, f] of [F.rot, F.blau, '#d9a441'].entries()) {
    b.teil(zylinder(0.06, 0.05, 0.1, 7), F.eisenHell, -1.4 + i * 0.16, BODEN + 0.05, 1.7);
    b.teil(zylinder(0.05, 0.05, 0.012, 7), f, -1.4 + i * 0.16, BODEN + 0.105, 1.7);
  }
  wetterfahne(b, mx + 1.1, dy + 1.05, mz, 0.8);
  const ra = abzug(b, mx + 1.58, BODEN + 0.9, mz + 0.7, 0.9);
  rohr(b, [mx + 1.5, BODEN + 0.9, mz + 0.7], [mx + 1.58, BODEN + 0.9, mz + 0.7], 0.05);
  dampf(b, mx + 1.58, BODEN + 1.95, mz + 0.7, { s: 0.7 });
  const r = schlot(b, mx - 0.9, dy + 0.35, mz - 0.45, 1.0);
  return { rauch: [r, ra], hoehe: 3.3 };
};

/** Hafen = Dock: Raddampfer am Kai (wippt, das Schaufelrad dreht), Dampfkran mit pendelnder Last, Kontor, Boje */
const hafen: Bauer = (b) => {
  b.teil(kasten(PLATZ, 0.14, PLATZ, 0.05), F.pflasterDunkel, 0, 0.07, 0);
  b.teil(kasten(PLATZ - 0.1, 0.16, PLATZ - 0.1, 0.04), F.pflaster, 0, 0.08, 0);
  b.teil(quader(PLATZ - 0.7, 0.02, 2.75), F.wasser, 0, 0.172, -0.78, { glanz: true, keinSchatten: true });
  b.teil(kasten(PLATZ - 0.7, 0.22, 1.7, 0.03), F.pflasterHell, 0, 0.11, 1.3);
  b.teil(kasten(PLATZ - 0.6, 0.12, 0.18, 0.02), F.sandsteinDunkel, 0, 0.22, 0.47);
  for (let i = 0; i < 9; i++) b.teil(quader(0.02, 0.006, 1.5), F.pflaster, -2.0 + i * 0.5, 0.224, 1.35, { keinSchatten: true });
  const K = 0.22;
  // Raddampfer
  wippend(
    b,
    0.4,
    0.17,
    -1.0,
    (u) => {
      u.teil(kasten(2.2, 0.42, 0.78, 0.18), F.kohle, 0, 0.1, 0);
      u.teil(quader(0.5, 0.36, 0.5), F.kohle, 1.02, 0.13, 0, { ry: Math.PI / 4 });
      u.teil(kasten(2.22, 0.07, 0.8, 0.03), F.rot, 0, 0.03, 0);
      u.teil(quader(2.0, 0.03, 0.66), F.holzHell, 0, 0.32, 0);
      for (const s of [-1, 1]) u.teil(quader(1.9, 0.02, 0.02), F.messing, 0, 0.47, s * 0.36, MS);
      for (let i = 0; i < 8; i++) for (const s of [-1, 1]) u.teil(quader(0.02, 0.14, 0.02), F.messing, -0.9 + i * 0.27, 0.4, s * 0.36, MS);
      // Kajüte, Brücke
      u.teil(kasten(0.95, 0.36, 0.5, 0.03), F.creme, -0.3, 0.52, 0);
      for (const dx of [-0.62, -0.3, 0.02]) fenster(u, dx, 0.54, 0.25, 0, { rund: true, w: 0.13, rahmen: F.holzDunkel });
      u.teil(quader(1.05, 0.04, 0.6), F.holz, -0.3, 0.72, 0);
      u.teil(kasten(0.36, 0.3, 0.4, 0.03), F.creme, 0.02, 0.89, 0);
      fenster(u, 0.205, 0.92, 0, P2, { w: 0.28, h: 0.14, rahmen: F.holzDunkel });
      fenster(u, 0.02, 0.92, 0.2, 0, { w: 0.2, h: 0.14, rahmen: F.holzDunkel });
      u.teil(quader(0.44, 0.04, 0.48), F.holzDunkel, 0.02, 1.06, 0);
      // Schlot
      u.teil(zylinder(0.13, 0.15, 0.85, 10), F.rot, -0.5, 1.15, 0);
      u.teil(zylinder(0.14, 0.14, 0.14, 10), F.kohle, -0.5, 1.52, 0);
      u.teil(zylinder(0.142, 0.142, 0.04, 10), F.messing, -0.5, 1.2, 0, MS);
      dampf(u, -0.5, 1.58, 0, { s: 1.3, tempo: 0.4, farbe: '#e6dfd2' });
      // Radkasten und Schaufelrad
      u.teil(halbscheibe(0.44, 0.16), F.creme, 0.45, 0.3, 0.42);
      u.teil(zylinder(0.1, 0.1, 0.02, 10), F.messing, 0.45, 0.48, 0.505, { rx: P2, metall: true });
      for (let i = 1; i < 6; i++) u.teil(quader(0.26, 0.012, 0.01), F.messing, 0.45 + Math.cos((i * Math.PI) / 6) * 0.26, 0.48 + Math.sin((i * Math.PI) / 6) * 0.26, 0.505, { rz: (i * Math.PI) / 6, metall: true });
      drehend(
        u,
        0.45,
        0.24,
        0.42,
        (w) => {
          w.teil(torus(0.34, 0.02), F.eisen, 0, 0, 0);
          for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4;
            w.teil(quader(0.34, 0.025, 0.02), F.eisen, Math.cos(a) * 0.17, Math.sin(a) * 0.17, 0, { rz: a });
            w.teil(quader(0.03, 0.1, 0.14), F.rot, Math.cos(a) * 0.34, Math.sin(a) * 0.34, 0, { rz: a });
          }
        },
        { tempo: -1.4 },
      );
      // Mast mit Wimpeln, Sonnensegel, Beiboot, Anker
      u.teil(zylinder(0.02, 0.03, 1.3, 6), F.holzDunkel, 0.72, 0.97, 0);
      u.teil(quader(0.03, 0.03, 0.6), F.holzDunkel, 0.72, 1.35, 0);
      rohr(u, [0.72, 1.6, 0], [-0.5, 1.5, 0], 0.006, F.kohle);
      for (let i = 0; i < 5; i++) u.teil(kegel(0.05, 0.12, 3), i % 2 ? F.rot : F.creme, 0.52 - i * 0.2, 1.52 - i * 0.016, 0, { rz: Math.PI, sz: 0.2 });
      u.teil(quader(0.2, 0.12, 0.012), F.rot, 0.83, 1.55, 0);
      for (let i = 0; i < 4; i++) u.teil(quader(0.15, 0.025, 0.62), i % 2 ? F.rot : F.creme, -1.0 + i * 0.15 + 0.07, 0.66, 0, { name: 'dach2' });
      for (const s of [-1, 1]) u.teil(quader(0.02, 0.32, 0.02), F.eisen, -1.0, 0.5, s * 0.29);
      u.teil(kasten(0.34, 0.1, 0.16, 0.04), F.holz, -0.3, 0.8, -0.2);
      u.teil(torus(0.06, 0.015), F.eisen, 1.0, 0.25, 0.3);
      u.teil(quader(0.02, 0.16, 0.02), F.eisen, 1.0, 0.33, 0.3);
    },
    { hub: 0.025, tempo: 1.1, schaukel: 0.02, ry: 0.06 },
  );
  // Hafenkontor
  mauerwerk(b, 1.3, 1.0, 0.95, { x: -1.45, z: 1.05, y0: K, fries: false });
  b.teil(stumpf(1.5, 1.15, 0.5, 0.45), F.schiefer, -1.45, K + 1.27, 1.05, { name: 'dach' });
  b.teil(quader(0.7, 0.05, 0.54), F.patinaDunkel, -1.45, K + 1.54, 1.05, { name: 'dach2' });
  tuer(b, -1.72, 1.525, 0, F.gruen, { w: 0.36, h: 0.7, rahmen: F.sandstein, beschlag: F.messing, y0: K, stufen: 0 });
  fenster(b, -1.2, K + 0.6, 1.525, 0, { w: 0.34, h: 0.34, rahmen: F.sandstein, kreuz: true, bank: true });
  fenster(b, -0.8, K + 0.6, 1.05, P2, { w: 0.34, h: 0.34, rahmen: F.sandstein, kreuz: true });
  tafel(b, 'DOCK', -1.2, K + 0.94, 1.54, 0, 0.5, 0.13);
  wandlaterne(b, -1.72, K + 0.95, 1.53);
  const rk = abzug(b, -1.75, K + 1.3, 0.85, 0.6);
  // Dampfkran: Ausleger über dem Wasser, die Last pendelt
  b.mit(1.55, K, 1.2, 0.3, () => {
    b.teil(quader(0.74, 0.12, 0.74), F.eisen, 0, 0.06, 0);
    b.teil(kasten(0.58, 0.7, 0.56, 0.03), F.gruen, 0, 0.47, 0);
    fenster(b, 0, 0.55, -0.28, Math.PI, { w: 0.3, h: 0.26, rahmen: F.eisenHell });
    fenster(b, -0.29, 0.55, 0, -P2, { w: 0.3, h: 0.26, rahmen: F.eisenHell });
    b.teil(stumpf(0.68, 0.66, 0.16, 0.6), F.patina, 0, 0.9, 0, { name: 'dach2' });
    b.teil(zylinder(0.15, 0.15, 0.6, 8), F.kupfer, 0.02, 0.45, 0.42, MS);
    b.teil(halbkugel(0.15, 8), F.kupfer, 0.02, 0.75, 0.42, { metall: true, sy: 0.6 });
    b.teil(zylinder(0.155, 0.155, 0.04, 8), F.messing, 0.02, 0.55, 0.42, MS);
    abzug(b, 0.02, 0.82, 0.42, 0.45);
    dampf(b, 0.02, 1.4, 0.42, { s: 0.8, tempo: 0.5 });
    for (const s of [-1, 1]) rohr(b, [s * 0.16, 0.8, -0.26], [s * 0.04, 2.1, -1.5], 0.03, F.eisen);
    for (let i = 0; i < 4; i++) rohr(b, [(i % 2 ? 1 : -1) * (0.15 - i * 0.025), 0.9 + i * 0.3, -0.36 - i * 0.28], [(i % 2 ? -1 : 1) * (0.12 - i * 0.025), 1.2 + i * 0.3, -0.64 - i * 0.28], 0.012, F.eisen);
    rohr(b, [0, 0.98, 0], [0, 2.1, -1.5], 0.008, F.kohle);
    b.teil(zylinder(0.07, 0.07, 0.06, 8), F.messing, 0, 2.1, -1.5, { rz: P2, metall: true });
    getriebe(b, 0.3, 0.5, 0.05, 0.17, 0.9, { ry: P2, zaehne: 8 });
    pendelnd(
      b,
      0,
      2.08,
      -1.5,
      (u) => {
        u.teil(quader(0.012, 1.0, 0.012), F.kohle, 0, -0.5, 0);
        u.teil(torus(0.04, 0.012), F.eisen, 0, -1.02, 0);
        u.teil(quader(0.32, 0.26, 0.3), F.holzHell, 0, -1.22, 0);
        for (const yy of [-1.14, -1.3]) u.teil(quader(0.33, 0.03, 0.31), F.holzDunkel, 0, yy, 0);
      },
      { achse: 'x', winkel: 0.09, tempo: 1.2 },
    );
  });
  // Steg, Poller mit Tauen, Kohle für den Dampfer, Fässer, Kisten
  b.teil(quader(0.55, 0.05, 1.35), F.holz, -1.8, 0.31, -0.2);
  for (let i = 0; i < 6; i++) b.teil(quader(0.55, 0.006, 0.015), F.holzDunkel, -1.8, 0.338, -0.8 + i * 0.24, { keinSchatten: true });
  for (const pz of [0.3, -0.25, -0.8]) for (const s of [-1, 1]) b.teil(zylinder(0.045, 0.045, 0.5, 6), F.holzDunkel, -1.8 + s * 0.25, 0.2, pz);
  for (const px of [-0.45, 1.0]) {
    b.teil(zylinder(0.06, 0.07, 0.2, 8), F.eisen, px, K + 0.14, 0.52);
    b.teil(zylinder(0.085, 0.085, 0.04, 8), F.eisen, px, K + 0.25, 0.52);
    rohr(b, [px, K + 0.18, 0.5], [px + 0.15, 0.52, -0.6], 0.012, F.sandstein);
  }
  kleintier(b, -0.45, 0.52, 'taube', '#f3f3f0', { y0: K + 0.27, ry: -1.2 });
  b.teil(ikosaeder(0.34, 1), F.kohle, 0.35, K + 0.05, 1.4, { flach: true, sy: 0.55 });
  b.teil(quader(0.03, 0.6, 0.03), F.holzHell, 0.62, K + 0.28, 1.3, { rz: -0.5 });
  b.teil(quader(0.14, 0.02, 0.16), F.eisenHell, 0.47, K + 0.56, 1.3, { rz: -0.5 });
  fass(b, -0.45, K, 1.45, 1.0, F.holz, F.eisen);
  fass(b, -0.15, K, 1.7, 0.9, F.holzHell, F.eisen);
  kiste(b, 0.85, K, 1.72, 0.9, F.holzHell, 0.5);
  gaslaterne(b, 2.05, K, 0.75, 1.4);
  gaslaterne(b, -0.6, K, 0.75, 1.4);
  // Boje
  wippend(
    b,
    1.85,
    0.18,
    -1.95,
    (u) => {
      u.teil(zylinder(0.14, 0.16, 0.14, 8), F.rot, 0, 0.02, 0);
      u.teil(kegel(0.12, 0.3, 8), F.creme, 0, 0.24, 0);
      u.teil(kugel(0.045, 6, 5), F.gaslicht, 0, 0.42, 0, LICHT);
      u.licht(0, 0.42, 0, 1.3);
    },
    { hub: 0.03, tempo: 1.6, schaukel: 0.12 },
  );
  return { rauch: [V(-0.1, 1.95, -1.0), rk], hoehe: 3.2 };
};

/** E284: Messing-Springer (Fuß auf y = 0, Höhe ≈ 0,5·s) mit einem Zahnrad als Mähne */
function zahnradSpringer(u: Bausatz, s = 1) {
  u.mit(0, 0, 0, 0, () => {
    u.teil(zylinder(0.13, 0.15, 0.05, 12), F.messing, 0, 0.025, 0, MS);
    u.teil(zylinder(0.07, 0.1, 0.12, 10), F.messing, 0, 0.14, 0, MS);
    u.teil(quader(0.1, 0.24, 0.13), F.messing, 0, 0.3, -0.01, { rx: -0.25, metall: true });
    u.teil(quader(0.09, 0.09, 0.2), F.messing, 0, 0.4, 0.05, { rx: 0.35, metall: true });
    u.teil(quader(0.07, 0.04, 0.06), F.kupfer, 0, 0.36, 0.16, { rx: 0.35, metall: true });
    for (const sx of [-1, 1]) {
      u.teil(kegel(0.02, 0.07, 4), F.messing, sx * 0.03, 0.47, -0.04, MS);
      u.teil(kugel(0.016, 6, 4), F.glut, sx * 0.047, 0.43, 0.07, LICHT);
    }
    u.mit(0, 0.31, -0.1, P2, () => zahnrad(u, 0.1, { farbe: F.kupfer, zaehne: 10, dick: 0.03, nabe: F.messing }));
  }, s);
}

/** E284: Schachhaus = Schachklub mit Messing-Turm in Form der Turm-Figur, obenauf der Zahnrad-Springer, davor ein Brett mit Figuren */
const schachhaus: Bauer = (b) => {
  platz(b);
  const mx = -0.85;
  const mz = -1.15;
  const vz = mz + 0.75;
  weg(b, vz + 0.2, mx + 0.35, 0.7);
  // Klubhaus mit Mansarde
  mauerwerk(b, 2.0, 1.3, 1.5, { x: mx, z: mz, farbe: F.backsteinHell });
  const top = mansarde(b, 2.16, 1.66, 0.55, BODEN + 1.32, { x: mx, z: mz });
  gaube(b, mx - 0.4, BODEN + 1.35, mz + 0.62);
  portal(b, mx + 0.35, vz, F.gruen, 2, { w: 0.46, h: 0.8 });
  fen(b, mx - 0.5, BODEN + 0.72, vz, 0, { h: 0.5 });
  fen(b, mx - 1.0, BODEN + 0.72, mz, -P2, { h: 0.5 });
  tafel(b, 'SCHACHKLUB', mx - 0.05, BODEN + 1.12, vz + 0.04, 0, 1.2, 0.17);
  wandlaterne(b, mx - 0.12, BODEN + 0.85, vz + 0.02);
  // Brett-Fries unter dem Gesims
  for (let i = 0; i < 14; i++) b.teil(quader(0.13, 0.1, 0.02), i % 2 ? F.eisen : F.creme, mx - 0.845 + i * 0.13, BODEN + 1.27, vz + 0.075, { keinSchatten: true });
  const rauch = schlot(b, mx - 0.55, top - 0.1, mz - 0.35, 0.55);
  // Messing-Turm: Fuß, Schaft mit Kupferbändern und Nieten, Kragen, Zinnen
  const tx = 1.3;
  const tz = -1.15;
  b.mit(tx, BODEN, tz, 0, () => {
    b.teil(zylinder(0.66, 0.72, 0.2, 16), F.eisen, 0, 0.1, 0);
    b.teil(zylinder(0.58, 0.64, 0.14, 16), F.messing, 0, 0.27, 0, MS);
    b.teil(zylinder(0.44, 0.52, 1.8, 16), F.messing, 0, 1.24, 0, MS);
    for (const y of [0.6, 1.25, 1.9]) {
      b.teil(zylinder(0.5 - y * 0.02, 0.5 - y * 0.02, 0.06, 16), F.kupfer, 0, y, 0, MS);
      for (let k = 0; k < 10; k++) b.teil(kugel(0.016, 5, 4), F.messing, Math.sin((k * Math.PI) / 5) * (0.52 - y * 0.02), y, Math.cos((k * Math.PI) / 5) * (0.52 - y * 0.02), MS);
    }
    b.teil(zylinder(0.62, 0.46, 0.26, 16), F.messing, 0, 2.27, 0, MS);
    b.teil(zylinder(0.56, 0.56, 0.06, 16), F.patinaDunkel, 0, 2.41, 0, { name: 'dach' });
    for (let k = 0; k < 8; k++) {
      const a = (k * 2 * Math.PI) / 8;
      b.teil(quader(0.24, 0.22, 0.14), F.messing, Math.cos(a) * 0.52, 2.52, Math.sin(a) * 0.52, { ry: -a, metall: true });
      b.teil(quader(0.25, 0.03, 0.15), F.patinaDunkel, Math.cos(a) * 0.52, 2.645, Math.sin(a) * 0.52, { ry: -a, name: 'dach2' });
    }
    fen(b, 0, 0.95, 0.47, 0, { rund: true, w: 0.26 });
    fen(b, 0, 1.6, 0.46, 0, { h: 0.4, w: 0.26 });
    fen(b, 0.47, 1.25, 0, P2, { rund: true, w: 0.22 });
    manometer(b, -0.33, 1.5, 0.34, -0.75, 0.08, true);
    b.licht(0, 1.6, 0.7, 1.0);
    // Getriebe an der Seite
    getriebe(b, -0.48, 0.85, 0, 0.22, 0.6, { ry: -P2, farbe: F.kupfer });
    getriebe(b, -0.5, 1.18, 0.22, 0.13, -1.0, { ry: -P2 });
    // obenauf: der Zahnrad-Springer dreht sich auf einem liegenden Zahnrad
    b.teil(zylinder(0.03, 0.04, 0.3, 6), F.eisen, 0, 2.55, 0);
    drehend(b, 0, 2.7, 0, (u) => {
      zahnrad(u, 0.28, { liegend: true, zaehne: 14, dick: 0.05 });
      u.mit(0, 0.03, 0, 0, () => zahnradSpringer(u, 1.5));
    }, { achse: 'y', tempo: 0.3 });
  });
  // Brett vorn rechts: Holzrahmen mit Messing-Ecken, Felder Creme/Eisen
  const feld = 0.17;
  const bx = 0.9;
  const bz = 0.85;
  b.teil(kasten(feld * 8 + 0.14, 0.05, feld * 8 + 0.14, 0.02), F.holzDunkel, bx, BODEN + 0.025, bz);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(kugel(0.04, 6, 5), F.messing, bx + sx * 0.75, BODEN + 0.05, bz + sz * 0.75, MS);
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 8; j++) b.teil(quader(feld - 0.012, 0.02, feld - 0.012), (i + j) % 2 ? F.eisen : F.creme, bx - 0.595 + i * feld, BODEN + 0.055, bz - 0.595 + j * feld, { keinSchatten: true });
  const hell = F.sandstein;
  const dunkel = F.holzDunkel;
  const stellung: [Parameters<typeof schachfigur>[1], number, number, string][] = [
    ['koenig', 6, 7, hell], ['turm', 5, 7, hell], ['bauer', 6, 6, hell], ['bauer', 7, 5, hell], ['springer', 2, 5, hell], ['dame', 3, 4, hell],
    ['koenig', 6, 0, dunkel], ['turm', 0, 0, dunkel], ['bauer', 5, 1, dunkel], ['bauer', 6, 1, dunkel], ['laeufer', 4, 2, dunkel], ['springer', 5, 2, dunkel],
  ];
  for (const [art, i, j, f] of stellung) schachfigur(b, art, bx - 0.595 + i * feld, BODEN + 0.065, bz - 0.595 + j * feld, f, 0.55, f === dunkel ? Math.PI : 0);
  // Tischchen mit Dampf-Schachuhr, Bank, Laterne
  b.mit(-1.35, BODEN, 1.1, 0.3, () => {
    b.teil(zylinder(0.035, 0.06, 0.38, 8), F.eisen, 0, 0.19, 0);
    b.teil(zylinder(0.24, 0.24, 0.04, 12), F.holz, 0, 0.4, 0);
    b.teil(kasten(0.24, 0.12, 0.09, 0.01), F.holzDunkel, 0, 0.48, 0);
    for (const sx of [-1, 1]) {
      b.teil(zylinder(0.04, 0.04, 0.012, 10), F.creme, sx * 0.06, 0.49, 0.046, { rx: P2 });
      b.teil(torus(0.04, 0.008), F.messing, sx * 0.06, 0.49, 0.052, MS);
    }
    pulsierend(b, 0.06, 0.54, 0, (u) => u.teil(zylinder(0.014, 0.014, 0.04, 6), F.messing, 0, 0.02, 0, MS), { von: 0.55, bis: 1, tempo: 2, nurY: true });
    b.teil(zylinder(0.012, 0.012, 0.08, 5), F.kupfer, -0.08, 0.57, -0.02, MS);
  });
  dampf(b, -1.35 - 0.08 * Math.cos(0.3), BODEN + 0.62, 1.1 + 0.08 * Math.sin(0.3) - 0.02, { s: 0.35, hub: 0.4 });
  sitzbank(b, -1.35, BODEN, 1.75, Math.PI);
  gaslaterne(b, 1.95, BODEN, 1.95);
  buchs(b, 0.15, BODEN, -0.05, 0.9);
  return { rauch: [rauch], hoehe: BODEN + 3.5 };
};

const ZIEGEL = '#8a4a3a';
interface HausFarben {
  stein: string;
  dach: string;
  tuer: string;
  name: string;
}
type HausErgebnis = { hoehe: number; rauch: THREE.Vector3[] };

/** Stadthaus: schmal und hoch, Mansarddach, Erker, Kessel an der Seite */
function stadthaus(b: Bausatz, f: HausFarben): HausErgebnis {
  const mx = -0.3;
  const mz = -0.55;
  const vz = 0.4;
  mauerwerk(b, 2.3, 2.7, 1.9, { x: mx, z: mz, farbe: f.stein });
  const oben = mansarde(b, 2.44, 2.04, 0.7, BODEN + 2.74, { x: mx, z: mz, farbe: f.dach });
  gaube(b, mx, BODEN + 2.8, mz + 0.86);
  weg(b, 0.75, mx - 0.6, 0.7);
  portal(b, mx - 0.6, vz, f.tuer, 2, { w: 0.46, h: 0.84 });
  fen(b, mx + 0.5, BODEN + 0.75, vz, 0, { w: 0.5, h: 0.5 });
  fen(b, mx - 0.6, BODEN + 1.95, vz, 0, { w: 0.3, h: 0.5 });
  tafel(b, f.name, mx - 0.6, BODEN + 1.42, vz + 0.03, 0, 0.8, 0.14);
  // Erker über zwei Geschosse
  b.teil(kasten(0.9, 1.05, 0.3, 0.02), F.creme, mx + 0.5, BODEN + 1.85, vz + 0.13);
  b.teil(stumpf(0.94, 0.34, 0.14, 0.65), F.holzDunkel, mx + 0.5, BODEN + 1.26, vz + 0.13, { rx: Math.PI });
  for (const dx of [-0.27, 0, 0.27]) fenster(b, mx + 0.5 + dx, BODEN + 1.9, vz + 0.28, 0, { w: 0.19, h: 0.6, rahmen: F.holzDunkel });
  b.teil(stumpf(0.98, 0.38, 0.24, 0.5), F.patina, mx + 0.5, BODEN + 2.5, vz + 0.13, { name: 'dach2' });
  for (const dz of [-0.4, 0.4]) for (const yy of [0.85, 1.9]) fen(b, mx - 1.15, BODEN + yy, mz + dz, -P2, { h: 0.5, w: 0.28 });
  wandlaterne(b, mx - 0.18, BODEN + 1.05, vz + 0.02);
  // Seite: Räderwerk, Kessel mit Leitung
  getriebe(b, mx + 1.17, BODEN + 1.7, mz + 0.3, 0.26, 0.7, { ry: P2, zaehne: 10 });
  kessel(b, 1.5, BODEN, -0.2, 0.24, 0.7);
  rohrzug(b, [[1.5, BODEN + 0.95, -0.2], [1.5, BODEN + 1.2, -0.2], [mx + 1.2, BODEN + 1.2, -0.2], [mx + 1.2, BODEN + 2.75, -0.2]], 0.04);
  dampf(b, mx + 1.2, BODEN + 2.78, -0.2, { s: 0.7 });
  fass(b, 1.55, BODEN, 0.75, 0.9, F.holz, F.eisen);
  buchs(b, mx + 0.2, BODEN, 1.0, 0.8);
  gaslaterne(b, -1.95, BODEN, 1.3, 1.4);
  return { hoehe: oben + 0.9, rauch: [schlot(b, mx - 0.7, oben - 0.2, mz - 0.3, 0.9), schlot(b, mx + 0.7, oben - 0.2, mz - 0.3, 0.7, 0.12)] };
}
/** Werkstatthaus: niedrige Halle mit Sheddach, hohem Schlot und großem Schwungrad */
function werkstatthaus(b: Bausatz, f: HausFarben): HausErgebnis {
  const mz = -0.6;
  const vz = 0.4;
  mauerwerk(b, 3.2, 1.5, 2.0, { z: mz, farbe: f.stein, gesims: false });
  b.teil(quader(3.26, 0.07, 2.06), F.sandstein, 0, BODEN + 1.49, mz);
  const oben = sheddach(b, 0, BODEN + 1.52, mz, 3.2, 2.0, 2, f.stein, f.dach);
  weg(b, 0.5, -1.05, 0.7);
  portal(b, -1.05, vz, f.tuer, 1, { w: 0.46, h: 0.84 });
  b.teil(quader(1.0, 1.1, 0.05), F.holz, 0.0, BODEN + 0.55, vz + 0.02);
  for (const yy of [0.25, 0.85]) b.teil(quader(1.0, 0.05, 0.02), F.eisen, 0.0, BODEN + yy, vz + 0.05);
  b.teil(quader(0.02, 1.1, 0.02), F.kohle, 0.0, BODEN + 0.55, vz + 0.05);
  tafel(b, f.name, -0.3, BODEN + 1.3, vz + 0.03, 0, 1.3, 0.14);
  fen(b, -0.5, BODEN + 0.8, vz, 0, { rund: true, w: 0.3, rahmen: F.eisenHell });
  // Schwungrad mit Riemen zum kleinen Rad
  getriebe(b, 1.1, BODEN + 0.8, vz + 0.08, 0.42, 0.6, { zaehne: 14, speichen: 3 });
  getriebe(b, 1.42, BODEN + 1.3, vz + 0.08, 0.16, -1.57, { zaehne: 7, farbe: F.kupfer });
  for (const dz of [-0.45, 0.45]) for (const s of [-1, 1]) fen(b, s * 1.6, BODEN + 0.9, mz + dz, s * P2, { h: 0.56 });
  // hoher Fabrikschlot
  b.teil(zylinder(0.24, 0.28, 0.4, 8), F.sandsteinDunkel, -1.25, BODEN + 0.2, mz - 0.55);
  b.teil(zylinder(0.14, 0.22, 3.0, 8), F.backsteinDunkel, -1.25, BODEN + 1.9, mz - 0.55);
  for (const yy of [1.4, 2.4, 3.2]) b.teil(zylinder(0.19 - yy * 0.015, 0.19 - yy * 0.015, 0.05, 8), F.messing, -1.25, BODEN + yy, mz - 0.55, MS);
  // Amboss, Kisten, Rohre
  b.mit(-1.7, BODEN, 1.3, 0.3, () => {
    b.teil(quader(0.24, 0.3, 0.24), F.holzDunkel, 0, 0.15, 0);
    b.teil(quader(0.34, 0.1, 0.14), F.eisen, 0, 0.35, 0);
    b.teil(kegel(0.06, 0.16, 6), F.eisen, 0.24, 0.36, 0, { rz: -P2 });
  });
  for (let i = 0; i < 3; i++) b.teil(zylinder(0.06, 0.06, 0.9, 7), F.kupfer, 1.75, BODEN + 0.06 + (i === 2 ? 0.1 : 0), 1.2 + (i === 2 ? 0.07 : i * 0.14), { rz: P2, ry: P2, metall: true });
  kiste(b, 1.8, BODEN, -0.2, 1.0, F.holzHell, 0.1);
  gaslaterne(b, -2.0, BODEN, 0.7, 1.4);
  return { hoehe: Math.max(oben, BODEN + 3.4) + 0.4, rauch: [V(-1.25, BODEN + 3.5, mz - 0.55)] };
}
/** Turmhaus: Giebelhaus mit rundem Eckturm unter einer Kupferhaube, Garten */
function turmhaus(b: Bausatz, f: HausFarben): HausErgebnis {
  const mx = 0.4;
  const mz = -0.55;
  const vz = 0.4;
  mauerwerk(b, 2.3, 1.7, 1.9, { x: mx, z: mz, farbe: f.stein });
  satteldach(b, 2.3, 1.9, 1.0, BODEN + 1.74, f.dach, { x: mx, z: mz, giebel: f.stein, ueberstand: 0.18, first: F.patinaDunkel });
  for (const s of [-1, 1]) rose(b, mx + s * 1.16, BODEN + 2.1, mz, s * P2, 0.18);
  weg(b, 0.6, mx, 0.7);
  portal(b, mx, vz, f.tuer, 1, { w: 0.46, h: 0.84 });
  for (const s of [-1, 1]) fen(b, mx + s * 0.72, BODEN + 0.85, vz, 0, { w: 0.3, h: 0.5 });
  tafel(b, f.name, mx, BODEN + 1.45, vz + 0.03, 0, 1.2, 0.14);
  wandlaterne(b, mx + 0.38, BODEN + 1.0, vz + 0.02);
  for (const dz of [-0.4, 0.4]) fen(b, mx + 1.15, BODEN + 0.9, mz + dz, P2, { h: 0.5, w: 0.28 });
  // Eckturm
  const tx = -1.1;
  const tz = -0.05;
  b.teil(zylinder(0.6, 0.64, 2.9, 12), f.stein, tx, BODEN + 1.45, tz);
  b.teil(zylinder(0.68, 0.7, 0.24, 12), F.sandsteinDunkel, tx, BODEN + 0.12, tz);
  for (const yy of [1.2, 2.2, 2.86]) b.teil(zylinder(0.64, 0.64, 0.07, 12), F.sandstein, tx, BODEN + yy, tz);
  for (const [a, yy] of [[0, 0.8], [-0.9, 1.7], [0.5, 1.7], [0, 2.5]] as const) fen(b, tx + Math.sin(a) * 0.61, BODEN + yy, tz + Math.cos(a) * 0.61, a, { w: 0.22, h: 0.4 });
  b.teil(kegel(0.76, 1.2, 12), F.patina, tx, BODEN + 3.5, tz, { name: 'dach2' });
  b.teil(kugel(0.05, 6, 5), F.messing, tx, BODEN + 4.12, tz, MS);
  wetterfahne(b, tx, BODEN + 4.12, tz, 0.8);
  rohrzug(b, [[tx + 0.62, BODEN + 0.3, tz + 0.2], [tx + 0.62, BODEN + 2.0, tz + 0.2], [mx - 1.1, BODEN + 2.0, mz + 0.5]], 0.035);
  ventil(b, tx + 0.62, BODEN + 1.0, tz + 0.23);
  // Garten
  sitzbank(b, 1.5, BODEN, 1.3, -0.4);
  buchs(b, -0.25, BODEN, 1.1, 0.9);
  buchs(b, -1.8, BODEN, 1.2, 0.8);
  gaslaterne(b, 2.0, BODEN, 0.6, 1.4);
  kleintier(b, 0.9, 1.5, 'katze', '#d9d0c0', { ry: 2.2, y0: BODEN });
  return { hoehe: BODEN + 4.6, rauch: [schlot(b, mx + 0.6, BODEN + 2.1, mz - 0.4, 1.0)] };
}
/** Rundhaus (alter Gasbehälter): Eisengerüst, Kuppel, drehender Lüfter */
function rundhaus(b: Bausatz, f: HausFarben): HausErgebnis {
  const cz = -0.4;
  b.teil(zylinder(1.2, 1.24, 1.8, 16), f.stein, 0, BODEN + 0.9, cz);
  b.teil(zylinder(1.28, 1.3, 0.24, 16), F.sandsteinDunkel, 0, BODEN + 0.12, cz);
  for (const yy of [0.55, 0.85, 1.15, 1.45]) b.teil(zylinder(1.215, 1.225, 0.014, 16), F.fuge, 0, BODEN + yy, cz, { keinSchatten: true });
  b.teil(zylinder(1.3, 1.24, 0.1, 16), F.sandstein, 0, BODEN + 1.82, cz);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + 0.39;
    b.teil(quader(0.07, 2.2, 0.07), F.eisen, Math.sin(a) * 1.3, BODEN + 1.1, cz + Math.cos(a) * 1.3, { ry: a });
    b.teil(kugel(0.05, 6, 5), F.messing, Math.sin(a) * 1.3, BODEN + 2.24, cz + Math.cos(a) * 1.3, MS);
  }
  b.teil(torus(1.3, 0.025), F.eisen, 0, BODEN + 2.12, cz, { rx: P2 });
  kuppel(b, 0, BODEN + 1.86, cz, 1.2, f.dach === F.schiefer ? F.patina : f.dach, { sy: 0.6, name: 'dach' });
  b.teil(zylinder(0.2, 0.26, 0.2, 8), F.eisen, 0, BODEN + 2.62, cz);
  drehend(b, 0, BODEN + 2.78, cz, (u) => {
    for (let i = 0; i < 6; i++) u.teil(quader(0.3, 0.02, 0.1), F.messing, Math.cos((i * Math.PI) / 3) * 0.17, 0, Math.sin((i * Math.PI) / 3) * 0.17, { ry: -(i * Math.PI) / 3, rx: 0.5, metall: true });
    u.teil(kegel(0.07, 0.12, 6), F.kupfer, 0, 0.04, 0, MS);
  }, { achse: 'y', tempo: 2.6 });
  for (const a of [-1.0, 1.0, 2.2, -2.2]) fen(b, Math.sin(a) * 1.21, BODEN + 1.05, cz + Math.cos(a) * 1.21, a, { rund: true, w: 0.34, rahmen: F.eisenHell });
  // Vorbau mit Tür
  mauerwerk(b, 0.9, 1.25, 0.5, { z: cz + 1.25, farbe: f.stein, fries: false, ecken: false });
  b.teil(stumpf(1.0, 0.6, 0.22, 0.6), F.patinaDunkel, 0, BODEN + 1.38, cz + 1.25, { name: 'dach2' });
  weg(b, cz + 1.6, 0, 0.7);
  portal(b, 0, cz + 1.5, f.tuer, 1, { w: 0.44, h: 0.8 });
  tafel(b, f.name, 0, BODEN + 1.6, cz + 1.2, 0, 1.1, 0.14);
  // Ringleitung mit Ventil
  rohrzug(b, [[1.0, BODEN + 0.5, cz + 0.85], [1.45, BODEN + 0.5, cz + 0.85], [1.45, BODEN + 0.5, cz - 0.3], [1.45, BODEN + 1.6, cz - 0.3]], 0.05);
  ventil(b, 1.45, BODEN + 0.5, cz + 0.3, P2, 0.09);
  manometer(b, 1.45, BODEN + 1.0, cz - 0.24, 0, 0.08);
  dampf(b, 1.45, BODEN + 1.62, cz - 0.3, { s: 0.7 });
  gaslaterne(b, -1.95, BODEN, 1.2, 1.4);
  fass(b, -1.6, BODEN, 0.9, 0.9, F.holz, F.eisen);
  kiste(b, 1.75, BODEN, 1.4, 0.9, F.holzHell, 0.4);
  return { hoehe: BODEN + 3.2, rauch: [V(0, BODEN + 2.95, cz)] };
}
/** Villa mit Wintergarten aus Eisen und Glas, Windrad auf dem First */
function villa(b: Bausatz, f: HausFarben): HausErgebnis {
  const mx = -0.6;
  const mz = -0.55;
  const vz = 0.4;
  mauerwerk(b, 2.1, 2.0, 1.9, { x: mx, z: mz, farbe: f.stein });
  satteldach(b, 2.1, 1.9, 0.95, BODEN + 2.04, f.dach, { x: mx, z: mz, giebel: f.stein, ueberstand: 0.18, first: F.patinaDunkel });
  weg(b, 0.6, mx - 0.45, 0.7);
  portal(b, mx - 0.45, vz, f.tuer, 2, { w: 0.46, h: 0.84 });
  fen(b, mx + 0.5, BODEN + 0.8, vz, 0, { w: 0.4, h: 0.5 });
  for (const dx of [-0.5, 0.5]) fen(b, mx + dx, BODEN + 1.6, vz, 0, { w: 0.3, h: 0.4 });
  tafel(b, f.name, mx, BODEN + 1.25, vz + 0.03, 0, 1.2, 0.13);
  for (const yy of [0.85, 1.55]) fen(b, mx - 1.05, BODEN + yy, mz, -P2, { h: 0.44, w: 0.28 });
  // Windrad auf dem First
  b.teil(zylinder(0.02, 0.03, 0.7, 5), F.eisen, mx + 0.6, BODEN + 3.3, mz);
  drehend(b, mx + 0.6, BODEN + 3.62, mz + 0.06, (u) => {
    for (let i = 0; i < 8; i++) u.teil(quader(0.26, 0.07, 0.012), i % 2 ? F.messing : F.kupfer, Math.cos((i * Math.PI) / 4) * 0.16, Math.sin((i * Math.PI) / 4) * 0.16, 0, { rz: (i * Math.PI) / 4, rx: 0.3, metall: true });
    u.teil(kugel(0.04, 6, 5), F.eisen, 0, 0, 0.01);
  }, { tempo: 1.8 });
  b.teil(kegel(0.07, 0.24, 3), F.rot, mx + 0.6, BODEN + 3.62, mz - 0.2, { rx: -P2, sx: 0.2 });
  // Wintergarten
  const wx = 1.15;
  const wz = -0.3;
  b.teil(kasten(1.3, 0.3, 1.5, 0.02), f.stein, wx, BODEN + 0.15, wz);
  for (const s of [-1, 1]) {
    b.teil(quader(1.2, 0.8, 0.03), glas(), wx, BODEN + 0.7, wz + s * 0.72);
    for (let i = 0; i <= 3; i++) b.teil(quader(0.035, 0.84, 0.045), F.eisen, wx - 0.6 + i * 0.4, BODEN + 0.72, wz + s * 0.72);
  }
  b.teil(quader(0.03, 0.8, 1.4), glas(), wx + 0.62, BODEN + 0.7, wz);
  for (let i = 0; i <= 3; i++) b.teil(quader(0.045, 0.84, 0.035), F.eisen, wx + 0.62, BODEN + 0.72, wz - 0.72 + i * 0.48);
  b.teil(zylinder(0.74, 0.74, 1.26, 10), glas(), wx, BODEN + 1.1, wz, { rz: P2, sx: 0.5 });
  for (let i = 0; i <= 3; i++) b.teil(zylinder(0.755, 0.755, 0.03, 10), F.eisen, wx - 0.6 + i * 0.4, BODEN + 1.1, wz, { rz: P2, sx: 0.5 });
  b.teil(quader(1.3, 0.04, 0.04), F.messing, wx, BODEN + 1.49, wz, MS);
  for (const [px, pz, s] of [[1.5, 0.75, 1], [0.85, 0.8, 0.8], [1.95, 0.3, 0.7]] as const) {
    b.teil(zylinder(0.1 * s, 0.08 * s, 0.14 * s, 7), F.kupfer, px, BODEN + 0.07 * s, pz, MS);
    b.teil(kegel(0.16 * s, 0.5 * s, 5), '#4d7d46', px, BODEN + 0.38 * s, pz, { flach: true });
  }
  sitzbank(b, 0.3, BODEN, 1.45, 0.15);
  gaslaterne(b, -2.0, BODEN, 1.2, 1.4);
  buchs(b, mx + 0.05, BODEN, 0.9, 0.85);
  return { hoehe: BODEN + 3.9, rauch: [schlot(b, mx - 0.55, BODEN + 2.4, mz - 0.35, 1.0)] };
}

/** Jedes weitere Gebäude: eines von fünf Häusern, Farben fest aus rnd */
const haus: Bauer = (b, g, rnd) => {
  const form = Math.floor(rnd() * 5) % 5;
  const f: HausFarben = {
    stein: [F.backstein, F.backsteinHell, F.backsteinDunkel][Math.floor(rnd() * 3) % 3]!,
    dach: [F.schiefer, F.patinaDunkel, ZIEGEL][Math.floor(rnd() * 3) % 3]!,
    tuer: [F.gruen, F.rot, F.blau, F.holzDunkel][Math.floor(rnd() * 4) % 4]!,
    name: g.name.toUpperCase().slice(0, 14),
  };
  platz(b, form === 2 || form === 4 ? F.rasen : F.pflasterHell);
  return [stadthaus, werkstatthaus, turmhaus, rundhaus, villa][form]!(b, f);
};

/** Baustelle: halbe Mauern im Eisengerüst, Dampfwinde, Ladebaum mit pendelnden Rohren */
const baustelle: Bauer = (b) => {
  platz(b, F.sandsteinDunkel);
  mauerwerk(b, 2.6, 0.9, 0.3, { z: -1.0, gesims: false, ecken: false });
  mauerwerk(b, 0.3, 0.6, 1.8, { x: -1.15, z: -0.1, gesims: false, ecken: false });
  mauerwerk(b, 0.3, 1.3, 1.2, { x: 1.15, z: -0.4, gesims: false, ecken: false });
  for (const gx of [-1.0, 0, 1.0])
    for (const gz of [0.2, -0.7]) {
      b.teil(quader(0.05, 2.2, 0.05), F.eisen, gx, BODEN + 1.1, gz);
      b.teil(kugel(0.04, 5, 4), F.messing, gx, BODEN + 2.22, gz, MS);
    }
  for (const yy of [0.9, 1.7]) {
    b.teil(quader(2.3, 0.04, 1.0), F.holzHell, 0, BODEN + yy, -0.25);
    b.teil(quader(2.1, 0.03, 0.03), F.eisen, 0, BODEN + yy + 0.35, 0.2);
  }
  rohr(b, [-1.0, BODEN + 0.1, 0.2], [0, BODEN + 0.9, 0.2], 0.015, F.eisen);
  rohr(b, [1.0, BODEN + 0.9, 0.2], [0, BODEN + 1.7, 0.2], 0.015, F.eisen);
  b.teil(quader(0.05, 1.3, 0.05), F.holzHell, -0.5, BODEN + 0.5, 0.45, { rx: 0.55 });
  // Ladebaum mit pendelnder Last
  b.teil(quader(0.4, 0.1, 0.4), F.eisen, 1.6, BODEN + 0.05, 0.9);
  b.teil(zylinder(0.04, 0.05, 2.4, 6), F.eisen, 1.6, BODEN + 1.2, 0.9);
  rohr(b, [1.6, BODEN + 1.0, 0.9], [0.5, BODEN + 2.5, 0.4], 0.03, F.eisen);
  rohr(b, [1.6, BODEN + 2.4, 0.9], [0.5, BODEN + 2.5, 0.4], 0.008, F.kohle);
  pendelnd(
    b,
    0.5,
    BODEN + 2.48,
    0.4,
    (u) => {
      u.teil(quader(0.012, 0.7, 0.012), F.kohle, 0, -0.35, 0);
      for (let i = 0; i < 3; i++) u.teil(zylinder(0.05, 0.05, 0.8, 6), F.kupfer, 0, -0.76 - (i === 2 ? 0.085 : 0), i === 2 ? 0 : (i - 0.5) * 0.11, { rz: P2, metall: true });
      u.teil(quader(0.04, 0.14, 0.26), F.eisen, 0, -0.78, 0);
    },
    { achse: 'z', winkel: 0.1, tempo: 1.1 },
  );
  // Dampfwinde
  kessel(b, -1.6, BODEN, 1.0, 0.22, 0.6, { ry: 0.5 });
  dampf(b, -1.6, BODEN + 0.9, 1.0, { s: 0.8 });
  getriebe(b, -1.2, BODEN + 0.3, 1.1, 0.2, 1.0, { zaehne: 8 });
  b.teil(quader(0.1, 0.3, 0.2), F.eisen, -1.2, BODEN + 0.15, 1.02);
  // Ziegelstapel, Rohre, Zahnrad, Sand
  for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) b.teil(quader(0.22, 0.09, 0.4), r % 2 ? F.backsteinHell : F.backstein, 1.0 + i * 0.24 + r * 0.12, BODEN + 0.045 + r * 0.092, 1.55);
  b.mit(-0.2, BODEN + 0.04, 1.35, 0.4, () => zahnrad(b, 0.28, { liegend: true, zaehne: 10 }));
  b.teil(kugel(0.32, 8, 6), F.sandstein, 0.5, BODEN + 0.06, -0.2, { sy: 0.45 });
  // Absperrung mit Schild und blinkender Lampe
  for (const s of [-1, 1]) b.teil(quader(0.05, 0.6, 0.05), F.holzDunkel, s * 0.5, BODEN + 0.3, 1.72);
  for (let i = 0; i < 6; i++) b.teil(quader(0.2, 0.1, 0.03), i % 2 ? F.rot : F.creme, -0.5 + i * 0.2, BODEN + 0.2, 1.72);
  tafel(b, 'IM BAU', 0, BODEN + 0.48, 1.74, 0, 0.8, 0.2, F.rot);
  pulsierend(b, 0.5, BODEN + 0.66, 1.72, (u) => u.teil(kugel(0.05, 6, 5), F.gaslicht, 0, 0, 0, LICHT), { von: 0.5, bis: 1.3, tempo: 4 });
  b.licht(0.5, BODEN + 0.66, 1.72, 1.2);
  return { rauch: [], hoehe: 2.9 };
};

const gebaeude: Record<GebaeudeArt, Bauer> = { rathaus, uni, bibliothek, post, marktplatz, corpshaus, bank, boerse, einkaufsladen, kirchturm, codehaus, atelier, hafen, schachhaus, haus, baustelle };

// ---- Deko -----------------------------------------------------------------------------------------------

const STROH = '#c9a653';
const GRUEN = '#4d7d46';
/** fester Zufall aus dem Ort (gleiche Deko sieht überall gleich aus) */
function ortRnd(x: number, z: number) {
  let s = Math.abs(Math.round(x * 8) * 73856093 + Math.round(z * 8) * 19349663) % 2147483646 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
function laubbaum(b: Bausatz, x: number, z: number, rnd: () => number, s = 1) {
  const laub = laubFarben();
  b.mit(x, 0, z, rnd() * 6, () => {
    b.teil(torus(0.3, 0.035), F.eisen, 0, 0.03, 0, { rx: P2 });
    b.teil(zylinder(0.09, 0.14, 0.95, 7), F.holzDunkel, 0, 0.47, 0);
    b.teil(zylinder(0.04, 0.06, 0.4, 5), F.holzDunkel, 0.16, 0.85, 0.05, { rz: -0.7 });
    b.teil(ikosaeder(0.55, 1), laub[Math.floor(rnd() * laub.length)]!, 0, 1.3, 0, { flach: true });
    b.teil(ikosaeder(0.38, 1), laub[Math.floor(rnd() * laub.length)]!, 0.32, 1.05, 0.15, { flach: true });
    b.teil(ikosaeder(0.34, 1), laub[Math.floor(rnd() * laub.length)]!, -0.28, 1.1, -0.14, { flach: true });
    b.teil(ikosaeder(0.26, 1), laub[Math.floor(rnd() * laub.length)]!, 0.05, 1.68, 0.1, { flach: true });
  }, s);
}

const deko: Record<DekoArt, DekoBauer> = {
  // Arbeiterhäuschen aus Backstein (2 × 2 Felder), drei Arten
  haeuschen: (b, x, z, ry) => {
    const rnd = ortRnd(x, z);
    const stein = [F.backstein, F.backsteinHell, F.backsteinDunkel][Math.floor(rnd() * 3) % 3]!;
    const dach = [F.schiefer, F.patinaDunkel, ZIEGEL][Math.floor(rnd() * 3) % 3]!;
    const tuerF = [F.gruen, F.rot, F.blau][Math.floor(rnd() * 3) % 3]!;
    const art = Math.floor(rnd() * 3) % 3;
    b.mit(x, 0.03 - BODEN, z, ry, () => {
      const hz = -0.15;
      if (art === 0) {
        mauerwerk(b, 1.7, 1.0, 1.25, { z: hz, farbe: stein, fries: false });
        satteldach(b, 1.7, 1.25, 0.75, BODEN + 1.04, dach, { z: hz, giebel: stein, ueberstand: 0.14, first: F.patinaDunkel });
        tuer(b, -0.4, hz + 0.625, 0, tuerF, { w: 0.4, h: 0.72, rahmen: F.sandstein, bogen: true, beschlag: F.messing });
        fen(b, 0.4, BODEN + 0.6, hz + 0.625, 0, { w: 0.3, h: 0.36 });
        schlot(b, 0.5, BODEN + 1.3, hz - 0.2, 0.7, 0.12);
        rohrzug(b, [[0.87, BODEN + 0.2, hz + 0.3], [0.87, BODEN + 1.0, hz + 0.3], [0.87, BODEN + 1.0, hz - 0.3]], 0.03);
      } else if (art === 1) {
        mauerwerk(b, 1.6, 1.15, 1.25, { z: hz, farbe: stein, fries: false });
        const oben = mansarde(b, 1.72, 1.37, 0.5, BODEN + 1.19, { z: hz, farbe: dach, gitter: false });
        tuer(b, 0.35, hz + 0.625, 0, tuerF, { w: 0.4, h: 0.72, rahmen: F.sandstein, bogen: true, beschlag: F.messing });
        fen(b, -0.4, BODEN + 0.65, hz + 0.625, 0, { w: 0.3, h: 0.36 });
        b.teil(zylinder(0.1, 0.13, 0.16, 7), F.eisen, -0.3, oben + 0.08, hz);
        drehend(b, -0.3, oben + 0.2, hz, (u) => {
          for (let i = 0; i < 4; i++) u.teil(quader(0.24, 0.015, 0.08), F.messing, Math.cos(i * P2) * 0.13, 0, Math.sin(i * P2) * 0.13, { ry: -i * P2, rx: 0.5, metall: true });
        }, { achse: 'y', tempo: 2.2 });
        abzug(b, 0.45, oben, hz - 0.1, 0.4);
      } else {
        mauerwerk(b, 1.3, 1.6, 1.2, { x: -0.1, z: hz, farbe: stein, fries: false });
        b.teil(stumpf(1.44, 1.34, 0.6, 0.3), dach === F.schiefer ? F.patina : dach, -0.1, BODEN + 1.92, hz, { name: 'dach' });
        b.teil(kugel(0.05, 6, 5), F.messing, -0.1, BODEN + 2.26, hz, MS);
        tuer(b, -0.1, hz + 0.6, 0, tuerF, { w: 0.4, h: 0.72, rahmen: F.sandstein, bogen: true, beschlag: F.messing });
        fen(b, -0.1, BODEN + 1.22, hz + 0.6, 0, { rund: true, w: 0.3 });
        kessel(b, 0.82, BODEN, hz + 0.1, 0.18, 0.5);
        rohr(b, [0.82, BODEN + 0.72, hz + 0.1], [0.55, BODEN + 1.3, hz + 0.1], 0.03);
      }
    });
  },
  baum: (b, x, z, _ry, rnd) => laubbaum(b, x, z, rnd, 0.9 + rnd() * 0.3),
  tanne: (b, x, z, _ry, rnd) => {
    const nf = nadelFarben();
    b.mit(x, 0, z, rnd() * 6, () => {
      b.teil(zylinder(0.07, 0.1, 0.4, 6), F.holzDunkel, 0, 0.2, 0);
      for (let i = 0; i < 4; i++) b.teil(kegel(0.5 - i * 0.1, 0.62, 7), (i >= 2 ? nf.oben : nf.unten)[i % 3]!, 0, 0.62 + i * 0.36, 0, { flach: true });
    }, 0.9 + rnd() * 0.3);
  },
  busch: (b, x, z, _ry, rnd) => {
    const laub = laubFarben();
    for (let i = 0; i < 4; i++) b.teil(ikosaeder(0.2 + rnd() * 0.09, 1), laub[i % laub.length]!, x + (rnd() - 0.5) * 0.45, 0.17 + (i === 3 ? 0.14 : 0), z + (rnd() - 0.5) * 0.45, { flach: true });
  },
  // Hochbeet im gemauerten Rand mit Gießrohr
  blumen: (b, x, z, ry, rnd) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(1.0, 0.16, 1.0, 0.03), F.backsteinDunkel, 0, 0.08, 0);
      b.teil(quader(0.86, 0.04, 0.86), '#5a4030', 0, 0.16, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(kugel(0.045, 6, 5), F.messing, sx * 0.46, 0.2, sz * 0.46, MS);
      const bunt = [F.rot, F.creme, '#d9a441', '#c98aa8', F.patina];
      for (let i = 0; i < 16; i++) {
        const px = -0.33 + (i % 4) * 0.22 + (rnd() - 0.5) * 0.06;
        const pz = -0.33 + Math.floor(i / 4) * 0.22 + (rnd() - 0.5) * 0.06;
        b.teil(ikosaeder(0.08, 0), GRUEN, px, 0.22, pz, { flach: true });
        if (rnd() < 0.75) b.teil(kugel(0.04, 5, 4), bunt[Math.floor(rnd() * bunt.length)]!, px + 0.02, 0.31, pz);
      }
      rohrzug(b, [[-0.46, 0.05, 0.3], [-0.46, 0.5, 0.3], [-0.3, 0.5, 0.3]], 0.02);
    }),
  laterne: (b, x, z) => gaslaterne(b, x, 0, z, 1.55),
  bank: (b, x, z, ry) => sitzbank(b, x, 0, z, ry),
  // Dampf-Brunnen: Kupfersäule, vier Speier, pulsierender Strahl
  brunnen: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(zylinder(0.44, 0.48, 0.3, 8), F.sandstein, 0, 0.15, 0);
      b.teil(torus(0.42, 0.045), F.sandsteinDunkel, 0, 0.3, 0, { rx: P2 });
      b.teil(zylinder(0.38, 0.38, 0.02, 8), F.wasser, 0, 0.29, 0, { glanz: true, keinSchatten: true });
      b.teil(zylinder(0.07, 0.1, 0.6, 7), F.kupfer, 0, 0.55, 0, MS);
      b.teil(kugel(0.13, 8, 6), F.kupfer, 0, 0.85, 0, MS);
      b.teil(zylinder(0.135, 0.135, 0.035, 8), F.messing, 0, 0.85, 0, MS);
      for (let i = 0; i < 4; i++) rohr(b, [Math.cos(i * P2) * 0.1, 0.84, Math.sin(i * P2) * 0.1], [Math.cos(i * P2) * 0.24, 0.78, Math.sin(i * P2) * 0.24], 0.02, F.messing);
      b.mit(0, 1.02, 0, 0, () => zahnrad(b, 0.13, { liegend: true, zaehne: 8, speichen: 2 }));
      pulsierend(
        b,
        0,
        0.3,
        0,
        (u) => {
          for (let i = 0; i < 4; i++) rohr(u, [Math.cos(i * P2) * 0.24, 0.48, Math.sin(i * P2) * 0.24], [Math.cos(i * P2) * 0.31, 0, Math.sin(i * P2) * 0.31], 0.016, F.wasser);
        },
        { von: 0.86, bis: 1.04, tempo: 6, nurY: true },
      );
    }),
  // Brocken, manchmal mit einem verlorenen Zahnrad
  felsen: (b, x, z, _ry, rnd) => {
    felsen(b, x, z, 1 + rnd() * 0.4, rnd, [F.pflaster, F.pflasterDunkel, F.pflasterHell]);
    if (rnd() < 0.5) b.mit(x + 0.3, 0.12, z + 0.25, rnd() * 3, () => zahnrad(b, 0.16, { zaehne: 8, speichen: 2, farbe: F.kupfer }));
  },
  hecke: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      const laub = laubFarben();
      b.teil(kasten(FELD * 0.98, 0.5, 0.4, 0.14), laub[0]!, 0, 0.25, 0);
      b.teil(kasten(FELD * 0.7, 0.14, 0.32, 0.06), laub[1 % laub.length]!, 0, 0.53, 0);
      for (const s of [-1, 1]) {
        b.teil(quader(0.06, 0.7, 0.06), F.eisen, s * (FELD / 2 - 0.03), 0.35, 0);
        b.teil(kugel(0.05, 6, 5), F.messing, s * (FELD / 2 - 0.03), 0.73, 0, MS);
      }
    }),
  // Wellblechschuppen mit Tonnendach, Rohr und Zahnrad
  schuppen: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(quader(0.95, 0.6, 0.8), F.eisenHell, 0, 0.3, 0);
      for (let i = -4; i <= 4; i++) b.teil(quader(0.02, 0.6, 0.012), F.eisen, i * 0.105, 0.3, 0.405, { keinSchatten: true });
      b.teil(zylinder(0.42, 0.42, 1.02, 10), F.patinaDunkel, 0, 0.58, 0, { rz: P2, sx: 0.55 });
      b.teil(quader(0.36, 0.5, 0.03), F.holzDunkel, -0.12, 0.25, 0.41);
      b.teil(kugel(0.02, 5, 4), F.messing, 0.02, 0.27, 0.43, MS);
      b.mit(0.3, 0.38, 0.42, 0, () => zahnrad(b, 0.12, { zaehne: 8, speichen: 2 }));
      abzug(b, 0.3, 0.72, -0.2, 0.3);
    }),
  // schmiedeeiserner Zaun mit Spitzen
  zaun: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      for (const yy of [0.14, 0.5]) b.teil(quader(FELD, 0.03, 0.03), F.eisen, 0, yy, 0);
      for (let i = -3; i <= 3; i++) {
        b.teil(quader(0.025, 0.62, 0.025), F.eisen, i * 0.17, 0.32, 0);
        b.teil(kegel(0.028, 0.08, 4), F.messing, i * 0.17, 0.67, 0, MS);
      }
      for (const s of [-1, 1]) {
        b.teil(quader(0.07, 0.72, 0.07), F.eisen, s * (FELD / 2 - 0.035), 0.36, 0);
        b.teil(kugel(0.05, 6, 5), F.messing, s * (FELD / 2 - 0.035), 0.75, 0, MS);
      }
    }),
  // Backsteinmauer mit Sandsteinabdeckung und Rohrleitung
  mauer: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(quader(FELD, 0.7, 0.3), F.backstein, 0, 0.35, 0);
      for (const yy of [0.2, 0.42]) b.teil(quader(FELD + 0.004, 0.014, 0.31), F.fuge, 0, yy, 0, { keinSchatten: true });
      b.teil(quader(FELD, 0.08, 0.38), F.sandstein, 0, 0.74, 0);
      b.teil(zylinder(0.035, 0.035, FELD, 6), F.kupfer, 0, 0.56, 0.18, { rz: P2, metall: true });
      b.teil(zylinder(0.05, 0.05, 0.04, 7), F.messing, 0, 0.56, 0.18, { rz: P2, metall: true });
    }),
  // Rohrpost-Säule: Messing, Sichtglas mit Büchse, Einwurf
  briefkasten: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(zylinder(0.13, 0.16, 0.14, 8), F.eisen, 0, 0.07, 0);
      b.teil(zylinder(0.1, 0.1, 0.5, 8), F.rot, 0, 0.38, 0);
      b.teil(zylinder(0.11, 0.11, 0.05, 8), F.messing, 0, 0.64, 0, MS);
      b.teil(zylinder(0.08, 0.08, 0.26, 8), '#d6ebe4', 0, 0.79, 0, { transparent: 0.35, keinSchatten: true });
      b.teil(zylinder(0.05, 0.05, 0.12, 7), F.kupfer, 0, 0.76, 0, MS);
      b.teil(halbkugel(0.11, 8), F.messing, 0, 0.92, 0, { metall: true, sy: 0.7 });
      b.teil(quader(0.12, 0.025, 0.02), F.kohle, 0, 0.5, 0.1);
      rohrzug(b, [[0, 0.98, 0], [0, 1.15, 0], [0, 1.15, -0.2], [0, 0.0, -0.2]], 0.03);
    }),
  kuebel: (b, x, z) => {
    b.teil(zylinder(0.18, 0.13, 0.26, 8), F.kupfer, x, 0.13, z, MS);
    b.teil(zylinder(0.185, 0.185, 0.03, 8), F.messing, x, 0.24, z, MS);
    b.teil(ikosaeder(0.2, 1), GRUEN, x, 0.38, z, { flach: true });
    b.teil(kugel(0.05, 6, 4), F.rot, x + 0.08, 0.52, z + 0.05);
    b.teil(kugel(0.045, 6, 4), F.creme, x - 0.09, 0.48, z + 0.08);
  },
  // Brennholz und ein Haufen Kohle mit Schaufel
  holzstapel: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) b.teil(zylinder(0.09, 0.09, 0.7, 7), r % 2 ? F.holzHell : F.holz, -0.3 + i * 0.18 + r * 0.09, 0.09 + r * 0.16, -0.15, { rx: P2 });
      b.teil(ikosaeder(0.3, 1), F.kohle, 0.3, 0.06, 0.3, { flach: true, sy: 0.6 });
      b.teil(quader(0.03, 0.6, 0.03), F.holzHell, 0.5, 0.28, 0.2, { rz: -0.45 });
      b.teil(quader(0.14, 0.02, 0.16), F.eisenHell, 0.36, 0.55, 0.2, { rz: -0.45 });
    }),
  wegweiser: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(zylinder(0.07, 0.09, 0.1, 8), F.eisen, 0, 0.05, 0);
      b.teil(zylinder(0.03, 0.04, 1.4, 6), F.eisen, 0, 0.7, 0);
      schild(b, 'STADTHAUS →', 0.22, 1.15, 0.03, 0, 0.62, 0.17, { grund: F.gruen, schrift: '#f3d98a', rahmen: F.holzDunkel });
      schild(b, '← DOCK', -0.2, 0.9, 0.03, 0, 0.56, 0.17, { grund: F.blau, schrift: '#f3d98a', rahmen: F.holzDunkel });
      b.mit(0, 1.48, 0, 0, () => zahnrad(b, 0.1, { zaehne: 8, speichen: 2 }));
    }),
  // mechanischer Bienenstock: Messinghaube, eine Biene kreist
  bienenstock: (b, x, z) => {
    b.teil(quader(0.5, 0.05, 0.5), F.holz, x, 0.3, z);
    for (const [sx, sz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]] as const) b.teil(quader(0.05, 0.3, 0.05), F.holzDunkel, x + sx, 0.15, z + sz);
    for (let i = 0; i < 4; i++) b.teil(zylinder(0.2 - i * 0.045, 0.22 - i * 0.045, 0.1, 8), i % 2 ? F.messing : F.kupfer, x, 0.38 + i * 0.1, z, MS);
    b.teil(zylinder(0.03, 0.03, 0.02, 6), F.kohle, x, 0.4, z + 0.215, { rx: P2 });
    b.teil(zylinder(0.02, 0.025, 0.12, 5), F.eisen, x, 0.78, z);
    kreisend(b, x, 0.6, z, 0.34, (u) => {
      u.teil(kugel(0.03, 5, 4), '#d9a441', 0, 0, 0, { sx: 1.5 });
      u.teil(quader(0.03, 0.004, 0.09), F.creme, 0, 0.025, 0);
    }, { tempo: 2.6, hub: 0.1 });
  },
  // Zierteich mit einer Aufzieh-Ente
  teich: (b, x, z) => {
    b.teil(zylinder(0.56, 0.6, 0.08, 12), F.sandsteinDunkel, x, 0.04, z);
    b.teil(zylinder(0.48, 0.48, 0.02, 12), F.wasser, x, 0.075, z, { glanz: true, keinSchatten: true });
    b.teil(scheibe(0.1, 8), '#5f9a4a', x + 0.2, 0.09, z - 0.22, { keinSchatten: true });
    b.teil(scheibe(0.07, 8), '#5f9a4a', x - 0.26, 0.09, z + 0.2, { keinSchatten: true });
    for (let i = 0; i < 3; i++) b.teil(zylinder(0.012, 0.012, 0.4, 4), GRUEN, x - 0.42 + i * 0.05, 0.24, z - 0.2, { keinSchatten: true });
    pendler(b, x, 0.09, z + 0.05, 0.5, (u) => {
      u.teil(kugel(0.07, 7, 5), F.messing, 0, 0.04, 0, { sx: 1.4, metall: true });
      u.teil(kugel(0.045, 6, 5), F.messing, 0.08, 0.12, 0, MS);
      u.teil(kegel(0.018, 0.05, 4), F.kupfer, 0.14, 0.11, 0, { rz: -P2, metall: true });
      u.teil(torus(0.03, 0.008), F.kupfer, -0.04, 0.13, 0, { ry: P2, metall: true });
    }, { tempo: 0.3 });
  },
  pilze: (b, x, z, _ry, rnd) => {
    for (let i = 0; i < 5; i++) {
      const px = x + (rnd() - 0.5) * 0.6;
      const pz = z + (rnd() - 0.5) * 0.6;
      const s = 0.7 + rnd() * 0.6;
      b.teil(zylinder(0.03 * s, 0.04 * s, 0.14 * s, 6), F.creme, px, 0.07 * s, pz);
      b.teil(halbkugel(0.09 * s, 10), i % 2 ? F.rot : F.kupfer, px, 0.13 * s, pz);
    }
  },
  // gepresste Strohballen mit Eisenbändern und Forke
  heuballen: (b, x, z, ry, rnd) =>
    b.mit(x, 0, z, ry, () => {
      for (const [px, py, pz, r] of [[-0.2, 0.17, 0, 0.1], [0.36, 0.17, 0.08, -0.2], [0.05, 0.5, 0.03, 0.3]] as const) {
        b.teil(kasten(0.5, 0.34, 0.36, 0.04), py > 0.3 ? dunkler(STROH, 0.05) : STROH, px, py, pz, { ry: r });
        for (const q of [-0.13, 0.13]) b.teil(quader(0.025, 0.35, 0.37), F.eisen, px + q * Math.cos(r), py, pz - q * Math.sin(r), { ry: r, keinSchatten: true });
      }
      b.teil(quader(0.03, 0.95, 0.03), F.holzHell, -0.52, 0.45, 0.25, { rz: 0.3 + rnd() * 0.1 });
    }),
};

// ---- Figuren --------------------------------------------------------------------------------------------

const HAUT = '#f1c7a0';
const WEISS = '#e9e4d8';
const GLAS_BRILLE = '#8fd0c0';
const skal = (m: THREE.Mesh, x: number, y: number, z: number) => (m.scale.set(x, y, z), m);
type Teil = Parameters<NonNullable<Kostuem['extras']>>[1];

/** Schutzbrille: zwei Messingringe mit Gläsern; aufDerStirn = hochgeschoben */
function schutzbrille(kopf: THREE.Object3D, teil: Teil, y = 0.03, z = 0.15, band = true) {
  for (const s of [-1, 1]) {
    teil(kopf, zylinder(0.052, 0.052, 0.04, 8), F.messing, s * 0.066, y, z, { rx: P2, metall: true });
    teil(kopf, zylinder(0.036, 0.036, 0.046, 8), GLAS_BRILLE, s * 0.066, y, z, { rx: P2, glanz: true });
  }
  teil(kopf, quader(0.04, 0.015, 0.015), F.messing, 0, y, z + 0.01, { metall: true });
  if (band) teil(kopf, zylinder(0.174, 0.174, 0.03, 12), F.leder, 0, y, -0.006);
}
function zylinderhut(kopf: THREE.Object3D, teil: Teil, h = 0.28, band = F.kupfer, farbe = F.kohle) {
  teil(kopf, zylinder(0.24, 0.24, 0.025, 12), farbe, 0, 0.13, 0);
  teil(kopf, zylinder(0.15, 0.14, h, 12), farbe, 0, 0.14 + h / 2, 0);
  teil(kopf, zylinder(0.147, 0.147, 0.05, 12), band, 0, 0.18, 0, { metall: band === F.kupfer || band === F.messing });
}
function melone(kopf: THREE.Object3D, teil: Teil, farbe = F.kohle) {
  teil(kopf, zylinder(0.22, 0.22, 0.02, 12), farbe, 0, 0.11, 0);
  skal(teil(kopf, halbkugel(0.155, 10), farbe, 0, 0.11, 0), 1, 0.95, 1);
  teil(kopf, zylinder(0.157, 0.157, 0.03, 12), F.leder, 0, 0.135, 0);
}
function schiebermuetze(kopf: THREE.Object3D, teil: Teil, farbe: string) {
  skal(teil(kopf, halbkugel(0.19, 10), farbe, 0, 0.07, -0.01), 1.05, 0.55, 1.1);
  teil(kopf, kasten(0.22, 0.02, 0.12, 0.008), farbe, 0, 0.075, 0.2, { rx: 0.2 });
  teil(kopf, kugel(0.02, 5, 4), farbe, 0, 0.18, -0.01);
}
function knoepfe(koerper: THREE.Object3D, teil: Teil, n = 3, x = 0, y0 = 0.45) {
  for (let i = 0; i < n; i++) teil(koerper, kugel(0.014, 5, 4), F.messing, x, y0 + i * 0.075, 0.122, { metall: true });
}
function schnurrbart(kopf: THREE.Object3D, teil: Teil, farbe: string, breit = 0.15) {
  for (const s of [-1, 1]) teil(kopf, kasten(breit / 2, 0.035, 0.03, 0.012), farbe, s * breit * 0.25, -0.035, 0.168, { rz: -s * 0.25 });
}
/** langer Rock (verdeckt die Beine) */
function rock(koerper: THREE.Object3D, teil: Teil, farbe: string, saum?: string) {
  teil(koerper, zylinder(0.15, 0.28, 0.38, 10), farbe, 0, 0.2, 0);
  if (saum) teil(koerper, zylinder(0.282, 0.29, 0.04, 10), saum, 0, 0.035, 0);
}

/** Bürgermeister = Erfinder: Zylinder mit hochgeschobener Schweißbrille, Gehrock, Weste, mechanischer Arm, Stock mit Zahnradknauf */
const erfinder = (): Kostuem => ({
  hemd: '#4a2f24',
  hose: '#3d3d47',
  schuhe: F.kohle,
  augen: '#3a2a1c',
  ohneGegenstand: true,
  extras: ({ koerper, arme, kopf, beine }, teil) => {
    zylinderhut(kopf, teil, 0.3);
    schutzbrille(kopf, teil, 0.2, 0.135, false);
    teil(kopf, zylinder(0.152, 0.152, 0.025, 12), F.leder, 0, 0.2, 0);
    // kleines Zahnrad am Hut
    teil(kopf, torus(0.045, 0.014), F.messing, 0.155, 0.33, 0, { ry: P2, metall: true });
    for (let i = 0; i < 6; i++) teil(kopf, quader(0.012, 0.02, 0.02), F.messing, 0.155, 0.33 + Math.sin((i * Math.PI) / 3) * 0.062, Math.cos((i * Math.PI) / 3) * 0.062, { rx: -(i * Math.PI) / 3, metall: true });
    // weißer Schnurrbart, Koteletten, Augenbrauen
    schnurrbart(kopf, teil, WEISS, 0.2);
    for (const s of [-1, 1]) {
      teil(kopf, kasten(0.04, 0.15, 0.1, 0.015), WEISS, s * 0.155, -0.04, 0.03);
      teil(kopf, quader(0.06, 0.016, 0.02), WEISS, s * 0.062, 0.075, 0.158, { rz: s * 0.2 });
    }
    // Gehrock mit Schößen und Revers, rote Weste mit Knöpfen, Fliege, Uhrkette
    teil(koerper, kasten(0.35, 0.32, 0.05, 0.02), '#4a2f24', 0, 0.3, -0.11, { rx: 0.14 });
    for (const s of [-1, 1]) {
      teil(koerper, quader(0.07, 0.3, 0.012), '#38231b', s * 0.11, 0.57, 0.114, { rz: s * 0.22 });
      teil(koerper, kasten(0.11, 0.05, 0.12, 0.015), F.messing, s * 0.205, 0.72, 0, { metall: true });
      teil(beine[s < 0 ? 0 : 1]!, quader(0.115, 0.3, 0.012), '#55555f', 0, -0.16, 0.062);
    }
    teil(koerper, quader(0.13, 0.32, 0.01), '#8a2f2a', 0, 0.54, 0.113);
    knoepfe(koerper, teil, 4, 0, 0.42);
    teil(koerper, kasten(0.11, 0.05, 0.03, 0.01), F.messing, 0, 0.715, 0.118);
    teil(koerper, kugel(0.016, 5, 4), '#8a2f2a', 0, 0.715, 0.135);
    teil(koerper, torus(0.045, 0.006), F.messing, -0.075, 0.46, 0.12, { metall: true });
    teil(koerper, zylinder(0.025, 0.025, 0.012, 8), F.messing, -0.12, 0.44, 0.122, { rx: P2, metall: true });
    // mechanischer Arm links
    teil(arme[0]!, zylinder(0.066, 0.06, 0.15, 8), F.messing, 0, -0.2, 0, { metall: true });
    teil(arme[0]!, torus(0.032, 0.01), F.kupfer, -0.062, -0.2, 0, { ry: P2, metall: true });
    teil(arme[0]!, zylinder(0.012, 0.012, 0.16, 5), F.kupfer, -0.05, -0.1, -0.04, { metall: true });
    // Stock mit Zahnradknauf in der rechten Hand
    teil(arme[1]!, zylinder(0.014, 0.012, 0.36, 5), F.holzDunkel, 0.02, -0.49, 0.06);
    teil(arme[1]!, kugel(0.035, 8, 6), F.messing, 0.02, -0.3, 0.06, { metall: true });
    teil(arme[1]!, torus(0.045, 0.012), F.messing, 0.02, -0.3, 0.06, { rx: P2, metall: true });
  },
});

/** Agent = Mechaniker: Lederschürze, Schutzbrille, Werkzeug; api = Petrolblau, Abo = Kupferorange; Helfer tragen einen Rückenkessel */
const mechaniker = (o: { motor: string; helfer: boolean; gebaeude: string }): Kostuem => {
  const farbe = o.motor === 'api' ? '#2f6f9a' : '#c8682a';
  const dunkel = dunkler(farbe, 0.14);
  const art = [...o.gebaeude].reduce((a, c) => a + c.charCodeAt(0), 0) % 3;
  return {
    hemd: farbe,
    hose: '#4a4038',
    schuhe: F.kohle,
    extras: ({ koerper, arme, kopf, beine }, teil) => {
      // Lederschürze mit Latz, Tasche und Nieten
      teil(koerper, kasten(0.27, 0.34, 0.03, 0.012), F.leder, 0, 0.5, 0.116);
      teil(koerper, quader(0.13, 0.09, 0.012), dunkler(F.leder, 0.1), 0, 0.44, 0.135);
      for (const s of [-1, 1]) {
        teil(koerper, quader(0.03, 0.14, 0.012), F.leder, s * 0.1, 0.7, 0.1, { rx: -0.5 });
        teil(koerper, kugel(0.014, 5, 4), F.messing, s * 0.1, 0.645, 0.133, { metall: true });
        teil(beine[s < 0 ? 0 : 1]!, quader(0.112, 0.2, 0.012), F.leder, 0, -0.1, 0.062);
        teil(beine[s < 0 ? 0 : 1]!, kasten(0.125, 0.07, 0.135, 0.02), F.leder, 0, -0.26, 0);
        // Arbeitshandschuhe, hochgekrempelte Ärmel
        teil(arme[s < 0 ? 0 : 1]!, zylinder(0.058, 0.05, 0.08, 7), F.leder, 0, -0.25, 0);
        teil(arme[s < 0 ? 0 : 1]!, zylinder(0.062, 0.062, 0.03, 7), dunkel, 0, -0.1, 0);
      }
      // Werkzeuggürtel mit Schnalle, Schraubenschlüssel, Ölkännchen
      teil(koerper, kasten(0.34, 0.05, 0.27, 0.02), F.holzDunkel, 0, 0.385, 0);
      teil(koerper, quader(0.05, 0.05, 0.012), F.messing, 0, 0.385, 0.137, { metall: true });
      teil(koerper, quader(0.025, 0.2, 0.02), F.eisenHell, -0.175, 0.3, 0.04, { metall: true });
      teil(koerper, torus(0.028, 0.01), F.eisenHell, -0.175, 0.19, 0.04, { ry: P2, metall: true });
      teil(koerper, kegel(0.035, 0.07, 6), F.kupfer, 0.175, 0.33, 0.03, { metall: true });
      schutzbrille(kopf, teil);
      if (art === 0) schiebermuetze(kopf, teil, dunkel);
      else if (art === 1) {
        // Lederhaube mit Ohrenklappen
        skal(teil(kopf, halbkugel(0.18, 10), F.leder, 0, 0.04, -0.005), 1, 0.9, 1.02);
        for (const s of [-1, 1]) teil(kopf, kasten(0.03, 0.14, 0.1, 0.012), F.leder, s * 0.17, -0.03, -0.01);
        teil(kopf, quader(0.04, 0.03, 0.02), F.messing, 0, 0.21, 0, { metall: true });
      } else {
        melone(kopf, teil, dunkel);
        schnurrbart(kopf, teil, '#5a3a24');
      }
      teil(kopf, kasten(0.14, 0.04, 0.02, 0.01), dunkel, 0, -0.16, 0.1);
      if (o.helfer) {
        // Rückenkessel mit Druckanzeige und Auspuff, Messing-Schulterstücke
        teil(koerper, zylinder(0.1, 0.1, 0.3, 8), F.kupfer, 0, 0.55, -0.19, { metall: true });
        teil(koerper, kugel(0.1, 8, 6), F.kupfer, 0, 0.7, -0.19, { metall: true });
        for (const yy of [0.45, 0.65]) teil(koerper, zylinder(0.105, 0.105, 0.03, 8), F.messing, 0, yy, -0.19, { metall: true });
        teil(koerper, zylinder(0.02, 0.025, 0.3, 5), F.eisen, 0.07, 0.9, -0.2);
        teil(koerper, kegel(0.045, 0.04, 6), F.eisen, 0.07, 1.06, -0.2);
        teil(koerper, kugel(0.03, 6, 5), F.gaslicht, -0.02, 0.56, -0.3, { leuchten: F.glut });
        for (const s of [-1, 1]) {
          teil(koerper, kasten(0.11, 0.05, 0.14, 0.02), F.messing, s * 0.205, 0.725, 0, { metall: true });
          teil(koerper, quader(0.03, 0.34, 0.012), F.holzDunkel, s * 0.1, 0.58, 0.132);
        }
      }
    },
  };
};

/** Bewohner: Dame mit Schirm, Zeitungsjunge, Schornsteinfeger, Luftschiff-Kapitänin, Uhrmacher, Aufzieh-Automat, Herr mit Melone, Mädchen mit Windrad */
function bewohner(i: number, rnd: () => number): Kostuem {
  const typ = i % 8;
  const kleid = ['#7a3a52', '#2f5f6a', '#6a4a7a', '#8a5a2f'][Math.floor(rnd() * 4) % 4]!;
  const haar = ['#5a3a24', '#2a2420', '#b8683a', '#c9a45a'][Math.floor(rnd() * 4) % 4]!;
  switch (typ) {
    case 0: // Dame mit Sonnenschirm
      return {
        hemd: kleid,
        hose: kleid,
        schuhe: F.kohle,
        extras: ({ koerper, kopf, arme }, teil) => {
          rock(koerper, teil, kleid, F.creme);
          teil(koerper, kugel(0.11, 8, 6), kleid, 0, 0.36, -0.14);
          teil(koerper, kasten(0.2, 0.05, 0.03, 0.01), F.creme, 0, 0.71, 0.11);
          teil(koerper, kugel(0.02, 6, 5), F.messing, 0, 0.7, 0.13, { metall: true });
          knoepfe(koerper, teil, 3, 0, 0.47);
          for (const s of [-1, 1]) teil(arme[s < 0 ? 0 : 1]!, kugel(0.065, 7, 5), kleid, 0, -0.03, 0);
          // Haar mit Knoten, Hut mit Feder und Band
          skal(teil(kopf, halbkugel(0.178, 10), haar, 0, 0.0, -0.02), 1, 1, 1.05);
          teil(kopf, kugel(0.07, 7, 5), haar, 0, 0.02, -0.17);
          teil(kopf, zylinder(0.25, 0.25, 0.02, 12), kleid, 0, 0.14, 0, { rx: -0.12 });
          teil(kopf, zylinder(0.11, 0.13, 0.09, 10), kleid, 0, 0.19, -0.01);
          teil(kopf, zylinder(0.133, 0.133, 0.03, 10), F.creme, 0, 0.165, -0.01);
          teil(kopf, kegel(0.03, 0.24, 5), F.patina, 0.1, 0.3, -0.04, { rz: -0.4 });
          // Schirm
          teil(koerper, zylinder(0.01, 0.01, 0.9, 5), F.holzDunkel, 0.25, 0.85, 0.08);
          teil(koerper, kegel(0.36, 0.14, 10), F.creme, 0.25, 1.33, 0.08);
          teil(koerper, torus(0.355, 0.012), kleid, 0.25, 1.265, 0.08, { rx: P2 });
          teil(koerper, kegel(0.02, 0.08, 5), F.messing, 0.25, 1.43, 0.08, { metall: true });
        },
      };
    case 1: // Zeitungsjunge
      return {
        hemd: WEISS,
        hose: '#5a4a3a',
        schuhe: F.kohle,
        groesse: 0.72,
        extras: ({ koerper, kopf, arme }, teil) => {
          schiebermuetze(kopf, teil, '#6a5a44');
          for (const s of [-1, 1]) {
            teil(koerper, quader(0.03, 0.36, 0.012), F.rot, s * 0.08, 0.56, 0.113);
            teil(kopf, kugel(0.012, 4, 3), '#c98a6a', s * 0.1, -0.02, 0.14);
          }
          teil(koerper, kasten(0.33, 0.06, 0.23, 0.02), '#5a4a3a', 0, 0.39, 0);
          // Umhängetasche voller Zeitungen
          teil(koerper, quader(0.035, 0.42, 0.012), F.leder, 0, 0.56, 0.12, { rz: 0.7 });
          teil(koerper, kasten(0.08, 0.2, 0.24, 0.02), F.leder, -0.2, 0.36, 0);
          for (let k = 0; k < 3; k++) teil(koerper, quader(0.02, 0.1, 0.2), F.creme, -0.22 + k * 0.022, 0.48, 0);
          // hochgehaltene Zeitung
          teil(arme[1]!, quader(0.2, 0.26, 0.015), F.creme, 0.02, -0.4, 0.07);
          for (let k = 0; k < 3; k++) teil(arme[1]!, quader(0.15, 0.015, 0.004), F.kohle, 0.02, -0.32 - k * 0.06, 0.08);
        },
      };
    case 2: // Schornsteinfeger
      return {
        hemd: '#2a2a30',
        hose: '#2a2a30',
        schuhe: F.kohle,
        extras: ({ koerper, kopf, arme }, teil) => {
          zylinderhut(kopf, teil, 0.2, F.eisenHell);
          for (const s of [-1, 1]) teil(kopf, kugel(0.03, 5, 4), '#6a5a50', s * 0.11, -0.03, 0.12);
          teil(koerper, kasten(0.2, 0.06, 0.04, 0.015), F.rot, 0, 0.72, 0.1);
          for (const x of [-0.06, 0.06]) knoepfe(koerper, teil, 4, x, 0.43);
          teil(koerper, kasten(0.34, 0.05, 0.25, 0.02), F.leder, 0, 0.39, 0);
          // Kehrbesen über der Schulter, Seil, Leiter auf dem Rücken
          teil(koerper, zylinder(0.012, 0.012, 0.95, 5), F.eisenHell, 0.14, 0.9, -0.08, { rx: -0.5, metall: true });
          teil(koerper, zylinder(0.12, 0.12, 0.04, 10), '#3a3a40', 0.14, 1.3, -0.3, { rx: -0.5 + P2 });
          teil(koerper, kugel(0.05, 6, 5), F.eisen, 0.14, 1.22, -0.26);
          teil(koerper, torus(0.09, 0.02), STROH, -0.19, 0.6, 0.02, { ry: 0.3 });
          for (const s of [-1, 1]) teil(koerper, quader(0.02, 0.7, 0.02), F.holzHell, s * 0.09 - 0.04, 0.65, -0.14);
          for (let k = 0; k < 5; k++) teil(koerper, quader(0.18, 0.018, 0.018), F.holzHell, -0.04, 0.38 + k * 0.14, -0.14);
          teil(arme[0]!, zylinder(0.058, 0.05, 0.08, 7), F.leder, 0, -0.25, 0);
        },
      };
    case 3: // Luftschiff-Kapitänin
      return {
        hemd: F.blau,
        hose: WEISS,
        schuhe: F.leder,
        extras: ({ koerper, kopf, arme, beine }, teil) => {
          // Mantel mit Schößen, zwei Knopfreihen, Schulterstücke, Schal
          teil(koerper, kasten(0.35, 0.32, 0.05, 0.02), F.blau, 0, 0.3, -0.11, { rx: 0.14 });
          for (const s of [-1, 1]) {
            knoepfe(koerper, teil, 4, s * 0.06, 0.43);
            teil(koerper, kasten(0.12, 0.04, 0.14, 0.015), F.messing, s * 0.205, 0.73, 0, { metall: true });
            teil(arme[s < 0 ? 0 : 1]!, zylinder(0.06, 0.06, 0.03, 7), F.messing, 0, -0.24, 0, { metall: true });
            teil(beine[s < 0 ? 0 : 1]!, kasten(0.125, 0.16, 0.135, 0.02), F.leder, 0, -0.22, 0);
          }
          teil(koerper, kasten(0.34, 0.05, 0.25, 0.02), F.leder, 0, 0.39, 0);
          teil(koerper, quader(0.05, 0.05, 0.012), F.messing, 0, 0.39, 0.13, { metall: true });
          teil(koerper, kasten(0.3, 0.07, 0.26, 0.03), F.creme, 0, 0.74, 0);
          teil(koerper, quader(0.1, 0.36, 0.02), F.creme, -0.1, 0.56, -0.15, { rz: 0.15, rx: 0.25 });
          // Haar mit Zopf, Schirmmütze mit Abzeichen und Brille
          skal(teil(kopf, halbkugel(0.178, 10), haar, 0, -0.01, -0.02), 1, 1, 1.05);
          teil(kopf, kegel(0.05, 0.3, 6), haar, 0, -0.14, -0.17, { rx: Math.PI + 0.3 });
          teil(kopf, zylinder(0.19, 0.16, 0.07, 12), WEISS, 0, 0.15, 0);
          teil(kopf, zylinder(0.162, 0.162, 0.045, 12), F.blau, 0, 0.1, 0);
          teil(kopf, kasten(0.2, 0.015, 0.1, 0.006), F.kohle, 0, 0.085, 0.18, { rx: 0.25 });
          teil(kopf, kugel(0.025, 6, 5), F.messing, 0, 0.115, 0.165, { metall: true });
          schutzbrille(kopf, teil, 0.2, 0.12, false);
          // Fernrohr
          teil(arme[1]!, zylinder(0.022, 0.03, 0.26, 6), F.messing, 0.02, -0.33, 0.1, { rx: P2, metall: true });
        },
      };
    case 4: // Uhrmacher
      return {
        hemd: WEISS,
        hose: '#5a5048',
        schuhe: F.kohle,
        groesse: 0.93,
        extras: ({ koerper, kopf, arme }, teil) => {
          teil(koerper, kasten(0.3, 0.3, 0.03, 0.012), F.gruen, 0, 0.52, 0.113);
          knoepfe(koerper, teil, 3, 0, 0.44);
          teil(koerper, torus(0.045, 0.006), F.messing, 0.07, 0.46, 0.132, { metall: true });
          teil(koerper, kasten(0.1, 0.045, 0.03, 0.01), F.kohle, 0, 0.71, 0.115);
          for (const s of [-1, 1]) {
            teil(arme[s < 0 ? 0 : 1]!, zylinder(0.058, 0.058, 0.03, 7), F.kohle, 0, -0.12, 0);
            teil(kopf, kugel(0.06, 6, 5), WEISS, s * 0.15, 0.0, -0.05);
          }
          // Kranz weißer Haare, Bart, grüner Augenschirm, Lupe vor dem Auge
          teil(kopf, kugel(0.07, 6, 5), WEISS, 0, -0.02, -0.15);
          skal(teil(kopf, kugel(0.08, 7, 5), WEISS, 0, -0.12, 0.11), 1.1, 0.8, 0.6);
          schnurrbart(kopf, teil, WEISS, 0.16);
          teil(kopf, kasten(0.26, 0.012, 0.13, 0.005), F.patina, 0, 0.1, 0.17, { rx: 0.25, transparent: 0.75 });
          teil(kopf, zylinder(0.172, 0.172, 0.025, 12), F.kohle, 0, 0.1, 0);
          teil(kopf, zylinder(0.04, 0.03, 0.08, 8), F.messing, 0.066, 0.03, 0.19, { rx: P2, metall: true });
          teil(kopf, zylinder(0.035, 0.035, 0.012, 8), GLAS_BRILLE, 0.066, 0.03, 0.232, { rx: P2, glanz: true });
          // große Taschenuhr in der Hand
          teil(arme[1]!, zylinder(0.085, 0.085, 0.03, 12), F.creme, 0.02, -0.38, 0.09, { rx: P2 });
          teil(arme[1]!, torus(0.085, 0.014), F.messing, 0.02, -0.38, 0.105, { metall: true });
          teil(arme[1]!, quader(0.012, 0.06, 0.008), F.kohle, 0.02, -0.355, 0.108);
          teil(arme[1]!, quader(0.012, 0.045, 0.008), F.kohle, 0.038, -0.385, 0.108, { rz: -1.2 });
          teil(arme[1]!, torus(0.022, 0.008), F.messing, 0.02, -0.275, 0.09, { metall: true });
        },
      };
    case 5: // Aufzieh-Automat
      return {
        hemd: F.kupfer,
        hose: F.eisenHell,
        schuhe: F.eisen,
        haut: F.messing,
        augen: F.kohle,
        ohneMund: true,
        extras: ({ koerper, kopf, arme, beine }, teil) => {
          for (const s of [-1, 1]) {
            teil(kopf, kugel(0.03, 6, 5), F.gaslicht, s * 0.06, 0.03, 0.153, { leuchten: F.glut });
            teil(kopf, torus(0.034, 0.008), F.kupfer, s * 0.06, 0.03, 0.16, { metall: true });
            teil(kopf, zylinder(0.03, 0.03, 0.05, 6), F.kupfer, s * 0.18, 0, 0, { rz: P2, metall: true });
            teil(koerper, kugel(0.07, 7, 5), F.messing, s * 0.2, 0.7, 0, { metall: true });
            teil(arme[s < 0 ? 0 : 1]!, zylinder(0.055, 0.055, 0.03, 7), F.messing, 0, -0.16, 0, { metall: true });
            teil(beine[s < 0 ? 0 : 1]!, kugel(0.055, 6, 5), F.messing, 0, -0.14, 0.03, { metall: true });
          }
          for (let k = -2; k <= 2; k++) teil(kopf, quader(0.012, 0.05, 0.01), F.kohle, k * 0.025, -0.07, 0.158);
          teil(kopf, zylinder(0.172, 0.172, 0.025, 12), F.kupfer, 0, 0.09, 0, { metall: true });
          teil(kopf, zylinder(0.03, 0.04, 0.14, 6), F.kupfer, 0, 0.22, 0, { metall: true });
          teil(kopf, kegel(0.06, 0.05, 6), F.kupfer, 0, 0.31, 0, { metall: true });
          // Brustplatte mit Anzeige und Nieten, Aufziehschlüssel im Rücken
          teil(koerper, kasten(0.22, 0.24, 0.02, 0.01), F.messing, 0, 0.56, 0.113, { metall: true });
          teil(koerper, zylinder(0.055, 0.055, 0.015, 10), F.creme, 0, 0.6, 0.128, { rx: P2 });
          teil(koerper, quader(0.01, 0.045, 0.008), F.rot, 0.012, 0.61, 0.138, { rz: -0.6 });
          for (const sx of [-1, 1]) for (const sy of [-1, 1]) teil(koerper, kugel(0.012, 4, 3), F.kupfer, sx * 0.09, 0.56 + sy * 0.1, 0.125, { metall: true });
          teil(koerper, zylinder(0.015, 0.015, 0.14, 5), F.eisen, 0, 0.58, -0.17, { rx: P2 });
          for (const s of [-1, 1]) teil(koerper, torus(0.05, 0.014), F.messing, s * 0.05, 0.58, -0.24, { metall: true });
        },
      };
    case 6: // Herr mit Melone und Stock
      return {
        hemd: '#6a5a48',
        hose: '#3d3d47',
        schuhe: F.kohle,
        ohneGegenstand: true,
        extras: ({ koerper, kopf, arme }, teil) => {
          melone(kopf, teil);
          schnurrbart(kopf, teil, haar, 0.18);
          teil(kopf, torus(0.04, 0.007), F.messing, 0.06, 0.03, 0.16, { metall: true });
          teil(koerper, quader(0.12, 0.3, 0.01), F.gruen, 0, 0.55, 0.113);
          knoepfe(koerper, teil, 3, 0, 0.45);
          teil(koerper, kasten(0.1, 0.045, 0.03, 0.01), F.rot, 0, 0.715, 0.118);
          teil(koerper, quader(0.05, 0.03, 0.012), F.creme, -0.1, 0.63, 0.114);
          for (const s of [-1, 1]) teil(koerper, quader(0.06, 0.3, 0.012), '#55473a', s * 0.11, 0.57, 0.114, { rz: s * 0.22 });
          teil(arme[1]!, zylinder(0.013, 0.011, 0.36, 5), F.kohle, 0.02, -0.49, 0.06);
          teil(arme[1]!, kugel(0.03, 6, 5), F.messing, 0.02, -0.3, 0.06, { metall: true });
        },
      };
    default: // Mädchen mit Windrädchen
      return {
        hemd: '#c98aa8',
        hose: '#c98aa8',
        schuhe: F.leder,
        groesse: 0.66,
        extras: ({ koerper, kopf, arme }, teil) => {
          teil(koerper, zylinder(0.16, 0.26, 0.26, 10), '#c98aa8', 0, 0.3, 0);
          teil(koerper, zylinder(0.262, 0.27, 0.035, 10), F.creme, 0, 0.19, 0);
          teil(koerper, kasten(0.22, 0.3, 0.02, 0.01), F.creme, 0, 0.52, 0.113);
          skal(teil(kopf, halbkugel(0.178, 10), haar, 0, 0.0, -0.02), 1, 1, 1.05);
          for (const s of [-1, 1]) {
            teil(kopf, zylinder(0.035, 0.025, 0.22, 6), haar, s * 0.17, -0.14, -0.02);
            teil(kopf, kasten(0.07, 0.04, 0.03, 0.012), F.rot, s * 0.17, -0.04, -0.02);
          }
          teil(arme[1]!, zylinder(0.008, 0.008, 0.4, 4), F.holzHell, 0.02, -0.22, 0.08);
          for (let k = 0; k < 4; k++) teil(arme[1]!, quader(0.11, 0.05, 0.006), k % 2 ? F.rot : F.messing, 0.02 + Math.cos(k * P2) * 0.055, -0.03 + Math.sin(k * P2) * 0.055, 0.095, { rz: k * P2 + 0.3 });
        },
      };
  }
}

// ---- Fahrzeuge ------------------------------------------------------------------------------------------

/** Achse mit zwei Speichenrädern, die sich dreht (ein bewegliches Teil) */
function achse(b: Bausatz, x: number, r: number, spur: number, tempo: number, speichen = 4) {
  drehend(b, x, r, 0, (u) => {
    for (const s of [-1, 1]) rad(u, 0, 0, s * spur, r, F.holzDunkel, { speichen, reif: F.eisen });
    u.teil(zylinder(0.015, 0.015, spur * 2, 5), F.eisen, 0, 0, 0, { rx: P2 });
  }, { tempo });
}
/** Fahrer: sitzt bei (x, y) – Mantel, Kopf, Hut */
function fahrer(b: Bausatz, x: number, y: number, z: number, mantel: string, hut: 'zylinder' | 'melone' | 'muetze' = 'zylinder') {
  b.teil(kasten(0.14, 0.2, 0.18, 0.04), mantel, x, y + 0.1, z);
  b.teil(kugel(0.075, 8, 6), HAUT, x, y + 0.27, z);
  for (const s of [-1, 1]) b.teil(zylinder(0.026, 0.026, 0.025, 6), F.messing, x + 0.065, y + 0.28, z + s * 0.035, { rz: P2, metall: true });
  if (hut === 'zylinder') {
    b.teil(zylinder(0.105, 0.105, 0.015, 8), F.kohle, x, y + 0.33, z);
    b.teil(zylinder(0.065, 0.06, 0.13, 8), F.kohle, x, y + 0.4, z);
  } else if (hut === 'melone') {
    b.teil(zylinder(0.1, 0.1, 0.015, 8), F.kohle, x, y + 0.32, z);
    b.teil(halbkugel(0.07, 8), F.kohle, x, y + 0.32, z);
  } else b.teil(halbkugel(0.082, 8), F.leder, x, y + 0.29, z, { sy: 0.7 });
}
/** Dampfwagen: Kessel vorn, Kutschkasten in der Wagenfarbe, große Hinterräder */
function dampfwagen(farbe: string, i: number) {
  return fahrzeugAus(
    (b) => {
      b.teil(quader(0.98, 0.05, 0.32), F.holzDunkel, 0, 0.22, 0);
      b.teil(zylinder(0.13, 0.13, 0.36, 8), F.kupfer, 0.3, 0.38, 0, { rz: P2, metall: true });
      b.teil(kugel(0.13, 8, 6), F.kupfer, 0.48, 0.38, 0, { sx: 0.5, metall: true });
      for (const dx of [0.16, 0.42]) b.teil(zylinder(0.135, 0.135, 0.03, 8), F.messing, dx, 0.38, 0, { rz: P2, metall: true });
      b.teil(zylinder(0.035, 0.045, 0.3, 6), F.kohle, 0.38, 0.62, 0);
      b.teil(zylinder(0.052, 0.04, 0.05, 6), F.messing, 0.38, 0.78, 0, MS);
      dampf(b, 0.38, 0.8, 0, { s: 0.6, tempo: 0.9, hub: 0.6 });
      for (const s of [-1, 1]) {
        b.teil(kugel(0.04, 6, 5), F.gaslicht, 0.52, 0.34, s * 0.13, LICHT);
        b.teil(zylinder(0.045, 0.045, 0.03, 6), F.messing, 0.5, 0.34, s * 0.13, { rz: P2, metall: true });
      }
      b.teil(kasten(0.46, 0.34, 0.38, 0.05), farbe, -0.22, 0.44, 0);
      b.teil(quader(0.24, 0.14, 0.39), glas(), -0.22, 0.5, 0);
      b.teil(kasten(0.54, 0.04, 0.42, 0.015), dunkler(farbe, 0.12), -0.22, 0.63, 0);
      b.teil(quader(0.48, 0.02, 0.02), F.messing, -0.22, 0.4, 0.195, MS);
      b.teil(quader(0.2, 0.1, 0.24), F.leder, -0.52, 0.34, 0);
      fahrer(b, 0.06, 0.3, 0, F.kohle);
      b.teil(quader(0.02, 0.2, 0.02), F.eisen, 0.16, 0.44, 0.05, { rz: 0.4 });
      achse(b, -0.26, 0.2, 0.2, -7, 5);
      achse(b, 0.3, 0.13, 0.19, -10.8);
    },
    { tick: (obj, t) => void (obj.position.y = Math.abs(Math.sin(t * 11 + i)) * 0.008) },
  );
}
/** Hochrad mit Fahrer */
function hochrad(farbe: string, i: number) {
  return fahrzeugAus(
    (b) => {
      drehend(b, 0.12, 0.36, 0, (u) => rad(u, 0, 0, 0, 0.35, F.eisenHell, { speichen: 6, reif: F.kohle, dick: 0.08 }), { tempo: -4.5 });
      drehend(b, -0.42, 0.11, 0, (u) => rad(u, 0, 0, 0, 0.1, F.eisenHell, { speichen: 3, reif: F.kohle }), { tempo: -15 });
      rohr(b, [0.12, 0.36, 0.04], [0.1, 0.84, 0.04], 0.016, farbe);
      rohr(b, [0.12, 0.36, -0.04], [0.1, 0.84, -0.04], 0.016, farbe);
      rohrzug(b, [[0.1, 0.84, 0], [-0.1, 0.78, 0], [-0.4, 0.14, 0]], 0.018, farbe, false);
      b.teil(quader(0.03, 0.03, 0.4), F.messing, 0.12, 0.88, 0, MS);
      b.teil(kasten(0.16, 0.04, 0.1, 0.015), F.leder, -0.06, 0.82, 0);
      b.teil(kugel(0.035, 6, 5), F.gaslicht, 0.18, 0.78, 0, LICHT);
      // Fahrer: Beine an den Pedalen, vorgebeugt, wehender Schal
      for (const s of [-1, 1]) {
        b.teil(quader(0.06, 0.34, 0.06), '#3d3d47', 0.02, 0.66, s * 0.09, { rz: s * 0.25 - 0.2 });
        b.teil(quader(0.05, 0.26, 0.05), farbe, 0.07, 1.02, s * 0.12, { rz: 1.1 });
      }
      b.teil(kasten(0.16, 0.26, 0.2, 0.05), farbe, -0.04, 0.98, 0, { rz: -0.2 });
      b.teil(kugel(0.08, 8, 6), HAUT, 0.0, 1.2, 0);
      b.teil(zylinder(0.105, 0.105, 0.015, 8), F.kohle, 0.0, 1.25, 0);
      b.teil(halbkugel(0.075, 8), F.kohle, 0.0, 1.25, 0);
      b.teil(quader(0.3, 0.035, 0.012), F.creme, -0.2, 1.12, 0.02, { rz: 0.2 });
    },
    { tick: (obj, t) => void (obj.rotation.x = Math.sin(t * 2.6 + i) * 0.05) },
  );
}
/** Dampf-Omnibus mit offenem Oberdeck */
function omnibus(farbe: string, i: number) {
  return fahrzeugAus(
    (b) => {
      b.teil(kasten(0.86, 0.36, 0.42, 0.04), farbe, -0.1, 0.44, 0);
      b.teil(quader(0.78, 0.13, 0.43), glas(), -0.1, 0.5, 0);
      for (let k = 0; k < 4; k++) b.teil(quader(0.025, 0.14, 0.435), F.creme, -0.46 + k * 0.24, 0.5, 0);
      b.teil(quader(0.84, 0.05, 0.435), F.creme, -0.1, 0.36, 0);
      b.teil(quader(0.9, 0.035, 0.46), F.holzDunkel, -0.1, 0.64, 0);
      for (const s of [-1, 1]) {
        b.teil(quader(0.88, 0.02, 0.02), F.messing, -0.1, 0.8, s * 0.22, MS);
        for (let k = 0; k < 5; k++) b.teil(quader(0.018, 0.15, 0.018), F.messing, -0.52 + k * 0.21, 0.73, s * 0.22, MS);
        b.teil(kugel(0.04, 6, 5), F.gaslicht, 0.52, 0.34, s * 0.14, LICHT);
      }
      // Fahrgäste oben
      for (const [px, pz, f, h] of [[-0.35, 0.08, F.rot, 'melone'], [-0.1, -0.08, F.blau, 'zylinder'], [0.12, 0.08, F.gruen, 'muetze']] as const) fahrer(b, px, 0.66, pz, f, h);
      for (let k = 0; k < 4; k++) b.teil(quader(0.07, 0.04, 0.14), F.holz, -0.6 - k * 0.0, 0.3 + k * 0.09, 0.12 - k * 0.07);
      // Kessel und Fahrerstand vorn
      b.teil(zylinder(0.12, 0.13, 0.3, 8), F.kupfer, 0.42, 0.4, 0, MS);
      b.teil(halbkugel(0.12, 8), F.kupfer, 0.42, 0.55, 0, { metall: true, sy: 0.6 });
      b.teil(zylinder(0.125, 0.125, 0.03, 8), F.messing, 0.42, 0.45, 0, MS);
      b.teil(zylinder(0.035, 0.04, 0.34, 6), F.kohle, 0.42, 0.78, 0);
      dampf(b, 0.42, 0.96, 0, { s: 0.7, tempo: 0.8, hub: 0.6 });
      b.teil(quader(1.05, 0.05, 0.34), F.holzDunkel, -0.04, 0.24, 0);
      achse(b, -0.36, 0.16, 0.2, -8.5, 5);
      achse(b, 0.3, 0.16, 0.2, -8.5, 5);
    },
    { tick: (obj, t) => void (obj.rotation.x = Math.sin(t * 3 + i) * 0.015) },
  );
}
/** Lastdreirad: kleiner Stehkessel, Ladefläche mit Kisten und Fässern */
function lastdreirad(farbe: string, i: number) {
  return fahrzeugAus(
    (b) => {
      b.teil(quader(0.9, 0.05, 0.36), F.holzDunkel, -0.05, 0.22, 0);
      for (const s of [-1, 1]) b.teil(quader(0.5, 0.14, 0.025), farbe, -0.26, 0.32, s * 0.18);
      b.teil(quader(0.025, 0.14, 0.36), farbe, -0.51, 0.32, 0);
      kiste(b, -0.36, 0.25, 0.04, 0.6, F.holzHell, 0.2);
      fass(b, -0.14, 0.25, -0.05, 0.6, F.holz, F.eisen);
      b.teil(kugel(0.09, 7, 5), '#c8b48a', -0.34, 0.47, -0.02);
      b.teil(zylinder(0.09, 0.1, 0.3, 8), F.kupfer, 0.14, 0.4, 0, MS);
      b.teil(zylinder(0.095, 0.095, 0.03, 8), F.messing, 0.14, 0.42, 0, MS);
      b.teil(zylinder(0.03, 0.035, 0.24, 6), F.kohle, 0.14, 0.67, 0);
      dampf(b, 0.14, 0.8, 0, { s: 0.55, tempo: 1.0, hub: 0.6 });
      fahrer(b, 0.32, 0.3, 0, farbe, 'muetze');
      rohr(b, [0.36, 0.3, 0], [0.48, 0.15, 0], 0.02, F.eisen);
      b.teil(quader(0.03, 0.03, 0.3), F.messing, 0.4, 0.5, 0, MS);
      b.teil(kugel(0.035, 6, 5), F.gaslicht, 0.5, 0.32, 0, LICHT);
      achse(b, -0.26, 0.18, 0.21, -7.6, 5);
      drehend(b, 0.48, 0.13, 0, (u) => rad(u, 0, 0, 0, 0.13, F.holzDunkel, { speichen: 4, reif: F.eisen }), { tempo: -10.8 });
    },
    { tick: (obj, t) => void (obj.position.y = Math.abs(Math.sin(t * 9 + i)) * 0.01) },
  );
}

// ---- Umland ---------------------------------------------------------------------------------------------

/** Brückenbogen: Mauerscheibe s breit, h hoch, mit halbrunder Öffnung (Radius r) von unten */
const bogenstueck = (s: number, h: number, r: number, t: number) =>
  eigen(`bg${s},${h},${r},${t}`, () => {
    const f = new THREE.Shape();
    f.moveTo(-s / 2, 0);
    f.lineTo(-s / 2, h);
    f.lineTo(s / 2, h);
    f.lineTo(s / 2, 0);
    f.lineTo(r, 0);
    f.absarc(0, 0, r, 0, Math.PI, false);
    f.lineTo(-s / 2, 0);
    const g = new THREE.ExtrudeGeometry(f, { depth: t, bevelEnabled: false, curveSegments: 8 });
    g.translate(0, 0, -t / 2);
    return g;
  });

/** Luftschiff (Nase nach +x), Mitte der Hülle im Ursprung */
function luftschiff(u: Bausatz, strahl: THREE.Material, sparsam: boolean) {
  const huelle = '#d9c9a2';
  u.teil(kugel(1.5, 14, 10), huelle, 0, 0, 0, { sx: 3.2 });
  for (const dx of [-3.4, -1.8, 0, 1.8, 3.4]) {
    const r = 1.5 * Math.sqrt(1 - (dx / 4.8) ** 2);
    u.teil(torus(r + 0.02, 0.05), F.kupfer, dx, 0, 0, { ry: P2, metall: true });
  }
  u.teil(quader(9.0, 0.08, 0.08), F.rot, 0, 1.47, 0);
  u.teil(kegel(0.3, 0.7, 8), F.messing, 4.75, 0, 0, { rz: -P2, metall: true });
  // Leitwerk
  for (let i = 0; i < 4; i++) u.teil(quader(1.5, 1.3, 0.06), F.rot, -4.0, Math.cos(i * P2) * 0.95, Math.sin(i * P2) * 0.95, { rx: i * P2 });
  for (let i = 0; i < 4; i++) u.teil(quader(0.5, 1.0, 0.07), F.creme, -4.6, Math.cos(i * P2) * 0.95, Math.sin(i * P2) * 0.95, { rx: i * P2 });
  // Gondel
  u.teil(kasten(3.0, 0.6, 0.85, 0.12), F.holz, 0.2, -2.0, 0);
  u.teil(quader(2.5, 0.2, 0.87), glas(), 0.2, -1.9, 0);
  u.teil(quader(3.05, 0.06, 0.9), F.messing, 0.2, -1.72, 0, MS);
  u.teil(quader(3.0, 0.07, 0.88), F.holzDunkel, 0.2, -2.28, 0);
  for (const dx of [-1.1, -0.3, 0.5, 1.3]) for (const s of [-1, 1]) rohr(u, [dx + 0.2, -1.7, s * 0.35], [dx * 1.15 + 0.2, -1.2, s * 0.6], 0.025, F.eisen);
  for (const dx of [-1.3, 1.7]) u.teil(kugel(0.1, 7, 5), F.gaslicht, dx, -2.0, 0.46, LICHT);
  for (const dx of [-1.3, 1.7]) u.teil(kugel(0.1, 7, 5), F.gaslicht, dx, -2.0, -0.46, LICHT);
  // Kessel und Schlot am Heck der Gondel
  u.teil(zylinder(0.28, 0.28, 0.7, 8), F.kupfer, -1.6, -2.0, 0, { rz: P2, metall: true });
  u.teil(zylinder(0.06, 0.07, 0.5, 6), F.kohle, -1.7, -1.6, 0, { rz: 0.5 });
  if (!sparsam) dampf(u, -1.9, -1.4, 0, { s: 2.2, tempo: 0.5, hub: 1.2 });
  // Luftschrauben
  for (const s of [-1, 1]) {
    rohr(u, [-1.0, -2.0, s * 0.4], [-1.0, -2.0, s * 1.0], 0.04, F.eisen);
    drehend(u, -1.12, -2.0, s * 1.0, (w) => {
      for (let i = 0; i < 3; i++) w.teil(quader(0.03, 0.75, 0.14), F.holzHell, 0, Math.cos((i * 2 * Math.PI) / 3) * 0.36, Math.sin((i * 2 * Math.PI) / 3) * 0.36, { rx: (i * 2 * Math.PI) / 3 });
      w.teil(kugel(0.08, 6, 5), F.messing, 0, 0, 0, MS);
    }, { achse: 'x', tempo: 12 });
  }
  // Fahne am Heck, Anker am Seil
  wehend(u, -4.9, 0, 0, (w) => {
    w.teil(quader(1.2, 0.5, 0.03), F.rot, -0.6, 0, 0);
    w.teil(quader(1.2, 0.14, 0.035), F.creme, -0.6, 0, 0);
  }, { achse: 'y', staerke: 0.25, tempo: 2.5 });
  u.teil(quader(0.02, 1.2, 0.02), F.kohle, 1.4, -2.9, 0);
  u.teil(torus(0.14, 0.03), F.eisen, 1.4, -3.55, 0);
  // Scheinwerfer (nur nachts sichtbar)
  u.teil(kegel(2.2, 10, 12), strahl, 0.4, -7.3, 0, { keinSchatten: true });
}
/** Heißluftballon, Korb unten im Ursprung */
function ballon(u: Bausatz, f1: string, f2: string) {
  u.teil(kugel(1.1, 10, 8), f1, 0, 2.6, 0, { sy: 1.15 });
  for (let i = 0; i < 4; i++) u.teil(torus(1.11, 0.05), f2, 0, 2.6, 0, { ry: (i * Math.PI) / 4, sy: 1.15 });
  u.teil(zylinder(1.12, 1.12, 0.22, 10), f2, 0, 2.6, 0);
  u.teil(zylinder(0.3, 0.72, 0.7, 10), f1, 0, 1.25, 0);
  u.teil(torus(0.3, 0.03), F.messing, 0, 0.9, 0, { rx: P2, metall: true });
  u.teil(kasten(0.5, 0.36, 0.5, 0.05), F.holzHell, 0, 0.18, 0);
  u.teil(quader(0.54, 0.05, 0.54), F.holzDunkel, 0, 0.36, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) rohr(u, [sx * 0.24, 0.36, sz * 0.24], [sx * 0.24, 0.92, sz * 0.24], 0.012, F.kohle);
  u.teil(kegel(0.1, 0.3, 6), F.gaslicht, 0, 0.72, 0, LICHT);
  u.teil(kugel(0.1, 6, 5), '#c8b48a', 0.27, 0.2, 0);
}
/** Windrad auf einem Gittermast: der Kranz dreht sich */
function windrad(b: Bausatz, x: number, y: number, z: number, ry: number, h = 3.6) {
  b.mit(x, y, z, ry, () => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) rohr(b, [sx * 0.5, -0.3, sz * 0.5], [sx * 0.1, h, sz * 0.1], 0.04, F.eisen);
    for (let i = 0; i < 4; i++) {
      const k = 0.5 - ((i + 0.5) / 4.6) * 0.4;
      for (const s of [-1, 1]) b.teil(quader(k * 2, 0.03, 0.03), F.eisen, 0, (i + 0.5) * (h / 4.6), s * k);
      for (const s of [-1, 1]) b.teil(quader(0.03, 0.03, k * 2), F.eisen, s * k, (i + 0.5) * (h / 4.6), 0);
    }
    b.teil(kasten(0.4, 0.3, 0.5, 0.05), F.kupfer, 0, h + 0.1, 0, MS);
    b.teil(quader(0.04, 0.5, 0.9), F.rot, 0, h + 0.25, -0.8);
    b.teil(quader(0.04, 0.04, 0.5), F.eisen, 0, h + 0.15, -0.4);
    drehend(b, 0, h + 0.1, 0.34, (u) => {
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        u.teil(quader(0.24, 0.9, 0.02), i % 2 ? F.creme : F.messing, Math.sin(a) * 0.72, Math.cos(a) * 0.72, 0, { rz: -a, ry: 0.35 });
      }
      u.teil(torus(1.15, 0.025), F.eisen, 0, 0, 0);
      u.teil(torus(0.3, 0.025), F.eisen, 0, 0, 0);
      u.teil(kugel(0.1, 6, 5), F.messing, 0, 0, 0.04, MS);
    }, { tempo: 1.1 });
  });
}

/** Zug auf dem Viadukt (fährt nach +x, Mitte im Ursprung, Schienen-Oberkante y = 0) */
function zug(u: Bausatz, sparsam: boolean) {
  // Lokomotive
  u.mit(2.3, 0, 0, 0, () => {
    u.teil(quader(2.0, 0.12, 0.62), F.eisen, 0, 0.3, 0);
    u.teil(zylinder(0.33, 0.33, 1.25, 10), F.gruen, 0.3, 0.72, 0, { rz: P2 });
    for (const dx of [-0.25, 0.3, 0.85]) u.teil(zylinder(0.34, 0.34, 0.05, 10), F.messing, dx, 0.72, 0, { rz: P2, metall: true });
    u.teil(zylinder(0.3, 0.3, 0.06, 10), F.kohle, 0.95, 0.72, 0, { rz: P2 });
    u.teil(zylinder(0.09, 0.12, 0.42, 8), F.kohle, 0.7, 1.2, 0);
    u.teil(zylinder(0.15, 0.1, 0.1, 8), F.messing, 0.7, 1.44, 0, MS);
    u.teil(halbkugel(0.13, 8), F.messing, 0.25, 1.03, 0, MS);
    u.teil(kasten(0.62, 0.78, 0.7, 0.05), F.gruen, -0.62, 0.82, 0);
    u.teil(quader(0.4, 0.26, 0.72), glas(), -0.62, 0.95, 0);
    u.teil(quader(0.78, 0.06, 0.8), F.kohle, -0.62, 1.24, 0);
    u.teil(keil(0.4, 0.3, 0.6), F.rot, 1.2, 0.1, 0);
    u.teil(kugel(0.09, 7, 5), F.gaslicht, 1.02, 0.98, 0, LICHT);
    if (!sparsam) dampf(u, 0.7, 1.5, 0, { s: 3.2, tempo: 0.7, hub: 0.9 });
    for (const dx of [-0.6, 0.0, 0.6])
      drehend(u, dx, 0.24, 0, (w) => {
        for (const s of [-1, 1]) rad(w, 0, 0, s * 0.33, 0.24, F.rot, { speichen: 4, reif: F.eisen });
      }, { tempo: -6 });
    for (const s of [-1, 1]) u.teil(quader(1.3, 0.04, 0.03), F.eisenHell, 0, 0.26, s * 0.38);
  });
  // Tender
  u.mit(0.75, 0, 0, 0, () => {
    u.teil(kasten(0.9, 0.5, 0.66, 0.04), F.gruen, 0, 0.6, 0);
    u.teil(kugel(0.3, 7, 5), F.kohle, 0, 0.84, 0, { sx: 1.3, sy: 0.4 });
    u.teil(quader(0.94, 0.05, 0.68), F.messing, 0, 0.84, 0, MS);
    for (const dx of [-0.25, 0.25]) for (const s of [-1, 1]) u.teil(zylinder(0.16, 0.16, 0.06, 8), F.eisen, dx, 0.16, s * 0.33, { rx: P2 });
  });
  // Wagen
  [F.rot, F.blau, F.rot].forEach((f, i) =>
    u.mit(-0.6 - i * 1.4, 0, 0, 0, () => {
      u.teil(kasten(1.25, 0.6, 0.68, 0.04), f, 0, 0.66, 0);
      u.teil(quader(1.05, 0.2, 0.7), glas(), 0, 0.76, 0);
      u.teil(quader(1.28, 0.05, 0.7), F.messing, 0, 0.6, 0, MS);
      u.teil(kasten(1.32, 0.1, 0.74, 0.04), F.creme, 0, 1.0, 0);
      u.teil(quader(1.3, 0.08, 0.5), F.eisen, 0, 0.32, 0);
      for (const dx of [-0.4, 0.4]) for (const s of [-1, 1]) u.teil(zylinder(0.16, 0.16, 0.06, 8), F.eisen, dx, 0.16, s * 0.33, { rx: P2 });
    }),
  );
}

function umland(k: Parameters<NonNullable<DorfStil['umland']>>[0]) {
  const g = k.grenzen;
  const strahl = new THREE.MeshBasicMaterial({ color: '#ffe9b0', transparent: true, opacity: 0, depthWrite: false });
  /** Punkt aus den Seen schieben */
  const ort = (x: number, z: number): [number, number] => {
    for (const s of k.seen) {
      const d = Math.hypot(x - s.x, z - s.z);
      if (d < s.r + 3.5) {
        const f = (s.r + 3.5) / Math.max(d, 0.01);
        x = s.x + (x - s.x) * f;
        z = s.z + (z - s.z) * f;
      }
    }
    return [x, z];
  };
  const u = umlandAus(
    (b) => {
      // --- Ringleitung: Kupferrohr auf Stützen rund ums Dorf, über den Straßen als Portal mit Laternen ---
      ringsum(
        k,
        2.6,
        FELD * 2,
        (x, z, ry, lang, tor) =>
          b.mit(x, 0, z, ry, () => {
            const h = lang / 2;
            if (tor) {
              for (const s of [-1, 1]) {
                b.teil(quader(0.4, 2.3, 0.4), F.backstein, s * (h - 0.25), 1.15, 0);
                b.teil(quader(0.5, 0.12, 0.5), F.sandstein, s * (h - 0.25), 2.36, 0);
                b.teil(zylinder(0.1, 0.07, 0.22, 6), F.gaslicht, s * (h - 0.25), 2.55, 0, LICHT);
                b.teil(kegel(0.15, 0.12, 6), F.eisen, s * (h - 0.25), 2.72, 0);
                rohr(b, [s * h, 0.75, 0], [s * (h - 0.02), 2.05, 0.26], 0.07);
              }
              rohr(b, [-h, 2.05, 0.26], [h, 2.05, 0.26], 0.07, F.kupfer, true);
              b.teil(halbscheibe(h - 0.45, 0.12), F.eisen, 0, 1.75, 0, { sy: 0.5 });
              if (!k.sparsam) getriebe(b, 0, 2.5, 0, 0.3, 0.6, { speichen: 2 });
            } else {
              rohr(b, [-h, 0.75, 0], [h, 0.75, 0], 0.07);
              b.teil(zylinder(0.1, 0.1, 0.05, 8), F.messing, 0, 0.75, 0, { rz: P2, metall: true });
              for (const s of [-1, 1]) {
                b.teil(quader(0.07, 0.72, 0.07), F.eisen, s * h * 0.55, 0.36, 0);
                b.teil(quader(0.22, 0.05, 0.22), F.eisen, s * h * 0.55, 0.03, 0);
              }
              b.teil(quader(lang, 0.04, 0.04), F.eisen, 0, 0.4, 0);
            }
          }),
        (x, z) => {
          // Ecke: Druckkessel mit Ventilrad
          b.teil(zylinder(0.42, 0.46, 1.1, 10), F.kupfer, x, 0.65, z, MS);
          b.teil(halbkugel(0.42, 10), F.kupfer, x, 1.2, z, { metall: true, sy: 0.6 });
          for (const dy of [0.35, 0.95]) b.teil(zylinder(0.45, 0.45, 0.06, 10), F.messing, x, dy, z, MS);
          b.teil(zylinder(0.5, 0.55, 0.12, 8), F.backsteinDunkel, x, 0.06, z);
          b.teil(zylinder(0.04, 0.04, 0.4, 6), F.eisen, x, 1.6, z);
          if (!k.sparsam) {
            getriebe(b, x, 1.82, z, 0.2, 1.2, { liegend: true, farbe: F.rot, speichen: 2 });
            dampf(b, x, 1.5, z + 0.2, { s: 1.6, tempo: 0.35 });
          }
        },
      );

      // --- Eisenbahn-Viadukt hinter dem Dorf mit Zug ---
      const vz = g.minZ - 11.5;
      const s = 3.2;
      const n = Math.ceil((g.maxX - g.minX + 20) / s);
      const vx0 = k.mitte.x - (n * s) / 2;
      const Y = 4.8;
      const r = 1.25;
      const bh = r + 0.55;
      for (let i = 0; i < n; i++) {
        const x = vx0 + (i + 0.5) * s;
        b.teil(bogenstueck(s, bh, r, 1.0), F.backstein, x, Y - bh, vz);
        b.teil(quader(0.2, 0.12, 1.06), F.sandstein, x, Y - bh + r + 0.06, vz);
      }
      for (let i = 0; i <= n; i++) {
        const x = vx0 + i * s;
        const fuss = Math.min(k.hoehe(x, vz), 0) - 1;
        const hoch = Y - bh - fuss;
        b.teil(stumpf(s - 2 * r + 0.25, 1.15, hoch, 0.8), F.backsteinDunkel, x, fuss + hoch / 2, vz);
        b.teil(quader(s - 2 * r + 0.14, 0.14, 1.12), F.sandstein, x, Y - bh, vz);
      }
      b.teil(quader(n * s, 0.16, 1.25), F.sandstein, k.mitte.x, Y + 0.08, vz);
      for (const sz of [-1, 1]) {
        b.teil(quader(n * s, 0.05, 0.05), F.eisenHell, k.mitte.x, Y + 0.2, vz + sz * 0.33, MS);
        b.teil(quader(n * s, 0.04, 0.04), F.eisen, k.mitte.x, Y + 0.55, vz + sz * 0.6);
        for (let i = 0; i <= n * 2; i++) b.teil(quader(0.04, 0.4, 0.04), F.eisen, vx0 + i * (s / 2), Y + 0.36, vz + sz * 0.6);
      }
      for (let i = 0; i < n * 4; i++) b.teil(quader(0.14, 0.04, 0.9), F.holzDunkel, vx0 + (i + 0.5) * (s / 4), Y + 0.17, vz);
      // Lokschuppen an beiden Enden (dort wendet der Zug unsichtbar)
      const sl = 9;
      for (const sx of [-1, 1]) {
        const x = k.mitte.x + sx * ((n * s) / 2 + sl / 2);
        const fuss = Math.min(k.hoehe(x, vz), 0) - 1;
        b.teil(quader(sl, Y + 2.2 - fuss, 2.4), F.backstein, x, (Y + 2.2 + fuss) / 2, vz);
        b.teil(quader(sl + 0.2, 0.2, 2.6), F.sandstein, x, Y + 2.2, vz);
        b.teil(stumpf(sl + 0.3, 2.7, 0.9, 0.7), F.schiefer, x, Y + 2.75, vz);
        b.teil(quader(0.08, 1.5, 1.1), F.kohle, x - sx * (sl / 2 + 0.01), Y + 0.9, vz);
        b.teil(halbscheibe(0.55, 0.08), F.kohle, x - sx * (sl / 2 + 0.01), Y + 1.65, vz, { ry: P2 });
        b.teil(halbscheibe(0.75, 0.06), F.sandstein, x - sx * (sl / 2), Y + 1.65, vz, { ry: P2 });
        for (let i = 0; i < 4; i++) b.teil(quader(0.7, 0.9, 0.06), glas(), x - 3 + i * 2, Y + 0.9, vz + 1.21);
        for (let i = 0; i < 4; i++) b.teil(quader(0.7, 0.9, 0.06), glas(), x - 3 + i * 2, Y - 1.2, vz + 1.21);
        b.teil(zylinder(0.28, 0.36, 2.6, 8), F.backsteinDunkel, x + sx * 2.5, Y + 4.3, vz - 0.4);
        b.teil(zylinder(0.32, 0.32, 0.1, 8), F.messing, x + sx * 2.5, Y + 5.2, vz - 0.4, MS);
        dampf(b, x + sx * 2.5, Y + 5.6, vz - 0.4, { s: 4.5, tempo: 0.22, hub: 0.9, farbe: sx > 0 ? F.dampf : '#b8b0a4' });
      }
      const strecke = n * s + sl;
      b.lebendig(
        k.mitte.x,
        Y + 0.22,
        vz,
        (w) => zug(w, k.sparsam),
        (obj, t) => void (obj.position.x = ((t * 2.4) % strecke) - strecke / 2),
      );

      // --- Fabrik mit rauchenden Schloten (links vom Dorf) ---
      {
        const [x, z] = ort(g.minX - 12.5, k.mitte.z - 2);
        const y0 = k.hoehe(x, z);
        b.mit(x, y0, z, P2, () => {
          b.teil(quader(8.2, 1.2, 4.6), F.backsteinDunkel, 0, -0.4, 0);
          b.teil(quader(8, 3.2, 4.4), F.backstein, 0, 1.6, 0);
          b.teil(quader(8.15, 0.16, 4.55), F.sandstein, 0, 3.2, 0);
          sheddach(b, 0, 3.28, 0, 8, 4.4, 5, F.backstein, F.schiefer);
          for (let i = 0; i < 6; i++) {
            b.teil(quader(0.7, 1.4, 0.08), glas(), -3.25 + i * 1.3, 1.9, 2.2);
            b.teil(halbscheibe(0.35, 0.08), glas(), -3.25 + i * 1.3, 2.6, 2.2);
            b.teil(quader(0.86, 0.1, 0.14), F.sandstein, -3.25 + i * 1.3, 1.16, 2.22);
            b.teil(quader(0.3, 3.2, 0.12), F.backsteinDunkel, -3.9 + i * 1.3, 1.6, 2.22);
          }
          for (let i = 0; i < 3; i++) b.teil(quader(0.08, 1.4, 0.7), glas(), 4.0, 1.9, -1.3 + i * 1.3);
          b.teil(quader(1.5, 1.7, 0.1), F.holzDunkel, 3.0, 0.85, 2.22);
          // Anbau: Kesselhaus
          b.teil(quader(3, 2.2, 3), F.backsteinHell, -5.4, 1.1, -0.5);
          b.teil(stumpf(3.2, 3.2, 0.8, 0.5), F.schiefer, -5.4, 2.6, -0.5);
          b.teil(zylinder(0.7, 0.7, 2.4, 10), F.kupfer, -5.4, 1.0, 1.6, { rz: P2, metall: true });
          for (const dx of [-0.8, 0, 0.8]) b.teil(zylinder(0.73, 0.73, 0.08, 10), F.messing, -5.4 + dx, 1.0, 1.6, { rz: P2, metall: true });
          rohrzug(b, [[-5.4, 1.7, 1.6], [-5.4, 2.6, 1.6], [-3.6, 2.6, 1.6], [-3.6, 2.6, 2.3]], 0.12);
          // Schlote
          const schlote: [number, number, number, number][] = [[-5.6, -1.4, 9.5, 0.55], [-2.2, -1.6, 7.6, 0.45], [1.6, -1.5, 8.6, 0.5]];
          schlote.forEach(([sx, sz, h, sr], i) => {
            b.teil(quader(sr * 2.6, 1.0, sr * 2.6), F.backsteinDunkel, sx, 0.5, sz);
            b.teil(zylinder(sr * 0.62, sr, h, 10), F.backstein, sx, h / 2 + 0.8, sz);
            for (const t of [0.55, 0.8]) b.teil(zylinder(sr * (1 - t * 0.38) + 0.03, sr * (1 - t * 0.38) + 0.03, 0.12, 10), F.sandstein, sx, 0.8 + h * t, sz);
            b.teil(zylinder(sr * 0.72, sr * 0.62, 0.22, 10), F.kohle, sx, h + 0.85, sz);
            dampf(b, sx, h + 0.9, sz, { s: 6.5, tempo: 0.14 + i * 0.03, hub: 0.9, farbe: i === 1 ? F.dampf : '#b8b0a4' });
            if (!k.sparsam) dampf(b, sx + 0.3, h + 0.9, sz, { s: 4.5, tempo: 0.2 + i * 0.03, hub: 1.4 });
          });
          // großes Schwungrad an der Stirnseite
          b.teil(quader(0.5, 1.6, 0.5), F.eisen, 4.5, 0.8, 0.6);
          getriebe(b, 4.5, 1.7, 0.9, 1.3, 0.5, { speichen: 3, dick: 0.16, zaehne: 20 });
          getriebe(b, 4.5 + 1.72, 0.85, 0.9, 0.55, -1.18, { farbe: F.kupfer, speichen: 2, dick: 0.14, zaehne: 9 });
          b.teil(quader(0.4, 0.9, 0.4), F.eisen, 6.22, 0.4, 0.6);
          tafel(b, 'DAMPFWERK', 0, 2.95, 2.26, 0, 3.2, 0.42, F.kohle);
        });
      }

      // --- Zahnrad-Turm (rechts vom Dorf) ---
      {
        const [x, z] = ort(g.maxX + 11.5, k.mitte.z - 1);
        const y0 = k.hoehe(x, z);
        b.mit(x, y0, z, -P2, () => {
          b.teil(zylinder(2.2, 2.5, 1.6, 12), F.backsteinDunkel, 0, 0, 0);
          b.teil(zylinder(1.55, 2.0, 8.6, 12), F.backstein, 0, 5.0, 0);
          for (const dy of [2.2, 5.2, 8.0]) b.teil(zylinder(1.98 - (dy / 8.6) * 0.42, 1.98 - (dy / 8.6) * 0.42, 0.18, 12), F.sandstein, 0, dy + 0.7, 0);
          b.teil(zylinder(1.9, 1.6, 0.5, 12), F.sandstein, 0, 9.5, 0);
          for (let i = 0; i < 12; i++) b.teil(quader(0.3, 0.45, 0.3), F.sandstein, Math.cos((i * Math.PI) / 6) * 1.75, 9.95, Math.sin((i * Math.PI) / 6) * 1.75, { ry: (-i * Math.PI) / 6 });
          b.teil(halbkugel(1.35, 12), F.patina, 0, 9.75, 0, { metall: true, sy: 0.9 });
          b.teil(zylinder(0.05, 0.08, 1.8, 6), F.messing, 0, 11.8, 0, MS);
          pulsierend(b, 0, 12.8, 0, (w) => w.teil(kugel(0.22, 8, 6), F.gaslicht, 0, 0, 0, LICHT), { von: 0.7, bis: 1.3, tempo: 2.5 });
          // die großen Räder, dem Dorf zugewandt
          getriebe(b, 0, 6.2, 1.95, 2.3, 0.22, { speichen: 4, dick: 0.26, zaehne: 24 });
          getriebe(b, 2.75, 3.75, 1.9, 1.2, -0.42, { farbe: F.kupfer, speichen: 3, dick: 0.22, zaehne: 13 });
          getriebe(b, -2.55, 8.05, 1.75, 0.95, -0.53, { farbe: F.eisenHell, speichen: 2, dick: 0.2, zaehne: 10 });
          b.teil(zylinder(0.3, 0.3, 0.9, 8), F.eisen, 0, 6.2, 1.6, { rx: P2 });
          rohr(b, [2.75, 3.75, 1.9], [1.6, 3.75, 0.6], 0.16, F.eisen);
          rohr(b, [-2.55, 8.05, 1.75], [-1.3, 8.05, 0.6], 0.14, F.eisen);
          getriebe(b, 0, 10.9, 0, 1.0, 0.5, { liegend: true, speichen: 3, dick: 0.14, zaehne: 12 });
          // Fenster und Tor
          for (const dy of [1.9, 3.4]) b.teil(quader(0.5, 0.8, 0.1), glas(), -0.9, dy, 1.78 - dy * 0.05);
          b.teil(quader(0.9, 1.5, 0.12), F.holzDunkel, 0, 1.5, 1.93);
          b.teil(halbscheibe(0.45, 0.12), F.holzDunkel, 0, 2.25, 1.9);
          // Rohre und Dampf
          rohrzug(b, [[1.9, 0.9, 0.4], [2.6, 0.9, 0.4], [2.6, 5.4, 0.4], [1.75, 5.4, 0.4]], 0.14);
          dampf(b, 2.6, 5.5, 0.4, { s: 3.5, tempo: 0.3 });
        });
      }

      // --- Windräder auf den Hügeln vor dem Dorf ---
      const wr: [number, number, number][] = [
        [g.minX - 9, g.maxZ + 9, 0.6],
        [g.maxX + 10, g.maxZ + 8, -0.5],
        [g.maxX + 14, g.minZ - 4, -1.2],
        [g.minX - 15, g.maxZ + 2, 1.1],
        [k.mitte.x + 3, g.maxZ + 12, 0.2],
      ];
      for (const [wx, wz, ry] of wr.slice(0, k.sparsam ? 2 : 5)) {
        const [x, z] = ort(wx, wz);
        windrad(b, x, k.hoehe(x, z), z, ry);
        b.teil(zylinder(0.5, 0.56, 0.7, 10), F.holz, x + 0.9, k.hoehe(x, z) + 0.35, z - 0.5);
        for (const dy of [0.15, 0.55]) b.teil(zylinder(0.55, 0.55, 0.05, 10), F.eisen, x + 0.9, k.hoehe(x, z) + dy, z - 0.5);
      }

      // --- Heißluftballons ---
      const bal: [number, number, number, string, string][] = [
        [g.minX - 7, g.minZ - 5, 8.5, F.rot, F.creme],
        [g.maxX + 6, g.maxZ + 5, 7.5, F.gruen, F.messing],
        [g.maxX + 9, g.minZ - 7, 10.5, F.blau, F.creme],
        [g.minX - 10, g.maxZ + 6, 9.5, F.kupfer, F.creme],
      ];
      bal.slice(0, k.sparsam ? 2 : 4).forEach(([x, z, y, f1, f2], i) =>
        b.lebendig(
          x,
          y,
          z,
          (w) => ballon(w, f1, f2),
          (obj, t) => {
            obj.position.y = Math.sin(t * 0.3 + i * 1.7) * 0.6;
            obj.position.x = Math.sin(t * 0.07 + i * 2.1) * 2.2;
            obj.rotation.y = t * 0.05 + i;
            obj.rotation.z = Math.sin(t * 0.4 + i) * 0.03;
          },
        ),
      );

      // --- Luftschiff: kreist langsam um das Dorf ---
      const R = Math.max(g.maxX - g.minX, g.maxZ - g.minZ) / 2 + 8;
      b.lebendig(
        k.mitte.x,
        13.5,
        k.mitte.z,
        (w) => w.mit(R, 0, 0, P2, () => luftschiff(w, strahl, k.sparsam)),
        (obj, t) => {
          obj.rotation.y = 2.2 + t * 0.045;
          obj.position.y = Math.sin(t * 0.25) * 0.5;
        },
      );
    },
    { nacht: (dunkel) => void (strahl.opacity = Math.max(0, dunkel - 0.35) * 0.22) },
  );
  return {
    ...u,
    entsorgen: () => {
      u.entsorgen?.();
      strahl.dispose();
    },
  };
}

// ---- Stil -----------------------------------------------------------------------------------------------

/**
 * E270 – Steampunk: viktorianische Dampf-Stadt aus Backstein, Messing und Kupfer. Überall drehen Zahnräder, aus Schloten
 * und Kesseln steigt Dampf; der Bürgermeister ist ein Erfinder mit Zylinder und Schweißbrille, die Agenten Mechaniker.
 * Draußen kreist ein Luftschiff, über das Viadukt fährt ein Zug, die Fabrik raucht.
 */
const steampunk: DorfStil = {
  id: 'steampunk',
  gebaeude,
  deko,
  figur: { agent: mechaniker, buergermeister: erfinder, bewohner },
  fahrzeug: (farbe, i) => [dampfwagen, hochrad, omnibus, lastdreirad][i % 4]!(farbe, i),
  fahrzeugFarben: ['#8c2f2b', '#2d5a4b', '#2d4a6e', '#c9b68a', '#7a4a2a', '#5a3e6b'],
  gelaende: {
    boden: (h, jz) => bodenFarbe(jz, h),
    ufer: '#b9a987',
    see: '#3f8a9c',
    wasserFeld: { oben: F.wasser, grund: '#2f6676', steine: [F.pflaster, F.pflasterDunkel], schilf: '#6a8a3e', seerosen: true },
    get wald() {
      const nf = nadelFarben();
      const lf = laubFarben();
      return [
        {
          anteil: 0.4,
          teile: [
            { geo: () => new THREE.CylinderGeometry(0.08, 0.12, 0.55, 6), farben: ['#5e4630'], y: 0.27, flach: false },
            { geo: () => new THREE.IcosahedronGeometry(0.52, 1), farben: lf, y: 0.92 },
          ],
        },
        {
          anteil: 0.3,
          teile: [
            { geo: () => new THREE.CylinderGeometry(0.07, 0.1, 0.5, 6), farben: ['#5e4630'], y: 0.25, flach: false },
            { geo: () => new THREE.ConeGeometry(0.45, 1.3, 7), farben: nf.unten, y: 0.95 },
            { geo: () => new THREE.ConeGeometry(0.32, 0.9, 7), farben: nf.oben, y: 1.5 },
          ],
        },
        {
          // schlanke Pappel
          anteil: 0.3,
          teile: [
            { geo: () => new THREE.CylinderGeometry(0.05, 0.08, 0.5, 5), farben: ['#6a5238'], y: 0.25, flach: false },
            { geo: () => new THREE.SphereGeometry(0.3, 7, 6).scale(1, 2.6, 1), farben: lf, y: 1.2 },
          ],
          groesse: [0.7, 1.15] as [number, number],
        },
      ];
    },
    strasse: {
      belag: '#6f6a66',
      markierung: null,
      zebra: null,
      bordstein: '#8f8a84',
      // Kopfsteinpflaster, Straßenbahn-Schienen, an Kreuzungen ein Kanaldeckel
      extra: (b, f) => {
        for (let i = 0; i < 6; i++) b.teil(quader(0.15 + f.rnd() * 0.08, 0.012, 0.12 + f.rnd() * 0.06), f.rnd() < 0.5 ? '#7f7a75' : '#5f5a57', (f.rnd() - 0.5) * 1.05, 0.052, (f.rnd() - 0.5) * 1.05, { ry: f.rnd() * 0.4, keinSchatten: true });
        if (f.grad <= 2) for (const s of [-1, 1]) b.teil(quader(f.ow ? FELD : 0.04, 0.01, f.ow ? 0.04 : FELD), F.eisenHell, f.ow ? 0 : s * 0.17, 0.056, f.ow ? s * 0.17 : 0, { keinSchatten: true, metall: true });
        else {
          b.teil(zylinder(0.17, 0.17, 0.012, 10), F.eisen, 0, 0.056, 0, { keinSchatten: true });
          b.teil(zylinder(0.11, 0.11, 0.014, 8), F.eisenHell, 0, 0.057, 0, { keinSchatten: true, metall: true });
        }
      },
    },
    blumen: ['#d9a441', F.creme, '#c96a5a'],
  },
  himmel: {
    tag: '#d6d3b8',
    abend: '#e89a5a',
    nacht: '#141226',
    licht: { obenTag: '#fff0d2', obenNacht: '#4a4a80', bodenTag: '#7a7a4a', bodenNacht: '#1e1c18', sonne: '#ffe2b0', mond: '#b0b4ff' },
    sterne: 'nachts',
    wolken: '#f4ead2',
    voegel: '#3a3030',
    sicht: 0.85,
    fensterLicht: '#ffb04a',
    glas: '#7fa6a8',
    rauch: '#d9d2c4',
  },
  umland,
  wetter: 'normal',
  jahreszeiten: true,
};

export default steampunk;
