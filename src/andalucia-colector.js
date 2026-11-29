// ¡Apañate! — Conector independiente de la Junta de Andalucía.
// Se procesan los datos recibidos, sin filtrarlos por fecha, precio, provincia o municipio.
// Las coordenadas del origen NO se presuponen WGS84.
const SOURCE = 'junta-andalucia-agenda';
const ENDPOINT = 'https://datos.juntadeandalucia.es/api/v0/schedule/all?format=json';
const COUNT_URL = 'https://datos.juntadeandalucia.es/api/v0/schedule/count';
const BATCH_SIZE = 50;
const CYCLE_HOURS = 24;

const string = x => x == null || x === '' ? null : String(x);
const nonempty = x => typeof x === 'string' && x.trim() ? x.trim() : null;
function isoDate(input) {
  if (!input || typeof input !== 'string') return null;
  const s = input.trim();
  let y, m, d;
  let match = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/.exec(s);
  if (match) [, y, m, d] = match;
  else {
    match = /^(\d{2})[\/.-](\d{2})[\/.-](\d{4})(?:\s.*)?$/.exec(s);
    if (!match) return null;
    [, d, m, y] = match;
  }
  const date = `${y}-${m}-${d}`;
  const parsed = new Date(`${date}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date ? date : null;
}
function firstDate(row, key) {
  const parts = Array.isArray(row.date_registration) ? row.date_registration : [];
  return parts.map(x => isoDate(x && x[key])).find(Boolean) ?? null;
}
function provinces(row) {
  const values = (Array.isArray(row.province) ? row.province : [])
    .map(x => nonempty(x?.province)).filter(Boolean);
  // No inventar una provincia concreta si la ficha lista varias.
  return values.length === 1 ? values[0] : null;
}
function category(row) {
  const list = Array.isArray(row.themes) ? row.themes : [];
  return list.map(x => nonempty(x?.themes)).filter(Boolean).join(' · ') || null;
}
function linkFrom(row) {
  for (const info of Array.isArray(row.more_info) ? row.more_info : []) {
    for (const value of Array.isArray(info?.field_url_mas_informacion) ? info.field_url_mas_informacion : []) {
      const possibilities = typeof value === 'string' ? [value] :
        value && typeof value === 'object' ? Object.values(value).filter(x => typeof x === 'string') : [];
      for (const candidate of possibilities) {
        if (/^https:\/\/[^\s]+$/i.test(candidate)) return candidate;
      }
    }
  }
  return null;
}
export function normalizeAndalucia(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
  const id = string(row.id);
  if (!id) return null;
  // Los campos start/end_date_registration son los aportados por la agenda.
  // Se conservan en bruto y se normalizan solo si la fecha es inequívoca.
  const dates = Array.isArray(row.date_registration) ? row.date_registration : [];
  const sessions = [];
  for (const part of dates) {
    const start = isoDate(part?.start_date_registration);
    if (!start) continue;
    const end = isoDate(part?.end_date_registration);
    sessions.push({ start, end: end && end >= start ? end : null });
  }
  return {
    id, title: string(row.title), description: string(row.description),
    price: string(row.cost), municipality: string(row.location), province: provinces(row),
    place: string(row.address), category: category(row), link: linkFrom(row), sessions,
    raw: row,
  };
}
async function dataFromApi(fetcher) {
  const response = await fetcher(ENDPOINT, {headers: {Accept: 'application/json'}});
  if (!response.ok) throw new Error(`Andalucía HTTP ${response.status}`);
  const result = await response.json();
  if (!Array.isArray(result)) throw new Error('Andalucía: /all no devolvió una lista JSON');
  return result;
}
async function init(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS estado_recoleccion (
    fuente_clave TEXT PRIMARY KEY,
    offset_siguiente INTEGER NOT NULL DEFAULT 0,
    total_ultima_respuesta INTEGER NOT NULL DEFAULT 0,
    filas_ciclo INTEGER NOT NULL DEFAULT 0,
    ultima_pagina TEXT, ultimo_ciclo_completo TEXT,
    proximo_ciclo TEXT, ultimo_error TEXT,
    FOREIGN KEY (fuente_clave) REFERENCES fuentes(clave)
  )`).run();
  await db.prepare(`INSERT OR IGNORE INTO fuentes (clave,nombre,url,licencia,actualizado_en)
    VALUES (?,?,?,?,datetime('now'))`).bind(
      SOURCE, 'Junta de Andalucía · Agenda de eventos', ENDPOINT, 'Consultar ficha oficial de reutilización'
    ).run();
  await db.prepare(`INSERT OR IGNORE INTO estado_recoleccion(fuente_clave) VALUES (?)`)
    .bind(SOURCE).run();
}
function eventQuery(db, row, now) {
  const a = normalizeAndalucia(row);
  if (!a) return null;
  return db.prepare(`INSERT INTO eventos(
      fuente_clave,evento_id,titulo,descripcion_html,tematica,categoria,precio_original,
      nombre_localidad,codigo_provincia,nombre_provincia,lugar_celebracion,latitud,longitud,
      enlace_contenido,datos_originales_json,actualizado_en)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(fuente_clave,evento_id) DO UPDATE SET
      titulo=excluded.titulo,descripcion_html=excluded.descripcion_html,
      tematica=excluded.tematica,categoria=excluded.categoria,
      precio_original=excluded.precio_original,nombre_localidad=excluded.nombre_localidad,
      nombre_provincia=excluded.nombre_provincia,lugar_celebracion=excluded.lugar_celebracion,
      enlace_contenido=excluded.enlace_contenido,datos_originales_json=excluded.datos_originales_json,
      actualizado_en=excluded.actualizado_en`)
    .bind(SOURCE,a.id,a.title,a.description,null,a.category,a.price,
      a.municipality,null,a.province,a.place,null,null,a.link,JSON.stringify(row),now);
}
function sessionQuery(db, row, id, start, end, now) {
  return db.prepare(`INSERT INTO sesiones(fuente_clave,evento_id,fecha_inicio,fecha_fin,
     hora_inicio,hora_fin,datos_originales_json,actualizado_en) VALUES(?,?,?,?,?,?,?,?)
    ON CONFLICT(fuente_clave,evento_id,fecha_inicio) DO UPDATE SET
      fecha_fin=excluded.fecha_fin,datos_originales_json=excluded.datos_originales_json,
      actualizado_en=excluded.actualizado_en`)
    .bind(SOURCE,id,start,end,null,null,JSON.stringify(row),now);
}
export async function collectAndalucia(db, fetcher=fetch) {
  if (!db?.prepare) throw new Error('No existe el binding D1 DB');
  await init(db);
  const state = await db.prepare('SELECT * FROM estado_recoleccion WHERE fuente_clave=?')
    .bind(SOURCE).first();
  if (state.proximo_ciclo && Date.parse(state.proximo_ciclo) > Date.now() && !Number(state.offset_siguiente)) {
    return {state:'waiting', next:state.proximo_ciclo};
  }
  const rows = await dataFromApi(fetcher);
  const offset = Number(state.offset_siguiente || 0);
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > rows.length) throw new Error('Offset andaluz inválido');
  const portion = rows.slice(offset, offset + BATCH_SIZE);
  const now = new Date().toISOString();
  const eventStatements = [], sessionStatements = [];
  let invalidIds = 0;
  const perEvent = new Map();
  for (const raw of portion) {
    const a = normalizeAndalucia(raw);
    if (!a) {invalidIds++; continue;}
    perEvent.set(a.id, raw);
  }
  for (const [id, raw] of perEvent) {
    eventStatements.push(eventQuery(db,raw,now));
    const a = normalizeAndalucia(raw);
    for (const s of new Map(a.sessions.map(x => [x.start,x])).values()) {
      sessionStatements.push(sessionQuery(db,raw,id,s.start,s.end,now));
    }
  }
  for (const statements of [eventStatements,sessionStatements]) {
    for (let i=0;i<statements.length;i+=15) await db.batch(statements.slice(i,i+15));
  }
  const next = offset + portion.length;
  const complete = next >= rows.length;
  const nextCycle = complete ? new Date(Date.now() + CYCLE_HOURS*3600000).toISOString() : null;
  await db.prepare(`UPDATE estado_recoleccion SET offset_siguiente=?, total_ultima_respuesta=?,
    filas_ciclo=?,ultima_pagina=?,ultimo_ciclo_completo=?,proximo_ciclo=?,ultimo_error=NULL
    WHERE fuente_clave=?`).bind(complete?0:next,rows.length,
      complete?0:Number(state.filas_ciclo || 0)+portion.length,now,
      complete?now:state.ultimo_ciclo_completo,nextCycle,SOURCE).run();
  if (complete) {
    const counts = await db.prepare(`SELECT
      (SELECT COUNT(*) FROM eventos WHERE fuente_clave=?) AS eventos,
      (SELECT COUNT(*) FROM sesiones WHERE fuente_clave=?) AS sesiones`)
      .bind(SOURCE,SOURCE).first();
    await db.prepare(`INSERT INTO importaciones (fuente_clave,ultima_importacion,filas_entrada,eventos_distintos,sesiones_distintas)
      VALUES (?,?,?,?,?) ON CONFLICT(fuente_clave) DO UPDATE SET
      ultima_importacion=excluded.ultima_importacion,filas_entrada=excluded.filas_entrada,
      eventos_distintos=excluded.eventos_distintos,sesiones_distintas=excluded.sesiones_distintas`)
      .bind(SOURCE,now,rows.length,counts.eventos,counts.sesiones).run();
  }
  return {state:complete?'complete':'in_progress',received:portion.length,
    total:rows.length,next_offset:complete?0:next,stored_events:eventStatements.length,
    stored_sessions:sessionStatements.length,invalid_ids:invalidIds};
}
