use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use tauri::{Emitter, Manager, State};

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct AlarmPayload {
    pub title: String,
    pub time_label: String,
    pub total_count: usize,
    pub present_names: Vec<String>,
    pub absent_names: Vec<String>,
    pub pending_names: Vec<String>,
    pub summary_text: String,
    pub is_test: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct SystemSettingsPayload {
    pub bg_tray_enabled: bool,
    pub autostart_enabled: bool,
}

#[derive(Debug, Clone, Default)]
pub struct AlarmRuntime {
    pub bg_tray_enabled: bool,
    pub enabled: bool,
    pub time_hhmm: String,
    pub repeat_min: u64,
    pub dismissed_date: String,
    pub dismissed_time: String,
    pub last_fired_epoch_sec: u64,
    pub payload: AlarmPayload,
}

pub struct AlarmState(pub Mutex<AlarmRuntime>);
#[cfg(desktop)]
pub struct TrayState(pub Mutex<Option<tauri::tray::TrayIcon>>);

const APP_USER_MODEL_ID: &str = "com.faisal.tuitiondesk";

#[cfg(target_os = "windows")]
fn read_bg_tray_enabled() -> bool {
    use windows::core::HSTRING;
    use windows::Win32::Foundation::ERROR_SUCCESS;
    use windows::Win32::System::Registry::{
        RegCloseKey, RegOpenKeyExW, RegQueryValueExW, HKEY, HKEY_CURRENT_USER, KEY_READ,
    };

    unsafe {
        let mut hkey = HKEY::default();
        let subkey = HSTRING::from("Software\\TuitionDesk");
        if RegOpenKeyExW(HKEY_CURRENT_USER, &subkey, Some(0), KEY_READ, &mut hkey) != ERROR_SUCCESS {
            return true;
        }
        let mut val: u32 = 1;
        let mut size: u32 = std::mem::size_of::<u32>() as u32;
        let status = RegQueryValueExW(
            hkey,
            &HSTRING::from("BackgroundTrayEnabled"),
            None,
            None,
            Some(&mut val as *mut u32 as *mut u8),
            Some(&mut size),
        );
        let _ = RegCloseKey(hkey);
        if status == ERROR_SUCCESS {
            val != 0
        } else {
            true
        }
    }
}

#[cfg(not(target_os = "windows"))]
fn read_bg_tray_enabled() -> bool {
    true
}

#[cfg(target_os = "windows")]
fn write_bg_tray_enabled(enabled: bool) {
    use windows::core::HSTRING;
    use windows::Win32::Foundation::ERROR_SUCCESS;
    use windows::Win32::System::Registry::{
        RegCloseKey, RegCreateKeyExW, RegSetValueExW, HKEY, HKEY_CURRENT_USER, KEY_WRITE,
        REG_DWORD, REG_OPTION_NON_VOLATILE,
    };

    unsafe {
        let mut hkey = HKEY::default();
        let subkey = HSTRING::from("Software\\TuitionDesk");
        if RegCreateKeyExW(
            HKEY_CURRENT_USER,
            &subkey,
            Some(0),
            None,
            REG_OPTION_NON_VOLATILE,
            KEY_WRITE,
            None,
            &mut hkey,
            None,
        ) == ERROR_SUCCESS
        {
            let val: u32 = if enabled { 1 } else { 0 };
            let bytes = val.to_le_bytes();
            let _ = RegSetValueExW(
                hkey,
                &HSTRING::from("BackgroundTrayEnabled"),
                Some(0),
                REG_DWORD,
                Some(&bytes),
            );
            let _ = RegCloseKey(hkey);
        }
    }
}

#[cfg(target_os = "windows")]
fn read_autostart_enabled() -> bool {
    use windows::core::HSTRING;
    use windows::Win32::Foundation::ERROR_SUCCESS;
    use windows::Win32::System::Registry::{
        RegCloseKey, RegOpenKeyExW, RegQueryValueExW, HKEY, HKEY_CURRENT_USER, KEY_READ,
    };

    unsafe {
        let mut hkey = HKEY::default();
        let subkey = HSTRING::from("Software\\Microsoft\\Windows\\CurrentVersion\\Run");
        if RegOpenKeyExW(HKEY_CURRENT_USER, &subkey, Some(0), KEY_READ, &mut hkey) != ERROR_SUCCESS {
            return false;
        }
        let status = RegQueryValueExW(
            hkey,
            &HSTRING::from("TuitionDesk"),
            None,
            None,
            None,
            None,
        );
        let _ = RegCloseKey(hkey);
        status == ERROR_SUCCESS
    }
}

#[cfg(not(target_os = "windows"))]
fn read_autostart_enabled() -> bool {
    false
}

#[cfg(target_os = "windows")]
fn write_autostart_enabled(enabled: bool) {
    use windows::core::HSTRING;
    use windows::Win32::Foundation::ERROR_SUCCESS;
    use windows::Win32::System::Registry::{
        RegCloseKey, RegCreateKeyExW, RegDeleteValueW, RegSetValueExW, HKEY, HKEY_CURRENT_USER,
        KEY_WRITE, REG_OPTION_NON_VOLATILE, REG_SZ,
    };

    unsafe {
        let mut hkey = HKEY::default();
        let subkey = HSTRING::from("Software\\Microsoft\\Windows\\CurrentVersion\\Run");
        if RegCreateKeyExW(
            HKEY_CURRENT_USER,
            &subkey,
            Some(0),
            None,
            REG_OPTION_NON_VOLATILE,
            KEY_WRITE,
            None,
            &mut hkey,
            None,
        ) == ERROR_SUCCESS
        {
            let val_name = HSTRING::from("TuitionDesk");
            if enabled {
                if let Ok(exe_path) = std::env::current_exe() {
                    let cmd = format!("\"{}\" --background", exe_path.to_string_lossy());
                    let wide: Vec<u16> = cmd.encode_utf16().chain(std::iter::once(0)).collect();
                    let bytes =
                        std::slice::from_raw_parts(wide.as_ptr() as *const u8, wide.len() * 2);
                    let _ = RegSetValueExW(hkey, &val_name, Some(0), REG_SZ, Some(bytes));
                }
            } else {
                let _ = RegDeleteValueW(hkey, &val_name);
            }
            let _ = RegCloseKey(hkey);
        }
    }
}

#[cfg(target_os = "windows")]
fn get_local_clock() -> (String, u32, u32) {
    use windows::Win32::System::SystemInformation::GetLocalTime;
    let st = unsafe { GetLocalTime() };
    let date_key = format!("{:04}-{:02}-{:02}", st.wYear, st.wMonth, st.wDay);
    (date_key, st.wHour as u32, st.wMinute as u32)
}

#[cfg(not(target_os = "windows"))]
fn get_local_clock() -> (String, u32, u32) {
    ("default".to_string(), 0, 0)
}

fn now_epoch_secs() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn play_subtle_chime() {
    #[cfg(target_os = "windows")]
    std::thread::spawn(|| {
        use windows::Win32::System::Diagnostics::Debug::Beep;
        unsafe {
            let _ = Beep(880, 120);
            let _ = Beep(1319, 160);
        }
    });
}

fn escape_xml(input: &str) -> String {
    input
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&apos;")
}

fn build_toast_lines(payload: &AlarmPayload) -> (String, String) {
    if payload.total_count == 0 {
        return (
            "আজকে কোনো শিক্ষার্থী যোগ করা নেই।".to_string(),
            "TuitionDesk খুলে শিক্ষার্থী যোগ করুন বা হিসাব চেক করুন।".to_string(),
        );
    }

    let mut lines: Vec<String> = Vec::new();
    if !payload.pending_names.is_empty() {
        lines.push(format!(
            "বাকি আছে ({}): {}",
            payload.pending_names.len(),
            payload.pending_names.join(", ")
        ));
    }
    if !payload.present_names.is_empty() {
        lines.push(format!(
            "পড়ানো হয়েছে ({}): {}",
            payload.present_names.len(),
            payload.present_names.join(", ")
        ));
    }
    if !payload.absent_names.is_empty() {
        lines.push(format!(
            "পড়ানো হয়নি ({}): {}",
            payload.absent_names.len(),
            payload.absent_names.join(", ")
        ));
    }

    let line1 = lines.first().cloned().unwrap_or_default();
    let line2 = if lines.len() > 1 {
        lines[1..].join(" • ")
    } else {
        format!("মোট {} জন শিক্ষার্থীর আজকের হিসাব", payload.total_count)
    };
    (line1, line2)
}

#[cfg(target_os = "windows")]
fn show_windows_action_center_alarm(
    app: &tauri::AppHandle,
    payload: &AlarmPayload,
) -> Result<(), String> {
    use windows::core::{HSTRING, IInspectable, Interface};
    use windows::Data::Xml::Dom::XmlDocument;
    use windows::Foundation::TypedEventHandler;
    use windows::UI::Notifications::{
        ToastActivatedEventArgs, ToastNotification, ToastNotificationManager,
    };

    let (line1, line2) = build_toast_lines(payload);
    let safe_title = escape_xml(&payload.title);
    let safe_line1 = escape_xml(&line1);
    let safe_line2 = escape_xml(&line2);

    let icon_attr = std::env::var("LOCALAPPDATA")
        .ok()
        .map(|dir| {
            let p = std::path::PathBuf::from(dir)
                .join("TuitionDesk")
                .join("tuition-desk.png");
            format!(
                "<image placement=\"appLogoOverride\" hint-crop=\"circle\" src=\"file:///{}\"/>",
                escape_xml(&p.to_string_lossy().replace('\\', "/"))
            )
        })
        .unwrap_or_default();

    let toast_xml = format!(
        "<toast scenario=\"alarm\" launch=\"open_main\">\
            <visual>\
                <binding template=\"ToastGeneric\">\
                    <text>{safe_title}</text>\
                    <text>{safe_line1}</text>\
                    <text>{safe_line2}</text>\
                    {icon_attr}\
                </binding>\
            </visual>\
            <actions>\
                <action content=\"এখনই চেক দিন\" arguments=\"open_main\" activationType=\"foreground\"/>\
                <action content=\"বন্ধ করুন\" arguments=\"dismiss\" activationType=\"foreground\"/>\
            </actions>\
            <audio src=\"ms-winsoundevent:Notification.Looping.Alarm\"/>\
        </toast>"
    );

    let doc = XmlDocument::new().map_err(|e| e.to_string())?;
    doc.LoadXml(&HSTRING::from(toast_xml))
        .map_err(|e| e.to_string())?;

    let toast = ToastNotification::CreateToastNotification(&doc).map_err(|e| e.to_string())?;

    let app_handle = app.clone();
    let handler = TypedEventHandler::<ToastNotification, IInspectable>::new(move |_sender, args| {
        let mut action_arg = String::from("open_main");
        if let Some(insp) = args.as_ref() {
            if let Ok(activated) = insp.cast::<ToastActivatedEventArgs>() {
                if let Ok(arg_hstr) = activated.Arguments() {
                    let s = arg_hstr.to_string();
                    if !s.is_empty() {
                        action_arg = s;
                    }
                }
            }
        }

        if action_arg == "dismiss" {
            let (date_key, _, _) = get_local_clock();
            if let Some(st) = app_handle.try_state::<AlarmState>() {
                if let Ok(mut guard) = st.0.lock() {
                    guard.dismissed_date = date_key;
                    guard.dismissed_time = guard.time_hhmm.clone();
                }
            }
            if let Some(main_win) = app_handle.get_webview_window("main") {
                let _ = main_win.emit("alarm-dismissed", ());
            }
        } else if let Some(main_win) = app_handle.get_webview_window("main") {
            let _ = main_win.unminimize();
            let _ = main_win.show();
            let _ = main_win.set_focus();
        }
        Ok(())
    });

    let _ = toast.Activated(&handler);

    let notifier = ToastNotificationManager::CreateToastNotifierWithId(&HSTRING::from(
        APP_USER_MODEL_ID,
    ))
    .map_err(|e| e.to_string())?;

    notifier.Show(&toast).map_err(|e| e.to_string())?;
    Ok(())
}

fn dispatch_alarm_notifications(app: &tauri::AppHandle, payload: &AlarmPayload) {
    play_subtle_chime();

    #[cfg(desktop)]
    if let Some(main_win) = app.get_webview_window("main") {
        let _ = main_win.request_user_attention(Some(tauri::UserAttentionType::Critical));
    }

    #[cfg(target_os = "windows")]
    {
        if show_windows_action_center_alarm(app, payload).is_err() {
            use tauri_plugin_notification::NotificationExt;
            let _ = app
                .notification()
                .builder()
                .title(&payload.title)
                .body(&payload.summary_text)
                .show();
        }
    }

    #[cfg(not(target_os = "windows"))]
    {
        use tauri_plugin_notification::NotificationExt;
        let _ = app
            .notification()
            .builder()
            .title(&payload.title)
            .body(&payload.summary_text)
            .show();
    }
}

#[tauri::command]
fn get_system_settings(state: State<'_, AlarmState>) -> SystemSettingsPayload {
    let bg = state
        .0
        .lock()
        .map(|g| g.bg_tray_enabled)
        .unwrap_or_else(|_| read_bg_tray_enabled());
    SystemSettingsPayload {
        bg_tray_enabled: bg,
        autostart_enabled: read_autostart_enabled(),
    }
}

#[cfg(desktop)]
#[tauri::command]
fn set_background_permission(
    state: State<'_, AlarmState>,
    tray_state: State<'_, TrayState>,
    enabled: bool,
) -> SystemSettingsPayload {
    #[cfg(target_os = "windows")]
    write_bg_tray_enabled(enabled);

    if let Ok(mut guard) = state.0.lock() {
        guard.bg_tray_enabled = enabled;
    }

    if let Ok(guard) = tray_state.0.lock() {
        if let Some(tray) = guard.as_ref() {
            let _ = tray.set_visible(enabled);
        }
    }

    SystemSettingsPayload {
        bg_tray_enabled: enabled,
        autostart_enabled: read_autostart_enabled(),
    }
}

#[cfg(not(desktop))]
#[tauri::command]
fn set_background_permission(
    state: State<'_, AlarmState>,
    enabled: bool,
) -> SystemSettingsPayload {
    if let Ok(mut guard) = state.0.lock() {
        guard.bg_tray_enabled = enabled;
    }

    SystemSettingsPayload {
        bg_tray_enabled: enabled,
        autostart_enabled: false,
    }
}

#[tauri::command]
fn set_autostart_enabled(#[allow(unused_variables)] enabled: bool) -> bool {
    #[cfg(target_os = "windows")]
    write_autostart_enabled(enabled);
    read_autostart_enabled()
}

#[tauri::command]
fn sync_alarm_config(
    state: State<'_, AlarmState>,
    enabled: bool,
    time: String,
    repeat_min: u64,
    dismissed: bool,
    payload: AlarmPayload,
) {
    let (date_key, now_h, now_m) = get_local_clock();
    if let Ok(mut guard) = state.0.lock() {
        let time_changed = guard.time_hhmm != time;
        guard.enabled = enabled;
        guard.time_hhmm = time.clone();
        guard.repeat_min = repeat_min.max(1);
        guard.payload = payload;

        if dismissed {
            guard.dismissed_date = date_key;
            guard.dismissed_time = time;
        } else if time_changed {
            guard.last_fired_epoch_sec = 0;
            let mut already_passed = false;
            let parts: Vec<&str> = time.split(':').collect();
            if parts.len() == 2 {
                if let (Ok(th), Ok(tm)) = (parts[0].parse::<u32>(), parts[1].parse::<u32>()) {
                    let now_total = now_h * 60 + now_m;
                    let target_total = th * 60 + tm;
                    if target_total < now_total {
                        already_passed = true;
                    }
                }
            }
            if already_passed {
                guard.dismissed_date = date_key;
                guard.dismissed_time = time;
            } else {
                guard.dismissed_date.clear();
                guard.dismissed_time.clear();
            }
        }
    }
}

#[tauri::command]
fn trigger_native_alarm(
    app: tauri::AppHandle,
    state: State<'_, AlarmState>,
    payload: AlarmPayload,
) {
    let allowed = if let Ok(mut guard) = state.0.lock() {
        guard.payload = payload.clone();
        guard.bg_tray_enabled
    } else {
        true
    };
    if allowed {
        dispatch_alarm_notifications(&app, &payload);
    }
}

#[tauri::command]
fn dismiss_alarm_popup(app: tauri::AppHandle, state: State<'_, AlarmState>) {
    let (date_key, _, _) = get_local_clock();
    if let Ok(mut guard) = state.0.lock() {
        guard.dismissed_date = date_key;
        guard.dismissed_time = guard.time_hhmm.clone();
    }
    if let Some(main_win) = app.get_webview_window("main") {
        let _ = main_win.emit("alarm-dismissed", ());
    }
}

#[cfg(target_os = "windows")]
fn register_windows_app_identity() {
    use windows::core::{GUID, HSTRING, Interface, PCWSTR};
    use windows::Win32::Foundation::PROPERTYKEY;
    use windows::Win32::System::Com::StructuredStorage::PROPVARIANT;
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, IPersistFile, CLSCTX_INPROC_SERVER,
        COINIT_APARTMENTTHREADED,
    };
    use windows::Win32::UI::Shell::PropertiesSystem::IPropertyStore;
    use windows::Win32::UI::Shell::{
        IShellLinkW, SetCurrentProcessExplicitAppUserModelID, ShellLink,
    };

    unsafe {
        let _ = SetCurrentProcessExplicitAppUserModelID(&HSTRING::from(APP_USER_MODEL_ID));
    }

    let (Ok(exe_path), Ok(local_app), Ok(roaming_app)) = (
        std::env::current_exe(),
        std::env::var("LOCALAPPDATA"),
        std::env::var("APPDATA"),
    ) else {
        return;
    };

    let icon_dir = std::path::PathBuf::from(&local_app).join("TuitionDesk");
    let _ = std::fs::create_dir_all(&icon_dir);
    let ico_path = icon_dir.join("tuition-desk.ico");
    let png_path = icon_dir.join("tuition-desk.png");
    let _ = std::fs::write(&ico_path, include_bytes!("../icons/icon.ico"));
    let _ = std::fs::write(&png_path, include_bytes!("../icons/icon.png"));

    let lnk_path = std::path::PathBuf::from(&roaming_app)
        .join("Microsoft\\Windows\\Start Menu\\Programs\\TuitionDesk.lnk");

    unsafe {
        let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
        if let Ok(link) = CoCreateInstance::<_, IShellLinkW>(&ShellLink, None, CLSCTX_INPROC_SERVER)
        {
            let _ = link.SetPath(&HSTRING::from(exe_path.to_string_lossy().as_ref()));
            let _ = link.SetDescription(&HSTRING::from("TuitionDesk"));
            let _ = link.SetIconLocation(&HSTRING::from(ico_path.to_string_lossy().as_ref()), 0);

            if let Ok(store) = link.cast::<IPropertyStore>() {
                let pkey = PROPERTYKEY {
                    fmtid: GUID::from_u128(0x9F4C2855_9F79_4B39_A8D0_E1D42DE1D5F3),
                    pid: 5,
                };
                let pv = PROPVARIANT::from(APP_USER_MODEL_ID);
                let _ = store.SetValue(&pkey, &pv);
                let _ = store.Commit();
            }

            if let Ok(persist) = link.cast::<IPersistFile>() {
                let lnk_hstr = HSTRING::from(lnk_path.to_string_lossy().as_ref());
                let _ = persist.Save(PCWSTR(lnk_hstr.as_ptr()), true);
            }
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(target_os = "windows")]
    register_windows_app_identity();

    let initial_bg_enabled = read_bg_tray_enabled();
    let initial_runtime = AlarmRuntime {
        bg_tray_enabled: initial_bg_enabled,
        ..Default::default()
    };

    let mut builder = tauri::Builder::default()
        .manage(AlarmState(Mutex::new(initial_runtime)));

    #[cfg(desktop)]
    {
    
#[tauri::command]
fn save_pdf_file(app: tauri::AppHandle, file_name: String, bytes: Vec<u8>) -> Result<String, String> {
    let safe_name: String = file_name
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '.' || c == '-' || c == '_' { c } else { '_' })
        .collect();
    let final_name = if safe_name.ends_with(".pdf") {
        safe_name
    } else {
        format!("{}.pdf", safe_name)
    };

    // Android-এ পাবলিক Download ফোল্ডারেও একটি কপি সেভ করা
    #[cfg(target_os = "android")]
    {
        let public_dl = std::path::PathBuf::from("/storage/emulated/0/Download");
        if public_dl.exists() {
            let _ = std::fs::write(public_dl.join(&final_name), &bytes);
        }
    }

    let base_dir = app
        .path()
        .app_cache_dir()
        .or_else(|_| app.path().download_dir())
        .map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&base_dir).map_err(|e| e.to_string())?;

    let target_path = base_dir.join(&final_name);
    std::fs::write(&target_path, &bytes).map_err(|e| e.to_string())?;

    Ok(target_path.to_string_lossy().to_string())
}

    builder = builder.manage(TrayState(Mutex::new(None)));
    }

    #[cfg(desktop)]
    {
    
#[tauri::command]
fn save_pdf_file(app: tauri::AppHandle, file_name: String, bytes: Vec<u8>) -> Result<String, String> {
    let safe_name: String = file_name
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '.' || c == '-' || c == '_' { c } else { '_' })
        .collect();
    let final_name = if safe_name.ends_with(".pdf") {
        safe_name
    } else {
        format!("{}.pdf", safe_name)
    };

    // Android-এ পাবলিক Download ফোল্ডারেও একটি কপি সেভ করা
    #[cfg(target_os = "android")]
    {
        let public_dl = std::path::PathBuf::from("/storage/emulated/0/Download");
        if public_dl.exists() {
            let _ = std::fs::write(public_dl.join(&final_name), &bytes);
        }
    }

    let base_dir = app
        .path()
        .app_cache_dir()
        .or_else(|_| app.path().download_dir())
        .map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&base_dir).map_err(|e| e.to_string())?;

    let target_path = base_dir.join(&final_name);
    std::fs::write(&target_path, &bytes).map_err(|e| e.to_string())?;

    Ok(target_path.to_string_lossy().to_string())
}

    builder = builder
            .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.unminimize();
                    let _ = win.show();
                    let _ = win.set_focus();
                }
                for arg in argv {
                    if arg.starts_with("tuitiondesk://") {
                        let _ = app.emit("deep-link-url", arg);
                    }
                }
            }))
            .plugin(tauri_plugin_updater::Builder::new().build())
            .on_window_event(|window, event| {
                if window.label() == "main" {
                    if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                        let bg_enabled = window
                            .app_handle()
                            .try_state::<AlarmState>()
                            .and_then(|st| st.0.lock().ok().map(|g| g.bg_tray_enabled))
                            .unwrap_or(true);
                        if bg_enabled {
                            api.prevent_close();
                            let _ = window.hide();
                        } else {
                            std::process::exit(0);
                        }
                    }
                }
            });
    }


