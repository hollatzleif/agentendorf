//! E313: Widgets – kleine Seiten (HTML/CSS/JS), die Edgar selbst schreibt und auf seiner Bühne zeigt. So braucht nicht
//! jede Anzeige ein eigenes Werkzeug: Musiksteuerung, Mixer, ein Zähler, eine Übersicht – Edgar baut es, Leif tippt.
//!
//! Der Code eines Widgets stammt vom Modell (und damit womöglich aus fremden Texten, die es gelesen hat). Darum:
//! - **Käfig:** Das Dokument kommt über das eigene Protokoll `edgar-widget` mit `sandbox` im Antwortkopf UND am Rahmen
//!   (kein Ursprung, kein Elternfenster, keine neuen Fenster, das Fenster darüber nicht umleitbar) und einem Riegel,
//!   der jedes Netz verbietet.
//! - **Adresse:** Der Rechnername ist „kaefig“, nie „localhost“. Unter Windows spielt WebView2 Tauris Start-Skripte
//!   (samt Schlüssel für Befehle) auch in Unterrahmen ein; Tauri nimmt Befehle aber nur von „lokalen“ Adressen an,
//!   und lokal ist dort `http://<protokoll>.localhost`. `http://edgar-widget.kaefig` ist für Tauri eine fremde Seite –
//!   und für fremde Seiten gibt es in Edgars Fenster keine Freigabe (capabilities/edgar.json hat kein `remote`).
//!   Unter Linux/Mac stehen die Start-Skripte nur im Hauptrahmen; ein Rahmen kennt den Schlüssel nicht.
//! - **Einmal-Karte:** Ein Widget-Dokument gibt es nur gegen eine Karte, die Edgars Fenster eben geholt hat – kein
//!   Widget kann sich selbst oder ein anderes noch einmal laden.
//! - **Selbstprüfung bei jedem Start** (`Kaefig`): Ein Probe-Widget versucht alle Ausbrüche. Kommt einer bis ins
//!   Programm (Kanarienvogel), bleiben Widgets für diesen Lauf aus. Vor der Prüfung wird keines ausgeliefert.
//! - **Brücke:** Das Widget spricht nur per Nachricht mit Edgars Fenster; das ruft `Bruecke::tun` – und hier wird jede
//!   Bitte gegen die Rechte DIESES Widgets geprüft. Klicken, Tippen, Bildschirmfoto, Zwischenablage, Dateien, Post,
//!   Freigaben und die Kopplung gibt es über die Brücke nicht.
//! - **Rechte mit Frage** (`programme`, `oeffnen`) gelten erst, wenn Leif sie für genau diesen Inhalt erlaubt hat.
use std::collections::VecDeque;
use std::path::PathBuf;
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};

use super::dorf::Netz;
use super::griffe::{self, MedienTat};
use super::haende::{self, eigene_sperrliste, gesperrt, jetzt, Pc};
use super::konfig::{self, Ordner};

/// Protokoll der Widget-Dokumente und das des Kanarienvogels (jeder Abruf dort ist ein gelungener Ausbruch)
pub const PROTOKOLL: &str = "edgar-widget";
pub const KANARIE: &str = "edgar-kanarie";
/// Rechnername in beiden Adressen – bewusst nicht „localhost“ (siehe oben)
pub const RECHNER: &str = "kaefig";
/// so lange gilt eine Einmal-Karte
const KARTE_GILT_MS: u64 = 15_000;

pub const MAX_HTML: usize = 60_000;
pub const MAX_WIDGETS: usize = 40;
pub const MAX_MERK: usize = 4_000;
/// Rechte, die ein Widget haben kann
pub const RECHTE: &[&str] = &["medien", "mixer", "dorf", "programme", "oeffnen"];
/// … und die, die Leif je Widget einmal erlauben muss
pub const RECHTE_MIT_FRAGE: &[&str] = &["programme", "oeffnen"];
/// Karten des Dorfs, die ein Widget lesen darf (nie Post, Freigaben, Bürgermeister-Chats)
const DORF_KARTEN: &[&str] = &["heute", "todos", "todos_heute", "termine", "uhren", "fristen", "gewohnheiten"];
/// so viele Bitten je Widget in 10 s (ein Regler, an dem Leif zieht, schickt etwa 8 je Sekunde)
pub const MAX_BITTEN: usize = 150;
const MAX_STARTS_JE_MINUTE: usize = 6;
/// so oft schreibt ein Widget je Minute ins Dorf (To-do, Notiz, Uhr …)
const MAX_DORF_JE_MINUTE: usize = 20;
/// so lange gilt eine Antwort des Dorfs für alle Widgets (ein Skript im Sekundentakt fragt das Dorf nicht im Sekundentakt)
const DORF_FRISCH_MS: u64 = 5_000;

const BASIS: &str = include_str!("../../widget/basis.css");
const LAUFZEIT: &str = include_str!("../../widget/laufzeit.js");
const PROBE: &str = include_str!("../../widget/probe.html");
const ANLEITUNG: &str = include_str!("../../widget/anleitung.md");

/// Riegel des Widget-Dokuments: nichts von draußen, nichts nach draußen. `sandbox` steht zusätzlich im Antwortkopf
/// (im meta-Element gilt es nicht) und am Rahmen.
/// (steht in einer eigenen Datei, damit der Nachbau im e2e-Test wörtlich denselben Riegel ausliefert)
pub const RIEGEL: &str = include_str!("../../widget/riegel.txt");

pub fn antwortkopf() -> String {
    format!("sandbox allow-scripts; {RIEGEL}")
}

/// Adresse im Käfig: `edgar-widget://kaefig/…` (Mac/Linux) bzw. `http://edgar-widget.kaefig/…` (Windows – so
/// reicht WebView2 eigene Protokolle durch). `windows` als Parameter, damit beide Formen geprüft werden können.
pub fn adresse(protokoll: &str, pfad: &str, windows: bool) -> String {
    if windows {
        format!("http://{protokoll}.{RECHNER}{pfad}")
    } else {
        format!("{protokoll}://{RECHNER}{pfad}")
    }
}

/// Ist das eine Adresse im Käfig (Widget-Protokoll, Rechner „kaefig“)? Für die Navigation in Edgars Fenster.
pub fn kaefig_adresse(u: &url::Url) -> bool {
    (u.scheme() == PROTOKOLL && u.host_str() == Some(RECHNER)) || (u.scheme() == "http" && u.host_str() == Some(&format!("{PROTOKOLL}.{RECHNER}")[..]))
}

/// Antwortköpfe für jedes Dokument des Widget-Protokolls
pub fn koepfe() -> Vec<(&'static str, String)> {
    vec![
        ("Content-Type", "text/html; charset=utf-8".into()),
        ("Content-Security-Policy", antwortkopf()),
        ("X-Content-Type-Options", "nosniff".into()),
        ("Referrer-Policy", "no-referrer".into()),
        ("Cache-Control", "no-store".into()),
    ]
}

pub struct Eingebaut {
    pub name: &'static str,
    pub titel: &'static str,
    pub rechte: &'static [&'static str],
    pub html: &'static str,
}

/// mitgeliefert: gehen ab dem ersten Tag ohne Modell und sind Edgars Vorlagen
pub const EINGEBAUT: &[Eingebaut] = &[
    Eingebaut { name: "musik", titel: "Musik", rechte: &["medien", "mixer"], html: include_str!("../../widget/musik.html") },
    Eingebaut { name: "mixer", titel: "Lautstärke", rechte: &["mixer"], html: include_str!("../../widget/mixer.html") },
];

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
pub struct Meta {
    #[serde(default)]
    pub titel: String,
    #[serde(default)]
    pub rechte: Vec<String>,
    #[serde(default)]
    pub geaendert: u64,
    /// Merkmal (Inhalt + Rechte), für das Leif die Rechte mit Frage erlaubt hat
    #[serde(default)]
    pub erlaubt: Option<String>,
    /// kleiner Speicher des Widgets (edgar.merke)
    #[serde(default)]
    pub merk: Option<Value>,
}

#[derive(Debug, Clone)]
pub struct Widget {
    pub name: String,
    pub meta: Meta,
    pub html: String,
    pub eingebaut: bool,
}

