import * as THREE from 'three';
import { Bausatz, entsorgen, glas, halbkugel, ikosaeder, kasten, kegel, kugel, pyramide, quader, scheibe, torus, zylinder, giebel } from '../bausatz';
import { BODEN, PLATZ, dunkler, tafel, zeigerObjekt, zifferblattStil, type Zeiger } from '../modelle';
import type { Fahrzeug, Umland, UmlandKontext } from './typ';

/**
 * E270: Bausteine, die mehrere Stile brauchen. Alles baut in einen Bausatz (wird je Material zu einem Mesh) –
 * Koordinaten wie in modelle.ts: lokales System über b.mit(x, y, z, ry, () => …).
 * Fenster IMMER mit glas() (Fensterlicht nachts), „Dächer“ mit name 'dach'/'dach2' (rote Frist, Schnee).
 */

export { tafel as schild, dunkler };
export const heller = (farbe: string, l = 0.06) => dunkler(farbe, -l);

/** Grundstück: Randstreifen (Gehsteig) und Innenfläche; fugen = Plattenmuster auf der Innenfläche */
export function grundplatte(b: Bausatz, o: { rand: string; flaeche: string; kante?: string; fugen?: string; platten?: number }) {
  b.teil(kasten(PLATZ, 0.14, PLATZ, 0.05), o.kante ?? dunkler(o.rand, 0.08), 0, 0.07, 0);
  b.teil(kasten(PLATZ - 0.1, 0.16, PLATZ - 0.1, 0.04), o.rand, 0, 0.08, 0);
  const innen = PLATZ - 0.7;
  b.teil(kasten(innen, 0.19, innen, 0.05), o.flaeche, 0, 0.09, 0);
  if (o.fugen) {
    const n = o.platten ?? 6;
    for (let i = 1; i < n; i++) {
      const t = -innen / 2 + (i * innen) / n;
      b.teil(quader(0.025, 0.006, innen - 0.1), o.fugen, t, BODEN + 0.008, 0, { keinSchatten: true });
      b.teil(quader(innen - 0.1, 0.006, 0.025), o.fugen, 0, BODEN + 0.008, t, { keinSchatten: true });
    }
  }
}

export interface FensterOpt {
  w?: number;
  h?: number;
  rahmen?: string;
  /** Rundbogen oben */
  bogen?: boolean;
  /** Kreuz (Sprossen) */
  kreuz?: boolean;
  /** rundes Fenster (Bullauge) – w = Durchmesser */
  rund?: boolean;
  /** dauerhaft leuchtend in dieser Farbe (Neon, Anzeige) statt Fensterglas */
  leuchten?: string;
  bank?: boolean;
}
/** Fenster auf einer Wand, Blick nach +z (lokal). Mitte bei (x, y, z). */
export function fenster(b: Bausatz, x: number, y: number, z: number, ry: number, o: FensterOpt = {}) {
  const w = o.w ?? 0.4;
  const h = o.h ?? 0.55;
  const r = o.rahmen ?? '#f2ead8';
  b.mit(x, y, z, ry, () => {
    const scheibeMat = o.leuchten ? undefined : glas();
    if (o.rund) {
      b.teil(zylinder(w / 2 + 0.05, w / 2 + 0.05, 0.05, 20), r, 0, 0, 0.01, { rx: Math.PI / 2 });
      if (scheibeMat) b.teil(zylinder(w / 2, w / 2, 0.03, 20), scheibeMat, 0, 0, 0.035, { rx: Math.PI / 2 });
      else b.teil(zylinder(w / 2, w / 2, 0.03, 20), o.leuchten!, 0, 0, 0.035, { rx: Math.PI / 2, leuchten: o.leuchten });
      return;
    }
    b.teil(kasten(w + 0.09, h + 0.09, 0.06, 0.02), r, 0, 0, 0.01);
    if (scheibeMat) b.teil(quader(w - 0.02, h - 0.02, 0.02), scheibeMat, 0, 0, 0.035);
    else b.teil(quader(w - 0.02, h - 0.02, 0.02), o.leuchten!, 0, 0, 0.035, { leuchten: o.leuchten });
    if (o.bogen) {
      b.teil(zylinder(w / 2 + 0.045, w / 2 + 0.045, 0.06, 16), r, 0, h / 2, 0.01, { rx: Math.PI / 2 });
      if (scheibeMat) b.teil(zylinder(w / 2 - 0.01, w / 2 - 0.01, 0.02, 16), scheibeMat, 0, h / 2, 0.036, { rx: Math.PI / 2 });
      else b.teil(zylinder(w / 2 - 0.01, w / 2 - 0.01, 0.02, 16), o.leuchten!, 0, h / 2, 0.036, { rx: Math.PI / 2, leuchten: o.leuchten });
    }
    if (o.kreuz) {
      b.teil(quader(0.03, h - 0.02, 0.03), r, 0, 0, 0.045);
      b.teil(quader(w - 0.02, 0.03, 0.03), r, 0, 0, 0.045);
    }
    if (o.bank) b.teil(kasten(w + 0.18, 0.05, 0.13, 0.015), r, 0, -h / 2 - 0.06, 0.06);
  });
}

