# Política de seguridad

## Versiones con soporte

| Versión | Soporte |
| :--- | :--- |
| 1.0.x | ✅ Correcciones de seguridad |
| < 1.0 (Electron) | ❌ Sin soporte; actualiza a la última versión |

## Reportar una vulnerabilidad

**No abras un issue público.** Repórtala en privado:

- [GitHub Security Advisories](https://github.com/ManriqueRecinos/Klipex/security/advisories/new) (preferido), o
- correo a `manrique.recinos23@gmail.com` con el asunto `[Klipex security]`.

Incluye la versión, el sistema operativo, los pasos para reproducirla y su impacto. Respondemos en un plazo de **7 días**, publicamos la corrección en una nueva release y te damos crédito en las notas si lo deseas.

## Arquitectura de seguridad

Klipex es una app [Tauri 2](https://tauri.app): un proceso principal en Rust (`src-tauri/`) y vistas en HTML/JS (`src/`) incrustadas en el ejecutable.

### 1. Superficie nativa mínima
- Las vistas solo llegan a Rust mediante dos comandos (`ipc_send` / `ipc_invoke`) y un comando binario para exportar video. Cada canal valida sus argumentos y puede limitarse a ventanas concretas (`require_from` en `src-tauri/src/app/ipc.rs`).
- Las capabilities (`src-tauri/capabilities/default.json`) solo permiten escuchar eventos y arrastrar ventanas, y solo a las ventanas propias de Klipex.
- Una Content Security Policy estricta (`src-tauri/tauri.conf.json`) se aplica a todas las vistas: sin scripts remotos, sin scripts en línea y sin conexiones salientes desde la interfaz.
- Los videos se sirven por el protocolo `klipex-media` con ids opacos confinados a la caché de la app, nunca con rutas `file://`.

### 2. Sin telemetría y con actualizaciones firmadas (`src-tauri/src/core/update.rs`)
- La búsqueda automática de actualizaciones está **desactivada por defecto**.
- Solo consulta `https://api.github.com/repos/ManriqueRecinos/Klipex/releases/latest` y solo descarga archivos bajo `https://github.com/ManriqueRecinos/Klipex/releases/download/`, siempre por HTTPS.
- `latest.json` se firma con Ed25519 en la CI. La clave privada solo existe en el secreto `UPDATE_SIGNING_KEY` del entorno protegido `release`; la clave pública va incrustada en la app. El manifiesto fija el tamaño y el SHA-256 del instalador, del portable y del parche delta.
- Un delta solo se aplica si el ejecutable actual coincide con el hash base firmado, y el resultado debe coincidir con el hash firmado de la nueva versión. Los archivos se vuelven a comprobar justo antes de usarse; cualquier diferencia cancela la actualización.

### 3. Cadena de suministro (`.github/workflows/`)
- Todos los binarios publicados se compilan en GitHub Actions desde una etiqueta `vX.Y.Z`; nunca se suben a mano.
- Las acciones de terceros están fijadas por SHA de commit y Dependabot las mantiene al día.
- Los jobs de compilación tienen permisos de solo lectura (`contents: read`) y `persist-credentials: false`.
- La release y `SHA256SUMS.txt` se publican con la CLI oficial `gh` en un job aislado, sin acciones de terceros con permisos de escritura.

### 4. Privacidad
Klipex no envía información a otros sistemas salvo que el usuario lo pida. Las capturas y videos se quedan en el equipo, y el reporte de errores solo prepara un correo que el usuario decide enviar.