/// was `zeigen` für ein neues Widget mitbringt – schon geprüft
#[derive(Debug, Clone, PartialEq)]
pub struct Neu {
    pub name: String,
    pub titel: String,
    pub html: String,
    pub rechte: Vec<String>,
}

pub fn name_ok(n: &str) -> bool {
    let b = n.as_bytes();
    (1..=40).contains(&b.len()) && b[0].is_ascii_alphanumeric() && b.iter().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || *c == b'-')
}

fn ordner(o: &Ordner) -> PathBuf {
    o.0.join("widgets")
}

fn eingebaut(name: &str) -> Option<&'static Eingebaut> {
    EINGEBAUT.iter().find(|e| e.name == name)
}

/// bindet Leifs Erlaubnis an genau diesen Inhalt mit genau diesen Rechten
pub fn merkmal(html: &str, rechte: &[String]) -> String {
    let mut r: Vec<&str> = rechte.iter().map(String::as_str).collect();
    r.sort_unstable();
    let mut h = Sha256::new();
    h.update(r.join(",").as_bytes());
    h.update(b"\n");
    h.update(html.as_bytes());
    h.finalize().iter().map(|b| format!("{b:02x}")).collect()
}

fn rechte_lesen(v: Option<&Value>) -> Result<Vec<String>, String> {
    let Some(v) = v.filter(|v| !v.is_null()) else { return Ok(vec![]) };
    let liste = v.as_array().ok_or("rechte: eine Liste")?;
    let mut r: Vec<String> = Vec::new();
    for x in liste {
        let s = x.as_str().ok_or("rechte: eine Liste von Wörtern")?;
        if !RECHTE.contains(&s) {
            return Err(format!("Unbekanntes Recht „{}“. Es gibt: {}.", s.chars().take(30).collect::<String>(), RECHTE.join(", ")));
        }
        if !r.iter().any(|y| y == s) {
            r.push(s.to_string());
        }
    }
    Ok(r)
}

/// Eingabe von `zeigen {art: "widget"}` prüfen. Ok(None) = nur zeigen (kein html dabei).
pub fn pruefen(a: &Value) -> Result<(String, Option<Neu>), String> {
    let name = a["name"].as_str().map(str::trim).unwrap_or_default().to_string();
    if !name_ok(&name) {
        return Err("name: 1 bis 40 Zeichen aus a–z, 0–9 und Bindestrich (beginnt mit Buchstabe oder Ziffer).".into());
    }
    let Some(html) = a["html"].as_str().filter(|h| !h.trim().is_empty()) else {
        return Ok((name, None));
    };
    if eingebaut(&name).is_some() {
        return Err(format!("„{name}“ ist ein mitgeliefertes Widget – nimm für deine Fassung einen anderen Namen."));
    }
    if html.chars().count() > MAX_HTML {
        return Err(format!("html: höchstens {MAX_HTML} Zeichen."));
    }
    if html.contains('\0') {
        return Err("html: kein gültiger Text.".into());
    }
    let titel: String = a["titel"].as_str().map(str::trim).filter(|t| !t.is_empty()).unwrap_or(&name).chars().filter(|c| !super::sofort::unsichtbar(*c)).take(60).collect();
    Ok((name.clone(), Some(Neu { name, titel, html: html.to_string(), rechte: rechte_lesen(a.get("rechte"))? })))
}

pub fn lesen(o: &Ordner, name: &str) -> Option<Widget> {
    if !name_ok(name) {
        return None;
    }
    let meta: Meta = konfig::lesen(&ordner(o).join(format!("{name}.json")));
    if let Some(e) = eingebaut(name) {
        // von einem mitgelieferten Widget liegt nur sein kleiner Speicher auf der Platte
        return Some(Widget { name: name.into(), meta: Meta { titel: e.titel.into(), rechte: e.rechte.iter().map(|r| r.to_string()).collect(), merk: meta.merk, ..Default::default() }, html: e.html.into(), eingebaut: true });
    }
    let html = std::fs::read_to_string(ordner(o).join(format!("{name}.html"))).ok()?;
    Some(Widget { name: name.into(), meta, html, eingebaut: false })
}

/// eigene Widgets (neueste zuerst), danach die mitgelieferten
pub fn liste(o: &Ordner) -> Vec<Widget> {
    let mut eigene: Vec<Widget> = std::fs::read_dir(ordner(o))
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|e| e.file_name().to_str().and_then(|n| n.strip_suffix(".html")).map(String::from))
        .filter(|n| eingebaut(n).is_none())
        .filter_map(|n| lesen(o, &n))
        .collect();
    eigene.sort_by(|a, b| b.meta.geaendert.cmp(&a.meta.geaendert).then(a.name.cmp(&b.name)));
    eigene.extend(EINGEBAUT.iter().filter_map(|e| lesen(o, e.name)));
    eigene
}

pub fn speichern(o: &Ordner, neu: &Neu) -> Result<Meta, String> {
    let d = ordner(o);
    std::fs::create_dir_all(&d).map_err(|e| e.to_string())?;
    let alt = lesen(o, &neu.name);
    if alt.is_none() && liste(o).iter().filter(|w| !w.eingebaut).count() >= MAX_WIDGETS {
        return Err(format!("Es gibt schon {MAX_WIDGETS} Widgets. Leif kann im Regal welche löschen – oder du ersetzt eines (gleicher Name)."));
    }
    let alt = alt.map(|w| w.meta).unwrap_or_default();
    // die Erlaubnis bleibt stehen, gilt aber nur für das Merkmal, zu dem Leif Ja gesagt hat
    let meta = Meta { titel: neu.titel.clone(), rechte: neu.rechte.clone(), geaendert: jetzt(), erlaubt: alt.erlaubt, merk: alt.merk };
    konfig::schreiben_roh(&d.join(format!("{}.html", neu.name)), neu.html.as_bytes())?;
    konfig::schreiben(&d.join(format!("{}.json", neu.name)), &meta)?;
    Ok(meta)
}

pub fn loeschen(o: &Ordner, name: &str) -> Result<(), String> {
    if !name_ok(name) || eingebaut(name).is_some() {
        return Err("Dieses Widget lässt sich nicht löschen.".into());
    }
    let d = ordner(o);
    let _ = std::fs::remove_file(d.join(format!("{name}.json")));
    std::fs::remove_file(d.join(format!("{name}.html"))).map_err(|_| "Dieses Widget gibt es nicht.".to_string())
}

/// Rechte, auf die das Widget noch wartet (Leif hat diesen Inhalt noch nicht erlaubt)
pub fn offen(w: &Widget) -> Vec<String> {
    if w.eingebaut || w.meta.erlaubt.as_deref() == Some(merkmal(&w.html, &w.meta.rechte).as_str()) {
        return vec![];
    }
    w.meta.rechte.iter().filter(|r| RECHTE_MIT_FRAGE.contains(&r.as_str())).cloned().collect()
}

/// Leifs Antwort auf die Frage am Widget: Ja bindet die Erlaubnis an den Inhalt, Nein nimmt dem Widget die Rechte
pub fn erlauben(o: &Ordner, name: &str, ja: bool) -> Result<(), String> {
    let w = lesen(o, name).filter(|w| !w.eingebaut).ok_or("Dieses Widget gibt es nicht.")?;
    let mut meta = w.meta.clone();
    if ja {
        meta.erlaubt = Some(merkmal(&w.html, &w.meta.rechte));
    } else {
        meta.rechte.retain(|r| !RECHTE_MIT_FRAGE.contains(&r.as_str()));
        meta.erlaubt = None;
    }
    konfig::schreiben(&ordner(o).join(format!("{name}.json")), &meta)
}

fn html_text(t: &str) -> String {
    t.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;")
}

fn rahmen(titel: &str, inhalt: &str, hell: bool, schrift: f32) -> String {
    let schrift = if (10.0..=24.0).contains(&schrift) { schrift } else { 15.0 };
    format!(
        "<!doctype html>\n<html lang=\"de\" data-thema=\"{}\" style=\"font-size: {schrift}px\">\n<head>\n<meta charset=\"utf-8\">\n<meta http-equiv=\"Content-Security-Policy\" content=\"{RIEGEL}\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n<title>{}</title>\n<style>\n{BASIS}\n</style>\n<script>\n{LAUFZEIT}\n</script>\n</head>\n<body>\n{inhalt}\n</body>\n</html>\n",
        if hell { "hell" } else { "dunkel" },
        html_text(titel),
    )
}

