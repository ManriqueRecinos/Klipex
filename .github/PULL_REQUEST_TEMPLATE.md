## Descripción
Qué cambia este Pull Request y por qué.

## Tipo de cambio
- [ ] Corrección (`fix`)
- [ ] Funcionalidad (`feat`)
- [ ] Documentación / CI / refactor

## Checklist
- [ ] El PR va hacia la rama `dev`
- [ ] `pnpm test` y `pnpm test:rust` pasan
- [ ] `cargo clippy --all-targets -- -D warnings` sin avisos
- [ ] Textos nuevos traducidos en los cuatro idiomas (`src/shared/locales/`)
- [ ] Canales IPC nuevos validan sus argumentos y usan `require_from`; sin cambios en CSP ni capabilities (o justificados abajo)
- [ ] Sin telemetría, conexiones de red nuevas ni dependencias sin justificar
- [ ] Spec en `specs-contributing/<cambio>/` (si es una funcionalidad o un cambio importante)

## Capturas o video (si cambia algo visible)
