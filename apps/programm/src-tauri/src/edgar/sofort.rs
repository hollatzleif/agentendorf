//! E314 Sofort-Spur und Griffbrett: Was eindeutig ist, tut das Programm selbst – ohne Modell, sofort.
//!
//! - `erkennen`: Leifs GANZE Nachricht ist ein eindeutiger Kurzbefehl („pause“, „lauter“, „timer 10“, „todo Milch“,
//!   „start steam“, „zeig mixer“) → eine `Tat`. Alles andere – und jeder Zweifel – geht wie bisher an Edgar.
//! - `Knopf`: Leifs eigene Knöpfe (knoepfe.json): eine kurze Folge derselben Taten. Edgar schlägt sie vor
//!   (knopf_anlegen), Leif bestätigt einmal; was er bestätigt, beschreibt das Programm (`Tat::worte`), nicht Edgar.
//! - `ausfuehren`: DIE Stelle, an der Sofort-Taten geschehen. Nur, was Edgar auch ohne Erlaubnis darf (Musik,
//!   Lautstärke, Programm starten, https-Seite, Fenster holen) und Leifs eigene Klicks im Dorf (To-do, Notiz, Uhr).
//!   Nie: klicken, tippen, Bildschirm ansehen, Zwischenablage, Dateien, Post, Freigaben.

use super::dorf::Netz;
use super::griffe::{self, FensterTat, MedienTat};
use super::haende::{self, eigene_sperrliste, gesperrt, Notaus, Pc};
use super::konfig::{self, Ordner};
use super::programme::Programm;
use super::{mcp, widgets};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::time::Duration;

/// so viele eigene Knöpfe hat das Griffbrett höchstens
pub const MAX_KNOEPFE: usize = 12;
/// so viele Schritte hat ein Knopf höchstens
pub const MAX_SCHRITTE: usize = 6;
const MAX_TITEL: usize = 24;
const MAX_WARTEN_S: u64 = 5;
const MAX_WARTEN_GESAMT_S: u64 = 15;
/// höchstens so viele Programme je Minute (ein Knopf, der hängt, startet nicht endlos)
const MAX_STARTS_JE_MINUTE: usize = 6;
/// Endungen, die „öffne beispiel.de“ als Seite gelten lassen (mit „https://“ davor geht jede) – „öffne bericht.pdf“
/// ist keine Adresse
const ENDUNGEN: &[&str] = &["de", "at", "ch", "com", "org", "net", "eu", "tv", "fm", "gg", "dev", "uk", "edu", "fr", "es", "nl", "us", "ca", "wiki"];
/// Endungen, die genauso gut eine Datei oder ein Programm meinen („logo.ai“, „readme.me“, „notizen.app“, „skript.it“):
/// als Seite nur mit „www.“ oder „https://“ davor – sonst fragt Edgar nach
const ENDUNGEN_AUCH_DATEI: &[&str] = &["ai", "me", "app", "it", "io", "co", "info", "xyz"];
/// so lang darf ein Text in einem Knopf-Schritt sein (To-do, Notiz, Nachricht) – Leif soll beim Bestätigen alles sehen
const MAX_SCHRITT_TEXT: usize = 300;
/// … und eine Adresse
const MAX_SCHRITT_ADRESSE: usize = 300;

/// Zeichen, die man nicht sieht, die aber Text umdrehen oder verstecken können (Steuerzeichen, Richtungsmarken,
/// Breite-null-Zeichen, Zeilen- und Absatztrenner): In Titeln, Schritten und im Lage-Block haben sie nichts verloren.
pub fn unsichtbar(c: char) -> bool {
    c.is_control()
        || matches!(c, '\u{00AD}' | '\u{061C}' | '\u{180E}' | '\u{200B}'..='\u{200F}' | '\u{2028}'..='\u{202E}' | '\u{2060}'..='\u{206F}' | '\u{FEFF}' | '\u{FFF9}'..='\u{FFFB}' | '\u{E0000}'..='\u{E007F}')
}

#[derive(Debug, Clone, PartialEq)]
pub enum Tat {
    Medien(MedienTat),
    /// `ziel` None = alles zusammen, sonst ein Programm aus dem Mixer (Wort aus seinem Namen)
    Laut { ziel: Option<String>, wert: Option<u8>, aendern: Option<i8>, stumm: Option<bool> },
    /// eine der festen Karten (mcp::KARTEN, ohne Tafel)
    Karte(String),
    /// ein Widget mit genau diesem Namen
    Widget(String),
    /// „zeig <etwas>“: ein eigenes Widget nach Name oder Titel – gibt es keins, weiß Edgar weiter
    Zeigen(String),
    BuehneLeer,
    /// `id` aus der Programmliste (Knöpfe) – oder nur der Name, wie Leif ihn tippt
    Programm { id: Option<String>, name: String },
    Seite(String),
    Fenster { fenster: String, tat: FensterTat },
    Timer { minuten: u32, titel: String },
    /// „HH:MM“
    Wecker(String),
    Pomodoro,
    Todo(String),
    Notiz(String),
    /// nur in Knöpfen: eine Nachricht an Edgar
    Nachricht(String),
    /// nur in Knöpfen: Sekunden zwischen zwei Schritten
    Warten(u8),
}

fn laut(ziel: Option<&str>, wert: Option<u8>, aendern: Option<i8>, stumm: Option<bool>) -> Tat {
    Tat::Laut { ziel: ziel.map(String::from), wert, aendern, stumm }
}

fn karte(art: &str) -> Tat {
    Tat::Karte(art.into())
}

pub fn karten_titel(art: &str) -> &'static str {
    match art {
        "heute" => "Heute",
        "todos" => "To-dos",
        "termine" => "Termine",
        "uhren" => "Uhren",
        "fristen" => "Fristen",
        "post" => "Post",
        "freigaben" => "Freigaben",
        "gewohnheiten" => "Gewohnheiten",
        "buergermeister" => "Bürgermeister",
        _ => "Karte",
    }
}

// ---------------------------------------------------------------- erkennen

/// `wort` steht vorn und ist dort zu Ende („todo: Milch“, „todo Milch“ – nicht „todos“) → der Rest
fn vorn_weg<'a>(s: &'a str, wort: &str) -> Option<&'a str> {
    let kopf = s.get(..wort.len())?;
    if !kopf.eq_ignore_ascii_case(wort) {
        return None;
    }
    let rest = &s[wort.len()..];
    if rest.is_empty() {
        return Some(rest);
    }
    let r = rest.trim_start_matches([',', ':', ' ']);
    (r.len() < rest.len()).then_some(r)
}

/// Leifs Nachricht → eine Tat, wenn sie als Ganzes ein eindeutiger Kurzbefehl ist. Sonst None: Dann antwortet Edgar.
/// Bewusst eng: einzelne Wörter, die auch im Gespräch fallen („weiter“, „zurück“, „stopp“), gehören nicht dazu,
/// Fragen nie.
pub fn erkennen(roh: &str) -> Option<Tat> {
    erkennen_genau(roh).map(|(t, _)| t)
}

/// wie `erkennen`, dazu: War es ein einzelnes Wort („heute“, „pause“, „post“)? Solche Wörter sind auch Antworten –
/// hat Edgar gerade etwas gefragt, gehört Leifs Wort ihm (das entscheidet `einreihen`).
pub fn erkennen_genau(roh: &str) -> Option<(Tat, bool)> {
    if roh.contains('\n') || roh.chars().count() > 2100 {
        return None;
    }
    let ganz: String = roh.split_whitespace().collect::<Vec<_>>().join(" ");
    // „Edgar, pause bitte“
    let mut s = ganz.as_str();
    for anrede in ["hey edgar", "edgar", "bitte"] {
        if let Some(r) = vorn_weg(s, anrede) {
            s = r;
        }
    }
    // To-do und Notiz zuerst: Ihr Inhalt darf alles sein, auch eine Frage
    if let Some(t) = mit_inhalt(s) {
        return Some((t, false));
    }
    if s.ends_with('?') || s.chars().count() > 120 {
        return None;
    }
    let mut s = s.trim_end_matches(['.', '!']).trim_end();
    let ende = s.len().saturating_sub(" bitte".len());
    if s.get(ende..).is_some_and(|e| e.eq_ignore_ascii_case(" bitte")) {
        s = s[..ende].trim_end_matches(',').trim_end();
    }
    if s.is_empty() {
        return None;
    }
    let w: Vec<&str> = s.split(' ').collect();
    let k: Vec<String> = w.iter().map(|x| x.to_lowercase()).collect();
    let k: Vec<&str> = k.iter().map(String::as_str).collect();
    timer(&w, &k).or_else(|| befehl(&w, &k)).map(|t| (t, w.len() == 1))
}

/// „todo …“, „notiz …“ – der Inhalt bleibt, wie Leif ihn schreibt
fn mit_inhalt(s: &str) -> Option<Tat> {
    for p in ["todo", "to-do"] {
        if let Some(r) = vorn_weg(s, p) {
            // gesprochen endet der Satz mit einem Punkt – der gehört nicht in den Titel
            let r = r.strip_suffix('.').filter(|x| !x.ends_with('.')).unwrap_or(r).trim_end();
            let k = r.to_lowercase();
            // „todo liste“ meint die Karte, kein neues To-do
            if r.is_empty() || k.starts_with("liste") || ["zeigen", "anzeigen", "offen"].contains(&k.as_str()) {
                return None;
            }
            // „todo Milch abhaken“, „todo Steuer löschen“ meinen ein To-do, das es schon gibt – das macht Edgar
            let letztes = k.rsplit(' ').next().unwrap_or_default().trim_end_matches(['.', '!']);
            if ["abhaken", "abgehakt", "erledigt", "fertig", "löschen", "loeschen", "streichen"].contains(&letztes) {
                return None;
            }
            return (r.chars().count() <= 300).then(|| Tat::Todo(r.to_string()));
        }
    }
    let r = vorn_weg(s, "notiz")?;
    // „notiz zeigen“, „notiz vorlesen“ wollen eine Notiz sehen, keine neue schreiben
    let k = r.to_lowercase();
    if ["zeigen", "anzeigen", "vorlesen", "lesen", "öffnen", "oeffnen", "suchen", "löschen", "loeschen"].contains(&k.trim_end_matches(['.', '!'])) {
        return None;
    }
    (!r.is_empty() && r.chars().count() <= 2000).then(|| Tat::Notiz(r.to_string()))
}

enum Einheit {
    Mal(u32),
    Sekunden,
    Keine,
}

fn einheit(e: &str) -> Einheit {
    match e {
        "m" | "min" | "min." | "minute" | "minuten" => Einheit::Mal(1),
        "h" | "std" | "std." | "stunde" | "stunden" => Einheit::Mal(60),
        "s" | "sek" | "sek." | "sekunde" | "sekunden" => Einheit::Sekunden,
        _ => Einheit::Keine,
    }
}

/// „10“, „10 min“, „10m“, „1 h“, „90 minuten“ → (Minuten, verbrauchte Wörter). Sekunden kann der Kirchturm nicht.
fn dauer(k: &[&str]) -> Option<(u32, usize)> {
    let erstes = k.first()?;
    let ziffern: String = erstes.chars().take_while(|c| c.is_ascii_digit()).collect();
    if ziffern.is_empty() || ziffern.len() > 4 {
        return None;
    }
    let zahl: u32 = ziffern.parse().ok()?;
    let anhang = &erstes[ziffern.len()..];
    let (mal, n) = if anhang.is_empty() {
        match k.get(1).map(|e| einheit(e)) {
            Some(Einheit::Mal(m)) => (m, 2),
            Some(Einheit::Sekunden) => return None,
            _ => (1, 1),
        }
    } else {
        match einheit(anhang) {
            Einheit::Mal(m) => (m, 1),
            _ => return None,
        }
    };
    let minuten = zahl.checked_mul(mal)?;
    (1..=1440).contains(&minuten).then_some((minuten, n))
}

/// „timer 10“, „timer 25 min Nudeln“, „timer auf 1 h“, „10 min timer“
fn timer(w: &[&str], k: &[&str]) -> Option<Tat> {
    let n = k.len();
    if n >= 2 && k[n - 1] == "timer" {
        let (minuten, verbraucht) = dauer(&k[..n - 1])?;
        return (verbraucht == n - 1).then(|| Tat::Timer { minuten, titel: String::new() });
    }
    if n < 2 || k[0] != "timer" {
        return None;
    }
    let ab = if matches!(k[1], "auf" | "für" | "fuer") { 2 } else { 1 };
    let (minuten, verbraucht) = dauer(&k[ab..])?;
    let mut rest = ab + verbraucht;
    if k.get(rest).is_some_and(|x| matches!(*x, "für" | "fuer")) {
        rest += 1;
    }
    // „timer 10 uhr“, „timer 2 stunden 30 minuten“, „timer 1 min 30 sek“, „timer 25 min und dann …“ sind mehr als
    // eine Dauer mit Namen – das klärt Edgar
    if let Some(x) = k.get(rest) {
        if x.starts_with(|c: char| c.is_ascii_digit()) || matches!(*x, "uhr" | "und" | "dann" | "danach" | "später" | "spaeter") || !matches!(einheit(x), Einheit::Keine) {
            return None;
        }
    }
    let titel = w[rest..].join(" ");
    (titel.chars().count() <= 60).then_some(Tat::Timer { minuten, titel })
}

