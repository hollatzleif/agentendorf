//! E309: Agentendorf und Edgar sind zwei Programme aus derselben Quelle (gleiche Crate, zweite Konfiguration
//! tauri.edgar.conf.json). Jedes legt beim Start seinen eigenen Pfad in seinen Konfigurationsordner (`programm.txt`), damit
//! das andere es starten kann („Edgar öffnen“ im Dorf, „Dorf öffnen“ bei Edgar). Gestartet wird nur diese eine Datei, ohne
//! Argumente – die Seite vom Dorf-Server kann nichts anderes damit auslösen.
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

pub const DORF: &str = "app.agentendorf.dorf";
pub const EDGAR: &str = "app.agentendorf.edgar";

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Modus {
    Dorf,
    Edgar,
}

/// Welches Programm läuft? (Kennung aus der Konfiguration – nur Edgars Konfiguration hat app.agentendorf.edgar)
pub fn modus(kennung: &str) -> Modus {
    if kennung == EDGAR {
        Modus::Edgar
    } else {
        Modus::Dorf
    }
}

pub fn von(app: &AppHandle) -> Modus {
    app.try_state::<Modus>().map(|m| *m).unwrap_or(Modus::Dorf)
}

/// Konfigurationsordner eines Programms (Geschwister des eigenen: …/app.agentendorf.dorf ↔ …/app.agentendorf.edgar)
pub fn ordner_von(app: &AppHandle, kennung: &str) -> Option<PathBuf> {
    let eigen = app.path().app_config_dir().ok()?;
    Some(eigen.parent()?.join(kennung))
}

pub fn pfad_merken(app: &AppHandle) {
    let (Ok(d), Ok(exe)) = (app.path().app_config_dir(), std::env::current_exe()) else { return };
    let _ = std::fs::create_dir_all(&d);
    let _ = std::fs::write(d.join("programm.txt"), exe.to_string_lossy().as_bytes());
}

/// Wo könnte das andere Programm liegen? Zuerst der gemerkte Pfad, dann die Orte des Installers.
pub fn kandidaten(gemerkt: Option<&str>, kennung: &str, lokal: Option<&Path>) -> Vec<PathBuf> {
    let mut v: Vec<PathBuf> = Vec::new();
    if let Some(g) = gemerkt.map(str::trim).filter(|g| !g.is_empty() && !g.contains('\n')) {
        v.push(PathBuf::from(g));
    }
    let name = if kennung == EDGAR { "Edgar" } else { "Agentendorf" };
    if let Some(l) = lokal {
        // NSIS (currentUser) installiert nach %LOCALAPPDATA%\<Produkt>; ältere Vorlagen nach …\Programs\<Produkt>
        v.push(l.join(name).join(format!("{name}.exe")));
        v.push(l.join("Programs").join(name).join(format!("{name}.exe")));
    }
    if cfg!(target_os = "macos") {
        v.push(PathBuf::from(format!("/Applications/{name}.app/Contents/MacOS/{name}")));
    }
    v
}

/// Das andere Programm starten (läuft es schon, holt es sein eigenes Fenster nach vorn – Single-Instance)
pub fn starten(app: &AppHandle, kennung: &str) -> Result<String, String> {
    let gemerkt = ordner_von(app, kennung).and_then(|d| std::fs::read_to_string(d.join("programm.txt")).ok());
    let lokal = std::env::var_os("LOCALAPPDATA").map(PathBuf::from);
    let ziel = kandidaten(gemerkt.as_deref(), kennung, lokal.as_deref())
        .into_iter()
        .find(|p| p.is_file())
        .ok_or_else(|| if kennung == EDGAR { "Edgar ist auf diesem Rechner noch nicht installiert – Einstellungen → Edgar & Geräte.".to_string() } else { "Das Agentendorf-Programm ist auf diesem Rechner nicht installiert.".to_string() })?;
    let mut c = std::process::Command::new(&ziel);
    c.stdin(std::process::Stdio::null()).stdout(std::process::Stdio::null()).stderr(std::process::Stdio::null());
    c.spawn().map_err(|e| format!("Konnte {} nicht starten: {e}", ziel.display()))?;
    Ok(ziel.to_string_lossy().into_owned())
}

/// Einmal beim ersten Start von Edgar: seine Daten aus dem Agentendorf-Programm übernehmen (Kopie – das alte Programm
/// lief vielleicht noch, und eine halbe Verschiebung wäre schlimmer als eine doppelte Kopie)
pub fn daten_uebernehmen(alt: &Path, neu: &Path) -> std::io::Result<bool> {
    if neu.exists() || !alt.is_dir() {
        return Ok(false);
    }
    let tmp = neu.with_extension("uebernahme");
    let _ = std::fs::remove_dir_all(&tmp);
    kopieren(alt, &tmp)?;
    std::fs::rename(&tmp, neu)?;
    Ok(true)
}

fn kopieren(von: &Path, nach: &Path) -> std::io::Result<()> {
    std::fs::create_dir_all(nach)?;
    for e in std::fs::read_dir(von)? {
        let e = e?;
        let t = e.file_type()?;
        if t.is_symlink() {
            continue;
        }
        let ziel = nach.join(e.file_name());
        if t.is_dir() {
            kopieren(&e.path(), &ziel)?;
        } else {
            std::fs::copy(e.path(), ziel)?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn modus_nur_ueber_die_kennung() {
        assert_eq!(modus(EDGAR), Modus::Edgar);
        assert_eq!(modus(DORF), Modus::Dorf);
        assert_eq!(modus("app.agentendorf.edgar2"), Modus::Dorf);
    }

    #[test]
    fn kandidaten_gemerkt_zuerst() {
        let k = kandidaten(Some("C:\\x\\Edgar.exe\n"), EDGAR, Some(Path::new("/lokal")));
        assert_eq!(k[0], PathBuf::from("C:\\x\\Edgar.exe"));
        assert!(k.iter().any(|p| p.ends_with("Edgar/Edgar.exe")));
        // mehrzeiliger Unsinn wird nicht gestartet
        let k = kandidaten(Some("a\nb"), EDGAR, None);
        assert!(k.iter().all(|p| p.to_string_lossy() != "a\nb"));
        assert!(kandidaten(None, DORF, Some(Path::new("/l"))).iter().any(|p| p.ends_with("Agentendorf/Agentendorf.exe")));
    }

    #[test]
    fn daten_werden_einmal_kopiert() {
        let d = std::env::temp_dir().join(format!("geschwister-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        let alt = d.join("dorf/edgar");
        std::fs::create_dir_all(alt.join("protokoll")).unwrap();
        std::fs::write(alt.join("konto.json"), "{}").unwrap();
        std::fs::write(alt.join("protokoll/1.jpg"), "x").unwrap();
        let neu = d.join("edgar/edgar");
        assert!(daten_uebernehmen(&alt, &neu).unwrap());
        assert_eq!(std::fs::read_to_string(neu.join("protokoll/1.jpg")).unwrap(), "x");
        assert!(alt.join("konto.json").exists());
        std::fs::write(neu.join("konto.json"), "neu").unwrap();
        assert!(!daten_uebernehmen(&alt, &neu).unwrap());
        assert_eq!(std::fs::read_to_string(neu.join("konto.json")).unwrap(), "neu");
        let _ = std::fs::remove_dir_all(&d);
    }
}
