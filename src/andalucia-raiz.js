/* ¡Apañate! Descubrimiento temático desde la raíz oficial de Andalucía.
 * Diagnóstico SOLO LECTURA: nunca importa ni escribe en D1.
 * Las categorías se descubren de los enlaces publicados; no se limita a conciertos.
 */
import {extractPlanLinks, parsePlanEvent, PLAN_BASE} from './andalucia-planes-ocio.js';

const ROOT = `${PLAN_BASE}/`;
const HUBS = [ROOT, `${PLAN_BASE}/actividades/por-temas`, `${PLAN_BASE}/planes-de-ocio/por-temas`];
const A = /<a\b[^>]*?href\s*=\s*(['"])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi;
const text = value => String(value||'').replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|#160);/gi,' ').replace(/&amp;/gi,'&').replace(/\s+/g,' ').trim();
const BASE_PREFIX = /^\/(?:aaiicc|cultura)\/agendaculturaldeandalucia\//;
const TYPES = ['agenda-infantil-y-juvenil','cine-y-audiovisual','cursos-y-formacion','espectaculos','exposiciones','fiestas-y-tradiciones','flamenco','libros-y-literatura','monumentos-y-espacios-culturales'];
export const CATEGORIES = Object.freeze(TYPES);
export const ROOT_HUBS = Object.freeze(HUBS);
function officialUrl(href) {
  try {
    const url = new URL(href.replace(/&amp;/g,'&'), ROOT);
    if(url.hostname !== 'www.juntadeandalucia.es' || !BASE_PREFIX.test(url.pathname)) return null;
    url.hash = ''; url.search = '';
    return `${PLAN_BASE}/${url.pathname.replace(BASE_PREFIX,'').replace(/\/$/,'')}`;
  } catch { return null; }
}
export function discoverRootLinks(html) {
  const pages = new Map();
  for(const match of String(html).matchAll(A)) {
    const url = officialUrl(match[2]);
    if(!url)continue;
    const path = new URL(url).pathname.replace(BASE_PREFIX,'');
    const title=text(match[3]);
    if (!title)continue;
    let kind = null;
    if (/^evento\/[^/]+$/.test(path)) kind='evento';
    else if (/^planes-de-ocio\/(?!por-temas$)[^/?]+$/.test(path)) kind='plan';
    else if (/^(?:planes-de-ocio|actividades)\/por-temas\/[^/?]+$/.test(path)) kind='tema';
    if(kind && !pages.has(url))pages.set(url,{url,title,kind});
  }
  return [...pages.values()];
}
async function fetchHtml(fetcher,url) {
  const response=await fetcher(url,{headers:{Accept:'text/html'}});
  if(!response.ok) throw Error(`HTTP ${response.status} en ${url}`);
  return response.text();
}
const shortError = error => String(error?.message||error).slice(0,180);
/**
 * Se procesa una página de listado por llamada, evitando rastreos de cientos de peticiones.
 * origen: raiz | actividades | planes. page es el número de página del catálogo.
 * La salida ofrece páginas, planes y eventos sin inventar provincias/precios.
 */
export async function previewAndaluciaRoot(fetcher, {origen='actividades', page=0, offset=0, limit=5, detail=false}={}) {
  const roots={raiz:HUBS[0],actividades:HUBS[1],planes:HUBS[2]};
  if(!(origen in roots))throw Error('Origen inválido');
  if(!Number.isSafeInteger(page)||page<0||page>20)throw Error('Página inválida');
  if(!Number.isSafeInteger(offset)||offset<0||offset>10000)throw Error('Offset inválido');
  if(!Number.isSafeInteger(limit)||limit<1||limit>5)throw Error('Límite inválido (1-5)');
  const url=roots[origen]+(page?`?page=${page}`:'');
  const html=await fetchHtml(fetcher,url);
  const discovered=discoverRootLinks(html);
  const events=discovered.filter(x=>x.kind==='evento');
  const plans=discovered.filter(x=>x.kind==='plan');
  const topics=discovered.filter(x=>x.kind==='tema');
  // Para los eventos solo se consultan fichas cuando se solicita expresamente.
  // La ficha no hereda provincia del catálogo general.
  const selected=events.slice(offset,offset+limit);
  const details=[];
  if(detail)for(const link of selected) {
    try {details.push(parsePlanEvent(await fetchHtml(fetcher,link.url),{...link,id:new URL(link.url).pathname.split('/').at(-1)},null));}
    catch(error) {details.push({...link,error:shortError(error)});}
  }
  return {source:'junta-andalucia-raiz',readOnly:true,writesD1:false,origen,url,page,
    totalEvents:events.length,totalPlans:plans.length,totalTopics:topics.length,
    topics,plans,events:selected,details,
    offset,nextOffset:offset+selected.length<events.length?offset+selected.length:null,
    note:'Muestra de una página; no equivale al total de actividades del catálogo ni valida la paginación completa'};
}
/** Descubre planes editoriales de una página temática y, opcionalmente, sus fichas. */
export async function previewAndaluciaTopic(fetcher,{ruta,offset=0,limit=5,detail=false}={}) {
  if(typeof ruta!=='string' || !/^(?:planes-de-ocio|actividades)\/por-temas\/[a-z0-9-]+$/.test(ruta))throw Error('Ruta de temática inválida');
  if(!Number.isSafeInteger(offset)||offset<0||offset>10000)throw Error('Offset inválido');
  if(!Number.isSafeInteger(limit)||limit<1||limit>5)throw Error('Límite inválido (1-5)');
  const url=`${PLAN_BASE}/${ruta}`;
  const html=await fetchHtml(fetcher,url);
  const found=discoverRootLinks(html);
  const plans=found.filter(x=>x.kind==='plan');
  const direct=found.filter(x=>x.kind==='evento');
  const items=[...plans,...direct].slice(offset,offset+limit);
  const results=[];
  if(detail)for(const item of items){
    if(item.kind==='evento') {
      try {results.push(parsePlanEvent(await fetchHtml(fetcher,item.url),{...item,id:new URL(item.url).pathname.split('/').at(-1)},null));}
      catch(error) {results.push({...item,error:shortError(error)});}
    } else {
      try {const planHtml=await fetchHtml(fetcher,item.url);results.push({...item,events:extractPlanLinks(planHtml)});}
      catch(error) {results.push({...item,error:shortError(error)});}
    }
  }
  return {source:'junta-andalucia-temas',readOnly:true,writesD1:false,url,ruta,
    totalPlans:plans.length,totalDirectEvents:direct.length,offset,
    nextOffset:offset+items.length<plans.length+direct.length?offset+items.length:null,
    items,results};
}

/**
 * Vista unificada del sitio: los conciertos de Cádiz son un plan editorial más,
 * no una fuente separada. Descubre planes desde los catálogos generales y
 * extrae enlaces de eventos de planes heterogéneos, sin escribir en D1.
 * El presupuesto fijo evita rastreos indiscriminados desde una petición HTTP.
 */
export async function previewAndaluciaUnified(fetcher,{maxTopics=3,maxPlans=4}={}) {
  if(!Number.isSafeInteger(maxTopics)||maxTopics<0||maxTopics>5 ||
     !Number.isSafeInteger(maxPlans)||maxPlans<0||maxPlans>8) throw Error('Presupuesto inválido');
  const visited=new Set();
  const failures=[];
  const catalogPages=[];
  const topics=new Map();
  const plans=new Map();
  const events=new Map();
  async function read(url) {
    if(visited.has(url))return null;
    visited.add(url);
    try {return await fetchHtml(fetcher,url);} catch(error) {
      failures.push({url,error:shortError(error)});return null;
    }
  }
  function collect(links) {
    for(const entry of links) {
      if(entry.kind==='tema')topics.set(entry.url,entry);
      if(entry.kind==='plan')plans.set(entry.url,entry);
      if(entry.kind==='evento')events.set(entry.url,entry);
    }
  }
  // Una raíz editorial: los planes de Cádiz se descubren aquí igual que
  // exposiciones, literatura, talleres, etc. No se generan URLs por provincia.
  for(const url of [HUBS[1],HUBS[2]]) {
    const html=await read(url);
    if(html!==null){collect(discoverRootLinks(html));catalogPages.push(url);}
  }
  const selectedTopics=[...topics.values()].slice(0,maxTopics);
  for(const topic of selectedTopics){
    const html=await read(topic.url);
    if(html!==null)collect(discoverRootLinks(html));
  }
  const selectedPlans=[...plans.values()].slice(0,maxPlans);
  for(const plan of selectedPlans){
    const html=await read(plan.url);
    if(html!==null)for(const item of extractPlanLinks(html))events.set(item.url,{...item,kind:'evento'});
  }
  return {
    source:'junta-andalucia-agenda-cultural',readOnly:true,writesD1:false,
    strategy:'catalogos-oficiales-temas-y-planes',
    catalogPages,topicsDiscovered:topics.size,plansDiscovered:plans.size,
    topicsInspected:selectedTopics.map(x=>({title:x.title,url:x.url})),
    plansInspected:selectedPlans.map(x=>({title:x.title,url:x.url})),
    uniqueEventLinks:events.size,events:[...events.values()],failures,
    requests:visited.size,
    note:'Exploración acotada, no recuento completo. Los eventos requieren validar fecha, municipio y precio en su ficha.'
  };
}
