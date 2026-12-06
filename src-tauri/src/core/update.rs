//! Actualizador de Klipex: GitHub Release → manifiesto firmado con Ed25519 (clave pública
//! embebida; la privada solo existe en el secreto UPDATE_SIGNING_KEY) → tamaño y SHA-256 de lo
//! descargado → re-hash justo antes de usarlo. Cualquier fallo detiene la actualización.
//!
//! Qué se descarga, de menor a mayor:
//!  1. Delta: parche bsdiff de klipex.exe de la versión anterior a la nueva (pocos KB/MB). Solo
//!     si el exe en ejecución es exactamente el de la versión base (mismo SHA-256 firmado).
//!  2. Instalación NSIS: el instalador completo, ejecutado en silencio.
//!  3. Portable: el exe nuevo, que sustituye al actual.
//!
//! En los tres casos un script espera a que Klipex se cierre, coloca la versión nueva y la abre.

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
pub const MANIFEST: &str = "latest.json";
pub const SIGNATURE: &str = "latest.json.sig";
pub const INSTALLER: &str = "Klipex-Setup.exe";
pub const PORTABLE: &str = "Klipex-Portable.exe";
const PUBLIC_KEY_PEM: &str = "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEANR7HkFCwjOFIk2mRpbM/4dx2M9lwxstM2w4EmwCbiSo=\n-----END PUBLIC KEY-----\n";
const MAX_METADATA: u64 = 1024 * 1024;
const MAX_FILE: u64 = 150 * 1024 * 1024;
const MAX_NOTES: usize = 4000;
pub const AUTO_CHECK_INTERVAL_SECS: u64 = 12 * 60 * 60;

/// "X.Y.Z" → tupla (sin prefijo v).
pub fn parse_semver(s: &str) -> Option<(u64, u64, u64)> {
    let mut it = s.split('.');
    let v = (it.next()?.parse().ok()?, it.next()?.parse().ok()?, it.next()?.parse().ok()?);
    if it.next().is_some() || s.starts_with('v') { None } else { Some(v) }
}

/// True si `remote` es mayor que `current`.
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

/// Archivo de la release descrito en el manifiesto firmado.
#[derive(Clone, Debug, PartialEq)]
pub struct FileRef {
    pub name: String,
    pub size: u64,
    pub sha256: String,
}

