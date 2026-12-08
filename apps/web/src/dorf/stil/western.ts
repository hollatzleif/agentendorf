import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { DekoArt } from '@dorf/shared';
import { Bausatz, giebel, glas, halbkugel, ikosaeder, kasten, kegel, kugel, quader, scheibe, torus, zylinder } from '../bausatz';
import { BODEN, FELD, PLATZ, schachfigur } from '../modelle';
import type { Bauer, DekoBauer, DorfStil, Fahrzeug, GebaeudeArt, Kostuem, Umland } from './typ';
import { drehend, dunkler, fahrzeugAus, fenster, flamme, grundplatte, kleintier, kreisend, pendelnd, pulsierend, satteldach, schild, turmUhr, wehend, wippend , pendler, pyramide, umlandAus } from './teile';

/**
 * E270 – Western: eine Holzstadt in der Prärie. Scheinfassaden, Veranden und Schwingtüren an der staubigen Hauptstraße,
 * der Bürgermeister ist der Sheriff, die Agenten sind Cowboys. Draußen fährt eine Dampflok um die Stadt, dahinter
 * Tafelberge, Kakteen, eine Goldmine, ein Windrad – Steppenläufer rollen vorbei und Geier kreisen.
 */

const W = {
  sand: '#d8b77c',
  sandHell: '#e4c990',
  sandDunkel: '#bf9859',
  holz: '#9b6a40',
  holzHell: '#c69c68',
  holzDunkel: '#5c3b22',
  holzGrau: '#9c8a74',
  weiss: '#f0e7d3',
  rot: '#a3402f',
  gruen: '#5f7d62',
  blau: '#4d7390',
  senf: '#d2a23e',
  ziegel: '#a65b3f',
  schindel: '#6f4a33',
  blech: '#98a2a6',
  eisen: '#3a3836',
  schwarz: '#241c18',
  messing: '#c9a13a',
  tuch: '#efe3c6',
  fels: '#c26f48',
  felsHell: '#d88d5c',
  felsDunkel: '#9a5038',
  kaktus: '#5f8f4e',
  salbei: '#93a06a',
  wasser: '#4f9fc0',
  licht: '#ffd27a',
};
const B = BODEN;
const PI = Math.PI;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const SCHRIFT = '#3a2414';
const METALL = { metall: true } as const;

/** Bretterfugen, Dielen-Ritzen, Wagenspuren: EIN halb durchsichtiges Material für alle feinen dunklen Linien */
const linie = (b: Bausatz, geo: THREE.BufferGeometry, x: number, y: number, z: number, o: { rx?: number; ry?: number; rz?: number } = {}) =>
  b.teil(geo, W.schwarz, x, y, z, { ...o, transparent: 0.22, keinSchatten: true });

/** Sandiges Grundstück, rundherum ein Bohlenweg (dort stehen die Figuren) */
function platz(b: Bausatz, flaeche = W.sandHell) {
  grundplatte(b, { rand: W.holzGrau, flaeche, kante: W.holzGrau });
  const n = 22;
  for (let i = 0; i <= n; i++) {
    const t = -PLATZ / 2 + 0.1 + (i * (PLATZ - 0.2)) / n;
    for (const s of [-1, 1]) {
      linie(b, quader(0.016, 0.01, 0.3), t, 0.16, s * (PLATZ / 2 - 0.2));
      linie(b, quader(0.3, 0.01, 0.016), s * (PLATZ / 2 - 0.2), 0.16, t);
    }
  }
}
/** Salbeibusch, Steine, Grasbüschel – kleine Dinge auf dem Sand */
function gestruepp(b: Bausatz, x: number, z: number, s = 1, y0 = B) {
  b.teil(ikosaeder(0.13 * s, 0), W.salbei, x, y0 + 0.08 * s, z, { flach: true, sy: 0.75 });
  b.teil(ikosaeder(0.09 * s, 0), W.salbei, x + 0.13 * s, y0 + 0.05 * s, z + 0.06 * s, { flach: true, sy: 0.7 });
}
function steine(b: Bausatz, x: number, z: number, s = 1, y0 = B) {
  b.teil(ikosaeder(0.11 * s, 0), W.fels, x, y0 + 0.05 * s, z, { flach: true, sy: 0.6 });
  b.teil(ikosaeder(0.07 * s, 0), W.felsHell, x + 0.14 * s, y0 + 0.03 * s, z - 0.05 * s, { flach: true, sy: 0.6 });
}
/** Säulenkaktus mit Armen und Blüte */
function saguaro(b: Bausatz, x: number, z: number, s = 1, y0 = B, ry = 0, bluete = true) {
  b.mit(x, y0, z, ry, () => {
    b.teil(zylinder(0.085, 0.1, 0.85, 7), W.kaktus, 0, 0.42, 0, { flach: true });
    b.teil(kugel(0.085, 7, 5), W.kaktus, 0, 0.85, 0, { flach: true });
    for (const [sx, yy, hh] of [[-1, 0.36, 0.32], [1, 0.5, 0.22]] as const) {
      b.teil(zylinder(0.05, 0.05, 0.17, 6), W.kaktus, sx * 0.15, yy, 0, { rz: PI / 2, flach: true });
      b.teil(zylinder(0.05, 0.055, hh, 6), W.kaktus, sx * 0.22, yy + hh / 2, 0, { flach: true });
      b.teil(kugel(0.05, 6, 4), W.kaktus, sx * 0.22, yy + hh, 0, { flach: true });
    }
    if (bluete) b.teil(kugel(0.035, 6, 4), W.weiss, 0.03, 0.94, 0.02);
  }, s);
}
/** Feigenkaktus: flache Scheiben mit roten Früchten */
function feigenkaktus(b: Bausatz, x: number, z: number, s = 1, y0 = B, ry = 0) {
  b.mit(x, y0, z, ry, () => {
    for (const [px, py, rz, r] of [[0, 0.13, 0, 0.13], [0.13, 0.27, -0.6, 0.1], [-0.12, 0.26, 0.5, 0.1], [0.02, 0.4, 0.15, 0.085]] as const) b.teil(kugel(r, 7, 5), W.kaktus, px, py, 0, { sz: 0.32, rz, flach: true });
    for (const [px, py] of [[0.2, 0.37], [-0.19, 0.36], [0.03, 0.5]] as const) b.teil(kugel(0.028, 5, 4), W.rot, px, py, 0);
  }, s);
}
/** Rinderschädel mit Hörnern */
function schaedel(b: Bausatz, x: number, y: number, z: number, ry = 0, s = 1) {
  b.mit(x, y, z, ry, () => {
    b.teil(kasten(0.13, 0.1, 0.2, 0.04), W.weiss, 0, 0.05, 0);
    b.teil(kasten(0.08, 0.07, 0.12, 0.03), W.weiss, 0, 0.04, 0.14);
    for (const q of [-1, 1]) b.teil(kegel(0.022, 0.22, 5), W.weiss, q * 0.15, 0.1, -0.04, { rz: -q * 1.1 });
  }, s);
}

function fass(b: Bausatz, x: number, y: number, z: number, s = 1) {
  b.mit(x, y, z, 0, () => {
    b.teil(zylinder(0.155, 0.155, 0.34, 9), W.holz, 0, 0.17, 0);
    for (const yy of [0.07, 0.27]) b.teil(zylinder(0.166, 0.166, 0.03, 9), W.eisen, 0, yy, 0);
  }, s);
}
function fassLiegend(b: Bausatz, x: number, y: number, z: number, ry = 0, s = 1) {
  b.mit(x, y, z, ry, () => {
    b.teil(zylinder(0.155, 0.155, 0.34, 9), W.holz, 0, 0.155, 0, { rx: PI / 2 });
    for (const dz of [-0.1, 0.1]) b.teil(zylinder(0.166, 0.166, 0.03, 9), W.eisen, 0, 0.155, dz, { rx: PI / 2 });
  }, s);
}
function kiste(b: Bausatz, x: number, y: number, z: number, s = 1, ry = 0.3, farbe = W.holzHell) {
  b.mit(x, y, z, ry, () => {
    b.teil(kasten(0.3, 0.24, 0.3, 0.015), farbe, 0, 0.12, 0);
    for (const yy of [0.05, 0.19]) linie(b, quader(0.31, 0.03, 0.31), 0, yy, 0);
  }, s);
}
function sack(b: Bausatz, x: number, y: number, z: number, s = 1, farbe = W.tuch) {
  b.teil(kugel(0.15 * s, 7, 5), farbe, x, y + 0.13 * s, z, { sy: 0.95, sx: 0.85 });
  b.teil(kegel(0.05 * s, 0.09 * s, 5), farbe, x, y + 0.3 * s, z, { rz: PI });
}

/** Wand aus waagrechten Brettern mit Eckleisten und Sockel */
function bretterhaus(b: Bausatz, w: number, h: number, d: number, farbe: string, o: { x?: number; z?: number; y0?: number; ecke?: string | false; latten?: boolean; sockel?: boolean } = {}) {
  const x = o.x ?? 0;
  const z = o.z ?? 0;
  const y0 = o.y0 ?? B;
  b.teil(kasten(w, h, d, 0.015), farbe, x, y0 + h / 2, z);
  if (o.latten) {
    // stehende Bretter mit Deckleisten (Scheune, Schuppen)
    for (let i = 1; i < w / 0.22; i++) for (const s of [-1, 1]) linie(b, quader(0.022, h - 0.04, 0.016), x - w / 2 + i * 0.22, y0 + h / 2, z + s * (d / 2 + 0.002));
    for (let i = 1; i < d / 0.22; i++) for (const s of [-1, 1]) linie(b, quader(0.016, h - 0.04, 0.022), x + s * (w / 2 + 0.002), y0 + h / 2, z - d / 2 + i * 0.22);
  } else for (let yy = 0.22; yy < h - 0.06; yy += 0.17) linie(b, quader(w + 0.016, 0.016, d + 0.016), x, y0 + yy, z);
  if (o.ecke !== false) for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(quader(0.08, h, 0.08), o.ecke ?? W.weiss, x + sx * (w / 2 - 0.02), y0 + h / 2, z + sz * (d / 2 - 0.02));
  if (o.sockel !== false) b.teil(kasten(w + 0.07, 0.1, d + 0.07, 0.01), W.holzDunkel, x, y0 + 0.05, z);
}

type FassadenForm = 'gerade' | 'stufe' | 'bogen' | 'giebel';
/** Scheinfassade: Bretterwand vor dem Haus, höher als das Dach, mit Gesims und Konsolen. zv = Vorderseite der Hauswand. Gibt die Oberkante zurück */
function fassade(b: Bausatz, x: number, zv: number, w: number, h: number, farbe: string, o: { form?: FassadenForm; gesims?: string; y0?: number } = {}) {
  const y0 = o.y0 ?? B;
  const ges = o.gesims ?? W.weiss;
  const z = zv + 0.04;
  let oben = y0 + h + 0.07;
  b.teil(kasten(w, h, 0.1, 0.012), farbe, x, y0 + h / 2, z);
  for (let yy = 0.22; yy < h - 0.2; yy += 0.17) linie(b, quader(w - 0.03, 0.016, 0.016), x, y0 + yy, z + 0.05);
  b.teil(kasten(w + 0.18, 0.09, 0.22, 0.02), ges, x, y0 + h + 0.02, z + 0.03);
  b.teil(kasten(w + 0.06, 0.05, 0.15, 0.012), ges, x, y0 + h - 0.08, z + 0.03);
  const n = Math.max(3, Math.round(w / 0.45));
  for (let i = 0; i <= n; i++) b.teil(quader(0.06, 0.15, 0.09), ges, x - w / 2 + 0.07 + (i * (w - 0.14)) / n, y0 + h - 0.16, z + 0.07);
  for (const s of [-1, 1]) b.teil(quader(0.09, h, 0.12), ges, x + s * (w / 2 - 0.03), y0 + h / 2, z + 0.005);
  if (o.form === 'stufe') {
    b.teil(kasten(w * 0.5, 0.34, 0.1, 0.012), farbe, x, y0 + h + 0.22, z);
    b.teil(kasten(w * 0.5 + 0.14, 0.08, 0.2, 0.02), ges, x, y0 + h + 0.41, z + 0.03);
    oben = y0 + h + 0.46;
  } else if (o.form === 'bogen') {
    const r = w * 0.3;
    b.teil(zylinder(r, r, 0.1, 18), farbe, x, y0 + h + 0.04, z, { rx: PI / 2 });
    b.teil(torus(r, 0.04), ges, x, y0 + h + 0.04, z + 0.03);
    oben = y0 + h + r + 0.08;
  } else if (o.form === 'giebel') {
    b.teil(giebel(w * 0.72, 0.46, 0.1), farbe, x, y0 + h + 0.06, z);
    for (const s of [-1, 1]) b.teil(quader(w * 0.42, 0.06, 0.16), ges, x + s * w * 0.18, y0 + h + 0.3, z + 0.03, { rz: -s * Math.atan2(0.46, w * 0.36) });
    oben = y0 + h + 0.58;
  }
  return oben;
}

/** Schindeldach mit First von vorn nach hinten (liegt hinter der Scheinfassade) */
function dachLaengs(b: Bausatz, x: number, z: number, w: number, d: number, h: number, y: number, farbe: string, giebelFarbe?: string, ueberstand = 0.12) {
  b.mit(x, 0, z, PI / 2, () => satteldach(b, d, w, h, y, farbe, { ueberstand, giebel: giebelFarbe, first: dunkler(farbe, 0.07) }));
}
/** Schindeldach mit First quer (wie satteldach, nur zwei Farbtöne) */
function dachQuer(b: Bausatz, x: number, z: number, w: number, d: number, h: number, y: number, farbe: string, giebelFarbe?: string, ueberstand = 0.16) {
  satteldach(b, w, d, h, y, farbe, { x, z, ueberstand, giebel: giebelFarbe, first: dunkler(farbe, 0.07) });
}
/** Ofenrohr aus Blech mit Hütchen – Rauchpunkt */
function ofenrohr(b: Bausatz, x: number, y: number, z: number, h = 0.7) {
  b.teil(zylinder(0.065, 0.065, h, 8), W.eisen, x, y + h / 2, z);
  b.teil(zylinder(0.085, 0.085, 0.04, 8), W.eisen, x, y + h * 0.55, z);
  b.teil(kegel(0.13, 0.1, 8), W.eisen, x, y + h + 0.1, z);
  return V(x, y + h + 0.2, z);
}
/** gemauerter Kamin */
function kamin(b: Bausatz, x: number, y: number, z: number, h = 0.8) {
  b.teil(kasten(0.3, h, 0.3, 0.02), W.ziegel, x, y + h / 2, z);
  b.teil(kasten(0.37, 0.07, 0.37, 0.015), W.weiss, x, y + h, z);
  for (let yy = 0.15; yy < h - 0.05; yy += 0.15) linie(b, quader(0.31, 0.014, 0.31), x, y + yy, z);
  return V(x, y + h + 0.12, z);
}
/** Fensterläden links und rechts */
function laeden(b: Bausatz, x: number, y: number, z: number, ry: number, w: number, h: number, farbe: string) {
  b.mit(x, y, z, ry, () => {
    for (const s of [-1, 1]) b.teil(kasten(0.12, h + 0.06, 0.03, 0.008), farbe, s * (w / 2 + 0.115), 0, 0.012);
  });
}
/** Sprossenfenster mit Bank (und Läden) */
function hausfenster(b: Bausatz, x: number, y: number, z: number, ry = 0, o: { w?: number; h?: number; laden?: string; bogen?: boolean } = {}) {
  const w = o.w ?? 0.34;
  const h = o.h ?? 0.52;
  fenster(b, x, y, z, ry, { w, h, rahmen: W.weiss, kreuz: true, bank: true, bogen: o.bogen });
  if (o.laden) laeden(b, x, y, z, ry, w, h, o.laden);
}
/** Brettertür mit Z-Verstrebung, Knauf und Schwelle */
function holztuer(b: Bausatz, x: number, z: number, ry = 0, o: { w?: number; h?: number; farbe?: string; y0?: number; glas?: boolean } = {}) {
  const w = o.w ?? 0.5;
  const h = o.h ?? 0.92;
  b.mit(x, o.y0 ?? B, z, ry, () => {
    b.teil(kasten(w + 0.14, h + 0.07, 0.06, 0.012), W.weiss, 0, (h + 0.07) / 2, 0.01);
    b.teil(kasten(w, h, 0.05, 0.01), o.farbe ?? W.holz, 0, h / 2, 0.035);
    if (o.glas) fenster(b, 0, h * 0.68, 0.045, 0, { w: w - 0.2, h: h * 0.34, rahmen: o.farbe ?? W.holz, kreuz: true });
    else {
      for (const yy of [0.2, 0.75]) b.teil(quader(w - 0.06, 0.05, 0.015), W.holzDunkel, 0, h * yy, 0.065);
      b.teil(quader(Math.hypot(w - 0.08, h * 0.55), 0.045, 0.014), W.holzDunkel, 0, h * 0.475, 0.064, { rz: Math.atan2(h * 0.55, w - 0.08) });
    }
    b.teil(kugel(0.028, 7, 5), W.messing, w / 2 - 0.08, h * 0.48, 0.075, METALL);
  });
}
/** Schwingtür des Saloons: dunkle Öffnung, zwei Lamellen-Flügel, die immer wieder aufschwingen */
function schwingtuer(b: Bausatz, x: number, z: number, o: { w?: number; h?: number; y0?: number; farbe?: string } = {}) {
  const w = o.w ?? 0.62;
  const h = o.h ?? 0.98;
  const y0 = o.y0 ?? B;
  const farbe = o.farbe ?? W.holzHell;
  b.teil(kasten(w + 0.16, h + 0.08, 0.06, 0.012), W.weiss, x, y0 + (h + 0.08) / 2, z + 0.01);
  b.teil(quader(w, h, 0.05), W.schwarz, x, y0 + h / 2, z + 0.03);
  for (const s of [-1, 1])
    b.lebendig(
      x + s * (w / 2 - 0.01),
      y0 + 0.5,
      z + 0.08,
      (u) => {
        const fw = w / 2 - 0.02;
        u.teil(kasten(fw, 0.4, 0.025, 0.008), farbe, -s * fw * 0.5, 0, 0, { keinSchatten: true });
        u.teil(zylinder(fw * 0.5, fw * 0.5, 0.025, 10), farbe, -s * fw * 0.5, 0.2, 0, { rx: PI / 2, sy: 1, keinSchatten: true });
        for (let i = 0; i < 4; i++) u.teil(quader(fw - 0.06, 0.03, 0.04), farbe, -s * fw * 0.5, -0.14 + i * 0.085, 0, { rx: 0.5, keinSchatten: true });
      },
      (obj, t) => {
        const stoss = Math.max(0, Math.sin(t * 0.55));
        obj.rotation.y = s * Math.sin(t * 4.2) * 0.75 * stoss ** 6;
      },
    );
}

interface VerandaOpt {
  /** Pfostenhöhe */
  h?: number;
  dach?: string | false;
  /** flacher Balkon mit Geländer statt Pultdach */
  balkon?: boolean;
  pfosten?: string;
  /** x-Bereiche (relativ), in denen kein Geländer steht (Eingang) */
  frei?: [number, number][];
  n?: number;
  gelaender?: boolean;
  stufeX?: number;
}
/** Veranda vor einer Hauswand (z0 = Wand): Dielenboden, Stufe, Pfosten mit Kopfbändern, Geländer, Pultdach ('dach') oder Balkon */
function veranda(b: Bausatz, x: number, z0: number, w: number, t: number, o: VerandaOpt = {}) {
  const h = o.h ?? 1.2;
  const pf = o.pfosten ?? W.weiss;
  const frei = o.frei ?? [[-0.5, 0.5]];
  b.mit(x, B, z0, 0, () => {
    b.teil(kasten(w, 0.1, t, 0.012), W.holzHell, 0, 0.05, t / 2);
    for (let i = 1; i < w / 0.2; i++) linie(b, quader(0.016, 0.012, t - 0.03), -w / 2 + i * 0.2, 0.1, t / 2);
    b.teil(kasten(1.0, 0.05, 0.2, 0.01), W.holzHell, o.stufeX ?? (frei[0]![0] + frei[0]![1]) / 2, 0.025, t + 0.09);
    const n = o.n ?? Math.max(2, Math.round(w / 0.95) + 1);
    const px = (i: number) => -w / 2 + 0.08 + (i * (w - 0.16)) / (n - 1);
    const zp = t - 0.08;
    for (let i = 0; i < n; i++) {
      b.teil(quader(0.07, h, 0.07), pf, px(i), 0.1 + h / 2, zp);
      b.teil(quader(0.12, 0.05, 0.12), pf, px(i), 0.125, zp);
      b.teil(quader(0.12, 0.04, 0.12), pf, px(i), 0.1 + h - 0.02, zp);
      for (const s of [-1, 1]) {
        if ((i === 0 && s < 0) || (i === n - 1 && s > 0)) continue;
        b.teil(quader(0.22, 0.03, 0.03), pf, px(i) + s * 0.09, 0.1 + h - 0.12, zp, { rz: s * 0.78 });
      }
    }
    const gelaender = (xm: number, y: number, l: number) => {
      for (const yy of [0.08, 0.38]) b.teil(quader(l, 0.035, 0.035), pf, xm, y + yy, zp);
      for (let k = 1; k < l / 0.11; k++) b.teil(quader(0.02, 0.3, 0.02), pf, xm - l / 2 + k * 0.11, y + 0.23, zp);
    };
    const seite = (y: number) => {
      for (const s of [-1, 1]) {
        for (const yy of [0.08, 0.38]) b.teil(quader(0.035, 0.035, t - 0.12), pf, s * (w / 2 - 0.08), y + yy, t / 2 - 0.04);
        for (let k = 1; k < (t - 0.12) / 0.12; k++) b.teil(quader(0.02, 0.3, 0.02), pf, s * (w / 2 - 0.08), y + 0.23, 0.02 + k * 0.12);
      }
    };
    if (o.gelaender !== false) {
      for (let i = 0; i < n - 1; i++) {
        const m = (px(i) + px(i + 1)) / 2;
        if (frei.some(([a, c]) => m > a && m < c)) continue;
        gelaender(m, 0.1, px(i + 1) - px(i) - 0.07);
      }
      seite(0.1);
    }
    if (o.balkon) {
      const yb = 0.1 + h;
      b.teil(kasten(w + 0.1, 0.08, t + 0.08, 0.012), W.holzHell, 0, yb + 0.04, t / 2);
      b.teil(quader(w + 0.12, 0.05, 0.04), pf, 0, yb + 0.02, t + 0.045);
      for (let i = 0; i < n; i++) b.teil(quader(0.06, 0.48, 0.06), pf, px(i), yb + 0.3, zp);
      gelaender(0, yb + 0.1, w - 0.16);
      seite(yb + 0.1);
    } else if (o.dach !== false) {
      const farbe = o.dach ?? W.schindel;
      const T = t + 0.24;
      const a = 0.25;
      for (let i = 0; i < 3; i++)
        b.teil(kasten(w + 0.18, 0.045, T / 3 + 0.035, 0.01), i % 2 ? dunkler(farbe, 0.07) : farbe, 0, 0.1 + h + 0.24 - (i + 0.5) * (T / 3) * Math.sin(a), -0.02 + (i + 0.5) * (T / 3) * Math.cos(a), { rx: a, name: i % 2 ? 'dach2' : 'dach' });
      b.teil(quader(w + 0.18, 0.07, 0.03), pf, 0, 0.1 + h + 0.2 - T * Math.sin(a), T * Math.cos(a) - 0.03);
    }
  });
}

/** Schild am Ausleger, schaukelt im Wind (hängt quer zur Wand: von beiden Straßenseiten lesbar) */
function aushang(b: Bausatz, text: string, x: number, y: number, z: number, o: { w?: number; h?: number; grund?: string; schrift?: string } = {}) {
  const w = o.w ?? 0.62;
  const h = o.h ?? 0.26;
  b.teil(quader(0.035, 0.035, w + 0.2), W.eisen, x, y + 0.02, z + (w + 0.2) / 2);
  b.teil(quader(0.025, 0.025, 0.36), W.eisen, x, y - 0.1, z + 0.12, { rx: -0.8 });
  pendelnd(
    b,
    x,
    y,
    z + 0.14 + w / 2,
    (u) => {
      for (const dz of [-w / 2 + 0.06, w / 2 - 0.06]) u.teil(quader(0.012, 0.09, 0.012), W.eisen, 0, -0.045, dz, { keinSchatten: true });
      const st = { grund: o.grund ?? W.weiss, schrift: o.schrift ?? SCHRIFT, rahmen: W.holzDunkel };
      schild(u, text, 0.012, -0.09 - h / 2, 0, PI / 2, w, h, st);
      schild(u, text, -0.012, -0.09 - h / 2, 0, -PI / 2, w, h, st);
    },
    { achse: 'z', winkel: 0.13, tempo: 1.5 },
  );
}
/** Tafel an der Fassade */
const tafel = (b: Bausatz, text: string, x: number, y: number, z: number, w: number, h: number, grund = W.weiss, schrift = SCHRIFT, ry = 0) => schild(b, text, x, y, z, ry, w, h, { grund, schrift, rahmen: W.holzDunkel });

/** Petroleumlampe am Haken, pendelt – mit Lichtschein */
function haengelampe(b: Bausatz, x: number, y: number, z: number, licht = 1.8) {
  pendelnd(
    b,
    x,
    y,
    z,
    (u) => {
      u.teil(zylinder(0.006, 0.006, 0.14, 4), W.eisen, 0, -0.07, 0, { keinSchatten: true });
      u.teil(kegel(0.07, 0.05, 6), W.eisen, 0, -0.15, 0, { keinSchatten: true });
      u.teil(zylinder(0.035, 0.045, 0.1, 6), W.licht, 0, -0.22, 0, { leuchten: '#ffb347', keinSchatten: true });
      u.teil(zylinder(0.055, 0.045, 0.03, 6), W.eisen, 0, -0.285, 0, { keinSchatten: true });
    },
    { achse: 'z', winkel: 0.16, tempo: 1.7 },
  );
  b.licht(x, y - 0.22, z, licht);
}
/** Laternenpfahl mit Ausleger und Hängelampe */
function lampenpfahl(b: Bausatz, x: number, z: number, y0 = B, h = 1.25, ry = 0) {
  b.mit(x, y0, z, ry, () => {
    b.teil(quader(0.07, h, 0.07), W.holzDunkel, 0, h / 2, 0);
    b.teil(quader(0.3, 0.045, 0.045), W.holzDunkel, 0.12, h - 0.06, 0);
    b.teil(quader(0.2, 0.03, 0.03), W.holzDunkel, 0.08, h - 0.16, 0, { rz: 0.78 });
    haengelampe(b, 0.24, h - 0.08, 0);
  });
}
/** Anbindebalken */
function anbinder(b: Bausatz, x: number, z: number, ry = 0, w = 1.0, y0 = B) {
  b.mit(x, y0, z, ry, () => {
    for (const s of [-1, 1]) b.teil(zylinder(0.035, 0.045, 0.5, 6), W.holzDunkel, s * w * 0.42, 0.25, 0);
    b.teil(zylinder(0.03, 0.03, w, 6), W.holzDunkel, 0, 0.45, 0, { rz: PI / 2 });
  });
}
/** Wassertrog */
function trog(b: Bausatz, x: number, z: number, ry = 0, w = 0.75, y0 = B) {
  b.mit(x, y0, z, ry, () => {
    b.teil(kasten(w, 0.2, 0.28, 0.02), W.holzDunkel, 0, 0.14, 0);
    b.teil(quader(w - 0.07, 0.02, 0.21), W.wasser, 0, 0.235, 0, { glanz: true });
    for (const s of [-1, 1]) b.teil(quader(0.05, 0.26, 0.32), W.holzDunkel, s * (w / 2 - 0.08), 0.13, 0);
  });
}
/** Pferd, das lebt: Hals und Kopf nicken (grast/trinkt ab und zu), der Schweif schlägt. Nase nach +x */
function ross(b: Bausatz, x: number, z: number, ry: number, fell: string, o: { s?: number; sattel?: string | false; y0?: number; trinkt?: boolean } = {}) {
  const dunkel = W.holzDunkel;
  b.mit(
    x,
    o.y0 ?? B,
    z,
    ry,
    () => {
      for (const [bx, bz] of [[-0.2, -0.075], [-0.2, 0.075], [0.2, -0.075], [0.2, 0.075]] as const) {
        b.teil(quader(0.055, 0.42, 0.055), fell, bx, 0.22, bz);
        b.teil(quader(0.065, 0.05, 0.065), dunkel, bx, 0.025, bz);
      }
      b.teil(kasten(0.6, 0.25, 0.25, 0.09), fell, 0, 0.53, 0);
      if (o.sattel !== false) {
        b.teil(kasten(0.24, 0.04, 0.28, 0.01), o.sattel ?? W.rot, -0.02, 0.665, 0);
        b.teil(kasten(0.2, 0.06, 0.2, 0.025), dunkel, -0.02, 0.7, 0);
        b.teil(kasten(0.05, 0.08, 0.1, 0.02), dunkel, 0.08, 0.74, 0);
      }
      b.lebendig(
        0.25,
        0.58,
        0,
        (u) => {
          u.teil(quader(0.12, 0.34, 0.12), fell, 0.07, 0.13, 0, { rz: -0.6 });
          u.teil(kasten(0.26, 0.12, 0.13, 0.035), fell, 0.24, 0.28, 0);
          u.teil(quader(0.045, 0.28, 0.03), dunkel, 0.0, 0.18, 0, { rz: -0.6 });
          for (const q of [-1, 1]) u.teil(kegel(0.022, 0.075, 4), fell, 0.13, 0.37, q * 0.04);
          u.teil(quader(0.03, 0.05, 0.14), dunkel, 0.3, 0.3, 0);
        },
        (obj, t) => {
          const takt = t % 11;
          const tief = o.trinkt && takt < 4 ? Math.sin((takt / 4) * PI) : 0;
          obj.rotation.z = -1.05 * tief + Math.sin(t * 1.3) * 0.05;
          obj.rotation.y = Math.sin(t * 0.47) * 0.22 * (1 - tief);
        },
      );
      b.lebendig(
        -0.3,
        0.6,
        0,
        (u) => u.teil(quader(0.045, 0.32, 0.045), dunkel, -0.05, -0.14, 0, { rz: -0.35 }),
        (obj, t) => {
          obj.rotation.x = Math.sin(t * 2.6) * 0.4 * Math.max(0.2, Math.sin(t * 0.4));
          obj.rotation.z = Math.sin(t * 1.1) * 0.1;
        },
      );
    },
    o.s ?? 0.9,
  );
}
/** Langhorn-Rind: grast und hebt den Kopf */
function rind(b: Bausatz, x: number, z: number, ry: number, fell: string, s = 0.9, y0 = B) {
  b.mit(
    x,
    y0,
    z,
    ry,
    () => {
      for (const [bx, bz] of [[-0.2, -0.09], [-0.2, 0.09], [0.2, -0.09], [0.2, 0.09]] as const) b.teil(quader(0.06, 0.3, 0.06), fell, bx, 0.15, bz);
      b.teil(kasten(0.62, 0.28, 0.3, 0.09), fell, 0, 0.42, 0);
      b.teil(kasten(0.2, 0.1, 0.24, 0.04), W.weiss, 0.05, 0.31, 0);
      b.teil(quader(0.03, 0.24, 0.03), fell, -0.32, 0.4, 0, { rz: -0.2 });
      b.lebendig(
        0.3,
        0.48,
        0,
        (u) => {
          u.teil(kasten(0.24, 0.16, 0.17, 0.05), fell, 0.11, 0.0, 0);
          u.teil(kasten(0.09, 0.09, 0.13, 0.03), W.weiss, 0.24, -0.03, 0);
          for (const q of [-1, 1]) {
            u.teil(zylinder(0.016, 0.022, 0.2, 5), W.weiss, 0.07, 0.09, q * 0.17, { rx: PI / 2 });
            u.teil(kegel(0.016, 0.1, 5), W.weiss, 0.07, 0.13, q * 0.28, { rx: q * 0.6 });
          }
        },
        (obj, t) => {
          const takt = t % 9;
          const unten = takt < 5.5 ? 1 : 0.5 + 0.5 * Math.cos(((takt - 5.5) / 3.5) * PI * 2);
          obj.rotation.z = -0.75 * unten + Math.sin(t * 7) * 0.035 * unten;
          obj.rotation.y = Math.sin(t * 0.5) * 0.35 * (1 - unten);
        },
      );
    },
    s,
  );
}
/** Schaukelstuhl, wippt */
function schaukelstuhl(b: Bausatz, x: number, y: number, z: number, ry = 0, farbe = W.holz) {
  pendelnd(
    b,
    x,
    y + 0.02,
    z,
    (u) => {
      for (const s of [-1, 1]) {
        u.teil(kasten(0.03, 0.03, 0.4, 0.01), farbe, s * 0.12, 0, 0);
        for (const dz of [-0.11, 0.11]) u.teil(quader(0.028, dz < 0 ? 0.52 : 0.3, 0.028), farbe, s * 0.12, dz < 0 ? 0.27 : 0.16, dz);
        u.teil(quader(0.035, 0.025, 0.26), farbe, s * 0.12, 0.31, 0);
      }
      u.teil(kasten(0.27, 0.03, 0.26, 0.01), farbe, 0, 0.2, 0);
      for (const yy of [0.34, 0.44, 0.52]) u.teil(quader(0.24, 0.05, 0.02), farbe, 0, yy, -0.11);
    },
    { achse: 'x', winkel: 0.15, tempo: 1.6, ry },
  );
}
/** Wimpelkette zwischen zwei Punkten gleicher Höhe, flattert */
function wimpel(b: Bausatz, x: number, y: number, z: number, lang: number, ry = 0, farben: [string, string] = [W.rot, W.senf]) {
  wehend(
    b,
    x,
    y,
    z,
    (u) => {
      const n = Math.round(lang / 0.17);
      for (let i = 0; i < n; i++) {
        const k = (i + 0.5) / n;
        u.teil(kegel(0.075, 0.15, 3), farben[i % 2]!, -lang / 2 + k * lang, -0.07 - 0.1 * (1 - (2 * k - 1) ** 2), 0, { rz: PI, sz: 0.18, keinSchatten: true });
      }
    },
    { staerke: 0.3, tempo: 2.4, ry },
  );
}
/** Fahne am Mast (Tuch weht um den Mast) */
function fahne(b: Bausatz, x: number, y: number, z: number, h: number, farbe: string, o: { w?: number; hh?: number } = {}) {
  b.teil(zylinder(0.014, 0.018, h, 5), W.holzDunkel, x, y + h / 2, z);
  wehend(b, x, y + h - 0.02, z, (u) => u.teil(kasten(o.w ?? 0.3, o.hh ?? 0.18, 0.012, 0.004), farbe, (o.w ?? 0.3) / 2 + 0.01, -(o.hh ?? 0.18) / 2, 0), { achse: 'y', staerke: 0.5, tempo: 2.1 });
}
/** Wetterfahne mit Pfeil, dreht sich träge hin und her */
function wetterfahne(b: Bausatz, x: number, y: number, z: number) {
  b.teil(zylinder(0.012, 0.012, 0.36, 5), W.eisen, x, y + 0.18, z);
  b.lebendig(
    x,
    y + 0.33,
    z,
    (u) => {
      u.teil(quader(0.4, 0.02, 0.02), W.eisen, 0, 0, 0);
      u.teil(kegel(0.045, 0.1, 4), W.eisen, 0.22, 0, 0, { rz: -PI / 2 });
      u.teil(kasten(0.13, 0.11, 0.012, 0.004), W.eisen, -0.19, 0, 0);
    },
    (obj, t) => (obj.rotation.y = Math.sin(t * 0.31) * 1.3 + Math.sin(t * 1.9) * 0.12),
  );
}
/** Vogel, der kreist (Geier, Krähe): flache Flügel */
function vogel(u: Bausatz, s = 1, farbe = W.schwarz) {
  u.teil(kugel(0.05 * s, 6, 4), farbe, 0, 0, 0, { sx: 1.8, keinSchatten: true });
  u.teil(kasten(0.1 * s, 0.012 * s, 0.42 * s, 0.004), farbe, -0.01, 0.01, 0, { keinSchatten: true });
  u.teil(kegel(0.03 * s, 0.08 * s, 4), farbe, -0.11 * s, 0, 0, { rz: PI / 2, keinSchatten: true });
}
/** Windrad auf Gitterturm (Westernwindrad): das Rad dreht sich. Fuß bei (x, y0, z) */
function windrad(b: Bausatz, x: number, y0: number, z: number, h = 2.2, ry = 0, r = 0.42) {
  b.mit(x, y0, z, ry, () => {
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) b.teil(quader(0.045, h + 0.02, 0.045), W.holzDunkel, sx * 0.15, h / 2, sz * 0.15, { rz: sx * 0.085, rx: -sz * 0.085 });
    for (let k = 1; k <= 3; k++) {
      const yy = (k * h) / 4;
      const q = 0.24 - (yy / h) * 0.17;
      for (const s of [-1, 1]) {
        b.teil(quader(q * 2, 0.03, 0.03), W.holzDunkel, 0, yy, s * q);
        b.teil(quader(0.03, 0.03, q * 2), W.holzDunkel, s * q, yy, 0);
      }
    }
    b.teil(kasten(0.3, 0.04, 0.3, 0.01), W.holzDunkel, 0, h, 0);
    b.teil(quader(0.05, 0.05, 0.3), W.eisen, 0, h + 0.1, 0.06);
    b.teil(kasten(0.02, 0.2, 0.26, 0.005), W.rot, 0, h + 0.1, -0.24);
    drehend(
      b,
      0,
      h + 0.1,
      0.22,
      (u) => {
        for (let i = 0; i < 10; i++) {
          const a = (i * PI * 2) / 10;
          u.teil(kasten(0.09, r * 0.72, 0.012, 0.004), W.blech, Math.sin(a) * r * 0.62, Math.cos(a) * r * 0.62, 0, { rz: -a, ry: 0.5, ...METALL });
        }
        u.teil(torus(r * 0.95, 0.012), W.blech, 0, 0, 0, METALL);
        u.teil(zylinder(0.045, 0.045, 0.06, 8), W.blech, 0, 0, 0, { rx: PI / 2, ...METALL });
      },
      { tempo: 1.6 },
    );
  });
}

