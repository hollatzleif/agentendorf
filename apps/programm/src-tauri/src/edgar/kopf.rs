//! E297: Edgars Kopf – die unveränderte `claude`-Kommandozeile auf Leifs PC, angemeldet mit Leifs Abo.
//!
//! Wir bauen die Argumente selbst (wie die Werkstatt, apps/werkstatt/src/auftrag.ts): keine eingebauten
//! Datei-/Shell-Werkzeuge, nur Edgars eigener MCP-Server (`mcp__edgar__*`) und Web-Suche; `--strict-mcp-config`
//! und `--setting-sources user`, damit nichts aus Projektordnern hineinkommt. Die Nachricht geht über stdin,
//! nie als Argument (Länge, Anführungszeichen unter Windows). Das Gespräch geht mit `--resume <sitzung>` weiter.
use serde_json::Value;
use std::io::{BufRead, BufReader, Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex};

use super::konfig::Ordner;

/// eingebaute Werkzeuge der CLI, die Edgar haben darf – alles andere fehlt (kein Bash, Edit, Write, Read)
pub const EINGEBAUT: &[&str] = &["WebSearch", "WebFetch"];
pub const MAX_RUNDEN: u32 = 80;
/// E312: Edgar denkt immer mit Opus (Leifs Entscheidung) – fest, statt der Voreinstellung der claude-Installation
pub const MODELL: &str = "opus";
/// Fehlertext eines abgebrochenen Laufs (Leifs Stopp erkennt ihn daran)
pub const ABGEBROCHEN: &str = "Abgebrochen.";

/// `claude` suchen: EDGAR_CLAUDE (Tests/Notfall), PATH, dann die üblichen Installationsorte
pub fn claude_finden() -> Option<PathBuf> {
    if let Some(p) = std::env::var_os("EDGAR_CLAUDE").map(PathBuf::from) {
        return p.is_file().then_some(p);
    }
    let namen: &[&str] = if cfg!(windows) { &["claude.exe", "claude.cmd"] } else { &["claude"] };
    if let Some(pfad) = std::env::var_os("PATH") {
        for d in std::env::split_paths(&pfad) {
            for n in namen {
                let p = d.join(n);
                if p.is_file() {
                    return Some(p);
                }
            }
        }
    }
    let heim = std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" }).map(PathBuf::from)?;
    let mut kandidaten = vec![heim.join(".local/bin").join(namen[0]), heim.join(".claude/local").join(namen[0])];
    if cfg!(windows) {
        if let Some(a) = std::env::var_os("APPDATA") {
            kandidaten.push(PathBuf::from(a).join("npm").join("claude.cmd"));
        }
    }
    kandidaten.into_iter().find(|p| p.is_file())
}

pub fn argumente(ordner: &Ordner, sitzung: Option<&str>) -> Vec<String> {
    let mut a: Vec<String> = vec![
        "-p".into(),
        "--output-format".into(),
        "stream-json".into(),
        "--verbose".into(),
        "--include-partial-messages".into(),
        "--model".into(),
        MODELL.into(),
        "--tools".into(),
        EINGEBAUT.join(","),
        "--allowedTools".into(),
        [EINGEBAUT.join(","), "mcp__edgar__*".into()].join(","),
        "--strict-mcp-config".into(),
        "--mcp-config".into(),
        ordner.mcp().to_string_lossy().into_owned(),
        "--permission-mode".into(),
        "dontAsk".into(),
        "--setting-sources".into(),
        "user".into(),
        "--disable-slash-commands".into(),
        "--append-system-prompt-file".into(),
        ordner.system().to_string_lossy().into_owned(),
        "--max-turns".into(),
        MAX_RUNDEN.to_string(),
    ];
    if let Some(s) = sitzung.filter(|s| sitzung_ok(s)) {
        a.push("--resume".into());
        a.push(s.into());
    }
    a
}

/// Sitzungskennungen sind UUIDs – alles andere wird nicht weitergegeben
pub fn sitzung_ok(s: &str) -> bool {
    s.len() == 36 && s.chars().all(|c| c.is_ascii_hexdigit() || c == '-')
}

