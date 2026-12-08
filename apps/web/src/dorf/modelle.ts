import * as THREE from 'three';
import { GRUNDSTUECK, type DekoArt, type Gebaeude } from '@dorf/shared';
import {
  Bausatz,
  canvasTextur,
  giebel,
  halbkugel,
  ikosaeder,
  kasten as kastenRund,
  kegel,
  kugel,
  material,
  pyramide,
  quader,
  scheibe,
  torus,
  zufallAus,
  zylinder,
} from './bausatz';
import { jahreszeit, laubFarben, nadelFarben } from './jahreszeit';

// Laub und Nadeln je Jahreszeit (beim Laden der Seite bestimmt)
const LAUB = laubFarben();
const NADEL = nadelFarben();

/** Kantenlänge eines Feldes in Welt-Einheiten */
export const FELD = 1.25;
export const PLATZ = GRUNDSTUECK * FELD;
/** Oberkante Rasen/Pflaster auf einem Grundstück */
export const BODEN = 0.18;

const F = {
  rahmen: '#fdf8ec',
  stein: '#c9c2b4',
  steinDunkel: '#a39b8c',
  glas: '#6e9fd1',
  dunkel: '#2b3a55',
  holz: '#8a5a32',
  holzDunkel: '#5a3a24',
  gold: '#f2c14e',
  // im Winter liegt auch auf den Rasenflächen Schnee
  rasen: jahreszeit() === 'winter' ? '#e4ece6' : '#7cc84a',
  rasenDunkel: jahreszeit() === 'winter' ? '#d6e2da' : '#6bb83e',
  gehweg: '#dcd8cf',
  bordstein: '#b9b3a8',
  erde: '#8b6340',
  blumen: ['#ff6b8a', '#ffd23d', '#ffffff', '#b07cff', '#ff8c42'],
  // E270: Töne für die vielen Kleinteile – immer dieselben nehmen (jede neue Farbe ist ein weiterer Zeichenaufruf je Gebäude)
  // metall = Bordstein-Grau, schwarz = Dunkelblau, hell = Fensterrahmen: diese drei gibt es auf (fast) jedem Grundstück schon
  metall: '#b9b3a8',
  schwarz: '#2b3a55',
  hell: '#fdf8ec',
  rot: '#e8413c',
  gelb: '#ffc23d',
  gruen: '#5dbb4a',
  gruenHell: '#5dbb4a',
  weiss: '#ffffff',
  ton: '#c4683f',
  wasser: '#59c3ef',
  lampe: '#ffe39a',
};

/** Rasenfarben der Grundstücke (szene.ts tönt sie nach der Blüte des Dorfs, E112) */
export const RASEN_FARBEN = [F.rasen, F.rasenDunkel];
export const GLAS_FARBE = F.glas;

export interface Modell {
  gruppe: THREE.Group;
  /** Lampen (lokal) für den nächtlichen Lichtschein */
  lichter: { pos: THREE.Vector3; groesse: number }[];
  /** Austrittspunkte für Rauch (lokal) */
  rauch: THREE.Vector3[];
  /** Höhe für Statusblasen */
  hoehe: number;
  /** Turmuhr: Zeiger als eigene Objekte (Drehung um die lokale z-Achse, 0 = zwölf Uhr), szene.ts stellt sie */
  zeiger?: Zeiger;
}
export interface Zeiger {
  stunde: THREE.Object3D[];
  minute: THREE.Object3D[];
  /** Halter, die nach dem Zusammenfassen der übrigen Teile in die Modellgruppe kommen */
  objekte: THREE.Object3D[];
}

// ---- Bauteile -------------------------------------------------------------------------------------

/**
 * E270: Abgerundete Kästen kosten ~300 Dreiecke, glatte 12. Bei kleinen Teilen und winzigem Radius sieht man die Rundung
 * nicht – die gesparten Dreiecke stecken in den vielen neuen Einzelheiten.
 */
const kasten = (w: number, h: number, d: number, r = 0.04) => (r < 0.025 || Math.min(w, h, d) < 0.09 ? quader(w, h, d) : kastenRund(w, h, d, r));

function grundstueck(b: Bausatz, belag: 'rasen' | 'pflaster' | 'erde' = 'rasen') {
  b.teil(kasten(PLATZ, 0.14, PLATZ, 0.05), F.bordstein, 0, 0.07, 0);
  b.teil(kasten(PLATZ - 0.1, 0.16, PLATZ - 0.1, 0.04), F.gehweg, 0, 0.08, 0);
  // Fugen im Gehweg
  for (let i = -3; i <= 3; i++) {
    const t = i * 0.68;
    b.teil(quader(0.02, 0.005, 0.28), '#c8c3b8', t, 0.162, PLATZ / 2 - 0.19, { keinSchatten: true });
    b.teil(quader(0.02, 0.005, 0.28), '#c8c3b8', t, 0.162, -PLATZ / 2 + 0.19, { keinSchatten: true });
    b.teil(quader(0.28, 0.005, 0.02), '#c8c3b8', PLATZ / 2 - 0.19, 0.162, t, { keinSchatten: true });
    b.teil(quader(0.28, 0.005, 0.02), '#c8c3b8', -PLATZ / 2 + 0.19, 0.162, t, { keinSchatten: true });
  }
  const innen = PLATZ - 0.7;
  if (belag === 'rasen') {
    b.teil(kasten(innen + 0.08, 0.17, innen + 0.08, 0.03), F.bordstein, 0, 0.085, 0);
    b.teil(kasten(innen, 0.19, innen, 0.05), F.rasen, 0, 0.09, 0);
  } else if (belag === 'erde') {
    b.teil(kasten(innen, 0.17, innen, 0.03), '#b88a5a', 0, 0.085, 0);
  } else {
    // Kopfsteinpflaster aus einzelnen Platten
    b.teil(kasten(innen, 0.16, innen, 0.03), '#cdbf9c', 0, 0.08, 0);
    const n = 9;
    const s = innen / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++)
        b.teil(quader(s - 0.04, 0.03, s - 0.04), (i + j) % 3 === 0 ? '#e3d3a8' : (i * 7 + j) % 4 === 0 ? '#d6c49a' : '#ebdcb4', -innen / 2 + s * (i + 0.5), 0.17, -innen / 2 + s * (j + 0.5), { keinSchatten: true });
  }
}

interface FensterOpt {
  w?: number;
  h?: number;
  laden?: string;
  kasten?: boolean;
  licht?: boolean;
  gitter?: boolean;
  sprossen?: boolean;
  rahmen?: string;
  /** Gardinen hinter dem Glas */
  vorhang?: string;
}
/** Fenster auf einer Wand, Blick nach +z (lokal) */
function fenster(b: Bausatz, x: number, y: number, z: number, ry: number, o: FensterOpt = {}) {
  const w = o.w ?? 0.4;
  const h = o.h ?? 0.55;
  const r = o.rahmen ?? F.rahmen;
  b.mit(x, y, z, ry, () => {
    b.teil(quader(w + 0.09, h + 0.09, 0.06), r, 0, 0, 0.01);
    b.teil(quader(w - 0.02, h - 0.02, 0.02), o.licht ? '#ffd86b' : F.glas, 0, 0, 0.035, o.licht ? { leuchten: '#ffb627' } : { glanz: true });
    if (o.vorhang) for (const s of [-1, 1]) b.teil(quader(w * 0.24, h - 0.03, 0.008), o.vorhang, s * (w / 2 - w * 0.12 - 0.01), 0, 0.048);
    if (o.sprossen !== false) {
      b.teil(quader(0.03, h - 0.02, 0.03), r, 0, 0, 0.045);
      b.teil(quader(w - 0.02, 0.03, 0.03), r, 0, h * 0.12, 0.045);
    }
    if (o.gitter) for (let i = -2; i <= 2; i++) b.teil(quader(0.018, h, 0.02), F.dunkel, (i * w) / 6, 0, 0.06);
    b.teil(quader(w + 0.18, 0.05, 0.13), r, 0, -h / 2 - 0.06, 0.06); // Fensterbank
    b.teil(quader(w + 0.14, 0.06, 0.07), F.stein, 0, h / 2 + 0.07, 0.03); // Sturz
    if (o.laden) {
      for (const s of [-1, 1]) {
        b.teil(quader(w / 2 + 0.02, h + 0.04, 0.035), o.laden, s * (w / 2 + w / 4 + 0.07), 0, 0.03);
        for (let k = -2; k <= 2; k++) b.teil(quader(w / 2 - 0.04, 0.012, 0.01), dunkler(o.laden, 0.08), s * (w / 2 + w / 4 + 0.07), (k * h) / 6, 0.05, { sy: 1 });
      }
    }
    if (o.kasten) {
      b.teil(quader(w + 0.08, 0.1, 0.13), F.holz, 0, -h / 2 - 0.15, 0.1);
      for (let k = 0; k < 5; k++) b.teil(kugel(0.045, 6, 4), F.blumen[k % F.blumen.length]!, -w / 2 + 0.06 + (k * (w - 0.08)) / 4, -h / 2 - 0.07 + (k % 2) * 0.02, 0.1);
      b.teil(ikosaeder(0.07, 0), F.rasenDunkel, 0, -h / 2 - 0.09, 0.12, { flach: true, sx: w * 5, sy: 0.6 });
    }
  });
}

interface TuerOpt {
  w?: number;
  h?: number;
  vordach?: string;
  lampen?: boolean;
  glas?: boolean;
  stufen?: number;
}
/** Tür am Boden, Blick nach +z */
function tuer(b: Bausatz, x: number, z: number, ry: number, farbe: string, o: TuerOpt = {}) {
  const w = o.w ?? 0.52;
  const h = o.h ?? 0.88;
  b.mit(x, BODEN, z, ry, () => {
    b.teil(kasten(w + 0.16, h + 0.1, 0.07, 0.02), F.rahmen, 0, (h + 0.1) / 2, 0.01);
    if (o.glas) {
      b.teil(quader(w, h, 0.03), F.glas, 0, h / 2, 0.04, { glanz: true });
      b.teil(quader(0.03, h, 0.04), F.dunkel, 0, h / 2, 0.05);
    } else {
      b.teil(kasten(w, h, 0.06, 0.015), farbe, 0, h / 2, 0.04);
      for (const [px, py] of [[-1, 0.27], [1, 0.27], [-1, 0.68], [1, 0.68]] as const)
        b.teil(quader(w * 0.34, h * 0.3, 0.02), farbe, (px * w) / 4.4, h * py, 0.075);
      b.teil(quader(w * 0.7, 0.12, 0.02), F.glas, 0, h - 0.1, 0.075, { glanz: true });
      b.teil(kugel(0.03, 8, 6), F.gold, w / 2 - 0.08, h * 0.48, 0.09, { metall: true });
    }
    const stufen = o.stufen ?? 1;
    for (let i = 0; i < stufen; i++) b.teil(kasten(w + 0.42 + i * 0.14, 0.07, 0.24 + i * 0.12, 0.02), F.stein, 0, 0.035 - i * 0.07 + (stufen - 1) * 0.07, 0.14 + i * 0.07);
    if (o.vordach) {
      b.teil(kasten(w + 0.5, 0.05, 0.45, 0.02), o.vordach, 0, h + 0.2, 0.22, { rx: 0.18 });
      for (const s of [-1, 1]) b.teil(quader(0.03, 0.18, 0.03), F.dunkel, s * (w / 2 + 0.2), h + 0.1, 0.4);
    }
    if (o.lampen)
      for (const s of [-1, 1]) {
        b.teil(quader(0.04, 0.04, 0.12), F.dunkel, s * (w / 2 + 0.2), h * 0.78, 0.06);
        b.teil(kasten(0.1, 0.14, 0.1, 0.02), '#ffe39a', s * (w / 2 + 0.2), h * 0.78, 0.13, { leuchten: '#ffcc55' });
        b.licht(s * (w / 2 + 0.2), h * 0.78, 0.2, 1.2);
        b.teil(pyramide(0.14, 0.06), F.dunkel, s * (w / 2 + 0.2), h * 0.78 + 0.1, 0.13);
      }
  });
}

/** Wand mit Sockel und Gesims; Unterkante auf BODEN */
function wand(b: Bausatz, w: number, h: number, d: number, farbe: string, o: { sockel?: string; gesims?: string } = {}) {
  b.teil(kasten(w, h, d, 0.05), farbe, 0, BODEN + h / 2, 0);
  b.teil(kasten(w + 0.08, 0.22, d + 0.08, 0.03), o.sockel ?? F.steinDunkel, 0, BODEN + 0.11, 0);
  b.teil(kasten(w + 0.12, 0.08, d + 0.12, 0.02), o.gesims ?? F.rahmen, 0, BODEN + h - 0.02, 0);
}

function eckquader(b: Bausatz, w: number, d: number, h: number, farbe = F.rahmen) {
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      for (let y = 0.3, i = 0; y < h - 0.15; y += 0.27, i++) {
        const lang = i % 2 === 0;
        b.teil(quader(lang ? 0.2 : 0.12, 0.13, lang ? 0.12 : 0.2), farbe, sx * (w / 2 - (lang ? 0.08 : 0.04)) + sx * 0.012, BODEN + y, sz * (d / 2 - (lang ? 0.04 : 0.08)) + sz * 0.012);
      }
}

export function dunkler(farbe: string, l = 0.06) {
  return '#' + new THREE.Color(farbe).offsetHSL(0, 0, -l).getHexString();
}

// ---- Leben (E270): bewegliche Teile ---------------------------------------------------------------
// Lokal nachgebaut, weil stil/teile.ts diese Datei lädt (kein Kreis-Import). In der Ruhelage sieht alles wie gebaut aus;
// bewegliche Teile haben wenige Farben und werfen keinen Schatten (jede Farbe = ein Zeichenaufruf).

type Achse = 'x' | 'y' | 'z';
type Bau = (b: Bausatz) => void;
const OS = { keinSchatten: true } as const;

/** hängt an seinem Drehpunkt und weht (Fahne, Wäsche, Banner) */
function wehend(b: Bausatz, x: number, y: number, z: number, fn: Bau, o: { staerke?: number; tempo?: number; achse?: Achse; ry?: number } = {}) {
  const st = o.staerke ?? 0.14;
  const tp = o.tempo ?? 1.7;
  const achse = o.achse ?? 'x';
  b.lebendig(x, y, z, fn, (obj, t) => void (obj.rotation[achse] = Math.sin(t * tp) * st + Math.sin(t * tp * 2.3 + 1) * st * 0.35), o.ry ?? 0);
}
/** dreht sich dauernd (Lüfter, Windrad, Töpferscheibe, Münze) */
function drehend(b: Bausatz, x: number, y: number, z: number, fn: Bau, o: { achse?: Achse; tempo?: number; ry?: number } = {}) {
  const achse = o.achse ?? 'z';
  const tp = o.tempo ?? 0.8;
  b.lebendig(x, y, z, fn, (obj, t) => void (obj.rotation[achse] = t * tp), o.ry ?? 0);
}
/** pendelt um eine Achse (Schild an der Kette, Glocke, Schaukel, Kamera) */
function pendelnd(b: Bausatz, x: number, y: number, z: number, fn: Bau, o: { achse?: Achse; winkel?: number; tempo?: number; ry?: number } = {}) {
  const achse = o.achse ?? 'z';
  b.lebendig(x, y, z, fn, (obj, t) => void (obj.rotation[achse] = Math.sin(t * (o.tempo ?? 1.4)) * (o.winkel ?? 0.12)), o.ry ?? 0);
}
/** wippt auf und ab (Boot, Boje, Ballon, Drohne), optional mit Schaukeln/Drehen */
function wippend(b: Bausatz, x: number, y: number, z: number, fn: Bau, o: { hub?: number; tempo?: number; schaukel?: number; dreh?: number; ry?: number } = {}) {
  b.lebendig(x, y, z, fn, (obj, t) => {
    obj.position.y = Math.sin(t * (o.tempo ?? 1.2)) * (o.hub ?? 0.05);
    if (o.schaukel) obj.rotation.z = Math.sin(t * (o.tempo ?? 1.2) * 0.7 + 1) * o.schaukel;
    if (o.dreh) obj.rotation.y = t * o.dreh;
  }, o.ry ?? 0);
}
/** pulsiert in der Größe (Blinklicht, Wasserstrahl mit nurY) */
function pulsierend(b: Bausatz, x: number, y: number, z: number, fn: Bau, o: { von?: number; bis?: number; tempo?: number; nurY?: boolean } = {}) {
  const von = o.von ?? 0.9;
  const bis = o.bis ?? 1.1;
  b.lebendig(x, y, z, fn, (obj, t) => {
    const k = von + (bis - von) * (0.5 + 0.5 * Math.sin(t * (o.tempo ?? 2)));
    if (o.nurY) obj.scale.y = k;
    else obj.scale.setScalar(k);
  });
}
/** kreist um (x, y, z) im Abstand r, Nase in Flugrichtung (fn baut mit Nase nach +x) */
function kreisend(b: Bausatz, x: number, y: number, z: number, r: number, fn: Bau, o: { tempo?: number; hub?: number } = {}) {
  const tp = o.tempo ?? 0.6;
  b.lebendig(x, y, z, (u) => u.mit(r, 0, 0, tp >= 0 ? -Math.PI / 2 : Math.PI / 2, () => fn(u)), (obj, t) => {
    obj.rotation.y = -t * tp;
    obj.position.y = Math.sin(t * 1.3) * (o.hub ?? 0.08);
  });
}
/** fährt/läuft auf einer Strecke entlang x hin und her und wendet (Ente, Mähroboter) */
function pendler(b: Bausatz, x: number, y: number, z: number, laenge: number, fn: Bau, o: { tempo?: number; ry?: number } = {}) {
  const tp = o.tempo ?? 0.3;
  b.lebendig(x, y, z, fn, (obj, t) => {
    const ph = (t * tp) % 2;
    const hin = ph < 1;
    const k = hin ? ph : 2 - ph;
    obj.position.x = (k * k * (3 - 2 * k) - 0.5) * laenge;
    obj.rotation.y = hin ? 0 : Math.PI;
  }, o.ry ?? 0);
}

/** Fahnentuch am Mast: Streifen von oben nach unten, weht um den Mast; (x, y, z) = Oberkante am Mast */
function fahne(b: Bausatz, x: number, y: number, z: number, w: number, h: number, farben: string[], ry = 0) {
  wehend(b, x, y, z, (f) => farben.forEach((c, i) => f.teil(quader(w, h / farben.length, 0.02), c, w / 2 + 0.02, -(i + 0.5) * (h / farben.length), 0, OS)), { achse: 'y', staerke: 0.4, tempo: 1.3, ry });
}
function fahnenmast(b: Bausatz, x: number, z: number, hoehe: number, farben: string[], ry = 0, y0 = BODEN) {
  b.teil(zylinder(0.07, 0.09, 0.1, 8), F.metall, x, y0 + 0.05, z);
  b.teil(zylinder(0.022, 0.03, hoehe, 6), F.metall, x, y0 + hoehe / 2, z);
  b.teil(kugel(0.05, 8, 6), F.gold, x, y0 + hoehe + 0.03, z, { metall: true });
  fahne(b, x, y0 + hoehe - 0.04, z, 0.62, 0.38, farben, ry);
}
/** Wetterhahn: dreht sich träge im Wind */
function wetterhahn(b: Bausatz, x: number, y: number, z: number) {
  b.teil(zylinder(0.012, 0.012, 0.32, 5), F.gold, x, y + 0.16, z, { metall: true });
  b.lebendig(x, y + 0.3, z, (u) => {
    u.teil(quader(0.34, 0.016, 0.016), F.gold, 0, 0, 0, { metall: true, ...OS });
    u.teil(kegel(0.035, 0.09, 4), F.gold, 0.2, 0, 0, { rz: -Math.PI / 2, metall: true, ...OS });
    u.teil(quader(0.15, 0.1, 0.014), F.gold, -0.03, 0.09, 0, { metall: true, ...OS });
    u.teil(quader(0.05, 0.08, 0.014), F.gold, 0.05, 0.17, 0, { metall: true, ...OS });
    u.teil(quader(0.09, 0.12, 0.014), F.gold, -0.13, 0.13, 0, { metall: true, rz: 0.6, ...OS });
  }, (obj, t) => void (obj.rotation.y = Math.sin(t * 0.35) * 1.2 + Math.sin(t * 1.1) * 0.25));
}
/** sitzender Vogel (Taube, Spatz, Möwe, Eule): ruckt mit dem Kopf, pickt ab und zu; Nase nach +x */
function vogel(b: Bausatz, x: number, y: number, z: number, ry = 0, farbe = '#9aa4b1', s = 1) {
  b.mit(x, y, z, ry, () => {
    b.lebendig(0, 0.075, 0, (u) => {
      u.teil(kugel(0.06, 7, 5), farbe, 0, 0, 0, { sx: 1.3, ...OS });
      u.teil(kegel(0.035, 0.1, 4), farbe, -0.1, 0.015, 0, { rz: 1.2, ...OS });
      u.teil(kugel(0.036, 6, 5), farbe, 0.065, 0.06, 0, OS);
      u.teil(kegel(0.013, 0.045, 4), farbe, 0.11, 0.05, 0, { rz: -Math.PI / 2, ...OS });
    }, (obj, t) => {
      const takt = t % 5;
      obj.rotation.z = takt < 1 ? -Math.abs(Math.sin(takt * 9)) * 0.6 : Math.sin(t * 3) * 0.04;
      obj.rotation.y = Math.sin(t * 0.5) * 0.6;
    });
  }, s);
}
/** Vogel, der um einen Punkt kreist (Möwe, Schwalbe, Taube) */
function flieger(b: Bausatz, x: number, y: number, z: number, r: number, farbe = F.weiss, tempo = 0.7) {
  kreisend(b, x, y, z, r, (u) => {
    u.teil(kugel(0.05, 6, 4), farbe, 0, 0, 0, { sx: 1.9, ...OS });
    for (const s of [-1, 1]) u.teil(quader(0.08, 0.012, 0.22), farbe, 0, 0.025, s * 0.12, { rx: s * -0.35, ry: s * 0.25, ...OS });
  }, { tempo, hub: 0.15 });
}
/** Mehrere Vögel, die gemeinsam um einen Punkt kreisen – EIN bewegliches Teil; je Vogel [Abstand, Winkel, Höhe] */
function schwarm(b: Bausatz, x: number, y: number, z: number, voegel: [number, number, number][], farbe: string = F.weiss, tempo = 0.6) {
  b.lebendig(x, y, z, (u) => {
    for (const [r, a, dy] of voegel)
      u.mit(Math.cos(a) * r, dy, -Math.sin(a) * r, a + (tempo >= 0 ? -Math.PI / 2 : Math.PI / 2), () => {
        u.teil(kugel(0.05, 6, 4), farbe, 0, 0, 0, { sx: 1.9, ...OS });
        for (const s of [-1, 1]) u.teil(quader(0.08, 0.012, 0.22), farbe, 0, 0.025, s * 0.12, { rx: s * -0.35, ...OS });
      });
  }, (obj, t) => {
    obj.rotation.y = -t * tempo;
    obj.position.y = Math.sin(t * 1.1) * 0.15;
  });
}
/** Katze: liegt da, der Schwanz schlägt; Nase nach +x */
function katze(b: Bausatz, x: number, y: number, z: number, ry: number, farbe = '#e8943a') {
  b.mit(x, y, z, ry, () => {
    b.teil(kugel(0.07, 7, 5), farbe, 0, 0.065, 0, { sx: 1.6 });
    b.teil(kugel(0.055, 7, 5), farbe, 0.12, 0.12, 0);
    for (const q of [-1, 1]) {
      b.teil(kegel(0.02, 0.045, 4), farbe, 0.12, 0.18, q * 0.03);
      b.teil(quader(0.07, 0.03, 0.03), farbe, 0.12, 0.02, q * 0.035);
    }
    b.lebendig(-0.1, 0.06, 0, (u) => u.teil(zylinder(0.012, 0.018, 0.2, 5), farbe, -0.05, 0.08, 0, { rz: 0.5, ...OS }), (obj, t) => void (obj.rotation.x = Math.sin(t * 1.6) * 0.5 + Math.sin(t * 3.7) * 0.15));
  });
}
/** Hund: steht da und wedelt; Nase nach +x */
function hund(b: Bausatz, x: number, y: number, z: number, ry: number, farbe = '#b07a45') {
  b.mit(x, y, z, ry, () => {
    for (const [bx, bz] of [[-0.09, -0.04], [-0.09, 0.04], [0.09, -0.04], [0.09, 0.04]] as const) b.teil(quader(0.035, 0.12, 0.035), farbe, bx, 0.06, bz);
    b.teil(kugel(0.07, 7, 5), farbe, 0, 0.17, 0, { sx: 2.0 });
    b.teil(kugel(0.06, 7, 5), farbe, 0.17, 0.25, 0, { sx: 1.25 });
    b.teil(quader(0.06, 0.04, 0.05), farbe, 0.24, 0.23, 0);
    for (const q of [-1, 1]) b.teil(quader(0.03, 0.07, 0.02), farbe, 0.15, 0.25, q * 0.06, { rx: q * 0.3 });
    b.lebendig(-0.13, 0.2, 0, (u) => u.teil(zylinder(0.012, 0.018, 0.13, 5), farbe, -0.03, 0.06, 0, { rz: 0.5, ...OS }), (obj, t) => void (obj.rotation.x = Math.sin(t * 14) * 0.6));
  });
}
/** Schmetterling, der über einem Beet kreist */
function schmetterling(b: Bausatz, x: number, y: number, z: number, farbe: string) {
  kreisend(b, x, y, z, 0.22, (u) => {
    for (const s of [-1, 1]) u.teil(quader(0.05, 0.004, 0.05), farbe, 0, 0, s * 0.03, { rx: s * -0.5, ...OS });
  }, { tempo: 1.9, hub: 0.07 });
}

// ---- Kleinteile (E270) ---------------------------------------------------------------------------

/** Wiesenblümchen: n kleine Tupfer im Rechteck um (x, z) */
function tupfer(b: Bausatz, x: number, z: number, w: number, d: number, n: number, rnd: () => number, y0 = BODEN) {
  if (jahreszeit() === 'winter') return;
  for (let i = 0; i < n; i++) b.teil(kugel(0.028, 5, 3), F.blumen[1 + Math.floor(rnd() * 2)]!, x + (rnd() - 0.5) * w, y0 + 0.035, z + (rnd() - 0.5) * d);
}

