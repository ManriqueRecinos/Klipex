//! Grabación de video: zona o pantalla, cuenta atrás, indicador, guardado y protocolo `klipex-media`.

use crate::prelude::*;
use std::io::{Read, Seek, SeekFrom};

const COUNTDOWN_SECONDS: u64 = 3;

/// Estado de la grabación en curso o pendiente de empezar.
#[derive(Default)]
pub(crate) struct VideoState {
    pending: Option<(native::Display, Option<video::Rect>)>,
    recording: Option<video::Recording>,
    counting: bool,
    stopping: bool,
    pub picker_video: bool,
    region_display: Option<native::Display>,
}


/// Carpeta privada donde se graban los videos antes de guardarlos.
fn cache_dir(app: &AppHandle) -> PathBuf {
    app.path().app_data_dir().unwrap_or_default().join("video-cache")
}

/// Envía el estado de la grabación a las vistas (indicador, barra).
fn status(app: &AppHandle, payload: Value) {
    broadcast(app, "video:status", json!([payload]));
}



/// True mientras hay una grabación pendiente o en curso (F9/F10/F11/Esc activos).
pub(crate) fn video_keys_active(app: &AppHandle) -> bool {
    state(app).video.lock().unwrap().pending.is_some()
}

/// Atajo F9/F10/F11/Esc mientras hay una grabación preparada (como shortcuts.setTemporary).
pub(crate) fn on_video_key(app: &AppHandle, key: &str) {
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

/// Empieza el flujo: pantalla (con selector si hay varios monitores) o zona.
pub(crate) async fn start(app: AppHandle, region: bool) {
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
        open_picker(&app).await;
        return;
    }
    if let Some(d) = all.into_iter().next() {
        prepare(&app, d, None);
    }
}

/// Prepara la grabación del monitor elegido en el selector.
pub(crate) fn start_on_display(app: &AppHandle, id: u32) {
    if let Some(d) = native::displays().into_iter().find(|d| d.id == id) {
        prepare(app, d, None);
    }
}

/// Abre la ventana para dibujar la zona a grabar.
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
        lock_position(&w, d.x, d.y);
        let _ = w.show();
        let _ = w.set_focus();
    }
    state(app).video.lock().unwrap().region_display = Some(d);
}

