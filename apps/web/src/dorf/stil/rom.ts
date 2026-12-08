import * as THREE from 'three';
import type { DekoArt } from '@dorf/shared';
import { Bausatz, canvasTextur, giebel, halbkugel, ikosaeder, kasten, kegel, kugel, pyramide, quader, scheibe, torus, zylinder } from '../bausatz';
import { BODEN, FELD, PLATZ, schachfigur } from '../modelle';
import type { Jahreszeit } from '../jahreszeit';
import type { Bauer, DekoBauer, DorfStil, FigurTeil, FigurTeile, GebaeudeArt, Kostuem, Umland, UmlandKontext } from './typ';
import { beweglich, drehend, dunkler, fahrzeugAus, fenster, flamme, grundplatte, kleintier, kreisend, kuppel, pendelnd, pulsierend, schild, turmUhr, umlandAus, wehend, wippend } from './teile';

/**
 * E270 – Antikes Rom: Marmor und Travertin, Säulenhallen, Giebel mit goldenen Reliefs, Terrakotta-Ziegel, pompejanisch
 * rote Wandsockel, Mosaikböden, Amphoren, Lorbeer und rote Stoffbahnen. Das Rathaus ist der Senat (Rotunde mit Vorhalle),
 * der Bürgermeister ein Kaiser, die Agenten Legionäre; auf dem Pflaster fahren Streitwagen, Ochsenkarren und Sänften.
 * Draußen: ein Aquädukt mit fließendem Wasser, Triumphbögen an den Ausgängen, das Kolosseum, ein Tempel auf dem Hügel,
 * Weinberge, Zypressen und Pinien.
 */

const F = {
  marmor: '#efe8d8',
  marmorHell: '#f9f5ea',
  marmorDunkel: '#cfc5b0',
  travertin: '#dcc8a0',
  ocker: '#e2b565',
  pompeji: '#a83a2c',
  ziegel: '#cf7a4a',
  ziegelDunkel: '#b5653c',
  holz: '#7a5234',
  holzDunkel: '#4a3222',
  holzHell: '#b48c5a',
  bronze: '#8f6a34',
  gold: '#dcae3e',
  purpur: '#7b2458',
  rot: '#b52b27',
  tuch: '#f3ecd9',
  lorbeer: '#4f7f3c',
  zypresse: '#2e5b3c',
  gras: '#93b860',
  wasser: '#4aa8cc',
  pflaster: '#aaa293',
  pflasterDunkel: '#8c8576',
  dunkel: '#2b2420',
  blau: '#2f6c98',
  haut: '#f0c39a',
};
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const K = { keinSchatten: true } as const;
const M = { metall: true } as const;

// ---- eigene Formen (wie die Grundformen: ohne Index, mit uv – sonst lassen sie sich nicht zusammenfassen) -------------

const eigeneFormen = new Map<string, THREE.BufferGeometry>();
function eigen(k: string, f: () => THREE.BufferGeometry) {
  let g = eigeneFormen.get(k);
  if (!g) {
    g = f();
    if (g.index) g = g.toNonIndexed();
    if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
    eigeneFormen.set(k, g);
  }
  return g;
}
const r2 = (n: number) => Math.round(n * 100) / 100;
/** Wandstück (w × h, Dicke t) mit Rundbogen-Öffnung: Breite ow, gerade Höhe oh, darüber der Halbkreis. Unterkante y = 0 */
const bogenwand = (w: number, h: number, ow: number, oh: number, t: number) =>
  eigen(`bw${r2(w)},${r2(h)},${r2(ow)},${r2(oh)},${r2(t)}`, () => {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0);
    s.lineTo(-ow / 2, 0);
    s.lineTo(-ow / 2, oh);
    s.absarc(0, oh, ow / 2, Math.PI, 0, true);
    s.lineTo(ow / 2, 0);
    s.lineTo(w / 2, 0);
    s.lineTo(w / 2, h);
    s.lineTo(-w / 2, h);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 7 });
    g.translate(0, 0, -t / 2);
    return g;
  });
/** Tonnengewölbe: halber Zylinder, Achse entlang z, Wölbung nach oben, flache Seite bei y = 0 */
const tonne = (r: number, l: number, seg = 12) =>
  eigen(`to${r2(r)},${r2(l)},${seg}`, () => {
    const g = new THREE.CylinderGeometry(r, r, l, seg, 1, false, 0, Math.PI);
    g.rotateZ(Math.PI / 2);
    g.rotateY(Math.PI / 2);
    return g;
  });
/** offener Kegelstumpf (ohne Deckel) – Ränge der Arena */
const trichter = (ro: number, ru: number, h: number, seg = 24) => eigen(`tr${r2(ro)},${r2(ru)},${r2(h)},${seg}`, () => new THREE.CylinderGeometry(ro, ru, h, seg, 1, true));
/** gestreckte Kugel (Zypresse) */
const ei = (r: number, sy: number, w = 7, h = 6) =>
  eigen(`ei${r2(r)},${r2(sy)},${w},${h}`, () => {
    const g = new THREE.SphereGeometry(r, w, h);
    g.scale(1, sy, 1);
    return g;
  });

// ---- Bausteine ------------------------------------------------------------------------------------------

function platz(b: Bausatz, art: 'pflaster' | 'gras' | 'marmor' | 'erde' = 'gras') {
  const fl = art === 'pflaster' ? F.pflaster : art === 'marmor' ? F.marmor : art === 'erde' ? '#b99c6c' : F.gras;
  grundplatte(b, { rand: F.pflaster, flaeche: fl, kante: F.pflasterDunkel, ...(art === 'marmor' ? { fugen: F.marmorDunkel, platten: 7 } : art === 'pflaster' ? { fugen: F.pflasterDunkel, platten: 8 } : {}) });
}
/** Weg aus Travertinplatten vom Gehsteig zur Tür */
function weg(b: Bausatz, z0: number, x = 0, breite = 0.8) {
  const z1 = PLATZ / 2 - 0.32;
  const n = Math.max(1, Math.round((z1 - z0) / 0.34));
  for (let i = 0; i < n; i++) b.teil(quader(breite - (i % 2) * 0.08, 0.014, (z1 - z0) / n - 0.05), i % 2 ? F.travertin : F.marmor, x, BODEN + 0.012, z0 + ((i + 0.5) * (z1 - z0)) / n, K);
}
/** Mosaikboden: kleine Steinchen in einem Muster, mit hellem Rand */
function mosaik(b: Bausatz, x: number, z: number, w: number, d: number, farben: string[], o: { n?: number; rand?: string; ry?: number; muster?: 'schach' | 'raute' | 'ring' | 'streifen'; y?: number; luecke?: number } = {}) {
  b.mit(x, o.y ?? BODEN + 0.008, z, o.ry ?? 0, () => {
    b.teil(quader(w + 0.14, 0.012, d + 0.14), o.rand ?? F.marmorHell, 0, 0, 0, K);
    const n = o.n ?? Math.max(3, Math.round(w / 0.17));
    const m = Math.max(3, Math.round(d / (w / n)));
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        // unfertige Ecke (Mosaikleger bei der Arbeit)
        if (o.luecke && i + (m - 1 - j) < o.luecke) continue;
        const di = Math.abs(i - (n - 1) / 2);
        const dj = Math.abs(j - (m - 1) / 2);
        const k = o.muster === 'ring' ? Math.floor(Math.max(di, dj)) : o.muster === 'raute' ? Math.floor(di + dj) : o.muster === 'streifen' ? i : i + j;
        b.teil(quader(w / n - 0.014, 0.012, d / m - 0.014), farben[k % farben.length]!, -w / 2 + ((i + 0.5) * w) / n, 0.007, -d / 2 + ((j + 0.5) * d) / m, K);
      }
  });
}

/** Säule mit Basis und Kapitell (dorisch schlicht, ionisch mit Voluten, korinthisch mit goldenem Kelch) */
function saeule(b: Bausatz, x: number, z: number, h: number, o: { y0?: number; r?: number; farbe?: string; art?: 'dorisch' | 'ionisch' | 'korinthisch'; kopf?: boolean } = {}) {
  const y0 = o.y0 ?? BODEN;
  const r = o.r ?? 0.1;
  const f = o.farbe ?? F.marmorHell;
  const art = o.art ?? 'dorisch';
  b.teil(quader(r * 2.7, 0.05, r * 2.7), f, x, y0 + 0.025, z);
  b.teil(zylinder(r * 1.15, r * 1.3, 0.06, 10), f, x, y0 + 0.08, z);
  if (o.kopf === false) {
    // unfertig: nur der Schaft
    b.teil(zylinder(r * 0.86, r, h - 0.11, 10), f, x, y0 + 0.11 + (h - 0.11) / 2, z);
    return;
  }
  b.teil(zylinder(r * 0.84, r, h - 0.3, 10), f, x, y0 + 0.11 + (h - 0.3) / 2, z);
  const yk = y0 + h - 0.19;
  if (art === 'dorisch') b.teil(zylinder(r * 1.38, r * 0.86, 0.1, 10), f, x, yk + 0.06, z);
  else if (art === 'ionisch') {
    b.teil(zylinder(r * 1.05, r * 0.86, 0.06, 10), f, x, yk + 0.03, z);
    for (const q of [-1, 1]) b.teil(zylinder(r * 0.45, r * 0.45, r * 2.5, 8), f, x + q * r * 1.15, yk + 0.085, z, { rx: Math.PI / 2 });
  } else b.teil(zylinder(r * 1.5, r * 0.86, 0.13, 8), F.gold, x, yk + 0.065, z, M);
  b.teil(quader(r * 2.9, 0.06, r * 2.9), f, x, y0 + h - 0.03, z);
}

/** Gebälk: Architrav, Fries, Gesims mit Zahnschnitt (vorn). Gibt die Oberkante zurück. */
function gebaelk(b: Bausatz, w: number, d: number, y: number, o: { x?: number; z?: number; fries?: string; zahn?: boolean; scheiben?: boolean } = {}) {
  const x = o.x ?? 0;
  const z = o.z ?? 0;
  b.teil(quader(w, 0.11, d), F.marmorHell, x, y + 0.055, z);
  b.teil(quader(w - 0.05, 0.12, d - 0.05), o.fries ?? F.marmorDunkel, x, y + 0.17, z);
  b.teil(quader(w + 0.14, 0.07, d + 0.14), F.marmorHell, x, y + 0.265, z);
  if (o.zahn !== false) {
    const n = Math.max(3, Math.round(w / 0.15));
    for (let i = 0; i < n; i++) b.teil(quader(0.06, 0.045, 0.05), F.marmorHell, x - w / 2 + ((i + 0.5) * w) / n, y + 0.212, z + d / 2 + 0.01);
  }
  if (o.scheiben) {
    const n = Math.max(2, Math.round(w / 0.55));
    for (let i = 0; i < n; i++) b.teil(zylinder(0.042, 0.042, 0.02, 8), F.gold, x - w / 2 + ((i + 0.5) * w) / n, y + 0.17, z + d / 2 - 0.018, { rx: Math.PI / 2, metall: true });
  }
  return y + 0.3;
}

/** Giebelfeld (Tympanon) mit goldenem Relief, schrägem Gesims und Akroterien; Blick nach +z */
function tympanon(b: Bausatz, w: number, h: number, y: number, z: number, o: { x?: number; grund?: string; relief?: 'figuren' | 'kranz' | 'adler' | 'muenze' | 'keins'; akroter?: boolean; ry?: number } = {}) {
  b.mit(o.x ?? 0, y, z, o.ry ?? 0, () => {
    b.teil(giebel(w, h, 0.1), o.grund ?? F.marmorDunkel, 0, 0, 0);
    const L = Math.hypot(w / 2, h);
    const a = Math.atan2(h, w / 2);
    for (const s of [-1, 1]) b.teil(quader(L + 0.12, 0.07, 0.22), F.marmorHell, (s * w) / 4, h / 2 + 0.035, 0.02, { rz: -s * a });
    b.teil(quader(w + 0.12, 0.05, 0.22), F.marmorHell, 0, 0.005, 0.02);
    const zr = 0.062;
    const relief = o.relief ?? 'figuren';
    if (relief === 'figuren') {
      b.teil(quader(0.08, h * 0.42, 0.03), F.gold, 0, h * 0.27, zr, M);
      b.teil(kugel(0.045, 6, 5), F.gold, 0, h * 0.56, zr, M);
      for (const s of [-1, 1]) {
        b.teil(quader(0.065, h * 0.27, 0.03), F.gold, s * w * 0.13, h * 0.2, zr, M);
        b.teil(kugel(0.036, 6, 5), F.gold, s * w * 0.13, h * 0.4, zr, M);
        b.teil(quader(0.22, 0.055, 0.03), F.gold, s * w * 0.29, h * 0.12, zr, { rz: -s * 0.25, metall: true });
        b.teil(kugel(0.03, 6, 5), F.gold, s * w * 0.245, h * 0.2, zr, M);
      }
    } else if (relief === 'kranz') {
      b.teil(torus(h * 0.24, 0.028), F.gold, 0, h * 0.4, zr, M);
      for (const s of [-1, 1]) b.teil(quader(0.2, 0.035, 0.02), F.gold, s * h * 0.42, h * 0.16, zr, { rz: s * 0.5, metall: true });
    } else if (relief === 'adler') {
      b.teil(kugel(0.075, 6, 5), F.gold, 0, h * 0.36, zr, { sy: 1.3, metall: true });
      b.teil(kugel(0.045, 6, 5), F.gold, 0, h * 0.58, zr, M);
      for (const s of [-1, 1]) b.teil(quader(0.34, 0.07, 0.025), F.gold, s * 0.2, h * 0.42, zr, { rz: s * 0.3, metall: true });
    } else if (relief === 'muenze') {
      b.teil(zylinder(h * 0.3, h * 0.3, 0.05, 14), F.gold, 0, h * 0.38, zr, { rx: Math.PI / 2, metall: true });
      b.teil(kugel(h * 0.13, 8, 6), F.marmorHell, 0, h * 0.38, zr + 0.02, { sz: 0.3 });
    }
    if (o.akroter !== false) {
      b.teil(kugel(0.06, 6, 5), F.gold, 0, h + 0.12, 0, M);
      b.teil(kegel(0.05, 0.18, 5), F.gold, 0, h + 0.25, 0, M);
      for (const s of [-1, 1]) b.teil(kegel(0.05, 0.16, 5), F.gold, s * (w / 2 + 0.02), 0.13, 0, M);
    }
  });
}

/**
 * Ziegeldach (Satteldach): Reihen im Wechsel 'dach'/'dach2' (rote Frist, Schnee), darauf Rippen (Hohlziegel) und helle
 * Stirnziegel an der Traufe. w = Länge des Firsts, d = Spannweite; quer = First entlang z (Giebel nach vorn).
 */
function ziegeldach(b: Bausatz, w: number, d: number, h: number, y: number, o: { x?: number; z?: number; quer?: boolean; ueber?: number; farbe?: string; rippen?: boolean; wand?: string } = {}) {
  const u = o.ueber ?? 0.14;
  const D = d / 2 + u;
  const L = Math.hypot(D, h);
  const a = Math.atan2(h, D);
  const n = Math.max(3, Math.round(L / 0.3));
  const f = o.farbe ?? F.ziegel;
  const f2 = dunkler(f, 0.05);
  const W = w + 2 * u;
  b.mit(o.x ?? 0, 0, o.z ?? 0, o.quer ? Math.PI / 2 : 0, () => {
    for (const s of [-1, 1]) {
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) * (L / n);
        b.teil(quader(W, 0.07, L / n + 0.04), i % 2 ? f : f2, 0, y + h - t * Math.sin(a) + 0.02 + (i % 2) * 0.008, s * t * Math.cos(a), { rx: s * a, name: i % 2 ? 'dach' : 'dach2' });
      }
      if (o.rippen !== false) {
        const m = Math.max(2, Math.round(W / 0.48));
        for (let j = 0; j <= m; j++) {
          const rx = -W / 2 + 0.05 + (j * (W - 0.1)) / m;
          b.teil(zylinder(0.035, 0.035, L, 5), F.ziegelDunkel, rx, y + h / 2 + 0.065, (s * D) / 2, { rx: s * (Math.PI / 2 + a) });
          b.teil(quader(0.09, 0.09, 0.04), F.marmorHell, rx, y - u * Math.tan(a) + 0.07, s * (D + 0.01));
        }
      }
    }
    b.teil(zylinder(0.06, 0.06, W + 0.04, 6), F.ziegelDunkel, 0, y + h + 0.05, 0, { rz: Math.PI / 2, name: 'dach2' });
    if (o.wand) for (const s of [-1, 1]) b.teil(giebel(d, h, 0.08), o.wand, s * (w / 2 - 0.04), y, 0, { ry: Math.PI / 2 });
  });
}
/** Pultdach: eine geneigte Ziegelfläche, tiefe Kante bei +z (lokal, über ry drehbar) */
function pultdach(b: Bausatz, x: number, y: number, z: number, w: number, d: number, neig: number, o: { ry?: number; farbe?: string } = {}) {
  const f = o.farbe ?? F.ziegel;
  b.mit(x, y, z, o.ry ?? 0, () => {
    const n = Math.max(2, Math.round(d / 0.3));
    for (let i = 0; i < n; i++) {
      const t = -d / 2 + ((i + 0.5) * d) / n;
      b.teil(quader(w, 0.06, d / n + 0.03), i % 2 ? f : dunkler(f, 0.05), 0, -t * Math.sin(neig) + (i % 2) * 0.008, t * Math.cos(neig), { rx: neig, name: i % 2 ? 'dach' : 'dach2' });
    }
    const m = Math.max(2, Math.round(w / 0.5));
    for (let j = 0; j <= m; j++) b.teil(zylinder(0.03, 0.03, d, 5), F.ziegelDunkel, -w / 2 + 0.05 + (j * (w - 0.1)) / m, 0.045, 0, { rx: Math.PI / 2 + neig });
  });
}

/** Statue auf einem Sockel (Gewandfigur aus Marmor oder Gold) */
function statue(b: Bausatz, x: number, y: number, z: number, o: { s?: number; farbe?: string; ry?: number; pose?: 'redner' | 'speer' | 'kranz' | 'rolle' | 'ruhig'; sockel?: number; metall?: boolean } = {}) {
  const f = o.farbe ?? F.marmorHell;
  const mo = o.metall ? M : {};
  const sh = o.sockel ?? 0.3;
  b.mit(x, y, z, o.ry ?? 0, () => {
    if (sh > 0) {
      b.teil(quader(0.3, sh, 0.3), F.marmor, 0, sh / 2, 0);
      b.teil(quader(0.37, 0.05, 0.37), F.marmorDunkel, 0, 0.025, 0);
      b.teil(quader(0.37, 0.05, 0.37), F.marmorDunkel, 0, sh, 0);
    }
    const y0 = sh > 0 ? sh + 0.025 : 0;
    b.teil(zylinder(0.075, 0.125, 0.42, 8), f, 0, y0 + 0.21, 0, mo);
    b.teil(kasten(0.24, 0.22, 0.15, 0.05), f, 0, y0 + 0.5, 0, mo);
    b.teil(kugel(0.075, 8, 6), f, 0, y0 + 0.69, 0, mo);
    b.teil(quader(0.3, 0.05, 0.035), f, 0, y0 + 0.46, 0.075, { rz: 0.6, ...mo });
    b.teil(quader(0.05, 0.2, 0.06), f, -0.14, y0 + 0.46, 0.03, mo);
    const pose = o.pose ?? 'ruhig';
    if (pose === 'ruhig') b.teil(quader(0.05, 0.22, 0.06), f, 0.14, y0 + 0.46, 0, mo);
    else if (pose === 'redner') b.teil(quader(0.05, 0.26, 0.05), f, 0.16, y0 + 0.66, 0.08, { rz: -0.5, rx: -0.7, ...mo });
    else if (pose === 'rolle') {
      b.teil(quader(0.05, 0.2, 0.05), f, 0.14, y0 + 0.5, 0.08, { rx: -1.0, ...mo });
      b.teil(zylinder(0.025, 0.025, 0.15, 6), f, 0.14, y0 + 0.5, 0.18, { rz: Math.PI / 2, ...mo });
    } else if (pose === 'speer') {
      b.teil(quader(0.05, 0.22, 0.05), f, 0.17, y0 + 0.62, 0, { rz: -0.9, ...mo });
      b.teil(zylinder(0.012, 0.012, 1.0, 5), F.gold, 0.27, y0 + 0.5, 0, M);
      b.teil(kegel(0.03, 0.09, 4), F.gold, 0.27, y0 + 1.04, 0, M);
    } else {
      b.teil(quader(0.05, 0.26, 0.05), f, 0.15, y0 + 0.72, 0, { rz: -0.35, ...mo });
      b.teil(torus(0.07, 0.016), F.gold, 0.2, y0 + 0.9, 0, M);
    }
  }, o.s ?? 1);
}

/** Amphore (spitzer Fuß, Bauch, Hals, zwei Henkel) */
function amphore(b: Bausatz, x: number, y: number, z: number, s = 1, farbe: string = F.ziegel) {
  b.mit(x, y, z, 0, () => {
    b.teil(kegel(0.075, 0.18, 8), farbe, 0, 0.09, 0, { rx: Math.PI });
    b.teil(kugel(0.1, 8, 6), farbe, 0, 0.23, 0, { sy: 1.25 });
    b.teil(zylinder(0.035, 0.05, 0.14, 8), farbe, 0, 0.4, 0);
    b.teil(zylinder(0.055, 0.045, 0.03, 8), farbe, 0, 0.48, 0);
    for (const q of [-1, 1]) b.teil(torus(0.05, 0.012), farbe, q * 0.07, 0.38, 0);
  }, s);
}
/** Terrakotta-Kübel mit Lorbeerbäumchen (Kugel auf Stamm) */
function lorbeer(b: Bausatz, x: number, y: number, z: number, s = 1) {
  b.mit(x, y, z, 0, () => {
    b.teil(zylinder(0.15, 0.1, 0.22, 8), F.ziegel, 0, 0.11, 0);
    b.teil(zylinder(0.165, 0.165, 0.035, 8), F.ziegelDunkel, 0, 0.22, 0);
    b.teil(zylinder(0.02, 0.025, 0.3, 5), F.holz, 0, 0.36, 0);
    b.teil(ikosaeder(0.2, 1), F.lorbeer, 0, 0.62, 0, { flach: true });
  }, s);
}
/** Zypresse: schlanke dunkle Flamme */
function zypresse(b: Bausatz, x: number, y: number, z: number, s = 1) {
  b.mit(x, y, z, 0, () => {
    b.teil(zylinder(0.045, 0.06, 0.25, 5), F.holzDunkel, 0, 0.12, 0);
    b.teil(ei(0.2, 3.6), F.zypresse, 0, 0.92, 0, { flach: true });
  }, s);
}
/** Pinie: hoher Stamm, flache Schirmkrone */
function pinie(b: Bausatz, x: number, y: number, z: number, s = 1, ry = 0) {
  b.mit(x, y, z, ry, () => {
    b.teil(zylinder(0.055, 0.085, 1.25, 6), F.holz, 0.03, 0.62, 0, { rz: -0.05 });
    b.teil(zylinder(0.03, 0.04, 0.4, 5), F.holz, 0.2, 1.22, 0.05, { rz: -0.9 });
    b.teil(ikosaeder(0.6, 1), '#4a7a3e', 0.06, 1.48, 0, { flach: true, sy: 0.42 });
    b.teil(ikosaeder(0.4, 1), '#55853f', 0.36, 1.6, 0.2, { flach: true, sy: 0.45 });
    b.teil(ikosaeder(0.36, 1), '#3f6f3a', -0.3, 1.58, -0.18, { flach: true, sy: 0.45 });
  }, s);
}
/** Olivenbaum: knorriger Stamm, silbergrüne Krone */
function olive(b: Bausatz, x: number, y: number, z: number, s = 1, ry = 0) {
  b.mit(x, y, z, ry, () => {
    b.teil(zylinder(0.07, 0.11, 0.42, 5), '#6a5a48', 0, 0.21, 0, { rz: 0.12, flach: true });
    b.teil(zylinder(0.04, 0.06, 0.3, 5), '#6a5a48', 0.1, 0.5, 0, { rz: -0.6, flach: true });
    b.teil(ikosaeder(0.36, 1), '#8a9a6a', -0.04, 0.78, 0, { flach: true });
    b.teil(ikosaeder(0.26, 1), '#7f9060', 0.26, 0.7, 0.1, { flach: true });
    b.teil(ikosaeder(0.22, 1), '#96a678', -0.22, 0.66, -0.16, { flach: true });
  }, s);
}

/** Bronzener Dreifuß mit Feuerschale (Flamme flackert, Lichtschein nachts) */
function feuerschale(b: Bausatz, x: number, y: number, z: number, h = 0.8, licht = 1.6) {
  b.mit(x, y, z, 0, () => {
    for (let i = 0; i < 3; i++) {
      const a = (i * TAU) / 3;
      b.teil(quader(0.03, h, 0.03), F.bronze, Math.sin(a) * 0.1, h / 2, Math.cos(a) * 0.1, { rz: Math.sin(a) * 0.14, rx: -Math.cos(a) * 0.14, metall: true });
    }
    b.teil(zylinder(0.17, 0.08, 0.1, 10), F.bronze, 0, h + 0.03, 0, M);
    b.teil(torus(0.1, 0.012), F.bronze, 0, h * 0.45, 0, { rx: Math.PI / 2, metall: true });
    flamme(b, 0, h + 0.07, 0, { s: 1.1, licht });
  });
}
/** Wandfackel in einem Bronzehalter */
function wandfackel(b: Bausatz, x: number, y: number, z: number, ry = 0) {
  b.mit(x, y, z, ry, () => {
    b.teil(quader(0.03, 0.03, 0.14), F.bronze, 0, 0, 0.07, M);
    b.teil(zylinder(0.045, 0.025, 0.16, 6), F.bronze, 0, 0.06, 0.14, M);
    flamme(b, 0, 0.13, 0.14, { s: 0.8, licht: 1.4 });
  });
}
/** Rote Stoffbahn an einer Stange – weht im Wind */
function banner(b: Bausatz, x: number, y: number, z: number, ry: number, farbe: string, h = 0.8, w = 0.34, zeichen: string = F.gold) {
  b.mit(x, y, z, ry, () => {
    b.teil(quader(w + 0.12, 0.035, 0.035), F.holzDunkel, 0, 0, 0.05);
    wehend(b, 0, 0, 0.05, (u) => {
      u.teil(quader(w, h, 0.015), farbe, 0, -h / 2, 0);
      u.teil(quader(w, 0.05, 0.022), zeichen, 0, -h + 0.045, 0);
      u.teil(torus(w * 0.22, 0.02), zeichen, 0, -h * 0.42, 0.006);
    }, { staerke: 0.1 });
  });
}
/** Standarte auf einem Mast: Adler, Scheiben und ein wehendes Tuch (Vexillum) */
function standarte(b: Bausatz, x: number, y: number, z: number, h: number, farbe: string, ry = 0) {
  b.mit(x, y, z, ry, () => {
    b.teil(zylinder(0.022, 0.03, h, 6), F.holzDunkel, 0, h / 2, 0);
    b.teil(quader(0.4, 0.03, 0.03), F.gold, 0, h - 0.12, 0, M);
    b.teil(kugel(0.055, 6, 5), F.gold, 0, h + 0.05, 0, { sy: 1.2, metall: true });
    for (const q of [-1, 1]) b.teil(quader(0.2, 0.04, 0.02), F.gold, q * 0.12, h + 0.09, 0, { rz: q * 0.4, metall: true });
    wehend(b, 0, h - 0.13, 0, (u) => {
      u.teil(quader(0.34, 0.36, 0.012), farbe, 0, -0.18, 0);
      u.teil(quader(0.34, 0.04, 0.018), F.gold, 0, -0.35, 0);
    }, { staerke: 0.16, tempo: 1.9 });
  });
}
/** Öllampe an einer Kette – pendelt leicht */
function haengelampe(b: Bausatz, x: number, y: number, z: number, kette = 0.3) {
  pendelnd(b, x, y, z, (u) => {
    u.teil(zylinder(0.006, 0.006, kette, 4), F.bronze, 0, -kette / 2, 0, M);
    u.teil(zylinder(0.07, 0.035, 0.05, 8), F.bronze, 0, -kette - 0.02, 0, M);
    u.teil(kugel(0.035, 6, 5), '#ffd98a', 0, -kette + 0.025, 0, { leuchten: '#ffb347' });
  }, { winkel: 0.12, tempo: 1.2 });
  b.licht(x, y - kette, z, 1.3);
}
/** Vogel, der seine Kreise zieht (Taube, Möwe, Adler) – eine Farbe */
function vogel(b: Bausatz, x: number, y: number, z: number, r: number, farbe = '#f1ede4', o: { tempo?: number; s?: number } = {}) {
  const s = o.s ?? 1;
  kreisend(b, x, y, z, r, (u) => {
    u.teil(kugel(0.05 * s, 6, 5), farbe, 0, 0, 0, { sx: 1.7 });
    for (const q of [-1, 1]) u.teil(quader(0.07 * s, 0.012 * s, 0.17 * s), farbe, 0, 0.02 * s, q * 0.1 * s, { rx: -q * 0.35 });
    u.teil(kegel(0.02 * s, 0.05 * s, 4), farbe, 0.1 * s, 0, 0, { rz: -Math.PI / 2 });
  }, { tempo: o.tempo ?? 0.5, hub: 0.15 });
}
/** Marmortafel mit Inschrift */
const inschrift = (b: Bausatz, text: string, x: number, y: number, z: number, ry: number, w: number, h = 0.2) => schild(b, text, x, y, z, ry, w, h, { grund: F.marmorHell, schrift: '#7a2a20', rahmen: F.marmorDunkel });
/** Fenster im Stil: Marmorrahmen, meist mit Rundbogen */
const fensterR = (b: Bausatz, x: number, y: number, z: number, ry = 0, o: { w?: number; h?: number; bogen?: boolean; rund?: boolean; kreuz?: boolean; rahmen?: string; bank?: boolean } = {}) =>
  fenster(b, x, y, z, ry, { w: 0.26, h: 0.44, bogen: true, rahmen: F.marmorDunkel, ...o });
/** Bronzenes Flügeltor mit goldenen Nägeln und Ringen in einem Marmorrahmen; Unterkante y0 */
function tor(b: Bausatz, x: number, z: number, ry: number, o: { w?: number; h?: number; y0?: number; bogen?: boolean; farbe?: string; riegel?: boolean } = {}) {
  const w = o.w ?? 0.7;
  const h = o.h ?? 1.1;
  const f = o.farbe ?? F.bronze;
  const mo = f === F.bronze ? M : {};
  b.mit(x, o.y0 ?? BODEN, z, ry, () => {
    b.teil(quader(w + 0.2, h + 0.1, 0.08), F.marmorHell, 0, (h + 0.1) / 2, 0);
    if (o.bogen) {
      b.teil(zylinder(w / 2 + 0.1, w / 2 + 0.1, 0.08, 14), F.marmorHell, 0, h, 0, { rx: Math.PI / 2 });
      b.teil(zylinder(w / 2, w / 2, 0.07, 14), f, 0, h, 0.02, { rx: Math.PI / 2, ...mo });
    } else b.teil(quader(w + 0.36, 0.07, 0.15), F.marmorHell, 0, h + 0.13, 0.02);
    for (const q of [-1, 1]) {
      b.teil(quader(w / 2 - 0.012, h, 0.05), f, (q * w) / 4, h / 2, 0.035, mo);
      for (const yy of [0.18, 0.5, 0.82]) for (const xx of [0.25, 0.75]) b.teil(kugel(0.02, 5, 4), F.gold, q * (w / 2) * xx, h * yy, 0.066, M);
      b.teil(torus(0.04, 0.011), F.gold, q * 0.055, h * 0.5, 0.072, M);
    }
    if (o.riegel) for (const yy of [0.34, 0.66]) b.teil(quader(w + 0.06, 0.05, 0.025), F.dunkel, 0, h * yy, 0.07);
  });
}
/** Stufen, die nach vorn (+z) hinabführen: n Stufen von y1 (oben, bei z0) bis y0 */
function stufen(b: Bausatz, x: number, z0: number, w: number, n: number, y0: number, y1: number, tiefe = 0.16, farbe: string = F.marmor) {
  const sh = (y1 - y0) / n;
  for (let i = 0; i < n; i++) b.teil(quader(w, sh, tiefe * (n - i)), farbe, x, y0 + sh / 2 + i * sh, z0 + (tiefe * (n - i)) / 2);
}
/** Korb mit Ware (Früchte, Brote …) */
function korb(b: Bausatz, x: number, y: number, z: number, ware: string[], s = 1) {
  b.mit(x, y, z, 0, () => {
    b.teil(zylinder(0.13, 0.1, 0.12, 8), F.holzHell, 0, 0.06, 0);
    b.teil(torus(0.13, 0.014), F.holz, 0, 0.12, 0, { rx: Math.PI / 2 });
    ware.forEach((f, i) => {
      const a = (i * TAU) / Math.max(1, ware.length - 1);
      b.teil(kugel(0.045, 6, 5), f, i === 0 ? 0 : Math.sin(a) * 0.07, i === 0 ? 0.17 : 0.14, i === 0 ? 0 : Math.cos(a) * 0.07);
    });
  }, s);
}
/** Sack (Getreide, Münzen) mit Zipfel */
function sack(b: Bausatz, x: number, y: number, z: number, s = 1, farbe = '#d8c49a') {
  b.teil(kugel(0.15 * s, 8, 6), farbe, x, y + 0.13 * s, z, { sy: 0.95 });
  b.teil(kegel(0.05 * s, 0.09 * s, 6), farbe, x, y + 0.3 * s, z);
  b.teil(torus(0.04 * s, 0.01 * s), F.holz, x, y + 0.26 * s, z, { rx: Math.PI / 2 });
}
/** Marmorblock mit Fuge */
function block(b: Bausatz, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0, farbe: string = F.marmorHell) {
  b.mit(x, y, z, ry, () => b.teil(kasten(w, h, d, 0.02), farbe, 0, h / 2, 0));
}
/** Zahnrad (Achse entlang z) – in einem lebendigen Teil dreht es sich */
function zahnrad(u: Bausatz, r: number, farbe: string, zaehne = 10) {
  u.teil(zylinder(r, r, 0.05, 12), farbe, 0, 0, 0, { rx: Math.PI / 2, metall: true });
  for (let i = 0; i < zaehne; i++) u.teil(quader(r * 0.26, r * 0.3, 0.05), farbe, Math.sin((i * TAU) / zaehne) * r * 1.05, Math.cos((i * TAU) / zaehne) * r * 1.05, 0, { rz: -(i * TAU) / zaehne, metall: true });
  u.teil(zylinder(r * 0.25, r * 0.25, 0.09, 8), F.gold, 0, 0, 0, { rx: Math.PI / 2, metall: true });
  for (let i = 0; i < 3; i++) u.teil(quader(r * 1.7, r * 0.12, 0.062), F.gold, 0, 0, 0, { rz: (i * Math.PI) / 3, metall: true });
}
/** Speichenrad (Achse entlang z) für Wagen, Kran und Wasserrad */
function speichenrad(u: Bausatz, r: number, farbe: string, zs: number[] = [0], speichen = 4) {
  for (const z of zs) {
    u.teil(torus(r, r * 0.13), farbe, 0, 0, z);
    for (let i = 0; i < speichen; i++) u.teil(quader(r * 2 - 0.02, r * 0.12, 0.02), farbe, 0, 0, z, { rz: (i * Math.PI) / speichen });
  }
}

