//! E315 Der Kreis: Markiertes rein, Ergebnis raus.
//!
//! `holen` – Leifs Kürzel „Edgar holen“: Das Programm merkt sich das Fenster, in dem Leif gerade arbeitet, drückt dort
//! EINMAL „Kopieren“, nimmt den Text als Chip mit und legt Leifs Zwischenablage wieder zurück. Geht das nicht (nichts
//! markiert, gesperrtes Fenster, Terminal …), bleibt es beim Stand von E311: mitgegeben wird, was schon kopiert war.
//! `einfuegen` – Leifs Tipp auf „Einfügen“ an einem Block in Edgars Antwort: das gemerkte Fenster nach vorn, der Text
//! in die Zwischenablage, EINMAL „Einfügen“.
//!
//! Regeln (wie in E311: Die Zwischenablage gehört Leif):
//! - Beides ist NIE ein Werkzeug für Edgar. Gelesen und geschrieben wird nur auf Leifs Taste bzw. Tipp – ein Text,
//!   den Edgar aus einer fremden Quelle hat, kann ihn also nicht dazu bringen, etwas zu kopieren oder einzufügen.
//! - Nie in einem Fenster von der Sperrliste und nie in einem Terminal: Dort heißt Strg+C „abbrechen“, und
//!   Eingefügtes würde ausgeführt. Terminals erkennt das Programm an Name, Titel UND (unter Windows) an der
//!   Fensterklasse – ein Konsolenfenster trägt den Titel des Programms, das gerade darin läuft.
//! - Programme mit eingebautem Terminal (VS Code …) und Fernsteuerungen bekommen kein „Kopieren“ gedrückt (das
//!   Programm sieht nicht, ob der Fokus gerade im Terminal liegt), und eingefügt wird dort nur EINE Zeile: Mehrere
//!   Zeilen liefen in einer Shell sofort los.
//! - Trägt die Zwischenablage die Marke „nicht mitlesen“ (so legen Passwortmanager Kennwörter hinein), fasst das
//!   Kürzel sie nicht an – auch nicht für den Chip.
//! - Holen und Einfügen laufen nie gleichzeitig (`sperre`), und unmittelbar vor jedem Tastendruck fragt das
//!   Programm noch einmal, welches Fenster vorn ist.
//! - 60 s nach einem Not-Aus drückt das Programm nichts.
//! - Titel und Programmname sind fremder Text: Nach außen gehen sie gekürzt, fürs Modell nur in einer Hülle (mod.rs).
//! - Im Protokoll steht, DASS geholt/eingefügt wurde und wie viele Zeichen – nie der Text.
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::sync::Mutex;
use std::time::Duration;

use super::griffe::{self, programm_name, FensterTat};
use super::haende::{self, eigene_sperrliste, gesperrt, Fenster, Pc, Taste};
use super::konfig::{self, Ordner};

/// mehr fügt ein Tipp nicht ein
pub const MAX_EINFUEGEN: usize = 20_000;
/// so lange wartet das Kürzel darauf, dass Leif dessen Tasten loslässt (sonst käme Strg+Umschalt+Alt+C an)
const LOSLASSEN_MS: u64 = 1500;
/// so lange hat das Programm vorn Zeit, das Markierte in die Zwischenablage zu legen
const KOPIEREN_MS: u64 = 450;
/// so lange hat ein Fenster Zeit, nach vorn zu kommen
const VORN_MS: u64 = 1200;
const SCHRITT: Duration = Duration::from_millis(15);

/// Fehlertext, wenn das gemerkte Fenster nicht mehr da ist (mod.rs vergisst es dann)
pub const FENSTER_WEG: &str = "Das Fenster von vorhin gibt es nicht mehr – hol Edgar noch einmal aus dem Fenster, in das der Text soll.";

/// Terminals, die nicht schon in der Sperrliste stehen (dort: PowerShell, Eingabeaufforderung, „Terminal“, Konsole).
/// Als ganzes Wort in Programmname oder Titel.
const TERMINALS: &[&str] = &[
    "console window host", "windows command processor", "windows-befehlsprozessor", "befehlsprozessor", "windows subsystem for linux", "mintty", "putty", "superputty",
    "alacritty", "wezterm", "xterm", "iterm", "iterm2", "conemu", "cmder", "telnet", "tmux", "git bash", "mingw64", "mingw32", "msys", "msys2", "wsl",
    "mobaxterm", "termius", "openssh",
];
/// dasselbe, aber nur im Programmnamen (als Wort im Titel wären sie zu häufig)
const TERMINALS_APP: &[&str] = &["hyper", "warp", "kitty", "tabby", "cmd", "bash", "zsh", "fish", "ssh"];
/// Fensterklassen von Terminals (Windows, klein): Ein Konsolenfenster heißt wie das Programm, das gerade darin läuft
/// („pnpm dev“, „leif@pc: ~“) – am Namen ist es dann nicht zu erkennen.
const TERMINAL_KLASSEN: &[&str] = &["consolewindowclass", "cascadia_hosting_window_class", "pseudoconsolewindow", "mintty", "putty", "kitty", "virtualconsoleclass", "org.wezfurlong.wezterm"];
/// Programme mit eingebautem Terminal und Fernsteuerungen – im Programmnamen oder am ENDE des Titels (dort steht der
/// Name des Programms; weiter vorn stünde er auch bei einer Webseite ÜBER das Programm)
const KEIN_KOPIEREN: &[&str] = &[
    "visual studio code", "visual studio", "vscodium", "intellij idea", "pycharm", "webstorm", "android studio", "rustrover", "matlab", "thonny", "spyder",
    "remote desktop", "remotedesktop", "remotedesktopverbindung", "virtualbox", "vmware", "anydesk", "teamviewer", "parsec", "rustdesk", "hyper-v", "vnc", "citrix",
];
/// Terminals und Editoren, die in einem Browser-Reiter laufen (soweit ihr Titel sie verrät) – irgendwo im Titel
/// Seit E315 steht Leifs Dorf nicht mehr auf der Sperrliste – im Codehaus liegt aber ein Terminal: dort kein Strg+C
/// (bräche einen laufenden Befehl ab) und nur eine Zeile ohne Enter
const KEIN_KOPIEREN_TITEL: &[&str] = &["openvscode", "code-server", "jupyterlab", "cloud shell", "cloudshell", "ttyd", "wetty", "proxmox", "idle shell", "agentendorf"];
/// dasselbe, aber nur im Programmnamen (als Wort im Titel wären sie zu häufig)
const KEIN_KOPIEREN_APP: &[&str] = &["agentendorf", "cursor", "windsurf", "zed", "rider", "goland", "clion", "phpstorm", "rubymine", "datagrip", "gvim", "emacs", "mstsc", "vmconnect", "windows app"];

/// steht `wort` als ganzes Wort in `text`? (beide klein) – „wsl“ soll nicht auf „Newsletter“ passen
pub(super) fn als_wort(text: &str, wort: &str) -> bool {
    let mut ab = 0;
    while let Some(i) = text[ab..].find(wort) {
        let (a, e) = (ab + i, ab + i + wort.len());
        let frei = |c: Option<char>| c.is_none_or(|c| !c.is_alphanumeric());
        if frei(text[..a].chars().next_back()) && frei(text[e..].chars().next()) {
            return true;
        }
        ab = e;
    }
    false
}

pub(super) fn ist_terminal(pc: &mut dyn Pc, w: &Fenster) -> bool {
    let (t, a) = (w.titel.to_lowercase(), w.app.to_lowercase());
    if TERMINALS.iter().any(|x| als_wort(&t, x) || als_wort(&a, x)) || TERMINALS_APP.iter().any(|x| als_wort(&a, x)) {
        return true;
    }
    pc.fenster_klasse(w).is_some_and(|k| TERMINAL_KLASSEN.contains(&k.trim().to_lowercase().as_str()))
}

