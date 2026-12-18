//! Agentendorf als Programm für Mac und Windows (Etappe 6).
//!
//! Das Programm öffnet die Dorf-Adresse (beim ersten Start abgefragt) in einem eigenen Fenster. Die Oberfläche kommt
//! immer vom Server – jedes Deploy ist sofort da. Dazu kommen: Systemmeldungen, Symbol in der Leiste mit der Zahl
//! offener Freigaben, Schnelleingabe per Tastenkürzel, Autostart, automatische (signierte) Updates.
//!
//! Sicherheit: Die Seiten vom Server dürfen nur sechs eigene Befehle aufrufen (melden, zaehler_setzen,
//! schnell_schliessen, glocke, glocke_stopp, edge_fenster) – freigegeben zur Laufzeit genau für den Ursprung der Dorf-Adresse. Keine Dateien, keine Shell.
//! Fremde Links öffnen im normalen Browser.
//!
//! E297: Edgar (edgar/, edgar_fenster.rs) lebt in einem LOKALEN Fenster mit eigenen Befehlen (capabilities/edgar.json) – die
//! Dorf-Seite erreicht keinen davon. Sein Kopf ist die claude-Kommandozeile mit Leifs Abo, seine Hände die Geräte-API.
//!
//! E309: Aus derselben Quelle entstehen ZWEI Programme (geschwister.rs): „Agentendorf“ (tauri.conf.json) und „Edgar“
//! (tauri.edgar.conf.json, eigene Kennung → eigener Ordner, eigener Autostart, eigene Single-Instance, eigene Updates).
//! Sie laufen nebeneinander; Edgar braucht das Agentendorf-Programm nicht. Im Agentendorf gibt es keinen Edgar-Kern mehr –
//! „Edgar öffnen“ startet Edgar.exe.

mod adresse;
mod edge;
pub mod edgar;
mod edgar_fenster;
mod einstellungen;
pub mod geschwister;
mod glocke;

use geschwister::Modus;

use std::net::TcpStream;
use std::sync::Mutex;
use std::time::Duration;

use serde::Serialize;
use tauri::ipc::CapabilityBuilder;
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, RunEvent, Url, WebviewUrl, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_notification::NotificationExt;
use tauri_plugin_opener::OpenerExt;

const HAUPT: &str = "main";
const SCHNELL: &str = "schnell";
const EINRICHTEN: &str = "einrichten";
const LEISTE: &str = "leiste";
pub const SCHNELL_KUERZEL: &str = "CommandOrControl+Shift+Space";
/// E298: Not-Aus für Edgars Hände (überall, auch wenn Edgars Fenster nicht vorn ist).
/// E304: mit Umschalt – Strg+Alt allein ist unter Windows dasselbe wie AltGr: Wer nach „}“ oder „@“ ein Leerzeichen
/// tippt und AltGr noch hält, hätte den Not-Aus ausgelöst (und das Leerzeichen verloren).
pub const NOTAUS_KUERZEL: &str = "CommandOrControl+Shift+Alt+Space";
/// E311 (nur Programm Edgar): Edgar nach vorn holen + das Kopierte mitgeben / mit Edgar sprechen (drücken, sprechen,
/// noch einmal drücken). Wie beim Not-Aus mit Umschalt – Strg+Alt allein ist unter Windows AltGr.
pub const HOLEN_KUERZEL: &str = "CommandOrControl+Shift+Alt+E";
pub const SPRECHEN_KUERZEL: &str = "CommandOrControl+Shift+Alt+S";

#[derive(Default)]
struct Zustand {
    /// Dorf ist geöffnet (Befehle für diesen Ursprung freigegeben)
    offen: Mutex<Option<Url>>,
    /// Einrichtungsseite: Server war nicht erreichbar
    offline: Mutex<bool>,
}

fn erreichbar(url: &Url) -> bool {
    let Ok(adressen) = url.socket_addrs(|| url.port_or_known_default()) else { return false };
    adressen.iter().any(|a| TcpStream::connect_timeout(a, Duration::from_secs(4)).is_ok())
}

async fn erreichbar_async(url: Url) -> bool {
    tauri::async_runtime::spawn_blocking(move || erreichbar(&url)).await.unwrap_or(false)
}

