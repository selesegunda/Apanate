# Comunitat Valenciana · captación semanal

Subir el contenido del ZIP a la raíz del repositorio Apanate, conservando las
cuatro rutas (functions, herramientas, planes-gratis y tests). No hay cambios en
.github, no se requieren secretos ni variables adicionales. El workflow existente
se activa por cambios en herramientas/sevilla y se sigue ejecutando los miércoles.

La captación anterior de Sevilla se conserva. Al acabar, semanal.py ejecuta
valenciana.py y añade al SQL existente las tablas valenciana_captacion y
valenciana_fuentes, en la misma D1 apanate-actividades. Son tablas separadas;
UPSERT, sin vaciar tablas anteriores. El artefacto consolidada.json contiene un
bloque valenciana con diagnóstico y registros; consolidada.sqlite incluye las
tablas valencianas y el SQL incluye ambas regiones. El total del encabezado
original sigue siendo el de Sevilla. Si falla la red de una fuente, se conserva
el inventario previo en D1; no se supone que una ausencia equivalga a cancelación.
La captura pública lee solo la provincia seleccionada y fusiona coincidencias
por título, fecha, municipio, lugar y hora, sin mezclar sesiones distintas.
La variable opcional VALENCIANA_D1_READ_ENABLED=0 en Pages desactiva sólo
la nueva lectura.

Fuentes implementadas:
- IVC: CSV oficial CC BY, provincia y municipio declarados, precio explícito.
  https://dadesobertes.gva.es/es/dataset/cul-agc-ivc
- València: calendario JSON integrado, fichas individuales; se omiten muchos
  programas generales y se interpreta el campo PRECIO, no textos promocionales.
  https://www.valencia.es/cas/agenda-de-la-ciudad
  https://www.valencia.es/cas/aviso-legal
- Alicante: RSS municipal, fechas declaradas. Ante ausencia de precio, pendiente.
  https://www.alicante.es/agenda.xml
- Elx Cultura: JSON-LD. El precio 0 no se considera fiable; queda pendiente.
  https://elxcultura.es/agenda-cultural-de-elche/
- Castellón Turismo: descubrimiento de fichas de agenda visibles y lectura
  de fechas y ubicación de las fichas. Eventos con múltiples fechas
  ambiguas quedan fuera.
  https://castellonturismo.org/agenda/
- UA: calendario cultural e ICS de fichas con localidad identificada.
  https://agenda.veu.ua.es/es/
- Turisme Comunitat Valenciana: búsqueda pública paginada y catálogo de
  municipios; municipio y provincia cruzados. Precio pendiente si no consta.
  https://www.comunitatvalenciana.com/es/eventos
  El aviso de robots indica crawl-delay 30 segundos. Se respeta ese intervalo;
  un recorrido completo puede durar 15-25 minutos. Límite 50 páginas/26 minutos,
  con aviso parcial si quedan registros. No se evaden bloqueos ni autenticación.

Datos publicados: nombre de la actividad, fechas, horario, lugar, precio
clasificado, fuente, enlace y actualización. No textos promocionales ni imágenes
de terceros. Para la información IVC se menciona CC BY. No hay una licencia
global atribuida a las demás fuentes. Los datos no garantizan aforo o disponibilidad.

Pruebas: muestras reales descargadas el 20/12/2026, 105 filas tras limpiar
programas y aplicar filtros, 43 Alicante, 15 Castellón, 47 Valencia. Es una
muestra, NO la cifra final. Se comprobaron dos páginas de Turisme, no las 28
anunciadas para 30 días; el recorrido entero se ejecutará en GitHub. Se probaron
7 adaptadores, pero no todas las fichas individuales de todos ellos. Las
capacitaciones municipales completas, los PDFs de Navidad, más museos,
universidades y diputaciones quedan por ampliar; se comprobó que el PDF de
Castellón es imagen y necesita OCR específico. No se incluye un lector genérico
que haga pasar un programa por una actividad. No se han hecho cambios remotos.

Pruebas Python: 17 (11 existentes y 6 nuevas). Pruebas JavaScript: 10
(8 específicas de Sevilla y 2 de Valenciana). SQL aplicado dos veces en copia
SQLite y prueba del endpoint de las tres provincias. No se ha probado D1 remoto.
