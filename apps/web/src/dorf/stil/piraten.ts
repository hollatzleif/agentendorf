import * as THREE from 'three';
import type { DekoArt } from '@dorf/shared';
import { Bausatz, canvasTextur, giebel, glas, halbkugel, ikosaeder, kasten, kegel, kugel, quader, scheibe, torus, zylinder } from '../bausatz';
import { BODEN, FELD, PLATZ, schachfigur } from '../modelle';
import type { Bauer, DekoBauer, DorfStil, Fahrzeug, FigurTeil, FigurTeile, GebaeudeArt, Kostuem, Umland, UmlandKontext } from './typ';
import { beweglich, drehend, dunkler, fass, fenster, flamme, grundplatte, kiste, kleintier, kreisend, pendelnd, pendler, pulsierend, pyramide, schild, tuer, turmUhr, umlandAus, wehend, wippend } from './teile';

/**
 * E270 – Piratenbucht in der Karibik: windschiefe Holzhütten auf Pfählen mit Strohdächern, Schiffsteile als Bauten
 * (Rumpf als Dach, Segel als Vordach), überall Netze, Taue, Fässer, Kisten, Anker und Laternen. Das Rathaus ist das Haus
 * des Gouverneurs, der Kirchturm ein Leuchtturm mit Uhr und drehendem Licht, im Hafen wippt ein Piratenschiff. Der
 * Bürgermeister ist der Kapitän (Dreispitz, Mantel, Papagei), die Agenten sind Matrosen im Ringelhemd. Rundherum: Meer,
 * Palmenstrand, Schatzinsel, Wrack, Kanonen-Fort, Delfine und Möwen.
 */

const P = {
  sand: '#ead8a6',
  sandNass: '#d6c08a',
  holz: '#8f6038',
  holzDunkel: '#5c3d24',
  holzHell: '#bb8f5a',
  treib: '#a39883',
  stroh: '#d3b25e',
  kalk: '#f2ecdc',
  segel: '#efe5c8',
  rot: '#b93a2f',
  tuerkis: '#2ba6a0',
  blau: '#2c5a86',
  gold: '#e2b23e',
  eisen: '#3f4147',
  pech: '#27252b',
  tau: '#cbb684',
  gruen: '#4d9c4b',
  dschungel: '#2f7f4c',
  stein: '#aaa496',
  steinHell: '#cbc5b4',
  wasser: '#36b9c1',
  lampe: '#ffd98a',
};
const STROH2 = dunkler(P.stroh, 0.07);
type V3 = [number, number, number];
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const H = Math.PI / 2;

/** fester Zufall aus einer Stelle (Deko: gleiche Stelle → gleiches Aussehen) */
function ortRnd(x: number, z: number) {
  let s = Math.abs(Math.round(x * 8) * 73856093 + Math.round(z * 8) * 19349663) % 2147483646 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

// ---- Bausteine --------------------------------------------------------------------------------------------

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _x = new THREE.Vector3(1, 0, 0);
const _d = new THREE.Vector3();
/** Stab, Balken oder Tau von a nach c (beliebige Richtung) */
function stab(b: Bausatz, farbe: string, a: V3, c: V3, dick = 0.03, o: { keinSchatten?: boolean; metall?: boolean; name?: string; hoch?: number } = {}) {
  _d.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
  const l = _d.length();
  _e.setFromQuaternion(_q.setFromUnitVectors(_x, _d.normalize()));
  b.teil(quader(1, o.hoch ?? dick, dick), farbe, (a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2, { rx: _e.x, ry: _e.y, rz: _e.z, sx: l, keinSchatten: o.keinSchatten, metall: o.metall, name: o.name });
}
/** Durchhängendes Tau von a nach c; gibt die Punkte zurück (zum Anhängen von Wimpeln, Fischen, Lampen) */
function seil(b: Bausatz, a: V3, c: V3, o: { farbe?: string; dick?: number; hang?: number; n?: number } = {}): V3[] {
  const n = o.n ?? 6;
  const pts: V3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - Math.sin(t * Math.PI) * (o.hang ?? 0.12), a[2] + (c[2] - a[2]) * t]);
  }
  for (let i = 0; i < n; i++) stab(b, o.farbe ?? P.tau, pts[i]!, pts[i + 1]!, o.dick ?? 0.014, { keinSchatten: true });
  return pts;
}
const WIMPEL = [P.rot, P.kalk, P.tuerkis, P.gold];
/** Wimpelkette an einem durchhängenden Tau */
function wimpelkette(b: Bausatz, a: V3, c: V3, n = 7, hang = 0.18) {
  const pts = seil(b, a, c, { n, hang });
  const ry = -Math.atan2(c[2] - a[2], c[0] - a[0]);
  for (let i = 1; i < n; i++) {
    const p = pts[i]!;
    b.mit(p[0], p[1], p[2], ry, () => b.teil(giebel(0.11, 0.15, 0.008), WIMPEL[i % 4]!, 0, -0.005, 0, { rz: Math.PI, keinSchatten: true }));
  }
}

/** Grundstück: Sandfläche, ringsum ein Bohlensteg; dazu Strandgut */
function platz(b: Bausatz, rnd?: () => number, flaeche = P.sand) {
  grundplatte(b, { rand: P.treib, flaeche, kante: P.holzDunkel });
  const a = PLATZ / 2 - 0.2;
  for (let i = -9; i <= 9; i++)
    for (const s of [-1, 1]) {
      b.teil(quader(0.016, 0.006, 0.3), P.holzDunkel, i * 0.26 + 0.05, 0.162, s * a, { keinSchatten: true });
      b.teil(quader(0.3, 0.006, 0.016), P.holzDunkel, s * a, 0.162, i * 0.26 + 0.05, { keinSchatten: true });
    }
  if (rnd) strandgut(b, rnd, 6);
}
/** Grasbüschel, Muscheln und Seesterne im Sand (alles flach – darf überall liegen) */
function strandgut(b: Bausatz, rnd: () => number, n: number, weite = 4.0, y = BODEN) {
  for (let i = 0; i < n; i++) {
    const x = (rnd() - 0.5) * weite;
    const z = (rnd() - 0.5) * weite;
    if (i % 3 === 0) for (let k = -1; k <= 1; k++) b.teil(kegel(0.03, 0.17, 4), k ? P.gruen : P.dschungel, x + k * 0.045, y + 0.08, z + (k ? 0 : 0.03), { rz: -k * 0.35, flach: true, keinSchatten: true });
    else if (i % 3 === 1) {
      b.teil(halbkugel(0.05, 8), P.kalk, x, y, z, { sx: 1.35, keinSchatten: true });
      b.teil(halbkugel(0.03, 8), P.steinHell, x + 0.09, y, z + 0.05, { keinSchatten: true });
    } else seestern(b, x, y + 0.012, z, rnd() * 3);
  }
}
function seestern(b: Bausatz, x: number, y: number, z: number, ry = 0, s = 1, farbe = P.rot) {
  for (let k = 0; k < 5; k++) b.mit(x, y, z, ry + (k * TAU) / 5, () => b.teil(kegel(0.022 * s, 0.09 * s, 4), farbe, 0.04 * s, 0, 0, { rz: -H, sz: 0.5, flach: true, keinSchatten: true }));
}
/** Bohlenweg vom Steg zur Tür */
function bohlenweg(b: Bausatz, z0: number, x = 0, breite = 0.7) {
  const z1 = PLATZ / 2 - 0.3;
  const n = Math.max(1, Math.round((z1 - z0) / 0.2));
  for (let i = 0; i < n; i++) b.teil(quader(breite - (i % 2) * 0.06, 0.02, (z1 - z0) / n - 0.03), i % 2 ? P.treib : P.holzHell, x + (i % 2 ? 0.02 : -0.02), BODEN + 0.012, z0 + ((i + 0.5) * (z1 - z0)) / n, { keinSchatten: true });
}

/** Bretterwand mit Fugen; schief = leicht aus dem Lot */
function plankenwand(b: Bausatz, w: number, h: number, d: number, farbe: string, o: { x?: number; z?: number; y0?: number; schief?: number; fuge?: string } = {}) {
  const x = o.x ?? 0;
  const z = o.z ?? 0;
  const y0 = o.y0 ?? BODEN;
  const f = o.fuge ?? P.holzDunkel;
  b.teil(kasten(w, h, d, 0.03), farbe, x, y0 + h / 2, z, { rz: o.schief ?? 0 });
  const nx = Math.round(w / 0.25);
  for (let i = 1; i < nx; i++) for (const s of [-1, 1]) b.teil(quader(0.014, h - 0.08, 0.012), f, x - w / 2 + (i * w) / nx, y0 + h / 2, z + s * (d / 2 + 0.001), { keinSchatten: true, rz: o.schief ?? 0 });
  const nz = Math.round(d / 0.25);
  for (let i = 1; i < nz; i++) for (const s of [-1, 1]) b.teil(quader(0.012, h - 0.08, 0.014), f, x + s * (w / 2 + 0.001), y0 + h / 2, z - d / 2 + (i * d) / nz, { keinSchatten: true });
}

/** Strohdach (First entlang x), struppig, mit gekreuzten Firststangen; heißt 'dach'/'dach2' */
function strohdach(b: Bausatz, w: number, d: number, h: number, y: number, o: { x?: number; z?: number; u?: number; farbe?: string; schief?: number; giebel?: string } = {}) {
  const farbe = o.farbe ?? P.stroh;
  const dunkel = o.farbe ? dunkler(farbe, 0.07) : STROH2;
  const u = o.u ?? 0.26;
  const D = d / 2 + u;
  const L = Math.hypot(D, h);
  const a = Math.atan2(h, D);
  const n = Math.max(3, Math.round(L / 0.3));
  const sch = o.schief ?? 0;
  b.mit(o.x ?? 0, 0, o.z ?? 0, 0, () => {
    for (const s of [-1, 1])
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) * (L / n);
        b.teil(kasten(w + 2 * u - (i % 2) * 0.08, 0.13, L / n + 0.1, 0.04), i % 2 ? farbe : dunkel, (i % 2) * 0.02, y + h - t * Math.sin(a) + 0.04, s * t * Math.cos(a), { rx: s * a, rz: sch, name: i % 2 ? 'dach' : 'dach2' });
      }
    b.teil(zylinder(0.1, 0.1, w + 2 * u + 0.08, 7), dunkel, 0, y + h + 0.07, 0, { rz: H + sch, name: 'dach2' });
    for (const sx of [-1, 1]) for (const q of [-1, 1]) b.teil(quader(0.035, 0.55, 0.035), P.holzDunkel, sx * (w / 2 + u - 0.1), y + h + 0.1 + sx * sch * w * 0.5, q * 0.1, { rx: q * 0.6 });
    if (o.giebel) for (const sx of [-1, 1]) b.teil(giebel(d, h, 0.07), o.giebel, sx * (w / 2 - 0.035), y, 0, { ry: H });
  });
}
/** rundes Strohdach (Kegel in Lagen) */
function strohkegel(b: Bausatz, x: number, y: number, z: number, r: number, h: number, ecken = 10) {
  b.teil(kegel(r, h, ecken), P.stroh, x, y + h / 2, z, { flach: true, name: 'dach' });
  b.teil(kegel(r * 0.66, h * 0.66, ecken), STROH2, x, y + h * 0.67 + 0.03, z, { flach: true, name: 'dach2' });
  b.teil(zylinder(0.05, 0.08, 0.16, 6), P.holzDunkel, x, y + h + 0.04, z);
}

/** Pfähle mit Tauwicklung, Kreuzstreben und Plattform (Oberkante bei y0 + h + 0,09) */
function stelzen(b: Bausatz, w: number, d: number, h: number, x = 0, z = 0, y0 = BODEN) {
  const nx = w > 2.3 ? 3 : 2;
  for (let i = 0; i < nx; i++)
    for (const s of [-1, 1]) {
      const px = x - w / 2 + 0.12 + (i * (w - 0.24)) / (nx - 1);
      b.teil(zylinder(0.055, 0.07, h + 0.06, 6), P.holzDunkel, px, y0 + h / 2, z + s * (d / 2 - 0.12), { rz: ((i + (s + 1) / 2) % 2 ? 1 : -1) * 0.04 });
      b.teil(zylinder(0.07, 0.07, 0.07, 6), P.tau, px, y0 + h * 0.6, z + s * (d / 2 - 0.12));
    }
  for (const s of [-1, 1]) stab(b, P.holz, [x - w / 2 + 0.14, y0 + 0.06, z + s * (d / 2 - 0.12)], [x - w / 2 + 0.12 + (w - 0.24) / (nx - 1), y0 + h - 0.04, z + s * (d / 2 - 0.12)], 0.04);
  stab(b, P.holz, [x + w / 2 - 0.12, y0 + 0.06, z - d / 2 + 0.14], [x + w / 2 - 0.12, y0 + h - 0.04, z + d / 2 - 0.14], 0.04);
  b.teil(kasten(w + 0.32, 0.09, d + 0.32, 0.02), P.holz, x, y0 + h + 0.045, z);
  const n = Math.round((w + 0.3) / 0.22);
  for (let i = 1; i < n; i++) b.teil(quader(0.014, 0.092, 0.014), P.holzDunkel, x - (w + 0.32) / 2 + (i * (w + 0.32)) / n, y0 + h + 0.045, z + (d + 0.32) / 2 + 0.001, { keinSchatten: true });
}
/** Holztreppe von der Höhe h (bei z0) nach vorn hinunter */
function treppe(b: Bausatz, x: number, z0: number, h: number, breite = 0.6, y0 = BODEN) {
  const n = Math.max(2, Math.ceil(h / 0.16));
  const lang = n * 0.17;
  for (let i = 0; i < n; i++) b.teil(quader(breite, 0.04, 0.17), i % 2 ? P.holzHell : P.treib, x, y0 + h - ((i + 0.6) * h) / n, z0 + (i + 0.5) * 0.17);
  for (const s of [-1, 1]) stab(b, P.holzDunkel, [x + s * (breite / 2 + 0.02), y0 + h - 0.04, z0], [x + s * (breite / 2 + 0.02), y0 + 0.02, z0 + lang], 0.045, { hoch: 0.09 });
}
/** Fenster mit schiefen Klappläden */
function fensterLaden(b: Bausatz, x: number, y: number, z: number, ry: number, farbe: string, w = 0.3, h = 0.38) {
  fenster(b, x, y, z, ry, { w, h, rahmen: P.holzDunkel, kreuz: true, bank: true });
  b.mit(x, y, z, ry, () => {
    for (const s of [-1, 1]) {
      b.teil(kasten(w * 0.5, h + 0.07, 0.03, 0.01), farbe, s * (w * 0.78 + 0.05), s > 0 ? -0.02 : 0, 0.035, { rz: s > 0 ? 0.09 : -0.03 });
      for (const yy of [-0.1, 0.1]) b.teil(quader(w * 0.42, 0.018, 0.008), P.holzDunkel, s * (w * 0.78 + 0.05), yy, 0.052, { rz: s > 0 ? 0.09 : -0.03, keinSchatten: true });
    }
  });
}
function bullauge(b: Bausatz, x: number, y: number, z: number, ry: number, w = 0.26) {
  fenster(b, x, y, z, ry, { w, rund: true, rahmen: P.gold });
}

/** Schiffslaterne an einer kurzen Kette – pendelt, leuchtet nachts */
function laterne(b: Bausatz, x: number, y: number, z: number, o: { kette?: number; licht?: number; s?: number } = {}) {
  const k = o.kette ?? 0.1;
  const s = o.s ?? 1;
  pendelnd(
    b,
    x,
    y,
    z,
    (u) => {
      u.teil(zylinder(0.006, 0.006, k, 4), P.eisen, 0, -k / 2, 0);
      u.teil(kegel(0.07 * s, 0.05 * s, 6), P.eisen, 0, -k - 0.02 * s, 0);
      u.teil(kasten(0.08 * s, 0.12 * s, 0.08 * s, 0.02), P.lampe, 0, -k - 0.1 * s, 0, { leuchten: '#ffb347' });
      u.teil(kasten(0.11 * s, 0.025 * s, 0.11 * s, 0.01), P.eisen, 0, -k - 0.17 * s, 0);
    },
    { winkel: 0.16, tempo: 1.1 },
  );
  b.licht(x, y - k - 0.1 * s, z, o.licht ?? 1.6);
}
/** Fackel im Sand (Bambus mit Tau) */
function fackel(b: Bausatz, x: number, y: number, z: number, h = 1.1) {
  b.teil(zylinder(0.028, 0.038, h, 6), P.holzDunkel, x, y + h / 2, z);
  b.teil(zylinder(0.045, 0.045, 0.06, 6), P.tau, x, y + h * 0.8, z);
  b.teil(zylinder(0.075, 0.04, 0.1, 7), P.eisen, x, y + h + 0.03, z);
  flamme(b, x, y + h + 0.07, z);
}

/** Totenkopf mit gekreuzten Knochen – schlicht, von beiden Seiten zu sehen (Mitte bei x/y/z, Fläche in x/y) */
function totenkopf(u: Bausatz, x: number, y: number, z: number, s = 1, hell = P.kalk, dunkel = P.pech) {
  u.teil(kugel(0.06 * s, 8, 6), hell, x, y + 0.025 * s, z, { sz: 0.3 });
  u.teil(kasten(0.065 * s, 0.045 * s, 0.022 * s, 0.006), hell, x, y - 0.03 * s, z);
  for (const q of [-1, 1]) {
    u.teil(quader(0.21 * s, 0.024 * s, 0.02 * s), hell, x, y - 0.035 * s, z, { rz: q * 0.6 });
    u.teil(quader(0.024 * s, 0.024 * s, 0.045 * s), dunkel, x + q * 0.024 * s, y + 0.03 * s, z);
  }
}
/** Mast mit wehender Flagge (kopf = Totenkopf) */
function flagge(b: Bausatz, x: number, y: number, z: number, o: { h?: number; w?: number; farbe?: string; kopf?: boolean; ry?: number } = {}) {
  const h = o.h ?? 1.2;
  const w = o.w ?? 0.55;
  const fh = w * 0.62;
  const farbe = o.farbe ?? P.pech;
  b.teil(zylinder(0.018, 0.028, h, 6), P.holzDunkel, x, y + h / 2, z);
  b.teil(kugel(0.04, 6, 5), P.gold, x, y + h + 0.02, z, { metall: true });
  wehend(
    b,
    x,
    y + h - fh / 2 - 0.04,
    z,
    (u) => {
      u.teil(kasten(w, fh, 0.014, 0.004), farbe, w / 2 + 0.02, 0, 0);
      for (const q of [-1, 1]) u.teil(kasten(w * 0.2, fh * 0.34, 0.014, 0.004), farbe, w + 0.07, q * fh * 0.3, 0);
      if (o.kopf !== false) totenkopf(u, w / 2 + 0.02, 0, 0, w / 0.5, P.kalk, farbe);
    },
    { achse: 'y', staerke: 0.3, tempo: 2.0, ry: o.ry },
  );
}
/** Wirtshausschild: Ausleger aus der Wand (nach +z), das Brett pendelt und ist von vorn zu lesen */
function aushang(b: Bausatz, text: string, x: number, y: number, z: number, o: { w?: number; h?: number; grund?: string; ausleger?: number } = {}) {
  const w = o.w ?? 0.8;
  const h = o.h ?? 0.26;
  const l = o.ausleger ?? 0.4;
  b.teil(quader(0.05, 0.05, l + 0.08), P.holzDunkel, x, y, z + l / 2);
  stab(b, P.eisen, [x, y + 0.3, z], [x, y + 0.02, z + l * 0.8], 0.018);
  pendelnd(
    b,
    x,
    y - 0.03,
    z + l,
    (u) => {
      for (const s of [-1, 1]) u.teil(zylinder(0.006, 0.006, 0.1, 4), P.eisen, s * w * 0.36, -0.05, 0);
      schild(u, text, 0, -0.1 - h / 2, 0, 0, w, h, { grund: o.grund ?? P.holzHell, schrift: '#3a2414', rahmen: P.holzDunkel });
      schild(u, text, 0, -0.1 - h / 2, -0.012, Math.PI, w, h, { grund: o.grund ?? P.holzHell, schrift: '#3a2414', rahmen: P.holzDunkel });
    },
    { achse: 'x', winkel: 0.12, tempo: 1.3 },
  );
}
const brett = (b: Bausatz, text: string, x: number, y: number, z: number, ry: number, w: number, h: number, grund = P.holzHell) => schild(b, text, x, y, z, ry, w, h, { grund, schrift: '#3a2414', rahmen: P.holzDunkel });

/** Fischernetz zwischen zwei Punkten (hängt als Tuch nach unten), mit roten Schwimmern */
function netz(b: Bausatz, a: V3, c: V3, tief = 0.5, o: { vor?: number } = {}) {
  const oben = seil(b, a, c, { n: 6, hang: 0.08, dick: 0.018 });
  const vor = o.vor ?? 0.12;
  const dx = c[0] - a[0];
  const dz = c[2] - a[2];
  const l = Math.hypot(dx, dz) || 1;
  const nx = (-dz / l) * vor;
  const nz = (dx / l) * vor;
  const unten = oben.map((p, i) => [p[0] + nx, p[1] - tief + Math.sin(i * 2.1) * 0.05, p[2] + nz] as V3);
  for (let i = 0; i < oben.length; i++) stab(b, P.tau, oben[i]!, unten[i]!, 0.01, { keinSchatten: true });
  for (let i = 0; i + 1 < oben.length; i++) {
    stab(b, P.tau, oben[i]!, unten[i + 1]!, 0.01, { keinSchatten: true });
    stab(b, P.tau, oben[i + 1]!, unten[i]!, 0.01, { keinSchatten: true });
    stab(b, P.tau, unten[i]!, unten[i + 1]!, 0.012, { keinSchatten: true });
    if (i % 2 === 0) b.teil(kugel(0.035, 6, 5), P.rot, oben[i]![0], oben[i]![1], oben[i]![2]);
  }
}
/** Taurolle */
function taurolle(b: Bausatz, x: number, y: number, z: number, s = 1) {
  for (let i = 0; i < 3; i++) b.teil(torus(0.11 * s, 0.03 * s), P.tau, x, y + 0.03 * s + i * 0.05 * s, z, { rx: H });
}
/** Anker, im Sand steckend und angelehnt (neig = Winkel aus dem Lot) */
function anker(b: Bausatz, x: number, y: number, z: number, o: { s?: number; ry?: number; neig?: number; farbe?: string } = {}) {
  const a = o.neig ?? 0.3;
  const f = o.farbe ?? P.eisen;
  const d: [number, number] = [Math.sin(a), Math.cos(a)];
  const p: [number, number] = [Math.cos(a), -Math.sin(a)];
  b.mit(
    x,
    y,
    z,
    o.ry ?? 0,
    () => {
      const B: V3 = [0, 0.06, 0];
      const T: V3 = [d[0] * 0.62, 0.06 + d[1] * 0.62, 0];
      stab(b, f, B, T, 0.045, { metall: true });
      stab(b, f, [T[0] - d[0] * 0.1, T[1] - d[1] * 0.1, -0.15], [T[0] - d[0] * 0.1, T[1] - d[1] * 0.1, 0.15], 0.035, { metall: true });
      b.teil(torus(0.055, 0.016), f, T[0] + d[0] * 0.06, T[1] + d[1] * 0.06, 0, { metall: true });
      for (const q of [-1, 1]) {
        const E: V3 = [B[0] + p[0] * q * 0.22 + d[0] * 0.16, B[1] + p[1] * q * 0.22 + d[1] * 0.16, 0];
        stab(b, f, B, E, 0.04, { metall: true });
        b.teil(pyramide(0.09, 0.1), f, E[0], E[1] + 0.02, 0, { metall: true, flach: true });
      }
    },
    o.s ?? 1,
  );
}
/** Schatztruhe (offen = Gold quillt heraus) */
function truhe(b: Bausatz, x: number, y: number, z: number, ry = 0, o: { s?: number; offen?: boolean } = {}) {
  b.mit(
    x,
    y,
    z,
    ry,
    () => {
      b.teil(kasten(0.42, 0.22, 0.28, 0.02), P.holz, 0, 0.11, 0);
      for (const s of [-1, 1]) b.teil(quader(0.045, 0.228, 0.29), P.eisen, s * 0.13, 0.112, 0);
      b.teil(kasten(0.07, 0.08, 0.02, 0.01), P.gold, 0, 0.17, 0.145, { metall: true });
      if (o.offen) {
        b.teil(kasten(0.42, 0.1, 0.28, 0.045), P.holzDunkel, 0, 0.35, -0.17, { rx: -1.05 });
        b.teil(halbkugel(0.15, 10), P.gold, 0, 0.19, 0, { sx: 1.25, sz: 0.85, sy: 0.7, metall: true });
        for (const [mx, mz] of [[-0.1, 0.05], [0.08, -0.04], [0.02, 0.08], [0.13, 0.06]] as const) b.teil(zylinder(0.035, 0.035, 0.012, 8), P.gold, mx, 0.295 - Math.abs(mx) * 0.3, mz, { metall: true, rz: mx * 3 });
        b.teil(kugel(0.03, 6, 5), P.rot, -0.03, 0.3, -0.03, { glanz: true });
        b.teil(kugel(0.025, 6, 5), P.tuerkis, 0.07, 0.29, 0.02, { glanz: true });
      } else {
        b.teil(kasten(0.42, 0.13, 0.28, 0.06), P.holzDunkel, 0, 0.27, 0);
        for (const s of [-1, 1]) b.teil(kasten(0.045, 0.135, 0.29, 0.06), P.eisen, s * 0.13, 0.27, 0);
      }
    },
    o.s ?? 1,
  );
}
/** Münzstapel und Goldbarren */
function muenzen(b: Bausatz, x: number, y: number, z: number, n = 3) {
  for (let i = 0; i < n; i++) for (let k = 0; k < 2 + ((i * 7) % 3); k++) b.teil(zylinder(0.04, 0.04, 0.014, 8), P.gold, x + (i % 2) * 0.1 - 0.05, y + 0.008 + k * 0.015, z + Math.floor(i / 2) * 0.1, { metall: true });
}
/** Kanone auf Holzlafette, Rohr nach +x */
function kanone(b: Bausatz, x: number, y: number, z: number, ry = 0, s = 1) {
  b.mit(
    x,
    y,
    z,
    ry,
    () => {
      b.teil(kasten(0.4, 0.1, 0.24, 0.02), P.holz, -0.04, 0.13, 0);
      b.teil(kasten(0.2, 0.08, 0.24, 0.02), P.holz, -0.14, 0.21, 0);
      for (const sx of [-0.17, 0.1]) for (const sz of [-1, 1]) b.teil(zylinder(0.065, 0.065, 0.04, 8), P.holzDunkel, sx, 0.065, sz * 0.14, { rx: H });
      b.teil(zylinder(0.05, 0.075, 0.56, 10), P.eisen, 0.08, 0.27, 0, { rz: -H + 0.14, metall: true });
      b.teil(torus(0.055, 0.016), P.eisen, 0.35, 0.308, 0, { ry: H, metall: true });
      b.teil(kugel(0.07, 8, 6), P.eisen, -0.2, 0.23, 0, { metall: true });
      for (const [kx, kz, ky] of [[0.05, 0.28, 0], [0.16, 0.28, 0], [0.105, 0.36, 0], [0.105, 0.3, 0.085]] as const) b.teil(kugel(0.055, 8, 6), P.eisen, kx, 0.055 + ky, kz, { metall: true });
    },
    s,
  );
}
/** Steuerrad (Fläche in x/y) */
function steuerrad(b: Bausatz, x: number, y: number, z: number, r = 0.24, farbe = P.holz) {
  b.teil(torus(r, r * 0.11), farbe, x, y, z);
  b.teil(zylinder(r * 0.22, r * 0.22, 0.05, 8), P.gold, x, y, z, { rx: H, metall: true });
  for (let i = 0; i < 4; i++) b.teil(quader(r * 2.7, r * 0.1, 0.025), farbe, x, y, z, { rz: (i * Math.PI) / 4 });
}
/** Bug- oder Heckspitze eines Rumpfs: Dreieck in der Waagrechten, Spitze nach +x (richtung 1) oder −x */
function bug(b: Bausatz, x: number, y: number, z: number, breite: number, lang: number, hoch: number, farbe: string, richtung = 1, name?: string) {
  b.mit(x, y, z, richtung * H, () => b.teil(giebel(breite, lang, hoch), farbe, 0, 0, 0, { rx: H, name }));
}
/** Ruderboot (Bug nach +x), Kiel bei y */
function boot(b: Bausatz, x: number, y: number, z: number, ry = 0, o: { s?: number; farbe?: string; ruder?: boolean } = {}) {
  const f = o.farbe ?? P.blau;
  b.mit(
    x,
    y,
    z,
    ry,
    () => {
      b.teil(kasten(0.8, 0.2, 0.42, 0.07), f, -0.1, 0.1, 0);
      bug(b, 0.3, 0.1, 0, 0.42, 0.34, 0.2, f);
      b.teil(kasten(0.84, 0.04, 0.46, 0.015), P.kalk, -0.1, 0.2, 0);
      bug(b, 0.32, 0.2, 0, 0.46, 0.36, 0.04, P.kalk);
      b.teil(kasten(0.7, 0.03, 0.34, 0.01), P.holzDunkel, -0.1, 0.212, 0);
      for (const sx of [-0.28, 0.08]) b.teil(quader(0.1, 0.03, 0.4), P.holzHell, sx, 0.215, 0);
      if (o.ruder !== false) for (const q of [-1, 1]) {
        stab(b, P.holzHell, [-0.05, 0.25, q * 0.2], [-0.4, 0.2, q * 0.55], 0.022);
        b.teil(quader(0.14, 0.012, 0.06), P.holzHell, -0.45, 0.19, q * 0.6, { ry: q * 0.9 });
      }
    },
    o.s ?? 1,
  );
}
/** Palme: gebogener Stamm, hängende Wedel, Kokosnüsse */
function palme(b: Bausatz, x: number, z: number, s = 1, rnd: () => number = Math.random, y0 = 0, o: { nuesse?: boolean; hoch?: number } = {}) {
  const neig = 0.1 + rnd() * 0.3;
  const n = o.hoch ?? 6;
  b.mit(
    x,
    y0,
    z,
    rnd() * TAU,
    () => {
      let px = 0;
      let py = 0;
      let a = neig * 1.7;
      for (let i = 0; i < n; i++) {
        const nx = px + Math.sin(a) * 0.3;
        const ny = py + Math.cos(a) * 0.3;
        b.teil(zylinder(0.048 - i * 0.003, 0.064 - i * 0.003, 0.34, 6), i % 2 ? P.treib : P.holzHell, (px + nx) / 2, (py + ny) / 2, 0, { rz: -a });
        px = nx;
        py = ny;
        a *= 0.7;
      }
      const nw = 8;
      for (let i = 0; i < nw; i++)
        b.mit(px, py, 0, (i / nw) * TAU + rnd() * 0.4, () => {
          const g = i % 3 === 0 ? P.dschungel : P.gruen;
          const heb = 0.15 + (i % 2) * 0.3;
          b.teil(quader(0.44, 0.02, 0.15), g, 0.2 * Math.cos(heb), 0.03 + 0.2 * Math.sin(heb), 0, { rz: heb });
          b.teil(quader(0.4, 0.018, 0.12), g, 0.4 * Math.cos(heb) + 0.17, 0.03 + 0.4 * Math.sin(heb) - 0.1, 0, { rz: -0.55 });
          b.teil(kegel(0.05, 0.22, 3), g, 0.4 * Math.cos(heb) + 0.38, 0.4 * Math.sin(heb) - 0.3, 0, { rz: -H - 0.9, flach: true });
        });
      b.teil(kugel(0.07, 6, 5), P.holzDunkel, px, py, 0);
      if (o.nuesse !== false) for (let i = 0; i < 3; i++) b.teil(kugel(0.045, 6, 5), P.holzDunkel, px + Math.cos(i * 2.1) * 0.08, py - 0.07, Math.sin(i * 2.1) * 0.08);
    },
    s,
  );
}
/** Tropenbusch mit Blüten */
function tropenbusch(b: Bausatz, x: number, y: number, z: number, s = 1, bluete: string | null = P.rot) {
  b.mit(
    x,
    y,
    z,
    x * 3 + z,
    () => {
      for (let i = 0; i < 6; i++) b.teil(kegel(0.07, 0.42, 4), i % 2 ? P.gruen : P.dschungel, Math.cos(i * 1.05) * 0.1, 0.17, Math.sin(i * 1.05) * 0.1, { rz: -Math.cos(i * 1.05) * 0.6, rx: Math.sin(i * 1.05) * 0.6, flach: true, sz: 0.5 });
      b.teil(ikosaeder(0.13, 0), P.dschungel, 0, 0.1, 0, { flach: true });
      if (bluete) for (let i = 0; i < 3; i++) b.teil(kugel(0.035, 6, 4), bluete, Math.cos(i * 2.3) * 0.13, 0.26 + (i % 2) * 0.06, Math.sin(i * 2.3) * 0.13);
    },
    s,
  );
}
/** Kübel aus einem halben Fass mit kleiner Palme */
function palmkuebel(b: Bausatz, x: number, y: number, z: number, rnd: () => number, s = 1) {
  b.mit(
    x,
    y,
    z,
    0,
    () => {
      b.teil(zylinder(0.16, 0.13, 0.2, 9), P.holz, 0, 0.1, 0);
      b.teil(zylinder(0.165, 0.165, 0.03, 9), P.eisen, 0, 0.15, 0);
      palme(b, 0, 0, 0.42, rnd, 0.18, { nuesse: false, hoch: 4 });
    },
    s,
  );
}
/** Möwe, die um einen Punkt kreist */
function moewe(b: Bausatz, x: number, y: number, z: number, r: number, tempo = 0.7) {
  kreisend(
    b,
    x,
    y,
    z,
    r,
    (u) => {
      u.teil(kugel(0.045, 6, 5), P.kalk, 0, 0, 0, { sx: 1.9 });
      for (const q of [-1, 1]) {
        u.teil(quader(0.07, 0.008, 0.16), P.kalk, 0, 0.03, q * 0.09, { rx: -q * 0.4 });
        u.teil(quader(0.05, 0.008, 0.12), P.steinHell, -0.01, 0.045, q * 0.21, { rx: q * 0.25 });
      }
      u.teil(kegel(0.014, 0.05, 4), P.gold, 0.11, 0, 0, { rz: -H });
    },
    { tempo, hub: 0.15, neigung: 0 },
  );
}
/** Möwe, die irgendwo sitzt (Blick nach +x) */
function sitzmoewe(b: Bausatz, x: number, y: number, z: number, ry = 0) {
  b.mit(x, y, z, ry, () => {
    b.teil(kugel(0.05, 6, 5), P.kalk, 0, 0.07, 0, { sx: 1.5 });
    b.teil(kugel(0.032, 6, 5), P.kalk, 0.06, 0.13, 0);
    b.teil(kegel(0.012, 0.045, 4), P.gold, 0.105, 0.125, 0, { rz: -H });
    b.teil(quader(0.09, 0.03, 0.02), P.steinHell, -0.05, 0.08, 0, { rz: 0.3 });
  });
}
/** Papagei auf einer Stange – wippt und dreht den Kopf (Blick nach +x) */
function papagei(b: Bausatz, x: number, y: number, z: number, ry = 0, farbe = P.rot, fluegel = P.blau) {
  b.lebendig(
    x,
    y,
    z,
    (u) => {
      u.teil(kugel(0.05, 6, 5), farbe, 0, 0.09, 0, { sy: 1.5 });
      u.teil(kugel(0.04, 6, 5), farbe, 0.02, 0.2, 0);
      u.teil(kegel(0.018, 0.05, 4), P.gold, 0.065, 0.19, 0, { rz: -H - 0.5 });
      for (const q of [-1, 1]) u.teil(kasten(0.05, 0.11, 0.02, 0.008), fluegel, -0.01, 0.09, q * 0.048, { rz: 0.2 });
      u.teil(quader(0.03, 0.16, 0.03), fluegel, -0.05, -0.03, 0, { rz: -0.35 });
    },
    (obj, t) => {
      obj.rotation.z = Math.sin(t * 2.3) * 0.12;
      obj.rotation.y = Math.sin(t * 0.7) * 0.5;
    },
    ry,
  );
}
/** Krabbe, die auf einer Strecke hin und her läuft */
function krabbe(b: Bausatz, x: number, y: number, z: number, lang: number, ry = 0, last?: string) {
  pendler(
    b,
    x,
    y,
    z,
    lang,
    (u) => {
      u.teil(kugel(0.055, 7, 5), P.rot, 0, 0.05, 0, { sy: 0.55, sz: 1.3 });
      for (const q of [-1, 1]) {
        u.teil(kugel(0.025, 5, 4), P.rot, 0.05, 0.07, q * 0.085);
        for (const k of [-1, 0, 1]) u.teil(quader(0.012, 0.05, 0.012), P.rot, k * 0.03, 0.02, q * 0.07, { rx: q * 0.6 });
      }
      if (last) u.teil(zylinder(0.04, 0.04, 0.014, 8), last, 0, 0.09, 0, { metall: true });
    },
    { tempo: 0.3, ry, huepfen: 0.01 },
  );
}
/** Ofenrohr aus Blech, leicht schief; gibt den Rauchpunkt zurück */
function ofenrohr(b: Bausatz, x: number, y: number, z: number, h = 0.75) {
  b.teil(zylinder(0.07, 0.085, h, 7), P.eisen, x, y + h / 2, z, { rz: 0.07 });
  b.teil(zylinder(0.09, 0.09, 0.04, 7), P.eisen, x - 0.02, y + h * 0.55, z, { rz: 0.07 });
  b.teil(kegel(0.14, 0.1, 7), P.eisen, x - 0.035, y + h + 0.06, z);
  return V(x - 0.035, y + h + 0.16, z);
}
/** gemauerter Schlot */
function schlot(b: Bausatz, x: number, y: number, z: number, h = 1.2) {
  b.teil(kasten(0.36, h, 0.36, 0.04), P.steinHell, x, y + h / 2, z);
  for (let yy = 0.2; yy < h - 0.1; yy += 0.28) b.teil(kasten(0.375, 0.02, 0.375, 0.005), P.stein, x, y + yy, z, { keinSchatten: true });
  b.teil(kasten(0.44, 0.08, 0.44, 0.02), P.stein, x, y + h, z);
  return V(x, y + h + 0.12, z);
}
/** Sack */
function sack(b: Bausatz, x: number, y: number, z: number, s = 1, farbe = P.segel) {
  b.teil(kugel(0.15 * s, 8, 6), farbe, x, y + 0.12 * s, z, { sy: 0.85 });
  b.teil(kegel(0.05 * s, 0.09 * s, 6), farbe, x, y + 0.27 * s, z, { rz: Math.PI });
  b.teil(torus(0.035 * s, 0.01 * s), P.tau, x, y + 0.235 * s, z, { rx: H });
}
/** Flasche (grünes Glas, Korken) */
function flasche(b: Bausatz, x: number, y: number, z: number, s = 1, farbe = P.dschungel, o: { rz?: number } = {}) {
  b.teil(zylinder(0.04 * s, 0.045 * s, 0.14 * s, 6), farbe, x, y + 0.07 * s, z, { glanz: true, rz: o.rz });
  b.teil(zylinder(0.016 * s, 0.03 * s, 0.07 * s, 6), farbe, x - Math.sin(o.rz ?? 0) * 0.1 * s, y + 0.07 * s + Math.cos(o.rz ?? 0) * 0.1 * s, z, { glanz: true, rz: o.rz });
  b.teil(zylinder(0.014 * s, 0.014 * s, 0.03 * s, 5), P.tau, x - Math.sin(o.rz ?? 0) * 0.145 * s, y + 0.07 * s + Math.cos(o.rz ?? 0) * 0.145 * s, z, { rz: o.rz });
}
/** Fisch (Kopf nach +x) */
function fisch(u: Bausatz, x: number, y: number, z: number, o: { s?: number; farbe?: string; rz?: number; ry?: number } = {}) {
  const s = o.s ?? 1;
  u.mit(x, y, z, o.ry ?? 0, () => {
    const c = Math.cos(o.rz ?? 0);
    const si = Math.sin(o.rz ?? 0);
    u.teil(kugel(0.04 * s, 6, 5), o.farbe ?? P.steinHell, 0, 0, 0, { sx: 2.5, sz: 0.6, rz: o.rz, glanz: true });
    u.teil(kegel(0.04 * s, 0.07 * s, 3), o.farbe ?? P.steinHell, -0.12 * s * c, -0.12 * s * si, 0, { rz: -H + (o.rz ?? 0), sz: 0.3, glanz: true, flach: true });
  });
}

