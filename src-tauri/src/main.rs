// Sin consola en release.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // Modo ayudante de actualización: sustituye/instala y reabre Klipex, sin interfaz.
    if klipex_lib::apply_update_from_args() {
        return;
    }
    klipex_lib::run()
}
