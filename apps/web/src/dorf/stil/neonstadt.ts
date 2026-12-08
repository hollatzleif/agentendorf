import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { DekoArt } from '@dorf/shared';
import { Bausatz, canvasTextur, glas, halbkugel, ikosaeder, kasten, kegel, kugel, quader, scheibe, torus, zylinder, type TeilOpt } from '../bausatz';
import { BODEN, FELD, PLATZ, schachfigur } from '../modelle';
import { laubFarben, nadelFarben, type Jahreszeit } from '../jahreszeit';
import type { Bauer, DekoBauer, DorfStil, Fahrzeug, GebaeudeArt, Kostuem, Umland, UmlandKontext } from './typ';
import { beweglich, drehend, fenster, kleintier, kreisend, kuppel, pendelnd, pendler, pulsierend, pyramide, satteldach, turmUhr, umlandAus, wehend, wippend } from './teile';

/**
 * E270 – Neonstadt: eine freundliche Großstadt der Zukunft. Dunkle Türme aus Glas und Metall mit leuchtenden Kanten,
 * Reklametafeln mit erfundenen Zeichen, Hologramme, Antennen, Lüftungen und Dachgärten. Der Bürgermeister ist ein
 * Konzernchef mit Hologramm-Krawatte, die Agenten sind Roboter (api = cyan, Abo = magenta), auf den Leuchtstraßen
 * schweben Autos, Taxis und Lieferdrohnen. Rundherum: Skyline, Hochbahn mit Zug, drehende Leuchtreklame, Drohnenschwärme.
 */

const N = {
  // Fassaden von dunkel nach hell
  nacht: '#1d2138',
  stahl: '#2b3154',
  stahlHell: '#3b4470',
  schiefer: '#525c8c',
  keramik: '#d3daf2',
  chrom: '#aeb8d8',
  kante: '#13162a',
  // Boden
  gehsteig: '#3c4366',
  platte: '#2b304c',
  fuge: '#414a74',
  // Dächer (werden bei Frist rot, im Winter weiß)
  dach: '#5a4590',
  dachHell: '#6d58a6',
  // Neon
  cyan: '#3ee6ff',
  magenta: '#ff4fc3',
  gold: '#ffc857',
  gruen: '#7dff9a',
  violett: '#a47bff',
  rot: '#ff5a66',
  weiss: '#eef3ff',
  // Grün und Wasser
  laub: '#3fae6e',
  laubHell: '#62c987',
  laubDunkel: '#2c7f58',
  wasser: '#2a78c2',
  goldMetall: '#e0a93a',
};
const NEON = [N.cyan, N.magenta, N.gold, N.violett, N.gruen];
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
type Geo = THREE.BufferGeometry;
const PI = Math.PI;

/** Leuchtendes Teil: Farbe = Leuchtfarbe (je Neonfarbe genau EIN Material) */
const neon = (b: Bausatz, geo: Geo, farbe: string, x: number, y: number, z: number, o: TeilOpt = {}) => b.teil(geo, farbe, x, y, z, { ...o, leuchten: farbe, keinSchatten: true });
/** Hologramm: leuchtend und halb durchsichtig */
const holo = (b: Bausatz, geo: Geo, farbe: string, x: number, y: number, z: number, o: TeilOpt = {}) => b.teil(geo, farbe, x, y, z, { ...o, leuchten: farbe, transparent: 0.55, keinSchatten: true });
/** Chrom/Metall */
const chr = (b: Bausatz, geo: Geo, x: number, y: number, z: number, o: TeilOpt = {}) => b.teil(geo, N.chrom, x, y, z, { ...o, metall: true });
/** Goldmetall (Münzen, Barren, Beschläge) */
const gold = (b: Bausatz, geo: Geo, x: number, y: number, z: number, o: TeilOpt = {}) => b.teil(geo, N.goldMetall, x, y, z, { ...o, metall: true });
/** Vitrinenglas (durchsichtig, leuchtet nicht) */
const vitrine = (b: Bausatz, geo: Geo, x: number, y: number, z: number, o: TeilOpt = {}) => b.teil(geo, '#bfe6ff', x, y, z, { ...o, transparent: 0.3, keinSchatten: true });

/** Grundstück: dunkle Platten mit Fugen, Leuchtwinkel an den Ecken */
function platz(b: Bausatz, o: { flaeche?: string; fugen?: boolean; ecken?: string; platten?: number } = {}) {
  grundplatteN(b, o.flaeche ?? N.platte, o.fugen !== false, o.platten ?? 6);
  const e = (PLATZ - 0.7) / 2 - 0.1;
  const f = o.ecken ?? N.cyan;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      neon(b, quader(0.42, 0.012, 0.035), f, sx * (e - 0.21), BODEN + 0.012, sz * e);
      neon(b, quader(0.035, 0.012, 0.42), f, sx * e, BODEN + 0.012, sz * (e - 0.21));
    }
}
function grundplatteN(b: Bausatz, flaeche: string, fugen: boolean, n: number) {
  b.teil(kasten(PLATZ, 0.14, PLATZ, 0.05), N.kante, 0, 0.07, 0);
  b.teil(kasten(PLATZ - 0.1, 0.16, PLATZ - 0.1, 0.04), N.gehsteig, 0, 0.08, 0);
  const innen = PLATZ - 0.7;
  b.teil(kasten(innen, 0.19, innen, 0.05), flaeche, 0, 0.09, 0);
  if (!fugen) return;
  for (let i = 1; i < n; i++) {
    const t = -innen / 2 + (i * innen) / n;
    b.teil(quader(0.02, 0.006, innen - 0.1), N.fuge, t, BODEN + 0.008, 0, { keinSchatten: true });
    b.teil(quader(innen - 0.1, 0.006, 0.02), N.fuge, 0, BODEN + 0.008, t, { keinSchatten: true });
  }
  // Blindenleitstreifen am Gehsteig (kleine helle Noppen-Platten vorn)
  for (let i = -4; i <= 4; i++) b.teil(quader(0.3, 0.006, 0.08), N.schiefer, i * 0.5, 0.166, PLATZ / 2 - 0.2, { keinSchatten: true });
}
/** Leuchtpfad vom Gehsteig zur Tür: helle Platte, zwei Lichtleisten, Pfeile */
function pfad(b: Bausatz, z0: number, x = 0, breite = 0.7, farbe = N.cyan) {
  const z1 = PLATZ / 2 - 0.3;
  if (z1 <= z0) return;
  const l = z1 - z0;
  b.teil(quader(breite, 0.012, l), N.stahlHell, x, BODEN + 0.008, (z0 + z1) / 2, { keinSchatten: true });
  for (const s of [-1, 1]) neon(b, quader(0.03, 0.014, l), farbe, x + s * (breite / 2), BODEN + 0.012, (z0 + z1) / 2);
  for (let zz = z0 + 0.3; zz < z1 - 0.12; zz += 0.42) for (const s of [-1, 1]) neon(b, quader(0.15, 0.014, 0.028), farbe, x + s * 0.05, BODEN + 0.014, zz, { ry: s * 0.75 });
}

/** Leuchtring um ein Rechteck (Gesimslicht) */
function ring(b: Bausatz, w: number, d: number, y: number, farbe: string, x = 0, z = 0, dick = 0.035) {
  for (const s of [-1, 1]) {
    neon(b, quader(w, dick, 0.03), farbe, x, y, z + (s * d) / 2);
    neon(b, quader(0.03, dick, d), farbe, x + (s * w) / 2, y, z);
  }
}
interface BlockOpt {
  x?: number;
  z?: number;
  y0?: number;
  farbe?: string;
  /** Farbe der leuchtenden Eckkanten (null = keine) */
  kante?: string | null;
  r?: number;
  sockel?: string;
  /** Leuchtband an der Oberkante */
  band?: string;
}
/** Baukörper eines Turms: abgerundeter Kasten, leuchtende Eckkanten, optional Sockel und Leuchtband */
function block(b: Bausatz, w: number, h: number, d: number, o: BlockOpt = {}) {
  const x = o.x ?? 0;
  const z = o.z ?? 0;
  const y0 = o.y0 ?? BODEN;
  b.teil(kasten(w, h, d, o.r ?? 0.05), o.farbe ?? N.stahl, x, y0 + h / 2, z);
  if (o.sockel) b.teil(kasten(w + 0.1, 0.16, d + 0.1, 0.03), o.sockel, x, y0 + 0.08, z);
  if (o.kante !== null) {
    const f = o.kante ?? N.cyan;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) neon(b, quader(0.035, h - 0.14, 0.035), f, x + sx * (w / 2 - 0.004), y0 + h / 2, z + sz * (d / 2 - 0.004));
  }
  if (o.band) ring(b, w + 0.02, d + 0.02, y0 + h - 0.07, o.band, x, z);
}
/** Fensterband auf einer Wand (Blick +z lokal): dunkler Rahmen, Glas, Sprossen */
function fband(b: Bausatz, x: number, y: number, z: number, ry: number, w: number, h = 0.24, rahmen = N.kante) {
  b.mit(x, y, z, ry, () => {
    b.teil(kasten(w + 0.06, h + 0.06, 0.04, 0.012), rahmen, 0, 0, 0.005);
    b.teil(quader(w, h, 0.02), glas(), 0, 0, 0.025);
    const n = Math.max(1, Math.round(w / 0.32));
    for (let i = 1; i < n; i++) b.teil(quader(0.02, h, 0.03), rahmen, -w / 2 + (i * w) / n, 0, 0.028);
  });
}
/** Fensterbänder in n Etagen auf den gewählten Seiten (0 vorn, 1 rechts, 2 hinten, 3 links) eines Blocks */
function etagen(b: Bausatz, w: number, d: number, y0: number, n: number, abstand: number, o: { x?: number; z?: number; h?: number; seiten?: number[]; rand?: number } = {}) {
  for (const k of o.seiten ?? [0, 1, 2, 3])
    b.mit(o.x ?? 0, 0, o.z ?? 0, (k * PI) / 2, () => {
      const breit = (k % 2 ? d : w) - (o.rand ?? 0.3);
      for (let i = 0; i < n; i++) fband(b, 0, y0 + i * abstand, (k % 2 ? w : d) / 2, 0, breit, o.h ?? 0.2);
    });
}
/** Flachdach ('dach') mit Aufkantung ('dach2') */
function flachdach(b: Bausatz, w: number, d: number, y: number, x = 0, z = 0, farbe = N.dach) {
  b.teil(kasten(w + 0.14, 0.1, d + 0.14, 0.03), farbe, x, y + 0.05, z, { name: 'dach' });
  b.teil(kasten(w - 0.3, 0.05, d - 0.3, 0.02), N.dachHell, x, y + 0.115, z, { name: 'dach2' });
}

// ---- Leuchtschrift ---------------------------------------------------------------------------------------

/** Erfundene Zeichen der Neonstadt: Striche in einem Kästchen (−0,5 … 0,5) */
const GLYPHEN: [number, number, number, number][][] = [
  [[-0.4, 0.5, 0.4, 0.5], [-0.3, 0.5, -0.3, -0.5], [0.3, 0.5, 0.3, -0.1]],
  [[-0.4, 0.5, 0.4, 0.5], [0.4, 0.5, -0.4, -0.5], [-0.4, -0.5, 0.4, -0.5], [-0.15, 0, 0.15, 0]],
  [[-0.4, -0.5, -0.4, 0.5], [-0.4, 0.5, 0.4, 0.5], [0.4, 0.5, 0.4, -0.5], [-0.05, -0.5, 0.4, -0.5], [0, 0.15, 0, -0.15]],
  [[0, -0.5, 0, 0], [0, 0, -0.4, 0.5], [0, 0, 0.4, 0.5], [-0.4, -0.5, 0.4, -0.5]],
  [[-0.4, 0.45, 0.4, 0.45], [-0.4, 0, 0.2, 0], [-0.4, -0.45, 0.4, -0.45], [0.4, 0.45, 0.4, 0]],
  [[0, 0.5, 0.4, 0], [0.4, 0, 0, -0.5], [0, -0.5, -0.4, 0], [-0.4, 0, 0, 0.5], [-0.12, 0, 0.12, 0]],
  [[-0.4, 0.5, 0.4, 0.5], [0, 0.5, 0, -0.5], [-0.4, -0.5, -0.12, -0.5], [0.12, -0.5, 0.4, -0.5]],
  [[0.2, 0.5, -0.3, 0], [-0.3, 0, 0.3, 0], [0.3, 0, -0.2, -0.5]],
  [[-0.4, 0.2, 0.4, 0.2], [-0.4, -0.2, 0.4, -0.2], [-0.15, 0.5, -0.15, -0.5], [0.15, 0.5, 0.15, -0.1]],
  [[-0.4, -0.5, -0.4, 0.2], [-0.4, 0.2, 0, 0.5], [0, 0.5, 0.4, 0.2], [0.4, 0.2, 0.4, -0.5], [-0.4, -0.15, 0.4, -0.15]],
];
/** Sonderzeichen: Pfeil hoch/runter, Umschlag, </> … */
const SYMBOL = {
  hoch: [[0, -0.5, 0, 0.5], [0, 0.5, -0.35, 0.1], [0, 0.5, 0.35, 0.1]],
  runter: [[0, 0.5, 0, -0.5], [0, -0.5, -0.35, -0.1], [0, -0.5, 0.35, -0.1]],
  kleiner: [[0.3, 0.45, -0.3, 0], [-0.3, 0, 0.3, -0.45]],
  groesser: [[-0.3, 0.45, 0.3, 0], [0.3, 0, -0.3, -0.45]],
  schraeg: [[0.22, 0.5, -0.22, -0.5]],
  umschlag: [[-0.5, 0.35, 0.5, 0.35], [-0.5, -0.35, 0.5, -0.35], [-0.5, 0.35, -0.5, -0.35], [0.5, 0.35, 0.5, -0.35], [-0.5, 0.35, 0, -0.05], [0.5, 0.35, 0, -0.05]],
  rechts: [[-0.5, 0, 0.5, 0], [0.5, 0, 0.15, 0.3], [0.5, 0, 0.15, -0.3]],
  zickzack: [[-0.5, -0.3, -0.25, 0.05], [-0.25, 0.05, 0, -0.15], [0, -0.15, 0.25, 0.3], [0.25, 0.3, 0.5, 0.15]],
} satisfies Record<string, [number, number, number, number][]>;
function striche(b: Bausatz, s: [number, number, number, number][], x: number, y: number, z: number, g: number, farbe: string, dick = 0.13) {
  for (const [x1, y1, x2, y2] of s) {
    const dx = (x2 - x1) * g;
    const dy = (y2 - y1) * g;
    neon(b, quader(Math.hypot(dx, dy) + dick * g, dick * g, 0.014), farbe, x + ((x1 + x2) / 2) * g, y + ((y1 + y2) / 2) * g, z, { rz: Math.atan2(dy, dx) });
  }
}
const zeichen = (b: Bausatz, nr: number, x: number, y: number, z: number, g: number, farbe: string) => striche(b, GLYPHEN[((nr % GLYPHEN.length) + GLYPHEN.length) % GLYPHEN.length]!, x, y, z, g, farbe);
/** Reklametafel mit erfundenen Zeichen (hoch = untereinander) */
function reklame(b: Bausatz, nrn: number[], x: number, y: number, z: number, ry: number, g: number, farbe: string, o: { hoch?: boolean; rand?: string; ohneGrund?: boolean } = {}) {
  const n = nrn.length;
  const lang = n * g * 1.3 + g * 0.3;
  const kurz = g * 1.5;
  b.mit(x, y, z, ry, () => {
    if (!o.ohneGrund) {
      b.teil(kasten(o.hoch ? kurz : lang, o.hoch ? lang : kurz, 0.05, 0.015), N.kante, 0, 0, 0);
      const rw = (o.hoch ? kurz : lang) - 0.04;
      const rh = (o.hoch ? lang : kurz) - 0.04;
      const rf = o.rand ?? farbe;
      for (const s of [-1, 1]) {
        neon(b, quader(rw, 0.02, 0.012), rf, 0, (s * rh) / 2, 0.028);
        neon(b, quader(0.02, rh, 0.012), rf, (s * rw) / 2, 0, 0.028);
      }
    }
    nrn.forEach((nr, i) => {
      const t = (i - (n - 1) / 2) * g * 1.3;
      zeichen(b, nr, o.hoch ? 0 : t, o.hoch ? -t : 0, 0.034, g, farbe);
    });
  });
}

const tafelMat = new Map<string, THREE.MeshStandardMaterial>();
/** Leuchtschild mit lesbarer Schrift (eigene Textur, leuchtet auch nachts) */
function neonTafel(b: Bausatz, text: string, x: number, y: number, z: number, ry: number, w: number, h: number, farbe = N.cyan) {
  const k = `${text}|${w}|${h}|${farbe}`;
  let m = tafelMat.get(k);
  if (!m) {
    const px = 512;
    const ph = Math.max(32, Math.round((px * h) / w));
    const map = canvasTextur(px, ph, (c) => {
      c.fillStyle = '#0b0e20';
      c.fillRect(0, 0, px, ph);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      let g = ph * 0.68;
      c.font = `800 ${g}px system-ui, sans-serif`;
      while (c.measureText(text).width > px * 0.86 && g > 8) c.font = `800 ${(g -= 2)}px system-ui, sans-serif`;
      c.shadowColor = farbe;
      c.shadowBlur = ph * 0.22;
      c.fillStyle = farbe;
      c.fillText(text, px / 2, ph / 2 + ph * 0.04);
      c.fillText(text, px / 2, ph / 2 + ph * 0.04);
      c.shadowBlur = 0;
      c.globalAlpha = 0.5;
      c.fillStyle = '#ffffff';
      c.fillText(text, px / 2, ph / 2 + ph * 0.04);
    });
    m = new THREE.MeshStandardMaterial({ roughness: 0.5, map, emissive: new THREE.Color('#ffffff'), emissiveMap: map, emissiveIntensity: 0.85 });
    m.userData.geteilt = true;
    tafelMat.set(k, m);
  }
  b.mit(x, y, z, ry, () => {
    b.teil(kasten(w + 0.07, h + 0.07, 0.05, 0.015), N.kante, 0, 0, 0);
    b.teil(quader(w, h, 0.01), m!, 0, 0, 0.03, { keinSchatten: true });
  });
}

// ---- Kleinteile ------------------------------------------------------------------------------------------

