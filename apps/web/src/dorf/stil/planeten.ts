import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { DekoArt } from '@dorf/shared';
import { Bausatz, glas, halbkugel, ikosaeder, kasten, kegel, kugel, quader, scheibe, torus, zylinder } from '../bausatz';
import { BODEN, FELD, PLATZ } from '../modelle';
import type { Bauer, DekoBauer, DorfStil, Fahrzeug, GebaeudeArt, Kostuem, Umland } from './typ';
import { drehend, dunkler, eigenesEntsorgen, fahrzeugAus, fenster, flamme, grundplatte, heller, himmelskoerper, kreisend, pendelnd, pendler, pulsierend, ringsum, schild, turmUhr, umlandAus, wehend, wippend } from './teile';

/**
 * E270 – Planeten: eine Kolonie auf einem fremden Planeten. Jedes Grundstück ist eine eigene kleine Welt (Biom) mit
 * passendem Boden, Kuppel- und Habitatbauten, Pflanzen und Gestein: Rathaus = Kristallwelt, Uni = Dschungel, Bibliothek = Eis,
 * Post = Wüste, Bank = Goldmond, Börse = Gasriese-Station, Corpshaus = Lava, Laden = Pilzwelt, Codehaus = Maschinenwelt,
 * Atelier = Regenbogen-/Korallenwelt, Hafen = Wasserwelt, Marktplatz = Treffpunkt aller Welten, Kirchturm = Observatorium.
 * Am Himmel ziehen große Planeten mit Ringen und Monden, draußen stehen Krater, Leuchtkristalle und eine Rakete am Startturm.
 */

const F = {
  huelle: '#e9ecf3', // Habitat-Weiß
  grau: '#b7bfd0',
  stahl: '#7b8499',
  dunkel: '#2c3046', // Paneele, Dichtungen, Reifen
  nacht: '#181a2a', // Bildschirme
  steg: '#8c93a9', // Gehsteig der Kolonie
  stegDunkel: '#596079',
  orange: '#f08a3c', // Akzent der Kolonie
  tuerkis: '#3fd6c8', // Leuchtakzent
  lila: '#8a63d2',
  gold: '#e3b23c',
  rot: '#dc5240',
  gruen: '#56c271',
  blau: '#3a9be8',
  solar: '#27408f',
  rosa: '#e85fa8',
  creme: '#f2e8dc',
};
const TAU = Math.PI * 2;
const HALB = Math.PI / 2;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Eine Welt: Farben für Boden, Gestein, Pflanzen und die Kuppel ihres Habitats */
interface Biom {
  boden: string;
  boden2: string;
  gestein: string;
  pflanze: string;
  pflanze2: string;
  leucht: string;
  kuppel: string;
}
const BIOM = {
  kristall: { boden: '#6c5ca6', boden2: '#8273bd', gestein: '#4b4082', pflanze: '#b991f5', pflanze2: '#7fe3f0', leucht: '#c9a6ff', kuppel: '#9a7be0' },
  dschungel: { boden: '#2f7a5a', boden2: '#3f9468', gestein: '#4a5f55', pflanze: F.gruen, pflanze2: F.rosa, leucht: '#b6ff6a', kuppel: '#35a877' },
  eis: { boden: '#cfe6f2', boden2: '#eef8fc', gestein: '#8fb4cf', pflanze: '#9fdcf2', pflanze2: '#6fb6e8', leucht: '#bff4ff', kuppel: '#6fbde6' },
  wueste: { boden: '#d9a868', boden2: '#e9c48c', gestein: '#b0764a', pflanze: '#7fa86a', pflanze2: '#e8703a', leucht: '#ffd27a', kuppel: '#e09a48' },
  gold: { boden: '#b99b4c', boden2: '#d6ba62', gestein: '#8a7238', pflanze: F.gold, pflanze2: '#fff0b0', leucht: '#ffd95a', kuppel: F.gold },
  gas: { boden: '#e6c49a', boden2: '#f5e2c8', gestein: '#c98a5a', pflanze: '#f0a070', pflanze2: '#b9688c', leucht: '#ffd0a0', kuppel: '#d98654' },
  lava: { boden: '#3a2f38', boden2: '#4c3a42', gestein: '#241c26', pflanze: '#ff7a2a', pflanze2: '#ffb02e', leucht: '#ff5a1a', kuppel: '#b8452f' },
  pilz: { boden: '#574878', boden2: '#6d5a94', gestein: '#3f3560', pflanze: F.rosa, pflanze2: '#6fe8d8', leucht: '#ff8ad8', kuppel: '#d8457a' },
  maschine: { boden: '#485066', boden2: '#5b647b', gestein: '#333a4c', pflanze: F.orange, pflanze2: F.tuerkis, leucht: '#5affc0', kuppel: '#5a6786' },
  koralle: { boden: '#ecd3c4', boden2: '#f7e6da', gestein: '#d9a79a', pflanze: '#ff7f8a', pflanze2: '#ffb347', leucht: '#ff9ad0', kuppel: '#f4f2fa' },
  wasser: { boden: '#2f8fb8', boden2: '#49a8cc', gestein: '#3d6f8f', pflanze: '#4fe0c0', pflanze2: '#8ad0ff', leucht: '#7ff5ff', kuppel: '#2f9fd0' },
} satisfies Record<string, Biom>;
const REGENBOGEN = [F.rot, F.orange, F.gold, F.gruen, F.blau, F.lila];

// ---- Bausteine -------------------------------------------------------------------------------------------

/** Grundstück einer Welt: Metallsteg der Kolonie außen, Biom-Boden innen, Flecken, Eckleuchten und ein Leuchtweg zur Schleuse */
function welt(b: Bausatz, bi: Biom, rnd: () => number, o: { weg?: number | false; wegX?: number; flecken?: number } = {}) {
  grundplatte(b, { rand: F.steg, flaeche: bi.boden, kante: F.stegDunkel });
  // Stegplatten und Eckleuchten
  for (let i = -3; i <= 3; i++)
    for (const s of [-1, 1]) {
      b.teil(quader(0.02, 0.006, 0.3), F.stegDunkel, i * 0.66, 0.164, s * 2.3, { keinSchatten: true });
      b.teil(quader(0.3, 0.006, 0.02), F.stegDunkel, s * 2.3, 0.164, i * 0.66, { keinSchatten: true });
    }
  for (const s of [-1, 1]) for (const q of [-1, 1]) b.teil(zylinder(0.07, 0.07, 0.02, 8), F.tuerkis, s * 2.3, 0.17, q * 2.3, { leuchten: F.tuerkis, keinSchatten: true });
  const n = o.flecken ?? 7;
  for (let i = 0; i < n; i++) b.teil(scheibe(0.22 + rnd() * 0.26, 9), bi.boden2, (rnd() - 0.5) * 3.3, BODEN + 0.006 + i * 0.0008, (rnd() - 0.5) * 3.3, { keinSchatten: true, sx: 1 + rnd() * 0.5, ry: rnd() * 3 });
  if (o.weg !== false) {
    const z0 = o.weg ?? 1.0;
    const z1 = PLATZ / 2 - 0.34;
    const x = o.wegX ?? 0;
    if (z1 > z0) {
      b.teil(quader(0.62, 0.016, z1 - z0), F.stegDunkel, x, BODEN + 0.014, (z0 + z1) / 2, { keinSchatten: true });
      for (const s of [-1, 1]) b.teil(quader(0.04, 0.018, z1 - z0), F.tuerkis, x + s * 0.31, BODEN + 0.015, (z0 + z1) / 2, { leuchten: F.tuerkis, keinSchatten: true });
    }
  }
}

interface HabOpt {
  x?: number;
  z?: number;
  r: number;
  h: number;
  kuppel: string;
  farbe?: string;
  name?: string;
  sy?: number;
  band?: string;
  /** runde Fenster ringsum: Zahl und Winkel des ersten/letzten (0 = vorn) */
  fensterN?: number;
  von?: number;
  bis?: number;
  y0?: number;
  metall?: boolean;
  rippen?: number;
  seg?: number;
}
/** Habitat: Fundamentring, Zylinderwand mit Zierband, Kuppel ('dach') mit Rippen, Bullaugen. Gibt die Oberkante zurück. */
function habitat(b: Bausatz, o: HabOpt): number {
  const y0 = o.y0 ?? BODEN;
  const x = o.x ?? 0;
  const z = o.z ?? 0;
  const sy = o.sy ?? 0.85;
  const seg = o.seg ?? 18;
  b.teil(zylinder(o.r * 1.07, o.r * 1.13, 0.16, seg), F.stahl, x, y0 + 0.08, z);
  b.teil(zylinder(o.r, o.r * 1.03, o.h, seg), o.farbe ?? F.huelle, x, y0 + o.h / 2, z);
  b.teil(zylinder(o.r * 1.02, o.r * 1.025, 0.07, seg), o.band ?? F.orange, x, y0 + o.h - 0.14, z);
  b.teil(zylinder(o.r * 1.02, o.r * 1.035, 0.04, seg), F.grau, x, y0 + 0.3, z);
  b.teil(zylinder(o.r * 1.06, o.r * 1.06, 0.09, seg), F.grau, x, y0 + o.h, z);
  b.teil(halbkugel(o.r * 0.98, 18), o.kuppel, x, y0 + o.h + 0.03, z, { sy, name: o.name ?? 'dach', ...(o.metall ? { metall: true } : {}) });
  const rip = o.rippen ?? 2;
  for (let i = 0; i < rip; i++) b.teil(torus(o.r * 0.985, 0.022), F.grau, x, y0 + o.h + 0.03, z, { ry: (i * Math.PI) / rip + 0.4, sy });
  const n = o.fensterN ?? 0;
  const von = o.von ?? -2.2;
  const bis = o.bis ?? 2.2;
  for (let i = 0; i < n; i++) {
    const a = n === 1 ? von : von + (i * (bis - von)) / (n - 1);
    fenster(b, x + Math.sin(a) * o.r * 1.005, y0 + o.h * 0.58, z + Math.cos(a) * o.r * 1.005, a, { rund: true, w: Math.min(0.3, o.h * 0.3), rahmen: F.stahl });
  }
  return y0 + o.h + 0.03 + o.r * 0.98 * sy;
}

/** Luftschleuse (Eingang): Vorbau mit Rundbogen, zweiflügelige Tür, Leuchtleiste, Bedienfeld und Rampe. Blick nach +z */
function schleuse(b: Bausatz, x: number, z: number, ry: number, o: { farbe?: string; y0?: number; licht?: string; s?: number } = {}) {
  const f = o.farbe ?? F.orange;
  const li = o.licht ?? F.tuerkis;
  b.mit(
    x,
    o.y0 ?? BODEN,
    z,
    ry,
    () => {
      b.teil(kasten(0.8, 0.98, 0.34, 0.06), F.grau, 0, 0.49, 0.03);
      b.teil(zylinder(0.4, 0.4, 0.34, 16), F.grau, 0, 0.98, 0.03, { rx: HALB });
      b.teil(kasten(0.54, 0.9, 0.06, 0.03), f, 0, 0.45, 0.2);
      b.teil(zylinder(0.27, 0.27, 0.06, 16), f, 0, 0.9, 0.2, { rx: HALB });
      b.teil(quader(0.02, 1.14, 0.014), F.dunkel, 0, 0.57, 0.232);
      for (const s of [-1, 1]) {
        b.teil(zylinder(0.065, 0.065, 0.02, 10), glas(), s * 0.13, 0.78, 0.232, { rx: HALB });
        b.teil(quader(0.2, 0.03, 0.014), dunkler(f, 0.12), s * 0.14, 0.3, 0.232);
      }
      b.teil(kasten(0.34, 0.05, 0.05, 0.015), li, 0, 1.3, 0.19, { leuchten: li });
      b.licht(0, 1.2, 0.35, 1.5);
      b.teil(kasten(0.1, 0.17, 0.03, 0.01), F.dunkel, 0.5, 0.62, 0.2);
      b.teil(quader(0.05, 0.03, 0.012), li, 0.5, 0.66, 0.218, { leuchten: li });
      b.teil(kasten(0.92, 0.06, 0.42, 0.02), F.stahl, 0, 0.03, 0.4);
      for (const s of [-1, 1]) b.teil(quader(0.03, 0.012, 0.4), F.orange, s * 0.4, 0.064, 0.4, { keinSchatten: true });
    },
    o.s ?? 1,
  );
}

/** Blinklicht (pulsiert) */
function blink(b: Bausatz, x: number, y: number, z: number, farbe: string = F.rot, s = 1, tempo = 3) {
  pulsierend(b, x, y, z, (u) => u.teil(kugel(0.05 * s, 8, 6), farbe, 0, 0, 0, { leuchten: farbe, keinSchatten: true }), { von: 0.45, bis: 1.35, tempo });
}

/** Antennenmast mit drehender Schüssel und Blinklicht */
function antenne(b: Bausatz, x: number, y: number, z: number, h = 0.9, o: { schuessel?: boolean; licht?: string | false } = {}) {
  b.teil(zylinder(0.018, 0.032, h, 6), F.stahl, x, y + h / 2, z);
  b.teil(zylinder(0.05, 0.06, 0.05, 8), F.dunkel, x, y + 0.025, z);
  if (o.schuessel !== false)
    drehend(
      b,
      x,
      y + h * 0.62,
      z,
      (u) => {
        u.teil(zylinder(0.2, 0.04, 0.09, 12), F.huelle, 0.1, 0.07, 0, { rz: -1.0 });
        u.teil(zylinder(0.008, 0.008, 0.2, 4), F.stahl, 0.2, 0.14, 0, { rz: -1.0 });
        u.teil(kugel(0.022, 6, 5), F.orange, 0.28, 0.19, 0);
      },
      { achse: 'y', tempo: 0.7 },
    );
  else for (const yy of [0.55, 0.75]) b.teil(quader(0.2 - (yy - 0.55) * 0.4, 0.012, 0.012), F.stahl, x, y + h * yy, z);
  if (o.licht !== false) blink(b, x, y + h + 0.04, z, o.licht ?? F.rot, 0.8);
}

/** Kristallgruppe: eine hohe Nadel und kleinere ringsum (leuchten nachts) */
function kristalle(b: Bausatz, x: number, z: number, s: number, rnd: () => number, farben: string[], o: { y0?: number; n?: number; matt?: boolean } = {}) {
  b.mit(
    x,
    o.y0 ?? BODEN,
    z,
    rnd() * 6,
    () => {
      const n = o.n ?? 4;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + rnd();
        const d = i ? 0.1 + rnd() * 0.12 : 0;
        const h = i ? 0.28 + rnd() * 0.35 : 0.75 + rnd() * 0.3;
        const f = farben[i % farben.length]!;
        const k = i ? 0.4 : 0.06;
        b.teil(kegel(0.07 + rnd() * 0.05, h, 5), f, Math.sin(a) * d, h / 2 - 0.02, Math.cos(a) * d, { rz: -Math.sin(a) * k, rx: Math.cos(a) * k, flach: true, ...(o.matt ? { glanz: true } : { leuchten: f }) });
      }
    },
    s,
  );
}

/** Leuchtpilz: Stiel, Hut mit hellem Saum und Punkten */
function pilz(b: Bausatz, x: number, z: number, s: number, hut: string, o: { y0?: number; stiel?: string; ohnePunkte?: boolean; name?: string } = {}) {
  b.mit(
    x,
    o.y0 ?? BODEN,
    z,
    x * 7 + z * 3,
    () => {
      b.teil(zylinder(0.05, 0.085, 0.4, 7), o.stiel ?? F.creme, 0, 0.2, 0);
      b.teil(zylinder(0.2, 0.25, 0.035, 10), heller(hut, 0.14), 0, 0.37, 0);
      b.teil(halbkugel(0.25, 12), hut, 0, 0.38, 0, { sy: 0.72, leuchten: hut, ...(o.name ? { name: o.name } : {}) });
      if (!o.ohnePunkte) for (let i = 0; i < 4; i++) b.teil(kugel(0.03, 6, 4), F.creme, Math.sin(i * 1.7) * 0.14, 0.5 - (i % 2) * 0.04, Math.cos(i * 1.7) * 0.14);
    },
    s,
  );
}

/** Ein Tentakel-Arm aus Gliedern, der sich nach außen und unten einrollt (im lokalen System: wächst nach +z) */
function ranke(b: Bausatz, farbe: string, y: number, glieder: number, lang: number, dick: number, start: number, frucht?: string) {
  let py = y;
  let pz = 0;
  let neig = start;
  for (let k = 0; k < glieder; k++) {
    const l = lang * (1 - k * 0.12);
    const dy = Math.cos(neig) * l;
    const dz = Math.sin(neig) * l;
    b.teil(zylinder(dick * (1 - (k + 1) * 0.16), dick * (1 - k * 0.16), l + 0.03, 6), farbe, 0, py + dy / 2, pz + dz / 2, { rx: neig });
    py += dy;
    pz += dz;
    neig += 0.55;
  }
  if (frucht) b.teil(kugel(dick * 1.25, 7, 5), frucht, 0, py, pz, { leuchten: frucht });
}
/** Tentakelbaum: dicker Stamm, Arme rollen sich ein, an den Spitzen Leuchtfrüchte */
function tentakelbaum(b: Bausatz, x: number, z: number, s: number, rnd: () => number, o: { stamm?: string; arm?: string; frucht?: string; y0?: number; arme?: number } = {}) {
  const arm = o.arm ?? BIOM.dschungel.pflanze;
  const n = o.arme ?? 5;
  b.mit(
    x,
    o.y0 ?? BODEN,
    z,
    rnd() * 6,
    () => {
      b.teil(zylinder(0.08, 0.14, 0.62, 7), o.stamm ?? '#3f6a58', 0, 0.31, 0);
      b.teil(kugel(0.13, 8, 6), o.stamm ?? '#3f6a58', 0, 0.62, 0);
      for (let i = 0; i < n; i++) b.mit(0, 0, 0, (i / n) * TAU + rnd() * 0.5, () => ranke(b, arm, 0.6, 4, 0.3 + rnd() * 0.08, 0.055, 0.25 + rnd() * 0.3, o.frucht ?? BIOM.dschungel.leucht));
    },
    s,
  );
}

/** Koralle: verzweigte Äste */
function koralle(b: Bausatz, x: number, z: number, s: number, farbe: string, rnd: () => number, y0 = BODEN) {
  b.mit(
    x,
    y0,
    z,
    rnd() * 6,
    () => {
      b.teil(zylinder(0.05, 0.07, 0.3, 6), farbe, 0, 0.15, 0);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU;
        const k = 0.45 + rnd() * 0.3;
        const l = 0.26 + rnd() * 0.16;
        b.teil(zylinder(0.03, 0.045, l, 5), farbe, Math.sin(a) * 0.09, 0.3 + l * 0.4, Math.cos(a) * 0.09, { rz: -Math.sin(a) * k, rx: Math.cos(a) * k });
        b.teil(kugel(0.045, 6, 5), heller(farbe, 0.1), Math.sin(a) * (0.09 + l * 0.6 * Math.sin(k)), 0.3 + l * 0.85, Math.cos(a) * (0.09 + l * 0.6 * Math.sin(k)));
      }
    },
    s,
  );
}

/** Gesteinsbrocken des Bioms (kantig) */
function brocken(b: Bausatz, x: number, z: number, s: number, rnd: () => number, f1: string, f2: string, y0 = BODEN) {
  b.mit(
    x,
    y0,
    z,
    rnd() * 6,
    () => {
      b.teil(ikosaeder(0.3, 0), f1, 0, 0.14, 0, { flach: true, sy: 0.7 });
      b.teil(ikosaeder(0.18, 0), f2, 0.26, 0.08, 0.12, { flach: true, sy: 0.8 });
      b.teil(ikosaeder(0.12, 0), f1, -0.22, 0.05, 0.16, { flach: true });
    },
    s,
  );
}

/** Krater: flacher Ringwall mit dunklem Grund */
function krater(b: Bausatz, x: number, z: number, r: number, wall: string, grund: string, y0 = BODEN) {
  b.teil(torus(r, r * 0.22), wall, x, y0 + 0.01, z, { rx: HALB, sz: 0.55, flach: true });
  b.teil(scheibe(r * 0.95, 12), grund, x, y0 + 0.012, z, { keinSchatten: true });
}

/** Drucktank: stehender Zylinder mit runden Kappen und Bändern */
function tank(b: Bausatz, x: number, y: number, z: number, r = 0.2, h = 0.6, farbe: string = F.huelle, band: string = F.orange) {
  b.teil(zylinder(r, r, h, 10), farbe, x, y + h / 2 + r * 0.3, z);
  b.teil(kugel(r, 10, 6), farbe, x, y + h + r * 0.3, z, { sy: 0.55 });
  b.teil(zylinder(r * 0.9, r * 1.05, r * 0.3, 10), F.stahl, x, y + r * 0.15, z);
  b.teil(zylinder(r * 1.03, r * 1.03, 0.05, 10), band, x, y + h * 0.6 + r * 0.3, z);
}

/** Frachtkiste der Kolonie: Kanten in Stahl, Leuchtpunkt */
function fracht(b: Bausatz, x: number, y: number, z: number, s = 1, farbe: string = F.orange, ry = 0.3) {
  b.mit(
    x,
    y,
    z,
    ry,
    () => {
      b.teil(kasten(0.32, 0.26, 0.32, 0.03), farbe, 0, 0.13, 0);
      for (const yy of [0.04, 0.22]) b.teil(quader(0.335, 0.03, 0.335), F.stahl, 0, yy, 0, { keinSchatten: true });
      b.teil(quader(0.1, 0.06, 0.01), F.huelle, 0, 0.13, 0.163, { keinSchatten: true });
    },
    s,
  );
}

/** Solarpaneel auf einem Mast, zur Sonne geneigt */
function solar(b: Bausatz, x: number, y: number, z: number, ry: number, s = 1) {
  b.mit(
    x,
    y,
    z,
    ry,
    () => {
      b.teil(zylinder(0.03, 0.04, 0.5, 6), F.stahl, 0, 0.25, 0);
      b.teil(kasten(0.8, 0.035, 0.5, 0.01), F.solar, 0, 0.56, 0, { rx: -0.55, glanz: true });
      for (let i = -1; i <= 1; i++) b.teil(quader(0.012, 0.04, 0.5), F.grau, i * 0.2, 0.565, 0, { rx: -0.55, keinSchatten: true });
      b.teil(quader(0.82, 0.04, 0.012), F.grau, 0, 0.565, 0, { rx: -0.55, keinSchatten: true });
    },
    s,
  );
}

/** Tafel der Kolonie: dunkler Bildschirm mit leuchtender Schrift */
function anzeige(b: Bausatz, text: string, x: number, y: number, z: number, ry: number, w: number, h: number, schrift: string = '#8ff5ea') {
  schild(b, text, x, y, z, ry, w, h, { grund: F.nacht, schrift, rahmen: F.stahl });
}

/** Leuchtpoller am Weg */
function poller(b: Bausatz, x: number, z: number, farbe: string = F.tuerkis, h = 0.42, y0 = BODEN) {
  b.teil(zylinder(0.035, 0.05, h, 6), F.stahl, x, y0 + h / 2, z);
  b.teil(zylinder(0.055, 0.055, 0.07, 8), farbe, x, y0 + h + 0.03, z, { leuchten: farbe });
  b.teil(zylinder(0.065, 0.065, 0.02, 8), F.dunkel, x, y0 + h + 0.075, z);
  b.licht(x, y0 + h + 0.05, z, 1.3);
}

/** Kleine Schwebedrohne, die um einen Punkt kreist */
function drohne(b: Bausatz, x: number, y: number, z: number, r: number, farbe: string = F.orange, tempo = 0.7) {
  kreisend(
    b,
    x,
    y,
    z,
    r,
    (u) => {
      u.teil(kasten(0.16, 0.07, 0.11, 0.03), F.huelle, 0, 0, 0);
      u.teil(kugel(0.03, 6, 5), farbe, 0.08, 0, 0, { leuchten: farbe });
      for (const s of [-1, 1]) u.teil(zylinder(0.07, 0.07, 0.012, 8), F.huelle, 0, 0.05, s * 0.11);
    },
    { tempo, hub: 0.1 },
  );
}

/** Dampfschlot/Lüfter: kurzes Rohr mit Haube; gibt den Rauchpunkt zurück */
function luefter(b: Bausatz, x: number, y: number, z: number, h = 0.35) {
  b.teil(zylinder(0.08, 0.1, h, 8), F.stahl, x, y + h / 2, z);
  b.teil(zylinder(0.12, 0.09, 0.07, 8), F.dunkel, x, y + h + 0.03, z);
  return V(x, y + h + 0.12, z);
}

/** Zahnrad in der x/y-Ebene (Achse z) */
function zahnrad(b: Bausatz, r: number, farbe: string, zaehne: number, dick = 0.1) {
  b.teil(zylinder(r, r, dick, 18), farbe, 0, 0, 0, { rx: HALB, metall: true });
  for (let i = 0; i < zaehne; i++) {
    const a = (i / zaehne) * TAU;
    b.teil(quader(r * 0.26, r * 0.3, dick), farbe, Math.cos(a) * r * 1.06, Math.sin(a) * r * 1.06, 0, { rz: a + HALB, metall: true });
  }
  b.teil(zylinder(r * 0.28, r * 0.28, dick + 0.06, 10), F.dunkel, 0, 0, 0, { rx: HALB });
  for (let i = 0; i < 3; i++) b.teil(zylinder(r * 0.16, r * 0.16, dick + 0.02, 8), F.dunkel, Math.cos(i * 2.094) * r * 0.62, Math.sin(i * 2.094) * r * 0.62, 0, { rx: HALB });
}
/** Farn-Fächer aus spitzen Wedeln */
function farn(b: Bausatz, x: number, z: number, s: number, farbe: string, y0 = BODEN) {
  b.mit(
    x,
    y0,
    z,
    x * 5 + z,
    () => {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        b.teil(kegel(0.06, 0.42, 4), farbe, Math.sin(a) * 0.11, 0.17, Math.cos(a) * 0.11, { rz: -Math.sin(a) * 0.75, rx: Math.cos(a) * 0.75, flach: true, sz: 0.4 });
      }
    },
    s,
  );
}
/** Kugelkaktus der Wüstenwelt mit Blüte */
function kugelkaktus(b: Bausatz, x: number, z: number, s: number, bi: Biom) {
  b.mit(
    x,
    BODEN,
    z,
    0,
    () => {
      b.teil(kugel(0.2, 10, 7), bi.pflanze, 0, 0.17, 0, { sy: 0.9 });
      for (let i = 0; i < 6; i++) b.teil(kegel(0.018, 0.09, 4), F.creme, Math.sin(i * 1.05) * 0.19, 0.2, Math.cos(i * 1.05) * 0.19, { rz: -Math.sin(i * 1.05) * 1.4, rx: Math.cos(i * 1.05) * 1.4 });
      b.teil(kugel(0.06, 7, 5), bi.pflanze2, 0, 0.37, 0, { leuchten: bi.pflanze2 });
    },
    s,
  );
}

// ---- Gebäude --------------------------------------------------------------------------------------------

/** Rathaus = Kristallwelt: Ratskuppel der Kolonie zwischen leuchtenden Kristallnadeln */
const rathaus: Bauer = (b, _g, rnd) => {
  const bi = BIOM.kristall;
  welt(b, bi, rnd, { weg: 1.55 });
  const mz = -0.4;
  const kr = [bi.pflanze, bi.pflanze2, bi.leucht];
  // Freitreppe und Ratskuppel
  b.teil(zylinder(1.82, 1.9, 0.09, 24), F.stahl, 0, BODEN + 0.045, mz);
  b.teil(zylinder(1.66, 1.72, 0.09, 24), F.grau, 0, BODEN + 0.135, mz);
  const y0 = BODEN + 0.18;
  const top = habitat(b, { z: mz, r: 1.42, h: 1.45, kuppel: bi.kuppel, sy: 0.95, band: F.gold, y0, rippen: 3, seg: 22 });
  for (let i = 0; i < 9; i++) {
    const a = -1.8 + i * 0.45;
    if (Math.abs(a) < 0.4) continue;
    fenster(b, Math.sin(a) * 1.43, y0 + 0.8, mz + Math.cos(a) * 1.43, a, { w: 0.28, h: 0.5, rahmen: F.stahl, bogen: true });
  }
  for (let i = 0; i < 16; i++) b.teil(kasten(0.1, 0.16, 0.1, 0.02), F.gold, Math.sin((i / 16) * TAU) * 1.47, y0 + 1.5, mz + Math.cos((i / 16) * TAU) * 1.47, { ry: (i / 16) * TAU, metall: true });
  // Laterne mit goldener Haube und Radar
  b.teil(zylinder(0.34, 0.42, 0.36, 10), F.huelle, 0, top + 0.1, mz);
  for (let k = 0; k < 4; k++) fenster(b, Math.sin(k * HALB + 0.78) * 0.38, top + 0.12, mz + Math.cos(k * HALB + 0.78) * 0.38, k * HALB + 0.78, { rund: true, w: 0.17, rahmen: F.stahl });
  b.teil(halbkugel(0.38, 12), F.gold, 0, top + 0.28, mz, { sy: 0.8, name: 'dach2', metall: true });
  antenne(b, 0, top + 0.56, mz, 1.0);
  // Ratssäle links und rechts
  for (const s of [-1, 1]) {
    habitat(b, { x: s * 1.5, z: mz - 0.5, r: 0.58, h: 0.85, kuppel: bi.pflanze, name: 'dach2', fensterN: 3, von: s * 0.4, bis: s * 2.1, rippen: 1, seg: 12 });
    b.teil(kugel(0.06, 8, 6), F.gold, s * 1.5, BODEN + 0.85 + 0.03 + 0.5 + 0.04, mz - 0.5, { metall: true });
  }
  // Eingang: Schleuse, Vordach, Tafel, Hologramm des Planeten
  schleuse(b, 0, mz + 1.36, 0, { farbe: F.lila, y0, s: 1.12 });
  for (const s of [-1, 1]) {
    b.teil(zylinder(0.07, 0.09, 1.5, 8), F.grau, s * 0.62, y0 + 0.75, mz + 1.68);
    b.teil(kegel(0.09, 0.3, 5), bi.pflanze2, s * 0.62, y0 + 1.65, mz + 1.68, { flach: true, leuchten: bi.pflanze2 });
    b.licht(s * 0.62, y0 + 1.6, mz + 1.68, 1.5);
  }
  b.teil(kasten(1.5, 0.07, 0.5, 0.02), F.gold, 0, y0 + 1.52, mz + 1.55, { metall: true });
  anzeige(b, 'KOLONIE-RAT', 0, y0 + 1.75, mz + 1.6, 0, 1.2, 0.24, '#e2ccff');
  b.teil(zylinder(0.09, 0.14, 0.1, 8), F.dunkel, 0, y0 + 1.94, mz + 1.5);
  wippend(
    b,
    0,
    y0 + 2.32,
    mz + 1.5,
    (u) => {
      u.teil(kugel(0.17, 12, 8), bi.pflanze2, 0, 0, 0, { leuchten: bi.pflanze2, transparent: 0.8 });
      u.teil(torus(0.28, 0.018), F.gold, 0, 0, 0, { rx: HALB - 0.4, leuchten: F.gold });
    },
    { hub: 0.04, dreh: 0.7 },
  );
  // Banner der Kolonie
  for (const s of [-1, 1])
    wehend(
      b,
      s * 0.98,
      y0 + 1.36,
      mz + 1.12,
      (u) => {
        u.teil(quader(0.34, 0.035, 0.035), F.stahl, 0, 0, 0);
        u.teil(quader(0.28, 0.78, 0.014), F.lila, 0, -0.4, 0);
        u.teil(zylinder(0.08, 0.08, 0.016, 10), F.gold, 0, -0.32, 0.01, { rx: HALB });
        u.teil(kegel(0.14, 0.14, 3), F.lila, 0, -0.85, 0, { rz: Math.PI, sz: 0.1 });
      },
      { staerke: 0.09, ry: s * 0.72 },
    );
  // Kristalle: große Nadeln hinten, kleine am Weg, ein schwebender Leitkristall
  kristalle(b, 1.15, -2.0, 2.7, rnd, kr, { n: 5 });
  kristalle(b, -1.25, -1.95, 2.1, rnd, kr, { n: 5 });
  kristalle(b, -2.0, 0.55, 1.2, rnd, kr);
  kristalle(b, 2.02, -0.2, 0.9, rnd, kr);
  kristalle(b, -1.35, 1.6, 0.6, rnd, kr, { n: 3 });
  b.teil(zylinder(0.2, 0.26, 0.24, 6), bi.gestein, 1.72, BODEN + 0.12, 1.2);
  b.teil(torus(0.17, 0.02), bi.leucht, 1.72, BODEN + 0.25, 1.2, { rx: HALB, leuchten: bi.leucht });
  wippend(b, 1.72, BODEN + 0.72, 1.2, (u) => u.teil(ikosaeder(0.17, 0), bi.leucht, 0, 0, 0, { sy: 1.7, flach: true, leuchten: bi.leucht }), { hub: 0.06, dreh: 0.9, tempo: 1.4 });
  b.licht(1.72, BODEN + 0.7, 1.2, 1.8);
  for (let i = 0; i < 7; i++) b.teil(kegel(0.035, 0.12, 4), kr[i % 3]!, (rnd() - 0.5) * 4, BODEN + 0.05, 1.1 + rnd() * 0.7, { flach: true, leuchten: kr[i % 3]!, rz: rnd() - 0.5 });
  const rauch = luefter(b, 1.5, BODEN + 1.3, mz - 0.5, 0.3);
  return { rauch: [rauch], hoehe: top + 1.8, anker: { fahne: [2.15, BODEN, 2.05] } };
};