/** Kleine Kulissenfigur (Arbeiter, Lenker, Träger) – Höhe ≈ 0,64 · s; beine = false, wenn sie getrennt animiert werden */
function figuerchen(b: Bausatz, x: number, y: number, z: number, o: { hemd: string; s?: number; ry?: number; haut?: string; kopf?: 'helm' | 'haar' | 'kranz' | 'hut' | 'kahl'; beine?: boolean; umhang?: string; arm?: 'vor' | 'hoch' | 'ab' } = { hemd: F.tuch }) {
  const haut = o.haut ?? F.haut;
  b.mit(x, y, z, o.ry ?? 0, () => {
    if (o.beine !== false) for (const q of [-1, 1]) b.teil(quader(0.07, 0.2, 0.08), haut, q * 0.05, 0.1, 0);
    b.teil(kasten(0.2, 0.28, 0.14, 0.05), o.hemd, 0, 0.32, 0);
    b.teil(kugel(0.085, 8, 6), haut, 0, 0.55, 0);
    const arm = o.arm ?? 'ab';
    b.teil(quader(0.05, 0.2, 0.06), o.hemd, -0.13, 0.34, 0);
    if (arm === 'ab') b.teil(quader(0.05, 0.2, 0.06), o.hemd, 0.13, 0.34, 0);
    else if (arm === 'vor') b.teil(quader(0.05, 0.2, 0.06), o.hemd, 0.13, 0.4, 0.08, { rx: -1.2 });
    if (o.kopf === 'helm') {
      b.teil(halbkugel(0.092, 10), '#b9bec6', 0, 0.56, 0, M);
      b.teil(quader(0.03, 0.08, 0.16), F.rot, 0, 0.67, 0);
    } else if (o.kopf === 'haar') b.teil(halbkugel(0.09, 10), F.holzDunkel, 0, 0.565, -0.01);
    else if (o.kopf === 'kranz') b.teil(torus(0.08, 0.016), F.gold, 0, 0.6, 0, { rx: Math.PI / 2, metall: true });
    else if (o.kopf === 'hut') {
      b.teil(zylinder(0.14, 0.14, 0.015, 10), F.ocker, 0, 0.62, 0);
      b.teil(halbkugel(0.07, 8), F.ocker, 0, 0.62, 0);
    }
    if (o.umhang) b.teil(quader(0.2, 0.32, 0.025), o.umhang, 0, 0.32, -0.085, { rx: 0.12 });
  }, o.s ?? 1);
}

/**
 * Pferd oder Ochse in Richtung +x (Füße bei y = 0). lauf = Tempo der Beine (Galopp: vorn und hinten je ein bewegliches Paar),
 * kopf = der Kopf lebt (nickt oder trinkt). beine = false: ohne Beine (für Gespanne, die sie gemeinsam bewegen).
 */
function ross(b: Bausatz, x: number, z: number, farbe: string, o: { s?: number; ry?: number; y0?: number; art?: 'pferd' | 'ochse'; lauf?: number; beine?: boolean; sattel?: string; maehne?: string; kopf?: 'nickt' | 'trinkt' } = {}) {
  const ochse = o.art === 'ochse';
  const lang = ochse ? 0.6 : 0.54;
  const hoch = ochse ? 0.32 : 0.42;
  const breit = ochse ? 0.28 : 0.2;
  const dk = o.maehne ?? dunkler(farbe, 0.16);
  b.mit(x, o.y0 ?? 0, z, o.ry ?? 0, () => {
    if (o.beine !== false)
      for (const bx of [lang / 2 - 0.07, -lang / 2 + 0.07]) {
        if (o.lauf) b.lebendig(bx, hoch, 0, (u) => beinpaar(u, hoch, [-(breit / 2 - 0.04), breit / 2 - 0.04], farbe), (obj, t) => void (obj.rotation.z = Math.sin(t * o.lauf!) * 0.55));
        else
          for (const q of [-1, 1]) {
            b.teil(quader(0.055, hoch, 0.055), farbe, bx, hoch / 2, q * (breit / 2 - 0.04));
            b.teil(quader(0.064, 0.05, 0.064), dk, bx, 0.025, q * (breit / 2 - 0.04));
          }
      }
    b.teil(kasten(lang, 0.24, breit, 0.08), farbe, 0, hoch + 0.1, 0);
    const kopfBau = (u: Bausatz) => {
      u.teil(quader(0.1, 0.3, 0.11), farbe, 0.04, 0.1, 0, { rz: ochse ? -1.15 : -0.55 });
      u.teil(kasten(0.23, 0.11, 0.12, 0.03), farbe, ochse ? 0.2 : 0.18, ochse ? 0.08 : 0.25, 0);
      if (ochse) for (const q of [-1, 1]) u.teil(kegel(0.022, 0.13, 5), F.tuch, 0.15, 0.17, q * 0.085, { rx: q * 0.9 });
      else {
        for (const q of [-1, 1]) u.teil(kegel(0.022, 0.07, 4), farbe, 0.1, 0.35, q * 0.04);
        u.teil(quader(0.045, 0.27, 0.035), dk, -0.03, 0.18, 0, { rz: -0.55 });
      }
    };
    if (o.kopf)
      b.lebendig(lang / 2 - 0.06, hoch + 0.16, 0, kopfBau, (obj, t) => {
        if (o.kopf === 'trinkt') {
          const takt = t % 9;
          const unten = takt < 5.5 ? 1 : 0.5 + 0.5 * Math.cos(((takt - 5.5) / 3.5) * TAU);
          obj.rotation.z = -0.85 * unten + Math.sin(t * 5) * 0.02;
        } else obj.rotation.z = Math.sin(t * 1.1) * 0.1 + (t % 5 < 0.6 ? -Math.sin(((t % 5) / 0.6) * Math.PI) * 0.3 : 0);
      });
    else b.mit(lang / 2 - 0.06, hoch + 0.16, 0, 0, () => kopfBau(b));
    b.teil(quader(0.04, 0.24, 0.04), dk, -lang / 2 - 0.02, hoch + 0.04, 0, { rz: 0.5 });
    if (o.sattel) b.teil(kasten(0.22, 0.05, breit + 0.04, 0.02), o.sattel, 0, hoch + 0.24, 0);
  }, o.s ?? 1);
}
/** Beine an einer gemeinsamen Hüftachse (Ursprung = Hüfte): schwingen zusammen */
function beinpaar(u: Bausatz, hoch: number, zs: number[], farbe: string, dick = 0.055, xs: number[] = [0]) {
  for (const x of xs) for (const z of zs) u.teil(quader(dick, hoch, dick), farbe, x, -hoch / 2, z);
}

/** Wasseruhr (Klepsydra): oberes Bronzegefäß tropft in den Zylinder, der Schwimmer mit Zeigerfigur steigt an der Stundensäule */
function wasseruhr(b: Bausatz, x: number, y: number, z: number, s = 1, ry = 0) {
  b.mit(x, y, z, ry, () => {
    b.teil(quader(0.85, 0.08, 0.42), F.marmorDunkel, 0, 0.04, 0);
    b.teil(quader(0.22, 0.95, 0.22), F.marmor, -0.25, 0.55, 0);
    b.teil(zylinder(0.16, 0.1, 0.24, 10), F.bronze, -0.25, 1.15, 0, M);
    b.teil(zylinder(0.14, 0.14, 0.02, 10), F.wasser, -0.25, 1.265, 0, { glanz: true });
    b.teil(zylinder(0.015, 0.015, 0.14, 5), F.bronze, -0.1, 1.07, 0, { rz: Math.PI / 2, metall: true });
    pulsierend(b, -0.04, 1.06, 0, (u) => u.teil(zylinder(0.012, 0.02, 0.46, 5), '#bfe6f5', 0, -0.23, 0, { transparent: 0.75, keinSchatten: true }), { von: 0.7, bis: 1.0, tempo: 7, nurY: true });
    b.teil(zylinder(0.17, 0.17, 0.5, 10), F.marmorHell, 0.05, 0.33, 0);
    b.teil(zylinder(0.14, 0.14, 0.02, 10), F.wasser, 0.05, 0.59, 0, { glanz: true });
    b.teil(zylinder(0.05, 0.05, 1.0, 8), F.marmorHell, 0.32, 0.58, 0);
    for (let i = 0; i < 6; i++) b.teil(zylinder(0.055, 0.055, 0.014, 8), F.pompeji, 0.32, 0.32 + i * 0.13, 0);
    b.teil(kugel(0.06, 6, 5), F.gold, 0.32, 1.12, 0, M);
    b.lebendig(0.05, 0.6, 0, (u) => {
      u.teil(zylinder(0.01, 0.01, 0.3, 4), F.gold, 0, 0.15, 0, M);
      u.teil(kugel(0.04, 6, 5), F.gold, 0, 0.32, 0, M);
      u.teil(quader(0.22, 0.022, 0.022), F.gold, 0.11, 0.3, 0, M);
    }, (obj, t) => void (obj.position.y = ((t * 0.035) % 0.42)));
  }, s);
}

// ---- Gebäude --------------------------------------------------------------------------------------------

/** Rathaus = Senat: Rotunde mit Ziegelkuppel und Oculus, davor eine Säulenvorhalle mit blau-goldenem Giebel */
const rathaus: Bauer = (b) => {
  platz(b, 'pflaster');
  const P = BODEN + 0.3;
  const cz = -0.8;
  const R = 1.35;
  b.teil(zylinder(R + 0.12, R + 0.18, 0.3, 24), F.travertin, 0, BODEN + 0.15, cz);
  b.teil(quader(3.7, 0.3, 1.15), F.travertin, 0, BODEN + 0.15, 0.7);
  b.teil(quader(3.76, 0.05, 1.21), F.marmorHell, 0, P - 0.02, 0.7);
  stufen(b, 0, 1.27, 2.3, 3, BODEN, P, 0.15);
  // Rotunde mit rotem Sockelband, Gesimsen, Pilastern und Bogenfenstern
  b.teil(zylinder(R, R, 2.5, 24), F.marmor, 0, P + 1.25, cz);
  b.teil(zylinder(R + 0.015, R + 0.015, 0.62, 24), F.pompeji, 0, P + 0.31, cz);
  for (const yy of [0.66, 1.4, 2.5]) b.teil(zylinder(R + 0.07, R + 0.07, 0.07, 24), F.marmorHell, 0, P + yy, cz);
  for (const a of [1.45, 2.0, 2.6])
    for (const s of [-1, 1]) {
      fensterR(b, Math.sin(s * a) * (R + 0.01), P + 1.95, cz + Math.cos(s * a) * (R + 0.01), s * a, { w: 0.26, h: 0.5 });
      const p = s * (a + 0.28);
      b.teil(quader(0.12, 1.8, 0.08), F.marmorHell, Math.sin(p) * (R + 0.03), P + 1.58, cz + Math.cos(p) * (R + 0.03), { ry: p });
    }
  // Stufenringe und Kuppel
  for (const [rr, yy] of [[R + 0.1, 2.6], [R, 2.72], [R - 0.08, 2.84]] as const) b.teil(zylinder(rr - 0.08, rr, 0.13, 24), F.marmor, 0, P + yy, cz);
  kuppel(b, 0, P + 2.62, cz, R - 0.1, F.ziegel, { sy: 0.78 });
  const top = P + 2.62 + (R - 0.1) * 0.78;
  b.teil(zylinder(0.24, 0.24, 0.05, 12), F.dunkel, 0, top - 0.01, cz);
  b.teil(torus(0.25, 0.03), F.gold, 0, top + 0.01, cz, { rx: Math.PI / 2, metall: true });
  // Zwischenbau mit Bronzetor und Nischenfiguren
  b.teil(quader(2.5, 2.3, 0.62), F.marmor, 0, P + 1.15, 0.5);
  b.teil(quader(2.52, 0.62, 0.64), F.pompeji, 0, P + 0.31, 0.5);
  tor(b, 0, 0.82, 0, { w: 0.8, h: 1.35, y0: P });
  inschrift(b, 'SENATVS', 0, P + 1.72, 0.83, 0, 1.0, 0.18);
  // Vorhalle: sechs korinthische Säulen, Gebälk, Giebel
  for (let i = 0; i < 6; i++) saeule(b, -1.55 + i * 0.62, 1.1, 1.85, { y0: P, r: 0.11, art: 'korinthisch' });
  for (const s of [-1, 1]) saeule(b, s * 1.55, 0.55, 1.85, { y0: P, r: 0.11, art: 'korinthisch' });
  const yG = gebaelk(b, 3.5, 1.1, P + 1.85, { z: 0.72, scheiben: true });
  ziegeldach(b, 1.1, 3.5, 0.78, yG, { z: 0.72, quer: true, ueber: 0.08 });
  tympanon(b, 3.5, 0.78, yG, 1.25, { grund: F.blau, relief: 'figuren' });
  b.teil(giebel(3.5, 0.78, 0.08), F.marmor, 0, yG, 0.2);
  for (const s of [-1, 1]) {
    b.teil(quader(0.36, 0.3, 0.45), F.travertin, s * 1.38, BODEN + 0.15, 1.5);
    b.teil(quader(0.42, 0.05, 0.51), F.marmorHell, s * 1.38, P, 1.5);
    feuerschale(b, s * 1.38, P + 0.02, 1.5, 0.62);
    banner(b, s * 1.24, P + 1.78, 1.12, 0, F.rot, 0.95, 0.36);
    b.teil(quader(0.34, 0.85, 0.02), F.blau, s * 0.85, P + 0.6, 0.822);
    statue(b, s * 0.85, P, 0.93, { s: 0.7, sockel: 0.12, pose: s < 0 ? 'rolle' : 'redner' });
    lorbeer(b, s * 2.0, BODEN, 1.2, 1.1);
  }
  vogel(b, 0, top + 0.55, cz, 1.5, F.tuch, { tempo: 0.45 });
  vogel(b, 0, top + 0.25, cz, 1.05, '#cfd3d8', { tempo: -0.6 });
  return { rauch: [V(0, top + 0.1, cz)], hoehe: 4.5, anker: { fahne: [2.15, BODEN, 2.05] } };
};

/** Uni = Akademie: Lehrhalle hinten, zwei Säulengänge um einen Hof mit Mosaik, Armillarsphäre und Steinbänken */
const uni: Bauer = (b) => {
  platz(b, 'gras');
  const P = BODEN + 0.12;
  b.teil(quader(4.2, 0.12, 3.6), F.travertin, 0, BODEN + 0.06, -0.35);
  const hz = -1.5;
  // Lehrhalle
  b.teil(quader(3.9, 1.9, 1.2), F.marmor, 0, P + 0.95, hz);
  b.teil(quader(3.92, 0.55, 1.22), F.pompeji, 0, P + 0.275, hz);
  b.teil(quader(3.94, 0.05, 1.24), F.marmorHell, 0, P + 0.57, hz);
  const yH = gebaelk(b, 3.96, 1.26, P + 1.9, { z: hz, fries: F.ocker });
  ziegeldach(b, 3.96, 1.26, 0.75, yH, { z: hz, wand: F.marmor });
  for (const fx of [-1.5, -0.85, 0.85, 1.5]) fensterR(b, fx, P + 1.25, hz + 0.61, 0, { w: 0.3, h: 0.6 });
  for (const px of [-1.88, -1.18, 1.18, 1.88]) b.teil(quader(0.12, 1.9, 0.08), F.marmorHell, px, P + 0.95, hz + 0.62);
  tor(b, 0, hz + 0.61, 0, { w: 0.62, h: 1.1, y0: P, farbe: F.holz });
  inschrift(b, 'ACADEMIA', 0, P + 1.4, hz + 0.63, 0, 0.9, 0.13);
  // kleiner Giebel auf zwei Säulen über dem Eingang
  for (const s of [-1, 1]) saeule(b, s * 0.58, hz + 0.95, 1.52, { y0: P, r: 0.08, art: 'ionisch' });
  b.teil(quader(1.44, 0.1, 0.52), F.marmorHell, 0, P + 1.57, hz + 0.82);
  ziegeldach(b, 0.5, 1.44, 0.36, P + 1.62, { z: hz + 0.8, quer: true, ueber: 0.04, rippen: false });
  tympanon(b, 1.44, 0.36, P + 1.62, hz + 1.03, { relief: 'kranz', grund: F.blau });
  // Lüftungsrohr auf dem Dach
  b.teil(zylinder(0.1, 0.12, 0.4, 8), F.ziegelDunkel, 1.4, yH + 0.62, hz - 0.25);
  // Säulengänge links und rechts
  for (const s of [-1, 1]) {
    b.teil(quader(0.14, 1.62, 2.3), F.marmor, s * 1.98, P + 0.81, 0.25);
    b.teil(quader(0.16, 0.5, 2.32), F.pompeji, s * 1.98, P + 0.25, 0.25);
    for (let i = 0; i < 4; i++) saeule(b, s * 1.22, -0.45 + i * 0.6, 1.3, { y0: P, r: 0.075 });
    b.teil(quader(0.2, 0.1, 2.3), F.marmorHell, s * 1.22, P + 1.35, 0.25);
    pultdach(b, s * 1.6, P + 1.56, 0.25, 2.4, 1.0, 0.3, { ry: (-s * Math.PI) / 2 });
    b.teil(bogenwand(0.9, 1.5, 0.5, 0.82, 0.12), F.marmor, s * 1.6, P, 1.4);
    for (const fz of [-0.25, 0.75]) fensterR(b, s * 2.055, P + 1.05, fz, (s * Math.PI) / 2, { w: 0.22, h: 0.36 });
    haengelampe(b, s * 1.6, P + 1.32, 0.3, 0.2);
    banner(b, s * 1.6, P + 1.5, 1.47, 0, F.blau, 0.36, 0.3);
    statue(b, s * 1.6, BODEN, 1.66, { s: 0.8, sockel: 0.22, pose: s < 0 ? 'rolle' : 'redner' });
  }
  // Hof: Mosaik, Armillarsphäre auf einem Sockel, Bänke, Tafel, Rollenkorb
  mosaik(b, 0, 0.35, 1.45, 1.45, [F.blau, F.marmorHell, F.ocker, F.marmorHell], { muster: 'ring', y: P + 0.008 });
  b.teil(zylinder(0.14, 0.18, 0.5, 8), F.marmor, 0, P + 0.25, 0.35);
  b.teil(quader(0.4, 0.05, 0.4), F.marmorHell, 0, P + 0.52, 0.35);
  b.teil(zylinder(0.015, 0.02, 0.4, 5), F.bronze, 0, P + 0.72, 0.35, M);
  drehend(b, 0, P + 0.95, 0.35, (u) => {
    u.teil(torus(0.3, 0.018), F.gold, 0, 0, 0, M);
    u.teil(torus(0.3, 0.018), F.gold, 0, 0, 0, { ry: Math.PI / 2, metall: true });
    u.teil(torus(0.3, 0.018), F.gold, 0, 0, 0, { rx: Math.PI / 2, metall: true });
    u.teil(torus(0.23, 0.014), F.gold, 0, 0, 0, { rx: 1.1, metall: true });
    u.teil(kugel(0.08, 8, 6), F.gold, 0, 0, 0, M);
  }, { achse: 'y', tempo: 0.5 });
  for (const s of [-1, 1]) {
    b.teil(quader(0.26, 0.07, 1.1), F.marmorHell, s * 0.96, P + 0.3, 0.35);
    for (const q of [-1, 1]) b.teil(quader(0.2, 0.27, 0.1), F.marmorDunkel, s * 0.96, P + 0.135, 0.35 + q * 0.42);
  }
  b.mit(-0.62, P, 1.22, 0.15, () => {
    for (const q of [-1, 1]) b.teil(quader(0.04, 0.8, 0.04), F.holz, q * 0.28, 0.4, -0.04, { rx: -0.12 });
    schild(b, 'A² + B² = C²', 0, 0.58, 0, 0, 0.62, 0.28, { grund: F.dunkel, schrift: F.tuch, rahmen: F.holz });
  });
  b.teil(zylinder(0.1, 0.1, 0.22, 8), F.pompeji, 0.62, P + 0.11, 1.15);
  for (const [dx, dz] of [[-0.04, 0], [0.04, 0.03], [0, -0.04]] as const) b.teil(zylinder(0.025, 0.025, 0.16, 6), F.tuch, 0.62 + dx, P + 0.27, 1.15 + dz, { rz: dx * 3 });
  kleintier(b, 0.35, 1.3, 'taube', '#e8e4dc', { y0: P, ry: 2.2 });
  olive(b, -2.12, BODEN, 1.72, 0.9, 1);
  return { rauch: [V(1.4, yH + 0.9, hz - 0.25)], hoehe: 3.6 };
};

/** Bibliothek: zweigeschossige Schaufassade mit Nischenfiguren, daneben die Lese-Laube mit dem Schriftrollen-Regal */
const bibliothek: Bauer = (b) => {
  platz(b, 'gras');
  const mx = -0.45;
  const P = BODEN + 0.4;
  weg(b, 0.9, mx, 1.0);
  b.teil(quader(3.1, 0.4, 2.1), F.travertin, mx, BODEN + 0.2, -0.85);
  b.teil(quader(3.16, 0.05, 2.16), F.marmorHell, mx, P - 0.02, -0.85);
  stufen(b, mx, 0.2, 2.1, 4, BODEN, P, 0.16);
  b.teil(quader(2.9, 2.9, 1.6), F.marmor, mx, P + 1.45, -1.05);
  b.teil(quader(2.92, 0.5, 1.62), F.pompeji, mx, P + 0.25, -1.05);
  // unteres Geschoss: ionische Säulen, Tor, Nischen mit Figuren
  for (const dx of [-1.25, -0.42, 0.42, 1.25]) saeule(b, mx + dx, -0.02, 1.35, { y0: P, r: 0.09, art: 'ionisch' });
  const y1 = gebaelk(b, 2.96, 0.42, P + 1.35, { x: mx, z: -0.07, fries: F.blau });
  tor(b, mx, -0.24, 0, { w: 0.6, h: 1.05, y0: P });
  for (const s of [-1, 1]) {
    b.teil(quader(0.36, 0.8, 0.02), F.blau, mx + s * 0.84, P + 0.75, -0.238);
    statue(b, mx + s * 0.84, P, -0.14, { s: 0.68, sockel: 0.3, pose: s < 0 ? 'rolle' : 'kranz' });
  }
  inschrift(b, 'BIBLIOTHECA', mx, P + 1.52, 0.15, 0, 1.5, 0.11);
  // oberes Geschoss: kleinere Säulen, Bogenfenster, drei Giebelchen
  for (const dx of [-1.25, -0.42, 0.42, 1.25]) saeule(b, mx + dx, -0.05, 1.0, { y0: y1, r: 0.07, art: 'korinthisch' });
  for (const dx of [-0.84, 0, 0.84]) fensterR(b, mx + dx, y1 + 0.5, -0.24, 0, { w: 0.3, h: 0.46 });
  const y2 = gebaelk(b, 2.96, 0.36, y1 + 1.0, { x: mx, z: -0.09 });
  tympanon(b, 0.95, 0.3, y2, 0.02, { x: mx, relief: 'kranz', akroter: false });
  for (const s of [-1, 1]) tympanon(b, 0.7, 0.22, y2, 0.02, { x: mx + s * 0.98, relief: 'keins', akroter: false });
  ziegeldach(b, 3.0, 1.7, 0.5, P + 2.9, { x: mx, z: -1.05, wand: F.marmor });
  for (const yy of [P + 0.95, y1 + 0.5]) fensterR(b, mx - 1.455, yy, -1.05, -Math.PI / 2, { w: 0.28, h: 0.46 });
  // Eule der Minerva auf dem mittleren Giebel – sie dreht den Kopf
  b.teil(kugel(0.09, 8, 6), F.bronze, mx, y2 + 0.42, 0.02, { sy: 1.3, metall: true });
  b.lebendig(mx, y2 + 0.56, 0.02, (u) => {
    u.teil(kugel(0.08, 8, 6), F.bronze, 0, 0, 0, M);
    for (const q of [-1, 1]) {
      u.teil(kugel(0.026, 6, 5), F.gold, q * 0.035, 0.01, 0.065, M);
      u.teil(kegel(0.02, 0.06, 4), F.bronze, q * 0.05, 0.08, 0, M);
    }
  }, (obj, t) => {
    const takt = Math.floor(t / 2.5);
    obj.rotation.y = Math.sin(takt * 2.1) * 1.3 * Math.min(1, (t % 2.5) * 4) + Math.sin((takt - 1) * 2.1) * 1.3 * Math.max(0, 1 - (t % 2.5) * 4);
  });
  // Treppenwangen mit Räucherbecken
  for (const s of [-1, 1]) {
    b.teil(quader(0.3, 0.4, 0.64), F.travertin, mx + s * 1.22, BODEN + 0.2, 0.52);
    b.teil(quader(0.36, 0.05, 0.7), F.marmorHell, mx + s * 1.22, P, 0.52);
    feuerschale(b, mx + s * 1.22, P + 0.02, 0.6, 0.5, 1.4);
  }
  // Lese-Laube rechts: Regal voller Schriftrollen, Lesetisch, Pergola
  const ax = 1.72;
  const A = BODEN + 0.16;
  b.teil(quader(1.15, 0.16, 2.2), F.travertin, ax, BODEN + 0.08, -0.8);
  b.teil(quader(1.15, 1.55, 0.14), F.marmor, ax, A + 0.775, -1.83);
  b.teil(quader(1.0, 1.2, 0.24), F.holz, ax, A + 0.6, -1.64);
  b.teil(quader(0.9, 1.08, 0.02), F.holzDunkel, ax, A + 0.6, -1.515);
  for (let j = 0; j < 4; j++) {
    b.teil(quader(0.92, 0.025, 0.05), F.holz, ax, A + 0.07 + j * 0.27, -1.5);
    for (let i = 0; i < 6; i++) {
      if ((i * 5 + j * 3) % 7 === 0) continue;
      b.teil(zylinder(0.045, 0.045, 0.07, 8), i % 3 === 1 ? F.marmorDunkel : F.tuch, ax - 0.375 + i * 0.15, A + 0.14 + j * 0.27, -1.48, { rx: Math.PI / 2 });
      if ((i + j) % 2) b.teil(quader(0.025, 0.07, 0.012), F.rot, ax - 0.375 + i * 0.15, A + 0.09 + j * 0.27, -1.44);
    }
  }
  for (const [px, pz] of [[-0.5, 0.2], [0.5, 0.2], [-0.5, -1.7], [0.5, -1.7]] as const) saeule(b, ax + px, pz, 1.6, { y0: A, r: 0.06 });
  for (const q of [-1, 1]) b.teil(quader(0.07, 0.07, 2.2), F.holzDunkel, ax + q * 0.5, A + 1.63, -0.75);
  for (let i = 0; i < 5; i++) b.teil(quader(1.2, 0.05, 0.05), F.holzDunkel, ax, A + 1.69, -1.7 + i * 0.47);
  for (const [lx, lz] of [[-0.3, -1.2], [0.25, -0.7], [-0.1, -0.2], [0.35, -1.55]] as const) b.teil(ikosaeder(0.16, 0), F.lorbeer, ax + lx, A + 1.75, lz, { flach: true, sy: 0.6 });
  b.mit(ax, A, -0.6, 0, () => {
    b.teil(quader(0.75, 0.05, 0.42), F.holz, 0, 0.42, 0);
    for (const [tx, tz2] of [[-0.32, -0.16], [0.32, -0.16], [-0.32, 0.16], [0.32, 0.16]] as const) b.teil(quader(0.05, 0.4, 0.05), F.holzDunkel, tx, 0.2, tz2);
    b.teil(quader(0.36, 0.012, 0.2), F.tuch, -0.08, 0.452, 0);
    for (const q of [-1, 1]) b.teil(zylinder(0.025, 0.025, 0.24, 6), F.tuch, -0.08 + q * 0.19, 0.47, 0, { rx: Math.PI / 2 });
    b.teil(zylinder(0.03, 0.035, 0.05, 6), F.bronze, 0.25, 0.47, 0.1, M);
    b.teil(quader(0.3, 0.3, 0.3), F.holzHell, 0, 0.15, 0.48);
  });
  b.teil(zylinder(0.11, 0.11, 0.24, 8), F.pompeji, ax + 0.32, A + 0.12, 0.0);
  for (const [dx, dz] of [[-0.04, 0], [0.04, 0.03], [0, -0.05]] as const) b.teil(zylinder(0.025, 0.025, 0.18, 6), F.tuch, ax + 0.32 + dx, A + 0.3, dz, { rz: dx * 3 });
  haengelampe(b, ax, A + 1.66, -0.75, 0.3);
  banner(b, ax, A + 1.66, 0.2, 0, F.blau, 0.42, 0.5);
  lorbeer(b, -2.1, BODEN, 1.3, 1.0);
  zypresse(b, 2.1, BODEN, 1.3, 1.1);
  return { rauch: [V(mx + 1.22, P + 0.95, 0.6)], hoehe: 4.4 };
};

