//! Ventanas: creación con el puente inyectado, foco, cierre y mensajes a las vistas.

use crate::prelude::*;

const BRIDGE: &str = include_str!("../../bridge.js");

/// Descripción de una ventana: vista, tamaño y estilo.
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
    // Ventana nueva: descarta mensajes pendientes de una ventana anterior con la misma etiqueta
    // (si no, al reabrir el editor llegaba primero una imagen vieja).
    state(app).pending.0.lock().unwrap().remove(label);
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
    if spec.transparent {
        // Fondo de ventana totalmente transparente: sin recuadro negro al redimensionar.
        b = b.background_color(tauri::window::Color(0, 0, 0, 0));
    }
    if !spec.resizable {
        b = b.min_inner_size(spec.width, spec.height).max_inner_size(spec.width, spec.height);
    }
    if cfg!(debug_assertions) {
        b = b.devtools(true);
    }
    b.build()
}

/// Abre la ventana principal de Klipex (la de inicio), o la enfoca si ya está abierta.
pub(crate) fn open_home(app: &AppHandle) {
    if focus(app, "splash") {
        return;
    }
    let mut spec = WinSpec::new("splash", 380.0, 260.0);
    spec.frameless = true;
    spec.resizable = false;
    if let Ok(w) = open_window(app, "splash", spec, "") {
        let _ = w.center();
    }
}

/// Fija la ventana en (x, y): si el sistema la mueve (p. ej. con Alt + flechas del menú
/// de ventana), vuelve a colocarla. Sirve para las pantallas de selección de recorte y video.
pub(crate) fn lock_position(win: &WebviewWindow, x: i32, y: i32) {
    let w2 = win.clone();
    win.on_window_event(move |e| {
        if let tauri::WindowEvent::Moved(pos) = e {
            if pos.x != x || pos.y != y {
                let _ = w2.set_position(PhysicalPosition::new(x, y));
            }
        }
    });
}

/// Muestra y enfoca la ventana `label`; false si no existe.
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

/// Cierra la ventana `label` si existe.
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

/// Envía un evento a todas las ventanas.
pub(crate) fn broadcast(app: &AppHandle, channel: &str, args: Value) {
    for label in app.webview_windows().keys() {
        let _ = app.emit_to(tauri::EventTarget::webview_window(label), channel, args.clone());
    }
}

/// Entrega a la vista los mensajes que le llegaron antes de cargar.
pub(crate) fn pull(app: &AppHandle, label: &str, channel: &str) -> Value {
    let st = state(app);
    let mut map = st.pending.0.lock().unwrap();
    let Some(list) = map.get_mut(label) else { return json!([]) };
    let (take, keep): (Vec<_>, Vec<_>) = list.drain(..).partition(|(c, _)| c == channel);
    *list = keep;
    Value::Array(take.into_iter().map(|(_, v)| v).collect())
}
