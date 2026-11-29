/* ¡Apañate! Agenda Cultural de Andalucía (fuente independiente).
   Módulo NO conectado automáticamente al cron de producción.
   Una ejecución procesa hasta cinco fichas, conservando la posición dentro de la página.
   Solo se escribe en D1 si el operador llama explícitamente collectAgendaCultural(db).
*/
export const SOURCE = 'junta-andalucia-cultural';
export const BASE = 'https://www.juntadeandalucia.es/cultura/agendaculturaldeandalucia';
export const PROVINCIAS = ['almeria','cadiz','cordoba','granada','huelva','jaen','malaga','sevilla'];
const PROVINCE_NAMES = ['Almería','Cádiz','Córdoba','Granada','Huelva','Jaén','Málaga','Sevilla'];
const MAX_EVENTS = 5;
// Algunas respuestas de origen presentan UTF-8 leído como Latin-1/Windows-1252.
// Reparar únicamente cuando detectemos patrones claros para no alterar texto correcto.
export function fixEncoding(value) {
  const s = String(value ?? '');
  if (!/(?:Ã.|Â.|â[€‚„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ])/.test(s)) return s;
  const cp1252 = { '€':128,'‚':130,'ƒ':131,'„':132,'…':133,'†':134,'‡':135,'ˆ':136,'‰':137,'Š':138,'‹':139,'Œ':140,'Ž':142,'‘':145,'’':146,'“':147,'”':148,'•':149,'–':150,'—':151,'˜':152,'™':153,'š':154,'›':155,'œ':156,'ž':158,'Ÿ':159 };
  try {
    const bytes = [...s].map(c => cp1252[c] ?? c.charCodeAt(0));
    if (bytes.some(x=>x>255)) return s;
    const repaired = new TextDecoder('utf-8',{fatal:true}).decode(new Uint8Array(bytes));
    return repaired.includes('�') ? s : repaired;
  } catch { return s; }
}
function text(s) { return fixEncoding(String(s??'').replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi,' ').replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi,' ').replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/gi,' ').replace(/&amp;/gi,'&').replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'").replace(/\s+/g,' ').trim()); }
function clean(s) { return text(s).slice(0,2000); }
export function extractLinks(html) {
  const out = new Map();
  for (const m of String(html).matchAll(/<a\b([^>]*?)href\s*=\s*["']([^"']+)["']([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const raw = m[2].replace(/&amp;/g,'&');
    let url;
    try { url = new URL(raw,BASE); } catch { continue; }
    if (url.origin !== new URL(BASE).origin || !/^\/cultura\/agendaculturaldeandalucia\/evento\/[\w%\-]+\/?$/.test(url.pathname)) continue;
    const title = clean(m[4]);
    if (!title) continue;
    out.set(url.pathname,{url:url.origin+url.pathname,title});
  }
  return [...out.values()];
}
const MONTHS = {enero:1,febrero:2,marzo:3,abril:4,mayo:5,junio:6,julio:7,agosto:8,septiembre:9,setiembre:9,octubre:10,noviembre:11,diciembre:12};
function date(y,m,d) { const dt = `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`; return Number.isFinite(Date.parse(dt)) && new Date(dt+'T00:00:00Z').toISOString().slice(0,10)===dt ? dt : null; }
function month(s) { return MONTHS[String(s).toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g,'')]; }
export function extractDates(html) {
  const plain = text(html);
  // Fechas explícitas tal como las presenta la ficha; no convertir fecha de publicación.
  let m = plain.match(/\b(\d{1,2})\s+de\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\s+(?:del?\s+)?(20\d{2})\s*[-–]\s*(\d{1,2})\s+de\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\s+(?:del?\s+)?(20\d{2})/i);
  if (m) return {start:date(+m[3],month(m[2]),+m[1]),end:date(+m[6],month(m[5]),+m[4])};
  m=plain.match(/\b(\d{1,2})\s+de\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\s+(?:del?\s+)?(20\d{2})\b/i);
  if (m) return {start:date(+m[3],month(m[2]),+m[1]),end:null};
  m=plain.match(/\b(\d{2})\/(\d{2})\/(20\d{2})\s*[-–]\s*(\d{2})\/(\d{2})\/(20\d{2})/);
  if (m) return {start:date(+m[3],+m[2],+m[1]),end:date(+m[6],+m[5],+m[4])};
  return {start:null,end:null};
}
// La provincia solicitada en el listado NO prueba la provincia de la actividad.
// Para evitar falsos positivos se mira solo el encabezado de la ficha y la
// ubicación anterior a la primera fecha, nunca el pie global con la dirección
// administrativa de la Agenda Cultural (Sevilla).
export function detectDetailProvince(html) {
  const h1 = String(html).match(/<h1\b[^>]*>[\s\S]*?<\/h1>/i);
  if (!h1) return null;
  const after = String(html).slice(h1.index + h1[0].length);
  const beforeDate = after.split(/\b\d{1,2}\s+de\s+(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\s+(?:del?\s+)?20\d{2}\b|\b\d{2}\/\d{2}\/20\d{2}\b/i)[0];
  const location = text(beforeDate).slice(0,450);
  // Provincia explícita al final de la dirección, con separadores habituales.
  const found = PROVINCE_NAMES.filter(name => {
    const escaped=name.normalize('NFD').replace(/[\u0300-\u036f]/g,'');
    const normalized=location.normalize('NFD').replace(/[\u0300-\u036f]/g,'');
    return new RegExp('(?:[.,;()\\s-]|^)'+escaped+'(?:[.,;()\\s]|$)','i').test(normalized);
  });
  return found.length===1 ? found[0] : null;
}
export function parseDetail(html, link, province) {
  const heading = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  const title=clean(heading?.[1]||link.title);
  const dates=extractDates(html);
  const main=text(html).slice(0,6000);
  const detectedProvince=detectDetailProvince(html);
  const provinceMatch=detectedProvince === null ? 'sin_confirmar' : detectedProvince === province ? 'coincide' : 'otra_provincia';
  const priceMatch=main.match(/\bPrecio\s*:?\s*(Gratuit[oa]s?|Gratis|\d{1,4}(?:[,.]\d{1,2})?\s*€)/i);
  return {id:link.url.replace(BASE+'/evento/','').replace(/\/$/,''),url:link.url,title,province:detectedProvince,listingProvince:province,provinceMatch,description:main,price:priceMatch?.[1]||null,dates,raw:{url:link.url,title,province:detectedProvince,listingProvince:province,provinceMatch,text:main,dateEvidence:dates}};
}
export async function readAgendaPage(fetcher,province,page=0,offset=0) {
  if(!PROVINCIAS.includes(province)) throw Error('Provincia inválida');
  if(!Number.isInteger(page)||page<0||page>200) throw Error('Página inválida');
  if(!Number.isSafeInteger(offset)||offset<0||offset>10000) throw Error('Desplazamiento inválido');
  const listing=`${BASE}/actividades/por-provincia/${province}?page=${page}`;
  const resp=await fetcher(listing,{headers:{Accept:'text/html'}});
  if(!resp.ok)throw Error('Agenda Cultural lista HTTP '+resp.status);
  const html=await resp.text();
  const links=extractLinks(html);
  if(!links.length)throw Error('La agenda no mostró enlaces de eventos. No se avanza el cursor.');
  if(offset>=links.length) throw Error('Desplazamiento fuera de la página; no se avanza el cursor.');
  const results=[];
  for(const l of links.slice(offset,offset+MAX_EVENTS)){
    const r=await fetcher(l.url,{headers:{Accept:'text/html'}});
    if(!r.ok)throw Error('Agenda Cultural ficha HTTP '+r.status);
    results.push(parseDetail(await r.text(),l,PROVINCE_NAMES[PROVINCIAS.indexOf(province)]));
  }
  return {province,page,offset,listUrl:listing,totalLinks:links.length,processed:results.length,hasMore:offset+results.length<links.length,events:results};
}
export async function collectAgendaCultural(db, fetcher=fetch) {
  if(!db?.prepare) throw Error('Binding DB no disponible');
  // Cursor propio para no interferir en el estado de JCyL o de la Junta institucional.
  await db.prepare(`INSERT OR IGNORE INTO fuentes (clave,nombre,url,licencia,actualizado_en) VALUES (?,?,?,?,?)`).bind(SOURCE,'Junta de Andalucía · Agenda Cultural',BASE+'/actividades','Reutilización por confirmar',new Date().toISOString()).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS agenda_cultural_cursor (fuente_clave TEXT PRIMARY KEY, provincia_indice INTEGER NOT NULL DEFAULT 0, pagina INTEGER NOT NULL DEFAULT 0, desplazamiento INTEGER NOT NULL DEFAULT 0, actualizado_en TEXT)`).run();
  // Compatibilidad con instalaciones anteriores que ya crearon la tabla sin desplazamiento.
  const columns = await db.prepare('PRAGMA table_info(agenda_cultural_cursor)').all();
  if (!columns.results?.some(c=>c.name==='desplazamiento')) {
    await db.prepare('ALTER TABLE agenda_cultural_cursor ADD COLUMN desplazamiento INTEGER NOT NULL DEFAULT 0').run();
  }
  await db.prepare('INSERT OR IGNORE INTO agenda_cultural_cursor(fuente_clave) VALUES(?)').bind(SOURCE).run();
  const c=await db.prepare('SELECT provincia_indice,pagina,desplazamiento FROM agenda_cultural_cursor WHERE fuente_clave=?').bind(SOURCE).first();
  const i=Number(c.provincia_indice)||0,page=Number(c.pagina)||0,offset=Number(c.desplazamiento)||0;
  if(i<0||i>=PROVINCIAS.length) throw Error('Índice de provincia inválido');
  const result=await readAgendaPage(fetcher,PROVINCIAS[i],page,offset);
  const now=new Date().toISOString();
  const stmts=[];
  for(const e of result.events){
    if(e.provinceMatch==='sin_confirmar') continue;
    stmts.push(db.prepare(`INSERT INTO eventos (fuente_clave,evento_id,titulo,descripcion_html,precio_original,nombre_provincia,enlace_contenido,datos_originales_json,actualizado_en) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(fuente_clave,evento_id) DO UPDATE SET titulo=excluded.titulo,descripcion_html=excluded.descripcion_html,precio_original=excluded.precio_original,nombre_provincia=excluded.nombre_provincia,enlace_contenido=excluded.enlace_contenido,datos_originales_json=excluded.datos_originales_json,actualizado_en=excluded.actualizado_en`).bind(SOURCE,e.id,e.title,e.description,e.price,e.province,e.url,JSON.stringify(e.raw),now));
  }
  if(stmts.length)await db.batch(stmts);
  const sessions=[];
  for(const e of result.events){if(e.provinceMatch==='sin_confirmar'||!e.dates.start)continue; sessions.push(db.prepare(`INSERT INTO sesiones (fuente_clave,evento_id,fecha_inicio,fecha_fin,datos_originales_json,actualizado_en) VALUES (?,?,?,?,?,?) ON CONFLICT(fuente_clave,evento_id,fecha_inicio) DO UPDATE SET fecha_fin=excluded.fecha_fin,datos_originales_json=excluded.datos_originales_json,actualizado_en=excluded.actualizado_en`).bind(SOURCE,e.id,e.dates.start,e.dates.end,JSON.stringify(e.raw),now));}
  if(sessions.length)await db.batch(sessions);
  // Completar todos los enlaces de la página antes de cambiar de provincia.
  // No se recorren páginas nuevas automáticamente hasta verificar la paginación real.
  const nextI=result.hasMore ? i : (i+1)%PROVINCIAS.length;
  const nextOffset=result.hasMore ? offset+result.processed : 0;
  await db.prepare('UPDATE agenda_cultural_cursor SET provincia_indice=?,pagina=?,desplazamiento=?,actualizado_en=? WHERE fuente_clave=?').bind(nextI,0,nextOffset,now,SOURCE).run();
  return {source:SOURCE,province:result.province,read:result.processed,stored:stmts.length,sessions:sessions.length,next:PROVINCIAS[nextI],nextOffset,remaining:result.totalLinks-nextOffset,unconfirmed:result.events.filter(e=>e.provinceMatch==='sin_confirmar').length,crossProvince:result.events.filter(e=>e.provinceMatch==='otra_provincia').length};
}
