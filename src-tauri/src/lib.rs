//! Klipex sobre Tauri 2: proceso principal (ventanas, bandeja, atajos, IPC, captura).
//!
//! IPC: las vistas llaman a `ipc_send` / `ipc_invoke` con el mismo nombre de canal
//! que usan las vistas de src/renderer. Cada canal valida sus argumentos y,
//! como el IpcRouter original, puede restringirse a ciertas ventanas (`from`).

mod bug;
mod media;
mod native;
mod store;
pub mod update;
mod video;

use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::Duration;
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use tauri_plugin_autostart::ManagerExt as _;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

const BRIDGE: &str = include_str!("../bridge.js");
const TRAY_I18N: &str = include_str!("../gen/tray-i18n.json");

#[derive(Default)]
struct Pending(Mutex<HashMap<String, Vec<(String, Value)>>>);

struct AppState {
    settings: Mutex<store::Settings>,
    queue: Mutex<store::Queue>,
    shortcuts_paused: Mutex<bool>,
    pending: Pending,
    video: Mutex<media::VideoState>,
    upd: Mutex<media::UpdState>,
}

pub(crate) fn state(app: &AppHandle) -> tauri::State<'_, AppState> {
    app.state::<AppState>()
}

// ---------------------------------------------------------------- ventanas

pub(crate) struct WinSpec {
    pub view: &'static str,
    pub width: f64,
    pub height: f64,
    pub frameless: bool,
    pub transparent: bool,
    pub on_top: bool,
    pub resizable: bool,
    pub skip_taskbar: bool,
    pub visible: bool,
    pub title: &'static str,
}

impl WinSpec {
    pub fn new(view: &'static str, width: f64, height: f64) -> Self {
        WinSpec { view, width, height, frameless: false, transparent: false, on_top: false, resizable: true, skip_taskbar: false, visible: true, title: "Klipex" }
    }
}

/// Crea (o reemplaza) la ventana `label` con la vista indicada y el adaptador inyectado.
pub(crate) fn open_window(app: &AppHandle, label: &str, spec: WinSpec, query: &str) -> tauri::Result<WebviewWindow> {
    if let Some(old) = app.get_webview_window(label) {
        let _ = old.destroy();
    }
    let platform = match std::env::consts::OS { "windows" => "win32", "macos" => "darwin", other => other };
    let script = BRIDGE.replace("__KLIPEX_VERSION__", &app.package_info().version.to_string()).replace("__KLIPEX_PLATFORM__", platform);
    let url = format!("{}/index.html{}", spec.view, query);
    let mut b = WebviewWindowBuilder::new(app, label, WebviewUrl::App(PathBuf::from(url)))
        .title(spec.title)
        .inner_size(spec.width, spec.height)
        .decorations(!spec.frameless)
        .transparent(spec.transparent)
        .always_on_top(spec.on_top)
        .resizable(spec.resizable)
        .skip_taskbar(spec.skip_taskbar)
        .visible(spec.visible)
        .shadow(!spec.transparent)
        .initialization_script(&script);
    if !spec.resizable {
        b = b.min_inner_size(spec.width, spec.height).max_inner_size(spec.width, spec.height);
    }
    if cfg!(debug_assertions) {
        b = b.devtools(true);
    }
    b.build()
}

pub(crate) fn focus(app: &AppHandle, label: &str) -> bool {
    match app.get_webview_window(label) {
        Some(w) => {
            let _ = w.unminimize();
            let _ = w.show();
            let _ = w.set_focus();
            true
        }
        None => false,
    }
}

pub(crate) fn close(app: &AppHandle, label: &str) {
    if let Some(w) = app.get_webview_window(label) {
        let _ = w.close();
    }
}

/// Envía un evento a una ventana y lo deja pendiente por si su vista aún no escucha.
pub(crate) fn send_to(app: &AppHandle, label: &str, channel: &str, args: Value) {
    state(app).pending.0.lock().unwrap().entry(label.into()).or_default().push((channel.into(), args.clone()));
    let _ = app.emit_to(tauri::EventTarget::webview_window(label), channel, args);
}

pub(crate) fn broadcast(app: &AppHandle, channel: &str, args: Value) {
    for label in app.webview_windows().keys() {
        let _ = app.emit_to(tauri::EventTarget::webview_window(label), channel, args.clone());
    }
}