/// Parche bsdiff de klipex.exe: aplicado sobre el exe de `from` (con SHA-256 `from_sha256`)
/// produce exactamente el exe portable de esta versión.
#[derive(Clone, Debug, PartialEq)]
pub struct Delta {
    pub from: String,
    pub from_sha256: String,
    pub file: FileRef,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Manifest {
    pub version: String,
    pub minimum_version: Option<String>,
    pub installer: FileRef,
    pub portable: FileRef,
    pub delta: Option<Delta>,
}

/// Nombre del parche entre dos versiones.
pub fn delta_name(from: &str, to: &str) -> String {
    format!("Klipex-{from}-to-{to}.delta")
}

/// SHA-256 en hexadecimal minúsculas.
fn is_sha(s: &str) -> bool {
    s.len() == 64 && s.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}

/// Archivo del manifiesto con nombre, tamaño y hash válidos.
fn file_ref(v: &Value, name: &str) -> Option<FileRef> {
    if v["name"] != json!(name) { return None }
    let size = v["size"].as_u64().filter(|s| *s > 0 && *s <= MAX_FILE)?;
    let sha = v["sha256"].as_str().filter(|s| is_sha(s))?;
    Some(FileRef { name: name.into(), size, sha256: sha.into() })
}

/// Verifica la firma y el esquema del manifiesto.
pub fn verify_manifest(bytes: &[u8], signature: &str, pem: Option<&str>) -> Result<Manifest, String> {
    let key = public_key(pem.unwrap_or(PUBLIC_KEY_PEM))?;
    let sig = signature.trim();
    if sig.len() != 88 || !sig.ends_with("==") { return Err("Firma del manifiesto con formato inválido.".into()) }
    let raw = B64.decode(sig).map_err(|_| "Firma del manifiesto con formato inválido.")?;
    let sig = Signature::from_slice(&raw).map_err(|_| "Firma del manifiesto con formato inválido.")?;
    key.verify(bytes, &sig).map_err(|_| "La firma del manifiesto de actualización NO es válida.")?;
    let m: Value = serde_json::from_slice(bytes).map_err(|_| "Manifiesto inválido: no es JSON")?;
    let fail = |what: &str| format!("Manifiesto inválido: {what}");
    if m["schema"] != json!(2) { return Err(fail("esquema no soportado")) }
    let version = m["version"].as_str().filter(|v| parse_semver(v).is_some()).ok_or_else(|| fail("versión"))?;
    let minimum = match &m["minimumVersion"] {
        Value::Null => None,
        Value::String(s) if parse_semver(s).is_some() => Some(s.clone()),
        _ => return Err(fail("versión mínima")),
    };
    let installer = file_ref(&m["installer"], INSTALLER).ok_or_else(|| fail("instalador"))?;
    let portable = file_ref(&m["portable"], PORTABLE).ok_or_else(|| fail("portable"))?;
    let delta = match &m["delta"] {
        Value::Null => None,
        d => {
            let from = d["from"].as_str().filter(|f| parse_semver(f).is_some() && is_newer(version, f)).ok_or_else(|| fail("delta"))?;
            let from_sha = d["fromSha256"].as_str().filter(|s| is_sha(s)).ok_or_else(|| fail("delta"))?;
            let file = file_ref(d, &delta_name(from, version)).ok_or_else(|| fail("delta"))?;
            Some(Delta { from: from.into(), from_sha256: from_sha.into(), file })
        }
    };
    Ok(Manifest { version: version.into(), minimum_version: minimum, installer, portable, delta })
}

/// Solo assets de releases del repositorio oficial.
pub fn is_release_asset(url: &str) -> bool {
    url.starts_with(&format!("https://github.com/{OWNER}/{REPO}/releases/download/")) && !url.contains("..")
}

/// Cliente HTTPS con límite de tiempo y redirecciones.
fn agent() -> ureq::Agent {
    ureq::Agent::config_builder()
        .timeout_global(Some(std::time::Duration::from_secs(60 * 10)))
        .max_redirects(5)
        .https_only(true)
        .build()
        .into()
}

/// GET con tamaño máximo.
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
    /// Assets oficiales de la release: nombre → URL de descarga.
    pub assets: Vec<(String, String)>,
    pub manifest: Option<Manifest>,
}

impl Release {
    pub fn asset(&self, name: &str) -> Option<&str> {
        self.assets.iter().find(|(n, _)| n == name).map(|(_, u)| u.as_str())
    }
}

/// Versión de una etiqueta de release: "v1.2.3" → "1.2.3".
pub fn tag_version(tag: &str) -> Option<&str> {
    tag.strip_prefix('v').filter(|v| parse_semver(v).is_some())
}

