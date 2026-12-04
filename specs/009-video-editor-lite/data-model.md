# Data Model: `VideoLayer`

| Campo | Tipo | Descripción |
| :--- | :--- | :--- |
| `id` | `string` | Identificador único de la capa |
| `type` | `'arrow' \| 'rect' \| 'text' \| 'blur'` | Tipo de elemento |
| `startTime` | `number` | Segundo de aparición |
| `endTime` | `number` | Segundo de desaparición |
| `color` | `string` | Color hex |
| `coords` | `object` | Coordenadas normalizadas (`x`, `y`, `w`, `h` o `x1,y1,x2,y2`) |
| `text` | `string?` | Texto si `type === 'text'` |