interface HuetteOpt {
  w: number;
  d: number;
  h?: number;
  x?: number;
  z?: number;
  /** Höhe der Pfähle (0 = Feldstein-Sockel) */
  stelz?: number;
  wand?: string;
  fuge?: string;
  dachH?: number;
  dach?: string;
  schief?: number;
  tuerX?: number | false;
  tuer?: string;
  fensterX?: number[];
  laden?: string;
  rohrX?: number;
  ohneDach?: boolean;
}
/** Bretterhütte auf Pfählen (oder Feldsteinen) mit Strohdach, Klappläden, Treppe und Ofenrohr */
function huette(b: Bausatz, o: HuetteOpt) {
  const h = o.h ?? 1.15;
  const st = o.stelz ?? 0.5;
  const x = o.x ?? 0;
  const z = o.z ?? 0;
  const wf = o.wand ?? P.holz;
  const laden = o.laden ?? P.tuerkis;
  const y1 = BODEN + (st ? st + 0.09 : 0.14);
  if (st) stelzen(b, o.w, o.d, st, x, z);
  else {
    b.teil(kasten(o.w + 0.16, 0.16, o.d + 0.16, 0.04), P.stein, x, BODEN + 0.07, z);
    for (let i = 0; i < 5; i++) b.teil(kasten(0.3, 0.1, 0.1, 0.03), P.steinHell, x - o.w / 2 + 0.3 + i * ((o.w - 0.6) / 4), BODEN + 0.08, z + o.d / 2 + 0.06);
  }
  plankenwand(b, o.w, h, o.d, wf, { x, z, y0: y1, schief: o.schief, fuge: o.fuge });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(quader(0.09, h + 0.04, 0.09), P.holzDunkel, x + sx * (o.w / 2), y1 + h / 2, z + sz * (o.d / 2), { rz: o.schief ?? 0 });
  b.teil(kasten(o.w + 0.12, 0.08, o.d + 0.12, 0.02), P.holzDunkel, x, y1 + h, z, { rz: o.schief ?? 0 });
  const vorn = z + o.d / 2;
  if (o.tuerX !== false) {
    const tx = x + (o.tuerX ?? 0);
    tuer(b, tx, vorn, 0, o.tuer ?? P.holzDunkel, { w: 0.46, h: 0.82, rahmen: P.holzHell, beschlag: P.eisen, y0: y1, stufen: st ? 0 : 1, stufe: P.treib });
    if (st) treppe(b, tx, vorn + 0.16, st + 0.09, 0.6);
  }
  for (const fx of o.fensterX ?? []) fensterLaden(b, x + fx, y1 + h * 0.56, vorn, 0, laden);
  for (const s of [-1, 1]) fensterLaden(b, x + s * (o.w / 2), y1 + h * 0.56, z, s * H, laden);
  fenster(b, x, y1 + h * 0.56, z - o.d / 2, Math.PI, { w: 0.3, h: 0.38, rahmen: P.holzDunkel, kreuz: true });
  const dachH = o.dachH ?? Math.min(1.25, o.d * 0.6);
  if (!o.ohneDach) strohdach(b, o.w, o.d, dachH, y1 + h + 0.04, { x, z, farbe: o.dach, schief: o.schief, giebel: wf });
  const rohr = ofenrohr(b, x + (o.rohrX ?? o.w * 0.28), y1 + h + (o.ohneDach ? 0 : dachH * 0.4), z - o.d * 0.22);
  return { hoehe: y1 + h + dachH + 0.3, schlot: rohr, y1, oben: y1 + h, vorn, dachH };
}

// ---- Gebäude --------------------------------------------------------------------------------------------

/** Rathaus = Haus des Gouverneurs/Kapitäns: weiß gekalktes Herrenhaus mit Veranda, Heckgalerie-Fenstern und Ausguck */
const rathaus: Bauer = (b, _g, rnd) => {
  platz(b, rnd);
  bohlenweg(b, 1.72, 0, 1.0);
  const mz = -0.6;
  const y0 = BODEN + 0.3;
  // Steinsockel, Veranda und Freitreppe
  b.teil(kasten(3.75, 0.3, 2.3, 0.04), P.steinHell, 0, BODEN + 0.15, mz);
  b.teil(kasten(3.75, 0.3, 0.95, 0.04), P.steinHell, 0, BODEN + 0.15, 0.85);
  for (let i = 0; i < 7; i++) b.teil(kasten(0.42, 0.11, 0.05, 0.02), P.stein, -1.5 + i * 0.5, BODEN + 0.1 + (i % 2) * 0.1, 1.33);
  b.teil(kasten(1.3, 0.2, 0.22, 0.03), P.stein, 0, BODEN + 0.1, 1.42);
  b.teil(kasten(1.55, 0.1, 0.22, 0.03), P.stein, 0, BODEN + 0.05, 1.62);
  for (let i = -8; i <= 8; i++) b.teil(quader(0.014, 0.006, 0.86), P.holzDunkel, i * 0.22, y0 + 0.004, 0.85, { keinSchatten: true });
  // zwei Geschosse, gekalkt
  plankenwand(b, 3.4, 1.25, 2.0, P.kalk, { z: mz, y0, fuge: P.steinHell });
  b.teil(kasten(3.5, 0.1, 2.1, 0.02), P.holzDunkel, 0, y0 + 1.29, mz);
  plankenwand(b, 3.4, 1.1, 2.0, P.kalk, { z: mz, y0: y0 + 1.33, fuge: P.steinHell });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(quader(0.1, 2.43, 0.1), P.holzDunkel, sx * 1.7, y0 + 1.215, mz + sz * 1.0);
  // Balkon auf weißen Säulen, Geländer
  b.teil(kasten(3.7, 0.08, 0.95, 0.02), P.holz, 0, y0 + 1.3, 0.85);
  for (const px of [-1.75, -0.65, 0.65, 1.75]) {
    b.teil(zylinder(0.05, 0.065, 1.28, 8), P.kalk, px, y0 + 0.64, 1.22);
    b.teil(kasten(0.16, 0.06, 0.16, 0.02), P.kalk, px, y0 + 1.24, 1.22);
    b.teil(zylinder(0.045, 0.05, 1.1, 8), P.kalk, px, y0 + 1.89, 1.22);
  }
  b.teil(quader(3.7, 0.045, 0.05), P.holzDunkel, 0, y0 + 1.72, 1.3);
  for (let i = -9; i <= 9; i++) b.teil(quader(0.03, 0.36, 0.03), P.kalk, i * 0.2, y0 + 1.53, 1.3);
  for (const s of [-1, 1]) {
    b.teil(quader(0.045, 0.045, 0.9), P.holzDunkel, s * 1.83, y0 + 1.72, 0.85);
    for (let i = 0; i < 4; i++) b.teil(quader(0.03, 0.36, 0.03), P.kalk, s * 1.83, y0 + 1.53, 0.5 + i * 0.22);
  }
  // Tür und Fenster: unten Klappläden, oben die Heckgalerie eines Schiffs mit Goldleisten
  tuer(b, 0, 0.4, 0, P.holzDunkel, { w: 0.56, h: 0.96, rahmen: P.tuerkis, bogen: true, beschlag: P.gold, y0, stufen: 0 });
  for (const s of [-1, 1]) {
    fensterLaden(b, s * 1.1, y0 + 0.68, 0.4, 0, P.tuerkis, 0.36, 0.52);
    fensterLaden(b, s * 1.7, y0 + 0.68, mz, s * H, P.tuerkis, 0.34, 0.5);
    fensterLaden(b, s * 1.7, y0 + 1.9, mz, s * H, P.tuerkis, 0.3, 0.44);
  }
  for (let i = -2; i <= 2; i++) fenster(b, i * 0.65, y0 + 1.9, 0.4, 0, { w: 0.3, h: 0.48, rahmen: P.holzDunkel, bogen: true, kreuz: true });
  for (const yy of [1.56, 2.36]) b.teil(quader(3.2, 0.05, 0.03), P.gold, 0, y0 + yy, 0.412, { metall: true });
  for (let i = -1; i <= 1; i++) for (const yy of [0.68, 1.9]) fenster(b, i * 1.05, y0 + yy, mz - 1.0, Math.PI, { w: 0.32, h: 0.46, rahmen: P.holzDunkel, kreuz: true });
  brett(b, 'GOUVERNEUR', 0, y0 + 1.53, 1.34, 0, 1.5, 0.22);
  // Strohdach über Haus und Balkon, Ausguck mit Totenkopf-Flagge
  strohdach(b, 3.5, 2.95, 1.3, BODEN + 2.75, { z: -0.12, u: 0.28, giebel: P.kalk });
  b.mit(-1.78, BODEN + 3.25, -0.12, -H, () => steuerrad(b, 0, 0, 0, 0.3));
  b.teil(kasten(0.85, 1.05, 0.85, 0.03), P.kalk, -0.95, BODEN + 4.05, -0.12);
  b.teil(kasten(0.98, 0.07, 0.98, 0.02), P.holzDunkel, -0.95, BODEN + 4.58, -0.12);
  for (let k = 0; k < 4; k++) b.mit(-0.95, 0, -0.12, k * H, () => bullauge(b, 0, BODEN + 4.2, 0.43, 0, 0.26));
  b.teil(pyramide(1.25, 0.8), P.stroh, -0.95, BODEN + 5.0, -0.12, { name: 'dach', flach: true });
  flagge(b, -0.95, BODEN + 5.35, -0.12, { h: 1.05, w: 0.6 });
  const rauch = schlot(b, 1.15, BODEN + 3.0, -0.95, 1.55);
  // Schiffsglocke, Laternen, Papagei auf dem Geländer
  b.teil(quader(0.04, 0.04, 0.2), P.eisen, 1.75, y0 + 1.1, 1.36);
  pendelnd(b, 1.75, y0 + 1.08, 1.45, (u) => {
    u.teil(zylinder(0.03, 0.075, 0.11, 8), P.gold, 0, -0.07, 0, { metall: true });
    u.teil(kugel(0.02, 5, 4), P.gold, 0, -0.14, 0, { metall: true });
  }, { winkel: 0.3, tempo: 2.2 });
  for (const s of [-1, 1]) laterne(b, s * 1.2, y0 + 1.26, 1.26);
  papagei(b, 1.2, y0 + 1.745, 1.3, -H);
  // Kanonen an der Treppe, Palmen in Kübeln, Anker, Fässer
  kanone(b, -1.3, BODEN, 1.5, -H, 0.85);
  kanone(b, 1.3, BODEN, 1.5, -H, 0.85);
  palmkuebel(b, -2.15, BODEN, 0.95, rnd, 1.3);
  palmkuebel(b, 2.15, BODEN, 0.95, rnd, 1.3);
  anker(b, -2.12, BODEN, 1.78, { ry: 0.6, s: 0.9 });
  fass(b, 2.12, BODEN, -0.2, 1, P.holz, P.eisen);
  fass(b, 2.15, BODEN, -0.55, 0.85, P.holz, P.eisen);
  taurolle(b, 2.1, BODEN, 0.25);
  return { rauch: [rauch], hoehe: 6.7, anker: { fahne: [2.15, BODEN, 2.05] } };
};

/** Uni = Navigationsschule: Schulhaus, Sternwarten-Gerüst mit Fernrohr, drehender Globus, Kompassrose im Sand */
const uni: Bauer = (b, _g, rnd) => {
  platz(b, rnd);
  bohlenweg(b, 0.3, -0.05, 0.7);
  // Schulhaus, weiß gekalkt, blaue Läden
  const h = huette(b, { w: 2.5, d: 1.7, x: -0.55, z: -0.75, stelz: 0, wand: P.kalk, fuge: P.steinHell, h: 1.3, dachH: 1.2, tuerX: 0.5, fensterX: [-0.65], laden: P.blau, tuer: P.blau, rohrX: -0.8 });
  brett(b, 'NAVIGATIONSSCHULE', -0.55, h.oben - 0.02, h.vorn + 0.07, 0, 1.7, 0.17);
  laterne(b, 0.42, h.y1 + 1.0, h.vorn + 0.22);
  b.teil(quader(0.04, 0.04, 0.26), P.eisen, 0.42, h.y1 + 1.02, h.vorn + 0.12);
  // Sternwarte: Gerüst aus Masten mit Plattform, Leiter, Fernrohr und Windrose
  const tx = 1.5;
  const tz = -0.95;
  const th = 2.5;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.teil(zylinder(0.05, 0.07, th, 6), P.holzDunkel, tx + sx * 0.5, BODEN + th / 2, tz + sz * 0.5, { rz: -sx * 0.035 });
    b.teil(zylinder(0.065, 0.065, 0.08, 6), P.tau, tx + sx * 0.5, BODEN + th * 0.55, tz + sz * 0.5);
  }
  for (const s of [-1, 1]) {
    stab(b, P.holz, [tx - 0.5, BODEN + 0.1, tz + s * 0.5], [tx + 0.5, BODEN + 1.2, tz + s * 0.5], 0.04);
    stab(b, P.holz, [tx + 0.5, BODEN + 1.3, tz + s * 0.5], [tx - 0.5, BODEN + 2.4, tz + s * 0.5], 0.04);
    stab(b, P.holz, [tx + s * 0.5, BODEN + 0.1, tz - 0.5], [tx + s * 0.5, BODEN + 1.2, tz + 0.5], 0.04);
  }
  b.teil(kasten(1.35, 0.08, 1.35, 0.02), P.holz, tx, BODEN + th + 0.04, tz);
  for (let i = -2; i <= 2; i++) b.teil(quader(0.014, 0.084, 1.35), P.holzDunkel, tx + i * 0.25, BODEN + th + 0.04, tz, { keinSchatten: true });
  for (const [ax, az, bx, bz] of [[-1, -1, 1, -1], [1, -1, 1, 1], [-1, -1, -1, 1], [-1, 1, 1, 1]] as const) {
    stab(b, P.holzDunkel, [tx + ax * 0.64, BODEN + th + 0.45, tz + az * 0.64], [tx + bx * 0.64, BODEN + th + 0.45, tz + bz * 0.64], 0.04);
    seil(b, [tx + ax * 0.64, BODEN + th + 0.27, tz + az * 0.64], [tx + bx * 0.64, BODEN + th + 0.27, tz + bz * 0.64], { hang: 0.05, n: 3 });
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(quader(0.05, 0.5, 0.05), P.holzDunkel, tx + sx * 0.64, BODEN + th + 0.3, tz + sz * 0.64);
  // Leiter vorn
  for (const s of [-1, 1]) stab(b, P.holzHell, [tx - 0.1 + s * 0.16, BODEN, tz + 1.15], [tx - 0.1 + s * 0.16, BODEN + th + 0.3, tz + 0.7], 0.035);
  for (let i = 1; i < 11; i++) b.teil(quader(0.32, 0.03, 0.03), P.holzHell, tx - 0.1, BODEN + i * 0.24, tz + 1.15 - i * 0.041);
  // Fernrohr auf Dreibein – schwenkt langsam über den Horizont
  for (let i = 0; i < 3; i++) stab(b, P.holzDunkel, [tx + Math.cos(i * 2.1) * 0.22, BODEN + th + 0.08, tz + Math.sin(i * 2.1) * 0.22], [tx, BODEN + th + 0.6, tz], 0.03);
  b.lebendig(tx, BODEN + th + 0.62, tz, (u) => {
    u.teil(zylinder(0.045, 0.075, 0.6, 8), P.gold, 0.1, 0.1, 0, { rz: -H + 0.45, metall: true });
    u.teil(zylinder(0.035, 0.045, 0.34, 8), P.gold, -0.28, -0.085, 0, { rz: -H + 0.45, metall: true });
    for (const k of [-0.13, 0.37]) u.teil(zylinder(0.08, 0.08, 0.04, 8), P.pech, k, 0.1 + (k - 0.1) * 0.48, 0, { rz: -H + 0.45 });
    u.teil(kugel(0.045, 6, 5), P.pech, 0, 0, 0);
  }, (obj, t) => void (obj.rotation.y = Math.sin(t * 0.25) * 1.3 + 0.6));
  // Windrose auf der Mastspitze
  b.teil(zylinder(0.02, 0.03, 1.3, 5), P.holzDunkel, tx + 0.64, BODEN + th + 0.9, tz - 0.64);
  drehend(b, tx + 0.64, BODEN + th + 1.58, tz - 0.64, (u) => {
    u.teil(quader(0.5, 0.02, 0.02), P.gold, 0, 0, 0, { metall: true });
    u.teil(kegel(0.05, 0.14, 4), P.gold, 0.3, 0, 0, { rz: -H, metall: true });
    u.teil(kasten(0.14, 0.12, 0.012, 0.004), P.rot, -0.22, 0, 0);
    u.teil(quader(0.02, 0.02, 0.3), P.gold, 0, -0.08, 0, { metall: true });
  }, { achse: 'y', tempo: 0.9 });
  wimpelkette(b, [-0.55, h.oben + h.dachH + 0.3, -0.75], [tx - 0.64, BODEN + th + 0.55, tz + 0.64], 8, 0.25);
  // Fässer und Kisten unter dem Gerüst
  fass(b, tx - 0.1, BODEN, tz - 0.1, 1, P.holz, P.eisen);
  kiste(b, tx + 0.22, BODEN, tz + 0.15, 0.9, P.holzHell);
  // drehender Globus auf einem Gestell
  b.teil(kasten(0.34, 0.1, 0.34, 0.02), P.holzDunkel, -1.6, BODEN + 0.05, 1.3);
  b.teil(zylinder(0.035, 0.06, 0.4, 6), P.holzDunkel, -1.6, BODEN + 0.28, 1.3);
  b.teil(torus(0.3, 0.018), P.gold, -1.6, BODEN + 0.78, 1.3, { ry: 0.5, rx: 0.35, metall: true });
  b.teil(zylinder(0.012, 0.012, 0.74, 5), P.gold, -1.6, BODEN + 0.78, 1.3, { metall: true });
  drehend(b, -1.6, BODEN + 0.78, 1.3, (u) => {
    u.teil(kugel(0.26, 14, 10), P.blau, 0, 0, 0, { glanz: true });
    for (const [a, e, s] of [[0.3, 0.4, 0.13], [1.9, 0.1, 0.1], [2.6, -0.5, 0.12], [4.1, 0.5, 0.11], [5.2, -0.2, 0.14], [3.4, 0.9, 0.08]] as const)
      u.teil(kugel(s, 7, 5), P.gruen, Math.cos(a) * Math.cos(e) * 0.2, Math.sin(e) * 0.2, Math.sin(a) * Math.cos(e) * 0.2, { sy: 0.8 });
  }, { achse: 'y', tempo: 0.45 });
  // Kompassrose im Sand
  b.mit(0.15, BODEN + 0.012, 1.3, 0.2, () => {
    b.teil(torus(0.52, 0.02), P.tau, 0, 0, 0, { rx: H });
    for (let k = 0; k < 4; k++) {
      b.mit(0, 0, 0, k * H, () => b.teil(giebel(0.2, 0.5, 0.016), k === 2 ? P.rot : P.blau, 0, 0, 0, { rx: H }));
      b.mit(0, 0, 0, k * H + H / 2, () => b.teil(giebel(0.14, 0.32, 0.012), P.kalk, 0, 0, 0, { rx: H }));
    }
    b.teil(zylinder(0.06, 0.06, 0.03, 10), P.gold, 0, 0.01, 0, { metall: true });
  });
  // Tafel mit Kurslinie, Baumstamm-Bänke davor
  b.mit(1.45, BODEN, 0.75, -0.25, () => {
    for (const s of [-1, 1]) stab(b, P.holzDunkel, [s * 0.36, 0, 0.12], [s * 0.3, 1.0, -0.06], 0.04);
    stab(b, P.holzDunkel, [0, 0, -0.3], [0, 0.95, -0.06], 0.04);
    b.teil(kasten(0.78, 0.52, 0.03, 0.01), P.pech, 0, 0.66, 0.0, { rx: -0.16 });
    b.teil(kasten(0.84, 0.04, 0.05, 0.01), P.holzHell, 0, 0.39, 0.06);
    for (let i = 0; i < 5; i++) b.teil(quader(0.07, 0.014, 0.008), P.kalk, -0.26 + i * 0.12, 0.56 + Math.sin(i * 1.3) * 0.07 + i * 0.03, 0.03 - (0.56 + i * 0.03 - 0.66) * 0.16, { rz: 0.3 + Math.cos(i * 1.3) * 0.4, keinSchatten: true });
    for (const q of [-1, 1]) b.teil(quader(0.1, 0.02, 0.008), P.rot, 0.28, 0.8, 0.005, { rz: q * 0.8, keinSchatten: true });
  });
  for (const [bz, bx] of [[1.2, 1.2], [1.55, 1.1]] as const) {
    b.teil(zylinder(0.08, 0.08, 0.7, 7), P.treib, bx, BODEN + 0.09, bz, { rz: H, ry: 0.25 });
  }
  sitzmoewe(b, tx - 0.64, BODEN + th + 0.55, tz - 0.64, 2);
  moewe(b, tx, BODEN + th + 1.9, tz, 1.3, 0.6);
  palmkuebel(b, -2.1, BODEN, 0.2, rnd, 1.2);
  return { rauch: [h.schlot], hoehe: 4.7 };
};

