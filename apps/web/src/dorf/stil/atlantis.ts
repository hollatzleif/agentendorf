import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { DekoArt } from '@dorf/shared';
import { Bausatz, giebel, glas, halbkugel, ikosaeder, kasten, kegel, kugel, quader, scheibe, torus, zylinder } from '../bausatz';
import { BODEN, FELD, PLATZ, schachfigur } from '../modelle';
import type { Bauer, DekoBauer, DorfStil, Fahrzeug, GebaeudeArt, Kostuem, WaldSorte } from './typ';
import { beweglich, drehend, dunkler, fahrzeugAus, fenster, grundplatte, heller, kiste, kreisend, pendelnd, pendler, pulsierend, ringsum, schild, tuer, turmUhr, umlandAus, wehend, wippend } from './teile';

/**
 * E270 – Atlantis: die Stadt liegt auf dem Meeresgrund. Muschel- und Korallenbauten, Glaskuppeln, antike Säulen mit
 * Seepocken, Perlmutt und leuchtende Quallen-Laternen. Das Rathaus ist der Palast mit der Muschelkuppel, der
 * Bürgermeister der Meereskönig, die Agenten sind Taucher; auf den Mosaikstraßen schweben kleine U-Boote,
 * Seepferdchen-Reiter und Schildkröten-Taxis. Rundherum ein Korallenriff mit Toren, ein Schiffswrack, versunkene
 * Tempelsäulen, ein Walskelett – und ein Wal, der seine Kreise zieht. Überall steigen Blasen auf und wogt der Tang.
 */

const F = {
  sand: '#d6c89c',
  sandHell: '#e8dcb8',
  sandDunkel: '#b3a279',
  marmor: '#e6eee8',
  marmorAlt: '#bfd0c8',
  marmorDunkel: '#86a09c',
  perlmutt: '#f4eaf3',
  muschel: '#f6dfcb',
  muschelRosa: '#eeb0a8',
  koralle: '#ea6f5e',
  korallePink: '#f29ab4',
  koralleGelb: '#f4b860',
  lila: '#8d74c4',
  tuerkis: '#3fb9ae',
  tuerkisDunkel: '#27808a',
  tief: '#1c4f6e',
  tang: '#2f8a62',
  tangHell: '#5ab87a',
  gold: '#dcb85c',
  bronze: '#b9814a',
  patina: '#5fae9c',
  holz: '#7a5a40',
  holzDunkel: '#4f3b2c',
  dunkel: '#17323f',
  qualle: '#9ff3ea',
  warm: '#ffe09a',
  blase: '#e4fbff',
  glasHell: '#c9f4f2',
};
const TAU = Math.PI * 2;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const SCHILD = { grund: F.perlmutt, schrift: F.tief, rahmen: F.gold };
const BUNT = [F.koralle, F.korallePink, F.koralleGelb, F.lila, F.tuerkis];

// ---- Bausteine ------------------------------------------------------------------------------------------

function platz(b: Bausatz, flaeche = F.sand, fugen?: string) {
  grundplatte(b, { rand: F.marmorAlt, flaeche, kante: F.marmorDunkel, ...(fugen ? { fugen, platten: 8 } : {}) });
}
/** Mosaikweg vom Gehsteig zur Tür */
function weg(b: Bausatz, z0: number, x = 0, breite = 0.7) {
  const z1 = PLATZ / 2 - 0.3;
  if (z1 <= z0) return;
  b.teil(quader(breite, 0.012, z1 - z0), F.sandHell, x, BODEN + 0.012, (z0 + z1) / 2, { keinSchatten: true });
  const n = Math.max(1, Math.round((z1 - z0) / 0.26));
  for (let i = 0; i < n; i++)
    for (const s of [-1, 1]) b.teil(quader(0.1, 0.008, 0.1), (i + (s > 0 ? 1 : 0)) % 2 ? F.tuerkis : F.muschelRosa, x + s * (breite / 2 - 0.09), BODEN + 0.022, z0 + (i + 0.5) * ((z1 - z0) / n), { ry: Math.PI / 4, keinSchatten: true });
}

/** Aufsteigende Luftblasen: eine Säule gleich weit entfernter Blasen, die um einen Abstand steigt und von vorn beginnt */
function blasen(b: Bausatz, x: number, y: number, z: number, o: { h?: number; n?: number; s?: number; tempo?: number } = {}) {
  const h = o.h ?? 1.5;
  const n = o.n ?? 5;
  const s = o.s ?? 1;
  const ab = h / n;
  b.lebendig(
    x,
    y,
    z,
    (u) => {
      for (let i = 0; i < n; i++) u.teil(kugel(0.032 * s * (0.75 + ((i * 37) % 10) / 16), 6, 4), F.blase, Math.sin(i * 2.4) * 0.07 * s, i * ab, Math.cos(i * 1.7) * 0.07 * s, { transparent: 0.6, glanz: true, keinSchatten: true });
    },
    (obj, t) => {
      obj.position.y = (t * (o.tempo ?? 0.38)) % ab;
      obj.position.x = Math.sin(t * 1.7) * 0.03 * s;
      obj.position.z = Math.cos(t * 1.3) * 0.02 * s;
    },
  );
}

/** Seegras-Büschel; ohne `fest` wogt es in der Strömung */
function seegras(b: Bausatz, x: number, y: number, z: number, o: { h?: number; n?: number; farbe?: string; zweit?: string; fest?: boolean } = {}) {
  const h = o.h ?? 0.7;
  const n = o.n ?? 5;
  const bauen = (u: Bausatz) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + i;
      const hh = h * (0.6 + ((i * 7) % 5) / 10);
      u.teil(kegel(0.045, hh, 4), i % 2 && o.fest ? (o.zweit ?? F.tangHell) : (o.farbe ?? F.tang), Math.cos(a) * 0.07, hh / 2, Math.sin(a) * 0.07, { rz: -Math.cos(a) * 0.16, rx: Math.sin(a) * 0.16, sz: 0.45, flach: true, keinSchatten: true });
    }
  };
  if (o.fest) b.mit(x, y, z, 0, () => bauen(b));
  else
    b.lebendig(x, y, z, bauen, (obj, t) => {
      obj.rotation.z = Math.sin(t * 1.1) * 0.13 + Math.sin(t * 2.3) * 0.04;
      obj.rotation.x = Math.sin(t * 0.8 + 1.3) * 0.09;
    });
}

/** Hoher Seetang mit Blättern und Schwimmblase – wogt langsam */
function tang(b: Bausatz, x: number, y: number, z: number, o: { h?: number; fest?: boolean } = {}) {
  const h = o.h ?? 1.6;
  const bauen = (u: Bausatz) => {
    u.teil(zylinder(0.018, 0.032, h, 5), o.fest ? F.tang : F.tangHell, 0, h / 2, 0, { flach: !o.fest, keinSchatten: !o.fest });
    const n = Math.round(h / 0.2);
    for (let i = 0; i < n; i++) {
      const s = i % 2 ? 1 : -1;
      const yy = 0.16 + i * ((h - 0.2) / n);
      u.teil(kugel(0.1, 6, 4), i % 3 || !o.fest ? F.tangHell : F.tang, s * 0.085, yy, ((i % 3) - 1) * 0.04, { sy: 1.55, sz: 0.25, rz: -s * 0.6, flach: true, keinSchatten: !o.fest });
    }
    u.teil(kugel(0.045, 6, 4), F.tangHell, 0, h + 0.02, 0, { flach: true, keinSchatten: !o.fest });
  };
  if (o.fest) b.mit(x, y, z, 0, () => bauen(b));
  else
    b.lebendig(x, y, z, bauen, (obj, t) => {
      obj.rotation.z = Math.sin(t * 0.9) * 0.1 + Math.sin(t * 1.9 + 1) * 0.03;
      obj.rotation.x = Math.sin(t * 0.7 + 2) * 0.07;
    });
}

/** Geweihkoralle: Stamm mit verzweigten Ästen */
function koralle(b: Bausatz, x: number, y: number, z: number, s = 1, farbe = F.koralle, ry = 0) {
  const spitze = heller(farbe, 0.1);
  b.mit(x, y, z, ry, () => {
    b.teil(zylinder(0.05, 0.085, 0.3, 6), farbe, 0, 0.15, 0, { flach: true });
    for (const [a, n, l] of [[0.6, 0, 0.36], [-0.7, 2.1, 0.32], [0.5, 4.2, 0.28], [-0.2, 1, 0.44]] as const)
      b.mit(0, 0.24, 0, n, () => {
        b.teil(zylinder(0.03, 0.048, l, 5), farbe, (-Math.sin(a) * l) / 2, (Math.cos(a) * l) / 2, 0, { rz: a, flach: true });
        const a2 = a + (a > 0 ? -0.9 : 0.9);
        const mx = -Math.sin(a) * l * 0.6;
        const my = Math.cos(a) * l * 0.6;
        b.teil(zylinder(0.022, 0.032, l * 0.6, 5), farbe, mx - Math.sin(a2) * l * 0.3, my + Math.cos(a2) * l * 0.3, 0, { rz: a2, flach: true });
        b.teil(kugel(0.04, 6, 4), spitze, -Math.sin(a) * l, Math.cos(a) * l, 0);
        b.teil(kugel(0.032, 6, 4), spitze, mx - Math.sin(a2) * l * 0.6, my + Math.cos(a2) * l * 0.6, 0);
      });
  }, s);
}
/** Fächerkoralle (Gorgonie) */
function faecher(b: Bausatz, x: number, y: number, z: number, s = 1, farbe = F.lila, ry = 0) {
  b.mit(x, y, z, ry, () => {
    b.teil(zylinder(0.025, 0.04, 0.18, 5), dunkler(farbe, 0.1), 0, 0.09, 0);
    b.teil(zylinder(0.3, 0.3, 0.025, 9), farbe, 0, 0.42, 0, { rx: Math.PI / 2, sx: 1.1, flach: true });
    for (let i = -2; i <= 2; i++) b.teil(quader(0.014, 0.5, 0.035), dunkler(farbe, 0.1), Math.sin(i * 0.42) * 0.25, 0.17 + Math.cos(i * 0.42) * 0.25, 0, { rz: -i * 0.42, keinSchatten: true });
  }, s);
}
/** Röhrenschwämme */
function roehren(b: Bausatz, x: number, y: number, z: number, s = 1, farbe = F.koralleGelb) {
  b.mit(x, y, z, x * 3 + z, () => {
    for (const [dx, dz, h, r] of [[0, 0, 0.42, 0.07], [0.12, 0.05, 0.3, 0.06], [-0.09, 0.09, 0.24, 0.05], [0.02, -0.12, 0.34, 0.055]] as const) {
      b.teil(zylinder(r, r * 0.78, h, 7), farbe, dx, h / 2, dz, { flach: true });
      b.teil(zylinder(r * 0.7, r * 0.7, 0.012, 7), F.dunkel, dx, h + 0.004, dz, { keinSchatten: true });
    }
  }, s);
}
function anemone(b: Bausatz, x: number, y: number, z: number, s = 1, farbe = F.korallePink) {
  b.mit(x, y, z, 0, () => {
    b.teil(zylinder(0.09, 0.11, 0.12, 8), dunkler(farbe, 0.12), 0, 0.06, 0);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU;
      b.teil(kegel(0.022, 0.2, 4), farbe, Math.cos(a) * 0.09, 0.2, Math.sin(a) * 0.09, { rz: -Math.cos(a) * 0.5, rx: Math.sin(a) * 0.5, flach: true });
    }
    b.teil(kugel(0.05, 6, 4), F.warm, 0, 0.13, 0);
  }, s);
}
function seestern(b: Bausatz, x: number, y: number, z: number, s = 1, farbe = F.koralle, ry = 0) {
  for (let i = 0; i < 5; i++) {
    const a = ry + (i / 5) * TAU;
    b.teil(kegel(0.035 * s, 0.15 * s, 4), farbe, x + Math.cos(a) * 0.07 * s, y + 0.014, z + Math.sin(a) * 0.07 * s, { rz: -Math.PI / 2, ry: -a, sx: 0.4, keinSchatten: true });
  }
  b.teil(kugel(0.03 * s, 6, 4), heller(farbe, 0.08), x, y + 0.02, z, { sy: 0.5, keinSchatten: true });
}
/** kleine Jakobsmuschel am Boden */
function muschel(b: Bausatz, x: number, y: number, z: number, s = 1, farbe = F.muschel, ry = 0) {
  b.mit(x, y, z, ry, () => {
    b.teil(halbkugel(0.12, 10), farbe, 0, 0, 0, { sy: 0.45, sz: 0.85 });
    for (let i = -2; i <= 2; i++) b.teil(quader(0.012, 0.012, 0.19), dunkler(farbe, 0.12), i * 0.04, 0.047 - Math.abs(i) * 0.009, 0, { ry: i * 0.25, keinSchatten: true });
  }, s);
}
const perle = (b: Bausatz, x: number, y: number, z: number, r = 0.06, farbe = F.perlmutt) => b.teil(kugel(r, 10, 8), farbe, x, y, z, { glanz: true });

/** Offene Riesenmuschel mit Perle; `puls` lässt die Perle atmen und leuchten */
function perlmuschel(b: Bausatz, x: number, y: number, z: number, s = 1, o: { farbe?: string; ry?: number; puls?: boolean; licht?: number } = {}) {
  const f = o.farbe ?? F.muschelRosa;
  b.mit(x, y, z, o.ry ?? 0, () => {
    b.teil(halbkugel(0.3, 12), f, 0, 0.15, 0, { rx: Math.PI, sy: 0.45, doppelseitig: true });
    b.teil(zylinder(0.27, 0.2, 0.03, 12), F.perlmutt, 0, 0.1, 0, { glanz: true });
    b.teil(halbkugel(0.3, 12), f, 0, 0.2, -0.24, { rx: -1.05, sy: 0.45, doppelseitig: true });
    for (let i = -3; i <= 3; i++) b.teil(kugel(0.028, 6, 4), F.perlmutt, Math.sin(i * 0.42) * 0.3, 0.15, Math.cos(i * 0.42) * 0.3);
    if (o.puls) {
      pulsierend(b, 0, 0.2, 0, (u) => u.teil(kugel(0.1, 10, 8), F.perlmutt, 0, 0, 0, { glanz: true, leuchten: F.warm }), { von: 0.92, bis: 1.12, tempo: 1.6 });
      b.licht(0, 0.25, 0, o.licht ?? 1.6);
    } else b.teil(kugel(0.1, 10, 8), F.perlmutt, 0, 0.2, 0, { glanz: true });
  }, s);
}

/** Rippen (Meridiane) auf einer Kuppel; `perlen` = Perlenreihen statt Leisten (für gestauchte Kuppeln) */
function rippen(b: Bausatz, x: number, y: number, z: number, r: number, farbe: string, o: { n?: number; sy?: number; dick?: number; perlen?: boolean; sx?: number; sz?: number; glanz?: boolean } = {}) {
  const n = o.n ?? 8;
  const sy = o.sy ?? 1;
  const d = o.dick ?? 0.045;
  const seg = 5;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU;
    for (let j = 0; j < seg; j++) {
      const p = 0.14 + ((j + 0.5) / seg) * (Math.PI / 2 - 0.14);
      const px = x + Math.sin(p) * Math.cos(a) * r * (o.sx ?? 1);
      const py = y + Math.cos(p) * r * sy;
      const pz = z + Math.sin(p) * Math.sin(a) * r * (o.sz ?? 1);
      if (o.perlen) b.teil(kugel(d, 6, 4), farbe, px, py, pz, { glanz: o.glanz });
      else b.teil(quader((r * (Math.PI / 2 - 0.14)) / seg + 0.03, d, d), farbe, px, py, pz, { ry: -a, rz: -Math.atan2(sy * Math.sin(p), Math.cos(p)), glanz: o.glanz });
    }
  }
}
/** Muschelkuppel ('dach'): Halbkugel mit Rippen, Perlenrand und Knauf */
function muschelkuppel(b: Bausatz, x: number, y: number, z: number, r: number, farbe: string, o: { sy?: number; name?: string; rippe?: string; n?: number; knauf?: string | false } = {}) {
  const sy = o.sy ?? 0.85;
  const n = o.n ?? 10;
  const rippe = o.rippe ?? heller(farbe, 0.1);
  b.teil(halbkugel(r, 20), farbe, x, y, z, { sy, name: o.name ?? 'dach' });
  rippen(b, x, y, z, r + 0.012, rippe, { n, sy, dick: 0.04 });
  b.teil(zylinder(r + 0.05, r + 0.07, 0.07, 20), rippe, x, y, z);
  for (let i = 0; i < n; i++) b.teil(kugel(r * 0.05 + 0.02, 6, 4), F.perlmutt, x + Math.cos(((i + 0.5) / n) * TAU) * (r + 0.05), y + 0.05, z + Math.sin(((i + 0.5) / n) * TAU) * (r + 0.05), { glanz: true });
  if (o.knauf !== false) {
    b.teil(zylinder(r * 0.1, r * 0.16, 0.06, 8), rippe, x, y + r * sy, z);
    b.teil(kugel(r * 0.1 + 0.02, 8, 6), o.knauf ?? F.gold, x, y + r * sy + r * 0.1 + 0.03, z, { metall: true });
  }
}
/** Glaskuppel ('dach'): durchsichtig, mit Patina-Streben */
function glaskuppel(b: Bausatz, x: number, y: number, z: number, r: number, o: { name?: string; sy?: number; n?: number } = {}) {
  const sy = o.sy ?? 1;
  b.teil(halbkugel(r, 20), F.glasHell, x, y, z, { sy, name: o.name ?? 'dach', transparent: 0.36, glanz: true });
  rippen(b, x, y, z, r + 0.006, F.patina, { n: o.n ?? 8, sy, dick: 0.035 });
  b.teil(zylinder(r + 0.05, r + 0.07, 0.09, 20), F.patina, x, y, z);
  b.teil(zylinder(r * 0.14, r * 0.2, 0.08, 10), F.patina, x, y + r * sy, z);
  b.teil(kugel(r * 0.07 + 0.02, 8, 6), F.gold, x, y + r * sy + 0.08, z, { metall: true });
}

/** Antike Säule mit Kanneluren, Voluten, Seepocken und Algen */
function saeuleAntik(b: Bausatz, x: number, z: number, h: number, o: { y0?: number; r?: number; bruch?: boolean } = {}) {
  const y0 = o.y0 ?? BODEN;
  const r = o.r ?? 0.1;
  b.teil(kasten(r * 2.8, 0.07, r * 2.8, 0.015), F.marmorAlt, x, y0 + 0.035, z);
  b.teil(zylinder(r * 1.15, r * 1.25, 0.06, 10), F.marmor, x, y0 + 0.1, z);
  b.teil(zylinder(r * 0.88, r, h - 0.3, 10), F.marmor, x, y0 + 0.13 + (h - 0.3) / 2, z);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + 0.3;
    b.teil(quader(0.014, h - 0.36, 0.014), F.marmorAlt, x + Math.cos(a) * r * 0.93, y0 + 0.13 + (h - 0.3) / 2, z + Math.sin(a) * r * 0.93, { keinSchatten: true });
  }
  if (o.bruch) b.teil(zylinder(r * 0.88, r * 0.88, 0.06, 6), F.marmorAlt, x, y0 + h - 0.15, z, { rz: 0.28, flach: true });
  else {
    b.teil(zylinder(r * 1.22, r * 0.9, 0.07, 10), F.marmor, x, y0 + h - 0.14, z);
    b.teil(kasten(r * 2.9, 0.07, r * 2.9, 0.015), F.marmorAlt, x, y0 + h - 0.035, z);
    for (const s of [-1, 1]) b.teil(zylinder(0.045, 0.045, r * 2.7, 8), F.marmor, x + s * r * 1.25, y0 + h - 0.1, z, { rx: Math.PI / 2 });
  }
  for (let i = 0; i < 4; i++) {
    const a = i * 2.4 + x * 3 + z;
    const yy = y0 + 0.3 + ((i * 0.37 + Math.abs(x)) % 1) * Math.max(0.1, h - 0.8);
    b.teil(zylinder(0.012, 0.03, 0.035, 5), F.sandDunkel, x + Math.cos(a) * r * 0.97, yy, z + Math.sin(a) * r * 0.97, { keinSchatten: true });
  }
  b.teil(kugel(r * 0.9, 6, 4), F.tang, x + r * 0.7, y0 + 0.1, z + r * 0.5, { sy: 0.5, flach: true });
}

/** Quallen-Laterne: Patina-Mast, Glaskugel, darin eine leuchtende Qualle, die pulsiert */
function quallenlaterne(b: Bausatz, x: number, y: number, z: number, o: { h?: number; farbe?: string; ry?: number; licht?: number } = {}) {
  const h = o.h ?? 1.3;
  const f = o.farbe ?? F.qualle;
  b.mit(x, y, z, o.ry ?? 0, () => {
    b.teil(zylinder(0.07, 0.1, 0.08, 8), F.marmorAlt, 0, 0.04, 0);
    b.teil(zylinder(0.022, 0.035, h, 6), F.patina, 0, h / 2, 0);
    b.teil(kugel(0.04, 6, 4), F.patina, 0, h, 0);
    b.teil(zylinder(0.016, 0.02, 0.26, 5), F.patina, 0.1, h + 0.06, 0, { rz: -1.0 });
    b.teil(zylinder(0.006, 0.006, 0.1, 4), F.gold, 0.2, h + 0.08, 0);
    b.teil(zylinder(0.06, 0.09, 0.04, 8), F.gold, 0.2, h + 0.05, 0, { metall: true });
    b.teil(kugel(0.15, 10, 8), F.glasHell, 0.2, h - 0.09, 0, { transparent: 0.36, glanz: true, keinSchatten: true });
    b.lebendig(
      0.2,
      h - 0.07,
      0,
      (u) => {
        u.teil(halbkugel(0.085, 10), f, 0, 0, 0, { leuchten: f, sy: 0.8, keinSchatten: true });
        for (let i = 0; i < 4; i++) u.teil(zylinder(0.008, 0.004, 0.1, 4), f, Math.cos(i * 1.57) * 0.04, -0.05, Math.sin(i * 1.57) * 0.04, { leuchten: f, keinSchatten: true });
      },
      (obj, t) => {
        obj.position.y = Math.sin(t * 1.6) * 0.025;
        const k = 1 + Math.sin(t * 3.2) * 0.1;
        obj.scale.set(k, 2 - k, k);
      },
    );
    b.licht(0.2, h - 0.07, 0, o.licht ?? 1.8);
  });
}
/** Frei schwebende Qualle (pulsiert, treibt auf und ab) */
function qualle(b: Bausatz, x: number, y: number, z: number, s = 1, farbe = F.korallePink, o: { licht?: number | false; hub?: number } = {}) {
  b.lebendig(
    x,
    y,
    z,
    (u) => {
      u.teil(halbkugel(0.14 * s, 10), farbe, 0, 0, 0, { leuchten: farbe, transparent: 0.82, sy: 0.75, keinSchatten: true });
      for (let i = 0; i < 5; i++) u.teil(zylinder(0.012 * s, 0.005 * s, 0.3 * s, 4), farbe, Math.cos(i * 1.26) * 0.07 * s, -0.15 * s, Math.sin(i * 1.26) * 0.07 * s, { leuchten: farbe, transparent: 0.82, keinSchatten: true });
    },
    (obj, t) => {
      obj.position.y = Math.sin(t * 0.7) * (o.hub ?? 0.15);
      obj.position.x = Math.sin(t * 0.31) * 0.08;
      const k = 1 + Math.sin(t * 2.8) * 0.12;
      obj.scale.set(k, 2 - k, k);
    },
  );
  if (o.licht !== false) b.licht(x, y, z, o.licht ?? 1.2);
}

/** Fisch mit Nase nach +x (für kreisend/pendler) */
const fisch = (farbe: string, s = 1, zweit?: string) => (u: Bausatz) => {
  u.teil(kugel(0.07 * s, 8, 6), farbe, 0, 0, 0, { sx: 1.7, sz: 0.5, keinSchatten: true });
  u.teil(kegel(0.06 * s, 0.1 * s, 4), zweit ?? farbe, -0.15 * s, 0, 0, { rz: -Math.PI / 2, sz: 0.3, keinSchatten: true });
  u.teil(kegel(0.03 * s, 0.06 * s, 4), zweit ?? farbe, -0.01 * s, 0.07 * s, 0, { sz: 0.3, keinSchatten: true });
};
/** kleiner Schwarm (3 Fische) für kreisend */
const schwarm = (farbe: string, s = 1, zweit?: string) => (u: Bausatz) => {
  fisch(farbe, s, zweit)(u);
  u.mit(-0.26 * s, 0.1 * s, 0.14 * s, 0.1, () => fisch(farbe, s * 0.85, zweit)(u));
  u.mit(-0.2 * s, -0.09 * s, -0.16 * s, -0.1, () => fisch(farbe, s * 0.8, zweit)(u));
};
/** Seepferdchen mit Nase nach +x; Füße (Schwanzspitze) bei y = 0 */
function seepferd(u: Bausatz, farbe: string, s = 1, zweit = F.koralleGelb) {
  u.mit(0, 0, 0, 0, () => {
    u.teil(kugel(0.1, 8, 6), farbe, 0, 0.3, 0, { sy: 1.45, sz: 0.8 });
    u.teil(kugel(0.07, 8, 6), farbe, 0.02, 0.47, 0, { sy: 1.2 });
    u.teil(kugel(0.075, 8, 6), farbe, 0.06, 0.58, 0);
    u.teil(zylinder(0.022, 0.03, 0.12, 6), farbe, 0.16, 0.56, 0, { rz: -Math.PI / 2 - 0.2 });
    for (let i = 0; i < 3; i++) u.teil(kegel(0.02, 0.06, 4), zweit, -0.01 - i * 0.03, 0.66 - i * 0.05, 0, { rz: 0.5 });
    u.teil(kasten(0.02, 0.14, 0.1, 0.01), zweit, -0.11, 0.33, 0, { rz: 0.15 });
    for (const [tx, ty, tr] of [[-0.02, 0.14, 0.07], [0.02, 0.06, 0.055], [0.08, 0.03, 0.042], [0.11, 0.08, 0.03]] as const) u.teil(kugel(tr, 6, 5), farbe, tx, ty, 0);
    for (const q of [-1, 1]) u.teil(kugel(0.016, 5, 4), F.dunkel, 0.1, 0.6, q * 0.055);
    for (let i = 0; i < 3; i++) u.teil(quader(0.012, 0.012, 0.165), zweit, 0.085, 0.22 + i * 0.07, 0, { keinSchatten: true });
  }, s);
}
/** Krabbe, Blick nach +z (läuft seitwärts entlang x) */
function krabbe(u: Bausatz, s = 1, farbe = F.koralle) {
  u.mit(0, 0, 0, 0, () => {
    u.teil(kugel(0.1, 8, 6), farbe, 0, 0.09, 0, { sx: 1.35, sy: 0.6 });
    for (const q of [-1, 1]) {
      u.teil(kugel(0.045, 6, 5), farbe, q * 0.15, 0.13, 0.09, { sy: 0.8 });
      u.teil(kegel(0.02, 0.06, 4), heller(farbe, 0.1), q * 0.15, 0.18, 0.11, { rx: 0.5 });
      u.teil(zylinder(0.008, 0.008, 0.06, 4), farbe, q * 0.045, 0.16, 0.07);
      u.teil(kugel(0.018, 5, 4), F.dunkel, q * 0.045, 0.2, 0.07);
      for (let i = 0; i < 3; i++) u.teil(quader(0.1, 0.014, 0.014), farbe, q * 0.15, 0.05, -0.05 + i * 0.045, { rz: q * -0.5 });
    }
  }, s);
}
/** Krake: wippt und winkt mit den Armen (ein bewegliches Teil) */
function krake(b: Bausatz, x: number, y: number, z: number, s = 1, farbe = F.lila, ry = 0) {
  b.lebendig(
    x,
    y,
    z,
    (u) =>
      u.mit(0, 0, 0, 0, () => {
        u.teil(kugel(0.13, 10, 8), farbe, 0, 0.24, -0.02, { sy: 1.25 });
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * TAU + 0.3;
          u.teil(kegel(0.035, 0.26, 5), farbe, Math.cos(a) * 0.14, 0.07, Math.sin(a) * 0.14, { rz: -Math.cos(a) * 1.15, rx: Math.sin(a) * 1.15 });
        }
        for (const q of [-1, 1]) {
          u.teil(kugel(0.032, 6, 5), F.perlmutt, q * 0.055, 0.24, 0.1);
          u.teil(kugel(0.016, 5, 4), F.dunkel, q * 0.055, 0.24, 0.128);
        }
      }, s),
    (obj, t) => {
      obj.position.y = Math.sin(t * 1.4) * 0.03 * s;
      obj.rotation.y = Math.sin(t * 0.6) * 0.35;
      obj.scale.set(1 + Math.sin(t * 1.4) * 0.05, 1 - Math.sin(t * 1.4) * 0.07, 1 + Math.sin(t * 1.4) * 0.05);
    },
    ry,
  );
}

/** Schatztruhe (offen: Gold und Perlen) */
function truhe(b: Bausatz, x: number, y: number, z: number, ry = 0, s = 1, offen = true) {
  b.mit(x, y, z, ry, () => {
    b.teil(kasten(0.46, 0.24, 0.3, 0.02), F.holz, 0, 0.12, 0);
    for (const sx of [-1, 1]) b.teil(quader(0.045, 0.25, 0.31), F.bronze, sx * 0.17, 0.125, 0, { metall: true });
    b.teil(quader(0.06, 0.07, 0.02), F.gold, 0, 0.17, 0.155, { metall: true });
    if (offen) {
      b.teil(kasten(0.46, 0.1, 0.3, 0.04), F.holzDunkel, 0, 0.36, -0.15, { rx: -1.0 });
      b.teil(kasten(0.4, 0.06, 0.24, 0.02), F.gold, 0, 0.245, 0, { metall: true });
      for (const [px, pz] of [[-0.1, 0.03], [0.06, -0.04], [0.13, 0.05]] as const) b.teil(kugel(0.035, 8, 6), F.perlmutt, px, 0.29, pz, { glanz: true });
    } else b.teil(kasten(0.46, 0.1, 0.3, 0.04), F.holzDunkel, 0, 0.27, 0);
  }, s);
}
/** Amphore (stehend oder liegend, Hals nach +x) */
function amphore(b: Bausatz, x: number, y: number, z: number, s = 1, o: { farbe?: string; liegend?: boolean; ry?: number } = {}) {
  const f = o.farbe ?? F.bronze;
  b.mit(x, y, z, o.ry ?? 0, () => {
    if (o.liegend) {
      b.teil(kugel(0.13, 8, 6), f, 0, 0.12, 0, { sx: 1.4 });
      b.teil(zylinder(0.05, 0.065, 0.14, 8), f, 0.22, 0.12, 0, { rz: -Math.PI / 2 });
      b.teil(zylinder(0.075, 0.055, 0.03, 8), dunkler(f, 0.1), 0.3, 0.12, 0, { rz: -Math.PI / 2 });
      b.teil(zylinder(0.045, 0.045, 0.012, 8), F.dunkel, 0.318, 0.12, 0, { rz: -Math.PI / 2 });
      return;
    }
    b.teil(zylinder(0.06, 0.035, 0.08, 8), f, 0, 0.04, 0);
    b.teil(kugel(0.13, 8, 6), f, 0, 0.22, 0, { sy: 1.3 });
    b.teil(zylinder(0.05, 0.065, 0.14, 8), f, 0, 0.44, 0);
    b.teil(zylinder(0.075, 0.055, 0.03, 8), dunkler(f, 0.1), 0, 0.52, 0);
    for (const q of [-1, 1]) b.teil(torus(0.05, 0.013), dunkler(f, 0.1), q * 0.09, 0.42, 0);
  }, s);
}
/** Dreizack (Fuß des Schafts bei y) */
function dreizack(b: Bausatz, x: number, y: number, z: number, h = 0.7, farbe = F.gold, o: { rz?: number; ry?: number } = {}) {
  b.mit(x, y, z, o.ry ?? 0, () => {
    const rz = o.rz ?? 0;
    const p = (l: number, q = 0) => [-Math.sin(rz) * l + Math.cos(rz) * q, Math.cos(rz) * l + Math.sin(rz) * q] as const;
    const [sx, sy] = p(h / 2);
    b.teil(zylinder(0.018, 0.018, h, 6), farbe, sx, sy, 0, { rz, metall: true });
    const [qx, qy] = p(h * 0.72);
    b.teil(quader(0.24, 0.028, 0.028), farbe, qx, qy, 0, { rz, metall: true });
    for (const q of [-0.105, 0, 0.105]) {
      const [zx, zy] = p(h * (q ? 0.84 : 0.9), q);
      b.teil(kegel(0.026, h * (q ? 0.26 : 0.38), 5), farbe, zx, zy, 0, { rz, metall: true });
    }
  });
}
/** Zahnrad mit Achse entlang z (für drehend) */
const zahnrad = (r: number, farbe = F.bronze) => (u: Bausatz) => {
  u.teil(zylinder(r, r, 0.05, 12), farbe, 0, 0, 0, { rx: Math.PI / 2, metall: true });
  for (let i = 0; i < 8; i++) u.teil(quader(r * 0.34, r * 0.3, 0.05), farbe, Math.cos((i / 8) * TAU) * r * 1.08, Math.sin((i / 8) * TAU) * r * 1.08, 0, { rz: (i / 8) * TAU, metall: true });
  u.teil(zylinder(r * 0.3, r * 0.3, 0.07, 8), F.gold, 0, 0, 0, { rx: Math.PI / 2, metall: true });
};
/** Propeller mit Achse entlang x (für drehend, achse 'x') */
const propeller = (r: number, farbe = F.gold) => (u: Bausatz) => {
  u.teil(kugel(r * 0.25, 6, 5), farbe, 0, 0, 0, { metall: true });
  for (let i = 0; i < 3; i++) u.teil(kasten(0.025, r, r * 0.42, 0.01), farbe, 0, Math.cos((i / 3) * TAU) * r * 0.55, Math.sin((i / 3) * TAU) * r * 0.55, { rx: (i / 3) * TAU, metall: true });
};
/** Wimpel am Mast (weht) */
function wimpel(b: Bausatz, x: number, y: number, z: number, farbe: string, h = 0.5) {
  b.teil(zylinder(0.012, 0.016, h, 5), F.gold, x, y + h / 2, z, { metall: true });
  wehend(b, x, y + h - 0.02, z, (u) => {
    u.teil(quader(0.26, 0.13, 0.012), farbe, 0.14, -0.07, 0);
    u.teil(quader(0.1, 0.07, 0.012), farbe, 0.3, -0.07, 0);
  }, { achse: 'y', staerke: 0.35, tempo: 1.3 });
}
/** Banner an einer Stange (hängt, wogt) */
function banner(b: Bausatz, x: number, y: number, z: number, farbe: string, o: { h?: number; w?: number; ry?: number; zweit?: string } = {}) {
  const h = o.h ?? 0.75;
  const w = o.w ?? 0.3;
  b.mit(x, y, z, o.ry ?? 0, () => {
    b.teil(quader(w + 0.1, 0.035, 0.035), F.gold, 0, 0, 0.03, { metall: true });
    wehend(b, 0, 0, 0.03, (u) => {
      u.teil(quader(w, h, 0.014), farbe, 0, -h / 2, 0);
      u.teil(quader(w, 0.07, 0.018), o.zweit ?? F.gold, 0, -h + 0.03, 0);
      u.teil(zylinder(w * 0.24, w * 0.24, 0.02, 8), o.zweit ?? F.gold, 0, -h * 0.42, 0, { rx: Math.PI / 2 });
    }, { staerke: 0.07, tempo: 1.1 });
  });
}
/** Schild auf zwei Pfosten (Hausname, „IM BAU“) */
function pfostenschild(b: Bausatz, text: string, x: number, z: number, ry = 0, w = 0.9) {
  b.mit(x, BODEN, z, ry, () => {
    for (const s of [-1, 1]) b.teil(zylinder(0.022, 0.03, 0.62, 6), F.patina, s * (w / 2 - 0.08), 0.31, -0.02);
    schild(b, text, 0, 0.52, 0, 0, w, 0.24, SCHILD);
    muschel(b, 0, 0.67, 0, 0.7, F.muschelRosa);
  });
}

