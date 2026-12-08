//! Grabación de video nativa (Windows.Graphics.Capture + Media Foundation vía `windows-capture`)
//! y archivos temporales de video.
//!
//! En Electron se grababa en una ventana oculta con MediaRecorder y `chromeMediaSourceId`.
//! WebView2 no tiene ese mecanismo (solo `getDisplayMedia`, con el selector del sistema), así
//! que aquí la captura y la codificación H.264/MP4 las hace Rust directamente:
//!  - pantalla completa o zona (recorte en CPU de cada fotograma),
//!  - límite de resolución (720p/1080p/nativa), fps y bitrate de los ajustes,
//!  - pausa sin huecos (se descuenta el tiempo en pausa de las marcas de tiempo).
//!
//! Los renderers solo conocen un id opaco (`klipex-<fecha>-<hex>.mp4`), nunca una ruta.

use std::path::{Path, PathBuf};
#[allow(unused_imports)]
use std::sync::atomic::{AtomicBool, AtomicI64, AtomicU64, Ordering};
#[allow(unused_imports)]
use std::sync::Arc;
#[allow(unused_imports)]
use std::time::{Duration, Instant};

#[cfg(windows)]
use windows_capture::capture::{CaptureControl, Context, GraphicsCaptureApiHandler};
#[cfg(windows)]
use windows_capture::encoder::{AudioSettingsBuilder, ContainerSettingsBuilder, VideoEncoder, VideoSettingsBuilder, VideoSettingsSubType};
#[cfg(windows)]
use windows_capture::frame::Frame;
#[cfg(windows)]
use windows_capture::graphics_capture_api::InternalCaptureControl;
#[cfg(windows)]
use windows_capture::monitor::Monitor;
#[cfg(windows)]
use windows_capture::settings::{
    ColorFormat, CursorCaptureSettings, DirtyRegionSettings, DrawBorderSettings, MinimumUpdateIntervalSettings, SecondaryWindowSettings, Settings,
};

#[allow(dead_code)]
type BoxError = Box<dyn std::error::Error + Send + Sync>;

#[cfg(windows)]
/// Captura del audio del sistema (WASAPI en modo loopback del dispositivo de salida).
mod audio {
    use std::collections::VecDeque;
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::Arc;
    use std::time::Duration;
    use wasapi::{initialize_mta, AudioClient, DeviceEnumerator, Direction, SampleType, StreamMode, WaveFormat};

    pub struct Loopback(AudioClient);
    // El cliente se crea en un apartamento MTA y solo lo usa el hilo de audio.
    unsafe impl Send for Loopback {}

    pub fn open_loopback() -> Result<Loopback, String> {
        let _ = initialize_mta();
        let device = DeviceEnumerator::new().and_then(|e| e.get_default_device(Direction::Render)).map_err(|e| e.to_string())?;
        let mut client = device.get_iaudioclient().map_err(|e| e.to_string())?;
        let format = WaveFormat::new(16, 16, SampleType::Int, super::AUDIO_RATE as usize, 2, None);
        let (default_period, _) = client.get_device_period().map_err(|e| e.to_string())?;
        client
            .initialize_client(&format, Direction::Capture, StreamMode::PollingShared { autoconvert: true, buffer_duration_hns: default_period * 4 }, None)
            .map_err(|e| e.to_string())?;
        Ok(Loopback(client))
    }

    pub fn run(lb: Loopback, stop: Arc<AtomicBool>, mut sink: impl FnMut(&mut VecDeque<u8>) -> Result<(), super::BoxError>) {
        let _ = initialize_mta();
        let client = lb.0;
        let Ok(capture) = client.get_audiocaptureclient() else { return };
        if client.start_stream().is_err() { return }
        let mut pcm: VecDeque<u8> = VecDeque::with_capacity(super::AUDIO_RATE as usize * super::AUDIO_BLOCK);
        while !stop.load(Ordering::Relaxed) {
            std::thread::sleep(Duration::from_millis(10));
            while let Ok(Some(n)) = capture.get_next_packet_size() {
                if n == 0 || capture.read_from_device_to_deque(&mut pcm).is_err() { break }
            }
            if let Err(e) = sink(&mut pcm) {
                eprintln!("[video] Audio descartado: {e}");
                break;
            }
        }
        let _ = client.stop_stream();
    }
}

