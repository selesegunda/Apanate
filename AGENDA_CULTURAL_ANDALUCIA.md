# Agenda Cultural de Andalucía: lector HTML (versión segura)

## Qué cambia

- `src/agenda-cultural-andalucia.js`: normalización limitada de texto UTF-8 mal interpretado, lectura de hasta 5 fichas por llamada, parámetro `offset` para continuar una página sin perder el resto, y persistencia del desplazamiento **solo si el operador invoca** `collectAgendaCultural(db)`.
- `test/agenda-cultural-mejoras.test.mjs`: pruebas sin conexión de codificación, precios, fechas y lectura de 12 enlaces en lotes 5+5+2.
- El endpoint existente `/diagnostico/andalucia/agenda-cultural?provincia=sevilla&page=0` **continúa siendo de solo lectura**. El `scheduled` existente y la recogida de la API andaluza no se han modificado.

## Limitaciones antes de producción

1. No activar `collectAgendaCultural` en el cron ni escribir en D1 hasta revisar las condiciones de reutilización de la fuente y validar las fichas.
2. La página contiene enlaces relacionados que no siempre pertenecen a la provincia seleccionada: la provincia asignada por el lector es la solicitada, no está contrastada con una ubicación estructurada de cada ficha. Es necesario mejorar esta asociación antes de publicar actividades.
3. El parámetro `page` **no está confirmado como paginación consecutiva**. En una consulta pública, `page=1` mostró eventos más antiguos que `page=0`. No se ha automatizado su recorrido. El cursor persistente mantiene `pagina=0`.
4. Los precios y fechas pueden faltar, y algunas fichas tienen varias sesiones. Se conservan los `null`; la detección de todas las sesiones sigue pendiente.
5. `extractLinks` puede incluir enlaces a actividades relacionadas del HTML. El total de enlaces no equivale necesariamente al número de actividades del listado.
6. La utilidad `fixEncoding` repara casos habituales de mojibake completos, pero no es un decodificador HTML universal.
7. Se mantiene el límite de cinco fichas por consulta para ser prudentes con la web pública.

## Pruebas

`node --test test/agenda-cultural.test.mjs test/agenda-cultural-mejoras.test.mjs`

`npm test` en el ZIP suministrado falla en `test/integracion.test.mjs`, debido a que requiere un archivo que **no existe en el ZIP**: `/mnt/data/index 2.js`. El resto de pruebas locales pasaron.

## Avance siguiente: comprobación provincial y diagnóstico con offset (23-11-2026)

- `parseDetail` ahora devuelve `province` **solo cuando se reconoce una provincia en la ubicación de la ficha previa a su primera fecha**, `listingProvince` (provincia solicitada) y `provinceMatch` (`coincide`, `otra_provincia` o `sin_confirmar`). No utiliza el pie de página de la Agenda, que incluye Sevilla, como prueba de ubicación.
- Una ficha del listado de Sevilla puede estar realmente en Almería. Las fichas con provincia confirmada de otra provincia mantienen **su ubicación real**. Las fichas `sin_confirmar` se omiten en el método opcional de persistencia D1; se siguen mostrando en el diagnóstico para revisión. El lector puede seguir teniendo falsos negativos si la dirección no se encuentra antes de la fecha o la ficha usa otra estructura HTML.
- El endpoint de solo lectura acepta `?provincia=sevilla&page=0&offset=0`, `offset=5`, `offset=10`... y devuelve `siguiente_desplazamiento`, `quedan_en_pagina`, `fichas_provincia_sin_confirmar`, `fichas_de_otra_provincia` y `provincia_confirmada`/`provincia_del_listado` por actividad.
- Sigue existiendo el límite de cinco fichas por petición; no se modifica el cron, ni se activa D1, ni se hace una descarga masiva. Si los enlaces del listado varían entre peticiones, `offset` puede producir duplicados/omisiones; por tanto conviene comparar IDs y preparar un cursor estable antes de hacer ingesta real.
- `node --test` sin `test/integracion.test.mjs`: **88 pruebas superadas** en este paquete. La prueba de integración excluida requiere `/mnt/data/index 2.js`, que no viene en el archivo recibido.
- El aviso legal de la propia Agenda Cultural prohíbe las consultas que sobrecarguen el servicio o accesos no autorizados: https://www.juntadeandalucia.es/cultura/agendaculturaldeandalucia/aviso-legal. **No equivale a una licencia explícita de reutilización masiva**; confirmar condiciones antes de publicar/importar sistemáticamente.

### Ejemplos de diagnóstico en un Worker desplegado

`GET /diagnostico/andalucia/agenda-cultural?provincia=sevilla&page=0&offset=0`

`GET /diagnostico/andalucia/agenda-cultural?provincia=sevilla&page=0&offset=5`

Cambiar `provincia` entre `almeria`, `cadiz`, `cordoba`, `granada`, `huelva`, `jaen`, `malaga`, `sevilla`. No se han probado en vivo las ocho provincias desde este entorno: las pruebas de código son locales con HTML simulado.
