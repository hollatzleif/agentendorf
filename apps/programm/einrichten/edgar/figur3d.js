// E299: Edgar als 3D-Figur. Reines JavaScript, three.js unverändert aus ./vendor (MIT).
// Die Figur ist aus Grundformen gebaut; jede Bewegung läuft über gedämpfte Federn (kein Ruck, kein Überschwingen),
// Arme über eine kleine Zwei-Knochen-Rechnung (Hand-Ziel → Schulter + Ellbogen). Gezeichnet wird nur so oft wie nötig:
// in Ruhe jedes zweite Bild, im Schlaf jedes vierte, bei verstecktem Fenster gar nicht.
import * as T from './vendor/three.module.min.js';

const TAU = Math.PI * 2;
const klemme = (x, a, b) => Math.min(b, Math.max(a, x));
const mische = (a, b, t) => a + (b - a) * t;
const weich = (t) => t * t * (3 - 2 * t);

// ---------------------------------------------------------------- Federn

/** kritisch gedämpfte Feder für eine Zahl */
class Feder {
  constructor(wert = 0, k = 90) { this.x = wert; this.ziel = wert; this.v = 0; this.k = k; }
  schritt(dt) {
    const c = 2 * Math.sqrt(this.k);
    this.v = this.v * Math.max(0, 1 - c * dt) + this.k * (this.ziel - this.x) * dt;
    this.x += this.v * dt;
    return this.x;
  }
  sofort(w) { this.x = this.ziel = w; this.v = 0; }
}

const _q1 = new T.Quaternion();
const _q2 = new T.Quaternion();
const _v1 = new T.Vector3();
/** kritisch gedämpfte Feder für eine Drehung (Winkelgeschwindigkeit als Vektor) */
class DrehFeder {
  constructor(k = 70) { this.q = new T.Quaternion(); this.ziel = new T.Quaternion(); this.w = new T.Vector3(); this.k = k; }
  schritt(dt) {
    _q1.copy(this.q).invert().premultiply(this.ziel); // ziel · q⁻¹
    if (_q1.w < 0) _q1.set(-_q1.x, -_q1.y, -_q1.z, -_q1.w);
    const s = Math.hypot(_q1.x, _q1.y, _q1.z);
    _v1.set(_q1.x, _q1.y, _q1.z).multiplyScalar(s > 1e-6 ? (2 * Math.atan2(s, _q1.w)) / s : 2);
    const c = 2 * Math.sqrt(this.k);
    this.w.multiplyScalar(Math.max(0, 1 - c * dt)).addScaledVector(_v1, this.k * dt);
    const l = this.w.length();
    if (l > 1e-6) {
      _q2.setFromAxisAngle(_v1.copy(this.w).divideScalar(l), l * dt);
      this.q.premultiply(_q2).normalize();
    }
    return this.q;
  }
}

// ---------------------------------------------------------------- Maße (Einheit ≈ halber Meter; Figur 2,3 hoch)

const M = {
  becken: 0.62, // Hüfthöhe
  schulterY: 0.62, schulterX: 0.365, // über dem Becken
  hals: 0.86, kopfMitte: 0.39, kopfR: 0.46,
  oberarm: 0.3, unterarm: 0.31,
  hueftX: 0.16, oberschenkel: 0.28, unterschenkel: 0.27, fussHoehe: 0.07,
};
/** Schonung: Stufen der Zeichenqualität (Anteil der Bildpunkte, weicher Schatten der Sonne) */
const STUFEN = [
  { punkte: 1, schatten: true },
  { punkte: 0.75, schatten: true },
  { punkte: 0.75, schatten: false },
  { punkte: 0.5, schatten: false },
];

/** so viele leichte Bilder in Folge, bis die Schonung eine Stufe schöner versucht */
const GEDULD = 900;

const FARBEN = {
  haut: 0xf3c7a2, haar: 0x3a2a20, pulli: 0x0a7aff, pulliHell: 0x6db4ff, hose: 0xb7a17d, schuh: 0xf5f5f7, sohle: 0xd2d2d7,
  brille: 0x1d1d1f, auge: 0x1a1210, mund: 0x5e2a22, wange: 0xff8f7a, tablet: 0xc7c7cc, schirm: 0x64b5ff, schirmSteuer: 0xff5a4f,
};

function stoff(farbe, glanz) {
  return new T.MeshPhysicalMaterial({ color: farbe, roughness: 0.82, sheen: 1, sheenRoughness: 0.55, sheenColor: glanz ?? farbe });
}

/** z auf der Kopfoberfläche (Ellipsoid) an der Stelle x/y – so sitzen Augen, Brauen und Mund immer auf der Haut */
const KOPF_MASS = [1, 0.96, 0.94];
function aufKopf(x, y) {
  const r = M.kopfR;
  const rest = 1 - (x / (r * KOPF_MASS[0])) ** 2 - (y / (r * KOPF_MASS[1])) ** 2;
  return Math.sqrt(Math.max(0, rest)) * r * KOPF_MASS[2];
}

// ---------------------------------------------------------------- Figur bauen

