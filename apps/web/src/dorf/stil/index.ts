import { DORF_STILE, type DorfStilId, type Gebaeude } from '@dorf/shared';
import { Bausatz, GLAS_GRUND, glasFarbeSetzen, zufallAus } from '../bausatz';
import { modellArt, type Modell } from '../modelle';
import { jahreszeit, type Jahreszeit } from '../jahreszeit';
import klassisch from './klassisch';
import type { Anker, DorfStil, GebaeudeArt } from './typ';

/**
 * E270: der gerade aktive Dorf-Stil. Die Szene wird bei einem Wechsel neu erzeugt (DorfAnsicht), darum genügt ein
 * Modul-Zustand: szene.ts, gelaende.ts und figuren.ts fragen `stil()`.
 */
const LADER: Record<DorfStilId, () => Promise<{ default: DorfStil }>> = {
  klassisch: () => Promise.resolve({ default: klassisch }),
  mittelalter: () => import('./mittelalter'),
  neonstadt: () => import('./neonstadt'),
  raumstation: () => import('./raumstation'),
  planeten: () => import('./planeten'),
  western: () => import('./western'),
  piraten: () => import('./piraten'),
  rom: () => import('./rom'),
  japan: () => import('./japan'),
  aegypten: () => import('./aegypten'),
  atlantis: () => import('./atlantis'),
  maerchen: () => import('./maerchen'),
  wikinger: () => import('./wikinger'),
  steampunk: () => import('./steampunk'),
};

let aktiv: DorfStil = klassisch;
export const stil = () => aktiv;
export const istKlassisch = () => aktiv.id === 'klassisch';

export const istStilId = (v: unknown): v is DorfStilId => typeof v === 'string' && (DORF_STILE as readonly string[]).includes(v);

/** ?stil=mittelalter zum Ausprobieren (wie ?wetter) – übersteuert die Einstellung */
export function stilVorgabe(): DorfStilId | null {
  const v = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('stil') : null;
  return istStilId(v) ? v : null;
}

/** Lädt den Stil (eigener Teil des Programms je Stil) und macht ihn aktiv; bei einem Ladefehler bleibt Klassisch */
let anlauf = 0;
export async function stilAktivieren(id: DorfStilId): Promise<DorfStil> {
  const meiner = ++anlauf;
  let s = klassisch;
  try {
    s = (await LADER[id]()).default;
  } catch (e) {
    console.error(`Dorf-Stil „${id}“ ließ sich nicht laden – Klassisch bleibt.`, e);
  }
  // schnell hintereinander gewechselt: nur der letzte Aufruf gilt
  if (meiner !== anlauf) return aktiv;
  aktiv = s;
  glasFarbeSetzen(s.himmel.glas ?? GLAS_GRUND);
  return s;
}

/** Jahreszeit für das Aussehen: Stile ohne Jahreszeiten (Weltraum, Wüste …) bleiben im „Sommer“ */
export const stilJahreszeit = (): Jahreszeit => (aktiv.jahreszeiten ? jahreszeit() : 'sommer');

/** Gebäude im aktiven Stil bauen (wie gebaeudeModell, dazu die Anker des Stils) */
export function stilModell(g: Gebaeude): Modell & { anker?: Anker } {
  const b = new Bausatz();
  const art = modellArt(g) as GebaeudeArt;
  const bauer = aktiv.gebaeude[art] ?? aktiv.gebaeude.haus;
  const { rauch, hoehe, zeiger, anker } = bauer(b, g, zufallAus(g.id));
  const lichter = [...b.lichter];
  const gruppe = b.fertig();
  for (const o of zeiger?.objekte ?? []) gruppe.add(o);
  return { gruppe, rauch, hoehe, lichter, ...(zeiger ? { zeiger } : {}), ...(anker ? { anker } : {}) };
}