/** Tür am Boden (Unterkante BODEN), Blick nach +z */
export function tuer(b: Bausatz, x: number, z: number, ry: number, farbe: string, o: { w?: number; h?: number; rahmen?: string; bogen?: boolean; stufen?: number; stufe?: string; beschlag?: string; y0?: number } = {}) {
  const w = o.w ?? 0.52;
  const h = o.h ?? 0.88;
  const r = o.rahmen ?? '#d8d0c2';
  b.mit(x, o.y0 ?? BODEN, z, ry, () => {
    b.teil(kasten(w + 0.16, h + 0.08, 0.07, 0.02), r, 0, (h + 0.08) / 2, 0.01);
    b.teil(kasten(w, h, 0.06, 0.015), farbe, 0, h / 2, 0.04);
    if (o.bogen) {
      b.teil(zylinder(w / 2 + 0.08, w / 2 + 0.08, 0.07, 18), r, 0, h, 0.01, { rx: Math.PI / 2 });
      b.teil(zylinder(w / 2, w / 2, 0.06, 18), farbe, 0, h, 0.04, { rx: Math.PI / 2 });
    }
    for (const yy of [0.25, 0.7]) b.teil(quader(w, 0.035, 0.012), o.beschlag ?? dunkler(farbe, 0.12), 0, h * yy, 0.075);
    b.teil(kugel(0.03, 8, 6), o.beschlag ?? '#c9a13a', w / 2 - 0.09, h * 0.48, 0.09, { metall: true });
    const n = o.stufen ?? 1;
    for (let i = 0; i < n; i++) b.teil(kasten(w + 0.42 + i * 0.14, 0.07, 0.24 + i * 0.12, 0.02), o.stufe ?? r, 0, 0.035 - i * 0.07 + (n - 1) * 0.07, 0.14 + i * 0.07);
  });
}

/** Quader-Wand mit Sockel; Unterkante auf BODEN (oder y0) */
export function wand(b: Bausatz, w: number, h: number, d: number, farbe: string, o: { sockel?: string; gesims?: string; y0?: number; x?: number; z?: number; r?: number } = {}) {
  const y0 = o.y0 ?? BODEN;
  b.teil(kasten(w, h, d, o.r ?? 0.05), farbe, o.x ?? 0, y0 + h / 2, o.z ?? 0);
  if (o.sockel) b.teil(kasten(w + 0.08, 0.2, d + 0.08, 0.03), o.sockel, o.x ?? 0, y0 + 0.1, o.z ?? 0);
  if (o.gesims) b.teil(kasten(w + 0.12, 0.08, d + 0.12, 0.02), o.gesims, o.x ?? 0, y0 + h - 0.02, o.z ?? 0);
}

/** Fachwerk-Balken auf einer Wand (Vorderseite +z bei z = d/2): Rahmen, Riegel, Streben */
export function fachwerk(b: Bausatz, w: number, h: number, y0: number, z: number, ry: number, balken: string, o: { felder?: number; streben?: boolean; x?: number } = {}) {
  const n = o.felder ?? Math.max(2, Math.round(w / 0.8));
  b.mit(o.x ?? 0, y0, z, ry, () => {
    for (const yy of [0.04, h / 2, h - 0.04]) b.teil(quader(w, 0.08, 0.04), balken, 0, yy, 0.012);
    for (let i = 0; i <= n; i++) b.teil(quader(0.08, h, 0.04), balken, -w / 2 + (i * w) / n, h / 2, 0.012);
    if (o.streben !== false)
      for (let i = 0; i < n; i++) {
        const fw = w / n;
        const a = Math.atan2(h / 2, fw);
        b.teil(quader(Math.hypot(fw, h / 2) - 0.08, 0.06, 0.035), balken, -w / 2 + (i + 0.5) * fw, h * 0.75, 0.01, { rz: i % 2 ? a : -a });
      }
  });
}

/** Satteldach (First entlang x) aus Reihen; heißt 'dach'/'dach2'. reihen = Schindel-/Ziegel-/Strohreihen */
export function satteldach(b: Bausatz, w: number, d: number, h: number, y: number, farbe: string, o: { ueberstand?: number; giebel?: string; x?: number; z?: number; dick?: number; first?: string } = {}) {
  const u = o.ueberstand ?? 0.2;
  const D = d / 2 + u;
  const L = Math.hypot(D, h);
  const a = Math.atan2(h, D);
  const n = Math.max(4, Math.round(L / 0.22));
  const dunkel = dunkler(farbe, 0.07);
  b.mit(o.x ?? 0, 0, o.z ?? 0, 0, () => {
    for (const s of [-1, 1])
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) * (L / n);
        b.teil(kasten(w + 2 * u, o.dick ?? 0.075, L / n + 0.05, 0.02), i % 2 ? farbe : dunkel, 0, y + h - t * Math.sin(a) + 0.03, s * t * Math.cos(a), { rx: s * a, name: i % 2 ? 'dach' : 'dach2' });
      }
    b.teil(kasten(w + 2 * u + 0.06, 0.1, 0.16, 0.04), o.first ?? dunkler(farbe, 0.1), 0, y + h + 0.04, 0, { name: 'dach2' });
    if (o.giebel) for (const sx of [-1, 1]) b.teil(giebel(d, h, 0.08), o.giebel, sx * (w / 2 - 0.04), y, 0, { ry: Math.PI / 2 });
  });
}

/** Kegel- oder Zeltdach ('dach') */
export function kegeldach(b: Bausatz, x: number, y: number, z: number, r: number, h: number, farbe: string, o: { ecken?: number; name?: string; knauf?: string } = {}) {
  b.teil(kegel(r, h, o.ecken ?? 12), farbe, x, y + h / 2, z, { flach: (o.ecken ?? 12) <= 8, name: o.name ?? 'dach' });
  if (o.knauf) b.teil(kugel(0.07, 8, 6), o.knauf, x, y + h + 0.04, z, { metall: true });
}

/** Kuppel ('dach'): Halbkugel, sy streckt sie (Zwiebel/Flachkuppel) */
export function kuppel(b: Bausatz, x: number, y: number, z: number, r: number, farbe: string, o: { sy?: number; name?: string; glanz?: boolean; metall?: boolean; knauf?: string; transparent?: number } = {}) {
  b.teil(halbkugel(r, 20), farbe, x, y, z, { sy: o.sy ?? 1, name: o.name ?? 'dach', glanz: o.glanz, metall: o.metall, ...(o.transparent !== undefined ? { transparent: o.transparent } : {}) });
  if (o.knauf) b.teil(kugel(r * 0.12, 8, 6), o.knauf, x, y + r * (o.sy ?? 1) + r * 0.08, z, { metall: true });
}

