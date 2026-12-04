import * as THREE from 'three';
import type { DorfFigur } from '@dorf/shared';
import { kasten, kugel, material, quader, zylinder, halbkugel, torus, zufallAus } from './bausatz';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { blase, type BlasenArt } from './blasen';
import { istKlassisch, stil } from './stil';
import type { FigurTeil, Kostuem } from './stil/typ';

/** Was die Figuren über das Dorf wissen müssen (liefert die Szene) */
export interface FigurenWelt {
  /** Stehplatz Nr. slot vor dem Gebäude (Welt) und Blickrichtung (rad) */
  platz(gebaeude: string, slot: number): { pos: THREE.Vector3; blick: number } | null;
  /** Weg von a nach b über die Straßen (Weltpunkte, inkl. a und b) */
  weg(a: THREE.Vector3, b: THREE.Vector3): THREE.Vector3[];
  /** Alle Gebäude im Dorf (für den Rundgang des Bürgermeisters) */
  gebaeude?(): string[];
}

const GESCHWINDIGKEIT = 1.6;
const GROESSE = 0.72;

interface Teile {
  obj: THREE.Group;
  koerper: THREE.Group;
  beine: THREE.Object3D[];
  arme: THREE.Object3D[];
  /** Kopf-Gelenk (Mitte des Kopfs, y = 0,9): dreht und nickt */
  kopf: THREE.Group;
  blase: THREE.Sprite | null;
}

function teil(eltern: THREE.Object3D, geo: THREE.BufferGeometry, farbe: string, x: number, y: number, z: number, o: { rx?: number; rz?: number; glanz?: boolean } = {}) {
  const m = new THREE.Mesh(geo, material(farbe, { glanz: o.glanz }));
  m.position.set(x, y, z);
  m.rotation.set(o.rx ?? 0, 0, o.rz ?? 0);
  m.castShadow = true;
  eltern.add(m);
  return m;
}

function figurBauen(o: { hemd: string; hose: string; hut: 'kappe' | 'zylinder' | 'helm'; gegenstand?: 'buch' | 'brief' | 'hammer' | 'mappe'; schaerpe?: boolean; helfer?: boolean }): Teile {
  const obj = new THREE.Group();
  const koerper = new THREE.Group();
  obj.add(koerper);
  const schatten = new THREE.Mesh(new THREE.CircleGeometry(0.22, 18), new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.2, depthWrite: false }));
  schatten.rotation.x = -Math.PI / 2;
  schatten.position.y = 0.012;
  obj.add(schatten);
  const beine: THREE.Object3D[] = [];
  for (const s of [-1, 1]) {
    const huefte = new THREE.Group();
    huefte.position.set(s * 0.075, 0.36, 0);
    koerper.add(huefte);
    teil(huefte, kasten(0.11, 0.3, 0.12, 0.04), o.hose, 0, -0.16, 0);
    teil(huefte, kasten(0.12, 0.07, 0.17, 0.03), '#3a2a20', 0, -0.32, 0.02);
    beine.push(huefte);
  }
  teil(koerper, kasten(0.32, 0.36, 0.22, 0.09), o.hemd, 0, 0.55, 0);
  if (o.schaerpe) teil(koerper, quader(0.06, 0.42, 0.24), '#f2c14e', 0, 0.56, 0, { rz: 0.6 });
  if (o.hut === 'zylinder') {
    // Anzugsdetails: Hemdkragen, Knöpfe
    teil(koerper, quader(0.08, 0.2, 0.01), '#ffffff', 0, 0.62, 0.112);
    for (const y of [0.5, 0.58]) teil(koerper, kugel(0.015, 6, 4), '#f2c14e', 0.05, y, 0.115);
  }
  const arme: THREE.Object3D[] = [];
  for (const s of [-1, 1]) {
    const schulter = new THREE.Group();
    schulter.position.set(s * 0.2, 0.68, 0);
    koerper.add(schulter);
    teil(schulter, kasten(0.09, 0.3, 0.1, 0.04), o.hemd, 0, -0.14, 0);
    teil(schulter, kugel(0.05, 8, 6), '#f5c9a0', 0, -0.31, 0);
    arme.push(schulter);
  }
  const kopf = new THREE.Group();
  kopf.position.y = 0.9;
  koerper.add(kopf);
  teil(kopf, kugel(0.17, 16, 12), '#f5c9a0', 0, 0, 0);
  for (const s of [-1, 1]) {
    teil(kopf, kugel(0.024, 8, 6), '#2b3a55', s * 0.06, 0.03, 0.155);
    teil(kopf, kugel(0.008, 5, 4), '#ffffff', s * 0.06 + 0.008, 0.038, 0.176);
    teil(kopf, kugel(0.03, 6, 5), '#f5c9a0', s * 0.168, 0, 0); // Ohren
    teil(kopf, kugel(0.03, 6, 4), '#f0a890', s * 0.1, -0.035, 0.135); // Wangen
  }
  teil(kopf, kugel(0.022, 6, 5), '#eab890', 0, -0.01, 0.168); // Nase
  teil(kopf, quader(0.06, 0.015, 0.01), '#c0705a', 0, -0.05, 0.165);
  if (o.hut === 'zylinder') {
    teil(kopf, zylinder(0.21, 0.21, 0.03, 18), '#1d1d24', 0, 0.14, 0);
    teil(kopf, zylinder(0.13, 0.14, 0.28, 18), '#1d1d24', 0, 0.29, 0);
    teil(kopf, zylinder(0.142, 0.142, 0.05, 18), '#c0392b', 0, 0.19, 0);
    teil(kopf, quader(0.16, 0.03, 0.02), '#5a3a24', 0, -0.04, 0.17); // Schnurrbart
  } else if (o.hut === 'helm') {
    teil(kopf, halbkugel(0.185, 16), '#ffc23d', 0, 0.07, 0);
    teil(kopf, torus(0.18, 0.02), '#ffc23d', 0, 0.07, 0, { rx: Math.PI / 2 });
  } else {
    teil(kopf, halbkugel(0.178, 16), o.hemd, 0, 0.07, 0);
    teil(kopf, kasten(0.2, 0.03, 0.15, 0.01), o.hemd, 0, 0.09, 0.15);
  }
  if (o.helfer) {
    // Helfer des Bürgermeisters: Rucksack mit goldenem Wimpel
    teil(koerper, kasten(0.24, 0.26, 0.12, 0.04), '#8a5a32', 0, 0.58, -0.16);
    teil(koerper, kasten(0.2, 0.06, 0.13, 0.02), '#6b4426', 0, 0.7, -0.16);
    teil(koerper, zylinder(0.012, 0.012, 0.55, 5), '#5a3a24', 0.08, 0.9, -0.2);
    teil(koerper, kasten(0.2, 0.12, 0.012, 0.004), '#f2c14e', 0.18, 1.1, -0.2);
  }
  const hand = arme[1]!;
  if (o.gegenstand === 'buch') teil(hand, kasten(0.18, 0.22, 0.05, 0.015), '#7a3fbf', 0.02, -0.32, 0.08);
  if (o.gegenstand === 'brief') teil(hand, kasten(0.2, 0.13, 0.02, 0.01), '#f7e7c4', 0.02, -0.32, 0.08);
  if (o.gegenstand === 'mappe') teil(hand, kasten(0.22, 0.17, 0.06, 0.02), '#5a3a24', 0.02, -0.36, 0.06);
  if (o.gegenstand === 'hammer') {
    teil(hand, quader(0.03, 0.03, 0.26), '#8a5a32', 0, -0.33, 0.12);
    teil(hand, kasten(0.12, 0.06, 0.06, 0.01), '#7a8597', 0, -0.33, 0.25);
  }
  obj.scale.setScalar(GROESSE);
  return verschmelzen({ obj, koerper, beine, arme, kopf, blase: null });
}