/** Post = Station des Cursus publicus: Amtsstube mit Schalter, Stall mit Bögen, Taubenturm mit Signalwimpel, Botenpferd an der Tränke */
const post: Bauer = (b) => {
  platz(b, 'pflaster');
  const ax = -0.95;
  const az = -1.0;
  b.teil(quader(2.1, 1.55, 1.7), F.marmor, ax, BODEN + 0.775, az);
  b.teil(quader(2.12, 0.5, 1.72), F.pompeji, ax, BODEN + 0.25, az);
  b.teil(quader(2.14, 0.05, 1.74), F.marmorHell, ax, BODEN + 0.52, az);
  b.teil(quader(2.2, 0.08, 1.8), F.marmorHell, ax, BODEN + 1.55, az);
  ziegeldach(b, 2.1, 1.7, 0.7, BODEN + 1.59, { x: ax, z: az, wand: F.marmor });
  tor(b, ax - 0.5, az + 0.86, 0, { w: 0.5, h: 0.95, farbe: F.holz });
  // Schalter: Fenster, Brett, Briefrollen
  fensterR(b, ax + 0.42, BODEN + 1.0, az + 0.86, 0, { w: 0.6, h: 0.46, bogen: false, kreuz: true });
  b.teil(quader(0.8, 0.05, 0.22), F.holz, ax + 0.42, BODEN + 0.7, az + 0.96);
  for (let i = 0; i < 4; i++) b.teil(zylinder(0.03, 0.03, 0.18, 6), F.tuch, ax + 0.18 + i * 0.16, BODEN + 0.755, az + 0.97, { rx: Math.PI / 2 });
  b.teil(kugel(0.022, 5, 4), F.rot, ax + 0.34, BODEN + 0.77, az + 1.06);
  inschrift(b, 'CVRSVS PVBLICVS', ax, BODEN + 1.4, az + 0.87, 0, 1.6, 0.15);
  fensterR(b, ax - 1.06, BODEN + 1.0, az, -Math.PI / 2, { w: 0.26, h: 0.4 });
  wandfackel(b, ax - 0.9, BODEN + 1.0, az + 0.86);
  b.teil(quader(0.24, 0.5, 0.24), F.marmor, ax - 0.6, BODEN + 2.25, az - 0.35);
  b.teil(quader(0.3, 0.06, 0.3), F.marmorDunkel, ax - 0.6, BODEN + 2.5, az - 0.35);
  // hängendes Zeichen: Brief mit rotem Siegel
  b.teil(quader(0.04, 0.04, 0.5), F.bronze, ax + 1.0, BODEN + 1.5, az + 1.08, M);
  pendelnd(b, ax + 1.0, BODEN + 1.48, az + 1.28, (u) => {
    u.teil(quader(0.44, 0.34, 0.03), F.holzHell, 0, -0.2, 0);
    for (const q of [-1, 1]) {
      u.teil(quader(0.32, 0.2, 0.012), F.tuch, 0, -0.2, q * 0.02);
      u.teil(kugel(0.035, 6, 5), F.rot, 0, -0.2, q * 0.03, { sz: 0.5 });
    }
  }, { winkel: 0.1, tempo: 1.3 });
  // Stall mit zwei Bögen, ein Pferd schaut heraus
  const sx = 1.12;
  const sz = -1.3;
  b.teil(quader(1.95, 1.25, 0.14), F.marmor, sx, BODEN + 0.625, -1.85);
  for (const q of [-1, 1]) b.teil(quader(0.14, 1.25, 1.1), F.marmor, sx + q * 0.905, BODEN + 0.625, sz);
  for (const q of [-1, 1]) {
    b.teil(bogenwand(0.975, 1.25, 0.66, 0.62, 0.14), F.marmor, sx + q * 0.4875, BODEN, -0.75);
    b.teil(quader(0.66, 0.42, 0.04), F.holz, sx + q * 0.4875, BODEN + 0.21, -0.74);
    b.teil(quader(0.66, 0.04, 0.05), F.holzDunkel, sx + q * 0.4875, BODEN + 0.42, -0.735);
  }
  b.teil(quader(1.7, 1.15, 0.9), F.dunkel, sx, BODEN + 0.575, sz - 0.02);
  pultdach(b, sx, BODEN + 1.42, sz + 0.02, 2.05, 1.3, 0.28);
  b.lebendig(sx - 0.4875, BODEN + 0.62, -0.72, (u) => {
    u.teil(quader(0.1, 0.3, 0.11), '#4a3a30', 0.04, 0.1, 0, { rz: -0.55 });
    u.teil(kasten(0.23, 0.11, 0.12, 0.03), '#4a3a30', 0.18, 0.25, 0);
    for (const q of [-1, 1]) u.teil(kegel(0.022, 0.07, 4), '#4a3a30', 0.1, 0.35, q * 0.04);
  }, (obj, t) => {
    obj.rotation.z = Math.sin(t * 0.9) * 0.12 + (t % 7 < 0.8 ? Math.sin(((t % 7) / 0.8) * Math.PI) * 0.35 : 0);
    obj.rotation.y = -Math.PI / 2 + Math.sin(t * 0.37) * 0.3;
  }, -Math.PI / 2);
  // Taubenturm mit Signalwimpel
  const tx = 1.62;
  const tz = -1.42;
  b.teil(quader(0.9, 3.0, 0.9), F.marmor, tx, BODEN + 1.5, tz);
  b.teil(quader(0.96, 0.07, 0.96), F.marmorHell, tx, BODEN + 2.1, tz);
  b.teil(quader(1.04, 0.09, 1.04), F.marmorHell, tx, BODEN + 3.0, tz);
  for (const [dx, dy] of [[-0.2, 2.52], [0.2, 2.52], [0, 2.78]] as const) b.teil(zylinder(0.07, 0.07, 0.03, 8), F.dunkel, tx + dx, BODEN + dy, tz + 0.455, { rx: Math.PI / 2 });
  b.teil(quader(0.6, 0.03, 0.12), F.holz, tx, BODEN + 2.4, tz + 0.5);
  b.teil(kugel(0.05, 6, 5), '#e8e4dc', tx - 0.15, BODEN + 2.46, tz + 0.5, { sx: 1.4 });
  fensterR(b, tx, BODEN + 1.72, tz + 0.46, 0, { w: 0.22, h: 0.36 });
  fensterR(b, tx + 0.46, BODEN + 2.5, tz, Math.PI / 2, { w: 0.22, h: 0.36 });
  b.teil(pyramide(1.2, 0.62), F.ziegel, tx, BODEN + 3.05 + 0.31, tz, { name: 'dach', flach: true });
  b.teil(zylinder(0.015, 0.02, 0.9, 5), F.holzDunkel, tx, BODEN + 4.05, tz);
  wehend(b, tx, BODEN + 4.36, tz, (u) => {
    u.teil(quader(0.44, 0.22, 0.012), F.rot, 0.23, 0, 0);
    u.teil(quader(0.44, 0.04, 0.018), F.gold, 0.23, -0.09, 0);
  }, { achse: 'y', staerke: 0.35, tempo: 2.2 });
  vogel(b, tx, BODEN + 3.9, tz, 1.1, '#e8e4dc', { tempo: 0.7 });
  vogel(b, tx, BODEN + 3.4, tz, 1.5, '#cfd3d8', { tempo: -0.5 });
  // Hof: Tränke, gesatteltes Botenpferd, Bote, Meilenstein, Tisch mit Rollen und Wachstafeln
  b.teil(kasten(0.9, 0.24, 0.3, 0.03), F.travertin, 1.15, BODEN + 0.12, 0.2);
  b.teil(quader(0.8, 0.02, 0.2), F.wasser, 1.15, BODEN + 0.235, 0.2, { glanz: true });
  ross(b, 1.2, 0.82, '#8a5a3a', { y0: BODEN, ry: Math.PI / 2, kopf: 'trinkt', sattel: F.rot });
  b.teil(kasten(0.12, 0.16, 0.1, 0.02), F.holzHell, 1.33, BODEN + 0.58, 0.85);
  figuerchen(b, 0.62, BODEN, 1.0, { hemd: F.ocker, kopf: 'hut', umhang: F.rot, ry: 0.5, arm: 'vor', s: 1.05 });
  b.teil(zylinder(0.14, 0.16, 0.75, 8), F.marmorHell, -2.02, BODEN + 0.375, 1.35);
  b.teil(halbkugel(0.14, 8), F.marmorHell, -2.02, BODEN + 0.75, 1.35);
  inschrift(b, 'M·P·I', -2.02, BODEN + 0.5, 1.5, 0, 0.2, 0.11);
  b.mit(-0.75, BODEN, 0.8, 0.1, () => {
    b.teil(quader(0.95, 0.05, 0.46), F.holz, 0, 0.42, 0);
    for (const [px, pz] of [[-0.42, -0.18], [0.42, -0.18], [-0.42, 0.18], [0.42, 0.18]] as const) b.teil(quader(0.05, 0.4, 0.05), F.holzDunkel, px, 0.2, pz);
    b.teil(zylinder(0.09, 0.09, 0.2, 8), F.pompeji, -0.3, 0.55, 0);
    for (const [dx, dz] of [[-0.03, 0], [0.04, 0.02], [0, -0.04]] as const) b.teil(zylinder(0.022, 0.022, 0.16, 6), F.tuch, -0.3 + dx, 0.7, dz, { rz: dx * 4 });
    b.teil(quader(0.22, 0.02, 0.16), F.holzHell, 0.02, 0.455, 0.08, { ry: 0.3 });
    b.teil(quader(0.17, 0.022, 0.11), F.dunkel, 0.02, 0.458, 0.08, { ry: 0.3 });
    for (let i = 0; i < 3; i++) b.teil(quader(0.2, 0.018, 0.13), F.tuch, 0.3, 0.455 + i * 0.02, -0.05, { ry: i * 0.25 });
    b.teil(kugel(0.022, 5, 4), F.rot, 0.3, 0.515, -0.05);
  });
  sack(b, -0.1, BODEN, 0.2, 0.9);
  sack(b, 0.12, BODEN, 0.42, 0.75);
  return { rauch: [V(ax - 0.6, BODEN + 2.6, az - 0.35)], hoehe: 4.5 };
};

/** Marktplatz = Forum: Brunnen mit goldener Figur, Mosaikring, Rednertribüne mit Schiffsschnäbeln, Stände, Ehrensäule */
const marktplatz: Bauer = (b) => {
  grundplatte(b, { rand: F.pflaster, flaeche: F.travertin, kante: F.pflasterDunkel, fugen: '#c4b089', platten: 9 });
  const fz = 0.05;
  for (let i = 0; i < 20; i++) {
    const a = (i * TAU) / 20;
    b.teil(quader(0.31, 0.012, 0.17), i % 2 ? F.blau : F.marmorHell, Math.sin(a) * 1.12, BODEN + 0.014, fz + Math.cos(a) * 1.12, { ry: a, ...K });
  }
  // Brunnen: achteckiges Becken, Schale, goldener Neptun, vier Strahlen
  b.teil(zylinder(0.85, 0.9, 0.12, 8), F.marmorDunkel, 0, BODEN + 0.06, fz);
  b.teil(zylinder(0.74, 0.78, 0.34, 8), F.marmor, 0, BODEN + 0.26, fz);
  b.teil(zylinder(0.8, 0.8, 0.05, 8), F.marmorHell, 0, BODEN + 0.42, fz);
  b.teil(zylinder(0.66, 0.66, 0.03, 8), F.wasser, 0, BODEN + 0.455, fz, { glanz: true });
  b.teil(zylinder(0.16, 0.22, 0.6, 8), F.marmor, 0, BODEN + 0.7, fz);
  b.teil(zylinder(0.44, 0.14, 0.14, 10), F.marmorHell, 0, BODEN + 1.05, fz);
  b.teil(zylinder(0.38, 0.38, 0.02, 10), F.wasser, 0, BODEN + 1.125, fz, { glanz: true });
  statue(b, 0, BODEN + 1.12, fz, { s: 0.55, sockel: 0.2, farbe: F.gold, metall: true, pose: 'speer' });
  pulsierend(b, 0, BODEN + 0.47, fz, (u) => {
    for (let i = 0; i < 4; i++) {
      const a = (i * TAU) / 4 + 0.4;
      u.teil(zylinder(0.02, 0.035, 0.64, 5), '#bfe6f5', Math.sin(a) * 0.47, 0.32, Math.cos(a) * 0.47, { rz: -Math.sin(a) * 0.14, rx: Math.cos(a) * 0.14, transparent: 0.75, keinSchatten: true });
    }
  }, { von: 0.9, bis: 1.05, tempo: 6, nurY: true });
  // Marktstände mit gestreiften Sonnensegeln
  const stand = (x: number, z: number, ry: number, f1: string, waren: () => void) =>
    b.mit(x, BODEN, z, ry, () => {
      for (const [sx, sz] of [[-0.5, -0.3], [0.5, -0.3], [-0.5, 0.34], [0.5, 0.34]] as const) b.teil(quader(0.05, sz < 0 ? 1.36 : 1.06, 0.05), F.holzDunkel, sx, (sz < 0 ? 1.36 : 1.06) / 2, sz);
      b.teil(quader(1.1, 0.06, 0.6), F.holz, 0, 0.5, 0.02);
      b.teil(quader(1.06, 0.42, 0.04), F.pompeji, 0, 0.26, 0.3);
      b.teil(quader(1.06, 0.04, 0.045), F.ocker, 0, 0.4, 0.302);
      for (let i = 0; i < 6; i++) b.teil(quader(0.2, 0.035, 0.86), i % 2 ? f1 : F.tuch, -0.5 + i * 0.2, 1.22, 0.03, { rx: 0.36, name: i % 2 ? 'dach' : 'dach2' });
      waren();
    });
  stand(-1.3, -1.2, 0, F.rot, () => {
    korb(b, -0.33, 0.53, 0.02, [F.rot, F.rot, F.gold, F.rot, F.gold]);
    korb(b, 0, 0.53, 0.02, [F.lorbeer, F.gold, F.lorbeer, F.purpur, F.lorbeer]);
    korb(b, 0.33, 0.53, 0.02, [F.purpur, F.purpur, F.purpur, F.purpur]);
    amphore(b, 0.72, 0, 0.1, 0.9);
  });
  stand(1.3, -1.2, 0, F.blau, () => {
    for (let i = 0; i < 5; i++) b.teil(kugel(0.07, 6, 5), F.holzHell, -0.38 + i * 0.13, 0.56, 0.1 - (i % 2) * 0.14, { sy: 0.55 });
    // Garküche: Bronzekessel über der Glut
    b.teil(zylinder(0.13, 0.1, 0.14, 8), F.bronze, 0.32, 0.6, 0, M);
    b.teil(zylinder(0.11, 0.11, 0.02, 8), F.pompeji, 0.32, 0.67, 0);
    b.teil(zylinder(0.012, 0.012, 0.4, 4), F.holz, -0.3, 1.05, -0.28, { rz: Math.PI / 2 });
    for (let i = 0; i < 3; i++) b.teil(kugel(0.05, 6, 5), F.pompeji, -0.42 + i * 0.12, 0.96, -0.28, { sy: 1.5 });
    amphore(b, -0.75, 0, 0.15, 1.0);
    amphore(b, -0.72, 0, -0.12, 0.85, F.ziegelDunkel);
  });
  stand(-1.62, 0.72, Math.PI / 2, F.ocker, () => {
    for (const [i, f] of [F.rot, F.blau, F.purpur, F.tuch].entries()) b.teil(zylinder(0.055, 0.055, 0.5, 8), f, -0.36 + i * 0.13, 0.585, 0.02, { rx: Math.PI / 2 });
    for (let i = 0; i < 3; i++) b.teil(zylinder(0.07 - i * 0.012, 0.05, 0.1, 8), F.ziegel, 0.25 + (i % 2) * 0.16, 0.58 + Math.floor(i / 2) * 0.1, 0.05 - (i % 2) * 0.1);
  });
  // Rednertribüne (Rostra) mit bronzenen Schiffsschnäbeln und zwei Standarten
  b.teil(quader(1.2, 0.45, 0.55), F.marmor, 0, BODEN + 0.225, -1.85);
  b.teil(quader(1.28, 0.05, 0.61), F.marmorHell, 0, BODEN + 0.47, -1.85);
  for (const rx of [-0.4, 0, 0.4]) b.teil(kegel(0.07, 0.3, 6), F.bronze, rx, BODEN + 0.26, -1.48, { rx: Math.PI / 2, metall: true });
  standarte(b, -0.48, BODEN + 0.5, -1.95, 1.5, F.rot);
  standarte(b, 0.48, BODEN + 0.5, -1.95, 1.5, F.rot);
  // Ehrensäule mit goldener Figur
  b.teil(quader(0.5, 0.4, 0.5), F.marmor, 1.78, BODEN + 0.2, 0.5);
  b.teil(zylinder(0.15, 0.17, 2.1, 10), F.marmorHell, 1.78, BODEN + 1.45, 0.5);
  for (let i = 0; i < 6; i++) b.teil(zylinder(0.168, 0.168, 0.03, 10), F.marmorDunkel, 1.78, BODEN + 0.62 + i * 0.33, 0.5);
  b.teil(quader(0.44, 0.08, 0.44), F.marmorHell, 1.78, BODEN + 2.54, 0.5);
  statue(b, 1.78, BODEN + 2.58, 0.5, { s: 0.6, sockel: 0, farbe: F.gold, metall: true, pose: 'kranz' });
  feuerschale(b, -2.05, BODEN, 1.75, 0.9);
  feuerschale(b, 2.1, BODEN, -0.6, 0.9);
  amphore(b, 0.42, BODEN, -1.25, 1.0);
  kleintier(b, 0.95, 1.35, 'taube', '#e8e4dc', { y0: BODEN, ry: 2.5 });
  b.teil(kugel(0.05, 6, 5), '#cfd3d8', 0.4, BODEN + 0.5, fz + 0.72, { sx: 1.4 });
  return { rauch: [V(1.62, BODEN + 0.85, -1.2)], hoehe: 3.2, anker: { tafel: { pos: [1.05, BODEN, 2.2], ry: -0.12 } } };
};

/** Corpshaus = Thermen-Vorhalle mit Taverne: Kuppel und Tonnengewölbe, Schanktresen mit eingelassenen Töpfen, Weinlaube */
const corpshaus: Bauer = (b) => {
  platz(b, 'pflaster');
  const hz = -1.05;
  b.teil(quader(3.6, 1.9, 1.7), F.marmor, 0, BODEN + 0.95, hz);
  b.teil(quader(3.62, 0.55, 1.72), F.pompeji, 0, BODEN + 0.275, hz);
  b.teil(quader(3.64, 0.05, 1.74), F.marmorHell, 0, BODEN + 0.57, hz);
  b.teil(quader(3.7, 0.1, 1.8), F.marmorHell, 0, BODEN + 1.9, hz);
  for (const s of [-1, 1]) {
    b.teil(tonne(0.62, 1.6), F.ziegel, s * 1.2, BODEN + 1.95, hz, { name: 'dach2' });
    b.teil(zylinder(0.6, 0.6, 0.06, 16), F.marmor, s * 1.2, BODEN + 1.95, hz + 0.815, { rx: Math.PI / 2 });
    fenster(b, s * 1.2, BODEN + 2.22, hz + 0.85, 0, { rund: true, w: 0.36, rahmen: F.marmorDunkel });
    fensterR(b, s * 1.2, BODEN + 1.25, hz + 0.86, 0, { w: 0.34, h: 0.5 });
    fensterR(b, s * 1.81, BODEN + 1.25, hz, (s * Math.PI) / 2, { w: 0.34, h: 0.5 });
  }
  b.teil(zylinder(0.95, 0.95, 0.35, 8), F.marmor, 0, BODEN + 2.1, hz);
  b.teil(zylinder(1.02, 1.02, 0.06, 8), F.marmorHell, 0, BODEN + 2.28, hz);
  kuppel(b, 0, BODEN + 2.3, hz, 0.92, F.ziegel, { sy: 0.72 });
  const top = BODEN + 2.3 + 0.92 * 0.72;
  b.teil(zylinder(0.16, 0.16, 0.05, 10), F.dunkel, 0, top - 0.01, hz);
  b.teil(torus(0.17, 0.025), F.bronze, 0, top + 0.01, hz, { rx: Math.PI / 2, metall: true });
  // Vorhalle
  const V0 = BODEN + 0.14;
  b.teil(quader(1.95, 0.14, 0.78), F.travertin, 0, BODEN + 0.07, 0.17);
  for (const px of [-0.82, -0.28, 0.28, 0.82]) saeule(b, px, 0.44, 1.4, { y0: V0, r: 0.085, art: 'ionisch' });
  const yV = gebaelk(b, 1.95, 0.76, V0 + 1.4, { z: 0.16, fries: F.blau });
  ziegeldach(b, 0.76, 1.95, 0.42, yV, { z: 0.16, quer: true, ueber: 0.05, rippen: false });
  tympanon(b, 1.95, 0.42, yV, 0.52, { relief: 'kranz' });
  tor(b, 0, -0.19, 0, { w: 0.6, h: 1.05, y0: V0, farbe: F.holz, bogen: true });
  inschrift(b, 'THERMAE', 0, V0 + 1.57, 0.555, 0, 1.0, 0.11);
  haengelampe(b, 0, V0 + 1.38, 0.2, 0.22);
  banner(b, -1.72, BODEN + 1.8, -0.2, 0, F.rot, 0.72, 0.26);
  // Schornstein der Heizung (Praefurnium)
  b.teil(quader(0.26, 2.5, 0.26), F.travertin, 1.95, BODEN + 1.25, -1.6);
  b.teil(quader(0.34, 0.07, 0.34), F.marmorDunkel, 1.95, BODEN + 2.5, -1.6);
  // Taverne rechts: gemauerter Tresen mit Töpfen, Amphoren, gestreiftes Sonnensegel, Wirtshausschild
  b.mit(1.5, BODEN, 0.85, 0, () => {
    b.teil(quader(1.15, 0.5, 0.32), F.marmor, 0, 0.25, 0.3);
    b.teil(quader(0.32, 0.5, 0.8), F.marmor, 0.42, 0.25, -0.2);
    b.teil(quader(1.19, 0.04, 0.36), F.marmorDunkel, 0, 0.52, 0.3);
    b.teil(quader(0.36, 0.04, 0.84), F.marmorDunkel, 0.42, 0.52, -0.2);
    for (let i = 0; i < 4; i++) b.teil(quader(0.24, 0.34, 0.012), i % 2 ? F.ocker : F.pompeji, -0.42 + i * 0.28, 0.25, 0.467);
    for (const dx of [-0.35, 0, 0.35]) {
      b.teil(zylinder(0.1, 0.1, 0.02, 10), F.dunkel, dx, 0.545, 0.3);
      b.teil(torus(0.1, 0.018), F.ziegel, dx, 0.55, 0.3, { rx: Math.PI / 2 });
    }
    for (const dz of [-0.05, -0.25]) b.teil(zylinder(0.035, 0.03, 0.07, 6), F.bronze, 0.42, 0.58, dz, M);
    amphore(b, 0.42, 0.54, -0.48, 0.5);
    for (const px of [-0.55, 0.6]) b.teil(quader(0.05, 1.3, 0.05), F.holzDunkel, px, 0.65, 0.46);
    for (let i = 0; i < 5; i++) b.teil(quader(0.24, 0.03, 1.56), i % 2 ? F.tuch : F.rot, -0.46 + i * 0.24, 1.5, -0.3, { rx: 0.29 });
  });
  for (let i = 0; i < 4; i++) amphore(b, 1.02 + i * 0.2, BODEN, -0.02, 0.85, i % 2 ? F.ziegelDunkel : F.ziegel);
  b.teil(quader(0.9, 0.04, 0.04), F.holz, 1.32, BODEN + 0.3, 0.08);
  b.teil(quader(0.04, 0.04, 0.3), F.bronze, 2.15, BODEN + 1.3, 1.45, M);
  pendelnd(b, 2.15, BODEN + 1.28, 1.56, (u) => {
    u.teil(quader(0.36, 0.34, 0.03), F.holzHell, 0, -0.2, 0);
    for (const q of [-1, 1]) {
      for (const [gx, gy] of [[-0.06, -0.14], [0.02, -0.14], [-0.02, -0.21], [-0.1, -0.21], [-0.06, -0.28]] as const) u.teil(kugel(0.04, 6, 5), F.purpur, gx, gy, q * 0.03);
      u.teil(zylinder(0.035, 0.05, 0.14, 6), F.gold, 0.1, -0.2, q * 0.03);
    }
  }, { winkel: 0.12, tempo: 1.2 });
  kleintier(b, 1.15, 1.15, 'katze', '#d8a25a', { y0: BODEN + 0.54, ry: 0.6, s: 0.85 });
  // Weinlaube links: Tisch, Bänke, Becher, Würfel
  b.mit(-1.5, BODEN, 0.92, 0, () => {
    for (const [px, pz] of [[-0.55, -0.5], [0.55, -0.5], [-0.55, 0.5], [0.55, 0.5]] as const) b.teil(quader(0.06, 1.35, 0.06), F.holz, px, 0.675, pz);
    for (const pz of [-0.5, 0.5]) b.teil(quader(1.3, 0.05, 0.05), F.holzDunkel, 0, 1.36, pz);
    for (let i = 0; i < 5; i++) b.teil(quader(0.04, 0.04, 1.2), F.holzDunkel, -0.5 + i * 0.25, 1.4, 0);
    for (let i = 0; i < 8; i++) {
      const lx = -0.5 + ((i * 37) % 100) / 100;
      const lz = -0.45 + ((i * 59) % 90) / 100;
      b.teil(ikosaeder(0.15, 0), i % 3 ? F.lorbeer : '#5f8f3e', lx, 1.46, lz, { flach: true, sy: 0.5 });
      if (i % 2) for (let k = 0; k < 3; k++) b.teil(kugel(0.03, 5, 4), F.purpur, lx + (k - 1) * 0.025, 1.34 - k * 0.035, lz);
    }
    b.teil(zylinder(0.03, 0.04, 1.35, 5), F.holz, -0.6, 0.675, 0.56, { rz: -0.04 });
    b.teil(quader(0.72, 0.05, 0.4), F.holz, 0, 0.42, 0);
    for (const q of [-1, 1]) {
      b.teil(quader(0.06, 0.4, 0.34), F.holzDunkel, q * 0.3, 0.2, 0);
      b.teil(quader(0.72, 0.04, 0.14), F.holzHell, 0, 0.24, q * 0.36);
      for (const p of [-1, 1]) b.teil(quader(0.05, 0.22, 0.12), F.holzDunkel, p * 0.3, 0.11, q * 0.36);
    }
    for (const [cx, cz] of [[-0.2, 0.08], [0.18, -0.1]] as const) b.teil(zylinder(0.035, 0.03, 0.07, 6), F.bronze, cx, 0.48, cz, M);
    amphore(b, 0.02, 0.445, 0.02, 0.42);
    for (const [dx, dz] of [[-0.05, -0.1], [0.24, 0.1]] as const) b.teil(quader(0.035, 0.035, 0.035), F.tuch, dx, 0.463, dz, { ry: dx * 9 });
  });
  feuerschale(b, -0.72, BODEN, 1.25, 0.72, 1.5);
  return { rauch: [V(0, top + 0.1, hz), V(1.95, BODEN + 2.65, -1.6)], hoehe: 3.5 };
};

/** Bank = Aerarium (Schatzhaus): geschlossener Quaderbau auf hohem Podium, Tonnendach, Bronzetor mit Riegeln, Münzen überall */
const bank: Bauer = (b) => {
  platz(b, 'pflaster');
  const P = BODEN + 0.5;
  const cz = -0.65;
  b.teil(quader(3.2, 0.5, 2.9), F.travertin, 0, BODEN + 0.25, cz + 0.1);
  b.teil(quader(3.26, 0.07, 2.96), F.marmorDunkel, 0, BODEN + 0.035, cz + 0.1);
  b.teil(quader(3.26, 0.06, 2.96), F.marmorHell, 0, P - 0.03, cz + 0.1);
  stufen(b, 0, 0.9, 1.5, 4, BODEN, P, 0.19);
  for (const s of [-1, 1]) {
    b.teil(quader(0.3, 0.5, 0.76), F.travertin, s * 0.92, BODEN + 0.25, 1.28);
    b.teil(quader(0.36, 0.05, 0.82), F.marmorHell, s * 0.92, P, 1.28);
    feuerschale(b, s * 0.92, P + 0.02, 1.4, 0.55);
  }
  const W = 2.7;
  const D = 2.0;
  const H = 1.9;
  b.teil(quader(W, H, D), F.marmorDunkel, 0, P + H / 2, cz);
  for (let i = 1; i < 5; i++) b.teil(quader(W + 0.012, 0.018, D + 0.012), F.pflasterDunkel, 0, P + i * 0.38, cz, K);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let i = 0; i < 5; i++) b.teil(quader(0.24 + (i % 2) * 0.08, 0.34, 0.24 + ((i + 1) % 2) * 0.08), F.marmorHell, sx * (W / 2 - 0.1), P + 0.19 + i * 0.38, cz + sz * (D / 2 - 0.1));
  const yG = gebaelk(b, W + 0.1, D + 0.1, P + H, { z: cz, fries: F.pompeji, scheiben: true });
  // Tonnendach mit Gurtbögen, vorn die Lünette mit der großen Goldmünze
  b.teil(tonne(1.3, D - 0.1, 14), F.ziegel, 0, yG, cz - 0.03, { sy: 0.62, name: 'dach' });
  for (const dz of [-0.6, 0, 0.6]) b.teil(tonne(1.325, 0.12, 14), F.ziegelDunkel, 0, yG, cz - 0.03 + dz, { sy: 0.62, name: 'dach2' });
  b.teil(zylinder(1.28, 1.28, 0.08, 20), F.marmor, 0, yG, cz + D / 2 - 0.1, { rx: Math.PI / 2, sz: 0.62 });
  b.teil(torus(1.28, 0.05), F.marmorHell, 0, yG, cz + D / 2 - 0.06, { sy: 0.62 });
  b.teil(zylinder(0.3, 0.3, 0.05, 16), F.gold, 0, yG + 0.36, cz + D / 2 - 0.05, { rx: Math.PI / 2, metall: true });
  b.teil(kugel(0.13, 8, 6), F.gold, 0.02, yG + 0.36, cz + D / 2 - 0.03, { sz: 0.35, metall: true });
  b.teil(torus(0.3, 0.022), F.bronze, 0, yG + 0.36, cz + D / 2 - 0.03, M);
  // goldener Adler auf dem Scheitel
  b.teil(kugel(0.09, 6, 5), F.gold, 0, yG + 0.93, cz + D / 2 - 0.2, { sy: 1.3, metall: true });
  b.teil(kugel(0.055, 6, 5), F.gold, 0, yG + 1.08, cz + D / 2 - 0.16, M);
  for (const s of [-1, 1]) b.teil(quader(0.4, 0.07, 0.03), F.gold, s * 0.24, yG + 0.98, cz + D / 2 - 0.2, { rz: s * 0.35, metall: true });
  // Bronzetor mit Riegeln und Schloss, vergitterte Schlitzfenster
  const vz = cz + D / 2;
  tor(b, 0, vz + 0.01, 0, { w: 0.86, h: 1.3, y0: P, riegel: true });
  b.teil(quader(0.16, 0.2, 0.04), F.gold, 0, P + 0.65, vz + 0.1, M);
  b.teil(torus(0.08, 0.02), F.gold, 0, P + 0.56, vz + 0.12, M);
  inschrift(b, 'AERARIVM', 0, P + 1.66, vz + 0.02, 0, 1.2, 0.17);
  for (const fx of [-0.98, 0.98]) {
    fensterR(b, fx, P + 1.2, vz, 0, { w: 0.2, h: 0.4, bogen: false });
    for (const q of [-1, 0, 1]) b.teil(quader(0.018, 0.46, 0.02), F.bronze, fx + q * 0.06, P + 1.2, vz + 0.055, M);
  }
  for (const s of [-1, 1]) for (const q of [-1, 1]) fensterR(b, s * (W / 2 + 0.005), P + 1.3, cz + q * 0.5, (s * Math.PI) / 2, { w: 0.2, h: 0.36, bogen: false });
  for (const s of [-1, 1]) banner(b, s * 0.68, P + 1.48, vz, 0, F.purpur, 0.85, 0.2);
  // Schätze auf der Terrasse: offene Truhe (es funkelt), Münzstapel, Barren
  b.mit(1.15, P, 0.62, -0.25, () => {
    b.teil(kasten(0.46, 0.26, 0.3, 0.02), F.holz, 0, 0.13, 0);
    b.teil(kasten(0.46, 0.07, 0.3, 0.02), F.holzDunkel, 0, 0.36, -0.17, { rx: -1.0 });
    for (const q of [-1, 1]) b.teil(quader(0.04, 0.27, 0.31), F.bronze, q * 0.16, 0.135, 0, M);
    b.teil(kugel(0.2, 8, 6), F.gold, 0, 0.2, 0, { sy: 0.5, sz: 0.65, metall: true });
    pulsierend(b, 0.08, 0.34, 0.03, (u) => u.teil(ikosaeder(0.04, 0), '#fff6c8', 0, 0, 0, { leuchten: '#ffe27a', keinSchatten: true }), { von: 0.2, bis: 1.3, tempo: 3 });
  });
  for (let i = 0; i < 6; i++) b.teil(zylinder(0.05, 0.05, 0.05 + ((i * 7) % 5) * 0.035, 8), F.gold, -1.3 + (i % 3) * 0.12, P + (0.05 + ((i * 7) % 5) * 0.035) / 2, 0.55 + Math.floor(i / 3) * 0.13, M);
  for (let i = 0; i < 3; i++) b.teil(quader(0.17, 0.05, 0.08), F.gold, -0.86 + (i === 2 ? 0.045 : i * 0.09) * 1, P + (i === 2 ? 0.075 : 0.025), 0.6 + (i === 2 ? 0 : i * 0.0), { ry: 0.3, metall: true });
  sack(b, -1.85, BODEN, 1.2, 0.95);
  sack(b, 1.82, BODEN, 1.1, 0.85);
  b.teil(zylinder(0.05, 0.05, 0.015, 8), F.gold, 1.6, BODEN + 0.01, 1.4, M);
  b.teil(zylinder(0.05, 0.05, 0.015, 8), F.gold, 1.7, BODEN + 0.01, 1.48, M);
  // die große Münze auf der Stele dreht sich
  b.teil(quader(0.26, 0.1, 0.26), F.marmorDunkel, 2.08, BODEN + 0.05, 1.6);
  b.teil(zylinder(0.05, 0.07, 1.25, 8), F.marmorHell, 2.08, BODEN + 0.7, 1.6);
  drehend(b, 2.08, BODEN + 1.6, 1.6, (u) => {
    u.teil(zylinder(0.25, 0.25, 0.04, 16), F.gold, 0, 0, 0, { rx: Math.PI / 2, metall: true });
    for (const q of [-1, 1]) u.teil(kugel(0.11, 8, 6), F.gold, 0, 0, q * 0.02, { sz: 0.3, metall: true });
  }, { achse: 'y', tempo: 1.1 });
  // Schlot der Münze (Moneta)
  b.teil(zylinder(0.1, 0.13, 0.6, 8), F.ziegelDunkel, -0.9, yG + 0.7, cz - 0.5);
  return { rauch: [V(-0.9, yG + 1.05, cz - 0.5)], hoehe: 4.2 };
};

