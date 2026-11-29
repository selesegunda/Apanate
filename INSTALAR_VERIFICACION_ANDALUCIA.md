# Instalación de la prueba real de Andalucía (Cloudflare)

Este ZIP contiene el repositorio `apanate-importador` completo, con una nueva ruta **solo lectura**. NO habilita el rastreo HTML masivo ni escrituras nuevas de Andalucía. Se conserva el cron existente de Castilla y León y la API andaluza.

## Integración

1. En tu repositorio `apanate-importador`, integrar el contenido de la carpeta `apanate-importador-main/` conservando otros archivos propios. Lo importante son `src/index.js`, `src/andalucia-paginacion-probe.js` y los módulos existentes referenciados. Si el repositorio ya coincide con esta versión, puedes usar el contenido completo.
2. Antes de desplegar, ejecutar `npm install` y `npm test` si usas entorno local. Una prueba antigua `test/integracion.test.mjs` requiere un archivo externo ausente; la prueba nueva y las del lector HTML sí pasan.
3. Comprobar que `ANDALUCIA_HTML_IMPORT_ENABLED` **no** está definida como `1` en Cloudflare. Esta variable solo controla el nuevo importador HTML. El diagnóstico funciona sin ella.
4. Desplegar mediante el procedimiento de GitHub / Cloudflare que ya utilices. **No cambies el binding D1 `DB`, el ID de la base ni el cron**.
5. Abrir:
   https://apanate-importador.jlherrero2013.workers.dev/diagnostico/andalucia/paginacion?provincia=sevilla&pages=3
6. La respuesta `pagesRead`, `uniqueEventLinks`, `stopReason` y `pages[].nextPage` identifica si Cloudflare puede leer las páginas sucesivas. `fetch_error` muestra un problema de red/origen. `no_next_link` puede indicar fin de listado o un enlace AJAX no detectado; NO significa automáticamente cobertura total.

Otras provincias: sustituir `sevilla` por `almeria`, `cadiz`, `cordoba`, `granada`, `huelva`, `jaen` o `malaga`. `pages` acepta 1, 2 o 3 para limitar carga.

La ruta nueva no realiza escrituras a D1. Esta entrega **no certifica** la extracción completa de las ocho provincias, ni autoriza reutilización de contenido de terceros. El siguiente paso para activar la importación es medir el resultado real y resolver cualquier paginación Ajax identificada.
