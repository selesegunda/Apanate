import {collectAndaluciaHtml,htmlCollectorStatus} from './andalucia-html-auto.js';
import {probeAndaluciaPages} from './andalucia-paginacion-probe.js';
import {previewAndaluciaRoot,previewAndaluciaTopic,previewAndaluciaUnified} from './andalucia-raiz.js';
import {previewPlan, previewAllPlans, PLAN_PROVINCES} from './andalucia-planes-ocio.js';
import { readAgendaPage, PROVINCIAS as AGENDA_CULTURAL_PROVINCIAS } from './agenda-cultural-andalucia.js';
import {inspectJuntaCulturalPage} from './extremadura-junta-fichas.js';
import {validateExtremadura} from './extremadura-validacion.js';
import { previewExtremadura } from './extremadura-vista-previa.js';
import { diagnoseExtremadura } from './extremadura-diagnostico.js';
import { diagnoseAndalucia, sampleAndalucia } from './andalucia-diagnostico.js';
import { collectAndalucia } from './andalucia-colector.js';
// ¡Apañate! · Recolector de actividades de Castilla y León.
// Lee todos los registros disponibles mediante paginación, sin filtrar por precio,
// municipio, categoría ni fecha. Nunca expone una operación de importación HTTP.
const ORIGIN = 'https://analisis.datosabiertos.jcyl.es';
const DATASET = 'eventos-de-la-agenda-cultural-categorizados-y-geolocalizados';
const SOURCE = 'jcyl-agenda-cultural';
const PAGE_SIZE = 100;
const COMPLETE_CYCLE_HOURS = 6;
const CYCLE_SAFETY_LIMIT = 10000; // Límite técnico de la paginación por offset.
const FETCH_TIMEOUT_MS = 25000;

export function normalizeRecord(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
  return row;
}

function asText(value) {
  return value === undefined || value === null ? null : String(value);
}

function asNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function stableJson(value) {
  if (Array.isArray(value)) return '[' + value.map(stableJson).join(',') + ']';
  if (value && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + stableJson(value[key])).join(',') + '}';
  }
  return JSON.stringify(value) ?? 'null';
}

async function eventIdentifier(row) {
  if (row.id_evento !== undefined && row.id_evento !== null && row.id_evento !== '') {
    return String(row.id_evento);
  }
  // En ausencia de ID, conservar el evento mediante una clave reproducible.
  const signature = [row.titulo, row.nombre_provincia, row.nombre_localidad, row.fecha_inicio, row.enlace_contenido];
  const message = new TextEncoder().encode(stableJson(signature));
  const buffer = await crypto.subtle.digest('SHA-256', message);
  const hash = Array.from(new Uint8Array(buffer), n => n.toString(16).padStart(2, '0')).join('');
  return 'sin-id-' + hash.slice(0, 32);
}

async function getPage(offset) {
  const url = new URL(`/api/explore/v2.1/catalog/datasets/${DATASET}/records`, ORIGIN);
  url.searchParams.set('limit', String(PAGE_SIZE));
  url.searchParams.set('offset', String(offset));
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json', 'User-Agent': 'Apanate-Agenda-Importer/1.0' },
    });
    if (!response.ok) throw new Error(`JCyL HTTP ${response.status}`);
    const payload = await response.json();
    if (!payload || !Array.isArray(payload.results)) {
      throw new Error('La API no devolvió results[]; se conserva el progreso anterior.');
    }
    const total = Number(payload.total_count);
    if (!Number.isSafeInteger(total) || total < 0) {
      throw new Error('La API no informó total_count válido.');
    }
    return { rows: payload.results, total };
  } finally {
    clearTimeout(timeout);
  }
}

