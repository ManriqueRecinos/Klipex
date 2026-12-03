# Data Model: Instalador Inno Setup, Configuración Persistente y Actualizador (`005-desktop-installer-splash`)

## 1. `UserSettings` (`%APPDATA%\screenshot-rec\settings.json`)

| Campo | Tipo | Valor por Defecto | Regla de Validación |
|-------|------|-------------------|---------------------|
| `autoCheckUpdates` | `boolean` | `true` | Booleano; si es `true`, consulta GitHub Releases una vez tras el arranque (+10 s) sin enviar telemetría |
| `skippedVersion` | `string \| null` | `null` | Semver opcional (`X.Y.Z`) si el usuario pulsa "Omitir esta versión" en la comprobación automática |
| `lastUpdateCheckAt` | `string \| null` | `null` | Timestamp ISO-8601 de última consulta automática (mínimo intervalo 12 horas entre chequeos automáticos) |

> Al actualizar la aplicación sobre una instalación existente, `settings.json` se conserva intacto. Al desinstalar mediante Inno Setup, se pregunta explícitamente al usuario si desea conservar o eliminar `%APPDATA%\screenshot-rec`.

## 2. `UpdateReleaseManifest` (Respuesta parseada de GitHub Releases + `SHA256SUMS.txt`)

| Campo | Tipo | Origen | Regla de Validación |
|-------|------|--------|---------------------|
| `tagName` | `string` | `release.tag_name` | Debe coincidir con `/^v?\d+\.\d+\.\d+$/` |
| `version` | `string` | `tagName.replace(/^v/, '')` | Semver estrictamente mayor que `app.getVersion()` para ofrecer actualización |
| `htmlUrl` | `string` | `release.html_url` | URL `https://github.com/ManriqueRecinos/ScreenShot/releases/...` |
| `bodyMarkdown` | `string` | `release.body` | Texto resumen mostrado en diálogo de actualización (truncado a 800 caracteres si excede) |
| `installerAssetUrl` | `string` | `assets[].browser_download_url` | Debe usar esquema `https://` y corresponder a `ScreenShot-Setup.exe` en Windows |
| `sha256SumsUrl` | `string` | `assets[].browser_download_url` | URL `https://` del archivo `SHA256SUMS.txt` del mismo release |
| `expectedSha256` | `string` | Línea de `SHA256SUMS.txt` | Hexadecimal de 64 caracteres (`/^[a-f0-9]{64}$/i`); la instalación se aborta si no coincide con el hash local |

## 3. Secuencia de Pantallas del Asistente Inno Setup (`build/installer.iss`)

```text
[1. Idioma: Español / English]
      │
      ▼
[2. Bienvenida] (Nombre: ScreenShot, Versión: X.Y.Z, Descripción breve)
      │
      ▼
[3. Acuerdo de Licencia] (Muestra LICENSE MIT con radio/casilla "Acepto el acuerdo")
      │
      ▼
[4. Carpeta de Destino] (Default: %LOCALAPPDATA%\Programs\ScreenShot sin Admin, Examinar + espacio requerido)
      │
      ▼
[5. Tareas Adicionales] (☐ Crear acceso directo en Escritorio, ☑ Menú Inicio, ☐ Iniciar con Windows — CERO software extra)
      │
      ▼
[6. Resumen "Listo para instalar"] (Muestra carpeta destino y tareas seleccionadas)
      │
      ▼
[7. Progreso de Instalación] (Copia archivos, registra desinstalador, barra + botón Cancelar con Rollback automático)
      │
      ▼
[8. Finalización] (☑ Ejecutar ScreenShot ahora, ☐ Ver notas de la versión RELEASE_NOTES.md)
```
*(Nota sobre vista de Componentes: No aplica porque ScreenShot es un único binario cohesivo sin plugins ni módulos opcionales separables).*