/** Bibliothek = Kartenstube: ein umgedrehter Schiffsrumpf als Dach, darunter Seekarten, Rollen und Bücher */
const bibliothek: Bauer = (b, _g, rnd) => {
  platz(b, rnd);
  bohlenweg(b, 0.55, -1.15, 0.7);
  const mz = -0.6;
  const cx = -0.25;
  const y1 = BODEN + 0.14;
  b.teil(kasten(3.06, 0.16, 1.96, 0.04), P.stein, cx, BODEN + 0.07, mz);
  plankenwand(b, 2.9, 1.2, 1.8, P.holz, { x: cx, z: mz, y0: y1 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(quader(0.1, 1.24, 0.1), P.holzDunkel, cx + sx * 1.45, y1 + 0.62, mz + sz * 0.9);
  const vorn = mz + 0.9;
  // der Rumpf: kieloben, blau gestrichen mit weißem Gang und rotem Kiel
  const ry = y1 + 1.2;
  b.teil(kasten(3.1, 0.36, 2.25, 0.1), P.blau, cx, ry + 0.18, mz, { name: 'dach' });
  bug(b, cx + 1.55, ry + 0.18, mz, 2.25, 1.0, 0.36, P.blau, 1, 'dach');
  b.teil(kasten(3.14, 0.07, 2.3, 0.02), P.kalk, cx, ry + 0.06, mz);
  bug(b, cx + 1.57, ry + 0.06, mz, 2.3, 1.03, 0.07, P.kalk);
  b.teil(kasten(2.9, 0.34, 1.75, 0.14), dunkler(P.blau, 0.05), cx - 0.05, ry + 0.5, mz, { name: 'dach2' });
  bug(b, cx + 1.4, ry + 0.5, mz, 1.75, 0.85, 0.34, dunkler(P.blau, 0.05), 1, 'dach2');
  b.teil(kasten(2.6, 0.3, 1.1, 0.14), P.blau, cx - 0.1, ry + 0.78, mz, { name: 'dach' });
  bug(b, cx + 1.2, ry + 0.78, mz, 1.1, 0.7, 0.3, P.blau, 1, 'dach');
  b.teil(kasten(3.5, 0.12, 0.1, 0.03), P.rot, cx + 0.1, ry + 0.97, mz);
  b.teil(kasten(0.1, 0.9, 0.08, 0.02), P.rot, cx + 2.2, ry + 0.52, mz, { rz: 0.8 });
  // Ruder am Heck
  b.teil(kasten(0.06, 0.8, 0.34, 0.02), P.holzDunkel, cx - 1.62, ry + 0.5, mz);
  // Pfosten unter dem Bug: offene Laube mit Kartentisch
  for (const s of [-1, 1]) b.teil(zylinder(0.05, 0.06, 1.2, 6), P.holzDunkel, cx + 2.1, y1 + 0.6, mz + s * 0.45);
  b.mit(1.55, BODEN, mz + 0.25, -0.15, () => {
    b.teil(kasten(0.78, 0.05, 0.56, 0.01), P.holzHell, 0, 0.5, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(quader(0.05, 0.5, 0.05), P.holzDunkel, sx * 0.33, 0.25, sz * 0.22);
    b.teil(kasten(0.56, 0.01, 0.4, 0.004), P.segel, 0, 0.532, 0, { ry: 0.12 });
    b.teil(kugel(0.07, 6, 4), P.gruen, -0.08, 0.535, 0.02, { sy: 0.15, sx: 1.4 });
    for (let i = 0; i < 4; i++) b.teil(quader(0.04, 0.004, 0.014), P.pech, -0.2 + i * 0.09, 0.542, 0.1 - Math.sin(i * 1.2) * 0.06, { ry: 0.5, keinSchatten: true });
    for (const q of [-1, 1]) b.teil(quader(0.08, 0.005, 0.018), P.rot, 0.17, 0.543, -0.06, { ry: q * 0.8, keinSchatten: true });
    stab(b, P.gold, [0.22, 0.54, 0.14], [0.26, 0.72, 0.1], 0.012, { metall: true });
    stab(b, P.gold, [0.3, 0.54, 0.1], [0.26, 0.72, 0.1], 0.012, { metall: true });
    b.teil(zylinder(0.025, 0.03, 0.1, 6), P.kalk, -0.3, 0.58, -0.18);
    flamme(b, -0.3, 0.63, -0.18, { s: 0.45, licht: 1.2 });
    // Hocker
    b.teil(zylinder(0.13, 0.11, 0.3, 8), P.holz, 0.1, 0.15, 0.5);
  });
  // Vorderseite: Tür, Kartenregal mit Rollen, großes Fenster
  tuer(b, -1.15, vorn, 0, P.holzDunkel, { w: 0.48, h: 0.86, rahmen: P.holzHell, bogen: true, beschlag: P.gold, y0: y1, stufe: P.treib });
  b.mit(-0.42, y1 + 0.1, vorn + 0.08, 0, () => {
    b.teil(kasten(0.62, 0.86, 0.16, 0.02), P.holzDunkel, 0, 0.43, 0);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
      b.teil(zylinder(0.055, 0.055, 0.2, 7), (r + c) % 3 ? P.segel : P.kalk, -0.19 + c * 0.19, 0.12 + r * 0.2, 0.02, { rx: H });
      b.teil(zylinder(0.02, 0.02, 0.21, 5), (r * 2 + c) % 4 === 0 ? P.rot : P.tau, -0.19 + c * 0.19, 0.12 + r * 0.2, 0.021, { rx: H });
    }
  });
  fensterLaden(b, 0.58, y1 + 0.68, vorn, 0, P.rot, 0.56, 0.5);
  for (const s of [-1, 1]) bullauge(b, cx + s * 1.45, y1 + 0.75, mz, s * H, 0.3);
  for (const fx of [-0.8, 0.5]) fenster(b, cx + fx, y1 + 0.7, mz - 0.9, Math.PI, { w: 0.34, h: 0.4, rahmen: P.holzDunkel, kreuz: true });
  aushang(b, 'KARTENSTUBE', -1.15, y1 + 1.5, vorn + 0.2, { w: 0.9, h: 0.2, ausleger: 0.5 });
  laterne(b, 1.5, ry - 0.02, mz + 0.75);
  // Leine mit frisch gezeichneten Karten – flattern im Wind
  b.teil(zylinder(0.03, 0.04, 1.3, 6), P.holzDunkel, -2.12, BODEN + 0.65, 1.55);
  seil(b, [cx - 1.45, y1 + 1.12, vorn], [-2.12, BODEN + 1.25, 1.55], { hang: 0.06 });
  wehend(b, -1.92, BODEN + 1.2, 1.0, (u) => {
    for (let i = -1; i <= 1; i++) {
      u.teil(kasten(0.26, 0.3, 0.008, 0.003), i ? P.segel : P.kalk, i * 0.33, -0.16, 0);
      u.teil(quader(0.14, 0.012, 0.012), P.blau, i * 0.33, -0.12 - (i + 1) * 0.04, 0, { rz: 0.4 * i });
      u.teil(quader(0.05, 0.05, 0.012), P.rot, i * 0.33 + 0.05, -0.23, 0, { rz: 0.78 });
    }
  }, { ry: Math.atan2(0.55, 0.27) + H * 0, staerke: 0.2, achse: 'x' });
  // Fass voller Kartenrollen, Bücherstapel, Katze
  fass(b, 0.75, BODEN, 1.35, 1, P.holz, P.eisen);
  for (let i = 0; i < 4; i++) b.teil(zylinder(0.03, 0.03, 0.4, 6), i % 2 ? P.segel : P.kalk, 0.75 + Math.cos(i * 1.7) * 0.06, BODEN + 0.45, 1.35 + Math.sin(i * 1.7) * 0.06, { rz: Math.cos(i * 1.7) * 0.25, rx: Math.sin(i * 1.7) * 0.25 });
  for (let i = 0; i < 4; i++) b.teil(kasten(0.22, 0.05, 0.16, 0.01), [P.rot, P.blau, P.tuerkis, P.holzDunkel][i]!, 0.25, BODEN + 0.025 + i * 0.05, 1.5, { ry: i * 0.35 });
  kleintier(b, 2.12, 1.25, 'katze', P.treib, { ry: -2.2, y0: BODEN, zweit: P.holzDunkel });
  // langer Wimpel am Heckmast
  b.teil(zylinder(0.025, 0.04, 3.3, 6), P.holzDunkel, -2.05, BODEN + 1.65, -1.2);
  b.teil(kasten(0.3, 0.05, 0.3, 0.01), P.holzDunkel, -2.05, BODEN + 2.75, -1.2);
  wehend(b, -2.05, BODEN + 3.18, -1.2, (u) => {
    u.teil(giebel(0.2, 0.9, 0.012), P.rot, 0.03, 0, 0, { rz: -H });
    u.teil(quader(0.3, 0.05, 0.014), P.kalk, 0.2, 0, 0);
  }, { achse: 'y', staerke: 0.35, tempo: 2.2 });
  const rauch = ofenrohr(b, cx - 0.9, ry + 0.85, mz - 0.2, 0.6);
  return { rauch: [rauch], hoehe: 3.6 };
};

/** Post = Papageien- und Flaschenpost: Pfahlhütte, Papageienbaum mit Nistkasten, Flaschenregal, treibende Flaschenpost */
const post: Bauer = (b, _g, rnd) => {
  platz(b, rnd);
  const h = huette(b, { w: 2.3, d: 1.7, x: -0.6, z: -0.7, stelz: 0.55, laden: P.rot, fensterX: [0.65], tuerX: -0.45, tuer: P.rot, schief: 0.025 });
  bohlenweg(b, h.vorn + 0.95, -1.05, 0.7);
  brett(b, 'PAPAGEIENPOST', -0.6, h.oben - 0.03, h.vorn + 0.07, 0, 1.55, 0.17);
  laterne(b, -1.55, h.y1 + 1.0, h.vorn + 0.25);
  b.teil(quader(0.04, 0.04, 0.3), P.eisen, -1.55, h.y1 + 1.02, h.vorn + 0.13);
  // Briefschlitz und Postsäcke auf der Plattform
  b.teil(kasten(0.3, 0.22, 0.05, 0.02), P.rot, 0.05, h.y1 + 0.22, h.vorn + 0.03);
  b.teil(quader(0.2, 0.03, 0.02), P.pech, 0.05, h.y1 + 0.27, h.vorn + 0.058);
  sack(b, 0.35, BODEN, 0.55, 1.0);
  sack(b, 0.62, BODEN, 0.75, 0.85);
  b.teil(zylinder(0.035, 0.035, 0.012, 8), P.rot, 0.35, BODEN + 0.17, 0.7, { rx: H });
  // Papageienbaum: Treibholz-Stamm mit Sitzstangen und Nistkasten
  const px = 1.45;
  const pz = -0.55;
  b.teil(zylinder(0.07, 0.12, 2.7, 7), P.treib, px, BODEN + 1.35, pz, { rz: 0.04 });
  b.teil(zylinder(0.13, 0.13, 0.1, 7), P.tau, px, BODEN + 0.9, pz);
  const stangen: [number, number, number][] = [[1.25, 0.5, 0.6], [1.8, -0.4, 0.75], [2.3, 0.2, -0.65]];
  for (const [yy, a, l] of stangen) stab(b, P.holzDunkel, [px - Math.cos(a) * 0.12 * Math.sign(l), BODEN + yy, pz + Math.sin(a) * 0.12], [px + Math.cos(a) * l, BODEN + yy + 0.08, pz - Math.sin(a) * l], 0.04);
  b.teil(kasten(0.4, 0.36, 0.36, 0.02), P.holzHell, px - 0.05, BODEN + 2.88, pz);
  b.teil(zylinder(0.08, 0.08, 0.02, 10), P.pech, px - 0.05, BODEN + 2.9, pz + 0.185, { rx: H });
  b.teil(quader(0.03, 0.03, 0.16), P.holzDunkel, px - 0.05, BODEN + 2.78, pz + 0.25);
  strohkegel(b, px - 0.05, BODEN + 3.06, pz, 0.38, 0.4, 6);
  papagei(b, px + Math.cos(0.5) * 0.5, BODEN + 1.31, pz - Math.sin(0.5) * 0.5, -0.9, P.rot, P.blau);
  papagei(b, px + Math.cos(-0.4) * 0.6, BODEN + 1.87, pz + Math.sin(0.4) * 0.6, -1.6, P.tuerkis, P.gold);
  b.mit(px - 0.5, BODEN + 2.35, pz + 0.13, 2.4, () => {
    b.teil(kugel(0.05, 6, 5), P.gold, 0, 0.09, 0, { sy: 1.5 });
    b.teil(kugel(0.04, 6, 5), P.gold, 0.02, 0.2, 0);
    b.teil(kegel(0.018, 0.05, 4), P.pech, 0.065, 0.19, 0, { rz: -H - 0.5 });
    b.teil(quader(0.03, 0.16, 0.03), P.rot, -0.05, -0.03, 0, { rz: -0.35 });
  });
  // ein Papagei kreist mit einem Brief im Schnabel
  kreisend(b, px, BODEN + 3.75, pz, 1.25, (u) => {
    u.teil(kugel(0.05, 6, 5), P.rot, 0, 0, 0, { sx: 1.8 });
    for (const q of [-1, 1]) u.teil(quader(0.09, 0.01, 0.2), P.blau, -0.01, 0.03, q * 0.12, { rx: -q * 0.35 });
    u.teil(quader(0.16, 0.01, 0.04), P.gold, -0.14, 0, 0);
    u.teil(kasten(0.09, 0.06, 0.008, 0.003), P.kalk, 0.13, -0.03, 0);
  }, { tempo: 0.8, hub: 0.2 });
  // Flaschenregal
  b.mit(1.25, BODEN, 0.85, -0.35, () => {
    for (const s of [-1, 1]) b.teil(quader(0.05, 1.0, 0.2), P.holzDunkel, s * 0.42, 0.5, 0);
    for (let r = 0; r < 3; r++) {
      b.teil(quader(0.84, 0.04, 0.22), P.holz, 0, 0.14 + r * 0.32, 0);
      for (let c = 0; c < 4; c++) {
        flasche(b, -0.3 + c * 0.2, 0.16 + r * 0.32, 0.02, 0.9, (r + c) % 3 === 0 ? P.tuerkis : P.dschungel);
        if ((r + c) % 2) b.teil(zylinder(0.02, 0.02, 0.1, 5), P.kalk, -0.3 + c * 0.2, 0.22 + r * 0.32, 0.02);
      }
    }
    b.teil(quader(0.94, 0.04, 0.28), P.holz, 0, 1.02, 0, { rx: 0.15 });
  });
  // große Flasche mit Brief als Zeichen der Post
  b.teil(zylinder(0.05, 0.07, 0.5, 6), P.holzDunkel, 2.12, BODEN + 0.25, 1.75);
  b.teil(kasten(0.3, 0.05, 0.3, 0.01), P.holzDunkel, 2.12, BODEN + 0.52, 1.75);
  b.teil(zylinder(0.13, 0.13, 0.44, 10), P.tuerkis, 2.12, BODEN + 0.77, 1.75, { glanz: true, transparent: 0.6 });
  b.teil(zylinder(0.05, 0.12, 0.2, 10), P.tuerkis, 2.12, BODEN + 1.09, 1.75, { glanz: true, transparent: 0.6 });
  b.teil(zylinder(0.05, 0.05, 0.08, 8), P.tau, 2.12, BODEN + 1.22, 1.75);
  b.teil(zylinder(0.06, 0.06, 0.3, 8), P.kalk, 2.12, BODEN + 0.76, 1.75, { rz: 0.15 });
  b.teil(zylinder(0.063, 0.063, 0.04, 8), P.rot, 2.12, BODEN + 0.76, 1.75, { rz: 0.15 });
  // Zuber mit treibender Flaschenpost
  b.teil(zylinder(0.42, 0.37, 0.3, 12), P.holz, -1.85, BODEN + 0.15, 1.3);
  for (const yy of [0.07, 0.25]) b.teil(zylinder(0.425, 0.39, 0.035, 12), P.eisen, -1.85, BODEN + yy, 1.3);
  b.teil(zylinder(0.38, 0.38, 0.02, 12), P.wasser, -1.85, BODEN + 0.29, 1.3, { glanz: true });
  wippend(b, -1.85, BODEN + 0.3, 1.3, (u) => {
    flasche(u, 0.1, 0.02, 0.05, 0.9, P.dschungel, { rz: 1.2 });
    flasche(u, -0.12, 0.02, -0.1, 0.8, P.tuerkis, { rz: -1.3 });
  }, { hub: 0.015, tempo: 1.6, schaukel: 0.12, dreh: 0.15 });
  wimpelkette(b, [-0.6 + 1.4, h.oben + 0.35, h.vorn + 0.25], [px, BODEN + 2.6, pz + 0.1], 6, 0.2);
  kiste(b, -2.05, BODEN, 0.3, 1, P.holzHell, 0.2);
  taurolle(b, 2.1, BODEN, -1.6);
  return { rauch: [h.schlot], hoehe: 4.1 };
};

/** Marktplatz = Fischmarkt: Stände unter Segeltuch, Brunnen mit speiendem Fisch, Räucherofen, Netze */
const marktplatz: Bauer = (b, _g, rnd) => {
  platz(b, rnd);
  // gepflasterte Mitte
  b.teil(zylinder(1.25, 1.25, 0.03, 20), P.steinHell, 0, BODEN + 0.005, 0.1);
  for (let i = 0; i < 14; i++) b.teil(kasten(0.3, 0.035, 0.16, 0.012), i % 2 ? P.stein : P.sandNass, Math.cos((i / 14) * TAU) * 1.18, BODEN + 0.012, 0.1 + Math.sin((i / 14) * TAU) * 1.18, { ry: -(i / 14) * TAU + H, keinSchatten: true });
  // Brunnen: Becken, Säule, goldener Fisch speit Wasser
  b.teil(zylinder(0.6, 0.66, 0.36, 14), P.stein, 0, BODEN + 0.18, 0.1);
  b.teil(torus(0.6, 0.05), P.steinHell, 0, BODEN + 0.36, 0.1, { rx: H });
  b.teil(zylinder(0.52, 0.52, 0.02, 14), P.wasser, 0, BODEN + 0.32, 0.1, { glanz: true });
  b.teil(zylinder(0.12, 0.17, 0.6, 8), P.steinHell, 0, BODEN + 0.6, 0.1);
  b.teil(zylinder(0.2, 0.12, 0.08, 8), P.steinHell, 0, BODEN + 0.92, 0.1);
  b.teil(kugel(0.13, 8, 6), P.gold, 0, BODEN + 1.12, 0.1, { sy: 1.7, sz: 0.7, metall: true });
  b.teil(giebel(0.22, 0.16, 0.03), P.gold, 0, BODEN + 0.95, 0.1, { rz: Math.PI, metall: true });
  for (const q of [-1, 1]) b.teil(giebel(0.1, 0.12, 0.02), P.gold, q * 0.1, BODEN + 1.1, 0.1, { rz: -q * 1.2, metall: true });
  pulsierend(b, 0, BODEN + 1.32, 0.1, (u) => {
    u.teil(zylinder(0.015, 0.035, 0.3, 6), P.wasser, 0, 0.15, 0, { transparent: 0.75, glanz: true });
    for (let i = 0; i < 5; i++) u.teil(kugel(0.03, 5, 4), P.wasser, Math.cos(i * 1.26) * 0.09, 0.26 - (i % 2) * 0.07, Math.sin(i * 1.26) * 0.09, { transparent: 0.75, glanz: true });
  }, { von: 0.75, bis: 1.25, tempo: 3.2, nurY: true });
  for (let i = 0; i < 6; i++) stab(b, P.wasser, [Math.cos(i * 1.05) * 0.08, BODEN + 1.55, 0.1 + Math.sin(i * 1.05) * 0.08], [Math.cos(i * 1.05) * 0.38, BODEN + 0.36, 0.1 + Math.sin(i * 1.05) * 0.38], 0.014, { keinSchatten: true });
  // Stände
  const stand = (x: number, z: number, ry: number, tuch: string, art: 'fisch' | 'obst' | 'beute') =>
    b.mit(x, BODEN, z, ry, () => {
      for (const sx of [-1, 1]) {
        b.teil(zylinder(0.03, 0.04, 1.5, 6), P.holzDunkel, sx * 0.58, 0.75, -0.32);
        b.teil(zylinder(0.03, 0.04, 1.1, 6), P.holzDunkel, sx * 0.58, 0.55, 0.36);
        b.teil(kasten(0.07, 0.48, 0.6, 0.02), P.holz, sx * 0.48, 0.24, 0);
      }
      b.teil(kasten(1.16, 0.06, 0.7, 0.015), P.holzHell, 0, 0.5, 0);
      b.teil(kasten(1.0, 0.3, 0.03, 0.01), P.holz, 0, 0.32, 0.3);
      for (let i = 0; i < 6; i++) b.teil(kasten(0.215, 0.035, 0.98, 0.01), i % 2 ? tuch : P.segel, -0.54 + i * 0.215, 1.3 - Math.sin(((i + 0.5) / 6) * Math.PI) * 0.07, 0.03, { rx: 0.46, name: i % 2 ? 'dach' : 'dach2' });
      for (let i = 0; i < 6; i++) b.teil(giebel(0.2, 0.12, 0.012), i % 2 ? tuch : P.segel, -0.54 + i * 0.215, 1.085 - Math.sin(((i + 0.5) / 6) * Math.PI) * 0.07, 0.47, { rz: Math.PI });
      if (art === 'fisch') {
        b.teil(kasten(1.0, 0.04, 0.56, 0.01), P.kalk, 0, 0.55, 0, { rx: 0.12 });
        for (let i = 0; i < 8; i++) fisch(b, -0.36 + (i % 4) * 0.24, 0.6 - Math.floor(i / 4) * 0.03, -0.12 + Math.floor(i / 4) * 0.24, { ry: 0.5 + (i % 3) * 0.3, s: 1.1, farbe: i % 3 === 1 ? P.tuerkis : P.steinHell });
        b.teil(kugel(0.06, 7, 5), P.rot, 0.42, 0.6, -0.14, { sy: 0.6 });
        for (const q of [-1, 1]) b.teil(kugel(0.03, 5, 4), P.rot, 0.48, 0.6, -0.14 + q * 0.08);
        // baumelnder Fang am vorderen Balken
        b.teil(quader(1.2, 0.035, 0.035), P.holzDunkel, 0, 1.08, 0.36);
        wehend(b, 0, 1.07, 0.36, (u) => {
          for (let i = 0; i < 4; i++) {
            u.teil(zylinder(0.005, 0.005, 0.1, 3), P.tau, -0.4 + i * 0.27, -0.05, 0);
            fisch(u, -0.4 + i * 0.27, -0.2, 0, { rz: H, s: 1.3 + (i % 2) * 0.3 });
          }
        }, { staerke: 0.12, tempo: 1.5 });
      } else if (art === 'obst') {
        for (let i = 0; i < 3; i++) {
          const kx = -0.36 + i * 0.36;
          b.teil(zylinder(0.15, 0.12, 0.12, 9), P.tau, kx, 0.59, 0);
          const f = [P.gold, P.rot, P.gruen][i]!;
          for (let k = 0; k < 5; k++) b.teil(kugel(i === 0 ? 0.04 : 0.055, 6, 5), f, kx + Math.cos(k * 1.26) * 0.07, 0.67 + (k === 4 ? 0.04 : 0), Math.sin(k * 1.26) * 0.07, i === 0 ? { sx: 2.2, ry: k } : {});
        }
        for (let k = 0; k < 3; k++) b.teil(kugel(0.06, 6, 5), P.holzDunkel, 0.3 + (k % 2) * 0.12, 0.59 + (k === 2 ? 0.1 : 0), 0.24 - (k === 2 ? -0.0 : 0) + (k === 2 ? 0 : 0), {});
        // Bananenstaude am Pfosten
        for (let k = 0; k < 6; k++) b.teil(kugel(0.035, 5, 4), P.gold, -0.58 + Math.cos(k * 1.05) * 0.05, 0.95 - k * 0.03, 0.4 + Math.sin(k * 1.05) * 0.05, { sy: 2.2 });
      } else {
        for (let i = 0; i < 3; i++) {
          sack(b, -0.36 + i * 0.3, 0.52, -0.08, 0.6);
          b.teil(zylinder(0.07, 0.07, 0.015, 8), [P.rot, P.gold, P.tuerkis][i]!, -0.36 + i * 0.3, 0.685, -0.08);
        }
        for (let i = 0; i < 3; i++) flasche(b, 0.32 + (i % 2) * 0.12, 0.53, -0.15 + i * 0.13, 0.9, i === 1 ? P.tuerkis : P.dschungel);
        b.teil(kasten(0.3, 0.02, 0.2, 0.005), P.rot, -0.2, 0.54, 0.22);
        muenzen(b, 0.1, 0.53, 0.2, 2);
      }
    });
  stand(-1.4, -1.25, 0.22, P.rot, 'fisch');
  stand(1.4, -1.25, -0.22, P.tuerkis, 'obst');
  stand(-1.62, 0.7, H, P.blau, 'beute');
  // Räucherofen hinten in der Mitte
  b.mit(0, BODEN, -1.85, 0, () => {
    b.teil(kasten(0.6, 0.5, 0.42, 0.04), P.stein, 0, 0.25, 0);
    b.teil(kasten(0.4, 0.2, 0.05, 0.02), P.pech, 0, 0.2, 0.2);
    for (let i = -2; i <= 2; i++) b.teil(quader(0.012, 0.012, 0.4), P.eisen, i * 0.11, 0.51, 0);
    for (let i = -1; i <= 1; i++) fisch(b, i * 0.16, 0.54, 0, { ry: H, farbe: P.holzHell, s: 1.2 });
    flamme(b, 0, 0.1, 0.2, { s: 0.6, licht: 1.3 });
    b.teil(zylinder(0.08, 0.1, 0.5, 6), P.stein, 0.2, 0.75, -0.12);
  });
  // Trockengestell mit Stockfisch und Netz
  for (const s of [-1, 1]) {
    stab(b, P.holzDunkel, [1.75 + s * 0.2, BODEN, 0.35], [1.75, BODEN + 1.25, 0.35 + 0.02], 0.04);
    stab(b, P.holzDunkel, [1.75 + s * 0.2, BODEN, 1.5], [1.75, BODEN + 1.25, 1.5 - 0.02], 0.04);
  }
  stab(b, P.holzHell, [1.75, BODEN + 1.22, 0.25], [1.75, BODEN + 1.22, 1.6], 0.035);
  wehend(b, 1.75, BODEN + 1.2, 0.9, (u) => {
    for (let i = 0; i < 5; i++) fisch(u, -0.44 + i * 0.22, -0.16, 0, { rz: H, s: 1.4, farbe: i % 2 ? P.segel : P.steinHell });
  }, { ry: H, staerke: 0.1, tempo: 1.3 });
  netz(b, [2.15, BODEN + 0.95, -0.6], [2.15, BODEN + 0.95, 0.2], 0.6, { vor: -0.1 });
  for (const zz of [-0.6, 0.2]) b.teil(zylinder(0.03, 0.04, 1.0, 6), P.holzDunkel, 2.15, BODEN + 0.5, zz);
  // Fässer voll Fisch, Kisten, Waage, Katze, Möwen
  fass(b, 0.75, BODEN, -1.9, 1, P.holz, P.eisen);
  for (let i = 0; i < 3; i++) fisch(b, 0.72 + i * 0.05, BODEN + 0.4, -1.9 + (i - 1) * 0.05, { rz: H + (i - 1) * 0.3, s: 1.1 });
  fass(b, -0.7, BODEN, -1.95, 0.85, P.holz, P.eisen);
  kiste(b, -2.05, BODEN, -0.35, 1, P.holzHell, 0.3);
  kiste(b, -2.0, BODEN + 0.24, -0.35, 0.75, P.holz, 0.8);
  kleintier(b, -0.75, -0.75, 'katze', P.pech, { ry: 2.3, y0: BODEN, zweit: P.kalk });
  b.teil(zylinder(0.04, 0.05, 0.8, 6), P.holzDunkel, -2.15, BODEN + 0.4, 1.75);
  sitzmoewe(b, -2.15, BODEN + 0.8, 1.75, 0.8);
  moewe(b, 0, BODEN + 2.7, 0, 1.7, 0.75);
  for (const [fx, fz] of [[-2.12, -2.12], [2.12, -2.12]] as const) fackel(b, fx, BODEN, fz, 1.35);
  wimpelkette(b, [-2.12, BODEN + 1.3, -2.12], [-0.05, BODEN + 1.75, -1.9], 7, 0.2);
  wimpelkette(b, [2.12, BODEN + 1.3, -2.12], [0.05, BODEN + 1.75, -1.9], 7, 0.2);
  b.teil(zylinder(0.025, 0.035, 1.75, 5), P.holzDunkel, 0, BODEN + 0.875, -2.1);
  anker(b, 2.1, BODEN, 1.75, { ry: 2.4, s: 0.8 });
  return { rauch: [V(0.2, BODEN + 1.1, -1.97)], hoehe: 2.6, anker: { tafel: { pos: [1.0, BODEN, 2.2], ry: -0.1 } } };
};

/** Corpshaus = Taverne: zweistöckig und schief, ein Boot als Balkon, Fasstische, Lichterkette */
const corpshaus: Bauer = (b, _g, rnd) => {
  platz(b, rnd);
  bohlenweg(b, 0.75, -0.6, 0.8);
  const mz = -0.55;
  const y1 = BODEN + 0.14;
  b.teil(kasten(3.46, 0.16, 2.16, 0.04), P.stein, 0, BODEN + 0.07, mz);
  plankenwand(b, 3.3, 1.2, 2.0, P.holz, { z: mz, y0: y1 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(quader(0.1, 1.24, 0.1), P.holzDunkel, sx * 1.65, y1 + 0.62, mz + sz * 1.0);
  // Balkenköpfe, schiefes Obergeschoss aus Treibholz
  b.teil(kasten(3.6, 0.1, 2.3, 0.02), P.holzDunkel, 0, y1 + 1.24, mz);
  for (let i = -5; i <= 5; i++) b.teil(quader(0.08, 0.1, 0.12), P.holzDunkel, i * 0.33, y1 + 1.22, mz + 1.18);
  const y2 = y1 + 1.3;
  plankenwand(b, 3.5, 1.0, 2.2, P.treib, { z: mz, y0: y2, schief: 0.03 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(quader(0.1, 1.04, 0.1), P.holzDunkel, sx * 1.75, y2 + 0.5 + sx * 0.05, mz + sz * 1.1, { rz: 0.03 });
  strohdach(b, 3.5, 2.2, 1.35, y2 + 1.02, { z: mz, schief: 0.03, giebel: P.treib });
  const vorn = mz + 1.0;
  const vorn2 = mz + 1.1;
  // Schwingtür, Bullauge, Fenster
  tuer(b, -0.6, vorn, 0, P.rot, { w: 0.6, h: 0.9, rahmen: P.holzHell, beschlag: P.gold, y0: y1, stufe: P.treib });
  bullauge(b, -1.3, y1 + 0.72, vorn, 0, 0.32);
  fensterLaden(b, 0.8, y1 + 0.66, vorn, 0, P.tuerkis, 0.46, 0.46);
  for (const fx of [-1.25, -0.5]) fensterLaden(b, fx, y2 + 0.52, vorn2, 0, P.rot, 0.28, 0.36);
  for (const s of [-1, 1]) {
    fensterLaden(b, s * 1.65, y1 + 0.66, mz, s * H, P.tuerkis);
    fenster(b, s * 1.75, y2 + 0.52, mz, s * H, { w: 0.3, h: 0.36, rahmen: P.holzDunkel, kreuz: true });
  }
  for (const fx of [-1, 0, 1]) fenster(b, fx, y2 + 0.52, mz - 1.1, Math.PI, { w: 0.3, h: 0.36, rahmen: P.holzDunkel, kreuz: true });
  // Balkon aus einem halben Boot
  b.mit(0.75, y2 - 0.12, vorn2 + 0.3, 0, () => {
    b.teil(kasten(1.3, 0.36, 0.6, 0.1), P.blau, 0, 0.18, 0);
    bug(b, 0.65, 0.18, 0, 0.6, 0.4, 0.36, P.blau, 1);
    bug(b, -0.65, 0.18, 0, 0.6, 0.3, 0.36, P.blau, -1);
    b.teil(kasten(1.36, 0.05, 0.66, 0.02), P.kalk, 0, 0.37, 0);
    bug(b, 0.68, 0.37, 0, 0.66, 0.42, 0.05, P.kalk, 1);
    bug(b, -0.68, 0.37, 0, 0.66, 0.32, 0.05, P.kalk, -1);
    b.teil(kasten(1.2, 0.04, 0.5, 0.01), P.holzDunkel, 0, 0.385, 0);
    fass(b, 0.3, 0.4, 0, 0.7, P.holz, P.eisen);
    b.teil(zylinder(0.04, 0.035, 0.08, 7), P.holzHell, 0.3, 0.68, 0);
    b.teil(zylinder(0.042, 0.042, 0.02, 7), P.kalk, 0.3, 0.73, 0);
  });
  for (const s of [-1, 1]) stab(b, P.holzDunkel, [0.75 + s * 0.5, y1 + 0.7, vorn + 0.02], [0.75 + s * 0.5, y2 - 0.1, vorn2 + 0.4], 0.05);
  b.teil(kasten(0.42, 0.74, 0.04, 0.01), P.pech, 0.75, y2 + 0.5, vorn2 + 0.01);
  b.teil(kasten(0.2, 0.7, 0.03, 0.01), P.holzHell, 0.93, y2 + 0.5, vorn2 + 0.06, { ry: 0.7 });
  // Wirtshausschild mit Krug, Lichterkette
  aushang(b, 'TAVERNE', -1.5, y2 + 0.2, vorn2, { w: 0.78, h: 0.24, ausleger: 0.5 });
  b.teil(zylinder(0.07, 0.06, 0.14, 8), P.holzHell, -1.5, y2 + 0.3, vorn2 + 0.4);
  b.teil(zylinder(0.072, 0.072, 0.04, 8), P.kalk, -1.5, y2 + 0.385, vorn2 + 0.4);
  b.teil(torus(0.04, 0.012), P.holzHell, -1.42, y2 + 0.3, vorn2 + 0.4);
  b.teil(zylinder(0.03, 0.04, 1.6, 6), P.holzDunkel, -2.15, BODEN + 0.8, 1.72);
  const kette = seil(b, [-1.72, y1 + 1.15, vorn + 0.05], [-2.15, BODEN + 1.55, 1.72], { hang: 0.2, n: 6 });
  for (const i of [1, 3, 5]) {
    const p = kette[i]!;
    b.teil(kasten(0.07, 0.09, 0.07, 0.02), P.lampe, p[0], p[1] - 0.06, p[2], { leuchten: '#ffb347' });
    b.licht(p[0], p[1] - 0.06, p[2], 1.1);
  }
  laterne(b, -0.6, y1 + 1.16, vorn + 0.25);
  // Fasstisch mit Krügen, Hocker, Würfel
  fass(b, -1.45, BODEN, 1.25, 1.35, P.holz, P.eisen);
  for (const [mx, mz2] of [[-1.52, 1.2], [-1.36, 1.33]] as const) {
    b.teil(zylinder(0.04, 0.035, 0.09, 7), P.holzHell, mx, BODEN + 0.51, mz2);
    b.teil(zylinder(0.042, 0.042, 0.02, 7), P.kalk, mx, BODEN + 0.56, mz2);
  }
  fass(b, -1.95, BODEN, 0.95, 0.7, P.holzHell, P.eisen);
  fass(b, -0.95, BODEN, 1.5, 0.7, P.holzHell, P.eisen);
  // liegende Fässer mit Zapfhahn, Flaschenkiste
  for (const [fx, fy, fz] of [[1.45, 0.17, 1.2], [1.82, 0.17, 1.2], [1.63, 0.48, 1.2]] as const) {
    b.teil(zylinder(0.17, 0.17, 0.42, 10), P.holz, fx, BODEN + fy, fz, { rx: H, sy: 1 });
    for (const q of [-1, 1]) b.teil(zylinder(0.178, 0.178, 0.03, 10), P.eisen, fx, BODEN + fy, fz + q * 0.14, { rx: H });
    b.teil(zylinder(0.015, 0.015, 0.07, 5), P.gold, fx, BODEN + fy - 0.06, fz + 0.24, { rx: H, metall: true });
  }
  for (const s of [-1, 1]) b.teil(giebel(0.12, 0.12, 0.3), P.holzDunkel, 1.635 + s * 0.4, BODEN, 1.2);
  kiste(b, 2.1, BODEN, 0.55, 1, P.holzHell, 0.15);
  for (let i = 0; i < 3; i++) flasche(b, 2.03 + (i % 2) * 0.12, BODEN + 0.22, 0.5 + i * 0.06, 0.9, i === 1 ? P.tuerkis : P.dschungel);
  kleintier(b, 0.15, 1.45, 'hund', P.holzHell, { ry: -1.2, y0: BODEN, zweit: P.holzDunkel });
  anker(b, 2.12, BODEN, 1.78, { ry: 2.3, s: 0.8 });
  // Schlot und Flagge
  const rauch = schlot(b, -1.1, y2 + 1.25, mz - 0.55, 1.5);
  flagge(b, 1.45, y2 + 2.35, mz, { h: 0.95, w: 0.5 });
  return { rauch: [rauch], hoehe: y2 + 3.4 };
};

/** Bank = Schatzkammer: Steinbau mit runder Eisentür, Gitterfenstern, Palisade, Truhen voller Gold */
const bank: Bauer = (b, _g, rnd) => {
  platz(b, rnd);
  bohlenweg(b, 0.95, 0, 0.9);
  const mz = -0.55;
  b.teil(kasten(2.95, 0.36, 2.45, 0.06), P.steinHell, 0, BODEN + 0.18, mz);
  b.teil(kasten(2.7, 1.9, 2.2, 0.06), P.stein, 0, BODEN + 0.95, mz);
  for (let yy = 0.62; yy < 1.85; yy += 0.3) b.teil(kasten(2.72, 0.018, 2.22, 0.005), P.steinHell, 0, BODEN + yy, mz, { keinSchatten: true });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let i = 0; i < 5; i++) b.teil(kasten(0.3 - (i % 2) * 0.08, 0.26, 0.3 - (i % 2) * 0.08, 0.03), P.steinHell, sx * 1.33, BODEN + 0.5 + i * 0.3, mz + sz * 1.08);
  b.teil(kasten(2.95, 0.14, 2.45, 0.03), P.steinHell, 0, BODEN + 1.94, mz);
  // Dach: Strohpyramide, oben dreht sich eine goldene Münze im Wind
  b.teil(pyramide(3.3, 1.25), P.stroh, 0, BODEN + 2.0 + 0.625, mz, { name: 'dach', flach: true });
  b.teil(pyramide(2.1, 0.85), STROH2, 0, BODEN + 2.5 + 0.44, mz, { name: 'dach2', flach: true });
  b.teil(zylinder(0.025, 0.04, 0.6, 6), P.eisen, 0, BODEN + 3.55, mz);
  drehend(b, 0, BODEN + 4.02, mz, (u) => {
    u.teil(zylinder(0.2, 0.2, 0.035, 14), P.gold, 0, 0, 0, { rx: H, metall: true });
    u.teil(torus(0.2, 0.025), P.gold, 0, 0, 0, { metall: true });
    totenkopf(u, 0, 0, 0, 1.4, P.kalk, P.gold);
  }, { achse: 'y', tempo: 0.7 });
  const vorn = mz + 1.1;
  // runde Tresortür mit Nieten, Drehkreuz und Vorhängeschloss
  b.teil(torus(0.6, 0.08), P.steinHell, 0, BODEN + 0.85, vorn + 0.02);
  b.teil(zylinder(0.56, 0.56, 0.12, 20), P.eisen, 0, BODEN + 0.85, vorn + 0.03, { rx: H, metall: true });
  for (let i = 0; i < 10; i++) b.teil(kugel(0.03, 6, 4), P.gold, Math.cos((i / 10) * TAU) * 0.46, BODEN + 0.85 + Math.sin((i / 10) * TAU) * 0.46, vorn + 0.1, { metall: true });
  b.teil(torus(0.17, 0.022), P.gold, 0, BODEN + 0.85, vorn + 0.13, { metall: true });
  for (let i = 0; i < 3; i++) b.teil(quader(0.4, 0.03, 0.03), P.gold, 0, BODEN + 0.85, vorn + 0.13, { rz: (i * Math.PI) / 3, metall: true });
  for (const yy of [0.5, 1.2]) b.teil(kasten(0.2, 0.1, 0.06, 0.02), P.pech, -0.56, BODEN + yy, vorn + 0.06);
  pendelnd(b, 0.36, BODEN + 0.78, vorn + 0.13, (u) => {
    u.teil(torus(0.035, 0.01), P.eisen, 0, -0.03, 0, { metall: true });
    u.teil(kasten(0.1, 0.09, 0.04, 0.015), P.gold, 0, -0.1, 0, { metall: true });
  }, { winkel: 0.25, tempo: 1.7 });
  b.teil(kasten(1.0, 0.12, 0.3, 0.03), P.steinHell, 0, BODEN + 0.3, vorn + 0.18);
  // Gitterfenster, Zeichen über der Tür
  for (const fx of [-0.98, 0.98]) {
    fenster(b, fx, BODEN + 1.35, vorn, 0, { w: 0.3, h: 0.34, rahmen: P.steinHell });
    for (let i = -1; i <= 1; i++) b.teil(quader(0.022, 0.42, 0.022), P.eisen, fx + i * 0.1, BODEN + 1.35, vorn + 0.06, { metall: true });
    b.teil(quader(0.4, 0.022, 0.022), P.eisen, fx, BODEN + 1.35, vorn + 0.06, { metall: true });
  }
  for (const s of [-1, 1]) {
    fenster(b, s * 1.35, BODEN + 1.3, mz, s * H, { w: 0.3, h: 0.34, rahmen: P.steinHell });
    for (let i = -1; i <= 1; i++) b.mit(s * 1.35, BODEN + 1.3, mz, s * H, () => b.teil(quader(0.022, 0.42, 0.022), P.eisen, i * 0.1, 0, 0.06, { metall: true }));
  }
  brett(b, 'SCHATZKAMMER', 0, BODEN + 1.72, vorn + 0.02, 0, 1.45, 0.2, P.gold);
  for (const s of [-1, 1]) fackel(b, s * 0.86, BODEN, vorn + 0.22, 1.15);
  // Palisade an beiden Seiten
  for (const s of [-1, 1]) for (let i = 0; i < 8; i++) {
    const hh = 0.75 + ((i * 7) % 3) * 0.09;
    b.teil(zylinder(0.07, 0.08, hh, 6), i % 2 ? P.holz : P.holzDunkel, s * 2.12, BODEN + hh / 2, -2.0 + i * 0.3, { rz: ((i % 3) - 1) * 0.04 });
    b.teil(kegel(0.07, 0.16, 6), P.holzHell, s * 2.12, BODEN + hh + 0.08, -2.0 + i * 0.3);
  }
  // Schätze: offene Truhe funkelt, Truhenstapel, Barren, Münzen, eine Krabbe schleppt eine Münze davon
  truhe(b, 1.45, BODEN, 1.3, -0.5, { offen: true, s: 1.2 });
  pulsierend(b, 1.5, BODEN + 0.62, 1.3, (u) => {
    u.teil(ikosaeder(0.045, 0), P.kalk, 0, 0, 0, { leuchten: '#fff3b0', flach: true });
    u.teil(ikosaeder(0.03, 0), P.kalk, -0.16, -0.12, 0.05, { leuchten: '#fff3b0', flach: true });
  }, { von: 0.3, bis: 1.3, tempo: 4 });
  truhe(b, -1.5, BODEN, 1.15, 0.3, { s: 1.15 });
  truhe(b, -1.48, BODEN + 0.38, 1.13, 0.5, { s: 0.85 });
  truhe(b, -1.95, BODEN, 0.6, 1.2, { s: 0.9 });
  for (let i = 0; i < 5; i++) b.teil(kasten(0.2, 0.07, 0.09, 0.015), P.gold, 1.1 + (i % 3) * 0.1 - (i > 2 ? -0.05 : 0), BODEN + 0.035 + (i > 2 ? 0.07 : 0), 0.95 + (i % 2) * 0.03, { metall: true, ry: 0.2 });
  muenzen(b, 0.75, BODEN, 1.45, 4);
  muenzen(b, -0.85, BODEN, 1.55, 3);
  sack(b, 2.0, BODEN, 0.85, 0.95);
  krabbe(b, 0.1, BODEN, 1.72, 1.1, 0, P.gold);
  kanone(b, -2.0, BODEN, 1.72, -H + 0.5, 0.8);
  const rauch = ofenrohr(b, 0.9, BODEN + 2.3, mz - 0.5, 0.8);
  return { rauch: [rauch], hoehe: 4.5 };
};

/** Börse = Beute-Handelskontor: Lagerhaus mit Ladebaum, Kurstafel, großer Waage und Bergen von Beute */
const boerse: Bauer = (b, _g, rnd) => {
  platz(b, rnd);
  bohlenweg(b, 0.75, -0.2, 0.9);
  const mz = -0.6;
  const y1 = BODEN + 0.14;
  b.teil(kasten(3.16, 0.16, 2.16, 0.04), P.stein, 0, BODEN + 0.07, mz);
  plankenwand(b, 3.0, 1.35, 2.0, P.holzHell, { z: mz, y0: y1, fuge: P.holz });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(quader(0.1, 1.39, 0.1), P.holzDunkel, sx * 1.5, y1 + 0.7, mz + sz * 1.0);
  b.teil(kasten(3.3, 0.1, 2.3, 0.02), P.holzDunkel, 0, y1 + 1.39, mz);
  const y2 = y1 + 1.45;
  plankenwand(b, 3.2, 0.95, 2.2, P.holz, { z: mz, y0: y2, schief: -0.025 });
  strohdach(b, 3.2, 2.2, 1.25, y2 + 0.97, { z: mz, schief: -0.025, giebel: P.holz });
  const vorn = mz + 1.0;
  const vorn2 = mz + 1.1;
  // offenes Tor zum Lager: drinnen Kisten im Halbdunkel, davor der Zahltisch
  b.teil(kasten(1.3, 1.05, 0.05, 0.01), P.pech, -0.2, y1 + 0.53, vorn + 0.005);
  b.teil(kasten(1.46, 0.09, 0.1, 0.02), P.holzDunkel, -0.2, y1 + 1.1, vorn + 0.03);
  for (const s of [-1, 1]) b.teil(kasten(0.09, 1.1, 0.1, 0.02), P.holzDunkel, -0.2 + s * 0.7, y1 + 0.55, vorn + 0.03);
  kiste(b, -0.55, y1, vorn + 0.02, 1.1, P.holz, 0);
  kiste(b, -0.5, y1 + 0.26, vorn + 0.02, 0.8, P.holzHell, 0.1);
  b.teil(kasten(0.7, 0.06, 0.34, 0.01), P.holz, 0.1, BODEN + 0.52, vorn + 0.32);
  for (const s of [-1, 1]) b.teil(kasten(0.06, 0.5, 0.3, 0.01), P.holzDunkel, 0.1 + s * 0.3, BODEN + 0.25, vorn + 0.32);
  muenzen(b, 0.0, BODEN + 0.55, vorn + 0.28, 3);
  b.teil(kasten(0.2, 0.04, 0.15, 0.01), P.blau, 0.3, BODEN + 0.57, vorn + 0.34, { ry: 0.3 });
  stab(b, P.kalk, [0.32, BODEN + 0.59, vorn + 0.36], [0.4, BODEN + 0.78, vorn + 0.3], 0.012);
  // Kurstafel: Ware, Balken, Pfeil
  b.mit(1.02, y1 + 0.72, vorn + 0.02, 0, () => {
    b.teil(kasten(0.86, 0.88, 0.04, 0.015), P.holzDunkel, 0, 0, 0);
    b.teil(kasten(0.78, 0.8, 0.02, 0.01), P.pech, 0, 0, 0.02);
    const zeilen: [string, number, boolean][] = [[P.gold, 0.34, true], [P.holz, 0.2, false], [P.tuerkis, 0.28, true], [P.kalk, 0.14, false]];
    zeilen.forEach(([f, l, hoch], i) => {
      const yy = 0.27 - i * 0.18;
      b.teil(zylinder(0.045, 0.045, 0.015, 8), f, -0.3, yy, 0.035, { rx: H });
      b.teil(quader(l, 0.05, 0.008), P.kalk, -0.2 + l / 2, yy, 0.034, { keinSchatten: true });
      b.teil(giebel(0.1, 0.1, 0.01), hoch ? P.gruen : P.rot, 0.29, yy + (hoch ? -0.05 : 0.05), 0.036, { rz: hoch ? 0 : Math.PI });
    });
  });
  // Fenster oben, Ladebaum am Giebel mit schwebender Kiste
  for (const fx of [-1.15, 1.15]) fensterLaden(b, fx, y2 + 0.5, vorn2, 0, P.tuerkis, 0.28, 0.36);
  b.teil(kasten(0.5, 0.62, 0.04, 0.01), P.pech, -0.2, y2 + 0.42, vorn2 + 0.005);
  for (const s of [-1, 1]) b.teil(kasten(0.24, 0.6, 0.03, 0.01), P.holzHell, -0.2 + s * 0.36, y2 + 0.42, vorn2 + 0.03, { ry: s * 0.5 });
  for (const s of [-1, 1]) {
    fensterLaden(b, s * 1.5, y1 + 0.75, mz, s * H, P.tuerkis);
    fenster(b, s * 1.6, y2 + 0.5, mz, s * H, { w: 0.3, h: 0.36, rahmen: P.holzDunkel, kreuz: true });
  }
  for (const fx of [-0.9, 0.9]) fenster(b, fx, y1 + 0.75, mz - 1.0, Math.PI, { w: 0.3, h: 0.38, rahmen: P.holzDunkel, kreuz: true });
  b.teil(quader(0.09, 0.09, 1.3), P.holzDunkel, -0.2, y2 + 1.2, vorn2 + 0.35);
  stab(b, P.holzDunkel, [-0.2, y2 + 0.75, vorn2], [-0.2, y2 + 1.16, vorn2 + 0.7], 0.05);
  b.teil(zylinder(0.07, 0.07, 0.06, 8), P.eisen, -0.2, y2 + 1.12, vorn2 + 0.9, { rz: H });
  wippend(b, -0.2, y2 + 0.2, vorn2 + 0.9, (u) => {
    u.teil(zylinder(0.008, 0.008, 1.4, 4), P.tau, 0, 0.5, 0);
    kiste(u, 0, -0.44, 0, 1.2, P.holzHell, 0.4);
    for (const q of [-1, 1]) u.teil(quader(0.37, 0.012, 0.012), P.tau, 0, -0.14, q * 0.1, { ry: 0.4 });
    u.teil(quader(0.012, 0.3, 0.37), P.tau, 0, -0.29, 0, { ry: 0.4 });
  }, { hub: 0.22, tempo: 0.6 });
  brett(b, 'HANDELSKONTOR', 0.75, y2 + 0.13, vorn2 + 0.03, 0, 1.3, 0.18);
  laterne(b, -1.25, y1 + 1.3, vorn + 0.28);
  b.teil(quader(0.04, 0.04, 0.34), P.eisen, -1.25, y1 + 1.32, vorn + 0.15);
  // große Waage: Gold gegen Sack
  b.teil(kasten(0.4, 0.08, 0.4, 0.02), P.holzDunkel, -1.6, BODEN + 0.04, 1.25);
  b.teil(zylinder(0.035, 0.05, 1.25, 6), P.holzDunkel, -1.6, BODEN + 0.66, 1.25);
  b.teil(kugel(0.05, 6, 5), P.gold, -1.6, BODEN + 1.32, 1.25, { metall: true });
  pendelnd(b, -1.6, BODEN + 1.24, 1.25, (u) => {
    u.teil(quader(1.0, 0.035, 0.035), P.gold, 0, 0, 0, { metall: true });
    for (const s of [-1, 1]) {
      for (const q of [-1, 1]) stab(u, P.eisen, [s * 0.48, 0, 0], [s * 0.48 + q * 0.11, -0.5, 0], 0.01);
      u.teil(zylinder(0.15, 0.09, 0.04, 10), P.gold, s * 0.48, -0.52, 0, { metall: true });
    }
    u.teil(halbkugel(0.1, 8), P.gold, -0.48, -0.5, 0, { metall: true, sy: 0.7 });
    u.teil(kugel(0.1, 7, 5), P.segel, 0.48, -0.42, 0, { sy: 0.85 });
  }, { winkel: 0.09, tempo: 0.9 });
  // Beute: Ballen, Kisten, Fässer, Teppichrolle, Vase, Truhe
  b.mit(1.6, BODEN, 1.2, 0.2, () => {
    b.teil(kasten(0.5, 0.3, 0.36, 0.08), P.segel, 0, 0.15, 0);
    for (const q of [-1, 1]) b.teil(quader(0.02, 0.31, 0.37), P.tau, q * 0.12, 0.15, 0);
    b.teil(kasten(0.44, 0.26, 0.32, 0.08), P.segel, 0.05, 0.43, 0.02, { ry: 0.3 });
    b.teil(quader(0.45, 0.02, 0.33), P.tau, 0.05, 0.43, 0.02, { ry: 0.3 });
  });
  kiste(b, 2.1, BODEN, 0.6, 1.1, P.holz, 0.2);
  kiste(b, 2.08, BODEN + 0.26, 0.6, 0.85, P.holzHell, 0.7);
  fass(b, 1.05, BODEN, 1.55, 0.9, P.holz, P.eisen);
  b.teil(zylinder(0.09, 0.09, 0.8, 8), P.rot, 1.55, BODEN + 0.09, 1.72, { rz: H });
  for (const q of [-1, 1]) b.teil(zylinder(0.095, 0.095, 0.05, 8), P.gold, 1.55 + q * 0.3, BODEN + 0.09, 1.72, { rz: H });
  b.teil(kugel(0.11, 8, 6), P.gold, 2.12, BODEN + 0.13, 1.25, { sy: 1.2, metall: true });
  b.teil(zylinder(0.06, 0.04, 0.12, 8), P.gold, 2.12, BODEN + 0.3, 1.25, { metall: true });
  truhe(b, -2.0, BODEN, 0.45, 1.3, { s: 0.95 });
  sack(b, -0.95, BODEN, 1.5, 0.9);
  // Wimpel und Handelsflagge
  b.teil(zylinder(0.03, 0.04, 1.7, 6), P.holzDunkel, 2.15, BODEN + 0.85, 1.78);
  wimpelkette(b, [1.6, y2 + 0.95, vorn2 + 0.25], [2.15, BODEN + 1.65, 1.78], 6, 0.15);
  flagge(b, -1.4, y2 + 2.3, mz, { h: 0.9, w: 0.5, farbe: P.rot, kopf: false });
  sitzmoewe(b, 1.2, y2 + 2.33, mz, 0.5);
  const rauch = ofenrohr(b, 1.0, y2 + 1.5, mz - 0.5, 0.8);
  return { rauch: [rauch], hoehe: y2 + 3.2 };
};

/** Einkaufsladen = Krämer: offene Theke unter gestreiftem Segeltuch, Körbe, Hängeware, ein Affe auf dem Dach */
const einkaufsladen: Bauer = (b, _g, rnd) => {
  platz(b, rnd);
  const h = huette(b, { w: 3.0, d: 1.7, z: -0.75, stelz: 0, wand: P.holzHell, fuge: P.holz, h: 1.25, tuerX: -1.05, laden: P.rot, tuer: P.tuerkis, rohrX: -0.9 });
  bohlenweg(b, h.vorn + 0.4, -1.05, 0.7);
  const v = h.vorn;
  // Ladenöffnung mit Klapptheke
  b.teil(kasten(1.75, 0.62, 0.05, 0.01), P.pech, 0.45, h.y1 + 0.78, v + 0.005);
  b.teil(kasten(1.9, 0.08, 0.1, 0.02), P.holzDunkel, 0.45, h.y1 + 1.12, v + 0.03);
  for (let i = 0; i < 4; i++) b.teil(kasten(0.5, 0.05, 0.06, 0.01), P.holz, 0.45, h.y1 + 0.6 + i * 0.13, v - 0.0 + 0.012, { keinSchatten: true });
  for (let r = 0; r < 2; r++) for (let c = 0; c < 6; c++) flasche(b, -0.25 + c * 0.28, h.y1 + 0.63 + r * 0.26, v + 0.03, 0.75, (r + c) % 3 ? P.dschungel : P.tuerkis);
  b.teil(kasten(1.9, 0.06, 0.46, 0.015), P.holz, 0.45, h.y1 + 0.44, v + 0.24);
  for (const s of [-1, 1]) stab(b, P.holzDunkel, [0.45 + s * 0.85, h.y1 + 0.05, v + 0.02], [0.45 + s * 0.85, h.y1 + 0.42, v + 0.42], 0.045);
  // Auslage: Körbe mit Früchten, Brot, Käse, Kokosnüsse
  for (let i = 0; i < 4; i++) {
    const kx = -0.3 + i * 0.36;
    b.teil(zylinder(0.14, 0.11, 0.11, 9), P.tau, kx, h.y1 + 0.525, v + 0.26);
    const f = [P.rot, P.gold, P.gruen, P.holzDunkel][i]!;
    for (let k = 0; k < 5; k++) b.teil(kugel(i === 1 ? 0.04 : 0.052, 6, 5), f, kx + Math.cos(k * 1.26) * 0.065, h.y1 + 0.6 + (k === 4 ? 0.04 : 0), v + 0.26 + Math.sin(k * 1.26) * 0.065, i === 1 ? { sx: 2.1, ry: k } : {});
  }
  b.teil(zylinder(0.1, 0.1, 0.07, 10), P.gold, 1.2, h.y1 + 0.505, v + 0.2);
  b.teil(kugel(0.07, 7, 5), P.holzHell, 1.2, h.y1 + 0.52, v + 0.38, { sx: 1.6, sy: 0.7 });
  // gestreiftes Sonnensegel auf zwei Stangen
  for (const s of [-1, 1]) {
    b.teil(zylinder(0.028, 0.035, 1.15, 6), P.holzDunkel, 0.45 + s * 1.0, BODEN + 0.575, v + 0.95);
    stab(b, P.tau, [0.45 + s * 1.0, BODEN + 1.12, v + 0.95], [0.45 + s * 1.3, BODEN, v + 1.2], 0.012, { keinSchatten: true });
  }
  for (let i = 0; i < 8; i++) b.teil(kasten(0.265, 0.03, 1.02, 0.01), i % 2 ? P.rot : P.segel, -0.48 + i * 0.265, h.y1 + 1.07 - Math.sin(((i + 0.5) / 8) * Math.PI) * 0.06, v + 0.48, { rx: 0.26, name: 'dach2' });
  for (let i = 0; i < 8; i++) b.teil(giebel(0.25, 0.13, 0.012), i % 2 ? P.rot : P.segel, -0.48 + i * 0.265, h.y1 + 0.94 - Math.sin(((i + 0.5) / 8) * Math.PI) * 0.06, v + 0.98, { rz: Math.PI });
  // Hängeware schaukelt: Bananen, Schinken, Fisch, Taurolle
  wehend(b, 0.45, h.y1 + 0.95, v + 0.9, (u) => {
    for (let k = 0; k < 6; k++) u.teil(kugel(0.03, 5, 4), P.gold, -0.7 + Math.cos(k * 1.05) * 0.045, -0.16 - k * 0.025, Math.sin(k * 1.05) * 0.045, { sy: 2.2 });
    u.teil(kugel(0.07, 6, 5), P.rot, -0.25, -0.2, 0, { sy: 1.5 });
    u.teil(torus(0.08, 0.022), P.tau, 0.3, -0.2, 0);
    fisch(u, 0.72, -0.2, 0, { rz: H, s: 1.5, farbe: P.tau });
    for (const x of [-0.7, -0.25, 0.3, 0.72]) u.teil(zylinder(0.005, 0.005, 0.12, 3), P.tau, x, -0.06, 0);
  }, { staerke: 0.1, tempo: 1.4 });
  laterne(b, 0.45, h.y1 + 0.98, v + 0.92, { kette: 0.06 });
  aushang(b, 'KRÄMER', -1.05, h.oben + 0.42, v + 0.05, { w: 0.7, h: 0.22, ausleger: 0.45 });
  // Strohhüte an der Wand, Fass mit Rudern und Angeln, Eimer, Säcke, Kisten mit Früchten
  for (let i = 0; i < 2; i++) {
    b.teil(zylinder(0.13, 0.13, 0.015, 10), P.stroh, -0.6, h.y1 + 0.55 + i * 0.32, v + 0.03 + i * 0.01, { rx: H });
    b.teil(zylinder(0.06, 0.07, 0.06, 8), P.stroh, -0.6, h.y1 + 0.55 + i * 0.32, v + 0.06, { rx: H });
    b.teil(zylinder(0.072, 0.072, 0.02, 8), i ? P.rot : P.blau, -0.6, h.y1 + 0.55 + i * 0.32, v + 0.045, { rx: H });
  }
  fass(b, -1.9, BODEN, 0.55, 1, P.holz, P.eisen);
  for (let i = 0; i < 4; i++) stab(b, i % 2 ? P.holzHell : P.treib, [-1.9 + Math.cos(i * 1.6) * 0.05, BODEN + 0.2, 0.55 + Math.sin(i * 1.6) * 0.05], [-1.9 + Math.cos(i * 1.6) * 0.22, BODEN + 1.25 + i * 0.08, 0.55 + Math.sin(i * 1.6) * 0.22], 0.025);
  b.teil(quader(0.06, 0.2, 0.012), P.holzHell, -1.68, BODEN + 1.3, 0.56);
  for (const [ex, ez] of [[-1.55, 1.2], [-1.3, 1.45]] as const) {
    b.teil(zylinder(0.11, 0.09, 0.18, 9), P.eisen, ex, BODEN + 0.09, ez, { metall: true });
    b.teil(torus(0.09, 0.008), P.eisen, ex, BODEN + 0.2, ez, { metall: true });
  }
  sack(b, 1.75, BODEN, 0.55, 1.05);
  sack(b, 2.05, BODEN, 0.8, 0.9);
  sack(b, 1.85, BODEN + 0.2, 0.7, 0.8);
  for (const [kx, kz, f] of [[1.5, 1.5, P.gold], [1.9, 1.35, P.rot]] as const) {
    kiste(b, kx, BODEN, kz, 1.1, P.holzHell, 0.2);
    for (let k = 0; k < 4; k++) b.teil(kugel(0.055, 6, 5), f, kx - 0.07 + (k % 2) * 0.14, BODEN + 0.29, kz - 0.07 + Math.floor(k / 2) * 0.14);
  }
  taurolle(b, 0.9, BODEN, 1.6);
  // Affe auf dem First
  b.lebendig(0.9, h.oben + h.dachH + 0.2, -0.75, (u) => {
    u.teil(kugel(0.1, 7, 5), P.holz, 0, 0.1, 0, { sy: 1.2 });
    u.teil(kugel(0.08, 7, 5), P.holz, 0.02, 0.28, 0);
    u.teil(kugel(0.05, 6, 4), P.holzHell, 0.065, 0.265, 0);
    for (const q of [-1, 1]) {
      u.teil(kugel(0.03, 5, 4), P.holzHell, 0, 0.3, q * 0.08);
      u.teil(quader(0.035, 0.16, 0.035), P.holz, 0.06, 0.1, q * 0.09, { rz: 0.5 });
    }
    u.teil(kugel(0.04, 5, 4), P.gold, 0.14, 0.14, 0, { sy: 1.8, rz: 0.6 });
    stab(u, P.holz, [-0.08, 0.06, 0], [-0.22, 0.3, 0.05], 0.025);
  }, (obj, t) => {
    obj.rotation.y = Math.sin(t * 0.6) * 1.2;
    obj.position.y = Math.abs(Math.sin(t * 3.1)) * (Math.sin(t * 0.4) > 0.6 ? 0.08 : 0);
  });
  palmkuebel(b, -2.12, BODEN, 1.75, rnd, 1.1);
  return { rauch: [h.schlot], hoehe: h.hoehe };
};

/** Kirchturm = Leuchtturm: rot-weiß geringelt auf einem Felsen, Uhrenstube, Galerie, drehendes Leuchtfeuer */
const TURM = { tz: -0.5, uhrY: BODEN + 3.3, uhrHalb: 0.88, tuerZ: 0.93, lampeY: BODEN + 1.85 };
const kirchturm: Bauer = (b, _g, rnd) => {
  platz(b, rnd);
  const tz = TURM.tz;
  // Felssockel
  b.teil(zylinder(1.3, 1.55, 0.5, 9), P.stein, 0, BODEN + 0.25, tz, { flach: true });
  for (const [fx, fz, s] of [[-1.3, 0.3, 0.5], [1.35, -0.2, 0.6], [-1.1, -1.5, 0.55], [1.0, -1.6, 0.45], [1.45, 0.55, 0.35]] as const) b.teil(ikosaeder(s, 0), s > 0.5 ? P.steinHell : P.stein, fx, BODEN + s * 0.35, tz + fz + 0.5, { flach: true, sy: 0.7, ry: fx });
  for (let i = 0; i < 3; i++) b.teil(kasten(0.9 + i * 0.16, 0.17, 0.26, 0.03), i % 2 ? P.stein : P.steinHell, 0, BODEN + 0.42 - i * 0.165, tz + 1.42 + i * 0.22);
  bohlenweg(b, tz + 2.1, 0, 0.9);
  // Turm in fünf Ringen
  const r = (y: number) => 0.95 - ((y - 0.5) / 5.5) * 0.35;
  for (let i = 0; i < 5; i++) b.teil(zylinder(r(0.5 + (i + 1) * 1.1), r(0.5 + i * 1.1), 1.1, 14), i % 2 ? P.rot : P.kalk, 0, BODEN + 0.5 + i * 1.1 + 0.55, tz, i % 2 ? { name: 'dach2' } : {});
  b.teil(zylinder(1.0, 1.02, 0.14, 14), P.steinHell, 0, BODEN + 0.57, tz);
  // Uhrenstube
  b.teil(kasten(1.5, 0.12, 1.5, 0.03), P.holzDunkel, 0, TURM.uhrY - 0.7, tz);
  b.teil(kasten(1.68, 1.3, 1.68, 0.04), P.kalk, 0, TURM.uhrY, tz);
  b.teil(kasten(1.84, 0.1, 1.84, 0.03), P.holzDunkel, 0, TURM.uhrY + 0.68, tz);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(quader(0.09, 1.3, 0.09), P.holzDunkel, sx * 0.83, TURM.uhrY, tz + sz * 0.83);
  const zeiger = turmUhr(b, { tz, y: TURM.uhrY, halb: 0.84, radius: 0.52, grund: '#fbf3dc', schrift: P.pech, rahmen: P.gold, zeiger: P.pech });
  // Tür, Fenster
  tuer(b, 0, tz + 0.92, 0, P.rot, { w: 0.5, h: 0.92, rahmen: P.steinHell, bogen: true, beschlag: P.gold, y0: BODEN + 0.5, stufen: 0 });
  for (const [yy, a] of [[2.15, 0], [4.75, 0], [5.4, 2.1], [1.9, -1.9], [4.6, 1.3]] as const) {
    const rr = r(yy) + 0.005;
    fenster(b, Math.sin(a) * rr, BODEN + yy, tz + Math.cos(a) * rr, a, { w: 0.2, h: 0.36, rahmen: P.steinHell, bogen: true });
  }
  // Galerie mit Geländer
  b.teil(zylinder(1.0, 0.62, 0.16, 14), P.holzDunkel, 0, BODEN + 6.06, tz);
  b.teil(torus(0.95, 0.02), P.eisen, 0, BODEN + 6.5, tz, { rx: H });
  b.teil(torus(0.95, 0.012), P.eisen, 0, BODEN + 6.32, tz, { rx: H });
  for (let i = 0; i < 12; i++) b.teil(zylinder(0.014, 0.014, 0.38, 4), P.eisen, Math.cos((i / 12) * TAU) * 0.95, BODEN + 6.32, tz + Math.sin((i / 12) * TAU) * 0.95);
  // Laternenhaus aus Glas, Lampe, Lichtkegel drehen sich
  b.teil(zylinder(0.52, 0.56, 0.12, 10), P.kalk, 0, BODEN + 6.2, tz);
  b.teil(zylinder(0.46, 0.46, 0.85, 10), glas(), 0, BODEN + 6.68, tz);
  for (let i = 0; i < 5; i++) b.teil(quader(0.03, 0.87, 0.03), P.eisen, Math.cos((i / 5) * TAU) * 0.47, BODEN + 6.68, tz + Math.sin((i / 5) * TAU) * 0.47);
  drehend(b, 0, BODEN + 6.68, tz, (u) => {
    u.teil(kugel(0.17, 8, 6), P.lampe, 0, 0, 0, { leuchten: '#ffcf6a' });
    for (const q of [-1, 1]) u.teil(kegel(0.42, 2.6, 8), P.lampe, q * 1.3, 0, 0, { rz: q * H, leuchten: '#ffcf6a', transparent: 0.22, keinSchatten: true });
  }, { achse: 'y', tempo: 0.9 });
  b.licht(0, BODEN + 6.68, tz, 4);
  b.teil(zylinder(0.66, 0.6, 0.1, 10), P.holzDunkel, 0, BODEN + 7.15, tz);
  b.teil(kegel(0.72, 0.75, 10), P.rot, 0, BODEN + 7.57, tz, { name: 'dach' });
  b.teil(kugel(0.09, 8, 6), P.gold, 0, BODEN + 7.98, tz, { metall: true });
  b.teil(zylinder(0.012, 0.012, 0.5, 4), P.eisen, 0, BODEN + 8.25, tz);
  wehend(b, 0, BODEN + 8.42, tz, (u) => u.teil(giebel(0.14, 0.55, 0.012), P.rot, 0.02, 0, 0, { rz: -H }), { achse: 'y', staerke: 0.4, tempo: 2.4 });
  // Wärterhütte am Fuß, Brennholz, Ölfässer
  b.mit(-1.55, BODEN, -1.25, 0.25, () => {
    plankenwand(b, 0.95, 0.85, 0.9, P.treib, { y0: 0 });
    b.teil(kasten(1.2, 0.1, 1.2, 0.03), P.stroh, 0, 0.98, 0.05, { rx: 0.28, name: 'dach2' });
    b.teil(kasten(0.3, 0.6, 0.03, 0.01), P.holzDunkel, 0.1, 0.3, 0.46);
    fenster(b, -0.25, 0.5, 0.455, 0, { w: 0.18, h: 0.2, rahmen: P.holzDunkel });
  });
  const rauch = ofenrohr(b, -1.75, BODEN + 0.95, -1.45, 0.5);
  for (let i = 0; i < 5; i++) b.teil(zylinder(0.06, 0.06, 0.45, 6), i % 2 ? P.holz : P.holzHell, -1.95 + (i % 3) * 0.13 + (i > 2 ? 0.065 : 0), BODEN + 0.06 + (i > 2 ? 0.11 : 0), 0.2, { rx: H });
  fass(b, 1.75, BODEN, -1.4, 1, P.holz, P.eisen);
  fass(b, 2.05, BODEN, -1.1, 0.85, P.rot, P.eisen);
  // Boot auf dem Strand, Netz, Anker
  boot(b, 1.55, BODEN + 0.02, 1.2, 0.5, { s: 0.95, farbe: P.tuerkis });
  for (const zz of [0.55, 1.5]) b.teil(zylinder(0.03, 0.04, 1.0, 6), P.holzDunkel, -2.1, BODEN + 0.5, zz);
  netz(b, [-2.1, BODEN + 0.97, 0.55], [-2.1, BODEN + 0.97, 1.5], 0.6, { vor: 0.14 });
  anker(b, -1.35, BODEN, 1.55, { ry: 0.4, s: 0.85 });
  sitzmoewe(b, 0.6, BODEN + 6.52, tz + 0.74, 0.8);
  moewe(b, 0, BODEN + 7.4, tz, 1.5, 0.65);
  moewe(b, 0, BODEN + 5.2, tz, 1.8, -0.5);
  return { rauch: [rauch], hoehe: 8.7, zeiger, anker: { turm: TURM } };
};

/** Zahnrad (Fläche in x/y) */
function zahnrad(u: Bausatz, r: number, farbe: string, zaehne = 8) {
  u.teil(zylinder(r, r, 0.05, 12), farbe, 0, 0, 0, { rx: H, metall: true });
  for (let i = 0; i < zaehne / 2; i++) u.teil(quader(r * 2.36, r * 0.3, 0.05), farbe, 0, 0, 0, { rz: (i * TAU) / zaehne, metall: true });
  u.teil(zylinder(r * 0.25, r * 0.25, 0.07, 6), P.pech, 0, 0, 0, { rx: H });
}

/** Codehaus = Schiffszimmerei und Erfinderhütte: Rumpf auf der Helling, Zahnräder, Windrad, dampfender Kessel */
const codehaus: Bauer = (b, _g, rnd) => {
  platz(b, rnd);
  const h = huette(b, { w: 2.0, d: 1.6, x: -1.0, z: -0.9, stelz: 0, wand: P.treib, h: 1.25, tuerX: -0.4, laden: P.tuerkis, tuer: P.blau, schief: -0.03, rohrX: -0.55 });
  bohlenweg(b, h.vorn + 0.4, -1.4, 0.7);
  const v = h.vorn;
  brett(b, 'WERFT & ERFINDER', -1.0, h.oben - 0.03, v + 0.07, 0, 1.5, 0.17);
  // grün glimmendes Bullauge, Zahnräder an der Wand
  fenster(b, -0.42, h.y1 + 0.8, v, 0, { w: 0.34, rund: true, rahmen: P.gold, leuchten: '#7dffd9' });
  b.lebendig(-0.9, h.y1 + 1.55, v + 0.3, (u) => zahnrad(u, 0.2, P.gold), (obj, t) => void (obj.rotation.z = t * 0.9));
  b.lebendig(-0.52, h.y1 + 1.72, v + 0.3, (u) => zahnrad(u, 0.13, P.eisen, 6), (obj, t) => void (obj.rotation.z = -t * 1.35 + 0.3));
  b.teil(quader(0.05, 0.05, 0.36), P.holzDunkel, -0.9, h.y1 + 1.55, v + 0.14);
  b.teil(quader(0.05, 0.05, 0.36), P.holzDunkel, -0.52, h.y1 + 1.72, v + 0.14);
  // Windrad mit Segeln auf dem Dach
  b.teil(zylinder(0.035, 0.05, 1.5, 6), P.holzDunkel, -0.3, h.oben + h.dachH + 0.45, -0.9);
  drehend(b, -0.3, h.oben + h.dachH + 1.15, -0.82, (u) => {
    for (let i = 0; i < 4; i++) {
      const a = i * H;
      u.teil(quader(0.03, 0.62, 0.02), P.holzDunkel, Math.sin(a) * 0.31, Math.cos(a) * 0.31, 0, { rz: -a });
      u.teil(giebel(0.26, 0.46, 0.012), P.segel, Math.sin(a) * 0.14 + Math.cos(a) * 0.1, Math.cos(a) * 0.14 - Math.sin(a) * 0.1, 0.02, { rz: -a });
    }
    u.teil(kugel(0.05, 6, 5), P.gold, 0, 0, 0.02, { metall: true });
  }, { tempo: 1.6 });
  // Kessel mit Feuer, Messingrohr in die Hütte
  b.mit(0.35, BODEN, -1.55, 0, () => {
    for (let i = 0; i < 3; i++) b.teil(kasten(0.2, 0.12, 0.14, 0.03), P.stein, Math.cos(i * 2.1) * 0.2, 0.06, Math.sin(i * 2.1) * 0.2, { ry: -i * 2.1 });
    b.teil(kugel(0.27, 10, 8), P.eisen, 0, 0.42, 0, { metall: true });
    b.teil(zylinder(0.2, 0.24, 0.06, 10), P.eisen, 0, 0.66, 0, { metall: true });
    for (let i = 0; i < 6; i++) b.teil(kugel(0.022, 5, 4), P.gold, Math.cos(i * 1.05) * 0.265, 0.45, Math.sin(i * 1.05) * 0.265, { metall: true });
    flamme(b, 0, 0.05, 0, { s: 0.7, licht: 1.3 });
    stab(b, P.gold, [-0.2, 0.6, 0.05], [-0.5, 0.95, 0.3], 0.05, { metall: true });
  });
  // Helling mit halb beplanktem Rumpf
  b.mit(0.95, BODEN, 0.45, 0.32, () => {
    for (const sx of [-0.6, 0, 0.6]) b.teil(kasten(0.14, 0.2, 1.0, 0.02), P.treib, sx, 0.1, 0);
    b.teil(quader(2.1, 0.09, 0.09), P.holzDunkel, 0, 0.26, 0);
    stab(b, P.holzDunkel, [1.02, 0.26, 0], [1.3, 1.0, 0], 0.08);
    stab(b, P.holzDunkel, [-1.02, 0.26, 0], [-1.12, 0.9, 0], 0.08);
    for (let i = 0; i < 7; i++) {
      const sx = -0.84 + i * 0.28;
      const br = 0.42 * Math.sin(((i + 0.9) / 8) * Math.PI) + 0.08;
      for (const q of [-1, 1]) {
        stab(b, P.holzHell, [sx, 0.3, 0], [sx, 0.48, q * br * 0.75], 0.04);
        stab(b, P.holzHell, [sx, 0.48, q * br * 0.75], [sx, 0.92, q * br], 0.04);
      }
    }
    // Planken an einer Seite, die oberste noch lose
    for (let k = 0; k < 3; k++) {
      const pts: V3[] = [];
      for (let i = 0; i < 7; i++) {
        const br = 0.42 * Math.sin(((i + 0.9) / 8) * Math.PI) + 0.08;
        pts.push([-0.84 + i * 0.28, 0.44 + k * 0.14, (0.75 + k * 0.08) * br + 0.02]);
      }
      for (let i = 0; i < (k === 2 ? 3 : 6); i++) stab(b, k % 2 ? P.holz : P.holzDunkel, pts[i]!, pts[i + 1]!, 0.025, { hoch: 0.13 });
    }
    // Stützen und Leiter
    for (const sx of [-0.5, 0.5]) for (const q of [-1, 1]) stab(b, P.treib, [sx, 0, q * 0.62], [sx, 0.7, q * 0.36], 0.04);
    for (const s of [-1, 1]) stab(b, P.holzHell, [-0.2 + s * 0.13, 0, -0.85], [-0.2 + s * 0.13, 1.0, -0.4], 0.03);
    for (let i = 1; i < 5; i++) b.teil(quader(0.26, 0.025, 0.025), P.holzHell, -0.2, i * 0.2, -0.85 + i * 0.09);
  });
  // Werkbank mit Bauplan, Säge, Zahnrad; der Hammer klopft von selbst
  b.mit(-1.55, BODEN, 1.3, 0.12, () => {
    b.teil(kasten(0.95, 0.07, 0.45, 0.01), P.holzHell, 0, 0.5, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(quader(0.06, 0.5, 0.06), P.holzDunkel, sx * 0.4, 0.25, sz * 0.16);
    b.teil(quader(0.8, 0.04, 0.04), P.holzDunkel, 0, 0.15, 0.16);
    b.teil(kasten(0.4, 0.008, 0.3, 0.003), P.segel, -0.2, 0.54, 0, { ry: 0.15 });
    for (let i = 0; i < 3; i++) b.teil(quader(0.26, 0.004, 0.012), P.blau, -0.2, 0.546, -0.08 + i * 0.08, { ry: 0.15 + i * 0.25, keinSchatten: true });
    b.teil(zylinder(0.08, 0.08, 0.03, 8), P.gold, 0.12, 0.55, -0.1, { metall: true });
    b.teil(kasten(0.3, 0.008, 0.08, 0.003), P.steinHell, 0.25, 0.545, 0.14, { ry: -0.3, metall: true });
    b.teil(kasten(0.1, 0.03, 0.04, 0.01), P.holzDunkel, 0.39, 0.55, 0.1, { ry: -0.3 });
    b.lebendig(0.4, 0.62, -0.1, (u) => {
      u.teil(quader(0.03, 0.26, 0.03), P.holz, 0, 0.1, 0);
      u.teil(kasten(0.14, 0.07, 0.07, 0.015), P.eisen, 0, 0.24, 0, { metall: true });
    }, (obj, t) => void (obj.rotation.z = 0.6 + Math.abs(Math.sin(t * 3.2)) * 0.9));
    b.teil(kasten(0.1, 0.03, 0.1, 0.01), P.eisen, 0.22, 0.555, -0.1, { metall: true });
  });
  // Bretterstapel, Hobelspäne, Teereimer, Fass mit Werkzeug
  for (let i = 0; i < 5; i++) b.teil(quader(1.3, 0.045, 0.2), i % 2 ? P.holzHell : P.holz, 1.5, BODEN + 0.03 + i * 0.047, -1.6 + (i % 2) * 0.04, { ry: 0.08 * (i % 3) });
  for (let i = 0; i < 6; i++) b.teil(torus(0.03, 0.008), P.holzHell, -0.9 + Math.cos(i * 2.3) * 0.25, BODEN + 0.02, 1.55 + Math.sin(i * 2.3) * 0.15, { rx: H, keinSchatten: true });
  b.teil(zylinder(0.11, 0.09, 0.18, 8), P.pech, 0.2, BODEN + 0.09, 1.55);
  stab(b, P.holzHell, [0.2, BODEN + 0.1, 1.55], [0.32, BODEN + 0.4, 1.5], 0.022);
  fass(b, 2.1, BODEN, 1.5, 1, P.holz, P.eisen);
  for (let i = 0; i < 3; i++) stab(b, P.holzHell, [2.1, BODEN + 0.2, 1.5], [2.1 + Math.cos(i * 2) * 0.16, BODEN + 0.8, 1.5 + Math.sin(i * 2) * 0.16], 0.022);
  laterne(b, -1.9, h.y1 + 1.0, v + 0.24);
  b.teil(quader(0.04, 0.04, 0.3), P.eisen, -1.9, h.y1 + 1.02, v + 0.12);
  palme(b, 2.05, -0.6, 1.0, rnd, BODEN);
  return { rauch: [V(0.35, BODEN + 0.85, -1.55), h.schlot], hoehe: h.hoehe + 0.9 };
};

/** Atelier = Tätowierer und Galionsfiguren-Schnitzer: Meerjungfrau in Arbeit, Musterbrett, Staffelei, gefärbte Tücher */
const atelier: Bauer = (b, _g, rnd) => {
  platz(b, rnd);
  const h = huette(b, { w: 2.4, d: 1.7, x: 0.35, z: -0.8, stelz: 0, wand: P.holz, h: 1.2, tuerX: -0.55, laden: P.rot, fensterX: [0.55], tuer: P.tuerkis, schief: 0.02 });
  bohlenweg(b, h.vorn + 0.4, -0.2, 0.7);
  const v = h.vorn;
  aushang(b, 'TATTOO & SCHNITZER', -0.2, h.oben + 0.4, v + 0.05, { w: 1.0, h: 0.2, ausleger: 0.45 });
  // Musterbrett: Herz, Anker, Stern
  b.mit(1.3, h.y1 + 0.62, v + 0.03, 0, () => {
    b.teil(kasten(0.42, 0.7, 0.03, 0.01), P.kalk, 0, 0, 0);
    for (const q of [-1, 1]) b.teil(kugel(0.045, 6, 5), P.rot, q * 0.035, 0.23, 0.02, { sz: 0.3 });
    b.teil(giebel(0.15, 0.1, 0.02), P.rot, 0, 0.13, 0.02, { rz: Math.PI });
    b.teil(quader(0.025, 0.2, 0.012), P.pech, 0, 0, 0.02);
    b.teil(quader(0.1, 0.022, 0.012), P.pech, 0, 0.06, 0.02);
    for (const q of [-1, 1]) b.teil(quader(0.09, 0.022, 0.012), P.pech, q * 0.035, -0.08, 0.02, { rz: q * 0.7 });
    seestern(b, 0, -0.25, 0.02, 0, 1.1, P.blau);
  });
  // Galionsfigur in Arbeit: Meerjungfrau auf dem Bock, halb bemalt
  b.mit(-1.5, BODEN, 0.95, 0.5, () => {
    for (const sx of [-0.35, 0.35]) for (const q of [-1, 1]) stab(b, P.holzDunkel, [sx, 0, q * 0.22], [sx, 0.5, q * 0.04], 0.045);
    stab(b, P.holzDunkel, [-0.55, 0.42, 0], [0.6, 0.72, 0], 0.09);
    const pts: V3[] = [[-0.5, 0.52, 0], [-0.3, 0.62, 0], [-0.08, 0.72, 0], [0.12, 0.86, 0], [0.26, 1.04, 0]];
    for (let i = 0; i < 3; i++) b.teil(kugel(0.1 + i * 0.012, 7, 5), P.tuerkis, pts[i]![0], pts[i]![1], 0, { sx: 1.4, glanz: true });
    for (const q of [-1, 1]) b.teil(giebel(0.14, 0.2, 0.03), P.tuerkis, -0.64, 0.5, q * 0.07, { rz: H + 0.3, ry: q * 0.5, glanz: true });
    b.teil(kugel(0.11, 8, 6), P.holzHell, pts[3]![0], pts[3]![1], 0, { sy: 1.4 });
    b.teil(kugel(0.085, 8, 6), P.holzHell, pts[4]![0] + 0.03, pts[4]![1] + 0.06, 0);
    b.teil(kugel(0.095, 7, 5), P.gold, pts[4]![0] - 0.02, pts[4]![1] + 0.08, 0, { sx: 1.1 });
    for (const q of [-1, 1]) {
      b.teil(kugel(0.05, 6, 4), P.gold, pts[4]![0] - 0.1, pts[4]![1] - 0.05, q * 0.06, { sy: 2 });
      stab(b, P.holzHell, [pts[3]![0], pts[3]![1] + 0.08, q * 0.1], [pts[3]![0] - 0.2, pts[3]![1] - 0.08, q * 0.14], 0.04);
    }
    // Klüpfel klopft auf den Beitel
    stab(b, P.eisen, [0.42, 0.9, 0.12], [0.3, 0.92, 0.06], 0.02, { metall: true });
    b.lebendig(0.6, 0.92, 0.2, (u) => {
      u.teil(quader(0.03, 0.2, 0.03), P.holz, 0, 0.08, 0);
      u.teil(zylinder(0.055, 0.055, 0.12, 7), P.holzHell, 0, 0.2, 0, { rz: H });
    }, (obj, t) => void (obj.rotation.z = 0.9 + Math.abs(Math.sin(t * 2.6)) * 0.7));
    for (let i = 0; i < 7; i++) b.teil(torus(0.03, 0.008), P.holzHell, -0.2 + Math.cos(i * 2.3) * 0.35, 0.02, Math.sin(i * 2.3) * 0.3, { rx: H, keinSchatten: true });
  });
  // Farbtöpfe
  [P.rot, P.blau, P.gold, P.tuerkis].forEach((f, i) => {
    b.teil(zylinder(0.065, 0.055, 0.1, 8), P.holzDunkel, -0.75 + i * 0.16, BODEN + 0.05, 1.6 - (i % 2) * 0.08);
    b.teil(zylinder(0.055, 0.055, 0.012, 8), f, -0.75 + i * 0.16, BODEN + 0.103, 1.6 - (i % 2) * 0.08);
  });
  stab(b, P.holzHell, [-0.75, BODEN + 0.1, 1.6], [-0.85, BODEN + 0.3, 1.66], 0.016);
  // Staffelei mit Seestück
  b.mit(0.35, BODEN, 1.4, -0.2, () => {
    for (const s of [-1, 1]) stab(b, P.holzHell, [s * 0.24, 0, 0.08], [s * 0.1, 1.15, 0], 0.035);
    stab(b, P.holzHell, [0, 0, -0.32], [0, 1.1, 0], 0.035);
    b.teil(quader(0.6, 0.035, 0.06), P.holzHell, 0, 0.42, 0.06);
    b.teil(kasten(0.62, 0.5, 0.03, 0.01), P.kalk, 0, 0.7, 0.05, { rx: -0.1 });
    b.teil(quader(0.56, 0.2, 0.01), P.wasser, 0, 0.57, 0.082, { rx: -0.1 });
    b.teil(zylinder(0.07, 0.07, 0.01, 10), P.gold, 0.14, 0.82, 0.056, { rx: H - 0.1 });
    b.teil(kasten(0.16, 0.05, 0.01, 0.004), P.pech, -0.1, 0.69, 0.07);
    b.teil(giebel(0.12, 0.16, 0.01), P.rot, -0.1, 0.72, 0.07);
  });
  // Tätowier-Ecke unter einem Sonnensegel
  for (const [sx, sz] of [[1.15, 0.35], [2.1, 0.35], [1.15, 1.5], [2.1, 1.5]] as const) b.teil(zylinder(0.025, 0.035, sz > 1 ? 1.2 : 1.5, 6), P.holzDunkel, sx, BODEN + (sz > 1 ? 0.6 : 0.75), sz);
  for (let i = 0; i < 4; i++) b.teil(kasten(0.27, 0.03, 1.25, 0.01), i % 2 ? P.tuerkis : P.segel, 1.22 + i * 0.27, BODEN + 1.37 - Math.sin(((i + 0.5) / 4) * Math.PI) * 0.05, 0.92, { rx: 0.25, name: 'dach2' });
  fass(b, 1.45, BODEN, 0.9, 0.85, P.holz, P.eisen);
  b.teil(kasten(0.4, 0.05, 0.3, 0.01), P.holzHell, 1.9, BODEN + 0.42, 1.1);
  for (const q of [-1, 1]) b.teil(quader(0.04, 0.42, 0.26), P.holzDunkel, 1.9 + q * 0.15, BODEN + 0.21, 1.1);
  for (let i = 0; i < 3; i++) b.teil(zylinder(0.03, 0.03, 0.06, 6), [P.pech, P.blau, P.rot][i]!, 1.8 + i * 0.09, BODEN + 0.475, 1.05);
  stab(b, P.gold, [1.85, BODEN + 0.46, 1.2], [2.0, BODEN + 0.48, 1.18], 0.012, { metall: true });
  // gefärbte Tücher an der Leine
  b.teil(zylinder(0.03, 0.04, 1.5, 6), P.holzDunkel, -2.12, BODEN + 0.75, -0.6);
  seil(b, [-0.85, h.y1 + 1.1, -0.6], [-2.12, BODEN + 1.45, -0.6], { hang: 0.06 });
  wehend(b, -1.5, BODEN + 1.38, -0.6, (u) => {
    [P.rot, P.gold, P.tuerkis].forEach((f, i) => u.teil(kasten(0.3, 0.42 - i * 0.06, 0.01, 0.004), f, -0.36 + i * 0.36, -0.22 + i * 0.03, 0));
  }, { staerke: 0.22, tempo: 1.6 });
  // geschnitzter Pfahl mit Gesicht und ein Papagei, der zusieht
  b.mit(-2.05, BODEN, 0.1, 0.4, () => {
    b.teil(kasten(0.3, 1.1, 0.28, 0.06), P.holz, 0, 0.55, 0);
    for (const q of [-1, 1]) b.teil(kugel(0.05, 6, 5), P.kalk, q * 0.07, 0.85, 0.13);
    for (const q of [-1, 1]) b.teil(kugel(0.02, 5, 4), P.pech, q * 0.07, 0.85, 0.175);
    b.teil(kasten(0.2, 0.08, 0.04, 0.02), P.rot, 0, 0.6, 0.14);
    b.teil(kasten(0.07, 0.2, 0.08, 0.02), P.holzDunkel, 0, 0.75, 0.15);
    b.teil(kasten(0.38, 0.08, 0.32, 0.02), P.holzDunkel, 0, 1.12, 0);
    for (let i = 0; i < 3; i++) b.teil(kegel(0.04, 0.2, 4), [P.rot, P.gold, P.tuerkis][i]!, -0.1 + i * 0.1, 1.26, 0, { flach: true });
  });
  papagei(b, 1.15, BODEN + 1.5, 0.35, -0.6, P.tuerkis, P.gold);
  laterne(b, 0.9, h.y1 + 1.02, v + 0.24);
  b.teil(quader(0.04, 0.04, 0.3), P.eisen, 0.9, h.y1 + 1.04, v + 0.12);
  palme(b, -1.9, -1.7, 0.95, rnd, BODEN);
  return { rauch: [h.schlot], hoehe: h.hoehe };
};

/** das Piratenschiff (Bug nach +x, Kiel bei y = 0) */
function piratenschiff(u: Bausatz) {
  // Rumpf mit rotem Gang, Kanonenluken
  u.teil(kasten(2.0, 0.5, 0.8, 0.14), P.holz, -0.1, 0.22, 0);
  bug(u, 0.9, 0.22, 0, 0.8, 0.75, 0.5, P.holz);
  u.teil(kasten(2.02, 0.08, 0.83, 0.02), P.rot, -0.1, 0.34, 0);
  bug(u, 0.91, 0.34, 0, 0.83, 0.78, 0.08, P.rot);
  u.teil(kasten(2.05, 0.1, 0.86, 0.03), P.holzDunkel, -0.1, 0.5, 0);
  bug(u, 0.92, 0.5, 0, 0.86, 0.8, 0.1, P.holzDunkel);
  u.teil(kasten(1.9, 0.03, 0.74, 0.01), P.holzHell, -0.1, 0.55, 0);
  for (const q of [-1, 1]) for (let i = 0; i < 4; i++) {
    u.teil(kasten(0.11, 0.1, 0.03, 0.01), P.pech, -0.55 + i * 0.36, 0.24, q * 0.405);
    u.teil(zylinder(0.025, 0.03, 0.08, 6), P.eisen, -0.55 + i * 0.36, 0.24, q * 0.43, { rx: H, metall: true });
  }
  // Achterkastell mit Heckfenstern und Laternen, Vorschiff
  u.teil(kasten(0.72, 0.44, 0.86, 0.04), P.holzDunkel, -0.8, 0.76, 0);
  u.teil(kasten(0.76, 0.05, 0.9, 0.02), P.gold, -0.8, 0.99, 0);
  for (let i = -1; i <= 1; i++) fenster(u, -1.16, 0.78, i * 0.24, -H, { w: 0.16, h: 0.2, rahmen: P.gold });
  for (const q of [-1, 1]) {
    fenster(u, -0.8, 0.78, q * 0.43, q > 0 ? 0 : Math.PI, { w: 0.3, h: 0.2, rahmen: P.gold, kreuz: true });
    u.teil(quader(0.74, 0.03, 0.03), P.holz, -0.8, 1.2, q * 0.42);
    for (let i = 0; i < 4; i++) u.teil(quader(0.025, 0.2, 0.025), P.holz, -1.1 + i * 0.2, 1.1, q * 0.42);
    u.teil(kasten(0.07, 0.11, 0.07, 0.02), P.lampe, -1.2, 1.2, q * 0.3, { leuchten: '#ffb347' });
    u.teil(kegel(0.06, 0.05, 6), P.eisen, -1.2, 1.29, q * 0.3);
    u.licht(-1.2, 1.2, q * 0.3, 1.4);
  }
  u.teil(kasten(0.06, 0.6, 0.2, 0.02), P.holzDunkel, -1.14, 0.2, 0);
  u.mit(-0.62, 1.22, 0, H, () => steuerrad(u, 0, 0, 0, 0.11));
  u.teil(kasten(0.46, 0.18, 0.72, 0.04), P.holzDunkel, 0.72, 0.63, 0);
  // Bugspriet mit goldener Galionsfigur, Anker
  stab(u, P.holzDunkel, [1.2, 0.62, 0], [2.1, 0.98, 0], 0.05);
  u.teil(kugel(0.07, 7, 5), P.gold, 1.63, 0.5, 0, { sx: 1.5, metall: true });
  u.teil(kugel(0.05, 6, 5), P.gold, 1.72, 0.58, 0, { metall: true });
  anker(u, 1.25, 0.2, 0.36, { s: 0.45, neig: 0.1, ry: 0.2 });
  // drei Masten, Rahen, Segel (das größte trägt den Totenkopf)
  const mast = (x: number, y0: number, hh: number, segel: [number, number, number][], name: string) => {
    u.teil(zylinder(0.03, 0.05, hh, 6), P.holzDunkel, x, y0 + hh / 2, 0);
    for (const [sy, sh, sw] of segel) {
      u.teil(quader(0.04, 0.04, sw + 0.16), P.holzDunkel, x, y0 + sy + sh / 2, 0);
      u.teil(kasten(0.05, sh, sw, 0.02), P.segel, x + 0.07, y0 + sy, 0, { name, rz: -0.07 });
      u.teil(kasten(0.05, sh * 0.7, sw * 0.8, 0.02), P.segel, x + 0.11, y0 + sy - sh * 0.05, 0, { name, rz: -0.07 });
      for (const q of [-1, 1]) stab(u, P.tau, [x + 0.08, y0 + sy - sh / 2, q * sw * 0.48], [x - 0.25, y0 + sy - sh / 2 - 0.25, q * 0.4], 0.01, { keinSchatten: true });
    }
    for (const q of [-1, 1]) for (const k of [-1, 1]) stab(u, P.tau, [x, y0 + hh * 0.85, 0], [x + k * 0.22, 0.56, q * 0.42], 0.01, { keinSchatten: true });
  };
  mast(0.05, 0.5, 2.75, [[1.0, 0.85, 1.25], [1.85, 0.6, 0.95]], 'dach');
  mast(0.78, 0.6, 2.1, [[0.85, 0.7, 1.05], [1.55, 0.45, 0.75]], 'dach2');
  mast(-0.78, 0.98, 1.55, [[0.75, 0.6, 0.8]], 'dach2');
  u.mit(0.19, 1.5, 0, H, () => totenkopf(u, 0, 0, 0, 3.4, P.pech, P.segel));
  u.teil(zylinder(0.13, 0.1, 0.13, 8), P.holzDunkel, 0.05, 2.85, 0);
  seil(u, [2.1, 0.98, 0], [0.78, 2.7, 0], { hang: 0.05, n: 3 });
  seil(u, [0.78, 2.7, 0], [0.05, 3.25, 0], { hang: 0.03, n: 2 });
  seil(u, [0.05, 3.25, 0], [-0.78, 2.53, 0], { hang: 0.03, n: 2 });
  seil(u, [-0.78, 2.53, 0], [-1.18, 1.2, 0], { hang: 0.05, n: 3 });
  // Fässer an Deck
  fass(u, 0.4, 0.56, 0.18, 0.6, P.holz, P.eisen);
  fass(u, -0.25, 0.56, -0.2, 0.6, P.holz, P.eisen);
  // die schwarze Flagge am Großmast
  u.teil(zylinder(0.012, 0.012, 0.3, 4), P.holzDunkel, 0.05, 3.38, 0);
  wehend(u, 0.05, 3.42, 0, (f) => {
    f.teil(kasten(0.4, 0.24, 0.012, 0.004), P.pech, -0.21, 0, 0);
    totenkopf(f, -0.21, 0, 0, 0.75, P.kalk, P.pech);
  }, { achse: 'y', staerke: 0.3, tempo: 2.2 });
}

/** Hafen: Kai und Steg, im Becken wippt das Piratenschiff; Ladebaum, Beiboot, Boje, Teerkessel */
const hafen: Bauer = (b) => {
  b.teil(kasten(PLATZ, 0.14, PLATZ, 0.05), P.holzDunkel, 0, 0.07, 0);
  b.teil(kasten(PLATZ - 0.1, 0.16, PLATZ - 0.1, 0.04), P.treib, 0, 0.08, 0);
  // Becken hinten, Kai aus Bohlen vorn
  b.teil(quader(PLATZ - 0.6, 0.02, 3.0), P.wasser, 0, 0.172, -0.7, { glanz: true, keinSchatten: true });
  for (let i = 0; i < 9; i++) b.teil(quader(0.3 + (i % 3) * 0.12, 0.004, 0.03), P.kalk, -1.9 + ((i * 1.37) % 3.8), 0.184, -2.0 + ((i * 0.83) % 2.6), { keinSchatten: true, transparent: 0.6 });
  b.teil(kasten(PLATZ - 0.6, 0.24, 1.45, 0.03), P.holz, 0, 0.12, 1.45);
  for (let i = -9; i <= 9; i++) b.teil(quader(0.014, 0.006, 1.42), P.holzDunkel, i * 0.235, 0.243, 1.45, { keinSchatten: true });
  b.teil(kasten(PLATZ - 0.5, 0.14, 0.16, 0.03), P.holzDunkel, 0, 0.23, 0.74);
  for (let i = -4; i <= 4; i++) b.teil(zylinder(0.06, 0.07, 0.4, 6), P.holzDunkel, i * 0.55, 0.14, 0.66);
  // Steg ins Becken
  b.teil(kasten(0.75, 0.07, 1.9, 0.015), P.holz, -1.7, BODEN + 0.1, -0.25);
  for (let i = 0; i < 9; i++) b.teil(quader(0.75, 0.074, 0.014), P.holzDunkel, -1.7, BODEN + 0.1, -1.15 + i * 0.21, { keinSchatten: true });
  for (const pz of [0.5, -0.3, -1.15]) for (const s of [-1, 1]) {
    b.teil(zylinder(0.055, 0.06, 0.75, 6), P.holzDunkel, -1.7 + s * 0.34, BODEN + 0.2, pz);
    b.teil(zylinder(0.065, 0.065, 0.05, 6), P.tau, -1.7 + s * 0.34, BODEN + 0.5, pz);
  }
  seil(b, [-2.04, BODEN + 0.55, 0.5], [-2.04, BODEN + 0.55, -0.3], { hang: 0.1, n: 4 });
  seil(b, [-2.04, BODEN + 0.55, -0.3], [-2.04, BODEN + 0.55, -1.15], { hang: 0.1, n: 4 });
  b.teil(zylinder(0.03, 0.04, 1.2, 6), P.holzDunkel, -1.36, BODEN + 0.7, -1.15);
  b.teil(quader(0.26, 0.035, 0.035), P.holzDunkel, -1.26, BODEN + 1.28, -1.15);
  laterne(b, -1.16, BODEN + 1.27, -1.15);
  // das Schiff wippt und schaukelt
  wippend(b, 0.5, 0.16, -1.0, (u) => piratenschiff(u), { hub: 0.035, tempo: 0.9, schaukel: 0.035, ry: 0.1 });
  // Beiboot am Steg, Boje
  wippend(b, -1.02, 0.14, 0.2, (u) => boot(u, 0, 0, 0, 0, { s: 0.75, farbe: P.tuerkis, ruder: false }), { hub: 0.02, tempo: 1.4, schaukel: 0.06, ry: 1.4 });
  wippend(b, 1.9, 0.16, 0.25, (u) => {
    u.teil(kegel(0.11, 0.26, 8), P.rot, 0, 0.13, 0);
    u.teil(zylinder(0.115, 0.115, 0.05, 8), P.kalk, 0, 0.05, 0);
    u.teil(zylinder(0.008, 0.008, 0.16, 4), P.eisen, 0, 0.32, 0);
  }, { hub: 0.025, tempo: 1.7, schaukel: 0.15 });
  // Ladebaum mit pendelnder Last
  b.teil(kasten(0.4, 0.1, 0.4, 0.02), P.holzDunkel, 1.75, 0.29, 1.15);
  b.teil(zylinder(0.05, 0.07, 1.9, 6), P.holzDunkel, 1.75, 0.24 + 0.95, 1.15);
  stab(b, P.holz, [1.75, 1.4, 1.15], [0.95, 2.25, 0.75], 0.07);
  stab(b, P.tau, [1.75, 2.15, 1.15], [0.95, 2.25, 0.75], 0.014, { keinSchatten: true });
  for (const q of [-1, 1]) stab(b, P.holz, [1.75 + q * 0.3, 0.26, 1.15 + 0.3], [1.75, 1.0, 1.15], 0.045);
  pendelnd(b, 0.95, 2.22, 0.75, (u) => {
    u.teil(zylinder(0.008, 0.008, 0.9, 4), P.tau, 0, -0.45, 0);
    u.teil(kugel(0.2, 8, 6), P.tau, 0, -1.02, 0, { sy: 0.9 });
    fass(u, -0.06, -1.2, 0, 0.6, P.holz, P.eisen);
    u.teil(kasten(0.2, 0.18, 0.2, 0.02), P.holzHell, 0.08, -1.12, 0.03);
  }, { winkel: 0.08, tempo: 0.8 });
  // Kai: Poller mit Tau, Fässer, Kisten, Fischkiste, Netz, Anker, Teerkessel
  for (const fx of [-0.9, 0.35, 1.35]) {
    b.teil(zylinder(0.07, 0.09, 0.3, 8), P.eisen, fx, 0.24 + 0.15, 0.95, { metall: true });
    b.teil(zylinder(0.1, 0.1, 0.04, 8), P.eisen, fx, 0.24 + 0.31, 0.95, { metall: true });
    b.teil(torus(0.095, 0.022), P.tau, fx, 0.24 + 0.14, 0.95, { rx: H });
  }
  sitzmoewe(b, 0.35, 0.24 + 0.33, 0.95, 1.2);
  fass(b, -0.35, 0.24, 1.45, 1, P.holz, P.eisen);
  fass(b, -0.05, 0.24, 1.65, 0.9, P.holzHell, P.eisen);
  fass(b, -0.2, 0.58, 1.55, 0.75, P.holz, P.eisen);
  kiste(b, 0.55, 0.24, 1.6, 1.1, P.holzHell, 0.2);
  kiste(b, 0.9, 0.24, 1.4, 0.95, P.holz, 0.7);
  b.teil(kasten(0.4, 0.1, 0.3, 0.02), P.holzHell, -1.3, 0.29, 1.55, { ry: 0.3 });
  for (let i = 0; i < 4; i++) fisch(b, -1.36 + (i % 2) * 0.12, 0.36, 1.5 + Math.floor(i / 2) * 0.1, { ry: 0.3, s: 1.2 });
  taurolle(b, 1.2, 0.24, 1.72, 1.1);
  anker(b, -2.05, 0.24, 1.55, { ry: 0.3, s: 1.05 });
  for (const zz of [1.1, 1.8]) b.teil(zylinder(0.03, 0.04, 1.0, 6), P.holzDunkel, 2.15, 0.24 + 0.5, zz);
  netz(b, [2.15, 1.2, 1.1], [2.15, 1.2, 1.8], 0.6, { vor: -0.12 });
  b.mit(-0.75, 0.24, 1.15, 0, () => {
    for (let i = 0; i < 3; i++) stab(b, P.eisen, [Math.cos(i * 2.1) * 0.22, 0, Math.sin(i * 2.1) * 0.22], [0, 0.62, 0], 0.025);
    b.teil(kugel(0.16, 8, 6), P.pech, 0, 0.3, 0, { sy: 0.85 });
    b.teil(zylinder(0.14, 0.14, 0.02, 8), P.eisen, 0, 0.4, 0);
    flamme(b, 0, 0.02, 0, { s: 0.55, licht: 1.2 });
  });
  brett(b, 'HAFEN', -1.7, BODEN + 1.25, 0.72, 0, 0.7, 0.24);
  for (const s of [-1, 1]) b.teil(quader(0.05, 1.2, 0.05), P.holzDunkel, -1.7 + s * 0.3, BODEN + 0.6, 0.7);
  b.mit(-1.7, BODEN + 1.52, 0.72, 0, () => totenkopf(b, 0, 0, 0, 1.3));
  moewe(b, 0.5, 4.0, -1.0, 1.4, 0.7);
  moewe(b, 0.2, 3.3, -0.6, 2.0, -0.55);
  return { rauch: [V(-0.75, 0.9, 1.15)], hoehe: 4.0 };
};

/** E284: Schachhaus = gestrandeter Schiffsbug als Klubhaus: Springer als Galionsfigur, Ausguck in Form der Turm-Figur, Partie auf einem Fass */
const schachhaus: Bauer = (b, _g, rnd) => {
  platz(b, rnd);
  const hell = P.kalk;
  const dunkel = P.pech;
  // Rumpf (Bug nach +x), liegt im Sand; die Bordwand ist die Hauswand
  const rx = -0.55;
  const rz = -1.0;
  const rw = 2.3;
  const rd = 1.3;
  const rh = 1.05;
  const yd = BODEN + rh; // Deck
  b.teil(kasten(rw, rh, rd, 0.12), P.holz, rx, BODEN + rh / 2, rz);
  bug(b, rx + rw / 2, BODEN + rh / 2, rz, rd, 1.0, rh, P.holz);
  b.teil(kasten(rw + 0.02, 0.1, rd + 0.03, 0.02), P.rot, rx, BODEN + 0.62, rz);
  bug(b, rx + rw / 2 + 0.01, BODEN + 0.62, rz, rd + 0.03, 1.02, 0.1, P.rot);
  b.teil(kasten(rw + 0.04, 0.1, rd + 0.06, 0.03), P.holzDunkel, rx, yd, rz);
  bug(b, rx + rw / 2 + 0.02, yd, rz, rd + 0.06, 1.04, 0.1, P.holzDunkel);
  for (let i = 1; i < 6; i++) b.teil(quader(rw, 0.012, 0.012), P.holzDunkel, rx, BODEN + i * 0.17, rz + rd / 2 + 0.002, { keinSchatten: true });
  // Schachbrett-Band am Bug statt Namen
  for (let i = 0; i < 12; i++) for (let r = 0; r < 2; r++) b.teil(quader(0.1, 0.09, 0.012), (i + r) % 2 ? dunkel : hell, rx - 1.0 + i * 0.1, BODEN + 0.84 - r * 0.09, rz + rd / 2 + 0.01, { keinSchatten: true });
  const vorn = rz + rd / 2;
  tuer(b, rx + 0.55, vorn, 0, P.tuerkis, { w: 0.44, h: 0.8, rahmen: P.holzHell, beschlag: P.eisen, stufen: 1, stufe: P.treib });
  for (const fx of [-0.75, -0.2]) bullauge(b, rx + fx, BODEN + 0.42, vorn, 0, 0.24);
  bullauge(b, rx + rw / 2 + 0.35, BODEN + 0.5, rz + 0.25, 0.5, 0.2);
  bohlenweg(b, vorn + 0.35, rx + 0.55, 0.6);
  // Deck: Reling, Kajüte mit Strohdach und Ofenrohr
  for (let i = 0; i < 9; i++) for (const q of [-1, 1]) b.teil(quader(0.03, 0.22, 0.03), P.holzDunkel, rx - rw / 2 + 0.1 + i * ((rw - 0.2) / 8), yd + 0.16, rz + q * (rd / 2 - 0.04));
  for (const q of [-1, 1]) b.teil(quader(rw - 0.1, 0.035, 0.04), P.holzDunkel, rx, yd + 0.28, rz + q * (rd / 2 - 0.04));
  const kx = rx - 0.5;
  plankenwand(b, 1.05, 0.62, 0.85, P.treib, { x: kx, z: rz - 0.05, y0: yd + 0.05 });
  fensterLaden(b, kx, yd + 0.38, rz - 0.05 + 0.425, 0, P.rot, 0.26, 0.28);
  strohdach(b, 1.05, 0.85, 0.42, yd + 0.67, { x: kx, z: rz - 0.05, giebel: P.treib, u: 0.18 });
  const rohr = ofenrohr(b, kx + 0.32, yd + 0.75, rz - 0.3, 0.55);
  // Mast mit Ausguck in Form der Turm-Figur, oben weht die Flagge
  const mx = rx + 0.6;
  b.teil(zylinder(0.05, 0.07, 2.1, 7), P.holzDunkel, mx, yd + 1.05, rz);
  b.mit(mx, yd + 1.55, rz, 0, () => {
    b.teil(zylinder(0.36, 0.24, 0.1, 12), P.holzDunkel, 0, 0, 0);
    b.teil(zylinder(0.27, 0.32, 0.42, 12), P.holzHell, 0, 0.26, 0);
    for (const yy of [0.12, 0.4]) b.teil(zylinder(0.3, 0.3, 0.03, 12), P.eisen, 0, yy, 0);
    b.teil(zylinder(0.38, 0.28, 0.12, 12), P.holzHell, 0, 0.53, 0);
    b.teil(zylinder(0.34, 0.34, 0.03, 12), P.rot, 0, 0.6, 0, { name: 'dach2' });
    for (let k = 0; k < 6; k++) {
      const a = (k * TAU) / 6;
      b.teil(quader(0.15, 0.14, 0.08), P.holzHell, Math.cos(a) * 0.32, 0.68, Math.sin(a) * 0.32, { ry: -a });
    }
  });
  b.teil(zylinder(0.012, 0.012, 0.35, 4), P.holzDunkel, mx, yd + 2.25, rz);
  wehend(b, mx, yd + 2.38, rz, (f) => {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) f.teil(quader(0.1, 0.08, 0.012), (i + j) % 2 ? P.pech : P.kalk, -0.06 - i * 0.1, -0.04 - j * 0.08, 0);
  }, { achse: 'y', staerke: 0.3, tempo: 2.2 });
  seil(b, [mx, yd + 1.5, rz], [rx + rw / 2 + 1.0, yd + 0.3, rz], { hang: 0.05, n: 3 });
  seil(b, [mx, yd + 1.5, rz], [rx - rw / 2 + 0.05, yd + 0.3, rz], { hang: 0.05, n: 3 });
  // Bugspriet; darunter als Galionsfigur ein großer goldener Springer
  const bx = rx + rw / 2 + 1.0;
  stab(b, P.holzDunkel, [bx - 0.3, yd - 0.05, rz], [bx + 0.45, yd + 0.35, rz], 0.06);
  b.teil(kasten(0.36, 0.12, 0.36, 0.03), P.holzDunkel, bx + 0.1, BODEN + 0.06, rz);
  schachfigur(b, 'springer', bx + 0.1, BODEN + 0.12, rz, P.gold, 2.2, H);
  // Schanzkleid-Laterne über der Tür
  laterne(b, rx + 0.95, yd - 0.12, vorn + 0.2);
  b.teil(quader(0.04, 0.04, 0.24), P.eisen, rx + 0.95, yd - 0.1, vorn + 0.1);
  // Partie auf dem Fass: Brett als Deckel, zwei kleine Fässer als Hocker, die Sanduhr dreht sich
  const tx = 0.75;
  const tz = 1.05;
  fass(b, tx, BODEN, tz, 2.0, P.holz, P.eisen);
  const ty = BODEN + 0.69;
  b.teil(kasten(0.56, 0.04, 0.56, 0.01), P.holzDunkel, tx, ty, tz);
  const f = 0.06;
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) b.teil(quader(f, 0.012, f), (i + j) % 2 ? P.holzDunkel : P.segel, tx - 0.21 + i * f, ty + 0.026, tz - 0.21 + j * f, { keinSchatten: true });
  for (const [art, i, j, fa] of [['koenig', 6, 7, hell], ['turm', 5, 7, hell], ['springer', 2, 5, hell], ['dame', 3, 4, hell], ['bauer', 6, 6, hell], ['koenig', 1, 0, dunkel], ['turm', 0, 0, dunkel], ['laeufer', 4, 2, dunkel], ['bauer', 2, 1, dunkel]] as const)
    schachfigur(b, art, tx - 0.21 + i * f, ty + 0.032, tz - 0.21 + j * f, fa, 0.18, fa === dunkel ? Math.PI : 0);
  for (const s of [-1, 1]) fass(b, tx + s * 0.62, BODEN, tz + s * 0.05, 1.1, P.holzHell, P.eisen);
  papagei(b, tx + 0.62, BODEN + 0.38, tz + 0.05, Math.PI, P.rot, P.blau);
  // Sanduhr statt Schachuhr
  drehend(b, tx + 0.36, ty + 0.13, tz + 0.2, (u) => {
    for (const q of [-1, 1]) u.teil(kegel(0.045, 0.08, 7), P.segel, 0, q * 0.045, 0, { rz: q > 0 ? Math.PI : 0, transparent: 0.75 });
    for (const q of [-1, 1]) u.teil(zylinder(0.055, 0.055, 0.015, 7), P.holzDunkel, 0, q * 0.09, 0);
    u.teil(kegel(0.03, 0.035, 6), P.gold, 0, -0.06, 0);
  }, { achse: 'z', tempo: 0.6 });
  b.teil(kasten(0.18, 0.04, 0.12, 0.01), P.holzDunkel, tx + 0.36, ty + 0.02, tz + 0.2);
  // geschlagene Figuren liegen im Sand, Schatztruhe, Taurolle, Fackel, Palme
  b.teil(zylinder(0.035, 0.06, 0.1, 8), dunkel, tx - 0.15, BODEN + 0.03, tz + 0.6, { rz: H });
  b.teil(zylinder(0.035, 0.06, 0.1, 8), hell, tx + 0.25, BODEN + 0.03, tz + 0.58, { rz: H, ry: 0.8 });
  truhe(b, -1.55, BODEN, 0.75, 0.4, { s: 0.9, offen: true });
  taurolle(b, -0.35, BODEN, 0.85, 1.1);
  fackel(b, 1.95, BODEN, 0.35, 1.0);
  palme(b, -2.0, 1.75, 0.85, rnd, BODEN);
  return { rauch: [rohr], hoehe: yd + 2.6 };
};

/** Hängematte zwischen zwei Punkten */
function haengematte(b: Bausatz, a: V3, c: V3, farbe = P.segel) {
  const pts = seil(b, a, c, { hang: 0.3, n: 6, dick: 0.02 });
  const ry = -Math.atan2(c[2] - a[2], c[0] - a[0]);
  const l = Math.hypot(c[0] - a[0], c[2] - a[2]) / 6;
  for (let i = 1; i < 5; i++) {
    const p = pts[i]!;
    const n = pts[i + 1]!;
    b.mit((p[0] + n[0]) / 2, (p[1] + n[1]) / 2 - 0.01, (p[2] + n[2]) / 2, ry, () => b.teil(quader(l + 0.02, 0.02, 0.4), i % 2 ? farbe : P.rot, 0, 0, 0, { rz: Math.atan2(n[1] - p[1], l) }));
  }
}

/** Jedes weitere Gebäude: Pfahlhütte, Rumpfhaus, Segelzelt, Rundhütte oder schiefes Doppelhaus (fest aus rnd) */
const haus: Bauer = (b, g, rnd) => {
  platz(b, rnd);
  const art = Math.floor(rnd() * 5);
  const laden = [P.tuerkis, P.rot, P.blau, P.gold][Math.floor(rnd() * 4)]!;
  const wand = [P.holz, P.holzHell, P.treib, P.kalk][Math.floor(rnd() * 4)]!;
  const fuge = wand === P.kalk ? P.steinHell : wand === P.holzHell ? P.holz : P.holzDunkel;
  let hoehe = 3;
  let rauch = V(0, 2, 0);
  if (art === 0) {
    // Pfahlhütte mit Hängematte darunter
    const st = 0.5 + rnd() * 0.25;
    const h = huette(b, { w: 2.4 + rnd() * 0.4, d: 1.8, z: -0.75, stelz: st, wand, fuge, laden, fensterX: [0.7], tuerX: -0.45, schief: (rnd() - 0.5) * 0.07 });
    bohlenweg(b, h.vorn + 0.2 + (Math.ceil((st + 0.09) / 0.16)) * 0.17, -0.45, 0.7);
    laterne(b, 0.25, h.y1 + 1.0, h.vorn + 0.22);
    b.teil(quader(0.04, 0.04, 0.26), P.eisen, 0.25, h.y1 + 1.02, h.vorn + 0.12);
    boot(b, 1.6, BODEN + 0.02, 1.25, 0.4 + rnd(), { s: 0.9, farbe: laden === P.gold ? P.blau : laden });
    hoehe = h.hoehe;
    rauch = h.schlot;
  } else if (art === 1) {
    // Rumpfhaus: ein kieloben liegendes Boot als Dach
    const f = [P.blau, P.rot, P.tuerkis, P.holzDunkel][Math.floor(rnd() * 4)]!;
    const f2 = dunkler(f, 0.05);
    const mz = -0.7;
    const y1 = BODEN + 0.14;
    b.teil(kasten(2.56, 0.16, 1.86, 0.04), P.stein, -0.2, BODEN + 0.07, mz);
    plankenwand(b, 2.4, 1.1, 1.7, wand, { x: -0.2, z: mz, y0: y1, fuge });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(quader(0.09, 1.14, 0.09), P.holzDunkel, -0.2 + sx * 1.2, y1 + 0.57, mz + sz * 0.85);
    const ry = y1 + 1.1;
    b.teil(kasten(2.6, 0.34, 2.1, 0.1), f, -0.2, ry + 0.17, mz, { name: 'dach' });
    bug(b, 1.1, ry + 0.17, mz, 2.1, 0.95, 0.34, f, 1, 'dach');
    b.teil(kasten(2.64, 0.06, 2.14, 0.02), P.kalk, -0.2, ry + 0.05, mz);
    bug(b, 1.12, ry + 0.05, mz, 2.14, 0.97, 0.06, P.kalk);
    b.teil(kasten(2.4, 0.32, 1.6, 0.14), f2, -0.25, ry + 0.47, mz, { name: 'dach2' });
    bug(b, 0.95, ry + 0.47, mz, 1.6, 0.8, 0.32, f2, 1, 'dach2');
    b.teil(kasten(2.1, 0.28, 1.0, 0.13), f, -0.3, ry + 0.73, mz, { name: 'dach' });
    bug(b, 0.75, ry + 0.73, mz, 1.0, 0.6, 0.28, f, 1, 'dach');
    b.teil(kasten(2.9, 0.1, 0.09, 0.03), P.holzDunkel, -0.15, ry + 0.9, mz);
    for (const s of [-1, 1]) b.teil(zylinder(0.045, 0.055, 1.1, 6), P.holzDunkel, 1.7, y1 + 0.55, mz + s * 0.35);
    tuer(b, -0.75, mz + 0.85, 0, P.holzDunkel, { w: 0.46, h: 0.82, rahmen: P.holzHell, beschlag: P.eisen, y0: y1, stufe: P.treib });
    fensterLaden(b, 0.2, y1 + 0.62, mz + 0.85, 0, laden);
    for (const s of [-1, 1]) bullauge(b, -0.2 + s * 1.2, y1 + 0.68, mz, s * H, 0.28);
    fenster(b, -0.2, y1 + 0.62, mz - 0.85, Math.PI, { w: 0.3, h: 0.36, rahmen: P.holzDunkel, kreuz: true });
    bohlenweg(b, mz + 1.25, -0.75, 0.7);
    laterne(b, 1.45, ry - 0.02, mz + 0.5);
    fass(b, 1.5, BODEN, mz + 0.1, 1, P.holz, P.eisen);
    rauch = ofenrohr(b, -0.9, ry + 0.8, mz - 0.2, 0.55);
    hoehe = ry + 1.6;
  } else if (art === 2) {
    // Segelzelt: Bretterwände, in der Mitte ein Mast, das Segel als Dach abgespannt
    const mz = -0.7;
    const y1 = BODEN + 0.14;
    b.teil(kasten(2.66, 0.16, 1.86, 0.04), P.stein, 0, BODEN + 0.07, mz);
    plankenwand(b, 2.5, 0.95, 1.7, wand, { z: mz, y0: y1, fuge });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(quader(0.09, 1.0, 0.09), P.holzDunkel, sx * 1.25, y1 + 0.5, mz + sz * 0.85);
    b.teil(zylinder(0.045, 0.06, 3.3, 6), P.holzDunkel, 0, BODEN + 1.65, mz);
    b.teil(quader(2.9, 0.06, 0.06), P.holzDunkel, 0, y1 + 2.0, mz);
    const L = Math.hypot(1.35, 1.05);
    const a = Math.atan2(1.05, 1.35);
    for (const s of [-1, 1]) {
      b.teil(kasten(2.8, 0.04, L, 0.015), P.segel, 0, y1 + 2.0 - 0.525, mz + s * 0.675, { rx: s * a, name: 'dach' });
      for (let i = -2; i <= 2; i++) b.teil(quader(0.02, 0.045, L), i % 2 ? P.rot : P.tau, i * 0.56, y1 + 2.0 - 0.525, mz + s * 0.675, { rx: s * a, name: 'dach2' });
      for (const sx of [-1, 1]) stab(b, P.tau, [sx * 1.4, y1 + 0.95, mz + s * 1.35], [sx * 1.75, BODEN, mz + s * 1.75], 0.014, { keinSchatten: true });
    }
    for (const sx of [-1, 1]) b.teil(giebel(1.7, 1.0, 0.05), wand, sx * 1.22, y1 + 0.95, mz, { ry: H });
    tuer(b, 0.5, mz + 0.85, 0, P.holzDunkel, { w: 0.46, h: 0.8, rahmen: P.holzHell, beschlag: P.eisen, y0: y1, stufe: P.treib });
    fensterLaden(b, -0.55, y1 + 0.55, mz + 0.85, 0, laden, 0.3, 0.34);
    for (const s of [-1, 1]) fenster(b, s * 1.25, y1 + 0.55, mz, s * H, { w: 0.3, h: 0.34, rahmen: P.holzDunkel, kreuz: true });
    fenster(b, 0, y1 + 0.55, mz - 0.85, Math.PI, { w: 0.3, h: 0.34, rahmen: P.holzDunkel, kreuz: true });
    b.teil(zylinder(0.14, 0.11, 0.13, 8), P.holzDunkel, 0, BODEN + 2.9, mz);
    flagge(b, 0, BODEN + 3.3, mz, { h: 0.6, w: 0.42, farbe: laden === P.gold ? P.rot : laden, kopf: false });
    bohlenweg(b, mz + 1.25, 0.5, 0.7);
    kiste(b, 1.75, BODEN, 0.7, 1, P.holzHell, 0.3);
    rauch = ofenrohr(b, -0.8, y1 + 1.5, mz - 0.45, 0.7);
    hoehe = 4.4;
  } else if (art === 3) {
    // Rundhütte mit Strohkegel, daneben ein Ausguck-Mast mit Krähennest
    const mz = -0.6;
    const cx = -0.45;
    b.teil(zylinder(1.3, 1.36, 0.16, 12), P.stein, cx, BODEN + 0.07, mz);
    b.teil(zylinder(1.15, 1.18, 1.15, 12), wand, cx, BODEN + 0.14 + 0.575, mz);
    for (let i = 0; i < 12; i++) b.teil(quader(0.07, 1.17, 0.07), P.holzDunkel, cx + Math.cos((i / 12) * TAU + 0.26) * 1.16, BODEN + 0.14 + 0.585, mz + Math.sin((i / 12) * TAU + 0.26) * 1.16);
    b.teil(zylinder(1.22, 1.22, 0.07, 12), P.holzDunkel, cx, BODEN + 1.3, mz);
    strohkegel(b, cx, BODEN + 1.32, mz, 1.6, 1.45, 12);
    tuer(b, cx, mz + 1.16, 0, P.holzDunkel, { w: 0.46, h: 0.82, rahmen: P.holzHell, beschlag: P.eisen, y0: BODEN + 0.14, stufe: P.treib });
    for (const a of [-0.95, 0.95, 2.3, -2.3]) fensterLaden(b, cx + Math.sin(a) * 1.17, BODEN + 0.8, mz + Math.cos(a) * 1.17, a, laden, 0.26, 0.32);
    bohlenweg(b, mz + 1.55, cx, 0.7);
    rauch = ofenrohr(b, cx + 0.5, BODEN + 2.2, mz - 0.4, 0.75);
    b.teil(zylinder(0.045, 0.07, 3.6, 6), P.holzDunkel, 1.55, BODEN + 1.8, -0.9);
    b.teil(zylinder(0.3, 0.22, 0.3, 8), P.holz, 1.55, BODEN + 3.1, -0.9);
    b.teil(torus(0.3, 0.025), P.holzDunkel, 1.55, BODEN + 3.26, -0.9, { rx: H });
    for (const s of [-1, 1]) stab(b, P.tau, [1.55 + s * 0.12, BODEN, -0.45], [1.55 + s * 0.12, BODEN + 2.95, -0.8], 0.016, { keinSchatten: true });
    for (let i = 1; i < 12; i++) b.teil(quader(0.24, 0.016, 0.016), P.tau, 1.55, BODEN + i * 0.245, -0.45 - i * 0.029, { keinSchatten: true });
    flagge(b, 1.55, BODEN + 3.6, -0.9, { h: 0.7, w: 0.45 });
    hoehe = 4.9;
  } else {
    // schiefes Doppelhaus: unten Bretter, oben ein kleineres Stockwerk mit Balkon
    const h = huette(b, { w: 2.7, d: 1.8, z: -0.75, stelz: 0, wand, fuge, laden, h: 1.1, fensterX: [0.8], tuerX: -0.55, ohneDach: true, rohrX: 1.0 });
    b.teil(kasten(3.0, 0.08, 2.5, 0.02), P.holz, 0, h.oben + 0.08, -0.5);
    const y2 = h.oben + 0.12;
    plankenwand(b, 1.9, 0.95, 1.6, wand === P.treib ? P.holz : P.treib, { x: -0.3, z: -0.8, y0: y2, schief: 0.045 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(quader(0.08, 1.0, 0.08), P.holzDunkel, -0.3 + sx * 0.95, y2 + 0.48 + sx * 0.04, -0.8 + sz * 0.8, { rz: 0.045 });
    strohdach(b, 1.9, 1.6, 1.0, y2 + 0.98, { x: -0.3, z: -0.8, schief: 0.045, giebel: wand === P.treib ? P.holz : P.treib });
    fensterLaden(b, -0.3, y2 + 0.5, 0.0, 0, laden, 0.3, 0.36);
    for (const s of [-1, 1]) fenster(b, -0.3 + s * 0.95, y2 + 0.5, -0.8, s * H, { w: 0.26, h: 0.32, rahmen: P.holzDunkel, kreuz: true });
    // Balkongeländer mit Tau, Stützen
    for (const px of [-1.45, -0.5, 0.5, 1.45]) b.teil(quader(0.05, 0.4, 0.05), P.holzDunkel, px, y2 + 0.2, 0.7);
    seil(b, [-1.45, y2 + 0.38, 0.7], [1.45, y2 + 0.38, 0.7], { hang: 0.06, n: 6, dick: 0.022 });
    for (const px of [-1.4, 1.4]) b.teil(zylinder(0.045, 0.055, h.oben - BODEN, 6), P.holzDunkel, px, BODEN + (h.oben - BODEN) / 2, 0.65);
    fass(b, 1.1, y2, -0.2, 0.8, P.holz, P.eisen);
    palmkuebel(b, 0.9, y2, 0.4, rnd, 0.9);
    bohlenweg(b, h.vorn + 0.4, -0.55, 0.7);
    laterne(b, 0.1, y2 - 0.1, 0.62);
    hoehe = y2 + 2.3;
    rauch = h.schlot;
  }
  // Namensbrett am Steg (seitlich – vorn stehen die Figuren)
  b.teil(zylinder(0.035, 0.045, 0.95, 6), P.holzDunkel, -2.12, BODEN + 0.47, 1.95, { rz: 0.05 });
  brett(b, g.name.toUpperCase().slice(0, 14), -2.0, BODEN + 0.8, 2.0, 0.12, 0.8, 0.2);
  // Garten: Palme, Hängematte oder Netz, Fass
  palme(b, 2.0, -1.75, 0.9 + rnd() * 0.2, rnd, BODEN);
  if (rnd() < 0.6) {
    b.teil(zylinder(0.035, 0.045, 1.0, 6), P.holzDunkel, 2.15, BODEN + 0.5, 0.2);
    b.teil(zylinder(0.035, 0.045, 1.0, 6), P.holzDunkel, 2.15, BODEN + 0.5, 1.6);
    if (rnd() < 0.5) haengematte(b, [2.15, BODEN + 0.9, 0.2], [2.15, BODEN + 0.9, 1.6], laden === P.gold ? P.kalk : P.segel);
    else netz(b, [2.15, BODEN + 0.95, 0.2], [2.15, BODEN + 0.95, 1.6], 0.6, { vor: -0.12 });
  } else tropenbusch(b, 2.05, BODEN, 1.4, 1.3, laden);
  if (rnd() < 0.7) fass(b, -1.95, BODEN, 0.9, 0.9 + rnd() * 0.2, P.holz, P.eisen);
  else anker(b, -1.95, BODEN, 1.0, { ry: 0.5, s: 0.85 });
  if (rnd() < 0.5) kleintier(b, -1.2 + rnd() * 2, 1.5, 'huhn', P.kalk, { ry: rnd() * 6, y0: BODEN, zweit: P.holzHell });
  return { rauch: [rauch], hoehe };
};

/** Baustelle: Gerippe einer Hütte, Bambusgerüst, Dreibein mit pendelndem Balken, abgedeckte Kisten */
const baustelle: Bauer = (b, _g, rnd) => {
  platz(b, rnd);
  const mz = -0.6;
  b.teil(kasten(2.9, 0.12, 2.0, 0.03), P.treib, 0, BODEN + 0.06, mz);
  for (const sx of [-1.35, 0, 1.35]) for (const sz of [-1, 1]) b.teil(quader(0.1, 1.5, 0.1), P.holzHell, sx, BODEN + 0.85, mz + sz * 0.9);
  for (const sz of [-1, 1]) b.teil(quader(2.9, 0.1, 0.1), P.holzHell, 0, BODEN + 1.6, mz + sz * 0.9);
  for (const sx of [-1.35, 1.35]) {
    b.teil(quader(0.1, 0.1, 1.9), P.holzHell, sx, BODEN + 1.6, mz);
    for (const q of [-1, 1]) stab(b, P.holz, [sx, BODEN + 1.6, mz + q * 0.9], [sx, BODEN + 2.45, mz], 0.08);
  }
  stab(b, P.holz, [-1.35, BODEN + 2.45, mz], [0.2, BODEN + 2.45, mz], 0.08);
  // halbe Bretterwand hinten und links
  for (let i = 0; i < 9; i++) b.teil(quader(0.26, 0.5 + ((i * 5) % 4) * 0.22, 0.04), i % 2 ? P.holz : P.holzHell, -1.2 + i * 0.3, BODEN + 0.37 + ((i * 5) % 4) * 0.11, mz - 0.92);
  for (let i = 0; i < 4; i++) b.teil(quader(0.04, 0.9 - i * 0.15, 0.26), i % 2 ? P.holzHell : P.holz, -1.37, BODEN + 0.57 - i * 0.075, mz - 0.7 + i * 0.3);
  // Bambusgerüst rechts
  for (const [gx, gz] of [[1.7, mz - 0.6], [1.7, mz + 0.6], [2.15, mz - 0.6], [2.15, mz + 0.6]] as const) b.teil(zylinder(0.03, 0.035, 2.3, 6), P.stroh, gx, BODEN + 1.15, gz);
  for (const yy of [0.9, 1.8]) {
    b.teil(quader(0.55, 0.04, 1.4), P.holz, 1.92, BODEN + yy, mz);
    for (const gz of [mz - 0.6, mz + 0.6]) b.teil(zylinder(0.022, 0.022, 0.6, 5), P.stroh, 1.92, BODEN + yy - 0.05, gz, { rz: H });
  }
  stab(b, P.stroh, [1.7, BODEN + 0.1, mz - 0.6], [1.7, BODEN + 1.75, mz + 0.6], 0.035);
  // Dreibein mit pendelndem Balken
  for (let i = 0; i < 3; i++) stab(b, P.holzDunkel, [-0.3 + Math.cos(i * 2.1 + 0.5) * 0.75, BODEN, 0.9 + Math.sin(i * 2.1 + 0.5) * 0.6], [-0.3, BODEN + 2.1, 0.9], 0.055);
  b.teil(zylinder(0.08, 0.08, 0.06, 8), P.eisen, -0.3, BODEN + 1.95, 0.9, { rz: H });
  pendelnd(b, -0.3, BODEN + 1.9, 0.9, (u) => {
    u.teil(zylinder(0.008, 0.008, 1.1, 4), P.tau, 0, -0.55, 0);
    u.teil(quader(1.2, 0.1, 0.1), P.holzHell, 0, -1.15, 0);
    for (const q of [-1, 1]) stab(u, P.tau, [0, -1.0, 0], [q * 0.4, -1.1, 0], 0.012);
  }, { winkel: 0.06, tempo: 0.9, achse: 'x' });
  // Bretterstapel, Sägebock, Plane über Kisten, Teerfass
  for (let i = 0; i < 4; i++) b.teil(quader(1.2, 0.045, 0.2), i % 2 ? P.holzHell : P.holz, -1.5, BODEN + 0.03 + i * 0.047, 1.4, { ry: 0.3 + (i % 2) * 0.06 });
  b.mit(1.3, BODEN, 1.35, -0.3, () => {
    b.teil(kasten(0.7, 0.42, 0.5, 0.1), P.segel, 0, 0.21, 0);
    for (const q of [-1, 1]) b.teil(quader(0.02, 0.43, 0.51), P.tau, q * 0.2, 0.21, 0);
    kiste(b, 0.5, 0, 0.1, 0.9, P.holzHell, 0.4);
  });
  fass(b, 0.55, BODEN, 1.55, 0.9, P.pech, P.eisen);
  b.teil(kugel(0.3, 8, 6), P.sandNass, -2.0, BODEN + 0.08, 0.3, { sy: 0.5 });
  stab(b, P.holzHell, [-2.0, BODEN + 0.1, 0.3], [-1.8, BODEN + 0.9, 0.2], 0.03);
  // gesperrt: Tau mit bunten Lappen, Schild an der Seite
  for (const sx of [-1.7, 1.7]) b.teil(zylinder(0.035, 0.045, 0.75, 6), P.holzDunkel, sx, BODEN + 0.37, 1.78);
  wimpelkette(b, [-1.7, BODEN + 0.7, 1.78], [1.7, BODEN + 0.7, 1.78], 11, 0.14);
  b.teil(zylinder(0.035, 0.045, 0.95, 6), P.holzDunkel, -2.12, BODEN + 0.47, 1.95, { rz: 0.05 });
  brett(b, 'IM BAU', -2.0, BODEN + 0.8, 2.0, 0.12, 0.7, 0.22);
  sitzmoewe(b, 0.2, BODEN + 2.5, mz, 2);
  return { rauch: [], hoehe: 2.8 };
};

const gebaeude: Record<GebaeudeArt, Bauer> = { rathaus, uni, bibliothek, post, marktplatz, corpshaus, bank, boerse, einkaufsladen, kirchturm, codehaus, atelier, hafen, schachhaus, haus, baustelle };

// ---- Deko -----------------------------------------------------------------------------------------------

/** Bananenstaude: dicker Scheinstamm, große Blätter, eine Staude Bananen */
function bananenstaude(b: Bausatz, x: number, z: number, rnd: () => number, s = 1) {
  b.mit(
    x,
    0,
    z,
    rnd() * TAU,
    () => {
      b.teil(zylinder(0.07, 0.11, 0.9, 7), P.gruen, 0, 0.45, 0);
      b.teil(zylinder(0.115, 0.115, 0.06, 7), P.dschungel, 0, 0.2, 0);
      for (let i = 0; i < 7; i++)
        b.mit(0, 0.85, 0, (i / 7) * TAU + rnd() * 0.3, () => {
          const heb = 0.5 + (i % 3) * 0.3;
          const g = i % 2 ? P.gruen : P.dschungel;
          b.teil(quader(0.6, 0.02, 0.24), g, 0.3 * Math.cos(heb), 0.3 * Math.sin(heb), 0, { rz: heb });
          b.teil(quader(0.36, 0.018, 0.2), g, 0.6 * Math.cos(heb) + 0.15, 0.6 * Math.sin(heb) - 0.07, 0, { rz: -0.45 });
        });
      for (let k = 0; k < 7; k++) b.teil(kugel(0.035, 5, 4), P.gold, 0.13 + Math.cos(k * 0.9) * 0.05, 0.75 - k * 0.03, Math.sin(k * 0.9) * 0.05, { sy: 2 });
    },
    s,
  );
}

const deko: Record<DekoArt, DekoBauer> = {
  // kleine Pfahlhütte mit Strohdach (2 × 2 Felder)
  haeuschen: (b, x, z, ry) => {
    const rnd = ortRnd(x, z);
    const wand = [P.holz, P.holzHell, P.treib, P.kalk][Math.floor(rnd() * 4)]!;
    const laden = [P.tuerkis, P.rot, P.blau][Math.floor(rnd() * 3)]!;
    const st = rnd() < 0.6 ? 0.3 : 0;
    b.mit(x, 0.02 - BODEN, z, ry, () => {
      huette(b, { w: 1.5 + rnd() * 0.2, d: 1.2, z: -0.3, h: 0.98, stelz: st, wand, fuge: wand === P.kalk ? P.steinHell : wand === P.holzHell ? P.holz : P.holzDunkel, laden, dachH: 0.8, tuerX: -0.3, fensterX: [0.42], schief: (rnd() - 0.5) * 0.08, rohrX: 0.4 });
      fass(b, 0.85, BODEN - 0.02, 0.75, 0.8, P.holz, P.eisen);
      if (rnd() < 0.5) taurolle(b, -0.9, BODEN - 0.02, 0.8, 0.9);
      else kiste(b, -0.9, BODEN - 0.02, 0.8, 0.8, P.holzHell);
    });
  },
  baum: (b, x, z, _ry, rnd) => palme(b, x, z, 0.95 + rnd() * 0.35, rnd),
  tanne: (b, x, z, _ry, rnd) => bananenstaude(b, x, z, rnd, 0.95 + rnd() * 0.25),
  busch: (b, x, z, _ry, rnd) => {
    const f = [P.rot, P.gold, P.kalk];
    for (let i = 0; i < 3; i++) tropenbusch(b, x + (rnd() - 0.5) * 0.5, 0, z + (rnd() - 0.5) * 0.5, 0.9 + rnd() * 0.5, f[Math.floor(rnd() * 3)]!);
  },
  // Blumenbeet in einem alten Ruderboot
  blumen: (b, x, z, ry, rnd) =>
    b.mit(x, 0, z, ry + 0.2, () => {
      const f = [P.blau, P.rot, P.tuerkis][Math.floor(rnd() * 3)]!;
      b.teil(kasten(0.76, 0.22, 0.44, 0.07), f, -0.1, 0.1, 0);
      bug(b, 0.28, 0.1, 0, 0.44, 0.34, 0.22, f);
      b.teil(kasten(0.8, 0.04, 0.48, 0.015), P.kalk, -0.1, 0.21, 0);
      bug(b, 0.3, 0.21, 0, 0.48, 0.36, 0.04, P.kalk);
      b.teil(kasten(0.7, 0.04, 0.36, 0.01), P.holzDunkel, -0.1, 0.225, 0);
      const bunt = [P.rot, P.gold, P.kalk, '#e86aa0'];
      for (let i = 0; i < 8; i++) {
        const px = -0.38 + (i % 4) * 0.2;
        const pz = -0.09 + Math.floor(i / 4) * 0.18;
        b.teil(ikosaeder(0.085, 0), i % 2 ? P.gruen : P.dschungel, px, 0.3, pz, { flach: true });
        if (rnd() < 0.8) b.teil(kugel(0.04, 6, 4), bunt[Math.floor(rnd() * bunt.length)]!, px + 0.02, 0.39, pz);
      }
      seestern(b, 0.3, 0.012, 0.42, 1);
    }),
  // Schiffslaterne an einem schiefen Pfahl mit Tau
  laterne: (b, x, z) => {
    b.teil(zylinder(0.035, 0.05, 1.35, 6), P.holzDunkel, x, 0.67, z, { rz: 0.05 });
    b.teil(zylinder(0.055, 0.055, 0.09, 6), P.tau, x - 0.02, 0.5, z);
    b.teil(quader(0.3, 0.04, 0.04), P.holzDunkel, x + 0.08, 1.3, z);
    stab(b, P.holzDunkel, [x - 0.03, 1.05, z], [x + 0.2, 1.28, z], 0.03);
    laterne(b, x + 0.2, 1.28, z, { kette: 0.08, s: 1.15, licht: 2.0 });
  },
  // Brett auf zwei Fässern
  bank: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      for (const s of [-1, 1]) fass(b, s * 0.32, 0, 0, 0.75, P.holz, P.eisen);
      b.teil(kasten(1.0, 0.05, 0.32, 0.015), P.holzHell, 0, 0.285, 0);
      b.teil(kasten(1.0, 0.16, 0.04, 0.015), P.treib, 0, 0.55, -0.17);
      for (const s of [-1, 1]) b.teil(quader(0.04, 0.34, 0.04), P.holzDunkel, s * 0.42, 0.44, -0.17);
      flasche(b, 0.36, 0.31, 0.05, 0.8);
    }),
  // Ziehbrunnen mit Palmblatt-Dach
  brunnen: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(zylinder(0.4, 0.44, 0.4, 12), P.stein, 0, 0.2, 0);
      b.teil(torus(0.4, 0.045), P.steinHell, 0, 0.4, 0, { rx: H });
      b.teil(zylinder(0.33, 0.33, 0.02, 12), P.wasser, 0, 0.36, 0, { glanz: true });
      for (const s of [-1, 1]) b.teil(zylinder(0.035, 0.045, 1.0, 6), P.holzDunkel, s * 0.4, 0.75, 0);
      b.teil(zylinder(0.04, 0.04, 0.9, 6), P.holz, 0, 1.08, 0, { rz: H });
      b.teil(zylinder(0.055, 0.055, 0.25, 6), P.tau, 0, 1.08, 0, { rz: H });
      for (const q of [-1, 1]) for (let i = -1; i <= 1; i++) b.teil(quader(0.3, 0.02, 0.5), i ? P.gruen : P.dschungel, i * 0.3, 1.3, q * 0.2, { rx: q * 0.55 });
      b.teil(zylinder(0.006, 0.006, 0.45, 4), P.tau, 0.08, 0.86, 0);
      b.teil(zylinder(0.07, 0.055, 0.12, 8), P.holz, 0.08, 0.6, 0);
      b.teil(quader(0.03, 0.03, 0.16), P.holzDunkel, 0.45, 1.08, 0.07);
    }),
  // Felsen mit Seestern und Muscheln
  felsen: (b, x, z, _ry, rnd) =>
    b.mit(x, 0, z, rnd() * TAU, () => {
      const s = 1 + rnd() * 0.4;
      b.teil(ikosaeder(0.34 * s, 0), P.stein, 0, 0.17 * s, 0, { flach: true, sy: 0.75 });
      b.teil(ikosaeder(0.22 * s, 0), P.steinHell, 0.3 * s, 0.1 * s, 0.14, { flach: true, sy: 0.8 });
      b.teil(ikosaeder(0.15 * s, 0), P.stein, -0.27 * s, 0.07 * s, 0.2, { flach: true });
      seestern(b, 0.05, 0.4 * s, 0.05, 1, 1.2);
      b.teil(halbkugel(0.05, 8), P.kalk, 0.3, 0, 0.4, { sx: 1.3 });
      for (let k = -1; k <= 1; k++) b.teil(kegel(0.03, 0.18, 4), P.gruen, -0.35 + k * 0.04, 0.09, -0.25, { rz: -k * 0.3, flach: true });
    }),
  // Hibiskus-Hecke
  hecke: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(FELD * 0.98, 0.5, 0.42, 0.14), P.dschungel, 0, 0.25, 0);
      b.teil(kasten(FELD * 0.72, 0.16, 0.34, 0.06), P.gruen, 0, 0.53, 0);
      for (let i = 0; i < 6; i++) b.teil(kugel(0.045, 6, 4), i % 3 ? P.rot : P.gold, -0.5 + i * 0.2, 0.3 + ((i * 3) % 4) * 0.08, (i % 2 ? 1 : -1) * 0.2);
    }),
  // Bootsschuppen: ein Beiboot kieloben als Dach
  schuppen: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      plankenwand(b, 0.9, 0.6, 0.75, P.treib, { y0: 0 });
      b.teil(kasten(0.32, 0.46, 0.03, 0.01), P.holzDunkel, -0.12, 0.24, 0.38);
      fenster(b, 0.25, 0.36, 0.378, 0, { w: 0.16, h: 0.16, rahmen: P.holzDunkel });
      b.teil(kasten(0.9, 0.22, 0.9, 0.08), P.blau, -0.08, 0.7, 0);
      bug(b, 0.37, 0.7, 0, 0.9, 0.36, 0.22, P.blau);
      b.teil(kasten(0.94, 0.04, 0.94, 0.015), P.kalk, -0.08, 0.62, 0);
      b.teil(kasten(0.7, 0.16, 0.5, 0.07), P.blau, -0.1, 0.87, 0);
      b.teil(quader(1.1, 0.05, 0.05), P.holzDunkel, 0, 0.96, 0);
      stab(b, P.holzHell, [0.5, 0, 0.3], [0.56, 0.9, 0.38], 0.025);
      b.teil(quader(0.07, 0.2, 0.012), P.holzHell, 0.565, 0.95, 0.385);
    }),
  // Tau-Zaun
  zaun: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      for (const s of [-1, 1]) {
        b.teil(zylinder(0.04, 0.05, 0.6, 6), P.holzDunkel, s * (FELD / 2 - 0.08), 0.3, 0);
        b.teil(zylinder(0.055, 0.055, 0.05, 6), P.tau, s * (FELD / 2 - 0.08), 0.5, 0);
      }
      seil(b, [-FELD / 2 + 0.08, 0.5, 0], [FELD / 2 - 0.08, 0.5, 0], { hang: 0.1, dick: 0.025, n: 5 });
      seil(b, [-FELD / 2 + 0.08, 0.3, 0], [FELD / 2 - 0.08, 0.3, 0], { hang: 0.08, dick: 0.025, n: 5 });
    }),
  // Palisade aus angespitzten Stämmen
  mauer: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      for (let i = 0; i < 7; i++) {
        const hh = 0.72 + ((i * 7) % 3) * 0.08;
        const px = -FELD / 2 + 0.09 + i * ((FELD - 0.18) / 6);
        b.teil(zylinder(0.08, 0.09, hh, 6), i % 2 ? P.holz : P.holzDunkel, px, hh / 2, 0, { rz: ((i % 3) - 1) * 0.03 });
        b.teil(kegel(0.08, 0.16, 6), P.holzHell, px, hh + 0.08, 0);
      }
      b.teil(quader(FELD, 0.05, 0.03), P.tau, 0, 0.5, 0.09);
    }),
  // Flaschenpost: große Flasche auf einem Pfahl, rotes Fähnchen
  briefkasten: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(zylinder(0.04, 0.055, 0.7, 6), P.holzDunkel, 0, 0.35, 0);
      b.teil(kasten(0.34, 0.04, 0.2, 0.01), P.holz, 0, 0.72, 0);
      b.teil(zylinder(0.085, 0.085, 0.3, 8), P.tuerkis, -0.02, 0.83, 0, { rz: H, glanz: true, transparent: 0.6 });
      b.teil(zylinder(0.03, 0.08, 0.12, 8), P.tuerkis, 0.19, 0.83, 0, { rz: -H, glanz: true, transparent: 0.6 });
      b.teil(zylinder(0.03, 0.03, 0.05, 6), P.tau, 0.27, 0.83, 0, { rz: H });
      b.teil(zylinder(0.04, 0.04, 0.2, 6), P.kalk, -0.03, 0.83, 0, { rz: H });
      b.teil(zylinder(0.043, 0.043, 0.03, 6), P.rot, -0.03, 0.83, 0, { rz: H });
      b.teil(quader(0.015, 0.3, 0.015), P.eisen, -0.15, 0.88, -0.08);
      b.teil(kasten(0.12, 0.08, 0.012, 0.004), P.rot, -0.09, 0.99, -0.08);
    }),
  // halbes Fass mit kleiner Palme
  kuebel: (b, x, z, _ry, rnd) => palmkuebel(b, x, 0, z, rnd, 1.25),
  // Treibholz und eine Pyramide Kanonenkugeln
  holzstapel: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) b.teil(zylinder(0.08, 0.09, 0.8, 6), (r + i) % 2 ? P.treib : P.holz, -0.3 + i * 0.18 + r * 0.09, 0.09 + r * 0.155, -0.1, { rx: H, ry: (i - 1) * 0.04 });
      for (const [kx, kz, ky] of [[0.42, 0.3, 0], [0.54, 0.3, 0], [0.48, 0.4, 0], [0.48, 0.335, 0.09]] as const) b.teil(kugel(0.06, 8, 6), P.eisen, kx, 0.06 + ky, kz, { metall: true });
      stab(b, P.holzHell, [-0.2, 0, 0.42], [0.1, 0.07, 0.5], 0.05);
    }),
  // Wegweiser mit schiefen Brettern und Totenkopf
  wegweiser: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(zylinder(0.04, 0.055, 1.4, 6), P.holzDunkel, 0, 0.7, 0, { rz: -0.04 });
      brett(b, 'HAFEN →', 0.2, 1.15, 0.03, 0, 0.6, 0.17);
      brett(b, '← SCHATZ', -0.2, 0.9, 0.03, 0, 0.6, 0.17, P.treib);
      b.mit(-0.05, 1.47, 0, 0, () => totenkopf(b, 0, 0, 0, 1.5));
    }),
  // Hummerkörbe mit Boje
  bienenstock: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      const korb = (kx: number, ky: number, kz: number, a: number) =>
        b.mit(kx, ky, kz, a, () => {
          b.teil(kasten(0.5, 0.26, 0.34, 0.1), P.tau, 0, 0.13, 0);
          for (let i = -2; i <= 2; i++) b.teil(kasten(0.03, 0.28, 0.36, 0.1), P.holz, i * 0.11, 0.13, 0);
          b.teil(quader(0.52, 0.03, 0.36), P.holz, 0, 0.015, 0);
          b.teil(zylinder(0.06, 0.06, 0.02, 8), P.pech, 0.255, 0.14, 0, { rz: H });
        });
      korb(-0.15, 0, 0, 0.2);
      korb(0.25, 0, 0.35, 1.3);
      korb(-0.05, 0.27, 0.1, 0.6);
      b.teil(kugel(0.1, 8, 6), P.rot, 0.45, 0.1, -0.2);
      b.teil(zylinder(0.105, 0.105, 0.04, 8), P.kalk, 0.45, 0.1, -0.2);
      b.teil(kugel(0.045, 6, 5), P.rot, -0.1, 0.57, 0.1, { sy: 0.55, sz: 1.3 });
    }),
  // Gezeitentümpel
  teich: (b, x, z) => {
    b.teil(zylinder(0.58, 0.62, 0.06, 12), P.sandNass, x, 0.03, z);
    b.teil(zylinder(0.48, 0.48, 0.02, 12), P.wasser, x, 0.065, z, { glanz: true });
    b.teil(ikosaeder(0.14, 0), P.stein, x - 0.4, 0.08, z + 0.25, { flach: true, sy: 0.7 });
    b.teil(ikosaeder(0.1, 0), P.steinHell, x + 0.38, 0.06, z - 0.3, { flach: true });
    seestern(b, x + 0.1, 0.08, z + 0.15, 0.6, 1.1);
    seestern(b, x - 0.15, 0.08, z - 0.2, 1.7, 0.8, P.gold);
    b.teil(halbkugel(0.05, 8), P.kalk, x + 0.3, 0.07, z + 0.3, { sx: 1.3 });
    for (let k = -1; k <= 1; k++) b.teil(kegel(0.03, 0.22, 4), P.gruen, x - 0.45 + k * 0.04, 0.12, z - 0.2, { rz: -k * 0.3, flach: true });
  },
  // Muscheln, Seesterne und eine Krabbe
  pilze: (b, x, z, _ry, rnd) => {
    for (let i = 0; i < 5; i++) {
      const px = x + (rnd() - 0.5) * 0.7;
      const pz = z + (rnd() - 0.5) * 0.7;
      if (i % 2) seestern(b, px, 0.012, pz, rnd() * 3, 0.9 + rnd() * 0.5, i === 1 ? P.rot : P.gold);
      else {
        b.teil(halbkugel(0.06 + rnd() * 0.03, 8), i ? P.kalk : P.steinHell, px, 0, pz, { sx: 1.35 });
        b.teil(kegel(0.035, 0.11, 6), P.kalk, px + 0.12, 0.02, pz + 0.06, { rz: -H + 0.2 });
      }
    }
    b.teil(kugel(0.055, 7, 5), P.rot, x, 0.05, z, { sy: 0.55, sz: 1.3 });
    for (const q of [-1, 1]) b.teil(kugel(0.025, 5, 4), P.rot, x + 0.05, 0.07, z + q * 0.085);
  },
  // Haufen Kokosnüsse mit Sack
  heuballen: (b, x, z, _ry, rnd) => {
    for (let r = 0; r < 3; r++) {
      const n = 6 - r * 2 - (r === 2 ? 1 : 0);
      for (let i = 0; i < n; i++) b.teil(kugel(0.11, 7, 5), i % 3 ? P.holzDunkel : P.holz, x + Math.cos((i / n) * TAU + r) * (0.3 - r * 0.13), 0.1 + r * 0.16, z + Math.sin((i / n) * TAU + r) * (0.3 - r * 0.13));
    }
    b.teil(halbkugel(0.11, 8), P.holzDunkel, x + 0.5, 0, z + 0.2, { rz: Math.PI, sy: 0.9 });
    b.teil(zylinder(0.1, 0.1, 0.01, 8), P.kalk, x + 0.5, 0.012, z + 0.2);
    sack(b, x - 0.45, 0, z + 0.3, 0.9 + rnd() * 0.2);
    stab(b, P.steinHell, [x + 0.3, 0.02, z - 0.4], [x + 0.62, 0.05, z - 0.3], 0.03, { metall: true });
  },
};

