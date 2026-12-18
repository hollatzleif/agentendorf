//! E310: Weg-Modus und Abgleich mit dem Dorf.
//!
//! - **Weg-Modus:** Ist Leif weg (Knopf „Ich gehe“ oder 10 min keine Eingabe am PC), meldet Edgar das dem Dorf
//!   (`POST api/geraet/edgar/weg`); das Dorf schickt Leif eine Telegram-Nachricht. Edgar holt dann alle paar Sekunden
//!   die Post ab (`POST api/geraet/edgar/post` mit Quittung): Leifs Telegram-Nachrichten kommen wie seine eigenen in die
//!   Warteschlange (Kennzeichen „telegram“), Edgars Antwort darauf geht per Telegram zurück. Wartet eine Anfrage für
//!   die Hände am PC, geht sie zusätzlich ans Dorf (Knöpfe „Erlauben/Nein“ in Telegram, 10 min, signiert); Leifs
//!   Entscheidung kommt mit der Post zurück und läuft durch dieselbe Stelle wie sein Klick am Edge
//!   (`Edgar::entscheiden`). Telegram ist nur der Bote – was Edgar am PC darf, entscheidet weiter haende.rs.
//! - **Gedächtnis und Persönlichkeit** liegen im Vault (`Rathaus/edgar/memory.md`, `personality.md`). Vor jedem Zug
//!   holt Edgar beide (`GET api/geraet/edgar/dateien`); `gedaechtnis.md` bleibt seine Arbeitskopie (das Werkzeug
//!   `merken` schreibt sie), nach dem Zug geht eine Änderung mit basisVersion zurück. Hat Leif gleichzeitig im Vault
//!   geändert, gewinnt Leifs Fassung, Edgars liegt daneben (`gedaechtnis.konflikt.md`). Offline gilt die letzte Kopie.
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::path::PathBuf;

use super::dorf::Netz;
use super::konfig::{self, Ordner};

/// so lange ohne Eingabe gilt Leif als weg
pub const LEERLAUF_WEG_MS: u64 = 10 * 60_000;
/// Post abholen: oft, solange Leif weg ist – sonst selten (Leif schreibt Edgar auch per Telegram, wenn er da ist)
pub const TAKT_WEG_MS: u64 = 5_000;
pub const TAKT_DA_MS: u64 = 30_000;
/// Leifs Wunsch (nach E315): Eine Anfrage für die Hände geht auch per Telegram, wenn Leif am PC nicht binnen dieser Zeit
/// „Erlauben“ getippt hat – nicht erst im Weg-Modus. Wer am PC sitzt, tippt vorher; wer kurz aufgestanden ist, hat sie
/// auf dem Handy. Entschieden wird genau einmal (das Dorf und `haende::entscheiden` prüfen die Nonce).
pub const ANTRAG_TELEGRAM_NACH_MS: u64 = 30_000;

/// Geht diese offene Anfrage jetzt (auch) an Telegram?
pub fn antrag_an_telegram(weg: bool, antrag_zeit: u64, t: u64) -> bool {
    weg || t >= antrag_zeit.saturating_add(ANTRAG_TELEGRAM_NACH_MS)
}
/// Antwort per Telegram (das Dorf nimmt höchstens 3500 Zeichen)
const MAX_TELEGRAM: usize = 3400;

impl Ordner {
    pub fn abgleich(&self) -> PathBuf {
        self.0.join("abgleich.json")
    }
    pub fn persoenlichkeit(&self) -> PathBuf {
        self.0.join("persoenlichkeit.md")
    }
    pub fn konflikt(&self) -> PathBuf {
        self.0.join("gedaechtnis.konflikt.md")
    }
    pub fn persoenlichkeit_lesen(&self) -> String {
        std::fs::read_to_string(self.persoenlichkeit()).unwrap_or_default()
    }
}

