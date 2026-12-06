//! Servicios nativos: captura de pantalla (xcap), portapapeles (arboard),
//! codificación de imágenes y OCR de Windows (Windows.Media.Ocr vía PowerShell).

use base64::{engine::general_purpose::STANDARD as B64, Engine};
use image::{codecs::jpeg::JpegEncoder, DynamicImage, ImageFormat, RgbaImage};
use serde_json::{json, Value};
use std::io::Cursor;
use xcap::Monitor;

pub const PNG_PREFIX: &str = "data:image/png;base64,";
const MAX_IMAGE_DATA_URL: usize = 80 * 1024 * 1024;

/// Valida un data URL PNG (equivale a validators.pngDataUrl).
pub fn is_png_data_url(v: &Value) -> bool {
    v.as_str().is_some_and(|s| {
        s.starts_with(PNG_PREFIX)
            && s.len() > PNG_PREFIX.len() + 8
            && s.len() <= MAX_IMAGE_DATA_URL
            && s[PNG_PREFIX.len()..].bytes().rev().take(64).all(|b| b.is_ascii_alphanumeric() || b == b'+' || b == b'/' || b == b'=')
    })
}

/// Bytes de un data URL PNG.
pub fn decode_png_data_url(s: &str) -> Result<Vec<u8>, String> {
    B64.decode(&s[PNG_PREFIX.len()..]).map_err(|e| e.to_string())
}

#[derive(Clone, Debug)]
pub struct Display {
    pub id: u32,
    pub name: String,
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    pub primary: bool,
}

/// Monitor de xcap → Display (None si falta algún dato).
fn describe(m: &Monitor) -> Option<Display> {
    Some(Display {
        id: m.id().ok()?,
        name: m.name().unwrap_or_default(),
        x: m.x().ok()?,
        y: m.y().ok()?,
        width: m.width().ok()?,
        height: m.height().ok()?,
        primary: m.is_primary().unwrap_or(false),
    })
}

/// Monitores conectados.
pub fn displays() -> Vec<Display> {
    Monitor::all().unwrap_or_default().iter().filter_map(describe).collect()
}

/// Monitor que contiene el punto físico (x, y); si no, el principal.
pub fn display_at(x: i32, y: i32) -> Option<Display> {
    let all = displays();
    all.iter()
        .find(|d| x >= d.x && y >= d.y && x < d.x + d.width as i32 && y < d.y + d.height as i32)
        .or_else(|| all.iter().find(|d| d.primary))
        .or_else(|| all.first())
        .cloned()
}

/// Captura un monitor completo.
fn capture(id: u32) -> Result<RgbaImage, String> {
    let monitors = Monitor::all().map_err(|e| e.to_string())?;
    let m = monitors.into_iter().find(|m| m.id().ok() == Some(id)).ok_or("Monitor no encontrado")?;
    m.capture_image().map_err(|e| e.to_string())
}

/// Imagen → data URL JPEG.
fn jpeg_data_url(img: RgbaImage, quality: u8) -> Result<String, String> {
    let rgb = DynamicImage::ImageRgba8(img).to_rgb8();
    let mut buf = Vec::with_capacity(rgb.len() / 4);
    JpegEncoder::new_with_quality(&mut buf, quality).encode_image(&rgb).map_err(|e| e.to_string())?;
    Ok(format!("data:image/jpeg;base64,{}", B64.encode(buf)))
}

/// Captura un monitor a resolución nativa → data URL JPEG (como desktopCapturer + toJPEG(95)).
pub fn capture_display(id: u32) -> Result<String, String> {
    jpeg_data_url(capture(id)?, 95)
}

/// Miniaturas para el selector de pantallas.
pub fn list_screens() -> Vec<Value> {
    displays()
        .into_iter()
        .filter_map(|d| {
            let img = capture(d.id).ok()?;
            let thumb = image::imageops::thumbnail(&img, 420, (420 * d.height / d.width.max(1)).min(260));
            let mut png = Vec::new();
            DynamicImage::ImageRgba8(thumb).write_to(&mut Cursor::new(&mut png), ImageFormat::Png).ok()?;
            Some(json!({ "id": format!("screen:{}", d.id), "name": d.name, "thumbnail": format!("{PNG_PREFIX}{}", B64.encode(png)) }))
        })
        .collect()
}

