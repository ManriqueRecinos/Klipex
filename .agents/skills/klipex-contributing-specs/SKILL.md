---
name: "klipex-contributing-specs"
description: "Redirige los documentos de SpecKit de contribuidores externos hacia la carpeta specs-contributing/ en lugar de specs/."
---

# Regla de SpecKit para Contribuidores de Klipex

Cuando un contribuidor ejecute `/speckit-specify`, `/speckit-plan` o `/speckit-tasks` para proponer un cambio:

1. **Nunca** crees ni modifiques archivos dentro de `specs/`.
2. Crea la carpeta del cambio dentro de `specs-contributing/<###-nombre-feature>/`.
3. Antes de ejecutar los scripts de `.specify/scripts/powershell/`, exporta:
   ```powershell
   $env:SPECIFY_FEATURE_DIRECTORY = "specs-contributing/<###-nombre-feature>"
   ```
4. Guarda `spec.md`, `plan.md`, `tasks.md`, `research.md`, `data-model.md`, `quickstart.md` y `contracts/` dentro de esa carpeta `specs-contributing/<###-nombre-feature>/`.
