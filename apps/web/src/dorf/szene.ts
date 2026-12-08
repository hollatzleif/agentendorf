import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { DEKO_GROESSE, GRUNDSTUECK, belegungBerechnen, feldSchluessel, type DorfBluete, type DorfLayout, type DorfStatus, type DorfWetter, type Gebaeude, type WetterArt } from '@dorf/shared';
import { Bausatz, entsorgen, lebenStand, type Leben, glas, glasMaterialien, ikosaeder, leuchtMaterialien, material, zufallAus } from './bausatz';
import { BODEN, FELD, KIRCHTURM_MASSE, PLATZ, RASEN_FARBEN, modellArt, type Modell } from './modelle';
import { Gelaende, feldMitte, strassenUndWasser, wasserFreigeben, wasserTick, type Grenzen } from './gelaende';
import { Figuren } from './figuren';
import { blase, namensschild, type BlasenArt } from './blasen';
import { wegFinden } from './wege';
import { Niederschlag, TRUEBUNG, wetterArtVon } from './wetter';
import { stil, stilJahreszeit, stilModell } from './stil';
import type { Anker, Fahrzeug, Umland } from './stil/typ';
import { BLUETE_BILD, Blumen, Fahne, Feuerwerk, blueteVon, wiesenToenung, type BlueteStufe } from './bluete';
import { FokusLicht, Tafel, tagVon } from './tag';

const schneeDaecher = new Map<string, THREE.MeshStandardMaterial>();
function schneeDach(m: THREE.MeshStandardMaterial) {
  let s = schneeDaecher.get(m.uuid);
  if (!s) {
    s = m.clone();
    s.color.lerp(new THREE.Color('#f2f6f9'), 0.62);
    schneeDaecher.set(m.uuid, s);
  }
  return s;
}

export type SzeneTreffer =
  | { art: 'gebaeude'; id: string }
  | { art: 'figur'; laufId: string }
  | { art: 'buergermeister' }
  | { art: 'feld'; x: number; z: number };

/** Schnittstelle für den Bau-Modus (bauen.ts). zeigerRunter → true = Geste übernehmen (keine Kamerabewegung). */
export interface BauHandler {
  zeigerRunter(t: SzeneTreffer | null, feld: [number, number] | null, e: PointerEvent): boolean;
  zeigerBewegt(feld: [number, number] | null, e: PointerEvent, gezogen: boolean): void;
  zeigerHoch(feld: [number, number] | null, e: PointerEvent): void;
}

export interface SzeneDaten {
  gebaeude: Gebaeude[];
  layout: DorfLayout;
  status?: DorfStatus;
}

interface GebaeudeEintrag {
  schluessel: string;
  modell: Modell & { anker?: Anker };
  huelle: THREE.Group;
  pick: THREE.Mesh;
  schild: THREE.Sprite;
  blasen: THREE.Group;
  blasenSchluessel: string;
  rauch: Rauch[];
  rot: boolean;
  /** nachts helle Fenster? (bei niedriger Blüte sind in manchen Häusern nur wenige Lichter an) */
  hell: boolean;
}

const DREH = (d: number) => (d * Math.PI) / 2;
const ROT = material('#e0402f');
const ROT_DUNKEL = material('#c4321f');

class Rauch {
  readonly gruppe = new THREE.Group();
  private puffs: { m: THREE.Mesh; t: number }[] = [];
  constructor(pos: THREE.Vector3, statisch: boolean) {
    this.gruppe.position.copy(pos);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(ikosaeder(0.2, 1), new THREE.MeshStandardMaterial({ color: stil().himmel.rauch ?? '#f4f4f4', roughness: 1, transparent: true, depthWrite: false }));
      this.gruppe.add(m);
      this.puffs.push({ m, t: i / 6 });
    }
    this.tick(0, statisch);
  }
  tick(dt: number, statisch = false) {
    for (const p of this.puffs) {
      if (!statisch) p.t = (p.t + dt * 0.28) % 1;
      const t = p.t;
      p.m.position.set(Math.sin(t * 5 + p.t) * 0.12 + t * 0.35, t * 1.9, -t * 0.15);
      p.m.scale.setScalar(0.55 + t * 1.4);
      (p.m.material as THREE.MeshStandardMaterial).opacity = Math.min(1, t * 6) * (1 - t) * 0.95;
    }
  }
  entsorgen() {
    for (const p of this.puffs) (p.m.material as THREE.Material).dispose();
  }
}

/** Weicher, runder Lichtschein (für Laternen) */
function lichtTextur() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const k = c.getContext('2d')!;
  const g = k.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,240,200,0.55)');
  g.addColorStop(1, 'rgba(255,220,150,0)');
  k.fillStyle = g;
  k.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Ziehende Wolken am Rand und ein paar kreisende Vögel */
class Himmel {
  readonly gruppe = new THREE.Group();
  private wolken: { obj: THREE.Group; v: number }[] = [];
  private voegel: { obj: THREE.Group; r: number; v: number; phase: number; hoehe: number; fluegel: THREE.Mesh[] }[] = [];
  private wolkenMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, flatShading: true, transparent: true, opacity: 0.92 });
  private wolkenFarbe = stil().himmel.wolken;
  private fische = stil().himmel.voegel === 'fische';
  private eigene: THREE.Material[] = [];
  constructor(private mitte: THREE.Vector3) {
    const rnd = zufallAus('himmel');
    const tiere = stil().himmel.voegel;
    for (let i = 0; i < (this.wolkenFarbe ? 7 : 0); i++) {
      const g = new THREE.Group();
      const n = 4 + Math.floor(rnd() * 4);
      for (let k = 0; k < n; k++) {
        const m = new THREE.Mesh(ikosaeder(1, 1), this.wolkenMat);
        m.position.set((k - n / 2) * 1.3 + rnd(), rnd() * 0.6, (rnd() - 0.5) * 1.6);
        m.scale.set(1.2 + rnd() * 1.1, 0.8 + rnd() * 0.5, 1 + rnd() * 0.8);
        g.add(m);
      }
      // am Rand des Dorfs, nicht über den Häusern (verdecken nichts)
      const winkel = (i / 7) * Math.PI * 2 + rnd() * 0.5;
      const abstand = 30 + rnd() * 18;
      g.position.set(mitte.x + Math.cos(winkel) * abstand, 9 + rnd() * 5, mitte.z + Math.sin(winkel) * abstand);
      this.gruppe.add(g);
      this.wolken.push({ obj: g, v: 0.5 + rnd() * 0.6 });
    }
    const vogelMat = new THREE.MeshBasicMaterial({ color: tiere && tiere !== 'fische' ? tiere : '#4a5a78', side: THREE.DoubleSide });
    this.eigene.push(vogelMat);
    // E270 (unter Wasser): bunte Fische, die tiefer und enger kreisen – Körper + Schwanzflosse, die schlägt
    const fischFarben = ['#ff8c42', '#ffd23d', '#5ad1e6', '#ff5a8a', '#b07cff', '#7be07b'];
    for (let i = 0; i < (this.fische ? 9 : 0); i++) {
      const mat = new THREE.MeshStandardMaterial({ color: fischFarben[i % fischFarben.length]!, roughness: 0.5, flatShading: true });
      this.eigene.push(mat);
      const g = new THREE.Group();
      const leib = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), mat);
      leib.scale.set(1.7, 0.9, 0.5);
      // Blick in Flugrichtung: die Gruppe zeigt mit +z nach außen, geschwommen wird quer dazu
      leib.rotation.y = Math.PI / 2;
      const flosse = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.22), new THREE.MeshBasicMaterial({ color: fischFarben[i % fischFarben.length]!, side: THREE.DoubleSide }));
      this.eigene.push(flosse.material as THREE.Material);
      flosse.geometry.translate(0.1, 0, 0);
      flosse.position.z = 0.24;
      flosse.rotation.y = -Math.PI / 2;
      g.add(leib, flosse);
      this.gruppe.add(g);
      this.voegel.push({ obj: g, r: 5 + rnd() * 16, v: (0.12 + rnd() * 0.1) * (i % 2 ? 1 : -1), phase: rnd() * 6, hoehe: 2.6 + rnd() * 5, fluegel: [flosse] });
    }
    for (let i = 0; i < (tiere && !this.fische ? 4 : 0); i++) {
      const g = new THREE.Group();
      const fluegel: THREE.Mesh[] = [];
      for (const s of [-1, 1]) {
        const f = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.1), vogelMat);
        f.geometry.translate(s * 0.16, 0, 0);
        g.add(f);
        fluegel.push(f);
      }
      this.gruppe.add(g);
      this.voegel.push({ obj: g, r: 8 + rnd() * 14, v: 0.18 + rnd() * 0.12, phase: rnd() * 6, hoehe: 9 + rnd() * 4, fluegel });
    }
    this.tick(0);
  }
  tick(dt: number, t = 0) {
    for (const w of this.wolken) {
      // langsam um das Dorf herum treiben
      const dx = w.obj.position.x - this.mitte.x;
      const dz = w.obj.position.z - this.mitte.z;
      const r = Math.hypot(dx, dz);
      const a = Math.atan2(dz, dx) + (w.v * dt) / r;
      w.obj.position.x = this.mitte.x + Math.cos(a) * r;
      w.obj.position.z = this.mitte.z + Math.sin(a) * r;
    }
    for (const v of this.voegel) {
      v.phase += v.v * dt;
      v.obj.position.set(this.mitte.x + Math.cos(v.phase) * v.r, v.hoehe + Math.sin(v.phase * 3) * 0.4, this.mitte.z + Math.sin(v.phase) * v.r);
      v.obj.rotation.y = -v.phase + (v.v < 0 ? Math.PI : 0);
      if (this.fische) {
        v.fluegel[0]!.rotation.y = -Math.PI / 2 + Math.sin(t * 7 + v.r) * 0.5;
        continue;
      }
      const schlag = Math.sin(t * 9 + v.r) * 0.6;
      v.fluegel[0]!.rotation.z = schlag;
      v.fluegel[1]!.rotation.z = -schlag;
    }
  }
  entsorgen() {
    this.gruppe.traverse((x) => {
      // Wolken nutzen die zwischengespeicherte Grundform (nicht entsorgen), die Vogel-Flügel eigene Flächen
      if (x instanceof THREE.Mesh && (x.geometry.type === 'PlaneGeometry' || x.geometry.type === 'SphereGeometry')) x.geometry.dispose();
    });
    this.wolkenMat.dispose();
    for (const m of this.eigene) m.dispose();
  }
  nacht(dunkel: number, truebung = 0) {
    this.wolkenMat.color.set(this.wolkenFarbe ?? '#ffffff').lerp(new THREE.Color('#8b95a3'), truebung).lerp(new THREE.Color('#3a4560'), dunkel * 0.8);
    for (const v of this.voegel) v.obj.visible = this.fische || dunkel < 0.5;
  }
}

