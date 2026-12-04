# Data Model: `videoSettings`

| Campo | Tipo | Default | Descripción |
| :--- | :--- | :--- | :--- |
| `videoSettings.resolution` | `'720p' \| '1080p' \| 'native'` | `'1080p'` | Resolución máxima de captura |
| `videoSettings.fps` | `15 \| 30 \| 60` | `30` | Cuadros por segundo |
| `videoSettings.bitrate` | `'low' \| 'medium' \| 'high'` | `'medium'` | Bitrate (`1.5`, `4` u `8` Mbps) |
| `videoSettings.audio` | `'none' \| 'mic' \| 'system'` | `'none'` | Fuente de audio opcional |