// ---- Figuren --------------------------------------------------------------------------------------------

const HAUT = ['#f5c9a0', '#e2ad80', '#c68a5a', '#8f5f3d'];
/** Gürtel mit Schnalle */
function guertel(t: FigurTeile, teil: FigurTeil, farbe = P.holzDunkel, schnalle = P.gold) {
  teil(t.koerper, kasten(0.335, 0.05, 0.235, 0.02), farbe, 0, 0.4, 0);
  teil(t.koerper, kasten(0.07, 0.065, 0.02, 0.008), schnalle, 0, 0.4, 0.12, { metall: true });
}
/** Ringelhemd: Streifen um Rumpf und Ärmel */
function ringel(t: FigurTeile, teil: FigurTeil, farbe: string) {
  for (const y of [0.45, 0.53, 0.61, 0.69]) teil(t.koerper, kasten(0.326, 0.036, 0.226, 0.015), farbe, 0, y, 0);
  for (const arm of t.arme) for (const y of [-0.05, -0.13, -0.21]) teil(arm, kasten(0.096, 0.03, 0.106, 0.01), farbe, 0, y, 0);
}
/** Kopftuch mit Knoten */
function kopftuch(t: FigurTeile, teil: FigurTeil, farbe: string) {
  teil(t.kopf, halbkugel(0.18, 12), farbe, 0, 0.035, 0);
  teil(t.kopf, kugel(0.04, 6, 5), farbe, 0.1, 0.03, -0.16);
  teil(t.kopf, quader(0.03, 0.12, 0.02), farbe, 0.13, -0.04, -0.17, { rz: 0.3 });
  teil(t.kopf, quader(0.03, 0.1, 0.02), farbe, 0.08, -0.04, -0.18, { rz: -0.15 });
}
/** Strohhut */
function strohhut(t: FigurTeile, teil: FigurTeil, band: string, r = 0.27) {
  teil(t.kopf, zylinder(r, r + 0.02, 0.025, 12), P.stroh, 0, 0.1, 0);
  teil(t.kopf, zylinder(0.13, 0.16, 0.12, 10), P.stroh, 0, 0.17, 0);
  teil(t.kopf, zylinder(0.165, 0.165, 0.035, 10), band, 0, 0.125, 0);
}
/** Papagei auf der Schulter (an koerper) */
function schulterPapagei(t: FigurTeile, teil: FigurTeil, x: number) {
  teil(t.koerper, kugel(0.055, 7, 5), P.rot, x, 0.84, 0.0).scale.set(1, 1.5, 1);
  teil(t.koerper, kugel(0.045, 7, 5), P.rot, x, 0.96, 0.02);
  teil(t.koerper, kegel(0.02, 0.055, 4), P.gold, x, 0.95, 0.07, { rx: H + 0.5 });
  for (const q of [-1, 1]) {
    teil(t.koerper, kasten(0.02, 0.12, 0.06, 0.008), P.tuerkis, x + q * 0.05, 0.84, -0.01, { rx: -0.2 });
    teil(t.koerper, kugel(0.01, 4, 3), P.pech, x + q * 0.03, 0.975, 0.055);
  }
  teil(t.koerper, quader(0.035, 0.18, 0.025), P.blau, x, 0.72, -0.07, { rx: 0.5 });
}

