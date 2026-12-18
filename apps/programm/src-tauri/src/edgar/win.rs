//! E312: der Windows-Teil der direkten Griffe (griffe.rs) – Mediensitzung (was läuft, Pause/Weiter), Mixer über
//! Core Audio (gesamt und je Programm), Fenster nach vorn holen und anordnen.
//!
//! Hier wird gegen die Windows-Schnittstellen übersetzt und geprüft (`cargo check --target x86_64-pc-windows-gnu`);
//! AUSGEFÜHRT wurde nichts davon in der Entwicklung – erst auf Leifs PC. Darum die PC-Probe (Einstellungen → „PC-Probe“),
//! die jeden Teil einmal anfasst und sagt, was geht. Jede Funktion gibt einen lesbaren Fehler zurück statt abzustürzen.
//!
//! Fäden: Core Audio braucht COM auf dem aufrufenden Faden (`com()`); WinRT (Mediensitzung) richtet windows-rs selbst
//! ein. Die blockierenden `.join()` nie auf dem Fenster-Faden aufrufen (dort wartet die Ereignisschleife) – der MCP-
//! Prozess hat keinen, die App ruft über `blockierend`.
use windows::core::{Interface, PWSTR};
use windows::Media::Control::{
    GlobalSystemMediaTransportControlsSession as Sitzung, GlobalSystemMediaTransportControlsSessionManager as Verwalter, GlobalSystemMediaTransportControlsSessionPlaybackStatus as Status,
};
use windows::Win32::Foundation::{CloseHandle, HWND, S_OK};
use windows::Win32::Graphics::Gdi::{GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST};
use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
use windows::Win32::Media::Audio::{eMultimedia, eRender, AudioSessionStateExpired, IAudioSessionControl2, IAudioSessionManager2, IMMDevice, IMMDeviceEnumerator, ISimpleAudioVolume, MMDeviceEnumerator};
use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED};
use windows::Win32::System::DataExchange::{CountClipboardFormats, GetClipboardSequenceNumber, IsClipboardFormatAvailable, RegisterClipboardFormatW};
use windows::Win32::System::Threading::{OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION};
use windows::Win32::UI::Input::KeyboardAndMouse::{keybd_event, GetAsyncKeyState, KEYEVENTF_KEYUP, VK_CONTROL, VK_LWIN, VK_MENU, VK_RWIN, VK_SHIFT};
use windows::Win32::UI::WindowsAndMessaging::{
    GetAncestor, GetClassNameW, GetForegroundWindow, GetWindowLongPtrW, IsIconic, GWL_EXSTYLE, WS_EX_TRANSPARENT, IsWindow, IsZoomed, SetForegroundWindow, SetWindowPos, ShowWindow, GA_ROOTOWNER, SWP_NOACTIVATE, SWP_NOZORDER,
    SW_MAXIMIZE, SW_MINIMIZE, SW_RESTORE,
};

use super::griffe::{programm_name, FensterTat, MedienStand, MedienTat, Mixer, Regler};

fn f<E: std::fmt::Display>(e: E) -> String {
    e.to_string()
}

/// COM für diesen Faden (einmal). Schon eingerichtet – auch in der anderen Art – ist kein Fehler: Dann steht COM bereit.
fn com() {
    thread_local! {
        static DA: () = unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        };
    }
    DA.with(|_| ());
}

// ───────────────────────── Medien ─────────────────────────

/// so lange darf die Mediensitzung für eine Antwort brauchen
const MEDIEN_FRIST: std::time::Duration = std::time::Duration::from_secs(4);

/// Die Mediensitzung gehört einem fremden Programm; `.join()` wartet ohne Ende. Antwortet es nicht, soll weder Edgars
/// Zug noch die PC-Probe hängen: eigener Faden, begrenzte Wartezeit (ein hängender Faden bleibt liegen und stört nicht).
fn mit_frist<T: Send + 'static>(arbeit: impl FnOnce() -> Result<T, String> + Send + 'static) -> Result<T, String> {
    let (tx, rx) = std::sync::mpsc::channel();
    std::thread::spawn(move || {
        let _ = tx.send(arbeit());
    });
    rx.recv_timeout(MEDIEN_FRIST).unwrap_or_else(|_| Err("Die Mediensitzung von Windows antwortet nicht.".into()))
}

/// die Mediensitzung, die Windows gerade für „die aktuelle“ hält (None = kein Programm meldet eine)
fn sitzung() -> Result<Option<Sitzung>, String> {
    let v = Verwalter::RequestAsync().map_err(f)?.join().map_err(f)?;
    Ok(v.GetCurrentSession().ok())
}

