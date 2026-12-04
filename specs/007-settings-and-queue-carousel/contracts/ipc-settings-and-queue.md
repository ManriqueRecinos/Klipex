# Contracts: IPC Channels (Settings & Queue)

## Settings IPC
- `settings:get` (`invoke`) → retorna `AppSettings` actual.
- `settings:update` (`invoke`, `partialSettings`) → valida, persiste en `settings.json`, re-registra `globalShortcut` si cambió `captureShortcut` y emite `settings:updated` a todas las ventanas.
- `settings:open` (`send`) → abre o enfoca la ventana `settings.html`.

## Queue Carousel IPC
- `queue:list` (`invoke`) → retorna `QueueItem[]` ordenado por `createdAt` ascendente.
- `queue:open` (`send`) → abre o enfoca la ventana flotante `queue.html`.
- `queue:edit` (`invoke`, `id`) → carga el `QueueItem` en `editor.html` y enfoca el editor.
- `queue:remove` (`invoke`, `id`) → elimina el `QueueItem` de la cola y emite `queue:updated` a `toolbar.html` y `queue.html`.