/** Uni = Dschungelwelt: Akademie-Kuppel mit Atom-Hologramm, Gewächshaus, Tentakelbäume, Freiluft-Hörsaal */
const uni: Bauer = (b, _g, rnd) => {
  const bi = BIOM.dschungel;
  welt(b, bi, rnd, { weg: 0.95, wegX: -0.6 });
  const hx = -0.6;
  const hz = -0.55;
  const top = habitat(b, { x: hx, z: hz, r: 1.2, h: 1.35, kuppel: bi.kuppel, band: F.gold, rippen: 3 });
  for (let i = 0; i < 7; i++) {
    const a = -1.5 + i * 0.5;
    if (Math.abs(a) < 0.4) continue;
    fenster(b, hx + Math.sin(a) * 1.21, BODEN + 0.78, hz + Math.cos(a) * 1.21, a, { w: 0.26, h: 0.46, rahmen: F.stahl, bogen: true });
  }
  schleuse(b, hx, hz + 1.14, 0, { farbe: F.gruen });
  anzeige(b, 'AKADEMIE', hx, BODEN + 1.72, hz + 1.2, 0, 1.0, 0.22, '#c8ff8a');
  for (const s of [-1, 1]) b.teil(quader(0.03, 0.2, 0.2), F.stahl, hx + s * 0.4, BODEN + 1.66, hz + 1.1);
  // Atom-Hologramm über der Kuppel
  b.teil(zylinder(0.03, 0.05, 0.5, 6), F.stahl, hx, top + 0.22, hz);
  b.lebendig(
    hx,
    top + 0.85,
    hz,
    (u) => {
      for (let i = 0; i < 3; i++) u.teil(torus(0.44, 0.018), F.tuerkis, 0, 0, 0, { rz: (i * Math.PI) / 3, ry: i * 0.5, sy: 0.42, leuchten: F.tuerkis });
      u.teil(kugel(0.11, 10, 8), F.rosa, 0, 0, 0, { leuchten: F.rosa });
    },
    (obj, t) => {
      obj.rotation.y = t * 0.6;
      obj.rotation.x = Math.sin(t * 0.4) * 0.3;
    },
  );
  b.licht(hx, top + 0.85, hz, 2);
  // Lianen an der Kuppel
  for (const a of [-2.4, -1.95, 2.3, 2.75]) {
    const lx = hx + Math.sin(a) * 1.24;
    const lz = hz + Math.cos(a) * 1.24;
    b.teil(zylinder(0.022, 0.022, 0.9, 5), bi.pflanze, lx, BODEN + 0.95, lz);
    for (let i = 0; i < 3; i++) b.teil(kugel(0.06, 6, 4), i % 2 ? bi.pflanze : '#3f6a58', lx + Math.sin(a) * 0.04, BODEN + 0.6 + i * 0.3, lz + Math.cos(a) * 0.04, { sy: 0.6 });
  }
  // Gewächshaus mit Glaskuppel
  const gx = 1.25;
  const gz = -0.15;
  b.teil(zylinder(0.86, 0.92, 0.36, 16), F.huelle, gx, BODEN + 0.18, gz);
  b.teil(zylinder(0.9, 0.9, 0.07, 16), F.orange, gx, BODEN + 0.36, gz);
  b.teil(scheibe(0.78, 14), '#3f6a58', gx, BODEN + 0.4, gz, { keinSchatten: true });
  tentakelbaum(b, gx - 0.1, gz - 0.1, 0.62, rnd, { y0: BODEN + 0.38, arme: 4 });
  pilz(b, gx + 0.38, gz + 0.3, 0.7, F.rosa, { y0: BODEN + 0.38, ohnePunkte: true });
  farn(b, gx - 0.4, gz + 0.35, 0.8, bi.pflanze, BODEN + 0.38);
  b.teil(halbkugel(0.84, 18), '#c8fff0', gx, BODEN + 0.4, gz, { transparent: 0.28, glanz: true, keinSchatten: true });
  for (let i = 0; i < 3; i++) b.teil(torus(0.845, 0.018), F.grau, gx, BODEN + 0.4, gz, { ry: (i * Math.PI) / 3 });
  b.teil(zylinder(0.24, 0.24, 0.55, 10), F.grau, 0.5, BODEN + 0.42, -0.3, { rz: HALB });
  fenster(b, gx, BODEN + 0.2, gz + 0.9, 0, { w: 0.34, h: 0.14, rahmen: F.stahl, leuchten: bi.leucht });
  // Leuchtkäfer kreist ums Gewächshaus
  kreisend(
    b,
    gx,
    BODEN + 1.55,
    gz,
    0.95,
    (u) => {
      u.teil(kugel(0.045, 6, 5), bi.leucht, 0, 0, 0, { leuchten: bi.leucht });
      for (const s of [-1, 1]) u.teil(kasten(0.07, 0.008, 0.09, 0.003), F.creme, -0.02, 0.03, s * 0.06, { rx: s * 0.5 });
    },
    { tempo: 1.2, hub: 0.14 },
  );
  // Dschungel: ein Baum wiegt sich, die anderen stehen
  b.lebendig(
    -1.85,
    BODEN,
    -1.75,
    (u) => tentakelbaum(u, 0, 0, 2.0, rnd, { y0: 0, frucht: F.rosa }),
    (obj, t) => {
      obj.rotation.z = Math.sin(t * 0.8) * 0.04;
      obj.rotation.x = Math.sin(t * 0.63 + 1) * 0.03;
    },
  );
  tentakelbaum(b, 1.95, -1.85, 1.5, rnd);
  tentakelbaum(b, -2.0, 0.75, 0.95, rnd, { frucht: F.rosa });
  farn(b, -1.75, -0.6, 1.2, bi.pflanze);
  farn(b, 0.35, -1.95, 1.4, '#3f6a58');
  farn(b, 2.05, 0.95, 1.0, bi.pflanze);
  for (const [px, pz] of [[-1.5, 1.55], [0.15, 0.85], [2.0, -0.9]] as const) {
    b.teil(zylinder(0.015, 0.02, 0.3, 5), bi.pflanze, px, BODEN + 0.15, pz);
    b.teil(kugel(0.07, 7, 5), F.rosa, px, BODEN + 0.33, pz, { leuchten: F.rosa });
  }
  // Freiluft-Hörsaal: Holo-Tafel und Hocker
  b.mit(1.2, BODEN, 1.22, -0.25, () => {
    for (const s of [-1, 1]) b.teil(zylinder(0.025, 0.035, 0.95, 6), F.stahl, s * 0.42, 0.47, 0);
    anzeige(b, 'E = m · c²', 0, 0.82, 0.02, 0, 0.82, 0.42, '#c8ff8a');
    b.teil(kasten(0.9, 0.05, 0.1, 0.02), F.dunkel, 0, 0.56, 0.02);
  });
  for (const [sx, sz] of [[0.55, 1.68], [1.05, 1.76], [1.55, 1.7]] as const) {
    b.teil(zylinder(0.11, 0.09, 0.16, 8), F.huelle, sx, BODEN + 0.08, sz);
    b.teil(zylinder(0.115, 0.115, 0.03, 8), F.orange, sx, BODEN + 0.17, sz);
  }
  const rauch = luefter(b, hx - 0.55, BODEN + 1.9, hz - 0.6, 0.4);
  return { rauch: [rauch], hoehe: top + 1.5 };
};

/** Bibliothek = Eiswelt: Datenturm mit Buchrücken-Regalen ringsum, Iglu-Lesesaal, schwebende Holo-Bücher */
const bibliothek: Bauer = (b, _g, rnd) => {
  const bi = BIOM.eis;
  welt(b, bi, rnd, { weg: 0.95, wegX: 1.05 });
  const tx = -0.75;
  const tz = -0.55;
  b.teil(zylinder(1.08, 1.16, 0.16, 18), F.stahl, tx, BODEN + 0.08, tz);
  b.teil(zylinder(0.95, 1.0, 2.9, 18), F.huelle, tx, BODEN + 1.45, tz);
  // drei Regalbänder mit bunten Buchrücken
  const ruecken = [F.rot, F.blau, F.gold, F.lila, F.gruen, F.orange];
  [0.98, 1.66, 2.34].forEach((yy, r) => {
    b.teil(zylinder(0.965, 0.985, 0.44, 18), F.dunkel, tx, BODEN + yy, tz);
    b.teil(zylinder(1.03, 1.03, 0.035, 18), F.grau, tx, BODEN + yy - 0.22, tz);
    for (let i = 0; i < 20; i++) {
      const a = -2.2 + (i * 4.4) / 19;
      const h = 0.24 + ((i * 7 + r * 3) % 4) * 0.035;
      b.teil(quader(0.11, h, 0.06), ruecken[(i * 5 + r * 2) % ruecken.length]!, tx + Math.sin(a) * 0.99, BODEN + yy - 0.2 + h / 2, tz + Math.cos(a) * 0.99, { ry: a });
    }
  });
  for (const a of [-1.2, -0.4, 0.4, 1.2]) fenster(b, tx + Math.sin(a) * 0.985, BODEN + 2.72, tz + Math.cos(a) * 0.975, a, { rund: true, w: 0.2, rahmen: F.stahl });
  anzeige(b, 'ARCHIV', tx, BODEN + 0.48, tz + 1.0, 0, 0.86, 0.24, '#bff4ff');
  // Eiskuppel mit Zapfen
  b.teil(zylinder(1.04, 1.0, 0.1, 18), F.grau, tx, BODEN + 2.92, tz);
  b.teil(halbkugel(0.98, 18), bi.kuppel, tx, BODEN + 2.95, tz, { sy: 0.85, name: 'dach' });
  for (let i = 0; i < 2; i++) b.teil(torus(0.985, 0.022), F.grau, tx, BODEN + 2.95, tz, { ry: i * HALB + 0.4, sy: 0.85 });
  for (let i = 0; i < 14; i++) b.teil(kegel(0.035, 0.14 + (i % 3) * 0.06, 5), bi.boden2, tx + Math.sin((i / 14) * TAU) * 1.03, BODEN + 2.82 - (i % 3) * 0.03, tz + Math.cos((i / 14) * TAU) * 1.03, { rz: Math.PI, glanz: true });
  const top = BODEN + 2.95 + 0.98 * 0.85;
  // Datenring dreht sich über der Kuppel
  b.teil(zylinder(0.025, 0.04, 0.5, 6), F.stahl, tx, top + 0.2, tz);
  drehend(
    b,
    tx,
    top + 0.5,
    tz,
    (u) => {
      u.teil(torus(0.4, 0.022), bi.leucht, 0, 0, 0, { rx: HALB, leuchten: bi.leucht });
      for (let i = 0; i < 4; i++) u.teil(kasten(0.12, 0.16, 0.04, 0.01), F.huelle, Math.sin(i * HALB) * 0.4, 0, Math.cos(i * HALB) * 0.4, { ry: i * HALB });
    },
    { achse: 'y', tempo: 0.5 },
  );
  blink(b, tx, top + 0.5, tz, bi.leucht, 1.2, 2);
  // Iglu-Lesesaal mit Tunnel
  const ix = 1.05;
  const iz = -0.3;
  b.teil(zylinder(1.0, 1.04, 0.14, 16), bi.gestein, ix, BODEN + 0.07, iz);
  b.teil(halbkugel(0.95, 16), bi.boden2, ix, BODEN + 0.1, iz, { name: 'dach2' });
  for (const [yy, rr] of [[0.38, 0.9], [0.66, 0.72], [0.88, 0.42]] as const) b.teil(torus(rr, 0.014), bi.gestein, ix, BODEN + yy, iz, { rx: HALB });
  for (let i = 0; i < 6; i++) b.teil(quader(0.014, 0.3, 0.02), bi.gestein, ix + Math.sin(i * 1.05 + 0.3) * 0.93, BODEN + 0.24, iz + Math.cos(i * 1.05 + 0.3) * 0.93, { ry: i * 1.05 + 0.3 });
  schleuse(b, ix, iz + 0.86, 0, { farbe: F.blau, s: 0.82 });
  fenster(b, ix + 0.72, BODEN + 0.5, iz + 0.6, 0.88, { rund: true, w: 0.24, rahmen: F.stahl });
  // Holo-Bücher schweben über ihren Projektoren
  for (const [bx, bz, by, f] of [[-0.25, 1.25, 0.85, bi.leucht], [0.3, 1.6, 1.1, '#ffe9a8'], [-0.8, 1.62, 0.7, bi.leucht]] as const) {
    b.teil(zylinder(0.13, 0.16, 0.06, 10), F.dunkel, bx, BODEN + 0.03, bz);
    b.teil(zylinder(0.09, 0.09, 0.015, 10), f, bx, BODEN + 0.066, bz, { leuchten: f });
    wippend(
      b,
      bx,
      BODEN + by,
      bz,
      (u) => {
        for (const s of [-1, 1]) u.teil(kasten(0.17, 0.014, 0.24, 0.005), f, s * 0.08, 0.025, 0, { rz: s * 0.32, leuchten: f, transparent: 0.85 });
      },
      { hub: 0.07, dreh: 0.5, tempo: 1.1 },
    );
  }
  // Eis: Nadeln, Schneehaufen, Eisbank mit Büchern, ein Schneeflausch hüpft herum
  const eis = [bi.boden2, bi.pflanze, bi.pflanze2];
  kristalle(b, -2.0, 1.15, 1.3, rnd, eis, { matt: true });
  kristalle(b, 1.95, -1.9, 1.9, rnd, eis, { matt: true, n: 5 });
  kristalle(b, -1.95, -1.95, 1.3, rnd, eis, { matt: true });
  for (const [sx, sz, s] of [[2.0, 1.2, 1], [-1.6, 0.45, 0.8], [0.2, -2.0, 1.2], [1.6, 1.65, 0.6]] as const) b.teil(kugel(0.3 * s, 8, 6), bi.boden2, sx, BODEN + 0.02, sz, { sy: 0.4 });
  b.teil(kasten(0.8, 0.22, 0.3, 0.05), bi.pflanze, -1.45, BODEN + 0.11, 1.1, { glanz: true, ry: 0.3 });
  for (let i = 0; i < 3; i++) b.teil(kasten(0.2, 0.05, 0.15, 0.01), ruecken[i]!, -1.5, BODEN + 0.25 + i * 0.05, 1.1, { ry: 0.3 + i * 0.4 });
  pendler(
    b,
    -0.9,
    BODEN,
    0.82,
    1.3,
    (u) => {
      u.teil(kugel(0.1, 8, 6), F.huelle, 0, 0.1, 0);
      for (const s of [-1, 1]) {
        u.teil(kugel(0.016, 5, 4), F.dunkel, 0.085, 0.13, s * 0.04);
        u.teil(kegel(0.03, 0.09, 4), F.huelle, -0.02, 0.21, s * 0.05);
      }
    },
    { tempo: 0.3, huepfen: 0.07 },
  );
  const rauch = luefter(b, tx - 0.45, BODEN + 3.45, tz - 0.5, 0.35);
  return { rauch: [rauch], hoehe: top + 0.9 };
};

/** Post = Wüstenwelt: Poststation mit Paketdrohne über dem Landeplatz und Rohrpost-Turm */
const post: Bauer = (b, _g, rnd) => {
  const bi = BIOM.wueste;
  welt(b, bi, rnd, { weg: 0.85, wegX: -0.8 });
  const hx = -0.8;
  const hz = -0.6;
  const top = habitat(b, { x: hx, z: hz, r: 1.1, h: 1.2, kuppel: bi.kuppel, band: F.rot });
  for (const a of [-1.95, -1.25, -0.62, 0.62, 1.25]) fenster(b, hx + Math.sin(a) * 1.105, BODEN + 0.72, hz + Math.cos(a) * 1.105, a, { rund: true, w: 0.3, rahmen: F.stahl });
  schleuse(b, hx, hz + 1.04, 0, { farbe: F.gold });
  // Brief-Zeichen über der Schleuse, großes POST-Schild auf der Kuppel
  b.mit(hx, BODEN + 1.72, hz + 1.08, 0, () => {
    b.teil(kasten(0.6, 0.4, 0.05, 0.03), F.huelle, 0, 0, 0);
    for (const s of [-1, 1]) b.teil(quader(0.36, 0.03, 0.02), F.rot, s * 0.14, 0.07, 0.03, { rz: -s * 0.55 });
    b.teil(kasten(0.66, 0.46, 0.03, 0.03), F.rot, 0, 0, -0.02);
  });
  for (const s of [-1, 1]) b.teil(zylinder(0.025, 0.03, 0.5, 6), F.stahl, hx + s * 0.38, top + 0.05, hz);
  anzeige(b, 'POST', hx, top + 0.42, hz, 0, 1.0, 0.36, '#ffd27a');
  // Landeplatz mit Paketdrohne
  const lx = 1.25;
  const lz = 0.4;
  b.teil(zylinder(0.86, 0.92, 0.1, 8), F.dunkel, lx, BODEN + 0.05, lz, { ry: 0.39 });
  b.teil(zylinder(0.7, 0.7, 0.012, 20), F.orange, lx, BODEN + 0.103, lz);
  b.teil(zylinder(0.62, 0.62, 0.014, 20), F.dunkel, lx, BODEN + 0.104, lz);
  for (const s of [-1, 1]) b.teil(quader(0.07, 0.012, 0.5), F.huelle, lx + s * 0.18, BODEN + 0.115, lz, { keinSchatten: true });
  b.teil(quader(0.36, 0.012, 0.07), F.huelle, lx, BODEN + 0.115, lz, { keinSchatten: true });
  for (let i = 0; i < 4; i++) b.teil(zylinder(0.04, 0.04, 0.03, 6), F.tuerkis, lx + Math.sin(i * HALB + 0.78) * 0.8, BODEN + 0.11, lz + Math.cos(i * HALB + 0.78) * 0.8, { leuchten: F.tuerkis });
  wippend(
    b,
    lx,
    BODEN + 1.35,
    lz,
    (u) => {
      u.teil(kasten(0.44, 0.14, 0.3, 0.05), F.huelle, 0, 0, 0);
      u.teil(quader(0.46, 0.04, 0.31), F.orange, 0, 0.0, 0);
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          u.teil(quader(0.2, 0.025, 0.025), F.dunkel, sx * 0.26, 0.05, sz * 0.2, { ry: sx * sz * 0.6 });
          u.teil(zylinder(0.14, 0.14, 0.014, 10), F.dunkel, sx * 0.34, 0.09, sz * 0.26);
        }
      u.teil(quader(0.012, 0.3, 0.012), F.dunkel, 0, -0.2, 0);
      u.teil(kasten(0.24, 0.18, 0.22, 0.02), F.orange, 0, -0.42, 0);
      u.teil(quader(0.25, 0.03, 0.23), F.huelle, 0, -0.42, 0);
    },
    { hub: 0.14, tempo: 1.0, schaukel: 0.05 },
  );
  // Rohrpost-Turm: die Kapsel saust nach oben
  const rx = 1.55;
  const rz = -1.5;
  b.teil(kasten(0.5, 0.3, 0.5, 0.05), F.dunkel, rx, BODEN + 0.15, rz);
  b.teil(zylinder(0.17, 0.17, 2.6, 10), '#bfe9ff', rx, BODEN + 1.6, rz, { transparent: 0.28, glanz: true, keinSchatten: true });
  for (const yy of [0.32, 1.2, 2.05, 2.9]) b.teil(zylinder(0.19, 0.19, 0.06, 10), F.stahl, rx, BODEN + yy, rz);
  b.teil(kugel(0.2, 10, 6), F.orange, rx, BODEN + 2.95, rz, { sy: 0.6 });
  b.teil(zylinder(0.06, 0.06, 1.3, 6), F.grau, rx - 0.6, BODEN + 2.75, rz + 0.3, { rz: HALB + 0.35, ry: 0.45 });
  b.lebendig(
    rx,
    BODEN + 0.45,
    rz,
    (u) => {
      u.teil(zylinder(0.11, 0.11, 0.24, 8), F.rot, 0, 0, 0);
      for (const s of [-1, 1]) u.teil(kugel(0.11, 8, 5), F.huelle, 0, s * 0.12, 0, { sy: 0.6 });
    },
    (obj, t) => {
      const p = (t * 0.3) % 1;
      obj.position.y = p < 0.7 ? Math.pow(p / 0.7, 2) * 2.2 : (1 - (p - 0.7) / 0.3) * 2.2;
    },
  );
  // Postfächer und Pakete
  b.mit(0.2, BODEN, 0.92, 0.25, () => {
    b.teil(kasten(0.74, 0.74, 0.26, 0.03), F.blau, 0, 0.37, 0);
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 3; c++) {
        b.teil(kasten(0.19, 0.19, 0.02, 0.01), F.huelle, -0.23 + c * 0.23, 0.14 + r * 0.23, 0.135);
        b.teil(quader(0.1, 0.02, 0.01), F.dunkel, -0.23 + c * 0.23, 0.17 + r * 0.23, 0.148);
      }
    b.teil(kasten(0.8, 0.05, 0.32, 0.02), F.grau, 0, 0.76, 0);
  });
  fracht(b, -1.95, BODEN, 1.15, 1.0, F.orange, 0.2);
  fracht(b, -1.7, BODEN, 1.5, 0.8, F.gold, 0.8);
  fracht(b, -1.92, BODEN + 0.26, 1.17, 0.7, F.rot, 0.6);
  // Windsack
  b.teil(zylinder(0.025, 0.035, 1.7, 6), F.stahl, 2.1, BODEN + 0.85, -0.55);
  wehend(
    b,
    2.1,
    BODEN + 1.68,
    -0.55,
    (u) => {
      for (let i = 0; i < 4; i++) u.teil(zylinder(0.1 - i * 0.018, 0.118 - i * 0.018, 0.14, 8), i % 2 ? F.huelle : F.orange, -0.09 - i * 0.14, 0, 0, { rz: HALB });
    },
    { achse: 'y', staerke: 0.45, tempo: 1.1 },
  );
  // Wüste: Dünen, Felsbogen, Kugelkakteen
  for (const [dx, dz, s] of [[-1.9, -1.85, 1.2], [0.2, -2.0, 1.0], [2.0, 1.55, 0.6]] as const) b.teil(kugel(0.5 * s, 10, 6), bi.boden2, dx, BODEN, dz, { sy: 0.3, sx: 1.4 });
  b.teil(ikosaeder(0.24, 0), bi.gestein, 0.35, BODEN + 0.4, -1.8, { flach: true, sy: 2.2 });
  b.teil(ikosaeder(0.2, 0), bi.gestein, 1.0, BODEN + 0.34, -1.9, { flach: true, sy: 2.0 });
  b.teil(ikosaeder(0.3, 0), bi.gestein, 0.66, BODEN + 0.9, -1.85, { flach: true, sx: 1.7, sy: 0.55 });
  kugelkaktus(b, -2.02, 0.35, 1.0, bi);
  kugelkaktus(b, 0.55, 1.68, 0.6, bi);
  kugelkaktus(b, 2.05, -1.0, 0.75, bi);
  const rauch = luefter(b, hx - 0.5, BODEN + 1.75, hz - 0.55, 0.35);
  return { rauch: [rauch], hoehe: top + 1.0 };
};

/** Marktplatz = Treffpunkt aller Welten: vier Stände aus vier Welten um den Brunnen mit dem schwebenden Planeten */
const marktplatz: Bauer = (b, _g, rnd) => {
  grundplatte(b, { rand: F.steg, flaeche: '#474c68', kante: F.stegDunkel, fugen: '#3b405a', platten: 8 });
  const welten = [BIOM.kristall, BIOM.dschungel, BIOM.eis, BIOM.wueste];
  welten.forEach((w, i) => b.teil(scheibe(0.98, 18), w.boden, (i % 2 ? 1 : -1) * 1.12, BODEN + 0.011, (i < 2 ? -1 : 1) * 1.12, { keinSchatten: true }));
  b.teil(torus(1.0, 0.02), F.tuerkis, 0, BODEN + 0.02, 0.1, { rx: HALB, leuchten: F.tuerkis });
  // Brunnen: leuchtendes Becken, darüber schwebt ein kleiner Ringplanet
  b.teil(zylinder(0.64, 0.72, 0.3, 16), F.grau, 0, BODEN + 0.15, 0.1);
  b.teil(zylinder(0.68, 0.68, 0.05, 16), F.huelle, 0, BODEN + 0.3, 0.1);
  b.teil(zylinder(0.56, 0.56, 0.02, 16), BIOM.wasser.leucht, 0, BODEN + 0.325, 0.1, { leuchten: BIOM.wasser.boden, glanz: true });
  b.teil(zylinder(0.07, 0.13, 0.45, 8), F.stahl, 0, BODEN + 0.5, 0.1);
  b.teil(zylinder(0.14, 0.07, 0.08, 8), F.dunkel, 0, BODEN + 0.75, 0.1);
  b.licht(0, BODEN + 0.6, 0.1, 2.4);
  wippend(
    b,
    0,
    BODEN + 1.3,
    0.1,
    (u) => {
      u.teil(kugel(0.3, 14, 10), BIOM.wueste.kuppel, 0, 0, 0);
      for (const [yy, rr] of [[0.12, 0.28], [-0.08, 0.3]] as const) u.teil(torus(rr, 0.02), BIOM.wueste.boden2, 0, yy, 0, { rx: HALB });
      u.teil(torus(0.48, 0.035), F.gold, 0, 0, 0, { rx: HALB - 0.35, sz: 0.25 });
      u.teil(kugel(0.07, 8, 6), F.gold, 0.62, 0.12, 0);
    },
    { hub: 0.06, dreh: 0.5, tempo: 1.0 },
  );
  pulsierend(
    b,
    0,
    BODEN + 0.33,
    0.1,
    (u) => {
      for (let i = 0; i < 6; i++) u.teil(zylinder(0.012, 0.028, 0.5, 5), BIOM.wasser.leucht, Math.sin(i * 1.05) * 0.36, 0.25, Math.cos(i * 1.05) * 0.36, { leuchten: BIOM.wasser.leucht, transparent: 0.7, keinSchatten: true });
    },
    { von: 0.55, bis: 1.2, tempo: 2.2, nurY: true },
  );
  // Stände: Theke, Schirmkuppel, Waren der jeweiligen Welt
  const stand = (x: number, z: number, ry: number, w: Biom, art: number) =>
    b.mit(x, BODEN, z, ry, () => {
      b.teil(kasten(1.0, 0.5, 0.5, 0.06), F.huelle, 0, 0.25, 0);
      b.teil(quader(1.01, 0.08, 0.51), w.kuppel, 0, 0.36, 0);
      b.teil(kasten(1.08, 0.05, 0.58, 0.02), F.grau, 0, 0.52, 0);
      b.teil(zylinder(0.03, 0.04, 1.3, 6), F.stahl, 0, 0.65, -0.22);
      b.teil(halbkugel(0.7, 14), w.kuppel, 0, 1.22, -0.05, { sy: 0.42, name: art % 2 ? 'dach2' : 'dach' });
      b.teil(zylinder(0.72, 0.72, 0.03, 14), heller(w.kuppel, 0.12), 0, 1.22, -0.05);
      b.teil(kugel(0.06, 8, 6), '#fff2c8', 0, 1.14, -0.05, { leuchten: '#ffd98a' });
      b.licht(0, 1.1, -0.05, 1.8);
      if (art === 0) for (let i = 0; i < 5; i++) b.teil(kegel(0.05, 0.16 + (i % 2) * 0.1, 5), [w.pflanze, w.pflanze2, w.leucht][i % 3]!, -0.36 + i * 0.18, 0.62 + (i % 2) * 0.05, 0.05, { flach: true, leuchten: [w.pflanze, w.pflanze2, w.leucht][i % 3]! });
      if (art === 1)
        for (let i = 0; i < 8; i++) b.teil(kugel(0.065, 7, 5), [F.rosa, F.gruen, F.gold][i % 3]!, -0.36 + (i % 4) * 0.24, 0.6, -0.08 + Math.floor(i / 4) * 0.2);
      if (art === 2)
        for (let i = 0; i < 4; i++) {
          b.teil(kasten(0.14, 0.14, 0.14, 0.03), w.boden2, -0.33 + i * 0.22, 0.62, 0, { glanz: true, ry: i });
          b.teil(kugel(0.045, 6, 5), [F.rosa, F.blau][i % 2]!, -0.33 + i * 0.22, 0.73, 0);
        }
      if (art === 3)
        for (let i = 0; i < 4; i++) {
          b.teil(zylinder(0.1, 0.07, 0.07, 8), w.gestein, -0.36 + i * 0.24, 0.58, 0.02);
          b.teil(kegel(0.085, 0.09, 8), [F.rot, F.gold, F.orange, F.gruen][i]!, -0.36 + i * 0.24, 0.65, 0.02);
        }
    });
  stand(-1.25, -1.25, 0, welten[0]!, 0);
  stand(1.25, -1.25, 0, welten[1]!, 1);
  stand(-1.6, 0.7, HALB, welten[2]!, 2);
  stand(1.62, 0.3, -HALB, welten[3]!, 3);
  // Händler-Roboter hinter dem Dschungel-Stand: der Kopf schaut sich um
  b.teil(kasten(0.24, 0.34, 0.2, 0.06), F.grau, 1.25, BODEN + 0.37, -1.82);
  b.teil(zylinder(0.07, 0.1, 0.2, 8), F.dunkel, 1.25, BODEN + 0.1, -1.82);
  b.teil(quader(0.1, 0.06, 0.012), F.tuerkis, 1.25, BODEN + 0.42, -1.715, { leuchten: F.tuerkis });
  pendelnd(
    b,
    1.25,
    BODEN + 0.58,
    -1.82,
    (u) => {
      u.teil(kasten(0.2, 0.16, 0.17, 0.05), F.huelle, 0, 0.09, 0);
      for (const s of [-1, 1]) u.teil(kugel(0.028, 6, 5), F.tuerkis, s * 0.05, 0.1, 0.085, { leuchten: F.tuerkis });
      u.teil(zylinder(0.008, 0.008, 0.12, 4), F.huelle, 0, 0.22, 0);
    },
    { achse: 'y', winkel: 0.7, tempo: 0.7 },
  );
  // Wimpelkette zwischen zwei Leuchtmasten
  for (const s of [-1, 1]) {
    b.teil(zylinder(0.03, 0.045, 2.05, 6), F.stahl, s * 2.08, BODEN + 1.02, -2.05);
    b.teil(kugel(0.08, 8, 6), '#fff2c8', s * 2.08, BODEN + 2.1, -2.05, { leuchten: '#ffd98a' });
    b.licht(s * 2.08, BODEN + 2.05, -2.05, 2.2);
  }
  wehend(
    b,
    0,
    BODEN + 1.95,
    -2.05,
    (u) => {
      u.teil(quader(4.1, 0.012, 0.012), F.dunkel, 0, 0, 0);
      for (let i = 0; i < 15; i++) u.teil(kegel(0.09, 0.2, 3), [F.orange, F.tuerkis, F.lila][i % 3]!, -1.9 + i * 0.27, -0.1, 0, { rz: Math.PI, sz: 0.12 });
    },
    { staerke: 0.2, tempo: 1.4 },
  );
  drohne(b, 0, BODEN + 2.25, 0.1, 1.5, F.tuerkis, 0.5);
  // Bank und Kübel mit Welten-Pflanzen
  b.teil(kasten(0.8, 0.07, 0.26, 0.03), F.huelle, -0.75, BODEN + 0.28, 1.62);
  for (const s of [-1, 1]) b.teil(kasten(0.07, 0.26, 0.22, 0.02), F.stahl, -0.75 + s * 0.3, BODEN + 0.13, 1.62);
  b.teil(zylinder(0.17, 0.13, 0.22, 8), F.grau, 2.02, BODEN + 0.11, -0.55);
  kristalle(b, 2.02, -0.55, 0.5, rnd, [BIOM.kristall.pflanze, BIOM.kristall.pflanze2], { y0: BODEN + 0.2, n: 3 });
  b.teil(zylinder(0.17, 0.13, 0.22, 8), F.grau, -2.02, BODEN + 0.11, -0.3);
  pilz(b, -2.02, -0.3, 0.7, F.rosa, { y0: BODEN + 0.2 });
  return { rauch: [V(1.25, BODEN + 1.75, -1.25)], hoehe: 2.7, anker: { tafel: { pos: [1.05, BODEN, 2.2], ry: -0.12 } } };
};