fn pull(app: &AppHandle, label: &str, channel: &str) -> Value {
    let st = state(app);
    let mut map = st.pending.0.lock().unwrap();
    let Some(list) = map.get_mut(label) else { return json!([]) };
    let (take, keep): (Vec<_>, Vec<_>) = list.drain(..).partition(|(c, _)| c == channel);
    *list = keep;
    Value::Array(take.into_iter().map(|(_, v)| v).collect())
}

// ---------------------------------------------------------------- barra flotante

fn create_toolbar(app: &AppHandle, show: bool) {
    if app.get_webview_window("toolbar").is_some() {
        if show {
            focus(app, "toolbar");
        }
        return;
    }
    let mut spec = WinSpec::new("toolbar", 46.0, 400.0);
    spec.frameless = true;
    spec.transparent = true;
    spec.on_top = true;
    spec.resizable = false;
    spec.skip_taskbar = true;
    spec.visible = show;
    let Ok(win) = open_window(app, "toolbar", spec, "") else { return };
    place_toolbar(&win);
}

/// Coloca la barra en el borde derecho del área de trabajo del monitor principal.
/// Primero se mueve al monitor (Windows reajusta el tamaño al cambiar de escala) y después
/// se fijan tamaño y posición en píxeles físicos de ese monitor; la altura se limita a la pantalla.
pub(crate) fn place_toolbar(win: &WebviewWindow) {
    let Ok(Some(m)) = win.primary_monitor() else { return };
    let wa = m.work_area();
    let s = m.scale_factor();
    let _ = win.set_position(PhysicalPosition::new(wa.position.x + (wa.size.width as i32) / 2, wa.position.y + (wa.size.height as i32) / 2));
    let margin = (16.0 * s).round() as i32;
    let w = (46.0 * s).round() as i32;
    let h = ((400.0 * s).round() as i32).min(wa.size.height as i32 - 2 * margin).max((200.0 * s) as i32);
    let _ = win.set_size(PhysicalSize::new(w as u32, h as u32));
    let x = wa.position.x + wa.size.width as i32 - w - margin;
    let y = wa.position.y + (wa.size.height as i32 - h) / 2;
    let _ = win.set_position(PhysicalPosition::new(x, y));
}

fn show_toolbar(app: &AppHandle) {
    match app.get_webview_window("toolbar") {
        Some(w) => {
            place_toolbar(&w);
            let _ = w.show();
            let _ = w.set_focus();
        }
        None => create_toolbar(app, true),
    }
}

fn toggle_toolbar(app: &AppHandle) {
    match app.get_webview_window("toolbar") {
        Some(w) if w.is_visible().unwrap_or(false) => {
            let _ = w.hide();
        }
        _ => show_toolbar(app),
    }
}

/// Ejecuta `task` con la barra oculta (si el ajuste lo pide) y la restaura después.
async fn while_toolbar_hidden<T>(app: &AppHandle, settle_ms: u64, task: impl FnOnce() -> T) -> T {
    let hide_opt = state(app).settings.lock().unwrap().state["captureOptions"]["hideToolbarOnCapture"].as_bool().unwrap_or(true);
    let win = app.get_webview_window("toolbar").filter(|w| w.is_visible().unwrap_or(false));
    let hidden = match (&win, hide_opt) {
        (Some(w), true) => {
            let _ = w.hide();
            tokio_sleep(settle_ms).await;
            true
        }
        _ => false,
    };
    let out = task();
    if hidden {
        if let Some(w) = app.get_webview_window("toolbar") {
            let _ = w.show();
        }
    }
    out
}

pub(crate) async fn tokio_sleep(ms: u64) {
    let _ = tauri::async_runtime::spawn_blocking(move || std::thread::sleep(Duration::from_millis(ms))).await;
}

// ---------------------------------------------------------------- captura

async fn capture_region(app: AppHandle) {
    let cursor = app.cursor_position().unwrap_or_default();
    let Some(display) = native::display_at(cursor.x as i32, cursor.y as i32) else { return };
    let id = display.id;
    let shot = while_toolbar_hidden(&app, 60, || native::capture_display(id)).await;
    match shot {
        Ok(data_url) => open_crop(&app, &display, data_url),
        Err(e) => eprintln!("[capture] Recorte fallido: {e}"),
    }
}

