import * as THREE from 'three';
import type { DekoArt } from '@dorf/shared';
import { Bausatz, giebel, glas, halbkugel, ikosaeder, kasten, kegel, kugel, quader, scheibe, torus, zylinder } from '../bausatz';
import { BODEN, FELD, PLATZ, schachfigur } from '../modelle';
import { jahreszeit, type Jahreszeit } from '../jahreszeit';
import type { Bauer, DekoBauer, DorfStil, FigurTeil, FigurTeile, GebaeudeArt, Kostuem, Umland } from './typ';
import { beweglich, drehend, dunkler, eigenesEntsorgen, fahrzeugAus, fenster, flamme, grundplatte, heller, kleintier, kreisend, pendelnd, pendler, pulsierend, rad, ringsum, schild, tier, turmUhr, umlandAus, wehend, wippend } from './teile';

/**
 * E270 – Japan der Edo-Zeit: Holzbauten mit geschwungenen Ziegeldächern (aufgebogene Ecken), Shoji-Wände, die nachts wie
 * Papierlaternen leuchten, Engawa-Veranden, Noren, Stein- und Papierlaternen, Zen-Gärten, Bambus und Koi-Teiche.
 * Das Rathaus ist eine Burg (Tenshu), der Kirchturm eine Uhren-Pagode, der Bürgermeister der Shogun, die Agenten Samurai.
 * Rundherum: rote Torii an den Ausgängen, eine Kirschbaum-Allee mit Blütenregen, Reisterrassen, ein Bambushain mit
 * Schrein, eine Insel mit Bogenbrücke, Kraniche – und am Horizont der schneebedeckte Vulkan.
 */

const J = {
  putz: '#f1ebdc', // Shikkui-Kalkputz
  putzWarm: '#e4d6b8', // Lehmputz
  holz: '#6e4a2e', // Zeder
  holzDunkel: '#3b2a20', // gebranntes Holz (Yakisugi)
  holzHell: '#b48d5a', // Hinoki
  bambus: '#93b052',
  bambusDunkel: '#5c8a3e',
  ziegel: '#52606c', // Kawara, blaugrau
  ziegelDunkel: '#3a444e',
  stroh: '#b59c64', // Kaya (Schilfdach), Reisstroh
  stein: '#9c9a90',
  steinHell: '#bab7aa',
  steinDunkel: '#706f69',
  kies: '#dcd6c4', // geharkter Zen-Kies
  moos: '#7f9f58',
  erde: '#a8906a',
  rot: '#c8402f', // Zinnober
  rotDunkel: '#98301f',
  indigo: '#2f4a7a', // Aizome
  gold: '#d6a93c',
  papier: '#f6efd9',
  tusche: '#26221f',
  wasser: '#4f9fbd',
  rosa: '#f4b8cc', // Kirschblüte
  rosaHell: '#fbdbe5',
};
const LATERNE_ROT = '#ff5a3a';
const LATERNE_WARM = '#ffd58a';
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;

/** Kronenfarben der Kirschbäume nach Jahreszeit (Frühling und Sommer in voller Blüte) */
function kirschFarben(j: Jahreszeit = jahreszeit()): string[] {
  if (j === 'herbst') return ['#e39a52', '#d9743a', '#eab765', '#c8563a'];
  if (j === 'winter') return ['#f3eef2', '#e6dfe6', '#fbdbe5', '#ffffff'];
  if (j === 'fruehling') return [J.rosa, J.rosaHell, '#f7c6d6', '#ffe9f0', '#ef9fbb'];
  return [J.rosa, J.rosaHell, '#f7c6d6', '#f0a8c0'];
}
function ahornFarben(j: Jahreszeit = jahreszeit()): string[] {
  if (j === 'herbst') return ['#d8402a', '#e8622a', '#c22f2a', '#f0902e'];
  if (j === 'winter') return ['#e8e4e0', '#d8cfc8', '#c9a79a'];
  if (j === 'fruehling') return ['#a8c85a', '#c9d85f', '#e0a05a'];
  return ['#c9552e', '#8fae4e', '#d97a3a', '#7fa548'];
}
function kiefernFarben(j: Jahreszeit = jahreszeit()): string[] {
  return j === 'winter' ? ['#3f6f52', '#e9eff0', '#4a7a5a'] : ['#3f7a4e', '#356b45', '#4a8a58'];
}

// ---- eigene Geometrie: geschwungene Dächer -----------------------------------------------------------------------

type P3 = [number, number, number];
/** Dreiecksnetz mit Flächen-Normalen; jede Fläche wird so gedreht, dass sie in `richtung` zeigt */
class Netz {
  private pos: number[] = [];
  tri(a: P3, b: P3, c: P3, r: P3) {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    if (nx * nx + ny * ny + nz * nz < 1e-12) return;
    if (nx * r[0] + ny * r[1] + nz * r[2] < 0) this.pos.push(...a, ...c, ...b);
    else this.pos.push(...a, ...b, ...c);
  }
  quad(a: P3, b: P3, c: P3, d: P3, r: P3) {
    this.tri(a, b, c, r);
    this.tri(a, c, d, r);
  }
  fertig() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.computeVertexNormals();
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((this.pos.length / 3) * 2), 2));
    g.computeBoundingBox();
    return g;
  }
}
const eigene = new Map<string, THREE.BufferGeometry>();
const r3 = (n: number) => Math.round(n * 1000) / 1000;
function eigen(k: string, f: () => THREE.BufferGeometry) {
  let g = eigene.get(k);
  if (!g) eigene.set(k, (g = f()));
  return g;
}
const STUFEN = 5;
const TEILE = 4;
/** Punkte eines Dach-Rings: Rechteck in Höhe t (0 = Traufe, 1 = oben), die Ecken sind hochgebogen */
function dachRing(W: number, D: number, wo: number, d2: number, h: number, p: number, ecke: number, t: number): P3[] {
  const hx = (W + (wo - W) * t) / 2;
  const hz = (D + (d2 - D) * t) / 2;
  const y0 = h * Math.pow(t, p);
  const L = ecke * (1 - t) * (1 - t);
  const r: P3[] = [];
  for (let e = 0; e < 4; e++)
    for (let j = 0; j < TEILE; j++) {
      const s = -1 + (2 * j) / TEILE;
      const y = y0 + L * Math.pow(Math.abs(s), 2.4);
      r.push(e === 0 ? [s * hx, y, hz] : e === 1 ? [hx, y, -s * hz] : e === 2 ? [-s * hx, y, -hz] : [-hx, y, s * hz]);
    }
  return r;
}
/**
 * Geschwungenes Walmdach: unten W × D (Traufe, y = 0), oben wo × d2 (y = h). Die Dachfläche ist hohl geschwungen
 * (flach an der Traufe, steil am First), die vier Ecken biegen sich um `ecke` nach oben. Mit p > 1 und ecke = 0 taugt
 * dieselbe Form als geböschter Steinsockel einer Burg.
 */
function dachGeo(W: number, D: number, wo: number, d2: number, h: number, p = 1.7, ecke = 0.14, dick = 0.07) {
  return eigen(`d${[W, D, wo, d2, h, p, ecke, dick].map(r3).join(',')}`, () => {
    const n = new Netz();
    const ringe: P3[][] = [];
    for (let k = 0; k <= STUFEN; k++) ringe.push(dachRing(W, D, wo, d2, h, p, ecke, k / STUFEN));
    const m = 4 * TEILE;
    for (let k = 0; k < STUFEN; k++)
      for (let i = 0; i < m; i++) {
        const a = ringe[k]![i]!;
        const c = ringe[k]![(i + 1) % m]!;
        n.quad(a, c, ringe[k + 1]![(i + 1) % m]!, ringe[k + 1]![i]!, [(a[0] + c[0]) * 0.2, 1, (a[2] + c[2]) * 0.2]);
      }
    const o = ringe[STUFEN]!;
    if (wo > 0.03 && d2 > 0.03) n.quad(o[0]!, o[TEILE]!, o[2 * TEILE]!, o[3 * TEILE]!, [0, 1, 0]);
    // Traufkante und Unterseite
    const u = ringe[0]!.map((q): P3 => [q[0], q[1] - dick, q[2]]);
    for (let i = 0; i < m; i++) {
      const a = ringe[0]![i]!;
      const c = ringe[0]![(i + 1) % m]!;
      n.quad(a, c, u[(i + 1) % m]!, u[i]!, [a[0] + c[0], 0, a[2] + c[2]]);
      n.tri([0, -dick, 0], u[i]!, u[(i + 1) % m]!, [0, -1, 0]);
    }
    return n.fertig();
  });
}
/** Die vier Grate desselben Dachs (dunkle Ziegelwülste entlang der Kehlen, an der Traufe keck hochgezogen) */
function gratGeo(W: number, D: number, wo: number, d2: number, h: number, p = 1.7, ecke = 0.14, br = 0.07) {
  return eigen(`g${[W, D, wo, d2, h, p, ecke, br].map(r3).join(',')}`, () => {
    const n = new Netz();
    for (const e of [0, 1, 2, 3]) {
      const pts: P3[] = [];
      for (let k = 0; k <= STUFEN; k++) pts.push(dachRing(W, D, wo, d2, h, p, ecke, k / STUFEN)[e * TEILE]!);
      const a0 = pts[0]!;
      const a1 = pts[1]!;
      pts.unshift([a0[0] + (a0[0] - a1[0]) * 0.3, a0[1] + (a0[1] - a1[1]) * 0.3 + br * 0.5, a0[2] + (a0[2] - a1[2]) * 0.3]);
      for (let k = 0; k < pts.length - 1; k++) {
        const a = pts[k]!;
        const c = pts[k + 1]!;
        let dx = c[0] - a[0];
        let dz = c[2] - a[2];
        const l = Math.hypot(dx, dz);
        if (l < 1e-4) continue;
        dx /= l;
        dz /= l;
        const qx = (-dz * br) / 2;
        const qz = (dx * br) / 2;
        const oben = br * 0.85;
        const aL: P3 = [a[0] - qx, a[1] - 0.01, a[2] - qz];
        const aR: P3 = [a[0] + qx, a[1] - 0.01, a[2] + qz];
        const cL: P3 = [c[0] - qx, c[1] - 0.01, c[2] - qz];
        const cR: P3 = [c[0] + qx, c[1] - 0.01, c[2] + qz];
        const hoch = (q: P3): P3 => [q[0], q[1] + oben, q[2]];
        n.quad(hoch(aL), hoch(aR), hoch(cR), hoch(cL), [0, 1, 0]);
        n.quad(aL, hoch(aL), hoch(cL), cL, [-qx, 0, -qz]);
        n.quad(aR, hoch(aR), hoch(cR), cR, [qx, 0, qz]);
        if (k === 0) n.quad(aL, aR, hoch(aR), hoch(aL), [-dx, 0, -dz]);
      }
    }
    return n.fertig();
  });
}

interface DachOpt {
  x?: number;
  z?: number;
  ry?: number;
  w: number;
  d: number;
  h: number;
  /** oberes Rechteck: Firstlänge (entlang x) und Tiefe; große Werte = Dach-Schürze unter einem weiteren Stockwerk */
  first?: number;
  tief?: number;
  farbe?: string;
  grat?: string | false;
  schwung?: number;
  ecke?: number;
  dick?: number;
  name?: string;
  /** Firstschmuck: goldene Shachihoko (Burg), Onigawara-Endziegel, Knauf (Hoju) */
  zier?: 'shachi' | 'onigawara' | 'knauf' | false;
  sparren?: boolean;
}
/** Geschwungenes Dach (Traufe in Höhe y); gibt die Firsthöhe zurück */
function dach(b: Bausatz, y: number, o: DachOpt) {
  const farbe = o.farbe ?? J.ziegel;
  const grat = o.grat === false ? null : (o.grat ?? (farbe === J.stroh ? dunkler(J.stroh, 0.12) : J.ziegelDunkel));
  const first = Math.max(0.05, o.first ?? o.w - o.d * 0.85);
  const tief = o.tief ?? 0.05;
  const p = o.schwung ?? 1.7;
  const ecke = o.ecke ?? Math.min(0.22, Math.min(o.w, o.d) * 0.07);
  const dick = o.dick ?? 0.07;
  b.mit(o.x ?? 0, y, o.z ?? 0, o.ry ?? 0, () => {
    b.teil(dachGeo(o.w, o.d, first, tief, o.h, p, ecke, dick), farbe, 0, 0, 0, { name: o.name ?? 'dach' });
    if (grat) b.teil(gratGeo(o.w, o.d, first, tief, o.h, p, ecke, Math.min(0.08, o.w * 0.03 + 0.02)), grat, 0, 0, 0);
    if (o.sparren !== false) {
      // Sparrenköpfe unter der Traufe
      const nx = Math.max(2, Math.floor(o.w / 0.26));
      for (let i = 0; i < nx; i++) for (const s of [-1, 1]) b.teil(quader(0.045, 0.05, 0.2), J.holz, -o.w / 2 + ((i + 0.5) * o.w) / nx, -dick - 0.012, s * (o.d / 2 - 0.14), { keinSchatten: true });
      const nz = Math.max(2, Math.floor(o.d / 0.26));
      for (let i = 0; i < nz; i++) for (const s of [-1, 1]) b.teil(quader(0.2, 0.05, 0.045), J.holz, s * (o.w / 2 - 0.14), -dick - 0.012, -o.d / 2 + ((i + 0.5) * o.d) / nz, { keinSchatten: true });
    }
    if (first > 0.3 && tief < 0.3 && grat) {
      b.teil(kasten(first + 0.2, 0.1, 0.13, 0.03), grat, 0, o.h + 0.03, 0);
      b.teil(kasten(first + 0.08, 0.05, 0.08, 0.02), dunkler(grat, 0.05), 0, o.h + 0.1, 0);
      for (const s of [-1, 1]) {
        if (o.zier === 'shachi') {
          // goldener Fisch mit hochgerecktem Schwanz
          b.teil(kugel(0.07, 8, 6), J.gold, s * (first / 2 + 0.06), o.h + 0.14, 0, { metall: true, sy: 1.2 });
          b.teil(kegel(0.055, 0.22, 6), J.gold, s * (first / 2 + 0.01), o.h + 0.28, 0, { metall: true, rz: s * 0.5 });
          b.teil(kasten(0.02, 0.1, 0.14, 0.005), J.gold, s * (first / 2 - 0.06), o.h + 0.4, 0, { metall: true, rz: s * 0.9 });
        } else if (o.zier !== false) b.teil(kasten(0.07, 0.17, 0.17, 0.03), grat, s * (first / 2 + 0.1), o.h + 0.06, 0);
      }
    } else if (o.zier === 'knauf') {
      b.teil(zylinder(0.07, 0.1, 0.07, 8), grat ?? J.ziegelDunkel, 0, o.h + 0.03, 0);
      b.teil(kugel(0.07, 8, 6), J.gold, 0, o.h + 0.12, 0, { metall: true, sy: 1.25 });
    }
  });
  return y + o.h;
}

// ---- Bausteine ---------------------------------------------------------------------------------------------------

function platz(b: Bausatz, flaeche = J.moos) {
  grundplatte(b, { rand: '#aaa598', flaeche, kante: J.steinDunkel });
}
/** Trittsteine vom Gehsteig zur Tür */
function trittsteine(b: Bausatz, z0: number, x = 0, z1 = PLATZ / 2 - 0.4) {
  let i = 0;
  for (let z = z1; z > z0; z -= 0.34) b.teil(zylinder(0.15 + (i % 3) * 0.02, 0.17, 0.035, 7), i % 2 ? J.stein : J.steinHell, x + (i++ % 2 ? 0.07 : -0.07), BODEN + 0.012, z, { ry: i * 1.3 });
}
/** Wand in Pfosten-Riegel-Bauweise: Putzfelder zwischen dunklen Holzpfosten, Fundamentsteine, optional Holzverschalung unten */
function waende(b: Bausatz, w: number, h: number, d: number, o: { x?: number; z?: number; y0?: number; putz?: string; balken?: string; sockel?: boolean; brett?: string | false; felder?: number } = {}) {
  const balken = o.balken ?? J.holzDunkel;
  b.mit(o.x ?? 0, o.y0 ?? BODEN, o.z ?? 0, 0, () => {
    if (o.sockel !== false) b.teil(kasten(w + 0.12, 0.1, d + 0.12, 0.02), J.stein, 0, 0.05, 0);
    b.teil(kasten(w, h, d, 0.015), o.putz ?? J.putz, 0, h / 2, 0);
    if (o.brett) b.teil(kasten(w + 0.03, h * 0.38, d + 0.03, 0.01), o.brett, 0, 0.1 + h * 0.19, 0);
    const nx = o.felder ?? Math.max(2, Math.round(w / 0.75));
    for (let i = 0; i <= nx; i++) for (const s of [-1, 1]) b.teil(quader(0.075, h, 0.075), balken, -w / 2 + (i * w) / nx, h / 2, s * (d / 2));
    const nz = Math.max(1, Math.round(d / 0.75));
    for (let i = 1; i < nz; i++) for (const s of [-1, 1]) b.teil(quader(0.075, h, 0.075), balken, s * (w / 2), h / 2, -d / 2 + (i * d) / nz);
    for (const yy of [0.135, h - 0.04]) b.teil(kasten(w + 0.07, 0.075, d + 0.07, 0.01), balken, 0, yy, 0);
  });
}
/** Shoji: Papierfenster mit Holzgitter – nachts leuchtet das Papier (Fensterglas) */
function shoji(b: Bausatz, x: number, y: number, z: number, ry: number, w = 0.5, h = 0.6, o: { spalten?: number; reihen?: number; rahmen?: string } = {}) {
  const r = o.rahmen ?? J.holzDunkel;
  const sp = o.spalten ?? Math.max(2, Math.round(w / 0.16));
  const re = o.reihen ?? Math.max(2, Math.round(h / 0.18));
  b.mit(x, y, z, ry, () => {
    b.teil(kasten(w + 0.08, h + 0.08, 0.05, 0.01), r, 0, 0, 0.012);
    b.teil(quader(w, h, 0.02), glas(), 0, 0, 0.034);
    for (let i = 1; i < sp; i++) b.teil(quader(0.014, h, 0.012), r, -w / 2 + (i * w) / sp, 0, 0.048, { keinSchatten: true });
    for (let j = 1; j < re; j++) b.teil(quader(w, 0.014, 0.012), r, 0, -h / 2 + (j * h) / re, 0.048, { keinSchatten: true });
  });
}
/** Noren: geschlitzter Vorhang an einer Stange, weht im Wind (Aufhängung bei y) */
function noren(b: Bausatz, x: number, y: number, z: number, ry: number, w: number, h: number, farbe: string, o: { streifen?: number; zeichen?: string } = {}) {
  const n = o.streifen ?? Math.max(2, Math.round(w / 0.24));
  b.mit(x, y, z, ry, () => {
    b.teil(zylinder(0.016, 0.016, w + 0.14, 5), J.holzDunkel, 0, 0.01, 0, { rz: Math.PI / 2 });
    wehend(
      b,
      0,
      0,
      0,
      (u) => {
        for (let i = 0; i < n; i++) {
          const sx = -w / 2 + ((i + 0.5) * w) / n;
          u.teil(quader(w / n - 0.014, h, 0.012), farbe, sx, -h / 2, 0);
          u.teil(zylinder(Math.min(0.055, w / n / 3), Math.min(0.055, w / n / 3), 0.018, 10), o.zeichen ?? J.papier, sx, -h * 0.55, 0, { rx: Math.PI / 2, keinSchatten: true });
        }
      },
      { staerke: 0.1, tempo: 1.5 },
    );
  });
}
/** Eingang: Pfosten und Sturz, zwei Schiebetüren aus Shoji (unten Holzfüllung), Trittstein, auf Wunsch ein Noren */
function eingang(b: Bausatz, x: number, z: number, ry: number, o: { w?: number; h?: number; y0?: number; noren?: string | false; holz?: boolean; zeichen?: string } = {}) {
  const w = o.w ?? 0.8;
  const h = o.h ?? 0.9;
  b.mit(x, o.y0 ?? BODEN, z, ry, () => {
    b.teil(kasten(w + 0.18, h + 0.1, 0.07, 0.01), J.holzDunkel, 0, (h + 0.1) / 2, 0.012);
    for (const s of [-1, 1]) {
      const tx = s * (w / 4);
      if (o.holz) {
        b.teil(quader(w / 2 - 0.02, h - 0.02, 0.025), J.holz, tx, h / 2, 0.045);
        for (let i = 1; i < 4; i++) b.teil(quader(w / 2 - 0.03, 0.02, 0.012), J.holzDunkel, tx, (i * h) / 4, 0.062, { keinSchatten: true });
        b.teil(kugel(0.022, 6, 5), J.gold, tx - s * (w / 4 - 0.06), h * 0.5, 0.07, { metall: true });
      } else {
        b.teil(quader(w / 2 - 0.02, h * 0.3, 0.025), J.holz, tx, h * 0.15 + 0.01, 0.045);
        b.teil(quader(w / 2 - 0.02, h * 0.68, 0.02), glas(), tx, h * 0.65, 0.043);
        b.teil(quader(0.014, h * 0.68, 0.012), J.holzDunkel, tx, h * 0.65, 0.058, { keinSchatten: true });
        for (let i = 1; i < 4; i++) b.teil(quader(w / 2 - 0.02, 0.014, 0.012), J.holzDunkel, tx, h * 0.31 + (i * h * 0.68) / 4, 0.058, { keinSchatten: true });
      }
    }
    b.teil(quader(0.03, h, 0.03), J.holzDunkel, 0, h / 2, 0.055);
    b.teil(kasten(w + 0.3, 0.07, 0.3, 0.025), J.steinHell, 0, 0.035, 0.2);
    if (o.noren) noren(b, 0, h + 0.03, 0.09, 0, w + 0.1, h * 0.36, o.noren, { zeichen: o.zeichen });
  });
}
/** Engawa: Holzveranda auf kurzen Stützen (Mitte x/z, Oberkante y0 + 0,14) */
function engawa(b: Bausatz, x: number, z: number, w: number, d: number, y0 = BODEN) {
  b.mit(x, y0, z, 0, () => {
    b.teil(kasten(w, 0.05, d, 0.012), J.holzHell, 0, 0.115, 0);
    const n = Math.max(2, Math.round(w / 0.22));
    for (let i = 1; i < n; i++) b.teil(quader(0.012, 0.006, d - 0.02), J.holz, -w / 2 + (i * w) / n, 0.143, 0, { keinSchatten: true });
    const p = Math.max(2, Math.round(w / 0.8));
    for (let i = 0; i <= p; i++) b.teil(quader(0.07, 0.1, 0.07), J.steinDunkel, -w / 2 + 0.06 + (i * (w - 0.12)) / p, 0.05, d / 2 - 0.06);
  });
}
/** Papierlaterne (Chochin) – hängt an (x, y, z) und schaukelt; fest = unbewegt (kostet dann keinen eigenen Zeichenaufruf) */
function chochin(b: Bausatz, x: number, y: number, z: number, o: { farbe?: string; s?: number; fest?: boolean; licht?: number | false } = {}) {
  const s = o.s ?? 1;
  const rot = (o.farbe ?? J.rot) === J.rot;
  const bau = (u: Bausatz) => {
    u.teil(zylinder(0.006, 0.006, 0.08 * s, 4), J.tusche, 0, -0.04 * s, 0);
    u.teil(kugel(0.1 * s, 10, 8), rot ? J.rot : J.papier, 0, -0.21 * s, 0, { sy: 1.25, leuchten: rot ? LATERNE_ROT : LATERNE_WARM });
    for (const yy of [-0.09, -0.33]) u.teil(zylinder(0.055 * s, 0.055 * s, 0.03 * s, 8), J.tusche, 0, yy * s, 0);
  };
  if (o.fest) b.mit(x, y, z, 0, () => bau(b));
  else pendelnd(b, x, y, z, bau, { winkel: 0.11, tempo: 1.25 });
  if (o.licht !== false) b.licht(x, y - 0.2 * s, z, o.licht ?? 1.5);
}
/** Steinlaterne (Ishidoro) mit leuchtender Feuerkammer */
function steinlaterne(b: Bausatz, x: number, z: number, y0 = BODEN, s = 1) {
  b.mit(
    x,
    y0,
    z,
    0,
    () => {
      b.teil(kasten(0.28, 0.06, 0.28, 0.015), J.steinDunkel, 0, 0.03, 0);
      b.teil(zylinder(0.05, 0.075, 0.38, 6), J.stein, 0, 0.25, 0);
      b.teil(kasten(0.24, 0.05, 0.24, 0.012), J.stein, 0, 0.46, 0);
      b.teil(kasten(0.17, 0.17, 0.17, 0.012), J.steinHell, 0, 0.57, 0);
      b.teil(quader(0.09, 0.1, 0.178), LATERNE_WARM, 0, 0.57, 0, { leuchten: LATERNE_WARM });
      b.teil(quader(0.178, 0.1, 0.09), LATERNE_WARM, 0, 0.57, 0, { leuchten: LATERNE_WARM });
      b.teil(dachGeo(0.42, 0.42, 0.05, 0.05, 0.15, 1.6, 0.05, 0.035), J.steinDunkel, 0, 0.69, 0);
      b.teil(kugel(0.04, 6, 5), J.stein, 0, 0.87, 0, { sy: 1.3 });
      b.licht(0, 0.57, 0, 1.3);
    },
    s,
  );
}
/** Nobori: hohes, schmales Banner an einer Bambusstange – dreht sich im Wind um die Stange */
function nobori(b: Bausatz, x: number, y0: number, z: number, farbe: string, o: { h?: number; zeichen?: string; ry?: number } = {}) {
  const h = o.h ?? 1.9;
  b.mit(x, y0, z, o.ry ?? 0, () => {
    b.teil(zylinder(0.018, 0.024, h, 5), J.bambus, 0, h / 2, 0);
    b.teil(zylinder(0.01, 0.01, 0.34, 4), J.bambus, 0.16, h - 0.04, 0, { rz: Math.PI / 2 });
    wehend(
      b,
      0,
      h - 0.06,
      0,
      (u) => {
        u.teil(quader(0.28, h * 0.68, 0.012), farbe, 0.17, -h * 0.34, 0);
        u.teil(quader(0.282, 0.05, 0.014), o.zeichen ?? J.papier, 0.17, -0.1, 0, { keinSchatten: true });
        u.teil(zylinder(0.08, 0.08, 0.016, 10), o.zeichen ?? J.papier, 0.17, -h * 0.3, 0, { rx: Math.PI / 2, keinSchatten: true });
      },
      { achse: 'y', staerke: 0.3, tempo: 1.1 },
    );
  });
}
/** Koinobori: Karpfen-Windsäcke an einer Stange */
function koinobori(b: Bausatz, x: number, y0: number, z: number, h = 2.4) {
  b.teil(zylinder(0.018, 0.026, h, 5), J.bambus, x, y0 + h / 2, z);
  b.teil(kugel(0.045, 6, 5), J.gold, x, y0 + h + 0.03, z, { metall: true });
  wehend(
    b,
    x,
    y0 + h,
    z,
    (u) => {
      [J.tusche, J.rot, J.indigo].forEach((f, i) => {
        u.teil(kegel(0.075 - i * 0.008, 0.46 - i * 0.05, 6), f, 0.27 - i * 0.02, -0.16 - i * 0.24, 0, { rz: Math.PI / 2 + 0.12 });
      });
    },
    { achse: 'y', staerke: 0.45, tempo: 0.9 },
  );
}
/** Kirschbaum: geneigter Stamm, Blütenwolken; wirbel = ein paar Blütenblätter kreisen um die Krone */
function kirsche(b: Bausatz, x: number, z: number, rnd: () => number, o: { s?: number; y0?: number; wirbel?: boolean } = {}) {
  const f = kirschFarben();
  const pick = () => f[Math.floor(rnd() * f.length)]!;
  b.mit(
    x,
    o.y0 ?? 0,
    z,
    rnd() * 6,
    () => {
      b.teil(zylinder(0.07, 0.12, 0.6, 6), '#5e4234', 0, 0.3, 0, { rz: 0.12 });
      b.teil(zylinder(0.05, 0.07, 0.5, 6), '#5e4234', -0.12, 0.78, 0, { rz: 0.45 });
      b.teil(zylinder(0.04, 0.06, 0.5, 6), '#5e4234', 0.1, 0.8, 0.05, { rz: -0.5, rx: 0.3 });
      b.teil(ikosaeder(0.5, 1), pick(), 0, 1.35, 0, { flach: true });
      b.teil(ikosaeder(0.38, 1), pick(), -0.42, 1.12, 0.1, { flach: true });
      b.teil(ikosaeder(0.36, 1), pick(), 0.4, 1.15, 0.12, { flach: true });
      b.teil(ikosaeder(0.3, 1), pick(), 0.05, 1.1, -0.38, { flach: true });
      b.teil(ikosaeder(0.26, 1), pick(), 0.1, 1.7, 0.1, { flach: true });
      // gefallene Blüten
      for (let i = 0; i < 7; i++) b.teil(scheibe(0.035, 5), J.rosa, (rnd() - 0.5) * 1.1, 0.012, (rnd() - 0.5) * 1.1, { keinSchatten: true });
      if (o.wirbel)
        kreisend(
          b,
          0,
          1.0,
          0,
          0.62,
          (u) => {
            for (let i = 0; i < 9; i++) u.teil(quader(0.05, 0.008, 0.035), J.rosaHell, Math.cos(i * 2.4) * 0.3, ((i * 0.37) % 1) * 0.9 - 0.45, Math.sin(i * 2.4) * 0.3, { ry: i, rx: i * 0.7, keinSchatten: true });
          },
          { tempo: 0.55, hub: 0.2 },
        );
    },
    o.s ?? 1,
  );
}
/** Kiefer im Gartenschnitt (Niwaki): krummer Stamm, flache Nadelwolken */
function kiefer(b: Bausatz, x: number, z: number, rnd: () => number, o: { s?: number; y0?: number } = {}) {
  const f = kiefernFarben();
  b.mit(
    x,
    o.y0 ?? 0,
    z,
    rnd() * 6,
    () => {
      b.teil(zylinder(0.06, 0.1, 0.55, 6), J.holz, 0.05, 0.27, 0, { rz: -0.2 });
      b.teil(zylinder(0.05, 0.06, 0.5, 6), J.holz, 0.02, 0.72, 0, { rz: 0.35 });
      b.teil(zylinder(0.035, 0.05, 0.42, 6), J.holz, -0.2, 0.62, 0.02, { rz: 1.15 });
      b.teil(ikosaeder(0.36, 1), f[0]!, -0.08, 1.02, 0, { flach: true, sy: 0.42 });
      b.teil(ikosaeder(0.28, 1), f[1]!, -0.42, 0.74, 0.03, { flach: true, sy: 0.42 });
      b.teil(ikosaeder(0.24, 1), f[2]!, 0.26, 0.82, -0.1, { flach: true, sy: 0.42 });
      b.teil(ikosaeder(0.2, 1), f[0]!, 0.0, 1.24, 0.04, { flach: true, sy: 0.45 });
    },
    o.s ?? 1,
  );
}
/** Bambus-Gruppe: schlanke Halme mit Knoten und Blattbüscheln */
function bambusGruppe(b: Bausatz, x: number, z: number, rnd: () => number, o: { n?: number; h?: number; y0?: number; r?: number } = {}) {
  const n = o.n ?? 5;
  for (let i = 0; i < n; i++) {
    const a = rnd() * TAU;
    const r = rnd() * (o.r ?? 0.22);
    const h = (o.h ?? 1.7) * (0.75 + rnd() * 0.4);
    const px = x + Math.cos(a) * r;
    const pz = z + Math.sin(a) * r;
    const neig = (rnd() - 0.5) * 0.16;
    b.teil(zylinder(0.022, 0.03, h, 5), i % 2 ? J.bambus : J.bambusDunkel, px + (neig * h) / 2, (o.y0 ?? 0) + h / 2, pz, { rz: -neig });
    for (let k = 0; k < 2; k++) b.teil(kegel(0.16, 0.42, 5), k ? J.bambus : J.bambusDunkel, px + neig * h + (k ? 0.1 : -0.06), (o.y0 ?? 0) + h * (0.9 - k * 0.2), pz + (k ? -0.08 : 0.07), { flach: true, rz: k ? -0.5 : 0.4 });
  }
}
/** Reisballen (Tawara): Strohrolle mit Seilen; liegend entlang x */
function tawara(b: Bausatz, x: number, y: number, z: number, ry = 0, s = 1) {
  b.mit(
    x,
    y,
    z,
    ry,
    () => {
      b.teil(zylinder(0.12, 0.12, 0.34, 9), J.stroh, 0, 0.12, 0, { rz: Math.PI / 2 });
      for (const sx of [-0.1, 0, 0.1]) b.teil(zylinder(0.126, 0.126, 0.02, 9), dunkler(J.stroh, 0.14), sx, 0.12, 0, { rz: Math.PI / 2, keinSchatten: true });
      for (const sx of [-1, 1]) b.teil(zylinder(0.07, 0.07, 0.02, 8), heller(J.stroh, 0.08), sx * 0.172, 0.12, 0, { rz: Math.PI / 2, keinSchatten: true });
    },
    s,
  );
}
/** Stapel Reisballen (Pyramide) */
function tawaraStapel(b: Bausatz, x: number, y: number, z: number, ry = 0, reihen = 2) {
  b.mit(x, y, z, ry, () => {
    for (let r = 0; r < reihen; r++) for (let i = 0; i < reihen - r; i++) tawara(b, 0, r * 0.2, (i - (reihen - r - 1) / 2) * 0.25);
  });
}
/** Sake-Fass (Komodaru): in Strohmatte gewickelt, mit rotem Zeichen */
function sakeFass(b: Bausatz, x: number, y: number, z: number, s = 1) {
  b.mit(
    x,
    y,
    z,
    0,
    () => {
      b.teil(zylinder(0.15, 0.14, 0.3, 10), J.papier, 0, 0.15, 0);
      for (const yy of [0.05, 0.25]) b.teil(zylinder(0.156, 0.156, 0.025, 10), J.stroh, 0, yy, 0);
      b.teil(zylinder(0.06, 0.06, 0.01, 8), J.rot, 0, 0.15, 0.152, { rx: Math.PI / 2, keinSchatten: true });
      b.teil(zylinder(0.13, 0.13, 0.012, 10), J.holzHell, 0, 0.304, 0);
    },
    s,
  );
}
/** Goldmünzen (Koban) – ovale Plättchen, gestapelt */
function koban(b: Bausatz, x: number, y: number, z: number, n = 4) {
  for (let i = 0; i < n; i++) b.teil(zylinder(0.055, 0.055, 0.014, 8), J.gold, x + (i % 2) * 0.012, y + 0.008 + i * 0.015, z, { metall: true, sx: 0.65, ry: i * 0.4 });
}
/** Zen-Garten: geharkter Kies mit Steinen und Moosinsel */
function zen(b: Bausatz, x: number, z: number, w: number, d: number, y0 = BODEN) {
  b.mit(x, y0, z, 0, () => {
    b.teil(kasten(w + 0.08, 0.05, d + 0.08, 0.015), J.steinDunkel, 0, 0.012, 0);
    b.teil(kasten(w, 0.05, d, 0.01), J.kies, 0, 0.02, 0);
    const n = Math.max(3, Math.round(d / 0.11));
    for (let i = 1; i < n; i++) b.teil(quader(w - 0.08, 0.004, 0.018), dunkler(J.kies, 0.07), 0, 0.047, -d / 2 + (i * d) / n, { keinSchatten: true });
    b.teil(ikosaeder(0.14, 0), J.steinDunkel, -w * 0.22, 0.1, d * 0.1, { sy: 1.3 });
    b.teil(ikosaeder(0.09, 0), J.stein, -w * 0.22 + 0.17, 0.07, d * 0.1 + 0.07);
    b.teil(ikosaeder(0.11, 0), J.stein, w * 0.25, 0.07, -d * 0.2, { sy: 0.7 });
    for (const [rx, rz, rr] of [[-w * 0.22 + 0.05, d * 0.1 + 0.02, 0.27], [w * 0.25, -d * 0.2, 0.2]] as const) b.teil(torus(rr, 0.01), dunkler(J.kies, 0.07), rx, 0.047, rz, { rx: Math.PI / 2, keinSchatten: true });
    b.teil(kugel(0.16, 8, 5), J.moos, w * 0.2, 0.03, d * 0.25, { sy: 0.3 });
  });
}
/** Koi-Teich: Steinrand, Wasser, Seerose und zwei Koi, die ihre Runden ziehen */
function koiTeich(b: Bausatz, x: number, z: number, r: number, y0 = BODEN, o: { koi?: boolean } = {}) {
  b.mit(x, y0, z, 0, () => {
    b.teil(zylinder(r + 0.07, r + 0.1, 0.06, 11), J.steinDunkel, 0, 0.03, 0);
    b.teil(zylinder(r, r, 0.02, 11), J.wasser, 0, 0.056, 0, { glanz: true });
    for (let i = 0; i < 6; i++) b.teil(ikosaeder(0.07 + (i % 3) * 0.02, 0), i % 2 ? J.stein : J.steinHell, Math.cos(i * 1.1 + 0.4) * (r + 0.06), 0.06, Math.sin(i * 1.1 + 0.4) * (r + 0.06));
    b.teil(scheibe(r * 0.2, 7), J.bambusDunkel, r * 0.4, 0.07, -r * 0.3, { keinSchatten: true });
    b.teil(kugel(0.03, 5, 4), J.rosaHell, r * 0.4, 0.085, -r * 0.3);
    if (o.koi !== false)
      kreisend(
        b,
        0,
        0.07,
        0,
        r * 0.55,
        (u) => {
          u.teil(kugel(0.045, 6, 4), '#f08a2e', 0, 0, 0, { sx: 2.2, sy: 0.5 });
          u.teil(kegel(0.035, 0.07, 4), '#f08a2e', -0.12, 0, 0, { rz: -Math.PI / 2, sz: 0.3 });
          u.teil(kugel(0.04, 6, 4), J.papier, -r * 0.5, 0, r * 0.75, { sx: 2.2, sy: 0.5, ry: 0.6 });
          u.teil(kugel(0.02, 5, 4), J.rot, -r * 0.5 + 0.03, 0.012, r * 0.75 - 0.02);
        },
        { tempo: 0.5, hub: 0.006 },
      );
  });
}
/** Bambus-Zaun (Yotsume-gaki) entlang x */
function bambusZaun(b: Bausatz, x: number, y0: number, z: number, lang: number, ry = 0, h = 0.42) {
  b.mit(x, y0, z, ry, () => {
    const n = Math.max(2, Math.round(lang / 0.2));
    for (let i = 0; i <= n; i++) b.teil(zylinder(0.016, 0.016, h + (i % 2) * 0.05, 5), i % 3 ? J.bambus : J.bambusDunkel, -lang / 2 + (i * lang) / n, (h + (i % 2) * 0.05) / 2, 0);
    for (const yy of [h * 0.35, h * 0.8]) b.teil(zylinder(0.014, 0.014, lang, 5), J.bambus, 0, yy, 0.02, { rz: Math.PI / 2 });
  });
}
/** Torii: zwei Pfosten, geschwungener Querbalken (Kasagi), Riegel (Nuki) – Durchgang entlang z, Breite w */
function torii(b: Bausatz, x: number, y0: number, z: number, ry: number, w: number, h: number, farbe = J.rot) {
  const t = w * 0.06;
  b.mit(x, y0, z, ry, () => {
    for (const s of [-1, 1]) {
      b.teil(zylinder(t * 0.9, t * 1.05, h, 8), farbe, s * (w / 2), h / 2, 0);
      b.teil(zylinder(t * 1.3, t * 1.4, h * 0.07, 8), J.tusche, s * (w / 2), h * 0.035, 0);
    }
    b.teil(kasten(w * 1.16, t * 1.3, t * 1.5, t * 0.3), farbe, 0, h * 0.74, 0);
    b.teil(kasten(t * 1.2, h * 0.17, t * 1.2, 0.01), farbe, 0, h * 0.86, 0);
    b.teil(kasten(w * 1.34, t * 1.1, t * 1.7, t * 0.3), farbe, 0, h * 0.97, 0);
    // Kasagi: schwarzer, an den Enden hochgezogener Balken
    b.teil(kasten(w * 1.0, t * 1.0, t * 2.0, t * 0.3), J.tusche, 0, h * 0.97 + t * 1.0, 0);
    for (const s of [-1, 1]) b.teil(kasten(w * 0.3, t * 1.0, t * 2.0, t * 0.3), J.tusche, s * w * 0.6, h * 0.97 + t * 1.25, 0, { rz: s * 0.2 });
    b.teil(kasten(t * 2.2, h * 0.13, t * 0.5, 0.01), J.gold, 0, h * 0.86, t * 0.7);
  });
}
/** Kleiner Dachreiter als Rauchabzug (Kemuridashi) auf dem First; gibt den Austrittspunkt zurück */
function rauchabzug(b: Bausatz, x: number, y: number, z: number, farbe = J.ziegel) {
  b.teil(kasten(0.34, 0.14, 0.2, 0.01), J.holzDunkel, x, y + 0.07, z);
  dach(b, y + 0.14, { x, z, w: 0.56, d: 0.4, h: 0.14, first: 0.3, farbe, name: 'dach2', sparren: false, zier: false, ecke: 0.03, dick: 0.035 });
  return V(x, y + 0.32, z);
}

