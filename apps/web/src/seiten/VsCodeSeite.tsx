import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { CodingUebersicht } from '@dorf/shared';
import { api } from '../api';
import { VsCodeKnopf, vscodeSeiteLink } from '../komponenten/CodehausUebersicht';
import { Erweiterungen } from '../komponenten/Erweiterungen';
import { linkKlick, navigieren, useOrt } from '../router';
import { Zeichen } from '../apple/werkzeug-symbole';
import { useVsCode, vscodeBeenden, vscodeOeffnen, VsCodePlatz } from '../codehaus/vscodeWirt';

/**
 * VS Code als Seite der Dorf-App (E205): das echte VS Code des Codehauses (openvscode-server auf code.<Dorf-Adresse>)
 * in einem eingebetteten Fenster – auch im Programm und am Handy. Daneben das Erweiterungs-Panel (Open VSX).
 *
 * E317: Den Rahmen hält der Wirt (codehaus/vscodeWirt.tsx) auf oberster Ebene – verlässt Leif die Seite, läuft VS Code
 * (und darin die Claude-Erweiterung) weiter. Die Seite zeigt nur den Platz und die Knöpfe; „Beenden“ schließt es.
 *
 * Sicherheitsgrenze bleibt der eigene Ursprung von VS Code:
 * - Die App lädt nur eine Adresse in den Rahmen: die Einmal-Adresse vom Dorf (/api/coding/oeffnen?json=1 → Karte, 60 s,
 *   einmalig). Das Sitzungs-Cookie des Dorfs geht dabei nie an den Code-Host.
 * - Die App kann den Rahmen nicht steuern oder auslesen (anderer Ursprung) und hört auf keine Nachrichten von ihm
 *   (kein postMessage-Kanal) – VS Code und seine Erweiterungen bekommen in der App keinerlei Rechte.
 * - `sandbox` gibt dem Rahmen nur, was VS Code braucht (RAHMEN_RECHTE im Wirt); vor allem KEIN allow-top-navigation:
 *   Nichts im Rahmen kann die Dorf-App durch eine andere Seite ersetzen (etwa eine nachgemachte Anmeldung).
 * - Caddy erlaubt das Einbetten von code.… nur dem Ursprung des Dorfs (frame-ancestors), die App darf nur code.… einbetten.
 */

const PROJEKT = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

