//! IPC de las vistas: `ipc_send` (sin respuesta) e `ipc_invoke` (con respuesta).
//! Cada canal valida sus argumentos y puede limitarse a ciertas ventanas (`require_from`).

use crate::prelude::*;

/// Argumento `i` de la llamada (Null si falta).
fn arg(args: &[Value], i: usize) -> &Value {
    args.get(i).unwrap_or(&Value::Null)
}

/// Falla si la ventana que llama no está en `allowed`.
fn require_from(label: &str, allowed: &[&str]) -> Result<(), String> {
    if allowed.contains(&label) { Ok(()) } else { Err(format!("Canal no permitido desde '{label}'")) }
}

#[tauri::command]
pub(crate) async fn ipc_send(app: AppHandle, window: WebviewWindow, channel: String, args: Vec<Value>) -> Result<(), String> {
    let from = window.label().to_owned();
    match channel.as_str() {
        "trigger-capture" => run_action(&app, Action::Region),
        "trigger-fullscreen" => run_action(&app, Action::FullScreen),
        "toolbar:resize" => {
            require_from(&from, &["toolbar"])?;
            let n = |i| arg(&args, i).as_f64().filter(|v| v.is_finite() && *v > 0.0).map(|v| v.ceil() as u32).ok_or("Argumento inválido");
            resize_toolbar(&window, n(0)?, n(1)?);
        }
        "minimize-toolbar" => {
            if let Some(w) = app.get_webview_window("toolbar") {
                let _ = w.hide();
            }
        }
        "quit-app" => app.exit(0),
        "window:close" => { let _ = window.close(); }
        "check-updates" => updater::check(app.clone(), true).await,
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
        "video:begin-now" => recording::begin_countdown(&app),
        "video:pause" => recording::toggle_pause(&app),
        "video:stop" => recording::stop(&app).await,
        "video:region-selected" => {
            require_from(&from, &["videoRegion"])?;
            recording::region_selected(&app, &window, arg(&args, 0))?;
        }
        "video:region-cancel" => { require_from(&from, &["videoRegion"])?; recording::dismiss(&app) }
        "video:open-editor" => {
            require_from(&from, &["videoPreview"])?;
            recording::open_editor(&app, arg(&args, 0).as_str().unwrap_or_default())?;
        }
        "update:ready" => { require_from(&from, &["update"])?; updater::update_ready(&app) }
        "update:action" => {
            require_from(&from, &["update"])?;
            let action = arg(&args, 0).as_str().filter(|a| ["install", "retry", "recheck", "cancel", "skip", "later", "close", "github"].contains(a)).ok_or("Argumento inválido")?;
            updater::update_action(&app, action);
        }
        other => return Err(format!("Canal desconocido: {other}")),
    }
    Ok(())
}

#[tauri::command]
pub(crate) async fn ipc_invoke(app: AppHandle, window: WebviewWindow, channel: String, args: Vec<Value>) -> Result<Value, String> {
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
            let (folder, url) = bug::write(&report, bug::Client::parse(arg(&args, 1)), &dir, &utc_stamp(false), &version)?;
            // Capturas al portapapeles como archivos: en el correo basta Ctrl+V para adjuntarlas.
            // La carpeta se abre igual, por si el correo no admite pegar archivos.
            let copied = !report.images.is_empty() && native::copy_files_to_clipboard(&bug::image_paths(&report, &folder));
            native::open_url(&url);
            if !report.images.is_empty() {
                native::open_url(&folder.display().to_string());
            }
            let mut res = bug::result(&folder);
            res["clipboard"] = json!(copied);
            res
        }
        "video:save-final" => recording::save_final(&app, &window, arg(&args, 0).as_str().unwrap_or_default())?,
        "video:discard" => recording::discard(&app, arg(&args, 0).as_str().unwrap_or_default()),
        other => return Err(format!("Canal desconocido: {other}")),
    })
}
