//! Video y actualizaciones conectados a las ventanas (port de VideoController y UpdateController).

use crate::{broadcast, close, focus, native, open_window, send_to, state, tokio_sleep, update, video, WinSpec};
use serde_json::{json, Value};
use std::io::{Read, Seek, SeekFrom};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewWindow};
use tauri_plugin_dialog::DialogExt;

const COUNTDOWN_SECONDS: u64 = 3;

#[derive(Default)]
pub struct VideoState {
    pending: Option<(native::Display, Option<video::Rect>)>,
    recording: Option<video::Recording>,
    counting: bool,
    stopping: bool,
    pub picker_video: bool,
    region_display: Option<native::Display>,
}

pub struct UpdState {
    phase: Value,
    release: Option<update::Release>,
    checking: bool,
    busy: bool,
    installing: bool,
    cancel: Arc<AtomicBool>,
}

impl Default for UpdState {
    fn default() -> Self {
        UpdState { phase: json!({ "phase": "idle" }), release: None, checking: false, busy: false, installing: false, cancel: Arc::new(AtomicBool::new(false)) }
    }
}

fn i18n(app: &AppHandle, key: &str) -> String {
    let lang = state(app).settings.lock().unwrap().state["language"].as_str().unwrap_or("es").to_owned();
    crate::tray_text(&lang, key, None)
}

fn message(app: &AppHandle, text: String) {
    app.dialog().message(text).title("Klipex").show(|_| {});
}

/// Marca de tiempo UTC "AAAA-MM-DDTHH-MM-SS" (para nombres de archivo) o ISO 8601 si `iso`.
pub fn utc_stamp(iso: bool) -> String {
    let secs = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    let (y, m, d) = crate::civil_from_days((secs / 86400) as i64);
    let t = secs % 86400;
    let (h, mi, s) = (t / 3600, (t / 60) % 60, t % 60);
    if iso { format!("{y:04}-{m:02}-{d:02}T{h:02}:{mi:02}:{s:02}Z") } else { format!("{y:04}-{m:02}-{d:02}T{h:02}-{mi:02}-{s:02}") }
}