/// Rectángulo en píxeles físicos relativo al monitor.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Rect {
    pub x: u32,
    pub y: u32,
    pub w: u32,
    pub h: u32,
}

#[derive(Clone, Debug)]
pub struct Options {
    pub monitor_id: u32,
    pub monitor_size: (u32, u32),
    pub region: Option<Rect>,
    pub fps: u32,
    pub bitrate: u32,
    pub max_size: Option<(u32, u32)>,
    pub path: PathBuf,
    /// Audio del sistema (lo que suena por el dispositivo de salida predeterminado).
    pub audio: bool,
}

#[allow(dead_code)]
const AUDIO_RATE: u32 = 48_000;
#[allow(dead_code)]
const AUDIO_BLOCK: usize = 4; // 16 bits × 2 canales

#[allow(dead_code)]
/// Datos compartidos entre el hilo de captura y quien controla la grabación.
pub struct Shared {
    opts: Options,
    out_size: (u32, u32),
    paused: AtomicBool,
    /// Tiempo total en pausa (unidades de 100 ns, como las marcas de Windows).
    paused_total: AtomicI64,
    frames: AtomicU64,
}

/// Bitrate para la calidad elegida.
pub fn bitrate_for(level: &str) -> u32 {
    match level {
        "low" => 1_500_000,
        "high" => 8_000_000,
        _ => 4_000_000,
    }
}

/// Resolución máxima para la opción elegida (None = nativa).
pub fn max_size_for(resolution: &str) -> Option<(u32, u32)> {
    match resolution {
        "720p" => Some((1280, 720)),
        "1080p" => Some((1920, 1080)),
        _ => None,
    }
}

/// Tamaño de salida: encaja en el límite manteniendo proporción y con lados pares (H.264).
pub fn output_size(src: (u32, u32), max: Option<(u32, u32)>) -> (u32, u32) {
    let (mut w, mut h) = (src.0 as f64, src.1 as f64);
    if let Some((mw, mh)) = max {
        let k = (mw as f64 / w).min(mh as f64 / h).min(1.0);
        w *= k;
        h *= k;
    }
    let even = |v: f64| ((v.round() as u32) / 2 * 2).max(2);
    (even(w), even(h))
}

/// Ajusta la zona al monitor y a lados pares. None si queda demasiado pequeña.
pub fn clamp_region(r: Rect, monitor: (u32, u32)) -> Option<Rect> {
    let x = r.x.min(monitor.0.saturating_sub(2));
    let y = r.y.min(monitor.1.saturating_sub(2));
    let w = r.w.min(monitor.0 - x) / 2 * 2;
    let h = r.h.min(monitor.1 - y) / 2 * 2;
    if w < 16 || h < 16 { None } else { Some(Rect { x, y, w, h }) }
}

/// Copia BGRA de arriba-abajo (sin relleno) a abajo-arriba escalando por vecino más cercano.
/// Media Foundation espera las filas en orden inverso en `send_frame_buffer`.
pub fn scale_flip_bgra(src: &[u8], sw: u32, sh: u32, dw: u32, dh: u32, out: &mut Vec<u8>) {
    out.resize((dw * dh * 4) as usize, 0);
    let row = (dw * 4) as usize;
    if sw == dw && sh == dh {
        for y in 0..dh as usize {
            let s = &src[y * row..(y + 1) * row];
            let d = (dh as usize - 1 - y) * row;
            out[d..d + row].copy_from_slice(s);
        }
        return;
    }
    let xs: Vec<usize> = (0..dw).map(|x| ((x as u64 * sw as u64 / dw as u64) as usize) * 4).collect();
    for y in 0..dh as usize {
        let sy = (y as u64 * sh as u64 / dh as u64) as usize;
        let srow = &src[sy * (sw as usize * 4)..(sy + 1) * (sw as usize * 4)];
        let d = (dh as usize - 1 - y) * row;
        for (x, sx) in xs.iter().enumerate() {
            out[d + x * 4..d + x * 4 + 4].copy_from_slice(&srow[*sx..*sx + 4]);
        }
    }
}