/// Consulta la última release publicada. `Ok(None)` si no hay versión más nueva.
pub fn fetch_latest(current: &str) -> Result<Option<Release>, String> {
    let api = format!("https://api.github.com/repos/{OWNER}/{REPO}/releases/latest");
    let raw = match get_bytes(&api, MAX_METADATA, "application/vnd.github+json", current) {
        Err(e) if e.contains("404") => return Ok(None), // todavía no hay releases
        r => r?,
    };
    let rel: Value = serde_json::from_slice(&raw).map_err(|e| e.to_string())?;
    let Some(remote) = rel["tag_name"].as_str().and_then(tag_version) else { return Ok(None) };
    if !is_newer(remote, current) { return Ok(None) }
    let assets = rel["assets"]
        .as_array()
        .map(|list| {
            list.iter()
                .filter_map(|a| Some((a["name"].as_str()?.to_owned(), a["browser_download_url"].as_str().filter(|u| is_release_asset(u))?.to_owned())))
                .collect()
        })
        .unwrap_or_default();
    let notes: String = rel["body"].as_str().unwrap_or_default().trim().chars().take(MAX_NOTES).collect();
    let html = rel["html_url"].as_str().filter(|u| u.starts_with(&format!("https://github.com/{OWNER}/{REPO}/releases/"))).map(str::to_owned)
        .unwrap_or_else(|| format!("https://github.com/{OWNER}/{REPO}/releases/latest"));
    let mut out = Release { version: remote.into(), notes, html_url: html, assets, manifest: None };
    if let (Some(m_url), Some(s_url)) = (out.asset(MANIFEST).map(str::to_owned), out.asset(SIGNATURE).map(str::to_owned)) {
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

/// Cómo se va a actualizar esta copia de Klipex.
#[derive(Clone, Debug, PartialEq)]
pub enum Plan {
    /// Parche sobre el exe actual; `target` describe el exe resultante.
    Delta { url: String, file: FileRef, target: FileRef },
    /// Instalador NSIS completo, en silencio.
    Installer { url: String, file: FileRef },
    /// Exe portable completo.
    Exe { url: String, file: FileRef },
}

impl Plan {
    pub fn download(&self) -> (&str, &FileRef) {
        match self {
            Plan::Delta { url, file, .. } | Plan::Installer { url, file } | Plan::Exe { url, file } => (url, file),
        }
    }
}

/// Elige la descarga más pequeña posible. `exe_sha`: SHA-256 del exe en ejecución.
pub fn plan(rel: &Release, exe_sha: Option<&str>, installed: bool) -> Option<Plan> {
    let m = rel.manifest.as_ref()?;
    if let (Some(d), Some(sha)) = (&m.delta, exe_sha) {
        if d.from_sha256 == sha {
            if let Some(url) = rel.asset(&d.file.name) {
                return Some(Plan::Delta { url: url.into(), file: d.file.clone(), target: m.portable.clone() });
            }
        }
    }
    let full = if installed { &m.installer } else { &m.portable };
    let url = rel.asset(&full.name)?.to_owned();
    Some(if installed { Plan::Installer { url, file: full.clone() } } else { Plan::Exe { url, file: full.clone() } })
}

/// Tauri escribe el tipo de paquete dentro del exe (`__TAURI_BUNDLE_TYPE_VAR_` + UNK/NSS/…):
/// el exe instalado con NSIS solo se diferencia del portable en esos 3 bytes. El binario
/// contiene además literales con el mismo prefijo, así que se prueba cada aparición.
const BUNDLE_MARK: &[u8] = b"__TAURI_BUNDLE_TYPE_VAR_";

/// Posiciones de los 3 bytes de cada marca de paquete.
fn bundle_mark_positions(bytes: &[u8]) -> Vec<usize> {
    bytes
        .windows(BUNDLE_MARK.len())
        .enumerate()
        .filter(|(_, w)| *w == BUNDLE_MARK)
        .map(|(p, _)| p + BUNDLE_MARK.len())
        .filter(|p| p + 3 <= bytes.len())
        .collect()
}

/// Devuelve el exe tal como sería el portable con SHA-256 `base_sha` y la marca que tenía
/// (None si ya era idéntico). None si no corresponde a esa versión base.
pub fn as_portable(bytes: &[u8], base_sha: &str) -> Option<(Vec<u8>, Option<[u8; 3]>)> {
    if sha256_bytes(bytes) == base_sha {
        return Some((bytes.to_vec(), None));
    }
    for p in bundle_mark_positions(bytes) {
        let tag = [bytes[p], bytes[p + 1], bytes[p + 2]];
        if &tag == b"UNK" { continue }
        let mut copy = bytes.to_vec();
        copy[p..p + 3].copy_from_slice(b"UNK");
        if sha256_bytes(&copy) == base_sha {
            return Some((copy, Some(tag)));
        }
    }
    None
}

/// Pone la marca `tag` en la marca real (la que en el portable vale UNK).
pub fn set_bundle_type(bytes: &mut [u8], tag: [u8; 3]) {
    for p in bundle_mark_positions(bytes) {
        if &bytes[p..p + 3] == b"UNK" {
            bytes[p..p + 3].copy_from_slice(&tag);
        }
    }
}

/// SHA-256 en hexadecimal.
pub fn sha256_bytes(bytes: &[u8]) -> String {
    hex(&Sha256::digest(bytes))
}

/// Aplica un parche bsdiff y comprueba que el resultado es exactamente el exe firmado.
pub fn apply_delta(old: &[u8], patch: &[u8], target: &FileRef) -> Result<Vec<u8>, String> {
    let p = qbsdiff::Bspatch::new(patch).map_err(|e| format!("Parche inválido: {e}"))?;
    if p.hint_target_size() != target.size { return Err("El parche no produce el tamaño esperado.".into()) }
    let mut out = Vec::with_capacity(target.size as usize);
    p.apply(old, std::io::Cursor::new(&mut out)).map_err(|e| format!("No se pudo aplicar el parche: {e}"))?;
    if out.len() as u64 != target.size || hex(&Sha256::digest(&out)) != target.sha256 {
        return Err("El resultado del parche no coincide con el manifiesto firmado.".into());
    }
    Ok(out)
}

/// Genera un parche bsdiff (lo usa la CI con `cargo run --example make_delta`).
pub fn make_delta(old: &[u8], new: &[u8]) -> Result<Vec<u8>, String> {
    let mut patch = Vec::new();
    qbsdiff::Bsdiff::new(old, new).compare(std::io::Cursor::new(&mut patch)).map_err(|e| e.to_string())?;
    Ok(patch)
}

/// SHA-256 de un archivo, por bloques.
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

/// Bytes → hexadecimal.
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

/// Cómo aplica el ayudante la actualización.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum ApplyMode {
    /// Sustituir el exe (delta o portable).
    Exe,
    /// Ejecutar el instalador NSIS en silencio.
    Installer,
}

impl ApplyMode {
    fn as_arg(self) -> &'static str {
        match self { ApplyMode::Exe => "exe", ApplyMode::Installer => "installer" }
    }
}