/** E270: Meshes je Gelenk und Material zusammenfassen – eine Figur kostet so ~12 statt ~35 Zeichenaufrufe */
function verschmelzen(t: Teile): Teile {
  for (const gelenk of [t.koerper, t.kopf, ...t.arme, ...t.beine]) {
    const jeMat = new Map<THREE.Material, THREE.Mesh[]>();
    for (const k of gelenk.children) if (k instanceof THREE.Mesh && !k.children.length) jeMat.set(k.material as THREE.Material, [...(jeMat.get(k.material as THREE.Material) ?? []), k]);
    for (const [mat, liste] of jeMat) {
      if (liste.length < 2) continue;
      const geos = liste.map((m) => {
        m.updateMatrix();
        let g = (m.geometry as THREE.BufferGeometry).clone().applyMatrix4(m.matrix);
        if (g.index) g = g.toNonIndexed();
        for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n);
        return g;
      });
      const geo = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      if (!geo) continue;
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = liste.some((x) => x.castShadow);
      for (const x of liste) gelenk.remove(x);
      gelenk.add(m);
    }
  }
  return t;
}

/** E270: Teil einer Stil-Figur (wie `teil`, mit mehr Material-Möglichkeiten) */
const stilTeil: FigurTeil = (eltern, geo, farbe, x, y, z, o = {}) => {
  const m = new THREE.Mesh(geo, material(farbe, { glanz: o.glanz, metall: o.metall, leuchten: o.leuchten, transparent: o.transparent }));
  m.position.set(x, y, z);
  m.rotation.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0);
  m.castShadow = o.transparent === undefined;
  eltern.add(m);
  return m;
};

/**
 * E270: Figur nach dem Kostüm des Stils. Das Gerüst (Hüften, Schultern, Maße) ist dasselbe wie in figurBauen – die
 * Animation hängt daran; der Stil bestimmt Farben und hängt Hut, Helm, Umhang, Schwert … an die Gelenke.
 */