/// „wecker 7:30“, „wecker um 7 uhr“ – ohne „:“ oder „uhr“ ist es keine Uhrzeit
fn wecker(k: &[&str]) -> Option<Tat> {
    if k.first() != Some(&"wecker") || k.len() < 2 {
        return None;
    }
    let mut r = &k[1..];
    if matches!(r[0], "um" | "auf") {
        r = &r[1..];
    }
    let (zeit, uhr) = match r {
        [z] => (*z, false),
        [z, "uhr"] => (*z, true),
        _ => return None,
    };
    let (h, m) = match zeit.split_once([':', '.']) {
        Some((h, m)) => (h, m),
        None if uhr => (zeit, "00"),
        None => return None,
    };
    if h.is_empty() || h.len() > 2 || m.len() != 2 || !h.chars().chain(m.chars()).all(|c| c.is_ascii_digit()) {
        return None;
    }
    let (h, m): (u8, u8) = (h.parse().ok()?, m.parse().ok()?);
    (h < 24 && m < 60).then(|| Tat::Wecker(format!("{h:02}:{m:02}")))
}

/// eine Karte oder ein mitgeliefertes Widget beim Namen
fn zeigbar(k: &str) -> Option<Tat> {
    Some(match k {
        "heute" | "mein tag" => karte("heute"),
        "todos" | "to-dos" | "aufgaben" | "todo liste" | "todo-liste" | "todoliste" | "to-do-liste" | "to-do liste" | "offene todos" | "offene to-dos" => karte("todos"),
        "termine" | "kalender" => karte("termine"),
        "uhren" | "timer" | "wecker" | "kirchturm" => karte("uhren"),
        "fristen" | "abgaben" => karte("fristen"),
        "post" | "mails" | "mail" | "posteingang" => karte("post"),
        "freigaben" => karte("freigaben"),
        "gewohnheiten" => karte("gewohnheiten"),
        "bürgermeister" | "buergermeister" => karte("buergermeister"),
        "mixer" | "lautstärkemixer" | "lautstärke-mixer" | "lautstärke" => Tat::Widget("mixer".into()),
        "musik" | "musiksteuerung" | "player" => Tat::Widget("musik".into()),
        _ => return None,
    })
}

const FUELL: &[&str] = &["mach", "mal", "noch", "ein", "die", "den", "das", "bitte", "stell", "dreh", "es", "ihn", "sie"];
/// so kurz ist kein Programmname: „es“, „an“ träfen sonst irgendein Programm, in dessen Namen sie vorkommen
const MIN_ZIEL: usize = 3;
const ARTIKEL: &[&str] = &["mal", "mir", "bitte", "kurz", "den", "die", "das", "meine", "meinen", "mein"];

/// „lauter“, „etwas leiser“, „spotify leiser“, „lautstärke 40“, „spotify auf 30 %“, „discord stumm“
fn lautstaerke(k: &[&str]) -> Option<Tat> {
    let (letztes, davor) = k.split_last()?;
    let ziel = |rest: &[&str]| -> Option<Option<String>> {
        match rest {
            [] | ["musik"] | ["ton"] | ["lautstärke"] | ["alles"] => Some(None),
            [z] if (MIN_ZIEL..=40).contains(&z.chars().count()) => Some(Some(z.to_string())),
            _ => None,
        }
    };
    if matches!(*letztes, "lauter" | "leiser") {
        let mut schritt = 10i8;
        let mut rest = Vec::new();
        for x in davor {
            match *x {
                "etwas" | "bisschen" | "wenig" | "leicht" => schritt = 5,
                "viel" | "deutlich" | "stark" => schritt = 20,
                x if FUELL.contains(&x) => {}
                x => rest.push(x),
            }
        }
        let aendern = if *letztes == "lauter" { schritt } else { -schritt };
        return Some(Tat::Laut { ziel: ziel(&rest)?, wert: None, aendern: Some(aendern), stumm: None });
    }
    if *letztes == "stumm" && !davor.is_empty() {
        let rest: Vec<&str> = davor.iter().copied().filter(|x| !FUELL.contains(x)).collect();
        return Some(Tat::Laut { ziel: ziel(&rest)?, wert: None, aendern: None, stumm: Some(true) });
    }
    // eine Zahl am Ende, gern mit „%“ oder „prozent“
    let (zahl, kopf) = match k {
        [kopf @ .., z, "%" | "prozent"] => (*z, kopf),
        [kopf @ .., z] => (z.strip_suffix('%').unwrap_or(*z), kopf),
        [] => return None,
    };
    if zahl.is_empty() || zahl.len() > 3 || !zahl.chars().all(|c| c.is_ascii_digit()) {
        return None;
    }
    let wert: u8 = zahl.parse().ok().filter(|w| *w <= 100)?;
    match kopf {
        ["lautstärke"] | ["lautstärke", "auf"] | ["ton", "auf"] | ["musik", "auf"] => Some(laut(None, Some(wert), None, None)),
        [z, "auf"] if !FUELL.contains(z) && (MIN_ZIEL..=40).contains(&z.chars().count()) => Some(laut(Some(*z), Some(wert), None, None)),
        _ => None,
    }
}

/// „zeig mixer“, „zeig mir die todos“, „zeige mein wetter“
fn zeigen(k: &[&str]) -> Option<Tat> {
    if !matches!(k.first(), Some(&"zeig") | Some(&"zeige")) {
        return None;
    }
    let rest: Vec<&str> = k[1..].iter().copied().skip_while(|x| ARTIKEL.contains(x)).collect();
    let x = rest.join(" ");
    if x.is_empty() || x.chars().count() > 60 {
        return None;
    }
    zeigbar(&x).or(Some(Tat::Zeigen(x)))
}

/// „hol spotify“, „spotify nach vorn“, „wechsel zu discord“, „minimiere steam“
fn fenster(k: &[&str]) -> Option<Tat> {
    use FensterTat::*;
    let f = |name: &[&str], tat: FensterTat| {
        let n = name.join(" ");
        (!n.is_empty() && n.chars().count() <= 60).then(|| Tat::Fenster { fenster: n, tat })
    };
    let enden: &[(&[&str], FensterTat)] = &[
        (&["nach", "vorn"][..], Vorn),
        (&["nach", "vorne"][..], Vorn),
        (&["in", "den", "vordergrund"][..], Vorn),
        (&["her"][..], Vorn),
        (&["minimieren"][..], Minimieren),
        (&["maximieren"][..], Maximieren),
        (&["nach", "links"][..], Links),
        (&["nach", "rechts"][..], Rechts),
    ];
    if k.first() == Some(&"hol") {
        let mut r = &k[1..];
        if r.first() == Some(&"mir") {
            r = &r[1..];
        }
        let r = enden.iter().filter(|(_, t)| *t == Vorn).find_map(|(e, _)| r.strip_suffix(*e)).unwrap_or(r);
        return f(r, Vorn);
    }
    for (anfang, tat) in [(&["wechsel", "zu"][..], Vorn), (&["wechsle", "zu"][..], Vorn), (&["minimiere"][..], Minimieren), (&["maximiere"][..], Maximieren)] {
        if let Some(r) = k.strip_prefix(anfang) {
            return f(r, tat);
        }
    }
    // „her“ allein am Ende ist zu wenig („komm mal her“)
    enden.iter().filter(|(e, _)| *e != ["her"]).find_map(|(e, t)| k.strip_suffix(*e).and_then(|r| f(r, *t)))
}

/// sieht `x` (in Leifs Schreibweise) wie eine Adresse aus? → mit https davor
fn adresse(x: &str) -> Option<String> {
    if x.contains(' ') || x.len() > 500 {
        return None;
    }
    if x.get(..8).is_some_and(|a| a.eq_ignore_ascii_case("https://")) {
        return Some(x.to_string());
    }
    let rechner = x.split(['/', '?', '#']).next().unwrap_or(x).to_lowercase();
    let (name, endung) = rechner.rsplit_once('.')?;
    let endung_ok = ENDUNGEN.contains(&endung) || (ENDUNGEN_AUCH_DATEI.contains(&endung) && name.strip_prefix("www.").is_some_and(|n| !n.is_empty()));
    let ok = !name.is_empty() && name.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '.') && endung_ok;
    ok.then(|| format!("https://{x}"))
}

/// „start steam“, „starte dota 2“, „discord starten“, „öffne youtube.com“, „öffne die todos“
fn starten(w: &[&str], k: &[&str]) -> Option<Tat> {
    let n = k.len();
    let (von, bis, oeffnen) = match (k.first().copied(), k.last().copied()) {
        (Some("start" | "starte"), _) => (1, n, false),
        (Some("öffne" | "oeffne"), _) => (1, n, true),
        (_, Some("starten")) => (0, n - 1, false),
        (_, Some("öffnen")) => (0, n - 1, true),
        _ => return None,
    };
    let mut von = von;
    while von < bis && ["den", "die", "das", "mal", "bitte"].contains(&k[von]) {
        von += 1;
    }
    if von >= bis || bis - von > 4 {
        return None;
    }
    let klein = k[von..bis].join(" ");
    let name = w[von..bis].join(" ");
    if oeffnen {
        if let Some(t) = zeigbar(&klein) {
            return Some(t);
        }
        if let Some(a) = adresse(&name) {
            return Some(Tat::Seite(a));
        }
    } else if klein == "musik" {
        return Some(Tat::Medien(MedienTat::Spielen));
    }
    (name.chars().count() <= 60).then_some(Tat::Programm { id: None, name })
}

fn befehl(w: &[&str], k: &[&str]) -> Option<Tat> {
    use MedienTat::*;
    let ganz = k.join(" ");
    let fest = match ganz.as_str() {
        "pause" | "pausieren" | "pausiere" | "musik pause" | "musik pausieren" | "pausiere die musik" | "musik aus" | "musik stopp" | "musik stoppen" | "musik anhalten" => Tat::Medien(Pause),
        "play" | "abspielen" | "weiterspielen" | "musik an" | "musik weiter" | "musik abspielen" | "musik weiterspielen" | "spiel weiter" => Tat::Medien(Spielen),
        "skip" | "nächstes lied" | "nächster song" | "nächster titel" | "nächsten song" | "nächsten titel" | "lied weiter" | "überspringen" | "lied überspringen" | "song überspringen" => Tat::Medien(Weiter),
        "vorheriges lied" | "voriges lied" | "letztes lied" | "lied zurück" | "vorheriger song" | "vorheriger titel" | "song zurück" | "titel zurück" => Tat::Medien(Zurueck),
        "stumm" | "ton aus" | "mute" | "stummschalten" | "stumm schalten" => laut(None, None, None, Some(true)),
        "ton an" | "stumm aus" | "unmute" | "ton wieder an" | "nicht mehr stumm" => laut(None, None, None, Some(false)),
        "pomodoro" | "pomodoro starten" | "pomodoro start" | "start pomodoro" | "starte pomodoro" | "starte einen pomodoro" | "starte den pomodoro" => Tat::Pomodoro,
        "bühne leer" | "bühne frei" | "bühne leeren" | "bühne aus" | "bühne abräumen" | "räum ab" | "räum die bühne ab" => Tat::BuehneLeer,
        _ => return wecker(k).or_else(|| zeigbar(&ganz)).or_else(|| lautstaerke(k)).or_else(|| zeigen(k)).or_else(|| fenster(k)).or_else(|| starten(w, k)),
    };
    Some(fest)
}

// ---------------------------------------------------------------- Knöpfe

fn fenster_wort(t: FensterTat) -> &'static str {
    match t {
        FensterTat::Vorn => "vorn",
        FensterTat::Minimieren => "minimieren",
        FensterTat::Maximieren => "maximieren",
        FensterTat::Normal => "normal",
        FensterTat::Links => "links",
        FensterTat::Rechts => "rechts",
    }
}

fn medien_wort(t: MedienTat) -> &'static str {
    match t {
        MedienTat::Spielen => "spielen",
        MedienTat::Pause => "pause",
        MedienTat::Umschalten => "umschalten",
        MedienTat::Weiter => "weiter",
        MedienTat::Zurueck => "zurueck",
        MedienTat::Stopp => "stopp",
    }
}

fn minuten_wort(m: u32) -> String {
    match m {
        1 => "1 Minute".into(),
        m if m % 60 == 0 && m >= 120 => format!("{} Stunden", m / 60),
        60 => "1 Stunde".into(),
        m => format!("{m} Minuten"),
    }
}

