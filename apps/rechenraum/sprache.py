"""E273: Sprache abschreiben mit Parakeet TDT v3 (NVIDIA, CC-BY-4.0) über sherpa-onnx (Apache-2.0).

Eigener Prozess, gestartet von runner.py (transkribieren) – nie im Runner selbst: das Modell belegt ~900 MB.
Auftrag als JSON auf stdin: {"wav": Pfad (16 kHz, mono, 16 bit), "modell": Ordner, "threads": n}
Antwort als JSON auf stdout: {"text": "...", "stuecke": n, "sekunden": Ton in s, "laden_s": …, "rechnen_s": …}

Lange Aufnahmen schneidet Silero-VAD (MIT) an Sprechpausen in Stücke von höchstens ~30 s – Parakeet am Stück
über Minuten braucht mit der Länge wachsend Speicher. Stille wird übersprungen (kein „* Musik *“ wie bei whisper).
Gelesen wird nur das WAV (Standardbibliothek wave) und die ONNX-Dateien – keine Pickle-Dateien.
"""
import json
import os
import sys
import time
import wave

RATE = 16000
STUECK_MAX_S = 30.0


def wav_lesen(pfad):
    import numpy as np
    with wave.open(pfad, "rb") as w:
        if w.getframerate() != RATE or w.getnchannels() != 1 or w.getsampwidth() != 2:
            raise ValueError(f"WAV muss 16 kHz/mono/16 bit sein ({w.getframerate()} Hz, {w.getnchannels()} Kanäle)")
        roh = w.readframes(w.getnframes())
    return np.frombuffer(roh, dtype="<i2").astype("float32") / 32768.0


def erkenner(modell, threads):
    import sherpa_onnx
    return sherpa_onnx.OfflineRecognizer.from_transducer(
        encoder=os.path.join(modell, "encoder.int8.onnx"),
        decoder=os.path.join(modell, "decoder.int8.onnx"),
        joiner=os.path.join(modell, "joiner.int8.onnx"),
        tokens=os.path.join(modell, "tokens.txt"),
        model_type="nemo_transducer",
        num_threads=threads,
        sample_rate=RATE,
        feature_dim=80,
        decoding_method="greedy_search",
    )


def stuecke(ton, modell, threads, max_s=STUECK_MAX_S):
    """Sprach-Stücke (Listen von float32) über Silero-VAD; ohne VAD-Modell feste 30-s-Stücke."""
    vad_datei = os.path.join(modell, "silero_vad.onnx")
    n = int(max_s * RATE)
    if not os.path.isfile(vad_datei):
        return [ton[i:i + n] for i in range(0, len(ton), n)]
    import sherpa_onnx
    cfg = sherpa_onnx.VadModelConfig()
    cfg.silero_vad.model = vad_datei
    cfg.silero_vad.threshold = 0.5
    cfg.silero_vad.min_silence_duration = 0.4
    cfg.silero_vad.min_speech_duration = 0.25
    cfg.silero_vad.max_speech_duration = max_s
    cfg.sample_rate = RATE
    cfg.num_threads = threads
    fenster = cfg.silero_vad.window_size
    vad = sherpa_onnx.VoiceActivityDetector(cfg, buffer_size_in_seconds=max_s + 30)
    aus = []
    for i in range(0, len(ton), fenster):
        vad.accept_waveform(ton[i:i + fenster])
        while not vad.empty():
            aus.append(vad.front.samples)
            vad.pop()
    vad.flush()
    while not vad.empty():
        aus.append(vad.front.samples)
        vad.pop()
    return aus


def abschreiben(auftrag):
    t0 = time.monotonic()
    ton = wav_lesen(auftrag["wav"])
    threads = max(1, int(auftrag.get("threads") or 1))
    modell = auftrag["modell"]
    rec = erkenner(modell, threads)
    t1 = time.monotonic()
    teile = stuecke(ton, modell, threads, float(auftrag.get("stueck_s") or STUECK_MAX_S))
    texte = []
    for s in teile:
        if len(s) < RATE // 10:
            continue
        st = rec.create_stream()
        st.accept_waveform(RATE, s)
        rec.decode_stream(st)
        t = st.result.text.strip()
        if t:
            texte.append(t)
    return {
        "text": " ".join(texte),
        "stuecke": len(teile),
        "sekunden": round(len(ton) / RATE, 2),
        "laden_s": round(t1 - t0, 2),
        "rechnen_s": round(time.monotonic() - t1, 2),
    }


if __name__ == "__main__":
    try:
        erg = abschreiben(json.loads(sys.stdin.read()))
    except Exception as ex:  # noqa: BLE001 – der Runner fällt dann auf whisper zurück
        sys.stdout.write(json.dumps({"fehler": f"{type(ex).__name__}: {str(ex)[:300]}"}))
        sys.exit(2)
    sys.stdout.write(json.dumps(erg, ensure_ascii=False))
