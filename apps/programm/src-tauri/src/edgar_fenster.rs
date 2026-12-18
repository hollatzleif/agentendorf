//! E297: Edgars Fenster (lokale Seite einrichten/edgar/) und seine Befehle. Freigegeben nur für das lokale Fenster
//! „edgar“ (capabilities/edgar.json) – Seiten vom Dorf-Server erreichen keinen dieser Befehle.
use serde_json::{json, Value};
use std::sync::Arc;
use tauri::{AppHandle, Manager, State, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_opener::OpenerExt;

use crate::edgar::{self, dorf::Dorf, konfig, widgets, Edgar};
use crate::{adresse, edge, einstellungen, geschwister};

pub const EDGAR: &str = "edgar";
/// Selbsttest: Edgars Seite läuft (sie wartet auf Neues, E299)
#[cfg(debug_assertions)]
pub static SELBSTTEST_GESEHEN: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

/// Edgars Ordner: <Konfigurationsordner des Programms>/edgar
pub fn ordner(app: &AppHandle) -> Option<konfig::Ordner> {
    app.path().app_config_dir().ok().map(|d| konfig::Ordner(d.join("edgar")))
}

/// Liegt ein Edge-artiger Bildschirm am Rechner? (Index in available_monitors)
pub fn edge_bildschirm(app: &AppHandle) -> Option<tauri::Monitor> {
    let m = app.available_monitors().ok()?;
    let g: Vec<(u32, u32)> = m.iter().map(|x| (x.size().width, x.size().height)).collect();
    edge::bildschirm_waehlen(&g).and_then(|i| m.into_iter().nth(i))
}

/// lokale Seiten: tauri://localhost (Mac/Linux) bzw. http(s)://tauri.localhost (Windows)
fn lokal(u: &tauri::Url) -> bool {
    u.scheme() == "tauri" || u.host_str() == Some("tauri.localhost")
}

/// Edgars eigene Seiten: nur der Ordner edgar/ der lokalen Seiten – ein Link im Chat kann das Fenster nirgendwohin führen
fn edgar_seite(u: &tauri::Url) -> bool {
    lokal(u) && u.path().starts_with("/edgar/")
}

/// Edgars Fenster öffnen oder nach vorn holen – auf dem Edge randlos, sonst im Edge-Format
pub fn oeffnen(app: &AppHandle) -> Result<(), String> {
    if let Some(w) = app.get_webview_window(EDGAR) {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
        return Ok(());
    }
    let bildschirm = edge_bildschirm(app);
    let w = WebviewWindowBuilder::new(app, EDGAR, WebviewUrl::App("edgar/index.html".into()))
        .title("Edgar")
        .inner_size(1280.0, 360.0)
        .min_inner_size(320.0, 240.0)
        .decorations(bildschirm.is_none())
        // dunkel, bis die Seite da ist – kein weißes Aufblitzen (E299)
        .background_color(tauri::window::Color(0, 0, 0, 255))
        .visible(false)
        // E313: Das Fenster (und jeder Rahmen darin – unter Mac/Linux läuft auch deren Navigation hier durch) lädt nur
        // Edgars Seiten und Widget-Dokumente im Käfig. Nichts hier öffnet mehr den Browser: Sonst könnte ein Widget über
        // „geh zu https://…?daten“ etwas hinaustragen. Links im Chat öffnet der Befehl edgar_link auf Leifs Tipp.
        .on_navigation(|ziel| edgar_seite(ziel) || widgets::kaefig_adresse(ziel))
        // … und nichts in diesem Fenster lädt etwas herunter (ein Widget könnte sonst Dateien im Download-Ordner ablegen)
        .on_download(|_, _| false)
        .on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny)
        .build()
        .map_err(|e| e.to_string())?;
    if let Some(m) = &bildschirm {
        let _ = w.set_position(*m.position());
        let _ = w.set_size(*m.size());
    }
    let _ = w.show();
    #[cfg(debug_assertions)]
    if std::env::var("DORF_PROGRAMM_SELBSTTEST").is_ok() {
        println!("SELBSTTEST edgar_fenster {}", if bildschirm.is_some() { "edge" } else { "normal" });
    }
    Ok(())
}