interface HausOpt {
  w: number;
  d: number;
  x?: number;
  z?: number;
  y0?: number;
  h?: number;
  /** Obergeschoss (0 = keins) – dazwischen ein Vordach rundum */
  h2?: number;
  dachH?: number;
  dachFarbe?: string;
  first?: number;
  putz?: string;
  brett?: string | false;
  ueber?: number;
  /** Veranda vor der Front */
  engawa?: boolean;
  tuerX?: number | false;
  tuerW?: number;
  noren?: string | false;
  holzTuer?: boolean;
  fensterX?: number[];
  zier?: DachOpt['zier'];
  abzug?: boolean;
}
/** Japanisches Holzhaus: Pfostenwände mit Shoji, optional Obergeschoss über einem Vordach, großes geschwungenes Dach */
function holzhaus(b: Bausatz, o: HausOpt) {
  const h = o.h ?? 1.05;
  const h2 = o.h2 ?? 0;
  const y0 = o.y0 ?? BODEN;
  const u = o.ueber ?? 0.42;
  const dachFarbe = o.dachFarbe ?? J.ziegel;
  let oben = y0 + h;
  let schlot = V(0, 0, 0);
  let hoehe = 0;
  b.mit(o.x ?? 0, 0, o.z ?? 0, 0, () => {
    waende(b, o.w, h, o.d, { y0, putz: o.putz, brett: o.brett ?? false });
    if (o.engawa) engawa(b, 0, o.d / 2 + 0.24, o.w + 0.2, 0.46, y0);
    if (o.tuerX !== false) eingang(b, o.tuerX ?? 0, o.d / 2 + 0.02, 0, { w: o.tuerW ?? 0.78, h: Math.min(0.9, h - 0.14), y0: y0 + (o.engawa ? 0.14 : 0), noren: o.noren ?? false, holz: o.holzTuer });
    for (const fx of o.fensterX ?? []) shoji(b, fx, y0 + h * 0.56, o.d / 2 + 0.02, 0, 0.5, h * 0.5);
    for (const s of [-1, 1]) shoji(b, s * (o.w / 2 + 0.02), y0 + h * 0.56, 0, (s * Math.PI) / 2, Math.min(0.7, o.d * 0.4), h * 0.46);
    const nb = Math.max(1, Math.round(o.w / 1.3));
    for (let i = 0; i < nb; i++) shoji(b, -o.w / 2 + ((i + 0.5) * o.w) / nb, y0 + h * 0.58, -o.d / 2 - 0.02, Math.PI, 0.46, h * 0.42);
    let W = o.w;
    let D = o.d;
    if (h2) {
      W = o.w - 0.36;
      D = o.d - 0.36;
      dach(b, y0 + h, { w: o.w + 2 * u * 0.8, d: o.d + 2 * u * 0.8, h: 0.3, first: W + 0.04, tief: D + 0.04, farbe: dachFarbe, name: 'dach2', schwung: 1.4 });
      waende(b, W, h2, D, { y0: y0 + h + 0.2, putz: o.putz, sockel: false });
      const n = Math.max(2, Math.round(W / 0.75));
      for (let i = 0; i < n; i++) {
        shoji(b, -W / 2 + ((i + 0.5) * W) / n, y0 + h + 0.24 + h2 * 0.5, D / 2 + 0.02, 0, 0.42, h2 * 0.46);
        if (i % 2 === 0) shoji(b, -W / 2 + ((i + 0.5) * W) / n, y0 + h + 0.24 + h2 * 0.5, -D / 2 - 0.02, Math.PI, 0.42, h2 * 0.46);
      }
      for (const s of [-1, 1]) shoji(b, s * (W / 2 + 0.02), y0 + h + 0.24 + h2 * 0.5, 0, (s * Math.PI) / 2, Math.min(0.6, D * 0.4), h2 * 0.46);
      oben = y0 + h + 0.2 + h2;
    }
    const dh = o.dachH ?? Math.min(1.2, D * 0.46);
    const first = o.first ?? W * 0.6;
    dach(b, oben, { w: W + 2 * u, d: D + 2 * u, h: dh, first, farbe: dachFarbe, zier: o.zier });
    hoehe = oben + dh + 0.15;
    if (o.abzug !== false) {
      schlot = rauchabzug(b, first * 0.22, oben + dh + 0.08, 0, dachFarbe);
      hoehe += 0.3;
    } else schlot = V(0, oben + dh + 0.2, 0);
  });
  return { hoehe, schlot: schlot.add(V(o.x ?? 0, 0, o.z ?? 0)), oben };
}

// ---- Gebäude -----------------------------------------------------------------------------------------------------

/** Schild auf zwei Pfosten (Blick nach vorn) */
function pfostenSchild(b: Bausatz, text: string, x: number, z: number, w = 0.9, y = 0.72, o: { grund?: string; schrift?: string } = {}) {
  for (const s of [-1, 1]) b.teil(quader(0.05, y + 0.16, 0.05), J.holzDunkel, x + s * (w / 2 - 0.04), BODEN + (y + 0.16) / 2, z - 0.035);
  schild(b, text, x, BODEN + y, z, 0, w, 0.24, { grund: o.grund ?? J.holzHell, schrift: o.schrift ?? J.tusche, rahmen: J.holzDunkel });
  b.teil(kasten(w + 0.2, 0.04, 0.16, 0.01), J.ziegelDunkel, x, BODEN + y + 0.17, z - 0.02);
}
/** Feuerkorb auf drei Beinen (Kagaribi) */
function feuerkorb(b: Bausatz, x: number, z: number, y0 = BODEN, h = 0.8) {
  b.mit(x, y0, z, 0, () => {
    for (let i = 0; i < 3; i++) {
      const a = (i * TAU) / 3;
      b.teil(quader(0.03, h, 0.03), J.tusche, Math.sin(a) * 0.1, h / 2, Math.cos(a) * 0.1, { rz: -Math.sin(a) * 0.22, rx: Math.cos(a) * 0.22 });
    }
    b.teil(zylinder(0.13, 0.08, 0.14, 7), J.tusche, 0, h + 0.03, 0);
    flamme(b, 0, h + 0.08, 0, { s: 1.1 });
  });
}
/** kleiner Vogel (Falke, Möwe, Krähe) für kreisend(): Nase nach +x */
const vogel = (u: Bausatz, farbe: string, s = 1) => {
  u.teil(kugel(0.06 * s, 6, 5), farbe, 0, 0, 0, { sx: 2.1 });
  u.teil(kasten(0.14 * s, 0.012, 0.62 * s, 0.004), farbe, 0, 0.02 * s, 0, { rx: 0.0 });
  u.teil(kasten(0.1 * s, 0.01, 0.16 * s, 0.004), farbe, -0.14 * s, 0.01 * s, 0);
};

/** Rathaus = Burg: dreistöckiger Tenshu auf geböschtem Steinsockel, goldene Shachihoko auf dem First */
const rathaus: Bauer = (b, _g, rnd) => {
  platz(b, J.kies);
  const cz = -0.35;
  const yB = BODEN + 0.95;
  b.mit(0, 0, cz, 0, () => {
    // Steinsockel (Ishigaki) mit Lagerfugen
    b.teil(dachGeo(3.7, 3.5, 3.0, 2.8, 0.95, 1.6, 0, 0.02), J.stein, 0, BODEN, 0);
    for (const yy of [0.18, 0.4, 0.66]) {
      const t = Math.pow(yy / 0.95, 1 / 1.6);
      b.teil(kasten(3.7 - 0.7 * t + 0.015, 0.02, 3.5 - 0.7 * t + 0.015, 0.004), J.steinDunkel, 0, BODEN + yy, 0, { keinSchatten: true });
    }
    for (let i = 0; i < 9; i++) {
      const t = 0.15 + (i % 3) * 0.3;
      b.teil(kasten(0.3, 0.14, 0.05, 0.02), i % 2 ? J.steinHell : J.steinDunkel, -1.3 + i * 0.33, BODEN + 0.95 * Math.pow(t, 1.6) + 0.02, (3.5 - 0.7 * t) / 2 - 0.01, { rx: -0.45 });
    }
    b.teil(kasten(3.06, 0.06, 2.86, 0.01), J.steinHell, 0, yB, 0);
    // 1. Stock: weiß verputzt, unten schwarz verschalt
    waende(b, 2.9, 0.8, 2.7, { y0: yB, sockel: false, brett: J.holzDunkel });
    for (const fx of [-1.05, 1.05]) shoji(b, fx, yB + 0.56, 1.37, 0, 0.36, 0.26, { spalten: 3, reihen: 1 });
    for (const s of [-1, 1]) for (const fz of [-0.7, 0.7]) shoji(b, s * 1.47, yB + 0.56, fz, (s * Math.PI) / 2, 0.36, 0.26, { spalten: 3, reihen: 1 });
    for (const fx of [-0.8, 0.8]) shoji(b, fx, yB + 0.56, -1.37, Math.PI, 0.36, 0.26, { spalten: 3, reihen: 1 });
    eingang(b, 0, 1.36, 0, { w: 0.84, h: 0.64, y0: yB, holz: true });
    dach(b, yB + 0.8, { w: 3.75, d: 3.55, h: 0.42, first: 2.2, tief: 2.0, name: 'dach2', schwung: 1.5 });
    // Ziergiebel (Chidori-hafu) über dem Tor
    b.teil(giebel(0.95, 0.46, 0.6), J.putz, 0, yB + 0.86, 1.28);
    for (const s of [-1, 1]) b.teil(kasten(0.72, 0.06, 0.74, 0.01), J.ziegel, s * 0.26, yB + 1.12, 1.3, { rz: -s * 0.77, name: 'dach2' });
    b.teil(kasten(0.08, 0.08, 0.8, 0.02), J.ziegelDunkel, 0, yB + 1.36, 1.3);
    b.teil(zylinder(0.07, 0.07, 0.02, 10), J.gold, 0, yB + 1.08, 1.59, { rx: Math.PI / 2, metall: true });
    // 2. Stock
    waende(b, 2.1, 0.78, 1.9, { y0: yB + 1.12, sockel: false });
    for (const fx of [-0.62, 0, 0.62]) shoji(b, fx, yB + 1.62, 0.97, 0, 0.34, 0.3, { spalten: 2, reihen: 2 });
    for (const s of [-1, 1]) for (const fz of [-0.45, 0.45]) shoji(b, s * 1.07, yB + 1.62, fz, (s * Math.PI) / 2, 0.34, 0.3, { spalten: 2, reihen: 2 });
    shoji(b, 0, yB + 1.62, -0.97, Math.PI, 0.5, 0.3);
    dach(b, yB + 1.9, { w: 2.95, d: 2.75, h: 0.4, first: 1.5, tief: 1.3, schwung: 1.5 });
    // 3. Stock mit umlaufendem Balkon und Glockenfenstern
    b.teil(kasten(2.0, 0.05, 1.82, 0.012), J.holz, 0, yB + 2.26, 0);
    waende(b, 1.42, 0.72, 1.26, { y0: yB + 2.2, sockel: false });
    for (const [lx, lz, lw, ld] of [[0, 0.88, 1.96, 0.035], [0, -0.88, 1.96, 0.035], [0.97, 0, 0.035, 1.78], [-0.97, 0, 0.035, 1.78]] as const) {
      b.teil(quader(lw, 0.035, ld), J.rot, lx, yB + 2.47, lz);
      b.teil(quader(lw, 0.025, ld), J.rot, lx, yB + 2.37, lz);
    }
    for (const sx of [-0.97, -0.33, 0.33, 0.97]) for (const sz of [-0.88, 0.88]) b.teil(quader(0.045, 0.24, 0.045), J.rot, sx, yB + 2.39, sz);
    for (const sx of [-0.97, 0.97]) b.teil(quader(0.045, 0.24, 0.045), J.rot, sx, yB + 2.39, 0);
    for (const fx of [-0.36, 0.36]) fenster(b, fx, yB + 2.6, 0.64, 0, { w: 0.22, h: 0.26, rahmen: J.holzDunkel, bogen: true });
    for (const s of [-1, 1]) fenster(b, s * 0.72, yB + 2.6, 0, (s * Math.PI) / 2, { w: 0.22, h: 0.26, rahmen: J.holzDunkel, bogen: true });
    fenster(b, 0, yB + 2.6, -0.64, Math.PI, { w: 0.22, h: 0.26, rahmen: J.holzDunkel, bogen: true });
    dach(b, yB + 2.92, { w: 2.35, d: 2.2, h: 0.82, first: 0.95, zier: 'shachi' });
    for (const s of [-1, 1]) b.teil(giebel(0.7, 0.3, 0.03), J.putz, s * 0.56, yB + 3.36, 0, { ry: Math.PI / 2 });
    schild(b, 'BURG', 0, yB + 1.25, 0.99, 0, 0.6, 0.18, { grund: J.holzDunkel, schrift: J.gold, rahmen: J.gold });
    // Freitreppe mit Wangen
    for (let i = 0; i < 5; i++) b.teil(kasten(0.92, 0.19 * (i + 1), 0.18, 0.015), i % 2 ? J.steinHell : J.stein, 0, BODEN + (0.19 * (i + 1)) / 2, 2.14 - i * 0.165);
    for (const s of [-1, 1]) b.teil(kasten(0.12, 0.2, 1.12, 0.03), J.steinDunkel, s * 0.53, BODEN + 0.52, 1.82, { rx: 0.86 });
    for (const s of [-1, 1]) chochin(b, s * 0.62, yB + 0.72, 1.5, { farbe: J.papier, s: 0.8 });
    // Falke kreist um die Spitze
    kreisend(b, 0, yB + 4.6, 0, 1.5, (u) => vogel(u, J.tusche), { tempo: 0.55, hub: 0.25, neigung: 0.15 });
  });
  for (const s of [-1, 1]) {
    nobori(b, s * 1.62, BODEN, 1.72, s < 0 ? J.indigo : J.rot, { h: 2.0, ry: s < 0 ? 0.3 : -0.2 });
    feuerkorb(b, s * 0.82, 1.78, BODEN, 0.62);
  }
  kiefer(b, -2.08, 1.3, rnd, { y0: BODEN, s: 0.8 });
  steinlaterne(b, 2.1, 1.3);
  for (let i = 0; i < 5; i++) b.teil(quader(4.0, 0.004, 0.02), dunkler(J.kies, 0.06), 0, BODEN + 0.012, 1.95 + i * 0.09, { keinSchatten: true });
  return { rauch: [V(0.45, yB + 3.9, cz - 0.3)], hoehe: 5.6, anker: { fahne: [2.15, BODEN, 2.05] } };
};

