/* ¡Apañate! · Cola persistente para la Agenda Cultural de Andalucía.
 * Es la MISMA fuente para actividades, planes de ocio, temas y provincias.
 * Importación desactivada por defecto: ANDALUCIA_HTML_IMPORT_ENABLED=1,
 * únicamente tras verificar permisos de reutilización y pruebas de producción.
 */
import {discoverRootLinks, ROOT_HUBS} from './andalucia-raiz.js';
import {extractPlanLinks, parsePlanEvent, PLAN_BASE} from './andalucia-planes-ocio.js';
import {extractLinks, parseDetail} from './agenda-cultural-andalucia.js';

export const HTML_SOURCE='junta-andalucia-agenda-cultural-html';
const PROVINCES=['almeria','cadiz','cordoba','granada','huelva','jaen','malaga','sevilla'];
const MAX_RETRIES=4;
const DAY=86400000;
const TIMEOUT=12000;
export const SEEDS=[ROOT_HUBS[1],ROOT_HUBS[2],...PROVINCES.map(p=>`https://www.juntadeandalucia.es/cultura/agendaculturaldeandalucia/actividades/por-provincia/${p}?page=0`)];
const cleanError=e=>String(e?.message||e).slice(0,250);

export function classifyAgendaUrl(input) {
  try {
    const u=new URL(input);
    if(u.protocol!=='https:'||u.hostname!=='www.juntadeandalucia.es')return null;
    const m=/^\/(?:aaiicc|cultura)\/agendaculturaldeandalucia\/(.+?)\/?$/.exec(u.pathname);
    if(!m)return null;
    const path=m[1];
    let kind;
    if(/^evento\/[^/]+$/.test(path))kind='evento';
    else if(/^planes-de-ocio\/(?!por-temas$)[^/]+$/.test(path))kind='plan';
    else if(/^(?:actividades|planes-de-ocio)\/por-temas(?:\/[a-z0-9-]+)?$/.test(path))kind='catalogo';
    else if(/^actividades\/por-provincia\/(?:almeria|cadiz|cordoba|granada|huelva|jaen|malaga|sevilla)$/.test(path))kind='provincia';
    else return null;
    // Canonizar los dos alias del mismo evento; no crear duplicados entre /aaiicc y /cultura.
    const base=kind==='provincia'?'https://www.juntadeandalucia.es/cultura/agendaculturaldeandalucia':PLAN_BASE;
    const page=(kind==='provincia'||kind==='catalogo')?Number(u.searchParams.get('page')||0):0;
    if(!Number.isSafeInteger(page)||page<0||page>500)return null;
    return {kind,url:base+'/'+path+((kind==='provincia'||kind==='catalogo')&&page?`?page=${page}`:''),page};
  } catch {return null;}
}

/** Número de índice de la última página (base cero), sin perder restos.
 * Por ejemplo 502 resultados / 50 por página => índice 10.
 */
export function lastAgendaPage(total, perPage) {
  if (!Number.isSafeInteger(total) || total < 0 || !Number.isSafeInteger(perPage) || perPage <= 0) return null;
  return total === 0 ? -1 : Math.floor((total - 1) / perPage);
}

/** Solo interpreta un total expresamente marcado como «Actividades».
 * No se confunden recuentos de «Espacios» o cantidades de las fichas.
 * La cantidad por página se observa en los enlaces únicos de eventos de ese listado.
 * Si no es fiable (página parcial o sin fichas), seguimos el enlace oficial sin suponer límites.
 */
