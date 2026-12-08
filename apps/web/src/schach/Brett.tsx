import { useEffect, useRef } from 'react';
import { Chessground } from 'chessground';
import type { Api } from 'chessground/api';
import type { Key } from 'chessground/types';
import type { DrawShape } from 'chessground/draw';
import { Chess, type Square } from 'chess.js';
import 'chessground/assets/chessground.base.css';
import 'chessground/assets/chessground.brown.css';
import 'chessground/assets/chessground.cburnett.css';

/**
 * E279 – Schachbrett (chessground, GPL-3, wie auf Lichess): ziehen per Klick oder Ziehen, auch am Handy. Die Regeln kennt
 * chess.js – das Brett bekommt nur die erlaubten Ziele. Umwandlung: immer zur Dame (für Leifs Stärke fast immer richtig;
 * Unterverwandlung gibt es in Rätseln, dort zeigt die Lösung sie).
 */
export interface BrettProps {
  fen: string;
  ausSicht: 'w' | 'b';
  /** Wer ziehen darf (null = niemand, z. B. während der Gegner rechnet) */
  ziehbar: 'w' | 'b' | null;
  letzterZug?: [string, string] | null;
  pfeile?: DrawShape[];
  onZug?: (uci: string) => void;
}

export function zieleVon(fen: string): Map<Key, Key[]> {
  const c = new Chess(fen);
  const m = new Map<Key, Key[]>();
  for (const z of c.moves({ verbose: true })) {
    const l = m.get(z.from as Key) ?? [];
    l.push(z.to as Key);
    m.set(z.from as Key, l);
  }
  return m;
}

export function Brett({ fen, ausSicht, ziehbar, letzterZug, pfeile, onZug }: BrettProps) {
  const el = useRef<HTMLDivElement>(null);
  const cg = useRef<Api | null>(null);
  const zugRef = useRef(onZug);
  zugRef.current = onZug;

  useEffect(() => {
    if (!el.current) return;
    const api = Chessground(el.current, { coordinates: true, animation: { enabled: true, duration: 180 }, drawable: { enabled: true } });
    cg.current = api;
    // Chessground merkt sich die Lage des Bretts; verrutscht es (Text darüber verschwindet, Seite lädt nach), landeten Klicks
    // sonst auf falschen Feldern – darum vor jeder Berührung neu messen und bei Größenänderung neu zeichnen
    const neuMessen = () => api.state.dom.bounds.clear();
    el.current.addEventListener('pointerdown', neuMessen, { capture: true });
    const ro = new ResizeObserver(() => api.redrawAll());
    ro.observe(el.current);
    const knoten = el.current;
    return () => {
      knoten.removeEventListener('pointerdown', neuMessen, { capture: true });
      ro.disconnect();
      cg.current?.destroy();
      cg.current = null;
    };
  }, []);

  useEffect(() => {
    const c = new Chess(fen);
    const amZug = c.turn();
    cg.current?.set({
      fen,
      orientation: ausSicht === 'w' ? 'white' : 'black',
      turnColor: amZug === 'w' ? 'white' : 'black',
      check: c.inCheck(),
      lastMove: letzterZug ? (letzterZug as Key[]) : undefined,
      movable: {
        free: false,
        color: ziehbar === amZug ? (amZug === 'w' ? 'white' : 'black') : undefined,
        dests: ziehbar === amZug ? zieleVon(fen) : new Map(),
        showDests: true,
        events: {
          after: (von, nach) => {
            const b = new Chess(fen);
            const figur = b.get(von as Square);
            const umwandeln = figur?.type === 'p' && (nach[1] === '8' || nach[1] === '1');
            zugRef.current?.(`${von}${nach}${umwandeln ? 'q' : ''}`);
          },
        },
      },
      premovable: { enabled: false },
    });
  }, [fen, ausSicht, ziehbar, letzterZug]);

  useEffect(() => {
    cg.current?.setAutoShapes(pfeile ?? []);
  }, [pfeile]);

  return (
    <div className="schach-brett-rahmen">
      <div ref={el} className="schach-brett" data-testid="schach-brett" data-fen={fen} />
    </div>
  );
}
