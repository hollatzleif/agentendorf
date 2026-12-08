import * as THREE from 'three';
import type { DekoArt } from '@dorf/shared';
import { Bausatz, canvasTextur, halbkugel, ikosaeder, kasten, kegel, kugel, quader, scheibe, torus, zylinder } from '../bausatz';
import { BODEN, FELD, PLATZ, schachfigur } from '../modelle';
import { bodenFarbe, laubFarben, nadelFarben } from '../jahreszeit';
import type { Bauer, DekoBauer, DorfStil, FigurTeil, FigurTeile, GebaeudeArt, Kostuem } from './typ';
import { drehend, dunkler, fachwerk, fahrzeugAus, fass, felsen, fenster, flamme, grundplatte, kegeldach, kiste, kreisend, pendelnd, pendler, pulsierend, pyramide, rad, ringsum, rundturm, satteldach, schild, tuer, turmUhr, umlandAus, wand, wehend, wippend, zinnen } from './teile';

/**
 * E270 – Mittelalter: das Rathaus ist eine Burg mit Bergfried und Palas, die Uni ein Kloster, die Häuser Fachwerk, Stein
 * und Stroh; der Bürgermeister ein König, die Agenten Ritter, auf dem Kopfsteinpflaster fahren Pferdewagen, Ochsenkarren
 * und die Kutsche des Adels. Rundherum eine Stadtmauer mit Wehrgang, Toren und Wachen, draußen Galgenhügel, Windmühle,
 * Wassermühle, Burgruine, Felder mit Garben und ein Turnierplatz mit Zelten.
 *
 * Leben: Fahnen und Banner wehen, Zunftschilder pendeln, Fackeln flackern, Glocken schwingen, Räder und Mühlen drehen sich,
 * Hühner picken, Katzen schlagen mit dem Schwanz, Tauben kreisen um den Kirchturm, Wachen gehen den Wehrgang ab.
 * Bewegliche Teile haben höchstens zwei Farben und werfen keinen Schatten (jedes kostet je Farbe einen Zeichenaufruf).
 */

const F = {
  stein: '#a9a69c',
  steinHell: '#c4c0b4',
  steinDunkel: '#86837a',
  fuge: '#75726a',
  putz: '#efe3c6',
  putzWarm: '#e6d2a8',
  holz: '#6b4a2c',
  holzDunkel: '#4a3220',
  holzHell: '#a17a4c',
  ziegel: '#a8452f',
  ziegelDunkel: '#8a3a2a',
  schiefer: '#4f5866',
  stroh: '#c9a653',
  pflaster: '#9b958a',
  erde: '#a08560',
  gras: '#7fae52',
  efeu: '#4f7f3a',
  efeuHell: '#6a9a48',
  gold: '#d9a93a',
  rot: '#a82e2e',
  blau: '#2f4f9a',
  gruen: '#3a7a4a',
  lila: '#5a3a8a',
  eisen: '#4a4d52',
  stahl: '#9aa2aa',
  tuch: '#efe7d4',
  dunkel: '#2a2420',
  wasser: '#3d8fc4',
  haut: '#f0c39a',
};
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
/** bewegliche Kleinteile werfen keinen Schatten (spart den zweiten Zeichenaufruf) */
const K = { keinSchatten: true } as const;
/** fester Zufall aus einer Zahl – gleiche Stelle, gleiches Mauerwerk */
function zufall(saat: number) {
  let s = Math.abs(Math.round(saat * 7919 + 13)) % 2147483646 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

// ---- Bausteine: Boden, Mauerwerk, Bewuchs -------------------------------------------------------------------

function platz(b: Bausatz, flaeche = F.gras, fugen = false) {
  grundplatte(b, { rand: F.pflaster, flaeche, kante: F.steinDunkel, ...(fugen ? { fugen: F.steinDunkel, platten: 8 } : {}) });
}
/** Trampelpfad vom Gehsteig zur Tür, mit Trittsteinen */
function pfad(b: Bausatz, z0: number, x = 0, breite = 0.7) {
  const z1 = PLATZ / 2 - 0.3;
  if (z1 <= z0) return;
  b.teil(quader(breite, 0.012, z1 - z0), F.erde, x, BODEN + 0.012, (z0 + z1) / 2, K);
  const r = zufall(z0 * 31 + x * 17 + 3);
  for (let zz = z0 + 0.14; zz < z1 - 0.08; zz += 0.26) b.teil(quader(0.2 + r() * 0.14, 0.022, 0.15 + r() * 0.06), r() < 0.5 ? F.pflaster : F.steinDunkel, x + (r() - 0.5) * (breite - 0.32), BODEN + 0.014, zz, { ry: r() * 0.6 });
}
/** Grasbüschel, auf Wunsch mit Blüte */
function bueschel(b: Bausatz, x: number, z: number, blume?: string, y0 = BODEN) {
  for (let i = 0; i < 3; i++) b.teil(kegel(0.035, 0.17, 4), i % 2 ? F.efeu : F.efeuHell, x + (i - 1) * 0.05, y0 + 0.08, z + (i % 2) * 0.04, { flach: true, rz: (i - 1) * 0.25 });
  if (blume) b.teil(kugel(0.035, 5, 4), blume, x + 0.02, y0 + 0.2, z);
}
/** Wiese beleben: Büschel und Blumen an zufälligen Stellen eines Rechtecks */
function wiese(b: Bausatz, x0: number, z0: number, x1: number, z1: number, n: number, saat = 1) {
  const r = zufall(saat + x0 * 7 + z0 * 3);
  const bunt = [F.rot, F.gold, F.tuch, F.blau];
  for (let i = 0; i < n; i++) bueschel(b, x0 + r() * (x1 - x0), z0 + r() * (z1 - z0), r() < 0.55 ? bunt[Math.floor(r() * bunt.length)] : undefined);
}
/** Einzelne Steine auf einer Mauerfläche (Blick +z, Mitte unten bei x/y0/z) – in Lagen, hell und dunkel */
function steine(b: Bausatz, w: number, h: number, x: number, y0: number, z: number, ry: number, o: { n?: number; saat?: number; hell?: string; dunkel?: string } = {}) {
  const r = zufall((o.saat ?? 1) * 3 + w * 13 + h * 7 + x * 5 + z * 11);
  const n = o.n ?? Math.round(w * h * 2.4);
  b.mit(x, y0, z, ry, () => {
    for (let i = 0; i < n; i++) {
      const sw = 0.16 + r() * 0.17;
      const lage = Math.floor(r() * Math.max(1, Math.floor(h / 0.15)));
      b.teil(quader(sw, 0.11, 0.024), r() < 0.5 ? (o.hell ?? F.steinHell) : (o.dunkel ?? F.steinDunkel), (r() - 0.5) * Math.max(0.01, w - sw), lage * 0.15 + 0.07, 0.004);
    }
  });
}
/** Steine rund um einen Turm */
function rundSteine(b: Bausatz, x: number, z: number, r: number, y0: number, h: number, n: number, saat: number, hell: string = F.stein, dunkel: string = F.steinDunkel) {
  const rd = zufall(saat * 5 + x * 3 + z * 7);
  for (let i = 0; i < n; i++) {
    const a = rd() * TAU;
    const yy = y0 + 0.2 + Math.floor((rd() * (h - 0.5)) / 0.15) * 0.15;
    b.teil(quader(0.17 + rd() * 0.12, 0.11, 0.03), rd() < 0.5 ? hell : dunkel, x + Math.sin(a) * r, yy, z + Math.cos(a) * r, { ry: a });
  }
}
/** Efeu, der eine Wand hinaufklettert (unten breit, oben schmal) */
function efeu(b: Bausatz, x: number, y0: number, z: number, ry: number, w: number, h: number, saat = 1) {
  const r = zufall(saat + x * 11 + z * 17 + h);
  b.mit(x, y0, z, ry, () => {
    const n = Math.round(w * h * 11) + 4;
    for (let i = 0; i < n; i++) {
      const t = r();
      const breit = w * (1 - t * 0.7);
      b.teil(ikosaeder(0.065 + r() * 0.05, 0), r() < 0.55 ? F.efeu : F.efeuHell, (r() - 0.5) * breit + Math.sin(t * 5) * 0.06, t * h, 0.015 + r() * 0.025, { flach: true, sz: 0.45 });
    }
  });
}
/** Schießscharte */
const scharte = (b: Bausatz, x: number, y: number, z: number, ry: number) =>
  b.mit(x, y, z, ry, () => {
    b.teil(quader(0.07, 0.4, 0.03), F.dunkel, 0, 0, 0.012);
    b.teil(quader(0.22, 0.07, 0.03), F.dunkel, 0, 0.03, 0.012);
  });

// ---- Bausteine: Fenster, Schornstein, Schilder ---------------------------------------------------------------

interface FensterB {
  w?: number;
  h?: number;
  rahmen?: string;
  bogen?: boolean;
  /** Fensterläden in dieser Farbe */
  laeden?: string | false;
  /** Blumenkasten statt Fensterbank */
  blumen?: boolean;
}
/** Butzenfenster: Holzrahmen, Bleisprossen, Läden, Blumenkasten */
function butzen(b: Bausatz, x: number, y: number, z: number, ry: number, o: FensterB = {}) {
  const w = o.w ?? 0.3;
  const h = o.h ?? 0.38;
  fenster(b, x, y, z, ry, { w, h, rahmen: o.rahmen ?? F.holzDunkel, bogen: o.bogen, kreuz: true, bank: !o.blumen });
  b.mit(x, y, z, ry, () => {
    for (const s of [-1, 1]) {
      b.teil(quader(0.012, h - 0.04, 0.012), F.eisen, (s * w) / 4, 0, 0.05);
      b.teil(quader(w - 0.04, 0.012, 0.012), F.eisen, 0, (s * h) / 4, 0.05);
    }
    if (o.laeden)
      for (const s of [-1, 1]) {
        const lx = s * (w / 2 + 0.06 + w * 0.24);
        b.teil(quader(w * 0.48, h + 0.05, 0.03), o.laeden, lx, 0, 0.022);
        for (const yy of [-0.3, 0.3]) b.teil(quader(w * 0.48, 0.03, 0.012), F.holzDunkel, lx, yy * h, 0.04);
      }
    if (o.blumen) {
      b.teil(quader(w + 0.16, 0.09, 0.12), F.holz, 0, -h / 2 - 0.09, 0.08);
      const bunt = [F.rot, F.gold, F.tuch];
      for (let i = 0; i < 4; i++) {
        const fx = -w / 2 + 0.02 + (i * (w - 0.04)) / 3;
        b.teil(ikosaeder(0.055, 0), i % 2 ? F.efeu : F.efeuHell, fx, -h / 2 - 0.02, 0.09, { flach: true });
        b.teil(kugel(0.03, 5, 4), bunt[(i + Math.round(x * 10 + 50)) % 3]!, fx + 0.02, -h / 2 + 0.035, 0.1 + (i % 2) * 0.02);
      }
    }
  });
}
/** Gotisches Fenster: Spitzbogen-Anmutung, Mittelpfosten, Sohlbank */
function gotik(b: Bausatz, x: number, y: number, z: number, ry: number, w = 0.26, h = 0.55) {
  fenster(b, x, y, z, ry, { w, h, rahmen: F.steinDunkel, bogen: true });
  b.mit(x, y, z, ry, () => {
    b.teil(quader(0.025, h + w * 0.4, 0.03), F.steinDunkel, 0, w * 0.2, 0.045);
    b.teil(quader(w + 0.16, 0.05, 0.1), F.steinDunkel, 0, -h / 2 - 0.06, 0.04);
    b.teil(quader(0.07, 0.07, 0.05), F.steinDunkel, 0, h / 2 + w / 2 + 0.07, 0.03, { rz: Math.PI / 4 });
  });
}
/** Gemauerter Schornstein mit Kappe; gibt den Rauchpunkt zurück */
function schlot(b: Bausatz, x: number, y: number, z: number, h = 0.7) {
  b.teil(kasten(0.3, h, 0.3, 0.03), F.steinDunkel, x, y + h / 2, z);
  const r = zufall(x * 9 + z * 5 + h);
  for (let i = 0; i < 5; i++) b.teil(quader(0.13, 0.08, 0.024), F.stein, x + (r() - 0.5) * 0.14, y + h * (0.25 + 0.14 * i), z + 0.142);
  for (let i = 0; i < 4; i++) b.teil(quader(0.024, 0.08, 0.13), F.stein, x + 0.142, y + h * (0.3 + 0.16 * i), z + (r() - 0.5) * 0.14);
  b.teil(kasten(0.38, 0.07, 0.38, 0.02), F.stein, x, y + h, z);
  for (const s of [-1, 1]) b.teil(zylinder(0.055, 0.065, 0.14, 6), F.ziegelDunkel, x + s * 0.08, y + h + 0.1, z);
  return V(x, y + h + 0.22, z);
}
/** Zunftschild am schmiedeeisernen Ausleger (ragt nach +z) – pendelt im Wind, Schrift nach beiden Seiten */
function aushang(b: Bausatz, text: string, x: number, y: number, z: number, o: { farbe?: string; w?: number; zeichen?: (u: Bausatz) => void } = {}) {
  const w = o.w ?? 0.56;
  b.teil(quader(0.035, 0.035, 0.66), F.eisen, x, y + 0.2, z + 0.33);
  b.teil(quader(0.028, 0.028, 0.44), F.eisen, x, y + 0.05, z + 0.17, { rx: -0.72 });
  b.teil(torus(0.06, 0.014), F.eisen, x, y + 0.27, z + 0.5, { ry: Math.PI / 2 });
  b.teil(kugel(0.035, 6, 5), F.gold, x, y + 0.2, z + 0.68, { metall: true });
  pendelnd(
    b,
    x,
    y + 0.19,
    z + 0.38,
    (u) => {
      for (const s of [-1, 1]) u.teil(quader(0.012, 0.1, 0.012), F.eisen, 0, -0.05, s * (w / 2 - 0.08), K);
      schild(u, text, 0.004, -0.25, 0, Math.PI / 2, w, 0.28, { grund: o.farbe ?? F.holzHell, schrift: '#2a1c10', rahmen: F.holzDunkel });
      schild(u, text, -0.004, -0.25, 0, -Math.PI / 2, w, 0.28, { grund: o.farbe ?? F.holzHell, schrift: '#2a1c10', rahmen: F.holzDunkel });
      o.zeichen?.(u);
    },
    { achse: 'z', winkel: 0.1, tempo: 1.5 },
  );
}
/** Fackelhalter an der Wand (ragt nach +z) */
function wandfackel(b: Bausatz, x: number, y: number, z: number, ry = 0) {
  b.mit(x, y, z, ry, () => {
    b.teil(quader(0.03, 0.03, 0.2), F.eisen, 0, 0.1, 0.1);
    b.teil(zylinder(0.03, 0.02, 0.26, 6), F.holzDunkel, 0, 0.16, 0.19, { rx: 0.25 });
    b.teil(zylinder(0.06, 0.035, 0.08, 6), F.eisen, 0, 0.3, 0.22);
    flamme(b, 0, 0.33, 0.22, { s: 0.75, licht: 1.4 });
  });
}
/** Feuerkorb auf einem Dreibein */
function feuerkorb(b: Bausatz, x: number, y: number, z: number, h = 0.9) {
  b.mit(x, y, z, 0, () => {
    for (let i = 0; i < 3; i++) b.teil(quader(0.03, h, 0.03), F.eisen, Math.sin((i * TAU) / 3) * 0.1, h / 2, Math.cos((i * TAU) / 3) * 0.1, { rz: -Math.sin((i * TAU) / 3) * 0.2, rx: Math.cos((i * TAU) / 3) * 0.2 });
    b.teil(zylinder(0.13, 0.08, 0.14, 8), F.eisen, 0, h + 0.03, 0);
    for (let i = 0; i < 3; i++) b.teil(zylinder(0.025, 0.025, 0.2, 5), F.holzDunkel, Math.sin(i * 2.1) * 0.04, h + 0.1, Math.cos(i * 2.1) * 0.04, { rz: 1.2, ry: i * 2.1 });
    flamme(b, 0, h + 0.1, 0, { s: 1.1 });
  });
}

// ---- Bausteine: Tuch im Wind ---------------------------------------------------------------------------------

/** Fahne am Mast (Mast steht bei x/z, Tuch weht nach +x): drei Bahnen, damit sie schon in Ruhe fällt */
function fahne(b: Bausatz, x: number, y: number, z: number, farbe: string, o: { w?: number; h?: number; ry?: number; zweit?: string } = {}) {
  const w = o.w ?? 0.5;
  const h = o.h ?? 0.3;
  b.lebendig(
    x,
    y,
    z,
    (f) => {
      f.teil(quader(w * 0.36, h, 0.014), farbe, w * 0.18, 0, 0, K);
      f.teil(quader(w * 0.36, h * 0.94, 0.014), o.zweit ?? farbe, w * 0.5, -0.012, 0.022, { ry: -0.28, ...K });
      f.teil(quader(w * 0.34, h * 0.86, 0.014), farbe, w * 0.82, -0.026, 0.006, { ry: 0.3, ...K });
    },
    (obj, t) => {
      obj.rotation.y = Math.sin(t * 2.1) * 0.38 + Math.sin(t * 5.3) * 0.09;
      obj.rotation.z = Math.sin(t * 1.3) * 0.06 - 0.03;
    },
    o.ry ?? 0,
  );
}
/** Banner an einer Wand: Stange, Tuch mit Schwalbenschwanz und goldenem Zeichen – weht um die Stange */
function banner(b: Bausatz, x: number, y: number, z: number, ry: number, farbe: string, h = 0.9, w = 0.36) {
  b.mit(x, y, z, ry, () => {
    b.teil(quader(w + 0.1, 0.04, 0.04), F.holzDunkel, 0, 0, 0.05);
    for (const s of [-1, 1]) b.teil(kugel(0.03, 6, 4), F.gold, s * (w / 2 + 0.06), 0, 0.05, { metall: true });
    wehend(
      b,
      0,
      0,
      0.05,
      (f) => {
        f.teil(quader(w, h, 0.015), farbe, 0, -h / 2, 0, K);
        for (const s of [-1, 1]) f.teil(pyramide(w / 2, 0.16), farbe, (s * w) / 4, -h - 0.08, 0, { rz: Math.PI, sz: 0.06, ...K });
        f.teil(zylinder(0.075, 0.075, 0.02, 8), F.gold, 0, -h * 0.38, 0.006, { rx: Math.PI / 2, ...K });
        f.teil(quader(w, 0.035, 0.02), F.gold, 0, -h * 0.82, 0, K);
        f.teil(quader(w, 0.035, 0.02), F.gold, 0, -0.06, 0, K);
      },
      { staerke: 0.09, tempo: 1.5 },
    );
  });
}
/** Wetterhahn aus Messing – dreht sich mit dem Wind */
function wetterhahn(b: Bausatz, x: number, y: number, z: number) {
  b.teil(zylinder(0.015, 0.015, 0.46, 5), F.eisen, x, y + 0.23, z);
  b.teil(kugel(0.045, 6, 5), F.gold, x, y + 0.14, z, { metall: true });
  b.lebendig(
    x,
    y + 0.4,
    z,
    (f) => {
      const g = { metall: true, ...K };
      f.teil(quader(0.42, 0.02, 0.02), F.gold, 0, 0, 0, g);
      f.teil(kegel(0.04, 0.1, 4), F.gold, 0.25, 0, 0, { rz: -Math.PI / 2, ...g });
      f.teil(quader(0.07, 0.07, 0.02), F.gold, -0.2, 0, 0, { rz: Math.PI / 4, ...g });
      f.teil(kasten(0.17, 0.1, 0.022, 0.008), F.gold, -0.01, 0.1, 0, g);
      f.teil(quader(0.1, 0.13, 0.02), F.gold, -0.12, 0.16, 0, { rz: 0.5, ...g });
      f.teil(quader(0.05, 0.1, 0.02), F.gold, 0.07, 0.17, 0, g);
      f.teil(kegel(0.02, 0.05, 4), F.gold, 0.12, 0.2, 0, { rz: -Math.PI / 2, ...g });
      f.teil(quader(0.04, 0.03, 0.02), F.gold, 0.07, 0.24, 0, g);
    },
    (obj, t) => void (obj.rotation.y = Math.sin(t * 0.33) * 1.0 + Math.sin(t * 1.7) * 0.12),
  );
}
/** Wäscheleine zwischen zwei Pfählen (entlang lokal x) – die Wäsche flattert */
function waescheleine(b: Bausatz, x: number, y0: number, z: number, ry: number, lang = 1.3, farben = [F.tuch, F.rot]) {
  b.mit(x, y0, z, ry, () => {
    for (const s of [-1, 1]) b.teil(quader(0.045, 1.0, 0.045), F.holzDunkel, (s * lang) / 2, 0.5, 0);
    b.teil(quader(lang, 0.012, 0.012), F.tuch, 0, 0.96, 0);
    wehend(
      b,
      0,
      0.96,
      0,
      (f) => {
        const n = Math.max(3, Math.round(lang / 0.32));
        for (let i = 0; i < n; i++) {
          const lx = -lang / 2 + 0.2 + (i * (lang - 0.4)) / (n - 1);
          const hh = 0.26 + ((i * 7) % 3) * 0.07;
          f.teil(quader(0.2, hh, 0.012), farben[i % farben.length]!, lx, -hh / 2, 0, K);
        }
      },
      { staerke: 0.22, tempo: 2.1 },
    );
  });
}

// ---- Bausteine: Tiere (billig: ein bis zwei Farben je bewegtem Teil) ------------------------------------------

/** Huhn, das pickt und sich umsieht (Nase +x) */
function huhn(b: Bausatz, x: number, z: number, ry = 0, farbe: string = F.tuch, y0 = BODEN) {
  b.lebendig(
    x,
    y0,
    z,
    (u) => {
      u.teil(kugel(0.075, 7, 5), farbe, 0, 0.115, 0, { sx: 1.25, ...K });
      u.teil(kugel(0.045, 6, 5), farbe, 0.085, 0.19, 0, K);
      u.teil(kegel(0.045, 0.1, 5), farbe, -0.1, 0.155, 0, { rz: 1.0, ...K });
      u.teil(kegel(0.018, 0.05, 4), F.rot, 0.14, 0.185, 0, { rz: -Math.PI / 2, ...K });
      u.teil(quader(0.04, 0.03, 0.012), F.rot, 0.085, 0.24, 0, K);
      for (const q of [-1, 1]) u.teil(quader(0.012, 0.09, 0.012), F.rot, 0, 0.04, q * 0.03, K);
    },
    (obj, t) => {
      const takt = t % 3.6;
      obj.rotation.z = takt < 1.1 ? -Math.abs(Math.sin(takt * 11)) * 0.6 : Math.sin(t * 3) * 0.04;
      obj.rotation.y = Math.sin(t * 0.37) * 0.8;
    },
    ry,
  );
}
/** Sitzender Vogel (Taube, Rabe, Möwe): ruckt mit dem Kopf, trippelt */
function vogelSitz(b: Bausatz, x: number, y: number, z: number, farbe: string, ry = 0, s = 1) {
  b.lebendig(
    x,
    y,
    z,
    (u) => {
      u.teil(kugel(0.055 * s, 6, 5), farbe, 0, 0.06 * s, 0, { sx: 1.4, ...K });
      u.teil(kugel(0.035 * s, 6, 5), farbe, 0.065 * s, 0.115 * s, 0, K);
      u.teil(kegel(0.014 * s, 0.05 * s, 4), farbe, 0.11 * s, 0.11 * s, 0, { rz: -Math.PI / 2, ...K });
      u.teil(kegel(0.03 * s, 0.1 * s, 4), farbe, -0.1 * s, 0.07 * s, 0, { rz: 1.2, ...K });
    },
    (obj, t) => {
      const takt = t % 5;
      obj.rotation.z = takt < 0.8 ? -Math.abs(Math.sin(takt * 12)) * 0.5 : 0;
      obj.rotation.y = Math.round(Math.sin(t * 0.7) * 2) * 0.4;
    },
    ry,
  );
}
/** Vogel, der um einen Punkt kreist und mit den Flügeln schlägt */
function vogelKreis(b: Bausatz, x: number, y: number, z: number, r: number, farbe: string, o: { tempo?: number; s?: number; hub?: number } = {}) {
  const s = o.s ?? 1;
  kreisend(
    b,
    x,
    y,
    z,
    r,
    (u) => {
      u.teil(kugel(0.045 * s, 6, 5), farbe, 0, 0, 0, { sx: 1.8, ...K });
      u.teil(kegel(0.025 * s, 0.07 * s, 4), farbe, -0.1 * s, 0.005, 0, { rz: Math.PI / 2, ...K });
      u.lebendig(
        0,
        0.01 * s,
        0,
        (w) => {
          w.teil(quader(0.075 * s, 0.01, 0.34 * s), farbe, -0.005, 0, 0, K);
        },
        (obj, t) => {
          const k = Math.sin(t * 9);
          obj.scale.z = 0.55 + 0.45 * Math.abs(k);
          obj.position.y = k * 0.012 * s;
        },
      );
    },
    { tempo: o.tempo ?? 0.7, hub: o.hub ?? 0.15, neigung: 0.12 },
  );
}
/** Sitzende Katze – der Schwanz schlägt */
function katze(b: Bausatz, x: number, y: number, z: number, ry = 0, farbe: string = F.eisen) {
  b.mit(x, y, z, ry, () => {
    b.teil(kugel(0.085, 8, 6), farbe, 0, 0.09, 0, { sy: 1.2 });
    b.teil(kugel(0.062, 8, 6), farbe, 0.05, 0.225, 0);
    for (const q of [-1, 1]) {
      b.teil(kegel(0.024, 0.055, 4), farbe, 0.05, 0.295, q * 0.036);
      b.teil(kugel(0.011, 4, 3), F.gold, 0.103, 0.235, q * 0.025);
      b.teil(quader(0.03, 0.1, 0.03), farbe, 0.06, 0.05, q * 0.035);
    }
    b.lebendig(-0.07, 0.03, 0, (u) => void u.teil(zylinder(0.012, 0.02, 0.22, 5), farbe, -0.08, 0.05, 0, { rz: 1.0, ...K }), (obj, t) => void (obj.rotation.y = Math.sin(t * 1.6) * 0.7 + Math.sin(t * 3.7) * 0.2));
  });
}
/** Hund – wedelt mit dem Schwanz (Nase +x) */
function hund(b: Bausatz, x: number, y: number, z: number, ry = 0, farbe: string = F.holzHell) {
  b.mit(x, y, z, ry, () => {
    for (const [bx, bz] of [[-0.09, -0.04], [-0.09, 0.04], [0.09, -0.04], [0.09, 0.04]] as const) b.teil(quader(0.035, 0.13, 0.035), farbe, bx, 0.065, bz);
    b.teil(kasten(0.28, 0.12, 0.12, 0.04), farbe, 0, 0.18, 0);
    b.teil(kugel(0.065, 8, 6), farbe, 0.17, 0.27, 0);
    b.teil(kasten(0.09, 0.05, 0.06, 0.015), farbe, 0.24, 0.255, 0);
    b.teil(kugel(0.016, 5, 4), F.dunkel, 0.285, 0.265, 0);
    for (const q of [-1, 1]) {
      b.teil(kasten(0.03, 0.08, 0.05, 0.01), F.holzDunkel, 0.15, 0.275, q * 0.06, { rx: q * 0.3 });
      b.teil(kugel(0.01, 4, 3), F.dunkel, 0.215, 0.29, q * 0.035);
    }
    b.lebendig(-0.14, 0.22, 0, (u) => void u.teil(zylinder(0.012, 0.02, 0.15, 5), farbe, -0.02, 0.07, 0, { rz: 0.35, ...K }), (obj, t) => void (obj.rotation.x = Math.sin(t * 13) * 0.6));
  });
}
/** Schwein – wühlt mit der Schnauze (Nase +x) */
function schwein(b: Bausatz, x: number, y: number, z: number, ry = 0) {
  const rosa = '#dba59a';
  b.mit(x, y, z, ry, () => {
    for (const [bx, bz] of [[-0.1, -0.05], [-0.1, 0.05], [0.1, -0.05], [0.1, 0.05]] as const) b.teil(quader(0.04, 0.08, 0.04), rosa, bx, 0.04, bz);
    b.teil(kasten(0.34, 0.19, 0.2, 0.08), rosa, 0, 0.17, 0);
    b.teil(torus(0.022, 0.008), rosa, -0.19, 0.2, 0);
    b.lebendig(
      0.16,
      0.19,
      0,
      (u) => {
        u.teil(kugel(0.08, 7, 5), rosa, 0.05, 0, 0, K);
        u.teil(zylinder(0.03, 0.03, 0.04, 6), rosa, 0.135, -0.01, 0, { rz: Math.PI / 2, ...K });
        for (const q of [-1, 1]) u.teil(kegel(0.03, 0.06, 4), rosa, 0.03, 0.07, q * 0.05, { rx: q * 0.5, ...K });
      },
      (obj, t) => {
        const takt = t % 6;
        const unten = takt < 4 ? 1 : 0.5 + 0.5 * Math.cos(((takt - 4) / 2) * TAU);
        obj.rotation.z = -0.7 * unten + Math.sin(t * 9) * 0.05 * unten;
      },
    );
  });
}
/** Schaf – grast (Nase +x); Wolle hell, Kopf und Beine dunkel */
function schaf(b: Bausatz, x: number, y: number, z: number, ry = 0, s = 1) {
  b.mit(
    x,
    y,
    z,
    ry,
    () => {
      for (const [bx, bz] of [[-0.09, -0.05], [-0.09, 0.05], [0.09, -0.05], [0.09, 0.05]] as const) b.teil(quader(0.03, 0.14, 0.03), F.dunkel, bx, 0.07, bz);
      b.teil(kugel(0.12, 7, 5), F.tuch, 0, 0.23, 0, { sx: 1.35 });
      for (const [px, pz] of [[-0.08, 0.06], [0.07, -0.06], [0, 0.08], [-0.03, -0.08]] as const) b.teil(kugel(0.06, 5, 4), F.tuch, px, 0.31, pz);
      b.lebendig(
        0.15,
        0.24,
        0,
        (u) => {
          u.teil(kugel(0.055, 6, 5), F.dunkel, 0.05, 0.01, 0, { sx: 1.2, ...K });
          for (const q of [-1, 1]) u.teil(quader(0.02, 0.02, 0.05), F.dunkel, 0.03, 0.04, q * 0.06, K);
        },
        (obj, t) => {
          const takt = t % 7;
          const unten = takt < 4.5 ? 1 : 0.5 + 0.5 * Math.cos(((takt - 4.5) / 2.5) * TAU);
          obj.rotation.z = -0.9 * unten + Math.sin(t * 8) * 0.04 * unten;
        },
      );
    },
    s,
  );
}
/** Pferd oder Ochse in Fahrtrichtung +x (Hufe bei y = 0); lauf > 0: die Beine schwingen im Takt */
function ross(b: Bausatz, x: number, z: number, farbe: string, o: { s?: number; ry?: number; maehne?: string; sattel?: string; decke?: string; lauf?: number; ochse?: boolean } = {}) {
  const lang = o.ochse ? 0.6 : 0.56;
  const hoch = o.ochse ? 0.34 : 0.44;
  const breit = o.ochse ? 0.3 : 0.24;
  const dk = o.maehne ?? dunkler(farbe, 0.16);
  const lauf = o.lauf ?? 0;
  b.mit(
    x,
    0,
    z,
    o.ry ?? 0,
    () => {
      const beine: [number, number, number][] = [
        [-lang / 2 + 0.07, -0.08, 0],
        [-lang / 2 + 0.07, 0.08, 1],
        [lang / 2 - 0.07, -0.08, 1],
        [lang / 2 - 0.07, 0.08, 0],
      ];
      for (const [bx, bz, ph] of beine) {
        if (lauf)
          b.lebendig(bx, hoch, bz, (u) => void u.teil(quader(0.055, hoch, 0.055), farbe, 0, -hoch / 2, 0, K), (obj, t) => void (obj.rotation.z = Math.sin(t * lauf + ph * Math.PI) * 0.55));
        else {
          b.teil(quader(0.055, hoch, 0.055), farbe, bx, hoch / 2, bz);
          b.teil(quader(0.065, 0.05, 0.065), dk, bx, 0.025, bz);
        }
      }
      b.teil(kasten(lang, 0.24, breit, 0.08), farbe, 0, hoch + 0.1, 0);
      if (o.ochse) {
        b.teil(quader(0.12, 0.26, 0.14), farbe, lang / 2 + 0.02, hoch + 0.14, 0, { rz: -1.1 });
        b.teil(kasten(0.22, 0.15, 0.17, 0.04), farbe, lang / 2 + 0.17, hoch + 0.13, 0);
        b.teil(kasten(0.06, 0.08, 0.13, 0.02), dk, lang / 2 + 0.29, hoch + 0.1, 0);
        for (const q of [-1, 1]) {
          b.teil(kegel(0.025, 0.15, 5), F.tuch, lang / 2 + 0.13, hoch + 0.26, q * 0.11, { rx: q * 0.9 });
          b.teil(kugel(0.014, 4, 3), F.dunkel, lang / 2 + 0.25, hoch + 0.17, q * 0.07);
        }
        b.teil(quader(0.07, 0.07, 0.4), F.holz, lang / 2 - 0.06, hoch + 0.25, 0);
      } else {
        b.teil(quader(0.1, 0.3, 0.12), farbe, lang / 2 - 0.02, hoch + 0.26, 0, { rz: -0.55 });
        b.teil(kasten(0.24, 0.12, 0.13, 0.03), farbe, lang / 2 + 0.12, hoch + 0.4, 0);
        b.teil(kasten(0.07, 0.09, 0.11, 0.02), dk, lang / 2 + 0.23, hoch + 0.385, 0);
        for (const q of [-1, 1]) {
          b.teil(kegel(0.025, 0.08, 4), farbe, lang / 2 + 0.04, hoch + 0.5, q * 0.045);
          b.teil(kugel(0.014, 4, 3), F.dunkel, lang / 2 + 0.15, hoch + 0.43, q * 0.062);
        }
        b.teil(quader(0.05, 0.28, 0.045), dk, lang / 2 - 0.1, hoch + 0.32, 0, { rz: -0.55 });
        b.teil(quader(0.03, 0.07, 0.05), dk, lang / 2 + 0.06, hoch + 0.49, 0);
        // Zaumzeug
        b.teil(quader(0.02, 0.13, 0.14), F.holzDunkel, lang / 2 + 0.16, hoch + 0.4, 0);
      }
      b.teil(quader(0.04, 0.26, 0.04), dk, -lang / 2 - 0.02, hoch + 0.03, 0, { rz: 0.45 });
      if (o.decke) {
        b.teil(kasten(0.34, 0.2, breit + 0.025, 0.03), o.decke, -0.02, hoch + 0.11, 0);
        b.teil(quader(0.34, 0.03, breit + 0.03), F.gold, -0.02, hoch + 0.02, 0);
      }
      if (o.sattel) {
        b.teil(kasten(0.2, 0.05, breit + 0.02, 0.02), o.sattel, 0, hoch + 0.24, 0);
        b.teil(quader(0.04, 0.06, breit - 0.04), o.sattel, -0.09, hoch + 0.28, 0);
      }
    },
    o.s ?? 1,
  );
}
/** kleine Wache mit Eisenhut und Hellebarde (Nase +x, Füße bei y = 0) – für den Wehrgang */
function wachfigur(f: Bausatz, rock: string = F.rot, s = 1) {
  f.mit(
    0,
    0,
    0,
    0,
    () => {
      for (const q of [-1, 1]) f.teil(quader(0.07, 0.26, 0.07), F.stahl, 0, 0.13, q * 0.055, K);
      f.teil(kasten(0.17, 0.28, 0.22, 0.04), rock, 0, 0.39, 0, K);
      f.teil(quader(0.012, 0.2, 0.06), F.stahl, 0.09, 0.4, 0, K);
      f.teil(kugel(0.1, 8, 6), F.haut, 0, 0.62, 0, K);
      f.teil(halbkugel(0.105, 8), F.stahl, 0, 0.65, 0, K);
      f.teil(zylinder(0.15, 0.16, 0.02, 10), F.stahl, 0, 0.655, 0, K);
      for (const q of [-1, 1]) f.teil(quader(0.06, 0.22, 0.06), rock, 0, 0.42, q * 0.14, K);
      f.teil(zylinder(0.012, 0.012, 1.0, 5), F.stahl, 0.07, 0.5, 0.16, K);
      f.teil(kegel(0.03, 0.14, 4), F.stahl, 0.07, 1.06, 0.16, K);
      f.teil(quader(0.1, 0.07, 0.012), F.stahl, 0.11, 0.93, 0.16, K);
    },
    s,
  );
}

// ---- Bausteine: Hausrat --------------------------------------------------------------------------------------

function sack(b: Bausatz, x: number, y: number, z: number, s = 1, farbe: string = F.tuch) {
  b.teil(kugel(0.15 * s, 7, 5), farbe, x, y + 0.13 * s, z, { sy: 0.9 });
  b.teil(kegel(0.05 * s, 0.09 * s, 5), farbe, x, y + 0.29 * s, z, { rz: Math.PI });
}
function korb(b: Bausatz, x: number, y: number, z: number, inhalt: string[], s = 1) {
  b.teil(zylinder(0.14 * s, 0.1 * s, 0.14 * s, 8), F.holzHell, x, y + 0.07 * s, z);
  b.teil(torus(0.14 * s, 0.015 * s), F.holz, x, y + 0.14 * s, z, { rx: Math.PI / 2 });
  inhalt.forEach((f, i) => b.teil(kugel(0.05 * s, 5, 4), f, x + Math.sin(i * 2.1) * 0.06 * s, y + 0.16 * s, z + Math.cos(i * 2.1) * 0.06 * s));
}
function heu(b: Bausatz, x: number, y: number, z: number, s = 1) {
  b.teil(kegel(0.34 * s, 0.5 * s, 8), F.stroh, x, y + 0.25 * s, z, { flach: true });
  b.teil(kegel(0.2 * s, 0.26 * s, 6), F.stroh, x + 0.25 * s, y + 0.13 * s, z + 0.12 * s, { flach: true });
}
function holzstoss(b: Bausatz, x: number, y: number, z: number, ry = 0, lagen = 3) {
  b.mit(x, y, z, ry, () => {
    for (let r = 0; r < lagen; r++) for (let i = 0; i < lagen + 1 - r; i++) b.teil(zylinder(0.07, 0.07, 0.5, 6), (r + i) % 2 ? F.holzHell : F.holz, -0.07 * (lagen - r) + i * 0.14, 0.07 + r * 0.125, 0, { rx: Math.PI / 2 });
  });
}
/** Tisch mit zwei Bänken und Krügen */
function tischBank(b: Bausatz, x: number, y: number, z: number, ry = 0) {
  b.mit(x, y, z, ry, () => {
    b.teil(kasten(0.95, 0.05, 0.42, 0.01), F.holzHell, 0, 0.42, 0);
    for (const s of [-1, 1]) {
      b.teil(quader(0.06, 0.4, 0.36), F.holz, s * 0.36, 0.2, 0);
      b.teil(kasten(0.95, 0.045, 0.16, 0.01), F.holz, 0, 0.24, s * 0.38);
      for (const q of [-1, 1]) b.teil(quader(0.05, 0.22, 0.14), F.holzDunkel, q * 0.36, 0.11, s * 0.38);
    }
    for (const [mx, mz] of [[-0.25, -0.06], [0.12, 0.08], [0.3, -0.08]] as const) {
      b.teil(zylinder(0.045, 0.04, 0.1, 7), F.holzHell, mx, 0.5, mz);
      b.teil(zylinder(0.046, 0.046, 0.02, 7), F.tuch, mx, 0.555, mz);
    }
  });
}
/** Zweirädriger Handkarren (Deichsel nach +x) */
function karren(b: Bausatz, x: number, y: number, z: number, ry: number, ladung: 'heu' | 'saecke' | 'faesser' | 'kuerbis' | 'leer' = 'leer') {
  b.mit(x, y, z, ry, () => {
    b.teil(kasten(0.66, 0.05, 0.44, 0.01), F.holz, 0, 0.24, 0);
    for (const s of [-1, 1]) {
      b.teil(quader(0.66, 0.14, 0.03), F.holzHell, 0, 0.33, s * 0.21);
      rad(b, 0, 0.17, s * 0.25, 0.17, F.holzDunkel, { speichen: 4 });
      b.teil(quader(0.5, 0.03, 0.03), F.holzDunkel, 0.55, 0.2, s * 0.16, { rz: -0.22 });
    }
    b.teil(quader(0.03, 0.14, 0.44), F.holzHell, -0.32, 0.33, 0);
    b.teil(quader(0.04, 0.22, 0.04), F.holzDunkel, 0.3, 0.11, 0);
    if (ladung === 'heu') heu(b, -0.03, 0.26, 0, 0.9);
    if (ladung === 'saecke') {
      sack(b, -0.14, 0.26, 0.04, 0.85);
      sack(b, 0.14, 0.26, -0.03, 0.8, F.putzWarm);
    }
    if (ladung === 'faesser') {
      fass(b, -0.14, 0.26, 0, 0.75);
      fass(b, 0.16, 0.26, 0.03, 0.7);
    }
    if (ladung === 'kuerbis') for (const [kx, kz, f] of [[-0.15, 0.05, F.gold], [0.1, -0.05, '#d9702a'], [0.02, 0.1, '#d9702a']] as const) b.teil(kugel(0.1, 7, 5), f, kx, 0.34, kz, { sy: 0.8 });
  });
}

// ---- Fachwerkhaus --------------------------------------------------------------------------------------------

interface HausOpt {
  /** Breite (entlang der Straße) und Tiefe des Erdgeschosses */
  bw: number;
  bt: number;
  x?: number;
  z?: number;
  y0?: number;
  /** Höhe Erdgeschoss und Obergeschoss (Fachwerk, kragt vor); h2 = 0 → eingeschossig */
  h1?: number;
  h2?: number;
  /** Giebel zur Straße (First läuft nach hinten) */
  giebel?: boolean;
  unten?: string;
  putz?: string;
  dach?: string;
  dachH?: number;
  tuer?: string | false;
  tuerX?: number;
  fensterUnten?: number[];
  laeden?: string | false;
  blumen?: boolean;
  gaube?: boolean;
  /** x-Stelle an der Front, an der Efeu hochwächst */
  efeu?: number;
  hahn?: boolean;
  /** Deko-Häuschen: ohne Mauersteine, Sprossen und Kleinkram */
  schlicht?: boolean;
  saat?: number;
}
/** Fachwerkhaus: steinernes Erdgeschoss mit einzelnen Steinen, vorkragendes Obergeschoss mit Balkenköpfen, Butzenfenster mit Läden, Schindeldach */
function fwHaus(b: Bausatz, o: HausOpt) {
  const h1 = o.h1 ?? 1.0;
  const h2 = o.h2 ?? 0.95;
  const putz = o.putz ?? F.putz;
  const dach = o.dach ?? F.ziegel;
  const unten = o.unten ?? F.stein;
  const y0 = o.y0 ?? BODEN;
  const kr = h2 ? 0.18 : 0;
  const BW = o.bw + kr;
  const BT = o.bt + kr;
  const firstL = o.giebel ? BT : BW;
  const quer = o.giebel ? BW : BT;
  const dachH = o.dachH ?? Math.min(1.35, quer * 0.55);
  const yo = y0 + h1 + 0.06;
  const oben = y0 + h1 + (h2 ? h2 + 0.06 : 0);
  const saat = o.saat ?? 1;
  const laeden = o.laeden === undefined ? F.gruen : o.laeden;
  let rauch = V(0, 0, 0);
  b.mit(o.x ?? 0, 0, o.z ?? 0, 0, () => {
    // Erdgeschoss
    wand(b, o.bw, h1, o.bt, unten, { sockel: F.steinDunkel, y0 });
    if (unten === F.stein && !o.schlicht) {
      steine(b, o.bw - 0.1, h1 - 0.25, 0, y0 + 0.2, o.bt / 2, 0, { saat });
      for (const s of [-1, 1]) steine(b, o.bt - 0.1, h1 - 0.25, (s * o.bw) / 2, y0 + 0.2, 0, (s * Math.PI) / 2, { saat: saat + s, n: Math.round(o.bt * 1.6) });
    }
    if (unten !== F.stein) {
      // Ständer an den Ecken, Schwelle und Rähm
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(quader(0.09, h1, 0.09), F.holz, sx * (o.bw / 2 - 0.02), y0 + h1 / 2, sz * (o.bt / 2 - 0.02));
      for (const sz of [-1, 1]) b.teil(quader(o.bw + 0.02, 0.08, 0.05), F.holz, 0, y0 + h1 - 0.05, sz * (o.bt / 2 + 0.005));
      for (const sx of [-1, 1]) b.teil(quader(0.05, 0.08, o.bt + 0.02), F.holz, sx * (o.bw / 2 + 0.005), y0 + h1 - 0.05, 0);
    }
    if (h2) {
      b.teil(kasten(BW + 0.04, 0.1, BT + 0.04, 0.02), F.holzDunkel, 0, y0 + h1 + 0.02, 0);
      if (!o.schlicht) {
        const nk = Math.max(3, Math.round(BW / 0.38));
        for (let i = 0; i <= nk; i++) b.teil(quader(0.07, 0.08, 0.12), F.holz, -BW / 2 + 0.08 + (i * (BW - 0.16)) / nk, y0 + h1 - 0.04, BT / 2 - 0.03);
      }
      wand(b, BW, h2, BT, putz, { y0: yo, r: 0.03 });
      fachwerk(b, BW, h2, yo, BT / 2, 0, F.holz);
      fachwerk(b, BW, h2, yo, -BT / 2, Math.PI, F.holz);
      fachwerk(b, BT, h2, yo, 0, Math.PI / 2, F.holz, { x: BW / 2 });
      fachwerk(b, BT, h2, yo, 0, -Math.PI / 2, F.holz, { x: -BW / 2 });
      const n = Math.max(2, Math.round(BW / 0.9));
      for (let i = 0; i < n; i++) {
        const fx = -BW / 2 + ((i + 0.5) * BW) / n;
        if (o.schlicht) fenster(b, fx, yo + h2 * 0.5, BT / 2 + 0.02, 0, { w: 0.26, h: 0.34, rahmen: F.holzDunkel, kreuz: true });
        else butzen(b, fx, yo + h2 * 0.52, BT / 2 + 0.02, 0, { w: 0.24, h: 0.34, laeden: n <= 3 ? laeden : false, blumen: !!o.blumen && i % 2 === 0 });
        fenster(b, fx, yo + h2 * 0.5, -BT / 2 - 0.02, Math.PI, { w: 0.26, h: 0.34, rahmen: F.holzDunkel, kreuz: true });
      }
      for (const s of [-1, 1]) fenster(b, s * (BW / 2 + 0.02), yo + h2 * 0.5, 0, (s * Math.PI) / 2, { w: 0.26, h: 0.34, rahmen: F.holzDunkel, kreuz: true });
    }
    // Dach: Schindelreihen, First; in den Giebeln Kehlbalken und ein Dachbodenfenster
    b.mit(0, 0, 0, o.giebel ? Math.PI / 2 : 0, () => {
      satteldach(b, firstL, quer, dachH, oben, dach, { giebel: h2 ? putz : unten === F.stein ? F.putz : unten, ueberstand: 0.22, dick: dach === F.stroh ? 0.13 : 0.075 });
      for (const s of [-1, 1])
        b.mit(s * (firstL / 2 + 0.004), oben, 0, (s * Math.PI) / 2, () => {
          b.teil(quader(quer * 0.48, 0.07, 0.03), F.holz, 0, dachH * 0.5, 0.01);
          b.teil(quader(0.07, dachH * 0.4, 0.03), F.holz, 0, dachH * 0.7, 0.01);
          b.teil(quader(quer, 0.07, 0.03), F.holz, 0, 0.03, 0.01);
          if (dachH > 0.8) fenster(b, 0, dachH * 0.27, 0.01, 0, { w: 0.18, h: 0.2, rahmen: F.holzDunkel, kreuz: true });
        });
      if (dach === F.stroh) {
        // Firstreiter aus gekreuzten Hölzern
        const nr = Math.max(3, Math.round(firstL / 0.5));
        for (let i = 0; i < nr; i++) for (const s of [-1, 1]) b.teil(quader(0.03, 0.34, 0.03), F.holz, -firstL / 2 + ((i + 0.5) * firstL) / nr, oben + dachH + 0.05, 0, { rx: s * 0.75 });
      } else if (!o.schlicht) {
        // Firstziegel und ein paar Moospolster
        const nf = Math.round(firstL / 0.22);
        for (let i = 0; i < nf; i++) b.teil(zylinder(0.07, 0.07, 0.17, 6), dunkler(dach, 0.12), -firstL / 2 + ((i + 0.5) * firstL) / nf, oben + dachH + 0.07, 0, { rz: Math.PI / 2 });
        const r = zufall(saat * 9 + BW);
        const a = Math.atan2(dachH, quer / 2 + 0.22);
        for (let i = 0; i < 4; i++) {
          const t = 0.25 + r() * 0.6;
          const s = r() < 0.5 ? -1 : 1;
          b.teil(ikosaeder(0.08, 0), F.efeu, (r() - 0.5) * firstL * 0.8, oben + dachH * (1 - t) + 0.07, s * t * (quer / 2 + 0.22), { flach: true, sy: 0.35, rx: s * a });
        }
      }
    });
    // Tür mit Vordach
    if (o.tuer !== false) {
      const tx = o.tuerX ?? 0;
      tuer(b, tx, o.bt / 2, 0, o.tuer ?? F.holz, { w: 0.46, h: 0.8, rahmen: F.holzDunkel, bogen: true, beschlag: F.eisen, stufe: F.steinDunkel, y0 });
      if (!o.schlicht && !h2) {
        b.teil(kasten(0.8, 0.04, 0.36, 0.01), F.holz, tx, y0 + 1.2, o.bt / 2 + 0.15, { rx: 0.4 });
        for (const s of [-1, 1]) b.teil(quader(0.035, 0.035, 0.3), F.holzDunkel, tx + s * 0.34, y0 + 1.1, o.bt / 2 + 0.1, { rx: 0.9 });
      }
    }
    for (const fx of o.fensterUnten ?? []) {
      if (o.schlicht) fenster(b, fx, y0 + h1 * 0.58, o.bt / 2, 0, { w: 0.3, h: 0.36, rahmen: F.holzDunkel, kreuz: true, bank: true });
      else butzen(b, fx, y0 + h1 * 0.6, o.bt / 2, 0, { w: 0.28, h: 0.36, laeden, blumen: !!o.blumen && !h2 });
    }
    // Gaube auf der Straßenseite
    if (o.gaube && !o.giebel) {
      const gz = (quer / 2 + 0.22) * 0.5;
      const gy = oben + dachH * 0.5 - 0.08;
      const gx = -BW * 0.18;
      b.teil(kasten(0.5, 0.42, 0.5, 0.02), putz, gx, gy + 0.21, gz - 0.05);
      fenster(b, gx, gy + 0.22, gz + 0.2, 0, { w: 0.24, h: 0.24, rahmen: F.holzDunkel, kreuz: true });
      for (const s of [-1, 1]) b.teil(kasten(0.4, 0.05, 0.62, 0.01), dunkler(dach, 0.07), gx + s * 0.15, gy + 0.52, gz - 0.07, { rz: -s * 0.75, name: 'dach2' });
    }
    if (o.efeu !== undefined) efeu(b, o.efeu, y0 + 0.15, (h2 ? BT : o.bt) / 2 + 0.01, 0, 0.6, h1 + h2 * 0.8, saat);
    // Schornstein
    const sx = o.giebel ? BW * 0.22 : BW * 0.28;
    const sz = o.giebel ? -BT * 0.2 : -BT * 0.18;
    rauch = schlot(b, sx, oben + dachH * (o.giebel ? 0.3 : 0.35), sz, 0.8);
    if (o.hahn) wetterhahn(b, o.giebel ? 0 : -BW / 2 + 0.25, oben + dachH + 0.08, o.giebel ? BT / 2 - 0.25 : 0);
  });
  return { hoehe: oben + dachH, schlot: rauch.add(V(o.x ?? 0, 0, o.z ?? 0)), oben, traufe: oben };
}

// ---- Gebäude --------------------------------------------------------------------------------------------

/** Rathaus = Burg: Ringmauer mit vier Rundtürmen, Bergfried, Palas, Torhaus mit Fallgitter und Zugbrücke */
const rathaus: Bauer = (b) => {
  platz(b, F.pflaster, true);
  const mz = -0.25;
  // Ringmauer mit einzelnen Steinen, Mauerkrone und Zinnen
  wand(b, 3.5, 1.45, 3.2, F.stein, { z: mz, sockel: F.steinDunkel, r: 0.03 });
  steine(b, 3.3, 1.2, 0, BODEN + 0.2, mz + 1.6, 0, { saat: 2 });
  for (const s of [-1, 1]) steine(b, 3.0, 1.2, s * 1.75, BODEN + 0.2, mz, (s * Math.PI) / 2, { saat: 3 + s });
  b.teil(kasten(3.6, 0.08, 3.3, 0.02), F.steinHell, 0, BODEN + 1.45, mz);
  zinnen(b, 3.5, 3.2, BODEN + 1.49, F.steinHell, { z: mz });
  for (const fx of [-1.2, 1.2]) scharte(b, fx, BODEN + 0.95, mz + 1.61, 0);
  // Ecktürme: hinten höher, rote Kegeldächer, Wimpel
  ([[-1.75, mz - 1.6, 0], [1.75, mz - 1.6, 1], [-1.75, mz + 1.6, 2], [1.75, mz + 1.6, 3]] as const).forEach(([tx, tz, i]) => {
    const th = i < 2 ? 2.95 : 2.45;
    rundturm(b, tx, tz, 0.46, th, F.steinHell, { dach: F.ziegel, dachH: 1.05, fugen: F.fuge });
    rundSteine(b, tx, tz, 0.475, BODEN, th, 12, i + 5);
    b.teil(zylinder(0.57, 0.48, 0.16, 12), F.stein, tx, BODEN + th - 0.08, tz);
    const a = (i < 2 ? Math.PI : 0) + (tx < 0 ? -0.6 : 0.6) * (i < 2 ? -1 : 1);
    fenster(b, tx + Math.sin(a) * 0.475, BODEN + th - 0.55, tz + Math.cos(a) * 0.475, a, { w: 0.15, h: 0.3, rahmen: F.steinDunkel, bogen: true });
    scharte(b, tx + Math.sin(a) * 0.48, BODEN + 1.1, tz + Math.cos(a) * 0.48, a);
    b.teil(zylinder(0.012, 0.012, 0.5, 5), F.eisen, tx, BODEN + th + 1.27, tz);
    fahne(b, tx, BODEN + th + 1.42, tz, i % 2 ? F.blau : F.rot, { w: 0.32, h: 0.17 });
  });
  // Bergfried (links der Mitte): Eckquader, Wehrplatte auf Kragsteinen, Zinnen, Pyramidendach
  const bx = -0.5;
  const bz = mz - 0.5;
  wand(b, 1.7, 3.6, 1.6, F.steinHell, { x: bx, z: bz, r: 0.03 });
  steine(b, 1.5, 2.0, bx, BODEN + 1.5, bz + 0.8, 0, { saat: 9, hell: F.stein, n: 12 });
  for (const s of [-1, 1]) steine(b, 1.4, 2.0, bx + s * 0.85, BODEN + 1.5, bz, (s * Math.PI) / 2, { saat: 10 + s, hell: F.stein, n: 10 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let i = 0; i < 7; i++) b.teil(quader(i % 2 ? 0.24 : 0.16, 0.14, i % 2 ? 0.16 : 0.24), F.stein, bx + sx * (0.86 - (i % 2 ? 0.1 : 0.06)), BODEN + 1.6 + i * 0.28, bz + sz * (0.81 - (i % 2 ? 0.06 : 0.1)));
  b.teil(kasten(1.96, 0.16, 1.86, 0.03), F.stein, bx, BODEN + 3.64, bz);
  for (let i = 0; i < 6; i++) {
    b.teil(quader(0.1, 0.18, 0.16), F.steinDunkel, bx - 0.75 + i * 0.3, BODEN + 3.5, bz + 0.85);
    for (const s of [-1, 1]) b.teil(quader(0.16, 0.18, 0.1), F.steinDunkel, bx + s * 0.9, BODEN + 3.5, bz - 0.7 + i * 0.28);
  }
  zinnen(b, 1.96, 1.86, BODEN + 3.72, F.steinHell, { x: bx, z: bz });
  b.teil(pyramide(1.5, 1.15), F.ziegel, bx, BODEN + 3.72 + 0.575, bz, { name: 'dach', flach: true });
  for (const fx of [-0.4, 0.4]) gotik(b, bx + fx, BODEN + 2.55, bz + 0.81, 0, 0.22, 0.44);
  gotik(b, bx, BODEN + 3.15, bz + 0.81, 0, 0.18, 0.28);
  gotik(b, bx - 0.86, BODEN + 2.6, bz, -Math.PI / 2, 0.22, 0.44);
  // Königsbanner
  b.teil(zylinder(0.02, 0.028, 1.15, 6), F.holzDunkel, bx, BODEN + 5.4, bz);
  b.teil(kugel(0.05, 8, 6), F.gold, bx, BODEN + 6.0, bz, { metall: true });
  fahne(b, bx, BODEN + 5.75, bz, F.rot, { w: 0.62, h: 0.36, zweit: F.gold });
  // Palas (rechts): Fachwerkgeschoss über der Mauer, Ziegeldach, Schornstein, Wetterhahn
  const px = 1.02;
  const pz = mz - 0.55;
  wand(b, 1.25, 2.2, 1.7, F.putz, { x: px, z: pz, r: 0.03 });
  fachwerk(b, 1.25, 0.72, BODEN + 1.47, pz + 0.85, 0, F.holz, { x: px, felder: 3 });
  fachwerk(b, 1.7, 0.72, BODEN + 1.47, pz, Math.PI / 2, F.holz, { x: px + 0.625, felder: 3 });
  for (const fx of [-0.21, 0.21]) butzen(b, px + fx, BODEN + 1.84, pz + 0.87, 0, { w: 0.2, h: 0.3, blumen: fx > 0 });
  butzen(b, px + 0.645, BODEN + 1.84, pz, Math.PI / 2, { w: 0.2, h: 0.3 });
  satteldach(b, 1.25, 1.7, 0.8, BODEN + 2.2, F.ziegelDunkel, { x: px, z: pz, giebel: F.putz, ueberstand: 0.16 });
  const kamin = schlot(b, px + 0.3, BODEN + 2.45, pz - 0.35, 0.8);
  wetterhahn(b, px - 0.45, BODEN + 3.06, pz);
  // Torhaus mit Spitzbogentor, halb gehobenem Fallgitter und Wappen
  const tz = mz + 1.6;
  wand(b, 1.3, 2.1, 0.55, F.steinHell, { z: tz + 0.08, r: 0.03 });
  steine(b, 1.15, 0.75, 0, BODEN + 1.3, tz + 0.357, 0, { saat: 14, hell: F.stein, n: 6 });
  b.teil(kasten(1.4, 0.1, 0.65, 0.02), F.stein, 0, BODEN + 2.1, tz + 0.08);
  zinnen(b, 1.36, 0.6, BODEN + 2.15, F.steinHell, { z: tz + 0.08, h: 0.18, breite: 0.16 });
  b.teil(kasten(0.74, 0.95, 0.1, 0.02), F.dunkel, 0, BODEN + 0.475, tz + 0.33);
  b.teil(zylinder(0.37, 0.37, 0.1, 18), F.dunkel, 0, BODEN + 0.95, tz + 0.33, { rx: Math.PI / 2 });
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * Math.PI;
    b.teil(quader(0.12, 0.17, 0.07), i % 2 ? F.stein : F.steinDunkel, Math.cos(a) * 0.45, BODEN + 0.95 + Math.sin(a) * 0.45, tz + 0.375, { rz: a - Math.PI / 2 });
  }
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) b.teil(quader(0.14, 0.2, 0.07), i % 2 ? F.stein : F.steinDunkel, s * 0.45, BODEN + 0.1 + i * 0.22, tz + 0.375);
  for (let i = -2; i <= 2; i++) {
    b.teil(quader(0.03, 0.72, 0.03), F.eisen, i * 0.14, BODEN + 0.94, tz + 0.39);
    b.teil(kegel(0.026, 0.08, 4), F.eisen, i * 0.14, BODEN + 0.55, tz + 0.39, { rx: Math.PI });
  }
  for (const yy of [0.7, 0.95, 1.2]) b.teil(quader(0.66, 0.03, 0.03), F.eisen, 0, BODEN + yy, tz + 0.39);
  // Wappen: goldener Schild mit rotem Kreuz und Krone
  b.teil(kasten(0.34, 0.36, 0.05, 0.03), F.gold, 0, BODEN + 1.72, tz + 0.37, { metall: true });
  b.teil(pyramide(0.3, 0.16), F.gold, 0, BODEN + 1.47, tz + 0.37, { rz: Math.PI, sz: 0.16, metall: true });
  b.teil(quader(0.07, 0.3, 0.02), F.rot, 0, BODEN + 1.7, tz + 0.4);
  b.teil(quader(0.26, 0.07, 0.02), F.rot, 0, BODEN + 1.74, tz + 0.4);
  for (const s of [-1, 1]) {
    banner(b, s * 0.47, BODEN + 2.0, tz + 0.36, 0, F.rot, 0.72, 0.26);
    wandfackel(b, s * 0.98, BODEN + 0.62, mz + 1.61);
  }
  // Zugbrücke (flach – hier stehen die Figuren)
  b.teil(quader(0.9, 0.05, 0.78), F.holz, 0, BODEN + 0.025, tz + 0.74);
  for (let i = -3; i <= 3; i++) b.teil(quader(0.014, 0.014, 0.78), F.holzDunkel, i * 0.125, BODEN + 0.056, tz + 0.74);
  for (const s of [-1, 1]) for (const zz of [0.45, 1.05]) b.teil(quader(0.05, 0.03, 0.06), F.eisen, s * 0.4, BODEN + 0.06, tz + zz);
  // Wache auf dem Wehrgang, Efeu, Waffenständer, Fässer, Strohpuppe
  pendler(b, -1.56, BODEN + 1.52, mz + 0.6, 1.5, (u) => wachfigur(u, F.rot, 0.85), { ry: Math.PI / 2, tempo: 0.22 });
  efeu(b, 1.15, BODEN + 0.15, mz + 1.61, 0, 0.55, 1.25, 4);
  efeu(b, -1.76, BODEN + 0.15, mz + 0.4, -Math.PI / 2, 0.8, 1.2, 5);
  b.mit(-0.95, BODEN, 1.58, 0, () => {
    for (const s of [-1, 1]) b.teil(quader(0.04, 0.6, 0.04), F.holzDunkel, s * 0.22, 0.3, 0);
    b.teil(quader(0.5, 0.04, 0.04), F.holz, 0, 0.5, 0);
    for (let i = -1; i <= 1; i++) {
      b.teil(zylinder(0.012, 0.012, 1.0, 5), F.holzHell, i * 0.14, 0.5, 0.05, { rx: -0.12 });
      b.teil(kegel(0.025, 0.1, 4), F.stahl, i * 0.14, 1.04, -0.015);
    }
  });
  fass(b, 1.02, BODEN, 1.56, 0.9);
  kiste(b, 0.82, BODEN, 1.7, 0.7, F.holzHell, 0.5);
  vogelSitz(b, 1.75, BODEN + 3.5 + 0.0, mz + 1.6, F.dunkel, 0.7, 0.9);
  return { rauch: [kamin], hoehe: 6.2, anker: { fahne: [2.15, BODEN, 2.05] } };
};