function figurBauen() {
  const mat = {
    haut: new T.MeshPhysicalMaterial({ color: FARBEN.haut, roughness: 0.58, sheen: 0.6, sheenRoughness: 0.45, sheenColor: 0xffb89a }),
    haar: new T.MeshStandardMaterial({ color: FARBEN.haar, roughness: 0.48 }),
    pulli: stoff(FARBEN.pulli, FARBEN.pulliHell),
    hose: stoff(FARBEN.hose, 0xe2d2b4),
    schuh: new T.MeshStandardMaterial({ color: FARBEN.schuh, roughness: 0.42 }),
    sohle: new T.MeshStandardMaterial({ color: FARBEN.sohle, roughness: 0.7 }),
    brille: new T.MeshPhysicalMaterial({ color: FARBEN.brille, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.2 }),
    glas: new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, transparent: true, opacity: 0.1, depthWrite: false }),
    auge: new T.MeshPhysicalMaterial({ color: FARBEN.auge, roughness: 0.12, clearcoat: 1 }),
    licht: new T.MeshBasicMaterial({ color: 0xffffff }),
    mund: new T.MeshStandardMaterial({ color: FARBEN.mund, roughness: 0.6 }),
    wange: new T.MeshBasicMaterial({ color: FARBEN.wange, transparent: true, opacity: 0.3, depthWrite: false }),
    tablet: new T.MeshStandardMaterial({ color: FARBEN.tablet, roughness: 0.32, metalness: 0.85 }),
    schirm: new T.MeshStandardMaterial({ color: 0x0b0b0d, roughness: 0.2, emissive: FARBEN.schirm, emissiveIntensity: 0.9 }),
  };
  const netz = (geo, m, schatten = true) => {
    const n = new T.Mesh(geo, m);
    n.castShadow = schatten;
    return n;
  };
  const kugel = (r, m, seg = 28) => netz(new T.SphereGeometry(r, seg, Math.round(seg * 0.7)), m);
  const pille = (r, l, m) => netz(new T.CapsuleGeometry(r, l, 8, 20), m);
  const stab = (a, b, r, m) => {
    const s = netz(new T.CylinderGeometry(r, r, a.distanceTo(b), 8), m, false);
    s.position.copy(a).add(b).multiplyScalar(0.5);
    s.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    return s;
  };
  const gruppe = (eltern, x = 0, y = 0, z = 0) => { const g = new T.Group(); g.position.set(x, y, z); eltern?.add(g); return g; };

  const wurzel = new T.Group(); // steht auf dem Boden, dreht sich (Gier), bewegt sich in x
  const koerper = gruppe(wurzel); // Stauchen/Strecken um den Boden
  const becken = gruppe(koerper, 0, M.becken, 0);

  // Becken + Rumpf
  const hueftteil = kugel(0.3, mat.hose, 32);
  hueftteil.scale.set(0.94, 0.42, 0.8);
  hueftteil.position.y = 0.0;
  becken.add(hueftteil);
  const rumpf = gruppe(becken, 0, 0.02, 0);
  const pulli = pille(0.33, 0.3, mat.pulli);
  pulli.geometry = new T.CapsuleGeometry(0.33, 0.3, 12, 36);
  pulli.scale.set(1, 1, 0.84);
  pulli.position.y = 0.4;
  rumpf.add(pulli);
  const saum = netz(new T.TorusGeometry(0.292, 0.045, 12, 40), mat.pulli);
  saum.rotation.x = Math.PI / 2;
  saum.scale.set(1, 0.86, 1);
  saum.position.y = 0.1;
  rumpf.add(saum);
  const kragen = netz(new T.TorusGeometry(0.17, 0.045, 12, 32), mat.pulli);
  kragen.rotation.x = Math.PI / 2;
  kragen.position.y = 0.8;
  rumpf.add(kragen);

  // Kopf
  const halsG = gruppe(rumpf, 0, M.hals, 0);
  const kopf = gruppe(halsG, 0, M.kopfMitte, 0);
  const schaedel = kugel(M.kopfR, mat.haut, 48);
  schaedel.scale.set(...KOPF_MASS);
  kopf.add(schaedel);
  const hals = pille(0.11, 0.1, mat.haut);
  hals.position.y = -0.03;
  halsG.add(hals);
  for (const s of [-1, 1]) {
    const ohr = kugel(0.08, mat.haut, 16);
    ohr.scale.set(0.55, 1, 0.8);
    ohr.position.set(s * 0.455, -0.02, 0.0);
    kopf.add(ohr);
  }
  // Haare: Kappe (hinten tiefer) + Tolle vorn
  const kappe = netz(new T.SphereGeometry(M.kopfR * 1.045, 48, 24, 0, TAU, 0, 1.32), mat.haar);
  kappe.scale.set(1.0, 0.98, 0.97);
  kappe.rotation.x = -0.42;
  kappe.position.set(0, 0.012, -0.012);
  kopf.add(kappe);
  // Hinterkopf: Haare bis in den Nacken (sieht man bei der Drehung im Sprung und im Profil)
  const nacken = netz(new T.SphereGeometry(M.kopfR * 1.04, 32, 16, Math.PI + 0.42, Math.PI - 0.84, 1.1, 1.08), mat.haar);
  nacken.scale.set(KOPF_MASS[0] * 1.0, KOPF_MASS[1], KOPF_MASS[2] * 1.0);
  kopf.add(nacken);
  for (const [x, y, z, r, sx, sy, sz, rz] of [
    [0.1, 0.4, 0.23, 0.17, 1.5, 0.62, 1.0, -0.22],
    [-0.14, 0.4, 0.2, 0.16, 1.3, 0.6, 1.0, 0.3],
    [0.27, 0.33, 0.16, 0.13, 1.0, 0.75, 1.0, -0.7],
    [-0.3, 0.3, 0.12, 0.13, 0.9, 0.85, 1.0, 0.8],
    [0.02, 0.45, 0.08, 0.18, 1.5, 0.55, 1.2, 0],
  ]) {
    const t = kugel(r, mat.haar, 20);
    t.scale.set(sx, sy, sz);
    t.rotation.z = rz;
    t.position.set(x, y, z);
    kopf.add(t);
  }
  // Gesicht
  const augen = [];
  const brauen = [];
  for (const s of [-1, 1]) {
    const ax = s * 0.155;
    const ay = 0.035;
    const a = gruppe(kopf, ax, ay, aufKopf(ax, ay) - 0.012);
    const apfel = kugel(0.058, mat.auge, 20);
    apfel.scale.set(0.92, 1.22, 0.5);
    apfel.castShadow = false;
    a.add(apfel);
    const glanz = netz(new T.SphereGeometry(0.014, 8, 6), mat.licht, false);
    glanz.position.set(0.018, 0.03, 0.026);
    a.add(glanz);
    augen.push(a);
    const b = netz(new T.CapsuleGeometry(0.017, 0.092, 4, 10), mat.haar, false);
    b.rotation.z = Math.PI / 2;
    const bg = gruppe(kopf, ax, 0.2, aufKopf(ax, 0.2) + 0.004);
    bg.rotation.y = s * 0.3;
    bg.add(b);
    brauen.push(bg);
    const w = netz(new T.CircleGeometry(0.062, 20), mat.wange, false);
    const wx = s * 0.27;
    const wy = -0.115;
    w.position.set(wx, wy, aufKopf(wx, wy) + 0.004);
    w.lookAt(wx * 2.2, wy * 2.2, w.position.z * 2.2);
    w.renderOrder = 2;
    kopf.add(w);
  }
  const nase = kugel(0.042, mat.haut, 14);
  nase.position.set(0, -0.055, aufKopf(0, -0.055) + 0.012);
  nase.castShadow = false;
  kopf.add(nase);
  // Mund: Bogen (Lächeln … Strich … traurig) + offener Mund
  const mundG = gruppe(kopf, 0, -0.2, aufKopf(0, -0.2) + 0.002);
  mundG.rotation.x = 0.22;
  const BOGEN = Math.PI * 0.62;
  const laecheln = netz(new T.TorusGeometry(0.098, 0.016, 8, 28, BOGEN), mat.mund, false);
  laecheln.rotation.z = -Math.PI / 2 - BOGEN / 2;
  const laechelnG = gruppe(mundG);
  laechelnG.add(laecheln);
  const offen = kugel(0.05, mat.mund, 16);
  offen.castShadow = false;
  offen.scale.set(1.2, 0.01, 0.25);
  mundG.add(offen);
  // Brille
  const brille = gruppe(kopf, 0, 0.035, 0);
  for (const s of [-1, 1]) {
    const x = s * 0.155;
    const z = aufKopf(x, 0) + 0.035;
    const rand = netz(new T.TorusGeometry(0.115, 0.0115, 10, 44), mat.brille, false);
    rand.position.set(x, 0, z);
    rand.rotation.y = s * 0.16;
    brille.add(rand);
    const glas = netz(new T.CircleGeometry(0.108, 28), mat.glas, false);
    glas.position.copy(rand.position);
    glas.rotation.y = rand.rotation.y;
    glas.renderOrder = 3;
    brille.add(glas);
    brille.add(stab(new T.Vector3(x + s * 0.112, 0.01, z - 0.012), new T.Vector3(s * 0.452, 0.0, 0.03), 0.0085, mat.brille));
  }
  const steg = netz(new T.CylinderGeometry(0.009, 0.009, 0.085, 6), mat.brille, false);
  steg.rotation.z = Math.PI / 2;
  steg.position.set(0, 0.012, aufKopf(0, 0) + 0.045);
  brille.add(steg);

  // Arme (links/rechts wie am Bildschirm: rechts = +x)
  const arme = {};
  for (const [name, s] of [['L', -1], ['R', 1]]) {
    const schulter = gruppe(rumpf, s * M.schulterX, M.schulterY, 0);
    const kappeS = kugel(0.092, mat.pulli, 18);
    schulter.add(kappeS);
    const ober = pille(0.09, M.oberarm - 0.1, mat.pulli);
    ober.position.y = -M.oberarm / 2;
    schulter.add(ober);
    const ellbogen = gruppe(schulter, 0, -M.oberarm, 0);
    const gelenk = kugel(0.089, mat.pulli, 16);
    ellbogen.add(gelenk);
    const unter = pille(0.087, M.unterarm - 0.17, mat.pulli);
    unter.position.y = -(M.unterarm - 0.07) / 2;
    ellbogen.add(unter);
    const buendchen = netz(new T.TorusGeometry(0.07, 0.024, 8, 20), mat.pulli);
    buendchen.rotation.x = Math.PI / 2;
    buendchen.position.y = -(M.unterarm - 0.1);
    ellbogen.add(buendchen);
    const hand = kugel(0.098, mat.haut, 20);
    hand.scale.set(0.92, 1.05, 0.8);
    hand.position.y = -M.unterarm;
    ellbogen.add(hand);
    const daumen = kugel(0.036, mat.haut, 10);
    daumen.position.set(-s * 0.07, -M.unterarm + 0.02, 0.045);
    ellbogen.add(daumen);
    arme[name] = { s, schulter, ellbogen, hand, feder: new DrehFeder(75), beuge: new Feder(0.2, 90), ziel: { q: new T.Quaternion(), beuge: 0.2 } };
  }

  // Beine
  const beine = {};
  for (const [name, s] of [['L', -1], ['R', 1]]) {
    const huefte = gruppe(becken, s * M.hueftX, -0.02, 0);
    const ober = pille(0.118, M.oberschenkel - 0.1, mat.hose);
    ober.position.y = -M.oberschenkel / 2;
    huefte.add(ober);
    const knie = gruppe(huefte, 0, -M.oberschenkel, 0);
    const unter = pille(0.105, M.unterschenkel - 0.12, mat.hose);
    unter.position.y = -M.unterschenkel / 2 + 0.02;
    knie.add(unter);
    const fuss = gruppe(knie, 0, -M.unterschenkel, 0);
    const schuh = netz(new T.CapsuleGeometry(0.105, 0.15, 8, 20), mat.schuh);
    schuh.rotation.x = Math.PI / 2;
    schuh.scale.set(1.05, 1, 0.8);
    schuh.position.set(0, 0.03, 0.07);
    fuss.add(schuh);
    const sohle = netz(new T.CapsuleGeometry(0.108, 0.15, 6, 20), mat.sohle);
    sohle.rotation.x = Math.PI / 2;
    sohle.scale.set(1.06, 1, 0.3);
    sohle.position.set(0, -0.035, 0.07);
    fuss.add(sohle);
    beine[name] = { s, huefte, knie, fuss };
  }

  // Tablet (nur beim Arbeiten sichtbar)
  const tablet = gruppe(rumpf, -0.02, 0.36, 0.4);
  const tb = netz(new T.BoxGeometry(0.5, 0.02, 0.35), mat.tablet);
  tablet.add(tb);
  // der Schirm zeigt eine angedeutete Oberfläche (leuchtet in der Schirmfarbe: blau, am Steuer rot)
  mat.schirm.emissiveMap = schirmBild();
  const ts = netz(new T.BoxGeometry(0.46, 0.004, 0.31), mat.schirm, false);
  ts.position.y = 0.0115;
  tablet.add(ts);
  tablet.rotation.set(0.78, 0.0, 0.0);
  tablet.scale.setScalar(0.001);
  const schein = new T.PointLight(FARBEN.schirm, 0, 1.1, 2);
  schein.position.set(0, 0.3, 0.0);
  tablet.add(schein);

  return { wurzel, koerper, becken, rumpf, halsG, kopf, augen, brauen, brille, laechelnG, offen, arme, beine, tablet, tabletTeile: [tb, ts], schein, mat };
}

