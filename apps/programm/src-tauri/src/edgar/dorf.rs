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

/// EIN Agent für alle Abrufe dieses Prozesses: Er hält die Verbindung zum Dorf offen. Vorher baute jeder Abruf
/// (jede Karte im Takt) TCP und TLS neu auf.
fn gemeinsamer_agent() -> ureq::Agent {
    static AGENT: std::sync::OnceLock<ureq::Agent> = std::sync::OnceLock::new();
    AGENT.get_or_init(agent).clone()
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
        Ok(Dorf { basis, token: token.to_string(), agent: gemeinsamer_agent() })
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

impl Dorf {
    /// E311: Aufnahme (WAV) → Text über die Spracherkennung des Dorfs. Eigene, längere Zeitgrenze: Der Rechenraum
    /// braucht für eine Minute Sprache ein paar Sekunden. Keine Wiederholung – lieber sagt Edgar, dass es nicht ging.
    pub fn sprache(&self, wav: &[u8]) -> Result<String, String> {
        let u = self.url("api/geraet/sprache")?;
        let a = ureq::AgentBuilder::new().timeout_connect(Duration::from_secs(8)).timeout(Duration::from_secs(120)).build();
        let v: Value = a
            .post(u.as_str())
            .set("Authorization", &format!("Bearer {}", self.token))
            .set("Content-Type", "audio/wav")
            .send_bytes(wav)
            .map_err(fehler)?
            .into_json()
            .map_err(|e| e.to_string())?;
        Ok(v["text"].as_str().unwrap_or_default().trim().to_string())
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
        let vorgang = vorgang();
        let senden = |a: &ureq::Agent| a.post(u.as_str()).set("Authorization", &format!("Bearer {}", self.token)).set("X-Vorgang", &vorgang).send_json(body.clone()).map_err(Box::new);
        // Eine offen gehaltene Verbindung kann das Dorf inzwischen geschlossen haben. GET wiederholt ureq dann selbst,
        // POST nicht – also einmal mit frischer Verbindung und DERSELBEN Vorgangs-ID. Aber nur, wenn die Verbindung
        // abgerissen ist: Nach einer Zeitüberschreitung arbeitet das Dorf vielleicht noch an der ersten Anfrage.
        let antwort = match senden(&self.agent) {
            Err(e) if abgerissen(&e) => senden(&agent()),
            r => r,
        };
        antwort.map_err(|e| fehler(*e))?.into_json().map_err(|e| e.to_string())
    }
}

/// Hat die Gegenseite die Verbindung geschlossen oder zurückgesetzt (wie `connection_closed` in ureq)? Dann kam die
/// Anfrage auf einer abgelaufenen Verbindung nie an. Eine Zeitüberschreitung zählt NICHT dazu.
fn abgerissen(e: &ureq::Error) -> bool {
    use std::io::ErrorKind::{BrokenPipe, ConnectionAborted, ConnectionReset};
    let ureq::Error::Transport(t) = e else { return false };
    let quelle = std::error::Error::source(t).and_then(|q| q.downcast_ref::<std::io::Error>());
    t.kind() == ureq::ErrorKind::Io && matches!(quelle.map(|q| q.kind()), Some(BrokenPipe | ConnectionAborted | ConnectionReset))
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

/// Kennung eines To-dos = sein Pfad im Vault („Marktplatz/todos/….md“; in Obsidian angelegt auch mit Leerzeichen
/// und Umlauten). Sie geht nur in den JSON-Körper, nie in die Adresse – und das Dorf prüft den Pfad selbst.
/// (Bis E302 galt hier `kennung_ok`: Jeder Haken scheiterte an „id ungültig“, weil ein Pfad „/“ enthält.)
pub fn todo_kennung_ok(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 300
        && !s.contains('\\')
        && !s.chars().any(|c| c.is_control())
        && s.split('/').all(|teil| !teil.is_empty() && teil != "." && teil != ".." && !teil.starts_with('.'))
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
        // To-dos: der Pfad im Vault, wie ihn die Geräte-API liefert
        assert!(todo_kennung_ok("Marktplatz/todos/2026-12-17_0810_tee-kaufen.md"));
        assert!(todo_kennung_ok("Marktplatz/todos/Müll rausbringen.md"));
        assert!(todo_kennung_ok("t1"));
        for boese in ["", "/etc/passwd", "Marktplatz/../00_Stadtordnung/x.md", "Marktplatz//x.md", "Marktplatz/todos/", "a\\b", "a/.versteckt/b.md", "a\nb", "./x.md"] {
            assert!(!todo_kennung_ok(boese), "{boese:?}");
        }
        assert!(!todo_kennung_ok(&"a".repeat(301)));
    }

    /// liest eine ganze Anfrage (Kopf + Körper nach Content-Length) und gibt die Vorgangs-ID zurück
    fn anfrage_lesen(s: &mut std::net::TcpStream) -> String {
        use std::io::Read;
        let mut alles = Vec::new();
        let mut puffer = [0u8; 1024];
        loop {
            let text = String::from_utf8_lossy(&alles).to_lowercase();
            if let Some(kopf_ende) = text.find("\r\n\r\n") {
                let laenge = text.lines().find_map(|z| z.strip_prefix("content-length:")).and_then(|z| z.trim().parse::<usize>().ok()).unwrap_or(0);
                if alles.len() >= kopf_ende + 4 + laenge {
                    return text.lines().find_map(|z| z.strip_prefix("x-vorgang:")).unwrap_or_default().trim().to_string();
                }
            }
            match s.read(&mut puffer) {
                Ok(n) if n > 0 => alles.extend_from_slice(&puffer[..n]),
                _ => return String::new(),
            }
        }
    }

    fn dorf_an(port: u16, zeitgrenze_ms: u64) -> Dorf {
        let agent = ureq::AgentBuilder::new().timeout(Duration::from_millis(zeitgrenze_ms)).build();
        Dorf { basis: Url::parse(&format!("http://127.0.0.1:{port}/")).unwrap(), token: "ab".into(), agent }
    }

    #[test]
    fn post_wiederholt_nach_abgerissener_verbindung_mit_derselben_vorgangs_id() {
        use std::io::Write;
        let horcher = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let port = horcher.local_addr().unwrap().port();
        let server = std::thread::spawn(move || {
            // erste Verbindung: Anfrage lesen und ohne Antwort schließen (so sieht eine abgelaufene Verbindung aus)
            let (mut a, _) = horcher.accept().unwrap();
            let erste = anfrage_lesen(&mut a);
            drop(a);
            let (mut b, _) = horcher.accept().unwrap();
            let zweite = anfrage_lesen(&mut b);
            let _ = b.write_all(b"HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: 11\r\nConnection: close\r\n\r\n{\"ok\":true}");
            (erste, zweite)
        });
        let antwort = dorf_an(port, 5000).post("api/geraet/todos", json!({ "text": "Tee" })).unwrap();
        assert_eq!(antwort["ok"], true);
        let (erste, zweite) = server.join().unwrap();
        assert!(erste.starts_with("edgar-"), "{erste:?}");
        assert_eq!(erste, zweite);
    }

    #[test]
    fn post_wiederholt_nicht_nach_zeitueberschreitung() {
        let horcher = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        horcher.set_nonblocking(true).unwrap();
        let port = horcher.local_addr().unwrap().port();
        let server = std::thread::spawn(move || {
            // zählt 1,5 s lang die Verbindungen; die Anfragen bleiben ohne Antwort offen (das Dorf „arbeitet noch“)
            let start = std::time::Instant::now();
            let mut offen = Vec::new();
            while start.elapsed() < Duration::from_millis(1500) {
                if let Ok((s, _)) = horcher.accept() {
                    offen.push(s);
                }
                std::thread::sleep(Duration::from_millis(20));
            }
            offen.len()
        });
        let fehler = dorf_an(port, 300).post("api/geraet/todos", json!({ "text": "Tee" })).unwrap_err();
        assert!(fehler.contains("nicht erreichbar"), "{fehler}");
        assert_eq!(server.join().unwrap(), 1);
    }

    #[test]
    fn koppeln_prueft_den_code_vorher() {
        assert!(Dorf::koppeln("https://dorf.example/", "12a456").is_err());
        assert!(Dorf::koppeln("https://dorf.example/", "12345").is_err());
    }
}
