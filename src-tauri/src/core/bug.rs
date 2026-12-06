//! Reporte de errores para quien no usa GitHub: se abre el correo ya redactado (Gmail,
//! Outlook o la app de correo del sistema) y quien reporta adjunta allí lo que quiera.

use serde_json::{json, Value};

pub const SUPPORT_EMAIL: &str = "manrique.recinos23@gmail.com";
const MAX_MAILTO_BODY: usize = 1800; // los clientes de correo truncan URLs largas

/// Reporte validado.
pub struct Report {
    pub title: String,
    pub description: String,
    pub steps: String,
    pub contact: String,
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

/// Reglas: título y descripción obligatorios, correo opcional.
pub fn parse(v: &Value) -> Option<Report> {
    let o = v.as_object()?;
    let contact = text(o.get("contact").unwrap_or(&Value::Null), 200, false)?;
    if !contact.is_empty() && !is_email(&contact) {
        return None;
    }
    Some(Report {
        title: text(o.get("title")?, 120, true)?,
        description: text(o.get("description")?, 5000, true)?,
        steps: text(o.get("steps").unwrap_or(&Value::Null), 5000, false)?,
        contact,
        include_system_info: o.get("includeSystemInfo").and_then(Value::as_bool).unwrap_or(false),
    })
}

/// Versión, sistema y arquitectura para el reporte.
pub fn system_info(version: &str) -> String {
    format!("Klipex {version}\n{} ({})\nTauri {}", std::env::consts::OS, std::env::consts::ARCH, tauri::VERSION)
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
pub fn compose_url(client: Client, r: &Report, version: &str) -> String {
    let info = if r.include_system_info { system_info(version) } else { String::new() };
    let (subject, body) = message(r, &info);
    let (to, su, bo) = (encode(SUPPORT_EMAIL), encode(&subject), encode(&body));
    match client {
        Client::Gmail => format!("https://mail.google.com/mail/?view=cm&fs=1&to={to}&su={su}&body={bo}"),
        Client::Outlook => format!("https://outlook.live.com/mail/0/deeplink/compose?to={to}&subject={su}&body={bo}"),
        Client::Default => format!("mailto:{SUPPORT_EMAIL}?subject={su}&body={bo}"),
    }
}

/// Asunto y cuerpo del correo (cuerpo recortado: los clientes truncan URLs largas).
fn message(r: &Report, info: &str) -> (String, String) {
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
    let mut body = lines.join("\n");
    if body.chars().count() > MAX_MAILTO_BODY {
        let cut: String = body.chars().take(MAX_MAILTO_BODY).collect();
        body = format!("{cut}…");
    }
    let subject: String = format!("[Klipex bug] {}", r.title).chars().take(150).collect();
    (subject, body)
}

/// Respuesta para la vista.
pub fn result() -> Value {
    json!({ "ok": true })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ok() -> Value {
        json!({ "title": "Falla", "description": "Se cierra", "steps": "", "contact": "persona@example.com", "includeSystemInfo": true })
    }

    #[test]
    fn valida_campos() {
        assert!(parse(&ok()).is_some());
        let with = |k: &str, v: Value| { let mut o = ok(); o[k] = v; parse(&o) };
        assert!(with("contact", json!("")).is_some());
        assert!(with("contact", json!("no es correo")).is_none());
        assert!(with("title", json!("   ")).is_none());
        assert!(parse(&Value::Null).is_none());
    }

    #[test]
    fn enlaces_codificados_y_acotados() {
        let mut r = parse(&ok()).unwrap();
        r.title = "Título & raro?".into();
        r.description = "x".repeat(5000);
        let url = compose_url(Client::Default, &r, "1.0.0");
        assert!(url.starts_with(&format!("mailto:{SUPPORT_EMAIL}?subject=")));
        assert!(url.contains(&encode("Título & raro?")));
        assert!(!url.contains("&raro"));
        assert!(url.split("&body=").nth(1).unwrap().len() < 2200 * 3);
        assert!(compose_url(Client::Gmail, &r, "1.0.0").starts_with("https://mail.google.com/"));
        assert!(compose_url(Client::Outlook, &r, "1.0.0").starts_with("https://outlook.live.com/"));
    }
}