/** Corpshaus = Lavawelt: Verbindungshalle „Zur Glut“ mit Tonnendach, Wappen, Bannern, Feuerschalen und Lavabecken */
const corpshaus: Bauer = (b, _g, rnd) => {
  const bi = BIOM.lava;
  welt(b, bi, rnd, { weg: 0.85 });
  for (let i = 0; i < 7; i++) b.teil(quader(0.045, 0.008, 0.4 + rnd() * 0.6), bi.leucht, (rnd() - 0.5) * 3.7, BODEN + 0.013, (rnd() - 0.5) * 3.6, { ry: rnd() * 3, leuchten: bi.leucht, keinSchatten: true });
  const hz = -0.6;
  const W = 3.3;
  const D = 2.0;
  b.teil(kasten(W + 0.12, 0.3, D + 0.12, 0.05), bi.gestein, 0, BODEN + 0.15, hz);
  b.teil(kasten(W, 1.2, D, 0.06), F.creme, 0, BODEN + 0.6, hz);
  // Tonnendach mit Spanten
  const dy = BODEN + 1.2;
  b.teil(zylinder(D / 2 + 0.08, D / 2 + 0.08, W + 0.24, 18), bi.kuppel, 0, dy, hz, { rz: HALB, sx: 0.85, name: 'dach' });
  for (const s of [-1, 1]) b.teil(zylinder(D / 2 - 0.02, D / 2 - 0.02, 0.1, 18), F.creme, s * (W / 2 + 0.06), dy, hz, { rz: HALB, sx: 0.85 });
  for (const sx of [-1.2, -0.4, 0.4, 1.2]) b.teil(torus(D / 2 + 0.09, 0.03), F.dunkel, sx, dy, hz, { ry: HALB, sy: 0.85 });
  for (const s of [-1, 1]) fenster(b, s * (W / 2 + 0.12), dy + 0.3, hz, s * HALB, { rund: true, w: 0.5, rahmen: F.stahl });
  // Front: Schleuse, Bullaugen, Wappen mit gekreuzten Klingen
  schleuse(b, 0, hz + 0.95, 0, { farbe: F.rot, licht: bi.pflanze2 });
  for (const fx of [-1.32, -0.82, 0.82, 1.32]) fenster(b, fx, BODEN + 0.74, hz + 1.0, 0, { rund: true, w: 0.3, rahmen: F.stahl });
  b.mit(0, BODEN + 1.78, hz + 1.04, 0, () => {
    for (const s of [-1, 1]) b.teil(quader(0.03, 0.62, 0.02), F.grau, 0, 0, -0.01, { rz: s * 0.85, metall: true });
    b.teil(kasten(0.36, 0.34, 0.04, 0.04), F.huelle, 0, 0.02, 0.01);
    b.teil(kegel(0.19, 0.18, 3), F.huelle, 0, -0.2, 0.01, { rz: Math.PI, sz: 0.12 });
    b.teil(quader(0.44, 0.07, 0.02), F.rot, 0, 0.04, 0.035, { rz: 0.6 });
    b.teil(quader(0.44, 0.03, 0.02), F.gold, 0, -0.02, 0.036, { rz: 0.6 });
  });
  for (const s of [-1, 1])
    wehend(
      b,
      s * 1.55,
      BODEN + 1.2,
      hz + 1.03,
      (u) => {
        u.teil(quader(0.36, 0.035, 0.035), F.stahl, 0, 0, 0);
        [F.rot, F.huelle, F.gold].forEach((f, i) => u.teil(quader(0.1, 0.66, 0.012), f, -0.1 + i * 0.1, -0.34, 0));
      },
      { staerke: 0.1 },
    );
  // Wirtshausschild pendelt am Ausleger
  b.teil(quader(0.04, 0.04, 0.55), F.dunkel, 2.0, BODEN + 1.28, hz + 1.2);
  pendelnd(b, 2.0, BODEN + 1.26, hz + 1.42, (u) => {
    for (const s of [-1, 1]) u.teil(quader(0.012, 0.1, 0.012), F.dunkel, s * 0.25, -0.05, 0);
    anzeige(u, 'ZUR GLUT', 0, -0.24, 0, 0, 0.66, 0.26, '#ffb02e');
  }, { achse: 'x', winkel: 0.1 });
  // Schlote auf dem Dach
  const schlote = [-1.15, -0.7].map((sx, i) => {
    b.teil(zylinder(0.11, 0.14, 0.9 + i * 0.2, 8), F.stahl, sx, dy + 0.95 + i * 0.1, hz - 0.35);
    b.teil(zylinder(0.15, 0.12, 0.08, 8), F.dunkel, sx, dy + 1.42 + i * 0.2, hz - 0.35);
    b.teil(zylinder(0.125, 0.125, 0.05, 8), bi.pflanze, sx, dy + 1.1, hz - 0.35, { leuchten: bi.leucht });
    return V(sx, dy + 1.55 + i * 0.2, hz - 0.35);
  });
  // Feuerschalen am Eingang
  for (const s of [-1, 1]) {
    b.teil(zylinder(0.03, 0.06, 0.8, 6), F.dunkel, s * 0.68, BODEN + 0.4, hz + 1.5);
    b.teil(zylinder(0.13, 0.05, 0.1, 8), F.stahl, s * 0.68, BODEN + 0.84, hz + 1.5);
    flamme(b, s * 0.68, BODEN + 0.87, hz + 1.5, { s: 1.1 });
  }
  // Stammtisch mit Krügen
  b.mit(-1.35, BODEN, 1.4, 0, () => {
    b.teil(zylinder(0.12, 0.16, 0.36, 8), F.stahl, 0, 0.18, 0);
    b.teil(zylinder(0.42, 0.42, 0.05, 14), bi.boden2, 0, 0.385, 0);
    b.teil(torus(0.42, 0.02), bi.leucht, 0, 0.385, 0, { rx: HALB, leuchten: bi.leucht });
    for (let i = 0; i < 3; i++) {
      const a = i * 2.09 + 0.5;
      b.teil(zylinder(0.045, 0.04, 0.11, 8), F.gold, Math.sin(a) * 0.22, 0.465, Math.cos(a) * 0.22, { metall: true });
      b.teil(zylinder(0.047, 0.047, 0.025, 8), F.creme, Math.sin(a) * 0.22, 0.53, Math.cos(a) * 0.22);
      b.teil(zylinder(0.1, 0.08, 0.2, 8), F.dunkel, Math.sin(a + 1) * 0.6, 0.1, Math.cos(a + 1) * 0.6);
      b.teil(zylinder(0.105, 0.105, 0.03, 8), F.rot, Math.sin(a + 1) * 0.6, 0.21, Math.cos(a + 1) * 0.6);
    }
  });
  // Lavabecken glüht und pulsiert
  b.teil(torus(0.36, 0.1), bi.gestein, 1.62, BODEN + 0.04, 1.35, { rx: HALB, flach: true });
  pulsierend(b, 1.62, BODEN + 0.05, 1.35, (u) => u.teil(zylinder(0.34, 0.34, 0.04, 12), bi.pflanze, 0, 0, 0, { leuchten: bi.leucht, keinSchatten: true }), { von: 0.86, bis: 1.0, tempo: 1.6 });
  b.licht(1.62, BODEN + 0.2, 1.35, 2.2);
  // Basaltsäulen, Glutbrocken, Tanks
  for (const [bx, bz] of [[1.95, -1.9], [-2.0, -1.85]] as const)
    for (let i = 0; i < 5; i++) {
      const h = 0.45 + ((i * 3) % 5) * 0.24;
      b.teil(zylinder(0.14, 0.14, h, 6), i % 2 ? bi.gestein : bi.boden2, bx + Math.sin(i * 1.3) * 0.2, BODEN + h / 2, bz + Math.cos(i * 1.3) * 0.2);
    }
  for (const [gx, gz] of [[-2.0, 0.3], [2.05, 0.2], [0.9, 1.7]] as const) {
    b.teil(ikosaeder(0.14, 0), bi.gestein, gx, BODEN + 0.08, gz, { flach: true });
    b.teil(ikosaeder(0.09, 0), bi.pflanze, gx + 0.04, BODEN + 0.13, gz + 0.03, { flach: true, leuchten: bi.leucht });
  }
  tank(b, -2.02, BODEN, -0.75, 0.17, 0.5, F.grau, F.rot);
  return { rauch: schlote, hoehe: dy + 1.9 };
};

/** Bank = Goldmond: Tresorkuppel aus Gold mit runder Panzertür, Goldbarren, Wachroboter */
const bank: Bauer = (b, _g, rnd) => {
  const bi = BIOM.gold;
  welt(b, bi, rnd, { weg: 1.75 });
  krater(b, -1.85, 1.3, 0.26, bi.gestein, dunkler(bi.boden, 0.1));
  krater(b, 1.95, -1.85, 0.34, bi.gestein, dunkler(bi.boden, 0.1));
  krater(b, -1.95, -1.6, 0.2, bi.gestein, dunkler(bi.boden, 0.1));
  const mz = -0.45;
  const y0 = BODEN + 0.1;
  b.teil(zylinder(1.58, 1.68, 0.1, 20), F.stahl, 0, BODEN + 0.05, mz);
  const top = habitat(b, { z: mz, r: 1.35, h: 1.6, kuppel: F.gold, metall: true, band: F.gold, y0, rippen: 4, seg: 20 });
  for (let i = 0; i < 8; i++) {
    const a = 0.55 + (i * (TAU - 1.1)) / 7;
    b.teil(kasten(0.3, 1.5, 0.24, 0.04), F.stahl, Math.sin(a) * 1.42, y0 + 0.75, mz + Math.cos(a) * 1.42, { ry: a });
  }
  // vergitterte Fenster
  for (const a of [-1.3, -0.82, 0.82, 1.3])
    b.mit(Math.sin(a) * 1.36, y0 + 1.05, mz + Math.cos(a) * 1.36, a, () => {
      fenster(b, 0, 0, 0, 0, { w: 0.24, h: 0.4, rahmen: F.stahl });
      for (let i = -1; i <= 1; i++) b.teil(quader(0.02, 0.44, 0.02), F.dunkel, i * 0.08, 0, 0.06);
    });
  // runde Panzertür mit Handrad
  b.mit(0, y0, mz + 1.3, 0, () => {
    b.teil(zylinder(0.72, 0.72, 0.26, 20), F.stahl, 0, 0.78, 0, { rx: HALB });
    b.teil(zylinder(0.6, 0.6, 0.14, 20), F.grau, 0, 0.78, 0.14, { rx: HALB, metall: true });
    b.teil(torus(0.5, 0.025), F.gold, 0, 0.78, 0.21, { metall: true });
    for (let i = 0; i < 10; i++) b.teil(kugel(0.035, 6, 5), F.gold, Math.sin((i / 10) * TAU) * 0.66, 0.78 + Math.cos((i / 10) * TAU) * 0.66, 0.13, { metall: true });
    b.teil(kasten(0.14, 0.5, 0.16, 0.03), F.dunkel, -0.68, 0.78, 0.12);
    b.teil(kasten(1.3, 0.1, 0.5, 0.02), F.stahl, 0, -0.03, 0.3);
    b.teil(kasten(1.05, 0.06, 0.3, 0.02), F.grau, 0, -0.11, 0.6);
  });
  b.lebendig(
    0,
    y0 + 0.78,
    mz + 1.55,
    (u) => {
      u.teil(torus(0.25, 0.03), F.gold, 0, 0, 0, { metall: true });
      for (let i = 0; i < 3; i++) u.teil(quader(0.5, 0.035, 0.03), F.gold, 0, 0, 0, { rz: (i * Math.PI) / 3, metall: true });
      u.teil(kugel(0.06, 8, 6), F.dunkel, 0, 0, 0.02);
    },
    (obj, t) => void (obj.rotation.z = Math.sin(t * 0.5) * 2.4),
  );
  anzeige(b, 'BANK', 0, y0 + 1.86, mz + 1.36, 0, 0.9, 0.26, '#ffd95a');
  for (const s of [-1, 1]) {
    b.teil(zylinder(0.03, 0.04, 0.5, 6), F.stahl, s * 0.95, y0 + 0.25, mz + 1.5);
    b.teil(kugel(0.07, 8, 6), '#fff2c8', s * 0.95, y0 + 0.55, mz + 1.5, { leuchten: '#ffd98a' });
    b.licht(s * 0.95, y0 + 0.55, mz + 1.5, 1.6);
  }
  // Münz-Hologramm über der Kuppel
  b.teil(zylinder(0.04, 0.07, 0.3, 6), F.stahl, 0, top + 0.12, mz);
  drehend(
    b,
    0,
    top + 0.65,
    mz,
    (u) => {
      u.teil(zylinder(0.32, 0.32, 0.05, 18), F.gold, 0, 0, 0, { rx: HALB, leuchten: '#c98a1a' });
      u.teil(torus(0.24, 0.02), '#fff0b0', 0, 0, 0, { leuchten: '#ffd95a' });
    },
    { achse: 'y', tempo: 1.1 },
  );
  b.licht(0, top + 0.65, mz, 2);
  // Goldbarren auf der Palette, Münzstapel, offene Geldkapsel
  b.mit(1.6, BODEN, 1.25, -0.3, () => {
    b.teil(kasten(0.66, 0.06, 0.5, 0.01), F.dunkel, 0, 0.03, 0);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 3 - r; i++) for (const q of [-1, 1]) b.teil(kasten(0.18, 0.09, 0.2, 0.02), F.gold, -0.2 + i * 0.2 + r * 0.1, 0.105 + r * 0.09, q * 0.11, { metall: true });
  });
  for (let i = 0; i < 4; i++) b.teil(zylinder(0.06, 0.06, 0.05 + i * 0.035, 10), F.gold, 1.02 + (i % 2) * 0.14, BODEN + 0.025 + i * 0.017, 1.62 + Math.floor(i / 2) * 0.13, { metall: true });
  b.mit(-1.6, BODEN, 1.3, 0.4, () => {
    b.teil(zylinder(0.2, 0.2, 0.5, 12), F.dunkel, 0, 0.16, 0, { rz: HALB, sx: 0.8 });
    b.teil(kasten(0.4, 0.06, 0.3, 0.02), F.gold, 0, 0.3, 0, { metall: true });
    for (let i = 0; i < 4; i++) b.teil(kugel(0.05, 6, 5), F.gold, -0.12 + i * 0.08, 0.35, (i % 2) * 0.08 - 0.04, { metall: true });
    b.teil(kasten(0.5, 0.05, 0.38, 0.02), F.stahl, 0, 0.5, -0.24, { rx: -1.0 });
  });
  for (let i = 0; i < 6; i++) b.teil(ikosaeder(0.06 + rnd() * 0.05, 0), F.gold, (rnd() - 0.5) * 4, BODEN + 0.04, (rnd() < 0.5 ? -1 : 1) * (1.5 + rnd() * 0.5), { flach: true, metall: true });
  // Wachroboter schwebt vor der Tür auf und ab
  pendler(
    b,
    0,
    BODEN + 0.12,
    1.66,
    2.2,
    (u) => {
      u.teil(kugel(0.14, 10, 8), F.huelle, 0, 0.24, 0);
      u.teil(zylinder(0.145, 0.145, 0.05, 10), F.dunkel, 0, 0.26, 0);
      u.teil(kugel(0.035, 6, 5), F.rot, 0.13, 0.26, 0, { leuchten: F.rot });
      u.teil(kegel(0.07, 0.1, 6), F.dunkel, 0, 0.08, 0, { rz: Math.PI });
      u.teil(zylinder(0.008, 0.008, 0.16, 4), F.dunkel, -0.04, 0.44, 0);
    },
    { tempo: 0.22 },
  );
  const rauch = luefter(b, -0.7, y0 + 2.1, mz - 0.6, 0.4);
  return { rauch: [rauch], hoehe: top + 1.2 };
};

/** Börse = Station über dem Gasriesen: Handelskuppel in den Wolken, Spindel mit drehendem Ring, Kurstafel und Ticker */
const boerse: Bauer = (b, _g, rnd) => {
  const bi = BIOM.gas;
  welt(b, bi, rnd, { weg: 1.2 });
  // Wolkenbänke
  for (const [wx, wz, s] of [[-1.9, -1.8, 1.2], [1.9, -1.9, 1.0], [2.0, 0.4, 0.7], [-2.0, 0.0, 0.8], [0.2, -2.05, 0.9], [1.15, 1.72, 0.55]] as const)
    for (let i = 0; i < 3; i++) b.teil(kugel(0.3 * s, 8, 6), i % 2 ? bi.boden2 : F.huelle, wx + (i - 1) * 0.26 * s, BODEN + 0.05, wz + (i % 2) * 0.12, { sy: 0.5 });
  const mz = -0.45;
  const top = habitat(b, { z: mz, r: 1.25, h: 1.05, kuppel: bi.kuppel, sy: 0.55, band: F.gold, rippen: 0 });
  for (const [e, f] of [[0.35, bi.boden2], [0.75, bi.pflanze2], [1.1, bi.boden2]] as const) b.teil(torus(1.225 * Math.cos(e), 0.03), f, 0, BODEN + 1.08 + 1.225 * 0.55 * Math.sin(e), mz, { rx: HALB });
  for (let i = 0; i < 7; i++) {
    const a = -1.65 + i * 0.55;
    if (Math.abs(a) < 0.4) continue;
    fenster(b, Math.sin(a) * 1.26, BODEN + 0.62, mz + Math.cos(a) * 1.26, a, { w: 0.26, h: 0.42, rahmen: F.stahl, bogen: true });
  }
  schleuse(b, 0, mz + 1.19, 0, { farbe: F.gold });
  anzeige(b, 'BÖRSE', 0, BODEN + 1.62, mz + 1.22, 0, 0.86, 0.22, '#ffd95a');
  // Ticker läuft um die Kuppel
  drehend(
    b,
    0,
    BODEN + 1.12,
    mz,
    (u) => {
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU;
        const f = i % 3 === 0 ? F.rot : F.gruen;
        u.teil(quader(0.2, 0.07, 0.03), f, Math.sin(a) * 1.3, 0, Math.cos(a) * 1.3, { ry: a, leuchten: f });
      }
    },
    { achse: 'y', tempo: 0.3 },
  );
  // Spindel mit drehendem Wohnring
  b.teil(zylinder(0.3, 0.42, 1.9, 10), F.huelle, 0, top + 0.85, mz);
  for (const yy of [0.35, 1.55]) b.teil(zylinder(0.4, 0.4, 0.07, 10), F.orange, 0, top + yy, mz);
  for (let k = 0; k < 4; k++) fenster(b, Math.sin(k * HALB) * 0.35, top + 0.75, mz + Math.cos(k * HALB) * 0.35, k * HALB, { rund: true, w: 0.16, rahmen: F.stahl });
  drehend(
    b,
    0,
    top + 1.15,
    mz,
    (u) => {
      u.teil(torus(1.12, 0.1), F.huelle, 0, 0, 0, { rx: HALB });
      for (let i = 0; i < 4; i++) {
        const a = i * HALB;
        u.teil(quader(0.8, 0.05, 0.07), F.grau, Math.cos(a) * 0.72, 0, -Math.sin(a) * 0.72, { ry: a });
        u.teil(kasten(0.34, 0.24, 0.3, 0.06), bi.kuppel, Math.cos(a + 0.78) * 1.12, 0, -Math.sin(a + 0.78) * 1.12, { ry: a + 0.78 });
      }
    },
    { achse: 'y', tempo: 0.22 },
  );
  b.teil(halbkugel(0.4, 12), F.gold, 0, top + 1.8, mz, { sy: 0.7, name: 'dach2', metall: true });
  antenne(b, 0, top + 2.05, mz, 0.8, { schuessel: false, licht: F.gold });
  // Kurstafel: Balken steigen und fallen
  b.mit(-1.6, BODEN, 1.2, 0.5, () => {
    for (const s of [-1, 1]) b.teil(zylinder(0.03, 0.04, 0.7, 6), F.stahl, s * 0.4, 0.35, -0.03);
    b.teil(kasten(1.06, 0.82, 0.07, 0.03), F.stahl, 0, 1.0, -0.01);
    b.teil(quader(0.98, 0.74, 0.02), F.nacht, 0, 1.0, 0.03);
    const pkt = [[-0.42, 1.08], [-0.24, 1.2], [-0.08, 1.12], [0.12, 1.26], [0.38, 1.32]] as const;
    for (let i = 0; i < pkt.length - 1; i++) {
      const [ax, ay] = pkt[i]!;
      const [bx, by] = pkt[i + 1]!;
      b.teil(quader(Math.hypot(bx - ax, by - ay) + 0.02, 0.025, 0.012), F.gruen, (ax + bx) / 2, (ay + by) / 2, 0.045, { rz: Math.atan2(by - ay, bx - ax), leuchten: F.gruen });
    }
    b.teil(kegel(0.045, 0.09, 3), F.gruen, 0.4, 1.33, 0.045, { rz: -1.2, leuchten: F.gruen, sz: 0.3 });
    for (let i = 0; i < 5; i++) {
      const f = i % 2 ? F.rot : F.gruen;
      pulsierend(b, -0.36 + i * 0.18, 0.67, 0.045, (u) => u.teil(quader(0.1, 0.26, 0.014), f, 0, 0.13, 0, { leuchten: f, keinSchatten: true }), { von: 0.3, bis: 1.25, tempo: 1.1 + i * 0.45, nurY: true });
    }
  });
  // Gastanks mit Leitung, Glocke, Händlerpulte
  for (const [tx, tz, s] of [[1.75, -1.6, 1], [-1.7, -1.7, 0.8]] as const) {
    b.teil(kugel(0.42 * s, 12, 8), bi.pflanze, tx, BODEN + 0.55 * s, tz);
    b.teil(torus(0.425 * s, 0.03), F.huelle, tx, BODEN + 0.55 * s, tz, { rx: HALB });
    for (let i = 0; i < 3; i++) b.teil(zylinder(0.03, 0.04, 0.5 * s, 5), F.stahl, tx + Math.sin(i * 2.09) * 0.3 * s, BODEN + 0.2 * s, tz + Math.cos(i * 2.09) * 0.3 * s);
    b.teil(zylinder(0.05, 0.05, 0.9, 6), F.grau, tx * 0.72, BODEN + 0.5 * s, tz * 0.75, { rz: HALB, ry: tx > 0 ? -0.6 : 0.6 });
  }
  b.teil(zylinder(0.025, 0.035, 0.95, 6), F.stahl, 0.9, BODEN + 0.47, mz + 1.52);
  b.teil(quader(0.26, 0.03, 0.03), F.stahl, 1.0, BODEN + 0.95, mz + 1.52);
  pendelnd(
    b,
    1.1,
    BODEN + 0.93,
    mz + 1.52,
    (u) => {
      u.teil(zylinder(0.04, 0.1, 0.14, 10), F.gold, 0, -0.1, 0, { metall: true });
      u.teil(kugel(0.03, 6, 5), F.gold, 0, -0.19, 0, { metall: true });
    },
    { winkel: 0.35, tempo: 2.4 },
  );
  for (const [px, pz, ry] of [[1.6, 1.25, -0.5], [1.95, 0.75, -1.0]] as const)
    b.mit(px, BODEN, pz, ry, () => {
      b.teil(kasten(0.34, 0.5, 0.24, 0.04), F.huelle, 0, 0.25, 0);
      b.teil(kasten(0.36, 0.05, 0.3, 0.015), F.dunkel, 0, 0.53, 0.02, { rx: 0.45 });
      b.teil(quader(0.28, 0.012, 0.2), F.tuerkis, 0, 0.56, 0.03, { rx: 0.45, leuchten: F.tuerkis });
    });
  const rauch = luefter(b, -0.75, BODEN + 1.35, mz - 0.75, 0.4);
  return { rauch: [rauch], hoehe: top + 3.0 };
};

/** Einkaufsladen = Pilzwelt: der Laden steckt in einem Riesenpilz, davor Regale, Obstkisten und ein Schwebe-Einkaufswagen */
const einkaufsladen: Bauer = (b, _g, rnd) => {
  const bi = BIOM.pilz;
  welt(b, bi, rnd, { weg: 0.85 });
  const mz = -0.5;
  b.teil(zylinder(1.2, 1.3, 0.14, 16), bi.gestein, 0, BODEN + 0.07, mz);
  b.teil(zylinder(0.98, 1.16, 1.55, 16), F.creme, 0, BODEN + 0.78, mz);
  b.teil(zylinder(1.72, 0.98, 0.3, 18), dunkler(F.creme, 0.09), 0, BODEN + 1.68, mz);
  b.teil(halbkugel(1.8, 20), bi.kuppel, 0, BODEN + 1.8, mz, { sy: 0.62, name: 'dach' });
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const e = 0.3 + ((i * 5) % 7) * 0.13;
    b.teil(kugel(0.17 - (i % 3) * 0.03, 8, 6), F.creme, Math.sin(a) * Math.cos(e) * 1.78, BODEN + 1.8 + Math.sin(e) * 1.78 * 0.62, mz + Math.cos(a) * Math.cos(e) * 1.78, { sy: 0.35 });
  }
  const top = BODEN + 1.8 + 1.8 * 0.62;
  // Tür, Schaufenster mit gestreiften Markisen
  schleuse(b, 0, mz + 0.98, 0, { farbe: F.tuerkis, licht: bi.leucht });
  for (const a of [-0.95, 0.95])
    b.mit(Math.sin(a) * 1.07, BODEN, mz + Math.cos(a) * 1.07, a, () => {
      fenster(b, 0, 0.72, 0, 0, { w: 0.5, h: 0.5, rahmen: F.stahl, bank: true });
      for (let i = 0; i < 4; i++) b.teil(kasten(0.17, 0.03, 0.42, 0.01), i % 2 ? F.tuerkis : F.huelle, -0.255 + i * 0.17, 1.14, 0.18, { rx: 0.45 });
      for (let i = 0; i < 3; i++) b.teil(zylinder(0.04, 0.04, 0.1, 6), [F.rot, F.gold, F.blau][i]!, -0.14 + i * 0.14, 0.52, 0.09);
    });
  for (const a of [-2.0, 2.0, 3.14]) fenster(b, Math.sin(a) * 1.03, BODEN + 0.9, mz + Math.cos(a) * 1.03, a, { rund: true, w: 0.28, rahmen: F.stahl });
  // Ladenschild pendelt am Hutrand
  pendelnd(
    b,
    0,
    BODEN + 1.72,
    mz + 1.5,
    (u) => {
      for (const s of [-1, 1]) u.teil(quader(0.012, 0.14, 0.012), F.dunkel, s * 0.3, -0.07, 0);
      anzeige(u, 'LADEN', 0, -0.27, 0, 0, 0.8, 0.26, '#ff9ad8');
    },
    { achse: 'x', winkel: 0.08, tempo: 1.2 },
  );
  // Regal mit Waren
  b.mit(1.55, BODEN, 1.2, -0.55, () => {
    for (const s of [-1, 1]) b.teil(quader(0.04, 0.95, 0.26), F.stahl, s * 0.4, 0.475, 0);
    for (let r = 0; r < 3; r++) {
      b.teil(kasten(0.84, 0.035, 0.28, 0.01), F.grau, 0, 0.14 + r * 0.36, 0);
      for (let i = 0; i < 5; i++) {
        const f = REGENBOGEN[(i + r * 2) % 6]!;
        if ((i + r) % 2) b.teil(zylinder(0.05, 0.05, 0.14, 8), f, -0.3 + i * 0.15, 0.23 + r * 0.36, 0);
        else b.teil(kasten(0.1, 0.18, 0.12, 0.015), f, -0.3 + i * 0.15, 0.25 + r * 0.36, 0);
      }
    }
  });
  // Obstkisten
  for (const [kx, kz, fa] of [[-1.5, 1.3, F.rosa], [-1.85, 0.9, F.gold], [-1.2, 1.65, F.gruen]] as const) {
    b.teil(kasten(0.36, 0.16, 0.3, 0.02), F.stahl, kx, BODEN + 0.08, kz, { ry: 0.3 });
    for (let i = 0; i < 5; i++) b.teil(kugel(0.06, 7, 5), fa, kx - 0.1 + (i % 3) * 0.1, BODEN + 0.19 + (i > 2 ? 0.05 : 0), kz - 0.05 + (i % 2) * 0.1);
  }
  // Schwebe-Einkaufswagen
  wippend(
    b,
    0.82,
    BODEN + 0.32,
    1.55,
    (u) => {
      u.teil(kasten(0.36, 0.2, 0.26, 0.03), F.grau, 0, 0, 0);
      u.teil(quader(0.3, 0.02, 0.2), F.tuerkis, 0, -0.12, 0, { leuchten: F.tuerkis });
      u.teil(quader(0.03, 0.2, 0.26), F.grau, -0.2, 0.14, 0);
      for (let i = 0; i < 4; i++) u.teil(kugel(0.055, 6, 5), i % 2 ? F.tuerkis : F.grau, -0.08 + (i % 2) * 0.15, 0.13, -0.05 + Math.floor(i / 2) * 0.1);
    },
    { hub: 0.04, schaukel: 0.04, tempo: 1.5 },
  );
  // Pilze: ein zweiter großer mit lila Hut, kleine Leuchtpilze (eine Gruppe atmet), Sporen steigen um den Hut
  pilz(b, 1.85, -1.75, 3.1, F.lila, { name: 'dach2' });
  pulsierend(
    b,
    -1.9,
    BODEN,
    -1.6,
    (u) => {
      pilz(u, 0, 0, 1.5, bi.pflanze2, { y0: 0, ohnePunkte: true });
      pilz(u, 0.3, 0.2, 0.9, bi.pflanze2, { y0: 0, ohnePunkte: true });
      pilz(u, -0.15, 0.35, 0.6, bi.pflanze2, { y0: 0, ohnePunkte: true });
    },
    { von: 0.94, bis: 1.06, tempo: 1.5 },
  );
  pilz(b, -2.02, 0.25, 0.8, F.rosa);
  pilz(b, 2.05, 0.3, 0.7, bi.pflanze2);
  pilz(b, 2.0, 1.65, 0.45, F.rosa);
  pilz(b, -0.6, 1.72, 0.35, bi.pflanze2);
  b.lebendig(
    0,
    BODEN + 2.5,
    mz,
    (u) => {
      for (let i = 0; i < 9; i++) u.teil(kugel(0.03, 5, 4), bi.leucht, Math.sin(i * 0.7) * (1.5 + (i % 3) * 0.2), ((i * 5) % 7) * 0.13, Math.cos(i * 0.7) * (1.5 + (i % 3) * 0.2), { leuchten: bi.leucht, keinSchatten: true });
    },
    (obj, t) => {
      obj.rotation.y = t * 0.2;
      obj.position.y = Math.sin(t * 0.7) * 0.15;
    },
  );
  b.teil(zylinder(0.07, 0.09, 0.7, 7), F.creme, 0.75, top - 0.25, mz - 0.6, { rz: -0.2 });
  b.teil(zylinder(0.11, 0.08, 0.07, 7), bi.gestein, 0.82, top + 0.1, mz - 0.6);
  return { rauch: [V(0.83, top + 0.2, mz - 0.6)], hoehe: top + 0.5 };
};