/** Blinklicht (Antennenspitze, Warnleuchte) */
function blinker(b: Bausatz, x: number, y: number, z: number, farbe = N.rot, r = 0.04, tempo = 1.1) {
  b.lebendig(x, y, z, (u) => neon(u, kugel(r, 6, 5), farbe, 0, 0, 0), (obj, t) => obj.scale.setScalar((t * tempo) % 1 < 0.55 ? 1 : 0.25));
}
/** Antennenmast mit Querstreben; blink = blinkende Spitze (ein bewegliches Teil) */
function antenne(b: Bausatz, x: number, y: number, z: number, h = 0.9, farbe = N.rot, blink = false) {
  chr(b, zylinder(0.012, 0.024, h, 5), x, y + h / 2, z);
  chr(b, quader(0.2, 0.012, 0.012), x, y + h * 0.45, z);
  chr(b, quader(0.012, 0.012, 0.14), x, y + h * 0.68, z);
  if (blink) blinker(b, x, y + h + 0.03, z, farbe);
  else neon(b, kugel(0.035, 6, 5), farbe, x, y + h + 0.03, z);
}
/** Klimagerät mit drehendem Lüfter (Blick +z lokal) */
function klima(b: Bausatz, x: number, y: number, z: number, ry = 0, dreht = true) {
  b.mit(x, y, z, ry, () => {
    b.teil(kasten(0.38, 0.28, 0.2, 0.02), N.schiefer, 0, 0.14, 0);
    b.teil(zylinder(0.11, 0.11, 0.02, 10), N.kante, 0, 0.14, 0.102, { rx: PI / 2 });
    const fluegel = (u: Bausatz) => {
      for (let i = 0; i < 3; i++) chr(u, quader(0.19, 0.035, 0.008), 0, 0, 0, { rz: (i * PI) / 3 });
    };
    if (dreht) drehend(b, 0, 0.14, 0.116, fluegel, { tempo: 7 });
    else b.mit(0, 0.14, 0.116, 0, () => fluegel(b));
    for (const s of [-1, 1]) b.teil(quader(0.02, 0.1, 0.02), N.kante, s * 0.15, -0.03, -0.05);
  });
}
/** Lüftungsschacht auf einem Dach – gibt den Rauch-Austritt zurück */
function schlot(b: Bausatz, x: number, y: number, z: number, h = 0.36) {
  b.teil(kasten(0.3, h, 0.3, 0.03), N.schiefer, x, y + h / 2, z);
  for (let i = 0; i < 3; i++) b.teil(quader(0.31, 0.02, 0.31), N.kante, x, y + 0.08 + i * 0.08, z, { keinSchatten: true });
  chr(b, zylinder(0.09, 0.11, 0.16, 8), x, y + h + 0.08, z);
  return V(x, y + h + 0.22, z);
}
/** Dachgarten: Pflanztrog mit Büschen, Leuchtblüten und (optional) einem Bäumchen */
function garten(b: Bausatz, x: number, y: number, z: number, w: number, d: number, rnd: () => number, baum = false) {
  b.teil(kasten(w, 0.14, d, 0.03), N.schiefer, x, y + 0.07, z);
  b.teil(quader(w - 0.08, 0.02, d - 0.08), N.laubDunkel, x, y + 0.142, z, { keinSchatten: true });
  const n = Math.max(3, Math.round(w * d * 6));
  for (let i = 0; i < n; i++) {
    const px = x + (rnd() - 0.5) * (w - 0.24);
    const pz = z + (rnd() - 0.5) * (d - 0.24);
    b.teil(ikosaeder(0.09 + rnd() * 0.06, 0), i % 2 ? N.laub : N.laubHell, px, y + 0.2, pz, { flach: true });
    if (i % 3 === 0) neon(b, kugel(0.028, 5, 4), NEON[i % 3]!, px + 0.05, y + 0.3, pz + 0.03);
  }
  if (baum) {
    b.teil(zylinder(0.03, 0.045, 0.4, 5), '#5a4a4a', x, y + 0.34, z);
    b.teil(ikosaeder(0.26, 1), N.laub, x, y + 0.66, z, { flach: true });
    b.teil(ikosaeder(0.16, 0), N.laubHell, x + 0.12, y + 0.82, z + 0.05, { flach: true });
  }
}
/** Pflanzkübel aus Keramik mit Leuchtrand */
function kuebelN(b: Bausatz, x: number, y: number, z: number, s = 1, farbe = N.magenta) {
  b.mit(x, y, z, 0, () => {
    b.teil(zylinder(0.17, 0.12, 0.24, 8), N.keramik, 0, 0.12, 0);
    neon(b, zylinder(0.176, 0.176, 0.022, 8), farbe, 0, 0.2, 0);
    b.teil(ikosaeder(0.19, 1), N.laub, 0, 0.37, 0, { flach: true });
    b.teil(ikosaeder(0.11, 0), N.laubHell, 0.09, 0.5, 0.04, { flach: true });
  }, s);
}
/** Straßenleuchte: schlanker Mast mit Leuchtring */
function leuchte(b: Bausatz, x: number, y: number, z: number, h = 1.0, farbe = N.cyan) {
  chr(b, zylinder(0.02, 0.032, h, 6), x, y + h / 2, z);
  b.teil(zylinder(0.06, 0.07, 0.05, 8), N.kante, x, y + 0.025, z);
  neon(b, torus(0.075, 0.018), farbe, x, y + h, z, { rx: PI / 2 });
  neon(b, kugel(0.035, 6, 5), farbe, x, y + h, z);
  b.licht(x, y + h, z, 1.7);
}
/** Sockel eines Hologramm-Projektors */
function holoSockel(b: Bausatz, x: number, y: number, z: number, r = 0.2, farbe = N.cyan) {
  b.teil(zylinder(r, r * 1.2, 0.08, 10), N.schiefer, x, y + 0.04, z);
  neon(b, zylinder(r * 0.78, r * 0.78, 0.02, 10), farbe, x, y + 0.086, z);
}
/** Schiebetür aus Glas mit Leuchtrahmen und Trittplatte (Unterkante BODEN, Blick +z) */
function tuerN(b: Bausatz, x: number, z: number, ry: number, o: { w?: number; h?: number; farbe?: string; y0?: number } = {}) {
  const w = o.w ?? 0.6;
  const h = o.h ?? 0.9;
  const f = o.farbe ?? N.cyan;
  b.mit(x, o.y0 ?? BODEN, z, ry, () => {
    b.teil(kasten(w + 0.18, h + 0.12, 0.08, 0.02), N.kante, 0, (h + 0.12) / 2, 0.01);
    for (const s of [-1, 1]) b.teil(quader(w / 2 - 0.02, h - 0.04, 0.02), glas(), s * (w / 4), h / 2, 0.052);
    b.teil(quader(0.02, h, 0.03), N.kante, 0, h / 2, 0.056);
    neon(b, quader(w + 0.1, 0.03, 0.02), f, 0, h + 0.065, 0.056);
    for (const s of [-1, 1]) neon(b, quader(0.022, h, 0.02), f, s * (w / 2 + 0.05), h / 2, 0.056);
    b.teil(kasten(w + 0.4, 0.04, 0.3, 0.01), N.stahlHell, 0, 0.02, 0.2);
    neon(b, quader(w + 0.24, 0.012, 0.028), f, 0, 0.044, 0.31);
    chr(b, kasten(0.05, 0.09, 0.02, 0.008), w / 2 + 0.14, h * 0.56, 0.05);
  });
}
/** Frachtcontainer mit Rippen und Leuchtkennung */
function container(b: Bausatz, x: number, y: number, z: number, ry: number, farbe: string, s = 1, licht = N.cyan) {
  b.mit(x, y, z, ry, () => {
    b.teil(kasten(0.52, 0.27, 0.27, 0.02), farbe, 0, 0.135, 0);
    for (let i = -2; i <= 2; i++) b.teil(quader(0.014, 0.23, 0.276), N.kante, i * 0.1, 0.135, 0, { keinSchatten: true });
    neon(b, quader(0.13, 0.03, 0.012), licht, 0.14, 0.2, 0.14);
  }, s);
}
/** Transportbox mit Leuchtstreifen */
function box(b: Bausatz, x: number, y: number, z: number, s = 1, farbe = N.schiefer, licht = N.gold, ry = 0.3) {
  b.mit(x, y, z, ry, () => {
    b.teil(kasten(0.3, 0.24, 0.3, 0.03), farbe, 0, 0.12, 0);
    neon(b, quader(0.31, 0.025, 0.31), licht, 0, 0.17, 0);
  }, s);
}
/** Kleine Drohne (Nase +x) für kreisende/schwebende Teile: dunkel + eine Leuchtfarbe (+ Last) */
function drohne(u: Bausatz, farbe = N.cyan, s = 1, last?: string) {
  u.teil(kasten(0.17 * s, 0.05 * s, 0.11 * s, 0.02 * s), N.kante, 0, 0, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) u.teil(zylinder(0.055 * s, 0.055 * s, 0.012 * s, 8), N.kante, sx * 0.1 * s, 0.035 * s, sz * 0.095 * s);
  neon(u, kugel(0.026 * s, 5, 4), farbe, 0.085 * s, 0, 0);
  neon(u, quader(0.1 * s, 0.012 * s, 0.03 * s), farbe, -0.03 * s, -0.03 * s, 0);
  if (last) u.teil(kasten(0.11 * s, 0.09 * s, 0.11 * s, 0.01), last, 0, -0.085 * s, 0);
}
/** Sitzbank mit Unterbodenlicht */
function sitzbank(b: Bausatz, x: number, y: number, z: number, ry: number, farbe = N.cyan, l = 0.9) {
  b.mit(x, y, z, ry, () => {
    b.teil(kasten(l, 0.07, 0.3, 0.03), N.keramik, 0, 0.3, 0);
    for (const s of [-1, 1]) b.teil(kasten(0.07, 0.27, 0.26, 0.02), N.schiefer, s * (l / 2 - 0.12), 0.135, 0);
    neon(b, quader(l - 0.2, 0.02, 0.2), farbe, 0, 0.255, 0);
  });
}
/** Zufall aus der Position (für Deko, die keinen eigenen Zufall bekommt) */
function ortZufall(x: number, z: number) {
  let s = Math.abs(Math.round(x * 8) * 73856093 + Math.round(z * 8) * 19349663) % 2147483646 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
function textZahl(t: string) {
  let h = 0;
  for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0;
  return h;
}

// ---- Gebäude --------------------------------------------------------------------------------------------

/** Rathaus = Stadt-Tower: Podium mit Vordach, Hauptturm mit Glaskrone und Aufzug, Nebenturm mit Dachgarten */
const rathaus: Bauer = (b, _g, rnd) => {
  platz(b, { ecken: N.gold });
  pfad(b, 1.15, 0, 0.95, N.gold);
  const y1 = BODEN + 1.1;
  // Podium
  block(b, 3.7, 1.1, 2.3, { z: -0.35, farbe: N.stahl, sockel: N.kante, kante: N.gold, band: N.gold });
  for (const s of [-1, 1]) {
    fband(b, s * 1.25, BODEN + 0.62, 0.8, 0, 0.9, 0.42);
    fband(b, s * 1.85, BODEN + 0.62, -0.35, (s * PI) / 2, 1.6, 0.42);
  }
  tuerN(b, 0, 0.8, 0, { w: 0.72, h: 0.92, farbe: N.gold });
  // Vordach auf zwei Lichtsäulen
  b.teil(kasten(1.5, 0.07, 0.62, 0.03), N.keramik, 0, BODEN + 1.14, 1.08);
  neon(b, quader(1.46, 0.025, 0.02), N.gold, 0, BODEN + 1.14, 1.395);
  for (const s of [-1, 1]) {
    chr(b, zylinder(0.035, 0.045, 1.1, 8), s * 0.66, BODEN + 0.55, 1.3);
    neon(b, zylinder(0.052, 0.052, 0.03, 8), N.gold, s * 0.66, BODEN + 0.32, 1.3);
    neon(b, zylinder(0.052, 0.052, 0.03, 8), N.gold, s * 0.66, BODEN + 0.86, 1.3);
  }
  neonTafel(b, 'RATHAUS', 0, BODEN + 1.37, 1.12, 0, 1.25, 0.24, N.gold);
  // Hauptturm
  const hx = -0.7;
  const hz = -0.6;
  block(b, 1.9, 4.3, 1.7, { x: hx, z: hz, y0: y1, farbe: N.stahlHell, kante: N.cyan });
  etagen(b, 1.9, 1.7, y1 + 0.4, 9, 0.44, { x: hx, z: hz });
  for (let i = 0; i < 3; i++) b.teil(kasten(1.94, 0.05, 1.74, 0.02), N.stahl, hx, y1 + 1.06 + i * 1.32, hz);
  b.teil(kasten(2.04, 0.1, 1.84, 0.03), N.dachHell, hx, y1 + 4.35, hz, { name: 'dach2' });
  // Staffelgeschoss mit Glaskrone
  block(b, 1.4, 0.9, 1.2, { x: hx, z: hz, y0: y1 + 4.4, farbe: N.stahl, kante: N.magenta, band: N.magenta });
  etagen(b, 1.4, 1.2, y1 + 4.82, 1, 1, { x: hx, z: hz, h: 0.4 });
  b.teil(pyramide(1.5, 1.15), N.dach, hx, y1 + 5.3 + 0.575, hz, { name: 'dach', flach: true, sz: 0.88 });
  ring(b, 1.5, 1.32, y1 + 5.33, N.cyan, hx, hz);
  antenne(b, hx, y1 + 6.4, hz, 0.85, N.rot, true);
  for (const s of [-1, 1]) antenne(b, hx + s * 0.8, y1 + 4.4, hz - 0.7, 0.5, N.cyan);
  // Leuchtschrift an der Turmseite
  reklame(b, [2, 5, 9, 0], hx - 0.96, y1 + 2.5, hz, -PI / 2, 0.3, N.magenta, { hoch: true });
  // gläserner Aufzug an der Turmfront
  for (const s of [-1, 1]) chr(b, quader(0.02, 4.2, 0.02), hx + 0.55 + s * 0.17, y1 + 2.15, hz + 0.89);
  b.lebendig(hx + 0.55, y1 + 0.28, hz + 0.93, (u) => {
    u.teil(kasten(0.28, 0.36, 0.12, 0.05), N.keramik, 0, 0, 0);
    neon(u, quader(0.2, 0.2, 0.02), N.cyan, 0, 0.02, 0.056);
    neon(u, quader(0.29, 0.025, 0.13), N.cyan, 0, -0.15, 0);
  }, (obj, t) => void (obj.position.y = (0.5 - 0.5 * Math.cos(t * 0.45)) * 3.7));
  // Nebenturm mit Dachgarten
  const nx = 1.12;
  const nz = -0.7;
  block(b, 1.3, 2.4, 1.5, { x: nx, z: nz, y0: y1, farbe: N.schiefer, kante: N.magenta });
  etagen(b, 1.3, 1.5, y1 + 0.42, 5, 0.44, { x: nx, z: nz, seiten: [0, 1, 2] });
  flachdach(b, 1.3, 1.5, y1 + 2.4, nx, nz);
  garten(b, nx, y1 + 2.52, nz, 0.95, 1.1, rnd, true);
  // Podiumsdach: Stadtwappen als Hologramm, Klimagerät, Lüftung
  holoSockel(b, 1.2, y1, 0.42, 0.2, N.gold);
  wippend(b, 1.2, y1 + 0.5, 0.42, (u) => {
    holo(u, torus(0.24, 0.02), N.gold, 0, 0, 0);
    holo(u, torus(0.24, 0.02), N.gold, 0, 0, 0, { ry: PI / 2 });
    neon(u, ikosaeder(0.12, 0), N.cyan, 0, 0, 0, { flach: true });
  }, { hub: 0.05, dreh: 0.7 });
  klima(b, -1.3, y1, 0.55);
  const rauch = schlot(b, 0.35, y1, 0.48, 0.24);
  // Drohne umkreist die Krone
  kreisend(b, hx, y1 + 5.7, hz, 1.5, (u) => drohne(u, N.cyan, 1.2), { tempo: 0.7 });
  // Vorplatz: Banner, Kübel, Leuchten
  for (const s of [-1, 1]) {
    wehend(b, s * 0.62, BODEN + 1.02, 0.86, (u) => {
      u.teil(quader(0.2, 0.62, 0.012), N.dach, 0, -0.31, 0);
      neon(u, quader(0.06, 0.5, 0.014), N.gold, 0, -0.3, 0.002);
    }, { staerke: 0.07, tempo: 1.3 });
    kuebelN(b, s * 1.62, BODEN, 1.38, 1, N.gold);
    leuchte(b, s * 1.05, BODEN, 1.64, 1.0, N.gold);
  }
  return { rauch: [rauch], hoehe: 8.7, anker: { fahne: [2.15, BODEN, 2.05] } };
};

/** Uni = Akademie: helle Halle mit Lichtsäulen, große Kuppel (Hörsaal), Sternwarten-Turm, Atom-Hologramm */
const uni: Bauer = (b) => {
  platz(b);
  pfad(b, 0.55, 0, 1.0);
  const hz = -1.0;
  block(b, 3.8, 1.5, 1.7, { z: hz, farbe: N.keramik, sockel: N.stahl, kante: N.cyan, band: N.cyan });
  for (const x of [-1.5, -0.8, 0.8, 1.5]) fband(b, x, BODEN + 0.82, -0.15, 0, 0.44, 0.85, N.stahl);
  for (const s of [-1, 1]) fband(b, s * 1.9, BODEN + 0.85, hz, (s * PI) / 2, 1.2, 0.5, N.stahl);
  tuerN(b, 0, -0.15, 0, { w: 0.74, h: 0.95 });
  // Säulenhalle: sechs Lichtsäulen tragen das Vordach
  for (const x of [-1.75, -1.15, -0.52, 0.52, 1.15, 1.75]) {
    chr(b, zylinder(0.045, 0.055, 1.45, 8), x, BODEN + 0.725, 0.32);
    neon(b, zylinder(0.062, 0.062, 0.03, 8), N.cyan, x, BODEN + 1.22, 0.32);
    b.teil(zylinder(0.08, 0.09, 0.06, 8), N.stahl, x, BODEN + 0.03, 0.32);
  }
  b.teil(kasten(3.9, 0.1, 0.75, 0.03), N.stahl, 0, BODEN + 1.5, 0.12);
  neon(b, quader(3.86, 0.025, 0.02), N.cyan, 0, BODEN + 1.5, 0.5);
  neonTafel(b, 'AKADEMIE', 0, BODEN + 1.72, 0.4, 0, 1.5, 0.26, N.cyan);
  b.teil(kasten(3.6, 0.05, 0.5, 0.01), N.schiefer, 0, BODEN + 0.025, 0.22);
  // Dach und Kuppel des Hörsaals
  b.teil(kasten(3.9, 0.08, 1.8, 0.02), N.dachHell, 0, BODEN + 1.53, hz, { name: 'dach2' });
  b.teil(zylinder(0.97, 1.02, 0.2, 16), N.stahl, 0.6, BODEN + 1.65, hz);
  kuppel(b, 0.6, BODEN + 1.74, hz, 0.93, N.dach, { glanz: true, sy: 0.9, knauf: N.chrom });
  neon(b, torus(0.965, 0.02), N.cyan, 0.6, BODEN + 1.76, hz, { rx: PI / 2 });
  for (let i = 0; i < 8; i++) neon(b, kugel(0.03, 5, 4), N.weiss, 0.6 + Math.sin((i * PI) / 4) * 0.99, BODEN + 1.68, hz + Math.cos((i * PI) / 4) * 0.99);
  // Doktorhut als Hologramm über der Kuppel
  wippend(b, 0.6, BODEN + 2.95, hz, (u) => {
    holo(u, kasten(0.5, 0.03, 0.5, 0.01), N.gold, 0, 0.1, 0, { ry: PI / 4 });
    holo(u, zylinder(0.14, 0.17, 0.13, 8), N.gold, 0, 0.03, 0);
    neon(u, quader(0.02, 0.18, 0.02), N.magenta, 0.22, 0.02, 0);
  }, { hub: 0.06, dreh: 0.5 });
  // Sternwarten-Turm
  const tx = -1.3;
  block(b, 1.05, 1.9, 1.05, { x: tx, z: hz, y0: BODEN + 1.5, farbe: N.stahlHell, kante: N.magenta });
  etagen(b, 1.05, 1.05, BODEN + 1.95, 3, 0.5, { x: tx, z: hz, h: 0.24 });
  b.teil(zylinder(0.6, 0.56, 0.14, 12), N.stahl, tx, BODEN + 3.47, hz);
  b.teil(halbkugel(0.52, 16), N.chrom, tx, BODEN + 3.54, hz, { metall: true, name: 'dach2' });
  b.teil(zylinder(0.07, 0.1, 0.6, 8), N.kante, tx + 0.25, BODEN + 3.95, hz + 0.2, { rz: -0.7, rx: 0.4 });
  neon(b, torus(0.57, 0.016), N.magenta, tx, BODEN + 3.55, hz, { rx: PI / 2 });
  kreisend(b, tx, BODEN + 4.05, hz, 0.8, (u) => {
    neon(u, kugel(0.075, 8, 6), N.gold, 0, 0, 0);
    holo(u, torus(0.12, 0.012), N.cyan, 0, 0, 0, { rx: 1.2 });
  }, { tempo: 0.9, hub: 0.05 });
  // Vorplatz: Atom-Hologramm (Lehre und Forschung)
  holoSockel(b, 1.4, BODEN, 1.2, 0.22);
  wippend(b, 1.4, BODEN + 0.62, 1.2, (u) => {
    holo(u, torus(0.27, 0.014), N.cyan, 0, 0, 0, { rx: PI / 2 });
    holo(u, torus(0.27, 0.014), N.cyan, 0, 0, 0, { rx: 0.5, ry: 1.0 });
    holo(u, torus(0.27, 0.014), N.cyan, 0, 0, 0, { rx: -0.5, ry: -1.0 });
    neon(u, kugel(0.075, 8, 6), N.magenta, 0, 0, 0);
  }, { hub: 0.04, dreh: 0.8 });
  // Leuchttafel mit Formeln
  b.mit(-1.42, BODEN, 1.15, 0.35, () => {
    for (const s of [-1, 1]) chr(b, zylinder(0.018, 0.022, 0.5, 5), s * 0.36, 0.25, 0);
    b.teil(kasten(0.95, 0.58, 0.04, 0.015), N.kante, 0, 0.76, 0);
    striche(b, SYMBOL.zickzack, -0.18, 0.86, 0.025, 0.36, N.gruen, 0.08);
    zeichen(b, 5, 0.26, 0.86, 0.025, 0.16, N.gruen);
    for (let i = 0; i < 3; i++) neon(b, quader(0.5 - i * 0.12, 0.022, 0.012), N.weiss, -0.15 - i * 0.06, 0.66 - i * 0.07, 0.025);
    blinker(b, 0.3, 0.6, 0.03, N.gruen, 0.025, 1.6);
  });
  for (const s of [-1, 1]) kuebelN(b, s * 0.82, BODEN, 0.95, 0.8, N.cyan);
  sitzbank(b, 0.35, BODEN, 1.6, 0, N.cyan, 0.7);
  const rauch = schlot(b, -0.25, BODEN + 1.57, -1.5, 0.3);
  antenne(b, 1.7, BODEN + 1.57, -1.6, 0.7, N.cyan);
  return { rauch: [rauch], hoehe: 4.6 };
};

/** Bibliothek = Datenarchiv: runder Turm aus gestapelten Trommeln mit Buchrücken-Fassade, Dach wie ein aufgeschlagenes Buch */
const bibliothek: Bauer = (b, _g, rnd) => {
  platz(b, { ecken: N.magenta });
  pfad(b, 0.5, 0.85, 0.75, N.magenta);
  const cx = -0.7;
  const cz = -0.6;
  const ruecken = [N.magenta, N.gold, N.cyan, N.violett, N.weiss];
  for (let i = 0; i < 6; i++) {
    const r = i % 2 ? 0.98 : 1.06;
    const y = BODEN + 0.31 + i * 0.66;
    b.teil(zylinder(r, r, 0.62, 16), i % 2 ? N.schiefer : N.stahlHell, cx, y, cz);
    b.teil(zylinder(r + 0.05, r + 0.05, 0.05, 16), N.kante, cx, y + 0.33, cz);
    // Buchrücken: bunte Leuchtstreifen rundum, dazwischen schmale Fenster
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * PI * 2 + i * 0.17;
      const sx = cx + Math.sin(a) * (r + 0.008);
      const sz = cz + Math.cos(a) * (r + 0.008);
      if (k % 3 === 1) b.teil(quader(0.13, 0.4, 0.02), glas(), sx, y, sz, { ry: a });
      else neon(b, quader(0.05 + ((k * 7 + i * 3) % 3) * 0.02, 0.3 + ((k * 5 + i) % 4) * 0.05, 0.02), ruecken[(k + i * 2) % ruecken.length]!, sx, y - 0.04 + ((k + i) % 3) * 0.02, sz, { ry: a });
    }
  }
  const top = BODEN + 6 * 0.66;
  // Dach = aufgeschlagenes Buch (zwei Deckel, helle Seiten, Lesezeichen)
  for (const s of [-1, 1]) {
    b.teil(kasten(1.2, 0.09, 1.9, 0.03), N.dach, cx + s * 0.57, top + 0.3, cz, { rz: s * 0.3, name: 'dach' });
    b.teil(kasten(1.08, 0.06, 1.74, 0.02), N.keramik, cx + s * 0.54, top + 0.23, cz, { rz: s * 0.3 });
  }
  b.teil(kasten(0.14, 0.2, 1.92, 0.04), N.dachHell, cx, top + 0.12, cz, { name: 'dach2' });
  neon(b, quader(0.06, 0.02, 1.2), N.magenta, cx + 0.3, top + 0.36, cz + 0.2, { rz: 0.3 });
  antenne(b, cx, top + 0.2, cz - 0.9, 0.7, N.magenta, true);
  // Datenring: Lesetafeln kreisen um den Turm
  drehend(b, cx, BODEN + 2.3, cz, (u) => {
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * PI * 2;
      u.teil(kasten(0.2, 0.26, 0.03, 0.01), N.keramik, Math.sin(a) * 1.34, (k % 2) * 0.12, Math.cos(a) * 1.34, { ry: a });
      neon(u, quader(0.12, 0.02, 0.012), k % 2 ? N.cyan : N.magenta, Math.sin(a) * 1.36, (k % 2) * 0.12 + 0.05, Math.cos(a) * 1.36, { ry: a });
      neon(u, quader(0.08, 0.02, 0.012), k % 2 ? N.cyan : N.magenta, Math.sin(a) * 1.36, (k % 2) * 0.12 - 0.03, Math.cos(a) * 1.36, { ry: a });
    }
  }, { achse: 'y', tempo: 0.28 });
  // Lesesaal mit Dachgarten
  const lx = 1.3;
  const lz = -0.55;
  block(b, 1.6, 1.25, 1.7, { x: lx, z: lz, farbe: N.keramik, sockel: N.stahl, kante: N.magenta, band: N.magenta });
  fband(b, lx + 0.32, BODEN + 0.62, lz + 0.85, 0, 0.7, 0.62, N.stahl);
  fband(b, lx + 0.8, BODEN + 0.7, lz, PI / 2, 1.2, 0.5, N.stahl);
  tuerN(b, lx - 0.45, lz + 0.85, 0, { w: 0.48, h: 0.88, farbe: N.magenta });
  neonTafel(b, 'BIBLIOTHEK', lx, BODEN + 1.42, lz + 0.8, 0, 1.4, 0.22, N.magenta);
  flachdach(b, 1.6, 1.7, BODEN + 1.25, lx, lz - 0.06);
  garten(b, lx + 0.1, BODEN + 1.37, lz - 0.3, 1.1, 0.9, rnd, true);
  const rauch = schlot(b, lx - 0.5, BODEN + 1.37, lz + 0.45, 0.22);
  // schwebendes Buch als Hologramm
  holoSockel(b, -0.55, BODEN, 1.35, 0.22, N.magenta);
  wippend(b, -0.55, BODEN + 0.62, 1.35, (u) => {
    for (const s of [-1, 1]) {
      holo(u, kasten(0.26, 0.02, 0.36, 0.008), N.magenta, s * 0.125, 0.03, 0, { rz: s * 0.28 });
      neon(u, quader(0.16, 0.012, 0.03), N.weiss, s * 0.13, 0.055, 0.08, { rz: s * 0.28 });
      neon(u, quader(0.16, 0.012, 0.03), N.weiss, s * 0.13, 0.055, -0.04, { rz: s * 0.28 });
    }
  }, { hub: 0.06, dreh: 0.45, schaukel: 0.05 });
  // offener Bücherschrank und Lesebank
  b.mit(1.75, BODEN, 1.25, -0.25, () => {
    b.teil(kasten(0.6, 0.72, 0.22, 0.03), N.stahl, 0, 0.36, 0);
    for (let r = 0; r < 3; r++) for (let k = 0; k < 6; k++) neon(b, quader(0.05, 0.15, 0.02), ruecken[(k + r) % ruecken.length]!, -0.21 + k * 0.085, 0.14 + r * 0.22, 0.112);
    for (let r = 0; r < 4; r++) b.teil(quader(0.56, 0.02, 0.03), N.kante, 0, 0.04 + r * 0.22, 0.11);
  });
  sitzbank(b, 0.75, BODEN, 1.55, 0, N.magenta, 0.75);
  kuebelN(b, -1.75, BODEN, 1.5, 0.9, N.magenta);
  // Bücher-Drohne
  kreisend(b, cx, top + 1.05, cz, 1.15, (u) => drohne(u, N.magenta, 1.1, N.gold), { tempo: -0.6 });
  return { rauch: [rauch], hoehe: 5.2 };
};

/** Post = Drohnen-Post: Paketfächer, Landeplatz auf dem Dach, Rohrpost-Säule, Förderband, großer Leucht-Umschlag */
const post: Bauer = (b) => {
  platz(b, { ecken: N.gold });
  pfad(b, 0.6, -0.55, 0.8, N.gold);
  const px = -0.4;
  const pz = -0.55;
  block(b, 3.0, 1.7, 2.1, { x: px, z: pz, farbe: N.keramik, sockel: N.stahl, kante: N.gold, band: N.gold });
  const vz = pz + 1.05;
  tuerN(b, -0.55, vz, 0, { farbe: N.gold });
  fband(b, -1.4, BODEN + 0.78, vz, 0, 0.62, 0.5, N.stahl);
  b.teil(kasten(0.72, 0.06, 0.16, 0.02), N.schiefer, -1.4, BODEN + 0.48, vz + 0.07);
  fband(b, px - 1.5, BODEN + 0.9, pz, -PI / 2, 1.4, 0.4, N.stahl);
  // Paketfächer
  b.teil(kasten(0.92, 1.0, 0.1, 0.02), N.stahl, 0.48, BODEN + 0.62, vz + 0.03);
  for (let r = 0; r < 4; r++)
    for (let k = 0; k < 4; k++) {
      b.teil(kasten(0.19, 0.2, 0.03, 0.01), (r + k) % 3 ? N.schiefer : N.stahlHell, 0.16 + k * 0.215, BODEN + 0.25 + r * 0.235, vz + 0.085);
      neon(b, quader(0.03, 0.03, 0.01), (r * 3 + k) % 4 === 0 ? N.rot : N.gruen, 0.22 + k * 0.215, BODEN + 0.31 + r * 0.235, vz + 0.103);
    }
  neonTafel(b, 'POST', -0.55, BODEN + 1.4, vz + 0.02, 0, 0.8, 0.24, N.gold);
  // Leucht-Umschlag auf dem Dach
  const dy = BODEN + 1.7;
  flachdach(b, 3.0, 2.1, dy, px, pz);
  b.mit(-1.15, dy + 0.12, vz - 0.2, 0, () => {
    for (const s of [-1, 1]) chr(b, quader(0.03, 0.3, 0.03), s * 0.35, 0.15, -0.04);
    b.teil(kasten(1.0, 0.7, 0.06, 0.02), N.kante, 0, 0.62, 0);
    striche(b, SYMBOL.umschlag, 0, 0.62, 0.034, 0.78, N.gold, 0.07);
  });
  // Landeplatz mit startender Paketdrohne
  const lx = 0.35;
  const lz = pz - 0.2;
  b.teil(zylinder(0.62, 0.66, 0.06, 14), N.stahl, lx, dy + 0.15, lz);
  neon(b, torus(0.5, 0.02), N.gold, lx, dy + 0.185, lz, { rx: PI / 2 });
  for (const s of [-1, 1]) neon(b, quader(0.04, 0.012, 0.36), N.gold, lx + s * 0.14, dy + 0.185, lz);
  neon(b, quader(0.28, 0.012, 0.04), N.gold, lx, dy + 0.185, lz);
  b.lebendig(lx, dy + 0.34, lz, (u) => drohne(u, N.gold, 1.9, N.keramik), (obj, t) => {
    const k = 0.5 - 0.5 * Math.cos(t * 0.55);
    obj.position.y = k * 1.5;
    obj.rotation.y = t * 0.6;
    obj.rotation.z = Math.sin(t * 2.1) * 0.05;
  });
  // Rohrpost: gläserne Säule mit steigender Kapsel
  const rx = 1.72;
  const rz = -0.2;
  b.teil(zylinder(0.2, 0.24, 0.3, 10), N.stahl, rx, BODEN + 0.15, rz);
  b.teil(zylinder(0.13, 0.13, 2.3, 10), '#bfe6ff', rx, BODEN + 1.45, rz, { transparent: 0.3, keinSchatten: true });
  for (const yy of [0.32, 1.1, 1.9, 2.58]) chr(b, zylinder(0.15, 0.15, 0.05, 10), rx, BODEN + yy, rz);
  chr(b, zylinder(0.07, 0.07, 0.75, 8), rx - 0.36, BODEN + 2.5, rz - 0.1, { rz: PI / 2 });
  chr(b, zylinder(0.07, 0.07, 0.6, 8), rx - 0.72, BODEN + 2.2, rz - 0.1);
  b.lebendig(rx, BODEN + 0.45, rz, (u) => {
    neon(u, zylinder(0.085, 0.085, 0.2, 8), N.gold, 0, 0, 0);
    u.teil(kugel(0.085, 8, 6), N.keramik, 0, 0.1, 0);
  }, (obj, t) => void (obj.position.y = ((t * 0.55) % 1) * 1.95));
  blinker(b, rx, BODEN + 2.68, rz, N.gold, 0.05, 0.8);
  // Förderband mit Paketen
  b.mit(1.25, BODEN, 1.25, 0, () => {
    b.teil(kasten(1.3, 0.08, 0.36, 0.02), N.kante, 0, 0.24, 0);
    for (const s of [-1, 1]) {
      b.teil(quader(0.05, 0.22, 0.3), N.schiefer, s * 0.5, 0.11, 0);
      neon(b, quader(1.26, 0.02, 0.012), N.gold, 0, 0.24, s * 0.185);
    }
    for (let i = -5; i <= 5; i++) chr(b, zylinder(0.025, 0.025, 0.34, 6), i * 0.115, 0.285, 0, { rx: PI / 2 });
    pendler(b, 0, 0.31, 0, 0.85, (u) => {
      u.teil(kasten(0.2, 0.16, 0.2, 0.01), '#c9a070', 0, 0.08, 0);
      u.teil(kasten(0.14, 0.1, 0.16, 0.01), '#c9a070', -0.21, 0.05, 0.02);
      neon(u, quader(0.205, 0.03, 0.05), N.gold, 0, 0.1, 0);
    }, { tempo: 0.3 });
  });
  // großer Briefkasten
  b.mit(-1.78, BODEN, 1.3, 0.2, () => {
    b.teil(kasten(0.36, 0.7, 0.3, 0.08), N.goldMetall, 0, 0.35, 0);
    b.teil(quader(0.24, 0.03, 0.02), N.kante, 0, 0.52, 0.15);
    striche(b, SYMBOL.umschlag, 0, 0.32, 0.156, 0.2, N.weiss, 0.1);
  });
  klima(b, px + 0.9, dy + 0.12, pz + 0.6, 0);
  antenne(b, px + 1.3, dy + 0.1, pz - 0.85, 0.8, N.gold);
  const rauch = schlot(b, px - 1.1, dy + 0.1, pz - 0.7, 0.3);
  leuchte(b, 0.35, BODEN, 1.62, 0.95, N.gold);
  return { rauch: [rauch], hoehe: 4.0 };
};

/** Marktplatz: Holo-Brunnen in der Mitte, drei Stände mit Leuchtdächern (Nudelbar, Hydro-Obst, Technik), Lichterkette */
const marktplatz: Bauer = (b) => {
  platz(b, { flaeche: '#31375a', platten: 8, ecken: N.magenta });
  // Leuchtkreise im Pflaster
  neon(b, torus(1.02, 0.014), N.cyan, 0, BODEN + 0.012, 0.1, { rx: PI / 2 });
  neon(b, torus(1.5, 0.012), N.magenta, 0, BODEN + 0.012, 0.1, { rx: PI / 2 });
  // Holo-Brunnen
  b.teil(zylinder(0.6, 0.66, 0.3, 16), N.schiefer, 0, BODEN + 0.15, 0.1);
  b.teil(zylinder(0.64, 0.64, 0.05, 16), N.keramik, 0, BODEN + 0.3, 0.1);
  neon(b, zylinder(0.52, 0.52, 0.03, 16), '#35b4e8', 0, BODEN + 0.31, 0.1);
  neon(b, torus(0.62, 0.018), N.cyan, 0, BODEN + 0.2, 0.1, { rx: PI / 2 });
  chr(b, zylinder(0.1, 0.16, 0.5, 10), 0, BODEN + 0.52, 0.1);
  chr(b, zylinder(0.2, 0.08, 0.08, 10), 0, BODEN + 0.8, 0.1);
  pulsierend(b, 0, BODEN + 0.82, 0.1, (u) => {
    holo(u, zylinder(0.03, 0.07, 0.55, 6), N.cyan, 0, 0.275, 0);
    for (let i = 0; i < 5; i++) holo(u, zylinder(0.012, 0.03, 0.3, 4), N.cyan, Math.sin((i * PI * 2) / 5) * 0.12, 0.12, Math.cos((i * PI * 2) / 5) * 0.12, { rz: -Math.sin((i * PI * 2) / 5) * 0.5, rx: Math.cos((i * PI * 2) / 5) * 0.5 });
  }, { von: 0.75, bis: 1.2, tempo: 2.6, nurY: true });
  wippend(b, 0, BODEN + 1.72, 0.1, (u) => {
    holo(u, ikosaeder(0.22, 1), N.magenta, 0, 0, 0, { flach: true });
    holo(u, torus(0.32, 0.014), N.cyan, 0, 0, 0, { rx: 1.25 });
  }, { hub: 0.05, dreh: 0.6 });
  b.licht(0, BODEN + 0.6, 0.1, 2.4);
  // Stände
  const stand = (x: number, z: number, ry: number, farbe: string, zeichenNr: number[], ware: (u: Bausatz) => void) =>
    b.mit(x, BODEN, z, ry, () => {
      b.teil(kasten(1.15, 0.5, 0.58, 0.03), N.stahl, 0, 0.25, 0);
      b.teil(kasten(1.22, 0.05, 0.66, 0.015), N.keramik, 0, 0.52, 0);
      neon(b, quader(1.1, 0.03, 0.012), farbe, 0, 0.36, 0.292);
      neon(b, quader(1.1, 0.03, 0.012), farbe, 0, 0.12, 0.292);
      for (const [sx, sz] of [[-0.55, -0.3], [0.55, -0.3], [-0.55, 0.3], [0.55, 0.3]] as const) chr(b, zylinder(0.018, 0.018, 1.25, 5), sx, 0.625, sz);
      // Leuchtdach in Lamellen
      for (let i = 0; i < 6; i++) b.teil(kasten(0.215, 0.05, 0.95, 0.012), i % 2 ? N.dach : N.dachHell, -0.54 + i * 0.216, 1.28, 0.02, { rx: 0.2, name: i % 2 ? 'dach' : 'dach2' });
      neon(b, quader(1.3, 0.03, 0.02), farbe, 0, 1.2, 0.49);
      reklame(b, zeichenNr, 0, 1.52, -0.3, 0, 0.17, farbe);
      ware(b);
    });
  // Nudelbar: dampfende Schalen, Laterne
  stand(-1.18, -1.2, 0, N.magenta, [3, 8, 1], (u) => {
    for (const sx of [-0.35, 0, 0.35]) {
      u.teil(zylinder(0.09, 0.05, 0.07, 8), N.keramik, sx, 0.58, 0.08);
      u.teil(zylinder(0.075, 0.075, 0.01, 8), '#e8b45a', sx, 0.615, 0.08);
    }
    u.teil(zylinder(0.14, 0.12, 0.2, 10), N.schiefer, 0.3, 0.65, -0.16);
    for (const sx of [-0.1, -0.02]) chr(u, zylinder(0.006, 0.006, 0.2, 4), sx, 0.64, 0.1, { rz: 1.2 });
  });
  // Hydro-Obst
  stand(1.18, -1.2, 0, N.gruen, [6, 2, 9], (u) => {
    const obst = ['#ff6b5a', '#ffd166', '#7ad66f', '#ff8fa3', '#c084fc'];
    for (let i = 0; i < 12; i++) u.teil(kugel(0.06, 6, 5), obst[i % obst.length]!, -0.42 + (i % 6) * 0.17, 0.6, -0.08 + Math.floor(i / 6) * 0.17);
    for (let i = 0; i < 3; i++) neon(u, zylinder(0.03, 0.03, 0.16, 6), N.gruen, -0.4 + i * 0.4, 0.63, -0.22);
  });
  // Technik-Trödel
  stand(-1.42, 0.72, PI / 2, N.cyan, [4, 7, 0], (u) => {
    for (let i = 0; i < 3; i++) {
      u.teil(kasten(0.2, 0.16, 0.04, 0.01), N.kante, -0.36 + i * 0.36, 0.66, -0.14, { rx: -0.3 });
      neon(u, quader(0.16, 0.11, 0.012), [N.cyan, N.gold, N.magenta][i]!, -0.36 + i * 0.36, 0.665, -0.116, { rx: -0.3 });
    }
    chr(u, kugel(0.07, 8, 6), 0.2, 0.62, 0.14);
    chr(u, kasten(0.16, 0.08, 0.12, 0.02), -0.2, 0.59, 0.14);
    chr(u, zylinder(0.03, 0.03, 0.18, 6), 0.42, 0.57, 0.14, { rz: PI / 2 });
  });
  // pendelnde Papierlaternen an den Ständen
  for (const [lx, lz, f] of [[-1.85, -0.72, N.gold], [1.85, -0.72, N.magenta], [-0.92, 1.42, N.gold]] as const) {
    pendelnd(b, lx, BODEN + 1.3, lz, (u) => {
      u.teil(zylinder(0.006, 0.006, 0.16, 4), N.kante, 0, -0.08, 0);
      neon(u, kugel(0.085, 8, 6), f, 0, -0.24, 0, { sy: 1.2 });
      u.teil(zylinder(0.05, 0.05, 0.025, 6), N.kante, 0, -0.14, 0);
    }, { winkel: 0.16, tempo: 1.2 });
    b.licht(lx, BODEN + 1.05, lz, 1.6);
  }
  // Lichterkette zwischen zwei Masten hinten
  for (const s of [-1, 1]) leuchte(b, s * 2.02, BODEN, -1.98, 1.75, N.cyan);
  for (let i = 1; i < 14; i++) {
    const t = i / 14;
    neon(b, kugel(0.03, 5, 4), NEON[i % 3]!, -2.02 + t * 4.04, BODEN + 1.72 - Math.sin(t * PI) * 0.3, -1.98);
  }
  // Sitzbänke, Kübel, eine Robo-Taube
  sitzbank(b, 1.62, BODEN, 0.55, -PI / 2, N.magenta, 0.9);
  kuebelN(b, 1.7, BODEN, -0.3, 0.9, N.cyan);
  kuebelN(b, 0.25, BODEN, -1.85, 0.8, N.gold);
  kleintier(b, 0.75, 1.25, 'taube', N.chrom, { y0: BODEN, ry: 0.6, s: 1.2, zweit: N.schiefer });
  box(b, 0.62, BODEN, -1.78, 0.9, N.schiefer, N.gruen);
  return { rauch: [V(-0.88, BODEN + 0.95, -1.36)], hoehe: 2.5, anker: { tafel: { pos: [1.05, BODEN, 2.2], ry: -0.12 } } };
};

