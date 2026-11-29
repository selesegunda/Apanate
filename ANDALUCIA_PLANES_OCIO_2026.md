# ¡Apañate! – Conciertos por provincia (Agenda Cultural Andalucía)

## Alcance y cautelas

Se añade un **diagnóstico experimental sin escritura en D1**, aislado del cron actual. Las ocho páginas oficiales de **planes de ocio / conciertos 2026** son recopilaciones editoriales: no abarcan toda la oferta cultural ni necesariamente todos los eventos actuales. El lector de actividades por provincia que ya existía se mantiene sin cambios.

Rutas oficiales examinadas (24/11/2026):
- Almería: `/agenda-de-conciertos-en-almeria-2026-programacion-y-entradas`
- Cádiz: `/planes-de-ocio/agenda-de-conciertos-en-cadiz-2026-programacion-y-entradas`
- Córdoba: `/planes-de-ocio/agenda-de-conciertos-en-cordoba-2026-programacion-y-entradas`
- Granada: `/planes-de-ocio/agenda-de-conciertos-en-granada-2026-programacion-y-entradas`
- Huelva: `/agenda-de-conciertos-en-huelva-2026-programacion-y-entradas`
- Jaén: `/planes-de-ocio/conciertos-en-jaen-agenda-de-conciertos-festivales-y-espectaculos-mas-informacion-y`
- Málaga: `/planes-de-ocio/agenda-de-conciertos-en-malaga-2026-programacion-y-entradas`
- Sevilla: `/planes-de-ocio/agenda-de-conciertos-en-sevilla-2026-programacion-y-entradas`

Base: `https://www.juntadeandalucia.es/aaiicc/agendaculturaldeandalucia`

## Endpoints tras desplegar

- `GET /diagnostico/andalucia/planes-ocio?provincia=cadiz&offset=0&limit=5`
- `GET /diagnostico/andalucia/planes-ocio?provincia=cadiz&offset=5&limit=5`
- `GET /diagnostico/andalucia/planes-ocio/todas`

La ruta `todas` inspecciona secuencialmente las ocho páginas con **una sola ficha por provincia**. Se recomienda verificar primero una provincia y no invocar repetidamente el diagnóstico masivo. Cada petición devuelve `writesD1:false`. No hay API pública de escritura.

## Validaciones

1. No se considera gratuita una ficha sin precio. `priceStatus` será `desconocido`.
2. La provincia se intenta confirmar desde la ficha, no desde la página editorial que la enlaza; la página de Cádiz contiene al menos una ficha de Huelva.
3. Las rutas `/cultura/` y `/aaiicc/` del mismo evento se reducen a un mismo identificador.
4. Se obtienen fecha inicial, fecha final y horas detectables. **No se han convertido intervalos con varias horas en sesiones D1**: primero hay que verificar fechas y calendarios específicos.
5. La solicitud lee hasta 5 fichas y devuelve `nextOffset`; los errores de ficha no cancelan la muestra completa.
6. No se eliminan actividades ni se cambian cron, bindings ni tablas.

## Pruebas

`node --test test/andalucia-planes-ocio.test.mjs`

Las pruebas son con HTML de muestra. La revisión web confirmó la existencia y contenido visible de las ocho páginas, **pero no se ha ejecutado el Worker desplegado ni verificadas las ocho páginas a través de su fetch**. Al desplegar, verificar el JSON de los diagnósticos. Consultar las condiciones de reutilización y de acceso antes de activar cualquier importación programada.