function figurNachKostuem(k: Kostuem, gegenstand?: 'buch' | 'brief' | 'hammer' | 'mappe'): Teile {
  const obj = new THREE.Group();
  const koerper = new THREE.Group();
  obj.add(koerper);
  const schatten = new THREE.Mesh(new THREE.CircleGeometry(0.22, 18), new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.2, depthWrite: false }));
  schatten.rotation.x = -Math.PI / 2;
  schatten.position.y = 0.012;
  obj.add(schatten);
  const haut = k.haut ?? '#f5c9a0';
  const beine: THREE.Object3D[] = [];
  for (const s of [-1, 1]) {
    const huefte = new THREE.Group();
    huefte.position.set(s * 0.075, 0.36, 0);
    koerper.add(huefte);
    teil(huefte, kasten(0.11, 0.3, 0.12, 0.04), k.hose, 0, -0.16, 0);
    teil(huefte, kasten(0.12, 0.07, 0.17, 0.03), k.schuhe ?? '#3a2a20', 0, -0.32, 0.02);
    beine.push(huefte);
  }
  teil(koerper, kasten(0.32, 0.36, 0.22, 0.09), k.hemd, 0, 0.55, 0);
  const arme: THREE.Object3D[] = [];
  for (const s of [-1, 1]) {
    const schulter = new THREE.Group();
    schulter.position.set(s * 0.2, 0.68, 0);
    koerper.add(schulter);
    teil(schulter, kasten(0.09, 0.3, 0.1, 0.04), k.hemd, 0, -0.14, 0);
    teil(schulter, kugel(0.05, 8, 6), haut, 0, -0.31, 0);
    arme.push(schulter);
  }
  const kopf = new THREE.Group();
  kopf.position.y = 0.9;
  koerper.add(kopf);
  if (k.kopf !== false) {
    teil(kopf, kugel(0.17, 16, 12), haut, 0, 0, 0);
    for (const s of [-1, 1]) {
      teil(kopf, kugel(0.024, 8, 6), k.augen ?? '#2b3a55', s * 0.06, 0.03, 0.155);
      teil(kopf, kugel(0.03, 6, 5), haut, s * 0.168, 0, 0);
    }
    if (!k.ohneMund) {
      teil(kopf, kugel(0.022, 6, 5), haut, 0, -0.01, 0.168);
      teil(kopf, quader(0.06, 0.015, 0.01), '#c0705a', 0, -0.05, 0.165);
    }
  }
  k.extras?.({ koerper, beine, arme, kopf }, stilTeil);
  if (!k.ohneGegenstand) {
    const hand = arme[1]!;
    if (gegenstand === 'buch') teil(hand, kasten(0.18, 0.22, 0.05, 0.015), '#7a3fbf', 0.02, -0.32, 0.08);
    if (gegenstand === 'brief') teil(hand, kasten(0.2, 0.13, 0.02, 0.01), '#f7e7c4', 0.02, -0.32, 0.08);
    if (gegenstand === 'mappe') teil(hand, kasten(0.22, 0.17, 0.06, 0.02), '#5a3a24', 0.02, -0.36, 0.06);
    if (gegenstand === 'hammer') {
      teil(hand, quader(0.03, 0.03, 0.26), '#8a5a32', 0, -0.33, 0.12);
      teil(hand, kasten(0.12, 0.06, 0.06, 0.01), '#7a8597', 0, -0.33, 0.25);
    }
  }
  obj.scale.setScalar(GROESSE * (k.groesse ?? 1));
  return verschmelzen({ obj, koerper, beine, arme, kopf, blase: null });
}

function gegenstandFuer(gebaeude: string): 'buch' | 'brief' | 'hammer' | 'mappe' {
  if (gebaeude === 'Uni' || gebaeude === 'Bibliothek') return 'buch';
  if (gebaeude === 'Post') return 'brief';
  if (gebaeude === 'Bank' || gebaeude === 'Boerse') return 'mappe';
  return 'hammer';
}

interface Agent extends Teile {
  daten: DorfFigur;
  pfad: THREE.Vector3[];
  phase: 'hin' | 'da' | 'zurueck' | 'weg';
  t: number;
  slot: number;
  blick: number;
}

export class Figuren {
  readonly gruppe = new THREE.Group();
  private agenten = new Map<string, Agent>();
  private bm:
    | (Teile & {
        arbeitet: THREE.Object3D | null;
        t: number;
        pos: THREE.Vector3 | null;
        blick: number;
        laeuft: DorfFigur | null;
        winken: number;
        /** Rundgang (von selbst geweckt): Weg zum nächsten Gebäude bzw. zurück zum Rathaus */
        runde: THREE.Vector3[];
        besuche: number;
      })
    | null = null;
  private erst = true;
  private nachts = false;

  /** Nachts schläft der Bürgermeister, wenn er nichts zu tun hat */
  nachtSetzen(nachts: boolean) {
    if (this.nachts === nachts) return;
    this.nachts = nachts;
    if (this.bm) this.buergermeisterSetzen(this.bm.laeuft);
  }

