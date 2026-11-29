/**
 * ¡Apañate! - Junta de Extremadura: inspección de resultados individuales.
 * NO importa datos, no decide que un acto institucional sea un plan público.
 * Mantiene la ruta /diagnostico/extremadura/junta-fichas existente.
 */
export const JUNTA_BUSCADOR = 'https://www.juntaex.es/buscador';
const MAX_HTML = 850000;
const MAX_BLOCK = 2400;
// Categoría oficial 'Turismo y cultura' comprobada en noviembre de 2026.
// Solo se usa para diagnóstico reciente; NO es filtro del futuro importador.
const CATEGORY_RECENT = '117634';
const ENTITIES = Object.freeze({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',aacute:'á',eacute:'é',iacute:'í',oacute:'ó',uacute:'ú',ntilde:'ñ',Aacute:'Á',Eacute:'É',Iacute:'Í',Oacute:'Ó',Uacute:'Ú',Ntilde:'Ñ'});

function decode(s) {
  return String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);/gi, (whole,e) => {
    if (e[0] === '#') {
      const n = e[1]?.toLowerCase()==='x' ? parseInt(e.slice(2),16) : parseInt(e.slice(1),10);
      return Number.isInteger(n) && n>0 && n<=0x10ffff && !(n>=0xd800 && n<=0xdfff) ? String.fromCodePoint(n) : whole;
    }
    return Object.hasOwn(ENTITIES,e) ? ENTITIES[e] : whole;
  });
}
function strip(s) {
  return decode(String(s).replace(/<!--[\s\S]*?-->/g,' ').replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi,' ').replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi,' ').replace(/<[^>]+>/g,' ')).replace(/\s+/g,' ').trim();
}
function permittedLink(raw) {
  try {
    if (!raw) return null;
    const url = new URL(decode(raw), JUNTA_BUSCADOR);
    if (url.protocol!=='https:' || !['juntaex.es','www.juntaex.es'].includes(url.hostname)) return null;
    if (/\/(buscador|actualidad|c\/portal\/layout)\/?$/i.test(url.pathname)) return null;
    // No exponer links con tokens o rutas de filtro como si fueran eventos.
    if (url.searchParams.has('category') || url.searchParams.has('delta')) return null;
    url.hash='';
    return url.toString();
  } catch {return null;}
}
function headingLink(html) {
  const a = /<a\b([^>]*)>([\s\S]*?)<\/a\s*>/i.exec(html);
  if (!a) return null;
  const href = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(a[1]);
  return href ? permittedLink(href[1]??href[2]??href[3]) : null;
}
function resultStart(html) {
  const res = /Se\s+han\s+encontrado[\s\S]{0,130}?resultados/i.exec(strip(html));
  // The readable counter alone is not enough to locate HTML. Look for the last
  // raw HTML occurrence of the counter before headings; if absent use all headings,
  // with strict per-block category verification.
  const marker = /Se\s+han\s+encontrado/i;
  const match = marker.exec(html);
  return res && match ? match.index : 0;
}
/** Only H2/H3 result headings with valid official detail hyperlinks can become candidates.
 * The type label must appear AFTER this heading and BEFORE the next heading.
 * No date is attributed to the candidate without an explicit field in its own block.
 */