/** Kirchturm = Observatorium: Raketenturm mit Leuchtuhr, drehendem Teleskop in der Kuppel und Planetenmodell */
const TURM = { tz: -0.45, uhrY: BODEN + 4.95, uhrHalb: 0.78, tuerZ: 1.12, lampeY: BODEN + 1.42 };
const MOND: Biom = { boden: '#8a90ad', boden2: '#a4abc6', gestein: '#666c8c', pflanze: '#c9a6ff', pflanze2: '#7fe3f0', leucht: '#bff4ff', kuppel: '#8ea3da' };
const kirchturm: Bauer = (b, _g, rnd) => {
  welt(b, MOND, rnd, { weg: 0.95 });
  const tz = TURM.tz;
  krater(b, -1.7, 1.25, 0.3, MOND.gestein, dunkler(MOND.boden, 0.08));
  krater(b, 1.85, -1.75, 0.38, MOND.gestein, dunkler(MOND.boden, 0.08));
  krater(b, 1.9, 0.9, 0.18, MOND.gestein, dunkler(MOND.boden, 0.08));
  const A = Math.PI / 8;
  // Sockel, Schaft mit Bändern, vier Finnen
  b.teil(zylinder(1.22, 1.36, 0.3, 8), F.stahl, 0, BODEN + 0.15, tz, { ry: A });
  b.teil(zylinder(0.95, 1.12, 1.15, 8), F.grau, 0, BODEN + 0.875, tz, { ry: A });
  b.teil(zylinder(0.68, 0.86, 2.8, 8), F.huelle, 0, BODEN + 2.85, tz, { ry: A });
  for (const [yy, rr] of [[1.5, 0.87], [2.6, 0.8], [3.7, 0.73], [4.2, 0.71]] as const) b.teil(zylinder(rr, rr + 0.01, 0.09, 8), F.orange, 0, BODEN + yy, tz, { ry: A });
  for (let k = 0; k < 4; k++)
    b.mit(0, BODEN, tz, k * HALB + Math.PI / 4, () => {
      b.teil(kasten(0.12, 1.5, 0.75, 0.04), F.orange, 0, 0.85, 1.12, { rx: -0.2 });
      b.teil(kasten(0.14, 0.3, 0.5, 0.04), F.dunkel, 0, 0.16, 1.32);
    });
  // Wendeltreppe um den Schaft
  for (let i = 0; i < 12; i++) {
    const a = i * 0.52 + 0.6;
    const yy = 1.6 + i * 0.22;
    const rr = 0.86 - ((yy - 1.45) / 2.8) * 0.18 + 0.1;
    b.teil(kasten(0.3, 0.035, 0.16, 0.01), F.stahl, Math.sin(a) * rr, BODEN + yy, tz + Math.cos(a) * rr, { ry: a });
  }
  for (const [yy, rr] of [[2.15, 0.76], [3.25, 0.7]] as const) {
    fenster(b, 0, BODEN + yy, tz + rr, 0, { rund: true, w: 0.26, rahmen: F.stahl });
    for (const s of [-1, 1]) fenster(b, s * rr, BODEN + yy - 0.3, tz, s * HALB, { rund: true, w: 0.24, rahmen: F.stahl });
  }
  schleuse(b, 0, tz + 0.9, 0, { farbe: F.blau });
  anzeige(b, 'STERNWARTE', 0, BODEN + 1.72, tz + 0.84, 0, 0.95, 0.2, '#bff4ff');
  // Uhrenmodul mit Leuchtuhr auf vier Seiten
  b.teil(kasten(1.56, 1.4, 1.56, 0.14), F.huelle, 0, TURM.uhrY, tz);
  for (const yy of [-0.66, 0.66]) b.teil(kasten(1.64, 0.1, 1.64, 0.03), F.orange, 0, TURM.uhrY + yy, tz);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(zylinder(0.07, 0.07, 1.5, 6), F.stahl, sx * 0.76, TURM.uhrY, tz + sz * 0.76);
  const zeiger = turmUhr(b, { tz, y: TURM.uhrY, halb: TURM.uhrHalb, radius: 0.52, grund: '#141a36', schrift: '#9af5ea', rahmen: F.orange, zeiger: '#ffffff', leuchten: true, ziffern: 'striche' });
  // Kuppel der Sternwarte
  const ky = BODEN + 5.72;
  b.teil(zylinder(0.92, 1.02, 0.22, 16), F.grau, 0, ky, tz);
  b.teil(halbkugel(0.95, 18), MOND.kuppel, 0, ky + 0.11, tz, { name: 'dach', metall: true });
  b.teil(torus(0.955, 0.022), F.grau, 0, ky + 0.11, tz, { ry: 0 });
  // Teleskop im Spalt – schwenkt langsam über den Himmel
  b.lebendig(
    0,
    ky + 0.2,
    tz,
    (u) => {
      u.teil(torus(0.96, 0.075), F.dunkel, 0, 0, 0, { ry: HALB });
      u.teil(zylinder(0.15, 0.2, 1.5, 10), F.huelle, 0, 0.44, 0.44, { rx: 0.78 });
      u.teil(zylinder(0.2, 0.2, 0.1, 10), F.orange, 0, 0.95, 0.94, { rx: 0.78 });
      u.teil(zylinder(0.16, 0.16, 0.11, 10), F.dunkel, 0, 0.97, 0.96, { rx: 0.78 });
    },
    (obj, t) => void (obj.rotation.y = Math.sin(t * 0.18) * 1.3),
  );
  // Planetenmodell auf der Spitze
  b.teil(zylinder(0.025, 0.04, 0.7, 6), F.stahl, 0, ky + 1.35, tz);
  b.lebendig(
    0,
    ky + 1.95,
    tz,
    (u) => {
      u.teil(kugel(0.14, 10, 8), F.gold, 0, 0, 0, { leuchten: '#c98a1a' });
      u.teil(torus(0.34, 0.016), F.tuerkis, 0, 0, 0, { rx: HALB, leuchten: F.tuerkis });
      u.teil(torus(0.5, 0.016), F.tuerkis, 0, 0, 0, { rx: HALB + 0.35, leuchten: F.tuerkis });
      u.teil(kugel(0.05, 6, 5), F.tuerkis, 0.34, 0, 0, { leuchten: F.tuerkis });
      u.teil(kugel(0.065, 6, 5), F.gold, -0.47, 0.17, 0, { leuchten: '#c98a1a' });
    },
    (obj, t) => {
      obj.rotation.y = t * 0.6;
      obj.rotation.z = Math.sin(t * 0.3) * 0.2;
    },
  );
  b.licht(0, ky + 1.95, tz, 2.4);
  // Besucher-Fernrohre, Funkschüssel, Kristalle
  for (const [fx, fz, ry] of [[-1.55, 0.75, 0.6], [1.5, 1.35, -0.5]] as const)
    b.mit(fx, BODEN, fz, ry, () => {
      for (let i = 0; i < 3; i++) b.teil(zylinder(0.012, 0.016, 0.55, 4), F.stahl, Math.sin(i * 2.09) * 0.1, 0.26, Math.cos(i * 2.09) * 0.1, { rz: -Math.sin(i * 2.09) * 0.35, rx: Math.cos(i * 2.09) * 0.35 });
      b.teil(zylinder(0.04, 0.055, 0.4, 8), F.huelle, 0, 0.6, 0.06, { rx: 0.9 });
      b.teil(zylinder(0.058, 0.058, 0.04, 8), F.orange, 0, 0.72, 0.21, { rx: 0.9 });
    });
  antenne(b, 1.7, BODEN, -0.5, 1.2);
  kristalle(b, -1.9, -1.8, 1.4, rnd, [MOND.pflanze, MOND.pflanze2]);
  kristalle(b, -2.0, -0.2, 0.7, rnd, [MOND.pflanze2, MOND.pflanze], { n: 3 });
  brocken(b, 1.2, -2.0, 0.9, rnd, MOND.gestein, MOND.boden2);
  blink(b, 0, ky + 2.6, tz, F.rot, 1.1);
  b.teil(zylinder(0.01, 0.014, 0.5, 4), F.stahl, 0, ky + 2.32, tz);
  return { rauch: [V(0, BODEN + 5.75, tz - 0.9)], hoehe: ky + 2.7, zeiger, anker: { turm: TURM } };
};

/** Codehaus = Maschinenwelt: Werkhalle der Tüftler mit Zahnrädern, Serverschrank, Roboterarm und Code-Bildschirm */
const codehaus: Bauer = (b, _g, rnd) => {
  const bi = BIOM.maschine;
  welt(b, bi, rnd, { weg: 0.75, wegX: -1.1 });
  // Leiterbahnen im Boden
  for (const [x1, z1, l, quer] of [[0.4, 1.5, 1.4, true], [1.1, 1.0, 1.0, false], [-1.95, 0.2, 1.6, false], [0.2, -1.95, 2.4, true], [1.95, -0.6, 1.2, false]] as const) {
    b.teil(quader(quer ? l : 0.035, 0.008, quer ? 0.035 : l), bi.leucht, x1, BODEN + 0.012, z1, { leuchten: bi.leucht, keinSchatten: true });
    b.teil(zylinder(0.05, 0.05, 0.012, 8), bi.leucht, x1 + (quer ? l / 2 : 0), BODEN + 0.013, z1 + (quer ? 0 : l / 2), { leuchten: bi.leucht, keinSchatten: true });
  }
  const hx = -0.5;
  const hz = -0.6;
  const W = 2.7;
  const D = 2.0;
  const H = 1.5;
  b.teil(kasten(W + 0.1, 0.24, D + 0.1, 0.04), F.dunkel, hx, BODEN + 0.12, hz);
  b.teil(kasten(W, H, D, 0.1), F.grau, hx, BODEN + H / 2, hz);
  for (const s of [-1, 1]) b.teil(kasten(0.14, H, D + 0.06, 0.03), F.stahl, hx + s * (W / 2 - 0.2), BODEN + H / 2, hz);
  b.teil(quader(W + 0.02, 0.08, D + 0.02), F.orange, hx, BODEN + H - 0.2, hz);
  // Flachdach ('dach') mit Geländer, Lüfter, Schloten und den großen Zahnrädern
  const dy = BODEN + H;
  b.teil(kasten(W + 0.24, 0.14, D + 0.24, 0.05), bi.kuppel, hx, dy + 0.05, hz, { name: 'dach' });
  for (const s of [-1, 1]) b.teil(quader(W + 0.2, 0.03, 0.03), F.stahl, hx, dy + 0.3, hz + s * (D / 2 + 0.08));
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) b.teil(quader(0.03, 0.2, 0.03), F.stahl, hx - W / 2 + (i * W) / 5, dy + 0.2, hz + s * (D / 2 + 0.08));
  b.teil(kasten(0.3, 0.9, 0.22, 0.03), F.dunkel, hx - 0.55, dy + 0.5, hz - 0.72);
  drehend(b, hx - 0.55, dy + 1.0, hz - 0.56, (u) => zahnrad(u, 0.66, F.orange, 12), { tempo: 0.4 });
  b.teil(kasten(0.24, 0.62, 0.2, 0.03), F.dunkel, hx + 0.5, dy + 0.36, hz - 0.72);
  drehend(b, hx + 0.5, dy + 0.62, hz - 0.56, (u) => zahnrad(u, 0.4, F.stahl, 7), { tempo: -0.4 * (12 / 7) });
  b.teil(zylinder(0.32, 0.34, 0.16, 12), F.dunkel, hx + 0.75, dy + 0.2, hz + 0.45);
  drehend(
    b,
    hx + 0.75,
    dy + 0.3,
    hz + 0.45,
    (u) => {
      for (let i = 0; i < 3; i++) u.teil(kasten(0.28, 0.02, 0.1, 0.01), F.grau, Math.cos(i * 2.094) * 0.14, 0, -Math.sin(i * 2.094) * 0.14, { ry: i * 2.094, rx: 0.3 });
      u.teil(zylinder(0.05, 0.05, 0.04, 8), F.grau, 0, 0, 0);
    },
    { achse: 'y', tempo: 7 },
  );
  const schlote = [0, 1].map((i) => {
    const sx = hx - 1.0 + i * 0.3;
    b.teil(zylinder(0.1, 0.12, 0.8 + i * 0.25, 8), F.stahl, sx, dy + 0.5 + i * 0.12, hz + 0.5);
    b.teil(zylinder(0.115, 0.115, 0.06, 8), F.orange, sx, dy + 0.7, hz + 0.5);
    return V(sx, dy + 1.0 + i * 0.25, hz + 0.5);
  });
  antenne(b, hx + 1.15, dy + 0.12, hz - 0.75, 0.9, { schuessel: false, licht: bi.leucht });
  // Front: Schleuse, großer Code-Bildschirm mit Pult, Terminal-Fenster
  schleuse(b, hx - 0.6, hz + 0.95, 0, { farbe: F.orange, licht: bi.leucht });
  anzeige(b, '</>  CODE', hx + 0.6, BODEN + 0.95, hz + 1.03, 0, 1.15, 0.5, '#5affc0');
  b.teil(kasten(1.0, 0.07, 0.24, 0.02), F.dunkel, hx + 0.6, BODEN + 0.5, hz + 1.12, { rx: 0.4 });
  for (let i = 0; i < 6; i++) b.teil(quader(0.1, 0.012, 0.05), i % 2 ? F.tuerkis : F.orange, hx + 0.2 + i * 0.16, BODEN + 0.545, hz + 1.14, { rx: 0.4, leuchten: i % 2 ? F.tuerkis : F.orange });
  for (const fz of [-0.5, 0.35]) fenster(b, hx - W / 2, BODEN + 0.85, hz + fz, -HALB, { w: 0.34, h: 0.4, rahmen: F.stahl });
  fenster(b, hx + W / 2, BODEN + 0.9, hz + 0.3, HALB, { w: 0.4, h: 0.3, rahmen: F.stahl, leuchten: bi.leucht });
  for (const fx of [-0.6, 0.6]) fenster(b, hx + fx, BODEN + 0.9, hz - D / 2, Math.PI, { w: 0.34, h: 0.4, rahmen: F.stahl });
  // Serverschrank: Lämpchen in Reihen, eine Leiste blinkt
  b.mit(1.55, BODEN, -0.75, 0, () => {
    b.teil(kasten(0.62, 1.5, 0.66, 0.05), F.dunkel, 0, 0.75, 0);
    for (let r = 0; r < 5; r++) {
      b.teil(quader(0.5, 0.02, 0.012), F.stahl, 0, 0.3 + r * 0.25, 0.335);
      for (let i = 0; i < 4; i++) {
        const f = (i + r) % 3 ? F.tuerkis : F.orange;
        b.teil(quader(0.05, 0.04, 0.012), f, -0.18 + i * 0.12, 0.4 + r * 0.25, 0.335, { leuchten: f });
      }
    }
    pulsierend(b, 0, 1.42, 0.335, (u) => u.teil(quader(0.4, 0.04, 0.014), bi.leucht, 0, 0, 0, { leuchten: bi.leucht, keinSchatten: true }), { von: 0.2, bis: 1.0, tempo: 5 });
    b.teil(zylinder(0.045, 0.045, 0.8, 6), F.orange, -0.5, 0.06, 0.1, { rz: HALB });
  });
  // Roboterarm baut einen Würfel zusammen
  b.teil(zylinder(0.2, 0.26, 0.2, 10), F.dunkel, 1.45, BODEN + 0.1, 1.05);
  b.lebendig(
    1.45,
    BODEN + 0.2,
    1.05,
    (u) => {
      u.teil(zylinder(0.1, 0.12, 0.14, 8), F.stahl, 0, 0.07, 0);
      u.teil(kasten(0.1, 0.6, 0.1, 0.03), F.orange, 0, 0.4, -0.1, { rx: -0.4 });
      u.teil(kugel(0.08, 8, 6), F.stahl, 0, 0.68, -0.22);
      u.teil(kasten(0.08, 0.5, 0.08, 0.03), F.orange, 0, 0.6, -0.02, { rx: 1.9 });
      for (const s of [-1, 1]) u.teil(quader(0.02, 0.12, 0.03), F.stahl, s * 0.04, 0.47, 0.22);
    },
    (obj, t) => void (obj.rotation.y = Math.sin(t * 0.8) * 1.0 + 0.3),
  );
  fracht(b, 1.2, BODEN, 1.62, 0.7, F.tuerkis, 0.5);
  b.teil(torus(0.16, 0.05), F.stahl, 1.95, BODEN + 0.05, 1.55, { rx: HALB, flach: true });
  // Putzroboter fährt vor der Halle hin und her
  pendler(
    b,
    0.4,
    BODEN,
    1.3,
    1.3,
    (u) => {
      u.teil(kasten(0.24, 0.12, 0.2, 0.05), F.huelle, 0, 0.1, 0);
      u.teil(quader(0.02, 0.05, 0.14), F.tuerkis, 0.12, 0.11, 0, { leuchten: F.tuerkis });
      for (const s of [-1, 1]) u.teil(zylinder(0.05, 0.05, 0.03, 8), F.dunkel, 0, 0.05, s * 0.1, { rx: HALB });
    },
    { tempo: 0.28 },
  );
  brocken(b, -2.0, 1.2, 0.7, rnd, bi.gestein, F.stahl);
  return { rauch: schlote, hoehe: dy + 1.9 };
};

/** Atelier = Regenbogen-/Korallenwelt: weiße Kuppel unter einem Regenbogen, Korallen, Staffelei, drehende Skulptur */
const atelier: Bauer = (b, _g, rnd) => {
  const bi = BIOM.koralle;
  welt(b, bi, rnd, { weg: 0.95 });
  for (let i = 0; i < 8; i++) b.teil(scheibe(0.1 + rnd() * 0.14, 8), REGENBOGEN[i % 6]!, (rnd() - 0.5) * 3.6, BODEN + 0.016, 0.9 + rnd() * 1.0, { keinSchatten: true, sx: 1 + rnd() * 0.6 });
  const mz = -0.55;
  const top = habitat(b, { z: mz, r: 1.2, h: 1.2, kuppel: bi.kuppel, band: F.rosa, rippen: 0 });
  // Regenbogen spannt sich über die Kuppel
  REGENBOGEN.forEach((f, i) => b.teil(torus(2.0 - i * 0.085, 0.045), f, 0, BODEN + 0.75, mz - 0.15, { leuchten: f }));
  for (const a of [-1.75, -0.95, 0.95, 1.75]) fenster(b, Math.sin(a) * 1.21, BODEN + 0.72, mz + Math.cos(a) * 1.21, a, { w: 0.5, h: 0.5, rahmen: F.stahl, kreuz: true });
  // Oberlicht
  b.teil(zylinder(0.4, 0.46, 0.12, 12), F.grau, 0, top - 0.02, mz);
  b.teil(halbkugel(0.36, 12), glas(), 0, top + 0.03, mz, { sy: 0.6 });
  schleuse(b, 0, mz + 1.14, 0, { farbe: F.lila, licht: bi.leucht });
  anzeige(b, 'ATELIER', 0, BODEN + 1.72, mz + 1.2, 0, 0.9, 0.22, '#ffb0e0');
  // Staffelei mit Planetenbild
  b.mit(-1.45, BODEN, 1.2, 0.5, () => {
    for (const s of [-1, 1]) b.teil(quader(0.04, 1.1, 0.04), F.stahl, s * 0.2, 0.54, 0.05, { rz: s * 0.12 });
    b.teil(quader(0.04, 1.05, 0.04), F.stahl, 0, 0.5, -0.18, { rx: -0.3 });
    b.teil(kasten(0.66, 0.52, 0.03, 0.01), F.huelle, 0, 0.75, 0.09);
    b.teil(quader(0.6, 0.46, 0.012), F.solar, 0, 0.75, 0.105);
    b.teil(zylinder(0.13, 0.13, 0.012, 14), F.orange, -0.05, 0.74, 0.115, { rx: HALB });
    b.teil(torus(0.2, 0.014), F.gold, -0.05, 0.74, 0.118, { rz: 0.4, sy: 0.35 });
    for (const [sx, sy] of [[0.2, 0.9], [0.22, 0.62], [-0.24, 0.92]] as const) b.teil(kugel(0.014, 4, 3), F.huelle, sx, sy, 0.115);
  });
  ['#dc5240', F.blau, F.gold, F.gruen].forEach((f, i) => {
    b.teil(zylinder(0.07, 0.06, 0.13, 8), F.huelle, -0.95 + i * 0.17, BODEN + 0.065, 1.7);
    b.teil(zylinder(0.06, 0.06, 0.012, 8), f, -0.95 + i * 0.17, BODEN + 0.135, 1.7);
  });
  // Skulptur dreht sich auf dem Sockel
  b.teil(zylinder(0.24, 0.28, 0.3, 8), F.huelle, 1.55, BODEN + 0.15, 1.2);
  drehend(
    b,
    1.55,
    BODEN + 0.3,
    1.2,
    (u) => {
      u.teil(torus(0.24, 0.05), F.rosa, 0, 0.36, 0, { rz: 0.4 });
      u.teil(kugel(0.11, 10, 8), F.gold, 0, 0.36, 0, { metall: true });
      u.teil(kegel(0.1, 0.3, 4), F.blau, 0.05, 0.75, 0, { rz: -0.3, flach: true });
    },
    { achse: 'y', tempo: 0.4 },
  );
  // Farbkugeln schweben im Kreis über der Kuppel
  b.lebendig(
    0,
    top + 0.75,
    mz,
    (u) => {
      for (let i = 0; i < 6; i++) {
        const f = [F.rosa, F.gold, F.blau][i % 3]!;
        u.teil(kugel(0.09 + (i % 2) * 0.03, 8, 6), f, Math.sin(i * 1.05) * 0.75, (i % 2) * 0.2, Math.cos(i * 1.05) * 0.75, { leuchten: f });
      }
    },
    (obj, t) => {
      obj.rotation.y = t * 0.45;
      obj.position.y = Math.sin(t * 0.9) * 0.08;
    },
  );
  // Korallen und eine Anemone, die sich wiegt
  koralle(b, -1.95, -1.6, 2.3, bi.pflanze, rnd);
  koralle(b, 1.95, -1.55, 1.9, bi.pflanze2, rnd);
  koralle(b, 2.02, 0.35, 1.2, F.tuerkis, rnd);
  koralle(b, -2.02, 0.15, 1.1, F.lila, rnd);
  for (const [fx, fz, f] of [[0.7, -2.0, F.rosa], [-0.8, -2.05, F.orange]] as const) {
    b.teil(zylinder(0.03, 0.04, 0.3, 5), f, fx, BODEN + 0.15, fz);
    b.teil(zylinder(0.4, 0.4, 0.03, 12), f, fx, BODEN + 0.6, fz, { rx: HALB, sx: 1.0, sy: 1.0 });
  }
  wehend(
    b,
    0.85,
    BODEN,
    1.62,
    (u) => {
      u.teil(zylinder(0.08, 0.1, 0.16, 8), bi.pflanze, 0, 0.08, 0);
      for (let i = 0; i < 7; i++) u.teil(zylinder(0.012, 0.022, 0.26, 5), i % 2 ? bi.pflanze : bi.pflanze2, Math.sin(i * 0.9) * 0.06, 0.27, Math.cos(i * 0.9) * 0.06, { rz: -Math.sin(i * 0.9) * 0.4, rx: Math.cos(i * 0.9) * 0.4 });
    },
    { staerke: 0.12, tempo: 1.3 },
  );
  const rauch = luefter(b, 0.75, BODEN + 1.75, mz - 0.6, 0.35);
  return { rauch: [rauch], hoehe: BODEN + 3.0 };
};

/** Hafen = Wasserwelt: leuchtendes Becken mit Frachtschiff, Schwenkkran, Kai mit Lagerkuppel und Münz-Hologramm (Handel) */
const hafen: Bauer = (b, _g, rnd) => {
  const bi = BIOM.wasser;
  b.teil(kasten(PLATZ, 0.14, PLATZ, 0.05), F.stegDunkel, 0, 0.07, 0);
  b.teil(kasten(PLATZ - 0.1, 0.16, PLATZ - 0.1, 0.04), F.steg, 0, 0.08, 0);
  b.teil(quader(PLATZ - 0.7, 0.02, 2.9), bi.boden, 0, 0.172, -0.72, { glanz: true, keinSchatten: true, leuchten: '#0f4f6a' });
  for (let i = 0; i < 9; i++) b.teil(scheibe(0.12 + rnd() * 0.22, 9), bi.boden2, (rnd() - 0.5) * 3.8, 0.184, -0.75 + (rnd() - 0.5) * 2.5, { keinSchatten: true, sx: 1.8 });
  const K = 0.24;
  b.teil(kasten(PLATZ - 0.7, K, 1.6, 0.03), F.grau, 0, K / 2, 1.35);
  for (let i = 0; i < 9; i++) b.teil(quader(0.25, 0.012, 0.14), i % 2 ? F.orange : F.dunkel, -2.0 + i * 0.5, K + 0.006, 0.63, { keinSchatten: true });
  // Lagerkuppel auf dem Kai
  const top = habitat(b, { x: -1.35, z: 1.12, r: 0.66, h: 0.62, kuppel: bi.kuppel, y0: K, fensterN: 2, von: -1.0, bis: 1.0, rippen: 1, seg: 12 });
  schleuse(b, -1.35, 1.6, 0, { farbe: F.blau, y0: K, s: 0.56 });
  antenne(b, -1.35, top, 1.12, 0.6);
  // Pier ins Becken
  b.teil(kasten(0.6, 0.07, 1.5, 0.02), F.grau, -1.55, 0.3, -0.25);
  for (const pz of [0.3, -0.35, -0.95]) for (const s of [-1, 1]) b.teil(zylinder(0.05, 0.05, 0.4, 6), F.stahl, -1.55 + s * 0.26, 0.2, pz);
  for (const s of [-1, 1]) poller(b, -1.55 + s * 0.26, -0.95, F.tuerkis, 0.3, 0.33);
  // Frachtschiff schaukelt im Becken
  b.lebendig(
    0.6,
    0.17,
    -1.0,
    (u) => {
      u.teil(kasten(2.0, 0.42, 0.8, 0.18), F.huelle, 0, 0.17, 0);
      u.teil(kugel(0.4, 10, 6), F.huelle, 0.95, 0.17, 0, { sx: 1.3, sy: 0.52 });
      u.teil(quader(2.05, 0.07, 0.82), F.orange, 0, 0.26, 0);
      u.teil(kasten(1.9, 0.05, 0.7, 0.02), F.grau, 0, 0.4, 0);
      u.teil(kasten(0.5, 0.36, 0.6, 0.06), F.huelle, -0.62, 0.6, 0);
      for (const s of [-1, 1]) fenster(u, -0.62, 0.64, s * 0.3, s > 0 ? 0 : Math.PI, { w: 0.34, h: 0.16, rahmen: F.grau });
      fenster(u, -0.37, 0.64, 0, HALB, { w: 0.4, h: 0.16, rahmen: F.grau });
      u.teil(halbkugel(0.26, 12), bi.kuppel, -0.62, 0.78, 0, { sy: 0.7, name: 'dach2' });
      u.teil(kasten(0.36, 0.26, 0.5, 0.03), F.gold, -0.05, 0.55, 0);
      u.teil(kasten(0.36, 0.26, 0.5, 0.03), F.orange, 0.36, 0.55, 0);
      u.teil(kasten(0.36, 0.24, 0.5, 0.03), F.gold, 0.16, 0.8, 0);
      u.teil(zylinder(0.02, 0.03, 0.8, 5), F.grau, -0.82, 1.15, 0);
      u.teil(kugel(0.04, 6, 5), F.tuerkis, -0.82, 1.57, 0, { leuchten: F.tuerkis });
      for (const s of [-1, 1]) u.teil(zylinder(0.09, 0.07, 0.3, 8), F.tuerkis, -1.05, 0.14, s * 0.24, { rz: HALB, leuchten: F.tuerkis });
    },
    (obj, t) => {
      obj.position.y = Math.sin(t * 1.1) * 0.03;
      obj.rotation.x = Math.sin(t * 0.8) * 0.035;
      obj.rotation.z = Math.sin(t * 0.6 + 1) * 0.015;
    },
    0.12,
  );
  b.licht(-0.2, 1.7, -1.0, 2);
  // Schwenkkran
  b.teil(kasten(0.5, 0.26, 0.5, 0.05), F.dunkel, 1.7, K + 0.13, 0.98);
  b.teil(zylinder(0.07, 0.1, 1.5, 8), F.orange, 1.7, K + 1.0, 0.98);
  b.lebendig(
    1.7,
    K + 1.75,
    0.98,
    (u) => {
      u.teil(kasten(0.14, 0.12, 1.75, 0.03), F.orange, 0, 0.02, -0.5);
      u.teil(kasten(0.26, 0.24, 0.3, 0.04), F.dunkel, 0, 0, 0.36);
      u.teil(quader(0.012, 0.75, 0.012), F.dunkel, 0, -0.38, -1.25);
      u.teil(kasten(0.32, 0.24, 0.3, 0.03), F.gold, 0, -0.85, -1.25);
      u.teil(quader(0.33, 0.03, 0.31), F.dunkel, 0, -0.85, -1.25);
    },
    (obj, t) => void (obj.rotation.y = 0.35 + Math.sin(t * 0.3) * 0.55),
    0.35,
  );
  // Handels-Terminal mit Münz-Hologramm
  b.mit(0.35, K, 1.25, 0, () => {
    b.teil(kasten(0.5, 0.5, 0.3, 0.05), F.dunkel, 0, 0.25, 0);
    b.teil(quader(0.4, 0.2, 0.012), F.tuerkis, 0, 0.32, 0.155, { leuchten: F.tuerkis });
    b.teil(zylinder(0.12, 0.16, 0.06, 10), F.stahl, 0, 0.53, 0);
    drehend(
      b,
      0,
      0.9,
      0,
      (u) => {
        u.teil(zylinder(0.2, 0.2, 0.04, 16), F.gold, 0, 0, 0, { rx: HALB, leuchten: '#c98a1a' });
        u.teil(torus(0.14, 0.016), '#fff0b0', 0, 0, 0, { leuchten: '#ffd95a' });
      },
      { achse: 'y', tempo: 1.3 },
    );
    b.licht(0, 0.9, 0, 1.6);
  });
  for (const s of [-1, 1]) b.teil(zylinder(0.03, 0.04, 1.3, 6), F.stahl, -0.45 + s * 0.42, K + 0.65, 0.7);
  anzeige(b, 'HAFEN', -0.45, K + 1.15, 0.7, 0, 0.84, 0.28, '#7ff5ff');
  // Container, Poller mit Tau
  fracht(b, 1.05, K, 1.62, 1.0, F.orange, 0.1);
  fracht(b, 1.4, K, 1.68, 0.9, F.blau, 0.6);
  fracht(b, 1.1, K + 0.26, 1.63, 0.8, F.gold, 0.5);
  for (const fx of [-0.55, 0.95, 2.0]) {
    b.teil(zylinder(0.06, 0.08, 0.22, 8), F.dunkel, fx, K + 0.11, 0.66);
    b.teil(torus(0.08, 0.02), F.creme, fx, K + 0.14, 0.66, { rx: HALB });
  }
  // Bojen, Qualle, das freundliche Wasserwesen taucht auf und ab
  for (const [bx, bz] of [[-0.85, -1.9], [2.0, -0.2]] as const)
    wippend(
      b,
      bx,
      0.2,
      bz,
      (u) => {
        u.teil(kegel(0.13, 0.3, 8), F.rot, 0, 0.12, 0);
        u.teil(zylinder(0.1, 0.13, 0.06, 8), F.huelle, 0, 0.02, 0);
        u.teil(kugel(0.04, 6, 5), F.rot, 0, 0.3, 0, { leuchten: F.rot });
      },
      { hub: 0.03, schaukel: 0.12, tempo: 1.4 },
    );
  wippend(
    b,
    1.75,
    0.75,
    -1.9,
    (u) => {
      u.teil(halbkugel(0.17, 10), F.rosa, 0, 0, 0, { leuchten: F.rosa, transparent: 0.75 });
      for (let i = 0; i < 5; i++) u.teil(zylinder(0.008, 0.012, 0.3, 4), F.rosa, Math.sin(i * 1.26) * 0.09, -0.15, Math.cos(i * 1.26) * 0.09, { leuchten: F.rosa, transparent: 0.75 });
    },
    { hub: 0.1, tempo: 0.9, dreh: 0.3 },
  );
  b.lebendig(
    -0.75,
    0.12,
    -0.75,
    (u) => {
      u.teil(zylinder(0.07, 0.1, 0.5, 8), bi.pflanze, 0, 0.2, 0);
      u.teil(kugel(0.13, 10, 8), bi.pflanze, 0.04, 0.5, 0, { sx: 1.25 });
      for (const s of [-1, 1]) {
        u.teil(kugel(0.03, 6, 5), F.dunkel, 0.14, 0.54, s * 0.07);
        u.teil(kegel(0.03, 0.12, 4), bi.pflanze, -0.02, 0.66, s * 0.07, { rx: s * 0.4 });
      }
    },
    (obj, t) => {
      const p = (t * 0.12) % 1;
      const hoch = p < 0.15 ? p / 0.15 : p < 0.7 ? 1 : p < 0.85 ? 1 - (p - 0.7) / 0.15 : 0;
      obj.position.y = -0.75 * (1 - hoch * hoch * (3 - 2 * hoch));
      obj.rotation.y = Math.sin(t * 0.5) * 0.9;
    },
  );
  for (const [px, pz] of [[2.0, -1.2], [-2.0, -1.4], [-0.2, -2.05]] as const) for (let i = 0; i < 3; i++) b.teil(kegel(0.03, 0.4 + i * 0.12, 4), bi.pflanze, px + i * 0.06, 0.3 + i * 0.05, pz + (i % 2) * 0.07, { flach: true });
  // Leuchtbake
  b.teil(zylinder(0.05, 0.07, 1.3, 6), F.huelle, 2.05, 0.8, -2.0);
  for (const yy of [0.5, 0.95]) b.teil(zylinder(0.065, 0.07, 0.16, 6), F.rot, 2.05, yy, -2.0);
  blink(b, 2.05, 1.5, -2.0, bi.leucht, 1.6, 2);
  b.licht(2.05, 1.5, -2.0, 2.4);
  return { rauch: [V(-0.3, 1.8, -1.0)], hoehe: 3.1 };
};