/** Börse = Basilika: hohes Mittelschiff mit Obergaden, Arkade davor, Apsis; draußen Wechslertisch mit Waage und die Preistafel */
const boerse: Bauer = (b) => {
  platz(b, 'pflaster');
  const nz = -1.1;
  const P = BODEN + 0.14;
  const mx = 0.15;
  b.teil(quader(3.9, 0.14, 2.6), F.travertin, 0.1, BODEN + 0.07, -0.85);
  b.teil(quader(3.3, 2.6, 1.1), F.marmor, mx, P + 1.3, nz);
  const yN = gebaelk(b, 3.36, 1.16, P + 2.6, { x: mx, z: nz, zahn: false });
  ziegeldach(b, 3.36, 1.16, 0.62, yN, { x: mx, z: nz, wand: F.marmor });
  for (let i = 0; i < 6; i++) fensterR(b, mx - 1.35 + i * 0.54, P + 2.12, nz + 0.56, 0, { w: 0.24, h: 0.36 });
  fenster(b, mx + 1.66, yN + 0.22, nz, Math.PI / 2, { rund: true, w: 0.3, rahmen: F.marmorDunkel });
  // Apsis
  b.teil(zylinder(0.55, 0.55, 2.0, 12), F.marmor, -1.5, P + 1.0, nz);
  b.teil(zylinder(0.6, 0.6, 0.07, 12), F.marmorHell, -1.5, P + 2.0, nz);
  b.teil(halbkugel(0.56, 12), F.ziegel, -1.5, P + 2.03, nz, { sy: 0.7, name: 'dach2' });
  fensterR(b, -2.055, P + 1.3, nz, -Math.PI / 2, { w: 0.24, h: 0.44 });
  // Seitenschiff: Arkade mit Halbsäulen, bemalte Rückwand, Tor
  for (let i = 0; i < 5; i++) b.teil(bogenwand(0.66, 1.4, 0.44, 0.75, 0.16), F.marmor, mx - 1.32 + i * 0.66, P, 0.15);
  for (let i = 0; i < 6; i++) saeule(b, mx - 1.65 + i * 0.66, 0.27, 1.4, { y0: P, r: 0.06 });
  for (const q of [-1, 1]) b.teil(quader(0.16, 1.4, 0.7), F.marmor, mx + q * 1.57, P + 0.7, -0.2);
  b.teil(quader(3.28, 0.6, 0.02), F.pompeji, mx, P + 0.3, -0.54);
  b.teil(quader(3.28, 0.7, 0.02), F.ocker, mx, P + 0.97, -0.54);
  tor(b, mx, -0.54, 0, { w: 0.42, h: 0.9, y0: P });
  b.teil(quader(3.44, 0.14, 0.24), F.marmorHell, mx, P + 1.47, 0.15);
  inschrift(b, 'BASILICA · MERCATVS', mx, P + 1.47, 0.275, 0, 1.7, 0.1);
  pultdach(b, mx, P + 1.74, -0.2, 3.4, 0.86, 0.32);
  b.teil(quader(3.3, 1.4, 0.5), F.marmor, mx, P + 0.7, -1.9);
  b.teil(quader(3.4, 0.07, 0.62), F.ziegel, mx, P + 1.5, -1.92, { rx: -0.3, name: 'dach2' });
  // Fahne auf dem First, Lüftung
  b.teil(zylinder(0.015, 0.02, 0.8, 5), F.holzDunkel, mx + 1.6, yN + 1.0, nz);
  wehend(b, mx + 1.6, yN + 1.28, nz, (u) => {
    u.teil(quader(0.42, 0.22, 0.012), F.blau, 0.22, 0, 0);
    u.teil(quader(0.42, 0.04, 0.018), F.gold, 0.22, -0.09, 0);
  }, { achse: 'y', staerke: 0.35, tempo: 2.1 });
  b.teil(zylinder(0.1, 0.12, 0.4, 8), F.ziegelDunkel, mx - 0.9, yN + 0.55, nz - 0.2);
  for (const fx of [-1.72, 2.02]) feuerschale(b, fx, P, 0.3, 0.7);
  // Wechslertisch mit Münzstapeln und großer Waage (der Balken pendelt)
  b.mit(-0.95, BODEN, 1.05, 0.08, () => {
    b.teil(quader(0.95, 0.06, 0.46), F.marmorHell, 0, 0.45, 0);
    for (const q of [-1, 1]) b.teil(quader(0.1, 0.42, 0.4), F.marmorDunkel, q * 0.34, 0.21, 0);
    for (let i = 0; i < 5; i++) b.teil(zylinder(0.04, 0.04, 0.04 + ((i * 3) % 4) * 0.03, 8), F.gold, -0.36 + i * 0.085, 0.48 + (0.04 + ((i * 3) % 4) * 0.03) / 2, 0.12, M);
    b.teil(quader(0.24, 0.02, 0.16), F.holz, 0.3, 0.49, 0.1);
    b.teil(zylinder(0.07, 0.09, 0.04, 8), F.gold, 0.02, 0.5, -0.05, M);
    b.teil(zylinder(0.02, 0.025, 0.55, 6), F.gold, 0.02, 0.78, -0.05, M);
    pendelnd(b, 0.02, 1.05, -0.05, (u) => {
      u.teil(quader(0.66, 0.028, 0.028), F.gold, 0, 0, 0, M);
      u.teil(kugel(0.035, 6, 5), F.gold, 0, 0.02, 0, M);
      for (const q of [-1, 1]) {
        u.teil(zylinder(0.005, 0.005, 0.26, 4), F.gold, q * 0.31, -0.13, 0, M);
        u.teil(zylinder(0.1, 0.06, 0.035, 10), F.gold, q * 0.31, -0.27, 0, M);
      }
    }, { winkel: 0.16, tempo: 1.1 });
  });
  // Preistafel: goldene und rote Balken, der Zeiger wandert auf und ab
  b.mit(1.3, BODEN, 0.98, -0.22, () => {
    for (const q of [-1, 1]) b.teil(quader(0.07, 1.55, 0.07), F.holz, q * 0.5, 0.775, 0);
    b.teil(quader(1.0, 0.9, 0.05), F.dunkel, 0, 1.02, 0);
    b.teil(quader(1.1, 0.07, 0.1), F.marmorHell, 0, 1.52, 0);
    schild(b, 'PRETIA', 0, 1.36, 0.03, 0, 0.5, 0.1, { grund: F.dunkel, schrift: F.gold, rahmen: F.dunkel });
    const hoehen = [0.2, 0.32, 0.24, 0.42, 0.34, 0.56];
    hoehen.forEach((h, i) => b.teil(quader(0.09, h, 0.02), i === 2 || i === 4 ? F.rot : F.gold, -0.37 + i * 0.13, 0.62 + h / 2, 0.035, i === 2 || i === 4 ? {} : M));
    b.teil(quader(0.9, 0.015, 0.02), F.tuch, 0, 0.61, 0.035);
    wippend(b, 0.44, 1.1, 0.04, (u) => {
      u.teil(kegel(0.05, 0.1, 4), F.gold, 0, 0, 0, { rz: Math.PI / 2, metall: true });
    }, { hub: 0.1, tempo: 0.9 });
  });
  for (const [sx, sz, s] of [[-1.95, 0.85, 1], [-1.72, 1.15, 0.85], [-2.0, 1.35, 0.7]] as const) sack(b, sx, BODEN, sz, s);
  for (const [axx, azz, s] of [[2.1, 1.05, 1], [2.18, 1.32, 0.85], [1.95, 1.5, 0.9]] as const) amphore(b, axx, BODEN, azz, s);
  statue(b, 0.2, BODEN, 0.75, { s: 0.75, sockel: 0.3, farbe: F.gold, metall: true, pose: 'speer' });
  return { rauch: [V(mx - 0.9, yN + 0.85, nz - 0.2)], hoehe: 4.2 };
};

/** Einkaufsladen = Taberna-Zeile: drei offene Läden unter einem Dach, Sonnensegel, Tresen voller Ware, Backofen, Handkarren */
const einkaufsladen: Bauer = (b) => {
  platz(b, 'pflaster');
  const cz = -1.1;
  const W = 4.0;
  const vz = cz + 0.71;
  b.teil(quader(W, 1.25, 0.14), F.marmor, 0, BODEN + 0.625, cz - 0.64);
  b.teil(quader(W - 0.1, 1.2, 1.3), F.dunkel, 0, BODEN + 0.6, cz - 0.02);
  for (let i = 0; i < 4; i++) {
    const px = -W / 2 + 0.09 + (i * (W - 0.18)) / 3;
    b.teil(quader(0.18, 1.25, 1.42), F.marmor, px, BODEN + 0.625, cz);
    b.teil(quader(0.2, 0.5, 0.03), F.pompeji, px, BODEN + 0.25, vz + 0.005);
  }
  b.teil(quader(W + 0.06, 0.12, 1.5), F.marmorHell, 0, BODEN + 1.31, cz);
  // Obergeschoss mit Fensterläden, Balkon und Wäsche
  b.teil(quader(W, 0.85, 1.42), F.ocker, 0, BODEN + 1.795, cz);
  b.teil(quader(W + 0.06, 0.07, 1.48), F.marmorHell, 0, BODEN + 2.22, cz);
  ziegeldach(b, W, 1.42, 0.62, BODEN + 2.25, { z: cz, wand: F.ocker });
  for (const fx of [-1.55, -0.78, 0.78, 1.55]) {
    fensterR(b, fx, BODEN + 1.84, vz + 0.005, 0, { w: 0.26, h: 0.36, bogen: false, kreuz: true, rahmen: F.holz });
    for (const q of [-1, 1]) b.teil(quader(0.1, 0.42, 0.025), F.lorbeer, fx + q * 0.22, BODEN + 1.84, vz + 0.02);
  }
  inschrift(b, 'TABERNAE', 0, BODEN + 1.31, vz + 0.05, 0, 0.9, 0.1);
  b.teil(quader(0.9, 0.05, 0.3), F.holz, 0, BODEN + 1.45, vz + 0.15);
  for (const q of [-1, 1]) b.teil(quader(0.05, 0.14, 0.26), F.holzDunkel, q * 0.36, BODEN + 1.37, vz + 0.12, { rx: 0.5 });
  b.teil(quader(0.9, 0.03, 0.03), F.holzDunkel, 0, BODEN + 1.75, vz + 0.29);
  for (let i = 0; i < 5; i++) b.teil(quader(0.03, 0.28, 0.03), F.holzDunkel, -0.44 + i * 0.22, BODEN + 1.6, vz + 0.29);
  tor(b, 0, vz + 0.006, 0, { w: 0.3, h: 0.58, y0: BODEN + 1.47, farbe: F.holz });
  wehend(b, 0, BODEN + 1.74, vz + 0.31, (u) => {
    u.teil(quader(0.26, 0.3, 0.012), F.tuch, -0.2, -0.15, 0);
    u.teil(quader(0.22, 0.24, 0.012), F.blau, 0.16, -0.12, 0);
  }, { staerke: 0.12, tempo: 1.6 });
  // drei Läden: Tresen, Sonnensegel, Ware
  const laden = [-1.27, 0, 1.27];
  const segel = [F.rot, F.ocker, F.blau];
  laden.forEach((cx, k) => {
    b.teil(quader(0.74, 0.5, 0.26), F.marmor, cx - 0.14, BODEN + 0.25, vz + 0.2);
    b.teil(quader(0.78, 0.04, 0.3), F.marmorDunkel, cx - 0.14, BODEN + 0.52, vz + 0.2);
    b.teil(quader(0.66, 0.3, 0.012), segel[k]!, cx - 0.14, BODEN + 0.26, vz + 0.335);
    const tuchBau = (u: Bausatz) => {
      for (let i = 0; i < 4; i++) u.teil(quader(0.27, 0.03, 0.82), i % 2 ? F.tuch : segel[k]!, -0.405 + i * 0.27, -0.13, 0.38, { rx: 0.33 });
    };
    if (k === 1) b.mit(cx, BODEN + 1.25, vz + 0.02, 0, () => tuchBau(b));
    else wehend(b, cx, BODEN + 1.25, vz + 0.02, tuchBau, { staerke: 0.035, tempo: 1.4 });
    for (const q of [-1, 1]) b.teil(quader(0.04, 1.0, 0.04), F.holzDunkel, cx + q * 0.5, BODEN + 0.5, vz + 0.74);
  });
  // Bäcker: runde Brote, Korb
  for (let i = 0; i < 5; i++) b.teil(kugel(0.075, 6, 5), F.holzHell, laden[0]! - 0.42 + i * 0.14, BODEN + 0.58, vz + 0.2 + (i % 2) * 0.06 - 0.03, { sy: 0.5 });
  korb(b, laden[0]! + 0.38, BODEN, vz + 0.35, [F.holzHell, F.holzHell, F.ocker, F.holzHell], 1.1);
  // Obst und Wein: Körbe, Amphoren, Würste und Knoblauch an der Schnur
  korb(b, laden[1]! - 0.38, BODEN + 0.54, vz + 0.2, [F.rot, F.gold, F.rot, F.lorbeer, F.rot], 0.9);
  korb(b, laden[1]! - 0.1, BODEN + 0.54, vz + 0.2, [F.purpur, F.purpur, F.lorbeer, F.purpur], 0.9);
  korb(b, laden[1]! + 0.15, BODEN + 0.54, vz + 0.2, [F.gold, F.gold, F.rot, F.gold], 0.9);
  amphore(b, laden[1]! + 0.4, BODEN, vz + 0.22, 0.95);
  amphore(b, laden[1]! + 0.42, BODEN, vz + 0.46, 0.8, F.ziegelDunkel);
  pendelnd(b, laden[1]! - 0.14, BODEN + 1.2, vz + 0.1, (u) => {
    u.teil(quader(0.7, 0.02, 0.02), F.holz, 0, 0, 0);
    for (let i = 0; i < 5; i++) {
      u.teil(zylinder(0.035, 0.035, 0.2, 6), i % 2 ? F.pompeji : F.holz, -0.28 + i * 0.14, -0.13, 0);
    }
  }, { winkel: 0.06, tempo: 1.5, achse: 'x' });
  // Töpfer und Tuchhändler: Schalen, Krüge, Stoffballen
  for (let i = 0; i < 3; i++) b.teil(zylinder(0.09 - i * 0.015, 0.06, 0.09, 8), i % 2 ? F.ziegelDunkel : F.ziegel, laden[2]! - 0.4 + i * 0.17, BODEN + 0.585, vz + 0.2);
  for (const [i, f] of [F.rot, F.blau, F.purpur].entries()) b.teil(zylinder(0.055, 0.055, 0.26, 8), f, laden[2]! + 0.1, BODEN + 0.59 + i * 0.0, vz + 0.1 + i * 0.1, { rz: Math.PI / 2 });
  for (let i = 0; i < 3; i++) b.teil(zylinder(0.12 - i * 0.02, 0.09, 0.14, 8), F.ziegel, laden[2]! + 0.42, BODEN + 0.07 + i * 0.14, vz + 0.4);
  // Backofen links vorn (Feuer im Schlund), Brotschieber
  b.mit(-1.85, BODEN, 0.82, 0.25, () => {
    b.teil(quader(0.66, 0.34, 0.62), F.travertin, 0, 0.17, 0);
    b.teil(halbkugel(0.3, 12), F.ziegelDunkel, 0, 0.34, 0, { sy: 0.95 });
    b.teil(zylinder(0.14, 0.14, 0.04, 12), F.dunkel, 0, 0.42, 0.29, { rx: Math.PI / 2 });
    b.teil(quader(0.2, 0.08, 0.02), '#ff9a3a', 0, 0.39, 0.312, { leuchten: '#ff7a1a' });
    flamme(b, 0, 0.36, 0.3, { s: 0.55, licht: 1.3 });
    b.teil(zylinder(0.07, 0.09, 0.42, 6), F.ziegelDunkel, 0, 0.8, -0.14);
    b.teil(quader(0.03, 0.03, 0.9), F.holzHell, 0.42, 0.3, 0.2, { rx: 0.5 });
    b.teil(quader(0.16, 0.02, 0.2), F.holzHell, 0.42, 0.09, 0.6, { rx: 0.5 });
  });
  // Handkarren mit Amphoren, Kisten, ein Huhn
  b.mit(1.3, BODEN, 1.08, 0.3, () => {
    b.teil(quader(0.7, 0.05, 0.44), F.holz, 0, 0.3, 0);
    for (const q of [-1, 1]) {
      b.teil(quader(0.7, 0.14, 0.03), F.holzHell, 0, 0.39, q * 0.21);
      b.teil(quader(0.5, 0.03, 0.03), F.holzDunkel, 0.58, 0.34, q * 0.18, { rz: -0.15 });
    }
    b.mit(-0.05, 0.19, 0, 0, () => speichenrad(b, 0.19, F.holzDunkel, [-0.26, 0.26], 3));
    b.teil(quader(0.04, 0.3, 0.04), F.holzDunkel, 0.32, 0.15, 0);
    amphore(b, -0.2, 0.33, 0.05, 0.7);
    amphore(b, 0.02, 0.33, -0.06, 0.7, F.ziegelDunkel);
    sack(b, 0.22, 0.33, 0.06, 0.6);
  });
  b.teil(kasten(0.34, 0.26, 0.3, 0.02), F.holzHell, 0.25, BODEN + 0.13, 0.75, { ry: 0.3 });
  for (let i = 0; i < 4; i++) b.teil(kugel(0.05, 6, 5), i % 2 ? F.rot : F.gold, 0.19 + (i % 2) * 0.12, BODEN + 0.29, 0.7 + Math.floor(i / 2) * 0.1);
  kleintier(b, -0.7, 1.3, 'huhn', '#e8dcc0', { y0: BODEN, ry: 0.8 });
  return { rauch: [V(-1.88, BODEN + 1.1, 0.68)], hoehe: 3.3 };
};

/** Kirchturm = Turm der Zeit: Sonnenuhr über dem Tor, Zifferblätter, achteckiger Windturm mit Wetterfahne, daneben die Wasseruhr */
const TURM = { tz: -0.45, uhrY: BODEN + 4.2, uhrHalb: 0.78, tuerZ: 0.86, lampeY: BODEN + 1.74 };
const kirchturm: Bauer = (b) => {
  platz(b, 'gras');
  weg(b, 0.75, 0, 0.8);
  const tz = TURM.tz;
  b.teil(quader(2.3, 0.12, 2.3), F.travertin, 0, BODEN + 0.06, tz);
  b.teil(quader(2.04, 0.12, 2.04), F.marmor, 0, BODEN + 0.18, tz);
  const y0 = BODEN + 0.24;
  // Unterbau
  b.teil(quader(1.72, 2.4, 1.72), F.travertin, 0, y0 + 1.2, tz);
  b.teil(quader(1.74, 0.6, 1.74), F.pompeji, 0, y0 + 0.3, tz);
  b.teil(quader(1.78, 0.06, 1.78), F.marmorHell, 0, y0 + 0.63, tz);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(quader(0.22, 2.4, 0.22), F.marmorHell, sx * 0.78, y0 + 1.2, tz + sz * 0.78);
  for (let i = 0; i < 3; i++) b.teil(quader(1.735, 0.016, 1.735), F.marmorDunkel, 0, y0 + 1.05 + i * 0.42, tz, K);
  const y1 = gebaelk(b, 1.8, 1.8, y0 + 2.4, { z: tz, fries: F.blau, scheiben: true });
  // Uhrengeschoss
  b.teil(quader(1.48, 2.3, 1.48), F.marmor, 0, y1 + 1.15, tz);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.teil(quader(0.16, 2.3, 0.16), F.marmorHell, sx * 0.68, y1 + 1.15, tz + sz * 0.68);
  const y2 = gebaelk(b, 1.6, 1.6, y1 + 2.3, { z: tz });
  for (let k = 0; k < 4; k++)
    b.mit(0, 0, tz, (k * Math.PI) / 2, () => {
      fensterR(b, 0, y1 + 0.42, 0.745, 0, { w: 0.24, h: 0.32 });
      b.teil(quader(0.5, 0.05, 0.03), F.gold, 0, y1 + 1.86, 0.75, M);
      // Windturm: Bogenöffnung und fliegende Windgötter im Fries
      b.teil(quader(0.26, 0.5, 0.03), F.dunkel, 0, y2 + 0.5, 0.572);
      b.teil(zylinder(0.13, 0.13, 0.03, 10), F.dunkel, 0, y2 + 0.75, 0.572, { rx: Math.PI / 2 });
    });
  b.teil(zylinder(0.6, 0.64, 1.25, 8), F.marmorHell, 0, y2 + 0.625, tz, { ry: Math.PI / 8, flach: true });
  b.teil(zylinder(0.615, 0.615, 0.2, 8), F.blau, 0, y2 + 1.08, tz, { ry: Math.PI / 8, flach: true });
  for (let k = 0; k < 8; k++)
    b.mit(0, 0, tz, (k * Math.PI) / 4, () => {
      b.teil(quader(0.22, 0.05, 0.02), F.gold, 0, y2 + 1.08, 0.575, { rz: 0.25, metall: true });
      b.teil(kugel(0.03, 5, 4), F.gold, 0.11, y2 + 1.12, 0.575, M);
    });
  b.teil(zylinder(0.74, 0.66, 0.08, 8), F.marmorHell, 0, y2 + 1.29, tz, { ry: Math.PI / 8, flach: true });
  b.teil(kegel(0.84, 1.05, 8), F.ziegel, 0, y2 + 1.33 + 0.525, tz, { ry: Math.PI / 8, flach: true, name: 'dach' });
  const top = y2 + 2.38;
  b.teil(kugel(0.07, 6, 5), F.gold, 0, top, tz, M);
  // Wetterfahne: ein bronzener Triton dreht sich im Wind
  b.lebendig(0, top, tz, (u) => {
    u.teil(zylinder(0.012, 0.012, 0.5, 5), F.gold, 0, 0.25, 0, M);
    u.teil(quader(0.56, 0.03, 0.02), F.gold, 0, 0.36, 0, M);
    u.teil(kegel(0.05, 0.12, 4), F.gold, 0.32, 0.36, 0, { rz: -Math.PI / 2, metall: true });
    u.teil(quader(0.14, 0.14, 0.012), F.gold, -0.26, 0.36, 0, M);
    u.teil(kugel(0.045, 6, 5), F.gold, 0, 0.56, 0, M);
    u.teil(quader(0.05, 0.14, 0.03), F.gold, 0, 0.46, 0, M);
  }, (obj, t) => void (obj.rotation.y = Math.sin(t * 0.3) * 1.3 + Math.sin(t * 1.3) * 0.18));
  const zeiger = turmUhr(b, { tz, y: TURM.uhrY, halb: 0.74, radius: 0.5, grund: F.marmorHell, schrift: '#7a2a20', rahmen: F.gold, zeiger: F.dunkel });
  for (const s of [-1, 1]) fensterR(b, s * 0.865, y0 + 1.5, tz, (s * Math.PI) / 2, { w: 0.24, h: 0.44 });
  tor(b, 0, tz + 0.86, 0, { w: 0.56, h: 0.95, y0, bogen: true });
  for (const s of [-1, 1]) wandfackel(b, s * 0.52, y0 + 1.0, tz + 0.87);
  // Sonnenuhr über dem Tor
  b.mit(0, y0 + 2.02, tz + 0.875, 0, () => {
    b.teil(zylinder(0.34, 0.34, 0.04, 16), F.marmorHell, 0, 0, 0, { rx: Math.PI / 2 });
    b.teil(torus(0.34, 0.022), F.gold, 0, 0, 0.02, M);
    for (let i = -3; i <= 3; i++) b.teil(quader(0.014, 0.24, 0.012), F.dunkel, Math.sin(i * 0.42) * 0.16, -Math.cos(i * 0.42) * 0.16 + 0.1, 0.026, { rz: i * 0.42 });
    b.teil(zylinder(0.012, 0.012, 0.3, 5), F.gold, 0, 0.04, 0.13, { rx: 1.0, metall: true });
    b.teil(kugel(0.03, 6, 5), F.gold, 0, 0.12, 0.03, M);
  });
  // Wasseruhr rechts, Obelisk mit Bodensonnenuhr links, Zypressen
  wasseruhr(b, 1.5, BODEN, 0.78, 1, -0.2);
  b.teil(zylinder(0.55, 0.55, 0.03, 16), F.marmor, -1.5, BODEN + 0.015, 0.85);
  for (let i = 0; i < 7; i++) {
    const a = 0.3 + i * 0.42;
    b.teil(quader(0.4, 0.008, 0.02), F.bronze, -1.5 + Math.cos(a) * 0.27, BODEN + 0.035, 0.85 + Math.sin(a) * 0.27, { ry: -a, ...K });
  }
  b.teil(quader(0.22, 0.12, 0.22), F.marmorDunkel, -1.5, BODEN + 0.09, 0.85);
  b.teil(zylinder(0.055, 0.1, 0.95, 4), F.pompeji, -1.5, BODEN + 0.62, 0.85, { ry: Math.PI / 4, flach: true });
  b.teil(kegel(0.078, 0.14, 4), F.gold, -1.5, BODEN + 1.16, 0.85, { ry: Math.PI / 4, metall: true });
  for (const s of [-1, 1]) zypresse(b, s * 1.9, BODEN, -1.85, 1.5);
  vogel(b, 0, y2 + 0.7, tz, 1.5, '#e8e4dc', { tempo: 0.5 });
  vogel(b, 0, y1 + 1.6, tz, 1.9, '#cfd3d8', { tempo: -0.4 });
  return { rauch: [V(0, y2 + 0.9, tz + 0.62)], hoehe: 9.0, zeiger, anker: { turm: TURM } };
};

/** Codehaus = Werkstatt der Ingenieure: Zahnräder, Wasserrad am kleinen Aquädukt, Katapult-Modell, Abakus, Wasseruhr */
const codehaus: Bauer = (b) => {
  platz(b, 'erde');
  const hx = -0.55;
  const hz = -1.0;
  const H = 1.9;
  b.teil(quader(2.6, H, 0.14), F.ocker, hx, BODEN + H / 2, hz - 0.78);
  for (const q of [-1, 1]) b.teil(quader(0.14, H, 1.7), F.ocker, hx + q * 1.23, BODEN + H / 2, hz);
  b.teil(bogenwand(2.6, H, 1.5, 0.7, 0.14), F.ocker, hx, BODEN, hz + 0.78);
  b.teil(quader(2.4, H - 0.1, 1.5), F.dunkel, hx, BODEN + (H - 0.1) / 2, hz - 0.03);
  for (const q of [-1, 1]) b.teil(quader(0.5, 0.45, 0.02), F.pompeji, hx + q * 1.04, BODEN + 0.225, hz + 0.855);
  b.teil(quader(0.2, 0.22, 0.03), F.marmorHell, hx, BODEN + 1.5, hz + 0.86);
  b.teil(quader(2.66, 0.08, 1.76), F.marmorHell, hx, BODEN + H, hz);
  ziegeldach(b, 2.6, 1.7, 0.6, BODEN + H + 0.03, { x: hx, z: hz, wand: F.ocker });
  inschrift(b, 'FABRICA', hx, BODEN + 1.72, hz + 0.86, 0, 0.9, 0.14);
  // Esse und Amboss im Bogen
  b.teil(quader(0.5, 0.36, 0.3), F.pflasterDunkel, hx - 0.38, BODEN + 0.18, hz + 0.6);
  b.teil(quader(0.4, 0.05, 0.22), '#ff9a3a', hx - 0.38, BODEN + 0.37, hz + 0.6, { leuchten: '#ff7a1a' });
  flamme(b, hx - 0.38, BODEN + 0.38, hz + 0.6, { s: 0.9, licht: 1.8 });
  b.teil(quader(0.14, 0.26, 0.14), F.holzDunkel, hx + 0.3, BODEN + 0.13, hz + 0.72);
  b.teil(kasten(0.32, 0.1, 0.14, 0.02), F.pflasterDunkel, hx + 0.32, BODEN + 0.31, hz + 0.72);
  b.teil(quader(0.03, 0.03, 0.24), F.holzHell, hx + 0.34, BODEN + 0.38, hz + 0.74, { ry: 0.6 });
  b.teil(quader(0.08, 0.06, 0.06), F.pflasterDunkel, hx + 0.4, BODEN + 0.38, hz + 0.83, { ry: 0.6 });
  // Zeichenstube als Turm, an der Front greifen zwei Bronzezahnräder ineinander
  const tx = -1.3;
  const tzz = hz - 0.2;
  b.teil(quader(1.3, 1.25, 1.2), F.marmor, tx, BODEN + H + 0.55, tzz);
  b.teil(quader(1.36, 0.07, 1.26), F.marmorHell, tx, BODEN + H + 1.17, tzz);
  b.teil(pyramide(1.55, 0.55), F.ziegel, tx, BODEN + H + 1.2 + 0.275, tzz, { name: 'dach2', flach: true });
  fensterR(b, tx + 0.42, BODEN + H + 0.75, tzz + 0.61, 0, { w: 0.22, h: 0.34 });
  fensterR(b, tx + 0.655, BODEN + H + 0.75, tzz, Math.PI / 2, { w: 0.22, h: 0.34 });
  fensterR(b, tx - 0.655, BODEN + H + 0.75, tzz, -Math.PI / 2, { w: 0.22, h: 0.34 });
  drehend(b, tx - 0.3, BODEN + H + 0.78, tzz + 0.64, (u) => zahnrad(u, 0.2, F.bronze, 10), { tempo: 0.7 });
  drehend(b, tx + 0.045, BODEN + H + 0.6, tzz + 0.64, (u) => zahnrad(u, 0.13, F.bronze, 7), { tempo: -1.0 });
  b.mit(hx + 1.05, BODEN + 0.27, hz + 0.9, 0, () => zahnrad(b, 0.22, F.bronze, 9));
  // Schlot
  b.teil(quader(0.3, 0.95, 0.3), F.ocker, hx + 0.75, BODEN + H + 0.5, hz - 0.5);
  b.teil(quader(0.38, 0.07, 0.38), F.marmorDunkel, hx + 0.75, BODEN + H + 0.98, hz - 0.5);
  // kleiner Aquädukt speist das Wasserrad
  const wx = 1.5;
  for (const az of [-1.25, -1.9]) b.teil(bogenwand(0.66, 1.75, 0.38, 1.25, 0.3), F.travertin, wx, BODEN, az, { ry: Math.PI / 2 });
  b.teil(quader(0.3, 0.14, 1.6), F.travertin, wx, BODEN + 1.82, -1.42);
  b.teil(quader(0.15, 0.02, 1.6), F.wasser, wx, BODEN + 1.9, -1.42, { glanz: true });
  b.teil(quader(0.13, 0.3, 0.04), '#bfe6f5', wx, BODEN + 1.72, -0.6, { transparent: 0.75, keinSchatten: true });
  drehend(b, wx, BODEN + 0.98, -0.42, (u) => {
    speichenrad(u, 0.72, F.holz, [-0.13, 0.13], 4);
    for (let i = 0; i < 8; i++) {
      const a = (i * TAU) / 8;
      u.teil(quader(0.2, 0.03, 0.3), F.holzDunkel, Math.sin(a) * 0.74, Math.cos(a) * 0.74, 0, { rz: -a });
    }
    u.teil(zylinder(0.05, 0.05, 0.56, 6), F.holzDunkel, 0, 0, 0, { rx: Math.PI / 2 });
  }, { tempo: -0.7 });
  for (const q of [-1, 1]) for (const p of [-1, 1]) b.teil(quader(0.07, 1.05, 0.07), F.holzDunkel, wx + p * 0.22, BODEN + 0.5, -0.42 + q * 0.26, { rz: p * 0.2 });
  b.teil(quader(1.75, 0.12, 0.5), F.travertin, wx - 0.05, BODEN + 0.06, -0.42);
  b.teil(quader(1.65, 0.02, 0.38), F.wasser, wx - 0.05, BODEN + 0.125, -0.42, { glanz: true });
  // Katapult-Modell (Onager): der Wurfarm wird gespannt und schnellt vor
  b.mit(0.95, BODEN, 1.02, 0.25, () => {
    for (const q of [-1, 1]) b.teil(quader(0.85, 0.08, 0.07), F.holz, 0, 0.16, q * 0.2);
    for (const bx of [-0.36, 0.36]) b.teil(quader(0.07, 0.07, 0.47), F.holz, bx, 0.16, 0);
    for (const bx of [-0.3, 0.3]) for (const q of [-1, 1]) b.teil(zylinder(0.09, 0.09, 0.04, 10), F.holzDunkel, bx, 0.09, q * 0.26, { rx: Math.PI / 2 });
    for (const q of [-1, 1]) b.teil(quader(0.07, 0.55, 0.07), F.holz, 0.15, 0.44, q * 0.2);
    b.teil(quader(0.09, 0.09, 0.5), F.holzDunkel, 0.15, 0.7, 0);
    b.teil(zylinder(0.06, 0.06, 0.44, 8), F.tuch, -0.05, 0.2, 0, { rx: Math.PI / 2 });
    b.lebendig(-0.05, 0.2, 0, (u) => {
      u.teil(quader(0.05, 0.75, 0.05), F.holzHell, 0, 0.36, 0);
      u.teil(zylinder(0.08, 0.05, 0.05, 8), F.holzHell, 0, 0.74, 0);
      u.teil(kugel(0.06, 6, 5), F.pflasterDunkel, 0, 0.8, 0);
    }, (obj, t) => {
      const takt = t % 6;
      if (takt < 3.6) {
        const k = takt / 3.6;
        obj.rotation.z = 1.15 * k * k * (3 - 2 * k);
      } else if (takt < 3.78) obj.rotation.z = 1.15 * (1 - (takt - 3.6) / 0.18);
      else obj.rotation.z = Math.sin((takt - 3.78) * 20) * 0.07 * Math.exp(-(takt - 3.78) * 3);
    });
  });
  for (const [kx, kz, ky] of [[1.62, 1.42, 0], [1.76, 1.3, 0], [1.68, 1.36, 0.1], [1.84, 1.46, 0]] as const) b.teil(kugel(0.07, 6, 5), F.pflasterDunkel, kx, BODEN + 0.06 + ky, kz);
  // Abakus: Rechenrahmen mit Kugeln
  b.mit(-1.15, BODEN, 0.92, 0.2, () => {
    for (const q of [-1, 1]) {
      b.teil(quader(0.06, 1.0, 0.06), F.holzDunkel, q * 0.42, 0.5, 0);
      b.teil(quader(0.06, 0.06, 0.4), F.holzDunkel, q * 0.42, 0.03, 0);
    }
    b.teil(quader(0.9, 0.06, 0.06), F.holzDunkel, 0, 0.98, 0);
    b.teil(quader(0.9, 0.06, 0.06), F.holzDunkel, 0, 0.36, 0);
    b.teil(quader(0.84, 0.03, 0.04), F.holz, 0, 0.8, 0);
    for (let i = 0; i < 6; i++) {
      const x = -0.3 + i * 0.12;
      b.teil(zylinder(0.008, 0.008, 0.6, 4), F.bronze, x, 0.67, 0, M);
      const n = (i * 3 + 1) % 5;
      for (let k = 0; k < 4; k++) b.teil(kugel(0.04, 6, 5), F.pompeji, x, k < n ? 0.75 - k * 0.07 : 0.42 + (3 - k) * 0.07, 0, { sy: 0.8 });
      b.teil(kugel(0.04, 6, 5), F.gold, x, i % 2 ? 0.84 : 0.92, 0, { sy: 0.8, metall: true });
    }
  });
  // Wachstafel mit „Programm“, Wasseruhr, Groma (Vermessungskreuz)
  b.mit(0.0, BODEN, 1.5, -0.1, () => {
    for (const q of [-1, 1]) b.teil(quader(0.04, 0.62, 0.04), F.holz, q * 0.3, 0.3, -0.06, { rx: -0.2 });
    schild(b, 'SI · TVNC · ALITER', 0, 0.45, 0, 0, 0.72, 0.22, { grund: F.dunkel, schrift: F.tuch, rahmen: F.holz });
  });
  wasseruhr(b, -2.0, BODEN, 0.3, 0.7, 0.5);
  b.mit(2.08, BODEN, 1.55, 0.4, () => {
    b.teil(zylinder(0.02, 0.03, 1.05, 5), F.holzDunkel, 0, 0.52, 0);
    for (const r of [0, Math.PI / 2]) b.teil(quader(0.5, 0.03, 0.03), F.bronze, 0, 1.06, 0, { ry: r, metall: true });
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      b.teil(zylinder(0.004, 0.004, 0.4, 4), F.tuch, Math.cos(a) * 0.24, 0.86, Math.sin(a) * 0.24);
      b.teil(kegel(0.025, 0.07, 5), F.bronze, Math.cos(a) * 0.24, 0.64, Math.sin(a) * 0.24, { rx: Math.PI, metall: true });
    }
  });
  return { rauch: [V(hx + 0.75, BODEN + H + 1.1, hz - 0.5)], hoehe: 4.1 };
};

