//! E297: Edgars Fenster (lokale Seite einrichten/edgar/) und seine Befehle. Freigegeben nur für das lokale Fenster
//! „edgar“ (capabilities/edgar.json) – Seiten vom Dorf-Server erreichen keinen dieser Befehle.
use serde_json::{json, Value};
use std::sync::Arc;
use tauri::{AppHandle, Manager, State, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_opener::OpenerExt;

use crate::edgar::{self, dorf::Dorf, konfig, Edgar};
use crate::{adresse, edge, einstellungen};

pub const EDGAR: &str = "edgar";
/// Selbsttest: Edgars Seite hat edgar_stand erreicht
#[cfg(debug_assertions)]
pub static SELBSTTEST_GESEHEN: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

/// Edgars Ordner: <Konfigurationsordner des Programms>/edgar
pub fn ordner(app: &AppHandle) -> Option<konfig::Ordner> {
    app.path().app_config_dir().ok().map(|d| konfig::Ordner(d.join("edgar")))
}

pub fn gekoppelt(app: &AppHandle) -> bool {
    app.try_state::<Arc<Edgar>>().is_some_and(|e| e.konto().token.is_some())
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
        .visible(false)
        .on_navigation(move |ziel| {
            if lokal(ziel) {
                return true;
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
        SELBSTTEST_GESEHEN.store(true, std::sync::atomic::Ordering::SeqCst);
    }
    let k = e.konto();
    let claude = edgar::kopf::claude_finden();
    json!({
        "gekoppelt": k.token.is_some(),
        "dorf": k.dorf.or_else(|| einstellungen::laden(&app).adresse),
        "claude": claude.map(|p| p.to_string_lossy().into_owned()),
        "edge": edge_bildschirm(&app).is_some(),
        "version": env!("CARGO_PKG_VERSION"),
        "betriebssystem": std::env::consts::OS,
    })
}

#[tauri::command]
pub fn edgar_neues(seit: u64, e: State<'_, Arc<Edgar>>) -> Value {
    e.neues(seit)
}

#[tauri::command]
pub fn edgar_senden(text: String, zeit: String, e: State<'_, Arc<Edgar>>) -> Result<(), String> {
    e.senden(&text, &zeit)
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

/// Dorf-Hauptfenster nach vorn holen
#[tauri::command]
pub fn edgar_dorf_zeigen(app: AppHandle) {
    crate::fenster_zeigen(&app);
}