/** Zinnenkranz um ein Rechteck (Oberkante einer Mauer/eines Turms bei y); name z. B. 'dach' zum Umfärben */
export function zinnen(b: Bausatz, w: number, d: number, y: number, farbe: string, o: { h?: number; breite?: number; name?: string; x?: number; z?: number } = {}) {
  const zh = o.h ?? 0.22;
  const zb = o.breite ?? 0.2;
  b.mit(o.x ?? 0, 0, o.z ?? 0, 0, () => {
    for (const [lang, fest, entlangX] of [[w, d / 2, true], [w, -d / 2, true], [d, w / 2, false], [d, -w / 2, false]] as const) {
      const n = Math.max(2, Math.round(lang / (zb * 2)));
      for (let i = 0; i < n; i++) {
        const t = -lang / 2 + zb / 2 + (i * (lang - zb)) / (n - 1);
        b.teil(kasten(entlangX ? zb : 0.14, zh, entlangX ? 0.14 : zb, 0.015), farbe, entlangX ? t : fest, y + zh / 2, entlangX ? fest : t, { name: o.name });
      }
    }
  });
}

/** Runder Turm mit optionalem Zinnenkranz oder Kegeldach; gibt die Oberkante zurück */
export function rundturm(b: Bausatz, x: number, z: number, r: number, h: number, farbe: string, o: { y0?: number; zinnen?: string; dach?: string; dachH?: number; fugen?: string; name?: string } = {}) {
  const y0 = o.y0 ?? BODEN;
  b.teil(zylinder(r, r * 1.06, h, 16), farbe, x, y0 + h / 2, z);
  if (o.fugen) for (let yy = 0.4; yy < h - 0.1; yy += 0.45) b.teil(zylinder(r * 1.035, r * 1.035, 0.025, 16), o.fugen, x, y0 + yy, z, { keinSchatten: true });
  if (o.zinnen) {
    b.teil(zylinder(r * 1.12, r * 1.12, 0.12, 16), o.zinnen, x, y0 + h + 0.02, z);
    for (let i = 0; i < 8; i++) b.teil(kasten(r * 0.42, 0.2, 0.13, 0.015), o.zinnen, x + Math.sin((i * Math.PI) / 4) * r * 1.05, y0 + h + 0.18, z + Math.cos((i * Math.PI) / 4) * r * 1.05, { ry: (i * Math.PI) / 4, name: o.name });
  }
  if (o.dach) kegeldach(b, x, y0 + h, z, r * 1.25, o.dachH ?? r * 2, o.dach);
  return y0 + h;
}

export function saeule(b: Bausatz, x: number, z: number, h: number, farbe: string, o: { y0?: number; r?: number; kapitell?: string } = {}) {
  const y0 = o.y0 ?? BODEN;
  const r = o.r ?? 0.1;
  b.teil(kasten(r * 2.6, 0.08, r * 2.6, 0.02), o.kapitell ?? farbe, x, y0 + 0.04, z);
  b.teil(zylinder(r * 0.9, r, h - 0.16, 12), farbe, x, y0 + h / 2, z);
  b.teil(kasten(r * 2.7, 0.08, r * 2.7, 0.02), o.kapitell ?? farbe, x, y0 + h - 0.04, z);
}

/** Fackel/Feuerschale mit Lichtschein (nachts) */
export function fackel(b: Bausatz, x: number, y: number, z: number, o: { h?: number; stiel?: string; flamme?: string; glut?: string } = {}) {
  const h = o.h ?? 0.9;
  b.mit(x, y, z, 0, () => {
    b.teil(zylinder(0.025, 0.035, h, 6), o.stiel ?? '#5a3a24', 0, h / 2, 0);
    b.teil(zylinder(0.07, 0.04, 0.1, 8), '#3a3530', 0, h + 0.03, 0);
    flamme(b, 0, h + 0.07, 0, { farbe: o.flamme, glut: o.glut });
  });
}

// ---- Leben: bewegliche Teile (Bausatz.lebendig) – in der Ruhelage sehen sie wie gebaut aus ---------------------------

/** Flackernde Flamme (Fuß an x/y/z), mit Lichtschein in der Nacht */
export function flamme(b: Bausatz, x: number, y: number, z: number, o: { s?: number; farbe?: string; glut?: string; kern?: string; licht?: number | false } = {}) {
  const s = o.s ?? 1;
  b.lebendig(
    x,
    y,
    z,
    (f) => {
      f.teil(kegel(0.075 * s, 0.24 * s, 6), o.farbe ?? '#ffb02e', 0, 0.12 * s, 0, { leuchten: o.glut ?? '#ff7a1a', flach: true, keinSchatten: true });
      f.teil(kegel(0.04 * s, 0.14 * s, 5), o.kern ?? '#fff1a8', 0, 0.08 * s, 0, { leuchten: o.kern ?? '#ffe27a', flach: true, keinSchatten: true });
    },
    (obj, t) => {
      const k = Math.sin(t * 13) * 0.5 + Math.sin(t * 7.3 + 1) * 0.5;
      obj.scale.set(1 - k * 0.12, 1 + k * 0.22, 1 - k * 0.12);
      obj.rotation.z = Math.sin(t * 5.1) * 0.12;
      obj.rotation.x = Math.sin(t * 4.3 + 2) * 0.1;
    },
  );
  if (o.licht !== false) b.licht(x, y + 0.1 * s, z, o.licht ?? 1.6);
}

