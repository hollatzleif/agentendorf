import { DEKO_ARTEN, type DekoArt } from '@dorf/shared';
import { type Bausatz, giebel, halbkugel, ikosaeder, kasten, kegel, kugel, quader, torus, zylinder } from '../bausatz';
import { BAUER, KLASSIK_BAUSTELLE, KLASSIK_HAUS, dekoBauen } from '../modelle';
import { bodenFarbe } from '../jahreszeit';
import type { Bauer, DekoBauer, DorfStil, Fahrzeug, GebaeudeArt, Kostuem, Umland, UmlandKontext } from './typ';
import { drehend, fahrzeugAus, flamme, kleintier, tier, umlandAus, wehend, wippend } from './teile';

/**
 * E270: der gewohnte Look – ein freundliches, buntes Dorf von heute. Die Gebäude und die Deko kommen aus modelle.ts.
 * Gelände (Wald), Agenten, Bürgermeister und Himmel laufen im klassischen Stil über den bisherigen Code (gelaende.ts,
 * figuren.ts, szene.ts prüfen `id === 'klassisch'`), die Werte hier sind dieselben Farben zum Nachschlagen. Von hier
 * kommen die Bewohner (Passantin, Jogger, Kind, Oma, Briefträger …), die Fahrzeuge (Pkw, Lieferwagen, Bus, Traktor,
 * Radfahrerin, Eiswagen) und das Umland (Windmühle, Windräder, Bauernhof, Heißluftballons, Leuchtturm, Zeltplatz,
 * Aussichtsturm).
 */

const K = {
  hell: '#fdf8ec',
  weiss: '#ffffff',
  dunkel: '#2b3a55',
  reifen: '#222222',
  metall: '#b9b3a8',
  rot: '#e8413c',
  gelb: '#ffc23d',
  blau: '#3b6fd8',
  gruen: '#2fa36b',
  holz: '#a8703a',
  holzDunkel: '#6f4a2a',
  haar: ['#5a3a22', '#2b2420', '#c98a3a', '#8a8a8a', '#a8522a'],
  glas: '#6e9fd1',
};

// ---- Bewohner -------------------------------------------------------------------------------------------