/** Uni = Klosterschule: Kirchenschiff mit Glockenreiter, Kreuzgang um den Kräuterhof, Armillarsphäre */
const uni: Bauer = (b) => {
  platz(b);
  const kz = -1.0;
  // Kirchenschiff
  wand(b, 3.6, 1.75, 1.45, F.steinHell, { z: kz, sockel: F.steinDunkel });
  steine(b, 3.4, 1.4, 0, BODEN + 0.25, kz + 0.726, 0, { saat: 4, hell: F.stein, n: 16 });
  satteldach(b, 3.6, 1.45, 1.15, BODEN + 1.75, F.schiefer, { z: kz, giebel: F.steinHell });
  for (let i = 0; i < 5; i++) {
    const fx = -1.4 + i * 0.7;
    if (i !== 2) gotik(b, fx, BODEN + 1.05, kz + 0.73, 0, 0.26, 0.62);
    if (i < 4) {
      b.teil(kasten(0.16, 1.4, 0.24, 0.02), F.stein, fx + 0.35, BODEN + 0.7, kz + 0.82);
      b.teil(quader(0.16, 0.24, 0.16), F.steinDunkel, fx + 0.35, BODEN + 1.42, kz + 0.8, { rx: 0.7 });
    }
  }
  for (const s of [-1, 1]) fenster(b, s * 1.81, BODEN + 2.15, kz, (s * Math.PI) / 2, { rund: true, w: 0.42, rahmen: F.steinDunkel });
  tuer(b, 0, kz + 0.725, 0, F.holz, { w: 0.5, h: 0.9, rahmen: F.steinDunkel, bogen: true, beschlag: F.eisen });
  fenster(b, 0, BODEN + 1.52, kz + 0.73, 0, { rund: true, w: 0.26, rahmen: F.steinDunkel });
  // Glockenreiter auf dem First – die Glocke läutet
  const dy = BODEN + 2.9;
  b.teil(kasten(0.52, 0.34, 0.52, 0.02), F.steinHell, -1.1, dy + 0.17, kz);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(quader(0.07, 0.6, 0.07), F.holzDunkel, -1.1 + sx * 0.2, dy + 0.62, kz + sz * 0.2);
  b.teil(quader(0.5, 0.06, 0.5), F.holzDunkel, -1.1, dy + 0.93, kz);
  b.teil(pyramide(0.7, 0.9), F.schiefer, -1.1, dy + 0.96 + 0.45, kz, { name: 'dach2', flach: true });
  b.teil(quader(0.03, 0.34, 0.03), F.gold, -1.1, dy + 2.0, kz, { metall: true });
  b.teil(quader(0.18, 0.03, 0.03), F.gold, -1.1, dy + 2.06, kz, { metall: true });
  pendelnd(
    b,
    -1.1,
    dy + 0.9,
    kz,
    (u) => {
      u.teil(zylinder(0.06, 0.13, 0.2, 8), F.gold, 0, -0.15, 0, { metall: true, ...K });
      u.teil(kugel(0.035, 6, 5), F.gold, 0, -0.28, 0, { metall: true, ...K });
    },
    { achse: 'x', winkel: 0.5, tempo: 2.6 },
  );
  // Kreuzgang: zwei Flügel mit Pultdach und Arkaden zum Hof
  for (const s of [-1, 1]) {
    wand(b, 0.9, 1.15, 1.9, F.putz, { x: s * 1.35, z: 0.65, sockel: F.steinDunkel });
    b.teil(kasten(1.12, 0.09, 2.04, 0.02), F.ziegel, s * 1.33, BODEN + 1.32, 0.65, { rz: s * 0.3, name: 'dach' });
    for (let i = 0; i < 4; i++) b.teil(quader(1.14, 0.02, 0.03), F.ziegelDunkel, s * 1.33, BODEN + 1.375, 0.65 - 0.75 + i * 0.5, { rz: s * 0.3, name: 'dach2' });
    b.teil(quader(0.14, 0.09, 2.06), F.ziegelDunkel, s * 1.85, BODEN + 1.5, 0.65, { name: 'dach2' });
    for (let i = 0; i < 3; i++) {
      const az = 0.15 + i * 0.6;
      b.teil(quader(0.05, 0.6, 0.36), F.dunkel, s * 0.895, BODEN + 0.42, az);
      b.teil(zylinder(0.18, 0.18, 0.05, 12), F.dunkel, s * 0.895, BODEN + 0.72, az, { rz: Math.PI / 2 });
      b.teil(zylinder(0.045, 0.055, 0.7, 8), F.steinHell, s * 0.86, BODEN + 0.36, az + 0.3);
      b.teil(quader(0.14, 0.06, 0.14), F.stein, s * 0.86, BODEN + 0.73, az + 0.3);
    }
    butzen(b, s * 1.35, BODEN + 0.68, 1.61, 0, { w: 0.26, h: 0.36, rahmen: F.steinDunkel, bogen: true });
    butzen(b, s * 1.81, BODEN + 0.68, 0.65, (s * Math.PI) / 2, { w: 0.26, h: 0.36, rahmen: F.steinDunkel });
    wandfackel(b, s * 1.0, BODEN + 0.55, 1.61);
  }
  efeu(b, -1.81, BODEN + 0.15, 1.2, -Math.PI / 2, 0.7, 1.0, 2);
  efeu(b, 1.62, BODEN + 0.15, 1.61, 0, 0.35, 1.0, 3);
  // Hof: Plattenweg, Brunnen, Kräuterbeete, Lesepult, Armillarsphäre
  b.teil(quader(0.5, 0.014, 1.95), F.pflaster, 0, BODEN + 0.012, 0.75, K);
  b.teil(quader(1.7, 0.014, 0.4), F.pflaster, 0, BODEN + 0.013, 0.55, K);
  b.teil(zylinder(0.3, 0.34, 0.26, 10), F.stein, 0, BODEN + 0.13, 0.55);
  b.teil(zylinder(0.24, 0.24, 0.02, 10), F.wasser, 0, BODEN + 0.255, 0.55, { glanz: true });
  b.teil(zylinder(0.04, 0.05, 0.5, 6), F.steinHell, 0, BODEN + 0.38, 0.55);
  b.teil(kugel(0.06, 6, 5), F.steinHell, 0, BODEN + 0.66, 0.55);
  for (const s of [-1, 1])
    for (const zz of [0.05, 1.15]) {
      b.teil(kasten(0.44, 0.08, 0.48, 0.02), '#6b4f35', s * 0.56, BODEN + 0.04, zz);
      for (let i = 0; i < 6; i++) b.teil(ikosaeder(0.06, 0), i % 2 ? F.efeu : F.efeuHell, s * 0.56 - 0.13 + (i % 3) * 0.13, BODEN + 0.11, zz - 0.1 + Math.floor(i / 3) * 0.2, { flach: true });
      b.teil(kugel(0.03, 5, 4), zz < 1 ? F.gold : F.tuch, s * 0.56 + 0.05, BODEN + 0.17, zz);
    }
  // Lesepult mit aufgeschlagenem Buch
  b.mit(-0.5, BODEN, 1.62, 0.2, () => {
    b.teil(quader(0.07, 0.55, 0.07), F.holzDunkel, 0, 0.275, 0);
    b.teil(kasten(0.34, 0.04, 0.26, 0.01), F.holz, 0, 0.58, 0.02, { rx: 0.4 });
    for (const s of [-1, 1]) b.teil(quader(0.14, 0.02, 0.2), F.tuch, s * 0.075, 0.61, 0.03, { rx: 0.4 });
    b.teil(quader(0.02, 0.025, 0.2), F.rot, 0, 0.612, 0.03, { rx: 0.4 });
  });
  // Armillarsphäre: die Ringe drehen sich langsam
  b.teil(kasten(0.26, 0.5, 0.26, 0.03), F.steinHell, 0.52, BODEN + 0.25, 1.6);
  b.teil(quader(0.32, 0.05, 0.32), F.stein, 0.52, BODEN + 0.52, 1.6);
  b.teil(zylinder(0.015, 0.02, 0.2, 5), F.eisen, 0.52, BODEN + 0.64, 1.6);
  drehend(
    b,
    0.52,
    BODEN + 0.92,
    1.6,
    (u) => {
      const g = { metall: true, ...K };
      u.teil(torus(0.19, 0.012), F.gold, 0, 0, 0, g);
      u.teil(torus(0.19, 0.012), F.gold, 0, 0, 0, { ry: Math.PI / 2, ...g });
      u.teil(torus(0.19, 0.012), F.gold, 0, 0, 0, { rx: Math.PI / 2, ...g });
      u.teil(torus(0.15, 0.01), F.gold, 0, 0, 0, { rx: 1.1, ...g });
      u.teil(kugel(0.05, 8, 6), F.gold, 0, 0, 0, g);
    },
    { achse: 'y', tempo: 0.5 },
  );
  schild(b, 'KLOSTERSCHULE', 0, BODEN + 1.24, kz + 0.74, 0, 0.95, 0.15, { grund: F.putzWarm, schrift: '#3a1c10', rahmen: F.holzDunkel });
  katze(b, 0.3, BODEN + 0.26, 0.62, 0.9, F.eisen);
  vogelSitz(b, 0.6, BODEN + 2.98, kz, F.tuch, 0.4);
  const kamin = schlot(b, 1.45, BODEN + 1.3, -0.05, 0.7);
  return { rauch: [kamin], hoehe: 5.1 };
};

/** Bibliothek = Skriptorium: runder Bücherturm mit Fensterspirale, Schreibstube im Fachwerk-Anbau */
const bibliothek: Bauer = (b) => {
  platz(b);
  pfad(b, 1.05, 1.35, 0.6);
  const tx = -0.8;
  const tz = -0.5;
  rundturm(b, tx, tz, 1.0, 3.1, F.steinHell, { dach: F.schiefer, dachH: 1.8, fugen: F.fuge });
  rundSteine(b, tx, tz, 1.035, BODEN, 3.0, 36, 3);
  b.teil(zylinder(1.16, 1.03, 0.18, 16), F.stein, tx, BODEN + 3.02, tz);
  for (let i = 0; i < 12; i++) b.teil(quader(0.1, 0.13, 0.16), F.steinDunkel, tx + Math.sin((i * TAU) / 12) * 1.04, BODEN + 2.88, tz + Math.cos((i * TAU) / 12) * 1.04, { ry: (i * TAU) / 12 });
  for (let i = 0; i < 6; i++) {
    const a = -1.15 + i * 0.52;
    gotik(b, tx + Math.sin(a) * 1.04, BODEN + 0.95 + i * 0.36, tz + Math.cos(a) * 1.04, a, 0.2, 0.4);
  }
  // Dachgaube mit Fernblick und Wetterhahn
  b.teil(kasten(0.36, 0.4, 0.3, 0.02), F.steinHell, tx, BODEN + 3.75, tz + 0.72);
  fenster(b, tx, BODEN + 3.78, tz + 0.875, 0, { w: 0.18, h: 0.22, rahmen: F.steinDunkel, bogen: true });
  b.teil(pyramide(0.44, 0.34), F.schiefer, tx, BODEN + 4.12, tz + 0.72, { name: 'dach2', flach: true });
  wetterhahn(b, tx, BODEN + 4.88, tz);
  banner(b, tx + Math.sin(0.62) * 1.05, BODEN + 2.75, tz + Math.cos(0.62) * 1.05, 0.62, F.blau, 0.8, 0.3);
  efeu(b, tx - 0.55, BODEN + 0.1, tz + 0.88, -0.55, 0.7, 1.9, 6);
  const h = fwHaus(b, { bw: 1.7, bt: 1.6, x: 1.05, z: -0.2, h1: 0.95, h2: 0.85, dach: F.ziegel, fensterUnten: [-0.45], tuerX: 0.3, blumen: true, laeden: F.blau, saat: 5 });
  aushang(b, 'BÜCHER', 0.18, BODEN + 1.52, 0.69, {
    zeichen: (u) => {
      u.teil(kasten(0.2, 0.14, 0.04, 0.01), F.rot, 0, -0.5, 0, { ry: Math.PI / 2, ...K });
    },
  });
  // Eule auf dem First
  vogelSitz(b, 0.55, h.hoehe + 0.08, -0.2, F.holzHell, 0.4, 1.5);
  // Lesepult mit Buch und Kerze, Schriftrollen-Regal, Bücherstapel, Bank
  b.mit(0.35, BODEN, 1.35, -0.25, () => {
    b.teil(kasten(0.3, 0.5, 0.24, 0.02), F.holz, 0, 0.25, 0);
    b.teil(kasten(0.36, 0.04, 0.3, 0.01), F.holzHell, 0, 0.54, 0.02, { rx: 0.35 });
    for (const s of [-1, 1]) b.teil(quader(0.15, 0.02, 0.22), F.tuch, s * 0.08, 0.57, 0.03, { rx: 0.35 });
    b.teil(zylinder(0.02, 0.02, 0.12, 5), F.tuch, 0.2, 0.57, -0.08);
    flamme(b, 0.2, 0.63, -0.08, { s: 0.35, licht: 0.9 });
    b.teil(zylinder(0.008, 0.008, 0.2, 4), F.tuch, -0.19, 0.66, -0.06, { rz: 0.4 });
    b.teil(zylinder(0.03, 0.035, 0.05, 6), F.dunkel, -0.17, 0.55, -0.08);
  });
  b.mit(-0.2, BODEN, 0.85, 0.35, () => {
    b.teil(kasten(0.7, 0.75, 0.24, 0.02), F.holz, 0, 0.375, 0);
    for (const yy of [0.2, 0.42, 0.64]) {
      b.teil(quader(0.62, 0.17, 0.03), F.dunkel, 0, yy, 0.11);
      for (let i = 0; i < 5; i++) b.teil(zylinder(0.045, 0.045, 0.06, 6), i % 3 ? F.tuch : F.putzWarm, -0.24 + i * 0.12, yy - 0.02, 0.12, { rx: Math.PI / 2 });
    }
  });
  const buch = [F.rot, F.blau, F.gruen, F.holzHell];
  for (let i = 0; i < 4; i++) b.teil(kasten(0.2, 0.05, 0.15, 0.01), buch[i]!, -0.85, BODEN + 0.03 + i * 0.05, 1.5, { ry: i * 0.4 });
  for (let i = 0; i < 3; i++) b.teil(kasten(0.06, 0.2, 0.15, 0.01), buch[(i + 1) % 4]!, -1.25 + i * 0.065, BODEN + 0.1, 1.45, { rz: i === 2 ? 0.35 : 0 });
  kiste(b, -1.6, BODEN, 1.35, 0.9, F.holzHell, 0.2);
  for (let i = 0; i < 3; i++) b.teil(zylinder(0.04, 0.04, 0.3, 6), F.tuch, -1.6, BODEN + 0.26, 1.3 + i * 0.05, { rz: 1.2 + i * 0.3 });
  katze(b, 1.75, BODEN, 1.45, 2.4, F.holzDunkel);
  wiese(b, -2.0, 0.9, -0.6, 1.7, 5, 3);
  return { rauch: [h.schlot], hoehe: 5.7 };
};

