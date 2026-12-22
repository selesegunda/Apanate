# ¡Sal corriendo! — descargador de carreras populares

Este paquete **solo añade el captador y su workflow**. No cambia Planes gratis, el catálogo de museos, las captaciones provinciales, ni las tablas D1. No requiere claves API.

## GitHub
1. Descomprimir en la raíz de Apanate, incluidas las carpetas ocultas `.github`.
2. En Actions, abrir **¡Sal corriendo! · Descarga de carreras** y pulsar **Run workflow**.
3. Descargar el artefacto `sal-corriendo`. Se repite los lunes (06:25 UTC).
4. Los ficheros que genera son:
   - `carreras-revision.json`: candidatos de todas las fuentes consultadas para revisar.
   - `carreras-publicables.json`: solo registros de fuentes con licencia o permiso de reutilización activo.
   - `resumen.json`: recuentos, fallos de fuente y ubicaciones que requieren revisión; una fuente sin respuesta no significa que la provincia carezca de carreras.

El workflow no publica ni modifica automáticamente la web. El artefacto es la entrada para la integración posterior; no se debe publicar el fichero de revisión como si tuviera licencia abierta.

## Fuentes y particularidades

- **Federación Española de Atletismo (RFEA)**: exportación XLSX pública del calendario por temporada; descarga el año actual y los años que entren en el intervalo. Solo Ruta, Cross y Trail Running; se excluyen pruebas propias de campeonatos sin indicación de carrera popular, cancelaciones y aplazamientos. Es un calendario federativo, no un registro exhaustivo de carreras populares. Los enlaces son al calendario oficial y no se confunden con inscripciones. No se verificó licencia abierta de la compilación, por lo que queda para revisión.
- **Ayuntamiento de Madrid**: JSON de próximas carreras urbanas y XLSX del calendario anual. Datos abiertos CC BY 4.0, con enlace y atribución al municipio. El calendario anual puede estar desactualizado (en esta comprobación contenía 2025). No se interpreta el indicador municipal de gratuidad de la actividad como inscripción gratuita para corredores.
- **Agenda Runner**: adaptador ICS para Valencia, Alicante, Murcia y Almería, desactivado por defecto. Los calendarios son públicos, pero el proveedor conserva los derechos sobre la compilación. Activar únicamente cuando se haya obtenido autorización de reutilización.
- **INE**: relación de 8.132 municipios a 1 de enero de 2026, con su provincia. Se usa para resolver la ubicación de las carreras de forma conservadora. Los lugares ambiguos o extranjeros no se adjudican a una provincia arbitraria. Se preserva el nombre publicado por la fuente.

Los portales comerciales/agregadores adicionales no se conectan por ahora, al no disponer de un feed de reutilización verificado. El diseño permite añadir nuevos adaptadores y fuentes sin alterar la agenda existente.

## Permisos de reutilización (opcional)

Solo cuando se disponga del permiso correspondiente, configurar en GitHub Settings → Secrets and variables → Actions → Variables:

- `RFEA_REUTILIZACION=1`: permite incluir los hechos estructurados del calendario federativo en el fichero publicable.
- `AGENDA_RUNNER_REUTILIZACION=1`: activa la captación y publicación de los cuatro ICS.

No es necesario definir estas variables para ejecutar el descargador con sus valores iniciales.

## Ejecución local
```bash
python -m pip install -r herramientas/carreras/requirements.txt
python herramientas/carreras/descargar.py
python -m unittest discover -s herramientas/carreras -p 'test_*.py'
```
Por defecto, desde hoy hasta 365 días adelante (Europe/Madrid). Para fijar el intervalo:
```bash
python herramientas/carreras/descargar.py --desde 2026-12-22 --hasta 2027-12-31
```

Cada ficha contiene título, fechas ISO, municipio, provincia, modalidad, distancias identificadas, precio y estado, URL de origen e inscripción diferenciadas, atribución, licencia, estado de revisión y un identificador estable. Los valores que no aporta la fuente se dejan vacíos o pendientes. La deduplicación es conservadora y no mezcla datos pendientes de autorización dentro de los publicables. No almacena carteles, descripciones copiadas ni datos de inscritos.