/// Recibe la zona dibujada (en píxeles lógicos de la ventana) y prepara la grabación.
pub(crate) fn region_selected(app: &AppHandle, window: &WebviewWindow, r: &Value) -> Result<(), String> {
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

/// Guarda qué grabar y muestra el indicador listo para empezar.
fn prepare(app: &AppHandle, display: native::Display, region: Option<video::Rect>) {
    {
        let st_ = state(app); let mut v = st_.video.lock().unwrap();
        v.pending = Some((display, region));
        v.counting = false;
    }
    show_indicator(app);
    apply_shortcuts(app);
}

/// Indicador flotante de grabación en la esquina del monitor.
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

/// Cancela la grabación pendiente y cierra sus ventanas.
pub(crate) fn dismiss(app: &AppHandle) {
    {
        let st_ = state(app); let mut v = st_.video.lock().unwrap();
        v.pending = None;
        v.counting = false;
    }
    close(app, "recIndicator");
    close(app, "videoRegion");
    close(app, "countdown");
    apply_shortcuts(app);
}

/// Cuenta atrás y arranque de la grabación.
pub(crate) fn begin_countdown(app: &AppHandle) {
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

/// Pausa o reanuda la grabación.
pub(crate) fn toggle_pause(app: &AppHandle) {
    let paused = {
        let st_ = state(app); let mut v = st_.video.lock().unwrap();
        let Some(rec) = v.recording.as_mut() else { return };
        rec.toggle_pause()
    };
    status(app, json!({ "recording": true, "paused": paused }));
}

/// Detiene, cierra el MP4 y abre la vista previa.
pub(crate) async fn stop(app: &AppHandle) {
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

/// Abre el editor de video para el video `id` de la caché.
pub(crate) fn open_editor(app: &AppHandle, id: &str) -> Result<(), String> {
    if !video::is_video_id(id) { return Err("Id de video inválido".into()) }
    let label = format!("videoEditor-{}", id.replace('.', "_"));
    if focus(app, &label) { return Ok(()) }
    let mut spec = WinSpec::new("video-editor", 1320.0, 820.0);
    spec.title = "Klipex - Editor de video";
    let w = open_window(app, &label, spec, &format!("?video={id}")).map_err(|e| e.to_string())?;
    let _ = w.set_min_size(Some(tauri::LogicalSize::new(980.0, 640.0)));
    Ok(())
}

/// Diálogo para elegir dónde guardar el video.
fn ask_target(app: &AppHandle, window: &WebviewWindow, base: &str, ext: &str) -> Option<PathBuf> {
    let dir = app.path().video_dir().ok().map(|d| d.join("Klipex"));
    if let Some(d) = &dir { let _ = std::fs::create_dir_all(d); }
    let mut dlg = app.dialog().file().set_parent(window).set_file_name(format!("{base}.{ext}")).add_filter(format!("Video {}", ext.to_uppercase()), &[ext]);
    if let Some(d) = dir { dlg = dlg.set_directory(d); }
    let path = dlg.blocking_save_file()?.into_path().ok()?;
    Some(if path.extension().is_some_and(|e| e.eq_ignore_ascii_case(ext)) { path } else { path.with_extension(ext) })
}


/// video:save-final — copia la grabación donde elija el usuario y la quita de la caché.
pub(crate) fn save_final(app: &AppHandle, window: &WebviewWindow, id: &str) -> Result<Value, String> {
    let src = video::resolve(&cache_dir(app), id)?;
    // La grabación nativa ya es MP4/H.264: se guarda siempre como .mp4.
    let Some(target) = ask_target(app, window, id.trim_end_matches(".mp4"), "mp4") else { return Ok(json!({ "ok": false, "canceled": true })) };
    std::fs::copy(&src, &target).map_err(|e| e.to_string())?;
    let _ = std::fs::remove_file(&src);
    native::reveal(&target);
    Ok(json!({ "ok": true, "filePath": target.to_string_lossy() }))
}

/// Borra un video de la caché.
pub(crate) fn discard(app: &AppHandle, id: &str) -> Value {
    if let Ok(p) = video::resolve(&cache_dir(app), id) {
        let _ = std::fs::remove_file(p);
    }
    json!(true)
}

/// Comando con cuerpo binario: el editor envía el video exportado sin pasar por JSON.
#[tauri::command]
pub(crate) async fn video_export(app: AppHandle, window: WebviewWindow, request: tauri::ipc::Request<'_>) -> Result<Value, String> {
    if !window.label().starts_with("videoEditor-") { return Err("Canal no permitido".into()) }
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else { return Err("Se esperaba un video".into()) };
    if bytes.is_empty() || bytes.len() > 4 * 1024 * 1024 * 1024 { return Err("Tamaño de video inválido".into()) }
    let ext = request.headers().get("x-klipex-ext").and_then(|v| v.to_str().ok()).filter(|e| *e == "mp4" || *e == "webm").unwrap_or("webm");
    let Some(target) = ask_target(&app, &window, &format!("klipex-edit-{}", utc_stamp(false)), ext) else { return Ok(json!({ "ok": false, "canceled": true })) };
    std::fs::write(&target, bytes).map_err(|e| e.to_string())?;
    native::reveal(&target);
    Ok(json!({ "ok": true, "filePath": target.to_string_lossy() }))
}

/// Protocolo klipex-media://video/<id> (en Windows: http://klipex-media.localhost/video/<id>),
/// confinado a la caché y con soporte de Range para poder saltar en el video.
pub(crate) fn media_response(app: &AppHandle, req: &tauri::http::Request<Vec<u8>>) -> tauri::http::Response<Vec<u8>> {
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