/// steht `wort` als ganzes Wort am Ende von `text`? (Satzzeichen und Leerraum dahinter zählen nicht)
fn am_ende(text: &str, wort: &str) -> bool {
    let t = text.trim_end_matches(|c: char| !c.is_alphanumeric());
    t.strip_suffix(wort).is_some_and(|davor| davor.chars().next_back().is_none_or(|c| !c.is_alphanumeric()))
}

/// hier drückt das Kürzel kein „Kopieren“, und eingefügt wird nur eine Zeile
pub(super) fn kein_kopieren(w: &Fenster) -> bool {
    let (t, a) = (w.titel.to_lowercase(), w.app.to_lowercase());
    KEIN_KOPIEREN.iter().any(|x| am_ende(&t, x) || als_wort(&a, x)) || KEIN_KOPIEREN_TITEL.iter().any(|x| als_wort(&t, x)) || KEIN_KOPIEREN_APP.iter().any(|x| als_wort(&a, x))
}

/// Leifs Schalter (Einstellungen → Am PC): Soll das Kürzel selbst „Kopieren“ drücken?
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
pub struct Einstellung {
    pub markiertes: bool,
}

impl Default for Einstellung {
    fn default() -> Self {
        Einstellung { markiertes: true }
    }
}

fn einstellung_pfad(o: &Ordner) -> std::path::PathBuf {
    o.0.join("kreis.json")
}

pub fn einstellung(o: &Ordner) -> Einstellung {
    konfig::lesen(&einstellung_pfad(o))
}

pub fn einstellung_setzen(o: &Ordner, markiertes: bool) -> Result<(), String> {
    konfig::schreiben(&einstellung_pfad(o), &Einstellung { markiertes })
}

// ───────────────────────── Zwischenablage ─────────────────────────

pub trait Ablage {
    /// Text in der Zwischenablage (None = leer oder kein Text)
    fn text(&mut self) -> Option<String>;
    fn setzen(&mut self, t: &str) -> Result<(), String>;
    /// zählt bei jeder Änderung hoch (Windows). None = gibt es hier nicht – dann zeigt nur ein anderer Text die Änderung
    fn folge(&mut self) -> Option<u64> {
        None
    }
    /// liegt etwas darin, das kein Text ist (Bild, Dateien)? Das ließe sich nicht zurücklegen.
    fn anderes(&mut self) -> bool {
        false
    }
    /// trägt der Inhalt die Marke „nicht mitlesen“ (Windows: so legen Passwortmanager Kennwörter hinein)? Dann fasst
    /// das Programm ihn nicht an – zurückgelegt verlöre er die Marke und stünde im Zwischenablage-Verlauf.
    fn geheim(&mut self) -> bool {
        false
    }
}

/// Holen und Einfügen nie gleichzeitig: Sonst hielte das Kürzel den Block, den „Einfügen“ gerade in die Zwischenablage
/// legt, für das Markierte – und legte Leifs alten Inhalt zurück, den „Einfügen“ dann einsetzte. Wer die Sperre hält,
/// liest das Ziel erst DANACH.
pub fn sperre() -> std::sync::MutexGuard<'static, ()> {
    static EINS: Mutex<()> = Mutex::new(());
    EINS.lock().unwrap_or_else(|e| e.into_inner())
}

/// die echte Zwischenablage. EIN Griff für das ganze Programm: Unter Linux gehört der Inhalt dem Programm, das ihn
/// hineingelegt hat – ließe man den Griff fallen, wäre das Zurückgelegte bzw. Einzufügende gleich wieder weg.
pub struct EchteAblage;

static GRIFF: Mutex<Option<arboard::Clipboard>> = Mutex::new(None);

fn mit_griff<T>(f: impl FnOnce(&mut arboard::Clipboard) -> Option<T>) -> Option<T> {
    let mut g = GRIFF.lock().unwrap_or_else(|e| e.into_inner());
    if g.is_none() {
        *g = arboard::Clipboard::new().ok();
    }
    f(g.as_mut()?)
}

impl Ablage for EchteAblage {
    fn text(&mut self) -> Option<String> {
        mit_griff(|c| c.get_text().ok()).filter(|t| !t.is_empty())
    }
    fn setzen(&mut self, t: &str) -> Result<(), String> {
        mit_griff(|c| Some(c.set_text(t.to_string()).map_err(|e| format!("Zwischenablage: {e}")))).unwrap_or_else(|| Err("Die Zwischenablage ist nicht erreichbar.".into()))
    }
    fn folge(&mut self) -> Option<u64> {
        #[cfg(windows)]
        {
            Some(super::win::ablage_folge())
        }
        #[cfg(not(windows))]
        {
            None
        }
    }
    fn anderes(&mut self) -> bool {
        #[cfg(windows)]
        {
            super::win::ablage_anderes()
        }
        #[cfg(not(windows))]
        {
            false
        }
    }
    fn geheim(&mut self) -> bool {
        #[cfg(windows)]
        {
            super::win::ablage_geheim()
        }
        #[cfg(not(windows))]
        {
            false
        }
    }
}

// ───────────────────────── Holen ─────────────────────────

/// das Fenster, aus dem Leif Edgar geholt hat – dorthin fügt „Einfügen“ ein
#[derive(Debug, Clone, PartialEq)]
pub struct Ziel {
    pub id: u32,
    /// Programmname, wie ihn das Fenstersystem nennt (zum Wiederfinden: Kennungen werden neu vergeben)
    pub app: String,
    pub titel: String,
}

impl Ziel {
    fn von(w: &Fenster) -> Self {
        Ziel { id: w.id, app: w.app.clone(), titel: w.titel.clone() }
    }

    /// kurzer Name fürs Fenster („In Word einfügen“) – fremder Text, die Seite zeigt ihn nur als Text
    pub fn programm(&self) -> String {
        let sauber = |t: &str| t.chars().filter(|c| !super::sofort::unsichtbar(*c)).take(40).collect::<String>().trim().to_string();
        // ohne Steuer- und Richtungszeichen: Der Name steht auf Leifs Knopf („In … einfügen“)
        let mut p = sauber(&programm_name(&self.app));
        // Apps aus dem Store laufen alle im selben Rahmenprogramm – dort sagt nur der Titel, welche es ist
        if matches!(p.to_lowercase().as_str(), "application frame host" | "applicationframehost") {
            // „Posteingang – Mail“ → „Mail“, „Rechner“ → „Rechner“
            let letzter = self.titel.rsplit(" – ").next().unwrap_or(&self.titel);
            p = sauber(letzter.rsplit(" - ").next().unwrap_or(letzter));
        }
        if p.is_empty() {
            "das Fenster".into()
        } else {
            p
        }
    }

    /// der Titel, wie er nach außen geht: ohne Steuer- und Richtungszeichen, gekürzt
    fn titel_kurz(titel: &str, n: usize) -> String {
        titel.chars().filter(|c| !super::sofort::unsichtbar(*c)).take(n).collect::<String>().trim().to_string()
    }

    pub fn anzeige(&self) -> Value {
        json!({ "programm": self.programm(), "titel": self.titel.chars().filter(|c| !super::sofort::unsichtbar(*c)).take(80).collect::<String>() })
    }
}

#[derive(Debug, Default, PartialEq)]
pub struct Geholt {
    /// Text für den Chip: das Markierte oder – Rückfall – was schon kopiert war
    pub text: Option<String>,
    /// true = das Programm hat es selbst aus dem Fenster geholt
    pub markiert: bool,
    pub ziel: Option<Ziel>,
    /// warum das Kürzel NICHT selbst kopiert hat, wenn Leif das erwarten durfte (steht am Chip). Nichts markiert ist
    /// kein Grund.
    pub hinweis: Option<String>,
}

