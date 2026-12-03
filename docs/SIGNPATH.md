# Guía Breve: Firma Digital Gratuita con SignPath Foundation

**ScreenShot** ya tiene su instalador (`build/installer.iss`) y su pipeline de GitHub Actions (`.github/workflows/release.yml`) preparados para aplicar firma Authenticode con sello de tiempo RFC 3161 mediante [**SignPath Foundation**](https://about.signpath.io/product/open-source), que otorga certificados gratuitos de código a proyectos open-source verificables.

---

## 1. Requisitos que este repositorio ya cumple

- Licencia OSI aprobada (**MIT** en [LICENSE](../LICENSE)).
- Cero adware, telemetría ni software empaquetado de terceros.
- Compilación 100% reproducible desde el código fuente público en GitHub Actions (`windows-latest`), sin binarios precompilados subidos manualmente.
- Política de seguridad pública en [SECURITY.md](../SECURITY.md).

## 2. Pasos para solicitar la firma en SignPath Foundation

1. **Crear solicitud Open Source**:
   - Ingresa a https://signpath.org/ y completa el formulario *Apply for a free Open Source account* indicando el repositorio `https://github.com/ManriqueRecinos/ScreenShot`.
2. **Agregar el aviso de atribución en `README.md`** *(cuando sea aprobado)*:
   - SignPath pide añadir una línea en el README:
     > *Free code signing provided by [SignPath.io](https://signpath.io/), certificate by [SignPath Foundation](https://signpath.org/).*
3. **Configurar el proyecto en el panel de SignPath**:
   - Crea el proyecto con slug `screenshot` conectado a tu repositorio de GitHub y al workflow `.github/workflows/release.yml`.
   - Define una *Artifact Configuration* que firme tanto los `.exe` internos de `ScreenShot-Setup.exe` (Inno Setup es soportado nativamente por SignPath para inspección y firma profunda) como `ScreenShot-Portable.exe`, con sello de tiempo habilitado.
   - Crea la política de firma `release-signing` restringida a tags `v*` de la rama `main`.
4. **Activar el paso en GitHub**:
   - En tu repositorio de GitHub ve a **Settings → Secrets and variables → Actions**:
     - Secret: `SIGNPATH_API_TOKEN`
     - Variable: `SIGNPATH_ORGANIZATION_ID`
   - Descomenta el bloque `Submit installer to SignPath Foundation` en [release.yml](../.github/workflows/release.yml).

## 3. Alternativa con certificado propio (`.pfx`)

Si en algún momento cuentas con un archivo `.pfx` propio, basta con definir dos secretos en GitHub Actions sin tocar código:
- `WINDOWS_PFX_BASE64` (el archivo `.pfx` codificado en Base64)
- `WINDOWS_PFX_PASSWORD` (su contraseña)

El workflow aplicará automáticamente `signtool.exe` con servidor de sello de tiempo `http://timestamp.digicert.com` (`SHA-256`) tanto al desinstalador como a `ScreenShot-Setup.exe`.
