//! Textos traducidos del proceso principal (bandeja, diálogos) y avisos nativos.

use crate::prelude::*;

const TRAY_I18N: &str = include_str!("../../gen/tray-i18n.json");

/// Texto traducido del catálogo de la bandeja; `{shortcut}` se sustituye por el atajo.
pub(crate) fn tray_text(lang: &str, key: &str, shortcut: Option<&str>) -> String {
    let all: Value = serde_json::from_str(TRAY_I18N).unwrap_or_default();
    let raw = all[lang][key].as_str().or_else(|| all["es"][key].as_str()).unwrap_or(key);
    match shortcut {
        Some(s) => raw.replace("{shortcut}", &s.replace("CommandOrControl", "Ctrl")),
        None => raw.to_owned(),
    }
}


/// Texto traducido en el idioma elegido en los ajustes.
pub(crate) fn i18n(app: &AppHandle, key: &str) -> String {
    let lang = state(app).settings.lock().unwrap().state["language"].as_str().unwrap_or("es").to_owned();
    tray_text(&lang, key, None)
}

/// Aviso nativo con título Klipex (no bloquea).
pub(crate) fn message(app: &AppHandle, text: String) {
    app.dialog().message(text).title("Klipex").show(|_| {});
}