const H_GEHEIM: &str = "Die Zwischenablage ist als vertraulich markiert – das Kürzel hat sie nicht angefasst.";
const H_ANDERES: &str = "In der Zwischenablage liegt ein Bild oder eine Datei – das Kürzel hat nichts kopiert.";
const H_NOTAUS: &str = "Gerade war Not-Aus – das Kürzel hat nichts kopiert.";
const H_TASTEN: &str = "Die Tasten des Kürzels waren noch gedrückt – nichts kopiert.";

fn kopier_tasten(einfuegen: bool) -> [Taste; 2] {
    let c = Taste::Zeichen(if einfuegen { 'v' } else { 'c' });
    if cfg!(target_os = "macos") {
        [Taste::Meta, c]
    } else {
        [Taste::Strg, c]
    }
}

/// darf das Programm in diesem Fenster überhaupt etwas drücken? Nie in Edgars eigenem, einem gesperrten oder einem Terminal
fn frei(pc: &mut dyn Pc, w: &Fenster, eigene: &[String]) -> bool {
    !haende::ist_rahmen(w) && !haende::ist_edgar(w) && gesperrt(&w.titel, &w.app, eigene).is_none() && !ist_terminal(pc, w)
}

/// das Fenster, in dem Leif gerade arbeitet – None bei Edgars eigenem, einem gesperrten oder einem Terminal
fn vorderes(pc: &mut dyn Pc, o: &Ordner) -> Option<Fenster> {
    let eigene = eigene_sperrliste(o);
    let w = pc.fenster().ok()?.into_iter().find(|w| w.vorn && !w.minimiert && !haende::ist_rahmen(w))?;
    if !frei(pc, &w, &eigene) {
        return None;
    }
    if w.titel.trim().is_empty() && w.app.trim().is_empty() {
        return None;
    }
    Some(w)
}

/// bis Leif die Tasten seines Kürzels losgelassen hat (false = er hält sie noch)
fn losgelassen(pc: &mut dyn Pc) -> bool {
    let mut gewartet = 0;
    while !pc.umschalter_los() {
        if gewartet >= LOSLASSEN_MS {
            return false;
        }
        pc.pause(SCHRITT);
        gewartet += SCHRITT.as_millis() as u64;
    }
    true
}

/// Leifs Kürzel: Fenster merken und – wenn es geht – das Markierte holen. Scheitert nie: Im Zweifel kommt zurück,
/// was schon in der Zwischenablage lag (wie seit E311). Der Aufrufer hält `sperre()`.
pub fn holen(pc: &mut dyn Pc, ab: &mut dyn Ablage, o: &Ordner) -> Geholt {
    // ein Kennwort in der Zwischenablage (Marke „nicht mitlesen“): weder lesen noch drücken
    if ab.geheim() {
        return Geholt { text: None, markiert: false, ziel: vorderes(pc, o).as_ref().map(Ziel::von), hinweis: Some(H_GEHEIM.into()) };
    }
    let Some(w) = vorderes(pc, o) else {
        return Geholt { text: ab.text(), markiert: false, ziel: None, hinweis: None };
    };
    let ziel = Some(Ziel::von(&w));
    let ohne = |ab: &mut dyn Ablage, hinweis: Option<String>| Geholt { text: ab.text(), markiert: false, ziel: ziel.clone(), hinweis };
    if !einstellung(o).markiertes {
        return ohne(ab, None);
    }
    if kein_kopieren(&w) {
        return ohne(ab, Some(format!("In {} kopiert das Kürzel nicht selbst – dabei ist, was schon kopiert war.", Ziel::von(&w).programm())));
    }
    if griffe::notaus_ruhe(o).is_err() {
        return ohne(ab, Some(H_NOTAUS.into()));
    }
    if ab.anderes() {
        return ohne(ab, Some(H_ANDERES.into()));
    }
    // Leif hält die Tasten des Kürzels noch: erst loslassen lassen
    if cfg!(not(windows)) {
        pc.pause(Duration::from_millis(250));
    }
    if !losgelassen(pc) {
        return ohne(ab, Some(H_TASTEN.into()));
    }
    // inzwischen ein anderes Fenster vorn (Leif hat geklickt), ein anderer Reiter, Not-Aus? Dann dort nichts drücken
    let Some(x) = pc.fenster().ok().and_then(|f| f.into_iter().find(|x| x.id == w.id && x.vorn)) else {
        return ohne(ab, None);
    };
    if x.app != w.app || !frei(pc, &x, &eigene_sperrliste(o)) || kein_kopieren(&x) || griffe::notaus_ruhe(o).is_err() || ab.geheim() || ab.anderes() {
        return ohne(ab, None);
    }
    let alt = ab.text();
    let folge = ab.folge();
    // unmittelbar vor dem Tastendruck: Die Fensterliste oben braucht ihre Zeit – ist es wirklich noch dieses Fenster?
    if pc.vorderstes().is_some_and(|v| v != w.id) || pc.tasten(&kopier_tasten(false)).is_err() {
        return Geholt { text: alt, markiert: false, ziel, hinweis: None };
    }
    let (mut neu, mut geaendert) = (None, false);
    for _ in 0..(KOPIEREN_MS / SCHRITT.as_millis() as u64) {
        pc.pause(SCHRITT);
        match (folge, ab.folge()) {
            (Some(a), Some(b)) => {
                if a != b {
                    geaendert = true;
                    // das Programm füllt die Zwischenablage manchmal in mehreren Schritten – bis Text da ist
                    if let Some(t) = ab.text() {
                        neu = Some(t);
                        break;
                    }
                }
            }
            _ => {
                if let Some(t) = ab.text().filter(|t| alt.as_deref() != Some(t.as_str())) {
                    geaendert = true;
                    neu = Some(t);
                    break;
                }
            }
        }
    }
    match neu.filter(|t| !t.trim().is_empty()) {
        Some(t) => {
            // Leifs Zwischenablage wieder so, wie sie war. Geht das nicht, sagt es der Chip.
            let zurueck = match alt.as_deref().filter(|a| *a != t) {
                Some(a) => ab.setzen(a).is_ok(),
                None => true,
            };
            haende::protokollieren(o, "holen", &format!("{} – Markiertes mitgenommen ({} Zeichen)", Ziel::von(&w).programm(), t.chars().count()), None);
            let hinweis = (!zurueck).then(|| "Deine Zwischenablage ließ sich nicht zurücklegen – dort liegt jetzt das Markierte.".to_string());
            Geholt { text: Some(t), markiert: true, ziel, hinweis }
        }
        None => {
            // kopiert wurde etwas, das kein Text ist (eine Datei, ein Bild) → Leifs Text zurücklegen
            if geaendert {
                if let Some(a) = &alt {
                    let _ = ab.setzen(a);
                }
            }
            Geholt { text: alt, markiert: false, ziel, hinweis: None }
        }
    }
}

// ───────────────────────── Einfügen ─────────────────────────

/// was wirklich eingefügt wird: ohne Steuerzeichen (Zeilenumbruch und Tab bleiben), ohne Zeichen, die man nicht sieht
/// oder die die Schreibrichtung umstellen (mit ihnen sähe ein Block in Edgars Fenster anders aus als das, was im
/// Zielfenster ankommt – das Fenster zeigt Blöcke durch denselben Filter, edgar.js `sichtbar`), und ohne Zeilenende am
/// Schluss: Ein Block soll in einem Eingabefeld nichts abschicken. Die Verbinder U+200C/U+200D bleiben (Emoji, Schriften).
pub fn einfuege_text(text: &str) -> Result<String, String> {
    let t: String = text
        .replace("\r\n", "\n")
        .chars()
        .map(|c| if matches!(c, '\u{2028}' | '\u{2029}') { '\n' } else { c })
        .filter(|c| matches!(c, '\n' | '\t' | '\u{200C}' | '\u{200D}') || !super::sofort::unsichtbar(*c))
        .collect();
    let t = t.trim_end_matches(['\n', ' ', '\t']).to_string();
    if t.trim().is_empty() {
        return Err("Da ist nichts zum Einfügen.".into());
    }
    if t.chars().count() > MAX_EINFUEGEN {
        return Err(format!("Das ist zu lang zum Einfügen (mehr als {MAX_EINFUEGEN} Zeichen) – nimm „Kopieren“."));
    }
    Ok(if cfg!(windows) { t.replace('\n', "\r\n") } else { t })
}