/// Segundos Unix de una fecha ISO "AAAA-MM-DDTHH:MM:SS…".
pub fn parse_iso(s: &str) -> Option<i64> {
    let num = |a: usize, b: usize| s.get(a..b)?.parse::<i64>().ok();
    let (y, m, d, h, mi, se) = (num(0, 4)?, num(5, 7)?, num(8, 10)?, num(11, 13)?, num(14, 16)?, num(17, 19)?);
    let y2 = if m <= 2 { y - 1 } else { y };
    let era = y2.div_euclid(400);
    let yoe = y2 - era * 400;
    let mp = (m + 9) % 12;
    let doy = (153 * mp + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    Some((era * 146097 + doe - 719468) * 86400 + h * 3600 + mi * 60 + se)
}

fn cache_dir(app: &AppHandle) -> PathBuf {
    app.path().app_data_dir().unwrap_or_default().join("video-cache")
}

fn status(app: &AppHandle, payload: Value) {
    broadcast(app, "video:status", json!([payload]));
}

// ---------------------------------------------------------------- grabación

pub fn video_keys_active(app: &AppHandle) -> bool {
    state(app).video.lock().unwrap().pending.is_some()
}

/// Atajo F9/F10/F11/Esc mientras hay una grabación preparada (como shortcuts.setTemporary).
pub fn on_video_key(app: &AppHandle, key: &str) {
    let app = app.clone();
    let key = key.to_owned();
    tauri::async_runtime::spawn(async move {
        match key.as_str() {
            "F9" => begin_countdown(&app),
            "F10" => toggle_pause(&app),
            "F11" => {
                if state(&app).video.lock().unwrap().recording.is_some() {
                    stop(&app).await;
                }
            }
            _ => {
                let idle = { let st_ = state(&app); let v = st_.video.lock().unwrap(); v.recording.is_none() && !v.counting };
                if idle { dismiss(&app) }
            }
        }
    });
}

pub async fn start(app: AppHandle, region: bool) {
    if state(&app).video.lock().unwrap().recording.is_some() {
        stop(&app).await;
        return;
    }
    if region {
        open_region_selector(&app);
        return;
    }
    let all = native::displays();
    if all.len() > 1 {
        state(&app).video.lock().unwrap().picker_video = true;
        crate::open_picker(&app).await;
        return;
    }
    if let Some(d) = all.into_iter().next() {
        prepare(&app, d, None);
    }
}

pub fn start_on_display(app: &AppHandle, id: u32) {
    if let Some(d) = native::displays().into_iter().find(|d| d.id == id) {
        prepare(app, d, None);
    }
}

fn open_region_selector(app: &AppHandle) {
    close(app, "videoRegion");
    close(app, "recIndicator");
    let cursor = app.cursor_position().unwrap_or_default();
    let Some(d) = native::display_at(cursor.x as i32, cursor.y as i32) else { return };
    let mut spec = WinSpec::new("video-region", d.width as f64, d.height as f64);
    spec.frameless = true;
    spec.transparent = true;
    spec.on_top = true;
    spec.resizable = false;
    spec.skip_taskbar = true;
    spec.visible = false;
    if let Ok(w) = open_window(app, "videoRegion", spec, "") {
        let _ = w.set_position(PhysicalPosition::new(d.x, d.y));
        let _ = w.set_size(PhysicalSize::new(d.width, d.height));
        let _ = w.show();
        let _ = w.set_focus();
    }
    state(app).video.lock().unwrap().region_display = Some(d);
}

pub fn region_selected(app: &AppHandle, window: &WebviewWindow, r: &Value) -> Result<(), String> {
    let num = |k: &str| r[k].as_f64().filter(|v| v.is_finite() && *v >= 0.0 && *v <= 100_000.0).ok_or("Argumento inválido");
    let scale = window.scale_factor().unwrap_or(1.0);
    let rect = video::Rect {
        x: (num("x")? * scale).round() as u32,
        y: (num("y")? * scale).round() as u32,
        w: (num("w")? * scale).round() as u32,
        h: (num("h")? * scale).round() as u32,
    };
    let display = state(app).video.lock().unwrap().region_display.clone().ok_or("Sin zona")?;
    let Some(rect) = video::clamp_region(rect, (display.width, display.height)) else {
        close(app, "videoRegion");
        return Ok(());
    };
    // La ventana de selección queda como marco visible, pero sin recibir clics ni salir en el video.
    let _ = window.set_ignore_cursor_events(true);
    let _ = window.set_content_protected(true);
    prepare(app, display, Some(rect));
    Ok(())
}

fn prepare(app: &AppHandle, display: native::Display, region: Option<video::Rect>) {
    {
        let st_ = state(app); let mut v = st_.video.lock().unwrap();
        v.pending = Some((display, region));
        v.counting = false;
    }
    show_indicator(app);
    crate::apply_shortcuts(app);
}

fn show_indicator(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("recIndicator") {
        let _ = w.show();
        return;
    }
    let mut spec = WinSpec::new("rec-indicator", 240.0, 44.0);
    spec.frameless = true;
    spec.transparent = true;
    spec.on_top = true;
    spec.resizable = false;
    spec.skip_taskbar = true;
    if let Ok(w) = open_window(app, "recIndicator", spec, "") {
        let _ = w.set_content_protected(true);
        if let Ok(Some(m)) = w.primary_monitor() {
            let wa = m.work_area();
            let s = m.scale_factor();
            let x = wa.position.x + (wa.size.width as i32 - (240.0 * s) as i32) / 2;
            let _ = w.set_position(PhysicalPosition::new(x, wa.position.y + (14.0 * s) as i32));
        }
    }
}

pub fn dismiss(app: &AppHandle) {
    {
        let st_ = state(app); let mut v = st_.video.lock().unwrap();
        v.pending = None;
        v.counting = false;
    }
    close(app, "recIndicator");
    close(app, "videoRegion");
    close(app, "countdown");
    crate::apply_shortcuts(app);
}

pub fn begin_countdown(app: &AppHandle) {
    let (display, region) = {
        let st_ = state(app); let mut v = st_.video.lock().unwrap();
        if v.recording.is_some() || v.counting || v.stopping { return }
        let Some(p) = v.pending.clone() else { return };
        v.counting = true;
        p
    };
    let size = 180.0;
    let mut spec = WinSpec::new("countdown", size, size);
    spec.frameless = true;
    spec.transparent = true;
    spec.on_top = true;
    spec.resizable = false;
    spec.skip_taskbar = true;
    if let Ok(w) = open_window(app, "countdown", spec, &format!("?from={COUNTDOWN_SECONDS}")) {
        let _ = w.set_ignore_cursor_events(true);
        let _ = w.set_content_protected(true);
        let s = w.scale_factor().unwrap_or(1.0);
        let px = (size * s) as i32;
        let (cx, cy) = match region {
            Some(r) => (display.x + (r.x + r.w / 2) as i32, display.y + (r.y + r.h / 2) as i32),
            None => (display.x + display.width as i32 / 2, display.y + display.height as i32 / 2),
        };
        let _ = w.set_position(PhysicalPosition::new(cx - px / 2, cy - px / 2));
    }
    status(app, json!({ "countdown": COUNTDOWN_SECONDS }));
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio_sleep(COUNTDOWN_SECONDS * 1000).await;
        close(&app, "countdown");
        let pending = {
            let st_ = state(&app); let mut v = st_.video.lock().unwrap();
            v.counting = false;
            v.pending.clone()
        };
        let Some((display, region)) = pending else { return };
        let vs = state(&app).settings.lock().unwrap().state["videoSettings"].clone();
        let dir = cache_dir(&app);
        let _ = std::fs::create_dir_all(&dir);
        let opts = video::Options {
            monitor_id: display.id,
            monitor_size: (display.width, display.height),
            region,
            fps: vs["fps"].as_u64().unwrap_or(30) as u32,
            bitrate: video::bitrate_for(vs["bitrate"].as_str().unwrap_or("medium")),
            max_size: video::max_size_for(vs["resolution"].as_str().unwrap_or("1080p")),
            path: dir.join(video::new_id(&utc_stamp(false))),
            audio: vs["audio"].as_str() == Some("system"),
        };
        let started = tauri::async_runtime::spawn_blocking(move || video::Recording::start(opts)).await.map_err(|e| e.to_string()).and_then(|r| r);
        match started {
            Ok(rec) => {
                state(&app).video.lock().unwrap().recording = Some(rec);
                status(&app, json!({ "recording": true, "paused": false }));
            }
            Err(e) => {
                eprintln!("[video] {e}");
                dismiss(&app);
                status(&app, json!({ "recording": false }));
                message(&app, e);
            }
        }
    });
}