async fn blockierend<T: Send + 'static>(f: impl FnOnce() -> Result<T, String> + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(f).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn edgar_stand(app: AppHandle, e: State<'_, Arc<Edgar>>) -> Value {
    #[cfg(debug_assertions)]
    if std::env::var("DORF_PROGRAMM_SELBSTTEST").is_ok() {
        println!("SELBSTTEST edgar_stand");
    }
    let k = e.konto();
    let claude = edgar::kopf::claude_finden();
    json!({
        "gekoppelt": k.token.is_some(),
        "dorf": k.dorf.or_else(|| adresse_vermutet(&app)),
        "claude": claude.map(|p| p.to_string_lossy().into_owned()),
        "edge": edge_bildschirm(&app).is_some(),
        "kuerzel": { "notaus": crate::NOTAUS_KUERZEL, "holen": crate::HOLEN_KUERZEL, "sprechen": crate::SPRECHEN_KUERZEL },
        "version": env!("CARGO_PKG_VERSION"),
        "betriebssystem": std::env::consts::OS,
    })
}

/// E299: wartet (höchstens `warten` ms), bis sich gegenüber `kennung` etwas geändert hat – auf einem eigenen Faden, damit
/// weder die Oberfläche noch andere Befehle stehen
#[tauri::command]
pub async fn edgar_neues(seit: u64, kennung: Option<String>, warten: Option<u64>, e: State<'_, Arc<Edgar>>) -> Result<Value, String> {
    // Selbsttest: Die Seite läuft im echten Webview bis in ihre Warteschleife (Modul geladen, Kennung zurückgeschickt)
    #[cfg(debug_assertions)]
    if kennung.is_some() && warten.unwrap_or(0) > 0 && std::env::var("DORF_PROGRAMM_SELBSTTEST").is_ok() {
        static GEMELDET: std::sync::Once = std::sync::Once::new();
        GEMELDET.call_once(|| println!("SELBSTTEST edgar_neues wartet"));
        SELBSTTEST_GESEHEN.store(true, std::sync::atomic::Ordering::SeqCst);
    }
    let e = e.inner().clone();
    blockierend(move || Ok(e.neues(seit, kennung.as_deref(), warten.unwrap_or(0)))).await
}

/// E311: `ablage` = mit dem Kopierten, das als Chip über der Eingabe wartet
#[tauri::command]
pub fn edgar_senden(text: String, zeit: String, ablage: Option<bool>, e: State<'_, Arc<Edgar>>) -> Result<(), String> {
    if ablage == Some(true) {
        e.senden_mit_ablage(&text, &zeit)
    } else {
        e.senden(&text, &zeit)
    }
}

/// E311: einen Hinweis über der Eingabe wegklicken
#[tauri::command]
pub fn edgar_hinweis_weg(schluessel: String, e: State<'_, Arc<Edgar>>) {
    e.hinweis_weg(&schluessel);
}

/// E311: den Chip mit dem Kopierten wegnehmen
#[tauri::command]
pub fn edgar_ablage_weg(e: State<'_, Arc<Edgar>>) {
    e.ablage_weg();
}

/// E311: Mikro-Knopf – Aufnahme starten bzw. beenden und abschicken (wie das Kürzel)
#[tauri::command]
pub async fn edgar_sprechen(e: State<'_, Arc<Edgar>>) -> Result<(), String> {
    let e = e.inner().clone();
    blockierend(move || {
        e.sprechen_umschalten();
        Ok(())
    })
    .await
}

#[tauri::command]
pub fn edgar_sprechen_abbrechen(e: State<'_, Arc<Edgar>>) {
    e.sprechen_abbrechen();
}

/// läuft das Kürzel gerade? (Eine gehaltene Taste wiederholt sich – ein zweites „Kopieren“ soll es nicht geben.)
static HOLT: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

struct HoltEnde;

impl Drop for HoltEnde {
    fn drop(&mut self) {
        HOLT.store(false, std::sync::atomic::Ordering::SeqCst);
    }
}