  constructor(
    private welt: FigurenWelt,
    private reduziert: boolean,
  ) {}

  /** Stehplatz am Rathaus (Start/Ziel aller Wege) */
  private rathaus() {
    return this.welt.platz('Rathaus', 5);
  }

  aktualisieren(liste: DorfFigur[]) {
    const neu = new Map(liste.filter((f) => !f.buergermeister).map((f) => [f.laufId, f]));
    // Bürgermeister: immer da (wenn es ein Rathaus gibt), denkt, wenn einer seiner Läufe läuft
    this.buergermeisterSetzen(liste.find((f) => f.buergermeister && f.status === 'laeuft') ?? liste.find((f) => f.buergermeister) ?? null);
    for (const [id, a] of this.agenten) {
      const d = neu.get(id);
      if (d) {
        a.daten = d;
        this.blaseSetzen(a, d.status === 'wartet_freigabe' ? 'brief' : d.status === 'wartend' ? 'sanduhr' : null);
      } else if (a.phase !== 'zurueck' && a.phase !== 'weg') {
        // fertig: zurück zum Rathaus
        const r = this.rathaus();
        this.blaseSetzen(a, null);
        if (!r || this.reduziert) a.phase = 'weg';
        else {
          a.pfad = this.welt.weg(a.obj.position.clone(), r.pos);
          a.phase = 'zurueck';
        }
      }
    }
    for (const [id, d] of neu) {
      if (this.agenten.has(id)) continue;
      const belegt = new Set([...this.agenten.values()].filter((a) => a.daten.gebaeude === d.gebaeude && a.phase !== 'weg').map((a) => a.slot));
      let slot = 0;
      while (belegt.has(slot)) slot++;
      const ziel = this.welt.platz(d.gebaeude, slot);
      if (!ziel) continue; // Gebäude steht nicht im Dorf
      const helfer = d.ausloeser === 'buergermeister';
      const t = istKlassisch()
        ? figurBauen({ hemd: d.motor === 'api' ? '#3b6fd8' : '#e8762a', hose: '#34405a', hut: 'kappe', gegenstand: gegenstandFuer(d.gebaeude), helfer })
        : figurNachKostuem(stil().figur.agent({ motor: d.motor, helfer, gebaeude: d.gebaeude }), gegenstandFuer(d.gebaeude));
      // Der Bürgermeister winkt seinem Helfer hinterher
      if (helfer && this.bm && !this.erst) this.bm.winken = 2.2;
      const a: Agent = { ...t, daten: d, pfad: [], phase: 'da', t: Math.random() * 10, slot, blick: ziel.blick };
      const r = this.rathaus();
      if (this.erst || this.reduziert || !r) {
        a.obj.position.copy(ziel.pos);
        a.obj.rotation.y = ziel.blick;
      } else {
        a.obj.position.copy(r.pos);
        a.pfad = this.welt.weg(r.pos, ziel.pos);
        a.phase = 'hin';
      }
      a.obj.userData = { figur: id };
      this.gruppe.add(a.obj);
      this.agenten.set(id, a);
      this.blaseSetzen(a, d.status === 'wartet_freigabe' ? 'brief' : d.status === 'wartend' ? 'sanduhr' : null);
    }
    this.erst = false;
  }

  /** Nach Layout-Änderung: alle an ihre (neuen) Plätze */
  neuPlatzieren() {
    for (const a of this.agenten.values()) {
      const z = this.welt.platz(a.daten.gebaeude, a.slot);
      if (!z) {
        a.phase = 'weg';
        continue;
      }
      if (a.phase === 'da' || this.reduziert) {
        a.obj.position.copy(z.pos);
        a.obj.rotation.y = z.blick;
        a.blick = z.blick;
      } else if (a.phase === 'hin') a.pfad = this.welt.weg(a.obj.position.clone(), z.pos);
    }
    if (this.bewohnerSoll) this.bewohnerSetzen(this.bewohnerSoll);
    if (this.bm) {
      const r = this.welt.platz('Rathaus', 4);
      this.bm.runde = [];
      if (r) {
        this.bm.pos = r.pos;
        this.bm.blick = r.blick;
        this.bm.obj.position.copy(r.pos);
        this.bm.obj.rotation.y = r.blick;
      }
      this.bm.obj.visible = !!r;
    }
  }

