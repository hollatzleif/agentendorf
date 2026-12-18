//! E297: Edgars Fenster (lokale Seite einrichten/edgar/) und seine Befehle. Freigegeben nur für das lokale Fenster
//! „edgar“ (capabilities/edgar.json) – Seiten vom Dorf-Server erreichen keinen dieser Befehle.
use serde_json::{json, Value};
use std::sync::Arc;
use tauri::{AppHandle, Manager, State, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_opener::OpenerExt;

use crate::edgar::{self, dorf::Dorf, konfig, Edgar};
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
    let h = app.clone();
    let w = WebviewWindowBuilder::new(app, EDGAR, WebviewUrl::App("edgar/index.html".into()))
        .title("Edgar")
        .inner_size(1280.0, 360.0)
        .min_inner_size(320.0, 240.0)
        .decorations(bildschirm.is_none())
        // dunkel, bis die Seite da ist – kein weißes Aufblitzen (E299)
        .background_color(tauri::window::Color(0, 0, 0, 255))
        .visible(false)
        .on_navigation(move |ziel| {
            if edgar_seite(ziel) {
                return true;
            }
            // eine andere „lokale“ Adresse (aus einem Link im Chat) ist keine Seite von Edgar – und nichts für den Browser
            if lokal(ziel) {
                return false;
            }
            if ziel.scheme() == "https" {
                let _ = h.opener().open_url(ziel.as_str(), None::<&str>);
            }
            false
        })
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

/// E311: Kürzel „Edgar holen“ – Fenster nach vorn und, was Leif gerade kopiert hat, als Chip mitgeben. Die
/// Zwischenablage liest das Programm NUR hier, auf Leifs Tastendruck (nie Edgar selbst, nie im Takt).
pub fn holen(app: &AppHandle) {
    let h = app.clone();
    std::thread::spawn(move || {
        let text = arboard::Clipboard::new().and_then(|mut c| c.get_text()).unwrap_or_default();
        if let Some(e) = h.try_state::<Arc<Edgar>>() {
            e.ablage_setzen(&text);
        }
        let h2 = h.clone();
        let _ = h.run_on_main_thread(move || {
            let _ = oeffnen(&h2);
        });
    });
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
        Some(k) => e.buehne(Some(edgar::karte_aus(&k).ok_or("Ungültige Karte.")?)),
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

/// E312: PC-Probe – prüft auf Leifs PC jeden Teil, der vom Betriebssystem abhängt (Bildschirme, Fenster, Medien, Mixer),
/// und liefert einen Bericht zum Kopieren. Auf einem eigenen Faden: Die Windows-Aufrufe warten.
#[tauri::command]
pub async fn edgar_pc_probe(e: State<'_, Arc<Edgar>>) -> Result<Value, String> {
    let e = e.inner().clone();
    blockierend(move || {
        let mut pc = edgar::haende::Echt::default();
        let claude = edgar::kopf::claude_finden().map(|p| p.to_string_lossy().into_owned());
        Ok(edgar::griffe::probe(&mut pc, &e.ordner, &e.zeiten(), claude.as_deref()))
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
            let an = edgar::haende::gueltig(&e.ordner, edgar::haende::jetzt()).is_some();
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
    }
}
