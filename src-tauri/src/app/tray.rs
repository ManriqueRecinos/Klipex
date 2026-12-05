//! Icono y menú de la bandeja del sistema.

use crate::prelude::*;
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri_plugin_autostart::ManagerExt as _;

/// Menú de la bandeja con los atajos y el idioma actuales.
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

/// Reconstruye el menú (tras cambiar ajustes o el inicio con el sistema).
pub(crate) fn refresh_tray(app: &AppHandle) {
    if let (Some(tray), Ok(menu)) = (app.tray_by_id("main"), build_tray_menu(app)) {
        let _ = tray.set_menu(Some(menu));
    }
}

/// Crea el icono de la bandeja y conecta sus acciones.
pub(crate) fn create_tray(app: &AppHandle) -> tauri::Result<()> {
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
                tauri::async_runtime::spawn(updater::check(app.clone(), true));
            }
            "auto-updates" => {
                let cur = state(app).settings.lock().unwrap().state["autoCheckUpdates"].as_bool().unwrap_or(false);
                state(app).settings.lock().unwrap().update(&json!({ "autoCheckUpdates": !cur }));
                settings_changed(app);
                // Al activarlo se busca en el momento (en segundo plano: solo avisa si hay versión nueva).
                if !cur {
                    tauri::async_runtime::spawn(updater::check(app.clone(), false));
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
