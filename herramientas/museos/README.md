# Directorio nacional de museos y colecciones
Los archivos de este paquete se integran en la raíz de Apanate, conservando sus rutas. No hace falta crear tablas D1, configurar claves ni modificar las captaciones provinciales o sus workflows.

- El KML adjuntado por Sele procede del Centro de Descargas del IGN/CNIG; el dato de origen es el Directorio de Museos y Colecciones de España (Ministerio de Cultura). CC BY 4.0: https://creativecommons.org/licenses/by/4.0/
- Catálogo: https://centrodedescargas.cnig.es/CentroDescargas/museos
- 1.540 identificadores oficiales, de las 50 provincias y las dos ciudades autónomas; otras 30 fichas previamente revisadas que no se han asociado a un identificador nacional.
- El KML no proporciona tarifas ni horarios. Los precios que no se han verificado quedan como pendientes, no como gratis. Se conservan las condiciones previamente revisadas.
- La agenda temporal excluye únicamente registros recurrentes cuyo título, municipio y provincia coinciden con una ficha permanente; no elimina exposiciones, sesiones, talleres, visitas guiadas ni rutas por el mero hecho de mencionar un museo.
- Los filtros de ubicación y precio afectan al catálogo, no el intervalo de fechas. Al abrir la pestaña de museos se muestran todos los precios por defecto.
- No se automatiza la descarga del KML: el portal exige verificación interactiva. Cuando haya una actualización, descarga el KML y ejecuta desde la raíz:
  `python3 herramientas/museos/importar.py /ruta/Museos_y_Colecciones.kml`
  Revisa los cambios de `planes-gratis/museos-directorio.json` y `functions/api/planes-gratis.js` y súbelos a GitHub juntos. Los datos revisados se conservan en `accesos-revisados.json`.
- Prueba específica: `node --test tests/museos-permanentes.test.mjs`.