export default function VsCodeSeite() {
  const { suche } = useOrt();
  const roh = suche.get('projekt') ?? '';
  const gewuenscht = PROJEKT.test(roh) ? roh : '';
  const q = useQuery({ queryKey: ['coding'], queryFn: () => api<CodingUebersicht>('/api/coding') });
  const [panel, setPanel] = useState(suche.get('erweiterungen') === '1');
  const [haengt, setHaengt] = useState(false);
  const [geaendert, setGeaendert] = useState(false);
  const [sicher, setSicher] = useState(false);
  // Leif hat VS Code hier beendet: nicht gleich wieder öffnen (beim nächsten Besuch der Seite schon)
  const [zu, setZu] = useState(false);
  const vs = useVsCode();
  const bereit = !!q.data?.eingerichtet && q.data.einbettbar;
  // offen ist, was der Wirt gerade zeigt; ohne Angabe in der Adresse bleibt das offene Projekt (E317: nie still neu laden)
  const projekt = roh ? gewuenscht : (vs.rahmen?.projekt ?? vs.projekt);

  useEffect(() => {
    if (!bereit || vs.laedt || vs.fehler || zu) return;
    if (!vs.rahmen || (roh && vs.rahmen.projekt !== gewuenscht)) void vscodeOeffnen(projekt);
  }, [bereit, vs.rahmen, vs.laedt, vs.fehler, zu, roh, gewuenscht, projekt]);

  const laden = (p = projekt) => {
    setGeaendert(false);
    setSicher(false);
    setZu(false);
    void vscodeOeffnen(p);
  };
  // Kommt nach einer Weile nichts an (ältere Programm-Version bricht die Navigation ab …): Ausweg anbieten.
  // Grenze (Review E205): `load` meldet der Browser auch für eine Fehlerseite im Rahmen (z. B. 401 ohne Cookies) – die App
  // kann in den fremden Ursprung nicht hineinsehen und hört bewusst auf keine Nachrichten von dort. Für diesen Fall steht
  // „↗ in neuem Tab“ immer in der Kopfleiste.
  const rahmenNr = vs.rahmen?.nr;
  useEffect(() => {
    setHaengt(false);
    if (!rahmenNr || vs.geladen) return;
    const t = setTimeout(() => setHaengt(true), 12_000);
    return () => clearTimeout(t);
  }, [rahmenNr, vs.geladen]);
  // „Wirklich beenden?“ fällt nach ein paar Sekunden zurück
  useEffect(() => {
    if (!sicher) return;
    const t = setTimeout(() => setSicher(false), 4000);
    return () => clearTimeout(t);
  }, [sicher]);

  const d = q.data;
  return (
    <div className={`vscode-seite${panel ? ' mit-panel' : ''}`} data-testid="vscode-seite">
      <div className="vs-kopf">
        <a href="/gebaeude/Codehaus" onClick={linkKlick} className="zurueck" title="Zurück zum Codehaus">
          <Zeichen e="←" /> <span className="vs-breit">Codehaus</span>
        </a>
        <strong className="vs-breit">
          <Zeichen e="🖥️" /> VS Code
        </strong>
        {d && d.projekte.length > 0 && (
          <select value={projekt} onChange={(e) => {
              const p = e.target.value;
              navigieren(vscodeSeiteLink(p || undefined));
              // „alle Projekte“ hat keine Angabe in der Adresse – sonst bliebe das offene Projekt
              if (!p) laden('');
            }}
            aria-label="Projektordner"
            title="Projektordner in VS Code öffnen (VS Code lädt dafür neu – was in der Claude-Erweiterung läuft, endet)"
          >
            <option value="">alle Projekte (/arbeit)</option>
            {d.projekte.map((p) => (
              <option key={p.name} value={p.name}>
                {p.name}
              </option>
            ))}
          </select>
        )}
        <span className="vs-kopf-rechts">
          <button type="button" className={`klein${geaendert ? ' vs-hinweis' : ''}`} onClick={() => laden()} disabled={!bereit} title="VS Code neu laden (z. B. nach dem Installieren einer Erweiterung) – was in der Claude-Erweiterung läuft, endet dabei" data-testid="vscode-neu-laden">
            <Zeichen e="↻" /> <span className="vs-breit">Neu laden</span>
          </button>
          {vs.rahmen && (
            <button
              type="button"
              className={`klein${sicher ? ' gefahr' : ''}`}
              onClick={() => {
                if (!sicher) return setSicher(true);
                setSicher(false);
                setZu(true);
                vscodeBeenden();
              }}
              title="VS Code schließen – sonst läuft es weiter, auch wenn du woanders hingehst. Was darin läuft (auch die Claude-Erweiterung), endet."
              data-testid="vscode-beenden"
            >
              <Zeichen e="⏹" /> <span className={sicher ? '' : 'vs-breit'}>{sicher ? 'Wirklich beenden?' : 'Beenden'}</span>
            </button>
          )}
          <button type="button" className={`klein${panel ? ' aktiv' : ''}`} aria-pressed={panel} onClick={() => setPanel((p) => !p)} data-testid="erweiterungen-knopf">
            <Zeichen e="🧩" /> <span className="vs-breit">Erweiterungen</span>
          </button>
          {d?.eingerichtet && <VsCodeKnopf projekt={projekt || undefined} klein text="↗ in neuem Tab" testid="vscode-neuer-tab" />}
        </span>
      </div>
      <div className="vs-mitte">
        <div className="vs-buehne">
          {q.isPending && <p className="leise vs-text">Lade …</p>}
          {q.isError && <p className="fehler vs-text">{q.error.message}</p>}
          {d && !d.eingerichtet && (
            <p className="vs-text">
              Das Codehaus ist noch nicht eingerichtet. Auf dem Server: <code>{d.befehl}</code> (Anleitung: EINRICHTUNG.md → „Codehaus einrichten“).
            </p>
          )}
          {d?.eingerichtet && !d.einbettbar && (
            <p className="vs-text" data-testid="vscode-nicht-einbettbar">
              VS Code läuft unter einer Adresse, die nicht zum Dorf gehört ({d.adresse}) – im eingebetteten Fenster schickt der Browser dorthin keine Cookies. Öffne es in einem
              eigenen Tab: <VsCodeKnopf projekt={projekt || undefined} klein text="VS Code in neuem Tab öffnen" testid="vscode-neuer-tab-2" />
            </p>
          )}
          {vs.fehler && <p className="fehler vs-text">{vs.fehler}</p>}
          {bereit && !vs.rahmen && !zu && !vs.fehler && <p className="leise vs-text">VS Code wird geöffnet …</p>}
          {bereit && !vs.rahmen && (zu || vs.fehler) && (
            <p className="vs-text" data-testid="vscode-zu">
              {zu && <>VS Code ist beendet. </>}
              <button type="button" onClick={() => laden()} data-testid="vscode-oeffnen">
                {zu ? 'VS Code öffnen' : 'Nochmal öffnen'}
              </button>
            </p>
          )}
          {bereit && vs.rahmen && <VsCodePlatz />}
          {haengt && !vs.geladen && (
            <p className="vs-haengt" role="status">
              VS Code erscheint nicht? Öffne es in einem eigenen Tab (Knopf oben rechts). Im Programm für den Mac braucht das eingebettete VS Code die neueste Programm-Version.
            </p>
          )}
        </div>
        {panel && (
          <aside className="vs-panel" aria-label="Erweiterungen">
            <div className="vs-panel-kopf">
              <strong>
                <Zeichen e="🧩" /> Erweiterungen
              </strong>
              <button type="button" className="klein" onClick={() => setPanel(false)} aria-label="Erweiterungen schließen">
                <Zeichen e="✕" />
              </button>
            </div>
            <Erweiterungen beiAenderung={() => setGeaendert(true)} />
          </aside>
        )}
      </div>
    </div>
  );
}