function bewohner(i: number, rnd: () => number): Kostuem {
  const haar = K.haar[Math.floor(rnd() * 3)]!;
  switch (i % 10) {
    case 0: // Passantin im Sommerkleid mit Handtasche
      return {
        hemd: '#e8598a', hose: '#f5c9a0', schuhe: K.rot,
        extras: ({ koerper, arme, kopf }, teil) => {
          teil(koerper, zylinder(0.16, 0.26, 0.24, 10), '#e8598a', 0, 0.34, 0);
          teil(kopf, halbkugel(0.185, 12), haar, 0, 0, -0.01);
          teil(kopf, kasten(0.3, 0.3, 0.1, 0.05), haar, 0, -0.1, -0.12);
          teil(arme[0]!, kasten(0.05, 0.14, 0.16, 0.03), K.gelb, -0.06, -0.36, 0);
        },
      };
    case 1: // Jogger mit Stirnband
      return {
        hemd: '#35c9a5', hose: K.dunkel, schuhe: K.weiss,
        extras: ({ koerper, kopf }, teil) => {
          teil(kopf, halbkugel(0.18, 12), haar, 0, 0.01, -0.01);
          teil(kopf, torus(0.172, 0.02), K.rot, 0, 0.07, 0, { rx: Math.PI / 2 });
          teil(koerper, quader(0.325, 0.05, 0.225), K.weiss, 0, 0.6, 0);
          teil(koerper, quader(0.08, 0.1, 0.01), K.weiss, 0, 0.52, 0.112);
        },
      };
    case 2: // Kind mit Schirmmütze, Rucksack und Luftballon
      return {
        hemd: K.gelb, hose: K.blau, schuhe: K.rot, groesse: 0.68,
        extras: ({ koerper, arme, kopf }, teil) => {
          teil(kopf, halbkugel(0.185, 12), K.rot, 0, 0.01, 0);
          teil(kopf, quader(0.2, 0.02, 0.12), K.rot, 0, 0.04, 0.2);
          teil(koerper, kasten(0.24, 0.26, 0.1, 0.04), K.gruen, 0, 0.56, -0.16);
          teil(arme[1]!, quader(0.008, 0.6, 0.008), K.hell, 0.03, 0.0, 0.02);
          teil(arme[1]!, kugel(0.13, 10, 8), K.rot, 0.03, 0.42, 0.02, { glanz: true });
        },
      };
    case 3: // Oma mit Hut und Stock
      return {
        hemd: '#9a7ac8', hose: '#5a4a6a', schuhe: '#3a2a20', groesse: 0.9,
        extras: ({ koerper, arme, kopf }, teil) => {
          teil(koerper, zylinder(0.17, 0.25, 0.3, 10), '#5a4a6a', 0, 0.3, 0);
          teil(kopf, halbkugel(0.183, 12), '#d8d8d8', 0, 0, -0.015);
          teil(kopf, kugel(0.07, 8, 6), '#d8d8d8', 0, 0.02, -0.18);
          teil(kopf, zylinder(0.25, 0.26, 0.02, 12), K.hell, 0, 0.12, 0);
          teil(kopf, zylinder(0.14, 0.16, 0.1, 10), K.hell, 0, 0.17, 0);
          teil(kopf, kugel(0.04, 6, 5), K.rot, 0.12, 0.16, 0.1);
          teil(arme[1]!, zylinder(0.014, 0.014, 0.42, 5), K.holzDunkel, 0.02, -0.5, 0.06);
        },
      };
    case 4: // Briefträger mit Posttasche
      return {
        hemd: K.gelb, hose: K.dunkel, schuhe: '#2b2420',
        extras: ({ koerper, kopf }, teil) => {
          teil(kopf, zylinder(0.18, 0.185, 0.09, 12), K.dunkel, 0, 0.11, 0);
          teil(kopf, quader(0.22, 0.02, 0.12), K.dunkel, 0, 0.07, 0.19);
          teil(kopf, quader(0.07, 0.04, 0.01), K.gelb, 0, 0.11, 0.186);
          teil(koerper, quader(0.04, 0.5, 0.235), K.holzDunkel, 0, 0.56, 0, { rz: 0.75 });
          teil(koerper, kasten(0.1, 0.2, 0.26, 0.03), K.holz, -0.2, 0.36, 0.02);
          teil(koerper, quader(0.02, 0.06, 0.16), K.hell, -0.2, 0.47, 0.02);
        },
      };
    case 5: // Handwerker mit Helm und Werkzeuggürtel
      return {
        hemd: K.rot, hose: '#3a5fa8', schuhe: '#5a3a22',
        extras: ({ koerper, arme, kopf }, teil) => {
          teil(kopf, halbkugel(0.19, 12), K.gelb, 0, 0.02, 0);
          teil(kopf, quader(0.24, 0.02, 0.14), K.gelb, 0, 0.03, 0.17);
          teil(koerper, kasten(0.24, 0.22, 0.02, 0.01), '#3a5fa8', 0, 0.56, 0.115);
          teil(koerper, quader(0.335, 0.05, 0.235), K.holzDunkel, 0, 0.4, 0);
          teil(arme[1]!, quader(0.03, 0.26, 0.03), K.holz, 0.02, -0.36, 0.08, { rx: 1.0 });
          teil(arme[1]!, quader(0.05, 0.06, 0.12), K.metall, 0.02, -0.29, 0.2, { rx: 1.0 });
        },
      };
    case 6: // Studentin mit Rucksack, Zopf und Brille
      return {
        hemd: '#5ab0e8', hose: '#3a4a6a', schuhe: K.weiss,
        extras: ({ koerper, kopf }, teil) => {
          teil(kopf, halbkugel(0.185, 12), haar, 0, 0, -0.01);
          teil(kopf, zylinder(0.045, 0.02, 0.28, 6), haar, 0, -0.06, -0.21, { rx: -0.5 });
          for (const s of [-1, 1]) teil(kopf, torus(0.04, 0.008), K.dunkel, s * 0.06, 0.03, 0.168);
          teil(koerper, kasten(0.26, 0.3, 0.12, 0.05), '#f28c28', 0, 0.56, -0.17);
          teil(koerper, quader(0.14, 0.1, 0.02), K.dunkel, 0, 0.5, -0.235);
        },
      };
    case 7: // Koch mit Kochmütze, Schürze und Kochlöffel
      return {
        hemd: K.weiss, hose: '#56606b', schuhe: '#2b2420',
        extras: ({ koerper, arme, kopf }, teil) => {
          teil(kopf, zylinder(0.15, 0.16, 0.16, 12), K.weiss, 0, 0.19, 0);
          teil(kopf, kugel(0.19, 10, 8), K.weiss, 0, 0.32, 0, { rx: 0 });
          teil(koerper, kasten(0.26, 0.4, 0.02, 0.01), K.hell, 0, 0.44, 0.115);
          teil(koerper, quader(0.06, 0.04, 0.02), K.rot, 0, 0.74, 0.11);
          teil(arme[1]!, zylinder(0.012, 0.012, 0.3, 5), K.holz, 0.02, -0.26, 0.12, { rx: 1.2 });
          teil(arme[1]!, kugel(0.04, 6, 5), K.holz, 0.02, -0.2, 0.27);
        },
      };
    case 8: // Opa mit Schiebermütze, Schnurrbart und Zeitung
      return {
        hemd: '#7a8a5a', hose: '#6a5a4a', schuhe: '#3a2a20', groesse: 0.95,
        extras: ({ koerper, arme, kopf }, teil) => {
          teil(kopf, halbkugel(0.186, 12), '#6a5a4a', 0, 0.03, 0);
          teil(kopf, quader(0.2, 0.025, 0.1), '#6a5a4a', 0, 0.06, 0.19);
          for (const s of [-1, 1]) teil(kopf, kasten(0.08, 0.03, 0.03, 0.012), '#d8d8d8', s * 0.045, -0.03, 0.17, { rz: -s * 0.25 });
          teil(koerper, quader(0.325, 0.3, 0.02), '#5a4a3a', 0, 0.55, -0.105);
          teil(arme[0]!, kasten(0.03, 0.2, 0.14, 0.01), K.hell, -0.07, -0.2, 0.02);
        },
      };
    default: // Gärtnerin mit Strohhut, Schürze und Gießkanne
      return {
        hemd: '#f2a0a0', hose: '#4a7a4a', schuhe: K.gruen,
        extras: ({ koerper, arme, kopf }, teil) => {
          teil(kopf, zylinder(0.3, 0.31, 0.02, 12), '#e3c169', 0, 0.1, 0);
          teil(kopf, halbkugel(0.185, 12), '#e3c169', 0, 0.04, 0);
          teil(kopf, kasten(0.3, 0.2, 0.08, 0.04), haar, 0, -0.08, -0.13);
          teil(koerper, kasten(0.28, 0.36, 0.02, 0.01), '#4a7a4a', 0, 0.44, 0.115);
          teil(arme[1]!, zylinder(0.07, 0.08, 0.14, 8), K.gruen, 0.02, -0.4, 0.04);
          teil(arme[1]!, zylinder(0.012, 0.016, 0.2, 5), K.gruen, 0.02, -0.34, 0.16, { rx: 1.0 });
        },
      };
  }
}

// ---- Fahrzeuge ------------------------------------------------------------------------------------------

