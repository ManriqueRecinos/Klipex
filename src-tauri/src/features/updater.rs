//! Flujo de actualización con su ventana: buscar, mostrar novedades, descargar e instalar.

use crate::prelude::*;

/// Estado de la ventana de actualización y de la descarga en curso.
pub(crate) struct UpdState {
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



/// Guarda la fase y la envía a la ventana de actualización.
fn set_update_state(app: &AppHandle, phase: Value) {
    state(app).upd.lock().unwrap().phase = phase.clone();
    let _ = app.emit_to(tauri::EventTarget::webview_window("update"), "update:state", json!([phase]));
}

/// Fase "available" con novedades y si se puede instalar sola.
fn available_state(r: &update::Release, current: &str, auto: bool) -> Value {
    let mandatory = r.manifest.as_ref().and_then(|m| m.minimum_version.as_deref()).is_some_and(|min| update::is_newer(min, current));
    json!({ "phase": "available", "next": r.version, "notes": r.notes, "canAutoInstall": auto && r.manifest.is_some(), "mandatory": mandatory })
}

/// La versión compilada de Windows (instalada o portable) se actualiza sola; en desarrollo no.
fn can_auto_install() -> bool {
    cfg!(windows) && !cfg!(debug_assertions)
}


/// Abre la ventana de actualización (al cerrarla se cancela la descarga).
fn open_update_window(app: &AppHandle) {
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

/// La ventana cargó: le envía versión, idioma y fase actual.
pub(crate) fn update_ready(app: &AppHandle) {
    let lang = state(app).settings.lock().unwrap().state["language"].as_str().unwrap_or("es").to_owned();
    send_to(app, "update", "update:init", json!([{ "current": app.package_info().version.to_string(), "lang": lang }]));
    let phase = state(app).upd.lock().unwrap().phase.clone();
    send_to(app, "update", "update:state", json!([phase]));
}

/// True si la búsqueda automática está activa y pasaron 12 h desde la última.
pub(crate) fn should_auto_check(app: &AppHandle) -> bool {
    let s = state(app).settings.lock().unwrap().state.clone();
    if !s["autoCheckUpdates"].as_bool().unwrap_or(false) { return false }
    let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs() as i64).unwrap_or(0);
    match s["lastUpdateCheckAt"].as_str().and_then(parse_iso) {
        Some(last) => now - last >= update::AUTO_CHECK_INTERVAL_SECS as i64,
        None => true,
    }
}

/// Busca una versión nueva; `manual` abre la ventana aunque no haya.
pub(crate) async fn check(app: AppHandle, manual: bool) {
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

/// Descarga (delta, instalador o exe), verifica y lanza el script que sustituye y reabre Klipex.
fn install(app: &AppHandle) {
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

/// Botones de la ventana: instalar, reintentar, omitir, más tarde, GitHub…
pub(crate) fn update_action(app: &AppHandle, action: &str) {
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
                native::open_url(&url);
            }
        }
        _ => {}
    }
}