/** Post = Botenstation: Fachwerkhaus, Taubenschlag auf Stelzen, gesatteltes Botenpferd, Anschlagbrett */
const post: Bauer = (b) => {
  platz(b);
  pfad(b, 0.95, -0.5);
  const h = fwHaus(b, { bw: 2.5, bt: 1.9, x: -0.5, z: -0.35, dach: F.ziegel, fensterUnten: [-0.8, 0.8], blumen: true, gaube: true, laeden: F.blau, efeu: -1.05, saat: 6 });
  aushang(b, 'BOTEN', -1.6, BODEN + 1.52, 0.69, { farbe: F.gold });
  for (const s of [-1, 1]) wandfackel(b, -0.5 + s * 0.42, BODEN + 0.5, 0.6);
  // Posthorn über der Tür
  b.teil(torus(0.09, 0.022), F.gold, -0.5, BODEN + 1.72, 0.74, { metall: true });
  b.teil(kegel(0.07, 0.16, 8), F.gold, -0.36, BODEN + 1.66, 0.74, { rz: -Math.PI / 2 + 0.4, metall: true });
  // Taubenschlag auf Stelzen
  const dx = 1.5;
  const dz = -0.25;
  for (const [sx, sz] of [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]] as const) {
    b.teil(quader(0.07, 1.9, 0.07), F.holzDunkel, dx + sx, BODEN + 0.95, dz + sz);
    b.teil(quader(0.05, 0.5, 0.05), F.holz, dx + sx * 0.5, BODEN + 1.72, dz + sz, { rz: sx * 2.2 });
  }
  for (let i = 0; i < 6; i++) b.teil(quader(0.4, 0.03, 0.05), F.holz, dx, BODEN + 0.25 + i * 0.28, dz + 0.25);
  wand(b, 0.78, 0.72, 0.78, F.holzHell, { x: dx, z: dz, y0: BODEN + 1.9, r: 0.02 });
  for (let i = -2; i <= 2; i++) b.teil(quader(0.014, 0.72, 0.014), F.holz, dx + i * 0.15, BODEN + 2.26, dz + 0.395);
  b.teil(pyramide(1.1, 0.78), F.ziegel, dx, BODEN + 2.62 + 0.39, dz, { name: 'dach2', flach: true });
  b.teil(kugel(0.05, 6, 5), F.gold, dx, BODEN + 3.44, dz, { metall: true });
  for (const [ox, oy] of [[-0.2, 0.2], [0.2, 0.2], [0, 0.48]] as const) {
    b.teil(zylinder(0.07, 0.07, 0.03, 8), F.dunkel, dx + ox, BODEN + 1.9 + oy, dz + 0.39, { rx: Math.PI / 2 });
    b.teil(quader(0.16, 0.02, 0.1), F.holz, dx + ox, BODEN + 1.9 + oy - 0.09, dz + 0.44);
  }
  vogelSitz(b, dx - 0.2, BODEN + 2.02, dz + 0.45, F.tuch, 0.3);
  vogelSitz(b, dx + 0.32, BODEN + 2.95, dz + 0.2, F.stahl, -0.8);
  vogelKreis(b, dx, BODEN + 3.5, dz, 0.95, F.tuch, { tempo: 0.9 });
  vogelKreis(b, dx, BODEN + 3.85, dz, 0.65, F.stahl, { tempo: -0.7 });
  // Botenpferd am Anbindebalken, Tränke
  for (const s of [-1, 1]) b.teil(quader(0.06, 0.55, 0.06), F.holzDunkel, 1.35 + s * 0.45, BODEN + 0.275, 0.62);
  b.teil(quader(1.05, 0.05, 0.05), F.holz, 1.35, BODEN + 0.52, 0.62);
  b.teil(kasten(0.6, 0.2, 0.26, 0.03), F.holz, 0.55, BODEN + 0.1, 1.2);
  b.teil(quader(0.52, 0.02, 0.18), F.wasser, 0.55, BODEN + 0.2, 1.2, { glanz: true });
  b.mit(0, BODEN, 0, 0, () => ross(b, 1.38, 1.22, '#8a5a3a', { ry: Math.PI / 2 + 0.12, sattel: F.holzDunkel, decke: F.rot, s: 0.9 }));
  b.teil(kasten(0.1, 0.16, 0.16, 0.03), F.tuch, 1.17, BODEN + 0.5, 1.3);
  // Anschlagbrett mit Briefen, Postsäcke mit Siegel
  b.mit(-1.75, BODEN, 1.25, 0.5, () => {
    for (const s of [-1, 1]) b.teil(quader(0.05, 0.95, 0.05), F.holzDunkel, s * 0.3, 0.475, 0);
    b.teil(kasten(0.7, 0.5, 0.04, 0.01), F.holz, 0, 0.7, 0.01);
    b.teil(kasten(0.8, 0.05, 0.16, 0.01), F.ziegelDunkel, 0, 0.99, 0.02, { rx: 0.3 });
    for (const [nx, ny, r] of [[-0.2, 0.78, 0.1], [0.02, 0.72, -0.15], [0.22, 0.8, 0.05], [-0.1, 0.56, 0.2], [0.18, 0.58, -0.08]] as const) {
      b.teil(quader(0.15, 0.12, 0.01), F.tuch, nx, ny, 0.035, { rz: r });
      b.teil(kugel(0.014, 5, 4), F.rot, nx, ny + 0.04, 0.045);
    }
  });
  for (const [sx, sz, s] of [[-1.25, 1.55, 1], [-0.98, 1.38, 0.8]] as const) {
    sack(b, sx, BODEN, sz, s);
    b.teil(zylinder(0.04 * s, 0.04 * s, 0.02, 8), F.rot, sx, BODEN + 0.14 * s, sz + 0.15 * s, { rx: Math.PI / 2 });
  }
  huhn(b, 0.2, 1.6, 0.6, F.putzWarm);
  wiese(b, -2.0, 0.4, -1.3, 0.9, 3, 5);
  return { rauch: [h.schlot], hoehe: 3.9 };
};

/** Marktplatz: Stände mit gestreiften Tüchern, Marktbrunnen, Wimpelketten, Garküche, Pranger */
const marktplatz: Bauer = (b) => {
  grundplatte(b, { rand: F.pflaster, flaeche: '#b3ab9a', kante: F.steinDunkel, fugen: '#989183', platten: 9 });
  const stand = (x: number, z: number, ry: number, f1: string, ware: 'obst' | 'brot' | 'tuch') =>
    b.mit(x, BODEN, z, ry, () => {
      for (const [sx, sz] of [[-0.5, -0.3], [0.5, -0.3], [-0.5, 0.3], [0.5, 0.3]] as const) b.teil(quader(0.05, sz < 0 ? 1.4 : 1.12, 0.05), F.holzDunkel, sx, sz < 0 ? 0.7 : 0.56, sz);
      b.teil(kasten(1.05, 0.06, 0.65, 0.01), F.holz, 0, 0.5, 0);
      b.teil(quader(1.0, 0.3, 0.03), F.holzHell, 0, 0.33, 0.31);
      for (let i = 0; i < 6; i++) {
        b.teil(kasten(0.2, 0.05, 0.92, 0.01), i % 2 ? f1 : F.tuch, -0.5 + i * 0.2, 1.28, 0.02, { rx: 0.3, name: i % 2 ? 'dach' : 'dach2' });
        b.teil(pyramide(0.19, 0.12), i % 2 ? f1 : F.tuch, -0.5 + i * 0.2, 1.06, 0.47, { rz: Math.PI, sz: 0.15 });
      }
      if (ware === 'obst') {
        const farben = [F.rot, F.rot, F.gold, F.gold, '#7ab648', '#7ab648', '#d9702a', F.rot];
        farben.forEach((f, i) => b.teil(kugel(0.065, 6, 5), f, -0.36 + (i % 4) * 0.24, 0.59, -0.12 + Math.floor(i / 4) * 0.22));
        for (let i = 0; i < 4; i++) b.teil(quader(0.22, 0.05, 0.2), F.holzHell, -0.36 + i * 0.24, 0.545, -0.01);
      } else if (ware === 'brot') {
        for (let i = 0; i < 5; i++) b.teil(kugel(0.07, 6, 5), i % 2 ? F.holzHell : F.stroh, -0.38 + i * 0.19, 0.57, 0.08, { sx: 1.4, sy: 0.7 });
        for (let i = 0; i < 3; i++) b.teil(zylinder(0.1, 0.1, 0.07, 10), F.gold, -0.3 + i * 0.26, 0.565, -0.16);
        for (let i = 0; i < 4; i++) b.teil(zylinder(0.022, 0.022, 0.2, 5), F.ziegelDunkel, -0.3 + i * 0.2, 0.98, 0.3);
      } else {
        const farben = [F.rot, F.blau, F.gruen, F.gold, F.lila];
        farben.forEach((f, i) => b.teil(zylinder(0.06, 0.06, 0.5, 8), f, -0.38 + i * 0.19, 0.59, 0, { rx: Math.PI / 2 }));
        b.teil(quader(0.3, 0.42, 0.02), F.blau, -0.3, 0.86, 0.31);
        b.teil(quader(0.3, 0.36, 0.02), F.gold, 0.25, 0.89, 0.31);
      }
      kiste(b, 0.74, 0, 0.1, 0.8, F.holzHell);
    });
  stand(-1.2, -1.2, 0, F.rot, 'obst');
  stand(0.15, -1.45, 0, F.blau, 'brot');
  stand(-1.5, 0.55, Math.PI / 2, F.gruen, 'tuch');
  // Marktbrunnen: achteckiges Becken, Säule mit goldenem Löwen, vier Wasserstrahlen
  const bz = 0.15;
  b.teil(zylinder(0.62, 0.68, 0.14, 8), F.steinDunkel, 0, BODEN + 0.07, bz);
  b.teil(zylinder(0.55, 0.6, 0.42, 8), F.stein, 0, BODEN + 0.21, bz);
  b.teil(zylinder(0.6, 0.6, 0.07, 8), F.steinHell, 0, BODEN + 0.42, bz);
  b.teil(zylinder(0.47, 0.47, 0.02, 8), F.wasser, 0, BODEN + 0.4, bz, { glanz: true });
  b.teil(zylinder(0.1, 0.14, 1.0, 8), F.steinHell, 0, BODEN + 0.9, bz);
  b.teil(zylinder(0.2, 0.12, 0.1, 8), F.stein, 0, BODEN + 1.02, bz);
  b.teil(kasten(0.3, 0.07, 0.3, 0.02), F.stein, 0, BODEN + 1.42, bz);
  b.teil(kasten(0.2, 0.16, 0.12, 0.04), F.gold, 0, BODEN + 1.56, bz, { metall: true });
  b.teil(kugel(0.08, 7, 5), F.gold, 0.02, BODEN + 1.72, bz + 0.05, { metall: true });
  b.teil(kegel(0.05, 0.08, 5), F.gold, 0.02, BODEN + 1.83, bz + 0.05, { metall: true });
  pulsierend(
    b,
    0,
    BODEN + 0.42,
    bz,
    (u) => {
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + 0.4;
        u.teil(quader(0.03, 0.62, 0.03), '#bfe3f5', Math.sin(a) * 0.24, 0.3, Math.cos(a) * 0.24, { rz: -Math.sin(a) * 0.42, rx: Math.cos(a) * 0.42, transparent: 0.75, ...K });
      }
    },
    { von: 0.88, bis: 1.06, tempo: 5, nurY: true },
  );
  vogelSitz(b, 0.35, BODEN + 0.455, bz + 0.42, F.stahl, 2.2);
  // Wimpelketten von den Ständen zur Brunnensäule
  const wimpel = [F.rot, F.gold, F.blau, F.gruen];
  for (const [ax, az] of [[-1.7, -1.5], [0.65, -1.75], [-1.8, 1.05], [1.75, -0.6]] as const)
    for (let i = 1; i < 8; i++) {
      const t = i / 8;
      b.teil(pyramide(0.1, 0.13), wimpel[i % 4]!, ax * (1 - t), BODEN + 1.42 + 0.02 - Math.sin(t * Math.PI) * 0.16, az + (bz - az) * t, { rz: Math.PI, sz: 0.2, ry: Math.atan2(ax, az - bz) });
    }
  // Garküche: Kessel am Dreibein über dem Feuer
  b.mit(1.75, BODEN, -0.6, 0, () => {
    for (let i = 0; i < 3; i++) b.teil(quader(0.04, 1.45, 0.04), F.holzDunkel, Math.sin((i * TAU) / 3) * 0.2, 0.7, Math.cos((i * TAU) / 3) * 0.2, { rz: -Math.sin((i * TAU) / 3) * 0.28, rx: Math.cos((i * TAU) / 3) * 0.28 });
    b.teil(zylinder(0.008, 0.008, 0.6, 4), F.eisen, 0, 0.98, 0);
    b.teil(kugel(0.22, 9, 7), F.dunkel, 0, 0.5, 0, { sy: 0.8 });
    b.teil(zylinder(0.19, 0.19, 0.02, 10), F.stroh, 0, 0.6, 0);
    for (let i = 0; i < 4; i++) b.teil(zylinder(0.035, 0.035, 0.34, 5), F.holz, 0, 0.04, 0, { rz: Math.PI / 2, ry: i * 0.8 });
    flamme(b, 0, 0.06, 0, { s: 1.2 });
  });
  b.teil(kasten(0.6, 0.05, 0.3, 0.01), F.holz, 1.8, BODEN + 0.42, -1.25);
  for (const s of [-1, 1]) b.teil(quader(0.05, 0.42, 0.26), F.holzDunkel, 1.8 + s * 0.24, BODEN + 0.21, -1.25);
  for (let i = 0; i < 3; i++) b.teil(zylinder(0.06, 0.05, 0.08, 7), F.ziegel, 1.62 + i * 0.18, BODEN + 0.49, -1.25);
  // Pranger
  b.mit(1.7, BODEN, 0.75, -0.5, () => {
    b.teil(kasten(0.6, 0.1, 0.45, 0.02), F.holzDunkel, 0, 0.05, 0);
    for (const s of [-1, 1]) b.teil(quader(0.07, 0.95, 0.07), F.holz, s * 0.24, 0.52, 0);
    b.teil(kasten(0.62, 0.22, 0.06, 0.01), F.holzHell, 0, 0.9, 0);
    b.teil(zylinder(0.07, 0.07, 0.07, 8), F.dunkel, 0, 0.9, 0, { rx: Math.PI / 2 });
    for (const s of [-1, 1]) b.teil(zylinder(0.035, 0.035, 0.07, 6), F.dunkel, s * 0.19, 0.9, 0, { rx: Math.PI / 2 });
    b.teil(quader(0.1, 0.1, 0.03), F.eisen, 0.29, 0.9, 0.04);
  });
  // Karren mit Kürbissen, Fässer, Körbe, Säcke, Tiere
  karren(b, 1.25, BODEN, -1.85, Math.PI - 0.25, 'kuerbis');
  fass(b, -0.35, BODEN, -1.95);
  fass(b, -0.62, BODEN, -1.8, 0.85);
  korb(b, -0.55, BODEN, -0.75, [F.rot, F.gold, '#7ab648']);
  korb(b, -0.75, BODEN, 1.45, [F.tuch, F.tuch, F.stroh], 0.9);
  sack(b, 0.85, BODEN, -0.95, 0.9);
  sack(b, 1.05, BODEN, -0.8, 0.75, F.putzWarm);
  huhn(b, -0.5, -0.3, 0.4);
  huhn(b, -0.85, 1.1, 2.4, F.holzHell);
  hund(b, 0.85, BODEN, 0.75, 2.6);
  // Marktfahne und Feuerkörbe
  b.teil(zylinder(0.03, 0.04, 2.3, 6), F.holzDunkel, -2.0, BODEN + 1.15, -2.0);
  b.teil(kugel(0.05, 6, 5), F.gold, -2.0, BODEN + 2.33, -2.0, { metall: true });
  fahne(b, -2.0, BODEN + 2.08, -2.0, F.rot, { w: 0.6, h: 0.34, zweit: F.tuch });
  feuerkorb(b, 2.05, BODEN, -2.05, 1.0);
  feuerkorb(b, -2.05, BODEN, 1.6, 1.0);
  return { rauch: [V(1.75, BODEN + 1.0, -0.6)], hoehe: 2.5, anker: { tafel: { pos: [1.05, BODEN, 2.2], ry: -0.12 } } };
};

/** Corpshaus = Verbindungshaus und Schänke „Zum Humpen“: Fahne in den Farben, gekreuzte Schläger, Weinlaube */
const corpshaus: Bauer = (b) => {
  platz(b);
  pfad(b, 0.85);
  const h = fwHaus(b, { bw: 3.3, bt: 2.1, z: -0.5, h1: 1.05, h2: 1.05, dach: F.ziegelDunkel, dachH: 1.35, putz: F.putzWarm, fensterUnten: [-1.15, 1.15], tuer: F.gruen, blumen: true, gaube: true, efeu: 1.5, hahn: true, laeden: F.rot, saat: 8 });
  aushang(b, 'ZUM HUMPEN', 1.74, BODEN + 1.62, 0.64, {
    w: 0.62,
    zeichen: (u) => {
      u.teil(zylinder(0.07, 0.06, 0.14, 8), F.gold, 0, -0.52, 0, { metall: true, ...K });
      u.teil(torus(0.04, 0.012), F.gold, 0, -0.52, 0.08, { ry: Math.PI / 2, metall: true, ...K });
    },
  });
  // Wappen der Verbindung mit gekreuzten Schlägern
  b.teil(zylinder(0.15, 0.15, 0.03, 12), F.gold, 0, BODEN + 1.72, 0.66, { rx: Math.PI / 2, metall: true });
  b.teil(quader(0.2, 0.06, 0.02), F.rot, 0, BODEN + 1.76, 0.68);
  b.teil(quader(0.2, 0.06, 0.02), F.tuch, 0, BODEN + 1.7, 0.68);
  for (const s of [-1, 1]) {
    b.teil(quader(0.025, 0.62, 0.02), F.stahl, 0, BODEN + 1.72, 0.7, { rz: s * 0.85 });
    b.teil(kugel(0.045, 6, 5), F.gold, s * 0.2, BODEN + 1.54, 0.7, { metall: true });
    wandfackel(b, s * 0.5, BODEN + 0.5, 0.56);
  }
  // Fahne in den Farben am Giebel
  b.teil(zylinder(0.02, 0.025, 1.3, 6), F.holzDunkel, -1.9, h.hoehe + 0.2, -0.5, { rz: 0.5 });
  fahne(b, -2.2, h.hoehe + 0.72, -0.5, F.rot, { w: 0.6, h: 0.36, zweit: F.tuch, ry: Math.PI });
  // Weinlaube mit Tisch und Bänken
  for (const [lx, lz] of [[-2.0, 0.8], [-0.75, 0.8], [-2.0, 1.72], [-0.75, 1.72]] as const) b.teil(quader(0.06, 1.2, 0.06), F.holzDunkel, lx, BODEN + 0.6, lz);
  for (const lz of [0.8, 1.72]) b.teil(quader(1.45, 0.05, 0.05), F.holz, -1.375, BODEN + 1.2, lz);
  for (let i = 0; i < 5; i++) b.teil(quader(0.04, 0.04, 1.1), F.holz, -1.95 + i * 0.29, BODEN + 1.24, 1.26);
  const r = zufall(81);
  for (let i = 0; i < 16; i++) b.teil(ikosaeder(0.09 + r() * 0.05, 0), r() < 0.5 ? F.efeu : F.efeuHell, -2.0 + r() * 1.25, BODEN + 1.3 + r() * 0.06, 0.8 + r() * 0.92, { flach: true, sy: 0.5 });
  for (let i = 0; i < 4; i++) b.teil(kugel(0.045, 5, 4), F.lila, -1.9 + i * 0.33, BODEN + 1.14, 0.95 + (i % 2) * 0.55, { sy: 1.4 });
  tischBank(b, -1.38, BODEN, 1.27);
  // Fässer mit Zapfhahn, Zielscheibe, Tiere
  fass(b, 1.45, BODEN, 1.05);
  fass(b, 1.78, BODEN, 1.2);
  fass(b, 1.6, BODEN + 0.34, 1.12, 0.9);
  b.teil(zylinder(0.02, 0.02, 0.1, 5), F.gold, 1.45, BODEN + 0.14, 1.22, { rx: Math.PI / 2, metall: true });
  b.mit(2.05, BODEN, 0.35, -0.3, () => {
    for (let i = 0; i < 3; i++) b.teil(quader(0.035, 1.0, 0.035), F.holzDunkel, Math.sin(i * 2.1) * 0.16, 0.48, -0.12 + Math.cos(i * 2.1) * 0.12, { rx: i === 0 ? 0.3 : -0.12, rz: i === 0 ? 0 : (i === 1 ? 0.18 : -0.18) });
    b.teil(zylinder(0.26, 0.26, 0.07, 12), F.stroh, 0, 0.75, 0, { rx: Math.PI / 2 });
    b.teil(zylinder(0.2, 0.2, 0.02, 12), F.tuch, 0, 0.75, 0.04, { rx: Math.PI / 2 });
    b.teil(zylinder(0.13, 0.13, 0.02, 12), F.blau, 0, 0.75, 0.05, { rx: Math.PI / 2 });
    b.teil(zylinder(0.06, 0.06, 0.02, 10), F.rot, 0, 0.75, 0.06, { rx: Math.PI / 2 });
    b.teil(zylinder(0.008, 0.008, 0.3, 4), F.holzHell, 0.03, 0.77, 0.2, { rx: Math.PI / 2 + 0.1 });
  });
  hund(b, -0.45, BODEN, 1.45, 0.5, F.holz);
  katze(b, 1.78, BODEN + 0.34, 1.2, 1.2, F.tuch);
  huhn(b, 0.75, 1.55, 3.4);
  return { rauch: [h.schlot], hoehe: h.hoehe + 0.9 };
};

/** Bank = Schatzturm: wuchtiger Steinturm mit Eisentür, Scharwachtturm, Wache auf der Wehrplatte, Truhen voll Gold */
const bank: Bauer = (b) => {
  platz(b, F.pflaster, true);
  const z0 = -0.35;
  wand(b, 2.5, 2.9, 2.3, F.stein, { z: z0, sockel: F.steinDunkel, r: 0.03 });
  b.teil(kasten(2.62, 0.4, 2.42, 0.03), F.steinDunkel, 0, BODEN + 0.2, z0);
  steine(b, 2.3, 2.4, 0, BODEN + 0.45, z0 + 1.15, 0, { saat: 12, n: 22 });
  for (const s of [-1, 1]) steine(b, 2.1, 2.4, s * 1.25, BODEN + 0.45, z0, (s * Math.PI) / 2, { saat: 13 + s, n: 18 });
  for (const sx of [-1, 1]) for (let i = 0; i < 9; i++) b.teil(quader(i % 2 ? 0.26 : 0.17, 0.15, i % 2 ? 0.17 : 0.26), F.steinHell, sx * (1.26 - (i % 2 ? 0.11 : 0.065)), BODEN + 0.5 + i * 0.27, z0 + 1.16 - (i % 2 ? 0.065 : 0.11));
  // Wehrplatte auf Kragsteinen, Zinnen, Schieferdach
  b.teil(kasten(2.76, 0.18, 2.56, 0.02), F.steinHell, 0, BODEN + 2.97, z0);
  for (let i = 0; i < 8; i++) b.teil(quader(0.1, 0.2, 0.18), F.steinDunkel, -1.12 + i * 0.32, BODEN + 2.8, z0 + 1.2);
  zinnen(b, 2.76, 2.56, BODEN + 3.06, F.steinHell, { z: z0 });
  b.teil(pyramide(1.75, 1.15), F.schiefer, 0, BODEN + 3.06 + 0.575, z0 - 0.15, { name: 'dach', flach: true });
  b.teil(zylinder(0.015, 0.02, 0.7, 5), F.eisen, 0, BODEN + 4.5, z0 - 0.15);
  fahne(b, 0, BODEN + 4.68, z0 - 0.15, F.gold, { w: 0.5, h: 0.28, zweit: F.rot });
  pendler(b, 0, BODEN + 3.07, z0 + 0.98, 1.7, (u) => wachfigur(u, F.blau, 0.85), { tempo: 0.24 });
  // Scharwachtturm an der Ecke
  b.teil(kegel(0.3, 0.45, 8), F.steinDunkel, -1.25, BODEN + 2.25, z0 + 1.15, { rz: Math.PI });
  b.teil(zylinder(0.32, 0.32, 1.25, 10), F.steinHell, -1.25, BODEN + 3.1, z0 + 1.15);
  kegeldach(b, -1.25, BODEN + 3.72, z0 + 1.15, 0.42, 0.8, F.schiefer, { name: 'dach2', knauf: F.gold });
  for (const a of [-0.9, 0.3]) fenster(b, -1.25 + Math.sin(a) * 0.325, BODEN + 3.25, z0 + 1.15 + Math.cos(a) * 0.325, a, { w: 0.13, h: 0.26, rahmen: F.steinDunkel, bogen: true });
  // Eisentür mit Riegeln und Nieten, vergitterte Fenster
  const vz = z0 + 1.15;
  b.teil(kasten(0.9, 1.22, 0.1, 0.02), F.steinDunkel, 0, BODEN + 0.61, vz + 0.01);
  b.teil(zylinder(0.45, 0.45, 0.1, 14), F.steinDunkel, 0, BODEN + 1.22, vz + 0.01, { rx: Math.PI / 2 });
  b.teil(kasten(0.68, 1.1, 0.08, 0.01), F.eisen, 0, BODEN + 0.55, vz + 0.06);
  b.teil(zylinder(0.34, 0.34, 0.08, 14), F.eisen, 0, BODEN + 1.1, vz + 0.06, { rx: Math.PI / 2 });
  for (const yy of [0.25, 0.6, 0.95]) {
    b.teil(quader(0.7, 0.05, 0.02), F.dunkel, 0, BODEN + yy, vz + 0.11);
    for (let i = -2; i <= 2; i++) b.teil(kugel(0.022, 6, 4), F.gold, i * 0.14, BODEN + yy, vz + 0.125, { metall: true });
  }
  b.teil(torus(0.07, 0.016), F.gold, 0.2, BODEN + 0.6, vz + 0.14, { metall: true });
  b.teil(kasten(0.14, 0.18, 0.05, 0.02), F.gold, -0.2, BODEN + 0.6, vz + 0.13, { metall: true });
  for (const fx of [-0.78, 0.78]) {
    fenster(b, fx, BODEN + 1.9, vz + 0.005, 0, { w: 0.26, h: 0.4, rahmen: F.steinDunkel, bogen: true });
    for (let i = -1; i <= 1; i++) b.teil(quader(0.02, 0.58, 0.02), F.eisen, fx + i * 0.09, BODEN + 1.96, vz + 0.07);
    for (const yy of [1.8, 2.05]) b.teil(quader(0.3, 0.02, 0.02), F.eisen, fx, BODEN + yy, vz + 0.07);
    wandfackel(b, fx * 0.82, BODEN + 0.75, vz + 0.005);
  }
  fenster(b, 1.255, BODEN + 1.9, z0, Math.PI / 2, { w: 0.26, h: 0.4, rahmen: F.steinDunkel, bogen: true });
  schild(b, 'SCHATZKAMMER', 0, BODEN + 2.5, vz + 0.02, 0, 1.3, 0.22, { grund: F.gold, schrift: '#3a1c10', rahmen: F.holzDunkel });
  // Münz-Schild am Ausleger
  b.teil(quader(0.035, 0.035, 0.5), F.eisen, 1.05, BODEN + 1.6, vz + 0.25);
  pendelnd(
    b,
    1.05,
    BODEN + 1.59,
    vz + 0.36,
    (u) => {
      u.teil(quader(0.012, 0.1, 0.012), F.gold, 0, -0.05, 0, { metall: true, ...K });
      u.teil(zylinder(0.15, 0.15, 0.03, 12), F.gold, 0, -0.25, 0, { rz: Math.PI / 2, metall: true, ...K });
      u.teil(torus(0.1, 0.015), F.gold, 0, -0.25, 0, { ry: Math.PI / 2, metall: true, ...K });
    },
    { achse: 'z', winkel: 0.12, tempo: 1.3 },
  );
  // offene Truhe voll Gold (es funkelt), Münzstapel, Geldsäcke
  b.mit(1.5, BODEN, 1.4, -0.5, () => {
    b.teil(kasten(0.46, 0.26, 0.3, 0.02), F.holz, 0, 0.13, 0);
    b.teil(kasten(0.46, 0.08, 0.3, 0.03), F.holzDunkel, 0, 0.36, -0.14, { rx: -0.9 });
    b.teil(kasten(0.38, 0.05, 0.22, 0.02), F.gold, 0, 0.27, 0, { metall: true });
    for (let i = 0; i < 5; i++) b.teil(zylinder(0.04, 0.04, 0.015, 7), F.gold, -0.12 + i * 0.06, 0.31, (i % 2) * 0.06 - 0.03, { rx: 0.5 + i, metall: true });
    for (const s of [-1, 0, 1]) b.teil(quader(0.04, 0.27, 0.31), F.eisen, s * 0.17, 0.135, 0);
    b.teil(kasten(0.07, 0.08, 0.03, 0.01), F.gold, 0, 0.17, 0.155, { metall: true });
    pulsierend(
      b,
      0.05,
      0.5,
      0,
      (u) => {
        for (let i = 0; i < 2; i++) u.teil(quader(0.16, 0.022, 0.022), '#fff1a8', 0, 0, 0, { rz: (i * Math.PI) / 2 + Math.PI / 4, leuchten: '#ffe27a', ...K });
        for (let i = 0; i < 2; i++) u.teil(quader(0.09, 0.016, 0.016), '#fff1a8', 0, 0, 0, { rz: (i * Math.PI) / 2, leuchten: '#ffe27a', ...K });
      },
      { von: 0.15, bis: 1.15, tempo: 3.3 },
    );
  });
  for (let i = 0; i < 9; i++) b.teil(zylinder(0.05, 0.05, 0.016, 8), F.gold, 1.02 + (i % 3) * 0.105, BODEN + 0.01 + Math.floor(i / 3) * 0.017 * ((i % 3) + 1), 1.62 + (i % 2) * 0.04, { metall: true });
  for (const [sx, sz, s] of [[-1.1, 1.5, 0.85], [-0.85, 1.65, 0.7]] as const) {
    sack(b, sx, BODEN, sz, s, F.putzWarm);
    b.teil(zylinder(0.045 * s, 0.045 * s, 0.02, 8), F.gold, sx, BODEN + 0.15 * s, sz + 0.145 * s, { rx: Math.PI / 2, metall: true });
  }
  hund(b, -1.7, BODEN, 1.45, 0.3, F.eisen);
  b.teil(quader(0.05, 0.3, 0.05), F.holzDunkel, -1.95, BODEN + 0.15, 1.3);
  b.teil(quader(0.014, 0.014, 0.32), F.eisen, -1.85, BODEN + 0.18, 1.38, { ry: -0.9, rz: 0.2 });
  const kamin = schlot(b, 0.85, BODEN + 3.06, z0 - 0.85, 0.75);
  return { rauch: [kamin], hoehe: 5.1 };
};

/** Börse = Handelskontor: Backstein mit Treppengiebel, Kranbalken mit schwingendem Ballen, große Waage, Kurstafel */
const boerse: Bauer = (b) => {
  platz(b, F.pflaster, true);
  const w = 2.9;
  const d = 2.2;
  const zm = -0.4;
  const back = '#c98a5a';
  const backD = '#a86f45';
  wand(b, w, 2.2, d, back, { z: zm, sockel: F.steinDunkel });
  for (let yy = 0.5; yy < 2.2; yy += 0.28) b.teil(quader(w + 0.012, 0.014, d + 0.012), backD, 0, BODEN + yy, zm);
  const r = zufall(44);
  for (let i = 0; i < 26; i++) b.teil(quader(0.22, 0.1, 0.02), backD, (r() - 0.5) * (w - 0.3), BODEN + 0.36 + Math.floor(r() * 7) * 0.28, zm + d / 2 + 0.002);
  for (const sx of [-1, 1]) for (let i = 0; i < 8; i++) b.teil(quader(i % 2 ? 0.24 : 0.16, 0.14, i % 2 ? 0.16 : 0.24), F.steinHell, sx * (w / 2 - (i % 2 ? 0.1 : 0.06) + 0.012), BODEN + 0.3 + i * 0.26, zm + d / 2 - (i % 2 ? 0.06 : 0.1) + 0.012);
  // Treppengiebel vorn und hinten, Schieferdach dazwischen
  for (const s of [-1, 1])
    for (let i = 0; i < 5; i++) {
      const bw = w - i * 0.56;
      b.teil(kasten(bw, 0.34, 0.2, 0.02), back, 0, BODEN + 2.2 + 0.17 + i * 0.32, zm + s * (d / 2 - 0.1));
      b.teil(kasten(bw + 0.06, 0.05, 0.24, 0.01), F.steinHell, 0, BODEN + 2.2 + 0.34 + i * 0.32, zm + s * (d / 2 - 0.1));
    }
  for (const s of [-1, 1]) {
    b.teil(kasten(1.75, 0.08, d - 0.3, 0.02), s < 0 ? F.schiefer : dunkler(F.schiefer, 0.06), s * 0.66, BODEN + 2.95, zm, { rz: -s * 0.84, name: s < 0 ? 'dach' : 'dach2' });
    for (let i = 1; i < 5; i++) b.teil(quader(0.03, 0.03, d - 0.34), dunkler(F.schiefer, 0.12), s * (1.25 - i * 0.24), BODEN + 2.38 + i * 0.268, zm, { name: 'dach2' });
  }
  const vz = zm + d / 2;
  for (const yy of [0.82, 1.68])
    for (let i = 0; i < 4; i++) {
      if (yy < 1 && (i === 1 || i === 2)) continue;
      butzen(b, -1.05 + i * 0.7, BODEN + yy, vz, 0, { w: 0.3, h: 0.46, rahmen: F.steinHell, blumen: yy > 1 && i % 3 === 0 });
    }
  fenster(b, 0, BODEN + 2.72, vz, 0, { w: 0.3, h: 0.36, rahmen: F.steinHell, bogen: true });
  tuer(b, 0, vz, 0, F.holzDunkel, { w: 0.62, h: 0.98, rahmen: F.steinHell, bogen: true, beschlag: F.gold, stufen: 2 });
  schild(b, 'KONTOR', 0, BODEN + 1.52, vz + 0.02, 0, 0.8, 0.18, { grund: F.putz, schrift: '#3a1c10', rahmen: F.holzDunkel });
  for (const s of [-1, 1]) wandfackel(b, s * 0.56, BODEN + 0.62, vz);
  // Kranbalken am Giebel: der Ballen schwingt am Seil
  b.teil(quader(0.07, 0.07, 0.75), F.holzDunkel, 0.7, BODEN + 3.3, vz + 0.25);
  b.teil(zylinder(0.06, 0.06, 0.05, 8), F.eisen, 0.7, BODEN + 3.24, vz + 0.55, { rz: Math.PI / 2 });
  pendelnd(
    b,
    0.7,
    BODEN + 3.22,
    vz + 0.55,
    (u) => {
      u.teil(quader(0.014, 1.1, 0.014), F.tuch, 0, -0.55, 0, K);
      u.teil(kasten(0.3, 0.26, 0.26, 0.05), F.tuch, 0, -1.22, 0, K);
      for (const s of [-1, 1]) u.teil(quader(0.31, 0.025, 0.27), F.holz, 0, -1.22 + s * 0.07, 0, K);
    },
    { achse: 'z', winkel: 0.07, tempo: 1.1 },
  );
  // Fahne der Kaufleute auf dem Giebel
  b.teil(zylinder(0.015, 0.02, 0.7, 5), F.eisen, 0, BODEN + 4.2, vz - 0.1);
  fahne(b, 0, BODEN + 4.4, vz - 0.1, F.blau, { w: 0.46, h: 0.26, zweit: F.gold });
  // große Waage – der Balken wiegt
  b.mit(-1.6, BODEN, 1.35, 0.3, () => {
    b.teil(kasten(0.34, 0.07, 0.34, 0.01), F.holzDunkel, 0, 0.035, 0);
    b.teil(zylinder(0.025, 0.035, 1.05, 6), F.gold, 0, 0.56, 0, { metall: true });
    b.teil(kugel(0.045, 6, 5), F.gold, 0, 1.1, 0, { metall: true });
    pendelnd(
      b,
      0,
      1.02,
      0,
      (u) => {
        const g = { metall: true, ...K };
        u.teil(quader(0.92, 0.03, 0.03), F.gold, 0, 0, 0, g);
        for (const s of [-1, 1]) {
          u.teil(quader(0.01, 0.36, 0.01), F.gold, s * 0.44, -0.18, 0, g);
          u.teil(zylinder(0.16, 0.09, 0.045, 10), F.gold, s * 0.44, -0.38, 0, g);
        }
      },
      { achse: 'z', winkel: 0.13, tempo: 0.9 },
    );
    b.teil(kasten(0.14, 0.1, 0.1, 0.02), F.eisen, -0.44, 0.12, 0.05);
  });
  // Kurstafel: Kerben und Balken zeigen die Preise
  b.mit(1.55, BODEN, 0.98, -0.35, () => {
    for (const s of [-1, 1]) b.teil(quader(0.045, 1.0, 0.045), F.holzDunkel, s * 0.34, 0.5, -0.04, { rx: -0.12 });
    b.teil(kasten(0.78, 0.56, 0.04, 0.01), F.dunkel, 0, 0.72, 0);
    b.teil(kasten(0.84, 0.05, 0.06, 0.01), F.holz, 0, 1.02, 0);
    [0.12, 0.2, 0.16, 0.3, 0.38].forEach((hh, i) => b.teil(quader(0.08, hh, 0.012), i === 2 ? F.rot : F.gold, -0.26 + i * 0.13, 0.5 + hh / 2, 0.025));
    b.teil(quader(0.5, 0.02, 0.012), F.tuch, -0.02, 0.84, 0.026, { rz: 0.42 });
    b.teil(kegel(0.035, 0.08, 4), F.tuch, 0.22, 0.945, 0.026, { rz: -1.15 });
  });
  // Waren: Tuchballen, Kisten, Säcke, Gewürzschalen
  kiste(b, 1.55, BODEN, 1.55, 1.1);
  kiste(b, 1.82, BODEN, 1.25, 0.9, F.holz, 0.8);
  sack(b, 1.15, BODEN, 1.62, 0.95);
  [F.rot, F.blau, F.gold].forEach((f, i) => b.teil(zylinder(0.08, 0.08, 0.5, 8), f, -0.95 + i * 0.05, BODEN + 0.08 + i * 0.14, 1.55 + (i % 2) * 0.06, { rz: Math.PI / 2, ry: 0.25 }));
  [F.gold, '#d9702a', F.rot].forEach((f, i) => {
    b.teil(zylinder(0.09, 0.06, 0.06, 8), F.holzHell, -0.9 + i * 0.2, BODEN + 0.03, 1.2);
    b.teil(kegel(0.075, 0.07, 8), f, -0.9 + i * 0.2, BODEN + 0.09, 1.2);
  });
  katze(b, 1.55, BODEN + 0.27, 1.55, 2.0, F.dunkel);
  const kamin = schlot(b, 0.95, BODEN + 2.75, zm, 0.9);
  return { rauch: [kamin], hoehe: 4.9 };
};