fn open_crop(app: &AppHandle, d: &native::Display, data_url: String) {
    let mut spec = WinSpec::new("crop", d.width as f64, d.height as f64);
    spec.frameless = true;
    spec.on_top = true;
    spec.resizable = false;
    spec.skip_taskbar = true;
    spec.visible = false;
    let Ok(win) = open_window(app, "crop", spec, "") else { return };
    let _ = win.set_position(PhysicalPosition::new(d.x, d.y));
    let _ = win.set_size(PhysicalSize::new(d.width, d.height));
    send_to(app, "crop", "crop-init", json!([data_url]));
    // Salida de emergencia: si la vista no avisa 'crop-ready' se muestra igualmente.
    let app2 = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio_sleep(900).await;
        reveal_crop(&app2);
    });
}

fn reveal_crop(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("crop") {
        if !w.is_visible().unwrap_or(true) {
            let _ = w.show();
            let _ = w.set_focus();
        }
    }
}

async fn capture_full_screen(app: AppHandle) {
    let all = native::displays();
    if all.len() <= 1 {
        let Some(d) = all.first().cloned() else { return };
        match while_toolbar_hidden(&app, 60, || native::capture_display(d.id)).await {
            Ok(url) => open_editor(&app, Some(url), None),
            Err(e) => eprintln!("[capture] Pantalla completa fallida: {e}"),
        }
        return;
    }
    state(&app).video.lock().unwrap().picker_video = false;
    open_picker(&app).await;
}

pub(crate) async fn open_picker(app: &AppHandle) {
    let screens = while_toolbar_hidden(app, 150, native::list_screens).await;
    let mut spec = WinSpec::new("picker", 560.0, 360.0);
    spec.frameless = true;
    spec.on_top = true;
    spec.resizable = false;
    spec.title = "Seleccionar pantalla";
    if open_window(app, "picker", spec, "").is_ok() {
        send_to(app, "picker", "picker-init", json!([screens]));
    }
}

async fn capture_source(app: AppHandle, source_id: String) {
    close(&app, "picker");
    tokio_sleep(220).await;
    let Some(id) = source_id.strip_prefix("screen:").and_then(|s| s.parse::<u32>().ok()) else { return };
    if std::mem::take(&mut state(&app).video.lock().unwrap().picker_video) {
        media::start_on_display(&app, id);
        return;
    }
    match while_toolbar_hidden(&app, 60, || native::capture_display(id)).await {
        Ok(url) => open_editor(&app, Some(url), None),
        Err(e) => eprintln!("[capture] Captura del monitor elegido fallida: {e}"),
    }
}

// ---------------------------------------------------------------- editor y cola

fn open_editor(app: &AppHandle, data_url: Option<String>, existing: Option<store::QueueItem>) {
    let item = existing.or_else(|| data_url.map(|u| state(app).queue.lock().unwrap().add(u)));
    let list = state(app).queue.lock().unwrap().list();
    if let Some(it) = &item {
        broadcast(app, "queue-updated", json!([list.clone()]));
        let _ = it;
    }
    let (url, id) = item.map_or((Value::Null, Value::Null), |i| (json!(i.data_url), json!(i.id)));
    if app.get_webview_window("editor").is_none() {
        let mut spec = WinSpec::new("editor", 1200.0, 800.0);
        spec.frameless = true;
        if let Ok(w) = open_window(app, "editor", spec, "") {
            let _ = w.set_min_size(Some(tauri::LogicalSize::new(800.0, 600.0)));
            let _ = w.maximize();
        }
    }
    if !url.is_null() || state(app).pending.0.lock().unwrap().get("editor").map_or(true, |p| p.is_empty()) {
        send_to(app, "editor", "screenshot-captured", json!([url, id]));
    }
    send_to(app, "editor", "queue-updated", json!([list]));
    focus(app, "editor");
}

fn open_latest_editor(app: &AppHandle) {
    if focus(app, "editor") {
        return;
    }
    let latest = state(app).queue.lock().unwrap().items.last().cloned();
    open_editor(app, None, latest);
}

fn queue_changed(app: &AppHandle) {
    let list = state(app).queue.lock().unwrap().list();
    broadcast(app, "queue-updated", json!([list]));
}

fn open_queue(app: &AppHandle) {
    if focus(app, "queue") {
        return;
    }
    let mut spec = WinSpec::new("queue", 560.0, 230.0);
    spec.on_top = true;
    spec.title = "Klipex - Cola de capturas";
    let _ = open_window(app, "queue", spec, "");
}

