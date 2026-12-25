# Recuperación de la captación Turisme · Apáñate hoy

## Instalación única
Extraer el ZIP y subir sus cuatro carpetas (functions, herramientas, planes-gratis,
tests) a la raíz del repositorio Apanate, conservando rutas. Reemplaza cinco
archivos existentes y añade este documento. No necesita nuevo Worker, cron, token,
secreto ni base de datos. El workflow existente se activa por el cambio en
herramientas/sevilla/ y mantiene los miércoles.

## Cambios
- El calendario público de Turisme devuelve 50 filas por llamada en modalidad
  calendario; se comprueba solapamiento, ID y total anunciado. Si falla, se usa
  la paginación normal. Se respeta el intervalo robots de 30 segundos.
- Programa anunciado: enlace, título, municipio y periodo se conservan; se
  desglosan solo sesiones con encabezado de fecha inequívoco y hora explícita.
  Los programas sin sesiones estructuradas quedan consultables como programas,
  no se consideran actividades diarias. El intervalo no certifica disponibilidad.
- Actividades de duración larga: se conservan como planes recurrentes/temporada.
  Cuando se verifica un día semanal, el filtro de fechas lo respeta. Si no,
  se indica consultar días y horarios. No se convierte una fecha de fin larga
  en sesiones diarias. Una ficha sin horario verificado no se anuncia como gratuita.
- Las fechas de año imposible se reparan solo con día/mes explícito en el cuerpo
  y año de cierre coherente; si no hay prueba, se guardan en revisión, no se muestran.
- Se mantiene una tabla valenciana_revision (UPSERT) en la D1 existente con
  motivos, fechas, enlace, resultado y sesiones detectadas. El artefacto existente
  también contiene valenciana.review. El resumen del log muestra review_counts,
  sessions, details_checked, details_pending, detail_errors y raw.
- Presupuesto de hasta 60 fichas de detalle, 34 minutos para Turisme, con prioridad
  a fechas erróneas y programas. Las fichas no desglosadas permanecen visibles con
  enlace y se vuelven a revisar; no se promete que cada fuente tenga datos estructurados.
- SQL idempotente; no altera tablas de Sevilla. Conserva los días ya verificados
  de un plan recurrente si esa semana no se pudo abrir su ficha.
- La interfaz distingue programas, sesiones y periodos; cuenta "Planes y programas"
  en provincias valencianas, y no confunde el comienzo de una temporada pasada
  con la fecha de una sesión.

## Validación local, 20/12/2026
Repetición sin red de los 251 registros reales del intervalo 20/12/2026–24/01/2027.
Se contrastaron cinco fichas en directo: Orihuela, Manises, Roig Arena, Campamento
Real de Elche y Mercado de Oliva. 167 actividades originales + 51 programas + 32
planes de larga duración + 1 ficha cuya fecha se contrastó + 52 sesiones de Orihuela
= 303 registros en Turisme. No son 303 actividades individuales únicas: hay programas
y planes de temporada; aún no se ha ejecutado la nueva captación semanal en GitHub
ni el desglose de todos los programas. Posibles coincidencias con otras fuentes
se deduplican en la API con la lógica anterior. No se han importado datos remotamente.

El resto de fichas de prueba se simuló como detalle no descargado para probar que
los datos no desaparecen. Los programas sin estructura (Manises o Roig Arena, por
 ejemplo) enlazan al usuario a la fuente; no se extrae de PDFs o enlaces externos
 sin un adaptador específico. Los registros de revisión son hechos y metadatos,
no imágenes ni textos promocionales.