pub fn medien_stand() -> Result<Option<MedienStand>, String> {
    mit_frist(medien_stand_jetzt)
}

fn medien_stand_jetzt() -> Result<Option<MedienStand>, String> {
    let Some(s) = sitzung()? else { return Ok(None) };
    let programm = s.SourceAppUserModelId().map(|h| programm_name(&h.to_string())).unwrap_or_default();
    let spielt = s.GetPlaybackInfo().and_then(|i| i.PlaybackStatus()).ok().and_then(|st| if st == Status::Playing { Some(true) } else if st == Status::Paused || st == Status::Stopped { Some(false) } else { None });
    let (titel, interpret) = match s.TryGetMediaPropertiesAsync().and_then(|o| o.join()) {
        Ok(p) => (p.Title().map(|h| h.to_string()).unwrap_or_default(), p.Artist().map(|h| h.to_string()).unwrap_or_default()),
        Err(_) => Default::default(),
    };
    Ok(Some(MedienStand { titel: titel.chars().take(200).collect(), interpret: interpret.chars().take(200).collect(), programm, spielt }))
}

/// Ok(true) = die Sitzung hat es angenommen; Ok(false) = keine Sitzung oder abgelehnt → der Aufrufer nimmt die Medientaste
pub fn medien(t: MedienTat) -> Result<bool, String> {
    mit_frist(move || medien_jetzt(t))
}

fn medien_jetzt(t: MedienTat) -> Result<bool, String> {
    let Some(s) = sitzung()? else { return Ok(false) };
    let op = match t {
        MedienTat::Spielen => s.TryPlayAsync(),
        MedienTat::Pause => s.TryPauseAsync(),
        MedienTat::Umschalten => s.TryTogglePlayPauseAsync(),
        MedienTat::Weiter => s.TrySkipNextAsync(),
        MedienTat::Zurueck => s.TrySkipPreviousAsync(),
        MedienTat::Stopp => s.TryStopAsync(),
    };
    op.and_then(|o| o.join()).map_err(f)
}

// ───────────────────────── Mixer ─────────────────────────

fn wiedergabe() -> Result<IMMDevice, String> {
    com();
    unsafe {
        let e: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).map_err(|e| format!("Kein Zugriff auf die Tongeräte: {e}"))?;
        e.GetDefaultAudioEndpoint(eRender, eMultimedia).map_err(|e| format!("Kein Wiedergabegerät: {e}"))
    }
}

fn prozess_name(pid: u32) -> Option<String> {
    unsafe {
        let h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
        let mut puffer = [0u16; 1024];
        let mut n = puffer.len() as u32;
        let r = QueryFullProcessImageNameW(h, PROCESS_NAME_WIN32, PWSTR(puffer.as_mut_ptr()), &mut n);
        let _ = CloseHandle(h);
        r.ok()?;
        let name = programm_name(&String::from_utf16_lossy(&puffer[..(n as usize).min(puffer.len())]));
        (!name.is_empty()).then_some(name)
    }
}

/// alle Tonsitzungen am Standard-Wiedergabegerät: (Programmname, Regler)
fn sitzungen(d: &IMMDevice) -> Result<Vec<(String, ISimpleAudioVolume)>, String> {
    unsafe {
        let m: IAudioSessionManager2 = d.Activate(CLSCTX_ALL, None).map_err(f)?;
        let liste = m.GetSessionEnumerator().map_err(f)?;
        let n = liste.GetCount().map_err(f)?;
        let mut v = Vec::new();
        for i in 0..n {
            let Ok(c) = liste.GetSession(i) else { continue };
            if c.GetState().map(|s| s == AudioSessionStateExpired).unwrap_or(true) {
                continue;
            }
            let Ok(c2) = c.cast::<IAudioSessionControl2>() else { continue };
            let name = if c2.IsSystemSoundsSession() == S_OK {
                "Systemklänge".to_string()
            } else {
                match c2.GetProcessId() {
                    Ok(pid) if pid != 0 => prozess_name(pid).unwrap_or_else(|| format!("Prozess {pid}")),
                    _ => continue,
                }
            };
            let Ok(l) = c.cast::<ISimpleAudioVolume>() else { continue };
            v.push((name, l));
        }
        Ok(v)
    }
}

fn prozent(x: f32) -> u8 {
    (x.clamp(0.0, 1.0) * 100.0).round() as u8
}

