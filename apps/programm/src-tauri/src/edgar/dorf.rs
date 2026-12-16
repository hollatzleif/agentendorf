//! E297: Edgar spricht mit dem Dorf nur über die Geräte-API (`/api/geraet/*`, Vertrag apps/cardputer/API.md) –
//! mit dem Schlüssel aus der Kopplung. Was die API nicht kann, kann Edgar im Dorf nicht (Freigaben entscheidet nur Leif).
use serde_json::{json, Value};
use std::time::Duration;
use url::Url;

/// Zugriff aufs Dorf – als Eigenschaft, damit die Werkzeuge ohne Netz testbar sind
pub trait Netz {
    fn get(&self, pfad: &str) -> Result<Value, String>;
    fn post(&self, pfad: &str, body: Value) -> Result<Value, String>;
}

pub struct Dorf {
    basis: Url,
    token: String,
    agent: ureq::Agent,
}

fn agent() -> ureq::Agent {
    ureq::AgentBuilder::new().timeout_connect(Duration::from_secs(8)).timeout(Duration::from_secs(20)).build()
}

/// Fehlertext des Dorfs ({ "fehler": "…" }) oder ein verständlicher Ersatz
fn fehler(e: ureq::Error) -> String {
    match e {
        ureq::Error::Status(401, _) => "Das Dorf kennt Edgar nicht mehr (Schlüssel gesperrt) – im Edgar-Fenster neu koppeln.".into(),
        ureq::Error::Status(code, r) => {
            let t = r.into_json::<Value>().ok().and_then(|v| v.get("fehler").and_then(|f| f.as_str()).map(String::from));
            t.unwrap_or_else(|| format!("Das Dorf antwortet mit Fehler {code}."))
        }
        ureq::Error::Transport(t) => format!("Das Dorf ist nicht erreichbar ({t})."),
    }
}

impl Dorf {
    pub fn neu(adresse: &str, token: &str) -> Result<Self, String> {
        let basis = Url::parse(adresse).map_err(|e| e.to_string())?;
        Ok(Dorf { basis, token: token.to_string(), agent: agent() })
    }

    fn url(&self, pfad: &str) -> Result<Url, String> {
        // nur Pfade der Geräte-API, nie etwas anderes
        if !pfad.starts_with("api/geraet/") || pfad.contains("..") || pfad.contains("//") {
            return Err("Unerlaubter Pfad.".into());
        }
        self.basis.join(pfad).map_err(|e| e.to_string())
    }

    /// Kopplung mit dem 6-stelligen Code aus der App (Einstellungen → Geräte) → Geräteschlüssel
    pub fn koppeln(adresse: &str, code: &str) -> Result<String, String> {
        let code = code.trim();
        if code.len() != 6 || !code.chars().all(|c| c.is_ascii_digit()) {
            return Err("Der Code hat 6 Ziffern.".into());
        }
        let u = Url::parse(adresse).map_err(|e| e.to_string())?.join("api/geraet/koppeln").map_err(|e| e.to_string())?;
        let v: Value = agent()
            .post(u.as_str())
            .send_json(json!({ "code": code, "name": "Edgar (PC)" }))
            .map_err(|e| match e {
                ureq::Error::Status(401, _) => "Der Code stimmt nicht oder ist abgelaufen – in der App einen neuen holen.".to_string(),
                ureq::Error::Status(429, _) => "Zu viele Versuche – kurz warten.".to_string(),
                e => fehler(e),
            })?
            .into_json()
            .map_err(|e| e.to_string())?;
        let t = v.get("token").and_then(|t| t.as_str()).unwrap_or_default();
        if t.len() < 32 || !t.chars().all(|c| c.is_ascii_hexdigit()) {
            return Err("Das Dorf hat keinen gültigen Schlüssel geschickt.".into());
        }
        Ok(t.to_string())
    }
}

impl Netz for Dorf {
    fn get(&self, pfad: &str) -> Result<Value, String> {
        let u = self.url(pfad)?;
        self.agent
            .get(u.as_str())
            .set("Authorization", &format!("Bearer {}", self.token))
            .call()
            .map_err(fehler)?
            .into_json()
            .map_err(|e| e.to_string())
    }

    fn post(&self, pfad: &str, body: Value) -> Result<Value, String> {
        let u = self.url(pfad)?;
        self.agent
            .post(u.as_str())
            .set("Authorization", &format!("Bearer {}", self.token))
            .set("X-Vorgang", &vorgang())
            .send_json(body)
            .map_err(fehler)?
            .into_json()
            .map_err(|e| e.to_string())
    }
}

/// Vorgangs-ID gegen doppelte Ausführung bei Wiederholung (8–64 Zeichen, API.md)
fn vorgang() -> String {
    let n = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0);
    format!("edgar-{:x}-{:x}", n, std::process::id())
}

/// Kennung eines Chats/To-dos/einer Freigabe aus Eingaben: nur harmlose Zeichen (landet im Pfad)
pub fn kennung_ok(s: &str) -> bool {
    !s.is_empty() && s.len() <= 120 && s.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.') && !s.contains("..")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn nur_geraete_pfade() {
        let d = Dorf::neu("https://dorf.example/", "ab").unwrap();
        assert_eq!(d.url("api/geraet/todos?ansicht=heute").unwrap().as_str(), "https://dorf.example/api/geraet/todos?ansicht=heute");
        assert!(d.url("api/vault/datei").is_err());
        assert!(d.url("api/geraet/../vault").is_err());
        assert!(d.url("https://boese.example/api/geraet/x").is_err());
    }

    #[test]
    fn kennungen() {
        assert!(kennung_ok("3f1c-9a_b.md"));
        assert!(!kennung_ok("../x"));
        assert!(!kennung_ok("a/b"));
        assert!(!kennung_ok("a?b=1"));
        assert!(!kennung_ok(""));
    }

    #[test]
    fn koppeln_prueft_den_code_vorher() {
        assert!(Dorf::koppeln("https://dorf.example/", "12a456").is_err());
        assert!(Dorf::koppeln("https://dorf.example/", "12345").is_err());
    }
}