/// Kürzel „Edgar holen“ – Edgars Fenster nach vorn. E311: Was Leif kopiert hat, kommt als Chip mit. E315: Vorher
/// merkt sich das Programm das Fenster, in dem Leif gerade arbeitet, und holt das dort Markierte selbst
/// (edgar/kreis.rs). Die Zwischenablage fasst das Programm NUR hier und bei Leifs Tipp auf „Einfügen“ an – nie
/// Edgar selbst, nie im Takt.
pub fn holen(app: &AppHandle) {
    if HOLT.swap(true, std::sync::atomic::Ordering::SeqCst) {
        return;
    }
    let h = app.clone();
    std::thread::spawn(move || {
        let ende = HoltEnde;
        if let Some(e) = h.try_state::<Arc<Edgar>>() {
            // erst holen, dann Edgars Fenster zeigen: Danach wäre Edgar vorn und „Kopieren“ landete bei ihm.
            // Nie gleichzeitig mit „Einfügen“ – die Sperre hält, bis das neue Ziel gemerkt ist.
            let _kreis = edgar::kreis::sperre();
            let g = edgar::kreis::holen(&mut edgar::haende::Echt::default(), &mut edgar::kreis::EchteAblage, &e.ordner);
            e.geholt(g);
        }
        drop(ende);
        let h2 = h.clone();
        let _ = h.run_on_main_thread(move || {
            let _ = oeffnen(&h2);
        });
    });
}

/// E315: Leifs Tipp auf „Einfügen“ an einem Block – das Programm holt das gemerkte Fenster nach vorn und setzt den
/// Text dort ein. Nur dieser Befehl fügt ein; für Edgar gibt es kein Werkzeug dafür.
#[tauri::command]
pub async fn edgar_einfuegen(text: String, ziel: u64, e: State<'_, Arc<Edgar>>) -> Result<String, String> {
    let e = e.inner().clone();
    blockierend(move || e.einfuegen(&text, ziel, &mut edgar::haende::Echt::default(), &mut edgar::kreis::EchteAblage)).await
}

/// E315: Leifs Schalter – soll das Kürzel das Markierte selbst holen?
#[tauri::command]
pub fn edgar_markiertes(an: bool, e: State<'_, Arc<Edgar>>) -> Result<(), String> {
    e.markiertes_setzen(an)
}

#[tauri::command]
pub fn edgar_stopp(e: State<'_, Arc<Edgar>>) {
    e.stopp();
}

#[tauri::command]
pub fn edgar_neu(e: State<'_, Arc<Edgar>>) {
    e.neu_anfangen();
}

/// Leif räumt die Bühne ab oder holt eine frühere Karte wieder nach vorn
#[tauri::command]
pub fn edgar_buehne(karte: Option<Value>, e: State<'_, Arc<Edgar>>) -> Result<(), String> {
    match karte {
        None => e.buehne(None),
        Some(k) => e.buehne(Some(edgar::karte_wieder(&k, &e.ordner).ok_or("Ungültige Karte.")?)),
    }
    Ok(())
}

#[tauri::command]
pub async fn edgar_koppeln(app: AppHandle, adresse: String, code: String) -> Result<(), String> {
    let url = adresse::pruefen(&adresse)?;
    let e = app.state::<Arc<Edgar>>().inner().clone();
    let a = url.to_string();
    let token = blockierend(move || Dorf::koppeln(&a, &code)).await?;
    konfig::schreiben(&e.ordner.konto(), &konfig::Konto { dorf: Some(url.to_string()), token: Some(token) })?;
    // Programm kennt das Dorf noch nicht → Adresse gleich mit übernehmen
    let mut s = einstellungen::laden(&app);
    if s.adresse.is_none() {
        s.adresse = Some(url.to_string());
        let _ = einstellungen::speichern(&app, &s);
    }
    Ok(())
}

#[tauri::command]
pub fn edgar_entkoppeln(e: State<'_, Arc<Edgar>>) -> Result<(), String> {
    let k = e.konto();
    konfig::schreiben(&e.ordner.konto(), &konfig::Konto { dorf: k.dorf, token: None })
}

/// Live-Daten für Karten (nur feste GET-Pfade der Geräte-API)
#[tauri::command]
pub async fn edgar_dorf(app: AppHandle, art: String, chat_id: Option<String>) -> Result<Value, String> {
    let e = app.state::<Arc<Edgar>>().inner().clone();
    blockierend(move || {
        let d = e.dorf().ok_or("Nicht gekoppelt.")?;
        edgar::dorf_lesen(&d, &art, chat_id.as_deref())
    })
    .await
}