/** Achse mit zwei Rädern (drehen sich beim Fahren); Mitte bei x, Radius r, Spur = Abstand der Räder von der Mitte */
function achse(b: Bausatz, x: number, r: number, spur: number, kappe: string = K.metall) {
  b.lebendig(x, r, 0, (u) => {
    for (const s of [-1, 1]) {
      u.teil(zylinder(r, r, 0.07, 12), K.reifen, 0, 0, s * spur, { rx: Math.PI / 2, keinSchatten: true });
      u.teil(quader(r * 1.3, r * 0.34, 0.078), kappe, 0, 0, s * spur, { keinSchatten: true });
      u.teil(quader(r * 0.34, r * 1.3, 0.078), kappe, 0, 0, s * spur, { keinSchatten: true });
    }
  }, (obj, t) => void (obj.rotation.z = -t * 5));
}
function lichter(b: Bausatz, vorn: number, hinten: number, y: number, z: number) {
  for (const s of [-1, 1]) b.teil(quader(0.02, 0.05, 0.09), '#fff7d0', vorn, y, s * z, { leuchten: '#fff3b0' });
  for (const s of [-1, 1]) b.teil(quader(0.02, 0.05, 0.09), '#ff4b3a', hinten, y, s * z, { leuchten: '#ff2a1a' });
}
const federn = (staerke: number, i: number) => (obj: { position: { y: number }; rotation: { z: number } }, t: number) => {
  obj.position.y = Math.abs(Math.sin(t * 6.3 + i * 1.7)) * staerke;
  obj.rotation.z = Math.sin(t * 3.1 + i) * staerke * 0.6;
};

