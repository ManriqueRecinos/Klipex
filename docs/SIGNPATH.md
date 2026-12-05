# Firma de código con SignPath Foundation

[SignPath Foundation](https://signpath.org) da certificados Authenticode gratuitos a proyectos open source. Esta guía resume qué cumple ya Klipex y cómo activar la firma.

## 1. Requisitos de SignPath y estado

| Requisito | Estado |
| :--- | :--- |
| Licencia OSI sin cláusulas comerciales | ✅ MIT ([LICENSE](../LICENSE)) |
| Repositorio público y mantenido | ✅ Público; releases activas |
| Sin malware, adware ni software de terceros incluido | ✅ |
| Binarios compilados desde el código en CI | ✅ [`release.yml`](../.github/workflows/release.yml) desde etiquetas `vX.Y.Z` |
| *Code signing policy* publicada | ✅ Sección en el [README](../README.md#code-signing-policy) |
| Roles del equipo (committers, reviewers, approvers) | ✅ En la misma sección |
| Declaración de privacidad | ✅ README y [SECURITY.md](../SECURITY.md) |
| MFA en las cuentas con acceso al repositorio y a SignPath | ⚠️ Activar en GitHub (Settings → Password and authentication) |
| Ramas protegidas para el código que se firma | ⚠️ Protege `dev` (o la rama de releases): PR obligatorio y sin force-push |
| Uso real y reputación del proyecto | ⚠️ Necesita usuarios, descargas y estrellas antes de solicitarlo |
| Metadatos del binario (producto, versión, copyright) | ✅ Los pone Tauri desde `tauri.conf.json` |

## 2. Solicitud
1. Rellena el formulario de [signpath.org/apply](https://signpath.org/apply) con `https://github.com/ManriqueRecinos/Klipex`.
2. Cuando lo aprueben, cambia la frase del README a: *Free code signing provided by SignPath.io, certificate by SignPath Foundation.*

## 3. Configuración en SignPath
1. Proyecto con slug `klipex`, conectado al repositorio y como *trusted build system* GitHub Actions.
2. *Artifact configuration* que firme:
   - `Klipex-Portable.exe` (PE),
   - `Klipex-Setup.exe` (instalador NSIS) y el `klipex.exe` que lleva dentro.
3. Política `release-signing` limitada a etiquetas `v*` creadas desde `dev`, con aprobación manual.

## 4. Integración en la CI
1. En GitHub, **Settings → Secrets and variables → Actions**: secreto `SIGNPATH_API_TOKEN` y variable `SIGNPATH_ORGANIZATION_ID`.
2. En el job de Windows de `release.yml`, tras compilar y **antes** de generar el delta y `latest.json`:
   - subir los `.exe` como artefacto,
   - firmarlos con `signpath/github-action-submit-signing-request` (fijada por SHA),
   - reemplazar los `.exe` por los firmados.
3. El delta y los hashes de `latest.json` deben calcularse sobre los binarios **ya firmados**, porque el actualizador compara el SHA-256 del ejecutable instalado.

## 5. macOS
La firma y notarización de Apple requieren una cuenta de Apple Developer de pago; SignPath no la cubre.