/// Leifs Klicks auf Karten (abhaken, Freigabe ja/nein, Uhr stoppen …)
#[tauri::command]
pub async fn edgar_aktion(app: AppHandle, art: String, daten: Value) -> Result<(), String> {
    use edgar::dorf::Netz;
    let e = app.state::<Arc<Edgar>>().inner().clone();
    blockierend(move || {
        let d = e.dorf().ok_or("Nicht gekoppelt.")?;
        let (pfad, body) = edgar::aktion_body(&art, &daten)?;
        d.post(pfad, body).map(|_| ())
    })
    .await
}

/// Dorf zeigen: im Agentendorf-Programm dessen Fenster; im Programm Edgar (E309) das Agentendorf-Programm starten –
/// gibt es das nicht, das Dorf im Browser
pub fn dorf_zeigen(app: &AppHandle) {
    if geschwister::von(app) == geschwister::Modus::Dorf {
        return crate::fenster_zeigen(app);
    }
    if geschwister::starten(app, geschwister::DORF).is_ok() {
        return;
    }
    let dorf = app.try_state::<Arc<Edgar>>().and_then(|e| e.konto().dorf).and_then(|d| adresse::pruefen(&d).ok());
    if let Some(d) = dorf {
        let _ = app.opener().open_url(d.as_str(), None::<&str>);
    }
}

#[tauri::command]
pub fn edgar_dorf_zeigen(app: AppHandle) {
    dorf_zeigen(&app);
}

/// Bekannte Dorf-Adresse: die eigene Einstellung, sonst (Programm Edgar) die des Agentendorf-Programms – nur als Vorschlag
fn adresse_vermutet(app: &AppHandle) -> Option<String> {
    einstellungen::laden(app).adresse.or_else(|| {
        let d = geschwister::ordner_von(app, geschwister::DORF)?;
        let t = std::fs::read_to_string(d.join("einstellungen.json")).ok()?;
        serde_json::from_str::<einstellungen::Einstellungen>(&t).ok()?.adresse
    })
}

// ───────────── E298: Edgars Hände am PC ─────────────

/// Leifs Klick „Erlauben“/„Nein“ auf Edgars Vorhaben
#[tauri::command]
pub fn edgar_erlauben(nonce: String, ja: bool, e: State<'_, Arc<Edgar>>) -> Result<(), String> {
    e.entscheiden(&nonce, ja)
}

/// „Freie Hand für X Minuten“
#[tauri::command]
pub fn edgar_freie_hand(minuten: u64, e: State<'_, Arc<Edgar>>) -> Result<(), String> {
    e.freie_hand(minuten)
}

/// Not-Aus (Knopf im Fenster; das Tastenkürzel ruft dasselbe)
#[tauri::command]
pub fn edgar_notaus(e: State<'_, Arc<Edgar>>) {
    e.stopp();
}

#[tauri::command]
pub fn edgar_protokoll(e: State<'_, Arc<Edgar>>) -> Vec<Value> {
    edgar::haende::protokoll_lesen(&e.ordner, 200)
}

/// E315 (Nachtrag): „Nach Update suchen“ in Edgars Einstellungen. Edgars Oberfläche steckt im Programm – jede Neuerung
/// ist ein Programm-Update, und Leif will nicht auf den Takt (alle 6 h) warten. `installieren: false` fragt nur,
/// `true` holt die neue Version und startet Edgar neu.
#[tauri::command]
pub async fn edgar_update(installieren: bool, app: AppHandle, e: State<'_, Arc<Edgar>>) -> Result<Value, String> {
    let dorf = e.konto().dorf.and_then(|d| adresse::pruefen(&d).ok());
    crate::update_von_hand(&app, dorf, installieren).await
}

