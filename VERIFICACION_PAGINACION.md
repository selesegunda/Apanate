# Verificación de paginación de Agenda Cultural Andalucía

## Evidencia obtenida (29-11-2026)

- En `https://www.juntadeandalucia.es/cultura/agendaculturaldeandalucia/actividades/por-provincia/sevilla?page=0`, la página publicada muestra inicialmente 10 actividades, el contador «238 Actividades» y el enlace «Cargar más» hacia `?page=1`.
- No se ha conseguido descargar el contenido de `?page=1` desde el entorno de comprobación: las consultas agotaron el tiempo de respuesta. Por tanto **no se ha demostrado todavía la recuperación integral de las 238 actividades**.
- Para los catálogos generales de `aaiicc` tampoco se ha confirmado todavía el esquema de paginación real: las solicitudes expiraron.

## Cambio introducido

- `findNextAgendaPage` extrae la URL publicada en el enlace «Cargar más»/«Siguiente». Solo se permite `https` al dominio oficial, misma sección y un número `page` superior al actual.
- `discoverAgendaTasks` incluye la URL siguiente en la cola persistente solamente si el documento proporciona el enlace; no genera `page=N+1` a ciegas.
- Se admite el mismo mecanismo para catálogos temáticos cuando publiquen tal enlace, sin asumir que todos lo hagan.
- Se mantiene la importación HTML desactivada por defecto. No hay escritura en producción.

## Próxima comprobación imprescindible

Ejecutar desde el Worker de Cloudflare las páginas de Sevilla `page=0`, `page=1` y las sucesivas, confirmar que cambia el contenido y llega al final; repetir con los catálogos generales y las otras siete provincias. Medir fichas únicas y duplicados. Verificar permisos de reutilización antes de activar la importación.