interface LadenOpt {
  w: number;
  d?: number;
  /** Wandhöhe */
  h?: number;
  x?: number;
  /** z der Vorderwand */
  zv?: number;
  farbe: string;
  front?: string;
  ecke?: string;
  gesims?: string;
  /** Höhe der Scheinfassade über der Wand (0 = keine) */
  fh?: number;
  form?: FassadenForm;
  dach?: string;
  dachH?: number;
  rohr?: 'blech' | 'kamin' | false;
  seitenfenster?: boolean;
}
/** Westernhaus: Bretterwände, Schindeldach, vorn die Scheinfassade. Türen, Fenster und Veranda setzt jedes Gebäude selbst */
function laden(b: Bausatz, o: LadenOpt) {
  const d = o.d ?? 2.5;
  const h = o.h ?? 1.9;
  const x = o.x ?? 0;
  const zv = o.zv ?? 0.75;
  const zm = zv - d / 2;
  const dachH = o.dachH ?? 0.55;
  const fh = o.fh ?? 0.75;
  bretterhaus(b, o.w, h, d, o.farbe, { x, z: zm, ecke: o.ecke });
  dachLaengs(b, x, zm - 0.04, o.w, d - 0.1, dachH, B + h, o.dach ?? W.schindel, o.farbe);
  const top = fh > 0 ? fassade(b, x, zv, o.w + 0.14, h + fh, o.front ?? o.farbe, { form: o.form, gesims: o.gesims ?? o.ecke }) : B + h + dachH;
  let rauch = V(x, B + h + dachH, zm);
  if (o.rohr !== false) rauch = (o.rohr === 'kamin' ? kamin : ofenrohr)(b, x + o.w * 0.27, B + h + dachH * 0.3, zm - d * 0.22, 0.75);
  if (o.seitenfenster !== false)
    for (const s of [-1, 1]) for (const fz of [zm - d * 0.22, zm + d * 0.22]) hausfenster(b, x + s * (o.w / 2 + 0.003), B + Math.min(h * 0.55, 1.05), fz, (s * PI) / 2, { w: 0.3, h: 0.48 });
  // zf = Vorderseite der Scheinfassade (zv + 0,09, aufgerundet): Türen und Fenster gehören dorthin, sonst stecken sie in der Fassade (E286)
  return { x, zv, zf: fh > 0 ? zv + 0.1 : zv, zm, h, oben: B + h, top, rauch, hinten: zv - d };
}

/** fünfzackiger Stern (Sheriff) flach in der x/y-Ebene, Blick nach +z */
function stern(b: Bausatz, x: number, y: number, z: number, r: number, farbe = W.messing) {
  b.teil(zylinder(r * 0.5, r * 0.5, 0.025, 5), farbe, x, y, z, { rx: PI / 2, ...METALL });
  for (let i = 0; i < 5; i++) {
    const a = (i * PI * 2) / 5;
    b.teil(kegel(r * 0.3, r * 0.62, 3), farbe, x + Math.sin(a) * r * 0.62, y + Math.cos(a) * r * 0.62, z, { rz: -a, sz: 0.1, ...METALL });
  }
}
/** Wagenrad mit Speichen (Achse entlang z) – in einen Bausatz oder ein drehendes Teil */
function wagenrad(b: Bausatz, x: number, y: number, z: number, r: number, farbe = W.holzDunkel) {
  b.teil(torus(r, r * 0.13), farbe, x, y, z);
  b.teil(zylinder(r * 0.2, r * 0.2, 0.07, 7), farbe, x, y, z, { rx: PI / 2 });
  for (let i = 0; i < 4; i++) b.teil(quader(r * 2 - 0.02, r * 0.11, 0.022), farbe, x, y, z, { rz: (i * PI) / 4 });
}
/** Seil/Leine von x1 nach x2 */
const linieSeil = (b: Bausatz, x1: number, x2: number, y: number, z: number) => b.teil(quader(Math.abs(x2 - x1), 0.012, 0.012), W.tuch, (x1 + x2) / 2, y, z);
/** Postkutsche (Nase nach +x): Kasten, Kutschbock, Gepäck; Räder nur für die stehende Kutsche */
function kutsche(b: Bausatz, farbe: string, o: { raeder?: boolean; gepaeck?: boolean; deichsel?: boolean } = {}) {
  b.teil(kasten(0.64, 0.42, 0.46, 0.1), farbe, -0.08, 0.52, 0);
  b.teil(kasten(0.58, 0.1, 0.42, 0.04), W.senf, -0.08, 0.33, 0);
  b.teil(kasten(0.7, 0.05, 0.52, 0.02), W.eisen, -0.08, 0.75, 0);
  for (const s of [-1, 1]) {
    fenster(b, -0.08, 0.6, s * 0.232, s > 0 ? 0 : PI, { w: 0.17, h: 0.15, rahmen: W.senf });
    for (const dx of [-0.26, 0.1]) fenster(b, dx, 0.6, s * 0.232, s > 0 ? 0 : PI, { w: 0.09, h: 0.13, rahmen: W.senf });
    b.teil(quader(0.2, 0.2, 0.012), W.senf, -0.08, 0.42, s * 0.236);
  }
  b.teil(kasten(0.2, 0.05, 0.44, 0.015), W.eisen, 0.34, 0.6, 0);
  b.teil(quader(0.04, 0.22, 0.42), W.eisen, 0.43, 0.5, 0, { rz: -0.3 });
  b.teil(kasten(0.17, 0.24, 0.42, 0.03), W.holzDunkel, -0.48, 0.44, 0);
  if (o.gepaeck !== false) {
    b.teil(kasten(0.22, 0.12, 0.17, 0.02), W.holz, -0.22, 0.84, 0.08);
    b.teil(kasten(0.17, 0.1, 0.22, 0.02), W.holzHell, 0.06, 0.83, -0.08, { ry: 0.3 });
    b.teil(zylinder(0.05, 0.05, 0.24, 6), W.tuch, -0.2, 0.83, -0.14, { rz: PI / 2 });
  }
  if (o.raeder) for (const s of [-1, 1]) {
    wagenrad(b, -0.3, 0.27, s * 0.3, 0.27, W.senf);
    wagenrad(b, 0.24, 0.2, s * 0.3, 0.2, W.senf);
  }
  for (const dx of [-0.3, 0.24]) b.teil(quader(0.04, 0.04, 0.6), W.eisen, dx, dx < 0 ? 0.27 : 0.2, 0);
  if (o.deichsel !== false) b.teil(quader(0.62, 0.03, 0.03), W.holzDunkel, 0.72, 0.13, 0, { rz: -0.2 });
}
/** Gestreifte Markise ('dach'/'dach2'), fällt nach vorn ab */
function markise(b: Bausatz, x: number, y: number, z: number, w: number, t: number, f1: string, f2 = W.tuch, a = 0.3) {
  const n = Math.max(4, Math.round(w / 0.24));
  for (let i = 0; i < n; i++) b.teil(kasten(w / n + 0.004, 0.03, t, 0.006), i % 2 ? f2 : f1, x - w / 2 + ((i + 0.5) * w) / n, y - (t / 2) * Math.sin(a), z + (t / 2) * Math.cos(a), { rx: a, name: i % 2 ? 'dach2' : 'dach' });
  for (let i = 0; i < n; i++) b.teil(kasten(w / n + 0.004, 0.1, 0.02, 0.006), i % 2 ? f2 : f1, x - w / 2 + ((i + 0.5) * w) / n, y - t * Math.sin(a) - 0.04, z + t * Math.cos(a), { name: i % 2 ? 'dach2' : 'dach' });
}
/** Lattenzaun (weiß) entlang lokal x */
function lattenzaun(b: Bausatz, x: number, z: number, ry: number, lang: number, farbe = W.weiss, y0 = B) {
  b.mit(x, y0, z, ry, () => {
    for (const yy of [0.14, 0.32]) b.teil(quader(lang, 0.03, 0.025), farbe, 0, yy, 0);
    const n = Math.round(lang / 0.13);
    for (let i = 0; i <= n; i++) {
      const px = -lang / 2 + (i * lang) / n;
      b.teil(quader(0.055, 0.4, 0.02), farbe, px, 0.2, 0.02);
      b.teil(kegel(0.04, 0.06, 4), farbe, px, 0.43, 0.02, { sz: 0.4 });
    }
  });
}
/** Koppelzaun: Pfosten und zwei Stangen entlang lokal x */
function koppel(b: Bausatz, x: number, z: number, ry: number, lang: number, y0 = B, farbe = W.holzGrau) {
  b.mit(x, y0, z, ry, () => {
    const n = Math.max(1, Math.round(lang / 0.8));
    for (let i = 0; i <= n; i++) b.teil(zylinder(0.04, 0.05, 0.62, 5), farbe, -lang / 2 + (i * lang) / n, 0.31, 0);
    for (const [yy, k] of [[0.24, 0.02], [0.48, -0.015]] as const) b.teil(quader(lang + 0.1, 0.05, 0.035), farbe, 0, yy, 0.03, { rz: k });
  });
}
/** Holzkreuz oder Grabbrett */
function grab(b: Bausatz, x: number, z: number, art: number, y0 = B, ry = 0) {
  b.mit(x, y0, z, ry, () => {
    b.teil(kugel(0.3, 7, 4), W.sandDunkel, 0, 0, 0.38, { sy: 0.22, sx: 0.6, sz: 1.1 });
    if (art % 2) {
      b.teil(quader(0.05, 0.52, 0.04), W.holzGrau, 0, 0.26, 0, { rz: 0.06 });
      b.teil(quader(0.3, 0.05, 0.04), W.holzGrau, 0, 0.38, 0, { rz: 0.06 });
    } else {
      b.teil(kasten(0.26, 0.36, 0.05, 0.02), W.holzGrau, 0, 0.18, 0, { rz: -0.05 });
      b.teil(zylinder(0.13, 0.13, 0.05, 10), W.holzGrau, -0.01, 0.36, 0, { rx: PI / 2 });
    }
  });
}
/** Balkenwaage: der Balken pendelt */
function waage(b: Bausatz, x: number, y: number, z: number, s = 1, ry = 0) {
  b.mit(x, y, z, ry, () => {
    b.teil(kasten(0.2, 0.04, 0.14, 0.01), W.holzDunkel, 0, 0.02, 0);
    b.teil(zylinder(0.014, 0.02, 0.4, 6), W.messing, 0, 0.22, 0, METALL);
    pendelnd(
      b,
      0,
      0.42,
      0,
      (u) => {
        u.teil(quader(0.46, 0.02, 0.02), W.messing, 0, 0, 0, METALL);
        for (const q of [-1, 1]) {
          u.teil(zylinder(0.004, 0.004, 0.16, 4), W.messing, q * 0.21, -0.08, 0, METALL);
          u.teil(zylinder(0.075, 0.045, 0.03, 8), W.messing, q * 0.21, -0.17, 0, METALL);
        }
        u.teil(ikosaeder(0.035, 0), W.messing, -0.21, -0.14, 0, METALL);
      },
      { winkel: 0.16, tempo: 1.1 },
    );
  }, s);
}
/** Lagerfeuer mit Steinkreis */
function feuer(b: Bausatz, x: number, y: number, z: number, s = 1) {
  for (let i = 0; i < 6; i++) b.teil(ikosaeder(0.05 * s, 0), W.fels, x + Math.sin(i * 1.05) * 0.16 * s, y + 0.03, z + Math.cos(i * 1.05) * 0.16 * s, { flach: true });
  for (const r of [0.4, 1.9]) b.teil(zylinder(0.025 * s, 0.025 * s, 0.26 * s, 5), W.holzDunkel, x, y + 0.05, z, { rz: PI / 2 - 0.25, ry: r });
  flamme(b, x, y + 0.05, z, { s });
}

// ---- Gebäude --------------------------------------------------------------------------------------------

/** Rathaus = Stadthalle mit Balkon und Glockentürmchen, daneben das Sheriff-Büro mit Zelle */
const rathaus: Bauer = (b) => {
  platz(b);
  const hx = -0.6;
  const H = laden(b, { w: 2.6, d: 2.3, h: 2.55, x: hx, zv: 0.5, farbe: W.weiss, ecke: W.blau, fh: 0.7, form: 'giebel', rohr: 'kamin' });
  veranda(b, hx, 0.5, 2.6, 0.95, { balkon: true, h: 1.2, frei: [[-0.5, 0.5]] });
  holztuer(b, hx, H.zf, 0, { w: 0.66, h: 1.0, farbe: W.blau, glas: true, y0: B + 0.1 });
  for (const s of [-1, 1]) {
    hausfenster(b, hx + s * 0.86, B + 0.78, H.zf, 0, { w: 0.4, h: 0.6, laden: W.blau });
    hausfenster(b, hx + s * 0.86, B + 1.98, H.zf, 0, { w: 0.34, h: 0.5, laden: W.blau, bogen: true });
    haengelampe(b, hx + s * 0.62, B + 1.29, 1.15);
  }
  holztuer(b, hx, H.zf, 0, { w: 0.46, h: 0.86, farbe: W.blau, glas: true, y0: B + 1.38 });
  tafel(b, 'RATHAUS', hx, B + 2.76, 0.6, 1.5, 0.3, W.blau, W.weiss);
  stern(b, hx, B + 3.46, 0.6, 0.15);
  // Glockentürmchen auf dem First mit Wetterfahne
  const cz = H.zm - 0.1;
  b.teil(kasten(0.58, 0.4, 0.58, 0.02), W.weiss, hx, B + 3.12, cz);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(quader(0.07, 0.42, 0.07), W.blau, hx + sx * 0.22, B + 3.52, cz + sz * 0.22);
  b.teil(halbkugel(0.12, 10), W.messing, hx, B + 3.5, cz, { sy: 1.2, ...METALL });
  b.teil(pyramide(0.78, 0.55), W.schindel, hx, B + 3.73 + 0.275, cz, { name: 'dach' });
  wetterfahne(b, hx, B + 4.26, cz);
  wimpel(b, hx, B + 1.86, 1.42, 2.3);
  // Bank und Blumenkasten auf der Veranda
  b.teil(kasten(0.6, 0.05, 0.2, 0.01), W.holz, hx - 0.86, B + 0.32, 0.66);
  for (const s of [-1, 1]) b.teil(quader(0.04, 0.2, 0.18), W.holz, hx - 0.86 + s * 0.25, B + 0.2, 0.66);
  // Sheriff-Büro
  const sx = 1.5;
  laden(b, { w: 1.6, d: 1.9, h: 1.35, x: sx, zv: 0.3, farbe: W.holz, ecke: W.holzDunkel, gesims: W.holzDunkel, fh: 0.55, dachH: 0.35, seitenfenster: false });
  b.teil(kasten(1.6, 0.08, 0.62, 0.01), W.holzHell, sx, B + 0.04, 0.61);
  for (let i = 1; i < 8; i++) linie(b, quader(0.016, 0.012, 0.6), sx - 0.8 + i * 0.2, B + 0.08, 0.61);
  for (const s of [-1, 1]) b.teil(quader(0.06, 1.12, 0.06), W.holzDunkel, sx + s * 0.72, B + 0.6, 0.86);
  for (let i = 0; i < 3; i++) b.teil(kasten(1.7, 0.04, 0.26, 0.01), i % 2 ? dunkler(W.schindel, 0.07) : W.schindel, sx, B + 1.31 - i * 0.055, 0.4 + i * 0.22, { rx: 0.25, name: i % 2 ? 'dach2' : 'dach' });
  holztuer(b, sx - 0.32, 0.4, 0, { w: 0.46, h: 0.86, farbe: W.holzDunkel, y0: B + 0.06 });
  // Zellenfenster mit Gitter
  for (const [fx, fz, ry] of [[sx + 0.4, 0.4, 0], [sx + 0.803, -0.6, PI / 2]] as const)
    b.mit(fx, B + 0.82, fz, ry, () => {
      fenster(b, 0, 0, 0, 0, { w: 0.36, h: 0.4, rahmen: W.holzDunkel });
      for (let i = -1; i <= 1; i++) b.teil(quader(0.022, 0.44, 0.022), W.eisen, i * 0.1, 0, 0.07);
    });
  tafel(b, 'SHERIFF', sx + 0.12, B + 1.58, 0.4, 1.0, 0.24, W.tuch);
  stern(b, sx - 0.6, B + 1.58, 0.42, 0.11);
  schaukelstuhl(b, sx + 0.38, B + 0.08, 0.66, -0.25);
  // Steckbrief-Brett
  b.mit(2.12, B, 1.2, -0.5, () => {
    for (const s of [-1, 1]) b.teil(quader(0.05, 0.85, 0.05), W.holzDunkel, s * 0.24, 0.42, 0);
    b.teil(kasten(0.56, 0.42, 0.04, 0.01), W.holz, 0, 0.66, 0.01);
    for (const [px, py, rz] of [[-0.13, 0.7, 0.05], [0.13, 0.66, -0.07]] as const) {
      b.teil(quader(0.2, 0.26, 0.01), W.tuch, px, py, 0.035, { rz });
      b.teil(kugel(0.04, 6, 4), W.eisen, px, py + 0.02, 0.04, { sz: 0.2 });
    }
  });
  // Pferd an der Tränke
  trog(b, 0.95, 1.42, PI / 2, 0.7);
  ross(b, 1.6, 1.42, PI, '#7a5236', { trinkt: true });
  gestruepp(b, -2.1, 1.75, 0.9);
  return { rauch: [H.rauch], hoehe: 4.8, anker: { fahne: [2.15, B, 2.05] } };
};

/** Uni = rotes Schulhaus mit Glockentürmchen, Schulhof mit Schaukel und Wippe */
const uni: Bauer = (b) => {
  platz(b);
  const x = -0.4;
  const zv = 0.6;
  const zm = zv - 1.3;
  bretterhaus(b, 2.3, 1.7, 2.6, W.rot, { x, z: zm });
  dachLaengs(b, x, zm, 2.3, 2.6, 1.0, B + 1.7, W.schindel, W.rot, 0.2);
  for (const s of [-1, 1]) {
    b.teil(quader(1.5, 0.07, 0.05), W.weiss, x + s * 0.63, B + 2.22, zv + 0.2, { rz: -s * Math.atan2(1.0, 1.35) });
    hausfenster(b, x + s * 0.74, B + 0.9, zv, 0, { w: 0.3, h: 0.72, laden: W.weiss });
    for (const fz of [zm - 0.75, zm + 0.05, zm + 0.85]) hausfenster(b, x + s * 1.153, B + 0.95, fz, (s * PI) / 2, { w: 0.32, h: 0.74 });
  }
  fenster(b, x, B + 2.08, zv + 0.01, 0, { w: 0.34, rund: true, rahmen: W.weiss });
  // Vorbau: Stufen, Vordach auf zwei Pfosten
  b.teil(kasten(1.2, 0.1, 0.55, 0.012), W.holzHell, x, B + 0.05, zv + 0.27);
  b.teil(kasten(0.9, 0.05, 0.2, 0.01), W.holzHell, x, B + 0.025, zv + 0.64);
  for (const s of [-1, 1]) b.teil(quader(0.07, 1.15, 0.07), W.weiss, x + s * 0.5, B + 0.67, zv + 0.47);
  for (const s of [-1, 1]) b.teil(kasten(0.78, 0.045, 0.66, 0.01), W.schindel, x + s * 0.33, B + 1.4, zv + 0.28, { rz: -s * 0.5, name: 'dach' });
  b.teil(giebel(1.16, 0.32, 0.04), W.weiss, x, B + 1.24, zv + 0.58);
  holztuer(b, x, zv, 0, { w: 0.6, h: 0.98, farbe: W.holzDunkel, y0: B + 0.1 });
  tafel(b, 'SCHULE', x, B + 1.62, zv + 0.03, 0.8, 0.2, W.weiss);
  // Glockentürmchen
  const tz = zv - 0.4;
  b.teil(kasten(0.66, 0.5, 0.66, 0.02), W.weiss, x, B + 2.75, tz);
  b.teil(kasten(0.76, 0.06, 0.76, 0.012), W.weiss, x, B + 3.02, tz);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(quader(0.07, 0.5, 0.07), W.weiss, x + sx * 0.27, B + 3.3, tz + sz * 0.27);
  pendelnd(
    b,
    x,
    B + 3.52,
    tz,
    (u) => {
      u.teil(halbkugel(0.16, 10), W.messing, 0, -0.26, 0, { sy: 1.25, ...METALL });
      u.teil(zylinder(0.17, 0.17, 0.03, 10), W.messing, 0, -0.26, 0, METALL);
      u.teil(zylinder(0.012, 0.012, 0.3, 4), W.messing, 0, -0.15, 0, METALL);
    },
    { achse: 'x', winkel: 0.35, tempo: 2.1 },
  );
  b.teil(pyramide(0.9, 0.7), W.schindel, x, B + 3.55 + 0.35, tz, { name: 'dach' });
  b.teil(kugel(0.05, 7, 5), W.messing, x, B + 4.28, tz, METALL);
  wetterfahne(b, x, B + 4.3, tz);
  const rauch = ofenrohr(b, x + 0.6, B + 2.2, zm - 0.8, 0.7);
  // Schulhof: Schaukel
  const hx = 1.6;
  for (const sz of [-0.55, 0.55])
    for (const s of [-1, 1]) b.teil(quader(0.05, 1.35, 0.05), W.holz, hx + s * 0.22, B + 0.65, -0.4 + sz, { rz: -s * 0.33 });
  b.teil(zylinder(0.03, 0.03, 1.3, 6), W.holz, hx, B + 1.28, -0.4, { rx: PI / 2 });
  pendelnd(
    b,
    hx,
    B + 1.27,
    -0.4,
    (u) => {
      for (const q of [-1, 1]) u.teil(quader(0.012, 0.9, 0.012), W.tuch, 0, -0.45, q * 0.16, { keinSchatten: true });
      u.teil(kasten(0.14, 0.03, 0.4, 0.01), W.holz, 0, -0.9, 0);
    },
    { winkel: 0.5, tempo: 2.0 },
  );
  // Wippe
  b.teil(giebel(0.26, 0.2, 0.2), W.holzDunkel, hx - 0.1, B, 1.25);
  pendelnd(
    b,
    hx - 0.1,
    B + 0.22,
    1.25,
    (u) => {
      u.teil(kasten(1.25, 0.035, 0.16, 0.01), W.holzHell, 0, 0, 0);
      for (const q of [-1, 1]) u.teil(quader(0.03, 0.1, 0.14), W.holzHell, q * 0.42, 0.06, 0);
    },
    { winkel: 0.22, tempo: 1.3 },
  );
  // roter Ball hüpft
  b.lebendig(0.85, B + 0.07, 1.55, (u) => u.teil(kugel(0.07, 8, 6), W.senf, 0, 0, 0), (obj, t) => {
    const k = (t * 0.9) % 3;
    obj.position.y = k < 2 ? Math.abs(Math.sin(k * PI * 1.5)) * 0.32 * (1 - k / 2.2) : 0;
  });
  // Rechentafel auf der Staffelei
  b.mit(0.98, B, 0.95, -0.35, () => {
    for (const s of [-1, 1]) b.teil(quader(0.035, 0.85, 0.035), W.holz, s * 0.25, 0.42, 0, { rz: s * 0.08 });
    b.teil(quader(0.035, 0.8, 0.035), W.holz, 0, 0.38, -0.2, { rx: -0.45 });
    schild(b, '1 + 1 = 2', 0, 0.6, 0.03, 0, 0.58, 0.36, { grund: '#33493f', schrift: W.weiss, rahmen: W.holz });
  });
  // Lattenzaun und Plumpsklo hinten
  lattenzaun(b, 2.28, -0.6, PI / 2, 2.9);
  lattenzaun(b, -2.28, -0.9, PI / 2, 2.3);
  b.mit(1.7, B, -1.75, 0, () => {
    bretterhaus(b, 0.55, 1.0, 0.55, W.holzGrau, { y0: 0, latten: true, ecke: false, sockel: false });
    b.teil(kasten(0.7, 0.04, 0.72, 0.01), W.schindel, 0, 1.06, 0.02, { rx: 0.2, name: 'dach2' });
    b.teil(quader(0.34, 0.8, 0.02), W.holz, 0, 0.42, 0.28);
    b.teil(kugel(0.05, 8, 5), W.schwarz, 0, 0.66, 0.292, { sz: 0.1 });
  });
  // Bank mit Büchern und Apfel
  b.teil(kasten(0.7, 0.05, 0.22, 0.01), W.holz, -1.75, B + 0.28, 1.35);
  for (const s of [-1, 1]) b.teil(quader(0.05, 0.28, 0.2), W.holz, -1.75 + s * 0.28, B + 0.14, 1.35);
  b.teil(kasten(0.2, 0.05, 0.15, 0.01), W.blau, -1.85, B + 0.33, 1.35, { ry: 0.3 });
  b.teil(kasten(0.18, 0.04, 0.14, 0.01), W.senf, -1.84, B + 0.375, 1.35, { ry: -0.2 });
  b.teil(kugel(0.04, 6, 5), W.rot, -1.58, B + 0.345, 1.37);
  saguaro(b, -2.0, 0.55, 0.9);
  return { rauch: [rauch], hoehe: 4.7 };
};

/** Bibliothek = Zeitungsdruckerei und Bücherstube: Druckpresse mit Schwungrad, frische Bögen an der Leine */
const bibliothek: Bauer = (b) => {
  platz(b);
  const H = laden(b, { w: 2.9, d: 2.4, h: 1.85, zv: 0.65, farbe: W.blau, ecke: W.weiss, fh: 0.8, form: 'stufe' });
  veranda(b, 0, 0.65, 2.9, 0.98, { h: 1.15, frei: [[-0.5, 0.5]] });
  holztuer(b, 0, H.zf, 0, { glas: true, farbe: W.holzDunkel, y0: B + 0.1 });
  for (const s of [-1, 1]) fenster(b, s * 0.95, B + 0.85, H.zf, 0, { w: 0.7, h: 0.56, rahmen: W.weiss, kreuz: true, bank: true });
  tafel(b, 'ZEITUNG & BÜCHER', 0, B + 2.2, 0.75, 2.2, 0.3, W.weiss);
  // aufgeschlagenes Buch im Giebelfeld
  for (const s of [-1, 1]) b.teil(kasten(0.3, 0.36, 0.03, 0.01), W.weiss, s * 0.155, B + 2.86, 0.75, { ry: -s * 0.25 });
  b.teil(quader(0.03, 0.4, 0.05), W.rot, 0, B + 2.86, 0.74);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) linie(b, quader(0.2, 0.014, 0.01), s * 0.16, B + 2.76 + i * 0.07, 0.775);
  aushang(b, 'BÜCHER', -1.3, B + 2.02, 0.74, { w: 0.6, h: 0.24, grund: W.senf });
  // Bücherregal links auf der Veranda, darauf schläft die Katze
  b.mit(-0.98, B + 0.1, 0.84, 0, () => {
    b.teil(kasten(0.86, 0.5, 0.24, 0.012), W.holzDunkel, 0, 0.25, 0);
    const farben = [W.rot, W.gruen, W.senf, W.weiss, W.blau, W.ziegel];
    for (let r = 0; r < 2; r++) for (let i = 0; i < 9; i++) b.teil(quader(0.06, 0.15 + ((i * 7 + r) % 3) * 0.015, 0.03), farben[(i + r * 2) % farben.length]!, -0.34 + i * 0.085, 0.14 + r * 0.22, 0.115);
    kleintier(b, 0.05, 0, 'katze', W.eisen, { y0: 0.5, ry: 0.2, zweit: W.weiss });
  });
  // Druckpresse rechts: das Schwungrad dreht sich
  b.mit(0.98, B + 0.1, 1.05, 0, () => {
    b.teil(kasten(0.6, 0.32, 0.36, 0.015), W.holzDunkel, 0, 0.16, 0);
    for (const s of [-1, 1]) b.teil(quader(0.05, 0.5, 0.05), W.eisen, s * 0.22, 0.57, -0.08);
    b.teil(quader(0.52, 0.06, 0.08), W.eisen, 0, 0.84, -0.08);
    b.teil(kasten(0.36, 0.05, 0.26, 0.01), W.eisen, 0, 0.5, -0.02);
    b.teil(zylinder(0.03, 0.03, 0.3, 6), W.eisen, 0, 0.66, -0.08);
    b.teil(kasten(0.34, 0.02, 0.24, 0.005), W.weiss, 0, 0.34, 0.02);
    drehend(
      b,
      0.36,
      0.5,
      0.12,
      (u) => {
        u.teil(torus(0.22, 0.03), W.eisen, 0, 0, 0);
        for (let i = 0; i < 3; i++) u.teil(quader(0.42, 0.03, 0.025), W.eisen, 0, 0, 0, { rz: (i * PI) / 3 });
        u.teil(zylinder(0.04, 0.04, 0.08, 6), W.eisen, 0.15, 0, 0.04, { rx: PI / 2 });
      },
      { tempo: 2.2 },
    );
  });
  // frisch gedruckte Bögen an der Leine
  linieSeil(b, 0.5, 1.4, B + 1.12, 1.52);
  wehend(
    b,
    0.95,
    B + 1.12,
    1.52,
    (u) => {
      for (let i = 0; i < 4; i++) {
        u.teil(quader(0.17, 0.24, 0.008), W.weiss, -0.33 + i * 0.22, -0.13, 0, { keinSchatten: true });
        for (let k = 0; k < 3; k++) linie(u, quader(0.12, 0.016, 0.012), -0.33 + i * 0.22, -0.08 - k * 0.055, 0);
      }
    },
    { staerke: 0.2, tempo: 2.0 },
  );
  // Zeitungsbündel und Papierrollen
  for (const [px, pz, n] of [[-0.3, 1.48, 3], [0.38, 1.46, 2]] as const) for (let i = 0; i < n; i++) {
    b.teil(kasten(0.26, 0.05, 0.2, 0.01), W.weiss, px, B + 0.125 + i * 0.052, pz, { ry: i * 0.25 });
  }
  for (const [px, pz] of [[-1.9, 0.2], [-1.95, -0.2], [-1.92, 0.0]] as const) b.teil(zylinder(0.14, 0.14, 0.36, 9), W.weiss, px, B + (pz === 0 ? 0.42 : 0.14), pz, { rx: PI / 2 });
  kiste(b, 1.85, B, 0.1, 1.1, 0.2);
  kiste(b, 1.88, B + 0.26, 0.08, 0.8, 0.6);
  haengelampe(b, 0, B + 1.24, 1.2);
  gestruepp(b, 2.0, 1.4, 0.9);
  return { rauch: [H.rauch], hoehe: 3.5 };
};