/// Stand des Abgleichs: welche Fassung im Vault Edgars Kopie zuletzt entsprach
#[derive(Debug, Default, Clone, Serialize, Deserialize, PartialEq)]
pub struct Abgleich {
    /// Version (sha256) von memory.md im Vault beim letzten Abgleich
    pub version: Option<String>,
    /// Hash der lokalen Kopie beim letzten Abgleich (anders = Edgar hat inzwischen gemerkt)
    pub lokal: Option<String>,
}

pub fn hash(t: &str) -> String {
    use std::hash::{Hash, Hasher};
    let mut h = std::collections::hash_map::DefaultHasher::new();
    t.trim().hash(&mut h);
    format!("{:016x}", h.finish())
}

/// Was beim Abgleich passiert ist (für Tests und den Verlauf)
#[derive(Debug, PartialEq)]
pub enum Ergebnis {
    /// nichts zu tun
    Gleich,
    /// Leif hat im Vault geändert → lokale Kopie ersetzt
    Geholt,
    /// Edgars Änderung liegt jetzt im Vault
    Hochgeladen,
    /// beide haben geändert – Leifs Fassung gilt, Edgars liegt in gedaechtnis.konflikt.md
    Konflikt,
    /// das Dorf nahm sie nicht an (z. B. zu kurz) – bleibt lokal und wird beim nächsten Mal wieder versucht
    Abgelehnt(String),
}

fn datei(v: &Value) -> Option<(String, String)> {
    Some((v.get("text")?.as_str()?.to_string(), v.get("version")?.as_str()?.to_string()))
}

/// Gedächtnis und Persönlichkeit mit dem Vault abgleichen. Fehler = Dorf nicht erreichbar (die Kopien bleiben).
pub fn abgleichen(n: &dyn Netz, o: &Ordner) -> Result<Ergebnis, String> {
    let d = n.get("api/geraet/edgar/dateien")?;
    // Persönlichkeit: nur lesen (schreibt nur Leif)
    match d.get("personality").and_then(datei) {
        Some((t, _)) => konfig::schreiben_roh(&o.persoenlichkeit(), t.as_bytes())?,
        None => {
            let _ = std::fs::remove_file(o.persoenlichkeit());
        }
    }
    let mut stand: Abgleich = konfig::lesen(&o.abgleich());
    let lokal = o.gedaechtnis_lesen();
    let lokal_neu = !lokal.trim().is_empty() && stand.lokal.as_deref() != Some(&hash(&lokal));
    let vault = d.get("memory").and_then(datei);
    let vault_neu = vault.as_ref().map(|(_, v)| Some(v) != stand.version.as_ref()).unwrap_or(false);
    let r = if lokal_neu {
        // erster Abgleich (noch keine Version): Edgars Gedächtnis vom PC ersetzt die Vorlage im Vault
        let basis = if stand.version.is_none() { vault.as_ref().map(|(_, v)| v.clone()) } else { stand.version.clone() };
        match n.post("api/geraet/edgar/memory", json!({ "text": lokal, "basisVersion": basis })) {
            Ok(v) => {
                stand = Abgleich { version: v.get("version").and_then(|x| x.as_str()).map(String::from), lokal: Some(hash(&lokal)) };
                Ergebnis::Hochgeladen
            }
            Err(f) => {
                // Hat Leif dazwischen geändert? Dann gilt seine Fassung, Edgars bleibt daneben liegen.
                let jetzt = n.get("api/geraet/edgar/dateien")?.get("memory").and_then(datei);
                match jetzt {
                    Some((t, v)) if Some(&v) != stand.version.as_ref() && stand.version.is_some() => {
                        konfig::schreiben_roh(&o.konflikt(), lokal.as_bytes())?;
                        o.gedaechtnis_schreiben(&t)?;
                        stand = Abgleich { version: Some(v), lokal: Some(hash(&t)) };
                        Ergebnis::Konflikt
                    }
                    _ => return Ok(Ergebnis::Abgelehnt(f)),
                }
            }
        }
    } else if vault_neu {
        let (t, v) = vault.unwrap();
        o.gedaechtnis_schreiben(&t)?;
        stand = Abgleich { version: Some(v), lokal: Some(hash(&t)) };
        Ergebnis::Geholt
    } else {
        return Ok(Ergebnis::Gleich);
    };
    konfig::schreiben(&o.abgleich(), &stand)?;
    Ok(r)
}