function pkw(farbe: string, i: number): Fahrzeug {
  const art = Math.floor(i / 3) % 3; // Limousine, Kombi mit Dachbox, Cabrio
  return fahrzeugAus((b) => {
    b.teil(kasten(0.9, 0.24, 0.46, 0.08), farbe, 0, 0.25, 0);
    if (art === 2) {
      b.teil(quader(0.02, 0.14, 0.38), K.glas, 0.17, 0.42, 0, { glanz: true, rz: -0.35 });
      b.teil(kasten(0.3, 0.1, 0.36, 0.03), K.metall, -0.12, 0.38, 0);
      b.teil(kugel(0.07, 8, 6), '#f5c9a0', -0.02, 0.5, 0.08);
      b.teil(halbkugel(0.075, 8), K.haar[i % K.haar.length]!, -0.02, 0.51, 0.08);
    } else {
      const lang = art === 1 ? 0.62 : 0.5;
      const mx = art === 1 ? -0.1 : -0.04;
      b.teil(kasten(lang, 0.22, 0.42, 0.08), farbe, mx, 0.45, 0);
      b.teil(quader(0.02, 0.15, 0.36), K.glas, mx + lang / 2 + 0.005, 0.46, 0, { glanz: true, rz: -0.3 });
      b.teil(quader(0.02, 0.15, 0.36), K.glas, mx - lang / 2, 0.46, 0, { glanz: true, rz: 0.3 });
      for (const s of [-1, 1]) for (let q = 0; q < 2; q++) b.teil(quader(lang / 2 - 0.08, 0.13, 0.02), K.glas, mx - lang / 4 + 0.02 + q * (lang / 2 - 0.04), 0.46, s * 0.212, { glanz: true });
      if (art === 1) {
        b.teil(kasten(0.4, 0.09, 0.3, 0.04), K.metall, -0.1, 0.62, 0);
        for (const s of [-1, 1]) b.teil(quader(0.5, 0.015, 0.015), K.metall, -0.1, 0.57, s * 0.17);
      }
    }
    for (const s of [-1, 1]) b.teil(quader(0.04, 0.06, 0.44), K.metall, s * 0.45, 0.16, 0);
    for (const s of [-1, 1]) b.teil(quader(0.04, 0.035, 0.05), farbe, 0.2, 0.39, s * 0.25);
    lichter(b, 0.452, -0.452, 0.28, 0.16);
    achse(b, 0.28, 0.1, 0.22);
    achse(b, -0.28, 0.1, 0.22);
  }, { tick: federn(0.006, i) });
}
function lieferwagen(farbe: string, i: number): Fahrzeug {
  return fahrzeugAus((b) => {
    b.teil(kasten(0.66, 0.5, 0.48, 0.05), K.hell, -0.2, 0.42, 0);
    b.teil(kasten(0.34, 0.36, 0.46, 0.07), farbe, 0.3, 0.35, 0);
    b.teil(quader(0.67, 0.1, 0.485), farbe, -0.2, 0.3, 0);
    b.teil(quader(0.02, 0.16, 0.38), K.glas, 0.45, 0.43, 0, { glanz: true, rz: -0.25 });
    for (const s of [-1, 1]) b.teil(quader(0.16, 0.13, 0.02), K.glas, 0.3, 0.43, s * 0.232, { glanz: true });
    for (const s of [-1, 1]) b.teil(quader(0.2, 0.16, 0.012), farbe, -0.2, 0.5, s * 0.243);
    for (const s of [-1, 1]) b.teil(quader(0.04, 0.06, 0.46), K.metall, -0.02 + s * 0.52, 0.16, 0);
    b.teil(quader(0.012, 0.42, 0.02), K.metall, -0.535, 0.42, 0);
    lichter(b, 0.475, -0.535, 0.25, 0.17);
    achse(b, 0.28, 0.1, 0.23);
    achse(b, -0.3, 0.1, 0.23);
  }, { tick: federn(0.007, i) });
}
function bus(farbe: string, i: number): Fahrzeug {
  return fahrzeugAus((b) => {
    b.teil(kasten(1.22, 0.52, 0.5, 0.07), farbe, 0, 0.42, 0);
    b.teil(quader(1.225, 0.07, 0.505), K.hell, 0, 0.3, 0);
    b.teil(kasten(1.1, 0.04, 0.42, 0.015), K.hell, 0, 0.7, 0);
    b.teil(quader(0.02, 0.22, 0.42), K.glas, 0.612, 0.5, 0, { glanz: true });
    for (const s of [-1, 1]) for (let q = 0; q < 5; q++) b.teil(quader(0.18, 0.17, 0.02), K.glas, -0.46 + q * 0.23, 0.52, s * 0.252, { glanz: true });
    b.teil(quader(0.012, 0.07, 0.3), K.gelb, 0.616, 0.64, 0, { leuchten: '#ffb627' });
    b.teil(quader(0.14, 0.34, 0.012), K.hell, 0.4, 0.36, 0.256);
    for (const s of [-1, 1]) b.teil(quader(0.04, 0.06, 0.48), K.metall, s * 0.61, 0.17, 0);
    // Fahrgäste hinter den Scheiben
    for (let q = 0; q < 3; q++) b.teil(kugel(0.06, 6, 5), '#f5c9a0', -0.4 + q * 0.3, 0.5, 0.17 - (q % 2) * 0.34);
    lichter(b, 0.616, -0.616, 0.26, 0.18);
    achse(b, 0.38, 0.1, 0.24);
    achse(b, -0.38, 0.1, 0.24);
  }, { massstab: 0.82, tick: federn(0.005, i) });
}
function traktor(farbe: string, i: number): Fahrzeug {
  return fahrzeugAus((b) => {
    b.teil(kasten(0.5, 0.2, 0.26, 0.05), farbe, 0.2, 0.36, 0);
    b.teil(kasten(0.36, 0.2, 0.34, 0.05), farbe, -0.2, 0.36, 0);
    for (const [px, pz] of [[-0.04, -0.15], [-0.04, 0.15], [-0.36, -0.15], [-0.36, 0.15]] as const) b.teil(quader(0.025, 0.3, 0.025), K.reifen, px, 0.6, pz);
    b.teil(kasten(0.42, 0.04, 0.4, 0.015), farbe, -0.2, 0.76, 0);
    b.teil(quader(0.02, 0.24, 0.3), K.glas, -0.03, 0.6, 0, { glanz: true });
    b.teil(zylinder(0.025, 0.025, 0.3, 6), K.reifen, 0.3, 0.6, 0.08);
    b.teil(kugel(0.08, 8, 6), '#f5c9a0', -0.2, 0.6, 0);
    b.teil(zylinder(0.13, 0.14, 0.02, 10), '#e3c169', -0.2, 0.67, 0);
    b.teil(halbkugel(0.085, 8), '#e3c169', -0.2, 0.63, 0);
    // Anhängerkupplung mit Heuballen
    b.teil(quader(0.26, 0.04, 0.3), K.holz, -0.52, 0.3, 0);
    b.teil(zylinder(0.13, 0.13, 0.28, 10), '#e3c169', -0.52, 0.45, 0, { rx: Math.PI / 2 });
    lichter(b, 0.452, -0.4, 0.4, 0.09);
    achse(b, 0.3, 0.11, 0.2, K.gelb);
    achse(b, -0.22, 0.2, 0.24, K.gelb);
  }, { massstab: 0.8, tick: federn(0.014, i) });
}
function radfahrerin(farbe: string, i: number): Fahrzeug {
  return fahrzeugAus((b) => {
    for (const x of [-0.26, 0.26])
      b.lebendig(x, 0.17, 0, (u) => {
        u.teil(torus(0.15, 0.018), K.reifen, 0, 0, 0, { keinSchatten: true });
        for (let k = 0; k < 3; k++) u.teil(quader(0.29, 0.012, 0.012), K.reifen, 0, 0, 0, { rz: (k * Math.PI) / 3, keinSchatten: true });
      }, (obj, t) => void (obj.rotation.z = -t * 4));
    b.teil(quader(0.34, 0.03, 0.03), farbe, 0.02, 0.38, 0, { rz: 0.1 });
    b.teil(quader(0.32, 0.03, 0.03), farbe, -0.09, 0.27, 0, { rz: -0.75 });
    b.teil(quader(0.32, 0.03, 0.03), farbe, 0.14, 0.28, 0, { rz: 0.9 });
    b.teil(quader(0.03, 0.3, 0.03), farbe, 0.23, 0.36, 0, { rz: 0.25 });
    b.teil(quader(0.03, 0.03, 0.34), K.reifen, 0.19, 0.53, 0);
    b.teil(quader(0.14, 0.035, 0.07), K.reifen, -0.16, 0.5, 0);
    b.teil(quader(0.16, 0.12, 0.22), K.holz, 0.36, 0.46, 0);
    // die Fahrerin: Beine, Rumpf vorgebeugt, Arme zum Lenker, Kopf mit Helm
    for (const s of [-1, 1]) b.teil(kasten(0.08, 0.3, 0.08, 0.03), K.dunkel, -0.08, 0.4, s * 0.07, { rz: s * 0.25 - 0.3 });
    b.teil(kasten(0.2, 0.32, 0.24, 0.07), farbe, -0.1, 0.7, 0, { rz: -0.3 });
    for (const s of [-1, 1]) b.teil(kasten(0.3, 0.07, 0.07, 0.03), farbe, 0.07, 0.68, s * 0.13, { rz: -0.5 });
    b.teil(kugel(0.11, 10, 8), '#f5c9a0', 0, 0.96, 0);
    b.teil(halbkugel(0.12, 10), i % 2 ? K.weiss : K.gelb, 0, 0.98, 0);
  }, { massstab: 0.8, tick: (obj, t) => void (obj.rotation.x = Math.sin(t * 2.2 + i) * 0.05) });
}
function eiswagen(farbe: string, i: number): Fahrzeug {
  return fahrzeugAus((b) => {
    b.teil(kasten(0.7, 0.5, 0.48, 0.05), K.hell, -0.16, 0.42, 0);
    b.teil(kasten(0.3, 0.34, 0.46, 0.07), farbe, 0.33, 0.34, 0);
    b.teil(quader(0.02, 0.15, 0.38), K.glas, 0.47, 0.42, 0, { glanz: true, rz: -0.25 });
    // Verkaufsfenster mit gestreifter Markise
    b.teil(quader(0.4, 0.18, 0.012), K.glas, -0.16, 0.48, 0.243, { glanz: true });
    for (let q = 0; q < 5; q++) b.teil(quader(0.09, 0.02, 0.14), q % 2 ? K.hell : farbe, -0.34 + q * 0.09, 0.62, 0.3, { rx: 0.35 });
    b.teil(quader(0.71, 0.08, 0.485), farbe, -0.16, 0.24, 0);
    // große Eistüte auf dem Dach
    b.teil(kegel(0.09, 0.24, 8), '#e2b46b', -0.16, 0.78, 0, { rx: Math.PI });
    b.teil(kugel(0.1, 8, 6), '#f9d5e5', -0.16, 0.93, 0);
    b.teil(kugel(0.075, 8, 6), K.hell, -0.16, 1.04, 0);
    for (const s of [-1, 1]) b.teil(quader(0.04, 0.06, 0.46), K.metall, -0.02 + s * 0.5, 0.16, 0);
    lichter(b, 0.485, -0.515, 0.25, 0.17);
    achse(b, 0.28, 0.1, 0.23);
    achse(b, -0.3, 0.1, 0.23);
  }, { tick: federn(0.007, i) });
}