/** Atelier = Officina: Bildhauerhof mit halbfertigem Koloss und Gerüst, vorn wird ein Mosaik gelegt, bemalte Hauswand */
const atelier: Bauer = (b) => {
  platz(b, 'erde');
  const hx = -0.95;
  const hz = -1.2;
  const W = 2.5;
  const D = 1.5;
  const H = 1.55;
  const vz = hz + D / 2;
  b.teil(quader(W, H, D), F.tuch, hx, BODEN + H / 2, hz);
  b.teil(quader(W + 0.02, 0.42, D + 0.02), F.pompeji, hx, BODEN + 0.21, hz);
  b.teil(quader(W + 0.06, 0.07, D + 0.06), F.marmorHell, hx, BODEN + H, hz);
  ziegeldach(b, W, D, 0.6, BODEN + H + 0.03, { x: hx, z: hz, wand: F.tuch });
  // Fresken an der Front: farbige Felder mit goldenen Figuren
  const felder = [F.pompeji, F.ocker, F.blau];
  felder.forEach((f, i) => {
    const fx = hx - 0.82 + i * 0.58;
    if (i === 1) return;
    b.teil(quader(0.46, 0.66, 0.02), f, fx, BODEN + 0.9, vz + 0.008);
    b.teil(quader(0.5, 0.03, 0.025), F.gold, fx, BODEN + 1.25, vz + 0.01, M);
    b.teil(kugel(0.045, 6, 5), F.gold, fx, BODEN + 1.06, vz + 0.02, { sz: 0.3, metall: true });
    b.teil(kegel(0.08, 0.26, 6), F.gold, fx, BODEN + 0.88, vz + 0.02, { sz: 0.3, metall: true });
  });
  tor(b, hx - 0.24, vz + 0.006, 0, { w: 0.44, h: 0.95, y0: BODEN, farbe: F.holz });
  fensterR(b, hx + 0.92, BODEN + 0.98, vz, 0, { w: 0.3, h: 0.42, bank: true });
  inschrift(b, 'OFFICINA', hx - 0.1, BODEN + 1.4, vz + 0.02, 0, 0.9, 0.13);
  fensterR(b, hx - W / 2 - 0.005, BODEN + 0.98, hz, -Math.PI / 2, { w: 0.28, h: 0.4 });
  haengelampe(b, hx - 0.24, BODEN + 1.3, vz + 0.22, 0.14);
  // Brennofen-Schlot
  b.teil(quader(0.28, 0.8, 0.28), F.ziegelDunkel, hx - 0.8, BODEN + H + 0.5, hz - 0.3);
  b.teil(quader(0.36, 0.06, 0.36), F.marmorDunkel, hx - 0.8, BODEN + H + 0.92, hz - 0.3);
  // Bildhauerhof rechts: Koloss auf rohem Block, Gerüst, roter Vorhang als Hintergrund
  const sx = 1.35;
  const sz = -1.0;
  for (const q of [-1, 1]) b.teil(zylinder(0.04, 0.05, 2.15, 6), F.holzDunkel, sx + q * 0.95, BODEN + 1.07, sz - 0.95);
  b.teil(zylinder(0.03, 0.03, 2.0, 6), F.holzDunkel, sx, BODEN + 2.1, sz - 0.95, { rz: Math.PI / 2 });
  wehend(b, sx, BODEN + 2.1, sz - 0.93, (u) => {
    for (let i = 0; i < 5; i++) u.teil(quader(0.37, 1.5, 0.02), i % 2 ? F.rot : F.pompeji, -0.74 + i * 0.37, -0.75, (i % 2) * 0.03);
  }, { staerke: 0.03, tempo: 1.0 });
  b.teil(quader(0.95, 0.5, 0.85), F.marmorDunkel, sx, BODEN + 0.25, sz, { ry: 0.12 });
  b.teil(quader(0.5, 0.2, 0.4), F.marmor, sx - 0.2, BODEN + 0.6, sz - 0.1, { ry: 0.3 });
  statue(b, sx + 0.08, BODEN + 0.5, sz, { s: 1.5, pose: 'kranz', sockel: 0, farbe: F.marmorHell, ry: 0.1 });
  // Gerüst mit Leiter, oben arbeitet der Bildhauer (sein Hammerarm schlägt)
  for (const [gx, gz] of [[-0.62, 0.55], [0.72, 0.55], [-0.62, -0.5], [0.72, -0.5]] as const) b.teil(quader(0.05, 1.5, 0.05), F.holz, sx + gx, BODEN + 0.75, sz + gz);
  b.teil(quader(0.42, 0.04, 1.15), F.holzHell, sx + 0.66, BODEN + 1.02, sz + 0.02);
  b.teil(quader(1.4, 0.04, 0.04), F.holz, sx + 0.05, BODEN + 1.46, sz + 0.55);
  b.teil(quader(1.5, 0.035, 0.035), F.holz, sx + 0.05, BODEN + 0.8, sz + 0.56, { rz: 0.45 });
  b.mit(sx + 0.98, BODEN, sz + 0.5, 0, () => {
    for (const q of [-1, 1]) b.teil(quader(0.03, 1.15, 0.03), F.holzHell, 0, 0.55, q * 0.12, { rz: 0.28 });
    for (let i = 0; i < 5; i++) b.teil(quader(0.03, 0.03, 0.26), F.holzHell, 0.13 - i * 0.065, 0.15 + i * 0.21, 0);
  });
  figuerchen(b, sx + 0.64, BODEN + 1.04, sz + 0.05, { hemd: F.ocker, s: 0.95, ry: -Math.PI / 2, kopf: 'haar', arm: 'hoch' });
  b.lebendig(sx + 0.64, BODEN + 1.04 + 0.42, sz + 0.05 - 0.12, (u) => {
    u.teil(quader(0.05, 0.2, 0.05), F.ocker, 0, 0.08, 0);
    u.teil(quader(0.025, 0.18, 0.025), F.holzDunkel, -0.04, 0.24, 0, { rz: 1.2 });
    u.teil(quader(0.09, 0.07, 0.07), F.pflasterDunkel, -0.13, 0.27, 0);
  }, (obj, t) => {
    const p = (t * 1.6) % 1;
    obj.rotation.z = p < 0.7 ? -0.2 - 0.9 * (p / 0.7) : -1.1 + 0.9 * ((p - 0.7) / 0.3);
  });
  for (const [cx, cz, cs] of [[0.6, 0.62, 0.08], [0.85, 0.75, 0.06], [0.4, 0.7, 0.05], [1.15, 0.6, 0.07], [0.7, 0.9, 0.045], [1.4, 0.72, 0.05]] as const) b.teil(ikosaeder(cs, 0), F.marmorHell, sx - 0.9 + cx, BODEN + cs * 0.6, sz + cz, { flach: true });
  block(b, 2.05, BODEN, 0.35, 0.4, 0.32, 0.5, 0.2);
  block(b, 2.0, BODEN + 0.32, 0.32, 0.3, 0.22, 0.36, -0.3, F.marmor);
  // vorn: Mosaik in Arbeit, Steinchen-Schalen, kniender Mosaikleger
  mosaik(b, -0.2, 1.1, 1.5, 0.95, [F.blau, F.tuch, F.pompeji, F.gold], { n: 9, muster: 'raute', rand: F.marmorHell, luecke: 0.24 });
  figuerchen(b, 0.72, BODEN - 0.04, 0.95, { hemd: F.blau, ry: -1.9, beine: false, kopf: 'hut', arm: 'vor' });
  for (const [i, f] of [F.blau, F.pompeji, F.gold, F.tuch].entries()) {
    b.teil(zylinder(0.09, 0.06, 0.06, 8), F.ziegel, 0.85 + (i % 2) * 0.22, BODEN + 0.03, 1.25 + Math.floor(i / 2) * 0.2);
    b.teil(zylinder(0.075, 0.075, 0.02, 8), f, 0.85 + (i % 2) * 0.22, BODEN + 0.06, 1.25 + Math.floor(i / 2) * 0.2, f === F.gold ? M : {});
  }
  // Büsten auf der Bank, Staffelei mit Porträt, Farbtöpfe, Katze
  b.teil(quader(1.0, 0.06, 0.3), F.holzHell, -1.5, BODEN + 0.42, 0.1);
  for (const q of [-1, 1]) b.teil(quader(0.06, 0.4, 0.26), F.holz, -1.5 + q * 0.42, BODEN + 0.2, 0.1);
  for (let i = 0; i < 3; i++) {
    const bx = -1.82 + i * 0.32;
    b.teil(quader(0.12, 0.1, 0.1), F.marmorDunkel, bx, BODEN + 0.5, 0.1);
    b.teil(kasten(0.16, 0.12, 0.1, 0.03), i === 1 ? F.bronze : F.marmorHell, bx, BODEN + 0.6, 0.1, i === 1 ? M : {});
    b.teil(kugel(0.07, 8, 6), i === 1 ? F.bronze : F.marmorHell, bx, BODEN + 0.73, 0.1, i === 1 ? M : {});
  }
  b.mit(-1.75, BODEN, 1.05, 0.5, () => {
    for (const q of [-1, 1]) b.teil(quader(0.04, 1.0, 0.04), F.holz, q * 0.2, 0.5, 0, { rx: -0.14 });
    b.teil(quader(0.04, 0.95, 0.04), F.holz, 0, 0.47, -0.22, { rx: 0.3 });
    b.teil(quader(0.5, 0.6, 0.03), F.tuch, 0, 0.72, 0.05, { rx: -0.14 });
    b.teil(zylinder(0.13, 0.13, 0.02, 12), F.haut, 0, 0.76, 0.075, { rx: Math.PI / 2 - 0.14 });
    b.teil(quader(0.26, 0.1, 0.02), F.holzDunkel, 0, 0.87, 0.07, { rx: -0.14 });
    b.teil(quader(0.3, 0.16, 0.02), F.purpur, 0, 0.56, 0.1, { rx: -0.14 });
  });
  for (const [i, f] of [F.rot, F.blau, F.ocker].entries()) b.teil(zylinder(0.05, 0.045, 0.09, 8), f, -1.35 + i * 0.13, BODEN + 0.045, 1.25 + (i % 2) * 0.08);
  kleintier(b, -0.95, 0.35, 'katze', '#c98a4a', { y0: BODEN, ry: 0.6 });
  amphore(b, 0.15, BODEN, 0.05, 0.9);
  return { rauch: [V(hx - 0.8, BODEN + H + 1.05, hz - 0.3)], hoehe: 3.3 };
};

/** Hafen: Kai mit Galeere (Ruder schlagen, Segel mit Streifen), Leuchtturm auf der Mole, Speicher, Tretrad-Kran, Amphoren */
const hafen: Bauer = (b) => {
  platz(b, 'pflaster');
  const wy = BODEN + 0.03;
  b.teil(quader(4.84, 0.03, 2.75), F.wasser, 0, BODEN + 0.015, -1.03, { glanz: true });
  for (let i = 0; i < 7; i++) b.teil(quader(0.5 + (i % 3) * 0.2, 0.006, 0.03), '#c9ecf7', -2.0 + ((i * 1.37) % 4.0), wy + 0.004, -2.1 + ((i * 0.83) % 2.0), K);
  // Kaikante mit Marmorabschluss und Bronzeringen, Poller
  b.teil(quader(4.9, 0.1, 0.22), F.marmorHell, 0, BODEN + 0.05, 0.42);
  for (let i = 0; i < 4; i++) b.teil(torus(0.06, 0.016), F.bronze, -1.8 + i * 1.2, BODEN + 0.06, 0.3, M);
  for (const px of [-0.6, 0.75]) {
    b.teil(zylinder(0.07, 0.09, 0.26, 8), F.pflasterDunkel, px, BODEN + 0.13, 0.62);
    b.teil(zylinder(0.1, 0.1, 0.05, 8), F.pflasterDunkel, px, BODEN + 0.27, 0.62);
  }
  // Galeere: schaukelt am Kai
  wippend(b, -0.4, BODEN - 0.01, -1.05, (u) => {
    u.teil(halbkugel(1, 14), F.holz, 0, 0.42, 0, { rx: Math.PI, sx: 1.72, sy: 0.42, sz: 0.38 });
    u.teil(zylinder(1, 1, 0.08, 14), F.pompeji, 0, 0.42, 0, { sx: 1.74, sz: 0.39 });
    u.teil(zylinder(1, 1, 0.03, 14), F.holzHell, 0, 0.475, 0, { sx: 1.66, sz: 0.34 });
    // Rammsporn, Bugauge, hochgezogenes Heck (Aplustre)
    u.teil(kegel(0.08, 0.55, 6), F.bronze, 1.82, 0.24, 0, { rz: -Math.PI / 2, metall: true });
    u.teil(quader(0.07, 0.5, 0.07), F.holzDunkel, 1.6, 0.66, 0, { rz: -0.35 });
    for (const q of [-1, 1]) {
      u.teil(zylinder(0.06, 0.06, 0.01, 10), F.tuch, 1.22, 0.36, q * 0.275, { rx: Math.PI / 2 });
      u.teil(zylinder(0.028, 0.028, 0.014, 8), F.dunkel, 1.23, 0.36, q * 0.278, { rx: Math.PI / 2 });
    }
    for (let i = 0; i < 4; i++) u.teil(quader(0.05, 0.55 - i * 0.05, 0.05), F.holzDunkel, -1.58 - i * 0.07, 0.7 + i * 0.1, 0, { rz: 0.35 + i * 0.3 });
    u.teil(kugel(0.045, 6, 5), F.gold, -1.98, 1.0, 0, M);
    // Purpurzelt des Kapitäns, Steuerruder, Schilde an der Reling
    u.teil(tonne(0.24, 0.5, 8), F.purpur, -1.12, 0.49, 0, { ry: Math.PI / 2 });
    u.teil(quader(0.02, 0.16, 0.42), F.gold, -0.86, 0.57, 0, M);
    for (const q of [-1, 1]) u.teil(quader(0.03, 0.75, 0.1), F.holzDunkel, -1.35, 0.3, q * 0.36, { rz: 0.5 });
    for (let i = 0; i < 6; i++) for (const q of [-1, 1]) u.teil(zylinder(0.085, 0.085, 0.025, 10), i % 2 ? F.rot : F.gold, -0.62 + i * 0.3, 0.52, q * (0.36 - Math.abs(i - 2.5) * 0.012), { rx: Math.PI / 2, ...(i % 2 ? {} : M) });
    // Mast, Rah und Segel (schräg zum Wind)
    u.teil(zylinder(0.035, 0.045, 1.9, 6), F.holzDunkel, 0.2, 1.42, 0);
    u.mit(0.2, 0, 0, 0.5, () => {
      u.teil(zylinder(0.022, 0.022, 1.36, 5), F.holzDunkel, 0, 2.2, 0, { rx: Math.PI / 2 });
      for (let i = 0; i < 5; i++) u.teil(quader(0.025, 1.12, 0.262), i % 2 ? F.rot : F.tuch, 0.04 + Math.cos((i - 2) * 0.5) * 0.07, 1.62, -0.524 + i * 0.262, { name: i % 2 ? 'dach2' : 'dach' });
      u.teil(zylinder(0.016, 0.016, 1.3, 5), F.holzDunkel, 0.05, 1.05, 0, { rx: Math.PI / 2 });
    });
    wehend(u, 0.2, 2.38, 0, (w) => {
      w.teil(quader(0.4, 0.1, 0.012), F.gold, 0.2, 0, 0);
      w.teil(quader(0.14, 0.06, 0.012), F.rot, 0.45, 0, 0);
    }, { achse: 'y', staerke: 0.4, tempo: 2.4 });
    // Ruderreihen: schlagen im Takt
    for (const q of [-1, 1])
      u.lebendig(0, 0.44, q * 0.34, (r) => {
        for (let i = 0; i < 7; i++) {
          r.teil(quader(0.025, 0.025, 0.62), F.holzHell, -0.72 + i * 0.26, -0.13, q * 0.27, { rx: q * 0.42 });
          r.teil(quader(0.07, 0.02, 0.16), F.holzHell, -0.72 + i * 0.26, -0.27, q * 0.58, { rx: q * 0.42 });
        }
      }, (obj, t) => {
        obj.rotation.y = Math.sin(t * 1.5) * 0.2 * q;
        obj.rotation.x = Math.cos(t * 1.5) * 0.08 * q;
      });
    u.teil(zylinder(0.04, 0.04, 0.3, 6), F.bronze, -1.5, 0.75, 0, M);
    flamme(u, -1.5, 0.9, 0, { s: 0.5, licht: 1.2 });
  }, { hub: 0.025, tempo: 1.1, schaukel: 0.025 });
  // Leuchtturm (Pharos) auf der Mole: drei Stufen, oben das Feuer
  const lx = 1.92;
  const lz = -0.42;
  b.teil(quader(1.0, 0.24, 1.5), F.travertin, lx, BODEN + 0.12, lz);
  b.teil(quader(1.06, 0.05, 1.56), F.marmorHell, lx, BODEN + 0.24, lz);
  const ly = BODEN + 0.26;
  b.teil(quader(0.74, 1.1, 0.74), F.marmor, lx, ly + 0.55, lz - 0.2);
  b.teil(quader(0.82, 0.07, 0.82), F.marmorHell, lx, ly + 1.12, lz - 0.2);
  b.teil(zylinder(0.3, 0.33, 0.8, 8), F.marmorHell, lx, ly + 1.55, lz - 0.2, { ry: Math.PI / 8, flach: true });
  b.teil(zylinder(0.38, 0.34, 0.07, 8), F.marmorDunkel, lx, ly + 1.97, lz - 0.2, { ry: Math.PI / 8, flach: true });
  for (let i = 0; i < 4; i++) b.teil(zylinder(0.03, 0.03, 0.36, 6), F.marmor, lx + Math.cos(i * 1.571 + 0.785) * 0.24, ly + 2.18, lz - 0.2 + Math.sin(i * 1.571 + 0.785) * 0.24);
  b.teil(kegel(0.4, 0.3, 8), F.ziegel, lx, ly + 2.51, lz - 0.2, { flach: true, name: 'dach2' });
  b.teil(kugel(0.045, 6, 5), F.gold, lx, ly + 2.69, lz - 0.2, M);
  b.teil(zylinder(0.16, 0.1, 0.08, 8), F.bronze, lx, ly + 2.04, lz - 0.2, M);
  flamme(b, lx, ly + 2.06, lz - 0.2, { s: 1.5, licht: 3 });
  fensterR(b, lx, ly + 0.72, lz + 0.172, 0, { w: 0.18, h: 0.34 });
  fensterR(b, lx - 0.372, ly + 0.72, lz - 0.2, -Math.PI / 2, { w: 0.18, h: 0.34 });
  tor(b, lx, lz + 0.176, 0, { w: 0.26, h: 0.44, y0: ly, bogen: true });
  // Speicher (Horreum) links am Kai
  const ox = -1.6;
  const oz = 1.12;
  b.teil(quader(1.3, 1.15, 0.95), F.ocker, ox, BODEN + 0.575, oz);
  b.teil(quader(1.32, 0.36, 0.97), F.pompeji, ox, BODEN + 0.18, oz);
  b.teil(quader(1.36, 0.06, 1.01), F.marmorHell, ox, BODEN + 1.15, oz);
  ziegeldach(b, 0.95, 1.3, 0.42, BODEN + 1.18, { x: ox, z: oz, quer: true, wand: F.ocker, ueber: 0.1 });
  tor(b, ox + 0.655, oz + 0.1, Math.PI / 2, { w: 0.36, h: 0.72, y0: BODEN, farbe: F.holz });
  fensterR(b, ox + 0.655, BODEN + 0.78, oz - 0.3, Math.PI / 2, { w: 0.2, h: 0.3 });
  fensterR(b, ox - 0.2, BODEN + 0.78, oz + 0.48, 0, { w: 0.2, h: 0.3 });
  inschrift(b, 'PORTVS', ox + 0.25, BODEN + 0.98, oz + 0.48, 0, 0.6, 0.13);
  // Tretrad-Kran: das Rad dreht sich, die Last pendelt über dem Wasser
  const kx = 0.95;
  const kz = 0.85;
  for (const q of [-1, 1]) b.teil(quader(0.06, 2.3, 0.06), F.holz, kx + q * 0.2, BODEN + 1.02, kz - 0.42, { rx: -0.5 });
  b.teil(quader(0.5, 0.05, 0.05), F.holzDunkel, kx, BODEN + 2.02, kz - 0.97);
  b.teil(quader(0.5, 0.05, 0.05), F.holzDunkel, kx, BODEN + 1.0, kz - 0.42);
  drehend(b, kx, BODEN + 0.5, kz + 0.1, (u) => {
    speichenrad(u, 0.44, F.holzHell, [-0.14, 0.14], 4);
    for (let i = 0; i < 8; i++) u.teil(quader(0.05, 0.03, 0.3), F.holz, Math.sin((i * TAU) / 8) * 0.42, Math.cos((i * TAU) / 8) * 0.42, 0);
  }, { tempo: 0.5, ry: Math.PI / 2 });
  for (const q of [-1, 1]) b.teil(quader(0.05, 0.56, 0.05), F.holzDunkel, kx + q * 0.26, BODEN + 0.28, kz + 0.1);
  pendelnd(b, kx, BODEN + 2.0, kz - 0.97, (u) => {
    u.teil(zylinder(0.008, 0.008, 1.0, 4), F.tuch, 0, -0.5, 0);
    u.teil(kugel(0.11, 8, 6), F.ziegel, 0, -1.12, 0, { sy: 1.3 });
    u.teil(zylinder(0.045, 0.05, 0.12, 8), F.ziegel, 0, -0.97, 0);
  }, { winkel: 0.1, tempo: 0.9 });
  // Ladung am Kai
  for (const [ax, az, s] of [[-0.25, 1.0, 1], [-0.05, 1.18, 0.9], [-0.3, 1.3, 0.85], [0.12, 0.98, 0.8]] as const) amphore(b, ax, BODEN, az, s, s === 0.9 ? F.ziegelDunkel : F.ziegel);
  b.teil(kasten(0.4, 0.3, 0.34, 0.02), F.holzHell, 1.75, BODEN + 0.15, 1.2, { ry: 0.2 });
  b.teil(kugel(0.17, 8, 6), F.gold, 1.75, BODEN + 0.3, 1.2, { sy: 0.4, metall: true });
  b.teil(kasten(0.34, 0.26, 0.3, 0.02), F.holz, 2.05, BODEN + 0.13, 1.55, { ry: -0.3 });
  sack(b, 1.45, BODEN, 1.5, 0.9);
  sack(b, 1.62, BODEN, 1.62, 0.75);
  b.teil(torus(0.13, 0.04), F.holzHell, 0.35, BODEN + 0.04, 0.75, { rx: Math.PI / 2 });
  b.teil(torus(0.11, 0.04), F.holzHell, 0.35, BODEN + 0.11, 0.75, { rx: Math.PI / 2 });
  feuerschale(b, -0.75, BODEN, 0.72, 0.7);
  vogel(b, -0.3, BODEN + 2.9, -1.0, 1.6, '#ffffff', { tempo: 0.55 });
  vogel(b, 1.2, BODEN + 3.4, -0.6, 1.1, '#f1ede4', { tempo: -0.7, s: 0.9 });
  return { rauch: [V(lx, ly + 2.8, lz - 0.2)], hoehe: 3.6 };
};

/**
 * E284: Schachhaus = Ludus latrunculorum: ein Tempelchen mit Schachbrett-Fries und goldenem Springer als Akroter (dreht sich),
 * daneben die Turris – ein Signalturm in Form der Turm-Figur mit Feuerschale –, vorn ein Mosaik-Brett mit Marmor- und
 * Basaltfiguren, eine Wasseruhr als Schachuhr und eine Marmorbank für die Zuschauer.
 */
const schachhaus: Bauer = (b, _g, rnd) => {
  platz(b, 'pflaster');
  const basalt = '#2f2a28';
  // Tempelchen hinten links: Podium, Cella, vier ionische Säulen, Giebel nach vorn
  const tx = -0.8;
  const P = BODEN + 0.3;
  b.teil(quader(2.35, 0.3, 1.95), F.travertin, tx, BODEN + 0.15, -1.2);
  b.teil(quader(2.41, 0.05, 2.01), F.marmorHell, tx, P - 0.02, -1.2);
  stufen(b, tx, -0.22, 1.3, 2, BODEN, P, 0.15);
  const cz = -1.55;
  const W = 1.85;
  const H = 1.3;
  b.teil(quader(W, H, 1.05), F.marmor, tx, P + H / 2, cz);
  b.teil(quader(W + 0.02, 0.4, 1.07), F.pompeji, tx, P + 0.2, cz);
  b.teil(quader(W + 0.04, 0.04, 1.09), F.marmorHell, tx, P + 0.41, cz);
  const vz = cz + 0.525;
  tor(b, tx, vz + 0.005, 0, { w: 0.46, h: 0.88, y0: P, bogen: true });
  for (const s of [-1, 1]) {
    fensterR(b, tx + s * 0.62, P + 0.82, vz, 0, { w: 0.22, h: 0.4 });
    fensterR(b, tx + s * (W / 2 + 0.005), P + 0.82, cz, (s * Math.PI) / 2, { w: 0.22, h: 0.4 });
  }
  haengelampe(b, tx, P + 1.22, vz + 0.3, 0.12);
  for (let i = 0; i < 4; i++) saeule(b, tx - 0.87 + i * 0.58, -0.45, H, { y0: P, r: 0.085, art: 'ionisch' });
  const gz = -1.28;
  const gd = 1.82;
  const yG = gebaelk(b, 2.15, gd, P + H, { x: tx, z: gz, fries: F.pompeji, zahn: false });
  // Schachbrett-Fries vorn
  for (let i = 0; i < 14; i++) b.teil(quader(0.145, 0.11, 0.02), i % 2 ? basalt : F.marmorHell, tx - 0.94 + i * 0.145, P + H + 0.17, gz + gd / 2 - 0.012);
  ziegeldach(b, gd, 2.15, 0.5, yG, { x: tx, z: gz, quer: true, ueber: 0.08 });
  const tz = gz + gd / 2 - 0.02;
  tympanon(b, 2.15, 0.5, yG, tz, { x: tx, relief: 'keins', akroter: false, grund: F.blau });
  b.teil(giebel(2.15, 0.5, 0.08), F.marmor, tx, yG, gz - gd / 2 + 0.06);
  // im Giebelfeld ein kleines Brett aus Gold und Marmor
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) b.teil(quader(0.09, 0.09, 0.02), (i + j) % 2 ? F.gold : F.marmorHell, tx - 0.135 + i * 0.09, yG + 0.11 + j * 0.09, tz + 0.06, (i + j) % 2 ? M : {});
  for (const s of [-1, 1]) b.teil(kegel(0.045, 0.15, 5), F.gold, tx + s * 1.09, yG + 0.12, tz, M);
  // Akroter: ein goldener Springer, der sich langsam dreht
  b.teil(zylinder(0.06, 0.08, 0.08, 8), F.marmorHell, tx, yG + 0.54, tz);
  drehend(b, tx, yG + 0.58, tz, (u) => schachfigur(u, 'springer', 0, 0, 0, F.gold, 0.85), { achse: 'y', tempo: 0.35 });
  inschrift(b, 'LATRVNCVLI', tx, P + 1.13, vz + 0.02, 0, 0.82, 0.12);

  // Turris hinten rechts: Signalturm in Form der Turm-Figur, oben brennt die Feuerschale
  const rx = 1.45;
  const rz = -1.2;
  b.mit(rx, BODEN, rz, 0, () => {
    b.teil(zylinder(0.64, 0.7, 0.16, 16), F.travertin, 0, 0.08, 0);
    b.teil(zylinder(0.56, 0.62, 0.12, 16), F.marmorDunkel, 0, 0.22, 0);
    b.teil(zylinder(0.43, 0.52, 1.7, 16), F.marmorHell, 0, 1.13, 0);
    b.teil(zylinder(0.5, 0.53, 0.36, 16), F.pompeji, 0, 0.46, 0);
    for (const y of [0.65, 1.3]) b.teil(zylinder(0.5, 0.5, 0.05, 16), F.marmorDunkel, 0, y, 0, K);
    b.teil(zylinder(0.6, 0.44, 0.26, 16), F.marmorHell, 0, 2.11, 0);
    b.teil(zylinder(0.55, 0.55, 0.06, 16), F.ziegel, 0, 2.25, 0, { name: 'dach' });
    for (let k = 0; k < 8; k++) {
      const a = (k * TAU) / 8;
      b.teil(quader(0.24, 0.22, 0.15), F.marmorHell, Math.cos(a) * 0.51, 2.36, Math.sin(a) * 0.51, { ry: -a });
      b.teil(quader(0.25, 0.03, 0.16), F.ziegelDunkel, Math.cos(a) * 0.51, 2.485, Math.sin(a) * 0.51, { ry: -a, name: 'dach2' });
    }
    tor(b, 0, 0.48, 0, { w: 0.32, h: 0.55, y0: 0.18, bogen: true });
    fensterR(b, 0, 1.6, 0.44, 0, { w: 0.2, h: 0.36 });
    fensterR(b, -0.44, 1.0, 0, -Math.PI / 2, { w: 0.18, h: 0.32 });
    feuerschale(b, 0, 2.28, 0, 0.18, 2.2);
  });
  banner(b, rx - 0.3, BODEN + 1.95, rz + 0.43, -0.6, F.rot, 0.7, 0.22);

  // Mosaik-Brett vorn: 8 × 8 Steine, roter Rand, Marmor gegen Basalt
  const feld = 0.2;
  const bx = -0.55;
  const bz = 1.15;
  b.teil(quader(feld * 8 + 0.3, 0.01, feld * 8 + 0.3), F.marmorDunkel, bx, BODEN + 0.004, bz, K);
  mosaik(b, bx, bz, feld * 8, feld * 8, ['#efe3c6', F.pompeji], { n: 8, muster: 'schach', rand: F.ocker });
  const auf = (i: number, j: number) => [bx - 0.7 + i * feld, BODEN + 0.022, bz - 0.7 + j * feld] as const;
  const stellung: [Parameters<typeof schachfigur>[1], number, number, string][] = [
    ['koenig', 6, 7, F.marmorHell], ['turm', 5, 7, F.marmorHell], ['bauer', 5, 6, F.marmorHell], ['bauer', 6, 6, F.marmorHell], ['bauer', 7, 5, F.marmorHell], ['springer', 2, 5, F.marmorHell], ['dame', 3, 4, F.marmorHell],
    ['koenig', 6, 0, basalt], ['turm', 0, 0, basalt], ['bauer', 0, 1, basalt], ['bauer', 5, 1, basalt], ['bauer', 6, 1, basalt], ['laeufer', 4, 2, basalt], ['springer', 5, 2, basalt],
  ];
  for (const [art, i, j, f] of stellung) {
    const [x, y, z] = auf(i, j);
    schachfigur(b, art, x, y, z, f, 0.62, f === basalt ? Math.PI : 0);
  }
  // geschlagene Figur neben dem Brett, ein Spieler in Toga denkt nach
  b.teil(zylinder(0.035, 0.06, 0.1, 8), basalt, bx - 1.05, BODEN + 0.035, bz + 0.55, { rz: Math.PI / 2 });
  figuerchen(b, bx + 1.08, BODEN, bz - 0.2, { hemd: F.tuch, ry: -Math.PI / 2, kopf: 'kranz', arm: 'vor', umhang: F.purpur });
  // Wasseruhr als Schachuhr, Marmorbank für Zuschauer, Lorbeer, Zypresse, Taube
  wasseruhr(b, 1.25, BODEN, 1.55, 0.55, -0.35);
  b.mit(1.92, BODEN, 0.55, -Math.PI / 2, () => {
    b.teil(quader(1.0, 0.07, 0.32), F.marmorHell, 0, 0.36, 0);
    for (const q of [-1, 1]) {
      b.teil(quader(0.1, 0.33, 0.28), F.marmor, q * 0.4, 0.165, 0);
      b.teil(kugel(0.06, 6, 5), F.marmorDunkel, q * 0.4, 0.25, 0.15);
    }
    b.teil(quader(1.0, 0.3, 0.06), F.marmor, 0, 0.55, -0.14);
  });
  lorbeer(b, -1.95, BODEN, 0.15, 1.0);
  zypresse(b, 0.55, BODEN, -0.3, 0.75 + rnd() * 0.1);
  kleintier(b, bx - 0.95, bz - 0.55, 'taube', '#cfd3d8', { y0: BODEN, ry: 0.8 });
  amphore(b, -1.75, BODEN, 1.95, 0.75);
  vogel(b, rx, BODEN + 3.1, rz, 1.2, F.tuch, { tempo: 0.5 });
  return { rauch: [V(rx, BODEN + 2.75, rz)], hoehe: 3.4 };
};