/** Einkaufsladen = Krämer: offene Ladenfront mit Klapptheke, gestreiftes Vordach, Auslage, Würste und Kräuter */
const einkaufsladen: Bauer = (b) => {
  platz(b);
  pfad(b, 1.1, -0.95, 0.6);
  const h = fwHaus(b, { bw: 3.0, bt: 1.9, z: -0.5, dach: F.ziegel, tuerX: -0.95, fensterUnten: [], blumen: true, gaube: true, laeden: F.gruen, saat: 7 });
  // offene Ladenfront, Theke, Vordach
  b.teil(kasten(1.7, 0.62, 0.06, 0.01), F.dunkel, 0.45, BODEN + 0.66, 0.46);
  b.teil(kasten(1.8, 0.06, 0.06, 0.01), F.holzDunkel, 0.45, BODEN + 0.98, 0.47);
  for (const s of [-1, 0, 1]) b.teil(quader(0.06, 0.64, 0.06), F.holz, 0.45 + s * 0.86, BODEN + 0.66, 0.47);
  b.teil(kasten(1.8, 0.06, 0.44, 0.01), F.holzHell, 0.45, BODEN + 0.36, 0.67);
  for (const s of [-1, 1]) b.teil(quader(0.05, 0.36, 0.05), F.holz, 0.45 + s * 0.82, BODEN + 0.18, 0.84);
  b.teil(quader(1.7, 0.3, 0.03), F.holz, 0.45, BODEN + 0.2, 0.5);
  for (let i = 0; i < 8; i++) {
    b.teil(kasten(0.23, 0.04, 0.78, 0.01), i % 2 ? F.gruen : F.tuch, -0.36 + i * 0.23, BODEN + 1.08, 0.82, { rx: 0.32 });
    b.teil(pyramide(0.22, 0.12), i % 2 ? F.gruen : F.tuch, -0.36 + i * 0.23, BODEN + 0.91, 1.2, { rz: Math.PI, sz: 0.15 });
  }
  for (const s of [-1, 1]) b.teil(quader(0.03, 0.03, 0.8), F.holzDunkel, 0.45 + s * 0.9, BODEN + 1.06, 0.82, { rx: 0.32 });
  // Auslage: Brot, Käse, Äpfel, Töpfe, Kerzen
  for (let i = 0; i < 3; i++) b.teil(kugel(0.07, 6, 5), F.holzHell, -0.25 + i * 0.16, BODEN + 0.43, 0.62, { sx: 1.35, sy: 0.7 });
  for (let i = 0; i < 2; i++) b.teil(zylinder(0.1, 0.1, 0.07, 10), F.gold, 0.3 + i * 0.05, BODEN + 0.425 + i * 0.07, 0.62);
  b.teil(quader(0.3, 0.06, 0.24), F.holz, 0.72, BODEN + 0.42, 0.66);
  [F.rot, F.rot, '#7ab648', F.gold, F.rot, '#7ab648'].forEach((f, i) => b.teil(kugel(0.05, 6, 5), f, 0.62 + (i % 3) * 0.1, BODEN + 0.49, 0.6 + Math.floor(i / 3) * 0.11));
  for (let i = 0; i < 3; i++) {
    b.teil(zylinder(0.055, 0.045, 0.1, 7), F.ziegel, 1.0 + i * 0.12, BODEN + 0.44, 0.74 - i * 0.09);
    b.teil(zylinder(0.014, 0.014, 0.12 + i * 0.03, 5), F.tuch, 1.02 + i * 0.07, BODEN + 0.45 + i * 0.015, 0.54);
  }
  // Würste und Kräuterbündel baumeln unter dem Vordach
  wehend(
    b,
    0.45,
    BODEN + 0.95,
    0.5,
    (u) => {
      for (let i = 0; i < 7; i++) {
        const wx = -0.72 + i * 0.24;
        if (i % 2) u.teil(kegel(0.05, 0.2, 5), F.efeu, wx, -0.12, 0, { rz: Math.PI, flach: true, ...K });
        else u.teil(zylinder(0.028, 0.028, 0.24, 5), F.ziegelDunkel, wx, -0.13, 0, K);
      }
    },
    { staerke: 0.12, tempo: 1.3 },
  );
  aushang(b, 'KRÄMER', -1.62, BODEN + 1.52, 0.54);
  wandfackel(b, -0.52, BODEN + 0.52, 0.45);
  // Körbe, Kürbisse, Säcke, Handkarren, Tiere
  korb(b, 1.75, BODEN, 0.95, [F.rot, F.rot, '#7ab648']);
  korb(b, 1.45, BODEN, 1.3, [F.gold, '#d9702a', F.gold], 0.9);
  for (const [kx, kz, s] of [[0.2, 1.5, 1], [0.45, 1.62, 0.75]] as const) {
    b.teil(kugel(0.14 * s, 8, 6), '#d9702a', kx, BODEN + 0.1 * s, kz, { sy: 0.78 });
    b.teil(zylinder(0.015, 0.02, 0.06, 5), F.efeu, kx, BODEN + 0.22 * s, kz);
  }
  karren(b, -1.75, BODEN, 1.2, Math.PI / 2 + 0.3, 'saecke');
  fass(b, 1.85, BODEN, 0.45, 0.9);
  katze(b, 1.85, BODEN + 0.31, 0.45, 0.8, F.holzHell);
  huhn(b, -0.35, 1.45, 1.2);
  huhn(b, 1.0, 1.65, 3.6, F.holzHell);
  wiese(b, -2.0, 0.5, -1.4, 0.8, 3, 9);
  return { rauch: [h.schlot], hoehe: h.hoehe + 0.3 };
};

/** Kirchturm: gotischer Steinturm mit Strebepfeilern, offener Glockenstube, Spitzhelm und Turmuhr – Tauben kreisen */
const TURM = { tz: -0.45, uhrY: BODEN + 3.75, uhrHalb: 0.82, tuerZ: 0.86, lampeY: BODEN + 1.75 };
const kirchturm: Bauer = (b) => {
  platz(b);
  pfad(b, 0.5);
  const tz = TURM.tz;
  wand(b, 1.7, 2.6, 1.7, F.stein, { z: tz, sockel: F.steinDunkel, r: 0.03 });
  steine(b, 1.1, 2.1, 0, BODEN + 0.3, tz + 0.85, 0, { saat: 21, n: 10 });
  for (const s of [-1, 1]) steine(b, 1.1, 2.1, s * 0.85, BODEN + 0.3, tz, (s * Math.PI) / 2, { saat: 22 + s, n: 12 });
  wand(b, 1.56, 2.2, 1.56, F.steinHell, { z: tz, y0: BODEN + 2.6, r: 0.03 });
  for (const s of [-1, 1]) steine(b, 1.3, 0.8, s * 0.78, BODEN + 2.75, tz, (s * Math.PI) / 2, { saat: 25 + s, n: 5, hell: F.stein });
  b.teil(kasten(1.8, 0.12, 1.8, 0.02), F.steinHell, 0, BODEN + 2.6, tz);
  b.teil(kasten(1.66, 0.1, 1.66, 0.02), F.stein, 0, BODEN + 4.78, tz);
  // Strebepfeiler mit Fialen, Wasserspeier
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      b.teil(kasten(0.3, 2.3, 0.3, 0.03), F.steinDunkel, sx * 0.85, BODEN + 1.15, tz + sz * 0.85);
      b.teil(kasten(0.36, 0.5, 0.36, 0.03), F.steinDunkel, sx * 0.85, BODEN + 0.25, tz + sz * 0.85);
      b.teil(pyramide(0.3, 0.5), F.steinHell, sx * 0.85, BODEN + 2.55, tz + sz * 0.85, { flach: true });
      b.teil(quader(0.09, 0.09, 0.34), F.steinDunkel, sx * 0.86, BODEN + 4.72, tz + sz * 0.86, { ry: Math.atan2(sx, sz) });
      b.teil(pyramide(0.24, 0.62), F.steinHell, sx * 0.62, BODEN + 5.9 + 0.31, tz + sz * 0.62, { flach: true });
    }
  // offene Glockenstube: vier Pfeiler, Bögen, die Glocke schwingt
  b.teil(quader(1.36, 0.06, 1.36), F.holzDunkel, 0, BODEN + 4.86, tz);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(kasten(0.36, 1.0, 0.36, 0.02), F.stein, sx * 0.52, BODEN + 5.3, tz + sz * 0.52);
  for (let k = 0; k < 4; k++)
    b.mit(0, 0, tz, (k * Math.PI) / 2, () => {
      b.teil(quader(0.72, 0.2, 0.3), F.stein, 0, BODEN + 5.72, 0.55);
      for (const s of [-1, 1]) b.teil(quader(0.2, 0.2, 0.3), F.stein, s * 0.27, BODEN + 5.58, 0.55, { rz: s * 0.6 });
      b.teil(quader(0.7, 0.05, 0.06), F.holz, 0, BODEN + 5.05, 0.66);
    });
  pendelnd(
    b,
    0,
    BODEN + 5.62,
    tz,
    (u) => {
      u.teil(quader(0.6, 0.09, 0.12), F.holzDunkel, 0, 0, 0, K);
      u.teil(zylinder(0.13, 0.3, 0.4, 10), F.gold, 0, -0.26, 0, { metall: true, ...K });
      u.teil(kugel(0.06, 6, 5), F.gold, 0, -0.5, 0, { metall: true, ...K });
    },
    { achse: 'z', winkel: 0.42, tempo: 2.3 },
  );
  b.teil(kasten(1.52, 0.14, 1.52, 0.02), F.steinHell, 0, BODEN + 5.86, tz);
  // Spitzhelm mit Kreuz und Wetterhahn
  b.teil(pyramide(1.3, 2.6), F.schiefer, 0, BODEN + 5.92 + 1.3, tz, { name: 'dach', flach: true });
  b.teil(kugel(0.07, 8, 6), F.gold, 0, BODEN + 8.5, tz, { metall: true });
  b.teil(quader(0.26, 0.035, 0.035), F.gold, 0, BODEN + 8.72, tz, { metall: true });
  wetterhahn(b, 0, BODEN + 8.5, tz);
  const zeiger = turmUhr(b, { tz, y: TURM.uhrY, halb: TURM.uhrHalb - 0.04, grund: '#f3e9c8', schrift: '#3a1c10', rahmen: F.gold });
  // Fenster, Portal mit Bogensteinen
  gotik(b, 0, BODEN + 2.1, tz + 0.86, 0, 0.3, 0.5);
  for (const s of [-1, 1]) {
    gotik(b, s * 0.86, BODEN + 1.7, tz, (s * Math.PI) / 2, 0.26, 0.6);
    gotik(b, s * 0.45, BODEN + 4.45, tz + 0.79, 0, 0.14, 0.24);
  }
  tuer(b, 0, tz + 0.85, 0, F.holz, { w: 0.5, h: 0.95, rahmen: F.steinDunkel, bogen: true, beschlag: F.eisen, stufen: 2 });
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * Math.PI;
    b.teil(quader(0.1, 0.13, 0.06), i % 2 ? F.steinHell : F.stein, Math.cos(a) * 0.4, BODEN + 1.09 + Math.sin(a) * 0.4, tz + 0.88, { rz: a - Math.PI / 2 });
  }
  efeu(b, -0.5, BODEN + 0.2, tz + 0.86, 0, 0.5, 2.3, 7);
  efeu(b, 0.86, BODEN + 0.2, tz + 0.35, Math.PI / 2, 0.7, 1.8, 8);
  // Tauben
  vogelKreis(b, 0, BODEN + 6.6, tz, 1.5, F.tuch, { tempo: 0.8, hub: 0.3 });
  vogelKreis(b, 0, BODEN + 5.6, tz, 1.9, F.stahl, { tempo: 0.6, hub: 0.4 });
  vogelKreis(b, 0, BODEN + 7.4, tz, 1.1, F.tuch, { tempo: -0.9, hub: 0.25 });
  vogelSitz(b, 0.85, BODEN + 2.82, tz + 0.85, F.stahl, 0.6);
  // Friedhof: Grabsteine, Kreuze, Eibe, ewiges Licht, Mäuerchen
  const grab = (x: number, z: number, art: number, ry: number) =>
    b.mit(x, BODEN, z, ry, () => {
      if (art === 0) {
        b.teil(kasten(0.22, 0.34, 0.07, 0.03), F.steinDunkel, 0, 0.17, 0);
        b.teil(zylinder(0.11, 0.11, 0.07, 10), F.steinDunkel, 0, 0.34, 0, { rx: Math.PI / 2 });
      } else if (art === 1) {
        b.teil(quader(0.05, 0.5, 0.05), F.holz, 0, 0.25, 0);
        b.teil(quader(0.28, 0.05, 0.05), F.holz, 0, 0.36, 0);
      } else {
        b.teil(kasten(0.26, 0.1, 0.12, 0.02), F.stein, 0, 0.05, 0);
        b.teil(quader(0.07, 0.44, 0.07), F.steinHell, 0, 0.3, 0);
        b.teil(quader(0.26, 0.07, 0.07), F.steinHell, 0, 0.38, 0);
      }
      b.teil(quader(0.26, 0.03, 0.4), F.erde, 0, 0.012, 0.26);
      b.teil(ikosaeder(0.05, 0), F.efeu, 0.08, 0.05, 0.08, { flach: true });
    });
  grab(-1.65, 0.7, 0, 0.1);
  grab(-1.25, 1.1, 2, -0.15);
  grab(-1.85, 1.3, 1, 0.2);
  grab(1.5, 0.75, 1, -0.1);
  grab(1.85, 1.2, 0, 0.12);
  grab(1.3, 1.25, 2, 0.05);
  b.teil(zylinder(0.05, 0.07, 0.3, 6), F.holzDunkel, 1.95, BODEN + 0.15, -0.2);
  for (let i = 0; i < 3; i++) b.teil(kegel(0.34 - i * 0.08, 0.6, 7), i % 2 ? F.efeu : F.gruen, 1.95, BODEN + 0.5 + i * 0.36, -0.2, { flach: true });
  b.teil(kasten(0.16, 0.5, 0.16, 0.02), F.stein, -0.75, BODEN + 0.25, 1.55);
  b.teil(pyramide(0.22, 0.14), F.steinDunkel, -0.75, BODEN + 0.72, 1.55, { flach: true });
  for (const s of [-1, 1]) b.teil(quader(0.02, 0.14, 0.02), F.eisen, -0.75 + s * 0.06, BODEN + 0.57, 1.55 + s * 0.06);
  flamme(b, -0.75, BODEN + 0.5, 1.55, { s: 0.5, licht: 1.2 });
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.teil(kasten(0.5, 0.26, 0.16, 0.03), i % 2 ? F.stein : F.steinDunkel, s * 2.1, BODEN + 0.13, -1.6 + i * 0.6, { ry: Math.PI / 2 });
  wiese(b, -2.0, 0.4, -1.0, 1.7, 5, 11);
  wiese(b, 1.0, 0.4, 2.0, 1.7, 5, 12);
  return { rauch: [V(0, BODEN + 5.4, tz)], hoehe: 9.2, zeiger, anker: { turm: TURM } };
};

/** Zahnrad (Achse lokal z) */
function zahnrad(u: Bausatz, r: number, farbe: string) {
  u.teil(zylinder(r, r, 0.05, 12), farbe, 0, 0, 0, { rx: Math.PI / 2, ...K });
  for (let i = 0; i < 8; i++) u.teil(quader(r * 0.34, r * 0.3, 0.05), farbe, Math.cos((i * TAU) / 8) * r * 1.08, Math.sin((i * TAU) / 8) * r * 1.08, 0, { rz: (i * TAU) / 8 + Math.PI / 2, ...K });
  u.teil(zylinder(r * 0.3, r * 0.3, 0.09, 8), farbe, 0, 0, 0, { rx: Math.PI / 2, ...K });
  for (let i = 0; i < 4; i++) u.teil(quader(r * 0.22, r * 0.22, 0.07), farbe, Math.cos((i * TAU) / 4 + 0.4) * r * 0.62, Math.sin((i * TAU) / 4 + 0.4) * r * 0.62, 0, K);
}

/** Codehaus = Turm der Tüftler: schiefer Spitzhut, grün glimmende Fenster, laufende Zahnräder, Windrad, brodelnder Kessel */
const codehaus: Bauer = (b) => {
  platz(b);
  pfad(b, 0.9, -0.4);
  const tx = -0.4;
  const tz = -0.5;
  rundturm(b, tx, tz, 0.95, 2.2, F.steinDunkel, { fugen: '#5f5c55' });
  rundSteine(b, tx, tz, 0.985, BODEN, 2.3, 26, 31, F.stein, F.fuge);
  b.teil(zylinder(1.12, 0.95, 0.3, 16), F.holzDunkel, tx, BODEN + 2.3, tz);
  for (let i = 0; i < 12; i++) b.teil(quader(0.08, 0.14, 0.2), F.holz, tx + Math.sin((i * TAU) / 12) * 1.0, BODEN + 2.22, tz + Math.cos((i * TAU) / 12) * 1.0, { ry: (i * TAU) / 12 });
  b.teil(zylinder(1.05, 1.1, 1.0, 16), F.putzWarm, tx, BODEN + 2.95, tz);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    b.teil(quader(0.07, 1.0, 0.05), F.holz, tx + Math.sin(a) * 1.08, BODEN + 2.95, tz + Math.cos(a) * 1.08, { ry: a });
    b.teil(quader(0.78, 0.06, 0.04), F.holz, tx + Math.sin(a + Math.PI / 8) * 1.04, BODEN + 2.5, tz + Math.cos(a + Math.PI / 8) * 1.04, { ry: a + Math.PI / 8 });
    b.teil(quader(0.78, 0.06, 0.04), F.holz, tx + Math.sin(a + Math.PI / 8) * 1.01, BODEN + 3.4, tz + Math.cos(a + Math.PI / 8) * 1.01, { ry: a + Math.PI / 8 });
  }
  // schiefer Spitzhut mit Blitzfänger
  b.teil(kegel(1.3, 1.2, 12), F.lila, tx, BODEN + 4.05, tz, { name: 'dach' });
  b.teil(kegel(0.7, 1.2, 10), '#6a48a0', tx + 0.12, BODEN + 4.95, tz, { rz: -0.22, name: 'dach2' });
  b.teil(torus(0.74, 0.04), F.gold, tx, BODEN + 4.0, tz, { rx: Math.PI / 2, metall: true });
  b.teil(zylinder(0.012, 0.012, 0.5, 5), F.eisen, tx + 0.3, BODEN + 5.75, tz, { rz: -0.22 });
  pulsierend(b, tx + 0.36, BODEN + 6.02, tz, (u) => void u.teil(ikosaeder(0.09, 0), '#b8ffc8', 0, 0, 0, { leuchten: '#39d96a', flach: true, ...K }), { von: 0.7, bis: 1.25, tempo: 3.1 });
  b.licht(tx + 0.36, BODEN + 6.02, tz, 1.5);
  // grün glimmende Fenster, Fernrohr
  for (let i = 0; i < 3; i++) {
    const a = -0.7 + i * 0.7;
    fenster(b, tx + Math.sin(a) * 1.07, BODEN + 3.0, tz + Math.cos(a) * 1.07, a, { w: 0.26, h: 0.42, rahmen: F.holzDunkel, leuchten: '#7dff9a', kreuz: true });
  }
  fenster(b, tx, BODEN + 1.5, tz + 0.975, 0, { w: 0.24, h: 0.4, rahmen: F.steinHell, bogen: true });
  fenster(b, tx - 0.975, BODEN + 1.3, tz, -Math.PI / 2, { w: 0.24, h: 0.4, rahmen: F.steinHell, bogen: true });
  b.mit(tx + 0.85, BODEN + 3.75, tz + 0.55, 1.0, () => {
    b.teil(zylinder(0.06, 0.08, 0.7, 8), F.gold, 0, 0.2, 0.25, { rx: 1.0, metall: true });
    b.teil(zylinder(0.09, 0.09, 0.06, 8), F.eisen, 0, 0.39, 0.55, { rx: 1.0 });
    b.teil(kasten(0.3, 0.3, 0.3, 0.02), F.putzWarm, 0, 0, -0.05);
  });
  tuer(b, tx, tz + 0.94, 0, '#3a2a4a', { w: 0.44, h: 0.8, rahmen: F.holzDunkel, bogen: true, beschlag: F.gold });
  // Räderwerk an der Mauer
  const ga = 0.95;
  b.mit(tx + Math.sin(ga) * 1.0, BODEN + 1.25, tz + Math.cos(ga) * 1.0, ga, () => {
    b.teil(kasten(0.9, 0.75, 0.05, 0.02), F.holzDunkel, 0.08, 0.05, 0);
    drehend(b, -0.1, 0, 0.07, (u) => zahnrad(u, 0.24, F.gold), { tempo: 0.8 });
    drehend(b, 0.31, 0.16, 0.07, (u) => zahnrad(u, 0.14, F.stahl), { tempo: -1.37 });
    b.teil(zylinder(0.05, 0.05, 0.5, 6), F.eisen, 0.31, -0.1, 0.07);
  });
  // Windrad am Mast: treibt das Räderwerk
  b.teil(quader(0.07, 3.4, 0.07), F.holzDunkel, 1.55, BODEN + 1.7, -1.5);
  b.teil(quader(0.05, 0.05, 0.4), F.holz, 1.55, BODEN + 3.3, -1.35);
  drehend(
    b,
    1.55,
    BODEN + 3.3,
    -1.13,
    (u) => {
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        u.teil(quader(0.04, 0.7, 0.03), F.holzHell, Math.sin(a) * 0.35, Math.cos(a) * 0.35, 0, { rz: -a, ...K });
        u.teil(quader(0.2, 0.5, 0.012), F.holzHell, Math.sin(a) * 0.42 + Math.cos(a) * 0.11, Math.cos(a) * 0.42 - Math.sin(a) * 0.11, 0, { rz: -a, ...K });
      }
    },
    { tempo: 1.6 },
  );
  aushang(b, 'TÜFTLER', 0.42, BODEN + 1.55, -0.2, { farbe: '#cdb8e8' });
  // brodelnder Kessel über dem Feuer
  b.mit(1.4, BODEN, 0.85, 0, () => {
    for (let i = 0; i < 3; i++) b.teil(quader(0.04, 0.98, 0.04), F.holzDunkel, Math.sin((i * TAU) / 3) * 0.27, 0.46, Math.cos((i * TAU) / 3) * 0.27, { rz: -Math.sin((i * TAU) / 3) * 0.3, rx: Math.cos((i * TAU) / 3) * 0.3 });
    b.teil(kugel(0.24, 10, 8), F.dunkel, 0, 0.36, 0, { sy: 0.8 });
    b.teil(torus(0.2, 0.025), F.eisen, 0, 0.5, 0, { rx: Math.PI / 2 });
    b.teil(zylinder(0.19, 0.19, 0.02, 12), '#7dff9a', 0, 0.5, 0, { leuchten: '#39d96a' });
    pulsierend(
      b,
      0,
      0.51,
      0,
      (u) => {
        for (const [px, pz, r] of [[0.06, 0.03, 0.05], [-0.07, -0.04, 0.04], [0.0, -0.09, 0.03], [-0.03, 0.09, 0.035]] as const) u.teil(kugel(r, 6, 4), '#b8ffc8', px, 0, pz, { leuchten: '#39d96a', ...K });
      },
      { von: 0.3, bis: 1.3, tempo: 4.3 },
    );
    for (let i = 0; i < 4; i++) b.teil(zylinder(0.03, 0.03, 0.3, 5), F.holz, 0, 0.04, 0, { rz: Math.PI / 2, ry: i * 0.8 });
    flamme(b, 0, 0.05, 0, { s: 0.9, licht: 1.4 });
  });
  // Werkbank mit Rechenbrett, Fläschchen, Folianten
  b.mit(0.85, BODEN, 1.6, 0.15, () => {
    b.teil(kasten(0.7, 0.05, 0.3, 0.01), F.holzHell, 0, 0.4, 0);
    for (const s of [-1, 1]) b.teil(quader(0.05, 0.4, 0.26), F.holz, s * 0.3, 0.2, 0);
    b.teil(quader(0.03, 0.3, 0.03), F.holzDunkel, -0.3, 0.58, -0.1);
    b.teil(quader(0.03, 0.3, 0.03), F.holzDunkel, 0.02, 0.58, -0.1);
    for (let r = 0; r < 3; r++) {
      b.teil(quader(0.32, 0.012, 0.012), F.eisen, -0.14, 0.49 + r * 0.09, -0.1);
      for (let i = 0; i < 4; i++) b.teil(kugel(0.028, 5, 4), [F.rot, F.gold, F.blau][r]!, -0.26 + i * (0.05 + r * 0.02), 0.49 + r * 0.09, -0.1);
    }
    for (const [fx, f] of [[0.14, F.rot], [0.24, '#7dff9a'], [0.31, F.gold]] as const) {
      b.teil(kugel(0.045, 6, 5), f, fx, 0.47, 0.03, { glanz: true });
      b.teil(zylinder(0.015, 0.015, 0.07, 5), f, fx, 0.53, 0.03, { glanz: true });
    }
  });
  const buch = [F.rot, F.blau, F.gruen];
  for (let i = 0; i < 3; i++) b.teil(kasten(0.22, 0.06, 0.16, 0.01), buch[i]!, 0.3, BODEN + 0.03 + i * 0.06, 1.45, { ry: i * 0.5 });
  vogelSitz(b, 0.42, BODEN + 1.78, 0.42, F.dunkel, 1.2, 1.1);
  katze(b, -1.5, BODEN, 1.2, 0.5, F.dunkel);
  wiese(b, -2.0, 0.6, -1.1, 1.7, 4, 14);
  return { rauch: [V(1.4, BODEN + 0.8, 0.85), V(tx - 0.4, BODEN + 4.6, tz - 0.5)], hoehe: 6.3 };
};

/** Atelier = Werkstatt des Malers, Färbers und Steinmetzen: Staffelei, bunte Tücher im Wind, Töpferscheibe, Statue */
const atelier: Bauer = (b) => {
  platz(b);
  pfad(b, 1.0, 0.5);
  const h = fwHaus(b, { bw: 2.6, bt: 1.9, x: 0.3, z: -0.45, dach: '#7a5a3a', putz: '#f3ecd8', tuerX: 0.2, fensterUnten: [-0.85], blumen: true, laeden: F.lila, saat: 15 });
  // großes Nordlicht-Fenster im Dach, bunte Scheiben
  b.teil(kasten(0.96, 0.05, 0.62, 0.01), F.holzDunkel, 0.3, BODEN + 2.56, 0.21, { rx: 0.62 });
  fenster(b, 0.3, BODEN + 2.57, 0.24, 0, { w: 0.78, h: 0.44, rahmen: F.holzDunkel, kreuz: true });
  [F.rot, F.gold, F.blau, F.gruen].forEach((f, i) => b.teil(quader(0.1, 0.1, 0.012), f, 0.01 + i * 0.19, BODEN + 2.86, 0.28, { leuchten: f }));
  aushang(b, 'MALER', 1.72, BODEN + 1.52, 0.5, {
    farbe: '#f3ecd8',
    zeichen: (u) => {
      [F.rot, F.gold, F.blau].forEach((f, i) => u.teil(kugel(0.035, 5, 4), f, 0, -0.5, -0.1 + i * 0.1, K));
    },
  });
  wandfackel(b, 1.05, BODEN + 0.52, 0.5);
  // Staffelei mit Landschaftsbild
  b.mit(-1.45, BODEN, 1.3, 0.55, () => {
    for (const s of [-1, 1]) b.teil(quader(0.04, 1.1, 0.04), F.holzHell, s * 0.2, 0.54, 0.05, { rz: s * 0.12 });
    b.teil(quader(0.04, 1.05, 0.04), F.holzHell, 0, 0.5, -0.18, { rx: -0.3 });
    b.teil(quader(0.5, 0.03, 0.06), F.holzHell, 0, 0.48, 0.09);
    b.teil(kasten(0.62, 0.5, 0.03, 0.01), F.tuch, 0, 0.75, 0.09);
    b.teil(quader(0.54, 0.2, 0.012), '#8fc4e8', 0, 0.87, 0.11);
    b.teil(quader(0.54, 0.22, 0.012), F.efeuHell, 0, 0.66, 0.11);
    b.teil(pyramide(0.2, 0.16), F.stahl, -0.1, 0.84, 0.112, { sz: 0.06 });
    b.teil(pyramide(0.14, 0.11), F.stahl, 0.04, 0.82, 0.113, { sz: 0.06 });
    b.teil(zylinder(0.055, 0.055, 0.012, 10), F.gold, 0.16, 0.9, 0.118, { rx: Math.PI / 2 });
    b.teil(quader(0.07, 0.09, 0.012), F.ziegel, 0.14, 0.7, 0.118);
  });
  // Hocker mit Palette und Pinseln, Farbtöpfe, Farbkleckse
  b.teil(zylinder(0.13, 0.11, 0.3, 8), F.holz, -0.95, BODEN + 0.15, 1.6);
  b.teil(zylinder(0.14, 0.14, 0.02, 10), F.holzHell, -0.95, BODEN + 0.31, 1.6, { sx: 1.25 });
  const farben = [F.rot, F.blau, F.gold, F.gruen];
  farben.forEach((f, i) => {
    b.teil(kugel(0.03, 5, 4), f, -1.03 + i * 0.055, BODEN + 0.33, 1.57 + (i % 2) * 0.06, { sy: 0.5 });
    b.teil(zylinder(0.06, 0.05, 0.1, 8), F.holzHell, -0.55 + i * 0.15, BODEN + 0.05, 1.68);
    b.teil(zylinder(0.05, 0.05, 0.012, 8), f, -0.55 + i * 0.15, BODEN + 0.105, 1.68);
    b.teil(zylinder(0.07 + (i % 2) * 0.04, 0.07 + (i % 2) * 0.04, 0.008, 8), f, -1.8 + i * 0.32, BODEN + 0.006, 0.75 + ((i * 7) % 3) * 0.2);
  });
  // gefärbte Tücher trocknen auf der Leine
  waescheleine(b, -1.72, BODEN, 0.15, Math.PI / 2 - 0.15, 1.5, [F.rot, F.gold, F.blau, F.lila]);
  // Töpferscheibe: der Krug dreht sich
  b.teil(zylinder(0.05, 0.07, 0.3, 6), F.holzDunkel, 1.55, BODEN + 0.15, 1.05);
  drehend(
    b,
    1.55,
    BODEN + 0.3,
    1.05,
    (u) => {
      u.teil(zylinder(0.2, 0.2, 0.04, 10), F.holz, 0, 0.02, 0, K);
      u.teil(zylinder(0.07, 0.1, 0.16, 8), F.ziegel, 0, 0.12, 0, K);
      u.teil(zylinder(0.05, 0.07, 0.07, 8), F.ziegel, 0, 0.23, 0, K);
      u.teil(quader(0.03, 0.02, 0.03), F.ziegel, 0.11, 0.07, 0, K);
    },
    { achse: 'y', tempo: 4 },
  );
  for (let i = 0; i < 3; i++) b.teil(zylinder(0.07 - i * 0.01, 0.05, 0.13 + i * 0.04, 7), i % 2 ? F.ziegel : F.ziegelDunkel, 1.85, BODEN + 0.07 + i * 0.02, 0.8 + i * 0.17);
  // halbfertige Statue im Holzgerüst, Steinblock mit Meißel
  b.mit(1.75, BODEN, 1.55, -0.3, () => {
    b.teil(kasten(0.4, 0.26, 0.4, 0.02), F.steinHell, 0, 0.13, 0);
    b.teil(kasten(0.26, 0.5, 0.2, 0.06), F.steinHell, 0, 0.5, 0);
    b.teil(kugel(0.11, 8, 6), F.steinHell, 0, 0.86, 0);
    b.teil(quader(0.3, 0.1, 0.12), F.stein, 0, 0.62, 0.02);
    b.teil(quader(0.02, 0.2, 0.02), F.eisen, 0.16, 0.75, 0.08, { rz: 0.9 });
  });
  for (let i = 0; i < 5; i++) b.teil(ikosaeder(0.035, 0), F.steinHell, 1.4 + ((i * 37) % 10) * 0.035, BODEN + 0.02, 1.35 + ((i * 53) % 10) * 0.035, { flach: true });
  katze(b, -0.2, BODEN, 1.5, 1.9, F.tuch);
  wiese(b, -2.0, -0.4, -1.4, 0.0, 3, 16);
  return { rauch: [h.schlot], hoehe: h.hoehe + 0.3 };
};

/** Hafen: Kai mit Tretradkran, eine Kogge schaukelt im Becken, Ruderboot, Räucherofen, Wechseltisch der Fernhändler */
const hafen: Bauer = (b) => {
  b.teil(kasten(PLATZ, 0.14, PLATZ, 0.05), F.steinDunkel, 0, 0.07, 0);
  b.teil(kasten(PLATZ - 0.1, 0.16, PLATZ - 0.1, 0.04), F.pflaster, 0, 0.08, 0);
  b.teil(quader(PLATZ - 0.7, 0.02, 2.75), F.wasser, 0, 0.172, -0.78, { glanz: true, ...K });
  b.teil(kasten(PLATZ - 0.7, 0.22, 1.7, 0.03), F.pflaster, 0, 0.11, 1.3);
  b.teil(kasten(PLATZ - 0.6, 0.12, 0.18, 0.02), F.steinDunkel, 0, 0.22, 0.47);
  const r = zufall(71);
  for (let i = 0; i < 16; i++) b.teil(quader(0.24 + r() * 0.12, 0.014, 0.18 + r() * 0.08), r() < 0.5 ? F.stein : F.steinDunkel, -1.95 + r() * 3.9, 0.225, 0.7 + r() * 1.25, { ry: r() * 0.4 });
  const Y = 0.22;
  // Steg auf Pfählen
  b.teil(kasten(0.7, 0.07, 1.6, 0.01), F.holz, -1.5, Y + 0.06, -0.35);
  for (let i = 0; i < 7; i++) b.teil(quader(0.7, 0.012, 0.014), F.holzDunkel, -1.5, Y + 0.1, -1.05 + i * 0.23);
  for (const pz of [0.3, -0.3, -0.95]) for (const s of [-1, 1]) b.teil(zylinder(0.055, 0.055, 0.6, 6), F.holzDunkel, -1.5 + s * 0.32, Y + 0.05, pz);
  // Kogge – schaukelt auf dem Wasser
  wippend(
    b,
    0.5,
    0.13,
    -1.05,
    (u) => {
      u.teil(kasten(1.9, 0.42, 0.72, 0.16), F.holz, 0, 0.2, 0);
      for (const yy of [0.1, 0.24]) u.teil(quader(1.86, 0.025, 0.735), F.holzDunkel, 0, yy, 0);
      u.teil(kasten(1.95, 0.08, 0.78, 0.03), F.holzDunkel, 0, 0.4, 0);
      u.teil(kasten(0.52, 0.3, 0.72, 0.03), F.holzHell, -0.72, 0.58, 0);
      u.teil(kasten(0.36, 0.2, 0.62, 0.03), F.holzHell, 0.8, 0.52, 0);
      for (let i = 0; i < 4; i++) for (const s of [-1, 1]) u.teil(quader(0.09, 0.09, 0.05), F.holzDunkel, -0.9 + i * 0.12, 0.77, s * 0.34);
      u.teil(quader(0.6, 0.05, 0.05), F.holzDunkel, 1.25, 0.6, 0, { rz: 0.35 });
      u.teil(quader(0.05, 0.45, 0.16), F.holzDunkel, -0.98, 0.12, 0);
      u.teil(zylinder(0.035, 0.05, 2.0, 6), F.holzDunkel, 0.05, 1.4, 0);
      u.teil(quader(0.04, 0.04, 1.25), F.holzDunkel, 0.05, 2.02, 0);
      u.teil(zylinder(0.11, 0.08, 0.12, 8), F.holzDunkel, 0.05, 2.2, 0);
      u.teil(kasten(0.04, 0.98, 1.12, 0.012), F.tuch, 0.11, 1.5, 0, { name: 'dach' });
      for (const sz of [-0.3, 0.3]) u.teil(quader(0.012, 0.98, 0.2), F.rot, 0.134, 1.5, sz, { name: 'dach2' });
      for (const s of [-1, 1]) {
        u.teil(quader(0.012, 1.85, 0.012), F.tuch, 0.05 - 0.25, 1.32, s * 0.19, { rx: -s * 0.2, rz: -0.27, ...K });
        u.teil(quader(0.012, 1.85, 0.012), F.tuch, 0.05 + 0.25, 1.32, s * 0.19, { rx: -s * 0.2, rz: 0.27, ...K });
      }
      for (let i = -2; i <= 2; i++) u.teil(zylinder(0.08, 0.08, 0.02, 8), i % 2 ? F.rot : F.holzHell, i * 0.3, 0.3, 0.37, { rx: Math.PI / 2 });
      u.teil(quader(0.2, 0.16, 0.2), F.holzHell, 0.42, 0.52, 0.1);
      u.teil(quader(0.16, 0.12, 0.16), F.holzHell, 0.38, 0.5, -0.14, { ry: 0.4 });
      fahne(u, 0.05, 2.5, 0, F.rot, { w: 0.34, h: 0.18 });
      u.teil(zylinder(0.01, 0.01, 0.34, 4), F.holzDunkel, 0.05, 2.42, 0);
    },
    { hub: 0.03, tempo: 1.1, schaukel: 0.035, ry: 0.12 },
  );
  // Ruderboot am Steg
  wippend(
    b,
    -0.75,
    0.15,
    -0.15,
    (u) => {
      u.teil(kasten(0.75, 0.16, 0.32, 0.07), F.holzHell, 0, 0.08, 0, K);
      u.teil(quader(0.6, 0.02, 0.24), F.holzDunkel, 0, 0.15, 0, K);
      for (const s of [-1, 1]) u.teil(quader(0.05, 0.03, 0.3), F.holzDunkel, s * 0.15, 0.17, 0, K);
      u.teil(quader(0.03, 0.03, 0.75), F.holzDunkel, 0.05, 0.2, 0.05, { ry: 0.5, rx: 0.15, ...K });
    },
    { hub: 0.025, tempo: 1.5, schaukel: 0.07, ry: 1.2 },
  );
  // Tretradkran: das Rad dreht sich, die Last pendelt über dem Wasser
  b.mit(1.55, Y, 1.05, 0, () => {
    b.teil(kasten(0.74, 0.95, 0.74, 0.03), F.holz, 0, 0.475, 0);
    for (let i = -2; i <= 2; i++) b.teil(quader(0.014, 0.95, 0.014), F.holzDunkel, i * 0.15, 0.475, 0.375);
    kegeldach(b, 0, 0.95, 0, 0.62, 0.5, F.ziegel, { ecken: 4, name: 'dach2' });
    b.teil(quader(0.08, 0.08, 1.75), F.holzDunkel, 0, 1.38, -0.7, { rx: 0.5 });
    b.teil(quader(0.05, 0.05, 0.9), F.holz, 0, 1.0, -0.6, { rx: 0.95 });
    drehend(
      b,
      0.4,
      0.5,
      0,
      (u) => {
        u.teil(torus(0.4, 0.035), F.holzDunkel, 0, 0, 0, K);
        for (let i = 0; i < 4; i++) u.teil(quader(0.78, 0.035, 0.03), F.holzDunkel, 0, 0, 0, { rz: (i * Math.PI) / 4, ...K });
        u.teil(zylinder(0.06, 0.06, 0.1, 6), F.holzDunkel, 0, 0, 0, { rx: Math.PI / 2, ...K });
      },
      { tempo: 0.7, ry: Math.PI / 2 },
    );
    pendelnd(
      b,
      0,
      1.78,
      -1.42,
      (u) => {
        u.teil(quader(0.012, 0.85, 0.012), F.tuch, 0, -0.42, 0, K);
        u.teil(kasten(0.28, 0.24, 0.28, 0.02), F.holzHell, 0, -0.96, 0, K);
        u.teil(quader(0.29, 0.03, 0.29), F.tuch, 0, -0.96, 0, K);
      },
      { achse: 'x', winkel: 0.08, tempo: 1.2 },
    );
  });
  // Räucherofen mit Fischen
  b.teil(kasten(0.5, 0.62, 0.46, 0.03), F.steinDunkel, -1.82, Y + 0.31, 0.98);
  b.teil(quader(0.3, 0.28, 0.03), F.dunkel, -1.82, Y + 0.3, 1.215);
  b.teil(quader(0.56, 0.05, 0.52), F.stein, -1.82, Y + 0.64, 0.98);
  const ofen = schlot(b, -1.82, Y + 0.64, 0.92, 0.5);
  for (const s of [-1, 1]) b.teil(quader(0.04, 0.8, 0.04), F.holzDunkel, -1.15 + s * 0.3, Y + 0.4, 0.8);
  b.teil(quader(0.66, 0.03, 0.03), F.holz, -1.15, Y + 0.8, 0.8);
  wehend(
    b,
    -1.15,
    Y + 0.8,
    0.8,
    (u) => {
      for (let i = 0; i < 5; i++) u.teil(kugel(0.04, 5, 4), F.stahl, -0.24 + i * 0.12, -0.13, 0, { sy: 2.6, sz: 0.5, ...K });
    },
    { staerke: 0.1, tempo: 1.4 },
  );
  // Wechseltisch: Münzstapel, Waage, Geldkassette
  b.mit(0.25, Y, 1.45, -0.1, () => {
    b.teil(kasten(0.8, 0.05, 0.4, 0.01), F.holzHell, 0, 0.42, 0);
    for (const s of [-1, 1]) b.teil(quader(0.05, 0.42, 0.34), F.holz, s * 0.33, 0.21, 0);
    b.teil(quader(0.82, 0.3, 0.012), F.blau, 0, 0.3, 0.2);
    b.teil(quader(0.82, 0.04, 0.014), F.gold, 0, 0.17, 0.2);
    for (let i = 0; i < 4; i++) b.teil(zylinder(0.04, 0.04, 0.03 + i * 0.025, 8), F.gold, -0.3 + i * 0.1, 0.46 + i * 0.0125, 0.06, { metall: true });
    b.teil(kasten(0.2, 0.13, 0.15, 0.02), F.eisen, 0.24, 0.51, -0.05);
    b.teil(zylinder(0.012, 0.012, 0.22, 5), F.gold, -0.02, 0.56, -0.08, { metall: true });
    b.teil(quader(0.26, 0.014, 0.014), F.gold, -0.02, 0.66, -0.08, { metall: true });
    for (const s of [-1, 1]) b.teil(zylinder(0.05, 0.03, 0.02, 8), F.gold, -0.02 + s * 0.12, 0.56, -0.08, { metall: true });
  });
  // Fässer, Kisten, Taurollen, Poller, Anker, Schild
  fass(b, -0.5, Y, 1.5);
  fass(b, -0.22, Y, 1.7, 0.9);
  fass(b, -0.38, Y + 0.34, 1.6, 0.85);
  kiste(b, 0.95, Y, 1.62, 1.0);
  kiste(b, 0.95, Y + 0.24, 1.6, 0.7, F.holzHell, 0.7);
  for (const fx of [-0.9, 0.4, 2.02]) {
    b.teil(zylinder(0.07, 0.08, 0.3, 8), F.holzDunkel, fx, Y + 0.15, 0.62);
    b.teil(torus(0.085, 0.022), F.tuch, fx, Y + 0.2, 0.62, { rx: Math.PI / 2 });
  }
  for (let i = 0; i < 3; i++) b.teil(torus(0.13 - i * 0.02, 0.028), F.tuch, 1.0, Y + 0.03 + i * 0.05, 0.85, { rx: Math.PI / 2 });
  b.mit(-0.35, Y, 0.85, 0.4, () => {
    b.teil(quader(0.04, 0.55, 0.04), F.eisen, 0, 0.3, 0, { rz: 0.25 });
    b.teil(torus(0.16, 0.025), F.eisen, 0.07, 0.1, 0, { rz: 0.25 });
    b.teil(quader(0.24, 0.035, 0.035), F.eisen, -0.06, 0.5, 0, { rz: 0.25 });
    b.teil(torus(0.05, 0.015), F.eisen, -0.09, 0.6, 0);
  });
  schild(b, 'HAFEN', 2.0, Y + 1.25, 0.9, -Math.PI / 2 + 0.0, 0.7, 0.22, { grund: F.holzHell, schrift: '#2a1c10', rahmen: F.holzDunkel });
  b.teil(quader(0.05, 1.4, 0.05), F.holzDunkel, 2.03, Y + 0.7, 0.9);
  feuerkorb(b, 2.05, Y, 1.5, 1.25);
  // Möwen
  vogelKreis(b, 0.3, 3.0, -0.8, 1.7, F.tuch, { tempo: 0.55, hub: 0.3, s: 1.2 });
  vogelKreis(b, -0.2, 2.4, -0.4, 1.2, F.tuch, { tempo: -0.75, hub: 0.2, s: 1.1 });
  vogelSitz(b, 0.4, Y + 0.3, 0.62, F.tuch, -1.5, 1.1);
  return { rauch: [ofen], hoehe: 3.4 };
};