/** Etwas, das an seiner Oberkante hängt und im Wind weht (Banner, Fahne, Wäsche, Schild): Drehpunkt = Aufhängung */
export function wehend(b: Bausatz, x: number, y: number, z: number, fn: (b: Bausatz) => void, o: { staerke?: number; tempo?: number; ry?: number; achse?: 'x' | 'z' | 'y' } = {}) {
  const st = o.staerke ?? 0.14;
  const tp = o.tempo ?? 1.7;
  const achse = o.achse ?? 'x';
  b.lebendig(x, y, z, fn, (obj, t) => {
    const w = Math.sin(t * tp) * st + Math.sin(t * tp * 2.3 + 1) * st * 0.35;
    obj.rotation[achse] = w;
  }, o.ry ?? 0);
}
/** Dreht sich dauernd um eine Achse (Windmühle, Wasserrad, Zahnrad, Radar, Propeller) – tempo in rad/s, negativ = andersherum */
export function drehend(b: Bausatz, x: number, y: number, z: number, fn: (b: Bausatz) => void, o: { achse?: 'x' | 'y' | 'z'; tempo?: number; ry?: number } = {}) {
  const achse = o.achse ?? 'z';
  const tp = o.tempo ?? 0.8;
  b.lebendig(x, y, z, fn, (obj, t) => void (obj.rotation[achse] = t * tp), o.ry ?? 0);
}
/** Pendelt um eine Achse (Wirtshausschild, Laterne an der Kette, Boot auf dem Wasser, Glocke) */
export function pendelnd(b: Bausatz, x: number, y: number, z: number, fn: (b: Bausatz) => void, o: { achse?: 'x' | 'y' | 'z'; winkel?: number; tempo?: number; ry?: number } = {}) {
  const achse = o.achse ?? 'z';
  b.lebendig(x, y, z, fn, (obj, t) => void (obj.rotation[achse] = Math.sin(t * (o.tempo ?? 1.4)) * (o.winkel ?? 0.12)), o.ry ?? 0);
}
/** Schwebt/wippt auf und ab (Boot, Schwebendes, Hologramm, Boje) – optional mit leichtem Schaukeln und langsamer Drehung */
export function wippend(b: Bausatz, x: number, y: number, z: number, fn: (b: Bausatz) => void, o: { hub?: number; tempo?: number; schaukel?: number; dreh?: number; ry?: number } = {}) {
  b.lebendig(x, y, z, fn, (obj, t) => {
    obj.position.y = Math.sin(t * (o.tempo ?? 1.2)) * (o.hub ?? 0.05);
    if (o.schaukel) obj.rotation.z = Math.sin(t * (o.tempo ?? 1.2) * 0.7 + 1) * o.schaukel;
    if (o.dreh) obj.rotation.y = t * o.dreh;
  }, o.ry ?? 0);
}
/** Pulsiert in der Größe (Leuchtkugel, Herz, Kristall, Blubberblase, Wasserstrahl mit nurY) */
export function pulsierend(b: Bausatz, x: number, y: number, z: number, fn: (b: Bausatz) => void, o: { von?: number; bis?: number; tempo?: number; nurY?: boolean } = {}) {
  const von = o.von ?? 0.9;
  const bis = o.bis ?? 1.1;
  b.lebendig(x, y, z, fn, (obj, t) => {
    const k = von + (bis - von) * (0.5 + 0.5 * Math.sin(t * (o.tempo ?? 2)));
    if (o.nurY) obj.scale.y = k;
    else obj.scale.setScalar(k);
  });
}
/** Kreist um (x, y, z) im Abstand r und schaut in Flugrichtung (Vögel um den Turm, Drohnen, Fische, Schmetterlinge, Fledermäuse); fn baut mit Nase nach +x */
export function kreisend(b: Bausatz, x: number, y: number, z: number, r: number, fn: (b: Bausatz) => void, o: { tempo?: number; hub?: number; neigung?: number } = {}) {
  const tp = o.tempo ?? 0.6;
  b.lebendig(x, y, z, (u) => u.mit(r, 0, 0, tp >= 0 ? -Math.PI / 2 : Math.PI / 2, () => fn(u)), (obj, t) => {
    obj.rotation.y = -t * tp;
    obj.position.y = Math.sin(t * 1.3) * (o.hub ?? 0.08);
    obj.rotation.z = o.neigung ?? 0;
  });
}
/** Geht auf einer Strecke hin und her (Wache auf der Mauer, Ente im Teich, Lore auf Schienen); fn baut mit Nase nach +x, Länge = Weg in x */
export function pendler(b: Bausatz, x: number, y: number, z: number, laenge: number, fn: (b: Bausatz) => void, o: { tempo?: number; ry?: number; huepfen?: number } = {}) {
  const tp = o.tempo ?? 0.35;
  b.lebendig(x, y, z, fn, (obj, t) => {
    const ph = (t * tp) % 2;
    const hin = ph < 1;
    const k = hin ? ph : 2 - ph;
    const weich = k * k * (3 - 2 * k);
    obj.position.x = (weich - 0.5) * laenge;
    obj.rotation.y = hin ? 0 : Math.PI;
    if (o.huepfen) obj.position.y = Math.abs(Math.sin(t * 9)) * o.huepfen;
  }, o.ry ?? 0);
}

/**
 * Kleines Tier, das an seinem Platz lebt: Huhn pickt, Katze putzt sich und schlägt mit dem Schwanz, Hund wedelt, Schaf grast,
 * Ente/Taube ruckt mit dem Kopf, Hase mümmelt und hüpft. Nase nach +x. Für eigene Tiere dieselbe Bauart mit b.lebendig nachbauen.
 */