/** Uni = Tempelschule (Terakoya): Halle auf einer Plattform mit roten Säulen, Glockenstuhl, Schreibpulte im Hof */
const uni: Bauer = (b) => {
  platz(b);
  const yP = BODEN + 0.22;
  b.teil(quader(0.9, 0.014, 1.75), J.kies, 0, BODEN + 0.008, 1.3, { keinSchatten: true });
  b.teil(kasten(3.9, 0.22, 2.2, 0.03), J.stein, 0, BODEN + 0.11, -0.85);
  b.teil(kasten(3.8, 0.04, 2.1, 0.01), J.holzHell, 0, yP + 0.005, -0.85);
  for (let i = 1; i < 12; i++) b.teil(quader(0.012, 0.006, 2.08), J.holz, -1.9 + i * 0.317, yP + 0.028, -0.85, { keinSchatten: true });
  waende(b, 3.0, 1.15, 1.45, { z: -1.0, y0: yP, sockel: false });
  eingang(b, 0, -0.26, 0, { w: 1.0, h: 0.92, y0: yP, noren: J.indigo });
  for (const fx of [-1.0, 1.0]) shoji(b, fx, yP + 0.62, -0.26, 0, 0.66, 0.66);
  for (const s of [-1, 1]) shoji(b, s * 1.52, yP + 0.62, -1.0, (s * Math.PI) / 2, 0.7, 0.6);
  for (const fx of [-0.9, 0.9]) shoji(b, fx, yP + 0.66, -1.74, Math.PI, 0.6, 0.5);
  // rote Säulenreihe und Gebälk
  for (let i = 0; i < 5; i++) {
    b.teil(zylinder(0.06, 0.065, 1.15, 8), J.rot, -1.6 + i * 0.8, yP + 0.575, 0.06);
    b.teil(kasten(0.2, 0.07, 0.2, 0.015), J.rotDunkel, -1.6 + i * 0.8, yP + 1.13, 0.06);
    b.teil(kasten(0.17, 0.05, 0.17, 0.015), J.steinHell, -1.6 + i * 0.8, yP + 0.03, 0.06);
  }
  for (const sz of [-1.85, -0.85]) for (const s of [-1, 1]) b.teil(zylinder(0.06, 0.065, 1.15, 8), J.rot, s * 1.78, yP + 0.575, sz);
  b.teil(kasten(3.75, 0.1, 0.12, 0.015), J.rotDunkel, 0, yP + 1.2, 0.06);
  dach(b, yP + 1.2, { z: -0.85, w: 4.4, d: 3.0, h: 1.3, first: 2.3, zier: 'onigawara' });
  for (const s of [-1, 1]) b.teil(giebel(1.1, 0.5, 0.03), J.putz, s * 1.3, yP + 1.86, -0.85, { ry: Math.PI / 2 });
  schild(b, 'TEMPELSCHULE', 0, yP + 1.06, 0.14, 0, 1.3, 0.2, { grund: J.holzDunkel, schrift: J.gold, rahmen: J.gold });
  for (const s of [-1, 1]) chochin(b, s * 1.2, yP + 1.14, 0.16, { farbe: J.rot, s: 0.85 });
  // Stufen
  b.teil(kasten(1.2, 0.11, 0.2, 0.015), J.steinHell, 0, BODEN + 0.055, 0.44);
  b.teil(kasten(1.2, 0.22, 0.18, 0.015), J.stein, 0, BODEN + 0.11, 0.28);
  // Räuchergefäß vor der Halle
  b.mit(0, BODEN, 1.05, 0, () => {
    b.teil(kasten(0.4, 0.1, 0.4, 0.02), J.stein, 0, 0.05, 0);
    for (let i = 0; i < 3; i++) b.teil(zylinder(0.025, 0.02, 0.14, 5), '#5f7a6a', Math.sin((i * TAU) / 3) * 0.11, 0.17, Math.cos((i * TAU) / 3) * 0.11);
    b.teil(zylinder(0.17, 0.12, 0.16, 10), '#5f7a6a', 0, 0.31, 0, { metall: true });
    b.teil(zylinder(0.15, 0.15, 0.015, 10), J.kies, 0, 0.385, 0);
    for (const [sx, sz] of [[-0.04, 0.02], [0.05, -0.03], [0, 0.06]] as const) b.teil(zylinder(0.006, 0.006, 0.14, 4), J.rotDunkel, sx, 0.45, sz);
  });
  // Glockenstuhl (Shoro) mit Bronzeglocke
  b.mit(-1.6, BODEN, 1.1, 0, () => {
    b.teil(kasten(0.95, 0.1, 0.95, 0.02), J.stein, 0, 0.05, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(quader(0.07, 1.0, 0.07), J.rot, sx * 0.34, 0.6, sz * 0.34, { rz: -sx * 0.05, rx: sz * 0.05 });
    b.teil(kasten(0.8, 0.07, 0.8, 0.01), J.rotDunkel, 0, 1.08, 0);
    dach(b, 1.12, { w: 1.3, d: 1.3, h: 0.46, name: 'dach2', zier: 'knauf', sparren: false });
    pendelnd(
      b,
      0,
      1.05,
      0,
      (u) => {
        u.teil(zylinder(0.01, 0.01, 0.12, 4), J.tusche, 0, -0.06, 0);
        u.teil(zylinder(0.12, 0.16, 0.3, 10), '#5f7a6a', 0, -0.3, 0, { metall: true });
        u.teil(halbkugel(0.12, 10), '#5f7a6a', 0, -0.15, 0, { metall: true });
        u.teil(zylinder(0.165, 0.165, 0.025, 10), '#5f7a6a', 0, -0.44, 0, { metall: true });
      },
      { winkel: 0.16, tempo: 1.1 },
    );
    b.teil(zylinder(0.035, 0.035, 0.5, 6), J.holzHell, 0.3, 0.72, 0, { rz: Math.PI / 2 });
  });
  // Unterricht im Freien: Matte, drei Schreibpulte, Lehrtafel
  b.mit(1.35, BODEN, 1.1, 0, () => {
    b.teil(kasten(1.3, 0.025, 1.0, 0.008), J.stroh, 0, 0.012, 0);
    for (const s of [-1, 1]) b.teil(quader(1.3, 0.004, 0.05), J.indigo, 0, 0.027, s * 0.475, { keinSchatten: true });
    for (let i = 0; i < 3; i++) {
      const px = -0.42 + i * 0.42;
      b.teil(kasten(0.3, 0.035, 0.2, 0.008), J.holz, px, 0.17, 0.2);
      for (const s of [-1, 1]) b.teil(quader(0.03, 0.15, 0.18), J.holzDunkel, px + s * 0.12, 0.085, 0.2);
      b.teil(quader(0.16, 0.006, 0.13), J.papier, px - 0.03, 0.192, 0.2, { keinSchatten: true });
      b.teil(quader(0.012, 0.007, 0.09), J.tusche, px - 0.05 + i * 0.02, 0.196, 0.2, { ry: 0.3 * i, keinSchatten: true });
      b.teil(kasten(0.05, 0.025, 0.07, 0.006), J.tusche, px + 0.1, 0.2, 0.18);
      b.teil(kasten(0.2, 0.04, 0.2, 0.015), J.indigo, px, 0.04, 0.42);
    }
    for (const s of [-1, 1]) b.teil(quader(0.04, 0.9, 0.04), J.holzDunkel, s * 0.3, 0.45, -0.38);
    b.teil(kasten(0.66, 0.5, 0.03, 0.008), J.papier, 0, 0.68, -0.37);
    for (const [sx, sy, sw, sh, rz] of [[-0.18, 0.7, 0.04, 0.3, 0.1], [0, 0.72, 0.2, 0.04, -0.1], [0.02, 0.62, 0.04, 0.24, 0], [0.2, 0.7, 0.05, 0.3, -0.35]] as const) b.teil(quader(sw, sh, 0.008), J.tusche, sx, sy, -0.35, { rz, keinSchatten: true });
  });
  kleintier(b, 1.25, 0.04, 'katze', '#e9e2d0', { y0: yP + 0.03, ry: 0.5, zweit: '#b98a52' });
  for (const s of [-1, 1]) steinlaterne(b, s * 0.78, 0.82);
  return { rauch: [V(0, BODEN + 0.55, 1.05)], hoehe: 3.4 };
};

/** Bibliothek = Schriftenhaus: dreistöckige Pagode mit Sorin-Spitze, daneben das Rollenlager mit offenen Regalen */
const bibliothek: Bauer = (b, _g, rnd) => {
  platz(b);
  trittsteine(b, 0.75, -0.85);
  const px = -0.85;
  const pz = -0.6;
  b.mit(px, 0, pz, 0, () => {
    b.teil(kasten(2.0, 0.2, 2.0, 0.03), J.stein, 0, BODEN + 0.1, 0);
    const y1 = BODEN + 0.2;
    waende(b, 1.5, 0.95, 1.5, { y0: y1, sockel: false, balken: J.rot });
    eingang(b, 0, 0.76, 0, { w: 0.6, h: 0.78, y0: y1, holz: true });
    for (const s of [-1, 1]) fenster(b, s * 0.77, y1 + 0.55, 0, (s * Math.PI) / 2, { rund: true, w: 0.44, rahmen: J.holzDunkel });
    for (const s of [-1, 1]) shoji(b, s * 0.52, y1 + 0.6, 0.77, 0, 0.26, 0.4, { spalten: 2, reihen: 3 });
    dach(b, y1 + 0.95, { w: 2.45, d: 2.45, h: 0.4, first: 1.0, tief: 1.0, name: 'dach2', schwung: 1.5, ecke: 0.2 });
    waende(b, 1.0, 0.7, 1.0, { y0: y1 + 1.25, sockel: false, balken: J.rot, felder: 2 });
    for (let k = 0; k < 4; k++) b.mit(0, 0, 0, (k * Math.PI) / 2, () => shoji(b, 0, y1 + 1.64, 0.52, 0, 0.4, 0.34, { spalten: 3, reihen: 2 }));
    dach(b, y1 + 1.95, { w: 1.95, d: 1.95, h: 0.38, first: 0.7, tief: 0.7, schwung: 1.5, ecke: 0.18 });
    waende(b, 0.7, 0.6, 0.7, { y0: y1 + 2.23, sockel: false, balken: J.rot, felder: 1 });
    for (let k = 0; k < 4; k++) b.mit(0, 0, 0, (k * Math.PI) / 2, () => fenster(b, 0, y1 + 2.57, 0.36, 0, { rund: true, w: 0.26, rahmen: J.holzDunkel }));
    dach(b, y1 + 2.83, { w: 1.6, d: 1.6, h: 0.75, first: 0.06, tief: 0.06, ecke: 0.18, schwung: 2.0 });
    // Sorin: Spitze mit Ringen
    b.teil(zylinder(0.07, 0.1, 0.1, 8), J.ziegelDunkel, 0, y1 + 3.6, 0);
    b.teil(zylinder(0.018, 0.022, 0.95, 6), J.gold, 0, y1 + 4.1, 0, { metall: true });
    for (let i = 0; i < 5; i++) b.teil(torus(0.085 - i * 0.011, 0.014), J.gold, 0, y1 + 3.82 + i * 0.12, 0, { rx: Math.PI / 2, metall: true });
    b.teil(kugel(0.045, 8, 6), J.gold, 0, y1 + 4.6, 0, { metall: true, sy: 1.5 });
    // Windglöckchen an den vorderen Dachecken
    for (const s of [-1, 1])
      pendelnd(
        b,
        s * 1.2,
        y1 + 1.06,
        1.2,
        (u) => {
          u.teil(zylinder(0.004, 0.004, 0.08, 4), J.gold, 0, -0.04, 0);
          u.teil(zylinder(0.025, 0.04, 0.06, 6), J.gold, 0, -0.1, 0, { metall: true });
          u.teil(quader(0.03, 0.09, 0.004), J.gold, 0, -0.2, 0);
        },
        { winkel: 0.35, tempo: 2.2 },
      );
  });
  // Rollenlager: offene Front mit Regalen voller Schriftrollen
  b.mit(1.25, 0, -0.75, 0, () => {
    waende(b, 1.7, 0.95, 1.5, { brett: J.holz });
    b.teil(kasten(1.34, 0.66, 0.05, 0.008), J.tusche, 0, BODEN + 0.56, 0.74);
    const rollen = [J.papier, J.rot, J.papier, J.indigo, J.gold, J.papier, J.moos];
    for (let r = 0; r < 3; r++) {
      b.teil(quader(1.34, 0.025, 0.1), J.holzHell, 0, BODEN + 0.28 + r * 0.21, 0.77);
      for (let i = 0; i < 9; i++) b.teil(zylinder(0.045, 0.045, 0.1, 7), rollen[(i + r * 2) % rollen.length]!, -0.56 + i * 0.14, BODEN + 0.34 + r * 0.21 + ((i + r) % 4 === 0 ? 0.075 : 0), 0.78 + ((i + r) % 4 === 0 ? 0 : 0), { rx: Math.PI / 2 });
    }
    dach(b, BODEN + 0.95, { w: 2.4, d: 2.25, h: 0.72, first: 1.15, name: 'dach2', zier: 'onigawara' });
    schild(b, 'SCHRIFTEN', 0, BODEN + 0.98, 0.9, 0, 1.0, 0.18, { grund: J.holzHell, schrift: J.tusche, rahmen: J.holzDunkel });
    chochin(b, 0.98, BODEN + 0.95, 1.0, { farbe: J.papier, s: 0.8 });
  });
  // Lesepult mit aufgerollter Schrift, Bücherstapel
  b.mit(0.75, BODEN, 1.2, -0.2, () => {
    b.teil(kasten(0.7, 0.04, 0.34, 0.008), J.holz, 0, 0.26, 0);
    for (const s of [-1, 1]) b.teil(quader(0.04, 0.25, 0.3), J.holzDunkel, s * 0.3, 0.125, 0);
    b.teil(quader(0.5, 0.006, 0.2), J.papier, 0, 0.285, 0, { keinSchatten: true });
    for (const s of [-1, 1]) b.teil(zylinder(0.025, 0.025, 0.24, 6), J.holzHell, s * 0.26, 0.3, 0, { rx: Math.PI / 2 });
    for (let i = 0; i < 5; i++) b.teil(quader(0.008, 0.007, 0.12 - (i % 2) * 0.04), J.tusche, -0.16 + i * 0.08, 0.29, -0.01, { keinSchatten: true });
    for (let i = 0; i < 4; i++) b.teil(kasten(0.2, 0.04, 0.26, 0.006), [J.indigo, J.papier, J.rot, J.indigo][i]!, -0.62, 0.02 + i * 0.041, 0.1, { ry: i * 0.25 });
    b.teil(kasten(0.3, 0.05, 0.3, 0.015), J.indigo, 0, 0.03, 0.36);
  });
  // Hängerollen (Kakejiku) an einem Gestell
  b.mit(-0.1, BODEN, 1.55, 0.15, () => {
    for (const s of [-1, 1]) b.teil(zylinder(0.02, 0.025, 1.25, 5), J.bambus, s * 0.42, 0.62, 0);
    b.teil(zylinder(0.016, 0.016, 0.95, 5), J.bambus, 0, 1.2, 0, { rz: Math.PI / 2 });
    wehend(
      b,
      0,
      1.19,
      0,
      (u) => {
        for (const s of [-1, 1]) {
          u.teil(quader(0.26, 0.8, 0.012), J.papier, s * 0.19, -0.42, 0);
          u.teil(quader(0.05, 0.4, 0.014), J.tusche, s * 0.19, -0.36, 0, { rz: s * 0.08, keinSchatten: true });
          u.teil(quader(0.26, 0.05, 0.016), J.rot, s * 0.19, -0.83, 0);
          u.teil(quader(0.05, 0.05, 0.014), J.rot, s * 0.19 + 0.07, -0.68, 0, { keinSchatten: true });
        }
      },
      { staerke: 0.07, tempo: 1.2 },
    );
  });
  steinlaterne(b, -2.05, 1.45);
  kirsche(b, 2.02, 0.95, rnd, { y0: BODEN, s: 0.72, wirbel: true });
  return { rauch: [V(1.25, BODEN + 1.95, -0.75)], hoehe: 5.2 };
};

/** Post = Botenstation der Hikyaku: Schalter mit Brieffächern, Botenpferd, rotes Banner */
const post: Bauer = (b) => {
  platz(b);
  trittsteine(b, 0.75, -1.0);
  const h = holzhaus(b, { w: 2.7, d: 1.8, x: -0.4, z: -0.55, h: 1.08, h2: 0.7, brett: J.holz, tuerX: -0.62, noren: J.rot, fensterX: [] });
  // Schalter: breites Fenster mit Ablage, Briefbündel, Handglocke
  shoji(b, 0.2, BODEN + 0.7, 0.37, 0, 0.9, 0.46, { spalten: 4, reihen: 2 });
  b.teil(kasten(1.1, 0.05, 0.3, 0.012), J.holzHell, 0.2, BODEN + 0.42, 0.5);
  for (const s of [-1, 1]) b.teil(quader(0.05, 0.42, 0.05), J.holz, 0.2 + s * 0.48, BODEN + 0.21, 0.6);
  for (let i = 0; i < 4; i++) {
    b.teil(kasten(0.16, 0.03 + (i % 2) * 0.02, 0.11, 0.005), J.papier, -0.14 + i * 0.2, BODEN + 0.46 + (i % 2) * 0.01, 0.52, { ry: i * 0.3 });
    b.teil(quader(0.165, 0.012, 0.02), J.rot, -0.14 + i * 0.2, BODEN + 0.48 + (i % 2) * 0.02, 0.52, { ry: i * 0.3, keinSchatten: true });
  }
  // Brieffächer unter dem Vordach
  b.mit(0.98, BODEN, 0.42, 0, () => {
    b.teil(kasten(0.5, 0.74, 0.16, 0.01), J.holzDunkel, 0, 0.47, 0);
    for (let r = 0; r < 3; r++)
      for (let i = 0; i < 3; i++) {
        b.teil(quader(0.13, 0.17, 0.02), J.holz, -0.16 + i * 0.16, 0.26 + r * 0.21, 0.08);
        if ((r + i) % 2 === 0) b.teil(quader(0.1, 0.07, 0.05), J.papier, -0.16 + i * 0.16, 0.24 + r * 0.21, 0.09, { rx: -0.3 });
      }
    for (const s of [-1, 1]) b.teil(quader(0.04, 0.12, 0.04), J.holz, s * 0.2, 0.06, 0);
  });
  schild(b, 'POST · BOTEN', -0.4, BODEN + 1.72, 0.2, 0, 1.3, 0.22, { grund: J.rot, schrift: J.papier, rahmen: J.holzDunkel });
  // Aushängeschild am Ausleger: rote Scheibe mit weißem Balken
  b.teil(quader(0.04, 0.04, 0.6), J.holzDunkel, -1.72, BODEN + 1.62, 0.55);
  pendelnd(
    b,
    -1.72,
    BODEN + 1.6,
    0.75,
    (u) => {
      u.teil(zylinder(0.006, 0.006, 0.1, 4), J.tusche, 0, -0.05, 0);
      u.teil(zylinder(0.2, 0.2, 0.035, 14), J.rot, 0, -0.3, 0, { rz: Math.PI / 2 });
      for (const s of [-1, 1]) u.teil(quader(0.012, 0.07, 0.26), J.papier, s * 0.02, -0.3, 0, { keinSchatten: true });
    },
    { achse: 'x', winkel: 0.14, tempo: 1.4 },
  );
  chochin(b, -0.02, BODEN + 1.2, 0.62, { farbe: J.papier, s: 0.8 });
  // Botenpferd an der Tränke, Briefkasten des Läufers an der Tragestange
  tier(b, 1.62, 0.25, 'pferd', '#8a5a3a', { ry: Math.PI / 2 - 0.25, sattel: J.rot, s: 0.92 });
  b.teil(kasten(0.3, 0.2, 0.24, 0.02), J.rotDunkel, 1.58, BODEN + 0.5, 0.3);
  b.teil(kasten(0.66, 0.2, 0.28, 0.03), J.holz, 1.6, BODEN + 0.1, -0.75);
  b.teil(quader(0.56, 0.02, 0.18), J.wasser, 1.6, BODEN + 0.2, -0.75, { glanz: true });
  b.teil(zylinder(0.04, 0.045, 0.75, 6), J.holzDunkel, 2.1, BODEN + 0.37, -0.2);
  b.teil(zylinder(0.03, 0.03, 0.7, 6), J.holzDunkel, 2.1, BODEN + 0.66, 0.1, { rx: Math.PI / 2 });
  b.mit(1.35, BODEN, 1.3, 0.4, () => {
    b.teil(zylinder(0.016, 0.016, 1.3, 5), J.bambus, 0, 0.4, 0, { rz: 1.05 });
    b.teil(kasten(0.26, 0.22, 0.2, 0.015), J.tusche, 0.38, 0.13, 0);
    b.teil(zylinder(0.05, 0.05, 0.01, 8), J.gold, 0.38, 0.14, 0.103, { rx: Math.PI / 2, metall: true });
    b.teil(kasten(0.28, 0.03, 0.22, 0.01), J.rot, 0.38, 0.25, 0);
    b.teil(kegel(0.22, 0.1, 9), J.stroh, -0.3, 0.06, 0.28);
  });
  nobori(b, 2.12, BODEN, 1.55, J.rot, { h: 1.9, ry: -0.3 });
  kleintier(b, 0.35, 1.45, 'taube', '#dfe2e6', { y0: BODEN, ry: 2.4 });
  return { rauch: [h.schlot], hoehe: h.hoehe };
};

/** Marktstand (Yatai): Bambuspfosten, Theke, schräges Tuchdach in Streifen */
function yatai(b: Bausatz, x: number, z: number, ry: number, farbe: string, ware: (b: Bausatz) => void) {
  b.mit(x, BODEN, z, ry, () => {
    for (const [sx, sz, hh] of [[-0.55, -0.32, 1.3], [0.55, -0.32, 1.3], [-0.55, 0.32, 1.05], [0.55, 0.32, 1.05]] as const) b.teil(zylinder(0.025, 0.03, hh, 5), J.bambus, sx, hh / 2, sz);
    b.teil(kasten(1.15, 0.05, 0.62, 0.012), J.holzHell, 0, 0.5, 0);
    b.teil(kasten(1.12, 0.4, 0.04, 0.008), J.holz, 0, 0.28, 0.29);
    for (let i = 0; i < 6; i++) b.teil(kasten(0.215, 0.035, 0.95, 0.008), i % 2 ? farbe : J.papier, -0.54 + i * 0.215, 1.2, 0.02, { rx: 0.36, name: i % 2 ? 'dach' : 'dach2' });
    for (let i = 0; i < 5; i++) b.teil(quader(0.2, 0.16, 0.01), i % 2 ? J.papier : farbe, -0.44 + i * 0.22, 0.95, 0.47);
    ware(b);
  });
}

/** Marktplatz: Stände, überdachter Ziehbrunnen, Laternenkette, Karpfenfahnen */
const marktplatz: Bauer = (b) => {
  grundplatte(b, { rand: '#aaa598', flaeche: '#c9c2b0', kante: J.steinDunkel, fugen: '#b0a998', platten: 8 });
  // Gemüse: Rettiche, Kürbisse, Kaki
  yatai(b, -1.2, -1.15, 0, J.indigo, (u) => {
    for (let i = 0; i < 5; i++) u.teil(zylinder(0.03, 0.012, 0.26, 6), J.papier, -0.42 + i * 0.07, 0.56, -0.05, { rx: Math.PI / 2 - 0.2 });
    for (let i = 0; i < 5; i++) u.teil(kegel(0.035, 0.1, 5), J.bambusDunkel, -0.42 + i * 0.07, 0.6, -0.2, { rx: -Math.PI / 2 + 0.3, flach: true });
    for (let i = 0; i < 3; i++) u.teil(kugel(0.085, 8, 6), J.bambusDunkel, 0.05 + i * 0.17, 0.58, -0.08, { sy: 0.7, flach: true });
    for (let i = 0; i < 6; i++) u.teil(kugel(0.045, 6, 5), '#ee8a2e', 0.05 + (i % 3) * 0.1, 0.56 + Math.floor(i / 3) * 0.0, 0.12 + Math.floor(i / 3) * 0.09);
    tawara(u, 0.85, 0, 0.1, 0.3);
  });
  // Fisch vom Grill
  yatai(b, 1.2, -1.15, 0, J.rot, (u) => {
    u.teil(kasten(0.5, 0.08, 0.3, 0.01), J.tusche, -0.25, 0.56, 0);
    u.teil(quader(0.44, 0.012, 0.24), '#ff8a3a', -0.25, 0.6, 0, { leuchten: '#ff5a1a', keinSchatten: true });
    for (let i = 0; i < 4; i++) {
      u.teil(kugel(0.04, 6, 4), '#b8c4c8', -0.42 + i * 0.11, 0.64, 0, { sz: 2.6, sy: 0.5 });
      u.teil(zylinder(0.005, 0.005, 0.3, 4), J.bambus, -0.42 + i * 0.11, 0.63, 0, { rx: Math.PI / 2 });
    }
    u.teil(kasten(0.4, 0.03, 0.34, 0.008), J.stroh, 0.3, 0.54, 0);
    for (let i = 0; i < 3; i++) u.teil(kugel(0.05, 6, 4), i === 1 ? J.rot : '#b8c4c8', 0.2 + i * 0.1, 0.58, 0, { sz: 2.4, sy: 0.5 });
    u.licht(-0.25, 0.7, 0, 1.3);
  });
  // Töpferware und Tee
  yatai(b, -1.5, 0.55, Math.PI / 2, '#5f8a5a', (u) => {
    for (let i = 0; i < 4; i++) u.teil(zylinder(0.07, 0.045, 0.07, 9), i % 2 ? J.indigo : J.papier, -0.4 + i * 0.18, 0.565, 0.1);
    for (let i = 0; i < 3; i++) u.teil(zylinder(0.05, 0.06, 0.16, 8), [J.rotDunkel, J.indigo, J.steinDunkel][i]!, -0.3 + i * 0.2, 0.61, -0.14);
    u.teil(kugel(0.09, 8, 6), J.tusche, 0.38, 0.6, 0, { sy: 0.8, metall: true });
    u.teil(torus(0.07, 0.008), J.tusche, 0.38, 0.68, 0);
  });
  // Ziehbrunnen mit Dach und Eimer
  b.mit(0, BODEN, 0.05, 0, () => {
    for (const [kx, kz, kw, kd] of [[0, 0.36, 0.86, 0.14], [0, -0.36, 0.86, 0.14], [0.36, 0, 0.14, 0.86], [-0.36, 0, 0.14, 0.86]] as const) b.teil(kasten(kw, 0.42, kd, 0.03), J.stein, kx, 0.21, kz);
    b.teil(quader(0.6, 0.02, 0.6), J.wasser, 0, 0.34, 0, { glanz: true });
    b.teil(kasten(1.0, 0.06, 1.0, 0.02), J.steinDunkel, 0, 0.03, 0);
    for (const s of [-1, 1]) b.teil(quader(0.08, 1.45, 0.08), J.holzDunkel, s * 0.46, 0.72, 0);
    b.teil(quader(1.0, 0.07, 0.07), J.holzDunkel, 0, 1.4, 0);
    dach(b, 1.44, { w: 1.5, d: 1.15, h: 0.36, first: 0.7, zier: false, sparren: false });
    b.teil(zylinder(0.08, 0.08, 0.06, 10), J.holz, 0, 1.3, 0, { rx: Math.PI / 2 });
    pendelnd(
      b,
      0.1,
      1.28,
      0,
      (u) => {
        u.teil(zylinder(0.006, 0.006, 0.55, 4), J.stroh, 0, -0.27, 0);
        u.teil(zylinder(0.085, 0.07, 0.13, 8), J.holz, 0, -0.6, 0);
        u.teil(torus(0.08, 0.008), J.stroh, 0, -0.52, 0);
      },
      { winkel: 0.09, tempo: 1.6 },
    );
    b.teil(zylinder(0.08, 0.065, 0.12, 8), J.holz, -0.5, 0.48, 0.3);
    b.teil(zylinder(0.012, 0.012, 0.34, 5), J.bambus, -0.42, 0.5, 0.3, { rz: 1.2 });
  });
  // Laternenkette zwischen zwei Bambusmasten
  for (const s of [-1, 1]) b.teil(zylinder(0.025, 0.035, 2.4, 6), J.bambus, s * 2.1, BODEN + 1.2, -2.05);
  for (let i = 0; i < 9; i++) {
    const t = (i + 0.5) / 9;
    const lx = -2.1 + t * 4.2;
    const ly = BODEN + 2.36 - 0.38 * (1 - (2 * t - 1) * (2 * t - 1));
    b.teil(quader(0.48, 0.012, 0.012), J.tusche, lx, ly + 0.01, -2.05, { rz: (2 * t - 1) * 0.34, keinSchatten: true });
    chochin(b, lx, ly, -2.05, { farbe: i % 2 ? J.papier : J.rot, s: 0.75, fest: true, licht: i % 3 === 1 ? 1.5 : false });
  }
  koinobori(b, 2.0, BODEN, -0.55, 2.5);
  // Schirmmacher: Wagasa, einer dreht sich auf dem Ständer
  b.mit(1.55, BODEN, 0.75, 0, () => {
    b.teil(kasten(0.5, 0.06, 0.5, 0.015), J.holz, 0, 0.03, 0);
    b.teil(zylinder(0.014, 0.014, 0.9, 5), J.bambus, 0, 0.5, 0);
    drehend(
      b,
      0,
      0.92,
      0,
      (u) => {
        u.teil(kegel(0.46, 0.16, 12), J.rot, 0, 0.05, 0);
        for (let i = 0; i < 6; i++) u.teil(quader(0.9, 0.006, 0.012), J.papier, 0, 0.072, 0, { ry: (i * Math.PI) / 6, rz: 0, keinSchatten: true, sy: 1 });
      },
      { achse: 'y', tempo: 0.5 },
    );
    b.teil(kegel(0.07, 0.6, 8), J.indigo, 0.42, 0.3, -0.25, { rz: -0.25 });
    b.teil(kegel(0.07, 0.6, 8), '#5f8a5a', 0.3, 0.3, 0.3, { rz: -0.2, rx: 0.3 });
  });
  sakeFass(b, -0.2, BODEN, -1.85);
  sakeFass(b, 0.14, BODEN, -1.9);
  sakeFass(b, -0.03, BODEN + 0.31, -1.88, 0.92);
  tawaraStapel(b, -2.0, BODEN, -0.45, 0.2, 2);
  kleintier(b, 0.8, 1.35, 'hund', '#d99a55', { y0: BODEN, ry: -0.6, zweit: J.papier });
  steinlaterne(b, -0.85, 1.55);
  return { rauch: [V(0.95, BODEN + 0.95, -1.15)], hoehe: 2.6, anker: { tafel: { pos: [1.05, BODEN, 2.2], ry: -0.12 } } };
};

/** Corpshaus = Dojo mit Teeplatz: Trainingspuppe, Waffenständer, Trommel, roter Schirm über der Teebank */
const corpshaus: Bauer = (b) => {
  platz(b);
  b.teil(quader(1.2, 0.014, 1.2), J.kies, 0, BODEN + 0.008, 1.55, { keinSchatten: true });
  const h = holzhaus(b, { w: 3.3, d: 1.9, z: -0.7, h: 1.2, brett: J.holz, dachH: 1.3, first: 2.0, engawa: true, tuerW: 1.15, noren: J.indigo, fensterX: [-1.2, 1.2], zier: 'onigawara' });
  for (const s of [-1, 1]) b.teil(giebel(1.0, 0.46, 0.03), J.putz, s * 1.08, BODEN + 1.84, -0.7, { ry: Math.PI / 2 });
  for (const s of [-1, 1]) chochin(b, s * 0.78, BODEN + 1.2, 0.62, { farbe: J.rot, s: 0.85 });
  pfostenSchild(b, 'DOJO', -1.75, 1.72, 0.7, 0.86, { grund: J.holzDunkel, schrift: J.gold });
  // Trommel (Taiko) auf der Veranda
  b.mit(1.3, BODEN + 0.14, 0.5, 0.3, () => {
    for (const s of [-1, 1]) b.teil(quader(0.04, 0.3, 0.3), J.holzDunkel, s * 0.16, 0.15, 0, { rz: s * 0.2 });
    b.teil(zylinder(0.2, 0.2, 0.3, 12), J.rotDunkel, 0, 0.42, 0, { rz: Math.PI / 2, sy: 1 });
    for (const s of [-1, 1]) b.teil(zylinder(0.19, 0.19, 0.012, 12), J.papier, s * 0.153, 0.42, 0, { rz: Math.PI / 2 });
  });
  // Trainingspuppe mit schwingenden Armen, Strohziel, Waffenständer
  b.mit(-1.45, BODEN, 1.0, 0, () => {
    b.teil(kasten(0.34, 0.06, 0.34, 0.015), J.holzDunkel, 0, 0.03, 0);
    b.teil(zylinder(0.07, 0.08, 1.0, 8), J.holzHell, 0, 0.55, 0);
    pendelnd(
      b,
      0,
      0.7,
      0,
      (u) => {
        u.teil(zylinder(0.025, 0.025, 0.5, 6), J.holz, 0, 0.1, 0.1, { rx: Math.PI / 2 - 0.2, ry: 0.5 });
        u.teil(zylinder(0.025, 0.025, 0.5, 6), J.holz, 0, -0.08, 0.1, { rx: Math.PI / 2 + 0.2, ry: -0.5 });
        u.teil(zylinder(0.075, 0.075, 0.06, 8), J.holz, 0, 0, 0);
      },
      { achse: 'y', winkel: 0.6, tempo: 2.2 },
    );
  });
  b.mit(-2.0, BODEN, 0.35, 0, () => {
    b.teil(zylinder(0.05, 0.06, 0.9, 6), J.holz, 0, 0.45, 0);
    b.teil(zylinder(0.11, 0.11, 0.4, 9), J.stroh, 0, 0.75, 0);
    for (const yy of [0.62, 0.75, 0.88]) b.teil(zylinder(0.116, 0.116, 0.02, 9), dunkler(J.stroh, 0.14), 0, yy, 0);
  });
  b.mit(-0.75, BODEN, 1.5, 0, () => {
    for (const s of [-1, 1]) b.teil(quader(0.05, 0.7, 0.05), J.holzDunkel, s * 0.3, 0.35, 0);
    for (const yy of [0.3, 0.62]) b.teil(quader(0.66, 0.04, 0.04), J.holzDunkel, 0, yy, 0);
    for (let i = 0; i < 4; i++) b.teil(zylinder(0.012, 0.012, 1.05 - (i % 2) * 0.3, 5), i < 2 ? J.holzHell : J.holz, -0.2 + i * 0.13, 0.5 - (i % 2) * 0.12, 0.04, { rx: 0.1 });
    for (let i = 0; i < 2; i++) b.teil(kegel(0.02, 0.12, 4), '#c8cdd2', -0.2 + i * 0.26, 1.08, 0.095, { metall: true });
  });
  // Teeplatz: großer roter Schirm, Bank mit rotem Filz, Kessel über Glut
  b.mit(1.5, BODEN, 1.1, 0, () => {
    b.teil(zylinder(0.02, 0.025, 1.5, 6), J.bambus, 0.42, 0.75, -0.3);
    b.teil(kegel(0.68, 0.2, 12), J.rot, 0.42, 1.52, -0.3, { name: 'dach2' });
    b.teil(zylinder(0.68, 0.68, 0.012, 12), J.rotDunkel, 0.42, 1.42, -0.3);
    b.teil(kasten(0.85, 0.05, 0.34, 0.012), J.rot, 0, 0.3, 0);
    for (const s of [-1, 1]) b.teil(kasten(0.06, 0.28, 0.3, 0.01), J.holzDunkel, s * 0.34, 0.14, 0);
    b.teil(zylinder(0.14, 0.14, 0.012, 10), J.tusche, -0.1, 0.335, 0);
    b.teil(kugel(0.055, 8, 6), J.steinDunkel, -0.13, 0.38, 0, { metall: true });
    for (const s of [-1, 1]) b.teil(zylinder(0.03, 0.022, 0.04, 7), J.papier, -0.02 + s * 0.0 + 0.05, 0.36, s * 0.05);
    b.teil(zylinder(0.13, 0.1, 0.16, 8), J.steinDunkel, -0.55, 0.08, 0.35);
    b.teil(zylinder(0.1, 0.1, 0.012, 8), '#ff8a3a', -0.55, 0.165, 0.35, { leuchten: '#ff5a1a' });
    b.teil(kugel(0.09, 8, 6), J.tusche, -0.55, 0.26, 0.35, { sy: 0.85, metall: true });
    b.licht(-0.55, 0.3, 0.35, 1.2);
  });
  nobori(b, 2.12, BODEN, -0.2, J.indigo, { h: 2.1, ry: 0.2 });
  nobori(b, -2.15, BODEN, -1.2, J.rot, { h: 2.1, ry: -0.4 });
  return { rauch: [V(0.95, BODEN + 0.5, 1.45), h.schlot], hoehe: h.hoehe };
};

/** Bank = Kura: feuerfester Speicher des Geldwechslers mit Namako-Mauer, schweren Türen, Waage und Goldkiste */
const bank: Bauer = (b) => {
  platz(b, J.kies);
  const cz = -0.5;
  b.mit(0, 0, cz, 0, () => {
    b.teil(kasten(2.8, 0.14, 2.4, 0.03), J.stein, 0, BODEN + 0.07, 0);
    b.teil(kasten(2.5, 2.1, 2.1, 0.07), J.putz, 0, BODEN + 1.19, 0);
    // Namako-Mauer: dunkle Platten mit weißen Kreuzfugen
    b.teil(kasten(2.56, 0.78, 2.16, 0.02), J.ziegelDunkel, 0, BODEN + 0.53, 0);
    for (let i = 0; i < 9; i++)
      for (const r of [-1, 1]) {
        const lx = -1.12 + i * 0.28;
        if (Math.abs(lx) > 0.5) b.teil(quader(0.03, 1.0, 0.012), J.putz, lx, BODEN + 0.53, 1.085, { rz: r * 0.785, keinSchatten: true });
      }
    for (const s of [-1, 1]) for (let i = 0; i < 7; i++) for (const r of [-1, 1]) b.teil(quader(0.012, 1.0, 0.03), J.putz, s * 1.285, BODEN + 0.53, -0.84 + i * 0.28, { rx: r * 0.785, keinSchatten: true });
    b.teil(kasten(2.6, 0.07, 2.2, 0.02), J.putz, 0, BODEN + 0.94, 0);
    b.teil(kasten(2.6, 0.12, 2.2, 0.02), J.stein, 0, BODEN + 0.2, 0);
    // Tor: gestufte Flügel stehen offen, innen schimmert Gold
    b.teil(kasten(0.9, 1.22, 0.1, 0.015), J.putz, 0, BODEN + 0.75, 1.04);
    b.teil(quader(0.64, 1.02, 0.03), J.tusche, 0, BODEN + 0.66, 1.09);
    b.teil(quader(0.5, 0.5, 0.02), J.gold, 0, BODEN + 0.42, 1.1, { leuchten: '#c98a1a' });
    for (let i = 0; i < 3; i++) b.teil(quader(0.5, 0.02, 0.03), J.tusche, 0, BODEN + 0.3 + i * 0.13, 1.105, { keinSchatten: true });
    for (const s of [-1, 1])
      b.mit(s * 0.34, BODEN + 0.15, 1.1, s * 1.15, () => {
        b.teil(kasten(0.34, 1.04, 0.1, 0.01), J.tusche, s * 0.17, 0.52, 0.02);
        b.teil(kasten(0.28, 0.96, 0.05, 0.01), J.ziegelDunkel, s * 0.17, 0.52, 0.08);
        for (const yy of [0.25, 0.52, 0.8]) b.teil(kugel(0.025, 6, 5), J.gold, s * 0.28, yy, 0.115, { metall: true });
      });
    b.teil(kasten(1.1, 0.08, 0.34, 0.02), J.steinHell, 0, BODEN + 0.18, 1.2);
    b.teil(kasten(1.3, 0.08, 0.3, 0.02), J.stein, 0, BODEN + 0.04, 1.36);
    // Fenster mit dicken Läden und Eisenstäben
    for (const fx of [-0.72, 0.72]) {
      b.teil(kasten(0.44, 0.48, 0.07, 0.015), J.putz, fx, BODEN + 1.62, 1.05);
      fenster(b, fx, BODEN + 1.62, 1.07, 0, { w: 0.26, h: 0.3, rahmen: J.tusche });
      for (let i = -1; i <= 1; i++) b.teil(quader(0.018, 0.32, 0.018), J.tusche, fx + i * 0.075, BODEN + 1.62, 1.125);
      for (const s of [-1, 1]) b.teil(kasten(0.16, 0.36, 0.07, 0.01), J.tusche, fx + s * 0.27, BODEN + 1.62, 1.12, { ry: -s * 0.7 });
    }
    for (const s of [-1, 1]) fenster(b, s * 1.27, BODEN + 1.62, 0, (s * Math.PI) / 2, { w: 0.26, h: 0.3, rahmen: J.tusche });
    b.teil(zylinder(0.16, 0.16, 0.02, 14), J.gold, 0, BODEN + 1.72, 1.06, { rx: Math.PI / 2, metall: true });
    b.teil(quader(0.09, 0.09, 0.03), J.putz, 0, BODEN + 1.72, 1.065);
    b.teil(kasten(2.74, 0.14, 2.34, 0.03), J.putz, 0, BODEN + 2.26, 0);
    dach(b, BODEN + 2.33, { w: 3.2, d: 2.85, h: 0.95, first: 2.2, zier: 'onigawara' });
    for (const s of [-1, 1]) b.teil(giebel(1.3, 0.56, 0.03), J.putz, s * 1.2, BODEN + 2.6, 0, { ry: Math.PI / 2 });
    for (const s of [-1, 1]) chochin(b, s * 0.66, BODEN + 1.42, 1.22, { farbe: J.papier, s: 0.8 });
    b.teil(quader(0.04, 0.04, 0.5), J.holzDunkel, -1.2, BODEN + 1.9, 1.28);
  });
  // Zeichen des Geldwechslers: hölzernes Gewicht (Fundo) am Ausleger
  pendelnd(
    b,
    -1.2,
    BODEN + 1.88,
    1.0,
    (u) => {
      u.teil(zylinder(0.006, 0.006, 0.1, 4), J.tusche, 0, -0.05, 0);
      for (const yy of [-0.2, -0.44]) u.teil(zylinder(0.15, 0.15, 0.04, 12), J.holzHell, 0, yy, 0, { rx: Math.PI / 2 });
      u.teil(kasten(0.16, 0.2, 0.04, 0.01), J.holzHell, 0, -0.32, 0);
      u.teil(zylinder(0.07, 0.07, 0.05, 10), J.gold, 0, -0.32, 0, { rx: Math.PI / 2, metall: true });
    },
    { achse: 'z', winkel: 0.14, tempo: 1.3 },
  );
  // Wechseltisch mit Balkenwaage, Rechenbrett und Koban
  b.mit(1.45, BODEN, 1.3, -0.25, () => {
    b.teil(kasten(0.95, 0.05, 0.42, 0.012), J.holzHell, 0, 0.36, 0);
    for (const s of [-1, 1]) b.teil(kasten(0.05, 0.35, 0.38, 0.01), J.holz, s * 0.42, 0.175, 0);
    b.teil(kasten(0.14, 0.03, 0.12, 0.008), J.holzDunkel, -0.22, 0.4, 0);
    b.teil(zylinder(0.012, 0.016, 0.42, 6), J.gold, -0.22, 0.61, 0, { metall: true });
    pendelnd(
      b,
      -0.22,
      0.82,
      0,
      (u) => {
        u.teil(quader(0.46, 0.018, 0.018), J.gold, 0, 0, 0, { metall: true });
        for (const s of [-1, 1]) {
          u.teil(zylinder(0.003, 0.003, 0.2, 4), J.gold, s * 0.22, -0.1, 0, { metall: true });
          u.teil(zylinder(0.075, 0.05, 0.02, 10), J.gold, s * 0.22, -0.2, 0, { metall: true });
        }
        u.teil(zylinder(0.04, 0.04, 0.025, 8), J.gold, -0.22, -0.18, 0, { metall: true, sx: 0.7 });
      },
      { achse: 'z', winkel: 0.1, tempo: 0.9 },
    );
    b.teil(kasten(0.3, 0.025, 0.13, 0.006), J.holzDunkel, 0.2, 0.4, 0.08);
    for (let i = 0; i < 7; i++) b.teil(kugel(0.014, 5, 4), i % 3 ? J.holzHell : J.rot, 0.08 + i * 0.04, 0.418, 0.08 + (i % 2 ? 0.02 : -0.02));
    koban(b, 0.16, 0.385, -0.1, 5);
    koban(b, 0.3, 0.385, -0.08, 3);
  });
  // Tausend-Ryo-Kiste, Reisballen, Glückskatze mit winkender Pfote
  b.mit(0.72, BODEN, 1.62, 0.35, () => {
    b.teil(kasten(0.42, 0.24, 0.28, 0.015), J.holzDunkel, 0, 0.12, 0);
    for (const s of [-1, 1]) b.teil(quader(0.03, 0.25, 0.29), J.tusche, s * 0.15, 0.125, 0);
    b.teil(kasten(0.42, 0.04, 0.28, 0.012), J.holzDunkel, 0, 0.35, -0.16, { rx: -1.0 });
    b.teil(kasten(0.34, 0.04, 0.2, 0.012), J.gold, 0, 0.245, 0, { metall: true });
  });
  tawaraStapel(b, -1.72, BODEN, 1.2, Math.PI / 2 + 0.15, 3);
  b.mit(-0.82, BODEN, 1.2, 0.2, () => {
    b.teil(kasten(0.3, 0.2, 0.3, 0.02), J.stein, 0, 0.1, 0);
    b.teil(kugel(0.13, 10, 8), J.papier, 0, 0.32, 0, { sy: 1.15 });
    b.teil(kugel(0.1, 10, 8), J.papier, 0, 0.52, 0.01);
    for (const s of [-1, 1]) b.teil(kegel(0.035, 0.07, 4), J.papier, s * 0.06, 0.62, 0);
    b.teil(torus(0.085, 0.014), J.rot, 0, 0.43, 0.01, { rx: Math.PI / 2 });
    b.teil(kugel(0.025, 6, 5), J.gold, 0, 0.4, 0.1, { metall: true });
    for (const s of [-1, 1]) b.teil(kugel(0.012, 5, 4), J.tusche, s * 0.04, 0.54, 0.1);
    b.teil(zylinder(0.05, 0.05, 0.012, 8), J.gold, -0.06, 0.3, 0.125, { rx: Math.PI / 2, metall: true, sx: 0.65 });
    b.lebendig(
      0.11,
      0.42,
      0.03,
      (u) => {
        u.teil(kasten(0.05, 0.16, 0.06, 0.02), J.papier, 0, 0.08, 0);
        u.teil(kugel(0.035, 6, 5), J.papier, 0, 0.17, 0.01);
      },
      (obj, t) => void (obj.rotation.x = 0.25 + Math.sin(t * 3.2) * 0.4),
    );
  });
  steinlaterne(b, 2.1, 0.4);
  const schlot = rauchabzug(b, 0.55, BODEN + 3.36, cz);
  return { rauch: [schlot], hoehe: 3.9 };
};

/** Börse = Reisbörse: offene Handelshalle, Kurstafel mit Kerzen, Flaggenwinker auf dem Dach, Berge von Reisballen */
const boerse: Bauer = (b) => {
  platz(b, J.kies);
  const cz = -0.55;
  const yP = BODEN + 0.2;
  b.mit(0, 0, cz, 0, () => {
    b.teil(kasten(3.5, 0.2, 2.3, 0.03), J.stein, 0, BODEN + 0.1, 0);
    b.teil(kasten(3.4, 0.04, 2.2, 0.01), J.holzHell, 0, yP + 0.005, 0);
    // Rückwand und Seiten, vorn offen mit Pfeilern
    b.teil(kasten(3.1, 1.15, 0.1, 0.01), J.putzWarm, 0, yP + 0.575, -0.95);
    for (const s of [-1, 1]) b.teil(kasten(0.1, 1.15, 1.0, 0.01), J.putzWarm, s * 1.5, yP + 0.575, -0.45);
    for (const s of [-1, 1]) shoji(b, s * 1.56, yP + 0.62, -0.45, (s * Math.PI) / 2, 0.6, 0.5);
    for (const fx of [-1.0, 1.0]) shoji(b, fx, yP + 0.66, -1.01, Math.PI, 0.6, 0.46);
    for (let i = 0; i < 5; i++) for (const sz of [0.95, 0.05]) b.teil(quader(0.09, 1.15, 0.09), J.holzDunkel, -1.5 + i * 0.75, yP + 0.575, sz);
    b.teil(kasten(3.2, 0.09, 2.02, 0.01), J.holzDunkel, 0, yP + 1.16, 0);
    // Kurstafel an der Rückwand: Kerzen-Chart (hier wurde er erfunden)
    b.teil(kasten(1.7, 0.74, 0.04, 0.008), J.papier, 0, yP + 0.62, -0.88);
    b.teil(kasten(1.78, 0.05, 0.06, 0.008), J.holzDunkel, 0, yP + 1.0, -0.87);
    const kurs = [0.2, 0.3, 0.26, 0.38, 0.34, 0.46, 0.42, 0.55, 0.5];
    kurs.forEach((k, i) => {
      const rot = i % 3 === 2;
      b.teil(quader(0.012, 0.2, 0.01), J.tusche, -0.68 + i * 0.17, yP + 0.3 + k * 0.8, -0.855, { keinSchatten: true });
      b.teil(quader(0.08, 0.1 + (i % 2) * 0.04, 0.014), rot ? J.tusche : J.rot, -0.68 + i * 0.17, yP + 0.3 + k * 0.8, -0.853, { keinSchatten: true });
    });
    // Schreibpult des Maklers mit Rechenbrett
    b.teil(kasten(0.8, 0.26, 0.4, 0.015), J.holz, -0.8, yP + 0.15, 0.1);
    b.teil(kasten(0.34, 0.025, 0.14, 0.006), J.holzDunkel, -0.8, yP + 0.295, 0.12);
    for (let i = 0; i < 8; i++) b.teil(kugel(0.014, 5, 4), i % 3 ? J.holzHell : J.rot, -0.94 + i * 0.04, yP + 0.312, 0.12 + (i % 2 ? 0.025 : -0.025));
    tawaraStapel(b, 0.9, yP + 0.02, 0.2, Math.PI / 2, 2);
    dach(b, yP + 1.2, { w: 4.2, d: 3.0, h: 0.34, first: 2.4, tief: 1.5, name: 'dach2', schwung: 1.4 });
    // Obergeschoss mit Ausguck
    waende(b, 2.2, 0.72, 1.3, { y0: yP + 1.44, sockel: false });
    for (const fx of [-0.72, 0, 0.72]) shoji(b, fx, yP + 1.86, 0.67, 0, 0.44, 0.36);
    for (const s of [-1, 1]) shoji(b, s * 1.12, yP + 1.86, 0, (s * Math.PI) / 2, 0.5, 0.36);
    shoji(b, 0, yP + 1.86, -0.67, Math.PI, 0.6, 0.36);
    dach(b, yP + 2.16, { w: 3.1, d: 2.2, h: 0.85, first: 1.6, zier: 'onigawara' });
    schild(b, 'REISBÖRSE', 0, yP + 1.08, 1.02, 0, 1.3, 0.2, { grund: J.holzDunkel, schrift: J.gold, rahmen: J.gold });
    noren(b, -0.75, yP + 0.98, 1.02, 0, 1.3, 0.3, J.indigo, { streifen: 5 });
    noren(b, 0.95, yP + 0.98, 1.02, 0, 0.9, 0.3, J.indigo, { streifen: 4 });
    for (const s of [-1, 1]) chochin(b, s * 1.72, yP + 1.16, 1.12, { farbe: J.rot, s: 0.85 });
    // Flaggenwinker auf dem First: gibt die Kurse mit Fahnen weiter
    b.teil(kasten(0.6, 0.06, 0.5, 0.01), J.holz, 0.2, yP + 3.12, 0);
    for (const s of [-1, 1]) b.teil(quader(0.6, 0.03, 0.03), J.rot, 0.2, yP + 3.36, s * 0.24);
    for (const sx of [-0.08, 0.48]) for (const s of [-1, 1]) b.teil(quader(0.03, 0.24, 0.03), J.rot, sx, yP + 3.26, s * 0.24);
    b.teil(kasten(0.14, 0.26, 0.12, 0.03), J.indigo, 0.2, yP + 3.3, 0);
    b.teil(kugel(0.07, 8, 6), '#f0c8a0', 0.2, yP + 3.5, 0);
    b.teil(kegel(0.11, 0.07, 8), J.stroh, 0.2, yP + 3.58, 0);
    for (const s of [-1, 1])
      b.lebendig(
        0.2 + s * 0.08,
        yP + 3.38,
        0.02,
        (u) => {
          u.teil(zylinder(0.01, 0.01, 0.6, 4), J.bambus, 0, 0.3, 0);
          u.teil(quader(0.3, 0.2, 0.01), s < 0 ? J.rot : J.papier, s * 0.16, 0.5, 0);
        },
        (obj, t) => void (obj.rotation.z = -s * (0.75 + Math.sin(t * 2.6 + (s < 0 ? 0 : 1.6)) * 0.55)),
      );
  });
  for (let i = 0; i < 3; i++) b.teil(kasten(1.3 + (2 - i) * 0.2, 0.07 * (i + 1), 0.16, 0.012), i % 2 ? J.stein : J.steinHell, 0, BODEN + 0.035 * (i + 1), 0.95 - i * 0.14);
  tawaraStapel(b, -1.75, BODEN, 1.25, Math.PI / 2 + 0.1, 3);
  tawaraStapel(b, 1.8, BODEN, 1.3, Math.PI / 2 - 0.15, 3);
  tawara(b, 1.25, BODEN, 1.6, 0.6);
  // Preistäfelchen am Gestell, Messkasten (Masu)
  b.mit(-0.95, BODEN, 1.55, 0.1, () => {
    for (const s of [-1, 1]) b.teil(quader(0.04, 0.8, 0.04), J.holzDunkel, s * 0.34, 0.4, 0);
    b.teil(quader(0.76, 0.04, 0.04), J.holzDunkel, 0, 0.78, 0);
    wehend(
      b,
      0,
      0.76,
      0,
      (u) => {
        for (let i = 0; i < 4; i++) {
          u.teil(kasten(0.11, 0.26, 0.015, 0.005), J.holzHell, -0.24 + i * 0.16, -0.17, 0);
          u.teil(quader(0.03, 0.14, 0.018), J.tusche, -0.24 + i * 0.16, -0.17, 0, { keinSchatten: true });
        }
      },
      { staerke: 0.12, tempo: 2.0 },
    );
  });
  for (let i = 0; i < 2; i++) b.teil(kasten(0.18, 0.12, 0.18, 0.008), J.holzHell, 0.7 + i * 0.22, BODEN + 0.06, 1.55 + i * 0.08, { ry: i * 0.5 });
  const schlot = rauchabzug(b, -0.5, yP + 3.07, cz);
  return { rauch: [schlot], hoehe: 4.3 };
};

/** Einkaufsladen = Kaufmannshaus (Machiya): langes Noren, offene Auslage, Sake-Fässer, Zedernkugel */
const einkaufsladen: Bauer = (b) => {
  platz(b);
  b.teil(quader(3.4, 0.014, 0.9), J.kies, 0, BODEN + 0.008, 1.5, { keinSchatten: true });
  const h = holzhaus(b, { w: 3.2, d: 1.8, z: -0.6, h: 1.12, h2: 0.74, tuerX: -1.08, tuerW: 0.66, noren: J.indigo, fensterX: [], putz: J.putzWarm });
  const fz = 0.3;
  // offene Ladenfront: dunkle Öffnung, schräge Auslage
  b.teil(kasten(1.9, 0.78, 0.05, 0.008), J.tusche, 0.5, BODEN + 0.6, fz + 0.01);
  b.teil(kasten(1.96, 0.3, 0.5, 0.012), J.holz, 0.5, BODEN + 0.15, fz + 0.27);
  b.teil(kasten(1.9, 0.04, 0.5, 0.01), J.holzHell, 0.5, BODEN + 0.34, fz + 0.27, { rx: 0.22 });
  // Stoffballen, Fächer, Schalen
  [J.rot, J.indigo, J.gold, J.rosa, J.moos, J.papier, J.rotDunkel].forEach((f, i) => b.teil(zylinder(0.05, 0.05, 0.3, 7), f, -0.3 + i * 0.115, BODEN + 0.41, fz + 0.2, { rx: Math.PI / 2 - 0.22 }));
  for (let i = 0; i < 3; i++) {
    b.teil(zylinder(0.11, 0.11, 0.012, 9), [J.rot, J.papier, J.indigo][i]!, 0.72 + i * 0.26, BODEN + 0.45, fz + 0.16, { rx: Math.PI / 2 - 0.5 });
    b.teil(quader(0.012, 0.1, 0.012), J.bambus, 0.72 + i * 0.26, BODEN + 0.38, fz + 0.24, { rx: -0.5 });
    b.teil(zylinder(0.06, 0.04, 0.06, 8), i % 2 ? J.indigo : J.papier, 0.66 + i * 0.26, BODEN + 0.36, fz + 0.42);
  }
  noren(b, 0.5, BODEN + 1.02, fz + 0.1, 0, 1.9, 0.34, J.indigo, { streifen: 6 });
  schild(b, 'KAUFMANN', 0, BODEN + 1.88, 0.14, 0, 1.3, 0.22, { grund: J.holzHell, schrift: J.tusche, rahmen: J.holzDunkel });
  // Zedernkugel (Sugidama) und Laternen am Vordach
  pendelnd(
    b,
    -0.38,
    BODEN + 1.2,
    0.72,
    (u) => {
      u.teil(zylinder(0.006, 0.006, 0.1, 4), J.tusche, 0, -0.05, 0);
      u.teil(ikosaeder(0.13, 1), '#7c8a4c', 0, -0.22, 0, { flach: true });
    },
    { winkel: 0.12, tempo: 1.2 },
  );
  for (const lx of [-1.62, 1.62]) chochin(b, lx, BODEN + 1.2, 0.72, { farbe: J.rot, s: 0.85 });
  // Sake-Fässer, Gemüsekörbe, Schirme
  sakeFass(b, -1.95, BODEN, 0.75);
  sakeFass(b, -1.95, BODEN, 1.08);
  sakeFass(b, -1.95, BODEN + 0.31, 0.92, 0.94);
  for (const [kx, kz, f] of [[-0.55, 1.45, '#ee8a2e'], [-0.15, 1.6, J.bambusDunkel], [0.25, 1.45, J.rot]] as const) {
    b.teil(zylinder(0.16, 0.12, 0.14, 9), J.stroh, kx, BODEN + 0.07, kz);
    for (let i = 0; i < 5; i++) b.teil(kugel(0.05, 6, 5), f, kx + Math.cos(i * 1.3) * 0.07, BODEN + 0.16, kz + Math.sin(i * 1.3) * 0.07);
  }
  b.mit(1.9, BODEN, 1.1, 0, () => {
    b.teil(zylinder(0.16, 0.14, 0.4, 9), J.holz, 0, 0.2, 0);
    for (let i = 0; i < 3; i++) b.teil(kegel(0.06, 0.62, 8), [J.rot, J.indigo, J.papier][i]!, Math.cos(i * 2.1) * 0.06, 0.55, Math.sin(i * 2.1) * 0.06, { rz: Math.cos(i * 2.1) * 0.25, rx: -Math.sin(i * 2.1) * 0.25 });
  });
  kleintier(b, 1.2, 1.55, 'katze', '#d9a05a', { y0: BODEN, ry: -0.8, zweit: J.papier });
  // Windspiel
  pendelnd(
    b,
    1.0,
    BODEN + 1.2,
    0.74,
    (u) => {
      u.teil(zylinder(0.004, 0.004, 0.06, 4), J.tusche, 0, -0.03, 0);
      u.teil(halbkugel(0.045, 8), '#9fd4e0', 0, -0.1, 0, { glanz: true });
      u.teil(quader(0.03, 0.14, 0.004), J.papier, 0, -0.22, 0);
    },
    { winkel: 0.4, tempo: 2.4 },
  );
  return { rauch: [h.schlot], hoehe: h.hoehe };
};

/** Kirchturm = Uhren-Pagode: Steinsockel, Uhrgeschoss, offene Glockenstube mit Bronzeglocke, Sorin-Spitze */
const TURM = { tz: -0.45, uhrY: BODEN + 3.75, uhrHalb: 0.82, tuerZ: 0.87, lampeY: BODEN + 1.72 };
const kirchturm: Bauer = (b, _g, rnd) => {
  platz(b);
  trittsteine(b, 0.75);
  const tz = TURM.tz;
  let zeiger: ReturnType<typeof turmUhr> | undefined;
  b.mit(0, 0, tz, 0, () => {
    b.teil(dachGeo(2.4, 2.4, 1.9, 1.9, 0.5, 1.5, 0, 0.02), J.stein, 0, BODEN, 0);
    b.teil(kasten(2.22, 0.02, 2.22, 0.004), J.steinDunkel, 0, BODEN + 0.24, 0, { keinSchatten: true });
    const y1 = BODEN + 0.5;
    waende(b, 1.7, 1.75, 1.7, { y0: y1, sockel: false, brett: J.holzDunkel, balken: J.rot });
    eingang(b, 0, 0.86, 0, { w: 0.62, h: 0.84, y0: y1, holz: true });
    for (const s of [-1, 1]) shoji(b, s * 0.87, y1 + 1.15, 0, (s * Math.PI) / 2, 0.4, 0.5);
    for (const s of [-1, 1]) shoji(b, s * 0.5, y1 + 1.28, 0.87, 0, 0.26, 0.36, { spalten: 2, reihen: 2 });
    shoji(b, 0, y1 + 1.15, -0.87, Math.PI, 0.5, 0.5);
    dach(b, y1 + 1.75, { w: 2.85, d: 2.85, h: 0.48, first: 1.6, tief: 1.6, name: 'dach2', schwung: 1.5, ecke: 0.24 });
    // Uhrgeschoss
    waende(b, 1.56, 1.85, 1.56, { y0: BODEN + 2.7, sockel: false, balken: J.rot, felder: 2 });
    dach(b, BODEN + 4.55, { w: 2.6, d: 2.6, h: 0.42, first: 1.3, tief: 1.3, name: 'dach2', schwung: 1.5, ecke: 0.22 });
    // offene Glockenstube mit Geländer
    b.teil(kasten(1.5, 0.06, 1.5, 0.012), J.holz, 0, BODEN + 4.92, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(zylinder(0.055, 0.06, 1.0, 8), J.rot, sx * 0.52, BODEN + 5.42, sz * 0.52);
    for (const [lx, lz, lw, ld] of [[0, 0.7, 1.44, 0.035], [0, -0.7, 1.44, 0.035], [0.7, 0, 0.035, 1.44], [-0.7, 0, 0.035, 1.44]] as const) {
      b.teil(quader(lw, 0.035, ld), J.rot, lx, BODEN + 5.2, lz);
      b.teil(quader(lw, 0.025, ld), J.rot, lx, BODEN + 5.08, lz);
    }
    for (const sx of [-0.7, 0, 0.7]) for (const sz of [-0.7, 0.7]) b.teil(quader(0.04, 0.26, 0.04), J.rot, sx, BODEN + 5.07, sz);
    for (const sz of [-0.7, 0, 0.7]) for (const sx of [-0.7, 0.7]) b.teil(quader(0.04, 0.26, 0.04), J.rot, sx, BODEN + 5.07, sz);
    b.teil(kasten(1.26, 0.09, 1.26, 0.012), J.rotDunkel, 0, BODEN + 5.92, 0);
    pendelnd(
      b,
      0,
      BODEN + 5.88,
      0,
      (u) => {
        u.teil(zylinder(0.012, 0.012, 0.12, 4), J.tusche, 0, -0.06, 0);
        u.teil(halbkugel(0.2, 12), '#5f7a6a', 0, -0.26, 0, { metall: true });
        u.teil(zylinder(0.2, 0.26, 0.4, 12), '#5f7a6a', 0, -0.46, 0, { metall: true });
        u.teil(zylinder(0.27, 0.27, 0.03, 12), J.gold, 0, -0.66, 0, { metall: true });
      },
      { winkel: 0.14, tempo: 1.0 },
    );
    dach(b, BODEN + 5.97, { w: 2.45, d: 2.45, h: 1.0, first: 0.07, tief: 0.07, schwung: 2.0, ecke: 0.24 });
    // Sorin
    b.teil(zylinder(0.09, 0.13, 0.12, 8), J.ziegelDunkel, 0, BODEN + 7.02, 0);
    b.teil(zylinder(0.022, 0.028, 1.4, 6), J.gold, 0, BODEN + 7.75, 0, { metall: true });
    for (let i = 0; i < 6; i++) b.teil(torus(0.12 - i * 0.013, 0.018), J.gold, 0, BODEN + 7.3 + i * 0.15, 0, { rx: Math.PI / 2, metall: true });
    b.teil(kugel(0.06, 8, 6), J.gold, 0, BODEN + 8.5, 0, { metall: true, sy: 1.6 });
    // Windglöckchen an zwei Ecken
    for (const s of [-1, 1])
      pendelnd(
        b,
        s * 1.4,
        y1 + 1.86,
        1.4,
        (u) => {
          u.teil(zylinder(0.004, 0.004, 0.08, 4), J.gold, 0, -0.04, 0);
          u.teil(zylinder(0.028, 0.045, 0.07, 6), J.gold, 0, -0.11, 0, { metall: true });
          u.teil(quader(0.035, 0.1, 0.004), J.gold, 0, -0.22, 0);
        },
        { winkel: 0.35, tempo: 2.0 },
      );
    for (const s of [-1, 1]) chochin(b, s * 0.6, y1 + 1.02, 1.0, { farbe: J.rot, s: 0.8 });
    // Kraniche kreisen um die Spitze
    kreisend(
      b,
      0,
      BODEN + 7.4,
      0,
      1.9,
      (u) => {
        vogel(u, J.papier, 1.2);
        u.mit(-0.5, 0.2, 0.5, 0.2, () => vogel(u, J.papier, 1.0));
      },
      { tempo: 0.4, hub: 0.3, neigung: 0.1 },
    );
  });
  zeiger = turmUhr(b, { tz, y: TURM.uhrY, halb: TURM.uhrHalb - 0.04, grund: J.papier, schrift: J.tusche, rahmen: J.gold, ziffern: 'striche' });
  zen(b, -1.55, 1.2, 1.25, 1.05);
  steinlaterne(b, 0.62, 1.45);
  steinlaterne(b, -0.62, 1.45);
  kirsche(b, 1.85, 0.95, rnd, { y0: BODEN, s: 0.78, wirbel: true });
  return { rauch: [V(0.3, BODEN + 5.3, tz)], hoehe: 8.8, zeiger, anker: { turm: TURM } };
};

/** Zahnrad für die Karakuri-Werkstatt (liegt in der x/y-Ebene, Achse z) */
function zahnrad(u: Bausatz, r: number, zaehne: number, farbe: string) {
  u.teil(zylinder(r, r, 0.06, 16), farbe, 0, 0, 0, { rx: Math.PI / 2 });
  for (let i = 0; i < zaehne; i++) {
    const a = (i * TAU) / zaehne;
    u.teil(quader(r * 0.22, r * 0.26, 0.06), farbe, Math.cos(a) * r * 1.06, Math.sin(a) * r * 1.06, 0, { rz: a + Math.PI / 2 });
  }
  u.teil(zylinder(r * 0.28, r * 0.28, 0.1, 8), J.holzDunkel, 0, 0, 0, { rx: Math.PI / 2 });
  for (let i = 0; i < 4; i++) u.teil(zylinder(r * 0.16, r * 0.16, 0.065, 6), J.holzDunkel, Math.cos(i * 1.571 + 0.78) * r * 0.6, Math.sin(i * 1.571 + 0.78) * r * 0.6, 0, { rx: Math.PI / 2 });
}

/** Codehaus = Karakuri-Werkstatt: Zahnräder an der Fassade, Wasserrad, Teeträger-Automat auf Schienen, Turmuhr-Werk */
const codehaus: Bauer = (b) => {
  platz(b);
  trittsteine(b, 0.6, -1.05);
  const h = holzhaus(b, { w: 2.5, d: 1.8, x: -0.5, z: -0.6, h: 1.1, h2: 0.74, brett: J.holz, putz: J.putzWarm, tuerX: -0.55, tuerW: 0.66, noren: J.rotDunkel, fensterX: [0.6], abzug: false });
  // Räderwerk am Obergeschoss
  const gy = BODEN + 1.72;
  drehend(b, -0.86, gy, 0.16, (u) => zahnrad(u, 0.27, 10, J.holzHell), { tempo: 0.7 });
  drehend(b, -0.37, gy + 0.12, 0.16, (u) => zahnrad(u, 0.17, 6, J.gold), { tempo: -0.7 * (10 / 6) });
  schild(b, 'KARAKURI', 0.25, gy, 0.15, 0, 0.9, 0.2, { grund: J.holzDunkel, schrift: J.gold, rahmen: J.gold });
  // Wetterhahn-Automat auf dem First
  b.teil(zylinder(0.015, 0.02, 0.5, 5), J.tusche, -0.5, h.hoehe + 0.1, -0.6);
  drehend(
    b,
    -0.5,
    h.hoehe + 0.36,
    -0.6,
    (u) => {
      u.teil(quader(0.5, 0.02, 0.02), J.gold, 0, 0, 0, { metall: true });
      u.teil(kegel(0.05, 0.14, 4), J.gold, 0.28, 0, 0, { rz: -Math.PI / 2, metall: true });
      u.teil(kasten(0.14, 0.14, 0.012, 0.004), J.gold, -0.22, 0.03, 0, { metall: true });
      u.teil(kugel(0.045, 6, 5), J.gold, 0, 0.05, 0, { metall: true });
    },
    { achse: 'y', tempo: 0.9 },
  );
  // Schmiede-Esse an der Rückseite
  b.teil(kasten(0.4, 2.5, 0.4, 0.03), J.stein, 0.55, BODEN + 1.25, -1.45);
  b.teil(kasten(0.48, 0.08, 0.48, 0.02), J.steinDunkel, 0.55, BODEN + 2.5, -1.45);
  // Wasserrad mit Zulauf aus Bambus
  b.teil(kasten(0.46, 0.1, 2.9, 0.02), J.steinDunkel, 1.6, BODEN + 0.03, -0.55);
  b.teil(quader(0.34, 0.02, 2.8), J.wasser, 1.6, BODEN + 0.085, -0.55, { glanz: true, keinSchatten: true });
  for (const s of [-1, 1]) {
    b.teil(quader(0.07, 0.95, 0.07), J.holzDunkel, 1.6 + s * 0.02, BODEN + 0.47, -0.55 + s * 0.24);
    b.teil(quader(0.07, 0.9, 0.07), J.holzDunkel, 1.6, BODEN + 0.45, -0.55 + s * 0.24, { rz: 0.5 });
  }
  drehend(
    b,
    1.6,
    BODEN + 0.9,
    -0.55,
    (u) => {
      for (const s of [-1, 1]) u.teil(torus(0.7, 0.035), J.holz, 0, 0, s * 0.13);
      for (let i = 0; i < 10; i++) {
        const a = (i * TAU) / 10;
        u.teil(kasten(0.2, 0.03, 0.3, 0.005), J.holzHell, Math.cos(a) * 0.68, Math.sin(a) * 0.68, 0, { rz: a });
        if (i % 2 === 0) u.teil(quader(1.36, 0.035, 0.035), J.holz, 0, 0, 0, { rz: a });
      }
      u.teil(zylinder(0.07, 0.07, 0.56, 8), J.holz, 0, 0, 0, { rx: Math.PI / 2 });
    },
    { tempo: 0.6 },
  );
  b.teil(zylinder(0.035, 0.035, 0.9, 6), J.bambus, 2.02, BODEN + 1.72, -0.55, { rz: 1.25 });
  b.teil(quader(0.03, 1.72, 0.03), J.bambusDunkel, 2.38, BODEN + 0.86, -0.55);
  pulsierend(b, 1.62, BODEN + 1.6, -0.55, (u) => u.teil(quader(0.035, 0.24, 0.035), '#bfe3ee', 0, -0.12, 0, { transparent: 0.75, keinSchatten: true }), { von: 0.7, bis: 1.25, tempo: 7, nurY: true });
  // Karakuri: der Teeträger fährt auf seiner Schiene hin und her
  for (const s of [-1, 1]) b.teil(quader(1.9, 0.02, 0.025), J.holzDunkel, 0.1, BODEN + 0.01, 1.5 + s * 0.09);
  for (let i = 0; i < 8; i++) b.teil(quader(0.04, 0.012, 0.26), J.holz, -0.75 + i * 0.245, BODEN + 0.006, 1.5, { keinSchatten: true });
  pendler(
    b,
    0.1,
    BODEN + 0.02,
    1.5,
    1.55,
    (u) => {
      u.teil(kegel(0.15, 0.3, 8), J.rot, 0, 0.15, 0);
      u.teil(kasten(0.2, 0.14, 0.15, 0.03), J.rot, 0, 0.32, 0);
      u.teil(kugel(0.085, 8, 6), J.papier, 0, 0.48, 0);
      u.teil(halbkugel(0.09, 8), J.tusche, -0.008, 0.49, 0);
      u.teil(kugel(0.035, 6, 5), J.tusche, -0.02, 0.6, 0);
      u.teil(kasten(0.16, 0.012, 0.16, 0.004), J.tusche, 0.15, 0.3, 0);
      u.teil(zylinder(0.03, 0.022, 0.04, 6), J.papier, 0.15, 0.33, 0);
    },
    { tempo: 0.22 },
  );
  // Japanische Turmuhr (Wadokei) auf dem Pyramidenständer – der Waagbalken schwingt
  b.mit(-1.85, BODEN, 1.15, 0.3, () => {
    b.teil(dachGeo(0.5, 0.5, 0.26, 0.26, 0.7, 1.0, 0, 0.02), J.holzDunkel, 0, 0.02, 0);
    b.teil(kasten(0.26, 0.32, 0.22, 0.012), J.gold, 0, 0.88, 0, { metall: true });
    b.teil(zylinder(0.095, 0.095, 0.012, 14), J.papier, 0, 0.88, 0.115, { rx: Math.PI / 2 });
    b.teil(quader(0.012, 0.08, 0.008), J.tusche, 0, 0.91, 0.125);
    b.teil(quader(0.055, 0.012, 0.008), J.tusche, 0.02, 0.88, 0.125);
    b.teil(halbkugel(0.07, 8), J.gold, 0, 1.12, 0, { metall: true });
    pendelnd(
      b,
      0,
      1.08,
      0,
      (u) => {
        u.teil(quader(0.44, 0.014, 0.014), J.tusche, 0, 0, 0);
        for (const s of [-1, 1]) u.teil(kasten(0.04, 0.06, 0.04, 0.008), J.tusche, s * 0.19, -0.035, 0);
      },
      { achse: 'y', winkel: 0.7, tempo: 3.2 },
    );
  });
  // Werkbank mit Rohlingen
  b.mit(0.75, BODEN, 0.75, 0.1, () => {
    b.teil(kasten(0.8, 0.05, 0.36, 0.01), J.holzHell, 0, 0.36, 0);
    for (const s of [-1, 1]) b.teil(quader(0.05, 0.36, 0.3), J.holz, s * 0.34, 0.18, 0);
    for (let i = 0; i < 3; i++) b.teil(zylinder(0.1 - i * 0.02, 0.1 - i * 0.02, 0.03, 10), J.holzHell, -0.2, 0.4 + i * 0.03, 0);
    b.teil(zylinder(0.07, 0.07, 0.03, 8), J.gold, 0.08, 0.4, 0.05, { metall: true });
    b.teil(quader(0.2, 0.02, 0.03), J.tusche, 0.24, 0.395, -0.06, { ry: 0.5 });
    b.teil(kasten(0.1, 0.05, 0.05, 0.01), J.holz, 0.3, 0.41, 0.08);
  });
  chochin(b, 0.3, BODEN + 1.18, 0.66, { farbe: J.papier, s: 0.8 });
  return { rauch: [V(0.55, BODEN + 2.62, -1.45)], hoehe: h.hoehe + 0.5 };
};

/** Atelier = Werkstatt für Holzschnitt und Kalligrafie: Strohdach, Mondfenster, Drucke an der Leine, Stellschirm */
const atelier: Bauer = (b) => {
  platz(b);
  trittsteine(b, 0.75, 0.95);
  const h = holzhaus(b, { w: 2.7, d: 1.8, x: 0.2, z: -0.6, h: 1.2, dachFarbe: J.stroh, dachH: 1.35, first: 1.4, putz: J.putzWarm, tuerX: 0.75, tuerW: 0.7, noren: J.papier, fensterX: [], engawa: true, zier: false });
  // Firstbambus auf dem Strohdach
  for (const s of [-0.5, 0, 0.5]) b.teil(zylinder(0.03, 0.03, 0.34, 5), J.bambus, 0.2 + s, BODEN + 2.62, -0.6, { rx: Math.PI / 2 });
  // Mondfenster mit Bambusgitter
  fenster(b, -0.45, BODEN + 0.72, 0.32, 0, { rund: true, w: 0.72, rahmen: J.holzDunkel });
  for (const s of [-0.14, 0.14]) b.teil(zylinder(0.012, 0.012, 0.66, 5), J.bambus, -0.45 + s, BODEN + 0.72, 0.37);
  b.teil(zylinder(0.012, 0.012, 0.66, 5), J.bambus, -0.45, BODEN + 0.66, 0.375, { rz: Math.PI / 2 });
  schild(b, 'HOLZSCHNITT', 0.2, BODEN + 1.42, 0.82, 0, 1.2, 0.18, { grund: J.holzHell, schrift: J.tusche, rahmen: J.holzDunkel });
  chochin(b, 1.5, BODEN + 1.3, 0.62, { farbe: J.papier, s: 0.8 });
  // Drucke trocknen an der Leine: Welle, rote Sonne, der Berg
  for (const lx of [-2.1, -0.75]) b.teil(zylinder(0.02, 0.026, 1.3, 5), J.bambus, lx, BODEN + 0.65, 1.35);
  b.teil(zylinder(0.006, 0.006, 1.35, 4), J.tusche, -1.42, BODEN + 1.24, 1.35, { rz: Math.PI / 2 });
  wehend(
    b,
    -1.42,
    BODEN + 1.24,
    1.35,
    (u) => {
      for (let i = 0; i < 3; i++) u.teil(quader(0.32, 0.44, 0.01), J.papier, -0.42 + i * 0.42, -0.24, 0);
      // Welle
      u.teil(quader(0.3, 0.16, 0.014), J.indigo, -0.42, -0.36, 0);
      u.teil(zylinder(0.09, 0.09, 0.014, 10), J.indigo, -0.47, -0.24, 0, { rx: Math.PI / 2 });
      // Sonne
      u.teil(zylinder(0.1, 0.1, 0.014, 12), J.rot, 0, -0.2, 0, { rx: Math.PI / 2 });
      u.teil(quader(0.3, 0.05, 0.014), J.rot, 0, -0.41, 0);
      // Berg
      u.teil(giebel(0.28, 0.2, 0.014), J.indigo, 0.42, -0.42, 0);
      u.teil(quader(0.3, 0.04, 0.014), J.rot, 0.42, -0.06, 0);
    },
    { staerke: 0.13, tempo: 1.4 },
  );
  // Drucktisch: Holzstock, Reiber, Farbschalen
  b.mit(-1.35, BODEN, 0.55, 0, () => {
    b.teil(kasten(0.9, 0.05, 0.42, 0.01), J.holzHell, 0, 0.3, 0);
    for (const s of [-1, 1]) b.teil(quader(0.05, 0.3, 0.36), J.holz, s * 0.38, 0.15, 0);
    b.teil(kasten(0.3, 0.035, 0.22, 0.006), J.holzDunkel, -0.2, 0.345, 0);
    for (let i = 0; i < 4; i++) b.teil(quader(0.24, 0.006, 0.012), J.holzHell, -0.2, 0.365, -0.07 + i * 0.045, { ry: 0.2, keinSchatten: true });
    b.teil(zylinder(0.06, 0.06, 0.025, 10), J.bambus, 0.08, 0.34, 0.08);
    [J.rot, J.indigo, J.gold, J.moos].forEach((f, i) => {
      b.teil(zylinder(0.045, 0.03, 0.03, 8), J.papier, 0.2 + (i % 2) * 0.12, 0.34, -0.12 + Math.floor(i / 2) * 0.12);
      b.teil(zylinder(0.035, 0.035, 0.006, 8), f, 0.2 + (i % 2) * 0.12, 0.357, -0.12 + Math.floor(i / 2) * 0.12);
    });
  });
  // Pinselständer: große Kalligrafie-Pinsel baumeln
  b.mit(1.9, BODEN, 0.3, -0.4, () => {
    for (const s of [-1, 1]) b.teil(quader(0.04, 0.95, 0.04), J.holzDunkel, s * 0.3, 0.47, 0);
    b.teil(quader(0.7, 0.04, 0.04), J.holzDunkel, 0, 0.93, 0);
    b.teil(kasten(0.72, 0.05, 0.2, 0.01), J.holzDunkel, 0, 0.025, 0);
    wehend(
      b,
      0,
      0.91,
      0,
      (u) => {
        for (let i = 0; i < 4; i++) {
          const l = 0.34 + (i % 2) * 0.12;
          u.teil(zylinder(0.016 + (i % 2) * 0.006, 0.016 + (i % 2) * 0.006, l, 6), J.bambus, -0.2 + i * 0.135, -l / 2 - 0.03, 0);
          u.teil(kegel(0.03 + (i % 2) * 0.012, 0.14, 6), J.tusche, -0.2 + i * 0.135, -l - 0.1, 0, { rz: Math.PI });
        }
      },
      { staerke: 0.1, tempo: 1.8 },
    );
  });
  // Stellschirm (Byobu) mit Kiefer auf Goldgrund
  b.mit(1.55, BODEN, 1.3, -0.3, () => {
    for (let i = 0; i < 4; i++) {
      const a = i % 2 ? 0.45 : -0.45;
      const px = -0.42 + i * 0.28;
      b.teil(kasten(0.31, 0.74, 0.025, 0.005), J.tusche, px, 0.38, i % 2 ? 0.0 : 0.0, { ry: a });
      b.teil(quader(0.27, 0.68, 0.03), J.gold, px, 0.38, 0, { ry: a });
      b.teil(quader(0.03, 0.4 - i * 0.05, 0.034), J.holzDunkel, px + 0.04, 0.26, 0, { ry: a, rz: 0.2 - i * 0.12 });
      b.teil(kugel(0.07, 6, 4), J.bambusDunkel, px - 0.02, 0.52 - (i % 2) * 0.1, 0.012, { ry: a, sz: 0.3, sx: 1.5, sy: 0.6, flach: true });
    }
  });
  // großes Blatt mit kräftigem Pinselstrich (Enso), Tuschstein
  b.mit(0.0, BODEN, 1.5, 0.15, () => {
    b.teil(quader(0.7, 0.008, 0.5), J.papier, 0, 0.008, 0, { keinSchatten: true });
    b.teil(torus(0.15, 0.028), J.tusche, 0, 0.016, 0, { rx: Math.PI / 2, sy: 1, keinSchatten: true });
    b.teil(kasten(0.14, 0.04, 0.1, 0.01), J.tusche, 0.46, 0.02, 0.1);
    b.teil(zylinder(0.014, 0.014, 0.3, 5), J.bambus, 0.46, 0.05, -0.1, { rz: Math.PI / 2 });
    for (const sx of [-0.32, 0.32]) b.teil(kasten(0.05, 0.035, 0.52, 0.008), J.steinDunkel, sx, 0.02, 0);
  });
  kleintier(b, -0.75, 0.62, 'katze', J.tusche, { y0: BODEN + 0.14, ry: 0.4, zweit: J.tusche });
  return { rauch: [h.schlot], hoehe: h.hoehe };
};

/** Stehender Kranich (Tancho) – der Hals pickt und reckt sich */
function kranich(b: Bausatz, x: number, y0: number, z: number, ry = 0, s = 1) {
  b.mit(
    x,
    y0,
    z,
    ry,
    () => {
      for (const q of [-1, 1]) b.teil(zylinder(0.01, 0.01, 0.34, 4), J.tusche, 0.02 * q, 0.17, q * 0.035);
      b.teil(kugel(0.12, 8, 6), J.papier, 0, 0.42, 0, { sx: 1.5, sy: 0.85 });
      b.teil(kegel(0.07, 0.22, 5), J.tusche, -0.22, 0.4, 0, { rz: 1.9 });
      b.lebendig(
        0.14,
        0.46,
        0,
        (u) => {
          u.teil(zylinder(0.022, 0.03, 0.34, 5), J.papier, 0.05, 0.16, 0, { rz: -0.3 });
          u.teil(kugel(0.045, 6, 5), J.papier, 0.11, 0.34, 0);
          u.teil(kugel(0.028, 5, 4), J.rot, 0.105, 0.375, 0);
          u.teil(kegel(0.014, 0.15, 4), J.tusche, 0.2, 0.33, 0, { rz: -Math.PI / 2 - 0.2 });
        },
        (obj, t) => {
          const takt = t % 9;
          obj.rotation.z = takt < 2.2 ? -1.5 * Math.abs(Math.sin(takt * 1.43)) : Math.sin(t * 0.7) * 0.08;
          obj.rotation.y = takt < 2.2 ? 0 : Math.sin(t * 0.4) * 0.5;
        },
      );
    },
    s,
  );
}

/** Hafen: Kai mit Steinleuchte, Steg, Dschunke mit Lattensegel, Fischerboot, Torii im Wasser */
const hafen: Bauer = (b) => {
  b.teil(kasten(PLATZ, 0.14, PLATZ, 0.05), J.steinDunkel, 0, 0.07, 0);
  b.teil(kasten(PLATZ - 0.1, 0.16, PLATZ - 0.1, 0.04), '#aaa598', 0, 0.08, 0);
  b.teil(quader(PLATZ - 0.7, 0.02, 2.75), J.wasser, 0, 0.172, -0.78, { glanz: true, keinSchatten: true });
  b.teil(kasten(PLATZ - 0.7, 0.22, 1.7, 0.03), '#b5ae9c', 0, 0.11, 1.3);
  b.teil(kasten(PLATZ - 0.6, 0.12, 0.18, 0.02), J.steinDunkel, 0, 0.22, 0.47);
  for (let i = 0; i < 7; i++) b.teil(quader(0.012, 0.004, 1.6), '#9c9584', -1.8 + i * 0.6, 0.224, 1.3, { keinSchatten: true });
  // Steg auf Pfählen
  b.teil(kasten(0.7, 0.06, 1.7, 0.01), J.holz, -1.55, BODEN + 0.08, -0.4);
  for (let i = 0; i < 8; i++) b.teil(quader(0.68, 0.008, 0.012), J.holzDunkel, -1.55, BODEN + 0.114, 0.35 - i * 0.21, { keinSchatten: true });
  for (const pz of [0.3, -0.4, -1.15]) for (const s of [-1, 1]) b.teil(zylinder(0.05, 0.055, 0.6, 6), J.holzDunkel, -1.55 + s * 0.32, BODEN + 0.1, pz);
  for (const s of [-1, 1]) b.teil(zylinder(0.012, 0.012, 1.5, 4), J.stroh, -1.55 + s * 0.32, BODEN + 0.36, -0.42, { rx: Math.PI / 2 });
  // Dschunke: hochgezogenes Heck, rotes Lattensegel, Laterne
  wippend(
    b,
    0.65,
    0.17,
    -1.0,
    (u) => {
      u.teil(kasten(1.8, 0.4, 0.7, 0.16), J.holz, 0, 0.18, 0);
      u.teil(kasten(1.86, 0.07, 0.76, 0.03), J.holzDunkel, 0, 0.38, 0);
      u.teil(kasten(0.5, 0.42, 0.66, 0.04), J.holz, -0.74, 0.5, 0, { rz: -0.12 });
      u.teil(kasten(0.56, 0.05, 0.74, 0.02), J.holzDunkel, -0.76, 0.73, 0, { rz: -0.12 });
      u.teil(kasten(0.4, 0.26, 0.5, 0.06), J.holz, 0.86, 0.42, 0, { rz: 0.3 });
      for (const q of [-1, 1]) {
        u.teil(zylinder(0.06, 0.06, 0.02, 8), J.papier, 0.86, 0.43, q * 0.26, { rx: Math.PI / 2 });
        u.teil(zylinder(0.028, 0.028, 0.024, 6), J.holzDunkel, 0.87, 0.43, q * 0.262, { rx: Math.PI / 2 });
      }
      u.teil(kasten(0.4, 0.2, 0.44, 0.02), J.holzHell, -0.15, 0.5, 0);
      u.teil(zylinder(0.035, 0.045, 2.0, 6), J.holzDunkel, 0.2, 1.4, 0);
      u.teil(kasten(0.03, 1.3, 1.25, 0.01), J.rotDunkel, 0.26, 1.55, 0, { name: 'dach' });
      for (let i = 0; i < 6; i++) u.teil(quader(0.04, 0.03, 1.32), J.holzDunkel, 0.27, 0.95 + i * 0.25, 0);
      u.teil(zylinder(0.025, 0.03, 1.1, 5), J.holzDunkel, -0.6, 1.2, 0);
      u.teil(kasten(0.02, 0.62, 0.6, 0.008), J.rotDunkel, -0.56, 1.34, 0, { name: 'dach2' });
      for (let i = 0; i < 3; i++) u.teil(quader(0.03, 0.022, 0.64), J.holzDunkel, -0.555, 1.1 + i * 0.24, 0);
      u.teil(quader(0.3, 0.14, 0.012), J.papier, 0.36, 2.42, 0);
      u.teil(zylinder(0.07, 0.07, 0.014, 8), J.rotDunkel, 0.36, 2.42, 0, { rx: Math.PI / 2 });
      u.teil(kugel(0.07, 8, 6), J.papier, -0.98, 0.98, 0, { sy: 1.25, leuchten: LATERNE_WARM });
      u.teil(quader(0.02, 0.3, 0.02), J.holzDunkel, -0.98, 0.8, 0);
      u.licht(-0.98, 0.98, 0, 1.5);
    },
    { hub: 0.025, tempo: 1.0, schaukel: 0.035 },
  );
  // Fischerboot mit Laterne am Bug
  wippend(
    b,
    -0.45,
    0.17,
    -0.05,
    (u) => {
      u.teil(kasten(0.95, 0.16, 0.34, 0.07), J.holzHell, 0, 0.06, 0);
      u.teil(kasten(0.2, 0.1, 0.24, 0.04), J.holzHell, 0.5, 0.12, 0, { rz: 0.4 });
      u.teil(kasten(0.14, 0.2, 0.18, 0.04), J.indigo, -0.15, 0.24, 0);
      u.teil(kegel(0.15, 0.09, 8), J.stroh, -0.15, 0.42, 0);
      u.teil(zylinder(0.008, 0.008, 0.9, 4), J.stroh, 0.12, 0.45, 0.12, { rz: -1.0 });
      u.teil(zylinder(0.012, 0.012, 0.4, 4), J.indigo, 0.44, 0.34, 0);
      u.teil(kugel(0.055, 8, 6), J.stroh, 0.44, 0.55, 0, { leuchten: LATERNE_WARM });
      u.licht(0.44, 0.55, 0, 1.2);
    },
    { hub: 0.03, tempo: 1.4, schaukel: 0.06, ry: 0.5 },
  );
  // Torii im Wasser
  torii(b, -0.5, 0.15, -1.9, 0, 0.85, 1.25);
  for (const pz of [-2.0, 0.2]) b.teil(zylinder(0.06, 0.07, 0.7, 6), J.holzDunkel, 2.0, BODEN + 0.15, pz);
  kranich(b, 1.95, BODEN - 0.02, -0.55, 2.6, 0.85);
  // Hafenleuchte (Joyato) aus Stein
  b.mit(1.95, 0.22, 0.95, 0, () => {
    b.teil(dachGeo(0.62, 0.62, 0.36, 0.36, 1.0, 1.5, 0, 0.02), J.stein, 0, 0, 0);
    b.teil(kasten(0.46, 0.06, 0.46, 0.012), J.steinHell, 0, 1.03, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(quader(0.04, 0.32, 0.04), J.holzDunkel, sx * 0.16, 1.22, sz * 0.16);
    flamme(b, 0, 1.08, 0, { s: 1.1, licht: 2.2 });
    dach(b, 1.38, { w: 0.82, d: 0.82, h: 0.3, name: 'dach2', zier: 'knauf', sparren: false, ecke: 0.08 });
  });
  // Fischgestell: der Fang trocknet im Wind
  b.mit(-0.25, 0.22, 1.25, 0.1, () => {
    for (const s of [-1, 1]) {
      b.teil(zylinder(0.02, 0.025, 1.05, 5), J.bambus, s * 0.5, 0.52, 0.1, { rx: 0.14 });
      b.teil(zylinder(0.02, 0.025, 1.05, 5), J.bambus, s * 0.5, 0.52, -0.1, { rx: -0.14 });
    }
    b.teil(zylinder(0.016, 0.016, 1.15, 5), J.bambus, 0, 1.02, 0, { rz: Math.PI / 2 });
    wehend(
      b,
      0,
      1.0,
      0,
      (u) => {
        for (let i = 0; i < 6; i++) {
          u.teil(kugel(0.04, 6, 4), '#b8c4c8', -0.4 + i * 0.16, -0.17 - (i % 2) * 0.04, 0, { sy: 2.6, sz: 0.5 });
          u.teil(kegel(0.035, 0.07, 4), '#b8c4c8', -0.4 + i * 0.16, -0.3 - (i % 2) * 0.04, 0, { sz: 0.3 });
        }
      },
      { staerke: 0.16, tempo: 1.9 },
    );
  });
  // Fracht: Reisballen, Sake, Körbe, Goldkiste, Netz
  tawaraStapel(b, 0.75, 0.22, 1.55, 0.4, 2);
  sakeFass(b, 1.3, 0.22, 1.35);
  for (const [kx, kz] of [[-1.1, 1.6], [-0.85, 1.75]] as const) {
    b.teil(zylinder(0.15, 0.11, 0.16, 9), J.stroh, kx, 0.3, kz);
    for (let i = 0; i < 4; i++) b.teil(kugel(0.04, 6, 4), '#b8c4c8', kx + Math.cos(i * 1.6) * 0.06, 0.39, kz + Math.sin(i * 1.6) * 0.06, { sx: 2 });
  }
  b.mit(0.2, 0.22, 0.85, -0.3, () => {
    b.teil(kasten(0.36, 0.2, 0.24, 0.012), J.holzDunkel, 0, 0.1, 0);
    b.teil(kasten(0.3, 0.03, 0.18, 0.01), J.gold, 0, 0.205, 0, { metall: true });
    b.teil(kasten(0.36, 0.035, 0.24, 0.01), J.holzDunkel, 0, 0.3, -0.14, { rx: -1.0 });
  });
  koban(b, 0.5, 0.22, 0.95, 4);
  b.teil(kugel(0.22, 8, 5), '#7f9a8a', -1.95, 0.24, 1.45, { sy: 0.35 });
  for (let i = 0; i < 4; i++) b.teil(kugel(0.035, 6, 4), J.rot, -1.95 + Math.cos(i * 1.7) * 0.2, 0.3, 1.45 + Math.sin(i * 1.7) * 0.2);
  // Tor zum Steg
  for (const s of [-1, 1]) b.teil(quader(0.06, 1.15, 0.06), J.holzDunkel, -1.55 + s * 0.42, 0.22 + 0.57, 0.55);
  schild(b, 'HAFEN', -1.55, 1.3, 0.56, 0, 0.8, 0.22, { grund: J.holzHell, schrift: J.tusche, rahmen: J.holzDunkel });
  b.teil(kasten(1.1, 0.05, 0.2, 0.012), J.ziegelDunkel, -1.55, 1.46, 0.55);
  chochin(b, -1.2, 1.2, 0.62, { farbe: J.rot, s: 0.7 });
  kreisend(b, 0.3, 3.3, -0.6, 1.7, (u) => vogel(u, J.papier, 0.9), { tempo: 0.7, hub: 0.3, neigung: 0.2 });
  return { rauch: [V(1.95, 1.75, 0.95)], hoehe: 3.3 };
};

/**
 * E284: Schachhaus = Pavillon im Steingarten: ein Spielhaus mit Engawa (goldener Springer dreht sich auf dem First),
 * davor im geharkten Kies ein Brett aus Kaya-Holz mit Figuren in Muschelweiß und Schiefer, eine große Turm-Figur aus Stein
 * mit Shimenawa-Seil, ein Shishi-odoshi als Schachuhr (kippt, wenn er voll ist), Kissen, Steinlaterne und Kiefer.
 */
const schachhaus: Bauer = (b, _g, rnd) => {
  platz(b);
  const weiss = '#f4f0e6';
  const schwarz = J.tusche;
  // Pavillon hinten links
  const h = holzhaus(b, { w: 2.4, d: 1.5, x: -0.75, z: -1.3, h: 1.15, dachFarbe: J.ziegel, dachH: 0.8, first: 1.2, tuerX: 0.42, tuerW: 0.66, noren: J.indigo, fensterX: [-0.55], engawa: true, zier: 'onigawara' });
  schild(b, 'SCHACH', -0.75, BODEN + 1.42, -0.5, 0, 1.1, 0.17, { grund: J.holzHell, schrift: J.tusche, rahmen: J.holzDunkel });
  chochin(b, 0.22, BODEN + 1.2, -0.38, { farbe: J.papier, s: 0.75 });
  // Springer auf dem First: dreht sich langsam im Wind
  const firstY = BODEN + 1.15 + 0.8;
  b.teil(zylinder(0.015, 0.02, 0.35, 5), J.tusche, -1.15, firstY + 0.25, -1.3);
  drehend(b, -1.15, firstY + 0.42, -1.3, (u) => schachfigur(u, 'springer', 0, 0, 0, J.gold, 0.7), { achse: 'y', tempo: 0.3 });

  // Steingarten mit Brett vorn: geharkter Kies, darin das Brett aus Kaya-Holz auf kurzen Füßen
  const bx = -0.6;
  const bz = 1.15;
  b.mit(bx, BODEN, bz, 0, () => {
    b.teil(kasten(2.15, 0.05, 1.9, 0.015), J.steinDunkel, 0, 0.012, 0);
    b.teil(kasten(2.07, 0.05, 1.82, 0.01), J.kies, 0, 0.02, 0);
    // Harkspuren rings um das Brett
    for (const s of [-1, 1]) for (let k = 0; k < 2; k++) {
      b.teil(quader(2.0, 0.004, 0.018), dunkler(J.kies, 0.07), 0, 0.047, s * (0.84 - k * 0.04), { keinSchatten: true });
      b.teil(quader(0.018, 0.004, 1.74), dunkler(J.kies, 0.07), s * (0.99 - k * 0.04), 0.047, 0, { keinSchatten: true });
    }
    for (const [x, z] of [[-0.82, -0.8], [0.82, -0.8], [-0.82, 0.8], [0.82, 0.8]] as const) b.teil(quader(0.08, 0.08, 0.08), J.holzDunkel, x * 0.9, 0.08, z * 0.9);
    b.teil(kasten(1.72, 0.08, 1.72, 0.02), J.holz, 0, 0.14, 0);
  });
  const feld = 0.2;
  const oben = BODEN + 0.18;
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 8; j++) b.teil(quader(feld - 0.01, 0.012, feld - 0.01), (i + j) % 2 ? J.holzDunkel : J.holzHell, bx - 0.7 + i * feld, oben + 0.006, bz - 0.7 + j * feld, { keinSchatten: true });
  const auf = (i: number, j: number) => [bx - 0.7 + i * feld, oben + 0.012, bz - 0.7 + j * feld] as const;
  const stellung: [Parameters<typeof schachfigur>[1], number, number, string][] = [
    ['koenig', 6, 7, weiss], ['turm', 5, 7, weiss], ['bauer', 5, 6, weiss], ['bauer', 6, 6, weiss], ['bauer', 7, 5, weiss], ['springer', 2, 5, weiss], ['dame', 3, 4, weiss],
    ['koenig', 6, 0, schwarz], ['turm', 0, 0, schwarz], ['bauer', 0, 1, schwarz], ['bauer', 5, 1, schwarz], ['bauer', 6, 1, schwarz], ['laeufer', 4, 2, schwarz], ['springer', 5, 2, schwarz],
  ];
  for (const [art, i, j, f] of stellung) {
    const [x, y, z] = auf(i, j);
    schachfigur(b, art, x, y, z, f, 0.6, f === schwarz ? Math.PI : 0);
  }
  // Sitzkissen (Zabuton) an zwei Seiten, Teeschale
  for (const s of [-1, 1]) b.teil(kasten(0.36, 0.06, 0.36, 0.03), s < 0 ? J.indigo : J.rot, bx + s * 1.25, BODEN + 0.06, bz);
  b.teil(zylinder(0.045, 0.03, 0.05, 8), J.erde, bx + 1.25, BODEN + 0.115, bz + 0.32);
  b.teil(zylinder(0.04, 0.04, 0.01, 8), J.bambusDunkel, bx + 1.25, BODEN + 0.14, bz + 0.32);

  // große Turm-Figur aus Stein hinten rechts, Moos auf den Zinnen, Shimenawa mit Papierstreifen
  const tx = 1.45;
  const tz = -1.25;
  b.teil(kugel(0.72, 10, 6), J.moos, tx, BODEN - 0.02, tz, { sy: 0.18 });
  schachfigur(b, 'turm', tx, BODEN + 0.04, tz, J.stein, 3.4);
  for (let k = 0; k < 5; k++) b.teil(kugel(0.07, 6, 4), J.moos, tx + Math.cos((k * TAU) / 5) * 0.29, BODEN + 0.04 + 0.47 * 3.4, tz + Math.sin((k * TAU) / 5) * 0.29, { sy: 0.45 });
  b.teil(torus(0.33, 0.045), J.stroh, tx, BODEN + 0.04 + 0.21 * 3.4 + 0.15, tz, { rx: Math.PI / 2 });
  wehend(b, tx, BODEN + 0.04 + 0.21 * 3.4 + 0.12, tz, (u) => {
    for (let k = 0; k < 4; k++) {
      const a = Math.PI * 0.25 + (k * Math.PI) / 6;
      u.teil(quader(0.07, 0.2, 0.01), J.papier, Math.cos(a) * 0.35, -0.1, Math.sin(a) * 0.35, { ry: -a + Math.PI / 2, rz: k % 2 ? 0.15 : -0.15 });
    }
  }, { staerke: 0.08, tempo: 1.6 });
  // Shishi-odoshi als Schachuhr: Wasser läuft in das Bambusrohr, bis es kippt und zurückschlägt
  b.mit(1.45, BODEN, 1.05, -0.4, () => {
    b.teil(kasten(0.46, 0.12, 0.34, 0.04), J.steinDunkel, 0.12, 0.06, 0);
    b.teil(quader(0.38, 0.012, 0.26), J.wasser, 0.12, 0.115, 0, { glanz: true, keinSchatten: true });
    for (const s of [-1, 1]) b.teil(zylinder(0.022, 0.026, 0.48, 5), J.bambusDunkel, -0.1, 0.24, s * 0.08);
    b.teil(zylinder(0.03, 0.035, 0.62, 5), J.bambus, -0.45, 0.31, 0);
    b.teil(zylinder(0.022, 0.022, 0.32, 5), J.bambus, -0.3, 0.58, 0, { rz: Math.PI / 2 - 0.25 });
    b.lebendig(-0.1, 0.4, 0, (u) => {
      u.teil(zylinder(0.035, 0.04, 0.6, 6), J.bambus, 0, 0, 0, { rz: Math.PI / 2 });
      u.teil(zylinder(0.042, 0.042, 0.02, 6), J.bambusDunkel, 0.05, 0, 0, { rz: Math.PI / 2 });
    }, (obj, t) => {
      const p = (t / 6) % 1;
      obj.rotation.z = p < 0.85 ? 0.35 - 0.5 * (p / 0.85) : -0.15 - 0.5 * Math.sin(((p - 0.85) / 0.15) * Math.PI) + 0.5 * ((p - 0.85) / 0.15);
    });
  }, 1.4);
  steinlaterne(b, 2.0, 0.15);
  kiefer(b, -2.0, 0.05, rnd, { s: 0.7, y0: BODEN });
  bambusGruppe(b, 0.6, -2.05, rnd, { n: 5, h: 1.6, y0: BODEN, r: 0.15 });
  for (const [x, z, r] of [[0.75, 0.05, 0.12], [0.95, -0.2, 0.08], [2.0, -0.4, 0.1]] as const) b.teil(ikosaeder(r, 0), J.steinDunkel, x, BODEN + r * 0.6, z, { sy: 1.2 });
  trittsteine(b, 0.3, 1.02);
  kleintier(b, -0.2, -0.33, 'katze', '#e8dfcc', { y0: BODEN + 0.14, ry: 0.6, zweit: J.tusche });
  return { rauch: [h.schlot], hoehe: Math.max(h.hoehe, firstY + 0.85) };
};

/** Jedes weitere Gebäude: Bauernhaus mit Schilfdach, Stadthaus, Teehaus, Samurai-Anwesen oder Hof mit Speicher */
const haus: Bauer = (b, g, rnd) => {
  platz(b);
  const form = Math.floor(rnd() * 5);
  const norenFarbe = [J.indigo, J.rot, '#5f8a5a', J.rotDunkel, '#6a4a8a'][Math.floor(rnd() * 5)]!;
  const putz = rnd() < 0.5 ? J.putz : J.putzWarm;
  let erg: { hoehe: number; schlot: THREE.Vector3 };
  let frei: [number, number][] = [[-1.8, 1.2], [1.8, 1.2]];
  if (form === 0) {
    // Minka: Bauernhaus mit hohem Schilfdach und Veranda
    trittsteine(b, 0.75);
    erg = holzhaus(b, { w: 2.9, d: 1.9, z: -0.65, h: 1.0, dachFarbe: J.stroh, dachH: 1.55, first: 1.5, putz: J.putzWarm, brett: J.holz, engawa: true, noren: false, fensterX: [-1.0, 1.0], zier: false });
    for (const s of [-0.5, 0, 0.5]) b.teil(zylinder(0.03, 0.03, 0.36, 5), J.bambus, s, BODEN + 2.62, -0.65, { rx: Math.PI / 2 });
    // Rettiche und Kaki trocknen an der Veranda
    wehend(
      b,
      -1.0,
      BODEN + 1.02,
      0.72,
      (u) => {
        u.teil(quader(0.8, 0.012, 0.012), J.bambus, 0, 0, 0);
        for (let i = 0; i < 7; i++) u.teil(kugel(0.035, 5, 4), i % 2 ? '#ee8a2e' : J.papier, -0.33 + i * 0.11, -0.1 - (i % 3) * 0.03, 0, { sy: i % 2 ? 1 : 2.4 });
      },
      { staerke: 0.07, tempo: 1.6 },
    );
  } else if (form === 1) {
    // Machiya: zweistöckiges Stadthaus mit Noren und Gitterfenster
    trittsteine(b, 0.6, -0.55);
    erg = holzhaus(b, { w: 2.5, d: 1.8, z: -0.6, h: 1.1, h2: 0.74, putz, brett: J.holz, tuerX: -0.55, tuerW: 0.7, noren: norenFarbe, fensterX: [0.6] });
    for (let i = 0; i < 7; i++) b.teil(quader(0.02, 0.56, 0.03), J.holzDunkel, 0.36 + i * 0.08, BODEN + 0.62, 0.36);
    chochin(b, -1.1, BODEN + 1.2, 0.7, { farbe: J.papier, s: 0.8 });
  } else if (form === 2) {
    // Teehaus: klein, mit Mondfenster, Wasserbecken und Bambuszaun
    trittsteine(b, 0.45, 0.3);
    erg = holzhaus(b, { w: 2.0, d: 1.6, x: 0.35, z: -0.75, h: 1.05, dachFarbe: rnd() < 0.5 ? J.stroh : J.holz, dachH: 1.1, first: 0.5, putz: J.putzWarm, tuerX: 0.5, tuerW: 0.6, noren: false, fensterX: [], engawa: true, zier: 'knauf', abzug: false });
    fenster(b, -0.2, BODEN + 0.7, 0.07, 0, { rund: true, w: 0.5, rahmen: J.holzDunkel });
    bambusZaun(b, -1.5, BODEN, 1.35, 1.3);
    bambusZaun(b, -2.12, BODEN, 0.7, 1.3, Math.PI / 2);
    b.teil(zylinder(0.17, 0.2, 0.2, 8), J.steinDunkel, -1.5, BODEN + 0.1, 0.75);
    b.teil(zylinder(0.12, 0.12, 0.02, 8), J.wasser, -1.5, BODEN + 0.2, 0.75, { glanz: true });
    frei = [[1.9, 1.25]];
  } else if (form === 3) {
    // Samurai-Anwesen: Mauer mit Ziegelkrone und überdachtes Tor, dahinter die Halle
    erg = holzhaus(b, { w: 3.0, d: 1.6, z: -1.1, h: 1.1, putz: J.putz, brett: J.holzDunkel, dachH: 1.15, first: 1.9, tuerX: 0, noren: false, fensterX: [-1.05, 1.05], zier: 'onigawara' });
    for (const s of [-1, 1]) {
      b.teil(kasten(1.3, 0.62, 0.14, 0.02), J.putz, s * 1.42, BODEN + 0.31, 1.5);
      b.teil(kasten(1.32, 0.16, 0.16, 0.01), J.stein, s * 1.42, BODEN + 0.08, 1.5);
      b.teil(kasten(1.36, 0.07, 0.3, 0.02), J.ziegel, s * 1.42, BODEN + 0.65, 1.5, { name: 'dach2' });
      b.teil(kasten(1.36, 0.05, 0.1, 0.02), J.ziegelDunkel, s * 1.42, BODEN + 0.7, 1.5);
      b.teil(quader(0.1, 1.2, 0.1), J.holzDunkel, s * 0.62, BODEN + 0.6, 1.5);
    }
    b.teil(quader(1.5, 0.09, 0.09), J.holzDunkel, 0, BODEN + 1.1, 1.5);
    dach(b, BODEN + 1.2, { z: 1.5, w: 1.9, d: 0.8, h: 0.3, first: 1.3, name: 'dach2', ecke: 0.06, sparren: false });
    zen(b, -1.2, 0.55, 1.2, 0.9);
    frei = [[1.5, 0.6]];
  } else {
    // Hof mit weißem Speicher (Kura)
    trittsteine(b, 0.6, 0.55);
    erg = holzhaus(b, { w: 2.1, d: 1.7, x: 0.55, z: -0.65, h: 1.05, putz, brett: J.holz, dachH: 1.0, tuerX: 0, tuerW: 0.7, noren: norenFarbe, fensterX: [0.7], dachFarbe: rnd() < 0.4 ? J.stroh : J.ziegel, zier: false });
    b.mit(-1.5, 0, -0.9, 0, () => {
      b.teil(kasten(1.2, 0.14, 1.3, 0.02), J.stein, 0, BODEN + 0.07, 0);
      b.teil(kasten(1.05, 1.9, 1.15, 0.05), J.putz, 0, BODEN + 1.05, 0);
      b.teil(kasten(1.09, 0.6, 1.19, 0.015), J.ziegelDunkel, 0, BODEN + 0.44, 0);
      fenster(b, 0, BODEN + 1.5, 0.58, 0, { w: 0.24, h: 0.28, rahmen: J.tusche });
      b.teil(kasten(0.44, 0.74, 0.06, 0.01), J.tusche, 0, BODEN + 0.5, 0.6);
      dach(b, BODEN + 2.02, { w: 1.6, d: 1.75, h: 0.6, first: 0.06, tief: 1.1, zier: false, ecke: 0.08 });
    });
    erg.hoehe = Math.max(erg.hoehe, 2.9);
    frei = [[1.9, 1.2]];
  }
  // Garten: je nach Zufall Kirsche, Kiefer, Bambus, Teich, Karpfenfahne oder Wäsche
  for (const [fx, fz] of frei) {
    const w = rnd();
    if (w < 0.24) kirsche(b, fx, fz - 0.25, rnd, { y0: BODEN, s: 0.7, wirbel: rnd() < 0.5 });
    else if (w < 0.42) kiefer(b, fx, fz - 0.1, rnd, { y0: BODEN, s: 0.85 });
    else if (w < 0.58) bambusGruppe(b, fx + (fx > 0 ? 0.2 : -0.2), fz - 0.2, rnd, { y0: BODEN, n: 6, h: 1.8 });
    else if (w < 0.74) koiTeich(b, fx > 0 ? 1.65 : -1.65, fz, 0.42);
    else if (w < 0.86) koinobori(b, fx + (fx > 0 ? 0.25 : -0.25), BODEN, fz - 0.4, 2.3);
    else {
      // Kimono auf der Bambusstange
      b.mit(fx, BODEN, fz, 0.2, () => {
        for (const s of [-1, 1]) b.teil(zylinder(0.02, 0.025, 1.2, 5), J.bambus, s * 0.5, 0.6, 0);
        b.teil(zylinder(0.014, 0.014, 1.15, 5), J.bambus, 0, 1.12, 0, { rz: Math.PI / 2 });
        wehend(
          b,
          0,
          1.11,
          0,
          (u) => {
            u.teil(quader(0.9, 0.2, 0.012), norenFarbe, 0, -0.1, 0);
            u.teil(quader(0.42, 0.5, 0.012), norenFarbe, 0, -0.42, 0);
            u.teil(quader(0.44, 0.07, 0.016), J.papier, 0, -0.36, 0, { keinSchatten: true });
          },
          { staerke: 0.12, tempo: 1.5 },
        );
      });
    }
  }
  steinlaterne(b, form === 3 ? 2.15 : -2.1, form === 3 ? 0.4 : 1.6, BODEN, 0.9);
  // Namensschild auf dem Dachüberstand des Eingangs
  const sx = form === 3 ? 0 : form === 2 ? 0.35 : form === 4 ? 0.55 : 0;
  const sz = form === 3 ? 1.56 : form === 0 ? 0.78 : form === 2 ? 0.55 : form === 4 ? 0.26 : 0.34;
  const sy = form === 3 ? BODEN + 1.0 : form === 1 ? BODEN + 1.84 : form === 0 || form === 2 ? BODEN + 1.2 : BODEN + 1.22;
  schild(b, g.name.toUpperCase().slice(0, 14), sx, sy, form === 1 ? 0.14 : sz, 0, 1.15, 0.2, { grund: J.holzHell, schrift: J.tusche, rahmen: J.holzDunkel });
  return { rauch: [erg.schlot], hoehe: erg.hoehe };
};

/** Baustelle: Balkengerüst im Rohbau, Bambusgerüst, geweihter Bauplatz mit Seil und Papierstreifen */
const baustelle: Bauer = (b) => {
  platz(b, J.erde);
  const y0 = BODEN;
  // Fundamentsteine und Holzskelett
  for (const sx of [-1.1, 0, 1.1]) for (const sz of [-1.3, -0.3]) {
    b.teil(kasten(0.22, 0.1, 0.22, 0.02), J.stein, sx, y0 + 0.05, sz);
    b.teil(quader(0.1, 1.5, 0.1), J.holzHell, sx, y0 + 0.85, sz);
  }
  for (const sz of [-1.3, -0.3]) b.teil(quader(2.5, 0.1, 0.1), J.holzHell, 0, y0 + 1.6, sz);
  for (const sx of [-1.1, 0, 1.1]) b.teil(quader(0.1, 0.1, 1.2), J.holzHell, sx, y0 + 1.7, -0.8);
  for (const sx of [-1.1, 1.1]) for (const s of [-1, 1]) b.teil(quader(0.08, 0.08, 0.85), J.holz, sx, y0 + 2.0, -0.8 + s * 0.3, { rx: s * 0.75 });
  b.teil(quader(2.4, 0.08, 0.08), J.holz, 0, y0 + 2.28, -0.8);
  // ein Stück Dach ist schon gedeckt
  b.teil(kasten(1.1, 0.06, 0.9, 0.01), J.ziegel, -0.55, y0 + 2.04, -0.42, { rx: 0.75, name: 'dach' });
  // Bambusgerüst, mit Seilen gebunden
  for (const sx of [-1.5, -0.5, 0.5, 1.5]) b.teil(zylinder(0.03, 0.035, 2.3, 5), J.bambus, sx, y0 + 1.15, 0.2);
  for (const yy of [0.8, 1.6]) {
    b.teil(zylinder(0.028, 0.028, 3.2, 5), J.bambusDunkel, 0, y0 + yy, 0.2, { rz: Math.PI / 2 });
    b.teil(kasten(3.0, 0.04, 0.4, 0.008), J.holz, 0, y0 + yy + 0.04, 0.0);
  }
  for (const sx of [-1.0, 0, 1.0]) b.teil(zylinder(0.022, 0.022, 1.3, 5), J.bambus, sx, y0 + 1.2, 0.21, { rz: sx === 0 ? 0.9 : -0.9 });
  // Leiter
  b.mit(1.75, y0, 0.55, 0, () => {
    for (const s of [-1, 1]) b.teil(zylinder(0.02, 0.02, 1.9, 5), J.bambus, s * 0.14, 0.9, 0, { rx: -0.2 });
    for (let i = 0; i < 6; i++) b.teil(zylinder(0.014, 0.014, 0.28, 4), J.bambusDunkel, 0, 0.2 + i * 0.28, 0.14 - i * 0.056, { rz: Math.PI / 2 });
  });
  // Ziegelstapel, Balken, Sägebock mit Säge
  for (let i = 0; i < 4; i++) b.teil(kasten(0.36, 0.05, 0.3, 0.01), i % 2 ? J.ziegel : J.ziegelDunkel, -1.7, y0 + 0.03 + i * 0.05, 1.2, { ry: i * 0.12 });
  for (let i = 0; i < 5; i++) b.teil(quader(1.2, 0.09, 0.09), i % 2 ? J.holzHell : J.holz, 1.2, y0 + 0.05 + Math.floor(i / 3) * 0.09, 1.25 + (i % 3) * 0.1 + Math.floor(i / 3) * 0.05, { ry: 0.08 });
  b.mit(-0.6, y0, 1.25, 0.3, () => {
    for (const s of [-1, 1]) for (const q of [-1, 1]) b.teil(quader(0.04, 0.42, 0.04), J.holz, s * 0.3, 0.2, q * 0.1, { rx: q * 0.3 });
    b.teil(quader(0.75, 0.07, 0.07), J.holzHell, 0, 0.4, 0);
    b.teil(kasten(0.5, 0.012, 0.12, 0.004), '#c8cdd2', 0.05, 0.45, 0, { rz: 0.15, metall: true });
  });
  b.teil(kugel(0.3, 8, 5), J.erde, 0.2, y0 + 0.05, 1.35, { sy: 0.45 });
  // Jichinsai: vier Bambusstangen, Seil, weiße Papierstreifen wehen
  for (const [sx, sz] of [[-2.15, 1.75], [2.15, 1.75], [-2.15, -2.0], [2.15, -2.0]] as const) {
    b.teil(zylinder(0.025, 0.03, 1.5, 5), J.bambus, sx, y0 + 0.75, sz);
    b.teil(kegel(0.14, 0.4, 5), J.bambusDunkel, sx, y0 + 1.55, sz, { flach: true });
  }
  b.teil(zylinder(0.012, 0.012, 4.3, 4), J.stroh, 0, y0 + 1.15, 1.75, { rz: Math.PI / 2 });
  for (const s of [-1, 1]) b.teil(zylinder(0.012, 0.012, 3.75, 4), J.stroh, s * 2.15, y0 + 1.15, -0.125, { rx: Math.PI / 2 });
  wehend(
    b,
    0,
    y0 + 1.14,
    1.75,
    (u) => {
      for (let i = 0; i < 8; i++)
        for (let k = 0; k < 3; k++) u.teil(quader(0.07, 0.08, 0.008), J.papier, -1.75 + i * 0.5 + (k % 2 ? 0.03 : -0.03), -0.05 - k * 0.075, 0, { keinSchatten: true });
    },
    { staerke: 0.3, tempo: 2.1 },
  );
  pfostenSchild(b, 'IM BAU', 0, 1.8, 0.9, 0.5);
  return { rauch: [], hoehe: 2.8 };
};

const gebaeude: Record<GebaeudeArt, Bauer> = { rathaus, uni, bibliothek, post, marktplatz, corpshaus, bank, boerse, einkaufsladen, kirchturm, codehaus, atelier, hafen, schachhaus, haus, baustelle };

// ---- Deko --------------------------------------------------------------------------------------------------------

const ortZufall = (x: number, z: number) => {
  let s = Math.abs(Math.round(x * 8) * 73856093 + Math.round(z * 8) * 19349663) % 2147483646 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

const deko: Record<DekoArt, DekoBauer> = {
  // kleines Wohnhaus (2 × 2 Felder): Schilf- oder Ziegeldach, Veranda, Noren
  haeuschen: (b, x, z, ry) => {
    const rnd = ortZufall(x, z);
    const stroh = rnd() < 0.45;
    const zwei = !stroh && rnd() < 0.4;
    b.mit(x, 0.03 - BODEN, z, ry, () => {
      holzhaus(b, {
        w: 1.5 + rnd() * 0.2,
        d: 1.15,
        z: -0.2,
        h: 0.9,
        h2: zwei ? 0.55 : 0,
        ueber: 0.3,
        dachFarbe: stroh ? J.stroh : J.ziegel,
        dachH: stroh ? 1.0 : 0.62,
        first: stroh ? 0.7 : 0.9,
        putz: rnd() < 0.5 ? J.putz : J.putzWarm,
        brett: rnd() < 0.6 ? J.holz : false,
        tuerX: rnd() < 0.5 ? -0.3 : 0.3,
        tuerW: 0.56,
        noren: [J.indigo, J.rot, '#5f8a5a', false as const][Math.floor(rnd() * 4)]!,
        fensterX: [],
        engawa: !zwei,
        zier: false,
        abzug: false,
      });
    });
  },
  baum: (b, x, z, _ry, rnd) => kirsche(b, x, z, rnd, { s: 0.85 + rnd() * 0.3 }),
  tanne: (b, x, z, _ry, rnd) => kiefer(b, x, z, rnd, { s: 1.15 + rnd() * 0.35 }),
  // Azaleen im Kugelschnitt
  busch: (b, x, z, _ry, rnd) => {
    for (let i = 0; i < 3; i++) {
      const px = x + (rnd() - 0.5) * 0.45;
      const pz = z + (rnd() - 0.5) * 0.45;
      const r = 0.2 + rnd() * 0.09;
      b.teil(kugel(r, 8, 6), i % 2 ? J.moos : J.bambusDunkel, px, r * 0.7, pz, { sy: 0.8, flach: true });
      for (let k = 0; k < 4; k++) b.teil(kugel(0.03, 5, 4), k % 2 ? J.rosa : '#e86a8a', px + Math.cos(k * 1.9 + i) * r * 0.7, r * 0.7 + r * 0.5, pz + Math.sin(k * 1.9 + i) * r * 0.7);
    }
  },
  // Irisbeet am Bambusrand
  blumen: (b, x, z, ry, rnd) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(0.95, 0.07, 0.95, 0.02), '#6b5540', 0, 0.035, 0);
      for (const s of [-1, 1]) {
        b.teil(zylinder(0.022, 0.022, 1.0, 5), J.bambus, 0, 0.09, s * 0.48, { rz: Math.PI / 2 });
        b.teil(zylinder(0.022, 0.022, 1.0, 5), J.bambus, s * 0.48, 0.09, 0, { rx: Math.PI / 2 });
      }
      const bunt = ['#7a5ac8', '#9a7ae0', J.papier, '#e86a8a', '#f2c14e'];
      for (let i = 0; i < 9; i++) {
        const px = -0.3 + (i % 3) * 0.3 + (rnd() - 0.5) * 0.08;
        const pz = -0.3 + Math.floor(i / 3) * 0.3 + (rnd() - 0.5) * 0.08;
        b.teil(kegel(0.05, 0.28, 4), J.bambusDunkel, px, 0.2, pz, { flach: true });
        if (rnd() < 0.75) b.teil(kugel(0.045, 6, 4), bunt[Math.floor(rnd() * bunt.length)]!, px, 0.35, pz, { sy: 0.7 });
      }
    }),
  laterne: (b, x, z) => steinlaterne(b, x, z, 0, 1.45),
  // Bank mit rotem Filz, Teeschale und Dango
  bank: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(0.92, 0.05, 0.34, 0.012), J.rot, 0, 0.3, 0);
      b.teil(kasten(0.9, 0.03, 0.32, 0.01), J.holz, 0, 0.265, 0);
      for (const s of [-1, 1]) b.teil(kasten(0.06, 0.26, 0.3, 0.01), J.holzDunkel, s * 0.36, 0.13, 0);
      b.teil(zylinder(0.045, 0.03, 0.045, 8), J.indigo, 0.2, 0.35, 0.02);
      b.teil(zylinder(0.07, 0.07, 0.01, 8), J.papier, -0.05, 0.33, -0.03);
      for (let i = 0; i < 3; i++) b.teil(kugel(0.022, 5, 4), [J.rosa, J.papier, J.bambus][i]!, -0.09 + i * 0.04, 0.355, -0.03);
    }),
  // Tsukubai: Wasserbecken mit Bambusrohr und Shishi-odoshi, die Wippe kippt
  brunnen: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(zylinder(0.5, 0.54, 0.05, 10), J.kies, 0, 0.025, 0);
      b.teil(zylinder(0.24, 0.3, 0.32, 9), J.steinDunkel, 0.05, 0.16, 0.05);
      b.teil(zylinder(0.17, 0.17, 0.02, 9), J.wasser, 0.05, 0.315, 0.05, { glanz: true });
      for (let i = 0; i < 5; i++) b.teil(ikosaeder(0.08 + (i % 2) * 0.03, 0), i % 2 ? J.stein : J.steinHell, Math.cos(i * 1.3 + 2) * 0.42, 0.06, Math.sin(i * 1.3 + 2) * 0.42);
      b.teil(zylinder(0.03, 0.035, 0.75, 5), J.bambusDunkel, -0.32, 0.37, -0.2);
      b.teil(zylinder(0.022, 0.022, 0.42, 5), J.bambus, -0.14, 0.62, -0.1, { rz: Math.PI / 2 - 0.25, ry: -0.5 });
      b.teil(quader(0.014, 0.26, 0.014), '#bfe3ee', 0.03, 0.44, 0.0, { transparent: 0.7, keinSchatten: true });
      for (const s of [-1, 1]) b.teil(zylinder(0.02, 0.022, 0.42, 5), J.bambusDunkel, 0.3, 0.21, -0.3 + s * 0.06);
      b.lebendig(
        0.3,
        0.4,
        -0.3,
        (u) => {
          u.teil(zylinder(0.03, 0.03, 0.5, 6), J.bambus, 0, 0, 0.06, { rx: Math.PI / 2 });
        },
        (obj, t) => {
          const ph = (t % 5) / 5;
          obj.rotation.x = ph < 0.8 ? -0.35 + ph * 0.55 : 0.09 - ((ph - 0.8) / 0.2) * 0.44 * (ph < 0.86 ? 2.2 : 1);
        },
        -0.6,
      );
      b.teil(zylinder(0.012, 0.012, 0.3, 4), J.bambus, 0.12, 0.34, 0.1, { rz: Math.PI / 2 });
      b.teil(zylinder(0.035, 0.03, 0.04, 6), J.bambus, 0.26, 0.34, 0.1);
    }),
  // Zen-Steine im geharkten Kies
  felsen: (b, x, z, ry, rnd) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(zylinder(0.56, 0.58, 0.04, 10), J.kies, 0, 0.02, 0);
      for (const r of [0.3, 0.42, 0.52]) b.teil(torus(r, 0.008), dunkler(J.kies, 0.08), 0.02, 0.042, 0, { rx: Math.PI / 2, keinSchatten: true });
      b.teil(ikosaeder(0.24, 0), J.steinDunkel, 0, 0.26, 0, { sy: 1.5, ry: rnd() * 3 });
      b.teil(ikosaeder(0.16, 0), J.stein, 0.24, 0.1, 0.1, { sy: 0.8, ry: rnd() * 3 });
      b.teil(ikosaeder(0.12, 0), J.steinHell, -0.2, 0.08, 0.16, { ry: rnd() * 3 });
      b.teil(kugel(0.14, 7, 5), J.moos, -0.05, 0.03, -0.2, { sy: 0.3 });
    }),
  // geschnittene Hecke hinter einem Bambuszaun
  hecke: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(FELD * 0.98, 0.46, 0.36, 0.14), J.moos, 0, 0.23, -0.04, { flach: true });
      b.teil(kasten(FELD * 0.7, 0.14, 0.28, 0.06), J.bambusDunkel, 0, 0.5, -0.04, { flach: true });
      bambusZaun(b, 0, 0, 0.17, FELD * 0.98, 0, 0.34);
    }),
  // kleiner Wegschrein (Hokora) mit Opferschale
  schuppen: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(0.9, 0.16, 0.8, 0.03), J.stein, 0, 0.08, 0);
      b.teil(kasten(0.66, 0.08, 0.56, 0.02), J.steinHell, 0, 0.2, 0);
      b.teil(kasten(0.52, 0.5, 0.44, 0.012), J.rot, 0, 0.49, -0.02);
      b.teil(quader(0.3, 0.34, 0.02), J.holzDunkel, 0, 0.46, 0.2);
      for (const s of [-1, 1]) b.teil(quader(0.012, 0.34, 0.025), J.gold, s * 0.075, 0.46, 0.205);
      dach(b, 0.74, { w: 0.98, d: 0.9, h: 0.3, first: 0.4, zier: false, sparren: false, ecke: 0.08 });
      b.teil(zylinder(0.012, 0.012, 0.6, 4), J.stroh, 0, 0.7, 0.26, { rz: Math.PI / 2 });
      for (let i = 0; i < 3; i++) b.teil(quader(0.05, 0.1, 0.006), J.papier, -0.16 + i * 0.16, 0.64, 0.265);
      b.teil(zylinder(0.07, 0.05, 0.05, 8), J.steinDunkel, 0, 0.265, 0.36);
      b.teil(kugel(0.03, 5, 4), '#ee8a2e', 0, 0.3, 0.36);
    }),
  zaun: (b, x, z, ry) => bambusZaun(b, x, 0, z, FELD, ry, 0.5),
  // weiße Lehmmauer mit Ziegelkrone
  mauer: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(FELD, 0.16, 0.34, 0.02), J.stein, 0, 0.08, 0);
      b.teil(kasten(FELD, 0.56, 0.28, 0.02), J.putz, 0, 0.42, 0);
      for (const s of [-1, 1]) b.teil(kasten(FELD + 0.01, 0.05, 0.26, 0.01), J.ziegel, 0, 0.74, s * 0.1, { rx: s * 0.45 });
      b.teil(kasten(FELD + 0.01, 0.06, 0.09, 0.02), J.ziegelDunkel, 0, 0.8, 0);
      for (const s of [-1, 1]) b.teil(quader(0.06, 0.56, 0.3), J.holzDunkel, s * (FELD / 2 - 0.03), 0.42, 0);
    }),
  // Briefkasten: Holzkasten mit Dächlein und rotem Siegel
  briefkasten: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(quader(0.07, 0.72, 0.07), J.holzDunkel, 0, 0.36, 0);
      b.teil(kasten(0.34, 0.26, 0.22, 0.02), J.rot, 0, 0.84, 0);
      b.teil(quader(0.2, 0.025, 0.02), J.tusche, 0, 0.9, 0.11);
      b.teil(zylinder(0.045, 0.045, 0.02, 8), J.gold, 0, 0.8, 0.115, { rx: Math.PI / 2, metall: true });
      dach(b, 0.97, { w: 0.5, d: 0.38, h: 0.1, first: 0.3, zier: false, sparren: false, ecke: 0.03, dick: 0.03 });
    }),
  // Bonsai auf dem Podest
  kuebel: (b, x, z, _ry, rnd) =>
    b.mit(x, 0, z, rnd() * 6, () => {
      b.teil(kasten(0.3, 0.3, 0.3, 0.02), J.holzDunkel, 0, 0.15, 0);
      b.teil(kasten(0.36, 0.1, 0.26, 0.03), J.indigo, 0, 0.35, 0);
      b.teil(quader(0.3, 0.012, 0.2), J.moos, 0, 0.402, 0);
      b.teil(zylinder(0.025, 0.04, 0.22, 5), J.holz, -0.03, 0.5, 0, { rz: 0.5 });
      b.teil(zylinder(0.018, 0.025, 0.2, 5), J.holz, -0.02, 0.62, 0, { rz: -0.7 });
      b.teil(ikosaeder(0.13, 1), kiefernFarben()[0]!, -0.14, 0.62, 0, { flach: true, sy: 0.45 });
      b.teil(ikosaeder(0.11, 1), kiefernFarben()[1]!, 0.1, 0.72, 0.02, { flach: true, sy: 0.45 });
    }),
  // Bambusstangen und Brennholz, Holzkohle im Strohsack
  holzstapel: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) b.teil(zylinder(0.085, 0.085, 0.8, 7), r % 2 ? J.holzHell : J.holz, -0.3 + i * 0.17 + r * 0.085, 0.085 + r * 0.15, -0.1, { rx: Math.PI / 2 });
      for (let i = 0; i < 5; i++) b.teil(zylinder(0.025, 0.03, 1.1, 5), i % 2 ? J.bambus : J.bambusDunkel, 0.36 + i * 0.045, 0.52, 0.2 - i * 0.02, { rz: -0.12, rx: 0.1 });
      tawara(b, 0.3, 0, -0.38, 0.4, 0.9);
    }),
  // Wegstein mit Holzweisern
  wegweiser: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(0.2, 0.6, 0.16, 0.04), J.stein, -0.3, 0.3, 0.1);
      b.teil(quader(0.03, 0.34, 0.01), J.tusche, -0.3, 0.36, 0.182);
      b.teil(quader(0.07, 1.35, 0.07), J.holzDunkel, 0, 0.67, 0);
      schild(b, 'BURG →', 0.22, 1.15, 0, 0, 0.6, 0.18, { grund: J.holzHell, schrift: J.tusche, rahmen: J.holzDunkel });
      schild(b, '← MARKT', -0.22, 0.9, 0, 0, 0.6, 0.18, { grund: J.holzHell, schrift: J.tusche, rahmen: J.holzDunkel });
      b.teil(kasten(0.2, 0.04, 0.2, 0.01), J.ziegelDunkel, 0, 1.36, 0);
    }),
  // Bienenstock: Holzkästen mit Strohhut, Bienen kreisen
  bienenstock: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      for (const s of [-1, 1]) b.teil(kasten(0.1, 0.08, 0.5, 0.02), J.stein, s * 0.16, 0.04, 0);
      for (let i = 0; i < 3; i++) b.teil(kasten(0.36, 0.17, 0.36, 0.012), i % 2 ? J.holz : J.holzHell, 0, 0.17 + i * 0.175, 0);
      b.teil(quader(0.12, 0.02, 0.02), J.tusche, 0, 0.12, 0.185);
      b.teil(kegel(0.34, 0.24, 9), J.stroh, 0, 0.73, 0);
      kreisend(
        b,
        0,
        0.5,
        0.1,
        0.32,
        (u) => {
          for (let i = 0; i < 5; i++) u.teil(kugel(0.016, 4, 3), '#f2c14e', Math.cos(i * 2.2) * 0.14, ((i * 0.41) % 1) * 0.4 - 0.2, Math.sin(i * 2.2) * 0.14);
        },
        { tempo: 2.4, hub: 0.08 },
      );
    }),
  // Koi-Teich mit Trittstein
  teich: (b, x, z) => {
    koiTeich(b, x, z, 0.46, 0);
    b.teil(zylinder(0.012, 0.012, 0.4, 4), J.bambusDunkel, x - 0.4, 0.22, z + 0.3, { keinSchatten: true });
    b.teil(zylinder(0.012, 0.012, 0.5, 4), J.bambusDunkel, x - 0.46, 0.27, z + 0.24, { keinSchatten: true });
  },
  // Shiitake am bemoosten Stamm
  pilze: (b, x, z, ry, rnd) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(zylinder(0.1, 0.11, 0.8, 7), J.holzDunkel, 0, 0.14, 0, { rz: Math.PI / 2 - 0.25 });
      b.teil(kugel(0.1, 6, 4), J.moos, -0.1, 0.2, 0, { sy: 0.4, sx: 2 });
      for (let i = 0; i < 6; i++) {
        const px = -0.3 + i * 0.12;
        const s = 0.7 + rnd() * 0.5;
        b.teil(zylinder(0.014 * s, 0.018 * s, 0.07 * s, 5), J.papier, px, 0.22 + px * 0.25 + 0.03, 0.07 * (i % 2 ? 1 : -1));
        b.teil(halbkugel(0.05 * s, 8), i % 3 ? '#8a5a3a' : '#a8703f', px, 0.24 + px * 0.25 + 0.05 * s, 0.07 * (i % 2 ? 1 : -1));
      }
    }),
  // Reisgarben am Trockengestell (Hasa)
  heuballen: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      for (const s of [-1, 1]) {
        b.teil(zylinder(0.022, 0.026, 0.95, 5), J.bambus, s * 0.5, 0.46, 0.12, { rx: 0.25 });
        b.teil(zylinder(0.022, 0.026, 0.95, 5), J.bambus, s * 0.5, 0.46, -0.12, { rx: -0.25 });
      }
      b.teil(zylinder(0.02, 0.02, 1.15, 5), J.bambus, 0, 0.88, 0, { rz: Math.PI / 2 });
      for (let i = 0; i < 7; i++)
        for (const s of [-1, 1]) b.teil(kegel(0.08, 0.5, 6), i % 2 ? J.stroh : dunkler(J.stroh, 0.07), -0.42 + i * 0.14, 0.62, s * 0.09, { rx: s * 0.22, flach: true });
    }),
};