// ---- Gebäude --------------------------------------------------------------------------------------------

/** Rathaus = Palast des Meereskönigs: Rotunde mit großer Perlmutt-Muschelkuppel, Säulenhalle, zwei Türme */
const rathaus: Bauer = (b) => {
  platz(b, F.marmorAlt, F.marmorDunkel);
  // Mosaik-Rosette vor der Treppe
  b.teil(scheibe(0.46, 18), F.tuerkis, 0, BODEN + 0.012, 1.78, { keinSchatten: true });
  b.teil(scheibe(0.33, 18), F.perlmutt, 0, BODEN + 0.016, 1.78, { keinSchatten: true });
  b.teil(scheibe(0.16, 12), F.gold, 0, BODEN + 0.02, 1.78, { keinSchatten: true });
  const mz = -0.45;
  // Stufenpodest
  b.teil(kasten(4.0, 0.12, 3.3, 0.03), F.marmor, 0, BODEN + 0.06, mz + 0.1);
  b.teil(kasten(3.7, 0.12, 3.0, 0.03), F.marmorAlt, 0, BODEN + 0.18, mz + 0.05);
  b.teil(kasten(1.5, 0.08, 0.3, 0.02), F.marmor, 0, BODEN + 0.04, 1.42);
  const y0 = BODEN + 0.24;
  // Rotunde
  b.teil(zylinder(1.3, 1.36, 1.75, 20), F.marmor, 0, y0 + 0.875, mz);
  b.teil(zylinder(1.42, 1.42, 0.14, 20), F.marmorAlt, 0, y0 + 0.07, mz);
  b.teil(zylinder(1.44, 1.34, 0.12, 20), F.marmorAlt, 0, y0 + 1.75, mz);
  b.teil(zylinder(1.335, 1.34, 0.06, 20), F.gold, 0, y0 + 1.55, mz, { metall: true });
  for (const a of [-2.3, -1.55, -0.8, 0.8, 1.55, 2.3]) {
    fenster(b, Math.sin(a) * 1.33, y0 + 0.9, mz + Math.cos(a) * 1.33, a, { w: 0.3, h: 0.62, bogen: true, rahmen: F.gold });
    b.teil(kasten(0.1, 1.5, 0.1, 0.02), F.marmorAlt, Math.sin(a + 0.38) * 1.36, y0 + 0.85, mz + Math.cos(a + 0.38) * 1.36);
  }
  // Tambour mit Bullaugen, darüber die Muschelkuppel
  b.teil(zylinder(1.12, 1.22, 0.5, 20), F.perlmutt, 0, y0 + 2.06, mz);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + Math.PI / 8;
    fenster(b, Math.sin(a) * 1.165, y0 + 2.08, mz + Math.cos(a) * 1.165, a, { rund: true, w: 0.24, rahmen: F.gold });
  }
  muschelkuppel(b, 0, y0 + 2.31, mz, 1.3, F.perlmutt, { sy: 0.8, rippe: F.gold, n: 12, knauf: false });
  b.teil(zylinder(0.16, 0.24, 0.14, 10), F.gold, 0, y0 + 3.38, mz, { metall: true });
  perle(b, 0, y0 + 3.56, mz, 0.15);
  dreizack(b, 0, y0 + 3.66, mz, 0.75);
  // Säulenhalle mit Giebel
  const pz = 1.0;
  for (const fx of [-1.05, -0.4, 0.4, 1.05]) saeuleAntik(b, fx, pz, 1.55, { y0 });
  b.teil(kasten(2.6, 0.16, 0.5, 0.02), F.marmor, 0, y0 + 1.63, pz - 0.05);
  b.teil(kasten(2.7, 0.05, 0.58, 0.015), F.gold, 0, y0 + 1.735, pz - 0.05, { metall: true });
  b.teil(giebel(2.7, 0.55, 0.5), F.marmor, 0, y0 + 1.76, pz - 0.05);
  b.teil(kasten(2.5, 0.1, 0.9, 0.02), F.marmorAlt, 0, y0 + 1.66, pz - 0.5);
  b.teil(halbkugel(0.2, 10), F.gold, 0, y0 + 1.84, pz + 0.2, { sz: 0.3, metall: true });
  for (let i = -2; i <= 2; i++) b.teil(quader(0.016, 0.18, 0.02), F.bronze, Math.sin(i * 0.45) * 0.09, y0 + 1.86 + Math.cos(i * 0.45) * 0.08, pz + 0.26, { rz: -i * 0.45, keinSchatten: true });
  schild(b, 'PALAST', 0, y0 + 1.63, pz + 0.21, 0, 0.9, 0.13, SCHILD);
  tuer(b, 0, mz + 1.31, 0, F.tuerkisDunkel, { w: 0.6, h: 1.0, rahmen: F.gold, bogen: true, beschlag: F.gold, y0, stufe: F.marmor });
  banner(b, -0.72, y0 + 1.5, pz + 0.04, F.tuerkis);
  banner(b, 0.72, y0 + 1.5, pz + 0.04, F.tuerkis);
  // Türme mit kleinen Muschelkuppeln und Wimpeln
  for (const s of [-1, 1]) {
    const tx = s * 1.78;
    const tz = mz - 0.55;
    b.teil(zylinder(0.4, 0.46, 2.9, 12), F.marmor, tx, BODEN + 1.45, tz);
    for (const yy of [0.95, 1.85, 2.75]) b.teil(zylinder(0.45, 0.45, 0.06, 12), F.marmorAlt, tx, BODEN + yy, tz);
    fenster(b, tx, BODEN + 2.3, tz + 0.42, 0, { rund: true, w: 0.22, rahmen: F.gold });
    fenster(b, tx, BODEN + 1.4, tz + 0.44, 0, { w: 0.2, h: 0.42, bogen: true, rahmen: F.gold });
    muschelkuppel(b, tx, BODEN + 2.9, tz, 0.5, F.tuerkis, { sy: 1.15, name: 'dach2', n: 6, rippe: F.perlmutt });
    wimpel(b, tx, BODEN + 3.55, tz, s < 0 ? F.koralle : F.lila, 0.5);
    koralle(b, tx + s * 0.1, BODEN, tz + 0.75, 0.9, s < 0 ? F.korallePink : F.koralleGelb, s);
  }
  // Perlen auf Sockeln, Laternen, Amphoren, Bewuchs
  for (const s of [-1, 1]) {
    b.teil(kasten(0.3, 0.42, 0.3, 0.03), F.marmor, s * 1.5, y0 + 0.21, 0.85);
    b.teil(zylinder(0.13, 0.16, 0.05, 10), F.gold, s * 1.5, y0 + 0.44, 0.85, { metall: true });
    perle(b, s * 1.5, y0 + 0.6, 0.85, 0.15);
    quallenlaterne(b, s * 1.9, BODEN, 1.5, { ry: s > 0 ? Math.PI : 0, h: 1.35 });
  }
  amphore(b, -2.05, BODEN, 0.75, 1.1);
  amphore(b, -1.85, BODEN, 1.05, 0.8, { liegend: true, ry: 0.6 });
  faecher(b, 2.1, BODEN, 0.7, 0.9, F.lila, -0.3);
  anemone(b, 2.05, BODEN, 1.05, 0.9);
  seestern(b, -1.2, BODEN + 0.24, 1.2, 1, F.koralle, 0.4);
  muschel(b, 1.15, y0, 1.1, 0.9, F.muschelRosa, 0.5);
  tang(b, -2.2, BODEN, -2.05, { h: 2.2 });
  tang(b, 2.2, BODEN, -2.1, { h: 1.8 });
  seegras(b, -2.2, BODEN, -1.5, { fest: true });
  kreisend(b, 0, y0 + 3.0, mz, 1.8, schwarm(F.koralleGelb, 1.1, F.koralle), { tempo: 0.5, hub: 0.12 });
  blasen(b, 0.55, y0 + 3.15, mz - 0.3, { h: 1.6, s: 1.3 });
  return { rauch: [V(0.55, y0 + 3.2, mz - 0.3)], hoehe: 5.0, anker: { fahne: [2.15, BODEN, 2.05] } };
};

/** Uni = Akademie: drei Glaskuppeln; unter der großen dreht sich ein Planetarium, draußen lehrt ein Krake an der Tafel */
const uni: Bauer = (b) => {
  platz(b, F.sand);
  weg(b, 1.2);
  const mz = -0.85;
  b.teil(kasten(4.2, 0.14, 3.3, 0.04), F.marmorAlt, 0, BODEN + 0.07, -0.5);
  const y0 = BODEN + 0.14;
  // Hauptrotunde
  b.teil(zylinder(1.2, 1.26, 1.35, 20), F.marmor, 0, y0 + 0.675, mz);
  b.teil(zylinder(1.31, 1.31, 0.12, 20), F.marmorAlt, 0, y0 + 0.06, mz);
  b.teil(zylinder(1.225, 1.23, 0.06, 20), F.gold, 0, y0 + 1.18, mz, { metall: true });
  for (const a of [-2.2, -1.6, -1.0, 1.0, 1.6, 2.2]) fenster(b, Math.sin(a) * 1.23, y0 + 0.72, mz + Math.cos(a) * 1.23, a, { rund: true, w: 0.32, rahmen: F.gold });
  glaskuppel(b, 0, y0 + 1.35, mz, 1.22, { sy: 1.05, n: 10 });
  // innen: Mosaikboden, Bücherregale im Kreis, Planetarium
  b.teil(zylinder(1.1, 1.1, 0.04, 16), F.tuerkisDunkel, 0, y0 + 1.37, mz);
  for (let i = 0; i < 5; i++) {
    const a = Math.PI + (i - 2) * 0.55;
    b.mit(Math.sin(a) * 0.92, y0 + 1.39, mz + Math.cos(a) * 0.92, a + Math.PI, () => {
      b.teil(kasten(0.42, 0.5, 0.12, 0.015), F.holz, 0, 0.25, 0);
      for (let r = 0; r < 2; r++) for (let k = 0; k < 4; k++) b.teil(quader(0.07, 0.16, 0.03), BUNT[(i + r + k) % BUNT.length]!, -0.135 + k * 0.09, 0.14 + r * 0.22, 0.065);
    });
  }
  b.teil(zylinder(0.025, 0.07, 0.62, 6), F.patina, 0, y0 + 1.7, mz);
  drehend(b, 0, y0 + 2.08, mz, (u) => {
    u.teil(kugel(0.17, 10, 8), F.gold, 0, 0, 0, { metall: true });
    u.teil(torus(0.42, 0.012), F.gold, 0, 0, 0, { rx: Math.PI / 2, metall: true });
    u.teil(torus(0.64, 0.01), F.gold, 0, 0, 0, { rx: Math.PI / 2 + 0.28, metall: true });
    u.teil(kugel(0.07, 8, 6), F.koralle, 0.42, 0, 0);
    u.teil(kugel(0.09, 8, 6), F.tuerkis, -0.62, 0.03, 0.14);
    u.teil(kugel(0.05, 8, 6), F.koralle, 0.1, -0.16, -0.6);
  }, { achse: 'y', tempo: 0.45 });
  kreisend(b, 0, y0 + 1.75, mz, 0.9, schwarm(F.koralleGelb, 0.75, F.koralle), { tempo: -0.65, hub: 0.1 });
  // Seitenkuppeln: Hörsaal (links) und Labor (rechts)
  for (const s of [-1, 1]) {
    const dx = s * 1.5;
    const dz = 0.5;
    b.teil(zylinder(0.68, 0.72, 0.8, 16), F.marmor, dx, y0 + 0.4, dz);
    b.teil(zylinder(0.75, 0.75, 0.09, 16), F.marmorAlt, dx, y0 + 0.045, dz);
    for (const a of [-1.0, 0, 1.0]) fenster(b, dx + Math.sin(a * s + (s > 0 ? 0.5 : -0.5)) * 0.705, y0 + 0.45, dz + Math.cos(a * s + (s > 0 ? 0.5 : -0.5)) * 0.705, a * s + (s > 0 ? 0.5 : -0.5), { rund: true, w: 0.24, rahmen: F.gold });
    glaskuppel(b, dx, y0 + 0.8, dz, 0.7, { name: 'dach2', n: 6 });
    b.teil(zylinder(0.6, 0.6, 0.03, 12), F.tuerkisDunkel, dx, y0 + 0.82, dz);
    // Verbindungsgang zur Rotunde
    b.teil(kasten(0.5, 0.7, 0.5, 0.05), F.marmor, s * 0.95, y0 + 0.35, 0.02, { ry: s * 0.6 });
    b.teil(zylinder(0.25, 0.25, 0.52, 10), F.patina, s * 0.95, y0 + 0.7, 0.02, { rz: Math.PI / 2, ry: Math.atan2(1.35, -s * 1.5) });
    if (s < 0) {
      for (let r = 0; r < 3; r++) b.teil(kasten(0.62 - r * 0.1, 0.07, 0.1, 0.02), F.muschel, dx, y0 + 0.88 + r * 0.07, dz + 0.22 - r * 0.2);
      b.teil(kasten(0.16, 0.22, 0.12, 0.02), F.holz, dx, y0 + 0.95, dz + 0.42);
    } else {
      tang(b, dx - 0.2, y0 + 0.83, dz - 0.1, { h: 0.5, fest: true });
      b.teil(kasten(0.4, 0.2, 0.2, 0.02), F.holz, dx + 0.1, y0 + 0.93, dz + 0.2);
      b.teil(kugel(0.07, 8, 6), F.qualle, dx + 0.05, y0 + 1.1, dz + 0.2, { leuchten: F.qualle });
      b.teil(kugel(0.05, 8, 6), F.korallePink, dx + 0.22, y0 + 1.08, dz + 0.2, { glanz: true });
    }
  }
  // Portal
  for (const s of [-1, 1]) saeuleAntik(b, s * 0.5, 0.62, 1.3, { y0 });
  b.teil(kasten(1.4, 0.14, 0.4, 0.02), F.marmor, 0, y0 + 1.37, 0.55);
  b.teil(giebel(1.4, 0.36, 0.36), F.marmor, 0, y0 + 1.44, 0.55);
  b.teil(kugel(0.07, 8, 6), F.gold, 0, y0 + 1.58, 0.74, { metall: true });
  schild(b, 'AKADEMIE', 0, y0 + 1.37, 0.76, 0, 1.1, 0.13, SCHILD);
  tuer(b, 0, mz + 1.2, 0, F.tuerkisDunkel, { w: 0.56, h: 0.95, rahmen: F.gold, bogen: true, beschlag: F.gold, y0, stufe: F.marmor });
  // Freiluft-Unterricht: Tafel mit Formeln, Krake als Professor, Sitzsteine
  b.mit(-1.2, BODEN, 1.62, 0.25, () => {
    for (const s of [-1, 1]) b.teil(zylinder(0.02, 0.028, 0.95, 5), F.holz, s * 0.36, 0.47, -0.03, { rx: -0.08 });
    b.teil(kasten(0.86, 0.56, 0.05, 0.02), F.holz, 0, 0.66, 0);
    b.teil(quader(0.78, 0.48, 0.02), F.tief, 0, 0.66, 0.025);
    for (const [lx, ly, lw] of [[-0.18, 0.8, 0.3], [0.1, 0.72, 0.42], [-0.1, 0.63, 0.36], [0.16, 0.54, 0.2]] as const) b.teil(quader(lw, 0.025, 0.012), F.perlmutt, lx, ly, 0.04, { keinSchatten: true });
    b.teil(torus(0.07, 0.012), F.koralleGelb, 0.25, 0.83, 0.04);
  });
  krake(b, -0.55, BODEN, 1.55, 1.0, F.lila, 0.3);
  for (const [sx, sz] of [[-1.95, 1.7], [-2.1, 1.25]] as const) {
    b.teil(zylinder(0.05, 0.07, 0.16, 6), F.korallePink, sx, BODEN + 0.08, sz);
    b.teil(halbkugel(0.15, 10), F.korallePink, sx, BODEN + 0.15, sz, { sy: 0.5 });
  }
  // Globus und Schriftrollen rechts
  b.teil(zylinder(0.1, 0.14, 0.4, 8), F.marmor, 1.05, BODEN + 0.2, 1.62);
  drehend(b, 1.05, BODEN + 0.62, 1.62, (u) => {
    u.teil(kugel(0.19, 12, 8), F.tuerkis, 0, 0, 0, { glanz: true });
    for (const [gx, gy, gz] of [[0.14, 0.06, 0.1], [-0.1, -0.06, 0.14], [-0.08, 0.1, -0.13], [0.1, -0.1, -0.11]] as const) u.teil(kugel(0.07, 6, 4), F.tangHell, gx, gy, gz, { flach: true });
  }, { achse: 'y', tempo: 0.5 });
  b.teil(torus(0.22, 0.012), F.gold, 1.05, BODEN + 0.62, 1.62, { metall: true });
  quallenlaterne(b, 2.0, BODEN, 1.6, { ry: Math.PI, h: 1.2 });
  koralle(b, 2.15, BODEN, -1.9, 1.1, F.koralleGelb, 1);
  roehren(b, -2.15, BODEN, -0.2, 1, F.koralleGelb);
  tang(b, -2.2, BODEN, -1.9, { h: 2.0 });
  tang(b, 1.95, BODEN, -0.45, { h: 1.3, fest: true });
  seestern(b, 0.75, BODEN, 1.9, 0.9, F.koralle);
  blasen(b, 0, y0 + 2.75, mz, { h: 1.5, s: 1.3 });
  return { rauch: [V(0, y0 + 2.8, mz)], hoehe: 3.8 };
};

/** gewundenes Schneckenhaus als Turmspitze (Ringe heißen 'dach'/'dach2') */
function schneckenturm(b: Bausatz, x: number, y: number, z: number, r: number, stufen: number, f1: string, f2: string, o: { stufe?: number; fenster?: boolean } = {}) {
  const th = o.stufe ?? 0.42;
  let yy = y;
  for (let i = 0; i < stufen; i++) {
    const ri = r * (1 - (i / stufen) * 0.78);
    const dx = Math.cos(i * 1.15) * r * 0.045;
    const dz = Math.sin(i * 1.15) * r * 0.045;
    b.teil(kugel(ri, 14, 8), i % 2 ? f2 : f1, x + dx, yy + th * 0.45, z + dz, { sy: (th * 0.72) / ri, name: i % 2 ? 'dach2' : 'dach' });
    b.teil(zylinder(ri * 0.86, ri * 0.92, 0.05, 14), F.perlmutt, x + dx, yy + th * 0.94, z + dz, { glanz: true });
    if (o.fenster && i < stufen - 2 && i % 2 === 0) fenster(b, x + dx + Math.sin(i * 0.9 - 0.5) * ri * 0.97, yy + th * 0.45, z + dz + Math.cos(i * 0.9 - 0.5) * ri * 0.97, i * 0.9 - 0.5, { rund: true, w: 0.2, rahmen: F.gold });
    yy += th * 0.9;
  }
  b.teil(kegel(r * 0.2, r * 0.5, 8), f1, x, yy + r * 0.2, z, { name: 'dach' });
  b.teil(kugel(0.06, 8, 6), F.gold, x, yy + r * 0.47, z, { metall: true });
  return yy + r * 0.5;
}

/** Bibliothek = Archiv der Schriftmuscheln: Schneckenturm, Rollenhalle mit Regalnischen, die Wissensperle */
const bibliothek: Bauer = (b) => {
  platz(b, F.sand);
  weg(b, 0.75, -0.55);
  const tx = -0.6;
  const tz = -0.6;
  // Turm
  b.teil(zylinder(1.12, 1.2, 1.3, 18), F.marmor, tx, BODEN + 0.65, tz);
  b.teil(zylinder(1.26, 1.26, 0.16, 18), F.marmorAlt, tx, BODEN + 0.08, tz);
  b.teil(zylinder(1.22, 1.14, 0.1, 18), F.marmorAlt, tx, BODEN + 1.3, tz);
  for (const a of [-1.7, -0.85, 0.85, 2.6]) fenster(b, tx + Math.sin(a) * 1.15, BODEN + 0.78, tz + Math.cos(a) * 1.15, a, { w: 0.26, h: 0.52, bogen: true, rahmen: F.gold });
  const spitze = schneckenturm(b, tx, BODEN + 1.32, tz, 1.16, 7, F.muschel, F.koralleGelb, { fenster: true });
  tuer(b, tx, tz + 1.15, 0, F.holz, { w: 0.5, h: 0.88, rahmen: F.gold, bogen: true, beschlag: F.gold, stufe: F.marmorAlt });
  schild(b, 'ARCHIV', tx, BODEN + 1.3, tz + 1.2, 0, 0.8, 0.16, SCHILD);
  // Rollenhalle
  const hx = 1.2;
  const hz = -0.55;
  b.teil(kasten(1.75, 1.2, 1.6, 0.05), F.muschel, hx, BODEN + 0.6, hz);
  b.teil(kasten(1.85, 0.18, 1.7, 0.03), F.marmorAlt, hx, BODEN + 0.09, hz);
  b.teil(kasten(1.95, 0.12, 1.8, 0.03), F.tuerkis, hx, BODEN + 1.24, hz, { name: 'dach2' });
  b.teil(kasten(1.8, 0.05, 1.65, 0.02), F.perlmutt, hx, BODEN + 1.32, hz);
  // Regalnische: Schriftrollen und Perlen
  b.teil(kasten(1.4, 0.82, 0.08, 0.02), F.gold, hx, BODEN + 0.62, hz + 0.78);
  b.teil(quader(1.3, 0.72, 0.04), F.dunkel, hx, BODEN + 0.62, hz + 0.81);
  for (let r = 0; r < 3; r++) {
    b.teil(quader(1.3, 0.03, 0.09), F.holz, hx, BODEN + 0.3 + r * 0.24, hz + 0.84);
    for (let k = 0; k < 7; k++) {
      const px = hx - 0.54 + k * 0.18;
      if ((k + r) % 4 === 3) perle(b, px, BODEN + 0.38 + r * 0.24, hz + 0.86, 0.055, (k + r) % 3 ? F.perlmutt : F.korallePink);
      else {
        b.teil(zylinder(0.055, 0.055, 0.08, 8), (k + r) % 3 ? F.muschel : F.sandHell, px, BODEN + 0.375 + r * 0.24, hz + 0.86, { rx: Math.PI / 2 });
        b.teil(zylinder(0.02, 0.02, 0.09, 6), (k * 2 + r) % 3 ? F.koralle : F.tuerkis, px, BODEN + 0.375 + r * 0.24, hz + 0.865, { rx: Math.PI / 2 });
      }
    }
  }
  for (const s of [-1, 1]) fenster(b, hx + 0.88 * (s > 0 ? 1 : 0) + (s < 0 ? 0 : 0), BODEN + 0.7, hz + (s > 0 ? 0 : -0.81), s > 0 ? Math.PI / 2 : Math.PI, { w: 0.3, h: 0.5, bogen: true, rahmen: F.gold });
  // die Wissensperle in der Riesenmuschel auf dem Dach
  perlmuschel(b, hx, BODEN + 1.34, hz - 0.1, 1.9, { puls: true, licht: 2.2 });
  // Lesepult, Rollenständer, Steintafeln, Bibliothekar (Seepferdchen)
  b.mit(0.35, BODEN, 1.25, -0.3, () => {
    b.teil(zylinder(0.05, 0.09, 0.5, 8), F.marmor, 0, 0.25, 0);
    b.teil(kasten(0.4, 0.04, 0.3, 0.01), F.muschelRosa, 0, 0.54, 0, { rx: 0.4 });
    b.teil(kasten(0.3, 0.02, 0.22, 0.005), F.perlmutt, 0, 0.565, 0.01, { rx: 0.4 });
    for (let i = 0; i < 3; i++) b.teil(quader(0.2, 0.012, 0.012), F.tief, 0, 0.6 - i * 0.022, -0.045 + i * 0.05, { keinSchatten: true });
  });
  b.mit(1.5, BODEN, 1.3, 0.2, () => {
    for (const s of [-1, 1]) {
      b.teil(quader(0.04, 0.7, 0.04), F.holz, s * 0.28, 0.3, 0, { rz: s * 0.5 });
      b.teil(quader(0.04, 0.7, 0.04), F.holz, s * 0.28, 0.3, 0, { rz: -s * 0.5 });
    }
    for (let i = 0; i < 5; i++) {
      b.teil(zylinder(0.055, 0.055, 0.62, 8), i % 2 ? F.muschel : F.sandHell, 0, 0.36 + Math.floor(i / 3) * 0.1, -0.11 + (i % 3) * 0.11 + Math.floor(i / 3) * 0.055, { rz: Math.PI / 2 });
      b.teil(zylinder(0.058, 0.058, 0.06, 8), i % 2 ? F.koralle : F.tuerkis, 0, 0.36 + Math.floor(i / 3) * 0.1, -0.11 + (i % 3) * 0.11 + Math.floor(i / 3) * 0.055, { rz: Math.PI / 2 });
    }
  });
  for (let i = 0; i < 4; i++) b.teil(kasten(0.26, 0.045, 0.2, 0.01), i % 2 ? F.marmorAlt : F.marmor, 0.92, BODEN + 0.025 + i * 0.045, 1.7, { ry: i * 0.35 });
  wippend(b, -0.1, BODEN + 0.5, 0.95, (u) => {
    seepferd(u, F.koralleGelb, 0.9, F.koralle);
    u.teil(zylinder(0.035, 0.035, 0.2, 6), F.muschel, 0.17, 0.3, 0, { rx: Math.PI / 2 });
    for (const q of [-1, 1]) u.teil(torus(0.035, 0.008), F.gold, 0.1, 0.545, q * 0.055, { ry: Math.PI / 2 });
  }, { hub: 0.07, tempo: 1.1, schaukel: 0.08, ry: -0.6 });
  quallenlaterne(b, -2.05, BODEN, 1.5, { h: 1.25 });
  tang(b, 2.25, BODEN, 0.6, { h: 1.7 });
  tang(b, -2.2, BODEN, -1.95, { h: 2.3 });
  faecher(b, 2.2, BODEN, 1.2, 0.8, F.korallePink, -0.4);
  anemone(b, -1.9, BODEN, 0.85, 0.8, F.lila);
  muschel(b, -1.35, BODEN, 1.55, 1, F.muschelRosa, 0.8);
  blasen(b, tx, spitze, tz, { h: 1.4 });
  kreisend(b, tx, BODEN + 3.3, tz, 1.25, schwarm(F.tuerkis, 0.9, F.perlmutt), { tempo: 0.55 });
  return { rauch: [V(tx, spitze + 0.1, tz)], hoehe: spitze + 0.3 };
};

/** Flasche mit Brief (liegend entlang x oder stehend) */
function flasche(b: Bausatz, x: number, y: number, z: number, s = 1, farbe = F.tuerkis, stehend = true) {
  b.mit(x, y, z, 0, () => {
    if (stehend) {
      b.teil(zylinder(0.05, 0.05, 0.14, 8), farbe, 0, 0.07, 0, { glanz: true });
      b.teil(zylinder(0.02, 0.045, 0.07, 8), farbe, 0, 0.175, 0, { glanz: true });
      b.teil(zylinder(0.022, 0.022, 0.03, 6), F.holz, 0, 0.22, 0);
    } else {
      b.teil(zylinder(0.05, 0.05, 0.14, 8), farbe, 0, 0.05, 0, { rz: Math.PI / 2, glanz: true });
      b.teil(zylinder(0.02, 0.045, 0.07, 8), farbe, 0.105, 0.05, 0, { rz: -Math.PI / 2, glanz: true });
      b.teil(zylinder(0.022, 0.022, 0.03, 6), F.holz, 0.15, 0.05, 0, { rz: Math.PI / 2 });
    }
  }, s);
}

/** Post = Flaschenpost-Station: Rohrpost für Flaschen, Seepferdchen-Stall, große Flasche auf dem Dach */
const post: Bauer = (b) => {
  platz(b, F.sand);
  weg(b, 0.6, -1.0);
  const px = -0.5;
  const pz = -0.5;
  // Stationshaus mit gewölbtem Muscheldach
  b.teil(kasten(2.4, 1.2, 1.8, 0.06), F.marmor, px, BODEN + 0.6, pz);
  b.teil(kasten(2.5, 0.18, 1.9, 0.03), F.marmorAlt, px, BODEN + 0.09, pz);
  b.teil(kasten(2.52, 0.1, 1.92, 0.03), F.gold, px, BODEN + 1.2, pz);
  b.teil(halbkugel(1.32, 20), F.koralleGelb, px, BODEN + 1.25, pz, { sy: 0.6, sz: 0.76, name: 'dach' });
  rippen(b, px, BODEN + 1.25, pz, 1.335, F.perlmutt, { n: 10, sy: 0.6, sz: 0.76, perlen: true, dick: 0.04, glanz: true });
  // die große Flaschenpost auf dem Dach
  b.mit(px - 0.1, BODEN + 2.0, pz, 0.25, () => {
    b.teil(kasten(0.5, 0.1, 0.3, 0.03), F.marmorAlt, 0, 0.05, 0);
    b.teil(zylinder(0.2, 0.2, 0.62, 10), F.glasHell, 0, 0.3, 0, { rz: Math.PI / 2 - 0.2, transparent: 0.36, glanz: true });
    b.teil(zylinder(0.08, 0.19, 0.24, 10), F.glasHell, 0.4, 0.385, 0, { rz: -Math.PI / 2 - 0.2, transparent: 0.36, glanz: true });
    b.teil(zylinder(0.09, 0.08, 0.1, 8), F.holz, 0.55, 0.415, 0, { rz: Math.PI / 2 - 0.2 });
    b.teil(zylinder(0.09, 0.09, 0.4, 8), F.muschel, -0.02, 0.3, 0, { rz: Math.PI / 2 - 0.2 });
    b.teil(zylinder(0.095, 0.095, 0.05, 8), F.koralle, -0.02, 0.3, 0, { rz: Math.PI / 2 - 0.2 });
  });
  wimpel(b, px - 0.95, BODEN + 1.75, pz, F.koralle, 0.55);
  // Tür, Schalter mit Glocke, Fenster
  tuer(b, px - 0.5, pz + 0.9, 0, F.tuerkisDunkel, { w: 0.48, h: 0.86, rahmen: F.gold, bogen: true, beschlag: F.gold, stufe: F.marmorAlt });
  fenster(b, px + 0.45, BODEN + 0.72, pz + 0.9, 0, { w: 0.8, h: 0.46, rahmen: F.gold, bank: true });
  b.teil(halbkugel(0.05, 8), F.gold, px + 0.72, BODEN + 0.48, pz + 1.0, { metall: true });
  for (let i = 0; i < 3; i++) b.teil(kasten(0.14, 0.02, 0.1, 0.004), F.perlmutt, px + 0.25 + i * 0.07, BODEN + 0.47 + i * 0.012, pz + 1.0, { ry: i * 0.5 });
  schild(b, 'FLASCHENPOST', px + 0.25, BODEN + 1.08, pz + 0.92, 0, 1.3, 0.16, SCHILD);
  fenster(b, px - 1.21, BODEN + 0.72, pz, -Math.PI / 2, { rund: true, w: 0.3, rahmen: F.gold });
  fenster(b, px + 1.21, BODEN + 0.78, pz - 0.3, Math.PI / 2, { rund: true, w: 0.3, rahmen: F.gold });
  // Rohrpost: Glasrohr, in dem Flaschen aufsteigen
  const rx = px + 1.0;
  const rz = pz + 1.08;
  b.teil(zylinder(0.13, 0.13, 2.5, 10), F.glasHell, rx, BODEN + 1.25, rz, { transparent: 0.36, glanz: true, keinSchatten: true });
  for (const yy of [0.06, 0.9, 1.75, 2.5]) b.teil(zylinder(0.15, 0.15, 0.07, 10), F.patina, rx, BODEN + yy, rz);
  b.teil(zylinder(0.19, 0.15, 0.1, 10), F.patina, rx, BODEN + 2.6, rz);
  b.lebendig(rx, BODEN + 0.15, rz, (u) => {
    flasche(u, 0, 0, 0, 0.9, F.tuerkis);
    flasche(u, 0, 1.15, 0, 0.9, F.koralle);
  }, (obj, t) => {
    obj.position.y = (t * 0.45) % 1.15;
    obj.rotation.y = t * 0.8;
  });
  blasen(b, rx, BODEN + 2.7, rz, { h: 1.2, n: 4 });
  // Seepferdchen-Stall
  const sx = 1.55;
  const sz = -0.75;
  for (const [qx, qz] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]] as const) {
    b.teil(zylinder(0.045, 0.06, 1.25, 6), F.koralle, sx + qx, BODEN + 0.625, sz + qz, { flach: true });
    b.teil(kugel(0.06, 6, 4), F.korallePink, sx + qx, BODEN + 1.27, sz + qz);
  }
  b.teil(halbkugel(0.82, 14), F.tuerkis, sx, BODEN + 1.25, sz, { sy: 0.5, name: 'dach2' });
  rippen(b, sx, BODEN + 1.25, sz, 0.83, F.perlmutt, { n: 8, sy: 0.5, perlen: true, dick: 0.032 });
  b.teil(kasten(1.0, 0.1, 0.9, 0.03), F.tangHell, sx, BODEN + 0.05, sz);
  b.teil(quader(1.0, 0.04, 0.04), F.holz, sx, BODEN + 0.45, sz + 0.5);
  wippend(b, sx - 0.25, BODEN + 0.12, sz + 0.05, (u) => {
    seepferd(u, F.tuerkis, 1.5, F.koralleGelb);
    u.teil(kasten(0.16, 0.2, 0.3, 0.03), F.holz, -0.02, 0.5, 0);
    u.teil(kasten(0.1, 0.07, 0.31, 0.01), F.perlmutt, -0.02, 0.6, 0);
  }, { hub: 0.05, tempo: 1.3, schaukel: 0.05, ry: -Math.PI / 2 + 0.3 });
  wippend(b, sx + 0.28, BODEN + 0.1, sz - 0.1, (u) => seepferd(u, F.korallePink, 1.3, F.lila), { hub: 0.06, tempo: 1.0, schaukel: 0.06, ry: -Math.PI / 2 - 0.2 });
  // Sortierregal mit Flaschen, Postsäcke, Brief-Muschel
  b.mit(-2.0, BODEN, 1.1, Math.PI / 2 - 0.2, () => {
    b.teil(kasten(0.9, 0.8, 0.22, 0.02), F.holz, 0, 0.4, 0);
    for (let r = 0; r < 3; r++) {
      b.teil(quader(0.84, 0.2, 0.03), F.dunkel, 0, 0.17 + r * 0.25, 0.1);
      for (let k = 0; k < 4; k++) if ((k + r) % 3) flasche(b, -0.3 + k * 0.2, 0.08 + r * 0.25, 0.12, 0.75, [F.tuerkis, F.koralle, F.koralleGelb][(k + r) % 3]!);
    }
  });
  for (const [mx, mz, ms] of [[0.15, 1.45, 1], [0.45, 1.6, 0.8]] as const) {
    b.teil(kugel(0.17 * ms, 8, 6), F.sandHell, mx, BODEN + 0.14 * ms, mz, { sy: 0.85 });
    b.teil(zylinder(0.04 * ms, 0.07 * ms, 0.08 * ms, 6), F.sandHell, mx, BODEN + 0.3 * ms, mz);
    b.teil(torus(0.05 * ms, 0.012), F.koralle, mx, BODEN + 0.27 * ms, mz, { rx: Math.PI / 2 });
  }
  b.teil(kasten(0.22, 0.02, 0.15, 0.004), F.perlmutt, 0.3, BODEN + 0.02, 1.85, { ry: 0.5 });
  b.teil(zylinder(0.04, 0.06, 0.7, 6), F.patina, 1.15, BODEN + 0.35, 1.55);
  perlmuschel(b, 1.15, BODEN + 0.66, 1.55, 0.75, { farbe: F.koralle });
  flasche(b, 1.5, BODEN, 1.75, 1.2, F.tuerkis, false);
  kreisend(b, px, BODEN + 2.5, pz, 1.5, (u) => {
    fisch(F.tuerkis, 1.2, F.perlmutt)(u);
    u.teil(kasten(0.1, 0.07, 0.012, 0.003), F.perlmutt, 0.13, -0.03, 0);
  }, { tempo: 0.7, hub: 0.15 });
  quallenlaterne(b, -2.05, BODEN, 1.75, { h: 1.2 });
  tang(b, 2.25, BODEN, 0.5, { h: 1.5 });
  seegras(b, -2.2, BODEN, -1.8, { h: 0.9 });
  koralle(b, -2.1, BODEN, -1.2, 0.9, F.korallePink, 2);
  seestern(b, -0.3, BODEN, 1.75, 0.9, F.koralleGelb, 0.5);
  return { rauch: [V(rx, BODEN + 2.8, rz)], hoehe: 3.1 };
};

