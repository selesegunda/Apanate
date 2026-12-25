# Apáñate hoy — captación unificada de Sevilla
Este paquete sustituye todas las propuestas previas. La base es el repositorio público selesegunda/Apanate (927729c). No se ha hecho commit, push ni cambios en Cloudflare desde ChatGPT.

## Instalación única
Descomprime el ZIP en la raíz de tu copia del repositorio (conserva las rutas .github, herramientas, functions y tests). Sube todos los cambios juntos en un solo commit a main/master. El mismo workflow se lanzará al subir e intentará guardar en D1, además de lanzarse cada miércoles a las 06:20 UTC (07:20 invierno / 08:20 verano peninsular). También admite un lanzamiento manual.

Si no están definidas, una sola vez en Settings > Secrets and variables > Actions, define:
- Secrets CLOUDFLARE_API_TOKEN (permiso D1 edit) y CLOUDFLARE_ACCOUNT_ID.
- Variables SEVILLA_D1_DATABASE_ID y SEVILLA_D1_DATABASE_NAME, de tu base de datos de destino.
Sin estas variables el workflow genera JSON, SQLite y SQL descargables pero no escribe remoto. No incluyas el token en el código ni lo compartas por chat. Si D1 falla se continúa con la captación local. El flujo no publica candidatos automáticamente; la tabla sevilla_captacion es independiente de las tablas actuales eventos y sesiones. No borra históricos. La conexión remota requiere tus credenciales y no se probó en esta intervención.

## Qué ejecuta
Un solo programa semanal.py: registra fuentes, ejecuta las activas, añade adaptadores de programas y carteles, descubre enlaces en Cajasol, Junta, Alamillo, distrito y Visit Sevilla, junta los resultados con el inventario inicial y D1 previo, elimina duplicados reconocidos y hace UPSERT. El inventario inicial contiene los 122 candidatos de la auditoría de 19–26 diciembre 2026. La ventana futura es de 35 días. Los registros de fuentes con fallo previo están desactivados conforme a la instrucción del usuario; Diario queda en RSS/pistas y alternativas de organizadores por su reserva de minería. No intenta superar bloqueos, ni extraer contenido completo de prensa.
Todas las fuentes conservan revisión de reutilización: no confundir precio gratuito y licencia comercial, ni publicar automáticamente. No se han verificado aforos. Los programas compuestos y los formatos nuevos siguen sujetos a revisión, y no todos los lectores genéricos captan todas las fichas; el informe identifica errores, pistas y ausencia de datos sin inventar actividades. La lectura dinámica se basa en los formatos de la auditoría, no es garantía de compatibilidad con agendas rediseñadas. Algunas rutas estacionales son específicas de 2026 y solo se usan en esa edición. 
La operación respeta robots.txt y límites de tasa por dominio. Usa requests mediante curl, Python, lxml, Pillow, pdftotext y tesseract; sin API de extracción de pago. GitHub Actions y D1 dependen de sus cuotas y condiciones.

## Prueba sin tocar producción
pip install -r herramientas/sevilla/requirements.txt
python herramientas/sevilla/test_captar.py
python herramientas/sevilla/test_ampliar.py
python herramientas/sevilla/test_semanal.py
node --test tests/sevilla-snapshot.test.mjs
python herramientas/sevilla/semanal.py
El flujo consolidado se probó con los registros reales recuperados en la auditoría, dos ejecuciones conservaron 122 registros y el SQL pasó doble ejecución en SQLite; no se ejecutó esta versión integral en GitHub ni D1 remoto. Los adaptadores nuevos de descubrimiento no se han probado todos en vivo. El código de la API anterior permanece sin habilitar la lectura de candidatos.

## Integración D1 — actualización 20/12/2026
La API de Pages consulta sevilla_captacion para Sevilla usando ACTIVIDADES_DB (solo SELECT). No requiere otro binding ni altera importaciones regionales. Para desactivar la lectura de emergencia, variable de Pages SEVILLA_D1_READ_ENABLED=0.
Se añade política explícita para los programas institucionales de Navidad y museos publicados en el Portal de la Junta de Andalucía: https://www.juntadeandalucia.es/informacion/legal.html (CC BY 3.0 para textos de su titularidad), con atribución visible y enlace a la licencia. Se muestran únicamente hechos esenciales, no textos descriptivos, imágenes ni material de terceros. Otras fuentes con reutilización review siguen en revisión; los estados de precio no autorizan la reutilización. No se publica un registro con disponibilidad revisar o exclusión.
Se descartan fichas permanentes de Lagoh con duración superior a un año y se unifican anuncios individuales equivalentes de Alamillo. Las filas remotas descartadas se marcan reutilizacion=excluded y conservan para auditoría; no se borran. No se modifica la estructura de otras tablas.
Prueba sobre el artefacto real de GitHub del 20/12/2026: 173 filas originales, 168 activas, 5 excluidas tras aplicar dos veces el SQL en una copia SQLite. 106 activas para 20–26/12; 8 pasan la política de publicación (4 gratis, 3 condicionales, 1 pago), antes de cruzarlas con las fuentes web existentes. 94 deben revisar reutilización y 4 disponibilidad. No se ha aplicado el SQL remoto ni desplegado la API en esta intervención.