export function kleintier(b: Bausatz, x: number, z: number, art: 'huhn' | 'katze' | 'hund' | 'schaf' | 'ente' | 'taube' | 'hase' | 'schwein' | 'ziege', farbe: string, o: { ry?: number; s?: number; y0?: number; zweit?: string } = {}) {
  const zweit = o.zweit ?? dunkler(farbe, 0.16);
  const s = o.s ?? 1;
  b.mit(x, o.y0 ?? 0, z, o.ry ?? 0, () => {
    const vogel = art === 'huhn' || art === 'ente' || art === 'taube';
    if (vogel) {
      const r = art === 'taube' ? 0.06 : 0.085;
      b.lebendig(0, r * 1.5, 0, (u) => {
        u.teil(kugel(r, 8, 6), farbe, 0, 0, 0, { sx: 1.25 });
        u.teil(kegel(r * 0.55, r * 1.1, 5), zweit, -r * 1.25, r * 0.35, 0, { rz: 1.1 });
        for (const q of [-1, 1]) u.teil(quader(0.012, r * 1.1, 0.012), '#e0902a', 0, -r * 1.0, q * r * 0.4);
        if (art === 'ente') u.teil(kugel(r * 0.55, 6, 5), '#2f7d5b', r * 0.95, r * 0.95, 0);
        else u.teil(kugel(r * 0.55, 6, 5), farbe, r * 0.95, r * 0.95, 0);
        u.teil(kegel(r * 0.2, r * 0.45, 4), '#f2a11c', r * 1.5, r * 0.9, 0, { rz: -Math.PI / 2 });
        if (art === 'huhn') u.teil(kasten(r * 0.5, r * 0.3, r * 0.15, 0.01), '#d93a2e', r * 0.95, r * 1.5, 0);
      }, (obj, t) => {
        // picken: ab und zu schnell nach vorn kippen, sonst ruckt der Körper leicht
        const takt = t % 4;
        obj.rotation.z = takt < 1.2 ? -Math.abs(Math.sin(takt * 10)) * 0.75 : Math.sin(t * 3) * 0.04;
        obj.rotation.y = Math.sin(t * 0.4) * 0.5;
      });
      return;
    }
    const lang = art === 'schwein' ? 0.3 : art === 'hase' ? 0.14 : art === 'katze' ? 0.2 : 0.26;
    const hoch = art === 'hase' ? 0.06 : art === 'katze' ? 0.1 : art === 'schwein' ? 0.1 : 0.15;
    const dick = art === 'schaf' || art === 'schwein' ? 0.17 : 0.1;
    // Rumpf und Beine stehen still, Kopf und Schwanz leben
    for (const [bx, bz] of [[-lang / 2 + 0.03, -dick / 3], [-lang / 2 + 0.03, dick / 3], [lang / 2 - 0.03, -dick / 3], [lang / 2 - 0.03, dick / 3]] as const)
      b.teil(quader(0.03, hoch, 0.03), art === 'schaf' ? '#3a3530' : zweit, bx, hoch / 2, bz);
    if (art === 'schaf') {
      b.teil(kugel(dick * 0.62, 8, 6), farbe, 0, hoch + dick * 0.45, 0, { sx: 1.35 });
      for (const [px, pz] of [[-0.08, 0.05], [0.07, -0.05], [0, 0.07], [-0.02, -0.07]] as const) b.teil(kugel(dick * 0.34, 6, 5), heller(farbe, 0.04), px, hoch + dick * 0.75, pz);
    } else b.teil(kasten(lang, dick, dick, dick * 0.4), farbe, 0, hoch + dick / 2, 0);
    const kopfR = art === 'schaf' ? 0.06 : art === 'hase' ? 0.045 : 0.055;
    b.lebendig(lang / 2 + 0.01, hoch + dick * (art === 'schaf' ? 0.6 : 0.8), 0, (u) => {
      u.teil(kugel(kopfR, 8, 6), art === 'schaf' ? '#3a3530' : farbe, kopfR * 0.7, kopfR * 0.3, 0, { sx: art === 'schwein' || art === 'hund' ? 1.3 : 1.1 });
      if (art === 'schwein') u.teil(zylinder(0.022, 0.022, 0.03, 8), '#e89aa0', kopfR * 1.9, kopfR * 0.2, 0, { rz: Math.PI / 2 });
      if (art === 'hund') u.teil(kugel(0.014, 5, 4), '#1d1d24', kopfR * 2.0, kopfR * 0.35, 0);
      for (const q of [-1, 1]) {
        if (art === 'hase') u.teil(kasten(0.02, 0.1, 0.03, 0.008), farbe, kopfR * 0.4, kopfR * 1.9, q * 0.022, { rz: 0.15 });
        else if (art === 'ziege') u.teil(kegel(0.012, 0.07, 4), '#e8dcc0', kopfR * 0.4, kopfR * 1.5, q * 0.025, { rz: 0.5 });
        else u.teil(kegel(0.02, art === 'katze' ? 0.045 : 0.035, 4), art === 'schaf' ? '#3a3530' : zweit, kopfR * 0.4, kopfR * 1.2, q * kopfR * 0.6, { rx: q * (art === 'katze' ? 0.1 : 0.9) });
        u.teil(kugel(0.008, 4, 3), '#1d1d24', kopfR * 1.35, kopfR * 0.55, q * kopfR * 0.45);
      }
    }, (obj, t) => {
      if (art === 'schaf' || art === 'ziege' || art === 'schwein' || art === 'hase') {
        // grasen/wühlen: Kopf lange unten, kaut; hebt ihn ab und zu
        const takt = t % 7;
        const unten = takt < 4.5 ? 1 : 0.5 + 0.5 * Math.cos(((takt - 4.5) / 2.5) * Math.PI * 2);
        obj.rotation.z = -0.9 * unten + Math.sin(t * 8) * 0.04 * unten;
        obj.rotation.y = Math.sin(t * 0.5) * 0.3 * (1 - unten);
      } else {
        obj.rotation.y = Math.sin(t * 0.6) * 0.6 + Math.sin(t * 1.7) * 0.15;
        obj.rotation.z = art === 'hund' ? Math.sin(t * 6) * 0.05 : Math.sin(t * 0.9) * 0.1;
      }
    });
    if (art !== 'hase' && art !== 'schaf')
      b.lebendig(-lang / 2, hoch + dick * 0.8, 0, (u) => {
        if (art === 'schwein') u.teil(torus(0.02, 0.007), '#e89aa0', -0.02, 0, 0);
        else u.teil(zylinder(0.012, 0.018, art === 'katze' ? 0.2 : 0.13, 5), art === 'katze' ? farbe : zweit, -0.03, (art === 'katze' ? 0.2 : 0.13) / 2, 0, { rz: 0.35 });
      }, (obj, t) => {
        if (art === 'hund') obj.rotation.x = Math.sin(t * 14) * 0.6;
        else if (art === 'katze') obj.rotation.x = Math.sin(t * 1.6) * 0.5 + Math.sin(t * 3.7) * 0.15;
        else obj.rotation.x = Math.sin(t * 5) * 0.25;
      });
    else b.teil(kugel(0.025, 6, 5), art === 'hase' ? '#ffffff' : farbe, -lang / 2 - 0.01, hoch + dick * 0.6, 0);
  }, s);
}

