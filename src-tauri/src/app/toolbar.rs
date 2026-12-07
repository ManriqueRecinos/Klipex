//! Barra flotante: posición en el borde derecho del monitor principal y visibilidad.

use crate::prelude::*;
use std::sync::atomic::AtomicU32;

/// Ancho y alto (px lógicos) que pide la vista: la barra completa o contraída en una pestaña.
static WIDTH: AtomicU32 = AtomicU32::new(60);
static HEIGHT: AtomicU32 = AtomicU32::new(400);
/// Margen vertical mínimo con el área de trabajo (la barra va pegada al borde derecho).
const MARGIN: f64 = 8.0;
/// Las peticiones de tamaño llegan en paralelo: se aplican de una en una.
static RESIZING: Mutex<()> = Mutex::new(());

/// Fija el tamaño exacto de la ventana (Windows impone un mínimo a las ventanas sin marco).
fn set_exact_size(win: &WebviewWindow, w: i32, h: i32) {
    let size = PhysicalSize::new(w.max(1) as u32, h.max(1) as u32);
    let _ = win.set_min_size(None::<PhysicalSize<u32>>);
    let _ = win.set_max_size(None::<PhysicalSize<u32>>);
    let _ = win.set_size(size);
    let _ = win.set_min_size(Some(size));
    let _ = win.set_max_size(Some(size));
}

/// Crea la barra flotante (oculta si `show` es false).
pub(crate) fn create_toolbar(app: &AppHandle, show: bool) {
    if app.get_webview_window("toolbar").is_some() {
        if show {
            focus(app, "toolbar");
        }
        return;
    }
    let mut spec = WinSpec::new("toolbar", 60.0, 400.0);
    spec.frameless = true;
    spec.transparent = true;
    spec.on_top = true;
    spec.resizable = false;
    spec.skip_taskbar = true;
    spec.visible = show;
    let Ok(win) = open_window(app, "toolbar", spec, "") else { return };
    place_toolbar(&win);
    // Siempre pegada al borde derecho: al arrastrarla solo se desplaza en vertical.
    let w2 = win.clone();
    win.on_window_event(move |e| {
        if let tauri::WindowEvent::Moved(pos) = e {
            snap_to_edge(&w2, pos.y);
        }
    });
}

/// Tamaño en píxeles físicos del monitor, limitado a su área de trabajo.
fn physical_size(s: f64, wa_h: i32) -> (i32, i32) {
    let w = (WIDTH.load(Ordering::Relaxed) as f64 * s).round() as i32;
    let h = ((HEIGHT.load(Ordering::Relaxed) as f64 * s).round() as i32).min(wa_h - 2 * (MARGIN * s) as i32);
    (w, h)
}

/// Coloca la barra centrada en el borde derecho del área de trabajo del monitor principal.
/// Primero se mueve al monitor (Windows reajusta el tamaño al cambiar de escala) y después
/// se fijan tamaño y posición en píxeles físicos de ese monitor.
fn place_toolbar(win: &WebviewWindow) {
    let Ok(Some(m)) = win.primary_monitor() else { return };
    let wa = m.work_area();
    let s = m.scale_factor();
    let _ = win.set_position(PhysicalPosition::new(wa.position.x + (wa.size.width as i32) / 2, wa.position.y + (wa.size.height as i32) / 2));
    let (w, h) = physical_size(s, wa.size.height as i32);
    set_exact_size(win, w, h);
    let x = wa.position.x + wa.size.width as i32 - w;
    let y = wa.position.y + (wa.size.height as i32 - h) / 2;
    let _ = win.set_position(PhysicalPosition::new(x, y));
}