pub fn toggle_pause(app: &AppHandle) {
    let paused = {
        let st_ = state(app); let mut v = st_.video.lock().unwrap();
        let Some(rec) = v.recording.as_mut() else { return };
        rec.toggle_pause()
    };
    status(app, json!({ "recording": true, "paused": paused }));
}

pub async fn stop(app: &AppHandle) {
    let rec = {
        let st_ = state(app); let mut v = st_.video.lock().unwrap();
        if v.stopping { return }
        v.stopping = true;
        v.recording.take()
    };
    dismiss(app);
    status(app, json!({ "recording": false }));
    let Some(rec) = rec else {
        state(app).video.lock().unwrap().stopping = false;
        return;
    };
    let result = tauri::async_runtime::spawn_blocking(move || rec.stop()).await.map_err(|e| e.to_string()).and_then(|r| r);
    state(app).video.lock().unwrap().stopping = false;
    match result {
        Ok(done) if done.frames > 0 && done.duration.as_millis() >= 1000 => {
            let id = done.path.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
            status(app, json!({ "recording": false, "videoId": id }));
            let mut spec = WinSpec::new("video-preview", 760.0, 520.0);
            spec.title = "Klipex - Vista previa de video";
            let _ = open_window(app, "videoPreview", spec, &format!("?video={id}"));
        }
        Ok(done) => {
            let _ = std::fs::remove_file(&done.path);
            message(app, i18n(app, "dialogs.video_too_short"));
        }
        Err(e) => message(app, e),
    }
}