/** Corpshaus = Verbindungshaus mit Schänke: Giebelhaus mit Couleur-Band, Wappen, Balkon, Leucht-Humpen und Biergarten */
const corpshaus: Bauer = (b) => {
  platz(b, { ecken: N.magenta });
  pfad(b, 0.75, 0, 0.8, N.gold);
  const cz = -0.5;
  const vz = cz + 1.05;
  // Schänke unten, Kneipsaal oben
  block(b, 3.3, 1.25, 2.1, { z: cz, farbe: N.stahl, sockel: N.kante, kante: N.gold });
  block(b, 3.3, 1.1, 2.1, { z: cz, y0: BODEN + 1.25, farbe: N.keramik, kante: N.magenta });
  // Couleur-Band (drei Farben) rund ums Haus
  ring(b, 3.34, 2.14, BODEN + 1.33, N.cyan, 0, cz, 0.04);
  ring(b, 3.34, 2.14, BODEN + 1.29, N.weiss, 0, cz, 0.04);
  ring(b, 3.34, 2.14, BODEN + 1.25, N.magenta, 0, cz, 0.04);
  satteldach(b, 3.3, 2.1, 0.95, BODEN + 2.35, N.dach, { z: cz, giebel: N.keramik, ueberstand: 0.16, first: N.dachHell });
  for (const s of [-1, 1]) {
    fenster(b, s * 1.12, BODEN + 0.66, vz, 0, { w: 0.62, h: 0.5, rahmen: N.goldMetall, bogen: true });
    fenster(b, s * 1.15, BODEN + 1.88, vz, 0, { w: 0.36, h: 0.5, rahmen: N.stahl, kreuz: true, bank: true });
    fenster(b, s * 1.65, BODEN + 1.88, cz, (s * PI) / 2, { w: 0.9, h: 0.5, rahmen: N.stahl, kreuz: true });
    fenster(b, s * 1.65, BODEN + 0.7, cz, (s * PI) / 2, { w: 0.9, h: 0.5, rahmen: N.goldMetall });
  }
  fenster(b, 0, BODEN + 1.9, vz, 0, { w: 0.44, h: 0.62, rahmen: N.stahl });
  tuerN(b, 0, vz, 0, { w: 0.56, h: 0.9, farbe: N.gold });
  // Balkon mit Leuchtgeländer
  b.teil(kasten(1.5, 0.07, 0.5, 0.02), N.schiefer, 0, BODEN + 1.42, vz + 0.24);
  for (const s of [-1, 1]) chr(b, zylinder(0.03, 0.04, 1.4, 6), s * 0.68, BODEN + 0.7, vz + 0.42);
  for (let i = -3; i <= 3; i++) chr(b, quader(0.015, 0.24, 0.015), i * 0.23, BODEN + 1.57, vz + 0.47);
  neon(b, quader(1.5, 0.025, 0.025), N.magenta, 0, BODEN + 1.7, vz + 0.47);
  neonTafel(b, 'CORPSHAUS', 0, BODEN + 1.2, vz + 0.5, 0, 1.3, 0.2, N.magenta);
  // Wappen im Giebel: Schild, gekreuzte Klingen, Zirkel
  b.mit(1.662, BODEN + 2.72, cz, PI / 2, () => {
    b.teil(kasten(0.46, 0.5, 0.04, 0.1), N.stahl, 0, 0, 0);
    for (const s of [-1, 1]) chr(b, quader(0.025, 0.62, 0.02), 0, 0, 0.03, { rz: s * 0.7 });
    zeichen(b, 3, 0, 0, 0.045, 0.2, N.gold);
  });
  b.mit(-1.662, BODEN + 2.72, cz, -PI / 2, () => {
    b.teil(kasten(0.46, 0.5, 0.04, 0.1), N.stahl, 0, 0, 0);
    for (const s of [-1, 1]) chr(b, quader(0.025, 0.62, 0.02), 0, 0, 0.03, { rz: s * 0.7 });
    zeichen(b, 3, 0, 0, 0.045, 0.2, N.gold);
  });
  // Fahne in den Verbindungsfarben am First
  chr(b, zylinder(0.015, 0.022, 0.95, 5), -1.2, BODEN + 3.72, cz);
  wehend(b, -1.2, BODEN + 4.02, cz, (u) => {
    neon(u, quader(0.52, 0.09, 0.012), N.cyan, 0.27, 0.09, 0);
    neon(u, quader(0.52, 0.09, 0.012), N.weiss, 0.27, 0, 0);
    neon(u, quader(0.52, 0.09, 0.012), N.magenta, 0.27, -0.09, 0);
  }, { achse: 'y', staerke: 0.3, tempo: 1.9 });
  // Leucht-Humpen am Ausleger
  chr(b, quader(0.03, 0.03, 0.5), 1.4, BODEN + 1.18, vz + 0.25);
  pendelnd(b, 1.4, BODEN + 1.16, vz + 0.44, (u) => {
    u.teil(zylinder(0.005, 0.005, 0.12, 4), N.kante, 0, -0.06, 0);
    neon(u, zylinder(0.11, 0.1, 0.24, 10), N.gold, 0, -0.26, 0);
    neon(u, torus(0.07, 0.02), N.gold, 0.13, -0.26, 0);
    for (const [fx, fz] of [[-0.05, 0.03], [0.05, -0.02], [0, 0.05], [0.02, -0.05]] as const) neon(u, kugel(0.055, 6, 5), N.weiss, fx, -0.12, fz);
  }, { winkel: 0.14, tempo: 1.5 });
  b.licht(1.4, BODEN + 0.95, vz + 0.44, 1.8);
  // Musik aus der Schänke: tanzende Pegel an der Wand
  for (let i = 0; i < 3; i++)
    pulsierend(b, -1.5 + i * 0.07, BODEN + 0.12, vz + 0.03, (u) => neon(u, quader(0.045, 0.2, 0.02), [N.cyan, N.weiss, N.magenta][i]!, 0, 0.1, 0), { von: 0.4, bis: 1.5 + i * 0.3, tempo: 5 + i * 1.7, nurY: true });
  // Biergarten: Stehtisch, Hocker, Krüge, Fässer
  b.mit(-1.25, BODEN, 1.3, 0, () => {
    chr(b, zylinder(0.03, 0.04, 0.5, 6), 0, 0.25, 0);
    b.teil(zylinder(0.3, 0.3, 0.04, 12), N.keramik, 0, 0.52, 0);
    neon(b, torus(0.3, 0.012), N.gold, 0, 0.52, 0, { rx: PI / 2 });
    for (const [mx, mz] of [[-0.12, 0.05], [0.1, -0.08], [0.06, 0.14]] as const) {
      neon(b, zylinder(0.04, 0.035, 0.1, 8), N.gold, mx, 0.59, mz);
      b.teil(zylinder(0.042, 0.042, 0.02, 8), N.weiss, mx, 0.65, mz);
    }
    for (const [hx, hz] of [[-0.48, 0.1], [0.42, 0.25], [0.1, -0.5]] as const) {
      chr(b, zylinder(0.02, 0.03, 0.28, 5), hx, 0.14, hz);
      b.teil(zylinder(0.11, 0.11, 0.05, 10), N.schiefer, hx, 0.3, hz);
    }
  });
  for (const [kx, ky, kz] of [[1.4, 0, 1.25], [1.72, 0, 1.4], [1.56, 0.36, 1.32]] as const) {
    chr(b, zylinder(0.15, 0.15, 0.34, 10), kx, BODEN + ky + 0.17, kz);
    for (const yy of [0.07, 0.27]) b.teil(zylinder(0.157, 0.157, 0.03, 10), N.schiefer, kx, BODEN + ky + yy, kz);
    neon(b, zylinder(0.03, 0.03, 0.02, 6), N.gold, kx, BODEN + ky + 0.2, kz + 0.15, { rx: PI / 2 });
  }
  // Lichterkette vom Balkon zum Mast
  leuchte(b, -2.0, BODEN, 1.2, 1.5, N.gold);
  for (let i = 1; i < 7; i++) neon(b, kugel(0.028, 5, 4), [N.cyan, N.weiss, N.magenta][i % 3]!, -2.0 + i * 0.19, BODEN + 1.48 - Math.sin((i / 7) * PI) * 0.16, 1.2 - i * 0.03);
  klima(b, 1.68, BODEN + 0.2, cz - 0.5, PI / 2);
  // Schornstein der Küche
  b.teil(kasten(0.3, 0.9, 0.3, 0.03), N.stahl, 0.95, BODEN + 3.0, cz - 0.45);
  chr(b, zylinder(0.1, 0.12, 0.14, 8), 0.95, BODEN + 3.5, cz - 0.45);
  return { rauch: [V(0.95, BODEN + 3.65, cz - 0.45)], hoehe: 4.6 };
};

/** Bank = Tresor-Kubus: schwerer dunkler Würfel, riesige runde Tresortür mit drehendem Handrad, Goldbarren, Münz-Hologramm */
const bank: Bauer = (b) => {
  platz(b, { ecken: N.gold });
  pfad(b, 1.1, 0, 0.9, N.gold);
  const bz = -0.45;
  b.teil(kasten(3.3, 0.12, 2.8, 0.03), N.keramik, 0, BODEN + 0.06, bz + 0.1);
  b.teil(kasten(3.0, 0.12, 2.6, 0.03), N.keramik, 0, BODEN + 0.18, bz + 0.05);
  const y0 = BODEN + 0.24;
  block(b, 2.7, 2.6, 2.2, { z: bz, y0, farbe: N.nacht, kante: N.gold, band: N.gold });
  for (let i = 1; i < 5; i++) b.teil(kasten(2.74, 0.035, 2.24, 0.01), N.stahl, 0, y0 + i * 0.52, bz, { keinSchatten: true });
  const vz = bz + 1.1;
  // Tresortür
  const ty = y0 + 0.9;
  b.teil(zylinder(0.82, 0.82, 0.08, 24), N.stahl, 0, ty, vz + 0.02, { rx: PI / 2 });
  chr(b, zylinder(0.71, 0.71, 0.1, 24), 0, ty, vz + 0.06, { rx: PI / 2 });
  neon(b, torus(0.77, 0.022), N.gold, 0, ty, vz + 0.07);
  b.teil(zylinder(0.52, 0.52, 0.05, 20), N.schiefer, 0, ty, vz + 0.12, { rx: PI / 2 });
  for (let i = 0; i < 12; i++) chr(b, kugel(0.035, 6, 5), Math.sin((i * PI) / 6) * 0.615, ty + Math.cos((i * PI) / 6) * 0.615, vz + 0.115);
  b.teil(kasten(0.16, 0.5, 0.12, 0.03), N.stahl, -0.86, ty, vz + 0.06);
  drehend(b, 0, ty, vz + 0.18, (u) => {
    gold(u, torus(0.27, 0.03), 0, 0, 0);
    for (let i = 0; i < 3; i++) gold(u, quader(0.54, 0.04, 0.03), 0, 0, 0, { rz: (i * PI) / 3 });
    gold(u, zylinder(0.07, 0.07, 0.09, 10), 0, 0, 0, { rx: PI / 2 });
  }, { tempo: 0.35 });
  // Lichtsäulen und Gesims
  for (const s of [-1, 1]) {
    chr(b, zylinder(0.1, 0.12, 2.6, 10), s * 1.2, y0 + 1.3, vz + 0.17);
    b.teil(kasten(0.3, 0.1, 0.3, 0.02), N.keramik, s * 1.2, y0 + 0.05, vz + 0.17);
    for (const yy of [0.5, 1.3, 2.1]) neon(b, zylinder(0.125, 0.125, 0.04, 10), N.gold, s * 1.2, y0 + yy, vz + 0.17);
    fband(b, s * 1.35, y0 + 1.95, bz, (s * PI) / 2, 1.5, 0.18);
    fband(b, s * 1.35, y0 + 1.1, bz, (s * PI) / 2, 1.5, 0.18);
    fband(b, s * 0.98, y0 + 2.2, vz, 0, 0.36, 0.2);
  }
  neonTafel(b, 'BANK', 0, y0 + 2.2, vz + 0.03, 0, 0.9, 0.28, N.gold);
  // Stufendach
  b.teil(kasten(3.0, 0.14, 2.75, 0.03), N.dach, 0, y0 + 2.67, bz + 0.12, { name: 'dach' });
  b.teil(kasten(2.2, 0.16, 1.7, 0.03), N.dachHell, 0, y0 + 2.82, bz, { name: 'dach2' });
  b.teil(kasten(1.4, 0.14, 1.0, 0.03), N.dach, 0, y0 + 2.97, bz, { name: 'dach' });
  holoSockel(b, 0, y0 + 3.04, bz, 0.24, N.gold);
  wippend(b, 0, y0 + 3.72, bz, (u) => {
    neon(u, zylinder(0.36, 0.36, 0.05, 20), N.gold, 0, 0, 0, { rx: PI / 2 });
    for (const s of [-1, 1]) {
      u.teil(quader(0.06, 0.44, 0.012), N.kante, 0, 0, s * 0.03);
      u.teil(quader(0.26, 0.055, 0.012), N.kante, 0, 0.08, s * 0.03);
      u.teil(quader(0.26, 0.055, 0.012), N.kante, 0, -0.08, s * 0.03);
    }
  }, { hub: 0.06, dreh: 0.9 });
  // Laser-Scanner vor der Tresortür, Kamera, Wach-Drohne
  pendler(b, 0, ty, vz + 0.26, 1.5, (u) => neon(u, quader(0.02, 1.7, 0.02), N.rot, 0, 0, 0), { tempo: 0.5 });
  pendelnd(b, 1.3, y0 + 2.45, vz + 0.02, (u) => {
    u.teil(kasten(0.1, 0.1, 0.22, 0.02), N.keramik, 0, -0.06, 0.1);
    neon(u, kugel(0.025, 5, 4), N.rot, 0, -0.06, 0.215);
  }, { achse: 'y', winkel: 0.7, tempo: 0.6 });
  kreisend(b, 0, y0 + 3.25, bz, 1.75, (u) => drohne(u, N.gold, 1.1), { tempo: 0.5 });
  // Goldbarren in der Vitrine, Münzstapel
  b.mit(1.6, BODEN, 1.5, -0.3, () => {
    b.teil(kasten(0.6, 0.3, 0.42, 0.03), N.stahl, 0, 0.15, 0);
    neon(b, quader(0.56, 0.02, 0.012), N.gold, 0, 0.24, 0.212);
    for (const [bx, by] of [[-0.14, 0], [0, 0], [0.14, 0], [-0.07, 1], [0.07, 1], [0, 2]] as const) gold(b, kasten(0.13, 0.07, 0.26, 0.015), bx, 0.34 + by * 0.07, 0);
    vitrine(b, kasten(0.56, 0.36, 0.38, 0.03), 0, 0.48, 0);
  });
  b.mit(-1.6, BODEN, 1.5, 0, () => {
    b.teil(zylinder(0.3, 0.33, 0.14, 12), N.stahl, 0, 0.07, 0);
    neon(b, torus(0.3, 0.014), N.gold, 0, 0.14, 0, { rx: PI / 2 });
    for (const [mx, mz, n] of [[-0.12, 0, 5], [0.08, 0.1, 8], [0.1, -0.1, 3], [-0.03, 0.14, 2]] as const) gold(b, zylinder(0.075, 0.075, 0.03 * n, 10), mx, 0.14 + 0.015 * n, mz);
  });
  for (const s of [-1, 1]) leuchte(b, s * 1.95, BODEN, 0.6, 1.1, N.gold);
  const rauch = schlot(b, 0.85, y0 + 2.88, bz - 0.55, 0.22);
  return { rauch: [rauch], hoehe: 4.7 };
};

/** Börse: Handelsturm mit großer Kurstafel (pulsierende Balken), umlaufendem Kurs-Laufband, Börsenglocke und Pfeil-Hologramm */
const boerse: Bauer = (b) => {
  platz(b, { ecken: N.gruen });
  pfad(b, 0.8, 0, 0.9, N.gruen);
  const bz = -0.5;
  block(b, 3.3, 1.2, 2.3, { z: bz, farbe: N.stahl, sockel: N.kante, kante: N.cyan, band: N.gruen });
  const vz = bz + 1.15;
  tuerN(b, 0, vz, 0, { w: 0.7, farbe: N.gruen });
  for (const s of [-1, 1]) {
    fband(b, s * 1.12, BODEN + 0.6, vz, 0, 0.8, 0.5);
    fband(b, s * 1.65, BODEN + 0.6, bz, (s * PI) / 2, 1.6, 0.4);
  }
  const y1 = BODEN + 1.2;
  b.teil(kasten(3.4, 0.08, 2.4, 0.02), N.dachHell, 0, y1 + 0.02, bz, { name: 'dach2' });
  neonTafel(b, 'BÖRSE', -1.05, y1 + 0.24, vz - 0.06, 0, 0.9, 0.26, N.gruen);
  // Handelsturm mit Pultdach
  const tz = bz - 0.2;
  block(b, 1.9, 2.7, 1.5, { z: tz, y0: y1, farbe: N.stahlHell, kante: N.gruen });
  etagen(b, 1.9, 1.5, y1 + 0.75, 5, 0.42, { z: tz, seiten: [1, 2, 3] });
  b.teil(kasten(1.86, 0.3, 0.5, 0.02), N.stahlHell, 0, y1 + 2.8, tz - 0.45);
  b.teil(kasten(2.1, 0.12, 1.75, 0.03), N.dach, 0, y1 + 2.96, tz, { rx: 0.3, name: 'dach' });
  ring(b, 1.94, 1.54, y1 + 2.62, N.gruen, 0, tz);
  antenne(b, -0.7, y1 + 3.1, tz - 0.6, 0.8, N.gruen, true);
  // Kurstafel an der Turmfront
  const kz = tz + 0.76;
  const hoehen = [0.3, 0.5, 0.4, 0.7, 0.55, 0.9, 0.75, 1.1];
  b.mit(0, y1 + 1.5, kz, 0, () => {
    b.teil(kasten(1.75, 1.9, 0.06, 0.02), N.kante, 0, 0, 0);
    for (let i = 0; i < 4; i++) b.teil(quader(1.62, 0.01, 0.012), N.stahlHell, 0, -0.7 + i * 0.42, 0.032, { keinSchatten: true });
    hoehen.forEach((h, i) => {
      if (i === 2 || i === 5 || i === 7) return;
      neon(b, quader(0.12, h, 0.02), i === 4 ? N.rot : N.gruen, -0.7 + i * 0.2, -0.86 + h / 2, 0.04);
    });
    striche(b, SYMBOL.zickzack, -0.1, 0.5, 0.045, 1.3, N.weiss, 0.03);
    striche(b, SYMBOL.hoch, 0.66, 0.72, 0.045, 0.24, N.gruen);
  });
  for (const i of [2, 5, 7])
    pulsierend(b, -0.7 + i * 0.2, y1 + 1.5 - 0.86, kz + 0.04, (u) => neon(u, quader(0.12, hoehen[i]!, 0.02), i === 2 ? N.rot : N.gruen, 0, hoehen[i]! / 2, 0), { von: 0.55, bis: 1.12, tempo: 1.2 + i * 0.35, nurY: true });
  // Kurs-Laufband kreist um den Turm
  chr(b, torus(1.32, 0.012), 0, y1 + 0.2, tz, { rx: PI / 2 });
  for (let i = 0; i < 4; i++) chr(b, quader(0.025, 0.14, 0.025), Math.sin(i * (PI / 2) + 0.78) * 1.32, y1 + 0.13, tz + Math.cos(i * (PI / 2) + 0.78) * 1.32);
  drehend(b, 0, y1 + 0.36, tz, (u) => {
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * PI * 2;
      const f = k % 3 === 0 ? N.rot : N.gruen;
      u.teil(kasten(0.54, 0.2, 0.03, 0.01), N.kante, Math.sin(a) * 1.32, 0, Math.cos(a) * 1.32, { ry: a });
      u.mit(Math.sin(a) * 1.34, 0, Math.cos(a) * 1.34, a, () => {
        striche(u, k % 3 === 0 ? SYMBOL.runter : SYMBOL.hoch, -0.17, 0, 0.012, 0.12, f);
        zeichen(u, k, 0.0, 0, 0.012, 0.11, f);
        zeichen(u, k + 3, 0.16, 0, 0.012, 0.11, f);
      });
    }
  }, { achse: 'y', tempo: -0.35 });
  // Pfeil-Hologramm über dem Dach
  wippend(b, 0.45, y1 + 3.55, tz, (u) => {
    holo(u, kegel(0.24, 0.3, 4), N.gruen, 0, 0.26, 0, { flach: true });
    holo(u, quader(0.16, 0.4, 0.06), N.gruen, 0, -0.08, 0);
  }, { hub: 0.1, dreh: 0.8, tempo: 1.6 });
  // Börsenglocke
  chr(b, zylinder(0.025, 0.035, 1.05, 6), 1.5, BODEN + 0.52, 1.35);
  chr(b, quader(0.3, 0.03, 0.03), 1.38, BODEN + 1.04, 1.35);
  b.teil(zylinder(0.1, 0.12, 0.06, 8), N.kante, 1.5, BODEN + 0.03, 1.35);
  pendelnd(b, 1.27, BODEN + 1.02, 1.35, (u) => {
    gold(u, halbkugel(0.13, 12), 0, -0.2, 0);
    gold(u, zylinder(0.14, 0.14, 0.03, 12), 0, -0.2, 0);
    gold(u, kugel(0.035, 6, 5), 0, -0.24, 0);
    gold(u, zylinder(0.012, 0.012, 0.08, 4), 0, -0.04, 0);
  }, { winkel: 0.3, tempo: 2.4 });
  // Händler-Terminals
  for (const [tx2, tz2, ry] of [[-1.55, 1.3, 0.3], [-1.05, 1.5, 0.1]] as const)
    b.mit(tx2, BODEN, tz2, ry, () => {
      b.teil(kasten(0.3, 0.55, 0.2, 0.03), N.schiefer, 0, 0.275, 0);
      b.teil(kasten(0.34, 0.26, 0.04, 0.01), N.kante, 0, 0.66, 0.02, { rx: -0.3 });
      for (let i = 0; i < 4; i++) neon(b, quader(0.045, 0.06 + ((i * 3) % 4) * 0.035, 0.012), i === 1 ? N.rot : N.gruen, -0.105 + i * 0.07, 0.64 + ((i * 3) % 4) * 0.012, 0.05, { rx: -0.3 });
    });
  klima(b, 1.3, y1 + 0.06, 0.3);
  const rauch = schlot(b, -1.3, y1 + 0.06, -1.2, 0.26);
  return { rauch: [rauch], hoehe: 5.4 };
};

const WAREN = ['#ff6b5a', '#ffd166', '#7ad66f', '#6bb8ff', '#c084fc'];
/** Einkaufsladen = „Markt 24“: Schaufenster mit Regalen, Leuchtmarkise, Automaten, drehende Einkaufstasche auf dem Dach */
const einkaufsladen: Bauer = (b, _g, rnd) => {
  platz(b, { ecken: N.magenta });
  pfad(b, 0.75, -1.15, 0.75, N.magenta);
  const ez = -0.6;
  const vz = ez + 1.0;
  block(b, 3.6, 1.45, 2.0, { z: ez, farbe: N.keramik, sockel: N.stahl, kante: N.magenta, band: N.cyan });
  tuerN(b, -1.15, vz, 0, { w: 0.62, farbe: N.magenta });
  for (const s of [-1, 1]) fband(b, s * 1.8, BODEN + 0.75, ez, (s * PI) / 2, 1.4, 0.5, N.stahl);
  // Schaufenster mit Regalen
  fband(b, 0.2, BODEN + 0.68, vz, 0, 1.6, 0.86, N.stahl);
  for (let r = 0; r < 3; r++) {
    b.teil(quader(1.56, 0.025, 0.05), N.kante, 0.2, BODEN + 0.36 + r * 0.27, vz + 0.06);
    for (let k = 0; k < 7; k++) b.teil(kasten(0.11, 0.12 + ((k + r) % 3) * 0.03, 0.05, 0.01), WAREN[(k + r * 2) % WAREN.length]!, -0.46 + k * 0.22, BODEN + 0.44 + r * 0.27, vz + 0.07);
  }
  // Leuchtmarkise
  for (let i = 0; i < 9; i++) b.teil(kasten(0.41, 0.05, 0.72, 0.012), i % 2 ? N.dach : N.dachHell, -1.64 + i * 0.41, BODEN + 1.36, vz + 0.33, { rx: 0.32, name: i % 2 ? 'dach' : 'dach2' });
  neon(b, quader(3.7, 0.03, 0.02), N.magenta, 0, BODEN + 1.235, vz + 0.675);
  // Getränke-Automaten
  for (const [i, f, l] of [[0, N.stahl, N.cyan], [1, N.schiefer, N.gold]] as const)
    b.mit(1.3 + i * 0.4, BODEN, vz + 0.14, 0, () => {
      b.teil(kasten(0.34, 0.8, 0.26, 0.03), f, 0, 0.4, 0);
      neon(b, quader(0.26, 0.4, 0.012), l, 0, 0.5, 0.134);
      for (let k = 0; k < 6; k++) b.teil(zylinder(0.025, 0.025, 0.07, 6), WAREN[(k + i) % WAREN.length]!, -0.08 + (k % 3) * 0.08, 0.42 + Math.floor(k / 3) * 0.16, 0.145);
      b.teil(quader(0.22, 0.07, 0.02), N.kante, 0, 0.14, 0.134);
    });
  // Dach: Leuchtschild, Garten, drehende Einkaufstasche
  const dy = BODEN + 1.45;
  flachdach(b, 3.6, 2.0, dy, 0, ez);
  for (const s of [-1, 1]) chr(b, quader(0.03, 0.3, 0.03), 0.5 + s * 0.6, dy + 0.25, vz - 0.24);
  neonTafel(b, 'MARKT 24', 0.5, dy + 0.5, vz - 0.2, 0, 1.7, 0.34, N.magenta);
  garten(b, 0.9, dy + 0.12, ez - 0.4, 1.3, 0.7, rnd);
  chr(b, zylinder(0.03, 0.045, 0.5, 6), -1.2, dy + 0.35, ez);
  drehend(b, -1.2, dy + 0.95, ez, (u) => {
    u.teil(kasten(0.54, 0.56, 0.26, 0.04), N.keramik, 0, 0, 0);
    neon(u, torus(0.14, 0.022), N.magenta, 0, 0.32, 0);
    for (const s of [-1, 1]) {
      neon(u, quader(0.36, 0.05, 0.012), N.magenta, 0, 0.05, s * 0.134);
      neon(u, quader(0.05, 0.3, 0.012), N.magenta, 0, -0.03, s * 0.134);
    }
  }, { achse: 'y', tempo: 0.6 });
  klima(b, -0.3, dy + 0.12, ez - 0.5);
  const rauch = schlot(b, -0.4, dy + 0.12, ez + 0.3, 0.26);
  // Obstkisten, schwebender Einkaufswagen
  for (let i = 0; i < 3; i++) {
    b.teil(kasten(0.36, 0.18, 0.3, 0.02), N.schiefer, -0.3 + i * 0.42, BODEN + 0.09, 1.22, { ry: 0.05 * (i - 1) });
    for (let k = 0; k < 6; k++) b.teil(kugel(0.055, 6, 5), WAREN[(i * 2 + (k % 2)) % WAREN.length]!, -0.4 + i * 0.42 + (k % 3) * 0.1, BODEN + 0.2, 1.16 + Math.floor(k / 3) * 0.11);
  }
  wippend(b, 1.45, BODEN + 0.34, 1.4, (u) => {
    chr(u, kasten(0.36, 0.2, 0.26, 0.03), 0, 0, 0);
    chr(u, quader(0.03, 0.18, 0.03), -0.2, 0.14, 0, { rz: 0.4 });
    chr(u, quader(0.03, 0.03, 0.26), -0.24, 0.22, 0);
    neon(u, quader(0.3, 0.02, 0.2), N.cyan, 0, -0.13, 0);
    neon(u, kugel(0.06, 6, 5), N.magenta, 0.05, 0.12, 0.03);
  }, { hub: 0.04, schaukel: 0.04, tempo: 1.5 });
  kuebelN(b, -1.85, BODEN, 1.1, 0.85, N.magenta);
  return { rauch: [rauch], hoehe: 3.2 };
};