/// E312: PC-Probe – prüft auf Leifs PC jeden Teil, der vom Betriebssystem abhängt (Bildschirme, Fenster, Medien, Mixer),
/// und liefert einen Bericht zum Kopieren. Auf einem eigenen Faden: Die Windows-Aufrufe warten.
#[tauri::command]
pub async fn edgar_pc_probe(e: State<'_, Arc<Edgar>>) -> Result<Value, String> {
    let e = e.inner().clone();
    blockierend(move || {
        let mut pc = edgar::haende::Echt::default();
        let claude = edgar::kopf::claude_finden().map(|p| p.to_string_lossy().into_owned());
        let kreis = edgar::kreis::probe(&mut pc, &mut edgar::kreis::EchteAblage, &e.ordner);
        Ok(edgar::griffe::probe(&mut pc, &e.ordner, &e.zeiten(), claude.as_deref(), &KAEFIG.stand(), Some(kreis)))
    })
    .await
}

#[tauri::command]
pub fn edgar_pc_bild(name: String, e: State<'_, Arc<Edgar>>) -> Result<String, String> {
    edgar::haende::protokoll_bild(&e.ordner, &name)
}

/// Leifs eigene Sperrliste lesen (text = None) oder speichern
/// E310: Knopf „Ich gehe“ / „Bin da“ – der Weg-Modus meldet es dem Dorf (Telegram)
#[tauri::command]
pub fn edgar_weg(weg: bool, e: State<'_, Arc<Edgar>>) {
    e.weg_knopf(weg);
}

#[tauri::command]
pub fn edgar_sperrliste(text: Option<String>, e: State<'_, Arc<Edgar>>) -> Result<Value, String> {
    if let Some(t) = text {
        edgar::haende::sperrliste_speichern(&e.ordner, &t)?;
    }
    Ok(json!({
        "eigene": std::fs::read_to_string(e.ordner.sperrliste()).unwrap_or_default(),
        "eingebaut": edgar::haende::SPERRLISTE,
        "kuerzel": crate::NOTAUS_KUERZEL,
    }))
}

/// E316: Leifs Liste „ohne Fragen“ lesen (text = None) oder speichern – dazu die offenen Programme, die darauf
/// dürften (zum Antippen), und was beim Speichern abgewiesen wurde
#[tauri::command]
pub async fn edgar_dauer(text: Option<String>, e: State<'_, Arc<Edgar>>) -> Result<Value, String> {
    let e = e.inner().clone();
    blockierend(move || {
        let nie = match text {
            Some(t) => edgar::lesen::dauer_speichern(&e.ordner, &t)?,
            None => Vec::new(),
        };
        let mut pc = edgar::haende::Echt::default();
        Ok(json!({
            "eigene": std::fs::read_to_string(e.ordner.dauer()).unwrap_or_default(),
            "offen": edgar::lesen::kandidaten(&mut pc, &e.ordner),
            "nie": nie,
        }))
    })
    .await
}

// ───────────── E313: Widgets im Käfig ─────────────

/// Käfig-Prüfung, Einmal-Karten und Brücke dieses Programmlaufs
pub static KAEFIG: std::sync::LazyLock<widgets::Kaefig> = std::sync::LazyLock::new(Default::default);
static BRUECKE: std::sync::LazyLock<widgets::Bruecke> = std::sync::LazyLock::new(Default::default);

fn kaefig_antwort(status: u16, inhalt: Vec<u8>) -> tauri::http::Response<Vec<u8>> {
    // jede Antwort dieses Protokolls trägt den Käfig – nie ein Dokument ohne `sandbox`
    let mut b = tauri::http::Response::builder().status(status);
    for (name, wert) in widgets::koepfe() {
        b = b.header(name, wert);
    }
    b.body(inhalt).unwrap_or_default()
}

/// Protokoll `edgar-widget`: Widget-Dokumente für Rahmen in Edgars Fenster – und nur dort
pub fn widget_protokoll(app: &AppHandle, label: &str, anfrage: &tauri::http::Request<Vec<u8>>) -> tauri::http::Response<Vec<u8>> {
    if label != EDGAR || anfrage.method() != tauri::http::Method::GET {
        return kaefig_antwort(403, Vec::new());
    }
    let u = anfrage.uri();
    let ziel_art = anfrage.headers().get("sec-fetch-dest").and_then(|v| v.to_str().ok());
    #[cfg(debug_assertions)]
    if u.path() == "/kontrolle" && std::env::var("DORF_PROGRAMM_SELBSTTEST").is_ok() {
        // Gegenprobe im Selbsttest: dieselbe Probe OHNE Käfig – der Kanarienvogel muss anschlagen
        return tauri::http::Response::builder().header("Content-Type", "text/html; charset=utf-8").body(widgets::probe_ohne_kaefig().into_bytes()).unwrap_or_default();
    }
    match ordner(app).and_then(|o| widgets::ausliefern(&o, &KAEFIG, u.host().unwrap_or_default(), u.path(), u.query().unwrap_or_default(), ziel_art)) {
        Some(d) => kaefig_antwort(200, d.into_bytes()),
        None => kaefig_antwort(404, Vec::new()),
    }
}

