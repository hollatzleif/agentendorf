//! E311: Mit Edgar sprechen – Kürzel (oder Mikro-Knopf) startet die Aufnahme am PC-Mikrofon, noch einmal drücken schickt
//! sie ab. Die Aufnahme geht als WAV (16 kHz, mono) an die Spracherkennung des Dorfs (`/api/geraet/sprache`, dieselbe wie
//! beim Cardputer – im Rechenraum, ohne Cloud) und kommt als Text zu Edgar. Nichts wird gespeichert, nichts geloggt.
//!
//! Das Mikrofon gibt es nur unter Windows (dort steht der Edge) – anderswo sagt das Programm das ehrlich.
use std::sync::mpsc;

/// länger nimmt Edgar nicht auf (die Geräte-API nimmt ≈ 60 s an)
pub const MAX_SEKUNDEN: u64 = 55;
pub const ZIEL_RATE: u32 = 16_000;
/// kürzer ist sicher ein Versehen
const MIN_PROBEN: usize = ZIEL_RATE as usize / 2;

/// Kanäle mitteln und linear auf 16 kHz umrechnen
pub fn mono_16k(proben: &[f32], kanaele: u16, rate: u32) -> Vec<i16> {
    let k = usize::from(kanaele.max(1));
    let mono: Vec<f32> = proben.chunks(k).map(|c| c.iter().sum::<f32>() / c.len() as f32).collect();
    if mono.is_empty() || rate == 0 {
        return vec![];
    }
    let schritt = f64::from(rate) / f64::from(ZIEL_RATE);
    let n = ((mono.len() as f64) / schritt).floor() as usize;
    (0..n)
        .map(|i| {
            let pos = i as f64 * schritt;
            let a = pos.floor() as usize;
            let b = (a + 1).min(mono.len() - 1);
            let t = (pos - a as f64) as f32;
            let s = mono[a] * (1.0 - t) + mono[b] * t;
            (s.clamp(-1.0, 1.0) * 32767.0).round() as i16
        })
        .collect()
}

/// 16-bit-PCM → WAV-Datei (RIFF, 16 kHz, mono)
pub fn wav(pcm: &[i16]) -> Vec<u8> {
    let daten = (pcm.len() * 2) as u32;
    let mut w = Vec::with_capacity(44 + pcm.len() * 2);
    w.extend_from_slice(b"RIFF");
    w.extend_from_slice(&(36 + daten).to_le_bytes());
    w.extend_from_slice(b"WAVEfmt ");
    w.extend_from_slice(&16u32.to_le_bytes());
    w.extend_from_slice(&1u16.to_le_bytes()); // PCM
    w.extend_from_slice(&1u16.to_le_bytes()); // mono
    w.extend_from_slice(&ZIEL_RATE.to_le_bytes());
    w.extend_from_slice(&(ZIEL_RATE * 2).to_le_bytes());
    w.extend_from_slice(&2u16.to_le_bytes());
    w.extend_from_slice(&16u16.to_le_bytes());
    w.extend_from_slice(b"data");
    w.extend_from_slice(&daten.to_le_bytes());
    for s in pcm {
        w.extend_from_slice(&s.to_le_bytes());
    }
    w
}

/// Aufnahme fertig: WAV fertig zum Senden – oder warum nicht
pub fn fertig_machen(proben: &[f32], kanaele: u16, rate: u32) -> Result<Vec<u8>, String> {
    let pcm = mono_16k(proben, kanaele, rate);
    if pcm.len() < MIN_PROBEN {
        return Err("Zu kurz – halt das Kürzel nicht nur kurz an: einmal drücken, sprechen, noch einmal drücken.".into());
    }
    Ok(wav(&pcm))
}

/// Was die laufende Aufnahme tun soll, wenn sie endet
pub enum Ende {
    Senden,
    Verwerfen,
}

/// Eine laufende Aufnahme. Das Mikrofon läuft auf einem eigenen Faden (der Audio-Strom darf ihn nicht verlassen);
/// endet sie (Leifs Kürzel, Abbrechen oder nach MAX_SEKUNDEN), ruft der Faden `fertig` mit dem WAV auf.
pub struct Aufnahme {
    ende: mpsc::Sender<Ende>,
}

impl Aufnahme {
    pub fn beenden(&self, wie: Ende) {
        let _ = self.ende.send(wie);
    }
}

pub type Fertig = Box<dyn FnOnce(Option<Result<Vec<u8>, String>>) + Send>;

#[cfg(windows)]
pub fn starten(fertig: Fertig) -> Result<Aufnahme, String> {
    mikro::starten(fertig)
}

#[cfg(not(windows))]
pub fn starten(_fertig: Fertig) -> Result<Aufnahme, String> {
    Err("Sprechen gibt es nur unter Windows.".into())
}

#[cfg(windows)]
mod mikro {
    use super::{fertig_machen, Aufnahme, Ende, Fertig, MAX_SEKUNDEN};
    use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
    use cpal::{FromSample, SampleFormat, SizedSample};
    use std::sync::{mpsc, Arc, Mutex};
    use std::time::Duration;

    /// höchstens so viele Proben (MAX_SEKUNDEN bei 48 kHz Stereo + Luft)
    const MAX_PROBEN: usize = 200_000 * MAX_SEKUNDEN as usize;