// ---------------------------------------------------------------- ajustes y atajos

fn open_settings(app: &AppHandle, tab: &str, single: bool) {
    let query = format!("?tab={tab}&single={}", if single { 1 } else { 0 });
    let mut spec = WinSpec::new("settings", 820.0, 620.0);
    spec.title = "Klipex";
    if let Ok(w) = open_window(app, "settings", spec, &query) {
        let _ = w.set_min_size(Some(tauri::LogicalSize::new(680.0, 520.0)));
        let app2 = app.clone();
        w.on_window_event(move |e| {
            if let tauri::WindowEvent::Destroyed = e {
                *state(&app2).shortcuts_paused.lock().unwrap() = false;
                apply_shortcuts(&app2);
            }
        });
    }
}

#[derive(Clone, Copy)]
enum Action {
    Region,
    FullScreen,
    VideoScreen,
    VideoRegion,
}

fn run_action(app: &AppHandle, action: Action) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        match action {
            Action::Region => capture_region(app).await,
            Action::FullScreen => capture_full_screen(app).await,
            Action::VideoScreen => media::start(app, false).await,
            Action::VideoRegion => media::start(app, true).await,
        }
    });
}

/// Registra los atajos globales según los ajustes. Devuelve los que fallaron.
pub(crate) fn apply_shortcuts(app: &AppHandle) -> Vec<String> {
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();
    if *state(app).shortcuts_paused.lock().unwrap() {
        return vec![];
    }
    let s = state(app).settings.lock().unwrap().state.clone();
    let bindings = [
        ("fullScreenShortcut", Action::FullScreen),
        ("captureShortcut", Action::Region),
        ("videoScreenShortcut", Action::VideoScreen),
        ("videoRegionShortcut", Action::VideoRegion),
    ];
    let mut failed = vec![];
    for (field, action) in bindings {
        let accel = s[field].as_str().unwrap_or_default().to_owned();
        let res = gs.on_shortcut(accel.as_str(), move |app, _sc, ev| {
            if ev.state() == ShortcutState::Pressed {
                run_action(app, action);
            }
        });
        if res.is_err() {
            failed.push(accel);
        }
    }
    // Teclas de control de la grabación preparada (F9 iniciar, F10 pausa, F11 detener, Esc cancelar).
    if media::video_keys_active(app) {
        for key in ["F9", "F10", "F11", "Escape"] {
            let _ = gs.on_shortcut(key, move |app, _sc, ev| {
                if ev.state() == ShortcutState::Pressed {
                    media::on_video_key(app, key);
                }
            });
        }
    }
    failed
}

fn norm(a: &str) -> String {
    a.to_lowercase().replace("commandorcontrol", "ctrl").replace("cmdorctrl", "ctrl").replace("control", "ctrl")
}

fn update_settings(app: &AppHandle, partial: &Value) -> Value {
    let previous = state(app).settings.lock().unwrap().state.clone();
    let mut allowed = serde_json::Map::new();
    if let Some(p) = partial.as_object() {
        for k in store::EDITABLE {
            if let Some(v) = p.get(k) {
                allowed.insert(k.into(), v.clone());
            }
        }
    }
    let allowed = Value::Object(allowed);
    // Conflictos entre atajos globales (validación completa de shortcuts.js: pendiente).
    let mut cand = previous.clone();
    for (k, v) in allowed.as_object().unwrap() {
        cand[k] = v.clone();
    }
    let cand = store::sanitize(&cand, &previous);
    let mut seen = HashMap::new();
    for f in store::GLOBAL_FIELDS {
        let n = norm(cand[f].as_str().unwrap_or_default());
        if let Some(_other) = seen.insert(n, f) {
            return json!({ "ok": false, "field": f, "errorKey": "shortcuts.error_conflict" });
        }
    }
    let next = state(app).settings.lock().unwrap().update(&allowed);
    let failed: Vec<String> = apply_shortcuts(app).iter().map(|a| norm(a)).collect();
    let changed = store::GLOBAL_FIELDS.iter().find(|f| {
        norm(next[**f].as_str().unwrap_or_default()) != norm(previous[**f].as_str().unwrap_or_default())
            && failed.contains(&norm(next[**f].as_str().unwrap_or_default()))
    });
    if let Some(field) = changed {
        state(app).settings.lock().unwrap().update(&previous);
        apply_shortcuts(app);
        return json!({ "ok": false, "field": field, "errorKey": "shortcuts.error_register" });
    }
    settings_changed(app);
    json!({ "ok": true, "settings": store::to_public(&next) })
}