/** Regenrinne an der Traufe (entlang x bei y/z) mit Fallrohr an der Wand (bei fallX, Wand bei wandZ) */
function regenrinne(b: Bausatz, w: number, y: number, z: number, fallX: number, wandZ: number) {
  // in Steinfarbe (wie die Fensterstürze) – kein neues Material
  b.teil(zylinder(0.04, 0.04, w, 6), F.stein, 0, y, z, { rz: Math.PI / 2 });
  const lang = Math.hypot(z - wandZ, 0.22);
  b.teil(zylinder(0.025, 0.025, lang, 5), F.stein, fallX, y - 0.11, (z + wandZ) / 2, { rx: Math.atan2(z - wandZ, 0.22) });
  b.teil(zylinder(0.025, 0.025, y - 0.22 - BODEN, 5), F.stein, fallX, BODEN + (y - 0.22 - BODEN) / 2, wandZ);
}
function muelltonne(b: Bausatz, x: number, z: number, farbe = '#3f7a4a', y0 = BODEN) {
  b.teil(kasten(0.2, 0.3, 0.2, 0.03), farbe, x, y0 + 0.18, z);
  b.teil(quader(0.23, 0.04, 0.23), F.schwarz, x, y0 + 0.35, z);
  for (const s of [-1, 1]) b.teil(zylinder(0.04, 0.04, 0.03, 8), F.schwarz, x + s * 0.09, y0 + 0.04, z - 0.09, { rz: Math.PI / 2 });
}
/** Terrakotta-Kübel: Kugelbäumchen, Blumen oder Bäumchen am Stamm */
function kuebel(b: Bausatz, x: number, z: number, art: 'kugel' | 'blumen' | 'stamm' = 'kugel', s = 1, y0 = BODEN) {
  b.mit(x, y0, z, 0, () => {
    b.teil(zylinder(0.13, 0.09, 0.2, 8), F.ton, 0, 0.1, 0);
    b.teil(zylinder(0.145, 0.145, 0.035, 8), F.ton, 0, 0.2, 0);
    if (art === 'kugel') b.teil(ikosaeder(0.17, 1), F.gruen, 0, 0.36, 0, { flach: true });
    else if (art === 'stamm') {
      b.teil(zylinder(0.02, 0.025, 0.4, 5), '#7a4a28', 0, 0.4, 0);
      b.teil(ikosaeder(0.2, 1), F.gruen, 0, 0.72, 0, { flach: true });
    } else {
      b.teil(ikosaeder(0.13, 0), F.gruenHell, 0, 0.27, 0, { flach: true });
      for (let k = 0; k < 5; k++) b.teil(kugel(0.04, 6, 4), F.blumen[k % F.blumen.length]!, Math.cos(k * 1.3) * 0.1, 0.34 + (k % 2) * 0.04, Math.sin(k * 1.3) * 0.1);
    }
  }, s);
}
/** Fahrrad, Fahrtrichtung +x */
function fahrrad(b: Bausatz, x: number, z: number, ry: number, farbe: string = F.rot, y0 = BODEN, korb = false) {
  b.mit(x, y0, z, ry, () => {
    for (const s of [-1, 1]) b.teil(torus(0.14, 0.014), F.schwarz, s * 0.23, 0.155, 0);
    b.teil(quader(0.3, 0.025, 0.025), farbe, 0.02, 0.33, 0, { rz: 0.1 });
    b.teil(quader(0.28, 0.025, 0.025), farbe, -0.08, 0.24, 0, { rz: -0.75 });
    b.teil(quader(0.28, 0.025, 0.025), farbe, 0.12, 0.25, 0, { rz: 0.9 });
    b.teil(quader(0.025, 0.24, 0.025), farbe, 0.2, 0.32, 0, { rz: 0.25 });
    b.teil(quader(0.025, 0.2, 0.025), farbe, -0.14, 0.38, 0, { rz: -0.15 });
    b.teil(quader(0.12, 0.03, 0.06), F.schwarz, -0.15, 0.48, 0);
    b.teil(quader(0.025, 0.025, 0.3), F.schwarz, 0.17, 0.46, 0);
    if (korb) b.teil(quader(0.14, 0.11, 0.2), F.holz, 0.3, 0.42, 0);
  });
}
/** Wandlampe mit Lichtschein, Blick nach +z */
function wandlampe(b: Bausatz, x: number, y: number, z: number, ry = 0) {
  b.mit(x, y, z, ry, () => {
    b.teil(quader(0.03, 0.03, 0.14), F.dunkel, 0, 0.06, 0.07);
    b.teil(kasten(0.1, 0.13, 0.1, 0.02), F.lampe, 0, -0.02, 0.14, { leuchten: '#ffcc55' });
    b.teil(pyramide(0.15, 0.06), F.dunkel, 0, 0.075, 0.14);
    b.licht(0, -0.02, 0.2, 1.2);
  });
}
/** Hausnummer/kleines Schild an der Wand */
function plakette(b: Bausatz, x: number, y: number, z: number, ry = 0, farbe: string = F.dunkel) {
  b.mit(x, y, z, ry, () => {
    b.teil(quader(0.16, 0.12, 0.02), farbe, 0, 0, 0.01);
    b.teil(quader(0.09, 0.02, 0.01), F.hell, 0, 0.015, 0.022);
    b.teil(quader(0.06, 0.02, 0.01), F.hell, 0, -0.025, 0.022);
  });
}
/** Briefkasten an der Wand */
function wandkasten(b: Bausatz, x: number, y: number, z: number, ry = 0, farbe: string = F.gelb) {
  b.mit(x, y, z, ry, () => {
    b.teil(kasten(0.2, 0.26, 0.1, 0.02), farbe, 0, 0, 0.05);
    b.teil(quader(0.14, 0.02, 0.01), F.schwarz, 0, 0.06, 0.102);
    b.teil(quader(0.22, 0.03, 0.12), F.schwarz, 0, 0.135, 0.055);
  });
}
/** gestreifte Markise über einem Fenster/einer Tür, Blick nach +z; (x, y, z) = Wandansatz oben */
function markise(b: Bausatz, x: number, y: number, z: number, w: number, tiefe: number, f1: string, f2: string = F.hell, ry = 0) {
  const n = Math.max(3, Math.round(w / 0.16));
  b.mit(x, y, z, ry, () => {
    for (let i = 0; i < n; i++) {
      const px = -w / 2 + ((i + 0.5) * w) / n;
      b.teil(quader(w / n, 0.03, tiefe), i % 2 ? f1 : f2, px, -tiefe * 0.17, tiefe / 2, { rx: 0.35 });
      b.teil(quader(w / n, 0.08, 0.015), i % 2 ? f2 : f1, px, -tiefe * 0.34 - 0.04, tiefe * 0.94);
    }
    for (const s of [-1, 1]) b.teil(quader(0.015, 0.015, tiefe), F.metall, s * (w / 2 - 0.01), -tiefe * 0.19, tiefe / 2, { rx: 0.35 });
  });
}
/** Sonnenschirm mit Fuß */
function sonnenschirm(b: Bausatz, x: number, z: number, f1: string, f2: string = F.hell, y0 = BODEN, r = 0.55) {
  b.mit(x, y0, z, 0, () => {
    b.teil(zylinder(0.1, 0.12, 0.05, 8), F.metall, 0, 0.025, 0);
    b.teil(zylinder(0.018, 0.018, 1.25, 5), F.metall, 0, 0.62, 0);
    const R = r * Math.cos(Math.PI / 8);
    const L = Math.hypot(0.26, R);
    for (let i = 0; i < 8; i++) b.mit(0, 0, 0, (i * Math.PI) / 4, () => b.teil(giebel(2 * r * Math.sin(Math.PI / 8), L, 0.012), i % 2 ? f1 : f2, 0, 1.17, R, { rx: -Math.atan2(R, 0.26) }));
    b.teil(kugel(0.03, 6, 4), F.metall, 0, 1.45, 0);
  });
}
/** Gartentisch mit zwei Stühlen */
function sitzgruppe(b: Bausatz, x: number, z: number, ry = 0, y0 = BODEN, farbe: string = F.hell) {
  b.mit(x, y0, z, ry, () => {
    b.teil(zylinder(0.2, 0.2, 0.03, 10), farbe, 0, 0.3, 0);
    b.teil(zylinder(0.025, 0.06, 0.3, 6), F.metall, 0, 0.15, 0);
    for (const s of [-1, 1]) {
      b.teil(quader(0.16, 0.025, 0.16), farbe, s * 0.33, 0.18, 0);
      b.teil(quader(0.02, 0.2, 0.16), farbe, s * 0.41, 0.28, 0);
      for (const q of [-1, 1]) b.teil(quader(0.02, 0.18, 0.02), F.metall, s * 0.33, 0.09, q * 0.06);
    }
  });
}
/** Trittplatten von (x0, z0) nach (x1, z1) */
function trittplatten(b: Bausatz, x0: number, z0: number, x1: number, z1: number, n: number, y0 = BODEN) {
  const ry = Math.atan2(x1 - x0, z1 - z0);
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    b.teil(kasten(0.3, 0.035, 0.2, 0.02), F.gehweg, x0 + (x1 - x0) * t + (i % 2 ? 0.03 : -0.03), y0 + 0.012, z0 + (z1 - z0) * t, { ry });
  }
}
/** Wasserstrahl eines Brunnens: pulsierende Fontäne (Fuß an x/y/z) */
function fontaene(b: Bausatz, x: number, y: number, z: number, h = 0.35) {
  pulsierend(b, x, y, z, (u) => {
    u.teil(zylinder(0.012, 0.03, h, 6), F.wasser, 0, h / 2, 0, { glanz: true, ...OS });
    u.teil(kugel(0.05, 6, 4), F.wasser, 0, h, 0, { glanz: true, ...OS });
    for (let i = 0; i < 5; i++) u.teil(kugel(0.022, 5, 3), F.wasser, Math.cos(i * 1.26) * 0.09, h * (0.55 + (i % 2) * 0.2), Math.sin(i * 1.26) * 0.09, { glanz: true, ...OS });
  }, { von: 0.72, bis: 1.12, tempo: 3.1, nurY: true });
}
/** Efeu/Kletterpflanze an einer Wand (Blick nach +z), wächst von unten nach oben */
function efeu(b: Bausatz, x: number, y0: number, z: number, h: number, rnd: () => number, ry = 0) {
  b.mit(x, y0, z, ry, () => {
    for (let yy = 0.05, i = 0; yy < h; yy += 0.14, i++) b.teil(ikosaeder(0.1 + rnd() * 0.05, 0), F.gruen, (rnd() - 0.5) * 0.3 * (1 + yy / h), yy, 0.03, { flach: true, sz: 0.4 });
  });
}
/** Bücher-/Obst-/Flaschenreihe: bunte Klötzchen nebeneinander entlang x */
function reihe(b: Bausatz, x: number, y: number, z: number, n: number, schritt: number, farben: string[], gr: [number, number, number] = [0.05, 0.16, 0.12]) {
  for (let i = 0; i < n; i++) b.teil(quader(gr[0], gr[1] * (0.82 + ((i * 7) % 3) * 0.09), gr[2]), farben[i % farben.length]!, x + (i - (n - 1) / 2) * schritt, y + (gr[1] * (0.82 + ((i * 7) % 3) * 0.09)) / 2, z);
}
/** Wimpel- oder Lichterkette, die zwischen zwei Punkten durchhängt */
function kette(b: Bausatz, von: [number, number, number], nach: [number, number, number], n: number, art: 'wimpel' | 'licht', durchhang = 0.18) {
  const ry = -Math.atan2(nach[2] - von[2], nach[0] - von[0]);
  const pkt = (i: number): [number, number, number] => {
    const k = i / n;
    return [von[0] + (nach[0] - von[0]) * k, von[1] + (nach[1] - von[1]) * k - durchhang * 4 * k * (1 - k), von[2] + (nach[2] - von[2]) * k];
  };
  for (let i = 0; i < n; i++) {
    const p = pkt(i);
    const q = pkt(i + 1);
    const lang = Math.hypot(q[0] - p[0], q[2] - p[2]);
    b.mit((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, ry, () => {
      b.teil(quader(Math.hypot(lang, q[1] - p[1]) + 0.01, 0.008, 0.008), F.schwarz, 0, 0, 0, { rz: Math.atan2(q[1] - p[1], lang) });
      if (art === 'wimpel') b.teil(giebel(0.11, 0.14, 0.01), F.blumen[i % F.blumen.length]!, 0, -0.005, 0, { rz: Math.PI });
      else b.teil(kugel(0.03, 6, 4), F.lampe, 0, -0.03, 0, { leuchten: '#ffcc55' });
    });
  }
}
/** Blinklicht (Warnleuchte, Antenne): pulsiert */
function blinklicht(b: Bausatz, x: number, y: number, z: number, farbe: string = F.rot, glut = '#ff3b2f', r = 0.045) {
  pulsierend(b, x, y, z, (u) => u.teil(kugel(r, 6, 4), farbe, 0, 0, 0, { leuchten: glut, ...OS }), { von: 0.35, bis: 1.25, tempo: 4 });
}

/** Satteldach aus einzelnen Ziegelreihen; First entlang x. Reihen heißen 'dach' (zum Umfärben). */
function satteldach(b: Bausatz, w: number, d: number, h: number, y: number, farbe: string, o: { ueberstand?: number; giebelFarbe?: string } = {}) {
  const u = o.ueberstand ?? 0.2;
  const D = d / 2 + u;
  const L = Math.hypot(D, h);
  const a = Math.atan2(h, D);
  const n = Math.max(4, Math.round(L / 0.2));
  const dunkel = dunkler(farbe, 0.07);
  for (const s of [-1, 1])
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) * (L / n);
      b.teil(quader(w + 2 * u, 0.075, L / n + 0.05), i % 2 ? farbe : dunkel, 0, y + h - t * Math.sin(a) + 0.03, s * t * Math.cos(a), {
        rx: s * a,
        name: i % 2 ? 'dach' : 'dach2',
      });
    }
  const first = dunkler(farbe, 0.09);
  b.teil(kasten(w + 2 * u + 0.06, 0.1, 0.16, 0.04), first, 0, y + h + 0.04, 0, { name: 'dach2' });
  // Firstziegel und Windbretter an den Giebeln
  const nf = Math.max(3, Math.round((w + 2 * u) / 0.32));
  for (let i = 0; i < nf; i++) b.teil(zylinder(0.085, 0.085, 0.13, 6), first, -(w + 2 * u) / 2 + ((i + 0.5) * (w + 2 * u)) / nf, y + h + 0.05, 0, { rz: Math.PI / 2, name: 'dach2' });
  for (const sx of [-1, 1]) for (const s of [-1, 1]) b.teil(quader(0.05, 0.1, L + 0.03), F.rahmen, sx * (w / 2 + u + 0.015), y + h / 2 + 0.02, (s * D) / 2, { rx: s * a });
  for (const sx of [-1, 1]) b.teil(giebel(d, h, 0.08), o.giebelFarbe ?? F.rahmen, sx * (w / 2 - 0.04), y, 0, { ry: Math.PI / 2 });
  for (const s of [-1, 1]) b.teil(kasten(w + 2 * u, 0.06, 0.08, 0.02), F.rahmen, 0, y - 0.02, s * D); // Traufe
  return { D, a, L };
}

/** Gaube auf der Vorderseite eines Satteldachs */
function gaube(b: Bausatz, x: number, y: number, z: number, wandFarbe: string, dachFarbe: string) {
  b.mit(x, y, z, 0, () => {
    b.teil(quader(0.5, 0.5, 0.6), wandFarbe, 0, 0.25, -0.1);
    b.teil(giebel(0.66, 0.3, 0.7), dachFarbe, 0, 0.5, -0.1, { name: 'dach' });
    b.teil(giebel(0.5, 0.24, 0.02), F.rahmen, 0, 0.5, 0.21);
  });
  fenster(b, x, y + 0.25, z + 0.2, 0, { w: 0.28, h: 0.3 });
}

function schornstein(b: Bausatz, x: number, y: number, z: number, h = 0.8, farbe?: string): THREE.Vector3 {
  const band = farbe ?? '#8c4430';
  b.teil(quader(0.3, h, 0.3), farbe ?? '#a5533a', x, y + h / 2, z);
  for (let k = 0.15; k < h - 0.1; k += 0.18) b.teil(quader(0.31, 0.012, 0.31), band, x, y + k, z);
  b.teil(quader(0.38, 0.08, 0.38), band, x, y + h + 0.02, z);
  // zwei Schornsteinköpfe
  for (const s of [-1, 1]) b.teil(zylinder(0.045, 0.055, 0.12, 6), band, x + s * 0.07, y + h + 0.12, z);
  return new THREE.Vector3(x, y + h + 0.1, z);
}

const tafelMaterialien = new Map<string, THREE.MeshStandardMaterial>();
/** Schild mit Schrift (eigene Textur) */
export function tafel(b: Bausatz, text: string, x: number, y: number, z: number, ry: number, w: number, h: number, o: { grund?: string; schrift?: string; rahmen?: string } = {}) {
  const k = `${text}|${w}|${h}|${o.grund}|${o.schrift}`;
  let m = tafelMaterialien.get(k);
  if (!m) {
    const px = 512;
    const ph = Math.max(32, Math.round((px * h) / w));
    m = new THREE.MeshStandardMaterial({
      roughness: 0.6,
      map: canvasTextur(px, ph, (c) => {
        c.fillStyle = o.grund ?? F.dunkel;
        c.fillRect(0, 0, px, ph);
        c.fillStyle = o.schrift ?? '#ffffff';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        let groesse = ph * 0.72;
        c.font = `800 ${groesse}px system-ui, sans-serif`;
        while (c.measureText(text).width > px * 0.9 && groesse > 8) c.font = `800 ${(groesse -= 2)}px system-ui, sans-serif`;
        c.fillText(text, px / 2, ph / 2 + ph * 0.04);
      }),
    });
    tafelMaterialien.set(k, m);
  }
  b.mit(x, y, z, ry, () => {
    b.teil(kasten(w + 0.06, h + 0.06, 0.04, 0.015), o.rahmen ?? F.gold, 0, 0, 0);
    b.teil(quader(w, h, 0.01), m!, 0, 0, 0.026, { keinSchatten: true });
  });
}

function saeule(b: Bausatz, x: number, z: number, h: number, y0 = BODEN, farbe = '#fffaf0') {
  b.teil(quader(0.26, 0.08, 0.26), farbe, x, y0 + 0.04, z);
  b.teil(zylinder(0.115, 0.115, 0.05, 10), farbe, x, y0 + 0.1, z);
  b.teil(zylinder(0.095, 0.11, h - 0.16, 10), farbe, x, y0 + h / 2, z);
  b.teil(zylinder(0.12, 0.1, 0.06, 10), farbe, x, y0 + h - 0.11, z);
  b.teil(quader(0.27, 0.08, 0.27), farbe, x, y0 + h - 0.04, z);
}

// ---- Deko (auch auf Grundstücken genutzt) --------------------------------------------------------

export function baum(b: Bausatz, x: number, z: number, s = 1, rnd = Math.random, y0 = BODEN) {
  b.mit(x, y0, z, rnd() * 6, () => {
    b.teil(zylinder(0.07, 0.11, 0.6, 7), '#7a4a28', 0, 0.3, 0);
    b.teil(zylinder(0.03, 0.05, 0.34, 5), '#7a4a28', 0.1, 0.62, 0.03, { rz: -0.7 });
    b.teil(zylinder(0.03, 0.05, 0.3, 5), '#7a4a28', -0.09, 0.6, -0.04, { rz: 0.75 });
    for (let i = 0; i < 3; i++) b.teil(kegel(0.05, 0.16, 5), '#7a4a28', Math.cos(i * 2.1) * 0.1, 0.05, Math.sin(i * 2.1) * 0.1);
    const kronen: [number, number, number, number][] = [[0, 0.85, 0, 0.42], [0.2, 0.72, 0.08, 0.3], [-0.18, 0.76, -0.07, 0.32], [0.02, 1.12, 0.02, 0.28], [-0.05, 0.7, 0.2, 0.26], [0.1, 0.95, -0.2, 0.25], [-0.2, 1.0, 0.12, 0.22]];
    for (const [dx, dy, dz, r] of kronen) b.teil(ikosaeder(r, 1), LAUB[Math.floor(rnd() * LAUB.length)]!, dx, dy, dz, { flach: true });
    if (jahreszeit() !== 'winter' && rnd() < 0.35) for (let i = 0; i < 6; i++) b.teil(kugel(0.04, 6, 4), F.rot, Math.cos(i * 1.9) * 0.36, 0.7 + (i % 3) * 0.16, Math.sin(i * 1.9) * 0.34);
  }, s);
}
export function tanne(b: Bausatz, x: number, z: number, s = 1, y0 = BODEN) {
  b.mit(x, y0, z, 0, () => {
    b.teil(zylinder(0.07, 0.09, 0.35, 7), '#7a4a28', 0, 0.17, 0);
    [[0.46, 0.5], [0.37, 0.85], [0.26, 1.15], [0.15, 1.38]].forEach(([r, y], i) =>
      b.teil(kegel(r!, 0.5, 8), i >= 2 ? NADEL.oben[i % NADEL.oben.length]! : NADEL.unten[i % NADEL.unten.length]!, 0, y!, 0, { flach: true }),
    );
  }, s);
}
export function busch(b: Bausatz, x: number, z: number, s = 1, rnd = Math.random, y0 = BODEN) {
  b.mit(x, y0, z, rnd() * 6, () => {
    b.teil(ikosaeder(0.22, 1), '#5dbb4a', 0, 0.16, 0, { flach: true });
    b.teil(ikosaeder(0.17, 1), '#4fae3f', 0.17, 0.12, 0.06, { flach: true });
    b.teil(ikosaeder(0.15, 1), '#66c450', -0.14, 0.11, -0.05, { flach: true });
    if (rnd() < 0.5) for (let i = 0; i < 4; i++) b.teil(kugel(0.035, 6, 4), F.blumen[i]!, Math.cos(i * 1.7) * 0.18, 0.28, Math.sin(i * 1.7) * 0.15);
  }, s);
}
export function laterne(b: Bausatz, x: number, z: number, y0 = BODEN) {
  b.mit(x, y0, z, 0, () => {
    b.teil(zylinder(0.07, 0.09, 0.12, 8), F.dunkel, 0, 0.06, 0);
    b.teil(zylinder(0.03, 0.04, 1.15, 8), F.dunkel, 0, 0.6, 0);
    b.teil(kasten(0.16, 0.2, 0.16, 0.03), '#ffe39a', 0, 1.25, 0, { leuchten: '#ffcc55' });
    b.licht(0, 1.25, 0);
    b.teil(pyramide(0.24, 0.12), F.dunkel, 0, 1.41, 0);
    b.teil(kugel(0.025, 6, 4), F.dunkel, 0, 1.48, 0);
    b.teil(zylinder(0.045, 0.045, 0.03, 8), F.dunkel, 0, 0.3, 0);
    b.teil(zylinder(0.05, 0.035, 0.05, 8), F.dunkel, 0, 1.13, 0);
    // Querarm mit Blumenampel
    b.teil(quader(0.34, 0.02, 0.02), F.dunkel, 0, 0.98, 0);
    for (const s of [-1, 1]) {
      b.teil(quader(0.008, 0.1, 0.008), F.dunkel, s * 0.16, 0.93, 0);
      b.teil(zylinder(0.06, 0.035, 0.06, 6), F.dunkel, s * 0.16, 0.86, 0);
      b.teil(ikosaeder(0.065, 0), F.gruen, s * 0.16, 0.91, 0, { flach: true });
      for (let k = 0; k < 3; k++) b.teil(kugel(0.025, 5, 3), F.blumen[0]!, s * 0.16 + Math.cos(k * 2.1) * 0.05, 0.94, Math.sin(k * 2.1) * 0.05);
    }
  });
}
export function parkbank(b: Bausatz, x: number, z: number, ry: number, y0 = BODEN) {
  b.mit(x, y0, z, ry, () => {
    for (const s of [-1, 1]) {
      b.teil(quader(0.04, 0.22, 0.24), F.dunkel, s * 0.32, 0.11, 0);
      b.teil(quader(0.04, 0.3, 0.04), F.dunkel, s * 0.32, 0.33, -0.1);
    }
    for (let i = 0; i < 3; i++) b.teil(kasten(0.8, 0.035, 0.07, 0.01), F.holz, 0, 0.23, -0.08 + i * 0.08);
    for (let i = 0; i < 2; i++) b.teil(kasten(0.8, 0.07, 0.03, 0.01), F.holz, 0, 0.36 + i * 0.1, -0.12, { rx: -0.15 });
    for (const s of [-1, 1]) {
      b.teil(quader(0.04, 0.03, 0.24), F.dunkel, s * 0.36, 0.34, -0.01);
      b.teil(quader(0.04, 0.12, 0.03), F.dunkel, s * 0.36, 0.28, 0.1);
    }
  });
}
function blumenbeet(b: Bausatz, x: number, z: number, w: number, d: number, rnd = Math.random, y0 = BODEN) {
  b.teil(kasten(w, 0.1, d, 0.03), F.steinDunkel, x, y0 + 0.05, z);
  b.teil(kasten(w - 0.08, 0.1, d - 0.08, 0.02), F.erde, x, y0 + 0.07, z);
  const n = Math.round(w * d * 40);
  for (let i = 0; i < n; i++) {
    const px = x + (rnd() - 0.5) * (w - 0.15);
    const pz = z + (rnd() - 0.5) * (d - 0.15);
    b.teil(quader(0.012, 0.1, 0.012), '#3f8f3a', px, y0 + 0.16, pz, { keinSchatten: true });
    b.teil(kugel(0.04, 6, 4), F.blumen[Math.floor(rnd() * F.blumen.length)]!, px, y0 + 0.22, pz);
  }
}
function hecke(b: Bausatz, x: number, z: number, lang: number, ry: number, y0 = BODEN) {
  b.mit(x, y0, z, ry, () => {
    b.teil(kasten(lang, 0.42, 0.34, 0.12), '#4a9e3c', 0, 0.21, 0, { flach: true });
    for (let i = 0; i < Math.round(lang / 0.3); i++) b.teil(ikosaeder(0.13, 0), i % 2 ? '#56ad45' : '#4a9e3c', -lang / 2 + 0.15 + i * 0.3, 0.42, 0, { flach: true });
  });
}
function kiste(b: Bausatz, x: number, z: number, s = 1, y0 = BODEN, inhalt?: string) {
  b.mit(x, y0, z, 0.3 * s, () => {
    b.teil(kasten(0.3, 0.22, 0.3, 0.02), '#c58a4a', 0, 0.11, 0);
    b.teil(quader(0.31, 0.03, 0.31), '#a8703a', 0, 0.2, 0);
    if (inhalt) for (let i = 0; i < 4; i++) b.teil(kugel(0.06, 7, 5), inhalt, -0.07 + (i % 2) * 0.14, 0.24, -0.07 + Math.floor(i / 2) * 0.14);
  });
}

// ---- Gebäude ------------------------------------------------------------------------------------

type Bauer = (b: Bausatz, g: Gebaeude, rnd: () => number) => { rauch: THREE.Vector3[]; hoehe: number; zeiger?: Zeiger };
export type KlassikBauer = Bauer;

const rathaus: Bauer = (b, _g, rnd) => {
  grundstueck(b);
  const wf = '#f6e7c8';
  const dach = '#3b6fd8';
  const laden = '#2e5aa8';
  const rauch: THREE.Vector3[] = [];
  b.teil(kasten(1.9, 0.03, 1.3, 0.02), '#e3dccd', 0, BODEN + 0.015, 1.55);
  b.mit(0, 0, -0.45, 0, () => {
    wand(b, 3.6, 2.1, 2.2, wf);
    eckquader(b, 3.6, 2.2, 2.1);
    b.teil(kasten(3.66, 0.07, 2.26, 0.02), F.rahmen, 0, BODEN + 1.05, 0);
    for (const fy of [0.6, 1.55])
      for (const fx of [-1.35, -0.8, 0.8, 1.35]) fenster(b, fx, BODEN + fy, 1.1, 0, { laden, kasten: fy > 1 });
    for (const fx of [-1.25, -0.42, 0.42, 1.25]) for (const fy of [0.6, 1.55]) fenster(b, fx, BODEN + fy, -1.1, Math.PI);
    for (const s of [-1, 1]) for (const fz of [-0.45, 0.45]) for (const fy of [0.6, 1.55]) fenster(b, s * 1.8, BODEN + fy, fz, (s * Math.PI) / 2, { laden });
    // Mittelrisalit mit Giebel, Balkon und Tür
    b.teil(kasten(1.2, 2.25, 0.3, 0.03), '#fbefd6', 0, BODEN + 1.125, 1.2);
    b.teil(giebel(1.45, 0.5, 0.34), '#fbefd6', 0, BODEN + 2.25, 1.2);
    b.teil(kasten(1.5, 0.07, 0.38, 0.02), F.rahmen, 0, BODEN + 2.25, 1.2);
    b.teil(kugel(0.12, 12, 8), F.gold, 0, BODEN + 2.5, 1.38, { metall: true, sz: 0.4 });
    fenster(b, 0, BODEN + 1.6, 1.35, 0, { w: 0.46, h: 0.62 });
    b.teil(kasten(0.95, 0.06, 0.38, 0.02), F.stein, 0, BODEN + 1.18, 1.52);
    for (let i = -4; i <= 4; i++) b.teil(zylinder(0.015, 0.015, 0.24, 5), F.dunkel, i * 0.1, BODEN + 1.32, 1.69);
    b.teil(quader(0.94, 0.025, 0.025), F.dunkel, 0, BODEN + 1.44, 1.69);
    tuer(b, 0, 1.35, 0, '#7a3b22', { lampen: true, stufen: 2 });
    const d = satteldach(b, 3.6, 2.2, 1.1, BODEN + 2.1, dach);
    for (const gx of [-1.1, 1.1]) gaube(b, gx, BODEN + 2.1 + 0.25, 0.75, wf, dach);
    void d;
    rauch.push(schornstein(b, 1.25, BODEN + 2.5, -0.5));
    // E270: Regenrinnen, Schild, Banner am Mittelbau, Balkonblumen, Kübel, Efeu, Tauben auf dem First
    regenrinne(b, 3.9, BODEN + 2.07, 1.32, -1.72, 1.12);
    b.mit(0, 0, 0, Math.PI, () => regenrinne(b, 3.9, BODEN + 2.07, 1.32, -1.72, 1.12));
    tafel(b, 'RATHAUS', 0, BODEN + 2.13, 1.36, 0, 0.9, 0.13, { grund: laden, schrift: '#ffffff' });
    wehend(b, 0, BODEN + 1.98, 1.4, (f) => {
      for (const s of [-1, 1]) {
        f.teil(quader(0.14, 0.5, 0.012), laden, s * 0.46, -0.25, 0, OS);
        f.teil(quader(0.14, 0.05, 0.014), F.gold, s * 0.46, -0.44, 0, { metall: true, ...OS });
      }
    }, { staerke: 0.07, tempo: 1.1 });
    for (const s of [-1, 1]) {
      b.teil(quader(0.2, 0.025, 0.06), F.gold, s * 0.46, BODEN + 1.99, 1.38, { metall: true });
      kuebel(b, s * 0.84, 1.3, 'kugel', 0.85);
    }
    b.teil(quader(0.9, 0.07, 0.08), F.holz, 0, BODEN + 1.42, 1.74);
    for (let i = -3; i <= 3; i++) b.teil(kugel(0.045, 6, 4), F.blumen[(i + 3) % F.blumen.length]!, i * 0.13, BODEN + 1.49, 1.74);
    efeu(b, -1.6, BODEN + 0.1, 1.11, 1.5, rnd);
    vogel(b, -1.3, BODEN + 3.33, 0, 0.5, '#e8ecf2');
    // Uhrturm
    b.mit(0, 0, -0.85, 0, () => {
      b.teil(kasten(1.0, 3.75, 1.0, 0.05), '#efdcb8', 0, BODEN + 1.875, 0);
      eckquader(b, 1.0, 1.0, 3.75);
      b.teil(kasten(1.08, 0.08, 1.08, 0.02), F.rahmen, 0, BODEN + 3.0, 0);
      b.teil(kasten(1.12, 0.1, 1.12, 0.02), F.rahmen, 0, BODEN + 3.75, 0);
      for (let k = 0; k < 4; k++) {
        const ry = (k * Math.PI) / 2;
        b.mit(0, 0, 0, ry, () => {
          b.teil(zylinder(0.3, 0.3, 0.05, 24), '#ffffff', 0, BODEN + 3.38, 0.51, { rx: Math.PI / 2 });
          b.teil(torus(0.3, 0.03), F.dunkel, 0, BODEN + 3.38, 0.535);
          for (let s = 0; s < 12; s++) b.teil(quader(0.02, 0.05, 0.01), F.dunkel, Math.sin((s * Math.PI) / 6) * 0.24, BODEN + 3.38 + Math.cos((s * Math.PI) / 6) * 0.24, 0.54);
          b.teil(quader(0.03, 0.2, 0.012), F.dunkel, 0, BODEN + 3.47, 0.55);
          b.teil(quader(0.15, 0.03, 0.012), F.dunkel, 0.06, BODEN + 3.38, 0.55);
          fenster(b, 0, BODEN + 2.55, 0.5, 0, { w: 0.3, h: 0.45, sprossen: false });
        });
      }
      b.teil(pyramide(1.3, 1.15), dach, 0, BODEN + 3.8 + 0.575, 0, { name: 'dach' });
      b.teil(kugel(0.08, 10, 8), F.gold, 0, BODEN + 5.0, 0, { metall: true });
      b.teil(zylinder(0.02, 0.02, 0.9, 6), '#666666', 0, BODEN + 5.4, 0);
      fahne(b, 0, BODEN + 5.85, 0, 0.5, 0.3, [F.gold, laden, F.gold]);
      // Tauben kreisen um den Turm
      schwarm(b, 0, BODEN + 4.9, 0, [[1.5, 0, 0], [1.9, 2.3, 0.5], [1.3, 4.1, -0.4], [2.1, 4.6, 0.25]], '#e8ecf2', 0.55);
    });
  });
  for (let i = 0; i < 5; i++) b.teil(quader(1.8, 0.005, 0.02), '#cfc6b5', 0, BODEN + 0.032, 1.02 + i * 0.26);
  katze(b, -1.75, BODEN + 0.25, 0.45, 1.2);
  b.teil(zylinder(0.08, 0.065, 0.22, 8), F.dunkel, -1.75, BODEN + 0.11, -0.08);
  fahrrad(b, 2.08, -0.5, Math.PI / 2, laden);
  tupfer(b, 0, -1.92, 3.2, 0.3, 10, rnd);
  tupfer(b, -2.0, -0.9, 0.25, 1.2, 5, rnd);
  blumenbeet(b, -1.4, 1.55, 0.8, 0.5, rnd);
  blumenbeet(b, 1.4, 1.55, 0.8, 0.5, rnd);
  laterne(b, -0.95, 2.0);
  laterne(b, 0.95, 2.0);
  baum(b, -1.85, -1.85, 0.8, rnd);
  baum(b, 1.85, -1.85, 0.75, rnd);
  parkbank(b, -1.75, 0.6, Math.PI / 2);
  return { rauch, hoehe: BODEN + 6.1 };
};

