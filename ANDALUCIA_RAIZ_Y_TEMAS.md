# Agenda Cultural de Andalucía · raíz + temáticas (¡Apañate!)

Este módulo **no se limita a conciertos**. Se basa en los catálogos públicos de la propia agenda:

- `https://www.juntadeandalucia.es/aaiicc/agendaculturaldeandalucia/`
- `https://www.juntadeandalucia.es/aaiicc/agendaculturaldeandalucia/actividades/por-temas`
- `https://www.juntadeandalucia.es/aaiicc/agendaculturaldeandalucia/planes-de-ocio/por-temas`

El catálogo permite descubrir las temáticas que publica la Junta: infantil y juvenil, cine y audiovisual, cursos y formación, espectáculos, exposiciones, fiestas y tradiciones, flamenco, libros y literatura, y monumentos/espacios culturales.

## Diagnósticos añadidos (GET, solo lectura)

- `/diagnostico/andalucia/raiz?origen=raiz`
- `/diagnostico/andalucia/raiz?origen=actividades&offset=0&limit=5`
- `/diagnostico/andalucia/raiz?origen=planes&offset=0&limit=5`
- `/diagnostico/andalucia/raiz?origen=actividades&page=1&detalle=1`
- `/diagnostico/andalucia/tema?ruta=actividades/por-temas/exposiciones&detalle=1`
- `/diagnostico/andalucia/tema?ruta=planes-de-ocio/por-temas/fiestas-y-tradiciones&detalle=1`

`detalle=1` descarga un máximo de cinco fichas (o planes) por petición; no consulta fichas sin esa opción. Las peticiones se procesan una detrás de otra. `page` explora el parámetro de paginación, pero el comportamiento de paginación real debe verificarse en el Worker desplegado. Las listas `events`/`plans` son descubrimientos de la página consultada, **no el total de toda Andalucía**.

La raíz y las categorías no proporcionan una provincia fiable para todos los enlaces: solo una ficha detallada podrá confirmar la provincia. El precio desconocido no significa gratuito. Las listas temáticas pueden repetir eventos de otros catálogos; la deduplicación definitiva deberá usar el enlace/slug canónico de la ficha.

**No hay escrituras a D1, modificaciones del cron, importaciones automáticas ni cambios en la web principal.** Tras verificar rutas y condiciones de reutilización, el paso siguiente es hacer recorrido paginado controlado con cursores, deduplicación de fichas y filtrado por fecha/precio, antes de activar persistencia.