pub fn mixer() -> Result<Mixer, String> {
    let d = wiedergabe()?;
    let gesamt = unsafe {
        let v: IAudioEndpointVolume = d.Activate(CLSCTX_ALL, None).map_err(f)?;
        Regler { id: "gesamt".into(), name: "Gesamt".into(), wert: prozent(v.GetMasterVolumeLevelScalar().map_err(f)?), stumm: v.GetMute().map_err(f)?.as_bool() }
    };
    // ein Programm kann mehrere Sitzungen haben (Browser): zusammen ein Regler – der lauteste Wert, stumm nur wenn alle
    let mut programme: Vec<Regler> = Vec::new();
    for (name, l) in sitzungen(&d)? {
        let id = name.to_lowercase();
        let (wert, stumm) = unsafe { (prozent(l.GetMasterVolume().unwrap_or(0.0)), l.GetMute().map(|b| b.as_bool()).unwrap_or(false)) };
        match programme.iter_mut().find(|r| r.id == id) {
            Some(r) => {
                r.wert = r.wert.max(wert);
                r.stumm &= stumm;
            }
            None => programme.push(Regler { id, name, wert, stumm }),
        }
    }
    programme.sort_by(|a, b| a.id.cmp(&b.id));
    Ok(Mixer { gesamt: Some(gesamt), programme })
}

/// `ziel` = „gesamt“ oder die id eines Reglers (Programmname klein) – dann alle Sitzungen dieses Programms
pub fn lautstaerke(ziel: &str, wert: Option<u8>, stumm: Option<bool>) -> Result<(), String> {
    let d = wiedergabe()?;
    let anteil = wert.map(|w| w.min(100) as f32 / 100.0);
    if ziel == "gesamt" {
        unsafe {
            let v: IAudioEndpointVolume = d.Activate(CLSCTX_ALL, None).map_err(f)?;
            if let Some(a) = anteil {
                v.SetMasterVolumeLevelScalar(a, std::ptr::null()).map_err(f)?;
            }
            if let Some(s) = stumm {
                v.SetMute(s, std::ptr::null()).map_err(f)?;
            }
        }
        return Ok(());
    }
    let mut n = 0;
    for (name, l) in sitzungen(&d)? {
        if name.to_lowercase() != ziel {
            continue;
        }
        unsafe {
            if let Some(a) = anteil {
                l.SetMasterVolume(a, std::ptr::null()).map_err(f)?;
            }
            if let Some(s) = stumm {
                l.SetMute(s, std::ptr::null()).map_err(f)?;
            }
        }
        n += 1;
    }
    if n == 0 {
        return Err("Dieses Programm spielt gerade keinen Ton.".into());
    }
    Ok(())
}

// ───────────────────────── Fenster ─────────────────────────

/// xcap liefert das Fenster-Handle als u32; Windows-Handles sind 32 Bit, vorzeichenerweitert
fn handle(id: u32) -> HWND {
    HWND(id as i32 as isize as *mut core::ffi::c_void)
}

/// das vorderste Fenster (0 = keins) – für E315 „dorthin zurück“
pub fn vorderstes() -> u32 {
    unsafe { GetForegroundWindow().0 as usize as u32 }
}

// ───────────────────────── E315: Zwischenablage und Tasten (kreis.rs) ─────────────────────────

/// zählt bei jeder Änderung der Zwischenablage hoch – so merkt das Kürzel, ob „Kopieren“ etwas hineingelegt hat
pub fn ablage_folge() -> u64 {
    unsafe { GetClipboardSequenceNumber() as u64 }
}

/// liegt etwas in der Zwischenablage, das kein Text ist (Bild, Dateien)? Das könnte das Programm nicht zurücklegen.
pub fn ablage_anderes() -> bool {
    // CF_TEXT = 1, CF_UNICODETEXT = 13 (Winuser.h)
    unsafe { CountClipboardFormats() > 0 && IsClipboardFormatAvailable(13).is_err() && IsClipboardFormatAvailable(1).is_err() }
}

/// trägt die Zwischenablage eine der Marken, mit denen ein Programm sagt „das ist vertraulich“ (Passwortmanager)?
/// Namen laut Microsoft („Cloud Clipboard and Clipboard History Formats“). Schon das Vorhandensein zählt.
pub fn ablage_geheim() -> bool {
    use windows::core::w;
    [w!("ExcludeClipboardContentFromMonitorProcessing"), w!("CanIncludeInClipboardHistory"), w!("CanUploadToCloudClipboard")].iter().any(|name| unsafe {
        let nr = RegisterClipboardFormatW(*name);
        nr != 0 && IsClipboardFormatAvailable(nr).is_ok()
    })
}