/** Marktstand unter einer halben Muschelschale */
function marktstand(b: Bausatz, x: number, z: number, ry: number, farbe: string, name: string, ware: 'fisch' | 'perlen' | 'obst') {
  b.mit(x, BODEN, z, ry, () => {
    b.teil(kasten(1.0, 0.42, 0.5, 0.03), F.holz, 0, 0.21, 0);
    b.teil(kasten(1.12, 0.07, 0.62, 0.02), F.marmor, 0, 0.455, 0);
    for (const s of [-1, 1]) {
      b.teil(zylinder(0.035, 0.05, 1.2, 6), F.patina, s * 0.5, 0.6, -0.27);
      b.teil(kugel(0.05, 6, 4), F.gold, s * 0.5, 1.22, -0.27, { metall: true });
    }
    b.teil(halbkugel(0.72, 14), farbe, 0, 1.12, -0.12, { sy: 0.45, sz: 0.8, name });
    rippen(b, 0, 1.12, -0.12, 0.73, F.perlmutt, { n: 8, sy: 0.45, sz: 0.8, perlen: true, dick: 0.03 });
    if (ware === 'fisch') {
      b.teil(kasten(0.9, 0.04, 0.42, 0.01), F.glasHell, 0, 0.5, 0.02, { glanz: true });
      for (let i = 0; i < 5; i++) b.mit(-0.34 + i * 0.17, 0.55, (i % 2) * 0.12 - 0.04, 0.5 + i, () => fisch([F.tuerkis, F.koralleGelb, F.korallePink][i % 3]!, 0.9, F.perlmutt)(b));
    } else if (ware === 'perlen') {
      for (let i = 0; i < 3; i++) {
        b.teil(halbkugel(0.13, 10), F.muschelRosa, -0.32 + i * 0.32, 0.56, 0, { rx: Math.PI, sy: 0.5, doppelseitig: true });
        for (let k = 0; k < 4; k++) perle(b, -0.32 + i * 0.32 + Math.cos(k * 1.6) * 0.05, 0.56, Math.sin(k * 1.6) * 0.05, 0.035, i === 1 ? F.korallePink : F.perlmutt);
      }
      b.teil(torus(0.1, 0.014), F.perlmutt, 0, 0.72, -0.2, { glanz: true });
    } else {
      for (let i = 0; i < 9; i++) b.teil(kugel(0.06, 6, 5), [F.koralle, F.koralleGelb, F.tangHell, F.lila][i % 4]!, -0.38 + (i % 5) * 0.19, 0.54 + (i > 4 ? 0.0 : 0), -0.1 + Math.floor(i / 5) * 0.2);
      tang(b, 0.42, 0.49, 0.18, { h: 0.35, fest: true });
    }
    amphore(b, 0.72, 0, 0.12, 0.85);
  });
}

/** Marktplatz: Mosaik, Blasen-Brunnen mit Delfin, Muschelstände */
const marktplatz: Bauer = (b) => {
  grundplatte(b, { rand: F.marmorAlt, flaeche: F.sandHell, kante: F.marmorDunkel, fugen: F.sandDunkel, platten: 9 });
  const bz = 0.15;
  b.teil(scheibe(1.3, 28), F.tuerkis, 0, BODEN + 0.012, bz, { keinSchatten: true });
  b.teil(scheibe(1.14, 28), F.perlmutt, 0, BODEN + 0.016, bz, { keinSchatten: true });
  b.teil(scheibe(1.0, 28), F.tuerkisDunkel, 0, BODEN + 0.02, bz, { keinSchatten: true });
  for (let i = 0; i < 8; i++) b.teil(quader(0.16, 0.006, 0.16), i % 2 ? F.gold : F.muschelRosa, Math.cos((i / 8) * TAU) * 1.07, BODEN + 0.024, bz + Math.sin((i / 8) * TAU) * 1.07, { ry: Math.PI / 4 - (i / 8) * TAU, keinSchatten: true });
  // Blasen-Brunnen
  b.teil(zylinder(0.72, 0.8, 0.3, 16), F.marmor, 0, BODEN + 0.15, bz);
  b.teil(zylinder(0.8, 0.8, 0.07, 16), F.marmorAlt, 0, BODEN + 0.3, bz);
  b.teil(zylinder(0.66, 0.66, 0.03, 16), F.tief, 0, BODEN + 0.325, bz, { glanz: true });
  b.teil(zylinder(0.34, 0.34, 0.035, 14), F.qualle, 0, BODEN + 0.33, bz, { leuchten: F.qualle });
  for (let i = 0; i < 8; i++) muschel(b, Math.cos((i / 8) * TAU) * 0.76, BODEN + 0.33, bz + Math.sin((i / 8) * TAU) * 0.76, 0.6, i % 2 ? F.muschelRosa : F.muschel, -(i / 8) * TAU + Math.PI / 2);
  b.teil(zylinder(0.1, 0.16, 0.6, 8), F.marmor, 0, BODEN + 0.62, bz);
  b.teil(halbkugel(0.42, 14), F.muschelRosa, 0, BODEN + 1.02, bz, { rx: Math.PI, sy: 0.4, doppelseitig: true });
  b.teil(zylinder(0.38, 0.3, 0.03, 14), F.perlmutt, 0, BODEN + 0.98, bz, { glanz: true });
  // Delfin aus Patina-Bronze
  b.teil(zylinder(0.05, 0.08, 0.2, 6), F.patina, 0, BODEN + 1.08, bz);
  b.teil(kugel(0.14, 8, 6), F.patina, 0, BODEN + 1.32, bz, { sy: 1.9, sz: 0.8, rz: -0.5 });
  b.teil(kegel(0.05, 0.16, 5), F.patina, 0.2, BODEN + 1.53, bz, { rz: -1.25 });
  b.teil(kegel(0.06, 0.14, 4), F.patina, -0.1, BODEN + 1.4, bz, { rz: 0.9, sz: 0.3 });
  b.teil(kegel(0.1, 0.12, 4), F.patina, -0.13, BODEN + 1.1, bz, { rz: 2.4, sz: 0.3 });
  blasen(b, 0, BODEN + 1.0, bz + 0.2, { h: 2.2, n: 7, s: 2.2, tempo: 0.5 });
  blasen(b, -0.35, BODEN + 0.35, bz - 0.2, { h: 1.3, n: 5, s: 1.4, tempo: 0.42 });
  blasen(b, 0.38, BODEN + 0.35, bz - 0.1, { h: 1.5, n: 5, s: 1.5, tempo: 0.33 });
  b.licht(0, BODEN + 0.55, bz, 2.6);
  kreisend(b, 0, BODEN + 1.9, bz, 0.95, schwarm(F.koralle, 0.9, F.koralleGelb), { tempo: 0.8, hub: 0.15 });
  // Stände
  marktstand(b, -1.25, -1.35, 0, F.tuerkis, 'dach', 'fisch');
  marktstand(b, 1.2, -1.35, 0, F.lila, 'dach2', 'perlen');
  marktstand(b, -1.65, 0.75, Math.PI / 2, F.korallePink, 'dach', 'obst');
  // zerbrochene Säule mit Anschlägen, Korallenbank, Körbe
  saeuleAntik(b, 1.75, 0.3, 1.1, { bruch: true, r: 0.13 });
  b.teil(kasten(0.2, 0.26, 0.015, 0.004), F.perlmutt, 1.75, BODEN + 0.62, 0.435, { rz: 0.08 });
  b.teil(kasten(0.14, 0.16, 0.015, 0.004), F.muschelRosa, 1.63, BODEN + 0.5, 0.39, { ry: -0.8, rz: -0.1 });
  b.mit(1.75, BODEN, 1.15, -Math.PI / 2, () => {
    b.teil(kasten(0.85, 0.08, 0.3, 0.03), F.marmor, 0, 0.28, 0);
    for (const s of [-1, 1]) roehren(b, s * 0.3, 0, 0, 0.62, F.korallePink);
  });
  for (const [kx, kz, f] of [[0.4, -1.95, F.koralle], [0.15, -1.75, F.tangHell]] as const) {
    b.teil(zylinder(0.17, 0.12, 0.16, 8), F.sandDunkel, kx, BODEN + 0.08, kz);
    for (let i = 0; i < 4; i++) b.teil(kugel(0.055, 6, 4), f, kx + Math.cos(i * 1.6) * 0.07, BODEN + 0.19, kz + Math.sin(i * 1.6) * 0.07);
  }
  pendler(b, -0.4, BODEN + 0.01, 1.55, 1.5, (u) => krabbe(u, 0.9), { tempo: 0.28 });
  quallenlaterne(b, -2.05, BODEN, -2.05, { h: 1.4, farbe: F.korallePink });
  quallenlaterne(b, 2.05, BODEN, -2.05, { h: 1.4, ry: Math.PI });
  seestern(b, 0.95, BODEN, 1.5, 1, F.koralle, 0.3);
  seegras(b, 2.15, BODEN, -0.6, { h: 0.6 });
  return { rauch: [V(0, BODEN + 1.8, bz)], hoehe: 2.6, anker: { tafel: { pos: [1.05, BODEN, 2.2], ry: -0.12 } } };
};

/** Corpshaus = Riff-Halle: steinerne Halle unter einem bewachsenen Riffgewölbe, Wappen mit gekreuzten Dreizacken */
const corpshaus: Bauer = (b) => {
  platz(b, F.sand);
  weg(b, 0.65);
  const hz = -0.55;
  b.teil(kasten(3.3, 1.35, 2.1, 0.06), F.marmorAlt, 0, BODEN + 0.675, hz);
  b.teil(kasten(3.42, 0.22, 2.22, 0.03), F.marmorDunkel, 0, BODEN + 0.11, hz);
  b.teil(kasten(3.4, 0.1, 2.2, 0.03), F.marmor, 0, BODEN + 1.33, hz);
  // Riffgewölbe
  const gy = BODEN + 1.36;
  b.teil(zylinder(1.1, 1.1, 3.44, 14), F.tuerkisDunkel, 0, gy, hz, { rz: Math.PI / 2, sx: 0.74, flach: true, name: 'dach' });
  const auf = (dz: number) => gy + 0.81 * Math.sqrt(Math.max(0, 1 - (dz / 1.1) ** 2));
  koralle(b, -1.3, auf(0.3) - 0.05, hz + 0.3, 1.0, F.koralle, 0.4);
  koralle(b, 0.9, auf(-0.2) - 0.05, hz - 0.2, 1.15, F.korallePink, 2.2);
  faecher(b, -0.5, auf(0.1) - 0.04, hz + 0.1, 0.9, F.lila, 0.3);
  faecher(b, 1.45, auf(0.4) - 0.04, hz + 0.4, 0.7, F.koralleGelb, -0.4);
  roehren(b, 0.25, auf(0.55) - 0.06, hz + 0.55, 0.9, F.koralleGelb);
  roehren(b, -1.0, auf(-0.5) - 0.06, hz - 0.5, 0.8, F.lila);
  anemone(b, -0.15, auf(0.75) - 0.05, hz + 0.75, 0.8, F.korallePink);
  anemone(b, 1.2, auf(0.8) - 0.05, hz + 0.8, 0.7, F.koralle);
  seegras(b, -1.55, auf(0.6) - 0.05, hz + 0.6, { h: 0.45, fest: true });
  seegras(b, 0.55, auf(0), hz, { h: 0.5 });
  // Muräne schaut aus ihrer Höhle am Giebel
  b.teil(zylinder(0.2, 0.2, 0.04, 10), F.dunkel, 1.73, gy + 0.35, hz + 0.25, { rz: Math.PI / 2 });
  b.lebendig(1.6, gy + 0.35, hz + 0.25, (u) => {
    u.teil(zylinder(0.07, 0.09, 0.5, 8), F.tangHell, 0.2, 0, 0, { rz: -Math.PI / 2 });
    u.teil(kugel(0.09, 8, 6), F.tangHell, 0.47, 0.01, 0, { sx: 1.3 });
    for (const q of [-1, 1]) u.teil(kugel(0.02, 5, 4), F.warm, 0.52, 0.05, q * 0.06);
    u.teil(kasten(0.3, 0.05, 0.012, 0.005), F.koralleGelb, 0.25, 0.09, 0);
  }, (obj, t) => {
    obj.position.x = Math.sin(t * 0.6) * 0.13;
    obj.rotation.y = Math.sin(t * 1.3) * 0.3;
    obj.rotation.z = Math.sin(t * 0.9) * 0.1;
  });
  // Frontgiebel mit Wappen
  const fz = hz + 1.06;
  b.teil(giebel(1.7, 0.95, 0.24), F.marmor, 0, BODEN + 1.38, fz - 0.1);
  b.teil(kasten(1.8, 0.08, 0.3, 0.02), F.gold, 0, BODEN + 1.4, fz - 0.1, { metall: true });
  dreizack(b, 0, BODEN + 1.42, fz + 0.04, 0.85, F.gold, { rz: 0.55 });
  dreizack(b, 0, BODEN + 1.42, fz + 0.05, 0.85, F.gold, { rz: -0.55 });
  b.teil(zylinder(0.24, 0.24, 0.05, 14), F.perlmutt, 0, BODEN + 1.72, fz + 0.07, { rx: Math.PI / 2 });
  b.teil(quader(0.4, 0.1, 0.02), F.koralle, 0, BODEN + 1.8, fz + 0.1);
  b.teil(quader(0.4, 0.1, 0.02), F.tuerkis, 0, BODEN + 1.62, fz + 0.1);
  b.teil(torus(0.24, 0.022), F.gold, 0, BODEN + 1.72, fz + 0.09, { metall: true });
  tuer(b, 0, fz, 0, F.holzDunkel, { w: 0.68, h: 0.82, rahmen: F.gold, bogen: true, beschlag: F.gold, stufe: F.marmor });
  schild(b, 'RIFFHALLE', 0, BODEN + 1.37, fz + 0.06, 0, 1.0, 0.14, SCHILD);
  for (const s of [-1, 1]) {
    fenster(b, s * 1.3, BODEN + 0.72, fz, 0, { w: 0.34, h: 0.58, bogen: true, rahmen: F.gold, kreuz: true });
    banner(b, s * 0.72, BODEN + 1.22, fz + 0.02, F.koralle, { h: 0.7, w: 0.26, zweit: F.perlmutt });
    fenster(b, s * 1.66, BODEN + 0.75, hz, (s * Math.PI) / 2, { rund: true, w: 0.34, rahmen: F.gold });
    saeuleAntik(b, s * 1.62, fz + 0.12, 1.3, { r: 0.09 });
  }
  // Tafel mit Muschelbechern, Bänke, Amphoren-Lager, Schwertfisch-Trophäe
  b.mit(-1.3, BODEN, 1.4, 0, () => {
    b.teil(kasten(1.0, 0.07, 0.42, 0.02), F.marmor, 0, 0.42, 0);
    for (const s of [-1, 1]) {
      b.teil(zylinder(0.07, 0.1, 0.4, 7), F.koralle, s * 0.34, 0.2, 0, { flach: true });
      b.teil(kasten(0.95, 0.06, 0.15, 0.02), F.holz, 0, 0.22, s * 0.36);
      for (const q of [-1, 1]) b.teil(quader(0.05, 0.2, 0.12), F.holzDunkel, q * 0.38, 0.1, s * 0.36);
    }
    for (const [mx, mz] of [[-0.3, 0.06], [0, -0.08], [0.28, 0.07]] as const) {
      b.teil(zylinder(0.02, 0.035, 0.06, 6), F.gold, mx, 0.485, mz, { metall: true });
      b.teil(halbkugel(0.05, 8), F.gold, mx, 0.56, mz, { rx: Math.PI, metall: true, doppelseitig: true });
    }
    b.teil(kugel(0.07, 8, 6), F.tangHell, 0.12, 0.5, 0.1, { sy: 0.6 });
  });
  b.mit(1.55, BODEN, 1.25, 0.3, () => {
    b.teil(kasten(0.7, 0.06, 0.4, 0.01), F.holz, 0, 0.03, 0);
    amphore(b, -0.22, 0.05, 0, 1, { liegend: true });
    amphore(b, 0.02, 0.05, 0.16, 1, { liegend: true });
    amphore(b, -0.1, 0.27, 0.08, 1, { liegend: true });
    amphore(b, 0.42, 0, -0.1, 1.05);
  });
  b.mit(0.85, BODEN + 1.02, fz + 0.03, 0, () => {
    b.teil(kasten(0.6, 0.2, 0.03, 0.02), F.holz, 0, 0, 0);
    b.teil(kugel(0.08, 8, 6), F.tuerkis, -0.02, 0, 0.06, { sx: 2.3, sz: 0.6 });
    b.teil(kegel(0.018, 0.26, 5), F.perlmutt, 0.28, 0, 0.06, { rz: -Math.PI / 2 });
    b.teil(kegel(0.07, 0.1, 4), F.tuerkis, -0.24, 0, 0.06, { rz: -Math.PI / 2, sz: 0.3 });
  });
  quallenlaterne(b, -2.05, BODEN, 0.9, { h: 1.3, farbe: F.warm });
  quallenlaterne(b, 2.1, BODEN, 1.75, { h: 1.3, ry: Math.PI, farbe: F.warm });
  kreisend(b, 0, BODEN + 2.9, hz, 1.6, schwarm(F.koralleGelb, 1, F.tuerkis), { tempo: -0.5 });
  tang(b, -2.2, BODEN, -1.95, { h: 2.0 });
  tang(b, 2.2, BODEN, -1.2, { h: 1.6 });
  seestern(b, 0.7, BODEN, 1.7, 1, F.koralle, 1);
  blasen(b, -0.9, auf(-0.1), hz - 0.1, { h: 1.5, s: 1.2 });
  return { rauch: [V(-0.9, auf(-0.1) + 0.2, hz - 0.1)], hoehe: 3.4 };
};

/** Bank = Schatzgrotte: Felsmassiv mit runder Tresortür, Truhen, Münzen, Perlen – eine Krabbe hält Wache */
const bank: Bauer = (b) => {
  platz(b, F.sand);
  const gz = -0.55;
  // Felsmassiv
  b.teil(ikosaeder(1.75, 1), F.marmorDunkel, 0, BODEN + 0.75, gz, { flach: true });
  b.teil(ikosaeder(1.15, 1), F.tief, -1.3, BODEN + 0.5, gz + 0.25, { flach: true, sy: 1.1 });
  b.teil(ikosaeder(1.2, 1), F.tief, 1.3, BODEN + 0.45, gz - 0.1, { flach: true, sy: 1.25 });
  b.teil(ikosaeder(0.8, 0), F.marmorDunkel, 1.55, BODEN + 0.3, gz + 0.95, { flach: true });
  b.teil(ikosaeder(0.7, 0), F.marmorDunkel, -1.7, BODEN + 0.25, gz + 1.15, { flach: true });
  b.teil(ikosaeder(1.3, 1), F.tang, 0, BODEN + 2.0, gz - 0.1, { flach: true, sy: 0.62, name: 'dach' });
  b.teil(ikosaeder(0.7, 1), F.tangHell, -1.25, BODEN + 1.6, gz + 0.2, { flach: true, sy: 0.5, name: 'dach2' });
  // gemauertes Portal mit Säulen
  const pz = gz + 1.45;
  b.teil(kasten(1.7, 1.5, 0.6, 0.04), F.marmorAlt, 0, BODEN + 0.75, pz - 0.2);
  b.teil(kasten(1.85, 0.14, 0.7, 0.03), F.marmor, 0, BODEN + 1.52, pz - 0.2);
  b.teil(kasten(1.9, 0.05, 0.74, 0.015), F.gold, 0, BODEN + 1.6, pz - 0.2, { metall: true });
  for (const s of [-1, 1]) saeuleAntik(b, s * 0.72, pz + 0.16, 1.45, { r: 0.09 });
  b.teil(kasten(0.9, 0.62, 0.1, 0.02), F.dunkel, 0, BODEN + 0.31, pz + 0.08);
  b.teil(zylinder(0.45, 0.45, 0.1, 18), F.dunkel, 0, BODEN + 0.62, pz + 0.08, { rx: Math.PI / 2 });
  b.teil(torus(0.47, 0.035), F.bronze, 0, BODEN + 0.62, pz + 0.13, { metall: true });
  // Goldschein aus dem Inneren
  b.teil(kugel(0.36, 10, 6), F.gold, 0, BODEN + 0.02, pz + 0.1, { sy: 0.55, metall: true });
  b.teil(zylinder(0.3, 0.3, 0.03, 12), F.warm, 0, BODEN + 0.7, pz + 0.1, { rx: Math.PI / 2, leuchten: F.warm });
  for (const [px, py] of [[-0.12, 0.25], [0.1, 0.22], [0.2, 0.12], [-0.22, 0.12]] as const) perle(b, px, BODEN + py, pz + 0.22, 0.045);
  b.licht(0, BODEN + 0.6, pz + 0.3, 2.2);
  schild(b, 'SCHATZGROTTE', 0, BODEN + 1.32, pz + 0.12, 0, 1.25, 0.16, SCHILD);
  // runde Tresortür, aufgeschwungen
  b.mit(-0.52, BODEN + 0.62, pz + 0.16, -1.95, () => {
    b.teil(zylinder(0.5, 0.5, 0.1, 18), F.bronze, 0.52, 0, 0, { rx: Math.PI / 2, metall: true });
    b.teil(torus(0.43, 0.03), F.gold, 0.52, 0, 0.06, { metall: true });
    for (let i = 0; i < 8; i++) b.teil(kugel(0.03, 6, 4), F.gold, 0.52 + Math.cos((i / 8) * TAU) * 0.34, Math.sin((i / 8) * TAU) * 0.34, 0.06, { metall: true });
    b.teil(zylinder(0.07, 0.07, 0.1, 8), F.gold, 0.52, 0, 0.09, { rx: Math.PI / 2, metall: true });
    drehend(b, 0.52, 0, 0.13, (u) => {
      u.teil(torus(0.19, 0.022), F.gold, 0, 0, 0, { metall: true });
      for (let i = 0; i < 3; i++) u.teil(quader(0.38, 0.03, 0.02), F.gold, 0, 0, 0, { rz: (i / 3) * Math.PI, metall: true });
    }, { tempo: 0.25 });
    for (const yy of [-0.25, 0.25]) b.teil(kasten(0.14, 0.09, 0.08, 0.02), F.bronze, 0.0, yy, 0, { metall: true });
  });
  // vergitterte Bullaugen in gemauerten Nischen
  for (const [fx, fy, fz, ry] of [[-1.25, 1.15, gz + 1.18, -0.45], [1.3, 1.25, gz + 1.0, 0.5], [0, 2.05, gz + 1.0, 0]] as const)
    b.mit(fx, BODEN + fy, fz, ry, () => {
      b.teil(kasten(0.52, 0.52, 0.6, 0.05), F.marmorAlt, 0, 0, -0.3);
      fenster(b, 0, 0, 0, 0, { rund: true, w: 0.32, rahmen: F.bronze });
      for (const s of [-1, 0, 1]) b.teil(quader(0.022, 0.36, 0.022), F.bronze, s * 0.09, 0, 0.06, { metall: true });
    });
  // Schätze vor der Grotte
  truhe(b, 1.35, BODEN, 1.4, -0.5, 1.15, true);
  truhe(b, 1.9, BODEN, 0.95, -0.9, 0.95, false);
  pulsierend(b, 1.3, BODEN + 0.5, 1.42, (u) => {
    u.teil(kegel(0.03, 0.16, 4), F.warm, 0, 0.06, 0, { leuchten: F.warm, keinSchatten: true });
    u.teil(kegel(0.03, 0.16, 4), F.warm, 0, -0.06, 0, { rz: Math.PI, leuchten: F.warm, keinSchatten: true });
    u.teil(kegel(0.03, 0.12, 4), F.warm, 0.05, 0, 0, { rz: -Math.PI / 2, leuchten: F.warm, keinSchatten: true });
    u.teil(kegel(0.03, 0.12, 4), F.warm, -0.05, 0, 0, { rz: Math.PI / 2, leuchten: F.warm, keinSchatten: true });
  }, { von: 0.2, bis: 1.2, tempo: 3.1 });
  for (let i = 0; i < 9; i++) b.teil(zylinder(0.05, 0.05, 0.016, 8), F.gold, 0.75 + (i % 3) * 0.1 + Math.floor(i / 3) * 0.03, BODEN + 0.01 + Math.floor(i / 3) * 0.017, 1.62 + (i % 2) * 0.07, { metall: true });
  for (let i = 0; i < 6; i++) perle(b, 0.55 + Math.cos(i * 0.9) * 0.12 + i * 0.03, BODEN + 0.035, 1.3 + Math.sin(i * 0.9) * 0.1, 0.035, i % 3 ? F.perlmutt : F.korallePink);
  amphore(b, -1.85, BODEN, 1.5, 1.1, { farbe: F.gold });
  b.teil(zylinder(0.1, 0.1, 0.06, 10), F.gold, -1.45, BODEN + 0.36, 1.75, { metall: true });
  for (let i = 0; i < 5; i++) b.teil(kegel(0.025, 0.07, 4), F.gold, -1.45 + Math.cos((i / 5) * TAU) * 0.09, BODEN + 0.42, 1.75 + Math.sin((i / 5) * TAU) * 0.09, { metall: true });
  b.teil(kasten(0.3, 0.33, 0.3, 0.04), F.marmor, -1.45, BODEN + 0.165, 1.75);
  // Wach-Krabbe: Körper steht, die Scheren schnappen
  b.mit(-1.05, BODEN, 1.25, 0.35, () => {
    b.teil(kugel(0.2, 10, 6), F.koralle, 0, 0.2, 0, { sx: 1.35, sy: 0.6 });
    for (const q of [-1, 1]) {
      for (let i = 0; i < 3; i++) b.teil(quader(0.2, 0.03, 0.03), F.koralle, q * 0.3, 0.1, -0.1 + i * 0.09, { rz: q * -0.6 });
      b.teil(zylinder(0.014, 0.014, 0.12, 4), F.koralle, q * 0.09, 0.34, 0.14);
      b.teil(kugel(0.035, 6, 5), F.perlmutt, q * 0.09, 0.41, 0.14);
      b.teil(kugel(0.018, 5, 4), F.dunkel, q * 0.09, 0.415, 0.168);
      b.lebendig(q * 0.26, 0.28, 0.14, (u) => {
        u.teil(zylinder(0.03, 0.04, 0.18, 6), F.koralle, q * 0.03, 0.08, 0.02, { rz: -q * 0.4 });
        u.teil(kugel(0.085, 8, 6), F.koralle, q * 0.08, 0.2, 0.04, { sy: 1.2 });
        u.teil(kegel(0.035, 0.14, 5), F.muschelRosa, q * 0.05, 0.32, 0.04, { rz: q * 0.25 });
        u.teil(kegel(0.03, 0.12, 5), F.muschelRosa, q * 0.13, 0.3, 0.04, { rz: -q * 0.35 });
      }, (obj, t) => {
        obj.rotation.z = q * (Math.sin(t * 1.3) * 0.18 + (Math.sin(t * 5.5) > 0.86 ? 0.2 : 0));
        obj.rotation.x = Math.sin(t * 0.9 + q) * 0.12;
      });
    }
  });
  for (const tx of [-0.25, 0.05, 0.3]) b.teil(kegel(0.05, 0.2, 5), F.marmorDunkel, tx, BODEN + 1.02, pz + 0.1, { rz: Math.PI, flach: true });
  seegras(b, 0.5, BODEN + 2.75, gz - 0.2, { h: 0.5, fest: true });
  seegras(b, -0.6, BODEN + 2.7, gz + 0.1, { h: 0.6 });
  roehren(b, 1.75, BODEN + 1.55, gz + 0.1, 0.9, F.koralleGelb);
  koralle(b, -1.9, BODEN + 1.35, gz + 0.3, 0.8, F.korallePink, 1);
  quallenlaterne(b, 0.95, BODEN, 1.15, { h: 1.15, farbe: F.warm, ry: Math.PI });
  quallenlaterne(b, -2.1, BODEN, 0.75, { h: 1.25, farbe: F.warm });
  // ein kleiner Hai dreht seine Runden
  kreisend(b, 0, BODEN + 3.3, gz, 1.9, (u) => {
    u.teil(kugel(0.12, 8, 6), F.marmorDunkel, 0, 0, 0, { sx: 2.6, sz: 0.75 });
    u.teil(kegel(0.07, 0.2, 4), F.marmorDunkel, -0.02, 0.15, 0, { sz: 0.3, rz: 0.4 });
    u.teil(kegel(0.11, 0.22, 4), F.marmorDunkel, -0.36, 0.03, 0, { rz: -Math.PI / 2, sz: 0.25 });
    for (const q of [-1, 1]) u.teil(kegel(0.05, 0.18, 4), F.marmorDunkel, 0.08, -0.06, q * 0.12, { rx: q * 1.9, sx: 0.3 });
    u.teil(kugel(0.1, 8, 4), F.perlmutt, 0.02, -0.035, 0, { sx: 2.3, sy: 0.6, sz: 0.65 });
  }, { tempo: 0.4, hub: 0.2 });
  blasen(b, 0.8, BODEN + 2.3, gz - 0.5, { h: 1.6, s: 1.2 });
  return { rauch: [V(0.8, BODEN + 2.5, gz - 0.5)], hoehe: 3.6 };
};

/** Börse = Perlenbörse: Säulentempel mit Patina-Dach, Kursband, Perlen-Kurstafel und großer Waage */
const boerse: Bauer = (b) => {
  platz(b, F.marmorAlt, F.marmorDunkel);
  b.teil(kasten(3.9, 0.1, 3.1, 0.03), F.marmor, 0, BODEN + 0.05, -0.4);
  b.teil(kasten(3.6, 0.1, 2.8, 0.03), F.marmorAlt, 0, BODEN + 0.15, -0.4);
  b.teil(kasten(1.5, 0.08, 0.3, 0.02), F.marmor, 0, BODEN + 0.04, 1.25);
  const y0 = BODEN + 0.2;
  // Cella
  b.teil(kasten(2.9, 1.75, 1.9, 0.04), F.marmor, 0, y0 + 0.875, -0.6);
  const vz = 0.35;
  // Kolonnade
  for (let i = 0; i < 6; i++) saeuleAntik(b, -1.45 + i * 0.58, 0.72, 1.75, { y0 });
  for (const s of [-1, 1]) for (const cz of [-0.1, -0.9]) saeuleAntik(b, s * 1.62, cz, 1.75, { y0, r: 0.09 });
  // Gebälk, Giebel, Patina-Dach
  b.teil(kasten(3.45, 0.18, 2.75, 0.02), F.marmor, 0, y0 + 1.84, -0.4);
  b.teil(kasten(3.5, 0.05, 2.8, 0.015), F.gold, 0, y0 + 1.955, -0.4, { metall: true });
  for (const gz of [0.85, -1.65]) b.teil(giebel(3.4, 0.7, 0.2), F.marmor, 0, y0 + 1.98, gz);
  for (const s of [-1, 1]) {
    b.teil(kasten(1.9, 0.08, 2.8, 0.02), F.patina, s * 0.86, y0 + 2.36, -0.4, { rz: -s * 0.39, name: s < 0 ? 'dach' : 'dach2' });
    for (let i = 0; i < 5; i++) b.teil(quader(1.86, 0.03, 0.05), F.tuerkisDunkel, s * 0.86, y0 + 2.42, -1.6 + i * 0.6, { rz: -s * 0.39, keinSchatten: true });
  }
  b.teil(kasten(0.14, 0.1, 2.9, 0.03), F.gold, 0, y0 + 2.74, -0.4, { metall: true });
  // Giebelfeld: Perlenkette als Kurve nach oben
  for (let i = 0; i < 7; i++) perle(b, -0.9 + i * 0.3, y0 + 2.07 + [0.02, 0.07, 0.04, 0.14, 0.24, 0.16, 0.04][i]!, 0.97, 0.05, i === 4 ? F.gold : F.perlmutt);
  // Wahrzeichen auf dem First: Riesenmuschel mit leuchtender Perle
  perlmuschel(b, 0, y0 + 2.76, 0.6, 1.5, { puls: true, licht: 2.4, farbe: F.muschelRosa });
  // Tür, Kursband (leuchtet), Fenster
  tuer(b, 0, vz, 0, F.tuerkisDunkel, { w: 0.5, h: 1.0, rahmen: F.gold, bogen: true, beschlag: F.gold, y0, stufe: F.marmor });
  fenster(b, 0, y0 + 1.55, vz, 0, { w: 2.5, h: 0.14, leuchten: F.qualle, rahmen: F.gold });
  for (let i = 0; i < 9; i++) b.teil(quader(0.1 + (i % 3) * 0.05, 0.05, 0.012), i % 4 === 1 ? F.koralle : F.tief, -1.1 + i * 0.27, y0 + 1.55, vz + 0.05, { keinSchatten: true });
  for (const fx of [-1.16, -0.58, 0.58, 1.16]) fenster(b, fx, y0 + 0.8, vz, 0, { w: 0.3, h: 0.7, bogen: true, rahmen: F.gold, kreuz: true });
  for (const s of [-1, 1]) for (const fz of [-0.2, -1.0]) fenster(b, s * 1.45, y0 + 0.85, fz, (s * Math.PI) / 2, { w: 0.3, h: 0.7, bogen: true, rahmen: F.gold });
  schild(b, 'PERLENBÖRSE', 0, y0 + 1.84, 0.99, 0, 1.6, 0.16, SCHILD);
  banner(b, -1.72, y0 + 1.7, 0.99, F.tuerkis, { h: 0.8, w: 0.26 });
  banner(b, 1.72, y0 + 1.7, 0.99, F.tuerkis, { h: 0.8, w: 0.26 });
  // große Waage: Perlen gegen Gold, der Balken pendelt
  b.mit(-1.55, BODEN, 1.5, 0.25, () => {
    b.teil(zylinder(0.2, 0.24, 0.08, 10), F.marmor, 0, 0.04, 0);
    b.teil(zylinder(0.025, 0.035, 1.05, 6), F.gold, 0, 0.6, 0, { metall: true });
    b.teil(kugel(0.05, 8, 6), F.gold, 0, 1.15, 0, { metall: true });
    pendelnd(b, 0, 1.08, 0, (u) => {
      u.teil(quader(0.95, 0.03, 0.03), F.gold, 0, 0, 0, { metall: true });
      for (const s of [-1, 1]) {
        for (const q of [-1, 1]) u.teil(zylinder(0.004, 0.004, 0.36, 4), F.gold, s * 0.45 + q * 0.05, -0.18, 0, { rz: q * 0.26 });
        u.teil(zylinder(0.17, 0.11, 0.04, 12), F.gold, s * 0.45, -0.37, 0, { metall: true });
      }
      for (let i = 0; i < 5; i++) u.teil(kugel(0.045, 8, 6), F.perlmutt, -0.45 + Math.cos(i * 1.3) * 0.07, -0.31 + (i === 4 ? 0.06 : 0), Math.sin(i * 1.3) * 0.07, { glanz: true });
      for (let i = 0; i < 4; i++) u.teil(zylinder(0.055, 0.055, 0.018, 8), F.gold, 0.45 + (i % 2) * 0.04, -0.34 + i * 0.02, 0, { metall: true });
    }, { winkel: 0.09, tempo: 0.9 });
  });
  // Kurstafel aus Perlen
  b.mit(1.55, BODEN, 1.45, -0.3, () => {
    for (const s of [-1, 1]) b.teil(zylinder(0.025, 0.03, 0.6, 5), F.patina, s * 0.38, 0.3, -0.03);
    b.teil(kasten(0.95, 0.72, 0.06, 0.02), F.gold, 0, 0.9, 0, { metall: true });
    b.teil(quader(0.87, 0.64, 0.03), F.tief, 0, 0.9, 0.025);
    const k = [0.0, 0.1, 0.04, 0.2, 0.14, 0.32, 0.42];
    k.forEach((v, i) => {
      b.teil(kugel(0.04, 8, 6), F.perlmutt, -0.33 + i * 0.11, 0.68 + v, 0.06, { glanz: true, leuchten: F.warm });
      if (i) b.teil(quader(Math.hypot(0.11, v - k[i - 1]!), 0.012, 0.01), F.qualle, -0.385 + i * 0.11, 0.68 + (v + k[i - 1]!) / 2, 0.045, { rz: Math.atan2(v - k[i - 1]!, 0.11), leuchten: F.qualle, keinSchatten: true });
    });
    b.teil(kegel(0.06, 0.12, 3), F.gold, 0.36, 1.16, 0.05, { metall: true });
  });
  // Perlen-Auslage auf Sockeln
  for (const [sx, f, r] of [[-0.78, F.perlmutt, 0.12], [0.78, F.korallePink, 0.1]] as const) {
    b.teil(zylinder(0.11, 0.14, 0.4, 8), F.marmor, sx, BODEN + 0.2, 1.5);
    b.teil(halbkugel(0.14, 10), F.gold, sx, BODEN + 0.47, 1.5, { rx: Math.PI, sy: 0.5, metall: true, doppelseitig: true });
    perle(b, sx, BODEN + 0.47 + r * 0.6, 1.5, r, f);
  }
  quallenlaterne(b, -2.1, BODEN, 0.6, { h: 1.3 });
  quallenlaterne(b, 2.1, BODEN, 0.6, { h: 1.3, ry: Math.PI });
  koralle(b, 2.15, BODEN, -2.0, 1, F.korallePink, 1);
  tang(b, -2.2, BODEN, -2.0, { h: 2.1 });
  seegras(b, 2.2, BODEN, -1.2, { h: 0.7 });
  kreisend(b, 0, y0 + 3.1, -0.4, 1.7, schwarm(F.perlmutt, 1, F.tuerkis), { tempo: 0.45 });
  blasen(b, 0.95, y0 + 2.45, -1.1, { h: 1.5, s: 1.2 });
  return { rauch: [V(0.95, y0 + 2.6, -1.1)], hoehe: 3.9 };
};