#[cfg(windows)]
struct Handler {
    shared: Arc<Shared>,
    encoder: Option<VideoEncoder>,
    last_ts: Option<i64>,
    /// (marca del primer fotograma, instante en que llegó): reloj para repetir fotogramas.
    clock: Option<(i64, Instant)>,
    /// Marca de salida del primer fotograma (origen de la línea de tiempo del audio).
    first_out: Option<i64>,
    audio_frames_sent: u64,
    scratch: Vec<u8>,
    out: Vec<u8>,
}

#[cfg(windows)]
impl Handler {
    /// Windows solo entrega fotogramas cuando algo cambia en pantalla. Para que el MP4 tenga
    /// ritmo constante (y dure lo mismo que la grabación) se repite el último fotograma.
    /// Muestras de audio que deberían haberse enviado hasta ahora (tiempo sin pausas desde el primer fotograma).
    fn expected_audio_frames(&self) -> Option<u64> {
        let ((t0, at), first) = (self.clock?, self.first_out?);
        let now = t0 + at.elapsed().as_nanos() as i64 / 100 - self.shared.paused_total.load(Ordering::Relaxed);
        Some(((now - first).max(0) as u64) * AUDIO_RATE as u64 / 10_000_000)
    }

    /// Envía audio capturado; rellena con silencio cuando no suena nada (WASAPI no entrega
    /// paquetes en silencio) para que el audio no se adelante ni se atrase respecto al video.
    fn push_audio(&mut self, pcm: &mut std::collections::VecDeque<u8>) -> Result<(), BoxError> {
        if self.shared.paused.load(Ordering::Relaxed) || self.clock.is_none() {
            pcm.clear();
            return Ok(());
        }
        let Some(expected) = self.expected_audio_frames() else { return Ok(()) };
        let queued = (pcm.len() / AUDIO_BLOCK) as u64;
        let behind = expected.saturating_sub(self.audio_frames_sent + queued);
        if behind > AUDIO_RATE as u64 / 10 {
            pcm.extend(std::iter::repeat_n(0u8, behind as usize * AUDIO_BLOCK));
        }
        // Nunca por delante del reloj: lo que sobre se queda para la siguiente vuelta (o se descarta).
        let allowed = expected.saturating_sub(self.audio_frames_sent) as usize;
        let n = ((pcm.len() / AUDIO_BLOCK).min(allowed)) * AUDIO_BLOCK;
        if n == 0 { return Ok(()) }
        let chunk: Vec<u8> = pcm.drain(..n).collect();
        if pcm.len() > AUDIO_RATE as usize * AUDIO_BLOCK {
            pcm.clear(); // más de 1 s acumulado: el dispositivo va por delante, se descarta
        }
        if let Some(enc) = self.encoder.as_mut() {
            enc.send_audio_buffer(&chunk, 0)?;
            self.audio_frames_sent += (n / AUDIO_BLOCK) as u64;
        }
        Ok(())
    }

