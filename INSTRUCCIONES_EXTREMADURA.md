# ¡Apañate! · Extremadura: diagnóstico seguro (sin importación)

Este ZIP reproduce la **raíz** del repositorio `selesegunda/apanate-importador`, con todos los archivos de código proporcionados y sus pruebas. La nueva versión **no importa eventos extremeños**, no modifica la base D1 y no altera las funciones programadas de Castilla y León ni Andalucía.

## Modificaciones reales
- `src/extremadura-diagnostico.js`: NUEVO. Comprueba en paralelo tres fuentes públicas: API de la Diputación de Cáceres, calendario de Badajoz y buscador de agenda de la Junta. Informa códigos HTTP, formatos, campos de una muestra de Cáceres y señales de paginación. No devuelve cuerpos de fichas ni HTML.
- `src/index.js`: solo se añade una importación y la ruta de lectura `GET /diagnostico/extremadura`. **El cron y los recolectores existentes permanecen idénticos.**
- `test/extremadura-diagnostico.test.js`: NUEVO. Pruebas con respuestas simuladas.
- Se preservan `wrangler.jsonc`, `package.json`, los tres archivos existentes `src` y los tests entregados (el de Andalucía del directorio `test` conserva esa ruta).

## Precauciones
- La API de Cáceres tiene parámetros de fecha con valores predeterminados: una llamada sin fechas no equivale a recogida sin límites. La ruta de diagnóstico solo toma una muestra (`per_page=1`).
- Badajoz y Junta: HTML, sin suponer que los indicadores de la página permitan descargar todos los eventos; no se extraen fechas todavía.
- Las 3 fuentes deben investigarse en vivo desde Cloudflare antes de escribir filas. Sin programación de importación extremeña hasta confirmar rutas, licencias/condiciones y esquema real.
- GitHub está conectado a Cloudflare: **subir archivos provoca despliegue automático**. No publicar sin revisar. Hacer copia del repositorio actual.

## Pruebas locales
`npm test` (Node.js, sin base de datos). Los tests usan simulaciones: no validan la conectividad real de las fuentes.

## Tras desplegarlo tú
Visitar `https://apanate-importador.jlherrero2013.workers.dev/diagnostico/extremadura` y copiar el resultado JSON. Si esa URL no es la asignada al Worker, abrir **Visit** en Cloudflare y añadir `/diagnostico/extremadura`.
También comprobar `/estado` y Observability > Logs para Castilla y León y Andalucía.

**No se ha ejecutado ningún cambio remoto sobre GitHub ni Cloudflare.**
