# ¡Apañate! — Andalucía, cola automatizada (fase de integración)

## Qué se ha incorporado

Un único recolector para la Agenda Cultural de Andalucía, tomando como semillas
los dos catálogos globales (`actividades/por-temas` y `planes-de-ocio/por-temas`)
y los listados de las ocho provincias. Las páginas temáticas y la agenda de
conciertos en Cádiz son parte de la misma fuente, no fuentes independientes.

- Cola D1 propia `andalucia_html_queue` y cursor implícito por URL.
- Una petición HTML por cron de 15 minutos, descubrimiento de temas, planes y fichas.
- Reintentos crecientes ante fallos; bloqueo tras cuatro fallos consecutivos.
- Recarga diaria de listados y cada tres días de fichas.
- Se guarda únicamente cuando fecha y provincia se han confirmado; precios sin
  identificar quedan como `null`, nunca como gratis.
- Los eventos se deduplican por URL canónica (`/aaiicc` y `/cultura`).
- La importación HTML **no está activa por defecto**. Los importadores de API
  Andalucía y JCyL quedan sin cambios.

## Restricciones que impiden considerarlo aún certificado

1. Falta comprobar la autorización de extracción y reutilización continuada de
   la fuente oficial.
2. El botón «Cargar más» puede usar una petición AJAX distinta de `?page=N`.
   La cola descubre enlaces visibles de la primera página y otras páginas solo
   cuando la paginación clásica devuelva nuevas fichas. **No se afirma cobertura
   exhaustiva** hasta verificar la petición real de «Cargar más».
3. Las fichas con ubicación ambigua o fecha no explícita no se publican.
4. No se ha probado el Worker desplegado ni la tasa real de eventos válidos.
5. No se automatiza el borrado de cancelaciones; la web pública deberá filtrar
   las sesiones caducadas. Un cambio de sesión puede requerir reconciliación.
6. No se usa navegador headless ni se sortean restricciones de acceso.

## Despliegue gradual

1. Integrar este ZIP en `apanate-importador` sin sustituir archivos ajenos.
2. Ejecutar `node --test test/andalucia-html-auto.test.mjs`.
3. Desplegar con la variable `ANDALUCIA_HTML_IMPORT_ENABLED` **sin definir**.
   En este estado, el nuevo recolector no crea tablas ni hace peticiones.
4. Consultar `GET /diagnostico/andalucia/html-estado` para verificar que
   `enabled:false`; inicialmente `available:false` es normal.
5. Tras comprobar legalidad, paginación y pruebas del Worker, configurar la
   variable explícita `ANDALUCIA_HTML_IMPORT_ENABLED=1` para habilitar el cron.
   Solo a partir de entonces habrá escritura en D1 y nuevas tareas.
6. Consultar la misma ruta para ver estados de cola y `storedEvents`.

Si aparecen fallos persistentes, quedan aislados (`blocked`) sin detener JCyL
ni la API andaluza. La recuperación de un elemento bloqueado tras un cambio
real de origen requiere intervención, coherente con el criterio del proyecto.

## Pruebas

`node --test test/andalucia-html-auto.test.mjs` verifica semillas, alias,
seguridad de URLs, deduplicación, rechazo de datos no fiables y apagado total.
La batería heredada contiene `test/integracion.test.mjs`, que depende de
`/mnt/data/index 2.js` (archivo no incluido en la entrega) y compara el cron
contra un código externo de una versión anterior; por ello no pasa en este ZIP.