/** Einkaufsladen = Muschelstand: Laden vor einer riesigen aufgestellten Jakobsmuschel, volle Auslage */
const einkaufsladen: Bauer = (b) => {
  platz(b, F.sand);
  weg(b, 0.2, -1.15, 0.6);
  const lz = -0.85;
  // Ladenbau
  b.teil(kasten(3.0, 1.15, 1.35, 0.06), F.muschel, 0, BODEN + 0.575, lz);
  b.teil(kasten(3.1, 0.18, 1.45, 0.03), F.marmorAlt, 0, BODEN + 0.09, lz);
  b.teil(kasten(3.1, 0.1, 1.45, 0.03), F.gold, 0, BODEN + 1.17, lz);
  // die große Muschelschale
  const my = BODEN + 0.95;
  const mz = lz - 0.35;
  b.teil(halbkugel(1.78, 20), F.korallePink, 0, my, mz, { sz: 0.3, name: 'dach' });
  for (let i = -4; i <= 4; i++) {
    const p = i * 0.36;
    for (const [rho, l] of [[0.75, 0.42], [1.15, 0.4], [1.5, 0.32]] as const) {
      const zf = mz + 0.3 * Math.sqrt(Math.max(0, 1.78 * 1.78 - rho * rho)) + 0.005;
      b.teil(quader(0.045, l, 0.03), F.perlmutt, Math.sin(p) * rho, my + Math.cos(p) * rho, zf, { rz: -p, keinSchatten: true });
    }
    b.teil(kugel(0.085, 8, 6), F.perlmutt, Math.sin(p) * 1.76, my + Math.cos(p) * 1.76, mz + 0.05, { glanz: true });
  }
  b.teil(halbkugel(0.4, 12), F.muschelRosa, 0, BODEN + 1.2, lz + 0.3, { sz: 0.5, name: 'dach2' });
  // Front: Tür, Schaufenster, Schild
  const fz = lz + 0.675;
  tuer(b, -1.15, fz, 0, F.tuerkisDunkel, { w: 0.44, h: 0.82, rahmen: F.gold, bogen: false, beschlag: F.gold, stufe: F.marmorAlt });
  fenster(b, 0.4, BODEN + 0.62, fz, 0, { w: 1.7, h: 0.46, rahmen: F.gold });
  for (const fx of [-0.15, 0.4, 0.95]) b.teil(quader(0.03, 0.46, 0.03), F.gold, fx, BODEN + 0.62, fz + 0.045);
  schild(b, 'MUSCHELSTAND', 0.4, BODEN + 1.02, fz + 0.02, 0, 1.5, 0.16, SCHILD);
  for (const s of [-1, 1]) fenster(b, s * 1.51, BODEN + 0.68, lz, (s * Math.PI) / 2, { rund: true, w: 0.34, rahmen: F.gold });
  // Theke mit Auslage
  const tz = 0.6;
  b.teil(kasten(2.3, 0.46, 0.5, 0.03), F.holz, 0.4, BODEN + 0.23, tz);
  for (let i = 0; i < 6; i++) b.teil(quader(0.02, 0.4, 0.012), F.holzDunkel, -0.6 + i * 0.4, BODEN + 0.23, tz + 0.252, { keinSchatten: true });
  b.teil(kasten(2.42, 0.07, 0.6, 0.02), F.marmor, 0.4, BODEN + 0.495, tz);
  const oben = BODEN + 0.53;
  // Körbe mit Muscheln und Seefrüchten
  for (const [kx, f] of [[-0.55, F.koralle], [-0.2, F.koralleGelb], [0.15, F.lila]] as const) {
    b.teil(zylinder(0.15, 0.11, 0.1, 8), F.sandDunkel, kx, oben + 0.05, tz + 0.06);
    for (let i = 0; i < 5; i++) b.teil(kugel(0.05, 6, 4), i % 2 ? f : heller(f, 0.1), kx + Math.cos(i * 1.3) * 0.07, oben + 0.13 + (i === 4 ? 0.04 : 0), tz + 0.06 + Math.sin(i * 1.3) * 0.07);
  }
  // Fische auf Eis, Tangrollen, Waage mit Perle
  b.teil(kasten(0.5, 0.05, 0.36, 0.01), F.glasHell, 0.62, oben + 0.025, tz + 0.02, { glanz: true });
  for (let i = 0; i < 3; i++) b.mit(0.48 + i * 0.14, oben + 0.085, tz - 0.04 + (i % 2) * 0.1, 0.4 + i * 0.5, () => fisch([F.tuerkis, F.korallePink, F.koralleGelb][i]!, 0.85, F.perlmutt)(b));
  for (let i = 0; i < 3; i++) b.teil(zylinder(0.05, 0.05, 0.24, 8), i % 2 ? F.tangHell : F.tang, 1.05 + i * 0.1, oben + 0.05 + (i === 1 ? 0.07 : 0), tz, { rx: Math.PI / 2 });
  b.teil(zylinder(0.012, 0.012, 0.2, 5), F.gold, 1.42, oben + 0.1, tz + 0.1, { metall: true });
  b.teil(quader(0.24, 0.014, 0.014), F.gold, 1.42, oben + 0.2, tz + 0.1, { rz: 0.15, metall: true });
  // Kugelglas mit Fischchen
  b.teil(kugel(0.15, 10, 8), F.glasHell, -0.62, oben + 0.3, tz - 0.12, { transparent: 0.36, glanz: true });
  b.teil(zylinder(0.07, 0.1, 0.16, 8), F.marmorAlt, -0.62, oben + 0.08, tz - 0.12);
  kreisend(b, -0.62, oben + 0.3, tz - 0.12, 0.07, fisch(F.koralle, 0.5, F.koralleGelb), { tempo: 2.2, hub: 0.02 });
  // Einsiedlerkrebs läuft über die Theke
  pendler(b, 0.2, oben, tz + 0.2, 0.7, (u) => {
    krabbe(u, 0.42, F.koralle);
    u.teil(kegel(0.05, 0.1, 6), F.muschel, 0, 0.09, -0.02, { rx: -0.5 });
  }, { tempo: 0.22 });
  // Girlande aus Seesternen und Muscheln zwischen zwei Korallenstangen
  for (const gx of [-0.75, 1.55]) {
    b.teil(zylinder(0.03, 0.045, 1.35, 6), F.koralle, gx, BODEN + 0.675, tz - 0.3, { flach: true });
    b.teil(kugel(0.055, 6, 4), F.korallePink, gx, BODEN + 1.38, tz - 0.3);
  }
  wehend(b, 0.4, BODEN + 1.33, tz - 0.3, (u) => {
    u.teil(quader(2.3, 0.014, 0.014), F.holzDunkel, 0, 0, 0);
    for (let i = 0; i < 7; i++) {
      const gx = -0.96 + i * 0.32;
      u.teil(quader(0.008, 0.1, 0.008), F.holzDunkel, gx, -0.05, 0);
      if (i % 2) u.teil(halbkugel(0.06, 8), i % 4 === 1 ? F.muschelRosa : F.koralleGelb, gx, -0.16, 0, { sz: 0.4 });
      else for (let k = 0; k < 5; k++) u.teil(kegel(0.02, 0.07, 4), i % 4 ? F.koralle : F.lila, gx + Math.sin((k / 5) * TAU) * 0.035, -0.14 + Math.cos((k / 5) * TAU) * 0.035, 0, { rz: -(k / 5) * TAU, sz: 0.4 });
    }
  }, { staerke: 0.09, tempo: 1.2 });
  // Kisten, Amphoren, Preisschild
  kiste(b, 1.95, BODEN, 1.2, 1.0, F.holz);
  kiste(b, 1.92, BODEN + 0.24, 1.2, 0.75, F.holzDunkel, 0.7);
  for (let i = 0; i < 4; i++) b.teil(kugel(0.055, 6, 4), F.tangHell, 1.9 + Math.cos(i * 1.6) * 0.06, BODEN + 0.44, 1.2 + Math.sin(i * 1.6) * 0.06);
  amphore(b, -1.85, BODEN, 1.3, 1.1);
  amphore(b, -2.1, BODEN, 0.95, 0.85, { farbe: F.tuerkis });
  muschel(b, -1.75, BODEN, 1.7, 1.1, F.muschelRosa, 0.4);
  quallenlaterne(b, -2.1, BODEN, 0.3, { h: 1.25, farbe: F.warm });
  // Blasen-Schlot
  b.teil(zylinder(0.08, 0.1, 0.7, 8), F.patina, 1.25, BODEN + 1.5, lz + 0.2);
  b.teil(zylinder(0.12, 0.08, 0.08, 8), F.gold, 1.25, BODEN + 1.88, lz + 0.2, { metall: true });
  blasen(b, 1.25, BODEN + 1.95, lz + 0.2, { h: 1.4 });
  tang(b, 2.25, BODEN, -1.7, { h: 1.9 });
  seegras(b, -2.25, BODEN, -1.6, { h: 0.8 });
  kreisend(b, 0, BODEN + 3.0, mz, 1.5, schwarm(F.tuerkis, 0.9, F.koralleGelb), { tempo: 0.55 });
  return { rauch: [V(1.25, BODEN + 2.0, lz + 0.2)], hoehe: 3.1 };
};

/** Kirchturm = Korallenturm: Marmorschaft mit Uhr, Glockenstube mit Muschelglocke, Korallenspitze */
const TURM = { tz: -0.45, uhrY: BODEN + 3.8, uhrHalb: 0.82, tuerZ: 0.87, lampeY: BODEN + 1.8 };
const kirchturm: Bauer = (b) => {
  platz(b, F.sand);
  weg(b, 0.55);
  const tz = TURM.tz;
  // Sockel und Schaft
  b.teil(kasten(2.1, 0.2, 2.1, 0.04), F.marmorAlt, 0, BODEN + 0.1, tz);
  b.teil(kasten(1.7, 2.7, 1.7, 0.04), F.marmor, 0, BODEN + 1.35, tz);
  for (const yy of [0.95, 1.85]) b.teil(kasten(1.74, 0.06, 1.74, 0.01), F.marmorAlt, 0, BODEN + yy, tz);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) saeuleAntik(b, sx * 0.9, tz + sz * 0.9, 2.62, { y0: BODEN + 0.2, r: 0.11 });
  b.teil(kasten(2.05, 0.16, 2.05, 0.03), F.marmorAlt, 0, BODEN + 2.82, tz);
  b.teil(kasten(2.1, 0.05, 2.1, 0.015), F.gold, 0, BODEN + 2.92, tz, { metall: true });
  // Uhrgeschoss
  b.teil(kasten(1.56, 1.9, 1.56, 0.04), F.muschel, 0, BODEN + 3.85, tz);
  for (let k = 0; k < 4; k++)
    b.mit(0, 0, tz, (k * Math.PI) / 2, () => {
      for (const s of [-1, 1]) b.teil(kasten(0.14, 1.9, 0.14, 0.03), F.marmor, s * 0.74, BODEN + 3.85, 0.74);
      b.teil(halbkugel(0.16, 10), F.muschelRosa, 0, BODEN + 4.5, 0.785, { sz: 0.3 });
      fenster(b, 0, BODEN + 3.12, 0.78, 0, { rund: true, w: 0.2, rahmen: F.gold });
    });
  const zeiger = turmUhr(b, { tz, y: TURM.uhrY, halb: TURM.uhrHalb - 0.04, grund: F.perlmutt, schrift: F.tief, rahmen: F.gold, zeiger: F.tief, leuchten: true });
  b.teil(kasten(1.8, 0.14, 1.8, 0.03), F.marmorAlt, 0, BODEN + 4.87, tz);
  // Glockenstube
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.teil(zylinder(0.075, 0.09, 0.95, 8), F.marmor, sx * 0.66, BODEN + 5.4, tz + sz * 0.66);
    b.teil(kasten(0.24, 0.07, 0.24, 0.015), F.marmorAlt, sx * 0.66, BODEN + 5.86, tz + sz * 0.66);
  }
  b.teil(kasten(1.2, 0.05, 1.2, 0.01), F.tuerkisDunkel, 0, BODEN + 4.96, tz);
  pendelnd(b, 0, BODEN + 5.85, tz, (u) => {
    u.teil(zylinder(0.012, 0.012, 0.2, 4), F.gold, 0, -0.1, 0);
    u.teil(zylinder(0.12, 0.3, 0.42, 12), F.gold, 0, -0.4, 0, { metall: true });
    u.teil(halbkugel(0.12, 10), F.gold, 0, -0.19, 0, { metall: true });
    u.teil(torus(0.3, 0.025), F.gold, 0, -0.61, 0, { rx: Math.PI / 2, metall: true });
    u.teil(kugel(0.08, 8, 6), F.perlmutt, 0, -0.66, 0, { glanz: true });
  }, { winkel: 0.22, tempo: 1.1 });
  b.licht(0, BODEN + 5.4, tz, 2.4);
  b.teil(kasten(1.66, 0.14, 1.66, 0.03), F.marmorAlt, 0, BODEN + 5.96, tz);
  b.teil(kasten(1.72, 0.05, 1.72, 0.015), F.gold, 0, BODEN + 6.05, tz, { metall: true });
  // Korallenspitze
  const sy0 = BODEN + 6.08;
  b.teil(kegel(0.86, 2.4, 8), F.lila, 0, sy0 + 1.2, tz, { flach: true, name: 'dach' });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(kegel(0.2, 0.75, 6), F.lila, sx * 0.64, sy0 + 0.37, tz + sz * 0.64, { flach: true, name: 'dach2' });
  for (const [a, yy, l, f] of [[0.4, 0.5, 0.5, F.korallePink], [2.0, 0.95, 0.45, F.koralleGelb], [3.6, 0.7, 0.5, F.korallePink], [5.2, 1.3, 0.4, F.koralleGelb], [1.1, 1.55, 0.34, F.korallePink], [4.3, 1.8, 0.3, F.koralleGelb]] as const) {
    const rr = 0.86 * (1 - yy / 2.4);
    b.mit(Math.sin(a) * rr, sy0 + yy, tz + Math.cos(a) * rr, a - Math.PI / 2, () => {
      b.teil(zylinder(0.035, 0.055, l, 5), f, l * 0.33, l * 0.36, 0, { rz: -0.75, flach: true });
      b.teil(zylinder(0.025, 0.035, l * 0.6, 5), f, l * 0.72, l * 0.82, 0, { rz: -0.15, flach: true });
      b.teil(zylinder(0.022, 0.03, l * 0.5, 5), f, l * 0.52, l * 0.75, 0.0, { rz: 0.5, flach: true });
      b.teil(kugel(0.04, 6, 4), F.perlmutt, l * 0.76, l * 1.12, 0);
      b.teil(kugel(0.035, 6, 4), F.perlmutt, l * 0.38, l * 0.98, 0);
    });
  }
  b.teil(kugel(0.11, 8, 6), F.gold, 0, sy0 + 2.42, tz, { metall: true });
  dreizack(b, 0, sy0 + 2.48, tz, 0.6);
  // Tür, Fenster
  tuer(b, 0, tz + 0.855, 0, F.tuerkisDunkel, { w: 0.5, h: 0.95, rahmen: F.gold, bogen: true, beschlag: F.gold, y0: BODEN + 0.2, stufen: 2, stufe: F.marmor });
  fenster(b, 0, BODEN + 2.35, tz + 0.855, 0, { w: 0.28, h: 0.5, bogen: true, rahmen: F.gold });
  for (const s of [-1, 1]) {
    fenster(b, s * 0.855, BODEN + 1.4, tz, (s * Math.PI) / 2, { w: 0.26, h: 0.6, bogen: true, rahmen: F.gold });
    fenster(b, s * 0.855, BODEN + 2.35, tz, (s * Math.PI) / 2, { rund: true, w: 0.26, rahmen: F.gold });
  }
  // Bewuchs am Turm, alter Anker, Amphore
  koralle(b, -1.15, BODEN + 2.9, tz + 0.75, 0.8, F.koralle, 0.5);
  faecher(b, 0.95, BODEN + 2.9, tz + 0.85, 0.6, F.korallePink, 0.2);
  roehren(b, 1.3, BODEN + 0.2, tz + 0.5, 0.9, F.koralleGelb);
  anemone(b, -1.25, BODEN + 0.2, tz + 0.2, 0.8, F.korallePink);
  b.mit(1.6, BODEN, 1.25, 0.5, () => {
    b.teil(quader(0.06, 0.95, 0.06), F.bronze, 0, 0.45, 0, { rz: 0.35, metall: true });
    b.teil(torus(0.09, 0.022), F.bronze, -0.17, 0.92, 0, { metall: true });
    b.teil(quader(0.4, 0.05, 0.05), F.bronze, -0.11, 0.76, 0, { rz: 0.35, metall: true });
    b.teil(torus(0.3, 0.035), F.bronze, 0.1, 0.24, 0, { metall: true });
    b.teil(kasten(0.72, 0.36, 0.1, 0.02), F.sand, 0.12, 0.44, 0, { keinSchatten: true });
  });
  amphore(b, -1.7, BODEN, 1.35, 1, { liegend: true, ry: -0.5 });
  seestern(b, -1.2, BODEN, 1.65, 1, F.koralle, 0.7);
  muschel(b, 1.0, BODEN, 1.75, 1, F.muschelRosa, -0.5);
  quallenlaterne(b, -2.0, BODEN, 0.7, { h: 1.35 });
  tang(b, -2.15, BODEN, -1.95, { h: 2.6 });
  tang(b, 2.15, BODEN, -1.6, { h: 2.0 });
  seegras(b, 2.1, BODEN, 0.2, { h: 0.7, fest: true });
  kreisend(b, 0, sy0 + 0.9, tz, 1.55, schwarm(F.koralleGelb, 1.1, F.koralle), { tempo: 0.5, hub: 0.2 });
  kreisend(b, 0, sy0 + 2.0, tz, 1.0, schwarm(F.tuerkis, 0.9, F.perlmutt), { tempo: -0.65, hub: 0.15 });
  blasen(b, 0.3, BODEN + 5.1, tz + 0.3, { h: 1.0, n: 4 });
  return { rauch: [V(0, BODEN + 5.5, tz)], hoehe: 9.3, zeiger, anker: { turm: TURM } };
};

/** Codehaus = Tauchglocken-Werkstatt: bronzene Glocke mit Bullaugen und Boje, Schuppen mit Zahnrädern und Leuchtplan */
const codehaus: Bauer = (b) => {
  platz(b, F.sand);
  weg(b, 0.95, -0.6);
  const gx = -0.6;
  const gz = -0.5;
  // Tauchglocke auf Stützen
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.52;
    b.teil(zylinder(0.07, 0.11, 0.36, 6), F.bronze, gx + Math.cos(a) * 1.08, BODEN + 0.18, gz + Math.sin(a) * 1.08, { metall: true });
  }
  b.teil(zylinder(1.02, 1.2, 1.55, 16), F.bronze, gx, BODEN + 1.1, gz, { metall: true });
  b.teil(zylinder(1.26, 1.26, 0.12, 16), F.patina, gx, BODEN + 0.36, gz);
  b.teil(zylinder(1.13, 1.15, 0.08, 16), F.patina, gx, BODEN + 0.95, gz);
  b.teil(zylinder(1.06, 1.08, 0.08, 16), F.patina, gx, BODEN + 1.72, gz);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU;
    b.teil(kugel(0.03, 5, 4), F.gold, gx + Math.cos(a) * 1.27, BODEN + 0.36, gz + Math.sin(a) * 1.27, { metall: true });
    b.teil(kugel(0.025, 5, 4), F.gold, gx + Math.cos(a) * 1.085, BODEN + 1.72, gz + Math.sin(a) * 1.085, { metall: true });
  }
  b.teil(halbkugel(1.03, 18), F.patina, gx, BODEN + 1.86, gz, { sy: 0.78, name: 'dach' });
  rippen(b, gx, BODEN + 1.86, gz, 1.04, F.bronze, { n: 8, sy: 0.78, dick: 0.04 });
  for (const a of [-1.65, -0.85, 0.85, 1.65]) fenster(b, gx + Math.sin(a) * 1.105, BODEN + 1.32, gz + Math.cos(a) * 1.105, a, { rund: true, w: 0.36, rahmen: F.gold });
  // Luke mit Handrad
  b.teil(zylinder(0.4, 0.4, 0.1, 14), F.patina, gx, BODEN + 0.88, gz + 1.13, { rx: Math.PI / 2 });
  b.teil(zylinder(0.33, 0.33, 0.08, 14), F.dunkel, gx, BODEN + 0.88, gz + 1.16, { rx: Math.PI / 2 });
  fenster(b, gx, BODEN + 1.0, gz + 1.19, 0, { rund: true, w: 0.2, rahmen: F.gold });
  b.teil(torus(0.1, 0.018), F.gold, gx, BODEN + 0.72, gz + 1.24, { metall: true });
  b.teil(kasten(0.6, 0.1, 0.3, 0.02), F.patina, gx, BODEN + 0.4, gz + 1.3);
  b.teil(kasten(0.6, 0.08, 0.3, 0.02), F.marmorAlt, gx, BODEN + 0.04, gz + 1.55);
  b.teil(kasten(0.6, 0.1, 0.3, 0.02), F.marmorAlt, gx, BODEN + 0.22, gz + 1.42);
  // Deckel mit Ventil, Luftschlauch und Boje
  const oben = BODEN + 1.86 + 0.8;
  b.teil(zylinder(0.22, 0.28, 0.12, 10), F.bronze, gx, oben + 0.04, gz, { metall: true });
  b.teil(torus(0.14, 0.02), F.gold, gx, oben + 0.16, gz, { rx: Math.PI / 2, metall: true });
  b.teil(zylinder(0.025, 0.025, 1.9, 5), F.holzDunkel, gx + 0.14, oben + 1.05, gz, { rz: -0.14 });
  wippend(b, gx + 0.28, oben + 2.05, gz, (u) => {
    u.teil(kugel(0.24, 10, 8), F.koralle, 0, 0, 0);
    u.teil(zylinder(0.245, 0.245, 0.1, 10), F.perlmutt, 0, 0, 0);
    u.teil(zylinder(0.012, 0.012, 0.4, 4), F.holzDunkel, 0, 0.4, 0);
    u.teil(quader(0.2, 0.12, 0.012), F.koralle, 0.1, 0.52, 0);
  }, { hub: 0.09, tempo: 0.9, schaukel: 0.1 });
  // Sehrohr schwenkt, Turbine dreht
  b.teil(zylinder(0.06, 0.08, 0.1, 8), F.bronze, gx - 0.55, BODEN + 2.5, gz + 0.2, { metall: true });
  pendelnd(b, gx - 0.55, BODEN + 2.5, gz + 0.2, (u) => {
    u.teil(zylinder(0.035, 0.035, 0.8, 6), F.patina, 0, 0.4, 0);
    u.teil(kasten(0.1, 0.1, 0.2, 0.02), F.patina, 0, 0.82, 0.05);
    u.teil(zylinder(0.04, 0.04, 0.02, 8), F.qualle, 0, 0.82, 0.155, { rx: Math.PI / 2, leuchten: F.qualle });
  }, { achse: 'y', winkel: 0.9, tempo: 0.5 });
  b.teil(zylinder(0.05, 0.05, 0.3, 6), F.patina, gx - 1.2, BODEN + 1.45, gz + 0.35, { rz: Math.PI / 2 });
  b.teil(torus(0.3, 0.025), F.patina, gx - 1.34, BODEN + 1.45, gz + 0.45);
  drehend(b, gx - 1.34, BODEN + 1.45, gz + 0.45, (u) => {
    u.teil(kugel(0.06, 6, 5), F.gold, 0, 0, 0, { metall: true });
    for (let i = 0; i < 3; i++) u.teil(kasten(0.1, 0.26, 0.02, 0.008), F.gold, Math.sin((i / 3) * TAU) * 0.15, Math.cos((i / 3) * TAU) * 0.15, 0, { rz: -(i / 3) * TAU, ry: 0.5, metall: true });
  }, { tempo: 2.4 });
  // Werkstatt-Schuppen aus Wrackholz
  const wx = 1.4;
  const wz = -0.85;
  b.teil(kasten(1.6, 1.15, 1.4, 0.04), F.holz, wx, BODEN + 0.575, wz);
  for (let i = 0; i < 6; i++) b.teil(quader(0.015, 1.1, 0.015), F.holzDunkel, wx - 0.66 + i * 0.265, BODEN + 0.575, wz + 0.705, { keinSchatten: true });
  b.teil(kasten(1.85, 0.1, 1.7, 0.02), F.patina, wx, BODEN + 1.32, wz + 0.05, { rx: 0.2, name: 'dach2' });
  for (let i = 0; i < 4; i++) b.teil(quader(0.04, 0.03, 1.7), F.bronze, wx - 0.75 + i * 0.5, BODEN + 1.385, wz + 0.05, { rx: 0.2, keinSchatten: true });
  // Leuchtplan („Code“) an der Wand
  const fz = wz + 0.71;
  fenster(b, wx - 0.1, BODEN + 0.72, fz, 0, { w: 0.9, h: 0.5, leuchten: F.qualle, rahmen: F.bronze });
  for (const [lx, ly, lw] of [[-0.25, 0.88, 0.3], [-0.12, 0.8, 0.5], [-0.2, 0.72, 0.36], [-0.02, 0.64, 0.6], [-0.22, 0.56, 0.24]] as const) b.teil(quader(lw, 0.028, 0.012), F.tief, wx + lx - 0.1 + lw / 2 - 0.15, BODEN + ly, fz + 0.05, { keinSchatten: true });
  b.teil(torus(0.09, 0.012), F.koralle, wx + 0.2, BODEN + 0.62, fz + 0.05);
  schild(b, 'TAUCHWERK', wx, BODEN + 1.08, fz + 0.03, 0, 1.2, 0.15, SCHILD);
  fenster(b, wx + 0.81, BODEN + 0.7, wz, Math.PI / 2, { rund: true, w: 0.34, rahmen: F.gold });
  // Zahnräder greifen ineinander
  drehend(b, wx + 0.55, BODEN + 0.75, fz + 0.06, zahnrad(0.17), { tempo: 0.9 });
  drehend(b, wx + 0.6, BODEN + 0.42, fz + 0.06, zahnrad(0.12, F.patina), { tempo: -1.3 });
  // Rohre mit Ventil und Druckmesser, Blasen-Auspuff
  b.teil(zylinder(0.06, 0.06, 0.9, 8), F.patina, 0.55, BODEN + 0.85, wz + 0.3, { rz: Math.PI / 2 });
  b.teil(torus(0.1, 0.018), F.koralle, 0.55, BODEN + 0.97, wz + 0.3, { rx: Math.PI / 2 });
  b.teil(zylinder(0.012, 0.012, 0.1, 4), F.bronze, 0.55, BODEN + 0.92, wz + 0.3);
  b.teil(zylinder(0.09, 0.09, 0.04, 10), F.perlmutt, 0.3, BODEN + 1.05, wz + 0.38, { rx: Math.PI / 2 });
  b.teil(quader(0.012, 0.07, 0.01), F.koralle, 0.31, BODEN + 1.07, wz + 0.405, { rz: -0.6 });
  b.teil(zylinder(0.07, 0.08, 1.4, 8), F.patina, wx + 0.55, BODEN + 1.5, wz - 0.4);
  b.teil(zylinder(0.11, 0.07, 0.1, 8), F.bronze, wx + 0.55, BODEN + 2.22, wz - 0.4, { metall: true });
  blasen(b, wx + 0.55, BODEN + 2.3, wz - 0.4, { h: 1.6, s: 1.3 });
  // Antenne mit Blinklicht
  b.teil(zylinder(0.012, 0.02, 0.9, 5), F.bronze, wx - 0.55, BODEN + 1.8, wz - 0.3);
  pulsierend(b, wx - 0.55, BODEN + 2.28, wz - 0.3, (u) => u.teil(kugel(0.06, 8, 6), F.koralle, 0, 0, 0, { leuchten: F.koralle }), { von: 0.5, bis: 1.3, tempo: 3 });
  b.licht(wx - 0.55, BODEN + 2.28, wz - 0.3, 1.2);
  // Werkbank, halbfertiges Mini-U-Boot, Werkzeug
  b.mit(1.3, BODEN, 0.95, -0.15, () => {
    for (const s of [-1, 1]) {
      b.teil(quader(0.05, 0.3, 0.4), F.holzDunkel, s * 0.3, 0.15, 0);
      b.teil(quader(0.06, 0.04, 0.5), F.holz, s * 0.3, 0.31, 0);
    }
    b.teil(kugel(0.2, 10, 8), F.koralleGelb, 0, 0.52, 0, { sx: 2.0, sy: 0.9 });
    b.teil(kasten(0.2, 0.14, 0.18, 0.04), F.koralleGelb, -0.02, 0.74, 0);
    b.teil(zylinder(0.07, 0.07, 0.03, 10), F.glasHell, 0.2, 0.55, 0.19, { rx: Math.PI / 2, glanz: true });
    b.teil(torus(0.075, 0.014), F.bronze, 0.2, 0.55, 0.2, { metall: true });
    b.teil(quader(0.012, 0.2, 0.012), F.bronze, -0.05, 0.9, 0);
    for (let i = 0; i < 3; i++) b.teil(kasten(0.02, 0.2, 0.08, 0.008), F.bronze, -0.43, 0.52 + Math.cos((i / 3) * TAU) * 0.08, Math.sin((i / 3) * TAU) * 0.08, { rx: (i / 3) * TAU, metall: true });
    b.teil(kasten(0.16, 0.012, 0.1, 0.003), F.tuerkisDunkel, 0.1, 0.64, 0, { rz: -0.1, keinSchatten: true });
  });
  b.teil(kasten(0.36, 0.22, 0.26, 0.02), F.holzDunkel, 0.55, BODEN + 0.11, 1.55);
  b.teil(quader(0.3, 0.03, 0.04), F.bronze, 0.55, BODEN + 0.24, 1.52, { ry: 0.4, metall: true });
  b.teil(zylinder(0.05, 0.05, 0.03, 8), F.gold, 0.6, BODEN + 0.25, 1.62, { metall: true });
  // mechanische Krabbe läuft Probe
  pendler(b, 0.1, BODEN + 0.01, 1.72, 1.3, (u) => {
    krabbe(u, 0.75, F.patina);
    u.teil(zylinder(0.006, 0.006, 0.14, 4), F.gold, 0, 0.2, -0.04);
    u.teil(kugel(0.022, 6, 4), F.koralle, 0, 0.28, -0.04, { leuchten: F.koralle });
  }, { tempo: 0.3 });
  quallenlaterne(b, -2.1, BODEN, 1.5, { h: 1.2 });
  tang(b, 2.25, BODEN, 0.3, { h: 1.5 });
  seegras(b, -2.25, BODEN, -1.9, { h: 0.9 });
  roehren(b, 2.15, BODEN, -1.9, 0.9, F.lila);
  return { rauch: [V(wx + 0.55, BODEN + 2.4, wz - 0.4), V(gx, oben + 0.3, gz)], hoehe: 5.3 };
};