// ---------------------------------------------------------------- Arme: Hand-Ziel → Schulter + Ellbogen

const _t = new T.Vector3();
const _u = new T.Vector3();
const _n = new T.Vector3();
const _f = new T.Vector3();
const _x = new T.Vector3();
const _y = new T.Vector3();
const _z = new T.Vector3();
const _m = new T.Matrix4();
const _e = new T.Euler();

/** Hand an einen Punkt (im Raum des Rumpfs) – pol = wohin der Ellbogen zeigt */
/** kleine Oberfläche für das Tablet: Kopfzeile, ein paar Zeilen, eine Kachel – nur Helligkeiten, die Farbe kommt vom Leuchten */
function schirmBild() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 172;
  const g = c.getContext('2d');
  g.fillStyle = '#6a6a6a';
  g.fillRect(0, 0, 256, 172);
  const feld = (x, y, b, h, r, farbe) => { g.fillStyle = farbe; g.beginPath(); g.roundRect(x, y, b, h, r); g.fill(); };
  feld(14, 12, 84, 13, 6, '#ffffff');
  feld(214, 11, 28, 15, 7, '#d0d0d0');
  feld(14, 38, 108, 58, 10, '#a8a8a8');
  feld(24, 48, 54, 8, 4, '#ffffff');
  feld(24, 62, 82, 6, 3, '#dcdcdc');
  feld(24, 74, 64, 6, 3, '#dcdcdc');
  feld(134, 38, 108, 58, 10, '#a8a8a8');
  for (let i = 0; i < 5; i++) feld(146 + i * 18, 86 - [18, 30, 22, 38, 28][i], 10, [18, 30, 22, 38, 28][i], 3, '#ffffff');
  for (let i = 0; i < 3; i++) { feld(14, 108 + i * 19, 12, 12, 6, '#ffffff'); feld(34, 111 + i * 19, [150, 110, 176][i], 6, 3, '#d4d4d4'); }
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function armZuPunkt(arm, hx, hy, hz, px, py, pz) {
  const a = M.oberarm;
  const b = M.unterarm;
  _t.set(hx - arm.s * M.schulterX, hy - M.schulterY, hz);
  const d = klemme(_t.length(), Math.abs(a - b) + 0.02, a + b - 0.004);
  _t.normalize();
  const beuge = Math.PI - Math.acos(klemme((a * a + b * b - d * d) / (2 * a * b), -1, 1));
  const alpha = Math.acos(klemme((a * a + d * d - b * b) / (2 * a * d), -1, 1));
  _n.set(px, py, pz);
  _n.addScaledVector(_t, -_n.dot(_t));
  if (_n.lengthSq() < 1e-6) _n.set(arm.s, 0, 0).addScaledVector(_t, -arm.s * _t.x);
  _n.normalize();
  _u.copy(_t).multiplyScalar(Math.cos(alpha)).addScaledVector(_n, Math.sin(alpha)); // Richtung Oberarm
  _f.copy(_t).multiplyScalar(d).addScaledVector(_u, -a).normalize(); // Richtung Unterarm
  _y.copy(_u).negate();
  _z.copy(_f).addScaledVector(_u, -_f.dot(_u));
  if (_z.lengthSq() < 1e-6) _z.copy(_n).negate();
  _z.normalize();
  _x.crossVectors(_y, _z).normalize();
  arm.ziel.q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
  arm.ziel.beuge = beuge;
}

/** Arm über Winkel: vor (nach vorn), seit (seitlich hoch), dreh (Unterarm nach innen), beuge (Ellbogen) */
function armWinkel(arm, vor, seit, dreh, beuge) {
  arm.ziel.q.setFromEuler(_e.set(-vor, -dreh * arm.s, seit * arm.s, 'ZXY'));
  arm.ziel.beuge = beuge;
}

// ---------------------------------------------------------------- Start

const KANAELE = {
  // name: [Anfang, Steifigkeit]
  gier: [0, 26], hoehe: [0, 110], stauch: [1, 160],
  rumpfX: [0, 60], rumpfY: [0, 50], rumpfZ: [0, 50], beckenX: [0, 40],
  kopfX: [0, 70], kopfY: [0, 70], kopfZ: [0, 60],
  hueL: [0, 120], hueR: [0, 120], knieL: [0, 140], knieR: [0, 140], fussL: [0, 120], fussR: [0, 120], spreiz: [0.03, 60],
  lid: [1, 420], brauL: [0, 120], brauR: [0, 120], brauWinkel: [0, 100], laecheln: [0.55, 80], mundAuf: [0, 160],
  augeX: [0, 200], augeY: [0, 200], tablet: [0, 120], atem: [0, 30],
};

/**
 * Startet die Figur auf einer Leinwand. Wirft, wenn WebGL fehlt (dann bleibt die flache Figur).
 * opt.ort({x, y, breite}) meldet je Bild die Stelle über dem Kopf (für die Sprechblase).
 */
