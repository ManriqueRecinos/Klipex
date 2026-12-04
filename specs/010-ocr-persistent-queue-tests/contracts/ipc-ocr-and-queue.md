# Contracts: IPC OCR

- `ocr:extract` (`invoke`, `dataUrl`) → extrae texto de la imagen PNG, lo copia al portapapeles (`clipboard.writeText`) y retorna `{ ok, text, error? }`.
