# Security Policy & Architecture

## Supported Versions

| Version | Supported |
| ------- | --------- |
| 1.0.x   | Yes       |

## Application Hardening

Klipex is a [Tauri 2](https://tauri.app) app: a Rust main process (`src-tauri/`) and plain HTML/JS views (`src/renderer/`) embedded in the executable.

1. **Minimal native surface**:
   - The views only reach Rust through two commands (`ipc_send` / `ipc_invoke`) and one binary command for video export. Each channel validates its arguments and can be restricted to specific windows (`require_from` in `src-tauri/src/lib.rs`).
   - Tauri capabilities (`src-tauri/capabilities/default.json`) grant only event listening and window dragging, and only to Klipex's own window labels.
   - A strict Content Security Policy (`src-tauri/tauri.conf.json`) applies to every view: no remote scripts, no inline scripts, no outbound connections from the UI.
   - Recorded videos are served through the `klipex-media` protocol using opaque ids confined to the app cache, never `file://` paths.

2. **Zero-Telemetry & Signed Updates (`src-tauri/src/update.rs`)**:
   - Automatic background update checks are **disabled by default** (`autoCheckUpdates: false`).
   - Update checks only query `https://api.github.com/repos/ManriqueRecinos/Klipex/releases/latest` and only download assets under `https://github.com/ManriqueRecinos/Klipex/releases/download/` (HTTPS only).
   - `latest.json` is signed with Ed25519 in CI (private key only in the protected `UPDATE_SIGNING_KEY` secret; the public key is embedded in the app). It pins the size and SHA-256 of the installer, the portable executable and the optional delta patch.
   - A delta patch is only applied when the running executable matches the signed base hash, and the patched result must match the signed hash of the new executable. Files are re-hashed right before they are used; any mismatch aborts the update.

3. **CI/CD Supply Chain Protections (`.github/workflows/`)**:
   - Build jobs run with read-only repository permissions (`contents: read`) and `persist-credentials: false`.
   - Releases and `SHA256SUMS.txt` are published exclusively via GitHub's native first-party `gh` CLI in an isolated job without third-party write actions.

## Reporting a Vulnerability

If you discover a security vulnerability, please **do not** open a public issue.
Report it privately via [GitHub Security Advisories](https://github.com/ManriqueRecinos/Klipex/security/advisories/new) or email `manrique.recinos23@gmail.com`.