export function figurStarten(leinwand, opt = {}) {
  const renderer = new T.WebGLRenderer({ canvas: leinwand, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.VSMShadowMap;

  const szene = new T.Scene();
  const kamera = new T.PerspectiveCamera(30, 1, 0.5, 40);

  // Umgebung für weiche Spiegelungen: ein paar Leuchtflächen in einem grauen Raum
  function umgebungBauen() {
    const raum = new T.Scene();
    raum.add(new T.Mesh(new T.SphereGeometry(12, 16, 12), new T.MeshBasicMaterial({ color: 0x8a8d96, side: T.BackSide })));
    const flaeche = (x, y, z, b, h, staerke) => {
      const m = new T.Mesh(new T.PlaneGeometry(b, h), new T.MeshBasicMaterial({ color: new T.Color(staerke, staerke, staerke), side: T.DoubleSide }));
      m.position.set(x, y, z);
      m.lookAt(0, 1, 0);
      raum.add(m);
    };
    flaeche(4, 7, 5, 7, 5, 6);
    flaeche(-6, 4, 3, 5, 6, 2.2);
    flaeche(0, 5, -7, 9, 4, 1.6);
    const pm = new T.PMREMGenerator(renderer);
    const alt = szene.environment;
    szene.environment = pm.fromScene(raum, 0.035).texture;
    pm.dispose();
    alt?.dispose();
    raum.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  }
  umgebungBauen();
  szene.environmentIntensity = 0.55;

  const himmel = new T.HemisphereLight(0xffffff, 0x8890a8, 0.55);
  szene.add(himmel);
  const sonne = new T.DirectionalLight(0xfff4e8, 2.1);
  sonne.position.set(1.5, 6.2, 3.6);
  sonne.castShadow = true;
  sonne.shadow.mapSize.set(1024, 1024);
  sonne.shadow.radius = 9;
  sonne.shadow.blurSamples = 16;
  sonne.shadow.bias = -0.0004;
  Object.assign(sonne.shadow.camera, { left: -3.2, right: 3.2, top: 3.4, bottom: -1, near: 1, far: 14 });
  szene.add(sonne, sonne.target);
  const kante = new T.DirectionalLight(0x9cc8ff, 1.1);
  kante.position.set(-3.5, 2.6, -3.5);
  szene.add(kante);

  // Boden: nur der Schatten ist sichtbar
  const bodenMat = new T.ShadowMaterial({ opacity: 0.2 });
  const boden = new T.Mesh(new T.PlaneGeometry(30, 14), bodenMat);
  boden.rotation.x = -Math.PI / 2;
  boden.receiveShadow = true;
  szene.add(boden);
  // weicher Fleck direkt unter den Füßen
  const fleckBild = document.createElement('canvas');
  fleckBild.width = fleckBild.height = 128;
  {
    const c = fleckBild.getContext('2d');
    const g = c.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, 'rgba(0,0,0,0.55)');
    g.addColorStop(0.6, 'rgba(0,0,0,0.16)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  }
  const fleckMat = new T.MeshBasicMaterial({ map: new T.CanvasTexture(fleckBild), transparent: true, depthWrite: false, opacity: 0.6 });
  const fleck = new T.Mesh(new T.PlaneGeometry(1.5, 0.9), fleckMat);
  fleck.rotation.x = -Math.PI / 2;
  fleck.position.y = 0.004;
  szene.add(fleck);

  const F = figurBauen();
  szene.add(F.wurzel);

  const K = {};
  for (const [name, [wert, k]] of Object.entries(KANAELE)) K[name] = new Feder(wert, k);
  const Z = {}; // Ziele je Bild
  const setze = (name, wert) => { Z[name] = wert; };

  // ---------- Zustand
  const S = {
    zustand: 'bereit', seit: 0, t: 0,
    x: 0, v: 0, xZiel: 0, schritt: 0, bereich: 1,
    blickX: 0, blickY: 0, blickBis: 0, interesse: null,
    blinzelnAb: 1.5, blinzeln: -1,
    aktion: null, // { name, t, dauer }
    naechsteIdee: 5, naechsterWeg: 4,
    steuer: false, spricht: 0, ruhig: matchMedia('(prefers-reduced-motion: reduce)').matches,
    lage: 'quer', hell: false, sichtbar: !document.hidden, bildNr: 0, laeuft: true,
    breite: 1, hoehe: 1, sichtH: 3.6, randOben: 0, randUnten: 0,
    stufe: 0, kosten: 0, gemessen: 0, freiBis: 0, aufwaermen: 4, gut: 0, teuer: 0, geduld: GEDULD, versuch: false, fest: false,
    dichte: 0, verloren: false,
  };
  const zufall = (a, b) => a + Math.random() * (b - a);

  function groesse(zwang = false) {
    const r = leinwand.getBoundingClientRect();
    const b = Math.max(1, Math.round(r.width));
    const h = Math.max(1, Math.round(r.height));
    const dichte = window.devicePixelRatio || 1;
    if (zwang !== true && b === S.breite && h === S.hoehe && dichte === S.dichte) return;
    S.breite = b;
    S.hoehe = h;
    S.dichte = dichte;
    renderer.setPixelRatio(Math.min(dichte, 2) * STUFEN[S.stufe].punkte);
    renderer.setSize(b, h, false);
    const seite = b / h;
    // schmale, hohe Spalte: er darf größer sein – ihm reichen gut zwei Schritte Breite
    const grund = Math.max(3.55, 2.1 / seite);
    // Uhr oben, Marken unten: er richtet sich im freien Streifen dazwischen ein. Wird der zu knapp, tritt er
    // ein Stück zurück (höchstens ein Fünftel kleiner – lieber berührt er die Uhr, als winzig zu werden).
    const frei = Math.max(1, h - S.randOben - S.randUnten);
    S.sichtH = Math.max(grund, Math.min((2.3 * h) / frei, grund * 1.2));
    const d = S.sichtH / (2 * Math.tan((kamera.fov * Math.PI) / 360));
    kamera.aspect = seite;
    kamera.position.set(0, 1.62, d);
    kamera.lookAt(0, 1.16, 0);
    const schub = Math.round(klemme((S.randOben - S.randUnten) / 2, -h * 0.08, h * 0.08));
    if (schub) kamera.setViewOffset(b, h, 0, -schub, b, h);
    else kamera.clearViewOffset();
    kamera.updateProjectionMatrix();
    S.bereich = Math.max(0, (S.sichtH * seite) / 2 - 0.85);
    S.xZiel = klemme(S.xZiel, -S.bereich, S.bereich);
    // die neue Größe hat die Leinwand geleert – gleich wieder füllen, sonst blitzt sie leer auf
    if (S.bildNr > 0 && !S.verloren) renderer.render(szene, kamera);
  }
  const beobachter = new ResizeObserver(() => groesse());
  beobachter.observe(leinwand);
  groesse();

  // ---------- Blick: folgt dem Zeiger, sonst dem, was gerade wichtig ist
  const _p = new T.Vector3();
  function kopfAmSchirm() {
    _p.set(0, M.becken + M.hals + M.kopfMitte + 0.02, 0);
    F.wurzel.localToWorld(_p);
    _p.project(kamera);
    const r = leinwand.getBoundingClientRect();
    return { x: r.left + ((_p.x + 1) / 2) * r.width, y: r.top + ((1 - _p.y) / 2) * r.height, r };
  }
  function blickAuf(clientX, clientY, dauer = 2.5) {
    const k = kopfAmSchirm();
    const mass = Math.max(160, k.r.height * 0.9);
    S.blickX = klemme((clientX - k.x) / mass, -1, 1);
    S.blickY = klemme((clientY - k.y) / mass, -1, 1);
    S.blickBis = S.t + dauer;
  }
  const beiZeiger = (e) => { if (S.zustand !== 'schlaeft') blickAuf(e.clientX, e.clientY, 3); };
  window.addEventListener('pointermove', beiZeiger, { passive: true });

  // ---------- Posen
  function armeHaengen(schwung = 0) {
    armWinkel(F.arme.L, 0.04 + schwung, 0.13, 0.35, 0.22);
    armWinkel(F.arme.R, 0.04 - schwung, 0.13, 0.35, 0.22);
  }

  function pose(dt) {
    const t = S.t;
    const z = S.zustand;
    const seit = t - S.seit;
    // Grundstellung
    setze('gier', 0); setze('hoehe', 0); setze('stauch', 1);
    setze('rumpfX', 0); setze('rumpfY', 0); setze('rumpfZ', Math.sin(t * 0.55) * 0.018); setze('beckenX', Math.sin(t * 0.55) * 0.012);
    setze('kopfX', 0); setze('kopfY', 0); setze('kopfZ', Math.sin(t * 0.4 + 1) * 0.015);
    setze('hueL', 0); setze('hueR', 0); setze('knieL', 0); setze('knieR', 0); setze('fussL', 0); setze('fussR', 0); setze('spreiz', 0.03);
    setze('brauL', 0); setze('brauR', 0); setze('brauWinkel', 0); setze('laecheln', 0.6); setze('mundAuf', 0);
    setze('augeX', 0); setze('augeY', 0); setze('tablet', 0); setze('lid', 1);
    setze('atem', Math.sin(t * (z === 'schlaeft' ? 1.0 : 1.9)));
    K.kopfX.k = KANAELE.kopfX[1];
    armeHaengen();
    let blickFrei = true; // darf der Kopf dem Zeiger folgen?
    let lidZu = false;

    // gehen
    const rest = S.xZiel - S.x;
    const geht = Math.abs(rest) > 0.02 && z !== 'schlaeft';
    if (geht) {
      const richtung = Math.sign(rest);
      const wunsch = richtung * Math.min(S.ruhig ? 0.5 : 0.95, Math.sqrt(2 * 1.6 * Math.abs(rest)) + 0.08);
      S.v += klemme(wunsch - S.v, -3.2 * dt, 3.2 * dt);
      S.x += S.v * dt;
      if ((S.xZiel - S.x) * richtung <= 0) { S.x = S.xZiel; S.v = 0; }
      S.schritt += Math.abs(S.v) * dt * (TAU / 1.02);
      const p = S.schritt;
      const kraft = klemme(Math.abs(S.v) / 0.6, 0, 1);
      setze('gier', richtung * 1.18 * klemme(Math.abs(rest) / 0.25, 0.35, 1));
      setze('hueL', Math.sin(p) * 0.55 * kraft); setze('hueR', -Math.sin(p) * 0.55 * kraft);
      setze('knieL', Math.max(0, Math.cos(p)) * 0.85 * kraft + 0.06); setze('knieR', Math.max(0, -Math.cos(p)) * 0.85 * kraft + 0.06);
      setze('fussL', -Math.sin(p) * 0.25 * kraft); setze('fussR', Math.sin(p) * 0.25 * kraft);
      setze('hoehe', (Math.abs(Math.cos(p)) - 0.6) * 0.045 * kraft);
      setze('rumpfX', 0.07 * kraft); setze('rumpfY', -Math.sin(p) * 0.1 * kraft); setze('rumpfZ', Math.cos(p) * 0.025 * kraft);
      setze('kopfY', Math.sin(p) * 0.06 * kraft - richtung * 0.45);
      armWinkel(F.arme.L, -Math.sin(p) * 0.6 * kraft, 0.1, 0.3, 0.35 + Math.max(0, -Math.sin(p)) * 0.35);
      armWinkel(F.arme.R, Math.sin(p) * 0.6 * kraft, 0.1, 0.3, 0.35 + Math.max(0, Math.sin(p)) * 0.35);
      blickFrei = false;
    } else {
      S.v = 0;
    }

    if (z === 'denkt' && !geht) {
      setze('gier', -0.22);
      setze('rumpfZ', 0.03 + Math.sin(t * 0.7) * 0.02); setze('rumpfX', -0.03);
      setze('kopfZ', 0.13 + Math.sin(t * 0.9) * 0.02); setze('kopfY', -0.2 + Math.sin(t * 0.45) * 0.12); setze('kopfX', -0.16);
      setze('augeX', -0.5 + Math.sin(t * 0.45) * 0.4); setze('augeY', 0.7);
      setze('brauL', 0.03); setze('brauR', -0.006); setze('laecheln', 0.12);
      armZuPunkt(F.arme.R, 0.13, 0.89 + Math.sin(t * 1.6) * 0.006, 0.37, 0.7, -0.7, 0.0);
      // linke Hand in die Hüfte (für „Arm unter den Ellbogen“ sind seine Arme zu kurz – die Hand steckte sonst im Bauch)
      armZuPunkt(F.arme.L, -0.3, 0.1, 0.1, -1, 0.15, -0.6);
      setze('hueL', -0.03); setze('spreiz', 0.05);
      blickFrei = false;
    } else if (z === 'arbeitet' && !geht) {
      setze('tablet', 1);
      setze('gier', 0.1);
      setze('rumpfX', 0.06); setze('kopfX', 0.3 + Math.sin(t * 0.8) * 0.02); setze('kopfY', Math.sin(t * 0.6) * 0.05);
      setze('augeY', -0.6); setze('laecheln', 0.3); setze('brauWinkel', -0.08);
      // linke Hand hält, rechte tippt (unregelmäßig, wie echtes Tippen)
      armZuPunkt(F.arme.L, -0.21, 0.3, 0.33, -0.9, -0.5, -0.2);
      const takt = t * 9.5;
      const tipp = Math.max(0, Math.sin(takt)) ** 3 * (0.6 + 0.4 * Math.sin(takt * 0.37 + 1));
      const wo = Math.sin(Math.floor(takt / TAU) * 2.4);
      armZuPunkt(F.arme.R, 0.07 + wo * 0.1, 0.43 - tipp * 0.045 + Math.abs(wo) * 0.02, 0.38 + Math.cos(Math.floor(takt / TAU) * 1.7) * 0.05, 0.9, -0.3, -0.3);
      // ab und zu kurz aufschauen
      if (seit % 7 > 6.2) { setze('kopfX', 0.05); setze('augeY', 0); setze('brauL', 0.02); setze('brauR', 0.02); }
      blickFrei = false;
    } else if (z === 'zeigt' && !geht) {
      const hoch = S.lage === 'hoch';
      setze('gier', hoch ? 0 : 0.42);
      setze('rumpfZ', hoch ? 0 : -0.06); setze('kopfZ', -0.08); setze('kopfY', hoch ? 0 : -0.25);
      setze('laecheln', 1); setze('mundAuf', 0.35); setze('brauL', 0.03); setze('brauR', 0.03);
      setze('hoehe', Math.abs(Math.sin(seit * 5)) * 0.03 * Math.exp(-seit * 0.9));
      if (hoch) armZuPunkt(F.arme.R, 0.5, 0.2 + Math.sin(t * 5) * 0.015, 0.5, 0.6, -0.6, -0.4);
      else armZuPunkt(F.arme.R, 1.1, 0.72 + Math.sin(t * 5) * 0.015, 0.12, 0, -1, -0.3);
      armZuPunkt(F.arme.L, -0.34, 0.06, 0.1, -1, 0, -0.5);
    } else if (z === 'fehler' && !geht) {
      setze('gier', -0.12);
      setze('kopfZ', -0.16); setze('kopfX', 0.08); setze('kopfY', 0.12 + Math.sin(t * 1.3) * 0.05);
      setze('rumpfZ', -0.04);
      setze('brauWinkel', 0.34); setze('brauL', 0.02); setze('brauR', 0.02); setze('laecheln', -0.45);
      setze('augeX', -0.35); setze('augeY', -0.2);
      armZuPunkt(F.arme.R, 0.4 + Math.sin(t * 11) * 0.014, 1.1 + Math.cos(t * 11) * 0.018, 0.2, 1, 0.1, -0.4);
      blickFrei = false;
    } else if (z === 'schlaeft') {
      // sitzt am Boden, Kopf sinkt, tiefer Atem
      const a = Math.sin(t * 1.0);
      setze('hoehe', -(M.becken - 0.3));
      setze('gier', -0.5);
      setze('hueL', 1.42); setze('hueR', 1.5); setze('knieL', 0.16); setze('knieR', 0.1); setze('fussL', -0.35); setze('fussR', -0.3); setze('spreiz', 0.14);
      setze('rumpfX', 0.2 + a * 0.02); setze('rumpfZ', 0.04);
      setze('kopfX', 0.52 + a * 0.035); setze('kopfZ', 0.16); setze('kopfY', 0.1);
      setze('laecheln', 0.25); setze('brauL', -0.01); setze('brauR', -0.01);
      armZuPunkt(F.arme.L, -0.2, 0.0, 0.3, -1, -0.2, -0.3);
      armZuPunkt(F.arme.R, 0.22, -0.02, 0.32, 1, -0.2, -0.3);
      lidZu = true;
      blickFrei = false;
    }

    // einmalige Aktionen (über der Pose)
    const a = S.aktion;
    if (a) {
      a.t += dt;
      const p = a.t / a.dauer;
      if (p >= 1) S.aktion = null;
      else if (a.name === 'winken') {
        setze('gier', 0); setze('kopfZ', 0.1); setze('laecheln', 1); setze('mundAuf', 0.3); setze('brauL', 0.035); setze('brauR', 0.035);
        const w = Math.sin(a.t * 13) * 0.13 * Math.sin(Math.PI * klemme(p * 1.15, 0, 1));
        armZuPunkt(F.arme.R, 0.66 + w, 1.0 + Math.abs(w) * 0.2, 0.12, 0.6, -1, 0.1);
        setze('hoehe', Math.sin(Math.PI * klemme(p * 4, 0, 1)) * 0.04);
        blickFrei = false; S.blickX = 0; S.blickY = 0;
      } else if (a.name === 'jubel') {
        // Anlauf (in die Knie) → Sprung mit Drehung → federnd landen
        const hock = p < 0.16 ? weich(p / 0.16) : 0;
        const luft = p >= 0.16 && p < 0.7 ? (p - 0.16) / 0.54 : -1;
        const lande = p >= 0.7 ? (p - 0.7) / 0.3 : -1;
        setze('laecheln', 1); setze('mundAuf', 0.55); setze('brauL', 0.04); setze('brauR', 0.04);
        if (luft < 0 && lande < 0) {
          setze('hoehe', -0.12 * hock); setze('stauch', 1 - 0.1 * hock); setze('knieL', 0.5 * hock); setze('knieR', 0.5 * hock); setze('hueL', 0.25 * hock); setze('hueR', 0.25 * hock);
          armWinkel(F.arme.L, -0.5 * hock, 0.2, 0.2, 0.5); armWinkel(F.arme.R, -0.5 * hock, 0.2, 0.2, 0.5);
        } else if (luft >= 0) {
          a.hoch = 4 * luft * (1 - luft) * (S.ruhig ? 0.1 : 0.52);
          setze('stauch', 1.06); setze('knieL', 0.25); setze('knieR', 0.4); setze('hueL', 0.12); setze('hueR', -0.1); setze('spreiz', 0.12);
          armZuPunkt(F.arme.L, -0.78, 1.08, 0.02, -0.4, -1, 0); armZuPunkt(F.arme.R, 0.78, 1.08, 0.02, 0.4, -1, 0);
          a.dreh = S.ruhig ? 0 : weich(luft) * TAU;
        } else {
          a.hoch = 0; a.dreh = 0;
          const ein = Math.sin(Math.PI * klemme(lande * 1.6, 0, 1));
          setze('hoehe', -0.09 * ein); setze('stauch', 1 - 0.08 * ein); setze('knieL', 0.4 * ein); setze('knieR', 0.4 * ein);
          armZuPunkt(F.arme.L, -0.62, 0.86, 0.1, -0.6, -1, 0); armZuPunkt(F.arme.R, 0.62, 0.86, 0.1, 0.6, -1, 0);
        }
        blickFrei = false; S.blickX = 0; S.blickY = 0;
      } else if (a.name === 'strecken') {
        const k = Math.sin(Math.PI * p) ** 0.6;
        setze('hoehe', 0.05 * k); setze('fussL', 0.35 * k); setze('fussR', 0.35 * k); setze('rumpfX', -0.08 * k); setze('kopfX', -0.2 * k);
        setze('mundAuf', 0.5 * k); setze('laecheln', 0.3);
        armZuPunkt(F.arme.L, mische(-0.4, -0.74, k), mische(0.1, 1.12, k), 0, -0.5, -1, 0.2);
        armZuPunkt(F.arme.R, mische(0.4, 0.74, k), mische(0.1, 1.12, k), 0, 0.5, -1, 0.2);
        lidZu = k > 0.4;
        blickFrei = false;
      } else if (a.name === 'umsehen') {
        setze('kopfY', Math.sin(p * TAU) * 0.55); setze('augeX', Math.sin(p * TAU) * 0.8); setze('kopfX', -0.04);
        blickFrei = false;
      } else if (a.name === 'wippen') {
        const k = Math.sin(Math.PI * p);
        setze('fussL', Math.sin(a.t * 5) * 0.22 * k); setze('fussR', Math.sin(a.t * 5) * 0.22 * k); setze('hoehe', Math.max(0, Math.sin(a.t * 5)) * 0.03 * k);
        armZuPunkt(F.arme.L, -0.2, 0.02, -0.2, -1, 0, 0.2); armZuPunkt(F.arme.R, 0.2, 0.02, -0.2, 1, 0, 0.2);
      } else if (a.name === 'brille') {
        // rückt die Brille zurecht: Hand an den Bügel, kleiner Ruck nach oben, Hand wieder weg
        const k = weich(klemme(Math.sin(Math.PI * p) * 1.7, 0, 1));
        const ruck = Math.sin(klemme((p - 0.38) / 0.24, 0, 1) * Math.PI);
        armZuPunkt(F.arme.R, mische(0.42, 0.37, k), mische(0.08, 1.16 + ruck * 0.02, k), mische(0.06, 0.31, k), 1, -0.25, -0.35);
        setze('kopfX', 0.07 * k); setze('kopfZ', -0.06 * k); setze('kopfY', 0.08 * k); setze('augeY', -0.3 * k); setze('laecheln', 0.4);
        a.brille = ruck * k;
        blickFrei = false;
      } else if (a.name === 'nicken') {
        // „verstanden“: zweimal kurz nicken, das zweite kleiner
        const k = Math.sin(p * TAU) ** 2 * (1 - p * 0.45);
        K.kopfX.k = 260; // der Kopf folgt hier schneller als sonst, sonst verschluckt die Feder das Nicken
        setze('kopfX', Z.kopfX + 0.46 * k); setze('rumpfX', Z.rumpfX + 0.04 * k); setze('brauL', 0.025 * k); setze('brauR', 0.025 * k); setze('laecheln', 0.85);
      } else if (a.name === 'stups') {
        const k = Math.sin(Math.PI * p);
        setze('hoehe', 0.14 * k); setze('stauch', 1 + 0.05 * k); setze('laecheln', 1); setze('brauL', 0.04); setze('brauR', 0.04);
      }
    }

    // sprechen: der Mund bewegt sich, solange die Antwort fließt
    if (S.spricht > t && z !== 'schlaeft') setze('mundAuf', Math.max(Z.mundAuf, 0.18 + 0.3 * Math.abs(Math.sin(t * 11) * Math.sin(t * 3.1))));

    // Blick
    if (blickFrei && !S.aktion) {
      let bx = 0;
      let by = 0;
      if (S.blickBis > t) { bx = S.blickX; by = S.blickY; }
      else if (S.interesse) { bx = S.interesse.x; by = S.interesse.y; }
      setze('kopfY', Z.kopfY + bx * 0.62); setze('kopfX', Z.kopfX + by * 0.36);
      setze('augeX', bx); setze('augeY', -by);
      setze('rumpfY', Z.rumpfY + bx * 0.12);
    }

    // blinzeln
    if (S.blinzeln < 0 && t > S.blinzelnAb) { S.blinzeln = 0; S.doppelt = Math.random() < 0.18; }
    if (S.blinzeln >= 0) {
      S.blinzeln += dt;
      if (S.blinzeln < 0.09) lidZu = true;
      else if (S.doppelt && S.blinzeln > 0.2 && S.blinzeln < 0.29) lidZu = true;
      else if (S.blinzeln > (S.doppelt ? 0.3 : 0.1)) { S.blinzeln = -1; S.blinzelnAb = t + zufall(2.2, 6); }
    }
    if (lidZu) setze('lid', 0.06);
    return geht;
  }

  // ---------- Ideen im Leerlauf
  function leerlauf(dt) {
    if (S.zustand !== 'bereit' || S.aktion || S.ruhig) return;
    if (Math.abs(S.xZiel - S.x) > 0.02) return;
    S.naechsteIdee -= dt;
    S.naechsterWeg -= dt;
    if (S.naechsterWeg < 0) {
      S.naechsterWeg = zufall(9, 22);
      if (S.bereich > 0.15) S.xZiel = zufall(-S.bereich, S.bereich * 0.7);
      return;
    }
    if (S.naechsteIdee < 0) {
      S.naechsteIdee = zufall(7, 16);
      const [name, dauer] = [['umsehen', 3.2], ['strecken', 2.6], ['wippen', 2.4], ['umsehen', 2.6], ['brille', 2.2]][Math.floor(Math.random() * 5)];
      S.aktion = { name, t: 0, dauer };
    }
  }

  // ---------- anwenden
  const _qs = new T.Quaternion();
  function anwenden(dt) {
    for (const [name, f] of Object.entries(K)) { f.ziel = Z[name] ?? f.ziel; f.schritt(dt); }
    const sprung = S.aktion?.hoch ?? 0;
    S.sprung = mische(S.sprung ?? 0, sprung, 1 - Math.exp(-dt * 40));
    F.wurzel.position.set(S.x, S.sprung, 0);
    F.wurzel.rotation.y = K.gier.x + (S.aktion?.dreh ?? 0);
    const st = K.stauch.x;
    F.koerper.scale.set(1 / Math.sqrt(st), st, 1 / Math.sqrt(st));
    F.becken.position.y = M.becken + K.hoehe.x;
    F.becken.position.x = K.beckenX.x * 2;
    F.becken.rotation.z = K.beckenX.x;
    const atem = K.atem.x;
    F.rumpf.rotation.set(K.rumpfX.x, K.rumpfY.x, K.rumpfZ.x - K.beckenX.x);
    F.rumpf.scale.set(1 + atem * 0.008, 1 + atem * 0.012, 1 + atem * 0.02);
    F.halsG.rotation.set(K.kopfX.x * 0.35, K.kopfY.x * 0.4, K.kopfZ.x * 0.4);
    F.kopf.rotation.set(K.kopfX.x * 0.65, K.kopfY.x * 0.6, K.kopfZ.x * 0.6);
    F.kopf.position.y = M.kopfMitte + atem * 0.004;
    for (const arm of Object.values(F.arme)) {
      arm.feder.ziel.copy(arm.ziel.q);
      arm.schulter.quaternion.copy(arm.feder.schritt(dt));
      arm.beuge.ziel = arm.ziel.beuge;
      arm.ellbogen.rotation.x = -arm.beuge.schritt(dt);
      arm.schulter.position.y = M.schulterY + atem * 0.006;
    }
    for (const [n, bein] of Object.entries(F.beine)) {
      bein.huefte.rotation.set(-K['hue' + n].x, 0, bein.s * K.spreiz.x);
      bein.knie.rotation.x = K['knie' + n].x;
      bein.fuss.rotation.x = K['fuss' + n].x - K['knie' + n].x * 0.5 + K['hue' + n].x * 0.5;
    }
    // Gesicht
    F.augen.forEach((a, i) => {
      const s = i ? 1 : -1;
      a.scale.y = K.lid.x;
      a.position.x = s * 0.155 + K.augeX.x * 0.022;
      a.position.y = 0.035 + K.augeY.x * 0.016;
    });
    F.brauen.forEach((b, i) => {
      const s = i ? 1 : -1;
      b.position.y = 0.2 + (i ? K.brauR.x : K.brauL.x) - (1 - K.lid.x) * 0.012;
      b.rotation.z = s * (-0.08 + K.brauWinkel.x);
    });
    const l = K.laecheln.x;
    F.laechelnG.scale.set(1 - K.mundAuf.x * 0.25, klemme(l, -1, 1) || 0.001, 1);
    F.laechelnG.position.y = 0.098 * l * 0.72;
    F.laechelnG.visible = K.mundAuf.x < 0.5;
    F.offen.scale.set(0.9 + l * 0.35, Math.max(0.01, K.mundAuf.x * 1.0), 0.25);
    F.offen.visible = K.mundAuf.x > 0.04;
    F.offen.position.y = -0.012;
    const br = S.aktion?.brille ?? 0;
    S.brille = mische(S.brille ?? 0, br, 1 - Math.exp(-dt * 30));
    F.brille.position.y = 0.035 + S.brille * 0.014;
    F.brille.rotation.z = S.brille * 0.03;
    // Tablet
    const tb = K.tablet.x;
    // nur die Flächen ausblenden: das Licht bleibt immer in der Szene, sonst müsste die Grafik bei jedem
    // Auf- und Zuklappen alle Schattierer neu übersetzen (ein Ruck – und die Schonung hielte ihn für Last)
    const offenTb = tb > 0.02;
    for (const teil of F.tabletTeile) teil.visible = offenTb;
    F.tablet.scale.setScalar(Math.max(0.001, tb));
    F.schein.intensity = tb * (S.hell ? 0.02 : 0.05);
    // Schattenfleck
    const hoch = S.sprung;
    fleck.position.x = S.x;
    fleck.scale.setScalar(1 / (1 + hoch * 1.6));
    fleckMat.opacity = (S.hell ? 0.34 : 0.6) / (1 + hoch * 2.5);
  }

  // ---------- Schleife
  // Schonung: Ist das Zeichnen teuer (schwache Grafik, Software-Zeichner), wird es stufenweise einfacher – und zwischen
  // zwei Bildern bleibt doppelt so viel Zeit frei, wie eines kostet. Chat und Bühne gehen vor.
  // Gemessen wird, wann der Browser nach einem gezeichneten Bild das nächste anfängt (der Aufruf selbst kehrt sofort
  // zurück, die Arbeit fällt erst beim Zusammensetzen an).
  function stufeSetzen(n) {
    S.stufe = n;
    S.gemessen = 0;
    S.kosten = 0;
    S.aufwaermen = 2;
    S.gut = 0;
    S.teuer = 0;
    sonne.castShadow = STUFEN[n].schatten;
    S.breite = -1; // Größe neu setzen (andere Punktdichte)
    groesse();
  }
  let zuletzt = performance.now();
  let rest = 0;
  let nr = 0;
  let gezeichnetUm = 0;
  function bild(jetzt) {
    if (!S.laeuft) return;
    nr = requestAnimationFrame(bild);
    if (!S.sichtbar || S.verloren) { zuletzt = jetzt; gezeichnetUm = 0; return; }
    if ((window.devicePixelRatio || 1) !== S.dichte) groesse(); // Fenster auf einen anderen Bildschirm gezogen
    const dtRoh = Math.min(0.5, (jetzt - zuletzt) / 1000);
    zuletzt = jetzt;
    rest = Math.min(0.5, rest + dtRoh);
    if (gezeichnetUm) {
      const dauer = jetzt - gezeichnetUm;
      gezeichnetUm = 0;
      // Chat und Bühne gehen vor: Nach einem teuren Bild bleibt doppelt so lang frei, wie es gekostet hat – auch
      // in den ersten Bildern (dort übersetzt die Grafik noch Schattierer; ohne Grafikkarte dauert das Sekunden,
      // und ohne Pause käme die Seite dazwischen nicht zum Zug).
      if (dauer > 150) S.freiBis = jetzt + Math.min(dauer, 1500) * 2;
      if (S.aufwaermen > 0) S.aufwaermen--; // die ersten Bilder zählen noch nicht als Last
      else if (!S.fest) {
        // auch sehr lange Bilder zählen (gedeckelt) – sonst merkt die Schonung gerade die schlimmsten nicht
        const gezaehlt = Math.min(dauer, 3000);
        S.kosten += (gezaehlt - S.kosten) / Math.min(++S.gemessen, 8);
        if (S.kosten > 34) S.freiBis = Math.max(S.freiBis, jetzt + Math.min(S.kosten, 1500) * 2);
        // ein einzelner Ruck (ein anderes Programm startet, der Müllsammler läuft) ist keine Last:
        // einfacher wird es erst, wenn mehrere Bilder HINTEREINANDER teuer waren
        S.teuer = dauer > 50 ? S.teuer + 1 : 0;
        const letzte = STUFEN.length - 1;
        const runter = S.stufe < letzte && ((S.teuer >= 3 && S.kosten > 120) || (S.teuer >= 5 && S.kosten > 50));
        if (runter) {
          // war das ein Versuch nach oben, dauert der nächste doppelt so lang (kein Hin und Her)
          if (S.versuch) S.geduld = Math.min(S.geduld * 2, 20000);
          S.versuch = false;
          stufeSetzen(S.kosten > 120 ? letzte : S.stufe + 1); // sehr teuer: gleich ganz einfach
        } else if (S.stufe > 0 && S.kosten < 20 && ++S.gut >= S.geduld) {
          // lange alles leicht (z. B. das Spiel nebenan ist zu) → eine Stufe schöner versuchen
          S.versuch = true;
          stufeSetzen(S.stufe - 1);
        } else if (S.kosten >= 20) S.gut = 0;
        // der Versuch nach oben hat gehalten → beim nächsten Mal wieder mit normaler Geduld
        if (S.versuch && S.gemessen >= 60) { S.versuch = false; S.geduld = GEDULD; }
      }
    }
    if (jetzt < S.freiBis) return;
    // in Ruhe seltener zeichnen
    const bewegt = S.aktion || Math.abs(S.xZiel - S.x) > 0.02 || S.zustand === 'arbeitet' || S.zustand === 'zeigt' || S.zustand === 'fehler' || S.spricht > S.t || S.blickBis > S.t - 0.6 || S.t - S.seit < 1.6;
    const takt = bewegt ? 0 : S.zustand === 'schlaeft' ? 1 / 16 : 1 / 31;
    if (rest < takt) return;
    let dt = rest;
    rest = 0;
    // Federn in festen kleinen Schritten (stabil auch bei 15 Bildern/s)
    while (dt > 1e-4) {
      const h = Math.min(dt, 1 / 60);
      S.t += h;
      leerlauf(h);
      pose(h);
      anwenden(h);
      dt -= h;
    }
    renderer.render(szene, kamera);
    gezeichnetUm = jetzt;
    if (++S.bildNr === 1) opt.bereit?.();
    if (opt.ort) {
      _p.set(0, M.becken + K.hoehe.x + M.hals + M.kopfMitte + M.kopfR + 0.16, 0);
      F.koerper.localToWorld(_p);
      _p.project(kamera);
      opt.ort({ x: ((_p.x + 1) / 2) * S.breite, y: ((1 - _p.y) / 2) * S.hoehe, breite: S.breite, hoehe: S.hoehe });
    }
  }
  // Die Grafik kann den Zeichner jederzeit wegnehmen (Treiber-Neustart, Standby, zu viele Fenster). Kommt er
  // zurück, wird die Umgebung neu gebaut; bleibt er weg, übernimmt die flache Figur.
  let verlorenUhr = 0;
  const beiVerlust = (e) => {
    e.preventDefault(); // sonst gibt es ihn nie zurück
    S.verloren = true;
    clearTimeout(verlorenUhr);
    verlorenUhr = setTimeout(() => { if (S.verloren && S.laeuft) opt.verloren?.(); }, 5000);
  };
  const beiRueckkehr = () => {
    clearTimeout(verlorenUhr);
    S.verloren = false;
    try {
      umgebungBauen();
      S.breite = -1;
      zuletzt = performance.now();
      gezeichnetUm = 0;
      S.aufwaermen = 4;
      groesse();
    } catch (err) {
      S.verloren = true;
      opt.verloren?.();
    }
  };
  leinwand.addEventListener('webglcontextlost', beiVerlust);
  leinwand.addEventListener('webglcontextrestored', beiRueckkehr);
  const beiSicht = () => { S.sichtbar = !document.hidden; zuletzt = performance.now(); gezeichnetUm = 0; };
  document.addEventListener('visibilitychange', beiSicht);
  // ein paar Bilder vorrechnen, damit er schon steht, wenn er erscheint
  for (let i = 0; i < 30; i++) { S.t += 1 / 60; pose(1 / 60); anwenden(1 / 60); }
  if (!opt.ohneSchleife) {
    // Schattierer im Hintergrund übersetzen lassen (wo die Grafik das kann) – das Fenster stockt dabei nicht
    const los = () => { if (S.laeuft) { zuletzt = performance.now(); nr = requestAnimationFrame(bild); } };
    if (typeof renderer.compileAsync === 'function') renderer.compileAsync(szene, kamera).then(los, los);
    else los();
  }

  // ---------- Klick: auf Edgar = winken/stupsen, daneben = dorthin gehen
  const strahl = new T.Raycaster();
  const _zeiger = new T.Vector2();
  const _ebene = new T.Plane(new T.Vector3(0, 0, 1), 0);
  function trifft(e) {
    const r = leinwand.getBoundingClientRect();
    _zeiger.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    strahl.setFromCamera(_zeiger, kamera);
    const p = strahl.ray.intersectPlane(_ebene, _p);
    if (!p) return null;
    const amKoerper = Math.abs(p.x - S.x) < 0.55 && p.y > -0.05 && p.y < 2.45;
    return { x: p.x, amKoerper };
  }
  leinwand.addEventListener('pointermove', (e) => { leinwand.style.cursor = trifft(e)?.amKoerper ? 'pointer' : ''; }, { passive: true });
  leinwand.addEventListener('click', (e) => {
    const tr = trifft(e);
    if (!tr) return;
    if (tr.amKoerper) opt.beiKlick?.();
    else if (S.zustand === 'bereit') { S.xZiel = klemme(tr.x, -S.bereich, S.bereich); S.naechsterWeg = zufall(12, 24); }
  });

  const api = {
    /** bereit | denkt | arbeitet | zeigt | freut | fehler | schlaeft */
    zustand(z) {
      if (z === 'freut') { if (S.aktion?.name !== 'jubel') S.aktion = { name: 'jubel', t: 0, dauer: 1.5 }; z = 'bereit'; }
      if (z === S.zustand) return;
      const vorher = S.zustand;
      S.zustand = z;
      S.seit = S.t;
      if (z !== 'bereit' && S.aktion && S.aktion.name !== 'jubel' && S.aktion.name !== 'nicken') S.aktion = null;
      if (z === 'arbeitet') S.xZiel = klemme(S.bereich * 0.15, -S.bereich, S.bereich);
      if (z === 'zeigt') S.xZiel = S.lage === 'hoch' ? S.x : klemme(S.bereich * 0.55, -S.bereich, S.bereich);
      if (z === 'schlaeft') S.xZiel = S.x;
      if (vorher === 'schlaeft') { S.blinzeln = 0; S.naechsteIdee = 0.6; S.naechsterWeg = zufall(6, 12); }
    },
    winken() { if (S.aktion?.name === 'jubel') return; S.aktion = { name: 'winken', t: 0, dauer: 2.1 }; S.seit = S.t; },
    /** kleiner Hüpfer – ein laufender Jubel wird nicht mitten im Sprung ersetzt */
    stupsen() { if (S.aktion?.name === 'jubel') return; S.aktion = { name: 'stups', t: 0, dauer: 0.5 }; },
    /** kurzes Nicken („verstanden“) – nicht, wenn er gerade etwas Größeres macht */
    nicken() { if (!S.aktion && S.zustand !== 'schlaeft') S.aktion = { name: 'nicken', t: 0, dauer: 0.8 }; },
    /** Antwort fließt gerade → Mund bewegt sich kurz weiter */
    spricht() { S.spricht = S.t + 0.5; },
    /** wohin er schaut, wenn der Zeiger ruht: Punkt am Bildschirm oder null */
    interesse(clientX, clientY) {
      if (clientX === null || clientX === undefined) { S.interesse = null; return; }
      const k = kopfAmSchirm();
      const mass = Math.max(160, k.r.height * 0.9);
      S.interesse = { x: klemme((clientX - k.x) / mass, -1, 1), y: klemme((clientY - k.y) / mass, -1, 1) };
    },
    lage(l) { S.lage = l; },
    /** so viel verdecken Uhr (oben) und Marken (unten), in CSS-Punkten */
    raender(oben, unten) {
      const o = Math.max(0, Math.round(oben) || 0);
      const u = Math.max(0, Math.round(unten) || 0);
      if (o === S.randOben && u === S.randUnten) return;
      S.randOben = o; S.randUnten = u;
      groesse(true);
    },
    steuer(an) {
      S.steuer = an;
      const f = an ? FARBEN.schirmSteuer : FARBEN.schirm;
      F.mat.schirm.emissive.setHex(f);
      F.schein.color.setHex(f);
    },
    hell(h) {
      S.hell = h;
      bodenMat.opacity = h ? 0.13 : 0.28;
      himmel.intensity = h ? 0.75 : 0.5;
      sonne.intensity = h ? 1.9 : 2.2;
      kante.intensity = h ? 0.5 : 1.25;
      szene.environmentIntensity = h ? 0.7 : 0.5;
    },
    /** dorthin gehen: -1 (ganz links) … 1 (ganz rechts) */
    gehe(anteil) { S.xZiel = klemme(anteil, -1, 1) * S.bereich; },
    /** Testhilfe: eine Aktion direkt starten */
    aktion(name, dauer = 2.6) { S.aktion = { name, t: 0, dauer: name === 'jubel' ? 1.5 : dauer }; },
    /** Testhilfe: Zeit vorspulen und ein Bild zeichnen */
    vor(sekunden) {
      let d = sekunden;
      while (d > 0) { const h = Math.min(d, 1 / 60); S.t += h; pose(h); anwenden(h); d -= h; }
      renderer.render(szene, kamera);
    },
    /** Testhilfe (Fotos): Zeichenqualität fest einstellen, die Schonung ruht */
    qualitaet(n) { S.fest = true; S.freiBis = 0; stufeSetzen(klemme(Math.round(n), 0, STUFEN.length - 1)); },
    stand: () => ({ zustand: S.zustand, x: S.x, aktion: S.aktion?.name ?? null, bilder: S.bildNr, stufe: S.stufe, kosten: Math.round(S.kosten), verloren: S.verloren }),
    stopp() {
      S.laeuft = false;
      cancelAnimationFrame(nr);
      beobachter.disconnect();
      window.removeEventListener('pointermove', beiZeiger);
      document.removeEventListener('visibilitychange', beiSicht);
      leinwand.removeEventListener('webglcontextlost', beiVerlust);
      leinwand.removeEventListener('webglcontextrestored', beiRueckkehr);
      clearTimeout(verlorenUhr);
      renderer.dispose();
    },
  };
  api.hell(false);
  return api;
}
