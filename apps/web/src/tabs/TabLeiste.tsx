// E257: Tab-Leiste („Fenster“) – Desktop: schlanke Leiste unter der Kopfleiste; Handy: Knopf mit Anzahl → Übersicht.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ChatDetail, Gebaeude } from '@dorf/shared';
import { api } from '../api';
import { Ikon } from '../apple/Ikon';
import { MAX_TABS, neuerTab, tabAktivieren, tabSchliessen, tabVerschieben, useTabs } from './tabs';
import { tabTitel } from './titel';

function useTitel() {
  const qc = useQueryClient();
  const gebaeude = useQuery({ queryKey: ['gebaeude'], queryFn: () => api<Gebaeude[]>('/api/gebaeude') });
  // Chat-Titel aus dem Zwischenspeicher (die Chat-Seite lädt ihn ohnehin)
  return (url: string) => tabTitel(url, { gebaeude: gebaeude.data, chat: (id) => qc.getQueryData<ChatDetail>(['chat', id]) });
}

export function TabLeiste() {
  const z = useTabs();
  const titel = useTitel();
  const [gezogen, setGezogen] = useState<string | null>(null);
  const leiste = useRef<HTMLDivElement>(null);
  // aktiver Tab immer sichtbar
  useEffect(() => {
    leiste.current?.querySelector('.tab-reiter.aktiv')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [z.aktiv]);
  return (
    <div className="tab-leiste" role="tablist" aria-label="Offene Fenster" ref={leiste}>
      {z.tabs.map((t, i) => {
        const { titel: tt, symbol } = titel(t.url);
        const aktiv = t.id === z.aktiv;
        return (
          <div
            key={t.id}
            role="tab"
            aria-selected={aktiv}
            tabIndex={aktiv ? 0 : -1}
            className={`tab-reiter${aktiv ? ' aktiv' : ''}${gezogen === t.id ? ' gezogen' : ''}`}
            title={tt}
            data-testid="tab"
            draggable
            onDragStart={(e) => {
              setGezogen(t.id);
              e.dataTransfer.setData('text/x-dorf-tab', t.id);
              e.dataTransfer.effectAllowed = 'move';
            }}
            onDragEnd={() => setGezogen(null)}
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes('text/x-dorf-tab')) e.preventDefault();
            }}
            onDrop={(e) => {
              const id = e.dataTransfer.getData('text/x-dorf-tab');
              if (id) tabVerschieben(id, i);
            }}
            onClick={() => tabAktivieren(t.id)}
            onAuxClick={(e) => {
              if (e.button === 1) {
                e.preventDefault();
                tabSchliessen(t.id);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') tabAktivieren(t.id);
              if (e.key === 'Delete') tabSchliessen(t.id);
            }}
          >
            <span className="tab-symbol" aria-hidden>
              <Ikon e={symbol} />
            </span>
            <span className="tab-titel">{tt}</span>
            <button
              type="button"
              className="tab-zu"
              aria-label={`Tab „${tt}“ zumachen`} title="Tab zumachen (Mittelklick geht auch)"
              onClick={(e) => {
                e.stopPropagation();
                tabSchliessen(t.id);
              }}
            >
              ×
            </button>
          </div>
        );
      })}
      {z.tabs.length < MAX_TABS && (
        <button type="button" className="tab-neu" aria-label="Neuer Tab" title="Neuer Tab (Dorf)" onClick={() => neuerTab('/')}>
          +
        </button>
      )}
    </div>
  );
}

/** Handy: Knopf mit Anzahl der offenen Tabs → Kachelübersicht */
export function TabKnopf({ klasse = '' }: { klasse?: string }) {
  const z = useTabs();
  const [offen, setOffen] = useState(false);
  // E261: Befehl „Alle Tabs zeigen“
  useEffect(() => {
    const f = () => setOffen(true);
    window.addEventListener('dorf:tabs-uebersicht', f);
    return () => window.removeEventListener('dorf:tabs-uebersicht', f);
  }, []);
  return (
    <>
      <button type="button" className={`tab-knopf ${klasse}`} aria-label={`${z.tabs.length} offene Fenster`} title="Offene Fenster" onClick={() => setOffen(true)} data-testid="tab-knopf">
        <span className="tab-knopf-zahl">{z.tabs.length}</span>
      </button>
      {offen && createPortal(<TabUebersicht schliessen={() => setOffen(false)} />, document.body)}
    </>
  );
}

export function TabUebersicht({ schliessen }: { schliessen: () => void }) {
  const z = useTabs();
  const titel = useTitel();
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && schliessen();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [schliessen]);
  return (
    <div className="tab-uebersicht-hintergrund" onClick={schliessen}>
      <div className="tab-uebersicht" role="dialog" aria-modal="true" aria-label="Offene Fenster" onClick={(e) => e.stopPropagation()}>
        <div className="tab-uebersicht-kopf">
          <strong>Offene Fenster ({z.tabs.length})</strong>
          <button type="button" className="klein" onClick={schliessen}>
            Fertig
          </button>
        </div>
        <div className="tab-kacheln">
          {z.tabs.map((t) => {
            const { titel: tt, symbol } = titel(t.url);
            return (
              <div key={t.id} className={`tab-kachel${t.id === z.aktiv ? ' aktiv' : ''}`} data-testid="tab-kachel">
                <button
                  type="button"
                  className="tab-kachel-flaeche"
                  onClick={() => {
                    tabAktivieren(t.id);
                    schliessen();
                  }}
                >
                  <span className="tab-kachel-symbol" aria-hidden>
                    <Ikon e={symbol} />
                  </span>
                  <span className="tab-kachel-titel">{tt}</span>
                  <span className="tab-kachel-url leise">{decodeURIComponent(t.url)}</span>
                </button>
                <button type="button" className="tab-zu" aria-label={`Tab „${tt}“ zumachen`} title="Tab zumachen (Mittelklick geht auch)" onClick={() => tabSchliessen(t.id)}>
                  ×
                </button>
              </div>
            );
          })}
        </div>
        {z.tabs.length < MAX_TABS && (
          <button
            type="button"
            className="tab-neu-gross"
            onClick={() => {
              neuerTab('/');
              schliessen();
            }}
          >
            + Neues Fenster
          </button>
        )}
      </div>
    </div>
  );
}