/** Jedes weitere Gebäude: Domus mit Atrium, Insula, Villa mit Turm, Rundtempel oder Handwerkerhaus – aus rnd */
const haus: Bauer = (b, g, rnd) => {
  const form = Math.floor(rnd() * 5);
  const putz = [F.tuch, F.ocker, F.travertin, '#ecd9b4', F.marmor][Math.floor(rnd() * 5)]!;
  const sockel = [F.pompeji, F.blau, F.ziegelDunkel, F.lorbeer][Math.floor(rnd() * 4)]!;
  const name = g.name.toUpperCase().replace(/U/g, 'V').slice(0, 14);
  let rauch = V(0, BODEN + 3, -1);
  let hoehe = 3.2;
  if (form === 0) {
    // Domus: flacher Bau um ein Atrium, die Dächer neigen sich nach innen zum Wasserbecken
    platz(b, 'pflaster');
    const cz = -0.75;
    const W = 3.4;
    const D = 2.9;
    const H = 1.3;
    for (const q of [-1, 1]) {
      b.teil(quader(W, H, 0.9), putz, 0, BODEN + H / 2, cz + q * (D / 2 - 0.45));
      b.teil(quader(0.9, H, D - 1.8), putz, q * (W / 2 - 0.45), BODEN + H / 2, cz);
    }
    b.teil(quader(W + 0.02, 0.4, D + 0.02), sockel, 0, BODEN + 0.2, cz);
    b.teil(quader(W - 1.8, 0.4, D - 1.8), F.dunkel, 0, BODEN + 0.21, cz);
    b.teil(quader(1.2, 0.05, 0.8), F.marmorHell, 0, BODEN + 0.44, cz);
    b.teil(quader(1.0, 0.02, 0.6), F.wasser, 0, BODEN + 0.47, cz, { glanz: true });
    for (let k = 0; k < 4; k++) {
      const quer = k % 2 === 1;
      const lang = quer ? D : W;
      b.mit(0, 0, cz, (k * Math.PI) / 2, () => pultdach(b, 0, BODEN + H + 0.2, (quer ? W : D) / 2 - 0.5, lang + 0.2, 1.15, -0.3));
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) saeule(b, sx * 0.72, cz + sz * 0.52, 0.8, { y0: BODEN + 0.44, r: 0.045 });
    const vz = cz + D / 2;
    tor(b, 0, vz + 0.006, 0, { w: 0.5, h: 0.95, y0: BODEN, bogen: false });
    for (const q of [-1, 1]) {
      saeule(b, q * 0.4, vz + 0.12, 1.05, { y0: BODEN, r: 0.05 });
      fensterR(b, q * 1.15, BODEN + 0.9, vz, 0, { w: 0.22, h: 0.3, bogen: false, kreuz: true });
      lorbeer(b, q * 1.45, BODEN, vz + 0.3, 0.8);
    }
    b.teil(giebel(1.0, 0.24, 0.3), F.marmorHell, 0, BODEN + 1.14, vz + 0.1);
    inschrift(b, name, 0, BODEN + 1.08, vz + 0.26, 0, 0.9, 0.13);
    kleintier(b, 0.75, vz + 0.4, 'hund', '#8a6a4a', { y0: BODEN, ry: 0.3 });
    amphore(b, -0.75, BODEN, vz + 0.25, 0.85);
    b.teil(quader(0.24, 0.5, 0.24), F.ziegelDunkel, 1.2, BODEN + H + 0.45, cz - 0.9);
    rauch = V(1.2, BODEN + H + 0.8, cz - 0.9);
    hoehe = 2.5;
  } else if (form === 1) {
    // Insula: dreistöckiges Mietshaus mit Läden, Balkonen und Wäsche
    platz(b, 'pflaster');
    const cz = -0.9;
    const W = 2.9;
    const D = 2.0;
    const vz = cz + D / 2;
    b.teil(quader(W, 1.1, D), F.travertin, 0, BODEN + 0.55, cz);
    for (let i = 0; i < 3; i++) {
      b.teil(quader(0.62, 0.62, 0.03), F.dunkel, -0.95 + i * 0.95, BODEN + 0.31, vz + 0.005);
      b.teil(zylinder(0.31, 0.31, 0.03, 12), F.dunkel, -0.95 + i * 0.95, BODEN + 0.62, vz + 0.005, { rx: Math.PI / 2 });
      b.teil(torus(0.33, 0.035), F.marmorHell, -0.95 + i * 0.95, BODEN + 0.62, vz + 0.02);
      b.teil(quader(0.6, 0.3, 0.14), i === 1 ? F.holz : F.marmor, -0.95 + i * 0.95, BODEN + 0.15, vz + 0.1);
    }
    b.teil(quader(0.62, 0.62, 0.035), F.holz, 0, BODEN + 0.31, vz + 0.008);
    b.teil(quader(W + 0.08, 0.08, D + 0.08), F.marmorHell, 0, BODEN + 1.14, cz);
    for (let e = 0; e < 2; e++) {
      const ey = BODEN + 1.18 + e * 0.95;
      b.teil(quader(W - e * 0.04, 0.95, D - e * 0.04), e ? putz : F.ocker, 0, ey + 0.475, cz);
      b.teil(quader(W + 0.04, 0.05, D + 0.04), F.marmorHell, 0, ey + 0.95, cz);
      for (let i = 0; i < 4; i++) {
        const fx = -1.05 + i * 0.7;
        fensterR(b, fx, ey + 0.5, vz - e * 0.02, 0, { w: 0.24, h: 0.36, bogen: e === 1, kreuz: e === 0, bank: true });
        if (e === 0) for (const q of [-1, 1]) b.teil(quader(0.09, 0.4, 0.02), sockel, fx + q * 0.2, ey + 0.5, vz + 0.015);
      }
      for (const q of [-1, 1]) fensterR(b, q * (W / 2 - e * 0.02 + 0.003), ey + 0.5, cz, (q * Math.PI) / 2, { w: 0.24, h: 0.36 });
    }
    // Holzbalkon mit Töpfen, Wäscheleine
    b.teil(quader(1.5, 0.05, 0.3), F.holz, -0.35, BODEN + 2.13, vz + 0.14);
    b.teil(quader(1.5, 0.03, 0.03), F.holzDunkel, -0.35, BODEN + 2.4, vz + 0.28);
    for (let i = 0; i < 6; i++) b.teil(quader(0.03, 0.26, 0.03), F.holzDunkel, -1.08 + i * 0.29, BODEN + 2.27, vz + 0.28);
    for (const px of [-0.9, 0.2]) {
      b.teil(zylinder(0.07, 0.05, 0.1, 8), F.ziegel, px, BODEN + 2.2, vz + 0.16);
      b.teil(ikosaeder(0.09, 0), F.lorbeer, px, BODEN + 2.32, vz + 0.16, { flach: true });
    }
    wehend(b, 0.95, BODEN + 1.95, vz + 0.2, (u) => {
      u.teil(quader(0.7, 0.012, 0.012), F.holzDunkel, 0, 0, 0);
      u.teil(quader(0.2, 0.28, 0.012), F.tuch, -0.2, -0.14, 0);
      u.teil(quader(0.18, 0.22, 0.012), sockel, 0.06, -0.11, 0);
      u.teil(quader(0.14, 0.3, 0.012), F.tuch, 0.26, -0.15, 0);
    }, { staerke: 0.14, tempo: 1.7 });
    b.mit(0, 0, cz, 0, () => {
      for (let k = 0; k < 4; k++) b.mit(0, 0, 0, (k * Math.PI) / 2, () => pultdach(b, 0, BODEN + 3.3, (k % 2 ? W : D) / 2 - 0.42, (k % 2 ? D : W) + 0.24, 1.06, 0.34));
    });
    b.teil(pyramide(1.3, 0.3), F.ziegel, 0, BODEN + 3.56, cz, { ry: Math.PI / 4, name: 'dach2', flach: true });
    schild(b, name, 0, BODEN + 1.14, vz + 0.05, 0, 1.3, 0.14, { grund: F.pompeji, schrift: F.tuch, rahmen: F.marmorHell });
    korb(b, -0.95, BODEN + 0.32, vz + 0.12, [F.rot, F.gold, F.lorbeer, F.rot], 0.8);
    amphore(b, 1.75, BODEN, vz + 0.15, 0.9);
    amphore(b, 1.6, BODEN, vz + 0.4, 0.75, F.ziegelDunkel);
    b.teil(quader(0.24, 0.4, 0.24), F.ziegelDunkel, 0.9, BODEN + 3.55, cz - 0.5);
    rauch = V(0.9, BODEN + 3.85, cz - 0.5);
    hoehe = 4.3;
  } else if (form === 2) {
    // Villa rustica: Wohnhaus mit Eckturm, Weinlaube und Garten
    platz(b, 'gras');
    weg(b, 0.2, 0.35, 0.7);
    const cz = -1.0;
    const W = 2.5;
    const D = 1.6;
    const H = 1.45;
    const vz = cz + D / 2;
    b.teil(quader(W, H, D), putz, 0.35, BODEN + H / 2, cz);
    b.teil(quader(W + 0.02, 0.38, D + 0.02), sockel, 0.35, BODEN + 0.19, cz);
    b.teil(quader(W + 0.06, 0.06, D + 0.06), F.marmorHell, 0.35, BODEN + H, cz);
    ziegeldach(b, W, D, 0.58, BODEN + H + 0.03, { x: 0.35, z: cz, wand: putz });
    tor(b, 0.35, vz + 0.006, 0, { w: 0.46, h: 0.92, y0: BODEN, bogen: true, farbe: F.holz });
    for (const fx of [-0.4, 1.1]) fensterR(b, fx, BODEN + 0.92, vz, 0, { w: 0.26, h: 0.38, bank: true });
    inschrift(b, name, 0.35, BODEN + 1.28, vz + 0.02, 0, 1.0, 0.13);
    // Turm
    const tx = -1.3;
    b.teil(quader(1.05, 2.7, 1.05), putz, tx, BODEN + 1.35, cz - 0.2);
    b.teil(quader(1.07, 0.38, 1.07), sockel, tx, BODEN + 0.19, cz - 0.2);
    b.teil(quader(1.12, 0.06, 1.12), F.marmorHell, tx, BODEN + 2.7, cz - 0.2);
    b.teil(pyramide(1.36, 0.5), F.ziegel, tx, BODEN + 2.98, cz - 0.2, { name: 'dach2', flach: true });
    for (let k = 0; k < 4; k++) b.mit(tx, 0, cz - 0.2, (k * Math.PI) / 2, () => fensterR(b, 0, BODEN + 2.2, 0.528, 0, { w: 0.22, h: 0.34 }));
    fensterR(b, tx, BODEN + 1.1, cz - 0.2 + 0.528, 0, { w: 0.2, h: 0.3 });
    vogel(b, tx, BODEN + 3.5, cz - 0.2, 0.9, '#f1ede4', { tempo: 0.8 });
    // Weinlaube
    for (const px of [-1.75, -0.85]) for (const pz of [0.35, 1.2]) saeule(b, px, pz, 1.1, { y0: BODEN, r: 0.05, art: 'dorisch' });
    for (const pz of [0.35, 0.78, 1.2]) b.teil(quader(1.2, 0.04, 0.05), F.holz, -1.3, BODEN + 1.2, pz);
    for (let i = 0; i < 5; i++) b.teil(quader(0.04, 0.035, 1.1), F.holzDunkel, -1.8 + i * 0.25, BODEN + 1.24, 0.78);
    for (let i = 0; i < 7; i++) b.teil(ikosaeder(0.14 + (i % 3) * 0.03, 0), i % 2 ? F.lorbeer : F.zypresse, -1.75 + ((i * 0.37) % 1.0), BODEN + 1.3, 0.4 + ((i * 0.53) % 0.8), { flach: true });
    for (let i = 0; i < 4; i++) b.teil(kugel(0.06, 6, 5), F.purpur, -1.7 + i * 0.28, BODEN + 1.1, 0.5 + (i % 2) * 0.5, { sy: 1.4 });
    b.teil(quader(0.6, 0.05, 0.36), F.marmorHell, -1.3, BODEN + 0.4, 0.78);
    b.teil(quader(0.12, 0.4, 0.12), F.marmorDunkel, -1.3, BODEN + 0.2, 0.78);
    amphore(b, -1.2, BODEN + 0.43, 0.78, 0.5);
    zypresse(b, 1.95, BODEN, 0.6, 1.1);
    olive(b, 1.7, BODEN, -2.0, 0.9);
    kleintier(b, 1.3, 1.0, 'ziege', '#e8dcc0', { y0: BODEN, ry: -0.5 });
    b.teil(quader(0.24, 0.5, 0.24), F.ziegelDunkel, 1.1, BODEN + H + 0.5, cz - 0.4);
    rauch = V(1.1, BODEN + H + 0.85, cz - 0.4);
    hoehe = 3.7;
  } else if (form === 3) {
    // Rundtempel (Tholos): Säulenkranz, Kegeldach, Altarflamme
    platz(b, 'marmor');
    const cz = -0.55;
    b.teil(zylinder(1.75, 1.8, 0.14, 24), F.travertin, 0, BODEN + 0.07, cz);
    b.teil(zylinder(1.6, 1.65, 0.14, 24), F.marmor, 0, BODEN + 0.21, cz);
    b.teil(zylinder(1.45, 1.5, 0.14, 24), F.marmorHell, 0, BODEN + 0.35, cz);
    const P = BODEN + 0.42;
    b.teil(zylinder(0.9, 0.9, 1.7, 16), putz, 0, P + 0.85, cz);
    b.teil(zylinder(0.915, 0.915, 0.4, 16), sockel, 0, P + 0.2, cz);
    for (let i = 0; i < 12; i++) {
      const a = (i * TAU) / 12 + TAU / 24;
      saeule(b, Math.sin(a) * 1.3, cz + Math.cos(a) * 1.3, 1.7, { y0: P, r: 0.075, art: 'korinthisch' });
    }
    b.teil(zylinder(1.46, 1.46, 0.14, 24), F.marmorHell, 0, P + 1.77, cz);
    b.teil(zylinder(1.48, 1.48, 0.12, 24), F.blau, 0, P + 1.9, cz);
    b.teil(zylinder(1.56, 1.5, 0.08, 24), F.marmorHell, 0, P + 2.0, cz);
    b.teil(kegel(1.62, 0.85, 24), F.ziegel, 0, P + 2.04 + 0.425, cz, { name: 'dach' });
    for (let i = 0; i < 12; i++) b.teil(zylinder(0.03, 0.03, 1.8, 5), F.ziegelDunkel, Math.sin((i * TAU) / 12) * 0.8, P + 2.5, cz + Math.cos((i * TAU) / 12) * 0.8, { rx: Math.cos((i * TAU) / 12) * 1.085, rz: -Math.sin((i * TAU) / 12) * 1.085, name: 'dach2' });
    b.teil(kugel(0.1, 8, 6), F.gold, 0, P + 2.95, cz, M);
    tor(b, 0, cz + 0.9, 0, { w: 0.5, h: 1.05, y0: P, bogen: false });
    stufen(b, 0, cz + 1.5, 1.0, 3, BODEN, P, 0.15);
    inschrift(b, name, 0, P + 1.3, cz + 0.925, 0, 0.8, 0.12);
    b.teil(quader(0.3, 0.34, 0.3), F.marmorHell, 1.45, BODEN + 0.17, 1.45);
    b.teil(zylinder(0.14, 0.1, 0.07, 8), F.bronze, 1.45, BODEN + 0.37, 1.45, M);
    flamme(b, 1.45, BODEN + 0.4, 1.45, { s: 0.9, licht: 1.6 });
    for (const q of [-1, 1]) lorbeer(b, q * 2.0, BODEN, -1.9, 1);
    statue(b, -1.55, BODEN, 1.4, { s: 0.7, sockel: 0.3, pose: 'ruhig', ry: 0.4 });
    rauch = V(1.45, BODEN + 0.9, 1.45);
    hoehe = 3.9;
  } else {
    // Handwerkerhaus mit Außentreppe, Dachterrasse und Töpferscheibe
    platz(b, 'erde');
    const cz = -0.9;
    const W = 2.3;
    const D = 1.8;
    const H = 1.35;
    const hx = -0.5;
    const vz = cz + D / 2;
    b.teil(quader(W, H, D), putz, hx, BODEN + H / 2, cz);
    b.teil(quader(W + 0.02, 0.36, D + 0.02), sockel, hx, BODEN + 0.18, cz);
    b.teil(quader(W + 0.08, 0.07, D + 0.08), F.marmorHell, hx, BODEN + H, cz);
    // Obergeschoss nur halb, daneben die Terrasse
    b.teil(quader(1.25, 1.0, D), putz, hx - 0.52, BODEN + H + 0.53, cz);
    ziegeldach(b, D, 1.25, 0.45, BODEN + H + 1.05, { x: hx - 0.52, z: cz, quer: true, wand: putz, ueber: 0.1 });
    fensterR(b, hx - 0.52, BODEN + H + 0.55, vz, 0, { w: 0.26, h: 0.38, bank: true });
    for (const q of [-1, 1]) b.teil(quader(1.0, 0.24, 0.05), F.marmor, hx + 0.62, BODEN + H + 0.15, cz + q * (D / 2 - 0.03));
    b.teil(quader(0.05, 0.24, D), F.marmor, hx + W / 2 - 0.03, BODEN + H + 0.15, cz);
    wehend(b, hx + 0.62, BODEN + H + 1.0, cz, (u) => {
      for (let i = 0; i < 4; i++) u.teil(quader(0.26, 0.02, 1.3), i % 2 ? F.tuch : sockel, -0.39 + i * 0.26, 0, 0, { rz: 0.06 });
    }, { staerke: 0.03, tempo: 1.3 });
    for (const q of [-1, 1]) b.teil(quader(0.04, 0.95, 0.04), F.holzDunkel, hx + 1.08, BODEN + H + 0.5, cz + q * 0.6);
    lorbeer(b, hx + 0.9, BODEN + H + 0.04, cz + 0.55, 0.55);
    // Außentreppe rechts
    for (let i = 0; i < 7; i++) b.teil(quader(0.5, 0.2 + i * 0.19, 0.2), F.travertin, hx + W / 2 + 0.26, BODEN + (0.2 + i * 0.19) / 2, vz - 0.1 - i * 0.2);
    tor(b, hx + 0.3, vz + 0.006, 0, { w: 0.46, h: 0.9, y0: BODEN, farbe: F.holz, bogen: false });
    fensterR(b, hx - 0.6, BODEN + 0.9, vz, 0, { w: 0.26, h: 0.36, kreuz: true, bogen: false });
    inschrift(b, name, hx, BODEN + 1.2, vz + 0.02, 0, 1.0, 0.12);
    // Töpferscheibe dreht sich, Regal mit Krügen
    b.teil(zylinder(0.05, 0.07, 0.4, 6), F.holzDunkel, 1.6, BODEN + 0.2, 0.9);
    drehend(b, 1.6, BODEN + 0.42, 0.9, (u) => {
      u.teil(zylinder(0.22, 0.22, 0.04, 12), F.holzHell, 0, 0, 0);
      u.teil(zylinder(0.09, 0.07, 0.16, 8), F.ziegel, 0.01, 0.1, 0);
      u.teil(zylinder(0.06, 0.09, 0.08, 8), F.ziegel, 0.01, 0.22, 0);
    }, { achse: 'y', tempo: 2.2 });
    b.teil(quader(0.2, 0.2, 0.2), F.holz, 1.6, BODEN + 0.1, 1.3);
    b.mit(-1.9, BODEN, 0.75, Math.PI / 2, () => {
      for (const q of [-1, 1]) b.teil(quader(0.05, 0.9, 0.22), F.holz, q * 0.4, 0.45, 0);
      for (let r = 0; r < 3; r++) {
        b.teil(quader(0.8, 0.03, 0.22), F.holzHell, 0, 0.12 + r * 0.35, 0);
        for (let i = 0; i < 3; i++) b.teil(zylinder(0.07 - (i % 2) * 0.015, 0.05, 0.14 + ((i + r) % 2) * 0.05, 8), (i + r) % 2 ? F.ziegel : F.ziegelDunkel, -0.25 + i * 0.25, 0.21 + r * 0.35, 0);
      }
    });
    amphore(b, -1.2, BODEN, 0.35, 0.9);
    kleintier(b, 0.4, 0.5, 'huhn', '#b5653c', { y0: BODEN, ry: 2.2 });
    b.teil(zylinder(0.1, 0.12, 0.5, 8), F.ziegelDunkel, hx - 0.9, BODEN + H + 1.5, cz - 0.4);
    rauch = V(hx - 0.9, BODEN + H + 1.85, cz - 0.4);
    hoehe = 3.5;
  }
  return { rauch: [rauch], hoehe };
};

/** Baustelle: ein Tempel wird gebaut – Säulen in verschiedenen Höhen, Holzgerüst, Tretrad-Kran mit Säulentrommel */
const baustelle: Bauer = (b) => {
  platz(b, 'erde');
  const cz = -0.9;
  b.teil(quader(3.2, 0.3, 2.2), F.travertin, -0.2, BODEN + 0.15, cz);
  b.teil(quader(3.26, 0.05, 2.26), F.marmor, -0.2, BODEN + 0.3, cz);
  const P = BODEN + 0.33;
  stufen(b, -0.2, cz + 1.1, 1.2, 2, BODEN, P, 0.16);
  const hoehen = [1.5, 1.5, 1.1, 0.7, 0.35];
  hoehen.forEach((h, i) => saeule(b, -1.6 + i * 0.7, cz + 0.9, h, { y0: P, r: 0.09, kopf: i < 2 }));
  b.teil(quader(1.0, 0.16, 0.26), F.marmorHell, -1.25, P + 1.58, cz + 0.9);
  // Rückwand halb gemauert, Gerüst davor
  b.teil(quader(2.8, 0.8, 0.2), F.marmorDunkel, -0.2, P + 0.4, cz - 0.85);
  b.teil(quader(1.4, 0.4, 0.2), F.marmorDunkel, -0.9, P + 1.0, cz - 0.85);
  b.teil(quader(0.6, 0.2, 0.2), F.marmorDunkel, -1.3, P + 1.3, cz - 0.85);
  for (const gx of [-1.6, -0.6, 0.4]) for (const gz of [-0.6, -0.2]) b.teil(quader(0.05, 1.9, 0.05), F.holz, gx, P + 0.95, cz + gz);
  for (const gy of [0.7, 1.4]) b.teil(quader(2.2, 0.04, 0.46), F.holzHell, -0.6, P + gy, cz - 0.4);
  b.teil(quader(2.3, 0.035, 0.035), F.holz, -0.6, P + 1.05, cz - 0.17, { rz: 0.3 });
  figuerchen(b, -0.9, P + 1.42, cz - 0.4, { hemd: F.ocker, kopf: 'hut', ry: Math.PI, arm: 'vor' });
  // Tretrad-Kran hebt eine Säulentrommel
  const kx = 1.5;
  const kz = -0.2;
  for (const q of [-1, 1]) b.teil(quader(0.07, 2.9, 0.07), F.holz, kx + q * 0.22, BODEN + 1.35, kz - 0.5, { rx: -0.35, rz: -q * 0.05 });
  b.teil(quader(0.56, 0.06, 0.06), F.holzDunkel, kx, BODEN + 2.7, kz - 0.98);
  drehend(b, kx, BODEN + 0.52, kz + 0.25, (u) => {
    speichenrad(u, 0.46, F.holzHell, [-0.14, 0.14], 4);
    for (let i = 0; i < 8; i++) u.teil(quader(0.05, 0.03, 0.3), F.holz, Math.sin((i * TAU) / 8) * 0.44, Math.cos((i * TAU) / 8) * 0.44, 0);
  }, { tempo: 0.4, ry: Math.PI / 2 });
  for (const q of [-1, 1]) b.teil(quader(0.05, 0.6, 0.05), F.holzDunkel, kx + q * 0.26, BODEN + 0.3, kz + 0.25);
  pendelnd(b, kx, BODEN + 2.68, kz - 0.98, (u) => {
    u.teil(zylinder(0.008, 0.008, 1.1, 4), F.tuch, 0, -0.55, 0);
    u.teil(zylinder(0.14, 0.14, 0.3, 12), F.marmorHell, 0, -1.25, 0);
    u.teil(torus(0.145, 0.012), F.holzDunkel, 0, -1.25, 0, { rx: Math.PI / 2 });
  }, { winkel: 0.07, tempo: 0.8 });
  // Material: Trommeln, Blöcke, Sandhaufen, Werkzeug, Schild
  b.teil(zylinder(0.14, 0.14, 0.3, 12), F.marmorHell, 0.3, BODEN + 0.14, 1.0, { rz: Math.PI / 2, ry: 0.4 });
  b.teil(zylinder(0.14, 0.14, 0.3, 12), F.marmor, 0.7, BODEN + 0.15, 0.75);
  b.teil(zylinder(0.16, 0.16, 0.08, 12), F.marmorHell, 0.7, BODEN + 0.34, 0.75);
  block(b, -1.7, BODEN, 0.9, 0.5, 0.3, 0.36, 0.2);
  block(b, -1.65, BODEN + 0.3, 0.92, 0.4, 0.24, 0.3, -0.2, F.marmor);
  block(b, -1.15, BODEN, 1.1, 0.4, 0.26, 0.3, 0.6, F.marmorDunkel);
  b.teil(kegel(0.42, 0.34, 9), F.ocker, 1.85, BODEN + 0.17, 1.2, { flach: true });
  b.teil(quader(0.03, 0.7, 0.03), F.holzHell, 1.6, BODEN + 0.33, 1.15, { rz: -0.4 });
  b.teil(quader(0.14, 0.16, 0.02), F.pflasterDunkel, 1.47, BODEN + 0.02, 1.15, { rz: -0.4 });
  b.mit(-0.3, BODEN, 1.5, 0.1, () => {
    for (const q of [-1, 1]) b.teil(quader(0.04, 0.5, 0.04), F.holz, q * 0.3, 0.25, 0);
    schild(b, 'IN OPERE', 0, 0.42, 0.02, 0, 0.74, 0.2, { grund: F.ocker, schrift: F.dunkel, rahmen: F.holzDunkel });
  });
  return { rauch: [], hoehe: 3.2 };
};

const gebaeude: Record<GebaeudeArt, Bauer> = { rathaus, uni, bibliothek, post, marktplatz, corpshaus, bank, boerse, einkaufsladen, kirchturm, codehaus, atelier, hafen, schachhaus, haus, baustelle };

// ---- Deko -----------------------------------------------------------------------------------------------

const saat = (x: number, z: number) => {
  let s = Math.abs(Math.round(x * 8) * 73856093 + Math.round(z * 8) * 19349663) % 2147483646 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

const deko: Record<DekoArt, DekoBauer> = {
  // kleines römisches Wohnhaus (2 × 2 Felder): drei Formen
  haeuschen: (b, x, z, ry) => {
    const rnd = saat(x, z);
    const putz = [F.tuch, F.ocker, '#ecd9b4', F.travertin][Math.floor(rnd() * 4)]!;
    const sockel = [F.pompeji, F.ziegelDunkel, F.blau][Math.floor(rnd() * 3)]!;
    const form = Math.floor(rnd() * 3);
    b.mit(x, 0.03, z, ry, () => {
      const w = 1.6 + rnd() * 0.2;
      const d = 1.2;
      const h = form === 1 ? 1.5 : 1.0;
      b.teil(quader(w, h, d), putz, 0, h / 2, -0.15);
      b.teil(quader(w + 0.02, 0.3, d + 0.02), sockel, 0, 0.15, -0.15);
      b.teil(quader(w + 0.06, 0.05, d + 0.06), F.marmorHell, 0, h, -0.15);
      if (form === 2) {
        // Flachdach mit Terrasse und Sonnensegel
        b.teil(quader(w + 0.04, 0.12, d + 0.04), F.ziegel, 0, h + 0.08, -0.15, { name: 'dach' });
        for (const q of [-1, 1]) b.teil(quader(0.04, 0.5, 0.04), F.holzDunkel, q * 0.5, h + 0.38, -0.15);
        b.teil(quader(1.1, 0.02, 0.8), F.tuch, 0, h + 0.62, -0.15, { rz: 0.08, name: 'dach2' });
        lorbeer(b, w / 2 - 0.25, h + 0.14, 0.2, 0.45);
      } else ziegeldach(b, w, d, 0.5, h + 0.03, { z: -0.15, wand: putz, ueber: 0.1 });
      tor(b, form === 0 ? -0.3 : 0.2, 0.456, 0, { w: 0.34, h: 0.68, y0: 0, farbe: F.holz, bogen: form !== 0 });
      fensterR(b, form === 0 ? 0.35 : -0.4, 0.66, 0.452, 0, { w: 0.22, h: 0.3, bank: true });
      if (form === 1) for (const fx of [-0.4, 0.3]) fensterR(b, fx, 1.18, 0.452, 0, { w: 0.2, h: 0.28, bogen: false, kreuz: true });
      amphore(b, w / 2 - 0.12, 0, 0.62, 0.7);
    });
  },
  // Pinie oder Olivenbaum
  baum: (b, x, z, _ry, rnd) => (rnd() < 0.55 ? pinie(b, x, 0, z, 0.9 + rnd() * 0.3, rnd() * 6) : olive(b, x, 0, z, 1.0 + rnd() * 0.3, rnd() * 6)),
  tanne: (b, x, z, _ry, rnd) => zypresse(b, x, 0, z, 1.25 + rnd() * 0.5),
  // Oleander: grüne Kugeln mit rosa Blüten
  busch: (b, x, z, _ry, rnd) => {
    for (let i = 0; i < 3; i++) {
      const px = x + (rnd() - 0.5) * 0.4;
      const pz = z + (rnd() - 0.5) * 0.4;
      b.teil(ikosaeder(0.22 + rnd() * 0.08, 1), i % 2 ? F.lorbeer : '#5f9048', px, 0.18, pz, { flach: true });
      b.teil(kugel(0.04, 5, 4), i % 2 ? '#f29ab8' : '#ffffff', px + 0.08, 0.38, pz + 0.06);
    }
  },
  // Rosenbeet in Marmoreinfassung
  blumen: (b, x, z, ry, rnd) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(quader(1.0, 0.1, 1.0), F.marmor, 0, 0.05, 0);
      b.teil(quader(0.86, 0.04, 0.86), '#6b4f35', 0, 0.1, 0);
      const bunt = ['#e8413c', '#f2c14e', '#f29ab8', '#ffffff', '#b06ad8'];
      for (let i = 0; i < 9; i++) {
        const px = -0.28 + (i % 3) * 0.28;
        const pz = -0.28 + Math.floor(i / 3) * 0.28;
        b.teil(ikosaeder(0.09, 0), F.lorbeer, px, 0.17, pz, { flach: true });
        if (rnd() < 0.8) b.teil(kugel(0.04, 6, 4), bunt[Math.floor(rnd() * bunt.length)]!, px + 0.03, 0.26, pz);
      }
    }),
  // Bronze-Kandelaber mit Öllampe
  laterne: (b, x, z) => {
    b.teil(zylinder(0.13, 0.16, 0.08, 8), F.marmorDunkel, x, 0.04, z);
    b.teil(zylinder(0.022, 0.035, 1.15, 6), F.bronze, x, 0.65, z, M);
    b.teil(kugel(0.045, 6, 5), F.bronze, x, 0.6, z, M);
    b.teil(zylinder(0.12, 0.04, 0.07, 8), F.bronze, x, 1.25, z, M);
    flamme(b, x, 1.27, z, { s: 0.75, licht: 1.5 });
  },
  // Marmorbank mit geschwungenen Wangen
  bank: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(quader(0.95, 0.07, 0.32), F.marmorHell, 0, 0.32, 0);
      for (const s of [-1, 1]) {
        b.teil(quader(0.1, 0.3, 0.3), F.marmor, s * 0.36, 0.15, 0);
        b.teil(zylinder(0.06, 0.06, 0.1, 8), F.marmor, s * 0.36, 0.3, 0.13, { rz: Math.PI / 2 });
      }
    }),
  // Wandbrunnen: Löwenkopf speit ins Becken
  brunnen: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(quader(0.9, 0.32, 0.6), F.marmor, 0, 0.16, 0.05);
      b.teil(quader(0.76, 0.02, 0.44), F.wasser, 0, 0.33, 0.07, { glanz: true });
      b.teil(quader(0.96, 0.05, 0.1), F.marmorHell, 0, 0.345, 0.32);
      b.teil(quader(0.6, 1.0, 0.16), F.marmor, 0, 0.5, -0.25);
      b.teil(giebel(0.7, 0.2, 0.18), F.marmorHell, 0, 1.0, -0.25);
      b.teil(kugel(0.1, 8, 6), F.gold, 0, 0.72, -0.16, M);
      pulsierend(b, 0, 0.34, -0.06, (u) => u.teil(quader(0.04, 0.36, 0.04), '#bfe6f5', 0, 0.18, 0, { transparent: 0.8, keinSchatten: true, rx: 0.25 }), { von: 0.85, bis: 1.1, tempo: 5, nurY: true });
    }),
  // Ruinenstück: umgestürzte Säulentrommeln im Gras
  felsen: (b, x, z, _ry, rnd) =>
    b.mit(x, 0, z, rnd() * 6, () => {
      b.teil(zylinder(0.17, 0.17, 0.36, 10), F.marmor, 0, 0.17, 0, { rz: Math.PI / 2 });
      b.teil(zylinder(0.17, 0.17, 0.3, 10), F.marmorDunkel, 0.3, 0.15, 0.25);
      b.teil(quader(0.4, 0.14, 0.3), F.marmorHell, -0.2, 0.07, 0.35, { ry: 0.5 });
      b.teil(ikosaeder(0.12, 0), F.lorbeer, -0.3, 0.06, -0.2, { flach: true });
    }, 1 + rnd() * 0.3),
  // geschnittene Lorbeerhecke
  hecke: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(quader(FELD * 0.98, 0.46, 0.36), F.lorbeer, 0, 0.23, 0);
      b.teil(quader(FELD * 0.98, 0.06, 0.3), '#5f9048', 0, 0.49, 0);
      for (const s of [-1, 1]) b.teil(ikosaeder(0.17, 1), F.zypresse, s * 0.5, 0.6, 0, { flach: true });
    }),
  // Vorratskammer mit Amphoren
  schuppen: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(quader(0.95, 0.62, 0.8), F.ocker, 0, 0.31, 0);
      b.teil(quader(0.97, 0.2, 0.82), F.pompeji, 0, 0.1, 0);
      b.teil(quader(0.34, 0.46, 0.03), F.holz, 0, 0.23, 0.405);
      pultdach(b, 0, 0.74, 0, 1.1, 0.95, 0.3);
      amphore(b, 0.6, 0, 0.3, 0.7);
    }),
  // Rautengitter aus Holz
  zaun: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      for (const s of [-1, 0, 1]) b.teil(quader(0.05, 0.58, 0.05), F.holzDunkel, s * 0.6, 0.29, 0);
      b.teil(quader(FELD, 0.04, 0.04), F.holz, 0, 0.5, 0);
      b.teil(quader(FELD, 0.04, 0.04), F.holz, 0, 0.1, 0);
      for (let i = 0; i < 6; i++) for (const q of [-1, 1]) b.teil(quader(0.03, 0.52, 0.02), F.holzHell, -0.5 + i * 0.2, 0.3, q * 0.012, { rz: q * 0.55 });
    }),
  // Mauer mit Ziegelbändern und Abdeckung
  mauer: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(quader(FELD, 0.7, 0.3), F.travertin, 0, 0.35, 0);
      for (const y of [0.22, 0.48]) b.teil(quader(FELD + 0.01, 0.05, 0.31), F.ziegel, 0, y, 0);
      b.teil(quader(FELD, 0.07, 0.4), F.ziegelDunkel, 0, 0.735, 0);
    }),
  // Herme mit Schriftrollen-Kasten und rotem Siegel
  briefkasten: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(quader(0.2, 0.8, 0.18), F.marmor, 0, 0.4, 0);
      b.teil(quader(0.26, 0.05, 0.24), F.marmorDunkel, 0, 0.025, 0);
      b.teil(kugel(0.1, 8, 6), F.marmorHell, 0, 0.9, 0);
      b.teil(quader(0.32, 0.2, 0.14), F.bronze, 0, 0.55, 0.14, M);
      b.teil(quader(0.24, 0.025, 0.02), F.dunkel, 0, 0.6, 0.215);
      b.teil(zylinder(0.035, 0.035, 0.02, 8), F.rot, 0, 0.5, 0.215, { rx: Math.PI / 2 });
    }),
  // Terrakotta-Kübel mit Zitronenbäumchen
  kuebel: (b, x, z) => {
    b.teil(zylinder(0.19, 0.13, 0.28, 10), F.ziegel, x, 0.14, z);
    b.teil(zylinder(0.2, 0.2, 0.04, 10), F.ziegelDunkel, x, 0.28, z);
    b.teil(zylinder(0.02, 0.025, 0.25, 5), F.holz, x, 0.42, z);
    b.teil(ikosaeder(0.2, 1), F.lorbeer, x, 0.66, z, { flach: true });
    for (const [dx, dz] of [[0.14, 0.08], [-0.1, 0.13], [0.02, -0.17]] as const) b.teil(kugel(0.04, 6, 4), '#f2d14e', x + dx, 0.62, z + dz);
  },
  // Brennholz für die Thermen, daneben eine Amphore
  holzstapel: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) b.teil(zylinder(0.09, 0.09, 0.8, 7), r % 2 ? F.holzHell : F.holz, -0.27 + i * 0.18 + r * 0.09, 0.09 + r * 0.16, 0, { rx: Math.PI / 2 });
      amphore(b, 0.48, 0, 0.25, 0.8);
    }),
  // Meilenstein mit zwei Tafeln
  wegweiser: (b, x, z, ry) =>
    b.mit(x, 0, z, ry, () => {
      b.teil(quader(0.3, 0.1, 0.3), F.marmorDunkel, 0, 0.05, 0);
      b.teil(zylinder(0.1, 0.12, 1.2, 10), F.marmor, 0, 0.7, 0);
      b.teil(halbkugel(0.1, 10), F.marmorHell, 0, 1.3, 0);
      inschrift(b, 'ROMA →', 0.16, 1.05, 0.11, 0, 0.56, 0.16);
      inschrift(b, '← FORVM', -0.16, 0.8, 0.12, 0, 0.6, 0.16);
    }),
  // Bienenkorb aus Ton auf einem Steinsockel – Bienen kreisen
  bienenstock: (b, x, z) => {
    b.teil(quader(0.5, 0.26, 0.5), F.travertin, x, 0.13, z);
    b.teil(zylinder(0.19, 0.19, 0.46, 10), F.ziegel, x, 0.45, z, { rx: Math.PI / 2 });
    for (const dz of [-0.15, 0, 0.15]) b.teil(torus(0.195, 0.015), F.ziegelDunkel, x, 0.45, z + dz);
    b.teil(zylinder(0.035, 0.035, 0.02, 6), F.dunkel, x, 0.45, z + 0.235, { rx: Math.PI / 2 });
    kreisend(b, x, 0.75, z + 0.2, 0.2, (u) => {
      u.teil(kugel(0.022, 5, 4), F.gold, 0, 0, 0, K);
      u.teil(kugel(0.022, 5, 4), F.gold, -0.3, 0.1, 0.1, K);
    }, { tempo: 3.2, hub: 0.07 });
  },
  // Zierbecken (Impluvium) mit Seerose
  teich: (b, x, z) => {
    b.teil(quader(1.15, 0.1, 1.15), F.marmor, x, 0.05, z);
    b.teil(quader(0.95, 0.02, 0.95), F.wasser, x, 0.105, z, { glanz: true });
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) b.teil(kugel(0.06, 6, 5), F.marmorHell, x + dx * 0.53, 0.14, z + dz * 0.53);
    b.teil(scheibe(0.1, 8), '#5fae4a', x + 0.2, 0.12, z - 0.15, K);
    b.teil(kugel(0.035, 5, 4), '#f29ab8', x + 0.2, 0.14, z - 0.15);
    b.teil(scheibe(0.08, 8), '#5fae4a', x - 0.22, 0.12, z + 0.2, K);
  },
  pilze: (b, x, z, _ry, rnd) => {
    for (let i = 0; i < 4; i++) {
      const px = x + (rnd() - 0.5) * 0.6;
      const pz = z + (rnd() - 0.5) * 0.6;
      const s = 0.7 + rnd() * 0.6;
      b.teil(zylinder(0.03 * s, 0.04 * s, 0.14 * s, 6), '#f2ead8', px, 0.07 * s, pz);
      b.teil(halbkugel(0.09 * s, 10), i % 2 ? F.ziegel : F.holzHell, px, 0.13 * s, pz);
    }
  },
  // Getreidegarben, mit rotem Band gebunden
  heuballen: (b, x, z, _ry, rnd) => {
    for (const [dx, dz, s] of [[0, 0, 1], [0.4, 0.2, 0.8], [-0.2, 0.4, 0.85]] as const) {
      b.teil(zylinder(0.1 * s, 0.2 * s, 0.6 * s, 8), F.ocker, x + dx, 0.3 * s, z + dz, { flach: true });
      b.teil(kegel(0.22 * s, 0.26 * s, 8), F.gold, x + dx, 0.7 * s, z + dz, { rx: Math.PI, flach: true });
      b.teil(zylinder(0.125 * s, 0.135 * s, 0.05 * s, 8), F.rot, x + dx, 0.42 * s, z + dz);
    }
    b.teil(quader(0.03, 0.9, 0.03), F.holzHell, x - 0.35, 0.43, z - 0.1, { rz: 0.35 + rnd() * 0.1 });
  },
};

