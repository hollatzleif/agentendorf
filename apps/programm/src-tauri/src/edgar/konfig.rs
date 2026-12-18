//! E297: Edgars Ordner auf dem PC (im Konfigurationsordner des Programms, Unterordner `edgar`).
//!
//! - `konto.json`     Dorf-Adresse + Geräteschlüssel (aus der Kopplung, wie beim Cardputer) – verlässt den PC nie
//! - `sitzung.json`   Kennung der claude-Sitzung (Edgars Gesprächsgedächtnis über `--resume`)
//! - `gedaechtnis.md` was Edgar sich ausdrücklich merkt (Werkzeug `merken`)
//! - `verlauf.json`   was das Fenster zeigt (die letzten Einträge)
//! - `system.md`, `mcp.json`  werden vor jedem Lauf neu geschrieben
//! - `arbeit/`        Arbeitsordner des claude-Laufs (leer; Edgar hat in Etappe 1 keine Datei-Werkzeuge)
//!
//! Alles hier läuft auch im MCP-Prozess (`--edgar-mcp`) – darum ohne Tauri, nur mit Pfaden.
use serde::{de::DeserializeOwned, Deserialize, Serialize};
use std::path::{Path, PathBuf};

pub const MAX_GEDAECHTNIS: usize = 12_000;

#[derive(Debug, Default, Clone, Serialize, Deserialize)]
pub struct Konto {
    pub dorf: Option<String>,
    pub token: Option<String>,
}

#[derive(Debug, Default, Clone, Serialize, Deserialize)]
pub struct Sitzung {
    pub id: Option<String>,
    /// E312: Merkmal der Arbeitsregeln, die dieses Gespräch kennt (claude friert den Systemprompt beim ersten Zug ein;
    /// nach einem Programm-Update bekommt ein laufendes Gespräch die neuen Regeln einmal im Lage-Block)
    #[serde(default)]
    pub regeln: Option<u64>,
}

pub fn lesen<T: DeserializeOwned + Default>(p: &Path) -> T {
    std::fs::read_to_string(p).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default()
}

/// atomar schreiben (erst daneben, dann umbenennen)
pub fn schreiben_roh(p: &Path, inhalt: &[u8]) -> Result<(), String> {
    if let Some(d) = p.parent() {
        std::fs::create_dir_all(d).map_err(|e| e.to_string())?;
    }
    let tmp = p.with_extension("neu");
    std::fs::write(&tmp, inhalt).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, p).map_err(|e| e.to_string())
}

pub fn schreiben<T: Serialize>(p: &Path, wert: &T) -> Result<(), String> {
    schreiben_roh(p, &serde_json::to_vec_pretty(wert).map_err(|e| e.to_string())?)
}

#[derive(Clone, Debug)]
pub struct Ordner(pub PathBuf);

impl Ordner {
    pub fn konto(&self) -> PathBuf {
        self.0.join("konto.json")
    }
    pub fn sitzung(&self) -> PathBuf {
        self.0.join("sitzung.json")
    }
    pub fn gedaechtnis(&self) -> PathBuf {
        self.0.join("gedaechtnis.md")
    }
    pub fn verlauf(&self) -> PathBuf {
        self.0.join("verlauf.json")
    }
    pub fn system(&self) -> PathBuf {
        self.0.join("system.md")
    }
    pub fn mcp(&self) -> PathBuf {
        self.0.join("mcp.json")
    }
    pub fn arbeit(&self) -> PathBuf {
        self.0.join("arbeit")
    }

    pub fn gedaechtnis_lesen(&self) -> String {
        std::fs::read_to_string(self.gedaechtnis()).unwrap_or_default()
    }

    /// Edgar ersetzt sein Gedächtnis als Ganzes; die vorige Fassung bleibt als `gedaechtnis.alt.md`
    pub fn gedaechtnis_schreiben(&self, inhalt: &str) -> Result<(), String> {
        let inhalt = inhalt.trim();
        if inhalt.chars().count() > MAX_GEDAECHTNIS {
            return Err(format!("Zu lang ({} Zeichen) – höchstens {MAX_GEDAECHTNIS}. Fass zusammen und lass Veraltetes weg.", inhalt.chars().count()));
        }
        let alt = self.gedaechtnis_lesen();
        if !alt.is_empty() {
            let _ = std::fs::write(self.0.join("gedaechtnis.alt.md"), alt);
        }
        schreiben_roh(&self.gedaechtnis(), format!("{inhalt}\n").as_bytes())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ordner() -> Ordner {
        let p = std::env::temp_dir().join(format!("edgar-konfig-{}-{}", std::process::id(), rand_teil()));
        Ordner(p)
    }
    fn rand_teil() -> u128 {
        std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()
    }

    #[test]
    fn konto_hin_und_zurueck() {
        let o = ordner();
        assert!(lesen::<Konto>(&o.konto()).token.is_none());
        schreiben(&o.konto(), &Konto { dorf: Some("https://dorf.example/".into()), token: Some("ab".repeat(32)) }).unwrap();
        assert_eq!(lesen::<Konto>(&o.konto()).dorf.as_deref(), Some("https://dorf.example/"));
        let _ = std::fs::remove_dir_all(&o.0);
    }

    #[test]
    fn gedaechtnis_mit_grenze_und_altfassung() {
        let o = ordner();
        o.gedaechtnis_schreiben("Leif trinkt Tee.").unwrap();
        o.gedaechtnis_schreiben("Leif trinkt Kaffee.").unwrap();
        assert_eq!(o.gedaechtnis_lesen().trim(), "Leif trinkt Kaffee.");
        assert_eq!(std::fs::read_to_string(o.0.join("gedaechtnis.alt.md")).unwrap().trim(), "Leif trinkt Tee.");
        assert!(o.gedaechtnis_schreiben(&"x".repeat(MAX_GEDAECHTNIS + 1)).is_err());
        let _ = std::fs::remove_dir_all(&o.0);
    }
}