/** E284: Kristall-Schachfigur (Fuß auf y = 0, Höhe ≈ 0,55·s): kantige Prismen, Spitzen und Facetten */
function kristallFigur(b: Bausatz, art: 'bauer' | 'turm' | 'springer' | 'laeufer' | 'dame' | 'koenig', x: number, y: number, z: number, farbe: string, s = 1, ry = 0, leucht = false) {
  const o = { flach: true, ...(leucht ? { leuchten: farbe } : { glanz: true }) };
  const fuss = dunkler(farbe, 0.18);
  b.mit(x, y, z, ry, () => {
    b.teil(zylinder(0.12, 0.15, 0.06, 6), fuss, 0, 0.03, 0, { flach: true, glanz: true });
    if (art === 'bauer') {
      b.teil(zylinder(0.045, 0.09, 0.18, 6), farbe, 0, 0.15, 0, o);
      b.teil(ikosaeder(0.075, 0), farbe, 0, 0.3, 0, o);
      return;
    }
    if (art === 'turm') {
      b.teil(zylinder(0.085, 0.105, 0.28, 6), farbe, 0, 0.2, 0, o);
      b.teil(zylinder(0.12, 0.09, 0.07, 6), farbe, 0, 0.37, 0, o);
      for (let k = 0; k < 6; k++) b.teil(kegel(0.03, 0.1, 4), farbe, Math.cos((k * TAU) / 6) * 0.09, 0.45, Math.sin((k * TAU) / 6) * 0.09, o);
      return;
    }
    if (art === 'springer') {
      b.teil(zylinder(0.07, 0.1, 0.12, 6), farbe, 0, 0.12, 0, o);
      b.teil(kasten(0.1, 0.24, 0.13, 0.01), farbe, 0, 0.29, -0.01, { ...o, rx: -0.25 });
      b.teil(kegel(0.07, 0.24, 4), farbe, 0, 0.4, 0.08, { ...o, rx: 1.25 });
      for (const sx of [-1, 1]) b.teil(kegel(0.025, 0.1, 4), farbe, sx * 0.03, 0.48, -0.04, o);
      b.teil(kegel(0.03, 0.18, 4), fuss, 0, 0.36, -0.09, { flach: true, glanz: true, rx: -0.5 });
      return;
    }
    const h = art === 'laeufer' ? 0.26 : 0.32;
    b.teil(zylinder(0.05, 0.1, h, 6), farbe, 0, 0.06 + h / 2, 0, o);
    if (art === 'laeufer') {
      b.teil(kegel(0.07, 0.12, 6), farbe, 0, 0.38, 0, { ...o, rx: Math.PI });
      b.teil(kegel(0.07, 0.18, 6), farbe, 0, 0.53, 0, o);
    } else if (art === 'dame') {
      b.teil(zylinder(0.1, 0.06, 0.08, 6), farbe, 0, 0.42, 0, o);
      for (let k = 0; k < 6; k++) b.teil(kegel(0.025, 0.09, 4), farbe, Math.cos((k * TAU) / 6) * 0.085, 0.5, Math.sin((k * TAU) / 6) * 0.085, o);
      b.teil(ikosaeder(0.04, 0), farbe, 0, 0.5, 0, o);
    } else {
      b.teil(zylinder(0.095, 0.06, 0.09, 6), farbe, 0, 0.42, 0, o);
      b.teil(kasten(0.04, 0.16, 0.04, 0.005), farbe, 0, 0.54, 0, o);
      b.teil(kasten(0.12, 0.04, 0.04, 0.005), farbe, 0, 0.56, 0, o);
    }
  }, s);
}

/** E284: Schachhaus = Kristallwelt: Biom-Kuppel mit Brett-Band, Gartenbrett aus Kristallplatten mit Kristall-Figuren, Turm-Kristall, schwebender Springer */
const schachhaus: Bauer = (b, _g, rnd) => {
  const bi = BIOM.kristall;
  const mx = -0.75;
  const mz = -0.9;
  const r = 1.1;
  welt(b, bi, rnd, { weg: mz + r + 0.5, wegX: mx, flecken: 5 });
  const top = habitat(b, { x: mx, z: mz, r, h: 1.05, kuppel: bi.kuppel, band: F.lila, fensterN: 2, von: -1.0, bis: 1.0, rippen: 2 });
  // Brett-Band hell/dunkel rund um die Wand
  for (let reihe = 0; reihe < 2; reihe++)
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * TAU;
      b.teil(quader(0.29, 0.12, 0.03), (i + reihe) % 2 ? F.dunkel : F.huelle, mx + Math.sin(a) * (r + 0.025), BODEN + 0.48 + reihe * 0.125, mz + Math.cos(a) * (r + 0.025), { ry: a, keinSchatten: true });
    }
  for (const a of [-2.0, 2.0]) fenster(b, mx + Math.sin(a) * r * 1.005, BODEN + 0.78, mz + Math.cos(a) * r * 1.005, a, { w: 0.4, h: 0.32, rahmen: F.stahl });
  schleuse(b, mx, mz + r - 0.06, 0, { farbe: F.lila, licht: bi.leucht });
  anzeige(b, 'SCHACH', mx, BODEN + 1.72, mz + r - 0.02, 0, 0.8, 0.2, '#d9c6ff');
  antenne(b, mx + 0.35, top - 0.12, mz - 0.2, 0.7, { schuessel: false, licht: bi.leucht });
  const rauch = luefter(b, mx - 0.5, top - 0.35, mz - 0.4, 0.3);
  // Brett aus Kristallplatten vorn rechts
  const feld = 0.17;
  const bx = 0.95;
  const bz = 0.9;
  b.teil(kasten(feld * 8 + 0.16, 0.06, feld * 8 + 0.16, 0.02), bi.gestein, bx, BODEN + 0.03, bz);
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 8; j++) b.teil(quader(feld - 0.014, 0.024, feld - 0.014), (i + j) % 2 ? bi.gestein : F.creme, bx - 0.595 + i * feld, BODEN + 0.07, bz - 0.595 + j * feld, { keinSchatten: true, glanz: true });
  const hell = bi.pflanze2;
  const dunkel = bi.pflanze;
  const stellung: [Parameters<typeof kristallFigur>[1], number, number, string][] = [
    ['koenig', 6, 7, hell], ['turm', 5, 7, hell], ['bauer', 6, 6, hell], ['bauer', 7, 5, hell], ['springer', 2, 5, hell], ['dame', 3, 4, hell],
    ['koenig', 6, 0, dunkel], ['turm', 0, 0, dunkel], ['bauer', 5, 1, dunkel], ['bauer', 6, 1, dunkel], ['laeufer', 4, 2, dunkel], ['springer', 5, 2, dunkel],
  ];
  for (const [art, i, j, f] of stellung) kristallFigur(b, art, bx - 0.595 + i * feld, BODEN + 0.082, bz - 0.595 + j * feld, f, 0.55, f === dunkel ? Math.PI : 0);
  // Turm-Kristall hinten rechts: wächst als große Turm-Figur aus dem Gestein
  brocken(b, 1.5, -1.35, 1.1, rnd, bi.gestein, bi.boden2);
  kristallFigur(b, 'turm', 1.5, BODEN + 0.12, -1.35, bi.pflanze, 3.2, 0.3, true);
  kristalle(b, 1.95, -0.55, 0.7, rnd, [bi.pflanze2, bi.pflanze], { n: 3 });
  // schwebender Kristall-Springer über einem Sockel vorn links
  b.teil(zylinder(0.3, 0.36, 0.2, 6), bi.gestein, -1.55, BODEN + 0.1, 1.3, { flach: true });
  b.teil(zylinder(0.22, 0.22, 0.02, 6), bi.leucht, -1.55, BODEN + 0.21, 1.3, { leuchten: bi.leucht, keinSchatten: true });
  b.licht(-1.55, BODEN + 0.8, 1.3, 1.8);
  wippend(b, -1.55, BODEN + 0.32, 1.3, (u) => kristallFigur(u, 'springer', 0, 0, 0, bi.pflanze2, 2.0, 0, true), { hub: 0.07, tempo: 1.0, dreh: 0.4 });
  kristalle(b, -2.0, -1.9, 0.8, rnd, [bi.pflanze, bi.pflanze2]);
  kristalle(b, 0.35, -1.95, 0.6, rnd, [bi.pflanze2, bi.pflanze], { n: 3 });
  poller(b, mx + 0.5, 1.35, bi.leucht);
  poller(b, mx - 0.5, 1.35, bi.leucht);
  return { rauch: [rauch], hoehe: Math.max(top + 0.8, BODEN + 2.0) };
};

// ---- Wohnhabitate: jedes weitere Gebäude ist eine von sieben kleinen Welten ------------------------------

type HausErg = { rauch: THREE.Vector3; hoehe: number };
const namensschild = (b: Bausatz, name: string, x: number, y: number, z: number, farbe: string) => {
  anzeige(b, name, x, y, z, 0, 1.1, 0.22, farbe);
  for (const s of [-1, 1]) b.teil(quader(0.03, 0.03, 0.14), F.stahl, x + s * 0.4, y, z - 0.07);
};

function hausKristall(b: Bausatz, name: string, rnd: () => number): HausErg {
  const bi = BIOM.kristall;
  const kr = [bi.pflanze, bi.pflanze2, bi.leucht];
  welt(b, bi, rnd, { weg: 0.95 });
  const top = habitat(b, { z: -0.5, r: 1.15, h: 1.1, kuppel: bi.kuppel, band: F.lila });
  for (const a of [-1.7, -0.78, 0.78, 1.7]) fenster(b, Math.sin(a) * 1.155, BODEN + 0.66, -0.5 + Math.cos(a) * 1.155, a, { rund: true, w: 0.3, rahmen: F.stahl });
  schleuse(b, 0, 0.59, 0, { farbe: F.lila });
  namensschild(b, name, 0, BODEN + 1.7, 0.72, '#e2ccff');
  antenne(b, 0, top - 0.02, -0.5, 0.8);
  kristalle(b, -1.75, -1.7, 2.2, rnd, kr, { n: 5 });
  kristalle(b, 1.9, -1.2, 1.5, rnd, kr);
  kristalle(b, -1.95, 0.9, 0.8, rnd, kr, { n: 3 });
  solar(b, 1.75, BODEN, 1.2, -0.5);
  poller(b, -0.55, 1.75, bi.leucht);
  return { rauch: luefter(b, -0.6, BODEN + 1.65, -1.0, 0.35), hoehe: top + 1.0 };
}

function hausDschungel(b: Bausatz, name: string, rnd: () => number): HausErg {
  const bi = BIOM.dschungel;
  welt(b, bi, rnd, { weg: 0.9, wegX: -0.6 });
  const top = habitat(b, { x: -0.6, z: -0.5, r: 1.0, h: 1.05, kuppel: bi.kuppel, band: F.gold });
  for (const a of [-1.8, -0.85, 0.85]) fenster(b, -0.6 + Math.sin(a) * 1.005, BODEN + 0.64, -0.5 + Math.cos(a) * 1.005, a, { rund: true, w: 0.28, rahmen: F.stahl });
  schleuse(b, -0.6, 0.44, 0, { farbe: F.gruen });
  namensschild(b, name, -0.6, BODEN + 1.68, 0.56, '#c8ff8a');
  // kleines Gewächshaus
  b.teil(zylinder(0.72, 0.78, 0.3, 14), F.huelle, 1.15, BODEN + 0.15, -0.2);
  b.teil(scheibe(0.66, 12), '#3f6a58', 1.15, BODEN + 0.31, -0.2, { keinSchatten: true });
  pilz(b, 1.0, -0.3, 0.8, F.rosa, { y0: BODEN + 0.3, ohnePunkte: true });
  farn(b, 1.35, -0.05, 0.9, bi.pflanze, BODEN + 0.3);
  b.teil(halbkugel(0.7, 16), '#c8fff0', 1.15, BODEN + 0.31, -0.2, { transparent: 0.28, glanz: true, keinSchatten: true });
  for (let i = 0; i < 2; i++) b.teil(torus(0.705, 0.016), F.grau, 1.15, BODEN + 0.31, -0.2, { ry: i * HALB + 0.3 });
  b.lebendig(
    -1.9,
    BODEN,
    -1.8,
    (u) => tentakelbaum(u, 0, 0, 1.6, rnd, { y0: 0 }),
    (obj, t) => {
      obj.rotation.z = Math.sin(t * 0.8) * 0.04;
      obj.rotation.x = Math.sin(t * 0.6 + 1) * 0.03;
    },
  );
  tentakelbaum(b, 1.95, -1.8, 1.2, rnd, { frucht: F.rosa });
  farn(b, -1.95, 0.8, 1.1, bi.pflanze);
  farn(b, 1.9, 1.3, 0.9, '#3f6a58');
  return { rauch: luefter(b, -1.1, BODEN + 1.55, -1.0, 0.35), hoehe: top + 0.6 };
}

function hausEis(b: Bausatz, name: string, rnd: () => number): HausErg {
  const bi = BIOM.eis;
  welt(b, bi, rnd, { weg: 0.75 });
  const hz = -0.55;
  // liegende Wohnröhre
  b.teil(kasten(3.0, 0.5, 1.9, 0.08), F.grau, 0, BODEN + 0.25, hz);
  b.teil(zylinder(1.0, 1.0, 3.0, 16), bi.kuppel, 0, BODEN + 0.5, hz, { rz: HALB, name: 'dach' });
  for (const s of [-1, 1]) {
    b.teil(zylinder(0.94, 0.94, 0.12, 16), F.huelle, s * 1.5, BODEN + 0.5, hz, { rz: HALB });
    fenster(b, s * 1.57, BODEN + 0.95, hz, s * HALB, { rund: true, w: 0.5, rahmen: F.stahl });
  }
  for (const sx of [-0.9, 0.9]) b.teil(torus(1.01, 0.03), F.grau, sx, BODEN + 0.5, hz, { ry: HALB });
  for (const fx of [-1.0, 1.0]) fenster(b, fx, BODEN + 1.02, hz + 0.86, 0, { rund: true, w: 0.3, rahmen: F.stahl });
  schleuse(b, 0, hz + 0.85, 0, { farbe: F.blau });
  namensschild(b, name, 0, BODEN + 1.7, hz + 1.0, '#bff4ff');
  for (let i = 0; i < 9; i++) b.teil(kegel(0.035, 0.14 + (i % 3) * 0.05, 5), bi.boden2, -1.3 + i * 0.33, BODEN + 0.92 - (i % 2) * 0.04, hz + 0.93, { rz: Math.PI, glanz: true });
  antenne(b, 0.9, BODEN + 1.46, hz, 0.7);
  const eis = [bi.boden2, bi.pflanze, bi.pflanze2];
  kristalle(b, -1.95, -1.9, 1.6, rnd, eis, { matt: true, n: 5 });
  kristalle(b, 2.0, 1.2, 0.9, rnd, eis, { matt: true });
  for (const [sx, sz, s] of [[-1.9, 1.2, 1], [1.7, -1.95, 1.2], [0.9, 1.6, 0.5]] as const) b.teil(kugel(0.3 * s, 8, 6), bi.boden2, sx, BODEN + 0.02, sz, { sy: 0.4 });
  // Schneemann mit Antenne
  b.teil(kugel(0.16, 8, 6), bi.boden2, -1.5, BODEN + 0.14, 1.45);
  b.teil(kugel(0.11, 8, 6), bi.boden2, -1.5, BODEN + 0.36, 1.45);
  b.teil(kegel(0.02, 0.08, 4), F.orange, -1.5, BODEN + 0.37, 1.56, { rx: HALB });
  b.teil(zylinder(0.006, 0.006, 0.14, 4), F.dunkel, -1.5, BODEN + 0.52, 1.45);
  return { rauch: luefter(b, -0.9, BODEN + 1.42, hz - 0.3, 0.35), hoehe: BODEN + 2.5 };
}

function hausWueste(b: Bausatz, name: string, rnd: () => number): HausErg {
  const bi = BIOM.wueste;
  welt(b, bi, rnd, { weg: 0.6 });
  const hz = -0.5;
  // Wohnturm aus zwei Trommeln mit Sonnendach
  b.teil(zylinder(0.98, 1.06, 0.16, 16), F.stahl, 0, BODEN + 0.08, hz);
  b.teil(zylinder(0.88, 0.92, 1.15, 16), F.huelle, 0, BODEN + 0.58, hz);
  b.teil(zylinder(0.95, 0.95, 0.08, 16), F.orange, 0, BODEN + 1.18, hz);
  b.teil(zylinder(0.7, 0.74, 0.95, 16), F.creme, 0, BODEN + 1.68, hz);
  b.teil(zylinder(1.15, 0.8, 0.16, 16), bi.kuppel, 0, BODEN + 2.22, hz, { name: 'dach' });
  b.teil(zylinder(1.17, 1.17, 0.04, 16), F.grau, 0, BODEN + 2.31, hz);
  for (const a of [-1.3, 1.3, 3.14]) fenster(b, Math.sin(a) * 0.905, BODEN + 0.7, hz + Math.cos(a) * 0.905, a, { rund: true, w: 0.3, rahmen: F.stahl });
  for (const a of [-0.7, 0.7, 2.2, -2.2]) fenster(b, Math.sin(a) * 0.725, BODEN + 1.72, hz + Math.cos(a) * 0.725, a, { w: 0.24, h: 0.34, rahmen: F.stahl, bogen: true });
  // Balkon und Leiter
  b.teil(kasten(0.7, 0.05, 0.34, 0.02), F.grau, 0, BODEN + 1.24, hz + 0.95);
  for (const s of [-1, 0, 1]) b.teil(quader(0.025, 0.24, 0.025), F.stahl, s * 0.33, BODEN + 1.38, hz + 1.1);
  b.teil(quader(0.7, 0.025, 0.025), F.stahl, 0, BODEN + 1.5, hz + 1.1);
  schleuse(b, 0, hz + 0.8, 0, { farbe: F.gold, s: 0.9 });
  namensschild(b, name, 0, BODEN + 2.02, hz + 0.82, '#ffd27a');
  // Sonnensegel dreht sich der Sonne nach
  b.teil(zylinder(0.03, 0.04, 0.4, 6), F.stahl, 0, BODEN + 2.5, hz);
  b.lebendig(
    0,
    BODEN + 2.72,
    hz,
    (u) => {
      u.teil(kasten(1.3, 0.035, 0.6, 0.01), F.solar, 0, 0, 0, { rx: -0.5, glanz: true });
      for (let i = -2; i <= 2; i++) u.teil(quader(0.012, 0.04, 0.6), F.grau, i * 0.26, 0.003, 0, { rx: -0.5 });
    },
    (obj, t) => void (obj.rotation.y = Math.sin(t * 0.12) * 1.2),
  );
  // Wassertank auf Stelzen, Dünen, Kakteen
  for (let i = 0; i < 3; i++) b.teil(zylinder(0.025, 0.03, 0.7, 5), F.stahl, 1.7 + Math.sin(i * 2.09) * 0.2, BODEN + 0.35, -1.5 + Math.cos(i * 2.09) * 0.2);
  b.teil(kugel(0.34, 12, 8), F.blau, 1.7, BODEN + 0.9, -1.5);
  b.teil(torus(0.345, 0.025), F.huelle, 1.7, BODEN + 0.9, -1.5, { rx: HALB });
  for (const [dx, dz, s] of [[-1.85, -1.8, 1.1], [1.9, 1.5, 0.6]] as const) b.teil(kugel(0.5 * s, 10, 6), bi.boden2, dx, BODEN, dz, { sy: 0.3, sx: 1.4 });
  kugelkaktus(b, -1.9, 0.6, 1.0, bi);
  kugelkaktus(b, -1.55, 1.5, 0.6, bi);
  kugelkaktus(b, 1.95, 0.2, 0.8, bi);
  brocken(b, 0.3, -2.0, 0.9, rnd, bi.gestein, bi.boden2);
  return { rauch: luefter(b, -0.5, BODEN + 2.3, hz - 0.3, 0.3), hoehe: BODEN + 3.3 };
}

function hausPilz(b: Bausatz, name: string, rnd: () => number): HausErg {
  const bi = BIOM.pilz;
  const hut = [bi.kuppel, F.lila, '#3fb8a8', F.orange][Math.floor(rnd() * 4)]!;
  welt(b, bi, rnd, { weg: 0.75 });
  const mz = -0.5;
  b.teil(zylinder(1.0, 1.1, 0.12, 14), bi.gestein, 0, BODEN + 0.06, mz);
  b.teil(zylinder(0.8, 0.96, 1.35, 14), F.creme, 0, BODEN + 0.68, mz);
  b.teil(zylinder(1.42, 0.8, 0.26, 16), dunkler(F.creme, 0.09), 0, BODEN + 1.46, mz);
  b.teil(halbkugel(1.5, 18), hut, 0, BODEN + 1.57, mz, { sy: 0.65, name: 'dach' });
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4 + 0.5;
    const e = 0.3 + ((i * 5) % 7) * 0.13;
    b.teil(kugel(0.15 - (i % 3) * 0.03, 8, 6), F.creme, Math.sin(a) * Math.cos(e) * 1.48, BODEN + 1.57 + Math.sin(e) * 1.48 * 0.65, mz + Math.cos(a) * Math.cos(e) * 1.48, { sy: 0.35 });
  }
  schleuse(b, 0, mz + 0.8, 0, { farbe: F.tuerkis, licht: bi.leucht, s: 0.9 });
  for (const a of [-1.1, 1.1, 2.6]) fenster(b, Math.sin(a) * 0.87, BODEN + 0.8, mz + Math.cos(a) * 0.87, a, { rund: true, w: 0.3, rahmen: F.stahl });
  namensschild(b, name, 0, BODEN + 1.45, mz + 1.42, '#ff9ad8');
  pulsierend(
    b,
    1.8,
    BODEN,
    1.1,
    (u) => {
      pilz(u, 0, 0, 1.3, bi.pflanze2, { y0: 0, ohnePunkte: true });
      pilz(u, -0.28, 0.2, 0.8, bi.pflanze2, { y0: 0, ohnePunkte: true });
    },
    { von: 0.94, bis: 1.06, tempo: 1.5 },
  );
  pilz(b, -1.85, -1.7, 2.2, F.rosa);
  pilz(b, 1.9, -1.8, 1.5, bi.pflanze2);
  pilz(b, -1.9, 0.9, 0.8, F.lila);
  pilz(b, -1.5, 1.6, 0.45, F.rosa);
  const top = BODEN + 1.57 + 1.5 * 0.65;
  b.teil(zylinder(0.07, 0.09, 0.6, 7), F.creme, 0.6, top - 0.2, mz - 0.5, { rz: -0.2 });
  return { rauch: V(0.66, top + 0.15, mz - 0.5), hoehe: top + 0.4 };
}

function hausLava(b: Bausatz, name: string, rnd: () => number): HausErg {
  const bi = BIOM.lava;
  welt(b, bi, rnd, { weg: 0.7 });
  for (let i = 0; i < 6; i++) b.teil(quader(0.045, 0.008, 0.4 + rnd() * 0.5), bi.leucht, (rnd() - 0.5) * 3.7, BODEN + 0.013, (rnd() - 0.5) * 3.6, { ry: rnd() * 3, leuchten: bi.leucht, keinSchatten: true });
  const hz = -0.55;
  // Bunker mit gepanzertem Walmdach
  b.teil(kasten(2.7, 0.3, 2.0, 0.05), bi.gestein, 0, BODEN + 0.15, hz);
  b.teil(kasten(2.5, 1.15, 1.8, 0.08), F.creme, 0, BODEN + 0.58, hz);
  for (const s of [-1, 1]) b.teil(kasten(0.2, 1.2, 1.9, 0.04), F.stahl, s * 1.2, BODEN + 0.6, hz);
  b.teil(zylinder(0.95, 1.8, 0.75, 4), bi.kuppel, 0, BODEN + 1.53, hz, { ry: Math.PI / 4, flach: true, name: 'dach' });
  b.teil(kasten(1.3, 0.07, 0.95, 0.02), F.dunkel, 0, BODEN + 1.93, hz);
  for (const fx of [-0.85, 0.85]) fenster(b, fx, BODEN + 0.72, hz + 0.9, 0, { w: 0.42, h: 0.3, rahmen: F.stahl });
  for (const s of [-1, 1]) fenster(b, s * 1.31, BODEN + 0.72, hz, s * HALB, { rund: true, w: 0.3, rahmen: F.dunkel });
  schleuse(b, 0, hz + 0.86, 0, { farbe: F.rot, licht: bi.pflanze2, s: 0.9 });
  namensschild(b, name, 0, BODEN + 1.62, hz + 1.12, '#ffb02e');
  // Schlot mit Glutring, Feuerschale, Lavabecken, Basalt
  b.teil(zylinder(0.12, 0.15, 0.9, 8), F.stahl, -0.8, BODEN + 2.2, hz - 0.2);
  b.teil(zylinder(0.135, 0.135, 0.05, 8), bi.pflanze, -0.8, BODEN + 2.3, hz - 0.2, { leuchten: bi.leucht });
  b.teil(zylinder(0.03, 0.06, 0.7, 6), F.dunkel, 0.75, BODEN + 0.35, hz + 1.4);
  b.teil(zylinder(0.13, 0.05, 0.1, 8), F.stahl, 0.75, BODEN + 0.74, hz + 1.4);
  flamme(b, 0.75, BODEN + 0.77, hz + 1.4);
  b.teil(torus(0.32, 0.09), bi.gestein, -1.65, BODEN + 0.04, 1.3, { rx: HALB, flach: true });
  pulsierend(b, -1.65, BODEN + 0.05, 1.3, (u) => u.teil(zylinder(0.3, 0.3, 0.04, 12), bi.pflanze, 0, 0, 0, { leuchten: bi.leucht, keinSchatten: true }), { von: 0.86, bis: 1.0, tempo: 1.6 });
  b.licht(-1.65, BODEN + 0.2, 1.3, 2);
  for (const [bx, bz] of [[1.9, -1.85], [-1.95, -1.8]] as const)
    for (let i = 0; i < 4; i++) {
      const h = 0.4 + ((i * 3) % 5) * 0.22;
      b.teil(zylinder(0.14, 0.14, h, 6), i % 2 ? bi.gestein : bi.boden2, bx + Math.sin(i * 1.5) * 0.19, BODEN + h / 2, bz + Math.cos(i * 1.5) * 0.19);
    }
  tank(b, 1.85, BODEN, 0.9, 0.17, 0.45, F.grau, F.rot);
  return { rauch: V(-0.8, BODEN + 2.75, hz - 0.2), hoehe: BODEN + 2.9 };
}