pub fn open_editor(app: &AppHandle, id: &str) -> Result<(), String> {
    if !video::is_video_id(id) { return Err("Id de video inválido".into()) }
    let label = format!("videoEditor-{}", id.replace('.', "_"));
    if focus(app, &label) { return Ok(()) }
    let mut spec = WinSpec::new("video-editor", 1320.0, 820.0);
    spec.title = "Klipex - Editor de video";
    let w = open_window(app, &label, spec, &format!("?video={id}")).map_err(|e| e.to_string())?;
    let _ = w.set_min_size(Some(tauri::LogicalSize::new(980.0, 640.0)));
    Ok(())
}

fn ask_target(app: &AppHandle, window: &WebviewWindow, base: &str, ext: &str) -> Option<PathBuf> {
    let dir = app.path().video_dir().ok().map(|d| d.join("Klipex"));
    if let Some(d) = &dir { let _ = std::fs::create_dir_all(d); }
    let mut dlg = app.dialog().file().set_parent(window).set_file_name(format!("{base}.{ext}")).add_filter(format!("Video {}", ext.to_uppercase()), &[ext]);
    if let Some(d) = dir { dlg = dlg.set_directory(d); }
    let path = dlg.blocking_save_file()?.into_path().ok()?;
    Some(if path.extension().map_or(false, |e| e.eq_ignore_ascii_case(ext)) { path } else { path.with_extension(ext) })
}

pub(crate) fn reveal(path: &std::path::Path) {
    #[cfg(windows)]
    let _ = std::process::Command::new("explorer").arg(format!("/select,{}", path.display())).spawn();
    #[cfg(target_os = "macos")]
    let _ = std::process::Command::new("open").arg("-R").arg(path).spawn();
    #[cfg(all(unix, not(target_os = "macos")))]
    if let Some(dir) = path.parent() {
        let _ = std::process::Command::new("xdg-open").arg(dir).spawn();
    }
}

/// video:save-final — copia la grabación donde elija el usuario y la quita de la caché.
pub fn save_final(app: &AppHandle, window: &WebviewWindow, id: &str) -> Result<Value, String> {
    let src = video::resolve(&cache_dir(app), id)?;
    // La grabación nativa ya es MP4/H.264: se guarda siempre como .mp4.
    let Some(target) = ask_target(app, window, id.trim_end_matches(".mp4"), "mp4") else { return Ok(json!({ "ok": false, "canceled": true })) };
    std::fs::copy(&src, &target).map_err(|e| e.to_string())?;
    let _ = std::fs::remove_file(&src);
    reveal(&target);
    Ok(json!({ "ok": true, "filePath": target.to_string_lossy() }))
}

pub fn discard(app: &AppHandle, id: &str) -> Value {
    if let Ok(p) = video::resolve(&cache_dir(app), id) {
        let _ = std::fs::remove_file(p);
    }
    json!(true)
}

/// Comando con cuerpo binario: el editor envía el video exportado sin pasar por JSON.
#[tauri::command]
pub async fn video_export(app: AppHandle, window: WebviewWindow, request: tauri::ipc::Request<'_>) -> Result<Value, String> {
    if !window.label().starts_with("videoEditor-") { return Err("Canal no permitido".into()) }
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else { return Err("Se esperaba un video".into()) };
    if bytes.is_empty() || bytes.len() > 4 * 1024 * 1024 * 1024 { return Err("Tamaño de video inválido".into()) }
    let ext = request.headers().get("x-klipex-ext").and_then(|v| v.to_str().ok()).filter(|e| *e == "mp4" || *e == "webm").unwrap_or("webm");
    let Some(target) = ask_target(&app, &window, &format!("klipex-edit-{}", utc_stamp(false)), ext) else { return Ok(json!({ "ok": false, "canceled": true })) };
    std::fs::write(&target, bytes).map_err(|e| e.to_string())?;
    reveal(&target);
    Ok(json!({ "ok": true, "filePath": target.to_string_lossy() }))
}