const uni: Bauer = (b, _g, rnd) => {
  grundstueck(b);
  const wf = '#efe2c6';
  const dach = '#4f6d8f';
  const rauch: THREE.Vector3[] = [];
  b.mit(0, 0, -0.45, 0, () => {
    wand(b, 3.8, 2.2, 2.3, wf);
    eckquader(b, 3.8, 2.3, 2.2, '#fffaf0');
    b.teil(kasten(3.86, 0.07, 2.36, 0.02), '#fffaf0', 0, BODEN + 1.1, 0);
    for (const fy of [0.62, 1.62]) {
      for (const fx of [-1.55, -1.05, 1.05, 1.55]) fenster(b, fx, BODEN + fy, 1.15, 0, { w: 0.36, h: 0.62, licht: fy > 1 && fx < 0 });
      for (const fx of [-1.4, -0.7, 0, 0.7, 1.4]) fenster(b, fx, BODEN + fy, -1.15, Math.PI, { w: 0.36, h: 0.62 });
      for (const s of [-1, 1]) for (const fz of [-0.55, 0.45]) fenster(b, s * 1.9, BODEN + fy, fz, (s * Math.PI) / 2, { w: 0.36, h: 0.62 });
    }
    // Säulenportal
    b.mit(0, 0, 1.15, 0, () => {
      b.teil(kasten(2.0, 0.16, 1.0, 0.02), F.stein, 0, BODEN + 0.08, 0.4);
      for (let i = 0; i < 2; i++) b.teil(kasten(2.0, 0.08, 0.22, 0.02), F.stein, 0, BODEN - 0.04 - i * 0.07 + 0.08, 1.0 + i * 0.12);
      for (const sx of [-0.75, -0.25, 0.25, 0.75]) saeule(b, sx, 0.75, 1.95, BODEN + 0.16);
      b.teil(kasten(2.0, 0.22, 1.0, 0.02), '#fffaf0', 0, BODEN + 2.22, 0.4);
      b.teil(giebel(2.1, 0.6, 0.95), '#fffaf0', 0, BODEN + 2.33, 0.4);
      b.teil(giebel(1.7, 0.42, 0.02), '#e9dcc0', 0, BODEN + 2.38, 0.88);
      tafel(b, 'UNIVERSITÄT', 0, BODEN + 2.22, 0.91, 0, 1.5, 0.15, { grund: '#5a3a8a' });
      b.teil(kugel(0.1, 10, 8), F.gold, 0, BODEN + 2.62, 0.9, { metall: true, sz: 0.3 });
    });
    tuer(b, 0, 1.15, 0, '#5a3a8a', { w: 0.6, h: 1.0, lampen: true });
    satteldach(b, 3.8, 2.3, 1.0, BODEN + 2.2, dach);
    // Dachreiter mit Glocke
    b.mit(0, BODEN + 3.1, 0, 0, () => {
      b.teil(kasten(0.45, 0.55, 0.45, 0.03), '#fffaf0', 0, 0.27, 0);
      for (let k = 0; k < 4; k++) b.mit(0, 0, 0, (k * Math.PI) / 2, () => b.teil(kasten(0.2, 0.3, 0.02, 0.01), F.dunkel, 0, 0.3, 0.23));
      b.teil(pyramide(0.62, 0.55), dach, 0, 0.82, 0, { name: 'dach' });
      b.teil(kugel(0.06, 8, 6), F.gold, 0, 1.13, 0, { metall: true });
    });
    rauch.push(schornstein(b, -1.35, BODEN + 2.55, -0.55));
    rauch.push(schornstein(b, 1.35, BODEN + 2.55, -0.55));
    // E270: Regenrinnen, Banner zwischen den Säulen, Wetterhahn, Eule auf dem Giebel, Efeu
    regenrinne(b, 4.1, BODEN + 2.17, 1.37, -1.82, 1.17);
    b.mit(0, 0, 0, Math.PI, () => regenrinne(b, 4.1, BODEN + 2.17, 1.37, -1.82, 1.17));
    wehend(b, 0, BODEN + 2.1, 1.9, (f) => {
      for (const s of [-1, 1]) {
        f.teil(quader(0.26, 0.75, 0.012), '#5a3a8a', s * 0.5, -0.375, 0, OS);
        f.teil(quader(0.26, 0.05, 0.014), F.gold, s * 0.5, -0.62, 0, { metall: true, ...OS });
        f.teil(quader(0.12, 0.12, 0.014), F.gold, s * 0.5, -0.25, 0, { metall: true, rz: Math.PI / 4, ...OS });
      }
    }, { staerke: 0.06, tempo: 1.0 });
    wetterhahn(b, 0, BODEN + 3.1 + 1.16, 0);
    vogel(b, 0, BODEN + 2.93, 1.85, -Math.PI / 2, '#8a6a4a', 1.15);
    efeu(b, 1.7, BODEN + 0.1, 1.16, 1.9, rnd);
    efeu(b, -1.9, BODEN + 0.1, -0.9, 1.6, rnd, -Math.PI / 2);
  });
  // Campus: Globus auf dem Sockel (dreht sich), Fahnenmast, Fahrräder, Rucksack auf der Bank, Hecke hinten
  b.teil(kasten(0.34, 0.5, 0.34, 0.03), F.stein, -1.6, BODEN + 0.25, 0.95);
  b.teil(quader(0.4, 0.05, 0.4), F.steinDunkel, -1.6, BODEN + 0.5, 0.95);
  b.teil(torus(0.2, 0.014), F.gold, -1.6, BODEN + 0.76, 0.95, { metall: true, rx: 0.4 });
  drehend(b, -1.6, BODEN + 0.76, 0.95, (u) => {
    u.teil(kugel(0.16, 10, 8), '#3b6fd8', 0, 0, 0, OS);
    for (const [a, c, r] of [[0.3, 0.5, 0.07], [1.9, -0.2, 0.08], [3.4, 0.3, 0.06], [4.8, -0.5, 0.07], [5.6, 0.7, 0.05]] as const) u.teil(kugel(r, 6, 4), '#7cc84a', Math.cos(a) * 0.13 * Math.cos(c), Math.sin(c) * 0.13, Math.sin(a) * 0.13 * Math.cos(c), OS);
  }, { achse: 'y', tempo: 0.5 });
  fahnenmast(b, 1.95, 0.95, 2.5, ['#5a3a8a']);
  fahrrad(b, 1.08, 1.72, Math.PI / 2 + 0.15, '#5a3a8a');
  fahrrad(b, 1.4, 1.72, Math.PI / 2 - 0.1, dach);
  b.teil(kasten(0.16, 0.2, 0.12, 0.04), '#5a3a8a', -1.25, BODEN + 0.33, 1.93);
  reihe(b, -0.8, BODEN + 0.25, 1.95, 3, 0.055, ['#5a3a8a', dach, F.dunkel], [0.05, 0.15, 0.1]);
  busch(b, -1.95, -0.7, 0.8, rnd);
  busch(b, 1.95, -0.5, 0.8, rnd);
  baum(b, -1.85, 1.75, 0.75, rnd);
  baum(b, 1.85, 1.75, 0.75, rnd);
  // Fahrradständer
  for (let i = 0; i < 4; i++) b.teil(torus(0.12, 0.012), '#8892a0', 1.0 + i * 0.16, BODEN + 0.12, 1.95, { ry: Math.PI / 2 });
  parkbank(b, -1.0, 1.95, 0);
  return { rauch, hoehe: BODEN + 4.5 };
};

const bibliothek: Bauer = (b, _g, rnd) => {
  grundstueck(b);
  b.mit(0, 0, -0.25, 0, () => {
    b.teil(zylinder(1.58, 1.62, 0.24, 40), F.steinDunkel, 0, BODEN + 0.12, 0);
    b.teil(zylinder(1.38, 1.38, 1.9, 40), '#f3e3c3', 0, BODEN + 0.24 + 0.95, 0);
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 + Math.PI / 10;
      b.teil(kasten(0.16, 1.9, 0.1, 0.02), '#fffaf0', Math.sin(a) * 1.39, BODEN + 1.19, Math.cos(a) * 1.39, { ry: a });
      if (k !== 9 && k !== 0) fenster(b, Math.sin(a + Math.PI / 10) * 1.38, BODEN + 1.25, Math.cos(a + Math.PI / 10) * 1.38, a + Math.PI / 10, { w: 0.34, h: 0.8, licht: k === 4 });
    }
    b.teil(zylinder(1.5, 1.5, 0.14, 40), '#fffaf0', 0, BODEN + 2.2, 0);
    b.teil(zylinder(1.2, 1.25, 0.32, 40), '#f3e3c3', 0, BODEN + 2.43, 0);
    b.teil(halbkugel(1.15, 32), '#2fa39a', 0, BODEN + 2.58, 0, { sy: 0.9, name: 'dach' });
    for (let k = 0; k < 8; k++) b.teil(torus(1.12, 0.025), '#2a8f86', 0, BODEN + 2.58, 0, { ry: (k * Math.PI) / 8, rz: 0, rx: 0, sy: 0.9, keinSchatten: true });
    b.teil(zylinder(0.2, 0.2, 0.35, 16), '#fffaf0', 0, BODEN + 3.75, 0);
    b.teil(halbkugel(0.22, 16), '#2fa39a', 0, BODEN + 3.92, 0, { name: 'dach' });
    b.teil(kugel(0.08, 10, 8), F.gold, 0, BODEN + 4.18, 0, { metall: true });
    // Vorbau
    b.mit(0, 0, 1.35, 0, () => {
      for (const sx of [-0.4, 0.4]) saeule(b, sx, 0.4, 1.4);
      b.teil(kasten(1.1, 0.16, 0.65, 0.02), '#fffaf0', 0, BODEN + 1.48, 0.15);
      b.teil(giebel(1.2, 0.38, 0.6), '#fffaf0', 0, BODEN + 1.56, 0.15);
      tafel(b, 'BIBLIOTHEK', 0, BODEN + 1.48, 0.49, 0, 0.95, 0.12, { grund: '#2a7f78' });
      b.teil(kasten(1.2, 0.08, 0.8, 0.02), F.stein, 0, BODEN + 0.04, 0.2);
    });
    tuer(b, 0, 1.36, 0, '#5a3a24', { w: 0.5 });
    // E270: runde Oberlichter im Tambour, Eule auf der Laterne, Schild mit Buch am Vorbau
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
      b.mit(0, 0, 0, a, () => {
        b.teil(zylinder(0.13, 0.13, 0.03, 10), '#fffaf0', 0, BODEN + 2.44, 1.215, { rx: Math.PI / 2 });
        b.teil(zylinder(0.1, 0.1, 0.03, 10), F.glas, 0, BODEN + 2.44, 1.225, { rx: Math.PI / 2, glanz: true });
      });
    }
    vogel(b, 0, BODEN + 4.26, 0, -Math.PI / 2, '#8a6a4a', 1.2);
    b.teil(quader(0.03, 0.03, 0.3), F.dunkel, -0.62, BODEN + 1.32, 1.9);
    pendelnd(b, -0.62, BODEN + 1.3, 2.0, (u) => {
      u.teil(quader(0.012, 0.1, 0.012), '#2a7f78', 0, -0.05, 0, OS);
      u.teil(quader(0.3, 0.22, 0.03), '#2a7f78', 0, -0.21, 0, OS);
      for (const s of [-1, 1]) u.teil(quader(0.1, 0.13, 0.04), F.weiss, s * 0.055, -0.21, 0, { rz: s * 0.12, ...OS });
    }, { winkel: 0.14, tempo: 1.3 });
  });
  // offener Bücherschrank mit Dächlein, Bücherkisten, aufgeschlagenes Buch und Katze auf der Bank
  const buecher = ['#c0392b', '#2e5aa8', F.gelb, '#c0392b', F.dunkel, '#2e5aa8', F.gelb];
  b.mit(-1.72, BODEN, 0.85, 0.5, () => {
    b.teil(kasten(0.6, 0.85, 0.22, 0.02), F.holz, 0, 0.5, 0);
    b.teil(quader(0.52, 0.7, 0.02), F.holzDunkel, 0, 0.5, 0.1);
    for (let r = 0; r < 3; r++) {
      b.teil(quader(0.52, 0.025, 0.06), F.holz, 0, 0.19 + r * 0.24, 0.13);
      reihe(b, 0, 0.2 + r * 0.24, 0.13, 8, 0.06, buecher.slice(r), [0.045, 0.17, 0.05]);
    }
    b.teil(giebel(0.76, 0.2, 0.34), F.dunkel, 0, 0.93, 0);
    for (const s of [-1, 1]) b.teil(quader(0.05, 0.1, 0.05), F.holzDunkel, s * 0.25, 0.04, 0);
  });
  for (const [kx, kz, s] of [[0.9, 1.72, 0.85], [1.22, 1.62, 0.7]] as const) {
    kiste(b, kx, kz, s);
    reihe(b, kx, BODEN + 0.2 * s, kz, 4, 0.055 * s, buecher, [0.045 * s, 0.16 * s, 0.2 * s]);
  }
  for (const s of [-1, 1]) b.teil(quader(0.1, 0.012, 0.14), F.hell, 1.5, BODEN + 0.25, 0.95 + s * 0.05, { rx: s * 0.2 });
  katze(b, 1.5, BODEN + 0.25, 1.4, Math.PI / 2, '#3a3530');
  laterne(b, -0.98, 1.62);
  fahrrad(b, 2.02, 0.1, Math.PI / 2, '#2e5aa8', BODEN, true);
  schmetterling(b, -1.4, BODEN + 0.45, 1.7, F.gelb);
  trittplatten(b, 0.7, 1.35, 1.25, 1.2, 3);
  tupfer(b, -1.2, -1.9, 1.2, 0.3, 6, rnd);
  busch(b, -1.9, 1.8, 1, rnd);
  busch(b, 1.9, 1.8, 1, rnd);
  busch(b, -1.9, -1.9, 1, rnd);
  baum(b, 1.85, -1.85, 0.8, rnd);
  parkbank(b, 1.5, 1.2, -Math.PI / 2);
  blumenbeet(b, -1.4, 1.7, 0.5, 0.5, rnd);
  return { rauch: [new THREE.Vector3(0, BODEN + 4.2, -0.25)], hoehe: BODEN + 4.6 };
};

function lieferwagen(b: Bausatz, x: number, z: number, ry: number, farbe: string) {
  b.mit(x, BODEN, z, ry, () => {
    b.teil(kasten(1.1, 0.55, 0.55, 0.06), farbe, 0.1, 0.42, 0);
    b.teil(kasten(0.4, 0.42, 0.53, 0.06), farbe, -0.6, 0.35, 0);
    b.teil(quader(0.02, 0.2, 0.44), F.glas, -0.81, 0.45, 0, { glanz: true });
    b.teil(quader(0.2, 0.15, 0.56), F.glas, -0.6, 0.48, 0, { glanz: true });
    b.teil(quader(0.7, 0.12, 0.565), '#2e5aa8', 0.15, 0.45, 0);
    for (const [wx, wz] of [[-0.55, -0.27], [0.4, -0.27], [-0.55, 0.27], [0.4, 0.27]] as const)
      b.teil(zylinder(0.11, 0.11, 0.08, 12), '#222222', wx, 0.12, wz, { rx: Math.PI / 2 });
    for (const s of [-1, 1]) b.teil(kasten(0.03, 0.06, 0.08, 0.01), '#fff7d0', -0.81, 0.3, s * 0.18, { leuchten: '#fff3b0' });
  });
}

const post: Bauer = (b, _g, rnd) => {
  grundstueck(b);
  const wf = '#ffcf4a';
  const dach = '#33467a';
  const rauch: THREE.Vector3[] = [];
  b.mit(0.2, 0, -0.55, 0, () => {
    wand(b, 3.0, 1.75, 2.0, wf, { sockel: '#8b8f99' });
    eckquader(b, 3.0, 2.0, 1.75, '#fff3c4');
    for (const fx of [-1.05, -0.55, 0.55, 1.05]) fenster(b, fx, BODEN + 0.75, 1.0, 0, { w: 0.38, h: 0.7, sprossen: false, rahmen: '#2e5aa8' });
    for (const s of [-1, 1]) for (const fz of [-0.4, 0.4]) fenster(b, s * 1.5, BODEN + 0.85, fz, (s * Math.PI) / 2, { laden: '#2e5aa8' });
    tuer(b, 0, 1.0, 0, '#2e5aa8', { vordach: '#2e5aa8', glas: true });
    tafel(b, 'POST', 0, BODEN + 1.45, 1.03, 0, 0.9, 0.25, { grund: '#2e5aa8', schrift: '#ffcf4a', rahmen: '#ffcf4a' });
    satteldach(b, 3.0, 2.0, 0.95, BODEN + 1.75, dach, { giebelFarbe: wf });
    gaube(b, -0.8, BODEN + 1.75 + 0.2, 0.62, wf, dach);
    gaube(b, 0.8, BODEN + 1.75 + 0.2, 0.62, wf, dach);
    rauch.push(schornstein(b, -0.9, BODEN + 2.1, -0.45));
    // E270: Regenrinne, Posthörner neben dem Schild, Hängeschild mit Posthorn, Brieftauben auf dem First
    regenrinne(b, 3.3, BODEN + 1.72, 1.22, 1.42, 1.02);
    for (const s of [-1, 1]) {
      b.teil(torus(0.085, 0.022), F.gold, s * 0.68, BODEN + 1.45, 1.05, { metall: true });
      b.teil(kegel(0.07, 0.16, 8), F.gold, s * 0.68 + s * 0.14, BODEN + 1.4, 1.05, { rz: s * (Math.PI / 2), metall: true });
    }
    b.teil(quader(0.03, 0.03, 0.36), F.dunkel, -1.42, BODEN + 1.55, 1.16);
    pendelnd(b, -1.42, BODEN + 1.53, 1.3, (u) => {
      u.teil(quader(0.012, 0.1, 0.012), F.dunkel, 0, -0.05, 0, OS);
      u.teil(zylinder(0.17, 0.17, 0.03, 12), wf, 0, -0.25, 0, { rz: Math.PI / 2, ...OS });
      u.teil(torus(0.08, 0.02), F.dunkel, 0, -0.25, 0, { ry: Math.PI / 2, ...OS });
    }, { achse: 'z', winkel: 0.16, tempo: 1.5 });
    vogel(b, 0.5, BODEN + 2.83, 0, 0.3, F.weiss);
    wandkasten(b, 1.3, BODEN + 0.62, -1.02, Math.PI, '#2e5aa8');
  });
  // Packstation links, Postrad, Sackkarre mit Paketen, Fahne
  b.mit(-1.78, BODEN, -0.35, 0.25, () => {
    b.teil(kasten(0.72, 0.86, 0.3, 0.03), wf, 0, 0.43, 0);
    b.teil(quader(0.8, 0.05, 0.42), '#2e5aa8', 0, 0.89, 0.04);
    for (const i of [-1, 1]) b.teil(quader(0.012, 0.8, 0.012), '#2e5aa8', i * 0.115, 0.43, 0.152);
    for (let j = 1; j < 3; j++) b.teil(quader(0.68, 0.012, 0.012), '#2e5aa8', 0, j * 0.27, 0.152);
    b.teil(quader(0.18, 0.14, 0.014), '#0f1720', 0, 0.42, 0.153, { leuchten: '#39d98a' });
    b.licht(0, 0.45, 0.3, 1.0);
  });
  fahrrad(b, 1.45, 0.68, 0, wf);
  b.teil(quader(0.16, 0.13, 0.22), '#c58a4a', 1.75, BODEN + 0.44, 0.68);
  b.mit(0.95, BODEN, 1.25, -0.4, () => {
    for (const s of [-1, 1]) b.teil(zylinder(0.06, 0.06, 0.03, 8), F.schwarz, s * 0.13, 0.06, -0.05, { rz: Math.PI / 2 });
    b.teil(quader(0.3, 0.03, 0.2), F.metall, 0, 0.05, 0.05);
    for (const s of [-1, 1]) b.teil(quader(0.02, 0.75, 0.02), F.metall, s * 0.13, 0.4, -0.06, { rx: -0.12 });
    b.teil(quader(0.26, 0.2, 0.2), '#c58a4a', 0, 0.17, 0.05);
    b.teil(quader(0.22, 0.16, 0.18), '#a8703a', 0.01, 0.35, 0.04);
    b.teil(quader(0.16, 0.12, 0.14), '#c58a4a', -0.02, 0.49, 0.03);
  });
  fahnenmast(b, 2.1, 0.55, 2.3, [wf, '#2e5aa8']);
  blinklicht(b, -0.64, BODEN + 0.3, 1.8, '#ffb02e', '#ff8a00', 0.03);
  for (const s of [-1, 1]) b.teil(torus(0.07, 0.016), '#2e5aa8', -1.15, BODEN + 0.55, 1.6 + s * 0.28);
  // Briefkasten, Pakete, Lieferwagen
  b.mit(1.9, BODEN, 1.45, 0, () => {
    b.teil(zylinder(0.03, 0.03, 0.35, 6), '#555555', 0, 0.17, 0);
    b.teil(kasten(0.32, 0.42, 0.26, 0.06), '#ffcf4a', 0, 0.55, 0);
    b.teil(quader(0.18, 0.025, 0.02), F.dunkel, 0, 0.66, 0.135);
    b.teil(halbkugel(0.16, 12), '#ffcf4a', 0, 0.76, 0, { sz: 0.8 });
  });
  kiste(b, 1.85, -1.6);
  kiste(b, 1.85, -1.25);
  kiste(b, 1.85, -1.42, 0.8, BODEN + 0.22);
  lieferwagen(b, -1.3, 1.6, 0, '#ffcf4a');
  baum(b, -1.9, -1.9, 0.7, rnd);
  return { rauch, hoehe: BODEN + 3.5 };
};

function marktstand(b: Bausatz, x: number, z: number, ry: number, f1: string, ware: string[]) {
  b.mit(x, BODEN, z, ry, () => {
    b.teil(kasten(0.95, 0.42, 0.5, 0.03), F.holz, 0, 0.21, 0);
    for (let i = -2; i <= 2; i++) b.teil(quader(0.012, 0.38, 0.01), F.holzDunkel, i * 0.19, 0.21, 0.252);
    b.teil(kasten(1.0, 0.04, 0.55, 0.01), '#c99a5a', 0, 0.43, 0);
    for (const [px, pz] of [[-0.45, -0.25], [0.45, -0.25], [-0.45, 0.25], [0.45, 0.25]] as const) b.teil(zylinder(0.025, 0.025, 1.1, 6), F.holzDunkel, px, 0.55, pz);
    // gestreiftes Dach mit Zackenkante
    for (let i = 0; i < 6; i++) {
      b.teil(quader(0.18, 0.04, 0.7), i % 2 ? f1 : '#ffffff', -0.45 + i * 0.18, 1.12, 0.05, { rx: -0.28 });
      b.teil(giebel(0.18, 0.1, 0.015), i % 2 ? '#ffffff' : f1, -0.45 + i * 0.18, 1.02, 0.39, { rz: Math.PI });
    }
    b.teil(quader(1.08, 0.05, 0.02), f1, 0, 1.04, 0.39);
    // Auslage: schräge Steigen voller Ware, Waage, Lampe unterm Dach
    ware.forEach((w, i) => {
      b.teil(quader(0.28, 0.06, 0.34), '#c58a4a', -0.31 + i * 0.31, 0.5, 0.04, { rx: 0.22 });
      for (let k = 0; k < 6; k++) b.teil(kugel(0.05, 6, 4), w, -0.31 + i * 0.31 + ((k % 3) - 1) * 0.085, k < 3 ? 0.59 : 0.55, k < 3 ? -0.05 : 0.1);
    });
    b.teil(quader(0.12, 0.05, 0.1), F.metall, 0.38, 0.47, -0.19);
    b.teil(zylinder(0.07, 0.07, 0.012, 8), F.metall, 0.38, 0.52, -0.19);
    b.teil(quader(0.008, 0.14, 0.008), F.schwarz, 0, 1.03, 0);
    b.teil(kasten(0.07, 0.09, 0.07, 0.02), F.lampe, 0, 0.93, 0, { leuchten: '#ffcc55' });
    b.licht(0, 0.9, 0.1, 1.0);
    kiste(b, 0.6, 0.35, 0.7, 0, ware[0]);
    kiste(b, -0.62, 0.32, 0.6, 0, ware[1]);
  });
}

const marktplatz: Bauer = (b, _g, rnd) => {
  grundstueck(b, 'pflaster');
  marktstand(b, -1.15, -1.1, 0.3, '#e8413c', ['#e8413c', '#ffc23d', '#7ccf4a']);
  marktstand(b, 1.15, -1.1, -0.3, '#3b6fd8', ['#f28c28', '#8a2be2', '#ffc23d']);
  marktstand(b, -1.25, 1.0, Math.PI - 0.2, '#2fa36b', ['#7ccf4a', '#e8413c', '#f5e6c8']);
  marktstand(b, 1.25, 1.0, Math.PI + 0.2, '#f2a33a', ['#f5e6c8', '#c58a4a', '#ffd23d']);
  // Brunnen in der Mitte: Stufe, Becken, Schale – das Wasser springt
  b.mit(0, BODEN, 0, 0, () => {
    b.teil(zylinder(0.74, 0.78, 0.08, 16), F.steinDunkel, 0, 0.04, 0);
    b.teil(zylinder(0.58, 0.62, 0.26, 16), F.stein, 0, 0.2, 0);
    b.teil(torus(0.57, 0.04), '#d8d0c2', 0, 0.33, 0, { rx: Math.PI / 2 });
    b.teil(scheibe(0.53, 16), F.wasser, 0, 0.3, 0, { glanz: true, keinSchatten: true });
    b.teil(zylinder(0.09, 0.13, 0.5, 8), '#d8d0c2', 0, 0.55, 0);
    b.teil(zylinder(0.3, 0.1, 0.1, 12), '#d8d0c2', 0, 0.83, 0);
    b.teil(scheibe(0.27, 12), F.wasser, 0, 0.885, 0, { glanz: true, keinSchatten: true });
    b.teil(zylinder(0.05, 0.07, 0.16, 8), '#d8d0c2', 0, 0.95, 0);
    fontaene(b, 0, 1.02, 0, 0.3);
    for (let k = 0; k < 4; k++) b.mit(0, 0, 0, (k * Math.PI) / 2 + 0.4, () => b.teil(zylinder(0.012, 0.022, 0.56, 4), F.wasser, 0, 0.58, 0.36, { rx: -0.27, glanz: true, keinSchatten: true }));
  });
  // Bratwurst-Grill zwischen den hinteren Ständen (von hier steigt der Rauch auf)
  b.mit(0, BODEN, -1.3, 0, () => {
    for (const [px, pz] of [[-0.2, -0.12], [0.2, -0.12], [-0.2, 0.12], [0.2, 0.12]] as const) b.teil(quader(0.03, 0.4, 0.03), F.schwarz, px, 0.2, pz);
    b.teil(kasten(0.5, 0.14, 0.32, 0.03), F.schwarz, 0, 0.45, 0);
    b.teil(quader(0.44, 0.02, 0.26), '#ff7a3a', 0, 0.525, 0, { leuchten: '#ff5a1a', keinSchatten: true });
    for (let i = 0; i < 4; i++) b.teil(zylinder(0.022, 0.022, 0.2, 5), '#a8703a', -0.15 + i * 0.1, 0.55, 0, { rx: Math.PI / 2 });
    b.teil(zylinder(0.04, 0.04, 0.6, 6), F.schwarz, 0.2, 0.8, -0.12);
    b.teil(kegel(0.08, 0.07, 6), F.schwarz, 0.2, 1.13, -0.12);
  });
  // Wimpelketten über beiden Standreihen, Luftballons, Blumeneimer, Käselaibe, Säcke, Tauben und ein Hund
  kette(b, [-0.7, BODEN + 1.32, -1.0], [0.7, BODEN + 1.32, -1.0], 9, 'wimpel', 0.14);
  kette(b, [-0.8, BODEN + 1.32, 1.02], [0.8, BODEN + 1.32, 1.02], 10, 'wimpel', 0.16);
  wippend(b, 1.78, BODEN + 1.0, 1.25, (u) => {
    for (const [dx, dy, dz, c] of [[0, 0.5, 0, F.rot], [0.13, 0.4, 0.05, F.gelb], [-0.1, 0.38, -0.06, F.rot], [0.02, 0.33, 0.12, F.gelb]] as const) {
      u.teil(kugel(0.1, 8, 6), c, dx, dy, dz, { sy: 1.15, ...OS });
      u.teil(quader(0.006, dy - 0.08, 0.006), F.rot, dx * 0.5, (dy - 0.08) / 2, dz * 0.5, OS);
    }
  }, { hub: 0.04, tempo: 1.1, schaukel: 0.08 });
  b.teil(quader(0.03, 1.0, 0.03), F.holzDunkel, 1.78, BODEN + 0.5, 1.25);
  for (let i = 0; i < 3; i++) {
    const bx = -1.95 + i * 0.22;
    b.teil(zylinder(0.08, 0.065, 0.16, 8), F.metall, bx, BODEN + 0.08, 1.62 + (i % 2) * 0.1);
    b.teil(ikosaeder(0.09, 0), F.gruenHell, bx, BODEN + 0.2, 1.62 + (i % 2) * 0.1, { flach: true });
    for (let k = 0; k < 4; k++) b.teil(kugel(0.035, 5, 3), F.blumen[(i + k) % F.blumen.length]!, bx + Math.cos(k * 1.6) * 0.06, BODEN + 0.27, 1.62 + (i % 2) * 0.1 + Math.sin(k * 1.6) * 0.06);
  }
  for (let i = 0; i < 3; i++) b.teil(zylinder(0.11 - i * 0.015, 0.11 - i * 0.015, 0.07, 10), '#ffd23d', 1.95, BODEN + 0.035 + i * 0.07, 0.62);
  for (const [sx, sz] of [[-2.0, -0.6], [-1.85, -0.42]] as const) b.teil(kugel(0.13, 7, 5), '#f5e6c8', sx, BODEN + 0.12, sz, { sy: 1.1 });
  vogel(b, -0.55, BODEN + 0.03, 0.75, 4);
  hund(b, 0.55, BODEN + 0.03, -0.8, 2.6);
  laterne(b, -2.0, 0);
  laterne(b, 2.0, 0);
  kiste(b, 0.1, -1.95);
  kiste(b, 0.4, -1.95, 1, BODEN, '#e8413c');
  // Handkarren
  b.mit(-0.2, BODEN, 1.85, 0.4, () => {
    b.teil(kasten(0.6, 0.16, 0.36, 0.02), F.holz, 0, 0.3, 0);
    for (const s of [-1, 1]) b.teil(zylinder(0.15, 0.15, 0.04, 12), F.holzDunkel, 0, 0.17, s * 0.2, { rx: Math.PI / 2 });
    b.teil(quader(0.5, 0.03, 0.03), F.holzDunkel, 0.5, 0.33, 0.1);
    for (let i = 0; i < 5; i++) b.teil(kugel(0.06, 6, 4), '#7ccf4a', -0.2 + i * 0.1, 0.42, 0);
  });
  void rnd;
  return { rauch: [new THREE.Vector3(0, BODEN + 1.2, -1.1)], hoehe: BODEN + 2.0 };
};