/** Atelier = Korallengarten: Pavillon unter einer Hirnkoralle, Krake malt an der Staffelei, Beete voller Korallen */
const atelier: Bauer = (b) => {
  platz(b, F.sand);
  weg(b, 0.65, 0.4);
  const ax = 0.4;
  const az = -0.65;
  b.teil(zylinder(1.15, 1.22, 1.25, 16), F.muschel, ax, BODEN + 0.625, az);
  b.teil(zylinder(1.28, 1.28, 0.16, 16), F.marmorAlt, ax, BODEN + 0.08, az);
  b.teil(zylinder(1.24, 1.17, 0.1, 16), F.gold, ax, BODEN + 1.26, az);
  for (const a of [-1.35, -0.7, 0.7, 1.35]) fenster(b, ax + Math.sin(a) * 1.18, BODEN + 0.72, az + Math.cos(a) * 1.18, a, { w: 0.46, h: 0.66, bogen: true, rahmen: F.gold, bank: true });
  tuer(b, ax, az + 1.17, 0, F.lila, { w: 0.48, h: 0.86, rahmen: F.gold, bogen: true, beschlag: F.gold, stufe: F.marmorAlt });
  // Hirnkorallen-Kuppel mit Furchen und Farbklecksen
  const ky = BODEN + 1.3;
  b.teil(halbkugel(1.3, 20), F.tuerkis, ax, ky, az, { sy: 0.8, name: 'dach' });
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * TAU + 0.2;
    for (let j = 0; j < 4; j++) {
      const p = 0.3 + j * 0.3 + (k % 2) * 0.12;
      b.teil(quader(0.3, 0.03, 0.035), F.tuerkisDunkel, ax + Math.sin(p) * Math.cos(a + j * 0.16) * 1.305, ky + Math.cos(p) * 1.305 * 0.8, az + Math.sin(p) * Math.sin(a + j * 0.16) * 1.305, { ry: -(a + j * 0.16) + ((j + k) % 2 ? 0.9 : -0.6), rz: -p * (j % 2 ? 0.4 : 1), keinSchatten: true });
    }
  }
  for (const [a, p, f, r] of [[0.9, 0.7, F.korallePink, 0.16], [1.9, 1.0, F.koralleGelb, 0.13], [0.2, 1.15, F.lila, 0.12], [2.6, 0.55, F.perlmutt, 0.11]] as const) b.teil(kugel(r, 8, 5), f, ax + Math.sin(p) * Math.cos(a) * 1.28, ky + Math.cos(p) * 1.28 * 0.8, az + Math.sin(p) * Math.sin(a) * 1.28, { sy: 0.45 });
  // Oberlicht
  b.teil(zylinder(0.3, 0.36, 0.12, 12), F.gold, ax, ky + 1.02, az);
  b.teil(halbkugel(0.28, 12), F.glasHell, ax, ky + 1.08, az, { transparent: 0.36, glanz: true, name: 'dach2' });
  schild(b, 'KORALLENGARTEN', ax, BODEN + 1.12, az + 1.2, 0, 1.3, 0.15, SCHILD);
  // Staffelei mit Meeresbild, der Krake malt
  b.mit(-1.45, BODEN, 1.2, 0.5, () => {
    for (const s of [-1, 1]) b.teil(quader(0.04, 1.1, 0.04), F.holz, s * 0.2, 0.54, 0.05, { rz: s * 0.12 });
    b.teil(quader(0.04, 1.05, 0.04), F.holz, 0, 0.5, -0.18, { rx: -0.3 });
    b.teil(kasten(0.62, 0.5, 0.03, 0.01), F.perlmutt, 0, 0.75, 0.09);
    b.teil(quader(0.54, 0.2, 0.012), F.tuerkis, 0, 0.86, 0.108);
    b.teil(quader(0.54, 0.2, 0.012), F.sandHell, 0, 0.64, 0.108);
    b.teil(zylinder(0.07, 0.07, 0.012, 10), F.koralleGelb, 0.14, 0.9, 0.113, { rx: Math.PI / 2 });
    b.teil(quader(0.04, 0.16, 0.012), F.koralle, -0.12, 0.7, 0.115, { rz: 0.3 });
    b.teil(quader(0.03, 0.12, 0.012), F.korallePink, -0.05, 0.68, 0.115, { rz: -0.4 });
    b.teil(quader(0.03, 0.2, 0.012), F.tang, 0.16, 0.66, 0.115, { rz: 0.1 });
  });
  b.teil(zylinder(0.16, 0.2, 0.3, 8), F.marmor, -0.82, BODEN + 0.15, 1.45);
  krake(b, -0.82, BODEN + 0.28, 1.45, 1.0, F.koralle, -0.7);
  wehend(b, -0.97, BODEN + 0.62, 1.52, (u) => {
    u.teil(zylinder(0.01, 0.01, 0.34, 4), F.holz, -0.15, 0.08, 0, { rz: 1.2 });
    u.teil(kegel(0.022, 0.06, 5), F.korallePink, -0.33, 0.145, 0, { rz: 1.2 });
  }, { achse: 'z', staerke: 0.25, tempo: 2.0 });
  // Farbmuscheln
  [F.koralle, F.koralleGelb, F.tuerkis, F.lila, F.korallePink].forEach((f, i) => {
    b.teil(halbkugel(0.08, 8), F.muschel, -1.75 + i * 0.19, BODEN + 0.05, 1.78 - Math.abs(i - 2) * 0.05, { rx: Math.PI, sy: 0.6, doppelseitig: true });
    b.teil(zylinder(0.06, 0.04, 0.02, 8), f, -1.75 + i * 0.19, BODEN + 0.04, 1.78 - Math.abs(i - 2) * 0.05);
  });
  // Skulptur in Arbeit: Seepferd aus Marmor
  b.mit(1.85, BODEN, 1.3, -0.5, () => {
    b.teil(kasten(0.46, 0.3, 0.46, 0.03), F.marmorAlt, 0, 0.15, 0);
    b.mit(-0.05, 0.3, 0, 0, () => seepferd(b, F.marmor, 1.1, F.marmor));
    b.teil(ikosaeder(0.09, 0), F.marmor, 0.32, 0.06, 0.2, { flach: true });
    b.teil(ikosaeder(0.06, 0), F.marmor, 0.2, 0.04, 0.34, { flach: true });
    b.teil(quader(0.03, 0.03, 0.22), F.bronze, 0.1, 0.33, 0.2, { ry: 0.5, metall: true });
  });
  // Korallengarten in Beeten mit Muschelrand
  const beet = (x: number, z: number, w: number, d: number) => {
    b.teil(kasten(w, 0.07, d, 0.03), F.sandDunkel, x, BODEN + 0.035, z);
    for (let i = 0; i < Math.round((w + d) * 3); i++) {
      const t = i / Math.round((w + d) * 3);
      const lang = t < 0.5;
      b.teil(kugel(0.05, 6, 4), i % 2 ? F.perlmutt : F.muschelRosa, x + (lang ? (t * 4 - 1) * (w / 2) : (i % 2 ? 1 : -1) * (w / 2)), BODEN + 0.07, z + (lang ? d / 2 : ((t - 0.5) * 4 - 1) * (d / 2)), { sy: 0.6 });
    }
  };
  beet(-1.85, -0.75, 0.9, 2.4);
  koralle(b, -1.9, BODEN + 0.06, -1.7, 1.15, F.koralle, 0.3);
  faecher(b, -1.75, BODEN + 0.06, -1.15, 1.0, F.lila, 0.5);
  roehren(b, -1.95, BODEN + 0.06, -0.65, 1.0, F.koralleGelb);
  anemone(b, -1.7, BODEN + 0.06, -0.2, 1.0, F.korallePink);
  koralle(b, -1.95, BODEN + 0.06, 0.2, 0.8, F.korallePink, 2);
  beet(1.95, -1.4, 0.8, 1.3);
  faecher(b, 2.0, BODEN + 0.06, -1.75, 0.9, F.koralle, -0.4);
  koralle(b, 1.95, BODEN + 0.06, -1.15, 0.95, F.koralleGelb, 1.2);
  anemone(b, 2.05, BODEN + 0.06, -0.85, 0.8, F.lila);
  // Muschel-Mobile am Korallenast
  b.teil(zylinder(0.035, 0.06, 1.3, 6), F.koralle, 1.75, BODEN + 0.65, 0.35, { flach: true });
  b.teil(zylinder(0.025, 0.035, 0.5, 5), F.koralle, 1.57, BODEN + 1.4, 0.35, { rz: 0.9, flach: true });
  wehend(b, 1.38, BODEN + 1.52, 0.35, (u) => {
    for (let i = 0; i < 4; i++) {
      u.teil(quader(0.006, 0.14 + i * 0.07, 0.006), F.holzDunkel, -0.12 + i * 0.08, -(0.14 + i * 0.07) / 2, (i % 2) * 0.06);
      u.teil(halbkugel(0.045, 8), [F.muschelRosa, F.perlmutt, F.koralleGelb, F.lila][i]!, -0.12 + i * 0.08, -(0.2 + i * 0.07), (i % 2) * 0.06, { sz: 0.4 });
    }
  }, { staerke: 0.18, tempo: 1.4, achse: 'z' });
  qualle(b, -1.5, BODEN + 2.1, -0.6, 1.3, F.korallePink);
  quallenlaterne(b, 2.1, BODEN, 1.75, { h: 1.2, ry: Math.PI, farbe: F.korallePink });
  seestern(b, 0.95, BODEN, 1.6, 1, F.koralleGelb, 0.2);
  tang(b, 2.25, BODEN, -0.3, { h: 1.6 });
  blasen(b, ax + 0.5, ky + 0.85, az - 0.4, { h: 1.4, s: 1.1 });
  kreisend(b, ax, ky + 1.45, az, 1.2, schwarm(F.korallePink, 0.9, F.lila), { tempo: 0.6 });
  return { rauch: [V(ax + 0.5, ky + 1.0, az - 0.4)], hoehe: 3.2 };
};

/** großes U-Boot (Nase nach +x, Mitte im Ursprung) */
function ubootGross(u: Bausatz) {
  u.teil(kugel(0.46, 14, 10), F.tuerkisDunkel, 0, 0, 0, { sx: 2.25 });
  u.teil(kugel(0.465, 14, 10), F.perlmutt, 0, 0, 0, { sx: 0.5, sy: 0.99, sz: 0.99 });
  u.teil(kasten(1.25, 0.1, 0.42, 0.04), F.koralleGelb, -0.05, 0.42, 0, { name: 'dach' });
  u.teil(kasten(0.5, 0.42, 0.32, 0.12), F.koralleGelb, -0.1, 0.66, 0, { name: 'dach' });
  u.teil(kasten(0.56, 0.05, 0.38, 0.02), F.bronze, -0.1, 0.89, 0, { metall: true });
  fenster(u, -0.1, 0.7, 0.16, 0, { rund: true, w: 0.16, rahmen: F.gold });
  u.teil(zylinder(0.025, 0.025, 0.5, 6), F.bronze, -0.2, 1.12, 0, { metall: true });
  u.teil(kasten(0.14, 0.07, 0.07, 0.02), F.bronze, -0.15, 1.36, 0, { metall: true });
  u.teil(zylinder(0.01, 0.01, 0.4, 4), F.bronze, 0.02, 1.1, 0);
  // Glasnase und Scheinwerfer
  u.teil(kugel(0.3, 12, 8), glas(), 0.78, 0.04, 0);
  u.teil(torus(0.3, 0.03), F.gold, 0.74, 0.04, 0, { ry: Math.PI / 2, metall: true });
  u.teil(kugel(0.07, 8, 6), F.warm, 0.72, -0.3, 0.2, { leuchten: F.warm });
  u.licht(1.0, -0.3, 0.2, 2.0);
  for (const [bx, bz] of [[-0.55, 0.39], [-0.15, 0.45], [0.25, 0.44]] as const) fenster(u, bx, 0.02, bz, 0, { rund: true, w: 0.2, rahmen: F.gold });
  for (let i = 0; i < 9; i++) u.teil(kugel(0.022, 5, 4), F.gold, -0.75 + i * 0.16, 0.24, 0.39 - Math.abs(i - 4.5) * 0.022, { metall: true });
  // Flossen, Ruder, Seitenmotoren
  for (const q of [-1, 1]) {
    u.teil(kasten(0.3, 0.04, 0.34, 0.015), F.koralleGelb, -0.8, 0, q * 0.3);
    u.teil(zylinder(0.07, 0.09, 0.3, 8), F.bronze, 0.1, -0.3, q * 0.4, { rz: Math.PI / 2, metall: true });
  }
  u.teil(kasten(0.3, 0.5, 0.04, 0.015), F.koralleGelb, -0.85, 0.05, 0);
  u.teil(zylinder(0.06, 0.1, 0.16, 8), F.bronze, -1.05, 0, 0, { rz: Math.PI / 2, metall: true });
  drehend(u, -1.16, 0, 0, propeller(0.26), { achse: 'x', tempo: 5 });
}

/** Hafen = U-Boot-Dock: das U-Boot schwebt in den Dockringen, Kran, Kurstafel und Schatzkisten am Kai */
const hafen: Bauer = (b) => {
  b.teil(kasten(PLATZ, 0.14, PLATZ, 0.05), F.marmorDunkel, 0, 0.07, 0);
  b.teil(kasten(PLATZ - 0.1, 0.16, PLATZ - 0.1, 0.04), F.marmorAlt, 0, 0.08, 0);
  // Dockgraben mit Leuchtstreifen
  b.teil(quader(PLATZ - 0.7, 0.02, 2.75), F.tief, 0, 0.172, -0.78, { glanz: true, keinSchatten: true });
  for (const lz of [-2.0, -1.4, -0.2, 0.3]) b.teil(quader(PLATZ - 1.0, 0.01, 0.05), F.qualle, 0, 0.186, lz, { leuchten: F.qualle, keinSchatten: true });
  // Kai
  const kai = 0.22;
  b.teil(kasten(PLATZ - 0.7, 0.22, 1.7, 0.03), F.marmor, 0, 0.11, 1.3);
  b.teil(kasten(PLATZ - 0.6, 0.12, 0.18, 0.02), F.marmorDunkel, 0, 0.22, 0.47);
  for (let i = 0; i < 6; i++) {
    b.teil(quader(0.3, 0.012, 0.1), i % 2 ? F.koralleGelb : F.dunkel, -1.8 + i * 0.72, 0.286, 0.47, { keinSchatten: true });
    b.teil(kugel(0.04, 6, 4), F.warm, -1.95 + i * 0.78, 0.3, 0.6, { leuchten: F.warm });
  }
  // Dockringe und Wiege
  const uy = 1.0;
  const uz = -0.95;
  for (const rx of [-0.75, 0.75]) {
    b.teil(torus(0.9, 0.07), F.patina, rx, uy, uz, { ry: Math.PI / 2 });
    b.teil(kasten(0.3, 0.3, 2.1, 0.04), F.marmorDunkel, rx, 0.3, uz);
    for (let i = 0; i < 6; i++) b.teil(kugel(0.045, 6, 4), i % 2 ? F.koralleGelb : F.warm, rx, uy + Math.cos(((i - 2.5) / 6) * Math.PI) * 0.99, uz + Math.sin(((i - 2.5) / 6) * Math.PI) * 0.99, { leuchten: i % 2 ? F.koralleGelb : F.warm });
  }
  b.teil(zylinder(0.05, 0.05, 1.5, 6), F.patina, 0, uy + 0.9, uz, { rz: Math.PI / 2 });
  wippend(b, 0.1, uy, uz, ubootGross, { hub: 0.05, tempo: 0.9, schaukel: 0.02 });
  blasen(b, -1.25, uy, uz, { h: 1.8, s: 1.5, tempo: 0.5 });
  // Andock-Schlauch vom Kai
  b.teil(zylinder(0.1, 0.1, 0.7, 8), F.glasHell, 0.1, 0.75, 0.05, { rx: Math.PI / 2 - 0.5, transparent: 0.36, glanz: true });
  for (const [yy, zz] of [[0.6, 0.33], [0.9, -0.22]] as const) b.teil(torus(0.11, 0.02), F.patina, 0.1, yy, zz, { rx: -0.5 });
  // Kran
  b.mit(1.75, kai, 1.0, 0, () => {
    b.teil(kasten(0.5, 0.14, 0.5, 0.03), F.marmorDunkel, 0, 0.07, 0);
    for (const [qx, qz] of [[-0.15, -0.15], [0.15, -0.15], [-0.15, 0.15], [0.15, 0.15]] as const) b.teil(quader(0.045, 2.0, 0.045), F.bronze, qx, 1.1, qz, { metall: true });
    for (let i = 0; i < 4; i++) for (const q of [-1, 1]) b.teil(quader(0.03, 0.5, 0.03), F.bronze, q * 0.15, 0.45 + i * 0.45, 0, { rx: i % 2 ? 0.6 : -0.6, metall: true });
    b.teil(kasten(0.42, 0.3, 0.42, 0.04), F.koralleGelb, 0, 2.2, 0);
    fenster(b, 0, 2.22, 0.21, 0, { w: 0.24, h: 0.16, rahmen: F.bronze });
    b.teil(quader(0.07, 0.07, 1.9), F.bronze, 0, 2.42, -0.7, { rx: 0.12, metall: true });
    b.teil(quader(0.03, 0.03, 1.5), F.bronze, 0, 2.6, -0.4, { rx: 0.42, metall: true });
    pendelnd(b, 0, 2.52, -1.5, (u) => {
      u.teil(zylinder(0.008, 0.008, 0.9, 4), F.dunkel, 0, -0.45, 0);
      u.teil(torus(0.05, 0.015), F.bronze, 0, -0.93, 0, { metall: true });
      u.teil(kasten(0.34, 0.26, 0.3, 0.02), F.holz, 0, -1.12, 0);
      u.teil(quader(0.35, 0.04, 0.31), F.gold, 0, -1.12, 0, { metall: true });
    }, { winkel: 0.07, tempo: 0.8, achse: 'x' });
  });
  // Hafenmeisterei
  b.mit(-1.6, kai, 1.05, 0, () => {
    b.teil(zylinder(0.52, 0.56, 0.7, 12), F.marmor, 0, 0.35, 0);
    b.teil(zylinder(0.58, 0.58, 0.07, 12), F.gold, 0, 0.7, 0);
    b.teil(halbkugel(0.56, 14), F.tuerkis, 0, 0.72, 0, { sy: 0.75, name: 'dach2' });
    rippen(b, 0, 0.72, 0, 0.57, F.perlmutt, { n: 6, sy: 0.75, dick: 0.03 });
    fenster(b, 0.28, 0.42, 0.47, 0.55, { rund: true, w: 0.24, rahmen: F.gold });
    tuer(b, -0.12, 0.53, -0.2, F.tuerkisDunkel, { w: 0.3, h: 0.56, rahmen: F.gold, bogen: true, y0: 0, stufen: 0 });
    wimpel(b, 0, 1.14, 0, F.koralle, 0.45);
  });
  // Kurstafel (Handel) und Schild
  b.mit(0.55, kai, 0.72, 0, () => {
    for (const s of [-1, 1]) b.teil(zylinder(0.025, 0.03, 0.55, 5), F.patina, s * 0.36, 0.27, -0.03);
    fenster(b, 0, 0.78, 0, 0, { w: 0.84, h: 0.42, leuchten: F.qualle, rahmen: F.bronze });
    const k = [0.02, 0.12, 0.06, 0.2, 0.14, 0.3];
    k.forEach((v, i) => i && b.teil(quader(Math.hypot(0.13, v - k[i - 1]!) + 0.01, 0.022, 0.012), F.tief, -0.39 + i * 0.13, 0.62 + (v + k[i - 1]!) / 2, 0.05, { rz: Math.atan2(v - k[i - 1]!, 0.13), keinSchatten: true }));
    b.teil(zylinder(0.07, 0.07, 0.02, 10), F.gold, 0.28, 0.66, 0.05, { rx: Math.PI / 2, metall: true });
  });
  schild(b, 'U-BOOT-DOCK', -0.7, kai + 0.62, 0.6, 0, 1.0, 0.2, SCHILD);
  for (const s of [-1, 1]) b.teil(zylinder(0.022, 0.03, 0.55, 5), F.patina, -0.7 + s * 0.4, kai + 0.27, 0.58);
  // Fracht: Truhe mit Münzen, Kisten, Luftflaschen, Poller mit Tau
  truhe(b, -0.55, kai, 1.5, 0.3, 1.0, true);
  kiste(b, 0.45, kai, 1.55, 1.0, F.holz);
  kiste(b, 0.82, kai, 1.4, 0.8, F.holzDunkel, 0.9);
  for (const [lx, f] of [[1.15, F.koralleGelb], [1.33, F.koralle]] as const) {
    b.teil(zylinder(0.075, 0.075, 0.42, 8), f, lx, kai + 0.21, 1.75);
    b.teil(kugel(0.075, 8, 6), f, lx, kai + 0.42, 1.75);
    b.teil(zylinder(0.025, 0.025, 0.08, 6), F.bronze, lx, kai + 0.52, 1.75, { metall: true });
  }
  for (const px of [-2.0, -0.2, 1.1]) {
    b.teil(zylinder(0.07, 0.09, 0.26, 8), F.bronze, px, kai + 0.13, 0.66, { metall: true });
    b.teil(zylinder(0.1, 0.1, 0.04, 8), F.bronze, px, kai + 0.27, 0.66, { metall: true });
    b.teil(torus(0.09, 0.02), F.sandHell, px, kai + 0.15, 0.66, { rx: Math.PI / 2 });
  }
  // Signalmast mit Blinklicht
  b.teil(zylinder(0.03, 0.045, 1.7, 6), F.patina, -2.15, kai + 0.85, 0.3);
  b.teil(zylinder(0.09, 0.06, 0.08, 8), F.bronze, -2.15, kai + 1.72, 0.3, { metall: true });
  pulsierend(b, -2.15, kai + 1.85, 0.3, (u) => u.teil(kugel(0.09, 8, 6), F.koralle, 0, 0, 0, { leuchten: F.koralle }), { von: 0.55, bis: 1.25, tempo: 2.6 });
  b.licht(-2.15, kai + 1.85, 0.3, 1.8);
  kreisend(b, 0, 2.7, uz, 1.7, schwarm(F.koralleGelb, 1, F.tuerkis), { tempo: 0.5 });
  tang(b, -2.25, BODEN, -2.1, { h: 2.0 });
  tang(b, 2.25, BODEN, -2.15, { h: 2.4 });
  koralle(b, 2.2, BODEN, -0.3, 0.8, F.korallePink, 1);
  return { rauch: [V(-0.1, uy + 1.5, uz)], hoehe: 3.3 };
};

/** E284: Schachhaus = Muschel-Halle: aufgestellte Jakobsmuschel als Fassade, davor ein Mosaik-Brett mit Figuren aus Koralle und Perlmutt, ein Seepferd-Springer dreht sich auf der Kuppel */
const schachhaus: Bauer = (b) => {
  platz(b, F.sand);
  const hx = -0.3;
  const hz = -1.3;
  // Halle: Rotunde mit flacher Muschelkuppel
  b.teil(zylinder(1.0, 1.06, 1.25, 16), F.marmor, hx, BODEN + 0.625, hz);
  b.teil(zylinder(1.12, 1.12, 0.12, 16), F.marmorAlt, hx, BODEN + 0.06, hz);
  for (const a of [-2.0, 2.0]) fenster(b, hx + Math.sin(a) * 1.03, BODEN + 0.7, hz + Math.cos(a) * 1.03, a, { w: 0.4, h: 0.6, bogen: true, rahmen: F.gold, bank: true });
  const ky = BODEN + 1.25;
  muschelkuppel(b, hx, ky, hz, 1.05, F.tuerkis, { sy: 0.55, n: 12 });
  // Seepferd als Springer dreht sich über dem Knauf
  drehend(b, hx, ky + 0.68, hz, (u) => {
    u.teil(zylinder(0.09, 0.12, 0.06, 10), F.gold, 0, 0.03, 0, { metall: true });
    u.mit(0, 0.06, 0, 0, () => seepferd(u, F.koralleGelb, 0.9, F.koralle));
  }, { achse: 'y', tempo: 0.45 });
  const schlotPunkt = schlot(b, hx + 0.55, ky + 0.25, hz - 0.45, 0.4);
  // Fassade: aufgestellte Jakobsmuschel – Fächer aus Keilen, Rippen und Perlenrand, Scharnier unten
  const fz = hz + 1.02;
  const L = 1.95;
  const n = 11;
  const spanne = 1.2;
  const da = (2 * spanne) / n;
  const keil = 2 * L * Math.sin(da / 2);
  const tief = L * Math.cos(da / 2);
  for (let i = 0; i < n; i++) {
    const a = -spanne + (i + 0.5) * da;
    b.teil(giebel(keil + 0.01, tief, 0.08), i % 2 ? F.muschel : F.muschelRosa, hx - Math.sin(a) * tief, BODEN + 0.05 + Math.cos(a) * tief, fz, { rz: a + Math.PI, name: i % 2 ? 'dach2' : 'dach' });
  }
  for (let i = 0; i <= n; i++) {
    const a = -spanne + i * da;
    b.teil(zylinder(0.035, 0.02, L, 6), F.muschelRosa, hx - (Math.sin(a) * L) / 2, BODEN + 0.05 + (Math.cos(a) * L) / 2, fz + 0.05, { rz: a });
    b.teil(kugel(0.06, 8, 6), F.perlmutt, hx - Math.sin(a) * L, BODEN + 0.05 + Math.cos(a) * L, fz + 0.03, { glanz: true });
  }
  for (const s of [-1, 1]) b.teil(giebel(0.4, 0.3, 0.1), F.muschelRosa, hx + s * 0.22, BODEN + 0.05, fz + 0.02, { rz: s * 0.4 });
  // Schachbrett-Band quer über die Muschel
  for (let i = 0; i < 14; i++) for (let r = 0; r < 2; r++) b.teil(quader(0.11, 0.1, 0.012), (i + r) % 2 ? F.tief : F.perlmutt, hx - 0.715 + i * 0.11, BODEN + 1.32 - r * 0.1, fz + 0.06, { keinSchatten: true });
  tuer(b, hx, fz + 0.04, 0, F.lila, { w: 0.48, h: 0.86, rahmen: F.gold, bogen: true, beschlag: F.gold, stufe: F.marmorAlt });
  for (const s of [-1, 1]) fenster(b, hx + s * 0.78, BODEN + 0.72, fz + 0.07, 0, { w: 0.34, rund: true, rahmen: F.gold });
  schild(b, 'SCHACH', hx, BODEN + 1.57, fz + 0.08, 0, 0.7, 0.16, SCHILD);
  weg(b, fz + 0.3, hx, 0.6);
  // Mosaik-Brett im Hof, darauf Figuren aus Koralle (rot) und Perlmutt (hell)
  const feld = 0.19;
  const bx = 0.95;
  const bz = 1.15;
  b.teil(kasten(feld * 8 + 0.14, 0.04, feld * 8 + 0.14, 0.02), F.gold, bx, BODEN + 0.02, bz);
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 8; j++) b.teil(quader(feld - 0.012, 0.02, feld - 0.012), (i + j) % 2 ? F.tuerkisDunkel : F.marmor, bx - 3.5 * feld + i * feld, BODEN + 0.045, bz - 3.5 * feld + j * feld, { keinSchatten: true });
  const auf = (i: number, j: number) => [bx - 3.5 * feld + i * feld, BODEN + 0.055, bz - 3.5 * feld + j * feld] as const;
  const hell = F.perlmutt;
  const rot = F.koralle;
  for (const [art, i, j, f] of [
    ['koenig', 6, 7, hell], ['turm', 5, 7, hell], ['bauer', 5, 6, hell], ['bauer', 6, 6, hell], ['springer', 2, 5, hell], ['dame', 3, 4, hell],
    ['koenig', 1, 0, rot], ['turm', 2, 0, rot], ['bauer', 0, 1, rot], ['bauer', 1, 1, rot], ['laeufer', 4, 2, rot], ['springer', 5, 2, rot],
  ] as const) {
    const [x, y, z] = auf(i, j);
    schachfigur(b, art, x, y, z, f, 0.55, f === rot ? Math.PI : 0);
  }
  // große Korallen-Figuren: Turm links vorn, König rechts hinten – mit Polypen besetzt
  const polypen = (x: number, z: number, h: number, r: number, k: number) => {
    for (let i = 0; i < k; i++) {
      const a = i * 2.4;
      b.teil(kugel(0.028, 5, 4), F.koralleGelb, x + Math.cos(a) * r, BODEN + 0.12 + ((i * 0.37) % 1) * h, z + Math.sin(a) * r, { keinSchatten: true });
    }
  };
  schachfigur(b, 'turm', -1.75, BODEN, 1.35, F.koralle, 2.3);
  polypen(-1.75, 1.35, 0.85, 0.2, 10);
  koralle(b, -1.95, BODEN + 1.08, 1.3, 0.45, F.korallePink, 0.5);
  schachfigur(b, 'koenig', 1.85, BODEN, -0.75, F.korallePink, 2.1);
  polypen(1.85, -0.75, 0.85, 0.19, 9);
  // Perlmuschel als Schachuhr: die Perle atmet
  perlmuschel(b, 2.05, BODEN, 1.05, 0.7, { puls: true, licht: 1.2, ry: -0.6 });
  quallenlaterne(b, 0.4, BODEN, 0.1, { h: 1.15, ry: 0, farbe: F.qualle });
  qualle(b, 1.1, BODEN + 2.3, -0.4, 1.1, F.lila);
  seegras(b, -2.1, BODEN, -0.2, { h: 0.6 });
  seegras(b, 1.95, BODEN, -1.9, { h: 0.8 });
  anemone(b, -1.2, BODEN, 2.0, 0.7, F.lila);
  seestern(b, 0.0, BODEN, 2.05, 1, F.koralleGelb, 0.4);
  muschel(b, -1.1, BODEN, 0.55, 0.9, F.muschelRosa, 0.3);
  kreisend(b, hx, ky + 1.3, hz, 1.1, schwarm(F.koralleGelb, 0.85, F.tuerkis), { tempo: 0.55 });
  return { rauch: [schlotPunkt], hoehe: BODEN + 2.4 };
};

const HAUS_DACH = [F.tuerkis, F.lila, F.korallePink, F.koralleGelb, F.perlmutt, F.patina];
const HAUS_WAND = [F.marmor, F.muschel, F.sandHell, F.perlmutt];
const waehle = <T>(liste: readonly T[], rnd: () => number): T => liste[Math.floor(rnd() * liste.length) % liste.length]!;
/** Blasen-Schlot auf einem Dach; gibt den Austrittspunkt zurück */
function schlot(b: Bausatz, x: number, y: number, z: number, h = 0.5) {
  b.teil(zylinder(0.07, 0.09, h, 8), F.patina, x, y + h / 2, z);
  b.teil(zylinder(0.11, 0.07, 0.08, 8), F.gold, x, y + h + 0.02, z, { metall: true });
  blasen(b, x, y + h + 0.1, z, { h: 1.3, n: 4 });
  return V(x, y + h + 0.15, z);
}