// ───────────────────────── Weg-Modus ─────────────────────────

/// Wie lange keine Eingabe am PC (Maus, Tastatur, Touch)? Nur unter Windows bekannt.
#[cfg(windows)]
pub fn leerlauf_ms() -> Option<u64> {
    #[repr(C)]
    struct LastInputInfo {
        cb_size: u32,
        dw_time: u32,
    }
    #[link(name = "user32")]
    extern "system" {
        fn GetLastInputInfo(plii: *mut LastInputInfo) -> i32;
    }
    #[link(name = "kernel32")]
    extern "system" {
        fn GetTickCount() -> u32;
    }
    let mut i = LastInputInfo { cb_size: std::mem::size_of::<LastInputInfo>() as u32, dw_time: 0 };
    // SAFETY: Zeiger auf eine eigene, richtig große Struktur (cbSize gesetzt), wie in der Windows-Doku verlangt
    let ok = unsafe { GetLastInputInfo(&mut i) } != 0;
    // GetTickCount läuft nach 49 Tagen über – wrapping_sub rechnet trotzdem richtig
    ok.then(|| unsafe { GetTickCount() }.wrapping_sub(i.dw_time) as u64)
}

#[cfg(not(windows))]
pub fn leerlauf_ms() -> Option<u64> {
    std::env::var("EDGAR_LEERLAUF_MS").ok().and_then(|v| v.parse().ok())
}

/// Grund, warum Leif als weg gilt (None = er ist da)
pub fn weg_grund(knopf: bool, leerlauf: Option<u64>) -> Option<&'static str> {
    if knopf {
        Some("du hast „Ich gehe“ gedrückt")
    } else if leerlauf.is_some_and(|l| l >= LEERLAUF_WEG_MS) {
        Some("seit 10 Minuten keine Eingabe am PC")
    } else {
        None
    }
}

/// Edgars Antwort für Telegram: die Absätze dieses Zugs, gekürzt
pub fn telegram_text(teile: &[String]) -> Option<String> {
    let t = teile.iter().map(|s| s.trim()).filter(|s| !s.is_empty()).collect::<Vec<_>>().join("\n\n");
    if t.is_empty() {
        return None;
    }
    Some(if t.chars().count() > MAX_TELEGRAM { format!("{}…", t.chars().take(MAX_TELEGRAM).collect::<String>()) } else { t })
}

/// Eine Nachricht aus der Post
#[derive(Debug, Clone, PartialEq)]
pub struct PostNachricht {
    pub id: String,
    pub text: String,
}

/// Eine Entscheidung aus der Post
#[derive(Debug, Clone, PartialEq)]
pub struct PostEntscheidung {
    pub id: String,
    pub nonce: String,
    pub ja: bool,
}

