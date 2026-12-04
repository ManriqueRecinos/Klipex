# Contracts: IPC Video Recording

- `video:getSources` (`invoke`) → retorna lista de pantallas disponibles (`id`, `name`).
- `video:saveRecording` (`invoke`, `ArrayBuffer`) → guarda el archivo `.webm` en `Videos/Klipex` y retorna `{ ok, filePath }`.
- `video:status` (`send`/`on`) → notifica `{ recording: boolean, elapsedMs: number }` a `toolbar.html`.