/** Jedes weitere Gebäude: Muschelkuppel, Schneckenhaus, Riesen-Amphore, Tempelchen oder Korallenpilz (fest aus rnd) */
const haus: Bauer = (b, g, rnd) => {
  platz(b, F.sand);
  const form = Math.floor(rnd() * 5) % 5;
  const dach = waehle(HAUS_DACH, rnd);
  const wand = waehle(HAUS_WAND, rnd);
  const tuerFarbe = waehle([F.tuerkisDunkel, F.lila, F.holz, F.koralle], rnd);
  let rauch = V(0, 2, 0);
  let hoehe = 3;
  if (form === 0) {
    // Rundhaus mit Muschelkuppel und kleiner Apsis
    weg(b, 0.6);
    const hz = -0.55;
    b.teil(zylinder(1.15, 1.22, 1.25, 16), wand, 0, BODEN + 0.625, hz);
    b.teil(zylinder(1.28, 1.28, 0.16, 16), F.marmorAlt, 0, BODEN + 0.08, hz);
    b.teil(zylinder(1.02, 1.1, 0.34, 16), F.perlmutt, 0, BODEN + 1.42, hz);
    for (let i = 0; i < 6; i++) fenster(b, Math.sin((i / 6) * TAU + 0.52) * 1.07, BODEN + 1.44, hz + Math.cos((i / 6) * TAU + 0.52) * 1.07, (i / 6) * TAU + 0.52, { rund: true, w: 0.2, rahmen: F.gold });
    muschelkuppel(b, 0, BODEN + 1.58, hz, 1.18, dach, { sy: 0.8, n: 10, rippe: dach === F.perlmutt ? F.gold : F.perlmutt });
    for (const a of [-0.8, 0.8]) fenster(b, Math.sin(a) * 1.18, BODEN + 0.72, hz + Math.cos(a) * 1.18, a, { w: 0.3, h: 0.52, bogen: true, rahmen: F.gold, bank: true });
    tuer(b, 0, hz + 1.17, 0, tuerFarbe, { w: 0.48, h: 0.86, rahmen: F.gold, bogen: true, beschlag: F.gold, stufe: F.marmorAlt });
    b.teil(zylinder(0.6, 0.64, 0.8, 12), wand, -1.45, BODEN + 0.4, hz + 0.2);
    muschelkuppel(b, -1.45, BODEN + 0.8, hz + 0.2, 0.64, dach, { sy: 0.8, n: 6, name: 'dach2', rippe: F.perlmutt });
    fenster(b, -1.45 + Math.sin(-0.5) * 0.62, BODEN + 0.45, hz + 0.2 + Math.cos(-0.5) * 0.62, -0.5, { rund: true, w: 0.26, rahmen: F.gold });
    rauch = schlot(b, 0.75, BODEN + 2.1, hz - 0.55, 0.5);
    hoehe = 3.3;
  } else if (form === 1) {
    // Schneckenhaus
    weg(b, 0.65, -0.3);
    const hx = -0.3;
    const hz = -0.5;
    b.teil(zylinder(1.05, 1.12, 0.95, 16), wand, hx, BODEN + 0.475, hz);
    b.teil(zylinder(1.18, 1.18, 0.16, 16), F.marmorAlt, hx, BODEN + 0.08, hz);
    const top = schneckenturm(b, hx, BODEN + 0.95, hz, 1.1, 5, dach, dach === F.perlmutt ? F.muschelRosa : F.perlmutt, { stufe: 0.44, fenster: true });
    for (const a of [-0.9, 0.9]) fenster(b, hx + Math.sin(a) * 1.08, BODEN + 0.55, hz + Math.cos(a) * 1.08, a, { w: 0.28, h: 0.44, bogen: true, rahmen: F.gold });
    tuer(b, hx, hz + 1.07, 0, tuerFarbe, { w: 0.46, h: 0.78, rahmen: F.gold, bogen: true, beschlag: F.gold, stufe: F.marmorAlt });
    // Anbau: Mündung der Schnecke als Vordach
    b.teil(kasten(1.1, 0.8, 1.0, 0.06), wand, 1.35, BODEN + 0.4, hz + 0.1);
    b.teil(halbkugel(0.72, 12), dach, 1.35, BODEN + 0.8, hz + 0.1, { sy: 0.5, name: 'dach2' });
    fenster(b, 1.35, BODEN + 0.45, hz + 0.61, 0, { w: 0.36, h: 0.36, rahmen: F.gold, kreuz: true, bank: true });
    rauch = V(hx, top + 0.1, hz);
    blasen(b, hx, top, hz, { h: 1.3, n: 4 });
    hoehe = top + 0.3;
  } else if (form === 2) {
    // Riesen-Amphore, in der man wohnt (liegt, Hals nach rechts)
    weg(b, 0.75, -0.35);
    const hx = -0.35;
    const hz = -0.4;
    const ton = waehle([F.bronze, F.muschelRosa, F.sandDunkel], rnd);
    b.teil(kugel(1.0, 16, 10), ton, hx, BODEN + 0.8, hz, { sx: 1.45, sy: 0.98, sz: 1.02 });
    b.teil(halbkugel(1.015, 16), dach, hx, BODEN + 1.15, hz, { sx: 1.38, sy: 0.64, sz: 0.98, name: 'dach' });
    for (const q of [-0.5, 0.5]) b.teil(torus(0.94, 0.04), F.gold, hx + q * 1.3, BODEN + 0.8, hz, { ry: Math.PI / 2, sx: 0.86, sy: 0.86 });
    b.teil(zylinder(0.4, 0.55, 0.7, 12), ton, hx + 1.6, BODEN + 0.85, hz, { rz: -Math.PI / 2 });
    b.teil(zylinder(0.52, 0.4, 0.14, 12), dunkler(ton, 0.08), hx + 2.0, BODEN + 0.85, hz, { rz: -Math.PI / 2 });
    fenster(b, hx + 2.08, BODEN + 0.85, hz, Math.PI / 2, { rund: true, w: 0.56, rahmen: F.gold });
    for (const q of [-1, 1]) b.teil(torus(0.3, 0.06), dunkler(ton, 0.08), hx + 1.25, BODEN + 1.45, hz + q * 0.5, { rx: q * 0.5 });
    // Eingangserker
    b.teil(kasten(0.86, 1.05, 0.5, 0.05), F.marmor, hx, BODEN + 0.52, hz + 0.9);
    b.teil(giebel(0.96, 0.3, 0.56), F.marmorAlt, hx, BODEN + 1.05, hz + 0.9);
    tuer(b, hx, hz + 1.15, 0, tuerFarbe, { w: 0.44, h: 0.8, rahmen: F.gold, bogen: true, beschlag: F.gold, stufe: F.marmorAlt });
    for (const fx of [-0.95, 0.9]) fenster(b, hx + fx, BODEN + 0.85, hz + 1.02 * Math.sqrt(1 - (fx / 1.45) ** 2) - 0.02, fx * 0.45, { rund: true, w: 0.34, rahmen: F.gold });
    for (const fx of [-1.2, 1.1]) b.teil(ikosaeder(0.3, 0), F.marmorDunkel, hx + fx, BODEN + 0.1, hz + 0.55, { flach: true });
    rauch = schlot(b, hx - 0.5, BODEN + 1.7, hz - 0.2, 0.4);
    hoehe = 2.6;
  } else if (form === 3) {
    // Tempelchen mit Glaskuppel
    weg(b, 0.95);
    const hz = -0.5;
    b.teil(kasten(3.1, 0.12, 2.6, 0.03), F.marmorAlt, 0, BODEN + 0.06, hz);
    const y0 = BODEN + 0.12;
    b.teil(kasten(2.3, 1.3, 1.7, 0.04), wand, 0, y0 + 0.65, hz - 0.2);
    for (const fx of [-1.05, -0.36, 0.36, 1.05]) saeuleAntik(b, fx, hz + 0.95, 1.3, { y0, r: 0.09 });
    b.teil(kasten(2.7, 0.14, 2.35, 0.02), F.marmor, 0, y0 + 1.37, hz + 0.05);
    b.teil(giebel(2.7, 0.5, 0.2), F.marmor, 0, y0 + 1.44, hz + 1.1);
    perle(b, 0, y0 + 1.63, hz + 1.2, 0.08, F.gold);
    for (const s of [-1, 1]) b.teil(kasten(1.5, 0.07, 2.4, 0.02), dach, s * 0.68, y0 + 1.7, hz + 0.05, { rz: -s * 0.355, name: s < 0 ? 'dach' : 'dach2' });
    glaskuppel(b, 0, y0 + 1.82, hz - 0.3, 0.55, { name: 'dach2', n: 6 });
    tuer(b, 0, hz + 0.65, 0, tuerFarbe, { w: 0.46, h: 0.85, rahmen: F.gold, bogen: true, beschlag: F.gold, y0 });
    for (const fx of [-0.72, 0.72]) fenster(b, fx, y0 + 0.7, hz + 0.65, 0, { w: 0.28, h: 0.5, bogen: true, rahmen: F.gold });
    for (const s of [-1, 1]) fenster(b, s * 1.15, y0 + 0.7, hz - 0.2, (s * Math.PI) / 2, { w: 0.28, h: 0.5, bogen: true, rahmen: F.gold });
    rauch = schlot(b, 0.85, y0 + 1.6, hz - 0.7, 0.45);
    hoehe = 3.0;
  } else {
    // Korallenpilz
    weg(b, 0.55);
    const hz = -0.45;
    b.teil(zylinder(0.78, 1.02, 1.75, 14), wand, 0, BODEN + 0.875, hz);
    b.teil(zylinder(1.1, 1.1, 0.16, 14), F.marmorAlt, 0, BODEN + 0.08, hz);
    b.teil(zylinder(1.55, 0.85, 0.3, 16), F.perlmutt, 0, BODEN + 1.82, hz);
    for (let i = 0; i < 12; i++) b.teil(quader(0.03, 0.03, 0.7), F.muschelRosa, Math.sin((i / 12) * TAU) * 1.15, BODEN + 1.8, hz + Math.cos((i / 12) * TAU) * 1.15, { ry: (i / 12) * TAU, rx: -0.42, keinSchatten: true });
    b.teil(halbkugel(1.6, 20), dach, 0, BODEN + 1.95, hz, { sy: 0.55, name: 'dach' });
    for (const [a, p, r] of [[0.5, 0.5, 0.2], [2.0, 0.9, 0.24], [3.4, 0.6, 0.17], [4.9, 1.0, 0.2], [1.2, 1.2, 0.15], [5.8, 0.35, 0.14]] as const) b.teil(kugel(r, 8, 5), dach === F.perlmutt ? F.muschelRosa : F.perlmutt, Math.sin(p) * Math.cos(a) * 1.58, BODEN + 1.95 + Math.cos(p) * 1.58 * 0.55, hz + Math.sin(p) * Math.sin(a) * 1.58, { sy: 0.3 });
    tuer(b, 0, hz + 0.98, 0, tuerFarbe, { w: 0.44, h: 0.8, rahmen: F.gold, bogen: true, beschlag: F.gold, stufe: F.marmorAlt });
    for (const [a, yy] of [[-0.95, 0.75], [0.95, 0.75], [0, 1.35], [-1.9, 1.2], [1.9, 1.2]] as const) {
      const rr = 1.02 - (yy / 1.75) * 0.24;
      fenster(b, Math.sin(a) * rr, BODEN + yy, hz + Math.cos(a) * rr, a, { rund: true, w: 0.28, rahmen: F.gold });
    }
    // kleiner Pilz daneben
    b.teil(zylinder(0.2, 0.28, 0.7, 8), wand, 1.6, BODEN + 0.35, hz + 0.5);
    b.teil(halbkugel(0.55, 12), dach, 1.6, BODEN + 0.7, hz + 0.5, { sy: 0.55, name: 'dach2' });
    fenster(b, 1.6, BODEN + 0.4, hz + 0.75, 0, { rund: true, w: 0.16, rahmen: F.gold });
    rauch = schlot(b, -0.6, BODEN + 2.55, hz - 0.3, 0.4);
    hoehe = 3.2;
  }
  // rundherum: Namensschild, Laterne, Pflanzen, Fundstücke
  pfostenschild(b, g.name.toUpperCase().slice(0, 14), -1.95, 1.72, 0.3, 0.86);
  quallenlaterne(b, 2.1, BODEN, 1.65, { h: 1.15, ry: Math.PI, farbe: waehle([F.qualle, F.warm, F.korallePink], rnd) });
  tang(b, rnd() < 0.5 ? -2.2 : 2.2, BODEN, -2.0, { h: 1.5 + rnd() * 0.8 });
  seegras(b, rnd() < 0.5 ? 2.2 : -2.25, BODEN, -1.2 + rnd() * 1.2, { h: 0.6 + rnd() * 0.3 });
  const fund = Math.floor(rnd() * 4);
  if (fund === 0) amphore(b, 1.75, BODEN, 1.15, 1, { liegend: rnd() < 0.5, ry: rnd() * 3 });
  else if (fund === 1) koralle(b, 1.9, BODEN, 0.9, 0.9, waehle(BUNT, rnd), rnd() * 3);
  else if (fund === 2) perlmuschel(b, 1.8, BODEN, 1.1, 0.8, { ry: -0.5 });
  else roehren(b, 1.9, BODEN, 1.0, 0.9, waehle(BUNT, rnd));
  anemone(b, -2.1, BODEN, 0.6 + rnd() * 0.4, 0.8, waehle(BUNT, rnd));
  seestern(b, 0.9 + rnd() * 0.5, BODEN, 1.6, 0.9, waehle([F.koralle, F.koralleGelb, F.lila], rnd), rnd() * 3);
  muschel(b, -1.1 - rnd() * 0.3, BODEN, 1.5, 1, F.muschelRosa, rnd() * 3);
  kreisend(b, 0, hoehe + 0.2, -0.5, 1.3, schwarm(waehle(BUNT, rnd), 0.9, F.perlmutt), { tempo: rnd() < 0.5 ? 0.55 : -0.6 });
  return { rauch: [rauch], hoehe: hoehe + 0.3 };
};

/** Baustelle: halbe Rotunde, Kuppelgerippe, Gerüst aus Wrackholz, Bojen – eine Krabbe schuftet */
const baustelle: Bauer = (b) => {
  platz(b, F.sandDunkel);
  const hz = -0.5;
  b.teil(zylinder(1.3, 1.3, 0.14, 16), F.marmorAlt, 0, BODEN + 0.07, hz);
  // unfertige Mauer: Bogenstücke verschiedener Höhe
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    const h = [1.1, 0.9, 0.5, 0.3, 0.7, 1.2, 1.25, 1.0, 0.45, 0.8][i]!;
    if (i === 0) continue;
    b.teil(kasten(0.74, h, 0.2, 0.03), i % 2 ? F.marmor : F.marmorAlt, Math.sin(a) * 1.12, BODEN + 0.14 + h / 2, hz + Math.cos(a) * 1.12, { ry: a });
  }
  // Kuppelgerippe (noch ohne Schale)
  rippen(b, 0, BODEN + 1.4, hz, 1.15, F.patina, { n: 6, dick: 0.05 });
  b.teil(zylinder(0.14, 0.14, 0.06, 8), F.patina, 0, BODEN + 2.55, hz);
  for (let i = 0; i < 6; i++) b.teil(zylinder(0.03, 0.04, 1.3, 5), F.holz, Math.cos((i / 6) * TAU) * 1.15, BODEN + 0.75, hz + Math.sin((i / 6) * TAU) * 1.15);
  // Gerüst
  for (const gx of [-1.55, 1.55]) for (const gz of [hz - 0.6, hz + 0.6]) b.teil(quader(0.06, 2.3, 0.06), F.holz, gx, BODEN + 1.15, gz);
  for (const gx of [-1.55, 1.55]) {
    b.teil(kasten(0.3, 0.05, 1.5, 0.01), F.holzDunkel, gx, BODEN + 1.2, hz);
    b.teil(quader(0.04, 0.04, 1.3), F.holz, gx, BODEN + 1.6, hz);
    b.teil(quader(0.04, 1.6, 0.04), F.holz, gx, BODEN + 0.7, hz, { rx: 0.75 });
  }
  b.teil(quader(3.16, 0.05, 0.05), F.holz, 0, BODEN + 2.28, hz - 0.6);
  // Flaschenzug mit Marmorblock (pendelt)
  b.teil(quader(0.06, 0.06, 1.0), F.holz, 0.6, BODEN + 2.3, hz - 0.2);
  pendelnd(b, 0.6, BODEN + 2.28, hz + 0.25, (u) => {
    u.teil(zylinder(0.008, 0.008, 0.8, 4), F.dunkel, 0, -0.4, 0);
    u.teil(kasten(0.36, 0.26, 0.3, 0.02), F.marmor, 0, -0.93, 0);
    u.teil(quader(0.37, 0.03, 0.31), F.holzDunkel, 0, -0.93, 0);
  }, { winkel: 0.08, tempo: 0.9 });
  // Marmorblöcke, Sandhaufen, Werkzeug
  for (const [sx, sz, s, yy] of [[1.6, 1.3, 1, 0], [1.2, 1.5, 0.8, 0], [1.4, 1.38, 0.7, 0.26]] as const) b.teil(kasten(0.42 * s, 0.26 * s, 0.32 * s, 0.02), s === 0.8 ? F.marmorAlt : F.marmor, sx, BODEN + 0.13 * s + yy, sz, { ry: s });
  b.teil(kugel(0.38, 8, 6), F.sandHell, -1.6, BODEN + 0.08, 1.2, { sy: 0.5 });
  b.teil(quader(0.03, 0.6, 0.03), F.holz, -1.45, BODEN + 0.35, 1.25, { rz: 0.5 });
  b.teil(kasten(0.16, 0.18, 0.02, 0.01), F.bronze, -1.62, BODEN + 0.1, 1.25, { rz: 0.5, metall: true });
  saeuleAntik(b, -0.9, 1.35, 0.7, { bruch: true });
  // Absperr-Bojen an einer Leine
  for (let i = 0; i < 5; i++) {
    const bx = -1.2 + i * 0.6;
    b.teil(zylinder(0.006, 0.006, 0.3, 4), F.dunkel, bx, BODEN + 0.15, 1.72);
    b.teil(kugel(0.09, 8, 6), i % 2 ? F.koralle : F.perlmutt, bx, BODEN + 0.36, 1.72);
    if (i < 4) b.teil(quader(0.6, 0.012, 0.012), F.holzDunkel, bx + 0.3, BODEN + 0.33, 1.72);
  }
  schild(b, 'IM BAU', 2.0, BODEN + 0.62, 1.55, -0.4, 0.7, 0.22, { grund: F.koralleGelb, schrift: F.dunkel, rahmen: F.holzDunkel });
  for (const s of [-1, 1]) b.teil(quader(0.04, 0.6, 0.04), F.holz, 2.0 + s * 0.26, BODEN + 0.3, 1.55 + s * 0.11);
  // Bau-Krabbe mit Helm trägt einen Stein hin und her
  pendler(b, 0.15, BODEN + 0.01, 1.2, 1.4, (u) => {
    krabbe(u, 1.0, F.koralle);
    u.teil(halbkugel(0.07, 8), F.koralleGelb, 0, 0.14, 0);
    u.teil(kasten(0.12, 0.08, 0.1, 0.01), F.marmor, 0.17, 0.24, 0.1);
  }, { tempo: 0.25 });
  seegras(b, -2.2, BODEN, -1.8, { h: 0.7 });
  seegras(b, 2.2, BODEN, -0.5, { h: 0.5, fest: true });
  return { rauch: [], hoehe: 2.9 };
};

const gebaeude: Record<GebaeudeArt, Bauer> = { rathaus, uni, bibliothek, post, marktplatz, corpshaus, bank, boerse, einkaufsladen, kirchturm, codehaus, atelier, hafen, schachhaus, haus, baustelle };

// ---- Deko -----------------------------------------------------------------------------------------------

/** Zufall aus dem Ort (für Deko, die keinen eigenen rnd braucht) */
const ortZufall = (x: number, z: number) => {
  let s = Math.abs(Math.round(x * 8) * 73856093 + Math.round(z * 8) * 19349663) % 2147483646 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

const deko: Record<DekoArt, DekoBauer> = {
  // Muschelhütte (2 × 2 Felder): Rundbau mit Kuppel oder kleines Schneckenhaus
  haeuschen: (b, x, z, ry) => {
    const rnd = ortZufall(x, z);
    const dach = waehle(HAUS_DACH, rnd);
    const wand = waehle(HAUS_WAND, rnd);
    b.mit(x, 0.03, z, ry, () => {
      b.teil(zylinder(0.86, 0.9, 0.1, 14), F.marmorAlt, 0, 0.05, -0.1);
      b.teil(zylinder(0.72, 0.78, 0.8, 14), wand, 0, 0.45, -0.1);
      if (rnd() < 0.6) {
        b.teil(zylinder(0.8, 0.74, 0.07, 14), F.gold, 0, 0.86, -0.1);
        muschelkuppel(b, 0, 0.88, -0.1, 0.8, dach, { sy: 0.78, n: 8, rippe: dach === F.perlmutt ? F.gold : F.perlmutt });
      } else schneckenturm(b, 0, 0.84, -0.1, 0.78, 4, dach, F.perlmutt, { stufe: 0.34 });
      tuer(b, 0, 0.66, 0, waehle([F.tuerkisDunkel, F.lila, F.holz], rnd), { w: 0.34, h: 0.6, rahmen: F.gold, bogen: true, beschlag: F.gold, y0: 0, stufe: F.marmorAlt });
      for (const a of [-0.95, 0.95]) fenster(b, Math.sin(a) * 0.755, 0.5, -0.1 + Math.cos(a) * 0.755, a, { rund: true, w: 0.24, rahmen: F.gold });
      if (rnd() < 0.5) anemone(b, 0.78, 0, 0.72, 0.7, waehle(BUNT, rnd));
      else muschel(b, -0.75, 0, 0.75, 0.9, F.muschelRosa, 0.6);
      seegras(b, rnd() < 0.5 ? -0.85 : 0.85, 0, -0.75, { h: 0.5, fest: true });
    });
  },
  // Geweihkoralle als Baum
  baum: (b, x, z, _ry, rnd) => {
    const f = waehle([F.koralle, F.korallePink, F.koralleGelb, F.lila], rnd);
    const s = 0.9 + rnd() * 0.3;
    b.mit(x, 0, z, rnd() * 6, () => {
      b.teil(zylinder(0.09, 0.15, 0.6, 7), f, 0, 0.3, 0, { flach: true });
      koralle(b, 0, 0.45, 0, 1.75, f, 0);
      koralle(b, 0.05, 0.3, 0.05, 1.2, f, 1.7);
    }, s);
  },
  // hoher Seetang – wogt
  tanne: (b, x, z, _ry, rnd) => {
    tang(b, x, 0, z, { h: 1.7 + rnd() * 0.7 });
    tang(b, x + 0.16, 0, z + 0.1, { h: 1.0 + rnd() * 0.4, fest: true });
    b.teil(ikosaeder(0.14, 0), F.marmorDunkel, x - 0.08, 0.05, z + 0.05, { flach: true });
  },
  // Anemonen-Gruppe
  busch: (b, x, z, _ry, rnd) => {
    for (let i = 0; i < 3; i++) anemone(b, x + (rnd() - 0.5) * 0.45, 0, z + (rnd() - 0.5) * 0.45, 0.8 + rnd() * 0.5, waehle(BUNT, rnd));
    seegras(b, x + 0.1, 0, z - 0.1, { h: 0.35, n: 4, fest: true });
  },
  // Korallenbeet mit Muschelrand
  blumen: (b, x, z, ry, rnd) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(0.98, 0.08, 0.98, 0.03), F.sandDunkel, 0, 0.04, 0);
      for (let i = 0; i < 12; i++) {
        const t = (i / 12) * 4;
        const k = Math.floor(t);
        const u = (t - k - 0.5) * 0.9;
        b.teil(kugel(0.055, 6, 4), i % 2 ? F.perlmutt : F.muschelRosa, k === 0 ? u : k === 1 ? 0.47 : k === 2 ? -u : -0.47, 0.08, k === 0 ? -0.47 : k === 1 ? u : k === 2 ? 0.47 : -u, { sy: 0.6 });
      }
      for (let i = 0; i < 9; i++) {
        const px = -0.28 + (i % 3) * 0.28 + (rnd() - 0.5) * 0.08;
        const pz = -0.28 + Math.floor(i / 3) * 0.28 + (rnd() - 0.5) * 0.08;
        const f = waehle(BUNT, rnd);
        const w = rnd();
        if (w < 0.35) {
          b.teil(zylinder(0.012, 0.016, 0.16, 4), F.tang, px, 0.15, pz);
          b.teil(kugel(0.055, 6, 4), f, px, 0.25, pz, { sy: 0.6 });
          b.teil(kugel(0.025, 5, 4), F.warm, px, 0.27, pz);
        } else if (w < 0.6) b.teil(ikosaeder(0.09, 0), f, px, 0.13, pz, { flach: true });
        else for (let k = 0; k < 3; k++) b.teil(kegel(0.02, 0.2, 4), f, px + Math.cos(k * 2.1) * 0.04, 0.17, pz + Math.sin(k * 2.1) * 0.04, { rz: -Math.cos(k * 2.1) * 0.3, rx: Math.sin(k * 2.1) * 0.3, flach: true });
      }
    }),
  laterne: (b, x, z, ry) => quallenlaterne(b, x, 0, z, { h: 1.3, ry }),
  // Muschelbank: Marmorsitz, aufgeklappte Schale als Lehne
  bank: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(0.92, 0.08, 0.34, 0.03), F.marmor, 0, 0.3, 0);
      for (const s of [-1, 1]) {
        b.teil(zylinder(0.07, 0.1, 0.27, 7), F.korallePink, s * 0.33, 0.135, 0, { flach: true });
        b.teil(kugel(0.05, 6, 4), F.perlmutt, s * 0.46, 0.36, 0.1);
      }
      b.teil(halbkugel(0.46, 12), F.muschelRosa, 0, 0.32, -0.16, { sz: 0.22 });
      for (let i = -2; i <= 2; i++) b.teil(quader(0.025, 0.36, 0.02), F.perlmutt, Math.sin(i * 0.5) * 0.22, 0.32 + Math.cos(i * 0.5) * 0.22, -0.065, { rz: -i * 0.5, keinSchatten: true });
    }),
  // Blasen-Brunnen
  brunnen: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(zylinder(0.42, 0.48, 0.3, 12), F.marmor, 0, 0.15, 0);
      b.teil(zylinder(0.47, 0.47, 0.06, 12), F.marmorAlt, 0, 0.3, 0);
      b.teil(zylinder(0.38, 0.38, 0.02, 12), F.tief, 0, 0.32, 0, { glanz: true });
      b.teil(zylinder(0.18, 0.18, 0.03, 10), F.qualle, 0, 0.325, 0, { leuchten: F.qualle });
      b.teil(zylinder(0.06, 0.09, 0.42, 7), F.marmor, 0, 0.5, 0);
      b.teil(halbkugel(0.24, 10), F.muschelRosa, 0, 0.8, 0, { rx: Math.PI, sy: 0.4, doppelseitig: true });
      for (let i = 0; i < 6; i++) muschel(b, Math.cos((i / 6) * TAU) * 0.45, 0.32, Math.sin((i / 6) * TAU) * 0.45, 0.5, i % 2 ? F.muschel : F.muschelRosa, -(i / 6) * TAU + Math.PI / 2);
      blasen(b, 0, 0.78, 0, { h: 1.5, n: 5, s: 1.7, tempo: 0.45 });
      b.licht(0, 0.5, 0, 1.6);
    }),
  // Riff-Felsen mit Seepocken, kleinem Bewuchs und Seestern
  felsen: (b, x, z, _ry, rnd) =>
    b.mit(x, 0, z, rnd() * 6, () => {
      const s = 1 + rnd() * 0.4;
      b.teil(ikosaeder(0.34 * s, 0), F.marmorDunkel, 0, 0.17 * s, 0, { flach: true, sy: 0.75 });
      b.teil(ikosaeder(0.2 * s, 0), F.tuerkisDunkel, 0.28 * s, 0.1, 0.14, { flach: true, sy: 0.8 });
      b.teil(ikosaeder(0.15 * s, 0), F.marmorDunkel, -0.26 * s, 0.07, 0.18, { flach: true });
      for (let i = 0; i < 4; i++) b.teil(zylinder(0.014, 0.035, 0.04, 5), F.sandHell, Math.cos(i * 1.9) * 0.2 * s, 0.26 * s + Math.sin(i * 2.7) * 0.05, Math.sin(i * 1.9) * 0.2 * s, { keinSchatten: true });
      if (rnd() < 0.6) roehren(b, 0.05, 0.3 * s, -0.05, 0.5, waehle(BUNT, rnd));
      else anemone(b, 0, 0.32 * s, 0, 0.6, waehle(BUNT, rnd));
      seestern(b, 0.3, 0, -0.3, 0.8, F.koralle, rnd() * 3);
    }),
  // Korallenhecke
  hecke: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      const rnd = ortZufall(x, z);
      b.teil(kasten(FELD * 0.98, 0.14, 0.4, 0.05), F.marmorDunkel, 0, 0.07, 0);
      for (let i = 0; i < 5; i++) {
        const px = -0.5 + i * 0.25;
        const f = BUNT[(i + Math.floor(rnd() * 5)) % 5]!;
        b.teil(ikosaeder(0.17 + rnd() * 0.05, 1), f, px, 0.3 + rnd() * 0.06, (rnd() - 0.5) * 0.08, { flach: true, sy: 1.2 });
        b.teil(kugel(0.07, 6, 4), heller(f, 0.1), px + 0.06, 0.5 + rnd() * 0.05, 0.05);
      }
    }),
  // umgedrehtes Beiboot als Schuppen
  schuppen: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(0.9, 0.4, 0.75, 0.03), F.holz, 0, 0.2, 0);
      b.teil(kugel(0.5, 12, 8), F.holzDunkel, 0, 0.38, 0, { sx: 1.1, sy: 0.75, sz: 0.85 });
      b.teil(quader(1.12, 0.05, 0.05), F.bronze, 0, 0.76, 0, { metall: true });
      for (const q of [-0.25, 0.25]) b.teil(torus(0.4, 0.02), F.holz, q, 0.38, 0, { ry: Math.PI / 2, sy: 0.93 });
      b.teil(kasten(0.3, 0.36, 0.03, 0.01), F.dunkel, 0, 0.19, 0.38);
      fenster(b, 0.3, 0.45, 0.39, 0, { rund: true, w: 0.14, rahmen: F.bronze });
      seegras(b, -0.5, 0, 0.3, { h: 0.3, n: 4, fest: true });
    }),
  // Tau-Zaun mit Muscheln zwischen Korallenpfosten
  zaun: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      for (const s of [-1, 0, 1]) {
        b.teil(zylinder(0.035, 0.05, 0.55, 6), F.koralle, s * 0.6, 0.275, 0, { flach: true });
        b.teil(kugel(0.055, 6, 4), F.perlmutt, s * 0.6, 0.58, 0);
      }
      for (const yy of [0.22, 0.42]) b.teil(quader(FELD, 0.03, 0.03), F.sandHell, 0, yy, 0);
      for (const px of [-0.3, 0.3]) b.teil(halbkugel(0.07, 8), F.muschelRosa, px, 0.28, 0.02, { sz: 0.4 });
    }),
  // antikes Mauerstück, oben abgebrochen
  mauer: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(FELD, 0.62, 0.32, 0.03), F.marmorAlt, 0, 0.31, 0);
      b.teil(kasten(FELD + 0.02, 0.02, 0.34, 0.005), F.marmorDunkel, 0, 0.32, 0, { keinSchatten: true });
      for (const [px, w, h] of [[-0.42, 0.36, 0.2], [-0.02, 0.3, 0.12], [0.38, 0.4, 0.26]] as const) b.teil(kasten(w, h, 0.32, 0.02), F.marmor, px, 0.62 + h / 2, 0);
      b.teil(kugel(0.1, 6, 4), F.tang, 0.3, 0.9, 0.05, { sy: 0.5, flach: true });
      for (let i = 0; i < 3; i++) b.teil(zylinder(0.012, 0.03, 0.035, 5), F.sandDunkel, -0.4 + i * 0.3, 0.2 + i * 0.13, 0.165, { rx: Math.PI / 2, keinSchatten: true });
    }),
  // Flaschenpost-Kasten: Muschel mit Schlitz auf einem Patina-Pfahl
  briefkasten: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(zylinder(0.03, 0.045, 0.75, 6), F.patina, 0, 0.375, 0);
      b.teil(kugel(0.19, 10, 8), F.koralleGelb, 0, 0.85, 0, { sy: 0.75, sz: 0.8 });
      b.teil(quader(0.2, 0.025, 0.02), F.dunkel, 0, 0.88, 0.15);
      b.teil(zylinder(0.04, 0.04, 0.02, 8), F.koralle, 0, 0.78, 0.15, { rx: Math.PI / 2 });
      flasche(b, 0.1, 0.98, 0, 0.8, F.tuerkis);
    }),
  // Amphore mit Seepflanze
  kuebel: (b, x, z, _ry, rnd) => {
    b.teil(zylinder(0.19, 0.12, 0.3, 10), F.bronze, x, 0.15, z);
    b.teil(zylinder(0.21, 0.19, 0.05, 10), dunkler(F.bronze, 0.08), x, 0.3, z);
    for (const q of [-1, 1]) b.teil(torus(0.05, 0.013), dunkler(F.bronze, 0.08), x + q * 0.2, 0.2, z);
    seegras(b, x, 0.3, z, { h: 0.45, n: 5, fest: true });
    b.teil(kugel(0.05, 6, 4), waehle(BUNT, rnd), x + 0.07, 0.42, z + 0.05);
  },
  // Treibholz-Stapel mit Anker
  holzstapel: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) b.teil(zylinder(0.085, 0.09, 0.8, 7), (r + i) % 2 ? F.holz : F.holzDunkel, -0.27 + i * 0.18 + r * 0.09, 0.09 + r * 0.16, 0, { rx: Math.PI / 2 });
      b.teil(quader(0.04, 0.5, 0.04), F.bronze, 0.47, 0.25, 0.3, { rz: 0.3, metall: true });
      b.teil(torus(0.16, 0.025), F.bronze, 0.52, 0.12, 0.3, { metall: true });
      seestern(b, -0.1, 0.5, 0.1, 0.8, F.koralle, 1);
    }),
  wegweiser: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      dreizack(b, 0, 0, 0, 1.5, F.patina);
      schild(b, 'PALAST →', 0.22, 0.95, 0.03, 0, 0.62, 0.18, SCHILD);
      schild(b, '← MARKT', -0.22, 0.7, 0.03, 0, 0.62, 0.18, SCHILD);
      muschel(b, 0.12, 0, 0.12, 0.8, F.muschelRosa, 0.5);
    }),
  // Schwamm-Turm, um den Putzerfischchen schwirren
  bienenstock: (b, x, z) => {
    for (let i = 0; i < 4; i++) b.teil(zylinder(0.2 - i * 0.035, 0.23 - i * 0.035, 0.16, 9), i % 2 ? F.koralleGelb : dunkler(F.koralleGelb, 0.07), x, 0.08 + i * 0.16, z, { flach: true });
    b.teil(zylinder(0.07, 0.07, 0.012, 8), F.dunkel, x, 0.645, z);
    for (const [a, yy] of [[0.5, 0.2], [2.4, 0.38], [4.4, 0.28]] as const) b.teil(zylinder(0.03, 0.03, 0.02, 6), F.dunkel, x + Math.cos(a) * 0.2, yy, z + Math.sin(a) * 0.2, { rx: Math.PI / 2, ry: -a + Math.PI / 2 });
    kreisend(b, x, 0.5, z, 0.36, schwarm(F.tuerkis, 0.4, F.koralleGelb), { tempo: 1.6, hub: 0.12 });
  },
  // tiefes blaues Loch mit Leuchtalgen
  teich: (b, x, z) => {
    b.teil(zylinder(0.56, 0.6, 0.07, 14), F.marmorDunkel, x, 0.035, z, { flach: true });
    b.teil(zylinder(0.48, 0.48, 0.02, 14), F.tief, x, 0.075, z, { glanz: true });
    b.teil(zylinder(0.3, 0.3, 0.02, 12), F.dunkel, x, 0.08, z);
    for (let i = 0; i < 5; i++) b.teil(kugel(0.03, 5, 4), F.qualle, x + Math.cos(i * 1.4) * 0.38, 0.09, z + Math.sin(i * 1.4) * 0.38, { leuchten: F.qualle });
    seegras(b, x - 0.42, 0.05, z + 0.25, { h: 0.4, n: 4, fest: true });
    muschel(b, x + 0.42, 0.06, z + 0.3, 0.7, F.muschelRosa, 1);
  },
  // Leuchtpilze = kleine leuchtende Seefedern
  pilze: (b, x, z, _ry, rnd) => {
    for (let i = 0; i < 4; i++) {
      const px = x + (rnd() - 0.5) * 0.6;
      const pz = z + (rnd() - 0.5) * 0.6;
      const s = 0.7 + rnd() * 0.6;
      const f = i % 2 ? F.qualle : F.korallePink;
      b.teil(zylinder(0.02 * s, 0.03 * s, 0.14 * s, 5), F.perlmutt, px, 0.07 * s, pz);
      b.teil(halbkugel(0.08 * s, 8), f, px, 0.13 * s, pz, { leuchten: f });
    }
  },
  // geernteter Tang: Bündel und Dreizack-Forke
  heuballen: (b, x, z, _ry, rnd) => {
    b.teil(zylinder(0.36, 0.36, 0.6, 10), F.tang, x, 0.36, z, { rz: Math.PI / 2 });
    for (const q of [-0.15, 0.15]) b.teil(torus(0.365, 0.02), F.sandHell, x + q, 0.36, z, { ry: Math.PI / 2 });
    b.teil(kegel(0.3, 0.4, 7), F.tangHell, x + 0.45, 0.2, z + 0.3, { flach: true });
    dreizack(b, x - 0.38, 0, z + 0.3, 0.9, F.bronze, { rz: 0.3 + rnd() * 0.1 });
  },
};

// ---- Figuren --------------------------------------------------------------------------------------------

const HAUT_MEER = '#9fdccb';
const BART = '#eef4ee';

