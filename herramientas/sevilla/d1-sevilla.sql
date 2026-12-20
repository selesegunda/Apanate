CREATE TABLE IF NOT EXISTS sevilla_captacion (
 clave TEXT PRIMARY KEY, titulo TEXT NOT NULL, inicio TEXT NOT NULL,
 fin TEXT NOT NULL, ciudad TEXT NOT NULL, estado TEXT NOT NULL,
 reutilizacion TEXT NOT NULL, datos TEXT NOT NULL,
 primera_vista TEXT NOT NULL, ultima_vista TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS sevilla_captacion_fechas ON sevilla_captacion(ciudad,inicio,fin);