const GESPERRT: &str = "In dieses Fenster fügt das Programm nichts ein (gesperrt oder ein Terminal).";

/// Leifs Tipp auf „Einfügen“: `ziel` nach vorn, `text` in die Zwischenablage, einmal „Einfügen“. Der Text bleibt
/// danach in der Zwischenablage (wie nach „Kopieren“). Ok(Satz für Leif) – Err(…) = nichts ist eingefügt worden.
/// Der Aufrufer hält `sperre()`.
pub fn einfuegen(pc: &mut dyn Pc, ab: &mut dyn Ablage, o: &Ordner, ziel: &Ziel, text: &str) -> Result<String, String> {
    let text = einfuege_text(text)?;
    griffe::notaus_ruhe(o).map_err(|_| "Gerade war Not-Aus – eine Minute lang fasst das Programm nichts an.".to_string())?;
    let eigene = eigene_sperrliste(o);
    let weg = || FENSTER_WEG.to_string();
    // in Programmen mit eingebautem Terminal und in Fernsteuerungen nur EINE Zeile: Mehrere liefen in einer Shell sofort los
    let zeilen = |w: &Fenster| -> Result<(), String> {
        if kein_kopieren(w) && text.contains('\n') {
            return Err(format!(
                "In {} setzt das Programm nur eine einzelne Zeile ein – dort kann ein Terminal offen sein, das jede Zeile sofort ausführt. Nimm „Kopieren“ und füg den Block selbst ein.",
                Ziel::von(w).programm()
            ));
        }
        Ok(())
    };
    let w = pc.fenster()?.into_iter().find(|w| w.id == ziel.id && w.app == ziel.app).ok_or_else(weg)?;
    if !frei(pc, &w, &eigene) {
        return Err(GESPERRT.into());
    }
    zeilen(&w)?;
    // hält Leif gerade Tasten (Alt, Windows …), würde aus „Einfügen“ etwas anderes
    if !losgelassen(pc) {
        return Err("Lass die Tasten los und tipp noch einmal – nichts eingefügt.".into());
    }
    if !w.vorn {
        pc.fenster_tat(&w, FensterTat::Vorn)?;
    }
    // erst wenn es wirklich vorn ist – sonst landete der Text irgendwo
    let mut gewartet = 0;
    let jetzt_vorn = loop {
        pc.pause(Duration::from_millis(60));
        gewartet += 60;
        match pc.fenster()?.into_iter().find(|x| x.id == w.id) {
            None => return Err(weg()),
            // der Titel kann sich geändert haben (anderer Reiter) – noch einmal gegen die Sperrliste
            Some(x) if x.vorn => {
                if x.app != ziel.app || !frei(pc, &x, &eigene) {
                    return Err(GESPERRT.into());
                }
                zeilen(&x)?;
                break x;
            }
            Some(_) if gewartet >= VORN_MS => return Err(format!("{} kam nicht nach vorn – nichts eingefügt.", Ziel::von(&w).programm())),
            Some(_) => {}
        }
    };
    griffe::notaus_ruhe(o).map_err(|_| "Gerade war Not-Aus – nichts eingefügt.".to_string())?;
    ab.setzen(&text)?;
    pc.pause(Duration::from_millis(80));
    let name = Ziel::von(&w).programm();
    let liegt = "der Text liegt in der Zwischenablage, mit Strg+V setzt du ihn selbst ein";
    // unmittelbar vor dem Tastendruck: Die Fensterliste oben braucht ihre Zeit – ist es wirklich noch dieses Fenster?
    if pc.vorderstes().is_some_and(|v| v != w.id) {
        return Err(format!("{name} ist nicht mehr vorn – nichts eingefügt ({liegt})."));
    }
    pc.tasten(&kopier_tasten(true)).map_err(|_| format!("Die Tasten ließen sich in {name} nicht drücken (läuft es als Administrator?) – {liegt}."))?;
    haende::protokollieren(o, "einfuegen", &format!("{name} – {} Zeichen eingefügt", text.chars().count()), None);
    // der Titel von JETZT: Im Browser kann inzwischen ein anderer Reiter offen sein – Leif soll sehen, wo es gelandet ist
    let titel = Ziel::titel_kurz(&jetzt_vorn.titel, 60);
    Ok(if titel.is_empty() || titel.eq_ignore_ascii_case(&name) { format!("In {name} eingefügt") } else { format!("In {name} eingefügt („{titel}“)") })
}

/// Zeile für die PC-Probe. Liest die Zwischenablage NICHT – nur, ob die Teile da sind, auf die sich das Kürzel
/// stützt. Unter Windows muss es den Änderungszähler geben; anderswo gibt es ihn nicht (dann vergleicht das Programm
/// den Text).
pub fn probe(pc: &mut dyn Pc, ab: &mut dyn Ablage, o: &Ordner) -> (Option<bool>, String) {
    let folge = ab.folge();
    // Windows zählt ab 1; 0 heißt: Das Programm kommt an die Zwischenablage dieses Arbeitsplatzes nicht heran
    let ok = if cfg!(windows) { Some(folge.is_some_and(|n| n != 0)) } else { None };
    let klasse = pc.fenster().ok().and_then(|f| f.into_iter().find(|w| w.vorn)).map(|w| pc.fenster_klasse(&w).is_some());
    let text = format!(
        "{}; Fensterklasse {}; Tasten des Kürzels {}; Schalter „Markiertes mitnehmen“ {}",
        match folge {
            Some(0) => "Änderungszähler der Zwischenablage liefert 0 (kein Zugriff)",
            Some(_) => "Änderungszähler der Zwischenablage da",
            None => "kein Änderungszähler (das Programm vergleicht den Text)",
        },
        match klasse {
            Some(true) => "lesbar (Konsolenfenster werden erkannt)",
            Some(false) => "nicht lesbar (Terminals nur am Namen erkannt)",
            None => "nicht geprüft (kein Fenster vorn)",
        },
        if pc.umschalter_los() { "losgelassen" } else { "noch gedrückt" },
        if einstellung(o).markiertes { "an" } else { "aus" }
    );
    (ok.map(|z| z && (!cfg!(windows) || klasse != Some(false))), text)
}