/// mcp.json: Edgars MCP-Server ist dieses Programm selbst mit `--edgar-mcp`
pub fn mcp_konfig(programm: &Path, ordner: &Ordner) -> Value {
    serde_json::json!({
        "mcpServers": {
            "edgar": {
                "command": programm.to_string_lossy(),
                "args": ["--edgar-mcp"],
                "env": { "EDGAR_ORDNER": ordner.0.to_string_lossy() }
            }
        }
    })
}

#[derive(Debug, Clone, PartialEq)]
pub enum Ereignis {
    Sitzung(String),
    /// Textstück der laufenden Antwort (nur Edgar selbst, keine Unter-Agenten)
    Text(String),
    /// fertiger Textblock einer Antwort
    Block(String),
    Werkzeug { name: String, eingabe: Value },
    Ende { text: String, fehler: bool, sitzung: Option<String> },
}

/// eine Zeile stream-json → Ereignisse (Unbekanntes wird ignoriert, nie geraten)
pub fn zeile(z: &str) -> Vec<Ereignis> {
    let Ok(v) = serde_json::from_str::<Value>(z.trim()) else { return vec![] };
    let s = |v: &Value| v.as_str().map(String::from);
    match v.get("type").and_then(|t| t.as_str()) {
        Some("system") if v.get("subtype").and_then(|t| t.as_str()) == Some("init") => {
            v.get("session_id").and_then(s).map(Ereignis::Sitzung).into_iter().collect()
        }
        Some("stream_event") => {
            if !v.get("parent_tool_use_id").map(|p| p.is_null()).unwrap_or(true) {
                return vec![];
            }
            let e = &v["event"];
            if e["type"] == "content_block_delta" && e["delta"]["type"] == "text_delta" {
                e["delta"]["text"].as_str().map(|t| vec![Ereignis::Text(t.into())]).unwrap_or_default()
            } else {
                vec![]
            }
        }
        Some("assistant") => {
            if !v.get("parent_tool_use_id").map(|p| p.is_null()).unwrap_or(true) {
                return vec![];
            }
            let Some(inhalt) = v["message"]["content"].as_array() else { return vec![] };
            inhalt
                .iter()
                .filter_map(|b| match b["type"].as_str() {
                    Some("text") => b["text"].as_str().filter(|t| !t.trim().is_empty()).map(|t| Ereignis::Block(t.into())),
                    Some("tool_use") => b["name"].as_str().map(|n| Ereignis::Werkzeug { name: n.into(), eingabe: b["input"].clone() }),
                    _ => None,
                })
                .collect()
        }
        Some("result") => {
            let fehler = v["is_error"].as_bool().unwrap_or(false) || v["subtype"].as_str().is_some_and(|t| t != "success");
            let mut text = v["result"].as_str().unwrap_or_default().to_string();
            if fehler && text.is_empty() {
                text = v["errors"]
                    .as_array()
                    .map(|e| e.iter().filter_map(|x| x.as_str()).collect::<Vec<_>>().join("; "))
                    .filter(|t| !t.is_empty())
                    .unwrap_or_else(|| format!("Abbruch ({})", v["subtype"].as_str().unwrap_or("unbekannt")));
            }
            vec![Ereignis::Ende { text, fehler, sitzung: v.get("session_id").and_then(s) }]
        }
        _ => vec![],
    }
}

/// laufender Prozess – zum Abbrechen (Not-Aus, „Stopp“)
pub type Griff = Arc<Mutex<Option<Child>>>;

pub fn befehl(claude: &Path) -> Command {
    // Windows: `claude.cmd` (npm) startet die Standardbibliothek selbst über cmd.exe – mit der richtigen
    // Schreibweise auch für Pfade mit Leerzeichen (Benutzername „Max Muster“). Ein eigenes `cmd /C <pfad> …` bricht
    // dort, sobald mehr als ein Argument Anführungszeichen braucht (E302).
    #[allow(unused_mut)]
    let mut c = Command::new(claude);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    c
}