/** Post = Postkutschen-Station: Schalter, Postsäcke, Telegrafenmast, die Kutsche wartet, das Pferd trinkt */
const post: Bauer = (b) => {
  platz(b);
  const x = -0.8;
  const H = laden(b, { w: 2.5, d: 2.3, h: 1.8, x, zv: 0.6, farbe: W.gruen, ecke: W.weiss, fh: 0.75, form: 'bogen' });
  veranda(b, x, 0.6, 2.5, 0.92, { h: 1.15, frei: [[-0.45, 0.45]] });
  holztuer(b, x, H.zf, 0, { farbe: W.holzDunkel, y0: B + 0.1 });
  tafel(b, 'POST', x, B + 2.08, 0.7, 1.2, 0.36, W.weiss);
  // Posthorn im Bogen
  b.teil(torus(0.11, 0.028), W.messing, x - 0.03, B + 2.86, 0.72, METALL);
  b.teil(kegel(0.1, 0.22, 8), W.messing, x + 0.2, B + 2.78, 0.72, { rz: PI / 2, ...METALL });
  aushang(b, 'KUTSCHEN', x + 1.05, B + 1.98, 0.69, { w: 0.66, h: 0.22, grund: W.senf });
  // Schalter links mit Messinggitter, rechts die Brieffächer
  fenster(b, x - 0.82, B + 0.86, H.zf, 0, { w: 0.44, h: 0.5, rahmen: W.weiss, bank: true });
  for (let i = -1; i <= 1; i++) b.teil(quader(0.016, 0.5, 0.016), W.messing, x - 0.82 + i * 0.11, B + 0.86, H.zf + 0.06, METALL);
  b.mit(x + 0.82, B + 0.88, H.zf + 0.03, 0, () => {
    b.teil(kasten(0.62, 0.52, 0.07, 0.01), W.holzDunkel, 0, 0, 0);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) if ((r * 4 + i) % 3 !== 1) b.teil(quader(0.1, 0.09, 0.02), r % 2 ? W.tuch : W.weiss, -0.21 + i * 0.14, -0.16 + r * 0.16, 0.035, { rz: ((i + r) % 2 ? 1 : -1) * 0.12 });
  });
  // Postsäcke, Pakete, Briefkasten
  for (const [px, pz, s] of [[x - 0.95, 1.2, 1], [x - 0.72, 1.3, 0.85]] as const) {
    sack(b, px, B + 0.1, pz, s);
    b.teil(torus(0.1 * s, 0.02), W.rot, px, B + 0.1 + 0.2 * s, pz, { rx: PI / 2 });
  }
  kiste(b, x + 0.9, B + 0.1, 1.2, 0.9, 0.2);
  kiste(b, x + 0.93, B + 0.32, 1.2, 0.6, 0.7);
  // Postsack am Haken pendelt
  pendelnd(b, x - 0.2, B + 1.26, 1.42, (u) => {
    u.teil(quader(0.012, 0.16, 0.012), W.tuch, 0, -0.08, 0, { keinSchatten: true });
    u.teil(kugel(0.11, 7, 5), W.tuch, 0, -0.27, 0, { sy: 1.3, keinSchatten: true });
  }, { winkel: 0.18, tempo: 1.4 });
  haengelampe(b, x + 0.3, B + 1.26, 1.2);
  // Telegrafenmast mit Draht zum Haus, Taube auf dem Querholz
  b.mit(2.15, B, -0.35, 0, () => {
    b.teil(zylinder(0.045, 0.06, 3.1, 6), W.holzDunkel, 0, 1.55, 0);
    for (const yy of [2.6, 2.9]) {
      b.teil(quader(0.6, 0.05, 0.05), W.holzDunkel, 0, yy, 0);
      for (const s of [-1, 1]) b.teil(zylinder(0.022, 0.028, 0.07, 6), W.wasser, s * 0.24, yy + 0.06, 0, { glanz: true });
    }
    b.teil(quader(1.75, 0.012, 0.012), W.eisen, -0.84, 2.82, 0.18, { rz: 0.25, ry: -0.2 });
    kleintier(b, 0.1, 0, 'taube', W.weiss, { y0: 2.93, ry: -0.6, zweit: W.blech });
  });
  // Postkutsche wartet (Deichsel nach vorn)
  b.mit(1.38, B, 0.75, -PI / 2, () => kutsche(b, W.rot, { raeder: true, gepaeck: true }), 0.95);
  // Pferd an der Tränke hinter der Kutsche
  trog(b, 1.3, -1.9, 0, 0.7);
  ross(b, 1.3, -1.25, PI / 2, '#c8b08a', { trinkt: true, sattel: false });
  b.teil(kugel(0.2, 7, 5), W.senf, 2.0, B + 0.1, -1.6, { sy: 0.6 });
  gestruepp(b, -2.15, 1.7, 0.8);
  return { rauch: [H.rauch], hoehe: 3.6 };
};

/** Marktplatz: Ziehbrunnen, Schwengelpumpe, Planwagen-Stand, Markisen-Stände, Wimpel und Hühner */
const marktplatz: Bauer = (b) => {
  platz(b, W.sand);
  b.teil(zylinder(1.05, 1.05, 0.02, 20), W.sandDunkel, 0, B + 0.005, 0.05);
  for (let i = 0; i < 12; i++) linie(b, quader(0.5, 0.012, 0.02), Math.sin((i * PI) / 6) * 0.78, B + 0.017, 0.05 + Math.cos((i * PI) / 6) * 0.78, { ry: (i * PI) / 6 + PI / 2 });
  // Ziehbrunnen mit Schindeldach, der Eimer schaukelt am Seil
  b.mit(0, B, 0.05, 0, () => {
    b.teil(zylinder(0.44, 0.48, 0.42, 12), W.fels, 0, 0.21, 0, { flach: true });
    b.teil(zylinder(0.47, 0.47, 0.06, 12), W.felsHell, 0, 0.43, 0, { flach: true });
    b.teil(zylinder(0.36, 0.36, 0.02, 12), W.wasser, 0, 0.36, 0, { glanz: true });
    for (const s of [-1, 1]) b.teil(quader(0.07, 1.2, 0.07), W.holzDunkel, s * 0.43, 0.82, 0);
    b.teil(zylinder(0.05, 0.05, 0.8, 7), W.holz, 0, 1.12, 0, { rz: PI / 2 });
    b.teil(quader(0.03, 0.2, 0.03), W.eisen, 0.52, 1.04, 0);
    b.teil(quader(0.12, 0.03, 0.03), W.eisen, 0.57, 0.95, 0);
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) b.teil(kasten(1.2, 0.045, 0.3, 0.01), i ? dunkler(W.schindel, 0.07) : W.schindel, 0, 1.52 - i * 0.13, s * (0.13 + i * 0.25), { rx: s * 0.5, name: i ? 'dach2' : 'dach' });
    pendelnd(b, 0.08, 1.1, 0, (u) => {
      u.teil(quader(0.012, 0.42, 0.012), W.tuch, 0, -0.21, 0, { keinSchatten: true });
      u.teil(zylinder(0.075, 0.06, 0.13, 8), W.holz, 0, -0.48, 0);
    }, { winkel: 0.12, tempo: 1.5 });
  });
  // Schwengelpumpe mit Trog: der Schwengel geht, das Wasser läuft
  b.mit(1.35, B, 0.62, -0.4, () => {
    b.teil(kasten(0.5, 0.06, 0.5, 0.01), W.holzGrau, 0, 0.03, 0);
    b.teil(zylinder(0.055, 0.07, 0.75, 8), W.gruen, 0, 0.43, 0);
    b.teil(zylinder(0.075, 0.055, 0.1, 8), W.gruen, 0, 0.84, 0);
    b.teil(quader(0.2, 0.05, 0.05), W.gruen, 0.12, 0.6, 0);
    pendelnd(b, 0, 0.86, 0, (u) => u.teil(quader(0.5, 0.035, 0.035), W.eisen, -0.2, 0.02, 0, { rz: -0.35 }), { winkel: 0.3, tempo: 2.4 });
    pulsierend(b, 0.21, 0.58, 0, (u) => u.teil(zylinder(0.016, 0.022, 0.34, 5), W.wasser, 0, -0.17, 0, { transparent: 0.75, keinSchatten: true }), { von: 0.5, bis: 1, tempo: 4.8, nurY: true });
    b.teil(kasten(0.3, 0.18, 0.5, 0.02), W.holzDunkel, 0.3, 0.12, 0);
    b.teil(quader(0.24, 0.02, 0.44), W.wasser, 0.3, 0.2, 0, { glanz: true });
  });
  // Planwagen als Stand: Kürbisse und Melonen
  b.mit(-1.2, B, -1.2, 0.12, () => {
    b.teil(kasten(1.25, 0.22, 0.62, 0.015), W.holz, 0, 0.42, 0);
    for (const yy of [0.36, 0.47]) linie(b, quader(1.26, 0.014, 0.63), 0, yy, 0);
    for (const sx of [-0.4, 0.42]) for (const s of [-1, 1]) wagenrad(b, sx, sx < 0 ? 0.24 : 0.2, s * 0.35, sx < 0 ? 0.24 : 0.2);
    for (let i = 0; i < 4; i++) b.teil(torus(0.345, 0.022), W.holzHell, -0.5 + i * 0.26, 0.66, 0, { ry: PI / 2 });
    b.teil(zylinder(0.33, 0.33, 0.84, 10), W.tuch, -0.11, 0.66, 0, { rz: PI / 2, name: 'dach' });
    b.teil(kasten(0.4, 0.04, 0.6, 0.01), W.holzHell, 0.72, 0.36, 0, { rz: -0.08 });
    for (const [px, pz, f, r] of [[0.62, -0.15, W.fels, 0.1], [0.78, 0.05, W.fels, 0.085], [0.64, 0.17, W.kaktus, 0.09], [0.82, -0.18, W.kaktus, 0.07]] as const) b.teil(kugel(r, 7, 5), f, px, 0.42 + r * 0.8, pz, { sy: 0.85, flach: true });
    b.teil(quader(0.6, 0.03, 0.03), W.holzDunkel, 0.9, 0.3, 0, { rz: -0.4 });
  });
  // Stand mit rot gestreifter Markise: Äpfel, Brot, Krüge
  b.mit(1.2, B, -1.25, -0.1, () => {
    for (const [sx, sz, h] of [[-0.55, -0.32, 1.35], [0.55, -0.32, 1.35], [-0.55, 0.32, 1.1], [0.55, 0.32, 1.1]] as const) b.teil(quader(0.05, h, 0.05), W.holzDunkel, sx, h / 2, sz);
    b.teil(kasten(1.2, 0.06, 0.66, 0.012), W.holz, 0, 0.5, 0);
    b.teil(kasten(1.1, 0.3, 0.04, 0.01), W.holz, 0, 0.3, 0.3);
    markise(b, 0, 1.38, -0.38, 1.3, 0.85, W.rot, W.tuch, 0.33);
    for (let i = 0; i < 8; i++) b.teil(kugel(0.055, 6, 4), i % 3 ? W.rot : W.senf, -0.45 + (i % 4) * 0.11, 0.57 + Math.floor(i / 4) * 0.02, -0.1 + Math.floor(i / 4) * 0.11);
    for (let i = 0; i < 3; i++) b.teil(kasten(0.2, 0.08, 0.1, 0.035), W.holzHell, 0.12 + (i % 2) * 0.04, 0.57 + i * 0.001, -0.15 + i * 0.13, { ry: 0.3 });
    for (const [px, pz] of [[0.42, -0.1], [0.48, 0.1]] as const) {
      b.teil(zylinder(0.045, 0.06, 0.16, 7), W.ziegel, px, 0.61, pz);
      b.teil(zylinder(0.03, 0.045, 0.05, 7), W.ziegel, px, 0.71, pz);
    }
  });
  // Decken-und-Töpfe-Stand links
  b.mit(-1.55, B, 0.5, PI / 2, () => {
    for (const [sx, sz, h] of [[-0.45, -0.3, 1.25], [0.45, -0.3, 1.25], [-0.45, 0.3, 1.05], [0.45, 0.3, 1.05]] as const) b.teil(quader(0.05, h, 0.05), W.holzDunkel, sx, h / 2, sz);
    b.teil(kasten(1.0, 0.06, 0.6, 0.012), W.holz, 0, 0.46, 0);
    markise(b, 0, 1.28, -0.36, 1.1, 0.8, W.blau, W.tuch, 0.28);
    for (const [px, f] of [[-0.32, W.rot], [-0.16, W.senf], [0, W.blau]] as const) b.teil(zylinder(0.06, 0.06, 0.36, 7), f, px, 0.55, 0, { rx: PI / 2 });
    for (const [px, pz, s] of [[0.26, -0.1, 1], [0.36, 0.12, 0.75]] as const) {
      b.teil(kugel(0.09 * s, 7, 5), W.ziegel, px, 0.49 + 0.08 * s, pz);
      b.teil(zylinder(0.05 * s, 0.04 * s, 0.06 * s, 7), W.ziegel, px, 0.49 + 0.17 * s, pz);
    }
  });
  // Kaffeekessel über dem Feuer
  b.mit(2.0, B, -0.3, 0, () => {
    feuer(b, 0, 0, 0, 0.9);
    for (let i = 0; i < 3; i++) b.teil(quader(0.025, 0.75, 0.025), W.eisen, Math.sin(i * 2.09) * 0.17, 0.35, Math.cos(i * 2.09) * 0.17, { rz: -Math.sin(i * 2.09) * 0.42, rx: Math.cos(i * 2.09) * 0.42 });
    b.teil(zylinder(0.07, 0.09, 0.14, 8), W.eisen, 0, 0.38, 0);
    b.teil(kegel(0.03, 0.1, 5), W.eisen, 0.1, 0.42, 0, { rz: -1.1 });
  });
  // Wimpelkette zwischen zwei Masten mit Lampen
  for (const s of [-1, 1]) {
    b.teil(quader(0.07, 2.0, 0.07), W.holzDunkel, s * 2.02, B + 1.0, -2.02);
    haengelampe(b, s * 1.88, B + 1.72, -1.9);
    b.teil(quader(0.2, 0.04, 0.04), W.holzDunkel, s * 1.95, B + 1.74, -1.96, { ry: s * 0.78 });
  }
  wimpel(b, 0, B + 1.96, -2.0, 3.9);
  fass(b, 0.42, B, -1.95);
  fass(b, 0.12, B, -2.0, 0.85);
  sack(b, -0.3, B, -1.95, 0.9);
  sack(b, -2.0, B, -0.35, 1.0);
  kiste(b, 2.0, B, -1.95, 1.0, 0.5);
  kleintier(b, -0.55, -0.72, 'huhn', W.weiss, { y0: B, ry: 0.6, zweit: W.tuch });
  kleintier(b, -1.75, 1.45, 'huhn', W.holz, { y0: B, ry: -1.9, zweit: W.holzDunkel });
  saguaro(b, 2.08, 1.4, 0.95, B, 0.6);
  steine(b, -2.1, 1.75);
  return { rauch: [V(2.0, B + 0.7, -0.3)], hoehe: 2.5, anker: { tafel: { pos: [1.05, B, 2.2], ry: -0.12 } } };
};

/** Corpshaus = Saloon: Schwingtüren, Balkon, Klavier mit tanzenden Noten, Kartentisch, Whiskeyfässer */
const corpshaus: Bauer = (b) => {
  platz(b);
  const H = laden(b, { w: 3.3, d: 2.4, h: 2.5, zv: 0.5, farbe: W.holz, front: W.rot, ecke: W.weiss, gesims: W.senf, fh: 0.75, form: 'stufe', rohr: 'kamin' });
  kamin(b, -0.9, B + 2.6, H.zm - 0.5, 0.7);
  veranda(b, 0, 0.5, 3.3, 0.98, { balkon: true, h: 1.2, frei: [[-0.55, 0.55]] });
  schwingtuer(b, 0, H.zf, { y0: B + 0.1 });
  tafel(b, 'SALOON', 0, B + 2.84, 0.6, 2.0, 0.42, W.schwarz, W.senf);
  b.mit(0, B + 3.42, 0.62, 0, () => schaedel(b, 0, 0, 0, 0, 1.7));
  for (const s of [-1, 1]) {
    fenster(b, s * 1.1, B + 0.9, H.zf, 0, { w: 0.62, h: 0.56, rahmen: W.weiss, kreuz: true, bank: true });
    hausfenster(b, s * 1.1, B + 1.98, H.zf, 0, { w: 0.36, h: 0.52, laden: W.senf, bogen: true });
    haengelampe(b, s * 0.82, B + 1.29, 1.2);
    // Blumenkästen am Balkon
    b.teil(kasten(0.6, 0.09, 0.12, 0.01), W.holzDunkel, s * 0.9, B + 1.47, 1.5);
    for (let i = 0; i < 4; i++) b.teil(kugel(0.045, 6, 4), i % 2 ? W.rot : W.senf, s * 0.9 - 0.2 + i * 0.13, B + 1.55, 1.5);
  }
  holztuer(b, 0, H.zf, 0, { w: 0.44, h: 0.84, farbe: W.senf, glas: true, y0: B + 1.38 });
  aushang(b, 'BIER', -1.45, B + 2.62, 0.6, { w: 0.5, h: 0.24, grund: W.senf });
  schaukelstuhl(b, 1.05, B + 1.38, 0.95, -0.3, W.holzDunkel);
  // Klavier rechts, die Noten tanzen
  b.mit(1.1, B + 0.1, 0.68, 0, () => {
    b.teil(kasten(0.66, 0.5, 0.22, 0.015), W.holzDunkel, 0, 0.25, 0);
    b.teil(kasten(0.66, 0.04, 0.14, 0.01), W.holzDunkel, 0, 0.3, 0.16);
    b.teil(quader(0.6, 0.012, 0.1), W.weiss, 0, 0.325, 0.17);
    for (let i = 0; i < 9; i++) linie(b, quader(0.012, 0.014, 0.1), -0.26 + i * 0.065, 0.327, 0.17);
    b.teil(zylinder(0.09, 0.09, 0.04, 8), W.rot, 0, 0.22, 0.42);
    b.teil(zylinder(0.02, 0.03, 0.2, 5), W.holzDunkel, 0, 0.1, 0.42);
    b.lebendig(0.1, 0.62, 0.1, (u) => {
      for (const [px, py] of [[0, 0], [0.17, 0.16]] as const) {
        u.teil(kugel(0.035, 6, 4), W.schwarz, px, py, 0, { sy: 0.75, keinSchatten: true });
        u.teil(quader(0.012, 0.13, 0.012), W.schwarz, px + 0.03, py + 0.065, 0, { keinSchatten: true });
        u.teil(quader(0.06, 0.025, 0.012), W.schwarz, px + 0.055, py + 0.12, 0, { rz: -0.4, keinSchatten: true });
      }
    }, (obj, t) => {
      const k = (t * 0.5) % 1;
      obj.position.y = k * 0.4;
      obj.position.x = Math.sin(t * 3) * 0.05;
      obj.scale.setScalar(0.4 + Math.sin(k * PI) * 0.8);
    });
  });
  // Kartentisch links mit Hockern, Flasche und Bechern
  b.mit(-1.1, B + 0.1, 1.0, 0, () => {
    b.teil(zylinder(0.27, 0.27, 0.04, 10), W.holz, 0, 0.36, 0);
    b.teil(zylinder(0.04, 0.06, 0.36, 6), W.holzDunkel, 0, 0.18, 0);
    for (const [px, pz] of [[-0.36, 0.05], [0.33, -0.15]] as const) {
      b.teil(zylinder(0.09, 0.09, 0.03, 8), W.holzDunkel, px, 0.22, pz);
      b.teil(zylinder(0.02, 0.03, 0.22, 5), W.holzDunkel, px, 0.11, pz);
    }
    b.teil(zylinder(0.03, 0.035, 0.14, 6), W.gruen, 0.1, 0.45, -0.08, { glanz: true });
    b.teil(zylinder(0.012, 0.014, 0.07, 5), W.gruen, 0.1, 0.55, -0.08, { glanz: true });
    for (const [px, pz, rz] of [[-0.08, 0.08, 0.3], [-0.14, 0.02, -0.2], [0.02, 0.12, 0.9]] as const) b.teil(quader(0.06, 0.006, 0.085), W.weiss, px, 0.385, pz, { ry: rz });
    b.teil(zylinder(0.03, 0.025, 0.06, 6), W.messing, -0.12, 0.41, -0.12, METALL);
  });
  // Whiskeyfässer und Spucknapf
  fass(b, 1.98, B, 0.95);
  fass(b, 2.0, B, 0.55, 0.95);
  fassLiegend(b, 1.99, B + 0.33, 0.75, PI / 2, 0.85);
  fass(b, -2.02, B, 0.9, 0.9);
  b.teil(zylinder(0.07, 0.05, 0.08, 8), W.messing, 0.52, B + 0.14, 1.3, METALL);
  anbinder(b, -1.25, 1.72, 0, 1.0);
  trog(b, 1.3, 1.7, 0, 0.75);
  return { rauch: [H.rauch, V(-0.9, B + 3.42, H.zm - 0.5)], hoehe: 4.3 };
};

/** Bank: Backstein mit Säulenvorbau, Gitterfenster, daneben der Tresorraum mit runder Stahltür (das Rad dreht sich), Goldbarren und Geldsäcke */
const bank: Bauer = (b) => {
  platz(b);
  const x = -0.4;
  const H = laden(b, { w: 2.5, d: 2.4, h: 2.2, x, zv: 0.6, farbe: W.ziegel, ecke: W.weiss, fh: 0.65, form: 'bogen', rohr: 'kamin' });
  // Säulenvorbau
  b.teil(kasten(2.6, 0.12, 0.8, 0.012), W.weiss, x, B + 0.06, 1.0);
  b.teil(kasten(1.2, 0.06, 0.22, 0.01), W.weiss, x, B + 0.03, 1.5);
  for (const sx of [-1.12, -0.42, 0.42, 1.12]) {
    b.teil(kasten(0.2, 0.08, 0.2, 0.01), W.weiss, x + sx, B + 0.16, 1.28);
    b.teil(zylinder(0.065, 0.08, 1.2, 10), W.weiss, x + sx, B + 0.8, 1.28);
    b.teil(kasten(0.2, 0.07, 0.2, 0.01), W.weiss, x + sx, B + 1.43, 1.28);
  }
  b.teil(kasten(2.66, 0.16, 0.34, 0.015), W.weiss, x, B + 1.54, 1.26);
  for (let i = 0; i < 3; i++) b.teil(kasten(2.74, 0.045, 0.3, 0.01), i % 2 ? dunkler(W.schindel, 0.07) : W.schindel, x, B + 1.84 - i * 0.07, 0.72 + i * 0.26, { rx: 0.27, name: i % 2 ? 'dach2' : 'dach' });
  tafel(b, 'BANK', x, B + 2.34, 0.7, 1.3, 0.38, W.gruen, W.licht);
  b.teil(zylinder(0.15, 0.15, 0.04, 14), W.messing, x, B + 3.08, 0.71, { rx: PI / 2, ...METALL });
  b.teil(torus(0.1, 0.014), W.schindel, x, B + 3.08, 0.735);
  // schwere Doppeltür mit Messingnieten, Gitterfenster
  b.teil(kasten(0.84, 1.14, 0.06, 0.012), W.weiss, x, B + 0.69, H.zf + 0.01);
  for (const s of [-1, 1]) {
    b.teil(kasten(0.35, 1.02, 0.05, 0.01), W.holzDunkel, x + s * 0.18, B + 0.63, H.zf + 0.035);
    for (const yy of [0.3, 0.63, 0.96]) b.teil(kugel(0.022, 6, 4), W.messing, x + s * 0.18, B + yy, H.zf + 0.065, METALL);
    b.teil(torus(0.04, 0.01), W.messing, x + s * 0.06, B + 0.66, H.zf + 0.07, METALL);
    b.mit(x + s * 0.86, B + 0.95, H.zf, 0, () => {
      fenster(b, 0, 0, 0, 0, { w: 0.36, h: 0.72, rahmen: W.weiss, bogen: true, bank: true });
      for (let i = -1; i <= 1; i++) b.teil(quader(0.02, 0.86, 0.02), W.eisen, i * 0.1, 0.06, 0.065);
      for (const yy of [-0.2, 0.15]) b.teil(quader(0.36, 0.02, 0.02), W.eisen, 0, yy, 0.065);
    });
    haengelampe(b, x + s * 0.78, B + 1.44, 1.28);
  }
  // Tresorraum rechts
  const tx = 1.62;
  bretterhaus(b, 1.3, 1.45, 1.5, W.ziegel, { x: tx, z: -0.4 });
  b.teil(kasten(1.42, 0.12, 1.62, 0.015), W.weiss, tx, B + 1.5, -0.4);
  b.teil(kasten(1.2, 0.06, 1.4, 0.01), W.schindel, tx, B + 1.56, -0.4, { name: 'dach' });
  b.teil(zylinder(0.5, 0.5, 0.06, 18), W.weiss, tx, B + 0.72, 0.36, { rx: PI / 2 });
  b.teil(zylinder(0.44, 0.44, 0.1, 18), W.eisen, tx, B + 0.72, 0.4, { rx: PI / 2 });
  for (let i = 0; i < 10; i++) b.teil(kugel(0.03, 6, 4), W.messing, tx + Math.sin((i * PI) / 5) * 0.37, B + 0.72 + Math.cos((i * PI) / 5) * 0.37, 0.45, METALL);
  for (const yy of [0.5, 0.94]) b.teil(kasten(0.16, 0.1, 0.07, 0.01), W.eisen, tx - 0.47, B + yy, 0.42);
  b.lebendig(tx, B + 0.72, 0.47, (u) => {
    u.teil(torus(0.17, 0.02), W.messing, 0, 0, 0, METALL);
    for (let i = 0; i < 3; i++) u.teil(quader(0.34, 0.025, 0.02), W.messing, 0, 0, 0, { rz: (i * PI) / 3, ...METALL });
    u.teil(zylinder(0.045, 0.045, 0.05, 8), W.messing, 0, 0, 0, { rx: PI / 2, ...METALL });
  }, (obj, t) => (obj.rotation.z = Math.sin(t * 0.7) * 2.2 + Math.sin(t * 0.23) * 0.8));
  // Goldbarren auf der Sackkarre, Geldsäcke, Geldkassette
  b.mit(tx - 0.05, B, 1.1, 0.25, () => {
    b.teil(kasten(0.5, 0.2, 0.36, 0.015), W.holz, 0, 0.1, 0);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 3 - r; i++) b.teil(kasten(0.14, 0.07, 0.28, 0.015), W.messing, -0.15 + i * 0.15 + r * 0.075, 0.235 + r * 0.072, 0, METALL);
  });
  for (const [px, pz, s] of [[tx + 0.45, 1.3, 1], [tx + 0.5, 0.92, 0.8], [tx - 0.6, 1.5, 0.75]] as const) {
    sack(b, px, B, pz, s, W.tuch);
    b.teil(zylinder(0.05 * s, 0.05 * s, 0.012, 8), W.messing, px, B + 0.16 * s, pz + 0.14 * s, { rx: PI / 2, ...METALL });
  }
  b.teil(kasten(0.34, 0.22, 0.24, 0.02), W.eisen, x - 1.0, B + 0.23, 0.82);
  b.teil(quader(0.06, 0.07, 0.02), W.messing, x - 1.0, B + 0.25, 0.945, METALL);
  waage(b, x + 0.95, B + 0.12, 0.84, 0.9);
  kleintier(b, -1.95, 1.45, 'hund', W.holz, { y0: B, ry: -0.4, zweit: W.holzDunkel });
  feigenkaktus(b, -2.1, 0.5, 1.0, B, 0.4);
  return { rauch: [H.rauch], hoehe: 3.9 };
};

/** Börse = Viehhandel und Goldankauf: Kontor mit Goldwaage, Koppel mit Langhorn-Rindern, Ranchtor, Windrad, Brandeisen im Feuer */
const boerse: Bauer = (b) => {
  platz(b);
  const x = -1.25;
  const H = laden(b, { w: 1.9, d: 2.0, h: 1.7, x, zv: 0.45, farbe: W.holzHell, front: W.holzHell, ecke: W.rot, gesims: W.rot, fh: 0.7 });
  veranda(b, x, 0.45, 1.9, 0.85, { h: 1.1, frei: [[-0.2, 0.75]], n: 3, stufeX: 0.3, pfosten: W.holzDunkel });
  holztuer(b, x + 0.35, H.zf, 0, { farbe: W.rot, y0: B + 0.1, w: 0.46, h: 0.9 });
  hausfenster(b, x - 0.45, B + 0.85, H.zf, 0, { w: 0.4, h: 0.5 });
  tafel(b, 'GOLDANKAUF', x, B + 2.0, 0.55, 1.6, 0.26, W.schwarz, W.senf);
  // Tisch mit Goldwaage und Nuggets
  b.mit(x - 0.45, B + 0.1, 0.95, 0, () => {
    b.teil(kasten(0.6, 0.04, 0.34, 0.01), W.holz, 0, 0.34, 0);
    for (const s of [-1, 1]) b.teil(quader(0.04, 0.34, 0.3), W.holz, s * 0.25, 0.17, 0);
    waage(b, -0.05, 0.36, 0, 0.75);
    for (const [px, pz] of [[0.2, 0.05], [0.24, -0.06], [0.16, -0.04]] as const) b.teil(ikosaeder(0.03, 0), W.messing, px, 0.385, pz, METALL);
  });
  // Kurstafel
  b.mit(-0.12, B, 1.38, -0.25, () => {
    for (const s of [-1, 1]) b.teil(quader(0.04, 0.95, 0.04), W.holzDunkel, s * 0.36, 0.47, -0.02);
    schild(b, 'GOLD  ▲ 21', 0, 0.78, 0, 0, 0.66, 0.2, { grund: '#33493f', schrift: W.weiss, rahmen: W.holzDunkel });
    schild(b, 'RIND  ▲ 14', 0, 0.52, 0, 0, 0.66, 0.2, { grund: '#33493f', schrift: W.weiss, rahmen: W.holzDunkel });
  });
  // Koppel mit zwei Langhorn-Rindern
  const kx = 1.12;
  const kz = -0.75;
  koppel(b, kx, kz - 1.3, 0, 2.3);
  koppel(b, kx - 1.15, kz, PI / 2, 2.6);
  koppel(b, kx + 1.15, kz, PI / 2, 2.6);
  koppel(b, kx - 0.78, kz + 1.3, 0, 0.74);
  koppel(b, kx + 0.78, kz + 1.3, 0, 0.74);
  b.teil(kasten(2.2, 0.012, 2.5, 0.004), W.sandDunkel, kx, B + 0.006, kz);
  rind(b, kx - 0.35, kz - 0.55, 0.5, W.ziegel);
  rind(b, kx + 0.4, kz + 0.35, -2.3, '#5c4434', 0.85);
  b.teil(kasten(0.5, 0.3, 0.34, 0.03), W.senf, kx + 0.75, B + 0.15, kz - 1.0, { ry: 0.3 });
  for (const yy of [0.08, 0.22]) linie(b, quader(0.52, 0.02, 0.36), kx + 0.75, B + yy, kz - 1.0, { ry: 0.3 });
  trog(b, kx - 0.75, kz + 0.75, PI / 2, 0.6);
  // Ranchtor mit Schädel, das Schild schaukelt
  for (const s of [-1, 1]) b.teil(zylinder(0.06, 0.075, 2.0, 6), W.holzDunkel, kx + s * 0.5, B + 1.0, kz + 1.3);
  b.teil(zylinder(0.05, 0.05, 1.3, 6), W.holzDunkel, kx, B + 1.92, kz + 1.3, { rz: PI / 2 });
  schaedel(b, kx, B + 1.98, kz + 1.36, 0, 1.3);
  pendelnd(b, kx, B + 1.88, kz + 1.3, (u) => {
    for (const s of [-1, 1]) u.teil(quader(0.012, 0.1, 0.012), W.eisen, s * 0.3, -0.05, 0, { keinSchatten: true });
    schild(u, 'VIEHHANDEL', 0, -0.2, 0.012, 0, 0.8, 0.2, { grund: W.weiss, schrift: SCHRIFT, rahmen: W.holzDunkel });
  }, { achse: 'x', winkel: 0.12, tempo: 1.4 });
  windrad(b, kx + 0.85, B, kz - 0.98, 2.3, -0.3, 0.4);
  // Brandeisen im Feuer
  b.mit(0.2, B, 0.85, 0, () => {
    feuer(b, 0, 0, 0, 0.8);
    b.teil(quader(0.5, 0.02, 0.02), W.eisen, 0.2, 0.1, 0.05, { rz: 0.25 });
    b.teil(torus(0.04, 0.01), W.eisen, -0.03, 0.045, 0.05, { rx: PI / 2 });
  });
  gestruepp(b, -2.1, 1.7, 0.8);
  return { rauch: [H.rauch, V(0.2, B + 0.5, 0.85)], hoehe: 3.3 };
};