/** Kirchturm = Funk- und Uhrenturm: Sockelhalle, schlanker Schaft, Uhrenwürfel, Aussichtskanzel, Nadel mit Funkwellen */
const TURM = { tz: -0.45, uhrY: BODEN + 4.3, uhrHalb: 0.82, tuerZ: 0.8, lampeY: BODEN + 1.72 };
const kirchturm: Bauer = (b) => {
  platz(b);
  pfad(b, 0.5, 0, 0.8);
  const tz = TURM.tz;
  block(b, 1.7, 1.3, 1.6, { z: tz, farbe: N.stahl, sockel: N.kante, kante: N.cyan, band: N.cyan });
  tuerN(b, 0, tz + 0.8, 0, { w: 0.56, h: 0.9 });
  for (const s of [-1, 1]) fband(b, s * 0.85, BODEN + 0.7, tz, (s * PI) / 2, 1.0, 0.4);
  neonTafel(b, 'FUNKTURM', 0, BODEN + 1.18, tz + 0.82, 0, 0.9, 0.16, N.cyan);
  b.teil(kasten(1.8, 0.08, 1.7, 0.02), N.dachHell, 0, BODEN + 1.32, tz, { name: 'dach2' });
  // vier schräge Stützen und der Schaft
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) chr(b, quader(0.06, 2.42, 0.06), sx * 0.64, BODEN + 2.5, tz + sz * 0.62, { rz: sx * 0.12, rx: -sz * 0.11 });
  block(b, 0.95, 2.4, 0.95, { z: tz, y0: BODEN + 1.3, farbe: N.stahlHell, kante: N.magenta });
  etagen(b, 0.95, 0.95, BODEN + 1.75, 5, 0.42, { z: tz, h: 0.16, rand: 0.25 });
  for (const [s, yy] of [[-1, 2.5], [1, 3.05]] as const) {
    chr(b, kegel(0.19, 0.1, 10), s * 0.55, BODEN + yy, tz, { rz: (s * PI) / 2 });
    neon(b, kugel(0.025, 5, 4), N.magenta, s * 0.64, BODEN + yy, tz);
  }
  // Uhrenwürfel mit leuchtenden Zifferblättern
  block(b, 1.56, 1.3, 1.56, { z: tz, y0: BODEN + 3.65, farbe: N.nacht, kante: N.cyan, band: N.cyan, r: 0.06 });
  ring(b, 1.58, 1.58, BODEN + 3.72, N.cyan, 0, tz);
  const zeiger = turmUhr(b, { tz, y: TURM.uhrY, halb: TURM.uhrHalb - 0.04, radius: 0.54, grund: '#0d1230', schrift: '#8af2ff', rahmen: N.chrom, zeiger: '#f6f8ff', leuchten: true, ziffern: 'striche' });
  // Aussichtskanzel
  b.teil(zylinder(0.5, 0.62, 0.25, 12), N.stahl, 0, BODEN + 5.07, tz);
  b.teil(zylinder(1.12, 0.6, 0.32, 16), N.stahlHell, 0, BODEN + 5.36, tz);
  b.teil(zylinder(1.1, 1.1, 0.24, 16), glas(), 0, BODEN + 5.64, tz);
  for (let i = 0; i < 8; i++) b.teil(quader(0.04, 0.24, 0.04), N.kante, Math.sin((i * PI) / 4) * 1.1, BODEN + 5.64, tz + Math.cos((i * PI) / 4) * 1.1);
  neon(b, torus(1.14, 0.02), N.magenta, 0, BODEN + 5.5, tz, { rx: PI / 2 });
  b.teil(zylinder(0.7, 1.16, 0.26, 16), N.dach, 0, BODEN + 5.89, tz, { name: 'dach' });
  // Nadel
  b.teil(kegel(0.5, 2.0, 10), N.dach, 0, BODEN + 7.02, tz, { name: 'dach' });
  neon(b, torus(0.37, 0.016), N.cyan, 0, BODEN + 6.55, tz, { rx: PI / 2 });
  neon(b, torus(0.2, 0.014), N.cyan, 0, BODEN + 7.25, tz, { rx: PI / 2 });
  chr(b, zylinder(0.015, 0.03, 1.1, 5), 0, BODEN + 8.55, tz);
  chr(b, quader(0.3, 0.015, 0.015), 0, BODEN + 8.4, tz);
  chr(b, quader(0.015, 0.015, 0.2), 0, BODEN + 8.7, tz);
  blinker(b, 0, BODEN + 9.13, tz, N.rot, 0.055);
  // Drehfeuer um die Kanzel, Funkwellen an der Spitze, zwei Drohnen
  drehend(b, 0, BODEN + 5.5, tz, (u) => {
    for (const s of [-1, 1]) {
      chr(u, quader(0.3, 0.02, 0.02), s * 1.28, 0, 0);
      neon(u, kugel(0.06, 8, 6), N.gold, s * 1.43, 0, 0);
    }
  }, { achse: 'y', tempo: 1.3 });
  pulsierend(b, 0, BODEN + 8.95, tz, (u) => {
    holo(u, torus(0.22, 0.012), N.magenta, 0, 0, 0, { rx: PI / 2 });
    holo(u, torus(0.36, 0.01), N.magenta, 0, 0, 0, { rx: PI / 2 });
  }, { von: 0.5, bis: 1.6, tempo: 2.2 });
  kreisend(b, 0, BODEN + 6.4, tz, 1.55, (u) => drohne(u, N.cyan, 1.1), { tempo: 0.8 });
  kreisend(b, 0, BODEN + 3.2, tz, 1.45, (u) => drohne(u, N.magenta, 1.0), { tempo: -0.55 });
  // kleines Radar auf der Halle
  chr(b, zylinder(0.02, 0.03, 0.2, 5), 0.66, BODEN + 1.46, tz + 0.6);
  drehend(b, 0.66, BODEN + 1.58, tz + 0.6, (u) => {
    chr(u, kegel(0.14, 0.07, 8), 0, 0.03, 0.03, { rx: PI + 0.9 });
    neon(u, kugel(0.022, 5, 4), N.cyan, 0, 0.1, 0.1);
  }, { achse: 'y', tempo: 1.6 });
  // Vorplatz
  sitzbank(b, -1.5, BODEN, 1.1, PI / 2, N.cyan, 0.8);
  kuebelN(b, 1.5, BODEN, 1.3, 1, N.magenta);
  kuebelN(b, -1.45, BODEN, 0.2, 0.8, N.cyan);
  for (const s of [-1, 1]) leuchte(b, s * 0.85, BODEN, 1.55, 0.95, N.cyan);
  const rauch = schlot(b, -0.62, BODEN + 1.34, tz - 0.56, 0.14);
  return { rauch: [rauch], hoehe: 9.4, zeiger, anker: { turm: TURM } };
};

/** Codehaus = Hacker-Garage: drei verdreht gestapelte Module, offenes Tor mit blinkenden Servern, großes </>, Schüssel, Werkbank */
const codehaus: Bauer = (b) => {
  platz(b, { ecken: N.gruen });
  pfad(b, 0.6, -1.3, 0.7, N.gruen);
  const z1 = -0.55;
  const vz = z1 + 1.0;
  // Modul 1: Garage
  block(b, 3.2, 1.2, 2.0, { x: -0.2, z: z1, farbe: N.stahl, sockel: N.kante, kante: N.gruen });
  for (let i = -7; i <= 7; i++) b.teil(quader(0.02, 1.0, 2.02), N.nacht, -0.2 + i * 0.21, BODEN + 0.62, z1, { keinSchatten: true });
  tuerN(b, -1.3, vz, 0, { w: 0.5, h: 0.88, farbe: N.gruen });
  b.teil(kasten(1.6, 0.98, 0.06, 0.01), N.kante, 0.4, BODEN + 0.5, vz + 0.005);
  for (let i = 0; i < 3; i++) b.teil(quader(1.6, 0.05, 0.04), N.schiefer, 0.4, BODEN + 0.99 + i * 0.055, vz + 0.05);
  for (let k = 0; k < 4; k++) {
    const sx = -0.2 + k * 0.4;
    b.teil(kasten(0.32, 0.8, 0.08, 0.01), N.nacht, sx, BODEN + 0.44, vz + 0.05);
    for (let r = 0; r < 6; r++) for (let c = 0; c < 3; c++) neon(b, quader(0.04, 0.025, 0.01), (r + c + k) % 5 === 0 ? N.gold : (r * k + c) % 3 ? N.gruen : N.cyan, sx - 0.085 + c * 0.085, BODEN + 0.14 + r * 0.115, vz + 0.094);
  }
  blinker(b, 0.0, BODEN + 0.86, vz + 0.1, N.rot, 0.022, 2.3);
  b.teil(kasten(3.3, 0.07, 2.1, 0.02), N.dachHell, -0.2, BODEN + 1.22, z1, { name: 'dach2' });
  // Modul 2: Terminal-Raum
  b.mit(-0.6, BODEN + 1.26, z1 - 0.05, 0.1, () => {
    block(b, 2.2, 1.0, 1.6, { y0: 0, farbe: N.schiefer, kante: N.cyan });
    fband(b, -0.52, 0.52, 0.8, 0, 0.85, 0.4);
    for (const s of [-1, 1]) fband(b, s * 1.1, 0.52, 0, (s * PI) / 2, 1.1, 0.4);
    b.teil(kasten(0.9, 0.62, 0.04, 0.01), N.kante, 0.52, 0.52, 0.81);
    [0.5, 0.3, 0.62, 0.4, 0.2, 0.46].forEach((w, i) => neon(b, quader(w, 0.035, 0.012), i % 3 === 1 ? N.cyan : N.gruen, 0.52 - 0.36 + w / 2 + (i % 3 === 2 ? 0.08 : 0), 0.73 - i * 0.085, 0.835));
    blinker(b, 0.72, 0.31, 0.84, N.gruen, 0.028, 1.8);
    b.teil(kasten(2.3, 0.06, 1.7, 0.02), N.dachHell, 0, 1.02, 0, { name: 'dach2' });
  });
  // Modul 3: Denkstube mit Solardach und dem Zeichen der Programmierer
  b.mit(0.2, BODEN + 2.32, z1 - 0.2, -0.14, () => {
    block(b, 1.5, 0.9, 1.3, { y0: 0, farbe: N.keramik, kante: N.magenta });
    striche(b, SYMBOL.kleiner, -0.4, 0.45, 0.665, 0.5, N.gruen, 0.11);
    striche(b, SYMBOL.schraeg, 0, 0.45, 0.665, 0.5, N.gruen, 0.11);
    striche(b, SYMBOL.groesser, 0.4, 0.45, 0.665, 0.5, N.gruen, 0.11);
    for (const s of [-1, 1]) fband(b, s * 0.75, 0.48, 0, (s * PI) / 2, 0.9, 0.36);
    b.teil(kasten(1.7, 0.08, 1.5, 0.02), N.dach, 0, 1.02, 0, { rz: 0.16, name: 'dach' });
    for (let i = 0; i < 4; i++) b.teil(quader(0.014, 0.012, 1.42), N.dachHell, -0.6 + i * 0.4, 1.068 + (-0.6 + i * 0.4) * 0.16, 0, { rz: 0.16, name: 'dach2' });
    antenne(b, 0.55, 1.1, -0.45, 0.8, N.gruen, true);
    antenne(b, -0.45, 0.95, -0.5, 0.5, N.cyan);
    antenne(b, -0.6, 0.93, 0.4, 0.36, N.magenta);
  });
  // Satellitenschüssel dreht sich auf Modul 1
  chr(b, zylinder(0.03, 0.045, 0.32, 6), 1.05, BODEN + 1.42, z1 + 0.25);
  drehend(b, 1.05, BODEN + 1.6, z1 + 0.25, (u) => {
    chr(u, kegel(0.3, 0.14, 12), 0, 0.1, 0.08, { rx: PI + 0.93 });
    chr(u, quader(0.015, 0.015, 0.26), 0, 0.2, 0.2, { rx: 0.93 });
    neon(u, kugel(0.03, 5, 4), N.gruen, 0, 0.3, 0.3);
  }, { achse: 'y', tempo: 0.5 });
  neonTafel(b, 'CODEHAUS', 0.75, BODEN + 1.44, vz - 0.08, 0, 1.1, 0.22, N.gruen);
  // Kabelstränge an der Seite
  for (let i = 0; i < 3; i++) b.teil(zylinder(0.022, 0.022, 1.25 + i * 0.5, 5), i === 1 ? N.kante : '#ff8a3c', 1.43, BODEN + 0.62 + i * 0.25, z1 - 0.5 + i * 0.12);
  b.teil(kasten(0.3, 0.4, 0.14, 0.02), N.schiefer, 1.47, BODEN + 0.5, z1 + 0.3);
  neon(b, quader(0.012, 0.05, 0.05), N.gruen, 1.546, BODEN + 0.6, z1 + 0.3);
  // Werkbank mit Roboterarm, Platine und Holo-Bildschirm
  b.mit(1.35, BODEN, 1.25, -0.2, () => {
    b.teil(kasten(1.0, 0.06, 0.46, 0.02), N.keramik, 0, 0.5, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) chr(b, quader(0.03, 0.48, 0.03), sx * 0.44, 0.24, sz * 0.18);
    b.teil(zylinder(0.07, 0.09, 0.1, 8), N.schiefer, 0.32, 0.58, 0);
    pendelnd(b, 0.32, 0.63, 0, (u) => {
      chr(u, quader(0.045, 0.36, 0.045), 0, 0.18, 0);
      chr(u, quader(0.3, 0.035, 0.035), -0.13, 0.36, 0);
      chr(u, quader(0.03, 0.12, 0.03), -0.28, 0.31, 0);
      neon(u, kugel(0.03, 5, 4), N.gold, -0.28, 0.24, 0);
    }, { achse: 'z', winkel: 0.22, tempo: 1.8 });
    b.teil(kasten(0.3, 0.02, 0.2, 0.005), N.laubDunkel, -0.06, 0.54, 0.04);
    for (let i = 0; i < 5; i++) neon(b, quader(0.03, 0.012, 0.03), i % 2 ? N.gold : N.gruen, -0.16 + i * 0.05, 0.556, 0.02 + (i % 2) * 0.06);
    b.teil(zylinder(0.035, 0.03, 0.07, 8), N.keramik, -0.36, 0.565, 0.14);
    wippend(b, -0.3, 0.9, -0.14, (u) => {
      holo(u, kasten(0.42, 0.28, 0.01, 0.003), N.gruen, 0, 0, 0);
      for (let i = 0; i < 3; i++) neon(u, quader(0.26 - i * 0.07, 0.02, 0.012), N.weiss, -0.05 - i * 0.035, 0.07 - i * 0.06, 0.008);
    }, { hub: 0.02, tempo: 1.4 });
  });
  box(b, 0.5, BODEN, 1.5, 0.9, N.schiefer, N.gruen);
  box(b, 0.22, BODEN, 1.22, 0.7, N.stahlHell, N.cyan, 0.8);
  kleintier(b, -0.5, 1.3, 'katze', N.chrom, { y0: BODEN, ry: 0.5, s: 1.25, zweit: N.schiefer });
  kuebelN(b, -1.95, BODEN, 1.25, 0.85, N.gruen);
  const rauch = schlot(b, -1.3, BODEN + 2.3, z1 - 0.45, 0.26);
  return { rauch: [V(1.25, BODEN + 1.05, 1.25), rauch], hoehe: 4.5 };
};

const keilGeo = new Map<string, Geo>();
/** Keil: rechtwinkliges Dreieck in x/y (hoch bei x = 0, fällt bis x = w), Dicke t in z */
function keil(w: number, h: number, t: number): Geo {
  const k = `${w}|${h}|${t}`;
  let g = keilGeo.get(k);
  if (!g) {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.lineTo(w, 0);
    s.lineTo(0, h);
    s.closePath();
    g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false });
    g.translate(0, 0, -t / 2);
    if (g.index) g = g.toNonIndexed();
    keilGeo.set(k, g);
  }
  return g;
}

/** Atelier = Kunst-Loft mit Sheddach (Nordlicht), Wandbild aus Leuchtfarben, Staffelei, kinetische Skulptur, Sprüh-Drohne */
const atelier: Bauer = (b) => {
  platz(b, { ecken: N.magenta });
  pfad(b, 0.6, 0.8, 0.75, N.magenta);
  const ax = 0.2;
  const az = -0.55;
  const vz = az + 1.0;
  block(b, 3.0, 1.5, 2.0, { x: ax, z: az, farbe: N.keramik, sockel: N.stahl, kante: N.magenta });
  tuerN(b, 0.8, vz, 0, { w: 0.54, farbe: N.magenta });
  fband(b, -0.5, BODEN + 0.72, vz, 0, 1.2, 0.86, N.stahl);
  neonTafel(b, 'ATELIER', 0.95, BODEN + 1.27, vz + 0.02, 0, 1.0, 0.2, N.magenta);
  // Sheddach: drei Zähne, jeweils Glas nach vorn und eine Dachschräge nach hinten
  for (let i = 0; i < 3; i++) {
    const zf = vz - i * 0.667;
    b.teil(kasten(3.06, 0.07, 0.82, 0.02), i % 2 ? N.dachHell : N.dach, ax, BODEN + 1.74, zf - 0.345, { rx: -0.56, name: i % 2 ? 'dach2' : 'dach' });
    b.teil(quader(2.84, 0.36, 0.03), glas(), ax, BODEN + 1.69, zf - 0.03);
    b.teil(kasten(3.02, 0.06, 0.07, 0.01), N.stahl, ax, BODEN + 1.9, zf - 0.03);
    for (let k = -3; k <= 3; k++) b.teil(quader(0.03, 0.4, 0.045), N.stahl, ax + k * 0.47, BODEN + 1.7, zf - 0.025);
    for (const s of [-1, 1]) b.teil(keil(0.667, 0.42, 0.06), N.keramik, ax + s * 1.47, BODEN + 1.5, zf, { ry: PI / 2 });
  }
  // Farbkleckse an der Front
  neon(b, zylinder(0.15, 0.15, 0.02, 14), N.magenta, 1.38, BODEN + 0.85, vz + 0.012, { rx: PI / 2 });
  neon(b, quader(0.3, 0.06, 0.02), N.gold, 1.42, BODEN + 0.55, vz + 0.012, { rz: 0.5 });
  neon(b, zylinder(0.08, 0.08, 0.02, 10), N.cyan, 1.52, BODEN + 1.08, vz + 0.012, { rx: PI / 2 });
  // Wandbild an der Seite: Regenbogen-Säulen und Sonne
  b.mit(ax + 1.512, BODEN, az, PI / 2, () => {
    NEON.forEach((f, i) => neon(b, quader(0.2, 0.5 + ((i * 2) % 5) * 0.16, 0.02), f, -0.7 + i * 0.26, 0.25 + (0.5 + ((i * 2) % 5) * 0.16) / 2, 0));
    neon(b, zylinder(0.2, 0.2, 0.02, 16), N.gold, 0.68, 1.1, 0, { rx: PI / 2 });
    striche(b, SYMBOL.zickzack, 0.15, 0.32, 0.012, 0.9, N.weiss, 0.05);
  });
  fband(b, ax - 1.5, BODEN + 0.8, az, -PI / 2, 1.3, 0.6, N.stahl);
  // Staffelei mit Leuchtbild, darum kreist die Sprüh-Drohne
  b.mit(-1.45, BODEN, 1.2, 0.45, () => {
    for (const s of [-1, 1]) chr(b, quader(0.035, 1.1, 0.035), s * 0.2, 0.54, 0.05, { rz: s * 0.12 });
    chr(b, quader(0.035, 1.05, 0.035), 0, 0.5, -0.18, { rx: -0.3 });
    chr(b, quader(0.56, 0.03, 0.06), 0, 0.46, 0.08);
    b.teil(kasten(0.64, 0.5, 0.03, 0.01), N.keramik, 0, 0.75, 0.09);
    neon(b, quader(0.56, 0.14, 0.012), N.cyan, 0, 0.6, 0.108);
    neon(b, zylinder(0.09, 0.09, 0.012, 12), N.gold, 0.14, 0.86, 0.108, { rx: PI / 2 });
    neon(b, quader(0.2, 0.2, 0.012), N.magenta, -0.12, 0.76, 0.11, { rz: PI / 4 });
  });
  kreisend(b, -1.45, BODEN + 1.5, 1.2, 0.42, (u) => drohne(u, N.magenta, 0.9), { tempo: 1.1, hub: 0.05 });
  // kinetische Skulptur
  b.teil(zylinder(0.2, 0.24, 0.12, 10), N.schiefer, 1.78, BODEN + 0.06, 1.35);
  chr(b, zylinder(0.02, 0.03, 0.95, 6), 1.78, BODEN + 0.58, 1.35);
  drehend(b, 1.78, BODEN + 1.08, 1.35, (u) => {
    chr(u, quader(0.62, 0.015, 0.015), 0, 0, 0, { rz: 0.25 });
    chr(u, quader(0.015, 0.015, 0.5), 0, 0.1, 0, { rx: 0.3 });
    neon(u, kugel(0.07, 8, 6), N.magenta, 0.3, 0.075, 0);
    neon(u, kegel(0.06, 0.12, 4), N.magenta, 0, 0.18, -0.24, { flach: true });
    neon(u, kasten(0.1, 0.1, 0.1, 0.01), N.cyan, -0.3, -0.075, 0);
    neon(u, torus(0.06, 0.016), N.cyan, 0, 0.03, 0.24);
  }, { achse: 'y', tempo: 0.7 });
  // Kunstwürfel als Hologramm auf einem Sockel
  b.teil(kasten(0.26, 0.4, 0.26, 0.02), N.stahl, -0.72, BODEN + 0.2, 1.3);
  wippend(b, -0.72, BODEN + 0.66, 1.3, (u) => {
    holo(u, ikosaeder(0.16, 0), N.violett, 0, 0, 0, { flach: true });
  }, { hub: 0.04, dreh: 1.1 });
  // Farbeimer, Riesenpinsel, Bank mit Katze
  NEON.slice(0, 4).forEach((f, i) => {
    b.teil(zylinder(0.065, 0.055, 0.11, 8), N.schiefer, -0.2 + i * 0.17, BODEN + 0.055, 1.08 + (i % 2) * 0.08);
    neon(b, zylinder(0.055, 0.055, 0.012, 8), f, -0.2 + i * 0.17, BODEN + 0.115, 1.08 + (i % 2) * 0.08);
  });
  b.teil(zylinder(0.03, 0.03, 1.3, 6), '#c9a070', -1.2, BODEN + 0.65, vz + 0.1, { rz: 0.16 });
  chr(b, zylinder(0.045, 0.04, 0.12, 6), -1.31, BODEN + 1.32, vz + 0.1, { rz: 0.16 });
  neon(b, kegel(0.05, 0.2, 6), N.magenta, -1.335, BODEN + 1.47, vz + 0.1, { rz: 0.16 });
  sitzbank(b, 0.15, BODEN, 1.62, 0, N.magenta, 0.7);
  kleintier(b, 0.15, 1.62, 'katze', N.keramik, { y0: BODEN + 0.335, ry: 0.3, zweit: N.schiefer });
  // Abluftrohr an der Seite
  chr(b, zylinder(0.06, 0.06, 2.2, 8), ax - 1.58, BODEN + 1.1, az - 0.6);
  chr(b, zylinder(0.09, 0.07, 0.1, 8), ax - 1.58, BODEN + 2.25, az - 0.6);
  return { rauch: [V(ax - 1.58, BODEN + 2.4, az - 0.6)], hoehe: 3.0 };
};

/** Hafen = Schwebe-Dock am Kanal: schwebender Frachter über dem Wasser, Kran mit Laufkatze, Container, Dock-Büro mit Münz-Hologramm */
const hafen: Bauer = (b) => {
  b.teil(kasten(PLATZ, 0.14, PLATZ, 0.05), N.kante, 0, 0.07, 0);
  b.teil(kasten(PLATZ - 0.1, 0.16, PLATZ - 0.1, 0.04), N.gehsteig, 0, 0.08, 0);
  // Kanal hinten mit Leuchtlinien der Fahrrinne
  b.teil(quader(PLATZ - 0.7, 0.02, 2.75), N.wasser, 0, 0.172, -0.78, { glanz: true, keinSchatten: true });
  for (const zz of [-2.0, 0.3]) neon(b, quader(PLATZ - 0.9, 0.008, 0.03), N.cyan, 0, 0.186, zz);
  for (let i = 0; i < 6; i++) neon(b, quader(0.3, 0.008, 0.03), N.cyan, -1.75 + i * 0.7, 0.186, -1.7);
  // Kai vorn
  const K = 0.22;
  b.teil(kasten(PLATZ - 0.7, 0.22, 1.7, 0.03), N.platte, 0, 0.11, 1.3);
  b.teil(kasten(PLATZ - 0.6, 0.12, 0.18, 0.02), N.schiefer, 0, 0.22, 0.47);
  for (let i = -5; i <= 5; i++) neon(b, quader(0.2, 0.012, 0.05), N.gold, i * 0.38, 0.286, 0.47);
  for (let i = 1; i < 6; i++) b.teil(quader(0.02, 0.006, 1.5), N.fuge, -2.15 + i * 0.72, K + 0.004, 1.35, { keinSchatten: true });
  // Schwebe-Steg
  b.teil(kasten(0.75, 0.06, 1.5, 0.02), N.keramik, -1.6, 0.36, -0.32);
  for (const pz of [0.2, -0.85]) for (const s of [-1, 1]) {
    b.teil(zylinder(0.09, 0.07, 0.05, 8), N.schiefer, -1.6 + s * 0.26, 0.31, pz);
    neon(b, zylinder(0.065, 0.065, 0.012, 8), N.cyan, -1.6 + s * 0.26, 0.28, pz);
  }
  for (const s of [-1, 1]) neon(b, quader(0.02, 0.02, 1.46), N.gold, -1.6 + s * 0.365, 0.395, -0.32);
  // Schwebe-Frachter
  holo(b, scheibe(0.8, 18), N.cyan, 0.55, 0.19, -1.0, { sx: 1.3, sz: 0.5 });
  b.lebendig(0.55, 0.62, -1.0, (u) => {
    u.teil(kasten(1.9, 0.3, 0.7, 0.14), N.keramik, 0, 0, 0);
    u.teil(kegel(0.33, 0.5, 4), N.keramik, 1.12, 0, 0, { rz: -PI / 2, sx: 0.9 });
    u.teil(kasten(1.6, 0.1, 0.5, 0.04), N.stahl, -0.05, -0.18, 0);
    neon(u, quader(1.5, 0.02, 0.36), N.cyan, -0.05, -0.24, 0);
    for (const s of [-1, 1]) neon(u, quader(1.7, 0.03, 0.012), N.cyan, 0, 0.02, s * 0.352);
    u.teil(kasten(0.46, 0.34, 0.56, 0.05), N.stahl, -0.66, 0.32, 0);
    neon(u, quader(0.02, 0.14, 0.44), N.cyan, -0.425, 0.36, 0);
    for (const s of [-1, 1]) neon(u, quader(0.3, 0.12, 0.012), N.cyan, -0.66, 0.36, s * 0.284);
    u.teil(kasten(0.56, 0.06, 0.64, 0.02), N.dach, -0.66, 0.52, 0, { name: 'dach' });
    u.teil(zylinder(0.012, 0.02, 0.5, 5), N.stahl, -0.66, 0.8, 0);
    neon(u, kugel(0.035, 6, 5), N.magenta, -0.66, 1.07, 0);
    for (const [cx, cy, cz, hell] of [[0.0, 0.26, -0.15, 0], [0.0, 0.26, 0.15, 1], [0.48, 0.26, 0, 0], [0.02, 0.5, 0, 1]] as const) {
      u.teil(kasten(0.42, 0.22, 0.26, 0.02), hell ? N.keramik : N.stahl, cx, cy, cz);
      neon(u, quader(0.12, 0.03, 0.264), N.magenta, cx + 0.1, cy + 0.04, cz);
    }
  }, (obj, t) => {
    obj.position.y = Math.sin(t * 1.1) * 0.05;
    obj.rotation.z = Math.sin(t * 0.8) * 0.02;
    obj.rotation.x = Math.sin(t * 0.6 + 1) * 0.035;
  }, 0.1);
  // Kran mit Laufkatze
  block(b, 0.34, 2.1, 0.34, { x: -0.6, z: 0.9, y0: K, farbe: N.stahlHell, kante: N.gold, r: 0.02 });
  b.teil(kasten(0.5, 0.1, 0.5, 0.02), N.schiefer, -0.6, K + 0.05, 0.9);
  b.teil(kasten(0.42, 0.3, 0.42, 0.03), N.keramik, -0.6, K + 1.82, 0.9);
  b.teil(quader(0.44, 0.12, 0.02), glas(), -0.6, K + 1.84, 1.115);
  b.teil(quader(0.14, 0.12, 3.0), N.schiefer, -0.6, K + 2.2, -0.3);
  b.teil(kasten(0.3, 0.26, 0.3, 0.02), N.stahl, -0.6, K + 2.2, 1.1);
  chr(b, zylinder(0.008, 0.008, 1.72, 4), -0.6, K + 2.52, -0.74, { rx: 1.2 });
  chr(b, zylinder(0.02, 0.03, 0.7, 5), -0.6, K + 2.5, 0.9);
  blinker(b, -0.6, K + 2.9, 0.9, N.gold, 0.05, 0.9);
  for (let i = 0; i < 7; i++) neon(b, quader(0.012, 0.03, 0.12), N.gold, -0.525, K + 2.2, -1.6 + i * 0.42);
  pendler(b, -0.6, K + 2.1, -0.6, 1.6, (u) => {
    u.teil(kasten(0.26, 0.08, 0.2, 0.02), N.kante, 0, 0, 0);
    u.teil(zylinder(0.007, 0.007, 0.62, 4), N.kante, 0, -0.34, 0);
    u.teil(kasten(0.3, 0.2, 0.42, 0.02), N.schiefer, 0, -0.74, 0);
    neon(u, quader(0.305, 0.03, 0.12), N.magenta, 0, -0.7, 0.1);
  }, { ry: PI / 2, tempo: 0.22 });
  // Container auf dem Kai
  container(b, -1.6, K, 1.25, 0.08, N.stahlHell, 1, N.cyan);
  container(b, -1.58, K + 0.27, 1.25, -0.06, N.dach, 1, N.gold);
  container(b, -1.62, K, 1.58, 0.02, N.keramik, 1, N.magenta);
  container(b, -0.05, K, 1.6, 0.3, N.schiefer, 0.9, N.gruen);
  // Dock-Büro mit Münz-Hologramm (Handel)
  block(b, 1.15, 0.95, 0.85, { x: 1.5, z: 1.05, y0: K, farbe: N.keramik, kante: N.cyan });
  tuerN(b, 1.28, 1.475, 0, { w: 0.4, h: 0.7, y0: K });
  fband(b, 1.85, K + 0.5, 1.475, 0, 0.3, 0.3, N.stahl);
  fband(b, 0.925, K + 0.52, 1.05, -PI / 2, 0.5, 0.3, N.stahl);
  flachdach(b, 1.15, 0.85, K + 0.95, 1.5, 1.05);
  neonTafel(b, 'HAFEN', 1.5, K + 1.22, 1.46, 0, 0.9, 0.2, N.cyan);
  holoSockel(b, 1.5, K + 1.09, 0.95, 0.18, N.gold);
  wippend(b, 1.5, K + 1.82, 0.95, (u) => {
    holo(u, zylinder(0.27, 0.27, 0.04, 6), N.gold, 0, 0, 0, { rx: PI / 2 });
    for (const s of [-1, 1]) striche(u, GLYPHEN[5]!, 0, 0, s * 0.03, 0.26, N.cyan, 0.16);
  }, { hub: 0.05, dreh: 1.0 });
  // Poller, Leuchtfeuer, Boje
  for (const px of [-2.0, -1.0, 0.3, 0.9]) {
    b.teil(zylinder(0.07, 0.09, 0.2, 8), N.schiefer, px, K + 0.14, 0.64);
    neon(b, zylinder(0.075, 0.075, 0.025, 8), N.cyan, px, K + 0.22, 0.64);
  }
  chr(b, zylinder(0.025, 0.04, 1.45, 6), 0.45, K + 0.72, 1.0);
  b.teil(zylinder(0.09, 0.09, 0.06, 8), N.kante, 0.45, K + 1.46, 1.0);
  drehend(b, 0.45, K + 1.56, 1.0, (u) => {
    neon(u, zylinder(0.06, 0.06, 0.12, 8), N.gold, 0, 0, 0);
    for (const s of [-1, 1]) neon(u, quader(0.3, 0.035, 0.035), N.gold, s * 0.2, 0, 0);
  }, { achse: 'y', tempo: 1.6 });
  b.licht(0.45, K + 1.56, 1.0, 2.2);
  wippend(b, -0.7, 0.2, -1.75, (u) => {
    u.teil(kegel(0.11, 0.24, 8), N.keramik, 0, 0.1, 0);
    neon(u, kugel(0.05, 6, 5), N.magenta, 0, 0.26, 0);
  }, { hub: 0.03, schaukel: 0.12, tempo: 1.7 });
  box(b, 0.85, K, 1.62, 0.85, N.schiefer, N.gold);
  const rauch = schlot(b, 1.85, K + 1.07, 0.8, 0.16);
  return { rauch: [rauch], hoehe: 3.3 };
};