/// Argumentos con los que se lanza el ayudante.
pub fn helper_args(mode: ApplyMode, pid: u32, src: &Path, target: &Path, version: &str) -> Vec<std::ffi::OsString> {
    vec![
        "--apply-update".into(),
        mode.as_arg().into(),
        pid.to_string().into(),
        src.into(),
        target.into(),
        version.into(),
    ]
}

/// Antes la sustitución la hacía un script de PowerShell oculto lanzado al cerrar Klipex. En
/// algunos equipos ese script no llegaba a ejecutarse: Klipex se cerraba y no volvía a abrirse.
/// Ahora lo hace una copia del propio Klipex en modo ayudante (sin PowerShell ni
/// ExecutionPolicy Bypass), que deja un registro en `updates/update.log`.
///
/// Devuelve false si los argumentos no son de modo ayudante.
pub fn helper_main(args: &[String]) -> bool {
    let Some(i) = args.iter().position(|a| a == "--apply-update") else { return false };
    let rest = &args[i + 1..];
    if rest.len() != 5 {
        return true;
    }
    let mode = match rest[0].as_str() { "exe" => ApplyMode::Exe, "installer" => ApplyMode::Installer, _ => return true };
    let Ok(pid) = rest[1].parse::<u32>() else { return true };
    let (src, target, version) = (PathBuf::from(&rest[2]), PathBuf::from(&rest[3]), rest[4].clone());
    let log_path = src.parent().map(|d| d.join("update.log"));
    let log = |msg: &str| {
        if let Some(p) = &log_path {
            if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(p) {
                let _ = writeln!(f, "[{}] {msg}", std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0));
            }
        }
    };
    if let Err(e) = validate_helper_paths(&src, &target, &version) {
        log(&format!("Argumentos rechazados: {e}"));
        return true;
    }
    log(&format!("Aplicando {version} ({}) sobre {}", mode.as_arg(), target.display()));
    wait_for_exit(pid, 60_000);
    let result = match mode {
        ApplyMode::Exe => replace_exe(&src, &target).map(|_| set_display_version(&version)),
        ApplyMode::Installer => run_installer(&src, &target),
    };
    match &result {
        Ok(()) => log("Actualización aplicada."),
        Err(e) => log(&format!("Fallo al aplicar: {e}")),
    }
    // Se reabre Klipex aunque falle: mejor la versión anterior que ninguna.
    match spawn_detached(&target, &[]) {
        Ok(()) => log("Klipex reabierto."),
        Err(e) => log(&format!("No se pudo reabrir Klipex: {e}")),
    }
    let _ = std::fs::remove_file(&src);
    true
}