/// Ein Zug: claude starten, Nachricht über stdin, Ereignisse an `bei`. Gibt das Ende zurück.
///
/// `gestoppt` fragt, ob Leif inzwischen „Stopp“ gedrückt hat: Ein Stopp kurz VOR dem Start fände sonst noch
/// keinen Prozess zum Abbrechen und ginge ins Leere (E301).
pub fn lauf(claude: &Path, ordner: &Ordner, sitzung: Option<&str>, nachricht: &str, griff: &Griff, gestoppt: &dyn Fn() -> bool, mut bei: impl FnMut(Ereignis)) -> Result<Ereignis, String> {
    std::fs::create_dir_all(ordner.arbeit()).map_err(|e| e.to_string())?;
    if gestoppt() {
        return Err(ABGEBROCHEN.into());
    }
    let mut kind = befehl(claude)
        .args(argumente(ordner, sitzung))
        .current_dir(ordner.arbeit())
        // E298: pc_vorhaben wartet bis zu 90 s auf Leifs Klick; Bilder vom Bildschirm sind groß
        .env("MCP_TOOL_TIMEOUT", "180000")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("claude ließ sich nicht starten: {e}"))?;
    let mut ein = kind.stdin.take().ok_or("kein stdin")?;
    let aus = kind.stdout.take().ok_or("kein stdout")?;
    let err = kind.stderr.take().ok_or("kein stderr")?;
    *griff.lock().unwrap() = Some(kind);
    if gestoppt() {
        abbrechen(griff); // der Stopp kam, während claude gerade startete
    }
    // stderr nebenher lesen (sonst kann der Puffer volllaufen); nur das Ende behalten
    let fehlertext = std::thread::spawn(move || {
        let mut t = String::new();
        for z in zeilen(err) {
            t.push_str(&z);
            t.push('\n');
            vorn_kuerzen(&mut t, 4000, 2000);
        }
        t
    });
    let _ = ein.write_all(nachricht.as_bytes());
    drop(ein);
    let mut ende = None;
    for z in zeilen(aus) {
        for e in zeile(&z) {
            if matches!(e, Ereignis::Ende { .. }) {
                ende = Some(e.clone());
            }
            bei(e);
        }
    }
    let status = griff.lock().unwrap().take().map(|mut k| k.wait());
    let stderr = fehlertext.join().unwrap_or_default();
    match ende {
        Some(e) => Ok(e),
        None => {
            let code = status.and_then(|s| s.ok()).and_then(|s| s.code());
            let t = stderr.trim();
            if t.contains("login") || t.contains("Invalid API key") || t.contains("authenticate") {
                Err("claude ist nicht angemeldet – einmal im Terminal `claude` starten und mit dem Abo anmelden.".into())
            } else if code.is_none() {
                Err(ABGEBROCHEN.into())
            } else {
                Err(format!("claude endete ohne Antwort (Code {}){}", code.unwrap_or(-1), if t.is_empty() { String::new() } else { format!(": {}", ende_von(t, 300)) }))
            }
        }
    }
}

/// Zeilen bis zum echten Ende lesen. `lines()` hört beim ersten Byte auf, das kein UTF-8 ist (cmd.exe meldet in der
/// OEM-Codepage): Bei stderr ging so der Grund verloren, bei stdout hätte der Zug gehangen, solange claude lebt.
fn zeilen(r: impl Read) -> impl Iterator<Item = String> {
    let mut r = BufReader::new(r);
    std::iter::from_fn(move || {
        let mut puffer = Vec::new();
        match r.read_until(b'\n', &mut puffer) {
            Ok(n) if n > 0 => Some(String::from_utf8_lossy(&puffer).trim_end_matches(['\r', '\n']).to_string()),
            _ => None,
        }
    })
}

/// die letzten `bytes` eines Textes – nie mitten in einem Zeichen geschnitten (sonst stürzt das Programm bei Umlauten ab)
fn ende_von(t: &str, bytes: usize) -> &str {
    let mut ab = t.len().saturating_sub(bytes);
    while !t.is_char_boundary(ab) {
        ab += 1;
    }
    &t[ab..]
}

/// wird `t` länger als `ab` Bytes, bleiben nur die letzten `behalten` – wie `ende_von` nie mitten im Zeichen
fn vorn_kuerzen(t: &mut String, ab: usize, behalten: usize) {
    if t.len() > ab {
        let weg = t.len() - ende_von(t, behalten).len();
        t.drain(..weg);
    }
}