// ---- Figuren -----------------------------------------------------------------------------------------------------

const HAUT = '#f2c9a2';
/** Kimono-Kragen (zwei gekreuzte Streifen) und Gürtel (Obi) */
function kimono(t: FigurTeile, teil: FigurTeil, kragen: string, obi: string) {
  for (const s of [-1, 1]) teil(t.koerper, quader(0.045, 0.3, 0.012), kragen, s * 0.05, 0.6, 0.113, { rz: s * 0.36 });
  teil(t.koerper, kasten(0.34, 0.075, 0.24, 0.02), obi, 0, 0.44, 0);
}
/** langer Rock über den Beinen (Kimono, Mönchsrobe) */
const rock = (t: FigurTeile, teil: FigurTeil, farbe: string) => teil(t.koerper, kasten(0.31, 0.27, 0.23, 0.04), farbe, 0, 0.27, 0);
/** Männerfrisur: rasierter Scheitel, Haarkranz und Zopfknoten (Chonmage) */
function chonmage(t: FigurTeile, teil: FigurTeil, farbe = J.tusche) {
  teil(t.kopf, halbkugel(0.176, 10), farbe, 0, 0.03, -0.03, { rx: -0.5 });
  teil(t.kopf, quader(0.045, 0.045, 0.14), farbe, 0, 0.175, -0.02, { rx: -0.2 });
}
/** Strohhut (Kasa) */
const kasa = (t: FigurTeile, teil: FigurTeil, r = 0.3) => {
  teil(t.kopf, kegel(r, r * 0.5, 10), J.stroh, 0, 0.15, 0);
  teil(t.kopf, zylinder(0.04, 0.04, 0.03, 6), dunkler(J.stroh, 0.12), 0, 0.15 + r * 0.26, 0);
};
/** zwei Schwerter am Gürtel (Daisho) */
function daisho(t: FigurTeile, teil: FigurTeil) {
  teil(t.koerper, quader(0.028, 0.028, 0.5), J.tusche, -0.2, 0.4, -0.1, { rx: -0.3 });
  teil(t.koerper, quader(0.03, 0.03, 0.15), J.rotDunkel, -0.2, 0.495, 0.2, { rx: -0.3 });
  teil(t.koerper, zylinder(0.04, 0.04, 0.012, 8), J.gold, -0.2, 0.47, 0.125, { rx: Math.PI / 2 - 0.3, metall: true });
  teil(t.koerper, quader(0.024, 0.024, 0.3), J.tusche, -0.175, 0.44, 0.0, { rx: -0.15 });
}

