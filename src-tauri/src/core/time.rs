//! Fechas sin dependencias: sellos UTC para nombres de archivo y lectura de ISO 8601.

/// Días desde 1970-01-01 → (año, mes, día).
pub(crate) fn civil_from_days(z: i64) -> (i64, u32, u32) {
    let z = z + 719468;
    let era = z.div_euclid(146097);
    let doe = z - era * 146097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let m = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
    (yoe + era * 400 + if m <= 2 { 1 } else { 0 }, m, d)
}


/// Marca de tiempo UTC "AAAA-MM-DDTHH-MM-SS" (para nombres de archivo) o ISO 8601 si `iso`.
pub(crate) fn utc_stamp(iso: bool) -> String {
    let secs = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    let (y, m, d) = civil_from_days((secs / 86400) as i64);
    let t = secs % 86400;
    let (h, mi, s) = (t / 3600, (t / 60) % 60, t % 60);
    if iso { format!("{y:04}-{m:02}-{d:02}T{h:02}:{mi:02}:{s:02}Z") } else { format!("{y:04}-{m:02}-{d:02}T{h:02}-{mi:02}-{s:02}") }
}

/// Segundos Unix de una fecha ISO "AAAA-MM-DDTHH:MM:SS…".
pub(crate) fn parse_iso(s: &str) -> Option<i64> {
    let num = |a: usize, b: usize| s.get(a..b)?.parse::<i64>().ok();
    let (y, m, d, h, mi, se) = (num(0, 4)?, num(5, 7)?, num(8, 10)?, num(11, 13)?, num(14, 16)?, num(17, 19)?);
    let y2 = if m <= 2 { y - 1 } else { y };
    let era = y2.div_euclid(400);
    let yoe = y2 - era * 400;
    let mp = (m + 9) % 12;
    let doy = (153 * mp + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    Some((era * 146097 + doe - 719468) * 86400 + h * 3600 + mi * 60 + se)
}


/// Espera `ms` milisegundos sin bloquear el hilo asíncrono.
pub(crate) async fn tokio_sleep(ms: u64) {
    let _ = tauri::async_runtime::spawn_blocking(move || std::thread::sleep(std::time::Duration::from_millis(ms))).await;
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fechas_iso() {
        assert_eq!(parse_iso("1970-01-01T00:00:00Z"), Some(0));
        assert_eq!(parse_iso("2026-12-05T10:30:00Z"), Some(1_796_466_600));
        assert_eq!(parse_iso("2026-12-05T10:30:00.000Z"), Some(1_796_466_600));
        assert_eq!(parse_iso("basura"), None);
    }
}
