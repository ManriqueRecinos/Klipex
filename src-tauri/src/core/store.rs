//! Modelos persistentes: ajustes (settings.json) y cola de capturas (queue-cache).
//! Ajustes validados y cola de capturas persistentes.

use base64::{engine::general_purpose::STANDARD as B64, Engine};
use regex::Regex;
use serde_json::{json, Map, Value};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use std::time::{SystemTime, UNIX_EPOCH};

pub const LANGUAGES: [&str; 4] = ["es", "en", "pt", "de"];
const TOOL_IDS: [&str; 13] = ["select", "arrow", "line", "rect", "pen", "highlight", "text", "step", "blur", "vsnap", "vsplit", "vcut", "vdetach"];
const MAX_SETTINGS_BYTES: u64 = 256 * 1024;
pub const MAX_QUEUE_ITEMS: usize = 30;
pub const GLOBAL_FIELDS: [&str; 4] = ["captureShortcut", "fullScreenShortcut", "videoScreenShortcut", "videoRegionShortcut"];
/// Claves que la vista de ajustes puede cambiar.
pub const EDITABLE: [&str; 13] = [
    "captureShortcut", "fullScreenShortcut", "queueShortcut", "videoScreenShortcut", "videoRegionShortcut",
    "language", "fontFamily", "videoSettings", "toolShortcuts", "customColors", "captureOptions", "autoCheckUpdates",
    "toolbarOpacity",
];