/** E284 – Schachhaus: Burgturm geformt wie die Turm-Figur (Fuß, Schaft, Kragen, Zinnen), Wachstube, Gartenschach auf dem Burghof */
const schachhaus: Bauer = (b) => {
  platz(b, F.pflaster, true);
  // Burgmauer hinten mit Zinnen und Wehrgang
  b.teil(kasten(4.1, 1.05, 0.34, 0.03), F.stein, -0.15, BODEN + 0.525, -1.95);
  steine(b, 4.0, 1.0, -0.15, BODEN, -1.77, 0, { saat: 284 });
  for (let i = 0; i < 10; i++) b.teil(kasten(0.22, 0.22, 0.34, 0.015), F.steinHell, -2.0 + i * 0.41, BODEN + 1.16, -1.95, { name: i % 2 ? 'dach2' : undefined });
  efeu(b, -1.75, BODEN, -1.76, 0, 0.6, 0.9, 284);
  // Wachstube an der Mauer, mit Esse
  b.mit(-1.35, 0, -1.25, 0, () => {
    b.teil(kasten(1.25, 0.95, 0.9, 0.02), F.putz, 0, BODEN + 0.475, 0);
    fachwerk(b, 1.25, 0.95, BODEN, 0.45, 0, F.holzDunkel, { felder: 3, streben: true });
    satteldach(b, 1.25, 0.9, 0.5, BODEN + 0.95, F.ziegel, { giebel: F.putz, ueberstand: 0.12 });
    butzen(b, -0.3, BODEN + 0.55, 0.46, 0, { w: 0.28, h: 0.32, laeden: F.rot });
    tuer(b, 0.3, 0.46, 0, F.holz, { w: 0.32, h: 0.66, rahmen: F.holzDunkel, bogen: true });
  });
  const esse = schlot(b, -1.75, BODEN + 1.0, -1.45, 0.75);
  // Der Turm: wie eine Turm-Figur, aus Stein
  const tx = 1.15;
  const tz = -0.85;
  b.mit(tx, BODEN, tz, 0, () => {
    b.teil(zylinder(0.95, 1.02, 0.22, 16), F.steinDunkel, 0, 0.11, 0);
    b.teil(zylinder(0.86, 0.92, 0.14, 16), F.stein, 0, 0.29, 0);
    b.teil(zylinder(0.74, 0.8, 0.1, 16), F.steinHell, 0, 0.41, 0);
    b.teil(zylinder(0.6, 0.7, 2.3, 16), F.stein, 0, 1.6, 0);
    rundSteine(b, 0, 0, 0.66, 0.4, 2.2, 26, 284);
    b.teil(zylinder(0.64, 0.64, 0.06, 16), F.steinDunkel, 0, 1.55, 0, K);
    b.teil(zylinder(0.86, 0.6, 0.36, 16), F.steinHell, 0, 2.93, 0);
    b.teil(zylinder(0.78, 0.78, 0.06, 16), F.schiefer, 0, 3.12, 0, { name: 'dach' });
    for (let k = 0; k < 8; k++) {
      const a = (k * TAU) / 8;
      b.teil(kasten(0.34, 0.32, 0.2, 0.015), F.steinHell, Math.cos(a) * 0.75, 3.27, Math.sin(a) * 0.75, { ry: -a + Math.PI / 2 });
      b.teil(quader(0.36, 0.04, 0.22), F.schiefer, Math.cos(a) * 0.75, 3.45, Math.sin(a) * 0.75, { ry: -a + Math.PI / 2, name: 'dach2' });
    }
    // Tor, Fenster, Schießscharten, Banner
    tuer(b, 0, 0.66, 0, F.holz, { w: 0.42, h: 0.72, rahmen: F.steinDunkel, bogen: true, y0: 0.08 });
    b.teil(kasten(0.7, 0.08, 0.3, 0.01), F.steinDunkel, 0, 0.04, 0.82);
    gotik(b, 0, 1.95, 0.6, 0, 0.24, 0.42);
    gotik(b, 0.6, 1.25, 0, Math.PI / 2, 0.2, 0.36);
    gotik(b, -0.6, 2.1, 0, -Math.PI / 2, 0.2, 0.36);
    scharte(b, -0.32, 1.15, 0.52, -0.55);
    b.licht(0, 1.95, 0.85, 1.1);
    banner(b, 0.42, 2.55, 0.45, 0.6, F.rot, 0.62, 0.26);
    wandfackel(b, -0.36, 0.78, 0.55, -0.5);
    // Fahne mit dem Schachbrett, darunter der goldene Springer als Wetterfahne
    b.teil(zylinder(0.02, 0.025, 1.05, 6), F.holzDunkel, 0, 3.6, 0);
    b.lebendig(0, 4.0, 0, (f) => {
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) f.teil(quader(0.11, 0.11, 0.014), (i + j) % 2 ? F.dunkel : F.tuch, 0.06 + i * 0.11, 0.055 - j * 0.11, 0, K);
    }, (obj, t) => {
      obj.rotation.y = Math.sin(t * 2.1) * 0.35 + Math.sin(t * 5.3) * 0.08;
    });
    drehend(b, 0, 3.32, 0, (u) => {
      schachfigur(u, 'springer', 0.32, 0, 0, F.gold, 0.55, Math.PI / 2);
    }, { achse: 'y', tempo: 0.25 });
  });
  // Gartenschach: 8 × 8 Steinplatten, geschnitzte Holzfiguren in einer Partie
  const feld = 0.2;
  const bx = -0.8;
  const bz = 0.85;
  b.teil(kasten(feld * 8 + 0.16, 0.05, feld * 8 + 0.16, 0.02), F.steinDunkel, bx, BODEN + 0.025, bz);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) b.teil(quader(feld - 0.014, 0.02, feld - 0.014), (i + j) % 2 ? F.holzDunkel : F.putz, bx - 0.7 + i * feld, BODEN + 0.055, bz - 0.7 + j * feld, K);
  const auf = (i: number, j: number) => [bx - 0.7 + i * feld, BODEN + 0.065, bz - 0.7 + j * feld] as const;
  const weiss = '#e9dcbc';
  const schwarz = '#3a2616';
  const stellung: [Parameters<typeof schachfigur>[1], number, number, string][] = [
    ['koenig', 6, 7, weiss], ['turm', 5, 7, weiss], ['bauer', 5, 6, weiss], ['bauer', 6, 6, weiss], ['bauer', 7, 5, weiss], ['springer', 2, 5, weiss], ['laeufer', 3, 4, weiss],
    ['koenig', 6, 0, schwarz], ['dame', 3, 1, schwarz], ['turm', 0, 0, schwarz], ['bauer', 0, 1, schwarz], ['bauer', 5, 1, schwarz], ['bauer', 6, 1, schwarz], ['springer', 5, 2, schwarz],
  ];
  for (const [art, i, j, f] of stellung) {
    const [x, y, z] = auf(i, j);
    schachfigur(b, art, x, y, z, f, 0.68, f === schwarz ? Math.PI : 0);
  }
  // geschlagene Figuren am Rand, ein Bauer wippt ungeduldig
  b.teil(zylinder(0.04, 0.065, 0.11, 8), schwarz, bx - 1.0, BODEN + 0.05, bz + 0.6, { rz: Math.PI / 2 });
  schachfigur(b, 'bauer', bx - 0.98, BODEN, bz + 0.25, weiss, 0.6);
  wippend(b, bx + 1.02, BODEN, bz - 0.5, (u) => schachfigur(u, 'bauer', 0, 0, 0, weiss, 0.75), { hub: 0.04, tempo: 1.6, schaukel: 0.08 });
  // Sanduhr statt Schachuhr: auf einem Fass, sie dreht sich langsam
  fass(b, 0.55, BODEN, 1.62, 1.0, F.holz, F.eisen);
  drehend(b, 0.55, BODEN + 0.52, 1.62, (u) => {
    for (const s of [-1, 1]) u.teil(zylinder(0.09, 0.09, 0.025, 8), F.holzDunkel, 0, s * 0.13, 0, K);
    for (const s of [-1, 1]) u.teil(kegel(0.07, 0.11, 8), F.stahl, 0, s * 0.06, 0, { rx: s > 0 ? 0 : Math.PI, transparent: 0.55, ...K });
    u.teil(kegel(0.045, 0.06, 8), F.gold, 0, -0.085, 0, K);
    for (const q of [-1, 1]) u.teil(quader(0.02, 0.27, 0.02), F.holzDunkel, q * 0.08, 0, 0, K);
  }, { achse: 'z', tempo: 0.35 });
  tischBank(b, 1.55, BODEN, 0.95, Math.PI / 2);
  feuerkorb(b, -2.0, BODEN, 1.85, 0.85);
  katze(b, 0.45, BODEN, 0.15, -0.6, F.dunkel);
  huhn(b, 1.0, 1.85, 2.2);
  huhn(b, 0.95, 0.4, -0.6, F.holzHell);
  wiese(b, 1.2, 1.6, 2.0, 1.95, 3, 284);
  return { rauch: [esse], hoehe: BODEN + 4.2 };
};

/** Jedes weitere Gebäude: Bürgerhaus, Giebelhaus mit Schuppen, Bauernkate, Wohnturm, Schmiede oder Mühle mit Wasserrad (fest aus rnd) */
const haus: Bauer = (b, g, rnd) => {
  platz(b);
  const form = Math.floor(rnd() * 6) % 6;
  const dach = [F.ziegel, F.ziegelDunkel, F.schiefer][Math.floor(rnd() * 3)]!;
  const putz = [F.putz, F.putzWarm, '#e9dcc0', '#f3ecd8'][Math.floor(rnd() * 4)]!;
  const laeden = [F.gruen, F.blau, F.rot, F.holz][Math.floor(rnd() * 4)]!;
  const saat = Math.floor(rnd() * 900) + 20;
  const name = g.name.toUpperCase().slice(0, 12);
  let erg: { hoehe: number; schlot: THREE.Vector3 };
  let rauch: THREE.Vector3[] | null = null;
  let extra = 0.3;
  if (form === 0) {
    // Bürgerhaus mit Gaube, Blumenkästen, Efeu
    pfad(b, 0.8);
    erg = fwHaus(b, { bw: 2.5 + rnd() * 0.6, bt: 1.9, z: -0.45, dach, putz, fensterUnten: [-0.85, 0.85], blumen: true, gaube: true, efeu: -1.25, laeden, hahn: rnd() < 0.5, saat });
    aushang(b, name, 1.5, BODEN + 1.52, 0.6);
    waescheleine(b, -1.95, BODEN, 0.9, Math.PI / 2, 1.3);
    holzstoss(b, 1.75, BODEN, 0.85, Math.PI / 2);
    fass(b, 1.35, BODEN, 0.85, 0.9);
    katze(b, 1.35, BODEN + 0.31, 0.85, 1.0, F.eisen);
  } else if (form === 1) {
    // schmales Giebelhaus mit angebautem Schuppen und Karren
    pfad(b, 1.0, -0.5, 0.6);
    erg = fwHaus(b, { bw: 1.95, bt: 2.3, x: -0.5, z: -0.5, h1: 1.1, h2: 1.1, giebel: true, dach, putz, dachH: 1.35, fensterUnten: [-0.6], tuerX: 0.3, blumen: true, laeden, hahn: true, saat });
    b.teil(kasten(1.25, 1.0, 1.6, 0.02), F.holz, 1.15, BODEN + 0.5, -0.6);
    for (let i = -3; i <= 3; i++) b.teil(quader(0.014, 1.0, 0.014), F.holzDunkel, 1.15 + i * 0.17, BODEN + 0.5, 0.205);
    b.teil(kasten(0.6, 0.78, 0.04, 0.01), F.holzDunkel, 1.2, BODEN + 0.39, 0.21);
    for (const s of [-1, 1]) b.teil(quader(0.6, 0.04, 0.012), F.eisen, 1.2, BODEN + 0.39 + s * 0.22, 0.235);
    b.teil(kasten(1.45, 0.08, 1.8, 0.02), dunkler(dach, 0.05), 1.17, BODEN + 1.12, -0.6, { rz: -0.22, name: 'dach2' });
    aushang(b, name, -1.4, BODEN + 1.6, 0.74);
    karren(b, 1.3, BODEN, 1.15, -0.5, 'heu');
    holzstoss(b, 0.25, BODEN, 0.95, 0.2, 2);
    huhn(b, 0.6, 1.55, 2.0);
  } else if (form === 2) {
    // Bauernkate mit Strohdach, Gemüsegarten, Schweinekoben
    pfad(b, 0.8, -0.3);
    erg = fwHaus(b, { bw: 2.7, bt: 2.0, x: -0.3, z: -0.5, h1: 1.35, h2: 0, dach: F.stroh, dachH: 1.4, unten: putz, fensterUnten: [-0.9, 0.9], blumen: true, laeden, saat });
    aushang(b, name, -1.5, BODEN + 1.05, 0.5);
    b.teil(kasten(0.9, 0.06, 0.9, 0.01), '#6b4f35', -1.65, BODEN + 0.03, 1.25);
    for (let i = 0; i < 9; i++) b.teil(ikosaeder(0.07, 0), i % 2 ? F.efeu : F.efeuHell, -1.9 + (i % 3) * 0.25, BODEN + 0.1, 1.0 + Math.floor(i / 3) * 0.25, { flach: true });
    for (let i = 0; i < 3; i++) b.teil(kugel(0.06, 6, 4), '#d9702a', -1.9 + i * 0.25, BODEN + 0.08, 1.52, { sy: 0.8 });
    for (let i = 0; i < 5; i++) b.teil(zylinder(0.022, 0.028, 0.42, 5), F.holzDunkel, 1.3 + (i % 3) * 0.33, BODEN + 0.21, i < 3 ? 1.72 : 0.85);
    for (const yy of [0.14, 0.3]) {
      b.teil(quader(0.75, 0.035, 0.03), F.holzHell, 1.63, BODEN + yy, 1.72);
      b.teil(quader(0.03, 0.035, 0.9), F.holzHell, 1.98, BODEN + yy, 1.28);
      b.teil(quader(0.03, 0.035, 0.9), F.holzHell, 1.28, BODEN + yy, 1.28);
    }
    b.teil(quader(0.66, 0.012, 0.84), F.erde, 1.63, BODEN + 0.008, 1.28, K);
    schwein(b, 1.62, BODEN, 1.3, 0.6);
    heu(b, 1.55, BODEN, 0.3, 0.9);
    huhn(b, 0.35, 1.3, 0.3);
    huhn(b, 0.7, 1.6, 2.9, F.holzHell);
  } else if (form === 3) {
    // Wohnturm: Steinhaus mit Rundturm und Wimpel
    pfad(b, 0.8, 0.05);
    erg = fwHaus(b, { bw: 2.2, bt: 1.9, x: 0.35, z: -0.45, h1: 1.2, h2: 1.0, dach, putz, fensterUnten: [0.7], tuerX: -0.3, blumen: true, laeden, saat });
    rundturm(b, -1.35, -0.3, 0.52, 2.9, F.steinHell, { dach, dachH: 1.1, fugen: F.fuge });
    rundSteine(b, -1.35, -0.3, 0.54, BODEN, 2.9, 16, saat);
    b.teil(zylinder(0.63, 0.54, 0.16, 12), F.stein, -1.35, BODEN + 2.82, -0.3);
    for (const [a, yy] of [[0.3, 1.2], [-0.5, 2.1], [0.9, 2.2]] as const) fenster(b, -1.35 + Math.sin(a) * 0.54, BODEN + yy, -0.3 + Math.cos(a) * 0.54, a, { w: 0.15, h: 0.3, rahmen: F.steinDunkel, bogen: true });
    b.teil(zylinder(0.012, 0.012, 0.5, 5), F.eisen, -1.35, BODEN + 4.2, -0.3);
    fahne(b, -1.35, BODEN + 4.34, -0.3, laeden === F.holz ? F.rot : laeden, { w: 0.34, h: 0.18 });
    efeu(b, -1.5, BODEN + 0.1, 0.24, -0.3, 0.6, 1.8, saat);
    aushang(b, name, 1.4, BODEN + 1.72, 0.6);
    fass(b, 1.75, BODEN, 1.0);
    kiste(b, 1.45, BODEN, 1.25, 0.9, F.holzHell);
    hund(b, -0.9, BODEN, 1.3, 0.4);
    extra = 1.2;
  } else if (form === 4) {
    // Schmiede: Steinhaus, offene Esse unter dem Vordach, Amboss, Blasebalg
    pfad(b, 0.9, -0.85, 0.6);
    erg = fwHaus(b, { bw: 2.3, bt: 2.0, x: -0.85, z: -0.5, h1: 1.4, h2: 0, dach, dachH: 1.2, unten: F.stein, fensterUnten: [-0.7], tuerX: 0.35, laeden, saat });
    const ex = 1.25;
    for (const zz of [-1.3, 0.35]) b.teil(quader(0.09, 1.25, 0.09), F.holzDunkel, 1.95, BODEN + 0.625, zz);
    b.teil(kasten(1.75, 0.08, 2.0, 0.02), dunkler(dach, 0.05), ex + 0.05, BODEN + 1.42, -0.48, { rz: -0.2, name: 'dach2' });
    b.teil(quader(0.07, 0.07, 1.75), F.holz, 1.95, BODEN + 1.27, -0.48);
    // Esse mit Glut und Rauchfang
    b.teil(kasten(0.75, 0.55, 0.6, 0.03), F.steinDunkel, ex - 0.3, BODEN + 0.275, -1.15);
    steine(b, 0.65, 0.4, ex - 0.3, BODEN + 0.08, -0.848, 0, { saat, n: 5, hell: F.stein, dunkel: F.fuge });
    b.teil(quader(0.55, 0.04, 0.42), '#ff9a3a', ex - 0.3, BODEN + 0.56, -1.15, { leuchten: '#ff5a1a' });
    for (let i = 0; i < 5; i++) b.teil(ikosaeder(0.05, 0), F.dunkel, ex - 0.5 + i * 0.1, BODEN + 0.59, -1.25 + (i % 2) * 0.16, { flach: true });
    flamme(b, ex - 0.3, BODEN + 0.58, -1.15, { s: 1.0 });
    b.teil(pyramide(0.8, 0.5), F.steinDunkel, ex - 0.3, BODEN + 1.55, -1.15, { flach: true });
    rauch = [schlot(b, ex - 0.3, BODEN + 1.6, -1.15, 1.0)];
    // Blasebalg – pumpt
    pulsierend(
      b,
      ex + 0.25,
      BODEN + 0.48,
      -1.15,
      (u) => {
        u.teil(kasten(0.4, 0.2, 0.3, 0.05), F.holz, 0.1, 0.1, 0, K);
        u.teil(kegel(0.05, 0.2, 5), F.holz, -0.15, 0.06, 0, { rz: Math.PI / 2, ...K });
      },
      { von: 0.55, bis: 1.1, tempo: 2.4, nurY: true },
    );
    b.teil(quader(0.5, 0.45, 0.3), F.holzDunkel, ex + 0.35, BODEN + 0.24, -1.15);
    // Amboss auf dem Klotz, Hammer, Wassertrog, Schwerter
    b.teil(zylinder(0.16, 0.18, 0.32, 8), F.holz, ex - 0.1, BODEN + 0.16, -0.25);
    b.teil(kasten(0.34, 0.1, 0.14, 0.02), F.eisen, ex - 0.1, BODEN + 0.44, -0.25);
    b.teil(quader(0.14, 0.08, 0.1), F.eisen, ex - 0.1, BODEN + 0.36, -0.25);
    b.teil(kegel(0.05, 0.16, 6), F.eisen, ex + 0.14, BODEN + 0.45, -0.25, { rz: -Math.PI / 2 });
    b.teil(quader(0.03, 0.03, 0.26), F.holzHell, ex - 0.12, BODEN + 0.52, -0.2, { ry: 0.6 });
    b.teil(quader(0.09, 0.06, 0.06), F.eisen, ex - 0.05, BODEN + 0.52, -0.3, { ry: 0.6 });
    b.teil(quader(0.2, 0.02, 0.03), '#ff9a3a', ex - 0.2, BODEN + 0.5, -0.27, { leuchten: '#ff5a1a' });
    b.teil(kasten(0.5, 0.24, 0.28, 0.03), F.holz, ex + 0.4, BODEN + 0.12, 0.1);
    b.teil(quader(0.42, 0.02, 0.2), F.wasser, ex + 0.4, BODEN + 0.23, 0.1, { glanz: true });
    for (let i = 0; i < 3; i++) {
      b.teil(quader(0.03, 0.6, 0.012), F.stahl, 0.42 + i * 0.1, BODEN + 0.38, 0.52, { rx: -0.15 });
      b.teil(quader(0.1, 0.025, 0.025), F.gold, 0.42 + i * 0.1, BODEN + 0.62, 0.48);
    }
    // Hufeisen als Zunftzeichen
    b.teil(quader(0.035, 0.035, 0.5), F.eisen, -1.75, BODEN + 1.5, 0.75);
    pendelnd(b, -1.75, BODEN + 1.49, 0.85, (u) => {
      u.teil(quader(0.012, 0.1, 0.012), F.eisen, 0, -0.05, 0, K);
      u.teil(torus(0.13, 0.03), F.eisen, 0, -0.24, 0, { ry: Math.PI / 2, ...K });
    }, { achse: 'z', winkel: 0.12, tempo: 1.4 });
    schild(b, name, -0.85, BODEN + 1.25, 0.52, 0, 0.9, 0.18, { grund: F.holzHell, schrift: '#2a1c10', rahmen: F.holzDunkel });
    b.licht(ex - 0.3, BODEN + 0.7, -1.0, 2.2);
    extra = 0.9;
  } else {
    // Mühle am Bach: das Wasserrad dreht sich
    pfad(b, 0.8, -0.6);
    erg = fwHaus(b, { bw: 2.4, bt: 2.0, x: -0.6, z: -0.5, h1: 1.2, h2: 1.0, dach, putz, fensterUnten: [-0.75], tuerX: 0.3, blumen: true, laeden, saat });
    b.teil(quader(0.62, 0.03, PLATZ - 0.72), F.wasser, 1.62, BODEN + 0.012, 0, { glanz: true, ...K });
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) b.teil(quader(0.14, 0.09, 0.4), i % 2 ? F.stein : F.steinDunkel, 1.62 + s * 0.37, BODEN + 0.04, -1.9 + i * 0.47);
    b.teil(zylinder(0.07, 0.07, 0.6, 6), F.holzDunkel, 1.0, BODEN + 0.78, -0.5, { rz: Math.PI / 2 });
    b.teil(quader(0.1, 0.9, 0.1), F.holzDunkel, 2.0, BODEN + 0.45, -0.5);
    drehend(
      b,
      1.62,
      BODEN + 0.78,
      -0.5,
      (u) => {
        for (const s of [-1, 1]) u.teil(torus(0.66, 0.04), F.holzDunkel, 0, 0, s * 0.16, K);
        for (let i = 0; i < 4; i++) u.teil(quader(1.3, 0.05, 0.05), F.holzDunkel, 0, 0, 0, { rz: (i * Math.PI) / 4, ...K });
        for (let i = 0; i < 10; i++) u.teil(quader(0.2, 0.03, 0.36), F.holz, Math.cos((i * TAU) / 10) * 0.68, Math.sin((i * TAU) / 10) * 0.68, 0, { rz: (i * TAU) / 10, ...K });
        u.teil(zylinder(0.07, 0.07, 0.5, 6), F.holzDunkel, 0, 0, 0, { rx: Math.PI / 2, ...K });
      },
      { tempo: -0.9, ry: Math.PI / 2 },
    );
    b.teil(quader(0.5, 0.04, 0.16), F.holz, 1.62, BODEN + 1.5, -0.9, { ry: Math.PI / 2 });
    aushang(b, name, -1.7, BODEN + 1.72, 0.59);
    sack(b, 0.2, BODEN, 0.75, 1.0);
    sack(b, 0.5, BODEN, 0.9, 0.85, F.putzWarm);
    sack(b, 0.32, BODEN + 0.24, 0.82, 0.8);
    b.teil(zylinder(0.3, 0.3, 0.1, 12), F.steinHell, 0.75, BODEN + 0.3, 1.45, { rx: 1.25 });
    vogelSitz(b, 2.0, BODEN + 0.9, -0.5, F.tuch, 2.5);
    extra = 0.4;
  }
  wiese(b, -2.0, 1.2, 2.0, 1.75, 6, saat);
  return { rauch: rauch ?? [erg.schlot], hoehe: erg.hoehe + extra };
};

/** Baustelle: halbe Mauern im Holzgerüst, Tretradkran hebt einen Quader, Steinmetzplatz, Richtkranz */
const baustelle: Bauer = (b) => {
  platz(b, F.erde);
  wand(b, 2.6, 0.9, 0.3, F.stein, { z: -1.0 });
  wand(b, 0.3, 0.6, 1.8, F.stein, { x: -1.15, z: -0.1 });
  wand(b, 0.3, 1.25, 1.2, F.stein, { x: 1.15, z: -0.4 });
  steine(b, 2.4, 0.7, 0, BODEN + 0.1, -0.848, 0, { saat: 61, n: 12 });
  steine(b, 1.6, 0.45, -1.0, BODEN + 0.08, -0.1, Math.PI / 2, { saat: 62, n: 6 });
  steine(b, 1.0, 1.0, 1.3, BODEN + 0.1, -0.4, Math.PI / 2, { saat: 63, n: 8 });
  // Abbruchkante: lose Steine obenauf
  for (let i = 0; i < 7; i++) b.teil(quader(0.26, 0.13, 0.26), i % 2 ? F.steinHell : F.steinDunkel, -1.1 + i * 0.37, BODEN + 0.96 + (i % 3 === 0 ? 0.13 : 0), -1.0, { ry: i * 0.2 });
  for (let i = 0; i < 3; i++) b.teil(quader(0.26, 0.13, 0.3), i % 2 ? F.steinDunkel : F.steinHell, 1.15, BODEN + 1.31, -0.8 + i * 0.4);
  // Gerüst mit Bohlen, Leiter, Streben
  for (const [gx, gz] of [[-1.0, 0.2], [0, 0.2], [1.0, 0.2]] as const) {
    b.teil(quader(0.06, 2.1, 0.06), F.holzHell, gx, BODEN + 1.05, gz);
    b.teil(quader(0.06, 2.1, 0.06), F.holzHell, gx, BODEN + 1.05, gz - 0.9);
    b.teil(quader(0.04, 0.04, 0.95), F.holz, gx, BODEN + 0.86, gz - 0.45);
    b.teil(quader(0.04, 0.04, 0.95), F.holz, gx, BODEN + 1.66, gz - 0.45);
  }
  for (const yy of [0.9, 1.7]) {
    b.teil(kasten(2.3, 0.05, 1.0, 0.01), F.holz, 0, BODEN + yy, -0.25);
    for (let i = -1; i <= 1; i++) b.teil(quader(2.3, 0.008, 0.012), F.holzDunkel, 0, BODEN + yy + 0.03, -0.25 + i * 0.3);
    b.teil(quader(2.2, 0.04, 0.04), F.holzHell, 0, BODEN + yy + 0.35, 0.2);
  }
  b.teil(quader(1.3, 0.04, 0.04), F.holzHell, -0.5, BODEN + 0.45, 0.21, { rz: 0.75 });
  b.teil(quader(1.3, 0.04, 0.04), F.holzHell, 0.5, BODEN + 1.3, 0.21, { rz: -0.68 });
  for (const s of [-1, 1]) b.teil(quader(0.04, 1.35, 0.04), F.holzHell, 0.5 + s * 0.14, BODEN + 0.55, 0.52, { rx: 0.5 });
  for (let i = 0; i < 5; i++) b.teil(quader(0.28, 0.03, 0.03), F.holz, 0.5, BODEN + 0.15 + i * 0.22, 0.78 - i * 0.12);
  // Tretradkran auf dem Gerüst: Rad dreht sich, der Quader hängt am Seil
  b.teil(quader(0.07, 0.07, 1.5), F.holzDunkel, -0.6, BODEN + 2.45, -0.2, { rx: 0.5 });
  b.teil(quader(0.07, 0.8, 0.07), F.holzDunkel, -0.6, BODEN + 2.1, -0.55);
  drehend(
    b,
    -0.6,
    BODEN + 2.1,
    -0.75,
    (u) => {
      u.teil(torus(0.3, 0.03), F.holzDunkel, 0, 0, 0, K);
      for (let i = 0; i < 3; i++) u.teil(quader(0.58, 0.03, 0.03), F.holzDunkel, 0, 0, 0, { rz: (i * Math.PI) / 3, ...K });
    },
    { tempo: 0.6, ry: Math.PI / 2 },
  );
  pendelnd(
    b,
    -0.6,
    BODEN + 2.82,
    0.45,
    (u) => {
      u.teil(quader(0.012, 1.3, 0.012), F.tuch, 0, -0.65, 0, K);
      u.teil(quader(0.34, 0.22, 0.26), F.steinHell, 0, -1.4, 0, K);
      u.teil(quader(0.35, 0.02, 0.27), F.tuch, 0, -1.4, 0, K);
    },
    { achse: 'x', winkel: 0.07, tempo: 1.0 },
  );
  // Richtkranz mit Bändern
  b.teil(quader(0.04, 1.0, 0.04), F.holzHell, 1.0, BODEN + 2.55, 0.2);
  b.teil(torus(0.16, 0.04), F.efeu, 1.0, BODEN + 2.95, 0.2);
  wehend(
    b,
    1.0,
    BODEN + 2.8,
    0.2,
    (u) => {
      [F.rot, F.gold, F.tuch].forEach((f, i) => u.teil(quader(0.04, 0.4 - i * 0.06, 0.01), f === F.tuch ? F.rot : f, -0.08 + i * 0.08, -0.2 + i * 0.03, 0, K));
    },
    { staerke: 0.3, tempo: 2.2 },
  );
  // Steinmetzplatz, Mörteltrog, Schubkarren, Balkenstapel, Sandhaufen
  for (const [sx, sz, s] of [[1.55, 1.3, 1], [1.15, 1.5, 0.8], [1.4, 1.36, 0.7]] as const) b.teil(kasten(0.4 * s, 0.26 * s, 0.3 * s, 0.02), F.steinHell, sx, BODEN + 0.13 * s + (s === 0.7 ? 0.26 : 0), sz);
  b.teil(quader(0.02, 0.2, 0.02), F.eisen, 1.55, BODEN + 0.36, 1.3, { rz: 0.5 });
  b.teil(quader(0.12, 0.08, 0.08), F.holz, 1.72, BODEN + 0.3, 1.32);
  b.teil(kasten(0.6, 0.16, 0.36, 0.02), F.holz, -0.35, BODEN + 0.08, 1.4);
  b.teil(quader(0.52, 0.02, 0.28), F.steinHell, -0.35, BODEN + 0.155, 1.4);
  b.teil(quader(0.03, 0.5, 0.03), F.holzHell, -0.2, BODEN + 0.3, 1.4, { rz: -0.5 });
  karren(b, 0.4, BODEN, 1.5, 2.6, 'leer');
  for (let i = 0; i < 5; i++) b.teil(quader(1.3, 0.08, 0.08), i % 2 ? F.holzHell : F.holz, -1.75 + (i > 2 ? 0.05 : 0), BODEN + 0.04 + (i > 2 ? 0.08 : 0), 0.8 + (i % 3) * 0.1, { ry: Math.PI / 2 });
  b.teil(kugel(0.34, 8, 6), F.stroh, -1.55, BODEN + 0.08, 1.6, { sy: 0.5 });
  b.teil(quader(0.03, 0.6, 0.03), F.holzHell, -1.45, BODEN + 0.35, 1.6, { rz: 0.3 });
  // Absperrung und Schild
  for (const s of [-1, 1]) b.teil(quader(0.05, 0.6, 0.05), F.holzDunkel, s * 2.1, BODEN + 0.3, 0.7);
  schild(b, 'IM BAU', 2.1, BODEN + 0.75, 0.72, 0, 0.5, 0.2, { grund: F.holzHell, schrift: '#2a1c10', rahmen: F.holzDunkel });
  b.teil(quader(0.05, 0.9, 0.05), F.holzDunkel, 2.1, BODEN + 0.45, 0.7);
  vogelSitz(b, 0, BODEN + 2.12, 0.2, F.dunkel, 0.3);
  return { rauch: [], hoehe: 3.2 };
};

const gebaeude: Record<GebaeudeArt, Bauer> = { rathaus, uni, bibliothek, post, marktplatz, corpshaus, bank, boerse, einkaufsladen, kirchturm, codehaus, atelier, hafen, schachhaus, haus, baustelle };

// ---- Deko -----------------------------------------------------------------------------------------------

function laubbaum(b: Bausatz, x: number, z: number, rnd: () => number, s = 1) {
  const laub = laubFarben();
  const f = () => laub[Math.floor(rnd() * laub.length)]!;
  b.mit(
    x,
    0,
    z,
    rnd() * 6,
    () => {
      b.teil(zylinder(0.09, 0.15, 0.95, 7), F.holz, 0, 0.47, 0);
      for (let i = 0; i < 3; i++) b.teil(kegel(0.07, 0.2, 5), F.holz, Math.sin(i * 2.1) * 0.13, 0.07, Math.cos(i * 2.1) * 0.13, { rz: Math.sin(i * 2.1) * 0.9, rx: -Math.cos(i * 2.1) * 0.9 });
      b.teil(zylinder(0.035, 0.05, 0.45, 5), F.holz, 0.2, 0.95, 0.05, { rz: -0.9 });
      b.teil(ikosaeder(0.56, 1), f(), 0, 1.3, 0, { flach: true });
      b.teil(ikosaeder(0.4, 1), f(), 0.34, 1.05, 0.16, { flach: true });
      b.teil(ikosaeder(0.36, 1), f(), -0.3, 1.1, -0.14, { flach: true });
      b.teil(ikosaeder(0.3, 1), f(), 0.02, 1.02, -0.34, { flach: true });
      b.teil(ikosaeder(0.28, 1), f(), -0.08, 1.7, 0.1, { flach: true });
    },
    s,
  );
}
/** fester Zufall aus dem Ort (Deko sieht an derselben Stelle immer gleich aus) */
const ortZufall = (x: number, z: number) => zufall(Math.round(x * 8) * 31 + Math.round(z * 8) * 17);

