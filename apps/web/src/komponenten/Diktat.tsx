import { useEffect, useRef, useState } from 'react';
import { Symbol } from '../apple/Ikon';
import { useDesign } from '../apple/design';
import { Unsichtbar } from '../apple/wissen-teile';

/**
 * E289: Diktieren statt Tippen – der Browser nimmt auf, rechnet in WAV (16 kHz mono) um und schickt es an
 * /api/sprache; der Server schreibt über den Rechenraum ab (wie Cardputer und Telegram). Der Text landet zum Prüfen
 * im Feld – gesendet wird erst auf Leifs Klick. Nichts wird gespeichert.
 */
const MAX_SEKUNDEN = 600; // 10 min ≈ 19 MB WAV, Server erlaubt 20 MB
const ZIEL_RATE = 16000;

export const diktatMoeglich = () =>
  typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof window !== 'undefined' && 'MediaRecorder' in window;

/** Mono-PCM (Float32, −1…1) → 16-Bit-WAV */
export function wavAusPcm(pcm: Float32Array, rate: number): ArrayBuffer {
  const b = new ArrayBuffer(44 + pcm.length * 2);
  const v = new DataView(b);
  const s = (o: number, t: string) => [...t].forEach((z, i) => v.setUint8(o + i, z.charCodeAt(0)));
  s(0, 'RIFF');
  v.setUint32(4, 36 + pcm.length * 2, true);
  s(8, 'WAVE');
  s(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  s(36, 'data');
  v.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) {
    const x = Math.max(-1, Math.min(1, pcm[i] ?? 0));
    v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true);
  }
  return b;
}

async function alsWav(aufnahme: Blob): Promise<ArrayBuffer> {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  try {
    const roh = await ctx.decodeAudioData(await aufnahme.arrayBuffer());
    const laenge = Math.max(1, Math.ceil(roh.duration * ZIEL_RATE));
    const off = new OfflineAudioContext(1, laenge, ZIEL_RATE);
    const quelle = off.createBufferSource();
    quelle.buffer = roh; // mehrere Kanäle mischt der Zielknoten (1 Kanal) selbst herunter
    quelle.connect(off.destination);
    quelle.start();
    const fertig = await off.startRendering();
    return wavAusPcm(fertig.getChannelData(0), ZIEL_RATE);
  } finally {
    void ctx.close();
  }
}

async function abschreiben(wav: ArrayBuffer): Promise<string> {
  const r = await fetch('/api/sprache', { method: 'POST', headers: { 'Content-Type': 'audio/wav' }, body: wav, credentials: 'same-origin' });
  const daten = (await r.json().catch(() => ({}))) as { text?: string; fehler?: string };
  if (!r.ok) {
    if (r.status === 401) window.dispatchEvent(new Event('dorf:abgemeldet'));
    throw new Error(daten.fehler ?? `Fehler ${r.status}`);
  }
  return (daten.text ?? '').trim();
}

const uhr = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** Fügt Diktiertes an vorhandenen Text an (mit Leerzeichen bzw. Zeilenumbruch) */
export const diktatAnhaengen = (alt: string, neu: string) => (!alt.trim() ? neu : /\n\s*$/.test(alt) ? alt + neu : `${alt.trimEnd()} ${neu}`);

export function DiktierKnopf({ onText, onFehler }: { onText: (t: string) => void; onFehler?: (t: string) => void }) {
  const apple = useDesign() === 'apple';
  const [zustand, setZustand] = useState<'bereit' | 'nimmt' | 'schreibt'>('bereit');
  const [sek, setSek] = useState(0);
  const [eigenerFehler, setEigenerFehler] = useState('');
  const rec = useRef<MediaRecorder | null>(null);
  const strom = useRef<MediaStream | null>(null);
  const takt = useRef<number | undefined>(undefined);
  const verworfen = useRef(false);

  const fehler = (t: string) => (onFehler ? onFehler(t) : setEigenerFehler(t));
  const aufraeumen = () => {
    window.clearInterval(takt.current);
    strom.current?.getTracks().forEach((t) => t.stop());
    strom.current = null;
  };
  useEffect(
    () => () => {
      verworfen.current = true;
      if (rec.current?.state === 'recording') rec.current.stop();
      aufraeumen();
    },
    [],
  );

  if (!diktatMoeglich()) return null;

  async function starten() {
    setEigenerFehler('');
    verworfen.current = false;
    let s: MediaStream;
    try {
      s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (e) {
      const name = (e as DOMException).name;
      fehler(name === 'NotAllowedError' ? 'Kein Zugriff aufs Mikrofon – bitte im Browser erlauben.' : 'Kein Mikrofon gefunden.');
      return;
    }
    strom.current = s;
    const teile: Blob[] = [];
    const r = new MediaRecorder(s);
    r.ondataavailable = (e) => e.data.size && teile.push(e.data);
    r.onstop = async () => {
      aufraeumen();
      if (verworfen.current) return setZustand('bereit');
      setZustand('schreibt');
      try {
        const text = await abschreiben(await alsWav(new Blob(teile, { type: r.mimeType })));
        if (text) onText(text);
        else fehler('Nichts verstanden – bitte etwas lauter oder näher am Mikrofon.');
      } catch (e) {
        fehler(`Diktat: ${(e as Error).message}`);
      } finally {
        setZustand('bereit');
      }
    };
    rec.current = r;
    r.start(1000);
    setSek(0);
    setZustand('nimmt');
    const anfang = Date.now();
    takt.current = window.setInterval(() => {
      const t = Math.floor((Date.now() - anfang) / 1000);
      setSek(t);
      if (t >= MAX_SEKUNDEN && r.state === 'recording') r.stop();
    }, 250);
  }

  const stoppen = () => rec.current?.state === 'recording' && rec.current.stop();
  const verwerfen = () => {
    verworfen.current = true;
    stoppen();
  };

  return (
    <>
      {zustand === 'nimmt' ? (
        <span className="diktat-aufnahme" role="status">
          <button type="button" className="diktat-stopp" data-testid="diktat-laeuft" onClick={stoppen} title="Aufnahme beenden und abschreiben">
            <span className="diktat-punkt" aria-hidden /> {uhr(sek)} · Fertig
          </button>
          <button type="button" className="diktat-verwerfen" onClick={verwerfen} title="Aufnahme verwerfen" aria-label="Aufnahme verwerfen">
            ✕
          </button>
        </span>
      ) : (
        <button
          type="button"
          className="diktat-knopf"
          data-testid="diktat-knopf"
          disabled={zustand === 'schreibt'}
          onClick={() => void starten()}
          title={zustand === 'schreibt' ? 'Schreibe ab …' : 'Diktieren – der Text kommt zum Prüfen ins Feld'}
          aria-busy={zustand === 'schreibt'}
        >
          {zustand === 'schreibt' ? (
            apple ? '…' : 'Schreibe ab …'
          ) : apple ? (
            <>
              <Symbol name="mikro" />
              <Unsichtbar>Diktieren</Unsichtbar>
            </>
          ) : (
            '🎤 Diktieren'
          )}
        </button>
      )}
      {!onFehler && eigenerFehler && <span className="fehler diktat-fehler">{eigenerFehler}</span>}
    </>
  );
}