fn settings_changed(app: &AppHandle) {
    let s = state(app).settings.lock().unwrap().state.clone();
    broadcast(app, "settings:updated", json!([store::to_public(&s)]));
    refresh_tray(app);
}

// ---------------------------------------------------------------- bandeja

pub(crate) fn tray_text(lang: &str, key: &str, shortcut: Option<&str>) -> String {
    let all: Value = serde_json::from_str(TRAY_I18N).unwrap_or_default();
    let raw = all[lang][key].as_str().or_else(|| all["es"][key].as_str()).unwrap_or(key);
    match shortcut {
        Some(s) => raw.replace("{shortcut}", &s.replace("CommandOrControl", "Ctrl")),
        None => raw.to_owned(),
    }
}

fn build_tray_menu(app: &AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
    let s = state(app).settings.lock().unwrap().state.clone();
    let lang = s["language"].as_str().unwrap_or("es").to_owned();
    let t = |k: &str| tray_text(&lang, k, None);
    let ts = |k: &str, f: &str| tray_text(&lang, k, s[f].as_str());
    let packaged = !cfg!(debug_assertions);
    Menu::with_items(app, &[
        &MenuItem::with_id(app, "show", t("tray.show_toolbar"), true, None::<&str>)?,
        &MenuItem::with_id(app, "region", ts("tray.capture_region", "captureShortcut"), true, None::<&str>)?,
        &MenuItem::with_id(app, "full", ts("tray.capture_fullscreen", "fullScreenShortcut"), true, None::<&str>)?,
        &MenuItem::with_id(app, "video-screen", ts("tray.record_screen", "videoScreenShortcut"), true, None::<&str>)?,
        &MenuItem::with_id(app, "video-region", ts("tray.record_region", "videoRegionShortcut"), true, None::<&str>)?,
        &PredefinedMenuItem::separator(app)?,
        &MenuItem::with_id(app, "queue", t("tray.open_queue"), true, None::<&str>)?,
        &MenuItem::with_id(app, "settings", t("tray.settings"), true, None::<&str>)?,
        &MenuItem::with_id(app, "report", t("tray.report_bug"), true, None::<&str>)?,
        &PredefinedMenuItem::separator(app)?,
        &MenuItem::with_id(app, "check-updates", t("tray.check_updates"), true, None::<&str>)?,
        &CheckMenuItem::with_id(app, "auto-updates", t("tray.auto_updates"), true, s["autoCheckUpdates"].as_bool().unwrap_or(false), None::<&str>)?,
        &PredefinedMenuItem::separator(app)?,
        &CheckMenuItem::with_id(
            app,
            "login",
            if packaged { t("tray.open_at_login") } else { t("tray.open_at_login_installed_only") },
            packaged,
            packaged && app.autolaunch().is_enabled().unwrap_or(false),
            None::<&str>,
        )?,
        &PredefinedMenuItem::separator(app)?,
        &MenuItem::with_id(app, "quit", t("tray.quit"), true, None::<&str>)?,
    ])
}

fn refresh_tray(app: &AppHandle) {
    if let (Some(tray), Ok(menu)) = (app.tray_by_id("main"), build_tray_menu(app)) {
        let _ = tray.set_menu(Some(menu));
    }
}

fn create_tray(app: &AppHandle) -> tauri::Result<()> {
    let menu = build_tray_menu(app)?;
    let icon = app.default_window_icon().cloned().ok_or(tauri::Error::InvalidIcon(std::io::Error::other("sin icono")))?;
    TrayIconBuilder::with_id("main")
        .icon(icon)
        .tooltip("Klipex")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, ev| match ev.id().as_ref() {
            "show" => show_toolbar(app),
            "region" => run_action(app, Action::Region),
            "full" => run_action(app, Action::FullScreen),
            "video-screen" => run_action(app, Action::VideoScreen),
            "video-region" => run_action(app, Action::VideoRegion),
            "queue" => open_queue(app),
            "settings" => open_settings(app, "general", false),
            "report" => open_settings(app, "report", false),
            "check-updates" => {
                tauri::async_runtime::spawn(media::check(app.clone(), true));
            }
            "auto-updates" => {
                let cur = state(app).settings.lock().unwrap().state["autoCheckUpdates"].as_bool().unwrap_or(false);
                state(app).settings.lock().unwrap().update(&json!({ "autoCheckUpdates": !cur }));
                settings_changed(app);
                // Al activarlo se busca en el momento (en segundo plano: solo avisa si hay versión nueva).
                if !cur {
                    tauri::async_runtime::spawn(media::check(app.clone(), false));
                }
            }
            "login" => {
                let al = app.autolaunch();
                let _ = if al.is_enabled().unwrap_or(false) { al.disable() } else { al.enable() };
                refresh_tray(app);
            }
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, ev| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = ev {
                toggle_toolbar(tray.app_handle());
            }
        })
        .build(app)?;
    Ok(())
}

