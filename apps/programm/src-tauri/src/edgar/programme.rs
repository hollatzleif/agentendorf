//! E298: Programme und Spiele, die Edgar starten darf – nur aus dieser Liste, die der Code selbst zusammensucht
//! (Startmenü-Verknüpfungen, Steam, Epic, Mac-Apps, Linux-.desktop). Edgar nennt eine `id` aus der Liste; ein freier
//! Pfad oder Befehl wird nie ausgeführt.
use serde::Serialize;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Programm {
    pub id: String,
    pub name: String,
    /// startmenue | steam | epic | app | desktop
    pub art: &'static str,
    #[serde(skip)]
    pub ziel: Ziel,
}

#[derive(Debug, Clone, PartialEq, Default)]
pub enum Ziel {
    #[default]
    Nichts,
    /// Verknüpfung oder App-Bundle
    Datei(PathBuf),
    /// steam://… oder com.epicgames.launcher://…
    Adresse(String),
}

fn umgebung(k: &str) -> Option<PathBuf> {
    std::env::var_os(k).filter(|v| !v.is_empty()).map(PathBuf::from)
}

fn heim() -> Option<PathBuf> {
    umgebung("HOME").or_else(|| umgebung("USERPROFILE"))
}

/// Dateien mit einer der Endungen, rekursiv bis `tiefe`
fn dateien(wurzel: &Path, endungen: &[&str], tiefe: usize, aus: &mut Vec<PathBuf>) {
    let Ok(rd) = std::fs::read_dir(wurzel) else { return };
    for e in rd.flatten() {
        let p = e.path();
        let Ok(t) = e.file_type() else { continue };
        if t.is_symlink() {
            continue;
        }
        if t.is_dir() && tiefe > 0 {
            dateien(&p, endungen, tiefe - 1, aus);
        } else if t.is_file() && p.extension().and_then(|x| x.to_str()).is_some_and(|x| endungen.iter().any(|e| x.eq_ignore_ascii_case(e))) {
            aus.push(p);
        }
    }
}

/// Startmenü (Windows): .lnk/.url unter den Programm-Ordnern; Deinstallations- und Hilfe-Verknüpfungen weg
pub fn startmenue(wurzeln: &[PathBuf]) -> Vec<Programm> {
    let mut v = Vec::new();
    for (i, w) in wurzeln.iter().enumerate() {
        let mut d = Vec::new();
        dateien(w, &["lnk", "url"], 4, &mut d);
        for p in d {
            let Some(name) = p.file_stem().and_then(|s| s.to_str()).map(str::to_string) else { continue };
            let klein = name.to_lowercase();
            if ["uninstall", "deinstall", "entfernen", "readme", "hilfe", "help", "website", "manual", "handbuch"].iter().any(|w| klein.contains(w)) {
                continue;
            }
            let rel = p.strip_prefix(w).unwrap_or(&p).to_string_lossy().replace('\\', "/");
            v.push(Programm { id: format!("start{i}:{rel}"), name, art: "startmenue", ziel: Ziel::Datei(p) });
        }
    }
    v
}

/// Wert einer Zeile `"schluessel"   "wert"` (Valve-KeyValues, wie in libraryfolders.vdf/appmanifest_*.acf)
fn vdf_wert(zeile: &str, schluessel: &str) -> Option<String> {
    let t = zeile.trim();
    let rest = t.strip_prefix(&format!("\"{schluessel}\""))?.trim();
    let innen = rest.strip_prefix('"')?.strip_suffix('"')?;
    Some(innen.replace("\\\\", "\\"))
}