export function inspectJuntaResults(html, max=8) {
  if(typeof html!=='string') throw new TypeError('Se requiere HTML');
  if(!Number.isSafeInteger(max)||max<1||max>12) throw new RangeError('Límite inválido');
  const section = html.slice(resultStart(html));
  const headings=[...section.matchAll(/<h([23])\b[^>]*>([\s\S]*?)<\/h\1\s*>/gi)];
  const entries=[];
  let linksExamined=0, foundLabel=0;
  for(let i=0;i<headings.length;i++) {
    const h=headings[i];
    // Read metadata up to the next heading, not the whole page.
    const tail=section.slice(h.index+h[0].length, headings[i+1]?.index??section.length).slice(0,MAX_BLOCK);
    const labelMatch=/(?:^|\s)Evento de agenda(?:\s|$)/i.test(strip(tail));
    if (labelMatch) foundLabel++;
    if(!labelMatch) continue;
    const title=strip(h[2]);
    const url=headingLink(h[2]);
    if(!title || title.length<4 || title.length>230 || !url) continue;
    linksExamined++;
    if (entries.some(x=>x.enlace_contenido===url)) continue;
    if(entries.length>=max) continue;
    const text=strip(tail);
    const cultural=/(?:^|[,\s])Turismo y cultura(?:\s|[,]|$)/i.test(text);
    const institutional=/(?:\basiste\b|\basistir[aá]\b|\bsecretari[ao]\s+general\b|\bdirector[ae]?\s+general\b|\bconsejer[ao]\b|\bpresident[ae]?\b|\binaugura(?:ci[oó]n)?\b)/i.test(title+' '+text);
    entries.push({
      titulo:title,
      enlace_contenido:url,
      tipo_origen:'Evento de agenda',
      tema_cultural_en_bloque:cultural,
      posible_acto_institucional:institutional,
      apta_para_importacion:false,
      fecha_inicio:null,
      fecha_evento_verificada:false,
      localidad:null,
      nota:'Ficha candidata del buscador; aún falta revisar detalle, fecha y acceso del público.',
    });
  }
  return {
    etiqueta_evento_de_agenda_detectada:foundLabel>0,
    encabezados_examinados:headings.length,
    etiquetas_en_bloques:foundLabel,
    enlaces_de_detalle_asociados:linksExamined,
    fichas_candidatas:entries.length,
    muestras:entries,
    fichas_extraidas:entries.length,
    fichas_culturales_verificadas:0,
    advertencia:'Son enlaces y títulos candidatos, NO actividades públicas confirmadas. Ninguna fecha ni localidad inferida.',
  };
}
export function validJuntaPage({start=0,delta=20}={}) {
  if(!Number.isSafeInteger(start)||start<0||start>400||!Number.isSafeInteger(delta)||delta<1||delta>30) throw new RangeError('Paginación fuera de límites');
  return {start,delta};
}
export async function inspectJuntaCulturalPage({start=0,delta=20,fetcher=fetch}={}) {
  ({start,delta}=validJuntaPage({start,delta}));
  const url=new URL(JUNTA_BUSCADOR);
  url.searchParams.set('category',CATEGORY_RECENT);
  url.searchParams.set('modified','past-month');
  url.searchParams.set('start',String(start));
  url.searchParams.set('delta',String(delta));
  const response=await fetcher(url.toString(),{headers:{Accept:'text/html'},signal:AbortSignal.timeout(15000)});
  if(!response.ok) return {ok:false,status:response.status,url:url.toString(),escritura_d1:false};
  const type=response.headers.get('content-type')||'';
  if(!/text\/html/i.test(type))return {ok:false,status:response.status,error:'Tipo de contenido inesperado',escritura_d1:false};
  const size=Number(response.headers.get('content-length'));
  if(Number.isFinite(size)&&size>MAX_HTML)return {ok:false,error:'Respuesta demasiado grande',escritura_d1:false};
  const html=await response.text();
  if(html.length>MAX_HTML)return {ok:false,error:'Respuesta demasiado grande',escritura_d1:false};
  const results=inspectJuntaResults(html);
  const detalles=await inspectJuntaDetailsForCandidates(results.muestras,{fetcher,limit:3});
  return {ok:true,status:response.status,url:url.toString(),pagina:{start,delta},modo:'publicaciones_modificadas_ultimo_mes',advertencia_recencia:'La modificación reciente NO confirma una fecha de celebración reciente.',...results,detalles_consultados:detalles.length,detalles,escritura_d1:false,recoleccion_activada:false};
}

/** Vista previa de una ficha: los campos de celebración se leen solamente
 * después de su etiqueta explícita. El encabezado suele indicar el lugar. */