const corpshaus: Bauer = (b, _g, rnd) => {
  grundstueck(b);
  const weiss = '#f7f1e3';
  const balken = F.holzDunkel;
  const dach = '#6b4a3a';
  const laden = '#2f5d3a';
  const rauch: THREE.Vector3[] = [];
  b.mit(0, 0, -0.5, 0, () => {
    // Erdgeschoss
    wand(b, 3.2, 1.05, 2.2, '#e9dcc4', { gesims: balken });
    for (const fx of [-1.15, -0.6, 0.6, 1.15]) fenster(b, fx, BODEN + 0.58, 1.1, 0, { w: 0.34, h: 0.5, laden });
    for (const s of [-1, 1]) fenster(b, s * 1.6, BODEN + 0.58, 0, (s * Math.PI) / 2, { laden });
    tuer(b, 0, 1.1, 0, laden, { lampen: true });
    // Obergeschoss (vorkragend) mit Fachwerk
    const y1 = BODEN + 1.05;
    b.teil(kasten(3.4, 1.0, 2.4, 0.03), weiss, 0, y1 + 0.5, 0);
    for (const yy of [y1 + 0.04, y1 + 0.97]) b.teil(kasten(3.44, 0.08, 2.44, 0.01), balken, 0, yy, 0);
    for (const s of [-1, 1]) {
      const zf = s * 1.205;
      for (let i = 0; i <= 6; i++) b.teil(quader(0.07, 1.0, 0.03), balken, -1.7 + i * (3.4 / 6), y1 + 0.5, zf);
      for (let i = 0; i < 6; i++) if (i % 2 === 0) b.teil(quader(0.06, 0.62, 0.025), balken, -1.7 + (i + 0.5) * (3.4 / 6), y1 + 0.5, zf, { rz: (i % 4 ? 1 : -1) * 0.75 });
      for (let i = 0; i <= 4; i++) b.teil(quader(0.03, 1.0, 0.07), balken, s * 1.705, y1 + 0.5, -1.2 + i * 0.6);
    }
    for (const fx of [-1.13, 1.13]) fenster(b, fx, y1 + 0.5, 1.22, 0, { w: 0.34, h: 0.46, laden, kasten: true });
    fenster(b, 0, y1 + 0.5, 1.22, 0, { w: 0.34, h: 0.46, kasten: true, licht: true });
    for (const fx of [-0.57, 0.57]) fenster(b, fx, y1 + 0.5, -1.22, Math.PI, { w: 0.3, h: 0.46 });
    satteldach(b, 3.4, 2.4, 1.45, y1 + 1.0, dach, { giebelFarbe: weiss });
    for (const s of [-1, 1]) {
      b.teil(quader(0.04, 1.2, 0.07), balken, s * 1.69, y1 + 1.55, 0, { ry: Math.PI / 2 });
      b.teil(quader(0.04, 0.05, 2.2), balken, s * 1.69, y1 + 1.4, 0);
    }
    gaube(b, 0, y1 + 1.05, 0.72, weiss, dach);
    rauch.push(schornstein(b, -1.0, y1 + 1.3, -0.4));
    // E270: Regenrinne, Wirtshausschild am Ausleger, Wappen mit gekreuzten Schlägern am Giebel, Wein an der Wand, Spatz
    regenrinne(b, 3.7, y1 + 0.97, 1.42, -1.62, 1.22);
    b.teil(quader(0.03, 0.03, 0.5), F.dunkel, 1.5, y1 + 0.86, 1.45);
    b.teil(quader(0.02, 0.02, 0.4), F.dunkel, 1.5, y1 + 0.72, 1.36, { rx: 0.7 });
    pendelnd(b, 1.5, y1 + 0.84, 1.55, (u) => {
      u.teil(quader(0.012, 0.08, 0.012), F.dunkel, 0, -0.04, 0, OS);
      u.teil(quader(0.03, 0.3, 0.3), laden, 0, -0.23, 0, OS);
      u.teil(giebel(0.3, 0.12, 0.03), laden, 0, -0.38, 0, { ry: Math.PI / 2, rx: Math.PI, ...OS });
      u.teil(zylinder(0.08, 0.08, 0.04, 10), F.gold, 0, -0.22, 0, { rz: Math.PI / 2, metall: true, ...OS });
    }, { winkel: 0.15, tempo: 1.3 });
    b.mit(1.74, y1 + 1.5, 0, Math.PI / 2, () => {
      for (const [i, f] of [[0, laden], [1, weiss], [2, F.holz]] as const) b.teil(quader(0.3, 0.1, 0.02), f, 0, 0.1 - i * 0.1, 0.01);
      b.teil(giebel(0.3, 0.12, 0.02), F.holz, 0, -0.15, 0.01, { rz: Math.PI });
      for (const s of [-1, 1]) b.teil(quader(0.025, 0.7, 0.015), F.metall, 0, 0, 0, { rz: s * 0.8 });
    });
    efeu(b, -1.61, BODEN + 0.1, 0.55, 1.0, rnd, -Math.PI / 2);
    efeu(b, -1.61, BODEN + 0.1, -0.5, 0.9, rnd, -Math.PI / 2);
  });
  // Lichterkette über dem Biergarten, Bierfass auf dem Bock, Fässer, Hund am Tisch
  b.teil(quader(0.04, 1.3, 0.04), F.holzDunkel, 2.12, BODEN + 0.65, 2.05);
  kette(b, [1.6, BODEN + 1.25, 0.75], [2.12, BODEN + 1.3, 2.05], 6, 'licht', 0.12);
  kette(b, [2.12, BODEN + 1.3, 2.05], [0.6, BODEN + 1.3, 1.95], 7, 'licht', 0.14);
  b.licht(1.5, BODEN + 1.15, 1.6, 1.8);
  b.mit(2.05, BODEN, 0.85, 0, () => {
    for (const s of [-1, 1]) b.teil(quader(0.26, 0.2, 0.04), F.holzDunkel, 0, 0.1, s * 0.14);
    b.teil(zylinder(0.16, 0.16, 0.4, 10), F.holz, 0, 0.34, 0, { rx: Math.PI / 2, sx: 1.08 });
    for (const s of [-1, 1]) b.teil(zylinder(0.172, 0.172, 0.03, 10), F.holzDunkel, 0, 0.34, s * 0.13, { rx: Math.PI / 2 });
    b.teil(quader(0.03, 0.05, 0.08), F.gold, 0, 0.26, 0.23, { metall: true });
  });
  for (const [fx, fz, s] of [[-2.05, 0.3, 1], [-2.0, -0.05, 0.85]] as const) {
    b.teil(zylinder(0.15 * s, 0.13 * s, 0.34 * s, 10), F.holz, fx, BODEN + 0.17 * s, fz);
    for (const yy of [0.07, 0.27]) b.teil(zylinder(0.155 * s, 0.155 * s, 0.03, 10), F.holzDunkel, fx, BODEN + yy * s, fz);
  }
  hund(b, 0.75, BODEN + 0.02, 1.32, 0.4, '#8a5a32');
  fahrrad(b, -2.08, -0.95, Math.PI / 2, laden);
  tupfer(b, 0, -1.95, 3, 0.25, 8, rnd);
  // Fahnenmast + Biergarten
  b.teil(zylinder(0.025, 0.03, 2.8, 6), '#dddddd', -1.95, BODEN + 1.4, 1.6);
  b.teil(kugel(0.05, 8, 6), F.gold, -1.95, BODEN + 2.82, 1.6, { metall: true });
  fahne(b, -1.95, BODEN + 2.72, 1.6, 0.6, 0.36, ['#2f5d3a', '#ffffff', '#c8a84a']);
  b.mit(1.35, BODEN, 1.45, 0, () => {
    b.teil(kasten(0.9, 0.04, 0.4, 0.01), F.holz, 0, 0.36, 0);
    for (const s of [-1, 1]) b.teil(quader(0.04, 0.34, 0.3), F.holzDunkel, s * 0.38, 0.17, 0);
    for (const s of [-1, 1]) b.teil(kasten(0.9, 0.04, 0.16, 0.01), F.holz, 0, 0.22, s * 0.36);
    for (let i = 0; i < 3; i++) b.teil(zylinder(0.035, 0.03, 0.1, 8), '#f2c14e', -0.25 + i * 0.25, 0.43, 0.05, { glanz: true });
  });
  laterne(b, 0.6, 1.95);
  baum(b, 1.85, -1.85, 0.8, rnd);
  return { rauch, hoehe: BODEN + 4.2 };
};

const bank: Bauer = (b, _g, rnd) => {
  grundstueck(b);
  const wf = '#f7f4ee';
  const dach = '#2fa36b';
  b.mit(0, 0, -0.4, 0, () => {
    wand(b, 3.2, 1.85, 2.0, wf, { sockel: '#b8b2a6' });
    for (const s of [-1, 1]) for (const fz of [-0.45, 0.45]) fenster(b, s * 1.6, BODEN + 0.95, fz, (s * Math.PI) / 2, { w: 0.34, h: 0.7, gitter: true, sprossen: false });
    for (const fx of [-1.0, -0.33, 0.33, 1.0]) fenster(b, fx, BODEN + 0.95, -1.0, Math.PI, { w: 0.34, h: 0.7, gitter: true, sprossen: false });
    b.mit(0, 0, 1.0, 0, () => {
      for (let i = 0; i < 3; i++) b.teil(kasten(3.0 - i * 0.12, 0.08, 0.95 - i * 0.18, 0.02), F.stein, 0, BODEN + 0.04 + i * 0.08, 0.4 - i * 0.09);
      for (const sx of [-1.25, -0.75, -0.25, 0.25, 0.75, 1.25]) saeule(b, sx, 0.62, 1.7, BODEN + 0.24);
      b.teil(kasten(3.0, 0.24, 0.9, 0.02), '#ece6da', 0, BODEN + 2.06, 0.32);
      tafel(b, 'BANK', 0, BODEN + 2.06, 0.78, 0, 0.9, 0.17, { grund: '#2a6b4c', schrift: '#f2c14e' });
      b.teil(giebel(3.1, 0.65, 0.85), dach, 0, BODEN + 2.18, 0.32, { name: 'dach' });
      b.teil(giebel(2.6, 0.48, 0.02), '#ece6da', 0, BODEN + 2.22, 0.76);
      b.teil(zylinder(0.18, 0.18, 0.05, 24), F.gold, 0, BODEN + 2.42, 0.78, { rx: Math.PI / 2, metall: true });
      b.teil(quader(0.04, 0.2, 0.02), '#c8962a', 0, BODEN + 2.42, 0.81, { metall: true });
    });
    tuer(b, 0, 1.0, 0, '#2b5d3a', { w: 0.6, h: 1.05, lampen: true });
    satteldach(b, 3.2, 2.0, 0.6, BODEN + 1.85, dach, { giebelFarbe: wf });
    schornstein(b, 0.9, BODEN + 2.05, 0, 0.5, '#b8b2a6');
    b.mit(0, 0, 0, Math.PI, () => regenrinne(b, 3.5, BODEN + 1.82, 1.22, 1.52, 1.02));
    // E270: Goldmünze dreht sich über dem Giebel, Fahnen an den Ecken, Kamera schwenkt, Absperrpfosten mit rotem Seil
    b.teil(quader(0.14, 0.16, 0.14), '#ece6da', 0, BODEN + 2.9, 1.32);
    drehend(b, 0, BODEN + 3.2, 1.32, (u) => {
      u.teil(zylinder(0.2, 0.2, 0.05, 16), F.gold, 0, 0, 0, { rx: Math.PI / 2, metall: true, ...OS });
      for (const s of [-1, 1]) {
        u.teil(torus(0.15, 0.02), F.gold, 0, 0, s * 0.02, { metall: true, ...OS });
        u.teil(quader(0.04, 0.18, 0.02), F.gold, 0.02, 0, s * 0.03, { metall: true, ...OS });
        for (const yy of [-0.03, 0.04]) u.teil(quader(0.14, 0.03, 0.02), F.gold, -0.01, yy, s * 0.03, { metall: true, ...OS });
      }
    }, { achse: 'y', tempo: 1.1 });
    for (const s of [-1, 1]) {
      b.teil(zylinder(0.018, 0.022, 0.95, 5), F.metall, s * 1.42, BODEN + 2.65, 1.7);
      fahne(b, s * 1.42, BODEN + 3.1, 1.7, 0.42, 0.26, [dach], s > 0 ? 0 : Math.PI);
      for (const pz of [1.12, 1.44]) {
        b.teil(zylinder(0.022, 0.03, 0.34, 6), F.gold, s * 0.5, BODEN + 0.41, pz, { metall: true });
        b.teil(kugel(0.035, 6, 4), F.gold, s * 0.5, BODEN + 0.6, pz, { metall: true });
      }
      b.teil(quader(0.025, 0.025, 0.32), F.rot, s * 0.5, BODEN + 0.5, 1.28);
    }
    pendelnd(b, 1.38, BODEN + 1.9, 1.78, (u) => {
      u.teil(quader(0.07, 0.07, 0.16), F.dunkel, 0, -0.05, 0.05, { rx: 0.3, ...OS });
      u.teil(quader(0.03, 0.06, 0.03), F.dunkel, 0, -0.01, 0, OS);
    }, { achse: 'y', winkel: 0.9, tempo: 0.5 });
  });
  // Geldautomat unter einem Dächlein, Sparschwein auf dem Sockel (die Münze tanzt darüber), Kübel an der Treppe
  b.mit(2.02, BODEN, 0.7, -0.5, () => {
    b.teil(kasten(0.46, 0.95, 0.34, 0.03), wf, 0, 0.475, 0);
    b.teil(quader(0.56, 0.06, 0.5), '#2b5d3a', 0, 1.0, 0.08);
    b.teil(quader(0.3, 0.22, 0.02), '#0f1720', 0, 0.66, 0.172, { leuchten: '#3b9fe8' });
    b.teil(quader(0.24, 0.1, 0.05), F.metall, 0, 0.44, 0.19, { rx: 0.5 });
    b.teil(quader(0.2, 0.025, 0.02), F.schwarz, 0, 0.32, 0.172);
    b.teil(quader(0.46, 0.1, 0.02), '#2b5d3a', 0, 0.88, 0.172);
    b.licht(0, 0.7, 0.35, 1.2);
    blinklicht(b, 0.16, 0.5, 0.18, '#7dff9a', '#2fd45a', 0.018);
  });
  b.mit(-2.0, BODEN, 0.5, 0.6, () => {
    b.teil(kasten(0.36, 0.3, 0.3, 0.03), F.stein, 0, 0.15, 0);
    b.teil(kugel(0.14, 8, 6), '#f29bb0', 0, 0.45, 0, { sx: 1.3 });
    b.teil(zylinder(0.05, 0.05, 0.05, 8), '#f29bb0', 0.2, 0.44, 0, { rz: Math.PI / 2 });
    for (const q of [-1, 1]) {
      b.teil(kegel(0.035, 0.07, 4), '#f29bb0', 0.1, 0.59, q * 0.07);
      for (const p of [-1, 1]) b.teil(quader(0.045, 0.06, 0.045), '#f29bb0', p * 0.09, 0.32, q * 0.07);
    }
    b.teil(quader(0.09, 0.012, 0.02), F.schwarz, -0.02, 0.59, 0);
    wippend(b, -0.02, 0.72, 0, (u) => u.teil(zylinder(0.06, 0.06, 0.015, 10), F.gold, 0, 0, 0, { rx: Math.PI / 2, metall: true, ...OS }), { hub: 0.05, tempo: 2.2, dreh: 2 });
  });
  kuebel(b, -1.72, 0.95, 'stamm', 0.9);
  kuebel(b, 1.6, 1.3, 'stamm', 0.9);
  hecke(b, -1.6, -2.0, 1.4, 0);
  hecke(b, 1.6, -2.0, 1.4, 0);
  busch(b, -1.9, 1.85, 0.9, rnd);
  busch(b, 1.9, 1.85, 0.9, rnd);
  laterne(b, -1.9, 1.2);
  return { rauch: [new THREE.Vector3(0.9, BODEN + 2.6, -0.4)], hoehe: BODEN + 3.4 };
};

const boerse: Bauer = (b, _g, rnd) => {
  grundstueck(b);
  const wf = '#dfe5ea';
  b.mit(0, 0, -0.35, 0, () => {
    wand(b, 3.0, 3.2, 2.4, wf, { sockel: '#6f7782', gesims: '#c4ccd6' });
    for (let s = 0; s < 3; s++) b.teil(kasten(3.04, 0.06, 2.44, 0.01), '#c4ccd6', 0, BODEN + 1.05 + s * 1.0, 0);
    for (const fy of [1.55, 2.55])
      for (const fx of [-1.1, -0.55, 0, 0.55, 1.1]) fenster(b, fx, BODEN + fy, 1.2, 0, { w: 0.34, h: 0.6, sprossen: false, licht: (fx + fy) % 1.1 < 0.2 });
    for (const fy of [0.55, 1.55, 2.55]) for (const s of [-1, 1]) for (const fz of [-0.6, 0, 0.6]) fenster(b, s * 1.5, BODEN + fy, fz, (s * Math.PI) / 2, { w: 0.3, h: 0.6, sprossen: false });
    for (const fy of [0.55, 1.55, 2.55]) for (const fx of [-1.0, 0, 1.0]) fenster(b, fx, BODEN + fy, -1.2, Math.PI, { w: 0.36, h: 0.6, sprossen: false });
    for (const fx of [-1.36, -0.82, 0.82, 1.36]) b.teil(quader(0.1, 3.0, 0.06), '#c4ccd6', fx, BODEN + 1.6, 1.22);
    tuer(b, 0, 1.2, 0, F.dunkel, { glas: true, w: 0.8, h: 0.85, stufen: 2 });
    tafel(b, '▲ 2,4 %   DAX   ▼ 0,3 %', 0, BODEN + 1.08, 1.24, 0, 1.6, 0.18, { grund: '#11161f', schrift: '#4ef08a', rahmen: '#4a5563' });
    tafel(b, 'BÖRSE', 0, BODEN + 3.0, 1.24, 0, 1.0, 0.2, { grund: '#33467a' });
    b.teil(kasten(3.1, 0.25, 2.5, 0.03), '#c4ccd6', 0, BODEN + 3.3, 0, { name: 'dach' });
    b.teil(kasten(1.2, 0.4, 0.9, 0.04), '#9aa4b1', 0.5, BODEN + 3.6, -0.4);
    b.teil(zylinder(0.02, 0.02, 1.0, 6), '#888888', -1.0, BODEN + 3.9, -0.6);
    blinklicht(b, -1.0, BODEN + 4.42, -0.6);
    // E270: Anzeigetafel auf dem Dach – grüne Balken steigen, rote fallen; Schüssel schwenkt, Lüfter dreht, Glocke am Eingang
    b.teil(kasten(1.7, 0.85, 0.08, 0.03), '#11161f', -0.55, BODEN + 3.95, 0.95);
    for (const s of [-1, 1]) b.teil(quader(0.05, 0.3, 0.05), '#4a5563', -0.55 + s * 0.7, BODEN + 3.5, 0.9);
    for (let i = 0; i < 5; i++) b.teil(quader(1.56, 0.006, 0.01), '#4a5563', -0.55, BODEN + 3.66 + i * 0.14, 0.995);
    for (const [farbe, glut, ph] of [['#4ef08a', '#2fd45a', 0], ['#ff6b5e', '#ff3b2f', 1]] as const)
      b.lebendig(-0.55, BODEN + 3.6, 1.0, (u) => {
        for (let i = 0; i < 4; i++) u.teil(quader(0.13, 0.22 + ((i * 3 + ph * 2) % 4) * 0.1, 0.02), farbe, -0.62 + (i * 2 + ph) * 0.18, (0.22 + ((i * 3 + ph * 2) % 4) * 0.1) / 2, 0, { leuchten: glut, ...OS });
      }, (obj, zeit) => void (obj.scale.y = 0.75 + 0.3 * Math.sin(zeit * 1.3 + ph * 2.4) + 0.12 * Math.sin(zeit * 3.7)));
    b.teil(zylinder(0.02, 0.02, 0.3, 5), F.metall, 1.15, BODEN + 3.55, 0.5);
    pendelnd(b, 1.15, BODEN + 3.72, 0.5, (u) => {
      u.teil(zylinder(0.26, 0.07, 0.1, 10), wf, 0, 0.05, 0.1, { rx: 1.0, ...OS });
      u.teil(zylinder(0.012, 0.012, 0.22, 4), wf, 0, 0.12, 0.2, { rx: 1.0, ...OS });
    }, { achse: 'y', winkel: 1.1, tempo: 0.3 });
    b.teil(zylinder(0.24, 0.24, 0.03, 10), '#6f7782', 0.5, BODEN + 3.81, -0.4);
    drehend(b, 0.5, BODEN + 3.84, -0.4, (u) => {
      for (let i = 0; i < 4; i++) u.teil(quader(0.2, 0.012, 0.07), F.dunkel, Math.cos((i * Math.PI) / 2) * 0.11, 0, -Math.sin((i * Math.PI) / 2) * 0.11, { ry: (i * Math.PI) / 2, ...OS });
    }, { achse: 'y', tempo: 6 });
    b.teil(quader(0.03, 0.03, 0.16), F.dunkel, 0.66, BODEN + 1.0, 1.28);
    pendelnd(b, 0.66, BODEN + 0.98, 1.34, (u) => {
      u.teil(kegel(0.08, 0.14, 8), F.gold, 0, -0.09, 0, { metall: true, ...OS });
      u.teil(kugel(0.025, 5, 3), F.gold, 0, -0.18, 0, { metall: true, ...OS });
    }, { achse: 'z', winkel: 0.35, tempo: 2.6 });
  });
  for (const sx of [-1.7, 1.7]) {
    b.teil(zylinder(0.02, 0.025, 2.2, 6), '#dddddd', sx, BODEN + 1.1, 1.85);
    fahne(b, sx, BODEN + 2.19, 1.85, 0.45, 0.28, [sx < 0 ? '#33467a' : '#2fa36b']);
  }
  // Bulle aus Bronze auf dem Sockel, Zeitungsständer, Kübel am Eingang
  b.mit(-1.85, BODEN, 0.75, 0.9, () => {
    b.teil(kasten(0.7, 0.2, 0.36, 0.03), '#6f7782', 0, 0.1, 0);
    const bronze = '#b58a3c';
    for (const [bx, bz] of [[-0.18, -0.07], [-0.18, 0.07], [0.16, -0.07], [0.16, 0.07]] as const) b.teil(quader(0.06, 0.18, 0.06), bronze, bx, 0.29, bz, { metall: true });
    b.teil(kasten(0.5, 0.22, 0.22, 0.08), bronze, 0, 0.47, 0, { metall: true });
    b.teil(kugel(0.13, 8, 6), bronze, 0.18, 0.55, 0, { metall: true });
    b.teil(kasten(0.2, 0.16, 0.17, 0.05), bronze, 0.33, 0.44, 0, { metall: true, rz: -0.5 });
    for (const q of [-1, 1]) b.teil(kegel(0.03, 0.14, 5), F.gold, 0.32, 0.6, q * 0.11, { rx: q * 0.7, metall: true });
    b.teil(zylinder(0.012, 0.02, 0.2, 4), bronze, -0.27, 0.52, 0, { rz: 0.9, metall: true });
  });
  b.mit(1.2, BODEN, 1.45, -0.3, () => {
    b.teil(quader(0.4, 0.5, 0.2), F.dunkel, 0, 0.25, 0);
    for (let i = 0; i < 3; i++) b.teil(quader(0.34, 0.1, 0.03), F.hell, 0, 0.12 + i * 0.15, 0.1, { rx: -0.3 });
    b.teil(quader(0.44, 0.04, 0.26), '#6f7782', 0, 0.52, 0.01);
  });
  for (const s of [-1, 1]) kuebel(b, s * 0.78, 1.02, 'kugel', 0.85);
  busch(b, -1.0, 1.9, 0.8, rnd);
  busch(b, 1.0, 1.9, 0.8, rnd);
  return { rauch: [new THREE.Vector3(0.5, BODEN + 3.9, -0.75)], hoehe: BODEN + 4.6 };
};

const einkaufsladen: Bauer = (b, _g, rnd) => {
  grundstueck(b);
  const wf = '#f2e2d0';
  const dach = '#2f8f8f';
  b.mit(0, 0, -0.55, 0, () => {
    wand(b, 3.2, 1.5, 2.0, wf, { sockel: '#a5533a' });
    for (const sx of [-1, 1]) {
      b.teil(kasten(1.0, 0.85, 0.06, 0.02), F.dunkel, sx * 0.95, BODEN + 0.7, 1.0);
      b.teil(quader(0.92, 0.77, 0.02), F.glas, sx * 0.95, BODEN + 0.7, 1.035, { glanz: true });
      for (let i = 0; i < 4; i++) b.teil(kasten(0.14, 0.1, 0.1, 0.01), ['#e8413c', '#ffc23d', '#7ccf4a', '#f28c28'][i]!, sx * 0.95 - 0.3 + i * 0.2, BODEN + 0.35, 0.9);
    }
    tuer(b, 0, 1.0, 0, F.dunkel, { glas: true, w: 0.5 });
    // gestreifte Markise
    for (let i = 0; i < 12; i++) b.teil(kasten(0.27, 0.04, 0.62, 0.01), i % 2 ? '#2f8f8f' : '#ffffff', -1.48 + i * 0.27, BODEN + 1.32, 1.25, { rx: 0.35 });
    b.teil(quader(3.25, 0.1, 0.02), '#2f8f8f', 0, BODEN + 1.17, 1.54);
    tafel(b, 'LADEN', 0, BODEN + 1.62, 1.02, 0, 1.2, 0.22, { grund: '#2f8f8f' });
    satteldach(b, 3.2, 2.0, 0.75, BODEN + 1.5, dach, { giebelFarbe: wf });
    schornstein(b, 1.0, BODEN + 1.9, -0.25, 0.42, '#a5533a');
    regenrinne(b, 3.5, BODEN + 1.47, 1.22, -1.52, 1.02);
    // E270: Obst-Auslagen vor den Schaufenstern, „Offen“-Schild pendelt, Kaugummiautomat, Spatz auf dem First
    const obst = ['#e8413c', '#ffc23d', '#7ccf4a', '#f28c28'];
    for (const sx of [-1, 1])
      b.mit(sx * 0.98, BODEN, 1.3, 0, () => {
        for (const s of [-1, 1]) b.teil(quader(0.04, 0.42, 0.3), F.holz, s * 0.43, 0.21, 0);
        for (let r = 0; r < 2; r++) {
          b.teil(quader(0.86, 0.05, 0.2), '#c58a4a', 0, 0.2 + r * 0.2, 0.06 - r * 0.12, { rx: 0.3 });
          for (let i = 0; i < 8; i++) b.teil(kugel(0.048, 6, 4), obst[(Math.floor(i / 2) + r + (sx > 0 ? 2 : 0)) % 4]!, -0.36 + i * 0.103, 0.27 + r * 0.2, 0.06 - r * 0.12);
        }
      });
    pendelnd(b, 0, BODEN + 1.12, 1.52, (u) => {
      for (const s of [-1, 1]) u.teil(quader(0.008, 0.1, 0.008), dach, s * 0.12, -0.05, 0, OS);
      u.teil(quader(0.34, 0.14, 0.02), dach, 0, -0.17, 0, OS);
      u.teil(quader(0.24, 0.04, 0.025), F.weiss, 0, -0.17, 0, OS);
    }, { achse: 'x', winkel: 0.2, tempo: 1.6 });
    b.teil(zylinder(0.02, 0.03, 0.5, 5), F.metall, 1.5, BODEN + 0.25, 1.12);
    b.teil(quader(0.14, 0.14, 0.14), F.rot, 1.5, BODEN + 0.55, 1.12);
    b.teil(kugel(0.1, 8, 6), F.glas, 1.5, BODEN + 0.7, 1.12, { glanz: true });
  });
  // Aufsteller, Windrädchen im Blumeneimer, Getränkekisten, Fahrrad, Katze vor der Tür
  b.mit(0.62, BODEN, 1.38, 0.2, () => {
    for (const s of [-1, 1]) {
      b.teil(quader(0.3, 0.44, 0.02), F.dunkel, 0, 0.22, s * 0.07, { rx: s * -0.16 });
      for (let i = 0; i < 3; i++) b.teil(quader(0.2 - i * 0.04, 0.02, 0.01), F.hell, 0, 0.32 - i * 0.08, s * (0.085 + (0.32 - i * 0.08 - 0.22) * -0.16) + s * 0.004, { rx: s * -0.16 });
    }
  });
  b.teil(zylinder(0.08, 0.065, 0.16, 8), F.metall, -0.82, BODEN + 0.08, 1.25);
  b.teil(ikosaeder(0.09, 0), F.gruenHell, -0.82, BODEN + 0.2, 1.25, { flach: true });
  b.teil(quader(0.012, 0.42, 0.012), F.holzDunkel, -0.82, BODEN + 0.37, 1.25);
  drehend(b, -0.82, BODEN + 0.58, 1.27, (u) => {
    for (let i = 0; i < 4; i++) u.teil(giebel(0.1, 0.13, 0.008), i % 2 ? F.rot : F.gelb, 0, 0, 0, { rz: (i * Math.PI) / 2, ...OS });
  }, { achse: 'z', tempo: 4 });
  for (let i = 0; i < 3; i++) {
    b.teil(quader(0.3, 0.2, 0.22), [F.gelb, F.rot, '#7ccf4a'][i]!, 2.02, BODEN + 0.1 + i * 0.2, -0.4 + i * 0.02);
    for (let k = 0; k < 6; k++) b.teil(zylinder(0.025, 0.025, 0.05, 5), F.dunkel, 2.02 - 0.09 + (k % 3) * 0.09, BODEN + 0.22 + i * 0.2, -0.45 + i * 0.02 + Math.floor(k / 3) * 0.1);
  }
  fahrrad(b, -2.05, -0.5, Math.PI / 2, dach, BODEN, true);
  katze(b, 0.3, BODEN + 0.02, 1.2, -0.9, F.hell);
  kiste(b, -1.6, 1.4, 1, BODEN, '#e8413c');
  kiste(b, -1.25, 1.45, 1, BODEN, '#7ccf4a');
  kiste(b, -1.45, 1.75, 1, BODEN, '#ffc23d');
  // Einkaufswagen
  b.mit(1.4, BODEN, 1.6, -0.5, () => {
    b.teil(kasten(0.4, 0.25, 0.28, 0.02), '#b0b8c4', 0, 0.38, 0, { metall: true, transparent: 0.85 });
    b.teil(quader(0.03, 0.03, 0.32), '#e8413c', -0.25, 0.55, 0);
    for (const [wx, wz] of [[-0.15, -0.12], [0.15, -0.12], [-0.15, 0.12], [0.15, 0.12]] as const) b.teil(kugel(0.04, 6, 4), '#222222', wx, 0.05, wz);
    for (const [wx, wz] of [[-0.15, -0.12], [0.15, -0.12], [-0.15, 0.12], [0.15, 0.12]] as const) b.teil(quader(0.015, 0.22, 0.015), '#b0b8c4', wx, 0.16, wz);
  });
  baum(b, 1.85, -1.85, 0.75, rnd);
  busch(b, -1.9, -1.9, 1, rnd);
  return { rauch: [new THREE.Vector3(1.0, BODEN + 2.3, -0.8)], hoehe: BODEN + 3.0 };
};