const shogun = (): Kostuem => ({
  hemd: '#2c2636',
  hose: '#3d3350',
  schuhe: J.stroh,
  haut: HAUT,
  ohneGegenstand: true,
  extras: (t, teil) => {
    const { koerper, arme, kopf, beine } = t;
    // Prunkhelm mit goldenen Hörnern und Sonnenscheibe
    teil(kopf, halbkugel(0.195, 12), J.tusche, 0, 0.035, -0.01, { rx: -0.12, metall: true });
    teil(kopf, kasten(0.26, 0.025, 0.11, 0.01), J.gold, 0, 0.08, 0.15, { rx: 0.35, metall: true });
    teil(kopf, kasten(0.38, 0.15, 0.05, 0.02), J.rot, 0, -0.03, -0.18, { rx: 0.35 });
    for (const s of [-1, 1]) {
      teil(kopf, kasten(0.05, 0.15, 0.22, 0.02), J.rot, s * 0.2, -0.03, -0.07, { rz: -s * 0.3 });
      teil(kopf, kegel(0.03, 0.34, 6), J.gold, s * 0.13, 0.31, 0.1, { rz: -s * 0.55, metall: true });
    }
    teil(kopf, zylinder(0.07, 0.07, 0.014, 12), J.gold, 0, 0.2, 0.15, { rx: Math.PI / 2, metall: true });
    teil(kopf, kugel(0.03, 6, 5), J.gold, 0, 0.23, 0, { metall: true });
    // Schnurrbart und Kinnbart
    teil(kopf, quader(0.13, 0.022, 0.02), J.tusche, 0, -0.03, 0.166);
    teil(kopf, kegel(0.03, 0.08, 5), J.tusche, 0, -0.14, 0.13, { rz: Math.PI });
    // goldener Überwurf (Jinbaori) mit steifen Schultern, rotes Wappen
    teil(koerper, kasten(0.38, 0.52, 0.045, 0.02), J.gold, 0, 0.48, -0.135, { rx: 0.06 });
    for (const s of [-1, 1]) {
      teil(koerper, kasten(0.22, 0.04, 0.26, 0.015), J.gold, s * 0.2, 0.745, 0, { rz: -s * 0.3 });
      teil(koerper, quader(0.075, 0.34, 0.014), J.gold, s * 0.11, 0.56, 0.114);
      teil(koerper, quader(0.02, 0.34, 0.016), J.rot, s * 0.075, 0.56, 0.116);
    }
    teil(koerper, zylinder(0.06, 0.06, 0.012, 10), J.rot, 0, 0.5, -0.165, { rx: Math.PI / 2 });
    teil(koerper, kasten(0.34, 0.07, 0.24, 0.02), J.rot, 0, 0.42, 0);
    teil(koerper, kugel(0.03, 6, 5), J.gold, 0, 0.42, 0.125, { metall: true });
    for (let i = 0; i < 2; i++) teil(beine[i]!, kasten(0.13, 0.16, 0.035, 0.01), J.gold, 0, -0.07, 0.07);
    daisho(t, teil);
    // Kriegsfächer (Gunbai) in der rechten Hand
    teil(arme[1]!, zylinder(0.014, 0.014, 0.4, 5), J.tusche, 0.02, -0.26, 0.1, { rx: 0.2 });
    teil(arme[1]!, zylinder(0.12, 0.12, 0.016, 12), J.gold, 0.02, -0.02, 0.15, { rz: Math.PI / 2, metall: true });
    teil(arme[1]!, zylinder(0.05, 0.05, 0.02, 10), J.rot, 0.02, -0.02, 0.15, { rz: Math.PI / 2 });
    teil(arme[1]!, quader(0.012, 0.14, 0.012), J.rot, 0.02, -0.5, 0.06);
  },
});

