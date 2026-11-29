# ¡Apañate! · Fase 3 · Andalucía (diagnóstico, sin importación)

Este paquete reproduce la estructura **raíz** del repositorio privado `apanate-importador`. Incluye el código existente de Castilla y León y añade **solo una consulta de diagnóstico de Andalucía**.

## Qué se cambia

- `src/index.js`: importa el módulo de diagnóstico y añade la ruta de lectura `/diagnostico/andalucia`. La lógica de recogida, el `scheduled()` y el esquema D1 de Castilla y León no se alteran.
- `src/andalucia-diagnostico.js`: consulta **solo** `/count` y `/openapi.json` de la API oficial andaluza. No descarga `/all` ni escribe datos en D1.
- `andalucia-diagnostico.test.js`: pruebas aisladas con respuestas simuladas.
- `normalizacion.test.js`: corrige la ruta relativa de importación en el test que estaba en la raíz (`./src/index.js`).
- `wrangler.jsonc` y `package.json` se preservan exactamente del ZIP que facilitaste.

## Qué se sabe y qué no

La API oficial está documentada en:
https://www.juntadeandalucia.es/datosabiertos/portal/dataset/agenda-de-eventos-organizados-por-la-junta-de-andalucia

Descarga completa documentada:
https://datos.juntadeandalucia.es/api/v0/schedule/all?format=json

No ha sido posible consultar la respuesta real desde este entorno. **No es aún un conector que importe actividades**. Esta comprobación es necesaria para conocer la estructura real antes de mapearla al esquema D1 común sin inventar datos de precio o municipio.

## Publicación (solo con aprobación del propietario)

1. Revisar los cambios.
2. En GitHub, subir los archivos incluidos conservando las rutas (sin carpeta contenedora). Como `main` está conectado al Worker, cada commit puede desplegarse inmediatamente.
3. Visitar `https://TU-WORKER.workers.dev/diagnostico/andalucia` y compartir el JSON de diagnóstico. `Visit` en Cloudflare da la base de la URL.
4. Comprobar también `/estado` para verificar que Castilla y León continúa funcionando.
5. Con la forma de la respuesta y las rutas reales, preparar la importación **separada por fuente** a las tablas existentes y probarla antes de activarla.

El diagnóstico expone exclusivamente los nombres de los campos y rutas de una fuente pública, está cacheado durante una hora y no permite escrituras. No se necesita instalar programas ni utilizar una terminal.
