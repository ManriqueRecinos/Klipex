# Security Policy

## Supported Versions

| Version | Supported |
| ------- | --------- |
| 1.0.x   | Yes       |

## Electron Security Model

This application follows Electron security best practices:
- `contextIsolation: true` is enabled on all `BrowserWindow` instances.
- `nodeIntegration: false` is enforced on all renderer processes.
- IPC communication is strictly scoped through `src/preload.js` using `contextBridge`.
- No remote code execution or external network requests are performed.

## Reporting a Vulnerability

If you discover a security vulnerability, please **do not** open a public issue.
Instead, report it privately via GitHub Security Advisories or email `manrique.recinos23@gmail.com`.