function hausWasser(b: Bausatz, name: string, rnd: () => number): HausErg {
  const bi = BIOM.wasser;
  grundplatte(b, { rand: F.steg, flaeche: bi.gestein, kante: F.stegDunkel });
  // Lagune, darüber das Stelzenhabitat mit Rampe
  b.teil(zylinder(2.05, 2.05, 0.02, 20), bi.boden, 0, BODEN + 0.012, -0.1, { glanz: true, leuchten: '#0f4f6a', keinSchatten: true });
  for (let i = 0; i < 7; i++) b.teil(scheibe(0.12 + rnd() * 0.2, 9), bi.boden2, (rnd() - 0.5) * 3.2, BODEN + 0.026, (rnd() - 0.5) * 3.0, { keinSchatten: true, sx: 1.7 });
  const mz = -0.45;
  const py = BODEN + 0.6;
  for (let i = 0; i < 4; i++) b.teil(zylinder(0.06, 0.08, 0.62, 6), F.stahl, Math.sin(i * HALB + 0.78) * 1.0, BODEN + 0.3, mz + Math.cos(i * HALB + 0.78) * 1.0);
  b.teil(zylinder(1.3, 1.22, 0.1, 16), F.grau, 0, py - 0.05, mz);
  b.teil(torus(1.3, 0.02), F.tuerkis, 0, py - 0.05, mz, { rx: HALB, leuchten: F.tuerkis });
  const top = habitat(b, { z: mz, r: 0.95, h: 0.85, kuppel: bi.kuppel, y0: py, band: F.tuerkis, fensterN: 0 });
  for (const a of [-1.5, -0.8, 0.8, 1.5]) fenster(b, Math.sin(a) * 0.955, py + 0.5, mz + Math.cos(a) * 0.955, a, { rund: true, w: 0.26, rahmen: F.stahl });
  schleuse(b, 0, mz + 0.86, 0, { farbe: F.blau, y0: py, s: 0.74 });
  b.teil(kasten(0.62, 0.05, 1.3, 0.02), F.grau, 0, BODEN + 0.3, 1.45, { rx: 0.47 });
  for (const s of [-1, 1]) b.teil(quader(0.025, 0.025, 1.3), F.tuerkis, s * 0.3, BODEN + 0.34, 1.45, { rx: 0.47, leuchten: F.tuerkis });
  namensschild(b, name, 0, py + 1.42, mz + 0.9, '#7ff5ff');
  antenne(b, 0, top - 0.02, mz, 0.7);
  wippend(
    b,
    -1.55,
    BODEN + 0.04,
    1.2,
    (u) => {
      u.teil(kegel(0.12, 0.28, 8), F.rot, 0, 0.12, 0);
      u.teil(zylinder(0.1, 0.12, 0.06, 8), F.huelle, 0, 0.02, 0);
    },
    { hub: 0.03, schaukel: 0.12, tempo: 1.4 },
  );
  for (const [px, pz] of [[1.7, 1.0], [-1.8, -1.2], [1.6, -1.6]] as const) for (let i = 0; i < 3; i++) b.teil(kegel(0.03, 0.4 + i * 0.12, 4), bi.pflanze, px + i * 0.06, BODEN + 0.2 + i * 0.05, pz + (i % 2) * 0.07, { flach: true });
  return { rauch: luefter(b, -0.5, py + 1.3, mz - 0.45, 0.3), hoehe: top + 0.9 };
}

const HAEUSER = [hausKristall, hausDschungel, hausEis, hausWueste, hausPilz, hausLava, hausWasser];
const haus: Bauer = (b, g, rnd) => {
  const bauen = HAEUSER[Math.floor(rnd() * HAEUSER.length)] ?? hausKristall;
  const e = bauen(b, g.name.toUpperCase().slice(0, 14), rnd);
  return { rauch: [e.rauch], hoehe: e.hoehe };
};

/** Baustelle: Kuppel im Rohbau – Rippen ohne Hülle, Kranroboter hebt eine Platte, Warnbaken blinken */
const baustelle: Bauer = (b, _g, rnd) => {
  welt(b, MOND, rnd, { weg: false });
  const mz = -0.45;
  b.teil(zylinder(1.38, 1.46, 0.16, 18), F.stahl, 0, BODEN + 0.08, mz);
  b.teil(zylinder(1.26, 1.3, 0.5, 18), F.grau, 0, BODEN + 0.33, mz);
  for (let i = 0; i < 4; i++) b.teil(torus(1.26, 0.035), F.stahl, 0, BODEN + 0.58, mz, { ry: (i * Math.PI) / 4 });
  b.teil(torus(0.9, 0.03), F.stahl, 0, BODEN + 0.58 + 0.88, mz, { rx: HALB });
  // erste Hüllplatten sind montiert
  for (const [a, e] of [[2.4, 0.35], [2.9, 0.35], [3.4, 0.35], [2.65, 0.8], [3.15, 0.8], [-1.9, 0.35]] as const)
    b.teil(kasten(0.6, 0.5, 0.05, 0.02), F.huelle, Math.sin(a) * Math.cos(e) * 1.25, BODEN + 0.58 + Math.sin(e) * 1.25, mz + Math.cos(a) * Math.cos(e) * 1.25, { ry: a, rx: -e });
  // Kranroboter
  b.teil(kasten(0.6, 0.3, 0.6, 0.05), F.dunkel, 1.65, BODEN + 0.15, -1.55);
  b.teil(zylinder(0.08, 0.11, 2.3, 8), F.orange, 1.65, BODEN + 1.4, -1.55);
  b.lebendig(
    1.65,
    BODEN + 2.55,
    -1.55,
    (u) => {
      u.teil(kasten(1.9, 0.1, 0.12, 0.03), F.orange, -0.6, 0, 0);
      u.teil(kasten(0.3, 0.24, 0.26, 0.04), F.dunkel, 0.42, 0, 0);
      u.teil(quader(0.012, 0.6, 0.012), F.dunkel, -1.35, -0.3, 0);
      u.teil(kasten(0.6, 0.05, 0.5, 0.02), F.huelle, -1.35, -0.62, 0);
    },
    (obj, t) => void (obj.rotation.y = -0.5 + Math.sin(t * 0.35) * 0.5),
    -0.5,
  );
  // Gerüst und Arbeitsbühne
  for (const gx of [-1.9, -1.2]) for (const gz of [0.6, 1.3]) b.teil(quader(0.05, 1.5, 0.05), F.stahl, gx, BODEN + 0.75, gz);
  b.teil(kasten(0.85, 0.05, 0.85, 0.01), F.grau, -1.55, BODEN + 0.8, 0.95);
  b.teil(quader(0.8, 0.03, 0.03), F.orange, -1.55, BODEN + 1.15, 1.3);
  // Schweißfunken
  blink(b, -0.9, BODEN + 1.25, mz + 0.95, '#bff4ff', 1.5, 14);
  b.licht(-0.9, BODEN + 1.25, mz + 0.95, 1.4);
  // Material und Warnbaken
  fracht(b, 1.4, BODEN, 1.3, 1.1, F.orange, 0.2);
  fracht(b, 1.75, BODEN, 0.9, 0.9, F.grau, 0.9);
  fracht(b, 1.45, BODEN + 0.28, 1.28, 0.8, F.gold, 0.6);
  tank(b, -1.95, BODEN, -1.7, 0.2, 0.5);
  b.teil(torus(0.2, 0.07), F.dunkel, 0.6, BODEN + 0.27, 1.5);
  for (const fx of [-0.9, -0.3, 0.9]) {
    b.teil(kegel(0.1, 0.34, 8), F.orange, fx, BODEN + 0.17, 1.72);
    b.teil(zylinder(0.07, 0.085, 0.06, 8), F.huelle, fx, BODEN + 0.17, 1.72);
  }
  pulsierend(b, 0, BODEN + 0.38, 1.72, (u) => { for (const fx of [-0.9, -0.3, 0.9]) u.teil(kugel(0.04, 6, 5), F.gold, fx, 0, 0, { leuchten: F.orange, keinSchatten: true }); }, { von: 0.4, bis: 1.3, tempo: 4 });
  for (const s of [-1, 1]) b.teil(zylinder(0.025, 0.03, 0.9, 6), F.stahl, 0.3 + s * 0.4, BODEN + 0.45, 1.05);
  anzeige(b, 'IM BAU', 0.3, BODEN + 0.78, 1.05, 0, 0.9, 0.26, '#ffb347');
  return { rauch: [], hoehe: 3.0 };
};

const gebaeude: Record<GebaeudeArt, Bauer> = { rathaus, uni, bibliothek, post, marktplatz, corpshaus, bank, boerse, einkaufsladen, kirchturm, codehaus, atelier, hafen, schachhaus, haus, baustelle };

// ---- Deko -----------------------------------------------------------------------------------------------

/** fester Zufall aus der Lage (für Deko, die auf allen Geräten gleich aussehen soll) */
const ortsZufall = (x: number, z: number) => {
  let s = Math.abs(Math.round(x * 8) * 73856093 + Math.round(z * 8) * 19349663) % 2147483646 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

const deko: Record<DekoArt, DekoBauer> = {
  // Wohnkapsel (2 × 2 Felder): Kuppel, Pilz, Röhre oder Turm – je nach Lage aus einer anderen Welt
  haeuschen: (b, x, z, ry) => {
    const rnd = ortsZufall(x, z);
    const welten = [BIOM.kristall, BIOM.dschungel, BIOM.eis, BIOM.wueste, BIOM.pilz, BIOM.lava];
    const bi = welten[Math.floor(rnd() * welten.length)]!;
    const form = Math.floor(rnd() * 4);
    b.mit(x, 0, z, ry, () => {
      b.teil(zylinder(1.12, 1.16, 0.06, 14), bi.boden, 0, 0.03, 0);
      if (form === 0) {
        habitat(b, { z: -0.15, r: 0.72, h: 0.72, kuppel: bi.kuppel, y0: 0.04, fensterN: 2, von: -1.1, bis: 1.1, rippen: 1, seg: 12 });
        schleuse(b, 0, 0.5, 0, { farbe: bi.pflanze2, y0: 0.04, s: 0.6 });
      } else if (form === 1) {
        b.teil(zylinder(0.5, 0.62, 0.85, 12), F.creme, 0, 0.46, -0.15);
        b.teil(halbkugel(1.0, 14), bi.kuppel, 0, 0.9, -0.15, { sy: 0.6, name: 'dach' });
        b.teil(zylinder(0.96, 0.5, 0.16, 12), dunkler(F.creme, 0.09), 0, 0.84, -0.15);
        schleuse(b, 0, 0.36, 0, { farbe: bi.pflanze2, y0: 0.04, s: 0.56 });
        for (const a of [-1.2, 1.2]) fenster(b, Math.sin(a) * 0.56, 0.55, -0.15 + Math.cos(a) * 0.56, a, { rund: true, w: 0.2, rahmen: F.stahl });
      } else if (form === 2) {
        b.teil(kasten(1.7, 0.3, 1.1, 0.05), F.grau, 0, 0.18, -0.15);
        b.teil(zylinder(0.58, 0.58, 1.7, 14), bi.kuppel, 0, 0.32, -0.15, { rz: HALB, name: 'dach' });
        for (const s of [-1, 1]) {
          b.teil(zylinder(0.54, 0.54, 0.08, 14), F.huelle, s * 0.85, 0.32, -0.15, { rz: HALB });
          fenster(b, s * 0.9, 0.55, -0.15, s * HALB, { rund: true, w: 0.3, rahmen: F.stahl });
        }
        schleuse(b, 0, 0.34, 0, { farbe: bi.pflanze2, y0: 0.04, s: 0.6 });
      } else {
        b.teil(zylinder(0.6, 0.66, 0.9, 12), F.huelle, 0, 0.48, -0.15);
        b.teil(zylinder(0.63, 0.63, 0.06, 12), F.orange, 0, 0.9, -0.15);
        b.teil(zylinder(0.46, 0.5, 0.6, 12), F.creme, 0, 1.22, -0.15);
        b.teil(zylinder(0.8, 0.55, 0.12, 12), bi.kuppel, 0, 1.56, -0.15, { name: 'dach' });
        for (const a of [-1.0, 1.0]) fenster(b, Math.sin(a) * 0.48, 1.22, -0.15 + Math.cos(a) * 0.48, a, { rund: true, w: 0.2, rahmen: F.stahl });
        schleuse(b, 0, 0.4, 0, { farbe: bi.pflanze2, y0: 0.04, s: 0.6 });
      }
      b.teil(zylinder(0.012, 0.018, 0.5, 4), F.stahl, 0.55, form === 3 ? 1.85 : 1.25, -0.4);
      b.teil(kugel(0.035, 6, 5), F.rot, 0.55, form === 3 ? 2.12 : 1.52, -0.4, { leuchten: F.rot });
      if (bi === BIOM.pilz) pilz(b, -0.85, 0.6, 0.6, bi.pflanze2, { y0: 0.05 });
      else if (bi === BIOM.dschungel) farn(b, -0.85, 0.6, 0.8, bi.pflanze, 0.05);
      else if (bi === BIOM.wueste) b.teil(kugel(0.14, 8, 6), bi.pflanze, -0.85, 0.16, 0.6);
      else kristalle(b, -0.85, 0.6, 0.6, rnd, [bi.pflanze, bi.pflanze2], { y0: 0.05, n: 3, matt: bi === BIOM.eis });
      b.teil(kasten(0.2, 0.16, 0.2, 0.02), F.orange, 0.85, 0.11, 0.65, { ry: 0.4 });
    });
  },
  // Tentakelbaum
  baum: (b, x, z, _ry, rnd) => {
    const lila = rnd() < 0.4;
    tentakelbaum(b, x, z, 1.25 + rnd() * 0.4, rnd, { y0: 0, ...(lila ? { stamm: '#4a4082', arm: '#b991f5', frucht: '#7fe3f0' } : {}) });
  },
  // Kristallnadeln
  tanne: (b, x, z, _ry, rnd) => kristalle(b, x, z, 1.5 + rnd() * 0.5, rnd, rnd() < 0.5 ? ['#b991f5', '#7fe3f0', '#c9a6ff'] : ['#7fe3f0', '#3fd6c8', '#bff4ff'], { y0: 0, n: 5 }),
  // Blasenstrauch mit Leuchtbeeren
  busch: (b, x, z, _ry, rnd) => {
    for (let i = 0; i < 4; i++) {
      const px = x + (rnd() - 0.5) * 0.42;
      const pz = z + (rnd() - 0.5) * 0.42;
      const r = 0.16 + rnd() * 0.1;
      b.teil(kugel(r, 8, 6), i % 2 ? '#3fae7a' : '#35a0a0', px, r * 0.8, pz);
      b.teil(kugel(0.035, 5, 4), F.rosa, px + r * 0.5, r * 1.5, pz + r * 0.3, { leuchten: F.rosa });
    }
  },
  // Beet mit Leuchtblumen in einer Metallwanne
  blumen: (b, x, z, ry, rnd) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(1.0, 0.12, 1.0, 0.04), F.grau, 0, 0.06, 0);
      b.teil(kasten(0.88, 0.04, 0.88, 0.01), '#4b4082', 0, 0.125, 0);
      const bunt = [F.tuerkis, F.rosa, '#c9a6ff', F.gold];
      for (let i = 0; i < 9; i++) {
        const px = -0.28 + (i % 3) * 0.28 + (rnd() - 0.5) * 0.08;
        const pz = -0.28 + Math.floor(i / 3) * 0.28 + (rnd() - 0.5) * 0.08;
        const h = 0.16 + rnd() * 0.14;
        const f = bunt[Math.floor(rnd() * bunt.length)]!;
        b.teil(zylinder(0.012, 0.016, h, 4), '#3fae7a', px, 0.14 + h / 2, pz);
        b.teil(kugel(0.05, 6, 5), f, px, 0.16 + h, pz, { leuchten: f });
      }
    }),
  // Leuchtkugel im Ring auf einem Mast
  laterne: (b, x, z) => {
    b.teil(zylinder(0.09, 0.12, 0.1, 8), F.dunkel, x, 0.05, z);
    b.teil(zylinder(0.03, 0.045, 1.15, 6), F.stahl, x, 0.62, z);
    b.teil(torus(0.13, 0.02), F.grau, x, 1.32, z);
    b.teil(kugel(0.095, 10, 8), '#d8fff8', x, 1.32, z, { leuchten: F.tuerkis });
    b.licht(x, 1.3, z, 2.2);
  },
  // Schwebebank
  bank: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(0.95, 0.07, 0.32, 0.03), F.huelle, 0, 0.3, 0);
      b.teil(kasten(0.95, 0.26, 0.05, 0.02), F.huelle, 0, 0.46, -0.15, { rx: -0.15 });
      b.teil(quader(0.96, 0.03, 0.33), F.orange, 0, 0.27, 0);
      for (const s of [-1, 1]) {
        b.teil(zylinder(0.09, 0.06, 0.06, 8), F.dunkel, s * 0.32, 0.22, 0);
        b.teil(zylinder(0.07, 0.07, 0.014, 8), F.tuerkis, s * 0.32, 0.185, 0, { leuchten: F.tuerkis });
        b.teil(zylinder(0.1, 0.1, 0.008, 8), F.tuerkis, s * 0.32, 0.012, 0, { leuchten: F.tuerkis, transparent: 0.45, keinSchatten: true });
      }
    }),
  // Plasma-Brunnen mit schwebendem Mond
  brunnen: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(zylinder(0.42, 0.48, 0.3, 12), F.grau, 0, 0.15, 0);
      b.teil(zylinder(0.46, 0.46, 0.05, 12), F.huelle, 0, 0.3, 0);
      b.teil(zylinder(0.36, 0.36, 0.02, 12), BIOM.wasser.leucht, 0, 0.325, 0, { leuchten: BIOM.wasser.boden, glanz: true });
      b.teil(zylinder(0.05, 0.09, 0.3, 6), F.stahl, 0, 0.45, 0);
      wippend(
        b,
        0,
        0.92,
        0,
        (u) => {
          u.teil(ikosaeder(0.17, 1), BIOM.kristall.kuppel, 0, 0, 0, { flach: true });
          u.teil(torus(0.28, 0.02), F.gold, 0, 0, 0, { rx: HALB - 0.4 });
        },
        { hub: 0.05, dreh: 0.6 },
      );
      b.licht(0, 0.5, 0, 1.8);
    }),
  // Meteorit mit Leuchtadern
  felsen: (b, x, z, _ry, rnd) => {
    brocken(b, x, z, 1.1 + rnd() * 0.4, rnd, '#5a5078', '#6f6592', 0);
    for (let i = 0; i < 3; i++) b.teil(kegel(0.035, 0.14, 4), F.tuerkis, x + (rnd() - 0.5) * 0.4, 0.2 + rnd() * 0.1, z + (rnd() - 0.5) * 0.4, { flach: true, leuchten: F.tuerkis, rz: rnd() - 0.5 });
  },
  // Korallenhecke
  hecke: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(FELD * 0.98, 0.42, 0.38, 0.16), '#35a0a0', 0, 0.21, 0);
      for (let i = 0; i < 5; i++) {
        b.teil(kugel(0.13, 8, 6), i % 2 ? '#3fae7a' : '#3fb8a8', -0.48 + i * 0.24, 0.46, (i % 2 ? 1 : -1) * 0.05);
        b.teil(kugel(0.03, 5, 4), F.rosa, -0.48 + i * 0.24, 0.6, (i % 2 ? 1 : -1) * 0.07, { leuchten: F.rosa });
      }
    }),
  // Lagercontainer mit Solarpaneel
  schuppen: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(1.0, 0.66, 0.82, 0.07), F.huelle, 0, 0.36, 0);
      for (const s of [-1, 1]) b.teil(quader(0.07, 0.68, 0.84), F.orange, s * 0.4, 0.36, 0);
      b.teil(kasten(0.36, 0.48, 0.03, 0.02), F.grau, 0, 0.3, 0.415);
      b.teil(quader(0.012, 0.48, 0.012), F.dunkel, 0, 0.3, 0.435);
      b.teil(quader(0.14, 0.04, 0.012), F.tuerkis, 0, 0.6, 0.42, { leuchten: F.tuerkis });
      b.teil(kasten(0.8, 0.03, 0.56, 0.01), F.solar, 0, 0.76, 0, { rx: -0.2, glanz: true });
      for (const sx of [-0.4, 0.4]) for (const sz of [-0.32, 0.32]) b.teil(zylinder(0.04, 0.05, 0.06, 6), F.dunkel, sx, 0.03, sz);
    }),
  // Energiezaun: Pfosten mit Leuchtstrahlen
  zaun: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      for (const s of [-1, 1]) {
        b.teil(zylinder(0.035, 0.05, 0.6, 6), F.stahl, s * (FELD / 2 - 0.04), 0.3, 0);
        b.teil(kugel(0.05, 6, 5), F.tuerkis, s * (FELD / 2 - 0.04), 0.63, 0, { leuchten: F.tuerkis });
      }
      for (const yy of [0.22, 0.42]) b.teil(quader(FELD - 0.1, 0.03, 0.03), F.tuerkis, 0, yy, 0, { leuchten: F.tuerkis, transparent: 0.6, keinSchatten: true });
    }),
  // Schutzwall aus Stahlplatten mit Warnstreifen
  mauer: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(FELD, 0.7, 0.3, 0.04), F.grau, 0, 0.35, 0);
      b.teil(kasten(FELD + 0.02, 0.14, 0.36, 0.03), F.stahl, 0, 0.07, 0);
      for (let i = 0; i < 5; i++) b.teil(quader(0.2, 0.08, 0.31), i % 2 ? F.dunkel : F.orange, -0.5 + i * 0.25, 0.7, 0);
      for (const s of [-1, 0, 1]) b.teil(quader(0.02, 0.5, 0.31), F.stahl, s * 0.4, 0.4, 0, { keinSchatten: true });
    }),
  // Postkapsel-Säule
  briefkasten: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(zylinder(0.09, 0.12, 0.08, 8), F.dunkel, 0, 0.04, 0);
      b.teil(zylinder(0.04, 0.05, 0.6, 6), F.stahl, 0, 0.38, 0);
      b.teil(zylinder(0.15, 0.15, 0.34, 10), F.orange, 0, 0.85, 0);
      b.teil(kugel(0.15, 10, 6), F.huelle, 0, 1.02, 0, { sy: 0.6 });
      b.teil(quader(0.16, 0.025, 0.02), F.dunkel, 0, 0.92, 0.15);
      b.teil(kasten(0.12, 0.08, 0.02, 0.01), F.huelle, 0, 0.8, 0.15);
      b.teil(kugel(0.025, 5, 4), F.tuerkis, 0, 1.13, 0, { leuchten: F.tuerkis });
    }),
  // Kübel mit fremder Pflanze
  kuebel: (b, x, z) => {
    b.teil(zylinder(0.19, 0.14, 0.26, 8), F.huelle, x, 0.13, z);
    b.teil(zylinder(0.195, 0.195, 0.04, 8), F.orange, x, 0.24, z);
    farn(b, x, z, 0.8, '#3fae7a', 0.2);
    b.teil(kugel(0.06, 6, 5), F.rosa, x, 0.5, z, { leuchten: F.rosa });
  },
  // Stapel Energiezellen
  holzstapel: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      for (let r = 0; r < 3; r++)
        for (let i = 0; i < 4 - r; i++) {
          const px = -0.27 + i * 0.18 + r * 0.09;
          b.teil(zylinder(0.085, 0.085, 0.78, 8), r % 2 ? F.grau : F.huelle, px, 0.09 + r * 0.155, 0, { rx: HALB });
          b.teil(zylinder(0.06, 0.06, 0.8, 8), F.tuerkis, px, 0.09 + r * 0.155, 0, { rx: HALB, leuchten: F.tuerkis });
        }
      b.teil(quader(0.8, 0.03, 0.05), F.orange, 0, 0.02, 0.2);
      b.teil(quader(0.8, 0.03, 0.05), F.orange, 0, 0.02, -0.2);
    }),
  // Holo-Wegweiser
  wegweiser: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(zylinder(0.08, 0.11, 0.08, 8), F.dunkel, 0, 0.04, 0);
      b.teil(zylinder(0.03, 0.04, 1.3, 6), F.stahl, 0, 0.68, 0);
      anzeige(b, 'RAT →', 0.22, 1.14, 0, 0, 0.6, 0.18);
      anzeige(b, '← MARKT', -0.22, 0.88, 0, 0, 0.6, 0.18, '#ffd27a');
      b.teil(kugel(0.04, 6, 5), F.tuerkis, 0, 1.36, 0, { leuchten: F.tuerkis });
    }),
  // Drohnennest: eine kleine Drohne kreist darüber
  bienenstock: (b, x, z) => {
    for (let i = 0; i < 3; i++) b.teil(zylinder(0.02, 0.025, 0.4, 5), F.stahl, x + Math.sin(i * 2.09) * 0.17, 0.2, z + Math.cos(i * 2.09) * 0.17);
    b.teil(zylinder(0.24, 0.24, 0.3, 6), F.gold, x, 0.52, z);
    b.teil(zylinder(0.26, 0.26, 0.04, 6), F.dunkel, x, 0.52, z);
    b.teil(kegel(0.26, 0.16, 6), F.huelle, x, 0.75, z);
    b.teil(zylinder(0.05, 0.05, 0.02, 8), F.dunkel, x, 0.47, z + 0.21, { rx: HALB });
    kreisend(
      b,
      x,
      1.0,
      z,
      0.34,
      (u) => {
        u.teil(kasten(0.09, 0.04, 0.06, 0.015), F.gold, 0, 0, 0);
        for (const s of [-1, 1]) u.teil(zylinder(0.04, 0.04, 0.008, 6), F.dunkel, 0, 0.03, s * 0.06);
      },
      { tempo: 1.6, hub: 0.06 },
    );
  },
  // Kratersee
  teich: (b, x, z, _ry, rnd) => {
    b.teil(torus(0.52, 0.1), '#5a5078', x, 0.03, z, { rx: HALB, sz: 0.7, flach: true });
    b.teil(zylinder(0.5, 0.5, 0.03, 14), '#35cfc4', x, 0.04, z, { glanz: true, leuchten: '#1f7f8a' });
    kristalle(b, x - 0.42, z + 0.28, 0.45, rnd, ['#7fe3f0', '#bff4ff'], { y0: 0.05, n: 3 });
    b.teil(scheibe(0.09, 8), '#bff4ff', x + 0.15, 0.06, z - 0.1, { keinSchatten: true });
  },
  // Leuchtpilze
  pilze: (b, x, z, _ry, rnd) => {
    const huete = [F.tuerkis, F.rosa, '#c9a6ff'];
    for (let i = 0; i < 4; i++) pilz(b, x + (rnd() - 0.5) * 0.6, z + (rnd() - 0.5) * 0.6, 0.3 + rnd() * 0.4, huete[i % 3]!, { y0: 0, ohnePunkte: true });
  },
  // Erntekugeln: geerntete Riesenfrüchte im Netz
  heuballen: (b, x, z, _ry, rnd) => {
    for (const [dx, dz, r, yy] of [[-0.18, 0, 0.26, 0.24], [0.26, 0.12, 0.22, 0.2], [0.02, -0.02, 0.2, 0.62]] as const) {
      b.teil(kugel(r, 10, 8), yy > 0.5 ? F.rosa : '#3fb8a8', x + dx, yy, z + dz);
      b.teil(torus(r * 1.01, 0.012), F.creme, x + dx, yy, z + dz, { rx: HALB });
      b.teil(torus(r * 1.01, 0.012), F.creme, x + dx, yy, z + dz, { ry: rnd() * 3 });
    }
    b.teil(zylinder(0.015, 0.02, 0.1, 4), '#3fae7a', x + 0.02, 0.85, z - 0.02);
  },
};

// ---- Figuren --------------------------------------------------------------------------------------------

/** Glaskugel-Helm mit Kragenring (um den Kopf, hängt am Kopf-Gelenk) */
const glashelm = (kopf: THREE.Object3D, koerper: THREE.Object3D, teil: Parameters<NonNullable<Kostuem['extras']>>[1], ring: string) => {
  teil(kopf, kugel(0.215, 14, 10), '#cfefff', 0, 0.01, 0, { transparent: 0.22, glanz: true });
  teil(koerper, zylinder(0.155, 0.175, 0.065, 12), ring, 0, 0.745, 0, { metall: true });
};

/** Bürgermeister = Gouverneur der Kolonie: weiße Uniform, lila Umhang, Goldreif, Stab mit Planeten-Hologramm */
const gouverneur = (): Kostuem => ({
  hemd: F.huelle,
  hose: '#3d3470',
  schuhe: F.dunkel,
  ohneGegenstand: true,
  extras: ({ koerper, arme, beine, kopf }, teil) => {
    glashelm(kopf, koerper, teil, F.gold);
    // silbernes Haar, Bart, goldener Stirnreif mit Stein
    teil(kopf, halbkugel(0.178, 12), '#dcd8e6', 0, 0.05, -0.02, { rx: -0.4 });
    teil(kopf, kasten(0.2, 0.1, 0.07, 0.03), '#dcd8e6', 0, -0.11, 0.115);
    for (const s of [-1, 1]) teil(kopf, kasten(0.05, 0.035, 0.02, 0.01), '#dcd8e6', s * 0.045, -0.035, 0.168, { rz: s * 0.25 });
    teil(kopf, torus(0.168, 0.016), F.gold, 0, 0.085, 0, { rx: HALB - 0.12, metall: true });
    teil(kopf, kugel(0.026, 6, 5), F.tuerkis, 0, 0.1, 0.165, { leuchten: F.tuerkis });
    // Schulterstücke, Schärpe, Orden, Knöpfe, Gürtel mit Schnalle
    for (const s of [-1, 1]) {
      teil(koerper, kasten(0.14, 0.05, 0.2, 0.02), F.gold, s * 0.2, 0.725, 0, { metall: true });
      for (let i = 0; i < 3; i++) teil(koerper, quader(0.012, 0.05, 0.012), F.gold, s * (0.24 + 0.0 * i), 0.69, -0.07 + i * 0.07, { metall: true });
    }
    teil(koerper, quader(0.075, 0.44, 0.012), F.lila, 0, 0.56, 0.113, { rz: 0.62 });
    teil(koerper, kugel(0.03, 6, 5), F.gold, -0.09, 0.63, 0.12, { metall: true });
    teil(koerper, quader(0.03, 0.045, 0.01), F.rot, -0.09, 0.59, 0.118);
    for (let i = 0; i < 3; i++) teil(koerper, kugel(0.014, 5, 4), F.gold, 0.08, 0.48 + i * 0.07, 0.116, { metall: true });
    teil(koerper, quader(0.33, 0.05, 0.23), F.gold, 0, 0.4, 0, { metall: true });
    teil(koerper, kasten(0.07, 0.07, 0.02, 0.01), F.tuerkis, 0, 0.4, 0.118, { leuchten: F.tuerkis });
    // Umhang mit Goldsaum und hohem Kragen
    teil(koerper, kasten(0.42, 0.62, 0.05, 0.02), F.lila, 0, 0.42, -0.145, { rx: 0.09 });
    teil(koerper, quader(0.42, 0.04, 0.054), F.gold, 0, 0.13, -0.172, { rx: 0.09 });
    teil(koerper, kasten(0.34, 0.12, 0.05, 0.02), F.lila, 0, 0.78, -0.13, { rx: -0.25 });
    for (const bein of beine) teil(bein, quader(0.02, 0.28, 0.125), F.gold, 0.05, -0.16, 0);
    // Stab mit Planeten-Hologramm
    teil(arme[1]!, zylinder(0.014, 0.016, 0.66, 6), F.grau, 0.02, -0.18, 0.08, { metall: true });
    teil(arme[1]!, kugel(0.055, 8, 6), F.tuerkis, 0.02, 0.2, 0.08, { leuchten: F.tuerkis });
    teil(arme[1]!, torus(0.09, 0.01), F.gold, 0.02, 0.2, 0.08, { rx: HALB - 0.4, leuchten: F.gold });
  },
});