/// Nur im Debug-Bau, für test/haende-test.sh: das Kürzel und „Einfügen“ mit den echten Händen und der echten
/// Zwischenablage, ohne Fenster. Liest Aufträge von der Standardeingabe (je Zeile ein JSON) und bleibt dabei am Leben –
/// unter Linux gehört der Inhalt der Zwischenablage dem Prozess, der ihn hineingelegt hat.
/// `{"tat":"holen"}` → `{text, markiert, ziel, danach}` (danach = was nun in der Zwischenablage liegt),
/// `{"tat":"einfuegen","app":"…","text":"…"}` → `{ok}` oder `{fehler}`.
/// Im fertigen Programm gibt es das nicht: Dort fasst nur Leifs Kürzel bzw. Tipp die Zwischenablage an.
#[cfg(debug_assertions)]
pub fn debug_probe() {
    use std::io::{BufRead, Write};
    let Some(o) = std::env::var_os("EDGAR_ORDNER").map(|p| Ordner(p.into())) else {
        eprintln!("EDGAR_ORDNER fehlt");
        std::process::exit(2);
    };
    let (mut pc, mut ab) = (haende::Echt::default(), EchteAblage);
    for zeile in std::io::stdin().lock().lines().map_while(Result::ok) {
        let a: Value = serde_json::from_str(&zeile).unwrap_or_default();
        let r = match a["tat"].as_str() {
            Some("holen") => {
                let g = holen(&mut pc, &mut ab, &o);
                json!({ "text": g.text, "markiert": g.markiert, "ziel": g.ziel.map(|z| json!({ "app": z.app, "titel": z.titel })), "hinweis": g.hinweis, "danach": ab.text() })
            }
            Some("setzen") => json!({ "ok": ab.setzen(a["text"].as_str().unwrap_or_default()).is_ok() }),
            Some("einfuegen") => {
                let q = a["app"].as_str().unwrap_or_default().to_lowercase();
                match pc.fenster().ok().and_then(|f| f.into_iter().find(|w| w.app.to_lowercase().contains(&q) || w.titel.to_lowercase().contains(&q))) {
                    None => json!({ "fehler": "kein solches Fenster" }),
                    Some(w) => match einfuegen(&mut pc, &mut ab, &o, &Ziel::von(&w), a["text"].as_str().unwrap_or_default()) {
                        Ok(t) => json!({ "ok": t }),
                        Err(f) => json!({ "fehler": f }),
                    },
                }
            }
            _ => json!({ "fehler": "tat: holen, setzen oder einfuegen" }),
        };
        println!("{r}");
        let _ = std::io::stdout().flush();
    }
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use crate::edgar::haende::tests::{fenster, Attrappe};
    use std::cell::RefCell;
    use std::rc::Rc;

    /// Nachbau der Zwischenablage: Sobald im Protokoll der Attrappe „Kopieren“ steht, liegt das Markierte darin
    #[derive(Default)]
    pub struct Falsch {
        pub log: Rc<RefCell<Vec<String>>>,
        pub inhalt: Option<String>,
        /// was das Programm vorn beim Kopieren hineinlegt (Some(None) = etwas, das kein Text ist)
        pub markiert: Option<Option<String>>,
        /// Some = mit Änderungszähler wie unter Windows
        pub zaehler: Option<u64>,
        pub gesetzt: Vec<String>,
        pub bild: bool,
        pub kaputt: bool,
        /// trägt die Marke „nicht mitlesen“ (Kennwort aus einem Passwortmanager)
        pub geheim: bool,
    }

    impl Falsch {
        fn nachziehen(&mut self) {
            if self.log.borrow().iter().any(|z| z == "tasten [Strg, Zeichen('c')]") {
                if let Some(m) = self.markiert.take() {
                    self.inhalt = m;
                    self.zaehler = self.zaehler.map(|z| z + 1);
                }
            }
        }
    }

    impl Ablage for Falsch {
        fn text(&mut self) -> Option<String> {
            self.nachziehen();
            self.inhalt.clone()
        }
        fn setzen(&mut self, t: &str) -> Result<(), String> {
            if self.kaputt {
                return Err("Zwischenablage: belegt".into());
            }
            self.inhalt = Some(t.to_string());
            self.zaehler = self.zaehler.map(|z| z + 1);
            self.gesetzt.push(t.to_string());
            Ok(())
        }
        fn folge(&mut self) -> Option<u64> {
            self.nachziehen();
            self.zaehler
        }
        fn anderes(&mut self) -> bool {
            self.bild
        }
        fn geheim(&mut self) -> bool {
            self.geheim
        }
    }

    fn ordner(name: &str) -> Ordner {
        let p = std::env::temp_dir().join(format!("edgar-kreis-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&p);
        std::fs::create_dir_all(&p).unwrap();
        Ordner(p)
    }

    fn attrappe(vorn: Fenster) -> (Attrappe, Rc<RefCell<Vec<String>>>) {
        let pc = Attrappe { fenster: vec![fenster("Edgar", "Edgar", false, 1), vorn], ..Default::default() };
        let log = pc.log.clone();
        (pc, log)
    }

    fn ablage(log: &Rc<RefCell<Vec<String>>>, inhalt: Option<&str>, markiert: Option<Option<&str>>, zaehler: Option<u64>) -> Falsch {
        Falsch { log: log.clone(), inhalt: inhalt.map(String::from), markiert: markiert.map(|m| m.map(String::from)), zaehler, ..Default::default() }
    }

    const KOPIEREN: &str = "tasten [Strg, Zeichen('c')]";
    const EINFUEGEN: &str = "tasten [Strg, Zeichen('v')]";

    #[test]
    fn woerter() {
        assert!(als_wort("mintty.exe", "mintty") && als_wort("leif@pc: ~ – wsl", "wsl") && als_wort("wsl", "wsl"));
        assert!(!als_wort("der newsletter", "wsl") && !als_wort("zedernholz", "zed") && !als_wort("", "wsl"));
        assert!(als_wort("ärger – wsl – ärger", "wsl"), "Umlaute davor und dahinter");
        assert!(am_ende("main.rs – projekt – visual studio code", "visual studio code") && am_ende("server – vnc ", "vnc") && am_ende("vnc", "vnc"));
        assert!(!am_ende("visual studio code tipps – google chrome", "visual studio code") && !am_ende("ein kvnc", "vnc") && !am_ende("", "vnc"));
        let mut pc = Attrappe::default();
        let mut terminal = |w: Fenster| ist_terminal(&mut pc, &w);
        assert!(terminal(fenster("MINGW64:/c/Users/leif", "mintty", true, 5)));
        assert!(terminal(fenster("leif@pc: ~", "Console Window Host", true, 5)));
        assert!(terminal(fenster("pnpm dev", "Windows-Befehlsprozessor", true, 5)) && terminal(fenster("npm", "Windows Command Processor", true, 5)));
        assert!(terminal(fenster("leif@server", "Hyper", true, 5)) && terminal(fenster("leif@server", "MobaXterm", true, 5)));
        assert!(!terminal(fenster("Newsletter – Mozilla Firefox", "Firefox", true, 5)));
        assert!(!terminal(fenster("Hello Kitty – Wikipedia – Mozilla Firefox", "Firefox", true, 5)), "nur der Programmname „kitty“ zählt");
        assert!(kein_kopieren(&fenster("main.rs – agentendorf – Visual Studio Code", "Visual Studio Code", true, 5)));
        assert!(kein_kopieren(&fenster("projekt", "Cursor", true, 5)) && !kein_kopieren(&fenster("Der Cursor springt – Forum", "Firefox", true, 5)));
        assert!(kein_kopieren(&fenster("PC-Büro – Remotedesktopverbindung", "mstsc", true, 5)));
        // eine Webseite ÜBER das Programm ist kein Programm mit Terminal; ein Terminal im Browser-Reiter schon
        assert!(!kein_kopieren(&fenster("Visual Studio Code Tipps – Google Chrome", "chrome", true, 5)));
        assert!(!kein_kopieren(&fenster("VMware kaufen? – Forum – Mozilla Firefox", "firefox", true, 5)));
        assert!(kein_kopieren(&fenster("Google Cloud Shell – Mozilla Firefox", "firefox", true, 5)));
    }

    #[test]
    fn konsolenfenster_erkennt_das_programm_an_der_klasse() {
        let o = ordner("klasse");
        // ein klassisches Konsolenfenster trägt den Titel des Programms, das darin läuft – Name und Titel verraten nichts
        let dev = fenster("pnpm dev", "Node.js JavaScript Runtime", true, 5);
        let (mut pc, log) = attrappe(dev.clone());
        pc.klassen = vec![(105, "ConsoleWindowClass".into())];
        let mut ab = ablage(&log, Some("alt"), Some(Some("GEHEIM")), Some(1));
        let g = holen(&mut pc, &mut ab, &o);
        assert!(log.borrow().is_empty(), "kein Strg+C (bräche den Server ab): {:?}", log.borrow());
        assert_eq!((g.text.as_deref(), g.markiert, g.ziel), (Some("alt"), false, None), "kein Ziel – dorthin wird auch nie eingefügt");
        let f = einfuegen(&mut pc, &mut ab, &o, &Ziel::von(&dev), "rm -rf /\nexit").unwrap_err();
        assert!(f.contains("fügt das Programm nichts ein") && log.borrow().is_empty(), "{f}");
        // dasselbe Fenster ohne die Klasse (nicht Windows) wäre ein gewöhnliches Fenster
        pc.klassen.clear();
        assert!(holen(&mut pc, &mut ab, &o).ziel.is_some());
        let _ = std::fs::remove_dir_all(&o.0);
    }

    #[test]
    fn holen_fasst_eine_vertrauliche_zwischenablage_nicht_an() {
        let o = ordner("geheim");
        let (mut pc, log) = attrappe(fenster("Bericht – Word", "Word", true, 5));
        let mut ab = ablage(&log, Some("Sommer2026!"), Some(Some("Absatz")), Some(1));
        ab.geheim = true;
        let g = holen(&mut pc, &mut ab, &o);
        assert!(log.borrow().is_empty() && ab.gesetzt.is_empty(), "nichts gedrückt, nichts zurückgelegt");
        assert_eq!((g.text, g.markiert), (None, false), "das Kennwort kommt auch nicht in den Chip");
        assert!(g.ziel.is_some() && g.hinweis.unwrap().contains("vertraulich"));
        let _ = std::fs::remove_dir_all(&o.0);
    }

    #[test]
    fn im_letzten_moment_ein_anderes_fenster_vorn() {
        let o = ordner("vorn");
        let word = fenster("Bericht – Word", "Word", true, 5);
        // Holen: Zwischen Fensterliste und Tastendruck drängt sich ein Fenster vor → kein Strg+C
        let (mut pc, log) = attrappe(word.clone());
        pc.vorgedraengt = Some(999);
        let mut ab = ablage(&log, Some("alt"), Some(Some("neu")), Some(1));
        let g = holen(&mut pc, &mut ab, &o);
        assert!(log.borrow().is_empty());
        assert_eq!((g.text.as_deref(), g.markiert), (Some("alt"), false));
        // Einfügen: dasselbe → kein Strg+V; der Text liegt dann in der Zwischenablage, und das sagt die Meldung
        let (mut pc, log) = attrappe(word.clone());
        pc.vorgedraengt = Some(999);
        let mut ab = ablage(&log, Some("alt"), None, Some(1));
        let f = einfuegen(&mut pc, &mut ab, &o, &Ziel::von(&word), "Text").unwrap_err();
        assert!(f.contains("nicht mehr vorn") && f.contains("liegt in der Zwischenablage"), "{f}");
        assert!(!log.borrow().iter().any(|z| z == EINFUEGEN));
        // Holen: Während Leif die Tasten loslässt, wechselt der Reiter auf eine gesperrte Seite → nichts drücken
        let firefox = fenster("Wetter – Firefox", "Firefox", true, 5);
        let (mut pc, log) = attrappe(firefox.clone());
        pc.fenster_nach_pause = Some(vec![fenster("Online-Banking – Firefox", "Firefox", true, 5)]);
        let mut ab = ablage(&log, Some("alt"), Some(Some("IBAN")), Some(1));
        let g = holen(&mut pc, &mut ab, &o);
        assert!(log.borrow().is_empty(), "{:?}", log.borrow());
        assert_eq!((g.text.as_deref(), g.markiert), (Some("alt"), false));
        // Einfügen: Das Fenster kommt nach vorn, zeigt dann aber eine gesperrte Seite → nichts einfügen
        let (mut pc, log) = attrappe(fenster("Wetter – Firefox", "Firefox", false, 5));
        pc.fenster_nach_pause = Some(vec![fenster("Online-Banking – Firefox", "Firefox", true, 5)]);
        let mut ab = ablage(&log, Some("vorher"), None, None);
        let f = einfuegen(&mut pc, &mut ab, &o, &Ziel::von(&firefox), "Text").unwrap_err();
        assert!(f.contains("fügt das Programm nichts ein"), "{f}");
        assert!(!log.borrow().iter().any(|z| z == EINFUEGEN) && ab.inhalt.as_deref() == Some("vorher"));
        // Einfügen: Leif hält Tasten → aus Strg+V würde etwas anderes
        let (mut pc, log) = attrappe(word.clone());
        pc.gedrueckt = u32::MAX;
        let mut ab = ablage(&log, Some("vorher"), None, None);
        assert!(einfuegen(&mut pc, &mut ab, &o, &Ziel::von(&word), "Text").unwrap_err().contains("Lass die Tasten los"));
        assert!(log.borrow().is_empty());
        let _ = std::fs::remove_dir_all(&o.0);
    }

    #[test]
    fn in_programme_mit_terminal_nur_eine_zeile() {
        let o = ordner("zeile");
        let code = fenster("main.rs – projekt – Visual Studio Code", "Visual Studio Code", true, 5);
        let (mut pc, log) = attrappe(code.clone());
        let mut ab = ablage(&log, Some("vorher"), None, None);
        let f = einfuegen(&mut pc, &mut ab, &o, &Ziel::von(&code), "git reset --hard\ngit push -f").unwrap_err();
        assert!(f.contains("nur eine einzelne Zeile") && f.contains("Visual Studio Code"), "{f}");
        assert!(log.borrow().is_empty() && ab.inhalt.as_deref() == Some("vorher"), "nichts angefasst");
        // eine Zeile (ohne Zeilenende am Schluss) führt auch ein Terminal nicht aus
        assert!(einfuegen(&mut pc, &mut ab, &o, &Ziel::von(&code), "let x = 1;\n").unwrap().starts_with("In Visual Studio Code eingefügt"));
        assert_eq!(*log.borrow(), [EINFUEGEN]);
        assert_eq!(ab.inhalt.as_deref(), Some("let x = 1;"));
        // der Titel verrät es erst, wenn das Fenster vorn ist (Browser-Reiter mit Cloud Shell)
        let (mut pc, log) = attrappe(fenster("Wetter – Firefox", "Firefox", false, 5));
        pc.fenster_nach_pause = Some(vec![fenster("Google Cloud Shell – Firefox", "Firefox", true, 5)]);
        let mut ab = ablage(&log, Some("vorher"), None, None);
        let f = einfuegen(&mut pc, &mut ab, &o, &Ziel::von(&fenster("Wetter – Firefox", "Firefox", false, 5)), "a\nb").unwrap_err();
        assert!(f.contains("nur eine einzelne Zeile") && !log.borrow().iter().any(|z| z == EINFUEGEN), "{f}");
        let _ = std::fs::remove_dir_all(&o.0);
    }

    #[test]
    fn holen_nimmt_das_markierte_und_legt_leifs_ablage_zurueck() {
        for zaehler in [Some(7), None] {
            let o = ordner("holen");
            let (mut pc, log) = attrappe(fenster("Bericht.docx – Word", "Microsoft Word", true, 5));
            let mut ab = ablage(&log, Some("alter Text"), Some(Some("Der markierte Absatz.")), zaehler);
            let g = holen(&mut pc, &mut ab, &o);
            assert_eq!(g.text.as_deref(), Some("Der markierte Absatz."), "Zähler {zaehler:?}");
            assert!(g.markiert);
            let z = g.ziel.unwrap();
            assert_eq!((z.id, z.app.as_str(), z.programm().as_str()), (105, "Microsoft Word", "Microsoft Word"));
            assert_eq!(*log.borrow(), [KOPIEREN], "genau einmal Kopieren, sonst nichts");
            assert_eq!(ab.gesetzt, ["alter Text"], "Leifs Zwischenablage liegt wieder da");
            assert_eq!(ab.inhalt.as_deref(), Some("alter Text"));
            let p = std::fs::read_to_string(o.protokoll().join("protokoll.jsonl")).unwrap();
            assert!(p.contains("\"tat\":\"holen\"") && p.contains("21 Zeichen") && !p.contains("markierte Absatz"), "{p}");
            let _ = std::fs::remove_dir_all(&o.0);
        }
    }

    #[test]
    fn holen_ohne_markiertes_bleibt_beim_kopierten() {
        let o = ordner("nichts");
        // nichts markiert: Die Zwischenablage ändert sich nicht
        let (mut pc, log) = attrappe(fenster("Notizen", "Notepad", true, 5));
        let mut ab = ablage(&log, Some("von vorhin"), None, Some(3));
        let g = holen(&mut pc, &mut ab, &o);
        assert_eq!((g.text.as_deref(), g.markiert), (Some("von vorhin"), false));
        assert!(g.ziel.is_some() && ab.gesetzt.is_empty());
        // dasselbe markiert, was schon kopiert war: mit Zähler erkannt, ohne Zurücklegen
        let (mut pc, log) = attrappe(fenster("Notizen", "Notepad", true, 5));
        let mut ab = ablage(&log, Some("gleich"), Some(Some("gleich")), Some(3));
        let g = holen(&mut pc, &mut ab, &o);
        assert_eq!((g.text.as_deref(), g.markiert), (Some("gleich"), true));
        assert!(ab.gesetzt.is_empty());
        // leere Zwischenablage vorher: Das Markierte bleibt einfach liegen
        let (mut pc, log) = attrappe(fenster("Notizen", "Notepad", true, 5));
        let mut ab = ablage(&log, None, Some(Some("neu")), Some(3));
        assert_eq!(holen(&mut pc, &mut ab, &o).text.as_deref(), Some("neu"));
        assert!(ab.gesetzt.is_empty());
        // kopiert wurde eine Datei (kein Text): Leifs Text kommt zurück, mitgegeben wird der alte
        let (mut pc, log) = attrappe(fenster("Downloads", "Explorer", true, 5));
        let mut ab = ablage(&log, Some("mein Text"), Some(None), Some(3));
        let g = holen(&mut pc, &mut ab, &o);
        assert_eq!((g.text.as_deref(), g.markiert), (Some("mein Text"), false));
        assert_eq!(ab.gesetzt, ["mein Text"]);
        // nur Leerzeichen markiert zählt nicht
        let (mut pc, log) = attrappe(fenster("Notizen", "Notepad", true, 5));
        let mut ab = ablage(&log, Some("x"), Some(Some("  \n")), Some(3));
        assert!(!holen(&mut pc, &mut ab, &o).markiert);
        // Leifs Text lässt sich nicht zurücklegen: Das Markierte kommt trotzdem mit, und der Chip sagt es
        let (mut pc, log) = attrappe(fenster("Notizen", "Notepad", true, 5));
        let mut ab = ablage(&log, Some("mein Text"), Some(Some("Absatz")), Some(3));
        ab.kaputt = true;
        let g = holen(&mut pc, &mut ab, &o);
        assert_eq!((g.text.as_deref(), g.markiert), (Some("Absatz"), true));
        assert!(g.hinweis.unwrap().contains("nicht zurücklegen") && ab.inhalt.as_deref() == Some("Absatz"));
        let _ = std::fs::remove_dir_all(&o.0);
    }

    #[test]
    fn holen_drueckt_nichts_wo_es_nicht_darf() {
        let o = ordner("sperre");
        let nichts = |w: Fenster, ziel: bool, bild: bool| -> Option<String> {
            let (mut pc, log) = attrappe(w.clone());
            let mut ab = ablage(&log, Some("alt"), Some(Some("GEHEIM")), Some(1));
            ab.bild = bild;
            let g = holen(&mut pc, &mut ab, &o);
            assert!(log.borrow().is_empty(), "{}: {:?}", w.titel, log.borrow());
            assert_eq!((g.text.as_deref(), g.markiert, g.ziel.is_some()), (Some("alt"), false, ziel), "{}", w.titel);
            g.hinweis
        };
        // Sperrliste, Terminals, Edgar selbst: nichts drücken, nichts merken
        nichts(fenster("Tresor – Bitwarden", "Bitwarden", true, 5), false, false);
        nichts(fenster("Windows PowerShell", "powershell", true, 5), false, false);
        nichts(fenster("leif@pc: ~", "Console Window Host", true, 5), false, false);
        nichts(fenster("MINGW64:/c/Users/leif", "mintty", true, 5), false, false);
        nichts(fenster("Edgar", "Edgar", true, 5), false, false);

        // Programme mit Terminal und Fernsteuerungen: merken ja (Leif darf dort einfügen), Kopieren drücken nein
        let h = nichts(fenster("main.rs – Visual Studio Code", "Visual Studio Code", true, 5), true, false);
        assert!(h.unwrap().contains("In Visual Studio Code kopiert das Kürzel nicht selbst"), "warum, steht am Chip");
        nichts(fenster("Server – Remotedesktopverbindung", "mstsc", true, 5), true, false);
        nichts(fenster("build.rs - projekt - OpenVSCode Server – Google Chrome", "chrome", true, 5), true, false);
        nichts(fenster("Google Cloud Shell – Mozilla Firefox", "firefox", true, 5), true, false);
        // Leifs Dorf (auch als Reiter im Browser): seit E315 nicht gesperrt, aber dort liegt das Codehaus-Terminal – merken
        // ja, Kopieren drücken nein (nur eine Zeile einfügen)
        nichts(fenster("Agentendorf", "agentendorf", true, 5), true, false);
        nichts(fenster("(2) Agentendorf – Google Chrome", "chrome", true, 5), true, false);
        // in der Zwischenablage liegt ein Bild: das ließe sich nicht zurücklegen
        assert!(nichts(fenster("Bericht – Word", "Word", true, 5), true, true).unwrap().contains("Bild oder eine Datei"));
        // eigene Sperrliste
        std::fs::write(o.sperrliste(), "tagebuch\n").unwrap();
        nichts(fenster("Mein Tagebuch – Editor", "Notepad", true, 5), false, false);
        std::fs::remove_file(o.sperrliste()).unwrap();
        // Leifs Schalter aus
        einstellung_setzen(&o, false).unwrap();
        assert_eq!(nichts(fenster("Bericht – Word", "Word", true, 5), true, false), None, "Leifs eigener Schalter braucht keinen Hinweis");
        einstellung_setzen(&o, true).unwrap();
        assert!(einstellung(&o).markiertes);
        // gerade war Not-Aus
        konfig::schreiben(&o.notaus(), &json!({ "zeit": haende::jetzt() })).unwrap();
        assert!(nichts(fenster("Bericht – Word", "Word", true, 5), true, false).unwrap().contains("Not-Aus"));
        // kein Fenster vorn (oder keine Fensterliste): nur das Kopierte
        let mut pc = Attrappe { blind: true, ..Default::default() };
        let mut ab = ablage(&pc.log.clone(), Some("alt"), None, None);
        assert_eq!(holen(&mut pc, &mut ab, &o), Geholt { text: Some("alt".into()), markiert: false, ziel: None, hinweis: None });
        let _ = std::fs::remove_dir_all(&o.0);
    }

    #[test]
    fn holen_wartet_auf_losgelassene_tasten() {
        let o = ordner("tasten");
        // Leif lässt nicht los → kein Kopieren (sonst käme Strg+Umschalt+Alt+C an)
        let (mut pc, log) = attrappe(fenster("Bericht – Word", "Word", true, 5));
        pc.gedrueckt = u32::MAX;
        let mut ab = ablage(&log, Some("alt"), Some(Some("neu")), Some(1));
        let g = holen(&mut pc, &mut ab, &o);
        assert!(log.borrow().is_empty());
        assert_eq!((g.text.as_deref(), g.markiert), (Some("alt"), false));
        // lässt nach ein paar Abfragen los → dann erst
        let (mut pc, log) = attrappe(fenster("Bericht – Word", "Word", true, 5));
        pc.gedrueckt = 5;
        let mut ab = ablage(&log, Some("alt"), Some(Some("neu")), Some(1));
        assert_eq!(holen(&mut pc, &mut ab, &o).text.as_deref(), Some("neu"));
        assert_eq!(*log.borrow(), [KOPIEREN]);
        let _ = std::fs::remove_dir_all(&o.0);
    }

    #[test]
    fn einfuegen_holt_das_fenster_und_drueckt_einmal() {
        let o = ordner("einfuegen");
        let (mut pc, log) = attrappe(fenster("Bericht.docx – Word", "Microsoft Word", false, 5));
        let ziel = Ziel { id: 105, app: "Microsoft Word".into(), titel: "Bericht.docx – Word".into() };
        let mut ab = ablage(&log, Some("vorher"), None, Some(1));
        let r = einfuegen(&mut pc, &mut ab, &o, &ziel, "Sehr geehrte Frau Huber,\r\nvielen Dank.\u{7}\n\n").unwrap();
        assert_eq!(r, "In Microsoft Word eingefügt („Bericht.docx – Word“)", "mit dem Titel von JETZT – Leif sieht, wo es gelandet ist");
        assert_eq!(*log.borrow(), ["fenster_tat 105 Vorn", EINFUEGEN]);
        assert_eq!(ab.inhalt.as_deref(), Some("Sehr geehrte Frau Huber,\nvielen Dank."), "ohne Steuerzeichen und Zeilenende am Schluss");
        // Richtungswechsel fliegen raus (der Block sähe sonst anders aus als das Eingefügte), Emoji-Verbinder bleiben
        assert_eq!(einfuege_text("rm \u{202E}gpj.otof\u{202C} \u{2066}x\u{2069}").unwrap(), "rm gpj.otof x");
        assert_eq!(einfuege_text("👨\u{200D}👩\u{200D}👧").unwrap(), "👨\u{200D}👩\u{200D}👧");
        // was man im Block nicht sieht, kommt auch nicht an: Breite-null-Zeichen, weiche Trennstriche, Tag-Zeichen
        assert_eq!(einfuege_text("pay\u{200B}pal\u{2060}.com\u{FEFF} a\u{00AD}b\u{E0041}\u{200E}").unwrap(), "paypal.com ab");
        assert_eq!(einfuege_text("eins\u{2028}zwei\u{2029}").unwrap().replace('\r', ""), "eins\nzwei", "Zeilentrenner werden Zeilenumbrüche");
        let p = std::fs::read_to_string(o.protokoll().join("protokoll.jsonl")).unwrap();
        assert!(p.contains("\"tat\":\"einfuegen\"") && p.contains("37 Zeichen") && !p.contains("Huber"), "{p}");
        let _ = std::fs::remove_dir_all(&o.0);
    }

    #[test]
    fn einfuegen_nie_ins_falsche_fenster() {
        let o = ordner("falsch");
        let ziel = |w: &Fenster| Ziel::von(w);
        let fehlt = |pc: &mut Attrappe, z: &Ziel, text: &str, teil: &str| {
            let log = pc.log.clone();
            let mut ab = ablage(&log, Some("vorher"), None, None);
            let f = einfuegen(pc, &mut ab, &o, z, text).unwrap_err();
            assert!(f.contains(teil), "{f}");
            assert!(!log.borrow().iter().any(|z| z == EINFUEGEN), "nichts eingefügt: {:?}", log.borrow());
            assert_eq!(ab.inhalt.as_deref(), Some("vorher"), "die Zwischenablage bleibt, wie sie war");
        };
        let word = fenster("Bericht – Word", "Word", false, 5);
        // Fenster weg, Kennung neu vergeben, leer, zu lang
        let (mut p, _) = attrappe(fenster("Anderes", "Firefox", true, 6));
        fehlt(&mut p, &ziel(&word), "Text", "gibt es nicht mehr");
        let (mut p, _) = attrappe(fenster("Spiel", "Dota 2", false, 5));
        fehlt(&mut p, &ziel(&word), "Text", "gibt es nicht mehr");
        let (mut p, _) = attrappe(word.clone());
        fehlt(&mut p, &ziel(&word), " \n ", "nichts zum Einfügen");
        fehlt(&mut p, &ziel(&word), &"x".repeat(MAX_EINFUEGEN + 1), "zu lang");
        assert!(p.log.borrow().is_empty(), "vor der Prüfung wird nichts angefasst");
        // gesperrt, Terminal, Edgar selbst
        for w in [fenster("Tresor – Bitwarden", "Bitwarden", false, 5), fenster("leif@pc", "mintty", false, 5), fenster("Edgar", "Edgar", false, 5), fenster("Windows PowerShell", "powershell", false, 5)] {
            let (mut p, _) = attrappe(w.clone());
            fehlt(&mut p, &ziel(&w), "rm -rf /", "fügt das Programm nichts ein");
            assert!(p.log.borrow().is_empty(), "{}", w.titel);
        }
        // das Fenster kommt nicht nach vorn → nichts einfügen
        let (mut p, _) = attrappe(word.clone());
        p.traege = true;
        fehlt(&mut p, &ziel(&word), "Text", "kam nicht nach vorn");
        // vorn, aber inzwischen zeigt es eine gesperrte Seite (anderer Reiter)
        let browser = fenster("Wetter – Firefox", "Firefox", false, 5);
        let (mut p, _) = attrappe(fenster("Online-Banking – Firefox", "Firefox", true, 5));
        fehlt(&mut p, &ziel(&browser), "Text", "fügt das Programm nichts ein");
        // Not-Aus
        konfig::schreiben(&o.notaus(), &json!({ "zeit": haende::jetzt() })).unwrap();
        let (mut p, _) = attrappe(word.clone());
        fehlt(&mut p, &ziel(&word), "Text", "Not-Aus");
        assert!(p.log.borrow().is_empty());
        std::fs::remove_file(o.notaus()).unwrap();
        // die Zwischenablage nimmt nichts an → kein Einfügen (sonst käme Leifs alter Inhalt ins Fenster)
        let (mut p, log) = attrappe(word.clone());
        let mut ab = ablage(&log, Some("vorher"), None, None);
        ab.kaputt = true;
        assert!(einfuegen(&mut p, &mut ab, &o, &ziel(&word), "Text").unwrap_err().contains("Zwischenablage"));
        assert_eq!(*log.borrow(), ["fenster_tat 105 Vorn"]);
        let _ = std::fs::remove_dir_all(&o.0);
    }

    #[test]
    fn ziel_fuer_die_anzeige_ist_kurz_und_ohne_steuerzeichen() {
        let z = Ziel { id: 1, app: "C:\\Programme\\Mein Editor\\editor.exe".into(), titel: format!("Zeile\u{0}eins {}", "x".repeat(200)) };
        assert_eq!(z.programm(), "editor");
        let a = z.anzeige();
        assert_eq!(a["programm"], "editor");
        assert_eq!(a["titel"].as_str().unwrap().chars().count(), 80);
        assert!(!a["titel"].as_str().unwrap().contains('\u{0}'));
        assert_eq!(Ziel { id: 1, app: " ".into(), titel: "x".into() }.programm(), "das Fenster");
        // Apps aus dem Store laufen alle im selben Rahmenprogramm – der Titel sagt, welche es ist
        assert_eq!(Ziel { id: 1, app: "Application Frame Host".into(), titel: "Posteingang – Mail".into() }.programm(), "Mail");
        assert_eq!(Ziel { id: 1, app: "ApplicationFrameHost".into(), titel: "Rechner".into() }.programm(), "Rechner");
        // Richtungswechsel im Namen (er steht auf Leifs Knopf) und im Titel
        let z = Ziel { id: 1, app: "Wo\u{202E}rd".into(), titel: "A\u{200B}B".into() };
        assert_eq!((z.programm().as_str(), z.anzeige()["titel"].as_str().unwrap()), ("Word", "AB"));
    }
}