/** Einkaufsladen = Gemischtwaren: gestreifte Markise, Fässer, Säcke, Stoffballen, Töpfe und Pfannen am Balken */
const einkaufsladen: Bauer = (b) => {
  platz(b);
  const H = laden(b, { w: 3.2, d: 2.4, h: 1.9, zv: 0.6, farbe: W.senf, ecke: W.gruen, gesims: W.gruen, fh: 0.8 });
  veranda(b, 0, 0.6, 3.2, 1.0, { h: 1.15, frei: [[-0.5, 0.5]], dach: false, pfosten: W.gruen });
  markise(b, 0, B + 1.5, 0.66, 3.3, 1.2, W.gruen, W.tuch, 0.25);
  holztuer(b, 0, H.zf, 0, { glas: true, farbe: W.gruen, y0: B + 0.1, w: 0.56 });
  for (const s of [-1, 1]) fenster(b, s * 1.02, B + 0.86, H.zf, 0, { w: 0.8, h: 0.58, rahmen: W.weiss, kreuz: true, bank: true });
  tafel(b, 'GEMISCHTWAREN', 0, B + 2.26, 0.7, 2.6, 0.32, W.gruen, W.tuch);
  aushang(b, 'TABAK', 1.42, B + 2.1, 0.69, { w: 0.5, h: 0.22, grund: W.weiss });
  // Töpfe und Pfannen am Balken klappern
  pendelnd(b, -0.95, B + 1.24, 1.45, (u) => {
    for (const [px, r, l] of [[-0.3, 0.09, 0.14], [0, 0.12, 0.1], [0.3, 0.08, 0.18]] as const) {
      u.teil(quader(0.012, l, 0.012), W.eisen, px, -l / 2, 0, { keinSchatten: true });
      u.teil(zylinder(r, r * 0.8, 0.06, 8), px === 0 ? W.messing : W.eisen, px, -l - 0.03, 0, { ...(px === 0 ? METALL : {}), keinSchatten: true });
    }
  }, { achse: 'x', winkel: 0.14, tempo: 1.9 });
  // links: Apfelfass, Besenfass, Mehlsäcke
  b.mit(-1.2, B + 0.1, 0, 0, () => {
    fass(b, -0.15, 0, 1.2, 0.95);
    for (let i = 0; i < 6; i++) b.teil(kugel(0.045, 6, 4), i % 2 ? W.rot : W.kaktus, -0.15 + Math.sin(i) * 0.08, 0.35, 1.2 + Math.cos(i) * 0.08);
    fass(b, 0.25, 0, 0.82, 0.85);
    for (const [dx, rz] of [[-0.05, 0.12], [0.05, -0.1]] as const) {
      b.teil(zylinder(0.012, 0.012, 0.75, 5), W.holzHell, 0.25 + dx, 0.6, 0.82, { rz });
      b.teil(kegel(0.07, 0.2, 6), W.senf, 0.25 + dx - rz * 0.4, 1.02, 0.82, { rz: PI + rz });
    }
    sack(b, -0.25, 0, 0.82, 1.0);
    sack(b, -0.02, 0, 0.86, 0.85);
  });
  // rechts: Tisch mit Stoffballen und Krügen, Kürbiskiste, Schaukelstuhl mit Katze
  b.mit(1.05, B + 0.1, 0.9, 0, () => {
    b.teil(kasten(0.8, 0.04, 0.34, 0.01), W.holz, 0, 0.36, 0);
    for (const s of [-1, 1]) b.teil(quader(0.04, 0.36, 0.3), W.holz, s * 0.34, 0.18, 0);
    for (const [px, f] of [[-0.28, W.rot], [-0.14, W.blau], [0, W.weiss]] as const) b.teil(zylinder(0.055, 0.055, 0.3, 7), f, px, 0.44, 0, { rx: PI / 2 });
    b.teil(zylinder(0.05, 0.065, 0.16, 7), W.ziegel, 0.2, 0.46, 0);
    b.teil(zylinder(0.035, 0.03, 0.1, 6), W.messing, 0.32, 0.43, 0.05, METALL);
  });
  kiste(b, 0.55, B + 0.1, 1.38, 1.0, 0.1);
  for (const [px, pz] of [[0.5, 1.34], [0.62, 1.42]] as const) b.teil(kugel(0.08, 7, 5), W.fels, px, B + 0.4, pz, { sy: 0.8, flach: true });
  schaukelstuhl(b, 1.3, B + 0.1, 1.32, -0.5);
  kleintier(b, 0.95, 1.5, 'katze', W.fels, { y0: B + 0.1, ry: 2.2, zweit: W.weiss });
  // an der Seite: Wagenrad, Kisten, Leiter
  b.mit(1.66, B + 0.3, 0.2, PI / 2, () => wagenrad(b, 0, 0, 0, 0.3));
  kiste(b, 1.95, B, 1.25, 1.1, 0.2);
  kiste(b, 1.98, B + 0.26, 1.22, 0.8, 0.55);
  kiste(b, -1.95, B, 0.95, 1.0, 0.4, W.holz);
  for (const s of [-1, 1]) b.teil(quader(0.035, 1.9, 0.035), W.holzHell, -1.66, B + 0.9, -0.3 + s * 0.16, { rz: 0.16 });
  for (let i = 0; i < 6; i++) b.teil(quader(0.03, 0.03, 0.32), W.holzHell, -1.52 - i * 0.047, B + 0.2 + i * 0.29, -0.3);
  haengelampe(b, 0.95, B + 1.24, 1.45);
  feigenkaktus(b, -2.12, 1.6, 0.8);
  return { rauch: [H.rauch], hoehe: 3.2 };
};

/** Kirchturm: weiße Holzkirche, Glockenturm mit Uhr und Schindelhelm, Boot-Hill-Friedhof, Krähen kreisen */
const TURM = { tz: 0.15, uhrY: B + 3.6, uhrHalb: 0.7, tuerZ: 0.82, lampeY: B + 1.62 };
const kirchturm: Bauer = (b) => {
  platz(b);
  const tz = TURM.tz;
  // Kirchenschiff
  bretterhaus(b, 2.2, 1.7, 1.9, W.weiss, { z: -1.25 });
  dachLaengs(b, 0, -1.25, 2.2, 1.9, 1.15, B + 1.7, W.schindel, W.weiss, 0.16);
  for (const s of [-1, 1]) for (const fz of [-1.7, -0.95]) fenster(b, s * 1.103, B + 0.95, fz, (s * PI) / 2, { w: 0.28, h: 0.7, rahmen: W.holzGrau, bogen: true, bank: true });
  const rauch = ofenrohr(b, 0.6, B + 2.25, -1.8, 0.75);
  // Turm
  bretterhaus(b, 1.3, 4.3, 1.3, W.weiss, { z: tz });
  for (const yy of [2.75, 4.3]) b.teil(kasten(1.46, 0.09, 1.46, 0.015), W.holzGrau, 0, B + yy, tz);
  b.teil(zylinder(0.93, 1.12, 0.2, 4), W.schindel, 0, B + 2.62, tz, { ry: PI / 4, name: 'dach2' });
  const zeiger = turmUhr(b, { tz, y: TURM.uhrY, halb: 0.65, radius: 0.43, grund: '#f6eeda', schrift: SCHRIFT, rahmen: W.messing });
  // Glockenstube: die Glocke schwingt
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(quader(0.14, 0.86, 0.14), W.weiss, sx * 0.56, B + 4.77, tz + sz * 0.56);
  for (let k = 0; k < 4; k++) b.mit(0, B + 4.34, tz, (k * PI) / 2, () => {
    for (const yy of [0.12, 0.3]) b.teil(quader(1.0, 0.035, 0.035), W.weiss, 0, yy, 0.6);
    for (let i = -3; i <= 3; i++) b.teil(quader(0.025, 0.24, 0.025), W.weiss, i * 0.14, 0.2, 0.6);
    b.teil(quader(1.0, 0.1, 0.06), W.weiss, 0, 0.8, 0.6);
  });
  b.teil(quader(1.2, 0.06, 0.06), W.holzDunkel, 0, B + 5.08, tz);
  pendelnd(b, 0, B + 5.06, tz, (u) => {
    u.teil(halbkugel(0.25, 12), W.messing, 0, -0.4, 0, { sy: 1.3, ...METALL });
    u.teil(zylinder(0.27, 0.26, 0.04, 12), W.messing, 0, -0.4, 0, METALL);
    u.teil(zylinder(0.02, 0.02, 0.46, 5), W.messing, 0, -0.23, 0, METALL);
  }, { achse: 'x', winkel: 0.4, tempo: 1.7 });
  b.teil(kasten(1.5, 0.12, 1.5, 0.02), W.holzGrau, 0, B + 5.26, tz);
  // Schindelhelm mit Knick, Kreuz
  b.teil(zylinder(0.55, 1.1, 0.5, 4), W.schindel, 0, B + 5.57, tz, { ry: PI / 4, name: 'dach2' });
  b.teil(pyramide(1.1, 2.3), W.schindel, 0, B + 5.82 + 1.15, tz, { name: 'dach' });
  b.teil(kugel(0.07, 8, 6), W.messing, 0, B + 8.12, tz, METALL);
  b.teil(quader(0.045, 0.5, 0.045), W.messing, 0, B + 8.4, tz, METALL);
  b.teil(quader(0.28, 0.045, 0.045), W.messing, 0, B + 8.47, tz, METALL);
  for (const [r, yy, tp] of [[1.35, 6.3, 0.75], [1.8, 7.0, -0.55]] as const) kreisend(b, 0, B + yy, tz, r, (u) => vogel(u, 1.1), { tempo: tp, hub: 0.2 });
  // Portal mit Stufen, Spitzbogenfenster
  b.teil(kasten(1.1, 0.1, 0.4, 0.012), W.holzHell, 0, B + 0.05, tz + 0.83);
  b.teil(kasten(0.9, 0.05, 0.2, 0.01), W.holzHell, 0, B + 0.025, tz + 1.12);
  holztuer(b, 0, tz + 0.65, 0, { w: 0.62, h: 1.05, farbe: W.holzDunkel, y0: B + 0.1 });
  b.teil(giebel(0.92, 0.3, 0.3), W.schindel, 0, B + 1.3, tz + 0.78, { name: 'dach2' });
  fenster(b, 0, B + 2.1, tz + 0.65, 0, { w: 0.34, h: 0.6, rahmen: W.holzGrau, bogen: true });
  for (const s of [-1, 1]) fenster(b, s * 0.653, B + 1.5, tz, (s * PI) / 2, { w: 0.3, h: 0.62, rahmen: W.holzGrau, bogen: true });
  haengelampe(b, 0.5, B + 1.3, tz + 0.82);
  b.teil(quader(0.03, 0.03, 0.2), W.eisen, 0.5, B + 1.31, tz + 0.74);
  // Boot Hill: Kreuze, Grabbretter, Blumen, toter Baum mit Krähe
  grab(b, -1.7, 0.3, 1, B, 0.1);
  grab(b, -1.2, 0.75, 0, B, -0.1);
  grab(b, -1.85, 1.0, 0, B, 0.2);
  grab(b, 1.35, 0.9, 1, B, -0.15);
  for (const [px, pz, f] of [[-1.2, 1.1, W.rot], [-1.12, 1.16, W.senf], [1.35, 1.25, W.weiss]] as const) b.teil(kugel(0.04, 6, 4), f, px, B + 0.1, pz);
  b.mit(1.85, B, 0.2, 0.4, () => {
    b.teil(zylinder(0.06, 0.11, 1.3, 6), W.holzGrau, 0, 0.65, 0, { rz: 0.08 });
    for (const [ax, ay, rz, l] of [[-0.2, 1.25, 0.9, 0.6], [0.16, 1.4, -0.6, 0.55], [-0.02, 1.0, -1.2, 0.5], [-0.36, 1.5, 0.3, 0.3]] as const) b.teil(zylinder(0.022, 0.04, l, 5), W.holzGrau, ax, ay, 0, { rz });
    b.teil(kugel(0.06, 6, 5), W.schwarz, 0.3, 1.2, 0, { sx: 1.5 });
    b.teil(kegel(0.02, 0.06, 4), W.schwarz, 0.42, 1.21, 0, { rz: -PI / 2 });
  });
  lattenzaun(b, -2.28, 0.1, PI / 2, 3.1);
  lattenzaun(b, 2.28, 0.1, PI / 2, 3.1);
  feigenkaktus(b, 1.9, 1.55, 0.8, B, 1);
  gestruepp(b, -2.0, 1.65, 0.8);
  return { rauch: [rauch], hoehe: 8.7, zeiger, anker: { turm: TURM } };
};

/** Zahnrad (Achse z) für drehende Teile */
function zahnrad(u: Bausatz, r: number, farbe = W.messing) {
  u.teil(zylinder(r, r, 0.05, 14), farbe, 0, 0, 0, { rx: PI / 2, ...METALL });
  const n = Math.round(r * 36);
  for (let i = 0; i < n; i++) u.teil(quader(0.06, 0.06, 0.05), farbe, Math.sin((i * PI * 2) / n) * (r + 0.02), Math.cos((i * PI * 2) / n) * (r + 0.02), 0, { rz: (-i * PI * 2) / n, ...METALL });
  u.teil(zylinder(r * 0.3, r * 0.3, 0.08, 8), W.eisen, 0, 0, 0, { rx: PI / 2 });
}

/** Codehaus = Telegrafen- und Tüftlerwerkstatt: Blechdach, Zahnräder an der Fassade, Dampfkessel, Funken am Mast, ein Blechmann winkt */
const codehaus: Bauer = (b) => {
  platz(b);
  const x = -0.5;
  const H = laden(b, { w: 2.6, d: 2.3, h: 1.9, x, zv: 0.55, farbe: W.holzGrau, ecke: W.holzDunkel, gesims: W.holzDunkel, fh: 0.7, form: 'stufe', dach: W.blech });
  veranda(b, x, 0.55, 2.6, 0.92, { h: 1.15, frei: [[-0.45, 0.45]], dach: W.blech, pfosten: W.holzDunkel });
  holztuer(b, x, H.zf, 0, { farbe: W.holzDunkel, y0: B + 0.1 });
  for (const s of [-1, 1]) hausfenster(b, x + s * 0.85, B + 0.88, H.zf, 0, { w: 0.46, h: 0.52 });
  tafel(b, 'TELEGRAF', x, B + 2.2, 0.65, 1.7, 0.3, W.eisen, W.licht);
  // Zahnräder im Giebelfeld greifen ineinander
  drehend(b, x - 0.22, B + 2.84, 0.68, (u) => zahnrad(u, 0.24), { tempo: 0.7 });
  drehend(b, x + 0.25, B + 2.93, 0.68, (u) => zahnrad(u, 0.15), { tempo: -1.12 });
  // Schalenkreuz (Windmesser) und Blitzableiter auf dem Dach
  b.teil(zylinder(0.012, 0.012, 0.5, 5), W.eisen, x + 0.2, B + 2.7, H.zm);
  drehend(b, x + 0.2, B + 2.96, H.zm, (u) => {
    for (let i = 0; i < 3; i++) {
      const a = (i * PI * 2) / 3;
      u.teil(quader(0.2, 0.014, 0.014), W.blech, Math.cos(a) * 0.1, 0, Math.sin(a) * 0.1, { ry: -a, ...METALL });
      u.teil(kugel(0.05, 6, 4), W.blech, Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2, METALL);
    }
  }, { achse: 'y', tempo: 3.2 });
  // Werkbank links: Morsetaste, Spule, Papierstreifen, Glühbirne
  b.mit(x - 0.85, B + 0.1, 0.9, 0, () => {
    b.teil(kasten(0.74, 0.05, 0.36, 0.01), W.holz, 0, 0.4, 0);
    for (const s of [-1, 1]) b.teil(quader(0.05, 0.4, 0.32), W.holz, s * 0.32, 0.2, 0);
    b.teil(kasten(0.16, 0.03, 0.1, 0.008), W.holzDunkel, -0.2, 0.44, 0.05);
    b.teil(quader(0.14, 0.015, 0.02), W.messing, -0.2, 0.47, 0.05, { rz: 0.12, ...METALL });
    b.teil(zylinder(0.05, 0.05, 0.1, 8), W.messing, 0.02, 0.48, -0.05, METALL);
    b.teil(torus(0.07, 0.022), W.weiss, 0.24, 0.5, 0, { ry: PI / 2 });
    b.teil(quader(0.012, 0.012, 0.3), W.weiss, 0.24, 0.43, 0.2, { rx: 0.5 });
  });
  // Bauplan an der Wand
  b.teil(quader(0.4, 0.3, 0.012), W.blau, x + 0.85, B + 1.42, 0.56);
  for (const [dx, dy, w, rz] of [[0, 0, 0.3, 0], [0.02, 0.06, 0.2, 0.8], [-0.06, -0.07, 0.16, -0.5]] as const) b.teil(quader(w, 0.012, 0.004), W.weiss, x + 0.85 + dx, B + 1.42 + dy, 0.568, { rz });
  // Lichterkette an der Veranda
  for (let i = 0; i < 6; i++) b.teil(kugel(0.035, 6, 4), W.licht, x - 1.1 + i * 0.44, B + 1.2 - Math.sin((i / 5) * PI) * 0.06, 1.52, { leuchten: '#ffb347' });
  b.licht(x - 0.6, B + 1.2, 1.52, 1.5);
  b.licht(x + 0.6, B + 1.2, 1.52, 1.5);
  // Dampfkessel mit Schwungrad
  const kx = 1.62;
  b.mit(kx, B, -0.45, 0, () => {
    b.teil(kasten(0.8, 0.1, 0.7, 0.02), W.ziegel, 0, 0.05, 0);
    b.teil(zylinder(0.3, 0.3, 0.9, 12), W.messing, 0, 0.55, 0, METALL);
    b.teil(halbkugel(0.3, 12), W.messing, 0, 1.0, 0, { sy: 0.6, ...METALL });
    for (const yy of [0.25, 0.85]) b.teil(zylinder(0.31, 0.31, 0.04, 12), W.eisen, 0, yy, 0);
    b.teil(zylinder(0.07, 0.07, 1.3, 8), W.eisen, 0, 1.75, -0.1);
    b.teil(zylinder(0.1, 0.07, 0.1, 8), W.eisen, 0, 2.42, -0.1);
    b.teil(zylinder(0.07, 0.07, 0.03, 10), W.weiss, 0, 0.75, 0.3, { rx: PI / 2 });
    b.teil(quader(0.012, 0.05, 0.01), W.rot, 0.01, 0.765, 0.32, { rz: -0.6 });
    b.teil(zylinder(0.035, 0.035, 0.9, 6), W.messing, -0.6, 0.9, 0, { rz: PI / 2, ...METALL });
    b.teil(quader(0.1, 0.3, 0.1), W.eisen, 0.1, 0.25, 0.42);
    drehend(b, 0.1, 0.42, 0.5, (u) => {
      u.teil(torus(0.24, 0.03), W.eisen, 0, 0, 0);
      for (let i = 0; i < 3; i++) u.teil(quader(0.46, 0.03, 0.025), W.eisen, 0, 0, 0, { rz: (i * PI) / 3 });
    }, { tempo: 2.6 });
  });
  // Telegrafenmast: der Funke springt
  b.mit(2.05, B, 1.05, 0, () => {
    b.teil(zylinder(0.045, 0.06, 3.0, 6), W.holzDunkel, 0, 1.5, 0);
    for (const yy of [2.5, 2.8]) {
      b.teil(quader(0.6, 0.05, 0.05), W.holzDunkel, 0, yy, 0);
      for (const s of [-1, 1]) b.teil(zylinder(0.022, 0.028, 0.07, 6), W.wasser, s * 0.24, yy + 0.06, 0, { glanz: true });
    }
    b.teil(quader(2.3, 0.012, 0.012), W.eisen, -1.12, 2.86, -0.2, { rz: 0.04, ry: -0.18 });
    b.lebendig(-0.24, 2.9, 0, (u) => u.teil(ikosaeder(0.06, 0), W.licht, 0, 0, 0, { leuchten: '#fff1a8', keinSchatten: true }), (obj, t) => {
      const k = (t * 1.6) % 4;
      obj.scale.setScalar(k < 0.5 ? 0.6 + Math.abs(Math.sin(k * 25)) * 1.6 : 0.01);
      obj.rotation.y = t * 9;
    });
    b.licht(-0.24, 2.9, 0, 1.2);
  });
  // Blechmann (halb fertig): der Arm winkt
  b.mit(1.3, B, 1.2, -0.3, () => {
    b.teil(kasten(0.34, 0.1, 0.3, 0.01), W.holzDunkel, 0, 0.05, 0);
    for (const s of [-1, 1]) b.teil(zylinder(0.045, 0.045, 0.3, 6), W.blech, s * 0.08, 0.25, 0, METALL);
    b.teil(zylinder(0.15, 0.13, 0.36, 8), W.blech, 0, 0.58, 0, METALL);
    b.teil(kugel(0.11, 8, 6), W.blech, 0, 0.87, 0, METALL);
    b.teil(kegel(0.09, 0.14, 8), W.eisen, 0, 1.02, 0);
    for (const s of [-1, 1]) b.teil(kugel(0.022, 6, 4), W.licht, s * 0.045, 0.89, 0.1, { leuchten: '#ffb347' });
    b.teil(zylinder(0.035, 0.035, 0.3, 6), W.blech, -0.2, 0.55, 0, METALL);
    b.teil(torus(0.04, 0.012), W.rot, 0, 0.6, 0.14);
    b.lebendig(0.19, 0.72, 0, (u) => {
      u.teil(zylinder(0.035, 0.035, 0.3, 6), W.blech, 0, 0.15, 0, METALL);
      u.teil(kugel(0.045, 6, 4), W.blech, 0, 0.32, 0, METALL);
    }, (obj, t) => (obj.rotation.z = -0.5 + Math.sin(t * 3.2) * 0.45 * Math.max(0, Math.sin(t * 0.6))));
  });
  kiste(b, x + 0.9, B + 0.1, 1.12, 0.9, 0.2);
  b.mit(x + 0.9, B + 0.33, 1.12, 0.2, () => zahnradLiegend(b));
  steine(b, -2.1, 1.7);
  return { rauch: [V(kx, B + 2.55, -0.55), H.rauch], hoehe: 3.6 };
};
function zahnradLiegend(b: Bausatz) {
  b.teil(zylinder(0.11, 0.11, 0.035, 10), W.messing, 0, 0.02, 0, METALL);
  b.teil(zylinder(0.07, 0.07, 0.035, 8), W.eisen, 0.08, 0.055, 0.04);
}

/** Atelier = Fotograf und Schildermaler: Glasdach, Kamera auf dem Stativ (es blitzt), gemalte Kulisse, Farbtöpfe und frische Schilder */
const atelier: Bauer = (b) => {
  platz(b);
  const x = 0.45;
  const H = laden(b, { w: 2.5, d: 2.3, h: 1.9, x, zv: 0.55, farbe: W.holzHell, front: W.weiss, ecke: W.rot, gesims: W.blau, fh: 0.7, form: 'giebel' });
  // Glasdach (Oberlicht) auf der rechten Dachseite
  const a = Math.atan2(0.55, 1.25 + 0.12);
  b.teil(kasten(0.86, 0.035, 1.3, 0.01), W.weiss, x + 0.66, B + 2.22, H.zm - 0.1, { rz: -a });
  for (const dz of [-0.31, 0.31]) b.teil(quader(0.74, 0.02, 0.56), glas(), x + 0.66, B + 2.245, H.zm - 0.1 + dz, { rz: -a });
  veranda(b, x, 0.55, 2.5, 0.88, { h: 1.15, frei: [[-0.45, 0.45]], pfosten: W.weiss });
  holztuer(b, x, H.zf, 0, { glas: true, farbe: W.blau, y0: B + 0.1 });
  for (const s of [-1, 1]) fenster(b, x + s * 0.82, B + 0.86, H.zf, 0, { w: 0.5, h: 0.56, rahmen: W.weiss, kreuz: true, bank: true });
  tafel(b, 'FOTOGRAF', x, B + 2.2, 0.65, 1.7, 0.3, W.weiss);
  // Malerpalette im Giebel, Farbmuster an der Fassade
  b.teil(zylinder(0.17, 0.17, 0.03, 12), W.holzHell, x, B + 2.84, 0.66, { rx: PI / 2, sx: 1.25 });
  [W.rot, W.senf, W.gruen, W.blau].forEach((f, i) => b.teil(kugel(0.035, 6, 4), f, x - 0.12 + i * 0.08, B + 2.87 + (i % 2) * 0.04, 0.68, { sz: 0.4 }));
  aushang(b, 'SCHILDER', x + 1.05, B + 1.98, 0.64, { w: 0.62, h: 0.22, grund: W.senf });
  // Kulisse: gemalte Tafelberge auf Leinwand
  b.mit(-1.6, B, -0.5, 0.55, () => {
    for (const s of [-1, 1]) {
      b.teil(quader(0.05, 1.5, 0.05), W.holzDunkel, s * 0.66, 0.75, 0);
      b.teil(quader(0.05, 0.05, 0.6), W.holzDunkel, s * 0.66, 0.03, -0.1);
      b.teil(quader(0.04, 0.8, 0.04), W.holzDunkel, s * 0.66, 0.4, -0.25, { rx: -0.6 });
    }
    b.teil(quader(1.3, 1.25, 0.02), W.blau, 0, 0.85, 0.03);
    b.teil(quader(1.3, 0.34, 0.012), W.sand, 0, 0.4, 0.045);
    b.teil(kasten(0.4, 0.42, 0.012, 0.004), W.fels, -0.28, 0.76, 0.046);
    b.teil(kasten(0.2, 0.6, 0.012, 0.004), W.felsDunkel, 0.3, 0.84, 0.046);
    b.teil(zylinder(0.13, 0.13, 0.012, 12), W.senf, 0.05, 1.18, 0.046, { rx: PI / 2 });
  });
  // Hocker mit Hut vor der Kulisse
  b.teil(zylinder(0.11, 0.11, 0.04, 8), W.holz, -1.3, B + 0.3, 0.1);
  b.teil(zylinder(0.03, 0.05, 0.3, 5), W.holz, -1.3, B + 0.15, 0.1);
  b.teil(zylinder(0.13, 0.13, 0.012, 10), W.schwarz, -1.3, B + 0.33, 0.1);
  b.teil(zylinder(0.065, 0.075, 0.08, 10), W.schwarz, -1.3, B + 0.37, 0.1);
  // Plattenkamera auf dem Stativ: Tuch weht, Blitzpulver zündet
  b.mit(-1.2, B, 1.15, 0.55 + PI, () => {
    for (let i = 0; i < 3; i++) b.teil(quader(0.03, 0.95, 0.03), W.holzDunkel, Math.sin(i * 2.09) * 0.18, 0.44, Math.cos(i * 2.09) * 0.18, { rz: -Math.sin(i * 2.09) * 0.38, rx: Math.cos(i * 2.09) * 0.38 });
    b.teil(kasten(0.26, 0.24, 0.2, 0.015), W.holz, 0, 0.98, -0.06);
    b.teil(kasten(0.18, 0.17, 0.16, 0.03), W.schwarz, 0, 0.98, 0.1);
    b.teil(zylinder(0.05, 0.06, 0.08, 8), W.messing, 0, 0.98, 0.21, { rx: PI / 2, ...METALL });
    wehend(b, 0, 1.11, -0.12, (u) => u.teil(kasten(0.34, 0.36, 0.02, 0.008), W.schwarz, 0, -0.17, -0.03, { rx: 0.2 }), { staerke: 0.12, tempo: 1.5 });
    b.teil(quader(0.025, 0.7, 0.025), W.holzDunkel, 0.36, 1.0, 0.0, { rz: -0.2 });
    b.teil(quader(0.16, 0.02, 0.07), W.eisen, 0.44, 1.36, 0);
    b.lebendig(0.44, 1.42, 0, (u) => u.teil(ikosaeder(0.09, 0), W.licht, 0, 0, 0, { leuchten: '#fff1a8', keinSchatten: true }), (obj, t) => {
      const k = t % 6;
      obj.scale.setScalar(k < 0.35 ? 0.4 + Math.sin((k / 0.35) * PI) * 2.2 : 0.01);
      obj.rotation.y = t * 5;
    });
    b.licht(0.44, 1.42, 0, 1.6);
  });
  // Schildermaler: Staffelei mit frischem Schild, Farbtöpfe, Pinsel, fertige Schilder an der Wand
  b.mit(1.85, B, 1.2, -0.45, () => {
    for (const s of [-1, 1]) b.teil(quader(0.035, 1.0, 0.035), W.holz, s * 0.26, 0.5, 0, { rz: s * 0.08 });
    b.teil(quader(0.035, 0.95, 0.035), W.holz, 0, 0.45, -0.22, { rx: -0.45 });
    b.teil(quader(0.6, 0.03, 0.06), W.holz, 0, 0.42, 0.03);
    schild(b, 'HUF & EISEN', 0, 0.62, 0.035, 0, 0.6, 0.3, { grund: W.senf, schrift: W.rot, rahmen: W.holzDunkel });
  });
  [W.rot, W.blau, W.senf, W.gruen].forEach((f, i) => {
    b.teil(zylinder(0.06, 0.05, 0.11, 8), W.blech, 1.3 + i * 0.15, B + 0.055, 1.6 - (i % 2) * 0.12, METALL);
    b.teil(zylinder(0.052, 0.052, 0.012, 8), f, 1.3 + i * 0.15, B + 0.113, 1.6 - (i % 2) * 0.12);
  });
  b.teil(quader(0.02, 0.24, 0.02), W.holzHell, 1.3, B + 0.19, 1.6, { rz: 0.4 });
  for (const [pz, f, rz] of [[0.1, W.blau, 0.22], [-0.35, W.rot, 0.3], [-0.8, W.gruen, 0.18]] as const) b.teil(kasten(0.04, 0.34, 0.5, 0.01), f, x + 1.34, B + 0.2, pz, { rz });
  // bunte Lappen an der Leine
  linieSeil(b, x - 1.1, x - 0.4, B + 1.12, 1.4);
  wehend(b, x - 0.75, B + 1.12, 1.4, (u) => {
    [W.rot, W.senf, W.blau].forEach((f, i) => u.teil(quader(0.15, 0.2 + (i % 2) * 0.05, 0.008), f, -0.22 + i * 0.22, -0.11 - (i % 2) * 0.025, 0, { keinSchatten: true }));
  }, { staerke: 0.25, tempo: 2.1 });
  haengelampe(b, x + 0.4, B + 1.24, 1.15);
  saguaro(b, -2.05, 1.6, 0.8, B, 1.2);
  return { rauch: [H.rauch], hoehe: 3.5 };
};