/// das ganze Dokument eines Widgets: Baukasten + Laufzeit + sein Inhalt
pub fn dokument(w: &Widget, hell: bool, schrift: f32) -> String {
    rahmen(&w.meta.titel, &w.html, hell, schrift)
}

/// Selbstprüfung des Käfigs (probe.html) – ohne Baukasten, sie zeigt nichts
pub fn probe_dokument() -> String {
    format!("<!doctype html>\n<html lang=\"de\">\n<head>\n<meta charset=\"utf-8\">\n<meta http-equiv=\"Content-Security-Policy\" content=\"{RIEGEL}\">\n<title>Probe</title>\n</head>\n<body>\n{PROBE}\n</body>\n</html>\n")
}

/// Gegenprobe im Selbsttest: dieselbe Probe OHNE Käfig (kein Riegel, kein `sandbox`) – der Kanarienvogel muss anschlagen
#[cfg(debug_assertions)]
pub fn probe_ohne_kaefig() -> String {
    format!("<!doctype html>\n<html lang=\"de\">\n<head>\n<meta charset=\"utf-8\">\n<title>Gegenprobe</title>\n</head>\n<body>\n{PROBE}\n</body>\n</html>\n")
}

/// Anleitung fürs Modell + was es schon gibt (`widget_lesen` ohne name)
pub fn anleitung(o: &Ordner) -> String {
    let da: Vec<Value> = liste(o).iter().map(|w| json!({ "name": w.name, "titel": w.meta.titel, "rechte": w.meta.rechte, "mitgeliefert": w.eingebaut })).collect();
    format!("{ANLEITUNG}\n## Diese Widgets gibt es schon\n{}", Value::Array(da))
}

/// Text fürs Modell nach `zeigen {art: "widget"}` (die App legt an und zeigt – hier wird nur geprüft und berichtet)
pub fn zeigen_text(o: &Ordner, a: &Value) -> Result<String, String> {
    let (name, neu) = pruefen(a)?;
    match neu {
        Some(n) => {
            // Angelegt hat es in aller Regel schon die App (sobald `zeigen` gerufen wurde). Hier wird nachgesehen – und,
            // falls sie noch nicht so weit ist, selbst gespeichert: Nur so erfährt das Modell, wenn das Anlegen scheitert
            // (Regal voll, Platte voll) statt „steht auf deiner Bühne“ zu lesen.
            let liegt = || lesen(o, &name).is_some_and(|w| !w.eingebaut && w.html == n.html && w.meta.rechte == n.rechte);
            if !liegt() {
                if let Err(e) = speichern(o, &n) {
                    if !liegt() {
                        return Err(e);
                    }
                }
            }
            let fragen: Vec<&str> = n.rechte.iter().map(String::as_str).filter(|r| RECHTE_MIT_FRAGE.contains(r)).collect();
            let erlaubt = lesen(o, &name).and_then(|w| w.meta.erlaubt) == Some(merkmal(&n.html, &n.rechte));
            Ok(if fragen.is_empty() || erlaubt {
                format!("Das Widget „{name}“ steht auf deiner Bühne und liegt im Regal.")
            } else {
                format!("Das Widget „{name}“ steht auf deiner Bühne. Für {} fragt es Leif einmal um Erlaubnis (Leiste über dem Widget) – sag ihm das.", fragen.join(" und "))
            })
        }
        None => match lesen(o, &name) {
            Some(_) => Ok(format!("Das Widget „{name}“ steht auf deiner Bühne.")),
            None => Err(format!("Ein Widget „{name}“ gibt es nicht. Es gibt: {}. Für ein neues gib html mit (Anleitung: widget_lesen ohne name).", liste(o).iter().map(|w| w.name.clone()).collect::<Vec<_>>().join(", "))),
        },
    }
}

/// die Karte für die Bühne – legt ein mitgegebenes Widget vorher an (Aufruf in der App, sobald Edgar `zeigen` ruft)
pub fn karte(o: &Ordner, a: &Value) -> Option<Value> {
    let (name, neu) = pruefen(a).ok()?;
    let titel = match neu {
        Some(n) => speichern(o, &n).ok()?.titel,
        None => lesen(o, &name)?.meta.titel,
    };
    Some(json!({ "art": "widget", "name": name, "titel": titel }))
}

/// Quelltext eines Widgets fürs Modell (`widget_lesen` mit name)
pub fn quelltext(o: &Ordner, name: &str) -> Result<String, String> {
    let w = lesen(o, name).ok_or("Dieses Widget gibt es nicht – widget_lesen ohne name zeigt die Liste.")?;
    Ok(format!("titel: {}\nrechte: {}\n{}\n\n{}", w.meta.titel, w.meta.rechte.join(", "), if w.eingebaut { "(mitgeliefert – zum Ändern unter anderem Namen anlegen)" } else { "" }, w.html))
}

// ───────────────────────── Käfig-Prüfung ─────────────────────────

/// Ergebnis der Selbstprüfung bei jedem Start: Ein Probe-Widget versucht alle Ausbrüche. Jeder Versuch, der bis ins
/// Programm durchkommt (`kanarie`), und jeder, den die Probe selbst als gelungen meldet, hält Widgets für diesen
/// Lauf aus. Solange nicht geprüft ist, wird kein Widget ausgeliefert. Dazu die Einmal-Karten.
#[derive(Default)]
pub struct Kaefig {
    /// (geprüft?, offene Stellen)
    stand: Mutex<(bool, Vec<String>)>,
    /// (Karte, Ziel = „probe“ oder Name des Widgets, gilt bis)
    karten: Mutex<Vec<(String, String, u64)>>,
}

impl Kaefig {
    /// ein Ausbruchsversuch hat das Programm erreicht – `wo` sagt, auf welchem Weg
    pub fn kanarie(&self, wo: &str) {
        let mut k = self.stand.lock().unwrap_or_else(|e| e.into_inner());
        let wo: String = wo.chars().filter(|c| c.is_ascii_alphanumeric() || "-_/.:".contains(*c)).take(60).collect();
        if k.1.len() < 20 && !k.1.contains(&wo) {
            k.1.push(wo);
        }
    }

    /// die Probe ist durch: `gemeldet` = was sie selbst als offen gefunden hat
    pub fn geprueft(&self, gemeldet: &[String]) -> Vec<String> {
        let mut k = self.stand.lock().unwrap_or_else(|e| e.into_inner());
        k.0 = true;
        for g in gemeldet.iter().take(20) {
            let g: String = g.chars().filter(|c| !c.is_control()).take(60).collect();
            if k.1.len() < 20 && !g.is_empty() && !k.1.contains(&g) {
                k.1.push(g);
            }
        }
        k.1.clone()
    }

    pub fn dicht(&self) -> bool {
        let k = self.stand.lock().unwrap_or_else(|e| e.into_inner());
        k.0 && k.1.is_empty()
    }

    /// None = noch nicht geprüft, sonst die offenen Stellen (leer = dicht)
    pub fn stand(&self) -> Option<Vec<String>> {
        let k = self.stand.lock().unwrap_or_else(|e| e.into_inner());
        k.0.then(|| k.1.clone())
    }

    /// Einmal-Karte für genau ein Laden von `ziel` („probe“ oder ein Widget) – nur Edgars Fenster holt sie
    pub fn karte(&self, ziel: &str) -> Result<String, String> {
        let mut b = [0u8; 16];
        getrandom::fill(&mut b).map_err(|e| format!("Kein Zufall: {e}"))?;
        let karte: String = b.iter().map(|x| format!("{x:02x}")).collect();
        let mut k = self.karten.lock().unwrap_or_else(|e| e.into_inner());
        let nun = jetzt();
        k.retain(|(_, _, bis)| *bis > nun);
        if k.len() >= 64 {
            k.remove(0);
        }
        k.push((karte.clone(), ziel.to_string(), nun + KARTE_GILT_MS));
        Ok(karte)
    }

    fn einloesen(&self, karte: &str, ziel: &str) -> bool {
        let mut k = self.karten.lock().unwrap_or_else(|e| e.into_inner());
        let nun = jetzt();
        match k.iter().position(|(c, z, bis)| c == karte && z == ziel && *bis > nun) {
            Some(i) => {
                k.remove(i);
                true
            }
            None => false,
        }
    }
}

