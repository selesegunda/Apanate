# Indicadores de precios de temporada (base nueva, esquema 2)

Se descarta por completo el histórico de MERCASA. El JSON inicial se reconstruye únicamente con las fuentes siguientes, con sus datos de 2025 y 2026:
- MAPA: [Precios medios nacionales](https://www.mapa.gob.es/es/estadistica/temas/estadisticas-agrarias/economia/precios-medios-nacionales/). Frutas y hortalizas en origen/primera comercialización, ámbito nacional. Cítricos sobre árbol; otros productos sobre finca, almacén agrícola, alhóndiga o lonja. Se selecciona un tipo concreto cuando la fuente no da una serie general.
- Junta de Andalucía: [Evolución de precios de productos pesqueros](https://www.juntadeandalucia.es/organismos/agriculturapescaaguaydesarrollorural/servicios/estadistica-cartografia/estadisticas-pesqueras/paginas/evolucion-precios-pesca.html). Pescaprecios, minorista andaluz, series semanales de los libros publicados mensualmente.

Las semanas se identifican por el contenido del libro, no por el nombre del archivo. Cada indicador compara solo la semana anterior inmediata de esa misma referencia. Subida >= 5 %, bajada <= -5 %, estable entre ambos límites. Sin semana anterior, no se asigna tendencia. La posición usa los últimos doce meses anteriores a la última cotización, incluyéndola; se omite si hay menos de 40 observaciones semanales o no alcanza el principio del intervalo (tolerancia de 28 días). Las series estacionales pueden tener menos observaciones. Nunca se rellenan ausencias con ceros, otras especies, variedades o fuentes.

El JSON guarda únicamente indicadores, fechas y referencias: no expone precios absolutos. La web los muestra solo para alimentos del mes actual que están de temporada; identifica origen/minorista y marca como histórico un dato con más de 21 días o anterior a la última semana de su fuente. No consulta ninguna fuente desde el navegador.

Actualizar una vez por semana con GitHub Actions (miércoles; activación manual disponible). El flujo descarga las páginas oficiales y sus libros anuales disponibles de los dos últimos años. Si falla la descarga o desaparecen datos ya obtenidos en la base nueva, no se reemplaza el JSON. La primera actualización no compara ni fusiona ningún dato del esquema 1. La Junta actualiza su histórico cuando publica un nuevo informe, no necesariamente cada miércoles.

Instalación: subir los archivos del ZIP conservando las rutas, incluida la carpeta oculta .github. En GitHub Settings > Actions > General comprobar que el flujo tiene permiso de escritura. Después ejecutar manualmente “Apáñate hoy · Precios de temporada” una vez y verificar el despliegue de Cloudflare Pages.

Pruebas: `python -m pip install openpyxl==3.1.5 xlrd==2.0.2`, `python -m unittest discover -s herramientas/precios -p test_actualizar.py`, `python herramientas/precios/actualizar.py`.

También admite --mapa 2025=ruta.xlsx 2026=ruta.xlsx --junta 2025=ruta.zip 2026=ruta.xls --today AAAA-MM-DD --output ruta.json para reproducir sin red. No subir los libros de origen al repositorio.
