# Málaga · instalación en selesegunda/Apanate

Descomprime el ZIP en la raíz del repositorio. Mantén las carpetas existentes. Se añaden herramientas/malaga y .github/workflows/malaga-captacion.yml. Se sustituye functions/api/planes-gratis.js a partir de la versión de main consultada el 21 de diciembre de 2026. Si la API ha cambiado, revisa el diff antes de sustituirla.

Si usas GitHub web, sube los archivos de herramientas/malaga y functions/api a sus rutas y por último malaga-captacion.yml dentro de .github/workflows. La carpeta .github puede estar oculta. No subas el ZIP ni el informe de prueba como archivos del sitio.

## Puesta en marcha

El flujo se activa al subir esos archivos a main o master, manualmente en Actions o los lunes a las 05:15 UTC. Reutiliza los secretos CLOUDFLARE_API_TOKEN y CLOUDFLARE_ACCOUNT_ID y las variables SEVILLA_D1_DATABASE_ID y SEVILLA_D1_DATABASE_NAME. Pages debe tener ACTIVIDADES_DB vinculado a esa misma base en producción. No copies credenciales en el repositorio.

Comprueba en Actions la ejecución Málaga · captación provincial. Descarga el artefacto malaga-captacion y revisa resumen.json, actividades.json e importar.sql. La última consulta de D1 muestra el inventario no vencido. En la web, el diagnóstico de Málaga deberá incluir D1:malaga_captacion. Si falta la tabla o no hay resultados, se intenta la consulta municipal directa. Con MALAGA_D1_READ_ENABLED=0 en Pages y un nuevo despliegue puedes desactivar la lectura de la tabla. Para parar las escrituras desactiva este flujo en Actions.

## Límites

La ventana incluye hoy y los 34 días siguientes. Se conserva temporalmente lo que desaparece de la fuente por si falla la descarga. Las fichas no renovadas dejan de mostrarse tras 14 días. Los registros vencidos se limpian después de 7 días. La importación de Wrangler utiliza la misma base y puede interrumpir brevemente otras consultas. Solo modifica la tabla malaga_captacion y su índice.

Los programas pueden solaparse con sus sesiones. No todos los días de un intervalo tienen actividad. Un listado con precio desconocido se conserva como pendiente. Las visitas habituales tienen una fecha de revisión manual, generalmente el 20 de marzo de 2027. Actualiza revisadas.json tras comprobar las condiciones. La fecha de captación no certifica que se hayan revisado de nuevo esos enlaces.

No hay OCR semanal de carteles ni descarga general del directorio nacional. Las fichas revisadas proceden de una selección de fuentes. Los importadores web dependen de la estructura de sus respectivas agendas. Ante un cambio revisa las fuentes sin fichas y los errores de resumen.json. La agenda municipal del año entrante puede no estar publicada aún.

## Prueba local desde la raíz, sin escribir en Cloudflare

```sh
python -m pip install "lxml>=5,<7"
python herramientas/malaga/prueba.py
node herramientas/malaga/prueba.mjs
python herramientas/malaga/semanal.py
```