// ---- Figuren --------------------------------------------------------------------------------------------

const STAHL = '#b9bec6';
const SANDALE = '#7a5234';

/** Lorbeerkranz am Kopf (hinten offen) */
function kranz(t: FigurTeile, teil: FigurTeil, farbe: string, metall = true) {
  for (let i = 0; i < 9; i++) {
    const a = -2.2 + (i * 4.4) / 8;
    teil(t.kopf, kegel(0.03, 0.09, 4), farbe, Math.sin(a) * 0.165, 0.085 + Math.abs(Math.sin(a)) * 0.02, Math.cos(a) * 0.165, { rz: -Math.sin(a) * 0.9, rx: Math.cos(a) * 0.9, metall });
  }
  teil(t.kopf, torus(0.165, 0.014), farbe, 0, 0.07, 0, { rx: Math.PI / 2, metall });
}
/** langes Gewand über den Beinen (Toga, Stola) */
function gewand(t: FigurTeile, teil: FigurTeil, farbe: string, lang = 0.3) {
  teil(t.koerper, kasten(0.33, lang, 0.23, 0.05), farbe, 0, 0.4 - lang / 2, 0);
}

/** Bürgermeister = Kaiser: weiße Toga mit Purpur, goldener Lorbeer, Adlerzepter */
const kaiser = (): Kostuem => ({
  hemd: '#f6f1e4',
  hose: '#f6f1e4',
  schuhe: F.pompeji,
  ohneGegenstand: true,
  extras: (t, teil) => {
    const { koerper, arme, kopf } = t;
    gewand(t, teil, '#f6f1e4', 0.32);
    teil(koerper, quader(0.34, 0.035, 0.235), F.gold, 0, 0.1, 0, { metall: true });
    // Purpurbahn schräg über die Brust, Purpurmantel im Rücken mit Goldsaum
    teil(koerper, quader(0.1, 0.52, 0.236), F.purpur, 0.02, 0.56, 0, { rz: 0.62 });
    teil(koerper, kasten(0.38, 0.66, 0.05, 0.02), F.purpur, 0, 0.42, -0.14, { rx: 0.08 });
    teil(koerper, quader(0.38, 0.04, 0.056), F.gold, 0, 0.12, -0.165, { rx: 0.08, metall: true });
    teil(koerper, kugel(0.035, 6, 5), F.gold, -0.14, 0.72, 0.1, { metall: true });
    // graues Haar, Lorbeer, strenge Brauen
    teil(kopf, halbkugel(0.176, 12), '#b8b2a6', 0, 0.015, -0.02);
    for (const s of [-1, 1]) teil(kopf, quader(0.06, 0.014, 0.01), '#8f897c', s * 0.06, 0.07, 0.158, { rz: -s * 0.2 });
    kranz(t, teil, F.gold);
    // Adlerzepter rechts, Schriftrolle links
    teil(arme[1]!, zylinder(0.014, 0.014, 0.62, 6), F.gold, 0.02, -0.14, 0.08, { metall: true });
    teil(arme[1]!, kugel(0.04, 6, 5), F.gold, 0.02, 0.2, 0.08, { metall: true });
    for (const s of [-1, 1]) teil(arme[1]!, quader(0.1, 0.03, 0.02), F.gold, 0.02 + s * 0.06, 0.24, 0.08, { rz: s * 0.5, metall: true });
    teil(arme[0]!, zylinder(0.03, 0.03, 0.2, 8), F.tuch, 0, -0.32, 0.05, { rx: Math.PI / 2 });
    teil(arme[0]!, zylinder(0.033, 0.033, 0.03, 8), F.rot, 0, -0.32, 0.05, { rx: Math.PI / 2 });
  },
});

/** Agent = Legionär: Schienenpanzer, Helm mit Busch, Schild; Helfer = Standartenträger mit Wolfsfell */
const legionaer = (o: { motor: string; helfer: boolean; gebaeude: string }): Kostuem => {
  const farbe = o.motor === 'api' ? '#2f62b0' : '#c2412b';
  const gelehrt = ['Uni', 'Bibliothek', 'Codehaus', 'Atelier'].includes(o.gebaeude);
  return {
    hemd: farbe,
    hose: F.haut,
    schuhe: SANDALE,
    extras: (t, teil) => {
      const { koerper, arme, kopf, beine } = t;
      // Schienenpanzer, Tunika-Saum, Lederstreifen, Gürtel
      for (let i = 0; i < 4; i++) teil(koerper, kasten(0.335 + (i === 3 ? 0.02 : 0), 0.075, 0.235, 0.02), STAHL, 0, 0.43 + i * 0.08, 0, { metall: true });
      teil(koerper, kasten(0.33, 0.14, 0.23, 0.04), farbe, 0, 0.32, 0);
      for (let i = -2; i <= 2; i++) teil(koerper, quader(0.045, 0.13, 0.012), F.holz, i * 0.06, 0.33, 0.12);
      teil(koerper, quader(0.34, 0.04, 0.24), F.holzDunkel, 0, 0.4, 0);
      teil(koerper, kugel(0.022, 5, 4), F.gold, 0, 0.4, 0.125, { metall: true });
      teil(koerper, zylinder(0.13, 0.15, 0.05, 10), farbe, 0, 0.745, 0);
      for (const a of arme) teil(a, kasten(0.12, 0.09, 0.13, 0.03), STAHL, 0, -0.02, 0, { metall: true });
      for (const bein of beine) teil(bein, quader(0.115, 0.02, 0.125), SANDALE, 0, -0.2, 0);
      // Helm mit Nackenschutz, Wangenklappen, Stirnband
      teil(kopf, halbkugel(0.186, 14), STAHL, 0, 0.02, 0, { metall: true });
      teil(kopf, quader(0.3, 0.025, 0.14), STAHL, 0, -0.05, -0.17, { rx: 0.5, metall: true });
      for (const s of [-1, 1]) teil(kopf, quader(0.025, 0.15, 0.08), STAHL, s * 0.172, -0.07, 0.06, { metall: true });
      teil(kopf, quader(0.28, 0.03, 0.03), F.gold, 0, 0.055, 0.165, { metall: true });
      if (o.helfer) {
        // Wolfsfell über dem Helm, Standarte mit Adler in der Linken
        teil(kopf, halbkugel(0.2, 10), '#8a7a66', 0, 0.045, -0.015);
        for (const s of [-1, 1]) teil(kopf, kegel(0.04, 0.09, 4), '#8a7a66', s * 0.1, 0.24, -0.02);
        teil(kopf, quader(0.12, 0.05, 0.1), '#a39078', 0, 0.2, 0.13);
        teil(koerper, kasten(0.34, 0.45, 0.04, 0.02), '#8a7a66', 0, 0.5, -0.135, { rx: 0.08 });
        const a = arme[0]!;
        teil(a, zylinder(0.014, 0.014, 1.2, 5), F.holzDunkel, -0.02, 0.12, 0.09);
        teil(a, quader(0.24, 0.025, 0.025), F.gold, -0.02, 0.6, 0.09, { metall: true });
        teil(a, quader(0.2, 0.17, 0.012), F.rot, -0.02, 0.5, 0.09);
        teil(a, quader(0.2, 0.025, 0.014), F.gold, -0.02, 0.42, 0.09, { metall: true });
        teil(a, kugel(0.045, 6, 5), F.gold, -0.02, 0.75, 0.09, { metall: true });
        for (const s of [-1, 1]) teil(a, quader(0.12, 0.03, 0.02), F.gold, -0.02 + s * 0.07, 0.78, 0.09, { rz: s * 0.5, metall: true });
        for (let i = 0; i < 2; i++) teil(a, zylinder(0.04, 0.04, 0.015, 8), F.gold, -0.02, 0.3 - i * 0.1, 0.09, { rx: Math.PI / 2, metall: true });
      } else {
        // Helmbusch: im Rathaus quer (Zenturio), sonst längs
        if (o.gebaeude === 'Rathaus') teil(kopf, kasten(0.34, 0.13, 0.05, 0.02), farbe, 0, 0.25, 0);
        else teil(kopf, kasten(0.05, 0.13, 0.3, 0.02), farbe, 0, 0.25, -0.01);
        teil(kopf, quader(0.03, 0.05, 0.03), STAHL, 0, 0.19, 0, { metall: true });
        if (gelehrt) {
          // Gelehrte und Handwerker: Umhang statt Schild
          teil(koerper, kasten(0.36, 0.52, 0.04, 0.02), dunkler(farbe, 0.1), 0, 0.47, -0.135, { rx: 0.08 });
          teil(koerper, kugel(0.03, 6, 5), F.gold, 0.13, 0.72, 0.1, { metall: true });
        } else {
          // Scutum am linken Arm
          const a = arme[0]!;
          teil(a, kasten(0.04, 0.44, 0.3, 0.02), farbe, -0.085, -0.2, 0.03);
          teil(a, quader(0.012, 0.44, 0.03), F.gold, -0.108, -0.2, 0.03, { metall: true });
          teil(a, quader(0.012, 0.03, 0.3), F.gold, -0.108, -0.2, 0.03, { metall: true });
          teil(a, kugel(0.045, 6, 5), F.gold, -0.11, -0.2, 0.03, { metall: true });
        }
        // Gladius an der rechten Hüfte
        teil(koerper, quader(0.03, 0.26, 0.04), F.pompeji, 0.185, 0.3, -0.04, { rx: 0.4 });
        teil(koerper, quader(0.03, 0.06, 0.03), F.gold, 0.185, 0.44, 0.02, { rx: 0.4, metall: true });
      }
    },
  };
};

const HAAR = ['#3a2a20', '#5a3a24', '#2a2420', '#8a5a32', '#b8b2a6'];
/** Bewohner: Senator, Händlerin, Sklave mit Amphore, Kind, Gladiator, Priesterin, Philosoph, Bäuerin */
const bewohner = (i: number, rnd: () => number): Kostuem => {
  const haar = HAAR[Math.floor(rnd() * HAAR.length)]!;
  const art = i % 8;
  if (art === 0)
    // Senator: weiße Toga mit breitem Purpurstreifen, Schriftrolle
    return {
      hemd: '#f6f1e4',
      hose: '#f6f1e4',
      schuhe: F.pompeji,
      extras: (t, teil) => {
        gewand(t, teil, '#f6f1e4', 0.32);
        teil(t.koerper, quader(0.07, 0.62, 0.236), F.purpur, -0.06, 0.42, 0);
        teil(t.koerper, quader(0.34, 0.1, 0.24), '#f6f1e4', 0, 0.62, 0.005, { rz: 0.5 });
        teil(t.kopf, halbkugel(0.176, 12), '#b8b2a6', 0, 0.0, -0.03);
        teil(t.arme[1]!, zylinder(0.028, 0.028, 0.2, 8), F.tuch, 0.02, -0.32, 0.06, { rx: Math.PI / 2 });
      },
    };
  if (art === 1) {
    // Händlerin: bunte Stola, Hochsteckfrisur, Obstkorb
    const stola = [F.ocker, '#5f9a8a', '#c9688a', F.blau][Math.floor(rnd() * 4)]!;
    return {
      hemd: stola,
      hose: stola,
      schuhe: SANDALE,
      extras: (t, teil) => {
        gewand(t, teil, stola, 0.33);
        teil(t.koerper, quader(0.335, 0.04, 0.235), F.tuch, 0, 0.44, 0);
        teil(t.koerper, kasten(0.36, 0.1, 0.25, 0.04), F.tuch, 0, 0.7, 0);
        teil(t.kopf, halbkugel(0.18, 12), haar, 0, 0.01, -0.02);
        teil(t.kopf, kugel(0.085, 8, 6), haar, 0, 0.17, -0.07);
        teil(t.kopf, torus(0.09, 0.012), F.gold, 0, 0.13, -0.06, { rx: Math.PI / 2 - 0.4, metall: true });
        teil(t.arme[1]!, zylinder(0.1, 0.07, 0.08, 8), F.holzHell, 0.02, -0.36, 0.08);
        for (const [dx, f] of [[-0.04, F.rot], [0.04, F.gold], [0, '#5f9048']] as const) teil(t.arme[1]!, kugel(0.035, 6, 5), f, 0.02 + dx, -0.31, 0.08 + (dx === 0 ? 0.04 : 0));
      },
    };
  }
  if (art === 2)
    // Sklave: kurze braune Tunika, trägt eine Amphore auf der Schulter
    return {
      hemd: '#a8845a',
      hose: F.haut,
      schuhe: SANDALE,
      extras: (t, teil) => {
        teil(t.koerper, kasten(0.33, 0.14, 0.23, 0.04), '#a8845a', 0, 0.32, 0);
        teil(t.koerper, quader(0.34, 0.03, 0.24), F.holzDunkel, 0, 0.42, 0);
        teil(t.kopf, halbkugel(0.176, 12), haar, 0, 0.02, -0.02);
        teil(t.koerper, kugel(0.12, 8, 6), F.ziegel, -0.2, 0.9, -0.02);
        teil(t.koerper, zylinder(0.045, 0.06, 0.14, 8), F.ziegel, -0.2, 1.04, -0.02);
        teil(t.koerper, kegel(0.09, 0.16, 8), F.ziegel, -0.2, 0.74, -0.02, { rx: Math.PI });
        teil(t.koerper, zylinder(0.055, 0.055, 0.02, 8), F.ziegelDunkel, -0.2, 1.11, -0.02);
      },
    };
  if (art === 3) {
    // Kind mit Bulla (Amulett) und Holzreifen
    const tunika = [F.tuch, '#e8c46a', '#9fc4d8'][Math.floor(rnd() * 3)]!;
    return {
      hemd: tunika,
      hose: F.haut,
      schuhe: SANDALE,
      groesse: 0.66,
      extras: (t, teil) => {
        teil(t.koerper, kasten(0.33, 0.13, 0.23, 0.04), tunika, 0, 0.33, 0);
        teil(t.koerper, quader(0.34, 0.03, 0.24), F.rot, 0, 0.42, 0);
        teil(t.koerper, kugel(0.03, 6, 5), F.gold, 0, 0.66, 0.115, { metall: true });
        teil(t.kopf, halbkugel(0.18, 12), haar, 0, 0.02, -0.01);
        teil(t.arme[1]!, torus(0.16, 0.014), F.holzHell, 0.03, -0.42, 0.1, { ry: Math.PI / 2 });
      },
    };
  }
  if (art === 4)
    // Gladiator: Helm mit Gitter und Kamm, Schulterschutz, kleiner Schild
    return {
      hemd: F.haut,
      hose: F.haut,
      schuhe: SANDALE,
      ohneMund: true,
      extras: (t, teil) => {
        teil(t.koerper, kasten(0.335, 0.16, 0.235, 0.04), F.pompeji, 0, 0.33, 0);
        teil(t.koerper, quader(0.345, 0.06, 0.245), F.bronze, 0, 0.42, 0, { metall: true });
        teil(t.koerper, quader(0.06, 0.4, 0.236), F.holzDunkel, 0.05, 0.58, 0, { rz: -0.6 });
        teil(t.kopf, halbkugel(0.19, 14), F.bronze, 0, 0.02, 0, { metall: true });
        teil(t.kopf, zylinder(0.24, 0.24, 0.02, 14), F.bronze, 0, 0.03, 0, { metall: true });
        teil(t.kopf, quader(0.2, 0.16, 0.02), F.bronze, 0, -0.06, 0.165, { metall: true });
        for (let k = -1; k <= 1; k++) teil(t.kopf, quader(0.02, 0.14, 0.022), F.dunkel, k * 0.06, -0.05, 0.17);
        teil(t.kopf, kasten(0.04, 0.14, 0.3, 0.02), F.rot, 0, 0.24, -0.02);
        teil(t.arme[1]!, kasten(0.13, 0.26, 0.14, 0.03), F.bronze, 0, -0.12, 0, { metall: true });
        teil(t.arme[0]!, zylinder(0.14, 0.14, 0.03, 10), F.rot, -0.08, -0.22, 0.03, { rz: Math.PI / 2 });
        teil(t.arme[0]!, kugel(0.04, 6, 5), F.gold, -0.1, -0.22, 0.03, { metall: true });
        for (const bein of t.beine) teil(bein, quader(0.115, 0.14, 0.03), F.bronze, 0, -0.2, 0.06, { metall: true });
      },
    };
  if (art === 5)
    // Priesterin (Vestalin): weißes Gewand, Schleier, rote Binde, Schale mit Flamme
    return {
      hemd: '#fbf8ef',
      hose: '#fbf8ef',
      schuhe: '#e8dcc0',
      extras: (t, teil) => {
        gewand(t, teil, '#fbf8ef', 0.33);
        teil(t.kopf, halbkugel(0.19, 12), '#fbf8ef', 0, 0.0, -0.02);
        teil(t.koerper, kasten(0.3, 0.42, 0.05, 0.02), '#fbf8ef', 0, 0.62, -0.14, { rx: 0.06 });
        teil(t.kopf, torus(0.172, 0.014), F.rot, 0, 0.06, 0, { rx: Math.PI / 2 });
        teil(t.koerper, quader(0.34, 0.03, 0.235), F.gold, 0, 0.45, 0, { metall: true });
        teil(t.arme[1]!, zylinder(0.07, 0.04, 0.05, 8), F.bronze, 0.02, -0.34, 0.09, { metall: true });
        teil(t.arme[1]!, kegel(0.035, 0.11, 5), '#ffb02e', 0.02, -0.27, 0.09, { leuchten: '#ff7a1a' });
      },
    };
  if (art === 6)
    // Philosoph: Bart, einfacher Mantel über einer Schulter, Wanderstab
    return {
      hemd: '#b9a98a',
      hose: '#b9a98a',
      schuhe: SANDALE,
      extras: (t, teil) => {
        gewand(t, teil, '#b9a98a', 0.3);
        teil(t.koerper, quader(0.12, 0.5, 0.236), '#8f7f62', -0.04, 0.56, 0, { rz: -0.6 });
        teil(t.kopf, kasten(0.2, 0.14, 0.07, 0.03), '#d8d2c4', 0, -0.11, 0.12);
        teil(t.kopf, halbkugel(0.172, 12), '#d8d2c4', 0, 0.02, -0.05);
        teil(t.arme[1]!, zylinder(0.014, 0.018, 0.95, 5), F.holz, 0.03, -0.05, 0.1);
      },
    };
  // Bäuerin/Bauer mit Strohhut und Sichel
  const kittel = ['#8fa86a', '#b98a5a', '#9a8ab0'][Math.floor(rnd() * 3)]!;
  return {
    hemd: kittel,
    hose: F.haut,
    schuhe: SANDALE,
    extras: (t, teil) => {
      teil(t.koerper, kasten(0.33, 0.18, 0.23, 0.04), kittel, 0, 0.31, 0);
      teil(t.koerper, quader(0.34, 0.03, 0.24), F.holz, 0, 0.42, 0);
      teil(t.kopf, zylinder(0.27, 0.27, 0.02, 12), '#e2c06a', 0, 0.1, 0);
      teil(t.kopf, halbkugel(0.15, 10), '#e2c06a', 0, 0.1, 0);
      teil(t.kopf, halbkugel(0.176, 12), haar, 0, 0.0, -0.03);
      teil(t.arme[1]!, torus(0.07, 0.012), STAHL, 0.02, -0.4, 0.1, { ry: Math.PI / 2, metall: true });
    },
  };
};

// ---- Fahrzeuge ------------------------------------------------------------------------------------------

const FELLE = ['#8a5a3a', '#e8e2d2', '#4a3a30', '#c9b18a', '#5a4030'];

/** Streitwagen (Biga): zwei Pferde im Galopp, Räder drehen, der Umhang des Lenkers flattert */
function streitwagen(farbe: string, i: number) {
  const fell = FELLE[i % FELLE.length]!;
  return fahrzeugAus(
    (b) => {
      const s = 0.62;
      for (const q of [-1, 1]) ross(b, 0.34, q * 0.105, fell, { s, beine: false });
      for (const [k, bx] of [0.34 + 0.2 * s, 0.34 - 0.2 * s].entries())
        b.lebendig(bx, 0.42 * s, 0, (u) => beinpaar(u, 0.42 * s, [-0.15, -0.06, 0.06, 0.15], fell, 0.036), (obj, t) => void (obj.rotation.z = Math.sin(t * 13 + k * 2.2 + i) * 0.6));
      b.teil(quader(0.5, 0.022, 0.022), F.holzDunkel, 0.02, 0.24, 0);
      b.teil(quader(0.03, 0.03, 0.3), F.holzDunkel, 0.3, 0.36, 0);
      // Wagenkorb: vorn rund und hoch, hinten offen
      b.teil(quader(0.3, 0.03, 0.3), F.holz, -0.36, 0.2, 0);
      b.teil(zylinder(0.16, 0.16, 0.26, 10), farbe, -0.26, 0.34, 0, { sx: 0.6 });
      for (const q of [-1, 1]) b.teil(quader(0.24, 0.16, 0.02), farbe, -0.38, 0.29, q * 0.15);
      b.teil(torus(0.16, 0.014), F.gold, -0.26, 0.47, 0, { rx: Math.PI / 2, sx: 0.6, metall: true });
      b.teil(kugel(0.03, 6, 5), F.gold, -0.165, 0.36, 0, M);
      drehend(b, -0.38, 0.16, 0, (u) => speichenrad(u, 0.16, F.holzDunkel, [-0.185, 0.185], 3), { tempo: -9 });
      // Lenker mit Lorbeer, Zügel
      figuerchen(b, -0.36, 0.11, 0, { hemd: F.tuch, s: 0.6, ry: Math.PI / 2, kopf: 'kranz', beine: false, arm: 'vor' });
      for (const q of [-1, 1]) b.teil(quader(0.5, 0.008, 0.008), F.holzDunkel, -0.02, 0.44, q * 0.06, { rz: -0.1, ...K });
      wehend(b, -0.42, 0.52, 0, (u) => u.teil(quader(0.22, 0.2, 0.012), F.rot, -0.11, -0.06, 0), { achse: 'z', staerke: 0.35, tempo: 6 });
    },
    { tick: (obj, t) => (obj.position.y = Math.abs(Math.sin(t * 6.5 + i)) * 0.02) },
  );
}

/** Ochsenkarren: Scheibenräder, Ladung wechselt (Amphoren, Marmorblock, Getreidesäcke) */
function ochsenkarren(farbe: string, i: number) {
  return fahrzeugAus(
    (b) => {
      ross(b, 0.32, 0, i % 2 ? '#d8cdb8' : '#9a7a5a', { s: 0.78, art: 'ochse', lauf: 4.5 });
      b.teil(quader(0.03, 0.03, 0.3), F.holz, 0.5, 0.36, 0);
      for (const q of [-1, 1]) b.teil(quader(0.5, 0.025, 0.025), F.holzDunkel, 0.0, 0.26, q * 0.1);
      b.teil(quader(0.6, 0.05, 0.38), F.holz, -0.4, 0.26, 0);
      for (const q of [-1, 1]) {
        b.teil(quader(0.6, 0.03, 0.03), F.holzHell, -0.4, 0.42, q * 0.18);
        for (let k = 0; k < 4; k++) b.teil(quader(0.03, 0.14, 0.03), F.holzHell, -0.67 + k * 0.18, 0.35, q * 0.18);
      }
      b.teil(quader(0.6, 0.1, 0.02), farbe, -0.4, 0.3, 0.195);
      b.teil(quader(0.6, 0.1, 0.02), farbe, -0.4, 0.3, -0.195);
      drehend(b, -0.42, 0.17, 0, (u) => {
        for (const q of [-1, 1]) {
          u.teil(zylinder(0.17, 0.17, 0.04, 12), F.holzDunkel, 0, 0, q * 0.23, { rx: Math.PI / 2 });
          u.teil(quader(0.3, 0.035, 0.045), F.holzHell, 0, 0, q * 0.23);
          u.teil(quader(0.035, 0.3, 0.045), F.holzHell, 0, 0, q * 0.23);
        }
      }, { tempo: -3 });
      const ladung = i % 3;
      if (ladung === 0) {
        for (const [ax, az] of [[-0.58, 0.07], [-0.42, -0.07], [-0.26, 0.07], [-0.5, -0.08]] as const) amphore(b, ax, 0.28, az, 0.6);
      } else if (ladung === 1) {
        b.teil(quader(0.4, 0.24, 0.28), F.marmorHell, -0.42, 0.41, 0, { ry: 0.08 });
        b.teil(quader(0.42, 0.02, 0.03), F.holzHell, -0.42, 0.535, 0, K);
      } else {
        sack(b, -0.56, 0.28, 0.04, 0.75);
        sack(b, -0.36, 0.28, -0.05, 0.8);
        sack(b, -0.46, 0.42, 0, 0.7);
        b.teil(kegel(0.13, 0.2, 7), F.gold, -0.22, 0.38, 0.04, { flach: true });
      }
      figuerchen(b, -0.1, 0.19, 0, { hemd: farbe, s: 0.58, ry: Math.PI / 2, kopf: 'hut', beine: false });
    },
    { tick: (obj, t) => ((obj.position.y = Math.abs(Math.sin(t * 3 + i)) * 0.012), void (obj.rotation.x = Math.sin(t * 2.1 + i) * 0.012)) },
  );
}

/** Sänfte: vier Träger im Gleichschritt, Kabine mit Vorhängen in der Wagenfarbe, goldenes Dach */
function saenfte(farbe: string, i: number) {
  return fahrzeugAus(
    (b) => {
      const s = 0.6;
      for (const tx of [-0.46, 0.46]) for (const q of [-1, 1]) figuerchen(b, tx, 0, q * 0.17, { hemd: '#a8845a', s, ry: Math.PI / 2, kopf: 'haar', beine: false, arm: 'hoch' });
      // Beine: je Stange zwei Gruppen, gegenläufig
      for (const [k, tx] of [-0.46, 0.46].entries())
        for (const p of [-1, 1])
          b.lebendig(tx, 0.2 * s, 0, (u) => beinpaar(u, 0.2 * s, [-0.17 + p * 0.03, 0.17 + p * 0.03], F.haut, 0.045), (obj, t) => void (obj.rotation.z = Math.sin(t * 7 + k) * 0.5 * p));
      for (const q of [-1, 1]) {
        b.teil(quader(1.16, 0.03, 0.03), F.holzDunkel, 0, 0.44 * s + 0.06, q * 0.17);
        for (const tx of [-0.46, 0.46]) b.teil(quader(0.04, 0.12, 0.04), '#a8845a', tx, 0.44 * s + 0.01, q * 0.17);
      }
      // Kabine
      b.teil(quader(0.56, 0.05, 0.3), F.holz, 0, 0.34, 0);
      b.teil(quader(0.5, 0.07, 0.26), F.tuch, 0, 0.39, 0);
      for (const cx of [-0.26, 0.26]) for (const q of [-1, 1]) b.teil(quader(0.03, 0.36, 0.03), F.gold, cx, 0.54, q * 0.14, M);
      b.teil(tonne(0.17, 0.6, 8), F.gold, 0, 0.72, 0, { ry: Math.PI / 2, sy: 0.6, metall: true });
      for (const q of [-1, 1]) {
        b.teil(quader(0.2, 0.3, 0.012), farbe, -0.16, 0.56, q * 0.15);
        b.teil(quader(0.08, 0.3, 0.012), farbe, 0.21, 0.56, q * 0.15);
      }
      b.teil(quader(0.012, 0.3, 0.28), farbe, -0.27, 0.56, 0);
      // drinnen: jemand mit Lorbeer
      b.teil(kasten(0.14, 0.16, 0.14, 0.04), '#f6f1e4', 0.04, 0.5, 0);
      b.teil(kugel(0.06, 8, 6), F.haut, 0.05, 0.63, 0);
      b.teil(torus(0.055, 0.012), F.gold, 0.05, 0.66, 0, { rx: Math.PI / 2, metall: true });
    },
    { tick: (obj, t) => ((obj.position.y = Math.abs(Math.sin(t * 7 + i)) * 0.012), void (obj.rotation.x = Math.sin(t * 3.5 + i) * 0.02)) },
  );
}

/** Reitender Bote des Cursus publicus */
function bote(farbe: string, i: number) {
  return fahrzeugAus(
    (b) => {
      ross(b, 0, 0, FELLE[(i + 1) % FELLE.length]!, { s: 0.88, lauf: 12, sattel: farbe });
      b.teil(kasten(0.15, 0.2, 0.18, 0.05), farbe, 0, 0.72, 0);
      for (const q of [-1, 1]) b.teil(quader(0.06, 0.2, 0.06), F.haut, 0.03, 0.5, q * 0.13);
      b.teil(kugel(0.08, 8, 6), F.haut, 0.01, 0.9, 0);
      b.teil(halbkugel(0.088, 10), STAHL, 0.01, 0.91, 0, M);
      b.teil(kasten(0.16, 0.12, 0.05, 0.02), F.holz, -0.08, 0.6, 0.13);
      b.teil(zylinder(0.025, 0.025, 0.16, 6), F.tuch, -0.08, 0.68, 0.13, { rz: Math.PI / 2 });
      wehend(b, -0.07, 0.8, 0, (u) => u.teil(quader(0.26, 0.22, 0.012), F.rot, -0.13, -0.08, 0), { achse: 'z', staerke: 0.4, tempo: 7 });
    },
    { tick: (obj, t) => (obj.position.y = Math.abs(Math.sin(t * 6 + i)) * 0.03) },
  );
}

// ---- Umland ---------------------------------------------------------------------------------------------