/** Bürgermeister = Meereskönig: Korallenkrone, Wellenbart, Muschel-Schultern, Tang-Umhang, Dreizack */
const koenig = (): Kostuem => ({
  hemd: F.tuerkisDunkel,
  hose: F.tief,
  schuhe: F.gold,
  haut: HAUT_MEER,
  augen: F.tief,
  ohneGegenstand: true,
  extras: ({ koerper, arme, beine, kopf }, teil) => {
    // Krone: Goldreif, Zacken abwechselnd Gold und Koralle, Perlen
    teil(kopf, zylinder(0.155, 0.145, 0.08, 12), F.gold, 0, 0.16, 0, { metall: true });
    for (let i = 0; i < 6; i++) teil(kopf, kegel(0.032, i % 2 ? 0.13 : 0.1, 5), i % 2 ? F.koralle : F.gold, Math.sin((i / 6) * TAU) * 0.135, i % 2 ? 0.26 : 0.245, Math.cos((i / 6) * TAU) * 0.135, { metall: i % 2 === 0 });
    teil(kopf, kugel(0.03, 6, 5), F.perlmutt, 0, 0.16, 0.155, { glanz: true });
    // Haare, Brauen, Schnurrbart, langer Wellenbart
    teil(kopf, kasten(0.31, 0.24, 0.12, 0.05), BART, 0, -0.03, -0.11);
    for (const s of [-1, 1]) {
      teil(kopf, kasten(0.06, 0.2, 0.14, 0.02), BART, s * 0.155, -0.06, -0.02);
      teil(kopf, quader(0.07, 0.022, 0.02), BART, s * 0.065, 0.075, 0.155, { rz: -s * 0.25 });
      teil(kopf, kasten(0.1, 0.035, 0.03, 0.012), BART, s * 0.06, -0.045, 0.17, { rz: s * 0.35 });
    }
    teil(kopf, kasten(0.25, 0.12, 0.09, 0.03), BART, 0, -0.12, 0.115);
    teil(kopf, kasten(0.2, 0.12, 0.08, 0.03), BART, 0, -0.21, 0.125);
    teil(kopf, kasten(0.14, 0.1, 0.07, 0.03), BART, 0, -0.29, 0.13);
    teil(kopf, kegel(0.05, 0.12, 6), BART, 0, -0.38, 0.13, { rx: Math.PI });
    // Flossenohren
    for (const s of [-1, 1]) teil(kopf, kegel(0.04, 0.12, 4), F.tuerkis, s * 0.2, 0.02, -0.02, { rz: -s * 1.1 });
    // Muschel-Schulterstücke, Perlenkette, Gürtel mit Muschelschnalle
    for (const s of [-1, 1]) {
      teil(koerper, halbkugel(0.095, 10), F.perlmutt, s * 0.21, 0.7, 0, { glanz: true });
    }
    for (let i = -1; i <= 1; i++) teil(koerper, kugel(0.026, 6, 5), F.perlmutt, i * 0.07, 0.665 - (1 - Math.abs(i)) * 0.03, 0.115, { glanz: true });
    teil(koerper, kugel(0.035, 8, 6), F.koralle, 0, 0.59, 0.12, { glanz: true });
    teil(koerper, kasten(0.34, 0.055, 0.24, 0.02), F.gold, 0, 0.4, 0, { metall: true });
    teil(koerper, zylinder(0.045, 0.045, 0.02, 10), F.perlmutt, 0, 0.4, 0.125, { rx: Math.PI / 2, glanz: true });
    // Schuppen am Gewand
    for (let i = 0; i < 3; i++) teil(koerper, kugel(0.04, 6, 4), F.tuerkis, -0.08 + i * 0.08, 0.49, 0.105);
    // Umhang aus Tang mit Goldsaum und Kragen
    teil(koerper, kasten(0.42, 0.64, 0.05, 0.02), F.tang, 0, 0.4, -0.145, { rx: 0.09 });
    teil(koerper, quader(0.42, 0.04, 0.055), F.gold, 0, 0.1, -0.175, { rx: 0.09, metall: true });
    teil(koerper, kasten(0.4, 0.07, 0.3, 0.03), F.tangHell, 0, 0.735, -0.01);
    // Schuppen-Beinlinge mit Flossensaum
    for (const bein of beine) teil(bein, kasten(0.13, 0.04, 0.14, 0.01), F.tuerkis, 0, -0.26, 0);
    // Armreife und Dreizack in der rechten Hand
    for (const arm of arme) teil(arm, kasten(0.1, 0.035, 0.11, 0.01), F.gold, 0, -0.24, 0, { metall: true });
    const hand = arme[1]!;
    teil(hand, zylinder(0.016, 0.016, 1.0, 6), F.gold, 0.02, -0.04, 0.09, { metall: true });
    teil(hand, quader(0.2, 0.026, 0.026), F.gold, 0.02, 0.4, 0.09, { metall: true });
    for (const q of [-0.09, 0, 0.09]) teil(hand, kegel(0.022, q ? 0.16 : 0.24, 5), F.gold, 0.02 + q, q ? 0.49 : 0.53, 0.09, { metall: true });
    teil(hand, kugel(0.028, 6, 5), F.perlmutt, 0.02, 0.36, 0.09, { glanz: true });
  },
});

/** Agent = Taucher: Kugelhelm aus Glas und Bronze; api blau, Abo orange; Helfer tragen gelbe Sauerstoffflaschen */
const taucher = (o: { motor: string; helfer: boolean; gebaeude: string }): Kostuem => {
  const farbe = o.motor === 'api' ? '#2f6fd8' : '#f08a2a';
  let h = 0;
  for (let i = 0; i < o.gebaeude.length; i++) h = (h * 31 + o.gebaeude.charCodeAt(i)) >>> 0;
  const akzent = [F.qualle, F.perlmutt, F.korallePink, F.warm][h % 4]!;
  return {
    hemd: farbe,
    hose: dunkler(farbe, 0.12),
    schuhe: '#2a3a44',
    extras: ({ koerper, arme, beine, kopf }, teil) => {
      // Helm: Bronzekragen mit Schrauben, Glaskugel, Kappe, Bullaugen-Ring, Helmlampe
      teil(kopf, zylinder(0.2, 0.235, 0.09, 12), F.bronze, 0, -0.175, 0, { metall: true });
      teil(kopf, kugel(0.235, 14, 10), '#cfeff2', 0, 0.02, 0, { transparent: 0.3, glanz: true });
      teil(kopf, halbkugel(0.243, 12), F.bronze, 0, 0.11, 0, { metall: true });
      teil(kopf, torus(0.125, 0.018), F.gold, 0, 0.0, 0.205, { metall: true });
      for (const s of [-1, 1]) teil(kopf, zylinder(0.055, 0.055, 0.04, 8), F.bronze, s * 0.235, 0.02, 0, { rz: Math.PI / 2, metall: true });
      teil(kopf, zylinder(0.04, 0.05, 0.06, 8), F.gold, 0, 0.36, 0, { metall: true });
      teil(kopf, kugel(0.038, 8, 6), akzent, 0, 0.41, 0, { leuchten: akzent });
      // Brustplatte mit Ventil, Bleigürtel
      teil(koerper, kasten(0.26, 0.15, 0.04, 0.02), F.bronze, 0, 0.63, 0.105, { metall: true });
      teil(koerper, zylinder(0.032, 0.032, 0.03, 8), F.gold, 0, 0.63, 0.135, { rx: Math.PI / 2, metall: true });
      teil(koerper, kasten(0.34, 0.05, 0.24, 0.02), '#2a3a44', 0, 0.42, 0);
      teil(koerper, kasten(0.09, 0.07, 0.03, 0.01), F.bronze, 0, 0.42, 0.125, { metall: true });
      teil(koerper, quader(0.03, 0.2, 0.012), akzent, 0, 0.52, 0.112);
      // Armstreifen, Handschuh-Manschetten, Knieschützer, Bleischuhe
      for (const arm of arme) {
        teil(arm, kasten(0.1, 0.035, 0.11, 0.01), akzent, 0, -0.07, 0);
        teil(arm, kasten(0.1, 0.04, 0.11, 0.01), F.bronze, 0, -0.25, 0, { metall: true });
      }
      for (const bein of beine) {
        teil(bein, kasten(0.135, 0.035, 0.19, 0.01), F.bronze, 0, -0.345, 0.02, { metall: true });
      }
      if (o.helfer) {
        // Helfer: zwei gelbe Sauerstoffflaschen, Schlauch zum Helm
        for (const s of [-1, 1]) {
          teil(koerper, zylinder(0.065, 0.065, 0.34, 8), '#ffd23d', s * 0.075, 0.56, -0.165);
          teil(koerper, kugel(0.065, 8, 6), '#ffd23d', s * 0.075, 0.73, -0.165);
          teil(koerper, zylinder(0.02, 0.02, 0.05, 6), F.bronze, s * 0.075, 0.81, -0.165, { metall: true });
        }
        teil(koerper, kasten(0.3, 0.04, 0.05, 0.01), '#2a3a44', 0, 0.56, -0.17);
        teil(koerper, zylinder(0.015, 0.015, 0.2, 5), '#2a3a44', 0.075, 0.87, -0.11, { rx: 0.6 });
      } else teil(koerper, kasten(0.2, 0.22, 0.07, 0.03), dunkler(farbe, 0.2), 0, 0.56, -0.14);
    },
  };
};

/** Bewohner: Meermann, Fischhändlerin, Kind, Krabben-Bote, Gelehrter, Wache, Meerfrau, Perlentaucher-Kind */
const bewohner = (i: number, rnd: () => number): Kostuem => {
  const art = i % 8;
  const bunt = waehle([F.tuerkis, F.korallePink, F.koralleGelb, F.lila, F.tangHell], rnd);
  const haar = waehle([F.tang, F.koralle, F.lila, '#3a5a6a', F.koralleGelb], rnd);
  if (art === 0)
    return {
      hemd: bunt,
      hose: F.tuerkisDunkel,
      schuhe: F.tief,
      haut: HAUT_MEER,
      augen: F.tief,
      extras: ({ koerper, arme, kopf }, teil) => {
        teil(kopf, halbkugel(0.18, 12), haar, 0, 0.02, -0.01);
        for (let k = 0; k < 2; k++) teil(kopf, kegel(0.05, 0.16, 4), haar, -0.05 + k * 0.1, 0.2, -0.03, { rz: 0.2 - k * 0.4 });
        for (const s of [-1, 1]) teil(kopf, kegel(0.04, 0.12, 4), F.tuerkis, s * 0.2, 0.02, -0.02, { rz: -s * 1.1 });
        teil(koerper, torus(0.11, 0.014), F.perlmutt, 0, 0.7, 0.02, { rx: Math.PI / 2 - 0.35 });
        teil(koerper, kasten(0.34, 0.05, 0.24, 0.02), F.gold, 0, 0.4, 0);
      },
    };
  if (art === 1)
    return {
      hemd: F.korallePink,
      hose: F.muschel,
      schuhe: F.holz,
      ohneGegenstand: true,
      extras: ({ koerper, arme, kopf }, teil) => {
        // Kopftuch, Schürze, Rock, Korb mit Fischen
        teil(kopf, halbkugel(0.185, 12), F.koralleGelb, 0, 0.01, -0.01);
        teil(kopf, kegel(0.06, 0.14, 5), F.koralleGelb, 0, -0.06, -0.18, { rx: -2.2 });
        teil(koerper, zylinder(0.19, 0.25, 0.3, 10), F.muschel, 0, 0.26, 0);
        teil(koerper, kasten(0.22, 0.42, 0.02, 0.01), F.perlmutt, 0, 0.4, 0.125);
        teil(koerper, quader(0.34, 0.03, 0.235), F.perlmutt, 0, 0.44, 0);
        const hand = arme[1]!;
        teil(hand, zylinder(0.11, 0.08, 0.1, 8), F.sandDunkel, 0.03, -0.38, 0.08);
        for (const [fx, f] of [[-0.03, F.tuerkis], [0.05, F.koralleGelb], [0.1, F.korallePink]] as const) {
          teil(hand, kasten(0.05, 0.14, 0.03, 0.015), f, fx, -0.3, 0.08, { rz: fx * 3 });
        }
      },
    };
  if (art === 2 || art === 7)
    return {
      hemd: art === 2 ? F.koralleGelb : F.tuerkis,
      hose: art === 2 ? F.tuerkis : F.lila,
      schuhe: F.koralle,
      haut: art === 2 ? HAUT_MEER : '#f5c9a0',
      groesse: art === 2 ? 0.68 : 0.76,
      ohneGegenstand: true,
      extras: ({ koerper, arme, kopf }, teil) => {
        teil(kopf, halbkugel(0.18, 12), haar, 0, 0.02, -0.01);
        if (art === 2) {
          // Seestern im Haar, Blasenring in der Hand
          teil(kopf, zylinder(0.06, 0.06, 0.02, 5), F.koralle, 0.1, 0.15, 0.09, { rx: Math.PI / 2 - 0.5 });
          teil(arme[1]!, zylinder(0.01, 0.01, 0.22, 4), F.holz, 0.02, -0.3, 0.12, { rx: 0.9 });
          teil(arme[1]!, torus(0.055, 0.01), F.koralleGelb, 0.02, -0.2, 0.25);
          teil(arme[1]!, kugel(0.05, 8, 6), F.blase, 0.02, -0.12, 0.34, { transparent: 0.6, glanz: true });
          teil(arme[1]!, kugel(0.03, 6, 5), F.blase, 0.08, -0.02, 0.4, { transparent: 0.6, glanz: true });
        } else {
          // Taucherbrille, Netz mit Perlen
          teil(kopf, kasten(0.26, 0.08, 0.05, 0.02), F.koralle, 0, 0.035, 0.15);
          teil(kopf, kasten(0.2, 0.05, 0.02, 0.01), '#cfeff2', 0, 0.035, 0.18, { glanz: true });
          teil(kopf, torus(0.175, 0.012), F.dunkel, 0, 0.035, 0, { rx: Math.PI / 2 });
          teil(arme[1]!, kugel(0.085, 8, 6), F.sandHell, 0.02, -0.4, 0.06, { transparent: 0.7 });
          for (const [px, py] of [[0.03, -0.4], [-0.03, -0.37]] as const) teil(arme[1]!, kugel(0.03, 6, 5), F.perlmutt, 0.02 + px, py, 0.06, { glanz: true });
        }
        teil(koerper, kasten(0.33, 0.04, 0.23, 0.01), F.perlmutt, 0, 0.42, 0);
      },
    };
  if (art === 3)
    return {
      // Krabben-Bote: Panzerkopf mit Stielaugen, Scheren, Posttasche
      hemd: F.koralle,
      hose: dunkler(F.koralle, 0.1),
      schuhe: dunkler(F.koralle, 0.18),
      haut: F.koralle,
      kopf: false,
      groesse: 0.86,
      ohneGegenstand: true,
      extras: ({ koerper, arme, kopf }, teil) => {
        teil(kopf, kasten(0.4, 0.22, 0.28, 0.09), F.koralle, 0, -0.02, 0);
        for (const s of [-1, 1]) {
          teil(kopf, zylinder(0.014, 0.014, 0.12, 5), F.koralle, s * 0.08, 0.14, 0.08);
          teil(kopf, kugel(0.04, 8, 6), F.perlmutt, s * 0.08, 0.22, 0.08);
        }
        teil(kopf, quader(0.1, 0.018, 0.01), F.dunkel, 0, -0.06, 0.142);
        for (const arm of arme) {
          teil(arm, kugel(0.08, 8, 6), F.koralle, 0, -0.33, 0.02);
          teil(arm, kegel(0.035, 0.14, 5), F.muschelRosa, -0.03, -0.44, 0.03, { rz: Math.PI - 0.25 });
          teil(arm, kegel(0.03, 0.12, 5), F.muschelRosa, 0.04, -0.43, 0.03, { rz: Math.PI + 0.3 });
        }
        teil(koerper, kasten(0.22, 0.17, 0.07, 0.02), F.holz, 0.13, 0.42, 0.13);
        teil(koerper, kasten(0.16, 0.1, 0.02, 0.005), F.perlmutt, 0.13, 0.5, 0.15, { rz: 0.15 });
        teil(koerper, quader(0.03, 0.44, 0.012), F.holz, 0, 0.56, 0.115, { rz: 0.75 });
        teil(koerper, kasten(0.12, 0.05, 0.1, 0.02), F.tuerkis, 0, 0.74, 0);
      },
    };
  if (art === 4)
    return {
      // alter Gelehrter: lange Robe, weißer Bart, Perlenbrille, Schriftrolle
      hemd: F.lila,
      hose: dunkler(F.lila, 0.1),
      schuhe: F.holzDunkel,
      ohneGegenstand: true,
      groesse: 0.95,
      extras: ({ koerper, arme, kopf }, teil) => {
        teil(koerper, zylinder(0.17, 0.24, 0.34, 10), F.lila, 0, 0.23, 0);
        teil(koerper, kasten(0.36, 0.06, 0.26, 0.03), F.perlmutt, 0, 0.735, 0);
        teil(kopf, zylinder(0.12, 0.16, 0.1, 10), dunkler(F.lila, 0.1), 0, 0.17, 0);
        for (const s of [-1, 1]) {
          teil(kopf, kasten(0.05, 0.14, 0.12, 0.02), BART, s * 0.16, -0.02, -0.03);
          teil(kopf, torus(0.04, 0.008), F.gold, s * 0.06, 0.03, 0.17);
        }
        teil(kopf, kasten(0.22, 0.12, 0.08, 0.03), BART, 0, -0.12, 0.12);
        teil(kopf, kasten(0.16, 0.14, 0.07, 0.03), BART, 0, -0.23, 0.125);
        teil(kopf, kegel(0.05, 0.16, 6), BART, 0, -0.36, 0.125, { rx: Math.PI });
        teil(arme[1]!, zylinder(0.04, 0.04, 0.26, 8), F.muschel, 0.02, -0.32, 0.09, { rz: Math.PI / 2 });
        for (const s of [-1, 1]) teil(arme[1]!, zylinder(0.045, 0.045, 0.03, 8), F.koralle, 0.02 + s * 0.13, -0.32, 0.09, { rz: Math.PI / 2 });
        teil(arme[0]!, zylinder(0.014, 0.018, 0.75, 5), F.holz, -0.02, -0.15, 0.09);
        teil(arme[0]!, kugel(0.04, 8, 6), F.qualle, -0.02, 0.25, 0.09, { leuchten: F.qualle });
      },
    };
  if (art === 5)
    return {
      // Wache: Muschelhelm mit Flossenkamm, Schuppenpanzer, Dreizack, Schild
      hemd: F.patina,
      hose: F.tuerkisDunkel,
      schuhe: F.bronze,
      haut: HAUT_MEER,
      augen: F.tief,
      ohneGegenstand: true,
      extras: ({ koerper, arme, kopf }, teil) => {
        teil(kopf, halbkugel(0.19, 12), F.bronze, 0, 0.02, 0, { metall: true });
        teil(kopf, kasten(0.03, 0.14, 0.26, 0.01), F.koralle, 0, 0.2, -0.02);
        teil(kopf, zylinder(0.195, 0.195, 0.03, 12), F.gold, 0, 0.03, 0, { metall: true });
        for (let r = 0; r < 2; r++) for (let k = 0; k < 2; k++) teil(koerper, kugel(0.055, 6, 4), F.bronze, -0.06 + k * 0.12, 0.63 - r * 0.1, 0.09, { metall: true });
        teil(koerper, kasten(0.34, 0.05, 0.24, 0.02), F.gold, 0, 0.4, 0, { metall: true });
        for (const s of [-1, 1]) teil(koerper, halbkugel(0.08, 8), F.bronze, s * 0.21, 0.7, 0, { metall: true });
        teil(arme[0]!, zylinder(0.15, 0.15, 0.03, 10), F.muschelRosa, -0.07, -0.2, 0.02, { rz: Math.PI / 2 });
        const hand = arme[1]!;
        teil(hand, zylinder(0.014, 0.014, 0.95, 6), F.bronze, 0.02, -0.06, 0.09, { metall: true });
        teil(hand, quader(0.18, 0.024, 0.024), F.bronze, 0.02, 0.36, 0.09, { metall: true });
        for (const q of [-0.08, 0, 0.08]) teil(hand, kegel(0.02, q ? 0.14 : 0.2, 5), F.bronze, 0.02 + q, q ? 0.44 : 0.47, 0.09, { metall: true });
      },
    };
  return {
    // Meerfrau: langes Haar, Muschel-Oberteil, Schuppenrock, Seestern im Haar
    hemd: HAUT_MEER,
    hose: bunt,
    schuhe: bunt,
    haut: HAUT_MEER,
    augen: F.tief,
    extras: ({ koerper, kopf, beine }, teil) => {
      teil(kopf, halbkugel(0.185, 12), haar, 0, 0.01, -0.01);
      teil(kopf, kasten(0.3, 0.42, 0.1, 0.04), haar, 0, -0.16, -0.13, { rx: 0.12 });
      teil(kopf, zylinder(0.055, 0.055, 0.02, 5), F.koralleGelb, -0.1, 0.14, 0.1, { rx: Math.PI / 2 - 0.5 });
      for (const s of [-1, 1]) teil(koerper, halbkugel(0.07, 8), F.muschelRosa, s * 0.075, 0.6, 0.085, { rx: 1.3 });
      teil(koerper, torus(0.1, 0.012), F.perlmutt, 0, 0.71, 0.02, { rx: Math.PI / 2 - 0.3 });
      teil(koerper, zylinder(0.17, 0.22, 0.2, 10), bunt, 0, 0.36, 0);
      for (let k = 0; k < 4; k++) teil(koerper, kegel(0.06, 0.1, 4), heller(bunt, 0.1), Math.sin((k / 4) * TAU + 0.8) * 0.19, 0.24, Math.cos((k / 4) * TAU + 0.8) * 0.19, { rx: Math.PI });
      for (const bein of beine) teil(bein, kasten(0.13, 0.03, 0.2, 0.01), heller(bunt, 0.1), 0, -0.345, 0.04);
    },
  };
};

// ---- Fahrzeuge ------------------------------------------------------------------------------------------

/** kleines U-Boot: Glaskanzel, Propeller dreht, schwebt */
function miniUboot(farbe: string, i: number): Fahrzeug {
  return fahrzeugAus(
    (b) => {
      b.mit(0, 0.3, 0, 0, () => {
        b.teil(kugel(0.2, 12, 8), farbe, 0, 0, 0, { sx: 2.2, sy: 0.95, sz: 1.05 });
        b.teil(kugel(0.203, 12, 8), F.perlmutt, 0.02, 0, 0, { sx: 0.3, sy: 0.95, sz: 1.05 });
        b.teil(kugel(0.14, 10, 8), glas(), 0.2, 0.1, 0, { sx: 1.25 });
        b.teil(torus(0.13, 0.018), F.bronze, 0.1, 0.12, 0, { ry: Math.PI / 2, rx: 0, rz: 0.55, metall: true });
        b.teil(kasten(0.14, 0.12, 0.12, 0.04), dunkler(farbe, 0.08), -0.1, 0.2, 0);
        b.teil(zylinder(0.012, 0.012, 0.16, 5), F.bronze, -0.12, 0.33, 0, { metall: true });
        b.teil(kasten(0.06, 0.03, 0.03, 0.008), F.bronze, -0.1, 0.41, 0, { metall: true });
        for (const q of [-1, 1]) {
          fenster(b, -0.08, 0, q * 0.205, q > 0 ? 0 : Math.PI, { rund: true, w: 0.1, rahmen: F.gold });
          b.teil(kasten(0.14, 0.02, 0.12, 0.008), dunkler(farbe, 0.08), -0.36, 0, q * 0.12);
          b.teil(zylinder(0.035, 0.045, 0.14, 6), F.bronze, 0.05, -0.17, q * 0.13, { rz: Math.PI / 2, metall: true });
        }
        b.teil(kasten(0.14, 0.2, 0.02, 0.008), dunkler(farbe, 0.08), -0.38, 0.03, 0);
        b.teil(kugel(0.035, 6, 5), F.warm, 0.42, -0.07, 0, { leuchten: F.warm });
        drehend(b, -0.48, 0, 0, propeller(0.13), { achse: 'x', tempo: 9 });
        if (i % 2) b.teil(kasten(0.2, 0.012, 0.012, 0.004), F.gold, 0.1, -0.1, 0.2);
      });
    },
    {
      tick: (obj, t) => {
        obj.position.y = 0.05 + Math.sin(t * 1.8 + i) * 0.035;
        obj.rotation.z = Math.sin(t * 1.3 + i * 2) * 0.04;
      },
    },
  );
}
/** Seepferdchen mit Reiter: hüpft im Schwimmtakt */
function seepferdReiter(farbe: string, i: number): Fahrzeug {
  const fell = [F.koralleGelb, F.korallePink, F.tuerkis, F.lila, F.koralle][i % 5]!;
  return fahrzeugAus(
    (b) => {
      b.mit(-0.05, 0.12, 0, 0, () => {
        seepferd(b, fell, 1.25, heller(fell, 0.12));
        // Zaumzeug, Satteldecke in der Fahrzeugfarbe
        b.teil(kasten(0.2, 0.06, 0.24, 0.02), farbe, -0.06, 0.52, 0);
        b.teil(torus(0.07, 0.012), F.gold, 0.1, 0.7, 0, { ry: Math.PI / 2, metall: true });
        b.teil(quader(0.22, 0.012, 0.012), F.holzDunkel, 0.02, 0.68, 0.08, { rz: -0.5 });
        // Reiter
        b.teil(kasten(0.14, 0.2, 0.17, 0.04), farbe, -0.1, 0.66, 0);
        for (const q of [-1, 1]) b.teil(kasten(0.06, 0.18, 0.06, 0.02), dunkler(farbe, 0.12), -0.06, 0.5, q * 0.12, { rz: -0.4 });
        b.teil(kugel(0.075, 8, 6), HAUT_MEER, -0.09, 0.84, 0);
        b.teil(halbkugel(0.082, 8), F.muschelRosa, -0.09, 0.85, 0);
        b.teil(kegel(0.03, 0.08, 4), F.koralle, -0.09, 0.95, 0);
        b.teil(kasten(0.1, 0.12, 0.02, 0.008), farbe, -0.22, 0.6, 0, { rz: 0.3 });
      });
    },
    {
      massstab: 0.8,
      tick: (obj, t) => {
        obj.position.y = Math.abs(Math.sin(t * 3.2 + i)) * 0.07;
        obj.rotation.z = Math.sin(t * 3.2 + i) * 0.07;
      },
    },
  );
}
/** Schildkröten-Taxi: Flossen schlagen, der Kopf nickt, oben eine Sänfte */
function schildkroeteTaxi(farbe: string, i: number): Fahrzeug {
  return fahrzeugAus(
    (b) => {
      b.mit(0, 0.22, 0, 0, () => {
        b.teil(kugel(0.26, 12, 8), F.tangHell, 0, 0, 0, { sx: 1.5, sy: 0.35, sz: 0.9 });
        b.teil(halbkugel(0.27, 12), F.tang, -0.02, 0, 0, { sx: 1.4, sy: 0.7, sz: 0.88 });
        for (const [px, pz] of [[0, 0], [0.19, 0.1], [0.19, -0.1], [-0.2, 0.1], [-0.2, -0.1], [0, 0.17], [0, -0.17]] as const) b.teil(zylinder(0.07, 0.085, 0.03, 6), F.tuerkisDunkel, -0.02 + px, 0.185 - (Math.abs(px) + Math.abs(pz)) * 0.25, pz, { keinSchatten: true });
        // Kopf nickt
        b.lebendig(0.36, 0.02, 0, (u) => {
          u.teil(kugel(0.085, 8, 6), F.tangHell, 0.08, 0.02, 0, { sx: 1.3 });
          for (const q of [-1, 1]) u.teil(kugel(0.016, 5, 4), F.dunkel, 0.13, 0.05, q * 0.06);
        }, (obj, t) => void (obj.rotation.z = Math.sin(t * 1.6 + i) * 0.18));
        // Flossen schlagen
        for (const q of [-1, 1])
          b.lebendig(0.12, 0, q * 0.2, (u) => {
            u.teil(kugel(0.1, 8, 4), F.tangHell, 0.08, 0, q * 0.14, { sx: 1.0, sy: 0.18, sz: 1.6 });
            u.teil(kugel(0.07, 8, 4), F.tangHell, -0.32, 0, q * 0.07, { sx: 1.0, sy: 0.18, sz: 1.2 });
          }, (obj, t) => void (obj.rotation.x = q * Math.sin(t * 2.6 + i) * 0.45));
        b.teil(kegel(0.03, 0.1, 4), F.tangHell, -0.42, 0, 0, { rz: Math.PI / 2 });
        // Sänfte mit Muscheldach und Fahrgast
        b.teil(kasten(0.3, 0.06, 0.26, 0.02), farbe, -0.03, 0.2, 0);
        b.teil(kasten(0.05, 0.14, 0.26, 0.02), farbe, -0.16, 0.28, 0);
        for (const [px, pz] of [[-0.16, -0.12], [-0.16, 0.12], [0.1, -0.12], [0.1, 0.12]] as const) b.teil(zylinder(0.01, 0.01, 0.3, 4), F.gold, px, 0.36, pz);
        b.teil(halbkugel(0.2, 10), farbe, -0.03, 0.5, 0, { sy: 0.4, sx: 1.0, sz: 0.85 });
        b.teil(kugel(0.025, 6, 4), F.perlmutt, -0.03, 0.59, 0);
        b.teil(kasten(0.1, 0.13, 0.13, 0.03), i % 2 ? F.lila : F.koralleGelb, -0.06, 0.3, 0);
        b.teil(kugel(0.055, 8, 6), HAUT_MEER, -0.06, 0.42, 0);
        b.teil(kugel(0.03, 6, 4), F.warm, 0.13, 0.45, 0.12, { leuchten: F.warm });
      });
    },
    {
      massstab: 0.82,
      tick: (obj, t) => {
        obj.position.y = Math.sin(t * 1.3 + i) * 0.04;
        obj.rotation.x = Math.sin(t * 1.1 + i) * 0.04;
      },
    },
  );
}

// ---- Gelände: Wald aus Tang, Korallen, Schwämmen ----------------------------------------------------------

const zusammen = (geos: THREE.BufferGeometry[]) => mergeGeometries(geos, false) ?? geos[0]!;
const WALD: WaldSorte[] = [
  {
    // Seetang
    anteil: 0.34,
    groesse: [0.7, 1.6],
    teile: [
      { geo: () => new THREE.CylinderGeometry(0.03, 0.06, 2.4, 5).translate(0, 1.2, 0), farben: [F.tang], y: 0 },
      {
        geo: () =>
          zusammen(
            Array.from({ length: 7 }, (_, i) => {
              const s = i % 2 ? 1 : -1;
              return new THREE.SphereGeometry(0.24, 4, 3).scale(0.85, 1.5, 0.22).rotateZ(-s * 0.6).rotateY((i % 3) * 0.7).translate(s * 0.17, 0.3 + i * 0.31, ((i % 3) - 1) * 0.06);
            }),
          ),
        farben: [F.tangHell, F.tang, '#49a37a'],
        y: 0,
      },
    ],
  },
  {
    // Geweihkoralle
    anteil: 0.24,
    groesse: [0.6, 1.4],
    teile: [
      {
        geo: () =>
          zusammen([
            new THREE.CylinderGeometry(0.09, 0.15, 0.5, 6).translate(0, 0.25, 0),
            ...[[0.6, 0], [-0.7, 2.1], [0.5, 4.2], [-0.25, 1]].flatMap(([a, n]) => [
              new THREE.CylinderGeometry(0.05, 0.08, 0.75, 5).translate(0, 0.37, 0).rotateZ(a!).translate(0, 0.42, 0).rotateY(n!),
              new THREE.CylinderGeometry(0.035, 0.05, 0.45, 5).translate(0, 0.22, 0).rotateZ(a! > 0 ? a! - 0.9 : a! + 0.9).translate(-Math.sin(a!) * 0.45, 0.42 + Math.cos(a!) * 0.45, 0).rotateY(n!),
            ]),
          ]),
        farben: [F.koralle, F.korallePink, F.koralleGelb, F.lila, '#f08a78'],
        y: 0,
      },
      {
        geo: () => zusammen([[0.6, 0], [-0.7, 2.1], [0.5, 4.2], [-0.25, 1]].map(([a, n]) => new THREE.SphereGeometry(0.07, 5, 4).translate(-Math.sin(a!) * 0.75, 0.42 + Math.cos(a!) * 0.75, 0).rotateY(n!))),
        farben: [F.perlmutt, F.muschel],
        y: 0,
      },
    ],
  },
  {
    // Tischkoralle
    anteil: 0.14,
    groesse: [0.6, 1.2],
    teile: [
      { geo: () => zusammen([new THREE.CylinderGeometry(0.1, 0.17, 0.5, 6).translate(0, 0.25, 0), new THREE.CylinderGeometry(0.62, 0.3, 0.16, 9).translate(0, 0.56, 0), new THREE.CylinderGeometry(0.36, 0.2, 0.12, 8).translate(0.3, 0.85, 0.1)]), farben: [F.tuerkis, F.lila, F.koralleGelb, F.patina], y: 0 },
    ],
  },
  {
    // Röhrenschwämme mit Leuchtspitzen
    anteil: 0.14,
    groesse: [0.6, 1.3],
    teile: [
      { geo: () => zusammen([[0, 0, 0.8, 0.12], [0.2, 0.08, 0.55, 0.1], [-0.15, 0.15, 0.45, 0.09], [0.04, -0.2, 0.65, 0.1]].map(([x, z, h, r]) => new THREE.CylinderGeometry(r!, r! * 0.75, h!, 7).translate(x!, h! / 2, z!))), farben: [F.koralleGelb, F.korallePink, F.lila], y: 0 },
      { geo: () => zusammen([[0, 0, 0.8, 0.12], [0.2, 0.08, 0.55, 0.1], [-0.15, 0.15, 0.45, 0.09], [0.04, -0.2, 0.65, 0.1]].map(([x, z, h, r]) => new THREE.SphereGeometry(r! * 0.8, 6, 4).scale(1, 0.5, 1).translate(x!, h!, z!))), farben: [F.qualle], y: 0, leuchten: '#2f9a90' },
    ],
  },
  {
    // Riff-Fels mit Seegras
    anteil: 0.14,
    groesse: [0.7, 1.5],
    teile: [
      { geo: () => new THREE.IcosahedronGeometry(0.5, 0).scale(1, 0.7, 1).translate(0, 0.25, 0), farben: [F.marmorDunkel, '#6d8f93', F.tuerkisDunkel], y: 0 },
      { geo: () => zusammen(Array.from({ length: 5 }, (_, i) => new THREE.ConeGeometry(0.06, 0.6 + (i % 3) * 0.15, 4).scale(1, 1, 0.45).translate(0, 0.3, 0).rotateZ(Math.cos(i * 1.3) * 0.25).translate(Math.cos(i * 1.3) * 0.3, 0.3, Math.sin(i * 1.3) * 0.3))), farben: [F.tang, F.tangHell], y: 0 },
    ],
  },
];

// ---- Umland ---------------------------------------------------------------------------------------------

/** große Säule für die Ruinen */
function ruinensaeule(b: Bausatz, x: number, y: number, z: number, h: number, r = 0.28, ganz = true) {
  b.teil(kasten(r * 3, 0.2, r * 3, 0.03), F.marmorAlt, x, y + 0.1, z);
  b.teil(zylinder(r * 0.88, r, h, 10), F.marmor, x, y + 0.2 + h / 2, z);
  for (let i = 1; i < h / 0.9; i++) b.teil(zylinder(r * 0.99, r * 0.99, 0.03, 10), F.marmorAlt, x, y + 0.2 + i * 0.9, z, { keinSchatten: true });
  if (ganz) {
    b.teil(zylinder(r * 1.3, r * 0.9, 0.16, 10), F.marmor, x, y + 0.28 + h, z);
    b.teil(kasten(r * 3, 0.16, r * 3, 0.03), F.marmorAlt, x, y + 0.44 + h, z);
  } else b.teil(zylinder(r * 0.88, r * 0.88, 0.12, 6), F.marmorAlt, x, y + 0.2 + h, z, { rz: 0.3, flach: true });
  b.teil(kugel(r * 1.1, 6, 4), F.tang, x + r * 0.6, y + 0.2, z + r * 0.6, { sy: 0.45, flach: true });
}
/** riesiger Tang für den Tangwald (ein Bündel, wird als Ganzes bewegt) */
function riesentang(b: Bausatz, x: number, z: number, h: number) {
  b.teil(zylinder(0.05, 0.09, h, 5), F.tang, x, h / 2, z);
  const n = Math.round(h / 0.5);
  for (let i = 0; i < n; i++) {
    const s = i % 2 ? 1 : -1;
    b.teil(kugel(0.3, 6, 4), i % 3 ? F.tangHell : F.tang, x + s * 0.24, 0.4 + i * ((h - 0.5) / n), z + ((i % 3) - 1) * 0.12, { sy: 1.6, sz: 0.22, rz: -s * 0.6, flach: true });
  }
  b.teil(kugel(0.12, 6, 4), F.tangHell, x, h + 0.05, z);
}