const samurai = (o: { motor: string; helfer: boolean; gebaeude: string }): Kostuem => {
  const farbe = o.motor === 'api' ? '#2f58b0' : '#cc4a2c';
  const dunkel = dunkler(farbe, 0.12);
  const art = [...o.gebaeude].reduce((a, c) => a + c.charCodeAt(0), 0) % 3;
  return {
    hemd: farbe,
    hose: '#3b3b46',
    schuhe: J.stroh,
    haut: HAUT,
    extras: (t, teil) => {
      const { koerper, arme, kopf, beine } = t;
      // Kabuto mit Nackenschutz; Helmzier je nach Gebäude: Hörner, Sonnenscheibe oder Mondring
      teil(kopf, halbkugel(0.19, 12), J.tusche, 0, 0.035, -0.01, { rx: -0.12, metall: true });
      teil(kopf, kasten(0.24, 0.025, 0.1, 0.01), J.tusche, 0, 0.075, 0.15, { rx: 0.35, metall: true });
      teil(kopf, kasten(0.35, 0.13, 0.05, 0.02), farbe, 0, -0.03, -0.17, { rx: 0.32 });
      for (const s of [-1, 1]) teil(kopf, kasten(0.05, 0.13, 0.2, 0.02), farbe, s * 0.188, -0.03, -0.07, { rz: -s * 0.28 });
      if (art === 0) for (const s of [-1, 1]) teil(kopf, kegel(0.022, 0.22, 5), J.gold, s * 0.08, 0.26, 0.11, { rz: -s * 0.45, metall: true });
      else if (art === 1) teil(kopf, zylinder(0.08, 0.08, 0.012, 12), J.gold, 0, 0.25, 0.13, { rx: Math.PI / 2, metall: true });
      else teil(kopf, torus(0.075, 0.016), J.gold, 0, 0.27, 0.12, { metall: true });
      teil(kopf, kugel(0.025, 6, 5), J.gold, 0, 0.225, 0, { metall: true });
      // Brustpanzer mit Schnürung, Gürtel, Schurz und Schulterplatten
      for (let i = 0; i < 3; i++) teil(koerper, quader(0.27, 0.014, 0.012), J.gold, 0, 0.5 + i * 0.07, 0.113);
      teil(koerper, kasten(0.34, 0.06, 0.24, 0.02), J.tusche, 0, 0.41, 0);
      for (let i = 0; i < 2; i++) {
        teil(beine[i]!, kasten(0.13, 0.16, 0.035, 0.01), dunkel, 0, -0.07, 0.07);
        teil(beine[i]!, quader(0.13, 0.014, 0.038), J.gold, 0, -0.12, 0.07);
        teil(beine[i]!, kasten(0.13, 0.14, 0.03, 0.01), dunkel, 0, -0.06, -0.07);
      }
      arme.forEach((a, i) => {
        teil(a, kasten(0.13, 0.17, 0.15, 0.02), dunkel, (i ? 1 : -1) * 0.02, -0.06, 0);
        teil(a, quader(0.134, 0.014, 0.154), J.gold, (i ? 1 : -1) * 0.02, -0.1, 0);
      });
      daisho(t, teil);
      // Helfer des Shogun: Rückenbanner (Sashimono) mit Wappenkreis
      if (o.helfer) {
        teil(koerper, zylinder(0.012, 0.012, 0.85, 5), J.tusche, 0, 0.95, -0.15);
        teil(koerper, quader(0.2, 0.012, 0.012), J.tusche, 0.09, 1.36, -0.15);
        teil(koerper, kasten(0.22, 0.42, 0.014, 0.004), J.papier, 0.12, 1.15, -0.15);
        for (const s of [-1, 1]) teil(koerper, zylinder(0.07, 0.07, 0.006, 10), J.gold, 0.12, 1.2, -0.15 + s * 0.009, { rx: Math.PI / 2 });
        teil(koerper, quader(0.224, 0.05, 0.016), farbe, 0.12, 0.98, -0.15);
      }
    },
  };
};

