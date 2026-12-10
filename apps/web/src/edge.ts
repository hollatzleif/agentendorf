// E293: Modus für den Corsair Xeneon Edge (14,5″-Touch-Leiste, 2560×720 = 32:9, quer oder hochkant 720×2560).
// Nur dieses Gerät (localStorage) – der Edge hängt an einem Rechner, das Handy soll davon nichts merken.
// Gewählt wird aus/quer/hochkant/auto; angewendet wird html[data-edge="quer"|"hochkant"] (fehlt = aus).
// Das CSS dazu steht in edge.css; Komponenten, die rechnen müssen (Reader), lesen useEdge().
import { useSyncExternalStore } from 'react';

export type EdgeWahl = 'aus' | 'quer' | 'hochkant' | 'auto';
export type EdgeLage = 'quer' | 'hochkant' | null;

const SPEICHER = 'dorf-edge';
const EREIGNIS = 'dorf:edge';
/** ab diesem Seitenverhältnis gilt „auto“ als Edge – 32:9 ist 3,56; mit Browserleisten bleibt es über 3 */
export const AUTO_VERHAELTNIS = 2.6;

export function edgeWahl(): EdgeWahl {
  try {
    const w = localStorage.getItem(SPEICHER);
    return w === 'quer' || w === 'hochkant' || w === 'auto' ? w : 'aus';
  } catch {
    return 'aus';
  }
}

/** Lage aus Wahl und Fenstergröße (rein, für Tests) */
export function edgeLageBerechnen(wahl: EdgeWahl, breite: number, hoehe: number): EdgeLage {
  if (wahl === 'quer' || wahl === 'hochkant') return wahl;
  if (wahl === 'aus' || breite <= 0 || hoehe <= 0) return null;
  if (breite / hoehe >= AUTO_VERHAELTNIS) return 'quer';
  if (hoehe / breite >= AUTO_VERHAELTNIS) return 'hochkant';
  return null;
}

export function edgeLage(): EdgeLage {
  const l = document.documentElement.dataset.edge;
  return l === 'quer' || l === 'hochkant' ? l : null;
}

export function edgeAnwenden() {
  const lage = edgeLageBerechnen(edgeWahl(), window.innerWidth, window.innerHeight);
  const d = document.documentElement.dataset;
  if ((d.edge ?? null) === lage) return;
  if (lage) d.edge = lage;
  else delete d.edge;
  window.dispatchEvent(new Event(EREIGNIS));
}

export function edgeSetzen(w: EdgeWahl) {
  try {
    if (w === 'aus') localStorage.removeItem(SPEICHER);
    else localStorage.setItem(SPEICHER, w);
  } catch {
    /* privater Modus: gilt dann nur bis zum Neuladen */
  }
  edgeAnwenden();
  window.dispatchEvent(new Event(EREIGNIS)); // auch die Wahl kann sich geändert haben (auto ↔ quer bei gleicher Lage)
}

let gestartet = false;
/** einmal beim Start: anwenden und bei „auto“ der Fenstergröße folgen */
export function edgeStarten() {
  edgeAnwenden();
  if (gestartet) return;
  gestartet = true;
  let t: ReturnType<typeof setTimeout> | undefined;
  window.addEventListener('resize', () => {
    clearTimeout(t);
    t = setTimeout(() => edgeWahl() === 'auto' && edgeAnwenden(), 120);
  });
  // ein anderer Tab auf demselben Gerät hat umgeschaltet
  window.addEventListener('storage', (e) => e.key === SPEICHER && edgeAnwenden());
}

function abonnieren(f: () => void) {
  window.addEventListener(EREIGNIS, f);
  return () => window.removeEventListener(EREIGNIS, f);
}

/** aktuelle Lage (quer/hochkant/null) – zeichnet neu, wenn sie wechselt */
export function useEdge(): EdgeLage {
  return useSyncExternalStore(abonnieren, edgeLage, () => null);
}

/** gewählte Einstellung (für den Knopf) */
export function useEdgeWahl(): EdgeWahl {
  return useSyncExternalStore(abonnieren, edgeWahl, () => 'aus' as const);
}
