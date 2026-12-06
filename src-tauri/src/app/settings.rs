//! Ventana de ajustes, acciones globales y atajos de teclado.

use crate::prelude::*;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

/// Abre Ajustes en la pestaña `tab`; `single` muestra solo esa pestaña.
pub(crate) fn open_settings(app: &AppHandle, tab: &str, single: bool) {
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

/// Acciones globales disponibles desde atajos, bandeja y barra.
#[derive(Clone, Copy)]
pub(crate) enum Action {
    Region,
    FullScreen,
    VideoScreen,
    VideoRegion,
}

/// Ejecuta una acción global (atajo, bandeja o barra).
pub(crate) fn run_action(app: &AppHandle, action: Action) {
    use std::sync::atomic::{AtomicBool, Ordering};
    /// Una captura en curso: las pulsaciones repetidas del atajo (o la tecla mantenida) se
    /// descartan en vez de encolar capturas que se ejecutan una tras otra y traban la app.
    static CAPTURING: AtomicBool = AtomicBool::new(false);
    let is_capture = matches!(action, Action::Region | Action::FullScreen);
    if is_capture && CAPTURING.swap(true, Ordering::AcqRel) {
        return;
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        match action {
            Action::Region => capture_region(app).await,
            Action::FullScreen => capture_full_screen(app).await,
            Action::VideoScreen => recording::start(app, false).await,
            Action::VideoRegion => recording::start(app, true).await,
        }
        if is_capture {
            CAPTURING.store(false, Ordering::Release);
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
    if recording::video_keys_active(app) {
        for key in ["F9", "F10", "F11", "Escape"] {
            let _ = gs.on_shortcut(key, move |app, _sc, ev| {
                if ev.state() == ShortcutState::Pressed {
                    recording::on_video_key(app, key);
                }
            });
        }
    }
    failed
}

/// Atajo normalizado para comparar (minúsculas, sin espacios).
fn norm(a: &str) -> String {
    a.to_lowercase().replace("commandorcontrol", "ctrl").replace("cmdorctrl", "ctrl").replace("control", "ctrl")
}

/// Valida y guarda ajustes parciales; si los atajos no se registran, revierte.
pub(crate) fn update_settings(app: &AppHandle, partial: &Value) -> Value {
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

/// Avisa a las vistas y a la bandeja de que cambiaron los ajustes.
pub(crate) fn settings_changed(app: &AppHandle) {
    let s = state(app).settings.lock().unwrap().state.clone();
    broadcast(app, "settings:updated", json!([store::to_public(&s)]));
    refresh_tray(app);
}