const deko: Record<DekoArt, DekoBauer> = {
  // Kate (2 × 2 Felder): Strohdach-Kate, kleines Fachwerkhaus oder Giebelhäuschen – mit Holzstoß, Fass oder Bank
  haeuschen: (b, x, z, ry) => {
    const rnd = ortZufall(x, z);
    const art = Math.floor(rnd() * 3);
    b.mit(x, 0.03 - BODEN, z, ry, () => {
      if (art === 0) fwHaus(b, { bw: 1.6 + rnd() * 0.2, bt: 1.25, z: -0.15, h1: 1.0, h2: 0, dach: F.stroh, dachH: 0.95, unten: [F.putz, F.putzWarm, '#e9dcc0'][Math.floor(rnd() * 3)]!, fensterUnten: [-0.45, 0.45].slice(0, rnd() < 0.5 ? 2 : 1), tuerX: rnd() < 0.5 ? 0 : 0.1, schlicht: true });
      else if (art === 1) fwHaus(b, { bw: 1.6 + rnd() * 0.2, bt: 1.25, z: -0.15, h1: 0.72, h2: 0.62, dach: rnd() < 0.5 ? F.ziegel : F.ziegelDunkel, dachH: 0.75, fensterUnten: [0.48], tuerX: -0.2, schlicht: true });
      else fwHaus(b, { bw: 1.3, bt: 1.45, z: -0.15, h1: 0.75, h2: 0.65, giebel: true, dach: rnd() < 0.5 ? F.ziegelDunkel : F.schiefer, dachH: 0.85, putz: F.putzWarm, fensterUnten: [0.38], tuerX: -0.22, schlicht: true });
      const was = Math.floor(rnd() * 4);
      if (was === 0) holzstoss(b, 0.78, BODEN, 0.72, Math.PI / 2, 2);
      else if (was === 1) fass(b, 0.8, BODEN, 0.68, 0.8);
      else if (was === 2) {
        b.teil(kasten(0.5, 0.05, 0.18, 0.01), F.holz, 0.72, BODEN + 0.22, 0.62);
        for (const s of [-1, 1]) b.teil(quader(0.05, 0.22, 0.16), F.holzDunkel, 0.72 + s * 0.2, BODEN + 0.11, 0.62);
      } else heu(b, 0.8, BODEN, 0.7, 0.55);
      bueschel(b, -0.85, 0.7, rnd() < 0.5 ? F.rot : F.gold);
    });
  },
  baum: (b, x, z, _ry, rnd) => laubbaum(b, x, z, rnd, 0.9 + rnd() * 0.3),
  tanne: (b, x, z, _ry, rnd) => {
    const nf = nadelFarben();
    b.mit(
      x,
      0,
      z,
      rnd() * 6,
      () => {
        b.teil(zylinder(0.07, 0.11, 0.45, 6), F.holzDunkel, 0, 0.22, 0);
        for (let i = 0; i < 4; i++) b.teil(kegel(0.52 - i * 0.11, 0.62, 7), (i >= 2 ? nf.oben : nf.unten)[i % 3]!, 0, 0.62 + i * 0.36, 0, { flach: true });
      },
      0.9 + rnd() * 0.3,
    );
  },
  // Holunder- und Hagebuttenbusch
  busch: (b, x, z, _ry, rnd) => {
    const laub = laubFarben();
    for (let i = 0; i < 4; i++) b.teil(ikosaeder(0.2 + rnd() * 0.09, 1), laub[i % laub.length]!, x + (rnd() - 0.5) * 0.45, 0.17 + (i === 3 ? 0.14 : 0), z + (rnd() - 0.5) * 0.45, { flach: true });
    for (let i = 0; i < 5; i++) b.teil(kugel(0.03, 5, 4), F.rot, x + (rnd() - 0.5) * 0.5, 0.26 + rnd() * 0.14, z + (rnd() - 0.5) * 0.5);
  },
  // Kräutergarten mit Flechtzaun und Rankstäben
  blumen: (b, x, z, ry, rnd) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(0.95, 0.08, 0.95, 0.02), '#6b4f35', 0, 0.04, 0);
      for (const s of [-1, 1]) {
        for (let k = 0; k < 2; k++) {
          b.teil(quader(1.0, 0.045, 0.03), k ? F.holzHell : F.holz, 0, 0.09 + k * 0.07, s * 0.48);
          b.teil(quader(0.03, 0.045, 1.0), k ? F.holz : F.holzHell, s * 0.48, 0.09 + k * 0.07, 0);
        }
        for (const q of [-1, 1]) b.teil(zylinder(0.025, 0.03, 0.26, 5), F.holzDunkel, s * 0.48, 0.13, q * 0.48);
      }
      const bunt = [F.rot, F.gold, F.lila, F.tuch, F.blau];
      for (let i = 0; i < 9; i++) {
        const px = -0.3 + (i % 3) * 0.3;
        const pz = -0.3 + Math.floor(i / 3) * 0.3;
        b.teil(ikosaeder(0.09, 0), i % 2 ? F.efeu : F.efeuHell, px, 0.13, pz, { flach: true });
        if (rnd() < 0.75) b.teil(kugel(0.04, 6, 4), bunt[Math.floor(rnd() * bunt.length)]!, px + 0.03, 0.22, pz);
      }
      b.teil(zylinder(0.012, 0.012, 0.6, 4), F.holzHell, 0.3, 0.3, 0.3);
      b.teil(ikosaeder(0.07, 0), F.efeu, 0.3, 0.45, 0.3, { flach: true });
    }),
  // Laterne am Galgenpfosten – schaukelt an der Kette
  laterne: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(0.24, 0.12, 0.24, 0.02), F.steinDunkel, 0, 0.06, 0);
      b.teil(quader(0.07, 1.5, 0.07), F.holzDunkel, 0, 0.8, 0);
      b.teil(quader(0.42, 0.055, 0.055), F.holzDunkel, 0.17, 1.5, 0);
      b.teil(quader(0.3, 0.04, 0.04), F.holz, 0.1, 1.38, 0, { rz: 0.8 });
      pendelnd(
        b,
        0.32,
        1.47,
        0,
        (u) => {
          u.teil(quader(0.012, 0.12, 0.012), F.eisen, 0, -0.06, 0, K);
          u.teil(pyramide(0.16, 0.07), F.eisen, 0, -0.14, 0, K);
          u.teil(quader(0.14, 0.02, 0.14), F.eisen, 0, -0.34, 0, K);
          for (const s of [-1, 1]) for (const q of [-1, 1]) u.teil(quader(0.014, 0.17, 0.014), F.eisen, s * 0.055, -0.25, q * 0.055, K);
          u.teil(quader(0.09, 0.15, 0.09), '#ffd27a', 0, -0.25, 0, { leuchten: '#ffb347', ...K });
        },
        { achse: 'x', winkel: 0.14, tempo: 1.5 },
      );
      b.licht(0.32, 1.22, 0, 2.0);
    }),
  // Holzbank mit Lehne
  bank: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(0.92, 0.06, 0.3, 0.02), F.holz, 0, 0.3, 0);
      b.teil(kasten(0.92, 0.2, 0.04, 0.015), F.holz, 0, 0.56, -0.15, { rx: -0.12 });
      for (const s of [-1, 1]) {
        b.teil(kasten(0.08, 0.3, 0.3, 0.02), F.holzDunkel, s * 0.38, 0.15, 0);
        b.teil(quader(0.05, 0.42, 0.05), F.holzDunkel, s * 0.38, 0.46, -0.15, { rx: -0.12 });
      }
    }),
  // Ziehbrunnen: der Eimer pendelt am Seil
  brunnen: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(zylinder(0.4, 0.44, 0.4, 10), F.stein, 0, 0.2, 0);
      for (let i = 0; i < 10; i++) b.teil(quader(0.2, 0.11, 0.05), i % 2 ? F.steinHell : F.steinDunkel, Math.sin((i * TAU) / 10) * 0.41, 0.12 + (i % 3) * 0.1, Math.cos((i * TAU) / 10) * 0.41, { ry: (i * TAU) / 10 });
      b.teil(torus(0.4, 0.04), F.steinHell, 0, 0.4, 0, { rx: Math.PI / 2 });
      b.teil(zylinder(0.32, 0.32, 0.02, 10), F.wasser, 0, 0.36, 0, { glanz: true });
      for (const s of [-1, 1]) b.teil(quader(0.06, 1.0, 0.06), F.holzDunkel, s * 0.38, 0.7, 0);
      b.teil(zylinder(0.04, 0.04, 0.86, 6), F.holz, 0, 1.05, 0, { rz: Math.PI / 2 });
      b.teil(quader(0.03, 0.2, 0.03), F.eisen, 0.47, 0.98, 0);
      b.teil(quader(0.03, 0.03, 0.14), F.eisen, 0.47, 0.89, 0.06);
      b.teil(kasten(1.0, 0.05, 0.4, 0.01), F.ziegel, 0, 1.3, -0.13, { rx: -0.55 });
      b.teil(kasten(1.0, 0.05, 0.4, 0.01), F.ziegelDunkel, 0, 1.3, 0.13, { rx: 0.55 });
      pendelnd(
        b,
        0.05,
        1.03,
        0,
        (u) => {
          u.teil(quader(0.012, 0.36, 0.012), F.tuch, 0, -0.18, 0, K);
          u.teil(zylinder(0.075, 0.06, 0.12, 7), F.holz, 0, -0.42, 0, K);
        },
        { achse: 'x', winkel: 0.12, tempo: 1.7 },
      );
    }),
  felsen: (b, x, z, _ry, rnd) => {
    felsen(b, x, z, 1 + rnd() * 0.4, rnd, [F.stein, F.steinDunkel, F.steinHell]);
    b.teil(ikosaeder(0.12, 0), F.efeu, x + 0.05, 0.27, z + 0.02, { flach: true, sy: 0.4 });
    bueschel(b, x - 0.3, z - 0.2, F.gold, 0);
  },
  hecke: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      const laub = laubFarben();
      b.teil(kasten(FELD * 0.98, 0.5, 0.4, 0.14), laub[0]!, 0, 0.25, 0);
      b.teil(kasten(FELD * 0.7, 0.14, 0.32, 0.06), laub[1 % laub.length]!, 0, 0.53, 0);
      for (let i = 0; i < 5; i++) b.teil(kugel(0.03, 5, 4), i % 2 ? F.rot : F.tuch, -0.5 + i * 0.25, 0.3 + (i % 3) * 0.1, 0.2);
    }),
  // Stall mit Strohdach, Heu im Tor, ein Huhn davor
  schuppen: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(0.95, 0.62, 0.8, 0.02), F.holz, 0, 0.31, 0);
      for (let i = -3; i <= 3; i++) b.teil(quader(0.014, 0.62, 0.014), F.holzDunkel, i * 0.13, 0.31, 0.405);
      b.teil(quader(0.36, 0.46, 0.03), F.dunkel, 0.05, 0.24, 0.405);
      b.teil(quader(0.2, 0.46, 0.03), F.holzDunkel, -0.25, 0.24, 0.47, { ry: 0.9 });
      b.teil(kegel(0.16, 0.2, 6), F.stroh, 0.08, 0.1, 0.42, { flach: true });
      b.teil(kasten(1.12, 0.11, 0.62, 0.03), F.stroh, 0, 0.74, 0.22, { rx: 0.55 });
      b.teil(kasten(1.12, 0.11, 0.62, 0.03), dunkler(F.stroh, 0.06), 0, 0.74, -0.22, { rx: -0.55 });
      for (let i = 0; i < 3; i++) for (const s of [-1, 1]) b.teil(quader(0.025, 0.26, 0.025), F.holz, -0.36 + i * 0.36, 0.93, 0, { rx: s * 0.75 });
      huhn(b, 0.3, 0.72, 0.5, F.tuch, 0);
    }),
  // Flechtzaun
  zaun: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      for (let i = -2; i <= 2; i++) {
        b.teil(zylinder(0.03, 0.035, 0.56, 5), F.holzDunkel, i * 0.3, 0.28, 0);
        b.teil(kegel(0.03, 0.06, 5), F.holzDunkel, i * 0.3, 0.59, 0);
      }
      for (let k = 0; k < 4; k++) for (let i = 0; i < 4; i++) b.teil(quader(0.32, 0.045, 0.03), k % 2 ? F.holzHell : F.holz, -0.45 + i * 0.3, 0.12 + k * 0.1, ((i + k) % 2 ? 1 : -1) * 0.022, { ry: ((i + k) % 2 ? 1 : -1) * 0.14 });
    }),
  // Wehrmauer-Stück mit Zinnen und einzelnen Steinen
  mauer: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(FELD, 0.7, 0.34, 0.03), F.stein, 0, 0.35, 0);
      b.teil(quader(FELD, 0.14, 0.4), F.steinDunkel, 0, 0.07, 0);
      const r = ortZufall(x, z);
      for (const s of [-1, 1]) for (let i = 0; i < 5; i++) b.teil(quader(0.2 + r() * 0.1, 0.11, 0.02), r() < 0.5 ? F.steinHell : F.steinDunkel, (r() - 0.5) * (FELD - 0.3), 0.22 + Math.floor(r() * 3) * 0.15, s * 0.172);
      b.teil(quader(FELD + 0.02, 0.05, 0.4), F.steinHell, 0, 0.71, 0);
      for (let i = -2; i <= 2; i += 2) b.teil(kasten(0.22, 0.2, 0.34, 0.02), F.steinHell, i * 0.24, 0.83, 0);
      b.teil(ikosaeder(0.07, 0), F.efeu, 0.3, 0.74, 0.1, { flach: true, sy: 0.5 });
    }),
  // Botenkasten: Truhe auf einem Pfahl mit Dächlein, Wachssiegel und Posthorn
  briefkasten: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(quader(0.07, 0.78, 0.07), F.holzDunkel, 0, 0.39, 0);
      b.teil(kasten(0.34, 0.24, 0.24, 0.03), F.holz, 0, 0.88, 0);
      for (const s of [-1, 1]) {
        b.teil(quader(0.03, 0.25, 0.25), F.eisen, s * 0.12, 0.88, 0);
        b.teil(kasten(0.24, 0.04, 0.32, 0.01), F.ziegelDunkel, s * 0.1, 1.05, 0, { rz: -s * 0.5 });
      }
      b.teil(quader(0.16, 0.02, 0.012), F.dunkel, 0, 0.93, 0.125);
      b.teil(zylinder(0.04, 0.04, 0.02, 8), F.rot, 0, 0.83, 0.125, { rx: Math.PI / 2 });
      b.teil(torus(0.045, 0.012), F.gold, 0.2, 0.9, 0.02, { metall: true });
      b.teil(quader(0.1, 0.13, 0.012), F.tuch, 0.02, 1.0, 0.1, { rx: -0.3 });
    }),
  // Holzbottich mit Kräutern
  kuebel: (b, x, z) => {
    b.teil(zylinder(0.19, 0.15, 0.26, 10), F.holz, x, 0.13, z);
    for (const yy of [0.06, 0.2]) b.teil(torus(0.18, 0.014), F.eisen, x, yy, z, { rx: Math.PI / 2 });
    b.teil(ikosaeder(0.2, 1), F.efeu, x, 0.36, z, { flach: true });
    b.teil(ikosaeder(0.12, 0), F.efeuHell, x + 0.08, 0.5, z - 0.04, { flach: true });
    for (const [px, pz, f] of [[0.08, 0.06, F.rot], [-0.09, 0.03, F.gold], [0, -0.1, F.tuch]] as const) b.teil(kugel(0.045, 6, 4), f, x + px, 0.52, z + pz);
  },
  // Holzstoß mit Hackklotz und Axt
  holzstapel: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      for (const s of [-1, 1]) b.teil(quader(0.04, 0.6, 0.04), F.holzDunkel, s * 0.42, 0.3, 0);
      for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) b.teil(zylinder(0.09, 0.09, 0.8, 7), (r + i) % 2 ? F.holzHell : F.holz, -0.27 + i * 0.18 + r * 0.09, 0.09 + r * 0.16, 0, { rx: Math.PI / 2 });
      for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) b.teil(zylinder(0.05, 0.05, 0.012, 7), F.putzWarm, -0.27 + i * 0.18 + r * 0.09, 0.09 + r * 0.16, 0.405, { rx: Math.PI / 2 });
      b.teil(zylinder(0.15, 0.17, 0.26, 8), F.holzDunkel, 0.45, 0.13, 0.36);
      b.teil(quader(0.03, 0.42, 0.03), F.holzHell, 0.47, 0.44, 0.36, { rz: 0.4 });
      b.teil(kasten(0.14, 0.09, 0.03, 0.005), F.stahl, 0.42, 0.3, 0.36, { rz: 0.4 });
      for (let i = 0; i < 3; i++) b.teil(quader(0.08, 0.05, 0.22), F.holzHell, 0.25 + i * 0.08, 0.03, 0.55 + (i % 2) * 0.08, { ry: i * 0.9 });
    }),
  wegweiser: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(0.22, 0.1, 0.22, 0.02), F.steinDunkel, 0, 0.05, 0);
      b.teil(quader(0.07, 1.4, 0.07), F.holzDunkel, 0, 0.7, 0);
      b.teil(pyramide(0.1, 0.1), F.holzDunkel, 0, 1.45, 0);
      schild(b, 'BURG →', 0.2, 1.18, 0, 0, 0.6, 0.18, { grund: F.holzHell, schrift: '#2a1c10', rahmen: F.holzDunkel });
      schild(b, '← MARKT', -0.2, 0.92, 0, 0, 0.6, 0.18, { grund: F.holzHell, schrift: '#2a1c10', rahmen: F.holzDunkel });
      schild(b, 'HAFEN →', 0.16, 0.68, 0, 0, 0.52, 0.16, { grund: F.holzHell, schrift: '#2a1c10', rahmen: F.holzDunkel });
      bueschel(b, 0.15, 0.1, F.tuch, 0);
    }),
  // zwei Strohkörbe auf einer Bank – die Bienen schwärmen
  bienenstock: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(kasten(0.9, 0.06, 0.42, 0.01), F.holz, 0, 0.3, 0);
      for (const [sx, sz] of [[-0.38, -0.15], [0.38, -0.15], [-0.38, 0.15], [0.38, 0.15]] as const) b.teil(quader(0.05, 0.3, 0.05), F.holzDunkel, sx, 0.15, sz);
      for (const kx of [-0.22, 0.22]) {
        for (let i = 0; i < 4; i++) b.teil(zylinder(0.18 - i * 0.042, 0.2 - i * 0.042, 0.095, 9), i % 2 ? F.stroh : dunkler(F.stroh, 0.06), kx, 0.38 + i * 0.095, 0);
        b.teil(zylinder(0.03, 0.03, 0.02, 6), F.dunkel, kx, 0.4, 0.195, { rx: Math.PI / 2 });
      }
      b.teil(kasten(1.0, 0.04, 0.5, 0.01), F.stroh, 0, 0.82, 0.02, { rx: 0.12 });
      kreisend(
        b,
        0,
        0.6,
        0.1,
        0.32,
        (u) => {
          for (let i = 0; i < 5; i++) u.teil(kugel(0.018, 4, 3), F.gold, -i * 0.13 * (i % 2 ? 1 : -0.6), Math.sin(i * 2) * 0.12, Math.cos(i * 1.7) * 0.14, K);
        },
        { tempo: 2.6, hub: 0.08 },
      );
    }),
  // Teich mit Schilf, Seerosen und einer Ente
  teich: (b, x, z) => {
    b.teil(zylinder(0.58, 0.62, 0.06, 12), '#6b5a3a', x, 0.03, z);
    b.teil(zylinder(0.5, 0.5, 0.02, 12), F.wasser, x, 0.065, z, { glanz: true });
    for (const [px, pz, r] of [[0.17, -0.12, 0.1], [-0.05, -0.3, 0.07], [0.3, 0.12, 0.06]] as const) b.teil(scheibe(r, 8), F.efeuHell, x + px, 0.08, z + pz, K);
    b.teil(kugel(0.03, 5, 4), F.tuch, x + 0.17, 0.1, z - 0.12);
    for (let i = 0; i < 5; i++) {
      b.teil(zylinder(0.012, 0.012, 0.42 + (i % 2) * 0.1, 4), F.efeu, x - 0.42 + i * 0.05, 0.24, z + 0.24 - (i % 3) * 0.04);
      if (i % 2 === 0) b.teil(zylinder(0.022, 0.022, 0.1, 5), F.holz, x - 0.42 + i * 0.05, 0.47, z + 0.24 - (i % 3) * 0.04);
    }
    for (const [sx, sz] of [[0.5, 0.3], [-0.3, -0.48], [0.45, -0.38]] as const) b.teil(ikosaeder(0.09, 0), F.stein, x + sx, 0.06, z + sz, { flach: true });
    pendler(
      b,
      x,
      0.075,
      z + 0.08,
      0.5,
      (u) => {
        u.teil(kugel(0.06, 6, 5), F.tuch, 0, 0.035, 0, { sx: 1.4, ...K });
        u.teil(kugel(0.036, 6, 5), F.tuch, 0.07, 0.1, 0, K);
        u.teil(kegel(0.03, 0.07, 4), F.tuch, -0.09, 0.06, 0, { rz: 1.1, ...K });
        u.teil(kegel(0.016, 0.045, 4), F.gold, 0.115, 0.095, 0, { rz: -Math.PI / 2, ...K });
      },
      { tempo: 0.22, ry: 0.5 },
    );
  },
  // Pilze an einem bemoosten Baumstumpf
  pilze: (b, x, z, _ry, rnd) => {
    b.teil(zylinder(0.14, 0.17, 0.2, 7), F.holz, x, 0.1, z);
    b.teil(zylinder(0.13, 0.13, 0.012, 7), F.putzWarm, x, 0.205, z);
    b.teil(ikosaeder(0.09, 0), F.efeu, x - 0.1, 0.16, z + 0.08, { flach: true, sy: 0.5 });
    for (let i = 0; i < 5; i++) {
      const a = rnd() * TAU;
      const d = 0.22 + rnd() * 0.16;
      const s = 0.7 + rnd() * 0.7;
      b.teil(zylinder(0.03 * s, 0.04 * s, 0.14 * s, 6), F.tuch, x + Math.sin(a) * d, 0.07 * s, z + Math.cos(a) * d);
      b.teil(halbkugel(0.09 * s, 10), i % 2 ? F.rot : F.holzHell, x + Math.sin(a) * d, 0.13 * s, z + Math.cos(a) * d);
      if (i % 2) for (let k = 0; k < 3; k++) b.teil(kugel(0.014 * s, 4, 3), F.tuch, x + Math.sin(a) * d + Math.sin(k * 2.1) * 0.045 * s, 0.13 * s + 0.07 * s, z + Math.cos(a) * d + Math.cos(k * 2.1) * 0.045 * s);
    }
  },
  // Heuhaufen mit Forke, daneben Garben
  heuballen: (b, x, z, _ry, rnd) => {
    b.teil(kegel(0.48, 0.78, 9), F.stroh, x, 0.39, z, { flach: true });
    b.teil(zylinder(0.02, 0.02, 0.5, 4), F.holzDunkel, x, 0.85, z);
    b.teil(kegel(0.3, 0.4, 7), dunkler(F.stroh, 0.05), x + 0.42, 0.2, z + 0.2, { flach: true });
    b.teil(quader(0.03, 0.95, 0.03), F.holzHell, x - 0.3, 0.45, z + 0.25, { rz: 0.35 + rnd() * 0.1 });
    for (const s of [-1, 0, 1]) b.teil(quader(0.014, 0.16, 0.014), F.eisen, x - 0.47 + s * 0.035, 0.94, z + 0.25, { rz: 0.38 });
    for (let i = 0; i < 2; i++) {
      b.teil(kegel(0.11, 0.42, 6), F.stroh, x - 0.2 + i * 0.25, 0.21, z - 0.42, { flach: true });
      b.teil(torus(0.06, 0.014), F.holz, x - 0.2 + i * 0.25, 0.26, z - 0.42, { rx: Math.PI / 2 });
    }
  },
};

// ---- Figuren --------------------------------------------------------------------------------------------