/// Corrige la posición para que la barra quede pegada al borde derecho de su monitor y dentro
/// del área de trabajo. No hace nada si ya está en su sitio (evita bucles con `Moved`).
fn snap_to_edge(win: &WebviewWindow, y: i32) {
    // Minimizada u oculta, Windows la coloca en (-32000, -32000) y no deja moverla: intentarlo
    // dispara otro `Moved` sin fin y congela toda la app (p. ej. al capturar con el editor de
    // video abierto). En ese estado no se corrige nada.
    if y <= -30000 || win.is_minimized().unwrap_or(false) || !win.is_visible().unwrap_or(true) {
        return;
    }
    let (Ok(size), Ok(Some(m))) = (win.outer_size(), win.current_monitor()) else { return };
    let wa = m.work_area();
    let x = wa.position.x + wa.size.width as i32 - size.width as i32;
    let y = y.clamp(wa.position.y, (wa.position.y + wa.size.height as i32 - size.height as i32).max(wa.position.y));
    // El `Moved` que provoca nuestra propia corrección no vuelve a corregir.
    static SNAPPING: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
    if let Ok(pos) = win.outer_position() {
        if (pos.x != x || pos.y != y) && !SNAPPING.swap(true, Ordering::AcqRel) {
            let _ = win.set_position(PhysicalPosition::new(x, y));
            SNAPPING.store(false, Ordering::Release);
        }
    }
}

/// La vista pide otro tamaño (px lógicos): se redimensiona pegada al borde derecho y manteniendo
/// el centro vertical, así la pestaña no "salta" al desplegar o recoger la barra.
pub(crate) fn resize_toolbar(win: &WebviewWindow, width: u32, height: u32) {
    let _guard = RESIZING.lock().unwrap_or_else(|e| e.into_inner());
    WIDTH.store(width.clamp(16, 96), Ordering::Relaxed);
    HEIGHT.store(height.clamp(24, 800), Ordering::Relaxed);
    let (Ok(pos), Ok(size), Ok(Some(m))) = (win.outer_position(), win.outer_size(), win.current_monitor()) else { return };
    let wa = m.work_area();
    let (w, h) = physical_size(m.scale_factor(), wa.size.height as i32);
    let right = wa.position.x + wa.size.width as i32;
    let _ = pos.x;
    let center = pos.y + size.height as i32 / 2;
    let top = (center - h / 2).clamp(wa.position.y, wa.position.y + wa.size.height as i32 - h);
    set_exact_size(win, w, h);
    let _ = win.set_position(PhysicalPosition::new(right - w, top));
}

/// Muestra la barra (recolocada) o la crea si no existe.
pub(crate) fn show_toolbar(app: &AppHandle) {
    match app.get_webview_window("toolbar") {
        Some(w) => {
            place_toolbar(&w);
            let _ = w.show();
            let _ = w.set_focus();
        }
        None => create_toolbar(app, true),
    }
}

/// Muestra u oculta la barra (clic en la bandeja).
pub(crate) fn toggle_toolbar(app: &AppHandle) {
    match app.get_webview_window("toolbar") {
        Some(w) if w.is_visible().unwrap_or(false) => {
            let _ = w.hide();
        }
        _ => show_toolbar(app),
    }
}

/// Ejecuta `task` con la barra oculta (si el ajuste lo pide) y la restaura después.
pub(crate) async fn while_toolbar_hidden<T: Send + 'static>(app: &AppHandle, settle_ms: u64, task: impl FnOnce() -> T + Send + 'static) -> T {
    let hide_opt = state(app).settings.lock().unwrap().state["captureOptions"]["hideToolbarOnCapture"].as_bool().unwrap_or(true);
    let win = app.get_webview_window("toolbar").filter(|w| w.is_visible().unwrap_or(false));
    // En vez de ocultar la ventana (al mostrarla de nuevo se veía un parpadeo con la barra
    // encogida), la barra se vuelve invisible en su sitio: no sale en la captura y no cambia de tamaño.
    let ghost = matches!((&win, hide_opt), (Some(_), true));
    if ghost {
        send_to(app, "toolbar", "toolbar-ghost", json!([true]));
        tokio_sleep(settle_ms).await;
    }
    // La captura (xcap, codificación PNG/JPEG) es trabajo de CPU: se ejecuta fuera del
    // runtime async para no bloquear el resto de tareas, como el atajo o la ventana del editor.
    let out = tauri::async_runtime::spawn_blocking(task).await.expect("la tarea de captura no debe fallar");
    if ghost {
        send_to(app, "toolbar", "toolbar-ghost", json!([false]));
    }
    out
}