function fahrzeug(farbe: string, i: number): Fahrzeug {
  switch (i % 8) {
    case 1:
      return lieferwagen(farbe, i);
    case 2:
      return bus(farbe, i);
    case 4:
      return radfahrerin(farbe, i);
    case 5:
      return traktor(farbe, i);
    case 7:
      return eiswagen(farbe, i);
    default:
      return pkw(farbe, i);
  }
}

// ---- Umland ---------------------------------------------------------------------------------------------

function ballon(b: Bausatz, x: number, y: number, z: number, f1: string, f2: string, s: number, weite: number) {
  b.lebendig(x, y, z, (u) => {
    u.mit(0, 0, 0, 0, () => {
      u.teil(kugel(1.5, 14, 10), f1, 0, 0, 0, { keinSchatten: true });
      for (let k = 0; k < 4; k++) u.mit(0, 0, 0, (k * Math.PI) / 4, () => u.teil(kugel(1.52, 6, 10), f2, 0, 0, 0, { sx: 0.2, keinSchatten: true }));
      u.teil(kegel(0.9, 1.3, 8), f1, 0, -1.55, 0, { rx: Math.PI, keinSchatten: true });
      u.teil(kasten(0.5, 0.4, 0.5, 0.05), K.holz, 0, -2.75, 0, { keinSchatten: true });
      for (const [sx, sz] of [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]] as const) u.teil(quader(0.015, 0.7, 0.015), K.holz, sx * 1.4, -2.3, sz * 1.4, { keinSchatten: true });
    }, s);
  }, (obj, t) => {
    obj.position.x = Math.sin(t * 0.045) * weite;
    obj.position.z = Math.sin(t * 0.031 + 1) * weite * 0.5;
    obj.position.y = Math.sin(t * 0.21) * 0.8;
    obj.rotation.y = t * 0.05;
  });
}

