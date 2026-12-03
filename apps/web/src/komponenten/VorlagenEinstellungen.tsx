// E266: Auftrags-Vorlagen – Texte mit Platzhaltern in {geschweiften Klammern} für den Eingang; Vorschläge macht der Code
// aus Leifs wiederkehrenden Aufträgen (ohne KI).
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { MAX_VORLAGEN, type AuftragsVorlage, type VorlagenVorschlag } from '@dorf/shared';
import { api, ApiFehler } from '../api';

const neueId = (titel: string, vorhanden: AuftragsVorlage[]) => {
  const basis =
    titel
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 30) || 'vorlage';
  let id = basis;
  for (let i = 2; vorhanden.some((v) => v.id === id); i++) id = `${basis}-${i}`;
  return id;
};

export function VorlagenEinstellungen() {
  const qc = useQueryClient();
  const vorlagen = useQuery({ queryKey: ['vorlagen'], queryFn: () => api<AuftragsVorlage[]>('/api/vorlagen') });
  const vorschlaege = useQuery({ queryKey: ['vorlagen', 'vorschlaege'], queryFn: () => api<VorlagenVorschlag[]>('/api/vorlagen/vorschlaege') });
  const [fehler, setFehler] = useState('');
  const [titel, setTitel] = useState('');
  const [text, setText] = useState('');
  const liste = vorlagen.data ?? [];

  const speichern = async (neu: AuftragsVorlage[]) => {
    setFehler('');
    qc.setQueryData(['vorlagen'], neu);
    try {
      await api('/api/vorlagen', { methode: 'PUT', body: neu });
    } catch (e) {
      setFehler(e instanceof ApiFehler ? e.message : String(e));
    }
    void qc.invalidateQueries({ queryKey: ['vorlagen'] });
  };
  const hinzu = (t: string, x: string) => speichern([...liste, { id: neueId(t, liste), titel: t.trim().slice(0, 80), text: x.trim() }]);

  return (
    <div className="karte" id="vorlagen" data-testid="vorlagen">
      <h2>Auftrags-Vorlagen</h2>
      <p className="leise">
        Für Aufträge, die du öfter gibst. Platzhalter in geschweiften Klammern, z. B. „Fass {'{datei}'} in 5 Punkten zusammen“ – im Eingang (Taste E) ist
        der erste Platzhalter markiert, du tippst einfach drüber.
      </p>
      {fehler && <p className="fehler">{fehler}</p>}
      <ul className="vorlagen-liste">
        {liste.map((v, i) => (
          <li key={v.id}>
            <input aria-label={`Titel ${v.titel}`} defaultValue={v.titel} maxLength={80} onBlur={(e) => e.target.value.trim() && e.target.value !== v.titel && void speichern(liste.map((x, j) => (j === i ? { ...x, titel: e.target.value.trim() } : x)))} />
            <textarea aria-label={`Text ${v.titel}`} rows={2} defaultValue={v.text} maxLength={4000} onBlur={(e) => e.target.value.trim() && e.target.value !== v.text && void speichern(liste.map((x, j) => (j === i ? { ...x, text: e.target.value.trim() } : x)))} />
            <div>
              <button type="button" className="klein" onClick={() => void speichern(liste.filter((x) => x.id !== v.id))} aria-label={`${v.titel} löschen`}>
                Löschen
              </button>
            </div>
          </li>
        ))}
      </ul>
      {liste.length < MAX_VORLAGEN && (
        <form
          className="vorlagen-neu"
          onSubmit={(e) => {
            e.preventDefault();
            if (!titel.trim() || !text.trim()) return;
            void hinzu(titel, text).then(() => {
              setTitel('');
              setText('');
            });
          }}
        >
          <input placeholder="Titel, z. B. Skript zusammenfassen" aria-label="Neue Vorlage: Titel" value={titel} onChange={(e) => setTitel(e.target.value)} maxLength={80} />
          <textarea placeholder="Text mit {Platzhaltern}" aria-label="Neue Vorlage: Text" rows={2} value={text} onChange={(e) => setText(e.target.value)} maxLength={4000} />
          <button type="submit" disabled={!titel.trim() || !text.trim()}>
            + Vorlage
          </button>
        </form>
      )}
      {!!vorschlaege.data?.length && (
        <>
          <h3>Vorschläge aus deinen Aufträgen</h3>
          <ul className="vorlagen-liste" data-testid="vorlagen-vorschlaege">
            {vorschlaege.data.map((v) => (
              <li key={v.text}>
                <span>
                  <strong>{v.text}</strong> <span className="leise">· {v.anzahl}× gegeben</span>
                </span>
                <span className="leise">z. B. „{v.beispiele[0]}“</span>
                <div>
                  <button type="button" className="klein" onClick={() => void hinzu(v.text.replace(/\s*\{details\}$/, '').slice(0, 60) || 'Vorlage', v.text).then(() => qc.invalidateQueries({ queryKey: ['vorlagen', 'vorschlaege'] }))}>
                    Als Vorlage übernehmen
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