  private buergermeisterSetzen(lauf: DorfFigur | null) {
    const r = this.welt.platz('Rathaus', 4);
    if (!this.bm) {
      const t = istKlassisch() ? figurBauen({ hemd: '#2b2b3a', hose: '#2b2b3a', hut: 'zylinder', gegenstand: 'mappe', schaerpe: true }) : figurNachKostuem(stil().figur.buergermeister(), 'mappe');
      this.bm = { ...t, arbeitet: null, t: 0, pos: null, blick: 0, laeuft: null, winken: 0, runde: [], besuche: 0 };
      this.bm.obj.userData = { buergermeister: true };
      this.gruppe.add(this.bm.obj);
    }
    this.bm.obj.visible = !!r;
    if (r && !this.bm.pos) {
      this.bm.pos = r.pos;
      this.bm.blick = r.blick;
      this.bm.obj.position.copy(r.pos);
      this.bm.obj.rotation.y = r.blick;
    }
    // Rundgang gerade beendet (vorher Zeitplan-Lauf, jetzt nicht mehr): zurück zum Rathaus laufen.
    // Nur beim Übergang – sonst würde jedes Status-Update sein Auf-und-ab-Gehen beim Nachdenken unterbrechen.
    const warRundgang = this.bm.laeuft?.status === 'laeuft' && this.bm.laeuft.ausloeser === 'zeitplan';
    const istRundgang = lauf?.status === 'laeuft' && lauf.ausloeser === 'zeitplan';
    if (this.bm.pos && warRundgang && !istRundgang && this.bm.obj.position.distanceTo(this.bm.pos) > 0.05)
      this.bm.runde = this.reduziert ? [] : this.welt.weg(this.bm.obj.position.clone(), this.bm.pos);
    this.bm.laeuft = lauf;
    this.blaseSetzen(this.bm, lauf ? (lauf.status === 'laeuft' ? 'denken' : lauf.status === 'wartet_freigabe' ? 'brief' : 'sanduhr') : this.nachts ? 'schlafen' : null);
    // schlafend leicht zur Seite geneigt
    this.bm.koerper.rotation.z = !lauf && this.nachts ? 0.12 : 0;
  }

  private blaseSetzen(t: Teile, art: BlasenArt | null) {
    if ((t.blase?.userData.blase ?? null) === art) return;
    if (t.blase) t.obj.remove(t.blase);
    t.blase = null;
    if (art) {
      t.blase = blase(art, 0.75 / GROESSE);
      t.blase.position.y = 1.35;
      t.obj.add(t.blase);
    }
  }

  // ---- E270: Bewohner (nur Kulisse: spazieren von Haus zu Haus, bleiben stehen, schauen sich um) ----------------

  private bewohner: (Teile & { t: number; pfad: THREE.Vector3[]; pause: number; tempo: number; blick: number; geste: number })[] = [];
  private kulisse = new THREE.Group();
  private bewohnerSoll = 0;

  /** n Bewohner im Dorf (0 = keine: Sparmodus, „Bewegung reduzieren“) */
  bewohnerSetzen(n: number) {
    this.bewohnerSoll = this.reduziert ? 0 : n;
    if (!this.kulisse.parent) this.gruppe.add(this.kulisse);
    for (const w of this.bewohner) this.kulisse.remove(w.obj);
    this.bewohner = [];
    const orte = this.welt.gebaeude?.() ?? [];
    if (orte.length < 2) return;
    const rnd = zufallAus(`bewohner-${stil().id}`);
    for (let i = 0; i < this.bewohnerSoll; i++) {
      const k = stil().figur.bewohner?.(i, rnd) ?? stil().figur.agent({ motor: i % 2 ? 'api' : 'abo', helfer: false, gebaeude: '' });
      const t = figurNachKostuem({ ...k, ohneGegenstand: true });
      const start = this.welt.platz(orte[Math.floor(rnd() * orte.length)]!, 6 + (i % 2));
      if (!start) continue;
      t.obj.position.copy(start.pos);
      t.obj.rotation.y = start.blick + Math.PI;
      const w = { ...t, t: rnd() * 20, pfad: [], pause: rnd() * 6, tempo: 0.55 + rnd() * 0.35, blick: start.blick + Math.PI, geste: 0 };
      this.kulisse.add(w.obj);
      this.bewohner.push(w);
    }
  }
  bewohnerZahl() {
    return this.bewohner.length;
  }

  private bewohnerTick(dt: number) {
    const orte = this.welt.gebaeude?.() ?? [];
    for (const w of this.bewohner) {
      w.t += dt;
      if (w.pfad.length) {
        this.gehen(w, w.pfad, dt, w.tempo);
        if (!w.pfad.length) {
          w.pause = 3 + Math.random() * 9;
          w.geste = Math.random();
        }
        continue;
      }
      w.pause -= dt;
      this.stehen(w, w.t);
      // Geste beim Stehen: winken, sich strecken oder einfach schauen
      if (w.geste < 0.25) {
        w.arme[1]!.rotation.x = -2.5;
        w.arme[1]!.rotation.z = Math.sin(w.t * 9) * 0.3;
      } else if (w.geste < 0.4) {
        w.arme[0]!.rotation.z = -0.5 - Math.sin(w.t * 2) * 0.1;
        w.arme[1]!.rotation.z = 0.5 + Math.sin(w.t * 2) * 0.1;
      }
      if (w.pause <= 0 && orte.length) {
        for (const a of w.arme) a.rotation.z = 0;
        const ziel = this.welt.platz(orte[Math.floor(Math.random() * orte.length)]!, 6 + Math.floor(Math.random() * 2));
        if (ziel) w.pfad = this.welt.weg(w.obj.position.clone(), ziel.pos);
        if (w.pfad.length < 2) w.pause = 2;
      }
    }
  }