const GOLD = F.gold;
const HAAR = { weiss: '#e8e2d2', braun: '#5a3a24', blond: '#d9b45a', rot: '#b0582a', schwarz: '#2a2420', grau: '#9a968c' };
const STAHL_H = '#aab2ba';
const STAHL_D = '#7f8790';
type T = FigurTeile;
/** Haar: Kappe mit Stirnansatz, lang = bis in den Nacken */
function haare(t: T, teil: FigurTeil, farbe: string, lang = false) {
  teil(t.kopf, halbkugel(0.18, 12), farbe, 0, 0.035, -0.03);
  if (lang) teil(t.kopf, kasten(0.3, 0.24, 0.1, 0.04), farbe, 0, -0.07, -0.13);
}
function zoepfe(t: T, teil: FigurTeil, farbe: string, schleife: string) {
  for (const s of [-1, 1]) {
    teil(t.kopf, zylinder(0.035, 0.025, 0.26, 6), farbe, s * 0.16, -0.14, -0.03, { rz: s * 0.15 });
    teil(t.kopf, kugel(0.03, 5, 4), schleife, s * 0.18, -0.27, -0.03);
  }
}
function bart(t: T, teil: FigurTeil, farbe: string, lang = false) {
  teil(t.kopf, kasten(0.22, 0.14, 0.08, 0.035), farbe, 0, -0.11, 0.115);
  for (const s of [-1, 1]) teil(t.kopf, quader(0.07, 0.022, 0.02), farbe, s * 0.045, -0.035, 0.168, { rz: -s * 0.3 });
  if (lang) teil(t.kopf, kegel(0.07, 0.16, 6), farbe, 0, -0.23, 0.12, { rz: Math.PI });
}
/** Rock/Kleid/Kutte von der Hüfte abwärts */
function rock(t: T, teil: FigurTeil, farbe: string, lang = 0.34, weit = 0.25) {
  teil(t.koerper, zylinder(0.165, weit, lang, 10), farbe, 0, 0.41 - lang / 2, 0);
}
function guertel(t: T, teil: FigurTeil, farbe: string, schnalle: string | null = GOLD) {
  teil(t.koerper, quader(0.33, 0.04, 0.235), farbe, 0, 0.45, 0);
  if (schnalle) teil(t.koerper, kasten(0.055, 0.055, 0.02, 0.008), schnalle, 0, 0.45, 0.122, { metall: true });
}
function namenZahl(s: string) {
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

/** Der Bürgermeister ist der König: Krone, weißer Bart, Hermelin, roter Mantel, Zepter und Reichsapfel */
const koenig = (): Kostuem => ({
  hemd: '#6a2a7a',
  hose: '#3f1a4d',
  schuhe: '#2a1c10',
  ohneGegenstand: true,
  groesse: 1.06,
  extras: (t, teil) => {
    const { koerper, arme, kopf, beine } = t;
    const m = { metall: true };
    haare(t, teil, HAAR.weiss, true);
    bart(t, teil, HAAR.weiss, true);
    for (const s of [-1, 1]) teil(kopf, quader(0.055, 0.016, 0.012), HAAR.weiss, s * 0.06, 0.075, 0.153, { rz: s * 0.2 });
    // Krone: Reif, acht Zacken mit Perlen, Edelsteine, Samtkappe
    teil(kopf, zylinder(0.158, 0.148, 0.07, 12), GOLD, 0, 0.165, -0.01, m);
    teil(kopf, kugel(0.105, 8, 6), F.rot, 0, 0.18, -0.01);
    for (let i = 0; i < 8; i++) {
      const a = (i * TAU) / 8;
      teil(kopf, kegel(0.032, 0.1, 4), GOLD, Math.sin(a) * 0.14, 0.245, Math.cos(a) * 0.14 - 0.01, m);
      if (i % 2 === 0) teil(kopf, kugel(0.016, 5, 4), F.tuch, Math.sin(a) * 0.14, 0.3, Math.cos(a) * 0.14 - 0.01);
      teil(kopf, kugel(0.02, 6, 5), i % 2 ? '#3f7fd0' : '#d8413c', Math.sin(a + 0.39) * 0.155, 0.165, Math.cos(a + 0.39) * 0.155 - 0.01, { glanz: true });
    }
    teil(kopf, quader(0.014, 0.07, 0.014), GOLD, 0, 0.32, -0.01, m);
    teil(kopf, quader(0.05, 0.014, 0.014), GOLD, 0, 0.33, -0.01, m);
    // Hermelinkragen mit schwarzen Schwänzchen
    teil(koerper, kasten(0.43, 0.11, 0.33, 0.045), '#f7f3e8', 0, 0.74, 0);
    for (let i = 0; i < 5; i++) teil(koerper, quader(0.018, 0.04, 0.012), F.dunkel, (i - 2) * 0.078, 0.735, 0.166);
    for (const s of [-1, 1]) teil(koerper, quader(0.012, 0.04, 0.018), F.dunkel, s * 0.216, 0.735, 0.05);
    // roter Mantel mit Hermelinsaum
    teil(koerper, kasten(0.4, 0.62, 0.06, 0.025), F.rot, 0, 0.42, -0.15, { rx: 0.09 });
    teil(koerper, kasten(0.43, 0.08, 0.08, 0.03), '#f7f3e8', 0, 0.12, -0.18, { rx: 0.09 });
    for (const s of [-1, 1]) teil(koerper, kasten(0.05, 0.5, 0.16, 0.02), F.rot, s * 0.17, 0.44, -0.08);
    // Tunika: Goldborte, Gürtel, Amtskette mit Stein
    teil(koerper, quader(0.05, 0.28, 0.012), GOLD, 0, 0.56, 0.113, m);
    teil(koerper, quader(0.33, 0.035, 0.235), GOLD, 0, 0.385, 0, m);
    guertel(t, teil, F.holzDunkel);
    teil(koerper, torus(0.085, 0.012), GOLD, 0, 0.64, 0.108, m);
    teil(koerper, kugel(0.026, 6, 5), '#5ad1e6', 0, 0.555, 0.125, { glanz: true });
    // Ärmelaufschläge, Zepter rechts, Reichsapfel links
    for (const a of arme) teil(a, kasten(0.11, 0.06, 0.12, 0.02), '#f7f3e8', 0, -0.25, 0);
    teil(arme[1]!, zylinder(0.014, 0.014, 0.58, 6), GOLD, 0.02, -0.2, 0.09, m);
    teil(arme[1]!, kugel(0.045, 8, 6), '#5ad1e6', 0.02, 0.11, 0.09, { glanz: true });
    teil(arme[1]!, kegel(0.03, 0.07, 4), GOLD, 0.02, 0.18, 0.09, m);
    teil(arme[1]!, torus(0.03, 0.01), GOLD, 0.02, 0.06, 0.09, { rx: Math.PI / 2, metall: true });
    teil(arme[0]!, kugel(0.06, 8, 6), GOLD, 0, -0.34, 0.08, m);
    teil(arme[0]!, quader(0.014, 0.08, 0.014), GOLD, 0, -0.25, 0.08, m);
    teil(arme[0]!, quader(0.05, 0.014, 0.014), GOLD, 0, -0.235, 0.08, m);
    for (const bein of beine) teil(bein, quader(0.05, 0.025, 0.02), GOLD, 0, -0.3, 0.105, m);
  },
});

/** Agenten sind Ritter: Wappenrock blau (api) oder orange (Abo), je Gebäude ein anderer Helm und ein anderes Wappen; Helfer des Königs in Gold */
const ritter = (o: { motor: string; helfer: boolean; gebaeude: string }): Kostuem => {
  const farbe = o.motor === 'api' ? '#2f5fc4' : '#d9702a';
  const zier = o.helfer ? GOLD : farbe;
  const art = namenZahl(o.gebaeude) % 3;
  return {
    hemd: farbe,
    hose: '#8f979f',
    schuhe: '#5a5f66',
    extras: (t, teil) => {
      const { koerper, arme, kopf, beine } = t;
      const m = { metall: true };
      // Kettenhaube um das Gesicht
      teil(kopf, halbkugel(0.184, 12), STAHL_D, 0, 0.03, -0.035);
      teil(kopf, kasten(0.33, 0.2, 0.12, 0.04), STAHL_D, 0, -0.06, -0.115);
      teil(kopf, kasten(0.26, 0.07, 0.24, 0.03), STAHL_D, 0, -0.17, 0.0);
      if (art === 0) {
        // Nasalhelm mit Kamm
        teil(kopf, halbkugel(0.192, 12), STAHL_H, 0, 0.065, -0.005, m);
        teil(kopf, zylinder(0.194, 0.194, 0.04, 12), STAHL_H, 0, 0.07, -0.005, m);
        teil(kopf, quader(0.035, 0.15, 0.03), STAHL_H, 0, 0.02, 0.178, m);
        teil(kopf, kasten(0.05, 0.17, 0.24, 0.025), zier, 0, 0.3, -0.04);
        teil(kopf, kasten(0.04, 0.1, 0.1, 0.02), zier, 0, 0.22, -0.2);
      } else if (art === 1) {
        // Visierhelm, das Visier hochgeklappt, wehender Federbusch
        teil(kopf, halbkugel(0.196, 12), STAHL_H, 0, 0.055, -0.01, m);
        for (const s of [-1, 1]) teil(kopf, kasten(0.03, 0.17, 0.18, 0.012), STAHL_H, s * 0.178, -0.04, -0.01, m);
        teil(kopf, kasten(0.27, 0.1, 0.1, 0.03), STAHL_H, 0, 0.16, 0.14, { rx: -0.55, metall: true });
        teil(kopf, quader(0.18, 0.014, 0.012), F.dunkel, 0, 0.185, 0.185, { rx: -0.55 });
        for (let i = 0; i < 3; i++) teil(kopf, kugel(0.055 - i * 0.008, 6, 5), zier, 0, 0.28 + i * 0.05, -0.05 - i * 0.065);
      } else {
        // Eisenhut mit breiter Krempe und Hutband
        teil(kopf, halbkugel(0.172, 12), STAHL_H, 0, 0.085, -0.005, m);
        teil(kopf, zylinder(0.27, 0.29, 0.025, 14), STAHL_H, 0, 0.088, -0.005, m);
        teil(kopf, kasten(0.03, 0.05, 0.3, 0.012), STAHL_H, 0, 0.235, -0.005, m);
        teil(kopf, zylinder(0.176, 0.176, 0.035, 12), zier, 0, 0.118, -0.005);
        teil(kopf, kegel(0.03, 0.16, 5), zier, 0.12, 0.2, -0.1, { rz: -0.4 });
      }
      // Schulterstücke, Armschienen, Kniekacheln
      for (const a of arme) {
        teil(a, kugel(0.075, 8, 6), STAHL_H, 0, 0.005, 0, m);
        teil(a, kasten(0.1, 0.1, 0.11, 0.03), STAHL_H, 0, -0.23, 0, m);
      }
      for (const bein of beine) teil(bein, kugel(0.05, 6, 5), STAHL_H, 0, -0.13, 0.055, m);
      // Wappenrock mit Rockschoß und Gürtel
      teil(koerper, kasten(0.31, 0.13, 0.21, 0.03), farbe, 0, 0.355, 0);
      guertel(t, teil, F.holzDunkel);
      if (art === 0) {
        teil(koerper, quader(0.05, 0.22, 0.012), F.tuch, 0, 0.6, 0.115);
        teil(koerper, quader(0.18, 0.05, 0.012), F.tuch, 0, 0.63, 0.115);
      } else if (art === 1) {
        for (const s of [-1, 1]) teil(koerper, quader(0.045, 0.18, 0.012), F.tuch, s * 0.05, 0.6, 0.115, { rz: s * 0.6 });
        teil(koerper, kugel(0.022, 6, 5), GOLD, 0, 0.545, 0.12, m);
      } else {
        teil(koerper, quader(0.26, 0.05, 0.012), F.tuch, 0, 0.62, 0.115);
        teil(koerper, zylinder(0.035, 0.035, 0.012, 8), GOLD, 0, 0.555, 0.117, { rx: Math.PI / 2, metall: true });
      }
      // Schild am linken Arm, Schwert in der Scheide
      teil(arme[0]!, kasten(0.03, 0.3, 0.23, 0.025), farbe, -0.07, -0.18, 0.02);
      teil(arme[0]!, quader(0.012, 0.3, 0.035), F.tuch, -0.089, -0.18, 0.02);
      teil(arme[0]!, quader(0.012, 0.035, 0.23), F.tuch, -0.089, -0.13, 0.02);
      teil(arme[0]!, kugel(0.026, 6, 5), GOLD, -0.093, -0.13, 0.02, m);
      teil(koerper, quader(0.035, 0.36, 0.035), F.holzDunkel, -0.19, 0.27, -0.06, { rx: 0.45 });
      teil(koerper, quader(0.03, 0.03, 0.13), GOLD, -0.19, 0.43, 0.02, m);
      teil(koerper, quader(0.025, 0.1, 0.025), F.holzDunkel, -0.19, 0.48, 0.045, { rx: 0.45 });
      teil(koerper, kugel(0.022, 6, 5), GOLD, -0.19, 0.53, 0.07, m);
      if (o.helfer) {
        // Helfer des Königs: goldener Umhang, Lanze mit Wimpel auf dem Rücken
        teil(koerper, kasten(0.36, 0.52, 0.045, 0.02), GOLD, 0, 0.46, -0.14, { rx: 0.09 });
        teil(koerper, kasten(0.38, 0.06, 0.26, 0.03), GOLD, 0, 0.72, -0.01);
        teil(koerper, zylinder(0.012, 0.012, 0.85, 5), F.holzDunkel, 0.13, 0.95, -0.17);
        teil(koerper, kegel(0.022, 0.07, 4), STAHL_H, 0.13, 1.41, -0.17, m);
        teil(koerper, kasten(0.24, 0.13, 0.012, 0.004), GOLD, 0.25, 1.28, -0.17);
        teil(koerper, quader(0.24, 0.03, 0.014), F.rot, 0.25, 1.28, -0.17);
      }
    },
  };
};

/** Bewohner: vierzehn Leute aus der Stadt – i wählt den Typ, rnd die Farben */
const bewohner = (i: number, rnd: () => number): Kostuem => {
  const wahl = <X,>(l: readonly X[]) => l[Math.floor(rnd() * l.length)]!;
  const haar = wahl([HAAR.braun, HAAR.blond, HAAR.rot, HAAR.schwarz]);
  const kleid = wahl(['#3f6f9a', '#8a3a4a', '#5a7a3a', '#7a5a8a', '#b0703a']);
  switch (i % 14) {
    case 0:
      // Bauer: Strohhut, Kittel, Heugabel über der Schulter
      return {
        hemd: '#8a7a55',
        hose: '#5a4a35',
        extras: (t, teil) => {
          haare(t, teil, haar);
          teil(t.kopf, zylinder(0.3, 0.31, 0.02, 12), F.stroh, 0, 0.11, 0);
          teil(t.kopf, zylinder(0.13, 0.17, 0.12, 10), F.stroh, 0, 0.17, 0);
          teil(t.kopf, zylinder(0.172, 0.172, 0.03, 10), F.rot, 0, 0.13, 0);
          guertel(t, teil, F.holzDunkel, null);
          teil(t.koerper, quader(0.2, 0.24, 0.012), '#6b5a40', 0, 0.56, 0.114);
          for (const s of [-1, 1]) teil(t.koerper, quader(0.03, 0.14, 0.012), '#6b5a40', s * 0.08, 0.7, 0.112);
          teil(t.koerper, zylinder(0.012, 0.012, 1.0, 5), F.holzHell, 0.17, 0.85, -0.1, { rx: -0.35 });
          for (const s of [-1, 0, 1]) teil(t.koerper, quader(0.012, 0.16, 0.012), F.eisen, 0.17 + s * 0.035, 1.36, -0.3, { rx: -0.35 });
        },
      };
    case 1:
      // Magd: Kopftuch, Zöpfe, Schürze, Korb am Arm
      return {
        hemd: kleid,
        hose: kleid,
        extras: (t, teil) => {
          haare(t, teil, haar);
          zoepfe(t, teil, haar, F.rot);
          teil(t.kopf, halbkugel(0.19, 12), F.tuch, 0, 0.05, -0.04);
          teil(t.kopf, kegel(0.06, 0.14, 5), F.tuch, 0, -0.02, -0.2, { rx: -2.2 });
          rock(t, teil, kleid);
          teil(t.koerper, kasten(0.22, 0.42, 0.03, 0.01), F.tuch, 0, 0.34, 0.2, { rx: -0.2 });
          teil(t.koerper, quader(0.33, 0.035, 0.235), F.tuch, 0, 0.47, 0);
          teil(t.arme[0]!, zylinder(0.1, 0.075, 0.1, 8), F.holzHell, -0.02, -0.38, 0.06);
          teil(t.arme[0]!, torus(0.07, 0.01), F.holz, -0.02, -0.3, 0.06, { ry: Math.PI / 2 });
          for (let k = 0; k < 3; k++) teil(t.arme[0]!, kugel(0.035, 5, 4), k % 2 ? F.rot : F.gold, -0.02 + (k - 1) * 0.04, -0.33, 0.06 + (k % 2) * 0.03);
        },
      };
    case 2:
      // Mönch: braune Kutte, Tonsur, Kapuze, Kordel, Holzkreuz
      return {
        hemd: '#6b4a32',
        hose: '#6b4a32',
        schuhe: '#8a6a42',
        extras: (t, teil) => {
          teil(t.kopf, torus(0.15, 0.04), HAAR.braun, 0, 0.07, -0.01, { rx: Math.PI / 2 });
          rock(t, teil, '#6b4a32', 0.38, 0.24);
          teil(t.koerper, kugel(0.14, 8, 6), '#5a3d28', 0, 0.76, -0.12);
          teil(t.koerper, kasten(0.4, 0.08, 0.3, 0.035), '#5a3d28', 0, 0.74, 0);
          teil(t.koerper, torus(0.17, 0.016), F.tuch, 0, 0.46, 0, { rx: Math.PI / 2 });
          teil(t.koerper, zylinder(0.012, 0.012, 0.2, 4), F.tuch, 0.1, 0.36, 0.15);
          teil(t.koerper, quader(0.025, 0.1, 0.012), F.holzHell, 0, 0.6, 0.115);
          teil(t.koerper, quader(0.07, 0.025, 0.012), F.holzHell, 0, 0.62, 0.115);
          teil(t.arme[1]!, kasten(0.14, 0.18, 0.05, 0.012), F.rot, 0.0, -0.3, 0.09);
        },
      };
    case 3:
      // Händlerin: weiße Haube, grünes Kleid, Geldbeutel, Kette
      return {
        hemd: '#3a7a4a',
        hose: '#3a7a4a',
        extras: (t, teil) => {
          haare(t, teil, haar);
          teil(t.kopf, halbkugel(0.195, 12), F.tuch, 0, 0.06, -0.05);
          teil(t.kopf, zylinder(0.2, 0.22, 0.03, 12), F.tuch, 0, 0.07, -0.03);
          for (const s of [-1, 1]) teil(t.kopf, kasten(0.03, 0.14, 0.1, 0.012), F.tuch, s * 0.17, -0.05, -0.03);
          rock(t, teil, '#3a7a4a', 0.36, 0.27);
          teil(t.koerper, quader(0.33, 0.03, 0.235), GOLD, 0, 0.25, 0);
          guertel(t, teil, F.holzDunkel);
          teil(t.koerper, kugel(0.05, 6, 5), F.holzHell, 0.14, 0.38, 0.1);
          teil(t.koerper, torus(0.075, 0.01), GOLD, 0, 0.66, 0.108, { metall: true });
          teil(t.koerper, kasten(0.34, 0.06, 0.24, 0.03), F.tuch, 0, 0.72, 0);
        },
      };
    case 4:
      // Junge: grüne Filzkappe mit Feder, Holzschwert
      return {
        hemd: '#5a8a3a',
        hose: '#6b5a40',
        groesse: 0.66,
        extras: (t, teil) => {
          haare(t, teil, haar);
          teil(t.kopf, kegel(0.17, 0.18, 8), '#3a6a2a', 0, 0.2, -0.03, { rx: -0.25 });
          teil(t.kopf, zylinder(0.19, 0.19, 0.03, 10), '#3a6a2a', 0, 0.12, -0.01);
          teil(t.kopf, kegel(0.02, 0.2, 4), F.rot, 0.12, 0.24, -0.06, { rz: -0.5 });
          guertel(t, teil, F.holzDunkel, null);
          teil(t.arme[1]!, quader(0.03, 0.03, 0.34), F.holzHell, 0.0, -0.31, 0.16);
          teil(t.arme[1]!, quader(0.12, 0.03, 0.03), F.holzHell, 0.0, -0.31, 0.06);
        },
      };
    case 5:
      // Spielmann: zweifarbiges Wams, Federkappe, Laute auf dem Rücken
      return {
        hemd: F.rot,
        hose: F.blau,
        schuhe: '#6a3a8a',
        extras: (t, teil) => {
          haare(t, teil, haar, true);
          teil(t.kopf, zylinder(0.19, 0.2, 0.07, 10), F.blau, 0, 0.15, -0.01, { rz: 0.15 });
          teil(t.kopf, kegel(0.025, 0.3, 4), F.tuch, -0.14, 0.3, -0.06, { rz: 0.6 });
          teil(t.koerper, kasten(0.165, 0.37, 0.228, 0.05), GOLD, 0.08, 0.55, 0);
          for (let k = 0; k < 3; k++) teil(t.koerper, kugel(0.015, 5, 4), F.tuch, 0, 0.48 + k * 0.08, 0.116);
          teil(t.koerper, kasten(0.36, 0.05, 0.25, 0.02), F.tuch, 0, 0.73, 0);
          teil(t.koerper, kugel(0.13, 8, 6), F.holzHell, -0.04, 0.5, -0.19);
          teil(t.koerper, quader(0.04, 0.34, 0.03), F.holzDunkel, 0.07, 0.76, -0.2, { rz: -0.5 });
          teil(t.koerper, zylinder(0.04, 0.04, 0.012, 8), F.dunkel, -0.04, 0.5, -0.27, { rx: Math.PI / 2 });
          for (const bein of t.beine) teil(bein, kugel(0.02, 5, 4), GOLD, 0, -0.33, 0.12, { metall: true });
        },
      };
    case 6:
      // Edeldame: spitzer Hennin mit Schleier, langes Kleid mit Goldborte
      return {
        hemd: '#4a3a8a',
        hose: '#4a3a8a',
        groesse: 1.02,
        extras: (t, teil) => {
          haare(t, teil, HAAR.blond);
          teil(t.kopf, kegel(0.13, 0.42, 10), '#8a5aa8', 0, 0.3, -0.1, { rx: -0.45 });
          teil(t.kopf, zylinder(0.14, 0.15, 0.04, 10), GOLD, 0, 0.13, -0.03, { rx: -0.45, metall: true });
          teil(t.kopf, kasten(0.16, 0.5, 0.012, 0.005), F.tuch, 0, 0.12, -0.34, { rx: 0.35, transparent: 0.7 });
          rock(t, teil, '#4a3a8a', 0.39, 0.29);
          teil(t.koerper, zylinder(0.292, 0.292, 0.035, 10), GOLD, 0, 0.04, 0);
          teil(t.koerper, quader(0.06, 0.34, 0.012), GOLD, 0, 0.56, 0.113);
          teil(t.koerper, torus(0.17, 0.014), GOLD, 0, 0.44, 0, { rx: Math.PI / 2, metall: true });
          teil(t.koerper, quader(0.03, 0.2, 0.012), GOLD, 0.03, 0.34, 0.2, { rx: -0.2 });
          for (const a of t.arme) teil(a, kegel(0.09, 0.2, 6), '#8a5aa8', 0, -0.2, -0.02, { rz: Math.PI });
          teil(t.koerper, kugel(0.022, 6, 5), '#d8413c', 0, 0.68, 0.112, { glanz: true });
        },
      };
    case 7:
      // Schmied: Glatze, schwarzer Bart, Lederschürze, Hammer
      return {
        hemd: '#c9b89a',
        hose: '#4a4038',
        groesse: 1.08,
        extras: (t, teil) => {
          bart(t, teil, HAAR.schwarz);
          teil(t.kopf, zylinder(0.174, 0.174, 0.035, 12), F.rot, 0, 0.09, 0);
          for (const s of [-1, 1]) teil(t.kopf, quader(0.06, 0.02, 0.012), HAAR.schwarz, s * 0.06, 0.075, 0.153, { rz: s * 0.25 });
          teil(t.koerper, kasten(0.27, 0.5, 0.03, 0.01), '#5a3a24', 0, 0.42, 0.12);
          for (const s of [-1, 1]) teil(t.koerper, quader(0.03, 0.2, 0.012), '#5a3a24', s * 0.1, 0.7, 0.112);
          guertel(t, teil, F.dunkel);
          for (const a of t.arme) teil(a, kasten(0.1, 0.07, 0.11, 0.02), '#5a3a24', 0, -0.24, 0);
          teil(t.arme[1]!, quader(0.03, 0.03, 0.3), F.holzHell, 0, -0.32, 0.13);
          teil(t.arme[1]!, kasten(0.14, 0.08, 0.08, 0.01), F.eisen, 0, -0.32, 0.28);
        },
      };
    case 8:
      // Stadtwache: Eisenhut, rot-weißer Waffenrock, Hellebarde
      return {
        hemd: F.rot,
        hose: '#8f979f',
        schuhe: '#5a5f66',
        extras: (t, teil) => {
          const m = { metall: true };
          haare(t, teil, haar);
          teil(t.kopf, halbkugel(0.172, 12), STAHL_H, 0, 0.085, -0.005, m);
          teil(t.kopf, zylinder(0.26, 0.28, 0.025, 14), STAHL_H, 0, 0.088, -0.005, m);
          teil(t.koerper, kasten(0.165, 0.37, 0.228, 0.05), F.tuch, -0.08, 0.55, 0);
          teil(t.koerper, kasten(0.31, 0.12, 0.21, 0.03), F.rot, 0, 0.36, 0);
          guertel(t, teil, F.holzDunkel);
          teil(t.arme[1]!, zylinder(0.014, 0.014, 1.25, 5), F.holzDunkel, 0.03, 0.05, 0.08);
          teil(t.arme[1]!, kegel(0.03, 0.16, 4), STAHL_H, 0.03, 0.75, 0.08, m);
          teil(t.arme[1]!, kasten(0.012, 0.14, 0.12, 0.005), STAHL_H, 0.03, 0.6, 0.13, m);
        },
      };
    case 9:
      // Mädchen: Zöpfe, Blumenkranz, rotes Kleid
      return {
        hemd: '#b8444a',
        hose: '#b8444a',
        groesse: 0.62,
        extras: (t, teil) => {
          haare(t, teil, HAAR.blond);
          zoepfe(t, teil, HAAR.blond, F.blau);
          teil(t.kopf, torus(0.15, 0.025), F.efeu, 0, 0.12, -0.02, { rx: Math.PI / 2 });
          for (let k = 0; k < 6; k++) teil(t.kopf, kugel(0.025, 5, 4), k % 2 ? F.tuch : GOLD, Math.sin(k * 1.05) * 0.15, 0.135, Math.cos(k * 1.05) * 0.15 - 0.02);
          rock(t, teil, '#b8444a', 0.3, 0.26);
          teil(t.koerper, kasten(0.2, 0.3, 0.03, 0.01), F.tuch, 0, 0.36, 0.19, { rx: -0.25 });
          teil(t.koerper, kasten(0.34, 0.05, 0.24, 0.02), F.tuch, 0, 0.73, 0);
        },
      };
    case 10:
      // Gaukler: Schellenkappe, Rautenwams in Rot und Gold
      return {
        hemd: GOLD,
        hose: F.rot,
        schuhe: F.gruen,
        extras: (t, teil) => {
          teil(t.kopf, halbkugel(0.185, 12), F.rot, 0, 0.04, -0.03);
          for (const s of [-1, 1]) {
            teil(t.kopf, kegel(0.07, 0.3, 6), s < 0 ? F.rot : F.gruen, s * 0.16, 0.2, -0.02, { rz: -s * 0.9 });
            teil(t.kopf, kugel(0.028, 6, 5), GOLD, s * 0.29, 0.29, -0.02, { metall: true });
          }
          teil(t.koerper, kasten(0.165, 0.37, 0.228, 0.05), F.rot, 0.08, 0.55, 0);
          for (let k = 0; k < 5; k++) teil(t.koerper, kegel(0.045, 0.1, 4), k % 2 ? F.gruen : F.rot, (k - 2) * 0.075, 0.72, 0.1, { rz: Math.PI });
          for (let k = 0; k < 3; k++) teil(t.koerper, kugel(0.018, 5, 4), F.gruen, 0, 0.46 + k * 0.08, 0.116);
          for (const bein of t.beine) teil(bein, kegel(0.03, 0.1, 5), F.gruen, 0, -0.3, 0.14, { rx: 1.0 });
        },
      };
    case 11:
      // Gelehrter: langer grauer Bart, Barett, dunkle Robe, Gehstock
      return {
        hemd: '#3a3f55',
        hose: '#3a3f55',
        extras: (t, teil) => {
          haare(t, teil, HAAR.grau, true);
          bart(t, teil, HAAR.grau, true);
          teil(t.kopf, zylinder(0.2, 0.17, 0.07, 10), '#5a2a3a', 0, 0.15, -0.01);
          teil(t.kopf, kugel(0.03, 6, 5), GOLD, 0, 0.2, -0.01, { metall: true });
          rock(t, teil, '#3a3f55', 0.38, 0.25);
          teil(t.koerper, quader(0.07, 0.6, 0.012), '#5a2a3a', 0, 0.4, 0.2, { rx: -0.16 });
          teil(t.koerper, kasten(0.38, 0.07, 0.28, 0.03), '#5a2a3a', 0, 0.73, 0);
          teil(t.arme[1]!, zylinder(0.016, 0.016, 0.95, 5), F.holzDunkel, 0.02, -0.2, 0.09);
          teil(t.arme[1]!, kugel(0.035, 6, 5), F.holzHell, 0.02, 0.29, 0.09);
          teil(t.arme[0]!, kasten(0.05, 0.22, 0.17, 0.012), F.rot, -0.06, -0.26, 0.04);
        },
      };
    case 12:
      // Bäcker: weiße Mütze und Schürze, Brotkorb
      return {
        hemd: F.tuch,
        hose: '#8a7a6a',
        extras: (t, teil) => {
          haare(t, teil, haar);
          teil(t.kopf, zylinder(0.16, 0.175, 0.1, 10), '#ffffff', 0, 0.16, -0.01);
          teil(t.kopf, kugel(0.17, 8, 6), '#ffffff', 0, 0.26, -0.03);
          teil(t.koerper, kasten(0.26, 0.44, 0.03, 0.01), '#ffffff', 0, 0.4, 0.12);
          teil(t.koerper, kugel(0.16, 8, 6), F.tuch, 0, 0.5, 0.04);
          teil(t.arme[0]!, zylinder(0.11, 0.08, 0.1, 8), F.holzHell, -0.02, -0.38, 0.08);
          for (let k = 0; k < 3; k++) teil(t.arme[0]!, kugel(0.045, 6, 4), k % 2 ? F.stroh : F.holzHell, -0.02 + (k - 1) * 0.05, -0.32, 0.08);
        },
      };
    default:
      // Jägerin: grüne Gugel, Köcher und Bogen auf dem Rücken
      return {
        hemd: '#4a6a3a',
        hose: '#5a4a35',
        extras: (t, teil) => {
          haare(t, teil, haar);
          teil(t.kopf, halbkugel(0.195, 12), '#3a5a2a', 0, 0.04, -0.045);
          teil(t.kopf, kegel(0.08, 0.26, 6), '#3a5a2a', 0, 0.16, -0.2, { rx: -1.9 });
          teil(t.koerper, kasten(0.4, 0.1, 0.3, 0.04), '#3a5a2a', 0, 0.73, 0);
          guertel(t, teil, F.holzDunkel);
          teil(t.koerper, zylinder(0.045, 0.04, 0.34, 6), F.holz, 0.09, 0.62, -0.15, { rz: -0.3 });
          for (let k = 0; k < 3; k++) teil(t.koerper, quader(0.012, 0.12, 0.03), k % 2 ? F.rot : F.tuch, 0.13 + k * 0.02, 0.84, -0.15, { rz: -0.3 });
          teil(t.koerper, torus(0.3, 0.012), F.holzHell, -0.05, 0.6, -0.15, { rz: 0.3 });
          teil(t.koerper, quader(0.012, 0.6, 0.012), F.tuch, -0.05, 0.6, -0.15, { rz: 0.3 });
        },
      };
  }
};

// ---- Fahrzeuge ------------------------------------------------------------------------------------------

const FELLE = ['#8a5a3a', '#4a3a30', '#c9b18a', '#e8e2d2', '#5a4030'];
/** beide Räder einer Achse als ein bewegliches Teil (rollen vorwärts) */
function achse(b: Bausatz, x: number, y: number, r: number, spur: number, tempo = 6) {
  drehend(
    b,
    x,
    y,
    0,
    (u) => {
      for (const s of [-1, 1]) {
        u.teil(torus(r, r * 0.16), F.holzDunkel, 0, 0, s * spur, K);
        u.teil(zylinder(r * 0.22, r * 0.22, 0.06, 6), F.holzDunkel, 0, 0, s * spur, { rx: Math.PI / 2, ...K });
        for (let i = 0; i < 3; i++) u.teil(quader(r * 2 - 0.02, r * 0.14, 0.02), F.holzDunkel, 0, 0, s * spur, { rz: (i * Math.PI) / 3, ...K });
      }
      u.teil(zylinder(0.02, 0.02, spur * 2, 5), F.holzDunkel, 0, 0, 0, { rx: Math.PI / 2, ...K });
    },
    { tempo: -tempo },
  );
}
/** Kutscher auf dem Bock */
function kutscher(b: Bausatz, x: number, y: number, farbe: string, hut: 'stroh' | 'kappe' | 'feder' = 'stroh') {
  b.teil(kasten(0.13, 0.19, 0.17, 0.04), farbe, x, y + 0.1, 0);
  for (const s of [-1, 1]) b.teil(quader(0.14, 0.05, 0.05), farbe, x + 0.07, y + 0.12, s * 0.1, { rz: -0.5 });
  b.teil(kugel(0.07, 8, 6), F.haut, x, y + 0.26, 0);
  if (hut === 'stroh') {
    b.teil(zylinder(0.12, 0.125, 0.015, 8), F.stroh, x, y + 0.31, 0);
    b.teil(zylinder(0.055, 0.07, 0.06, 8), F.stroh, x, y + 0.345, 0);
  } else {
    b.teil(zylinder(0.08, 0.075, 0.05, 8), hut === 'feder' ? F.dunkel : F.holz, x, y + 0.33, 0);
    if (hut === 'feder') b.teil(kegel(0.015, 0.14, 4), F.tuch, x - 0.05, y + 0.41, 0.03, { rz: 0.5 });
  }
}
function fahrzeug(farbe: string, i: number) {
  const art = i % 7;
  const fell = FELLE[i % FELLE.length]!;
  const trab = 9;
  if (art === 1 || art === 5) {
    // Reiter: Ritter mit Lanze (1) oder Bote im wehenden Umhang (5)
    const bote = art === 5;
    return fahrzeugAus(
      (b) => {
        ross(b, 0, 0, FELLE[(i + 2) % FELLE.length]!, { s: 0.85, sattel: F.holzDunkel, decke: bote ? undefined : farbe, lauf: bote ? 13 : trab });
        b.teil(kasten(0.16, 0.22, 0.2, 0.05), farbe, 0, 0.7, 0);
        for (const s of [-1, 1]) {
          b.teil(kasten(0.07, 0.22, 0.07, 0.02), bote ? F.holz : F.stahl, 0.03, 0.5, s * 0.14);
          b.teil(quader(0.06, 0.16, 0.06), farbe, 0.02, 0.7, s * 0.13, { rz: -0.4 });
        }
        if (bote) {
          b.teil(kugel(0.085, 8, 6), F.haut, 0.01, 0.9, 0);
          b.teil(zylinder(0.1, 0.09, 0.05, 8), F.dunkel, 0.01, 0.97, 0);
          b.teil(kegel(0.015, 0.16, 4), F.tuch, -0.05, 1.06, 0.04, { rz: 0.6 });
          b.teil(kasten(0.14, 0.14, 0.2, 0.03), F.holzHell, -0.14, 0.56, 0.14);
          b.teil(zylinder(0.03, 0.03, 0.012, 6), F.rot, -0.14, 0.56, 0.245, { rx: Math.PI / 2 });
          wehend(b, -0.08, 0.8, 0, (u) => void u.teil(quader(0.34, 0.02, 0.24), farbe, -0.17, -0.02, 0, K), { achse: 'z', staerke: 0.22, tempo: 7 });
        } else {
          b.teil(kugel(0.09, 8, 6), STAHL_H, 0.01, 0.9, 0, { metall: true });
          b.teil(quader(0.02, 0.03, 0.1), F.dunkel, 0.095, 0.91, 0);
          b.teil(kasten(0.03, 0.12, 0.12, 0.01), farbe, -0.01, 1.03, 0);
          b.teil(kasten(0.02, 0.2, 0.16, 0.02), farbe, 0.02, 0.68, 0.17);
          b.teil(zylinder(0.012, 0.012, 1.05, 5), F.holzDunkel, 0.08, 0.98, -0.16, { rz: -0.28 });
          b.teil(kegel(0.02, 0.07, 4), F.stahl, 0.235, 1.51, -0.16, { rz: -0.28 });
          fahne(b, 0.2, 1.38, -0.16, farbe, { w: 0.2, h: 0.1, ry: Math.PI });
        }
      },
      {
        tick: (obj, t) => {
          obj.position.y = Math.abs(Math.sin(t * (bote ? 6.5 : 4.5) + i)) * (bote ? 0.045 : 0.03);
          obj.rotation.z = Math.sin(t * (bote ? 13 : 9) + i) * 0.03;
        },
      },
    );
  }
  if (art === 4) {
    // Kutsche des Adels: geschlossener Kasten mit Goldzier, Fenster, Kutscher mit Federhut, Truhe
    return fahrzeugAus(
      (b) => {
        ross(b, 0.38, 0, '#e8e2d2', { s: 0.66, lauf: trab, maehne: '#c9c2b0', decke: farbe });
        for (const s of [-1, 1]) b.teil(quader(0.4, 0.022, 0.022), F.holzDunkel, 0.12, 0.25, s * 0.1);
        b.teil(kasten(0.6, 0.05, 0.36, 0.01), F.holzDunkel, -0.3, 0.26, 0);
        b.teil(kasten(0.46, 0.34, 0.36, 0.05), farbe, -0.34, 0.47, 0);
        b.teil(kasten(0.52, 0.06, 0.4, 0.03), F.holzDunkel, -0.34, 0.66, 0);
        b.teil(quader(0.47, 0.03, 0.37), GOLD, -0.34, 0.33, 0, { metall: true });
        b.teil(quader(0.47, 0.025, 0.37), GOLD, -0.34, 0.615, 0, { metall: true });
        for (const s of [-1, 1]) {
          fenster(b, -0.34, 0.5, s * 0.181, s > 0 ? 0 : Math.PI, { w: 0.16, h: 0.14, rahmen: GOLD });
          b.teil(kugel(0.025, 5, 4), GOLD, -0.12 + 0.02, 0.72, s * 0.17, { metall: true });
          b.teil(kugel(0.025, 5, 4), GOLD, -0.58, 0.72, s * 0.17, { metall: true });
        }
        b.teil(kasten(0.16, 0.12, 0.28, 0.02), F.holz, -0.67, 0.36, 0);
        b.teil(quader(0.14, 0.04, 0.3), F.holzDunkel, -0.06, 0.4, 0);
        kutscher(b, -0.05, 0.42, F.dunkel, 'feder');
        achse(b, -0.12, 0.13, 0.13, 0.2);
        achse(b, -0.52, 0.16, 0.16, 0.2);
      },
      { tick: (obj, t) => void (obj.position.y = Math.abs(Math.sin(t * 6 + i)) * 0.012) },
    );
  }
  // Wagen: Fässer (0), Ochsenkarren mit Säcken (2), Heuwagen (3), Planwagen (6)
  return fahrzeugAus(
    (b) => {
      if (art === 2) ross(b, 0.28, 0, ['#8a6a4a', '#c9b18a', '#5a4030'][i % 3]!, { s: 0.78, ochse: true, lauf: 5 });
      else ross(b, 0.3, 0, fell, { s: 0.72, lauf: trab });
      for (const s of [-1, 1]) b.teil(quader(0.44, 0.025, 0.025), F.holzDunkel, 0.02, 0.26, s * 0.11);
      b.teil(kasten(0.58, 0.06, 0.4, 0.01), F.holz, -0.36, 0.25, 0);
      achse(b, -0.38, 0.16, 0.16, 0.23, art === 2 ? 3.5 : 6);
      if (art === 3) {
        // Leiterwagen hoch beladen mit Heu, Forke obenauf
        for (const s of [-1, 1]) {
          for (let k = 0; k < 4; k++) b.teil(quader(0.025, 0.3, 0.025), F.holzHell, -0.6 + k * 0.16, 0.42, s * 0.2, { rx: -s * 0.25 });
          b.teil(quader(0.58, 0.025, 0.025), F.holzHell, -0.36, 0.55, s * 0.235);
        }
        b.teil(kasten(0.6, 0.3, 0.42, 0.12), F.stroh, -0.36, 0.48, 0);
        b.teil(kugel(0.24, 8, 6), F.stroh, -0.36, 0.64, 0, { sx: 1.25, sy: 0.75 });
        b.teil(quader(0.4, 0.02, 0.02), F.holzHell, -0.36, 0.84, 0.03, { rz: 0.25 });
        b.teil(quader(0.5, 0.012, 0.012), farbe, -0.36, 0.7, 0.2, { rz: 0.05 });
        kutscher(b, -0.1, 0.5, farbe, 'stroh');
        return;
      }
      for (const s of [-1, 1]) b.teil(kasten(0.58, 0.16, 0.03, 0.01), F.holzHell, -0.36, 0.34, s * 0.2);
      b.teil(kasten(0.03, 0.16, 0.4, 0.01), F.holzHell, -0.64, 0.34, 0);
      if (art === 0) {
        fass(b, -0.5, 0.28, 0, 0.62);
        fass(b, -0.28, 0.28, 0.07, 0.6);
        fass(b, -0.3, 0.28, -0.1, 0.5);
        b.teil(kasten(0.2, 0.1, 0.3, 0.04), farbe, -0.14, 0.33, 0);
        kutscher(b, -0.12, 0.38, farbe, 'kappe');
      } else if (art === 2) {
        sack(b, -0.5, 0.28, 0.05, 0.75);
        sack(b, -0.3, 0.28, -0.06, 0.7, F.putzWarm);
        sack(b, -0.42, 0.42, 0, 0.6);
        b.teil(kasten(0.18, 0.1, 0.3, 0.04), farbe, -0.13, 0.33, 0);
        kutscher(b, -0.12, 0.38, farbe, 'stroh');
      } else {
        // Planwagen: Spriegel und Plane in der Wagenfarbe mit hellen Streifen
        for (let k = 0; k < 5; k++) b.teil(zylinder(0.21, 0.21, 0.1, 10), k % 2 ? F.tuch : farbe, -0.56 + k * 0.1, 0.42, 0, { rz: Math.PI / 2, sy: 1 });
        b.teil(zylinder(0.17, 0.17, 0.02, 10), F.dunkel, -0.6, 0.44, 0, { rz: Math.PI / 2 });
        b.teil(quader(0.16, 0.04, 0.3), F.holzDunkel, -0.1, 0.36, 0);
        kutscher(b, -0.08, 0.38, farbe, 'kappe');
        b.teil(zylinder(0.05, 0.04, 0.08, 6), F.eisen, -0.66, 0.3, 0.16);
      }
    },
    { tick: (obj, t) => void (obj.position.y = Math.abs(Math.sin(t * (art === 2 ? 4 : 7) + i)) * 0.016) },
  );
}

// ---- Umland ---------------------------------------------------------------------------------------------

/** lokaler Punkt eines gedrehten Abschnitts → Welt (wie b.mit) */
const welt = (x: number, z: number, ry: number, lx: number, lz: number): [number, number] => [x + lx * Math.cos(ry) + lz * Math.sin(ry), z - lx * Math.sin(ry) + lz * Math.cos(ry)];

/** Zelt mit Streifen und Wimpel */
function zelt(b: Bausatz, x: number, y: number, z: number, ry: number, farbe: string, s = 1) {
  b.mit(
    x,
    y,
    z,
    ry,
    () => {
      b.teil(zylinder(0.85, 0.9, 0.7, 10), F.tuch, 0, 0.35, 0, { flach: true });
      for (let i = 0; i < 5; i++) b.teil(quader(0.2, 0.7, 0.02), farbe, Math.sin((i * TAU) / 5 + 0.6) * 0.88, 0.35, Math.cos((i * TAU) / 5 + 0.6) * 0.88, { ry: (i * TAU) / 5 + 0.6 });
      b.teil(kegel(1.02, 1.0, 10), farbe, 0, 1.2, 0, { flach: true });
      b.teil(kegel(0.6, 0.6, 10), F.tuch, 0, 1.45, 0, { flach: true });
      b.teil(zylinder(1.03, 1.03, 0.07, 10), F.gold, 0, 0.72, 0);
      b.teil(quader(0.42, 0.56, 0.03), F.dunkel, 0, 0.28, 0.88);
      for (const q of [-1, 1]) b.teil(quader(0.2, 0.6, 0.03), farbe, q * 0.3, 0.3, 0.9, { ry: -q * 0.5 });
      b.teil(zylinder(0.02, 0.02, 0.6, 5), F.holzDunkel, 0, 1.95, 0);
      fahne(b, 0, 2.15, 0, farbe, { w: 0.42, h: 0.2 });
      for (let i = 0; i < 4; i++) b.teil(quader(0.012, 0.9, 0.012), F.holzHell, Math.sin((i * TAU) / 4) * 1.15, 0.36, Math.cos((i * TAU) / 4) * 1.15, { rz: -Math.sin((i * TAU) / 4) * 0.9, rx: Math.cos((i * TAU) / 4) * 0.9 });
    },
    s,
  );
}
/** Turnierritter zu Pferd mit eingelegter Lanze (Nase +x) */
function tjoster(u: Bausatz, farbe: string, fell: string) {
  ross(u, 0, 0, fell, { s: 0.95, decke: farbe, sattel: F.holzDunkel });
  u.teil(kasten(0.18, 0.25, 0.22, 0.05), farbe, 0, 0.8, 0);
  for (const q of [-1, 1]) u.teil(kasten(0.08, 0.24, 0.08, 0.02), F.stahl, 0.03, 0.57, q * 0.16);
  u.teil(kugel(0.1, 8, 6), F.stahl, 0.01, 1.02, 0, { metall: true });
  u.teil(kasten(0.03, 0.14, 0.16, 0.01), farbe, -0.02, 1.16, 0);
  u.teil(kasten(0.03, 0.24, 0.2, 0.02), farbe, 0.08, 0.78, -0.17);
  u.teil(zylinder(0.02, 0.012, 1.5, 5), F.tuch, 0.45, 0.8, 0.17, { rz: -Math.PI / 2 + 0.06 });
}

function umland(k: Parameters<NonNullable<DorfStil['umland']>>[0]) {
  const g = k.grenzen;
  const tief = g.maxZ - g.minZ;
  const breit = g.maxX - g.minX;
  const lichter: number[] = [];
  const licht = (x: number, y: number, z: number) => void lichter.push(x, y, z);
  const boden = (x: number, z: number) => Math.max(0, k.hoehe(x, z));
  /** weicht den Seen aus */
  const frei = (x: number, z: number, r: number): [number, number] => {
    for (const s of k.seen) {
      const d = Math.hypot(x - s.x, z - s.z);
      if (d < s.r + r) return [s.x + ((x - s.x) / (d || 1)) * (s.r + r), s.z + ((z - s.z) / (d || 1)) * (s.r + r)];
    }
    return [x, z];
  };
  const fein = !k.sparsam;

  const u = umlandAus((b) => {
    // ---- Stadtmauer: Wehrgang, Zinnen, Scharten, Wachen, Feuerkörbe; Tore mit zwei Türmen, Fallgitter und Bannern ----
    const mh = 1.7;
    let nr = 0;
    ringsum(
      k,
      2.4,
      FELD * 2,
      (x, z, ry, lang, tor) => {
        nr++;
        b.mit(x, 0, z, ry, () => {
          if (tor) {
            const tx = lang / 2 - 0.3;
            for (const s of [-1, 1]) {
              b.teil(kasten(0.72, 3.0, 1.0, 0.03), F.steinHell, s * tx, 1.5, 0);
              b.teil(kasten(0.8, 0.3, 1.08, 0.02), F.steinDunkel, s * tx, 0.15, 0);
              b.teil(kasten(0.84, 0.12, 1.12, 0.02), F.stein, s * tx, 2.72, 0);
              if (fein) for (const v of [-1, 1]) steine(b, 0.66, 2.5, s * tx, 0.3, v * 0.5, v > 0 ? 0 : Math.PI, { n: 8, saat: nr + s, hell: F.stein, dunkel: F.steinDunkel });
              zinnen(b, 0.84, 1.12, 3.0, F.stein, { x: s * tx, h: 0.2, breite: 0.2 });
              b.teil(pyramide(0.52, 0.85), F.ziegel, s * tx, 3.42, 0);
              b.teil(zylinder(0.015, 0.015, 0.5, 5), F.eisen, s * tx, 4.05, 0);
              fahne(b, s * tx, 4.15, 0, s < 0 ? F.rot : F.blau, { w: 0.5, h: 0.26, zweit: F.gold });
              scharte(b, s * tx, 2.1, -0.5, Math.PI);
              scharte(b, s * tx, 2.1, 0.5, 0);
              // Fackel innen und außen
              b.teil(zylinder(0.05, 0.03, 0.1, 6), F.eisen, s * (tx - 0.42), 1.55, -0.52);
              b.teil(kegel(0.05, 0.16, 5), '#ffb347', s * (tx - 0.42), 1.68, -0.52, { leuchten: '#ff8a2a', ...K });
              const [lx, lz] = welt(x, z, ry, s * (tx - 0.42), -0.6);
              licht(lx, 1.7, lz);
            }
            // Torbogen mit Wehrgang darüber, Fallgitter, Wappen
            b.teil(kasten(lang - 1.2, 0.9, 0.8, 0.03), F.stein, 0, 2.15, 0);
            b.teil(kasten(lang - 1.2, 0.1, 0.9, 0.02), F.steinHell, 0, 2.62, 0);
            zinnen(b, lang - 1.3, 0.9, 2.67, F.steinHell, { h: 0.18, breite: 0.17 });
            for (const s of [-1, 1]) b.teil(quader(0.3, 0.28, 0.82), F.stein, s * (lang / 2 - 0.8), 1.62, 0, { rz: s * 0.6 });
            for (let i = -3; i <= 3; i++) b.teil(quader(0.03, 0.42, 0.03), F.eisen, i * 0.15, 1.5, -0.2);
            b.teil(quader(1.0, 0.03, 0.03), F.eisen, 0, 1.45, -0.2);
            for (let i = -3; i <= 3; i++) b.teil(kegel(0.025, 0.07, 4), F.eisen, i * 0.15, 1.26, -0.2, { rz: Math.PI });
            for (const v of [-1, 1]) {
              b.teil(kasten(0.34, 0.4, 0.04, 0.02), F.rot, 0, 2.2, v * 0.42);
              b.teil(quader(0.08, 0.4, 0.045), F.gold, 0, 2.2, v * 0.42);
              b.teil(quader(0.34, 0.08, 0.045), F.gold, 0, 2.24, v * 0.42);
            }
            banner(b, -tx, 2.5, -0.51, Math.PI, F.rot, 1.0, 0.34);
            banner(b, tx, 2.5, -0.51, Math.PI, F.blau, 1.0, 0.34);
            // offene Torflügel innen, Holzbrücke außen
            for (const s of [-1, 1]) {
              b.teil(kasten(0.05, 1.3, 0.55, 0.01), F.holz, s * (lang / 2 - 0.69), 0.67, 0.72);
              for (const yy of [0.3, 1.05]) b.teil(quader(0.06, 0.06, 0.56), F.eisen, s * (lang / 2 - 0.69), yy, 0.72);
            }
            b.teil(kasten(1.2, 0.05, 1.1, 0.01), F.holz, 0, 0.03, -0.95);
            for (let i = 0; i < 5; i++) b.teil(quader(1.22, 0.012, 0.02), F.holzDunkel, 0, 0.058, -0.5 - i * 0.22, K);
            for (const s of [-1, 1]) for (const zz of [-0.5, -1.4]) b.teil(quader(0.07, 0.42, 0.07), F.holzDunkel, s * 0.6, 0.21, zz);
            for (const s of [-1, 1]) b.teil(quader(0.04, 0.04, 0.95), F.holzDunkel, s * 0.6, 0.36, -0.95);
            // Torwache
            pendler(b, 0, 2.67, 0.05, lang - 1.9, (f) => wachfigur(f, F.blau, 0.82), { tempo: 0.16 });
            return;
          }
          b.teil(kasten(lang + 0.02, mh, 0.55, 0.03), F.stein, 0, mh / 2, 0);
          b.teil(kasten(lang + 0.03, 0.26, 0.66, 0.02), F.steinDunkel, 0, 0.13, 0);
          if (fein) {
            steine(b, lang - 0.1, mh - 0.4, 0, 0.26, -0.275, Math.PI, { n: 9, saat: nr });
            steine(b, lang - 0.1, mh - 0.4, 0, 0.26, 0.275, 0, { n: 6, saat: nr + 99 });
          }
          // Wehrgang: Plattform, Brustwehr mit Zinnen außen, Holzgeländer und Stützen innen
          b.teil(kasten(lang + 0.02, 0.08, 0.86, 0.01), F.steinHell, 0, mh, 0.1);
          b.teil(kasten(lang + 0.02, 0.3, 0.14, 0.01), F.stein, 0, mh + 0.19, -0.27);
          const n = Math.max(2, Math.round(lang / 0.5));
          for (let i = 0; i < n; i++) b.teil(kasten(0.26, 0.2, 0.15, 0.02), F.steinHell, -lang / 2 + ((i + 0.5) * lang) / n, mh + 0.43, -0.27);
          b.teil(quader(lang, 0.04, 0.04), F.holz, 0, mh + 0.4, 0.5);
          for (let i = 0; i <= 2; i++) {
            const px = -lang / 2 + 0.1 + (i * (lang - 0.2)) / 2;
            b.teil(quader(0.05, 0.4, 0.05), F.holzDunkel, px, mh + 0.2, 0.5);
            b.teil(quader(0.06, 0.55, 0.06), F.holzDunkel, px, mh - 0.3, 0.42, { rx: -0.5 });
          }
          scharte(b, 0, 1.05, -0.275, Math.PI);
          if (nr % 4 === 1) efeu(b, lang * 0.2, 0, -0.29, Math.PI, 0.7, 1.3, nr);
          if (nr % 5 === 3) efeu(b, -lang * 0.2, 0, 0.29, 0, 0.6, 1.5, nr);
          // Feuerkorb auf jedem dritten Abschnitt (glimmt, nachts ein Lichtpunkt)
          if (nr % 3 === 0) {
            b.teil(zylinder(0.09, 0.06, 0.12, 6), F.eisen, lang * 0.3, mh + 0.32, 0.2);
            b.teil(quader(0.03, 0.24, 0.03), F.eisen, lang * 0.3, mh + 0.16, 0.2);
            b.teil(kegel(0.07, 0.2, 5), '#ffb347', lang * 0.3, mh + 0.47, 0.2, { leuchten: '#ff8a2a', ...K });
            const [lx, lz] = welt(x, z, ry, lang * 0.3, 0.2);
            licht(lx, mh + 0.5, lz);
          }
          // Wache auf jedem fünften Abschnitt
          if (nr % (fein ? 5 : 9) === 2) pendler(b, 0, mh + 0.04, 0.12, lang * 0.8, (f) => wachfigur(f, nr % 2 ? F.rot : F.blau, 0.82), { tempo: 0.14 + (nr % 3) * 0.03 });
          // Leiter, Fässer, Kisten an der Innenseite
          if (nr % 7 === 4) {
            for (const s of [-1, 1]) b.teil(quader(0.035, 1.9, 0.035), F.holzHell, 0.5 + s * 0.14, 0.9, 0.62, { rx: -0.2 });
            for (let i = 0; i < 6; i++) b.teil(quader(0.3, 0.03, 0.03), F.holzHell, 0.5, 0.2 + i * 0.28, 0.79 - i * 0.057);
          }
          if (nr % 7 === 6) {
            fass(b, -0.5, 0, 0.6, 0.9);
            kiste(b, -0.1, 0, 0.62, 0.8);
          }
        });
      },
      (x, z) => {
        // Eckturm: Rundturm mit Kegeldach, Wehrerker, Fahne
        rundturm(b, x, z, 0.95, 3.2, F.steinHell, { y0: 0, fugen: F.fuge });
        b.teil(zylinder(1.02, 1.08, 0.4, 12), F.steinDunkel, x, 0.2, z);
        if (fein) rundSteine(b, x, z, 0.955, 0.3, 2.9, 22, x + z);
        b.teil(zylinder(1.12, 0.95, 0.28, 12), F.stein, x, 3.3, z);
        for (let i = 0; i < 10; i++) b.teil(kasten(0.3, 0.26, 0.14, 0.02), F.steinHell, x + Math.sin((i * TAU) / 10) * 1.05, 3.57, z + Math.cos((i * TAU) / 10) * 1.05, { ry: (i * TAU) / 10 });
        b.teil(kegel(0.92, 1.5, 12), F.ziegel, x, 4.2, z, { flach: true });
        b.teil(zylinder(0.94, 0.94, 0.06, 12), F.ziegelDunkel, x, 3.47, z);
        b.teil(zylinder(0.015, 0.015, 0.6, 5), F.eisen, x, 5.2, z);
        b.teil(kugel(0.045, 6, 5), F.gold, x, 4.97, z, { metall: true });
        fahne(b, x, 5.35, z, F.rot, { w: 0.6, h: 0.3, zweit: F.gold });
        const aussen = Math.atan2(x - k.mitte.x, z - k.mitte.z);
        for (const da of [0, 1.4, -1.4, Math.PI]) {
          const a = aussen + da;
          b.teil(quader(0.2, 0.34, 0.04), '#ffd27a', x + Math.sin(a) * 0.95, 2.4, z + Math.cos(a) * 0.95, { ry: a, leuchten: '#c98a3a', ...K });
          b.teil(quader(0.03, 0.36, 0.05), F.dunkel, x + Math.sin(a) * 0.955, 2.4, z + Math.cos(a) * 0.955, { ry: a });
          scharte(b, x + Math.sin(a + 0.7) * 0.95, 1.3, z + Math.cos(a + 0.7) * 0.95, a + 0.7);
        }
        licht(x + Math.sin(aussen + Math.PI) * 1.05, 2.4, z + Math.cos(aussen + Math.PI) * 1.05);
        efeu(b, x + Math.sin(aussen + 2.4) * 0.97, 0, z + Math.cos(aussen + 2.4) * 0.97, aussen + 2.4, 0.8, 2.0, x * 3 + z);
      },
    );

    // ---- Galgenhügel im Norden: Galgen mit pendelnder Schlinge, Raben, Kreuze, toter Baum ----
    {
      const [gx, gz] = frei(k.mitte.x - breit * 0.1, g.minZ - 9.5, 5);
      const gy = boden(gx, gz);
      b.mit(gx, gy - 0.4, gz, 0.45, () => {
        b.teil(ikosaeder(3.4, 1), '#7c9a55', 0, 0, 0, { sy: 0.52, flach: true });
        b.teil(ikosaeder(2.0, 1), '#8aa35c', 1.9, -0.1, 1.3, { sy: 0.45, flach: true });
        b.teil(ikosaeder(1.6, 1), '#6f8f4c', -2.1, 0, 1.0, { sy: 0.5, flach: true });
        // Trampelpfad
        for (let i = 0; i < 6; i++) b.teil(zylinder(0.3, 0.3, 0.03, 7), F.erde, 0.3 + i * 0.32, 1.7 - i * i * 0.045, 0.9 + i * 0.5, { sx: 1.2 });
        // Podest mit Treppe
        b.teil(kasten(1.7, 0.12, 1.2, 0.02), F.holz, 0, 2.2, 0);
        for (let i = -3; i <= 3; i++) b.teil(quader(0.02, 0.125, 1.2), F.holzDunkel, i * 0.24, 2.2, 0);
        for (const [sx, sz] of [[-0.75, -0.5], [0.75, -0.5], [-0.75, 0.5], [0.75, 0.5]] as const) b.teil(quader(0.1, 0.6, 0.1), F.holzDunkel, sx, 1.9, sz);
        for (let i = 0; i < 3; i++) b.teil(kasten(0.5, 0.08, 0.2, 0.01), F.holzHell, 1.0 + i * 0.2, 2.1 - i * 0.14, 0.4);
        // Galgen
        b.teil(quader(0.15, 2.4, 0.15), F.holzDunkel, -0.55, 3.45, 0);
        b.teil(quader(1.5, 0.13, 0.13), F.holzDunkel, 0.12, 4.6, 0);
        b.teil(quader(0.09, 0.85, 0.09), F.holzDunkel, -0.25, 4.3, 0, { rz: -0.8 });
        b.teil(quader(0.09, 0.7, 0.09), F.holzDunkel, -0.55, 2.6, 0.25, { rx: 0.5 });
        pendelnd(
          b,
          0.55,
          4.54,
          0,
          (s) => {
            s.teil(zylinder(0.016, 0.016, 0.7, 5), '#d8c8a0', 0, -0.35, 0, K);
            s.teil(torus(0.11, 0.02), '#d8c8a0', 0, -0.8, 0, K);
            s.teil(zylinder(0.03, 0.03, 0.12, 5), '#d8c8a0', 0, -0.66, 0, K);
          },
          { achse: 'z', winkel: 0.16, tempo: 1.1 },
        );
        // Raben: zwei sitzen, zwei kreisen
        vogelSitz(b, 0.0, 4.66, 0, '#1d1d24', 0.2, 1.3);
        vogelSitz(b, -0.55, 4.65, 0, '#1d1d24', 2.6, 1.3);
        vogelKreis(b, 0, 5.6, 0, 1.9, '#1d1d24', { tempo: 0.55, s: 1.5 });
        if (fein) vogelKreis(b, 0.4, 6.3, 0.3, 2.6, '#1d1d24', { tempo: -0.4, s: 1.5 });
        // Kreuze, Grabsteine, Schädel
        for (const [cx, cz, cy] of [[1.9, 0.9, 1.25], [2.3, -0.2, 1.05], [-1.9, 1.1, 1.3], [-2.5, 0.3, 0.95], [1.3, 1.9, 1.15]] as const) {
          b.teil(quader(0.07, 0.7, 0.07), F.holz, cx, cy + 0.3, cz, { rz: (cx % 0.3) - 0.1 });
          b.teil(quader(0.4, 0.07, 0.07), F.holz, cx, cy + 0.48, cz, { rz: (cx % 0.3) - 0.1 });
        }
        for (const [cx, cz, cy] of [[-1.2, 1.9, 1.3], [0.4, 2.3, 1.2]] as const) b.teil(kasten(0.36, 0.5, 0.1, 0.05), F.stein, cx, cy + 0.2, cz, { rx: -0.1 });
        b.teil(kugel(0.1, 7, 5), F.tuch, 0.9, 1.76, 0.6);
        b.teil(quader(0.1, 0.05, 0.08), F.tuch, 0.9, 1.68, 0.66);
        // toter Baum
        b.teil(zylinder(0.08, 0.16, 1.8, 6), '#4a3a30', -1.7, 2.3, -0.8, { rz: 0.12 });
        for (const [ax, ay, ar, al] of [[-2.1, 3.2, 0.9, 0.9], [-1.5, 3.35, -0.7, 0.8], [-1.95, 2.85, 1.3, 0.6], [-1.75, 3.6, 0.2, 0.6]] as const) b.teil(zylinder(0.025, 0.05, al, 5), '#4a3a30', ax, ay, -0.8, { rz: ar });
        // Laterne am Fuß
        b.teil(quader(0.05, 0.7, 0.05), F.holzDunkel, 1.5, 1.75, 1.3);
        b.teil(quader(0.12, 0.16, 0.12), '#ffd27a', 1.5, 2.15, 1.3, { leuchten: '#ffb347', ...K });
      });
      const [lx, lz] = welt(gx, gz, 0.45, 1.5, 1.3);
      licht(lx, gy + 1.8, lz);
    }

    // ---- Windmühle im Nordwesten mit drehenden Flügeln, davor Felder mit Garben, Vogelscheuche und Schafen ----
    {
      const [wx, wz] = frei(g.minX - 7.6, g.minZ + tief * 0.16, 5);
      const wy = boden(wx, wz);
      b.mit(wx, wy - 0.1, wz, Math.PI / 4, () => {
        b.teil(ikosaeder(2.3, 1), '#86a35a', 0, -0.35, 0, { sy: 0.3, flach: true });
        b.teil(zylinder(1.35, 1.5, 0.9, 10), F.stein, 0, 0.6, 0, { flach: true });
        if (fein) rundSteine(b, 0, 0, 1.44, 0.1, 1.0, 14, 5);
        b.teil(zylinder(0.9, 1.3, 3.0, 10), F.putz, 0, 2.5, 0, { flach: true });
        b.teil(zylinder(1.5, 1.5, 0.08, 10), F.holz, 0, 1.08, 0);
        for (let i = 0; i < 10; i++) {
          const a = (i * TAU) / 10;
          b.teil(quader(0.05, 0.4, 0.05), F.holzDunkel, Math.sin(a) * 1.45, 1.3, Math.cos(a) * 1.45);
          b.teil(quader(0.92, 0.04, 0.04), F.holzDunkel, Math.sin(a + 0.314) * 1.4, 1.5, Math.cos(a + 0.314) * 1.4, { ry: a + 0.314 });
        }
        b.teil(kegel(1.12, 1.2, 10), F.ziegelDunkel, 0, 4.6, 0, { flach: true });
        b.teil(zylinder(0.95, 0.95, 0.12, 10), F.holzDunkel, 0, 4.0, 0);
        b.teil(kasten(0.5, 0.95, 0.08, 0.02), F.holzDunkel, 0, 1.55, 1.21);
        b.teil(kasten(0.6, 1.05, 0.05, 0.02), F.holz, 0, 1.58, 1.19);
        for (const [fy, fa] of [[2.7, 0.9], [3.3, -0.8], [2.4, -2.2]] as const) {
          const rr = 1.3 - ((fy - 1) / 3) * 0.4;
          b.teil(quader(0.26, 0.36, 0.05), '#ffd27a', Math.sin(fa) * rr, fy, Math.cos(fa) * rr, { ry: fa, leuchten: '#c98a3a', ...K });
          b.teil(quader(0.34, 0.05, 0.08), F.holzDunkel, Math.sin(fa) * rr, fy - 0.2, Math.cos(fa) * rr, { ry: fa });
        }
        b.teil(zylinder(0.09, 0.09, 0.9, 8), F.holzDunkel, 0, 4.15, 0.85, { rx: Math.PI / 2 });
        drehend(
          b,
          0,
          4.15,
          1.25,
          (f) => {
            for (let i = 0; i < 4; i++) {
              const a = (i * Math.PI) / 2;
              f.teil(quader(0.08, 2.6, 0.06), F.holzDunkel, Math.sin(a) * 1.3, Math.cos(a) * 1.3, 0, { rz: -a, ...K });
              f.teil(kasten(0.55, 1.9, 0.02, 0.005), F.tuch, Math.sin(a) * 1.55 + Math.cos(a) * 0.3, Math.cos(a) * 1.55 - Math.sin(a) * 0.3, 0, { rz: -a, ...K });
              for (let q = 0; q < 4; q++) f.teil(quader(0.55, 0.03, 0.03), F.holzDunkel, Math.sin(a) * (0.85 + q * 0.5) + Math.cos(a) * 0.3, Math.cos(a) * (0.85 + q * 0.5) - Math.sin(a) * 0.3, 0.012, { rz: -a, ...K });
            }
            f.teil(kugel(0.16, 8, 6), F.holzDunkel, 0, 0, 0, K);
          },
          { tempo: 0.4 },
        );
        // Mehlsäcke, Karren, Müllerkatze
        sack(b, 0.75, 1.12, 1.0, 1.1);
        sack(b, 0.95, 1.12, 0.75, 1.0, F.putzWarm);
        karren(b, 1.4, -0.1, 2.0, 0.6, 'saecke');
      });
      const [lx, lz] = welt(wx, wz, Math.PI / 4, 0, 1.4);
      licht(lx, wy + 2.7, lz);

      // Felder zwischen Mühle und Mauer
      const fx = g.minX - 4.3;
      const fz = g.minZ + tief * 0.16;
      for (let f = 0; f < 3; f++) {
        const zz = fz - 3.2 + f * 3.3;
        const farbe = [F.stroh, '#7a5f3c', '#9db35a'][f]!;
        b.teil(kasten(2.3, 0.06, 2.9, 0.02), f === 1 ? '#6b5236' : dunkler(farbe, 0.08), fx, 0.03, zz);
        for (let i = 0; i < 7; i++) b.teil(kasten(0.18, 0.1 + (f === 0 ? 0.16 : 0), 2.7, 0.03), farbe, fx - 0.96 + i * 0.32, 0.08 + (f === 0 ? 0.06 : 0), zz, K);
        if (f === 0) {
          // Garben in Hocken
          for (let i = 0; i < 5; i++) {
            const px = fx - 0.7 + (i % 3) * 0.7;
            const pz = zz - 0.8 + Math.floor(i / 3) * 1.4 + (i % 2) * 0.3;
            for (let q = 0; q < 3; q++) b.teil(kegel(0.13, 0.55, 6), F.stroh, px + Math.sin(q * 2.1) * 0.1, 0.42, pz + Math.cos(q * 2.1) * 0.1, { flach: true, rz: Math.sin(q * 2.1) * 0.25, rx: -Math.cos(q * 2.1) * 0.25 });
            b.teil(torus(0.14, 0.02), F.holz, px, 0.48, pz, { rx: Math.PI / 2 });
          }
        }
        if (f === 2) for (let i = 0; i < 8; i++) b.teil(kugel(0.1, 6, 5), i % 3 ? '#d9702a' : F.efeuHell, fx - 0.9 + (i % 4) * 0.6, 0.2, zz - 0.6 + Math.floor(i / 4) * 1.2 + (i % 2) * 0.2, { sy: 0.8 });
      }
      // Vogelscheuche (wackelt im Wind) mit Rabe
      pendelnd(
        b,
        fx,
        0.1,
        fz + 0.1,
        (s) => {
          s.teil(quader(0.05, 1.3, 0.05), F.holzDunkel, 0, 0.65, 0, K);
          s.teil(quader(0.9, 0.05, 0.05), F.holzDunkel, 0, 0.98, 0, K);
          s.teil(kasten(0.36, 0.5, 0.16, 0.04), '#8a5a3a', 0, 0.85, 0, K);
          for (const q of [-1, 1]) s.teil(quader(0.3, 0.12, 0.1), '#8a5a3a', q * 0.3, 0.98, 0, K);
          s.teil(kugel(0.13, 7, 5), F.stroh, 0, 1.24, 0, K);
          s.teil(kegel(0.2, 0.2, 7), F.stroh, 0, 1.4, 0, K);
        },
        { achse: 'z', winkel: 0.05, tempo: 1.3 },
      );
      vogelSitz(b, fx + 0.4, 1.1, fz + 0.1, '#1d1d24', 1, 1.2);
      // Schafweide mit Flechtzaun
      const sx0 = g.minX - 4.4;
      const sz0 = g.minZ + tief * 0.16 + 7.4;
      b.teil(kasten(2.4, 0.04, 2.2, 0.02), '#8fb35c', sx0, 0.02, sz0);
      for (let i = 0; i < 8; i++) {
        const [px, pz] = i < 3 ? [sx0 - 1.2 + i * 1.2, sz0 - 1.1] : i < 6 ? [sx0 - 1.2 + (i - 3) * 1.2, sz0 + 1.1] : [sx0 - 1.2, sz0 - 1.1 + (i - 5) * 0.73];
        b.teil(quader(0.06, 0.5, 0.06), F.holzDunkel, px!, 0.25, pz!);
      }
      for (const s of [-1, 1]) for (const yy of [0.2, 0.4]) b.teil(quader(2.4, 0.04, 0.03), F.holz, sx0, yy, sz0 + s * 1.1);
      for (const yy of [0.2, 0.4]) b.teil(quader(0.03, 0.04, 2.2), F.holz, sx0 - 1.2, yy, sz0);
      const schafe: [number, number, number][] = fein ? [[-0.5, -0.4, 0.5], [0.4, 0.3, 2.4], [-0.2, 0.6, -1], [0.7, -0.5, 3.6]] : [[-0.3, 0, 0.5], [0.5, 0.4, 2.4]];
      for (const [px, pz, ry] of schafe) schaf(b, sx0 + px, 0.04, sz0 + pz, ry, 1.5);
    }

    // ---- Turnierplatz im Westen: Schranke, zwei Ritter reiten gegeneinander, Zelte, Tribüne, Lagerfeuer ----
    {
      const [tx, tz] = frei(g.minX - 8.2, g.maxZ - tief * 0.2, 6.5);
      const ty = boden(tx, tz) + 0.02;
      b.mit(tx, ty, tz, 0, () => {
        b.teil(kasten(2.6, 0.06, 6.4, 0.02), '#c9b78a', 0, 0.0, 0);
        // Schranke mit Wimpeln
        b.teil(quader(0.06, 0.06, 5.4), F.holz, 0, 0.62, 0);
        b.teil(quader(0.03, 0.3, 5.4), F.rot, 0, 0.44, 0);
        for (let i = 0; i < 6; i++) {
          b.teil(quader(0.08, 0.66, 0.08), F.holzDunkel, 0, 0.33, -2.7 + i * 1.08);
          b.teil(quader(0.032, 0.3, 0.5), i % 2 ? F.tuch : F.gold, 0, 0.44, -2.43 + i * 1.08 - (i === 5 ? 0.54 : 0));
        }
        // zwei Tjoster: reiten an der Schranke entlang aufeinander zu und wieder zurück
        if (fein) {
          pendler(b, 0.42, 0.03, 0, 4.6, (f) => tjoster(f, F.rot, '#4a3a30'), { tempo: 0.3, ry: Math.PI / 2, huepfen: 0.05 });
          pendler(b, -0.42, 0.03, 0, 4.6, (f) => tjoster(f, F.blau, '#e8e2d2'), { tempo: 0.3, ry: -Math.PI / 2, huepfen: 0.05 });
        } else {
          b.mit(0.42, 0.03, 1.8, Math.PI / 2, () => tjoster(b, F.rot, '#4a3a30'));
          b.mit(-0.42, 0.03, -1.8, -Math.PI / 2, () => tjoster(b, F.blau, '#e8e2d2'));
        }
        // Tribüne mit Baldachin und Zuschauern
        b.mit(-2.6, 0, 0, Math.PI / 2, () => {
          for (let i = 0; i < 3; i++) b.teil(kasten(3.2, 0.3 + i * 0.3, 0.5, 0.02), i % 2 ? F.holzHell : F.holz, 0, 0.15 + i * 0.15, -i * 0.5);
          for (const s of [-1, 1]) for (const zz of [0.2, -1.2]) b.teil(quader(0.08, 2.2, 0.08), F.holzDunkel, s * 1.6, 1.1, zz);
          b.teil(kasten(3.5, 0.08, 1.9, 0.02), F.rot, 0, 2.25, -0.5, { rx: 0.12 });
          for (let i = 0; i < 7; i++) b.teil(pyramide(0.25, 0.3), i % 2 ? F.gold : F.rot, -1.5 + i * 0.5, 1.95, 0.44, { rz: Math.PI, sz: 0.1 });
          const rd = zufall(77);
          for (let i = 0; i < 9; i++) {
            const reihe = i % 3;
            const px = -1.3 + Math.floor(i / 3) * 1.3 + (rd() - 0.5) * 0.5;
            const farbe = [F.blau, F.gruen, F.lila, F.rot, '#b0703a'][Math.floor(rd() * 5)]!;
            b.teil(kasten(0.2, 0.3, 0.18, 0.05), farbe, px, 0.46 + reihe * 0.3, -reihe * 0.5);
            b.teil(kugel(0.09, 7, 5), F.haut, px, 0.7 + reihe * 0.3, -reihe * 0.5);
          }
          banner(b, -1.6, 2.1, 0.26, 0, F.blau, 0.9, 0.3);
          banner(b, 1.6, 2.1, 0.26, 0, F.rot, 0.9, 0.3);
        });
        // Zelte und Lager
        zelt(b, 2.6, 0, -2.2, -0.9, F.rot);
        zelt(b, 2.9, 0, 0.6, -1.4, F.blau, 0.9);
        if (fein) zelt(b, 2.3, 0, 3.0, -2.0, F.gold, 0.8);
        // Waffenständer, Schilde, Strohpuppe, Lagerfeuer mit Kessel
        b.mit(1.5, 0, -3.4, 0.3, () => {
          for (const s of [-1, 1]) b.teil(quader(0.05, 0.9, 0.05), F.holzDunkel, s * 0.5, 0.45, 0);
          b.teil(quader(1.1, 0.05, 0.05), F.holzDunkel, 0, 0.8, 0);
          for (let i = 0; i < 4; i++) b.teil(zylinder(0.015, 0.015, 1.4, 5), i % 2 ? F.holzHell : F.stahl, -0.36 + i * 0.24, 0.7, 0.08, { rx: -0.15 });
          for (const [sx, f] of [[-0.3, F.rot], [0.3, F.blau]] as const) {
            b.teil(kasten(0.3, 0.36, 0.04, 0.04), f, sx, 0.25, 0.2, { rx: -0.3 });
            b.teil(quader(0.06, 0.36, 0.045), F.gold, sx, 0.25, 0.2, { rx: -0.3 });
          }
        });
        b.teil(quader(0.06, 1.1, 0.06), F.holzDunkel, 1.3, 0.55, 3.6);
        b.teil(kasten(0.3, 0.4, 0.2, 0.06), F.stroh, 1.3, 0.75, 3.6);
        b.teil(kugel(0.12, 6, 5), F.stroh, 1.3, 1.1, 3.6);
        b.teil(zylinder(0.14, 0.14, 0.03, 10), F.rot, 1.3, 0.78, 3.72, { rx: Math.PI / 2 });
        for (let i = 0; i < 7; i++) b.teil(ikosaeder(0.08, 0), F.steinDunkel, 1.6 + Math.sin(i * 0.9) * 0.3, 0.05, 1.9 + Math.cos(i * 0.9) * 0.3, { flach: true });
        for (let i = 0; i < 3; i++) b.teil(zylinder(0.035, 0.035, 0.4, 5), F.holzDunkel, 1.6, 0.1, 1.9, { rz: 1.2, ry: i * 2.1 });
        for (let i = 0; i < 3; i++) b.teil(quader(0.03, 0.85, 0.03), F.eisen, 1.6 + Math.sin(i * 2.1) * 0.2, 0.4, 1.9 + Math.cos(i * 2.1) * 0.2, { rz: -Math.sin(i * 2.1) * 0.45, rx: Math.cos(i * 2.1) * 0.45 });
        b.teil(halbkugel(0.13, 8), F.eisen, 1.6, 0.48, 1.9, { rx: Math.PI });
        flamme(b, 1.6, 0.1, 1.9, { s: 1.5, licht: false });
        for (const [bx, bz, br] of [[1.0, 1.7, 1.2], [1.9, 2.5, -0.5]] as const) b.teil(zylinder(0.1, 0.1, 0.7, 7), F.holz, bx, 0.1, bz, { rz: Math.PI / 2, ry: br });
      });
      licht(tx + 1.6, ty + 0.5, tz + 1.9);
      licht(tx + 2.6, ty + 0.4, tz - 1.4);
    }

    // ---- Burgruine auf dem Hügel im Nordosten ----
    {
      const [rx, rz] = frei(g.maxX + 7.5, g.minZ - 6.5, 5.5);
      const ry0 = boden(rx, rz);
      b.mit(rx, ry0 - 0.3, rz, -0.5, () => {
        b.teil(ikosaeder(3.6, 1), '#7c9a55', 0, 0, 0, { sy: 0.55, flach: true });
        b.teil(ikosaeder(2.2, 1), '#8a8f86', 1.6, 0.3, 1.2, { sy: 0.6, flach: true });
        const y = 1.85;
        // geborstener Bergfried
        b.teil(new THREE.CylinderGeometry(0.95, 1.05, 2.6, 10, 1, false).toNonIndexed(), F.stein, -0.9, y + 1.3, -0.5, { flach: true });
        b.teil(new THREE.CylinderGeometry(0.95, 0.95, 1.2, 10, 1, true, 0, 3.6).toNonIndexed(), F.steinHell, -0.9, y + 3.2, -0.5, { flach: true, doppelseitig: true });
        b.teil(new THREE.CylinderGeometry(0.95, 0.95, 0.7, 10, 1, true, 0.4, 1.9).toNonIndexed(), F.steinHell, -0.9, y + 4.1, -0.5, { flach: true, doppelseitig: true });
        b.teil(zylinder(0.86, 0.86, 2.5, 10), F.steinDunkel, -0.9, y + 1.25, -0.5);
        if (fein) rundSteine(b, -0.9, -0.5, 1.0, y, 2.6, 16, 9);
        for (const a of [0.5, 2.3]) scharte(b, -0.9 + Math.sin(a) * 0.98, y + 1.9, -0.5 + Math.cos(a) * 0.98, a);
        // Mauerreste mit Torbogen
        const stueck = (x: number, z: number, w: number, h: number, ry: number) => {
          b.mit(x, y - 0.3, z, ry, () => {
            b.teil(kasten(w, h, 0.4, 0.03), F.stein, 0, h / 2, 0);
            b.teil(kasten(w * 0.5, 0.4, 0.4, 0.03), F.steinHell, -w * 0.25, h + 0.2, 0);
            b.teil(kasten(w * 0.22, 0.3, 0.38, 0.03), F.stein, -w * 0.38, h + 0.55, 0);
            if (fein) steine(b, w - 0.1, h - 0.1, 0, 0.1, 0.2, 0, { n: 5, saat: x * 7 + z });
          });
        };
        stueck(0.9, -1.2, 2.2, 1.5, 0.1);
        stueck(1.9, 0.2, 1.8, 1.1, Math.PI / 2 + 0.1);
        stueck(-1.6, 1.0, 1.4, 0.8, 0.3);
        for (const s of [-1, 1]) b.teil(kasten(0.4, 1.9, 0.42, 0.03), F.steinHell, 0.5 + s * 0.6, y + 0.65, 1.3);
        b.teil(new THREE.TorusGeometry(0.6, 0.2, 5, 10, Math.PI).toNonIndexed(), F.stein, 0.5, y + 1.6, 1.3);
        // Trümmer, Efeu, zerfetzte Fahne, Dohlen
        const rd = zufall(31);
        for (let i = 0; i < 9; i++) b.teil(ikosaeder(0.14 + rd() * 0.16, 0), i % 2 ? F.stein : F.steinDunkel, (rd() - 0.5) * 4.5, y - 0.25 - rd() * 0.2, 0.6 + rd() * 2.0, { flach: true });
        efeu(b, -0.9 + Math.sin(1.3) * 0.99, y, -0.5 + Math.cos(1.3) * 0.99, 1.3, 1.0, 2.6, 3);
        efeu(b, 0.9, y - 0.3, -1.0, 0.1, 1.4, 1.6, 4);
        efeu(b, 1.1, y - 0.1, 1.52, 0, 0.4, 1.9, 6);
        b.teil(zylinder(0.02, 0.02, 1.0, 5), F.holzDunkel, -0.9 + 0.9, y + 4.9, -0.5 - 0.3);
        fahne(b, 0, y + 5.2, -0.8, '#8a3a3a', { w: 0.55, h: 0.3 });
        vogelKreis(b, -0.9, y + 5.2, -0.5, 1.7, '#2a2a30', { tempo: 0.6, s: 1.4 });
        if (fein) vogelKreis(b, -0.4, y + 4.4, 0, 2.4, '#2a2a30', { tempo: -0.45, s: 1.4 });
        vogelSitz(b, 0.5, y + 2.36, 1.3, '#2a2a30', 0.5, 1.3);
        // Lagerfeuer eines Wanderers im Burghof
        for (let i = 0; i < 3; i++) b.teil(zylinder(0.03, 0.03, 0.34, 5), F.holzDunkel, 0.3, y - 0.2, 0.2, { rz: 1.2, ry: i * 2.1 });
        b.teil(kegel(0.1, 0.3, 5), '#ffb347', 0.3, y - 0.05, 0.2, { leuchten: '#ff8a2a', ...K });
      });
      const [lx, lz] = welt(rx, rz, -0.5, 0.3, 0.2);
      licht(lx, ry0 + 1.6, lz);
    }

    // ---- Fischerkahn auf dem ersten See ----
    const see = k.seen[0];
    if (see) {
      wippend(
        b,
        see.x + see.r * 0.25,
        Math.max(0, k.hoehe(see.x, see.z)) + 0.02,
        see.z - see.r * 0.2,
        (f) => {
          f.teil(kasten(1.3, 0.22, 0.5, 0.08), F.holz, 0, 0.1, 0, K);
          f.teil(kasten(1.1, 0.06, 0.36, 0.02), F.holzDunkel, 0, 0.2, 0, K);
          f.teil(quader(0.04, 1.3, 0.04), F.holzDunkel, 0.1, 0.8, 0, K);
          f.teil(kasten(0.02, 0.9, 0.7, 0.01), F.tuch, 0.13, 0.95, 0, K);
        },
        { hub: 0.03, schaukel: 0.05, tempo: 1.1, ry: 0.7 },
      );
    }
  });

  // Lichter: ein Punktmesh, nachts sichtbar, flackert leicht
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(lichter, 3));
  const tex = canvasTextur(64, 64, (c) => {
    const gr = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,220,150,1)');
    gr.addColorStop(0.35, 'rgba(255,170,70,0.55)');
    gr.addColorStop(1, 'rgba(255,140,40,0)');
    c.fillStyle = gr;
    c.fillRect(0, 0, 64, 64);
  });
  const mat = new THREE.PointsMaterial({ map: tex, size: 1.5, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false });
  const punkte = new THREE.Points(geo, mat);
  punkte.frustumCulled = false;
  punkte.visible = false;
  u.gruppe.add(punkte);
  let dunkelheit = 0;
  const alt = u.entsorgen;
  return {
    ...u,
    tick: (t: number) => {
      if (dunkelheit > 0.05) mat.size = 1.5 + Math.sin(t * 7.3) * 0.12 + Math.sin(t * 13.1) * 0.07;
    },
    nacht: (dunkel: number) => {
      dunkelheit = dunkel;
      mat.opacity = Math.min(1, dunkel * 1.2);
      punkte.visible = dunkel > 0.05;
    },
    entsorgen: () => {
      punkte.removeFromParent();
      geo.dispose();
      mat.dispose();
      tex.dispose();
      alt?.();
    },
  };
}