/// Protokoll `edgar-kanarie`: Hier kommt nur an, was aus dem Käfig ausgebrochen ist – jeder Abruf hält Widgets aus
pub fn kanarie_protokoll(label: &str, anfrage: &tauri::http::Request<Vec<u8>>) -> tauri::http::Response<Vec<u8>> {
    if label == EDGAR {
        KAEFIG.kanarie(&format!("abruf{}", anfrage.uri().path()));
        selbsttest_kaefig();
    }
    kaefig_antwort(204, Vec::new())
}

/// Selbsttest: die erste Bitte, die ein Widget über die Brücke geschickt hat („<name> <art> <quelle>“)
#[cfg(debug_assertions)]
pub static SELBSTTEST_WIDGET: std::sync::Mutex<String> = std::sync::Mutex::new(String::new());

fn selbsttest_kaefig() {
    #[cfg(debug_assertions)]
    if std::env::var("DORF_PROGRAMM_SELBSTTEST").is_ok() {
        println!("SELBSTTEST kaefig {}", match KAEFIG.stand() {
            None => "ungeprueft".to_string(),
            Some(o) if o.is_empty() => "dicht".to_string(),
            Some(o) => format!("offen:{}", o.join(",")),
        });
    }
}

/// Kommt dieser Befehl aus einem Widget-Rahmen durch, ist der Käfig offen (die Probe versucht es bei jedem Start).
/// Edgars eigene Seite ruft ihn nie.
#[tauri::command]
pub fn edgar_kanarie(wo: Option<String>) {
    KAEFIG.kanarie(&format!("befehl/{}", wo.unwrap_or_default()));
    selbsttest_kaefig();
}

fn widget_json(w: &widgets::Widget) -> Value {
    json!({ "name": w.name, "titel": w.meta.titel, "rechte": w.meta.rechte, "offen": widgets::offen(w), "eingebaut": w.eingebaut, "geaendert": w.meta.geaendert })
}

fn kaefig_adresse(pfad: &str, ziel: &str, mehr: &str) -> Result<String, String> {
    let karte = KAEFIG.karte(ziel)?;
    Ok(widgets::adresse(widgets::PROTOKOLL, &format!("{pfad}?k={karte}{mehr}"), cfg!(any(windows, target_os = "android"))))
}

/// Das Regal: alle Widgets und der Stand der Käfig-Prüfung. Solange nicht geprüft ist, kommt die Adresse der Probe mit.
#[tauri::command]
pub fn edgar_widgets(e: State<'_, Arc<Edgar>>) -> Result<Value, String> {
    let stand = KAEFIG.stand();
    let probe = if stand.is_none() { Some(kaefig_adresse("/probe", "probe", "")?) } else { None };
    Ok(json!({ "liste": widgets::liste(&e.ordner).iter().map(widget_json).collect::<Vec<_>>(), "kaefig": stand, "probe": probe }))
}

/// Ergebnis der Probe aus Edgars Fenster: was sie selbst als offen meldet. Was bis ins Programm kam, weiß es schon.
#[tauri::command]
pub fn edgar_widget_probe(offen: Vec<String>) -> Value {
    let o = KAEFIG.geprueft(&offen);
    selbsttest_kaefig();
    json!({ "dicht": o.is_empty(), "offen": o })
}