const ABZEICHEN: Record<string, string> = {
  Rathaus: BIOM.kristall.leucht,
  Uni: BIOM.dschungel.leucht,
  Bibliothek: BIOM.eis.leucht,
  Post: BIOM.wueste.leucht,
  Bank: F.gold,
  Boerse: BIOM.gas.pflanze,
  Corpshaus: BIOM.lava.pflanze,
  Einkaufsladen: BIOM.pilz.leucht,
  Codehaus: BIOM.maschine.leucht,
  Atelier: F.rosa,
  Hafen: BIOM.wasser.leucht,
};

/** Agenten = Raumfahrer: weißer Anzug, Farbe der Streifen nach Motor (API blau, Abo orange), Helfer tragen ein Jetpack */
const raumfahrer = (o: { motor: string; helfer: boolean; gebaeude: string }): Kostuem => {
  const anzug = o.motor === 'api' ? F.blau : F.orange;
  const abz = ABZEICHEN[o.gebaeude] ?? F.tuerkis;
  return {
    hemd: F.huelle,
    hose: F.huelle,
    schuhe: anzug,
    haut: '#f5c9a0',
    extras: ({ koerper, arme, beine, kopf }, teil) => {
      // Helm: weiße Schale hinten, Glasvisier, Ohrkapseln, Antenne mit Licht
      teil(kopf, halbkugel(0.222, 12), F.huelle, 0, 0.0, -0.01, { rx: -1.2 });
      teil(kopf, kugel(0.212, 14, 10), '#bfeaff', 0, 0.005, 0.005, { transparent: 0.24, glanz: true });
      for (const s of [-1, 1]) teil(kopf, zylinder(0.045, 0.045, 0.05, 8), anzug, s * 0.21, 0, 0, { rz: HALB });
      teil(kopf, quader(0.05, 0.02, 0.2), anzug, 0, 0.215, -0.03, { rx: -0.2 });
      teil(kopf, zylinder(0.006, 0.006, 0.16, 4), F.grau, 0.13, 0.25, -0.06);
      teil(kopf, kugel(0.022, 5, 4), anzug, 0.13, 0.34, -0.06, { leuchten: anzug });
      teil(koerper, zylinder(0.16, 0.18, 0.07, 12), anzug, 0, 0.745, 0);
      // Brust: Farbband, Bedienfeld mit Lämpchen, Abzeichen der Welt
      teil(koerper, quader(0.325, 0.07, 0.225), anzug, 0, 0.635, 0);
      teil(koerper, kasten(0.15, 0.1, 0.02, 0.01), F.dunkel, 0.05, 0.52, 0.114);
      teil(koerper, quader(0.03, 0.03, 0.01), F.tuerkis, 0.02, 0.535, 0.127, { leuchten: F.tuerkis });
      teil(koerper, quader(0.03, 0.03, 0.01), F.rot, 0.065, 0.535, 0.127, { leuchten: F.rot });
      teil(koerper, quader(0.09, 0.015, 0.01), F.grau, 0.05, 0.495, 0.127);
      teil(koerper, zylinder(0.036, 0.036, 0.014, 8), abz, -0.09, 0.54, 0.114, { rx: HALB, leuchten: abz });
      teil(koerper, quader(0.33, 0.045, 0.23), F.dunkel, 0, 0.4, 0);
      teil(koerper, kasten(0.06, 0.06, 0.02, 0.01), F.grau, 0, 0.4, 0.118, { metall: true });
      // Knie- und Armringe, Handschuhe
      for (const bein of beine) teil(bein, quader(0.118, 0.04, 0.128), anzug, 0, -0.14, 0);
      for (const arm of arme) {
        teil(arm, quader(0.097, 0.04, 0.107), anzug, 0, -0.2, 0);
        teil(arm, kugel(0.056, 8, 6), anzug, 0, -0.31, 0);
        teil(arm, kugel(0.06, 8, 6), F.huelle, 0, 0.0, 0);
      }
      // Tornister – Helfer des Gouverneurs fliegen mit dem goldenen Jetpack
      teil(koerper, kasten(0.25, 0.3, 0.1, 0.03), F.grau, 0, 0.56, -0.16);
      if (o.helfer) {
        for (const s of [-1, 1]) {
          teil(koerper, zylinder(0.06, 0.07, 0.36, 8), F.gold, s * 0.12, 0.56, -0.23, { metall: true });
          teil(koerper, kugel(0.06, 8, 5), F.gold, s * 0.12, 0.74, -0.23, { metall: true });
          teil(koerper, zylinder(0.07, 0.045, 0.07, 8), F.dunkel, s * 0.12, 0.35, -0.23);
          teil(koerper, kegel(0.04, 0.16, 6), '#ffb02e', s * 0.12, 0.24, -0.23, { rz: Math.PI, leuchten: '#ff7a1a' });
          teil(koerper, kasten(0.13, 0.05, 0.2, 0.02), F.gold, s * 0.2, 0.725, 0, { metall: true });
        }
        teil(kopf, quader(0.07, 0.022, 0.21), F.gold, 0, 0.222, -0.03, { rx: -0.2, metall: true });
      } else {
        teil(koerper, zylinder(0.045, 0.045, 0.26, 8), F.huelle, 0, 0.56, -0.225);
        teil(koerper, kugel(0.02, 5, 4), F.tuerkis, 0.08, 0.66, -0.215, { leuchten: F.tuerkis });
      }
    },
  };
};

/** Bewohner: Siedler, Forscherin, drei freundliche Außerirdische, Roboter, Kind, Mechanikerin, Botaniker */
const bewohner = (i: number, rnd: () => number): Kostuem => {
  switch (i % 9) {
    case 0: // Siedler im Overall mit Schirmmütze
      return {
        hemd: ['#c97a4a', '#6f8fb8', '#8a9a5a'][Math.floor(rnd() * 3)]!,
        hose: F.stegDunkel,
        extras: ({ koerper, kopf }, teil) => {
          teil(kopf, halbkugel(0.18, 12), F.orange, 0, 0.04, 0);
          teil(kopf, kasten(0.2, 0.02, 0.14, 0.008), F.orange, 0, 0.06, 0.17);
          for (const s of [-1, 1]) teil(koerper, quader(0.04, 0.3, 0.012), F.stegDunkel, s * 0.09, 0.58, 0.114);
          teil(koerper, quader(0.33, 0.045, 0.23), F.dunkel, 0, 0.4, 0);
          teil(koerper, kasten(0.1, 0.1, 0.05, 0.01), F.dunkel, 0.14, 0.34, 0.1);
          teil(koerper, kasten(0.22, 0.26, 0.09, 0.03), F.grau, 0, 0.56, -0.155);
        },
      };
    case 1: // Forscherin: weißer Kittel, Dutt, Brille, leuchtendes Tablet
      return {
        hemd: F.huelle,
        hose: F.dunkel,
        ohneGegenstand: true,
        extras: ({ koerper, arme, kopf }, teil) => {
          teil(kopf, halbkugel(0.18, 12), '#6b3f6a', 0, 0.035, -0.02, { rx: -0.3 });
          teil(kopf, kugel(0.075, 8, 6), '#6b3f6a', 0, 0.18, -0.09);
          for (const s of [-1, 1]) teil(kopf, torus(0.04, 0.008), F.dunkel, s * 0.06, 0.03, 0.165);
          teil(kopf, quader(0.04, 0.008, 0.008), F.dunkel, 0, 0.03, 0.17);
          teil(koerper, kasten(0.34, 0.2, 0.235, 0.03), F.huelle, 0, 0.33, 0);
          teil(koerper, quader(0.012, 0.42, 0.012), F.grau, 0, 0.5, 0.114);
          teil(koerper, quader(0.07, 0.035, 0.01), F.blau, -0.09, 0.62, 0.114);
          for (let k = 0; k < 2; k++) teil(koerper, quader(0.014, 0.06, 0.012), [F.rot, F.blau][k]!, 0.07 + k * 0.03, 0.62, 0.114);
          teil(arme[1]!, kasten(0.18, 0.23, 0.02, 0.01), F.dunkel, 0.02, -0.32, 0.08);
          teil(arme[1]!, quader(0.15, 0.19, 0.008), F.tuerkis, 0.02, -0.32, 0.093, { leuchten: F.tuerkis });
        },
      };
    case 2: // grüner Außerirdischer mit Fühlern und großen Augen
      return {
        hemd: F.lila,
        hose: '#4b4082',
        schuhe: '#4b4082',
        haut: '#8ee06a',
        augen: '#8ee06a',
        groesse: 0.86,
        extras: ({ koerper, kopf }, teil) => {
          for (const s of [-1, 1]) {
            teil(kopf, kugel(0.052, 8, 6), '#15152a', s * 0.07, 0.035, 0.14, { glanz: true });
            teil(kopf, kugel(0.014, 5, 4), '#ffffff', s * 0.06, 0.055, 0.185);
            teil(kopf, zylinder(0.01, 0.014, 0.17, 5), '#8ee06a', s * 0.08, 0.22, 0, { rz: -s * 0.3 });
            teil(kopf, kugel(0.032, 6, 5), F.gold, s * 0.105, 0.31, 0, { leuchten: F.gold });
          }
          teil(koerper, quader(0.325, 0.05, 0.225), F.gold, 0, 0.44, 0);
          teil(koerper, zylinder(0.045, 0.045, 0.014, 8), F.tuerkis, 0, 0.6, 0.114, { rx: HALB, leuchten: F.tuerkis });
        },
      };
    case 3: // Roboter: Kastenkopf mit Leuchtaugen
      return {
        hemd: F.grau,
        hose: F.stahl,
        schuhe: F.dunkel,
        haut: F.stahl,
        kopf: false,
        ohneMund: true,
        extras: ({ koerper, arme, kopf }, teil) => {
          teil(kopf, kasten(0.3, 0.25, 0.26, 0.06), F.huelle, 0, 0.0, 0);
          teil(kopf, kasten(0.24, 0.1, 0.03, 0.02), F.dunkel, 0, 0.02, 0.125);
          for (const s of [-1, 1]) {
            teil(kopf, kugel(0.03, 6, 5), F.tuerkis, s * 0.06, 0.02, 0.14, { leuchten: F.tuerkis });
            teil(kopf, zylinder(0.03, 0.03, 0.04, 6), F.orange, s * 0.165, 0, 0, { rz: HALB });
          }
          teil(kopf, quader(0.1, 0.012, 0.01), F.dunkel, 0, -0.07, 0.132);
          teil(kopf, zylinder(0.008, 0.008, 0.14, 4), F.stahl, 0, 0.19, 0);
          teil(kopf, kugel(0.025, 5, 4), F.rot, 0, 0.27, 0, { leuchten: F.rot });
          teil(koerper, zylinder(0.06, 0.06, 0.06, 8), F.stahl, 0, 0.75, 0);
          teil(koerper, kasten(0.16, 0.12, 0.02, 0.01), F.dunkel, 0, 0.58, 0.114);
          teil(koerper, quader(0.1, 0.02, 0.01), F.orange, 0, 0.6, 0.127, { leuchten: F.orange });
          teil(koerper, quader(0.06, 0.02, 0.01), F.tuerkis, -0.02, 0.56, 0.127, { leuchten: F.tuerkis });
          for (const arm of arme) teil(arm, quader(0.095, 0.03, 0.105), F.orange, 0, -0.1, 0);
        },
      };
    case 4: // Kind mit Glashelm und Planeten-Ballon
      return {
        hemd: F.gold,
        hose: F.blau,
        schuhe: F.rot,
        groesse: 0.68,
        ohneGegenstand: true,
        extras: ({ koerper, arme, kopf }, teil) => {
          glashelm(kopf, koerper, teil, F.rot);
          teil(kopf, halbkugel(0.178, 12), '#8a5a3a', 0, 0.045, -0.015, { rx: -0.25 });
          teil(koerper, kasten(0.2, 0.22, 0.09, 0.03), F.rot, 0, 0.56, -0.15);
          teil(koerper, kugel(0.03, 6, 5), F.huelle, 0, 0.58, 0.115);
          teil(arme[1]!, zylinder(0.004, 0.004, 0.5, 3), F.huelle, 0.02, -0.02, 0.06);
          teil(arme[1]!, kugel(0.1, 10, 8), F.orange, 0.02, 0.3, 0.06);
          teil(arme[1]!, torus(0.15, 0.012), F.gold, 0.02, 0.3, 0.06, { rx: HALB - 0.4 });
        },
      };
    case 5: // kleiner lila Außerirdischer mit einem Stielauge und Kopftentakeln
      return {
        hemd: F.tuerkis,
        hose: '#2f8f9a',
        schuhe: '#2f8f9a',
        haut: '#b991f5',
        augen: '#b991f5',
        groesse: 0.72,
        extras: ({ koerper, kopf }, teil) => {
          teil(kopf, zylinder(0.03, 0.04, 0.12, 6), '#b991f5', 0, 0.2, 0.03);
          teil(kopf, kugel(0.085, 10, 8), '#ffffff', 0, 0.3, 0.04);
          teil(kopf, kugel(0.04, 8, 6), '#15152a', 0, 0.305, 0.105, { glanz: true });
          for (const s of [-1, 1]) {
            teil(kopf, zylinder(0.014, 0.024, 0.16, 5), '#9a70e0', s * 0.13, 0.1, -0.06, { rz: -s * 0.9 });
            teil(kopf, kugel(0.03, 6, 5), F.rosa, s * 0.2, 0.15, -0.06, { leuchten: F.rosa });
          }
          teil(koerper, quader(0.325, 0.05, 0.225), F.rosa, 0, 0.62, 0);
          teil(koerper, kugel(0.035, 6, 5), F.gold, 0, 0.52, 0.115, { metall: true });
        },
      };
    case 6: // Mechanikerin: oranger Overall, gelber Helm, Schweißbrille, Werkzeuggürtel, Schraubenschlüssel
      return {
        hemd: F.orange,
        hose: F.orange,
        schuhe: F.dunkel,
        ohneGegenstand: true,
        extras: ({ koerper, arme, beine, kopf }, teil) => {
          teil(kopf, halbkugel(0.19, 12), F.gold, 0, 0.03, 0);
          teil(kopf, zylinder(0.21, 0.21, 0.025, 12), F.gold, 0, 0.04, 0.02);
          teil(kopf, quader(0.3, 0.035, 0.02), F.dunkel, 0, 0.09, 0.15);
          for (const s of [-1, 1]) teil(kopf, zylinder(0.035, 0.035, 0.03, 8), '#bfeaff', s * 0.06, 0.1, 0.165, { rx: HALB, glanz: true });
          teil(kopf, kugel(0.06, 8, 6), '#3a2a20', 0, -0.02, -0.16);
          teil(koerper, quader(0.33, 0.05, 0.23), F.dunkel, 0, 0.4, 0);
          for (const s of [-1, 1]) teil(koerper, kasten(0.09, 0.11, 0.05, 0.01), '#6b4a3a', s * 0.13, 0.35, 0.105);
          teil(koerper, quader(0.3, 0.03, 0.225), F.huelle, 0, 0.6, 0);
          for (const bein of beine) teil(bein, quader(0.118, 0.035, 0.128), F.huelle, 0, -0.22, 0);
          teil(arme[1]!, quader(0.03, 0.3, 0.02), F.grau, 0.02, -0.33, 0.08, { metall: true });
          teil(arme[1]!, torus(0.04, 0.014), F.grau, 0.02, -0.5, 0.08, { metall: true });
        },
      };
    case 7: // Botaniker: grüne Weste, breiter Hut, Pflanzenglas auf dem Rücken
      return {
        hemd: F.gruen,
        hose: F.creme,
        schuhe: '#6b4a3a',
        extras: ({ koerper, kopf }, teil) => {
          teil(kopf, zylinder(0.3, 0.3, 0.02, 14), F.creme, 0, 0.1, 0);
          teil(kopf, halbkugel(0.17, 12), F.creme, 0, 0.1, 0, {});
          teil(kopf, zylinder(0.172, 0.172, 0.03, 12), F.gruen, 0, 0.125, 0);
          teil(kopf, kasten(0.16, 0.08, 0.05, 0.02), '#8a5a3a', 0, -0.1, 0.13);
          teil(koerper, quader(0.1, 0.36, 0.228), F.creme, 0, 0.55, 0);
          teil(koerper, zylinder(0.1, 0.1, 0.34, 10), '#cfefff', 0, 0.6, -0.2, { transparent: 0.3, glanz: true });
          teil(koerper, zylinder(0.105, 0.105, 0.04, 10), F.grau, 0, 0.42, -0.2);
          teil(koerper, zylinder(0.012, 0.016, 0.2, 4), F.gruen, 0, 0.54, -0.2);
          teil(koerper, kugel(0.05, 6, 5), F.rosa, 0, 0.66, -0.2, { leuchten: F.rosa });
        },
      };
    default: // großer blauer Außerirdischer mit drei Augen und langen Ohren im hellen Gewand
      return {
        hemd: F.creme,
        hose: F.creme,
        schuhe: '#b99b4c',
        haut: '#6fb6e8',
        augen: '#15152a',
        groesse: 1.12,
        extras: ({ koerper, kopf }, teil) => {
          teil(kopf, kugel(0.026, 8, 6), '#15152a', 0, 0.1, 0.145);
          for (const s of [-1, 1]) teil(kopf, kegel(0.04, 0.22, 5), '#6fb6e8', s * 0.19, 0.08, -0.02, { rz: -s * 1.0 });
          teil(kopf, halbkugel(0.12, 10), '#4f96c8', 0, 0.1, -0.03);
          teil(koerper, kasten(0.36, 0.3, 0.25, 0.04), F.creme, 0, 0.27, 0);
          teil(koerper, quader(0.33, 0.05, 0.23), F.gold, 0, 0.42, 0, { metall: true });
          teil(koerper, kasten(0.3, 0.07, 0.24, 0.03), F.lila, 0, 0.72, 0);
          teil(koerper, kugel(0.04, 8, 6), F.tuerkis, 0, 0.6, 0.115, { leuchten: F.tuerkis });
        },
      };
  }
};

// ---- Fahrzeuge ------------------------------------------------------------------------------------------

/** Mondbuggy: offenes Gestell, Überrollbügel, Solarpaneel, vier grobstollige Räder drehen sich */
function buggy(farbe: string, i: number): Fahrzeug {
  return fahrzeugAus(
    (b) => {
      b.teil(kasten(0.82, 0.08, 0.34, 0.03), F.dunkel, 0, 0.2, 0);
      b.teil(kasten(0.5, 0.15, 0.34, 0.05), farbe, -0.06, 0.3, 0);
      b.teil(kasten(0.22, 0.1, 0.3, 0.04), farbe, 0.32, 0.27, 0);
      b.teil(quader(0.24, 0.012, 0.31), F.huelle, 0.32, 0.325, 0);
      for (const s of [-1, 1]) {
        b.teil(quader(0.025, 0.3, 0.025), F.grau, -0.22, 0.5, s * 0.15);
        b.teil(quader(0.3, 0.025, 0.025), F.grau, -0.08, 0.64, s * 0.15, { rz: -0.12 });
        b.teil(kugel(0.03, 6, 5), '#fff2c8', 0.44, 0.28, s * 0.1, { leuchten: '#ffd98a' });
      }
      b.teil(quader(0.025, 0.025, 0.32), F.grau, -0.22, 0.655, 0);
      // Fahrer im Raumanzug
      b.teil(kasten(0.13, 0.17, 0.18, 0.04), F.huelle, 0.0, 0.45, 0);
      b.teil(kugel(0.085, 10, 8), F.huelle, 0.0, 0.62, 0);
      b.teil(kugel(0.062, 8, 6), F.dunkel, 0.035, 0.625, 0, { glanz: true });
      b.teil(quader(0.03, 0.03, 0.2), F.dunkel, 0.16, 0.42, 0);
      // Solarpaneel und Antenne mit Wimpel
      b.teil(kasten(0.26, 0.02, 0.32, 0.005), F.solar, -0.4, 0.42, 0, { rz: 0.3, glanz: true });
      b.teil(zylinder(0.006, 0.008, 0.45, 4), F.grau, -0.3, 0.6, 0.14);
      b.teil(kegel(0.035, 0.1, 3), farbe, -0.35, 0.8, 0.14, { rz: HALB, sz: 0.2 });
      if (i % 2) b.teil(kasten(0.18, 0.14, 0.2, 0.02), F.orange, -0.36, 0.3, 0);
      for (const x of [-0.29, 0.3])
        for (const s of [-1, 1])
          drehend(
            b,
            x,
            0.135,
            s * 0.21,
            (u) => {
              u.teil(zylinder(0.125, 0.125, 0.1, 10), F.dunkel, 0, 0, 0, { rx: HALB });
              for (let k = 0; k < 4; k++) u.teil(quader(0.05, 0.285, 0.105), F.dunkel, 0, 0, 0, { rz: (k * Math.PI) / 4 });
              u.teil(zylinder(0.05, 0.05, 0.115, 6), F.grau, 0, 0, 0, { rx: HALB });
            },
            { achse: 'z', tempo: -9 },
          );
    },
    {
      tick: (obj, t) => {
        obj.position.y = Math.abs(Math.sin(t * 6 + i)) * 0.018;
        obj.rotation.z = Math.sin(t * 4.3 + i) * 0.02;
      },
    },
  );
}

/** Schweber: gleitet auf Leuchtkissen, Glaskanzel, Heckflossen */
function schweber(farbe: string, i: number): Fahrzeug {
  return fahrzeugAus(
    (b) => {
      b.teil(kasten(0.86, 0.15, 0.4, 0.07), farbe, 0, 0.3, 0);
      b.teil(kugel(0.2, 10, 6), farbe, 0.38, 0.3, 0, { sx: 1.3, sy: 0.38 });
      b.teil(kasten(0.6, 0.05, 0.44, 0.02), F.dunkel, -0.04, 0.215, 0);
      b.teil(quader(0.7, 0.03, 0.41), F.huelle, -0.02, 0.33, 0);
      b.teil(kugel(0.06, 8, 6), F.huelle, 0.06, 0.42, 0);
      b.teil(halbkugel(0.19, 12), '#bfeaff', 0.08, 0.37, 0, { sx: 1.35, transparent: 0.4, glanz: true });
      for (const s of [-1, 1]) {
        b.teil(kasten(0.24, 0.16, 0.03, 0.01), farbe, -0.36, 0.46, s * 0.15, { rz: -0.5 });
        b.teil(kugel(0.03, 6, 5), '#fff2c8', 0.6, 0.3, s * 0.1, { leuchten: '#ffd98a' });
        b.teil(zylinder(0.07, 0.09, 0.12, 8), F.dunkel, -0.46, 0.3, s * 0.1, { rz: HALB });
        b.teil(zylinder(0.055, 0.055, 0.02, 8), F.orange, -0.525, 0.3, s * 0.1, { rz: HALB, leuchten: '#ff7a1a' });
      }
      for (const [px, pz] of [[0.28, 0], [-0.26, 0.13], [-0.26, -0.13]] as const) {
        b.teil(zylinder(0.1, 0.08, 0.05, 8), F.grau, px, 0.18, pz);
        b.teil(zylinder(0.075, 0.075, 0.012, 8), F.tuerkis, px, 0.152, pz, { leuchten: F.tuerkis });
      }
    },
    {
      tick: (obj, t) => {
        obj.position.y = 0.05 + Math.sin(t * 2.2 + i) * 0.035;
        obj.rotation.x = Math.sin(t * 1.7 + i) * 0.05;
        obj.rotation.z = Math.sin(t * 1.3 + i * 2) * 0.03;
      },
    },
  );
}

/** Laufroboter: Kanzel auf zwei Beinen, die abwechselnd ausschreiten, Fracht auf dem Rücken */
function laeufer(farbe: string, i: number): Fahrzeug {
  return fahrzeugAus(
    (b) => {
      b.teil(kasten(0.5, 0.3, 0.36, 0.1), farbe, 0, 0.66, 0);
      b.teil(kasten(0.07, 0.14, 0.3, 0.02), F.dunkel, 0.24, 0.7, 0, { glanz: true });
      b.teil(quader(0.02, 0.03, 0.2), F.tuerkis, 0.275, 0.6, 0, { leuchten: F.tuerkis });
      b.teil(kasten(0.22, 0.1, 0.3, 0.03), F.dunkel, 0, 0.47, 0);
      b.teil(quader(0.52, 0.04, 0.37), F.huelle, 0, 0.74, 0);
      b.teil(kasten(0.2, 0.18, 0.28, 0.02), F.orange, -0.18, 0.9, 0);
      b.teil(quader(0.21, 0.03, 0.29), F.huelle, -0.18, 0.9, 0);
      b.teil(zylinder(0.006, 0.008, 0.3, 4), F.grau, 0.1, 0.96, 0.1);
      b.teil(kugel(0.022, 5, 4), F.rot, 0.1, 1.12, 0.1, { leuchten: F.rot });
      [-1, 1].forEach((s, n) =>
        b.lebendig(
          0,
          0.47,
          s * 0.2,
          (u) => {
            u.teil(kasten(0.09, 0.28, 0.08, 0.02), F.grau, 0.05, -0.11, 0, { rz: 0.4 });
            u.teil(kugel(0.055, 8, 6), F.dunkel, 0.1, -0.23, 0);
            u.teil(kasten(0.07, 0.26, 0.07, 0.02), F.grau, 0.05, -0.34, 0, { rz: -0.4 });
            u.teil(kasten(0.2, 0.05, 0.13, 0.02), F.dunkel, 0.03, -0.445, 0);
          },
          (obj) => {
            const t = performance.now() / 1000;
            const w = Math.sin(t * 6 + i + n * Math.PI);
            obj.rotation.z = w * 0.42;
            obj.position.y = Math.max(0, -Math.cos(t * 6 + i + n * Math.PI)) * 0.04;
          },
        ),
      );
    },
    {
      massstab: 0.8,
      tick: (obj, t) => {
        obj.position.y = Math.abs(Math.sin(t * 6 + i)) * 0.025;
        obj.rotation.x = Math.sin(t * 6 + i) * 0.04;
      },
    },
  );
}

// ---- Gelände ---------------------------------------------------------------------------------------------

const BODEN_STUFEN: [number, string][] = [
  [-0.6, '#3f9a9a'],
  [0.0, '#6a5b94'],
  [0.9, '#7a5d92'],
  [2.2, '#9a5f80'],
  [3.6, '#b86a55'],
  [5.2, '#dba07a'],
];
const farbeA = new THREE.Color();
const farbeB = new THREE.Color();
function planetenBoden(h: number): string {
  let i = 0;
  while (i < BODEN_STUFEN.length - 2 && h > BODEN_STUFEN[i + 1]![0]) i++;
  const [h0, f0] = BODEN_STUFEN[i]!;
  const [h1, f1] = BODEN_STUFEN[i + 1]!;
  const k = THREE.MathUtils.clamp((h - h0) / (h1 - h0), 0, 1);
  return '#' + farbeA.set(f0).lerp(farbeB.set(f1), k).getHexString();
}

/** mehrere Geometrien zu einer (für die instanzierten „Bäume“) */
function eins(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(geos, false);
  for (const x of geos) x.dispose();
  return g ?? new THREE.BufferGeometry();
}
const verschoben = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, rz = 0, ry = 0) => {
  if (rx) g.rotateX(rx);
  if (rz) g.rotateZ(rz);
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  return g;
};
/** eingerollte Arme eines Tentakelbaums (Bögen) und die Leuchtfrüchte an ihren Enden */
function tentakelKrone(fruechte: boolean): THREE.BufferGeometry {
  const teile: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const r = 0.26 + (i % 3) * 0.05;
    const a = (i / 5) * TAU + 0.3;
    if (fruechte) teile.push(verschoben(new THREE.SphereGeometry(0.075, 6, 5), -2 * r * Math.cos(0.3) - r * (1 - Math.cos(0.3)) * 0, 0.85 - r * Math.sin(0.35), 0, 0, 0, a));
    else teile.push(verschoben(verschoben(new THREE.TorusGeometry(r, 0.045, 5, 9, Math.PI * 1.12), -r, 0, 0), 0, 0.85, 0, 0, 0, a));
  }
  return eins(teile);
}

// ---- Umland ---------------------------------------------------------------------------------------------