pub(crate) fn fenster_zeigen(app: &AppHandle) {
    let w = app.get_webview_window(HAUPT).or_else(|| app.get_webview_window(EINRICHTEN));
    if let Some(w) = w {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

fn schnell_umschalten(app: &AppHandle) {
    let Some(w) = app.get_webview_window(SCHNELL) else {
        fenster_zeigen(app);
        return;
    };
    if w.is_visible().unwrap_or(false) && w.is_focused().unwrap_or(false) {
        let _ = w.hide();
    } else {
        let _ = w.center();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

fn einrichten_zeigen(app: &AppHandle, offline: bool) -> tauri::Result<()> {
    *app.state::<Zustand>().offline.lock().unwrap() = offline;
    if let Some(w) = app.get_webview_window(EINRICHTEN) {
        let _ = w.eval("window.location.reload()");
        let _ = w.show();
        let _ = w.set_focus();
        return Ok(());
    }
    WebviewWindowBuilder::new(app, EINRICHTEN, WebviewUrl::App("index.html".into()))
        .title("Agentendorf einrichten")
        .inner_size(520.0, 440.0)
        .resizable(false)
        .center()
        .build()?;
    Ok(())
}

/// Öffnet das Dorf: Befehle für genau diesen Ursprung freigeben, Haupt- und Schnell-Fenster anlegen.
fn dorf_oeffnen(app: &AppHandle, url: Url, sichtbar: bool) -> tauri::Result<()> {
    {
        let z = app.state::<Zustand>();
        let mut offen = z.offen.lock().unwrap();
        if offen.is_some() {
            drop(offen);
            fenster_zeigen(app);
            return Ok(());
        }
        app.add_capability(
            CapabilityBuilder::new("dorf")
                .remote(adresse::ursprung(&url))
                .local(false)
                .windows([HAUPT, SCHNELL])
                .permission("allow-melden")
                .permission("allow-zaehler-setzen")
                .permission("allow-schnell-schliessen")
                .permission("allow-glocke")
                .permission("allow-glocke-stopp")
                .permission("allow-edge-fenster"),
        )?;
        *offen = Some(url.clone());
    }

    let dorf = url.clone();
    let dorf_dl = url.clone();
    let h = app.clone();
    let h2 = app.clone();
    let h3 = app.clone();
    #[allow(unused_mut)]
    let mut haupt = WebviewWindowBuilder::new(app, HAUPT, WebviewUrl::External(url.clone()));
    // Nur in Debug-Builds: Selbsttest der Freigaben (DORF_PROGRAMM_SELBSTTEST=1), siehe test/selbsttest.sh
    #[cfg(debug_assertions)]
    if std::env::var("DORF_PROGRAMM_SELBSTTEST").is_ok() {
        haupt = haupt.on_page_load(|w, p| {
            if p.event() == tauri::webview::PageLoadEvent::Finished {
                let _ = w.eval(SELBSTTEST_JS);
            }
        });
    }
    haupt
        .title("Agentendorf")
        .inner_size(1280.0, 820.0)
        .min_inner_size(420.0, 520.0)
        .visible(sichtbar)
        .on_navigation(move |ziel| {
            // E205: VS Code im Codehaus erscheint als Rahmen in der App (auf Mac/Linux läuft auch dessen Navigation hier durch)
            // … und die seiner Webviews (*.vscode-cdn.net), sonst blieben Vorschau und Erweiterungs-Seiten leer (Review E205)
            if adresse::intern(&dorf, ziel) || adresse::codehaus(&dorf, ziel) || adresse::vscode_webview(ziel) {
                return true;
            }
            let _ = h.opener().open_url(ziel.as_str(), None::<&str>);
            false
        })
        .on_new_window(move |ziel, _| {
            let _ = h2.opener().open_url(ziel.as_str(), None::<&str>);
            tauri::webview::NewWindowResponse::Deny
        })
        // E207: Downloads aus dem Dorf (Bibliothek, Chat, Atelier …) – ohne eigenen Handler lädt WKWebView (Mac) gar nichts,
        // und die WebView zeigt nirgends, wo die Datei landet. Ziel ist der Download-Ordner (Vorschlag der WebView, gleiche
        // Namen bekommen „(1)“ …); danach Meldung und der Ordner mit der Datei geht auf. Nur vom eigenen Dorf.
        .on_download(move |_w, ereignis| match ereignis {
            tauri::webview::DownloadEvent::Requested { url, .. } => adresse::intern(&dorf_dl, &url),
            tauri::webview::DownloadEvent::Finished { path, success, .. } => {
                let name = path
                    .as_ref()
                    .and_then(|p| p.file_name())
                    .map(|n| n.to_string_lossy().to_string())
                    .unwrap_or_else(|| "Datei".into());
                let _ = h3
                    .notification()
                    .builder()
                    .title(if success { "Heruntergeladen" } else { "Download fehlgeschlagen" })
                    .body(if success { format!("{name} liegt im Download-Ordner.") } else { format!("{name} konnte nicht gespeichert werden.") })
                    .show();
                if success {
                    if let Some(p) = path {
                        let _ = h3.opener().reveal_item_in_dir(p);
                    }
                }
                true
            }
            _ => true,
        })
        .build()?;

    let schnell = url.join("schnell").unwrap_or_else(|_| url.clone());
    WebviewWindowBuilder::new(app, SCHNELL, WebviewUrl::External(schnell))
        .title("Agentendorf – Schnelleingabe")
        .inner_size(560.0, 240.0)
        .resizable(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .visible(false)
        .center()
        .build()?;

    if let Some(w) = app.get_webview_window(EINRICHTEN) {
        let _ = w.close();
    }
    #[cfg(not(debug_assertions))]
    updates_starten(app.clone(), move |_| Some(url.clone()));
    Ok(())
}

// ---- Befehle der Einrichtungsseite (lokal) ----------------------------------------------------------

#[derive(Serialize)]
struct AdresseStand {
    adresse: Option<String>,
    offline: bool,
}

#[tauri::command]
fn adresse_lesen(app: AppHandle) -> AdresseStand {
    AdresseStand { adresse: einstellungen::laden(&app).adresse, offline: *app.state::<Zustand>().offline.lock().unwrap() }
}

#[tauri::command]
async fn adresse_speichern(app: AppHandle, adresse: String) -> Result<String, String> {
    let url = adresse::pruefen(&adresse)?;
    if !erreichbar_async(url.clone()).await {
        return Err(format!("Unter {} antwortet gerade kein Server. Stimmt die Adresse? Bist du online?", adresse::ursprung(&url)));
    }
    let mut e = einstellungen::laden(&app);
    e.adresse = Some(url.to_string());
    einstellungen::speichern(&app, &e)?;
    // Wechsel der Adresse bei offenem Dorf: neu starten, damit nur der neue Ursprung Befehle aufrufen darf
    if app.state::<Zustand>().offen.lock().unwrap().is_some() {
        app.restart();
    }
    dorf_oeffnen(&app, url.clone(), true).map_err(|e| e.to_string())?;
    Ok(url.to_string())
}

#[tauri::command]
async fn neu_verbinden(app: AppHandle) -> Result<(), String> {
    let url = einstellungen::laden(&app).adresse.and_then(|a| adresse::pruefen(&a).ok()).ok_or("Noch keine Adresse eingetragen.")?;
    if !erreichbar_async(url.clone()).await {
        return Err("Das Dorf ist noch nicht erreichbar.".into());
    }
    dorf_oeffnen(&app, url, true).map_err(|e| e.to_string())
}

// ---- Befehle der Dorf-Seiten (nur für den Ursprung der Dorf-Adresse freigegeben) --------------------

#[tauri::command]
fn melden(app: AppHandle, titel: String, text: String) -> Result<(), String> {
    let titel: String = titel.chars().take(120).collect();
    let text: String = text.chars().take(400).collect();
    app.notification().builder().title(titel).body(text).show().map_err(|e| e.to_string())
}

/// E74: Kirchturm-Glocke – nur „schlag“ oder „gelaeut“, 1–20 Mal
#[tauri::command]
fn glocke(app: AppHandle, art: String, mal: u8) -> Result<(), String> {
    glocke::spielen(&app, &art, mal)
}

#[tauri::command]
fn glocke_stopp(app: AppHandle) {
    #[cfg(debug_assertions)]
    if std::env::var("DORF_PROGRAMM_SELBSTTEST").is_ok() {
        println!("SELBSTTEST glocke_stopp");
    }
    glocke::stoppen(&app);
}

#[tauri::command]
fn zaehler_setzen(app: AppHandle, anzahl: u32) {
    #[cfg(debug_assertions)]
    if std::env::var("DORF_PROGRAMM_SELBSTTEST").is_ok() {
        println!("SELBSTTEST zaehler {anzahl}");
        if anzahl >= 700 {
            // E297: ist Edgars Fenster aufgegangen, erst warten, bis seine Seite sich gemeldet hat (höchstens 20 s)
            if app.get_webview_window(edgar_fenster::EDGAR).is_some() {
                let app = app.clone();
                std::thread::spawn(move || {
                    for _ in 0..200 {
                        if edgar_fenster::SELBSTTEST_GESEHEN.load(std::sync::atomic::Ordering::SeqCst) {
                            break;
                        }
                        std::thread::sleep(Duration::from_millis(100));
                    }
                    app.exit(0);
                });
            } else {
                app.exit(0);
            }
        }
    }
    let n = anzahl.min(999);
    if let Some(t) = app.tray_by_id(LEISTE) {
        let tipp = match n {
            0 => "Agentendorf".to_string(),
            1 => "Agentendorf – 1 Freigabe wartet".to_string(),
            _ => format!("Agentendorf – {n} Freigaben warten"),
        };
        let _ = t.set_tooltip(Some(tipp));
        #[cfg(target_os = "macos")]
        let _ = t.set_title(if n > 0 { Some(n.to_string()) } else { None });
    }
    #[cfg(target_os = "macos")]
    if let Some(w) = app.get_webview_window(HAUPT) {
        let _ = w.set_badge_count(if n > 0 { Some(n as i64) } else { None });
    }
}

/// E296/E309: Knopf „Edgar“ im Dorf – startet das Programm Edgar (läuft es schon, kommt sein Fenster nach vorn). Der Name
/// bleibt, weil die Dorf-Seite ihn seit E296 aufruft. Gestartet wird nur die gemerkte bzw. installierte Edgar.exe, ohne Argumente.
#[tauri::command]
async fn edge_fenster(app: AppHandle) -> Result<(), String> {
    let r = tauri::async_runtime::spawn_blocking(move || geschwister::starten(&app, geschwister::EDGAR)).await.map_err(|e| e.to_string())?;
    #[cfg(debug_assertions)]
    if std::env::var("DORF_PROGRAMM_SELBSTTEST").is_ok() {
        println!("SELBSTTEST edge_fenster {}", if r.is_ok() { "gestartet" } else { "fehlt" });
    }
    r.map(|_| ())
}

#[tauri::command]
fn schnell_schliessen(app: AppHandle) {
    if let Some(w) = app.get_webview_window(SCHNELL) {
        let _ = w.hide();
    }
}

/// Selbsttest (nur Debug): läuft in der Dorf-Seite wie deren eigenes JavaScript.
/// Erlaubt: zaehler_setzen, glocke (nur bekannte Töne), edge_fenster. Verboten: adresse_speichern (nur Einrichtungsseite), Plugin-Befehle ohne Freigabe,
/// Edgars Befehle (E297, nur sein lokales Fenster).
#[cfg(debug_assertions)]
const SELBSTTEST_JS: &str = r#"
(async () => {
  const i = window.__TAURI_INTERNALS__;
  const darf = async (b, a) => { try { await i.invoke(b, a); return true; } catch (e) { return false; } };
  // E315: „offen“ zählt auch einen Befehl, der ERREICHT wurde und nur in der Sache ablehnt („noch kein Fenster“) –
  // verboten ist nur, was Tauri an der Freigabe abweist („… not allowed …“, „… not found“).
  const offen = async (b, a) => { try { await i.invoke(b, a); return true; } catch (e) { return !/not allowed|not found/i.test(String((e && e.message) || e)); } };
  await i.invoke('zaehler_setzen', { anzahl: 3 });
  await i.invoke('glocke', { art: 'schlag', mal: 2 });
  await i.invoke('glocke_stopp');
  await i.invoke('edge_fenster').catch(() => {});
  const verboten = [
    await darf('glocke', { art: '../../etc/passwd', mal: 1 }),
    await offen('adresse_speichern', { adresse: 'https://boese.example' }),
    await offen('neu_verbinden'),
    await offen('plugin:opener|open_url', { url: 'https://boese.example' }),
    await offen('plugin:autostart|disable'),
    // E297: Edgars Befehle gehören nur seinem lokalen Fenster
    await offen('edgar_senden', { text: 'Starte etwas', zeit: '' }),
    await offen('edgar_koppeln', { adresse: 'https://boese.example', code: '123456' }),
    await offen('edgar_aktion', { art: 'freigabe', daten: { id: 'f1', entscheidung: 'ja' } }),
    await offen('edgar_neues', { seit: 0 }),
    // E298: Erlaubnis für Edgars Hände gibt nur Leif in Edgars Fenster
    await offen('edgar_freie_hand', { minuten: 60 }),
    await offen('edgar_erlauben', { nonce: 'x', ja: true }),
    await offen('edgar_sperrliste', { text: '' }),
    // E316: „ohne Fragen“ gibt nur Leif in Edgars Fenster frei
    await offen('edgar_dauer', { text: 'steam' }),
    // E310: „Ich gehe“ meldet Leif im Dorf als weg – nur Edgars Fenster
    await offen('edgar_weg', { weg: true }),
    await offen('edgar_pc_bild', { name: '1.jpg' }),
    // E311: Sprechen und Hinweise nur in Edgars Fenster
    await offen('edgar_sprechen'),
    await offen('edgar_hinweis_weg', { schluessel: 'x' }),
    await offen('edgar_ablage_weg'),
    // E312: die PC-Probe liest Fenster, Musik und Mixer – nur Edgars Fenster
    await offen('edgar_pc_probe'),
    await offen('edgar_update', { installieren: false }),
    // E313: Widgets, ihre Brücke und Links – nur Edgars Fenster (und der Kanarienvogel für niemanden von hier)
    await offen('edgar_widgets'),
    await offen('edgar_widget', { name: 'musik', hell: true, schrift: 15 }),
    await offen('edgar_widget_tun', { name: 'musik', art: 'tun', daten: { griff: 'medien', tat: 'pause' } }),
    await offen('edgar_widget_erlauben', { name: 'musik', ja: true }),
    await offen('edgar_widget_loeschen', { name: 'musik' }),
    await offen('edgar_widget_probe', { offen: [] }),
    await offen('edgar_kanarie', { wo: 'dorf' }),
    await offen('edgar_link', { adresse: 'https://boese.example' }),
    // E314: Griffbrett – Knöpfe drücken, anlegen, löschen nur in Edgars Fenster
    await offen('edgar_knopf', { id: 'pomodoro', zeit: '' }),
    await offen('edgar_knopf_entscheiden', { ja: true, kennung: 1 }),
    await offen('edgar_knopf_loeschen', { id: 'x' }),
    // E315: einfügen (Zwischenablage + Tastendruck in Leifs Fenster) nur auf Leifs Tipp in Edgars Fenster
    await offen('edgar_einfuegen', { text: 'von der Dorf-Seite', ziel: 1 }),
    await offen('edgar_markiertes', { an: true }),
  ];
  // Gegenprobe: Ein freigegebener Befehl, der nur in der Sache ablehnt (unbekannter Ton), MUSS als offen gelten –
  // sonst wäre die Liste oben blind (jede Ablehnung sähe aus wie „verboten“)
  const sieht = await offen('glocke', { art: '../../etc/passwd', mal: 1 });
  await i.invoke('zaehler_setzen', { anzahl: verboten.some(Boolean) || !sieht ? 666 : 777 });
})();
"#;

// ---- Updates ------------------------------------------------------------------------------------------

/// Update-Adresse je Programm: Agentendorf `<dorf>/programme/latest.json`, Edgar `<dorf>/programme/edgar/latest.json`
pub fn update_adresse(dorf: &Url, modus: Modus) -> Result<Url, url::ParseError> {
    dorf.join(match modus {
        Modus::Dorf => "programme/latest.json",
        Modus::Edgar => "programme/edgar/latest.json",
    })
}

/// Nie zwei Prüfungen zugleich – der Takt im Hintergrund und Leifs Knopf in Edgars Einstellungen lüden das Programm
/// sonst doppelt. Wer die Sperre hält, prüft; sie fällt von selbst (auch bei einem Fehler).
static UPDATE_LAEUFT: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

struct UpdateSperre;

impl UpdateSperre {
    fn nehmen() -> Option<Self> {
        (!UPDATE_LAEUFT.swap(true, std::sync::atomic::Ordering::SeqCst)).then_some(UpdateSperre)
    }
}

impl Drop for UpdateSperre {
    fn drop(&mut self) {
        UPDATE_LAEUFT.store(false, std::sync::atomic::Ordering::SeqCst);
    }
}

pub const UPDATE_OHNE_DORF: &str = "Edgar ist noch nicht mit dem Dorf gekoppelt – seine Updates kommen von dort.";
pub const UPDATE_BESETZT: &str = "Edgar prüft oder lädt gerade schon ein Update – einen Moment.";

/// Was Leif zu lesen bekommt, wenn die Prüfung scheitert: der Grund, aber nie die Adresse seines Dorfs
/// (er soll die Zeile weitergeben können)
pub fn update_fehler(grund: &str, dorf: &Url) -> String {
    let mut text = grund.to_string();
    for teil in [dorf.as_str().trim_end_matches('/'), dorf.host_str().unwrap_or("")] {
        if !teil.is_empty() {
            text = text.replace(teil, "<Dorf>");
        }
    }
    format!("Die Update-Prüfung hat nicht geklappt: {text}")
}

/// Leifs Knopf „Nach Update suchen“ (Edgars Einstellungen): `installieren: false` fragt nur, `true` holt die neue
/// Version und startet das Programm neu (dann kommt keine Antwort mehr). Antwort fürs Fenster:
/// `{stand: "aktuell" | "neu" | "entwicklung", version}`; Fehler als Satz für Leif.
pub async fn update_von_hand(app: &AppHandle, dorf: Option<Url>, installieren: bool) -> Result<serde_json::Value, String> {
    let Some(dorf) = dorf else { return Err(UPDATE_OHNE_DORF.into()) };
    let Some(_sperre) = UpdateSperre::nehmen() else { return Err(UPDATE_BESETZT.into()) };
    #[cfg(debug_assertions)]
    {
        // der Entwicklungs-Bau prüft nie (wie der Takt): Er trägt keine Signatur und soll sich nicht selbst ersetzen
        let _ = (app, &dorf, installieren);
        Ok(serde_json::json!({ "stand": "entwicklung" }))
    }
    #[cfg(not(debug_assertions))]
    match update_pruefen(app, &dorf, installieren).await {
        Ok(None) => Ok(serde_json::json!({ "stand": "aktuell" })),
        Ok(Some(version)) => Ok(serde_json::json!({ "stand": "neu", "version": version })),
        Err(e) => {
            let text = update_fehler(&e.to_string(), &dorf);
            eprintln!("{text}");
            Err(text)
        }
    }
}

/// Edgar kennt sein Dorf erst nach dem Koppeln – darum fragt er die Adresse bei jeder Prüfung neu ab
#[cfg(not(debug_assertions))]
fn updates_starten(app: AppHandle, dorf: impl Fn(&AppHandle) -> Option<Url> + Send + 'static) {
    tauri::async_runtime::spawn(async move {
        tokio_schlaf(Duration::from_secs(20)).await;
        loop {
            if let Some(d) = dorf(&app) {
                // hält Leifs Knopf die Sperre, prüft er gerade selbst – der Takt setzt dann einmal aus
                if let Some(_sperre) = UpdateSperre::nehmen() {
                    if let Err(e) = update_pruefen(&app, &d, true).await {
                        eprintln!("{}", update_fehler(&e.to_string(), &d));
                    }
                }
            }
            tokio_schlaf(Duration::from_secs(6 * 3600)).await;
        }
    });
}

#[cfg(not(debug_assertions))]
async fn tokio_schlaf(d: Duration) {
    let _ = tauri::async_runtime::spawn_blocking(move || std::thread::sleep(d)).await;
}

/// Fragt das Dorf nach einer neueren Version dieses Programms. `installieren`: holen, einspielen, neu starten
/// (kehrt dann nicht zurück); sonst nur die Versionsnummer melden.
#[cfg(not(debug_assertions))]
async fn update_pruefen(app: &AppHandle, dorf: &Url, installieren: bool) -> Result<Option<String>, Box<dyn std::error::Error>> {
    use tauri_plugin_updater::UpdaterExt;
    let modus = geschwister::von(app);
    let ende = update_adresse(dorf, modus)?;
    let Some(u) = app.updater_builder().endpoints(vec![ende])?.build()?.check().await? else { return Ok(None) };
    if installieren {
        let name = if modus == Modus::Edgar { "Edgar" } else { "Agentendorf" };
        let _ = app
            .notification()
            .builder()
            .title(format!("{name} wird aktualisiert"))
            .body(format!("Version {} wird installiert – das Programm startet gleich neu.", u.version))
            .show();
        u.download_and_install(|_, _| {}, || {}).await?;
        app.restart();
    }
    Ok(Some(u.version.clone()))
}

// ---- Leiste (Tray) --------------------------------------------------------------------------------------

fn autostart_umschalten(app: &AppHandle, haken: &CheckMenuItem<tauri::Wry>) {
    use tauri_plugin_autostart::ManagerExt;
    let a = app.autolaunch();
    let jetzt = a.is_enabled().unwrap_or(false);
    let _ = if jetzt { a.disable() } else { a.enable() };
    let _ = haken.set_checked(a.is_enabled().unwrap_or(!jetzt));
}

fn leiste_bauen(app: &AppHandle) -> tauri::Result<()> {
    use tauri_plugin_autostart::ManagerExt;
    let an = app.autolaunch().is_enabled().unwrap_or(false);
    let oeffnen = MenuItem::with_id(app, "oeffnen", "Dorf öffnen", true, None::<&str>)?;
    let edgar = MenuItem::with_id(app, "edgar", "Edgar öffnen", true, None::<&str>)?;
    let schnell = MenuItem::with_id(app, "schnell", "Schnelleingabe (Strg/⌘ + Umschalt + Leertaste)", true, None::<&str>)?;
    let autostart = CheckMenuItem::with_id(app, "autostart", "Beim Anmelden starten", true, an, None::<&str>)?;
    let adresse = MenuItem::with_id(app, "adresse", "Dorf-Adresse ändern …", true, None::<&str>)?;
    let beenden = MenuItem::with_id(app, "beenden", "Beenden", true, None::<&str>)?;
    let t1 = PredefinedMenuItem::separator(app)?;
    let t2 = PredefinedMenuItem::separator(app)?;
    let menue = Menu::with_items(app, &[&oeffnen, &edgar, &schnell, &t1, &autostart, &adresse, &t2, &beenden])?;
    let auto = autostart.clone();
    let mut b = TrayIconBuilder::with_id(LEISTE)
        .tooltip("Agentendorf")
        .menu(&menue)
        .show_menu_on_left_click(false)
        .on_menu_event(move |app, e| match e.id.as_ref() {
            "oeffnen" => fenster_zeigen(app),
            "edgar" => {
                if let Err(f) = geschwister::starten(app, geschwister::EDGAR) {
                    let _ = app.notification().builder().title("Edgar").body(f).show();
                }
            }
            "schnell" => schnell_umschalten(app),
            "autostart" => autostart_umschalten(app, &auto),
            "adresse" => {
                let _ = einrichten_zeigen(app, false);
            }
            "beenden" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|leiste, e| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = e {
                fenster_zeigen(leiste.app_handle());
            }
        });
    if let Some(i) = app.default_window_icon() {
        b = b.icon(i.clone());
    }
    b.build(app)?;
    Ok(())
}

/// E309: Leiste des Programms Edgar
fn leiste_edgar(app: &AppHandle) -> tauri::Result<()> {
    use tauri_plugin_autostart::ManagerExt;
    let an = app.autolaunch().is_enabled().unwrap_or(false);
    let oeffnen = MenuItem::with_id(app, "edgar", "Edgar öffnen", true, None::<&str>)?;
    let dorf = MenuItem::with_id(app, "dorf", "Agentendorf öffnen", true, None::<&str>)?;
    let notaus = MenuItem::with_id(app, "notaus", "Not-Aus (Strg + Umschalt + Alt + Leertaste)", true, None::<&str>)?;
    let autostart = CheckMenuItem::with_id(app, "autostart", "Beim Anmelden starten", true, an, None::<&str>)?;
    let beenden = MenuItem::with_id(app, "beenden", "Edgar beenden", true, None::<&str>)?;
    let t1 = PredefinedMenuItem::separator(app)?;
    let t2 = PredefinedMenuItem::separator(app)?;
    let menue = Menu::with_items(app, &[&oeffnen, &dorf, &notaus, &t1, &autostart, &t2, &beenden])?;
    let auto = autostart.clone();
    let mut b = TrayIconBuilder::with_id(LEISTE)
        .tooltip("Edgar")
        .menu(&menue)
        .show_menu_on_left_click(false)
        .on_menu_event(move |app, e| match e.id.as_ref() {
            "edgar" => {
                let _ = edgar_fenster::oeffnen(app);
            }
            "dorf" => edgar_fenster::dorf_zeigen(app),
            "notaus" => {
                if let Some(e) = app.try_state::<std::sync::Arc<edgar::Edgar>>() {
                    e.stopp();
                }
            }
            "autostart" => autostart_umschalten(app, &auto),
            "beenden" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|leiste, e| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = e {
                let _ = edgar_fenster::oeffnen(leiste.app_handle());
            }
        });
    if let Some(i) = app.default_window_icon() {
        b = b.icon(i.clone());
    }
    b.build(app)?;
    Ok(())
}

fn autostart_einmal(h: &AppHandle) {
    // Autostart beim ersten Start einschalten (Leifs Wunsch); danach entscheidet das Häkchen in der Leiste
    let mut e = einstellungen::laden(h);
    if !e.autostart_eingerichtet {
        use tauri_plugin_autostart::ManagerExt;
        let _ = h.autolaunch().enable();
        e.autostart_eingerichtet = true;
        let _ = einstellungen::speichern(h, &e);
    }
}

fn kuerzel(h: &AppHandle, k: &str) {
    use tauri_plugin_global_shortcut::GlobalShortcutExt;
    if let Err(e) = h.global_shortcut().register(k) {
        eprintln!("Tastenkürzel {k} nicht verfügbar: {e}");
    }
}

/// E309: Start als Programm „Edgar“ – Kern, Fenster, Not-Aus, Leiste. Kein Dorf-Fenster, keine Schnelleingabe.
fn edgar_starten(h: &AppHandle, autostart_lauf: bool) -> tauri::Result<()> {
    if let Some(o) = edgar_fenster::ordner(h) {
        // erster Start: Verlauf, Kopplung, Erlaubnisse … aus dem Agentendorf-Programm übernehmen (dort lief Edgar bis E308)
        if let Some(alt) = geschwister::ordner_von(h, geschwister::DORF) {
            match geschwister::daten_uebernehmen(&alt.join("edgar"), &o.0) {
                Ok(true) => eprintln!("Edgar: Daten aus dem Agentendorf-Programm übernommen."),
                Ok(false) => {}
                Err(e) => eprintln!("Edgar: Übernahme fehlgeschlagen: {e}"),
            }
        }
        let programm = std::env::current_exe().unwrap_or_default();
        let e = edgar::Edgar::neu(o, programm);
        let arbeiter = e.clone();
        std::thread::spawn(move || arbeiter.arbeiten());
        // E314: Sofort-Spur – eindeutige Kurzbefehle ohne claude, auch während Edgar arbeitet
        let sofort = e.clone();
        std::thread::spawn(move || sofort.sofort_schleife());
        // E310: Weg-Modus + Post aus Telegram (nur im Programm Edgar)
        let weg = e.clone();
        std::thread::spawn(move || weg.weg_schleife());
        edgar::haende::protokoll_aufraeumen(&e.ordner, edgar::haende::jetzt());
        h.manage(e);
        edgar_fenster::rahmen_waechter(h.clone());
    }
    leiste_edgar(h)?;
    kuerzel(h, NOTAUS_KUERZEL);
    kuerzel(h, HOLEN_KUERZEL);
    kuerzel(h, SPRECHEN_KUERZEL);
    autostart_einmal(h);
    // beim Anmelden nur dann gleich da, wenn der Edge dran ist – sonst wartet Edgar in der Leiste
    if !autostart_lauf || edgar_fenster::edge_bildschirm(h).is_some() {
        let _ = edgar_fenster::oeffnen(h);
    }
    #[cfg(debug_assertions)]
    if std::env::var("DORF_PROGRAMM_SELBSTTEST").is_ok() {
        // Selbsttest: beenden, sobald Edgars Seite wartet (höchstens 30 s) – dann noch kurz für den Rahmen
        let app = h.clone();
        std::thread::spawn(move || {
            for _ in 0..300 {
                if edgar_fenster::SELBSTTEST_GESEHEN.load(std::sync::atomic::Ordering::SeqCst) {
                    break;
                }
                std::thread::sleep(Duration::from_millis(100));
            }
            std::thread::sleep(Duration::from_secs(3));
            // E313: Edgars Seite prüft beim Start den Käfig der Widgets – hier muss er dicht sein
            let kaefig = || match edgar_fenster::KAEFIG.stand() {
                None => "ungeprueft".to_string(),
                Some(o) if o.is_empty() => "dicht".to_string(),
                Some(o) => format!("offen:{}", o.join(",")),
            };
            for _ in 0..150 {
                if edgar_fenster::KAEFIG.stand().is_some() {
                    break;
                }
                std::thread::sleep(Duration::from_millis(100));
            }
            println!("SELBSTTEST kaefig-ergebnis {}", kaefig());
            // E312: die PC-Probe mit den echten Händen (unter Xvfb: Bildschirm ja, Musik und Mixer ehrlich „nur Windows“)
            if let Some(e) = app.try_state::<std::sync::Arc<edgar::Edgar>>() {
                let mut pc = edgar::haende::Echt::default();
                let kreis = edgar::kreis::probe(&mut pc, &mut edgar::kreis::EchteAblage, &e.ordner);
                let p = edgar::griffe::probe(&mut pc, &e.ordner, &e.zeiten(), None, &edgar_fenster::KAEFIG.stand(), Some(kreis));
                let teile: Vec<String> = p["zeilen"]
                    .as_array()
                    .map(|z| {
                        z.iter()
                            .map(|z| {
                                let ok = match z["ok"].as_bool() {
                                    Some(true) => "ok",
                                    Some(false) => "FEHLER",
                                    None => "--",
                                };
                                format!("{}:{ok}", z["teil"].as_str().unwrap_or_default().replace(' ', "_"))
                            })
                            .collect()
                    })
                    .unwrap_or_default();
                println!("SELBSTTEST probe {}", teile.join(" "));
            }
            // E313: ein echtes Widget im echten Fenster – das Dokument kommt über das Protokoll (gegen eine Einmal-Karte),
            // sein Skript läuft im Käfig und erreicht über die Brücke das Programm (der Mixer liest als Erstes den Mixer)
            if edgar_fenster::KAEFIG.stand().is_some_and(|o| o.is_empty()) {
                if let Some(w) = app.get_webview_window(edgar_fenster::EDGAR) {
                    let _ = w.eval("window.__TAURI_INTERNALS__.invoke('edgar_buehne', { karte: { art: 'widget', name: 'mixer' } });");
                }
                let bitte = || edgar_fenster::SELBSTTEST_WIDGET.lock().unwrap_or_else(|x| x.into_inner()).clone();
                for _ in 0..150 {
                    if !bitte().is_empty() {
                        break;
                    }
                    std::thread::sleep(Duration::from_millis(100));
                }
                println!("SELBSTTEST widget-bruecke {}", if bitte().is_empty() { "stumm".to_string() } else { bitte() });
            }
            // E314: Sofort-Spur und Griffbrett im echten Fenster – ein Kurzbefehl und ein Knopf-Tipp über die Seite,
            // erledigt vom Programm selbst (kein claude: Das gibt es hier gar nicht)
            if let (Some(w), Some(e)) = (app.get_webview_window(edgar_fenster::EDGAR), app.try_state::<std::sync::Arc<edgar::Edgar>>()) {
                let buehne = || e.neues(0, None, 0)["buehne"]["art"].as_str().unwrap_or("leer").to_string();
                let warte = |art: &str| {
                    for _ in 0..100 {
                        if buehne() == art {
                            break;
                        }
                        std::thread::sleep(Duration::from_millis(100));
                    }
                    buehne()
                };
                let _ = w.eval("window.__TAURI_INTERNALS__.invoke('edgar_senden', { text: 'zeig heute', zeit: '', ablage: false });");
                let karte = warte("heute");
                let zeile = e.neues(0, None, 0)["eintraege"].as_array().is_some_and(|l| l.iter().any(|x| x["von"] == "sofort"));
                println!("SELBSTTEST sofort-spur {karte} {}", if zeile { "zeile" } else { "stumm" });
                let _ = w.eval("window.__TAURI_INTERNALS__.invoke('edgar_knopf', { id: 'todos', zeit: '' });");
                println!("SELBSTTEST griffbrett {}", warte("todos"));
            }
            // E313, Gegenprobe: dieselbe Probe OHNE Käfig muss den Kanarienvogel erreichen – sonst misst die Prüfung nichts
            if edgar_fenster::KAEFIG.stand().is_some_and(|o| o.is_empty()) {
                if let Some(w) = app.get_webview_window(edgar_fenster::EDGAR) {
                    let ziel = edgar::widgets::adresse(edgar::widgets::PROTOKOLL, "/kontrolle", cfg!(windows));
                    let _ = w.eval(format!("(() => {{ const r = document.createElement('iframe'); r.src = '{ziel}'; r.hidden = true; document.body.append(r); }})();"));
                }
                for _ in 0..80 {
                    if edgar_fenster::KAEFIG.stand().is_some_and(|o| !o.is_empty()) {
                        break;
                    }
                    std::thread::sleep(Duration::from_millis(100));
                }
                println!("SELBSTTEST kaefig-kontrolle {}", kaefig());
            }
            println!("SELBSTTEST edgar ende");
            app.exit(0);
        });
    }
    #[cfg(not(debug_assertions))]
    updates_starten(h.clone(), |app| app.try_state::<std::sync::Arc<edgar::Edgar>>().and_then(|e| e.konto().dorf).and_then(|d| adresse::pruefen(&d).ok()));
    Ok(())
}

fn dorf_starten(h: &AppHandle, autostart_lauf: bool) -> tauri::Result<()> {
    leiste_bauen(h)?;
    kuerzel(h, SCHNELL_KUERZEL);
    autostart_einmal(h);
    let e = einstellungen::laden(h);
    match e.adresse.as_deref().and_then(|a| adresse::pruefen(a).ok()) {
        None => einrichten_zeigen(h, false)?,
        Some(url) if erreichbar(&url) => dorf_oeffnen(h, url, !autostart_lauf)?,
        Some(_) if autostart_lauf => {
            // beim Anmelden noch kein Netz: still in der Leiste warten, später erneut versuchen
            let h2 = h.clone();
            tauri::async_runtime::spawn(async move {
                for _ in 0..60 {
                    let _ = tauri::async_runtime::spawn_blocking(|| std::thread::sleep(Duration::from_secs(30))).await;
                    let url = einstellungen::laden(&h2).adresse.and_then(|a| adresse::pruefen(&a).ok());
                    if let Some(url) = url {
                        if erreichbar_async(url.clone()).await {
                            let h3 = h2.clone();
                            let _ = h2.run_on_main_thread(move || {
                                let _ = dorf_oeffnen(&h3, url, false);
                            });
                            break;
                        }
                    }
                }
            });
        }
        Some(_) => einrichten_zeigen(h, true)?,
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let autostart_lauf = std::env::args().any(|a| a == "--autostart");
    let kontext = tauri::generate_context!();
    let modus = geschwister::modus(&kontext.config().identifier);
    tauri::Builder::default()
        // muss als erstes Plugin registriert sein: zweiter Start → vorhandenes Fenster zeigen
        .plugin(tauri_plugin_single_instance::init(move |app, _args, _cwd| match modus {
            Modus::Dorf => fenster_zeigen(app),
            Modus::Edgar => {
                let _ = edgar_fenster::oeffnen(app);
            }
        }))
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_window_state::Builder::default().with_denylist(&[SCHNELL, EINRICHTEN, edgar_fenster::EDGAR, edgar_fenster::RAHMEN]).build())
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, Some(vec!["--autostart"])))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, kuerzel, ereignis| {
                    if ereignis.state() == tauri_plugin_global_shortcut::ShortcutState::Pressed {
                        let ist = |k: &str| k.parse::<tauri_plugin_global_shortcut::Shortcut>().is_ok_and(|n| n.id() == kuerzel.id());
                        let edgar = app.try_state::<std::sync::Arc<edgar::Edgar>>();
                        match edgar {
                            Some(e) if ist(NOTAUS_KUERZEL) => e.stopp(),
                            Some(_) if ist(HOLEN_KUERZEL) => edgar_fenster::holen(app),
                            Some(e) => {
                                if ist(SPRECHEN_KUERZEL) {
                                    // das Mikrofon zu öffnen kann dauern – nicht im Faden der Tastatur
                                    let e = e.inner().clone();
                                    std::thread::spawn(move || e.sprechen_umschalten());
                                }
                            }
                            None => {
                                if !ist(NOTAUS_KUERZEL) {
                                    schnell_umschalten(app);
                                }
                            }
                        }
                    }
                })
                .build(),
        )
        .manage(Zustand::default())
        .manage(glocke::Glocke::default())
        .manage(modus)
        .invoke_handler(tauri::generate_handler![adresse_lesen, adresse_speichern, neu_verbinden, melden, zaehler_setzen, schnell_schliessen, glocke, glocke_stopp, edge_fenster,
            edgar_fenster::edgar_stand, edgar_fenster::edgar_neues, edgar_fenster::edgar_senden, edgar_fenster::edgar_stopp,
            edgar_fenster::edgar_neu, edgar_fenster::edgar_buehne, edgar_fenster::edgar_koppeln, edgar_fenster::edgar_entkoppeln,
            edgar_fenster::edgar_dorf, edgar_fenster::edgar_aktion, edgar_fenster::edgar_dorf_zeigen,
            edgar_fenster::edgar_erlauben, edgar_fenster::edgar_freie_hand, edgar_fenster::edgar_notaus, edgar_fenster::edgar_protokoll, edgar_fenster::edgar_pc_probe,
            edgar_fenster::edgar_pc_bild, edgar_fenster::edgar_sperrliste, edgar_fenster::edgar_dauer, edgar_fenster::edgar_weg,
            edgar_fenster::edgar_hinweis_weg, edgar_fenster::edgar_ablage_weg, edgar_fenster::edgar_sprechen, edgar_fenster::edgar_sprechen_abbrechen,
            edgar_fenster::edgar_widgets, edgar_fenster::edgar_widget, edgar_fenster::edgar_widget_tun, edgar_fenster::edgar_widget_erlauben,
            edgar_fenster::edgar_widget_loeschen, edgar_fenster::edgar_widget_probe, edgar_fenster::edgar_kanarie, edgar_fenster::edgar_link,
            edgar_fenster::edgar_knopf, edgar_fenster::edgar_knopf_entscheiden, edgar_fenster::edgar_knopf_loeschen,
            edgar_fenster::edgar_einfuegen, edgar_fenster::edgar_markiertes, edgar_fenster::edgar_update])
        // E313: Widget-Dokumente für Rahmen in Edgars Fenster – jedes im Käfig (sandbox, kein Netz), nur gegen Einmal-Karte.
        // Der Rechner heißt „kaefig“, nie „localhost“: Sonst hielte Tauri das Dokument unter Windows für eine lokale Seite.
        .register_uri_scheme_protocol(edgar::widgets::PROTOKOLL, |ctx, anfrage| edgar_fenster::widget_protokoll(ctx.app_handle(), ctx.webview_label(), &anfrage))
        // … und der Kanarienvogel: Hier kommt nur an, was aus dem Käfig ausgebrochen ist
        .register_uri_scheme_protocol(edgar::widgets::KANARIE, |ctx, anfrage| edgar_fenster::kanarie_protokoll(ctx.webview_label(), &anfrage))
        .setup(move |app| {
            let h = app.handle().clone();
            geschwister::pfad_merken(&h);
            match modus {
                Modus::Edgar => edgar_starten(&h, autostart_lauf),
                Modus::Dorf => dorf_starten(&h, autostart_lauf),
            }
            .map_err(Into::into)
        })
        .on_window_event(|w, e| {
            // Haupt-, Schnell- und Edgars Fenster nur ausblenden – das Programm bleibt in der Leiste (Tastenkürzel, Meldungen)
            if let WindowEvent::CloseRequested { api, .. } = e {
                if w.label() == HAUPT || w.label() == SCHNELL || w.label() == edgar_fenster::EDGAR {
                    api.prevent_close();
                    let _ = w.hide();
                }
            }
        })
        .build(kontext)
        .expect("Agentendorf konnte nicht starten")
        .run(move |app, e| match e {
            // ohne offene Fenster weiterlaufen (Leiste): Edgar immer, das Dorf, solange es eingerichtet ist
            RunEvent::ExitRequested { code: None, api, .. } if modus == Modus::Edgar || app.get_webview_window(HAUPT).is_some() => api.prevent_exit(),
            #[cfg(target_os = "macos")]
            RunEvent::Reopen { .. } => match modus {
                Modus::Dorf => fenster_zeigen(app),
                Modus::Edgar => {
                    let _ = edgar_fenster::oeffnen(app);
                }
            },
            _ => {}
        });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn update_adresse_je_programm() {
        let d = Url::parse("https://dorf.example/").unwrap();
        assert_eq!(update_adresse(&d, Modus::Dorf).unwrap().as_str(), "https://dorf.example/programme/latest.json");
        assert_eq!(update_adresse(&d, Modus::Edgar).unwrap().as_str(), "https://dorf.example/programme/edgar/latest.json");
    }

    #[test]
    fn update_von_hand_nie_doppelt_und_ohne_adresse_im_fehler() {
        // die Sperre: Wer sie hält, prüft – ein zweiter bekommt sie erst, wenn der erste fertig ist
        let erste = UpdateSperre::nehmen().expect("frei");
        assert!(UpdateSperre::nehmen().is_none());
        drop(erste);
        let zweite = UpdateSperre::nehmen().expect("wieder frei");
        drop(zweite);
        // der Fehlertext nennt den Grund, aber weder die Adresse noch den Rechnernamen des Dorfs
        let d = Url::parse("https://leifs-dorf.example/").unwrap();
        let text = update_fehler("error sending request for url (https://leifs-dorf.example/programme/edgar/latest.json): dns error für leifs-dorf.example", &d);
        assert!(text.starts_with("Die Update-Prüfung hat nicht geklappt: "), "{text}");
        assert!(!text.contains("leifs-dorf"), "{text}");
        assert!(text.contains("<Dorf>/programme/edgar/latest.json") && text.contains("dns error"), "{text}");
    }
}
