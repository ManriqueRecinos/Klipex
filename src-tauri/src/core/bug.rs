//! Reporte de errores para quien no usa GitHub. Un enlace mailto no lleva adjuntos, así que
//! se guarda una carpeta con el informe y las capturas, se abre el correo ya redactado y,
//! si hay capturas, la carpeta para arrastrarlas al mensaje.

use crate::native;
use serde_json::{json, Value};
use std::path::{Path, PathBuf};

pub const SUPPORT_EMAIL: &str = "manrique.recinos23@gmail.com";
const MAX_MAILTO_BODY: usize = 1800; // los clientes de correo truncan URLs mailto largas

/// Reporte validado.
pub struct Report {
    pub title: String,
    pub description: String,
    pub steps: String,
    pub contact: String,
    pub images: Vec<String>,
    pub include_system_info: bool,
}

/// Texto con límite de longitud; vacío permitido si no es obligatorio.
fn text(v: &Value, max: usize, required: bool) -> Option<String> {
    match v {
        Value::Null if !required => Some(String::new()),
        Value::String(s) if s.chars().count() <= max && (!required || !s.trim().is_empty()) => Some(s.clone()),
        _ => None,
    }
}

/// Comprobación básica de correo (usuario@dominio.tld).
fn is_email(s: &str) -> bool {
    let Some((user, domain)) = s.split_once('@') else { return false };
    !user.is_empty() && !s.chars().any(char::is_whitespace) && domain.contains('.') && !domain.starts_with('.') && !domain.ends_with('.') && !domain.contains('@')
}

/// Reglas: título y descripción obligatorios, correo opcional, ≤ 5 PNG.
pub fn parse(v: &Value) -> Option<Report> {
    let o = v.as_object()?;
    let contact = text(o.get("contact").unwrap_or(&Value::Null), 200, false)?;
    if !contact.is_empty() && !is_email(&contact) {
        return None;
    }
    let images = o.get("images")?.as_array()?;
    if images.len() > 5 || !images.iter().all(|i| native::is_png_data_url(i) && i.as_str().unwrap().len() <= 25 * 1024 * 1024) {
        return None;
    }
    Some(Report {
        title: text(o.get("title")?, 120, true)?,
        description: text(o.get("description")?, 5000, true)?,
        steps: text(o.get("steps").unwrap_or(&Value::Null), 5000, false)?,
        contact,
        images: images.iter().map(|i| i.as_str().unwrap().to_owned()).collect(),
        include_system_info: o.get("includeSystemInfo").and_then(Value::as_bool).unwrap_or(false),
    })
}

/// Versión, sistema y arquitectura para el reporte.
pub fn system_info(version: &str) -> String {
    format!("Klipex {version}\n{} ({})\nTauri {}", std::env::consts::OS, std::env::consts::ARCH, tauri::VERSION)
}

/// Informe completo en Markdown (reporte.md).
pub fn markdown(r: &Report, info: &str) -> String {
    let mut p = vec![format!("# {}", r.title), String::new(), "## Descripción".into(), r.description.clone()];
    if !r.steps.is_empty() {
        p.extend([String::new(), "## Pasos para reproducir".into(), r.steps.clone()]);
    }
    if !r.contact.is_empty() {
        p.extend([String::new(), "## Contacto".into(), r.contact.clone()]);
    }
    if !info.is_empty() {
        p.extend([String::new(), "## Sistema".into(), info.to_owned()]);
    }
    if !r.images.is_empty() {
        p.extend([String::new(), "## Capturas".into()]);
        p.extend((1..=r.images.len()).map(|n| format!("- captura-{n}.png")));
    }
    p.join("\n") + "\n"
}

/// Igual que encodeURIComponent de JavaScript.
pub fn encode(s: &str) -> String {
    s.bytes()
        .map(|b| match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'!' | b'~' | b'*' | b'\'' | b'(' | b')' => (b as char).to_string(),
            _ => format!("%{b:02X}"),
        })
        .collect()
}

/// Dónde se redacta el correo: Gmail u Outlook en el navegador, o la app de correo del sistema.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Client {
    Gmail,
    Outlook,
    Default,
}

impl Client {
    pub fn parse(v: &Value) -> Client {
        match v.as_str() {
            Some("gmail") => Client::Gmail,
            Some("outlook") => Client::Outlook,
            _ => Client::Default,
        }
    }
}

/// Enlace para redactar el correo en el cliente elegido, con asunto y cuerpo ya escritos.
pub fn compose_url(client: Client, r: &Report, info: &str, folder: &Path) -> String {
    let (subject, body) = message(r, info, folder);
    let (to, su, bo) = (encode(SUPPORT_EMAIL), encode(&subject), encode(&body));
    match client {
        Client::Gmail => format!("https://mail.google.com/mail/?view=cm&fs=1&to={to}&su={su}&body={bo}"),
        Client::Outlook => format!("https://outlook.live.com/mail/0/deeplink/compose?to={to}&subject={su}&body={bo}"),
        Client::Default => format!("mailto:{SUPPORT_EMAIL}?subject={su}&body={bo}"),
    }
}