/** Codehaus (E191): Werkstatt-Loft mit großer Glasfront, Bildschirm-Tafel mit Code und Antenne auf dem Flachdach */
const codehaus: Bauer = (b, _g, rnd) => {
  grundstueck(b);
  const wf = '#3d4657';
  const holz = '#c58a4a';
  b.mit(0, 0, -0.35, 0, () => {
    // Erdgeschoss: dunkle Wand, vorn fast ganz Glas (man sieht die Bildschirme leuchten)
    wand(b, 3.2, 1.5, 2.3, wf, { sockel: '#2a303c', gesims: holz });
    for (const fx of [-1.05, -0.35, 0.35, 1.05]) {
      if (Math.abs(fx) < 0.4 && fx > 0) continue; // Platz für die Tür
      fenster(b, fx, BODEN + 0.78, 1.15, 0, { w: 0.56, h: 0.9, sprossen: false, rahmen: '#2a303c', licht: fx < -1 });
    }
    tuer(b, 0.35, 1.15, 0, '#2a303c', { glas: true, w: 0.5, h: 0.95 });
    // Bildschirme hinter dem Glas
    for (const fx of [-1.05, -0.35]) b.teil(quader(0.34, 0.2, 0.02), '#0f1720', fx, BODEN + 0.72, 1.1, { leuchten: '#39d98a' });
    for (const s of [-1, 1]) for (const fz of [-0.55, 0.45]) fenster(b, s * 1.6, BODEN + 0.8, fz, (s * Math.PI) / 2, { w: 0.42, h: 0.6, sprossen: false, rahmen: '#2a303c' });
    fenster(b, -0.8, BODEN + 0.8, -1.15, Math.PI, { w: 0.42, h: 0.6, sprossen: false, rahmen: '#2a303c' });
    // Obergeschoss: Holzkasten, etwas zurückgesetzt und versetzt
    b.mit(-0.35, 1.5, -0.1, 0, () => {
      b.teil(kasten(2.3, 1.15, 1.9, 0.04), holz, 0, BODEN + 0.58, 0);
      for (let i = -5; i <= 5; i++) b.teil(quader(0.015, 1.1, 0.01), dunkler(holz, 0.1), i * 0.21, BODEN + 0.58, 0.955, { keinSchatten: true });
      b.teil(kasten(2.4, 0.1, 2.0, 0.02), '#2a303c', 0, BODEN + 1.2, 0, { name: 'dach' });
      fenster(b, -0.55, BODEN + 0.62, 0.95, 0, { w: 0.7, h: 0.55, sprossen: false, rahmen: '#2a303c', licht: true });
      fenster(b, 0.55, BODEN + 0.62, 0.95, 0, { w: 0.7, h: 0.55, sprossen: false, rahmen: '#2a303c' });
      fenster(b, -1.15, BODEN + 0.62, 0, -Math.PI / 2, { w: 0.5, h: 0.5, sprossen: false, rahmen: '#2a303c' });
      // Antenne mit rotem Licht und eine kleine Schüssel
      b.teil(zylinder(0.018, 0.018, 0.9, 6), '#9aa4b1', 0.85, BODEN + 1.7, -0.6);
      blinklicht(b, 0.85, BODEN + 2.17, -0.6);
      for (const yy of [1.75, 1.95]) b.teil(quader(0.22, 0.012, 0.012), '#9aa4b1', 0.85, BODEN + yy, -0.6);
      b.teil(zylinder(0.015, 0.015, 0.22, 6), '#9aa4b1', -0.7, BODEN + 1.32, -0.6);
      // E270: die Schüssel sucht den Himmel ab, Solarzellen, Klimagerät mit Lüfter, Abluftrohr
      pendelnd(b, -0.7, BODEN + 1.42, -0.6, (u) => u.teil(zylinder(0.2, 0.06, 0.08, 10), '#dfe5ea', 0, 0.02, 0.05, { rx: 0.7, ...OS }), { achse: 'y', winkel: 1.0, tempo: 0.35 });
      for (const px of [-0.55, 0.0]) {
        b.teil(quader(0.48, 0.03, 0.7), F.dunkel, px, BODEN + 1.36, 0.4, { rx: 0.25 });
        for (let i = 1; i < 3; i++) b.teil(quader(0.008, 0.005, 0.7), '#9aa4b1', px - 0.24 + i * 0.16, BODEN + 1.378, 0.4, { rx: 0.25 });
      }
      b.teil(quader(0.36, 0.22, 0.36), '#8a8f99', 0.78, BODEN + 1.36, 0.4);
      drehend(b, 0.78, BODEN + 1.48, 0.4, (u) => {
        for (let i = 0; i < 4; i++) u.teil(quader(0.14, 0.01, 0.05), '#2a303c', Math.cos((i * Math.PI) / 2) * 0.07, 0, -Math.sin((i * Math.PI) / 2) * 0.07, { ry: (i * Math.PI) / 2, ...OS });
      }, { achse: 'y', tempo: 7 });
      b.teil(zylinder(0.06, 0.06, 0.32, 6), '#9aa4b1', 0.15, BODEN + 1.4, -0.45);
      b.teil(kegel(0.1, 0.07, 6), '#9aa4b1', 0.15, BODEN + 1.6, -0.45);
    });
    // Lichterkette am Terrassengeländer, Sitzsack, die Katze des Hauses, Drohne über der Terrasse
    kette(b, [1.58, BODEN + 1.86, -1.1], [1.58, BODEN + 1.86, 1.1], 9, 'licht', 0.1);
    b.teil(kugel(0.2, 8, 6), F.rot, 1.1, BODEN + 1.67, -0.5, { sy: 0.65 });
    katze(b, 0.85, BODEN + 1.56, 0.85, 0.3, '#3a3530');
    wippend(b, 1.1, BODEN + 2.55, 0.2, (u) => {
      u.teil(kasten(0.2, 0.06, 0.12, 0.03), '#2a303c', 0, 0, 0, OS);
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
        u.teil(quader(0.16, 0.015, 0.02), '#2a303c', dx * 0.1, 0.01, dz * 0.08, { ry: dx * dz * -0.7, ...OS });
        u.teil(zylinder(0.07, 0.07, 0.008, 8), '#9aa4b1', dx * 0.16, 0.035, dz * 0.13, OS);
      }
    }, { hub: 0.12, tempo: 0.9, dreh: 0.4 });
    // Terrasse auf dem Erdgeschossdach (rechts) mit Geländer und Pflanzkübel
    b.teil(kasten(1.05, 0.05, 2.25, 0.01), '#8a8f99', 1.08, BODEN + 1.53, 0);
    for (const fz of [-1.1, 1.1]) b.teil(quader(1.0, 0.03, 0.03), '#2a303c', 1.08, BODEN + 1.85, fz);
    b.teil(quader(0.03, 0.03, 2.2), '#2a303c', 1.58, BODEN + 1.85, 0);
    for (const [px, pz] of [[1.58, -1.1], [1.58, 0], [1.58, 1.1], [0.6, 1.1], [0.6, -1.1]] as const) b.teil(quader(0.03, 0.32, 0.03), '#2a303c', px, BODEN + 1.7, pz);
    b.teil(kasten(0.3, 0.2, 0.3, 0.03), '#b8674a', 1.25, BODEN + 1.66, 0.75);
    b.teil(ikosaeder(0.2, 0), F.rasenDunkel, 1.25, BODEN + 1.9, 0.75, { flach: true });
    // Tafeln: Name über dem Eingang, daneben ein „Bildschirm“ mit Code
    tafel(b, 'CODEHAUS', -0.55, BODEN + 1.3, 1.17, 0, 1.3, 0.2, { grund: '#11161f', schrift: '#ffffff', rahmen: holz });
    tafel(b, '</>  git push', 1.0, BODEN + 1.02, 1.17, 0, 0.9, 0.16, { grund: '#11161f', schrift: '#4ef08a', rahmen: '#4a5563' });
    b.licht(-0.55, BODEN + 1.05, 1.4, 1.6);
  });
  // Fahrradständer mit Rad, Paketkiste
  b.mit(-1.55, BODEN, 1.55, 0.3, () => {
    for (const s of [-1, 1]) b.teil(zylinder(0.16, 0.16, 0.025, 14), '#222222', s * 0.24, 0.17, 0, { rx: Math.PI / 2 });
    b.teil(quader(0.5, 0.025, 0.025), '#e8413c', 0, 0.3, 0, { rz: 0.25 });
    b.teil(quader(0.025, 0.22, 0.025), '#e8413c', -0.12, 0.32, 0);
    b.teil(quader(0.14, 0.03, 0.06), '#222222', -0.12, 0.44, 0);
    b.teil(quader(0.025, 0.2, 0.025), '#9aa4b1', 0.22, 0.34, 0);
    b.teil(quader(0.03, 0.03, 0.26), '#9aa4b1', 0.22, 0.45, 0);
  });
  kiste(b, 1.55, 1.6, 0.9);
  busch(b, 1.9, -1.85, 0.9, rnd);
  baum(b, -1.9, -1.85, 0.7, rnd);
  // E270: Mähroboter zieht seine Bahn, Arbeitsplatz im Grünen mit Laptop, Roller, Weg zur Tür
  pendler(b, 1.9, BODEN + 0.01, -0.35, 2.0, (u) => {
    u.teil(kasten(0.3, 0.1, 0.22, 0.04), F.rot, 0, 0.09, 0, OS);
    u.teil(quader(0.12, 0.03, 0.16), F.schwarz, 0.02, 0.15, 0, OS);
    for (const s of [-1, 1]) u.teil(zylinder(0.05, 0.05, 0.03, 8), F.schwarz, -0.08, 0.05, s * 0.12, { rx: Math.PI / 2, ...OS });
  }, { tempo: 0.12, ry: Math.PI / 2 });
  sitzgruppe(b, -0.7, 1.45, 0.3, BODEN, '#2a303c');
  b.teil(quader(0.14, 0.01, 0.1), F.metall, -0.7, BODEN + 0.325, 1.45);
  b.teil(quader(0.14, 0.1, 0.01), '#0f1720', -0.7, BODEN + 0.37, 1.39, { rx: -0.25, leuchten: '#39d98a' });
  b.mit(1.12, BODEN, 1.7, 0.5, () => {
    for (const s of [-1, 1]) b.teil(zylinder(0.045, 0.045, 0.03, 8), F.schwarz, s * 0.16, 0.045, 0, { rx: Math.PI / 2 });
    b.teil(quader(0.3, 0.025, 0.07), F.metall, 0, 0.07, 0);
    b.teil(quader(0.02, 0.42, 0.02), F.metall, 0.16, 0.27, 0, { rz: 0.12 });
    b.teil(quader(0.02, 0.02, 0.2), F.schwarz, 0.14, 0.48, 0);
  });
  trittplatten(b, 0.35, 1.05, 0.35, 1.95, 4);
  return { rauch: [new THREE.Vector3(-0.2, BODEN + 3.0, -0.9)], hoehe: BODEN + 4.2 };
};

const MISCHER_ACHSE = new THREE.Vector3(-Math.sin(0.5), Math.cos(0.5), 0);

/** Baustelle für Gebäude, die noch nicht eröffnet sind */
const baustelle: Bauer = (b, _g, rnd) => {
  grundstueck(b, 'erde');
  // Bauzaun
  const innen = PLATZ / 2 - 0.42;
  for (const s of [-1, 1])
    for (let i = -3; i <= 3; i++) {
      if (s === 1 && Math.abs(i) <= 0) continue; // Einfahrt
      for (const [x, z, ry] of [[i * 0.58, s * innen, 0], [s * innen, i * 0.58, Math.PI / 2]] as const) {
        b.teil(quader(0.04, 0.5, 0.04), '#d0d0d0', x - (ry ? 0 : 0.27), BODEN + 0.25, z - (ry ? 0.27 : 0));
        b.teil(quader(0.56, 0.08, 0.02), i % 2 ? '#f2a33a' : '#ffffff', x, BODEN + 0.4, z, { ry });
        b.teil(quader(0.56, 0.08, 0.02), i % 2 ? '#ffffff' : '#f2a33a', x, BODEN + 0.28, z, { ry });
      }
    }
  b.mit(-0.1, 0, -0.3, 0, () => {
    b.teil(kasten(2.6, 0.16, 1.9, 0.02), '#b8b2a6', 0, BODEN + 0.08, 0);
    // Mauern, unterschiedlich hoch, aus Steinreihen
    for (let r = 0; r < 6; r++) {
      const y = BODEN + 0.22 + r * 0.14;
      const lang = 2.5 - r * 0.25;
      b.teil(kasten(lang, 0.12, 0.18, 0.015), r % 2 ? '#d98a5b' : '#cf7d4e', -1.25 + lang / 2, y, -0.86);
      if (r < 4) b.teil(kasten(0.18, 0.12, 1.7 - r * 0.2, 0.015), r % 2 ? '#d98a5b' : '#cf7d4e', -1.22, y, -0.85 + (1.7 - r * 0.2) / 2);
    }
    // Gerüst
    for (const [px, pz] of [[-1.4, 1.05], [0.1, 1.05], [1.4, 1.05], [1.4, -1.0], [1.4, 0.0]] as const) b.teil(zylinder(0.025, 0.025, 1.9, 6), '#c0c4ca', px, BODEN + 0.95, pz);
    for (const y of [0.75, 1.5]) {
      b.teil(kasten(2.9, 0.05, 0.28, 0.01), '#e2b46b', 0, BODEN + y, 1.05);
      b.teil(kasten(0.28, 0.05, 2.1, 0.01), '#e2b46b', 1.4, BODEN + y, 0.02);
      b.teil(quader(2.8, 0.025, 0.025), '#c0c4ca', 0, BODEN + y + 0.4, 1.16);
    }
    b.teil(quader(0.025, 2.0, 0.025), '#c0c4ca', -0.65, BODEN + 1.0, 1.16, { rz: 0.62 });
  });
  // Kran
  b.mit(-1.75, BODEN, -1.75, 0.5, () => {
    b.teil(kasten(0.5, 0.2, 0.5, 0.02), '#8b8f99', 0, 0.1, 0);
    for (const [px, pz] of [[-0.12, -0.12], [0.12, -0.12], [-0.12, 0.12], [0.12, 0.12]] as const) b.teil(quader(0.04, 3.6, 0.04), '#ffc23d', px, 2.0, pz);
    for (let y = 0.4; y < 3.6; y += 0.35) {
      b.teil(quader(0.26, 0.025, 0.025), '#ffc23d', 0, y, 0.12, { rz: 0.9 });
      b.teil(quader(0.025, 0.025, 0.26), '#ffc23d', 0.12, y + 0.17, 0, { rx: 0.9 });
    }
    b.teil(kasten(0.35, 0.3, 0.35, 0.03), '#ffc23d', 0, 3.95, 0);
    b.teil(quader(0.3, 0.2, 0.25), F.glas, 0.12, 3.95, 0.06, { glanz: true });
    // E270: der Ausleger schwenkt langsam, die Palette mit Ziegeln hängt am Seil
    pendelnd(b, 0, 4.18, 0, (u) => {
      u.teil(quader(3.4, 0.12, 0.14), '#ffc23d', 1.0, 0, 0, OS);
      for (let i = 0; i < 8; i++) u.teil(quader(0.3, 0.02, 0.02), '#ffc23d', 0.1 + i * 0.32, 0.13, 0, { rz: i % 2 ? 0.7 : -0.7, ...OS });
      u.teil(quader(2.6, 0.025, 0.025), '#ffc23d', 1.25, 0.24, 0, OS);
      u.teil(quader(0.45, 0.3, 0.3), '#ffc23d', -0.6, -0.13, 0, OS);
      u.teil(pyramide(0.2, 0.6), '#ffc23d', 0, 0.32, 0, OS);
      u.teil(quader(0.012, 1.6, 0.012), '#c58a4a', 2.0, -0.83, 0, OS);
      u.teil(quader(0.4, 0.06, 0.3), '#c58a4a', 2.0, -1.68, 0, OS);
      for (let i = 0; i < 4; i++) u.teil(quader(0.18, 0.08, 0.1), '#d98a5b', 1.9 + (i % 2) * 0.2, -1.61, -0.06 + Math.floor(i / 2) * 0.12, OS);
    }, { achse: 'y', winkel: 0.45, tempo: 0.22 });
    blinklicht(b, 0, 4.85, 0);
  });
  // Material, Mischer, Hütchen
  for (let i = 0; i < 4; i++) b.teil(kasten(1.0, 0.05, 0.14, 0.01), '#e2b46b', 1.2, BODEN + 0.03 + i * 0.05, -1.75 + (i % 2) * 0.02);
  b.mit(1.55, BODEN, 1.55, -0.6, () => {
    b.teil(kasten(0.3, 0.12, 0.3, 0.02), '#8b8f99', 0, 0.14, 0);
    // die Trommel dreht sich um ihre schräge Achse
    b.lebendig(0, 0.42, 0, (u) => {
      u.teil(zylinder(0.13, 0.2, 0.35, 10), '#f28c28', 0, 0, 0, { rz: 0.5, ...OS });
      for (let i = 0; i < 3; i++) u.mit(0, 0, 0, 0, () => u.teil(quader(0.03, 0.3, 0.03), '#f28c28', Math.cos(0.5) * Math.cos(i * 2.09) * 0.175, Math.sin(0.5) * Math.cos(i * 2.09) * 0.175, Math.sin(i * 2.09) * 0.175, { rz: 0.5, ...OS }));
    }, (obj, zeit) => void obj.quaternion.setFromAxisAngle(MISCHER_ACHSE, zeit * 1.6));
    for (const s of [-1, 1]) b.teil(zylinder(0.07, 0.07, 0.04, 10), '#222222', s * 0.12, 0.07, 0.16, { rx: Math.PI / 2 });
  });
  for (const [x, z] of [[0.55, 1.85], [-0.55, 1.85], [1.9, 0.3]] as const) {
    b.teil(kegel(0.08, 0.28, 10), '#f28c28', x, BODEN + 0.16, z);
    b.teil(zylinder(0.062, 0.075, 0.05, 10), '#ffffff', x, BODEN + 0.16, z);
    b.teil(kasten(0.2, 0.03, 0.2, 0.01), '#f28c28', x, BODEN + 0.015, z);
  }
  // E270: Warnleuchten am Zaun, Bagger (der Arm arbeitet), Sandhaufen mit Schaufel, Schubkarre, blaue Kabine, Schild
  for (const [lx, lz] of [[-2.08, 2.08], [2.08, 2.08]] as const) {
    b.teil(quader(0.05, 0.1, 0.05), '#d0d0d0', lx, BODEN + 0.55, lz);
    blinklicht(b, lx, BODEN + 0.65, lz, '#ffb02e', '#ff8a00', 0.05);
  }
  tafel(b, 'BAUSTELLE', -1.2, BODEN + 0.78, 2.11, 0, 0.9, 0.2, { grund: '#ffc23d', schrift: '#222222', rahmen: '#222222' });
  b.mit(-1.5, BODEN, 1.35, 0.6, () => {
    for (const s of [-1, 1]) b.teil(kasten(0.6, 0.12, 0.1, 0.04), '#222222', 0, 0.06, s * 0.16);
    b.teil(quader(0.5, 0.1, 0.36), '#8b8f99', 0, 0.16, 0);
    b.teil(kasten(0.42, 0.22, 0.34, 0.03), '#ffc23d', -0.05, 0.31, 0);
    b.teil(quader(0.2, 0.2, 0.22), F.glas, 0.02, 0.5, -0.05, { glanz: true });
    b.teil(quader(0.24, 0.03, 0.26), '#ffc23d', 0.02, 0.61, -0.05);
    pendelnd(b, 0.14, 0.38, 0.1, (u) => {
      u.teil(quader(0.07, 0.5, 0.07), '#ffc23d', 0.12, 0.22, 0, { rz: -0.55, ...OS });
      u.teil(quader(0.06, 0.4, 0.06), '#ffc23d', 0.38, 0.28, 0, { rz: -2.3, ...OS });
      u.teil(quader(0.14, 0.12, 0.12), '#ffc23d', 0.52, 0.1, 0, { rz: 0.4, ...OS });
    }, { achse: 'z', winkel: 0.14, tempo: 0.8 });
  });
  b.teil(kegel(0.34, 0.28, 8), '#e2b46b', -0.7, BODEN + 0.14, 1.6, { flach: true });
  b.teil(quader(0.025, 0.5, 0.025), '#c58a4a', -0.6, BODEN + 0.35, 1.6, { rz: 0.3 });
  b.teil(quader(0.1, 0.12, 0.02), '#8b8f99', -0.66, BODEN + 0.12, 1.6, { rz: 0.3 });
  b.mit(0.4, BODEN, 1.5, -0.4, () => {
    b.teil(zylinder(0.07, 0.07, 0.04, 8), '#222222', 0.22, 0.07, 0, { rx: Math.PI / 2 });
    b.teil(kasten(0.34, 0.14, 0.26, 0.04), '#8b8f99', 0, 0.2, 0);
    for (const s of [-1, 1]) b.teil(quader(0.45, 0.02, 0.02), '#c58a4a', -0.2, 0.2, s * 0.11, { rz: -0.15 });
    for (const s of [-1, 1]) b.teil(quader(0.02, 0.14, 0.02), '#8b8f99', -0.12, 0.07, s * 0.1);
    b.teil(kugel(0.11, 6, 4), '#e2b46b', 0, 0.28, 0, { sy: 0.5 });
  });
  b.mit(1.86, BODEN, -0.55, -Math.PI / 2, () => {
    b.teil(kasten(0.42, 0.88, 0.42, 0.03), '#3b6fd8', 0, 0.44, 0);
    b.teil(quader(0.46, 0.05, 0.46), '#d0d0d0', 0, 0.9, 0);
    b.teil(quader(0.28, 0.66, 0.01), '#d0d0d0', 0, 0.4, 0.212);
    b.teil(quader(0.03, 0.06, 0.02), '#222222', 0.1, 0.42, 0.22);
  });
  void rnd;
  return { rauch: [new THREE.Vector3(1.55, BODEN + 0.7, 1.55)], hoehe: BODEN + 4.9 };
};

// ---- Kirchturm mit Turmuhr (E72) --------------------------------------------------------------------

let zifferblattMat: THREE.MeshStandardMaterial | null = null;
const zifferblaetter = new Map<string, THREE.MeshStandardMaterial>();
/**
 * E270: Zifferblatt in den Farben eines Stils (grund/schrift); `leuchten` = selbstleuchtend (Anzeige, Neon);
 * ziffern: römisch, arabisch oder nur Striche. Eine Textur je Farbsatz.
 */
export function zifferblattStil(grund: string, schrift: string, o: { leuchten?: boolean; ziffern?: 'roemisch' | 'arabisch' | 'striche' } = {}) {
  const k = `${grund}|${schrift}|${o.leuchten ? 1 : 0}|${o.ziffern ?? 'roemisch'}`;
  let mat = zifferblaetter.get(k);
  if (mat) return mat;
  const px = 512;
  const karte = canvasTextur(px, px, (c) => {
    const m = px / 2;
    c.fillStyle = grund;
    c.fillRect(0, 0, px, px);
    c.strokeStyle = schrift;
    c.lineWidth = 10;
    c.beginPath();
    c.arc(m, m, m - 12, 0, Math.PI * 2);
    c.stroke();
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      const lang = i % 5 === 0;
      const r1 = m - 22;
      const r2 = r1 - (lang ? 34 : 14);
      c.lineWidth = lang ? 9 : 4;
      c.beginPath();
      c.moveTo(m + Math.sin(a) * r1, m - Math.cos(a) * r1);
      c.lineTo(m + Math.sin(a) * r2, m - Math.cos(a) * r2);
      c.stroke();
    }
    if (o.ziffern === 'striche') return;
    c.fillStyle = schrift;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = o.ziffern === 'arabisch' ? '800 54px system-ui, sans-serif' : '700 50px Georgia, "Times New Roman", serif';
    const ziffern = o.ziffern === 'arabisch' ? ['12', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'] : ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    ziffern.forEach((z, i) => {
      const a = (i / 12) * Math.PI * 2;
      c.fillText(z, m + Math.sin(a) * (m - 100), m - Math.cos(a) * (m - 100) + 3);
    });
  });
  mat = new THREE.MeshStandardMaterial({ roughness: 0.55, map: karte, ...(o.leuchten ? { emissive: new THREE.Color('#ffffff'), emissiveMap: karte, emissiveIntensity: 0.9 } : {}) });
  mat.userData.geteilt = true;
  zifferblaetter.set(k, mat);
  return mat;
}
/** Zifferblatt: cremefarben, römische Ziffern, Minutenstriche (eine Textur für alle Seiten) */
function zifferblatt() {
  if (zifferblattMat) return zifferblattMat;
  const px = 512;
  zifferblattMat = new THREE.MeshStandardMaterial({
    roughness: 0.55,
    map: canvasTextur(px, px, (c) => {
      const m = px / 2;
      c.fillStyle = '#fbf3dc';
      c.fillRect(0, 0, px, px);
      c.strokeStyle = '#2b3a55';
      c.lineWidth = 10;
      c.beginPath();
      c.arc(m, m, m - 12, 0, Math.PI * 2);
      c.stroke();
      for (let i = 0; i < 60; i++) {
        const a = (i / 60) * Math.PI * 2;
        const lang = i % 5 === 0;
        const r1 = m - 22;
        const r2 = r1 - (lang ? 34 : 14);
        c.lineWidth = lang ? 9 : 4;
        c.beginPath();
        c.moveTo(m + Math.sin(a) * r1, m - Math.cos(a) * r1);
        c.lineTo(m + Math.sin(a) * r2, m - Math.cos(a) * r2);
        c.stroke();
      }
      c.fillStyle = '#2b3a55';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = '700 50px Georgia, "Times New Roman", serif';
      const ziffern = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
      ziffern.forEach((z, i) => {
        const a = (i / 12) * Math.PI * 2;
        c.fillText(z, m + Math.sin(a) * (m - 100), m - Math.cos(a) * (m - 100) + 3);
      });
    }),
  });
  zifferblattMat.userData.geteilt = true; // gehört allen Kirchtürmen – beim Abreißen nicht entsorgen
  return zifferblattMat;
}

/** Ein Zeiger als eigenes Objekt: dreht sich um die lokale z-Achse (Blick aufs Zifferblatt), 0 = zwölf Uhr */
export function zeigerObjekt(laenge: number, breite: number, farbe: string) {
  const dreh = new THREE.Group();
  const m = new THREE.Mesh(quader(breite, laenge + 0.08, 0.018), material(farbe, { metall: true }));
  m.position.y = laenge / 2 - 0.04; // kurzes Ende über die Mitte hinaus
  const spitze = new THREE.Mesh(pyramide(breite * 1.6, breite * 1.4), material(farbe, { metall: true }));
  spitze.position.y = laenge + breite * 0.5;
  dreh.add(m, spitze);
  return dreh;
}

/** Maße des Kirchturms, die auch das Fokus-Licht braucht (E131, tag.ts) */
export const KIRCHTURM_MASSE = { tz: -0.45, uhrY: BODEN + 3.4 + 1.35 / 2, uhrHalb: 1.62 / 2, tuerZ: 0.9, lampeY: BODEN + 1.8 };

const kirchturm: Bauer = (b, _g, rnd) => {
  grundstueck(b);
  const stein = '#efe6d2';
  const kante = '#cbbd9f';
  const dach = '#3f7a68'; // Kupfer mit Patina
  const tz = -0.45;
  // Weg vom Gehsteig zur Tür
  b.teil(kasten(0.75, 0.03, 1.45, 0.01), '#e3dccd', 0, BODEN + 0.015, 1.15);
  for (let i = 0; i < 4; i++) b.teil(quader(0.7, 0.005, 0.02), '#cfc6b5', 0, BODEN + 0.032, 0.55 + i * 0.36, { keinSchatten: true });
  const geschosse: [number, number, number][] = [
    [1.8, 0.35, 1.65], // Breite, Unterkante (über BODEN), Höhe
    [1.7, 2.0, 1.4],
    [1.62, 3.4, 1.35], // Uhrgeschoss
  ];
  const uhrY = BODEN + 3.4 + 1.35 / 2;
  const uhrHalb = 1.62 / 2;
  b.mit(0, 0, tz, 0, () => {
    b.teil(kasten(2.05, 0.35, 2.05, 0.03), F.steinDunkel, 0, BODEN + 0.175, 0);
    for (const [w, y0, h] of geschosse) {
      b.teil(kasten(w, h, w, 0.03), stein, 0, BODEN + y0 + h / 2, 0);
      b.teil(kasten(w + 0.12, 0.1, w + 0.12, 0.02), kante, 0, BODEN + y0 + h, 0);
      // Eckquader
      for (const sx of [-1, 1])
        for (const sz of [-1, 1])
          for (let y = y0 + 0.12, i = 0; y < y0 + h - 0.12; y += 0.24, i++)
            b.teil(quader(i % 2 ? 0.14 : 0.22, 0.12, i % 2 ? 0.22 : 0.14), kante, sx * (w / 2 - (i % 2 ? 0.06 : 0.1)) + sx * 0.012, BODEN + y + 0.06, sz * (w / 2 - (i % 2 ? 0.1 : 0.06)) + sz * 0.012);
    }
    // Erdgeschoss: Tür vorn, kleine Fenster an den Seiten
    tuer(b, 0, 0.9, 0, '#6b3f22', { w: 0.6, h: 1.1, stufen: 2 });
    b.teil(halbkugel(0.4, 16), kante, 0, BODEN + 1.2, 0.9, { sz: 0.15 }); // Rundbogen über der Tür
    for (const s of [-1, 1]) fenster(b, s * 0.9, BODEN + 1.2, 0, (s * Math.PI) / 2, { w: 0.22, h: 0.4, sprossen: false });
    // zweites Geschoss: schmale, hohe Fenster auf allen Seiten
    for (let k = 0; k < 4; k++)
      b.mit(0, 0, 0, (k * Math.PI) / 2, () => {
        fenster(b, 0, BODEN + 2.7, 0.85, 0, { w: 0.22, h: 0.7, sprossen: false, licht: k === 0 });
        b.teil(halbkugel(0.15, 12), kante, 0, BODEN + 3.13, 0.86, { sz: 0.2 });
      });
    // Uhrgeschoss: Zifferblatt auf allen vier Seiten
    for (let k = 0; k < 4; k++)
      b.mit(0, 0, 0, (k * Math.PI) / 2, () => {
        b.teil(kasten(1.18, 1.18, 0.06, 0.02), '#2b3a55', 0, uhrY, uhrHalb + 0.02);
        b.teil(scheibe(0.5, 40), zifferblatt(), 0, uhrY, uhrHalb + 0.055, { rx: Math.PI / 2, keinSchatten: true });
        b.teil(torus(0.51, 0.03), F.gold, 0, uhrY, uhrHalb + 0.06, { metall: true });
        b.teil(kugel(0.045, 10, 8), F.gold, 0, uhrY, uhrHalb + 0.12, { metall: true });
      });
    // Glockenstube: Eckpfeiler, offene Schallöffnungen, Glocke
    const gy = BODEN + 4.75;
    const gh = 1.25;
    b.teil(kasten(1.62, 0.1, 1.62, 0.02), kante, 0, gy + 0.05, 0);
    b.teil(kasten(1.2, gh - 0.1, 1.2, 0.02), '#3a3530', 0, gy + gh / 2, 0); // dunkler Innenraum
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(kasten(0.34, gh, 0.34, 0.03), stein, sx * 0.64, gy + gh / 2, sz * 0.64);
    for (let k = 0; k < 4; k++)
      b.mit(0, 0, 0, (k * Math.PI) / 2, () => {
        b.teil(kasten(1.5, 0.22, 0.18, 0.02), stein, 0, gy + gh - 0.11, 0.67); // Sturz
        for (let i = -2; i <= 2; i++) b.teil(zylinder(0.03, 0.04, 0.3, 8), stein, i * 0.2, gy + 0.25, 0.67); // Brüstung
        b.teil(kasten(1.0, 0.06, 0.12, 0.01), kante, 0, gy + 0.42, 0.67);
      });
    b.teil(quader(1.3, 0.06, 0.08), F.holzDunkel, 0, gy + gh - 0.3, 0); // Glockenstuhl
    // die Glocke schwingt
    pendelnd(b, 0, gy + gh - 0.33, 0, (u) => {
      u.teil(kegel(0.3, 0.48, 14), '#b58a3c', 0, -0.27, 0, { metall: true, ...OS });
      u.teil(torus(0.29, 0.035), '#b58a3c', 0, -0.51, 0, { rx: Math.PI / 2, metall: true, ...OS });
      u.teil(kugel(0.06, 6, 4), '#b58a3c', 0, -0.57, 0, { metall: true, ...OS });
    }, { achse: 'x', winkel: 0.28, tempo: 2.1 });
    // Helm: vier Ziergiebel, achteckige Spitze, Kugel und Kreuz
    const hy = gy + gh;
    b.teil(kasten(1.72, 0.12, 1.72, 0.02), kante, 0, hy + 0.06, 0);
    for (let k = 0; k < 4; k++)
      b.mit(0, 0, 0, (k * Math.PI) / 2, () => {
        b.teil(giebel(1.56, 0.78, 0.5), dach, 0, hy + 0.12, 0.55, { name: 'dach' });
        b.teil(giebel(1.4, 0.7, 0.06), stein, 0, hy + 0.12, 0.83);
        b.teil(scheibe(0.12, 16), '#2b3a55', 0, hy + 0.36, 0.865, { rx: Math.PI / 2, keinSchatten: true });
      });
    b.teil(kegel(0.78, 3.1, 8), dach, 0, hy + 0.12 + 1.55, 0, { flach: true, ry: Math.PI / 8, name: 'dach2' });
    const spitze = hy + 0.12 + 3.1;
    b.teil(zylinder(0.025, 0.025, 0.35, 6), F.gold, 0, spitze + 0.1, 0, { metall: true });
    b.teil(kugel(0.1, 12, 8), F.gold, 0, spitze + 0.2, 0, { metall: true });
    b.teil(quader(0.045, 0.5, 0.045), F.gold, 0, spitze + 0.55, 0, { metall: true });
    b.teil(quader(0.28, 0.045, 0.045), F.gold, 0, spitze + 0.64, 0, { metall: true });
    // E270: Dohlen kreisen um den Helm, Taube auf dem Gesims, Efeu am Sockel
    schwarm(b, 0, hy + 1.2, 0, [[1.5, 0, 0], [1.2, 1.4, 0.9], [2.0, 2.9, -0.6], [1.7, 4.2, 0.4], [1.1, 5.3, 1.5]], '#4a5a78', 0.6);
    vogel(b, 0.45, BODEN + 4.86, 0.9, -1.2, '#e8ecf2');
    efeu(b, -0.6, BODEN + 0.35, 0.91, 1.5, rnd);
    efeu(b, 0.91, BODEN + 0.35, -0.5, 1.9, rnd, Math.PI / 2);
  });
  // Schaukasten am Weg, Gießkanne am Beet, Katze auf der Bank, Trittplatten zu den Bänken
  b.mit(0.72, BODEN, 1.0, -0.4, () => {
    for (const s of [-1, 1]) b.teil(quader(0.04, 0.75, 0.04), F.holzDunkel, s * 0.22, 0.375, 0);
    b.teil(quader(0.5, 0.36, 0.05), F.holz, 0, 0.55, 0);
    b.teil(quader(0.42, 0.28, 0.01), '#2b3a55', 0, 0.55, 0.03);
    for (const [px, py, pw] of [[-0.1, 0.6, 0.14], [0.1, 0.57, 0.12], [-0.08, 0.47, 0.1]] as const) b.teil(quader(pw, 0.1, 0.01), F.hell, px, py, 0.037);
    b.teil(giebel(0.62, 0.12, 0.14), dach, 0, 0.73, 0);
  });
  b.teil(zylinder(0.07, 0.07, 0.14, 8), F.metall, 1.95, BODEN + 0.07, 0.95);
  b.teil(zylinder(0.012, 0.012, 0.2, 4), F.metall, 2.07, BODEN + 0.12, 0.95, { rz: -0.9 });
  trittplatten(b, -0.55, 1.35, -1.1, 1.35, 2);
  trittplatten(b, 0.55, 1.35, 1.1, 1.35, 2);
  schmetterling(b, 1.55, BODEN + 0.42, 0.35, F.weiss);
  tupfer(b, 0, -1.95, 2.4, 0.25, 8, rnd);
  // Platz vor dem Turm
  parkbank(b, -1.45, 1.35, Math.PI / 2);
  parkbank(b, 1.45, 1.35, -Math.PI / 2);
  laterne(b, -0.75, 1.95);
  baum(b, -1.85, -1.85, 0.85, rnd);
  tanne(b, 1.85, -1.8, 0.9);
  blumenbeet(b, 1.55, 0.35, 0.55, 0.9, rnd);
  blumenbeet(b, -1.55, 0.35, 0.55, 0.9, rnd);
  busch(b, 1.9, 1.9, 0.8, rnd);

  // Zeiger: je Seite ein Stunden- und ein Minutenzeiger (separate Objekte, szene.ts stellt sie auf die Wiener Zeit)
  const seiten: THREE.Object3D[] = [];
  const stunde: THREE.Object3D[] = [];
  const minute: THREE.Object3D[] = [];
  for (let k = 0; k < 4; k++) {
    const seite = new THREE.Group();
    seite.position.set(0, 0, tz);
    seite.rotation.y = (k * Math.PI) / 2;
    const s = zeigerObjekt(0.27, 0.06, '#1d1d24');
    s.position.set(0, uhrY, uhrHalb + 0.075);
    const m = zeigerObjekt(0.4, 0.04, '#1d1d24');
    m.position.set(0, uhrY, uhrHalb + 0.095);
    seite.add(s, m);
    stunde.push(s);
    minute.push(m);
    seiten.push(seite);
  }
  return { rauch: [new THREE.Vector3(0, BODEN + 6.0, tz)], hoehe: BODEN + 10.0, zeiger: { stunde, minute, objekte: seiten } };
};