/** E284: Schachhaus = Schach-Würfel: Fassade mit leuchtendem 8×8-Brett, Holo-König über dem Dach, Bodenbrett mit Figuren, Chrom-Springer */
const schachhaus: Bauer = (b) => {
  platz(b, { ecken: N.cyan });
  const ax = -0.7;
  const az = -1.0;
  const w = 2.2;
  const h = 2.1;
  const d = 1.9;
  const vz = az + d / 2;
  pfad(b, vz + 0.3, -0.2, 0.6, N.cyan);
  block(b, w, h, d, { x: ax, z: az, farbe: N.nacht, sockel: N.stahl, kante: N.cyan, band: N.magenta });
  tuerN(b, -0.2, vz, 0, { w: 0.54, farbe: N.cyan });
  for (const y of [0.55, 1.2]) fband(b, ax - 0.55, BODEN + y, vz, 0, 0.8, 0.34, N.stahl);
  neonTafel(b, 'SCHACH', -0.2, BODEN + 1.32, vz + 0.02, 0, 0.9, 0.2, N.cyan);
  // Brett-Fries über der Tür
  for (let i = 0; i < 14; i++) {
    const x = ax - w / 2 + 0.18 + i * 0.142;
    if (i % 2) neon(b, quader(0.13, 0.13, 0.02), N.weiss, x, BODEN + 1.82, vz + 0.012);
    else b.teil(quader(0.13, 0.13, 0.02), N.kante, x, BODEN + 1.82, vz + 0.012, { keinSchatten: true });
  }
  // rechte Seite: das ganze 8 × 8-Brett als Leuchtfassade
  b.mit(ax + w / 2 + 0.006, BODEN + 0.25, az, PI / 2, () => {
    b.teil(kasten(1.72, 1.72, 0.03, 0.01), N.kante, 0, 0.86, 0);
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 8; j++) {
        const x = -0.7 + i * 0.2;
        const y = 0.16 + j * 0.2;
        if ((i + j) % 2) neon(b, quader(0.18, 0.18, 0.02), N.cyan, x, y, 0.02);
        else b.teil(quader(0.18, 0.18, 0.02), N.stahl, x, y, 0.02, { keinSchatten: true });
      }
  });
  fband(b, ax - w / 2, BODEN + 1.0, az, -PI / 2, 1.2, 0.4, N.stahl);
  flachdach(b, w, d, BODEN + h, ax, az);
  const top = BODEN + h + 0.14;
  const rauch = schlot(b, ax - 0.75, top, az - 0.6, 0.3);
  // Holo-König über dem Dach: dreht sich langsam und schwebt
  holoSockel(b, ax + 0.2, top, az, 0.34, N.magenta);
  b.licht(ax + 0.2, top + 0.8, az, 2.4);
  wippend(b, ax + 0.2, top + 0.14, az, (u) => {
    holo(u, zylinder(0.28, 0.32, 0.1, 14), N.magenta, 0, 0.05, 0);
    holo(u, zylinder(0.22, 0.24, 0.06, 14), N.magenta, 0, 0.13, 0);
    holo(u, zylinder(0.11, 0.21, 0.62, 14), N.magenta, 0, 0.47, 0);
    holo(u, zylinder(0.19, 0.19, 0.05, 14), N.magenta, 0, 0.8, 0);
    holo(u, zylinder(0.21, 0.13, 0.22, 14), N.magenta, 0, 0.94, 0);
    neon(u, torus(0.2, 0.018), N.weiss, 0, 1.05, 0, { rx: PI / 2 });
    neon(u, quader(0.07, 0.3, 0.07), N.weiss, 0, 1.22, 0);
    neon(u, quader(0.22, 0.07, 0.07), N.weiss, 0, 1.26, 0);
  }, { hub: 0.06, tempo: 1.0, dreh: 0.5 });
  // Bodenbrett vorn rechts mit Leuchtrahmen und Figuren
  const feld = 0.17;
  const bx = 0.9;
  const bz = 0.95;
  b.teil(kasten(feld * 8 + 0.12, 0.05, feld * 8 + 0.12, 0.02), N.kante, bx, BODEN + 0.025, bz);
  ring(b, feld * 8 + 0.12, feld * 8 + 0.12, BODEN + 0.04, N.cyan, bx, bz, 0.03);
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 8; j++) b.teil(quader(feld - 0.012, 0.02, feld - 0.012), (i + j) % 2 ? N.stahl : N.keramik, bx - 0.595 + i * feld, BODEN + 0.055, bz - 0.595 + j * feld, { keinSchatten: true });
  const hell = N.keramik;
  const dunkel = N.stahlHell;
  const stellung: [Parameters<typeof schachfigur>[1], number, number, string][] = [
    ['koenig', 6, 7, hell], ['turm', 5, 7, hell], ['bauer', 6, 6, hell], ['bauer', 7, 5, hell], ['springer', 2, 5, hell], ['dame', 3, 4, hell],
    ['koenig', 6, 0, dunkel], ['turm', 0, 0, dunkel], ['bauer', 5, 1, dunkel], ['bauer', 6, 1, dunkel], ['laeufer', 4, 2, dunkel], ['springer', 5, 2, dunkel],
  ];
  for (const [art, i, j, f] of stellung) schachfigur(b, art, bx - 0.595 + i * feld, BODEN + 0.065, bz - 0.595 + j * feld, f, 0.55, f === dunkel ? PI : 0);
  // Chrom-Springer auf Leuchtsockel vorn links
  b.mit(-1.55, BODEN, 1.15, 0.5, () => {
    b.teil(kasten(0.6, 0.32, 0.6, 0.03), N.stahl, 0, 0.16, 0);
    ring(b, 0.6, 0.6, 0.3, N.magenta);
    neon(b, quader(0.4, 0.02, 0.4), N.magenta, 0, 0.33, 0);
  });
  b.mit(-1.55, BODEN + 0.34, 1.15, 0.5, () => {
    b.teil(zylinder(0.13, 0.15, 0.05, 12), N.chrom, 0, 0.025, 0, { metall: true });
    b.teil(zylinder(0.07, 0.1, 0.12, 10), N.chrom, 0, 0.14, 0, { metall: true });
    b.teil(quader(0.1, 0.24, 0.13), N.chrom, 0, 0.3, -0.01, { rx: -0.25, metall: true });
    b.teil(quader(0.09, 0.09, 0.2), N.chrom, 0, 0.4, 0.05, { rx: 0.35, metall: true });
    for (const sx of [-1, 1]) b.teil(kegel(0.02, 0.07, 4), N.chrom, sx * 0.03, 0.47, -0.04, { metall: true });
    neon(b, quader(0.03, 0.16, 0.05), N.magenta, 0, 0.32, -0.09, { rx: -0.25 });
    neon(b, kugel(0.018, 5, 4), N.cyan, 0.05, 0.43, 0.08);
  }, 2.1);
  // Tischchen mit Schachuhr, Bank für Zuschauer
  b.mit(0.5, BODEN, 1.8, 0, () => {
    chr(b, zylinder(0.03, 0.05, 0.34, 8), 0, 0.17, 0);
    b.teil(zylinder(0.2, 0.2, 0.04, 12), N.keramik, 0, 0.36, 0);
    b.teil(kasten(0.2, 0.09, 0.08, 0.01), N.kante, 0, 0.425, 0);
    for (const s of [-1, 1]) neon(b, zylinder(0.03, 0.03, 0.01, 10), s < 0 ? N.cyan : N.magenta, s * 0.05, 0.43, 0.042, { rx: PI / 2 });
    pulsierend(b, 0.05, 0.47, 0, (u) => neon(u, zylinder(0.014, 0.014, 0.03, 6), N.rot, 0, 0.015, 0), { von: 0.6, bis: 1, tempo: 2, nurY: true });
  });
  sitzbank(b, 1.98, BODEN, 0.95, -PI / 2, N.magenta, 0.9);
  leuchte(b, 1.95, BODEN, -0.1, 1.1, N.magenta);
  kuebelN(b, 0.75, BODEN, -0.25, 0.9, N.cyan);
  return { rauch: [rauch], hoehe: top + 1.4 };
};

/** Jedes weitere Gebäude: Wohnturm, Kapselhaus, Loft, Rundturm oder Zwillingstürme (fest aus rnd), Leuchtfarben je Haus anders */
const haus: Bauer = (b, g, rnd) => {
  const form = Math.floor(rnd() * 5) % 5;
  const ai = Math.floor(rnd() * NEON.length) % NEON.length;
  const akzent = NEON[ai]!;
  const zweit = NEON[(ai + 1 + (Math.floor(rnd() * 3) % 3)) % NEON.length]!;
  const fassade = [N.stahl, N.stahlHell, N.schiefer, N.keramik][Math.floor(rnd() * 4) % 4]!;
  platz(b, { ecken: akzent });
  let hoehe = 3;
  let rauch = V(0, 3, 0);
  let tuerX = 0;
  let vz = 0.4;
  let tafelY = BODEN + 1.16;
  let tuerH = 0.86;
  if (form === 0) {
    // Wohnturm mit versetzten Balkonen, Dachgarten und Garage
    const n = 4 + (Math.floor(rnd() * 3) % 3);
    const h = 1.28 + n * 0.44;
    const tx = -0.35;
    const tz = -0.55;
    block(b, 2.1, h, 1.8, { x: tx, z: tz, farbe: fassade, sockel: N.kante, kante: akzent });
    vz = tz + 0.9;
    tuerX = tx - 0.45;
    etagen(b, 2.1, 1.8, BODEN + 1.5, n, 0.44, { x: tx, z: tz, seiten: [1, 2, 3] });
    for (let i = 0; i < n; i++) {
      const y = BODEN + 1.5 + i * 0.44;
      fband(b, tx + (i % 2 ? -0.5 : 0.5), y, vz, 0, 0.7, 0.22);
      const bx = tx + (i % 2 ? 0.5 : -0.5);
      b.teil(quader(0.3, 0.3, 0.02), glas(), bx, y - 0.01, vz + 0.012);
      b.teil(kasten(0.8, 0.05, 0.3, 0.015), N.schiefer, bx, y - 0.18, vz + 0.15);
      neon(b, quader(0.8, 0.02, 0.02), i % 2 ? akzent : zweit, bx, y + 0.0, vz + 0.29);
      for (const s of [-1, 1]) chr(b, quader(0.015, 0.16, 0.015), bx + s * 0.39, y - 0.08, vz + 0.29);
      if (i % 2 === 0) b.teil(ikosaeder(0.08, 0), N.laub, bx + 0.25, y - 0.08, vz + 0.2, { flach: true });
    }
    fband(b, tx + 0.5, BODEN + 0.62, vz, 0, 0.75, 0.5);
    flachdach(b, 2.1, 1.8, BODEN + h, tx, tz);
    garten(b, tx - 0.3, BODEN + h + 0.12, tz, 1.1, 1.2, rnd, true);
    rauch = schlot(b, tx + 0.7, BODEN + h + 0.12, tz - 0.5, 0.3);
    antenne(b, tx + 0.75, BODEN + h + 0.12, tz + 0.55, 0.8, akzent, true);
    block(b, 1.1, 0.95, 1.4, { x: 1.4, z: tz - 0.1, farbe: N.stahl, kante: zweit });
    b.teil(kasten(0.9, 0.72, 0.04, 0.01), N.schiefer, 1.4, BODEN + 0.38, tz + 0.61);
    for (let i = 0; i < 4; i++) b.teil(quader(0.86, 0.015, 0.01), N.kante, 1.4, BODEN + 0.16 + i * 0.16, tz + 0.634);
    b.teil(kasten(1.2, 0.07, 1.5, 0.02), N.dachHell, 1.4, BODEN + 0.98, tz - 0.1, { name: 'dach2' });
    klima(b, 1.4, BODEN + 1.02, tz - 0.2);
    hoehe = h + 1.3;
  } else if (form === 1) {
    // Kapselhaus: abgerundete Wohnkapseln, versetzt gestapelt an einem Tragmast
    const n = 3 + (Math.floor(rnd() * 2) % 2);
    const tz = -0.5;
    vz = tz + 0.75;
    b.teil(kasten(0.6, n * 0.86 + 0.5, 0.4, 0.04), N.stahl, 0, BODEN + (n * 0.86 + 0.5) / 2, tz - 0.78);
    for (let i = 0; i < n; i++) {
      const kx = i % 2 ? 0.3 : -0.3;
      const y = BODEN + 0.1 + i * 0.86;
      b.teil(kasten(2.3, 0.78, 1.5, 0.3), i % 2 ? N.keramik : fassade, kx, y + 0.39, tz);
      neon(b, quader(1.9, 0.03, 0.02), i % 2 ? zweit : akzent, kx, y + 0.12, vz + 0.004);
      for (const fx of i === 0 ? [-0.62, 0.72] : [-0.62, 0.05, 0.72]) fenster(b, kx + fx, y + 0.46, vz, 0, { w: 0.32, rund: true, rahmen: N.kante });
      for (const s of [-1, 1]) fenster(b, kx + s * 1.15, y + 0.42, tz, (s * PI) / 2, { w: 0.4, rund: true, rahmen: N.kante });
      // freie Stufe der Kapsel darunter: Kübel
      if (i > 0) b.teil(ikosaeder(0.11, 0), i % 2 ? N.laub : N.laubHell, kx > 0 ? -1.2 : 1.2, y + 0.1, tz + 0.3, { flach: true });
    }
    const kxo = (n - 1) % 2 ? 0.3 : -0.3;
    const yo = BODEN + 0.1 + n * 0.86;
    b.teil(kasten(2.0, 0.3, 1.3, 0.14), N.dach, kxo, yo - 0.06, tz, { name: 'dach' });
    antenne(b, kxo - 0.6, yo + 0.08, tz, 0.7, akzent, true);
    klima(b, kxo + 0.5, yo + 0.08, tz - 0.1);
    rauch = V(0, yo + 0.75, tz - 0.78);
    chr(b, zylinder(0.08, 0.1, 0.16, 8), 0, yo + 0.55, tz - 0.78);
    tuerX = -0.25;
    tuerH = 0.7;
    tafelY = BODEN + 1.0;
    hoehe = n * 0.86 + 1.2;
  } else if (form === 2) {
    // Loft: breites Erdgeschoss mit großem Fenster, Galerie mit Pultdach, Dachterrasse
    const tz = -0.5;
    block(b, 3.2, 1.35, 1.9, { z: tz, farbe: fassade, sockel: N.kante, kante: akzent });
    vz = tz + 0.95;
    tuerX = -1.0;
    fband(b, 0.5, BODEN + 0.7, vz, 0, 1.6, 0.8);
    for (const s of [-1, 1]) fband(b, s * 1.6, BODEN + 0.75, tz, (s * PI) / 2, 1.3, 0.5);
    block(b, 1.8, 0.9, 1.5, { x: 0.6, z: tz - 0.1, y0: BODEN + 1.35, farbe: fassade === N.keramik ? N.schiefer : N.keramik, kante: zweit });
    fband(b, 0.6, BODEN + 1.82, tz + 0.65, 0, 1.3, 0.45);
    fband(b, 1.5, BODEN + 1.82, tz - 0.1, PI / 2, 1.0, 0.4);
    b.teil(kasten(1.76, 0.24, 0.4, 0.02), N.keramik, 0.6, BODEN + 2.36, tz - 0.6);
    b.teil(kasten(2.0, 0.09, 1.75, 0.03), N.dach, 0.6, BODEN + 2.47, tz - 0.1, { rx: 0.22, name: 'dach' });
    for (let i = 0; i < 4; i++) b.teil(quader(0.014, 0.012, 1.6), N.dachHell, -0.15 + i * 0.5, BODEN + 2.525, tz - 0.1, { rx: 0.22, name: 'dach2' });
    b.teil(kasten(1.45, 0.06, 1.95, 0.02), N.dachHell, -0.88, BODEN + 1.38, tz, { name: 'dach2' });
    for (const s of [-1, 1]) neon(b, quader(1.4, 0.02, 0.02), akzent, -0.9, BODEN + 1.62, tz + s * 0.93);
    neon(b, quader(0.02, 0.02, 1.86), akzent, -1.6, BODEN + 1.62, tz);
    for (const [gx, gz] of [[-1.6, 0.93], [-1.6, -0.93], [-0.9, 0.93], [-0.2, 0.93]] as const) chr(b, quader(0.02, 0.22, 0.02), gx, BODEN + 1.52, tz + gz);
    garten(b, -1.1, BODEN + 1.41, tz - 0.5, 0.8, 0.6, rnd, true);
    b.teil(kasten(0.6, 0.06, 0.26, 0.02), N.keramik, -0.9, BODEN + 1.56, tz + 0.35, { rz: 0.12 });
    rauch = schlot(b, 1.2, BODEN + 2.52, tz - 0.55, 0.3);
    antenne(b, 0.0, BODEN + 2.3, tz - 0.6, 0.7, akzent, true);
    klima(b, 1.2, BODEN + 0.2, tz - 0.96, PI);
    hoehe = 3.5;
  } else if (form === 3) {
    // Rundturm mit Ringbalkonen und Kuppel, daneben eine Kapsel
    const tx = -0.25;
    const tz = -0.5;
    const stock = 3 + (Math.floor(rnd() * 2) % 2);
    const h = 1.1 + stock * 0.62;
    b.teil(zylinder(1.02, 1.08, h, 16), fassade, tx, BODEN + h / 2, tz);
    b.teil(zylinder(1.14, 1.14, 0.16, 16), N.kante, tx, BODEN + 0.08, tz);
    for (let i = 0; i < stock; i++) {
      const y = BODEN + 1.4 + i * 0.62;
      b.teil(zylinder(1.26, 1.26, 0.05, 16), N.schiefer, tx, y - 0.3, tz);
      neon(b, torus(1.26, 0.014), i % 2 ? zweit : akzent, tx, y - 0.14, tz, { rx: PI / 2 });
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * PI * 2 + i * 0.39;
        b.teil(quader(0.34, 0.3, 0.02), glas(), tx + Math.sin(a) * 1.035, y + 0.02, tz + Math.cos(a) * 1.035, { ry: a });
        chr(b, quader(0.015, 0.16, 0.015), tx + Math.sin(a + 0.39) * 1.25, y - 0.2, tz + Math.cos(a + 0.39) * 1.25);
      }
    }
    for (const a of [-0.85, 0.85]) b.teil(quader(0.36, 0.4, 0.02), glas(), tx + Math.sin(a) * 1.055, BODEN + 0.62, tz + Math.cos(a) * 1.055, { ry: a });
    b.teil(zylinder(1.1, 1.06, 0.12, 16), N.kante, tx, BODEN + h + 0.02, tz);
    kuppel(b, tx, BODEN + h + 0.06, tz, 1.04, N.dach, { sy: 0.55, knauf: N.chrom });
    neon(b, torus(1.08, 0.018), akzent, tx, BODEN + h + 0.08, tz, { rx: PI / 2 });
    antenne(b, tx, BODEN + h + 0.66, tz, 0.6, akzent, true);
    vz = tz + 1.07;
    tuerX = tx;
    b.teil(kasten(0.95, 0.8, 0.95, 0.28), N.keramik, 1.45, BODEN + 0.4, -0.2);
    fenster(b, 1.45, BODEN + 0.45, 0.275, 0, { w: 0.36, rund: true, rahmen: N.kante });
    neon(b, quader(0.6, 0.025, 0.02), zweit, 1.45, BODEN + 0.14, 0.279);
    klima(b, 1.45, BODEN + 0.8, -0.3);
    chr(b, zylinder(0.05, 0.05, h + 0.5, 6), tx + 0.75, BODEN + (h + 0.5) / 2, tz - 0.8);
    rauch = V(tx + 0.75, BODEN + h + 0.65, tz - 0.8);
    hoehe = h + 1.5;
  } else {
    // Zwillingstürme mit Glasbrücke
    const tz = -0.55;
    const n1 = 5 + (Math.floor(rnd() * 2) % 2);
    const n2 = 3 + (Math.floor(rnd() * 2) % 2);
    const h1 = 1.25 + n1 * 0.44;
    const h2 = 1.25 + n2 * 0.44;
    const hell = fassade === N.keramik ? N.schiefer : N.keramik;
    block(b, 1.15, h1, 1.5, { x: -0.95, z: tz, farbe: fassade, sockel: N.kante, kante: akzent });
    block(b, 1.15, h2, 1.5, { x: 0.95, z: tz, farbe: hell, sockel: N.kante, kante: zweit });
    etagen(b, 1.15, 1.5, BODEN + 1.45, n1, 0.44, { x: -0.95, z: tz });
    etagen(b, 1.15, 1.5, BODEN + 1.45, n2, 0.44, { x: 0.95, z: tz });
    for (const s of [-1, 1]) fband(b, s * 0.95, BODEN + 0.62, tz + 0.75, 0, 0.7, 0.5);
    block(b, 0.8, 1.1, 1.2, { z: tz, farbe: N.stahl, kante: null });
    b.teil(kasten(0.9, 0.06, 1.3, 0.02), N.dachHell, 0, BODEN + 1.12, tz, { name: 'dach2' });
    b.teil(kasten(0.86, 0.32, 0.5, 0.04), N.kante, 0, BODEN + 2.1, tz);
    b.teil(quader(0.76, 0.2, 0.52), glas(), 0, BODEN + 2.1, tz);
    for (const s of [-1, 1]) neon(b, quader(0.76, 0.02, 0.02), akzent, 0, BODEN + 2.1 + s * 0.14, tz + 0.26);
    flachdach(b, 1.15, 1.5, BODEN + h1, -0.95, tz);
    flachdach(b, 1.15, 1.5, BODEN + h2, 0.95, tz);
    garten(b, 0.95, BODEN + h2 + 0.12, tz, 0.8, 1.1, rnd, true);
    antenne(b, -0.95, BODEN + h1 + 0.12, tz + 0.3, 0.9, akzent, true);
    rauch = schlot(b, -0.75, BODEN + h1 + 0.12, tz - 0.4, 0.25);
    klima(b, 0, BODEN + 1.15, tz + 0.2);
    reklame(b, [Math.floor(rnd() * 10), Math.floor(rnd() * 10), Math.floor(rnd() * 10)], -0.95 - 0.585, BODEN + h1 - 1.0, tz, -PI / 2, 0.24, zweit, { hoch: true });
    vz = tz + 0.6;
    tuerX = 0;
    hoehe = h1 + 1.2;
  }
  tuerN(b, tuerX, vz, 0, { w: 0.5, h: tuerH, farbe: akzent });
  pfad(b, vz + 0.36, tuerX, 0.7, akzent);
  neonTafel(b, g.name.toUpperCase().slice(0, 14), tuerX, tafelY, vz + 0.035, 0, 1.0, 0.2, akzent);
  // Vorgarten: Kübel, Leuchte und – je nach Haus – Schwebe-Roller, Robo-Hund oder Bank
  kuebelN(b, tuerX > 0.5 ? -1.75 : 1.8, BODEN, 1.45, 0.9, zweit);
  leuchte(b, tuerX - 0.62, BODEN, 1.62, 0.9, akzent);
  const was = Math.floor(rnd() * 3) % 3;
  const wx = tuerX < -0.5 ? 0.7 : tuerX > 0.5 ? -0.7 : -1.45;
  if (was === 0)
    wippend(b, wx, BODEN + 0.24, 1.4, (u) => {
      u.teil(kasten(0.56, 0.07, 0.17, 0.03), N.keramik, 0, 0, 0);
      u.teil(quader(0.03, 0.3, 0.03), N.keramik, 0.22, 0.15, 0, { rz: 0.2 });
      u.teil(quader(0.03, 0.03, 0.24), N.keramik, 0.19, 0.3, 0);
      u.teil(kasten(0.2, 0.05, 0.14, 0.02), N.keramik, -0.14, 0.07, 0);
      neon(u, quader(0.46, 0.02, 0.11), akzent, 0, -0.05, 0);
    }, { hub: 0.03, schaukel: 0.03, ry: 0.4 });
  else if (was === 1) kleintier(b, wx, 1.4, 'hund', N.chrom, { y0: BODEN, ry: 0.9, s: 1.15, zweit: N.schiefer });
  else sitzbank(b, wx, BODEN, 1.5, 0, akzent, 0.7);
  return { rauch: [rauch], hoehe };
};