export function fass(b: Bausatz, x: number, y: number, z: number, s = 1, holz = '#8a5a32', reif = '#4a4038') {
  b.mit(x, y, z, 0, () => {
    b.teil(zylinder(0.14, 0.14, 0.34, 10), holz, 0, 0.17, 0, { sx: 1.12, sz: 1.12 });
    for (const yy of [0.07, 0.27]) b.teil(zylinder(0.155, 0.155, 0.03, 10), reif, 0, yy, 0);
  }, s);
}

export function kiste(b: Bausatz, x: number, y: number, z: number, s = 1, holz = '#b98a52', ry = 0.3) {
  b.mit(x, y, z, ry, () => {
    b.teil(kasten(0.3, 0.24, 0.3, 0.02), holz, 0, 0.12, 0);
    for (const yy of [0.05, 0.19]) b.teil(quader(0.31, 0.03, 0.31), dunkler(holz, 0.1), 0, yy, 0, { keinSchatten: true });
  }, s);
}

/** Rad mit Achse entlang z (für Wagen); Mitte bei (x, y, z) */
export function rad(b: Bausatz, x: number, y: number, z: number, r: number, farbe = '#5a3a24', o: { speichen?: number; reif?: string; dick?: number } = {}) {
  b.teil(torus(r, r * 0.16), o.reif ?? farbe, x, y, z);
  b.teil(zylinder(r * 0.2, r * 0.2, o.dick ?? 0.06, 8), farbe, x, y, z, { rx: Math.PI / 2 });
  const n = o.speichen ?? 4;
  for (let i = 0; i < n; i++) b.teil(quader(r * 2 - 0.02, r * 0.14, 0.02), farbe, x, y, z, { rz: (i * Math.PI) / n });
}

/** Vierbeiner in Fahrtrichtung +x (Füße bei y = 0): Pferd, Ochse, Kamel, Esel */
export function tier(b: Bausatz, x: number, z: number, art: 'pferd' | 'ochse' | 'kamel' | 'esel', farbe: string, o: { s?: number; ry?: number; maehne?: string; sattel?: string } = {}) {
  const lang = art === 'ochse' ? 0.62 : 0.56;
  const hoch = art === 'kamel' ? 0.58 : art === 'esel' ? 0.36 : 0.44;
  const dunkel = dunkler(farbe, 0.14);
  b.mit(x, 0, z, o.ry ?? 0, () => {
    for (const [bx, bz] of [[-lang / 2 + 0.07, -0.08], [-lang / 2 + 0.07, 0.08], [lang / 2 - 0.07, -0.08], [lang / 2 - 0.07, 0.08]] as const) {
      b.teil(quader(0.055, hoch, 0.055), farbe, bx, hoch / 2, bz);
      b.teil(quader(0.065, 0.05, 0.065), dunkel, bx, 0.025, bz);
    }
    b.teil(kasten(lang, 0.24, art === 'ochse' ? 0.3 : 0.24, 0.08), farbe, 0, hoch + 0.1, 0);
    if (art === 'kamel') {
      b.teil(kugel(0.12, 8, 6), farbe, -0.02, hoch + 0.26, 0, { sy: 0.9 });
      b.teil(quader(0.08, 0.34, 0.09), farbe, lang / 2, hoch + 0.3, 0, { rz: -0.35 });
      b.teil(kasten(0.2, 0.1, 0.11, 0.03), farbe, lang / 2 + 0.14, hoch + 0.46, 0);
    } else {
      b.teil(quader(0.1, 0.3, 0.12), farbe, lang / 2 - 0.02, hoch + 0.26, 0, { rz: art === 'ochse' ? -1.1 : -0.55 });
      b.teil(kasten(0.24, 0.12, 0.13, 0.03), farbe, lang / 2 + (art === 'ochse' ? 0.16 : 0.12), hoch + (art === 'ochse' ? 0.2 : 0.4), 0);
      if (art === 'ochse') for (const s of [-1, 1]) b.teil(kegel(0.025, 0.14, 5), '#f2ead8', lang / 2 + 0.12, hoch + 0.3, s * 0.09, { rx: s * 0.9 });
      else for (const s of [-1, 1]) b.teil(kegel(0.025, art === 'esel' ? 0.14 : 0.08, 4), farbe, lang / 2 + 0.04, hoch + (art === 'esel' ? 0.54 : 0.5), s * 0.045);
      if (art === 'pferd') b.teil(quader(0.05, 0.26, 0.04), o.maehne ?? dunkel, lang / 2 - 0.09, hoch + 0.32, 0, { rz: -0.55 });
    }
    b.teil(quader(0.04, 0.24, 0.04), o.maehne ?? dunkel, -lang / 2 - 0.02, hoch + 0.04, 0, { rz: 0.5 });
    if (o.sattel) b.teil(kasten(0.2, 0.05, 0.26, 0.02), o.sattel, 0, hoch + 0.24, 0);
  }, o.s ?? 1);
}