// ---------------------------------------------------------------- IPC

fn arg(args: &[Value], i: usize) -> &Value {
    args.get(i).unwrap_or(&Value::Null)
}

fn require_from(label: &str, allowed: &[&str]) -> Result<(), String> {
    if allowed.contains(&label) { Ok(()) } else { Err(format!("Canal no permitido desde '{label}'")) }
}

#[tauri::command]
async fn ipc_send(app: AppHandle, window: WebviewWindow, channel: String, args: Vec<Value>) -> Result<(), String> {
    let from = window.label().to_owned();
    match channel.as_str() {
        "trigger-capture" => run_action(&app, Action::Region),
        "trigger-fullscreen" => run_action(&app, Action::FullScreen),
        "minimize-toolbar" => {
            if let Some(w) = app.get_webview_window("toolbar") {
                let _ = w.hide();
            }
        }
        "quit-app" => app.exit(0),
        "window:close" => { let _ = window.close(); }
        "check-updates" => media::check(app.clone(), true).await,
        "close-editor" => { require_from(&from, &["editor"])?; close(&app, "editor") }
        "editor-minimize" => { require_from(&from, &["editor"])?; let _ = window.minimize(); }
        "editor-maximize" => {
            require_from(&from, &["editor"])?;
            let _ = if window.is_maximized().unwrap_or(false) { window.unmaximize() } else { window.maximize() };
        }
        "editor:open" => open_latest_editor(&app),
        "crop-ready" => { require_from(&from, &["crop"])?; reveal_crop(&app) }
        "crop-cancel" => { require_from(&from, &["crop"])?; close(&app, "crop") }
        "crop-complete" => {
            require_from(&from, &["crop"])?;
            let v = arg(&args, 0);
            if !native::is_png_data_url(v) { return Err("Argumento inválido".into()); }
            close(&app, "crop");
            open_editor(&app, Some(v.as_str().unwrap().to_owned()), None);
        }
        "picker-cancel" => { require_from(&from, &["picker"])?; close(&app, "picker") }
        "picker-select" => {
            require_from(&from, &["picker"])?;
            let id = arg(&args, 0).as_str().filter(|s| s.len() <= 128).ok_or("Argumento inválido")?.to_owned();
            capture_source(app.clone(), id).await;
        }
        "queue-add" => {
            let v = arg(&args, 0);
            if !native::is_png_data_url(v) { return Err("Argumento inválido".into()); }
            state(&app).queue.lock().unwrap().add(v.as_str().unwrap().to_owned());
            queue_changed(&app);
        }
        "queue-remove" => {
            let id = arg(&args, 0).as_str().filter(|s| store::is_queue_id(s)).ok_or("Argumento inválido")?;
            state(&app).queue.lock().unwrap().remove(id);
            queue_changed(&app);
        }
        "queue-clear" => { state(&app).queue.lock().unwrap().clear(); queue_changed(&app) }
        "queue:open" => open_queue(&app),
        "settings:open" => {
            let tab = arg(&args, 0).as_str().unwrap_or("general");
            let tab = if ["general", "shortcuts", "video", "colors", "report"].contains(&tab) { tab } else { "general" };
            open_settings(&app, tab, arg(&args, 1).as_bool().unwrap_or(false));
        }
        "settings:pause-shortcuts" => {
            require_from(&from, &["settings"])?;
            *state(&app).shortcuts_paused.lock().unwrap() = arg(&args, 0).as_bool().ok_or("Argumento inválido")?;
            apply_shortcuts(&app);
        }
        "video:start-screen" => run_action(&app, Action::VideoScreen),
        "video:start-region" => run_action(&app, Action::VideoRegion),
        "video:begin-now" => media::begin_countdown(&app),
        "video:pause" => media::toggle_pause(&app),
        "video:stop" => media::stop(&app).await,
        "video:region-selected" => {
            require_from(&from, &["videoRegion"])?;
            media::region_selected(&app, &window, arg(&args, 0))?;
        }
        "video:region-cancel" => { require_from(&from, &["videoRegion"])?; media::dismiss(&app) }
        "video:open-editor" => {
            require_from(&from, &["videoPreview"])?;
            media::open_editor(&app, arg(&args, 0).as_str().unwrap_or_default())?;
        }
        "update:ready" => { require_from(&from, &["update"])?; media::update_ready(&app) }
        "update:action" => {
            require_from(&from, &["update"])?;
            let action = arg(&args, 0).as_str().filter(|a| ["install", "retry", "recheck", "cancel", "skip", "later", "close", "github"].contains(a)).ok_or("Argumento inválido")?;
            media::update_action(&app, action);
        }
        other => return Err(format!("Canal desconocido: {other}")),
    }
    Ok(())
}