export function agendaPageBounds(html, sourceUrl) {
  const source = classifyAgendaUrl(sourceUrl);
  if (!source || source.kind !== 'provincia') return null;
  const text = String(html).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ');
  const matches = [...text.matchAll(/(?:^|\s)(\d{1,3}(?:[.\s]\d{3})*)\s+Actividades\b/gi)];
  if (matches.length !== 1) return null;
  const total = Number(matches[0][1].replace(/[.\s]/g, ''));
  const eventUrls = new Set();
  for (const a of String(html).matchAll(/<a\b[^>]*href\s*=\s*(['"])(.*?)\1/gi)) {
    try {
      const item = classifyAgendaUrl(new URL(a[2].replace(/&amp;/g, '&'), sourceUrl).href);
      if (item?.kind === 'evento') eventUrls.add(item.url);
    } catch { /* Enlace no válido: se ignora. */ }
  }
  const perPage = eventUrls.size;
  // Solo usar tamaño de página cuando es el primero y tiene botón de continuación.
  // En otras páginas podría ser la última, más corta, y daría un límite erróneo.
  if (source.page !== 0 || perPage === 0 || total <= perPage) return null;
  const lastPage = lastAgendaPage(total, perPage);
  return {total, perPage, lastPage};
}

/** Seguir solo la URL de siguiente página publicada por el sitio, nunca inventarla. */
export function findNextAgendaPage(html, sourceUrl) {
  const source=classifyAgendaUrl(sourceUrl);
  if(!source||!['provincia','catalogo'].includes(source.kind))return null;
  const anchors=String(html).matchAll(/<a\b[^>]*href\s*=\s*(['"])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi);
  for(const match of anchors){
    const visible=match[3].replace(/<[^>]*>/g,' ').replace(/&nbsp;/gi,' ').trim();
    if(!/cargar\s*m[aá]s|siguiente/i.test(visible))continue;
    let candidate;
    try {candidate=classifyAgendaUrl(new URL(match[2].replace(/&amp;/g,'&'),sourceUrl).href);}catch{continue;}
    if(!candidate||candidate.kind!==source.kind||candidate.page<=source.page)continue;
    if(new URL(candidate.url).pathname!==new URL(source.url).pathname)continue;
    const bounds = agendaPageBounds(html, sourceUrl);
    if (bounds && candidate.page > bounds.lastPage) continue;
    return candidate;
  }
  return null;
}

export function discoverAgendaTasks(html,sourceUrl){
  const source=classifyAgendaUrl(sourceUrl);
  if(!source)return {tasks:[],newEvents:0};
  const list=[...discoverRootLinks(html),...extractPlanLinks(html)];
  // La agenda del alias /cultura/ puede publicar enlaces con estructura propia.
  if(source.kind==='provincia')list.push(...extractLinks(html).map(x=>({...x,kind:'evento'})));
  const tasks=new Map();
  for(const item of list){
    const target=classifyAgendaUrl(item.url);
    if(!target||target.url===source.url)continue;
    tasks.set(target.url,target);
  }
  const next=findNextAgendaPage(html,sourceUrl);
  if(next)tasks.set(next.url,next);
  return {tasks:[...tasks.values()],nextPage:next?.url||null,newEvents:[...tasks.values()].filter(x=>x.kind==='evento').length};
}

export function normalizeHtmlEvent(html,link,clock=new Date()) {
  const parsed=parsePlanEvent(html,{id:new URL(link.url).pathname.split('/').at(-1),url:link.url,title:link.title||''},null);
  const supplemental=parseDetail(html,{url:link.url,title:link.title||''},'');
  const province=parsed.province||supplemental.province||null;
  const start=parsed.start||supplemental.dates.start;
  const end=parsed.end||supplemental.dates.end||null;
  const dateToday=clock.toISOString().slice(0,10);
  const price=parsed.price||supplemental.price||null;
  const title=parsed.title||supplemental.title;
  let reason=null;
  if(!title||!province)reason='sin_titulo_o_provincia_confirmada';
  else if(!start)reason='sin_fecha_confirmada';
  else if((end||start)<dateToday)reason='finalizado';
  return {id:parsed.id,title,province,start,end,price,times:parsed.times,url:link.url,
    priceStatus:parsed.priceStatus==='desconocido'&&price?(/gratis|gratuit/i.test(price)?'gratis':'de_pago'):parsed.priceStatus,
    accepted:reason===null,reason};
}

async function setup(db){
  await db.prepare(`CREATE TABLE IF NOT EXISTS andalucia_html_queue (
    url TEXT PRIMARY KEY, kind TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
    attempts INTEGER NOT NULL DEFAULT 0, due_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT, last_error TEXT, last_result TEXT
  )`).run();
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_andalucia_html_queue_due ON andalucia_html_queue(status,due_at)`).run();
  await db.prepare(`INSERT OR IGNORE INTO fuentes(clave,nombre,url,licencia,actualizado_en)
    VALUES (?,?,?,?,datetime('now'))`).bind(HTML_SOURCE,'Junta de Andalucía · Agenda cultural HTML',ROOT_HUBS[1],
      'Reutilización pendiente de confirmación').run();
  for(const url of SEEDS){const item=classifyAgendaUrl(url);
    await db.prepare('INSERT OR IGNORE INTO andalucia_html_queue(url,kind) VALUES(?,?)').bind(item.url,item.kind).run();}
}
async function load(fetcher,url){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),TIMEOUT);
  try{
    const res=await fetcher(url,{signal:controller.signal,headers:{Accept:'text/html'}});
    if(!res.ok)throw Error(`HTTP ${res.status}`);
    const body=await res.text();
    if(body.length<100)throw Error('HTML anormalmente corto');
    if(body.length>3_000_000)throw Error('HTML demasiado grande');
    return body;
  } finally {clearTimeout(timer);}
}
async function enqueue(db,tasks){
  let count=0;
  for(const task of tasks){
    const safe=classifyAgendaUrl(task.url);if(!safe)continue;
    const r=await db.prepare(`INSERT OR IGNORE INTO andalucia_html_queue(url,kind) VALUES (?,?)`).bind(safe.url,safe.kind).run();
    count+=r.meta?.changes||0;
  }
  return count;
}
async function store(db,event,html){
  const now=new Date().toISOString();
  // Idéntico esquema existente: nunca declarar gratuita una ficha sin precio.
  await db.prepare(`INSERT INTO eventos(fuente_clave,evento_id,titulo,descripcion_html,
      precio_original,nombre_provincia,enlace_contenido,datos_originales_json,actualizado_en)
    VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(fuente_clave,evento_id) DO UPDATE SET
      titulo=excluded.titulo,descripcion_html=excluded.descripcion_html,
      precio_original=excluded.precio_original,nombre_provincia=excluded.nombre_provincia,
      enlace_contenido=excluded.enlace_contenido,datos_originales_json=excluded.datos_originales_json,
      actualizado_en=excluded.actualizado_en`)
    .bind(HTML_SOURCE,event.id,event.title,null,event.price,event.province,event.url,JSON.stringify(event),now).run();
  await db.prepare(`INSERT INTO sesiones(fuente_clave,evento_id,fecha_inicio,fecha_fin,
      hora_inicio,hora_fin,datos_originales_json,actualizado_en)
    VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(fuente_clave,evento_id,fecha_inicio) DO UPDATE SET
      fecha_fin=excluded.fecha_fin,hora_inicio=excluded.hora_inicio,
      datos_originales_json=excluded.datos_originales_json,actualizado_en=excluded.actualizado_en`)
    .bind(HTML_SOURCE,event.id,event.start,event.end,event.times[0]||null,null,JSON.stringify(event),now).run();
}

/** 1 tarea por ejecución (4/h); no bloquea otros conectores. */
export async function collectAndaluciaHtml(db,fetcher=fetch,{enabled=false,now=new Date()}={}){
  if(!enabled)return {state:'disabled',source:HTML_SOURCE,writesD1:false};
  if(!db?.prepare)throw Error('Falta binding D1 DB');
  await setup(db);
  const row=await db.prepare(`SELECT * FROM andalucia_html_queue WHERE
    (status='pending' OR status='retry' OR status='done') AND due_at<=datetime('now')
    ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'retry' THEN 1 ELSE 2 END, due_at LIMIT 1`).first();
  if(!row)return {state:'idle',source:HTML_SOURCE};
  try {
    const html=await load(fetcher,row.url);
    let result='';let added=0;
    if(row.kind==='evento'){
      const event=normalizeHtmlEvent(html,{url:row.url},now);
      if(event.accepted)await store(db,event,html);
      result=event.accepted?'stored':event.reason;
    } else {
      const {tasks}=discoverAgendaTasks(html,row.url);
      added=await enqueue(db,tasks);
      // La siguiente página ya está en tasks solo si 'Cargar más' la enlaza.
      result=`discovered:${tasks.length};new:${added}`;
    }
    // Recheck seeds/indices daily, published events every 3 days; no manual resets.
    const delay=row.kind==='evento'?3:1;
    await db.prepare(`UPDATE andalucia_html_queue SET status='done',attempts=0,
      due_at=datetime('now', ?),updated_at=datetime('now'),last_error=NULL,last_result=? WHERE url=?`)
      .bind(`+${delay} days`,result,row.url).run();
    return {state:'ok',source:HTML_SOURCE,kind:row.kind,url:row.url,result,added};
  } catch(error){
    const attempts=Number(row.attempts)+1;
    // Un fallo persistente se aísla; el siguiente ciclo sigue con otras fuentes.
    const status=attempts>=MAX_RETRIES?'blocked':'retry';
    await db.prepare(`UPDATE andalucia_html_queue SET status=?,attempts=?,
       due_at=datetime('now', ?),updated_at=datetime('now'),last_error=? WHERE url=?`)
      .bind(status,attempts,`+${Math.min(24,2**attempts)} hours`,cleanError(error),row.url).run();
    return {state:status,source:HTML_SOURCE,url:row.url,error:cleanError(error),attempts};
  }
}
export async function htmlCollectorStatus(db){
  if(!db?.prepare)return {available:false};
  try {
    const counts=await db.prepare(`SELECT status,kind,COUNT(*) n FROM andalucia_html_queue GROUP BY status,kind`).all();
    const stored=await db.prepare('SELECT COUNT(*) n FROM eventos WHERE fuente_clave=?').bind(HTML_SOURCE).first();
    return {available:true,source:HTML_SOURCE,queue:counts.results,storedEvents:stored?.n||0};
  }catch(e){return {available:false,error:'Cola no inicializada'};}
}