    fn tick(&mut self) -> Result<(), BoxError> {
        if self.shared.paused.load(Ordering::Relaxed) { return Ok(()) }
        let (Some((t0, at)), Some(last), Some(enc)) = (self.clock, self.last_ts, self.encoder.as_mut()) else { return Ok(()) };
        let now = t0 + at.elapsed().as_nanos() as i64 / 100 - self.shared.paused_total.load(Ordering::Relaxed);
        let interval = 10_000_000 / self.shared.opts.fps.max(1) as i64;
        if now - last >= interval {
            enc.send_frame_buffer(&self.out, last + interval)?;
            self.last_ts = Some(last + interval);
            self.shared.frames.fetch_add(1, Ordering::Relaxed);
        }
        Ok(())
    }
}

#[cfg(windows)]
impl GraphicsCaptureApiHandler for Handler {
    type Flags = Arc<Shared>;
    type Error = BoxError;

    fn new(ctx: Context<Self::Flags>) -> Result<Self, Self::Error> {
        let shared = ctx.flags;
        let (w, h) = shared.out_size;
        let encoder = VideoEncoder::new(
            VideoSettingsBuilder::new(w, h).sub_type(VideoSettingsSubType::H264).bitrate(shared.opts.bitrate).frame_rate(shared.opts.fps),
            AudioSettingsBuilder::default().sample_rate(AUDIO_RATE).channel_count(2).bit_per_sample(16).disabled(!shared.opts.audio),
            ContainerSettingsBuilder::default(),
            &shared.opts.path,
        )?;
        Ok(Self { shared, encoder: Some(encoder), last_ts: None, clock: None, first_out: None, audio_frames_sent: 0, scratch: Vec::new(), out: Vec::new() })
    }

    fn on_frame_arrived(&mut self, frame: &mut Frame, _control: InternalCaptureControl) -> Result<(), Self::Error> {
        if self.shared.paused.load(Ordering::Relaxed) || self.encoder.is_none() {
            return Ok(());
        }
        let ts = frame.timestamp()?.Duration - self.shared.paused_total.load(Ordering::Relaxed);
        let interval = 10_000_000 / self.shared.opts.fps.max(1) as i64;
        if let Some(last) = self.last_ts {
            // Ritmo máximo = fps de los ajustes (Windows puede entregar más fotogramas).
            if ts - last < interval * 9 / 10 {
                return Ok(());
            }
        }
        let (fw, fh) = (frame.width(), frame.height());
        let region = match self.shared.opts.region {
            Some(r) if r.x + r.w <= fw && r.y + r.h <= fh => Some(r),
            Some(_) => return Ok(()), // cambio de resolución durante la grabación: se ignora el fotograma
            None => None,
        };
        let buffer = match region {
            Some(r) => frame.buffer_crop(r.x, r.y, r.x + r.w, r.y + r.h)?,
            None => frame.buffer()?,
        };
        let (sw, sh) = (buffer.width(), buffer.height());
        let pixels = buffer.as_nopadding_buffer(&mut self.scratch);
        let (dw, dh) = self.shared.out_size;
        scale_flip_bgra(pixels, sw, sh, dw, dh, &mut self.out);
        if let Some(enc) = self.encoder.as_mut() {
            enc.send_frame_buffer(&self.out, ts)?;
        }
        self.last_ts = Some(ts);
        if self.clock.is_none() {
            self.clock = Some((ts + self.shared.paused_total.load(Ordering::Relaxed), Instant::now()));
            self.first_out = Some(ts);
        }
        self.shared.frames.fetch_add(1, Ordering::Relaxed);
        Ok(())
    }

    fn on_closed(&mut self) -> Result<(), Self::Error> {
        Ok(())
    }
}

#[cfg(windows)]
pub struct Recording {
    control: Option<CaptureControl<Handler, BoxError>>,
    callback: Arc<parking_lot::Mutex<Handler>>,
    shared: Arc<Shared>,
    started: Instant,
    pause_started: Option<Instant>,
    pacer_stop: Arc<AtomicBool>,
    pacer: Option<std::thread::JoinHandle<()>>,
    audio_stop: Arc<AtomicBool>,
    audio_thread: Option<std::thread::JoinHandle<()>>,
}