/** Baustelle: Stahlskelett, schwebender Bauplan als Hologramm, Roboterarm, Schwebe-Palette, blinkende Absperrung */
const baustelle: Bauer = (b) => {
  platz(b, { flaeche: '#353349', ecken: N.gold, fugen: false });
  const bz = -0.5;
  b.teil(kasten(3.0, 0.1, 2.2, 0.02), N.schiefer, 0, BODEN + 0.05, bz);
  for (const sx of [-1.3, 0, 1.3])
    for (const sz of [-0.9, 0.9]) {
      b.teil(quader(0.09, 2.5, 0.09), N.stahlHell, sx, BODEN + 1.3, bz + sz);
      neon(b, quader(0.1, 0.06, 0.1), N.gold, sx, BODEN + 0.3, bz + sz);
    }
  for (const y of [1.3, 2.55]) {
    for (const sz of [-0.9, 0.9]) b.teil(quader(2.7, 0.08, 0.08), N.stahlHell, 0, BODEN + y, bz + sz);
    for (const sx of [-1.3, 0, 1.3]) b.teil(quader(0.08, 0.08, 1.88), N.stahlHell, sx, BODEN + y, bz);
  }
  b.teil(kasten(1.36, 0.06, 1.86, 0.01), N.schiefer, -0.65, BODEN + 1.37, bz);
  chr(b, quader(0.03, 1.8, 0.03), 0.65, BODEN + 1.92, bz + 0.9, { rz: 0.82 });
  chr(b, quader(0.03, 1.8, 0.03), 0.65, BODEN + 0.7, bz - 0.9, { rz: -0.82 });
  // Leiter
  for (const s of [-1, 1]) chr(b, quader(0.025, 1.45, 0.025), -1.05 + s * 0.13, BODEN + 0.72, bz + 1.12, { rx: -0.16 });
  for (let i = 0; i < 6; i++) chr(b, quader(0.26, 0.02, 0.02), -1.05, BODEN + 0.2 + i * 0.22, bz + 1.22 - i * 0.036);
  // Bauplan als Hologramm: Umriss des künftigen Turms
  wippend(b, 0, BODEN + 2.75, bz, (u) => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) holo(u, quader(0.025, 1.3, 0.025), N.cyan, sx * 1.1, 0.65, sz * 0.75);
    for (const y of [0, 0.65, 1.3]) {
      for (const sz of [-1, 1]) holo(u, quader(2.2, 0.025, 0.025), N.cyan, 0, y, sz * 0.75);
      for (const sx of [-1, 1]) holo(u, quader(0.025, 0.025, 1.5), N.cyan, sx * 1.1, y, 0);
    }
    holo(u, pyramide(1.0, 0.5), N.cyan, 0, 1.55, 0, { flach: true });
  }, { hub: 0.05, tempo: 0.9 });
  // Roboterarm schweißt
  b.teil(kasten(0.36, 0.2, 0.36, 0.03), N.schiefer, 1.6, BODEN + 0.1, 0.95);
  pendelnd(b, 1.6, BODEN + 0.2, 0.95, (u) => {
    gold(u, quader(0.09, 0.8, 0.09), 0, 0.4, 0);
    gold(u, quader(0.75, 0.07, 0.07), -0.32, 0.82, 0, { rz: 0.25 });
    gold(u, quader(0.05, 0.22, 0.05), -0.66, 0.64, 0);
    neon(u, kugel(0.05, 6, 5), N.cyan, -0.66, 0.5, 0);
  }, { achse: 'y', winkel: 0.5, tempo: 0.7, ry: -0.5 });
  // Schwebe-Palette mit Trägern
  wippend(b, -1.5, BODEN + 0.34, 1.05, (u) => {
    u.teil(kasten(0.62, 0.05, 0.46, 0.01), N.schiefer, 0, 0, 0);
    for (let i = 0; i < 3; i++) u.teil(quader(0.56, 0.07, 0.09), N.stahlHell, 0, 0.06 + (i === 2 ? 0.07 : 0), i === 2 ? 0 : -0.1 + i * 0.2);
    neon(u, quader(0.5, 0.02, 0.34), N.cyan, 0, -0.04, 0);
  }, { hub: 0.04, schaukel: 0.03, ry: 0.3 });
  // Trägerstapel, Leitkegel, Kisten
  for (let i = 0; i < 5; i++) b.teil(quader(1.1, 0.07, 0.07), N.stahlHell, -0.2, BODEN + 0.035 + Math.floor(i / 3) * 0.075, 1.0 + (i % 3) * 0.1 + Math.floor(i / 3) * 0.05);
  for (const [kx, kz] of [[0.75, 1.5], [-0.75, 1.55], [1.05, 0.75]] as const) {
    b.teil(kegel(0.07, 0.22, 8), '#ff8a3c', kx, BODEN + 0.11, kz);
    b.teil(zylinder(0.045, 0.055, 0.035, 8), N.keramik, kx, BODEN + 0.11, kz);
    b.teil(kasten(0.17, 0.02, 0.17, 0.005), '#ff8a3c', kx, BODEN + 0.01, kz);
  }
  box(b, 0.55, BODEN, 1.1, 1, N.schiefer, N.gold);
  // Absperrung mit Blinklichtern
  for (const s of [-1, 1]) {
    b.teil(kasten(0.08, 0.62, 0.08, 0.02), N.schiefer, s * 1.0, BODEN + 0.31, 1.74);
    blinker(b, s * 1.0, BODEN + 0.68, 1.74, N.gold, 0.055, s > 0 ? 1.2 : 1.21);
  }
  for (let i = 0; i < 8; i++) {
    if (i % 2) b.teil(quader(0.25, 0.13, 0.04), N.kante, -0.875 + i * 0.25, BODEN + 0.5, 1.74);
    else neon(b, quader(0.25, 0.13, 0.04), N.gold, -0.875 + i * 0.25, BODEN + 0.5, 1.74);
  }
  neonTafel(b, 'IM BAU', 0, BODEN + 0.27, 1.75, 0, 0.9, 0.22, N.gold);
  return { rauch: [], hoehe: 4.4 };
};

const gebaeude: Record<GebaeudeArt, Bauer> = { rathaus, uni, bibliothek, post, marktplatz, corpshaus, bank, boerse, einkaufsladen, kirchturm, codehaus, atelier, hafen, schachhaus, haus, baustelle };

// ---- Deko -----------------------------------------------------------------------------------------------

const deko: Record<DekoArt, DekoBauer> = {
  // Wohnkapsel (2 × 2 Felder): kleines Modulhaus mit Leuchtkante, Rundfenstern und Dachgarten oder Solardach
  haeuschen: (b, x, z, ry) => {
    const rnd = ortZufall(x, z);
    const akzent = NEON[Math.floor(rnd() * NEON.length) % NEON.length]!;
    const fassade = [N.keramik, N.schiefer, N.stahlHell, N.keramik][Math.floor(rnd() * 4) % 4]!;
    const art = Math.floor(rnd() * 3) % 3;
    b.mit(x, 0.03, z, ry, () => {
      b.teil(kasten(2.1, 0.08, 1.8, 0.02), N.gehsteig, 0, 0.04, 0);
      if (art === 0) {
        // Kapsel auf Stelzen mit Solardach
        b.teil(kasten(1.75, 0.95, 1.3, 0.3), fassade, 0, 0.6, -0.15);
        neon(b, quader(1.4, 0.03, 0.02), akzent, 0, 0.3, 0.504);
        for (const fx of [-0.5, 0.52]) fenster(b, fx, 0.72, 0.5, 0, { w: 0.3, rund: true, rahmen: N.kante });
        for (const s of [-1, 1]) fenster(b, s * 0.875, 0.68, -0.15, (s * PI) / 2, { w: 0.34, rund: true, rahmen: N.kante });
        b.teil(kasten(1.5, 0.06, 1.1, 0.02), N.dach, 0, 1.13, -0.15, { rz: 0.1 });
        tuerN(b, 0, 0.5, 0, { w: 0.4, h: 0.68, farbe: akzent, y0: 0.08 });
      } else if (art === 1) {
        // Würfelhaus mit Dachgarten
        block(b, 1.6, 1.15, 1.25, { z: -0.15, y0: 0.08, farbe: fassade, kante: akzent });
        fband(b, 0.42, 0.7, 0.475, 0, 0.55, 0.4);
        for (const s of [-1, 1]) fband(b, s * 0.8, 0.72, -0.15, (s * PI) / 2, 0.8, 0.32);
        b.teil(kasten(1.7, 0.07, 1.35, 0.02), N.dach, 0, 1.26, -0.15);
        garten(b, 0.2, 1.29, -0.15, 0.9, 0.8, rnd);
        tuerN(b, -0.42, 0.475, 0, { w: 0.4, h: 0.74, farbe: akzent, y0: 0.08 });
      } else {
        // zwei gestapelte Module, das obere versetzt, mit Terrasse
        block(b, 1.7, 0.78, 1.25, { z: -0.15, y0: 0.08, farbe: fassade, kante: akzent });
        block(b, 1.1, 0.7, 1.05, { x: 0.3, z: -0.2, y0: 0.86, farbe: fassade === N.keramik ? N.schiefer : N.keramik, kante: akzent });
        fband(b, 0.45, 0.5, 0.475, 0, 0.6, 0.3);
        fband(b, 0.3, 1.24, 0.325, 0, 0.7, 0.3);
        b.teil(kasten(1.2, 0.06, 1.15, 0.02), N.dach, 0.3, 1.6, -0.2);
        b.teil(ikosaeder(0.12, 0), N.laub, -0.6, 0.97, 0.1, { flach: true });
        neon(b, quader(0.56, 0.02, 0.02), akzent, -0.55, 1.02, 0.46);
        tuerN(b, -0.45, 0.475, 0, { w: 0.4, h: 0.62, farbe: akzent, y0: 0.08 });
      }
      antenne(b, -0.6, art === 2 ? 0.86 : 1.2, -0.5, 0.45, akzent);
      b.teil(kasten(0.3, 0.2, 0.18, 0.02), N.schiefer, 0.7, 0.18, -0.9);
    });
  },
  // Stadtbaum im Leuchtkübel
  baum: (b, x, z, _ry, rnd) => {
    const laub = laubFarben();
    b.mit(x, 0, z, rnd() * 6, () => {
      b.teil(zylinder(0.3, 0.26, 0.2, 8), N.schiefer, 0, 0.1, 0);
      neon(b, torus(0.3, 0.016), N.cyan, 0, 0.19, 0, { rx: PI / 2 });
      b.teil(zylinder(0.07, 0.11, 0.9, 7), '#4f4458', 0, 0.6, 0);
      b.teil(ikosaeder(0.55, 1), laub[Math.floor(rnd() * laub.length) % laub.length]!, 0, 1.4, 0, { flach: true });
      b.teil(ikosaeder(0.38, 1), laub[Math.floor(rnd() * laub.length) % laub.length]!, 0.3, 1.15, 0.15, { flach: true });
      b.teil(ikosaeder(0.34, 1), laub[Math.floor(rnd() * laub.length) % laub.length]!, -0.28, 1.2, -0.12, { flach: true });
      for (let i = 0; i < 4; i++) neon(b, kugel(0.03, 5, 4), NEON[i % 3]!, Math.sin(i * 1.7) * 0.42, 1.15 + (i % 3) * 0.22, Math.cos(i * 1.7) * 0.42);
    }, 0.9 + rnd() * 0.3);
  },
  // Schlanke Zypresse mit Lichterspirale
  tanne: (b, x, z, _ry, rnd) => {
    const nf = nadelFarben();
    b.mit(x, 0, z, rnd() * 6, () => {
      b.teil(zylinder(0.06, 0.09, 0.35, 6), '#4f4458', 0, 0.17, 0);
      for (let i = 0; i < 4; i++) b.teil(kegel(0.42 - i * 0.09, 0.62, 7), (i >= 2 ? nf.oben : nf.unten)[i % 3]!, 0, 0.6 + i * 0.38, 0, { flach: true });
      for (let i = 0; i < 7; i++) neon(b, kugel(0.028, 5, 4), i % 2 ? N.gold : N.magenta, Math.sin(i * 1.3) * (0.34 - i * 0.04), 0.5 + i * 0.2, Math.cos(i * 1.3) * (0.34 - i * 0.04));
      neon(b, ikosaeder(0.06, 0), N.gold, 0, 2.1, 0, { flach: true });
    }, 0.9 + rnd() * 0.3);
  },
  busch: (b, x, z, _ry, rnd) => {
    const laub = laubFarben();
    for (let i = 0; i < 3; i++) {
      const px = x + (rnd() - 0.5) * 0.4;
      const pz = z + (rnd() - 0.5) * 0.4;
      b.teil(ikosaeder(0.22 + rnd() * 0.08, 1), laub[i % laub.length]!, px, 0.18, pz, { flach: true });
      neon(b, kugel(0.03, 5, 4), NEON[i]!, px + 0.1, 0.36, pz + 0.05);
    }
  },
  // Hydrokultur-Beet mit Leuchtblüten
  blumen: (b, x, z, ry, rnd) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(1.0, 0.16, 1.0, 0.04), N.schiefer, 0, 0.08, 0);
      b.teil(quader(0.88, 0.02, 0.88), N.laubDunkel, 0, 0.165, 0, { keinSchatten: true });
      ring(b, 1.0, 1.0, 0.1, N.magenta, 0, 0, 0.025);
      for (let i = 0; i < 9; i++) {
        const px = -0.3 + (i % 3) * 0.3;
        const pz = -0.3 + Math.floor(i / 3) * 0.3;
        b.teil(ikosaeder(0.09, 0), i % 2 ? N.laub : N.laubHell, px, 0.22, pz, { flach: true });
        if (rnd() < 0.75) {
          b.teil(zylinder(0.008, 0.008, 0.14, 4), N.laub, px + 0.03, 0.32, pz);
          neon(b, kugel(0.04, 6, 4), NEON[Math.floor(rnd() * 4) % 4]!, px + 0.03, 0.4, pz);
        }
      }
    }),
  // Neon-Laterne: gebogener Mast mit Leuchtring
  laterne: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(zylinder(0.07, 0.09, 0.1, 8), N.kante, 0, 0.05, 0);
      chr(b, zylinder(0.022, 0.034, 1.35, 6), 0, 0.72, 0);
      chr(b, quader(0.3, 0.025, 0.025), 0.13, 1.4, 0);
      neon(b, torus(0.085, 0.02), N.cyan, 0.27, 1.34, 0, { rx: PI / 2 });
      neon(b, kugel(0.04, 6, 5), N.cyan, 0.27, 1.34, 0);
      neon(b, quader(0.03, 0.3, 0.03), N.magenta, 0, 0.5, 0.03);
      b.licht(0.27, 1.3, 0, 2.2);
    }),
  bank: (b, x, z, ry) => sitzbank(b, x, 0, z, ry, N.cyan, 0.95),
  // Holo-Brunnen: Becken mit Leuchtwasser und pulsierender Fontäne
  brunnen: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(zylinder(0.42, 0.47, 0.28, 12), N.schiefer, 0, 0.14, 0);
      b.teil(zylinder(0.45, 0.45, 0.04, 12), N.keramik, 0, 0.28, 0);
      neon(b, zylinder(0.36, 0.36, 0.03, 12), '#35b4e8', 0, 0.29, 0);
      neon(b, torus(0.44, 0.014), N.cyan, 0, 0.18, 0, { rx: PI / 2 });
      chr(b, zylinder(0.06, 0.1, 0.36, 8), 0, 0.46, 0);
      pulsierend(b, 0, 0.62, 0, (u) => {
        holo(u, zylinder(0.025, 0.06, 0.42, 6), N.cyan, 0, 0.21, 0);
        holo(u, kugel(0.06, 6, 5), N.cyan, 0, 0.44, 0);
      }, { von: 0.7, bis: 1.25, tempo: 2.8, nurY: true });
      b.licht(0, 0.5, 0, 1.6);
    }),
  // Kristallgruppe (Kunst im öffentlichen Raum)
  felsen: (b, x, z, _ry, rnd) =>
    b.mit(x, 0, z, rnd() * 6, () => {
      b.teil(ikosaeder(0.3, 0), N.schiefer, 0, 0.14, 0, { flach: true, sy: 0.65 });
      b.teil(ikosaeder(0.2, 0), N.stahlHell, 0.28, 0.1, 0.14, { flach: true, sy: 0.8 });
      neon(b, kegel(0.09, 0.5, 5), N.violett, -0.05, 0.42, 0.02, { flach: true, rz: 0.15 });
      neon(b, kegel(0.06, 0.32, 5), N.cyan, 0.16, 0.3, -0.08, { flach: true, rz: -0.3 });
      neon(b, kegel(0.05, 0.24, 5), N.violett, -0.2, 0.22, 0.14, { flach: true, rz: 0.5 });
    }, 1 + rnd() * 0.4),
  // Hecke im Metalltrog mit Lichtleiste
  hecke: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      const laub = laubFarben();
      b.teil(kasten(FELD * 0.98, 0.16, 0.42, 0.03), N.schiefer, 0, 0.08, 0);
      for (const s of [-1, 1]) neon(b, quader(FELD * 0.9, 0.02, 0.012), N.gruen, 0, 0.1, s * 0.212);
      b.teil(kasten(FELD * 0.94, 0.4, 0.36, 0.12), laub[0]!, 0, 0.34, 0);
      b.teil(kasten(FELD * 0.66, 0.12, 0.28, 0.05), laub[1 % laub.length]!, 0, 0.58, 0);
    }),
  // Trafo-Häuschen mit Lüftung und Kontrolllichtern
  schuppen: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(0.95, 0.72, 0.8, 0.04), N.stahlHell, 0, 0.36, 0);
      b.teil(kasten(1.02, 0.07, 0.88, 0.02), N.dach, 0, 0.74, 0);
      b.teil(kasten(0.36, 0.52, 0.03, 0.01), N.stahl, -0.2, 0.3, 0.405);
      for (let i = 0; i < 4; i++) b.teil(quader(0.3, 0.02, 0.012), N.kante, 0.24, 0.4 + i * 0.06, 0.406);
      for (let i = 0; i < 3; i++) neon(b, quader(0.04, 0.04, 0.012), [N.gruen, N.gruen, N.gold][i]!, 0.14 + i * 0.09, 0.22, 0.406);
      striche(b, GLYPHEN[7]!, -0.2, 0.36, 0.425, 0.2, N.gold, 0.14);
      chr(b, zylinder(0.05, 0.06, 0.2, 6), 0.3, 0.86, -0.2);
    }),
  // Lichtschranke: Pfosten mit zwei Leuchtstrahlen
  zaun: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      for (const s of [-1, 1]) {
        b.teil(kasten(0.07, 0.56, 0.07, 0.02), N.schiefer, s * (FELD / 2 - 0.04), 0.28, 0);
        chr(b, kugel(0.04, 6, 5), s * (FELD / 2 - 0.04), 0.58, 0);
      }
      holo(b, quader(FELD - 0.14, 0.03, 0.03), N.cyan, 0, 0.42, 0);
      holo(b, quader(FELD - 0.14, 0.03, 0.03), N.cyan, 0, 0.2, 0);
    }),
  // Niedrige Betonmauer mit Lichtleiste
  mauer: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(FELD, 0.62, 0.3, 0.04), N.stahlHell, 0, 0.31, 0);
      b.teil(kasten(FELD + 0.02, 0.07, 0.36, 0.02), N.schiefer, 0, 0.64, 0);
      for (const s of [-1, 1]) neon(b, quader(FELD - 0.1, 0.03, 0.012), N.magenta, 0, 0.5, s * 0.152);
      for (let i = -1; i <= 1; i++) b.teil(quader(0.02, 0.4, 0.31), N.stahl, i * 0.4, 0.26, 0, { keinSchatten: true });
    }),
  // Paket-Terminal mit Bildschirm
  briefkasten: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(0.36, 0.95, 0.26, 0.05), N.keramik, 0, 0.475, 0);
      b.teil(kasten(0.4, 0.06, 0.3, 0.02), N.goldMetall, 0, 0.96, 0);
      b.teil(quader(0.26, 0.2, 0.012), N.kante, 0, 0.7, 0.131);
      striche(b, SYMBOL.umschlag, 0, 0.7, 0.14, 0.18, N.gold, 0.1);
      b.teil(quader(0.24, 0.03, 0.012), N.kante, 0, 0.5, 0.131);
      for (let i = 0; i < 2; i++) b.teil(kasten(0.26, 0.14, 0.012, 0.004), N.schiefer, 0, 0.14 + i * 0.17, 0.131);
      neon(b, quader(0.3, 0.02, 0.012), N.gold, 0, 0.9, 0.131);
    }),
  kuebel: (b, x, z) => kuebelN(b, x, 0, z, 1, N.magenta),
  // Stapel Energiezellen
  holzstapel: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      for (let r = 0; r < 3; r++)
        for (let i = 0; i < 4 - r; i++) {
          const px = -0.27 + i * 0.18 + r * 0.09;
          b.teil(zylinder(0.085, 0.085, 0.74, 8), r % 2 ? N.schiefer : N.stahlHell, px, 0.09 + r * 0.16, 0, { rx: PI / 2 });
          neon(b, zylinder(0.06, 0.06, 0.02, 8), (i + r) % 3 ? N.cyan : N.gruen, px, 0.09 + r * 0.16, 0.375, { rx: PI / 2 });
        }
      box(b, 0.48, 0, 0.28, 0.85, N.schiefer, N.gold, 0.2);
    }),
  // Wegweiser mit Leuchttafeln
  wegweiser: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(zylinder(0.07, 0.09, 0.08, 8), N.kante, 0, 0.04, 0);
      chr(b, zylinder(0.025, 0.035, 1.35, 6), 0, 0.7, 0);
      neonTafel(b, 'RATHAUS →', 0.22, 1.16, 0, 0, 0.66, 0.17, N.cyan);
      neonTafel(b, '← MARKT', -0.22, 0.9, 0, 0, 0.66, 0.17, N.magenta);
      neon(b, kugel(0.04, 6, 5), N.gold, 0, 1.4, 0);
    }),
  // Drohnen-Nest: Ladeplatte mit kreisender Drohne
  bienenstock: (b, x, z) => {
    b.teil(zylinder(0.26, 0.3, 0.3, 8), N.schiefer, x, 0.15, z);
    b.teil(zylinder(0.3, 0.3, 0.04, 8), N.keramik, x, 0.32, z);
    neon(b, torus(0.22, 0.014), N.gold, x, 0.345, z, { rx: PI / 2 });
    for (let i = 0; i < 3; i++) neon(b, quader(0.03, 0.05, 0.012), N.gruen, x - 0.08 + i * 0.08, 0.16, z + 0.285);
    b.mit(x + 0.08, 0.37, z - 0.05, 0.6, () => drohne(b, N.gold, 0.8));
    kreisend(b, x, 0.85, z, 0.36, (u) => drohne(u, N.gold, 0.8), { tempo: 1.4, hub: 0.07 });
  },
  // Zierteich mit Leuchtrand und einem kreisenden Leuchtfisch
  teich: (b, x, z) => {
    b.teil(zylinder(0.56, 0.6, 0.07, 14), N.schiefer, x, 0.035, z);
    b.teil(zylinder(0.48, 0.48, 0.02, 14), N.wasser, x, 0.072, z, { glanz: true });
    neon(b, torus(0.5, 0.014), N.cyan, x, 0.075, z, { rx: PI / 2 });
    b.teil(scheibe(0.1, 8), N.laubHell, x + 0.18, 0.086, z - 0.12, { keinSchatten: true });
    b.teil(scheibe(0.07, 8), N.laub, x - 0.22, 0.086, z + 0.1, { keinSchatten: true });
    neon(b, kugel(0.03, 5, 4), N.magenta, x + 0.18, 0.11, z - 0.12);
    kreisend(b, x, 0.092, z, 0.28, (u) => {
      neon(u, kugel(0.045, 6, 4), N.gold, 0, 0, 0, { sx: 1.8, sy: 0.4 });
      neon(u, kegel(0.04, 0.07, 4), N.gold, -0.1, 0, 0, { rz: -PI / 2, sy: 1, sz: 1 });
    }, { tempo: 0.9, hub: 0.004 });
  },
  // Leuchtpilze
  pilze: (b, x, z, _ry, rnd) => {
    for (let i = 0; i < 5; i++) {
      const px = x + (rnd() - 0.5) * 0.6;
      const pz = z + (rnd() - 0.5) * 0.6;
      const s = 0.7 + rnd() * 0.7;
      b.teil(zylinder(0.03 * s, 0.04 * s, 0.16 * s, 6), N.keramik, px, 0.08 * s, pz);
      neon(b, halbkugel(0.09 * s, 10), i % 2 ? N.cyan : N.violett, px, 0.15 * s, pz);
    }
  },
  // Kabeltrommel mit Glasfaser
  heuballen: (b, x, z, _ry, rnd) =>
    b.mit(x, 0, z, rnd() * 3, () => {
      for (const s of [-1, 1]) b.teil(zylinder(0.42, 0.42, 0.06, 14), N.schiefer, 0, 0.42, s * 0.25, { rx: PI / 2 });
      b.teil(zylinder(0.28, 0.28, 0.46, 12), N.stahl, 0, 0.42, 0, { rx: PI / 2 });
      for (let i = 0; i < 4; i++) neon(b, torus(0.29, 0.02), i % 2 ? N.cyan : N.magenta, 0, 0.42, -0.17 + i * 0.11);
      chr(b, zylinder(0.07, 0.07, 0.6, 8), 0, 0.42, 0, { rx: PI / 2 });
      neon(b, zylinder(0.018, 0.018, 0.5, 5), N.cyan, 0.45, 0.03, 0.1, { rz: PI / 2 - 0.1 });
      for (const s of [-1, 1]) b.teil(kasten(0.2, 0.08, 0.1, 0.02), N.kante, s * 0.3, 0.04, 0);
    }),
};

// ---- Figuren --------------------------------------------------------------------------------------------

const ANZUG = '#1e2440';
const SCHALE = '#cfd6ee';
const GELENK = '#6a7396';

/** Bürgermeister = Konzernchef: Maßanzug mit Schulterpolstern, Silberhaar, Leuchtbrille, Hologramm-Krawatte, Holo-Tablet */
const chef = (): Kostuem => ({
  hemd: ANZUG,
  hose: '#171b30',
  schuhe: '#0d0f1c',
  ohneGegenstand: true,
  extras: ({ koerper, arme, beine, kopf }, teil) => {
    // Silberhaar, nach hinten gekämmt, mit Scheitel
    teil(kopf, halbkugel(0.18, 14), '#dfe4f5', 0, 0.035, -0.012);
    teil(kopf, kasten(0.3, 0.12, 0.1, 0.04), '#dfe4f5', 0, 0.02, -0.13);
    teil(kopf, kasten(0.12, 0.05, 0.1, 0.02), '#dfe4f5', 0.06, 0.15, 0.1, { rz: -0.2 });
    for (const s of [-1, 1]) teil(kopf, kasten(0.03, 0.1, 0.08, 0.01), '#dfe4f5', s * 0.165, 0.02, 0.02);
    // Augenbrauen, Leuchtbrille, Ohrstöpsel
    for (const s of [-1, 1]) {
      teil(kopf, quader(0.06, 0.014, 0.01), '#aab2cc', s * 0.06, 0.075, 0.158);
      teil(kopf, kasten(0.085, 0.06, 0.012, 0.01), N.cyan, s * 0.062, 0.03, 0.172, { leuchten: N.cyan, transparent: 0.55 });
      teil(kopf, quader(0.1, 0.012, 0.012), '#0d0f1c', s * 0.062, 0.063, 0.172);
    }
    teil(kopf, quader(0.04, 0.012, 0.012), '#0d0f1c', 0, 0.045, 0.176);
    teil(kopf, kugel(0.018, 5, 4), N.cyan, 0.172, -0.01, 0.02, { leuchten: N.cyan });
    // Schulterpolster, Revers, weißes Hemd
    for (const s of [-1, 1]) {
      teil(koerper, kasten(0.15, 0.06, 0.22, 0.025), '#2b3154', s * 0.2, 0.735, 0);
      teil(koerper, kasten(0.05, 0.24, 0.012, 0.005), '#2b3154', s * 0.075, 0.6, 0.116, { rz: s * 0.3 });
    }
    teil(koerper, kasten(0.1, 0.2, 0.012, 0.004), '#eef3ff', 0, 0.63, 0.112);
    // Hologramm-Krawatte: schwebt leuchtend vor der Brust
    teil(koerper, kasten(0.05, 0.045, 0.02, 0.008), N.magenta, 0, 0.705, 0.13, { leuchten: N.magenta });
    teil(koerper, kasten(0.07, 0.22, 0.012, 0.008), N.magenta, 0, 0.58, 0.14, { leuchten: N.magenta, transparent: 0.7 });
    teil(koerper, kegel(0.05, 0.07, 4), N.magenta, 0, 0.44, 0.14, { leuchten: N.magenta, transparent: 0.7, rx: PI });
    for (let i = 0; i < 3; i++) teil(koerper, quader(0.075, 0.012, 0.014), N.cyan, 0, 0.64 - i * 0.065, 0.141, { leuchten: N.cyan, rz: 0.5 });
    // Anstecknadel, Einstecktuch, Gürtel, Mantelschoß
    teil(koerper, kugel(0.018, 6, 5), N.goldMetall, 0.1, 0.67, 0.118, { metall: true });
    teil(koerper, kasten(0.05, 0.03, 0.012, 0.004), N.cyan, -0.1, 0.63, 0.116, { leuchten: N.cyan });
    teil(koerper, quader(0.33, 0.035, 0.225), '#0d0f1c', 0, 0.39, 0);
    teil(koerper, kasten(0.06, 0.045, 0.02, 0.008), N.goldMetall, 0, 0.39, 0.115, { metall: true });
    teil(koerper, kasten(0.31, 0.26, 0.04, 0.02), ANZUG, 0, 0.29, -0.105, { rx: 0.12 });
    // Manschetten, Armbanduhr, Holo-Tablet in der rechten Hand
    for (const arm of arme) teil(arm, quader(0.095, 0.03, 0.105), '#eef3ff', 0, -0.27, 0);
    teil(arme[0]!, quader(0.1, 0.025, 0.11), N.goldMetall, 0, -0.24, 0, { metall: true });
    teil(arme[1]!, kasten(0.18, 0.012, 0.13, 0.004), N.cyan, 0.02, -0.34, 0.1, { leuchten: N.cyan, transparent: 0.55 });
    teil(arme[1]!, quader(0.1, 0.014, 0.02), '#eef3ff', 0.02, -0.333, 0.12, { leuchten: '#eef3ff' });
    // Leuchtsohlen
    for (const bein of beine) teil(bein, quader(0.125, 0.015, 0.175), N.cyan, 0, -0.35, 0.02, { leuchten: N.cyan });
  },
});