/// Copia una imagen PNG al portapapeles.
pub fn copy_image(data_url: &str) -> Result<(), String> {
    let png = decode_png_data_url(data_url)?;
    let img = image::load_from_memory_with_format(&png, ImageFormat::Png).map_err(|e| e.to_string())?.to_rgba8();
    let (w, h) = img.dimensions();
    let mut cb = arboard::Clipboard::new().map_err(|e| e.to_string())?;
    cb.set_image(arboard::ImageData { width: w as usize, height: h as usize, bytes: img.into_raw().into() })
        .map_err(|e| e.to_string())
}

/// Copia texto al portapapeles.
pub fn copy_text(text: &str) -> Result<(), String> {
    arboard::Clipboard::new().and_then(|mut cb| cb.set_text(text.to_owned())).map_err(|e| e.to_string())
}

// ---------------------------------------------------------------- OCR

const PS_SCRIPT: &str = r#"param([string]$ImgPath)
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType=WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType=WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Foundation, ContentType=WindowsRuntime]
function Await($WinRtTask, $ResultType) {
  $asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0].MakeGenericMethod($ResultType)
  $netTask = $asTask.Invoke($null, @($WinRtTask))
  $netTask.Wait(-1) | Out-Null
  return $netTask.Result
}
$file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($ImgPath)) ([Windows.Storage.StorageFile])
$stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
$decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
$bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
if (-not $engine) { $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage((New-Object Windows.Globalization.Language('en-US'))) }
if (-not $engine) { throw 'No hay motor OCR disponible en Windows.' }
$res = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
$lines = @()
foreach ($l in $res.Lines) {
  $words = @()
  foreach ($w in $l.Words) { $r = $w.BoundingRect; $words += [pscustomobject]@{ t = $w.Text; x = $r.X; y = $r.Y; w = $r.Width; h = $r.Height } }
  $lines += [pscustomobject]@{ t = $l.Text; w = $words }
}
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
[Console]::Out.Write((([pscustomobject]@{ lines = $lines }) | ConvertTo-Json -Depth 6 -Compress))
"#;

/// Valor JSON → lista (PowerShell devuelve objetos sueltos en vez de listas de 1).
fn to_array(v: &Value) -> Vec<Value> {
    match v {
        Value::Array(a) => a.clone(),
        Value::Null => vec![],
        other => vec![other.clone()],
    }
}

/// Normaliza la salida JSON del OCR de Windows (PowerShell) a líneas y palabras.
pub fn normalize_ocr(raw: &str) -> Result<Value, String> {
    let trimmed = raw.trim();
    let parsed: Value = serde_json::from_str(if trimmed.is_empty() { "{}" } else { trimmed }).map_err(|e| e.to_string())?;
    let num = |v: &Value| v.as_f64().filter(|n| n.is_finite()).unwrap_or(0.0);
    let mut lines = Vec::new();
    for line in to_array(&parsed["lines"]) {
        let words: Vec<Value> = to_array(&line["w"])
            .iter()
            .map(|w| json!({
                "text": w["t"].as_str().unwrap_or("").trim(),
                "x": num(&w["x"]), "y": num(&w["y"]),
                "w": num(&w["w"]).max(0.0), "h": num(&w["h"]).max(0.0)
            }))
            .filter(|w| !w["text"].as_str().unwrap_or("").is_empty())
            .collect();
        let text = line["t"].as_str().map(str::to_owned)
            .unwrap_or_else(|| words.iter().filter_map(|w| w["text"].as_str()).collect::<Vec<_>>().join(" "))
            .trim().to_owned();
        if !text.is_empty() {
            lines.push(json!({ "text": text, "words": words }));
        }
    }
    let text = lines.iter().filter_map(|l| l["text"].as_str()).collect::<Vec<_>>().join("\n");
    Ok(json!({ "lines": lines, "text": text }))
}