/// die Fensterklasse – ein Konsolenfenster („ConsoleWindowClass“) trägt den Titel des Programms, das darin läuft
pub fn fenster_klasse(id: u32) -> Option<String> {
    let mut puffer = [0u16; 256];
    let n = unsafe { GetClassNameW(handle(id), &mut puffer) };
    (n > 0).then(|| String::from_utf16_lossy(&puffer[..(n as usize).min(puffer.len())]))
}

/// lässt das Fenster Klicks durch (WS_EX_TRANSPARENT)? So sind Einblendungen gebaut, durch die man hindurchsieht – sie
/// verdecken beim Schwärzen kein gesperrtes Fenster darunter
pub fn durchsichtig(id: u32) -> bool {
    let stil = unsafe { GetWindowLongPtrW(handle(id), GWL_EXSTYLE) } as u32;
    stil & WS_EX_TRANSPARENT.0 != 0
}

/// hat Leif Strg, Umschalt, Alt, die Windows-Taste UND die Buchstabentaste des Holen-Kürzels losgelassen? (Hält er das
/// E noch, tippte dessen Wiederholung über die Markierung, bevor „Kopieren“ ankommt.)
pub fn umschalter_los() -> bool {
    // das oberste Bit = gerade gedrückt; 0x45 = die Taste E
    [VK_CONTROL.0 as i32, VK_SHIFT.0 as i32, VK_MENU.0 as i32, VK_LWIN.0 as i32, VK_RWIN.0 as i32, 0x45].iter().all(|v| unsafe { GetAsyncKeyState(*v) } >= 0)
}

unsafe fn nach_vorn(h: HWND) -> Result<(), String> {
    unsafe {
        if IsIconic(h).as_bool() {
            let _ = ShowWindow(h, SW_RESTORE);
        }
        if !SetForegroundWindow(h).as_bool() || GetForegroundWindow() != h {
            // Windows lässt nur den Prozess, der gerade Eingaben bekommt, ein Fenster nach vorn holen. Eine gedrückte
            // Alt-Taste hebt diese Sperre auf (der übliche Weg; losgelassen wird sie erst im neuen Fenster).
            keybd_event(VK_MENU.0 as u8, 0, Default::default(), 0);
            let _ = SetForegroundWindow(h);
            keybd_event(VK_MENU.0 as u8, 0, KEYEVENTF_KEYUP, 0);
        }
        std::thread::sleep(std::time::Duration::from_millis(60));
        // vorn darf auch ein Fenster sein, das diesem gehört (ein Dialog, der sich vor sein Programm stellt)
        let vorn = GetForegroundWindow();
        if vorn != h && GetAncestor(vorn, GA_ROOTOWNER) != h {
            return Err("Windows hat das Fenster nicht nach vorn gelassen.".into());
        }
        Ok(())
    }
}

pub fn fenster_tat(id: u32, t: FensterTat) -> Result<(), String> {
    let h = handle(id);
    unsafe {
        if id == 0 || !IsWindow(Some(h)).as_bool() {
            return Err("Dieses Fenster gibt es nicht mehr.".into());
        }
        match t {
            FensterTat::Vorn => nach_vorn(h)?,
            FensterTat::Minimieren => {
                let _ = ShowWindow(h, SW_MINIMIZE);
            }
            FensterTat::Maximieren => {
                let _ = ShowWindow(h, SW_MAXIMIZE);
                nach_vorn(h)?;
            }
            FensterTat::Normal => {
                let _ = ShowWindow(h, SW_RESTORE);
                nach_vorn(h)?;
            }
            FensterTat::Links | FensterTat::Rechts => {
                if IsIconic(h).as_bool() || IsZoomed(h).as_bool() {
                    let _ = ShowWindow(h, SW_RESTORE);
                }
                // die halbe Arbeitsfläche (ohne Taskleiste) des Bildschirms, auf dem das Fenster liegt
                let mut info = MONITORINFO { cbSize: std::mem::size_of::<MONITORINFO>() as u32, ..Default::default() };
                if !GetMonitorInfoW(MonitorFromWindow(h, MONITOR_DEFAULTTONEAREST), &mut info).as_bool() {
                    return Err("Der Bildschirm des Fensters ließ sich nicht lesen.".into());
                }
                let r = info.rcWork;
                let halb = (r.right - r.left) / 2;
                let x = if t == FensterTat::Links { r.left } else { r.left + halb };
                SetWindowPos(h, None, x, r.top, halb, r.bottom - r.top, SWP_NOZORDER | SWP_NOACTIVATE).map_err(|e| format!("Das Fenster ließ sich nicht verschieben: {e}"))?;
                nach_vorn(h)?;
            }
        }
    }
    Ok(())
}