/** Der Kapitän: Dreispitz mit Goldborte und Feder, blauer Mantel, rote Schärpe, Bart, Säbel, Papagei auf der Schulter */
const kapitaen = (): Kostuem => ({
  hemd: P.blau,
  hose: P.segel,
  schuhe: P.pech,
  ohneGegenstand: true,
  extras: (t, teil) => {
    const { koerper, arme, beine, kopf } = t;
    // Dreispitz
    teil(kopf, zylinder(0.15, 0.17, 0.11, 10), P.pech, 0, 0.16, 0);
    teil(kopf, zylinder(0.29, 0.29, 0.025, 3), P.pech, 0, 0.11, 0);
    for (let i = 0; i < 3; i++) {
      const a = (i * TAU) / 3 + Math.PI / 3;
      teil(kopf, kasten(0.4, 0.12, 0.025, 0.01), P.pech, Math.sin(a) * 0.16, 0.17, Math.cos(a) * 0.16, { ry: a });
      teil(kopf, kasten(0.4, 0.025, 0.035, 0.01), P.gold, Math.sin(a) * 0.16, 0.235, Math.cos(a) * 0.16, { ry: a, metall: true });
    }
    teil(kopf, kegel(0.035, 0.26, 5), P.rot, -0.13, 0.33, -0.06, { rz: 0.5 });
    totenkopfKlein(kopf, teil, 0, 0.17, 0.262);
    // Haar, Bart, Ohrring
    teil(kopf, kasten(0.3, 0.2, 0.1, 0.04), P.holzDunkel, 0, -0.04, -0.12);
    teil(kopf, kasten(0.24, 0.13, 0.08, 0.035), P.holzDunkel, 0, -0.115, 0.11);
    teil(kopf, quader(0.16, 0.03, 0.03), P.holzDunkel, 0, -0.035, 0.168);
    for (const s of [-1, 1]) teil(kopf, quader(0.07, 0.022, 0.02), P.holzDunkel, s * 0.06, 0.075, 0.158, { rz: -s * 0.25 });
    teil(kopf, torus(0.028, 0.008), P.gold, 0.175, -0.06, 0, { ry: H, metall: true });
    // Mantel: Schöße, Goldknöpfe, Spitzenkragen, Schärpe, Epauletten, Aufschläge
    teil(koerper, kasten(0.37, 0.3, 0.07, 0.02), P.blau, 0, 0.29, -0.115, { rx: 0.14 });
    for (const s of [-1, 1]) {
      teil(koerper, kasten(0.1, 0.28, 0.05, 0.02), P.blau, s * 0.14, 0.3, 0.1, { rx: -0.1 });
      for (const y of [0.48, 0.56, 0.64]) teil(koerper, kugel(0.016, 6, 4), P.gold, s * 0.07, y, 0.116, { metall: true });
      teil(koerper, kasten(0.11, 0.04, 0.15, 0.015), P.gold, s * 0.2, 0.745, 0, { metall: true });
      for (let k = -1; k <= 1; k++) teil(koerper, quader(0.012, 0.05, 0.012), P.gold, s * 0.245, 0.71, k * 0.05, { metall: true });
    }
    teil(koerper, kasten(0.12, 0.13, 0.035, 0.015), P.kalk, 0, 0.665, 0.105);
    teil(koerper, quader(0.07, 0.46, 0.236), P.rot, 0, 0.55, 0, { rz: 0.62 });
    guertel(t, teil, P.holzDunkel, P.gold);
    for (const arm of arme) {
      teil(arm, kasten(0.105, 0.075, 0.115, 0.02), P.rot, 0, -0.245, 0);
      teil(arm, kasten(0.108, 0.02, 0.118, 0.008), P.gold, 0, -0.21, 0, { metall: true });
    }
    // Stulpenstiefel
    for (const bein of beine) teil(bein, kasten(0.135, 0.08, 0.145, 0.02), P.pech, 0, -0.2, 0);
    // Säbel am Gürtel, Fernrohr in der Hand, Papagei auf der Schulter
    teil(koerper, quader(0.026, 0.42, 0.035), P.steinHell, -0.21, 0.27, -0.03, { rx: 0.5, metall: true });
    teil(koerper, torus(0.045, 0.012), P.gold, -0.21, 0.44, 0.07, { metall: true });
    teil(arme[1]!, zylinder(0.022, 0.032, 0.28, 6), P.gold, 0.02, -0.31, 0.1, { rx: H, metall: true });
    schulterPapagei(t, teil, -0.2);
  },
});
/** kleiner Totenkopf als Abzeichen (Fläche nach vorn) */
function totenkopfKlein(eltern: THREE.Object3D, teil: FigurTeil, x: number, y: number, z: number) {
  teil(eltern, kugel(0.035, 6, 5), P.kalk, x, y + 0.01, z).scale.set(1, 1, 0.4);
  for (const q of [-1, 1]) teil(eltern, quader(0.11, 0.016, 0.012), P.kalk, x, y - 0.02, z, { rz: q * 0.6 });
}