/// Enlace mailto con asunto y cuerpo recortado.
pub fn mailto(r: &Report, info: &str, folder: &Path) -> String {
    compose_url(Client::Default, r, info, folder)
}

/// Asunto y cuerpo del correo (cuerpo recortado: los clientes truncan URLs largas).
fn message(r: &Report, info: &str, folder: &Path) -> (String, String) {
    let mut lines = vec![r.description.clone()];
    if !r.steps.is_empty() {
        lines.extend([String::new(), "Pasos:".into(), r.steps.clone()]);
    }
    if !r.contact.is_empty() {
        lines.extend([String::new(), format!("Contacto: {}", r.contact)]);
    }
    if !info.is_empty() {
        lines.extend([String::new(), info.to_owned()]);
    }
    if !r.images.is_empty() {
        // Un enlace no puede llevar adjuntos: las capturas van copiadas en el portapapeles.
        lines.extend([String::new(), format!("[Capturas adjuntas: {}]", r.images.len())]);
    }
    let mut body = lines.join("\n");
    if body.chars().count() > MAX_MAILTO_BODY {
        let cut: String = body.chars().take(MAX_MAILTO_BODY).collect();
        body = format!("{cut}…\n(Informe completo en {})", folder.join("reporte.md").display());
    }
    let subject: String = format!("[Klipex bug] {}", r.title).chars().take(150).collect();
    (subject, body)
}

/// Escribe el informe y las capturas; devuelve la carpeta y el enlace mailto.
pub fn write(r: &Report, client: Client, reports_dir: &Path, stamp: &str, version: &str) -> Result<(PathBuf, String), String> {
    let folder = reports_dir.join(format!("reporte-{stamp}"));
    std::fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    let info = if r.include_system_info { system_info(version) } else { String::new() };
    std::fs::write(folder.join("reporte.md"), markdown(r, &info)).map_err(|e| e.to_string())?;
    for (i, img) in r.images.iter().enumerate() {
        std::fs::write(folder.join(format!("captura-{}.png", i + 1)), native::decode_png_data_url(img)?).map_err(|e| e.to_string())?;
    }
    let url = compose_url(client, r, &info, &folder);
    Ok((folder, url))
}

/// Rutas de las capturas guardadas en la carpeta del reporte.
pub fn image_paths(r: &Report, folder: &Path) -> Vec<PathBuf> {
    (1..=r.images.len()).map(|n| folder.join(format!("captura-{n}.png"))).collect()
}

/// Respuesta para la vista.
pub fn result(folder: &Path) -> Value {
    json!({ "ok": true, "folder": folder.display().to_string() })
}

#[cfg(test)]
mod tests {
    use super::*;
    const PNG: &str = "data:image/png;base64,iVBORw0KGgoAAAA=";

    fn ok() -> Value {
        json!({ "title": "Falla", "description": "Se cierra", "steps": "", "contact": "persona@example.com", "images": [PNG], "includeSystemInfo": true })
    }

    #[test]
    fn valida_como_electron() {
        assert!(parse(&ok()).is_some());
        let with = |k: &str, v: Value| { let mut o = ok(); o[k] = v; parse(&o) };
        assert!(with("contact", json!("")).is_some());
        assert!(with("contact", json!("no es correo")).is_none());
        assert!(with("title", json!("   ")).is_none());
        assert!(with("images", json!([PNG, PNG, PNG, PNG, PNG, PNG])).is_none());
        assert!(with("images", json!(["data:text/html;base64,AAAA"])).is_none());
        assert!(parse(&Value::Null).is_none());
    }

    #[test]
    fn mailto_codificado_y_acotado() {
        let mut r = parse(&ok()).unwrap();
        r.title = "Título & raro?".into();
        r.description = "x".repeat(5000);
        let url = mailto(&r, "", Path::new("C:/carpeta"));
        assert!(url.starts_with(&format!("mailto:{SUPPORT_EMAIL}?subject=")));
        assert!(url.contains(&encode("Título & raro?")));
        assert!(!url.contains("&raro"));
        assert!(url.split("&body=").nth(1).unwrap().len() < 2200 * 3);
        assert!(markdown(&r, "").contains("captura-1.png"));
    }

    #[test]
    fn escribe_informe_y_capturas() {
        let dir = std::env::temp_dir().join(format!("klipex-bug-{}", std::process::id()));
        let (folder, url) = write(&parse(&ok()).unwrap(), Client::Default, &dir, "2026-01-01T00-00-00", "1.0.0").unwrap();
        assert!(folder.join("reporte.md").exists() && folder.join("captura-1.png").exists());
        assert!(url.starts_with("mailto:"));
        let _ = std::fs::remove_dir_all(dir);
    }
}