/// Protocolo klipex-media://video/<id> (en Windows: http://klipex-media.localhost/video/<id>),
/// confinado a la caché y con soporte de Range para poder saltar en el video.
pub fn media_response(app: &AppHandle, req: &tauri::http::Request<Vec<u8>>) -> tauri::http::Response<Vec<u8>> {
    let resp = |code: u16| tauri::http::Response::builder().status(code).header("Access-Control-Allow-Origin", "*");
    let id = req.uri().path().trim_start_matches('/').strip_prefix("video/").unwrap_or_default().to_owned();
    let Ok(path) = video::resolve(&cache_dir(app), &id) else { return resp(404).body(vec![]).unwrap() };
    let Ok(mut file) = std::fs::File::open(&path) else { return resp(404).body(vec![]).unwrap() };
    let size = file.metadata().map(|m| m.len()).unwrap_or(0);
    const CHUNK: u64 = 4 * 1024 * 1024;
    let range = req.headers().get("range").and_then(|v| v.to_str().ok()).map(|h| video::parse_range(h, size));
    let (start, end, code) = match range {
        Some(Some((s, e))) => (s, e.min(s + CHUNK - 1), 206),
        Some(None) => return resp(416).header("Content-Range", format!("bytes */{size}")).body(vec![]).unwrap(),
        None if size > CHUNK => (0, CHUNK - 1, 206),
        None => (0, size.saturating_sub(1), 200),
    };
    let mut buf = vec![0u8; if size == 0 { 0 } else { (end - start + 1) as usize }];
    if file.seek(SeekFrom::Start(start)).and_then(|_| file.read_exact(&mut buf)).is_err() {
        return resp(500).body(vec![]).unwrap();
    }
    let mut b = resp(code).header("Content-Type", "video/mp4").header("Accept-Ranges", "bytes").header("Content-Length", buf.len().to_string());
    if code == 206 {
        b = b.header("Content-Range", format!("bytes {start}-{end}/{size}"));
    }
    b.body(buf).unwrap()
}

// ---------------------------------------------------------------- actualizaciones

fn set_update_state(app: &AppHandle, phase: Value) {
    state(app).upd.lock().unwrap().phase = phase.clone();
    let _ = app.emit_to(tauri::EventTarget::webview_window("update"), "update:state", json!([phase]));
}

fn available_state(r: &update::Release, current: &str, auto: bool) -> Value {
    let mandatory = r.manifest.as_ref().and_then(|m| m.minimum_version.as_deref()).map_or(false, |min| update::is_newer(min, current));
    json!({ "phase": "available", "next": r.version, "notes": r.notes, "canAutoInstall": auto && r.manifest.is_some(), "mandatory": mandatory })
}

/// La versión compilada de Windows (instalada o portable) se actualiza sola; en desarrollo no.
fn can_auto_install() -> bool {
    cfg!(windows) && !cfg!(debug_assertions)
}

/// Abre una URL en el navegador predeterminado.
pub(crate) fn open_url(url: &str) {
    #[cfg(windows)]
    let _ = std::process::Command::new("rundll32").args(["url.dll,FileProtocolHandler", url]).spawn();
    #[cfg(target_os = "macos")]
    let _ = std::process::Command::new("open").arg(url).spawn();
    #[cfg(all(unix, not(target_os = "macos")))]
    let _ = std::process::Command::new("xdg-open").arg(url).spawn();
}

pub fn open_update_window(app: &AppHandle) {
    if focus(app, "update") { return }
    let mut spec = WinSpec::new("update", 500.0, 460.0);
    spec.resizable = false;
    spec.on_top = true;
    if let Ok(w) = open_window(app, "update", spec, "") {
        let app2 = app.clone();
        w.on_window_event(move |e| {
            if let tauri::WindowEvent::Destroyed = e {
                let st_ = state(&app2); let u = st_.upd.lock().unwrap();
                if !u.installing { u.cancel.store(true, Ordering::Relaxed) }
            }
        });
    }
}

pub fn update_ready(app: &AppHandle) {
    let lang = state(app).settings.lock().unwrap().state["language"].as_str().unwrap_or("es").to_owned();
    send_to(app, "update", "update:init", json!([{ "current": app.package_info().version.to_string(), "lang": lang }]));
    let phase = state(app).upd.lock().unwrap().phase.clone();
    send_to(app, "update", "update:state", json!([phase]));
}

