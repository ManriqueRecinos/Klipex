//! Genera el parche delta de klipex.exe para la release (lo usa la CI).
//! Uso: cargo run --release --example make_delta -- <exe anterior> <exe nuevo> <parche de salida>
fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let [old, new, out] = args.as_slice() else {
        eprintln!("uso: make_delta <exe anterior> <exe nuevo> <parche>");
        std::process::exit(2);
    };
    let (old, new) = (std::fs::read(old).expect("exe anterior"), std::fs::read(new).expect("exe nuevo"));
    let patch = klipex_lib::core::update::make_delta(&old, &new).expect("bsdiff");
    std::fs::write(out, &patch).expect("escribir parche");
    println!("parche: {} bytes (exe nuevo: {} bytes)", patch.len(), new.len());
}