const WANDFARBEN = ['#f6e7c8', '#ffd8a8', '#d7ecff', '#e8f5d0', '#f9d5e5', '#fff1b8', '#e6dcf5'];
const DACHFARBEN = ['#3b6fd8', '#2fa36b', '#7a5c99', '#33467a', '#8a5a32', '#2f8f8f', '#5f6f8a'];
const LADENFARBEN = ['#2e5aa8', '#2f5d3a', '#7a3b22', '#5a3a8a', '#2f8f8f'];

/** Gebäude ohne eigenes Modell: Wohnhaus, Farben/Form/Garten fest aus dem Namen abgeleitet (E270: fünf Hausformen, sechs Gärten) */
const haus: Bauer = (b, g, rnd) => {
  grundstueck(b);
  const wf = WANDFARBEN[Math.floor(rnd() * WANDFARBEN.length)]!;
  const dach = DACHFARBEN[Math.floor(rnd() * DACHFARBEN.length)]!;
  const laden = LADENFARBEN[Math.floor(rnd() * LADENFARBEN.length)]!;
  const stock = rnd() < 0.55 ? 2 : 1;
  const w0 = 2.6 + Math.round(rnd() * 3) * 0.3;
  const h = stock === 2 ? 2.0 : 1.2;
  // 0 traufständig · 1 Giebel zur Straße · 2 mit Garage und Einfahrt · 3 Fachwerk · 4 Villa mit Zeltdach und Eckturm
  const form = Math.floor(rnd() * 5);
  const garten = Math.floor(rnd() * 6);
  const w = form === 1 || form === 2 ? 2.3 : form === 4 ? Math.min(w0, 2.9) : w0;
  const hx = form === 2 ? 0.65 : 0;
  const rauch: THREE.Vector3[] = [];
  const dh = 0.85 + rnd() * 0.3;
  const vorhang = rnd() < 0.6 ? F.hell : undefined;
  b.mit(hx, 0, -0.45, 0, () => {
    wand(b, w, h, 2.0, wf);
    eckquader(b, w, 2.0, h);
    const xs: number[] = [];
    for (let x = -w / 2 + 0.5; x <= w / 2 - 0.45; x += 0.6) if (Math.abs(x) > 0.38) xs.push(x);
    for (let s = 0; s < stock; s++) for (const fx of xs) fenster(b, fx, BODEN + 0.6 + s * 0.95, 1.0, 0, { laden, kasten: s === 1 || stock === 1, vorhang });
    if (stock === 2) fenster(b, 0, BODEN + 1.55, 1.0, 0, { laden, kasten: true, vorhang });
    for (const s of [-1, 1]) for (let k = 0; k < stock; k++) fenster(b, (s * w) / 2, BODEN + 0.6 + k * 0.95, 0, (s * Math.PI) / 2, { laden });
    for (const fx of [-w / 4, w / 4]) fenster(b, fx, BODEN + 0.6, -1.0, Math.PI, {});
    tuer(b, 0, 1.0, 0, laden, { vordach: dach, lampen: rnd() < 0.5 });
    // Stufe, Fußmatte, Hausnummer
    b.teil(quader(0.62, 0.06, 0.24), F.stein, 0, BODEN + 0.03, 1.13);
    b.teil(quader(0.36, 0.012, 0.16), laden, 0, BODEN + 0.066, 1.14);
    b.teil(quader(0.12, 0.1, 0.012), F.hell, 0.36, BODEN + 0.72, 1.012);
    if (form === 1) {
      b.mit(0, 0, 0, Math.PI / 2, () => satteldach(b, 2.0, w, dh + 0.1, BODEN + h, dach, { giebelFarbe: wf }));
      b.teil(scheibe(0.14, 14), F.glas, 0, BODEN + h + 0.38, 1.01, { rx: Math.PI / 2, glanz: true });
      b.teil(torus(0.14, 0.025), F.rahmen, 0, BODEN + h + 0.38, 1.012);
    } else if (form === 4) {
      b.teil(quader(w + 0.3, 0.07, 2.3), F.rahmen, 0, BODEN + h + 0.03, 0);
      b.teil(pyramide(1, dh), dach, 0, BODEN + h + 0.06 + dh / 2, 0, { sx: w + 0.4, sz: 2.4, flach: true, name: 'dach' });
      b.teil(kugel(0.06, 8, 6), F.gold, 0, BODEN + h + dh + 0.08, 0, { metall: true });
      // Eckturm mit Kegeldach
      const tx = w / 2 - 0.08;
      b.teil(zylinder(0.42, 0.42, h + 0.55, 12), wf, tx, BODEN + (h + 0.55) / 2, 0.92);
      b.teil(zylinder(0.46, 0.46, 0.06, 12), F.rahmen, tx, BODEN + h + 0.55, 0.92);
      b.teil(kegel(0.52, 0.8, 12), dach, tx, BODEN + h + 0.98, 0.92, { flach: true, name: 'dach' });
      b.teil(kugel(0.045, 6, 4), F.gold, tx, BODEN + h + 1.4, 0.92, { metall: true });
      for (let k = 0; k < stock; k++) fenster(b, tx, BODEN + 0.7 + k * 0.95, 1.335, 0, { w: 0.24, h: 0.42, sprossen: false });
    } else {
      satteldach(b, w, 2.0, dh, BODEN + h, dach);
      if (rnd() < 0.6) gaube(b, 0, BODEN + h + 0.18, 0.6, wf, dach);
      regenrinne(b, w + 0.3, BODEN + h - 0.03, 1.22, w / 2 - 0.08, 1.02);
    }
    if (form === 3) {
      // Fachwerk auf der Straßenseite
      const y0 = stock === 2 ? BODEN + 1.08 : BODEN + 0.12;
      const fh = BODEN + h - y0 - 0.04;
      for (let fx = -w / 2 + 0.06; fx <= w / 2 - 0.05; fx += (w - 0.12) / Math.round((w - 0.12) / 0.6)) b.teil(quader(0.07, fh, 0.03), F.holzDunkel, fx, y0 + fh / 2, 1.012);
      for (const yy of [y0, y0 + fh]) b.teil(quader(w, 0.07, 0.03), F.holzDunkel, 0, yy, 1.014);
      for (const s of [-1, 1]) b.teil(quader(0.06, fh * 1.1, 0.025), F.holzDunkel, s * (w / 2 - 0.3), y0 + fh / 2, 1.01, { rz: s * 0.5 });
    }
    const sx = form === 1 ? w / 4 : w / 2 - 0.5;
    const p = schornstein(b, sx, BODEN + h + (form === 4 ? 0.1 : 0.3), -0.4);
    rauch.push(new THREE.Vector3(p.x + hx, p.y, p.z - 0.45));
    if (form !== 4 && rnd() < 0.5) wetterhahn(b, form === 1 ? 0 : -w / 2 + 0.3, BODEN + h + (form === 1 ? dh + 0.1 : dh) + 0.08, form === 1 ? 0.6 : 0);
    else if (rnd() < 0.5) katze(b, 0.45, BODEN, 1.2, 1.9, rnd() < 0.5 ? '#e8943a' : '#56606b');
  });
  // Weg zur Straße, Briefkasten am Weg
  trittplatten(b, hx, 0.85, hx, 1.95, 4);
  b.teil(quader(0.04, 0.5, 0.04), F.holzDunkel, hx - 0.4, BODEN + 0.25, 1.75);
  b.teil(kasten(0.16, 0.13, 0.22, 0.03), laden, hx - 0.4, BODEN + 0.55, 1.75);
  if (form === 2) {
    // Garage mit Flachdach, Einfahrt und geparktem Auto
    b.mit(-1.35, 0, -0.55, 0, () => {
      wand(b, 1.3, 1.05, 1.8, wf);
      b.teil(quader(1.0, 0.82, 0.03), F.hell, 0, BODEN + 0.43, 0.9);
      for (let k = 0; k < 4; k++) b.teil(quader(1.0, 0.012, 0.035), F.stein, 0, BODEN + 0.14 + k * 0.2, 0.9);
      b.teil(quader(1.46, 0.08, 1.96), dach, 0, BODEN + 1.1, 0, { name: 'dach' });
      wandlampe(b, 0.5, BODEN + 0.95, 0.9);
    });
    b.teil(quader(1.15, 0.02, 1.7), F.gehweg, -1.35, BODEN + 0.01, 1.2);
    b.mit(-1.35, BODEN + 0.02, 0.95, Math.PI / 2 + 0.06, () => autoTeile(b, LADENFARBEN[(Math.floor(w0 * 10) + stock) % LADENFARBEN.length]!), 0.85);
    busch(b, 1.9, -1.8, 0.9, rnd);
  } else baum(b, -1.85, 1.6, 0.75, rnd);
  // Garten vorne rechts
  const gx = form === 2 ? 1.45 : 1.3;
  const gz = 1.2;
  if (garten === 0) {
    // Schaukel
    for (const s of [-1, 1]) for (const q of [-1, 1]) b.teil(quader(0.04, 0.92, 0.04), F.holz, gx + s * 0.42, BODEN + 0.44, gz + q * 0.14, { rx: q * 0.3 });
    b.teil(quader(0.92, 0.05, 0.05), F.holz, gx, BODEN + 0.88, gz);
    pendelnd(b, gx, BODEN + 0.86, gz, (u) => {
      for (const s of [-1, 1]) u.teil(quader(0.012, 0.6, 0.012), F.hell, s * 0.13, -0.3, 0, OS);
      u.teil(quader(0.32, 0.03, 0.12), F.rot, 0, -0.6, 0, OS);
    }, { achse: 'x', winkel: 0.42, tempo: 1.9 });
    blumenbeet(b, gx, 1.72, 0.9, 0.22, rnd);
  } else if (garten === 1) {
    // Wäscheleine
    for (const s of [-1, 1]) {
      b.teil(quader(0.04, 0.95, 0.04), F.holz, gx + s * 0.5, BODEN + 0.47, gz);
      b.teil(quader(0.04, 0.04, 0.3), F.holz, gx + s * 0.5, BODEN + 0.93, gz);
    }
    for (const q of [-1, 1]) b.teil(quader(1.0, 0.008, 0.008), F.hell, gx, BODEN + 0.94, gz + q * 0.13);
    wehend(b, gx, BODEN + 0.94, gz + 0.13, (u) => {
      u.teil(quader(0.26, 0.3, 0.012), F.weiss, -0.3, -0.15, 0, OS);
      u.teil(quader(0.2, 0.22, 0.012), laden, 0.0, -0.11, 0, OS);
      u.teil(quader(0.16, 0.34, 0.012), F.weiss, 0.28, -0.17, 0, OS);
    }, { achse: 'x', staerke: 0.22, tempo: 1.5 });
    b.teil(kasten(0.3, 0.16, 0.22, 0.04), F.holz, gx + 0.2, BODEN + 0.08, gz + 0.4);
    tupfer(b, gx, gz, 1.0, 0.8, 8, rnd);
  } else if (garten === 2) {
    // Hundehütte mit Hund und Napf
    b.mit(gx + 0.15, BODEN, gz - 0.15, -0.5, () => {
      b.teil(quader(0.5, 0.36, 0.56), F.holz, 0, 0.18, 0);
      b.teil(giebel(0.5, 0.2, 0.56), F.holz, 0, 0.36, 0);
      for (const s of [-1, 1]) b.teil(quader(0.38, 0.04, 0.66), F.rot, s * 0.15, 0.48, 0, { rz: s * -0.67 });
      b.teil(quader(0.22, 0.26, 0.02), F.schwarz, 0, 0.14, 0.275);
    });
    hund(b, gx - 0.3, BODEN, gz + 0.3, 0.9);
    b.teil(zylinder(0.07, 0.09, 0.05, 8), F.rot, gx - 0.05, BODEN + 0.025, gz + 0.45);
    tupfer(b, gx, gz, 1.0, 0.9, 6, rnd);
  } else if (garten === 3) {
    // Grillecke
    sitzgruppe(b, gx, gz + 0.1, 0.3);
    sonnenschirm(b, gx + 0.05, gz + 0.12, laden, F.hell, BODEN, 0.5);
    b.mit(gx - 0.55, BODEN, gz - 0.25, 0, () => {
      for (let k = 0; k < 3; k++) b.teil(quader(0.02, 0.36, 0.02), F.schwarz, Math.cos(k * 2.09) * 0.09, 0.17, Math.sin(k * 2.09) * 0.09, { rz: Math.cos(k * 2.09) * -0.25, rx: Math.sin(k * 2.09) * 0.25 });
      b.teil(halbkugel(0.15, 10), F.schwarz, 0, 0.42, 0, { rx: Math.PI });
      b.teil(zylinder(0.14, 0.14, 0.015, 10), F.rot, 0, 0.425, 0, { leuchten: '#ff5a2a' });
    });
    rauch.push(new THREE.Vector3(gx - 0.55, BODEN + 0.5, gz - 0.25));
  } else if (garten === 4) {
    // Gemüsebeet mit Vogelscheuche
    b.teil(kasten(1.0, 0.1, 0.7, 0.03), F.holz, gx, BODEN + 0.05, gz);
    b.teil(quader(0.92, 0.1, 0.62), F.erde, gx, BODEN + 0.07, gz);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) {
      const px = gx - 0.36 + i * 0.18;
      const pz = gz - 0.2 + r * 0.2;
      if (r === 0) b.teil(ikosaeder(0.06, 0), F.gruenHell, px, BODEN + 0.15, pz, { flach: true });
      else if (r === 1) b.teil(kegel(0.03, 0.12, 5), '#ff8c42', px, BODEN + 0.17, pz);
      else b.teil(kugel(0.045, 6, 4), F.rot, px, BODEN + 0.16 + (i % 2) * 0.06, pz);
    }
    b.teil(quader(0.03, 0.8, 0.03), F.holz, gx + 0.35, BODEN + 0.4, gz - 0.42);
    wehend(b, gx + 0.35, BODEN + 0.62, gz - 0.42, (u) => {
      u.teil(quader(0.56, 0.03, 0.03), F.holz, 0, 0, 0, OS);
      u.teil(quader(0.26, 0.26, 0.08), laden, 0, -0.06, 0, OS);
      u.teil(kugel(0.08, 7, 5), F.gelb, 0, 0.16, 0, OS);
      u.teil(kegel(0.12, 0.12, 8), F.holz, 0, 0.27, 0, OS);
    }, { achse: 'z', staerke: 0.07, tempo: 1.1 });
    schmetterling(b, gx - 0.1, BODEN + 0.4, gz, '#ff8c42');
  } else {
    // Planschbecken mit Ente, Wasserball und Handtuch
    b.teil(zylinder(0.46, 0.46, 0.14, 16), '#3aa0ff', gx, BODEN + 0.07, gz);
    b.teil(scheibe(0.42, 16), F.wasser, gx, BODEN + 0.142, gz, { glanz: true });
    wippend(b, gx + 0.12, BODEN + 0.15, gz - 0.05, (u) => {
      u.teil(kugel(0.06, 7, 5), F.gelb, 0, 0.03, 0, { sx: 1.3, ...OS });
      u.teil(kugel(0.04, 6, 5), F.gelb, 0.06, 0.1, 0, OS);
      u.teil(kegel(0.018, 0.05, 4), '#ff8c42', 0.11, 0.09, 0, { rz: -Math.PI / 2, ...OS });
    }, { hub: 0.012, tempo: 1.6, schaukel: 0.1, dreh: 0.35 });
    b.teil(kugel(0.09, 8, 6), F.rot, gx - 0.55, BODEN + 0.09, gz + 0.3);
    b.teil(quader(0.3, 0.012, 0.5), laden, gx + 0.2, BODEN + 0.012, gz - 0.62, { ry: 0.3 });
    tupfer(b, gx, gz, 1.2, 1.0, 6, rnd);
  }
  // Gartenzwerg, Vogelhaus, Hecke
  if (rnd() < 0.6) {
    const zx = hx + 0.45;
    b.teil(zylinder(0.045, 0.06, 0.12, 6), '#3aa0ff', zx, BODEN + 0.06, 1.6);
    b.teil(kugel(0.04, 6, 4), '#ffd8b0', zx, BODEN + 0.15, 1.6);
    b.teil(kegel(0.045, 0.12, 6), F.rot, zx, BODEN + 0.23, 1.6);
  }
  if (rnd() < 0.6) {
    const vx = form === 2 ? 1.95 : -1.2;
    b.teil(quader(0.035, 0.85, 0.035), F.holz, vx, BODEN + 0.42, 0.75);
    b.teil(quader(0.22, 0.14, 0.2), F.holz, vx, BODEN + 0.92, 0.75);
    b.teil(giebel(0.28, 0.1, 0.26), F.rot, vx, BODEN + 0.99, 0.75);
    b.teil(quader(0.05, 0.05, 0.01), F.schwarz, vx, BODEN + 0.93, 0.852);
    vogel(b, vx + 0.02, BODEN + 1.09, 0.75, 0.6, '#8a6a4a', 0.75);
  }
  if (rnd() < 0.5) hecke(b, 0, -2.05, 3.6, 0);
  void g;
  return { rauch, hoehe: BODEN + h + 2.0 };
};

/** Atelier (E198): helles Künstlerhaus mit großem Schrägfenster (Nordlicht), Staffelei mit buntem Bild und Farbtöpfen davor */
const atelier: Bauer = (b, _g, rnd) => {
  grundstueck(b);
  const wf = '#f3ead8';
  const holz = '#8a5a35';
  const dach = '#c9573f';
  b.mit(0, 0, -0.4, 0, () => {
    wand(b, 3.0, 1.7, 2.2, wf, { sockel: '#b9a98c', gesims: holz });
    // Eingang links, daneben ein breites Atelierfenster
    tuer(b, -0.95, 1.1, 0, '#3a7ca5', { w: 0.5, h: 0.95 });
    fenster(b, 0.45, BODEN + 0.9, 1.1, 0, { w: 1.5, h: 1.0, sprossen: true, rahmen: holz, licht: true });
    for (const s of [-1, 1]) fenster(b, s * 1.5, BODEN + 0.9, 0.1, (s * Math.PI) / 2, { w: 0.6, h: 0.7, rahmen: holz });
    // Pultdach, zur Straße hin hoch; darin das schräge Glas
    b.teil(kasten(3.2, 0.12, 2.5, 0.03), dach, 0, BODEN + 2.02, 0, { rx: 0.3, name: 'dach' });
    b.teil(quader(1.7, 0.03, 1.1), '#9fd3ee', 0.3, BODEN + 2.13, 0.25, { rx: 0.3, leuchten: '#bfe6ff' });
    for (const fx of [-0.55, 0.3, 1.15]) b.teil(quader(0.04, 0.05, 1.12), holz, fx, BODEN + 2.15, 0.25, { rx: 0.3 });
    // Giebeldreiecke schließen die Seiten unter dem Pultdach
    for (const s of [-1, 1]) b.teil(quader(0.06, 0.5, 2.1), wf, s * 1.47, BODEN + 1.85, 0.1, { rx: 0.3 });
    tafel(b, 'ATELIER', -0.2, BODEN + 1.52, 1.12, 0, 1.2, 0.2, { grund: '#2b3a55', schrift: '#ffffff', rahmen: holz });
    b.licht(0.45, BODEN + 1.0, 1.4, 1.4);
    // E270: Ofenrohr, Wandlampe, Leinwände an der Seitenwand, Sonnenblumen unterm Fenster
    b.teil(zylinder(0.07, 0.07, 0.5, 6), F.metall, -1.0, BODEN + 2.32, -0.5);
    b.teil(kegel(0.12, 0.08, 6), F.metall, -1.0, BODEN + 2.62, -0.5);
    wandlampe(b, -0.5, BODEN + 1.05, 1.1);
    b.mit(-1.52, BODEN, -0.1, -Math.PI / 2, () => {
      for (const [px, hh, f1, f2] of [[-0.3, 0.6, '#7ec8f2', '#f2b51e'], [0.25, 0.48, '#d2352a', '#3aa0ff']] as const) {
        b.teil(quader(0.44, hh, 0.03), '#fffdf6', px, hh / 2, 0.1, { rx: -0.2 });
        b.teil(quader(0.36, hh * 0.4, 0.01), f1, px, hh * 0.62, 0.085, { rx: -0.2 });
        b.teil(kugel(0.07, 6, 4), f2, px + 0.05, hh * 0.3, 0.14, { sz: 0.2 });
      }
    });
    for (let i = 0; i < 3; i++) {
      const sx = 1.32 - i * 0.2;
      b.teil(quader(0.015, 0.5 + i * 0.08, 0.015), F.gruen, sx, BODEN + 0.25 + i * 0.04, 1.2);
      b.teil(zylinder(0.075, 0.075, 0.02, 8), '#f2b51e', sx, BODEN + 0.52 + i * 0.08, 1.215, { rx: Math.PI / 2 - 0.3 });
      b.teil(zylinder(0.035, 0.035, 0.025, 6), holz, sx, BODEN + 0.52 + i * 0.08, 1.222, { rx: Math.PI / 2 - 0.3 });
    }
  });
  // Windspiel aus bunten Formen (dreht sich), Töpferscheibe mit Vase, Farbkleckse, Wimpel zum Baum, Spatz auf der Staffelei
  b.teil(kasten(0.3, 0.16, 0.3, 0.03), '#b9a98c', 1.95, BODEN + 0.08, 0.05);
  b.teil(zylinder(0.02, 0.025, 1.25, 5), holz, 1.95, BODEN + 0.78, 0.05);
  drehend(b, 1.95, BODEN + 1.42, 0.05, (u) => {
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      u.teil(quader(0.36, 0.014, 0.014), '#d2352a', Math.cos(a) * 0.18, 0, -Math.sin(a) * 0.18, { ry: a, ...OS });
      if (i % 2) u.teil(kugel(0.07, 6, 4), '#f2b51e', Math.cos(a) * 0.36, -0.08, -Math.sin(a) * 0.36, OS);
      else u.teil(kegel(0.07, 0.14, 4), '#d2352a', Math.cos(a) * 0.36, -0.1, -Math.sin(a) * 0.36, OS);
    }
    u.teil(kugel(0.045, 6, 4), '#f2b51e', 0, 0.03, 0, OS);
  }, { achse: 'y', tempo: 0.9 });
  b.teil(zylinder(0.14, 0.16, 0.3, 8), holz, -0.25, BODEN + 0.15, 1.5);
  drehend(b, -0.25, BODEN + 0.3, 1.5, (u) => {
    u.teil(zylinder(0.17, 0.17, 0.03, 12), F.ton, 0, 0.015, 0, OS);
    u.teil(zylinder(0.05, 0.09, 0.14, 8), F.ton, 0, 0.1, 0, OS);
    u.teil(zylinder(0.07, 0.05, 0.08, 8), F.ton, 0, 0.21, 0, OS);
    u.teil(quader(0.03, 0.03, 0.03), F.ton, 0.15, 0.04, 0, OS);
  }, { achse: 'y', tempo: 3 });
  for (const [kx, kz, kf, kr] of [[0.95, 1.55, '#d2352a', 0.09], [1.6, 1.8, '#3aa0ff', 0.07], [1.02, 1.3, '#f2b51e', 0.06], [1.75, 1.35, '#2f8a2b', 0.08], [0.3, 1.8, '#3aa0ff', 0.05]] as const)
    b.teil(scheibe(kr, 10), kf, kx, BODEN + 0.012, kz);
  kette(b, [-1.5, BODEN + 1.6, 0.72], [-1.8, BODEN + 1.2, 1.65], 5, 'wimpel', 0.08);
  vogel(b, 1.38, BODEN + 0.93, 1.4, 2.2, '#8a6a4a', 0.9);
  schmetterling(b, -1.2, BODEN + 0.42, 1.75, '#ff8c42');
  b.teil(kasten(0.3, 0.3, 0.3, 0.03), '#b9a98c', -1.95, BODEN + 0.15, -1.0);
  b.teil(torus(0.16, 0.05), '#d2352a', -1.95, BODEN + 0.5, -1.0, { ry: 0.6 });
  b.teil(kugel(0.08, 8, 6), '#f2b51e', -1.95, BODEN + 0.5, -1.0);
  tupfer(b, 0, -1.95, 2.6, 0.25, 8, rnd);
  // Staffelei mit Bild
  b.mit(1.35, BODEN, 1.45, -0.35, () => {
    for (const s of [-1, 1]) b.teil(quader(0.035, 0.95, 0.035), holz, s * 0.2, 0.47, 0, { rz: s * -0.16 });
    b.teil(quader(0.035, 0.9, 0.035), holz, 0, 0.44, -0.22, { rx: 0.42 });
    b.teil(quader(0.5, 0.03, 0.06), holz, 0, 0.42, 0.03);
    b.teil(quader(0.56, 0.44, 0.025), '#fffdf6', 0, 0.66, 0.03, { rx: -0.08 });
    // ein paar Farbflächen als „Gemälde“
    b.teil(quader(0.5, 0.16, 0.01), '#7ec8f2', 0, 0.78, 0.05, { rx: -0.08, keinSchatten: true });
    b.teil(quader(0.5, 0.2, 0.01), '#7fc96b', 0, 0.58, 0.045, { rx: -0.08, keinSchatten: true });
    b.teil(kugel(0.06, 10, 8), '#f2b51e', 0.14, 0.8, 0.06, { keinSchatten: true });
  });
  // Farbtöpfe und ein Hocker
  const farben = ['#d2352a', '#f2b51e', '#3aa0ff', '#2f8a2b'];
  farben.forEach((f, i) => {
    b.teil(zylinder(0.07, 0.07, 0.12, 10), '#dfe5ea', 0.55 + i * 0.19, BODEN + 0.06, 1.75 + (i % 2) * 0.12);
    b.teil(zylinder(0.06, 0.06, 0.02, 10), f, 0.55 + i * 0.19, BODEN + 0.125, 1.75 + (i % 2) * 0.12);
  });
  b.teil(zylinder(0.16, 0.14, 0.05, 12), holz, 1.75, BODEN + 0.32, 0.9);
  for (const [px, pz] of [[1.66, 0.82], [1.84, 0.82], [1.75, 0.99]] as const) b.teil(quader(0.03, 0.3, 0.03), holz, px, BODEN + 0.15, pz);
  baum(b, -1.8, 1.7, 0.8, rnd);
  blumenbeet(b, -1.2, 1.75, 0.9, 0.4, rnd);
  busch(b, 1.9, -1.8, 0.9, rnd);
  return { rauch: [new THREE.Vector3(-1.0, BODEN + 2.5, -0.9)], hoehe: BODEN + 2.9 };
};

