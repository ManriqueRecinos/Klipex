//! Actualizador de la versión Tauri. Misma cadena de confianza que el de Electron
//! (src/main/services/update): GitHub Release → manifiesto firmado con Ed25519 (misma clave
//! pública embebida, misma clave privada en el secreto UPDATE_SIGNING_KEY) → tamaño y SHA-256
//! del instalador → re-hash justo antes de ejecutar. Cualquier fallo detiene la actualización.
//!
//! Usa sus propios assets para no mezclarse con el instalador de Electron publicado en la
//! misma release: `latest-tauri.json`, `latest-tauri.json.sig` y `Klipex-Tauri-Setup.exe`.

use base64::{engine::general_purpose::STANDARD as B64, Engine};
use ed25519_dalek::{Signature, Verifier, VerifyingKey};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

pub const OWNER: &str = "ManriqueRecinos";
pub const REPO: &str = "Klipex";
pub const MANIFEST: &str = "latest-tauri.json";
pub const SIGNATURE: &str = "latest-tauri.json.sig";
pub const INSTALLER: &str = "Klipex-Tauri-Setup.exe";
const PUBLIC_KEY_PEM: &str = "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEANR7HkFCwjOFIk2mRpbM/4dx2M9lwxstM2w4EmwCbiSo=\n-----END PUBLIC KEY-----\n";
const MAX_METADATA: u64 = 1024 * 1024;
const MAX_INSTALLER: u64 = 150 * 1024 * 1024;
const MAX_NOTES: usize = 4000;
pub const AUTO_CHECK_INTERVAL_SECS: u64 = 12 * 60 * 60;

pub fn parse_semver(s: &str) -> Option<(u64, u64, u64)> {
    let mut it = s.split('.');
    let v = (it.next()?.parse().ok()?, it.next()?.parse().ok()?, it.next()?.parse().ok()?);
    if it.next().is_some() || s.starts_with('v') { None } else { Some(v) }
}

pub fn is_newer(remote: &str, current: &str) -> bool {
    matches!((parse_semver(remote), parse_semver(current)), (Some(a), Some(b)) if a > b)
}

/// Clave Ed25519 desde un PEM SPKI (los últimos 32 bytes del DER).
fn public_key(pem: &str) -> Result<VerifyingKey, String> {
    let body: String = pem.lines().filter(|l| !l.starts_with("-----")).collect();
    let der = B64.decode(body).map_err(|e| e.to_string())?;
    if der.len() != 44 { return Err("Clave pública con formato inesperado".into()) }
    let bytes: [u8; 32] = der[12..].try_into().map_err(|_| "Clave pública inválida")?;
    VerifyingKey::from_bytes(&bytes).map_err(|e| e.to_string())
}

#[derive(Clone, Debug, PartialEq)]
pub struct Manifest {
    pub version: String,
    pub minimum_version: Option<String>,
    pub size: u64,
    pub sha256: String,
}

/// Verifica la firma y el esquema del manifiesto (equivale a ManifestVerifier).
pub fn verify_manifest(bytes: &[u8], signature: &str, pem: Option<&str>) -> Result<Manifest, String> {
    let key = public_key(pem.unwrap_or(PUBLIC_KEY_PEM))?;
    let sig = signature.trim();
    if sig.len() != 88 || !sig.ends_with("==") { return Err("Firma del manifiesto con formato inválido.".into()) }
    let raw = B64.decode(sig).map_err(|_| "Firma del manifiesto con formato inválido.")?;
    let sig = Signature::from_slice(&raw).map_err(|_| "Firma del manifiesto con formato inválido.")?;
    key.verify(bytes, &sig).map_err(|_| "La firma del manifiesto de actualización NO es válida.")?;
    let m: Value = serde_json::from_slice(bytes).map_err(|_| "Manifiesto inválido: no es JSON")?;
    let fail = |what: &str| format!("Manifiesto inválido: {what}");
    if m["schema"] != json!(1) { return Err(fail("esquema no soportado")) }
    let version = m["version"].as_str().filter(|v| parse_semver(v).is_some()).ok_or_else(|| fail("versión"))?;
    let minimum = match &m["minimumVersion"] {
        Value::Null => None,
        Value::String(s) if parse_semver(s).is_some() => Some(s.clone()),
        _ => return Err(fail("versión mínima")),
    };
    let inst = &m["installer"];
    if inst["name"] != json!(INSTALLER) { return Err(fail("instalador")) }
    let size = inst["size"].as_u64().filter(|s| *s > 0 && *s <= MAX_INSTALLER).ok_or_else(|| fail("tamaño"))?;
    let sha = inst["sha256"].as_str().filter(|s| s.len() == 64 && s.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))).ok_or_else(|| fail("sha256"))?;
    Ok(Manifest { version: version.into(), minimum_version: minimum, size, sha256: sha.into() })
}