/// Resultado de una grabación terminada.
pub struct Finished {
    pub path: PathBuf,
    pub frames: u64,
    pub duration: Duration,
}

#[cfg(windows)]
fn find_monitor(id: u32) -> Result<Monitor, String> {
    let all = Monitor::enumerate().map_err(|e| e.to_string())?;
    all.into_iter()
        .find(|m| m.as_raw_hmonitor() as usize as u32 == id)
        .or_else(|| Monitor::primary().ok())
        .ok_or_else(|| "Monitor no encontrado".into())
}

#[cfg(windows)]
impl Recording {
    pub fn start(opts: Options) -> Result<Self, String> {
        let monitor = find_monitor(opts.monitor_id)?;
        let audio_stop = Arc::new(AtomicBool::new(false));
        let mut audio_client = None;
        if opts.audio {
            match audio::open_loopback() {
                Ok(c) => audio_client = Some(c),
                Err(e) => eprintln!("[video] Sin audio del sistema: {e}"),
            }
        }
        let opts = Options { audio: audio_client.is_some(), ..opts };
        let src = opts.region.map_or(opts.monitor_size, |r| (r.w, r.h));
        let out_size = output_size(src, opts.max_size);
        let fps = opts.fps.clamp(5, 60);
        let shared = Arc::new(Shared {
            opts: Options { fps, ..opts },
            out_size,
            paused: AtomicBool::new(false),
            paused_total: AtomicI64::new(0),
            frames: AtomicU64::new(0),
        });
        let interval = Duration::from_micros(1_000_000 / fps as u64);
        // `custom`: pedir el intervalo mínimo del ritmo de fotogramas. Algunas versiones de Windows
        // lo rechazan ("Setting a minimum update interval is not supported"); el pacer ya fija los
        // fotogramas, así que el intervalo del sistema se puede dejar en su valor predeterminado.
        let make = |border, shared: Arc<Shared>, custom: bool| {
            let min_interval = if custom { MinimumUpdateIntervalSettings::Custom(interval) } else { MinimumUpdateIntervalSettings::Default };
            Settings::new(
                monitor,
                CursorCaptureSettings::WithCursor,
                border,
                SecondaryWindowSettings::Default,
                min_interval,
                DirtyRegionSettings::Default,
                ColorFormat::Bgra8,
                shared,
            )
        };
        // Sin el borde amarillo de Windows 11; en Windows 10 esa opción no existe y se usa la predeterminada.
        let control = Handler::start_free_threaded(make(DrawBorderSettings::WithoutBorder, shared.clone(), true))
            .or_else(|_| Handler::start_free_threaded(make(DrawBorderSettings::Default, shared.clone(), true)))
            .or_else(|_| Handler::start_free_threaded(make(DrawBorderSettings::WithoutBorder, shared.clone(), false)))
            .or_else(|_| Handler::start_free_threaded(make(DrawBorderSettings::Default, shared.clone(), false)))
            .map_err(|e| format!("No se pudo iniciar la captura: {e}"))?;
        let callback = control.callback();
        let pacer_stop = Arc::new(AtomicBool::new(false));
        let pacer = {
            let (cb, stop) = (callback.clone(), pacer_stop.clone());
            std::thread::spawn(move || {
                while !stop.load(Ordering::Relaxed) {
                    std::thread::sleep(interval / 2);
                    if let Err(e) = cb.lock().tick() {
                        eprintln!("[video] Fotograma repetido fallido: {e}");
                    }
                }
            })
        };
        let audio_thread = audio_client.map(|client| {
            let (cb, stop) = (callback.clone(), audio_stop.clone());
            std::thread::spawn(move || audio::run(client, stop, move |pcm| cb.lock().push_audio(pcm)))
        });
        Ok(Self { control: Some(control), callback, shared, started: Instant::now(), pause_started: None, pacer_stop, pacer: Some(pacer), audio_stop, audio_thread })
    }