/** Palme (Stamm leicht geneigt, Wedel als flache Kegel) */
export function palme(b: Bausatz, x: number, z: number, s = 1, rnd: () => number = Math.random, y0 = 0, o: { stamm?: string; wedel?: string[] } = {}) {
  const wedel = o.wedel ?? ['#3f9f45', '#4caf50', '#2f8a3f'];
  b.mit(x, y0, z, rnd() * 6, () => {
    for (let i = 0; i < 5; i++) b.teil(zylinder(0.055, 0.07, 0.28, 6), o.stamm ?? '#8a6a42', i * 0.03, 0.14 + i * 0.26, 0, { rz: -0.1 });
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      b.teil(kegel(0.12, 0.75, 4), wedel[i % wedel.length]!, 0.15 + Math.cos(a) * 0.3, 1.42, Math.sin(a) * 0.3, { rz: Math.cos(a) * 1.25 - 0.0, rx: -Math.sin(a) * 1.25, flach: true, sz: 0.35 });
    }
    b.teil(kugel(0.06, 6, 5), '#6b4a2a', 0.13, 1.36, 0.05);
  }, s);
}

/** Säulenkaktus mit Armen */
export function kaktus(b: Bausatz, x: number, z: number, s = 1, rnd: () => number = Math.random, y0 = 0, farbe = '#4f9a52') {
  b.mit(x, y0, z, rnd() * 6, () => {
    b.teil(zylinder(0.1, 0.11, 0.9, 8), farbe, 0, 0.45, 0);
    b.teil(kugel(0.1, 8, 6), farbe, 0, 0.9, 0);
    for (const [sx, yy, hh] of [[-1, 0.4, 0.3], [1, 0.55, 0.24]] as const) {
      b.teil(zylinder(0.06, 0.06, 0.2, 6), farbe, sx * 0.18, yy, 0, { rz: Math.PI / 2 });
      b.teil(zylinder(0.06, 0.06, hh, 6), farbe, sx * 0.26, yy + hh / 2, 0);
      b.teil(kugel(0.06, 6, 5), farbe, sx * 0.26, yy + hh, 0);
    }
  }, s);
}

/** Felsbrocken aus 2–3 kantigen Stücken */
export function felsen(b: Bausatz, x: number, z: number, s = 1, rnd: () => number = Math.random, farben = ['#9aa1a8', '#8a9198', '#a8afb6'], y0 = 0) {
  b.mit(x, y0, z, rnd() * 6, () => {
    b.teil(ikosaeder(0.32, 0), farben[0]!, 0, 0.16, 0, { flach: true, sy: 0.7 });
    b.teil(ikosaeder(0.2, 0), farben[1 % farben.length]!, 0.28, 0.1, 0.14, { flach: true, sy: 0.8 });
    b.teil(ikosaeder(0.14, 0), farben[2 % farben.length]!, -0.25, 0.07, 0.18, { flach: true });
  }, s);
}

/**
 * Turmuhr: Zifferblatt auf `seiten` Seiten eines Turms (Mitte bei z = tz, Blatt-Mitte in Höhe y, Abstand `halb` von der
 * Turmachse) und die beweglichen Zeiger. Jeder Kirchturm-Bauer ruft das und gibt `zeiger` zurück – die Szene stellt die Uhr.
 */
export function turmUhr(
  b: Bausatz,
  o: { tz: number; y: number; halb: number; radius?: number; seiten?: number; grund?: string; schrift?: string; rahmen?: string; zeiger?: string; leuchten?: boolean; ziffern?: 'roemisch' | 'arabisch' | 'striche'; x?: number },
): Zeiger {
  const r = o.radius ?? 0.5;
  const n = o.seiten ?? 4;
  const blatt = zifferblattStil(o.grund ?? '#fbf3dc', o.schrift ?? '#2b3a55', { leuchten: o.leuchten, ziffern: o.ziffern });
  const seiten: THREE.Object3D[] = [];
  const stunde: THREE.Object3D[] = [];
  const minute: THREE.Object3D[] = [];
  for (let k = 0; k < n; k++) {
    const ry = (k * Math.PI * 2) / n;
    b.mit(o.x ?? 0, 0, o.tz, ry, () => {
      b.teil(scheibe(r, 40), blatt, 0, o.y, o.halb + 0.055, { rx: Math.PI / 2, keinSchatten: true });
      b.teil(torus(r + 0.01, 0.03), o.rahmen ?? '#f2c14e', 0, o.y, o.halb + 0.06, { metall: true });
      b.teil(kugel(0.045, 10, 8), o.rahmen ?? '#f2c14e', 0, o.y, o.halb + 0.12, { metall: true });
    });
    const seite = new THREE.Group();
    seite.position.set(o.x ?? 0, 0, o.tz);
    seite.rotation.y = ry;
    const s = zeigerObjekt(r * 0.54, r * 0.12, o.zeiger ?? '#1d1d24');
    s.position.set(0, o.y, o.halb + 0.075);
    const m = zeigerObjekt(r * 0.8, r * 0.08, o.zeiger ?? '#1d1d24');
    m.position.set(0, o.y, o.halb + 0.095);
    seite.add(s, m);
    stunde.push(s);
    minute.push(m);
    seiten.push(seite);
  }
  return { stunde, minute, objekte: seiten };
}

