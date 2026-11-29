/**
 * ¡Apañate! – Extractores candidatos para Extremadura.
 * Funciones puras, SIN llamadas de red, SIN escritura en D1 y SIN modificación de cron.
 * Una noticia o una fecha descontextualizada NO se transforma en sesión.
 */
export const EXTREMADURA_FUENTES = Object.freeze({
  caceres: 'ext-dip-caceres-cultura-rest',
  badajoz: 'ext-dip-badajoz',
  junta: 'ext-junta',
});

export function htmlToText(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,' ')
    .replace(/<[^>]*>/g,' ')
    .replace(/&nbsp;|&#160;/gi,' ')
    .replace(/&aacute;/gi,'á').replace(/&eacute;/gi,'é').replace(/&iacute;/gi,'í')
    .replace(/&oacute;/gi,'ó').replace(/&uacute;/gi,'ú').replace(/&ntilde;/gi,'ñ')
    .replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'")
    .replace(/&amp;/gi,'&').replace(/&lt;/gi,'<').replace(/&gt;/gi,'>')
    .replace(/&#(\d+);/g, (_,n)=>String.fromCodePoint(Number(n)))
    .replace(/\s+/g,' ').trim();
}
function textField(x) { return typeof x === 'string' ? x.trim() : null; }
function candidate({fuente, id, titulo, url, texto, raw, tipo, evidencia=[]}) {
  return {
    fuente_clave:fuente, evento_id:String(id), titulo,
    enlace_contenido:url, descripcion_texto:texto,
    tipo_candidato:tipo, evidencia,
    // Nunca inferir fecha, municipio, provincia concreta, ni precio.
    fecha_inicio:null, fecha_fin:null, municipio:null, precio_original:null,
    fecha_evento_verificada:false,
    // Solo metadatos del documento: no se interpretan como sesiones.
    datos_originales:raw,
  };
}
const NEWS = /\b(fallo\s+(?:del\s+)?jurado|fallo\s+premios|convocatoria\s+abierta|bases\s+(?:de\s+)?(?:la\s+)?convocatoria|resoluci[oó]n\s+de\s+ayudas)\b/i;
const CULTURE = /\b(exposici[oó]n|teatro|concierto|m[uú]sica|cine|festival|representaci[oó]n|actuaci[oó]n|taller|jornadas|recital|espect[aá]culo)\b/i;
/** Conserva documentos por ID, sin inventar una sesión por fecha de publicación. */
export function extractCaceresPosts(posts) {
  if (!Array.isArray(posts)) throw new TypeError('WordPress: respuesta no es una lista');
  return posts.filter(p=>p && Number.isSafeInteger(p.id) && p.id>0 && p.link && p.title?.rendered)
    .map(p=>{
      const titulo=htmlToText(p.title.rendered);
      const texto=htmlToText(p.content?.rendered || p.excerpt?.rendered || '');
      const tipo = NEWS.test(titulo) ? 'noticia_o_convocatoria'
        : CULTURE.test(`${titulo} ${texto}`) ? 'actividad_por_validar' : 'sin_datos_suficientes';
      const item=candidate({fuente:EXTREMADURA_FUENTES.caceres,id:p.id,titulo,
        url:p.link,texto,raw:p,tipo,evidencia:[]});
      item.fecha_publicacion = textField(p.date); // metadata, NO sesión
      item.fecha_modificacion = textField(p.modified);
      return item;
    });
}

function stripHtmlWithBoundaries(html) {
  return html.replace(/<\/(?:li|p|div|tr|article|h[1-6])\s*>/gi,' \n ')
    .replace(/<br\s*\/?>/gi,' \n ');
}
const DATE = '(?:[0-3]?\\d[-/][01]?\\d[-/]20\\d{2})';
const DATE_RANGE = new RegExp(`(?:Del\\s+)?(${DATE})\\s+al\\s+(${DATE})`, 'gi');
const DATE_SINGLE = new RegExp(`^(${DATE})$`);
/**
 * Badajoz publica una sección «Eventos activos o próximos a comenzar».
 * Primero se devuelven los renglones y fragmentos detectados, sin forzar parejas
 * título/fecha a falta de comprobar el DOM real de cada evento.
 */
export function inspectBadajozListings(html, max=20) {
  if (typeof html !== 'string') throw new TypeError('Badajoz: HTML obligatorio');
  const formatted=stripHtmlWithBoundaries(html);
  const stripped=formatted.replace(/<[^>]+>/g,' ').replace(/&nbsp;/gi,' ');
  const lines=stripped.split(/\n/).map(htmlToText).filter(Boolean);
  const section=lines.findIndex(s=>/Eventos activos o pr[oó]ximos a comenzar/i.test(s));
  const end=lines.findIndex((s,i)=>i>section && /Eventos del d[ií]a|Enlaces de inter[eé]s/i.test(s));
  const sample=section>=0?lines.slice(section+1,end>section?end:section+25):[];
  const possible=sample.join(' ').match(new RegExp(`(?:Del\\s+${DATE}\\s+al\\s+${DATE})|${DATE}`,'gi'))||[];
  return {
    fuente_clave:EXTREMADURA_FUENTES.badajoz,
    seccion_encontrada:section>=0,
    fragmentos:sample.slice(0, max).map(x=>x.slice(0,200)),
    fechas_textuales:possible.slice(0, max),
    registros_individuales_verificados:0,
    nota:'La sección contiene indicios pero aún no hay enlace/ID/fecha enlazados por ficha.'
  };
}

/**
 * La URL actual de la Junta conduce a agenda institucional, no a un catálogo
 * validado de planes culturales. No convertir actos de autoridades en conciertos.
 */
export function inspectJuntaAgenda(html) {
  if (typeof html!=='string') throw new TypeError('Junta: HTML obligatorio');
  const text=htmlToText(html);
  return {
    fuente_clave: EXTREMADURA_FUENTES.junta,
    agenda_institucional: /Agenda institucional/i.test(text),
    contiene_eventos_culturales_verificados:false,
    registros_individuales_verificados:0,
    nota:'La página es institucional; hay que encontrar fichas culturales concretas y sus enlaces.'
  };
}

export function summariseCandidates(caceres, badajoz, junta) {
  return {
    escritura_d1:false,
    caceres:{documentos:caceres.length, actividades_por_validar:caceres.filter(p=>p.tipo_candidato==='actividad_por_validar').length},
    badajoz:{seccion_encontrada:badajoz.seccion_encontrada, registros_verificados:0},
    junta:{agenda_institucional:junta.agenda_institucional, registros_verificados:0},
    estado:'extractores_candidatos_sin_importacion'
  };
}

/**
 * Extractor de las fichas «Eventos del día» de dip-badajoz.es/eventos.
 * ÚNICAMENTE acepta un bloque que contenga encabezado de evento y etiquetas
 * Inicio/Fin explícitas; fechas sueltas del calendario no crean sesiones.
 * La identificación es provisional: título + inicio + posición dentro de la
 * página, y deberá contrastarse con el HTML vivo antes de escribir en D1.
 */
export function extractBadajozDayCards(html, pageUrl = 'https://www.dip-badajoz.es/eventos/index.php') {
  if (typeof html !== 'string') throw new TypeError('Badajoz: HTML obligatorio');
  const dayIndex = html.search(/Eventos\s+del\s+d[ií]a/i);
  if (dayIndex < 0) return [];
  const region = html.slice(dayIndex).split(/(?:Pie\s+de\s+P[aá]gina|<footer\b)/i)[0];
  // Respetar saltos de encabezados y párrafos en vez de concatenar el calendario.
  const lines = region
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<\/(?:div|p|h[1-6]|section|article|li|tr)\s*>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .split('\n').map(htmlToText).filter(Boolean);
  const normalizedDate = value => {
    const m = String(value ?? '').match(/^(\d{1,2})[-/](\d{1,2})[-/](20\d{2})$/);
    if (!m) return null;
    const d = Number(m[1]), mon = Number(m[2]), y = Number(m[3]);
    const dt = new Date(Date.UTC(y, mon - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mon - 1 || dt.getUTCDate() !== d) return null;
    return `${y}-${String(mon).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
  };
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const start = lines[i].match(/^Inicio:\s*(\d{1,2}[-/]\d{1,2}[-/]20\d{2})$/i);
    if (!start) continue;
    // Un título inmediatamente anterior a Inicio, no la fecha del selector de día.
    const title = lines[i - 1];
    if (!title || /^(?:Eventos del d[ií]a|\d+ de \w+|Inicio:|Fin:|Lugar:)/i.test(title)) continue;
    const fechaInicio = normalizedDate(start[1]);
    if (!fechaInicio) continue;
    let fechaFin = null, lugar = null, descripcion = [];
    let j = i + 1;
    for (; j < lines.length && j < i + 24; j++) {
      if (/^Inicio:/i.test(lines[j]) || /^Cerrar$/i.test(lines[j])) break;
      const fin = lines[j].match(/^Fin:\s*(\d{1,2}[-/]\d{1,2}[-/]20\d{2})$/i);
      if (fin) { fechaFin = normalizedDate(fin[1]); continue; }
      const lugarMatch = lines[j].match(/^Lugar:\s*(.+)$/i);
      if (lugarMatch) { lugar = lugarMatch[1]; continue; }
      if (lines[j].length > 15 && !/^Enlace:/i.test(lines[j])) descripcion.push(lines[j]);
    }
    // Si la fecha de fin precede a inicio, no inventar un intervalo válido.
    if (fechaFin && fechaFin < fechaInicio) fechaFin = null;
    out.push({
      fuente_clave: EXTREMADURA_FUENTES.badajoz,
      titulo: title, fecha_inicio: fechaInicio, fecha_fin: fechaFin,
      lugar_celebracion: lugar, nombre_localidad: null, precio_original: null,
      descripcion_texto: descripcion.join(' ').slice(0, 4000) || null,
      enlace_contenido: pageUrl,
      fecha_evento_verificada: false, // patrón en muestras; validar HTML vivo antes de D1
      fecha_etiquetada_en_ficha: true,
      identificador_estable_verificado: false,
      lista_para_d1: false,
      evidencia: ['Ficha Eventos del día', 'Etiqueta Inicio'],
    });
    i = j - 1;
  }
  return out;
}

/** Revisiones de candidatos de Cáceres, preservando el cuerpo original sin
 * convertir la fecha de publicación, premios o convocatorias en sesiones. */
export function splitCaceresCandidates(posts) {
  const rows = extractCaceresPosts(posts);
  return {
    candidatos: rows.filter(r => r.tipo_candidato === 'actividad_por_validar'),
    documentos_no_evento: rows.filter(r => r.tipo_candidato === 'noticia_o_convocatoria'),
    indeterminados: rows.filter(r => r.tipo_candidato === 'sin_datos_suficientes'),
    // Todas las publicaciones siguen recuperables; clasificar no es descartar.
    total_recibidos: rows.length, escritura_d1: false,
  };
}