#[cfg(not(windows))]
pub fn ocr(_data_url: &str) -> Result<Value, String> {
    Err("El reconocimiento de texto (OCR) solo está disponible en Windows.".into())
}

#[cfg(windows)]
pub fn ocr(data_url: &str) -> Result<Value, String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let png = decode_png_data_url(data_url)?;
    // Directorio privado con nombre no predecible.
    let nonce = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0);
    let dir = std::env::temp_dir().join(format!("klipex-ocr-{}-{nonce:x}", std::process::id()));
    std::fs::create_dir(&dir).map_err(|e| e.to_string())?;
    let result = (|| {
        let img = dir.join("image.png");
        let ps1 = dir.join("ocr.ps1");
        std::fs::write(&img, png).map_err(|e| e.to_string())?;
        std::fs::write(&ps1, format!("\u{feff}{}", PS_SCRIPT.replace('\n', "\r\n"))).map_err(|e| e.to_string())?;
        let out = std::process::Command::new("powershell.exe")
            .args(["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File"])
            .arg(&ps1)
            .arg(&img)
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .map_err(|e| e.to_string())?;
        if !out.status.success() {
            return Err(String::from_utf8_lossy(&out.stderr).trim().to_owned());
        }
        normalize_ocr(&String::from_utf8_lossy(&out.stdout))
    })();
    let _ = std::fs::remove_dir_all(&dir);
    result
}

// ---------------------------------------------------------------- sistema

/// Muestra el archivo en el explorador del sistema.
pub fn reveal(path: &std::path::Path) {
    #[cfg(windows)]
    let _ = std::process::Command::new("explorer").arg(format!("/select,{}", path.display())).spawn();
    #[cfg(target_os = "macos")]
    let _ = std::process::Command::new("open").arg("-R").arg(path).spawn();
    #[cfg(all(unix, not(target_os = "macos")))]
    if let Some(dir) = path.parent() {
        let _ = std::process::Command::new("xdg-open").arg(dir).spawn();
    }
}

/// Abre una URL en el navegador predeterminado.
/// Copia archivos al portapapeles como en el Explorador (Ctrl+C), para pegarlos con Ctrl+V
/// como adjuntos en Gmail u Outlook. Devuelve false si no se pudo.
pub fn copy_files_to_clipboard(paths: &[std::path::PathBuf]) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        if paths.is_empty() {
            return false;
        }
        let list = paths.iter().map(|p| format!("'{}'", p.display().to_string().replace('\'', "''"))).collect::<Vec<_>>().join(",");
        return std::process::Command::new("powershell")
            .args(["-NoProfile", "-NonInteractive", "-STA", "-Command", &format!("Set-Clipboard -LiteralPath {list}")])
            .creation_flags(0x0800_0000) // CREATE_NO_WINDOW
            .status()
            .is_ok_and(|s| s.success());
    }
    #[cfg(not(windows))]
    {
        let _ = paths;
        false
    }
}

pub fn open_url(url: &str) {
    #[cfg(windows)]
    let _ = std::process::Command::new("rundll32").args(["url.dll,FileProtocolHandler", url]).spawn();
    #[cfg(target_os = "macos")]
    let _ = std::process::Command::new("open").arg(url).spawn();
    #[cfg(all(unix, not(target_os = "macos")))]
    let _ = std::process::Command::new("xdg-open").arg(url).spawn();
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn ocr_single_line_object() {
        let r = normalize_ocr(r#"{"lines":{"t":"Hola","w":{"t":"Hola","x":1,"y":2,"w":3,"h":4}}}"#).unwrap();
        assert_eq!(r["text"], "Hola");
        assert_eq!(r["lines"][0]["words"][0]["x"], 1.0);
    }
    #[test]
    fn png_validator() {
        assert!(!is_png_data_url(&json!("data:image/png;base64,")));
        assert!(is_png_data_url(&json!("data:image/png;base64,iVBORw0KGgoAAAA=")));
    }
}