/// Expresión regular compilada una sola vez.
fn re(cell: &'static OnceLock<Regex>, pat: &str) -> &'static Regex {
    cell.get_or_init(|| Regex::new(pat).unwrap())
}
static ACCEL: OnceLock<Regex> = OnceLock::new();
static HEX: OnceLock<Regex> = OnceLock::new();
static FONT: OnceLock<Regex> = OnceLock::new();
static SEMVER: OnceLock<Regex> = OnceLock::new();
static ID: OnceLock<Regex> = OnceLock::new();

/// Atajo con formato válido (p. ej. Alt+S).
pub fn is_accelerator(v: &Value) -> bool {
    v.as_str().is_some_and(|s| re(&ACCEL, r"^[A-Za-z0-9+\-=,.;'/\[\]\\`]{1,64}$").is_match(s.trim()))
}
/// Id de elemento de la cola (sin rutas).
pub fn is_queue_id(s: &str) -> bool {
    re(&ID, r"^[A-Za-z0-9-]{1,64}$").is_match(s)
}

/// Ajustes por defecto.
pub fn defaults() -> Value {
    json!({
        "captureShortcut": "Alt+S",
        "fullScreenShortcut": "CommandOrControl+Shift+S",
        "queueShortcut": "Alt+LeftClick",
        "videoScreenShortcut": "CommandOrControl+Shift+V",
        "videoRegionShortcut": "Alt+V",
        "language": "es",
        "fontFamily": "Arial, Helvetica, sans-serif",
        "videoSettings": { "resolution": "1080p", "fps": 30, "bitrate": "medium", "audio": "none" },
        "toolShortcuts": { "select": "V", "arrow": "1", "line": "L", "rect": "2", "pen": "3", "highlight": "H", "text": "4", "step": "5", "blur": "6", "vsnap": "M", "vsplit": "S", "vcut": "X", "vdetach": "A" },
        "customColors": [
            { "name": "Info", "hex": "#3b82f6" }, { "name": "Secundario", "hex": "#93c5fd" },
            { "name": "Crítico", "hex": "#ef4444" }, { "name": "Alerta", "hex": "#eab308" },
            { "name": "Oscuro", "hex": "#1e293b" }
        ],
        "captureOptions": { "showDimensions": true, "showCrosshair": true, "hideToolbarOnCapture": true },
        "autoCheckUpdates": false,
        "toolbarOpacity": 85,
        "skippedVersion": null,
        "lastUpdateCheckAt": null
    })
}

/// Valor de `src[key]` si es válido; si no, el de `base`.
fn pick(src: &Value, key: &str, base: &Value, ok: impl Fn(&Value) -> bool) -> Value {
    match src.get(key) {
        Some(v) if ok(v) => v.clone(),
        _ => base[key].clone(),
    }
}

/// Port de sanitizeSettings: devuelve ajustes completos y válidos a partir de `raw` sobre `base`.
pub fn sanitize(raw: &Value, base: &Value) -> Value {
    let empty = json!({});
    let src = if raw.is_object() { raw } else { &empty };
    let mut out = Map::new();
    for key in ["captureShortcut", "fullScreenShortcut", "queueShortcut", "videoScreenShortcut", "videoRegionShortcut"] {
        let v = match src.get(key) {
            Some(v) if is_accelerator(v) => json!(v.as_str().unwrap().trim()),
            _ => base[key].clone(),
        };
        out.insert(key.into(), v);
    }
    out.insert("language".into(), pick(src, "language", base, |v| v.as_str().is_some_and(|s| LANGUAGES.contains(&s))));
    let font = pick(src, "fontFamily", base, |v| v.as_str().is_some_and(|s| re(&FONT, r#"^[\w\s,'"-]{1,120}$"#).is_match(s.trim())));
    out.insert("fontFamily".into(), json!(font.as_str().unwrap_or("Arial").trim()));

    let vs = src.get("videoSettings").filter(|v| v.is_object()).unwrap_or(&empty);
    let bvs = &base["videoSettings"];
    out.insert("videoSettings".into(), json!({
        "resolution": pick(vs, "resolution", bvs, |v| v.as_str().is_some_and(|s| ["720p", "1080p", "1440p", "2160p", "native"].contains(&s))),
        "fps": pick(vs, "fps", bvs, |v| v.as_f64().is_some_and(|n| [15.0, 24.0, 30.0, 60.0].contains(&n))),
        "bitrate": pick(vs, "bitrate", bvs, |v| v.as_str().is_some_and(|s| ["low", "medium", "high"].contains(&s))),
        "audio": pick(vs, "audio", bvs, |v| v.as_str().is_some_and(|s| ["none", "system", "mic", "both"].contains(&s))),
    }));

    let ts = src.get("toolShortcuts").filter(|v| v.is_object()).unwrap_or(&empty);
    let mut tools = Map::new();
    for id in TOOL_IDS {
        let v = match ts.get(id) {
            Some(v) if is_accelerator(v) => json!(v.as_str().unwrap().trim()),
            _ => base["toolShortcuts"][id].clone(),
        };
        tools.insert(id.into(), v);
    }
    out.insert("toolShortcuts".into(), Value::Object(tools));

    let colors: Vec<Value> = src.get("customColors").and_then(|v| v.as_array()).map(|arr| {
        arr.iter().take(12)
            .filter(|c| c["hex"].as_str().is_some_and(|h| re(&HEX, r"^#[0-9a-fA-F]{6}$").is_match(h)))
            .map(|c| {
                let name: String = c["name"].as_str().unwrap_or("Color").chars().take(40).collect();
                json!({ "hex": c["hex"].as_str().unwrap().to_lowercase(), "name": if name.is_empty() { "Color".into() } else { name } })
            })
            .collect()
    }).unwrap_or_default();
    out.insert("customColors".into(), if colors.is_empty() { base["customColors"].clone() } else { Value::Array(colors) });

    let co = src.get("captureOptions").filter(|v| v.is_object()).unwrap_or(&empty);
    let mut opts = Map::new();
    if let Some(bo) = base["captureOptions"].as_object() {
        for (k, bv) in bo {
            opts.insert(k.clone(), co.get(k).filter(|v| v.is_boolean()).unwrap_or(bv).clone());
        }
    }
    out.insert("captureOptions".into(), Value::Object(opts));
    out.insert("autoCheckUpdates".into(), pick(src, "autoCheckUpdates", base, Value::is_boolean));
    out.insert("toolbarOpacity".into(), pick(src, "toolbarOpacity", base, |v| v.as_f64().is_some_and(|n| (30.0..=100.0).contains(&n))));
    out.insert("skippedVersion".into(), pick(src, "skippedVersion", base, |v| v.is_null() || v.as_str().is_some_and(|s| re(&SEMVER, r"^\d+\.\d+\.\d+$").is_match(s))));
    out.insert("lastUpdateCheckAt".into(), pick(src, "lastUpdateCheckAt", base, |v| v.is_null() || v.is_string()));
    Value::Object(out)
}

/// Ajustes que se envían a las vistas.
pub fn to_public(s: &Value) -> Value {
    let mut out = Map::new();
    for k in EDITABLE {
        out.insert(k.into(), s[k].clone());
    }
    Value::Object(out)
}

/// Ajustes persistidos en settings.json.
pub struct Settings {
    path: PathBuf,
    pub state: Value,
}

impl Settings {
    pub fn load(path: PathBuf) -> Self {
        let state = fs::symlink_metadata(&path)
            .ok()
            .filter(|m| m.is_file() && m.len() <= MAX_SETTINGS_BYTES)
            .and_then(|_| fs::read_to_string(&path).ok())
            .and_then(|txt| serde_json::from_str::<Value>(&txt).ok())
            .map(|raw| sanitize(&raw, &defaults()))
            .unwrap_or_else(|| sanitize(&json!({}), &defaults()));
        Settings { path, state }
    }

    /// Aplica cambios parciales (saneados) y persiste de forma atómica.
    pub fn update(&mut self, partial: &Value) -> Value {
        let mut merged = self.state.clone();
        if let (Some(m), Some(p)) = (merged.as_object_mut(), partial.as_object()) {
            for (k, v) in p {
                m.insert(k.clone(), v.clone());
            }
        }
        self.state = sanitize(&merged, &self.state);
        self.persist();
        self.state.clone()
    }

    fn persist(&self) {
        if let Some(dir) = self.path.parent() {
            let _ = fs::create_dir_all(dir);
        }
        let tmp = self.path.with_extension(format!("{}.tmp", std::process::id()));
        let ok = fs::write(&tmp, serde_json::to_string_pretty(&self.state).unwrap_or_default())
            .and_then(|_| fs::rename(&tmp, &self.path));
        if let Err(e) = ok {
            eprintln!("[settings] No se pudo guardar settings.json: {e}");
        }
    }
}

#[derive(Clone)]
pub struct QueueItem {
    pub id: String,
    pub data_url: String,
    pub created_at: u64,
}

impl QueueItem {
    pub fn to_json(&self) -> Value {
        json!({ "id": self.id, "dataUrl": self.data_url, "createdAt": self.created_at })
    }
}

/// Cola de capturas persistida en disco (un archivo por captura).
pub struct Queue {
    dir: PathBuf,
    pub items: Vec<QueueItem>,
}

const IMAGE_PREFIXES: [&str; 2] = ["data:image/png;base64,", "data:image/jpeg;base64,"];

/// Ruta de `<id>.png` confinada a `dir`: solo ids validados, nunca ../ ni absolutas.
fn file_for(dir: &Path, id: &str) -> Option<PathBuf> {
    if !is_queue_id(id) {
        return None;
    }
    let p = dir.join(format!("{id}.png"));
    (p.parent() == Some(dir)).then_some(p)
}

/// Milisegundos Unix.
fn now_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

impl Queue {
    pub fn load(dir: PathBuf) -> Self {
        let mut items = Vec::new();
        if let Ok(txt) = fs::read_to_string(dir.join("queue.json")) {
            if let Ok(Value::Array(arr)) = serde_json::from_str::<Value>(&txt) {
                for e in arr {
                    let Some(id) = e["id"].as_str() else { continue };
                    let Some(file) = file_for(&dir, id) else { continue };
                    let Ok(bytes) = fs::read(file) else { continue };
                    items.push(QueueItem {
                        id: id.into(),
                        data_url: format!("data:image/png;base64,{}", B64.encode(bytes)),
                        created_at: e["createdAt"].as_u64().unwrap_or_else(now_ms),
                    });
                }
            }
        }
        let skip = items.len().saturating_sub(MAX_QUEUE_ITEMS);
        Queue { dir, items: items.into_iter().skip(skip).collect() }
    }

    pub fn list(&self) -> Value {
        Value::Array(self.items.iter().map(QueueItem::to_json).collect())
    }

    pub fn add(&mut self, data_url: String) -> QueueItem {
        let nanos = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.subsec_nanos()).unwrap_or(0);
        let rnd = nanos ^ (std::process::id().rotate_left(16)) ^ (self.items.len() as u32).wrapping_mul(2654435761);
        let item = QueueItem { id: format!("{}-{:08x}", now_ms(), rnd), data_url, created_at: now_ms() };
        self.items.push(item.clone());
        while self.items.len() > MAX_QUEUE_ITEMS {
            self.items.remove(0);
        }
        self.save();
        item
    }

    pub fn find(&self, id: &str) -> Option<QueueItem> {
        self.items.iter().find(|i| i.id == id).cloned()
    }

    pub fn remove(&mut self, id: &str) -> bool {
        let before = self.items.len();
        self.items.retain(|i| i.id != id);
        let changed = before != self.items.len();
        if changed {
            self.save();
        }
        changed
    }

    pub fn clear(&mut self) {
        self.items.clear();
        self.save();
    }

    fn save(&self) {
        let _ = fs::create_dir_all(&self.dir);
        let mut index = Vec::new();
        let mut keep = std::collections::HashSet::new();
        for item in &self.items {
            let Some(file) = file_for(&self.dir, &item.id) else { continue };
            keep.insert(format!("{}.png", item.id));
            if !file.exists() {
                if let Some(b64) = IMAGE_PREFIXES.iter().find_map(|p| item.data_url.strip_prefix(p)) {
                    if let Ok(bytes) = B64.decode(b64) {
                        let _ = fs::write(&file, bytes);
                    }
                }
            }
            index.push(json!({ "id": item.id, "fileName": format!("{}.png", item.id), "createdAt": item.created_at }));
        }
        let _ = fs::write(self.dir.join("queue.json"), serde_json::to_string_pretty(&index).unwrap_or_default());
        if let Ok(rd) = fs::read_dir(&self.dir) {
            for e in rd.flatten() {
                let name = e.file_name().to_string_lossy().to_string();
                if name.ends_with(".png") && !keep.contains(&name) {
                    let _ = fs::remove_file(e.path());
                }
            }
        }
    }
}
