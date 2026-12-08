//! Capturas de imagen: recorte, pantalla completa, selector de monitor, editor, cola y guardado.

use crate::prelude::*;

/// Captura el monitor bajo el cursor y abre el recorte.
pub(crate) async fn capture_region(app: AppHandle) {
    let cursor = app.cursor_position().unwrap_or_default();
    let Some(display) = native::display_at(cursor.x as i32, cursor.y as i32) else { return };
    let id = display.id;
    let shot = while_toolbar_hidden(&app, 60, move || native::capture_display(id)).await;
    match shot {
        Ok(data_url) => open_crop(&app, &display, data_url),
        Err(e) => eprintln!("[capture] Recorte fallido: {e}"),
    }
}

/// Abre la ventana de recorte sobre el monitor con la captura.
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
    lock_position(&win, d.x, d.y);
    // Sin sombra ni marco del sistema: la captura debe ocupar exactamente la pantalla.
    let _ = win.set_shadow(false);
    send_to(app, "crop", "crop-init", json!([data_url]));
    // Salida de emergencia: si la vista no avisa 'crop-ready' se muestra igualmente.
    let app2 = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio_sleep(900).await;
        reveal_crop(&app2);
    });
}

/// Muestra el recorte cuando la vista ya pintó la captura.
pub(crate) fn reveal_crop(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("crop") {
        if !w.is_visible().unwrap_or(true) {
            let _ = w.show();
            let _ = w.set_focus();
        }
    }
}

/// Pantalla completa: directa con un monitor, con selector si hay varios.
pub(crate) async fn capture_full_screen(app: AppHandle) {
    let all = native::displays();
    if all.len() <= 1 {
        let Some(d) = all.first().cloned() else { return };
        match while_toolbar_hidden(&app, 60, move || native::capture_display(d.id)).await {
            Ok(url) => open_editor(&app, Some(url), None),
            Err(e) => eprintln!("[capture] Pantalla completa fallida: {e}"),
        }
        return;
    }
    state(&app).video.lock().unwrap().picker_video = false;
    open_picker(&app).await;
}

/// Abre el selector de monitor (para captura o para grabar).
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

/// Captura el monitor elegido en el selector y abre el editor.
pub(crate) async fn capture_source(app: AppHandle, source_id: String) {
    close(&app, "picker");
    tokio_sleep(220).await;
    let Some(id) = source_id.strip_prefix("screen:").and_then(|s| s.parse::<u32>().ok()) else { return };
    if std::mem::take(&mut state(&app).video.lock().unwrap().picker_video) {
        recording::start_on_display(&app, id);
        return;
    }
    match while_toolbar_hidden(&app, 60, move || native::capture_display(id)).await {
        Ok(url) => open_editor(&app, Some(url), None),
        Err(e) => eprintln!("[capture] Captura del monitor elegido fallida: {e}"),
    }
}


/// Abre el editor con una captura nueva o un elemento de la cola.
pub(crate) fn open_editor(app: &AppHandle, data_url: Option<String>, existing: Option<store::QueueItem>) {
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
    if !url.is_null() || state(app).pending.0.lock().unwrap().get("editor").is_none_or(|p| p.is_empty()) {
        send_to(app, "editor", "screenshot-captured", json!([url, id]));
    }
    send_to(app, "editor", "queue-updated", json!([list]));
    focus(app, "editor");
}

/// Abre el editor con la última captura de la cola.
pub(crate) fn open_latest_editor(app: &AppHandle) {
    if focus(app, "editor") {
        return;
    }
    let latest = state(app).queue.lock().unwrap().items.last().cloned();
    open_editor(app, None, latest);
}

/// Avisa a las vistas de que cambió la cola.
pub(crate) fn queue_changed(app: &AppHandle) {
    let list = state(app).queue.lock().unwrap().list();
    broadcast(app, "queue-updated", json!([list]));
}

/// Abre la ventana de la cola de capturas.
pub(crate) fn open_queue(app: &AppHandle) {
    if focus(app, "queue") {
        return;
    }
    let mut spec = WinSpec::new("queue", 560.0, 230.0);
    spec.on_top = true;
    spec.title = "Klipex - Cola de capturas";
    let _ = open_window(app, "queue", spec, "");
}


/// Guarda la imagen como PNG donde elija el usuario.
pub(crate) fn save_png(app: &AppHandle, window: &WebviewWindow, data_url: &str) -> Result<Value, String> {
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
    let path = if path.extension().is_some_and(|e| e.eq_ignore_ascii_case("png")) { path } else { path.with_extension("png") };
    std::fs::write(&path, native::decode_png_data_url(data_url)?).map_err(|e| e.to_string())?;
    Ok(json!({ "ok": true, "filePath": path.to_string_lossy() }))
}

/// Nombre por defecto: Klipex-AAAA-MM-DD-HHMMSS.png (UTC).
fn default_file_name() -> String {
    // Hora local vía PowerShell sería caro; se usa UTC con sello compacto.
    let secs = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    let days = secs / 86400;
    let (y, m, d) = civil_from_days(days as i64);
    let t = secs % 86400;
    format!("Klipex-{y:04}-{m:02}-{d:02}-{:02}{:02}{:02}.png", t / 3600, (t / 60) % 60, t % 60)
}