/** Matrose im Ringelhemd: api = blau, Abo = rot; Helfer = Schiffsjunge mit Strohhut und Fernrohr */
const matrose = (o: { motor: string; helfer: boolean; gebaeude: string }): Kostuem => {
  const farbe = o.motor === 'api' ? P.blau : P.rot;
  const nr = [...o.gebaeude].reduce((a, c) => a + c.charCodeAt(0), 0);
  return {
    hemd: P.kalk,
    hose: o.helfer ? P.holzHell : P.holzDunkel,
    schuhe: P.holz,
    haut: HAUT[nr % 3]!,
    ...(o.helfer ? { groesse: 0.84 } : {}),
    extras: (t, teil) => {
      const { koerper, arme, beine, kopf } = t;
      ringel(t, teil, farbe);
      // Tau als Gürtel, ausgefranste Hosenbeine
      teil(koerper, kasten(0.335, 0.045, 0.235, 0.02), P.tau, 0, 0.4, 0);
      teil(koerper, quader(0.03, 0.12, 0.025), P.tau, 0.08, 0.34, 0.12, { rz: 0.15 });
      for (const bein of beine) teil(bein, kasten(0.125, 0.04, 0.135, 0.015), P.kalk, 0, -0.26, 0);
      if (o.helfer) {
        // Schiffsjunge: Strohhut, goldenes Halstuch, Fernrohr am linken Arm
        strohhut(t, teil, farbe, 0.25);
        teil(koerper, kegel(0.09, 0.14, 4), P.gold, 0, 0.67, 0.1, { rx: Math.PI });
        teil(koerper, kasten(0.3, 0.045, 0.2, 0.02), P.gold, 0, 0.735, 0);
        teil(arme[0]!, zylinder(0.022, 0.034, 0.22, 6), P.gold, -0.01, -0.31, 0.1, { rx: H, metall: true });
        teil(arme[0]!, zylinder(0.016, 0.022, 0.14, 6), P.gold, -0.01, -0.31, 0.26, { rx: H, metall: true });
        for (const s of [-1, 1]) teil(kopf, kugel(0.012, 4, 3), '#c98a5a', s * 0.09, -0.02, 0.15);
      } else {
        kopftuch(t, teil, farbe);
        teil(kopf, torus(0.026, 0.007), P.gold, -0.175, -0.06, 0, { ry: H, metall: true });
        if (nr % 2) teil(kopf, kasten(0.2, 0.06, 0.05, 0.02), P.holzDunkel, 0, -0.1, 0.13);
      }
      // je Gebäude ein Abzeichen des Berufs
      const g = o.gebaeude;
      if (g === 'Post') {
        teil(koerper, kasten(0.17, 0.17, 0.07, 0.02), P.holzHell, -0.2, 0.4, 0.04);
        teil(koerper, quader(0.035, 0.5, 0.24), P.holzHell, 0, 0.56, 0, { rz: -0.6 });
        teil(koerper, kasten(0.1, 0.07, 0.012, 0.004), P.segel, -0.2, 0.5, 0.06);
      } else if (g === 'Uni' || g === 'Bibliothek') {
        for (const s of [-1, 1]) teil(kopf, torus(0.034, 0.007), P.gold, s * 0.06, 0.03, 0.168, { metall: true });
        teil(koerper, zylinder(0.03, 0.03, 0.26, 6), P.segel, -0.17, 0.42, -0.12, { rz: 0.4 });
      } else if (g === 'Bank' || g === 'Boerse') {
        teil(koerper, kugel(0.06, 6, 5), P.segel, 0.18, 0.34, 0.04);
        teil(koerper, zylinder(0.03, 0.03, 0.012, 8), P.gold, 0.18, 0.4, 0.07, { metall: true });
      } else if (g === 'Hafen' || g === 'Marktplatz') {
        teil(koerper, torus(0.13, 0.026), P.tau, -0.1, 0.6, 0, { rz: 0.7, ry: H * 0 });
      } else if (g === 'Codehaus') {
        for (const s of [-1, 1]) teil(kopf, zylinder(0.04, 0.04, 0.03, 8), P.gold, s * 0.065, 0.1, 0.15, { rx: H, metall: true });
        teil(kopf, quader(0.3, 0.025, 0.02), P.pech, 0, 0.1, 0.13);
      } else if (g === 'Atelier') {
        teil(koerper, kasten(0.24, 0.28, 0.02, 0.01), P.segel, 0, 0.47, 0.115);
        teil(koerper, kugel(0.025, 5, 4), P.tuerkis, -0.05, 0.5, 0.125);
        teil(koerper, kugel(0.02, 5, 4), P.gold, 0.06, 0.44, 0.125);
      }
    },
  };
};