class Autos {
  readonly gruppe = new THREE.Group();
  private liste: { obj: THREE.Group; fz: Fahrzeug; von: [number, number]; nach: [number, number]; vor: [number, number] | null; t: number; v: number }[] = [];
  private s = new Set<string>();
  constructor(strassen: [number, number][]) {
    this.s = new Set(strassen.map(([x, z]) => feldSchluessel(x, z)));
    const rnd = zufallAus(`autos${strassen.length}`);
    const n = Math.min(8, Math.floor(strassen.length / 10));
    const farben = stil().fahrzeugFarben;
    for (let i = 0; i < n; i++) {
      const start = strassen[Math.floor(rnd() * strassen.length)]!;
      const nach = this.nachbar(start, null, rnd) ?? start;
      const fz = stil().fahrzeug(farben[i % farben.length]!, i);
      const obj = fz.obj;
      this.gruppe.add(obj);
      this.liste.push({ obj, fz, von: start, nach, vor: null, t: rnd(), v: 1.8 + rnd() * 0.8 });
    }
  }
  private nachbar(f: [number, number], vor: [number, number] | null, rnd = Math.random): [number, number] | null {
    const n = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const)
      .map(([dx, dz]) => [f[0] + dx, f[1] + dz] as [number, number])
      .filter(([x, z]) => this.s.has(feldSchluessel(x, z)));
    const ohneRueck = n.filter((p) => !vor || p[0] !== vor[0] || p[1] !== vor[1]);
    const w = ohneRueck.length ? ohneRueck : n;
    return w.length ? w[Math.floor(rnd() * w.length)]! : null;
  }
  tick(dt: number, zeit = 0) {
    for (const a of this.liste) {
      a.fz.tick?.(zeit, dt);
      a.t += (dt * a.v) / FELD;
      while (a.t >= 1) {
        a.t -= 1;
        const neu = this.nachbar(a.nach, a.von);
        a.vor = a.von;
        a.von = a.nach;
        a.nach = neu ?? a.von;
      }
      const p = feldMitte(...a.von).lerp(feldMitte(...a.nach), a.t);
      const r = new THREE.Vector3(a.nach[0] - a.von[0], 0, a.nach[1] - a.von[1]);
      if (r.lengthSq() > 0) {
        // Rechtsverkehr: Spur rechts der Fahrtrichtung
        p.add(new THREE.Vector3(-r.z, 0, r.x).multiplyScalar(0.27));
        const ziel = Math.atan2(-r.z, r.x);
        let diff = ziel - a.obj.rotation.y;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        a.obj.rotation.y += diff * Math.min(1, dt * 8);
      }
      a.obj.position.set(p.x, 0.05, p.z);
    }
  }
}

export interface KameraStand {
  ziel: [number, number, number];
  pos: [number, number, number];
}

/** Kamera: Normal schaut man schräg von oben; mit der mittleren Maustaste (freie Sicht) bis knapp über den Horizont */
const SZENE_KIPP_NORMAL = 1.2;
const SZENE_KIPP_FREI = 1.5;
const SZENE_NAH_NORMAL = 7;
const SZENE_NAH_FREI = 2.5;
const SZENE_MIN_HOEHE = 0.6;