function umland(k: UmlandKontext): Umland {
  const g = k.grenzen;
  const tief = g.maxZ - g.minZ;
  const breit = g.maxX - g.minX;
  const y0 = (x: number, z: number) => Math.max(0, k.hoehe(x, z));
  return umlandAus((b) => {
    // --- Windmühle im Osten: die Flügel drehen sich
    {
      const x = g.maxX + 11;
      const z = k.mitte.z + tief * 0.2;
      b.mit(x, y0(x, z), z, -0.9, () => {
        b.teil(zylinder(1.5, 1.6, 0.3, 10), '#b9b3a8', 0, 0.15, 0);
        b.teil(zylinder(0.95, 1.4, 3.4, 10), K.hell, 0, 1.9, 0, { flach: true });
        b.teil(zylinder(1.5, 1.5, 0.08, 10), K.holz, 0, 1.5, 0);
        for (let i = 0; i < 10; i++) b.teil(quader(0.05, 0.3, 0.05), K.holz, Math.cos(i * 0.628) * 1.45, 1.68, Math.sin(i * 0.628) * 1.45);
        b.teil(kegel(1.2, 1.2, 10), K.rot, 0, 4.2, 0, { flach: true });
        b.teil(kasten(0.5, 0.9, 0.08, 0.02), K.blau, 0, 0.75, 1.36);
        for (const [fy, fa] of [[2.4, 0.9], [3.0, -0.8], [2.2, 2.6]] as const) b.teil(quader(0.26, 0.34, 0.06), K.glas, Math.sin(fa) * 1.08, fy, Math.cos(fa) * 1.08, { ry: fa, glanz: true });
        b.teil(zylinder(0.08, 0.08, 0.7, 8), K.holzDunkel, 0, 3.4, 1.05, { rx: Math.PI / 2 });
        drehend(b, 0, 3.4, 1.42, (u) => {
          for (let i = 0; i < 4; i++) {
            const a = (i * Math.PI) / 2;
            u.teil(quader(0.07, 2.3, 0.05), K.holzDunkel, Math.sin(a) * 1.15, Math.cos(a) * 1.15, 0, { rz: -a, keinSchatten: true });
            u.teil(quader(0.5, 1.7, 0.02), K.weiss, Math.sin(a) * 1.35 + Math.cos(a) * 0.28, Math.cos(a) * 1.35 - Math.sin(a) * 0.28, 0, { rz: -a, keinSchatten: true });
          }
          u.teil(kugel(0.14, 8, 6), K.holzDunkel, 0, 0, 0, { keinSchatten: true });
        }, { achse: 'z', tempo: 0.5 });
      });
    }
    // --- Windräder auf dem Hügel hinter dem Dorf
    {
      const n = k.sparsam ? 2 : 3;
      for (let i = 0; i < n; i++) {
        const x = k.mitte.x + breit * 0.25 + i * 4.2;
        const z = g.minZ - 15 - (i % 2) * 3;
        const h = 5.2 + (i % 2) * 0.8;
        b.mit(x, y0(x, z), z, 0.3 - i * 0.15, () => {
          b.teil(zylinder(0.09, 0.2, h, 8), K.weiss, 0, h / 2, 0);
          b.teil(kasten(0.3, 0.26, 0.6, 0.08), K.weiss, 0, h, 0.05);
          drehend(b, 0, h, 0.4, (u) => {
            for (let j = 0; j < 3; j++) {
              const a = (j * Math.PI * 2) / 3;
              u.teil(quader(0.16, 2.2, 0.03), K.weiss, Math.sin(a) * 1.1, Math.cos(a) * 1.1, 0, { rz: -a, keinSchatten: true });
            }
            u.teil(kegel(0.13, 0.3, 8), K.rot, 0, 0, 0.1, { rx: Math.PI / 2, keinSchatten: true });
          }, { achse: 'z', tempo: 1.1 + i * 0.25 });
        });
      }
    }
    // --- Bauernhof im Westen: rote Scheune, Silo, Weide mit Kühen und Schafen, Traktor
    {
      const x = g.minX - 11;
      const z = k.mitte.z - tief * 0.2;
      b.mit(x, y0(x, z), z, 0.6, () => {
        b.teil(kasten(3.2, 1.8, 2.2, 0.03), '#c0392b', 0, 0.9, 0);
        b.teil(giebel(2.2, 1.1, 3.2), '#c0392b', 0, 1.8, 0, { ry: Math.PI / 2 });
        for (const s of [-1, 1]) b.teil(quader(3.4, 0.08, 1.75), '#5f6f8a', 0, 2.38, s * 0.62, { rx: s * 0.79 });
        b.teil(quader(0.9, 1.2, 0.04), K.hell, 0, 0.6, 1.11);
        for (const s of [-1, 1]) b.teil(quader(0.06, 1.3, 0.05), '#c0392b', s * 0.2, 0.6, 1.13, { rz: s * 0.62 });
        b.teil(quader(0.4, 0.4, 0.04), K.hell, 0, 2.2, 1.11);
        for (const s of [-1, 1]) b.teil(quader(0.06, 1.8, 0.06), K.hell, s * 1.58, 0.9, 1.08);
        // Silo
        b.teil(zylinder(0.7, 0.7, 3.0, 12), '#d8dde2', 2.5, 1.5, -0.3);
        b.teil(halbkugel(0.7, 12), '#b9b3a8', 2.5, 3.0, -0.3);
        for (let i = 0; i < 4; i++) b.teil(zylinder(0.71, 0.71, 0.04, 12), '#b9b3a8', 2.5, 0.5 + i * 0.7, -0.3);
        // Weide mit Zaun
        for (let i = 0; i <= 8; i++) for (const s of [-1, 1]) b.teil(quader(0.08, 0.5, 0.08), K.holz, -3 + i * 0.75, 0.25, 3.8 + s * 1.6);
        for (const s of [-1, 1]) for (const yy of [0.2, 0.4]) b.teil(quader(6.0, 0.05, 0.04), K.holz, 0, yy, 3.8 + s * 1.6);
        for (const s of [-1, 1]) for (const yy of [0.2, 0.4]) b.teil(quader(0.04, 0.05, 3.2), K.holz, s * 3, yy, 3.8);
        tier(b, -1.6, 3.5, 'ochse', K.hell, { s: 0.9, ry: 0.4, maehne: '#2b2420' });
        tier(b, 0.6, 4.4, 'ochse', '#8a5a32', { s: 0.85, ry: 2.6 });
        if (!k.sparsam) {
          tier(b, 2.0, 3.2, 'pferd', '#6f4a2a', { s: 0.9, ry: -0.5 });
          for (const [sx, sz, sr] of [[-0.6, 3.0, 1.0], [-2.3, 4.6, 2.2], [1.6, 4.7, 0.2]] as const) kleintier(b, sx, sz, 'schaf', K.hell, { ry: sr, s: 1.3 });
        }
        // Heuballen und Trog
        for (const [hx, hz] of [[-2.4, 1.6], [-1.8, 1.9]] as const) b.teil(zylinder(0.35, 0.35, 0.5, 12), '#e3c169', hx, 0.35, hz, { rz: Math.PI / 2 });
        b.teil(kasten(0.9, 0.2, 0.3, 0.03), K.holzDunkel, 2.2, 0.15, 2.6);
        // Wetterfahne dreht träge
        b.teil(quader(0.04, 0.5, 0.04), K.dunkel, 0, 3.15, 0);
        b.lebendig(0, 3.4, 0, (u) => {
          u.teil(quader(0.6, 0.03, 0.03), K.dunkel, 0, 0, 0, { keinSchatten: true });
          u.teil(quader(0.2, 0.2, 0.02), K.dunkel, -0.25, 0.1, 0, { keinSchatten: true });
        }, (obj, t) => void (obj.rotation.y = Math.sin(t * 0.3) * 1.2));
      });
    }
    // --- Leuchtturm am großen See, Segelboot auf dem Wasser
    const see = [...k.seen].sort((p, q) => q.r - p.r);
    if (see[0]) {
      const s = see[0];
      const w = Math.atan2(s.z - k.mitte.z, s.x - k.mitte.x) + 0.9;
      const x = s.x + Math.cos(w) * (s.r + 2.3);
      const z = s.z + Math.sin(w) * (s.r + 2.3);
      b.mit(x, y0(x, z), z, 0, () => {
        b.teil(zylinder(1.0, 1.2, 0.4, 12), '#b9b3a8', 0, 0.2, 0);
        for (let i = 0; i < 5; i++) b.teil(zylinder(0.62 - i * 0.07, 0.69 - i * 0.07, 0.9, 12), i % 2 ? K.hell : K.rot, 0, 0.85 + i * 0.9, 0);
        b.teil(zylinder(0.6, 0.6, 0.08, 12), K.dunkel, 0, 4.94, 0);
        for (let i = 0; i < 8; i++) b.teil(quader(0.03, 0.3, 0.03), K.dunkel, Math.cos(i * 0.785) * 0.57, 5.12, Math.sin(i * 0.785) * 0.57);
        b.teil(zylinder(0.32, 0.32, 0.6, 10), '#ffe39a', 0, 5.28, 0, { leuchten: '#ffcc55' });
        b.teil(kegel(0.48, 0.5, 10), K.rot, 0, 5.83, 0);
        b.teil(quader(0.3, 0.6, 0.05), K.dunkel, 0, 0.7, 0.68);
        // kleines Wärterhaus
        b.teil(kasten(1.2, 0.8, 1.0, 0.03), K.hell, 1.4, 0.4, 0.2);
        b.teil(giebel(1.0, 0.5, 1.3), K.rot, 1.4, 0.8, 0.2, { ry: Math.PI / 2 });
        drehend(b, 0, 5.28, 0, (u) => u.teil(quader(4.6, 0.1, 0.16), '#ffe39a', 0, 0, 0, { leuchten: '#ffcc55', transparent: 0.3, keinSchatten: true }), { achse: 'y', tempo: 0.7 });
      });
      wippend(b, s.x - s.r * 0.25, -0.16, s.z + s.r * 0.15, (u) => {
        u.teil(kasten(1.3, 0.24, 0.5, 0.08), K.hell, 0, 0.1, 0, { keinSchatten: true });
        u.teil(quader(1.32, 0.06, 0.52), K.rot, 0, 0.2, 0, { keinSchatten: true });
        u.teil(quader(0.04, 1.7, 0.04), K.hell, 0.1, 1.05, 0, { keinSchatten: true });
        u.teil(giebel(1.5, 0.75, 0.02), K.hell, -0.28, 0.35, 0, { rz: Math.PI / 2, keinSchatten: true });
        u.teil(giebel(1.1, 0.5, 0.02), K.rot, 0.38, 0.4, 0, { rz: -Math.PI / 2, keinSchatten: true });
      }, { hub: 0.03, tempo: 1.1, schaukel: 0.05, dreh: 0.06, ry: 0.7 });
    }
    // --- Zeltplatz am kleinen See: Zelte, Lagerfeuer, Steg mit Ruderboot
    if (see[1]) {
      const s = see[1];
      const w = Math.atan2(s.z - k.mitte.z, s.x - k.mitte.x) - 1.1;
      const x = s.x + Math.cos(w) * (s.r + 2.6);
      const z = s.z + Math.sin(w) * (s.r + 2.6);
      b.mit(x, y0(x, z), z, -w + Math.PI / 2, () => {
        for (const [tx, tz, tr, f] of [[-1.3, 0.3, 0.4, K.rot], [0.1, 1.0, -0.2, K.gelb], [1.5, 0.4, -0.7, K.blau]] as const)
          b.mit(tx, 0, tz, tr, () => {
            b.teil(giebel(1.0, 0.7, 1.2), f, 0, 0, 0);
            b.teil(giebel(0.4, 0.5, 0.02), K.dunkel, 0, 0, 0.605);
            b.teil(quader(0.02, 0.85, 0.02), K.holz, 0, 0.42, 0.62);
          });
        for (let i = 0; i < 6; i++) b.teil(ikosaeder(0.09, 0), '#9aa1a8', Math.cos(i * 1.05) * 0.26, 0.05, -0.9 + Math.sin(i * 1.05) * 0.26, { flach: true });
        for (const a of [0.3, 1.9]) b.teil(zylinder(0.04, 0.04, 0.4, 5), K.holzDunkel, 0, 0.08, -0.9, { rz: Math.PI / 2, ry: a });
        flamme(b, 0, 0.1, -0.9, { s: 1.6, licht: false });
        for (const [lx, lz, lr] of [[-0.7, -1.1, 0.5], [0.7, -1.2, -0.5]] as const) b.teil(zylinder(0.1, 0.1, 0.7, 7), K.holz, lx, 0.1, lz, { rz: Math.PI / 2, ry: lr });
        // Wimpel am Mast
        b.teil(quader(0.04, 1.8, 0.04), K.holz, 2.4, 0.9, -0.6);
        wehend(b, 2.4, 1.75, -0.6, (u) => u.teil(giebel(0.3, 0.5, 0.015), K.rot, 0.25, -0.15, 0, { rz: -Math.PI / 2, keinSchatten: true }), { achse: 'y', staerke: 0.4, tempo: 1.4 });
      });
      // Steg mit Ruderboot (auf dem Wasser, zum See hin)
      const sx = s.x + Math.cos(w) * (s.r + 0.3);
      const sz = s.z + Math.sin(w) * (s.r + 0.3);
      b.mit(sx, -0.1, sz, -w, () => {
        b.teil(quader(2.2, 0.06, 0.5), K.holz, 0, 0.12, 0);
        for (const px of [-0.9, 0, 0.9]) for (const q of [-1, 1]) b.teil(zylinder(0.05, 0.05, 0.6, 6), K.holzDunkel, px, -0.05, q * 0.24);
      });
      wippend(b, s.x + Math.cos(w) * (s.r - 1.2), -0.17, s.z + Math.sin(w) * (s.r - 1.2) + 0.6, (u) => {
        u.teil(kasten(0.9, 0.2, 0.4, 0.08), K.gruen, 0, 0.08, 0, { keinSchatten: true });
        u.teil(quader(0.7, 0.03, 0.3), K.holz, 0, 0.16, 0, { keinSchatten: true });
        for (const q of [-1, 1]) u.teil(quader(0.03, 0.03, 0.7), K.holz, 0, 0.2, q * 0.3, { rx: q * 0.3, keinSchatten: true });
      }, { hub: 0.02, tempo: 1.4, schaukel: 0.06, ry: 0.4 });
    }
    // --- Aussichtsturm aus Holz auf dem Hügel im Nordwesten, Fahne obenauf
    {
      const x = g.minX - 6;
      const z = g.minZ - 13;
      b.mit(x, y0(x, z), z, 0.4, () => {
        for (const [px, pz] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]] as const) b.teil(quader(0.12, 4.2, 0.12), K.holz, px * 0.9, 2.1, pz * 0.9, { rz: -px * 0.06, rx: pz * 0.06 });
        for (let e = 0; e < 3; e++) {
          for (const s of [-1, 1]) {
            b.teil(quader(1.3, 0.07, 0.07), K.holzDunkel, 0, 0.9 + e * 1.1, s * 0.56);
            b.teil(quader(0.07, 0.07, 1.3), K.holzDunkel, s * 0.56, 0.9 + e * 1.1, 0);
            b.teil(quader(1.5, 0.06, 0.06), K.holzDunkel, 0, 1.4 + e * 1.1, s * 0.55, { rz: s * (e % 2 ? 0.7 : -0.7) });
          }
        }
        b.teil(kasten(1.7, 0.1, 1.7, 0.02), K.holz, 0, 4.2, 0);
        for (const s of [-1, 1]) {
          b.teil(quader(1.7, 0.06, 0.06), K.holz, 0, 4.75, s * 0.82);
          b.teil(quader(0.06, 0.06, 1.7), K.holz, s * 0.82, 4.75, 0);
          for (const q of [-1, 1]) b.teil(quader(0.07, 1.4, 0.07), K.holz, s * 0.8, 4.9, q * 0.8);
        }
        b.teil(kegel(1.4, 0.8, 4), K.rot, 0, 6.0, 0, { ry: Math.PI / 4, flach: true });
        // zwei Ausflügler oben
        for (const [fx, f] of [[-0.3, K.blau], [0.3, K.gelb]] as const) {
          b.teil(kasten(0.2, 0.34, 0.16, 0.05), f, fx, 4.6, 0.6);
          b.teil(kugel(0.1, 8, 6), '#f5c9a0', fx, 4.88, 0.6);
        }
        b.teil(quader(0.03, 0.9, 0.03), K.dunkel, 0, 6.8, 0);
        wehend(b, 0, 7.2, 0, (u) => {
          u.teil(quader(0.6, 0.18, 0.02), K.rot, 0.32, -0.09, 0, { keinSchatten: true });
          u.teil(quader(0.6, 0.18, 0.02), K.weiss, 0.32, -0.27, 0, { keinSchatten: true });
        }, { achse: 'y', staerke: 0.4, tempo: 1.3 });
      });
    }
    // --- Heißluftballons ziehen langsam über das Land
    ballon(b, g.maxX + 6, 11, g.minZ - 8, K.rot, K.gelb, 1, 5);
    if (!k.sparsam) ballon(b, g.minX - 12, 14, g.minZ - 20, K.blau, K.hell, 0.85, 7);
    // --- Drachen über dem Zeltplatz
    if (see[1] && !k.sparsam) {
      const s = see[1];
      b.lebendig(s.x - 3, 6.5, s.z + 4, (u) => {
        u.teil(quader(0.7, 0.9, 0.02), K.rot, 0, 0, 0, { rz: Math.PI / 4, sx: 0.8, keinSchatten: true });
        for (let i = 0; i < 4; i++) u.teil(quader(0.12, 0.08, 0.02), K.gelb, -0.1 - i * 0.14, -0.55 - i * 0.2, 0, { rz: i % 2 ? 0.6 : -0.6, keinSchatten: true });
      }, (obj, t) => {
        obj.position.x = Math.sin(t * 0.7) * 1.2;
        obj.position.y = Math.sin(t * 1.1) * 0.5;
        obj.rotation.z = Math.sin(t * 0.7) * 0.3;
      });
    }
  });
}