pub fn abbrechen(griff: &Griff) {
    // Windows: `claude.cmd` läuft als cmd.exe → node. `kill` träfe nur cmd.exe, node liefe weiter und hielte die
    // Ausgabe offen – der Zug endete erst mit claude. taskkill /T nimmt den ganzen Prozessbaum, braucht aber
    // einen Moment (unter Last Sekunden). Stopp und Not-Aus kommen vom Hauptfaden: Darum läuft taskkill auf einem
    // eigenen Faden – sonst stünden so lange alle Fenster (E302). Der Faden hält die Sperre, bis taskkill fertig
    // ist: Solange das Kind im Griff liegt, vergibt Windows seine Nummer nicht neu (sonst träfe taskkill nach dem
    // Ende des Zugs einen fremden Prozess). Der Hauptfaden selbst sperrt hier nie.
    #[cfg(windows)]
    {
        let griff = griff.clone();
        std::thread::spawn(move || {
            use std::os::windows::process::CommandExt;
            let mut sperre = griff.lock().unwrap();
            let Some(k) = sperre.as_mut() else { return };
            let _ = Command::new("taskkill")
                .args(["/PID", &k.id().to_string(), "/T", "/F"])
                .creation_flags(0x0800_0000) // CREATE_NO_WINDOW
                .stdin(Stdio::null())
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .status();
            // falls taskkill fehlt oder scheitert: wenigstens den Prozess selbst
            let _ = k.kill();
        });
    }
    #[cfg(not(windows))]
    if let Some(k) = griff.lock().unwrap().as_mut() {
        let _ = k.kill();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn zeilen_lesen_uebersteht_fremde_bytes() {
        // „ä“ in der OEM-Codepage (0x84) ist kein UTF-8 – die Zeile kommt trotzdem an, und die nächste auch
        let v: Vec<String> = zeilen(&b"Der Befehl \x84 ist falsch\r\n{\"type\":\"result\"}\nohne Ende"[..]).collect();
        assert_eq!(v, ["Der Befehl \u{fffd} ist falsch", "{\"type\":\"result\"}", "ohne Ende"]);
        assert_eq!(zeilen(&b""[..]).count(), 0);
    }

    #[test]
    fn ende_schneidet_nie_im_zeichen() {
        let t = format!("{}ä{}", "x".repeat(10), "y".repeat(299)); // das „ä“ liegt genau auf der Schnittstelle
        assert_eq!(ende_von(&t, 300), "y".repeat(299));
        assert_eq!(ende_von("kurz", 300), "kurz");
        assert_eq!(ende_von("äöü", 1), "");
        assert_eq!(ende_von("äöü", 2), "ü");
    }

    /// E301: Die Fehlerausgabe von claude wird laufend gekürzt – auch voller Umlaute ohne Absturz
    #[test]
    fn kuerzen_schneidet_nie_im_zeichen() {
        let mut t = format!("{}x", "ä".repeat(2500)); // 5001 Bytes – die Schnittstelle 3001 läge mitten in einem „ä“
        vorn_kuerzen(&mut t, 4000, 2000);
        assert_eq!(t, format!("{}x", "ä".repeat(999)));
        let mut kurz = String::from("bleibt");
        vorn_kuerzen(&mut kurz, 4000, 2000);
        assert_eq!(kurz, "bleibt");
    }

    #[test]
    fn argumente_ohne_shell_und_dateien() {
        let o = Ordner(PathBuf::from("/x/edgar"));
        let a = argumente(&o, None);
        let tools = &a[a.iter().position(|x| x == "--tools").unwrap() + 1];
        assert_eq!(tools, "WebSearch,WebFetch");
        let erlaubt = &a[a.iter().position(|x| x == "--allowedTools").unwrap() + 1];
        assert_eq!(erlaubt, "WebSearch,WebFetch,mcp__edgar__*");
        for verboten in ["Bash", "Edit", "Write", "Read", "bypassPermissions", "--dangerously-skip-permissions"] {
            assert!(!a.iter().any(|x| x.contains(verboten)), "{verboten}");
        }
        assert!(a.contains(&"--strict-mcp-config".to_string()));
        assert_eq!(a[a.iter().position(|x| x == "--model").unwrap() + 1], "opus");
        assert!(!a.contains(&"--resume".to_string()));
        let b = argumente(&o, Some("0b7e0a4e-1111-4222-8333-944455556666"));
        assert_eq!(&b[b.len() - 2..], ["--resume", "0b7e0a4e-1111-4222-8333-944455556666"]);
        // keine fremden Werte als Sitzung
        assert!(!argumente(&o, Some("--dangerously-skip-permissions")).contains(&"--resume".to_string()));
    }

    #[test]
    fn stream_json_lesen() {
        assert_eq!(zeile(r#"{"type":"system","subtype":"init","session_id":"abc"}"#), vec![Ereignis::Sitzung("abc".into())]);
        assert_eq!(
            zeile(r#"{"type":"stream_event","parent_tool_use_id":null,"event":{"type":"content_block_delta","delta":{"type":"text_delta","text":"Hal"}}}"#),
            vec![Ereignis::Text("Hal".into())]
        );
        // Unter-Agenten zählen nicht
        assert!(zeile(r#"{"type":"stream_event","parent_tool_use_id":"t1","event":{"type":"content_block_delta","delta":{"type":"text_delta","text":"x"}}}"#).is_empty());
        let e = zeile(r#"{"type":"assistant","parent_tool_use_id":null,"message":{"content":[{"type":"text","text":"Mach ich."},{"type":"tool_use","name":"mcp__edgar__zeigen","input":{"art":"todos"}}]}}"#);
        assert_eq!(e[0], Ereignis::Block("Mach ich.".into()));
        assert_eq!(e[1], Ereignis::Werkzeug { name: "mcp__edgar__zeigen".into(), eingabe: serde_json::json!({"art":"todos"}) });
        assert_eq!(
            zeile(r#"{"type":"result","subtype":"success","is_error":false,"result":"Fertig","session_id":"abc"}"#),
            vec![Ereignis::Ende { text: "Fertig".into(), fehler: false, sitzung: Some("abc".into()) }]
        );
        assert_eq!(
            zeile(r#"{"type":"result","subtype":"error_max_turns","is_error":true,"session_id":"abc"}"#),
            vec![Ereignis::Ende { text: "Abbruch (error_max_turns)".into(), fehler: true, sitzung: Some("abc".into()) }]
        );
        assert!(zeile("kein json").is_empty());
        assert!(zeile(r#"{"type":"user"}"#).is_empty());
    }

    #[test]
    fn mcp_konfig_ruft_sich_selbst() {
        let o = Ordner(PathBuf::from("/x/edgar"));
        let k = mcp_konfig(Path::new("/opt/agentendorf"), &o);
        assert_eq!(k["mcpServers"]["edgar"]["args"][0], "--edgar-mcp");
        assert_eq!(k["mcpServers"]["edgar"]["env"]["EDGAR_ORDNER"], "/x/edgar");
    }

    #[cfg(unix)]
    #[test]
    fn lauf_mit_nachgebautem_claude() {
        use std::os::unix::fs::PermissionsExt;
        let d = std::env::temp_dir().join(format!("edgar-kopf-{}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        let skript = d.join("claude");
        // gibt die Argumente und die Nachricht zurück, wie echte stream-json-Zeilen
        std::fs::write(
            &skript,
            "#!/bin/sh\nread n\necho '{\"type\":\"system\",\"subtype\":\"init\",\"session_id\":\"s1\"}'\n\
             echo \"{\\\"type\\\":\\\"result\\\",\\\"subtype\\\":\\\"success\\\",\\\"is_error\\\":false,\\\"result\\\":\\\"$n|$#\\\",\\\"session_id\\\":\\\"s1\\\"}\"\n",
        )
        .unwrap();
        std::fs::set_permissions(&skript, std::fs::Permissions::from_mode(0o755)).unwrap();
        let o = Ordner(d.join("edgar"));
        let griff: Griff = Arc::default();
        let mut gesehen = vec![];
        let ende = lauf(&skript, &o, None, "Hallo Edgar\n", &griff, &|| false, |e| gesehen.push(e)).unwrap();
        assert_eq!(gesehen[0], Ereignis::Sitzung("s1".into()));
        let Ereignis::Ende { text, fehler, .. } = ende else { panic!() };
        assert!(!fehler);
        assert_eq!(text, format!("Hallo Edgar|{}", argumente(&o, None).len()));
        // ohne Antwort → verständlicher Fehler
        std::fs::write(&skript, "#!/bin/sh\necho 'Please run /login' >&2\nexit 1\n").unwrap();
        let f = lauf(&skript, &o, None, "x", &griff, &|| false, |_| {}).unwrap_err();
        assert!(f.contains("nicht angemeldet"), "{f}");
        let _ = std::fs::remove_dir_all(&d);
    }
}