/** Bewohner der Bucht: Fischerin, Koch, alter Seebär, Kind, Händler, Trommler */
const bewohner = (i: number, rnd: () => number): Kostuem => {
  const haut = HAUT[Math.floor(rnd() * HAUT.length)]!;
  switch (i % 6) {
    case 0:
      return {
        hemd: P.tuerkis,
        hose: P.rot,
        schuhe: P.holz,
        haut,
        ohneGegenstand: true,
        extras: (t, teil) => {
          const { koerper, arme, kopf } = t;
          // weiter Rock, Schürze, Strohhut, Zopf, Korb voll Fisch
          teil(koerper, zylinder(0.17, 0.26, 0.32, 9), P.rot, 0, 0.27, 0);
          teil(koerper, zylinder(0.262, 0.262, 0.03, 9), P.gold, 0, 0.13, 0);
          teil(koerper, kasten(0.2, 0.3, 0.02, 0.01), P.kalk, 0, 0.3, 0.2, { rx: -0.27 });
          teil(koerper, kasten(0.33, 0.04, 0.23, 0.02), P.kalk, 0, 0.42, 0);
          strohhut(t, teil, P.rot, 0.3);
          teil(kopf, kasten(0.28, 0.16, 0.1, 0.04), P.pech, 0, -0.02, -0.12);
          teil(kopf, zylinder(0.035, 0.025, 0.3, 6), P.pech, 0.08, -0.2, -0.14, { rz: 0.2 });
          for (const s of [-1, 1]) teil(kopf, kugel(0.022, 5, 4), P.gold, s * 0.172, -0.07, 0);
          teil(arme[0]!, zylinder(0.13, 0.1, 0.12, 9), P.tau, -0.02, -0.36, 0.08);
          teil(arme[0]!, torus(0.1, 0.012), P.tau, -0.02, -0.26, 0.08);
          for (let k = 0; k < 3; k++) teil(arme[0]!, kugel(0.035, 6, 4), P.steinHell, -0.06 + k * 0.05, -0.29, 0.08 + (k % 2) * 0.04, { glanz: true }).scale.set(2.2, 1, 0.7);
        },
      };
    case 1:
      return {
        hemd: P.kalk,
        hose: P.treib,
        schuhe: P.pech,
        haut,
        ohneGegenstand: true,
        extras: (t, teil) => {
          const { koerper, arme, kopf } = t;
          // Koch: Mütze, runder Bauch, fleckige Schürze, Kelle, Schnurrbart
          teil(kopf, zylinder(0.14, 0.13, 0.12, 10), P.kalk, 0, 0.17, 0);
          teil(kopf, kugel(0.17, 9, 6), P.kalk, 0, 0.3, 0).scale.set(1, 0.7, 1);
          teil(kopf, quader(0.17, 0.035, 0.03), P.pech, 0, -0.035, 0.168);
          for (const s of [-1, 1]) teil(kopf, kugel(0.03, 6, 4), '#e89a80', s * 0.1, -0.03, 0.135);
          teil(koerper, kugel(0.2, 9, 7), P.kalk, 0, 0.5, 0.06);
          teil(koerper, kasten(0.26, 0.38, 0.03, 0.01), P.segel, 0, 0.4, 0.23, { rx: -0.08 });
          teil(koerper, kugel(0.03, 5, 4), P.rot, 0.05, 0.48, 0.245);
          teil(koerper, kugel(0.022, 5, 4), P.gold, -0.06, 0.38, 0.245);
          teil(koerper, kasten(0.34, 0.035, 0.3, 0.015), P.rot, 0, 0.74, 0);
          teil(arme[1]!, zylinder(0.014, 0.014, 0.36, 5), P.eisen, 0.02, -0.3, 0.16, { rx: H, metall: true });
          teil(arme[1]!, halbkugel(0.055, 8), P.eisen, 0.02, -0.3, 0.36, { rx: Math.PI, metall: true });
          teil(arme[0]!, zylinder(0.09, 0.07, 0.1, 8), P.eisen, -0.02, -0.36, 0.06, { metall: true });
        },
      };
    case 2:
      return {
        hemd: P.blau,
        hose: P.pech,
        schuhe: P.holzDunkel,
        haut,
        ohneGegenstand: true,
        extras: (t, teil) => {
          const { koerper, arme, beine, kopf } = t;
          // alter Seebär: Schiffermütze, weißer Vollbart, Augenklappe, Pfeife, Holzbein, Krückstock
          teil(kopf, zylinder(0.175, 0.18, 0.07, 12), P.blau, 0, 0.12, 0);
          teil(kopf, zylinder(0.19, 0.19, 0.02, 12), P.blau, 0, 0.16, 0);
          teil(kopf, kasten(0.2, 0.02, 0.1, 0.008), P.pech, 0, 0.09, 0.17);
          teil(kopf, kugel(0.02, 5, 4), P.gold, 0, 0.125, 0.18, { metall: true });
          teil(kopf, kasten(0.3, 0.2, 0.12, 0.05), P.kalk, 0, -0.12, 0.09);
          teil(kopf, kasten(0.34, 0.14, 0.14, 0.05), P.kalk, 0, -0.03, -0.08);
          for (const s of [-1, 1]) teil(kopf, quader(0.08, 0.03, 0.02), P.kalk, s * 0.06, 0.075, 0.16, { rz: -s * 0.2 });
          teil(kopf, kasten(0.06, 0.055, 0.02, 0.01), P.pech, 0.06, 0.03, 0.165);
          teil(kopf, quader(0.35, 0.016, 0.3), P.pech, 0, 0.06, 0, { rz: -0.25 });
          teil(kopf, zylinder(0.01, 0.01, 0.12, 4), P.holzDunkel, -0.05, -0.06, 0.22, { rx: H });
          teil(kopf, zylinder(0.025, 0.02, 0.045, 6), P.holzDunkel, -0.05, -0.045, 0.28);
          for (const s of [-1, 1]) for (const y of [0.47, 0.56, 0.65]) teil(koerper, kugel(0.016, 6, 4), P.gold, s * 0.06, y, 0.115, { metall: true });
          teil(koerper, kasten(0.34, 0.07, 0.24, 0.03), P.blau, 0, 0.73, 0);
          teil(beine[0]!, zylinder(0.03, 0.022, 0.24, 6), P.holzHell, 0, -0.26, 0);
          teil(beine[0]!, kasten(0.125, 0.045, 0.135, 0.015), P.pech, 0, -0.13, 0);
          teil(arme[1]!, zylinder(0.016, 0.02, 0.6, 5), P.holzDunkel, 0.03, -0.4, 0.1);
          teil(arme[1]!, quader(0.03, 0.03, 0.12), P.holzDunkel, 0.03, -0.1, 0.1);
        },
      };
    case 3:
      return {
        hemd: P.gold,
        hose: P.blau,
        schuhe: haut,
        haut,
        groesse: 0.66,
        ohneGegenstand: true,
        extras: (t, teil) => {
          const { koerper, arme, kopf } = t;
          // Kind: Papierhut wie ein Schiffchen, Holzschwert, Flicken, Sommersprossen
          teil(kopf, giebel(0.42, 0.24, 0.2), P.kalk, 0, 0.1, 0);
          teil(kopf, kasten(0.44, 0.05, 0.24, 0.015), P.kalk, 0, 0.11, 0);
          teil(kopf, quader(0.1, 0.025, 0.012), P.rot, 0, 0.2, 0.105);
          teil(kopf, kasten(0.3, 0.1, 0.1, 0.04), P.holz, 0, 0.02, -0.12);
          for (const s of [-1, 1]) {
            teil(kopf, kugel(0.03, 6, 4), '#f0a890', s * 0.1, -0.035, 0.135);
            teil(kopf, kugel(0.009, 4, 3), '#c98a5a', s * 0.07, -0.01, 0.16);
          }
          teil(koerper, kasten(0.09, 0.09, 0.012, 0.004), P.rot, 0.07, 0.5, 0.115, { rz: 0.2 });
          teil(koerper, quader(0.05, 0.44, 0.236), P.tuerkis, 0, 0.55, 0, { rz: -0.6 });
          teil(arme[1]!, quader(0.03, 0.03, 0.4), P.holzHell, 0.02, -0.31, 0.2);
          teil(arme[1]!, quader(0.14, 0.03, 0.03), P.holzHell, 0.02, -0.31, 0.05);
        },
      };
    case 4:
      return {
        hemd: P.kalk,
        hose: P.tuerkis,
        schuhe: P.rot,
        haut,
        extras: (t, teil) => {
          const { koerper, kopf } = t;
          // Händler: Turban mit Edelstein, rote Weste, Kiepe mit Teppich, Töpfen und Laterne
          teil(kopf, kugel(0.2, 10, 7), P.gold, 0, 0.1, 0).scale.set(1, 0.6, 1);
          teil(kopf, kugel(0.13, 8, 6), P.gold, 0.03, 0.2, -0.02).scale.set(1, 0.7, 1);
          teil(kopf, kugel(0.03, 6, 5), P.tuerkis, 0, 0.12, 0.185, { glanz: true });
          teil(kopf, kegel(0.02, 0.14, 4), P.rot, 0, 0.26, 0.14);
          teil(kopf, quader(0.18, 0.03, 0.03), P.pech, 0, -0.035, 0.168);
          teil(kopf, kegel(0.035, 0.1, 4), P.pech, 0, -0.14, 0.15, { rx: Math.PI });
          for (const s of [-1, 1]) teil(koerper, kasten(0.11, 0.34, 0.24, 0.03), P.rot, s * 0.115, 0.56, 0);
          for (const s of [-1, 1]) teil(koerper, quader(0.015, 0.3, 0.012), P.gold, s * 0.065, 0.56, 0.122);
          teil(koerper, kasten(0.34, 0.06, 0.24, 0.02), P.gold, 0, 0.4, 0);
          teil(koerper, zylinder(0.19, 0.24, 0.16, 8), P.tuerkis, 0, 0.3, 0);
          teil(koerper, kasten(0.3, 0.36, 0.16, 0.03), P.tau, 0, 0.6, -0.2);
          teil(koerper, zylinder(0.06, 0.06, 0.44, 8), P.rot, 0, 0.82, -0.2, { rz: H });
          teil(koerper, zylinder(0.064, 0.064, 0.05, 8), P.gold, 0.12, 0.82, -0.2, { rz: H });
          teil(koerper, kugel(0.06, 7, 5), P.gold, 0.19, 0.5, -0.22, { metall: true });
          teil(koerper, kasten(0.05, 0.08, 0.05, 0.015), P.lampe, -0.19, 0.46, -0.22, { leuchten: '#ffb347' });
          teil(koerper, quader(0.02, 0.1, 0.02), P.eisen, -0.19, 0.55, -0.22);
        },
      };
    default:
      return {
        hemd: P.rot,
        hose: P.kalk,
        schuhe: P.pech,
        haut,
        ohneGegenstand: true,
        extras: (t, teil) => {
          const { koerper, arme, kopf } = t;
          // Trommler: hoher Hut mit Feder, gekreuzte Riemen, Trommel vor dem Bauch, Schlägel
          teil(kopf, zylinder(0.15, 0.17, 0.2, 10), P.pech, 0, 0.2, 0);
          teil(kopf, kasten(0.2, 0.02, 0.1, 0.008), P.pech, 0, 0.11, 0.17);
          teil(kopf, kasten(0.08, 0.09, 0.015, 0.006), P.gold, 0, 0.2, 0.165, { metall: true });
          teil(kopf, kegel(0.03, 0.2, 5), P.kalk, 0, 0.4, 0.05);
          teil(kopf, kasten(0.26, 0.1, 0.1, 0.04), P.holz, 0, 0.0, -0.12);
          for (const q of [-1, 1]) teil(koerper, quader(0.05, 0.46, 0.236), P.kalk, 0, 0.55, 0, { rz: q * 0.62 });
          for (const s of [-1, 1]) teil(koerper, kasten(0.1, 0.035, 0.14, 0.015), P.gold, s * 0.2, 0.745, 0);
          teil(koerper, zylinder(0.15, 0.15, 0.17, 10), P.rot, 0, 0.42, 0.22, { rx: 0.35 });
          teil(koerper, zylinder(0.155, 0.155, 0.025, 10), P.kalk, 0, 0.5, 0.25, { rx: 0.35 });
          teil(koerper, zylinder(0.155, 0.155, 0.025, 10), P.gold, 0, 0.35, 0.195, { rx: 0.35 });
          for (let k = 0; k < 6; k++) teil(koerper, quader(0.012, 0.16, 0.012), P.tau, Math.cos(k * 1.05) * 0.152, 0.42 - Math.sin(k * 1.05) * 0.05, 0.22 + Math.sin(k * 1.05) * 0.15, { rx: 0.35 });
          for (const arm of arme) teil(arm, zylinder(0.012, 0.016, 0.26, 5), P.holzHell, 0, -0.26, 0.13, { rx: H - 0.4 });
        },
      };
  }
};

// ---- Fahrzeuge ------------------------------------------------------------------------------------------

interface Regung {
  bauen(b: Bausatz): void;
  pos: V3;
  tick(o: THREE.Object3D, t: number): void;
}
/** Gefährt aus einem festen Teil und wenigen beweglichen (Räder, Beine) */
function gefaehrt(bauen: (b: Bausatz) => void, regungen: Regung[], tick?: (o: THREE.Object3D, t: number) => void): Fahrzeug {
  const b = new Bausatz();
  bauen(b);
  const innen = b.fertig();
  innen.scale.setScalar(0.85);
  const teile = regungen.map((r) => {
    const u = new Bausatz();
    r.bauen(u);
    const g = u.fertig();
    g.position.set(...r.pos);
    innen.add(g);
    return { g, tick: r.tick };
  });
  const obj = new THREE.Group();
  obj.add(innen);
  return {
    obj,
    tick: (t) => {
      for (const x of teile) x.tick(x.g, t);
      tick?.(innen, t);
    },
  };
}
/** Speichenrad (Achse entlang z, Mitte im Ursprung) */
function speichenrad(u: Bausatz, r: number, z: number) {
  u.teil(torus(r, r * 0.16), P.holzDunkel, 0, 0, z);
  for (let i = 0; i < 3; i++) u.teil(quader(r * 2, r * 0.14, 0.02), P.holzDunkel, 0, 0, z, { rz: (i * Math.PI) / 3 });
  u.teil(zylinder(r * 0.22, r * 0.22, 0.05, 6), P.holzDunkel, 0, 0, z, { rx: H });
}
const raeder = (r: number, x: number, breit: number, tempo = 5): Regung => ({
  bauen: (u) => {
    speichenrad(u, r, breit);
    speichenrad(u, r, -breit);
    u.teil(zylinder(0.02, 0.02, breit * 2, 5), P.holzDunkel, 0, 0, 0, { rx: H });
  },
  pos: [x, r, 0],
  tick: (o, t) => void (o.rotation.z = -t * tempo),
});
/** ein Bein, das aus der Hüfte schwingt (phase 0 oder π) */
const bein = (x: number, y: number, z: number, lang: number, farbe: string, fuss: string, phase: number, tempo = 9, dick = 0.06): Regung => ({
  bauen: (u) => {
    u.teil(quader(dick, lang, dick + 0.01), farbe, 0, -lang / 2, 0);
    u.teil(quader(dick + 0.04, 0.03, dick + 0.02), fuss, 0.015, -lang + 0.015, 0);
  },
  pos: [x, y, z],
  tick: (o, t) => void (o.rotation.z = Math.sin(t * tempo + phase) * 0.55),
});
/** kleiner Matrose für die Gefährte (steht bei x, Blick nach +x) – ohne Beine */
function fuhrmann(b: Bausatz, x: number, y: number, hemd: string, haut: string, o: { hut?: 'tuch' | 'stroh'; z?: number } = {}) {
  const z = o.z ?? 0;
  b.teil(kasten(0.13, 0.19, 0.19, 0.04), P.kalk, x, y + 0.1, z);
  for (const yy of [0.04, 0.1, 0.16]) b.teil(kasten(0.134, 0.028, 0.194, 0.01), hemd, x, y + yy, z);
  b.teil(kugel(0.075, 8, 6), haut, x, y + 0.27, z);
  if (o.hut === 'stroh') {
    b.teil(zylinder(0.12, 0.13, 0.015, 9), P.stroh, x, y + 0.32, z);
    b.teil(zylinder(0.06, 0.075, 0.06, 8), P.stroh, x, y + 0.35, z);
  } else {
    b.teil(halbkugel(0.08, 8), hemd, x, y + 0.285, z);
    b.teil(kugel(0.02, 5, 4), hemd, x - 0.08, y + 0.28, z + 0.03);
  }
  for (const q of [-1, 1]) b.teil(kugel(0.01, 4, 3), P.pech, x + 0.068, y + 0.28, z + q * 0.03);
}

/** Handkarren voller Fässer, ein Matrose schiebt */
function handkarren(farbe: string, i: number): Fahrzeug {
  const haut = HAUT[i % HAUT.length]!;
  return gefaehrt(
    (b) => {
      b.teil(kasten(0.52, 0.05, 0.36, 0.01), P.holz, 0.14, 0.26, 0);
      for (const q of [-1, 1]) b.teil(kasten(0.52, 0.1, 0.025, 0.01), P.holzHell, 0.14, 0.33, q * 0.18);
      b.teil(kasten(0.025, 0.1, 0.36, 0.01), P.holzHell, 0.4, 0.33, 0);
      fass(b, 0.26, 0.285, -0.07, 0.62, P.holz, P.eisen);
      fass(b, 0.03, 0.285, 0.06, 0.62, P.holzHell, P.eisen);
      b.teil(zylinder(0.085, 0.085, 0.24, 8), farbe, 0.2, 0.56, 0.02, { rz: H });
      for (const q of [-1, 1]) {
        stab(b, P.holzDunkel, [-0.1, 0.27, q * 0.15], [-0.44, 0.44, q * 0.15], 0.025);
        stab(b, haut, [-0.52, 0.56, q * 0.11], [-0.42, 0.45, q * 0.15], 0.04);
      }
      b.teil(quader(0.03, 0.2, 0.03), P.holzDunkel, -0.06, 0.13, 0);
      fuhrmann(b, -0.55, 0.42, farbe, haut);
    },
    [raeder(0.16, 0.18, 0.21), bein(-0.55, 0.42, -0.05, 0.4, P.holzDunkel, haut, 0), bein(-0.55, 0.42, 0.05, 0.4, P.holzDunkel, haut, Math.PI)],
    (o, t) => void (o.position.y = Math.abs(Math.sin(t * 9 + i)) * 0.012),
  );
}
/** Eselkarren mit Früchten, der Fuhrmann döst unterm Strohhut */
function eselkarren(farbe: string, i: number): Fahrzeug {
  const fell = [P.treib, '#8a7a68', P.holzHell][i % 3]!;
  const fellD = dunkler(fell, 0.14);
  const beinpaar = (phase: number, vz: number): Regung => ({
    bauen: (u) => {
      for (const [bx, bz] of [[0.16, vz], [-0.14, -vz]] as const) {
        u.teil(quader(0.045, 0.26, 0.045), fell, bx, -0.13, bz);
        u.teil(quader(0.05, 0.04, 0.05), fellD, bx, -0.24, bz);
      }
    },
    pos: [0.3, 0.27, 0],
    tick: (o, t) => {
      const s = Math.sin(t * 8 + phase);
      o.position.x = 0.3 + s * 0.035;
      o.position.y = 0.27 + Math.max(0, Math.cos(t * 8 + phase)) * 0.03;
    },
  });
  return gefaehrt(
    (b) => {
      // Esel
      b.teil(kasten(0.4, 0.18, 0.17, 0.07), fell, 0.3, 0.35, 0);
      b.teil(quader(0.09, 0.22, 0.1), fell, 0.5, 0.48, 0, { rz: -0.6 });
      b.teil(kasten(0.2, 0.11, 0.11, 0.04), fell, 0.6, 0.56, 0);
      b.teil(kasten(0.07, 0.08, 0.1, 0.03), P.kalk, 0.69, 0.54, 0);
      for (const q of [-1, 1]) {
        b.teil(kegel(0.025, 0.16, 4), fellD, 0.53, 0.68, q * 0.04, { rz: 0.25 });
        b.teil(kugel(0.01, 4, 3), P.pech, 0.63, 0.59, q * 0.055);
      }
      b.teil(quader(0.03, 0.18, 0.03), fellD, 0.09, 0.33, 0, { rz: 0.4 });
      b.teil(quader(0.04, 0.2, 0.025), fellD, 0.47, 0.5, 0, { rz: -0.6 });
      b.teil(kasten(0.14, 0.04, 0.19, 0.015), farbe, 0.3, 0.45, 0);
      // Deichsel und Karren
      for (const q of [-1, 1]) b.teil(quader(0.46, 0.022, 0.022), P.holzDunkel, 0.08, 0.3, q * 0.11);
      b.teil(kasten(0.5, 0.05, 0.38, 0.01), P.holz, -0.34, 0.27, 0);
      for (const q of [-1, 1]) b.teil(kasten(0.5, 0.14, 0.025, 0.01), P.holzHell, -0.34, 0.36, q * 0.19);
      b.teil(kasten(0.025, 0.14, 0.38, 0.01), P.holzHell, -0.59, 0.36, 0);
      // Ladung: Kiste mit Früchten, Sack, Tuch in der Wagenfarbe
      b.teil(kasten(0.2, 0.14, 0.26, 0.02), P.holzHell, -0.47, 0.37, 0);
      for (let k = 0; k < 4; k++) b.teil(kugel(0.045, 6, 4), k % 2 ? P.gold : P.gruen, -0.51 + (k % 2) * 0.08, 0.46, -0.05 + Math.floor(k / 2) * 0.1);
      b.teil(kasten(0.18, 0.1, 0.3, 0.04), farbe, -0.26, 0.36, 0);
      fuhrmann(b, -0.14, 0.36, farbe, HAUT[(i + 1) % HAUT.length]!, { hut: 'stroh' });
    },
    [raeder(0.15, -0.36, 0.22, 4.5), beinpaar(0, 0.05), beinpaar(Math.PI, -0.05)],
    (o, t) => void (o.position.y = Math.abs(Math.sin(t * 8 + i)) * 0.012),
  );
}
/** zwei Träger schleppen eine Schatztruhe an Stangen */
function traeger(farbe: string, i: number): Fahrzeug {
  const h1 = HAUT[i % HAUT.length]!;
  const h2 = HAUT[(i + 2) % HAUT.length]!;
  return gefaehrt(
    (b) => {
      for (const q of [-1, 1]) b.teil(zylinder(0.015, 0.015, 1.0, 5), P.holzDunkel, 0, 0.6, q * 0.14, { rz: H });
      b.teil(kasten(0.4, 0.03, 0.34, 0.01), P.holz, 0, 0.5, 0);
      for (const sx of [-1, 1]) for (const q of [-1, 1]) b.teil(zylinder(0.006, 0.006, 0.1, 3), P.tau, sx * 0.17, 0.55, q * 0.14);
      b.teil(kasten(0.44, 0.04, 0.3, 0.015), farbe, 0, 0.52, 0);
      truhe(b, 0, 0.53, 0, 0, { s: 0.85, offen: i % 2 === 0 });
      for (const [x, haut] of [[0.42, h1], [-0.42, h2]] as const) {
        fuhrmann(b, x, 0.42, x > 0 ? farbe : P.holzDunkel, haut, { hut: x > 0 ? 'tuch' : 'stroh' });
        for (const q of [-1, 1]) stab(b, haut, [x, 0.58, q * 0.11], [x, 0.61, q * 0.14], 0.04);
      }
    },
    [bein(0.42, 0.42, -0.05, 0.4, P.holzDunkel, h1, 0), bein(0.42, 0.42, 0.05, 0.4, P.holzDunkel, h1, Math.PI), bein(-0.42, 0.42, -0.05, 0.4, P.holz, h2, Math.PI), bein(-0.42, 0.42, 0.05, 0.4, P.holz, h2, 0)],
    (o, t) => void (o.position.y = Math.abs(Math.sin(t * 9 + i)) * 0.015),
  );
}

// ---- Umland: das Meer ringsum, Inseln, Fort, Wrack, Schiffe ----------------------------------------------

/** Meeresspiegel (das Gelände fällt vom Dorf weg ab, huegel < 0) */
const MEER = -0.09;

/** Das Meer: eine Fläche, nach außen gröber; Farbe und Deckkraft nach der Wassertiefe, Schaumsaum am Strand */
function meerBauen(k: UmlandKontext) {
  const n = k.sparsam ? 70 : 130;
  const pos = new Float32Array((n + 1) * (n + 1) * 3);
  const col = new Float32Array((n + 1) * (n + 1) * 4);
  const uv = new Float32Array((n + 1) * (n + 1) * 2);
  const schaum = new THREE.Color('#f2fff8');
  const flach = new THREE.Color('#9fe9d8');
  const mittel = new THREE.Color('#2fc1c4');
  const tief = new THREE.Color('#1b7fb4');
  const c = new THREE.Color();
  const ort = (u: number) => Math.sign(u) * (50 * Math.abs(u) + 120 * Math.abs(u) ** 3);
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) {
      const p = j * (n + 1) + i;
      const x = k.mitte.x + ort((i / n) * 2 - 1);
      const z = k.mitte.z + ort((j / n) * 2 - 1);
      const tw = MEER - k.hoehe(x, z);
      // weiter draußen wirkt das Wasser tiefer (sonst liegen überall helle Sandbänke)
      const fern = Math.max(0, Math.max(k.grenzen.minX - x, x - k.grenzen.maxX, k.grenzen.minZ - z, z - k.grenzen.maxZ) - 11);
      const t = tw > 0.02 ? tw + fern * 0.045 : tw;
      pos[p * 3] = x;
      pos[p * 3 + 1] = 0;
      pos[p * 3 + 2] = z;
      uv[p * 2] = x / 13;
      uv[p * 2 + 1] = z / 13;
      if (t < 0.05) c.copy(schaum).lerp(flach, Math.max(0, t) / 0.05);
      else if (t < 0.4) c.copy(flach).lerp(mittel, (t - 0.05) / 0.35);
      else c.copy(mittel).lerp(tief, Math.min(1, (t - 0.4) / 1.0));
      col[p * 4] = c.r;
      col[p * 4 + 1] = c.g;
      col[p * 4 + 2] = c.b;
      col[p * 4 + 3] = t < 0 ? Math.max(0, 0.6 + t * 10) : Math.min(0.92, Math.max(0.6 - t * 2.5, 0.42 + t * 0.75));
    }
  const index: number[] = [];
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const a = j * (n + 1) + i;
      const d = a + n + 1;
      // trockene Felder (Dorf) auslassen
      if (col[a * 4 + 3]! + col[(a + 1) * 4 + 3]! + col[d * 4 + 3]! + col[(d + 1) * 4 + 3]! <= 0) continue;
      index.push(a, d, a + 1, a + 1, d, d + 1);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  // Glitzern: kurze helle Wellenbögen, nahtlos gekachelt
  const tex = canvasTextur(256, 256, (g) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, 256, 256);
    g.lineCap = 'round';
    let s = 7;
    const r = () => ((s = (s * 16807) % 2147483647) % 10000) / 10000;
    for (let i = 0; i < 30; i++) {
      const x = r() * 256;
      const y = r() * 256;
      const l = 12 + r() * 30;
      g.strokeStyle = `rgba(255,255,255,${0.3 + r() * 0.6})`;
      g.lineWidth = 1.5 + r() * 2.5;
      for (const dx of [-256, 0, 256])
        for (const dy of [-256, 0, 256]) {
          g.beginPath();
          g.moveTo(x + dx - l / 2, y + dy);
          g.quadraticCurveTo(x + dx, y + dy - 6, x + dx + l / 2, y + dy);
          g.stroke();
        }
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 0.22, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.2, depthWrite: false });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = MEER;
  mesh.renderOrder = -1;
  mesh.userData.eigen = true;
  mesh.name = 'meer';
  return { mesh, mat, tex };
}

/** Insel: Sockel im Wasser, Sandkuppe (Höhe h über dem Wasser), grüne Mitte */
function insel(b: Bausatz, x: number, z: number, r: number, h: number, gruen = 0.62) {
  b.teil(zylinder(r, r * 1.3, 2.6, 14), P.sandNass, x, -1.5, z);
  b.teil(halbkugel(r, 18), P.sand, x, -0.2, z, { sy: (h + 0.2) / r });
  if (gruen) b.teil(halbkugel(r * gruen, 14), P.gruen, x, -0.2, z, { sy: (h + 0.3) / (r * gruen) });
}
/** Höhe der Sandkuppe im Abstand d von der Inselmitte */
const inselY = (r: number, h: number, d: number) => -0.2 + (h + 0.2) * Math.sqrt(Math.max(0, 1 - (d / r) ** 2));

/** Felsen im Meer (Klippe) */
function klippe(b: Bausatz, x: number, z: number, s: number, rnd: () => number) {
  b.teil(ikosaeder(1.0 * s, 0), P.stein, x, 0.1 * s, z, { flach: true, sy: 0.8, ry: rnd() * 3 });
  b.teil(ikosaeder(0.6 * s, 0), P.steinHell, x + 0.9 * s, -0.05, z + 0.4 * s, { flach: true, ry: rnd() * 3 });
  b.teil(ikosaeder(0.45 * s, 0), P.stein, x - 0.8 * s, -0.05, z - 0.5 * s, { flach: true, ry: rnd() * 3 });
}

/** Möwenschwarm, der über einer Stelle kreist */
function schwarm(b: Bausatz, x: number, y: number, z: number, r: number, n: number, tempo: number) {
  kreisend(
    b,
    x,
    y,
    z,
    r,
    (u) => {
      for (let i = 0; i < n; i++) {
        const ox = -i * 0.9 + (i % 2) * 0.3;
        const oy = (i % 3) * 0.4;
        const oz = (i % 2 ? 1 : -1) * i * 0.45;
        u.teil(kugel(0.11, 6, 5), P.kalk, ox, oy, oz, { sx: 1.9 });
        for (const q of [-1, 1]) {
          u.teil(quader(0.17, 0.016, 0.4), P.kalk, ox, oy + 0.07, oz + q * 0.22, { rx: -q * 0.4 });
          u.teil(quader(0.12, 0.016, 0.3), P.steinHell, ox - 0.02, oy + 0.1, oz + q * 0.52, { rx: q * 0.25 });
        }
        u.teil(kegel(0.03, 0.12, 4), P.gold, ox + 0.26, oy, oz, { rz: -H });
      }
    },
    { tempo, hub: 0.5, neigung: 0 },
  );
}

/** Delfin (Schnauze nach +x, Mitte im Ursprung) */
function delfin(u: Bausatz) {
  const grau = '#5d86a6';
  u.teil(kugel(0.3, 9, 7), grau, 0, 0, 0, { sx: 2.5, sy: 0.9, sz: 0.85 });
  u.teil(kugel(0.24, 8, 6), P.steinHell, 0.05, -0.08, 0, { sx: 2.3, sy: 0.7, sz: 0.75 });
  u.teil(kegel(0.09, 0.34, 6), grau, 0.86, -0.03, 0, { rz: -H });
  u.teil(giebel(0.34, 0.3, 0.05), grau, -0.08, 0.2, 0, { rz: -0.35 });
  u.teil(kegel(0.13, 0.5, 6), grau, -0.82, 0.02, 0, { rz: H });
  u.teil(giebel(0.2, 0.3, 0.5), grau, -1.1, 0.02, 0, { rz: H });
  for (const q of [-1, 1]) u.teil(quader(0.26, 0.03, 0.12), grau, 0.25, -0.2, q * 0.22, { rz: -0.5, ry: q * 0.4 });
}