/// Steam: Bibliotheken aus libraryfolders.vdf, Spiele aus appmanifest_*.acf → steam://rungameid/<appid>
pub fn steam(steam_ordner: &[PathBuf]) -> Vec<Programm> {
    let mut bibliotheken: Vec<PathBuf> = Vec::new();
    for s in steam_ordner {
        if !s.is_dir() {
            continue;
        }
        bibliotheken.push(s.clone());
        if let Ok(t) = std::fs::read_to_string(s.join("steamapps").join("libraryfolders.vdf")) {
            bibliotheken.extend(t.lines().filter_map(|z| vdf_wert(z, "path")).map(PathBuf::from));
        }
    }
    let mut v: Vec<Programm> = Vec::new();
    for b in bibliotheken {
        let mut d = Vec::new();
        dateien(&b.join("steamapps"), &["acf"], 0, &mut d);
        for p in d {
            let Ok(t) = std::fs::read_to_string(&p) else { continue };
            let id = t.lines().find_map(|z| vdf_wert(z, "appid"));
            let name = t.lines().find_map(|z| vdf_wert(z, "name"));
            let (Some(id), Some(name)) = (id, name) else { continue };
            let klein = name.to_lowercase();
            if !id.chars().all(|c| c.is_ascii_digit()) || id.is_empty() || id.len() > 10 || ["redistributable", "proton", "steam linux runtime", "steamworks"].iter().any(|w| klein.contains(w)) {
                continue;
            }
            if v.iter().any(|x| x.id == format!("steam:{id}")) {
                continue;
            }
            v.push(Programm { id: format!("steam:{id}"), name, art: "steam", ziel: Ziel::Adresse(format!("steam://rungameid/{id}")) });
        }
    }
    v
}

fn epic_teil_ok(s: &str) -> bool {
    !s.is_empty() && s.len() <= 80 && s.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-' || c == '.')
}

/// Epic: Manifeste *.item (JSON) → com.epicgames.launcher://apps/<ns>%3A<item>%3A<app>?action=launch&silent=true
pub fn epic(manifest_ordner: &[PathBuf]) -> Vec<Programm> {
    let mut v = Vec::new();
    for m in manifest_ordner {
        let mut d = Vec::new();
        dateien(m, &["item"], 0, &mut d);
        for p in d {
            let Some(j) = std::fs::read_to_string(&p).ok().and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok()) else { continue };
            let s = |k: &str| j[k].as_str().unwrap_or_default().to_string();
            let (name, ns, item, app) = (s("DisplayName"), s("CatalogNamespace"), s("CatalogItemId"), s("AppName"));
            if name.is_empty() || !epic_teil_ok(&ns) || !epic_teil_ok(&item) || !epic_teil_ok(&app) {
                continue;
            }
            v.push(Programm {
                id: format!("epic:{app}"),
                name,
                art: "epic",
                ziel: Ziel::Adresse(format!("com.epicgames.launcher://apps/{ns}%3A{item}%3A{app}?action=launch&silent=true")),
            });
        }
    }
    v
}

/// Mac: *.app in den Programme-Ordnern
pub fn mac_apps(ordner: &[PathBuf]) -> Vec<Programm> {
    let mut v = Vec::new();
    for (i, o) in ordner.iter().enumerate() {
        let Ok(rd) = std::fs::read_dir(o) else { continue };
        for e in rd.flatten() {
            let p = e.path();
            if p.extension().and_then(|x| x.to_str()) == Some("app") {
                if let Some(n) = p.file_stem().and_then(|s| s.to_str()) {
                    v.push(Programm { id: format!("app{i}:{n}"), name: n.into(), art: "app", ziel: Ziel::Datei(p.clone()) });
                }
            }
        }
    }
    v
}

/// Linux: .desktop-Dateien (Name aus [Desktop Entry], ohne NoDisplay/Hidden)
pub fn desktop(ordner: &[PathBuf]) -> Vec<Programm> {
    let mut v: Vec<Programm> = Vec::new();
    for o in ordner {
        let mut d = Vec::new();
        dateien(o, &["desktop"], 1, &mut d);
        for p in d {
            let Ok(t) = std::fs::read_to_string(&p) else { continue };
            let mut im_eintrag = false;
            let (mut name, mut weg) = (None, false);
            for z in t.lines() {
                let z = z.trim();
                if z.starts_with('[') {
                    im_eintrag = z == "[Desktop Entry]";
                    continue;
                }
                if !im_eintrag {
                    continue;
                }
                if let Some(n) = z.strip_prefix("Name=") {
                    name.get_or_insert(n.to_string());
                }
                if z == "NoDisplay=true" || z == "Hidden=true" || z == "Type=Link" || z == "Type=Directory" {
                    weg = true;
                }
            }
            let (Some(name), false) = (name, weg) else { continue };
            let Some(stamm) = p.file_stem().and_then(|s| s.to_str()) else { continue };
            if v.iter().any(|x| x.id == format!("desktop:{stamm}")) {
                continue;
            }
            v.push(Programm { id: format!("desktop:{stamm}"), name, art: "desktop", ziel: Ziel::Datei(p.clone()) });
        }
    }
    v
}