    fn strom<T>(geraet: &cpal::Device, cfg: cpal::StreamConfig, puffer: Arc<Mutex<Vec<f32>>>) -> Result<cpal::Stream, String>
    where
        T: SizedSample,
        f32: FromSample<T>,
    {
        geraet
            .build_input_stream::<T, _, _>(
                cfg,
                move |daten: &[T], _: &cpal::InputCallbackInfo| {
                    if let Ok(mut p) = puffer.lock() {
                        if p.len() < MAX_PROBEN {
                            p.extend(daten.iter().map(|s| s.to_sample::<f32>()));
                        }
                    }
                },
                |e| eprintln!("Mikrofon: {e}"),
                None,
            )
            .map_err(|e| format!("Das Mikrofon lässt sich nicht öffnen ({e})."))
    }

    pub fn starten(fertig: Fertig) -> Result<Aufnahme, String> {
        let (ende_tx, ende_rx) = mpsc::channel::<Ende>();
        let (bereit_tx, bereit_rx) = mpsc::channel::<Result<(), String>>();
        std::thread::spawn(move || {
            let puffer = Arc::new(Mutex::new(Vec::<f32>::new()));
            let geoeffnet = (|| {
                let geraet = cpal::default_host().default_input_device().ok_or("Kein Mikrofon gefunden (Windows: Einstellungen → System → Sound → Eingabe).")?;
                let c = geraet.default_input_config().map_err(|e| format!("Das Mikrofon meldet kein Format ({e})."))?;
                let (kanaele, rate) = (c.channels(), c.sample_rate());
                let cfg = c.config();
                let s = match c.sample_format() {
                    SampleFormat::F32 => strom::<f32>(&geraet, cfg, puffer.clone()),
                    SampleFormat::I16 => strom::<i16>(&geraet, cfg, puffer.clone()),
                    SampleFormat::I32 => strom::<i32>(&geraet, cfg, puffer.clone()),
                    SampleFormat::U16 => strom::<u16>(&geraet, cfg, puffer.clone()),
                    f => Err(format!("Mikrofon-Format {f:?} kenne ich nicht.")),
                }?;
                s.play().map_err(|e| format!("Das Mikrofon startet nicht ({e}) – Windows: Einstellungen → Datenschutz → Mikrofon → Desktop-Apps erlauben."))?;
                Ok::<_, String>((s, kanaele, rate))
            })();
            let (strom, kanaele, rate) = match geoeffnet {
                Ok(x) => {
                    let _ = bereit_tx.send(Ok(()));
                    x
                }
                Err(f) => {
                    let _ = bereit_tx.send(Err(f));
                    return;
                }
            };
            let wie = ende_rx.recv_timeout(Duration::from_secs(MAX_SEKUNDEN)).unwrap_or(Ende::Senden);
            drop(strom);
            let proben = std::mem::take(&mut *puffer.lock().unwrap_or_else(|p| p.into_inner()));
            fertig(match wie {
                Ende::Senden => Some(fertig_machen(&proben, kanaele, rate)),
                Ende::Verwerfen => None,
            });
        });
        match bereit_rx.recv_timeout(Duration::from_secs(10)) {
            Ok(Ok(())) => Ok(Aufnahme { ende: ende_tx }),
            Ok(Err(f)) => Err(f),
            Err(_) => Err("Das Mikrofon antwortet nicht.".into()),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stereo_48k_wird_mono_16k() {
        // 1 s Stereo 48 kHz: links 0,5, rechts -0,5 → Mitte 0; dann links=rechts=0,25
        let mut p = vec![];
        for i in 0..48_000 {
            if i < 24_000 {
                p.extend([0.5, -0.5]);
            } else {
                p.extend([0.25, 0.25]);
            }
        }
        let m = mono_16k(&p, 2, 48_000);
        assert_eq!(m.len(), 16_000);
        assert_eq!(m[100], 0);
        assert_eq!(m[15_000], (0.25f32 * 32767.0).round() as i16);
        // übersteuert wird gekappt
        assert_eq!(mono_16k(&[2.0; 16], 1, 16_000)[0], 32767);
        assert!(mono_16k(&[], 1, 44_100).is_empty());
    }

    #[test]
    fn wav_kopf_stimmt() {
        let w = wav(&[1, -1, 300]);
        assert_eq!(w.len(), 44 + 6);
        assert_eq!(&w[0..4], b"RIFF");
        assert_eq!(u32::from_le_bytes(w[4..8].try_into().unwrap()), 36 + 6);
        assert_eq!(&w[8..16], b"WAVEfmt ");
        assert_eq!(u16::from_le_bytes([w[22], w[23]]), 1);
        assert_eq!(u32::from_le_bytes(w[24..28].try_into().unwrap()), 16_000);
        assert_eq!(&w[36..40], b"data");
        assert_eq!(u32::from_le_bytes(w[40..44].try_into().unwrap()), 6);
        assert_eq!(i16::from_le_bytes([w[46], w[47]]), -1);
    }

    #[test]
    fn zu_kurz_wird_nicht_gesendet() {
        assert!(fertig_machen(&[0.1; 4_000], 1, 16_000).is_err());
        assert!(fertig_machen(&vec![0.1; 44_100], 1, 44_100).unwrap().len() > 44);
    }

    #[cfg(not(windows))]
    #[test]
    fn ohne_windows_ehrlich() {
        assert!(starten(Box::new(|_| {})).err().unwrap().contains("Windows"));
    }
}
