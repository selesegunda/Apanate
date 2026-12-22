# ¡Sal corriendo! — ampliación de la captación

Sustituye los archivos del paquete en las rutas indicadas de Apanate sobre la instalación anterior. El fichero `planes-gratis/carreras-publicables.json` contiene una captura inicial de 115 carreras entre el 22-12-2026 y el 31-12-2027, en 31 provincias.

## Funcionamiento
- Se conserva el export anual RFEA como fuente de descubrimiento. El módulo `verificar.py` consulta las fichas mensuales de la temporada, identifica el enlace de cada prueba y contrasta el título, la fecha y la provincia en la ficha individual. Solo publica hechos verificados y documenta el enlace individual; no reproduce el Excel completo ni sus textos. Si consta web oficial de la organización, también se enlaza.
- Los calendarios ICS del Levante sirven para descubrir enlaces. No se publica automáticamente su compilación: la ficha debe confirmar de manera independiente título, localidad y fecha, en la página individual de la plataforma oficial de inscripción. No se copian sus descripciones, precios ni carteles.
- Se incorporan también anuncios oficiales de ayuntamientos, diputaciones y organizadores en `organizadores.json`; solo se incluyen en el intervalo válido, sin repetirlos como si fueran permanentes.
- Se mantienen los conectores de datos abiertos de Madrid y las opciones de reutilización de las compilaciones completas (activarlas solo tras obtener autorización).
- Se reutilizan las fichas individuales verificadas cuando la fuente sigue anunciando la misma fecha, título y municipio. Se limitan a 25 nuevas verificaciones RFEA y 30 de otros organizadores por ejecución, con pausas. Si una fuente devuelve HTTP 429 se deja de insistir.
- La agenda no es exhaustiva todavía; no se inventan carreras, fechas ni precios. Los precios sin evidencia de la inscripción permanecen como pendientes.

## Ejecución
El mismo workflow «¡Sal corriendo! · Descarga de carreras» funciona los lunes y manualmente. Publica solamente el JSON público; si hay errores de fuente críticos, conserva la versión anterior. Los diagnósticos y candidatos de revisión se guardan en el artefacto de Actions.

Pruebas: `python -m unittest discover -s herramientas/carreras -p 'test_*.py'`.
No se requieren claves ni nuevas tablas D1.