/// alles, was auf diesem Rechner zu finden ist (Spiele zuerst)
pub fn alle() -> Vec<Programm> {
    let h = heim();
    let mut v = Vec::new();
    if cfg!(windows) {
        let pf86 = umgebung("ProgramFiles(x86)").unwrap_or_else(|| PathBuf::from(r"C:\Program Files (x86)"));
        let pf = umgebung("ProgramFiles").unwrap_or_else(|| PathBuf::from(r"C:\Program Files"));
        v.extend(steam(&[pf86.join("Steam"), pf.join("Steam")]));
        let pd = umgebung("ProgramData").unwrap_or_else(|| PathBuf::from(r"C:\ProgramData"));
        v.extend(epic(&[pd.join(r"Epic\EpicLauncher\Data\Manifests")]));
        let mut wurzeln = vec![pd.join(r"Microsoft\Windows\Start Menu\Programs")];
        if let Some(a) = umgebung("APPDATA") {
            wurzeln.push(a.join(r"Microsoft\Windows\Start Menu\Programs"));
        }
        v.extend(startmenue(&wurzeln));
    } else if cfg!(target_os = "macos") {
        if let Some(h) = &h {
            let s = h.join("Library/Application Support");
            v.extend(steam(&[s.join("Steam")]));
            v.extend(epic(&[s.join("Epic/EpicGamesLauncher/Data/Manifests")]));
        }
        let mut o = vec![PathBuf::from("/Applications"), PathBuf::from("/System/Applications")];
        if let Some(h) = &h {
            o.push(h.join("Applications"));
        }
        v.extend(mac_apps(&o));
    } else if let Some(h) = &h {
        v.extend(steam(&[h.join(".local/share/Steam"), h.join(".steam/steam")]));
        v.extend(desktop(&[PathBuf::from("/usr/share/applications"), h.join(".local/share/applications")]));
    }
    v
}

