//! Klipex: captura, anota y graba la pantalla. Proceso principal sobre Tauri 2.
//!
//! - `app`: integración con Tauri (estado, ventanas, bandeja, ajustes, IPC).
//! - `features`: flujos de usuario (capturas, grabación, actualización).
//! - `core`: lógica independiente de las ventanas, cubierta por tests.
//!
//! Las vistas (HTML/JS en `src/`) solo hablan con Rust por `ipc_send` / `ipc_invoke`.

mod app;
pub mod core;
mod features;
mod prelude;

use app::ipc::{ipc_invoke, ipc_send};
use prelude::*;

/// Si Klipex se lanzó como ayudante de actualización (`--apply-update …`), la aplica y
/// devuelve true (el proceso debe terminar sin abrir la interfaz).
pub fn apply_update_from_args() -> bool {
    core::update::helper_main(&std::env::args().collect::<Vec<_>>())
}

/// La versión instalada se inicia con Windows por defecto. Se activa una sola vez (marca
/// `autostart-configured`): si luego el usuario lo desactiva desde la bandeja, se respeta.
fn enable_autostart_once(app: &AppHandle, data: &std::path::Path) {
    use tauri_plugin_autostart::ManagerExt as _;
    let marker = data.join("autostart-configured");
    if marker.exists() || !update::is_installed() {
        return;
    }
    match app.autolaunch().enable() {
        Ok(()) => {
            let _ = std::fs::create_dir_all(data);
            let _ = std::fs::write(&marker, b"1");
        }
        Err(e) => eprintln!("[autostart] No se pudo activar el inicio con Windows: {e}"),
    }
}

/// Arranca Klipex: plugins, estado, bandeja, atajos y la primera ventana.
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
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, Some(vec!["--autostart"])))
        .invoke_handler(tauri::generate_handler![ipc_send, ipc_invoke, recording::video_export])
        .register_asynchronous_uri_scheme_protocol("klipex-media", |ctx, request, responder| {
            let app = ctx.app_handle().clone();
            std::thread::spawn(move || responder.respond(recording::media_response(&app, &request)));
        })
        .setup(|app| {
            let data = app.path().app_data_dir()?;
            app.manage(AppState {
                settings: Mutex::new(store::Settings::load(data.join("settings.json"))),
                queue: Mutex::new(store::Queue::load(data.join("queue-cache"))),
                shortcuts_paused: Mutex::new(false),
                pending: Pending::default(),
                video: Mutex::new(recording::VideoState::default()),
                upd: Mutex::new(updater::UpdState::default()),
            });
            // Restos de una actualización anterior y comprobación automática a los 30 s.
            update::cleanup(&update::updates_dir(&data));
            enable_autostart_once(app.handle(), &data);
            let h2 = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                tokio_sleep(30_000).await;
                if updater::should_auto_check(&h2) {
                    updater::check(h2, false).await;
                }
            });
            let handle = app.handle().clone();
            create_tray(&handle)?;
            let failed = apply_shortcuts(&handle);
            if !failed.is_empty() {
                eprintln!("[shortcuts] No se pudieron registrar: {}", failed.join(", "));
            }
            let hidden = std::env::args().any(|a| a == "--hidden");
            // Al iniciar con Windows: directamente la barra, sin splash.
            let autostart = std::env::args().any(|a| a == "--autostart");
            if hidden || autostart {
                create_toolbar(&handle, autostart);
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