export class DorfSzene {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private kamera: THREE.PerspectiveCamera;
  private steuerung: OrbitControls;
  private sonne: THREE.DirectionalLight;
  private himmel: THREE.HemisphereLight;
  private sterne: THREE.Points;
  private tag = 1; // 1 = heller Tag, 0 = Nacht
  private sonnenRichtung = new THREE.Vector3(-0.55, 1, 0.42);
  private uhrTakt: ReturnType<typeof setInterval>;
  private stadt = new THREE.Group();
  private blasenEbene = new THREE.Group();
  private gebaeude = new Map<string, GebaeudeEintrag>();
  private statisch: { schluessel: string; gruppe: THREE.Group } | null = null;
  private gelaende: { schluessel: string; g: Gelaende } | null = null;
  private freiAn = false;
  private autos: Autos | null = null;
  private himmelsGruppe: Himmel | null = null;
  /** E270: Wahrzeichen des Stils außerhalb des Dorfs (Stadtmauer, Planeten …) */
  private umland: { schluessel: string; u: Umland } | null = null;
  private leben: Leben[] = [];
  private lebenGesehen = -1;
  /** Lichtschein der Laternen (nachts sichtbar) */
  private lichter = new THREE.Group();
  private lichtMat: THREE.SpriteMaterial | null = null;
  private figuren: Figuren;
  private raster: THREE.LineSegments | null = null;
  private markierung: THREE.InstancedMesh;
  private daten: SzeneDaten | null = null;
  private strassenSet = new Set<string>();
  private grenzen: Grenzen = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };
  private uhr = new THREE.Clock();
  private dunkel = 0;
  // Wetter (vom Server oder ?wetter=…)
  private wetterArt: WetterArt = wetterArtVon(undefined);
  private niederschlag: Niederschlag | null = null;
  private blitz = { naechster: 4, rest: 0 };
  private konfetti: { obj: THREE.Points; v: Float32Array; t: number }[] = [];
  // Blüte (E112): vom Server oder ?bluete=…/?fahne/?feuerwerk
  private bluete: DorfBluete | undefined;
  private blumen: Blumen | null = null;
  private fahne: Fahne | null = null;
  private feuerwerk: Feuerwerk | null = null;
  // Der Tag im Dorf (E131): Tafel am Marktplatz, Fokus-Licht am Kirchturm – vom Server oder ?tafel=…/?fokus=…
  private tafel: Tafel | null = null;
  private fokusLicht: FokusLicht | null = null;
  /** Fensterglas für Häuser, in denen nachts nur wenig Licht brennt */
  private glasMatt: THREE.MeshStandardMaterial | null = null;
  private schmutzig = true;
  private laeuft = true;
  private raf = 0;
  private beobachter: ResizeObserver;
  private zeiger: { x: number; y: number; zeit: number; id: number } | null = null;
  private bauZieht = false;
  private kameraAnimation: { von: number; nach: number; t: number } | null = null;
  /** zuletzt gestellte Minute der Turmuhren */
  private uhrMinute = -1;
  bau: BauHandler | null = null;
  /** angetipptes Gebäude: goldener Rahmen + kurzer Hüpfer */
  private auswahl: { id: string; rahmen: THREE.Group; t: number } | null = null;
  /** Software-Grafik (z. B. Testbrowser, sehr alte Geräte): nur bei Änderungen zeichnen, keine Daueranimation */
  readonly sparsam: boolean;
  private voll = false;

  constructor(
    private el: HTMLElement,
    private o: { reduziert: boolean; handy: boolean; onKlick: (t: SzeneTreffer) => void; kamera?: KameraStand | null },
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, o.handy ? 1.75 : 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.setAttribute('aria-label', 'Das Dorf in 3D – Gebäude und Figuren anklickbar');
    el.appendChild(this.renderer.domElement);
    const gl = this.renderer.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    this.sparsam = /swiftshader|llvmpipe|software/i.test(info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '') && !new URLSearchParams(location.search).has('animiert');
    // ?voll: auch mit Software-Grafik volle Qualität (für Bildschirmfotos), aber weiter nur bei Änderungen zeichnen
    this.voll = new URLSearchParams(location.search).has('voll');
    if (this.sparsam && !this.voll) this.renderer.setPixelRatio(1);

    this.scene.background = new THREE.Color('#bfe2f3');
    this.scene.fog = new THREE.Fog('#cfe7f2', 60, 140);
    this.himmel = new THREE.HemisphereLight('#d8f0ff', '#5d8a3a', 1.35);
    this.scene.add(this.himmel);
    this.sonne = new THREE.DirectionalLight('#fff0d0', 2.6);
    this.sonne.castShadow = true;
    const ms = o.handy ? 2048 : 4096;
    this.sonne.shadow.mapSize.set(ms, ms);
    this.sonne.shadow.bias = -0.0004;
    this.sonne.shadow.normalBias = 0.02;
    this.scene.add(this.sonne, this.sonne.target);
    // Sterne auf einer Halbkugel – nur nachts sichtbar
    {
      const rnd = zufallAus('sterne');
      const pos: number[] = [];
      for (let i = 0; i < 700; i++) {
        const a = rnd() * Math.PI * 2;
        const h = 0.15 + rnd() * 0.85;
        const r = Math.sqrt(1 - h * h);
        pos.push(Math.cos(a) * r * 180, h * 180, Math.sin(a) * r * 180);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      this.sterne = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 1.4, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
      this.sterne.renderOrder = -1;
      this.scene.add(this.sterne);
    }
    this.scene.add(this.stadt, this.blasenEbene, this.lichter);

    this.kamera = new THREE.PerspectiveCamera(o.handy ? 38 : 30, 1, 0.3, 400);
    this.zeigerEinrichten();
    this.steuerung = new OrbitControls(this.kamera, this.renderer.domElement);
    this.steuerung.enableDamping = !o.reduziert && !this.sparsam;
    this.steuerung.dampingFactor = 0.12;
    this.steuerung.screenSpacePanning = false;
    this.steuerung.minDistance = SZENE_NAH_NORMAL;
    this.steuerung.maxDistance = 90;
    this.steuerung.minPolarAngle = 0.35;
    this.steuerung.maxPolarAngle = SZENE_KIPP_NORMAL;
    // Mittlere Maustaste (Leifs Wunsch): frei um das Dorf drehen und bis fast auf Augenhöhe kippen, näher heran;
    // Shift + mittlere Taste verschiebt (OrbitControls: ROTATE mit Shift/Strg = PAN). Zoomen weiter mit dem Mausrad.
    this.steuerung.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.ROTATE, RIGHT: THREE.MOUSE.ROTATE };
    this.steuerung.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
    this.steuerung.zoomToCursor = true;
    this.steuerung.addEventListener('change', () => {
      this.zielBegrenzen();
      this.ueberBoden();
      this.schmutzig = true;
    });
    if (o.kamera) {
      this.steuerung.target.set(...o.kamera.ziel);
      this.kamera.position.set(...o.kamera.pos);
    }

    const geo = new THREE.PlaneGeometry(FELD * 0.94, FELD * 0.94);
    geo.rotateX(-Math.PI / 2);
    this.markierung = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.45, depthWrite: false }), 64);
    this.markierung.count = 0;
    this.markierung.renderOrder = 5;
    this.scene.add(this.markierung);

    this.figuren = new Figuren(
      {
        platz: (id, slot) => this.platz(id, slot),
        weg: (a, b) => this.weg(a, b),
        gebaeude: () => [...this.gebaeude.keys()].filter((id) => this.daten?.layout.gebaeude[id]),
      },
      o.reduziert || this.sparsam,
    );
    this.scene.add(this.figuren.gruppe);

    this.beobachter = new ResizeObserver(() => this.groesse());
    this.beobachter.observe(el);
    this.groesse();
    document.addEventListener('visibilitychange', this.sichtbarkeit);
    this.tageszeitSetzen();
    this.uhrTakt = setInterval(() => this.tageszeitSetzen(), 60_000);
    this.schleife();
  }

  // ---- Daten → Szene ----------------------------------------------------------------------------

  setzen(d: SzeneDaten) {
    const erstes = !this.daten;
    this.daten = d;
    const sichtbar = d.gebaeude.filter((g) => d.layout.gebaeude[g.id]);
    this.grenzenBerechnen(d.layout);
    this.wetterSetzen(d.status?.wetter);

    // Gelände nur neu, wenn sich die Grenzen deutlich ändern
    const gk = `${Math.round(this.grenzen.minX / 10)},${Math.round(this.grenzen.maxX / 10)},${Math.round(this.grenzen.minZ / 10)},${Math.round(this.grenzen.maxZ / 10)}`;
    if (this.gelaende?.schluessel !== gk) {
      if (this.gelaende) {
        this.scene.remove(this.gelaende.g.gruppe);
        this.gelaende.g.entsorgen();
      }
      const g = new Gelaende(this.grenzen, { baeume: this.sparsam && !this.voll ? 500 : this.o.handy ? 1500 : 3200 });
      this.scene.add(g.gruppe);
      this.gelaende = { schluessel: gk, g };
      if (this.himmelsGruppe) {
        this.scene.remove(this.himmelsGruppe.gruppe);
        this.himmelsGruppe.entsorgen();
      }
      this.himmelsGruppe = new Himmel(new THREE.Vector3((this.grenzen.minX + this.grenzen.maxX) / 2, 0, (this.grenzen.minZ + this.grenzen.maxZ) / 2));
      this.scene.add(this.himmelsGruppe.gruppe);
    }

    // Gebäude (Modelle werden nur bei geänderter Art neu gebaut)
    const ids = new Set(sichtbar.map((g) => g.id));
    for (const [id, e] of this.gebaeude) if (!ids.has(id)) this.gebaeudeEntfernen(id, e);
    for (const g of sichtbar) {
      const schluessel = `${modellArt(g)}|${g.name}`;
      let e = this.gebaeude.get(g.id);
      if (e && e.schluessel !== schluessel) {
        this.gebaeudeEntfernen(g.id, e);
        e = undefined;
      }
      if (!e) e = this.gebaeudeAnlegen(g, schluessel);
      const p = d.layout.gebaeude[g.id]!;
      this.gebaeudePlatzieren(e, p.x, p.z, p.dreh);
    }

    // Straßen, Wasser, Deko
    const { belegung } = belegungBerechnen(d.layout);
    const sk = JSON.stringify([d.layout.strassen, d.layout.wasser, d.layout.deko, Object.values(d.layout.gebaeude).map((g) => [g.x, g.z, g.dreh])]);
    if (this.statisch?.schluessel !== sk) {
      if (this.statisch) {
        this.stadt.remove(this.statisch.gruppe);
        wasserFreigeben(this.statisch.gruppe);
        entsorgen(this.statisch.gruppe);
      }
      const b = new Bausatz();
      strassenUndWasser(b, d.layout.strassen, d.layout.wasser, (x, z) => belegung.get(feldSchluessel(x, z))?.art !== 'gebaeude');
      const rnd = zufallAus('deko');
      for (const k of d.layout.deko) {
        // Mitte der belegten Fläche (Häuschen: 2 × 2 Felder)
        const n = DEKO_GROESSE[k.art] ?? 1;
        stil().deko[k.art](b, (k.x + n / 2) * FELD, (k.z + n / 2) * FELD, DREH(k.dreh), rnd);
      }
      const lichterDerDeko = [...b.lichter];
      const gruppe = b.fertig();
      // Winter: Schnee auch auf den Dächern der Häuschen
      if (stilJahreszeit() === 'winter')
        gruppe.traverse((m) => {
          if (m instanceof THREE.Mesh && (m.name === 'dach' || m.name === 'dach2')) m.material = schneeDach(m.material as THREE.MeshStandardMaterial);
        });
      this.stadt.add(gruppe);
      this.statisch = { schluessel: sk, gruppe };
      // Lichtschein für jede Laterne der Deko (Positionen hat der Bausatz mitgeschrieben)
      this.lichter.clear();
      for (const l of lichterDerDeko) this.lichter.add(this.lichtSprite(l.pos, l.groesse));
      this.strassenSet = new Set(d.layout.strassen.map(([x, z]) => feldSchluessel(x, z)));
      if (this.autos) {
        this.scene.remove(this.autos.gruppe);
        entsorgen(this.autos.gruppe);
      }
      this.autos = null;
      if (!this.o.reduziert && !this.sparsam && d.layout.strassen.length >= 10) {
        this.autos = new Autos(d.layout.strassen);
        this.scene.add(this.autos.gruppe);
      }
      this.figuren.bewohnerSetzen(this.o.reduziert || this.sparsam ? 0 : this.o.handy ? 5 : 10);
      this.figuren.neuPlatzieren();
      // Blumen stehen nur auf freien Feldern → mit dem Layout neu verteilen
      this.blumenWeg();
    }
    this.umlandSetzen(d.layout, gk);

    this.blueteSetzen(d.status?.bluete);
    this.tagSetzen(d.status);
    this.statusSetzen(d.status);
    this.tageszeitSetzen();
    this.uhrStellen();
    if (erstes && !this.o.kamera) this.zentrieren(false);
    this.schmutzig = true;
  }

  /** E270: Wahrzeichen des Stils rund ums Dorf – neu, wenn sich Gelände oder die Straßen am Dorfrand ändern (Tore) */
  private umlandSetzen(l: DorfLayout, gk: string) {
    const bauen = stil().umland;
    if (!bauen || !this.gelaende) return;
    const { minX, maxX, minZ, maxZ } = this.grenzen;
    // je Dorfseite EIN Ausgang: die Straße, die dieser Seite am nächsten kommt (bei mehreren die mittigste)
    const ausgaenge: { x: number; z: number; dx: number; dz: number }[] = [];
    if (l.strassen.length) {
      const mx = (minX + maxX) / 2;
      const mz = (minZ + maxZ) / 2;
      for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
        const wert = ([x, z]: [number, number]) => (dx ? dx * x : dz * z);
        const aussen = Math.max(...l.strassen.map(wert));
        const kandidaten = l.strassen.filter((f) => wert(f) === aussen).map(([x, z]) => feldMitte(x, z));
        const best = kandidaten.sort((a, b) => (dx ? Math.abs(a.z - mz) - Math.abs(b.z - mz) : Math.abs(a.x - mx) - Math.abs(b.x - mx)))[0]!;
        ausgaenge.push({ x: best.x, z: best.z, dx, dz });
      }
    }
    const schluessel = `${gk}|${minX},${maxX},${minZ},${maxZ}|${ausgaenge.map((a) => `${a.x},${a.z},${a.dx},${a.dz}`).join(';')}`;
    if (this.umland?.schluessel === schluessel) return;
    this.umlandWeg();
    const gel = this.gelaende.g;
    try {
      const u = bauen({
        grenzen: { ...this.grenzen },
        mitte: new THREE.Vector3((minX + maxX) / 2, 0, (minZ + maxZ) / 2),
        hoehe: (x, z) => gel.hoehe(x, z),
        seen: gel.seen.map((s) => ({ ...s })),
        ausgaenge,
        rnd: zufallAus('umland'),
        sparsam: (this.sparsam && !this.voll) || this.o.handy,
      });
      u.gruppe.traverse((o) => {
        o.raycast = () => undefined; // Wahrzeichen sind Kulisse – nie anklickbar
      });
      this.scene.add(u.gruppe);
      u.nacht?.(this.dunkel);
      this.umland = { schluessel, u };
    } catch (e) {
      console.error('Umland des Dorf-Stils ließ sich nicht bauen', e);
    }
  }

  private umlandWeg() {
    if (!this.umland) return;
    this.scene.remove(this.umland.u.gruppe);
    this.umland.u.entsorgen?.();
    this.umland = null;
  }

  private grenzenBerechnen(l: DorfLayout) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    const feld = (x: number, z: number) => {
      minX = Math.min(minX, x * FELD);
      maxX = Math.max(maxX, (x + 1) * FELD);
      minZ = Math.min(minZ, z * FELD);
      maxZ = Math.max(maxZ, (z + 1) * FELD);
    };
    for (const g of Object.values(l.gebaeude)) {
      feld(g.x, g.z);
      feld(g.x + GRUNDSTUECK - 1, g.z + GRUNDSTUECK - 1);
    }
    for (const [x, z] of [...l.strassen, ...l.wasser]) feld(x, z);
    for (const d of l.deko) feld(d.x, d.z);
    if (!Number.isFinite(minX)) {
      minX = -10;
      maxX = 10;
      minZ = -10;
      maxZ = 10;
    }
    this.grenzen = { minX, maxX, minZ, maxZ };
  }

  private gebaeudeAnlegen(g: Gebaeude, schluessel: string): GebaeudeEintrag {
    const modell = stilModell(g);
    // Winter: Schnee auf den Dächern (aufgehellte Dachfarbe; das rote Frist-Dach geht weiterhin vor)
    if (stilJahreszeit() === 'winter')
      modell.gruppe.traverse((m) => {
        if (m instanceof THREE.Mesh && (m.name === 'dach' || m.name === 'dach2')) m.material = schneeDach(m.material as THREE.MeshStandardMaterial);
      });
    const huelle = new THREE.Group();
    huelle.add(modell.gruppe);
    for (const l of modell.lichter) modell.gruppe.add(this.lichtSprite(l.pos, l.groesse));
    const pick = new THREE.Mesh(new THREE.BoxGeometry(PLATZ, modell.hoehe, PLATZ), new THREE.MeshBasicMaterial({ visible: false }));
    pick.position.y = modell.hoehe / 2;
    pick.userData = { gebaeude: g.id };
    huelle.add(pick);
    this.stadt.add(huelle);
    const schild = namensschild(g.status === 'geschlossen' || g.fehler ? `${g.name} (bald)` : g.name);
    schild.userData = { gebaeude: g.id };
    this.blasenEbene.add(schild);
    const blasen = new THREE.Group();
    this.blasenEbene.add(blasen);
    const e: GebaeudeEintrag = { schluessel, modell, huelle, pick, schild, blasen, blasenSchluessel: '', rauch: [], rot: false, hell: true };
    this.gebaeude.set(g.id, e);
    return e;
  }

  private gebaeudeEntfernen(id: string, e: GebaeudeEintrag) {
    if (this.fahne && this.fahne.gruppe.parent === e.modell.gruppe) {
      e.modell.gruppe.remove(this.fahne.gruppe);
      this.fahne.entsorgen();
      this.fahne = null;
    }
    // Tafel und Fokus-Licht hängen am Modell: vor dem Abreißen lösen (eigene Texturen/Materialien)
    if (this.tafel?.gruppe.parent === e.modell.gruppe) this.tafelWeg();
    if (this.fokusLicht?.gruppe.parent === e.modell.gruppe) this.fokusWeg();
    this.stadt.remove(e.huelle);
    this.blasenEbene.remove(e.schild, e.blasen);
    for (const r of e.rauch) r.entsorgen();
    entsorgen(e.huelle);
    (e.schild.material as THREE.SpriteMaterial).map?.dispose();
    e.schild.material.dispose();
    this.gebaeude.delete(id);
  }

  private gebaeudePlatzieren(e: GebaeudeEintrag, x: number, z: number, dreh: number) {
    const mitte = new THREE.Vector3((x + GRUNDSTUECK / 2) * FELD, 0, (z + GRUNDSTUECK / 2) * FELD);
    e.huelle.position.copy(mitte);
    e.huelle.rotation.y = DREH(dreh);
    const vorn = new THREE.Vector3(0, 0, PLATZ / 2 + 0.1).applyAxisAngle(new THREE.Vector3(0, 1, 0), DREH(dreh));
    e.schild.position.copy(mitte).add(vorn).setY(0.55);
    e.blasen.position.copy(mitte).setY(e.modell.hoehe);
  }

  private lichtSprite(pos: THREE.Vector3, groesse: number) {
    if (!this.lichtMat) {
      this.lichtMat = new THREE.SpriteMaterial({ map: lichtTextur(), color: '#ffd27a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
      this.lichtMat.userData.geteilt = true; // gehört allen Lampen – beim Abreißen eines Gebäudes nicht entsorgen
    }
    const sp = new THREE.Sprite(this.lichtMat);
    sp.position.copy(pos);
    sp.scale.setScalar(groesse);
    sp.raycast = () => undefined; // nicht anklickbar
    return sp;
  }

  /** Gebäude hervorheben (Spiel-Auswahl) – null hebt auf */
  waehlen(id: string | null) {
    if (this.auswahl?.id === id) return;
    if (this.auswahl) {
      this.scene.remove(this.auswahl.rahmen);
      this.auswahl.rahmen.traverse((o) => {
        if (o instanceof THREE.Mesh) (o.material as THREE.Material).dispose();
      });
      const alt = this.gebaeude.get(this.auswahl.id);
      if (alt) alt.modell.gruppe.scale.set(1, 1, 1);
      this.auswahl = null;
    }
    const e = id ? this.gebaeude.get(id) : undefined;
    if (id && e) {
      const rahmen = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({ color: '#ffd84a', transparent: true, opacity: 0.9, depthWrite: false });
      const s2 = PLATZ / 2 + 0.06;
      for (const [x, z, w, d] of [[0, s2, PLATZ + 0.24, 0.12], [0, -s2, PLATZ + 0.24, 0.12], [s2, 0, 0.12, PLATZ + 0.24], [-s2, 0, 0.12, PLATZ + 0.24]] as const) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, d), mat);
        m.position.set(x, 0.2, z);
        rahmen.add(m);
      }
      // Eckpfeiler wie Markierungen
      for (const [x, z] of [[s2, s2], [-s2, s2], [s2, -s2], [-s2, -s2]] as const) {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.35, 10), mat);
        m.position.set(x, 0.3, z);
        rahmen.add(m);
      }
      rahmen.position.copy(e.huelle.position);
      rahmen.rotation.y = e.huelle.rotation.y;
      rahmen.renderOrder = 6;
      this.scene.add(rahmen);
      this.auswahl = { id, rahmen, t: 0 };
    }
    this.schmutzig = true;
  }

  /** Vorschau beim Verschieben (ohne Layout zu ändern) */
  vorschau(id: string, x: number, z: number, dreh: number) {
    const e = this.gebaeude.get(id);
    if (!e) return;
    this.gebaeudePlatzieren(e, x, z, dreh);
    this.schmutzig = true;
  }

  private statusSetzen(s: DorfStatus | undefined) {
    for (const [id, e] of this.gebaeude) {
      const st = s?.gebaeude[id];
      const g = this.daten?.gebaeude.find((x) => x.id === id);
      // rotes Dach bei Frist < 3 Tage
      const rot = !!st?.frist;
      if (rot !== e.rot) {
        e.modell.gruppe.traverse((m) => {
          if (!(m instanceof THREE.Mesh) || (m.name !== 'dach' && m.name !== 'dach2')) return;
          m.userData.orig ??= m.material;
          m.material = rot ? (m.name === 'dach' ? ROT : ROT_DUNKEL) : m.userData.orig;
        });
        e.rot = rot;
      }
      // Rauch, wenn ein Agent arbeitet
      const raucht = (st?.arbeitet ?? 0) > 0;
      if (raucht && !e.rauch.length) {
        for (const p of e.modell.rauch) {
          const r = new Rauch(p, this.o.reduziert || this.sparsam);
          e.modell.gruppe.add(r.gruppe);
          e.rauch.push(r);
        }
      } else if (!raucht && e.rauch.length) {
        for (const r of e.rauch) {
          e.modell.gruppe.remove(r.gruppe);
          r.entsorgen();
        }
        e.rauch = [];
      }
      // Blasen: Brief (Freigabe), Baustelle (Aufgaben), Uhr (Frist), Fehler (gebaeude.md kaputt)
      const arten: BlasenArt[] = [];
      if (g?.fehler) arten.push('fehler');
      if (st?.freigaben) arten.push('brief');
      if (st?.aufgaben) arten.push('baustelle');
      if (st?.frist) arten.push('uhr');
      const k = arten.join(',');
      if (k !== e.blasenSchluessel) {
        e.blasen.clear();
        arten.forEach((a, i) => {
          const b = blase(a, 1.5);
          b.position.x = (i - (arten.length - 1) / 2) * 1.6;
          b.userData.gebaeude = id;
          e.blasen.add(b);
        });
        e.blasenSchluessel = k;
      }
    }
    this.figuren.aktualisieren(s?.figuren ?? []);
    this.schmutzig = true;
  }

  // ---- Orte und Wege für Figuren -----------------------------------------------------------------

  private platz(id: string, slot: number) {
    const p = this.daten?.layout.gebaeude[id];
    if (!p || !this.gebaeude.has(id)) return null;
    const mitte = new THREE.Vector3((p.x + GRUNDSTUECK / 2) * FELD, slot === 4 ? BODEN : 0.16, (p.z + GRUNDSTUECK / 2) * FELD);
    const lokal =
      // Agenten stehen auf dem Gehsteig vor dem Grundstück (dort steht keine Deko), mit Blick zum Haus
      slot === 4 ? new THREE.Vector3(-0.85, 0, PLATZ / 2 - 0.55) : slot === 5 ? new THREE.Vector3(0.0, 0, PLATZ / 2 - 0.15) : new THREE.Vector3(-1.65 + (slot % 4) * 0.75 + (slot % 4 >= 2 ? 0.8 : 0), 0, PLATZ / 2 - 0.2 + Math.floor(slot / 4) * 0.0);
    const pos = mitte.add(lokal.applyAxisAngle(new THREE.Vector3(0, 1, 0), DREH(p.dreh)));
    // Agenten schauen zum Gebäude, der Bürgermeister nach vorn
    return { pos, blick: DREH(p.dreh) + (slot === 4 || slot === 5 ? 0 : Math.PI) };
  }

  private naechsteStrasse(p: THREE.Vector3): [number, number] | null {
    let best: [number, number] | null = null;
    let bd = Infinity;
    for (const k of this.strassenSet) {
      const [x, z] = k.split(',').map(Number) as [number, number];
      const d = feldMitte(x, z).distanceToSquared(p);
      if (d < bd) {
        bd = d;
        best = [x, z];
      }
    }
    return best && bd < 16 * FELD * FELD ? best : null;
  }

  private weg(a: THREE.Vector3, b: THREE.Vector3): THREE.Vector3[] {
    const sa = this.naechsteStrasse(a);
    const sb = this.naechsteStrasse(b);
    if (!sa || !sb) return [b.clone()];
    const felder = wegFinden(sa, sb, (x, z) => this.strassenSet.has(feldSchluessel(x, z)));
    if (!felder) return [b.clone()];
    // Fußgänger gehen am Fahrbahnrand
    const pts = felder.map(([x, z]) => feldMitte(x, z).setY(0.06));
    return [...pts, b.clone()];
  }

  // ---- Tag und Nacht (mitteleuropäische Zeit, Sonnenstand Konstanz) -----------------------------------------------------------

  /** Stunde in Linz (mit Minuten als Bruchteil); ?uhr=22 zum Ausprobieren */
  private linzStunde(ms: number) {
    const vorgabe = new URLSearchParams(location.search).get('uhr');
    if (vorgabe !== null && !Number.isNaN(Number(vorgabe))) return Number(vorgabe);
    const teile = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Vienna', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(ms)).split(':');
    return Number(teile[0]) + Number(teile[1]) / 60;
  }

  /** Wetter vom Server (Wohnort, Standard Konstanz): Licht, Wolken, Nebel, Regen/Schnee, Blitze */
  wetterSetzen(w: DorfWetter | undefined) {
    // E270: Stile ohne Wetter (Weltraum) bleiben klar; unter Wasser steigen statt Regen immer Blasen auf
    const ws = stil().wetter;
    const art = ws === 'normal' ? wetterArtVon(w) : 'klar';
    if (ws === 'blasen') {
      this.wetterArt = art;
      if (!this.niederschlag) {
        this.niederschlag = new Niederschlag('blasen', this.o.handy || this.sparsam ? 250 : 600);
        this.niederschlag.tick(0, 0, this.steuerung.target);
        this.scene.add(this.niederschlag.obj);
        this.zielBegrenzen();
        this.tageszeitSetzen();
      }
      return;
    }
    if (art === this.wetterArt && (this.niederschlag || !['regen', 'niesel', 'schnee', 'gewitter'].includes(art))) return;
    this.wetterArt = art;
    if (this.niederschlag) {
      this.scene.remove(this.niederschlag.obj);
      this.niederschlag.entsorgen();
      this.niederschlag = null;
    }
    if (art === 'regen' || art === 'niesel' || art === 'schnee' || art === 'gewitter') {
      this.niederschlag = new Niederschlag(art, this.o.handy || this.sparsam ? 900 : 2200);
      this.niederschlag.tick(0, 0, this.steuerung.target);
      this.scene.add(this.niederschlag.obj);
    }
    this.zielBegrenzen();
    this.tageszeitSetzen();
  }

  // ---- Blüte (E112): das Dorf zeigt, wie Leifs Woche läuft ---------------------------------------------

  private blumenWeg() {
    if (!this.blumen) return;
    this.scene.remove(this.blumen.mesh);
    this.blumen.entsorgen();
    this.blumen = null;
  }

  /** Blumen, Farben, Fensterlicht, Fahne und Feuerwerk nach der Blüte (Server oder Vorschau aus der Adresse) */
  private blueteSetzen(vomServer: DorfBluete | undefined) {
    const b = blueteVon(vomServer);
    this.bluete = b;
    const bild = BLUETE_BILD[b?.stufe ?? 'gruen'];
    const jz = stilJahreszeit();
    const blumenFarben = stil().gelaende.blumen;
    const animiert = !this.o.reduziert && !this.sparsam;

    // Blumen auf freien Feldern im Dorf und auf den Wiesen ringsum
    if (!this.blumen && this.daten && this.gelaende && blumenFarben !== false) {
      const { belegung } = belegungBerechnen(this.daten.layout);
      const gel = this.gelaende.g;
      const feld = (x: number, z: number) => belegung.get(feldSchluessel(Math.floor(x / FELD), Math.floor(z / FELD)));
      this.blumen = new Blumen(
        {
          grenzen: this.grenzen,
          frei: (x, z) => !feld(x, z) && gel.hoehe(x, z) > -0.05,
          amWeg: (x, z) => {
            for (const dx of [-FELD, 0, FELD]) for (const dz of [-FELD, 0, FELD]) if (feld(x + dx, z + dz)?.art === 'strasse') return true;
            return false;
          },
          hoehe: (x, z) => gel.hoehe(x, z),
        },
        this.sparsam && !this.voll ? 450 : this.o.handy ? 900 : 1600,
        jz,
        blumenFarben,
      );
      this.scene.add(this.blumen.mesh);
    }
    // im Winter blüht wenig – ein paar Winterblüher im Schnee
    this.blumen?.zeigen(bild.blumen * (jz === 'winter' ? 0.4 : 1));

    // sattere (oder ruhigere) Wiesen; im Winter liegt Schnee, der bleibt weiß
    const ton = wiesenToenung(jz === 'winter' ? 0 : bild.satt);
    for (const f of RASEN_FARBEN) material(f).color.set(f).multiply(ton);
    const boden = this.gelaende?.g.gruppe.getObjectByName('boden');
    // (nur Wiesen: Wüste, Mond oder Meeresgrund werden nicht grüner)
    if (boden instanceof THREE.Mesh && blumenFarben !== false) (boden.material as THREE.MeshStandardMaterial).color.copy(ton);

    // Fenster: je höher die Stufe, desto mehr Häuser sind nachts hell erleuchtet (ohne Angabe: alle)
    const anteil = b ? bild.fenster : 1;
    for (const [id, e] of this.gebaeude) {
      const hell = e.schluessel.startsWith('rathaus|') || zufallAus(`fenster-${id}`)() < anteil;
      if (hell === e.hell) continue;
      const glasHell = glas();
      if (!this.glasMatt) this.glasMatt = glasHell.clone();
      const matt = this.glasMatt;
      e.modell.gruppe.traverse((m) => {
        if (m instanceof THREE.Mesh && (m.material === glasHell || m.material === matt)) m.material = hell ? glasHell : matt;
      });
      e.hell = hell;
    }

    // Fahne vor dem Rathaus, wenn alle Wochenziele erreicht sind
    const rathaus = [...this.gebaeude.values()].find((e) => e.schluessel.startsWith('rathaus|'));
    if (b?.fahne && rathaus) {
      if (!this.fahne) this.fahne = new Fahne();
      if (this.fahne.gruppe.parent !== rathaus.modell.gruppe) {
        this.fahne.gruppe.position.set(...(rathaus.modell.anker?.fahne ?? ([1.82, BODEN, 0.75] as [number, number, number])));
        rathaus.modell.gruppe.add(this.fahne.gruppe);
      }
    } else if (this.fahne) {
      this.fahne.gruppe.removeFromParent();
      this.fahne.entsorgen();
      this.fahne = null;
    }

    // Feuerwerk (heute ≥ 5 erledigt): nur mit Animation – kurz nach dem Laden, dann alle paar Minuten einmal
    if (b?.feuerwerk && animiert) {
      if (!this.feuerwerk) {
        this.feuerwerk = new Feuerwerk(
          () => new THREE.Vector3((this.grenzen.minX + this.grenzen.maxX) / 2, 0, (this.grenzen.minZ + this.grenzen.maxZ) / 2),
          () => Math.max(this.grenzen.maxX - this.grenzen.minX, this.grenzen.maxZ - this.grenzen.minZ),
        );
        this.scene.add(this.feuerwerk.obj);
      }
    } else if (this.feuerwerk) {
      this.scene.remove(this.feuerwerk.obj);
      this.feuerwerk.entsorgen();
      this.feuerwerk = null;
    }
    this.schmutzig = true;
  }

  // ---- Der Tag im Dorf (E131) ---------------------------------------------------------------------------

  private tafelWeg() {
    if (!this.tafel) return;
    this.tafel.gruppe.removeFromParent();
    this.tafel.entsorgen();
    this.tafel = null;
  }

  private fokusWeg() {
    if (!this.fokusLicht) return;
    this.fokusLicht.gruppe.removeFromParent();
    this.fokusLicht.entsorgen();
    this.fokusLicht = null;
  }

  /** Tafel am Marktplatz (To-dos von heute) und warmes Licht am Kirchturm (Pomodoro in der Arbeitsphase) */
  private tagSetzen(status: DorfStatus | undefined) {
    const t = tagVon(status?.tag, status?.fokus);
    const mit = (art: string) => [...this.gebaeude.values()].find((e) => e.schluessel.startsWith(`${art}|`));

    const markt = mit('marktplatz');
    if (t.tag && markt) {
      if (!this.tafel) this.tafel = new Tafel();
      if (this.tafel.gruppe.parent !== markt.modell.gruppe) {
        // vorn rechts am Rand des Platzes, leicht zur Mitte gedreht
        const at = markt.modell.anker?.tafel;
        this.tafel.gruppe.position.set(...(at?.pos ?? ([1.05, BODEN, 2.2] as [number, number, number])));
        this.tafel.gruppe.rotation.y = at?.ry ?? -0.12;
        markt.modell.gruppe.add(this.tafel.gruppe);
        this.schmutzig = true;
      }
      if (this.tafel.schreiben(t.tag)) this.schmutzig = true;
    } else if (this.tafel) {
      this.tafelWeg();
      this.schmutzig = true;
    }

    const turm = mit('kirchturm');
    if (t.fokus && turm) {
      if (!this.fokusLicht) this.fokusLicht = new FokusLicht(turm.modell.anker?.turm ?? KIRCHTURM_MASSE);
      if (this.fokusLicht.gruppe.parent !== turm.modell.gruppe) {
        turm.modell.gruppe.add(this.fokusLicht.gruppe);
        this.fokusLicht.nacht(this.dunkel);
        this.schmutzig = true;
      }
    } else if (this.fokusLicht) {
      this.fokusWeg();
      this.schmutzig = true;
    }
  }

  /** Was vom Tag gerade zu sehen ist (Tests): Text der Tafel (null = keine Tafel) und ob das Fokus-Licht brennt */
  tagStand(): { tafel: string | null; fokus: boolean } {
    return { tafel: this.tafel?.gruppe.parent ? this.tafel.text() : null, fokus: !!this.fokusLicht?.gruppe.parent };
  }

  /** Was von der Blüte gerade zu sehen ist (Tests) */
  blueteStand(): { stufe: BlueteStufe | null; blumen: number; fahne: boolean; feuerwerk: boolean; feuerwerkLaeuft: boolean; feuerwerkRunden: number; helleHaeuser: number; haeuser: number } {
    return {
      stufe: this.bluete?.stufe ?? null,
      blumen: this.blumen?.anzahl() ?? 0,
      fahne: !!this.fahne?.gruppe.parent,
      feuerwerk: !!this.feuerwerk,
      feuerwerkLaeuft: !!this.feuerwerk?.laeuft(),
      feuerwerkRunden: this.feuerwerk?.runden ?? 0,
      helleHaeuser: [...this.gebaeude.values()].filter((e) => e.hell).length,
      haeuser: this.gebaeude.size,
    };
  }

  /** Konfetti über einem Gebäude (ein Agent ist erfolgreich fertig) */
  feiern(id: string) {
    const e = this.gebaeude.get(id);
    if (!e || this.o.reduziert || this.sparsam) return;
    const n = 70;
    const pos = new Float32Array(n * 3);
    const v = new Float32Array(n * 3);
    const farben = new Float32Array(n * 3);
    const c = new THREE.Color();
    const bunt = ['#ffc23d', '#e8413c', '#3b6fd8', '#3fa63a', '#ff8ac0', '#ffffff'];
    for (let i = 0; i < n; i++) {
      pos.set([e.huelle.position.x, e.modell.hoehe + 0.3, e.huelle.position.z], i * 3);
      const w = Math.random() * Math.PI * 2;
      const r = 1 + Math.random() * 2.2;
      v.set([Math.cos(w) * r, 4 + Math.random() * 3, Math.sin(w) * r], i * 3);
      c.set(bunt[i % bunt.length]!);
      farben.set([c.r, c.g, c.b], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(farben, 3));
    const obj = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.22, vertexColors: true, transparent: true, depthWrite: false }));
    obj.frustumCulled = false;
    this.scene.add(obj);
    this.konfetti.push({ obj, v, t: 0 });
    this.schmutzig = true;
  }

  private konfettiTick(dt: number) {
    for (const k of [...this.konfetti]) {
      k.t += dt;
      const p = k.obj.geometry.getAttribute('position') as THREE.BufferAttribute;
      const a = p.array as Float32Array;
      for (let i = 0; i < a.length; i += 3) {
        k.v[i + 1]! -= 9 * dt;
        k.v[i]! *= 1 - dt * 1.2;
        k.v[i + 2]! *= 1 - dt * 1.2;
        a[i]! += k.v[i]! * dt;
        a[i + 1]! = Math.max(0.05, a[i + 1]! + Math.max(k.v[i + 1]!, -2.2) * dt); // flattert langsam herab
        a[i + 2]! += k.v[i + 2]! * dt;
      }
      p.needsUpdate = true;
      (k.obj.material as THREE.PointsMaterial).opacity = Math.min(1, (3 - k.t) / 0.8);
      if (k.t > 3) {
        this.scene.remove(k.obj);
        k.obj.geometry.dispose();
        (k.obj.material as THREE.Material).dispose();
        this.konfetti.splice(this.konfetti.indexOf(k), 1);
      }
    }
  }

  /** Gewitter: ab und zu ein kurzer Blitz (Himmelslicht hell aufflackern lassen) */
  private blitzTick(dt: number) {
    const b = this.blitz;
    if (b.rest > 0) {
      b.rest -= dt;
      if (b.rest <= 0) this.tageszeitSetzen();
      return;
    }
    b.naechster -= dt;
    if (b.naechster <= 0) {
      b.naechster = 5 + Math.random() * 10;
      b.rest = 0.12;
      this.himmel.intensity += 3;
      this.schmutzig = true;
    }
  }

  tageszeitSetzen(ms = Date.now()) {
    const h = this.linzStunde(ms);
    // Sonnenstand für Leifs Wohnort Konstanz (47,7° N, 9,2° O; gleiche Zeitzone wie Linz): Tageslänge grob nach
    // Jahreszeit, Mittag ≈ 12:40 Ortszeit – gut 20 Minuten später als in Linz (Sommerzeit verschiebt mit)
    const jahrestag = Math.floor((ms - Date.UTC(new Date(ms).getUTCFullYear(), 0, 0)) / 86_400_000);
    const laenge = 12.2 + 3.8 * Math.sin((2 * Math.PI * (jahrestag - 80)) / 365);
    const mittag = 12.65 + (this.istSommerzeit(ms) ? 1 : 0);
    const auf = mittag - laenge / 2;
    const unter = mittag + laenge / 2;
    const glatt = (a: number, b: number, x: number) => {
      const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
      return t * t * (3 - 2 * t);
    };
    const tag = glatt(auf - 0.6, auf + 0.8, h) * (1 - glatt(unter - 0.8, unter + 0.6, h));
    const daemmerung = Math.max(0, 1 - Math.min(Math.abs(h - auf), Math.abs(h - unter)) / 1.2) * 0.85;
    this.tag = tag;
    const hs = stil().himmel;
    const nachtFarbe = new THREE.Color(hs.nacht);
    const tagFarbe = new THREE.Color(hs.tag);
    const abend = new THREE.Color(hs.abend);
    const trueb = TRUEBUNG[this.wetterArt];
    // nachts wirkt die Trübung aufs Licht nur schwach – das Dorf muss lesbar bleiben (Spiel vor Realismus)
    const truebLicht = trueb * (0.25 + 0.75 * tag);
    const himmel = nachtFarbe.clone().lerp(tagFarbe, tag).lerp(abend, daemmerung * 0.55 * (1 - trueb)).lerp(new THREE.Color('#8e99a6').multiplyScalar(0.25 + 0.75 * tag), trueb * 0.85);
    (this.scene.background as THREE.Color).copy(himmel);
    (this.scene.fog as THREE.Fog).color.copy(himmel).lerp(new THREE.Color('#ffffff'), tag * 0.12);
    this.himmel.intensity = (0.62 + 0.73 * tag) * (1 + trueb * 0.45);
    this.himmel.color.set(hs.licht.obenNacht).lerp(new THREE.Color(hs.licht.obenTag), tag).lerp(new THREE.Color('#c3cad3'), truebLicht * tag);
    this.himmel.groundColor.set(hs.licht.bodenNacht).lerp(new THREE.Color(hs.licht.bodenTag), tag);
    // Sonne zieht über den Himmel; nachts ein bläulicher Mond aus fester Richtung
    const fortschritt = THREE.MathUtils.clamp((h - auf) / (unter - auf), 0, 1);
    const winkel = Math.PI * (0.15 + 0.7 * fortschritt);
    this.sonnenRichtung.set(-Math.cos(winkel), 0.35 + Math.sin(winkel) * 0.75, 0.42 + Math.sin(winkel) * 0.1);
    if (tag < 0.05) this.sonnenRichtung.set(0.5, 1, 0.3);
    this.sonne.color.set(tag < 0.05 ? hs.licht.mond : hs.licht.sonne).lerp(new THREE.Color('#ffb070'), daemmerung * 0.6);
    // bei bedecktem Himmel: kaum Sonne, weiche Schatten
    this.sonne.intensity = (tag < 0.05 ? 0.65 : 0.65 + 1.95 * tag) * Math.max(0.1, 1 - truebLicht * 1.65);
    this.renderer.toneMappingExposure = (0.92 + 0.13 * tag) * (1 - truebLicht * 0.22);
    (this.sterne.material as THREE.PointsMaterial).opacity = hs.sterne === 'immer' ? 0.9 : THREE.MathUtils.clamp(1 - tag * 2.2, 0, 1) * 0.9 * (1 - trueb);
    // Fenster und Laternen leuchten, wenn es dunkel wird
    const dunkel = 1 - tag;
    const fensterLicht = BLUETE_BILD[this.bluete?.stufe ?? 'gruen'].fensterLicht;
    const fensterFarbe = hs.fensterLicht ?? '#ffcc66';
    for (const m of glasMaterialien()) {
      m.emissive.set(fensterFarbe);
      m.emissiveIntensity = dunkel * fensterLicht;
    }
    if (this.glasMatt) {
      this.glasMatt.emissive.set(fensterFarbe);
      this.glasMatt.emissiveIntensity = dunkel * 0.22;
    }
    for (const m of leuchtMaterialien()) m.emissiveIntensity = 0.75 + dunkel * 1.6;
    this.himmelsGruppe?.nacht(dunkel, trueb);
    this.umland?.u.nacht?.(dunkel);
    this.figuren.nachtSetzen(dunkel > 0.6);
    this.dunkel = dunkel;
    this.fokusLicht?.nacht(dunkel);
    wasserTick(this.uhr.elapsedTime, dunkel);
    if (this.lichtMat) this.lichtMat.opacity = Math.max(0, dunkel - 0.35) * 1.1;
    this.schattenAnpassen();
    this.schmutzig = true;
  }

  /**
   * Turmuhren auf die Wiener Zeit stellen (?uhr= gilt auch hier). Der Minutenzeiger springt wie bei echten
   * Turmuhren jede Minute – so muss das Dorf nur einmal pro Minute neu gezeichnet werden.
   */
  private uhrStellen(ms = Date.now()) {
    this.uhrMinute = Math.floor(ms / 60_000);
    const stunden = this.linzStunde(ms);
    const h = Math.floor(stunden);
    const m = Math.round((stunden - h) * 60) % 60;
    const winkel = { minute: (m / 60) * Math.PI * 2, stunde: (((h % 12) + m / 60) / 12) * Math.PI * 2 };
    let da = false;
    for (const e of this.gebaeude.values()) {
      const z = e.modell.zeiger;
      if (!z) continue;
      for (const o of z.stunde) o.rotation.z = -winkel.stunde;
      for (const o of z.minute) o.rotation.z = -winkel.minute;
      da = true;
    }
    if (da) this.schmutzig = true;
  }

  private istSommerzeit(ms: number) {
    const z = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Vienna', timeZoneName: 'short' }).format(new Date(ms));
    return /CEST|GMT\+2/.test(z);
  }

  /** E270 (Tests): aktiver Stil und was das letzte Bild gekostet hat */
  stilStand(): { id: string; aufrufe: number; dreiecke: number; fahrzeuge: number; umland: boolean; glas: number; leben: number; bewohner: number } {
    this.renderer.render(this.scene, this.kamera);
    const r = this.renderer.info.render;
    let glasMeshes = 0;
    const g = glas();
    for (const e of this.gebaeude.values()) e.modell.gruppe.traverse((m) => void (m instanceof THREE.Mesh && (m.material === g || m.material === this.glasMatt) && glasMeshes++));
    let leben = 0;
    this.scene.traverse((o) => void (leben += ((o.userData.leben as Leben[] | undefined) ?? []).length));
    return { id: stil().id, aufrufe: r.calls, dreiecke: r.triangles, fahrzeuge: this.autos?.gruppe.children.length ?? 0, umland: !!this.umland, glas: glasMeshes, leben, bewohner: this.figuren.bewohnerZahl() };
  }

  /** E284 (Tests): welches Modell je Gebäude gebaut ist (Schlüssel = Art|Name) */
  modellArten(): Record<string, string> {
    return Object.fromEntries([...this.gebaeude].map(([id, e]) => [id, e.schluessel.split('|')[0]!]));
  }

  /** für Tests: wie hell es gerade ist */
  helligkeit() {
    return this.tag;
  }

  // ---- Kamera ---------------------------------------------------------------------------------------

  zentrieren(sanft = true) {
    // ganzes Dorf ins Bild: Mitte der bebauten Fläche, Abstand nach Größe und Bildformat
    const ziel = new THREE.Vector3((this.grenzen.minX + this.grenzen.maxX) / 2, 0, (this.grenzen.minZ + this.grenzen.maxZ) / 2);
    const breite = Math.max(this.grenzen.maxX - this.grenzen.minX, this.grenzen.maxZ - this.grenzen.minZ);
    const hochkant = this.kamera.aspect < 1;
    const abstand = THREE.MathUtils.clamp(breite * (hochkant ? 2.5 : 1.35), 20, 95);
    // Hochformat: steiler von oben, damit das Dorf die Höhe nutzt
    const richtung = (hochkant ? new THREE.Vector3(0.36, 1.3, 0.74) : new THREE.Vector3(0.42, 0.78, 0.86)).normalize();
    this.freieSicht(false);      // zurück zur gewohnten Schrägansicht
    this.steuerung.target.copy(ziel);
    this.kamera.position.copy(ziel).addScaledVector(richtung, abstand);
    void sanft;
    this.steuerung.update();
    this.schmutzig = true;
  }

  /** Um 90° drehen (Knöpfe) */
  drehen(richtung: 1 | -1) {
    const v = this.kamera.position.clone().sub(this.steuerung.target);
    const von = Math.atan2(v.x, v.z);
    if (this.o.reduziert || this.sparsam) {
      v.applyAxisAngle(new THREE.Vector3(0, 1, 0), (richtung * Math.PI) / 2);
      this.kamera.position.copy(this.steuerung.target).add(v);
      this.steuerung.update();
    } else this.kameraAnimation = { von, nach: von + (richtung * Math.PI) / 2, t: 0 };
    this.schmutzig = true;
  }

  zoomen(faktor: number) {
    const v = this.kamera.position.clone().sub(this.steuerung.target);
    const l = THREE.MathUtils.clamp(v.length() * faktor, this.steuerung.minDistance, this.steuerung.maxDistance);
    this.kamera.position.copy(this.steuerung.target).add(v.setLength(l));
    this.steuerung.update();
    this.schmutzig = true;
  }

  kameraStand(): KameraStand {
    return { ziel: this.steuerung.target.toArray() as [number, number, number], pos: this.kamera.position.toArray() as [number, number, number] };
  }

  /** Freie Sicht (mittlere Maustaste): bis knapp über den Horizont kippen und nah heran. */
  freieSicht(an: boolean) {
    if (this.freiAn === an) return;
    this.freiAn = an;
    this.steuerung.maxPolarAngle = an ? SZENE_KIPP_FREI : SZENE_KIPP_NORMAL;
    this.steuerung.minDistance = an ? SZENE_NAH_FREI : SZENE_NAH_NORMAL;
    if (!an) this.steuerung.update();      // zurück in die normalen Grenzen (OrbitControls klemmt selbst)
    this.schmutzig = true;
  }

  get freieSichtAn() {
    return this.freiAn;
  }

  /** Die Kamera bleibt immer über dem Gelände (Hügel!) – sonst schaut man in freier Sicht von unten durch den Boden. */
  private ueberBoden() {
    const p = this.kamera.position;
    const boden = Math.max(0, this.gelaende?.g.hoehe(p.x, p.z) ?? 0) + SZENE_MIN_HOEHE;
    if (p.y < boden) {
      p.y = boden;
      this.kamera.lookAt(this.steuerung.target);
    }
  }

  private zielBegrenzen() {
    const t = this.steuerung.target;
    const r = 12;
    const cx = THREE.MathUtils.clamp(t.x, this.grenzen.minX - r, this.grenzen.maxX + r);
    const cz = THREE.MathUtils.clamp(t.z, this.grenzen.minZ - r, this.grenzen.maxZ + r);
    if (cx !== t.x || cz !== t.z || t.y !== 0) {
      const d = new THREE.Vector3(cx - t.x, -t.y, cz - t.z);
      t.add(d);
      this.kamera.position.add(d);
    }
    const dist = this.kamera.position.distanceTo(t);
    const nebel = this.scene.fog as THREE.Fog;
    const dicht = this.wetterArt === 'nebel' ? 0.35 : this.wetterArt === 'regen' || this.wetterArt === 'gewitter' || this.wetterArt === 'schnee' ? 0.75 : 1;
    const sicht = stil().himmel.sicht ?? 1;
    nebel.near = (dist * 1.6 + 10) * dicht * sicht;
    nebel.far = (dist * 3.4 + 40) * dicht * sicht;
  }

  private schattenAnpassen() {
    const { minX, maxX, minZ, maxZ } = this.grenzen;
    const m = new THREE.Vector3((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
    const h = Math.max(maxX - minX, maxZ - minZ) / 2 + 10;
    const c = this.sonne.shadow.camera;
    c.left = -h;
    c.right = h;
    c.top = h;
    c.bottom = -h;
    c.near = 1;
    c.far = h * 4 + 40;
    c.updateProjectionMatrix();
    this.sonne.target.position.copy(m);
    this.sonne.position.copy(m).add(this.sonnenRichtung.clone().setLength(h * 1.6 + 20));
    this.sterne.position.set(m.x, 0, m.z);
  }

  // ---- Bau-Modus-Hilfen ----------------------------------------------------------------------------

  rasterZeigen(an: boolean) {
    if (this.raster) {
      this.scene.remove(this.raster);
      this.raster.geometry.dispose();
      this.raster = null;
    }
    if (an) {
      const pts: number[] = [];
      const x0 = Math.floor(this.grenzen.minX / FELD) - 8;
      const x1 = Math.ceil(this.grenzen.maxX / FELD) + 8;
      const z0 = Math.floor(this.grenzen.minZ / FELD) - 8;
      const z1 = Math.ceil(this.grenzen.maxZ / FELD) + 8;
      for (let x = x0; x <= x1; x++) pts.push(x * FELD, 0.07, z0 * FELD, x * FELD, 0.07, z1 * FELD);
      for (let z = z0; z <= z1; z++) pts.push(x0 * FELD, 0.07, z * FELD, x1 * FELD, 0.07, z * FELD);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      this.raster = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, depthWrite: false }));
      this.raster.renderOrder = 4;
      this.scene.add(this.raster);
    }
    this.schmutzig = true;
  }

  /** Felder einfärben: grün = geht, rot = geht nicht, blau = Auswahl */
  markieren(felder: [number, number][], art: 'ok' | 'nein' | 'auswahl' | null) {
    const n = art ? Math.min(felder.length, 64) : 0;
    const o = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      o.position.copy(feldMitte(...felder[i]!)).setY(0.25);
      o.updateMatrix();
      this.markierung.setMatrixAt(i, o.matrix);
    }
    this.markierung.count = n;
    this.markierung.instanceMatrix.needsUpdate = true;
    (this.markierung.material as THREE.MeshBasicMaterial).color.set(art === 'nein' ? '#ff4b3a' : art === 'auswahl' ? '#4aa3ff' : '#5bff7a');
    this.schmutzig = true;
  }

  steuerungAn(an: boolean) {
    this.steuerung.enabled = an;
  }

  // ---- Zeiger ---------------------------------------------------------------------------------------

  private ray(e: { clientX: number; clientY: number }) {
    // Matrizen aktuell halten, auch wenn seit der letzten Bewegung noch kein Bild gezeichnet wurde
    this.scene.updateMatrixWorld();
    this.kamera.updateMatrixWorld();
    const r = this.renderer.domElement.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.kamera);
    return ray;
  }

  feldUnter(e: { clientX: number; clientY: number }): [number, number] | null {
    const p = new THREE.Vector3();
    if (!this.ray(e).ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p)) return null;
    return [Math.floor(p.x / FELD), Math.floor(p.z / FELD)];
  }

  treffer(e: { clientX: number; clientY: number }): SzeneTreffer | null {
    const ray = this.ray(e);
    const f = this.figuren.treffer(ray);
    if (f) return f;
    const ziele: THREE.Object3D[] = [];
    for (const g of this.gebaeude.values()) ziele.push(g.pick, g.schild, ...g.blasen.children);
    const h = ray.intersectObjects(ziele, false)[0];
    if (h?.object.userData.gebaeude) return { art: 'gebaeude', id: h.object.userData.gebaeude as string };
    const feld = this.feldUnter(e);
    return feld ? { art: 'feld', x: feld[0], z: feld[1] } : null;
  }

  private zeigerEinrichten() {
    const c = this.renderer.domElement;
    // vor OrbitControls registriert → kann Gesten für den Bau-Modus übernehmen
    c.addEventListener('pointerdown', (e) => {
      // Mittlere Taste: freie Sicht freischalten (bleibt an, bis die Ansicht zentriert wird – zentrieren())
      if (e.pointerType === 'mouse' && e.button === 1) {
        e.preventDefault();      // kein Auto-Scroll des Browsers
        this.freieSicht(true);
      }
      this.zeiger = { x: e.clientX, y: e.clientY, zeit: performance.now(), id: e.pointerId };
      if (this.bau && e.isPrimary && e.button === 0) {
        const t = this.treffer(e);
        if (this.bau.zeigerRunter(t, this.feldUnter(e), e)) {
          this.bauZieht = true;
          c.setPointerCapture(e.pointerId);
          e.stopImmediatePropagation();
        }
      }
    });
    c.addEventListener('pointermove', (e) => {
      if (!this.bau) return;
      if (this.bauZieht) this.bau.zeigerBewegt(this.feldUnter(e), e, true);
      else if (e.pointerType === 'mouse' && e.buttons === 0) this.bau.zeigerBewegt(this.feldUnter(e), e, false);
    });
    c.addEventListener('pointerup', (e) => {
      if (this.bauZieht) {
        this.bauZieht = false;
        this.bau?.zeigerHoch(this.feldUnter(e), e);
        this.zeiger = null;
        return;
      }
      const z = this.zeiger;
      this.zeiger = null;
      if (!z || z.id !== e.pointerId) return;
      if (Math.hypot(e.clientX - z.x, e.clientY - z.y) > 7 || performance.now() - z.zeit > 600) return;
      const t = this.treffer(e);
      if (t) this.o.onKlick(t);
    });
    c.addEventListener('pointercancel', () => {
      this.zeiger = null;
      if (this.bauZieht) {
        this.bauZieht = false;
        this.bau?.zeigerHoch(null, new PointerEvent('pointercancel'));
      }
    });
  }

  // ---- Für Tests und Infokarten ---------------------------------------------------------------------

  bildschirmPunkt(art: 'gebaeude' | 'figur' | 'buergermeister', id = ''): { x: number; y: number } | null {
    let p: THREE.Vector3 | null = null;
    if (art === 'gebaeude') {
      const e = this.gebaeude.get(id);
      if (e) p = e.huelle.position.clone().setY(Math.min(1.2, e.modell.hoehe / 2));
    } else p = this.figuren.position(art === 'buergermeister' ? 'buergermeister' : id);
    if (!p) return null;
    this.kamera.updateMatrixWorld();
    p.project(this.kamera);
    const r = this.renderer.domElement.getBoundingClientRect();
    if (p.z > 1) return null;
    return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height };
  }

  /** Bildschirmpunkt eines Feldes (Tests) */
  feldPunkt(x: number, z: number) {
    this.kamera.updateMatrixWorld();
    const p = feldMitte(x, z).project(this.kamera);
    const r = this.renderer.domElement.getBoundingClientRect();
    return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height };
  }
  /** Was gerade gezeigt wird (Tests) */
  layoutStand() {
    return this.daten?.layout ?? null;
  }
  zustand(id: string) {
    const e = this.gebaeude.get(id);
    return e ? { rot: e.rot, blasen: e.blasenSchluessel, rauch: e.rauch.length } : null;
  }
  private gedrosselt = false;
  /** Weniger Bilder pro Sekunde, solange ein Menü das Dorf größtenteils verdeckt (Akku) */
  drosseln(an: boolean) {
    this.gedrosselt = an;
  }

  /** Figuren um so viele Sekunden weiterbewegen – unabhängig von der Bildrate (Tests) */
  vorspulen(sekunden: number) {
    for (let t = 0; t < sekunden; t += 0.1) this.figuren.tick(0.1);
    this.schmutzig = true;
  }
  /** Kamera auf eine Figur richten (Tests) */
  blickAufFigur(laufId: string | 'buergermeister', abstand = 12) {
    const p = this.figuren.position(laufId);
    if (p) this.blickAuf(Math.floor(p.x / FELD), Math.floor(p.z / FELD), abstand);
  }

  /** Kamera so setzen, dass ein Feld in der Mitte liegt (Tests, Bau-Modus) */
  blickAuf(x: number, z: number, abstand = 26) {
    const ziel = feldMitte(x, z);
    const v = this.kamera.position.clone().sub(this.steuerung.target).setLength(abstand);
    this.steuerung.target.copy(ziel);
    this.kamera.position.copy(ziel).add(v);
    this.steuerung.update();
    this.schmutzig = true;
  }

  /** Kamera frei setzen (Tests/Bilder): Feld in der Mitte, Abstand, Kipp-Winkel von oben (0 = senkrecht, 1,5 = fast waagrecht), Drehung um y */
  blickWinkel(x: number, z: number, abstand: number, kipp: number, dreh: number) {
    this.freieSicht(true);
    const ziel = feldMitte(x, z);
    this.steuerung.target.copy(ziel);
    this.kamera.position.copy(ziel).add(new THREE.Vector3().setFromSphericalCoords(abstand, kipp, dreh));
    this.steuerung.update();
    this.schmutzig = true;
  }

  /** Nahaufnahme einer Figur möglichst von vorn (Tests/Bilder): sucht eine Richtung mit freier Sicht; Schilder und Blasen werden ausgeblendet */
  figurNah(laufId: string | 'buergermeister', abstand = 3) {
    const p = this.figuren.position(laufId);
    const obj = this.figuren.objekt(laufId);
    if (!p || !obj) return false;
    this.freieSicht(true);
    this.blasenEbene.visible = false;
    const eigen = new Set<THREE.Object3D>();
    obj.traverse((o) => eigen.add(o));
    const strahl = new THREE.Raycaster();
    strahl.camera = this.kamera;
    const sperrt = (t: THREE.Intersection) => {
      const o = t.object as THREE.Mesh;
      if (eigen.has(o) || !o.isMesh) return false;
      for (let e: THREE.Object3D | null = o; e; e = e.parent) if (!e.visible) return false;
      const m = (Array.isArray(o.material) ? o.material[0] : o.material) as THREE.Material | undefined;
      return !!m && m.visible && !(m.transparent && m.opacity < 0.5);
    };
    const frei = (kam: THREE.Vector3) => {
      for (const y of [0.25, 0.8, 1.35]) {
        const ziel = new THREE.Vector3(p.x, y, p.z);
        const r = ziel.clone().sub(kam);
        const l = r.length();
        r.normalize();
        // hin und zurück: eine Wand zeigt nur einer Seite ihre Vorderfläche
        strahl.set(kam, r);
        strahl.far = l - 0.35;
        if (strahl.intersectObjects(this.scene.children, true).some(sperrt)) return false;
        strahl.set(ziel.clone().addScaledVector(r, -0.35), r.clone().negate());
        strahl.far = l - 0.35;
        if (strahl.intersectObjects(this.scene.children, true).some(sperrt)) return false;
      }
      return true;
    };
    const vorn = this.figuren.richtung(laufId);
    let pos: THREE.Vector3 | null = null;
    for (const seite of [0.4, -0.4, 0.85, -0.85, 0, 1.3, -1.3, 1.8, -1.8, 2.5, -2.5, Math.PI]) {
      const k = new THREE.Vector3(p.x + Math.sin(vorn + seite) * abstand, abstand * 0.36, p.z + Math.cos(vorn + seite) * abstand);
      if (frei(k)) { pos = k; break; }
    }
    pos ??= new THREE.Vector3(p.x + Math.sin(vorn + 0.4) * abstand, abstand * 0.36, p.z + Math.cos(vorn + 0.4) * abstand);
    this.steuerung.target.set(p.x, 0, p.z);
    this.kamera.position.copy(pos);
    this.steuerung.update();
    this.schmutzig = true;
    return true;
  }

  figurDaten(laufId: string) {
    return this.figuren.daten(laufId);
  }
  buergermeisterLauf() {
    return this.figuren.buergermeisterLauf();
  }
  figurenAnzahl() {
    return this.figuren.anzahl();
  }
  /** Welt → Bildschirm für eine Figur (Infokarte folgt der Figur nicht – reicht für die Position beim Klick) */

  // ---- Schleife ---------------------------------------------------------------------------------------

  private groesse() {
    const w = Math.max(1, this.el.clientWidth);
    const h = Math.max(1, this.el.clientHeight);
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.kamera.aspect = w / h;
    this.kamera.updateProjectionMatrix();
    this.schmutzig = true;
  }

  /** Zeigerstellung einer Turmuhr im Uhrzeigersinn ab zwölf Uhr, in Grad (Tests) */
  uhrzeiger(id: string): { stunde: number[]; minute: number[] } | null {
    const z = this.gebaeude.get(id)?.modell.zeiger;
    if (!z) return null;
    const grad = (o: THREE.Object3D) => (((-o.rotation.z * 180) / Math.PI) % 360 + 360) % 360;
    return { stunde: z.stunde.map(grad), minute: z.minute.map(grad) };
  }

  private sichtbarkeit = () => {
    this.uhr.getDelta();
    this.schmutzig = true;
  };

  private letztesBild = 0;

  private schleife = (zeit = performance.now()) => {
    if (!this.laeuft) return;
    this.raf = requestAnimationFrame(this.schleife);
    if (document.hidden) return;
    // Handy: höchstens ~30 Bilder pro Sekunde (Akku), außer gerade wird gezogen/gezoomt;
    // ist das Gebäude-Menü offen (das Dorf nur am Rand zu sehen): ~8 Bilder pro Sekunde
    const abstand = this.gedrosselt ? 125 : this.o.handy ? 31 : 0;
    if (abstand && !this.schmutzig && zeit - this.letztesBild < abstand) return;
    this.letztesBild = zeit;
    // gedrosselt kommt nur alle ~125 ms ein Bild – dt nicht zu knapp kappen, sonst läuft alles langsamer
    const dt = Math.min(this.uhr.getDelta(), this.gedrosselt ? 0.2 : 0.1);
    let animiert = false;
    if (Math.floor(Date.now() / 60_000) !== this.uhrMinute) this.uhrStellen();
    if (this.kameraAnimation) {
      const a = this.kameraAnimation;
      a.t = Math.min(1, a.t + dt / 0.45);
      const k = a.t < 0.5 ? 2 * a.t * a.t : 1 - (-2 * a.t + 2) ** 2 / 2;
      const winkel = a.von + (a.nach - a.von) * k;
      const v = this.kamera.position.clone().sub(this.steuerung.target);
      const flach = Math.hypot(v.x, v.z);
      this.kamera.position.set(this.steuerung.target.x + Math.sin(winkel) * flach, this.kamera.position.y, this.steuerung.target.z + Math.cos(winkel) * flach);
      this.steuerung.update();
      if (a.t >= 1) this.kameraAnimation = null;
      animiert = true;
    }
    if (this.steuerung.enableDamping && this.steuerung.update()) animiert = true;
    if (!this.o.reduziert && !this.sparsam) {
      for (const e of this.gebaeude.values()) {
        for (const r of e.rauch) r.tick(dt);
        if (e.rauch.length) animiert = true;
        e.blasen.position.y = e.modell.hoehe + Math.sin(this.uhr.elapsedTime * 2.2 + e.huelle.position.x) * 0.08;
      }
      if (this.autos) {
        this.autos.tick(dt, this.uhr.elapsedTime);
        animiert = true;
      }
      if (this.himmelsGruppe) {
        this.himmelsGruppe.tick(dt, this.uhr.elapsedTime);
        animiert = true;
      }
      if (this.umland?.u.tick) {
        this.umland.u.tick(this.uhr.elapsedTime, dt);
        animiert = true;
      }
      // E270: bewegliche Teile der Modelle (Fahnen, Flammen, Windräder, Tiere …)
      if (this.lebenGesehen !== lebenStand) {
        this.lebenGesehen = lebenStand;
        this.leben = [];
        this.scene.traverse((o) => {
          const l = o.userData.leben as Leben[] | undefined;
          if (l) this.leben.push(...l);
        });
      }
      if (this.leben.length) {
        const t = this.uhr.elapsedTime;
        for (const l of this.leben) l.tick(l.obj, t + l.phase, dt);
        animiert = true;
      }
      wasserTick(this.uhr.elapsedTime, this.dunkel);
      if (this.niederschlag) {
        this.niederschlag.tick(dt, this.uhr.elapsedTime, this.steuerung.target);
        animiert = true;
      }
      if (this.wetterArt === 'gewitter') this.blitzTick(dt);
      if (this.konfetti.length) {
        this.konfettiTick(dt);
        animiert = true;
      }
      if (this.fahne) {
        this.fahne.tick(this.uhr.elapsedTime);
        animiert = true;
      }
      if (this.feuerwerk?.tick(dt, this.tag, this.scene.background as THREE.Color)) animiert = true;
      if (this.gebaeude.size) animiert = true; // Blasen schweben
    }
    if (this.auswahl) {
      const ausw = this.auswahl;
      ausw.t += dt;
      const e = this.gebaeude.get(ausw.id);
      if (e) {
        // kurzer Hüpfer (0,35 s), danach ruhig; Rahmen pulsiert sanft
        const h = ausw.t < 0.35 && !this.o.reduziert ? Math.sin((ausw.t / 0.35) * Math.PI) * 0.08 : 0;
        e.modell.gruppe.scale.set(1 - h * 0.4, 1 + h, 1 - h * 0.4);
        const m = (ausw.rahmen.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial;
        m.opacity = this.o.reduziert || this.sparsam ? 0.9 : 0.65 + Math.sin(ausw.t * 4) * 0.25;
        ausw.rahmen.position.copy(e.huelle.position);
        if (ausw.t < 0.4 || !this.sparsam) animiert = true;
      }
    }
    if (this.figuren.tick(dt)) animiert = true;
    if (!animiert && !this.schmutzig) return;
    this.schmutzig = false;
    this.renderer.render(this.scene, this.kamera);
  };

  entsorgen() {
    this.laeuft = false;
    cancelAnimationFrame(this.raf);
    clearInterval(this.uhrTakt);
    this.beobachter.disconnect();
    document.removeEventListener('visibilitychange', this.sichtbarkeit);
    this.steuerung.dispose();
    for (const [id, e] of this.gebaeude) this.gebaeudeEntfernen(id, e);
    this.niederschlag?.entsorgen();
    this.umlandWeg();
    this.himmelsGruppe?.entsorgen();
    this.blumenWeg();
    this.fahne?.entsorgen();
    this.feuerwerk?.entsorgen();
    this.tafelWeg();
    this.fokusWeg();
    this.glasMatt?.dispose();
    if (this.statisch) {
      wasserFreigeben(this.statisch.gruppe);
      entsorgen(this.statisch.gruppe);
    }
    this.gelaende?.g.entsorgen();
    // WebGL-Kontext sofort freigeben: Browser erlauben nur ~16 gleichzeitig, sonst bleibt das Dorf nach
    // häufigem Hin- und Herwechseln irgendwann leer
    this.renderer.forceContextLoss();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