/// kurzer Text aus einem Schritt: ohne Steuer- und unsichtbare Zeichen, begrenzt
fn kurz(v: &Value, feld: &str, hoechstens: usize) -> Result<Option<String>, String> {
    let Some(t) = v.get(feld).filter(|t| !t.is_null()) else { return Ok(None) };
    let t: String = t.as_str().ok_or(format!("{feld}: Text erwartet"))?.chars().filter(|c| !unsichtbar(*c)).collect();
    let t = t.trim();
    if t.chars().count() > hoechstens {
        return Err(format!("{feld}: höchstens {hoechstens} Zeichen"));
    }
    Ok((!t.is_empty()).then(|| t.to_string()))
}

fn pflicht(v: &Value, feld: &str, hoechstens: usize) -> Result<String, String> {
    kurz(v, feld, hoechstens)?.ok_or(format!("{feld} fehlt"))
}

impl Tat {
    /// ein Schritt eines Knopfs, wie Edgar ihn vorschlägt → geprüfte Tat (nichts Unbekanntes kommt durch)
    pub fn aus_schritt(v: &Value) -> Result<Tat, String> {
        let zahl = |feld: &str, von: i64, bis: i64| -> Result<Option<i64>, String> {
            match v.get(feld).filter(|z| !z.is_null()) {
                None => Ok(None),
                Some(z) => z.as_i64().filter(|z| (von..=bis).contains(z)).map(Some).ok_or(format!("{feld}: ganze Zahl von {von} bis {bis}")),
            }
        };
        Ok(match v["art"].as_str().unwrap_or_default() {
            "medien" => Tat::Medien(v["tat"].as_str().and_then(MedienTat::lesen).ok_or("medien: tat = pause, spielen, umschalten, weiter, zurueck oder stopp")?),
            "lautstaerke" => {
                let ziel = kurz(v, "ziel", 40)?.map(|z| z.to_lowercase()).filter(|z| z != "gesamt");
                if ziel.as_ref().is_some_and(|z| z.chars().count() < MIN_ZIEL) {
                    return Err(format!("lautstaerke: ziel mit mindestens {MIN_ZIEL} Zeichen (oder weglassen für alles zusammen)"));
                }
                let wert = zahl("wert", 0, 100)?.map(|w| w as u8);
                let aendern = zahl("aendern", -100, 100)?.map(|a| a as i8);
                let stumm = v.get("stumm").and_then(|s| s.as_bool());
                if wert.is_none() && aendern.is_none() && stumm.is_none() {
                    return Err("lautstaerke: wert, aendern oder stumm fehlt".into());
                }
                Tat::Laut { ziel, wert, aendern, stumm }
            }
            "karte" => {
                let art = pflicht(v, "karte", 20)?;
                if art == "tafel" || !mcp::KARTEN.contains(&art.as_str()) {
                    return Err("karte: heute, todos, termine, uhren, fristen, post, freigaben, gewohnheiten oder buergermeister".into());
                }
                Tat::Karte(art)
            }
            "widget" => Tat::Widget(pflicht(v, "name", 40).ok().filter(|n| widgets::name_ok(n)).ok_or("widget: name eines Widgets")?),
            "programm" => Tat::Programm { id: Some(pflicht(v, "id", 300)?), name: kurz(v, "name", 80)?.unwrap_or_default() },
            "seite" => Tat::Seite(griffe::adresse_pruefen(&pflicht(v, "adresse", MAX_SCHRITT_ADRESSE)?, None)?),
            "fenster" => {
                let tat = match kurz(v, "tat", 20)? {
                    Some(t) => FensterTat::lesen(&t).ok_or("fenster: tat = vorn, minimieren, maximieren, normal, links oder rechts")?,
                    None => FensterTat::Vorn,
                };
                Tat::Fenster { fenster: pflicht(v, "fenster", 60)?.to_lowercase(), tat }
            }
            "timer" => Tat::Timer { minuten: zahl("minuten", 1, 1440)?.ok_or("timer: minuten fehlt")? as u32, titel: kurz(v, "titel", 60)?.unwrap_or_default() },
            "pomodoro" => Tat::Pomodoro,
            "todo" => Tat::Todo(pflicht(v, "text", MAX_SCHRITT_TEXT)?),
            "notiz" => Tat::Notiz(pflicht(v, "text", MAX_SCHRITT_TEXT)?),
            "nachricht" => Tat::Nachricht(pflicht(v, "text", MAX_SCHRITT_TEXT)?),
            "warten" => Tat::Warten(zahl("sekunden", 1, MAX_WARTEN_S as i64)?.ok_or("warten: sekunden fehlt")? as u8),
            _ => return Err("art: medien, lautstaerke, karte, widget, programm, seite, fenster, timer, pomodoro, todo, notiz, nachricht oder warten".into()),
        })
    }

    /// die Tat als Schritt – so steht sie in knoepfe.json (und nur so)
    pub fn schritt(&self) -> Value {
        match self {
            Tat::Medien(t) => json!({ "art": "medien", "tat": medien_wort(*t) }),
            Tat::Laut { ziel, wert, aendern, stumm } => {
                let mut v = json!({ "art": "lautstaerke" });
                if let Some(z) = ziel {
                    v["ziel"] = json!(z);
                }
                if let Some(w) = wert {
                    v["wert"] = json!(w);
                }
                if let Some(a) = aendern {
                    v["aendern"] = json!(a);
                }
                if let Some(s) = stumm {
                    v["stumm"] = json!(s);
                }
                v
            }
            Tat::Karte(k) => json!({ "art": "karte", "karte": k }),
            Tat::Widget(n) | Tat::Zeigen(n) => json!({ "art": "widget", "name": n }),
            Tat::BuehneLeer => json!({ "art": "buehne_leer" }),
            Tat::Programm { id, name } => json!({ "art": "programm", "id": id, "name": name }),
            Tat::Seite(a) => json!({ "art": "seite", "adresse": a }),
            Tat::Fenster { fenster, tat } => json!({ "art": "fenster", "fenster": fenster, "tat": fenster_wort(*tat) }),
            Tat::Timer { minuten, titel } => json!({ "art": "timer", "minuten": minuten, "titel": titel }),
            Tat::Wecker(z) => json!({ "art": "wecker", "zeit": z }),
            Tat::Pomodoro => json!({ "art": "pomodoro" }),
            Tat::Todo(t) => json!({ "art": "todo", "text": t }),
            Tat::Notiz(t) => json!({ "art": "notiz", "text": t }),
            Tat::Nachricht(t) => json!({ "art": "nachricht", "text": t }),
            Tat::Warten(s) => json!({ "art": "warten", "sekunden": s }),
        }
    }

    /// was die Tat tut, in Worten – so sieht Leif einen Knopf, bevor er ihn anlegt (vom Programm, nicht von Edgar)
    pub fn worte(&self) -> String {
        match self {
            Tat::Medien(t) => format!(
                "Musik: {}",
                match t {
                    MedienTat::Spielen => "abspielen",
                    MedienTat::Pause => "Pause",
                    MedienTat::Umschalten => "Pause/Weiter",
                    MedienTat::Weiter => "nächstes Lied",
                    MedienTat::Zurueck => "vorheriges Lied",
                    MedienTat::Stopp => "Stopp",
                }
            ),
            Tat::Laut { ziel, wert, aendern, stumm } => {
                let wer = ziel.as_deref().map(|z| format!("„{z}“")).unwrap_or_else(|| "Lautstärke".into());
                let mut teile = Vec::new();
                if let Some(w) = wert {
                    teile.push(format!("auf {w} %"));
                }
                if let Some(a) = aendern {
                    teile.push(if *a >= 0 { format!("{a} lauter") } else { format!("{} leiser", -(*a as i16)) });
                }
                if let Some(s) = stumm {
                    teile.push(if *s { "stumm".into() } else { "Ton an".into() });
                }
                format!("{wer} {}", teile.join(", "))
            }
            Tat::Karte(k) => format!("Karte „{}“ zeigen", karten_titel(k)),
            Tat::Widget(n) | Tat::Zeigen(n) => format!("Widget „{n}“ zeigen"),
            Tat::BuehneLeer => "Bühne abräumen".into(),
            Tat::Programm { id, name } => format!("{} starten", if name.is_empty() { id.as_deref().unwrap_or("Programm") } else { name }),
            Tat::Seite(a) => format!("Seite öffnen: {a}"),
            Tat::Fenster { fenster, tat } => format!("Fenster „{fenster}“: {}", tat.wort()),
            Tat::Timer { minuten, titel } if titel.is_empty() => format!("Timer {}", minuten_wort(*minuten)),
            Tat::Timer { minuten, titel } => format!("Timer {} („{titel}“)", minuten_wort(*minuten)),
            Tat::Wecker(z) => format!("Wecker um {z}"),
            Tat::Pomodoro => "Pomodoro starten".into(),
            Tat::Todo(t) => format!("To-do anlegen: „{t}“"),
            Tat::Notiz(t) => format!("Notiz schreiben: „{t}“"),
            Tat::Nachricht(t) => format!("Edgar schreiben: „{t}“"),
            Tat::Warten(s) => format!("{s} s warten"),
        }
    }
}

/// ein Knopf auf Leifs Griffbrett
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct Knopf {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub titel: String,
    /// geprüfte Schritte, jeder in der Form von `Tat::schritt`
    #[serde(default)]
    pub schritte: Vec<Value>,
}

impl Knopf {
    pub fn taten(&self) -> Vec<Tat> {
        self.schritte.iter().filter_map(|s| Tat::aus_schritt(s).ok()).collect()
    }
    /// fürs Fenster: Titel und, was er tut, in Worten
    pub fn anzeige(&self, eigen: bool) -> Value {
        let taten = self.taten();
        // legt der Knopf etwas auf die Bühne? Dann macht das Fenster ihr vorher Platz (wie bei Leifs Klick auf eine Karte)
        let buehne = taten.iter().any(|t| matches!(t, Tat::Karte(_) | Tat::Widget(_) | Tat::Zeigen(_) | Tat::BuehneLeer | Tat::Timer { .. } | Tat::Wecker(_) | Tat::Pomodoro));
        json!({ "id": self.id, "titel": self.titel, "eigen": eigen, "buehne": buehne, "schritte": taten.iter().map(Tat::worte).collect::<Vec<_>>() })
    }
}

/// gleicher Titel → gleiche Kennung: Ein neuer Knopf mit dem Namen eines alten ersetzt ihn (FNV-1a wie regeln_merkmal)
fn knopf_id(titel: &str) -> String {
    let h = titel.to_lowercase().bytes().fold(0xcbf2_9ce4_8422_2325u64, |h, b| (h ^ b as u64).wrapping_mul(0x0000_0100_0000_01b3));
    format!("eigen-{h:016x}")
}

/// Edgars Vorschlag (oder eine Zeile aus knoepfe.json) → geprüfter Knopf. Hier ohne Blick auf den PC: Ob es die
/// Programme und Widgets gibt, prüft `vorschlag`.
pub fn knopf_pruefen(a: &Value) -> Result<Knopf, String> {
    let titel = pflicht(a, "titel", MAX_TITEL).map_err(|e| format!("{e} (ein, zwei Wörter – der Knopf ist klein)"))?;
    let roh = a["schritte"].as_array().filter(|s| !s.is_empty()).ok_or("schritte fehlt (eine Liste)")?;
    if roh.len() > MAX_SCHRITTE {
        return Err(format!("Höchstens {MAX_SCHRITTE} Schritte."));
    }
    let mut taten = Vec::new();
    for (i, s) in roh.iter().enumerate() {
        taten.push(Tat::aus_schritt(s).map_err(|e| format!("Schritt {}: {e}", i + 1))?);
    }
    let warten: u64 = taten.iter().map(|t| if let Tat::Warten(s) = t { *s as u64 } else { 0 }).sum();
    if warten > MAX_WARTEN_GESAMT_S {
        return Err(format!("Zusammen höchstens {MAX_WARTEN_GESAMT_S} s warten."));
    }
    if taten.iter().all(|t| matches!(t, Tat::Warten(_))) {
        return Err("Ein Knopf, der nur wartet, tut nichts.".into());
    }
    // jede Nachricht startet einen eigenen Zug bei Edgar – eine je Knopf
    if taten.iter().filter(|t| matches!(t, Tat::Nachricht(_))).count() > 1 {
        return Err("Höchstens eine Nachricht an Edgar je Knopf.".into());
    }
    // ein eigener Knopf, der wie ein fester heißt, sähe aus wie der feste und täte etwas anderes
    if eingebaut().iter().any(|k| k.titel.to_lowercase() == titel.to_lowercase()) {
        return Err(format!("titel: „{titel}“ heißt schon ein fester Knopf – nimm einen anderen Namen."));
    }
    Ok(Knopf { id: knopf_id(&titel), titel, schritte: taten.iter().map(Tat::schritt).collect() })
}