const KIMONO = ['#c8405a', '#3f6aa8', '#6a4a8a', '#3f8a6a', '#d9843a', '#b8364a'];
function bewohner(i: number, rnd: () => number): Kostuem {
  const art = i % 8;
  const bunt = KIMONO[Math.floor(rnd() * KIMONO.length)]!;
  switch (art) {
    // Bauer mit Strohhut, Tuch um den Hals, Kiepe auf dem Rücken
    case 0:
      return {
        hemd: '#5f7686',
        hose: '#46525c',
        schuhe: J.stroh,
        haut: '#e6b98c',
        extras: (t, teil) => {
          kasa(t, teil, 0.31);
          kimono(t, teil, J.papier, '#3a444e');
          teil(t.koerper, kasten(0.26, 0.3, 0.14, 0.03), J.stroh, 0, 0.56, -0.18);
          for (let k = 0; k < 3; k++) teil(t.koerper, kegel(0.03, 0.16, 4), J.bambusDunkel, -0.07 + k * 0.07, 0.78, -0.18);
          teil(t.koerper, torus(0.11, 0.022), J.papier, 0, 0.73, 0.02, { rx: Math.PI / 2 });
        },
      };
    // Geisha: weißes Gesicht, hochgestecktes Haar mit Nadeln, große Obi-Schleife, roter Schirm
    case 1:
      return {
        hemd: bunt,
        hose: bunt,
        schuhe: J.rot,
        haut: '#fbf3ee',
        augen: J.tusche,
        extras: (t, teil) => {
          const { koerper, kopf } = t;
          rock(t, teil, bunt);
          kimono(t, teil, J.papier, J.gold);
          teil(koerper, kasten(0.28, 0.2, 0.09, 0.03), J.gold, 0, 0.5, -0.15);
          teil(koerper, quader(0.31, 0.03, 0.235), J.rosa, 0, 0.18, 0);
          teil(kopf, halbkugel(0.18, 10), J.tusche, 0, 0.03, -0.035, { rx: -0.45 });
          teil(kopf, kugel(0.1, 8, 6), J.tusche, 0, 0.2, -0.05);
          for (const s of [-1, 1]) {
            teil(kopf, kugel(0.065, 6, 5), J.tusche, s * 0.15, 0.06, -0.04);
            teil(kopf, zylinder(0.006, 0.006, 0.2, 4), J.gold, s * 0.08, 0.24, -0.05, { rz: -s * 1.0 });
            teil(kopf, kugel(0.02, 5, 4), J.rot, s * 0.16, 0.29, -0.05);
          }
          teil(kopf, kugel(0.018, 5, 4), J.rot, 0, -0.055, 0.165);
          // Wagasa über der Schulter
          teil(koerper, zylinder(0.01, 0.01, 0.95, 5), J.bambus, 0.2, 0.82, 0.02, { rz: -0.1 });
          teil(koerper, kegel(0.42, 0.14, 12), J.rot, 0.15, 1.33, 0.02);
          teil(koerper, zylinder(0.42, 0.42, 0.01, 12), J.rotDunkel, 0.15, 1.265, 0.02);
        },
      };
    // Mönch: safrangelbe Robe, Schärpe, Gebetskette, Pilgerstab mit Ringen
    case 2:
      return {
        hemd: '#d98a2e',
        hose: '#c0741e',
        schuhe: J.stroh,
        haut: HAUT,
        extras: (t, teil) => {
          const { koerper, kopf } = t;
          rock(t, teil, '#c0741e');
          teil(koerper, kasten(0.4, 0.08, 0.25, 0.02), '#6e3a22', 0, 0.56, 0, { rz: 0.55 });
          teil(koerper, torus(0.12, 0.016), '#5a3a24', 0, 0.7, 0.03, { rx: Math.PI / 2 - 0.5 });
          teil(koerper, kugel(0.03, 6, 5), J.rot, 0, 0.62, 0.15);
          for (const s of [-1, 1]) teil(kopf, quader(0.05, 0.012, 0.012), '#8a6a50', s * 0.06, 0.075, 0.158);
          teil(koerper, zylinder(0.014, 0.014, 1.15, 5), J.holz, 0.3, 0.58, 0.08);
          teil(koerper, torus(0.055, 0.01), J.gold, 0.3, 1.18, 0.08, { metall: true });
          for (const s of [-1, 1]) teil(koerper, torus(0.025, 0.006), J.gold, 0.3 + s * 0.05, 1.11, 0.08, { metall: true });
        },
      };
    // Kind im Festkittel (Happi) mit Windrad
    case 3:
      return {
        hemd: i % 16 < 8 ? J.rot : J.indigo,
        hose: '#e8dcc0',
        schuhe: J.stroh,
        haut: HAUT,
        groesse: 0.66,
        extras: (t, teil) => {
          const { koerper, kopf, arme } = t;
          teil(kopf, halbkugel(0.18, 10), J.tusche, 0, 0.04, -0.02, { rx: -0.3 });
          teil(kopf, kegel(0.035, 0.1, 5), J.tusche, 0, 0.24, -0.02);
          teil(kopf, torus(0.03, 0.008), J.rot, 0, 0.2, -0.02, { rx: Math.PI / 2 });
          for (const s of [-1, 1]) teil(kopf, kugel(0.03, 6, 5), '#f2a3a0', s * 0.1, -0.03, 0.135);
          for (const s of [-1, 1]) teil(koerper, quader(0.04, 0.34, 0.012), J.papier, s * 0.06, 0.55, 0.113);
          teil(koerper, zylinder(0.07, 0.07, 0.012, 10), J.papier, 0, 0.56, -0.115, { rx: Math.PI / 2 });
          teil(koerper, kasten(0.33, 0.045, 0.23, 0.02), J.papier, 0, 0.44, 0);
          teil(arme[1]!, zylinder(0.008, 0.008, 0.36, 4), J.bambus, 0.02, -0.16, 0.08);
          for (let k = 0; k < 4; k++) teil(arme[1]!, kasten(0.09, 0.05, 0.008, 0.004), [J.rot, J.gold, J.indigo, J.papier][k]!, 0.02 + Math.cos(k * 1.571) * 0.045, 0.03 + Math.sin(k * 1.571) * 0.045, 0.09, { rz: k * 1.571 });
        },
      };
    // Händler: Schürze mit Hauszeichen, Stirnband, Tragestange mit zwei Körben
    case 4:
      return {
        hemd: '#4f6e5c',
        hose: '#3a444e',
        schuhe: J.stroh,
        haut: HAUT,
        extras: (t, teil) => {
          const { koerper, kopf } = t;
          chonmage(t, teil);
          teil(kopf, torus(0.172, 0.018), J.papier, 0, 0.075, 0, { rx: Math.PI / 2 });
          kimono(t, teil, J.papier, J.indigo);
          teil(koerper, kasten(0.27, 0.28, 0.014, 0.004), J.indigo, 0, 0.3, 0.118);
          teil(koerper, zylinder(0.05, 0.05, 0.006, 10), J.papier, 0, 0.32, 0.127, { rx: Math.PI / 2 });
          teil(koerper, quader(0.96, 0.03, 0.035), J.bambus, 0, 0.765, -0.02);
          for (const s of [-1, 1]) {
            teil(koerper, zylinder(0.004, 0.004, 0.34, 4), J.stroh, s * 0.45, 0.59, -0.02);
            teil(koerper, zylinder(0.11, 0.085, 0.13, 8), J.stroh, s * 0.45, 0.37, -0.02);
            for (let k = 0; k < 3; k++) teil(koerper, kugel(0.04, 5, 4), s < 0 ? '#ee8a2e' : J.bambusDunkel, s * 0.45 + Math.cos(k * 2.1) * 0.045, 0.45, -0.02 + Math.sin(k * 2.1) * 0.045);
          }
        },
      };
    // Fischer: Stirnband, Strohschurz, Angel mit Fang über der Schulter
    case 5:
      return {
        hemd: '#3f7390',
        hose: '#e2d6b8',
        schuhe: '#c9a878',
        haut: '#dba777',
        extras: (t, teil) => {
          const { koerper, kopf } = t;
          chonmage(t, teil);
          teil(kopf, torus(0.172, 0.02), J.papier, 0, 0.075, 0, { rx: Math.PI / 2 });
          teil(kopf, kugel(0.03, 5, 4), J.papier, -0.16, 0.08, -0.06);
          kimono(t, teil, J.papier, J.tusche);
          teil(koerper, zylinder(0.19, 0.24, 0.16, 10), J.stroh, 0, 0.33, 0);
          teil(koerper, zylinder(0.01, 0.014, 1.25, 5), J.bambus, 0.2, 1.0, -0.2, { rx: -0.75 });
          teil(koerper, zylinder(0.003, 0.003, 0.4, 3), J.papier, 0.2, 1.24, -0.63);
          teil(koerper, kugel(0.05, 6, 4), '#b8c4c8', 0.2, 1.0, -0.63, { glanz: true }).scale.set(1, 2.2, 0.5);
          teil(koerper, zylinder(0.09, 0.07, 0.12, 8), J.stroh, -0.22, 0.42, 0.02);
        },
      };
    // Wandermönch (Komuso) mit Korbhut und Bambusflöte
    case 6:
      return {
        hemd: '#35322f',
        hose: '#2a2826',
        schuhe: J.stroh,
        haut: HAUT,
        ohneMund: true,
        extras: (t, teil) => {
          const { koerper, kopf } = t;
          rock(t, teil, '#2a2826');
          teil(kopf, zylinder(0.19, 0.225, 0.4, 10), J.stroh, 0, 0.03, 0);
          for (const yy of [-0.1, 0.03, 0.16]) teil(kopf, zylinder(0.215, 0.215, 0.018, 10), dunkler(J.stroh, 0.12), 0, yy, 0);
          teil(kopf, quader(0.16, 0.05, 0.02), J.tusche, 0, 0.02, 0.2);
          kimono(t, teil, J.papier, J.papier);
          teil(koerper, kasten(0.2, 0.2, 0.03, 0.01), J.papier, 0, 0.56, 0.12);
          teil(koerper, zylinder(0.016, 0.022, 0.34, 6), J.bambus, 0, 0.6, 0.2, { rx: 0.95 });
          teil(koerper, kasten(0.16, 0.14, 0.1, 0.02), J.holzDunkel, 0, 0.5, -0.16);
        },
      };
    // Bürgerin mit Fächer und Bündel (Furoshiki)
    default:
      return {
        hemd: bunt,
        hose: bunt,
        schuhe: J.holzDunkel,
        haut: HAUT,
        extras: (t, teil) => {
          const { koerper, kopf, arme } = t;
          rock(t, teil, bunt);
          kimono(t, teil, J.papier, J.rotDunkel);
          for (let k = 0; k < 5; k++) teil(koerper, kugel(0.02, 5, 4), J.papier, -0.1 + (k % 3) * 0.1, 0.2 + Math.floor(k / 3) * 0.12 + (k % 2) * 0.04, 0.118);
          teil(kopf, halbkugel(0.18, 10), J.tusche, 0, 0.03, -0.035, { rx: -0.45 });
          teil(kopf, kugel(0.085, 8, 6), J.tusche, 0, 0.17, -0.1);
          teil(kopf, zylinder(0.006, 0.006, 0.2, 4), J.rot, 0, 0.19, -0.1, { rz: Math.PI / 2 });
          teil(koerper, kugel(0.13, 8, 6), '#5f8a5a', 0, 0.58, -0.17);
          teil(koerper, kegel(0.04, 0.08, 4), '#5f8a5a', 0, 0.72, -0.17);
          teil(arme[1]!, zylinder(0.11, 0.11, 0.008, 10), J.papier, 0.02, -0.25, 0.12, { rz: Math.PI / 2 });
          teil(arme[1]!, zylinder(0.045, 0.045, 0.012, 8), J.rot, 0.02, -0.22, 0.14, { rz: Math.PI / 2 });
        },
      };
  }
}

// ---- Fahrzeuge ---------------------------------------------------------------------------------------------------

interface Glied {
  pos: [number, number, number];
  bau(b: Bausatz): void;
  tick(o: THREE.Object3D, t: number): void;
}
/** Fahrzeug mit Gliedern, die im Takt laufen (Beine im Wechselschritt, Räder) */
function gespann(bauen: (b: Bausatz) => void, glieder: Glied[], wippen: (t: number) => number) {
  const fz = fahrzeugAus(bauen, {});
  const innen = fz.obj.children[0]! as THREE.Group;
  const teile = glieder.map((g) => {
    const o = beweglich(g.bau, g.pos);
    innen.add(o);
    return o;
  });
  return {
    obj: fz.obj,
    tick: (t: number) => {
      glieder.forEach((g, k) => g.tick(teile[k]!, t));
      innen.position.y = wippen(t);
    },
  };
}
/** Laufbein: hängt an der Hüfte, schwingt in Fahrtrichtung */
const bein = (x: number, y: number, z: number, farbe: string, gegen: boolean, tempo = 11, schuh = J.stroh): Glied => ({
  pos: [x, y, z],
  bau: (b) => {
    b.teil(quader(0.05, y - 0.02, 0.05), farbe, 0, -(y - 0.02) / 2, 0);
    b.teil(quader(0.09, 0.025, 0.055), schuh, 0.02, -y + 0.014, 0);
  },
  tick: (o, t) => void (o.rotation.z = Math.sin(t * tempo + (gegen ? Math.PI : 0)) * 0.75),
});
/** Träger/Läufer ohne Beine (die kommen als Glieder): Rumpf, Kopf, Stirnband oder Hut */
function laeufer(b: Bausatz, x: number, hemd: string, hut: boolean) {
  b.teil(kasten(0.13, 0.24, 0.19, 0.04), hemd, x + 0.02, 0.44, 0, { rz: -0.22 });
  b.teil(quader(0.132, 0.03, 0.194), J.papier, x + 0.01, 0.38, 0, { rz: -0.22 });
  b.teil(kugel(0.075, 8, 6), HAUT, x + 0.06, 0.64, 0);
  if (hut) b.teil(kegel(0.15, 0.08, 8), J.stroh, x + 0.06, 0.72, 0);
  else {
    b.teil(halbkugel(0.078, 8), J.tusche, x + 0.05, 0.655, 0);
    b.teil(torus(0.076, 0.012), J.papier, x + 0.06, 0.66, 0, { rx: Math.PI / 2 });
  }
}
const FELLE = ['#5a4636', '#3a3230', '#8a6a4a', '#c9b89a'];

/** Rikscha: Läufer zwischen den Holmen, zwei große Räder, Fahrgast unter dem Verdeck */
function rikscha(farbe: string, i: number) {
  return gespann(
    (b) => {
      laeufer(b, 0.36, J.indigo, true);
      for (const s of [-1, 1]) {
        b.teil(quader(0.62, 0.02, 0.02), J.holzDunkel, 0.12, 0.4, s * 0.15, { rz: 0.1 });
        b.teil(quader(0.2, 0.035, 0.035), J.indigo, 0.34, 0.47, s * 0.12, { rz: -0.5 });
      }
      b.teil(quader(0.02, 0.02, 0.3), J.holzDunkel, 0.42, 0.43, 0);
      // Sitzkasten, Polster, Verdeck in Wagenfarbe
      b.teil(kasten(0.36, 0.14, 0.34, 0.03), J.tusche, -0.24, 0.34, 0);
      b.teil(kasten(0.2, 0.06, 0.3, 0.02), J.rot, -0.2, 0.43, 0);
      b.teil(kasten(0.07, 0.3, 0.34, 0.02), J.tusche, -0.4, 0.52, 0);
      b.teil(kasten(0.3, 0.05, 0.4, 0.02), farbe, -0.3, 0.86, 0, { rz: 0.12 });
      b.teil(kasten(0.05, 0.4, 0.4, 0.02), farbe, -0.44, 0.68, 0);
      for (const s of [-1, 1]) b.teil(quader(0.012, 0.36, 0.012), J.holzDunkel, -0.16, 0.66, s * 0.19);
      b.teil(quader(0.2, 0.03, 0.26), J.holzDunkel, -0.04, 0.3, 0);
      // Fahrgast
      b.teil(kasten(0.14, 0.22, 0.2, 0.05), i % 2 ? J.papier : '#c9a0b8', -0.26, 0.56, 0);
      b.teil(kugel(0.07, 8, 6), HAUT, -0.25, 0.74, 0);
      b.teil(halbkugel(0.074, 8), J.tusche, -0.26, 0.75, 0);
      b.teil(zylinder(0.012, 0.012, 0.46, 5), J.holzDunkel, -0.24, 0.26, 0, { rx: Math.PI / 2 });
    },
    [
      bein(0.37, 0.33, -0.05, HAUT, false),
      bein(0.37, 0.33, 0.05, HAUT, true),
      ...[-1, 1].map(
        (s): Glied => ({
          pos: [-0.24, 0.26, s * 0.23],
          bau: (b) => {
            rad(b, 0, 0, 0, 0.25, J.tusche, { speichen: 5, reif: J.holzDunkel, dick: 0.05 });
            b.teil(zylinder(0.04, 0.04, 0.06, 8), J.gold, 0, 0, 0, { rx: Math.PI / 2, metall: true });
          },
          tick: (o, t) => void (o.rotation.z = -t * 6),
        }),
      ),
    ],
    (t) => Math.abs(Math.sin(t * 11 + i)) * 0.012,
  );
}

/** Sänfte (Kago): zwei Träger, die Stange auf der Schulter, der Korb schaukelt */
function kago(farbe: string, i: number) {
  return gespann(
    (b) => {
      laeufer(b, 0.4, i % 2 ? '#4f6e5c' : J.indigo, false);
      laeufer(b, -0.44, i % 2 ? '#4f6e5c' : J.indigo, false);
      b.teil(quader(1.08, 0.04, 0.04), J.holzDunkel, 0, 0.6, 0.06);
    },
    [
      bein(0.41, 0.33, -0.05, HAUT, false, 10),
      bein(0.41, 0.33, 0.05, HAUT, true, 10),
      bein(-0.43, 0.33, -0.05, HAUT, true, 10),
      bein(-0.43, 0.33, 0.05, HAUT, false, 10),
      {
        pos: [0, 0.6, 0.06],
        bau: (b) => {
          for (const s of [-1, 1]) b.teil(quader(0.016, 0.16, 0.016), J.stroh, s * 0.17, -0.08, 0);
          b.teil(kasten(0.5, 0.035, 0.4, 0.01), J.tusche, 0, -0.15, 0);
          b.teil(kasten(0.44, 0.07, 0.34, 0.02), J.stroh, 0, -0.43, 0);
          for (const s of [-1, 1]) {
            b.teil(quader(0.44, 0.12, 0.012), farbe, 0, -0.23, s * 0.17);
            b.teil(quader(0.012, 0.28, 0.34), J.stroh, s * 0.215, -0.29, 0);
          }
          b.teil(quader(0.44, 0.03, 0.014), J.gold, 0, -0.3, 0.17);
          b.teil(kasten(0.14, 0.16, 0.2, 0.04), farbe, 0.02, -0.33, 0);
          b.teil(kugel(0.06, 8, 6), HAUT, 0.03, -0.21, 0);
          b.teil(halbkugel(0.064, 8), J.tusche, 0.02, -0.2, 0);
        },
        tick: (o, t) => {
          o.rotation.x = Math.sin(t * 5) * 0.09;
          o.rotation.z = Math.sin(t * 10) * 0.03;
        },
      },
    ],
    (t) => Math.abs(Math.sin(t * 10 + i)) * 0.012,
  );
}

/** Ochsenkarren: Scheibenräder, Reisballen unter einer Plane, der Bauer sitzt vorn */
function ochsenkarren(farbe: string, i: number) {
  const fell = FELLE[i % FELLE.length]!;
  return gespann(
    (b) => {
      tier(b, 0.3, 0, 'ochse', fell, { s: 0.7 });
      b.teil(quader(0.03, 0.03, 0.3), J.holzDunkel, 0.36, 0.44, 0);
      b.teil(kugel(0.03, 6, 5), J.rot, 0.5, 0.36, 0);
      for (const s of [-1, 1]) b.teil(quader(0.5, 0.025, 0.025), J.holzDunkel, 0.08, 0.33, s * 0.12, { rz: 0.16 });
      b.teil(kasten(0.6, 0.05, 0.4, 0.01), J.holz, -0.36, 0.28, 0);
      for (const s of [-1, 1]) {
        b.teil(quader(0.6, 0.1, 0.02), J.holzHell, -0.36, 0.35, s * 0.2);
        for (let k = 0; k < 3; k++) b.teil(quader(0.025, 0.2, 0.025), J.holzDunkel, -0.6 + k * 0.24, 0.4, s * 0.21);
      }
      tawara(b, -0.46, 0.3, 0.0, Math.PI / 2, 0.75);
      tawara(b, -0.28, 0.3, 0.0, Math.PI / 2, 0.75);
      tawara(b, -0.37, 0.46, 0.0, Math.PI / 2, 0.75);
      b.teil(kasten(0.3, 0.035, 0.36, 0.015), farbe, -0.42, 0.66, 0, { rz: 0.05 });
      b.teil(quader(0.012, 0.16, 0.36), farbe, -0.565, 0.59, 0);
      // Bauer auf dem Bock
      b.teil(kasten(0.12, 0.18, 0.16, 0.04), '#5f7686', -0.1, 0.42, 0);
      b.teil(kugel(0.065, 8, 6), HAUT, -0.09, 0.58, 0);
      b.teil(kegel(0.14, 0.08, 8), J.stroh, -0.09, 0.66, 0);
      b.teil(zylinder(0.006, 0.006, 0.4, 4), J.bambus, 0.06, 0.56, 0.06, { rz: -1.0 });
      b.teil(zylinder(0.014, 0.014, 0.52, 5), J.holzDunkel, -0.36, 0.26, 0, { rx: Math.PI / 2 });
    },
    [
      ...[-1, 1].map(
        (s): Glied => ({
          pos: [-0.36, 0.26, s * 0.25],
          bau: (b) => {
            b.teil(zylinder(0.26, 0.26, 0.045, 14), J.holz, 0, 0, 0, { rx: Math.PI / 2 });
            b.teil(torus(0.25, 0.028), J.holzDunkel, 0, 0, 0);
            for (let k = 0; k < 2; k++) b.teil(quader(0.46, 0.05, 0.055), J.holzDunkel, 0, 0, 0, { rz: (k * Math.PI) / 2 });
          },
          tick: (o, t) => void (o.rotation.z = -t * 3.4),
        }),
      ),
      {
        pos: [0.08, 0.36, 0],
        bau: (b) => {
          b.teil(quader(0.03, 0.2, 0.03), dunkler(fell, 0.14), 0, -0.1, 0);
          b.teil(kugel(0.03, 5, 4), J.tusche, 0, -0.21, 0);
        },
        tick: (o, t) => void (o.rotation.x = Math.sin(t * 3 + i) * 0.5),
      },
    ],
    (t) => Math.abs(Math.sin(t * 5 + i)) * 0.01,
  );
}

// ---- Umland ------------------------------------------------------------------------------------------------------

