# Publicación de planes vigentes de Andalucía — ¡Apáñate hoy!

**Destino exclusivo:** repositorio `selesegunda/Apanate`, en una rama nueva para Pull Request.
**NO subir al repositorio** `apanate-importador`.

Archivos afectados:
- `functions/api/planes-gratis.js` (sustituir)
- `planes-gratis/index.html` (sustituir)

## Comportamiento
- Muestra las actividades vigentes de la API andaluza aunque falten localidad, precio o enlace.
- Provincia concreta: muestra solo fichas cuya provincia está declarada; sin atribuciones inventadas.
- Opción «Andalucía» en el selector: permite ver también fichas sin provincia declarada.
- Al elegir Andalucía o una de sus provincias, se activa automáticamente «Todos los precios» para no ocultar los de precio desconocido.
- Nunca dice gratis si el precio es desconocido. Enlace ausente = sin botón.
- Se mantienen consultas de solo lectura. Castilla y León y las demás fuentes no se modifican.

## Requisito imprescindible antes de ver actividades
La web utiliza `env.ACTIVIDADES_DB`, que debe apuntar a una base D1 con eventos. La importación de 910 registros se ha comprobado únicamente en `apanate-importador-preview`, NO en `apanate-actividades` de producción. NO cambiar el binding de producción a la base de pruebas.

Para publicar efectivamente hay que verificar el esquema, el binding de Pages y que el importador en producción realmente almacena datos actuales en `apanate-actividades`. La rama de pruebas no publica eventos al público hasta fusionarla y desplegarla.

## Precauciones
No fusionar sin comprobar el diff y el desplegado de vista previa. El contenido se ha preparado tomando como base el ZIP aportado `Apanate-main.zip`, que puede no coincidir con el estado actual del repositorio. Se requiere revisar los cambios de cualquier archivo que haya sido modificado después.