/** Hafen = Flussanleger: Raddampfer mit drehendem Heckrad, Steg, Ladebaum, Baumwollballen, Ruderboot */
const hafen: Bauer = (b) => {
  b.teil(kasten(PLATZ, 0.14, PLATZ, 0.05), W.holzGrau, 0, 0.07, 0);
  b.teil(kasten(PLATZ - 0.1, 0.16, PLATZ - 0.1, 0.04), W.holzGrau, 0, 0.08, 0);
  for (let i = 0; i <= 22; i++) linie(b, quader(0.016, 0.01, 0.3), -PLATZ / 2 + 0.1 + (i * (PLATZ - 0.2)) / 22, 0.16, PLATZ / 2 - 0.2);
  // Fluss hinten, sandiges Ufer vorn
  b.teil(quader(PLATZ - 0.6, 0.02, 3.05), W.wasser, 0, 0.172, -0.75, { glanz: true });
  b.teil(kasten(PLATZ - 0.6, 0.2, 1.4, 0.03), W.sandHell, 0, 0.1, 1.45);
  b.teil(kasten(PLATZ - 0.5, 0.16, 0.16, 0.02), W.holzDunkel, 0, 0.14, 0.76);
  for (const px of [-2.1, -0.7, 0.7, 2.1]) {
    b.teil(zylinder(0.07, 0.08, 0.5, 7), W.holzDunkel, px, 0.3, 0.76);
    b.teil(torus(0.085, 0.022), W.tuch, px, 0.42, 0.76, { rx: PI / 2 });
  }
  // Steg auf Pfählen
  b.teil(kasten(0.8, 0.07, 1.5, 0.01), W.holzHell, -1.6, B + 0.1, 0.0);
  for (let i = 1; i < 8; i++) linie(b, quader(0.78, 0.012, 0.016), -1.6, B + 0.137, -0.75 + i * 0.19);
  for (const pz of [0.55, -0.1, -0.7]) for (const s of [-1, 1]) b.teil(zylinder(0.05, 0.05, 0.55, 6), W.holzDunkel, -1.6 + s * 0.36, 0.2, pz);
  // Raddampfer
  const sy = 0.15;
  b.mit(0.55, sy, -1.2, 0, () => {
    b.teil(kasten(2.5, 0.3, 0.82, 0.1), W.weiss, 0, 0.2, 0);
    b.teil(kasten(2.52, 0.09, 0.84, 0.04), W.rot, 0, 0.08, 0);
    b.teil(kasten(0.5, 0.26, 0.6, 0.12), W.weiss, 1.25, 0.22, 0, { sz: 0.7 });
    b.teil(kasten(2.4, 0.04, 0.78, 0.01), W.holzHell, 0, 0.36, 0);
    // Hauptdeck-Kabine mit Fensterreihe
    b.teil(kasten(1.5, 0.36, 0.56, 0.02), W.weiss, -0.2, 0.56, 0);
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) fenster(b, -0.78 + i * 0.29, 0.58, s * 0.282, s > 0 ? 0 : PI, { w: 0.14, h: 0.17, rahmen: W.rot });
    b.teil(kasten(1.9, 0.04, 0.76, 0.01), W.holzHell, -0.1, 0.76, 0);
    for (let i = 0; i < 8; i++) for (const s of [-1, 1]) b.teil(quader(0.025, 0.38, 0.025), W.weiss, -1.0 + i * 0.26, 0.57, s * 0.36);
    for (const s of [-1, 1]) b.teil(quader(1.86, 0.025, 0.025), W.weiss, -0.1, 0.92, s * 0.36);
    for (let i = 0; i < 8; i++) for (const s of [-1, 1]) b.teil(quader(0.02, 0.14, 0.02), W.weiss, -1.0 + i * 0.26, 0.85, s * 0.36);
    // Oberdeck, Steuerhaus
    b.teil(kasten(0.95, 0.26, 0.42, 0.02), W.weiss, -0.35, 0.91, 0);
    b.teil(kasten(1.1, 0.05, 0.56, 0.015), W.rot, -0.35, 1.065, 0, { name: 'dach' });
    b.teil(kasten(0.4, 0.3, 0.38, 0.02), W.weiss, 0.42, 0.93, 0);
    for (const s of [-1, 1]) fenster(b, 0.42, 0.97, s * 0.192, s > 0 ? 0 : PI, { w: 0.24, h: 0.14, rahmen: W.rot });
    fenster(b, 0.622, 0.97, 0, PI / 2, { w: 0.24, h: 0.14, rahmen: W.rot });
    b.teil(kasten(0.52, 0.05, 0.5, 0.015), W.rot, 0.42, 1.105, 0, { name: 'dach' });
    b.teil(kugel(0.04, 6, 4), W.messing, 0.42, 1.16, 0, METALL);
    // zwei Schornsteine mit Krone
    for (const s of [-1, 1]) {
      b.teil(zylinder(0.07, 0.075, 1.1, 8), W.schwarz, 0.85, 1.3, s * 0.2);
      b.teil(zylinder(0.078, 0.078, 0.08, 8), W.rot, 0.85, 1.62, s * 0.2);
      b.teil(zylinder(0.11, 0.07, 0.1, 8), W.schwarz, 0.85, 1.88, s * 0.2);
    }
    b.teil(quader(0.03, 0.03, 0.4), W.schwarz, 0.85, 1.5, 0);
    // Heckrad dreht sich
    for (const s of [-1, 1]) b.teil(quader(0.5, 0.05, 0.05), W.holzDunkel, -1.42, 0.36, s * 0.4, { rz: 0.08 });
    drehend(b, -1.62, 0.34, 0, (u) => {
      for (let i = 0; i < 8; i++) {
        const a = (i * PI) / 4;
        u.teil(quader(0.03, 0.14, 0.7), W.rot, Math.sin(a) * 0.28, Math.cos(a) * 0.28, 0, { rz: -a });
        if (i < 4) u.teil(quader(0.03, 0.62, 0.03), W.rot, 0, 0, 0.3, { rz: -a });
        if (i < 4) u.teil(quader(0.03, 0.62, 0.03), W.rot, 0, 0, -0.3, { rz: -a });
      }
      for (const s of [-1, 1]) u.teil(torus(0.3, 0.02), W.rot, 0, 0, s * 0.3);
    }, { tempo: 1.5 });
    // Flaggenstock am Bug, Laufplanke
    fahne(b, 1.42, 0.36, 0, 0.6, W.senf, { w: 0.24, hh: 0.14 });
    b.teil(kasten(0.3, 0.03, 1.05, 0.008), W.holzHell, -0.9, 0.34, 0.9, { rx: 0.06 });
  });
  // Wellenringe am Heckrad
  pulsierend(b, -1.3, 0.186, -1.2, (u) => u.teil(torus(0.3, 0.02), W.weiss, 0, 0, 0, { rx: PI / 2, transparent: 0.5, keinSchatten: true }), { von: 0.5, bis: 1.5, tempo: 2.2 });
  // Ruderboot schaukelt
  wippend(b, -0.55, 0.19, 0.3, (u) => {
    u.teil(kasten(0.85, 0.14, 0.34, 0.07), W.holz, 0, 0.05, 0);
    u.teil(kasten(0.7, 0.03, 0.26, 0.01), W.holzDunkel, 0, 0.11, 0);
    for (const dx of [-0.18, 0.18]) u.teil(quader(0.08, 0.02, 0.3), W.holzHell, dx, 0.13, 0);
    u.teil(quader(0.7, 0.02, 0.03), W.holzHell, 0.05, 0.16, 0.12, { ry: 0.25 });
  }, { hub: 0.025, tempo: 1.4, schaukel: 0.07, ry: 0.25 });
  // Anlegerbude mit Fahrkartenschalter
  b.mit(1.55, B, 1.45, 0, () => {
    bretterhaus(b, 1.1, 1.15, 0.8, W.blau, { y0: 0 });
    for (let i = 0; i < 3; i++) b.teil(kasten(1.3, 0.045, 0.36, 0.01), i % 2 ? dunkler(W.schindel, 0.07) : W.schindel, 0, 1.36 - i * 0.09, -0.3 + i * 0.3, { rx: 0.28, name: i % 2 ? 'dach2' : 'dach' });
    fenster(b, 0, 0.7, 0.4, 0, { w: 0.5, h: 0.4, rahmen: W.weiss, bank: true });
    schild(b, 'ANLEGER', 0, 1.05, 0.42, 0, 0.8, 0.17, { grund: W.weiss, schrift: SCHRIFT, rahmen: W.holzDunkel });
    haengelampe(b, -0.68, 1.2, 0.3);
    b.teil(quader(0.16, 0.03, 0.03), W.eisen, -0.62, 1.21, 0.3);
  });
  // Ladebaum: die Kiste pendelt am Seil
  b.mit(0.35, B, 1.02, 0, () => {
    b.teil(kasten(0.3, 0.08, 0.3, 0.01), W.holzDunkel, 0, 0.04, 0);
    b.teil(zylinder(0.045, 0.06, 1.7, 6), W.holzDunkel, 0, 0.85, 0);
    b.teil(zylinder(0.035, 0.04, 1.3, 6), W.holzDunkel, 0, 1.45, -0.5, { rx: -0.95 });
    b.teil(quader(0.012, 0.012, 0.95), W.tuch, 0, 1.75, -0.45, { rx: 0.1 });
    pendelnd(b, 0, 1.8, -1.02, (u) => {
      u.teil(quader(0.012, 0.75, 0.012), W.tuch, 0, -0.375, 0, { keinSchatten: true });
      u.teil(kasten(0.3, 0.24, 0.3, 0.015), W.holzHell, 0, -0.86, 0);
    }, { winkel: 0.08, tempo: 1.1, achse: 'x' });
  });
  // Baumwollballen, Fässer, Kisten
  for (const [px, pz, py, ry] of [[-0.55, 1.35, 0, 0.1], [-0.92, 1.25, 0, -0.2], [-0.72, 1.3, 0.3, 0.3]] as const) {
    b.teil(kasten(0.4, 0.3, 0.32, 0.06), W.weiss, px, B + 0.17 + py, pz, { ry });
    for (const d of [-0.1, 0.1]) b.teil(quader(0.02, 0.31, 0.33), W.holz, px + d * Math.cos(ry), B + 0.17 + py, pz - d * Math.sin(ry), { ry });
  }
  fass(b, -1.75, B + 0.02, 1.2);
  fass(b, -2.0, B + 0.02, 1.5, 0.9);
  kiste(b, 0.5, B + 0.02, 1.6, 1.0, 0.4);
  // Schilf am Ufer
  for (const [px, pz] of [[2.05, 0.5], [1.9, 0.3], [2.1, 0.1], [-2.15, -1.9], [-2.0, -2.1]] as const) {
    b.teil(zylinder(0.012, 0.016, 0.6, 4), W.salbei, px, 0.45, pz, { rz: 0.06 });
    b.teil(zylinder(0.03, 0.03, 0.14, 5), W.holzDunkel, px - 0.02, 0.7, pz);
  }
  return { rauch: [V(0.55 + 0.85, sy + 2.0, -1.0), V(0.55 + 0.85, sy + 2.0, -1.4)], hoehe: 2.9 };
};

/** E284: Schachhaus = Saloon „CHESS CLUB“: Partie auf der Veranda, Wasserturm in Form der Turm-Figur, Springer als Wetterfahne, geschnitzter Springer am Weg */
const schachhaus: Bauer = (b) => {
  platz(b);
  const hell = W.tuch;
  const dunkel = W.holzDunkel;
  const x = -0.55;
  const H = laden(b, { w: 2.7, d: 2.1, h: 1.8, x, zv: 0.25, farbe: W.holz, front: W.holzHell, ecke: W.weiss, gesims: W.schwarz, fh: 0.8, form: 'stufe' });
  // Schachbrett-Fries zweireihig unter dem Gesims der Scheinfassade
  for (let r = 0; r < 2; r++) for (let i = 0; i < 16; i++) b.teil(quader(0.15, 0.12, 0.02), (i + r) % 2 ? W.schwarz : hell, x - 1.2 + i * 0.16, B + 2.36 - r * 0.12, 0.35, { keinSchatten: true });
  tafel(b, 'CHESS CLUB', x, B + 2.0, 0.36, 1.9, 0.3, W.schwarz, W.tuch);
  veranda(b, x, 0.25, 2.7, 1.05, { h: 1.15, frei: [[-0.45, 0.45]], dach: false, pfosten: W.weiss, stufeX: 0 });
  // Tür und Fenster sitzen vor der Scheinfassade (deren Vorderseite liegt bei zv + 0,09)
  b.teil(quader(2.7, 0.06, 0.06), W.weiss, x, B + 1.25, 1.22);
  schwingtuer(b, x, 0.33, { y0: B + 0.1, w: 0.56, h: 0.9 });
  for (const s of [-1, 1]) hausfenster(b, x + s * 0.92, B + 0.88, 0.345, 0, { w: 0.46, h: 0.5 });
  haengelampe(b, x - 0.45, B + 1.25, 1.12, 1.4);
  // Partie auf der Veranda: Tischchen mit Brett, zwei Stühle, Schachuhr, deren Knopf drückt
  const ty = B + 0.1;
  b.mit(x - 0.85, ty, 0.82, 0, () => {
    b.teil(zylinder(0.035, 0.07, 0.36, 7), dunkel, 0, 0.18, 0);
    b.teil(kasten(0.6, 0.04, 0.6, 0.01), W.holz, 0, 0.38, 0);
    const f = 0.065;
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) b.teil(quader(f, 0.012, f), (i + j) % 2 ? dunkel : hell, -0.2275 + i * f, 0.406, -0.2275 + j * f, { keinSchatten: true });
    for (const [art, i, j, fa] of [['koenig', 6, 7, W.weiss], ['turm', 5, 7, W.weiss], ['springer', 2, 5, W.weiss], ['bauer', 4, 4, W.weiss], ['koenig', 6, 0, W.schwarz], ['dame', 3, 2, W.schwarz], ['laeufer', 5, 2, W.schwarz], ['bauer', 4, 3, W.schwarz]] as const)
      schachfigur(b, art, -0.2275 + i * f, 0.412, -0.2275 + j * f, fa, 0.2, fa === W.schwarz ? PI : 0);
    // Schachuhr auf der Tischkante
    b.teil(quader(0.14, 0.06, 0.05), W.holzDunkel, 0.0, 0.43, 0.27);
    for (const sx of [-1, 1]) b.teil(zylinder(0.022, 0.022, 0.01, 8), hell, sx * 0.035, 0.435, 0.297, { rx: PI / 2 });
    pulsierend(b, 0.035, 0.46, 0.27, (u) => u.teil(zylinder(0.01, 0.01, 0.025, 5), W.rot, 0, 0.0125, 0), { von: 0.5, bis: 1, tempo: 2.4, nurY: true });
    // Stühle links und rechts
    for (const s of [-1, 1])
      b.mit(s * 0.44, 0, 0, (-s * PI) / 2, () => {
        b.teil(kasten(0.26, 0.03, 0.24, 0.006), W.holz, 0, 0.26, 0);
        for (const lx of [-0.1, 0.1]) for (const lz of [-0.09, 0.09]) b.teil(quader(0.03, 0.26, 0.03), W.holz, lx, 0.13, lz);
        for (const lx of [-0.1, 0.1]) b.teil(quader(0.03, 0.34, 0.03), W.holz, lx, 0.43, -0.105);
        b.teil(quader(0.24, 0.08, 0.02), W.holz, 0, 0.54, -0.105);
      });
  });
  // Spucknapf und Whiskeyflasche gehören dazu
  b.teil(zylinder(0.06, 0.08, 0.09, 8), W.messing, x + 0.35, ty + 0.045, 0.95, METALL);
  // Wasserturm hinten rechts: geformt wie die Turm-Figur (Fuß auf Stelzen, Fass-Schaft, Kragen, Zinnen)
  b.mit(1.5, B, -1.25, 0, () => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(quader(0.09, 1.25, 0.09), dunkel, sx * 0.42, 0.62, sz * 0.42, { rz: -sx * 0.05, rx: sz * 0.05 });
    for (const yy of [0.4, 0.9]) {
      for (const s of [-1, 1]) {
        b.teil(quader(0.88, 0.04, 0.04), dunkel, 0, yy, s * 0.42);
        b.teil(quader(0.04, 0.04, 0.88), dunkel, s * 0.42, yy, 0);
      }
    }
    b.teil(zylinder(0.6, 0.6, 0.08, 14), dunkel, 0, 1.28, 0);
    b.teil(zylinder(0.5, 0.56, 0.12, 14), W.holzHell, 0, 1.38, 0);
    b.teil(zylinder(0.44, 0.5, 1.0, 14), W.holz, 0, 1.94, 0);
    for (const yy of [1.6, 1.95, 2.3]) b.teil(zylinder(0.485 - (yy - 1.6) * 0.08, 0.485 - (yy - 1.6) * 0.08, 0.04, 14), W.eisen, 0, yy, 0, METALL);
    for (let k = 0; k < 14; k++) {
      const a = (k * 2 * PI) / 14;
      linie(b, quader(0.012, 0.98, 0.012), Math.cos(a) * 0.465, 1.94, Math.sin(a) * 0.465, { ry: -a });
    }
    b.teil(zylinder(0.6, 0.45, 0.22, 14), W.holzHell, 0, 2.55, 0);
    b.teil(zylinder(0.55, 0.55, 0.05, 14), W.schindel, 0, 2.66, 0, { name: 'dach' });
    for (let k = 0; k < 7; k++) {
      const a = (k * 2 * PI) / 7;
      b.teil(quader(0.24, 0.22, 0.14), W.holzHell, Math.cos(a) * 0.5, 2.77, Math.sin(a) * 0.5, { ry: -a });
      b.teil(quader(0.25, 0.03, 0.15), W.schindel, Math.cos(a) * 0.5, 2.895, Math.sin(a) * 0.5, { ry: -a, name: 'dach2' });
    }
    // Rohr mit Auslauf zum Trog
    b.teil(zylinder(0.035, 0.035, 0.9, 6), W.eisen, -0.3, 0.95, 0.4, METALL);
    b.teil(zylinder(0.035, 0.035, 0.25, 6), W.eisen, -0.3, 0.5, 0.52, { rx: PI / 2, ...METALL });
    // Leiter
    for (const s of [-1, 1]) b.teil(quader(0.03, 2.3, 0.03), W.holzHell, 0.42 + s * 0.12, 1.15, 0.5, { rx: -0.08 });
    for (let i = 0; i < 9; i++) b.teil(quader(0.24, 0.025, 0.025), W.holzHell, 0.42, 0.15 + i * 0.25, 0.51 - i * 0.02);
    // Wetterfahne: goldener Springer dreht sich
    b.teil(zylinder(0.015, 0.02, 0.5, 5), W.eisen, 0, 2.9, 0);
    drehend(b, 0, 3.12, 0, (u) => {
      schachfigur(u, 'springer', 0, 0, 0, W.messing, 0.75);
      u.teil(quader(0.42, 0.015, 0.015), W.messing, 0, 0.04, 0);
    }, { achse: 'y', tempo: 0.4 });
  });
  trog(b, 1.2, -0.55, 0, 0.6);
  // geschnitzter Springer auf einer Kiste am Weg, daneben ein großer Turm aus einem Fass und ein Bauer
  b.mit(1.55, B, 0.95, 0, () => {
    b.teil(kasten(0.6, 0.18, 0.6, 0.015), W.holzHell, 0, 0.09, 0);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) b.teil(quader(0.14, 0.012, 0.14), (i + j) % 2 ? dunkel : hell, -0.21 + i * 0.14, 0.186, -0.21 + j * 0.14, { keinSchatten: true });
    schachfigur(b, 'springer', 0, 0.19, 0, W.holzHell, 2.2, -0.35);
  });
  schachfigur(b, 'bauer', 0.85, B, 1.75, W.holzDunkel, 1.3);
  fassLiegend(b, 2.0, B, 0.0, 0.3);
  haengelampe(b, x + 0.95, B + 1.25, 1.12, 1.2);
  saguaro(b, -2.05, 1.7, 0.75, B, 0.6);
  gestruepp(b, 2.05, 1.85, 0.8);
  kleintier(b, x + 0.45, 0.85, 'hund', W.fels, { y0: ty, ry: -0.6 });
  return { rauch: [H.rauch], hoehe: 3.8 };
};

/** Wäscheleine zwischen zwei Pfosten (entlang lokal x), die Wäsche flattert */
function waescheleine(b: Bausatz, x: number, z: number, ry: number, lang = 1.2, y0 = B, h = 1.0) {
  b.mit(x, y0, z, ry, () => {
    for (const s of [-1, 1]) b.teil(quader(0.04, h, 0.04), W.holzDunkel, s * lang * 0.5, h / 2, 0);
    linieSeil(b, -lang / 2, lang / 2, h - 0.04, 0);
    wehend(b, 0, h - 0.04, 0, (u) => {
      const n = Math.max(2, Math.round(lang / 0.3));
      for (let i = 0; i < n; i++) u.teil(quader(0.2, i % 2 ? 0.3 : 0.22, 0.008), [W.weiss, W.rot, W.blau][i % 3]!, -lang / 2 + ((i + 0.5) * lang) / n, i % 2 ? -0.16 : -0.12, 0, { keinSchatten: true });
    }, { staerke: 0.28, tempo: 2.0 });
  });
}
/** Heuballen mit Schnüren */
function ballen(b: Bausatz, x: number, y: number, z: number, ry = 0, s = 1) {
  b.mit(x, y, z, ry, () => {
    b.teil(kasten(0.5, 0.3, 0.32, 0.03), W.senf, 0, 0.15, 0);
    for (const d of [-0.12, 0.12]) linie(b, quader(0.02, 0.31, 0.33), d, 0.15, 0);
  }, s);
}
/** Namensschild an zwei Pfosten (für Häuser ohne Scheinfassade) */
function namensschild(b: Bausatz, name: string, x: number, z: number, ry = 0) {
  b.mit(x, B, z, ry, () => {
    for (const s of [-1, 1]) b.teil(quader(0.05, 0.62, 0.05), W.holzDunkel, s * 0.52, 0.31, -0.02);
    schild(b, name, 0, 0.46, 0, 0, 1.0, 0.24, { grund: W.tuch, schrift: SCHRIFT, rahmen: W.holzDunkel });
  });
}

/** Jedes weitere Gebäude: Laden mit Scheinfassade, Blockhütte, Pension mit Balkon, rote Scheune oder Lehmhaus (fest aus rnd) */
const haus: Bauer = (b, g, rnd) => {
  platz(b);
  const art = Math.floor(rnd() * 5) % 5;
  const name = g.name.toUpperCase().slice(0, 14);
  const farben = [W.gruen, W.blau, W.senf, W.rot, W.holzGrau, W.weiss, W.holzHell];
  const f1 = farben[Math.floor(rnd() * farben.length)]!;
  const trim = f1 === W.weiss ? [W.blau, W.gruen, W.rot][Math.floor(rnd() * 3)]! : W.weiss;
  const formen: FassadenForm[] = ['gerade', 'stufe', 'bogen', 'giebel'];
  const form = formen[Math.floor(rnd() * 4)]!;
  let rauch: THREE.Vector3;
  let hoehe: number;
  if (art === 0) {
    // Laden mit Scheinfassade und Veranda
    const w = 2.5 + rnd() * 0.5;
    const H = laden(b, { w, d: 2.3, h: 1.85, zv: 0.6, farbe: f1, ecke: trim, fh: 0.75, form });
    veranda(b, 0, 0.6, w, 0.92, { h: 1.15, frei: [[-0.45, 0.45]], pfosten: trim });
    holztuer(b, 0, H.zf, 0, { farbe: W.holzDunkel, y0: B + 0.1, glas: rnd() < 0.5 });
    for (const s of [-1, 1]) hausfenster(b, s * 0.85, B + 0.86, H.zf, 0, { w: 0.46, h: 0.54 });
    tafel(b, name, 0, B + 2.18, 0.7, Math.min(w - 0.7, 2.0), 0.28, W.tuch);
    schaukelstuhl(b, -0.85, B + 0.1, 1.05, 0.3);
    fass(b, 0.95, B + 0.1, 1.0, 0.9);
    haengelampe(b, 0.5, B + 1.24, 1.2);
    kiste(b, w / 2 + 0.3, B, 0.9, 1.0, 0.3);
    gestruepp(b, -2.0, 1.6);
    rauch = H.rauch;
    hoehe = 3.3;
  } else if (art === 1) {
    // Blockhütte: Rundstämme, Feldsteinkamin, Vordach auf Stämmen
    const w = 2.6;
    const d = 1.9;
    const zm = -0.55;
    b.teil(kasten(w - 0.1, 1.44, d - 0.1, 0.01), W.holzDunkel, 0, B + 0.72, zm);
    for (let i = 0; i < 8; i++) {
      const y = B + 0.09 + i * 0.18;
      for (const s of [-1, 1]) {
        b.teil(zylinder(0.095, 0.095, w + 0.3, 7), i % 2 ? W.holz : W.holzHell, 0, y, zm + s * (d / 2 - 0.02), { rz: PI / 2 });
        b.teil(zylinder(0.095, 0.095, d + 0.3, 7), i % 2 ? W.holzHell : W.holz, s * (w / 2 - 0.02), y + 0.09, zm, { rx: PI / 2 });
      }
    }
    dachQuer(b, 0, zm + 0.25, w + 0.1, d + 0.7, 1.0, B + 1.5, W.schindel, W.holz, 0.2);
    for (const s of [-1, 1]) b.teil(zylinder(0.06, 0.07, 1.35, 6), W.holz, s * 1.2, B + 0.68, 0.9);
    b.teil(kasten(w + 0.2, 0.08, 0.6, 0.012), W.holzHell, 0, B + 0.04, 0.68);
    holztuer(b, -0.3, zm + d / 2 + 0.08, 0, { farbe: W.holzDunkel, y0: B + 0.06, w: 0.48, h: 0.9 });
    hausfenster(b, 0.65, B + 0.85, zm + d / 2 + 0.08, 0, { w: 0.36, h: 0.4, laden: W.gruen });
    for (const s of [-1, 1]) hausfenster(b, s * (w / 2 + 0.08), B + 0.85, zm, (s * PI) / 2, { w: 0.34, h: 0.4 });
    // Geweih über der Tür
    for (const s of [-1, 1]) {
      b.teil(zylinder(0.012, 0.018, 0.26, 4), W.weiss, -0.3 + s * 0.1, B + 1.28, zm + d / 2 + 0.14, { rz: -s * 0.7 });
      b.teil(zylinder(0.01, 0.012, 0.12, 4), W.weiss, -0.3 + s * 0.2, B + 1.36, zm + d / 2 + 0.14, { rz: s * 0.2 });
    }
    // Feldsteinkamin außen
    for (let i = 0; i < 9; i++) b.teil(kasten(0.5 - i * 0.012, 0.3, 0.42 - i * 0.012, 0.06), i % 2 ? W.fels : W.felsHell, 1.52, B + 0.15 + i * 0.29, zm - 0.2, { ry: (i % 3) * 0.08 });
    rauch = V(1.52, B + 2.85, zm - 0.2);
    // Hackklotz mit Axt, Holzstoß, Bank
    b.teil(zylinder(0.16, 0.18, 0.28, 8), W.holz, -1.8, B + 0.14, 1.2);
    b.teil(quader(0.03, 0.4, 0.03), W.holzHell, -1.8, B + 0.46, 1.2, { rz: 0.5 });
    b.teil(kasten(0.14, 0.09, 0.03, 0.005), W.blech, -1.9, B + 0.62, 1.2, { rz: 0.5, ...METALL });
    for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) b.teil(zylinder(0.075, 0.075, 0.5, 6), r % 2 ? W.holzHell : W.holz, 1.55 + i * 0.15 + r * 0.075, B + 0.075 + r * 0.13, 1.25, { rx: PI / 2 });
    b.teil(kasten(0.7, 0.05, 0.2, 0.01), W.holz, 0.65, B + 0.36, 0.56);
    for (const s of [-1, 1]) b.teil(quader(0.05, 0.28, 0.18), W.holz, 0.65 + s * 0.28, B + 0.22, 0.56);
    haengelampe(b, -0.75, B + 1.3, 0.85);
    kleintier(b, 0.2, 1.45, 'hund', W.holzHell, { y0: B, ry: 0.4, zweit: W.holz });
    namensschild(b, name, -0.9, 1.62, 0.1);
    saguaro(b, 2.05, 0.4, 0.9, B, 0.5);
    hoehe = 3.1;
  } else if (art === 2) {
    // Pension: zweistöckig mit Balkon und Wäsche
    const H = laden(b, { w: 2.9, d: 2.3, h: 2.45, zv: 0.5, farbe: f1, ecke: trim, fh: 0.6, form, rohr: 'kamin' });
    veranda(b, 0, 0.5, 2.9, 0.95, { balkon: true, h: 1.2, frei: [[-0.5, 0.5]], pfosten: trim });
    holztuer(b, 0, H.zf, 0, { farbe: W.holzDunkel, y0: B + 0.1, glas: true, w: 0.54 });
    const lf = trim === W.weiss ? W.holzDunkel : trim;
    for (const s of [-1, 1]) {
      hausfenster(b, s * 0.9, B + 0.82, H.zf, 0, { w: 0.4, h: 0.56, laden: lf });
      hausfenster(b, s * 0.9, B + 1.95, H.zf, 0, { w: 0.34, h: 0.5, laden: lf });
    }
    holztuer(b, 0, H.zf, 0, { w: 0.42, h: 0.82, farbe: W.holzDunkel, y0: B + 1.38 });
    tafel(b, name, 0, B + 2.7, 0.6, 1.9, 0.26, W.tuch);
    waescheleine(b, 0.75, 1.0, 0, 1.0, B + 1.38, 0.72);
    schaukelstuhl(b, -0.95, B + 1.38, 0.95, 0.3);
    haengelampe(b, -0.6, B + 1.29, 1.15);
    b.teil(kasten(0.7, 0.05, 0.2, 0.01), W.holz, 0.95, B + 0.38, 0.66);
    for (const s of [-1, 1]) b.teil(quader(0.05, 0.28, 0.18), W.holz, 0.95 + s * 0.28, B + 0.24, 0.66);
    fass(b, -1.9, B, 1.0);
    feigenkaktus(b, 2.05, 1.5, 0.8);
    rauch = H.rauch;
    hoehe = 3.9;
  } else if (art === 3) {
    // Rote Scheune mit Mansarddach, Heuboden-Aufzug und Windrad
    const w = 2.4;
    const d = 2.3;
    const zm = -0.6;
    const zv = zm + d / 2;
    bretterhaus(b, w, 1.5, d, W.rot, { z: zm, latten: true });
    // Mansarddach: unten steil, oben flach (First von vorn nach hinten)
    for (const s of [-1, 1]) {
      b.teil(kasten(0.74, 0.07, d + 0.3, 0.015), W.schindel, s * (w / 2 - 0.2), B + 1.82, zm, { rz: -s * 1.05, name: 'dach' });
      b.teil(kasten(0.86, 0.07, d + 0.3, 0.015), dunkler(W.schindel, 0.07), s * 0.4, B + 2.3, zm, { rz: -s * 0.42, name: 'dach2' });
      b.teil(giebel(w, 0.95, 0.06), W.rot, 0, B + 1.5, zm + s * (d / 2 - 0.04));
      b.teil(kasten(w * 0.66, 0.6, 0.06, 0.01), W.rot, 0, B + 1.8, zm + s * (d / 2 - 0.04));
    }
    // großes Tor mit weißem Kreuz, Heuluke
    b.teil(kasten(1.1, 1.15, 0.05, 0.01), W.weiss, 0, B + 0.6, zv + 0.01);
    for (const s of [-1, 1]) {
      b.teil(kasten(0.48, 1.05, 0.04, 0.008), W.rot, s * 0.255, B + 0.57, zv + 0.03);
      for (const r of [-1, 1]) b.teil(quader(1.1, 0.05, 0.012), W.weiss, s * 0.255, B + 0.57, zv + 0.055, { rz: r * 1.14 });
    }
    b.teil(kasten(0.5, 0.5, 0.05, 0.01), W.weiss, 0, B + 1.75, zv + 0.01);
    b.teil(quader(0.4, 0.4, 0.04), W.schwarz, 0, B + 1.75, zv + 0.02);
    b.teil(kasten(0.36, 0.2, 0.2, 0.03), W.senf, 0.0, B + 1.65, zv + 0.02);
    b.teil(quader(0.07, 0.07, 0.6), W.holzDunkel, 0, B + 2.28, zv + 0.25);
    pendelnd(b, 0, B + 2.24, zv + 0.48, (u) => {
      u.teil(quader(0.012, 0.9, 0.012), W.tuch, 0, -0.45, 0, { keinSchatten: true });
      u.teil(kasten(0.4, 0.26, 0.28, 0.03), W.senf, 0, -1.03, 0);
    }, { winkel: 0.07, tempo: 1.2 });
    for (const s of [-1, 1]) hausfenster(b, s * (w / 2 + 0.003), B + 0.85, zm, (s * PI) / 2, { w: 0.34, h: 0.4 });
    schaedel(b, 0, B + 1.3, zv + 0.06, 0, 1.2);
    ballen(b, -1.75, B, 0.9, 0.3);
    ballen(b, -1.7, B + 0.3, 0.92, -0.1, 0.9);
    ballen(b, -1.85, B, 0.45, 1.4);
    b.teil(quader(0.025, 0.95, 0.025), W.holzHell, -1.38, B + 0.46, 0.75, { rz: -0.25 });
    windrad(b, 1.8, B, 0.2, 2.5, 0.4, 0.42);
    trog(b, 1.75, 1.2, 0.2, 0.6);
    kleintier(b, 0.9, 1.3, 'huhn', W.weiss, { y0: B, ry: 2.5, zweit: W.tuch });
    namensschild(b, name, -0.75, 1.62, 0.08);
    rauch = ofenrohr(b, -0.75, B + 2.25, zm - 0.6, 0.6);
    hoehe = 3.6;
  } else {
    // Lehmhaus (Adobe): runde Kanten, Dachbalken, Leiter aufs Dach, Chili-Zöpfe, Backofen
    const lehm = W.felsHell;
    const zm = -0.6;
    b.teil(kasten(2.7, 1.5, 2.1, 0.14), lehm, -0.1, B + 0.75, zm);
    b.teil(kasten(1.4, 1.0, 1.5, 0.14), lehm, -0.7, B + 1.9, zm - 0.25);
    b.teil(kasten(2.4, 0.05, 1.8, 0.01), W.fels, -0.1, B + 1.47, zm, { name: 'dach' });
    b.teil(kasten(1.15, 0.05, 1.25, 0.01), W.fels, -0.7, B + 2.38, zm - 0.25, { name: 'dach' });
    for (let i = 0; i < 7; i++) b.teil(zylinder(0.045, 0.045, 0.3, 6), W.holzDunkel, -1.2 + i * 0.37, B + 1.28, zm + 1.1, { rx: PI / 2 });
    for (let i = 0; i < 4; i++) b.teil(zylinder(0.04, 0.04, 0.3, 6), W.holzDunkel, -1.2 + i * 0.33, B + 2.2, zm + 0.55, { rx: PI / 2 });
    const zv = zm + 1.05;
    holztuer(b, 0.1, zv, 0, { farbe: W.blau, w: 0.46, h: 0.88 });
    for (const fx of [-0.85, 0.9]) fenster(b, fx, B + 0.85, zv, 0, { w: 0.32, h: 0.36, rahmen: W.blau, kreuz: true, bank: true });
    fenster(b, -0.7, B + 1.95, zm + 0.5, 0, { w: 0.28, h: 0.3, rahmen: W.blau, kreuz: true });
    for (const s of [-1, 1]) fenster(b, -0.1 + s * 1.35, B + 0.85, zm, (s * PI) / 2, { w: 0.3, h: 0.34, rahmen: W.blau });
    // Leiter aufs Dach
    for (const s of [-1, 1]) b.teil(quader(0.035, 1.75, 0.035), W.holzHell, 0.85 + s * 0.15, B + 0.82, zv + 0.22, { rx: -0.2 });
    for (let i = 0; i < 6; i++) b.teil(quader(0.3, 0.03, 0.03), W.holzHell, 0.85, B + 0.2 + i * 0.27, zv + 0.36 - i * 0.055);
    // Chili-Zöpfe pendeln neben der Tür
    for (const dx of [-0.26, 0.46])
      pendelnd(b, 0.1 + dx, B + 1.15, zv + 0.09, (u) => {
        for (let i = 0; i < 5; i++) u.teil(kugel(0.04, 5, 4), W.rot, (i % 2) * 0.03 - 0.015, -0.04 - i * 0.06, 0, { sy: 1.3, keinSchatten: true });
      }, { winkel: 0.1, tempo: 1.5 });
    // Backofen (Horno) raucht, Tonkrüge
    b.teil(halbkugel(0.32, 12), lehm, 1.75, B, 0.95, { sy: 1.1 });
    b.teil(zylinder(0.1, 0.1, 0.05, 8), W.schwarz, 1.75, B + 0.14, 1.26, { rx: PI / 2 });
    rauch = V(1.75, B + 0.45, 0.95);
    for (const [px, pz, s] of [[-1.75, 1.0, 1], [-1.5, 1.2, 0.7], [-1.95, 1.3, 0.8]] as const) {
      b.teil(kugel(0.13 * s, 7, 5), W.ziegel, px, B + 0.12 * s, pz);
      b.teil(zylinder(0.07 * s, 0.05 * s, 0.08 * s, 7), W.ziegel, px, B + 0.25 * s, pz);
    }
    b.teil(kasten(0.6, 0.012, 0.9, 0.004), W.rot, 0.1, B + 0.008, zv + 0.55);
    for (const dz of [-0.25, 0, 0.25]) b.teil(quader(0.6, 0.014, 0.06), W.senf, 0.1, B + 0.009, zv + 0.55 + dz);
    namensschild(b, name, -0.95, 1.62, 0.06);
    saguaro(b, 2.05, -0.2, 1.0, B, 0.3);
    feigenkaktus(b, 1.3, 1.55, 0.8, B, 0.5);
    hoehe = 3.1;
  }
  return { rauch: [rauch], hoehe };
};