/// Solo assets de releases del repositorio oficial.
pub fn is_release_asset(url: &str) -> bool {
    url.starts_with(&format!("https://github.com/{OWNER}/{REPO}/releases/download/")) && !url.contains("..")
}

fn agent() -> ureq::Agent {
    ureq::Agent::config_builder()
        .timeout_global(Some(std::time::Duration::from_secs(60 * 10)))
        .max_redirects(5)
        .https_only(true)
        .build()
        .into()
}

fn get_bytes(url: &str, limit: u64, accept: &str, version: &str) -> Result<Vec<u8>, String> {
    let mut res = agent()
        .get(url)
        .header("User-Agent", &format!("Klipex/{version}"))
        .header("Accept", accept)
        .call()
        .map_err(|e| format!("Error de red: {e}"))?;
    res.body_mut().with_config().limit(limit).read_to_vec().map_err(|e| e.to_string())
}

#[derive(Clone, Debug)]
pub struct Release {
    pub version: String,
    pub notes: String,
    pub html_url: String,
    pub installer_url: Option<String>,
    pub manifest: Option<Manifest>,
}

/// Consulta la última release. `Ok(None)` si no hay versión más nueva.
/// Versión de una etiqueta de release Tauri: "tauri-v1.2.3" → "1.2.3".
pub fn tag_version(tag: &str) -> Option<&str> {
    tag.strip_prefix("tauri-v").filter(|v| parse_semver(v).is_some())
}

/// Release Tauri publicada (no borrador ni prerelease) con la versión más alta.
pub fn pick_tauri_release(list: &Value) -> Option<Value> {
    list.as_array()?
        .iter()
        .filter(|r| r["draft"] != json!(true) && r["prerelease"] != json!(true))
        .filter_map(|r| tag_version(r["tag_name"].as_str()?).and_then(parse_semver).map(|v| (v, r)))
        .max_by_key(|(v, _)| *v)
        .map(|(_, r)| r.clone())
}

pub fn fetch_latest(current: &str) -> Result<Option<Release>, String> {
    // La release "latest" del repositorio es la de Electron: aquí se busca la Tauri más reciente.
    let api = format!("https://api.github.com/repos/{OWNER}/{REPO}/releases?per_page=30");
    let raw = get_bytes(&api, MAX_METADATA * 4, "application/vnd.github+json", current)?;
    let list: Value = serde_json::from_slice(&raw).map_err(|e| e.to_string())?;
    let Some(rel) = pick_tauri_release(&list) else { return Ok(None) };
    let tag = rel["tag_name"].as_str().unwrap_or_default();
    let Some(remote) = tag_version(tag) else { return Ok(None) };
    if !is_newer(remote, current) { return Ok(None) }
    let asset = |name: &str| {
        rel["assets"].as_array().and_then(|list| {
            list.iter()
                .find(|a| a["name"] == json!(name))
                .and_then(|a| a["browser_download_url"].as_str())
                .filter(|u| is_release_asset(u))
                .map(str::to_owned)
        })
    };
    let notes: String = rel["body"].as_str().unwrap_or_default().trim().chars().take(MAX_NOTES).collect();
    let html = rel["html_url"].as_str().filter(|u| u.starts_with(&format!("https://github.com/{OWNER}/{REPO}/releases/"))).map(str::to_owned)
        .unwrap_or_else(|| format!("https://github.com/{OWNER}/{REPO}/releases/latest"));
    let mut out = Release { version: remote.into(), notes, html_url: html, installer_url: asset(INSTALLER), manifest: None };
    if let (Some(_), Some(m_url), Some(s_url)) = (&out.installer_url, asset(MANIFEST), asset(SIGNATURE)) {
        let verified = get_bytes(&m_url, 64 * 1024, "application/octet-stream", current).and_then(|m| {
            let sig = get_bytes(&s_url, 1024, "application/octet-stream", current)?;
            verify_manifest(&m, &String::from_utf8_lossy(&sig), None)
        });
        match verified {
            Ok(m) if m.version == remote => out.manifest = Some(m),
            Ok(_) => eprintln!("[update] Manifiesto rechazado: la versión no coincide con la release."),
            Err(e) => eprintln!("[update] Manifiesto rechazado: {e}"),
        }
    }
    Ok(Some(out))
}

