# Contrato: manifiesto de actualización `latest.json` (esquema 2)

Lo genera y firma `scripts/sign-manifest.js` en el job `publish` de `.github/workflows/release.yml`.
Lo verifica `core/update.rs::verify_manifest`.

```json
{
  "schema": 2,
  "version": "1.0.1",
  "minimumVersion": null,
  "releaseDate": "2026-12-05T12:00:00.000Z",
  "notesUrl": "https://github.com/ManriqueRecinos/Klipex/releases/tag/v1.0.1",
  "installer": { "name": "Klipex-Setup.exe", "size": 3600000, "sha256": "<64 hex>" },
  "portable":  { "name": "Klipex-Portable.exe", "size": 8192000, "sha256": "<64 hex>" },
  "delta": {
    "from": "1.0.0",
    "fromSha256": "<SHA-256 del Klipex-Portable.exe de 1.0.0>",
    "name": "Klipex-1.0.0-to-1.0.1.delta",
    "size": 279,
    "sha256": "<64 hex del parche>"
  }
}
```

## Firma
- `latest.json.sig`: firma Ed25519 de los bytes exactos de `latest.json`, en base64 (88 caracteres).
- Clave pública embebida en `PUBLIC_KEY_PEM` (`core/update.rs`). Se regenera con `scripts/update-keys.js`.
- Clave privada: solo en el secreto `UPDATE_SIGNING_KEY` del entorno protegido `release`. Sin ese secreto, la release se publica sin manifiesto y sin delta, y la app ofrece únicamente la descarga manual.

## Reglas de validación (fallar cerrado)
1. Firma válida con la clave embebida y `schema == 2`.
2. `version` semver, igual a la etiqueta `vX.Y.Z` y mayor que la instalada.
3. Nombres de archivo exactos.
   - `delta.name` debe ser `Klipex-{from}-to-{version}.delta`.
   - `from` tiene que ser menor que `version`.
4. Tamaño entre 1 B y 150 MB; SHA-256 en hexadecimal en minúsculas.
5. Las URLs se toman de los assets de la release y solo se aceptan si empiezan por `https://github.com/ManriqueRecinos/Klipex/releases/download/`.

## Uso en el cliente
| Situación | Descarga | Verificación |
| :--- | :--- | :--- |
| Exe actual (normalizado) = `delta.fromSha256` | parche | tamaño y SHA-256 del parche; resultado = `portable.sha256` |
| Versión instalada | `Klipex-Setup.exe` | tamaño, SHA-256 y nuevo hash justo antes de ejecutar `/S` |
| Portable | `Klipex-Portable.exe` | tamaño, SHA-256 y nuevo hash antes de reemplazar |