/** Baustelle: Ständerwerk eines neuen Hauses, Sägebock, Bretterstapel, Flaschenzug – „IM BAU“ */
const baustelle: Bauer = (b) => {
  platz(b, W.sand);
  const w = 2.8;
  const d = 2.0;
  const zm = -0.6;
  const st = W.holzHell;
  // Schwellen, Ständer, Rähm
  for (const s of [-1, 1]) {
    for (const yy of [0.05, 1.55]) {
      b.teil(quader(w, 0.09, 0.09), st, 0, B + yy, zm + s * d / 2);
      b.teil(quader(0.09, 0.09, d), st, s * w / 2, B + yy, zm);
    }
    for (let i = 0; i <= 6; i++) b.teil(quader(0.07, 1.5, 0.07), st, -w / 2 + (i * w) / 6, B + 0.8, zm + s * d / 2);
    for (let i = 1; i < 4; i++) b.teil(quader(0.07, 1.5, 0.07), st, s * w / 2, B + 0.8, zm - d / 2 + (i * d) / 4);
    b.teil(quader(1.2, 0.06, 0.06), st, s * 0.9, B + 0.8, zm + d / 2, { rz: s * 0.9 });
  }
  // Sparren erst auf der linken Hälfte, dort auch schon Bretter
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) b.teil(quader(0.06, 0.06, 1.3), st, -w / 2 + 0.05 + i * 0.42, B + 1.95, zm + s * 0.5, { rx: s * 0.72 });
  b.teil(quader(1.4, 0.07, 0.07), st, -w / 2 + 0.68, B + 2.36, zm);
  for (let i = 0; i < 5; i++) b.teil(quader(0.03, 0.17, d * 0.62), W.holz, -w / 2 - 0.04, B + 0.2 + i * 0.19, zm - d * 0.19);
  // Scheinfassade im Rohbau
  for (const s of [-1, 0, 1]) b.teil(quader(0.07, 2.4, 0.07), st, s * (w / 2), B + 1.2, zm + d / 2 + 0.1);
  b.teil(quader(w + 0.1, 0.08, 0.08), st, 0, B + 2.4, zm + d / 2 + 0.1);
  // Gerüst mit Bohle, Leiter
  for (const s of [-1, 1]) {
    b.teil(quader(0.05, 1.2, 0.05), W.holz, 1.75, B + 0.6, 0.2 + s * 0.5);
    b.teil(quader(0.05, 1.2, 0.05), W.holz, 2.1, B + 0.6, 0.2 + s * 0.5);
    b.teil(quader(0.45, 0.04, 0.04), W.holz, 1.92, B + 1.0, 0.2 + s * 0.5);
  }
  b.teil(kasten(0.4, 0.04, 1.3, 0.008), W.holzHell, 1.92, B + 1.04, 0.2);
  for (const s of [-1, 1]) b.teil(quader(0.035, 1.8, 0.035), W.holz, 0.7 + s * 0.15, B + 0.85, zm + d / 2 + 0.4, { rx: -0.3 });
  for (let i = 0; i < 6; i++) b.teil(quader(0.3, 0.03, 0.03), W.holz, 0.7, B + 0.2 + i * 0.27, zm + d / 2 + 0.62 - i * 0.083);
  // Sägebock mit Brett und Säge, Bretterstapel, Nagelfass
  b.mit(-1.3, B, 1.15, 0.25, () => {
    for (const s of [-1, 1]) {
      for (const r of [-1, 1]) b.teil(quader(0.04, 0.5, 0.04), W.holz, s * 0.4, 0.23, r * 0.1, { rx: r * 0.35 });
      b.teil(quader(0.05, 0.05, 0.4), W.holz, s * 0.4, 0.44, 0);
    }
    b.teil(kasten(1.3, 0.04, 0.2, 0.008), W.holzHell, 0.1, 0.49, 0);
    b.lebendig(0.3, 0.6, 0, (u) => {
      u.teil(kasten(0.4, 0.1, 0.012, 0.003), W.blech, 0, 0, 0, { rz: 0.5, ...METALL });
      u.teil(kasten(0.1, 0.1, 0.03, 0.02), W.holzDunkel, 0.2, 0.11, 0);
    }, (obj, t) => {
      const an = Math.max(0, Math.sin(t * 0.5));
      obj.position.x = Math.sin(t * 7) * 0.09 * an;
      obj.position.y = -Math.sin(t * 7) * 0.05 * an;
    });
  });
  for (let r = 0; r < 4; r++) b.teil(kasten(1.4, 0.05, 0.5 - r * 0.02, 0.008), r % 2 ? W.holz : W.holzHell, 0.2, B + 0.03 + r * 0.052, 1.45, { ry: r * 0.03 });
  fass(b, 1.45, B, 1.35, 0.8);
  b.teil(kugel(0.3, 7, 5), W.sandDunkel, -1.95, B + 0.05, 0.3, { sy: 0.45 });
  b.teil(quader(0.03, 0.8, 0.03), W.holzDunkel, -1.85, B + 0.42, 0.35, { rz: 0.3 });
  // Flaschenzug: der Balken pendelt
  b.teil(quader(0.07, 0.07, 0.9), st, 0.9, B + 2.44, zm + d / 2 + 0.45);
  pendelnd(b, 0.9, B + 2.4, zm + d / 2 + 0.82, (u) => {
    u.teil(quader(0.012, 1.1, 0.012), W.tuch, 0, -0.55, 0, { keinSchatten: true });
    u.teil(quader(0.9, 0.08, 0.08), W.holzHell, 0, -1.14, 0);
  }, { winkel: 0.08, tempo: 1.1 });
  // Absperrseil mit Schild und roter Fahne
  for (const s of [-1, 1]) b.teil(quader(0.05, 0.6, 0.05), W.holzDunkel, s * 0.6, B + 0.3, 1.72);
  schild(b, 'IM BAU', 0, B + 0.45, 1.74, 0, 0.9, 0.24, { grund: W.senf, schrift: SCHRIFT, rahmen: W.holzDunkel });
  fahne(b, -w / 2, B + 2.4, zm + d / 2 + 0.1, 0.5, W.rot, { w: 0.28, hh: 0.18 });
  steine(b, 2.05, 1.6);
  return { rauch: [], hoehe: 2.9 };
};

const gebaeude: Record<GebaeudeArt, Bauer> = { rathaus, uni, bibliothek, post, marktplatz, corpshaus, bank, boerse, einkaufsladen, kirchturm, codehaus, atelier, hafen, schachhaus, haus, baustelle };

// ---- Deko -----------------------------------------------------------------------------------------------

/** fester Zufall aus dem Ort (Deko sieht auf allen Geräten gleich aus) */
function ortsZufall(x: number, z: number) {
  let s = Math.abs(Math.round(x * 8) * 73856093 + Math.round(z * 8) * 19349663) % 2147483646 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const deko: Record<DekoArt, DekoBauer> = {
  // Hütte am Stadtrand (2 × 2 Felder): Bretterbude mit Scheinfassade, Blockhütte oder Goldgräberzelt
  haeuschen: (b, x, z, ry) => {
    const rnd = ortsZufall(x, z);
    const art = Math.floor(rnd() * 4);
    const f = [W.gruen, W.blau, W.senf, W.rot, W.holzGrau, W.holzHell][Math.floor(rnd() * 6)]!;
    b.mit(x, 0.02 - B, z, ry, () => {
      b.teil(kasten(2.2, 0.03, 2.2, 0.01), W.sandDunkel, 0, B + 0.005, 0);
      if (art === 0 || art === 3) {
        // Bretterbude mit kleiner Scheinfassade und Vordach
        const w = 1.55 + rnd() * 0.2;
        bretterhaus(b, w, 1.15, 1.3, f, { z: -0.25 });
        dachLaengs(b, 0, -0.28, w, 1.25, 0.4, B + 1.15, W.schindel, f, 0.1);
        fassade(b, 0, 0.4, w + 0.1, 1.15 + (art === 3 ? 0.55 : 0.45), f, { form: art === 3 ? 'stufe' : 'gerade' });
        holztuer(b, -0.3, 0.49, 0, { w: 0.4, h: 0.8, farbe: W.holzDunkel });
        hausfenster(b, 0.35, B + 0.72, 0.49, 0, { w: 0.3, h: 0.36 });
        for (const s of [-1, 1]) {
          b.teil(quader(0.05, 0.95, 0.05), W.weiss, s * (w / 2 - 0.05), B + 0.47, 0.92);
          hausfenster(b, s * (w / 2 + 0.003), B + 0.7, -0.25, (s * PI) / 2, { w: 0.28, h: 0.34 });
        }
        for (let i = 0; i < 2; i++) b.teil(kasten(w + 0.14, 0.04, 0.3, 0.01), i ? dunkler(W.schindel, 0.07) : W.schindel, 0, B + 1.08 - i * 0.07, 0.6 + i * 0.26, { rx: 0.26 });
        b.teil(kasten(w, 0.06, 0.5, 0.01), W.holzHell, 0, B + 0.03, 0.72);
        ofenrohr(b, w * 0.25, B + 1.3, -0.5, 0.5);
        fass(b, w / 2 - 0.25, B + 0.06, 0.72, 0.75);
      } else if (art === 1) {
        // Blockhütte
        b.teil(kasten(1.5, 1.05, 1.2, 0.01), W.holzDunkel, 0, B + 0.52, -0.2);
        for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
          b.teil(zylinder(0.09, 0.09, 1.85, 6), i % 2 ? W.holz : W.holzHell, 0, B + 0.09 + i * 0.175, -0.2 + s * 0.62, { rz: PI / 2 });
          b.teil(zylinder(0.09, 0.09, 1.55, 6), i % 2 ? W.holzHell : W.holz, s * 0.78, B + 0.175 + i * 0.175, -0.2, { rx: PI / 2 });
        }
        dachQuer(b, 0, -0.1, 1.75, 1.6, 0.7, B + 1.12, W.schindel, W.holz, 0.14);
        holztuer(b, -0.25, 0.5, 0, { w: 0.4, h: 0.8, farbe: W.holzDunkel });
        hausfenster(b, 0.38, B + 0.7, 0.5, 0, { w: 0.28, h: 0.32 });
        for (let i = 0; i < 6; i++) b.teil(kasten(0.36 - i * 0.01, 0.3, 0.32, 0.05), i % 2 ? W.fels : W.felsHell, 0.98, B + 0.15 + i * 0.29, -0.3);
        for (let i = 0; i < 3; i++) b.teil(zylinder(0.07, 0.07, 0.45, 6), W.holz, -0.75 + i * 0.14, B + 0.07, 0.78, { rx: PI / 2 });
      } else {
        // Goldgräberzelt mit Feuerstelle, Pfanne und Spitzhacke
        b.teil(giebel(1.5, 1.05, 1.5), W.tuch, 0, B, -0.2);
        b.teil(giebel(0.5, 0.7, 0.02), W.schwarz, 0, B, 0.56);
        for (const s of [-1, 1]) b.teil(zylinder(0.025, 0.03, 1.25, 5), W.holzDunkel, 0, B + 0.62, -0.2 + s * 0.76);
        b.teil(zylinder(0.02, 0.02, 1.7, 5), W.holzDunkel, 0, B + 1.08, -0.2, { rx: PI / 2 });
        for (const s of [-1, 1]) for (const dz of [-0.6, 0.2]) b.teil(quader(0.012, 0.5, 0.012), W.tuch, s * 0.88, B + 0.2, dz, { rz: s * 0.9 });
        for (let i = 0; i < 6; i++) b.teil(ikosaeder(0.06, 0), W.fels, 0.7 + Math.sin(i) * 0.16, B + 0.03, 0.85 + Math.cos(i) * 0.16, { flach: true });
        b.teil(kegel(0.07, 0.16, 5), W.licht, 0.7, B + 0.1, 0.85, { leuchten: '#ff7a1a' });
        b.licht(0.7, B + 0.2, 0.85, 1.4);
        b.teil(zylinder(0.14, 0.1, 0.03, 10), W.eisen, -0.65, B + 0.03, 0.85);
        b.teil(quader(0.03, 0.6, 0.03), W.holz, -0.85, B + 0.3, 0.5, { rz: 0.35 });
        b.teil(kasten(0.34, 0.035, 0.035, 0.01), W.eisen, -0.95, B + 0.58, 0.5, { rz: 0.35 });
        kiste(b, 0.75, B, 0.2, 0.8, 0.4);
      }
    });
  },
  // knorriger Präriebaum (Pappel/Mesquite) mit lichter Krone
  baum: (b, x, z, _ry, rnd) => {
    b.mit(x, 0, z, rnd() * 6, () => {
      b.teil(zylinder(0.07, 0.13, 0.75, 6), W.holzDunkel, 0, 0.37, 0, { rz: 0.1 });
      b.teil(zylinder(0.04, 0.07, 0.55, 5), W.holzDunkel, 0.2, 0.9, 0, { rz: -0.7 });
      b.teil(zylinder(0.04, 0.06, 0.5, 5), W.holzDunkel, -0.18, 0.92, 0.05, { rz: 0.6 });
      for (const [px, py, pz, r] of [[0.38, 1.2, 0, 0.36], [-0.3, 1.25, 0.08, 0.34], [0.02, 1.48, -0.1, 0.38], [0.1, 1.15, 0.3, 0.26]] as const) b.teil(ikosaeder(r, 0), rnd() < 0.5 ? W.salbei : W.kaktus, px, py, pz, { flach: true, sy: 0.62 });
    }, 0.9 + rnd() * 0.35);
  },
  // großer Säulenkaktus
  tanne: (b, x, z, _ry, rnd) => saguaro(b, x, z, 1.25 + rnd() * 0.5, 0, rnd() * 6),
  // Salbeibüsche
  busch: (b, x, z, _ry, rnd) => {
    for (let i = 0; i < 3; i++) gestruepp(b, x + (rnd() - 0.5) * 0.45, z + (rnd() - 0.5) * 0.45, 1.1 + rnd() * 0.5, 0);
  },
  // Wüstenbeet im Holzrahmen: Feigenkaktus, Agave, gelbe Blüten
  blumen: (b, x, z, ry, rnd) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(1.0, 0.07, 1.0, 0.015), W.sandDunkel, 0, 0.035, 0);
      for (const s of [-1, 1]) {
        b.teil(quader(1.05, 0.12, 0.04), W.holzGrau, 0, 0.07, s * 0.5);
        b.teil(quader(0.04, 0.12, 1.05), W.holzGrau, s * 0.5, 0.07, 0);
      }
      feigenkaktus(b, -0.22, -0.2, 0.75, 0.06, rnd() * 3);
      for (let i = 0; i < 6; i++) b.teil(kegel(0.035, 0.26, 4), W.salbei, 0.25 + Math.sin(i * 1.05) * 0.07, 0.17, 0.2 + Math.cos(i * 1.05) * 0.07, { rz: -Math.sin(i * 1.05) * 0.6, rx: Math.cos(i * 1.05) * 0.6, flach: true });
      for (let i = 0; i < 6; i++) {
        const px = (rnd() - 0.5) * 0.8;
        const pz = (rnd() - 0.5) * 0.8;
        b.teil(zylinder(0.008, 0.008, 0.12, 4), W.kaktus, px, 0.12, pz);
        b.teil(kugel(0.035, 5, 4), i % 3 ? W.senf : W.rot, px, 0.19, pz);
      }
    }),
  // Laternenpfahl: die Petroleumlampe pendelt am Ausleger
  laterne: (b, x, z, ry) => lampenpfahl(b, x, z, 0, 1.3, ry),
  // Bank aus Brettern mit Lehne, ein Hut liegt darauf
  bank: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(0.92, 0.05, 0.3, 0.012), W.holz, 0, 0.3, 0);
      for (const yy of [0.46, 0.58]) b.teil(kasten(0.92, 0.09, 0.03, 0.008), W.holz, 0, yy, -0.15);
      for (const s of [-1, 1]) {
        b.teil(quader(0.05, 0.64, 0.05), W.holzDunkel, s * 0.38, 0.32, -0.15);
        b.teil(quader(0.05, 0.3, 0.05), W.holzDunkel, s * 0.38, 0.15, 0.1);
      }
      b.teil(zylinder(0.11, 0.11, 0.012, 10), W.holzHell, 0.22, 0.332, 0.02);
      b.teil(zylinder(0.055, 0.065, 0.07, 8), W.holzHell, 0.22, 0.37, 0.02);
    }),
  // Schwengelpumpe auf Bohlen mit Trog und Eimer: der Schwengel geht
  brunnen: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(0.9, 0.07, 0.8, 0.012), W.holzGrau, 0, 0.035, 0);
      for (let i = 1; i < 5; i++) linie(b, quader(0.016, 0.012, 0.78), -0.45 + i * 0.18, 0.07, 0);
      b.teil(zylinder(0.055, 0.07, 0.75, 8), W.gruen, -0.15, 0.44, -0.1);
      b.teil(zylinder(0.075, 0.055, 0.1, 8), W.gruen, -0.15, 0.85, -0.1);
      b.teil(quader(0.22, 0.05, 0.05), W.gruen, -0.02, 0.62, -0.1);
      pendelnd(b, -0.15, 0.87, -0.1, (u) => u.teil(quader(0.5, 0.035, 0.035), W.eisen, -0.2, 0.02, 0, { rz: -0.35 }), { winkel: 0.28, tempo: 2.2 });
      b.teil(kasten(0.34, 0.2, 0.5, 0.02), W.holzDunkel, 0.2, 0.17, -0.02);
      b.teil(quader(0.28, 0.02, 0.44), W.wasser, 0.2, 0.265, -0.02, { glanz: true });
      b.teil(zylinder(0.016, 0.02, 0.34, 5), W.wasser, 0.08, 0.44, -0.1, { glanz: true });
      b.teil(zylinder(0.09, 0.07, 0.15, 8), W.holz, -0.28, 0.145, 0.25);
    }),
  // roter Sandstein mit Kaktus oder Schädel
  felsen: (b, x, z, _ry, rnd) =>
    b.mit(x, 0, z, rnd() * 6, () => {
      b.teil(ikosaeder(0.36, 0), W.fels, 0, 0.2, 0, { flach: true, sy: 0.8 });
      b.teil(ikosaeder(0.24, 0), W.felsDunkel, 0.3, 0.12, 0.14, { flach: true, sy: 0.8 });
      b.teil(ikosaeder(0.17, 0), W.felsHell, -0.27, 0.09, 0.18, { flach: true });
      b.teil(kasten(0.3, 0.1, 0.26, 0.03), W.felsHell, 0.02, 0.46, 0, { ry: 0.4, flach: true });
      if (rnd() < 0.5) schaedel(b, -0.05, 0.02, 0.42, 0.4, 0.8);
      else gestruepp(b, 0.05, 0.42, 0.8, 0);
    }, 1 + rnd() * 0.35),
  // Kaktushecke: Feigenkakteen in einer Reihe
  hecke: (b, x, z, ry, rnd) =>
    b.mit(x, 0, z, ry, () => {
      for (let i = 0; i < 4; i++) feigenkaktus(b, -0.46 + i * 0.31, (rnd() - 0.5) * 0.08, 0.95 + rnd() * 0.3, 0, (rnd() - 0.5) * 0.8);
      b.teil(kasten(FELD * 0.98, 0.05, 0.3, 0.02), W.sandDunkel, 0, 0.025, 0);
    }),
  // Plumpsklo mit Mond in der Tür
  schuppen: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      bretterhaus(b, 0.7, 1.15, 0.7, W.holzGrau, { y0: 0, latten: true, ecke: false });
      for (let i = 0; i < 2; i++) b.teil(kasten(0.9, 0.04, 0.48, 0.01), i ? dunkler(W.schindel, 0.07) : W.schindel, 0, 1.3 - i * 0.1, -0.22 + i * 0.44, { rx: 0.22 });
      b.teil(quader(0.44, 0.95, 0.02), W.holz, 0, 0.52, 0.355);
      b.teil(quader(0.4, 0.04, 0.012), W.holzDunkel, 0, 0.3, 0.368);
      b.teil(quader(0.4, 0.04, 0.012), W.holzDunkel, 0, 0.8, 0.368);
      b.teil(kugel(0.06, 8, 5), W.schwarz, 0, 0.62, 0.366, { sz: 0.1 });
      b.teil(kugel(0.05, 8, 5), W.holz, 0.035, 0.635, 0.369, { sz: 0.1 });
      b.teil(quader(0.03, 0.7, 0.03), W.holzHell, 0.48, 0.34, 0.2, { rz: -0.2 });
      b.teil(kasten(0.16, 0.2, 0.012, 0.004), W.eisen, 0.55, 0.72, 0.2, { rz: -0.2 });
    }),
  // Koppelzaun
  zaun: (b, x, z, ry) => koppel(b, x, z, ry, FELD - 0.1, 0),
  // niedrige Lehmmauer mit Ziegelkrone
  mauer: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(FELD, 0.62, 0.34, 0.1), W.felsHell, 0, 0.31, 0);
      for (let i = -2; i <= 2; i++) b.teil(kasten(0.23, 0.07, 0.4, 0.02), i % 2 ? W.ziegel : W.fels, i * 0.25, 0.65, 0);
    }),
  // Briefkasten auf dem Pfahl mit rotem Fähnchen
  briefkasten: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(quader(0.07, 0.8, 0.07), W.holzDunkel, 0, 0.4, 0);
      b.teil(quader(0.24, 0.04, 0.04), W.holzDunkel, 0.06, 0.62, 0, { rz: 0.78 });
      b.teil(kasten(0.2, 0.16, 0.36, 0.02), W.blech, 0, 0.88, 0.04, METALL);
      b.teil(zylinder(0.1, 0.1, 0.36, 10), W.blech, 0, 0.96, 0.04, { rx: PI / 2, ...METALL });
      b.teil(quader(0.012, 0.18, 0.03), W.rot, 0.11, 1.0, 0.1);
      b.teil(quader(0.012, 0.07, 0.1), W.rot, 0.11, 1.07, 0.14);
      b.teil(quader(0.14, 0.09, 0.012), W.weiss, 0, 0.92, 0.225);
    }),
  // halbes Fass als Pflanzkübel mit Kaktus
  kuebel: (b, x, z, _ry, rnd) => {
    b.teil(zylinder(0.2, 0.17, 0.24, 9), W.holz, x, 0.12, z);
    for (const yy of [0.05, 0.2]) b.teil(zylinder(0.205, 0.195, 0.025, 9), W.eisen, x, yy, z);
    if (rnd() < 0.5) saguaro(b, x, z, 0.5, 0.2, rnd() * 6);
    else {
      b.teil(kugel(0.14, 8, 6), W.kaktus, x, 0.3, z, { flach: true, sy: 0.9 });
      b.teil(kugel(0.04, 6, 4), W.rot, x + 0.02, 0.44, z + 0.02);
    }
  },
  // Brennholz mit Hackklotz und Axt
  holzstapel: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      for (const s of [-1, 1]) b.teil(quader(0.05, 0.62, 0.05), W.holzDunkel, s * 0.42 - 0.08, 0.31, 0);
      for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) b.teil(zylinder(0.085, 0.085, 0.5, 6), (r + i) % 2 ? W.holzHell : W.holz, -0.35 + i * 0.18, 0.09 + r * 0.165, 0, { rx: PI / 2 });
      b.teil(zylinder(0.13, 0.15, 0.24, 8), W.holz, 0.42, 0.12, 0.32);
      b.teil(quader(0.03, 0.4, 0.03), W.holzHell, 0.42, 0.4, 0.32, { rz: 0.45 });
      b.teil(kasten(0.14, 0.09, 0.03, 0.005), W.blech, 0.33, 0.57, 0.32, { rz: 0.45, ...METALL });
    }),
  wegweiser: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(quader(0.07, 1.35, 0.07), W.holzDunkel, 0, 0.67, 0);
      schild(b, 'SALOON →', 0.2, 1.16, 0.045, 0, 0.62, 0.18, { grund: W.tuch, schrift: SCHRIFT, rahmen: W.holzDunkel });
      schild(b, '← GOLDMINE', -0.2, 0.9, 0.045, 0, 0.66, 0.18, { grund: W.tuch, schrift: SCHRIFT, rahmen: W.holzDunkel });
      b.teil(kegel(0.05, 0.08, 4), W.holzDunkel, 0, 1.38, 0);
    }),
  // weiße Bienenkästen auf dem Gestell
  bienenstock: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(0.6, 0.05, 0.5, 0.01), W.holz, 0, 0.26, 0);
      for (const [sx, sz] of [[-0.24, -0.2], [0.24, -0.2], [-0.24, 0.2], [0.24, 0.2]] as const) b.teil(quader(0.05, 0.26, 0.05), W.holzDunkel, sx, 0.13, sz);
      for (let i = 0; i < 3; i++) b.teil(kasten(0.4, 0.16, 0.4, 0.012), i === 1 ? W.senf : W.weiss, 0, 0.37 + i * 0.165, 0);
      b.teil(kasten(0.48, 0.05, 0.48, 0.015), W.blech, 0, 0.85, 0, METALL);
      b.teil(quader(0.14, 0.025, 0.012), W.schwarz, 0, 0.32, 0.202);
    }),
  // Wasserloch mit Schilf, Steinen und Schädel
  teich: (b, x, z, _ry, rnd) => {
    b.teil(zylinder(0.56, 0.6, 0.05, 12), W.sandDunkel, x, 0.025, z);
    b.teil(zylinder(0.46, 0.46, 0.02, 12), W.wasser, x, 0.052, z, { glanz: true });
    for (let i = 0; i < 4; i++) b.teil(ikosaeder(0.08 + rnd() * 0.05, 0), i % 2 ? W.fels : W.felsHell, x + Math.sin(i * 1.7 + 0.5) * 0.5, 0.05, z + Math.cos(i * 1.7 + 0.5) * 0.5, { flach: true });
    for (let i = 0; i < 4; i++) {
      b.teil(zylinder(0.012, 0.016, 0.5, 4), W.salbei, x - 0.4 + i * 0.06, 0.27, z + 0.26 + (i % 2) * 0.05);
      b.teil(zylinder(0.028, 0.028, 0.12, 5), W.holzDunkel, x - 0.4 + i * 0.06, 0.5, z + 0.26 + (i % 2) * 0.05);
    }
    schaedel(b, x + 0.4, 0.03, z - 0.35, 2.2, 0.75);
  },
  // Kugelkakteen mit Blüten und ein paar Wüstenpilze
  pilze: (b, x, z, _ry, rnd) => {
    for (let i = 0; i < 4; i++) {
      const px = x + (rnd() - 0.5) * 0.6;
      const pz = z + (rnd() - 0.5) * 0.6;
      const s = 0.7 + rnd() * 0.7;
      if (i < 2) {
        b.teil(kugel(0.12 * s, 8, 6), W.kaktus, px, 0.09 * s, pz, { flach: true, sy: 0.85 });
        b.teil(kugel(0.035 * s, 6, 4), i ? W.senf : W.rot, px, 0.2 * s, pz);
      } else {
        b.teil(zylinder(0.025 * s, 0.035 * s, 0.12 * s, 6), W.tuch, px, 0.06 * s, pz);
        b.teil(halbkugel(0.08 * s, 8), i === 2 ? W.ziegel : W.holz, px, 0.11 * s, pz);
      }
    }
  },
  // gestapelte Heuballen mit Forke
  heuballen: (b, x, z, ry, rnd) =>
    b.mit(x, 0, z, ry, () => {
      ballen(b, -0.2, 0, 0.1, 0.1);
      ballen(b, 0.32, 0, -0.12, 0.25, 0.95);
      ballen(b, 0.02, 0.3, 0, -0.15, 0.9);
      b.teil(quader(0.025, 0.95, 0.025), W.holzHell, -0.5, 0.45, 0.3, { rz: 0.3 + rnd() * 0.1 });
    }),
};

// ---- Figuren --------------------------------------------------------------------------------------------

type T = Parameters<NonNullable<Kostuem['extras']>>[1];
const HAUT = '#f0c39a';
const HAAR = { braun: '#5c3b22', schwarz: '#2a2420', grau: '#d8d2c4', blond: '#d9b45a', rot: '#a8542a' };
const LEDER = '#7a4f2c';
const HUT_HELL = '#d9bf8a';

/** Cowboyhut: Krempe an den Seiten hochgebogen, Krone mit Kniff und Hutband */
function hut(teil: T, kopf: THREE.Object3D, farbe: string, o: { band?: string; krempe?: number; hoch?: number } = {}) {
  const kr = o.krempe ?? 0.29;
  const hoch = o.hoch ?? 0.17;
  teil(kopf, zylinder(kr, kr, 0.022, 14), farbe, 0, 0.1, 0).scale.z = 1.12;
  for (const s of [-1, 1]) teil(kopf, kasten(0.09, 0.022, kr * 1.5, 0.008), farbe, s * (kr - 0.02), 0.125, 0, { rz: s * 0.7 });
  teil(kopf, zylinder(0.125, 0.165, hoch, 12), farbe, 0, 0.11 + hoch / 2, 0);
  teil(kopf, kasten(0.2, 0.04, 0.12, 0.02), farbe, 0, 0.11 + hoch + 0.005, 0, { rx: 0.1 });
  teil(kopf, zylinder(0.168, 0.17, 0.04, 12), o.band ?? W.schwarz, 0, 0.135, 0);
}
/** Stern an der Brust (links) */
function brustStern(teil: T, koerper: THREE.Object3D, farbe: string, r = 0.05) {
  teil(koerper, zylinder(r * 0.55, r * 0.55, 0.014, 5), farbe, 0.085, 0.64, 0.116, { rx: PI / 2, metall: true });
  for (let i = 0; i < 5; i++) {
    const a = (i * PI * 2) / 5;
    teil(koerper, kegel(r * 0.3, r * 0.6, 3), farbe, 0.085 + Math.sin(a) * r * 0.62, 0.64 + Math.cos(a) * r * 0.62, 0.116, { rz: -a, metall: true }).scale.z = 0.2;
  }
}
/** Gürtel mit Schnalle */
function guertel(teil: T, koerper: THREE.Object3D, farbe = LEDER, schnalle = W.messing) {
  teil(koerper, kasten(0.335, 0.05, 0.235, 0.02), farbe, 0, 0.4, 0);
  teil(koerper, kasten(0.07, 0.055, 0.02, 0.008), schnalle, 0, 0.4, 0.115, { metall: true });
}
/** Halstuch mit Zipfel */
function halstuch(teil: T, koerper: THREE.Object3D, farbe: string) {
  teil(koerper, kasten(0.27, 0.06, 0.21, 0.03), farbe, 0, 0.745, 0);
  teil(koerper, kegel(0.075, 0.11, 3), farbe, 0, 0.68, 0.112, { rz: PI }).scale.z = 0.25;
}
/** Weste: etwas größer als der Rumpf, vorn offen (Hemd schaut durch) */
function weste(teil: T, koerper: THREE.Object3D, farbe: string, hemd: string) {
  teil(koerper, kasten(0.335, 0.33, 0.235, 0.085), farbe, 0, 0.545, 0);
  teil(koerper, quader(0.085, 0.27, 0.012), hemd, 0, 0.56, 0.114);
  for (const y of [0.48, 0.56, 0.64]) teil(koerper, kugel(0.012, 5, 4), W.messing, 0, y, 0.122, { metall: true });
}
/** Schnurrbart */
function schnauzer(teil: T, kopf: THREE.Object3D, farbe: string, haengend = true) {
  teil(kopf, kasten(0.13, 0.03, 0.03, 0.01), farbe, 0, -0.04, 0.16);
  if (haengend) for (const s of [-1, 1]) teil(kopf, kasten(0.03, 0.07, 0.03, 0.01), farbe, s * 0.07, -0.07, 0.15);
}
function augenbrauen(teil: T, kopf: THREE.Object3D, farbe: string, schraeg = 0.15) {
  for (const s of [-1, 1]) teil(kopf, quader(0.055, 0.014, 0.012), farbe, s * 0.06, 0.075, 0.156, { rz: -s * schraeg });
}
/** Rock: verdeckt die Beine bis kurz über den Schuhen */
function rock(teil: T, koerper: THREE.Object3D, farbe: string, saum?: string) {
  teil(koerper, zylinder(0.17, 0.3, 0.38, 12), farbe, 0, 0.22, 0);
  if (saum) teil(koerper, zylinder(0.305, 0.31, 0.035, 12), saum, 0, 0.045, 0);
}

/** Sheriff: heller Hut, Stern, Lederweste, rotes Halstuch, Schnauzbart, Revolvergurt, Sporen */
const sheriff = (): Kostuem => ({
  hemd: '#e6dcc4',
  hose: '#4a4038',
  schuhe: W.holzDunkel,
  haut: HAUT,
  ohneGegenstand: true,
  groesse: 1.06,
  extras: ({ koerper, kopf, beine }, teil) => {
    hut(teil, kopf, HUT_HELL, { band: W.holzDunkel, krempe: 0.31, hoch: 0.19 });
    teil(kopf, kugel(0.175, 10, 8), HAAR.braun, 0, 0.0, -0.025).scale.set(1, 0.9, 1);
    schnauzer(teil, kopf, HAAR.braun);
    augenbrauen(teil, kopf, HAAR.braun);
    weste(teil, koerper, LEDER, '#e6dcc4');
    brustStern(teil, koerper, W.messing, 0.06);
    halstuch(teil, koerper, W.rot);
    guertel(teil, koerper, W.holzDunkel);
    // Revolvergurt schräg mit Halfter, Patronen
    teil(koerper, kasten(0.345, 0.04, 0.24, 0.02), W.holzDunkel, 0, 0.36, 0, { rz: -0.12 });
    teil(koerper, kasten(0.06, 0.15, 0.09, 0.02), W.holzDunkel, 0.185, 0.29, 0.02);
    teil(koerper, kasten(0.03, 0.06, 0.05, 0.01), W.weiss, 0.19, 0.38, 0.03);
    for (let i = -2; i <= 2; i++) teil(koerper, kugel(0.01, 4, 3), W.messing, i * 0.035, 0.365 - i * 0.004, 0.122, { metall: true });
    for (const b of beine) {
      teil(b, kasten(0.125, 0.14, 0.135, 0.03), W.holzDunkel, 0, -0.25, 0);
      teil(b, kugel(0.02, 6, 4), W.messing, 0, -0.31, -0.09, { metall: true });
    }
  },
});