async function ensureState(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS estado_recoleccion (
    fuente_clave TEXT PRIMARY KEY,
    offset_siguiente INTEGER NOT NULL DEFAULT 0,
    total_ultima_respuesta INTEGER NOT NULL DEFAULT 0,
    filas_ciclo INTEGER NOT NULL DEFAULT 0,
    ultima_pagina TEXT,
    ultimo_ciclo_completo TEXT,
    proximo_ciclo TEXT,
    ultimo_error TEXT,
    FOREIGN KEY (fuente_clave) REFERENCES fuentes(clave)
  )`).run();
  await db.prepare(`INSERT OR IGNORE INTO fuentes
    (clave, nombre, url, licencia, actualizado_en)
    VALUES (?, ?, ?, ?, datetime('now'))`)
    .bind(SOURCE, 'Junta de Castilla y León · Agenda cultural', `${ORIGIN}/explore/dataset/${DATASET}/`, 'CC BY 4.0').run();
  await db.prepare(`INSERT OR IGNORE INTO estado_recoleccion (fuente_clave)
    VALUES (?)`).bind(SOURCE).run();
}

function eventStatement(db, row, eventId, now) {
  return db.prepare(`INSERT INTO eventos (
    fuente_clave, evento_id, titulo, descripcion_html, tematica, categoria,
    precio_original, nombre_localidad, codigo_provincia, nombre_provincia,
    lugar_celebracion, latitud, longitud, enlace_contenido, datos_originales_json, actualizado_en
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(fuente_clave, evento_id) DO UPDATE SET
    titulo=excluded.titulo, descripcion_html=excluded.descripcion_html,
    tematica=excluded.tematica, categoria=excluded.categoria,
    precio_original=excluded.precio_original, nombre_localidad=excluded.nombre_localidad,
    codigo_provincia=excluded.codigo_provincia, nombre_provincia=excluded.nombre_provincia,
    lugar_celebracion=excluded.lugar_celebracion, latitud=excluded.latitud,
    longitud=excluded.longitud, enlace_contenido=excluded.enlace_contenido,
    datos_originales_json=excluded.datos_originales_json, actualizado_en=excluded.actualizado_en`)
    .bind(SOURCE, eventId, asText(row.titulo), asText(row.descripcion), asText(row.tematica),
      asText(row.categoria), asText(row.precio), asText(row.nombre_localidad),
      asText(row.codigo_provincia), asText(row.nombre_provincia), asText(row.lugar_celebracion),
      asNumber(row.latitud), asNumber(row.longitud), asText(row.enlace_contenido),
      JSON.stringify(row), now);
}

function sessionStatement(db, row, eventId, now) {
  // Una sesión sin fecha no es utilizable para búsquedas cronológicas, pero
  // el evento íntegro se mantiene en la tabla eventos.
  if (!row.fecha_inicio) return null;
  return db.prepare(`INSERT INTO sesiones (
    fuente_clave, evento_id, fecha_inicio, fecha_fin, hora_inicio,
    hora_fin, datos_originales_json, actualizado_en
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(fuente_clave, evento_id, fecha_inicio) DO UPDATE SET
    fecha_fin=excluded.fecha_fin, hora_inicio=excluded.hora_inicio,
    hora_fin=excluded.hora_fin, datos_originales_json=excluded.datos_originales_json,
    actualizado_en=excluded.actualizado_en`)
    .bind(SOURCE, eventId, asText(row.fecha_inicio), asText(row.fecha_fin),
      asText(row.hora_inicio), asText(row.hora_fin), JSON.stringify(row), now);
}

async function storePage(db, rows) {
  const now = new Date().toISOString();
  // Eventos antes que sesiones para satisfacer las claves foráneas.
  const events = new Map();
  const sessions = new Map();
  for (const raw of rows) {
    const row = normalizeRecord(raw);
    if (!row) continue;
    const id = await eventIdentifier(row);
    events.set(id, eventStatement(db, row, id, now));
    const session = sessionStatement(db, row, id, now);
    if (session) sessions.set(id + '\u0000' + row.fecha_inicio, session);
  }
  for (const group of [Array.from(events.values()), Array.from(sessions.values())]) {
    for (let index = 0; index < group.length; index += 20) {
      await db.batch(group.slice(index, index + 20));
    }
  }
  return { events: events.size, sessions: sessions.size };
}

export async function collectOnePage(db) {
  if (!db || typeof db.prepare !== 'function') throw new Error('Falta binding D1 DB');
  await ensureState(db);
  const state = await db.prepare('SELECT * FROM estado_recoleccion WHERE fuente_clave = ?')
    .bind(SOURCE).first();
  if (state.proximo_ciclo && Date.parse(state.proximo_ciclo) > Date.now() && state.offset_siguiente === 0) {
    return { state: 'waiting', next: state.proximo_ciclo };
  }
  const offset = Number(state.offset_siguiente || 0);
  if (offset >= CYCLE_SAFETY_LIMIT) {
    throw new Error('Paginación superior al límite de seguridad: revisar el API y usar exportación/cursor.');
  }
  const { rows, total } = await getPage(offset);
  if (offset < total && rows.length === 0) throw new Error('Página vacía inesperada: no avanzamos el cursor.');
  const added = await storePage(db, rows);
  const nextOffset = offset + rows.length;
  const completed = nextOffset >= total;
  const timestamp = new Date().toISOString();
  const nextCycle = completed ? new Date(Date.now() + COMPLETE_CYCLE_HOURS * 3600000).toISOString() : null;
  const cycleRows = Number(state.filas_ciclo || 0) + rows.length;
  await db.prepare(`UPDATE estado_recoleccion SET
    offset_siguiente=?, total_ultima_respuesta=?, filas_ciclo=?, ultima_pagina=?,
    ultimo_ciclo_completo=?, proximo_ciclo=?, ultimo_error=NULL
    WHERE fuente_clave=?`)
    .bind(completed ? 0 : nextOffset, total, completed ? 0 : cycleRows, timestamp,
      completed ? timestamp : state.ultimo_ciclo_completo, nextCycle, SOURCE).run();
  if (completed) {
    // Las métricas se calculan sobre el almacenamiento completo, no sobre la página.
    const counts = await db.prepare(`SELECT
      (SELECT COUNT(*) FROM eventos WHERE fuente_clave=?) AS eventos,
      (SELECT COUNT(*) FROM sesiones WHERE fuente_clave=?) AS sesiones`)
      .bind(SOURCE, SOURCE).first();
    await db.prepare(`INSERT INTO importaciones
      (fuente_clave, ultima_importacion, filas_entrada, eventos_distintos, sesiones_distintas)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(fuente_clave) DO UPDATE SET
      ultima_importacion=excluded.ultima_importacion, filas_entrada=excluded.filas_entrada,
      eventos_distintos=excluded.eventos_distintos, sesiones_distintas=excluded.sesiones_distintas`)
      .bind(SOURCE, timestamp, cycleRows, counts.eventos, counts.sesiones).run();
  }
  return { state: completed ? 'complete' : 'in_progress', received: rows.length,
    total_from_api: total, next_offset: completed ? 0 : nextOffset, ...added };
}

async function health(db) {
  if (!db) return { status: 'missing_d1_binding' };
  try {
    const source = await db.prepare(`SELECT ultima_importacion, filas_entrada,
      eventos_distintos, sesiones_distintas FROM importaciones WHERE fuente_clave=?`)
      .bind(SOURCE).first();
    const state = await db.prepare(`SELECT offset_siguiente, total_ultima_respuesta,
      ultima_pagina, ultimo_ciclo_completo, proximo_ciclo, ultimo_error
      FROM estado_recoleccion WHERE fuente_clave=?`).bind(SOURCE).first();
    return { status: 'ok', source: SOURCE, import: source || null, progress: state || null };
  } catch (error) {
    return { status: 'pending_initial_collection', detail: String(error.message).slice(0, 200) };
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // Prueba limitada de paginación real desde Cloudflare, sin D1 ni cambios al cron.
    if (request.method === 'GET' && url.pathname === '/diagnostico/andalucia/paginacion') {
      const provincia=url.searchParams.get('provincia')||'sevilla';
      const pages=Number(url.searchParams.get('pages')||'3');
      if(!['almeria','cadiz','cordoba','granada','huelva','jaen','malaga','sevilla'].includes(provincia) ||
         !Number.isInteger(pages)||pages<1||pages>3)
        return Response.json({ok:false,error:'Parámetros no válidos'},{status:400});
      try {
        const result=await probeAndaluciaPages(fetch,{provincia,maxPages:pages});
        return Response.json(result,{headers:{'Cache-Control':'no-store'}});
      }catch(error){return Response.json({ok:false,readOnly:true,writesD1:false,
        error:String(error?.message||error).slice(0,200)},{status:502});}
    }
    // Una única fuente editorial para toda Andalucía: incluye Cádiz y todas las temáticas.
    if (request.method === 'GET' && url.pathname === '/diagnostico/andalucia/catalogo-unificado') {
      const topics=url.searchParams.get('temas')||'3';
      const plans=url.searchParams.get('planes')||'4';
      if (!/^(0|[1-5])$/.test(topics) || !/^(0|[1-8])$/.test(plans))
        return Response.json({ok:false,error:'Presupuestos inválidos'}, {status:400});
      try {
        const result=await previewAndaluciaUnified(fetch,{maxTopics:Number(topics),maxPlans:Number(plans)});
        return Response.json({ok:true,...result},{headers:{'Cache-Control':'no-store'}});
      } catch(error) {
        return Response.json({ok:false,readOnly:true,writesD1:false,error:String(error?.message||error).slice(0,250)},{status:502});
      }
    }
    // Descubrimiento desde la raíz oficial y temáticas: SOLO LECTURA, SIN D1.
    if (request.method === 'GET' && url.pathname === '/diagnostico/andalucia/raiz') {
      const origen=url.searchParams.get('origen')||'actividades';
      const pageString=url.searchParams.get('page')||'0';
      const offsetString=url.searchParams.get('offset')||'0';
      const limitString=url.searchParams.get('limit')||'5';
      if (!['raiz','actividades','planes'].includes(origen) ||
          !/^(0|[1-9]\d*)$/.test(pageString) || Number(pageString)>20 ||
          !/^(0|[1-9]\d*)$/.test(offsetString) || Number(offsetString)>10000 ||
          !/^[1-5]$/.test(limitString))
        return Response.json({ok:false,error:'Parámetros inválidos'},{status:400});
      try {
        const result=await previewAndaluciaRoot(fetch,{origen,page:Number(pageString),offset:Number(offsetString),limit:Number(limitString),detail:url.searchParams.get('detalle')==='1'});
        return Response.json({ok:true,...result},{headers:{'Cache-Control':'no-store'}});
      } catch(error) {return Response.json({ok:false,readOnly:true,writesD1:false,error:String(error?.message||error).slice(0,250)},{status:502});}
    }
    if (request.method === 'GET' && url.pathname === '/diagnostico/andalucia/tema') {
      const ruta=url.searchParams.get('ruta')||'';
      const offsetString=url.searchParams.get('offset')||'0';
      const limitString=url.searchParams.get('limit')||'5';
      if (!/^(?:planes-de-ocio|actividades)\/por-temas\/[a-z0-9-]+$/.test(ruta) ||
          !/^(0|[1-9]\d*)$/.test(offsetString) || Number(offsetString)>10000 || !/^[1-5]$/.test(limitString))
        return Response.json({ok:false,error:'Parámetros inválidos'},{status:400});
      try {
        const result=await previewAndaluciaTopic(fetch,{ruta,offset:Number(offsetString),limit:Number(limitString),detail:url.searchParams.get('detalle')==='1'});
        return Response.json({ok:true,...result},{headers:{'Cache-Control':'no-store'}});
      } catch(error) {return Response.json({ok:false,readOnly:true,writesD1:false,error:String(error?.message||error).slice(0,250)},{status:502});}
    }
    // Experimento independiente de planes de ocio 2026: ninguna escritura en D1.
    if (request.method === 'GET' && url.pathname === '/diagnostico/andalucia/planes-ocio') {
      const provincia = url.searchParams.get('provincia') || 'cadiz';
      const offsetRaw = url.searchParams.get('offset') || '0';
      const limitRaw = url.searchParams.get('limit') || '5';
      if (!(provincia in PLAN_PROVINCES) || !/^(0|[1-9]\d*)$/.test(offsetRaw) ||
          !/^[1-5]$/.test(limitRaw) || Number(offsetRaw) > 10000) {
        return Response.json({ok:false,error:'Parámetros inválidos'}, {status:400,headers:{'Cache-Control':'no-store'}});
      }
      try {
        const result = await previewPlan(fetch, provincia, Number(offsetRaw), Number(limitRaw));
        return Response.json({ok:true,...result}, {headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
      } catch(error) {
        return Response.json({ok:false,readOnly:true,writesD1:false,error:String(error?.message||error).slice(0,250)}, {status:502,headers:{'Cache-Control':'no-store'}});
      }
    }
    if (request.method === 'GET' && url.pathname === '/diagnostico/andalucia/planes-ocio/todas') {
      try {
        return Response.json({ok:true,...await previewAllPlans(fetch,1)}, {headers:{'Cache-Control':'no-store'}});
      } catch(error) {
        return Response.json({ok:false,error:String(error?.message||error).slice(0,250)}, {status:502});
      }
    }
    // Verificación aislada de la Agenda Cultural de Andalucía: solo lectura, sin D1.
    // Nunca ejecuta collectAgendaCultural ni modifica los cron existentes.
    if (request.method === 'GET' && url.pathname === '/diagnostico/andalucia/agenda-cultural') {
      const provincia = url.searchParams.get('provincia') || 'sevilla';
      const pageString = url.searchParams.get('page') || '0';
      const page = Number(pageString);
      const offsetString = url.searchParams.get('offset') || '0';
      const offset = Number(offsetString);
      if (!AGENDA_CULTURAL_PROVINCIAS.includes(provincia) ||
          !/^(0|[1-9]\d*)$/.test(pageString) || page > 10 ||
          !/^(0|[1-9]\d*)$/.test(offsetString) || offset > 10000) {
        return Response.json({ ok: false, error: 'Provincia o página inválida' },
          { status: 400, headers: { 'Cache-Control': 'no-store' } });
      }
      try {
        const result = await readAgendaPage(fetch, provincia, page, offset);
        return Response.json({
          ok: true,
          fuente: 'junta-andalucia-cultural',
          solo_lectura: true,
          escritura_d1: false,
          provincia,
          pagina: page,
          desplazamiento: offset,
          siguiente_desplazamiento: result.hasMore ? offset + result.processed : null,
          quedan_en_pagina: result.totalLinks - offset - result.processed,
          fichas_provincia_sin_confirmar: result.events.filter(e=>e.provinceMatch==='sin_confirmar').length,
          fichas_de_otra_provincia: result.events.filter(e=>e.provinceMatch==='otra_provincia').length,
          url_consultada: result.listUrl,
          enlaces_encontrados: result.totalLinks,
          fichas_leidas: result.processed,
          muestra: result.events.map(e => ({
            titulo: e.title, url: e.url, provincia_confirmada: e.province, provincia_del_listado: e.listingProvince, estado_provincia: e.provinceMatch,
            fecha_inicio_detectada: e.dates.start,
            fecha_fin_detectada: e.dates.end,
            precio_detectado: e.price,
          })),
        }, { headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
      } catch (error) {
        return Response.json({ ok: false, fuente: 'junta-andalucia-cultural',
          solo_lectura: true, escritura_d1: false,
          error: String(error?.message || error).slice(0, 250),
        }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
      }
    }
    if (request.method === 'GET' && url.pathname === '/diagnostico/extremadura/junta-fichas') {
      const start=Number(url.searchParams.get('start')||'0');
      const delta=Number(url.searchParams.get('delta')||'20');
      if (!Number.isSafeInteger(start)||start<0||start>400||
          !Number.isSafeInteger(delta)||delta<1||delta>30) {
        return Response.json({error:'Paginación inválida'},{status:400});
      }
      try {
        return Response.json(await inspectJuntaCulturalPage({start,delta}),
          {headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
      } catch (error) {
        return Response.json({ok:false,error:String(error.message).slice(0,150),escritura_d1:false},
          {status:502,headers:{'Cache-Control':'no-store'}});
      }
    }
    if (request.method === 'GET' && url.pathname === '/diagnostico/extremadura/validar-identidades') {
      const page=Number(url.searchParams.get('page')||'1');
      if(!Number.isInteger(page)||page<1||page>58) return Response.json({error:'Página inválida'},{status:400});
      return Response.json(await validateExtremadura({page,year:2026,month:11,day:22}),
        {headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
    }
    if (request.method === 'GET' && url.pathname === '/diagnostico/extremadura/vista-previa') {
      // Solo lectura, límites estrictos para no lanzar rastreos masivos por HTTP.
      const page = Number(url.searchParams.get('page') || '1');
      const year = Number(url.searchParams.get('anyo') || '2026');
      const month = Number(url.searchParams.get('mes') || '11');
      const day = Number(url.searchParams.get('dia') || '22');
      if (!Number.isInteger(page) || page < 1 || page > 58 ||
          year !== 2026 || !Number.isInteger(month) || month < 1 || month > 12 ||
          !Number.isInteger(day) || day < 1 || day > 31) {
        return Response.json({ error: 'Parámetros fuera de rango' }, { status: 400 });
      }
      return Response.json(await previewExtremadura({page, year, month, day}), {
        headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
      });
    }
    if (request.method === 'GET' && url.pathname === '/diagnostico/extremadura') {
      return Response.json(await diagnoseExtremadura(), {
        headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
      });
    }
    if (request.method === 'GET' && url.pathname === '/diagnostico/andalucia/muestra') {
      return Response.json(await sampleAndalucia(), {
        headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
      });
    }
    if (request.method === 'GET' && url.pathname === '/diagnostico/andalucia') {
      // Lectura de metadatos públicos, con caché para no repetir consultas.
      const cache = typeof caches !== 'undefined' ? caches.default : null;
      const cached = cache ? await cache.match(request) : null;
      if (cached) return cached;
      const report = await diagnoseAndalucia();
      const response = Response.json(report, {
        headers: { 'Cache-Control': 'public, max-age=3600',
          'X-Content-Type-Options': 'nosniff' },
      });
      if (cache) await cache.put(request, response.clone());
      return response;
    }
    if (request.method === 'GET' && url.pathname === '/diagnostico/andalucia/html-estado') {
      return Response.json({ok:true,enabled:env.ANDALUCIA_HTML_IMPORT_ENABLED==='1',
        ...await htmlCollectorStatus(env.DB)}, {headers:{'Cache-Control':'no-store'}});
    }
    if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/estado')) {
      return Response.json(await health(env.DB), {
        headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
      });
    }
    return new Response('No encontrado', { status: 404 });
  },
  async scheduled(_controller, env, ctx) {
    if(env.ANDALUCIA_HTML_IMPORT_ENABLED==='1')ctx.waitUntil((async()=>{
      try{console.log('recolector_andalucia_html',JSON.stringify(
        await collectAndaluciaHtml(env.DB,fetch,{enabled:true})));}
      catch(error){console.error('error_andalucia_html',error);}
    })());
    ctx.waitUntil((async () => {
      try {
        const resultado = await collectAndalucia(env.DB);
        console.log('recolector_andalucia', JSON.stringify(resultado));
      } catch (error) {
        console.error('error_recolector_andalucia', error);
        try {
          await env.DB.prepare('UPDATE estado_recoleccion SET ultimo_error=? WHERE fuente_clave=?')
            .bind(String(error?.message || error).slice(0, 500), 'junta-andalucia-agenda').run();
        } catch (ignorado) {console.error('error_estado_andalucia', ignorado);}
      }
    })());
    ctx.waitUntil((async () => {
      try {
        const outcome = await collectOnePage(env.DB);
        console.log('recolector_jcyl', JSON.stringify(outcome));
      } catch (error) {
        console.error('error_recolector_jcyl', error);
        try {
          await env.DB.prepare(`UPDATE estado_recoleccion SET ultimo_error=? WHERE fuente_clave=?`)
            .bind(String(error.message).slice(0, 500), SOURCE).run();
        } catch (storageError) {
          console.error('error_guardando_fallo', storageError);
        }
        throw error;
      }
    })());
  },
};
