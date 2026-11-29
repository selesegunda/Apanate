# Agenda Cultural Andalucía — un único sitio, todas las categorías

La página «Agenda de conciertos en Cádiz 2026» **NO es otra fuente**: es un plan editorial de la propia Agenda Cultural de Andalucía. Su contenido se descubre del catálogo de planes cuando aparezca enlazado, igual que espectáculos, exposiciones, talleres y demás temáticas.

GET `/diagnostico/andalucia/catalogo-unificado?temas=3&planes=4`

El diagnóstico de solo lectura consulta ambos catálogos generales, hasta 3 páginas de temática y 4 fichas de planes (presupuesto configurable con `temas=0..5` y `planes=0..8`). Extrae y deduplica enlaces de eventos; no consulta fichas individuales y no escribe en D1. Las páginas de Cádiz pueden no estar entre los primeros planes publicados o dejar de figurar por orden editorial: no se garantiza rastreo completo con esta muestra.

Esta función está diseñada para probar descubrimiento de cualquier categoría, NO para publicarse ni certificarse como recolector completo. Falta completar paginación/carga más, cursores, validación de datos de ficha, reintentos y autorización de reutilización antes de añadirla al cron con escritura D1. Mantener la API actual de Andalucía y el resto de importadores sin cambios.