/// starten – nur, was in der Liste steht
pub fn starten(p: &Programm) -> Result<(), String> {
    use std::process::{Command, Stdio};
    let mut c = match (&p.ziel, std::env::consts::OS) {
        (Ziel::Nichts, _) => return Err("Nichts zu starten.".into()),
        (Ziel::Datei(d), "windows") => {
            let mut c = Command::new("explorer.exe");
            c.arg(d);
            c
        }
        (Ziel::Adresse(a), "windows") => {
            if a.contains('"') {
                return Err("Diese Adresse starte ich nicht.".into());
            }
            let mut c = Command::new("explorer.exe");
            // explorer liest „=“ und „,“ als Trenner seiner eigenen Schalter: Eine Adresse wie „…?action=launch&silent=true“
            // (Epic) muss in Anführungszeichen stehen – Rust setzt sie nur bei Leerzeichen.
            #[cfg(windows)]
            {
                use std::os::windows::process::CommandExt;
                c.raw_arg(format!("\"{a}\""));
            }
            #[cfg(not(windows))]
            c.arg(a);
            c
        }
        (Ziel::Datei(d), "macos") => {
            let mut c = Command::new("open");
            c.arg("-a").arg(d);
            c
        }
        (Ziel::Adresse(a), "macos") => {
            let mut c = Command::new("open");
            c.arg(a);
            c
        }
        (Ziel::Datei(d), _) => {
            let mut c = Command::new("gio");
            c.arg("launch").arg(d);
            c
        }
        (Ziel::Adresse(a), _) => {
            let mut c = Command::new("xdg-open");
            c.arg(a);
            c
        }
    };
    c.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
    c.spawn().map(|_| ()).map_err(|e| format!("Starten ging nicht: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tmp(n: &str) -> PathBuf {
        let p = std::env::temp_dir().join(format!("edgar-prog-{n}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&p);
        std::fs::create_dir_all(&p).unwrap();
        p
    }

    #[test]
    fn steam_und_epic() {
        let s = tmp("steam");
        let bib = tmp("bib");
        std::fs::create_dir_all(s.join("steamapps")).unwrap();
        std::fs::create_dir_all(bib.join("steamapps")).unwrap();
        let pfad = bib.to_string_lossy().replace('\\', "\\\\");
        std::fs::write(s.join("steamapps/libraryfolders.vdf"), format!("\"libraryfolders\"\n{{\n\t\"0\"\n\t{{\n\t\t\"path\"\t\t\"{pfad}\"\n\t}}\n}}\n")).unwrap();
        std::fs::write(s.join("steamapps/appmanifest_570.acf"), "\"AppState\"\n{\n\t\"appid\"\t\t\"570\"\n\t\"name\"\t\t\"Dota 2\"\n}\n").unwrap();
        std::fs::write(bib.join("steamapps/appmanifest_228980.acf"), "\"AppState\"\n{\n\t\"appid\"\t\t\"228980\"\n\t\"name\"\t\t\"Steamworks Common Redistributables\"\n}\n").unwrap();
        std::fs::write(bib.join("steamapps/appmanifest_1.acf"), "\"AppState\"\n{\n\t\"appid\"\t\t\"1; rm\"\n\t\"name\"\t\t\"Böse\"\n}\n").unwrap();
        std::fs::write(bib.join("steamapps/appmanifest_1086940.acf"), "\"AppState\"\n{\n\t\"appid\"\t\t\"1086940\"\n\t\"name\"\t\t\"Baldur's Gate 3\"\n}\n").unwrap();
        let mut v = steam(&[s.clone(), PathBuf::from("/gibt/es/nicht")]);
        v.sort_by(|a, b| a.id.cmp(&b.id));
        assert_eq!(v.iter().map(|p| p.name.as_str()).collect::<Vec<_>>(), ["Baldur's Gate 3", "Dota 2"]);
        assert_eq!(v[1].ziel, Ziel::Adresse("steam://rungameid/570".into()));

        let e = tmp("epic");
        std::fs::write(e.join("a.item"), r#"{"DisplayName":"Fortnite","CatalogNamespace":"fn","CatalogItemId":"4fe75bbc5a674f4f9b356b5c90567da5","AppName":"Fortnite"}"#).unwrap();
        std::fs::write(e.join("b.item"), r#"{"DisplayName":"Böse","CatalogNamespace":"a&b","CatalogItemId":"x","AppName":"y"}"#).unwrap();
        let v = epic(std::slice::from_ref(&e));
        assert_eq!(v.len(), 1);
        assert_eq!(v[0].ziel, Ziel::Adresse("com.epicgames.launcher://apps/fn%3A4fe75bbc5a674f4f9b356b5c90567da5%3AFortnite?action=launch&silent=true".into()));
        for p in [s, bib, e] {
            let _ = std::fs::remove_dir_all(p);
        }
    }

    #[test]
    fn startmenue_und_desktop() {
        let w = tmp("start");
        std::fs::create_dir_all(w.join("Spiele/Tools")).unwrap();
        std::fs::write(w.join("Spiele/Minecraft Launcher.lnk"), b"x").unwrap();
        std::fs::write(w.join("Spiele/Tools/Uninstall Minecraft.lnk"), b"x").unwrap();
        std::fs::write(w.join("notiz.txt"), b"x").unwrap();
        let v = startmenue(std::slice::from_ref(&w));
        assert_eq!(v.len(), 1);
        assert_eq!(v[0].id, "start0:Spiele/Minecraft Launcher.lnk");
        assert_eq!(v[0].name, "Minecraft Launcher");

        let d = tmp("desktop");
        std::fs::write(d.join("firefox.desktop"), "[Desktop Entry]\nName=Firefox\nExec=firefox %u\n[Desktop Action new]\nName=Neues Fenster\n").unwrap();
        std::fs::write(d.join("versteckt.desktop"), "[Desktop Entry]\nName=Versteckt\nNoDisplay=true\n").unwrap();
        let v = desktop(std::slice::from_ref(&d));
        assert_eq!(v.len(), 1);
        assert_eq!((v[0].id.as_str(), v[0].name.as_str()), ("desktop:firefox", "Firefox"));
        let _ = std::fs::remove_dir_all(w);
        let _ = std::fs::remove_dir_all(d);
    }
}