// ---- Stil -----------------------------------------------------------------------------------------------

const mittelalter: DorfStil = {
  id: 'mittelalter',
  gebaeude,
  deko,
  figur: { agent: ritter, buergermeister: koenig, bewohner },
  fahrzeug,
  fahrzeugFarben: [F.rot, F.blau, F.gruen, '#c98a2a', F.lila, '#8a5a32', '#3a4a5a', '#a8443a'],
  gelaende: {
    boden: (h, jz) => bodenFarbe(jz, h),
    ufer: '#c9b78a',
    see: '#3d8fc4',
    wasserFeld: { oben: '#4a9fd0', grund: '#2f6f96', steine: [F.stein, F.steinDunkel], schilf: '#5c8f3a', seerosen: true },
    get wald() {
      const nf = nadelFarben();
      const laub = laubFarben();
      return [
        // Tanne in drei Stufen
        {
          anteil: 0.34,
          teile: [
            { geo: () => new THREE.CylinderGeometry(0.08, 0.11, 0.5, 6), farben: ['#5a4030'], y: 0.25, flach: false },
            { geo: () => new THREE.ConeGeometry(0.5, 1.0, 7), farben: nf.unten, y: 0.85 },
            { geo: () => new THREE.ConeGeometry(0.38, 0.9, 7), farben: nf.unten, y: 1.35 },
            { geo: () => new THREE.ConeGeometry(0.25, 0.8, 7), farben: nf.oben, y: 1.85 },
          ],
        },
        // Eiche: dicker Stamm, breite Krone aus zwei Ballen
        {
          anteil: 0.3,
          teile: [
            { geo: () => new THREE.CylinderGeometry(0.11, 0.17, 0.7, 6), farben: ['#6b4a2c'], y: 0.35, flach: false },
            { geo: () => new THREE.IcosahedronGeometry(0.6, 1), farben: laub, y: 1.05 },
            { geo: () => new THREE.IcosahedronGeometry(0.4, 1).translate(0.3, 0, 0.15), farben: laub, y: 1.5 },
          ],
          groesse: [0.6, 1.1] as [number, number],
        },
        // Birke: weißer Stamm, schmale helle Krone
        {
          anteil: 0.2,
          teile: [
            { geo: () => new THREE.CylinderGeometry(0.05, 0.07, 1.1, 6), farben: ['#e8e2d2'], y: 0.55, flach: false },
            { geo: () => new THREE.IcosahedronGeometry(0.36, 1).scale(1, 1.5, 1), farben: laub, y: 1.35 },
          ],
        },
        // Buschwerk am Waldrand
        {
          anteil: 0.12,
          teile: [
            { geo: () => new THREE.IcosahedronGeometry(0.42, 1).scale(1.2, 0.75, 1), farben: laub, y: 0.28 },
            { geo: () => new THREE.IcosahedronGeometry(0.26, 0).translate(0.3, 0, -0.1), farben: laub, y: 0.5 },
          ],
          groesse: [0.6, 1] as [number, number],
        },
        // toter Baum
        {
          anteil: 0.04,
          teile: [
            { geo: () => new THREE.CylinderGeometry(0.04, 0.12, 1.5, 5), farben: ['#4a3a30'], y: 0.75, flach: false },
            { geo: () => new THREE.CylinderGeometry(0.02, 0.04, 0.7, 4).rotateZ(0.9).translate(-0.25, 0, 0), farben: ['#4a3a30'], y: 1.2, flach: false },
            { geo: () => new THREE.CylinderGeometry(0.02, 0.04, 0.6, 4).rotateZ(-0.8).translate(0.2, 0, 0.05), farben: ['#4a3a30'], y: 1.0, flach: false },
          ],
        },
      ];
    },
    strasse: {
      belag: '#8f8778',
      markierung: null,
      zebra: null,
      bordstein: '#77705f',
      // Kopfsteinpflaster: Steine in drei Tönen, zwei Fahrrinnen, ab und zu Stroh oder eine Pfütze
      extra: (b, f) => {
        const farben = ['#a29a8a', '#7d7667', '#989080'];
        for (let i = 0; i < 12; i++) b.teil(kasten(0.15 + f.rnd() * 0.09, 0.012, 0.12 + f.rnd() * 0.07, 0.004), farben[i % 3]!, (f.rnd() - 0.5) * 1.05, 0.052, (f.rnd() - 0.5) * 1.05, { ry: f.rnd() * 0.5, keinSchatten: true });
        if (f.grad <= 2) for (const s of [-1, 1]) b.teil(quader(f.ow ? FELD : 0.06, 0.004, f.ow ? 0.06 : FELD), '#7b7364', f.ow ? 0 : s * 0.22, 0.0535, f.ow ? s * 0.22 : 0, { keinSchatten: true });
        const w = f.rnd();
        if (w < 0.12) for (let i = 0; i < 4; i++) b.teil(quader(0.22, 0.008, 0.02), F.stroh, (f.rnd() - 0.5) * 0.7, 0.06, (f.rnd() - 0.5) * 0.7, { ry: f.rnd() * 3, keinSchatten: true });
        else if (w < 0.18) b.teil(scheibe(0.16 + f.rnd() * 0.08, 8), '#6f8fa8', (f.rnd() - 0.5) * 0.6, 0.06, (f.rnd() - 0.5) * 0.6, { keinSchatten: true, glanz: true });
      },
    },
    blumen: ['#d8413c', '#f0c040', '#f4efe2', '#7a5ac8', '#e88aa8'],
  },
  himmel: {
    tag: '#c3e0ee',
    abend: '#f0a070',
    nacht: '#0c1428',
    licht: { obenTag: '#dcefff', obenNacht: '#4a5c94', bodenTag: '#6a8a45', bodenNacht: '#1c2618', sonne: '#fff0d0', mond: '#a9b8ff' },
    sterne: 'nachts',
    wolken: '#ffffff',
    voegel: '#2a2a30',
    fensterLicht: '#ffb347',
    glas: '#a9c2b0',
    rauch: '#e2ddd4',
  },
  umland,
  wetter: 'normal',
  jahreszeiten: true,
};
export default mittelalter;