/// El origen debe ser una descarga de `updates/` y el destino el exe de Klipex.
fn validate_helper_paths(src: &Path, target: &Path, version: &str) -> Result<(), String> {
    let name = src.file_name().and_then(|n| n.to_str()).unwrap_or_default();
    let in_updates = src.parent().and_then(|p| p.file_name()).and_then(|n| n.to_str()) == Some("updates");
    if !in_updates || !name.starts_with("Klipex-") || !name.ends_with(".exe") || !src.is_file() {
        return Err(format!("origen no válido: {}", src.display()));
    }
    let tname = target.file_name().and_then(|n| n.to_str()).unwrap_or_default().to_ascii_lowercase();
    if !tname.starts_with("klipex") || !tname.ends_with(".exe") || !target.is_absolute() {
        return Err(format!("destino no válido: {}", target.display()));
    }
    if !version.split('.').all(|p| !p.is_empty() && p.chars().all(|c| c.is_ascii_digit())) || version.split('.').count() != 3 {
        return Err(format!("versión no válida: {version}"));
    }
    Ok(())
}

#[cfg(windows)]
fn wait_for_exit(pid: u32, timeout_ms: u32) {
    use windows_sys::Win32::Foundation::CloseHandle;
    use windows_sys::Win32::System::Threading::{OpenProcess, WaitForSingleObject, PROCESS_SYNCHRONIZE};
    unsafe {
        let h = OpenProcess(PROCESS_SYNCHRONIZE, 0, pid);
        if !h.is_null() {
            WaitForSingleObject(h, timeout_ms);
            CloseHandle(h);
        }
    }
}

#[cfg(not(windows))]
fn wait_for_exit(_pid: u32, _timeout_ms: u32) {}

/// Copia el exe nuevo encima del actual, con reintentos (antivirus, cierre lento).
fn replace_exe(src: &Path, target: &Path) -> Result<(), String> {
    let mut last = String::new();
    wait_unlocked(target, 30_000);
    for _ in 0..60 {
        match std::fs::copy(src, target) {
            Ok(_) => return Ok(()),
            Err(e) => last = e.to_string(),
        }
        std::thread::sleep(std::time::Duration::from_millis(500));
    }
    Err(last)
}

/// Huella del contenido de un archivo (para saber si el instalador lo reemplazó de verdad).
fn file_hash(p: &Path) -> Option<u64> {
    use std::hash::{Hash, Hasher};
    let bytes = std::fs::read(p).ok()?;
    let mut h = std::collections::hash_map::DefaultHasher::new();
    bytes.hash(&mut h);
    Some(h.finish())
}

/// Espera a que ningún proceso tenga abierto el exe (otra instancia, antivirus, cierre lento).
fn wait_unlocked(target: &Path, timeout_ms: u64) -> bool {
    let start = std::time::Instant::now();
    loop {
        if std::fs::OpenOptions::new().write(true).open(target).is_ok() {
            return true;
        }
        if start.elapsed().as_millis() as u64 >= timeout_ms {
            return false;
        }
        std::thread::sleep(std::time::Duration::from_millis(500));
    }
}

/// Instalador NSIS en silencio. Termina con 0 aunque no haya podido escribir el exe (p. ej. si
/// seguía en uso), así que se comprueba que el archivo cambió y se reintenta si no.
fn run_installer(setup: &Path, target: &Path) -> Result<(), String> {
    let before = file_hash(target);
    let mut last = String::new();
    for attempt in 0..3 {
        if attempt > 0 {
            std::thread::sleep(std::time::Duration::from_secs(3));
        }
        if !wait_unlocked(target, 30_000) {
            last = "klipex.exe sigue en uso".into();
            continue;
        }
        let status = no_window(std::process::Command::new(setup).arg("/S")).status().map_err(|e| e.to_string())?;
        if !status.success() {
            last = format!("el instalador terminó con {status}");
            continue;
        }
        if before.is_none() || file_hash(target) != before {
            return Ok(());
        }
        last = "el instalador no reemplazó klipex.exe".into();
    }
    Err(last)
}

/// Actualiza la versión que muestra "Aplicaciones instaladas" (solo si está instalado con NSIS).
fn set_display_version(version: &str) {
    let base = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall";
    let Ok(out) = no_window(std::process::Command::new("reg.exe").args(["query", base, "/s", "/f", "Klipex", "/d", "/e"])).output() else { return };
    for key in String::from_utf8_lossy(&out.stdout).lines().filter(|l| l.starts_with("HKEY_")) {
        let _ = no_window(std::process::Command::new("reg.exe").args(["add", key.trim(), "/v", "DisplayVersion", "/d", version, "/f"])).status();
    }
}

