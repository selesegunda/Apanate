/* ¡Apañate! · lector experimental de PLANES de ocio de Andalucía.
 * SOLO LECTURA. Sin D1, sin cambios al cron. Las páginas de conciertos son
 * selecciones editoriales, no una enumeración exhaustiva de la agenda.
 */
import {extractDates, fixEncoding, detectDetailProvince} from './agenda-cultural-andalucia.js';

export const PLAN_PROVINCES = Object.freeze({
  almeria: '/agenda-de-conciertos-en-almeria-2026-programacion-y-entradas',
  cadiz: '/planes-de-ocio/agenda-de-conciertos-en-cadiz-2026-programacion-y-entradas',
  cordoba: '/planes-de-ocio/agenda-de-conciertos-en-cordoba-2026-programacion-y-entradas',
  granada: '/planes-de-ocio/agenda-de-conciertos-en-granada-2026-programacion-y-entradas',
  huelva: '/agenda-de-conciertos-en-huelva-2026-programacion-y-entradas',
  jaen: '/planes-de-ocio/conciertos-en-jaen-agenda-de-conciertos-festivales-y-espectaculos-mas-informacion-y',
  malaga: '/planes-de-ocio/agenda-de-conciertos-en-malaga-2026-programacion-y-entradas',
  sevilla: '/planes-de-ocio/agenda-de-conciertos-en-sevilla-2026-programacion-y-entradas',
});
export const PLAN_BASE = 'https://www.juntadeandalucia.es/aaiicc/agendaculturaldeandalucia';
const PROVINCE_NAME = {almeria:'Almería',cadiz:'Cádiz',cordoba:'Córdoba',granada:'Granada',huelva:'Huelva',jaen:'Jaén',malaga:'Málaga',sevilla:'Sevilla'};
const HREF = /<a\b[^>]*?href\s*=\s*(['"])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi;
const strip = s => fixEncoding(String(s||'').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,' ').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' ').replace(/&nbsp;|&#160;/gi,' ').replace(/&amp;/gi,'&').replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'").replace(/\s+/g,' ').trim());

export function planUrl(province) {
  if (!(province in PLAN_PROVINCES)) throw Error('Provincia no válida');
  return PLAN_BASE + PLAN_PROVINCES[province];
}
export function extractPlanLinks(html) {
  // Solo enlaces reales a /evento/, no imágenes, /espacios/ ni otras páginas.
  // Acepta los DOS alias oficiales /aaiicc/ y /cultura/ y elimina duplicados.
  const links = new Map();
  for(const match of String(html).matchAll(HREF)) {
    let url;
    try { url = new URL(match[2].replace(/&amp;/g,'&'), PLAN_BASE); } catch {continue;}
    if(url.hostname !== 'www.juntadeandalucia.es' || !/^\/(?:aaiicc|cultura)\/agendaculturaldeandalucia\/evento\/[^/]+\/?$/.test(url.pathname)) continue;
    const slug = decodeURIComponent(url.pathname.split('/').filter(Boolean).at(-1));
    if(!slug || links.has(slug)) continue;
    const title = strip(match[3]);
    if(!title) continue;
    links.set(slug,{id:slug,url:PLAN_BASE+'/evento/'+encodeURIComponent(slug),title});
  }
  return [...links.values()];
}

export function parsePlanEvent(html,link,listingProvince) {
  const h1 = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
  const title = strip(h1?.[1] || link.title);
  // Sólo analizar la cabecera de la ficha: el pie universal lleva dirección de Sevilla.
  const start = h1 ? h1.index + h1[0].length : 0;
  const header = String(html).slice(start,start+2500).split(/(?:<footer\b|Agenda Cultural de Andalucía)/i)[0];
  const headerText = strip(header);
  const province = detectDetailProvince(html);
  const dates = extractDates(header);
  const amount = /\bPrecio\s*:?\s*(Gratis|Gratuit[oa]s?|Entrada libre|\d{1,4}(?:[,.]\d{1,2})?\s*€)/i.exec(headerText);
  const times = [...new Set((headerText.match(/\b(?:[01]?\d|2[0-3]):[0-5]\d\b/g)||[]))].slice(0,12);
  return {
    id:link.id,url:link.url,title,province,listingProvince:PROVINCE_NAME[listingProvince]||null,
    provinceStatus: province===null?'sin_confirmar':!PROVINCE_NAME[listingProvince]?'confirmada_sin_provincia_de_listado':province===PROVINCE_NAME[listingProvince]?'coincide':'otra_provincia',
    start:dates.start,end:dates.end,price:amount?.[1]||null,times,
    // Precio desconocido NO equivale a gratuito.
    priceStatus:amount ? (/^(gratis|gratuit|entrada libre)/i.test(amount[1])?'gratis':'de_pago') : 'desconocido',
  };
}
async function load(fetcher,url) {
  const response = await fetcher(url,{headers:{Accept:'text/html'}});
  if(!response.ok) throw Error(`HTTP ${response.status} en ${url}`);
  return response.text();
}
export async function previewPlan(fetcher, province, offset=0, limit=5) {
  const url=planUrl(province);
  if(!Number.isSafeInteger(offset)||offset<0||offset>10000)throw Error('Offset inválido');
  if(!Number.isSafeInteger(limit)||limit<1||limit>5)throw Error('Límite inválido (1-5)');
  const html=await load(fetcher,url);
  const links=extractPlanLinks(html);
  if(!links.length) throw Error('No hay enlaces de fichas: revisar estructura HTML; no asumir agenda vacía');
  const selected=links.slice(offset,offset+limit);
  const events=[];
  for(const link of selected) {
    try { events.push(parsePlanEvent(await load(fetcher,link.url),link,province)); }
    catch(error) { events.push({id:link.id,url:link.url,title:link.title,error:String(error?.message||error).slice(0,180)}); }
  }
  return {province,source:'junta-andalucia-planes-ocio',readOnly:true,writesD1:false,planUrl:url,totalLinks:links.length,offset,processed:events.length,nextOffset:offset+selected.length<links.length?offset+selected.length:null,events};
}
export async function previewAllPlans(fetcher, limit=1) {
  if(!Number.isSafeInteger(limit)||limit<1||limit>2) throw Error('Límite por provincia inválido (1-2)');
  const results=[];
  // Secuencial para no saturar el servidor ajeno.
  for(const province of Object.keys(PLAN_PROVINCES)) {
    try { const r=await previewPlan(fetcher,province,0,limit); results.push({province,planUrl:r.planUrl,links:r.totalLinks,events:r.events}); }
    catch(error) { results.push({province,planUrl:planUrl(province),error:String(error?.message||error).slice(0,180)}); }
  }
  return {source:'junta-andalucia-planes-ocio',readOnly:true,writesD1:false,results};
}