    /// Alterna pausa. Devuelve el nuevo estado.
    pub fn toggle_pause(&mut self) -> bool {
        match self.pause_started.take() {
            Some(since) => {
                let ticks = since.elapsed().as_nanos() as i64 / 100;
                self.shared.paused_total.fetch_add(ticks, Ordering::Relaxed);
                self.shared.paused.store(false, Ordering::Relaxed);
                false
            }
            None => {
                self.shared.paused.store(true, Ordering::Relaxed);
                self.pause_started = Some(Instant::now());
                true
            }
        }
    }

    /// Detiene la captura y cierra el MP4. Bloquea hasta que el codificador termina.
    pub fn stop(mut self) -> Result<Finished, String> {
        let mut paused = Duration::from_nanos(self.shared.paused_total.load(Ordering::Relaxed) as u64 * 100);
        if let Some(since) = self.pause_started.take() {
            paused += since.elapsed();
        }
        self.pacer_stop.store(true, Ordering::Relaxed);
        self.audio_stop.store(true, Ordering::Relaxed);
        if let Some(a) = self.audio_thread.take() {
            let _ = a.join();
        }
        if let Some(p) = self.pacer.take() {
            let _ = p.join();
        }
        if let Some(control) = self.control.take() {
            control.stop().map_err(|e| format!("Error al detener la captura: {e}"))?;
        }
        let encoder = self.callback.lock().encoder.take();
        if let Some(enc) = encoder {
            enc.finish().map_err(|e| format!("Error al cerrar el video: {e}"))?;
        }
        Ok(Finished {
            path: self.shared.opts.path.clone(),
            frames: self.shared.frames.load(Ordering::Relaxed),
            duration: self.started.elapsed().saturating_sub(paused),
        })
    }
}

/// En Linux y macOS todavía no hay captura de video nativa.
#[cfg(not(windows))]
pub struct Recording;

#[cfg(not(windows))]
impl Recording {
    pub fn start(_opts: Options) -> Result<Self, String> {
        Err("La grabación de video de momento solo está disponible en Windows.".into())
    }
    pub fn toggle_pause(&mut self) -> bool {
        false
    }
    pub fn stop(self) -> Result<Finished, String> {
        Err("Sin grabación".into())
    }
}

// ---------------------------------------------------------------- archivos de video

/// Id opaco de video (klipex-….mp4), nunca una ruta.
pub fn is_video_id(id: &str) -> bool {
    let Some(stem) = id.strip_prefix("klipex-").and_then(|s| s.strip_suffix(".mp4")) else { return false };
    (1..=80).contains(&stem.len()) && stem.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-')
}

/// Ruta confinada a la caché para un id válido.
pub fn resolve(cache: &Path, id: &str) -> Result<PathBuf, String> {
    if !is_video_id(id) { return Err("Id de video inválido".into()) }
    Ok(cache.join(id))
}

/// Id nuevo de video con sello de tiempo.
pub fn new_id(stamp: &str) -> String {
    let n = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.subsec_nanos()).unwrap_or(0) ^ std::process::id();
    format!("klipex-{stamp}-{:06x}.mp4", n & 0xFF_FFFF)
}