  /** Ruhig stehen, aber lebendig: atmen, Gewicht verlagern, sich umsehen, ab und zu nicken */
  private stehen(f: Teile, t: number, wach = 1) {
    f.beine[0]!.rotation.x = 0;
    f.beine[1]!.rotation.x = 0;
    f.arme[0]!.rotation.x = Math.sin(t * 1.1) * 0.05;
    f.arme[1]!.rotation.x = -Math.sin(t * 1.1) * 0.05;
    f.koerper.position.y = 0;
    f.koerper.rotation.x = 0;
    f.koerper.scale.y = 1 + Math.sin(t * 1.7) * 0.012;
    f.koerper.rotation.z = Math.sin(t * 0.45) * 0.025 * wach;
    // Blick wandert: langsam hin und her, dazwischen ruht er
    const blick = Math.sin(t * 0.37) + Math.sin(t * 0.83 + 1.3) * 0.5;
    f.kopf.rotation.y = THREE.MathUtils.clamp(blick, -1, 1) * 0.55 * wach;
    f.kopf.rotation.x = Math.sin(t * 0.6 + 2) * 0.07 * wach;
    f.kopf.rotation.z = 0;
  }

  /** Arbeiten vor dem Gebäude – je nach Gegenstand anders, mit kurzen Pausen (aufschauen, strecken) */
  private arbeiten(a: Agent) {
    const t = a.t;
    const takt = t % 9;
    this.stehen(a, t, 0.3);
    if (takt > 7.4) {
      // kurze Pause: aufschauen, Arme strecken
      const k = Math.sin(((takt - 7.4) / 1.6) * Math.PI);
      a.arme[0]!.rotation.x = -2.7 * k;
      a.arme[1]!.rotation.x = -2.7 * k;
      a.arme[0]!.rotation.z = -0.25 * k;
      a.arme[1]!.rotation.z = 0.25 * k;
      a.kopf.rotation.x = -0.3 * k;
      a.koerper.position.y = 0.02 * k;
      return;
    }
    a.arme[0]!.rotation.z = 0;
    a.arme[1]!.rotation.z = 0;
    const art = gegenstandFuer(a.daten.gebaeude);
    if (art === 'buch') {
      // lesen: Buch vor die Brust, Kopf gesenkt, ab und zu umblättern
      a.arme[1]!.rotation.x = -1.25 + Math.sin(t * 1.3) * 0.04;
      const blatt = t % 3 < 0.5 ? Math.sin(((t % 3) / 0.5) * Math.PI) : 0;
      a.arme[0]!.rotation.x = -1.1 - blatt * 0.35;
      a.arme[0]!.rotation.z = -blatt * 0.3;
      a.kopf.rotation.x = 0.32 + Math.sin(t * 0.9) * 0.04;
      a.kopf.rotation.y = Math.sin(t * 1.8) * 0.12;
    } else if (art === 'brief') {
      // Briefe sortieren: abwechselnd greifen und ablegen
      a.arme[1]!.rotation.x = -1.0 + Math.sin(t * 4) * 0.35;
      a.arme[0]!.rotation.x = -1.0 - Math.sin(t * 4) * 0.35;
      a.kopf.rotation.x = 0.2;
      a.kopf.rotation.y = Math.sin(t * 2) * 0.25;
    } else if (art === 'mappe') {
      // rechnen/notieren: Mappe halten, mit der anderen Hand schreiben, nicken
      a.arme[1]!.rotation.x = -1.05;
      a.arme[0]!.rotation.x = -1.2 + Math.sin(t * 13) * 0.06;
      a.arme[0]!.rotation.z = Math.sin(t * 2.2) * 0.12;
      a.kopf.rotation.x = 0.25 + (t % 4 < 0.6 ? Math.sin(((t % 4) / 0.6) * Math.PI * 2) * 0.12 : 0);
    } else {
      // hämmern: ausholen und zuschlagen, der Körper geht mit
      const h = Math.abs(Math.sin(t * 6));
      a.arme[1]!.rotation.x = -2.0 + h * 1.5;
      a.arme[0]!.rotation.x = -0.5;
      a.koerper.position.y = h * 0.015;
      a.koerper.rotation.x = 0.1 - h * 0.08;
      a.kopf.rotation.x = 0.15;
      a.kopf.rotation.y = 0;
    }
  }