#[tauri::command]
async fn ipc_invoke(app: AppHandle, window: WebviewWindow, channel: String, args: Vec<Value>) -> Result<Value, String> {
    let from = window.label().to_owned();
    Ok(match channel.as_str() {
        "__pull" => pull(&app, &from, arg(&args, 0).as_str().unwrap_or_default()),
        "copy-image" => {
            let v = arg(&args, 0);
            if !native::is_png_data_url(v) { return Err("Argumento inválido".into()); }
            native::copy_image(v.as_str().unwrap())?;
            json!({ "ok": true })
        }
        "clipboard:write-text" => {
            let text = arg(&args, 0).as_str().filter(|s| s.len() <= 1024 * 1024).ok_or("Argumento inválido")?;
            native::copy_text(text)?;
            json!({ "ok": true })
        }
        "save-image" => {
            let v = arg(&args, 0);
            if !native::is_png_data_url(v) { return Err("Argumento inválido".into()); }
            save_png(&app, &window, v.as_str().unwrap())?
        }
        "ocr:extract" => {
            require_from(&from, &["crop", "editor"])?;
            let v = arg(&args, 0);
            if !native::is_png_data_url(v) { return Err("Argumento inválido".into()); }
            let url = v.as_str().unwrap().to_owned();
            let r = tauri::async_runtime::spawn_blocking(move || native::ocr(&url)).await.map_err(|e| e.to_string())??;
            json!({ "ok": true, "lines": r["lines"], "text": r["text"] })
        }
        "settings:get" => store::to_public(&state(&app).settings.lock().unwrap().state),
        "settings:defaults" => store::to_public(&store::sanitize(&json!({}), &store::defaults())),
        "settings:update" => {
            require_from(&from, &["settings"])?;
            let p = arg(&args, 0);
            if !p.is_object() { return Err("Argumento inválido".into()); }
            update_settings(&app, p)
        }
        "queue:list" => state(&app).queue.lock().unwrap().list(),
        "queue:remove" => {
            let Some(id) = arg(&args, 0).as_str().filter(|s| store::is_queue_id(s)) else { return Ok(json!(false)) };
            state(&app).queue.lock().unwrap().remove(id);
            queue_changed(&app);
            json!(true)
        }
        "queue:edit" => {
            let Some(id) = arg(&args, 0).as_str().filter(|s| store::is_queue_id(s)) else { return Ok(json!(false)) };
            let Some(item) = state(&app).queue.lock().unwrap().find(id) else { return Ok(json!(false)) };
            close(&app, "queue");
            open_editor(&app, None, Some(item));
            json!(true)
        }
        "bug:submit" => {
            let report = bug::parse(arg(&args, 0)).ok_or("Argumento inválido")?;
            let dir = app.path().document_dir().map_err(|e| e.to_string())?.join("Klipex").join("Reportes");
            let version = app.package_info().version.to_string();
            let (folder, url) = bug::write(&report, &dir, &media::utc_stamp(false), &version)?;
            media::open_url(&url);
            if !report.images.is_empty() {
                media::open_url(&folder.display().to_string());
            }
            bug::result(&folder)
        }
        "video:save-final" => media::save_final(&app, &window, arg(&args, 0).as_str().unwrap_or_default())?,
        "video:discard" => media::discard(&app, arg(&args, 0).as_str().unwrap_or_default()),
        other => return Err(format!("Canal desconocido: {other}")),
    })
}