#[tauri::command]
fn save_pdf_file(app: tauri::AppHandle, file_name: String, bytes: Vec<u8>) -> Result<String, String> {
    let safe_name: String = file_name
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '.' || c == '-' || c == '_' { c } else { '_' })
        .collect();
    let final_name = if safe_name.ends_with(".pdf") {
        safe_name
    } else {
        format!("{}.pdf", safe_name)
    };

    // Android-এ পাবলিক Download ফোল্ডারেও একটি কপি সেভ করা
    #[cfg(target_os = "android")]
    {
        let public_dl = std::path::PathBuf::from("/storage/emulated/0/Download");
        if public_dl.exists() {
            let _ = std::fs::write(public_dl.join(&final_name), &bytes);
        }
    }

    let base_dir = app
        .path()
        .app_cache_dir()
        .or_else(|_| app.path().download_dir())
        .map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&base_dir).map_err(|e| e.to_string())?;

    let target_path = base_dir.join(&final_name);
    std::fs::write(&target_path, &bytes).map_err(|e| e.to_string())?;

    Ok(target_path.to_string_lossy().to_string())
}

    builder
        .invoke_handler(tauri::generate_handler![
            get_system_settings,
            set_background_permission,
            set_autostart_enabled,
            sync_alarm_config,
            trigger_native_alarm,
            dismiss_alarm_popup,
            save_pdf_file
        ])
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_sql::Builder::default().build())
        .setup(move |app| {
            #[cfg(desktop)]
            {
                use tauri::menu::{Menu, MenuItem};
                use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};

                let is_bg_launch = std::env::args().any(|a| a == "--background");

                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.set_title("TuitionDesk");
                    if let Ok(icon) =
                        tauri::image::Image::from_bytes(include_bytes!("../icons/icon.png"))
                    {
                        let _ = win.set_icon(icon);
                    }
                    if is_bg_launch && initial_bg_enabled {
                        let _ = win.hide();
                    }
                }

                let open_item =
                    MenuItem::with_id(app, "open", "Open TuitionDesk", true, None::<&str>)?;
                let quit_item =
                    MenuItem::with_id(app, "quit", "Quit TuitionDesk", true, None::<&str>)?;
                let menu = Menu::with_items(app, &[&open_item, &quit_item])?;

                let mut tray_builder = TrayIconBuilder::with_id("main-tray")
                    .menu(&menu)
                    .tooltip("TuitionDesk - Background Alarm Active")
                    .show_menu_on_left_click(false)
                    .on_menu_event(|app, event| match event.id.as_ref() {
                        "open" => {
                            if let Some(win) = app.get_webview_window("main") {
                                let _ = win.unminimize();
                                let _ = win.show();
                                let _ = win.set_focus();
                            }
                        }
                        "quit" => {
                            std::process::exit(0);
                        }
                        _ => {}
                    })
                    .on_tray_icon_event(|tray, event| {
                        if let TrayIconEvent::Click {
                            button: MouseButton::Left,
                            button_state: MouseButtonState::Up,
                            ..
                        } = event
                        {
                            let app = tray.app_handle();
                            if let Some(win) = app.get_webview_window("main") {
                                let _ = win.unminimize();
                                let _ = win.show();
                                let _ = win.set_focus();
                            }
                        }
                    });

                if let Ok(icon) =
                    tauri::image::Image::from_bytes(include_bytes!("../icons/icon.png"))
                {
                    tray_builder = tray_builder.icon(icon);
                }
                let tray = tray_builder.build(app)?;
                let _ = tray.set_visible(initial_bg_enabled);
                if let Some(ts) = app.try_state::<TrayState>() {
                    if let Ok(mut g) = ts.0.lock() {
                        *g = Some(tray);
                    }
                }

                let app_handle = app.handle().clone();
                std::thread::spawn(move || loop {
                    std::thread::sleep(std::time::Duration::from_secs(1));

                    let (date_key, now_h, now_m) = get_local_clock();
                    let mut should_fire: Option<AlarmPayload> = None;

                    if let Some(st) = app_handle.try_state::<AlarmState>() {
                        if let Ok(mut guard) = st.0.lock() {
                            if guard.bg_tray_enabled
                                && guard.enabled
                                && !guard.time_hhmm.is_empty()
                            {
                                let is_dismissed = guard.dismissed_date == date_key
                                    && guard.dismissed_time == guard.time_hhmm;

                                if !is_dismissed {
                                    let parts: Vec<&str> = guard.time_hhmm.split(':').collect();
                                    if parts.len() == 2 {
                                        if let (Ok(th), Ok(tm)) =
                                            (parts[0].parse::<u32>(), parts[1].parse::<u32>())
                                        {
                                            let now_total = now_h * 60 + now_m;
                                            let target_total = th * 60 + tm;
                                            if now_total >= target_total
                                                && now_total <= target_total + 180
                                            {
                                                let now_sec = now_epoch_secs();
                                                let repeat_sec = guard.repeat_min.max(1) * 60;
                                                if guard.last_fired_epoch_sec == 0
                                                    || now_sec
                                                        .saturating_sub(guard.last_fired_epoch_sec)
                                                        >= repeat_sec
                                                {
                                                    guard.last_fired_epoch_sec = now_sec;
                                                    should_fire = Some(guard.payload.clone());
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }

                    if let Some(payload) = should_fire {
                        if let Some(win) = app_handle.get_webview_window("main") {
                            let _ = win.emit("alarm-triggered-from-rust", ());
                        }
                        dispatch_alarm_notifications(&app_handle, &payload);
                    }
                });
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}