function umland(k: UmlandKontext): Umland {
  const g = k.grenzen;
  const fein = !k.sparsam;
  const lichter: number[] = [];
  const licht = (x: number, y: number, z: number) => void lichter.push(x, y, z);
  const boden = (x: number, z: number) => Math.max(0, k.hoehe(x, z));
  const imSee = (x: number, z: number, r: number) => k.seen.some((s) => Math.hypot(x - s.x, z - s.z) < s.r + r);
  const objekte: THREE.Object3D[] = [];
  const ticks: ((t: number) => void)[] = [];

  // ---- Lage der Wahrzeichen ----
  const aqZ = g.minZ - 7.5;
  const aqX0 = g.minX - 21;
  const FELDW = 2.2;
  const aqN = Math.round((g.maxX + 21 - aqX0) / FELDW);
  const aqOben = 5.6;
  const kolKandidaten: [number, number][] = [
    [g.minX - 9, g.maxZ + 11],
    [g.maxX + 9, g.maxZ + 11],
    [g.maxX + 11, g.minZ - 18],
    [g.minX - 11, g.minZ - 18],
  ];
  const [kolX, kolZ] = kolKandidaten.find(([x, z]) => !imSee(x, z, 8) && !k.ausgaenge.some((a) => Math.hypot(a.x + a.dx * 9 - x, a.z + a.dz * 9 - z) < 8)) ?? kolKandidaten[0]!;
  // Tempel: der höchste freie Hügel in der Nähe
  let tempel: [number, number, number] = [g.maxX + 12, g.minZ - 1, -1];
  for (let x = g.minX - 20; x <= g.maxX + 20; x += 2)
    for (let z = g.minZ - 4; z <= g.maxZ + 16; z += 2) {
      const innen = x > g.minX - 9 && x < g.maxX + 9 && z > g.minZ - 9 && z < g.maxZ + 9;
      if (innen || imSee(x, z, 5) || Math.hypot(x - kolX, z - kolZ) < 13) continue;
      const h = k.hoehe(x, z) - Math.max(0, z - g.maxZ) * 0.12;
      if (h > tempel[2]) tempel = [x, z, h];
    }
  const [tX, tZ] = tempel;
  const tY = boden(tX, tZ);
  const weinX = Math.abs(kolX - (g.maxX + 9)) < 1 ? g.minX - 8 : g.maxX + 8;
  const weinZ = g.maxZ + 8;

  const u = umlandAus((b) => {
    // ---- Aquädukt: zwei Bogenreihen, oben die Rinne mit Wasser ----
    for (let i = 0; i < aqN; i++) {
      const x = aqX0 + (i + 0.5) * FELDW;
      const h = Math.min(boden(x - 1, aqZ), boden(x + 1, aqZ), boden(x, aqZ));
      const mitteY = 3.7;
      const H = Math.ceil((mitteY - h + 0.4) * 4) / 4;
      if (H >= 1.5) b.teil(bogenwand(FELDW, H, 1.5, Math.max(0.2, H - 1.35), 0.75), i % 2 ? F.travertin : F.marmorDunkel, x, mitteY - H, aqZ);
      else if (H > 0) b.teil(quader(FELDW, H, 0.75), F.travertin, x, mitteY - H / 2, aqZ);
      if (H >= 1.5) b.teil(quader(0.5, 0.1, 0.85), F.marmor, x - FELDW / 2, mitteY - 1.2, aqZ);
      b.teil(quader(FELDW, 0.12, 0.9), F.marmor, x, mitteY + 0.06, aqZ);
      if (fein) for (const q of [-1, 1]) b.teil(bogenwand(FELDW / 2, 1.3, 0.72, 0.55, 0.6), F.travertin, x + (q * FELDW) / 4, mitteY + 0.12, aqZ);
      else b.teil(bogenwand(FELDW, 1.3, 1.5, 0.3, 0.6), F.travertin, x, mitteY + 0.12, aqZ);
      b.teil(quader(FELDW, 0.1, 0.82), F.marmor, x, aqOben - 0.43, aqZ);
      for (const q of [-1, 1]) b.teil(quader(FELDW, 0.26, 0.14), F.travertin, x, aqOben - 0.25, aqZ + q * 0.3);
      b.teil(quader(FELDW, 0.04, 0.46), F.wasser, x, aqOben - 0.2, aqZ, { glanz: true, keinSchatten: true });
      if (i % 5 === 2 && H >= 1.5) licht(x, mitteY - H + 0.5, aqZ + 0.5);
    }
    // Nymphäum: hier stürzt das Wasser in ein Becken
    const nx = k.mitte.x;
    const ny = boden(nx, aqZ + 1.6);
    b.mit(nx, ny, aqZ + 0.9, 0, () => {
      b.teil(quader(3.2, 3.9, 0.8), F.marmor, 0, 1.95, 0);
      b.teil(bogenwand(3.2, 3.9, 1.3, 2.3, 0.3), F.marmorHell, 0, 0, 0.5);
      b.teil(quader(1.3, 3.0, 0.05), F.blau, 0, 1.5, 0.42);
      for (const q of [-1, 1]) {
        saeule(b, q * 1.15, 0.78, 3.0, { y0: 0, r: 0.14, art: 'korinthisch' });
        statue(b, q * 2.1, 0, 0.6, { s: 1.5, sockel: 0.5, pose: q < 0 ? 'kranz' : 'speer' });
      }
      gebaelk(b, 3.4, 1.4, 3.9, { z: 0.3, fries: F.blau, scheiben: true });
      tympanon(b, 3.4, 0.8, 4.2, 0.85, { relief: 'kranz', grund: F.blau });
      b.teil(quader(3.4, 0.06, 1.3), F.ziegel, 0, 4.24, 0.25, { name: 'dach' });
      b.teil(quader(4.4, 0.5, 2.2), F.marmor, 0, 0.25, 1.7);
      b.teil(quader(4.0, 0.04, 1.8), F.wasser, 0, 0.5, 1.7, { glanz: true });
      b.teil(quader(0.9, 2.9, 0.06), '#8fd0e8', 0, 1.95, 0.47, { transparent: 0.7, keinSchatten: true });
      b.teil(quader(0.8, 0.4, 0.5), F.marmorHell, 0, 3.3, 0.3);
      feuerschale(b, -2.0, 0.5, 2.6, 0.7, 2);
      feuerschale(b, 2.0, 0.5, 2.6, 0.7, 2);
    });
    licht(nx, ny + 2, aqZ + 1.8);

    // ---- Triumphbögen an den Ausgängen, dahinter die Via mit Zypressen und Meilensteinen ----
    for (const [ai, a] of k.ausgaenge.entries()) {
      const px = a.x + a.dx * 3.3;
      const pz = a.z + a.dz * 3.3;
      const ry = Math.atan2(a.dx, a.dz);
      b.mit(px, boden(px, pz), pz, ry, () => {
        b.teil(bogenwand(4.4, 3.5, 1.6, 1.75, 1.2), F.marmor, 0, 0, 0);
        b.teil(quader(4.46, 0.5, 1.26), F.travertin, -0, 0.25, 0, K);
        b.teil(quader(1.62, 0.52, 1.28), F.pflaster, 0, 0.0, 0, K);
        for (const q of [-1, 1]) {
          b.teil(quader(1.3, 0.5, 1.3), F.travertin, q * 1.5, 0.25, 0);
          for (const f of [-1, 1]) {
            for (const sx of [0.95, 2.05]) saeule(b, q * sx, f * 0.72, 2.6, { y0: 0.5, r: 0.11, art: 'korinthisch' });
            // Reliefs zwischen den Säulen
            b.teil(quader(0.7, 0.7, 0.04), F.marmorHell, q * 1.5, 2.3, f * 0.61);
            b.teil(kugel(0.2, 8, 6), F.gold, q * 1.5, 2.3, f * 0.63, { sz: 0.2, metall: true });
            b.teil(quader(0.6, 0.9, 0.04), F.marmorDunkel, q * 1.5, 1.2, f * 0.61);
          }
        }
        b.teil(torus(0.86, 0.07), F.marmorHell, 0, 1.75, 0.61, { sz: 0.6 });
        b.teil(torus(0.86, 0.07), F.marmorHell, 0, 1.75, -0.61, { sz: 0.6 });
        const y1 = gebaelk(b, 4.6, 1.7, 3.5, { fries: F.blau, scheiben: true });
        b.teil(quader(4.2, 1.0, 1.3), F.marmor, 0, y1 + 0.5, 0);
        b.teil(quader(4.4, 0.1, 1.5), F.marmorHell, 0, y1 + 1.05, 0);
        inschrift(b, 'SENATVS · POPVLVSQVE', 0, y1 + 0.5, 0.655, 0, 3.4, 0.5);
        inschrift(b, 'VICTORIA · AVGVSTA', 0, y1 + 0.5, -0.655, Math.PI, 3.4, 0.5);
        // goldene Quadriga
        const qy = y1 + 1.1;
        for (let p = 0; p < 4; p++) {
          const hx = -0.63 + p * 0.42;
          b.teil(kasten(0.2, 0.3, 0.6, 0.06), F.gold, hx, qy + 0.62, 0.3, M);
          b.teil(quader(0.12, 0.42, 0.14), F.gold, hx, qy + 0.92, 0.62, { rx: 0.6, metall: true });
          b.teil(quader(0.11, 0.14, 0.26), F.gold, hx, qy + 1.08, 0.82, M);
          for (const lz of [0.08, 0.52]) b.teil(quader(0.07, 0.5, 0.07), F.gold, hx, qy + 0.25, lz, { rx: lz > 0.3 ? -0.5 : 0, metall: true });
        }
        b.teil(quader(1.0, 0.34, 0.5), F.gold, 0, qy + 0.5, -0.3, M);
        b.teil(zylinder(0.3, 0.3, 0.08, 12), F.gold, -0.56, qy + 0.3, -0.3, { rz: Math.PI / 2, metall: true });
        b.teil(zylinder(0.3, 0.3, 0.08, 12), F.gold, 0.56, qy + 0.3, -0.3, { rz: Math.PI / 2, metall: true });
        b.teil(kegel(0.2, 0.75, 8), F.gold, 0, qy + 1.0, -0.3, M);
        b.teil(kugel(0.14, 8, 6), F.gold, 0, qy + 1.48, -0.3, M);
        b.teil(torus(0.2, 0.035), F.gold, 0.3, qy + 1.75, -0.3, M);
        for (const q of [-1, 1]) {
          banner(b, q * 1.5, 3.3, 0.74, 0, F.rot, 1.2, 0.5);
          feuerschale(b, q * 2.6, 0, 1.3, 1.1, 2.2);
        }
        if (fein) for (const q of [-1, 1]) figuerchen(b, q * 1.15, 0, 1.25, { hemd: F.rot, s: 1.5, kopf: 'helm', umhang: F.rot });
      });
      licht(px, boden(px, pz) + 1.4, pz);
      // Via: Pflaster, Zypressenpaare, Meilensteine
      const laenge = fein ? 9 : 6;
      for (let s = 0; s < laenge; s++) {
        const d = 4.6 + s * 1.3;
        const vx = a.x + a.dx * d;
        const vz = a.z + a.dz * d;
        if (imSee(vx, vz, 0.5)) break;
        const vy = boden(vx, vz);
        b.mit(vx, vy, vz, ry, () => {
          b.teil(quader(1.7, 0.1, 1.32), F.pflaster, 0, 0.02, 0, K);
          for (let p = 0; p < 4; p++) b.teil(quader(0.36 + ((p * 7 + s) % 3) * 0.06, 0.02, 0.4), p % 2 ? F.pflasterDunkel : '#b8b0a0', -0.6 + p * 0.4, 0.075, ((p + s) % 2 ? 0.25 : -0.3), K);
          if (s % 2 === 0) for (const q of [-1, 1]) zypresse(b, q * 1.5, 0, 0, 2.3 + ((s + ai) % 3) * 0.4);
          else if (s % 4 === 1) {
            b.teil(zylinder(0.12, 0.14, 0.7, 8), F.marmor, 1.2, 0.35, 0);
            b.teil(halbkugel(0.12, 8), F.marmorHell, 1.2, 0.7, 0);
          } else if (fein) statue(b, -1.3, 0, 0, { s: 1.1, sockel: 0.5, pose: 'redner', ry: Math.PI / 2 });
        });
      }
    }

    // ---- Kolosseum: drei Bogenreihen und Attika, zur Dorfseite hin abgebrochen ----
    {
      const R = 6.2;
      const n = fein ? 30 : 20;
      const bw = (TAU * R) / n;
      const ky = boden(kolX, kolZ);
      b.teil(zylinder(R + 0.5, R + 0.9, 3.2, 30), F.travertin, kolX, ky - 1.4, kolZ);
      b.teil(zylinder(2.9, 2.9, 0.1, 24), '#e0c890', kolX, ky + 0.28, kolZ);
      b.teil(trichter(R - 0.4, 2.9, 3.4, 30), F.marmorDunkel, kolX, ky + 1.95, kolZ, { doppelseitig: true });
      for (let r = 1; r < 5; r++) b.teil(torus(2.9 + r * 0.62, 0.05), F.marmorHell, kolX, ky + 0.25 + r * 0.68, kolZ, { rx: Math.PI / 2, keinSchatten: true });
      const zumDorf = Math.atan2(k.mitte.x - kolX, k.mitte.z - kolZ);
      for (let i = 0; i < n; i++) {
        const a = (i * TAU) / n;
        let da = Math.abs(a - zumDorf) % TAU;
        if (da > Math.PI) da = TAU - da;
        // zur Dorfseite niedriger (man sieht hinein), hinten volle Höhe
        const stufen = da < 0.5 ? 1 : da < 0.95 ? 2 : da < 1.45 ? 3 : 4;
        b.mit(kolX + Math.sin(a) * R, ky + 0.2, kolZ + Math.cos(a) * R, a, () => {
          for (let e = 0; e < Math.min(3, stufen); e++) {
            b.teil(bogenwand(bw + 0.03, 1.55, bw * 0.56, 0.75, 0.9), e === 1 ? F.marmor : F.travertin, 0, e * 1.6, 0);
            b.teil(quader(bw + 0.06, 0.1, 1.0), F.marmorHell, 0, e * 1.6 + 1.58, 0);
            b.teil(quader(0.16, 1.5, 0.12), F.marmorHell, bw / 2, e * 1.6 + 0.75, 0.47);
            b.teil(quader(bw * 0.54, 1.1, 0.06), F.dunkel, 0, e * 1.6 + 0.55, -0.3, K);
            if (e > 0 && fein && i % 2 === 0) statue(b, 0, e * 1.6 + 0.02, 0.2, { s: 0.9, sockel: 0.08, pose: i % 4 ? 'ruhig' : 'speer' });
          }
          if (stufen === 4) {
            b.teil(quader(bw + 0.03, 1.3, 0.7), F.travertin, 0, 4.8 + 0.65, -0.05);
            b.teil(quader(bw + 0.08, 0.1, 0.84), F.marmorHell, 0, 6.12, -0.05);
            b.teil(quader(0.34, 0.4, 0.04), F.dunkel, 0, 5.5, 0.31, K);
            b.teil(quader(0.14, 1.3, 0.1), F.marmorHell, bw / 2, 5.45, 0.33);
          }
        });
        if (stufen === 4 && i % 3 === 0) {
          const mx = kolX + Math.sin(a) * (R + 0.4);
          const mz = kolZ + Math.cos(a) * (R + 0.4);
          b.teil(zylinder(0.04, 0.05, 1.6, 5), F.holzDunkel, mx, ky + 6.9, mz);
          wehend(b, mx, ky + 7.5, mz, (w) => w.teil(quader(0.7, 0.34, 0.02), i % 2 ? F.rot : F.gold, 0.35, 0, 0), { achse: 'y', staerke: 0.4, tempo: 2 + (i % 3) * 0.3 });
        }
        if (i % 4 === 0) licht(kolX + Math.sin(a) * (R + 0.2), ky + 1.0, kolZ + Math.cos(a) * (R + 0.2));
      }
      // Kaiserloge mit Purpur, Kämpfer in der Arena
      b.mit(kolX, ky, kolZ, zumDorf + Math.PI, () => {
        b.teil(quader(1.6, 0.2, 1.0), F.marmorHell, 0, 2.3, 4.0);
        for (const q of [-1, 1]) saeule(b, q * 0.7, 4.4, 1.4, { y0: 2.4, r: 0.07 });
        b.teil(quader(1.7, 0.1, 1.1), F.purpur, 0, 3.9, 4.1, { name: 'dach2' });
        banner(b, 0, 2.3, 3.48, Math.PI, F.purpur, 1.0, 0.6);
      });
      figuerchen(b, kolX - 0.6, ky + 0.33, kolZ, { hemd: F.pompeji, s: 1.3, ry: Math.PI / 2, kopf: 'helm', arm: 'vor' });
      figuerchen(b, kolX + 0.6, ky + 0.33, kolZ + 0.2, { hemd: F.blau, s: 1.3, ry: -Math.PI / 2, kopf: 'helm', arm: 'vor' });
      licht(kolX, ky + 1.2, kolZ);
    }

    // ---- Tempel auf dem Hügel ----
    {
      const ry = Math.atan2(k.mitte.x - tX, k.mitte.z - tZ);
      b.teil(zylinder(5.2, 6.4, 2.4, 20), '#c9b88a', tX, tY - 0.9, tZ, { flach: true });
      b.mit(tX, tY + 0.3, tZ, ry, () => {
        const W = 4.0;
        const L = 6.4;
        b.teil(quader(W + 0.5, 0.9, L + 0.5), F.travertin, 0, 0.45, 0);
        b.teil(quader(W + 0.6, 0.1, L + 0.6), F.marmorHell, 0, 0.9, 0);
        const P = 0.95;
        for (let s = 0; s < 6; s++) b.teil(quader(W - 0.6, 0.16, 0.3), F.marmor, 0, P - 0.08 - s * 0.16, L / 2 + 0.38 + s * 0.28);
        for (const q of [-1, 1]) {
          b.teil(quader(0.5, 0.95, 1.9), F.travertin, q * (W / 2 - 0.05), 0.47, L / 2 + 1.1);
          feuerschale(b, q * (W / 2 - 0.05), 0.95, L / 2 + 1.6, 0.9, 2.4);
        }
        b.teil(quader(W - 1.3, 2.9, L - 2.2), F.marmorHell, 0, P + 1.45, -0.5);
        b.teil(quader(W - 1.28, 0.9, L - 2.18), F.pompeji, 0, P + 0.45, -0.5);
        tor(b, 0, L / 2 - 1.59, 0, { w: 0.9, h: 2.0, y0: P, bogen: false, riegel: true });
        const nx = 6;
        const nz = fein ? 9 : 6;
        for (let i = 0; i < nx; i++) for (const q of [-1, 1]) saeule(b, -W / 2 + 0.3 + (i * (W - 0.6)) / (nx - 1), q * (L / 2 - 0.3), 2.9, { y0: P, r: 0.16, art: 'korinthisch' });
        for (let i = 1; i < nz - 1; i++) for (const q of [-1, 1]) saeule(b, q * (W / 2 - 0.3), -L / 2 + 0.3 + (i * (L - 0.6)) / (nz - 1), 2.9, { y0: P, r: 0.16, art: 'korinthisch' });
        const y1 = gebaelk(b, W + 0.2, L + 0.2, P + 2.9, { fries: F.blau, scheiben: true });
        ziegeldach(b, L + 0.2, W + 0.2, 1.0, y1, { quer: true, ueber: 0.2 });
        tympanon(b, W + 0.2, 1.0, y1, L / 2 + 0.1, { relief: 'figuren', grund: F.blau, akroter: true });
        tympanon(b, W + 0.2, 1.0, y1, -L / 2 - 0.1, { relief: 'adler', grund: F.blau, ry: Math.PI });
        // Altar davor
        b.teil(quader(1.0, 0.7, 0.7), F.marmorHell, 0, -0.0, L / 2 + 3.2);
        b.teil(quader(1.2, 0.1, 0.9), F.marmorDunkel, 0, 0.38, L / 2 + 3.2);
        flamme(b, 0, 0.42, L / 2 + 3.2, { s: 2.6, licht: 3 });
        statue(b, 0, P, L / 2 - 2.3, { s: 2.0, sockel: 0.3, farbe: F.gold, metall: true, pose: 'speer' });
      });
      licht(tX + Math.sin(ry) * 5, tY + 1.6, tZ + Math.cos(ry) * 5);
      licht(tX, tY + 3, tZ);
      // Prozessionsweg hinunter zum Dorf
      for (let s = 0; s < (fein ? 14 : 8); s++) {
        const d = 7.2 + s * 0.9;
        const sx = tX + Math.sin(ry) * d;
        const sz = tZ + Math.cos(ry) * d;
        if (sx > g.minX - 3 && sx < g.maxX + 3 && sz > g.minZ - 3 && sz < g.maxZ + 3) break;
        if (imSee(sx, sz, 0.3)) break;
        b.teil(quader(1.5, 0.3, 0.86), s % 2 ? F.travertin : F.marmor, sx, boden(sx, sz) - 0.06, sz, { ry });
        if (s % 3 === 1) for (const q of [-1, 1]) zypresse(b, sx + Math.cos(ry) * q * 1.2, boden(sx, sz), sz - Math.sin(ry) * q * 1.2, 2.0);
      }
      vogel(b, tX, tY + 7.5, tZ, 4.5, '#5a4030', { tempo: 0.35, s: 2.6 });
      vogel(b, tX, tY + 9, tZ, 6.5, '#4a3222', { tempo: -0.25, s: 3 });
    }

    // ---- Weinberg mit Kelterhaus ----
    if (!imSee(weinX, weinZ, 5)) {
      const reihen = fein ? 7 : 4;
      const stoecke = fein ? 10 : 6;
      for (let r = 0; r < reihen; r++)
        for (let s = 0; s < stoecke; s++) {
          const x = weinX - 4 + s * 0.85;
          const z = weinZ - 3 + r * 1.0;
          const y = boden(x, z);
          b.teil(quader(0.05, 0.8, 0.05), F.holzDunkel, x, y + 0.4, z);
          b.teil(ikosaeder(0.3, 0), (r + s) % 2 ? '#5f9048' : F.lorbeer, x, y + 0.72, z, { flach: true, sx: 1.4, sy: 0.7 });
          if ((r + s) % 2 === 0) b.teil(kugel(0.09, 5, 4), F.purpur, x + 0.12, y + 0.5, z + 0.18, { sy: 1.5 });
          if (s === 0) b.teil(quader(stoecke * 0.85, 0.03, 0.03), F.holz, x + (stoecke - 1) * 0.425, y + 0.8, z, K);
        }
      const hx = weinX + 5.3;
      const hz = weinZ - 1.5;
      const hy = boden(hx, hz);
      b.mit(hx, hy, hz, -0.3, () => {
        b.teil(quader(2.4, 1.5, 1.8), F.ocker, 0, 0.75, 0);
        b.teil(quader(2.42, 0.4, 1.82), F.pompeji, 0, 0.2, 0);
        ziegeldach(b, 2.4, 1.8, 0.6, 1.5, { wand: F.ocker });
        tor(b, 0, 0.91, 0, { w: 0.6, h: 1.0, y0: 0, farbe: F.holz });
        for (const [dx, dz] of [[-1.7, 0.5], [-1.9, -0.2], [-1.5, -0.6]] as const) {
          b.teil(kugel(0.36, 8, 6), F.ziegel, dx, 0.12, dz);
          b.teil(zylinder(0.2, 0.24, 0.1, 8), F.ziegelDunkel, dx, 0.45, dz);
        }
        // Kelter: Bottich mit Trauben
        b.teil(zylinder(0.55, 0.5, 0.5, 10), F.holz, 1.0, 0.25, 1.6);
        b.teil(zylinder(0.48, 0.48, 0.04, 10), F.purpur, 1.0, 0.5, 1.6);
        figuerchen(b, 1.0, 0.45, 1.6, { hemd: F.tuch, s: 1.2, kopf: 'hut', ry: 0.6 });
      });
      licht(hx, hy + 0.8, hz + 1);
      for (const [dx, dz] of [[-5, -4.2], [-5.4, 1.5], [3.2, 4.4], [5.2, 3.4]] as const) if (!imSee(weinX + dx, weinZ + dz, 1)) pinie(b, weinX + dx, boden(weinX + dx, weinZ + dz), weinZ + dz, 2.2, dx);
    }
  }, { objekte });

  // ---- Bewegtes: Wasserglitzern auf dem Aquädukt, Kaskade im Nymphäum ----
  const glanz = beweglich((b) => {
    for (let i = 0; i < aqN; i++) b.teil(quader(0.6, 0.012, 0.16), '#d8f3fb', (i + 0.3) * FELDW, 0, i % 2 ? 0.1 : -0.1, K);
  }, [aqX0, aqOben - 0.172, aqZ]);
  const ny = boden(k.mitte.x, aqZ + 1.6);
  const kaskade = beweglich((b) => {
    for (let i = 0; i < 6; i++) for (const q of [-1, 0, 1]) b.teil(quader(0.2, 0.26, 0.02), '#e4f7fd', q * 0.28 + (i % 2) * 0.06, 0.9 + i * 0.6, 0, K);
  }, [k.mitte.x, ny, aqZ + 0.9 + 0.51]);
  u.gruppe.add(glanz, kaskade);
  objekte.push(glanz, kaskade);
  ticks.push((t) => {
    glanz.position.x = aqX0 - ((t * 1.6) % FELDW);
    kaskade.position.y = ny - ((t * 2.6) % 0.6);
  });

  // ---- eine Kohorte marschiert auf der ersten Via hin und her ----
  const a0 = k.ausgaenge[0];
  if (a0) {
    const reihen = fein ? 4 : 2;
    const kohorte = beweglich((b) => {
      figuerchen(b, 0, 0, 0.9, { hemd: F.rot, s: 1.25, kopf: 'helm', umhang: F.rot });
      standarte(b, 0.3, 0, 0.9, 1.6, F.rot);
      for (let r = 0; r < reihen; r++)
        for (const q of [-1, 0, 1]) {
          figuerchen(b, q * 0.42, 0, -r * 0.55, { hemd: F.rot, s: 1.15, kopf: 'helm' });
          b.teil(quader(0.3, 0.45, 0.04), F.pompeji, q * 0.42 - 0.12, 0.38, -r * 0.55 + 0.1);
          b.teil(zylinder(0.01, 0.01, 1.0, 4), F.holzDunkel, q * 0.42 + 0.17, 0.7, -r * 0.55);
        }
    }, [a0.x, 0, a0.z]);
    u.gruppe.add(kohorte);
    objekte.push(kohorte);
    const weit = fein ? 14 : 10;
    ticks.push((t) => {
      const dauer = 30;
      const p = (t % dauer) / dauer;
      const hin = p < 0.5;
      const d = 5.5 + (hin ? p * 2 : 2 - p * 2) * (weit - 5.5);
      const x = a0.x + a0.dx * d;
      const z = a0.z + a0.dz * d;
      kohorte.position.set(x, boden(x, z) + 0.08 + Math.abs(Math.sin(t * 6)) * 0.035, z);
      kohorte.rotation.y = Math.atan2(a0.dx, a0.dz) + (hin ? 0 : Math.PI);
      kohorte.visible = !imSee(x, z, 0);
    });
  }

  // ---- ein Segelboot kreist auf dem ersten See ----
  const see = k.seen[0];
  if (see) {
    const boot = beweglich((b) => {
      b.teil(halbkugel(1, 10), F.holz, 0, 0.3, 0, { rx: Math.PI, sx: 1.2, sy: 0.4, sz: 0.4 });
      b.teil(zylinder(1, 1, 0.05, 10), F.pompeji, 0, 0.3, 0, { sx: 1.2, sz: 0.4 });
      b.teil(zylinder(0.03, 0.04, 1.6, 5), F.holzDunkel, 0.1, 1.1, 0);
      b.teil(quader(0.03, 1.0, 1.1), F.tuch, 0.16, 1.25, 0, { ry: 0.3 });
      b.teil(quader(0.035, 0.2, 1.1), F.rot, 0.165, 1.25, 0, { ry: 0.3 });
      figuerchen(b, -0.7, 0.3, 0, { hemd: F.blau, s: 0.9, ry: Math.PI / 2, kopf: 'hut', beine: false });
    }, [see.x, -0.12, see.z]);
    u.gruppe.add(boot);
    objekte.push(boot);
    ticks.push((t) => {
      const a = t * 0.12;
      boot.position.set(see.x + Math.cos(a) * see.r * 0.5, -0.14 + Math.sin(t * 1.3) * 0.03, see.z + Math.sin(a) * see.r * 0.5);
      boot.rotation.y = -a - Math.PI / 2;
      boot.rotation.x = Math.sin(t * 1.1) * 0.04;
    });
  }

  // ---- Lichter in der Nacht: Fackeln in den Bögen, Altarfeuer ----
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(lichter, 3));
  const tex = canvasTextur(64, 64, (c) => {
    const gr = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,225,160,1)');
    gr.addColorStop(0.35, 'rgba(255,170,70,0.55)');
    gr.addColorStop(1, 'rgba(255,140,40,0)');
    c.fillStyle = gr;
    c.fillRect(0, 0, 64, 64);
  });
  const mat = new THREE.PointsMaterial({ map: tex, size: 2.6, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false });
  const punkte = new THREE.Points(geo, mat);
  punkte.frustumCulled = false;
  punkte.visible = false;
  u.gruppe.add(punkte);
  let dunkelheit = 0;
  const alt = u.entsorgen;
  return {
    ...u,
    tick: (t: number) => {
      for (const f of ticks) f(t);
      if (dunkelheit > 0.05) mat.size = 2.6 + Math.sin(t * 7.3) * 0.2 + Math.sin(t * 13.1) * 0.12;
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

const mischen = (a: string, b: string, t: number) => `#${new THREE.Color(a).lerp(new THREE.Color(b), Math.min(1, Math.max(0, t))).getHexString()}`;
const WIESE: Record<Jahreszeit, string> = { fruehling: '#9ccb62', sommer: '#a6bd5e', herbst: '#b8ab5c', winter: '#a9b08c' };

const rom: DorfStil = {
  id: 'rom',
  gebaeude,
  deko,
  figur: { agent: legionaer, buergermeister: kaiser, bewohner },
  fahrzeug: (farbe, i) => (i % 4 === 0 ? streitwagen(farbe, i) : i % 4 === 1 ? ochsenkarren(farbe, i) : i % 4 === 2 ? saenfte(farbe, i) : i % 8 === 3 ? bote(farbe, i) : streitwagen(farbe, i)),
  fahrzeugFarben: [F.rot, F.purpur, F.blau, F.ocker, F.pompeji, '#3f7a5a', F.tuch, '#c9688a'],
  gelaende: {
    // mediterran: saftig im Tal, oben trockenes Ocker; im Winter nur ein Hauch Schnee auf den Höhen
    boden: (h, jz) => ({ farbe: mischen(WIESE[jz], jz === 'winter' ? '#c8c0a4' : '#d6bb80', (h - 1.0) / 4.5), ...(jz === 'winter' ? { schnee: Math.min(0.85, 0.3 + Math.max(0, h) * 0.12) } : {}) }),
    ufer: '#e0cfa0',
    see: '#3f9fc4',
    wasserFeld: { oben: '#4aa9c8', grund: '#2f7f9a', steine: [F.marmor, F.marmorDunkel], schilf: '#6a9a4a', seerosen: true },
    huegel: 1.1,
    wald: [
      // Zypresse
      {
        anteil: 0.36,
        teile: [
          { geo: () => new THREE.CylinderGeometry(0.05, 0.07, 0.3, 5), farben: ['#4a3222'], y: 0.15, flach: false },
          { geo: () => new THREE.SphereGeometry(0.24, 7, 6).scale(1, 4.2, 1), farben: ['#2e5b3c', '#356642', '#27503a'], y: 1.2 },
        ],
        groesse: [0.7, 1.25],
      },
      // Schirmpinie
      {
        anteil: 0.34,
        teile: [
          { geo: () => new THREE.CylinderGeometry(0.06, 0.1, 1.5, 6), farben: ['#7a5234', '#6a4a30'], y: 0.75, flach: false },
          { geo: () => new THREE.IcosahedronGeometry(0.75, 1).scale(1, 0.4, 1), farben: ['#4a7a3e', '#55853f', '#3f6f3a'], y: 1.7 },
          { geo: () => new THREE.IcosahedronGeometry(0.45, 0).scale(1, 0.45, 1).translate(0.4, 0, 0.25), farben: ['#55853f', '#4a7a3e'], y: 1.9 },
        ],
        groesse: [0.7, 1.2],
      },
      // Olivenbaum
      {
        anteil: 0.22,
        teile: [
          { geo: () => new THREE.CylinderGeometry(0.07, 0.13, 0.5, 5), farben: ['#6a5a48'], y: 0.25, flach: false },
          { geo: () => new THREE.IcosahedronGeometry(0.45, 1), farben: ['#8a9a6a', '#7f9060', '#96a678'], y: 0.85 },
          { geo: () => new THREE.IcosahedronGeometry(0.3, 0).translate(0.32, -0.08, 0.12), farben: ['#96a678', '#8a9a6a'], y: 0.85 },
        ],
        groesse: [0.6, 1],
      },
      // Lorbeer- und Oleanderbüsche
      {
        anteil: 0.08,
        teile: [
          { geo: () => new THREE.IcosahedronGeometry(0.4, 1).scale(1.2, 0.75, 1), farben: ['#4f7f3c', '#5f9048'], y: 0.27 },
          { geo: () => new THREE.IcosahedronGeometry(0.1, 0).translate(0.2, 0.25, 0.2), farben: ['#f29ab8', '#ffffff'], y: 0.3 },
        ],
        groesse: [0.6, 1],
      },
    ],
    waldDichte: 0.75,
    strasse: {
      belag: '#8f897c',
      markierung: null,
      zebra: '#d6cfbf',
      bordstein: '#c2baa8',
      // römisches Pflaster: große unregelmäßige Basaltplatten, zwei ausgefahrene Wagenrinnen
      extra: (b, f) => {
        const farben = ['#a39c8e', '#99927f', '#878072', '#aba596'];
        for (let i = 0; i < 9; i++) {
          const cx = -0.4 + (i % 3) * 0.4 + (f.rnd() - 0.5) * 0.08;
          const cz = -0.4 + Math.floor(i / 3) * 0.4 + (f.rnd() - 0.5) * 0.08;
          b.teil(zylinder(0.19 + f.rnd() * 0.04, 0.2, 0.012, 5 + (i % 3)), farben[Math.floor(f.rnd() * 4)]!, cx, 0.052, cz, { ry: f.rnd() * 3, keinSchatten: true, flach: true });
        }
        if (f.grad <= 2) for (const s of [-1, 1]) b.teil(quader(f.ow ? FELD : 0.05, 0.004, f.ow ? 0.05 : FELD), '#6f695d', f.ow ? 0 : s * 0.2, 0.0595, f.ow ? s * 0.2 : 0, { keinSchatten: true });
        if (f.rnd() < 0.1) b.teil(scheibe(0.08, 6), F.lorbeer, (f.rnd() - 0.5) * 0.9, 0.061, (f.rnd() - 0.5) * 0.9, { keinSchatten: true });
      },
    },
    blumen: ['#e8413c', '#f2c14e', '#b06ad8', '#ffffff', '#f29ab8'],
  },
  himmel: {
    tag: '#a9d8f2',
    abend: '#f5a878',
    nacht: '#101a38',
    licht: { obenTag: '#e6f2ff', obenNacht: '#4a5c94', bodenTag: '#a89a5a', bodenNacht: '#1e2218', sonne: '#fff1cf', mond: '#a9b8ff' },
    sterne: 'nachts',
    wolken: '#fff8ec',
    voegel: '#3a3a44',
    sicht: 1.1,
    fensterLicht: '#ffb85a',
    glas: '#8fbfc0',
    rauch: '#e8e2d6',
  },
  umland,
  wetter: 'normal',
  jahreszeiten: true,
};
export default rom;