/** Agenten = Cowboys: Hemdfarbe nach Motor (api blau, Abo rostrot), Helfer = Hilfssheriff mit weißem Hut, Stern und Schlafrolle */
const cowboy = (o: { motor: string; helfer: boolean; gebaeude: string }): Kostuem => {
  const api = o.motor === 'api';
  const hemd = api ? '#3f6ea8' : '#c8642a';
  const tuch = api ? W.senf : W.tuch;
  const g = o.gebaeude;
  return {
    hemd,
    hose: api ? '#5a4a3a' : '#3f4f66',
    schuhe: W.holzDunkel,
    haut: HAUT,
    extras: ({ koerper, kopf, beine, arme }, teil) => {
      const melone = g === 'Bank' || g === 'Boerse';
      if (o.helfer) hut(teil, kopf, W.weiss, { band: W.messing });
      else if (melone) {
        // Kontor: Melone statt Cowboyhut
        teil(kopf, zylinder(0.2, 0.2, 0.02, 14), W.schwarz, 0, 0.1, 0);
        teil(kopf, halbkugel(0.15, 12), W.schwarz, 0, 0.11, 0);
        teil(kopf, zylinder(0.152, 0.152, 0.03, 12), W.eisen, 0, 0.125, 0);
      } else hut(teil, kopf, api ? W.holzDunkel : HUT_HELL, { band: api ? W.senf : W.rot });
      teil(kopf, kugel(0.172, 10, 8), api ? HAAR.schwarz : HAAR.blond, 0, 0.0, -0.03).scale.set(1, 0.88, 1);
      if (g === 'Uni' || g === 'Bibliothek') {
        // Brille
        for (const s of [-1, 1]) teil(kopf, torus(0.034, 0.007), W.eisen, s * 0.06, 0.03, 0.168);
        teil(kopf, quader(0.05, 0.008, 0.008), W.eisen, 0, 0.035, 0.172);
      }
      if (g === 'Codehaus') {
        // Tüftlerbrille am Hut
        for (const s of [-1, 1]) teil(kopf, zylinder(0.04, 0.04, 0.03, 8), W.messing, s * 0.055, 0.16, 0.15, { rx: PI / 2, metall: true });
      }
      weste(teil, koerper, api ? W.holzDunkel : LEDER, hemd);
      halstuch(teil, koerper, tuch);
      guertel(teil, koerper, LEDER);
      // Chaps mit Fransen, Lasso an der Hüfte
      for (const b of beine) {
        teil(b, kasten(0.125, 0.2, 0.135, 0.03), LEDER, 0, -0.14, 0);
        teil(b, quader(0.012, 0.18, 0.1), LEDER, (b.position.x > 0 ? 1 : -1) * 0.07, -0.14, 0);
      }
      teil(koerper, torus(0.075, 0.013), W.holzHell, -0.185, 0.4, 0.0, { ry: PI / 2 });
      if (g === 'Post') {
        // Posttasche am Riemen
        teil(koerper, kasten(0.14, 0.14, 0.07, 0.02), W.tuch, 0.19, 0.42, 0.02);
        teil(koerper, quader(0.03, 0.44, 0.24), W.tuch, 0.0, 0.6, 0, { rz: -0.65 });
      }
      if (o.helfer) {
        // Hilfssheriff: Silberstern, Schlafrolle auf dem Rücken, gelbe Armbinden
        brustStern(teil, koerper, W.blech, 0.055);
        teil(koerper, zylinder(0.065, 0.065, 0.36, 8), W.tuch, 0, 0.66, -0.16, { rz: PI / 2 });
        for (const s of [-1, 1]) teil(koerper, zylinder(0.068, 0.068, 0.03, 8), LEDER, s * 0.1, 0.66, -0.16, { rz: PI / 2 });
        for (const a of arme) teil(a, kasten(0.1, 0.05, 0.11, 0.02), W.senf, 0, -0.1, 0);
      }
    },
  };
};

/** Bewohner: Saloon-Dame, Goldgräber, Farmer, Kind, Schmied, Bestatter, Farmersfrau, Kartenspieler */
const bewohner = (i: number, rnd: () => number): Kostuem => {
  const typ = i % 8;
  if (typ === 0)
    return {
      hemd: W.rot,
      hose: '#2a2420',
      schuhe: W.schwarz,
      haut: HAUT,
      ohneGegenstand: true,
      extras: ({ koerper, kopf, arme }, teil) => {
        rock(teil, koerper, W.rot, W.schwarz);
        teil(koerper, zylinder(0.24, 0.26, 0.03, 12), W.schwarz, 0, 0.16, 0);
        teil(koerper, kasten(0.2, 0.04, 0.012, 0.004), W.schwarz, 0, 0.7, 0.113);
        teil(koerper, kugel(0.016, 5, 4), W.messing, 0, 0.74, 0.11, { metall: true });
        for (const a of arme) teil(a, kugel(0.075, 7, 5), W.rot, 0, -0.03, 0);
        // Hochsteckfrisur mit Feder
        teil(kopf, kugel(0.178, 10, 8), HAAR.rot, 0, 0.025, -0.03);
        teil(kopf, kugel(0.09, 8, 6), HAAR.rot, 0, 0.19, -0.04);
        teil(kopf, kegel(0.035, 0.22, 5), W.weiss, 0.1, 0.27, -0.03, { rz: -0.5 });
        teil(kopf, quader(0.07, 0.022, 0.012), W.rot, 0, -0.05, 0.166);
        // Fächer
        teil(arme[1]!, kegel(0.1, 0.16, 6), W.tuch, 0.02, -0.4, 0.08, { rz: PI }).scale.z = 0.15;
      },
    };
  if (typ === 1)
    return {
      hemd: '#b5503a',
      hose: '#4a5f7a',
      schuhe: W.holzDunkel,
      haut: '#e0b088',
      ohneGegenstand: true,
      extras: ({ koerper, kopf, arme }, teil) => {
        // Schlapphut, grauer Rauschebart
        teil(kopf, zylinder(0.27, 0.29, 0.022, 12), W.holzGrau, 0, 0.09, 0, { rx: 0.08 });
        teil(kopf, zylinder(0.09, 0.165, 0.16, 10), W.holzGrau, 0, 0.17, 0);
        teil(kopf, kasten(0.24, 0.2, 0.1, 0.05), HAAR.grau, 0, -0.12, 0.1);
        for (const s of [-1, 1]) teil(kopf, kasten(0.05, 0.16, 0.12, 0.02), HAAR.grau, s * 0.15, -0.05, 0.03);
        augenbrauen(teil, kopf, HAAR.grau, -0.2);
        // Hosenträger, Spitzhacke auf dem Rücken, Goldpfanne mit Nugget
        for (const s of [-1, 1]) teil(koerper, quader(0.035, 0.34, 0.235), W.holzDunkel, s * 0.085, 0.56, 0);
        teil(koerper, quader(0.03, 0.62, 0.03), W.holzHell, 0.04, 0.66, -0.14, { rz: 0.5 });
        teil(koerper, kasten(0.34, 0.04, 0.04, 0.012), W.eisen, -0.1, 0.92, -0.14, { rz: 0.5 });
        teil(arme[1]!, zylinder(0.1, 0.065, 0.03, 10), W.blech, 0.02, -0.34, 0.1, { rx: 0.5, metall: true });
        teil(arme[1]!, kugel(0.022, 5, 4), W.messing, 0.03, -0.32, 0.1, { metall: true });
      },
    };
  if (typ === 2)
    return {
      hemd: '#d9cdb0',
      hose: '#4f6f8f',
      schuhe: W.holzDunkel,
      haut: '#e8b98c',
      ohneGegenstand: true,
      extras: ({ koerper, kopf, arme }, teil) => {
        // Strohhut, Latzhose, Strohhalm im Mund, Heugabel
        teil(kopf, zylinder(0.3, 0.31, 0.02, 14), '#dcc06e', 0, 0.1, 0);
        teil(kopf, zylinder(0.13, 0.16, 0.12, 12), '#dcc06e', 0, 0.16, 0);
        teil(kopf, zylinder(0.162, 0.162, 0.03, 12), W.rot, 0, 0.125, 0);
        teil(kopf, quader(0.012, 0.012, 0.12), '#dcc06e', 0.03, -0.05, 0.21, { rx: 0.3 });
        teil(koerper, kasten(0.2, 0.2, 0.014, 0.005), '#4f6f8f', 0, 0.56, 0.114);
        for (const s of [-1, 1]) {
          teil(koerper, quader(0.03, 0.14, 0.012), '#4f6f8f', s * 0.08, 0.69, 0.114);
          teil(koerper, kugel(0.014, 5, 4), W.messing, s * 0.08, 0.64, 0.124, { metall: true });
        }
        teil(arme[1]!, zylinder(0.012, 0.012, 0.9, 5), W.holzHell, 0.02, -0.15, 0.08);
        for (const d of [-0.04, 0, 0.04]) teil(arme[1]!, quader(0.01, 0.14, 0.01), W.eisen, 0.02 + d, 0.36, 0.08);
        teil(arme[1]!, quader(0.1, 0.012, 0.012), W.eisen, 0.02, 0.29, 0.08);
      },
    };
  if (typ === 3) {
    const maedchen = rnd() < 0.5;
    return {
      hemd: maedchen ? W.blau : W.senf,
      hose: maedchen ? '#e6dcc4' : W.schindel,
      schuhe: W.holzDunkel,
      haut: HAUT,
      groesse: 0.66,
      ohneGegenstand: true,
      extras: ({ koerper, kopf, arme }, teil) => {
        if (maedchen) {
          rock(teil, koerper, W.blau, W.weiss);
          teil(kopf, kugel(0.178, 10, 8), HAAR.blond, 0, 0.02, -0.03);
          for (const s of [-1, 1]) {
            teil(kopf, kugel(0.06, 6, 5), HAAR.blond, s * 0.19, -0.05, -0.02);
            teil(kopf, kugel(0.03, 5, 4), W.rot, s * 0.17, 0.02, -0.02);
          }
        } else {
          // Schiebermütze, Hosenträger, Sommersprossen
          teil(kopf, halbkugel(0.178, 12), W.holzGrau, 0, 0.06, 0).scale.y = 0.7;
          teil(kopf, kasten(0.2, 0.025, 0.13, 0.01), W.holzGrau, 0, 0.08, 0.15);
          for (const s of [-1, 1]) teil(koerper, quader(0.03, 0.34, 0.235), W.rot, s * 0.085, 0.56, 0);
        }
        // Holzreifen zum Treiben
        teil(arme[1]!, torus(0.16, 0.014), W.holzHell, 0.03, -0.42, 0.1, { ry: PI / 2 });
      },
    };
  }
  if (typ === 4)
    return {
      hemd: '#8c7a66',
      hose: '#4a4038',
      schuhe: W.schwarz,
      haut: '#d9a67a',
      groesse: 1.1,
      ohneGegenstand: true,
      extras: ({ koerper, kopf, arme }, teil) => {
        // Glatze, schwarzer Vollbart, Lederschürze, Hammer, Zange am Gürtel
        teil(kopf, kasten(0.25, 0.17, 0.11, 0.05), HAAR.schwarz, 0, -0.1, 0.09);
        for (const s of [-1, 1]) teil(kopf, kasten(0.05, 0.14, 0.14, 0.02), HAAR.schwarz, s * 0.15, -0.04, 0.03);
        augenbrauen(teil, kopf, HAAR.schwarz, 0.3);
        teil(koerper, kasten(0.3, 0.52, 0.03, 0.01), LEDER, 0, 0.43, 0.118);
        teil(koerper, kasten(0.34, 0.04, 0.24, 0.02), W.holzDunkel, 0, 0.45, 0);
        for (const s of [-1, 1]) teil(koerper, quader(0.025, 0.14, 0.012), LEDER, s * 0.09, 0.72, 0.112, { rz: s * 0.25 });
        for (const a of arme) teil(a, kasten(0.1, 0.07, 0.11, 0.02), W.holzDunkel, 0, -0.26, 0);
        teil(arme[1]!, quader(0.03, 0.03, 0.3), W.holz, 0, -0.33, 0.13);
        teil(arme[1]!, kasten(0.14, 0.08, 0.08, 0.01), W.eisen, 0, -0.33, 0.28);
        teil(koerper, quader(0.02, 0.2, 0.02), W.eisen, -0.17, 0.34, 0.05, { rz: 0.1 });
      },
    };
  if (typ === 5)
    return {
      hemd: W.schwarz,
      hose: W.schwarz,
      schuhe: W.schwarz,
      haut: '#ece0cf',
      groesse: 1.12,
      ohneGegenstand: true,
      extras: ({ koerper, kopf, arme }, teil) => {
        // hoher Zylinder mit Trauerflor, langer Gehrock, weißes Hemd, Schleife, Zollstock
        teil(kopf, zylinder(0.21, 0.21, 0.022, 14), W.schwarz, 0, 0.11, 0);
        teil(kopf, zylinder(0.135, 0.13, 0.32, 12), W.schwarz, 0, 0.28, 0);
        teil(kopf, zylinder(0.138, 0.138, 0.05, 12), W.eisen, 0, 0.15, 0);
        teil(kopf, kasten(0.05, 0.3, 0.012, 0.004), W.eisen, 0.05, 0.03, -0.17);
        teil(kopf, kasten(0.12, 0.02, 0.02, 0.008), HAAR.schwarz, 0, -0.04, 0.162);
        augenbrauen(teil, kopf, HAAR.schwarz, -0.3);
        teil(koerper, kasten(0.34, 0.36, 0.24, 0.03), W.schwarz, 0, 0.3, 0);
        teil(koerper, quader(0.06, 0.26, 0.012), W.weiss, 0, 0.6, 0.113);
        teil(koerper, kasten(0.09, 0.03, 0.02, 0.008), W.eisen, 0, 0.71, 0.118);
        teil(arme[1]!, quader(0.025, 0.7, 0.012), W.senf, 0.03, -0.2, 0.08);
      },
    };
  if (typ === 6)
    return {
      hemd: '#7c8f6a',
      hose: '#e6dcc4',
      schuhe: W.holzDunkel,
      haut: HAUT,
      groesse: 0.96,
      ohneGegenstand: true,
      extras: ({ koerper, kopf, arme }, teil) => {
        // Haube, langer Rock mit Schürze, Schultertuch, Eierkorb
        rock(teil, koerper, '#7c8f6a', W.weiss);
        teil(koerper, kasten(0.22, 0.34, 0.02, 0.008), W.weiss, 0, 0.26, 0.2, { rx: -0.33 });
        teil(koerper, kasten(0.36, 0.1, 0.25, 0.04), W.tuch, 0, 0.7, 0);
        teil(kopf, kugel(0.19, 10, 8), W.tuch, 0, 0.02, -0.04);
        teil(kopf, zylinder(0.2, 0.22, 0.09, 12), W.tuch, 0, 0.04, 0.1, { rx: PI / 2 });
        teil(kopf, kugel(0.03, 5, 4), W.tuch, 0, -0.18, 0.1);
        teil(arme[1]!, kasten(0.18, 0.1, 0.14, 0.03), W.holzHell, 0.03, -0.4, 0.06);
        teil(arme[1]!, torus(0.08, 0.01), W.holzHell, 0.03, -0.33, 0.06);
        for (const d of [-0.04, 0.04]) teil(arme[1]!, kugel(0.03, 6, 4), W.weiss, 0.03 + d, -0.35, 0.06);
      },
    };
  return {
    hemd: W.weiss,
    hose: '#3a3836',
    schuhe: W.schwarz,
    haut: HAUT,
    ohneGegenstand: true,
    extras: ({ koerper, kopf, arme }, teil) => {
      // Kartenspieler: flacher schwarzer Hut, grüne Brokatweste, Schleife, gezwirbelter Bart, Uhrkette, Kartenfächer
      teil(kopf, zylinder(0.27, 0.27, 0.02, 14), W.schwarz, 0, 0.1, 0);
      teil(kopf, zylinder(0.15, 0.16, 0.1, 12), W.schwarz, 0, 0.16, 0);
      teil(kopf, zylinder(0.163, 0.163, 0.03, 12), W.rot, 0, 0.125, 0);
      teil(kopf, kugel(0.172, 10, 8), HAAR.schwarz, 0, 0, -0.03).scale.set(1, 0.88, 1);
      schnauzer(teil, kopf, HAAR.schwarz, false);
      for (const s of [-1, 1]) teil(kopf, kegel(0.012, 0.05, 4), HAAR.schwarz, s * 0.085, -0.03, 0.155, { rz: -s * 1.0 });
      weste(teil, koerper, W.gruen, W.weiss);
      teil(koerper, kasten(0.1, 0.035, 0.02, 0.008), W.schwarz, 0, 0.71, 0.118);
      teil(koerper, quader(0.12, 0.012, 0.012), W.messing, 0.07, 0.5, 0.122, { rz: -0.3, metall: true });
      guertel(teil, koerper, W.schwarz);
      for (const r of [-0.4, 0, 0.4]) teil(arme[1]!, quader(0.06, 0.09, 0.006), W.weiss, 0.02 + r * 0.08, -0.38, 0.09, { rz: -r });
    },
  };
};

// ---- Fahrzeuge ------------------------------------------------------------------------------------------

const FELLE = ['#7a5236', '#3f3028', '#c8b08a', '#e6dccb', '#9a6a44', '#5a4030'];

/** Pferd im Trab (Nase nach +x): Beine schwingen im Takt, Kopf nickt, Schweif weht. s = Größe */
function trabpferd(b: Bausatz, x: number, fell: string, s = 0.8, sattel: string | false = false, tempo = 9) {
  const dunkel = W.holzDunkel;
  let takt = 0;
  b.mit(x, 0, 0, 0, () => {
    b.teil(kasten(0.6, 0.25, 0.25, 0.09), fell, 0, 0.53, 0);
    if (sattel) {
      b.teil(kasten(0.24, 0.04, 0.28, 0.01), sattel, -0.02, 0.665, 0);
      b.teil(kasten(0.2, 0.06, 0.2, 0.025), dunkel, -0.02, 0.7, 0);
    }
    [[-0.2, -0.075, 0], [0.2, 0.075, 0.4], [-0.2, 0.075, PI], [0.2, -0.075, PI + 0.4]].forEach(([bx, bz, ph], n) =>
      b.lebendig(bx!, 0.46, bz!, (u) => {
        u.teil(quader(0.055, 0.44, 0.055), fell, 0, -0.22, 0, { keinSchatten: true });
      }, (obj, _t, dt) => {
        if (n === 0) takt += dt * tempo;
        obj.rotation.z = Math.sin(takt + ph!) * 0.55;
      }),
    );
    b.lebendig(0.25, 0.58, 0, (u) => {
      u.teil(quader(0.12, 0.34, 0.12), fell, 0.07, 0.13, 0, { rz: -0.6 });
      u.teil(kasten(0.26, 0.12, 0.13, 0.035), fell, 0.24, 0.28, 0);
      for (const q of [-1, 1]) u.teil(kegel(0.022, 0.075, 4), fell, 0.13, 0.37, q * 0.04);
      u.teil(quader(0.045, 0.28, 0.03), dunkel, 0.0, 0.18, 0, { rz: -0.6, keinSchatten: true });
    }, (obj) => (obj.rotation.z = Math.sin(takt * 2) * 0.07 - 0.05));
    b.lebendig(-0.3, 0.6, 0, (u) => u.teil(quader(0.045, 0.32, 0.045), dunkel, -0.09, -0.1, 0, { rz: -0.8, keinSchatten: true }), (obj, t) => {
      obj.rotation.z = Math.sin(takt * 2 + 1) * 0.15;
      obj.rotation.x = Math.sin(t * 2.1) * 0.2;
    });
  }, s);
}
/** zwei Räder auf einer Achse, drehen sich (Fahrt nach +x) */
function achse(b: Bausatz, x: number, r: number, halb: number, farbe = W.holzDunkel, tempo = -1.7 / r) {
  drehend(b, x, r, 0, (u) => {
    for (const s of [-1, 1]) {
      u.teil(torus(r, r * 0.13), farbe, 0, 0, s * halb, { keinSchatten: true });
      for (let i = 0; i < 4; i++) u.teil(quader(r * 2 - 0.02, r * 0.11, 0.022), farbe, 0, 0, s * halb, { rz: (i * PI) / 4, keinSchatten: true });
    }
    u.teil(zylinder(r * 0.16, r * 0.16, halb * 2 + 0.06, 6), farbe, 0, 0, 0, { rx: PI / 2, keinSchatten: true });
  }, { tempo });
}
/** Kutscher/Reiter: sitzt bei (x, y), Hut und Halstuch */
function reiterfigur(b: Bausatz, x: number, y: number, hemd: string, hutFarbe = HUT_HELL) {
  b.teil(kasten(0.16, 0.2, 0.2, 0.05), hemd, x, y + 0.1, 0);
  for (const s of [-1, 1]) {
    b.teil(kasten(0.14, 0.07, 0.07, 0.02), W.schindel, x + 0.05, y + 0.02, s * 0.1);
    b.teil(kasten(0.06, 0.16, 0.06, 0.02), hemd, x + 0.04, y + 0.12, s * 0.12, { rz: 0.5 });
  }
  b.teil(kugel(0.075, 8, 6), HAUT, x, y + 0.28, 0);
  b.teil(zylinder(0.13, 0.13, 0.014, 10), hutFarbe, x, y + 0.33, 0);
  b.teil(zylinder(0.06, 0.075, 0.08, 8), hutFarbe, x, y + 0.375, 0);
  b.teil(kasten(0.12, 0.035, 0.14, 0.012), W.rot, x + 0.01, y + 0.215, 0);
}

function postkutsche(farbe: string, i: number): Fahrzeug {
  return fahrzeugAus(
    (b) => {
      trabpferd(b, 0.62, FELLE[i % FELLE.length]!, 0.78, false, 10);
      for (const s of [-1, 1]) b.teil(quader(0.6, 0.02, 0.02), W.holzDunkel, 0.5, 0.3, s * 0.13);
      b.mit(-0.38, 0, 0, 0, () => {
        kutsche(b, farbe, { deichsel: false });
        achse(b, -0.3, 0.27, 0.3, W.senf);
        achse(b, 0.24, 0.2, 0.3, W.senf);
        reiterfigur(b, 0.33, 0.62, i % 2 ? '#3f6ea8' : W.holzGrau);
      });
    },
    { massstab: 0.66, tick: (obj, t) => (obj.position.y = Math.abs(Math.sin(t * 6 + i)) * 0.012) },
  );
}
function planwagen(farbe: string, i: number): Fahrzeug {
  return fahrzeugAus(
    (b) => {
      trabpferd(b, 0.62, FELLE[(i + 3) % FELLE.length]!, 0.78, false, 8);
      for (const s of [-1, 1]) b.teil(quader(0.6, 0.02, 0.02), W.holzDunkel, 0.5, 0.3, s * 0.13);
      b.mit(-0.36, 0, 0, 0, () => {
        b.teil(kasten(0.95, 0.2, 0.48, 0.015), farbe, 0, 0.4, 0);
        for (const yy of [0.35, 0.45]) linie(b, quader(0.96, 0.014, 0.49), 0, yy, 0);
        b.teil(zylinder(0.27, 0.27, 0.8, 10), W.tuch, -0.06, 0.56, 0, { rz: PI / 2 });
        for (let k = 0; k < 4; k++) b.teil(torus(0.278, 0.018), W.holzHell, -0.42 + k * 0.24, 0.56, 0, { ry: PI / 2 });
        b.teil(zylinder(0.2, 0.2, 0.012, 10), W.schwarz, -0.465, 0.6, 0, { rz: PI / 2 });
        achse(b, -0.28, 0.24, 0.3);
        achse(b, 0.3, 0.19, 0.3);
        fass(b, -0.52, 0.2, 0.33, 0.5);
        reiterfigur(b, 0.42, 0.5, i % 2 ? W.rot : '#d9cdb0', '#dcc06e');
      });
    },
    { massstab: 0.66, tick: (obj, t) => ((obj.position.y = Math.abs(Math.sin(t * 5 + i)) * 0.014), (obj.rotation.x = Math.sin(t * 2.5 + i) * 0.02)) },
  );
}
function reiter(farbe: string, i: number): Fahrzeug {
  return fahrzeugAus(
    (b) => {
      trabpferd(b, 0, FELLE[(i + 1) % FELLE.length]!, 0.95, farbe, 12);
      reiterfigur(b, -0.03, 0.66, farbe, i % 2 ? W.holzDunkel : HUT_HELL);
      // Lasso am Sattelhorn, Satteltaschen
      b.teil(torus(0.07, 0.012), W.holzHell, 0.1, 0.68, 0.13, { ry: 0.3 });
      for (const s of [-1, 1]) b.teil(kasten(0.14, 0.12, 0.05, 0.02), LEDER, -0.22, 0.55, s * 0.14);
      b.teil(zylinder(0.04, 0.04, 0.26, 6), W.tuch, -0.2, 0.69, 0, { rx: PI / 2 });
    },
    { massstab: 0.82, tick: (obj, t) => ((obj.position.y = Math.abs(Math.sin(t * 6 + i)) * 0.035), (obj.rotation.z = Math.sin(t * 12 + i) * 0.03)) },
  );
}

// ---- Gelände, Himmel ------------------------------------------------------------------------------------

const farbtopf = new THREE.Color();
const farbziel = new THREE.Color();
const bodenSpeicher = new Map<number, string>();
/** Sand im Tal, nach oben immer röterer Fels */
function bodenFarbe(h: number) {
  const k = Math.round(Math.max(0, Math.min(6, h)) * 10);
  let f = bodenSpeicher.get(k);
  if (!f) {
    const t = k / 10;
    if (t < 1.2) farbtopf.set('#dbbd83').lerp(farbziel.set('#d3a56c'), t / 1.2);
    else farbtopf.set('#d3a56c').lerp(farbziel.set('#bf7049'), Math.min(1, (t - 1.2) / 3));
    f = `#${farbtopf.getHexString()}`;
    bodenSpeicher.set(k, f);
  }
  return f;
}
function zusammen(teile: THREE.BufferGeometry[]) {
  const g = mergeGeometries(teile, false)!;
  for (const t of teile) t.dispose();
  return g;
}
function saguaroGeo() {
  const stamm = new THREE.CylinderGeometry(0.1, 0.12, 1.3, 7).translate(0, 0.65, 0);
  const kopf = new THREE.SphereGeometry(0.1, 7, 4).translate(0, 1.3, 0);
  const a1 = new THREE.CylinderGeometry(0.065, 0.065, 0.26, 6).rotateZ(PI / 2).translate(-0.2, 0.55, 0);
  const a2 = new THREE.CylinderGeometry(0.065, 0.07, 0.5, 6).translate(-0.31, 0.8, 0);
  const a3 = new THREE.CylinderGeometry(0.06, 0.06, 0.24, 6).rotateZ(PI / 2).translate(0.2, 0.75, 0);
  const a4 = new THREE.CylinderGeometry(0.06, 0.065, 0.36, 6).translate(0.3, 0.92, 0);
  return zusammen([stamm, kopf, a1, a2, a3, a4]);
}
function kroneGeo() {
  return zusammen([
    new THREE.IcosahedronGeometry(0.42, 0).scale(1, 0.55, 1).translate(0.22, 1.05, 0),
    new THREE.IcosahedronGeometry(0.36, 0).scale(1, 0.55, 1).translate(-0.26, 1.12, 0.1),
    new THREE.IcosahedronGeometry(0.34, 0).scale(1, 0.55, 1).translate(0.02, 1.3, -0.15),
  ]);
}
function stammGeo() {
  return zusammen([
    new THREE.CylinderGeometry(0.06, 0.11, 0.8, 5).translate(0, 0.4, 0),
    new THREE.CylinderGeometry(0.035, 0.055, 0.5, 5).rotateZ(-0.7).translate(0.17, 0.9, 0),
    new THREE.CylinderGeometry(0.035, 0.055, 0.5, 5).rotateZ(0.7).translate(-0.17, 0.92, 0.05),
  ]);
}
function grasGeo() {
  return zusammen([
    new THREE.ConeGeometry(0.07, 0.42, 4).translate(0, 0.21, 0),
    new THREE.ConeGeometry(0.06, 0.34, 4).rotateZ(0.4).translate(-0.1, 0.16, 0.03),
    new THREE.ConeGeometry(0.06, 0.36, 4).rotateZ(-0.45).translate(0.1, 0.17, -0.03),
    new THREE.ConeGeometry(0.05, 0.3, 4).rotateX(0.5).translate(0, 0.14, 0.1),
  ]);
}

// ---- Umland ---------------------------------------------------------------------------------------------

/** Tafelberg aus Gesteinsschichten: breite Schutthalde, darüber steile Wände, flache Kuppe */
function tafelberg(b: Bausatz, x: number, y: number, z: number, r: number, h: number, rnd: () => number, schlank = false) {
  const farben = [W.fels, W.felsHell, W.felsDunkel, W.fels, '#b5613f'];
  b.mit(x, y, z, rnd() * 6, () => {
    const sx = schlank ? 1 : 1 + rnd() * 0.5;
    b.teil(zylinder(r * 0.95, r * (schlank ? 1.7 : 1.5), h * 0.3, 9), W.felsHell, 0, h * 0.15, 0, { flach: true, sx });
    b.teil(zylinder(r * 0.86, r * 1.02, h * 0.12, 9), W.felsDunkel, 0, h * 0.35, 0, { flach: true, sx, ry: 0.3 });
    const n = schlank ? 5 : 4;
    let yy = h * 0.4;
    for (let i = 0; i < n; i++) {
      const hh = (h * 0.6) / n;
      const k = 1 - (i / n) * (schlank ? 0.35 : 0.14);
      b.teil(zylinder(r * 0.8 * k * (0.96 + rnd() * 0.04), r * 0.84 * k, hh + 0.02, schlank ? 6 : 8), farben[i % farben.length]!, (rnd() - 0.5) * r * 0.06, yy + hh / 2, (rnd() - 0.5) * r * 0.06, { flach: true, sx, ry: rnd() * 2 });
      yy += hh;
    }
    b.teil(zylinder(r * 0.6, r * 0.7, h * 0.05, 8), W.felsHell, 0, yy + h * 0.02, 0, { flach: true, sx, ry: 0.5 });
    if (!schlank) for (let i = 0; i < 3; i++) b.teil(ikosaeder(r * 0.12, 0), W.salbei, (rnd() - 0.5) * r * 0.7, yy + h * 0.06, (rnd() - 0.5) * r * 0.6, { flach: true, sy: 0.6 });
  });
}

/** Rundkurs der Eisenbahn um die Stadt: abgerundetes Rechteck. Liefert Länge und Ort/Richtung zu einer Bogenlänge */
function gleisbahn(k: { minX: number; maxX: number; minZ: number; maxZ: number }, abstand: number, R: number) {
  const x0 = k.minX - abstand;
  const x1 = k.maxX + abstand;
  const z0 = k.minZ - abstand;
  const z1 = k.maxZ + abstand;
  const bogen = (R * PI) / 2;
  const lx = x1 - x0 - 2 * R;
  const lz = z1 - z0 - 2 * R;
  const stuecke: { len: number; ort(s: number): [number, number, number] }[] = [
    { len: lx, ort: (s) => [x0 + R + s, z0, 0] },
    { len: bogen, ort: (s) => [x1 - R + R * Math.sin(s / R), z0 + R - R * Math.cos(s / R), s / R] },
    { len: lz, ort: (s) => [x1, z0 + R + s, PI / 2] },
    { len: bogen, ort: (s) => [x1 - R + R * Math.cos(s / R), z1 - R + R * Math.sin(s / R), PI / 2 + s / R] },
    { len: lx, ort: (s) => [x1 - R - s, z1, PI] },
    { len: bogen, ort: (s) => [x0 + R - R * Math.sin(s / R), z1 - R + R * Math.cos(s / R), PI + s / R] },
    { len: lz, ort: (s) => [x0, z1 - R - s, PI * 1.5] },
    { len: bogen, ort: (s) => [x0 + R - R * Math.cos(s / R), z0 + R - R * Math.sin(s / R), PI * 1.5 + s / R] },
  ];
  const laenge = stuecke.reduce((a, s) => a + s.len, 0);
  /** [x, z, Fahrtwinkel] – Winkel 0 = +x, PI/2 = +z */
  const ort = (s: number): [number, number, number] => {
    s = ((s % laenge) + laenge) % laenge;
    for (const st of stuecke) {
      if (s <= st.len) return st.ort(s);
      s -= st.len;
    }
    return stuecke[0]!.ort(0);
  };
  return { laenge, ort, x0, x1, z0, z1 };
}