function planetenUmland(k: Parameters<NonNullable<DorfStil['umland']>>[0]): Umland {
  const { minX, maxX, minZ, maxZ } = k.grenzen;
  const mx = k.mitte.x;
  const mz = k.mitte.z;
  const bw = maxX - minX;
  const bt = maxZ - minZ;
  const rnd = k.rnd;
  const spar = k.sparsam;
  const grund = (x: number, z: number) => Math.max(0, k.hoehe(x, z));
  const imSee = (x: number, z: number, r = 0) => k.seen.some((s) => Math.hypot(x - s.x, z - s.z) < s.r + r);
  // feste Plätze der großen Wahrzeichen
  const rak = { x: mx - bw * 0.18, z: minZ - 11 };
  const posten = { x: minX - 13, z: mz + bt * 0.1 };
  const funk = { x: maxX + 12, z: mz - bt * 0.25 };
  const frei = (x: number, z: number, r: number) => [rak, posten, funk].every((p) => Math.hypot(x - p.x, z - p.z) > r + 6) && !imSee(x, z, r + 1);
  /** zufälliger Punkt im Ring um das Dorf (Abstand d0…d1 zur Bebauung) */
  const punkt = (d0: number, d1: number, r: number): [number, number] | null => {
    for (let n = 0; n < 40; n++) {
      const x = mx + (rnd() - 0.5) * (bw + d1 * 2);
      const z = mz + (rnd() - 0.5) * (bt + d1 * 2);
      const d = Math.hypot(Math.max(minX - x, 0, x - maxX), Math.max(minZ - z, 0, z - maxZ));
      if (d >= d0 && d <= d1 && frei(x, z, r)) return [x, z];
    }
    return null;
  };
  const schuesselOrt: [number, number, number] = [funk.x, grund(funk.x, funk.z) + 3.4, funk.z];

  const u = umlandAus((b) => {
    // Energiezaun um die Kolonie: Pylonen mit Leuchtstrahlen, Ringtore an den Straßen
    ringsum(
      k,
      2.6,
      FELD * 3,
      (x, z, ry, lang, tor) =>
        b.mit(x, 0, z, ry, () => {
          if (tor) {
            for (const s of [-1, 1]) {
              b.teil(kasten(0.5, 0.5, 0.7, 0.08), F.stahl, s * 1.45, 0.25, 0);
              b.teil(kugel(0.14, 8, 6), F.orange, s * 1.45, 0.62, 0, { leuchten: F.orange });
            }
            b.teil(torus(1.45, 0.11), F.grau, 0, 1.0, 0);
            b.teil(torus(1.45, 0.045), F.tuerkis, 0, 1.0, 0.1, { leuchten: F.tuerkis });
            b.teil(torus(1.45, 0.045), F.tuerkis, 0, 1.0, -0.1, { leuchten: F.tuerkis });
            return;
          }
          b.teil(zylinder(0.07, 0.12, 1.15, 6), F.stahl, -lang / 2, 0.57, 0);
          b.teil(kugel(0.1, 8, 6), F.tuerkis, -lang / 2, 1.22, 0, { leuchten: F.tuerkis });
          if (!spar) for (const yy of [0.45, 0.9]) b.teil(quader(lang, 0.035, 0.035), F.tuerkis, 0, yy, 0, { leuchten: F.tuerkis, transparent: 0.45, keinSchatten: true });
        }),
      (x, z) => {
        b.teil(zylinder(0.32, 0.46, 2.0, 8), F.grau, x, 1.0, z);
        b.teil(zylinder(0.36, 0.36, 0.1, 8), F.orange, x, 1.7, z);
        b.teil(halbkugel(0.34, 10), F.huelle, x, 2.0, z);
        b.teil(kugel(0.1, 8, 6), F.tuerkis, x, 2.42, z, { leuchten: F.tuerkis });
      },
    );

    // Rakete auf dem Startplatz mit Startturm, Tanks und Dampf
    b.mit(rak.x, grund(rak.x, rak.z), rak.z, 0.45, () => {
      b.teil(zylinder(3.7, 4.0, 0.4, 8), F.stegDunkel, 0, 0.2, 0);
      b.teil(zylinder(3.1, 3.1, 0.05, 24), F.dunkel, 0, 0.42, 0);
      b.teil(torus(2.7, 0.07), F.orange, 0, 0.45, 0, { rx: HALB, leuchten: F.orange });
      for (let i = 0; i < 8; i++) b.teil(kugel(0.1, 6, 5), F.tuerkis, Math.sin((i / 8) * TAU) * 3.5, 0.45, Math.cos((i / 8) * TAU) * 3.5, { leuchten: F.tuerkis });
      b.teil(zylinder(1.35, 1.55, 0.5, 10), F.stahl, 0, 0.65, 0);
      const y0 = 0.9;
      for (let i = 0; i < 4; i++)
        b.mit(0, 0, 0, i * HALB + 0.78, () => {
          b.teil(kasten(0.14, 2.3, 1.3, 0.04), F.orange, 0, y0 + 1.05, 1.3, { rx: -0.25 });
          b.teil(zylinder(0.2, 0.3, 0.4, 8), F.dunkel, 0, y0 + 0.0, 1.85);
        });
      b.teil(zylinder(1.05, 1.15, 5.2, 14), F.huelle, 0, y0 + 3.0, 0);
      b.teil(zylinder(1.12, 1.14, 0.3, 14), F.orange, 0, y0 + 1.4, 0);
      b.teil(zylinder(1.07, 1.08, 0.5, 14), F.dunkel, 0, y0 + 4.9, 0);
      b.teil(zylinder(1.065, 1.07, 0.12, 14), F.orange, 0, y0 + 5.35, 0);
      b.teil(zylinder(0.55, 1.05, 1.6, 14), F.huelle, 0, y0 + 6.4, 0);
      b.teil(kegel(0.55, 1.4, 14), F.orange, 0, y0 + 7.9, 0);
      b.teil(zylinder(0.02, 0.04, 0.9, 5), F.stahl, 0, y0 + 9.0, 0);
      for (const a of [-0.6, 0.6, 2.2, -2.2]) {
        fenster(b, Math.sin(a) * 1.09, y0 + 3.9, Math.cos(a) * 1.09, a, { rund: true, w: 0.42, rahmen: F.stahl });
        fenster(b, Math.sin(a + 0.6) * 1.1, y0 + 2.6, Math.cos(a + 0.6) * 1.1, a + 0.6, { rund: true, w: 0.3, rahmen: F.stahl });
      }
      for (let i = 0; i < 3; i++) b.teil(zylinder(0.24, 0.4, 0.5, 8), F.dunkel, Math.sin(i * 2.09) * 0.55, y0 + 0.2, Math.cos(i * 2.09) * 0.55);
      // Startturm
      const tx = -2.5;
      const th = 9.6;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(quader(0.1, th, 0.1), F.rot, tx + sx * 0.45, 0.4 + th / 2, sz * 0.45);
      for (let yy = 1.2; yy < th; yy += 1.2) {
        for (const s of [-1, 1]) {
          b.teil(quader(0.9, 0.06, 0.06), F.grau, tx, 0.4 + yy, s * 0.45);
          b.teil(quader(0.06, 0.06, 0.9), F.grau, tx + s * 0.45, 0.4 + yy, 0);
          if (!spar) b.teil(quader(1.5, 0.045, 0.045), F.grau, tx, 0.4 + yy - 0.6, s * 0.45, { rz: (Math.round(yy / 1.2) % 2 ? 1 : -1) * 0.93 });
        }
      }
      b.teil(kasten(1.4, 0.12, 1.4, 0.03), F.grau, tx, 0.4 + th + 0.06, 0);
      b.teil(zylinder(0.03, 0.05, 1.3, 5), F.stahl, tx, 0.4 + th + 0.75, 0);
      for (const yy of [4.6, 7.4]) {
        b.teil(kasten(1.3, 0.22, 0.42, 0.04), F.grau, tx + 1.05, yy, 0);
        b.teil(quader(1.3, 0.04, 0.04), F.orange, tx + 1.05, yy + 0.3, 0.2);
        b.teil(quader(1.3, 0.04, 0.04), F.orange, tx + 1.05, yy + 0.3, -0.2);
      }
      b.teil(zylinder(0.06, 0.06, 5.5, 6), F.dunkel, tx + 0.7, 3.2, 0.5);
      blink(b, tx, 0.4 + th + 1.45, 0, F.rot, 3);
      blink(b, 0, y0 + 9.5, 0, F.rot, 2.4, 2);
      // Treibstofftanks
      for (const s of [-1, 1]) {
        b.teil(kugel(0.95, 12, 8), F.huelle, 2.9, 1.6, s * 1.7);
        b.teil(torus(0.96, 0.05), F.orange, 2.9, 1.6, s * 1.7, { rx: HALB });
        for (let i = 0; i < 3; i++) b.teil(zylinder(0.06, 0.08, 1.2, 5), F.stahl, 2.9 + Math.sin(i * 2.09) * 0.65, 0.9, s * 1.7 + Math.cos(i * 2.09) * 0.65);
        b.teil(zylinder(0.07, 0.07, 2.0, 6), F.grau, 1.9, 1.0, s * 1.2, { rz: HALB, ry: s * 0.5 });
      }
      // Dampf am Triebwerk
      pulsierend(
        b,
        0,
        0.6,
        0,
        (v) => {
          for (let i = 0; i < 6; i++) v.teil(kugel(0.5, 7, 5), '#f2f4ff', Math.sin(i * 1.05) * 1.7, 0.2 + (i % 2) * 0.25, Math.cos(i * 1.05) * 1.7, { transparent: 0.35, keinSchatten: true });
        },
        { von: 0.8, bis: 1.25, tempo: 0.9 },
      );
    });

    // Außenposten: drei Kuppeln mit Röhren und ein Solarfeld
    b.mit(posten.x, grund(posten.x, posten.z), posten.z, 0.3, () => {
      b.teil(zylinder(4.2, 4.5, 0.2, 10), F.stegDunkel, 0, 0.05, 0);
      habitat(b, { x: 0, z: 0, r: 1.5, h: 1.3, kuppel: BIOM.wasser.kuppel, y0: 0.15, fensterN: 6, von: -2.6, bis: 2.6 });
      habitat(b, { x: 2.3, z: 1.3, r: 0.95, h: 0.9, kuppel: F.orange, y0: 0.15, fensterN: 4, von: -1.5, bis: 2.4, rippen: 1, seg: 12 });
      habitat(b, { x: -2.2, z: 1.2, r: 0.85, h: 0.8, kuppel: BIOM.dschungel.kuppel, y0: 0.15, fensterN: 4, von: -2.4, bis: 1.5, rippen: 1, seg: 12 });
      b.teil(zylinder(0.3, 0.3, 1.2, 8), F.grau, 1.3, 0.6, 0.75, { rz: HALB, ry: -0.5 });
      b.teil(zylinder(0.3, 0.3, 1.2, 8), F.grau, -1.3, 0.6, 0.7, { rz: HALB, ry: 0.5 });
      antenne(b, 0, 2.7, 0, 1.4);
      for (let i = 0; i < (spar ? 3 : 6); i++) solar(b, -2.4 + (i % 3) * 1.4, 0.15, -2.6 - Math.floor(i / 3) * 1.1, 0, 1.6);
      tank(b, 3.2, 0.15, -0.9, 0.45, 1.3);
      tank(b, 3.4, 0.15, -2.0, 0.35, 1.0, F.grau, F.tuerkis);
    });

    // Funkfeld: Radioteleskope (die große Schüssel dreht sich – eigenes Objekt)
    b.mit(funk.x, grund(funk.x, funk.z), funk.z, 0, () => {
      b.teil(zylinder(1.3, 1.5, 0.3, 8), F.stegDunkel, 0, 0.15, 0);
      b.teil(zylinder(0.45, 0.7, 3.0, 8), F.huelle, 0, 1.8, 0);
      b.teil(zylinder(0.5, 0.5, 0.14, 8), F.orange, 0, 2.3, 0);
      for (const [dx, dz, s] of [[3.2, 2.4, 0.6], [2.6, -3.0, 0.5]] as const) {
        b.teil(zylinder(0.25 * s * 2, 0.38 * s * 2, 2.2 * s * 2, 6), F.huelle, dx, 1.1 * s * 2, dz);
        b.teil(zylinder(2.0 * s, 0.3 * s, 0.7 * s, 14), F.grau, dx - 0.3, 2.6 * s * 2, dz + 0.3, { rz: 0.5, rx: 0.5 });
        b.teil(kugel(0.14, 6, 5), F.rot, dx - 0.9 * s, 2.6 * s * 2 + 1.2 * s, dz + 0.9 * s, { leuchten: F.rot });
      }
    });

    // Krater, einige mit leuchtendem See
    for (let i = 0; i < (spar ? 6 : 12); i++) {
      const r = 1.3 + rnd() * 2.6;
      const p = punkt(6, 34, r);
      if (!p) continue;
      const y = grund(p[0], p[1]);
      b.teil(torus(r, r * 0.24), '#5d4f88', p[0], y + 0.05, p[1], { rx: HALB, sz: 0.5, flach: true });
      b.teil(zylinder(r * 0.92, r * 0.92, 0.06, 12), i % 3 === 0 ? '#35cfc4' : '#4a3f72', p[0], y + 0.1, p[1], i % 3 === 0 ? { leuchten: '#1f9f9a', glanz: true } : {});
      if (i % 3 === 1) b.teil(ikosaeder(r * 0.28, 0), '#3f355f', p[0] + r * 0.2, y + r * 0.2, p[1], { flach: true });
    }
    // Felder aus riesigen Leuchtkristallen
    const kfarben = [
      ['#b991f5', '#7fe3f0', '#c9a6ff'],
      ['#7fe3f0', '#3fd6c8', '#bff4ff'],
      ['#ff8ad8', '#c9a6ff', '#ffd95a'],
    ];
    for (let i = 0; i < (spar ? 5 : 10); i++) {
      const p = punkt(5, 30, 2);
      if (!p) continue;
      kristalle(b, p[0], p[1], 3 + rnd() * 3.5, rnd, kfarben[i % 3]!, { y0: grund(p[0], p[1]) - 0.1, n: 6 });
    }
    // rostrote Felsnadeln und Felsbögen
    for (let i = 0; i < (spar ? 4 : 8); i++) {
      const p = punkt(9, 36, 3);
      if (!p) continue;
      const y = grund(p[0], p[1]);
      const s = 0.8 + rnd() * 0.9;
      b.mit(
        p[0],
        y - 0.2,
        p[1],
        rnd() * 6,
        () => {
          b.teil(ikosaeder(1.3, 0), '#b5694a', 0, 2.2, 0, { sy: 2.4, flach: true });
          b.teil(ikosaeder(0.9, 0), '#9a5a48', 1.2, 1.3, 0.4, { sy: 1.9, flach: true });
          b.teil(ikosaeder(0.7, 0), '#c98060', -1.0, 0.8, -0.5, { sy: 1.4, flach: true });
          if (i % 2) {
            b.teil(ikosaeder(1.0, 0), '#b5694a', 3.6, 1.6, 0.2, { sy: 2.0, flach: true });
            b.teil(ikosaeder(1.1, 0), '#9a5a48', 2.0, 3.9, 0.1, { sx: 2.3, sy: 0.6, flach: true });
          }
          b.teil(kegel(0.16, 0.9, 5), '#7fe3f0', 0.6, 0.4, 1.3, { flach: true, leuchten: '#7fe3f0', rz: -0.3 });
        },
        s,
      );
    }
  });

  // ---- eigene, bewegte Objekte --------------------------------------------------------------------------
  const eigen = <T extends THREE.Object3D>(o: T): T => {
    o.traverse((x) => {
      if (x instanceof THREE.Mesh) x.userData.eigen = true;
    });
    return o;
  };
  const aus = (bauen: (b: Bausatz) => void) => {
    const b = new Bausatz();
    bauen(b);
    return b.fertig();
  };
  const objekte: THREE.Object3D[] = [];
  const planeten: THREE.Object3D[] = [];
  const planet = (o: Parameters<typeof himmelskoerper>[0], tempo: number, mond?: { r: number; abstand: number; farbe: string; tempo: number }) => {
    const g = himmelskoerper(o);
    g.userData.tempo = tempo;
    if (mond) {
      const achse = new THREE.Group();
      achse.rotation.x = 0.35;
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(mond.r, 2), new THREE.MeshStandardMaterial({ color: mond.farbe, roughness: 1, fog: false, emissive: new THREE.Color(mond.farbe), emissiveIntensity: 0.4, flatShading: true }));
      m.position.x = mond.abstand;
      m.userData.eigen = true;
      achse.add(m);
      achse.userData.mondTempo = mond.tempo;
      g.add(achse);
    }
    planeten.push(g);
    objekte.push(g);
    return g;
  };
  // ferne Welten rund um den Horizont: Ringriese, Eiswelt mit Mond, rote Welt, Streifenplanet, Zwillingswelt
  planet({ farbe: '#e0a468', r: 30, pos: [mx - 140, 44, mz - 175], ring: '#f2d9b0', streifen: ['#c9814a', '#f0c890', '#b9688c', '#e8b070', '#c9814a'], leuchten: 0.5 }, 0.02, { r: 4, abstand: 62, farbe: '#cfd6ea', tempo: 0.05 });
  planet({ farbe: '#5fc9d8', r: 15, pos: [mx + 150, 58, mz - 125], streifen: ['#bff4ff', '#3a9be8'], leuchten: 0.5 }, 0.035, { r: 2.6, abstand: 24, farbe: '#eef8fc', tempo: 0.12 });
  planet({ farbe: '#d8553f', r: 9, pos: [mx + 30, 95, mz - 215], leuchten: 0.5 }, 0.05);
  planet({ farbe: '#8a63d2', r: 20, pos: [mx - 195, 62, mz + 70], ring: '#c9a6ff', streifen: ['#b991f5', '#5a3fa0', '#c9a6ff'], leuchten: 0.5 }, 0.025, { r: 3, abstand: 38, farbe: '#ffd95a', tempo: 0.08 });
  planet({ farbe: '#56c271', r: 11, pos: [mx + 170, 48, mz + 120], streifen: ['#b6ff6a'], leuchten: 0.45 }, 0.04, { r: 2, abstand: 18, farbe: '#3fd6c8', tempo: 0.15 });
  planet({ farbe: '#f2c14e', r: 7, pos: [mx + 40, 70, mz + 215], ring: '#fff0b0', leuchten: 0.5 }, 0.05);
  // nahe Trabanten ziehen tief über dem Umland langsam ihre Bahn um die Kolonie
  const bahnR = Math.max(bw, bt) / 2 + 15;
  const trabanten = [
    { g: planet({ farbe: '#b9b0d8', r: 3.2, pos: [0, 0, 0], leuchten: 0.3 }, 0.12), w: 3.9, h: 12, r: bahnR, v: 0.012 },
    { g: planet({ farbe: '#f08a3c', r: 2.3, pos: [0, 0, 0], ring: '#ffd27a', streifen: ['#ffd27a', '#c9603a'], leuchten: 0.4 }, 0.2), w: 4.75, h: 16, r: bahnR + 7, v: 0.016 },
    { g: planet({ farbe: '#3fd6c8', r: 1.6, pos: [0, 0, 0], streifen: ['#bff4ff'], leuchten: 0.45 }, 0.3), w: 2.9, h: 9.5, r: bahnR - 3, v: -0.02 },
  ];
  const trabantSetzen = (t: number) => {
    for (const tr of trabanten) {
      const w = tr.w + t * tr.v;
      tr.g.position.set(mx + Math.cos(w) * tr.r, tr.h + Math.sin(t * 0.2 + tr.w) * 0.6, mz + Math.sin(w) * tr.r);
    }
  };
  trabantSetzen(0);

  // große Schüssel des Funkfelds
  const schuessel = aus((b) => {
    b.teil(zylinder(2.6, 0.4, 0.9, 16), F.grau, 0, 0.9, 0.5, { rx: 0.6 });
    b.teil(zylinder(2.62, 2.62, 0.06, 16), F.huelle, 0, 1.27, 0.75, { rx: 0.6 });
    for (let i = 0; i < 3; i++) b.teil(zylinder(0.03, 0.03, 2.4, 4), F.stahl, Math.sin(i * 2.09) * 0.9, 1.9, 1.2 + Math.cos(i * 2.09) * 0.5, { rx: 0.6 });
    b.teil(kugel(0.2, 8, 6), F.orange, 0, 2.75, 1.75, { leuchten: F.orange });
    b.teil(zylinder(0.5, 0.6, 0.5, 8), F.stahl, 0, 0.25, 0);
  });
  schuessel.position.set(...schuesselOrt);
  objekte.push(schuessel);

  // Raumfähre kreist über der Kolonie
  const faehre = aus((b) => {
    b.teil(kasten(1.9, 0.5, 0.7, 0.22), F.huelle, 0, 0, 0);
    b.teil(kugel(0.4, 10, 6), F.huelle, 0.95, 0, 0, { sx: 1.5, sy: 0.6 });
    b.teil(quader(1.7, 0.08, 0.72), F.orange, -0.1, -0.12, 0);
    b.teil(kasten(1.0, 0.07, 2.6, 0.03), F.grau, -0.35, -0.12, 0);
    for (const s of [-1, 1]) {
      b.teil(kasten(0.5, 0.5, 0.06, 0.02), F.orange, -0.8, 0.3, s * 1.25, { rx: s * -0.3 });
      b.teil(zylinder(0.16, 0.2, 0.4, 8), F.dunkel, -1.05, 0, s * 0.2, { rz: HALB });
      b.teil(zylinder(0.14, 0.05, 0.5, 8), '#ffb02e', -1.45, 0, s * 0.2, { rz: HALB, leuchten: '#ff7a1a', transparent: 0.85 });
      b.teil(kugel(0.07, 6, 5), s > 0 ? F.gruen : F.rot, -0.35, -0.1, s * 1.3, { leuchten: s > 0 ? F.gruen : F.rot });
    }
    b.teil(kasten(0.5, 0.2, 0.5, 0.08), F.dunkel, 0.75, 0.2, 0, { glanz: true });
  });
  objekte.push(faehre);

  // Erkundungsrover zieht draußen seine Runde
  const rover = aus((b) => {
    b.teil(kasten(1.5, 0.3, 0.9, 0.08), F.huelle, 0, 0.55, 0);
    b.teil(quader(1.52, 0.07, 0.92), F.orange, 0, 0.5, 0);
    b.teil(kasten(0.6, 0.4, 0.8, 0.12), F.grau, 0.35, 0.85, 0);
    b.teil(kasten(0.1, 0.24, 0.66, 0.03), F.dunkel, 0.64, 0.9, 0, { glanz: true });
    b.teil(kasten(0.7, 0.03, 0.9, 0.01), F.solar, -0.4, 0.78, 0, { glanz: true });
    b.teil(zylinder(0.02, 0.03, 0.9, 5), F.stahl, -0.6, 1.2, 0.3);
    b.teil(kugel(0.06, 6, 5), F.rot, -0.6, 1.68, 0.3, { leuchten: F.rot });
    for (const x of [-0.55, 0, 0.55]) for (const s of [-1, 1]) b.teil(zylinder(0.24, 0.24, 0.18, 10), F.dunkel, x, 0.24, s * 0.5, { rx: HALB });
    for (const s of [-1, 1]) b.teil(kugel(0.07, 6, 5), '#fff2c8', 0.78, 0.6, s * 0.3, { leuchten: '#ffd98a' });
  });
  objekte.push(rover);
  const roverBahn = { x: maxX + 6.5, z0: mz - bt * 0.3, z1: mz + bt * 0.45 };

  // Komet mit Schweif und ein Schauer aus Sternschnuppen
  const lichtMat = (farbe: string, deck: number) => new THREE.MeshBasicMaterial({ color: farbe, transparent: true, opacity: deck, fog: false, depthWrite: false, blending: THREE.AdditiveBlending });
  const komet = new THREE.Group();
  komet.add(new THREE.Mesh(new THREE.IcosahedronGeometry(1.6, 1), new THREE.MeshBasicMaterial({ color: '#eaffff', fog: false })));
  for (const [r, l, f, d] of [[1.5, 26, '#7fe3f0', 0.4], [0.9, 38, '#c9a6ff', 0.3]] as const) {
    const s = new THREE.Mesh(new THREE.ConeGeometry(r, l, 10, 1, true), lichtMat(f, d));
    s.position.y = l / 2;
    komet.add(s);
  }
  const kStart = new THREE.Vector3(mx - 150, 85, mz - 60);
  const kEnde = new THREE.Vector3(mx + 150, 50, mz - 170);
  komet.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), kStart.clone().sub(kEnde).normalize());
  komet.position.copy(kStart).lerp(kEnde, 0.35);
  objekte.push(eigen(komet));
  const schnuppen = Array.from({ length: spar ? 3 : 7 }, (_, i) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.22, 9, 5, 1, true), lichtMat(i % 2 ? '#ffffff' : '#bff4ff', 0.8));
    m.userData.eigen = true;
    m.visible = false;
    objekte.push(m);
    return { m, dauer: 1.1 + (i % 3) * 0.3, pause: 3.5 + i * 1.7, versatz: i * 2.3 };
  });
  const fall = new THREE.Vector3(-0.55, -0.75, 0.35).normalize();
  const fallDreh = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), fall.clone().negate());
  let zufall = 12345;
  const wuerfel = () => (zufall = (zufall * 16807) % 2147483647) / 2147483647;
  const schnuppenStart = schnuppen.map(() => new THREE.Vector3());
  const schnuppenRunde = schnuppen.map(() => -1);

  const tick = (t: number, dt: number) => {
    for (const p of planeten) {
      p.rotation.y += dt * (p.userData.tempo as number);
      for (const c of p.children) if (c.userData.mondTempo) c.rotation.y += dt * (c.userData.mondTempo as number);
    }
    trabantSetzen(t);
    schuessel.rotation.y = Math.sin(t * 0.1) * 1.6;
    // Fähre: weiter Kreis, legt sich in die Kurve
    const fw = t * 0.11;
    const fr = Math.max(bw, bt) / 2 + 9;
    faehre.position.set(mx + Math.cos(fw) * fr, 11 + Math.sin(t * 0.5) * 0.8, mz + Math.sin(fw) * fr);
    faehre.rotation.set(0.25, -fw - HALB, 0, 'YXZ');
    // Rover: hin und her, folgt dem Gelände
    const ph = (t * 0.035) % 2;
    const hin = ph < 1;
    const kk = hin ? ph : 2 - ph;
    const rz = roverBahn.z0 + (roverBahn.z1 - roverBahn.z0) * kk;
    rover.position.set(roverBahn.x + Math.sin(rz * 0.3) * 1.2, grund(roverBahn.x, rz) + Math.abs(Math.sin(t * 5)) * 0.03, rz);
    rover.rotation.y = hin ? -HALB : HALB;
    // Komet: alle 50 s einmal quer über den Himmel
    const kp = (t % 50) / 26;
    komet.visible = kp <= 1;
    if (komet.visible) komet.position.copy(kStart).lerp(kEnde, kp);
    // Sternschnuppen
    schnuppen.forEach((s, i) => {
      const zyklus = s.dauer + s.pause;
      const zt = (t + s.versatz) % zyklus;
      const runde = Math.floor((t + s.versatz) / zyklus);
      if (zt > s.dauer) {
        s.m.visible = false;
        return;
      }
      if (schnuppenRunde[i] !== runde) {
        schnuppenRunde[i] = runde;
        schnuppenStart[i]!.set(mx + (wuerfel() - 0.5) * 220, 55 + wuerfel() * 45, mz - 40 - wuerfel() * 150);
      }
      s.m.visible = true;
      s.m.quaternion.copy(fallDreh);
      s.m.position.copy(schnuppenStart[i]!).addScaledVector(fall, (zt / s.dauer) * 60);
      (s.m.material as THREE.MeshBasicMaterial).opacity = 0.8 * Math.sin((zt / s.dauer) * Math.PI);
    });
  };
  tick(7, 0);

  const fest = u;
  return {
    gruppe: (() => {
      fest.gruppe.add(...objekte);
      return fest.gruppe;
    })(),
    tick,
    nacht: (dunkel) => {
      for (const p of planeten)
        p.traverse((x) => {
          if (!(x instanceof THREE.Mesh)) return;
          const m = x.material as THREE.MeshStandardMaterial;
          if (!('emissiveIntensity' in m)) return;
          m.userData.grund ??= m.emissiveIntensity;
          m.emissiveIntensity = (m.userData.grund as number) * (0.8 + 0.45 * dunkel);
        });
    },
    entsorgen: () => {
      fest.entsorgen?.();
      for (const o of objekte) {
        o.removeFromParent();
        eigenesEntsorgen(o);
        o.traverse((x) => {
          if (x instanceof THREE.Mesh && !x.userData.eigen) x.geometry.dispose();
        });
      }
    },
  };
}

// ---- Stil -----------------------------------------------------------------------------------------------

const planeten: DorfStil = {
  id: 'planeten',
  gebaeude,
  deko,
  figur: { agent: raumfahrer, buergermeister: gouverneur, bewohner },
  fahrzeug: (farbe, i) => (i % 3 === 0 ? buggy(farbe, i) : i % 3 === 1 ? schweber(farbe, i) : laeufer(farbe, i)),
  fahrzeugFarben: [F.orange, F.blau, F.huelle, F.gold, F.lila, F.tuerkis, F.rot, F.gruen],
  gelaende: {
    boden: (h) => ({ farbe: planetenBoden(h) }),
    ufer: '#3fb8a8',
    see: '#2fd0c4',
    wasserFeld: { oben: '#35cfc4', grund: '#1f7f8a', steine: ['#6c5ca6', '#4b4082'], schilf: '#b991f5', seerosen: false },
    huegel: 1.15,
    wald: [
      {
        // Leuchtpilze
        anteil: 0.3,
        groesse: [0.6, 1.5],
        teile: [
          { geo: () => new THREE.CylinderGeometry(0.07, 0.12, 0.75, 6), farben: ['#e8dcf2', '#d8c8ea'], y: 0.37, flach: false },
          { geo: () => verschoben(new THREE.SphereGeometry(0.46, 10, 5, 0, TAU, 0, HALB).scale(1, 0.7, 1), 0, 0, 0), farben: ['#3fd6c8', '#e85fa8', '#8a63d2', '#6fe8d8', '#ff8ad8'], y: 0.7, flach: false, leuchten: '#3a2a66' },
          { geo: () => new THREE.CylinderGeometry(0.4, 0.46, 0.05, 10), farben: ['#f2e8dc'], y: 0.7, flach: false },
        ],
      },
      {
        // Kristallnadeln
        anteil: 0.22,
        groesse: [0.7, 1.8],
        teile: [
          {
            geo: () =>
              eins([
                verschoben(new THREE.ConeGeometry(0.17, 1.6, 5), 0, 0.78, 0),
                verschoben(new THREE.ConeGeometry(0.11, 0.9, 5), 0.2, 0.36, 0.08, 0, -0.4),
                verschoben(new THREE.ConeGeometry(0.1, 0.7, 5), -0.16, 0.28, -0.12, -0.3, 0.4),
              ]),
            farben: ['#b991f5', '#7fe3f0', '#c9a6ff', '#8fd0ff', '#ff9ad8'],
            y: 0,
            leuchten: '#4a3a90',
          },
        ],
      },
      {
        // Tentakelbäume
        anteil: 0.33,
        groesse: [0.7, 1.4],
        teile: [
          { geo: () => new THREE.CylinderGeometry(0.09, 0.16, 0.9, 6), farben: ['#3f6a58', '#4a4082', '#35607a'], y: 0.45, flach: false },
          { geo: () => tentakelKrone(false), farben: ['#56c271', '#3fae7a', '#7fd66a', '#b991f5', '#3fb8a8'], y: 0, flach: false },
          { geo: () => tentakelKrone(true), farben: ['#e8ffb0', '#ffd0f0'], y: 0, flach: false, leuchten: '#8fd040' },
        ],
      },
      {
        // Blasenkorallen
        anteil: 0.15,
        groesse: [0.6, 1.2],
        teile: [
          { geo: () => new THREE.CylinderGeometry(0.05, 0.09, 0.6, 5), farben: ['#d9a79a', '#c98a8a'], y: 0.3, flach: false },
          {
            geo: () => eins([verschoben(new THREE.SphereGeometry(0.27, 8, 6), 0, 0.75, 0), verschoben(new THREE.SphereGeometry(0.18, 7, 5), 0.24, 0.5, 0.1), verschoben(new THREE.SphereGeometry(0.15, 7, 5), -0.2, 0.45, -0.12)]),
            farben: ['#ff7f8a', '#ffb347', '#e85fa8', '#ff9ad0'],
            y: 0,
            flach: false,
          },
        ],
      },
    ],
    waldDichte: 0.7,
    strasse: {
      belag: '#3d4259',
      markierung: null,
      zebra: null,
      bordstein: '#596079',
      // Fahrbahn aus Metallplatten: Fugen, Leuchtstreifen an den Rändern, Mittelstriche, Leuchtring auf Kreuzungen
      extra: (b, f) => {
        const y = 0.053;
        if (f.grad <= 2 && (f.ow || f.ns)) {
          const ow = f.ow;
          for (const s of [-1, 1]) b.teil(quader(ow ? FELD : 0.045, 0.006, ow ? 0.045 : FELD), F.tuerkis, ow ? 0 : s * 0.5, y, ow ? s * 0.5 : 0, { leuchten: F.tuerkis, keinSchatten: true });
          b.teil(quader(ow ? 0.36 : 0.05, 0.005, ow ? 0.05 : 0.36), '#cfd6ea', 0, y, 0, { keinSchatten: true });
          for (const s of [-1, 1]) b.teil(quader(ow ? 0.02 : 0.9, 0.004, ow ? 0.9 : 0.02), '#2c3046', ow ? s * 0.4 : 0, y - 0.001, ow ? 0 : s * 0.4, { keinSchatten: true });
        } else {
          b.teil(torus(0.3, 0.025), F.orange, 0, y, 0, { rx: HALB, leuchten: F.orange, keinSchatten: true });
          b.teil(zylinder(0.12, 0.12, 0.008, 8), F.tuerkis, 0, y, 0, { leuchten: F.tuerkis, keinSchatten: true });
          for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) b.teil(quader(0.14, 0.005, 0.14), '#2c3046', sx * 0.45, y - 0.001, sz * 0.45, { keinSchatten: true });
        }
        if (f.rnd() < 0.3) b.teil(quader(0.12, 0.004, 0.08), '#4a5070', (f.rnd() - 0.5) * 0.7, y - 0.001, (f.rnd() - 0.5) * 0.7, { keinSchatten: true });
      },
    },
    blumen: ['#3fd6c8', '#e85fa8', '#c9a6ff', '#ffd95a'],
  },
  himmel: {
    tag: '#2b2452',
    abend: '#4f2456',
    nacht: '#07061a',
    licht: { obenTag: '#d9dcff', obenNacht: '#5a54a8', bodenTag: '#7a5f9a', bodenNacht: '#241c3a', sonne: '#fff1dc', mond: '#a9a4ff' },
    sterne: 'immer',
    wolken: null,
    voegel: null,
    sicht: 1.35,
    fensterLicht: '#ffd27a',
    glas: '#7fd0e8',
    rauch: '#d8d0ff',
  },
  umland: planetenUmland,
  wetter: 'aus',
  jahreszeiten: false,
};
export default planeten;