pub fn sha256_file(path: &Path) -> Result<String, String> {
    let mut f = std::fs::File::open(path).map_err(|e| e.to_string())?;
    let mut h = Sha256::new();
    let mut buf = vec![0u8; 1 << 16];
    loop {
        let n = f.read(&mut buf).map_err(|e| e.to_string())?;
        if n == 0 { break }
        h.update(&buf[..n]);
    }
    Ok(hex(&h.finalize()))
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

/// Descarga a `dest` comprobando tamaño máximo, con progreso y cancelación.
pub fn download(url: &str, dest: &Path, expected: u64, version: &str, cancel: Arc<AtomicBool>, mut progress: impl FnMut(u64, u64)) -> Result<(u64, String), String> {
    if !is_release_asset(url) { return Err("URL de descarga no autorizada".into()) }
    let res = agent().get(url).header("User-Agent", &format!("Klipex/{version}")).call().map_err(|e| format!("Error de red: {e}"))?;
    let mut reader = res.into_body().into_reader();
    let mut file = std::fs::OpenOptions::new().write(true).create_new(true).open(dest).map_err(|e| e.to_string())?;
    let mut h = Sha256::new();
    let mut total = 0u64;
    let mut buf = vec![0u8; 1 << 16];
    let mut last = std::time::Instant::now();
    loop {
        if cancel.load(Ordering::Relaxed) { return Err("cancelled".into()) }
        let n = reader.read(&mut buf).map_err(|e| e.to_string())?;
        if n == 0 { break }
        total += n as u64;
        if total > expected { return Err("El instalador es más grande que lo declarado en el manifiesto firmado.".into()) }
        h.update(&buf[..n]);
        file.write_all(&buf[..n]).map_err(|e| e.to_string())?;
        if last.elapsed().as_millis() > 150 {
            progress(total, expected);
            last = std::time::Instant::now();
        }
    }
    file.sync_all().map_err(|e| e.to_string())?;
    progress(total, expected);
    Ok((total, hex(&h.finalize())))
}

/// Script que espera a que Klipex se cierre, ejecuta el instalador NSIS en silencio y vuelve a abrir Klipex.
pub fn relaunch_script(pid: u32, installer: &Path, exe: &Path) -> String {
    let q = |p: &Path| format!("'{}'", p.to_string_lossy().replace('\'', "''"));
    [
        "$ErrorActionPreference = 'SilentlyContinue'".to_owned(),
        format!("Wait-Process -Id {pid} -Timeout 60"),
        format!("$p = Start-Process -FilePath {} -ArgumentList '/S' -PassThru -Wait", q(installer)),
        format!("Start-Process -FilePath {}", q(exe)),
        format!("Remove-Item -LiteralPath {} -Force", q(installer)),
        String::new(),
    ]
    .join("\r\n")
}

#[cfg(not(windows))]
pub fn launch_script(_script: &Path) -> Result<(), String> {
    Err("La instalación automática solo está disponible en Windows.".into())
}

/// Instalación NSIS de Windows (no la versión portable): el desinstalador está junto al exe.
pub fn is_installed() -> bool {
    cfg!(windows)
        && std::env::current_exe().ok().and_then(|p| p.parent().map(|d| d.join("uninstall.exe").exists())).unwrap_or(false)
}

#[cfg(windows)]
pub fn launch_script(script: &Path) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    const DETACHED: u32 = 0x0000_0008 | 0x0800_0000; // DETACHED_PROCESS | CREATE_NO_WINDOW
    std::process::Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-File"])
        .arg(script)
        .creation_flags(DETACHED)
        .spawn()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

/// Borra instaladores y scripts sobrantes.
pub fn cleanup(dir: &Path) {
    if let Ok(entries) = std::fs::read_dir(dir) {
        for e in entries.flatten() {
            let name = e.file_name().to_string_lossy().to_string();
            if name.starts_with("Klipex-Tauri-Setup-") || name == "relaunch.ps1" {
                let _ = std::fs::remove_file(e.path());
            }
        }
    }
}

pub fn updates_dir(data: &Path) -> PathBuf {
    data.join("updates")
}

#[cfg(test)]
mod tests {
    use super::*;
    use ed25519_dalek::{Signer, SigningKey};

    fn keypair() -> (SigningKey, String) {
        let sk = SigningKey::from_bytes(&[7u8; 32]);
        let mut der = vec![0x30, 0x2a, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x03, 0x21, 0x00];
        der.extend_from_slice(sk.verifying_key().as_bytes());
        (sk, format!("-----BEGIN PUBLIC KEY-----\n{}\n-----END PUBLIC KEY-----\n", B64.encode(der)))
    }

    fn manifest(extra: Value) -> Vec<u8> {
        let mut m = json!({ "schema": 1, "version": "1.0.1", "minimumVersion": null,
            "installer": { "name": INSTALLER, "size": 10, "sha256": "a".repeat(64) } });
        for (k, v) in extra.as_object().unwrap() { m[k] = v.clone(); }
        serde_json::to_vec(&m).unwrap()
    }

    #[test]
    fn la_clave_embebida_es_valida() {
        assert!(public_key(PUBLIC_KEY_PEM).is_ok());
    }

    #[test]
    fn firma_valida_y_manipulaciones() {
        let (sk, pem) = keypair();
        let m = manifest(json!({}));
        let sig = B64.encode(sk.sign(&m).to_bytes());
        assert_eq!(verify_manifest(&m, &sig, Some(&pem)).unwrap().version, "1.0.1");
        let mut evil = m.clone();
        evil[5] ^= 1;
        assert!(verify_manifest(&evil, &sig, Some(&pem)).unwrap_err().contains("NO es válida"));
        assert!(verify_manifest(&m, "abc", Some(&pem)).is_err());
        let bad = manifest(json!({ "installer": { "name": "Klipex-Setup.exe", "size": 10, "sha256": "a".repeat(64) } }));
        let sig2 = B64.encode(sk.sign(&bad).to_bytes());
        assert!(verify_manifest(&bad, &sig2, Some(&pem)).unwrap_err().contains("instalador"));
        // Firmado con la clave de producción no lo acepta una clave distinta.
        assert!(verify_manifest(&m, &sig, None).is_err());
    }

    #[test]
    fn elige_la_release_tauri_mas_nueva() {
        let list = json!([
            { "tag_name": "v1.0.5", "draft": false, "prerelease": false },
            { "tag_name": "tauri-v1.0.1", "draft": false, "prerelease": false },
            { "tag_name": "tauri-v1.2.0", "draft": true, "prerelease": false },
            { "tag_name": "tauri-v1.1.0", "draft": false, "prerelease": false }
        ]);
        assert_eq!(pick_tauri_release(&list).unwrap()["tag_name"], "tauri-v1.1.0");
        assert_eq!(tag_version("v1.0.0"), None);
        assert!(pick_tauri_release(&json!([])).is_none());
    }

    #[test]
    fn versiones_y_urls() {
        assert!(is_newer("1.0.1", "1.0.0"));
        assert!(!is_newer("1.0.0", "1.0.0"));
        assert!(!is_newer("0.9.9", "1.0.0"));
        assert!(!is_newer("v1.2.0", "1.0.0"));
        assert!(is_release_asset("https://github.com/ManriqueRecinos/Klipex/releases/download/v1.0.1/Klipex-Tauri-Setup.exe"));
        assert!(!is_release_asset("https://github.com/otro/Klipex/releases/download/v1/x.exe"));
        assert!(!is_release_asset("http://github.com/ManriqueRecinos/Klipex/releases/download/v1/x.exe"));
    }

    #[test]
    fn script_de_relanzamiento() {
        let s = relaunch_script(42, Path::new("C:\\u\\it's\\setup.exe"), Path::new("C:\\K\\klipex.exe"));
        assert!(s.contains("Wait-Process -Id 42"));
        assert!(s.contains("'C:\\u\\it''s\\setup.exe' -ArgumentList '/S'"));
        assert!(s.contains("Start-Process -FilePath 'C:\\K\\klipex.exe'"));
    }
}