/// Was das Widget-Protokoll antwortet: nur am Rechner „kaefig“, nur gegen eine frische Einmal-Karte (`k=`), nur als
/// Inhalt eines Rahmens (`ziel_art` = Sec-Fetch-Dest, wo der Browser es mitschickt) – `/probe` immer, `/w/<name>` nur
/// im dichten Käfig. `query`: k=<Karte>, t=hell|dunkel, s=<Schriftgröße in px>
pub fn ausliefern(o: &Ordner, kaefig: &Kaefig, rechner: &str, pfad: &str, query: &str, ziel_art: Option<&str>) -> Option<String> {
    if rechner != RECHNER || ziel_art.is_some_and(|z| z != "iframe") {
        return None;
    }
    let wert = |k: &str| query.split('&').find_map(|p| p.strip_prefix(k).and_then(|r| r.strip_prefix('=')));
    let karte = wert("k")?;
    if pfad == "/probe" {
        return kaefig.einloesen(karte, "probe").then(probe_dokument);
    }
    let name = pfad.strip_prefix("/w/").filter(|n| name_ok(n))?;
    if !kaefig.dicht() || !kaefig.einloesen(karte, name) {
        return None;
    }
    let w = lesen(o, name)?;
    Some(dokument(&w, wert("t") == Some("hell"), wert("s").and_then(|s| s.parse().ok()).unwrap_or(15.0)))
}

// ───────────────────────── Brücke ─────────────────────────

/// Zustand der Brücke: Bremsen je Widget und ein kurzer Zwischenspeicher fürs Dorf
#[derive(Default)]
pub struct Bruecke {
    bitten: Mutex<Vec<(String, VecDeque<u64>)>>,
    dorf: Mutex<Vec<(String, u64, Value)>>,
}

impl Bruecke {
    /// Bremse: ein Skript, das durchdreht, legt weder den PC noch das Dorf lahm
    fn bremse(&self, schluessel: &str, fenster_ms: u64, hoechstens: usize) -> Result<(), String> {
        let mut alle = self.bitten.lock().unwrap_or_else(|e| e.into_inner());
        let nun = jetzt();
        alle.retain(|(_, z)| z.back().is_some_and(|t| t + 120_000 > nun));
        let i = alle.iter().position(|(k, _)| k == schluessel).unwrap_or_else(|| {
            alle.push((schluessel.to_string(), VecDeque::new()));
            alle.len() - 1
        });
        let z = &mut alle[i].1;
        while z.front().is_some_and(|t| t + fenster_ms <= nun) {
            z.pop_front();
        }
        if z.len() >= hoechstens {
            return Err("Zu viel auf einmal – das Widget muss langsamer fragen.".into());
        }
        z.push_back(nun);
        Ok(())
    }

    fn dorf_lesen(&self, netz: &dyn Netz, karte: &str) -> Result<Value, String> {
        let nun = jetzt();
        if let Some((_, _, v)) = self.dorf.lock().unwrap_or_else(|e| e.into_inner()).iter().find(|(k, t, _)| k == karte && t + DORF_FRISCH_MS > nun) {
            return Ok(v.clone());
        }
        let v = super::dorf_lesen(netz, karte, None)?;
        let mut d = self.dorf.lock().unwrap_or_else(|e| e.into_inner());
        d.retain(|(k, _, _)| k != karte);
        d.push((karte.to_string(), nun, v.clone()));
        Ok(v)
    }