// ---- Stil -----------------------------------------------------------------------------------------------

const klassisch: DorfStil = {
  id: 'klassisch',
  gebaeude: { ...(BAUER as Record<string, Bauer>), haus: KLASSIK_HAUS, baustelle: KLASSIK_BAUSTELLE } as Record<GebaeudeArt, Bauer>,
  deko: Object.fromEntries(DEKO_ARTEN.map((art) => [art, ((b, x, z, ry, rnd) => dekoBauen(b, art, x, z, Math.round(ry / (Math.PI / 2)), rnd)) satisfies DekoBauer])) as Record<DekoArt, DekoBauer>,
  figur: {
    agent: (o) => ({ hemd: o.motor === 'api' ? '#3b6fd8' : '#e8762a', hose: '#34405a' }),
    buergermeister: () => ({ hemd: '#2b2b3a', hose: '#2b2b3a' }),
    bewohner,
  },
  fahrzeug,
  fahrzeugFarben: ['#e8413c', '#3b6fd8', '#ffc23d', '#f7f7f7', '#2fa36b', '#8a5adf', '#f28c28', '#2b3a55'],
  gelaende: {
    boden: (h, jz) => bodenFarbe(jz, h),
    ufer: '#cdbb86',
    see: '#3f9fd9',
    wasserFeld: { oben: '#4aa9df', grund: '#2f7fae', steine: ['#a9b0b8', '#959ca5'], schilf: '#5c8f3a', seerosen: true },
    wald: [],
    strasse: { belag: '#575d67', markierung: '#f2f2f2', zebra: '#f5f5f5', bordstein: '#c3bdb2' },
    blumen: [],
  },
  himmel: {
    tag: '#bfe2f3',
    abend: '#f0a97c',
    nacht: '#0d1730',
    licht: { obenTag: '#d8f0ff', obenNacht: '#5065a0', bodenTag: '#5d8a3a', bodenNacht: '#1c2a1a', sonne: '#fff0d0', mond: '#9fb4ff' },
    sterne: 'nachts',
    wolken: '#ffffff',
    voegel: '#4a5a78',
  },
  wetter: 'normal',
  jahreszeiten: true,
  umland,
};
export default klassisch;
