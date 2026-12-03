# Security Policy & Architecture

## Supported Versions

| Version | Supported |
| ------- | --------- |
| 1.0.x   | Yes       |

## Electron & Binary Hardening (Anti-Tampering / Anti-Backdoor)

ScreenShot applies defense-in-depth across its packaged executable, IPC layer, renderer views, update checker, and CI/CD pipeline:

1. **Electron Fuses (`build.electronFuses` in `package.json`)**:
   - `runAsNode: false` — Prevents external processes from abusing `ScreenShot.exe` as a Node.js interpreter via `ELECTRON_RUN_AS_NODE` (anti-LOLBin).
   - `enableNodeOptionsEnvironmentVariable: false` — Blocks code injection through `NODE_OPTIONS` or `NODE_EXTRA_CA_CERTS`.
   - `enableNodeCliInspectArguments: false` — Disables `--inspect` / `--inspect-brk` memory debugging in packaged builds.
   - `onlyLoadAppFromAsar: true` & `enableEmbeddedAsarIntegrityValidation: true` — Validates the embedded cryptographic integrity hash of `resources/app.asar` on startup and ignores loose `resources/app` folders, preventing local tampering in user-writable directories.
   - `enableCookieEncryption: true` — OS-level encryption for Chromium storage.

2. **Renderer Isolation & Zero-Exfiltration Firewall (`src/main.js` & `src/*.html`)**:
   - Every `BrowserWindow` enforces `sandbox: true`, `contextIsolation: true`, and `nodeIntegration: false`.
   - Strict Content Security Policy (`default-src 'none'; connect-src 'none'; object-src 'none'`) in every HTML view.
   - `session.defaultSession.webRequest.onBeforeRequest` cancels any non-local (`http:`/`https:`/`ws:`) request originating from renderer windows, guaranteeing captured screenshots can never leave the user's machine from the UI.
   - All web permissions (camera, microphone, notifications, geolocation), navigation (`will-navigate`), and popups (`setWindowOpenHandler`) are denied globally.
   - Every `ipcMain` listener validates that `event.senderFrame` originates from the bundled `src/` directory and validates payload types/sizes.

3. **Zero-Telemetry & Verified Updates (`src/updater.js`)**:
   - Automatic background update checks are **disabled by default** (`autoCheckUpdates: false`) — zero unsolicited network traffic on startup.
   - Update checks only query `https://api.github.com/repos/ManriqueRecinos/ScreenShot/releases/latest` and only accept asset URLs under `https://github.com/ManriqueRecinos/ScreenShot/releases/download/`.
   - Downloaded installers are written with exclusive creation (`wx`, `0o600`) inside the user's private profile directory, verified against `SHA256SUMS.txt` before use, and **never** executed silently (`/SILENT` is not used — the user explicitly reviews the verified SHA-256 hash and walks through the visible installer wizard).

4. **CI/CD Supply Chain Protections (`.github/workflows/`)**:
   - Build jobs run with read-only repository permissions (`contents: read`) and `persist-credentials: false`.
   - Dependency installation blocks lifecycle scripts (`pnpm install --frozen-lockfile --ignore-scripts`).
   - Releases and `SHA256SUMS.txt` are published exclusively via GitHub's native first-party `gh` CLI in an isolated job without third-party write actions.

## Reporting a Vulnerability

If you discover a security vulnerability, please **do not** open a public issue.
Report it privately via [GitHub Security Advisories](https://github.com/ManriqueRecinos/ScreenShot/security/advisories/new) or email `manrique.recinos23@gmail.com`.