pub fn should_auto_check(app: &AppHandle) -> bool {
    let s = state(app).settings.lock().unwrap().state.clone();
    if !s["autoCheckUpdates"].as_bool().unwrap_or(false) { return false }
    let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs() as i64).unwrap_or(0);
    match s["lastUpdateCheckAt"].as_str().and_then(parse_iso) {
        Some(last) => now - last >= update::AUTO_CHECK_INTERVAL_SECS as i64,
        None => true,
    }
}

pub async fn check(app: AppHandle, manual: bool) {
    {
        let st_ = state(&app); let mut u = st_.upd.lock().unwrap();
        if u.checking || u.busy { drop(u); if manual { open_update_window(&app) } return }
        u.checking = true;
    }
    if manual {
        open_update_window(&app);
        set_update_state(&app, json!({ "phase": "checking" }));
    }
    let current = app.package_info().version.to_string();
    let cur2 = current.clone();
    let result = tauri::async_runtime::spawn_blocking(move || update::fetch_latest(&cur2)).await.map_err(|e| e.to_string()).and_then(|r| r);
    state(&app).upd.lock().unwrap().checking = false;
    match result {
        Ok(found) => {
            state(&app).settings.lock().unwrap().update(&json!({ "lastUpdateCheckAt": utc_stamp(true) }));
            let Some(rel) = found else {
                if manual { set_update_state(&app, json!({ "phase": "uptodate" })) }
                return;
            };
            let skipped = state(&app).settings.lock().unwrap().state["skippedVersion"].as_str() == Some(rel.version.as_str());
            if !manual && skipped { return }
            let st = available_state(&rel, &current, can_auto_install());
            state(&app).upd.lock().unwrap().release = Some(rel);
            set_update_state(&app, st);
            if !manual { open_update_window(&app) }
        }
        Err(e) => {
            if manual { set_update_state(&app, json!({ "phase": "error", "message": e, "retryAction": "recheck" })) }
            else { eprintln!("[update] Comprobación automática fallida: {e}") }
        }
    }
}