/// Parsea `bytes=a-b` contra un tamaño. Devuelve (inicio, fin inclusivo).
pub fn parse_range(header: &str, size: u64) -> Option<(u64, u64)> {
    let spec = header.trim().strip_prefix("bytes=")?.split(',').next()?.trim();
    let (a, b) = spec.split_once('-')?;
    if size == 0 { return None }
    let (start, end) = if a.is_empty() {
        let n: u64 = b.parse().ok()?;
        (size.saturating_sub(n), size - 1)
    } else {
        let s: u64 = a.parse().ok()?;
        let e = if b.is_empty() { size - 1 } else { b.parse::<u64>().ok()?.min(size - 1) };
        (s, e)
    };
    if start > end || start >= size { None } else { Some((start, end)) }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tamanos_de_salida() {
        assert_eq!(output_size((3840, 2160), Some((1920, 1080))), (1920, 1080));
        assert_eq!(output_size((1000, 501), None), (1000, 500));
        assert_eq!(output_size((800, 600), Some((1920, 1080))), (800, 600));
        assert_eq!(output_size((2560, 1600), Some((1280, 720))), (1152, 720));
    }

    #[test]
    fn zonas() {
        assert_eq!(clamp_region(Rect { x: 10, y: 10, w: 101, h: 51 }, (1920, 1080)), Some(Rect { x: 10, y: 10, w: 100, h: 50 }));
        assert_eq!(clamp_region(Rect { x: 1900, y: 0, w: 500, h: 500 }, (1920, 1080)), Some(Rect { x: 1900, y: 0, w: 20, h: 500 }));
        assert_eq!(clamp_region(Rect { x: 0, y: 0, w: 4, h: 4 }, (1920, 1080)), None);
    }

    #[test]
    fn volteo_y_escalado() {
        // 2x2: filas [A B] [C D] → abajo-arriba [C D] [A B]
        let px = |v: u8| [v, v, v, 255];
        let src: Vec<u8> = [px(1), px(2), px(3), px(4)].concat();
        let mut out = vec![];
        scale_flip_bgra(&src, 2, 2, 2, 2, &mut out);
        assert_eq!(out, [px(3), px(4), px(1), px(2)].concat());
        scale_flip_bgra(&src, 2, 2, 1, 1, &mut out);
        assert_eq!(out, px(1).to_vec());
    }

    #[test]
    fn ids_y_rangos() {
        assert!(is_video_id("klipex-2026-12-05T10-00-00-abc123.mp4"));
        for bad in ["klipex-../x.mp4", "klipex-a.webm", "x.mp4", "klipex-.mp4", "klipex-a/b.mp4"] {
            assert!(!is_video_id(bad), "{bad}");
        }
        assert_eq!(parse_range("bytes=0-", 100), Some((0, 99)));
        assert_eq!(parse_range("bytes=10-19", 100), Some((10, 19)));
        assert_eq!(parse_range("bytes=-10", 100), Some((90, 99)));
        assert_eq!(parse_range("bytes=200-", 100), None);
        assert!(resolve(Path::new("C:/c"), "../evil").is_err());
    }
}

#[cfg(windows)]
/// Prueba real (no corre en CI): `cargo test grabacion_real -- --ignored --nocapture`.
#[cfg(test)]
mod real {
    use super::*;

    #[test]
    #[ignore]
    fn grabacion_real() {
        let m = Monitor::primary().unwrap();
        let (w, h) = (m.width().unwrap(), m.height().unwrap());
        for (name, region) in [("full", None), ("zona", Some(Rect { x: 100, y: 100, w: 640, h: 360 }))] {
            let path = std::env::temp_dir().join(format!("klipex-test-{name}.mp4"));
            let _ = std::fs::remove_file(&path);
            let mut rec = Recording::start(Options {
                monitor_id: m.as_raw_hmonitor() as usize as u32, monitor_size: (w, h), region,
                fps: 30, bitrate: 4_000_000, max_size: Some((1920, 1080)), path: path.clone(), audio: true,
            }).unwrap();
            std::thread::sleep(Duration::from_millis(1200));
            rec.toggle_pause();
            std::thread::sleep(Duration::from_millis(500));
            rec.toggle_pause();
            std::thread::sleep(Duration::from_millis(1000));
            let done = rec.stop().unwrap();
            let size = std::fs::metadata(&path).map(|m| m.len()).unwrap_or(0);
            println!("{name}: {} fotogramas, {:?}, {} bytes, {}", done.frames, done.duration, size, path.display());
            assert!(size > 1000);
        }
    }
}