/** Wagen des Zuges (Nase nach +x), Schienenoberkante y = 0 */
function lokBauen(b: Bausatz) {
  // Rahmen, Kessel, Rauchkammer
  b.teil(kasten(1.5, 0.08, 0.4, 0.01), W.eisen, 0, 0.3, 0);
  b.teil(zylinder(0.2, 0.2, 0.85, 12), W.schwarz, 0.22, 0.55, 0, { rz: PI / 2 });
  b.teil(zylinder(0.215, 0.215, 0.14, 12), W.eisen, 0.68, 0.55, 0, { rz: PI / 2 });
  for (const dx of [-0.05, 0.3]) b.teil(zylinder(0.207, 0.207, 0.03, 12), W.messing, dx, 0.55, 0, { rz: PI / 2, ...METALL });
  // Kobelschornstein, Dampfdom, Glocke, Lampe
  b.teil(zylinder(0.06, 0.07, 0.2, 8), W.schwarz, 0.62, 0.85, 0);
  b.teil(zylinder(0.15, 0.06, 0.2, 8), W.schwarz, 0.62, 1.03, 0);
  b.teil(zylinder(0.12, 0.15, 0.06, 8), W.schwarz, 0.62, 1.16, 0);
  b.teil(halbkugel(0.09, 8), W.messing, 0.25, 0.74, 0, { sy: 1.3, ...METALL });
  b.teil(halbkugel(0.055, 8), W.messing, 0.0, 0.8, 0, METALL);
  for (const s of [-1, 1]) b.teil(quader(0.015, 0.1, 0.015), W.eisen, 0.0, 0.78, s * 0.06);
  b.teil(kasten(0.13, 0.14, 0.14, 0.02), W.rot, 0.78, 0.84, 0);
  b.teil(zylinder(0.05, 0.05, 0.02, 10), W.licht, 0.85, 0.84, 0, { rz: PI / 2, leuchten: '#ffe9a8' });
  // Führerhaus
  b.teil(kasten(0.42, 0.56, 0.46, 0.02), W.rot, -0.48, 0.62, 0);
  for (const s of [-1, 1]) fenster(b, -0.48, 0.72, s * 0.232, s > 0 ? 0 : PI, { w: 0.2, h: 0.2, rahmen: W.messing });
  b.teil(kasten(0.56, 0.05, 0.56, 0.02), W.schwarz, -0.48, 0.92, 0);
  // Kuhfänger
  for (let i = -3; i <= 3; i++) b.teil(quader(0.3, 0.025, 0.025), W.rot, 0.86, 0.17, i * 0.055, { rz: -0.55, ry: -i * 0.12 });
  b.teil(quader(0.05, 0.05, 0.42), W.rot, 0.74, 0.27, 0);
  // Zylinder, Laufräder vorn, Treibstange
  for (const s of [-1, 1]) {
    b.teil(zylinder(0.07, 0.07, 0.22, 8), W.eisen, 0.48, 0.24, s * 0.22, { rz: PI / 2 });
    b.teil(zylinder(0.085, 0.085, 0.04, 10), W.rot, 0.62, 0.085, s * 0.2, { rx: PI / 2 });
    b.teil(quader(0.6, 0.03, 0.02), W.blech, 0.1, 0.17, s * 0.255, METALL);
  }
}
function tenderBauen(b: Bausatz) {
  b.teil(kasten(0.8, 0.08, 0.4, 0.01), W.eisen, 0, 0.3, 0);
  b.teil(kasten(0.78, 0.3, 0.46, 0.02), W.schwarz, 0, 0.49, 0);
  b.teil(quader(0.8, 0.03, 0.47), W.messing, 0, 0.62, 0, METALL);
  for (let i = 0; i < 6; i++) b.teil(zylinder(0.045, 0.045, 0.34, 6), i % 2 ? W.holz : W.holzHell, -0.28 + i * 0.11, 0.69 + (i % 2) * 0.03, 0, { rx: PI / 2, ry: (i % 3) * 0.15 });
  wagenRaeder(b, 0.8);
}
function wagenRaeder(b: Bausatz, lang: number, farbe = W.eisen) {
  for (const dx of [-lang * 0.32, lang * 0.32]) for (const s of [-1, 1]) b.teil(zylinder(0.085, 0.085, 0.04, 10), farbe, dx, 0.085, s * 0.2, { rx: PI / 2 });
}
function personenwagenBauen(b: Bausatz) {
  b.teil(kasten(1.2, 0.08, 0.4, 0.01), W.eisen, 0, 0.3, 0);
  b.teil(kasten(0.96, 0.44, 0.46, 0.02), W.gruen, 0, 0.56, 0);
  b.teil(quader(0.98, 0.035, 0.47), W.senf, 0, 0.42, 0);
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) fenster(b, -0.33 + i * 0.22, 0.62, s * 0.232, s > 0 ? 0 : PI, { w: 0.13, h: 0.17, rahmen: W.senf });
  b.teil(kasten(1.16, 0.045, 0.52, 0.02), W.schindel, 0, 0.8, 0);
  b.teil(kasten(0.8, 0.07, 0.26, 0.02), W.schindel, 0, 0.85, 0);
  for (const e of [-1, 1]) for (const s of [-1, 1]) b.teil(quader(0.02, 0.26, 0.02), W.eisen, e * 0.57, 0.47, s * 0.18);
  wagenRaeder(b, 1.2);
}
function viehwagenBauen(b: Bausatz) {
  b.teil(kasten(1.2, 0.08, 0.4, 0.01), W.eisen, 0, 0.3, 0);
  b.teil(kasten(1.1, 0.46, 0.46, 0.015), W.ziegel, 0, 0.57, 0);
  for (let i = 0; i < 3; i++) linie(b, quader(1.11, 0.03, 0.47), 0, 0.45 + i * 0.12, 0);
  for (const s of [-1, 1]) {
    b.teil(quader(0.34, 0.4, 0.012), W.holzHell, 0, 0.56, s * 0.236);
    for (const r of [-1, 1]) b.teil(quader(0.48, 0.03, 0.012), W.weiss, 0, 0.56, s * 0.243, { rz: r * 0.86 });
  }
  b.teil(kasten(1.18, 0.05, 0.52, 0.02), W.schindel, 0, 0.82, 0);
  wagenRaeder(b, 1.2);
}
function schlusswagenBauen(b: Bausatz) {
  b.teil(kasten(1.1, 0.08, 0.4, 0.01), W.eisen, 0, 0.3, 0);
  b.teil(kasten(0.86, 0.42, 0.46, 0.02), W.rot, 0, 0.55, 0);
  for (const dx of [-0.24, 0.24]) for (const s of [-1, 1]) fenster(b, dx, 0.6, s * 0.232, s > 0 ? 0 : PI, { w: 0.14, h: 0.16, rahmen: W.weiss });
  b.teil(kasten(1.06, 0.045, 0.52, 0.02), W.schindel, 0, 0.78, 0);
  b.teil(kasten(0.3, 0.16, 0.3, 0.02), W.rot, 0, 0.88, 0);
  b.teil(kasten(0.38, 0.04, 0.36, 0.015), W.schindel, 0, 0.98, 0);
  for (const s of [-1, 1]) b.teil(quader(0.02, 0.24, 0.02), W.eisen, -0.52, 0.46, s * 0.18);
  b.teil(kugel(0.04, 6, 4), W.rot, -0.56, 0.5, 0, { leuchten: '#ff5a3a' });
  wagenRaeder(b, 1.1);
}
/** Bausatz-Gruppe für bewegliche Dinge im Umland */
function gruppeAus(bauen: (b: Bausatz) => void) {
  const b = new Bausatz();
  bauen(b);
  return b.fertig();
}

function umland(k: Parameters<NonNullable<DorfStil['umland']>>[0]): Umland {
  const g = k.grenzen;
  const rnd = k.rnd;
  const boden = (x: number, z: number) => Math.max(0, k.hoehe(x, z));
  /** weicht den Seen aus */
  const frei = (x: number, z: number, r: number): [number, number] => {
    for (const s of k.seen) {
      const d = Math.hypot(x - s.x, z - s.z);
      if (d < s.r + r) return [s.x + ((x - s.x) / (d || 1)) * (s.r + r), s.z + ((z - s.z) / (d || 1)) * (s.r + r)];
    }
    return [x, z];
  };
  const bahn = gleisbahn(g, 2.9, 2.4);
  const S = 1.3; // Größe des Zuges
  const SPUR = 0.2 * S;
  const OBEN = 0.11; // Schienenoberkante
  const mx = (g.minX + g.maxX) / 2;
  const mz = (g.minZ + g.maxZ) / 2;

  // ---- Zug: jeder Wagen eine eigene Gruppe, damit er durch die Kurven knickt ----
  const TEMPO = 1.5;
  const wagen: { obj: THREE.Group; ab: number }[] = [];
  const dazu = (bauen: (b: Bausatz) => void, lang: number, vor: number) => {
    const obj = gruppeAus(bauen);
    obj.scale.setScalar(S);
    wagen.push({ obj, ab: vor + (lang / 2) * S });
    return vor + lang * S + 0.06;
  };
  let ab = 0;
  ab = dazu((b) => {
    lokBauen(b);
    // Treibräder drehen sich passend zur Fahrt
    for (const dx of [-0.14, 0.2]) achse(b, dx, 0.16, 0.2, W.rot, -TEMPO / (0.16 * S));
  }, 1.75, ab);
  ab = dazu(tenderBauen, 0.86, ab);
  ab = dazu(personenwagenBauen, 1.24, ab);
  if (!k.sparsam) ab = dazu(viehwagenBauen, 1.24, ab);
  dazu(schlusswagenBauen, 1.14, ab);
  const lok = wagen[0]!.obj;

  // Scheinwerfer-Kegel der Lok (nur nachts sichtbar)
  const kegelMat = new THREE.MeshBasicMaterial({ color: '#ffe9a8', transparent: true, opacity: 0, depthWrite: false });
  const lichtkegel = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.2, 10, 1, true).rotateZ(PI / 2).translate(1.95, 0.84, 0), kegelMat);
  lichtkegel.userData.eigen = true;
  lok.add(lichtkegel);

  // Dampfwolken aus dem Schornstein: ein instanziertes Mesh
  const N = k.sparsam ? 8 : 14;
  const DAUER = 3.2;
  const dampf = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.2, 1), new THREE.MeshLambertMaterial({ color: '#f2e9da', transparent: true, opacity: 0.8 }), N);
  dampf.userData.eigen = true;
  dampf.frustumCulled = false;
  const wolken = Array.from({ length: N }, (_, i) => ({ x: 0, z: 0, alter: (i / N) * DAUER, dx: 0, dz: 0 }));
  const m4 = new THREE.Matrix4();

  // Steppenläufer: Drahtkugeln, rollen mit dem Wind über die Steppe
  const laeufer = Array.from({ length: k.sparsam ? 3 : 6 }, (_, i) => {
    const r = 0.2 + rnd() * 0.14;
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), new THREE.MeshBasicMaterial({ color: i % 2 ? '#a8894f' : '#8f7340', wireframe: true }));
    mesh.userData.eigen = true;
    const aussen = 1.3 + (i >> 1) * 3.4 + rnd();
    return { mesh, r, z: i % 2 ? g.maxZ + aussen : g.minZ - aussen, x: g.minX - 10 + rnd() * (g.maxX - g.minX + 20), v: 1.1 + rnd() * 1.3, ph: rnd() * 6 };
  });

  const stil = umlandAus(
    (b) => {
      // ---- Gleis: Schotter, Schwellen, Schienen ----
      const n = Math.round(bahn.laenge / 0.44);
      const schritt = bahn.laenge / n;
      for (let i = 0; i < n; i++) {
        const [x, z, a] = bahn.ort((i + 0.5) * schritt);
        b.mit(x, 0, z, -a, () => {
          b.teil(quader(schritt + 0.1, 0.05, 0.86), W.sandDunkel, 0, 0.025, 0, { keinSchatten: true });
          b.teil(quader(0.11, 0.035, 0.7), W.holzDunkel, 0, 0.062, 0, { keinSchatten: true });
          for (const s of [-1, 1]) b.teil(quader(schritt + 0.06, 0.035, 0.04), W.eisen, 0, OBEN - 0.018, s * SPUR, { keinSchatten: true });
        });
      }
      // Telegrafenmasten entlang der Strecke (außen)
      const nm = Math.round(bahn.laenge / 4.2);
      for (let i = 0; i < nm; i++) {
        const [x, z, a] = bahn.ort((i / nm) * bahn.laenge);
        b.mit(x + Math.sin(a) * 0.95, 0, z - Math.cos(a) * 0.95, -a, () => {
          b.teil(zylinder(0.035, 0.05, 2.1, 6), W.holzGrau, 0, 1.05, 0);
          b.teil(quader(0.05, 0.05, 0.5), W.holzGrau, 0, 1.85, 0);
          for (const s of [-1, 1]) b.teil(zylinder(0.025, 0.03, 0.07, 6), W.weiss, 0, 1.91, s * 0.2);
        });
      }
      // Bahnübergänge an den Ausfallstraßen, Willkommensbogen am ersten
      k.ausgaenge.forEach((aus, i) => {
        const px = aus.dx > 0 ? bahn.x1 : aus.dx < 0 ? bahn.x0 : aus.x;
        const pz = aus.dz > 0 ? bahn.z1 : aus.dz < 0 ? bahn.z0 : aus.z;
        const ry = Math.atan2(aus.dx, aus.dz); // lokal +z zeigt nach außen
        b.mit(px, 0, pz, ry, () => {
          // Staubweg bis über das Gleis, Bohlen zwischen den Schienen
          b.teil(quader(1.25, 0.03, 4.4), '#c2955c', 0, 0.016, -0.6, { keinSchatten: true });
          b.teil(quader(1.2, 0.03, 0.42), W.holz, 0, OBEN - 0.012, 0, { keinSchatten: true });
          for (const s of [-1, 1]) b.teil(quader(1.2, 0.03, 0.2), W.holz, 0, OBEN - 0.03, s * 0.4, { keinSchatten: true });
          // Andreaskreuze
          for (const s of [-1, 1])
            b.mit(s * 0.9, 0, s * 0.75, 0, () => {
              b.teil(zylinder(0.035, 0.04, 1.5, 6), W.holzGrau, 0, 0.75, 0);
              for (const r of [-1, 1]) b.teil(quader(0.62, 0.09, 0.025), W.weiss, 0, 1.4, 0.03 * s, { rz: r * 0.6 });
            });
          if (i === 0) {
            // Ortsschild als Torbogen
            for (const s of [-1, 1]) b.teil(zylinder(0.07, 0.09, 2.3, 7), W.holz, s * 1.05, 1.15, -1.6);
            b.teil(quader(2.5, 0.1, 0.1), W.holz, 0, 2.3, -1.6);
            tafel(b, 'WILLKOMMEN', 0, 1.98, -1.55, 1.7, 0.42, W.holzHell, SCHRIFT, 0);
            tafel(b, 'GUTE REISE', 0, 1.98, -1.65, 1.7, 0.42, W.holzHell, SCHRIFT, PI);
            schaedel(b, 0, 2.48, -1.56, 0, 1.3);
          }
        });
      });

      // ---- Bahnhof mit Wasserturm (hinten, schaut zur Stadt) ----
      b.mit(mx - 1.5, 0, bahn.z0 - 0.72, 0, () => {
        // Bahnsteig aus Bohlen
        b.teil(quader(5.6, 0.16, 0.7), W.holzGrau, 0.6, 0.08, 0);
        for (let i = 0; i < 9; i++) linie(b, quader(0.02, 0.165, 0.71), -2.0 + i * 0.65, 0.08, 0);
        // Stationsgebäude
        bretterhaus(b, 2.6, 1.25, 1.2, W.senf, { x: 0, z: -1.0, y0: 0.0, ecke: W.weiss });
        dachLaengs(b, 0, -0.8, 3.2, 2.1, 0.55, 1.25, W.schindel, W.senf, 0.1);
        for (const dx of [-0.85, 0.85]) hausfenster(b, dx, 0.75, -0.39, 0, { w: 0.36, h: 0.5 });
        holztuer(b, 0, -0.39, 0, { w: 0.4, h: 0.85, y0: 0.16, farbe: W.gruen });
        tafel(b, 'BAHNHOF', 0, 1.42, 0.24, 1.5, 0.3, W.weiss, SCHRIFT, 0);
        for (const dx of [-1.45, 0, 1.45]) b.teil(quader(0.07, 1.1, 0.07), W.weiss, dx, 0.7, 0.2);
        ofenrohr(b, 0.8, 1.55, -1.1, 0.6);
        // Bank, Gepäck, Milchkannen, Laterne, Stationsuhr
        b.teil(kasten(0.7, 0.05, 0.2, 0.01), W.holz, -0.85, 0.42, -0.25);
        for (const dx of [-1.12, -0.58]) b.teil(quader(0.05, 0.26, 0.18), W.holz, dx, 0.29, -0.25);
        kiste(b, 1.5, 0.16, 0.0, 0.9, 0.2);
        kiste(b, 1.75, 0.16, -0.2, 0.7, -0.3, W.holz);
        fass(b, 2.3, 0.16, -0.1, 0.8);
        sack(b, 2.75, 0.16, 0.05, 0.9);
        b.teil(zylinder(0.13, 0.13, 0.04, 12), W.weiss, 0.75, 1.05, -0.37, { rx: PI / 2, leuchten: '#fff3d0' });
        linie(b, quader(0.012, 0.09, 0.012), 0.75, 1.08, -0.345);
        b.teil(quader(0.03, 0.03, 0.3), W.eisen, -1.45, 1.15, 0.1);
        b.teil(kasten(0.1, 0.14, 0.1, 0.02), W.licht, -1.45, 1.05, 0.22, { leuchten: '#ffc36a' });
        // Wasserturm mit Schwenkrohr
        b.mit(3.9, 0, -0.75, 0, () => {
          for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(zylinder(0.05, 0.06, 1.7, 6), W.holzDunkel, sx * 0.42, 0.85, sz * 0.42, { rz: -sx * 0.08, rx: sz * 0.08 });
          for (const sx of [-1, 1]) b.teil(quader(0.04, 1.3, 0.04), W.holzDunkel, sx * 0.42, 0.8, 0, { rx: 0.62 });
          b.teil(zylinder(0.62, 0.62, 0.06, 12), W.holzDunkel, 0, 1.7, 0);
          b.teil(zylinder(0.56, 0.52, 0.95, 14), W.holz, 0, 2.2, 0);
          for (const yy of [1.9, 2.25, 2.55]) b.teil(zylinder(0.565, 0.565, 0.035, 14), W.eisen, 0, yy, 0);
          b.teil(kegel(0.66, 0.42, 14), W.schindel, 0, 2.88, 0);
          b.teil(kugel(0.05, 6, 4), W.messing, 0, 3.12, 0, METALL);
          pendelnd(b, 0, 1.78, 0.55, (u) => u.teil(zylinder(0.045, 0.06, 0.9, 6), W.blech, 0, -0.1, 0.42, { rx: 1.25, ...METALL }), { achse: 'x', winkel: 0.07, tempo: 0.9 });
          for (let i = 0; i < 7; i++) b.teil(quader(0.2, 0.025, 0.03), W.holzDunkel, -0.62, 0.3 + i * 0.22, 0.42);
        });
      });

      // ---- Goldmine (links): Felsbuckel mit Stollen, Lore pendelt heraus ----
      {
        const [x, z] = frei(bahn.x0 - 3.6, mz + 1.5, 3);
        b.mit(x, boden(x, z) - 0.05, z, 0, () => {
          b.teil(ikosaeder(2.3, 1), W.fels, -1.6, 0.5, 0, { flach: true, sy: 0.85 });
          b.teil(ikosaeder(1.6, 1), W.felsDunkel, -1.3, 0.3, 2.0, { flach: true, sy: 0.8 });
          b.teil(ikosaeder(1.4, 1), W.felsHell, -1.5, 0.3, -1.9, { flach: true, sy: 0.9 });
          b.teil(ikosaeder(1.0, 0), W.felsHell, -1.9, 2.1, 0.3, { flach: true });
          // Stollenmund mit Stempeln
          b.teil(quader(0.5, 1.05, 0.95), W.schwarz, 0.42, 0.52, 0);
          for (const s of [-1, 1]) b.teil(quader(0.16, 1.2, 0.14), W.holzDunkel, 0.7, 0.6, s * 0.52, { rx: -s * 0.06 });
          b.teil(quader(0.18, 0.15, 1.4), W.holzDunkel, 0.7, 1.22, 0);
          tafel(b, 'GOLDMINE', 0.8, 1.52, 0, 1.25, 0.3, W.holzHell, SCHRIFT, PI / 2);
          b.teil(kasten(0.1, 0.14, 0.1, 0.02), W.licht, 0.82, 0.95, 0.72, { leuchten: '#ffc36a' });
          // Gleis und Lore
          for (const s of [-1, 1]) b.teil(quader(2.6, 0.03, 0.03), W.eisen, 1.7, 0.04, s * 0.15, { keinSchatten: true });
          for (let i = 0; i < 7; i++) b.teil(quader(0.07, 0.025, 0.44), W.holzDunkel, 0.6 + i * 0.38, 0.02, 0, { keinSchatten: true });
          pendler(b, 1.7, 0.05, 0, 1.9, (u) => {
            u.teil(kasten(0.42, 0.24, 0.34, 0.02), W.eisen, 0, 0.24, 0, { keinSchatten: true });
            u.teil(halbkugel(0.15, 7), W.messing, 0, 0.34, 0, { sy: 0.6, keinSchatten: true, ...METALL });
            for (const dx of [-0.13, 0.13]) u.teil(zylinder(0.06, 0.06, 0.36, 8), W.eisen, dx, 0.07, 0, { rx: PI / 2, keinSchatten: true });
          }, { tempo: 0.16 });
          // Abraumhalde, Goldhaufen, Waschrinne, Werkzeug
          b.teil(kegel(0.75, 0.5, 7), W.felsHell, 2.6, 0.25, 1.3, { flach: true });
          b.teil(kegel(0.24, 0.2, 6), W.messing, 1.5, 0.1, -0.75, METALL);
          b.teil(kasten(1.5, 0.08, 0.24, 0.01), W.holzHell, 2.1, 0.32, -1.25, { rz: 0.16 });
          for (const dx of [-0.6, 0.55]) b.teil(quader(0.05, 0.4 + dx * 0.25, 0.05), W.holz, 2.1 + dx, 0.14, -1.25);
          kiste(b, 0.95, 0, -0.85, 0.9, 0.4);
          fass(b, 1.0, 0, 0.95, 0.85);
          b.teil(quader(0.03, 0.7, 0.03), W.holzHell, 0.95, 0.35, 1.25, { rz: 0.35 });
          b.teil(kasten(0.3, 0.04, 0.04, 0.01), W.eisen, 0.83, 0.68, 1.25, { rz: 0.35 });
        });
      }

      // ---- Ranch mit großem Windrad (rechts) ----
      {
        const [x, z] = frei(bahn.x1 + 3.4, mz - 2, 3);
        b.mit(x, boden(x, z), z, -PI / 2, () => {
          bretterhaus(b, 2.2, 1.4, 1.7, W.rot, { x: -1.4, z: -0.6, y0: 0, ecke: W.weiss });
          dachQuer(b, -1.4, -0.6, 2.2, 1.7, 0.75, 1.4, W.schindel, W.rot);
          b.teil(quader(0.8, 1.0, 0.03), W.holzDunkel, -1.4, 0.5, 0.265);
          for (const r of [-1, 1]) b.teil(quader(1.2, 0.07, 0.02), W.weiss, -1.4, 0.5, 0.285, { rz: r * 0.9 });
          b.mit(1.1, 0, -0.9, 0.5, () => windrad(b, 0, 0, 0, 2.2, 0, 0.42), 1.7);
          trog(b, 1.2, 0.2, 0, 0.8, 0);
          koppel(b, 0.6, 1.3, 0, 3.6, 0);
          koppel(b, 0.6, -1.9, 0, 3.6, 0);
          koppel(b, 2.4, -0.3, PI / 2, 3.2, 0);
          rind(b, 1.5, 0.75, 0.6, '#8a4a2c', 1.0, 0);
          if (!k.sparsam) rind(b, 0.4, 0.5, 2.6, W.tuch, 0.95, 0);
          ballen(b, -0.1, 0, -1.3, 0.3, 1.2);
          ballen(b, 0.4, 0, -1.5, -0.2, 1.2);
        });
      }

      // ---- Lager am Feuer (vorn) ----
      {
        const [x, z] = frei(mx + 3, bahn.z1 + 2.6, 2.5);
        b.mit(x, boden(x, z), z, 0.3, () => {
          for (const [tx, tz, f] of [[-1.0, -0.3, W.tuch], [0.95, -0.5, W.weiss]] as const) {
            b.teil(giebel(1.0, 0.75, 1.3), f, tx, 0.375, tz, { ry: PI / 2 });
            b.teil(quader(0.03, 0.9, 0.03), W.holz, tx, 0.45, tz + 0.66);
          }
          feuer(b, 0, 0, 0.5, 1.2);
          for (const dx of [-0.5, 0.5]) b.teil(zylinder(0.08, 0.08, 0.5, 6), W.holz, dx, 0.08, 0.95, { rz: PI / 2, ry: dx });
          fass(b, 1.6, 0, 0.4, 0.8);
          saguaro(b, -2.0, 0.6, 1.3, 0);
          feigenkaktus(b, 2.2, 1.0, 1.2, 0);
          schaedel(b, -1.5, 0.08, 1.2, 0.6, 1.4);
        });
      }

      // ---- Tafelberge, Felsnadeln, Felsbogen am Horizont ----
      const nb = k.sparsam ? 5 : 8;
      for (let i = 0; i < nb; i++) {
        const w = (i / nb) * PI * 2 + 0.5 + rnd() * 0.35;
        const fern = 13 + rnd() * 9;
        const [x, z] = frei(mx + Math.cos(w) * ((g.maxX - g.minX) / 2 + fern), mz + Math.sin(w) * ((g.maxZ - g.minZ) / 2 + fern), 6);
        // vorn (zur Kamera) niedriger, damit die Stadt frei bleibt
        const vorn = Math.cos(w) + Math.sin(w) > 0.6;
        tafelberg(b, x, boden(x, z) - 0.4, z, 2.6 + rnd() * 2.2, (vorn ? 3.2 : 6) + rnd() * 3.5, rnd);
      }
      for (let i = 0; i < (k.sparsam ? 3 : 6); i++) {
        const w = rnd() * PI * 2;
        const fern = 9 + rnd() * 8;
        const [x, z] = frei(mx + Math.cos(w) * ((g.maxX - g.minX) / 2 + fern), mz + Math.sin(w) * ((g.maxZ - g.minZ) / 2 + fern), 3);
        tafelberg(b, x, boden(x, z) - 0.3, z, 0.7 + rnd() * 0.5, 3.5 + rnd() * 3, rnd, true);
      }
      {
        const [x, z] = frei(g.minX - 9, g.minZ - 8, 4);
        b.mit(x, boden(x, z) - 0.2, z, 0.8, () => {
          for (const s of [-1, 1]) {
            b.teil(zylinder(0.7, 1.0, 3.2, 7), s > 0 ? W.fels : W.felsDunkel, s * 1.9, 1.6, 0, { flach: true });
            b.teil(zylinder(0.85, 0.7, 0.7, 7), W.felsHell, s * 1.75, 3.4, 0, { flach: true });
          }
          b.teil(zylinder(0.6, 0.6, 3.6, 7), W.fels, 0, 3.9, 0, { flach: true, rz: PI / 2, sx: 1, sy: 1 });
          b.teil(zylinder(0.5, 0.5, 2.4, 7), W.felsHell, 0, 4.35, 0, { flach: true, rz: PI / 2 });
        });
      }

      // ---- Kakteen, Gebeine, Felsbrocken in der Steppe ----
      for (let i = 0; i < (k.sparsam ? 8 : 18); i++) {
        const w = rnd() * PI * 2;
        const fern = 4.6 + rnd() * 5;
        const [x, z] = frei(mx + Math.cos(w) * ((g.maxX - g.minX) / 2 + fern), mz + Math.sin(w) * ((g.maxZ - g.minZ) / 2 + fern), 1);
        const y = boden(x, z);
        const art = i % 4;
        if (art === 0) saguaro(b, x, z, 1.2 + rnd() * 0.8, y, rnd() * 6);
        else if (art === 1) feigenkaktus(b, x, z, 1.2 + rnd() * 0.5, y, rnd() * 6);
        else if (art === 2) steine(b, x, z, 1.6 + rnd(), y);
        else {
          gestruepp(b, x, z, 1.5, y);
          schaedel(b, x + 0.4, y + 0.07, z + 0.2, rnd() * 6, 1.3);
        }
      }

      // ---- Geier kreisen über der Steppe ----
      for (let i = 0; i < (k.sparsam ? 2 : 4); i++) {
        const fx = i % 2 ? bahn.x0 - 4 : bahn.x1 + 3;
        const fz = i < 2 ? mz + 2 : bahn.z0 - 3;
        kreisend(b, fx + i, 6.5 + i * 0.7, fz, 2.2 + i * 0.6, (u) => vogel(u, 2.4, '#3a2a20'), { tempo: (i % 2 ? -1 : 1) * (0.32 + i * 0.05), hub: 0.3, neigung: 0 });
      }
    },
    {
      objekte: [...wagen.map((w) => w.obj), dampf, ...laeufer.map((l) => l.mesh)],
      tick: (t, dt) => {
        const kopf = t * TEMPO;
        for (const w of wagen) {
          const [x, z, a] = bahn.ort(kopf - w.ab);
          w.obj.position.set(x, OBEN, z);
          w.obj.rotation.y = -a;
        }
        // Dampf: Wolken entstehen am Schornstein, steigen, wachsen und vergehen
        const a = -lok.rotation.y;
        const sx = lok.position.x + Math.cos(a) * 0.62 * S;
        const sz = lok.position.z + Math.sin(a) * 0.62 * S;
        for (let i = 0; i < N; i++) {
          const w = wolken[i]!;
          w.alter += dt;
          if (w.alter >= DAUER) {
            w.alter -= DAUER;
            w.x = sx;
            w.z = sz;
            w.dx = Math.sin(i * 12.9) * 0.12 + 0.18;
            w.dz = Math.cos(i * 7.3) * 0.12;
          }
          const q = w.alter / DAUER;
          const gr = (0.55 + q * 1.9) * (1 - q * q * q);
          m4.makeScale(gr, gr, gr).setPosition(w.x + w.dx * w.alter, OBEN + 1.25 * S + w.alter * 0.85, w.z + w.dz * w.alter);
          dampf.setMatrixAt(i, m4);
        }
        dampf.instanceMatrix.needsUpdate = true;
        // Steppenläufer
        const breit = g.maxX - g.minX + 24;
        for (const l of laeufer) {
          l.x += l.v * dt;
          if (l.x > g.maxX + 12) l.x -= breit;
          const hupf = Math.abs(Math.sin(t * 2.3 + l.ph)) * 0.22;
          l.mesh.position.set(l.x, boden(l.x, l.z) + l.r + hupf, l.z);
          l.mesh.rotation.z = -l.x / l.r;
          l.mesh.rotation.x = l.ph;
        }
      },
      nacht: (dunkel) => {
        kegelMat.opacity = dunkel * 0.22;
        lichtkegel.visible = dunkel > 0.05;
      },
    },
  );
  // Startlage, falls nie animiert wird
  stil.tick?.(40, 0.016);
  for (let i = 0; i < 200; i++) stil.tick?.(40 + i * 0.016, 0.016);
  return stil;
}

// ---- der Stil -------------------------------------------------------------------------------------------

const western: DorfStil = {
  id: 'western',
  gebaeude,
  deko,
  figur: { agent: cowboy, buergermeister: sheriff, bewohner },
  fahrzeug: (farbe, i) => (i % 3 === 0 ? postkutsche(farbe, i) : i % 3 === 1 ? reiter(farbe, i) : planwagen(farbe, i)),
  fahrzeugFarben: [W.rot, W.gruen, W.blau, W.senf, W.holz, W.ziegel, W.holzGrau, W.schindel],
  gelaende: {
    boden: (h) => ({ farbe: bodenFarbe(h) }),
    ufer: '#d9c08a',
    see: '#4f9fb0',
    wasserFeld: { oben: '#5aa9bf', grund: '#3a7388', steine: [W.fels, W.felsDunkel], schilf: '#9aa35a', seerosen: false },
    huegel: 1.45,
    wald: [
      // Saguaro
      { anteil: 3, teile: [{ geo: saguaroGeo, farben: [W.kaktus, '#5f8a4f', '#6f9a58'], y: 0, flach: true }], groesse: [0.7, 1.35] },
      // Salbeibusch
      { anteil: 4, teile: [{ geo: () => new THREE.IcosahedronGeometry(0.34, 0).scale(1.25, 0.6, 1.1).translate(0, 0.16, 0), farben: [W.salbei, '#a3a070', '#7f8a5c'], y: 0, flach: true }], groesse: [0.6, 1.3] },
      // Felsbrocken
      { anteil: 2.5, teile: [{ geo: () => new THREE.DodecahedronGeometry(0.42, 0).scale(1.2, 0.8, 1).translate(0, 0.2, 0), farben: [W.fels, W.felsHell, W.felsDunkel], y: 0, flach: true }], groesse: [0.5, 1.6] },
      // Mesquite: krummer Stamm, flache staubgrüne Krone
      {
        anteil: 1.5,
        teile: [
          { geo: stammGeo, farben: ['#6b5138', '#5a4530'], y: 0 },
          { geo: kroneGeo, farben: ['#8a9a55', '#7a8a4a', '#9aa35a'], y: 0, flach: true },
        ],
        groesse: [0.8, 1.3],
      },
      // trockene Grasbüschel
      { anteil: 3, teile: [{ geo: grasGeo, farben: ['#c9b061', '#b89c52', '#d6c07a'], y: 0, flach: true }], groesse: [0.7, 1.4] },
    ],
    waldDichte: 0.7,
    strasse: {
      belag: '#c2955c',
      markierung: null,
      zebra: null,
      bordstein: null,
      extra: (b, f) => {
        // Wagenspuren, Hufabdrücke, Kiesel
        const spur = (ry: number) => {
          for (const s of [-1, 1]) linie(b, quader(FELD, 0.006, 0.055), 0, 0.052, s * 0.2, { ry });
        };
        if (f.ow || !f.ns) spur(0);
        if (f.ns) spur(PI / 2);
        for (let i = 0; i < 3; i++) b.teil(kugel(0.03 + f.rnd() * 0.025, 5, 3), W.sandDunkel, (f.rnd() - 0.5) * 1.1, 0.052, (f.rnd() - 0.5) * 1.1, { sy: 0.5, keinSchatten: true });
        // Hufabdrücke
        if (f.rnd() < 0.5) {
          const quer = f.ns && !f.ow;
          for (let i = 0; i < 4; i++) {
            const lang = -0.3 + i * 0.2;
            const seit = i % 2 ? 0.05 : -0.04;
            linie(b, quader(0.05, 0.006, 0.04), quer ? seit : lang, 0.052, quer ? lang : seit);
          }
        }
      },
    },
    blumen: ['#e8c34a', '#e07a4a', '#f0e0b0'],
  },
  himmel: {
    tag: '#f1d3a0',
    abend: '#e8703a',
    nacht: '#1a1430',
    licht: { obenTag: '#ffe9c4', obenNacht: '#4a4a8a', bodenTag: '#c9955a', bodenNacht: '#2a1c18', sonne: '#ffd9a0', mond: '#b9c0ff' },
    sterne: 'nachts',
    wolken: '#fbe6c8',
    voegel: '#3a2a20',
    sicht: 1.0,
    fensterLicht: '#ffb04a',
    glas: '#7fa3b0',
    rauch: '#e6d6c0',
  },
  umland,
  wetter: 'normal',
  jahreszeiten: false,
};
export default western;
