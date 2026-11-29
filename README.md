# ¡Apañate! · Recolector automático de actividades

Repositorio privado e independiente de la web ¡Apañate!. Este Worker recopila los eventos de la agenda cultural de Castilla y León en Cloudflare D1. **No cambia el sitio web.**

## Qué hace

- Consulta la API pública de la Junta de Castilla y León sin filtros de precio, provincia, municipio ni fecha.
- Recorre la agenda por páginas de 100 registros. En cada ejecución programada procesa una página; conserva el progreso para reanudar si falla una consulta.
- Guarda eventos y sesiones en las cuatro tablas de D1 **que ya se crearon** (`fuentes`, `eventos`, `sesiones`, `importaciones`). La tabla auxiliar `estado_recoleccion` se crea automáticamente al comenzar.
- Actualiza registros existentes sin duplicarlos gracias a las claves de D1. Conserva todos los campos originales en JSON.
- Cada 15 minutos comprueba si queda trabajo: después de una vuelta completa espera seis horas antes de empezar otra. Las ejecuciones de espera apenas realizan operaciones.
- La URL pública del Worker solo permite consultar el estado (`/estado`); **no permite disparar importaciones**, editar ni consultar los datos originales.
- No borra automáticamente registros ausentes de la API. Al mostrar planes, la futura web deberá excluir las fechas caducadas, y se podrá añadir una política de archivado.

## Antes de conectar el repositorio a Cloudflare

**Falta un dato imprescindible**: el UUID de la base D1 `apanate-actividades`.

1. En Cloudflare, entra en **Storage & databases → D1 → apanate-actividades**.
2. Copia el campo **Database ID** (identificador UUID, no una contraseña).
3. En GitHub, edita `wrangler.jsonc` y sustituye `PON_AQUI_EL_ID_DE_TU_D1` por ese identificador, sin cambiar el resto.
4. En Cloudflare abre el Worker **existente** `apanate-importador`, entra en **Settings → Builds** (o **Connect to Git**, según tu interfaz) y selecciona el repositorio privado `apanate-importador`.
5. Comprueba que el proyecto apunta a la rama `main`, directorio raíz `/`, y que el comando de despliegue es `npx wrangler deploy`. La configuración debe conservar `name: apanate-importador`, el vínculo D1 `DB`, y el cron.
6. **No conectes automáticamente el despliegue hasta comprobar el ID correcto y revisar los permisos de la aplicación GitHub de Cloudflare**. Es distinto de conectar GitHub con ChatGPT.
7. Tras la primera programación, visita la URL del Worker con `/estado` para comprobar progreso. La primera vuelta completa puede necesitar varias ejecuciones; con 573 registros, unas seis páginas (si el volumen no cambia).

> Cloudflare almacena y ejecuta los registros. GitHub solo almacena el **código**, no las actividades ni las contraseñas.

## Limitaciones reales de esta versión

- Se ha validado el formato de los **573 registros descargados por el usuario**, pero todavía **no se ha podido comprobar la llamada remota desde Cloudflare**. Si la API respondiera de otra forma, se ajustará el conector sin modificar D1.
- Usa la paginación `offset` de OpenDataSoft: ante cambios del listado durante una pasada puede omitirse un registro; las siguientes pasadas completas corrigen esa situación. Se detiene si supera el límite de paginación de seguridad.
- El Worker no integra todavía otras comunidades ni la API pública de la web. Eso se hará después de verificar Castilla y León.
- La ejecución programada, la conexión GitHub ↔ Cloudflare y la importación en tu cuenta **no están activadas** hasta que tú lo despliegues.

## Coste

Diseñado para el nivel gratuito, sujeto a los límites vigentes de Workers y D1. No se contrata ningún servicio de pago.

## Fuentes

- Agenda JCyL: https://analisis.datosabiertos.jcyl.es/explore/dataset/eventos-de-la-agenda-cultural-categorizados-y-geolocalizados/
- Workers Git: https://developers.cloudflare.com/workers/ci-cd/builds/git-integration/github-integration/
- Cron: https://developers.cloudflare.com/workers/configuration/cron-triggers/
- Recolector conectado a Cloudflare