const piratenUmland = (k: UmlandKontext): Umland => {
  const { grenzen: g, mitte, rnd, sparsam } = k;
  const bx = (g.maxX - g.minX) / 2;
  const bz = (g.maxZ - g.minZ) / 2;
  const meer = meerBauen(k);
  // ein Material für alles, was nachts leuchtet (Fenster des Forts, Leuchtfeuer, Laternen)
  const schein = new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0, depthWrite: false });
  const glut = (b: Bausatz, x: number, y: number, z: number, r: number) => b.teil(kugel(r, 10, 8), schein, x, y, z, { keinSchatten: true });
  const fenst = (b: Bausatz, x: number, y: number, z: number, ry: number, w: number, h: number) =>
    b.mit(x, y, z, ry, () => {
      b.teil(quader(w, h, 0.06), P.pech, 0, 0, 0);
      b.teil(quader(w * 0.8, h * 0.85, 0.02), schein, 0, 0, 0.035, { keinSchatten: true });
    });

  // Lage der Wahrzeichen
  const schatz = V(g.minX - 21, 0, mitte.z - 5);
  const fort = V(g.maxX + 22, 0, mitte.z - 9);
  const feuer = V(g.maxX + 15, 0, g.maxZ + 15);
  const wrack = V(mitte.x + 7, 0, g.minZ - 19);
  const eilande: [number, number, number][] = [
    [g.minX - 14, g.minZ - 18, 3.4],
    [g.maxX + 9, g.minZ - 23, 2.6],
    [g.minX - 17, g.maxZ + 14, 2.9],
    [mitte.x - 12, g.minZ - 29, 2.2],
  ];
  const frei = (x: number, z: number, r: number) => [schatz, fort, feuer, wrack].every((p) => Math.hypot(p.x - x, p.z - z) > r + 7) && eilande.every(([ex, ez, er]) => Math.hypot(ex - x, ez - z) > r + er + 1);
  let rauchOrt = null as THREE.Vector3 | null;
  let rauchRichtung = V(1, 0, 0);

  const u = umlandAus(
    (b) => {
      // --- Strand rund ums Dorf: Palmen, gestrandete Boote, Treibholz, Netzgestelle ---
      const aussen = (x: number, z: number) => Math.max(g.minX - x, x - g.maxX, g.minZ - z, z - g.maxZ);
      const amWeg = (x: number, z: number) => k.ausgaenge.some((a) => (a.dx ? Math.abs(z - a.z) < 1.7 && Math.sign(x - mitte.x) === Math.sign(a.dx) : Math.abs(x - a.x) < 1.7 && Math.sign(z - mitte.z) === Math.sign(a.dz)));
      let palmen = 0;
      const zielPalmen = sparsam ? 26 : 64;
      for (let i = 0; i < 900 && palmen < zielPalmen; i++) {
        const x = g.minX - 7 + rnd() * (bx * 2 + 14);
        const z = g.minZ - 7 + rnd() * (bz * 2 + 14);
        const d = aussen(x, z);
        if (d < 1.3 || d > 6.4 || amWeg(x, z) || k.hoehe(x, z) < MEER + 0.05) continue;
        // vorn (zur Kamera) lichter, damit das Dorf zu sehen bleibt
        if (z > g.maxZ && rnd() < 0.6) continue;
        const s = 1.25 + rnd() * 0.75;
        palme(b, x, z, s, rnd, k.hoehe(x, z), { hoch: 6 + Math.floor(rnd() * 3) });
        if (rnd() < 0.45) palme(b, x + 0.5 + rnd() * 0.5, z + (rnd() - 0.5), s * 0.72, rnd, k.hoehe(x, z), { nuesse: false });
        if (rnd() < 0.35) tropenbusch(b, x - 0.6, k.hoehe(x, z), z + 0.5, 1.4 + rnd(), [P.rot, P.gold, null][Math.floor(rnd() * 3)]!);
        palmen++;
      }
      let dinge = 0;
      for (let i = 0; i < 400 && dinge < (sparsam ? 8 : 22); i++) {
        const x = g.minX - 8 + rnd() * (bx * 2 + 16);
        const z = g.minZ - 8 + rnd() * (bz * 2 + 16);
        const d = aussen(x, z);
        const y = k.hoehe(x, z);
        if (d < 4.2 || d > 6.6 || amWeg(x, z) || y < MEER + 0.02 || y > -0.01) continue;
        const art = dinge % 5;
        if (art === 0) boot(b, x, y - 0.03, z, rnd() * TAU, { s: 1.7, farbe: [P.blau, P.rot, P.tuerkis][dinge % 3]!, ruder: false });
        else if (art === 1) {
          // Treibholz mit Seestern
          stab(b, P.treib, [x - 0.8, y + 0.07, z], [x + 0.7, y + 0.1, z + 0.5], 0.14);
          stab(b, P.treib, [x + 0.1, y + 0.1, z + 0.2], [x + 0.5, y + 0.45, z - 0.1], 0.07);
          seestern(b, x - 0.3, y + 0.02, z + 0.6, rnd() * 3, 1.8);
        } else if (art === 2) {
          // Netz zum Trocknen
          for (const q of [-1, 1]) b.teil(zylinder(0.04, 0.05, 1.5, 6), P.holzDunkel, x + q * 0.9, y + 0.75, z);
          netz(b, [x - 0.9, y + 1.45, z], [x + 0.9, y + 1.45, z], 1.0);
          fass(b, x + 1.3, y, z + 0.3, 1.2, P.holz, P.eisen);
        } else if (art === 3) {
          klippe(b, x, z, 0.5 + rnd() * 0.3, rnd);
          sitzmoewe(b, x, y + 0.42, z, rnd() * 6);
        } else {
          kiste(b, x, y, z, 1.4, P.holzHell, rnd());
          fass(b, x + 0.6, y, z + 0.2, 1.1, P.holz, P.eisen);
          anker(b, x - 0.7, y, z + 0.3, { s: 1.5, ry: rnd() * 3 });
        }
        dinge++;
      }

      // --- Stege an den Ausgängen: Bohlenweg über den Strand, Steg ins Wasser, Boote, Laterne ---
      for (const [nr, a] of k.ausgaenge.entries()) {
        const px = a.dx > 0 ? g.maxX : a.dx < 0 ? g.minX : a.x;
        const pz = a.dz > 0 ? g.maxZ : a.dz < 0 ? g.minZ : a.z;
        const ry = Math.atan2(-a.dz, a.dx);
        const lang = sparsam ? 6 : 8.5;
        b.mit(px, 0, pz, ry, () => {
          for (let i = 0; i < 12; i++) b.teil(quader(0.3, 0.04, 1.3 + (i % 3) * 0.08), i % 2 ? P.holzHell : P.treib, 0.6 + i * 0.4, 0.02, (i % 2) * 0.04, { ry: ((i % 3) - 1) * 0.03 });
          const x0 = 5.4;
          for (let i = 0; i < lang / 0.36; i++) b.teil(quader(0.31, 0.06, 1.5 + (i % 4 === 1 ? 0.12 : 0)), i % 3 === 1 ? P.treib : i % 3 ? P.holzHell : P.holz, x0 + i * 0.36, 0.2, 0, { ry: ((i % 5) - 2) * 0.012 });
          for (const q of [-1, 1]) b.teil(quader(lang, 0.09, 0.09), P.holzDunkel, x0 + lang / 2 - 0.15, 0.13, q * 0.6);
          for (let i = 0; i <= lang / 1.7; i++)
            for (const q of [-1, 1]) {
              const hoch = i % 2 ? 1.0 : 0.45;
              b.teil(zylinder(0.075, 0.09, 2.4 + hoch, 6), P.holzDunkel, x0 + 0.1 + i * 1.7, hoch - (2.4 + hoch) / 2, q * 0.72);
              if (i % 2) b.teil(zylinder(0.1, 0.1, 0.08, 6), P.tau, x0 + 0.1 + i * 1.7, hoch - 0.2, q * 0.72);
            }
          seil(b, [x0 + 1.8, 0.8, 0.72], [x0 + 5.2, 0.8, 0.72], { hang: 0.3, dick: 0.03, n: 6 });
          // Kopf des Stegs: breiter, Laterne, Fässer, Möwe
          const xe = x0 + lang;
          b.teil(kasten(1.5, 0.07, 2.4, 0.02), P.holz, xe + 0.5, 0.2, 0);
          for (const q of [-1, 1]) for (const e of [0, 1]) b.teil(zylinder(0.085, 0.1, 3.2, 6), P.holzDunkel, xe - 0.1 + e * 1.2, -0.85, q * 1.1);
          b.teil(zylinder(0.045, 0.06, 1.9, 6), P.holzDunkel, xe + 1.05, 1.15, -1.0);
          b.teil(quader(0.5, 0.05, 0.05), P.holzDunkel, xe + 0.85, 2.05, -1.0);
          b.teil(kasten(0.2, 0.26, 0.2, 0.03), P.eisen, xe + 0.65, 1.8, -1.0);
          b.teil(kasten(0.14, 0.18, 0.22, 0.02), P.lampe, xe + 0.65, 1.8, -1.0, { leuchten: '#ffb347' });
          glut(b, xe + 0.65, 1.8, -1.0, 0.42);
          fass(b, xe + 0.8, 0.235, 0.7, 1.5, P.holz, P.eisen);
          fass(b, xe + 0.3, 0.235, 0.9, 1.2, P.holzHell, P.eisen);
          kiste(b, xe + 0.9, 0.235, -0.3, 1.5, P.holzHell, 0.3);
          sitzmoewe(b, xe + 1.05, 2.12, -1.0, 1 + nr);
          taurolle(b, xe + 0.2, 0.235, -0.75, 1.5);
          // Boote am Steg wippen
          wippend(b, x0 + 2.4, MEER - 0.1, -1.55, (w) => boot(w, 0, 0, 0, 0.15, { s: 2.0, farbe: [P.rot, P.blau, P.tuerkis, P.gold][nr % 4]! }), { hub: 0.05, tempo: 1.1 + nr * 0.13, schaukel: 0.04 });
          if (!sparsam)
            wippend(
              b,
              x0 + 5.6,
              MEER - 0.1,
              1.7,
              (w) => {
                boot(w, 0, 0, 0, Math.PI - 0.2, { s: 2.3, farbe: [P.tuerkis, P.kalk, P.rot, P.blau][nr % 4]!, ruder: false });
                w.teil(zylinder(0.03, 0.045, 2.2, 6), P.holzDunkel, 0.1, 1.3, 0);
                w.teil(giebel(1.3, 1.7, 0.02), P.segel, 0.14, 0.55, 0, { rz: 0 });
              },
              { hub: 0.06, tempo: 0.9 + nr * 0.1, schaukel: 0.05 },
            );
        });
      }

      // --- Schatzinsel: Totenkopffelsen, rotes Kreuz, Truhe, gepunktete Spur ---
      {
        const r = 5.4;
        const h = 1.15;
        insel(b, schatz.x, schatz.z, r, h, 0.5);
        b.mit(schatz.x, 0, schatz.z, Math.atan2(mitte.x - schatz.x, mitte.z - schatz.z), () => {
          // Totenkopffelsen (schaut zum Dorf)
          b.mit(-0.6, h - 0.1, -1.4, 0.1, () => {
            b.teil(kugel(1.7, 12, 9), P.steinHell, 0, 1.75, 0, { flach: true, sy: 0.95, sz: 0.92 });
            b.teil(kasten(1.9, 1.0, 1.7, 0.3), P.steinHell, 0, 0.5, 0.15);
            for (const q of [-1, 1]) {
              b.teil(kugel(0.46, 8, 6), P.pech, q * 0.62, 1.95, 1.3, { sz: 0.5 });
              b.teil(kugel(0.12, 6, 5), schein, q * 0.62, 1.95, 1.36, { keinSchatten: true });
            }
            b.teil(kegel(0.2, 0.42, 3), P.pech, 0, 1.32, 1.52, { flach: true });
            b.teil(kasten(1.25, 0.5, 0.2, 0.08), P.pech, 0, 0.62, 1.0);
            for (let i = -3; i <= 3; i++) b.teil(kasten(0.15, 0.24, 0.12, 0.03), P.kalk, i * 0.18, 0.82, 1.05);
            for (let i = -3; i <= 3; i++) b.teil(kasten(0.15, 0.2, 0.12, 0.03), P.kalk, i * 0.18 + 0.05, 0.42, 1.05);
            b.teil(ikosaeder(0.9, 0), P.dschungel, -0.5, 3.35, -0.2, { flach: true, sy: 0.5 });
            b.teil(ikosaeder(0.6, 0), P.gruen, 0.6, 3.25, 0.1, { flach: true, sy: 0.5 });
            b.teil(ikosaeder(1.1, 0), P.stein, -2.0, 0.5, 0.2, { flach: true });
            b.teil(ikosaeder(0.8, 0), P.stein, 2.0, 0.4, -0.1, { flach: true });
          });
          // das Kreuz und die Grabung
          const kx = 1.3;
          const kz = 2.4;
          const ky = inselY(r, h, Math.hypot(kx, kz)) + 0.03;
          for (const q of [-1, 1]) b.teil(quader(1.9, 0.05, 0.36), P.rot, kx, ky, kz, { ry: q * 0.785, rx: 0.2 });
          b.teil(halbkugel(0.55, 10), P.sandNass, kx + 1.5, ky - 0.1, kz - 0.3, { sy: 0.55 });
          stab(b, P.holzDunkel, [kx + 1.5, ky + 0.2, kz - 0.3], [kx + 1.9, ky + 1.5, kz - 0.5], 0.06);
          b.teil(kasten(0.3, 0.36, 0.04, 0.02), P.eisen, kx + 1.47, ky + 0.12, kz - 0.28, { rx: 0.3, metall: true });
          truhe(b, kx - 1.7, ky + 0.02, kz - 0.5, 0.5, { s: 2.3, offen: true });
          // gepunktete Spur vom Strand zum Kreuz
          for (let i = 0; i < 7; i++) {
            const px = kx + 0.3 + Math.sin(i * 0.9) * 0.5 + i * 0.1;
            const pz = kz + 0.5 + i * 0.36;
            b.teil(quader(0.2, 0.03, 0.09), P.rot, px, inselY(r, h, Math.hypot(px, pz)) + 0.02, pz, { ry: 1.3 + Math.sin(i) * 0.4 });
          }
          for (const [ax, az, as] of [[-3.3, 0.6, 2.3], [3.2, -0.6, 2.0], [2.4, -2.6, 2.5], [-2.6, -3.0, 1.8], [3.9, 1.6, 1.6]] as const) palme(b, ax, az, as, rnd, inselY(r, h, Math.hypot(ax, az)) - 0.05);
          b.mit(-3.2, inselY(r, h, 3.9), 2.2, 0, () => flagge(b, 0, 0, 0, { h: 1.3, w: 0.6 }), 2.6);
        });
        schwarm(b, schatz.x, 7.5, schatz.z, 4.5, sparsam ? 2 : 4, 0.35);
      }

      // --- Kanonen-Fort auf dem Felsen ---
      {
        const zumDorf = Math.atan2(mitte.x - fort.x, mitte.z - fort.z);
        b.mit(fort.x, 0, fort.z, zumDorf, () => {
          b.teil(zylinder(6.2, 7.6, 2.6, 12), P.stein, 0, -1.3, 0, { flach: true });
          b.teil(ikosaeder(6.3, 1), P.stein, 0, -0.4, 0, { flach: true, sy: 0.28 });
          b.teil(ikosaeder(2.2, 0), P.steinHell, 5.2, 0, 2.2, { flach: true, sy: 0.6 });
          b.teil(ikosaeder(1.8, 0), P.stein, -5.4, 0, -1.6, { flach: true, sy: 0.7 });
          // Bastion: schräge Mauer, Zinnenkranz, Plattform
          b.teil(zylinder(4.2, 4.8, 2.5, 12), P.steinHell, 0, 2.2, 0, { flach: true });
          b.teil(zylinder(4.45, 4.45, 0.22, 12), P.stein, 0, 3.35, 0, { flach: true });
          b.teil(zylinder(4.0, 4.0, 0.1, 12), P.sandNass, 0, 3.5, 0);
          for (let i = 0; i < 24; i++) {
            const w = (i / 24) * TAU;
            b.teil(quader(0.62, 0.5, 0.42), i % 2 ? P.steinHell : P.stein, Math.sin(w) * 4.25, 3.7, Math.cos(w) * 4.25, { ry: w });
          }
          for (let i = 0; i < 12; i++) b.teil(quader(0.5, 0.26, 0.1), P.stein, Math.sin(i * 0.52 + 0.2) * 4.5, 1.6 + (i % 3) * 0.5, Math.cos(i * 0.52 + 0.2) * 4.5, { ry: i * 0.52 + 0.2 });
          // Kanonen zum Meer und zum Dorf
          for (const w of [-0.9, -0.3, 0.3, 0.9, 2.2, -2.2]) kanone(b, Math.sin(w) * 3.5, 3.55, Math.cos(w) * 3.5, H - w + Math.PI, 2.6);
          for (const [kx, kz] of [[1.2, 2.2], [-1.6, 2.0]] as const) for (let i = 0; i < 4; i++) b.teil(kugel(0.14, 7, 5), P.eisen, kx + (i % 2) * 0.28 + (i === 3 ? -0.14 : 0), 3.69 + (i === 3 ? 0.22 : 0), kz + (i > 1 && i < 3 ? 0.26 : 0), { metall: true });
          // Wehrturm mit rotem Dach und Flagge
          b.teil(zylinder(1.55, 1.8, 4.2, 10), P.kalk, 0, 5.6, -1.0, { flach: true });
          b.teil(zylinder(1.85, 1.6, 0.5, 10), P.steinHell, 0, 7.8, -1.0, { flach: true });
          for (let i = 0; i < 10; i++) b.teil(quader(0.5, 0.42, 0.3), P.steinHell, Math.sin(i * 0.628) * 1.7, 8.2, -1.0 + Math.cos(i * 0.628) * 1.7, { ry: i * 0.628 });
          b.teil(kegel(1.45, 1.9, 10), P.rot, 0, 9.0, -1.0, { flach: true });
          for (const w of [0, 0.9, -0.9, 2.4, -2.4]) fenst(b, Math.sin(w) * 1.66, 6.2, -1.0 + Math.cos(w) * 1.66, w, 0.42, 0.75);
          fenst(b, 0, 4.4, 0.72, 0, 0.9, 1.3);
          b.mit(0, 9.9, -1.0, 0, () => flagge(b, 0, 0, 0, { h: 1.2, w: 0.62 }), 3.2);
          // Tor, Treppe zum Anleger, Fackeln
          fenst(b, 0, 1.75, 4.56, 0, 1.3, 1.6);
          for (let i = 0; i < 6; i++) b.teil(quader(1.7, 0.2, 0.5), P.stein, 0, 0.85 - i * 0.2, 4.9 + i * 0.45);
          for (const q of [-1, 1]) {
            b.teil(zylinder(0.07, 0.09, 1.2, 6), P.holzDunkel, q * 1.2, 1.5, 4.9);
            flamme(b, q * 1.2, 2.1, 4.9, { s: 1.4, licht: false });
            glut(b, q * 1.2, 2.3, 4.9, 0.5);
          }
          b.teil(kasten(2.2, 0.12, 2.6, 0.02), P.holz, 0, 0.05, 8.2);
          for (const q of [-1, 1]) for (const e of [0, 1]) b.teil(zylinder(0.1, 0.12, 2.4, 6), P.holzDunkel, q * 1.0, -1.0, 7.1 + e * 2.2);
          wippend(b, 2.0, MEER - 0.1, 8.4, (w) => boot(w, 0, 0, 0, 0.3, { s: 2.2, farbe: P.rot }), { hub: 0.05, tempo: 1.0, schaukel: 0.04 });
          palme(b, 3.0, 2.6, 2.0, rnd, 3.5);
        });
        rauchRichtung = V(Math.sin(zumDorf - 0.9), 0, Math.cos(zumDorf - 0.9));
        rauchOrt = V(fort.x, MEER + 4.35, fort.z).addScaledVector(rauchRichtung, 5.4);
        schwarm(b, fort.x, 12.5, fort.z, 5, 3, -0.3);
      }

      // --- Leuchtfeuer auf der Klippe ---
      b.mit(feuer.x, 0, feuer.z, 0.4, () => {
        b.teil(zylinder(2.6, 3.6, 2.6, 9), P.stein, 0, -1.3, 0, { flach: true });
        b.teil(ikosaeder(2.7, 0), P.stein, 0, -0.1, 0, { flach: true, sy: 0.45 });
        b.teil(ikosaeder(1.3, 0), P.steinHell, 2.0, 0.1, 1.0, { flach: true, sy: 0.6 });
        b.teil(zylinder(0.75, 1.05, 3.4, 8), P.steinHell, 0, 2.7, 0, { flach: true });
        b.teil(zylinder(1.05, 0.8, 0.3, 8), P.stein, 0, 4.5, 0, { flach: true });
        fenst(b, 0, 2.2, 0.98, 0, 0.5, 0.9);
        for (let i = 0; i < 6; i++) stab(b, P.eisen, [Math.sin(i * 1.05) * 0.4, 4.65, Math.cos(i * 1.05) * 0.4], [Math.sin(i * 1.05) * 0.75, 5.5, Math.cos(i * 1.05) * 0.75], 0.06, { metall: true });
        b.teil(torus(0.75, 0.05), P.eisen, 0, 5.5, 0, { rx: H, metall: true });
        b.teil(torus(0.58, 0.05), P.eisen, 0, 5.05, 0, { rx: H, metall: true });
        for (let i = 0; i < 4; i++) b.teil(zylinder(0.1, 0.1, 1.0, 5), P.holzDunkel, 0, 4.9, 0, { rz: H, ry: i * 0.8, rx: 0.2 });
        flamme(b, 0, 4.95, 0, { s: 3.4, licht: false });
        glut(b, 0, 5.6, 0, 1.5);
        if (!sparsam) for (let i = 0; i < 9; i++) b.teil(quader(0.5, 0.14, 0.36), P.stein, Math.sin(i * 0.5) * (1.3 + i * 0.07), 0.5 + i * 0.12, Math.cos(i * 0.5) * (1.3 + i * 0.07), { ry: i * 0.5 });
      });

      // --- Schiffswrack auf dem Riff ---
      b.mit(wrack.x, 0, wrack.z, -0.5, () => {
        klippe(b, -2.6, 0.8, 1.5, rnd);
        klippe(b, 2.8, -1.0, 1.1, rnd);
        klippe(b, 0.5, 2.3, 0.9, rnd);
        // Rumpf: schief, hinten gebrochen, Spanten ragen heraus
        b.mit(0, 0.25, 0, 0, () => {
          b.teil(kasten(4.0, 1.5, 1.9, 0.35), P.holzDunkel, 0.4, 0.2, 0, { rx: 0.42, rz: 0.13 });
          b.teil(kasten(4.05, 0.2, 1.96, 0.05), P.rot, 0.42, 0.74, 0.33, { rx: 0.42, rz: 0.13 });
          b.teil(kasten(3.8, 0.1, 1.7, 0.02), P.holzHell, 0.45, 0.93, 0.42, { rx: 0.42, rz: 0.13 });
          b.teil(giebel(1.9, 1.7, 1.5), P.holzDunkel, 2.55, 0.5, 0.13, { rx: H + 0.42, ry: 0, rz: -H + 0.13 });
          for (let i = 0; i < 5; i++) {
            const sx = -1.9 - i * 0.55;
            b.teil(torus(0.86 - i * 0.05, 0.07), P.holz, sx, -0.1 - i * 0.07, 0.1, { ry: H, rx: 0.42 });
          }
          b.teil(quader(3.2, 0.16, 0.16), P.holzDunkel, -2.9, -0.75, -0.2, { rz: 0.13 });
          for (let i = 0; i < 3; i++) b.teil(kasten(0.3, 0.26, 0.06, 0.02), P.pech, -0.6 + i * 1.0, 0.25 + i * 0.13, 0.98, { rx: 0.42, rz: 0.13 });
          // gebrochener Mast, zerrissenes Segel, Krähennest
          b.teil(zylinder(0.12, 0.17, 4.6, 7), P.holz, 0.2, 2.9, 1.1, { rx: 0.5, rz: 0.2 });
          b.teil(zylinder(0.3, 0.24, 0.3, 8), P.holzDunkel, -0.2, 4.4, 1.85, { rx: 0.5, rz: 0.2 });
          b.teil(zylinder(0.07, 0.07, 2.8, 6), P.holz, 0.0, 3.6, 1.45, { rz: H + 0.2, rx: 0.5 });
          b.teil(zylinder(0.1, 0.14, 2.3, 7), P.holz, -1.6, 0.9, 1.5, { rx: 1.25, rz: -0.4 });
        });
        wehend(
          b,
          -1.2,
          3.75,
          1.75,
          (w) => {
            w.teil(kasten(1.1, 1.5, 0.03, 0.01), P.segel, 0.6, -0.8, 0);
            w.teil(kasten(0.6, 0.9, 0.03, 0.01), P.segel, 1.5, -0.5, 0);
            w.teil(kasten(0.5, 0.5, 0.03, 0.01), P.treib, 2.1, -0.3, 0);
          },
          { achse: 'x', staerke: 0.12, tempo: 1.3, ry: 0.2 },
        );
        sitzmoewe(b, -2.6, 1.72, 0.8, 2);
        b.mit(2.8, 0.95, -1.0, 1, () => sitzmoewe(b, 0, 0, 0, 0), 2.2);
        fass(b, 3.6, MEER - 0.2, 1.4, 1.6, P.holz, P.eisen);
      });
      schwarm(b, wrack.x, 6.5, wrack.z, 3.5, sparsam ? 2 : 3, 0.45);

      // --- Palmeninseln: Hütte mit Lagerfeuer, SOS aus Steinen, Hängematte ---
      for (const [nr, [ex, ez, er]] of eilande.entries()) {
        if (sparsam && nr > 1) break;
        const h = 0.55 + er * 0.12;
        insel(b, ex, ez, er, h, nr % 2 ? 0 : 0.5);
        const np = 2 + (nr % 3);
        for (let i = 0; i < np; i++) {
          const w = nr + (i / np) * TAU;
          const d = er * (0.25 + (i % 2) * 0.3);
          palme(b, ex + Math.cos(w) * d, ez + Math.sin(w) * d, 1.7 + ((i + nr) % 3) * 0.45, rnd, inselY(er, h, d) - 0.05, { hoch: 6 + ((i + nr) % 3) });
        }
        const zy = inselY(er, h, er * 0.55);
        if (nr === 0) {
          // Robinson-Hütte, Lagerfeuer
          b.mit(ex + er * 0.3, zy, ez + er * 0.45, 0.6, () => {
            b.teil(zylinder(0.75, 0.8, 0.9, 8), P.holzHell, 0, 0.45, 0, { flach: true });
            b.teil(kasten(0.4, 0.62, 0.06, 0.02), P.pech, 0, 0.33, 0.76);
            strohkegel(b, 0, 0.9, 0, 1.15, 1.1, 9);
            for (let i = 0; i < 5; i++) b.teil(ikosaeder(0.12, 0), P.stein, 1.5 + Math.cos(i * 1.26) * 0.3, 0.02, 0.6 + Math.sin(i * 1.26) * 0.3, { flach: true });
            flamme(b, 1.5, 0.05, 0.6, { s: 1.3, licht: false });
            glut(b, 1.5, 0.35, 0.6, 0.55);
          });
        } else if (nr === 1) {
          // SOS aus Steinen
          const text = ['xxx.x.xxx', 'x..x.x.x.', 'xxx.x.xxx', '..xx.x..x', 'xxx.x.xxx'];
          b.mit(ex - 0.9, 0, ez + er * 0.5, 0, () => {
            for (const [j, zeile] of text.entries()) for (const [i, zc] of [...zeile].entries()) if (zc === 'x' || (j === 1 && i >= 4 && i <= 5)) b.teil(ikosaeder(0.09, 0), P.stein, i * 0.2, inselY(er, h, er * 0.55) + 0.03, j * 0.2, { flach: true });
          });
        } else if (nr === 2) {
          // Hängematte zwischen zwei Pfählen, Kiste
          b.mit(ex + 0.4, zy, ez + er * 0.4, 0.3, () => {
            for (const q of [-1, 1]) b.teil(zylinder(0.06, 0.08, 1.4, 6), P.holzDunkel, q * 1.0, 0.6, 0, { rz: -q * 0.15 });
            haengematte(b, [-0.9, 1.15, 0], [0.9, 1.15, 0], P.rot);
            kiste(b, 1.6, 0, 0.5, 1.4, P.holzHell, 0.4);
          });
        } else klippe(b, ex + er * 0.7, ez, 0.8, rnd);
      }

      // --- Klippen, Bojen, Fischerboote auf dem Wasser ---
      const wasserOrt = (min: number, max: number): [number, number] | null => {
        for (let i = 0; i < 40; i++) {
          const w = rnd() * TAU;
          const d = min + rnd() * (max - min);
          const x = mitte.x + Math.cos(w) * (bx + d);
          const z = mitte.z + Math.sin(w) * (bz + d);
          if (k.hoehe(x, z) < MEER - 0.35 && frei(x, z, 1.5)) return [x, z];
        }
        return null;
      };
      for (let i = 0; i < (sparsam ? 3 : 7); i++) {
        const o = wasserOrt(16, 44);
        if (o) klippe(b, o[0], o[1], 0.9 + rnd() * 1.3, rnd);
      }
      for (let i = 0; i < (sparsam ? 2 : 5); i++) {
        const o = wasserOrt(9, 16);
        if (!o) continue;
        wippend(
          b,
          o[0],
          MEER,
          o[1],
          (w) => {
            w.teil(zylinder(0.3, 0.36, 0.5, 8), P.rot, 0, 0.1, 0);
            w.teil(zylinder(0.31, 0.33, 0.14, 8), P.kalk, 0, 0.16, 0);
            w.teil(zylinder(0.03, 0.03, 0.9, 5), P.eisen, 0, 0.75, 0);
            w.teil(kasten(0.3, 0.2, 0.02, 0.006), P.rot, 0.17, 1.1, 0);
          },
          { hub: 0.07, tempo: 1.3 + i * 0.17, schaukel: 0.12 },
        );
      }
      for (let i = 0; i < (sparsam ? 1 : 4); i++) {
        const o = wasserOrt(8, 22);
        if (!o) continue;
        const ry = rnd() * TAU;
        wippend(
          b,
          o[0],
          MEER - 0.1,
          o[1],
          (w) => {
            boot(w, 0, 0, 0, 0, { s: 2.3, farbe: [P.blau, P.kalk, P.tuerkis, P.rot][i % 4]!, ruder: i % 2 === 0 });
            // Fischer mit Angel bzw. kleines Segel
            if (i % 2 === 0) {
              w.teil(kasten(0.3, 0.42, 0.36, 0.08), [P.rot, P.kalk][(i / 2) % 2]!, -0.5, 0.75, 0);
              w.teil(kugel(0.17, 8, 6), HAUT[i % 4]!, -0.5, 1.12, 0);
              w.teil(zylinder(0.3, 0.32, 0.03, 9), P.stroh, -0.5, 1.24, 0);
              w.teil(zylinder(0.14, 0.17, 0.12, 8), P.stroh, -0.5, 1.31, 0);
              stab(w, P.holzHell, [-0.4, 0.8, 0.15], [0.5, 1.9, 1.2], 0.03);
              w.teil(zylinder(0.006, 0.006, 1.95, 3), P.kalk, 0.5, 0.93, 1.2);
            } else {
              w.teil(zylinder(0.04, 0.05, 2.6, 6), P.holzDunkel, 0.1, 1.6, 0);
              w.teil(giebel(1.6, 2.1, 0.02), [P.segel, P.rot][((i - 1) / 2) % 2]!, 0.14, 0.7, 0);
            }
          },
          { hub: 0.06, tempo: 0.9 + i * 0.12, schaukel: 0.05, ry },
        );
      }
      if (!sparsam) schwarm(b, mitte.x - bx - 6, 9, mitte.z + bz + 5, 6, 3, 0.25);
    },
    { objekte: [meer.mesh] },
  );

  // --- Bewegtes: Piratenschiff auf großer Fahrt, Delfine, springende Fische, Kanonenrauch ---
  const schiff = beweglich((b) => {
    b.mit(0, -0.34, 0, 0, () => piratenschiff(b), 2.3);
    for (const [lx, lz] of [[-2.9, 0.75], [-2.9, -0.75]] as const) glut(b, lx, 1.75, lz, 0.3);
  }, [0, MEER, 0]);
  const delfine: THREE.Group[] = [];
  const schulen: { x: number; z: number; ry: number }[] = [];
  for (let s = 0; s < (sparsam ? 1 : 2); s++) {
    const w = 0.7 + s * 2.6;
    const x = mitte.x + Math.cos(w) * (bx + 15 + s * 5);
    const z = mitte.z + Math.sin(w) * (bz + 14 + s * 4);
    schulen.push({ x, z, ry: w + H });
    for (let i = 0; i < 3; i++) {
      const d = beweglich(delfin, [x, -3, z]);
      d.userData.schule = s;
      delfine.push(d);
    }
  }
  const fische: THREE.Group[] = [];
  const fischOrte: [number, number][] = [];
  if (!sparsam)
    for (const a of k.ausgaenge) {
      const px = a.dx > 0 ? g.maxX : a.dx < 0 ? g.minX : a.x;
      const pz = a.dz > 0 ? g.maxZ : a.dz < 0 ? g.minZ : a.z;
      fischOrte.push([px + a.dx * 11 - a.dz * 3.2, pz + a.dz * 11 + a.dx * 3.2]);
      fische.push(beweglich((b) => fisch(b, 0, 0, 0, { s: 3.2, farbe: [P.gold, P.steinHell, P.rot][fische.length % 3]! }), [0, -3, 0]));
    }
  const rauchMat = new THREE.MeshBasicMaterial({ color: '#f4f1e8', transparent: true, opacity: 0, depthWrite: false });
  const rauch = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6, 1), rauchMat);
  rauch.userData.eigen = true;
  rauch.visible = false;
  u.gruppe.add(schiff, ...delfine, ...fische, rauch);

  const bahn = (t: number) => {
    const w = t * 0.022 + 2.4;
    schiff.position.set(mitte.x + Math.cos(w) * (bx + 36), MEER + Math.sin(t * 0.8) * 0.06, mitte.z + Math.sin(w) * (bz + 34));
    schiff.rotation.set(Math.sin(t * 0.6) * 0.035, -Math.atan2(Math.cos(w) * (bz + 34), -Math.sin(w) * (bx + 36)), Math.sin(t * 0.8 + 1) * 0.02);
  };
  bahn(0);
  // Ruhelage: Delfine mitten im Sprung
  const sprung = (d: THREE.Group, x: number, z: number, ry: number, p: number, hoch: number, weit: number, seit: number) => {
    if (p > 1) {
      d.visible = false;
      return;
    }
    d.visible = true;
    const lx = (p - 0.5) * weit;
    d.position.set(x + Math.cos(ry) * lx + Math.sin(ry) * seit, MEER - 0.35 + Math.sin(p * Math.PI) * hoch, z - Math.sin(ry) * lx + Math.cos(ry) * seit);
    d.rotation.set(0, ry, Math.cos(p * Math.PI) * 0.95);
  };
  const lebenTick = (t: number) => {
    delfine.forEach((d, i) => {
      const s = schulen[d.userData.schule as number]!;
      // die Schule zieht langsam ihre Runde, jeder springt versetzt
      const zug = Math.sin(t * 0.05 + (d.userData.schule as number) * 2) * 6;
      sprung(d, s.x + Math.cos(s.ry) * zug, s.z - Math.sin(s.ry) * zug, s.ry, ((t * 0.42 + (i % 3) * 0.37 + i * 0.2) % 2.6) / 1.0, 1.25, 3.6, ((i % 3) - 1) * 1.5);
    });
    fische.forEach((f, i) => sprung(f, fischOrte[i]![0], fischOrte[i]![1], i * 1.9, ((t * 0.7 + i * 1.3) % 5) / 0.8, 0.75, 1.5, 0));
  };
  delfine.forEach((d, i) => sprung(d, schulen[d.userData.schule as number]!.x, schulen[d.userData.schule as number]!.z, schulen[d.userData.schule as number]!.ry, 0.3 + (i % 3) * 0.2, 1.25, 3.6, ((i % 3) - 1) * 1.5));
  fische.forEach((f, i) => sprung(f, fischOrte[i]![0], fischOrte[i]![1], i * 1.9, 0.45, 0.75, 1.5, 0));

  const alt = u.entsorgen;
  return {
    gruppe: u.gruppe,
    tick: (t) => {
      // Dünung: das Wasser hebt und senkt sich, der Saum wandert über den Strand
      meer.mesh.position.y = MEER + Math.sin(t * 0.55) * 0.016;
      meer.tex.offset.set(t * 0.011, Math.sin(t * 0.21) * 0.04 + t * 0.006);
      bahn(t);
      lebenTick(t);
      // alle 19 s ein Salutschuss vom Fort
      if (rauchOrt) {
        const p = (t % 19) / 3.2;
        rauch.visible = p < 1;
        if (p < 1) {
          rauch.position.copy(rauchOrt).addScaledVector(rauchRichtung, p * 2.6);
          rauch.position.y += p * 1.2;
          rauch.scale.setScalar(0.5 + p * 3.2);
          rauchMat.opacity = 0.8 * (1 - p) ** 1.5;
        }
      }
    },
    nacht: (dunkel) => {
      schein.opacity = Math.min(1, dunkel * 1.1) * 0.9;
      schein.visible = dunkel > 0.03;
      meer.mat.emissiveIntensity = 0.2 * (1 - dunkel * 0.8);
    },
    entsorgen: () => {
      for (const o of [schiff, ...delfine, ...fische]) {
        o.removeFromParent();
        o.traverse((x) => x instanceof THREE.Mesh && x.geometry.dispose());
      }
      rauch.geometry.dispose();
      rauchMat.dispose();
      schein.dispose();
      meer.tex.dispose();
      alt?.();
    },
  };
};

// ---- der Stil -------------------------------------------------------------------------------------------

const KORALLE = ['#ff6f7d', '#ff9a4a', '#f7c948', '#e86aa0', '#b77ad8'];
const TANG = ['#3f9a58', '#57b06a', '#2f7f4c'];

const piraten: DorfStil = {
  id: 'piraten',
  gebaeude,
  deko,
  figur: { agent: matrose, buergermeister: kapitaen, bewohner },
  fahrzeug: (farbe, i) => (i % 3 === 0 ? handkarren(farbe, i) : i % 3 === 1 ? eselkarren(farbe, i) : traeger(farbe, i)),
  fahrzeugFarben: [P.rot, P.blau, P.tuerkis, P.gold, '#7a4a8a', P.dschungel, '#d9772e', P.kalk],
  gelaende: {
    // im Dorf Tropengrün, davor heller Strand; unter Wasser nasser Sand
    boden: (h) => ({ farbe: h > -0.006 ? '#8fc463' : h > -0.05 ? '#d9cf8c' : P.sand }),
    ufer: '#d9c796',
    see: '#2cb3bb',
    wasserFeld: { oben: '#3cc4c8', grund: '#1f8f9a', steine: [P.stein, P.steinHell], schilf: '#5fae52', seerosen: false },
    // negativ: das Land fällt vom Dorf weg ins Meer ab (das Meer selbst baut das Umland)
    huegel: -0.6,
    // statt Wald: Korallen, Riff-Felsen, Tang und Felsnadeln auf dem Meeresgrund
    wald: [
      {
        anteil: 0.36,
        groesse: [0.5, 1.2],
        teile: [
          { geo: () => new THREE.IcosahedronGeometry(0.36, 0), farben: KORALLE, y: 0.2, flach: true },
          { geo: () => new THREE.ConeGeometry(0.13, 0.62, 5).translate(0.2, 0, 0.1), farben: KORALLE, y: 0.42, flach: true },
          { geo: () => new THREE.ConeGeometry(0.1, 0.45, 5).translate(-0.22, 0, -0.12), farben: KORALLE, y: 0.34, flach: true },
        ],
      },
      {
        anteil: 0.3,
        groesse: [0.6, 1.7],
        teile: [
          { geo: () => new THREE.IcosahedronGeometry(0.55, 0).scale(1, 0.7, 1), farben: ['#9a968a', '#aaa496', '#8a8a84'], y: 0.2, flach: true },
          { geo: () => new THREE.IcosahedronGeometry(0.3, 0).translate(0.55, 0, 0.25), farben: ['#b8b3a2', '#9a968a'], y: 0.12, flach: true },
        ],
      },
      {
        anteil: 0.24,
        groesse: [0.7, 1.6],
        teile: [
          { geo: () => new THREE.ConeGeometry(0.08, 1.3, 4), farben: TANG, y: 0.65, flach: true },
          { geo: () => new THREE.ConeGeometry(0.07, 1.0, 4).translate(0.16, 0, 0.08).rotateZ(-0.12), farben: TANG, y: 0.5, flach: true },
          { geo: () => new THREE.ConeGeometry(0.07, 0.8, 4).translate(-0.14, 0, -0.1).rotateZ(0.14), farben: TANG, y: 0.4, flach: true },
        ],
      },
      {
        anteil: 0.035,
        groesse: [0.6, 1.3],
        teile: [
          { geo: () => new THREE.CylinderGeometry(0.22, 0.75, 3.0, 6), farben: ['#9a968a', '#aaa496'], y: 1.5, flach: true },
          { geo: () => new THREE.IcosahedronGeometry(0.42, 0).scale(1, 0.6, 1), farben: [P.gruen, P.dschungel], y: 3.0, flach: true },
        ],
      },
    ],
    waldDichte: 0.42,
    strasse: {
      belag: '#c7a36d',
      markierung: null,
      zebra: null,
      bordstein: P.treib,
      // Bohlenweg: Fugen quer zur Laufrichtung, einzelne hellere und dunklere Bohlen, verwehter Sand
      extra: (b, f) => {
        const quer = f.grad <= 2 && f.ow && !f.ns;
        for (let i = 0; i < 5; i++) {
          const p = -FELD / 2 + (i + 0.5) * (FELD / 5);
          b.teil(quader(quer ? 0.022 : FELD, 0.004, quer ? FELD : 0.022), '#8a6a44', quer ? p : 0, 0.0525, quer ? 0 : p, { keinSchatten: true });
        }
        for (let i = 0; i < 2; i++) {
          const p = -FELD / 2 + (Math.floor(f.rnd() * 5) + 0.5) * (FELD / 5);
          b.teil(quader(quer ? FELD / 5 - 0.03 : FELD - 0.04, 0.004, quer ? FELD - 0.04 : FELD / 5 - 0.03), i ? '#d6b684' : '#b08a58', quer ? p : 0, 0.0515, quer ? 0 : p, { keinSchatten: true });
        }
        if (f.rnd() < 0.5) b.teil(zylinder(0.16 + f.rnd() * 0.12, 0.2 + f.rnd() * 0.12, 0.012, 7), P.sand, (f.rnd() - 0.5) * 0.9, 0.056, (f.rnd() - 0.5) * 0.9, { keinSchatten: true });
      },
    },
    blumen: ['#ff5d73', '#ffb52e', '#ffffff', '#ff7ac8'],
  },
  himmel: {
    tag: '#8fd8f0',
    abend: '#ff9a66',
    nacht: '#0a1a36',
    licht: { obenTag: '#eaf9ff', obenNacht: '#4a68ac', bodenTag: '#cdbd8c', bodenNacht: '#1a2a3a', sonne: '#fff3d4', mond: '#a8c6ff' },
    sterne: 'nachts',
    wolken: '#ffffff',
    voegel: '#f6f4ec',
    sicht: 1.15,
    fensterLicht: '#ffb85a',
    glas: '#8ccfd6',
    rauch: '#ece7da',
  },
  umland: piratenUmland,
  wetter: 'normal',
  jahreszeiten: false,
};
export default piraten;