fn save_png(app: &AppHandle, window: &WebviewWindow, data_url: &str) -> Result<Value, String> {
    let dir = app.path().picture_dir().map_err(|e| e.to_string())?.join("Klipex");
    let _ = std::fs::create_dir_all(&dir);
    let name = default_file_name();
    let picked = app.dialog().file()
        .set_parent(window)
        .set_directory(&dir)
        .set_file_name(&name)
        .add_filter("PNG", &["png"])
        .blocking_save_file();
    let Some(path) = picked.and_then(|p| p.into_path().ok()) else { return Ok(json!({ "ok": false, "canceled": true })) };
    // La ruta la eligió el usuario en el diálogo nativo; solo se fuerza la extensión.
    let path = if path.extension().map_or(false, |e| e.eq_ignore_ascii_case("png")) { path } else { path.with_extension("png") };
    std::fs::write(&path, native::decode_png_data_url(data_url)?).map_err(|e| e.to_string())?;
    Ok(json!({ "ok": true, "filePath": path.to_string_lossy() }))
}

fn default_file_name() -> String {
    // Hora local vía PowerShell sería caro; se usa UTC con sello compacto.
    let secs = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    let days = secs / 86400;
    let (y, m, d) = civil_from_days(days as i64);
    let t = secs % 86400;
    format!("Klipex-{y:04}-{m:02}-{d:02}-{:02}{:02}{:02}.png", t / 3600, (t / 60) % 60, t % 60)
}

pub(crate) fn civil_from_days(z: i64) -> (i64, u32, u32) {
    let z = z + 719468;
    let era = z.div_euclid(146097);
    let doe = z - era * 146097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let m = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
    (yoe + era * 400 + if m <= 2 { 1 } else { 0 }, m, d)
}

// ---------------------------------------------------------------- arranque

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            if !focus(app, "splash") {
                show_toolbar(app);
            }
        }))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, Some(vec!["--hidden"])))
        .invoke_handler(tauri::generate_handler![ipc_send, ipc_invoke, media::video_export])
        .register_asynchronous_uri_scheme_protocol("klipex-media", |ctx, request, responder| {
            let app = ctx.app_handle().clone();
            std::thread::spawn(move || responder.respond(media::media_response(&app, &request)));
        })
        .setup(|app| {
            let data = app.path().app_data_dir()?;
            app.manage(AppState {
                settings: Mutex::new(store::Settings::load(data.join("settings.json"))),
                queue: Mutex::new(store::Queue::load(data.join("queue-cache"))),
                shortcuts_paused: Mutex::new(false),
                pending: Pending::default(),
                video: Mutex::new(media::VideoState::default()),
                upd: Mutex::new(media::UpdState::default()),
            });
            // Restos de una actualización anterior y comprobación automática a los 30 s.
            update::cleanup(&update::updates_dir(&data));
            let h2 = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                tokio_sleep(30_000).await;
                if media::should_auto_check(&h2) {
                    media::check(h2, false).await;
                }
            });
            let handle = app.handle().clone();
            create_tray(&handle)?;
            let failed = apply_shortcuts(&handle);
            if !failed.is_empty() {
                eprintln!("[shortcuts] No se pudieron registrar: {}", failed.join(", "));
            }
            let hidden = std::env::args().any(|a| a == "--hidden");
            if hidden {
                create_toolbar(&handle, false);
            } else {
                let mut spec = WinSpec::new("splash", 380.0, 260.0);
                spec.frameless = true;
                spec.resizable = false;
                spec.on_top = true;
                spec.skip_taskbar = true;
                if let Ok(w) = open_window(&handle, "splash", spec, "") {
                    let _ = w.center();
                }
                create_toolbar(&handle, false);
                tauri::async_runtime::spawn(async move {
                    tokio_sleep(1400).await;
                    close(&handle, "splash");
                    show_toolbar(&handle);
                });
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error al iniciar Klipex")
        .run(|_app, event| {
            // Klipex sigue vivo en la bandeja aunque se cierren todas las ventanas.
            if let tauri::RunEvent::ExitRequested { api, code: None, .. } = event {
                api.prevent_exit();
            }
        });
}