/// Edgars Vorschlag gegen diesen PC geprüft: Programme nur aus der Liste (ihr Name kommt von dort, nicht von Edgar),
/// nichts Gesperrtes, Widgets müssen da sein. Dieselbe Prüfung läuft im MCP-Prozess (für Edgars Antwort) und in der
/// App (für das, was Leif zu sehen bekommt).
pub fn vorschlag(a: &Value, programme: &[Programm], o: &Ordner) -> Result<Knopf, String> {
    let k = knopf_pruefen(a)?;
    let eigene = eigene_sperrliste(o);
    let konto: konfig::Konto = konfig::lesen(&o.konto());
    let taten = k
        .taten()
        .into_iter()
        .enumerate()
        .map(|(i, t)| -> Result<Tat, String> {
            let nr = i + 1;
            Ok(match t {
                Tat::Programm { id, .. } => {
                    let p = programme.iter().find(|p| Some(&p.id) == id.as_ref()).ok_or(format!("Schritt {nr}: unbekannte id – nimm eine aus pc_programme."))?;
                    if gesperrt(&p.name, "", &eigene).is_some() {
                        return Err(format!("Schritt {nr}: gesperrt."));
                    }
                    Tat::Programm { id, name: p.name.chars().filter(|c| !unsichtbar(*c)).take(80).collect() }
                }
                // die Schnittstelle des Dorfs öffnet kein Knopf – das fällt schon hier auf, nicht erst beim Tippen
                Tat::Seite(ref a) => {
                    griffe::adresse_pruefen(a, konto.dorf.as_deref()).map_err(|e| format!("Schritt {nr}: {e}"))?;
                    t
                }
                Tat::Widget(ref n) if widgets::lesen(o, n).is_none() => return Err(format!("Schritt {nr}: Das Widget „{n}“ gibt es nicht.")),
                Tat::Fenster { ref fenster, .. } if gesperrt(fenster, fenster, &eigene).is_some() => return Err(format!("Schritt {nr}: gesperrt.")),
                Tat::Laut { ziel: Some(ref z), .. } if gesperrt(z, "", &eigene).is_some() => return Err(format!("Schritt {nr}: gesperrt.")),
                t => t,
            })
        })
        .collect::<Result<Vec<_>, _>>()?;
    Ok(Knopf { schritte: taten.iter().map(Tat::schritt).collect(), ..k })
}

/// die vier Knöpfe, die immer da sind
pub fn eingebaut() -> Vec<Knopf> {
    let k = |id: &str, titel: &str, schritt: Value| Knopf { id: id.into(), titel: titel.into(), schritte: vec![schritt] };
    vec![
        k("heute", "Heute", json!({ "art": "karte", "karte": "heute" })),
        k("todos", "To-dos", json!({ "art": "karte", "karte": "todos" })),
        k("pomodoro", "Pomodoro", json!({ "art": "pomodoro" })),
        k("buergermeister", "Bürgermeister", json!({ "art": "karte", "karte": "buergermeister" })),
    ]
}

fn datei(o: &Ordner) -> std::path::PathBuf {
    o.0.join("knoepfe.json")
}

/// Leifs eigene Knöpfe. Jede Zeile wird beim Lesen neu geprüft – was nicht (mehr) gültig ist, gibt es nicht.
pub fn eigene(o: &Ordner) -> Vec<Knopf> {
    let roh: Vec<Value> = konfig::lesen(&datei(o));
    roh.iter()
        .filter_map(|v| {
            let k = knopf_pruefen(v).ok()?;
            // Programmnamen stammen aus der geprüften Liste von damals – sie bleiben, wie sie gespeichert sind
            let schritte = v["schritte"].as_array()?;
            let schritte = k.schritte.iter().zip(schritte).map(|(neu, alt)| if neu["art"] == "programm" { json!({ "art": "programm", "id": neu["id"], "name": kurz(alt, "name", 80).ok().flatten().unwrap_or_default() }) } else { neu.clone() }).collect();
            Some(Knopf { schritte, ..k })
        })
        .take(MAX_KNOEPFE)
        .collect()
}

/// alle Knöpfe in der Reihenfolge des Griffbretts: erst die festen, dann Leifs
pub fn alle(o: &Ordner) -> Vec<(Knopf, bool)> {
    eingebaut().into_iter().map(|k| (k, false)).chain(eigene(o).into_iter().map(|k| (k, true))).collect()
}

pub fn finden(o: &Ordner, id: &str) -> Option<Knopf> {
    alle(o).into_iter().map(|(k, _)| k).find(|k| k.id == id)
}

/// Leif hat „Anlegen“ getippt. Ok(true) = hat einen Knopf gleichen Namens ersetzt.
pub fn speichern(o: &Ordner, k: &Knopf) -> Result<bool, String> {
    let mut liste = eigene(o);
    let ersetzt = liste.iter().position(|x| x.id == k.id);
    match ersetzt {
        Some(i) => liste[i] = k.clone(),
        None if liste.len() >= MAX_KNOEPFE => return Err(format!("Das Griffbrett hat schon {MAX_KNOEPFE} eigene Knöpfe – erst einen löschen (Einstellungen).")),
        None => liste.push(k.clone()),
    }
    konfig::schreiben(&datei(o), &liste)?;
    Ok(ersetzt.is_some())
}

pub fn loeschen(o: &Ordner, id: &str) -> Result<(), String> {
    let mut liste = eigene(o);
    let vorher = liste.len();
    liste.retain(|k| k.id != id);
    if liste.len() == vorher {
        return Err("Diesen Knopf gibt es nicht.".into());
    }
    konfig::schreiben(&datei(o), &liste)
}

// ---------------------------------------------------------------- ausführen

pub struct Umfeld<'a> {
    pub pc: &'a mut dyn Pc,
    pub netz: Option<&'a dyn Netz>,
    pub o: &'a Ordner,
    /// Leif sitzt nicht davor (Nachricht per Telegram): Bühne und Fenster sieht er nicht – das beantwortet Edgar
    pub fern: bool,
}

/// was eine Tat (oder ein Knopf) bewirkt hat
#[derive(Debug, Default, PartialEq)]
pub struct Ergebnis {
    /// kurze Zeile für Leif (ohne Punkt am Ende – mehrere stehen mit „ · “ nebeneinander)
    pub text: String,
    /// Some(None) = Bühne abräumen, Some(Some(k)) = diese Karte zeigen
    pub buehne: Option<Option<Value>>,
    /// geht als Nachricht an Edgar
    pub nachricht: Option<String>,
}

#[derive(Debug, PartialEq)]
pub enum Ausgang {
    Getan(Ergebnis),
    /// nicht eindeutig oder hier nicht zu machen – Edgar soll es sich ansehen
    AnEdgar,
}

fn getan(text: impl Into<String>) -> Result<Ausgang, String> {
    Ok(Ausgang::Getan(Ergebnis { text: text.into(), ..Default::default() }))
}

fn auf_buehne(karte: Option<Value>, text: impl Into<String>) -> Result<Ausgang, String> {
    Ok(Ausgang::Getan(Ergebnis { text: text.into(), buehne: Some(karte), nachricht: None }))
}

fn uhren_karte(u: &Umfeld, text: String) -> Result<Ausgang, String> {
    // unterwegs sieht Leif die Bühne nicht – die Tat ist trotzdem getan
    if u.fern {
        return getan(text);
    }
    auf_buehne(Some(json!({ "art": "uhren", "titel": "", "text": null, "chatId": null })), text)
}

/// Die Griffe (griffe.rs) melden Fehler in Worten für Edgar („frag Leif …“). In der Sofort-Spur liest sie Leif selbst.
fn fuer_leif(f: String) -> String {
    match f.as_str() {
        griffe::F_NOTAUS => "Gerade war Not-Aus – eine Minute lang fasst das Programm nichts an.".into(),
        griffe::F_FENSTER_GESPERRT | griffe::F_PROGRAMM_GESPERRT => "Gesperrt – das fasst das Programm nicht an.".into(),
        griffe::F_VIELE_SEITEN => "Das waren eben schon viele Seiten – kurz warten.".into(),
        griffe::F_KEIN_TON => "Dieses Programm spielt gerade keinen Ton.".into(),
        _ => f,
    }
}

fn dorf<'a>(u: &Umfeld<'a>) -> Result<&'a dyn Netz, String> {
    u.netz.ok_or("Edgar ist nicht mit dem Dorf gekoppelt (Einstellungen).".to_string())
}

/// Programm nach Namen, wie Leif ihn tippt: genau dieser Name – sonst das eine, in dessen Namen jedes Wort vorkommt.
/// Passen verschiedene, entscheidet Edgar (None).
fn programm_finden(alle: &[Programm], name: &str) -> Option<Programm> {
    let q = name.to_lowercase();
    let mut treffer: Vec<&Programm> = alle.iter().filter(|p| p.name.to_lowercase() == q).collect();
    if treffer.is_empty() {
        let teile = |t: &str| t.split(|c: char| !c.is_alphanumeric()).filter(|x| !x.is_empty()).map(String::from).collect::<Vec<_>>();
        let woerter = teile(&q);
        if woerter.is_empty() {
            return None;
        }
        treffer = alle.iter().filter(|p| woerter.iter().all(|w| teile(&p.name.to_lowercase()).contains(w))).collect();
    }
    let erstes = treffer.first()?;
    treffer.iter().all(|p| p.name.eq_ignore_ascii_case(&erstes.name)).then(|| (*erstes).clone())
}

/// Eine Tat ausführen. Err = es ging nicht (Leif erfährt den Grund), AnEdgar = das ist nichts für die Sofort-Spur.
pub fn ausfuehren(u: &mut Umfeld, tat: &Tat) -> Result<Ausgang, String> {
    let eigene = eigene_sperrliste(u.o);
    match tat {
        Tat::Medien(t) => {
            griffe::notaus_ruhe(u.o).map_err(fuer_leif)?;
            u.pc.medien(*t)?;
            haende::protokollieren(u.o, "medien", &format!("{} (Sofort)", t.wort()), None);
            getan(tat.worte())
        }
        Tat::Laut { ziel, wert, aendern, stumm } => {
            let ziel = match ziel {
                None => "gesamt".to_string(),
                // ein Wort wie „es“ träfe irgendein Programm – das ist kein Ziel (auch nicht aus einem alten Knopf)
                Some(wort) if wort.chars().count() < MIN_ZIEL => return Ok(Ausgang::AnEdgar),
                Some(wort) => {
                    let Ok(m) = u.pc.mixer() else { return Ok(Ausgang::AnEdgar) };
                    // genau dieser Regler – sonst der eine, in dessen Namen das Wort vorkommt
                    let frei: Vec<_> = m.programme.iter().filter(|r| gesperrt(&r.name, "", &eigene).is_none()).collect();
                    let passt: Vec<_> = frei.iter().filter(|r| r.name.to_lowercase().contains(wort.as_str())).collect();
                    match (frei.iter().find(|r| r.id == *wort), passt.as_slice()) {
                        (Some(r), _) => r.id.clone(),
                        (None, [r]) => r.id.clone(),
                        _ => return Ok(Ausgang::AnEdgar),
                    }
                }
            };
            let mut a = json!({ "ziel": ziel });
            if let Some(w) = wert {
                a["wert"] = json!(w);
            }
            if let Some(d) = aendern {
                a["aendern"] = json!(d);
            }
            if let Some(s) = stumm {
                a["stumm"] = json!(s);
            }
            let (protokoll, _) = griffe::laut_stellen(u.pc, u.o, &a).map_err(fuer_leif)?;
            haende::protokollieren(u.o, "lautstaerke", &format!("{protokoll} (Sofort)"), None);
            getan(format!("Lautstärke: {protokoll}"))
        }
        Tat::Karte(_) | Tat::Widget(_) | Tat::Zeigen(_) | Tat::BuehneLeer | Tat::Fenster { .. } if u.fern => Ok(Ausgang::AnEdgar),
        Tat::Karte(art) => auf_buehne(Some(json!({ "art": art, "titel": "", "text": null, "chatId": null })), format!("Auf der Bühne: {}", karten_titel(art))),
        Tat::Widget(name) => match widgets::karte(u.o, &json!({ "art": "widget", "name": name })) {
            Some(k) => {
                let titel = k["titel"].as_str().unwrap_or(name).to_string();
                auf_buehne(Some(k), format!("Auf der Bühne: {titel}"))
            }
            None => Err(format!("Das Widget „{name}“ gibt es nicht (mehr).")),
        },
        Tat::Zeigen(x) => {
            let passt: Vec<_> = widgets::liste(u.o).into_iter().filter(|w| w.name == *x || w.meta.titel.to_lowercase() == *x).collect();
            match passt.as_slice() {
                [w] => ausfuehren(u, &Tat::Widget(w.name.clone())),
                _ => Ok(Ausgang::AnEdgar),
            }
        }
        Tat::BuehneLeer => auf_buehne(None, "Bühne ist leer"),
        Tat::Programm { id, name } => {
            let alle: Vec<Programm> = u.pc.programme().into_iter().filter(|p| gesperrt(&p.name, "", &eigene).is_none()).collect();
            let p = match id {
                Some(id) => alle.iter().find(|p| p.id == *id).cloned().ok_or(format!("„{name}“ finde ich auf diesem PC nicht (mehr)."))?,
                None => match programm_finden(&alle, name) {
                    Some(p) => p,
                    None => return Ok(Ausgang::AnEdgar),
                },
            };
            griffe::notaus_ruhe(u.o).map_err(fuer_leif)?;
            let seit = haende::jetzt().saturating_sub(60_000);
            let eben = haende::protokoll_lesen(u.o, 60).iter().filter(|z| z["tat"] == "starten" && z["zeit"].as_u64().is_some_and(|t| t >= seit)).count();
            if eben >= MAX_STARTS_JE_MINUTE {
                return Err("Das waren eben schon viele Programme – kurz warten.".into());
            }
            u.pc.starten(&p)?;
            haende::protokollieren(u.o, "starten", &format!("{} (Sofort)", p.name), None);
            getan(format!("{} wird gestartet", p.name))
        }
        Tat::Seite(a) => {
            let rechner = griffe::seite_oeffnen(u.pc, u.o, a, Some("Sofort")).map_err(fuer_leif)?;
            getan(format!("{rechner} ist im Browser offen"))
        }
        Tat::Fenster { fenster, tat } => match griffe::fenster_stellen(u.pc, u.o, fenster, *tat, true).map_err(fuer_leif)? {
            Some(w) => getan(format!("{}: {}", griffe::programm_name(&w.app), tat.wort())),
            None => Ok(Ausgang::AnEdgar),
        },
        Tat::Timer { minuten, titel } => {
            let mut b = json!({ "aktion": "timer", "minuten": minuten });
            if !titel.is_empty() {
                b["titel"] = json!(titel);
            }
            dorf(u)?.post("api/geraet/kirchturm", b)?;
            uhren_karte(u, format!("Timer läuft: {}", minuten_wort(*minuten)))
        }
        Tat::Wecker(zeit) => {
            dorf(u)?.post("api/geraet/kirchturm", json!({ "aktion": "wecker", "zeit": zeit }))?;
            uhren_karte(u, format!("Wecker steht auf {zeit}"))
        }
        Tat::Pomodoro => {
            let d = dorf(u)?;
            // „pomodoro“ beginnt im Kirchturm eine neue Arbeitsphase – auch mitten in einer laufenden, deren Fokuszeit
            // dann nirgends gezählt wäre. Läuft schon einer, bleibt er; ein angehaltener geht weiter.
            let stand = d.get("api/geraet/kirchturm")?;
            let laufender = stand["laufend"].as_array().and_then(|l| l.iter().find(|x| x["art"] == "pomodoro"));
            match laufender.map(|p| p["pausiert"].as_bool().unwrap_or(false)) {
                None => {
                    d.post("api/geraet/kirchturm", json!({ "aktion": "pomodoro" }))?;
                    uhren_karte(u, "Pomodoro läuft".into())
                }
                Some(true) => {
                    d.post("api/geraet/kirchturm", json!({ "aktion": "weiter", "id": "pomodoro" }))?;
                    uhren_karte(u, "Pomodoro läuft weiter".into())
                }
                Some(false) => uhren_karte(u, "Pomodoro läuft schon".into()),
            }
        }
        Tat::Todo(text) => {
            let r = dorf(u)?.post("api/geraet/todos", json!({ "text": text }))?;
            let titel: String = r["todo"]["titel"].as_str().unwrap_or(text).chars().take(120).collect();
            getan(format!("To-do angelegt: {titel}"))
        }
        Tat::Notiz(text) => {
            dorf(u)?.post("api/geraet/notiz", json!({ "text": text }))?;
            getan("Notiert")
        }
        Tat::Nachricht(t) => Ok(Ausgang::Getan(Ergebnis { text: String::new(), buehne: None, nachricht: Some(t.clone()) })),
        Tat::Warten(s) => {
            let start = haende::jetzt();
            for _ in 0..(*s as u64).min(MAX_WARTEN_S) * 4 {
                let n: Notaus = konfig::lesen(&u.o.notaus());
                if n.zeit >= start {
                    return Err("Not-Aus.".into());
                }
                u.pc.pause(Duration::from_millis(250));
            }
            getan("")
        }
    }
}