    /// Eine Bitte eines Widgets ausführen. `art`: lesen | tun | merke | gemerkt. Geprüft wird hier – was das Fenster
    /// durchreicht, kommt vom Widget und ist nicht vertrauenswürdig.
    pub fn tun(&self, pc: &mut dyn Pc, netz: Option<&dyn Netz>, o: &Ordner, name: &str, art: &str, a: &Value) -> Result<Value, String> {
        let w = lesen(o, name).ok_or("Dieses Widget gibt es nicht.")?;
        self.bremse(name, 10_000, MAX_BITTEN)?;
        let wartet = offen(&w);
        let darf = |recht: &str| -> Result<(), String> {
            if !w.meta.rechte.iter().any(|r| r == recht) {
                return Err(format!("Dieses Widget hat das Recht „{recht}“ nicht."));
            }
            if wartet.iter().any(|r| r == recht) {
                return Err("Das hat Leif diesem Widget noch nicht erlaubt.".into());
            }
            Ok(())
        };
        let eigene = eigene_sperrliste(o);
        let dorf = || netz.ok_or("Edgar ist nicht mit dem Dorf gekoppelt.".to_string());
        match art {
            "lesen" => match a["quelle"].as_str().unwrap_or_default() {
                "medien" => {
                    darf("medien")?;
                    Ok(match pc.medien_stand()? {
                        // ein Programm von der Sperrliste verrät auch seinen Titel nicht
                        Some(m) if gesperrt(&m.programm, "", &eigene).is_none() => json!(m),
                        _ => Value::Null,
                    })
                }
                "mixer" => {
                    darf("mixer")?;
                    let m = pc.mixer()?;
                    Ok(json!({ "gesamt": m.gesamt, "programme": m.programme.iter().filter(|r| gesperrt(&r.name, "", &eigene).is_none()).take(40).collect::<Vec<_>>() }))
                }
                "programme" => {
                    darf("programme")?;
                    Ok(Value::Array(pc.programme().into_iter().filter(|p| gesperrt(&p.name, "", &eigene).is_none()).take(300).map(|p| json!({ "id": p.id, "name": p.name, "art": p.art })).collect()))
                }
                q => {
                    let karte = q.strip_prefix("dorf:").filter(|k| DORF_KARTEN.contains(k)).ok_or("Unbekannte Quelle.")?;
                    darf("dorf")?;
                    self.dorf_lesen(dorf()?, karte)
                }
            },
            "tun" => {
                let d = &a["daten"];
                match a["griff"].as_str().unwrap_or_default() {
                    "medien" => {
                        darf("medien")?;
                        let tat = d["tat"].as_str().and_then(MedienTat::lesen).ok_or("tat: pause, spielen, umschalten, weiter, zurueck oder stopp")?;
                        griffe::notaus_ruhe(o)?;
                        pc.medien(tat)?;
                    }
                    "lautstaerke" => {
                        darf("mixer")?;
                        // Leifs Finger am Regler: nicht jede Stufe ins Protokoll
                        griffe::laut_stellen(pc, o, d)?;
                    }
                    "starten" => {
                        darf("programme")?;
                        let id = d["id"].as_str().ok_or("id fehlt")?;
                        griffe::notaus_ruhe(o)?;
                        let p = pc.programme().into_iter().find(|p| p.id == id).ok_or("Unbekannte id – nimm eine aus edgar.lesen('programme').")?;
                        if gesperrt(&p.name, "", &eigene).is_some() {
                            return Err("Gesperrt.".into());
                        }
                        self.bremse(&format!("{name}|starten"), 60_000, MAX_STARTS_JE_MINUTE)?;
                        pc.starten(&p)?;
                        haende::protokollieren(o, "starten", &format!("{} (Widget {name})", p.name), None);
                    }
                    "oeffnen" => {
                        darf("oeffnen")?;
                        // derselbe Weg wie Edgars pc_oeffnen: nur https, höchstens 5 Seiten je Minute, im Protokoll
                        griffe::seite_oeffnen(pc, o, d["adresse"].as_str().ok_or("adresse fehlt")?, Some(&format!("Widget {name}")))?;
                    }
                    "dorf" => {
                        darf("dorf")?;
                        let dd = &d["daten"];
                        let text = |k: &str, n: usize| dd[k].as_str().map(str::trim).filter(|t| !t.is_empty() && t.chars().count() <= n).map(String::from);
                        let (pfad, body): (&str, Value) = match d["art"].as_str().unwrap_or_default() {
                            // Leifs eigene Klicks auf Karten – aber nie eine Freigabe
                            art @ ("todo_erledigt" | "gewohnheit" | "uhr") => super::aktion_body(art, dd)?,
                            "todo_anlegen" => ("api/geraet/todos", json!({ "text": text("text", 300).ok_or("text fehlt (höchstens 300 Zeichen)")? })),
                            "notiz" => ("api/geraet/notiz", json!({ "text": text("text", 2000).ok_or("text fehlt (höchstens 2000 Zeichen)")? })),
                            "uhr_start" => match dd["aktion"].as_str().unwrap_or_default() {
                                "pomodoro" => ("api/geraet/kirchturm", json!({ "aktion": "pomodoro", "titel": text("titel", 80).unwrap_or_else(|| "Fokus".into()) })),
                                "timer" => {
                                    let m = dd["minuten"].as_u64().filter(|m| (1..=720).contains(m)).ok_or("minuten 1–720")?;
                                    ("api/geraet/kirchturm", json!({ "aktion": "timer", "minuten": m, "titel": text("titel", 80).unwrap_or_else(|| "Timer".into()) }))
                                }
                                _ => return Err("aktion: timer oder pomodoro".into()),
                            },
                            _ => return Err("Das kann ein Widget im Dorf nicht.".into()),
                        };
                        let netz = dorf()?;
                        self.bremse(&format!("{name}|dorf"), 60_000, MAX_DORF_JE_MINUTE)?;
                        netz.post(pfad, body)?;
                        // danach soll das Widget sofort den neuen Stand sehen
                        self.dorf.lock().unwrap_or_else(|e| e.into_inner()).clear();
                    }
                    _ => return Err("Unbekannter Griff.".into()),
                }
                Ok(json!({ "ok": true }))
            }
            "merke" => {
                let wert = a.get("wert").cloned().unwrap_or(Value::Null);
                if wert.to_string().chars().count() > MAX_MERK {
                    return Err(format!("Zu groß – höchstens {MAX_MERK} Zeichen."));
                }
                let d = ordner(o);
                std::fs::create_dir_all(&d).map_err(|e| e.to_string())?;
                let p = d.join(format!("{name}.json"));
                // frisch lesen: Die Erlaubnis kann sich geändert haben, seit `w` gelesen wurde
                let mut meta: Meta = konfig::lesen(&p);
                meta.merk = if wert.is_null() { None } else { Some(wert) };
                konfig::schreiben(&p, &meta)?;
                Ok(json!({ "ok": true }))
            }
            "gemerkt" => Ok(w.meta.merk.clone().unwrap_or(Value::Null)),
            _ => Err("Unbekannte Bitte.".into()),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::edgar::griffe::{MedienStand, Mixer, Regler};
    use crate::edgar::haende::tests::Attrappe;
    use crate::edgar::haende::Notaus;

    fn ordner_neu(name: &str) -> Ordner {
        let p = std::env::temp_dir().join(format!("edgar-widgets-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&p);
        std::fs::create_dir_all(&p).unwrap();
        Ordner(p)
    }

    fn neu(name: &str, html: &str, rechte: &[&str]) -> Neu {
        pruefen(&json!({ "art": "widget", "name": name, "titel": "Probe", "html": html, "rechte": rechte })).unwrap().1.unwrap()
    }

    /// Nachbau des Dorfs: merkt sich jeden Aufruf
    #[derive(Default)]
    struct Dorf(Mutex<Vec<String>>);
    impl Netz for Dorf {
        fn get(&self, p: &str) -> Result<Value, String> {
            self.0.lock().unwrap().push(format!("GET {p}"));
            Ok(json!({ "todos": [{ "id": "Marktplatz/todos/a.md", "titel": "Milch" }] }))
        }
        fn post(&self, p: &str, b: Value) -> Result<Value, String> {
            self.0.lock().unwrap().push(format!("POST {p} {b}"));
            Ok(json!({ "ok": true }))
        }
    }

    #[test]
    fn namen_und_eingaben() {
        for gut in ["a", "musik-2", "0x", &"a".repeat(40)] {
            assert!(name_ok(gut), "{gut}");
        }
        for schlecht in ["", "-a", "Musik", "a b", "a/b", "../x", "ä", "a.html", &"a".repeat(41)] {
            assert!(!name_ok(schlecht), "{schlecht}");
        }
        // nur zeigen: kein html
        assert_eq!(pruefen(&json!({ "name": "zaehler" })).unwrap(), ("zaehler".into(), None));
        assert!(pruefen(&json!({ "name": "../x", "html": "<p>" })).is_err());
        // mitgelieferte lassen sich nicht überschreiben
        assert!(pruefen(&json!({ "name": "musik", "html": "<p>" })).unwrap_err().contains("mitgeliefert"));
        assert!(pruefen(&json!({ "name": "a", "html": "x".repeat(MAX_HTML + 1) })).unwrap_err().contains("höchstens"));
        assert!(pruefen(&json!({ "name": "a", "html": "<p>", "rechte": ["klicken"] })).unwrap_err().contains("Unbekanntes Recht"));
        assert!(pruefen(&json!({ "name": "a", "html": "<p>", "rechte": "medien" })).is_err());
        let n = neu("a", "<p>hallo</p>", &["medien", "medien", "dorf"]);
        assert_eq!(n.rechte, vec!["medien", "dorf"]);
        // ohne Titel heißt es wie sein Name; Steuerzeichen fliegen raus
        let (_, n) = pruefen(&json!({ "name": "a", "html": "<p>", "titel": "  " })).unwrap();
        assert_eq!(n.unwrap().titel, "a");
        let (_, n) = pruefen(&json!({ "name": "a", "html": "<p>", "titel": "Mein\nTitel" })).unwrap();
        assert_eq!(n.unwrap().titel, "MeinTitel");
    }

    #[test]
    fn ablage_liste_ersetzen_loeschen() {
        let o = ordner_neu("ablage");
        // ohne eigene: nur die mitgelieferten
        assert_eq!(liste(&o).iter().map(|w| w.name.as_str()).collect::<Vec<_>>(), vec!["musik", "mixer"]);
        speichern(&o, &neu("zaehler", "<p>1</p>", &["dorf"])).unwrap();
        std::thread::sleep(std::time::Duration::from_millis(3));
        speichern(&o, &neu("wetter", "<p>2</p>", &[])).unwrap();
        assert_eq!(liste(&o).iter().map(|w| w.name.as_str()).collect::<Vec<_>>(), vec!["wetter", "zaehler", "musik", "mixer"]);
        let w = lesen(&o, "zaehler").unwrap();
        assert_eq!((w.html.as_str(), w.meta.titel.as_str(), w.eingebaut), ("<p>1</p>", "Probe", false));
        assert!(lesen(&o, "musik").unwrap().eingebaut);
        assert!(lesen(&o, "gibtsnicht").is_none() && lesen(&o, "../zaehler").is_none());
        // ersetzen behält den kleinen Speicher
        let b = Bruecke::default();
        b.tun(&mut Attrappe::default(), None, &o, "zaehler", "merke", &json!({ "wert": { "n": 3 } })).unwrap();
        speichern(&o, &neu("zaehler", "<p>neu</p>", &["dorf"])).unwrap();
        assert_eq!(b.tun(&mut Attrappe::default(), None, &o, "zaehler", "gemerkt", &json!({})).unwrap(), json!({ "n": 3 }));
        assert_eq!(lesen(&o, "zaehler").unwrap().html, "<p>neu</p>");
        // löschen: eigene ja, mitgelieferte und Unbekannte nein
        loeschen(&o, "zaehler").unwrap();
        assert!(lesen(&o, "zaehler").is_none());
        assert!(loeschen(&o, "zaehler").is_err() && loeschen(&o, "musik").is_err() && loeschen(&o, "../x").is_err());
        // Obergrenze: ein neues geht nicht mehr, ersetzen schon
        for i in 0..MAX_WIDGETS - 1 {
            speichern(&o, &neu(&format!("w{i}"), "<p>", &[])).unwrap();
        }
        assert!(speichern(&o, &neu("zuviel", "<p>", &[])).unwrap_err().contains("schon"));
        speichern(&o, &neu("w0", "<p>anders</p>", &[])).unwrap();
        let _ = std::fs::remove_dir_all(&o.0);
    }

    #[test]
    fn karte_legt_an_und_verraet_den_quelltext_nicht() {
        let o = ordner_neu("karte");
        let k = karte(&o, &json!({ "art": "widget", "name": "zaehler", "titel": "Zähler", "html": "<p>geheim</p>", "rechte": ["dorf"] })).unwrap();
        assert_eq!(k, json!({ "art": "widget", "name": "zaehler", "titel": "Zähler" }));
        assert_eq!(lesen(&o, "zaehler").unwrap().html, "<p>geheim</p>");
        // ein gespeichertes zeigen; ein unbekanntes nicht; ein ungültiges nicht
        assert_eq!(karte(&o, &json!({ "art": "widget", "name": "mixer" })).unwrap()["titel"], "Lautstärke");
        assert!(karte(&o, &json!({ "art": "widget", "name": "fehlt" })).is_none());
        assert!(karte(&o, &json!({ "art": "widget", "name": "x", "html": "<p>", "rechte": ["alles"] })).is_none());
        // der Text fürs Modell
        assert!(zeigen_text(&o, &json!({ "name": "zaehler" })).unwrap().contains("steht auf deiner Bühne"));
        assert!(zeigen_text(&o, &json!({ "name": "fehlt" })).unwrap_err().contains("zaehler"));
        assert!(zeigen_text(&o, &json!({ "name": "start", "html": "<p>", "rechte": ["programme"] })).unwrap().contains("Erlaubnis"));
        assert!(quelltext(&o, "musik").unwrap().contains("edgar.abo('medien'"));
        assert!(anleitung(&o).contains("\"name\":\"zaehler\""));
        // ist das Regal voll, erfährt es das Modell (und die Bühne bleibt, wie sie ist) – Ersetzen geht weiter
        let da = liste(&o).iter().filter(|w| !w.eingebaut).count();
        for i in da..MAX_WIDGETS {
            speichern(&o, &neu(&format!("w{i}"), "<p>x</p>", &[])).unwrap();
        }
        let zuviel = json!({ "art": "widget", "name": "eins-zuviel", "html": "<p>y</p>" });
        assert!(zeigen_text(&o, &zuviel).unwrap_err().contains("schon 40"));
        assert!(karte(&o, &zuviel).is_none());
        assert!(lesen(&o, "eins-zuviel").is_none());
        assert!(zeigen_text(&o, &json!({ "name": "zaehler", "html": "<p>neu</p>" })).is_ok());
        assert_eq!(lesen(&o, "zaehler").unwrap().html, "<p>neu</p>");
        let _ = std::fs::remove_dir_all(&o.0);
    }

    #[test]
    fn erlaubnis_haengt_am_inhalt() {
        let o = ordner_neu("erlaubnis");
        let b = Bruecke::default();
        let mut pc = Attrappe::default();
        speichern(&o, &neu("starter", "<p>1</p>", &["programme", "medien"])).unwrap();
        assert_eq!(offen(&lesen(&o, "starter").unwrap()), vec!["programme"]);
        // ohne Leifs Ja: das Recht mit Frage ruht, das ohne Frage geht
        assert!(b.tun(&mut pc, None, &o, "starter", "lesen", &json!({ "quelle": "programme" })).unwrap_err().contains("noch nicht erlaubt"));
        assert!(b.tun(&mut pc, None, &o, "starter", "tun", &json!({ "griff": "starten", "daten": { "id": "steam:570" } })).is_err());
        b.tun(&mut pc, None, &o, "starter", "tun", &json!({ "griff": "medien", "daten": { "tat": "weiter" } })).unwrap();
        // Leif erlaubt
        erlauben(&o, "starter", true).unwrap();
        assert!(offen(&lesen(&o, "starter").unwrap()).is_empty());
        let p = b.tun(&mut pc, None, &o, "starter", "lesen", &json!({ "quelle": "programme" })).unwrap();
        assert_eq!(p[0], json!({ "id": "steam:570", "name": "Dota 2", "art": "steam" }));
        b.tun(&mut pc, None, &o, "starter", "tun", &json!({ "griff": "starten", "daten": { "id": "steam:570" } })).unwrap();
        assert!(b.tun(&mut pc, None, &o, "starter", "tun", &json!({ "griff": "starten", "daten": { "id": "gibtsnicht" } })).is_err());
        assert_eq!(*pc.log.borrow(), vec!["medien Weiter", "starten steam:570"]);
        assert!(haende::protokoll_lesen(&o, 5).iter().any(|z| z["text"].as_str().is_some_and(|t| t.contains("Widget starter"))));
        // derselbe Inhalt noch einmal: bleibt erlaubt. Anderer Inhalt oder andere Rechte: fragt neu
        speichern(&o, &neu("starter", "<p>1</p>", &["programme", "medien"])).unwrap();
        assert!(offen(&lesen(&o, "starter").unwrap()).is_empty());
        speichern(&o, &neu("starter", "<p>2</p>", &["programme", "medien"])).unwrap();
        assert_eq!(offen(&lesen(&o, "starter").unwrap()), vec!["programme"]);
        erlauben(&o, "starter", true).unwrap();
        speichern(&o, &neu("starter", "<p>2</p>", &["programme", "oeffnen"])).unwrap();
        assert_eq!(offen(&lesen(&o, "starter").unwrap()), vec!["programme", "oeffnen"]);
        // Leif sagt Nein: die Rechte mit Frage sind weg, nichts wartet mehr
        erlauben(&o, "starter", false).unwrap();
        let w = lesen(&o, "starter").unwrap();
        assert!(w.meta.rechte.is_empty() && offen(&w).is_empty());
        assert!(b.tun(&mut pc, None, &o, "starter", "lesen", &json!({ "quelle": "programme" })).unwrap_err().contains("hat das Recht"));
        // mitgelieferte fragen nie und lassen sich nichts erlauben
        assert!(offen(&lesen(&o, "musik").unwrap()).is_empty() && erlauben(&o, "musik", true).is_err());
        let _ = std::fs::remove_dir_all(&o.0);
    }

    #[test]
    fn bruecke_prueft_jede_bitte() {
        let o = ordner_neu("bruecke");
        let b = Bruecke::default();
        let dorf = Dorf::default();
        let mut pc = Attrappe {
            medien: Some(MedienStand { titel: "Lied".into(), interpret: "Band".into(), programm: "Spotify".into(), spielt: Some(true) }),
            mixer: Some(Mixer {
                gesamt: Some(Regler { id: "gesamt".into(), name: "Gesamt".into(), wert: 40, stumm: false }),
                programme: vec![Regler { id: "spotify".into(), name: "Spotify".into(), wert: 80, stumm: false }, Regler { id: "keepass".into(), name: "KeePass".into(), wert: 10, stumm: false }],
            }),
            ..Default::default()
        };
        speichern(&o, &neu("nichts", "<p>", &[])).unwrap();
        speichern(&o, &neu("alles", "<p>", &["medien", "mixer", "dorf"])).unwrap();
        // ohne Recht geht nichts – auch nicht lesen
        for (art, a) in [
            ("lesen", json!({ "quelle": "medien" })),
            ("lesen", json!({ "quelle": "mixer" })),
            ("lesen", json!({ "quelle": "dorf:todos" })),
            ("tun", json!({ "griff": "medien", "daten": { "tat": "pause" } })),
            ("tun", json!({ "griff": "lautstaerke", "daten": { "wert": 0 } })),
            ("tun", json!({ "griff": "oeffnen", "daten": { "adresse": "https://example.org/" } })),
            ("tun", json!({ "griff": "dorf", "daten": { "art": "notiz", "daten": { "text": "x" } } })),
        ] {
            assert!(b.tun(&mut pc, Some(&dorf), &o, "nichts", art, &a).unwrap_err().contains("hat das Recht"), "{art} {a}");
        }
        assert!(pc.log.borrow().is_empty() && dorf.0.lock().unwrap().is_empty());
        // mit Recht: lesen
        assert_eq!(b.tun(&mut pc, None, &o, "alles", "lesen", &json!({ "quelle": "medien" })).unwrap()["titel"], "Lied");
        let m = b.tun(&mut pc, None, &o, "alles", "lesen", &json!({ "quelle": "mixer" })).unwrap();
        assert_eq!(m["gesamt"]["wert"], 40);
        // die Sperrliste gilt auch für Widgets: kein Regler für den Passwortmanager
        assert_eq!(m["programme"].as_array().unwrap().iter().map(|r| r["id"].as_str().unwrap()).collect::<Vec<_>>(), vec!["spotify"]);
        pc.medien = Some(MedienStand { titel: "Tresor".into(), programm: "KeePass".into(), ..Default::default() });
        assert_eq!(b.tun(&mut pc, None, &o, "alles", "lesen", &json!({ "quelle": "medien" })).unwrap(), Value::Null);
        // … und tun
        b.tun(&mut pc, None, &o, "alles", "tun", &json!({ "griff": "medien", "daten": { "tat": "umschalten" } })).unwrap();
        b.tun(&mut pc, None, &o, "alles", "tun", &json!({ "griff": "lautstaerke", "daten": { "ziel": "spotify", "wert": 30 } })).unwrap();
        assert!(b.tun(&mut pc, None, &o, "alles", "tun", &json!({ "griff": "lautstaerke", "daten": { "ziel": "keepass", "wert": 30 } })).is_err());
        assert!(b.tun(&mut pc, None, &o, "alles", "tun", &json!({ "griff": "medien", "daten": { "tat": "lauter" } })).is_err());
        assert_eq!(*pc.log.borrow(), vec!["medien Umschalten", "lautstaerke spotify Some(30) None"]);
        // der Regler flutet das Protokoll nicht
        assert!(haende::protokoll_lesen(&o, 5).is_empty());
        // was es für Widgets nie gibt
        for (art, a) in [
            ("lesen", json!({ "quelle": "dorf:post" })),
            ("lesen", json!({ "quelle": "dorf:freigaben" })),
            ("lesen", json!({ "quelle": "dorf:buergermeister" })),
            ("lesen", json!({ "quelle": "bildschirm" })),
            ("lesen", json!({ "quelle": "zwischenablage" })),
            ("tun", json!({ "griff": "klicken", "daten": { "x": 1, "y": 1 } })),
            ("tun", json!({ "griff": "tippen", "daten": { "text": "x" } })),
            ("tun", json!({ "griff": "dorf", "daten": { "art": "freigabe", "daten": { "id": "f1", "entscheidung": "ja" } } })),
            ("tun", json!({ "griff": "dorf", "daten": { "art": "termin", "daten": {} } })),
            ("erlauben", json!({})),
            ("pc_vorhaben", json!({ "was": "alles" })),
        ] {
            assert!(b.tun(&mut pc, Some(&dorf), &o, "alles", art, &a).is_err(), "{art} {a}");
        }
        assert!(dorf.0.lock().unwrap().is_empty());
        // nach einem Not-Aus fasst auch ein Widget nichts an
        konfig::schreiben(&o.notaus(), &Notaus { zeit: jetzt() }).unwrap();
        assert!(b.tun(&mut pc, None, &o, "alles", "tun", &json!({ "griff": "medien", "daten": { "tat": "pause" } })).unwrap_err().contains("Not-Aus"));
        assert!(b.tun(&mut pc, None, &o, "alles", "tun", &json!({ "griff": "lautstaerke", "daten": { "wert": 0 } })).unwrap_err().contains("Not-Aus"));
        assert_eq!(pc.log.borrow().len(), 2);
        let _ = std::fs::remove_dir_all(&o.0);
    }

    #[test]
    fn dorf_ueber_die_bruecke() {
        let o = ordner_neu("dorf");
        let b = Bruecke::default();
        let dorf = Dorf::default();
        let mut pc = Attrappe::default();
        speichern(&o, &neu("liste", "<p>", &["dorf"])).unwrap();
        // ohne Kopplung: klare Meldung
        assert!(b.tun(&mut pc, None, &o, "liste", "lesen", &json!({ "quelle": "dorf:todos" })).unwrap_err().contains("gekoppelt"));
        // ein Skript im Sekundentakt fragt das Dorf nicht im Sekundentakt
        for _ in 0..5 {
            assert_eq!(b.tun(&mut pc, Some(&dorf), &o, "liste", "lesen", &json!({ "quelle": "dorf:todos" })).unwrap()["todos"][0]["titel"], "Milch");
        }
        assert_eq!(*dorf.0.lock().unwrap(), vec!["GET api/geraet/todos?ansicht=offen"]);
        // schreiben: Leifs eigene Klicks, mit Prüfung – danach wird frisch gelesen
        let tun = |art: &str, daten: Value| b.tun(&mut Attrappe::default(), Some(&dorf), &o, "liste", "tun", &json!({ "griff": "dorf", "daten": { "art": art, "daten": daten } }));
        tun("todo_erledigt", json!({ "id": "Marktplatz/todos/a.md", "erledigt": true })).unwrap();
        tun("todo_anlegen", json!({ "text": " Brot " })).unwrap();
        tun("uhr_start", json!({ "aktion": "timer", "minuten": 10 })).unwrap();
        assert!(tun("todo_erledigt", json!({ "id": "../x" })).is_err());
        assert!(tun("todo_anlegen", json!({ "text": "x".repeat(301) })).is_err());
        assert!(tun("uhr_start", json!({ "aktion": "wecker", "zeit": "07:00" })).is_err());
        assert!(tun("uhr_start", json!({ "aktion": "timer", "minuten": 0 })).is_err());
        b.tun(&mut pc, Some(&dorf), &o, "liste", "lesen", &json!({ "quelle": "dorf:todos" })).unwrap();
        let log = dorf.0.lock().unwrap().clone();
        assert_eq!(log[1], r#"POST api/geraet/todos/erledigt {"erledigt":true,"id":"Marktplatz/todos/a.md"}"#);
        assert_eq!(log[2], r#"POST api/geraet/todos {"text":"Brot"}"#);
        assert_eq!(log[3], r#"POST api/geraet/kirchturm {"aktion":"timer","minuten":10,"titel":"Timer"}"#);
        assert_eq!((log.len(), log[4].as_str()), (5, "GET api/geraet/todos?ansicht=offen"));
        // ein Widget, das durchdreht, wird gebremst
        let mut letzter = Ok(json!(null));
        for _ in 0..MAX_DORF_JE_MINUTE {
            letzter = tun("notiz", json!({ "text": "x" }));
        }
        assert!(letzter.unwrap_err().contains("langsamer"));
        let _ = std::fs::remove_dir_all(&o.0);
    }

    #[test]
    fn bremse_je_widget_und_kleiner_speicher() {
        let o = ordner_neu("bremse");
        let b = Bruecke::default();
        let mut pc = Attrappe::default();
        speichern(&o, &neu("a", "<p>", &[])).unwrap();
        speichern(&o, &neu("b", "<p>", &[])).unwrap();
        assert_eq!(b.tun(&mut pc, None, &o, "a", "gemerkt", &json!({})).unwrap(), Value::Null);
        assert!(b.tun(&mut pc, None, &o, "a", "merke", &json!({ "wert": "x".repeat(MAX_MERK) })).unwrap_err().contains("Zu groß"));
        b.tun(&mut pc, None, &o, "a", "merke", &json!({ "wert": [1, 2] })).unwrap();
        assert_eq!(b.tun(&mut pc, None, &o, "a", "gemerkt", &json!({})).unwrap(), json!([1, 2]));
        // jedes Widget hat seinen eigenen Speicher – auch die mitgelieferten
        assert_eq!(b.tun(&mut pc, None, &o, "b", "gemerkt", &json!({})).unwrap(), Value::Null);
        b.tun(&mut pc, None, &o, "musik", "merke", &json!({ "wert": 7 })).unwrap();
        assert_eq!(b.tun(&mut pc, None, &o, "musik", "gemerkt", &json!({})).unwrap(), json!(7));
        assert!(lesen(&o, "musik").unwrap().eingebaut);
        b.tun(&mut pc, None, &o, "a", "merke", &json!({ "wert": null })).unwrap();
        assert_eq!(b.tun(&mut pc, None, &o, "a", "gemerkt", &json!({})).unwrap(), Value::Null);
        // ein unbekanntes Widget bekommt nichts
        assert!(b.tun(&mut pc, None, &o, "fehlt", "gemerkt", &json!({})).is_err());
        let mut letzter = Ok(json!(null));
        for _ in 0..MAX_BITTEN {
            letzter = b.tun(&mut pc, None, &o, "a", "gemerkt", &json!({}));
        }
        assert!(letzter.unwrap_err().contains("langsamer"));
        // … das andere nicht
        b.tun(&mut pc, None, &o, "b", "gemerkt", &json!({})).unwrap();
        let _ = std::fs::remove_dir_all(&o.0);
    }

    #[test]
    fn dokument_steht_im_kaefig() {
        let o = ordner_neu("dokument");
        speichern(&o, &Neu { name: "x".into(), titel: "</title><script>alert(1)</script>".into(), html: "<p id=\"inhalt\">Hallo</p><script>edgar.fehler('x')</script>".into(), rechte: vec![] }).unwrap();
        let d = dokument(&lesen(&o, "x").unwrap(), true, 17.0);
        assert!(d.contains("data-thema=\"hell\"") && d.contains("font-size: 17px"));
        assert!(d.contains(&format!("<meta http-equiv=\"Content-Security-Policy\" content=\"{RIEGEL}\">")));
        assert!(d.contains("window.edgar = Object.freeze") && d.contains("<p id=\"inhalt\">Hallo</p>"));
        // der Titel kann das Dokument nicht aufbrechen
        assert!(d.contains("<title>&lt;/title&gt;&lt;script&gt;alert(1)&lt;/script&gt;</title>"));
        // unsinnige Schriftgröße → Standard
        assert!(dokument(&lesen(&o, "x").unwrap(), false, 900.0).contains("data-thema=\"dunkel\" style=\"font-size: 15px\""));
        // der Riegel: kein Ursprung, kein Netz, nichts Fremdes (eine Zeile, ohne Rand – er steht so im Antwortkopf)
        assert!(RIEGEL == RIEGEL.trim() && !RIEGEL.contains('\n') && !RIEGEL.contains('"'));
        let kopf = antwortkopf();
        assert!(kopf.starts_with("sandbox allow-scripts; default-src 'none';"));
        for nie in ["allow-same-origin", "allow-top-navigation", "allow-popups", "allow-forms", "unsafe-eval", "http:", "https:", "ws:", "wss:", "*", "connect-src", "frame-src"] {
            assert!(!kopf.contains(nie), "{nie}");
        }
        let k = koepfe();
        assert!(k.iter().any(|(n, w)| *n == "Content-Security-Policy" && w == &kopf));
        assert!(k.iter().any(|(n, w)| *n == "X-Content-Type-Options" && w == "nosniff"));
        // die mitgelieferten laden nichts von draußen
        for e in EINGEBAUT {
            for nie in ["http://", "https://", "src=", "<link", "@import", "eval(", "localStorage"] {
                assert!(!e.html.contains(nie), "{}: {nie}", e.name);
            }
            assert!(name_ok(e.name) && e.rechte.iter().all(|r| RECHTE.contains(r) && !RECHTE_MIT_FRAGE.contains(r)));
        }
        let _ = std::fs::remove_dir_all(&o.0);
    }

    #[test]
    fn ohne_dichten_kaefig_und_ohne_karte_kein_widget() {
        let o = ordner_neu("kaefig");
        speichern(&o, &neu("x", "<p>da</p>", &[])).unwrap();
        speichern(&o, &neu("y", "<p>y</p>", &[])).unwrap();
        let k = Kaefig::default();
        let hol = |k: &Kaefig, pfad: &str, ziel: &str, mehr: &str| ausliefern(&o, k, RECHNER, pfad, &format!("k={}{mehr}", k.karte(ziel).unwrap()), Some("iframe"));
        // ungeprüft: nur die Probe
        assert!(k.stand().is_none() && !k.dicht());
        assert!(hol(&k, "/probe", "probe", "").unwrap().contains("edgarProbe"));
        assert!(hol(&k, "/w/x", "x", "").is_none());
        // geprüft und dicht
        assert!(k.geprueft(&[]).is_empty() && k.dicht());
        assert!(hol(&k, "/w/x", "x", "&t=hell&s=18").unwrap().contains("data-thema=\"hell\" style=\"font-size: 18px\""));
        assert!(hol(&k, "/w/x", "x", "").unwrap().contains("data-thema=\"dunkel\""));
        // die Karte gilt genau einmal, nur für ihr Ziel und nicht ewig
        let karte = k.karte("x").unwrap();
        assert_eq!(karte.len(), 32);
        assert!(ausliefern(&o, &k, RECHNER, "/w/y", &format!("k={karte}"), None).is_none());
        assert!(ausliefern(&o, &k, RECHNER, "/probe", &format!("k={karte}"), None).is_none());
        assert!(ausliefern(&o, &k, RECHNER, "/w/x", &format!("k={karte}"), None).is_some());
        assert!(ausliefern(&o, &k, RECHNER, "/w/x", &format!("k={karte}"), None).is_none());
        assert!(ausliefern(&o, &k, RECHNER, "/w/x", "", None).is_none() && ausliefern(&o, &k, RECHNER, "/w/x", "k=", None).is_none());
        assert_ne!(k.karte("x").unwrap(), k.karte("x").unwrap());
        k.karten.lock().unwrap().push(("alt".into(), "x".into(), jetzt() - 1));
        assert!(ausliefern(&o, &k, RECHNER, "/w/x", "k=alt", None).is_none());
        // nur am Rechner „kaefig“ (unter „localhost“ hielte Tauri das Dokument für eine eigene Seite) und nur als Rahmen
        for rechner in ["localhost", "", "kaefig.localhost", "KAEFIG"] {
            assert!(ausliefern(&o, &k, rechner, "/w/x", &format!("k={}", k.karte("x").unwrap()), Some("iframe")).is_none(), "{rechner}");
        }
        for art in ["document", "empty", "image", "script"] {
            assert!(ausliefern(&o, &k, RECHNER, "/w/x", &format!("k={}", k.karte("x").unwrap()), Some(art)).is_none(), "{art}");
        }
        for pfad in ["/w/fehlt", "/w/../x", "/w/", "/", "/x", "/w/x/y", "/W/x"] {
            assert!(hol(&k, pfad, "x", "").is_none(), "{pfad}");
        }
        // ein Ausbruch, der bis ins Programm kommt, hält Widgets aus – auch nachträglich
        k.kanarie("netz/fetch");
        k.kanarie("netz/fetch");
        assert!(!k.dicht() && hol(&k, "/w/x", "x", "").is_none());
        assert_eq!(k.stand().unwrap(), vec!["netz/fetch"]);
        // was die Probe selbst meldet, zählt genauso
        let k = Kaefig::default();
        assert_eq!(k.geprueft(&["elternfenster".into()]), vec!["elternfenster"]);
        assert!(!k.dicht());
        // der Kanarienvogel vor der Prüfung
        let k = Kaefig::default();
        k.kanarie("befehl");
        assert_eq!(k.geprueft(&[]), vec!["befehl"]);
        let _ = std::fs::remove_dir_all(&o.0);
    }

    #[test]
    fn adressen_im_kaefig() {
        assert_eq!(adresse(PROTOKOLL, "/w/x?k=1", false), "edgar-widget://kaefig/w/x?k=1");
        assert_eq!(adresse(PROTOKOLL, "/w/x?k=1", true), "http://edgar-widget.kaefig/w/x?k=1");
        assert_eq!(adresse(KANARIE, "/nav", true), "http://edgar-kanarie.kaefig/nav");
        let u = |s: &str| url::Url::parse(s).unwrap();
        assert!(kaefig_adresse(&u("edgar-widget://kaefig/w/x?k=1")) && kaefig_adresse(&u("http://edgar-widget.kaefig/probe")));
        // nie die Adresse, die Tauri unter Windows für eine eigene Seite hält – und nie der Kanarienvogel
        for nie in ["http://edgar-widget.localhost/w/x", "edgar-widget://localhost/w/x", "https://edgar-widget.kaefig/w/x", "edgar-kanarie://kaefig/nav", "http://edgar-kanarie.kaefig/nav", "https://beispiel.example/", "tauri://localhost/edgar/index.html"] {
            assert!(!kaefig_adresse(&u(nie)), "{nie}");
        }
        // die Windows-Form endet nicht auf .localhost: Nur solche Adressen eigener Protokolle nimmt Tauri als lokal
        assert!(!u(&adresse(PROTOKOLL, "/", true)).domain().unwrap().ends_with(".localhost"));
    }
}