/** Blütenregen: Kirschblüten lösen sich aus den Kronen und trudeln zu Boden (ein instanziertes Mesh) */
function bluetenregen(quellen: { x: number; y: number; z: number; r: number; h: number }[], n: number) {
  const geo = new THREE.PlaneGeometry(0.09, 0.06);
  const mat = new THREE.MeshStandardMaterial({ color: J.rosaHell, roughness: 0.9, side: THREE.DoubleSide, emissive: new THREE.Color(J.rosa), emissiveIntensity: 0.25 });
  const m = new THREE.InstancedMesh(geo, mat, n);
  m.userData.eigen = true;
  m.frustumCulled = false;
  m.castShadow = false;
  const rnd = (() => {
    let s = 4711;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
  })();
  const p = Array.from({ length: n }, () => {
    const q = quellen[Math.floor(rnd() * quellen.length)]!;
    const a = rnd() * TAU;
    const r = Math.sqrt(rnd()) * q.r;
    return { x: q.x + Math.cos(a) * r, z: q.z + Math.sin(a) * r, y: q.y, h: q.h, ph: rnd(), v: 0.05 + rnd() * 0.06, dreh: 1 + rnd() * 3, weit: 0.2 + rnd() * 0.5 };
  });
  const o = new THREE.Object3D();
  const setzen = (t: number) => {
    for (let i = 0; i < n; i++) {
      const q = p[i]!;
      const k = (t * q.v + q.ph) % 1;
      o.position.set(q.x + Math.sin(t * 0.7 + q.ph * 20) * q.weit + k * 0.8, q.y + q.h * (1 - k), q.z + Math.cos(t * 0.5 + q.ph * 13) * q.weit);
      o.rotation.set(t * q.dreh + q.ph * 6, t * q.dreh * 0.7, q.ph * 6);
      o.scale.setScalar(k > 0.96 ? (1 - k) * 25 : 1);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  };
  setzen(0);
  return { mesh: m, tick: setzen };
}

function umland(k: Parameters<NonNullable<DorfStil['umland']>>[0]): Umland {
  const rnd = k.rnd;
  const { minX, maxX, minZ, maxZ } = k.grenzen;
  const boden = (x: number, z: number) => Math.max(-0.1, k.hoehe(x, z));
  const quellen: { x: number; y: number; z: number; r: number; h: number }[] = [];
  const objekte: THREE.Object3D[] = [];
  const ticks: ((t: number, dt: number) => void)[] = [];
  // Vulkan am Horizont
  const vx = k.mitte.x + (maxX - minX) * 0.12;
  const vz = minZ - 58;
  const R0 = 29;
  const RT = 3.0;
  const H = 25;
  const rBei = (y: number) => R0 - ((R0 - RT) * y) / H;
  const u = umlandAus((b) => {
    // --- rote Torii an den Ausgängen: drei hintereinander, Steinlaternen und Banner am Weg ---
    for (const a of k.ausgaenge) {
      for (let i = 0; i < 3; i++) {
        const ab = 1.7 + i * 1.5;
        const x = a.dx ? (a.dx > 0 ? maxX + ab : minX - ab) : a.x;
        const z = a.dz ? (a.dz > 0 ? maxZ + ab : minZ - ab) : a.z;
        torii(b, x, boden(x, z) - 0.03, z, a.dx ? Math.PI / 2 : 0, 2.3 - i * 0.12, 3.3 - i * 0.2);
        if (i === 0)
          for (const s of [-1, 1]) {
            const lx = x + (a.dz ? s * 1.75 : a.dx * 0.75);
            const lz = z + (a.dx ? s * 1.75 : a.dz * 0.75);
            steinlaterne(b, lx, lz, boden(lx, lz), 1.5);
          }
        if (i === 2 && !k.sparsam)
          for (const s of [-1, 1]) {
            const lx = x + (a.dz ? s * 1.5 : a.dx * 1.0);
            const lz = z + (a.dx ? s * 1.5 : a.dz * 1.0);
            nobori(b, lx, boden(lx, lz), lz, s < 0 ? J.rot : J.indigo, { h: 2.6, ry: rnd() * 3 });
          }
      }
    }
    // --- Kirschbaum-Allee rund ums Dorf, dazwischen Bambuszaun und Steinlaternen ---
    let nr = 0;
    ringsum(k, 2.9, k.sparsam ? 5.2 : 3.6, (x, z, ry, lang, tor) => {
      if (tor) return;
      nr++;
      const s = 1.5 + rnd() * 0.55;
      kirsche(b, x, z, rnd, { y0: boden(x, z) - 0.03, s });
      quellen.push({ x, y: boden(x, z), z, r: 0.75 * s, h: 1.5 * s });
      if (!k.sparsam) {
        bambusZaun(b, x, boden(x, z), z, lang - 0.5, -ry, 0.5);
        if (nr % 3 === 0) {
          const ox = x + Math.cos(ry) * lang * 0.5;
          const oz = z - Math.sin(ry) * lang * 0.5;
          steinlaterne(b, ox, oz, boden(ox, oz), 1.4);
        }
      }
    });
    // --- der Vulkan: bewaldeter Fuß, blaugrauer Kegel, Schneekappe mit Zungen ---
    b.mit(vx, -0.5, vz, 0.3, () => {
      b.teil(zylinder(rBei(9), R0, 9, 14), '#5d8070', 0, 4.5, 0, { flach: true });
      b.teil(zylinder(rBei(18), rBei(9), 9, 14), '#6f87a6', 0, 13.5, 0, { flach: true });
      b.teil(zylinder(RT, rBei(18), H - 18, 14), '#f6f8fb', 0, (H + 18) / 2, 0, { flach: true });
      b.teil(zylinder(RT * 0.8, RT * 0.8, 0.1, 10), '#59657a', 0, H - 0.02, 0);
      for (let i = 0; i < 14; i++) {
        const a = ((i + 0.5) * TAU) / 14;
        const y = 18.1 - (i % 3) * 0.8;
        const r = rBei(y) + 0.02;
        b.teil(kegel(1.7, 4.2 + (i % 3) * 1.6, 4), '#f6f8fb', Math.cos(a) * r, y - 1.3 - (i % 3) * 0.45, Math.sin(a) * r, { flach: true, rz: Math.PI + Math.cos(a) * 0.86, rx: -Math.sin(a) * 0.86, sz: 0.5, sx: 0.5 });
      }
      for (let i = 0; i < 7; i++) {
        const a = i * 0.9 + 0.4;
        b.teil(ikosaeder(5 + (i % 3) * 1.6, 1), i % 2 ? '#5d8070' : '#6a8c72', Math.cos(a) * (R0 - 1), 0.5, Math.sin(a) * (R0 - 1), { flach: true, sy: 0.55 });
      }
    });
    // --- Reisterrassen am Hang im Osten, Bauernhaus obenauf ---
    {
      const tx = maxX + 9;
      const tz = k.mitte.z + (maxZ - minZ) * 0.12;
      const ty = boden(tx, tz) - 0.4;
      for (let i = 0; i < 5; i++) {
        const r = 5.4 - i * 0.85;
        const cx = tx + i * 1.25;
        b.teil(zylinder(r, r + 0.35, 0.6, 12), i % 2 ? '#8f9a5c' : '#7f9f58', cx, ty + 0.3 + i * 0.55, tz, { flach: true, sz: 1.5 });
        b.teil(zylinder(r - 0.3, r - 0.3, 0.03, 12), '#9ccfd2', cx, ty + 0.61 + i * 0.55, tz, { glanz: true, sz: 1.5 });
        if (!k.sparsam)
          for (let q = 0; q < 16; q++) {
            const a = Math.PI + (q / 15 - 0.5) * 2.4;
            for (const rr of [r - 0.55, r - 0.85]) b.teil(kegel(0.05, 0.2, 4), J.bambus, cx + Math.cos(a) * rr, ty + 0.7 + i * 0.55, tz + Math.sin(a) * rr * 1.5, { flach: true });
          }
      }
      const hx = tx + 5.6;
      b.mit(hx, ty + 2.8 + 0.61 - BODEN, tz, -Math.PI / 2, () => holzhaus(b, { w: 1.9, d: 1.4, h: 0.95, dachFarbe: J.stroh, dachH: 1.1, first: 0.9, putz: J.putzWarm, brett: J.holz, noren: false, fensterX: [0.6], tuerX: -0.4, tuerW: 0.6, zier: false, abzug: false }), 1.25);
      // Bauern mit Strohhut bei der Arbeit, Vogelscheuche
      for (const [fx, fz, lev] of [[-3.2, 1.5, 0], [-2.2, -2.6, 1], [-0.6, 2.4, 2], [-3.6, -1.0, 0]] as const) {
        const px = tx + fx + lev * 1.25;
        const py = ty + 0.62 + lev * 0.55;
        b.teil(kasten(0.2, 0.26, 0.16, 0.05), lev % 2 ? J.indigo : '#5f7686', px, py + 0.26, tz + fz, { rz: 0.5 });
        b.teil(kegel(0.24, 0.12, 8), J.stroh, px + 0.14, py + 0.46, tz + fz);
      }
      b.teil(quader(0.05, 1.1, 0.05), J.bambus, tx - 1.0, ty + 1.2 + 0.55, tz - 0.5);
      b.teil(quader(0.8, 0.05, 0.05), J.bambus, tx - 1.0, ty + 1.5 + 0.55, tz - 0.5);
      b.teil(kasten(0.5, 0.36, 0.08, 0.03), J.rotDunkel, tx - 1.0, ty + 1.42 + 0.55, tz - 0.5);
      b.teil(kegel(0.24, 0.14, 8), J.stroh, tx - 1.0, ty + 1.8 + 0.55, tz - 0.5);
    }
    // --- Bambushain mit Fuchs-Schrein im Nordwesten ---
    {
      const bx = minX - 7.5;
      const bz = minZ - 4.5;
      const n = k.sparsam ? 12 : 34;
      for (let i = 0; i < n; i++) {
        const a = rnd() * TAU;
        const r = 1.6 + Math.sqrt(rnd()) * 4.2;
        const px = bx + Math.cos(a) * r;
        const pz = bz + Math.sin(a) * r * 0.8;
        b.mit(px, boden(px, pz) - 0.05, pz, 0, () => bambusGruppe(b, 0, 0, rnd, { n: 4, h: 1.9, r: 0.3 }), 2.1 + rnd() * 0.8);
      }
      const by = boden(bx, bz) - 0.03;
      b.mit(bx, by, bz, Math.PI * 0.25, () => {
        b.teil(kasten(1.5, 0.3, 1.4, 0.04), J.stein, 0, 0.15, 0);
        b.teil(kasten(0.9, 0.9, 0.8, 0.02), J.rot, 0, 0.75, -0.1);
        b.teil(quader(0.5, 0.6, 0.03), J.holzDunkel, 0, 0.66, 0.31);
        for (const s of [-1, 1]) b.teil(quader(0.02, 0.6, 0.035), J.gold, s * 0.12, 0.66, 0.315);
        dach(b, 1.2, { w: 1.7, d: 1.6, h: 0.55, first: 0.7, zier: 'onigawara', sparren: false });
        for (const s of [-1, 1]) {
          // Füchse (Kitsune) als Wächter
          b.teil(kasten(0.3, 0.3, 0.3, 0.02), J.steinHell, s * 0.95, 0.15, 0.9);
          b.teil(kugel(0.13, 8, 6), J.papier, s * 0.95, 0.44, 0.9, { sy: 1.3 });
          b.teil(kugel(0.09, 8, 6), J.papier, s * 0.95, 0.68, 0.96);
          for (const q of [-1, 1]) b.teil(kegel(0.035, 0.1, 4), J.papier, s * 0.95 + q * 0.05, 0.8, 0.95);
          b.teil(kegel(0.04, 0.1, 5), J.papier, s * 0.95, 0.66, 1.06, { rx: Math.PI / 2 });
          b.teil(quader(0.1, 0.1, 0.02), J.rot, s * 0.95, 0.56, 1.0);
        }
        for (let i = 0; i < (k.sparsam ? 2 : 4); i++) torii(b, 0, 0, 1.9 + i * 1.0, 0, 1.1, 1.6);
        steinlaterne(b, 1.3, 1.6, 0, 1.3);
      });
    }
    // --- See im Westen: Insel mit Pavillon und rote Bogenbrücke; See im Osten: Fischer, Kraniche, Torii im Wasser ---
    const s0 = k.seen[0];
    if (s0) {
      b.mit(s0.x, -0.18, s0.z, 0, () => {
        b.teil(zylinder(1.7, 2.1, 0.5, 10), J.moos, 0, 0.1, 0, { flach: true });
        b.teil(zylinder(1.2, 1.2, 0.06, 6), J.steinHell, 0, 0.38, 0);
        for (let i = 0; i < 6; i++) b.teil(zylinder(0.07, 0.075, 1.15, 6), J.rot, Math.cos((i * TAU) / 6) * 1.0, 0.96, Math.sin((i * TAU) / 6) * 1.0);
        b.teil(zylinder(1.12, 1.12, 0.08, 6), J.rotDunkel, 0, 1.56, 0);
        dach(b, 1.6, { w: 2.9, d: 2.9, h: 1.0, first: 0.07, tief: 0.07, zier: 'knauf', ecke: 0.3, schwung: 2.0, sparren: false });
        chochin(b, 0, 1.52, 0, { farbe: J.papier, s: 1.3, fest: true, licht: false });
        kiefer(b, -1.25, 0.9, rnd, { y0: 0.3, s: 1.3 });
        // Bogenbrücke zum Ufer (Richtung Dorf)
        const w = Math.atan2(k.mitte.z - s0.z, k.mitte.x - s0.x);
        const lang = s0.r - 1.3;
        b.mit(Math.cos(w) * 1.5, 0.3, Math.sin(w) * 1.5, -w, () => {
          const n = 9;
          for (let i = 0; i < n; i++) {
            const t = (i + 0.5) / n;
            const y = Math.sin(t * Math.PI) * 0.75;
            const neig = Math.atan((Math.cos(t * Math.PI) * 0.75 * Math.PI) / lang);
            b.teil(kasten(lang / n + 0.06, 0.07, 0.9, 0.01), J.holz, t * lang, y, 0, { rz: neig });
            for (const s of [-1, 1]) {
              b.teil(quader(lang / n + 0.05, 0.05, 0.05), J.rot, t * lang, y + 0.45, s * 0.42, { rz: neig });
              b.teil(quader(0.05, 0.5, 0.05), J.rot, t * lang, y + 0.22, s * 0.42);
            }
          }
          for (const s of [-1, 1]) for (const e of [0, 1]) b.teil(kugel(0.07, 6, 5), J.gold, e * lang, 0.62, s * 0.42, { metall: true });
        });
      });
      kranich(b, s0.x + s0.r * 0.72, -0.2, s0.z + s0.r * 0.55, 2.2, 1.5);
    }
    const s1 = k.seen[1];
    if (s1) {
      torii(b, s1.x + s1.r * 0.35, -0.22, s1.z - s1.r * 0.3, 0.6, 1.8, 2.6);
      kranich(b, s1.x - s1.r * 0.8, -0.2, s1.z + s1.r * 0.45, 0.4, 1.6);
      kranich(b, s1.x - s1.r * 0.62, -0.2, s1.z + s1.r * 0.7, 1.9, 1.4);
      wippend(
        b,
        s1.x - s1.r * 0.2,
        -0.17,
        s1.z + s1.r * 0.25,
        (u) => {
          u.teil(kasten(1.7, 0.26, 0.6, 0.1), J.holzHell, 0, 0.1, 0);
          u.teil(kasten(0.36, 0.16, 0.42, 0.05), J.holzHell, 0.9, 0.22, 0, { rz: 0.4 });
          u.teil(kasten(0.22, 0.34, 0.26, 0.06), J.indigo, -0.3, 0.42, 0);
          u.teil(kegel(0.26, 0.14, 8), J.stroh, -0.3, 0.72, 0);
          u.teil(zylinder(0.012, 0.012, 1.5, 4), J.stroh, 0.2, 0.75, 0.2, { rz: -1.0 });
          u.teil(zylinder(0.02, 0.02, 0.7, 4), J.indigo, 0.8, 0.6, 0);
          u.teil(kugel(0.1, 8, 6), J.stroh, 0.8, 1.0, 0, { leuchten: LATERNE_WARM });
        },
        { hub: 0.04, tempo: 1.0, schaukel: 0.05, ry: 0.8 },
      );
    }
    // --- Kraniche ziehen im Keil über das Dorf ---
    const weite = Math.hypot(maxX - minX, maxZ - minZ) / 2;
    kreisend(
      b,
      k.mitte.x,
      11,
      k.mitte.z,
      weite + 5,
      (u) => {
        for (const [dx, dz] of [[0, 0], [-0.9, 0.8], [-0.9, -0.8], [-1.8, 1.6], [-1.8, -1.6]] as const)
          u.mit(dx, Math.abs(dz) * 0.15, dz, 0, () => {
            vogel(u, J.papier, 2.4);
            u.teil(kegel(0.03, 0.5, 4), J.tusche, 0.42, 0.0, 0, { rz: -Math.PI / 2 });
            u.teil(quader(0.4, 0.012, 0.012), J.tusche, -0.5, 0, 0);
            u.teil(kugel(0.05, 5, 4), J.rot, 0.2, 0.06, 0);
          });
      },
      { tempo: 0.09, hub: 0.6, neigung: 0.06 },
    );
    // --- Papierdrachen steigen am Dorfrand ---
    if (!k.sparsam)
      for (const [dx, dz, f] of [[minX - 3.5, maxZ + 2, J.rot], [maxX + 4, minZ - 2.5, J.indigo]] as const) {
        const dy = boden(dx, dz);
        b.lebendig(
          dx,
          dy,
          dz,
          (u) => {
            u.teil(zylinder(0.008, 0.008, 6.4, 3), J.papier, 0.9, 3.0, 0, { rz: -0.3, keinSchatten: true });
            u.mit(1.8, 6.0, 0, 0, () => {
              u.teil(kasten(0.9, 1.1, 0.02, 0.01), f, 0, 0, 0, { rz: 0.785 });
              u.teil(zylinder(0.22, 0.22, 0.03, 10), J.papier, 0, 0, 0, { rx: Math.PI / 2 });
              for (let i = 0; i < 4; i++) u.teil(quader(0.1, 0.16, 0.012), i % 2 ? J.papier : f, -0.12 * i, -0.9 - i * 0.26, 0, { rz: 0.3 });
            });
          },
          (obj, t) => {
            obj.rotation.z = Math.sin(t * 0.5) * 0.14 + Math.sin(t * 1.3) * 0.04;
            obj.rotation.x = Math.sin(t * 0.37 + 1) * 0.12;
          },
        );
      }
  });
  // Nebelband, das langsam um den Vulkan zieht
  const nebel = beweglich(
    (b) => {
      for (let i = 0; i < 7; i++) {
        const a = (i * TAU) / 7 + (i % 2) * 0.3;
        const r = rBei(11) + 1.8;
        b.teil(kugel(3.4 + (i % 3) * 1.1, 8, 5), '#ffffff', Math.cos(a) * r, 10.5 + (i % 3) * 0.9, Math.sin(a) * r, { sy: 0.22, transparent: 0.82, keinSchatten: true });
      }
      b.teil(kugel(1.5, 7, 5), '#ffffff', 0.8, H + 1.4, 0, { sy: 0.4, transparent: 0.6, keinSchatten: true });
    },
    [vx, -0.5, vz],
  );
  objekte.push(nebel);
  ticks.push((t) => void (nebel.rotation.y = t * 0.02));
  // Blütenregen: unter den Bäumen der Allee und ein Hauch über dem ganzen Dorf
  if (quellen.length) {
    const alle = [...quellen, ...quellen, ...quellen, { x: k.mitte.x, y: 0.2, z: k.mitte.z, r: Math.min(maxX - minX, maxZ - minZ) * 0.6, h: 7 }];
    const regen = bluetenregen(alle, k.sparsam ? 140 : 520);
    objekte.push(regen.mesh);
    ticks.push((t) => regen.tick(t));
  }
  // Nachts: Glühwürmchen im Bambushain, schwimmende Lichter auf dem Ostsee
  const funkelMat = new THREE.MeshBasicMaterial({ color: '#f6ffb0', transparent: true, opacity: 0, depthWrite: false });
  const lichtMat = new THREE.MeshBasicMaterial({ color: '#ffc46a', transparent: true, opacity: 0, depthWrite: false });
  const funken: THREE.Mesh[] = [];
  const nacht = new THREE.Group();
  const kugelGeo = new THREE.SphereGeometry(0.06, 6, 4);
  const boxGeo = new THREE.BoxGeometry(0.26, 0.22, 0.26);
  for (let i = 0; i < (k.sparsam ? 10 : 26); i++) {
    const m = new THREE.Mesh(kugelGeo, funkelMat);
    const a = rnd() * TAU;
    const r = Math.sqrt(rnd()) * 5;
    m.position.set(minX - 7.5 + Math.cos(a) * r, 0, minZ - 4.5 + Math.sin(a) * r * 0.8);
    m.position.y = boden(m.position.x, m.position.z) + 0.5 + rnd() * 2;
    m.userData = { eigen: true, y: m.position.y, x: m.position.x, ph: rnd() * 6 };
    funken.push(m);
    nacht.add(m);
  }
  const lichter: THREE.Mesh[] = [];
  const s1 = k.seen[1];
  if (s1)
    for (let i = 0; i < (k.sparsam ? 6 : 14); i++) {
      const m = new THREE.Mesh(boxGeo, lichtMat);
      const a = rnd() * TAU;
      const r = Math.sqrt(rnd()) * s1.r * 0.8;
      m.position.set(s1.x + Math.cos(a) * r, -0.08, s1.z + Math.sin(a) * r);
      m.userData = { eigen: true, a, r, ph: rnd() * 6 };
      lichter.push(m);
      nacht.add(m);
    }
  nacht.visible = false;
  objekte.push(nacht);
  ticks.push((t) => {
    if (!nacht.visible) return;
    for (const m of funken) {
      m.position.y = m.userData.y + Math.sin(t * 0.8 + m.userData.ph) * 0.4;
      m.position.x = m.userData.x + Math.sin(t * 0.5 + m.userData.ph * 2) * 0.5;
      m.scale.setScalar(0.6 + 0.6 * Math.abs(Math.sin(t * 1.7 + m.userData.ph)));
    }
    if (s1)
      for (const m of lichter) {
        const a = m.userData.a + t * 0.02;
        m.position.set(s1.x + Math.cos(a) * m.userData.r, -0.08 + Math.sin(t * 1.2 + m.userData.ph) * 0.015, s1.z + Math.sin(a) * m.userData.r);
      }
  });
  u.gruppe.add(...objekte);
  const alt = u.entsorgen;
  return {
    gruppe: u.gruppe,
    tick: (t, dt) => {
      for (const f of ticks) f(t, dt);
    },
    nacht: (dunkel) => {
      nacht.visible = dunkel > 0.25;
      funkelMat.opacity = Math.min(1, dunkel * 1.2);
      lichtMat.opacity = Math.min(0.95, dunkel * 1.1);
    },
    entsorgen: () => {
      for (const o of objekte) {
        o.removeFromParent();
        eigenesEntsorgen(o);
        o.traverse((x) => {
          if (x instanceof THREE.Mesh && !x.userData.eigen) x.geometry.dispose();
        });
      }
      kugelGeo.dispose();
      boxGeo.dispose();
      alt?.();
    },
  };
}

// ---- Stil --------------------------------------------------------------------------------------------------------

/** mehrere Geometrien zu einer (für die instanzierten Bäume des Waldes) */
function buendel(teile: { g: THREE.BufferGeometry; x?: number; y?: number; z?: number; rz?: number; rx?: number; s?: [number, number, number] }[]) {
  const n = new Netz();
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (const t of teile) {
    const g = t.g.index ? t.g.toNonIndexed() : t.g;
    e.set(t.rx ?? 0, 0, t.rz ?? 0);
    m.compose(new THREE.Vector3(t.x ?? 0, t.y ?? 0, t.z ?? 0), q.setFromEuler(e), new THREE.Vector3(...(t.s ?? [1, 1, 1])));
    const p = g.getAttribute('position');
    const mitte = new THREE.Vector3(t.x ?? 0, t.y ?? 0, t.z ?? 0);
    for (let i = 0; i < p.count; i += 3) {
      for (let j = 0; j < 3; j++) v[j]!.fromBufferAttribute(p, i + j).applyMatrix4(m);
      const c = v[0]!.clone().add(v[1]!).add(v[2]!).divideScalar(3).sub(mitte);
      n.tri(v[0]!.toArray() as P3, v[1]!.toArray() as P3, v[2]!.toArray() as P3, [c.x, c.y, c.z]);
    }
    if (g !== t.g) g.dispose();
    t.g.dispose();
  }
  return n.fertig();
}

const japan: DorfStil = {
  id: 'japan',
  gebaeude,
  deko,
  figur: { agent: samurai, buergermeister: shogun, bewohner },
  fahrzeug: (farbe, i) => (i % 3 === 0 ? rikscha(farbe, i) : i % 3 === 1 ? kago(farbe, i) : ochsenkarren(farbe, i)),
  fahrzeugFarben: [J.rot, J.indigo, '#5f8a5a', '#6a4a8a', J.gold, J.rotDunkel, '#3f7390', J.papier],
  gelaende: {
    boden: (h, jz) => {
      if (jz === 'winter') return { farbe: '#9db888', schnee: Math.min(0.95, 0.6 + Math.max(0, h) * 0.15) };
      const hoch = Math.min(1, Math.max(0, h) / 4);
      const basis = jz === 'herbst' ? '#a9b860' : jz === 'fruehling' ? '#8ecf66' : '#84c060';
      const c = new THREE.Color(basis).lerp(new THREE.Color('#5f9a6a'), hoch * 0.55);
      return { farbe: `#${c.getHexString()}`, schnee: 0 };
    },
    ufer: '#d2c7a4',
    see: '#4a9ab8',
    wasserFeld: { oben: '#57a7c2', grund: '#2f6f80', steine: [J.stein, J.steinDunkel], schilf: '#6f9a45', seerosen: true },
    huegel: 1.3,
    get wald() {
      const kf = kirschFarben();
      const af = ahornFarben();
      const nf = kiefernFarben();
      return [
        {
          // Kirsche: dunkler, gegabelter Stamm, Blütenwolken
          anteil: 0.34,
          groesse: [0.6, 1.05] as [number, number],
          teile: [
            { geo: () => buendel([{ g: new THREE.CylinderGeometry(0.07, 0.12, 0.7, 5), y: 0.35, rz: 0.1 }, { g: new THREE.CylinderGeometry(0.04, 0.06, 0.5, 5), x: -0.14, y: 0.85, rz: 0.5 }, { g: new THREE.CylinderGeometry(0.04, 0.06, 0.5, 5), x: 0.13, y: 0.85, rz: -0.5 }]), farben: ['#4a3428', '#3b2a20'], y: 0, flach: false },
            { geo: () => buendel([{ g: new THREE.IcosahedronGeometry(0.5, 1), y: 1.35 }, { g: new THREE.IcosahedronGeometry(0.36, 0), x: -0.42, y: 1.1, z: 0.1 }, { g: new THREE.IcosahedronGeometry(0.34, 0), x: 0.4, y: 1.15, z: -0.1 }]), farben: kf, y: 0 },
            { geo: () => buendel([{ g: new THREE.IcosahedronGeometry(0.28, 0), x: 0.08, y: 1.72, z: 0.1 }, { g: new THREE.IcosahedronGeometry(0.26, 0), x: 0, y: 1.12, z: 0.4 }]), farben: [...kf].reverse(), y: 0 },
          ],
        },
        {
          // Kiefer: krummer Stamm, flache Nadelteller
          anteil: 0.26,
          groesse: [0.7, 1.25] as [number, number],
          teile: [
            { geo: () => buendel([{ g: new THREE.CylinderGeometry(0.06, 0.11, 0.8, 5), x: 0.06, y: 0.4, rz: -0.18 }, { g: new THREE.CylinderGeometry(0.045, 0.06, 0.7, 5), x: 0.02, y: 1.05, rz: 0.3 }, { g: new THREE.CylinderGeometry(0.03, 0.045, 0.5, 5), x: -0.28, y: 0.85, rz: 1.1 }]), farben: ['#7a5236', '#6a4630'], y: 0, flach: false },
            { geo: () => buendel([{ g: new THREE.IcosahedronGeometry(0.44, 1), x: -0.1, y: 1.45, s: [1, 0.38, 1] }, { g: new THREE.IcosahedronGeometry(0.32, 1), x: -0.52, y: 0.98, s: [1, 0.4, 1] }]), farben: nf, y: 0 },
            { geo: () => buendel([{ g: new THREE.IcosahedronGeometry(0.3, 1), x: 0.3, y: 1.1, z: -0.1, s: [1, 0.4, 1] }, { g: new THREE.IcosahedronGeometry(0.24, 1), x: -0.02, y: 1.74, s: [1, 0.42, 1] }]), farben: [...nf].reverse(), y: 0 },
          ],
        },
        {
          // Ahorn: breite, leuchtende Krone
          anteil: 0.2,
          groesse: [0.55, 0.95] as [number, number],
          teile: [
            { geo: () => new THREE.CylinderGeometry(0.06, 0.11, 0.7, 5), farben: ['#5a4030'], y: 0.35, flach: false },
            { geo: () => buendel([{ g: new THREE.IcosahedronGeometry(0.5, 1), y: 0, s: [1.25, 0.7, 1.25] }, { g: new THREE.IcosahedronGeometry(0.3, 0), x: 0.1, y: 0.34 }]), farben: af, y: 1.0 },
          ],
        },
        {
          // Bambus: drei schlanke Halme mit Blattbüscheln
          anteil: 0.2,
          groesse: [0.8, 1.4] as [number, number],
          teile: [
            { geo: () => buendel([{ g: new THREE.CylinderGeometry(0.022, 0.03, 2.2, 4), y: 1.1, rz: 0.05 }, { g: new THREE.CylinderGeometry(0.02, 0.028, 1.9, 4), x: 0.18, y: 0.95, z: 0.1, rz: -0.08 }, { g: new THREE.CylinderGeometry(0.02, 0.028, 1.7, 4), x: -0.14, y: 0.85, z: -0.12, rz: 0.1 }]), farben: [J.bambus, '#a8bd5c', J.bambusDunkel], y: 0, flach: false },
            { geo: () => buendel([{ g: new THREE.IcosahedronGeometry(0.2, 0), x: -0.06, y: 2.2, s: [1.5, 0.5, 1.2] }, { g: new THREE.IcosahedronGeometry(0.18, 0), x: 0.26, y: 1.85, z: 0.1, s: [1.5, 0.5, 1.2] }, { g: new THREE.IcosahedronGeometry(0.17, 0), x: -0.24, y: 1.65, z: -0.12, s: [1.5, 0.5, 1.2] }, { g: new THREE.IcosahedronGeometry(0.15, 0), x: 0.1, y: 1.45, z: 0.14, s: [1.4, 0.5, 1.2] }, { g: new THREE.IcosahedronGeometry(0.14, 0), x: -0.12, y: 1.25, z: 0.05, s: [1.4, 0.5, 1.2] }]), farben: [J.bambusDunkel, '#6f9a45', '#4f7f3a'], y: 0 },
          ],
        },
      ];
    },
    strasse: {
      belag: '#c4b08a',
      markierung: null,
      zebra: null,
      bordstein: '#908c80',
      // festgetretener Sandweg: Trittplatten, Radspuren, hier und da Kirschblüten
      extra: (b, f) => {
        for (let i = 0; i < 4; i++) b.teil(kasten(0.2 + f.rnd() * 0.12, 0.012, 0.16 + f.rnd() * 0.08, 0.004), f.rnd() < 0.5 ? '#b3a88f' : '#a89c84', (f.rnd() - 0.5) * 1.0, 0.052, (f.rnd() - 0.5) * 1.0, { ry: f.rnd() * 0.6, keinSchatten: true });
        if (f.grad <= 2) for (const s of [-1, 1]) b.teil(quader(f.ow ? FELD : 0.045, 0.004, f.ow ? 0.045 : FELD), '#b59f78', f.ow ? 0 : s * 0.22, 0.0525, f.ow ? s * 0.22 : 0, { keinSchatten: true });
        for (let i = 0; i < 3; i++) if (f.rnd() < 0.6) b.teil(scheibe(0.03, 5), J.rosa, (f.rnd() - 0.5) * 1.1, 0.056, (f.rnd() - 0.5) * 1.1, { keinSchatten: true });
      },
    },
    blumen: [J.rosa, J.rosaHell, '#ffffff', '#e86a8a', '#b79ae0', '#f2d36a'],
  },
  himmel: {
    tag: '#cfe6ee',
    abend: '#f3a988',
    nacht: '#0f1830',
    licht: { obenTag: '#e2f1ff', obenNacht: '#4a5a96', bodenTag: '#7d9a5a', bodenNacht: '#1b2420', sonne: '#fff1d6', mond: '#b0bcff' },
    sterne: 'nachts',
    wolken: '#fff7f3',
    voegel: '#3a3a40',
    sicht: 0.95,
    fensterLicht: '#ffc978',
    glas: '#efe5ca',
    rauch: '#e8e4dc',
  },
  umland,
  wetter: 'normal',
  jahreszeiten: true,
};
export default japan;