/// Post des Dorfs auslesen (nur, was sauber aussieht – der Rest wird ignoriert)
pub fn post_lesen(v: &Value) -> (Vec<PostNachricht>, Vec<PostEntscheidung>) {
    let leer = vec![];
    let n = v["nachrichten"].as_array().unwrap_or(&leer).iter().filter_map(|m| Some(PostNachricht { id: m["id"].as_str()?.chars().take(100).collect(), text: m["text"].as_str()?.chars().take(4000).collect() })).filter(|m| !m.id.is_empty() && !m.text.trim().is_empty()).collect();
    let e = v["entscheidungen"]
        .as_array()
        .unwrap_or(&leer)
        .iter()
        .filter_map(|m| {
            let nonce = m["nonce"].as_str()?;
            (nonce.len() == 16 && nonce.chars().all(|c| c.is_ascii_hexdigit())).then(|| PostEntscheidung { id: m["id"].as_str().unwrap_or_default().chars().take(100).collect(), nonce: nonce.to_string(), ja: m["ja"].as_bool().unwrap_or(false) })
        })
        .collect();
    (n, e)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::RefCell;

    /// nachgebautes Dorf mit memory.md und personality.md
    struct Nachbau {
        memory: RefCell<Option<(String, String)>>,
        personality: Option<String>,
        /// Leif ändert gleichzeitig: der nächste POST scheitert, danach steht diese Fassung im Vault
        leif_dazwischen: RefCell<Option<String>>,
        posts: RefCell<Vec<Value>>,
    }

    impl Nachbau {
        fn neu(memory: Option<&str>) -> Self {
            Nachbau { memory: RefCell::new(memory.map(|m| (m.to_string(), hash(m)))), personality: Some("Sei knapp.".into()), leif_dazwischen: RefCell::new(None), posts: RefCell::new(vec![]) }
        }
    }

    impl Netz for Nachbau {
        fn get(&self, pfad: &str) -> Result<Value, String> {
            assert_eq!(pfad, "api/geraet/edgar/dateien");
            let m = self.memory.borrow().clone();
            Ok(json!({ "memory": m.map(|(t, v)| json!({"text": t, "version": v})), "personality": self.personality.as_ref().map(|t| json!({"text": t, "version": "p"})) }))
        }
        fn post(&self, pfad: &str, body: Value) -> Result<Value, String> {
            assert_eq!(pfad, "api/geraet/edgar/memory");
            self.posts.borrow_mut().push(body.clone());
            if let Some(l) = self.leif_dazwischen.borrow_mut().take() {
                *self.memory.borrow_mut() = Some((l.clone(), hash(&l)));
                return Err("wurde inzwischen geändert".into());
            }
            let aktuell = self.memory.borrow().as_ref().map(|(_, v)| v.clone());
            if body["basisVersion"].as_str() != aktuell.as_deref() {
                return Err("wurde inzwischen geändert".into());
            }
            let t = body["text"].as_str().unwrap().to_string();
            if t.len() < 20 {
                return Err("Zu kurz".into());
            }
            *self.memory.borrow_mut() = Some((t.clone(), hash(&t)));
            Ok(json!({ "version": hash(&t) }))
        }
    }

    fn ordner() -> Ordner {
        let n = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos();
        Ordner(std::env::temp_dir().join(format!("edgar-weg-{}-{n}", std::process::id())))
    }

    #[test]
    fn erster_abgleich_laedt_das_gedaechtnis_vom_pc_hoch_und_holt_die_persoenlichkeit() {
        let o = ordner();
        o.gedaechtnis_schreiben("Leif mag Tee und kurze Antworten.").unwrap();
        let n = Nachbau::neu(Some("# Vorlage"));
        assert_eq!(abgleichen(&n, &o).unwrap(), Ergebnis::Hochgeladen);
        assert_eq!(n.memory.borrow().as_ref().unwrap().0, "Leif mag Tee und kurze Antworten.\n");
        assert_eq!(o.persoenlichkeit_lesen(), "Sei knapp.");
        assert_eq!(abgleichen(&n, &o).unwrap(), Ergebnis::Gleich);
        assert_eq!(n.posts.borrow().len(), 1);
        let _ = std::fs::remove_dir_all(&o.0);
    }

    #[test]
    fn ohne_lokales_gedaechtnis_kommt_das_aus_dem_vault() {
        let o = ordner();
        let n = Nachbau::neu(Some("# Gedächtnis\n- Leif spielt abends."));
        assert_eq!(abgleichen(&n, &o).unwrap(), Ergebnis::Geholt);
        assert_eq!(o.gedaechtnis_lesen().trim(), "# Gedächtnis\n- Leif spielt abends.");
        // Leif ändert im Vault → Edgar holt es
        *n.memory.borrow_mut() = Some(("# Neu von Leif".into(), "v2".into()));
        assert_eq!(abgleichen(&n, &o).unwrap(), Ergebnis::Geholt);
        assert_eq!(o.gedaechtnis_lesen().trim(), "# Neu von Leif");
        // Edgar merkt sich etwas → geht hoch, mit Leifs Version als Basis
        o.gedaechtnis_schreiben("# Neu von Leif\n- Er mag Steam.").unwrap();
        assert_eq!(abgleichen(&n, &o).unwrap(), Ergebnis::Hochgeladen);
        assert_eq!(n.posts.borrow().last().unwrap()["basisVersion"], "v2");
        let _ = std::fs::remove_dir_all(&o.0);
    }

    #[test]
    fn anfrage_geht_weg_sofort_sonst_nach_einer_halben_minute_an_telegram() {
        assert!(antrag_an_telegram(true, 1_000, 1_000));
        assert!(!antrag_an_telegram(false, 1_000, 1_000));
        assert!(!antrag_an_telegram(false, 1_000, 1_000 + ANTRAG_TELEGRAM_NACH_MS - 1));
        assert!(antrag_an_telegram(false, 1_000, 1_000 + ANTRAG_TELEGRAM_NACH_MS));
        assert!(!antrag_an_telegram(false, u64::MAX, u64::MAX - 1), "kein Überlauf");
    }

    #[test]
    fn gleichzeitig_geaendert_gewinnt_leif_edgars_fassung_bleibt_daneben() {
        let o = ordner();
        let n = Nachbau::neu(Some("# Gedächtnis von beiden"));
        abgleichen(&n, &o).unwrap();
        o.gedaechtnis_schreiben("# Edgar hat etwas Neues gemerkt").unwrap();
        *n.leif_dazwischen.borrow_mut() = Some("# Leif hat im Vault geändert".into());
        assert_eq!(abgleichen(&n, &o).unwrap(), Ergebnis::Konflikt);
        assert_eq!(o.gedaechtnis_lesen().trim(), "# Leif hat im Vault geändert");
        assert_eq!(std::fs::read_to_string(o.konflikt()).unwrap().trim(), "# Edgar hat etwas Neues gemerkt");
        assert_eq!(abgleichen(&n, &o).unwrap(), Ergebnis::Gleich);
        let _ = std::fs::remove_dir_all(&o.0);
    }

    #[test]
    fn abgelehnt_bleibt_lokal_und_wird_wieder_versucht() {
        let o = ordner();
        let n = Nachbau::neu(Some("# Gedächtnis von beiden"));
        abgleichen(&n, &o).unwrap();
        o.gedaechtnis_schreiben("kurz").unwrap();
        assert!(matches!(abgleichen(&n, &o).unwrap(), Ergebnis::Abgelehnt(_)));
        assert_eq!(o.gedaechtnis_lesen().trim(), "kurz");
        assert!(matches!(abgleichen(&n, &o).unwrap(), Ergebnis::Abgelehnt(_)));
        assert_eq!(n.posts.borrow().len(), 2);
        let _ = std::fs::remove_dir_all(&o.0);
    }

    #[test]
    fn weg_nur_mit_knopf_oder_nach_zehn_minuten() {
        assert_eq!(weg_grund(false, None), None);
        assert_eq!(weg_grund(false, Some(LEERLAUF_WEG_MS - 1)), None);
        assert!(weg_grund(false, Some(LEERLAUF_WEG_MS)).is_some());
        assert!(weg_grund(true, Some(0)).is_some());
    }

    #[test]
    fn post_nur_sauberes() {
        let (n, e) = post_lesen(&json!({
            "nachrichten": [{ "id": "a", "text": "Starte Steam" }, { "id": "", "text": "x" }, { "id": "b", "text": "  " }, { "text": "ohne id" }],
            "entscheidungen": [{ "id": "antrag:0123456789abcdef", "nonce": "0123456789abcdef", "ja": true }, { "nonce": "../../x", "ja": true }],
        }));
        assert_eq!(n, vec![PostNachricht { id: "a".into(), text: "Starte Steam".into() }]);
        assert_eq!(e.len(), 1);
        assert!(e[0].ja);
        assert_eq!(telegram_text(&["  ".into()]), None);
        assert_eq!(telegram_text(&["Erledigt.".into(), "Steam läuft.".into()]).unwrap(), "Erledigt.\n\nSteam läuft.");
        assert!(telegram_text(&["x".repeat(5000)]).unwrap().chars().count() <= MAX_TELEGRAM + 1);
    }
}
