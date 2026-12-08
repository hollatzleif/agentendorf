import type * as THREE from 'three';
import type { DekoArt, DorfStilId, Gebaeude } from '@dorf/shared';
import type { Bausatz } from '../bausatz';
import type { Zeiger } from '../modelle';
import type { Jahreszeit } from '../jahreszeit';

/**
 * E270: Ein Dorf-Stil bestimmt NUR das Aussehen des 3D-Dorfs – Gebäude, Deko, Figuren, Fahrzeuge, Gelände, Himmel und
 * das Umland. Die Funktion bleibt gleich: jedes Modell liefert dieselben Anker (Rauch, Lampen, Höhe, Turmuhr), das „Dach“
 * heißt weiter `dach`/`dach2` (rote Frist, Schnee), Fenster nutzen `glas()` (Fensterlicht nachts).
 *
 * Maße (aus modelle.ts): ein Grundstück ist PLATZ × PLATZ = 5 × 5 Einheiten, Mitte im Ursprung, Vorderseite = +z
 * (dort stehen die Figuren auf dem Gehsteig, z ≈ 2,3). Oberkante des Grundstücks = BODEN (0,18). Deko liegt auf y = 0,
 * ein Feld = FELD (1,25). Gebäude sollten nicht höher als ~10 werden.
 */

export type GebaeudeArt =
  | 'rathaus'
  | 'uni'
  | 'bibliothek'
  | 'post'
  | 'marktplatz'
  | 'corpshaus'
  | 'bank'
  | 'boerse'
  | 'einkaufsladen'
  | 'kirchturm'
  | 'codehaus'
  | 'atelier'
  | 'hafen'
  | 'schachhaus'
  /** jedes weitere Gebäude, das Leif anlegt (Aussehen deterministisch aus rnd) */
  | 'haus'
  /** geschlossen oder fehlerhaft */
  | 'baustelle';

/** Stellen am Modell, an die die Szene etwas hängt (lokale Koordinaten des Grundstücks) */
export interface Anker {
  /** Fahnenmast vor dem Rathaus (Fuß des Masts) */
  fahne?: [number, number, number];
  /** Tafel am Marktplatz (Fuß, Drehung um y) */
  tafel?: { pos: [number, number, number]; ry: number };
  /** Kirchturm: Maße für das Fokus-Licht (wie KIRCHTURM_MASSE) */
  turm?: { tz: number; uhrY: number; uhrHalb: number; tuerZ: number; lampeY: number };
}

export interface BauErgebnis {
  /** Austrittspunkte für Rauch, wenn im Gebäude gearbeitet wird (mindestens einer, außer es passt gar nicht) */
  rauch: THREE.Vector3[];
  /** Höhe für Statusblasen und die Klickfläche */
  hoehe: number;
  /** nur Kirchturm: Zeiger der Turmuhr (turmUhr aus teile.ts liefert sie) */
  zeiger?: Zeiger;
  anker?: Anker;
}

export type Bauer = (b: Bausatz, g: Gebaeude, rnd: () => number) => BauErgebnis;
/** Deko auf ihren Feldern: (x, z) = Mitte der belegten Fläche, Boden y = 0, ry = Drehung */
export type DekoBauer = (b: Bausatz, x: number, z: number, ry: number, rnd: () => number) => void;

// ---- Figuren --------------------------------------------------------------------------------------------

/** Die Gelenke einer Figur (lokale Einheiten vor der Skalierung: Füße y = 0, Hüfte 0,36, Schulter 0,68, Kopfmitte 0,9) */
export interface FigurTeile {
  koerper: THREE.Group;
  /** Hüft-Gelenke (links, rechts) – Teile daran schwingen beim Gehen mit */
  beine: THREE.Object3D[];
  /** Schulter-Gelenke (links, rechts) – die rechte Hand hält den Gegenstand */
  arme: THREE.Object3D[];
  /** Kopf-Gelenk: Ursprung = Kopfmitte (Kopf-Radius 0,17). ALLES am Kopf (Hut, Krone, Helm, Bart, Haare, Brille) hierher – der Kopf dreht und nickt */
  kopf: THREE.Group;
}
export type FigurTeil = (
  eltern: THREE.Object3D,
  geo: THREE.BufferGeometry,
  farbe: string,
  x: number,
  y: number,
  z: number,
  o?: { rx?: number; rz?: number; ry?: number; glanz?: boolean; metall?: boolean; leuchten?: string; transparent?: number },
) => THREE.Mesh;