function umland(k: Parameters<NonNullable<DorfStil['umland']>>[0]) {
  const rnd = k.rnd;
  const g = k.grenzen;
  const breite = g.maxX - g.minX;
  const tiefe = g.maxZ - g.minZ;
  const hy = (x: number, z: number) => Math.max(0, k.hoehe(x, z));
  const imSee = (x: number, z: number, rand = 2) => k.seen.some((s) => Math.hypot(x - s.x, z - s.z) < s.r + rand);
  const eigen = <T extends THREE.Object3D>(o: T) => {
    o.traverse((x) => void (x instanceof THREE.Mesh && (x.userData.eigen = true)));
    return o;
  };
  const objekte: THREE.Object3D[] = [];
  const ticks: ((t: number, dt: number) => void)[] = [];
  const nachts: ((dunkel: number) => void)[] = [];

  // ---- bewegte Wesen ----
  // der Wal zieht seine Kreise über dem Riff
  {
    const wal = new THREE.Group();
    const leib = beweglich((b) => {
      b.teil(ikosaeder(1.5, 2), F.tief, 0, 0, 0, { sx: 3.0, sy: 0.95, sz: 1.05 });
      b.teil(ikosaeder(1.4, 2), F.marmorAlt, 0.5, -0.32, 0, { sx: 2.7, sy: 0.8, sz: 0.98 });
      b.teil(kegel(1.0, 3.4, 8), F.tief, -4.6, 0.15, 0, { rz: -Math.PI / 2, sz: 0.8 });
      for (const q of [-1, 1]) {
        b.teil(kugel(0.7, 8, 5), F.tief, 1.3, -0.8, q * 1.7, { sx: 0.8, sy: 0.14, sz: 1.7, rx: q * 0.5 });
        b.teil(kugel(0.1, 6, 4), F.dunkel, 3.2, 0.1, q * 1.2);
      }
      for (let i = 0; i < 5; i++) b.teil(quader(1.6, 0.03, 0.03), F.marmorDunkel, 2.6, -0.75 - i * 0.07, -0.5 + i * 0.25, { keinSchatten: true });
      b.teil(kegel(0.3, 0.5, 4), F.tief, -1.2, 1.5, 0, { sz: 0.3, rz: 0.5 });
    }, [0, 0, 0]);
    const fluke = beweglich((b) => {
      for (const q of [-1, 1]) b.teil(kugel(0.8, 8, 5), F.tief, -0.5, 0, q * 0.85, { sx: 0.9, sy: 0.12, sz: 1.4, ry: q * 0.5 });
    }, [-6.1, 0.15, 0]);
    wal.add(leib, fluke);
    const R = Math.hypot(breite, tiefe) / 2 + 7;
    ticks.push((t) => {
      const a = -Math.PI / 2 - 0.7 + t * 0.045;
      wal.position.set(k.mitte.x + Math.cos(a) * R, 8.5 + Math.sin(t * 0.21) * 1.2, k.mitte.z + Math.sin(a) * R);
      wal.rotation.y = -a - Math.PI / 2;
      wal.rotation.z = Math.sin(t * 0.21 + 1.5) * 0.06;
      fluke.rotation.z = Math.sin(t * 1.1) * 0.3;
    });
    objekte.push(wal);
  }
  // ein Rochen gleitet hoch über die Stadt
  {
    const rochen = new THREE.Group();
    const leib = beweglich((b) => {
      b.teil(kugel(0.7, 10, 6), F.tuerkisDunkel, 0, 0, 0, { sx: 1.5, sy: 0.25, sz: 0.9 });
      b.teil(kugel(0.6, 10, 6), F.perlmutt, 0.05, -0.05, 0, { sx: 1.4, sy: 0.2, sz: 0.85 });
      b.teil(kegel(0.07, 2.2, 5), F.tuerkisDunkel, -1.9, 0, 0, { rz: -Math.PI / 2 });
      for (const q of [-1, 1]) b.teil(kegel(0.1, 0.4, 4), F.tuerkisDunkel, 1.05, 0, q * 0.3, { rz: -Math.PI / 2 - 0.0, ry: q * 0.3, sz: 0.5 });
    }, [0, 0, 0]);
    const fluegel = [-1, 1].map((q) => {
      const f = beweglich((b) => b.teil(kegel(0.85, 1.9, 4), F.tuerkisDunkel, 0, 0, q * 0.95, { rx: (q * Math.PI) / 2, sx: 1.0, sz: 0.12 }), [0, 0, q * 0.45]);
      rochen.add(f);
      return f;
    });
    rochen.add(leib);
    rochen.scale.setScalar(0.6);
    const R = Math.hypot(breite, tiefe) / 2 + 2.5;
    ticks.push((t) => {
      const a = 1 - t * 0.09;
      rochen.position.set(k.mitte.x + Math.cos(a) * R, 6.5 + Math.sin(t * 0.3) * 0.6, k.mitte.z + Math.sin(a) * R * 0.9);
      rochen.rotation.y = -a + Math.PI / 2;
      fluegel.forEach((f, i) => (f.rotation.x = (i ? 1 : -1) * Math.sin(t * 1.5) * 0.4));
    });
    objekte.push(rochen);
  }
  // Fischschwärme
  for (let s = 0; s < (k.sparsam ? 2 : 3); s++) {
    const f1 = [F.koralleGelb, F.tuerkis, F.korallePink, F.perlmutt][s]!;
    const f2 = [F.koralle, F.perlmutt, F.lila, F.tuerkis][s]!;
    const sch = beweglich((b) => {
      for (let i = 0; i < (k.sparsam ? 9 : 16); i++) b.mit((rnd() - 0.5) * 3.2, (rnd() - 0.5) * 1.4, (rnd() - 0.5) * 1.8, (rnd() - 0.5) * 0.3, () => fisch(f1, 2.2 + rnd(), f2)(b));
    }, [0, 0, 0]);
    const R = Math.hypot(breite, tiefe) / 2 + 1.5 + s * 2.5;
    const v = (0.1 + s * 0.02) * (s % 2 ? -1 : 1);
    ticks.push((t) => {
      const a = s * 1.7 + t * v;
      sch.position.set(k.mitte.x + Math.cos(a) * R, 3.6 + s * 1.1 + Math.sin(t * 0.5 + s) * 0.7, k.mitte.z + Math.sin(a) * R);
      sch.rotation.y = -a + (v > 0 ? -Math.PI / 2 : Math.PI / 2);
      sch.rotation.z = Math.sin(t * 2.2 + s) * 0.05;
    });
    objekte.push(sch);
  }
  // große Leuchtquallen treiben über dem Riff (nachts heller)
  for (let q = 0; q < (k.sparsam ? 3 : 6); q++) {
    const farbe = [F.korallePink, F.qualle, F.lila, F.warm][q % 4]!;
    const mat = new THREE.MeshStandardMaterial({ color: farbe, emissive: new THREE.Color(farbe), emissiveIntensity: 0.5, transparent: true, opacity: 0.8, roughness: 0.4, depthWrite: false });
    const teileQ: THREE.BufferGeometry[] = [new THREE.SphereGeometry(0.7, 12, 6, 0, TAU, 0, Math.PI / 2).scale(1, 0.8, 1)];
    for (let i = 0; i < 6; i++) teileQ.push(new THREE.CylinderGeometry(0.05, 0.015, 1.6, 4).translate(Math.cos((i / 6) * TAU) * 0.4, -0.8, Math.sin((i / 6) * TAU) * 0.4));
    const qu = new THREE.Mesh(mergeGeometries(teileQ), mat);
    for (const tq of teileQ) tq.dispose();
    eigen(qu);
    const a = (q / 7) * TAU + 0.4;
    const R = Math.hypot(breite, tiefe) / 2 + 2 + (q % 3) * 3;
    const px = k.mitte.x + Math.cos(a) * R;
    const pz = k.mitte.z + Math.sin(a) * R * 0.85;
    const py = hy(px, pz) + 4 + (q % 3) * 1.3;
    ticks.push((t) => {
      qu.position.set(px + Math.sin(t * 0.13 + q) * 1.2, py + Math.sin(t * 0.4 + q * 2) * 0.9, pz + Math.cos(t * 0.11 + q) * 1.2);
      const p = 1 + Math.sin(t * 1.8 + q) * 0.12;
      qu.scale.set(p, 2 - p, p);
    });
    nachts.push((d) => {
      mat.emissiveIntensity = 0.45 + d * 1.1;
    });
    qu.position.set(px, py, pz);
    objekte.push(qu);
  }
  // Lichtstrahlen von der Oberfläche (nur am Tag)
  {
    const mat = new THREE.MeshBasicMaterial({ color: '#d8fbff', transparent: true, opacity: 0.035, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const strahlen: THREE.Mesh[] = [];
    for (let i = 0; i < (k.sparsam ? 3 : 5); i++) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.5 + rnd() * 0.6, 2.2 + rnd() * 1.8, 34, 7, 1, true), mat);
      const a = rnd() * TAU;
      const R = 4 + rnd() * (Math.hypot(breite, tiefe) / 2 + 10);
      m.position.set(k.mitte.x + Math.cos(a) * R, 16, k.mitte.z + Math.sin(a) * R * 0.8 - 4);
      m.rotation.z = 0.22 + rnd() * 0.08;
      m.userData.eigen = true;
      m.renderOrder = 2;
      strahlen.push(m);
      objekte.push(m);
    }
    ticks.push((t) => strahlen.forEach((m, i) => (m.rotation.z = 0.24 + Math.sin(t * 0.2 + i * 1.3) * 0.035)));
    nachts.push((d) => {
      mat.opacity = 0.035 * Math.max(0, 1 - d * 1.4);
    });
  }
  // Tangwald: Bündel wogen als Ganzes
  const tangwald = (cx: number, cz: number, n: number) => {
    for (let j = 0; j < n; j++) {
      const px = cx + (rnd() - 0.5) * 9;
      const pz = cz + (rnd() - 0.5) * 6;
      if (imSee(px, pz) || (px > g.minX - 3 && px < g.maxX + 3 && pz > g.minZ - 3 && pz < g.maxZ + 3)) continue;
      const bund = beweglich((b) => {
        for (let i = 0; i < 3; i++) riesentang(b, (rnd() - 0.5) * 1.6, (rnd() - 0.5) * 1.6, 4.5 + rnd() * 4.5);
      }, [px, hy(px, pz) - 0.1, pz]);
      const ph = rnd() * 6;
      ticks.push((t) => {
        bund.rotation.z = Math.sin(t * 0.6 + ph) * 0.07;
        bund.rotation.x = Math.sin(t * 0.45 + ph * 2) * 0.05;
      });
      objekte.push(bund);
    }
  };
  tangwald(g.maxX - breite * 0.1, g.minZ - 16, k.sparsam ? 2 : 3);
  tangwald(g.minX - 8, g.minZ - 6, k.sparsam ? 2 : 3);
  tangwald(g.maxX + 9, g.maxZ + 3, k.sparsam ? 2 : 3);
  // Blasensäulen über den Schloten
  const schlote: [number, number, number][] = [];
  const blasenSaeule = (x: number, y: number, z: number) => {
    const s = beweglich((b) => {
      for (let i = 0; i < 9; i++) b.teil(kugel(0.1 + ((i * 7) % 5) * 0.03, 6, 4), F.blase, Math.sin(i * 2.4) * 0.3, i * 0.9, Math.cos(i * 1.7) * 0.3, { transparent: 0.6, glanz: true, keinSchatten: true });
    }, [x, y, z]);
    const ph = rnd() * 5;
    ticks.push((t) => {
      s.position.y = y + ((t * 0.9 + ph) % 0.9);
      s.position.x = x + Math.sin(t * 1.1 + ph) * 0.08;
    });
    objekte.push(s);
  };

  // ---- alles Feste ----
  const u = umlandAus(
    (b) => {
      // Korallenriff rund um die Stadt, Korallenbögen an den Ausgängen
      ringsum(
        k,
        2.7,
        FELD * 2,
        (x, z, ry, lang, tor) =>
          b.mit(x, 0, z, ry, () => {
            if (tor) {
              for (const s of [-1, 1]) {
                b.teil(ikosaeder(0.75, 0), F.marmorDunkel, s * (lang / 2 + 0.1), 0.35, 0, { flach: true });
                ruinensaeule(b, s * (lang / 2 - 0.3), 0, 0, 1.9, 0.2);
                b.teil(kugel(0.2, 8, 6), F.qualle, s * (lang / 2 - 0.3), 2.75, 0, { leuchten: F.qualle });
                koralle(b, s * (lang / 2 + 0.2), 0.8, 0.1, 1.3, s < 0 ? F.koralle : F.korallePink, s);
              }
              b.teil(torus(lang / 2 - 0.3, 0.13), F.korallePink, 0, 2.5, 0, { sy: 0.55, flach: true });
              for (let i = -2; i <= 2; i++) b.teil(kugel(0.11, 6, 4), F.perlmutt, Math.sin(i * 0.5) * (lang / 2 - 0.3), 2.5 + Math.cos(i * 0.5) * (lang / 2 - 0.3) * 0.55 + 0.12, 0, { glanz: true });
              return;
            }
            const n = Math.max(2, Math.round(lang / 1.1));
            for (let i = 0; i < n; i++) {
              const px = -lang / 2 + ((i + 0.5) * lang) / n;
              const r = 0.6 + rnd() * 0.35;
              b.teil(ikosaeder(r, 0), i % 2 ? F.marmorDunkel : '#5f8a92', px, r * 0.5, (rnd() - 0.5) * 0.5, { flach: true, sy: 0.85 + rnd() * 0.3 });
              const w = rnd();
              const f = waehle(BUNT, rnd);
              const oy = r * 0.95;
              if (w < 0.34) koralle(b, px, oy, 0, 1.2 + rnd() * 0.7, f, rnd() * 3);
              else if (w < 0.52) faecher(b, px, oy, 0, 1.2 + rnd() * 0.6, f, rnd() - 0.5);
              else if (w < 0.7) roehren(b, px, oy - 0.05, 0, 1.3 + rnd() * 0.5, f);
              else if (w < 0.85) anemone(b, px, oy, 0, 1.4 + rnd() * 0.5, f);
              else tang(b, px, oy - 0.1, 0, { h: 1.6 + rnd() * 1.2, fest: true });
              if (!k.sparsam && rnd() < 0.5) seegras(b, px + 0.4, 0, 0.6, { h: 0.6 + rnd() * 0.4, fest: true });
            }
          }),
        (x, z) => {
          // Eckpunkte: Säulenruine mit Leuchtkugel
          b.teil(ikosaeder(1.3, 0), F.marmorDunkel, x, 0.4, z, { flach: true, sy: 0.6 });
          ruinensaeule(b, x, 0.6, z, 3.2, 0.3);
          ruinensaeule(b, x + 0.9, 0.3, z + 0.5, 1.6, 0.24, false);
          ruinensaeule(b, x - 0.6, 0.3, z + 0.9, 2.2, 0.24, false);
          b.teil(kugel(0.38, 10, 8), F.qualle, x, 4.7, z, { leuchten: F.qualle });
          b.teil(zylinder(0.3, 0.2, 0.2, 8), F.gold, x, 4.35, z, { metall: true });
          koralle(b, x + 0.9, 0.7, z - 0.6, 1.6, F.koralle, 1);
        },
      );

      // Schiffswrack hinten links
      {
        let wx = g.minX + breite * 0.18;
        const wz = g.minZ - 13;
        if (imSee(wx, wz, 6)) wx += 8;
        b.mit(wx, hy(wx, wz) - 0.25, wz, 0.3, () => {
          // Bug und Heck, in der Mitte gebrochen
          b.teil(kasten(4.4, 1.7, 2.3, 0.5), F.holz, 2.2, 0.85, 0, { rz: 0.1 });
          b.teil(kasten(3.4, 1.9, 2.3, 0.5), F.holzDunkel, -2.6, 0.75, 0.25, { rz: -0.2 });
          b.teil(kegel(1.15, 2.2, 4), F.holz, 5.2, 1.35, 0, { rz: -Math.PI / 2 + 0.1, sz: 0.75, flach: true });
          b.teil(kasten(4.3, 0.1, 2.1, 0.03), F.holzDunkel, 2.2, 1.72, 0, { rz: 0.1 });
          b.teil(kasten(3.3, 0.1, 2.1, 0.03), F.holz, -2.6, 1.72, 0.25, { rz: -0.2 });
          for (let i = 0; i < 8; i++) b.teil(quader(0.03, 0.02, 2.0), F.holz, 0.5 + i * 0.5, 1.63 + i * 0.05, 0, { keinSchatten: true });
          for (const q of [-1, 1]) {
            b.teil(kasten(4.4, 0.22, 0.12, 0.03), F.holzDunkel, 2.2, 1.9, q * 1.12, { rz: 0.1 });
            for (let i = 0; i < 5; i++) b.teil(quader(0.14, 1.9, 0.14), F.holzDunkel, -0.55 + i * 0.22, 0.9, q * (0.9 + (i % 2) * 0.12), { rx: -q * 0.22, rz: (i - 2) * 0.08 });
          }
          b.teil(quader(1.4, 0.2, 0.25), F.holzDunkel, -0.1, 0.12, 0);
          // Achterkastell mit Fenstern und Hecklaterne
          b.teil(kasten(1.7, 1.1, 2.2, 0.08), F.holz, -3.5, 2.1, 0.25, { rz: -0.2 });
          for (const fz of [-0.4, 0.25, 0.9]) fenster(b, -4.47, 2.25 + 0.1, fz, -Math.PI / 2, { w: 0.34, h: 0.4, rahmen: F.gold, kreuz: true });
          for (const fx of [-3.9, -3.2]) fenster(b, fx, 2.2 - (fx + 3.5) * 0.2, 1.37, 0, { w: 0.34, h: 0.4, rahmen: F.gold, kreuz: true });
          b.teil(kugel(0.2, 8, 6), F.warm, -4.6, 3.1, 0.25, { leuchten: F.warm });
          b.teil(zylinder(0.03, 0.03, 0.5, 5), F.bronze, -4.5, 2.85, 0.25);
          // Luken
          for (const [lx, ly] of [[1.2, 0.95], [2.4, 1.1], [3.6, 1.25], [-2.2, 0.8]] as const) {
            b.teil(zylinder(0.2, 0.2, 0.05, 8), F.dunkel, lx, ly, 1.16, { rx: Math.PI / 2 });
            b.teil(torus(0.21, 0.035), F.bronze, lx, ly, 1.17);
          }
          b.teil(ikosaeder(0.55, 0), F.dunkel, 0.5, 0.75, 1.0, { flach: true, sz: 0.3 });
          // Masten: einer steht schief, einer liegt
          b.teil(zylinder(0.1, 0.16, 6.0, 7), F.holzDunkel, 2.9, 4.5, 0, { rz: 0.22 });
          b.teil(quader(0.1, 0.1, 3.4), F.holzDunkel, 3.35, 5.6, 0, { rz: 0.22 });
          b.teil(kasten(0.05, 1.9, 2.9, 0.02), F.sandHell, 3.2, 4.6, 0, { rz: 0.22 });
          b.teil(kasten(0.06, 0.7, 0.8, 0.02), F.dunkel, 3.25, 4.3, 0.6, { rz: 0.22, transparent: 0.5 });
          b.teil(zylinder(0.32, 0.26, 0.3, 8), F.holz, 2.45, 6.6, 0, { rz: 0.22 });
          b.teil(quader(0.5, 0.26, 0.012), F.koralle, 2.2, 7.35, 0, { rz: 0.22 });
          b.teil(zylinder(0.09, 0.13, 4.5, 7), F.holzDunkel, -1.3, 0.5, 2.6, { rz: Math.PI / 2 - 0.08, ry: 0.5 });
          b.teil(zylinder(0.05, 0.08, 2.2, 6), F.holz, 6.3, 2.0, 0, { rz: -Math.PI / 2 + 0.35 });
          // Galionsfigur, Anker mit Kette
          b.teil(kugel(0.26, 8, 6), F.gold, 5.95, 1.75, 0, { metall: true });
          b.teil(kegel(0.2, 0.7, 6), F.gold, 5.6, 1.5, 0, { rz: -Math.PI / 2 + 0.6, metall: true });
          b.teil(quader(0.14, 1.9, 0.14), F.bronze, 4.2, 0.9, 1.7, { rz: 0.3, metall: true });
          b.teil(torus(0.65, 0.08), F.bronze, 4.5, 0.4, 1.7, { metall: true });
          b.teil(torus(0.2, 0.05), F.bronze, 3.9, 1.85, 1.7, { metall: true });
          // Schatz quillt aus dem Bruch
          b.teil(kugel(0.9, 10, 6), F.gold, 0.2, 0.15, 1.5, { sy: 0.4, metall: true });
          truhe(b, -0.5, 0.25, 1.8, 0.5, 2.2, true);
          truhe(b, 0.9, 0.3, 1.3, -0.4, 1.8, false);
          for (let i = 0; i < 9; i++) b.teil(kugel(0.1 + (i % 3) * 0.03, 8, 6), i % 3 ? F.perlmutt : F.korallePink, 0.2 + Math.cos(i * 0.9) * 0.8, 0.42, 1.5 + Math.sin(i * 0.9) * 0.5, { glanz: true });
          amphore(b, 1.6, 0.25, 2.2, 2.4, { liegend: true, ry: 0.8 });
          // Bewuchs
          for (const [tx, tz, th] of [[1.5, -1.3, 4.5], [3.8, 0.4, 3.0], [-3.0, -1.2, 5.2], [-1.6, 0.6, 3.4], [5.0, -1.0, 3.6]] as const) riesentang(b, tx, tz, th);
          koralle(b, 2.0, 1.9, 0.6, 1.8, F.koralle, 1);
          faecher(b, 0.9, 1.75, -0.5, 1.6, F.lila, 0.4);
          roehren(b, -2.4, 1.85, 0.9, 1.7, F.koralleGelb);
          anemone(b, 3.5, 2.0, -0.3, 1.8, F.korallePink);
        });
        schlote.push([wx + 5, hy(wx + 5, wz + 3), wz + 3]);
      }

      // versunkener Tempel hinten rechts, davor der Kopf einer Kolossalstatue
      {
        let tx = g.maxX - breite * 0.12;
        const tz = g.minZ - 11.5;
        if (imSee(tx, tz, 6)) tx -= 8;
        b.mit(tx, hy(tx, tz) - 0.1, tz, -0.25, () => {
          b.teil(kasten(8.0, 0.35, 5.2, 0.05), F.marmorAlt, 0, 0.17, 0);
          b.teil(kasten(7.2, 0.35, 4.5, 0.05), F.marmor, 0, 0.5, 0);
          const hoehen = [4.2, 4.2, 4.2, 2.3, 4.2, 1.2, 3.1, 4.2];
          hoehen.forEach((h, i) => {
            const vorn = i < 4;
            ruinensaeule(b, -3.0 + (i % 4) * 2.0, 0.67, vorn ? 1.8 : -1.8, h, 0.3, h > 4);
          });
          // Gebälk über den stehenden Säulen, Giebelstück am Boden
          b.teil(kasten(4.9, 0.45, 0.8, 0.04), F.marmor, -2.0, 5.55, 1.8);
          b.teil(kasten(4.9, 0.1, 0.9, 0.02), F.gold, -2.0, 5.83, 1.8, { metall: true });
          b.teil(kasten(2.7, 0.45, 0.8, 0.04), F.marmor, 2.05, 5.55, -1.8, { ry: 0.0 });
          b.teil(giebel(3.4, 1.0, 0.5), F.marmor, 3.6, 0.35, 3.6, { rz: 0.5, ry: 0.4 });
          for (const [dx, dz, dr] of [[1.2, 3.4, 0.4], [0.2, 3.9, 1.3], [5.0, 0.6, 2.2], [-4.9, 2.2, 0.2]] as const) b.teil(zylinder(0.28, 0.3, 0.9, 10), F.marmor, dx, 0.3, dz, { rz: Math.PI / 2, ry: dr });
          // Altar mit leuchtender Perle
          b.teil(kasten(1.2, 0.8, 0.9, 0.05), F.marmorAlt, 0, 1.07, 0);
          b.teil(zylinder(0.4, 0.3, 0.16, 10), F.gold, 0, 1.55, 0, { metall: true });
          b.teil(kugel(0.5, 12, 8), F.perlmutt, 0, 2.05, 0, { glanz: true, leuchten: F.warm });
          // großer Dreizack, schräg im Sand
          b.teil(zylinder(0.12, 0.12, 7.5, 7), F.patina, -5.2, 3.5, -0.5, { rz: -0.28 });
          b.teil(quader(1.9, 0.2, 0.2), F.patina, -4.4, 6.35, -0.5, { rz: -0.28 });
          for (const q of [-0.85, 0, 0.85]) b.teil(kegel(0.17, q ? 1.3 : 1.9, 5), F.patina, -4.25 + q * 0.96 + (q ? 0 : 0.08), 7.0 + q * 0.27 + (q ? 0 : 0.28), -0.5, { rz: -0.28 });
          // Kolossalkopf, halb versunken
          b.mit(1.5, 0, 5.2, 0.3, () => {
            b.teil(kugel(1.5, 12, 8), F.marmorAlt, 0, 0.75, 0, { sy: 1.15, rz: 0.22 });
            b.teil(kasten(0.36, 0.8, 0.5, 0.1), F.marmorAlt, -0.25, 1.0, 1.42, { rz: 0.22 });
            for (const q of [-1, 1]) {
              b.teil(kugel(0.2, 8, 6), F.dunkel, -0.42 + q * 0.5, 1.45 + q * 0.11, 1.3, { sy: 0.5 });
              b.teil(kasten(0.6, 0.12, 0.2, 0.04), F.marmor, -0.45 + q * 0.5, 1.7 + q * 0.11, 1.33, { rz: 0.22 });
            }
            b.teil(kasten(1.5, 0.9, 0.5, 0.2), F.marmor, 0.05, 0.25, 1.2, { rz: 0.22 });
            b.teil(zylinder(1.3, 1.36, 0.4, 12), F.patina, -0.45, 2.15, 0, { rz: 0.22 });
            for (let i = 0; i < 7; i++) b.teil(kegel(0.2, 0.7, 4), F.patina, -0.58 + Math.cos((i / 7) * TAU) * 1.2, 2.65 + Math.cos((i / 7) * TAU) * 0.27, Math.sin((i / 7) * TAU) * 1.2, { rz: 0.22 });
            b.teil(kugel(0.5, 6, 4), F.tang, 1.0, 1.5, 0.6, { sy: 0.4, flach: true });
            faecher(b, 0.6, 2.2, 0.2, 1.4, F.korallePink, 0.3);
          });
          riesentang(b, 4.6, -2.6, 5.5);
          riesentang(b, -3.2, -2.9, 4.2);
          koralle(b, 3.1, 0.67, 0.6, 1.9, F.koralleGelb, 2);
          roehren(b, -1.6, 0.67, -0.6, 1.8, F.lila);
          anemone(b, 2.2, 0.67, -0.9, 1.8, F.koralle);
        });
        schlote.push([tx - 7, hy(tx - 7, tz - 1), tz - 1]);
      }

      // Walskelett vorn links
      {
        const sx = g.minX + breite * 0.12;
        const sz = g.maxZ + 8.5;
        const bein = F.sandHell;
        b.mit(sx, hy(sx, sz), sz, -0.35, () => {
          for (let i = 0; i < 13; i++) {
            const px = -3.6 + i * 0.6;
            const r = 1.75 * Math.sin(((i + 1.5) / 15) * Math.PI) ** 0.7;
            b.teil(kasten(0.36, 0.3, 0.36, 0.08), bein, px, 0.25 + r, 0);
            if (i > 0 && i < 12 && i % 1 === 0) b.teil(torus(r, 0.075), bein, px, 0.25, 0, { ry: Math.PI / 2, sx: 0.8 });
          }
          for (let i = 0; i < 6; i++) b.teil(kasten(0.3 - i * 0.03, 0.24 - i * 0.02, 0.3 - i * 0.03, 0.06), bein, -4.2 - i * 0.55, 0.9 - i * 0.14, Math.sin(i * 0.5) * 0.3);
          // Schädel
          b.teil(kasten(2.6, 0.7, 1.3, 0.3), bein, 5.0, 1.3, 0, { rz: -0.12 });
          b.teil(kegel(0.62, 2.2, 6), bein, 7.0, 0.85, 0, { rz: -Math.PI / 2 - 0.2, sz: 0.9, flach: true });
          for (const q of [-1, 1]) {
            b.teil(quader(3.4, 0.16, 0.16), bein, 5.7, 0.3, q * 0.55, { ry: -q * 0.14, rz: -0.03 });
            b.teil(kugel(0.24, 8, 6), F.dunkel, 4.5, 1.35, q * 0.62, { sz: 0.4 });
          }
          koralle(b, 0.3, 0, 0.6, 1.6, F.korallePink, 1);
          anemone(b, -1.6, 0, -0.5, 1.7, F.lila);
          seegras(b, 2.4, 0, 0.9, { h: 1.2, n: 6, fest: true });
          seestern(b, 3.6, 0.02, 1.3, 3, F.koralle, 0.5);
        });
      }

      // an den Gräben: Riesenmuscheln mit Perle und rauchende Schlote
      for (const s of k.seen) {
        const a0 = Math.atan2(k.mitte.z - s.z, k.mitte.x - s.x);
        for (const [da, art] of [[0, 'muschel'], [1.1, 'schlot'], [-1.2, 'schlot'], [2.4, 'muschel']] as const) {
          const px = s.x + Math.cos(a0 + da) * (s.r + 2.2);
          const pz = s.z + Math.sin(a0 + da) * (s.r + 2.2);
          if (px > g.minX - 3.5 && px < g.maxX + 3.5 && pz > g.minZ - 3.5 && pz < g.maxZ + 3.5) continue;
          const py = hy(px, pz);
          if (art === 'muschel') {
            b.mit(px, py, pz, -a0 - da + Math.PI / 2, () => {
              b.teil(halbkugel(1.5, 14), F.muschelRosa, 0, 0.7, 0, { rx: Math.PI, sy: 0.45, doppelseitig: true });
              b.teil(zylinder(1.35, 1.0, 0.12, 14), F.perlmutt, 0, 0.5, 0, { glanz: true });
              b.teil(halbkugel(1.5, 14), F.muschelRosa, 0, 0.95, -1.2, { rx: -1.05, sy: 0.45, doppelseitig: true });
              rippen(b, 0, 0.95, -1.2, 0.01, F.perlmutt, { n: 1 });
              for (let i = -4; i <= 4; i++) b.teil(kugel(0.13, 6, 4), F.perlmutt, Math.sin(i * 0.36) * 1.5, 0.72, Math.cos(i * 0.36) * 1.5);
              b.teil(kugel(0.55, 12, 8), F.perlmutt, 0, 1.0, 0, { glanz: true, leuchten: F.warm });
            });
          } else {
            b.teil(kegel(1.0, 2.6, 7), F.tief, px, py + 1.2, pz, { flach: true });
            b.teil(kegel(0.6, 1.5, 6), F.marmorDunkel, px + 0.9, py + 0.7, pz + 0.3, { flach: true });
            b.teil(zylinder(0.3, 0.42, 0.3, 7), F.dunkel, px, py + 2.45, pz, { flach: true });
            b.teil(zylinder(0.24, 0.24, 0.05, 7), F.koralleGelb, px, py + 2.6, pz, { leuchten: F.koralle });
            schlote.push([px, py + 2.7, pz]);
          }
        }
      }
    },
    {},
  );
  for (const [x, y, z] of schlote.slice(0, k.sparsam ? 2 : 4)) blasenSaeule(x, y, z);
  for (const o of objekte) u.gruppe.add(o);
  const alt = u.entsorgen;
  for (const t of ticks) t(0, 0);
  return {
    gruppe: u.gruppe,
    tick: (t: number, dt: number) => {
      for (const f of ticks) f(t, dt);
    },
    nacht: (dunkel: number) => {
      for (const f of nachts) f(dunkel);
    },
    entsorgen: () => {
      for (const o of objekte) {
        o.removeFromParent();
        o.traverse((x) => {
          if (x instanceof THREE.Mesh) {
            x.geometry.dispose();
            if (x.userData.eigen) (x.material as THREE.Material).dispose();
          }
        });
      }
      alt?.();
    },
  };
}

// ---- Stil -----------------------------------------------------------------------------------------------

const atlantis: DorfStil = {
  id: 'atlantis',
  gebaeude,
  deko,
  figur: { agent: taucher, buergermeister: koenig, bewohner },
  fahrzeug: (farbe, i) => (i % 3 === 0 ? miniUboot(farbe, i) : i % 3 === 1 ? seepferdReiter(farbe, i) : schildkroeteTaxi(farbe, i)),
  fahrzeugFarben: [F.koralle, F.koralleGelb, F.tuerkis, F.lila, F.korallePink, F.patina, F.perlmutt, '#2f6f9a'],
  gelaende: {
    // Sand im Tal, Seegraswiesen an den Hängen, oben dunkler Riff-Fels
    boden: (h) => ({ farbe: h > 3.4 ? '#3f7480' : h > 2.0 ? '#4f9488' : h > 0.9 ? '#74ad98' : h > 0.35 ? '#93bda6' : '#a9c8ae' }),
    ufer: '#5d8a8c',
    see: '#0a2a44',
    wasserFeld: { oben: '#124463', grund: '#08253a', steine: [F.marmorAlt, F.marmorDunkel], schilf: F.tang, seerosen: false },
    huegel: 1.25,
    wald: WALD,
    waldDichte: 0.9,
    strasse: {
      belag: '#a9bdb4',
      markierung: null,
      zebra: null,
      bordstein: '#7f9c96',
      // verwittertes Marmorpflaster mit Mosaikband, hier und da eine Muschel oder Seegras in den Fugen
      extra: (b, f) => {
        for (let i = 0; i < 6; i++) b.teil(kasten(0.18 + f.rnd() * 0.12, 0.012, 0.16 + f.rnd() * 0.1, 0.004), f.rnd() < 0.5 ? '#bccdc5' : '#93aaa2', (f.rnd() - 0.5) * 1.0, 0.052, (f.rnd() - 0.5) * 1.0, { ry: f.rnd() * 0.4, keinSchatten: true });
        if (f.grad <= 2) {
          for (let i = -2; i <= 2; i++) b.teil(quader(0.09, 0.006, 0.09), i % 2 ? F.tuerkis : F.perlmutt, f.ow ? i * 0.25 : 0, 0.054, f.ow ? 0 : i * 0.25, { ry: Math.PI / 4, keinSchatten: true });
        } else {
          b.teil(scheibe(0.3, 12), F.tuerkis, 0, 0.054, 0, { keinSchatten: true });
          b.teil(scheibe(0.18, 10), F.perlmutt, 0, 0.057, 0, { keinSchatten: true });
        }
        const w = f.rnd();
        if (w < 0.14) b.teil(halbkugel(0.06, 8), F.muschelRosa, (f.rnd() - 0.5) * 0.9, 0.05, (f.ow ? 1 : 0) * 0.5 * (f.rnd() < 0.5 ? -1 : 1), { sy: 0.45, keinSchatten: true });
        else if (w < 0.26) b.teil(kegel(0.03, 0.16, 4), F.tangHell, (f.ow ? (f.rnd() - 0.5) * 0.9 : 0.52), 0.12, f.ow ? 0.52 : (f.rnd() - 0.5) * 0.9, { sz: 0.45, flach: true, keinSchatten: true });
      },
    },
    blumen: [F.korallePink, F.koralleGelb, F.lila, '#fff2c0', F.koralle],
  },
  himmel: {
    // der „Himmel“ ist Wasser: blaugrün, zur Oberfläche hin heller
    tag: '#2796ae',
    abend: '#2d6f93',
    nacht: '#04182b',
    licht: { obenTag: '#a4ebff', obenNacht: '#2c5f8e', bodenTag: '#2f7f8c', bodenNacht: '#0a2233', sonne: '#c4f1ff', mond: '#7fb4e6' },
    sterne: 'nachts',
    wolken: null,
    voegel: 'fische',
    sicht: 0.55,
    fensterLicht: '#ffdf9a',
    glas: '#8fe0dc',
    rauch: '#e6fbff',
  },
  umland,
  wetter: 'blasen',
  jahreszeiten: false,
};
export default atlantis;