/** Agent = Roboter: api leuchtet cyan (blauer Rumpf), Abo magenta (purpurner Rumpf); Helfer mit Rucksack-Akku und langer Antenne */
const roboter = (o: { motor: string; helfer: boolean; gebaeude: string }): Kostuem => {
  const api = o.motor === 'api';
  const licht = api ? N.cyan : N.magenta;
  const rumpf = api ? '#2a6f9c' : '#96307c';
  const art = textZahl(o.gebaeude) % 4;
  return {
    hemd: rumpf,
    hose: GELENK,
    schuhe: '#2b3154',
    haut: SCHALE,
    kopf: false,
    extras: ({ koerper, arme, beine, kopf }, teil) => {
      // Kopf: runde Schale, dunkles Visier, Leuchtaugen, Lächeln
      teil(kopf, kasten(0.32, 0.27, 0.27, 0.09), SCHALE, 0, 0, 0);
      teil(kopf, kasten(0.25, 0.13, 0.03, 0.014), '#11142a', 0, 0.015, 0.128);
      for (const s of [-1, 1]) {
        teil(kopf, kugel(0.03, 8, 6), licht, s * 0.062, 0.025, 0.14, { leuchten: licht });
        teil(kopf, zylinder(0.04, 0.04, 0.035, 8), GELENK, s * 0.168, 0, 0, { rz: PI / 2 });
        teil(kopf, kugel(0.016, 5, 4), licht, s * 0.19, 0, 0, { leuchten: licht });
      }
      teil(kopf, quader(0.07, 0.012, 0.01), licht, 0, -0.027, 0.145, { leuchten: licht });
      teil(kopf, quader(0.2, 0.02, 0.275), rumpf, 0, 0.115, 0);
      // je Gebäude ein anderer Kopfschmuck
      if (art === 0) {
        teil(kopf, zylinder(0.01, 0.01, 0.16, 5), GELENK, 0, 0.21, 0);
        teil(kopf, kugel(0.03, 6, 5), licht, 0, 0.3, 0, { leuchten: licht });
      } else if (art === 1) {
        for (const s of [-1, 1]) {
          teil(kopf, zylinder(0.008, 0.008, 0.16, 5), GELENK, s * 0.19, 0.1, 0, { rz: -s * 0.3 });
          teil(kopf, kugel(0.022, 5, 4), licht, s * 0.215, 0.18, 0, { leuchten: licht });
        }
      } else if (art === 2) {
        teil(kopf, kasten(0.04, 0.1, 0.22, 0.015), rumpf, 0, 0.17, -0.01);
        teil(kopf, quader(0.045, 0.02, 0.16), licht, 0, 0.215, -0.01, { leuchten: licht });
      } else {
        teil(kopf, torus(0.11, 0.014), licht, 0, 0.2, 0, { leuchten: licht, rx: PI / 2 });
        teil(kopf, zylinder(0.012, 0.012, 0.08, 5), GELENK, 0, 0.16, 0);
      }
      // Hals, Brustkern, Bauchplatte, Gürtel
      teil(koerper, zylinder(0.05, 0.065, 0.07, 8), GELENK, 0, 0.755, 0);
      teil(koerper, kasten(0.24, 0.2, 0.03, 0.02), SCHALE, 0, 0.6, 0.105);
      teil(koerper, zylinder(0.05, 0.05, 0.02, 10), licht, 0, 0.61, 0.125, { rx: PI / 2, leuchten: licht });
      teil(koerper, torus(0.062, 0.01), GELENK, 0, 0.61, 0.126);
      for (const s of [-1, 1]) teil(koerper, quader(0.035, 0.012, 0.01), licht, s * 0.09, 0.53, 0.122, { leuchten: licht });
      teil(koerper, quader(0.33, 0.045, 0.225), '#2b3154', 0, 0.39, 0);
      teil(koerper, kasten(0.07, 0.035, 0.02, 0.006), licht, 0, 0.39, 0.115, { leuchten: licht });
      teil(koerper, kasten(0.22, 0.24, 0.03, 0.02), SCHALE, 0, 0.57, -0.108);
      // Schultergelenke, Armreifen, Kniescheiben, Leuchtsohlen
      for (const arm of arme) {
        teil(arm, kugel(0.068, 8, 6), SCHALE, 0, 0, 0);
        teil(arm, quader(0.096, 0.022, 0.106), licht, 0, -0.2, 0, { leuchten: licht });
        teil(arm, quader(0.096, 0.03, 0.106), GELENK, 0, -0.1, 0);
      }
      for (const bein of beine) {
        teil(bein, kasten(0.1, 0.07, 0.03, 0.012), SCHALE, 0, -0.14, 0.062);
        teil(bein, quader(0.116, 0.02, 0.126), GELENK, 0, -0.05, 0);
        teil(bein, quader(0.125, 0.015, 0.175), licht, 0, -0.35, 0.02, { leuchten: licht });
      }
      if (o.helfer) {
        // Rucksack-Akku mit goldenen Ladebalken, lange Antenne, goldene Schulterstücke
        teil(koerper, kasten(0.25, 0.32, 0.13, 0.03), '#2b3154', 0, 0.56, -0.18);
        for (let i = 0; i < 3; i++) teil(koerper, quader(0.16, 0.04, 0.012), N.gold, 0, 0.47 + i * 0.075, -0.248, { leuchten: N.gold });
        for (const s of [-1, 1]) teil(koerper, quader(0.03, 0.2, 0.03), GELENK, s * 0.1, 0.62, 0.1);
        teil(koerper, zylinder(0.01, 0.01, 0.55, 5), SCHALE, 0.09, 0.98, -0.18);
        teil(koerper, kugel(0.038, 6, 5), N.gold, 0.09, 1.27, -0.18, { leuchten: N.gold });
        for (const arm of arme) teil(arm, kasten(0.12, 0.04, 0.13, 0.015), N.goldMetall, 0, 0.065, 0, { metall: true });
      }
    },
  };
};

const JACKEN = ['#2f6fb0', '#b0306f', '#3a8f6a', '#6a4fb8', '#c06a2a', '#2f3a66'];
const HAARE = ['#1d1d2a', '#5a3a24', '#c9a070', '#e8ecff', '#7a3fd0', '#ff4fc3'];
const HAUT = ['#f5c9a0', '#e2a877', '#b9825a', '#8a5a3c', '#f8d8b8'];
/** Bewohner: Passanten mit Leuchtjacken, Lieferroboter, Kind mit Schwebebrett, Punk, Geschäftsfrau, Techniker, älterer Herr, Kind mit Ballon */
const bewohner = (i: number, rnd: () => number): Kostuem => {
  const typ = i % 9;
  const jacke = JACKEN[Math.floor(rnd() * JACKEN.length) % JACKEN.length]!;
  const haar = HAARE[Math.floor(rnd() * HAARE.length) % HAARE.length]!;
  const haut = HAUT[Math.floor(rnd() * HAUT.length) % HAUT.length]!;
  const licht = NEON[Math.floor(rnd() * 4) % 4]!;
  /** Leuchtjacke: Kragen, Reißverschluss, Streifen an Ärmeln und Saum */
  const leuchtjacke = (t: Parameters<NonNullable<Kostuem['extras']>>[0], teil: Parameters<NonNullable<Kostuem['extras']>>[1]) => {
    teil(t.koerper, kasten(0.34, 0.07, 0.24, 0.03), jacke, 0, 0.73, 0);
    teil(t.koerper, quader(0.02, 0.3, 0.012), licht, 0, 0.56, 0.114, { leuchten: licht });
    teil(t.koerper, quader(0.325, 0.025, 0.226), licht, 0, 0.4, 0, { leuchten: licht });
    for (const arm of t.arme) teil(arm, quader(0.095, 0.025, 0.105), licht, 0, -0.08, 0, { leuchten: licht });
    for (const s of [-1, 1]) teil(t.koerper, kasten(0.07, 0.05, 0.012, 0.004), '#11142a', s * 0.09, 0.5, 0.114);
  };
  const sohlen = (t: Parameters<NonNullable<Kostuem['extras']>>[0], teil: Parameters<NonNullable<Kostuem['extras']>>[1], f = licht) => {
    for (const bein of t.beine) teil(bein, quader(0.125, 0.015, 0.175), f, 0, -0.35, 0.02, { leuchten: f });
  };
  switch (typ) {
    case 0: // Passant mit Leuchtjacke, Kopfhörern und Umhängetasche
      return {
        hemd: jacke, hose: '#23284a', schuhe: '#eef3ff', haut,
        extras: (t, teil) => {
          leuchtjacke(t, teil);
          sohlen(t, teil);
          teil(t.kopf, halbkugel(0.18, 12), haar, 0, 0.03, -0.01);
          teil(t.kopf, kasten(0.2, 0.05, 0.08, 0.02), haar, 0, 0.12, 0.12);
          teil(t.kopf, torus(0.18, 0.016), '#11142a', 0, 0.02, 0, { ry: PI / 2 });
          for (const s of [-1, 1]) teil(t.kopf, zylinder(0.05, 0.05, 0.04, 8), licht, s * 0.18, 0, 0, { rz: PI / 2, leuchten: licht });
          teil(t.koerper, kasten(0.08, 0.16, 0.2, 0.02), '#11142a', -0.2, 0.42, 0);
          teil(t.koerper, quader(0.03, 0.42, 0.012), '#11142a', 0, 0.58, 0.116, { rz: 0.75 });
        },
      };
    case 1: // Passantin mit langem Haar, Leuchtvisier und kurzer Jacke
      return {
        hemd: '#e8ecff', hose: jacke, schuhe: '#23284a', haut,
        extras: (t, teil) => {
          sohlen(t, teil);
          teil(t.kopf, halbkugel(0.185, 12), haar, 0, 0.02, -0.01);
          teil(t.kopf, kasten(0.3, 0.34, 0.1, 0.04), haar, 0, -0.1, -0.12);
          for (const s of [-1, 1]) teil(t.kopf, kasten(0.05, 0.22, 0.1, 0.02), haar, s * 0.165, -0.06, -0.02);
          teil(t.kopf, kasten(0.3, 0.05, 0.03, 0.012), licht, 0, 0.035, 0.16, { leuchten: licht, transparent: 0.6 });
          teil(t.koerper, kasten(0.335, 0.16, 0.23, 0.04), jacke, 0, 0.67, 0);
          teil(t.koerper, quader(0.33, 0.02, 0.232), licht, 0, 0.59, 0, { leuchten: licht });
          for (const arm of t.arme) teil(arm, kasten(0.1, 0.2, 0.11, 0.03), jacke, 0, -0.08, 0);
          teil(t.koerper, kasten(0.34, 0.14, 0.24, 0.05), jacke, 0, 0.36, 0);
          teil(t.arme[0]!, kasten(0.05, 0.14, 0.16, 0.02), licht, -0.06, -0.38, 0, { leuchten: licht });
        },
      };
    case 2: // Lieferroboter: klein, Bildschirmgesicht, große Leuchtbox auf dem Rücken, Wimpel
      return {
        hemd: '#e0a93a', hose: GELENK, schuhe: '#2b3154', haut: SCHALE, kopf: false, groesse: 0.74,
        extras: (t, teil) => {
          teil(t.kopf, kasten(0.34, 0.26, 0.26, 0.06), SCHALE, 0, 0, 0);
          teil(t.kopf, kasten(0.27, 0.17, 0.03, 0.012), '#11142a', 0, 0, 0.122);
          for (const s of [-1, 1]) teil(t.kopf, quader(0.04, 0.05, 0.01), N.gruen, s * 0.06, 0.02, 0.14, { leuchten: N.gruen });
          teil(t.kopf, quader(0.1, 0.014, 0.01), N.gruen, 0, -0.04, 0.14, { leuchten: N.gruen });
          teil(t.kopf, kasten(0.36, 0.05, 0.2, 0.02), '#e0a93a', 0, 0.13, 0.03);
          teil(t.koerper, kasten(0.36, 0.42, 0.26, 0.03), '#eef3ff', 0, 0.62, -0.24);
          teil(t.koerper, quader(0.37, 0.05, 0.27), N.gold, 0, 0.72, -0.24, { leuchten: N.gold });
          teil(t.koerper, quader(0.2, 0.2, 0.012), '#e0a93a', 0, 0.56, -0.372);
          teil(t.koerper, zylinder(0.008, 0.008, 0.5, 4), GELENK, 0.15, 1.08, -0.3);
          teil(t.koerper, kasten(0.14, 0.08, 0.012, 0.004), N.magenta, 0.08, 1.28, -0.3, { leuchten: N.magenta });
          teil(t.koerper, zylinder(0.045, 0.045, 0.02, 8), N.gold, 0, 0.6, 0.113, { rx: PI / 2, leuchten: N.gold });
          sohlen(t, teil, N.gold);
        },
      };
    case 3: // Kind mit Schwebebrett: Kapuzenpulli, Kappe verkehrt herum, Brett mit Unterlicht
      return {
        hemd: '#ffc857', hose: '#2f3a66', schuhe: '#eef3ff', haut, groesse: 0.68,
        extras: (t, teil) => {
          teil(t.kopf, halbkugel(0.185, 12), jacke, 0, 0.04, 0);
          teil(t.kopf, kasten(0.2, 0.03, 0.14, 0.01), jacke, 0, 0.06, -0.2);
          teil(t.kopf, kasten(0.16, 0.06, 0.05, 0.02), haar, 0, 0.07, 0.15);
          teil(t.koerper, kasten(0.26, 0.14, 0.1, 0.04), '#e0a93a', 0, 0.74, -0.1);
          teil(t.koerper, kasten(0.2, 0.1, 0.012, 0.01), '#e0a93a', 0, 0.48, 0.113);
          teil(t.koerper, quader(0.12, 0.12, 0.012), licht, 0, 0.62, 0.113, { leuchten: licht, rz: PI / 4 });
          teil(t.koerper, kasten(0.26, 0.035, 0.66, 0.015), '#eef3ff', 0, -0.02, 0.02);
          teil(t.koerper, quader(0.2, 0.02, 0.56), licht, 0, -0.045, 0.02, { leuchten: licht });
          for (const s of [-1, 1]) teil(t.koerper, kasten(0.27, 0.04, 0.06, 0.015), jacke, 0, -0.018, 0.02 + s * 0.31);
        },
      };
    case 4: // Punk mit Leucht-Irokese, Nietenjacke und Stiefeln
      return {
        hemd: '#1d2138', hose: '#3a2f55', schuhe: '#11142a', haut,
        extras: (t, teil) => {
          for (let k = 0; k < 5; k++) teil(t.kopf, kasten(0.04, 0.12 + (k === 2 ? 0.05 : k % 2 ? 0.03 : 0), 0.07, 0.01), licht, 0, 0.2, 0.13 - k * 0.065, { leuchten: licht });
          teil(t.kopf, halbkugel(0.175, 10), '#2b3154', 0, 0.025, -0.02);
          teil(t.kopf, kugel(0.016, 5, 4), SCHALE, 0.172, -0.04, 0.02, { metall: true });
          for (const s of [-1, 1]) {
            teil(t.koerper, kasten(0.13, 0.05, 0.2, 0.02), '#11142a', s * 0.2, 0.74, 0);
            for (let k = 0; k < 3; k++) teil(t.koerper, kegel(0.014, 0.035, 4), SCHALE, s * 0.2, 0.78, -0.07 + k * 0.07, { metall: true });
          }
          teil(t.koerper, quader(0.02, 0.3, 0.012), SCHALE, 0.03, 0.56, 0.114, { metall: true, rz: 0.2 });
          teil(t.koerper, quader(0.33, 0.04, 0.225), '#11142a', 0, 0.39, 0);
          for (let k = -2; k <= 2; k++) teil(t.koerper, kugel(0.012, 4, 3), SCHALE, k * 0.06, 0.39, 0.115, { metall: true });
          for (const bein of t.beine) teil(bein, kasten(0.125, 0.14, 0.14, 0.03), '#11142a', 0, -0.25, 0);
          sohlen(t, teil);
        },
      };
    case 5: // Geschäftsfrau: Dutt, Kostüm mit Leuchtsaum, Holo-Tablet
      return {
        hemd: '#5a4590', hose: '#2b3154', schuhe: '#11142a', haut, ohneGegenstand: true,
        extras: (t, teil) => {
          teil(t.kopf, halbkugel(0.182, 12), haar, 0, 0.02, -0.01);
          teil(t.kopf, kugel(0.075, 8, 6), haar, 0, 0.19, -0.07);
          teil(t.kopf, quader(0.03, 0.012, 0.012), licht, 0.02, 0.24, -0.07, { leuchten: licht, rz: 0.5 });
          for (const s of [-1, 1]) teil(t.kopf, kugel(0.014, 5, 4), N.goldMetall, s * 0.172, -0.05, 0.01, { metall: true });
          teil(t.koerper, kasten(0.1, 0.16, 0.012, 0.004), '#eef3ff', 0, 0.65, 0.112);
          for (const s of [-1, 1]) teil(t.koerper, kasten(0.05, 0.22, 0.012, 0.005), '#6d58a6', s * 0.07, 0.6, 0.116, { rz: s * 0.28 });
          teil(t.koerper, kasten(0.35, 0.2, 0.25, 0.04), '#5a4590', 0, 0.3, 0);
          teil(t.koerper, quader(0.352, 0.02, 0.252), licht, 0, 0.215, 0, { leuchten: licht });
          teil(t.koerper, kugel(0.016, 5, 4), N.goldMetall, 0.09, 0.69, 0.116, { metall: true });
          teil(t.arme[1]!, kasten(0.16, 0.012, 0.12, 0.004), licht, 0.02, -0.34, 0.09, { leuchten: licht, transparent: 0.6 });
          teil(t.arme[0]!, kasten(0.05, 0.16, 0.2, 0.02), '#11142a', -0.06, -0.38, 0);
        },
      };
    case 6: // Technikerin: oranger Overall, Helm mit Stirnlampe, Werkzeuggürtel, Rucksack
      return {
        hemd: '#e07a2a', hose: '#e07a2a', schuhe: '#2b3154', haut,
        extras: (t, teil) => {
          teil(t.kopf, halbkugel(0.19, 12), '#eef3ff', 0, 0.045, 0);
          teil(t.kopf, kasten(0.22, 0.03, 0.14, 0.01), '#eef3ff', 0, 0.06, 0.15);
          teil(t.kopf, kugel(0.03, 6, 5), N.gold, 0, 0.13, 0.17, { leuchten: N.gold });
          teil(t.kopf, kasten(0.12, 0.08, 0.08, 0.02), haar, 0, -0.02, -0.16);
          for (const s of [-1, 1]) teil(t.koerper, quader(0.04, 0.3, 0.012), '#eef3ff', s * 0.09, 0.58, 0.114, { leuchten: '#eef3ff' });
          teil(t.koerper, quader(0.33, 0.05, 0.225), '#2b3154', 0, 0.39, 0);
          for (const [gx, f] of [[-0.11, SCHALE], [0.0, N.gold], [0.11, SCHALE]] as const) teil(t.koerper, kasten(0.06, 0.1, 0.03, 0.01), f, gx, 0.35, 0.125);
          teil(t.koerper, kasten(0.24, 0.26, 0.1, 0.03), '#2b3154', 0, 0.58, -0.16);
          for (const bein of t.beine) teil(bein, quader(0.116, 0.03, 0.126), '#eef3ff', 0, -0.2, 0, { leuchten: '#eef3ff' });
          teil(t.arme[1]!, quader(0.03, 0.03, 0.24), SCHALE, 0, -0.33, 0.1, { metall: true });
        },
      };
    case 7: // älterer Herr: langer Mantel, Hut, Schal, Stock mit Leuchtspitze, Schnurrbart
      return {
        hemd: '#3a5f4a', hose: '#2b3154', schuhe: '#23284a', haut,
        extras: (t, teil) => {
          teil(t.kopf, zylinder(0.24, 0.24, 0.025, 12), '#2b3154', 0, 0.12, 0);
          teil(t.kopf, zylinder(0.15, 0.16, 0.13, 12), '#2b3154', 0, 0.19, 0);
          teil(t.kopf, zylinder(0.163, 0.163, 0.03, 12), licht, 0, 0.145, 0, { leuchten: licht });
          teil(t.kopf, kasten(0.12, 0.03, 0.03, 0.01), '#e8ecff', 0, -0.03, 0.165);
          for (const s of [-1, 1]) teil(t.kopf, kasten(0.04, 0.08, 0.06, 0.01), '#e8ecff', s * 0.165, -0.01, 0);
          for (const s of [-1, 1]) teil(t.kopf, torus(0.03, 0.006), '#11142a', s * 0.06, 0.03, 0.172);
          teil(t.koerper, kasten(0.36, 0.34, 0.25, 0.04), '#3a5f4a', 0, 0.27, 0);
          teil(t.koerper, kasten(0.3, 0.08, 0.25, 0.03), '#c9442f', 0, 0.74, 0);
          teil(t.koerper, kasten(0.08, 0.22, 0.03, 0.01), '#c9442f', 0.08, 0.6, 0.115);
          for (let k = 0; k < 3; k++) teil(t.koerper, kugel(0.014, 5, 4), N.goldMetall, -0.02, 0.6 - k * 0.1, 0.116, { metall: true });
          teil(t.arme[1]!, zylinder(0.012, 0.012, 0.62, 5), '#5a3a24', 0, -0.52, 0.08);
          teil(t.arme[1]!, kugel(0.03, 6, 5), licht, 0, -0.84, 0.08, { leuchten: licht });
        },
      };
    default: // Kind mit Holo-Ballon: Latzhose, Zöpfe, leuchtender Ballon an der Hand
      return {
        hemd: '#e8ecff', hose: jacke, schuhe: '#ff4fc3', haut, groesse: 0.7,
        extras: (t, teil) => {
          teil(t.kopf, halbkugel(0.182, 12), haar, 0, 0.02, -0.01);
          for (const s of [-1, 1]) {
            teil(t.kopf, kugel(0.06, 6, 5), haar, s * 0.2, 0.0, -0.03);
            teil(t.kopf, kugel(0.02, 5, 4), licht, s * 0.16, 0.06, -0.02, { leuchten: licht });
            teil(t.koerper, quader(0.04, 0.3, 0.012), jacke, s * 0.08, 0.6, 0.114);
          }
          teil(t.koerper, kasten(0.2, 0.14, 0.012, 0.01), jacke, 0, 0.5, 0.114);
          teil(t.koerper, kugel(0.016, 5, 4), N.gold, 0, 0.53, 0.124, { leuchten: N.gold });
          teil(t.arme[0]!, zylinder(0.004, 0.004, 0.75, 4), '#e8ecff', 0, 0.06, 0);
          teil(t.arme[0]!, kugel(0.12, 10, 8), licht, 0, 0.52, 0, { leuchten: licht, transparent: 0.7 });
          sohlen(t, teil);
        },
      };
  }
};

// ---- Fahrzeuge ------------------------------------------------------------------------------------------

/** Schwebendes Fahrzeug: wippt, neigt sich, Lichtfleck auf der Straße; Rotoren drehen sich */
function schweber(bauen: (b: Bausatz) => void, o: { hoehe: number; hub?: number; rotoren?: [number, number, number][]; phase: number; fleck?: string; fleckLang?: number }): Fahrzeug {
  const b = new Bausatz();
  bauen(b);
  const innen = b.fertig();
  innen.scale.setScalar(0.85);
  innen.position.y = o.hoehe;
  const obj = new THREE.Group();
  obj.add(innen);
  const rotoren = (o.rotoren ?? []).map((p) => {
    const r = beweglich((u) => {
      chr(u, quader(0.24, 0.008, 0.03), 0, 0, 0);
      chr(u, quader(0.03, 0.008, 0.24), 0, 0, 0);
    }, p);
    innen.add(r);
    return r;
  });
  // Lichtfleck des Unterbodenlichts auf der Fahrbahn
  const f = new Bausatz();
  f.teil(scheibe(0.26, 14), o.fleck ?? N.cyan, 0, 0.062, 0, { sx: o.fleckLang ?? 1.5, sz: 0.6, leuchten: o.fleck ?? N.cyan, transparent: 0.22, keinSchatten: true });
  obj.add(f.fertig());
  const hub = o.hub ?? 0.025;
  return {
    obj,
    tick: (t) => {
      innen.position.y = o.hoehe + Math.sin(t * 2.3 + o.phase) * hub;
      innen.rotation.x = Math.sin(t * 1.7 + o.phase) * 0.05;
      innen.rotation.z = Math.sin(t * 1.3 + o.phase * 2) * 0.025;
      for (const r of rotoren) r.rotation.y = t * 28;
    },
  };
}
/** Schwebepolster: dunkle Scheibe mit Leuchtring an der Unterseite */
function polster(b: Bausatz, x: number, z: number, farbe: string) {
  b.teil(zylinder(0.09, 0.07, 0.05, 8), N.kante, x, -0.02, z);
  neon(b, zylinder(0.065, 0.065, 0.014, 8), farbe, x, -0.05, z);
}
function schwebeAuto(farbe: string, i: number) {
  return schweber((b) => {
    b.teil(kasten(1.0, 0.15, 0.44, 0.07), farbe, 0, 0.1, 0);
    b.teil(kasten(0.34, 0.1, 0.4, 0.05), farbe, 0.36, 0.07, 0);
    b.teil(kasten(0.5, 0.15, 0.36, 0.07), glas(), -0.06, 0.22, 0);
    b.teil(kasten(0.3, 0.03, 0.3, 0.012), farbe, -0.08, 0.3, 0);
    b.teil(kasten(0.9, 0.05, 0.4, 0.02), N.kante, 0, 0.01, 0);
    for (const sx of [-0.32, 0.32]) for (const sz of [-1, 1]) polster(b, sx, sz * 0.2, N.cyan);
    neon(b, quader(0.62, 0.014, 0.24), N.cyan, 0, -0.022, 0);
    for (const s of [-1, 1]) {
      neon(b, quader(0.02, 0.04, 0.1), N.weiss, 0.53, 0.09, s * 0.14);
      neon(b, quader(0.02, 0.035, 0.12), N.rot, -0.5, 0.11, s * 0.13);
      neon(b, quader(0.8, 0.014, 0.012), N.cyan, 0, 0.06, s * 0.222);
    }
    // Heckflügel
    for (const s of [-1, 1]) b.teil(quader(0.03, 0.1, 0.02), N.kante, -0.44, 0.2, s * 0.16);
    b.teil(kasten(0.1, 0.02, 0.42, 0.008), farbe, -0.45, 0.26, 0);
  }, { hoehe: 0.2, phase: i * 1.7 });
}
function schwebeTaxi(farbe: string, i: number) {
  return schweber((b) => {
    b.teil(kasten(1.02, 0.18, 0.46, 0.08), N.goldMetall, 0, 0.11, 0);
    b.teil(kasten(0.62, 0.17, 0.4, 0.07), glas(), -0.02, 0.26, 0);
    b.teil(kasten(0.5, 0.03, 0.36, 0.012), N.goldMetall, -0.02, 0.35, 0);
    b.teil(kasten(0.92, 0.05, 0.42, 0.02), N.kante, 0, 0.01, 0);
    // Schachbrett-Band in der Wagenfarbe
    for (let k = 0; k < 8; k++) for (const s of [-1, 1]) b.teil(quader(0.1, 0.045, 0.012), k % 2 ? N.kante : farbe, -0.35 + k * 0.1, 0.12, s * 0.233);
    // Dachzeichen
    b.teil(kasten(0.22, 0.09, 0.1, 0.02), N.kante, -0.02, 0.41, 0);
    for (const s of [-1, 1]) zeichen(b, 5, -0.02, 0.41, s * 0.052, 0.07, N.gold);
    neon(b, quader(0.2, 0.014, 0.08), N.gold, -0.02, 0.462, 0);
    for (const sx of [-0.33, 0.33]) for (const sz of [-1, 1]) polster(b, sx, sz * 0.21, N.gold);
    neon(b, quader(0.62, 0.014, 0.24), N.gold, 0, -0.022, 0);
    for (const s of [-1, 1]) {
      neon(b, quader(0.02, 0.045, 0.1), N.weiss, 0.52, 0.1, s * 0.15);
      neon(b, quader(0.02, 0.04, 0.12), N.rot, -0.52, 0.12, s * 0.14);
    }
  }, { hoehe: 0.2, phase: i * 1.7, fleck: N.gold });
}
function lieferdrohne(farbe: string, i: number) {
  const arme: [number, number, number][] = [[0.3, 0.1, 0.24], [0.3, 0.1, -0.24], [-0.3, 0.1, 0.24], [-0.3, 0.1, -0.24]];
  return schweber((b) => {
    b.teil(kasten(0.42, 0.12, 0.3, 0.05), N.keramik, 0, 0, 0);
    b.teil(kasten(0.3, 0.04, 0.22, 0.02), farbe, 0, 0.07, 0);
    for (const [ax, , az] of arme) {
      b.teil(quader(0.36, 0.025, 0.03), N.kante, ax / 2, 0.02, az / 2, { ry: -Math.atan2(az, ax) });
      b.teil(zylinder(0.035, 0.04, 0.07, 6), N.kante, ax, 0.06, az);
      neon(b, torus(0.13, 0.008), ax > 0 ? N.gruen : N.rot, ax, 0.1, az, { rx: PI / 2 });
    }
    neon(b, kugel(0.035, 6, 5), N.weiss, 0.22, -0.01, 0);
    neon(b, quader(0.3, 0.014, 0.2), N.cyan, 0, -0.066, 0);
    // Paket an Greifern
    for (const s of [-1, 1]) b.teil(quader(0.02, 0.14, 0.02), N.kante, s * 0.13, -0.12, 0);
    b.teil(kasten(0.3, 0.2, 0.26, 0.015), '#c9a070', 0, -0.28, 0);
    b.teil(quader(0.305, 0.03, 0.265), farbe, 0, -0.26, 0);
    b.teil(quader(0.05, 0.205, 0.265), farbe, 0, -0.28, 0);
  }, { hoehe: 0.82, hub: 0.05, rotoren: arme, phase: i * 2.1, fleck: N.cyan, fleckLang: 0.9 });
}
function schwebeLaster(farbe: string, i: number) {
  return schweber((b) => {
    b.teil(kasten(1.05, 0.08, 0.44, 0.03), N.kante, 0, 0.02, 0);
    b.teil(kasten(0.3, 0.3, 0.42, 0.08), farbe, 0.36, 0.2, 0);
    b.teil(kasten(0.14, 0.14, 0.36, 0.03), glas(), 0.46, 0.25, 0);
    b.teil(kasten(0.66, 0.34, 0.42, 0.03), N.keramik, -0.17, 0.23, 0);
    for (let k = 0; k < 4; k++) b.teil(quader(0.012, 0.3, 0.426), N.schiefer, -0.42 + k * 0.17, 0.23, 0, { keinSchatten: true });
    for (const s of [-1, 1]) {
      zeichen(b, i + 2, -0.26, 0.24, s * 0.213, 0.14, N.magenta);
      zeichen(b, i + 5, -0.06, 0.24, s * 0.213, 0.14, N.magenta);
      neon(b, quader(0.02, 0.04, 0.1), N.weiss, 0.51, 0.1, s * 0.14);
      neon(b, quader(0.02, 0.05, 0.1), N.rot, -0.5, 0.12, s * 0.15);
    }
    for (const sx of [-0.36, 0, 0.36]) for (const sz of [-1, 1]) polster(b, sx, sz * 0.2, N.magenta);
    neon(b, quader(0.8, 0.014, 0.24), N.magenta, 0, -0.03, 0);
    blinkerFest(b, 0.36, 0.37, 0);
  }, { hoehe: 0.22, phase: i * 1.3, fleck: N.magenta, fleckLang: 1.6 });
}
const blinkerFest = (b: Bausatz, x: number, y: number, z: number) => {
  b.teil(zylinder(0.03, 0.035, 0.03, 6), N.kante, x, y, z);
  neon(b, kugel(0.03, 6, 5), N.gold, x, y + 0.03, z);
};