export interface Kostuem {
  hemd: string;
  hose: string;
  schuhe?: string;
  /** Kopf und Hände (Roboter: Metall, Taucher: Anzug) */
  haut?: string;
  augen?: string;
  /** false = kein Gesicht/Kopf vom Grundmodell (dann baut `extras` den Kopf, z. B. Raumhelm) */
  kopf?: boolean;
  /** Mund weglassen (Helm, Maske) */
  ohneMund?: boolean;
  /** Hut, Krone, Helm, Umhang, Bart, Schwert … – an koerper/arme/beine hängen (bewegt sich dann mit) */
  extras?(t: FigurTeile, teil: FigurTeil): void;
  /** eigener Gegenstand in der rechten Hand statt Buch/Brief/Mappe/Hammer */
  ohneGegenstand?: boolean;
  /** Größe gegenüber normal (Kinder 0,7, Riesen 1,15) */
  groesse?: number;
}

export interface FigurStil {
  /** Agent; motor = 'api' oder Abo (zwei unterscheidbare Farben), helfer = vom Bürgermeister geschickt (erkennbar machen) */
  agent(o: { motor: string; helfer: boolean; gebaeude: string }): Kostuem;
  buergermeister(): Kostuem;
  /** Bewohner, die durchs Dorf spazieren (nur Kulisse): i = laufende Nummer – für Abwechslung (Bauer, Händlerin, Kind, Mönch …) */
  bewohner?(i: number, rnd: () => number): Kostuem;
}

// ---- Fahrzeuge -----------------------------------------------------------------------------------------

export interface Fahrzeug {
  /** Fahrtrichtung = +x, Länge ≤ ~1,1, Breite ≤ ~0,5 (eine Fahrspur); y = 0 ist die Straße */
  obj: THREE.Group;
  /** kleine Eigenbewegung (Pferdebeine, Schweben, Räder) – t = Sekunden seit Start */
  tick?(t: number, dt: number): void;
}

// ---- Gelände --------------------------------------------------------------------------------------------

/** Eine Sorte „Baum“ im Umland – jedes Teil wird ein instanziertes Mesh */
export interface WaldSorte {
  /** Anteil an allen Bäumen (wird normiert) */
  anteil: number;
  teile: { geo: () => THREE.BufferGeometry; farben: string[]; y: number; flach?: boolean; leuchten?: string }[];
  /** Größe zufällig zwischen min und max (Standard 0,5–0,95) */
  groesse?: [number, number];
}

export interface StrassenFeld {
  /** Nachbarn: Ost/West bzw. Nord/Süd sind Straße */
  ow: boolean;
  ns: boolean;
  /** Zahl der Straßen-Nachbarn (≥ 3 = Kreuzung) */
  grad: number;
  rnd: () => number;
}

export interface GelaendeStil {
  /** Bodenfarbe nach Höhe h (Dorf ≈ 0, Hügel bis ~6) – jz nur, wenn der Stil Jahreszeiten hat */
  boden(h: number, jz: Jahreszeit): { farbe: string; schnee?: number };
  /** Uferstreifen der Seen */
  ufer: string;
  /** die zwei Seen im Umland (Farbe; Lava/Säure möglich) */
  see: string;
  /** Wasser-Felder im Dorf */
  wasserFeld: { oben: string; grund: string; steine: [string, string]; schilf: string | null; seerosen: boolean };
  /** Hügel-Faktor (1 = wie klassisch, 0 = flach, 1,6 = schroff) */
  huegel?: number;
  wald: WaldSorte[];
  /** Anteil der sonst gepflanzten Bäume (1 = wie klassisch, 0 = kahl) */
  waldDichte?: number;
  strasse: {
    belag: string;
    /** Mittelstreifen (null = keiner) */
    markierung: string | null;
    /** Zebrastreifen vor Kreuzungen (null = keine) */
    zebra: string | null;
    /** Bordstein zu freien Feldern (null = keiner) */
    bordstein: string | null;
    /** zusätzliche Zeichnung je Feld (Pflastersteine, Leuchtstreifen, Fahrrinnen) im lokalen System des Feldes (Mitte, y = 0) */
    extra?(b: Bausatz, f: StrassenFeld): void;
  };
  /** Blumen auf den Wiesen (Blüte des Dorfs, E112): Farben oder false = keine */
  blumen: string[] | false;
}