fn no_window(cmd: &mut std::process::Command) -> &mut std::process::Command {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    cmd
}

/// Lanza un proceso independiente de Klipex (sale del job si se puede, para no morir con él).
pub fn spawn_detached(exe: &Path, args: &[std::ffi::OsString]) -> Result<(), String> {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const DETACHED: u32 = 0x0000_0008 | 0x0000_0200; // DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP
        const BREAKAWAY: u32 = 0x0100_0000; // CREATE_BREAKAWAY_FROM_JOB
        let spawn = |flags: u32| std::process::Command::new(exe).args(args).creation_flags(flags).spawn();
        spawn(DETACHED | BREAKAWAY).or_else(|_| spawn(DETACHED)).map(|_| ()).map_err(|e| e.to_string())
    }
    #[cfg(not(windows))]
    {
        std::process::Command::new(exe).args(args).spawn().map(|_| ()).map_err(|e| e.to_string())
    }
}

/// Copia el exe en ejecución a `updates/` y lo lanza como ayudante que aplica la actualización.
pub fn launch_helper(dir: &Path, tag: &str, mode: ApplyMode, src: &Path, target: &Path, version: &str) -> Result<(), String> {
    if !cfg!(windows) {
        return Err("La instalación automática solo está disponible en Windows.".into());
    }
    let helper = dir.join(format!("Klipex-updater-{tag}.exe"));
    std::fs::copy(target, &helper).map_err(|e| format!("No se pudo preparar el ayudante: {e}"))?;
    spawn_detached(&helper, &helper_args(mode, std::process::id(), src, target, version))
}

/// Instalación NSIS de Windows (no la versión portable): el desinstalador está junto al exe.
pub fn is_installed() -> bool {
    cfg!(windows)
        && std::env::current_exe().ok().and_then(|p| p.parent().map(|d| d.join("uninstall.exe").exists())).unwrap_or(false)
}

/// Borra instaladores y scripts sobrantes.
pub fn cleanup(dir: &Path) {
    if let Ok(entries) = std::fs::read_dir(dir) {
        for e in entries.flatten() {
            let name = e.file_name().to_string_lossy().to_string();
            if name.starts_with("Klipex-") || name == "relaunch.ps1" {
                let _ = std::fs::remove_file(e.path());
            }
        }
    }
}