// ---- Gelände --------------------------------------------------------------------------------------------

function bodenN(h: number, jz: Jahreszeit): { farbe: string; schnee?: number } {
  const hoch = h > 1.6;
  if (jz === 'winter') return { farbe: hoch ? '#5a5f8c' : '#4f6a80', schnee: Math.min(0.9, 0.5 + Math.max(0, h) * 0.14) };
  if (jz === 'herbst') return { farbe: hoch ? '#6a5a8a' : '#5a7272', schnee: 0 };
  if (jz === 'fruehling') return { farbe: hoch ? '#5d6296' : '#44788a', schnee: 0 };
  return { farbe: hoch ? '#565a90' : '#3f6e7e', schnee: 0 };
}
/** mehrere Kästen zu EINER Geometrie (für instanzierte Türme im Umland) */
function kaesten(liste: [number, number, number, number, number, number][]): Geo {
  const geos = liste.map(([w, h, d, x, y, z]) => new THREE.BoxGeometry(w, h, d).translate(x, y, z));
  const g = mergeGeometries(geos)!;
  for (const x of geos) x.dispose();
  return g;
}
function waldN(): DorfStil['gelaende']['wald'] {
  const laub = laubFarben();
  return [
    // Büroturm: dunkler Körper, cyan Leuchtbänder, Dachaufbau
    {
      anteil: 0.3,
      groesse: [0.6, 1.5],
      teile: [
        { geo: () => kaesten([[0.8, 2.4, 0.8, 0, 1.2, 0], [0.5, 0.5, 0.5, 0, 2.65, 0]]), farben: [N.nacht, N.stahl, N.stahlHell, '#2f3a66'], y: 0, flach: true },
        { geo: () => kaesten([[0.83, 0.05, 0.83, 0, 0.7, 0], [0.83, 0.05, 0.83, 0, 1.35, 0], [0.83, 0.05, 0.83, 0, 2.0, 0], [0.53, 0.04, 0.53, 0, 2.85, 0]]), farben: [N.cyan, N.cyan, N.violett], y: 0, leuchten: N.cyan },
        { geo: () => kaesten([[0.03, 0.7, 0.03, 0.12, 3.2, 0.1]]), farben: [N.chrom], y: 0 },
      ],
    },
    // Wohnturm: heller, senkrechte magenta Leuchtkanten, grünes Dach
    {
      anteil: 0.24,
      groesse: [0.55, 1.25],
      teile: [
        { geo: () => kaesten([[0.9, 1.7, 0.7, 0, 0.85, 0], [0.6, 0.7, 0.7, -0.15, 2.05, 0]]), farben: [N.stahlHell, N.schiefer, '#454d7c'], y: 0, flach: true },
        { geo: () => kaesten([[0.04, 1.6, 0.04, 0.45, 0.85, 0.35], [0.04, 1.6, 0.04, -0.45, 0.85, -0.35], [0.62, 0.04, 0.72, -0.15, 2.3, 0], [0.92, 0.04, 0.04, 0, 1.2, 0.35]]), farben: [N.magenta, N.magenta, N.gold], y: 0, leuchten: N.magenta },
        { geo: () => kaesten([[0.26, 0.12, 0.6, 0.3, 1.76, 0]]), farben: [N.laub, N.laubHell], y: 0 },
      ],
    },
    // Parkbaum (färbt sich mit den Jahreszeiten)
    {
      anteil: 0.24,
      groesse: [0.6, 1.05],
      teile: [
        { geo: () => new THREE.CylinderGeometry(0.07, 0.1, 0.6, 6), farben: ['#4a4560'], y: 0.3, flach: false },
        { geo: () => new THREE.IcosahedronGeometry(0.5, 1), farben: laub, y: 0.95 },
      ],
    },
    // Holo-Baum: Chromstamm mit leuchtender Krone
    {
      anteil: 0.12,
      groesse: [0.6, 1.0],
      teile: [
        { geo: () => new THREE.CylinderGeometry(0.04, 0.08, 0.9, 6), farben: [N.chrom], y: 0.45, flach: false },
        { geo: () => new THREE.IcosahedronGeometry(0.42, 0), farben: [N.violett, N.cyan, N.magenta], y: 1.15, leuchten: N.violett },
      ],
    },
    // Leuchtmast
    {
      anteil: 0.1,
      groesse: [0.7, 1.1],
      teile: [
        { geo: () => new THREE.CylinderGeometry(0.025, 0.05, 1.5, 5), farben: [N.schiefer], y: 0.75, flach: false },
        { geo: () => new THREE.SphereGeometry(0.11, 8, 6), farben: [N.gold, N.cyan], y: 1.55, leuchten: N.gold },
      ],
    },
  ];
}
/** Straße: dunkler Belag mit Leuchtstreifen am Rand, Strichen in der Mitte und Leuchtzeichen an Kreuzungen */
function strasseExtra(b: Bausatz, f: { ow: boolean; ns: boolean; grad: number; rnd: () => number }) {
  const y = 0.054;
  const gerade = f.grad <= 2 && f.ow !== f.ns;
  if (gerade) {
    const ry = f.ow ? 0 : PI / 2;
    b.mit(0, 0, 0, ry, () => {
      for (const s of [-1, 1]) neon(b, quader(FELD, 0.006, 0.035), N.cyan, 0, y, s * 0.5);
      for (const s of [-1, 1]) neon(b, quader(0.3, 0.006, 0.04), N.magenta, s * 0.31, y, 0);
      if (f.rnd() < 0.1) {
        // Schachtdeckel mit Leuchtring
        const sx = (f.rnd() - 0.5) * 0.6;
        b.teil(zylinder(0.13, 0.13, 0.006, 10), N.kante, sx, y, 0.26, { keinSchatten: true });
        neon(b, torus(0.13, 0.008), N.gold, sx, y + 0.002, 0.26, { rx: PI / 2 });
      } else if (f.rnd() < 0.2) for (const k of [-1, 0, 1]) neon(b, quader(0.12, 0.006, 0.025), N.cyan, k * 0.14, y, -0.26, { ry: 0.8 });
    });
    return;
  }
  if (f.grad >= 3) {
    // Kreuzung: Leuchtraute mit Punkt
    for (let i = 0; i < 4; i++) b.mit(0, 0, 0, (i * PI) / 2, () => neon(b, quader(0.34, 0.006, 0.035), N.magenta, 0.12, y, 0.12, { ry: PI / 4 }));
    neon(b, zylinder(0.07, 0.07, 0.006, 8), N.cyan, 0, y, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) neon(b, quader(0.14, 0.006, 0.035), N.cyan, sx * 0.5, y, sz * 0.5, { ry: (sx * sz * PI) / 4 });
    return;
  }
  // Kurve oder Ende: Leuchtring
  neon(b, torus(0.16, 0.014), N.gold, 0, y, 0, { rx: PI / 2 });
  neon(b, zylinder(0.05, 0.05, 0.006, 8), N.cyan, 0, y, 0);
}

// ---- Umland ---------------------------------------------------------------------------------------------

/** geschlossene Bahn um das Dorf (abgerundetes Rechteck): punkt(s) → Ort und Richtung an der Bogenlänge s */
function schleife(k: UmlandKontext, abstand: number, radius: number) {
  const g = k.grenzen;
  const cx = (g.minX + g.maxX) / 2;
  const cz = (g.minZ + g.maxZ) / 2;
  const hx = (g.maxX - g.minX) / 2 + abstand;
  const hz = (g.maxZ - g.minZ) / 2 + abstand;
  const r = Math.min(radius, hx - 0.5, hz - 0.5);
  const p: [number, number][] = [];
  const ecken: [number, number, number][] = [[hx - r, hz - r, 0], [hx - r, -(hz - r), 1], [-(hx - r), -(hz - r), 2], [-(hx - r), hz - r, 3]];
  for (const [ex, ez, q] of ecken)
    for (let i = 0; i <= 8; i++) {
      // Viertelkreis: beginnt in Richtung +z (q = 0) und dreht über +x nach −z …
      const w = (q * PI) / 2 + (i / 8) * (PI / 2);
      p.push([cx + ex + Math.sin(w) * r, cz + ez + Math.cos(w) * r]);
    }
  const n = p.length;
  const lang: number[] = [];
  let summe = 0;
  for (let i = 0; i < n; i++) {
    const a = p[i]!;
    const c = p[(i + 1) % n]!;
    lang.push(Math.hypot(c[0] - a[0], c[1] - a[1]));
    summe += lang[i]!;
  }
  const punkt = (s: number): [number, number, number] => {
    let rest = ((s % summe) + summe) % summe;
    for (let i = 0; i < n; i++) {
      if (rest <= lang[i]! || i === n - 1) {
        const a = p[i]!;
        const c = p[(i + 1) % n]!;
        const t = lang[i]! > 0 ? Math.min(1, rest / lang[i]!) : 0;
        return [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, Math.atan2(c[1] - a[1], c[0] - a[0])];
      }
      rest -= lang[i]!;
    }
    return [p[0]![0], p[0]![1], 0];
  };
  return { p, lang, summe, punkt };
}

function umlandN(k: UmlandKontext): Umland {
  const g = k.grenzen;
  const cx = (g.minX + g.maxX) / 2;
  const cz = (g.minZ + g.maxZ) / 2;
  const hx = (g.maxX - g.minX) / 2;
  const hz = (g.maxZ - g.minZ) / 2;
  const imSee = (x: number, z: number, rand = 0.5) => k.seen.some((s) => Math.hypot(x - s.x, z - s.z) < s.r + rand);
  const boden = (x: number, z: number) => Math.max(0, k.hoehe(x, z));
  const BAHN_Y = 2.7;
  const bahn = schleife(k, 3.3, 3);
  const objekte: THREE.Object3D[] = [];

  // Skyline: Hochhäuser in zwei Ringen, mit Rücksprüngen, Leuchtbändern und Antennen
  const tuerme: { x: number; z: number; w: number; d: number; h: number; y: number; ry: number; f: number }[] = [];
  const zahl = k.sparsam ? 22 : 54;
  for (let i = 0, versuch = 0; i < zahl && versuch < zahl * 6; versuch++) {
    const w = (i / zahl) * PI * 2 + k.rnd() * 0.25;
    const weit = (i % 3 === 0 ? 9 : i % 3 === 1 ? 15 : 23) + k.rnd() * 5;
    const x = cx + Math.cos(w) * (hx + weit);
    const z = cz + Math.sin(w) * (hz + weit);
    if (imSee(x, z, 2)) continue;
    // vorn (zur Kamera hin) niedriger, damit das Dorf frei bleibt
    const vorn = Math.max(0, Math.sin(w));
    const h = (5 + k.rnd() * 7 + (weit - 9) * 0.45) * (1 - vorn * 0.55);
    tuerme.push({ x, z, w: 1.5 + k.rnd() * 1.6, d: 1.5 + k.rnd() * 1.6, h, y: boden(x, z) - 0.3, ry: k.rnd() * PI, f: i });
    i++;
  }
  // Riesiger Reklameturm hinter dem Dorf
  const rx = cx + hx * 0.35;
  const rz = g.minZ - 13;
  const ry0 = boden(rx, rz);
  const RH = 11;

  const u = umlandAus(
    (b) => {
      const koerper = [N.nacht, N.stahl, N.stahlHell, '#2f3a66'];
      for (const t of tuerme) {
        const farbe = koerper[t.f % koerper.length]!;
        const licht = NEON[t.f % 4]!;
        b.mit(t.x, t.y, t.z, t.ry, () => {
          b.teil(kasten(t.w, t.h, t.d, 0.06), farbe, 0, t.h / 2, 0);
          // Fensterbänder (leuchten nachts in der Fensterfarbe)
          const n = Math.max(2, Math.floor(t.h / 1.5));
          for (let e = 0; e < n; e++) {
            const y = 1 + (e * (t.h - 1.6)) / Math.max(1, n - 1);
            b.teil(quader(t.w + 0.02, 0.34, t.d * 0.72), glas(), 0, y, 0, { keinSchatten: true });
            b.teil(quader(t.w * 0.72, 0.34, t.d + 0.02), glas(), 0, y, 0, { keinSchatten: true });
          }
          ring(b, t.w + 0.04, t.d + 0.04, t.h - 0.12, licht, 0, 0, 0.08);
          if (t.f % 2 === 0) {
            // Rücksprung mit zweitem Leuchtband
            const h2 = 1.2 + (t.f % 5) * 0.5;
            b.teil(kasten(t.w * 0.6, h2, t.d * 0.6, 0.05), farbe, 0, t.h + h2 / 2, 0);
            b.teil(quader(t.w * 0.6 + 0.02, 0.3, t.d * 0.4), glas(), 0, t.h + h2 * 0.5, 0, { keinSchatten: true });
            ring(b, t.w * 0.6 + 0.04, t.d * 0.6 + 0.04, t.h + h2 - 0.1, NEON[(t.f + 1) % 4]!, 0, 0, 0.07);
            chr(b, zylinder(0.03, 0.06, 1.6, 5), 0, t.h + h2 + 0.8, 0);
          } else if (t.f % 3 === 0) {
            // senkrechte Leuchtkante und Reklame
            neon(b, quader(0.08, t.h * 0.7, 0.08), licht, t.w / 2, t.h * 0.55, t.d / 2);
            if (!k.sparsam) reklame(b, [t.f, t.f + 3, t.f + 7], 0, t.h * 0.62, t.d / 2 + 0.04, 0, 0.42, licht, { hoch: true });
          } else {
            b.teil(kasten(t.w * 0.4, 0.4, t.d * 0.4, 0.04), N.schiefer, t.w * 0.15, t.h + 0.2, 0);
            chr(b, zylinder(0.025, 0.05, 1.1, 5), -t.w * 0.25, t.h + 0.55, t.d * 0.2);
          }
        });
      }

      // Hochbahn: Trasse mit Leuchtleisten auf Pfeilern
      const n = bahn.p.length;
      for (let i = 0; i < n; i++) {
        const a = bahn.p[i]!;
        const c = bahn.p[(i + 1) % n]!;
        const l = bahn.lang[i]!;
        if (l < 0.01) continue;
        const ry = -Math.atan2(c[1] - a[1], c[0] - a[0]);
        b.mit((a[0] + c[0]) / 2, BAHN_Y, (a[1] + c[1]) / 2, ry, () => {
          b.teil(quader(l + 0.06, 0.12, 0.5), N.stahlHell, 0, -0.06, 0);
          b.teil(quader(l + 0.06, 0.05, 0.12), N.kante, 0, 0.02, 0, { keinSchatten: true });
          for (const s of [-1, 1]) neon(b, quader(l + 0.04, 0.035, 0.03), N.cyan, 0, -0.03, s * 0.262);
        });
      }
      for (let s = 0; s < bahn.summe - 1.4; s += 2.8) {
        const [px, pz, a] = bahn.punkt(s);
        if (imSee(px, pz, 0.2)) continue;
        if (k.ausgaenge.some((e) => Math.hypot(px - (e.x + e.dx * 3), pz - (e.z + e.dz * 3)) < 3 && (e.dx ? Math.abs(pz - e.z) < 1.1 : Math.abs(px - e.x) < 1.1))) continue;
        const y0 = boden(px, pz);
        const h = BAHN_Y - 0.12 - y0;
        if (h < 0.4) continue;
        b.mit(px, y0, pz, -a, () => {
          b.teil(kasten(0.2, h, 0.2, 0.03), N.schiefer, 0, h / 2, 0);
          b.teil(kasten(0.2, 0.14, 0.62, 0.03), N.schiefer, 0, h - 0.07, 0);
          b.teil(kasten(0.34, 0.14, 0.34, 0.03), N.kante, 0, 0.07, 0);
          neon(b, quader(0.21, 0.03, 0.21), N.magenta, 0, h * 0.5, 0);
        });
      }
      // Haltestelle der Hochbahn (links vom Dorf): Bahnsteig, Dach, Treppenturm
      {
        const [px, pz, a] = bahn.punkt(bahn.summe * 0.64);
        const y0 = boden(px, pz);
        b.mit(px, y0, pz, -a, () => {
          const h = BAHN_Y - y0;
          b.teil(kasten(2.6, 0.1, 0.55, 0.02), N.schiefer, 0, h - 0.05, -0.55);
          for (const s of [-1, 1]) chr(b, zylinder(0.03, 0.03, 0.8, 5), s * 1.1, h + 0.4, -0.75);
          b.teil(kasten(2.7, 0.07, 0.75, 0.02), N.dach, 0, h + 0.83, -0.6);
          neon(b, quader(2.6, 0.03, 0.03), N.gold, 0, h + 0.78, -0.25);
          b.teil(kasten(0.6, h + 0.8, 0.6, 0.04), N.stahl, 1.5, (h + 0.8) / 2, -0.75);
          b.teil(quader(0.4, h * 0.7, 0.02), glas(), 1.5, h * 0.5, -0.44);
          ring(b, 0.62, 0.62, h + 0.72, N.gold, 1.5, -0.75);
          reklame(b, [2, 6], 0, h + 0.5, -0.83, 0, 0.26, N.gold);
        });
      }

      // Neon-Tore an den Ausfahrten
      for (const e of k.ausgaenge) {
        const tx = e.dx ? (e.dx > 0 ? g.maxX + 1.5 : g.minX - 1.5) : e.x;
        const tz = e.dz ? (e.dz > 0 ? g.maxZ + 1.5 : g.minZ - 1.5) : e.z;
        b.mit(tx, boden(tx, tz), tz, e.dx ? PI / 2 : 0, () => {
          for (const s of [-1, 1]) {
            b.teil(kasten(0.22, 1.9, 0.22, 0.04), N.stahl, s * 1.0, 0.95, 0);
            b.teil(kasten(0.34, 0.16, 0.34, 0.03), N.kante, s * 1.0, 0.08, 0);
            neon(b, quader(0.04, 1.6, 0.24), N.magenta, s * 0.885, 1.0, 0);
          }
          b.teil(kasten(2.4, 0.3, 0.26, 0.04), N.stahl, 0, 2.0, 0);
          for (const s of [-1, 1]) {
            neon(b, quader(2.3, 0.035, 0.03), N.cyan, 0, 1.87, s * 0.14);
            for (let i = 0; i < 3; i++) zeichen(b, 3 + i * 2 + (e.dx ? 1 : 0), (i - 1) * 0.42, 2.01, s * 0.136, 0.2, N.gold);
          }
        });
      }

      // Reklameturm: Schaft mit Leuchtkanten, darauf dreht sich die große Leuchtreklame
      b.mit(rx, ry0 - 0.3, rz, 0.4, () => {
        b.teil(kasten(3.2, 1.2, 3.2, 0.1), N.kante, 0, 0.6, 0);
        b.teil(kasten(2.4, RH, 2.4, 0.1), N.stahl, 0, RH / 2, 0);
        for (let e = 0; e < 6; e++) {
          b.teil(quader(2.42, 0.4, 1.7), glas(), 0, 1.8 + e * 1.6, 0, { keinSchatten: true });
          b.teil(quader(1.7, 0.4, 2.42), glas(), 0, 1.8 + e * 1.6, 0, { keinSchatten: true });
        }
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) neon(b, quader(0.09, RH - 0.4, 0.09), N.magenta, sx * 1.2, RH / 2, sz * 1.2);
        ring(b, 2.5, 2.5, RH - 0.1, N.cyan, 0, 0, 0.1);
        b.teil(zylinder(0.5, 0.8, 0.8, 10), N.schiefer, 0, RH + 0.4, 0);
      });
    },
    { objekte },
  );

  // Drehende Leuchtreklame auf dem Reklameturm
  const schild = beweglich(
    (b) => {
      b.teil(kasten(3.0, 2.0, 3.0, 0.12), N.kante, 0, 0, 0);
      for (let i = 0; i < 4; i++)
        b.mit(0, 0, 0, (i * PI) / 2, () => {
          const f = NEON[i % 4]!;
          for (const s of [-1, 1]) {
            neon(b, quader(2.7, 0.07, 0.03), f, 0, s * 0.85, 1.51);
            neon(b, quader(0.07, 1.7, 0.03), f, s * 1.35, 0, 1.51);
          }
          zeichen(b, i * 3, -0.75, 0, 1.52, 0.95, f);
          zeichen(b, i * 3 + 5, 0.75, 0, 1.52, 0.95, NEON[(i + 1) % 4]!);
        });
      neon(b, torus(2.5, 0.07), N.cyan, 0, -1.25, 0, { rx: PI / 2 });
      chr(b, zylinder(0.05, 0.1, 2.2, 6), 0, 2.1, 0);
      neon(b, kugel(0.16, 8, 6), N.rot, 0, 3.25, 0);
    },
    [rx, ry0 + RH + 1.6, rz],
  );
  objekte.push(schild);

  // Warnlichter auf den Hochhäusern: zwei Gruppen blinken im Wechsel
  const feuer = [0, 1].map((gr) => {
    const o = beweglich((b) => {
      tuerme.forEach((t, i) => {
        if (i % 2 !== gr) return;
        const oben = t.h + (t.f % 2 === 0 ? 1.2 + (t.f % 5) * 0.5 + 1.65 : t.f % 3 === 0 ? 0.12 : 1.15);
        neon(b, kugel(0.13, 6, 5), gr ? N.rot : N.gold, t.x, t.y + oben, t.z);
      });
    }, [0, 0, 0]);
    objekte.push(o);
    return o;
  });

  // Zug der Hochbahn
  const wagen = Array.from({ length: k.sparsam ? 3 : 5 }, (_, i) => {
    const o = beweglich((b) => {
      b.teil(kasten(1.12, 0.4, 0.44, 0.1), N.keramik, 0, 0.3, 0);
      b.teil(quader(0.9, 0.14, 0.45), glas(), 0, 0.36, 0, { keinSchatten: true });
      b.teil(kasten(1.0, 0.08, 0.36, 0.02), N.kante, 0, 0.08, 0);
      for (const s of [-1, 1]) neon(b, quader(1.0, 0.035, 0.012), N.magenta, 0, 0.2, s * 0.222);
      b.teil(kasten(0.6, 0.05, 0.26, 0.02), N.schiefer, 0, 0.52, 0);
      if (i === 0) {
        b.teil(kasten(0.2, 0.2, 0.4, 0.06), glas(), 0.5, 0.33, 0);
        for (const s of [-1, 1]) neon(b, kugel(0.04, 6, 5), N.weiss, 0.57, 0.18, s * 0.13);
      }
    }, [0, BAHN_Y, 0]);
    objekte.push(o);
    return o;
  });

  // Drohnenschwärme: Formation aus Lieferdrohnen, kreist außerhalb des Dorfs
  const schwaerme = Array.from({ length: k.sparsam ? 1 : 3 }, (_, i) => {
    const f = NEON[i % 3]!;
    const o = beweglich((b) => {
      const plaetze: [number, number, number][] = [[0, 0, 0], [-0.9, 0.2, 0.7], [-0.9, -0.1, -0.7], [-1.8, 0.3, 1.4], [-1.8, 0.1, -1.4], [-1.7, -0.2, 0], [-2.6, 0.2, 0.6]];
      for (const [px, py, pz] of plaetze) b.mit(px, py, pz, 0, () => drohne(b, f, 2.6, px === -1.7 ? N.gold : undefined));
    }, [0, 0, 0]);
    objekte.push(o);
    return { o, radius: 7 + i * 4.5, hoch: 6.5 + i * 1.8, tempo: (0.11 + i * 0.035) * (i % 2 ? -1 : 1), phase: i * 2.1 };
  });

  // Werbe-Luftschiff
  const schiff = beweglich((b) => {
    b.teil(kugel(1, 14, 10), N.keramik, 0, 0, 0, { sx: 2.6, sy: 0.95, sz: 0.95 });
    b.teil(kasten(1.2, 0.3, 0.45, 0.1), N.stahl, 0.1, -1.02, 0);
    b.teil(quader(0.9, 0.1, 0.46), glas(), 0.15, -0.98, 0, { keinSchatten: true });
    neon(b, torus(0.93, 0.04), N.magenta, 0.6, 0, 0, { ry: PI / 2 });
    neon(b, torus(0.93, 0.04), N.cyan, -0.6, 0, 0, { ry: PI / 2 });
    for (const [fy, fz, frx] of [[0.7, 0, 0], [-0.7, 0, 0], [0, 0.7, PI / 2], [0, -0.7, PI / 2]] as const) b.teil(kasten(0.8, 0.7, 0.05, 0.02), N.dach, -2.2, fy, fz, { rx: frx });
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) zeichen(b, 1 + i * 3, -0.75 + i * 0.75, 0.05, s * 0.93, 0.5, N.gold);
      neon(b, kugel(0.07, 6, 5), s > 0 ? N.gruen : N.rot, 0.2, -1.1, s * 0.26);
    }
    neon(b, kugel(0.1, 6, 5), N.weiss, 2.58, 0, 0);
  }, [0, 0, 0]);
  objekte.push(schiff);
  u.gruppe.add(schild, ...feuer, ...wagen, ...schwaerme.map((s) => s.o), schiff);

  // Scheinwerfer-Kegel in den Nachthimmel (nur nachts sichtbar)
  const strahler = (k.sparsam ? [] : [0, 1]).map((i) => {
    const t = tuerme[Math.floor(tuerme.length * (0.62 + i * 0.2)) % Math.max(1, tuerme.length)];
    const o = beweglich((b) => b.teil(kegel(1.6, 16, 10), i ? N.magenta : N.cyan, 0, 8, 0, { rx: PI, leuchten: i ? N.magenta : N.cyan, transparent: 0.13, keinSchatten: true }), t ? [t.x, t.y + t.h, t.z] : [rx, ry0 + RH, rz]);
    o.visible = false;
    objekte.push(o);
    u.gruppe.add(o);
    return o;
  });

  const umlauf = (o: THREE.Object3D, radius: number, hoch: number, w: number, richtung: number) => {
    const x = Math.cos(w) * (hx + radius);
    const z = Math.sin(w) * (hz + radius);
    // Fahrtrichtung = Ableitung der Ellipse
    const dx = -Math.sin(w) * (hx + radius) * richtung;
    const dz = Math.cos(w) * (hz + radius) * richtung;
    o.position.set(cx + x, hoch, cz + z);
    o.rotation.y = -Math.atan2(dz, dx);
  };
  const stellen = (t: number) => {
    schild.rotation.y = t * 0.25;
    feuer[0]!.visible = (t * 0.8) % 1 < 0.5;
    feuer[1]!.visible = !feuer[0]!.visible;
    wagen.forEach((o, i) => {
      const [x, z, a] = bahn.punkt(t * 1.5 - i * 1.17);
      o.position.set(x, BAHN_Y, z);
      o.rotation.y = -a;
    });
    for (const s of schwaerme) {
      umlauf(s.o, s.radius, s.hoch + Math.sin(t * 0.6 + s.phase) * 0.5, t * s.tempo + s.phase, Math.sign(s.tempo));
      s.o.rotation.z = Math.sin(t * 0.9 + s.phase) * 0.06;
    }
    umlauf(schiff, 17, 12.5 + Math.sin(t * 0.3) * 0.4, -1.9 + t * 0.035, 1);
    strahler.forEach((o, i) => {
      o.rotation.x = 0.35 + Math.sin(t * 0.33 + i * 2) * 0.3;
      o.rotation.z = Math.sin(t * 0.21 + i) * 0.45;
    });
  };
  stellen(0);
  u.tick = (t) => stellen(t);
  u.nacht = (dunkel) => {
    for (const o of strahler) o.visible = dunkel > 0.35;
  };
  return u;
}

// ---- Stil -----------------------------------------------------------------------------------------------

const neonstadt: DorfStil = {
  id: 'neonstadt',
  gebaeude,
  deko,
  figur: { agent: roboter, buergermeister: chef, bewohner },
  fahrzeug: (farbe, i) => (i % 4 === 1 ? schwebeTaxi(farbe, i) : i % 4 === 2 ? lieferdrohne(farbe, i) : i % 4 === 3 ? schwebeLaster(farbe, i) : schwebeAuto(farbe, i)),
  fahrzeugFarben: ['#e8ecff', '#ff5fa2', '#3ec9e6', '#8a6bff', '#ffb347', '#59e0a0', '#f25f5c', '#3a4266'],
  gelaende: {
    boden: bodenN,
    ufer: '#6a7396',
    see: '#2a6fb0',
    wasserFeld: { oben: '#3fa9e0', grund: '#1a3f6a', steine: [N.schiefer, N.stahlHell], schilf: null, seerosen: false },
    huegel: 0.45,
    get wald() {
      return waldN();
    },
    waldDichte: 0.85,
    strasse: { belag: '#23263a', markierung: null, zebra: '#c9d1ee', bordstein: '#454d74', extra: strasseExtra },
    blumen: [N.magenta, N.cyan, N.gold, N.violett],
  },
  himmel: {
    tag: '#b9b0ea',
    abend: '#ff8fb0',
    nacht: '#120a38',
    licht: { obenTag: '#e6dcff', obenNacht: '#5a4ac0', bodenTag: '#4a4a7a', bodenNacht: '#1a1238', sonne: '#ffe9f2', mond: '#9aa8ff' },
    sterne: 'nachts',
    wolken: '#e9dcff',
    voegel: '#2a3050',
    sicht: 0.85,
    fensterLicht: '#5ff0ff',
    glas: '#3a5f9a',
    rauch: '#cfc8ff',
  },
  umland: umlandN,
  wetter: 'normal',
  jahreszeiten: true,
};

export default neonstadt;