// ---- Himmel ---------------------------------------------------------------------------------------------

export interface HimmelStil {
  /** Hintergrund am Tag, in der Dämmerung, in der Nacht */
  tag: string;
  abend: string;
  nacht: string;
  /** Himmelslicht (von oben / vom Boden) am Tag und in der Nacht */
  licht: { obenTag: string; obenNacht: string; bodenTag: string; bodenNacht: string; sonne: string; mond: string };
  /** Sterne: nur nachts oder immer (Weltraum) */
  sterne: 'nachts' | 'immer';
  /** Farbe der Wolken oder null = keine */
  wolken: string | null;
  /** Farbe der Vögel oder null = keine ('fische' = bunte Fische, die tiefer kreisen) */
  voegel: string | null | 'fische';
  /** Nebel: Faktor auf die Sichtweite (1 = wie klassisch, 0,5 = dichter) */
  sicht?: number;
  /** Farbe des Fensterlichts in der Nacht (Standard warmes Gelb) */
  fensterLicht?: string;
  /** Farbe des Fensterglases am Tag */
  glas?: string;
  /** Farbe des Rauchs aus den Gebäuden */
  rauch?: string;
}

// ---- Umland ---------------------------------------------------------------------------------------------

export interface UmlandKontext {
  /** Rechteck des bebauten Dorfs (Welt-Einheiten); rundherum ist ein flacher Streifen von 4 Einheiten */
  grenzen: { minX: number; maxX: number; minZ: number; maxZ: number };
  mitte: THREE.Vector3;
  /** Geländehöhe an (x, z) */
  hoehe(x: number, z: number): number;
  /** die zwei Seen */
  seen: { x: number; z: number; r: number }[];
  /** je Dorfseite höchstens ein Ausgang: die Straße, die dieser Seite am nächsten kommt (Welt-Mitte des Feldes + Richtung nach außen) – für Tore in Mauern */
  ausgaenge: { x: number; z: number; dx: number; dz: number }[];
  rnd: () => number;
  /** schwache Grafik oder Handy: weniger Einzelteile bauen */
  sparsam: boolean;
}
export interface Umland {
  gruppe: THREE.Object3D;
  /** Animation (Luftschiff, Planeten drehen …) – nur mit Animation aufgerufen */
  tick?(t: number, dt: number): void;
  /** dunkel 0…1 (z. B. Leuchtfeuer nachts heller) */
  nacht?(dunkel: number): void;
  entsorgen?(): void;
}

export type WetterStil = 'normal' | 'aus' | 'blasen';

export interface DorfStil {
  id: DorfStilId;
  gebaeude: Record<GebaeudeArt, Bauer>;
  deko: Record<DekoArt, DekoBauer>;
  figur: FigurStil;
  /** i = laufende Nummer (für Abwechslung: jedes dritte ein Reiter statt Wagen …) */
  fahrzeug(farbe: string, i: number): Fahrzeug;
  fahrzeugFarben: string[];
  gelaende: GelaendeStil;
  himmel: HimmelStil;
  /** Wahrzeichen außerhalb des Dorfs (Stadtmauer, Galgenhügel, Planeten am Himmel …) */
  umland?(k: UmlandKontext): Umland;
  /** Regen/Schnee wie das echte Wetter, gar keins (Weltraum) oder aufsteigende Blasen (unter Wasser) */
  wetter: WetterStil;
  /** Laubfärbung, Schnee auf Dächern und Wiesen */
  jahreszeiten: boolean;
}