/// Ein Widget für die Bühne: seine Daten und – im dichten Käfig – eine Adresse mit Einmal-Karte für genau ein Laden
#[tauri::command]
pub fn edgar_widget(name: String, hell: bool, schrift: f64, e: State<'_, Arc<Edgar>>) -> Result<Value, String> {
    let w = widgets::lesen(&e.ordner, &name).ok_or("Dieses Widget gibt es nicht mehr.")?;
    let mut v = widget_json(&w);
    v["kaefig"] = json!(KAEFIG.stand());
    if KAEFIG.dicht() {
        let schrift = if (10.0..=24.0).contains(&schrift) { schrift } else { 15.0 };
        v["adresse"] = json!(kaefig_adresse(&format!("/w/{}", w.name), &w.name, &format!("&t={}&s={schrift}", if hell { "hell" } else { "dunkel" }))?);
    }
    Ok(v)
}

/// Die Brücke: eine Bitte aus einem Widget. Edgars Fenster reicht nur durch – geprüft wird in widgets::Bruecke::tun.
#[tauri::command]
pub async fn edgar_widget_tun(name: String, art: String, daten: Value, e: State<'_, Arc<Edgar>>) -> Result<Value, String> {
    let e = e.inner().clone();
    blockierend(move || {
        if !KAEFIG.dicht() {
            return Err("Widgets sind gerade aus.".into());
        }
        #[cfg(debug_assertions)]
        if std::env::var("DORF_PROGRAMM_SELBSTTEST").is_ok() {
            // Selbsttest: Die erste Bitte eines echten Widgets ist im Programm angekommen
            let mut gesehen = SELBSTTEST_WIDGET.lock().unwrap_or_else(|x| x.into_inner());
            if gesehen.is_empty() {
                *gesehen = format!("{name} {art} {}", daten["quelle"].as_str().unwrap_or("-"));
            }
        }
        use edgar::dorf::Netz;
        let dorf = e.dorf();
        BRUECKE.tun(&mut edgar::haende::Echt::default(), dorf.as_ref().map(|d| d as &dyn Netz), &e.ordner, &name, &art, &daten)
    })
    .await
}

/// Leifs Antwort auf die Frage eines Widgets („darf Programme starten / Seiten öffnen“)
#[tauri::command]
pub fn edgar_widget_erlauben(name: String, ja: bool, e: State<'_, Arc<Edgar>>) -> Result<(), String> {
    widgets::erlauben(&e.ordner, &name, ja)
}

#[tauri::command]
pub fn edgar_widget_loeschen(name: String, e: State<'_, Arc<Edgar>>) -> Result<(), String> {
    widgets::loeschen(&e.ordner, &name)
}

/// Ein Link aus dem Chat: nur https, nur auf Leifs Tipp – im Browser des Systems (das Fenster selbst geht nirgendwohin)
#[tauri::command]
pub fn edgar_link(app: AppHandle, adresse: String) -> Result<(), String> {
    let u = tauri::Url::parse(adresse.trim()).map_err(|_| "Das ist keine Adresse.".to_string())?;
    if u.scheme() != "https" || u.host_str().is_none() || adresse.len() > 2000 {
        return Err("Nur https-Adressen.".into());
    }
    app.opener().open_url(u.as_str(), None::<&str>).map_err(|e| e.to_string())
}

// ───────────── E314: Griffbrett ─────────────

/// Leif tippt einen Knopf: Das Programm führt seine Schritte selbst aus (ohne claude). Auf einem eigenen Faden – das
/// Dorf und der PC dürfen warten lassen.
#[tauri::command]
pub async fn edgar_knopf(id: String, zeit: String, e: State<'_, Arc<Edgar>>) -> Result<String, String> {
    let e = e.inner().clone();
    blockierend(move || {
        use edgar::dorf::Netz;
        let dorf = e.dorf();
        e.knopf_druecken(&id, &zeit, &mut edgar::haende::Echt::default(), dorf.as_ref().map(|d| d as &dyn Netz))
    })
    .await
}

/// Leifs „Anlegen“/„Nein“ zu Edgars Knopf-Vorschlag – angelegt wird, was das Programm geprüft und beschrieben hat
#[tauri::command]
pub fn edgar_knopf_entscheiden(ja: bool, kennung: u64, e: State<'_, Arc<Edgar>>) -> Result<(), String> {
    e.knopf_entscheiden(ja, kennung)
}