export function inspectJuntaDetail(html) {
  if (typeof html !== 'string') throw new TypeError('HTML de ficha requerido');
  const text=strip(html);
  // Muchas fichas incluyen un H1 de navegación. El <title> y og:title son
  // candidatos, nunca títulos de espectáculo confirmados; el título del
  // resultado del buscador permanece como encabezado contextual aparte.
  const matchHeader=/<h1\b[^>]*>([\s\S]*?)<\/h1\s*>/i.exec(html);
  const matchOg=/<meta\b(?=[^>]*\bproperty\s*=\s*["']og:title["'])(?=[^>]*\bcontent\s*=\s*["']([^"']+)["'])[^>]*>/i.exec(html)
    ?? /<meta\b(?=[^>]*\bcontent\s*=\s*["']([^"']+)["'])(?=[^>]*\bproperty\s*=\s*["']og:title["'])[^>]*>/i.exec(html);
  const matchTitle=/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i.exec(html);
  const generic=/^(navegaci[oó]n|men[uú]|inicio|junta de extremadura|buscar)$/i;
  const options=[matchOg?.[1],matchHeader?.[1],matchTitle?.[1]].map(v=>v?strip(v).slice(0,240):null).filter(v=>v&&!generic.test(v));
  const tituloPublicado=options[0]??null;
  // No se usa la fecha de actualización como fecha de la actividad.
  const windowStart=text.search(/Fecha de actualizaci[oó]n\s*:/i);
  const from=windowStart>=0?text.slice(windowStart):text;
  const windowEnd=from.search(/Otros eventos relacionados\s*:/i);
  const section=(windowEnd>=0?from.slice(0,windowEnd):from.slice(0,3000)).slice(0,4000);
  const date=/Fecha del evento\s*:?\s*(\d{1,2})\s+de\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\s+de\s+(\d{4})/i.exec(section);
  const months={enero:1,febrero:2,marzo:3,abril:4,mayo:5,junio:6,julio:7,agosto:8,septiembre:9,setiembre:9,octubre:10,noviembre:11,diciembre:12};
  let fecha=null;
  if(date) {
    const d=Number(date[1]),m=months[date[2].toLowerCase()],y=Number(date[3]);
    const dt=new Date(Date.UTC(y,m-1,d));
    if(y>=2000&&y<=2100&&dt.getUTCFullYear()===y&&dt.getUTCMonth()===m-1&&dt.getUTCDate()===d)
      fecha=`${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
  }
  const time=/Hora del evento\s*:?\s*([01]?\d|2[0-3]):([0-5]\d)/i.exec(section);
  // Texto del acto, no un título inventado: podría describir asistencia institucional.
  const beforeData=section.split(/Datos de inter[eé]s/i)[0];
  const withoutUpdate=beforeData.replace(/^Fecha de actualizaci[oó]n\s*:\s*\d{1,2}\/\d{1,2}\/\d{4}/i,'').trim();
  const actDescription=withoutUpdate.replace(/^(Imprimir\s+Enviar\s+Compartir\s*)+/i,'').trim().slice(0,700);
  const institutional=/(?:\basiste\b|\basistir[aá]\b|\bsecretari[ao] general\b|\bdirector(?:a)? general\b|\bconsejer[ao]\b|\bpresident[ae]\b)/i.test(actDescription);
  return {
    titulo_publicado:tituloPublicado,
    titulo_es_nombre_de_actividad_verificado:false,
    descripcion_del_acto:actDescription||null,
    fecha_evento_literal:date?.[0]??null,
    fecha_evento:fecha,
    hora_evento:time?`${time[1].padStart(2,'0')}:${time[2]}`:null,
    fecha_tomada_de_etiqueta_evento:Boolean(fecha),
    posible_acto_institucional:institutional,
    titulo_real_actividad_verificado:false,
    acceso_publico_verificado:false,
    apta_para_importacion:false,
  };
}

/** Comprueba solo unas pocas fichas para proteger el nivel gratuito de Workers. */
export async function inspectJuntaDetailsForCandidates(candidates,{fetcher=fetch,limit=3}={}) {
  if(!Number.isInteger(limit)||limit<1||limit>4) throw new RangeError('Límite inválido');
  const selected=candidates.slice(0,limit).filter(c=>permittedLink(c.enlace_contenido));
  return Promise.all(selected.map(async candidate=>{
    const url=permittedLink(candidate.enlace_contenido);
    try {
      const response=await fetcher(url,{headers:{Accept:'text/html'},signal:AbortSignal.timeout(6500)});
      if(!response.ok) return {enlace_contenido:url,ok:false,status:response.status};
      const type=response.headers.get('content-type')??'';
      if(!/text\/html/i.test(type))return {enlace_contenido:url,ok:false,error:'Contenido inesperado'};
      const bytes=Number(response.headers.get('content-length'));
      if(bytes>MAX_HTML)return {enlace_contenido:url,ok:false,error:'Página demasiado grande'};
      const html=await response.text();
      if(html.length>MAX_HTML)return {enlace_contenido:url,ok:false,error:'Página demasiado grande'};
      return {enlace_contenido:url,encabezado_buscador:candidate.titulo,ok:true,status:response.status,...inspectJuntaDetail(html)};
    }catch(e) {return {enlace_contenido:url,ok:false,error:'No se pudo consultar el detalle',tipo_error:e?.name??'Error'};}
  }));
}