/// Carpeta de descargas de actualización.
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

    fn fref(name: &str) -> Value {
        json!({ "name": name, "size": 10, "sha256": "a".repeat(64) })
    }

    fn manifest(extra: Value) -> Vec<u8> {
        let mut m = json!({ "schema": 2, "version": "1.0.1", "minimumVersion": null,
            "installer": fref(INSTALLER), "portable": fref(PORTABLE), "delta": null });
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
        let sign = |m: &[u8]| B64.encode(sk.sign(m).to_bytes());
        let m = manifest(json!({}));
        let sig = sign(&m);
        assert_eq!(verify_manifest(&m, &sig, Some(&pem)).unwrap().version, "1.0.1");
        let mut evil = m.clone();
        evil[5] ^= 1;
        assert!(verify_manifest(&evil, &sig, Some(&pem)).unwrap_err().contains("NO es válida"));
        assert!(verify_manifest(&m, "abc", Some(&pem)).is_err());
        let bad = manifest(json!({ "installer": fref("otro.exe") }));
        assert!(verify_manifest(&bad, &sign(&bad), Some(&pem)).unwrap_err().contains("instalador"));
        let old_schema = manifest(json!({ "schema": 1 }));
        assert!(verify_manifest(&old_schema, &sign(&old_schema), Some(&pem)).is_err());
        // Firmado con otra clave: la de producción lo rechaza.
        assert!(verify_manifest(&m, &sig, None).is_err());
    }

    #[test]
    fn delta_en_el_manifiesto() {
        let (sk, pem) = keypair();
        let sign = |m: &[u8]| B64.encode(sk.sign(m).to_bytes());
        let mut d = fref(&delta_name("1.0.0", "1.0.1"));
        d["from"] = json!("1.0.0");
        d["fromSha256"] = json!("b".repeat(64));
        let m = manifest(json!({ "delta": d.clone() }));
        let got = verify_manifest(&m, &sign(&m), Some(&pem)).unwrap().delta.unwrap();
        assert_eq!((got.from.as_str(), got.file.name.as_str()), ("1.0.0", "Klipex-1.0.0-to-1.0.1.delta"));
        // El nombre debe corresponder a las versiones y la base debe ser anterior.
        d["from"] = json!("1.0.2");
        let m = manifest(json!({ "delta": d }));
        assert!(verify_manifest(&m, &sign(&m), Some(&pem)).is_err());
    }

    fn release(delta: bool) -> Release {
        let r = |n: &str| FileRef { name: n.into(), size: 10, sha256: "a".repeat(64) };
        let url = |n: &str| (n.to_owned(), format!("https://github.com/{OWNER}/{REPO}/releases/download/v1.0.1/{n}"));
        let dn = delta_name("1.0.0", "1.0.1");
        Release {
            version: "1.0.1".into(),
            notes: String::new(),
            html_url: String::new(),
            assets: vec![url(INSTALLER), url(PORTABLE), url(&dn)],
            manifest: Some(Manifest {
                version: "1.0.1".into(),
                minimum_version: None,
                installer: r(INSTALLER),
                portable: r(PORTABLE),
                delta: delta.then(|| Delta { from: "1.0.0".into(), from_sha256: "c".repeat(64), file: r(&dn) }),
            }),
        }
    }

    #[test]
    fn elige_la_descarga_mas_pequena() {
        let c = "c".repeat(64);
        assert!(matches!(plan(&release(true), Some(&c), true), Some(Plan::Delta { .. })));
        assert!(matches!(plan(&release(true), Some(&c), false), Some(Plan::Delta { .. })));
        // Exe distinto de la base (otra versión, modificado…): descarga completa.
        assert!(matches!(plan(&release(true), Some(&"d".repeat(64)), true), Some(Plan::Installer { .. })));
        assert!(matches!(plan(&release(false), Some(&c), false), Some(Plan::Exe { .. })));
        let mut no_manifest = release(true);
        no_manifest.manifest = None;
        assert_eq!(plan(&no_manifest, Some(&c), true), None);
    }

    #[test]
    fn marca_de_paquete() {
        let portable = b"xx__TAURI_BUNDLE_TYPE_VAR_NSS..__TAURI_BUNDLE_TYPE_VAR_UNKyy".to_vec();
        let mut installed = portable.clone();
        set_bundle_type(&mut installed, *b"NSS");
        assert_eq!(installed, b"xx__TAURI_BUNDLE_TYPE_VAR_NSS..__TAURI_BUNDLE_TYPE_VAR_NSSyy");
        let base = sha256_bytes(&portable);
        assert_eq!(as_portable(&installed, &base), Some((portable.clone(), Some(*b"NSS"))));
        assert_eq!(as_portable(&portable, &base), Some((portable.clone(), None)));
        assert_eq!(as_portable(b"otro exe", &base), None);
    }

    #[test]
    fn delta_ida_y_vuelta() {
        let old: Vec<u8> = (0..200_000u32).map(|i| (i * 7 % 251) as u8).collect();
        let mut new = old.clone();
        new[1000..1010].copy_from_slice(b"KLIPEX-NEW");
        new.extend_from_slice(b"cola nueva");
        let patch = make_delta(&old, &new).unwrap();
        assert!(patch.len() < new.len() / 10, "el parche debe ser pequeño: {}", patch.len());
        let target = FileRef { name: PORTABLE.into(), size: new.len() as u64, sha256: hex(&Sha256::digest(&new)) };
        assert_eq!(apply_delta(&old, &patch, &target).unwrap(), new);
        // Sobre otra base, o con otro destino esperado, se rechaza.
        let mut other = old.clone();
        other[5] ^= 0xff;
        assert!(apply_delta(&other, &patch, &target).is_err());
        let wrong = FileRef { sha256: "0".repeat(64), ..target };
        assert!(apply_delta(&old, &patch, &wrong).is_err());
    }

    #[test]
    fn versiones_y_urls() {
        assert!(is_newer("1.0.1", "1.0.0"));
        assert!(!is_newer("1.0.0", "1.0.0"));
        assert!(!is_newer("0.9.9", "1.0.0"));
        assert!(!is_newer("v1.2.0", "1.0.0"));
        assert!(is_release_asset("https://github.com/ManriqueRecinos/Klipex/releases/download/v1.0.1/Klipex-Setup.exe"));
        assert_eq!(tag_version("v1.2.3"), Some("1.2.3"));
        assert_eq!(tag_version("tauri-v1.2.3"), None);
        assert!(!is_release_asset("https://github.com/otro/Klipex/releases/download/v1/x.exe"));
        assert!(!is_release_asset("http://github.com/ManriqueRecinos/Klipex/releases/download/v1/x.exe"));
    }

    #[test]
    fn ayudante_valida_argumentos() {
        let root = std::env::temp_dir().join(format!("klipex-helper-{}", std::process::id()));
        let dir = root.join("updates");
        std::fs::create_dir_all(&dir).unwrap();
        let src = dir.join("Klipex-new-1.0.1-7.exe");
        std::fs::write(&src, b"x").unwrap();
        let target = Path::new("C:\\K\\klipex.exe");
        assert!(validate_helper_paths(&src, target, "1.0.1").is_ok());
        assert!(validate_helper_paths(&src, target, "1.0").is_err());
        assert!(validate_helper_paths(&src, Path::new("C:\\Windows\\system32\\cmd.exe"), "1.0.1").is_err());
        let outside = root.join("Klipex-x.exe");
        std::fs::write(&outside, b"x").unwrap();
        assert!(validate_helper_paths(&outside, target, "1.0.1").is_err());
        let args: Vec<String> = helper_args(ApplyMode::Installer, 42, &src, target, "1.0.1").iter().map(|a| a.to_string_lossy().into_owned()).collect();
        assert_eq!(args[..3], ["--apply-update", "installer", "42"]);
        assert!(!helper_main(&["klipex.exe".into(), "--hidden".into()]));
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn ayudante_sustituye_el_exe() {
        let root = std::env::temp_dir().join(format!("klipex-helper-e-{}", std::process::id()));
        std::fs::create_dir_all(&root).unwrap();
        let (src, target) = (root.join("Klipex-new.exe"), root.join("klipex-fake.exe"));
        std::fs::write(&src, b"nuevo").unwrap();
        std::fs::write(&target, b"viejo").unwrap();
        replace_exe(&src, &target).unwrap();
        assert_eq!(std::fs::read(&target).unwrap(), b"nuevo");
        let _ = std::fs::remove_dir_all(&root);
    }

    /// Prueba local de extremo a extremo sobre una copia instalada (no corre en CI):
    /// KLIPEX_OLD, KLIPEX_NEW, KLIPEX_PATCH (exe base, exe nuevo, parche), KLIPEX_EXE (exe instalado
    /// = base) (el ayudante espera a que termine este test y reabre KLIPEX_EXE).
    #[test]
    #[ignore]
    fn actualizacion_delta_real() {
        let v = |k: &str| std::env::var(k).unwrap();
        let (old, new, patch) = (std::fs::read(v("KLIPEX_OLD")).unwrap(), std::fs::read(v("KLIPEX_NEW")).unwrap(), std::fs::read(v("KLIPEX_PATCH")).unwrap());
        let exe = PathBuf::from(v("KLIPEX_EXE"));
        let (installed, tag) = as_portable(&std::fs::read(&exe).unwrap(), &sha256_bytes(&old)).expect("el exe instalado no es la versión base");
        let tag = tag.unwrap_or(*b"UNK");
        let target = FileRef { name: PORTABLE.into(), size: new.len() as u64, sha256: sha256_bytes(&new) };
        let mut out = apply_delta(&installed, &patch, &target).unwrap();
        set_bundle_type(&mut out, tag);
        let dir = std::env::temp_dir().join("klipex-e2e").join("updates");
        std::fs::create_dir_all(&dir).unwrap();
        let new_exe = dir.join("Klipex-new-e2e.exe");
        std::fs::write(&new_exe, out).unwrap();
        launch_helper(&dir, "e2e", ApplyMode::Exe, &new_exe, &exe, "1.0.1").unwrap();
    }
}