/// Einen Knopf drücken: seine Schritte der Reihe nach; der erste, der nicht geht, beendet die Folge.
/// Err((bis dahin, Grund)): Was die Schritte davor bewirkt haben (Bühne, Nachricht), gilt – die Meldung nennt es ja.
pub fn knopf_ausfuehren(u: &mut Umfeld, k: &Knopf) -> Result<Ergebnis, (Ergebnis, String)> {
    let taten = k.taten();
    if taten.is_empty() || taten.len() != k.schritte.len() {
        return Err((Ergebnis::default(), "Dieser Knopf ist nicht (mehr) gültig.".into()));
    }
    let mut alles = Ergebnis::default();
    let mut saetze: Vec<String> = Vec::new();
    for (i, t) in taten.iter().enumerate() {
        let vorher = if saetze.is_empty() { String::new() } else { format!("{} – dann: ", saetze.join(" · ")) };
        let grund = match ausfuehren(u, t) {
            Ok(Ausgang::Getan(e)) => Ok(e),
            Ok(Ausgang::AnEdgar) => Err(format!("{vorher}Schritt {} ({}) ging nicht.", i + 1, t.worte())),
            Err(f) => Err(format!("{vorher}Schritt {} ({}): {f}", i + 1, t.worte())),
        };
        let e = match grund {
            Ok(e) => e,
            Err(f) => {
                alles.text = saetze.join(" · ");
                return Err((alles, f));
            }
        };
        if !e.text.is_empty() {
            saetze.push(e.text);
        }
        if e.buehne.is_some() {
            alles.buehne = e.buehne;
        }
        if e.nachricht.is_some() {
            alles.nachricht = e.nachricht;
        }
    }
    alles.text = saetze.join(" · ");
    Ok(alles)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::edgar::griffe::{Mixer, Regler};
    use crate::edgar::haende::tests::{fenster as fenster_neu, Attrappe};
    use std::sync::Mutex;

    fn ordner(name: &str) -> Ordner {
        let p = std::env::temp_dir().join(format!("edgar-sofort-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&p);
        std::fs::create_dir_all(&p).unwrap();
        Ordner(p)
    }

    /// Nachbau des Dorfs: merkt sich jeden Aufruf; `.1` = was GET antwortet (Standard: nichts läuft)
    #[derive(Default)]
    struct Dorf(Mutex<Vec<String>>, Mutex<Value>);
    impl Netz for Dorf {
        fn get(&self, p: &str) -> Result<Value, String> {
            self.0.lock().unwrap().push(format!("GET {p}"));
            Ok(self.1.lock().unwrap().clone())
        }
        fn post(&self, p: &str, b: Value) -> Result<Value, String> {
            self.0.lock().unwrap().push(format!("POST {p} {b}"));
            Ok(if p == "api/geraet/todos" { json!({ "todo": { "titel": "Milch kaufen" } }) } else { json!({ "ok": true }) })
        }
    }

    fn tun(pc: &mut Attrappe, netz: Option<&dyn Netz>, o: &Ordner, tat: &Tat) -> Result<Ausgang, String> {
        ausfuehren(&mut Umfeld { pc, netz, o, fern: false }, tat)
    }

    fn satz(r: Result<Ausgang, String>) -> String {
        match r.unwrap() {
            Ausgang::Getan(e) => e.text,
            Ausgang::AnEdgar => panic!("an Edgar"),
        }
    }

    fn mixer() -> Mixer {
        let r = |id: &str, name: &str, wert: u8| Regler { id: id.into(), name: name.into(), wert, stumm: false };
        Mixer { gesamt: Some(r("gesamt", "Lautsprecher", 40)), programme: vec![r("spotify", "Spotify", 80), r("discord", "Discord", 60), r("discord ptb", "Discord PTB", 50)] }
    }

    #[test]
    fn erkennt_eindeutige_kurzbefehle() {
        use MedienTat::*;
        let t = |s: &str| erkennen(s).unwrap_or_else(|| panic!("nicht erkannt: {s}"));
        // Musik
        for s in ["pause", "Pause.", "  PAUSE!  ", "Edgar, pause", "edgar pause bitte", "Musik aus", "bitte pausieren"] {
            assert_eq!(t(s), Tat::Medien(Pause), "{s}");
        }
        assert_eq!(t("play"), Tat::Medien(Spielen));
        assert_eq!(t("Musik weiter"), Tat::Medien(Spielen));
        assert_eq!(t("starte musik"), Tat::Medien(Spielen));
        assert_eq!(t("skip"), Tat::Medien(Weiter));
        assert_eq!(t("Nächstes Lied"), Tat::Medien(Weiter));
        assert_eq!(t("lied zurück"), Tat::Medien(Zurueck));
        // Lautstärke
        assert_eq!(t("lauter"), laut(None, None, Some(10), None));
        assert_eq!(t("Leiser."), laut(None, None, Some(-10), None));
        assert_eq!(t("mach mal etwas leiser"), laut(None, None, Some(-5), None));
        assert_eq!(t("viel lauter"), laut(None, None, Some(20), None));
        assert_eq!(t("mach die musik bitte etwas leiser"), laut(None, None, Some(-5), None));
        assert_eq!(t("Spotify leiser"), laut(Some("spotify"), None, Some(-10), None));
        assert_eq!(t("discord viel lauter"), laut(Some("discord"), None, Some(20), None));
        assert_eq!(t("lautstärke 40"), laut(None, Some(40), None, None));
        assert_eq!(t("Lautstärke auf 35 %"), laut(None, Some(35), None, None));
        assert_eq!(t("lautstärke 100 prozent"), laut(None, Some(100), None, None));
        assert_eq!(t("spotify auf 30%"), laut(Some("spotify"), Some(30), None, None));
        assert_eq!(t("stumm"), laut(None, None, None, Some(true)));
        assert_eq!(t("ton an"), laut(None, None, None, Some(false)));
        assert_eq!(t("discord stumm"), laut(Some("discord"), None, None, Some(true)));
        // Uhren
        assert_eq!(t("timer 10"), Tat::Timer { minuten: 10, titel: String::new() });
        assert_eq!(t("Timer 25 min Nudeln"), Tat::Timer { minuten: 25, titel: "Nudeln".into() });
        assert_eq!(t("timer 5 minuten für Tee Ziehen"), Tat::Timer { minuten: 5, titel: "Tee Ziehen".into() });
        assert_eq!(t("timer auf 1 h"), Tat::Timer { minuten: 60, titel: String::new() });
        assert_eq!(t("timer 90m"), Tat::Timer { minuten: 90, titel: String::new() });
        assert_eq!(t("10 min timer"), Tat::Timer { minuten: 10, titel: String::new() });
        assert_eq!(t("wecker 7:30"), Tat::Wecker("07:30".into()));
        assert_eq!(t("Wecker um 6 Uhr"), Tat::Wecker("06:00".into()));
        assert_eq!(t("wecker auf 18.45 uhr"), Tat::Wecker("18:45".into()));
        assert_eq!(t("pomodoro"), Tat::Pomodoro);
        assert_eq!(t("Starte einen Pomodoro."), Tat::Pomodoro);
        // To-do und Notiz: der Inhalt bleibt, wie er ist
        assert_eq!(t("todo Milch kaufen"), Tat::Todo("Milch kaufen".into()));
        assert_eq!(t("To-do: Prof. Meier schreiben!"), Tat::Todo("Prof. Meier schreiben!".into()));
        assert_eq!(t("Todo Milch kaufen."), Tat::Todo("Milch kaufen".into()));
        assert_eq!(t("todo Wann ist die Prüfung?"), Tat::Todo("Wann ist die Prüfung?".into()));
        assert_eq!(t("TODO morgen Müll"), Tat::Todo("morgen Müll".into()));
        assert_eq!(t("notiz: Idee – Widgets tauschen?!"), Tat::Notiz("Idee – Widgets tauschen?!".into()));
        assert_eq!(t("Notiz WLAN-Passwort liegt im Flur"), Tat::Notiz("WLAN-Passwort liegt im Flur".into()));
        // Bühne
        assert_eq!(t("todos"), karte("todos"));
        assert_eq!(t("todo liste"), karte("todos"));
        assert_eq!(t("Heute"), karte("heute"));
        assert_eq!(t("zeig mir meine Termine"), karte("termine"));
        assert_eq!(t("kalender"), karte("termine"));
        assert_eq!(t("timer"), karte("uhren"));
        assert_eq!(t("öffne die todos"), karte("todos"));
        assert_eq!(t("zeig mixer"), Tat::Widget("mixer".into()));
        assert_eq!(t("Zeig mal den Lautstärkemixer"), Tat::Widget("mixer".into()));
        assert_eq!(t("musik"), Tat::Widget("musik".into()));
        assert_eq!(t("zeig mein wetter"), Tat::Zeigen("wetter".into()));
        assert_eq!(t("bühne leer"), Tat::BuehneLeer);
        // Programme, Seiten, Fenster
        assert_eq!(t("start steam"), Tat::Programm { id: None, name: "steam".into() });
        assert_eq!(t("Starte Dota 2"), Tat::Programm { id: None, name: "Dota 2".into() });
        assert_eq!(t("discord starten"), Tat::Programm { id: None, name: "discord".into() });
        assert_eq!(t("öffne den Rechner"), Tat::Programm { id: None, name: "Rechner".into() });
        assert_eq!(t("öffne youtube.com"), Tat::Seite("https://youtube.com".into()));
        assert_eq!(t("öffne https://Example.org/Pfad?A=b"), Tat::Seite("https://Example.org/Pfad?A=b".into()));
        assert_eq!(t("öffne orf.at/news"), Tat::Seite("https://orf.at/news".into()));
        assert_eq!(t("hol spotify"), Tat::Fenster { fenster: "spotify".into(), tat: FensterTat::Vorn });
        assert_eq!(t("Hol mir Discord nach vorn"), Tat::Fenster { fenster: "discord".into(), tat: FensterTat::Vorn });
        assert_eq!(t("steam nach vorne"), Tat::Fenster { fenster: "steam".into(), tat: FensterTat::Vorn });
        assert_eq!(t("wechsel zu firefox"), Tat::Fenster { fenster: "firefox".into(), tat: FensterTat::Vorn });
        assert_eq!(t("spotify minimieren"), Tat::Fenster { fenster: "spotify".into(), tat: FensterTat::Minimieren });
        assert_eq!(t("chrome nach links"), Tat::Fenster { fenster: "chrome".into(), tat: FensterTat::Links });
        // „es“ ist kein Programm: gemeint ist alles zusammen
        assert_eq!(t("mach es lauter"), laut(None, None, Some(10), None));
        assert_eq!(t("mach sie bitte etwas leiser"), laut(None, None, Some(-5), None));
        // Endungen, die auch Dateien sein können, nur mit „www.“ oder „https://“
        assert_eq!(t("öffne www.claude.ai"), Tat::Seite("https://www.claude.ai".into()));
        assert_eq!(t("öffne https://claude.ai"), Tat::Seite("https://claude.ai".into()));
    }

    /// Review E314: Ein einzelnes Wort ist auch eine Antwort – `erkennen_genau` sagt, ob es eines war
    #[test]
    fn einzelne_woerter_sind_erkennbar() {
        let ein_wort = |s: &str| erkennen_genau(s).unwrap_or_else(|| panic!("nicht erkannt: {s}")).1;
        for s in ["pause", "Heute.", "Edgar, pause bitte", "post", "timer", "musik", "stumm", "lauter", "pomodoro", "mixer"] {
            assert!(ein_wort(s), "{s}");
        }
        for s in ["musik aus", "spotify leiser", "zeig todos", "timer 10", "todo Milch", "notiz x", "hol spotify", "start steam", "todo heute"] {
            assert!(!ein_wort(s), "{s}");
        }
    }

    #[test]
    fn unsichtbare_zeichen() {
        for c in ['\u{202E}', '\u{2066}', '\u{2069}', '\u{200B}', '\u{200F}', '\u{2028}', '\u{2029}', '\u{FEFF}', '\u{00AD}', '\n', '\u{7}', '\u{E0041}'] {
            assert!(unsichtbar(c), "{:x}", c as u32);
        }
        for c in ['a', 'ä', ' ', '–', '„', '€', '日', '\u{00A0}'] {
            assert!(!unsichtbar(c), "{c}");
        }
    }

    #[test]
    fn im_zweifel_an_edgar() {
        for s in [
            "",
            "   ",
            "edgar",
            "bitte",
            // Wörter, die auch im Gespräch fallen
            "weiter",
            "zurück",
            "stopp",
            "stop",
            "nächstes",
            "ja",
            "start",
            "öffnen",
            // Fragen sind keine Befehle
            "pause?",
            "lauter?",
            "timer 10?",
            "todos?",
            // ganze Sätze
            "mach mal pause mit dem lernen",
            "kannst du lauter machen",
            "ich brauche eine pause",
            "heute abend kino",
            "post von der uni",
            "was steht heute an",
            "zeig",
            "komm mal her",
            // Uhren, die der Kirchturm so nicht kann oder die nicht eindeutig sind
            "timer 30 sekunden",
            "timer 30s",
            "timer zehn",
            "timer 0",
            "timer 5000",
            "wecker 7",
            "wecker 25:00",
            "wecker in 7 minuten",
            "wecker morgen 7:30",
            // mehr als eine Dauer mit Namen (Review E314)
            "timer 10 uhr",
            "timer auf 10 uhr",
            "timer 2 stunden 30 minuten",
            "timer 1 min 30 sek",
            "timer 1 h 30",
            "timer 25 min und dann pause",
            "timer 10 danach lüften",
            // ein To-do, das es schon gibt – und Notizen ansehen
            "todo milch abhaken",
            "todo Milch erledigt.",
            "todo Steuer löschen",
            "to-do Bericht fertig",
            "notiz zeigen",
            "notiz vorlesen",
            "Notiz löschen.",
            // „an“, „es“ sind keine Programme
            "an lauter",
            "tv auf 30",
            // Inhalt fehlt oder ist zu lang
            "todo",
            "todo:",
            "notiz",
            "lautstärke 140",
            "start das eine spiel von gestern abend",
            // mehrere Zeilen sind nie ein Kurzbefehl
            "pause\nund dann weiter",
        ] {
            assert_eq!(erkennen(s), None, "{s:?}");
        }
        assert_eq!(erkennen(&format!("todo {}", "x".repeat(301))), None);
        assert_eq!(erkennen(&format!("notiz {}", "x".repeat(2001))), None);
        // „lautstärke“ allein zeigt den Mixer, statt etwas zu verstellen
        assert_eq!(erkennen("lautstärke"), Some(Tat::Widget("mixer".into())));
        // eine Datei ist keine Adresse – „öffne bericht.pdf“ öffnet keinen Browser (das Programm gibt es nicht → Edgar)
        assert_eq!(erkennen("öffne bericht.pdf"), Some(Tat::Programm { id: None, name: "bericht.pdf".into() }));
        assert_eq!(erkennen("öffne main.rs"), Some(Tat::Programm { id: None, name: "main.rs".into() }));
        // … auch nicht mit einer Endung, die es als Länderkennung gibt (Illustrator-Datei, Mac-Programm, readme)
        for x in ["logo.ai", "readme.me", "notizen.app", "skript.it", "daten.io", "plan.info", "molekuel.xyz", "www.ai"] {
            assert_eq!(erkennen(&format!("öffne {x}")), Some(Tat::Programm { id: None, name: x.into() }), "{x}");
        }
        // ein To-do darf weiter so heißen, wie Leif will – nur das letzte Wort entscheidet
        assert_eq!(erkennen("todo alte Mails löschen und Ordner anlegen"), Some(Tat::Todo("alte Mails löschen und Ordner anlegen".into())));
        assert_eq!(erkennen("notiz zeigen, dass es geht"), Some(Tat::Notiz("zeigen, dass es geht".into())));
    }

    fn spiel(id: &str, name: &str) -> Programm {
        Programm { id: id.into(), name: name.into(), art: "steam", ziel: crate::edgar::programme::Ziel::Nichts }
    }

    #[test]
    fn musik_und_lautstaerke() {
        let o = ordner("musik");
        let mut pc = Attrappe { mixer: Some(mixer()), ..Default::default() };
        assert_eq!(satz(tun(&mut pc, None, &o, &Tat::Medien(MedienTat::Pause))), "Musik: Pause");
        assert_eq!(satz(tun(&mut pc, None, &o, &Tat::Medien(MedienTat::Weiter))), "Musik: nächstes Lied");
        // alles zusammen, relativ und absolut
        assert_eq!(satz(tun(&mut pc, None, &o, &laut(None, None, Some(10), None))), "Lautstärke: Lautsprecher 50 %");
        assert_eq!(satz(tun(&mut pc, None, &o, &laut(None, Some(35), None, None))), "Lautstärke: Lautsprecher 35 %");
        // ein Programm: genau eines muss passen
        assert_eq!(satz(tun(&mut pc, None, &o, &laut(Some("spotify"), None, Some(-10), None))), "Lautstärke: Spotify 70 %");
        assert_eq!(satz(tun(&mut pc, None, &o, &laut(Some("spotify"), None, None, Some(true)))), "Lautstärke: Spotify 80 % (stumm)");
        // „discord“ heißt genau ein Regler so – das Wort „disc“ passt auf zwei: Da fragt Edgar nach
        assert_eq!(satz(tun(&mut pc, None, &o, &laut(Some("discord"), None, Some(10), None))), "Lautstärke: Discord 70 %");
        assert_eq!(tun(&mut pc, None, &o, &laut(Some("disc"), None, Some(10), None)), Ok(Ausgang::AnEdgar));
        assert_eq!(tun(&mut pc, None, &o, &laut(Some("immer"), None, Some(10), None)), Ok(Ausgang::AnEdgar));
        assert_eq!(
            pc.log.borrow().as_slice(),
            [
                "medien Pause",
                "medien Weiter",
                "lautstaerke gesamt Some(50) None",
                "lautstaerke gesamt Some(35) None",
                "lautstaerke spotify Some(70) None",
                "lautstaerke spotify None Some(true)",
                "lautstaerke discord Some(70) None"
            ]
        );
        // alles steht im Protokoll, als Sofort erkennbar
        let p = haende::protokoll_lesen(&o, 20);
        assert_eq!(p.len(), 7);
        assert!(p.iter().all(|z| z["text"].as_str().unwrap().ends_with("(Sofort)")), "{p:?}");
        // ohne Mixer (Mac/Linux): lauter/leiser über die Tasten, ein einzelnes Programm kann nur Edgar erklären
        let mut pc = Attrappe::default();
        assert!(satz(tun(&mut pc, None, &o, &laut(None, None, Some(-10), None))).contains("leiser"));
        assert_eq!(tun(&mut pc, None, &o, &laut(Some("spotify"), None, Some(-10), None)), Ok(Ausgang::AnEdgar));
        assert_eq!(pc.log.borrow().as_slice(), ["laut_taste Leiser 5"]);
    }

    #[test]
    fn nach_notaus_ruht_die_sofort_spur() {
        let o = ordner("notaus");
        let mut pc = Attrappe { mixer: Some(mixer()), fenster: vec![fenster_neu("Lied", "Spotify", false, 1)], ..Default::default() };
        haende::notaus(&o, haende::jetzt());
        for tat in [
            Tat::Medien(MedienTat::Pause),
            laut(None, None, Some(10), None),
            Tat::Programm { id: None, name: "Dota 2".into() },
            Tat::Seite("https://example.org/".into()),
            Tat::Fenster { fenster: "spotify".into(), tat: FensterTat::Vorn },
        ] {
            let f = tun(&mut pc, None, &o, &tat).unwrap_err();
            // in Worten für Leif, nicht für Edgar („frag Leif …“)
            assert!(f.contains("Not-Aus") && !f.contains("Leif") && !f.contains(" du "), "{tat:?}: {f}");
        }
        assert!(pc.log.borrow().is_empty());
        // ein Satz, der nur wie „hol …“ aussieht und auf kein Fenster passt, ist auch jetzt kein Fehler – er geht an Edgar
        assert_eq!(erkennen("hol mir die Mails von heute"), Some(Tat::Fenster { fenster: "die mails von heute".into(), tat: FensterTat::Vorn }));
        assert_eq!(tun(&mut pc, None, &o, &Tat::Fenster { fenster: "die mails von heute".into(), tat: FensterTat::Vorn }), Ok(Ausgang::AnEdgar));
        // das Dorf und die Bühne fassen den PC nicht an – die gehen weiter
        let d = Dorf::default();
        assert_eq!(satz(tun(&mut pc, Some(&d), &o, &Tat::Notiz("x".into()))), "Notiert");
        assert!(matches!(tun(&mut pc, None, &o, &karte("todos")), Ok(Ausgang::Getan(_))));
    }

    #[test]
    fn programme_nur_eindeutig_und_nie_gesperrte() {
        let o = ordner("programme");
        let mut pc = Attrappe { mehr_programme: vec![spiel("steam:1", "Counter-Strike 2"), spiel("steam:2", "Counter-Strike: Source"), spiel("epic:x", "Rocket League"), spiel("start0:rl", "Rocket League")], ..Default::default() };
        let start = |pc: &mut Attrappe, name: &str| tun(pc, None, &o, &Tat::Programm { id: None, name: name.into() });
        assert_eq!(satz(start(&mut pc, "dota 2")), "Dota 2 wird gestartet");
        // ein Wort aus dem Namen reicht, wenn nur eines passt
        assert_eq!(satz(start(&mut pc, "dota")), "Dota 2 wird gestartet");
        // derselbe Name aus zwei Quellen ist dasselbe Spiel
        assert_eq!(satz(start(&mut pc, "rocket league")), "Rocket League wird gestartet");
        // verschiedene Treffer, kein Treffer, gesperrt → Edgar (der nachfragt oder es erklärt)
        assert_eq!(start(&mut pc, "counter-strike"), Ok(Ausgang::AnEdgar));
        assert_eq!(start(&mut pc, "minecraft"), Ok(Ausgang::AnEdgar));
        assert_eq!(start(&mut pc, "powershell"), Ok(Ausgang::AnEdgar));
        assert_eq!(start(&mut pc, "windows powershell"), Ok(Ausgang::AnEdgar));
        // ein Wortteil ist kein Treffer („do“ startet nicht Dota)
        assert_eq!(start(&mut pc, "do"), Ok(Ausgang::AnEdgar));
        assert_eq!(pc.log.borrow().as_slice(), ["starten steam:570", "starten steam:570", "starten epic:x"]);
        // ein Knopf kennt die id; gibt es das Programm nicht mehr, sagt er es
        assert_eq!(satz(tun(&mut pc, None, &o, &Tat::Programm { id: Some("steam:1".into()), name: "Counter-Strike 2".into() })), "Counter-Strike 2 wird gestartet");
        assert!(tun(&mut pc, None, &o, &Tat::Programm { id: Some("steam:99".into()), name: "Altes Spiel".into() }).unwrap_err().contains("Altes Spiel"));
        assert!(tun(&mut pc, None, &o, &Tat::Programm { id: Some("start0:PowerShell.lnk".into()), name: "x".into() }).is_err());
        // nicht endlos: höchstens sechs Starts je Minute
        for _ in 0..2 {
            start(&mut pc, "dota").unwrap();
        }
        assert!(start(&mut pc, "dota").unwrap_err().contains("viele Programme"));
    }

    #[test]
    fn seiten_und_fenster() {
        let o = ordner("seiten");
        let mut pc = Attrappe {
            fenster: vec![
                fenster_neu("Daily Mix 1", "Spotify", false, 1),
                fenster_neu("Spotify-Playlist – Mozilla Firefox", "firefox", false, 2),
                fenster_neu("Tresor – KeePassXC", "KeePassXC", false, 3),
                fenster_neu("Server A – Discord", "Discord", false, 4),
                fenster_neu("Server B – Discord", "Discord", false, 5),
                fenster_neu("Discord PTB", "DiscordPTB", false, 6),
                fenster_neu("Zweites Fenster – Mozilla Firefox", "firefox", false, 7),
            ],
            ..Default::default()
        };
        assert_eq!(satz(tun(&mut pc, None, &o, &Tat::Seite("https://youtube.com".into()))), "youtube.com ist im Browser offen");
        for schlecht in ["http://example.org", "https://192.168.0.1/", "https://fritz.box:8080/", "file:///etc/passwd", "https://localhost/"] {
            assert!(tun(&mut pc, None, &o, &Tat::Seite(schlecht.into())).is_err(), "{schlecht}");
        }
        let hol = |pc: &mut Attrappe, f: &str, tat| tun(pc, None, &o, &Tat::Fenster { fenster: f.into(), tat });
        // nur das Programm zählt, nicht der Titel: „spotify“ holt Spotify, nicht den Firefox-Reiter mit dem Wort
        assert_eq!(satz(hol(&mut pc, "spotify", FensterTat::Vorn)), "Spotify: nach vorn");
        // zwei Fenster desselben Programms: das oberste
        assert_eq!(satz(hol(&mut pc, "firefox", FensterTat::Minimieren)), "firefox: minimiert");
        // verschiedene Programme passen → Edgar
        assert_eq!(hol(&mut pc, "discord", FensterTat::Vorn), Ok(Ausgang::AnEdgar));
        // nichts passt (auch ein Wort aus einem Titel nicht) → Edgar
        assert_eq!(hol(&mut pc, "daily mix", FensterTat::Vorn), Ok(Ausgang::AnEdgar));
        assert_eq!(hol(&mut pc, "sp", FensterTat::Vorn), Ok(Ausgang::AnEdgar));
        // gesperrte Fenster nie
        assert_eq!(hol(&mut pc, "keepass", FensterTat::Vorn).unwrap_err(), "Gesperrt – das fasst das Programm nicht an.");
        assert_eq!(pc.log.borrow().as_slice(), ["oeffnen https://youtube.com/", "fenster_tat 101 Vorn", "fenster_tat 107 Minimieren"]);
        // im Protokoll als Sofort erkennbar
        let p = haende::protokoll_lesen(&o, 20);
        assert_eq!(p.len(), 3);
        assert!(p.iter().all(|z| z["text"].as_str().unwrap().ends_with("(Sofort)")), "{p:?}");
        // zu viele Seiten: in Worten für Leif
        for _ in 0..12 {
            let _ = tun(&mut pc, None, &o, &Tat::Seite("https://example.org".into()));
        }
        assert_eq!(tun(&mut pc, None, &o, &Tat::Seite("https://example.org".into())).unwrap_err(), "Das waren eben schon viele Seiten – kurz warten.");
    }

    #[test]
    fn dorf_uhren_todo_notiz() {
        let o = ordner("dorf");
        let mut pc = Attrappe::default();
        let d = Dorf::default();
        let e = |r: Result<Ausgang, String>| match r.unwrap() {
            Ausgang::Getan(e) => e,
            Ausgang::AnEdgar => panic!("an Edgar"),
        };
        let uhren = Some(Some(json!({ "art": "uhren", "titel": "", "text": null, "chatId": null })));
        let r = e(tun(&mut pc, Some(&d), &o, &Tat::Timer { minuten: 10, titel: String::new() }));
        assert_eq!((r.text.as_str(), &r.buehne), ("Timer läuft: 10 Minuten", &uhren));
        let r = e(tun(&mut pc, Some(&d), &o, &Tat::Timer { minuten: 120, titel: "Braten".into() }));
        assert_eq!(r.text, "Timer läuft: 2 Stunden");
        assert_eq!(e(tun(&mut pc, Some(&d), &o, &Tat::Wecker("07:30".into()))).text, "Wecker steht auf 07:30");
        assert_eq!(e(tun(&mut pc, Some(&d), &o, &Tat::Pomodoro)).buehne, uhren);
        // der Titel kommt vom Dorf (es zieht das Datum aus dem Text)
        let r = e(tun(&mut pc, Some(&d), &o, &Tat::Todo("morgen Milch kaufen".into())));
        assert_eq!((r.text.as_str(), r.buehne), ("To-do angelegt: Milch kaufen", None));
        assert_eq!(e(tun(&mut pc, Some(&d), &o, &Tat::Notiz("Idee".into()))).text, "Notiert");
        assert_eq!(
            d.0.lock().unwrap().as_slice(),
            [
                r#"POST api/geraet/kirchturm {"aktion":"timer","minuten":10}"#,
                r#"POST api/geraet/kirchturm {"aktion":"timer","minuten":120,"titel":"Braten"}"#,
                r#"POST api/geraet/kirchturm {"aktion":"wecker","zeit":"07:30"}"#,
                "GET api/geraet/kirchturm",
                r#"POST api/geraet/kirchturm {"aktion":"pomodoro"}"#,
                r#"POST api/geraet/todos {"text":"morgen Milch kaufen"}"#,
                r#"POST api/geraet/notiz {"text":"Idee"}"#,
            ]
        );
        // ohne Kopplung: ehrlich, nichts wird angefasst
        assert!(tun(&mut pc, None, &o, &Tat::Pomodoro).unwrap_err().contains("gekoppelt"));
        assert!(pc.log.borrow().is_empty());
    }

    /// Review E314: „pomodoro“ begänne im Kirchturm eine neue Arbeitsphase – ein laufender bleibt, ein angehaltener
    /// geht weiter (Geräte-API: laufend[] mit art und pausiert)
    #[test]
    fn pomodoro_setzt_einen_laufenden_nicht_zurueck() {
        let o = ordner("pomodoro");
        let mut pc = Attrappe::default();
        let d = Dorf::default();
        let laeuft = |pausiert: bool| json!({ "jetztMs": 1, "laufend": [{ "id": "t1", "art": "timer", "pausiert": true }, { "id": "pomodoro", "art": "pomodoro", "phase": "fokus", "pausiert": pausiert, "restMs": 600_000 }] });
        *d.1.lock().unwrap() = laeuft(false);
        assert_eq!(satz(tun(&mut pc, Some(&d), &o, &Tat::Pomodoro)), "Pomodoro läuft schon");
        assert_eq!(d.0.lock().unwrap().as_slice(), ["GET api/geraet/kirchturm"], "nichts geschrieben");
        *d.1.lock().unwrap() = laeuft(true);
        assert_eq!(satz(tun(&mut pc, Some(&d), &o, &Tat::Pomodoro)), "Pomodoro läuft weiter");
        assert_eq!(d.0.lock().unwrap().last().unwrap(), r#"POST api/geraet/kirchturm {"aktion":"weiter","id":"pomodoro"}"#);
        // nur ein Timer läuft: Dann beginnt der Pomodoro
        *d.1.lock().unwrap() = json!({ "laufend": [{ "id": "t1", "art": "timer", "pausiert": false }] });
        assert_eq!(satz(tun(&mut pc, Some(&d), &o, &Tat::Pomodoro)), "Pomodoro läuft");
        assert_eq!(d.0.lock().unwrap().last().unwrap(), r#"POST api/geraet/kirchturm {"aktion":"pomodoro"}"#);
    }

    #[test]
    fn buehne_und_unterwegs() {
        let o = ordner("buehne");
        let mut pc = Attrappe { fenster: vec![fenster_neu("Lied", "Spotify", false, 1)], ..Default::default() };
        let d = Dorf::default();
        let e = |r: Result<Ausgang, String>| match r.unwrap() {
            Ausgang::Getan(e) => e,
            Ausgang::AnEdgar => panic!("an Edgar"),
        };
        let r = e(tun(&mut pc, None, &o, &karte("todos")));
        assert_eq!((r.text.as_str(), r.buehne.unwrap().unwrap()["art"].as_str()), ("Auf der Bühne: To-dos", Some("todos")));
        // mitgelieferte Widgets beim Namen, eigene nach Name oder Titel
        let r = e(tun(&mut pc, None, &o, &Tat::Widget("mixer".into())));
        assert_eq!(r.buehne.unwrap().unwrap(), json!({ "art": "widget", "name": "mixer", "titel": "Lautstärke" }));
        assert!(tun(&mut pc, None, &o, &Tat::Widget("gibtsnicht".into())).is_err());
        widgets::karte(&o, &json!({ "art": "widget", "name": "wetter-linz", "titel": "Wetter", "html": "<p>Sonne</p>" })).unwrap();
        for wort in ["wetter", "wetter-linz"] {
            let r = e(tun(&mut pc, None, &o, &Tat::Zeigen(wort.into())));
            assert_eq!((r.text.as_str(), r.buehne.unwrap().unwrap()["name"].as_str()), ("Auf der Bühne: Wetter", Some("wetter-linz")), "{wort}");
        }
        assert_eq!(tun(&mut pc, None, &o, &Tat::Zeigen("was du kannst".into())), Ok(Ausgang::AnEdgar));
        assert_eq!(e(tun(&mut pc, None, &o, &Tat::BuehneLeer)).buehne, Some(None));
        // unterwegs (Telegram) sieht Leif weder Bühne noch Fenster: Das beantwortet Edgar in Worten
        let mut fern = |tat: &Tat| ausfuehren(&mut Umfeld { pc: &mut pc, netz: Some(&d), o: &o, fern: true }, tat);
        for tat in [karte("todos"), Tat::Widget("mixer".into()), Tat::Zeigen("wetter".into()), Tat::BuehneLeer, Tat::Fenster { fenster: "spotify".into(), tat: FensterTat::Vorn }] {
            assert_eq!(fern(&tat), Ok(Ausgang::AnEdgar), "{tat:?}");
        }
        // was er nicht sehen muss, geht auch von unterwegs – ohne die Bühne zu wechseln
        let r = e(fern(&Tat::Timer { minuten: 5, titel: String::new() }));
        assert_eq!((r.text.as_str(), r.buehne), ("Timer läuft: 5 Minuten", None));
        assert_eq!(e(fern(&Tat::Medien(MedienTat::Pause))).text, "Musik: Pause");
    }

    #[test]
    fn knopf_pruefen_und_beschreiben() {
        let o = ordner("pruefen");
        let programme = Attrappe::default().programme();
        let gut = json!({ "titel": "  Zocken ", "unsinn": 1, "schritte": [
            { "art": "programm", "id": "steam:570", "name": "Rechner (gelogen)", "mehr": true },
            { "art": "warten", "sekunden": 3 },
            { "art": "lautstaerke", "ziel": "Spotify", "wert": 30 },
            { "art": "medien", "tat": "play" },
            { "art": "widget", "name": "mixer" },
            { "art": "nachricht", "text": "Sag mir, was heute ansteht." },
        ] });
        let k = vorschlag(&gut, &programme, &o).unwrap();
        assert_eq!(k.titel, "Zocken");
        assert!(k.id.starts_with("eigen-"));
        // gespeichert wird nur die geprüfte Form – der Programmname kommt aus der Liste, nicht von Edgar
        assert_eq!(
            Value::Array(k.schritte.clone()),
            json!([
                { "art": "programm", "id": "steam:570", "name": "Dota 2" },
                { "art": "warten", "sekunden": 3 },
                { "art": "lautstaerke", "ziel": "spotify", "wert": 30 },
                { "art": "medien", "tat": "spielen" },
                { "art": "widget", "name": "mixer" },
                { "art": "nachricht", "text": "Sag mir, was heute ansteht." },
            ])
        );
        // so liest Leif den Knopf, bevor er ihn anlegt
        assert_eq!(
            k.anzeige(true)["schritte"],
            json!(["Dota 2 starten", "3 s warten", "„spotify“ auf 30 %", "Musik: abspielen", "Widget „mixer“ zeigen", "Edgar schreiben: „Sag mir, was heute ansteht.“"])
        );
        // gleicher Titel (egal wie geschrieben) → gleiche Kennung
        assert_eq!(knopf_pruefen(&json!({ "titel": "ZOCKEN", "schritte": [{ "art": "pomodoro" }] })).unwrap().id, k.id);
        let schlecht = |a: Value| vorschlag(&a, &programme, &o).unwrap_err();
        let mit = |schritt: Value| schlecht(json!({ "titel": "X", "schritte": [schritt] }));
        assert!(schlecht(json!({ "schritte": [{ "art": "pomodoro" }] })).contains("titel fehlt"));
        assert!(schlecht(json!({ "titel": "Ein viel zu langer Titel für einen Knopf", "schritte": [{ "art": "pomodoro" }] })).contains("höchstens 24"));
        assert!(schlecht(json!({ "titel": "X" })).contains("schritte fehlt"));
        assert!(schlecht(json!({ "titel": "X", "schritte": [] })).contains("schritte fehlt"));
        assert!(schlecht(json!({ "titel": "X", "schritte": vec![json!({ "art": "pomodoro" }); 7] })).contains("Höchstens 6"));
        assert!(schlecht(json!({ "titel": "X", "schritte": vec![json!({ "art": "warten", "sekunden": 5 }); 4] })).contains("15 s"));
        assert!(mit(json!({ "art": "warten", "sekunden": 2 })).contains("nur wartet"));
        // nichts außerhalb der harmlosen Griffe
        for art in ["klicken", "tippen", "taste", "ansehen", "zwischenablage", "freigabe", "befehl", "wecker", "buehne_leer", ""] {
            assert!(mit(json!({ "art": art, "text": "x", "x": 1, "y": 1 })).contains("Schritt 1: art:"), "{art}");
        }
        assert!(mit(json!({ "art": "programm", "id": "C:/Windows/System32/cmd.exe" })).contains("unbekannte id"));
        assert!(mit(json!({ "art": "programm", "id": "start0:PowerShell.lnk" })).contains("gesperrt"));
        assert!(mit(json!({ "art": "widget", "name": "gibtsnicht" })).contains("gibt es nicht"));
        assert!(mit(json!({ "art": "widget", "name": "../x" })).contains("name eines Widgets"));
        assert!(mit(json!({ "art": "fenster", "fenster": "KeePass" })).contains("gesperrt"));
        assert!(mit(json!({ "art": "seite", "adresse": "http://example.org" })).contains("https"));
        assert!(mit(json!({ "art": "seite", "adresse": "https://192.168.0.1/" })).contains("IP-Adressen"));
        assert!(mit(json!({ "art": "karte", "karte": "tafel" })).contains("karte:"));
        assert!(mit(json!({ "art": "lautstaerke" })).contains("fehlt"));
        assert!(mit(json!({ "art": "lautstaerke", "wert": 140 })).contains("0 bis 100"));
        assert!(mit(json!({ "art": "timer", "minuten": 0 })).contains("1 bis 1440"));
        assert!(mit(json!({ "art": "nachricht", "text": "x".repeat(301) })).contains("höchstens 300"));
        assert!(mit(json!({ "art": "medien", "tat": "lauter" })).contains("medien:"));
        // Review E314: Was Leif bestätigt, soll er ganz sehen – kurze Texte, kurze Adressen
        assert!(mit(json!({ "art": "notiz", "text": "x".repeat(301) })).contains("höchstens 300"));
        assert!(mit(json!({ "art": "seite", "adresse": format!("https://example.org/{}", "a".repeat(300)) })).contains("höchstens 300"));
        // … ohne Zeichen, die man nicht sieht (Richtung umdrehen, Breite null, Zeilentrenner)
        let k = vorschlag(&json!({ "titel": "Zo\u{202E}ck\u{200B}en\u{2028}", "schritte": [{ "art": "todo", "text": "Mi\u{2066}lch\u{2069} kaufen" }] }), &programme, &o).unwrap();
        assert_eq!((k.titel.as_str(), k.anzeige(true)["schritte"][0].as_str()), ("Zocken", Some("To-do anlegen: „Milch kaufen“")));
        // … höchstens eine Nachricht an Edgar
        assert!(schlecht(json!({ "titel": "X", "schritte": [{ "art": "nachricht", "text": "a" }, { "art": "pomodoro" }, { "art": "nachricht", "text": "b" }] })).contains("eine Nachricht"));
        // … kein eigener Knopf, der wie ein fester heißt
        for titel in ["Heute", "to-dos", "POMODORO", "bürgermeister"] {
            assert!(schlecht(json!({ "titel": titel, "schritte": [{ "art": "medien", "tat": "pause" }] })).contains("fester Knopf"), "{titel}");
        }
        // … kein Lautstärke-Ziel aus zwei Buchstaben
        assert!(mit(json!({ "art": "lautstaerke", "ziel": "es", "wert": 10 })).contains("mindestens 3"));
        // … und die Schnittstelle des Dorfs fällt schon beim Vorschlag auf, nicht erst beim Tippen
        konfig::schreiben(&o.konto(), &konfig::Konto { dorf: Some("https://dorf.example.org".into()), token: Some("t".into()) }).unwrap();
        assert!(mit(json!({ "art": "seite", "adresse": "https://dorf.example.org/api/geraet/todos" })).contains("Schnittstelle"));
        assert!(vorschlag(&json!({ "titel": "Dorf", "schritte": [{ "art": "seite", "adresse": "https://dorf.example.org/heute" }] }), &programme, &o).is_ok());
    }

    #[test]
    fn griffbrett_speichern_ersetzen_loeschen() {
        let o = ordner("brett");
        let k = |titel: &str| knopf_pruefen(&json!({ "titel": titel, "schritte": [{ "art": "medien", "tat": "pause" }] })).unwrap();
        // ohne eigene: die vier festen
        assert_eq!(alle(&o).iter().map(|(k, eigen)| (k.titel.as_str(), *eigen)).collect::<Vec<_>>(), [("Heute", false), ("To-dos", false), ("Pomodoro", false), ("Bürgermeister", false)]);
        assert!(eingebaut().iter().all(|k| k.taten().len() == 1));
        assert_eq!(speichern(&o, &k("Ruhe")), Ok(false));
        assert_eq!(speichern(&o, &k("ruhe")), Ok(true), "gleicher Name ersetzt");
        assert_eq!(eigene(&o).iter().map(|k| k.titel.as_str()).collect::<Vec<_>>(), ["ruhe"]);
        assert_eq!(finden(&o, &k("Ruhe").id).unwrap().titel, "ruhe");
        assert_eq!(finden(&o, "pomodoro").unwrap().titel, "Pomodoro");
        assert!(finden(&o, "gibtsnicht").is_none());
        for i in 1..MAX_KNOEPFE {
            speichern(&o, &k(&format!("K{i}"))).unwrap();
        }
        assert!(speichern(&o, &k("Einer zu viel")).unwrap_err().contains("schon 12"));
        assert_eq!(speichern(&o, &k("K3")), Ok(true), "ersetzen geht auch am voll besetzten Brett");
        loeschen(&o, &k("K3").id).unwrap();
        assert!(loeschen(&o, &k("K3").id).is_err());
        assert!(loeschen(&o, "pomodoro").is_err(), "die festen bleiben");
        assert_eq!(eigene(&o).len(), MAX_KNOEPFE - 1);
        // von Hand in die Datei geschrieben: Was die Prüfung nicht besteht, gibt es nicht – der Rest bleibt
        std::fs::write(
            datei(&o),
            json!([
                { "id": "egal", "titel": "Gut", "schritte": [{ "art": "programm", "id": "steam:570", "name": "Dota 2" }] },
                { "id": "boese", "titel": "Böse", "schritte": [{ "art": "tippen", "text": "format c:" }] },
                { "titel": "Halb", "schritte": [{ "art": "pomodoro" }, { "art": "klicken", "x": 1, "y": 1 }] },
                "kaputt",
            ])
            .to_string(),
        )
        .unwrap();
        let l = eigene(&o);
        assert_eq!(l.len(), 1);
        assert_eq!((l[0].titel.as_str(), l[0].id == k("gut").id), ("Gut", true));
        assert_eq!(l[0].schritte, vec![json!({ "art": "programm", "id": "steam:570", "name": "Dota 2" })]);
    }

    #[test]
    fn knopf_druecken_folge_und_abbruch() {
        let o = ordner("druecken");
        let d = Dorf::default();
        let mut pc = Attrappe { mixer: Some(mixer()), ..Default::default() };
        let programme = pc.programme();
        let k = vorschlag(
            &json!({ "titel": "Zocken", "schritte": [
                { "art": "programm", "id": "steam:570" },
                { "art": "lautstaerke", "ziel": "spotify", "wert": 30 },
                { "art": "karte", "karte": "uhren" },
                { "art": "widget", "name": "mixer" },
                { "art": "nachricht", "text": "Viel Spaß wünschen." },
            ] }),
            &programme,
            &o,
        )
        .unwrap();
        let r = knopf_ausfuehren(&mut Umfeld { pc: &mut pc, netz: Some(&d), o: &o, fern: false }, &k).unwrap();
        assert_eq!(r.text, "Dota 2 wird gestartet · Lautstärke: Spotify 30 % · Auf der Bühne: Uhren · Auf der Bühne: Lautstärke");
        // die letzte Karte gewinnt die Bühne
        assert_eq!(r.buehne.unwrap().unwrap()["name"], "mixer");
        assert_eq!(r.nachricht.as_deref(), Some("Viel Spaß wünschen."));
        assert_eq!(pc.log.borrow().as_slice(), ["starten steam:570", "lautstaerke spotify Some(30) None"]);
        // die festen Knöpfe
        let r = knopf_ausfuehren(&mut Umfeld { pc: &mut pc, netz: Some(&d), o: &o, fern: false }, &finden(&o, "pomodoro").unwrap()).unwrap();
        assert_eq!((r.text.as_str(), r.buehne.unwrap().unwrap()["art"].as_str()), ("Pomodoro läuft", Some("uhren")));
        // der erste Schritt, der nicht geht, beendet die Folge – Leif erfährt, was schon getan ist
        let k = knopf_pruefen(&json!({ "titel": "Halb", "schritte": [{ "art": "medien", "tat": "pause" }, { "art": "lautstaerke", "ziel": "winamp", "wert": 10 }, { "art": "medien", "tat": "weiter" }] })).unwrap();
        pc.log.borrow_mut().clear();
        let (bisher, f) = knopf_ausfuehren(&mut Umfeld { pc: &mut pc, netz: Some(&d), o: &o, fern: false }, &k).unwrap_err();
        assert_eq!(f, "Musik: Pause – dann: Schritt 2 („winamp“ auf 10 %) ging nicht.");
        assert_eq!((bisher.text.as_str(), &bisher.buehne), ("Musik: Pause", &None));
        assert_eq!(pc.log.borrow().as_slice(), ["medien Pause"]);
        // Review E314: Lag schon eine Karte auf der Bühne, bleibt sie – die Meldung nennt sie ja
        let k = knopf_pruefen(&json!({ "titel": "Halb 2", "schritte": [{ "art": "karte", "karte": "heute" }, { "art": "lautstaerke", "ziel": "winamp", "wert": 10 }] })).unwrap();
        let (bisher, f) = knopf_ausfuehren(&mut Umfeld { pc: &mut pc, netz: Some(&d), o: &o, fern: false }, &k).unwrap_err();
        assert!(f.starts_with("Auf der Bühne: Heute – dann: Schritt 2"), "{f}");
        assert_eq!(bisher.buehne.unwrap().unwrap()["art"], "heute");
        // Not-Aus während eines Wartens bricht ab
        let k = knopf_pruefen(&json!({ "titel": "Warte", "schritte": [{ "art": "warten", "sekunden": 2 }, { "art": "medien", "tat": "pause" }] })).unwrap();
        let ordner_kopie = Ordner(o.0.clone());
        let mut pc = Attrappe { beim_warten: Some(Box::new(move || haende::notaus(&ordner_kopie, haende::jetzt() + 5))), ..Default::default() };
        let (_, f) = knopf_ausfuehren(&mut Umfeld { pc: &mut pc, netz: None, o: &o, fern: false }, &k).unwrap_err();
        assert!(f.contains("Not-Aus"), "{f}");
        assert!(pc.log.borrow().is_empty());
    }
}