  /** Bewegt alles um dt Sekunden; true, wenn sich etwas bewegt hat */
  tick(dt: number): boolean {
    let aktiv = false;
    if (this.bewohner.length && !this.reduziert) {
      this.bewohnerTick(dt);
      aktiv = true;
    }
    for (const [id, a] of this.agenten) {
      a.t += dt;
      if (a.phase === 'weg') {
        a.obj.scale.multiplyScalar(this.reduziert ? 0 : 0.85);
        if (a.obj.scale.x < 0.05) {
          this.gruppe.remove(a.obj);
          this.agenten.delete(id);
        }
        aktiv = true;
        continue;
      }
      if ((a.phase === 'hin' || a.phase === 'zurueck') && a.pfad.length) {
        aktiv = true;
        this.gehen(a, a.pfad, dt);
        if (!a.pfad.length) {
          if (a.phase === 'zurueck') a.phase = 'weg';
          else {
            a.phase = 'da';
            a.obj.rotation.y = a.blick;
          }
        }
      } else if (a.phase === 'da' && !this.reduziert) {
        aktiv = true;
        if (a.daten.status === 'laeuft') this.arbeiten(a);
        else {
          // wartet (Freigabe, Warteschlange): steht, schaut sich um, tippt mit dem Fuß
          this.stehen(a, a.t);
          a.arme[0]!.rotation.z = 0;
          a.arme[1]!.rotation.z = 0;
          a.beine[1]!.rotation.x = a.t % 5 < 1.2 ? -Math.abs(Math.sin(a.t * 10)) * 0.18 : 0;
        }
      }
      if (a.blase) a.blase.position.y = 1.35 + (this.reduziert ? 0 : Math.sin(a.t * 3) * 0.04);
    }
    if (this.bm?.obj.visible && this.bm.pos) {
      const bm = this.bm;
      bm.t += dt;
      if (bm.winken > 0 && !this.reduziert) {
        // Winken: rechter Arm hoch und hin und her
        aktiv = true;
        bm.winken -= dt;
        // unterwegs (Rundgang) bleibt er stehen, wo er ist, und winkt von dort
        if (!bm.runde.length && bm.obj.position.distanceTo(bm.pos!) < 0.05) {
          bm.obj.position.copy(bm.pos!);
          bm.obj.rotation.y = bm.blick;
        }
        bm.arme[1]!.rotation.x = -2.6;
        bm.arme[1]!.rotation.z = Math.sin(bm.t * 12) * 0.35;
        bm.kopf.rotation.set(-0.1, 0, Math.sin(bm.t * 6) * 0.06);
        if (bm.winken <= 0) {
          bm.arme[1]!.rotation.x = 0;
          bm.arme[1]!.rotation.z = 0;
        }
      } else if (
        bm.laeuft?.status === 'laeuft' &&
        bm.laeuft.ausloeser === 'zeitplan' &&
        this.welt.gebaeude &&
        this.welt.gebaeude().some((g) => g !== 'Rathaus') &&
        !this.reduziert
      ) {
        // Rundgang (alle 3–7 Stunden zufällig von selbst geweckt): von Gebäude zu Gebäude durchs Dorf, dazwischen kurz zurück zum Rathaus
        aktiv = true;
        if (!bm.runde.length) {
          const andere = this.welt.gebaeude().filter((g) => g !== 'Rathaus');
          const heim = bm.besuche % 3 === 2 || !andere.length;
          const ziel = heim ? { pos: bm.pos!, blick: bm.blick } : this.welt.platz(andere[Math.floor(Math.random() * andere.length)]!, 5);
          bm.besuche++;
          if (ziel) bm.runde = this.welt.weg(bm.obj.position.clone(), ziel.pos);
        }
        if (bm.runde.length) this.gehen(bm, bm.runde, dt);
      } else if (bm.runde.length && !this.reduziert) {
        // Rundgang vorbei: auf dem Weg zurück zum Rathaus
        aktiv = true;
        this.gehen(bm, bm.runde, dt);
        if (!bm.runde.length) bm.obj.rotation.y = bm.blick;
      } else if (bm.laeuft?.status === 'laeuft' && !this.reduziert) {
        // Auf und ab gehen und nachdenken: Hand am Kinn, Kopf gesenkt, ab und zu ein Nicken
        aktiv = true;
        const s = Math.sin(bm.t * 0.9);
        const quer = new THREE.Vector3(Math.cos(bm.blick), 0, -Math.sin(bm.blick));
        bm.obj.position.copy(bm.pos!).addScaledVector(quer, s * 0.55);
        bm.obj.rotation.y = bm.blick + (Math.cos(bm.t * 0.9) > 0 ? Math.PI / 2 : -Math.PI / 2);
        const w = Math.sin(bm.t * 9);
        bm.beine[0]!.rotation.x = w * 0.5;
        bm.beine[1]!.rotation.x = -w * 0.5;
        bm.arme[0]!.rotation.x = -1.9;
        bm.arme[0]!.rotation.z = -0.45;
        bm.arme[1]!.rotation.x = -w * 0.25;
        bm.koerper.position.y = Math.abs(w) * 0.03;
        bm.koerper.rotation.x = 0.06;
        bm.koerper.scale.y = 1;
        bm.kopf.rotation.set(0.22 + (bm.t % 5 < 0.7 ? Math.sin(((bm.t % 5) / 0.7) * Math.PI * 2) * 0.1 : 0), Math.sin(bm.t * 0.5) * 0.2, 0);
      } else {
        bm.obj.position.copy(bm.pos!);
        bm.obj.rotation.y = bm.blick;
        bm.arme[0]!.rotation.z = 0;
        if (this.reduziert) {
          bm.beine[0]!.rotation.x = 0;
          bm.beine[1]!.rotation.x = 0;
          bm.arme[0]!.rotation.x = 0;
          bm.koerper.position.y = 0;
        } else if (!bm.laeuft && this.nachts) {
          // schläft im Stehen: Kopf auf der Brust, langsames Atmen
          aktiv = true;
          this.stehen(bm, bm.t, 0);
          bm.koerper.rotation.z = 0.12;
          bm.koerper.scale.y = 1 + Math.sin(bm.t * 0.9) * 0.02;
          bm.kopf.rotation.set(0.45 + Math.sin(bm.t * 0.9) * 0.04, 0, 0.1);
        } else {
          aktiv = true;
          this.stehen(bm, bm.t);
          // ab und zu wippt er auf den Zehen
          const z = bm.t % 11;
          if (z < 1) bm.koerper.position.y = Math.abs(Math.sin(z * Math.PI * 2)) * 0.03;
        }
      }
    }
    return aktiv;
  }

