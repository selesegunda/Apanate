/**
 * ¡Apañate! · Importador preparado, NO ACTIVADO, de documentos de Cultura Cáceres.
 * Almacena publicaciones de origen, NO sesiones. No interpreta `date` de WordPress
 * como fecha de celebración. La llamada de red y D1 requieren autorización explícita
 * y un flag de activación; no está conectado al cron ni a rutas públicas.
 */
import { extractCaceresPosts } from './extremadura-extractores.js';

export const SOURCE = 'ext-dip-caceres-cultura-rest';
const API_URL = 'https://cultura.dip-caceres.es/wp-json/wp/v2/posts';
const PAGE_SIZE = 10;
const MAX_PAGES = 1000;
const WAIT_HOURS = 6;

export function nextPageDecision({ page, received, totalPages, totalPosts }) {
  if (![page, received, totalPages, totalPosts].every(Number.isSafeInteger) || page < 1 || page > MAX_PAGES || received < 0 || received > PAGE_SIZE || totalPages < 1 || totalPages > MAX_PAGES || totalPosts < 0 || page > totalPages) {
    throw new Error('Metadatos de paginación inválidos');
  }
  if (received === 0 && (page - 1) * PAGE_SIZE < totalPosts) throw new Error('Página vacía antes del final');
  return { complete: page >= totalPages, nextPage: page >= totalPages ? 1 : page + 1 };
}

export async function fetchCaceresPage(page, fetcher = fetch) {
  if (!Number.isSafeInteger(page) || page < 1 || page > MAX_PAGES) throw new Error('Página inválida');
  const url = new URL(API_URL);
  url.searchParams.set('page', String(page));
  url.searchParams.set('per_page', String(PAGE_SIZE));
  const response = await fetcher(url.toString(), { headers: {Accept: 'application/json', 'User-Agent': 'Apanate-Agenda-Importer/1.0'}, signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`Cáceres API HTTP ${response.status}`);
  const totalPages = Number(response.headers.get('x-wp-totalpages'));
  const totalPosts = Number(response.headers.get('x-wp-total'));
  const length = Number(response.headers.get('content-length'));
  if (Number.isFinite(length) && length > 900000) throw Error('Respuesta demasiado grande');
  const text = await response.text();
  if (text.length > 900000) throw Error('Respuesta demasiado grande');
  const posts = JSON.parse(text);
  if (!Array.isArray(posts) || posts.length > PAGE_SIZE || posts.length === 0) throw Error('La API no devolvió página válida');
  nextPageDecision({page, received:posts.length, totalPages, totalPosts});
  const records = extractCaceresPosts(posts);
  // No saltar IDs inválidos silenciosamente; se detiene para revisión.
  if (records.length !== posts.length) throw Error('Documento sin identificador o título; no se avanza cursor');
  if (new Set(records.map(r=>r.evento_id)).size !== records.length) throw Error('IDs duplicados en página');
  return {records,totalPages,totalPosts};
}

function asRawRecord(row, now, db) {
  return db.prepare(`INSERT INTO eventos
    (fuente_clave, evento_id, titulo, descripcion_html, tematica, categoria,
      precio_original, nombre_localidad, codigo_provincia, nombre_provincia,
      lugar_celebracion, latitud, longitud, enlace_contenido, datos_originales_json, actualizado_en)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(fuente_clave, evento_id) DO UPDATE SET
      titulo=excluded.titulo, descripcion_html=excluded.descripcion_html,
      categoria=excluded.categoria, enlace_contenido=excluded.enlace_contenido,
      datos_originales_json=excluded.datos_originales_json, actualizado_en=excluded.actualizado_en`)
    .bind(SOURCE,row.evento_id,row.titulo,row.datos_originales?.content?.rendered || null,
      null,row.tipo_candidato,null,null,null,null,null,null,null,row.enlace_contenido,
      JSON.stringify(row.datos_originales),now);
}

/** Preparado para futuro uso tras verificar licencia y activar de forma explícita. */
export async function collectCaceresPage(db, { enabled = false, fetcher = fetch, now = () => new Date() } = {}) {
  if (!enabled) return { state: 'disabled', source: SOURCE, reason: 'Reutilización no autorizada todavía' };
  if (!db || typeof db.prepare !== 'function' || typeof db.batch !== 'function') throw Error('Binding D1 inválido');
  await db.prepare(`INSERT OR IGNORE INTO fuentes (clave, nombre, url, licencia, actualizado_en)
    VALUES (?, ?, ?, NULL, ?)`).bind(SOURCE, 'Diputación de Cáceres · Cultura', 'https://cultura.dip-caceres.es/', now().toISOString()).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS estado_extremadura_caceres (
    fuente_clave TEXT PRIMARY KEY, pagina_siguiente INTEGER NOT NULL DEFAULT 1,
    ultima_pagina TEXT, proximo_ciclo TEXT, ultimo_error TEXT, total_publicaciones INTEGER NOT NULL DEFAULT 0
  )`).run();
  await db.prepare('INSERT OR IGNORE INTO estado_extremadura_caceres (fuente_clave) VALUES (?)').bind(SOURCE).run();
  const state = await db.prepare('SELECT * FROM estado_extremadura_caceres WHERE fuente_clave=?').bind(SOURCE).first();
  const page = Number(state.pagina_siguiente || 1);
  if (state.proximo_ciclo && Date.parse(state.proximo_ciclo) > now().getTime() && page === 1) return {state:'waiting', next:state.proximo_ciclo};
  const { records, totalPages, totalPosts } = await fetchCaceresPage(page, fetcher);
  const choice = nextPageDecision({page,received:records.length,totalPages,totalPosts});
  const timestamp = now().toISOString();
  // Inserciones idempotentes y originales íntegros; ninguna sesión ni filtrado.
  for (let i=0; i<records.length; i+=10) await db.batch(records.slice(i,i+10).map(r=>asRawRecord(r,timestamp,db)));
  const nextCycle = choice.complete ? new Date(now().getTime() + WAIT_HOURS*3600000).toISOString() : null;
  await db.prepare(`UPDATE estado_extremadura_caceres SET pagina_siguiente=?, ultima_pagina=?, proximo_ciclo=?, ultimo_error=NULL, total_publicaciones=? WHERE fuente_clave=?`)
    .bind(choice.nextPage,timestamp,nextCycle,totalPosts,SOURCE).run();
  return {state:choice.complete?'complete':'in_progress', source:SOURCE, received:records.length, page, next_page:choice.nextPage, total_pages:totalPages, total_posts:totalPosts, stored_documents:records.length, stored_sessions:0};
}