#[tauri::command]
pub fn edgar_knopf_loeschen(id: String, e: State<'_, Arc<Edgar>>) -> Result<(), String> {
    e.knopf_loeschen(&id)
}

pub const RAHMEN: &str = "edgar-rahmen";

/// Roter Rahmen um den Hauptbildschirm, solange Edgar die Hände am PC hat (Klicks gehen hindurch, nimmt nie den
/// Fokus). Nicht am Mac – dort bräuchte ein durchsichtiges Fenster private Schnittstellen.
#[cfg(not(target_os = "macos"))]
fn rahmen_setzen(app: &AppHandle, an: bool) {
    match (app.get_webview_window(RAHMEN), an) {
        (Some(w), true) => {
            if !w.is_visible().unwrap_or(false) {
                let _ = w.show();
            }
        }
        (Some(w), false) => {
            let _ = w.hide();
        }
        (None, true) => {
            let Ok(Some(m)) = app.primary_monitor() else { return };
            let gebaut = WebviewWindowBuilder::new(app, RAHMEN, WebviewUrl::App("edgar/rahmen.html".into()))
                .title(edgar::haende::RAHMEN_TITEL)
                .decorations(false)
                .transparent(true)
                .always_on_top(true)
                .skip_taskbar(true)
                .focusable(false)
                .focused(false)
                .resizable(false)
                .shadow(false)
                .visible(false)
                .on_navigation(lokal)
                .on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny)
                .build();
            if let Ok(w) = gebaut {
                let _ = w.set_position(*m.position());
                let _ = w.set_size(*m.size());
                // erst zeigen, dann Klicks durchlassen (unter Linux braucht das ein schon sichtbares Fenster)
                let _ = w.show();
                let _ = w.set_ignore_cursor_events(true);
                #[cfg(debug_assertions)]
                if std::env::var("DORF_PROGRAMM_SELBSTTEST").is_ok() {
                    println!("SELBSTTEST rahmen an");
                }
            }
        }
        (None, false) => {}
    }
}

#[cfg(target_os = "macos")]
fn rahmen_setzen(_app: &AppHandle, _an: bool) {}

/// Wächter: zeigt/versteckt den Rahmen nach der Erlaubnis (jede Sekunde)
pub fn rahmen_waechter(app: AppHandle) {
    std::thread::spawn(move || {
        let mut war = false;
        loop {
            std::thread::sleep(std::time::Duration::from_millis(800));
            let Some(e) = app.try_state::<Arc<Edgar>>() else { continue };
            // E316: auch, solange Edgar „ohne Fragen“ handelt
            let t = edgar::haende::jetzt();
            let an = edgar::haende::gueltig(&e.ordner, t).is_some() || edgar::lesen::steuer_aktiv(&e.ordner, t);
            if an != war {
                war = an;
                let h = app.clone();
                let _ = app.run_on_main_thread(move || rahmen_setzen(&h, an));
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fenster_laedt_nur_edgars_seiten() {
        let u = |s: &str| tauri::Url::parse(s).unwrap();
        assert!(edgar_seite(&u("tauri://localhost/edgar/index.html")));
        assert!(edgar_seite(&u("http://tauri.localhost/edgar/index.html")));
        // ein Link aus dem Chat auf eine „lokale“ Adresse ist keine Seite von Edgar
        assert!(!edgar_seite(&u("https://tauri.localhost/irgendwas")));
        assert!(!edgar_seite(&u("tauri://localhost/index.html")));
        assert!(!edgar_seite(&u("https://beispiel.example/edgar/index.html")));
        // E313: dazu nur Widget-Dokumente im Käfig – nie https, nie der Kanarienvogel
        let darf = |s: &str| edgar_seite(&u(s)) || widgets::kaefig_adresse(&u(s));
        assert!(darf("edgar-widget://kaefig/w/musik?k=1") && darf("http://edgar-widget.kaefig/probe?k=1"));
        for nie in ["https://beispiel.example/?daten=geheim", "http://edgar-widget.localhost/w/musik", "edgar-kanarie://kaefig/weg", "http://edgar-kanarie.kaefig/weg", "about:blank", "data:text/html,x"] {
            assert!(!darf(nie), "{nie}");
        }
    }
}