pub fn install(app: &AppHandle) {
    let (rel, cancel) = {
        let st_ = state(app); let mut u = st_.upd.lock().unwrap();
        let Some(rel) = u.release.clone() else { return };
        if u.busy || rel.manifest.is_none() || !can_auto_install() { return }
        u.busy = true;
        u.cancel = Arc::new(AtomicBool::new(false));
        (rel, u.cancel.clone())
    };
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        set_update_state(&app, json!({ "phase": "preparing" }));
        let dir = update::updates_dir(&app.path().app_data_dir().unwrap_or_default());
        let version = app.package_info().version.to_string();
        let tag = format!("{}-{}", rel.version, std::process::id());
        let app2 = app.clone();
        let dir2 = dir.clone();
        let job = tauri::async_runtime::spawn_blocking(move || -> Result<(), String> {
            std::fs::create_dir_all(&dir2).map_err(|e| e.to_string())?;
            update::cleanup(&dir2);
            let exe = std::env::current_exe().map_err(|e| e.to_string())?;
            // Exe actual visto como el portable base del delta (el instalado solo cambia la marca de paquete).
            let base = rel.manifest.as_ref().and_then(|m| m.delta.as_ref()).map(|d| d.from_sha256.clone());
            let raw = std::fs::read(&exe).map_err(|e| e.to_string())?;
            let (current, mark) = base.as_deref().and_then(|b| update::as_portable(&raw, b)).unwrap_or((raw, None));
            let exe_sha = Some(update::sha256_bytes(&current));
            let plan = update::plan(&rel, exe_sha.as_deref(), update::is_installed()).ok_or("La release no tiene archivos de actualización para esta copia.")?;
            let (url, file) = plan.download();
            let download = dir2.join(format!("Klipex-dl-{tag}"));
            set_update_state(&app2, json!({ "phase": "downloading", "received": 0, "total": file.size }));
            let (size, sha) = update::download(url, &download, file.size, &version, cancel, |r, t| {
                set_update_state(&app2, json!({ "phase": "downloading", "received": r, "total": t }));
            })?;
            set_update_state(&app2, json!({ "phase": "verifying" }));
            if size != file.size { return Err("El tamaño de la descarga no coincide con el manifiesto firmado.".into()) }
            if sha != file.sha256 { return Err("El SHA-256 de la descarga no coincide con el manifiesto firmado.".into()) }
            let script = dir2.join("relaunch.ps1");
            let body = match &plan {
                update::Plan::Installer { .. } => {
                    let setup = dir2.join(format!("Klipex-Setup-{tag}.exe"));
                    std::fs::rename(&download, &setup).map_err(|e| e.to_string())?;
                    if update::sha256_file(&setup)? != file.sha256 { return Err("El instalador cambió en disco tras verificarse.".into()) }
                    update::relaunch_script(std::process::id(), &setup, &exe)
                }
                update::Plan::Exe { .. } | update::Plan::Delta { .. } => {
                    let new_exe = dir2.join(format!("Klipex-new-{tag}.exe"));
                    let bytes = std::fs::read(&download).map_err(|e| e.to_string())?;
                    let _ = std::fs::remove_file(&download);
                    let mut out = match &plan {
                        update::Plan::Delta { target, .. } => update::apply_delta(&current, &bytes, target)?,
                        _ => bytes,
                    };
                    // Ya verificado contra el manifiesto: se le devuelve la marca original (NSIS o portable).
                    if let Some(mark) = mark {
                        update::set_bundle_type(&mut out, mark);
                    }
                    let expected = update::sha256_bytes(&out);
                    std::fs::write(&new_exe, &out).map_err(|e| e.to_string())?;
                    if update::sha256_file(&new_exe)? != expected { return Err("El ejecutable nuevo cambió en disco tras verificarse.".into()) }
                    update::replace_script(std::process::id(), &new_exe, &exe, &rel.version)
                }
            };
            std::fs::write(&script, format!("﻿{body}")).map_err(|e| e.to_string())?;
            update::launch_script(&script)
        })
        .await
        .map_err(|e| e.to_string())
        .and_then(|r| r);
        match job {
            Ok(()) => {
                state(&app).upd.lock().unwrap().installing = true;
                set_update_state(&app, json!({ "phase": "installing" }));
                tokio_sleep(1200).await;
                app.exit(0);
            }
            Err(e) => {
                update::cleanup(&dir);
                let rel = { let st_ = state(&app); let mut u = st_.upd.lock().unwrap(); u.busy = false; u.release.clone() };
                if e == "cancelled" {
                    if let Some(r) = rel { set_update_state(&app, available_state(&r, &app.package_info().version.to_string(), can_auto_install())) }
                } else {
                    set_update_state(&app, json!({ "phase": "error", "message": e, "retryAction": "retry" }));
                }
            }
        }
    });
}

pub fn update_action(app: &AppHandle, action: &str) {
    match action {
        "install" | "retry" => install(app),
        "recheck" => { let a = app.clone(); tauri::async_runtime::spawn(check(a, true)); }
        "cancel" => state(app).upd.lock().unwrap().cancel.store(true, Ordering::Relaxed),
        "skip" => {
            let v = state(app).upd.lock().unwrap().release.as_ref().map(|r| r.version.clone());
            if let Some(v) = v {
                state(app).settings.lock().unwrap().update(&json!({ "skippedVersion": v }));
            }
            close(app, "update");
        }
        "later" | "close" => {
            if !state(app).upd.lock().unwrap().installing { close(app, "update") }
        }
        "github" => {
            let url = state(app).upd.lock().unwrap().release.as_ref().map(|r| r.html_url.clone())
                .unwrap_or_else(|| format!("https://github.com/{}/{}/releases/latest", update::OWNER, update::REPO));
            if url.starts_with("https://github.com/") {
                open_url(&url);
            }
        }
        _ => {}
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fechas_iso() {
        assert_eq!(parse_iso("1970-01-01T00:00:00Z"), Some(0));
        assert_eq!(parse_iso("2026-12-05T10:30:00Z"), Some(1_796_466_600));
        assert_eq!(parse_iso("2026-12-05T10:30:00.000Z"), Some(1_796_466_600));
        assert_eq!(parse_iso("basura"), None);
    }
}