/** Hafen (E227): Hafenmeisterei mit Steg ins Becken, kleinem Boot, Poller und Leuchtfeuer (lila – das Terminal „Kielwasser“) */
const hafen: Bauer = (b, _g, rnd) => {
  grundstueck(b, 'pflaster');
  const holz = '#7a5232';
  const wf = '#e9eef2';
  const hell = '#f4f1ea';
  const rauch: THREE.Vector3[] = [];
  // Hafenbecken vorne rechts: Wasser mit Kaimauer
  b.teil(quader(2.3, 0.04, 1.9), '#3d8fd1', 0.75, BODEN + 0.01, 1.0, { keinSchatten: true, name: 'wasser' });
  for (const [x, z, w, d] of [[0.75, 0.03, 2.3, 0.1], [-0.42, 1.0, 0.1, 1.9]] as const) b.teil(quader(w, 0.16, d), '#9aa3ab', x, BODEN + 0.08, z);
  // kleine Wellen ziehen übers Becken
  b.lebendig(0.75, BODEN + 0.035, 1.0, (u) => {
    for (const [wx, wz, wl] of [[-0.7, -0.6, 0.3], [0.5, -0.7, 0.4], [0.85, 0.1, 0.25], [-0.2, 0.75, 0.35], [0.7, 0.8, 0.3], [-0.75, 0.2, 0.2]] as const) u.teil(quader(wl, 0.006, 0.03), hell, wx, 0, wz, OS);
  }, (obj, zeit) => {
    obj.position.x = Math.sin(zeit * 0.5) * 0.12;
    obj.position.z = Math.sin(zeit * 0.37 + 1) * 0.06;
  });
  // Steg ins Becken mit Pollern, Tau und Angel
  b.teil(quader(0.42, 0.05, 1.5), holz, 0.35, BODEN + 0.14, 1.2);
  for (let i = 0; i < 7; i++) b.teil(quader(0.4, 0.006, 0.012), dunkler(holz, 0.1), 0.35, BODEN + 0.168, 0.55 + i * 0.21);
  for (const z of [0.6, 1.2, 1.8]) for (const x of [0.16, 0.54]) b.teil(zylinder(0.035, 0.035, 0.42, 6), dunkler(holz, 0.1), x, BODEN + 0.1, z);
  b.teil(torus(0.07, 0.02), hell, 0.16, BODEN + 0.19, 1.8, { rx: Math.PI / 2 });
  b.teil(zylinder(0.008, 0.012, 0.8, 4), dunkler(holz, 0.1), 0.48, BODEN + 0.45, 0.75, { rz: -0.9 });
  b.teil(zylinder(0.06, 0.05, 0.1, 8), '#9aa3ab', 0.3, BODEN + 0.22, 0.62);
  // Boot mit lila Streifen – es wippt auf dem Wasser
  wippend(b, 1.2, BODEN + 0.06, 1.35, (u) => {
    u.teil(kastenRund(0.45, 0.16, 1.0, 0.06), hell, 0, 0.08, 0, OS);
    u.teil(giebel(0.45, 0.3, 0.16), hell, 0, 0.08, 0.5, { rx: Math.PI / 2, ...OS });
    u.teil(quader(0.46, 0.04, 1.0), '#8b5cf6', 0, 0.14, 0, OS);
    u.teil(quader(0.3, 0.16, 0.34), '#2b3a55', 0, 0.26, -0.12, OS);
    u.teil(quader(0.32, 0.03, 0.38), hell, 0, 0.35, -0.12, OS);
    u.teil(zylinder(0.015, 0.015, 0.6, 5), hell, 0, 0.48, 0.15, OS);
    u.teil(quader(0.02, 0.1, 0.16), '#8b5cf6', 0, 0.72, 0.07, OS);
    u.teil(quader(0.2, 0.03, 0.08), '#2b3a55', 0, 0.18, 0.3, OS);
  }, { hub: 0.022, tempo: 1.3, schaukel: 0.07, ry: 0.25 });
  // Boje
  wippend(b, 1.65, BODEN + 0.04, 0.42, (u) => {
    u.teil(zylinder(0.07, 0.09, 0.12, 8), '#d2352a', 0, 0.06, 0, OS);
    u.teil(zylinder(0.045, 0.07, 0.1, 8), hell, 0, 0.17, 0, OS);
    u.teil(kugel(0.03, 6, 4), '#d2352a', 0, 0.25, 0, OS);
  }, { hub: 0.03, tempo: 1.7, schaukel: 0.16 });
  // Hafenmeisterei
  b.mit(-0.6, 0, -0.75, 0, () => {
    wand(b, 2.3, 1.45, 1.9, wf, { sockel: '#56606b', gesims: '#2b3a55' });
    tuer(b, -0.55, 0.95, 0, '#2b3a55', { w: 0.45, h: 0.9 });
    fenster(b, 0.45, BODEN + 0.85, 0.95, 0, { w: 0.9, h: 0.6, sprossen: true, rahmen: '#2b3a55', licht: true });
    for (const sx of [-1, 1]) fenster(b, sx * 1.15, BODEN + 0.85, 0, (sx * Math.PI) / 2, { w: 0.55, h: 0.55, rahmen: '#2b3a55' });
    satteldach(b, 2.3, 1.9, 0.75, BODEN + 1.45, '#2b3a55', { giebelFarbe: wf });
    tafel(b, 'HAFEN', 0, BODEN + 1.25, 0.96, 0, 1.1, 0.22, { grund: '#12131f', schrift: '#c4b5fd', rahmen: '#8b5cf6' });
    b.licht(0.45, BODEN + 0.9, 1.2, 1.2);
    const p = schornstein(b, -0.7, BODEN + 1.75, -0.4, 0.5, '#56606b');
    rauch.push(new THREE.Vector3(p.x - 0.6, p.y, p.z - 0.75));
    regenrinne(b, 2.6, BODEN + 1.42, 1.17, 1.07, 0.97);
    // Rettungsring an der Wand
    b.teil(torus(0.11, 0.035), '#d2352a', -0.13, BODEN + 0.85, 0.99);
    for (let k = 0; k < 4; k++) b.teil(quader(0.05, 0.08, 0.02), hell, -0.13 + Math.cos(k * Math.PI / 2 + 0.78) * 0.11, BODEN + 0.85 + Math.sin(k * Math.PI / 2 + 0.78) * 0.11, 1.02, { rz: k * Math.PI / 2 + 0.78 + Math.PI / 2 });
  });
  // Leuchtfeuer hinten rechts (rot-weiß, lila Licht) – der Lichtbalken dreht sich
  b.mit(1.45, BODEN, -1.3, 0, () => {
    b.teil(zylinder(0.32, 0.36, 0.1, 10), '#9aa3ab', 0, 0.05, 0);
    for (let i = 0; i < 4; i++) b.teil(zylinder(0.24 - i * 0.025, 0.26 - i * 0.025, 0.42, 12), i % 2 ? hell : '#d2352a', 0, 0.21 + i * 0.42, 0);
    b.teil(zylinder(0.25, 0.25, 0.04, 12), '#2b3a55', 0, 1.7, 0);
    for (let k = 0; k < 6; k++) b.teil(quader(0.012, 0.16, 0.012), '#2b3a55', Math.cos(k * 1.047) * 0.24, 1.78, Math.sin(k * 1.047) * 0.24);
    b.teil(zylinder(0.17, 0.17, 0.26, 12), '#c4b5fd', 0, 1.82, 0, { leuchten: '#a78bfa' });
    b.teil(kegel(0.22, 0.26, 12), '#2b3a55', 0, 2.08, 0);
    b.teil(kugel(0.03, 6, 4), '#2b3a55', 0, 2.23, 0);
    b.teil(quader(0.14, 0.3, 0.02), '#2b3a55', 0, 0.25, 0.26);
    b.licht(0, 1.82, 0, 2.2);
    drehend(b, 0, 1.82, 0, (u) => u.teil(quader(1.5, 0.05, 0.07), '#c4b5fd', 0, 0, 0, { leuchten: '#a78bfa', transparent: 0.35, ...OS }), { achse: 'y', tempo: 0.9 });
  });
  // Ladekran am Kai: der Ausleger schwenkt mit der Kiste am Haken
  b.mit(-0.95, BODEN, 0.85, 0, () => {
    b.teil(kasten(0.4, 0.14, 0.4, 0.03), '#9aa3ab', 0, 0.07, 0);
    b.teil(quader(0.1, 1.5, 0.1), '#ffc23d', 0, 0.85, 0);
    for (let i = 0; i < 4; i++) b.teil(quader(0.12, 0.02, 0.12), '#2b3a55', 0, 0.35 + i * 0.35, 0);
    pendelnd(b, 0, 1.6, 0, (u) => {
      u.teil(quader(1.35, 0.08, 0.08), '#ffc23d', 0.5, 0.04, 0, OS);
      u.teil(quader(0.75, 0.04, 0.04), '#ffc23d', 0.35, 0.24, 0, { rz: -0.42, ...OS });
      u.teil(quader(0.06, 0.4, 0.06), '#ffc23d', 0, 0.2, 0, OS);
      u.teil(quader(0.22, 0.16, 0.2), '#ffc23d', -0.2, 0.02, 0, OS);
      u.teil(quader(0.012, 0.75, 0.012), '#c58a4a', 1.05, -0.37, 0, OS);
      u.teil(quader(0.26, 0.2, 0.26), '#c58a4a', 1.05, -0.84, 0, OS);
    }, { achse: 'y', winkel: 0.55, tempo: 0.28, ry: -0.35 });
  });
  // Möwen kreisen über dem Becken
  schwarm(b, 0.75, BODEN + 2.4, 0.8, [[1.2, 0, 0], [0.8, 2.6, 0.5], [1.5, 4.3, -0.3]], F.weiss, 0.55);
  // Poller, Fässer, Netz, Anker und Kisten
  for (const x of [-0.15, 1.75]) {
    b.teil(zylinder(0.07, 0.08, 0.2, 8), '#30343b', x, BODEN + 0.1, 0.2);
    b.teil(zylinder(0.09, 0.09, 0.03, 8), '#30343b', x, BODEN + 0.2, 0.2);
  }
  for (const [fx, fz, s] of [[-1.95, 0.35, 1], [-1.7, 0.15, 0.85]] as const) {
    b.teil(zylinder(0.15 * s, 0.13 * s, 0.34 * s, 10), holz, fx, BODEN + 0.17 * s, fz);
    for (const yy of [0.07, 0.27]) b.teil(zylinder(0.155 * s, 0.155 * s, 0.03, 10), '#30343b', fx, BODEN + yy * s, fz);
  }
  b.mit(-2.0, BODEN, 1.0, 0.4, () => {
    b.teil(quader(0.04, 0.5, 0.04), '#30343b', 0, 0.27, 0, { rz: 0.25 });
    b.teil(quader(0.24, 0.04, 0.04), '#30343b', -0.05, 0.47, 0, { rz: 0.25 });
    b.teil(torus(0.16, 0.025), '#30343b', 0.06, 0.12, 0);
  });
  for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) b.teil(quader(0.1, 0.012, 0.1), dunkler(holz, 0.1), -1.3 + i * 0.1, BODEN + 0.012, 1.85 + (j - 2) * 0.1 - 0.35);
  kiste(b, -1.6, 1.4, 0.9);
  kiste(b, -1.25, 1.65, 0.7);
  busch(b, -1.85, -1.85, 0.8, rnd);
  laterne(b, -2.02, -0.6);
  return { rauch, hoehe: BODEN + 2.6 };
};

/** E284: Schachfigur aus Grundformen (Fuß auf y = 0, Höhe ≈ 0,5·s) – für Gartenschach und Wetterfahne */
export function schachfigur(b: Bausatz, art: 'bauer' | 'turm' | 'springer' | 'laeufer' | 'dame' | 'koenig', x: number, y: number, z: number, farbe: string, s = 1, ry = 0) {
  b.mit(x, y, z, ry, () => {
    const fuss = dunkler(farbe, 0.05);
    b.teil(zylinder(0.13, 0.15, 0.05, 12), fuss, 0, 0.025, 0);
    b.teil(zylinder(0.11, 0.12, 0.03, 12), farbe, 0, 0.065, 0);
    if (art === 'bauer') {
      b.teil(zylinder(0.05, 0.09, 0.16, 10), farbe, 0, 0.16, 0);
      b.teil(zylinder(0.075, 0.075, 0.025, 10), fuss, 0, 0.25, 0);
      b.teil(kugel(0.07, 10, 8), farbe, 0, 0.31, 0);
      return;
    }
    if (art === 'turm') {
      b.teil(zylinder(0.08, 0.1, 0.26, 10), farbe, 0, 0.21, 0);
      b.teil(zylinder(0.11, 0.09, 0.06, 10), fuss, 0, 0.37, 0);
      for (let k = 0; k < 5; k++) b.teil(quader(0.05, 0.06, 0.05), farbe, Math.cos((k * 2 * Math.PI) / 5) * 0.085, 0.43, Math.sin((k * 2 * Math.PI) / 5) * 0.085);
      return;
    }
    if (art === 'springer') {
      b.teil(zylinder(0.07, 0.1, 0.12, 10), farbe, 0, 0.14, 0);
      b.teil(quader(0.1, 0.24, 0.13), farbe, 0, 0.3, -0.01, { rx: -0.25 });
      b.teil(quader(0.09, 0.09, 0.2), farbe, 0, 0.4, 0.05, { rx: 0.35 });
      b.teil(quader(0.07, 0.04, 0.06), fuss, 0, 0.36, 0.16, { rx: 0.35 });
      for (const sx of [-1, 1]) b.teil(kegel(0.02, 0.07, 4), farbe, sx * 0.03, 0.47, -0.04);
      b.teil(quader(0.03, 0.16, 0.05), fuss, 0, 0.32, -0.09, { rx: -0.25 }); // Mähne
      return;
    }
    // Läufer, Dame, König: schlanker Körper mit Kragen
    const h = art === 'laeufer' ? 0.24 : 0.3;
    b.teil(zylinder(0.05, 0.1, h, 12), farbe, 0, 0.08 + h / 2, 0);
    b.teil(zylinder(0.085, 0.085, 0.025, 12), fuss, 0, 0.09 + h, 0);
    if (art === 'laeufer') {
      b.teil(kugel(0.075, 10, 8), farbe, 0, 0.42, 0, { sy: 1.35 });
      b.teil(quader(0.012, 0.06, 0.16), fuss, 0.02, 0.44, 0, { rz: 0.6 });
      b.teil(kugel(0.025, 6, 4), farbe, 0, 0.53, 0);
    } else if (art === 'dame') {
      b.teil(zylinder(0.1, 0.06, 0.09, 12), farbe, 0, 0.45, 0);
      for (let k = 0; k < 7; k++) b.teil(kugel(0.022, 6, 4), fuss, Math.cos((k * 2 * Math.PI) / 7) * 0.09, 0.5, Math.sin((k * 2 * Math.PI) / 7) * 0.09);
      b.teil(kugel(0.04, 8, 6), farbe, 0, 0.53, 0);
    } else {
      b.teil(zylinder(0.095, 0.06, 0.1, 12), farbe, 0, 0.45, 0);
      b.teil(quader(0.035, 0.14, 0.035), fuss, 0, 0.57, 0);
      b.teil(quader(0.1, 0.035, 0.035), fuss, 0, 0.59, 0);
    }
  }, s);
}

/** E284: Schachhaus – Haus mit einem Turm in Form der Turm-Figur, davor Gartenschach, Springer als Wetterfahne */
const schachhaus: Bauer = (b, _g, rnd) => {
  grundstueck(b, 'rasen');
  const wf = '#efe6d2';
  const dach = '#33343c';
  const hell = '#f4efe4';
  const dunkel = '#2b2b30';
  const rauch: THREE.Vector3[] = [];
  // Klubhaus hinten links
  b.mit(-0.55, 0, -0.95, 0, () => {
    wand(b, 2.4, 1.35, 1.6, wf, { sockel: '#6b6258', gesims: dunkel });
    tuer(b, 0.55, 0.8, 0, dunkel, { w: 0.42, h: 0.85 });
    fenster(b, -0.45, BODEN + 0.78, 0.8, 0, { w: 0.7, h: 0.55, sprossen: true, rahmen: dunkel, licht: true, vorhang: F.hell });
    for (const sx of [-1, 1]) fenster(b, sx * 1.2, BODEN + 0.78, 0, (sx * Math.PI) / 2, { w: 0.5, h: 0.5, rahmen: dunkel });
    satteldach(b, 2.4, 1.6, 0.7, BODEN + 1.35, dach, { giebelFarbe: wf });
    tafel(b, 'SCHACH', -0.1, BODEN + 1.17, 0.81, 0, 1.0, 0.2, { grund: dunkel, schrift: hell, rahmen: '#b08d57' });
    // Schachbrett-Fries unter der Traufe
    for (let i = 0; i < 16; i++) b.teil(quader(0.15, 0.08, 0.02), i % 2 ? dunkel : hell, -1.125 + i * 0.15, BODEN + 1.3, 0.81);
    b.licht(-0.45, BODEN + 0.8, 1.05, 1.2);
    const p = schornstein(b, -0.75, BODEN + 1.6, -0.35, 0.55, '#6b6258');
    rauch.push(new THREE.Vector3(p.x - 0.55, p.y, p.z - 0.95));
    regenrinne(b, 2.6, BODEN + 1.33, 0.97, 0.87, 0.81);
  });
  // Turm hinten rechts: geformt wie die Turm-Figur (Fuß, Schaft, Kragen, Zinnen), Fenster schauen nach vorn
  b.mit(1.45, BODEN, -1.15, 0, () => {
    b.teil(zylinder(0.68, 0.74, 0.18, 16), '#6b6258', 0, 0.09, 0);
    b.teil(zylinder(0.6, 0.66, 0.12, 16), hell, 0, 0.24, 0);
    b.teil(zylinder(0.48, 0.56, 1.75, 16), hell, 0, 1.17, 0);
    for (const y of [0.55, 1.15, 1.75]) b.teil(zylinder(0.53, 0.53, 0.05, 16), '#d8cdb6', 0, y, 0, { keinSchatten: true });
    b.teil(zylinder(0.66, 0.5, 0.26, 16), hell, 0, 2.17, 0);
    b.teil(zylinder(0.6, 0.6, 0.06, 16), dach, 0, 2.31, 0, { name: 'dach' });
    for (let k = 0; k < 8; k++) {
      const a = (k * 2 * Math.PI) / 8;
      b.teil(quader(0.26, 0.24, 0.16), hell, Math.cos(a) * 0.56, 2.42, Math.sin(a) * 0.56, { ry: -a });
      b.teil(quader(0.27, 0.03, 0.17), dach, Math.cos(a) * 0.56, 2.555, Math.sin(a) * 0.56, { ry: -a, name: 'dach2' });
    }
    for (const y of [0.85, 1.5]) fenster(b, 0, y, 0.53, 0, { w: 0.3, h: 0.42, rahmen: dunkel, licht: y > 1 });
    fenster(b, 0.53, 1.2, 0, Math.PI / 2, { w: 0.26, h: 0.38, rahmen: dunkel });
    b.licht(0, 1.5, 0.75, 1.0);
    // Wetterfahne: ein Springer, der sich im Wind dreht
    b.teil(zylinder(0.015, 0.02, 0.5, 6), dunkel, 0, 2.55, 0);
    drehend(b, 0, 2.78, 0, (u) => {
      schachfigur(u, 'springer', 0, 0, 0, '#c9a227', 0.7);
      u.teil(quader(0.4, 0.015, 0.015), '#c9a227', 0, 0.04, 0);
    }, { achse: 'y', tempo: 0.35 });
  });
  // Gartenschach vorne links: 8 × 8 Platten, große Figuren aus einer typischen Stellung
  const feld = 0.2;
  const bx = -0.75;
  const bz = 1.1;
  b.teil(kasten(feld * 8 + 0.12, 0.04, feld * 8 + 0.12, 0.02), '#8a7a62', bx, BODEN + 0.02, bz);
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 8; j++) b.teil(quader(feld - 0.012, 0.02, feld - 0.012), (i + j) % 2 ? '#6e5a44' : '#f1e6cf', bx - 0.7 + i * feld, BODEN + 0.045, bz - 0.7 + j * feld, { keinSchatten: true });
  const auf = (i: number, j: number) => [bx - 0.7 + i * feld, BODEN + 0.055, bz - 0.7 + j * feld] as const;
  const weiss = '#f6f1e6';
  const schwarz = '#2a2a2e';
  const stellung: [Parameters<typeof schachfigur>[1], number, number, string][] = [
    ['koenig', 6, 7, weiss], ['turm', 5, 7, weiss], ['bauer', 5, 6, weiss], ['bauer', 6, 6, weiss], ['bauer', 7, 5, weiss], ['springer', 2, 5, weiss], ['dame', 3, 4, weiss],
    ['koenig', 6, 0, schwarz], ['turm', 0, 0, schwarz], ['bauer', 0, 1, schwarz], ['bauer', 5, 1, schwarz], ['bauer', 6, 1, schwarz], ['laeufer', 4, 2, schwarz], ['springer', 5, 2, schwarz],
  ];
  for (const [art, i, j, f] of stellung) {
    const [x, y, z] = auf(i, j);
    schachfigur(b, art, x, y, z, f, 0.62, f === schwarz ? Math.PI : 0);
  }
  // ein geschlagener Bauer liegt neben dem Brett, ein Schiedsrichter-Bauer wippt ungeduldig
  b.teil(zylinder(0.035, 0.06, 0.1, 8), schwarz, bx - 1.0, BODEN + 0.05, bz + 0.5, { rz: Math.PI / 2 });
  wippend(b, bx + 1.02, BODEN, bz - 0.55, (u) => schachfigur(u, 'bauer', 0, 0, 0, weiss, 0.75), { hub: 0.04, tempo: 1.6, schaukel: 0.08 });
  // Zuschauerbank und Uhr-Tischchen rechts neben dem Brett
  parkbank(b, 1.35, 0.55, -Math.PI / 2);
  b.mit(1.05, BODEN, 1.45, 0, () => {
    b.teil(zylinder(0.04, 0.06, 0.36, 8), dunkel, 0, 0.18, 0);
    b.teil(zylinder(0.22, 0.22, 0.04, 12), '#8a5a32', 0, 0.38, 0);
    // Schachuhr: zwei Zifferblätter, der Knopf wippt
    b.teil(quader(0.2, 0.09, 0.08), '#8a5a32', 0, 0.45, 0);
    for (const sx of [-1, 1]) b.teil(zylinder(0.032, 0.032, 0.01, 10), hell, sx * 0.05, 0.46, 0.042, { rx: Math.PI / 2 });
    pulsierend(b, 0.05, 0.5, 0, (u) => u.teil(zylinder(0.012, 0.012, 0.03, 6), '#d2352a', 0, 0.015, 0), { von: 0.6, bis: 1, tempo: 2, nurY: true });
  });
  katze(b, 0.3, BODEN + 0.04, 0.4, -0.8, '#3a3a40');
  laterne(b, 2.0, 1.95);
  busch(b, -2.0, -0.05, 0.7, rnd);
  busch(b, 0.6, -1.95, 0.6, rnd);
  kuebel(b, 0.45, -0.05, 'kugel', 0.9);
  return { rauch, hoehe: BODEN + 3.2 };
};

/** E270: die klassischen Gebäude – stil/klassisch.ts verpackt sie unverändert */
export const BAUER: Record<string, Bauer> = {
  rathaus,
  uni,
  bibliothek,
  post,
  marktplatz,
  corpshaus,
  bank,
  boerse,
  einkaufsladen,
  kirchturm,
  codehaus,
  atelier,
  hafen,
  schachhaus,
};

export const KLASSIK_HAUS: Bauer = (b, g, rnd) => haus(b, g, rnd);
export const KLASSIK_BAUSTELLE: Bauer = (b, g, rnd) => baustelle(b, g, rnd);

export function modellArt(g: Gebaeude): string {
  if (g.status === 'geschlossen' || g.fehler) return 'baustelle';
  const k = g.id.toLowerCase().replace(/ö/g, 'oe').replace(/ä/g, 'ae').replace(/ü/g, 'ue').replace(/[^a-z]/g, '');
  return BAUER[k] ? k : 'haus';
}

export function gebaeudeModell(g: Gebaeude): Modell {
  const b = new Bausatz();
  const art = modellArt(g);
  const bauer = art === 'baustelle' ? baustelle : (BAUER[art] ?? haus);
  const { rauch, hoehe, zeiger } = bauer(b, g, zufallAus(g.id));
  const lichter = [...b.lichter];
  const gruppe = b.fertig();
  for (const o of zeiger?.objekte ?? []) gruppe.add(o);
  return { gruppe, rauch, hoehe, lichter, ...(zeiger ? { zeiger } : {}) };
}

// ---- Häuschen und kleine Deko (E72) -----------------------------------------------------------------

const HAEUSCHEN_DACH = ['#b5523b', '#c0633f', '#8a5a32', '#4f5d75', '#3b6fd8', '#2f8f8f', '#7a5c99', '#9a4a3a'];

/**
 * Kleines Wohnhaus auf 2 × 2 Feldern, Eingang nach +z (lokal). Aussehen fest aus der Position: Wand-/Dachfarbe,
 * Dachform (trauf-/giebelständig, Zeltdach), Schornstein, Fensterläden, Blumenkästen, Fachwerk.
 */
function haeuschen(b: Bausatz, x: number, z: number, ry: number) {
  const rnd = zufallAus(`haeuschen:${Math.round(x * 8)},${Math.round(z * 8)}`);
  const fachwerk = rnd() < 0.2;
  const wf = fachwerk ? '#f7f1e3' : WANDFARBEN[Math.floor(rnd() * WANDFARBEN.length)]!;
  const dach = HAEUSCHEN_DACH[Math.floor(rnd() * HAEUSCHEN_DACH.length)]!;
  const laden = rnd() < 0.55 ? LADENFARBEN[Math.floor(rnd() * LADENFARBEN.length)]! : undefined;
  const form = rnd();
  const kaesten = rnd() < 0.45;
  const w = 1.6 + Math.round(rnd() * 2) * 0.12;
  const d = 1.3;
  const h = rnd() < 0.3 ? 1.3 : 1.1;
  const tuerFarbe = laden ?? (rnd() < 0.5 ? F.holz : '#5a3a8a');
  // Haus auf den Boden der Deko-Felder (die Bauteile rechnen ab BODEN)
  b.mit(x, -BODEN + 0.03, z, ry, () => {
    b.mit(0, 0, -0.2, 0, () => {
      wand(b, w, h, d, wf, { sockel: F.steinDunkel });
      if (fachwerk)
        for (const s of [-1, 1]) {
          const zf = s * (d / 2 + 0.012);
          for (const fx of [-w / 2 + 0.05, -0.32, 0.32, w / 2 - 0.05]) b.teil(quader(0.06, h - 0.2, 0.025), F.holzDunkel, fx, BODEN + 0.1 + (h - 0.2) / 2 + 0.1, zf);
          b.teil(quader(w, 0.06, 0.025), F.holzDunkel, 0, BODEN + h * 0.55, zf);
          for (const sx of [-1, 1]) b.teil(quader(0.05, 0.5, 0.02), F.holzDunkel, sx * (w / 2 - 0.2), BODEN + h * 0.32, zf, { rz: sx * 0.6 });
        }
      const fy = BODEN + 0.62;
      for (const fx of [-w / 4 - 0.08, w / 4 + 0.08]) fenster(b, fx, fy, d / 2, 0, { w: 0.3, h: 0.36, laden, kasten: kaesten });
      for (const fx of [-w / 4, w / 4]) fenster(b, fx, fy, -d / 2, Math.PI, { w: 0.3, h: 0.36, laden });
      for (const s of [-1, 1]) fenster(b, (s * w) / 2, fy, 0, (s * Math.PI) / 2, { w: 0.28, h: 0.36, laden });
      tuer(b, 0, d / 2, 0, tuerFarbe, { w: 0.38, h: 0.76, vordach: rnd() < 0.5 ? dach : undefined });
      if (form < 0.45) {
        // traufständig: First parallel zur Straße
        satteldach(b, w, d, 0.62, BODEN + h, dach, { ueberstand: 0.14, giebelFarbe: wf });
      } else if (form < 0.8) {
        // giebelständig: Giebel zur Straße, mit kleinem Rundfenster
        b.mit(0, 0, 0, Math.PI / 2, () => satteldach(b, d, w, 0.7, BODEN + h, dach, { ueberstand: 0.14, giebelFarbe: wf }));
        b.teil(scheibe(0.1, 14), F.glas, 0, BODEN + h + 0.24, d / 2 + 0.05, { rx: Math.PI / 2, glanz: true, keinSchatten: true });
        b.teil(torus(0.1, 0.02), F.rahmen, 0, BODEN + h + 0.24, d / 2 + 0.055);
      } else {
        // Zeltdach
        b.teil(kasten(w + 0.24, 0.06, d + 0.24, 0.02), F.rahmen, 0, BODEN + h + 0.02, 0);
        b.teil(pyramide(1, 0.72), dach, 0, BODEN + h + 0.05 + 0.36, 0, { sx: w + 0.3, sz: d + 0.3, flach: true, name: 'dach' });
      }
      if (rnd() < 0.65) schornstein(b, (w / 2 - 0.35) * (rnd() < 0.5 ? -1 : 1), BODEN + h + 0.15, -0.3, 0.55);
    });
    // Gartenweg aus Trittplatten zur Straße
    for (let i = 0; i < 3; i++) b.teil(kasten(0.28, 0.04, 0.2, 0.02), '#d8d0c2', (i % 2 ? 0.04 : -0.04), BODEN + 0.0, 0.72 + i * 0.22, { keinSchatten: true });
    if (rnd() < 0.5) busch(b, w / 2 + 0.05, 0.75, 0.55, rnd);
    // E270: Stufe mit Fußmatte, Blumentopf an der Tür, Wandlaterne, dazu je nach Haus Bank, Fahrrad, Regentonne oder Wäsche
    b.teil(quader(0.5, 0.05, 0.16), F.stein, 0, BODEN + 0.025, 0.52);
    b.teil(quader(0.3, 0.012, 0.1), tuerFarbe, 0, BODEN + 0.056, 0.53);
    kuebel(b, -0.36, 0.56, rnd() < 0.5 ? 'blumen' : 'kugel', 0.55);
    b.teil(quader(0.05, 0.08, 0.05), F.lampe, 0.3, BODEN + 0.8, 0.48, { leuchten: '#ffcc55' });
    b.teil(quader(0.07, 0.02, 0.07), F.dunkel, 0.3, BODEN + 0.85, 0.48);
    const extra = Math.floor(rnd() * 5);
    if (extra === 0) b.mit(-w / 2 + 0.38, BODEN, 0.6, 0, () => {
      for (const s of [-1, 1]) b.teil(quader(0.03, 0.14, 0.14), F.dunkel, s * 0.2, 0.07, 0);
      b.teil(quader(0.5, 0.03, 0.16), F.holz, 0, 0.15, 0);
      b.teil(quader(0.5, 0.14, 0.025), F.holz, 0, 0.27, -0.07);
    });
    else if (extra === 1) fahrrad(b, w / 2 - 0.3, 0.6, 0.15, tuerFarbe, BODEN, true);
    else if (extra === 2) {
      b.teil(zylinder(0.12, 0.1, 0.3, 8), '#3aa0ff', w / 2 + 0.16, BODEN + 0.15, 0.2);
      b.teil(zylinder(0.125, 0.125, 0.025, 8), F.dunkel, w / 2 + 0.16, BODEN + 0.3, 0.2);
    } else if (extra === 3) {
      for (const s of [-1, 1]) b.teil(quader(0.03, 0.6, 0.03), F.holz, -w / 2 - 0.2, BODEN + 0.3, -0.2 + s * 0.35);
      b.teil(quader(0.008, 0.008, 0.7), F.hell, -w / 2 - 0.2, BODEN + 0.58, -0.2);
      wehend(b, -w / 2 - 0.2, BODEN + 0.58, -0.2, (u) => {
        u.teil(quader(0.012, 0.22, 0.2), F.weiss, 0, -0.11, -0.18, OS);
        u.teil(quader(0.012, 0.16, 0.16), F.weiss, 0, -0.08, 0.14, OS);
      }, { achse: 'z', staerke: 0.2, tempo: 1.5 });
    } else if (form < 0.8 && fachwerk === false) wetterhahn(b, 0, BODEN + h + 0.72, -0.2);
  });
}