/** Fahrzeug aus einem Bausatz; tick bekommt die Gruppe (z. B. obj.position.y für Schweben) */
export function fahrzeugAus(bauen: (b: Bausatz) => void, o: { massstab?: number; tick?(obj: THREE.Group, t: number, dt: number): void } = {}): Fahrzeug {
  const b = new Bausatz();
  bauen(b);
  const innen = b.fertig();
  innen.scale.setScalar(o.massstab ?? 0.85);
  const obj = new THREE.Group();
  obj.add(innen);
  return { obj, ...(o.tick ? { tick: (t: number, dt: number) => o.tick!(innen, t, dt) } : {}) };
}

/**
 * Läuft das Rechteck um das Dorf ab (Abstand `abstand` zur Bebauung) und ruft fn je Abschnitt der Länge ~schritt:
 * (x, z) = Mitte, ry = Drehung (Abschnitt liegt entlang lokal x), lang = Länge, tor = hier führt eine Straße hinaus.
 * Für Stadtmauern, Palisaden, Zäune, Energiefelder.
 */
export function ringsum(k: UmlandKontext, abstand: number, schritt: number, fn: (x: number, z: number, ry: number, lang: number, tor: boolean) => void, ecke?: (x: number, z: number) => void) {
  const x0 = k.grenzen.minX - abstand;
  const x1 = k.grenzen.maxX + abstand;
  const z0 = k.grenzen.minZ - abstand;
  const z1 = k.grenzen.maxZ + abstand;
  const seiten: [number, number, number, number, number][] = [
    [x0, z0, x1, z0, 0],
    [x1, z0, x1, z1, -Math.PI / 2],
    [x1, z1, x0, z1, Math.PI],
    [x0, z1, x0, z0, Math.PI / 2],
  ];
  for (const [ax, az, bx, bz, ry] of seiten) {
    const lang = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.round(lang / schritt));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const x = ax + (bx - ax) * t;
      const z = az + (bz - az) * t;
      const tor = k.ausgaenge.some((a) => (Math.abs(a.dx) > 0 ? Math.abs(a.z - z) < lang / n / 2 + 0.01 && Math.sign(a.dx) === Math.sign(x - k.mitte.x) && Math.abs(bx - ax) < 0.01 : Math.abs(a.x - x) < lang / n / 2 + 0.01 && Math.sign(a.dz) === Math.sign(z - k.mitte.z) && Math.abs(bz - az) < 0.01));
      fn(x, z, ry, lang / n, tor);
    }
    ecke?.(ax, az);
  }
}

/** Großer Himmelskörper (Planet, Mond, Erde) weit draußen – ohne Nebel, wirft keinen Schatten */
export function himmelskoerper(o: { farbe: string; r: number; pos: [number, number, number]; ring?: string; streifen?: string[]; leuchten?: number }) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: o.farbe, roughness: 1, fog: false, emissive: new THREE.Color(o.farbe), emissiveIntensity: o.leuchten ?? 0.35, flatShading: true });
  const kug = new THREE.Mesh(new THREE.IcosahedronGeometry(o.r, 3), mat);
  g.add(kug);
  (o.streifen ?? []).forEach((f, i, a) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(o.r * Math.cos(((i + 1) / (a.length + 1) - 0.5) * 2.2), o.r * 0.06, 4, 28), new THREE.MeshStandardMaterial({ color: f, roughness: 1, fog: false, emissive: new THREE.Color(f), emissiveIntensity: o.leuchten ?? 0.35 }));
    m.rotation.x = Math.PI / 2;
    m.position.y = o.r * Math.sin(((i + 1) / (a.length + 1) - 0.5) * 2.2);
    g.add(m);
  });
  if (o.ring) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(o.r * 1.35, o.r * 2.1, 48), new THREE.MeshBasicMaterial({ color: o.ring, side: THREE.DoubleSide, transparent: true, opacity: 0.75, fog: false, depthWrite: false }));
    ring.rotation.x = Math.PI / 2 - 0.35;
    ring.rotation.y = 0.25;
    g.add(ring);
  }
  g.position.set(...o.pos);
  g.traverse((x) => {
    if (x instanceof THREE.Mesh) x.userData.eigen = true;
  });
  return g;
}

/** Alles Eigene (nicht aus dem Zwischenspeicher) einer Umland-Gruppe freigeben */
export function eigenesEntsorgen(o: THREE.Object3D) {
  o.traverse((x) => {
    if (x instanceof THREE.Mesh && x.userData.eigen) {
      x.geometry.dispose();
      (x.material as THREE.Material).dispose();
    }
  });
}

/**
 * Umland aus einem Bausatz (alles Feste: Mauern, Hügel, Ruinen – je Material ein Mesh) plus optionalen eigenen Objekten
 * (Himmelskörper, drehende Teile). Entsorgt sich selbst richtig. Lampen (b.licht) haben im Umland keinen Lichtschein.
 */
export function umlandAus(bauen: (b: Bausatz) => void, mehr: { objekte?: THREE.Object3D[]; tick?(t: number, dt: number): void; nacht?(dunkel: number): void } = {}): Umland {
  const b = new Bausatz();
  bauen(b);
  const fest = b.fertig();
  const gruppe = new THREE.Group();
  gruppe.add(fest, ...(mehr.objekte ?? []));
  return {
    gruppe,
    ...(mehr.tick ? { tick: mehr.tick } : {}),
    ...(mehr.nacht ? { nacht: mehr.nacht } : {}),
    entsorgen: () => {
      entsorgen(fest);
      for (const o of mehr.objekte ?? []) {
        entsorgen(o);
        eigenesEntsorgen(o);
      }
    },
  };
}

/** Bewegliches Teil fürs Umland (Windmühlenflügel, Luftschiff …) aus einem eigenen Bausatz – in `objekte` von umlandAus geben */
export function beweglich(bauen: (b: Bausatz) => void, pos: [number, number, number]): THREE.Group {
  const b = new Bausatz();
  bauen(b);
  const g = b.fertig();
  g.position.set(...pos);
  return g;
}

export { pyramide };
