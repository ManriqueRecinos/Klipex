//! Estado compartido de la app (ajustes, cola, grabación, actualización).

use crate::prelude::*;

/// Mensajes en espera para vistas que aún no han cargado (se recogen con `__pull`).
#[derive(Default)]
pub(crate) struct Pending(pub Mutex<HashMap<String, Vec<(String, Value)>>>);

/// Estado global gestionado por Tauri (`app.state`).
pub(crate) struct AppState {
    pub settings: Mutex<store::Settings>,
    pub queue: Mutex<store::Queue>,
    pub shortcuts_paused: Mutex<bool>,
    pub pending: Pending,
    pub video: Mutex<recording::VideoState>,
    pub upd: Mutex<updater::UpdState>,
}

/// Acceso corto al estado global.
pub(crate) fn state(app: &AppHandle) -> tauri::State<'_, AppState> {
    app.state::<AppState>()
}