function gartenhuette(b: Bausatz, x: number, z: number, ry: number, rnd: () => number) {
  const holz = rnd() < 0.5 ? '#9b6a3e' : '#6f8f5a';
  b.mit(x, -BODEN, z, ry, () => {
    b.teil(kasten(0.86, 0.06, 0.74, 0.01), F.stein, 0, BODEN + 0.03, 0);
    b.teil(kasten(0.72, 0.58, 0.6, 0.02), holz, 0, BODEN + 0.35, 0);
    for (let i = -3; i <= 3; i++) b.teil(quader(0.012, 0.56, 0.008), dunkler(holz, 0.1), i * 0.1, BODEN + 0.35, 0.304, { keinSchatten: true });
    b.teil(kasten(0.26, 0.46, 0.03, 0.01), dunkler(holz, 0.12), -0.14, BODEN + 0.3, 0.31);
    b.teil(kugel(0.018, 6, 4), F.gold, -0.05, BODEN + 0.3, 0.33, { metall: true });
    fenster(b, 0.36, BODEN + 0.42, 0, Math.PI / 2, { w: 0.2, h: 0.18, sprossen: false });
    satteldach(b, 0.72, 0.6, 0.24, BODEN + 0.64, '#5f6f8a', { ueberstand: 0.07, giebelFarbe: holz });
    // E270: Rechen und Spaten lehnen an der Wand, Gießkanne, Tontopf, Schubkarre
    b.teil(quader(0.02, 0.6, 0.02), F.holz, 0.2, BODEN + 0.33, 0.33, { rx: -0.12 });
    b.teil(quader(0.14, 0.02, 0.02), F.metall, 0.2, BODEN + 0.05, 0.37);
    b.teil(quader(0.02, 0.5, 0.02), F.holz, 0.08, BODEN + 0.28, 0.33, { rx: -0.12 });
    b.teil(quader(0.08, 0.12, 0.012), F.metall, 0.08, BODEN + 0.07, 0.36);
    b.teil(zylinder(0.06, 0.07, 0.12, 8), '#3f7a4a', -0.42, BODEN + 0.09, 0.3);
    b.teil(quader(0.14, 0.02, 0.02), '#3f7a4a', -0.5, BODEN + 0.14, 0.3, { rz: -0.6 });
    b.teil(zylinder(0.07, 0.05, 0.1, 8), F.ton, 0.46, BODEN + 0.08, 0.28);
    b.teil(ikosaeder(0.07, 0), F.gruenHell, 0.46, BODEN + 0.17, 0.28, { flach: true });
  });
}

function gartenzaun(b: Bausatz, x: number, z: number, ry: number, rnd: () => number) {
  const farbe = rnd() < 0.6 ? '#f4efe4' : '#a8703a';
  const l = FELD;
  b.mit(x, 0, z, ry, () => {
    for (const s of [-1, 1]) b.teil(quader(0.07, 0.5, 0.07), dunkler(farbe, 0.08), s * (l / 2 - 0.04), 0.25, 0);
    for (const y of [0.17, 0.36]) b.teil(quader(l - 0.04, 0.04, 0.03), farbe, 0, y, -0.03);
    for (let i = 0; i < 7; i++) {
      const px = -l / 2 + 0.16 + i * ((l - 0.32) / 6);
      b.teil(quader(0.07, 0.4, 0.025), farbe, px, 0.2, 0);
      b.teil(pyramide(0.07, 0.07), farbe, px, 0.435, 0, { sz: 0.36 });
    }
    // E270: Sonnenblume oder Kletterrose am Zaun
    if (jahreszeit() !== 'winter') {
      const art = rnd();
      if (art < 0.35) {
        b.teil(quader(0.018, 0.62, 0.018), F.gruen, 0.25, 0.31, 0.07);
        b.teil(zylinder(0.085, 0.085, 0.02, 8), F.gelb, 0.25, 0.64, 0.085, { rx: Math.PI / 2 - 0.3 });
        b.teil(zylinder(0.04, 0.04, 0.025, 6), '#7a4a28', 0.25, 0.64, 0.092, { rx: Math.PI / 2 - 0.3 });
      } else if (art < 0.7) {
        for (let i = 0; i < 5; i++) {
          b.teil(ikosaeder(0.06, 0), F.gruen, -0.4 + i * 0.12, 0.2 + (i % 3) * 0.08, 0.035, { flach: true });
          b.teil(kugel(0.03, 5, 4), F.blumen[0]!, -0.37 + i * 0.12, 0.26 + (i % 3) * 0.08, 0.06);
        }
      }
    }
  });
}

function steinmauer(b: Bausatz, x: number, z: number, ry: number, rnd: () => number) {
  const grau = ['#a7a196', '#b8b1a4', '#958f84', '#c3bcaf'];
  const l = FELD;
  b.mit(x, 0, z, ry, () => {
    for (let r = 0; r < 3; r++) {
      let px = -l / 2 + (r % 2 ? 0.08 : 0);
      while (px < l / 2 - 0.05) {
        const lang = Math.min(0.2 + rnd() * 0.16, l / 2 - px);
        b.teil(kasten(lang - 0.02, 0.13, 0.3 - r * 0.03, 0.03), grau[Math.floor(rnd() * grau.length)]!, px + lang / 2, 0.07 + r * 0.13, 0, { flach: true });
        px += lang;
      }
    }
    for (let i = 0; i < 3; i++) b.teil(ikosaeder(0.07, 0), '#6f9e4a', -0.4 + i * 0.35 + rnd() * 0.1, 0.42, 0, { flach: true, sy: 0.5 });
    // E270: Mohn am Mauerfuß, ein Tontopf obenauf
    if (jahreszeit() !== 'winter') for (let i = 0; i < 4; i++) {
      b.teil(quader(0.012, 0.16, 0.012), F.gruen, -0.45 + i * 0.3, 0.08, 0.2);
      b.teil(kugel(0.035, 5, 4), F.rot, -0.45 + i * 0.3, 0.18, 0.2);
    }
    b.teil(zylinder(0.06, 0.045, 0.09, 8), F.ton, 0.3, 0.46, 0);
    b.teil(ikosaeder(0.06, 0), F.gruenHell, 0.3, 0.54, 0, { flach: true });
  });
}

function briefkasten(b: Bausatz, x: number, z: number, ry: number, rnd: () => number) {
  const farbe = ['#c0392b', '#2f5d3a', '#33467a', '#e8a33d'][Math.floor(rnd() * 4)]!;
  b.mit(x, 0, z, ry, () => {
    b.teil(quader(0.07, 0.72, 0.07), F.holzDunkel, 0, 0.36, -0.05);
    b.teil(kasten(0.22, 0.18, 0.32, 0.04), farbe, 0, 0.8, 0);
    b.teil(zylinder(0.11, 0.11, 0.32, 12), farbe, 0, 0.89, 0, { rx: Math.PI / 2 });
    b.teil(quader(0.12, 0.02, 0.01), F.dunkel, 0, 0.82, 0.165);
    b.teil(quader(0.02, 0.18, 0.02), '#e8413c', 0.12, 0.92, -0.06);
    b.teil(quader(0.02, 0.07, 0.1), '#e8413c', 0.12, 0.98, -0.02);
    b.teil(ikosaeder(0.12, 1), '#5dbb4a', 0.12, 0.08, 0.1, { flach: true });
    // E270: Zeitungsrolle, Hausnummer, Blümchen
    b.teil(zylinder(0.03, 0.03, 0.2, 6), F.hell, 0, 0.68, 0.04, { rx: Math.PI / 2 });
    b.teil(quader(0.08, 0.06, 0.008), F.hell, 0, 0.78, 0.166);
    for (let i = 0; i < 3; i++) b.teil(kugel(0.03, 5, 4), F.blumen[1 + (i % 2)]!, -0.12 + i * 0.07, 0.05, 0.14 - i * 0.05);
  });
}

function blumenkuebel(b: Bausatz, x: number, z: number, rnd: () => number) {
  const n = 1 + Math.floor(rnd() * 3);
  const plaetze: [number, number, number][] = [[0, 0, 1], [0.3, 0.22, 0.75], [-0.28, 0.25, 0.65]];
  for (let i = 0; i < n; i++) {
    const [dx, dz, s] = plaetze[i]!;
    b.mit(x + dx, 0, z + dz, 0, () => {
      b.teil(zylinder(0.17, 0.12, 0.28, 12), '#c4683f', 0, 0.14, 0);
      b.teil(zylinder(0.19, 0.19, 0.04, 12), '#b55a34', 0, 0.28, 0);
      b.teil(scheibe(0.16, 12), F.erde, 0, 0.29, 0, { keinSchatten: true });
      if (rnd() < 0.4) b.teil(kugel(0.2, 10, 8), '#4f9e3f', 0, 0.45, 0, { flach: true });
      else {
        b.teil(ikosaeder(0.15, 1), '#5dbb4a', 0, 0.38, 0, { flach: true });
        for (let k = 0; k < 5; k++) b.teil(kugel(0.04, 6, 4), F.blumen[Math.floor(rnd() * F.blumen.length)]!, Math.cos(k * 1.3) * 0.12, 0.45 + (k % 2) * 0.04, Math.sin(k * 1.3) * 0.12);
      }
    }, s);
  }
}

function holzstapel(b: Bausatz, x: number, z: number, ry: number, rnd: () => number) {
  b.mit(x, 0, z, ry, () => {
    for (let r = 0; r < 3; r++)
      for (let i = 0; i < 4 - r; i++) {
        const px = -0.27 + r * 0.09 + i * 0.18;
        const py = 0.09 + r * 0.155;
        b.teil(zylinder(0.085, 0.085, 0.62, 8), '#7a4a28', px, py, -0.1, { rx: Math.PI / 2 });
        b.teil(zylinder(0.07, 0.07, 0.63, 8), '#d9b07a', px, py, -0.1, { rx: Math.PI / 2, keinSchatten: true });
      }
    // Hackklotz mit Beil
    b.teil(zylinder(0.15, 0.16, 0.22, 10), '#8a5a32', 0.32, 0.11, 0.38);
    b.teil(scheibe(0.14, 10), '#d9b07a', 0.32, 0.225, 0.38, { keinSchatten: true });
    b.teil(quader(0.03, 0.3, 0.03), F.holz, 0.32, 0.36, 0.38, { rz: 0.4 });
    b.teil(kasten(0.12, 0.08, 0.025, 0.01), '#8892a0', 0.27, 0.48, 0.38, { rz: 0.4, metall: true });
    // E270: Scheite am Klotz, Abdeckbrett auf dem Stapel, Sägespäne
    for (const [sx, sz, sr] of [[0.52, 0.3, 0.4], [0.5, 0.5, 1.3], [0.15, 0.5, 2.2]] as const) b.teil(quader(0.2, 0.06, 0.07), '#d9b07a', sx, 0.035, sz, { ry: sr });
    b.teil(quader(0.8, 0.025, 0.7), F.holzDunkel, 0, 0.5, -0.1, { rz: 0.05 });
    for (let i = 0; i < 6; i++) b.teil(quader(0.03, 0.006, 0.02), '#d9b07a', 0.2 + Math.cos(i * 2.4) * 0.16, 0.006, 0.4 + Math.sin(i * 2.4) * 0.2, { ry: i });
    void rnd;
  });
}

function wegweiser(b: Bausatz, x: number, z: number, ry: number, rnd: () => number) {
  const farben = ['#2f8f8f', '#e8a33d', '#3b6fd8', '#b5523b', '#3fa63a'];
  b.mit(x, 0, z, ry, () => {
    b.teil(zylinder(0.04, 0.05, 1.25, 8), F.holz, 0, 0.62, 0);
    b.teil(kugel(0.06, 8, 6), F.holzDunkel, 0, 1.27, 0);
    for (let i = 0; i < 4; i++) b.teil(ikosaeder(0.07, 0), '#a7a196', Math.cos(i * 1.7) * 0.12, 0.04, Math.sin(i * 1.7) * 0.12, { flach: true, sy: 0.7 });
    b.teil(ikosaeder(0.1, 0), F.gruenHell, 0.2, 0.05, 0.12, { flach: true, sy: 0.6 });
    for (let i = 0; i < 3; i++) {
      const winkel = (i - 1) * 1.1 + rnd() * 0.4;
      const richtung = i % 2 ? -1 : 1;
      b.mit(0, 1.08 - i * 0.17, 0, winkel, () => {
        const f = farben[Math.floor(rnd() * farben.length)]!;
        b.teil(kasten(0.46, 0.11, 0.03, 0.01), f, richtung * 0.27, 0, 0);
        b.teil(giebel(0.13, 0.09, 0.03), f, richtung * 0.5, 0, 0, { rz: -richtung * Math.PI / 2 });
        b.teil(quader(0.3, 0.015, 0.035), '#ffffff', richtung * 0.26, 0, 0, { keinSchatten: true });
      });
    }
  });
}

function bienenstock(b: Bausatz, x: number, z: number, ry: number, rnd: () => number) {
  b.mit(x, 0, z, ry, () => {
    for (const [lx, lz] of [[-0.32, -0.15], [0.32, -0.15], [-0.32, 0.15], [0.32, 0.15]] as const) b.teil(quader(0.05, 0.2, 0.05), F.holzDunkel, lx, 0.1, lz);
    b.teil(kasten(0.82, 0.05, 0.42, 0.01), F.holz, 0, 0.22, 0);
    for (const sx of [-0.2, 0.2]) {
      for (let s = 0; s < 3; s++) b.teil(kasten(0.32, 0.13, 0.3, 0.02), s % 2 ? '#fff4cf' : '#f2d06b', sx, 0.31 + s * 0.13, 0);
      b.teil(kasten(0.38, 0.05, 0.36, 0.01), '#8a5a32', sx, 0.66, 0);
      b.teil(quader(0.14, 0.02, 0.01), '#3a2a20', sx, 0.27, 0.152);
    }
    // ein paar Bienen und Blumen
    // E270: die Bienen schwirren um die Stöcke
    b.lebendig(0, 0.6, 0.15, (u) => {
      for (let i = 0; i < 7; i++) u.teil(kugel(0.02, 5, 3), F.gelb, Math.cos(i * 0.9) * (0.25 + (i % 3) * 0.12), (rnd() - 0.5) * 0.4, Math.sin(i * 0.9) * (0.2 + (i % 2) * 0.12), OS);
    }, (obj, t) => {
      obj.rotation.y = t * 1.7;
      obj.rotation.x = Math.sin(t * 2.3) * 0.2;
      obj.position.y = 0.6 + Math.sin(t * 3.1) * 0.04;
    });
    b.teil(zylinder(0.07, 0.06, 0.1, 8), '#f2d06b', 0.52, 0.05, 0.3);
    b.teil(zylinder(0.075, 0.075, 0.02, 8), F.holzDunkel, 0.52, 0.11, 0.3);
    for (let i = 0; i < 6; i++) b.teil(kugel(0.04, 6, 4), F.blumen[i % F.blumen.length]!, -0.45 + i * 0.18, 0.06, 0.42);
  });
}

function teich(b: Bausatz, x: number, z: number, rnd: () => number) {
  b.mit(x, 0, z, 0, () => {
    b.teil(scheibe(0.5, 20), F.erde, 0, 0.012, 0, { keinSchatten: true });
    b.teil(scheibe(0.46, 20), '#59c3ef', 0, 0.04, 0, { glanz: true, keinSchatten: true });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + rnd() * 0.2;
      b.teil(ikosaeder(0.07 + rnd() * 0.04, 0), i % 3 ? '#a7a196' : '#8f897e', Math.cos(a) * 0.52, 0.05, Math.sin(a) * 0.52, { flach: true, sy: 0.6 });
    }
    for (const [lx, lz] of [[-0.15, 0.1], [0.12, -0.15], [0.2, 0.18]] as const) {
      b.teil(zylinder(0.08, 0.08, 0.01, 10), '#4f9e3f', lx, 0.05, lz);
      b.teil(kugel(0.03, 6, 4), '#ff8ac0', lx + 0.02, 0.07, lz);
    }
    for (let i = 0; i < 6; i++) {
      const rx = -0.35 + rnd() * 0.15;
      const rz = -0.3 + i * 0.1;
      b.teil(quader(0.015, 0.42, 0.015), '#5e8f3a', rx, 0.21, rz, { rz: (rnd() - 0.5) * 0.3 });
      if (i % 2) b.teil(kasten(0.035, 0.1, 0.035, 0.015), '#6b4426', rx, 0.4, rz);
    }
    // E270: eine Ente zieht ihre Kreise, ein Frosch sitzt auf dem Seerosenblatt
    b.lebendig(0.05, 0.05, 0, (u) => {
      u.mit(0.2, 0, 0, -Math.PI / 2, () => {
        u.teil(kugel(0.06, 7, 5), F.weiss, 0, 0.03, 0, { sx: 1.4, ...OS });
        u.teil(kugel(0.036, 6, 5), F.weiss, 0.07, 0.09, 0, OS);
        u.teil(kegel(0.03, 0.07, 4), F.weiss, -0.1, 0.05, 0, { rz: 1.1, ...OS });
        u.teil(kegel(0.014, 0.045, 4), F.gelb, 0.115, 0.085, 0, { rz: -Math.PI / 2, ...OS });
      });
    }, (obj, t) => {
      obj.rotation.y = -t * 0.45;
      obj.position.y = 0.05 + Math.sin(t * 2.2) * 0.006;
    });
    b.teil(kugel(0.035, 6, 4), '#3f8f3a', -0.15, 0.075, 0.1, { sy: 0.7 });
    for (const q of [-1, 1]) b.teil(kugel(0.012, 4, 3), '#3f8f3a', -0.135, 0.1, 0.1 + q * 0.018);
  });
}

function pilze(b: Bausatz, x: number, z: number, rnd: () => number) {
  const n = 3 + Math.floor(rnd() * 3);
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 0.1 + rnd() * 0.3;
    const s = 0.7 + rnd() * 0.6;
    const rot = i !== 1;
    b.mit(x + Math.cos(a) * r, 0, z + Math.sin(a) * r, rnd() * 6, () => {
      b.teil(zylinder(0.03, 0.04, 0.14, 8), '#f3ead6', 0, 0.07, 0);
      b.teil(halbkugel(0.1, 12), rot ? '#d8342c' : '#9a6a3a', 0, 0.13, 0, { sy: 0.7 });
      if (rot) for (let k = 0; k < 4; k++) b.teil(kugel(0.016, 5, 4), '#ffffff', Math.cos(k * 1.6) * 0.06, 0.18, Math.sin(k * 1.6) * 0.06, { keinSchatten: true });
    }, s);
  }
  b.teil(ikosaeder(0.1, 0), '#6bb83e', x - 0.25, 0.04, z + 0.2, { flach: true, sy: 0.5 });
  // E270: Farn, ein alter Baumstumpf und eine Schnecke
  b.teil(zylinder(0.1, 0.12, 0.12, 7), '#7a4a28', x + 0.3, 0.06, z - 0.22);
  b.teil(scheibe(0.09, 8), '#d9b07a', x + 0.3, 0.122, z - 0.22);
  for (let i = 0; i < 4; i++) b.teil(kegel(0.035, 0.2, 4), '#3f8f3a', x - 0.25 + Math.cos(i * 1.6) * 0.07, 0.1, z + 0.2 + Math.sin(i * 1.6) * 0.07, { rz: Math.cos(i * 1.6) * -0.7, rx: Math.sin(i * 1.6) * 0.7 });
  b.teil(kugel(0.03, 6, 4), '#9a6a3a', x + 0.05, 0.035, z + 0.35);
  b.teil(quader(0.07, 0.015, 0.02), '#f3ead6', x + 0.07, 0.01, z + 0.35);
}

function heuballen(b: Bausatz, x: number, z: number, ry: number) {
  b.mit(x, 0, z, ry, () => {
    // liegender Ballen (Achse quer) und ein stehender daneben
    b.teil(zylinder(0.28, 0.28, 0.42, 16), '#e3c169', -0.15, 0.28, -0.05, { rz: Math.PI / 2 });
    b.teil(zylinder(0.18, 0.18, 0.425, 14), '#cfa64e', -0.15, 0.28, -0.05, { rz: Math.PI / 2, keinSchatten: true });
    b.teil(zylinder(0.22, 0.22, 0.34, 14), '#e3c169', 0.3, 0.17, 0.28);
    b.teil(zylinder(0.14, 0.14, 0.345, 12), '#cfa64e', 0.3, 0.17, 0.28, { keinSchatten: true });
    // E270: Heugabel steckt im Ballen, loses Heu, Schnüre
    b.teil(quader(0.02, 0.7, 0.02), F.holz, 0.3, 0.62, 0.28, { rz: 0.2 });
    for (const q of [-1, 0, 1]) b.teil(quader(0.012, 0.14, 0.012), F.metall, 0.345 + q * 0.035, 0.33, 0.28, { rz: 0.2 });
    for (const q of [-1, 1]) b.teil(zylinder(0.283, 0.283, 0.02, 16), '#cfa64e', -0.15 + q * 0.1, 0.28, -0.05, { rz: Math.PI / 2 });
    for (let i = 0; i < 5; i++) b.teil(quader(0.14, 0.012, 0.02), '#e3c169', -0.1 + Math.cos(i * 2.2) * 0.3, 0.008, 0.42 + Math.sin(i * 2.2) * 0.1, { ry: i * 1.1 });
  });
}

// ---- Deko-Felder ----------------------------------------------------------------------------------

/** Ein Deko-Objekt auf seinen Feldern (x/z = Mitte der belegten Fläche, Boden y=0) */
export function dekoBauen(b: Bausatz, art: DekoArt, x: number, z: number, dreh: number, rnd: () => number) {
  const ry = (dreh * Math.PI) / 2;
  switch (art) {
    case 'baum':
      baum(b, x, z, 0.85 + rnd() * 0.3, rnd, 0);
      // E270: an manchem Baum hängt ein Vogelhäuschen, unter manchem liegen Äpfel
      if (rnd() < 0.3) {
        b.teil(quader(0.1, 0.1, 0.1), F.holz, x + 0.11, 0.42, z);
        b.teil(giebel(0.14, 0.06, 0.14), F.rot, x + 0.11, 0.47, z);
        b.teil(quader(0.01, 0.03, 0.03), F.dunkel, x + 0.162, 0.43, z);
      } else if (jahreszeit() !== 'winter' && rnd() < 0.3) for (let i = 0; i < 3; i++) b.teil(kugel(0.035, 5, 4), F.rot, x + Math.cos(i * 2.3) * 0.3, 0.03, z + Math.sin(i * 2.3) * 0.28);
      return;
    case 'tanne':
      tanne(b, x, z, 0.9 + rnd() * 0.35, 0);
      // E270: Zapfen und ein Pilz am Fuß
      for (let i = 0; i < 2; i++) b.teil(kugel(0.03, 5, 4), '#7a4a28', x + 0.25 - i * 0.45, 0.025, z + 0.2 + i * 0.1, { sy: 1.5 });
      return;
    case 'busch':
      busch(b, x - 0.2, z - 0.15, 1, rnd, 0);
      return busch(b, x + 0.25, z + 0.2, 0.8, rnd, 0);
    case 'blumen':
      blumenbeet(b, x, z, FELD - 0.2, FELD - 0.2, rnd, 0);
      // E270: Schildchen im Beet, über manchem Beet ein Schmetterling
      b.teil(quader(0.015, 0.22, 0.015), F.holz, x + 0.38, 0.2, z + 0.38);
      b.teil(quader(0.12, 0.08, 0.012), F.hell, x + 0.38, 0.32, z + 0.38);
      if (jahreszeit() !== 'winter' && rnd() < 0.35) schmetterling(b, x, 0.42, z, rnd() < 0.5 ? '#ff8c42' : '#ffffff');
      return;
    case 'laterne':
      laterne(b, x, z, 0);
      b.teil(zylinder(0.14, 0.16, 0.03, 8), F.stein, x, 0.015, z);
      return;
    case 'bank':
      parkbank(b, x, z, ry, 0);
      // E270: liegengelassene Zeitung, Papierkorb daneben
      b.mit(x, 0, z, ry, () => {
        b.teil(quader(0.16, 0.012, 0.12), F.hell, 0.18, 0.254, 0, { ry: 0.3 });
        b.teil(zylinder(0.07, 0.055, 0.2, 8), F.dunkel, 0.52, 0.14, -0.05);
        b.teil(quader(0.02, 0.1, 0.02), F.dunkel, 0.52, 0.03, -0.05);
      });
      return;
    case 'brunnen':
      b.mit(x, 0, z, 0, () => {
        b.teil(zylinder(0.52, 0.56, 0.24, 24), F.stein, 0, 0.12, 0);
        b.teil(scheibe(0.45), '#59c3ef', 0, 0.22, 0, { glanz: true, keinSchatten: true });
        b.teil(zylinder(0.07, 0.1, 0.5, 10), '#d8d0c2', 0, 0.4, 0);
        b.teil(halbkugel(0.18, 14), '#d8d0c2', 0, 0.64, 0, { rx: Math.PI });
        // E270: Beckenrand, zweite Schale, Wasserstrahl, Münzen am Grund, Taube am Rand
        b.teil(torus(0.53, 0.04), '#d8d0c2', 0, 0.24, 0, { rx: Math.PI / 2 });
        for (let i = 0; i < 4; i++) b.teil(quader(0.012, 0.3, 0.012), '#59c3ef', Math.cos(i * 1.571 + 0.4) * 0.2, 0.44, Math.sin(i * 1.571 + 0.4) * 0.2, { glanz: true });
        for (let i = 0; i < 4; i++) b.teil(scheibe(0.02, 6), F.gold, Math.cos(i * 2.2) * 0.3, 0.224, Math.sin(i * 2.2) * 0.3);
        fontaene(b, 0, 0.66, 0, 0.26);
      });
      return;
    case 'felsen':
      b.mit(x, 0, z, rnd() * 6, () => {
        b.teil(ikosaeder(0.32, 0), '#9aa1a8', 0, 0.16, 0, { flach: true, sy: 0.7 });
        b.teil(ikosaeder(0.2, 0), '#8a9198', 0.28, 0.1, 0.14, { flach: true, sy: 0.8 });
        b.teil(ikosaeder(0.14, 0), '#a8afb6', -0.25, 0.07, 0.18, { flach: true });
        b.teil(ikosaeder(0.12, 0), '#6f9e4a', -0.05, 0.3, 0.05, { flach: true, sy: 0.35 });
        b.teil(ikosaeder(0.08, 0), '#6f9e4a', 0.3, 0.2, 0.1, { flach: true, sy: 0.35 });
        if (jahreszeit() !== 'winter') for (let i = 0; i < 3; i++) b.teil(kugel(0.03, 5, 4), F.blumen[2]!, -0.1 + i * 0.16, 0.035, 0.33 - (i % 2) * 0.06);
      });
      return;
    case 'hecke':
      hecke(b, x, z, FELD, ry, 0);
      if (jahreszeit() !== 'winter') b.mit(x, 0, z, ry, () => { for (let i = 0; i < 6; i++) b.teil(kugel(0.03, 5, 4), F.blumen[2]!, -0.5 + i * 0.2, 0.3 + (i % 3) * 0.07, 0.175); });
      return;
    case 'haeuschen':
      return haeuschen(b, x, z, ry);
    case 'schuppen':
      return gartenhuette(b, x, z, ry, rnd);
    case 'zaun':
      return gartenzaun(b, x, z, ry, rnd);
    case 'mauer':
      return steinmauer(b, x, z, ry, rnd);
    case 'briefkasten':
      return briefkasten(b, x, z, ry, rnd);
    case 'kuebel':
      return blumenkuebel(b, x, z, rnd);
    case 'holzstapel':
      return holzstapel(b, x, z, ry, rnd);
    case 'wegweiser':
      return wegweiser(b, x, z, ry, rnd);
    case 'bienenstock':
      return bienenstock(b, x, z, ry, rnd);
    case 'teich':
      return teich(b, x, z, rnd);
    case 'pilze':
      return pilze(b, x, z, rnd);
    case 'heuballen':
      return heuballen(b, x, z, ry);
  }
}

/** Bauteile eines Pkw (Nase nach +x), auch für geparkte Autos in Einfahrten */
function autoTeile(b: Bausatz, farbe: string) {
  b.teil(kastenRund(0.9, 0.24, 0.46, 0.08), farbe, 0, 0.25, 0);
  b.teil(kastenRund(0.5, 0.22, 0.42, 0.08), farbe, -0.04, 0.45, 0);
  b.teil(quader(0.02, 0.15, 0.36), F.glas, 0.215, 0.46, 0, { glanz: true, rz: -0.3 });
  b.teil(quader(0.02, 0.15, 0.36), F.glas, -0.29, 0.46, 0, { glanz: true, rz: 0.3 });
  for (const s of [-1, 1]) for (const q of [-1, 1]) b.teil(quader(0.17, 0.13, 0.02), F.glas, -0.04 + q * 0.1, 0.46, s * 0.212, { glanz: true });
  for (const [wx, wz] of [[-0.28, -0.22], [0.28, -0.22], [-0.28, 0.22], [0.28, 0.22]] as const) {
    b.teil(zylinder(0.1, 0.1, 0.07, 12), '#222222', wx, 0.1, wz, { rx: Math.PI / 2 });
    b.teil(zylinder(0.055, 0.055, 0.075, 8), F.metall, wx, 0.1, wz, { rx: Math.PI / 2 });
  }
  // Stoßstangen, Kühlergrill, Kennzeichen, Spiegel, Türgriffe
  for (const s of [-1, 1]) b.teil(quader(0.04, 0.06, 0.44), F.metall, s * 0.45, 0.16, 0);
  b.teil(quader(0.012, 0.07, 0.2), '#222222', 0.452, 0.27, 0);
  for (const s of [-1, 1]) b.teil(quader(0.012, 0.05, 0.14), F.hell, s * 0.472, 0.17, 0);
  for (const s of [-1, 1]) {
    b.teil(quader(0.04, 0.035, 0.05), farbe, 0.2, 0.39, s * 0.25);
    for (const q of [-1, 1]) b.teil(quader(0.05, 0.012, 0.012), F.metall, -0.02 + q * 0.14, 0.33, s * 0.232);
  }
  for (const s of [-1, 1]) b.teil(quader(0.02, 0.05, 0.09), '#fff7d0', 0.45, 0.28, s * 0.16, { leuchten: '#fff3b0' });
  for (const s of [-1, 1]) b.teil(quader(0.02, 0.05, 0.09), '#ff4b3a', -0.45, 0.28, s * 0.16, { leuchten: '#ff2a1a' });
}

export function auto(farbe: string): THREE.Group {
  const b = new Bausatz();
  autoTeile(b, farbe);
  const g = b.fertig();
  g.scale.setScalar(0.85);
  return g;
}

export { material };