  /** Eine Figur ein Stück den Weg entlang (Beine und Arme schwingen, der Körper wippt und neigt sich leicht) */
  private gehen(f: Teile & { t: number }, pfad: THREE.Vector3[], dt: number, tempo = 1) {
    let rest = GESCHWINDIGKEIT * tempo * dt;
    while (rest > 0 && pfad.length) {
      const z = pfad[0]!;
      const d = f.obj.position.distanceTo(z);
      if (d <= rest) {
        f.obj.position.copy(z);
        pfad.shift();
        rest -= d;
      } else {
        const r = z.clone().sub(f.obj.position).normalize();
        f.obj.position.addScaledVector(r, rest);
        let diff = Math.atan2(r.x, r.z) - f.obj.rotation.y;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        f.obj.rotation.y += diff * Math.min(1, dt * 10);
        rest = 0;
      }
    }
    const s = Math.sin(f.t * (7 + 4 * tempo));
    const weit = 0.35 + 0.25 * tempo;
    f.beine[0]!.rotation.x = s * weit;
    f.beine[1]!.rotation.x = -s * weit;
    f.arme[0]!.rotation.x = -s * weit * 0.85;
    f.arme[1]!.rotation.x = s * weit * 0.85;
    f.arme[0]!.rotation.z = 0;
    f.arme[1]!.rotation.z = 0;
    f.koerper.position.y = Math.abs(s) * 0.04;
    f.koerper.rotation.x = 0.05 * tempo;
    f.koerper.rotation.z = s * 0.035;
    f.koerper.scale.y = 1;
    f.kopf.rotation.set(-0.03, Math.sin(f.t * 0.7) * 0.25, -s * 0.03);
  }

  treffer(ray: THREE.Raycaster): { art: 'figur'; laufId: string } | { art: 'buergermeister' } | null {
    const h = ray.intersectObjects(this.gruppe.children.filter((o) => o !== this.kulisse), true)[0];
    let o: THREE.Object3D | null = h?.object ?? null;
    while (o && !o.userData.figur && !o.userData.buergermeister) o = o.parent;
    if (!o) return null;
    return o.userData.buergermeister ? { art: 'buergermeister' } : { art: 'figur', laufId: o.userData.figur as string };
  }

  daten(laufId: string) {
    return this.agenten.get(laufId)?.daten ?? null;
  }
  buergermeisterLauf() {
    return this.bm?.laeuft ?? null;
  }

  /** Weltposition (für Tests und die Infokarte) */
  position(laufId: string | 'buergermeister'): THREE.Vector3 | null {
    if (laufId === 'buergermeister') return this.bm?.obj.visible ? this.bm.obj.position.clone().setY(0.5) : null;
    const a = this.agenten.get(laufId);
    return a ? a.obj.position.clone().setY(0.5) : null;
  }
  objekt(laufId: string | 'buergermeister'): THREE.Object3D | null {
    return (laufId === 'buergermeister' ? this.bm?.obj : this.agenten.get(laufId)?.obj) ?? null;
  }
  /** Blickrichtung der Figur (Drehung um y) – für Nahaufnahmen */
  richtung(laufId: string | 'buergermeister'): number {
    const o = laufId === 'buergermeister' ? this.bm?.obj : this.agenten.get(laufId)?.obj;
    return o?.rotation.y ?? 0;
  }
  anzahl() {
    return [...this.agenten.values()].filter((a) => a.phase !== 'weg').length;
  }
  unterwegs() {
    return [...this.agenten.values()].some((a) => a.phase === 'hin' || a.phase === 'zurueck');
  }
}
