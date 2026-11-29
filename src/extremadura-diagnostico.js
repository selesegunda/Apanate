/**
 * Diagnóstico de solo lectura de tres agendas extremeñas.
 * No escribe en D1, no publica cuerpos HTML ni fichas, y no se ejecuta en cron.
 * Los datos que informa son indicios de estructura, NO confirmación de cobertura.
 */
const SOURCES = [
  {key: 'ext-dip-caceres', name: 'Diputación de Cáceres', url: 'https://eventos.dip-caceres.es/wp-json/tribe/events/v1/events?per_page=1&page=1', type: 'json'},
  {key: 'ext-dip-caceres-web', name: 'Diputación de Cáceres · calendario público', url: 'https://eventos.dip-caceres.es/events/list/', type: 'html'},
  {key: 'ext-dip-caceres-cultura', name: 'Diputación de Cáceres · Área de Cultura', url: 'https://cultura.dip-caceres.es/category/actividades/', type: 'html'},
  {key: 'ext-dip-caceres-cultura-feed', name: 'Diputación de Cáceres · RSS Cultura', url: 'https://cultura.dip-caceres.es/category/actividades/feed/', type: 'xml'},
  {key: 'ext-dip-caceres-cultura-rest', name: 'Diputación de Cáceres · API WordPress Cultura', url: 'https://cultura.dip-caceres.es/wp-json/wp/v2/posts?per_page=5&page=1', type: 'wpjson'},
  {key: 'ext-dip-badajoz', name: 'Diputación de Badajoz', url: 'https://www.dip-badajoz.es/eventos/index.php?anyo=2026&mes=11', type: 'html'},
  {key: 'ext-junta', name: 'Junta de Extremadura', url: 'https://www.juntaex.es/buscador?category=117634&start=0&delta=20', type: 'html'},
];

/** Lee un máximo de bytes, incluso ante respuestas enormes o sin Content-Length. */
async function readLimited(response, limit) {
  const declared = Number(response.headers?.get?.('content-length'));
  if (declared > limit) return {error: 'response_too_large'};
  if (!response.body?.getReader) {
    const text = await response.text();
    return text.length > limit ? {error: 'response_too_large'} : {text};
  }
  const reader = response.body.getReader();
  const parts = []; let size = 0;
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) return {error: 'response_too_large'};
      parts.push(value);
    }
  } finally { await reader.cancel().catch(() => {}); }
  const merged = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {merged.set(part, offset); offset += part.byteLength;}
  return {text: new TextDecoder().decode(merged)};
}
/** Señales de campos de actividad, no registros confirmados. No se deducen municipios ni precios. */
export function inspectEventSignals(html) {
  const dateStrings = [...new Set((html.match(/\b(?:[0-3]?\d[\/-][01]?\d[\/-]20\d{2}|20\d{2}-[01]\d-[0-3]\d)\b/g) || []))];
  return {
    dates_visible_unique: dateStrings.length,
    dates_visible_sample: dateStrings.slice(0, 6),
    inicio_labels: (html.match(/\bInicio\s*:/gi) || []).length,
    fin_labels: (html.match(/\bFin\s*:/gi) || []).length,
    lugar_labels: (html.match(/\bLugar\s*:/gi) || []).length,
    municipality_labels: (html.match(/\bMunicipio\s*:/gi) || []).length,
    price_labels: (html.match(/\b(?:Precio|Gratuito|Gratis|Entrada libre)\b/gi) || []).length,
    date_strings_are_event_dates_verified: false,
  };
}
/** Extrae únicamente indicios técnicos; no almacena ni muestra contenidos de fichas. */
export function inspectHtmlStructure(html, baseUrl) {
  const links = [];
  const occurrences = new Map();
  const anchorPattern = /<a\b[^>]*?href\s*=\s*["']([^"']{1,1200})["'][^>]*>/gi;
  for (const match of html.matchAll(anchorPattern)) {
    try {
      const url = new URL(match[1].replace(/&amp;/g, '&'), baseUrl);
      if (!['http:', 'https:'].includes(url.protocol)) continue;
      const base = new URL(baseUrl);
      if (url.hostname !== base.hostname) continue;
      const key = url.pathname;
      occurrences.set(key, (occurrences.get(key)||0)+1);
      if (links.length < 500) links.push(url);
    } catch { /* no URL válido */ }
  }
  const params = [...new Set(links.flatMap(url => [...url.searchParams.keys()]))].slice(0, 20);
  const eventLinks = links.filter(url =>
    /\/(?:event|events|evento|agenda|actividad)(?:\/|$)/i.test(url.pathname) ||
    /(?:evento|event|id_evento|id)=/i.test(url.search)
  );
  const distinct = [...new Set(eventLinks.map(x => x.pathname))];
  // Solo paths de la misma web; no devolvemos títulos ni cuerpos de eventos.
  const examplePaths = distinct.slice(0, 5).map(x => x.slice(0, 180));
  return {
    anchors_total: [...html.matchAll(/<a\b/gi)].length,
    same_host_links_sampled: links.length,
    event_link_candidates: eventLinks.length,
    distinct_event_paths: distinct.length,
    example_event_paths: examplePaths,
    query_parameter_names: params,
    html_date_markers: {
      time_tags: (html.match(/<time\b/gi)||[]).length,
      datetime_attributes: (html.match(/\bdatetime\s*=/gi)||[]).length,
      iso_dates: [...new Set(html.match(/\b20\d{2}-\d{2}-\d{2}\b/g)||[])].length,
      date_input_fields: (html.match(/<input\b[^>]*(?:date|fecha)[^>]*>/gi)||[]).length,
    },
    integration_hints: {
      tribe_events_markup: /tribe-events|tribe_event|tribe-events-calendar/i.test(html),
      pagination_links: /rel=["']next["']|class=["'][^"']*(?:pagination|paginacion|pager)/i.test(html),
      month_navigation: /(?:[?&](?:mes|month|anyo|year)=)|tribe-events-calendar-month/i.test(html),
      event_detail_markup: /(?:schema.org\/Event|itemtype=["'][^"']*Event|class=["'][^"']*evento)/i.test(html)
    }
  };
}
/** Muestras acotadas para atribuir fechas a fichas; NO verifican fechas de celebración. */
export function dateContexts(html, max = 5) {
  if (typeof html !== 'string') return [];
  const text = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ').replace(/&(?:nbsp|amp|quot|lt|gt);/gi, ' ')
    .replace(/&#(?:x[0-9a-f]+|[0-9]+);/gi, ' ').replace(/\s+/g, ' ').trim();
  const rx = /\b(?:20\d{2}-[01]\d-[0-3]\d|[0-3]?\d[\/-][01]?\d[\/-]20\d{2}|[0-3]?\d\s+de\s+(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)(?:\s+de\s+20\d{2})?)\b/gi;
  const out = []; const seen = new Set();
  for (const match of text.matchAll(rx)) {
    const context = text.slice(Math.max(0, match.index - 65), Math.min(text.length, match.index + match[0].length + 95));
    const key = `${match[0]}:${context}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({date_literal: match[0], context: context.slice(0, 180), event_date_verified: false});
    if (out.length >= max) break;
  }
  return out;
}
/** Enlaces internos que podrían conducir a fichas; no se consideran actividades aún. */
export function candidateLinks(html, baseUrl, max = 6) {
  const results = []; const seen = new Set();
  for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const href = m[1].match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1];
    if (!href) continue;
    let url;
    try {url = new URL(href.replace(/&amp;/g, '&'), baseUrl);} catch {continue;}
    if (url.protocol !== 'https:' || url.hostname !== new URL(baseUrl).hostname) continue;
    const path = url.pathname.toLowerCase();
    if (!/(?:\/agenda|\/eventos|\/evento|\/actividades|\/actualidad)/.test(path)) continue;
    if (/\.(?:jpg|jpeg|png|gif|pdf|svg|webp)$/i.test(path)) continue;
    const link = url.origin + url.pathname + url.search;
    if (seen.has(link)) continue;
    seen.add(link);
    const label = m[2].replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0, 105);
    results.push({url: link.slice(0, 280), label, event_verified: false});
    if (results.length >= max) break;
  }
  return results;
}
/** Selección prudente de publicaciones culturales: NO confirma que sean un evento individual. */
export function classifyCulturaPost(row) {
  const title = String(row?.title?.rendered || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const body = String(row?.content?.rendered || '');
  const plain = body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const excluded = /\b(?:fallo\s+(?:del?\s+)?(?:jurado|premios?)|convocatoria\s+abierta|bases\s+(?:del?|de\s+la)\s+concurso|licitaci[oó]n)\b/i.test(title);
  const hasProgramming = /\b(?:exposici[oó]n|concierto|teatro|espect[aá]culo|representaciones?|proyecci[oó]n|festival|recital|visita\s+guiada)\b/i.test(title+' '+plain);
  const dates = dateContexts(body, 4);
  return {
    id: Number.isSafeInteger(row?.id) ? row.id : null,
    title: title.slice(0, 150),
    link: typeof row?.link === 'string' && /^https:\/\/cultura\.dip-caceres\.es\//i.test(row.link) ? row.link.slice(0, 300) : null,
    classification: excluded ? 'noticia_o_convocatoria' : hasProgramming && dates.length ? 'actividad_por_validar' : 'sin_datos_suficientes',
    dates_in_text: dates.map(x=>x.date_literal),
    event_date_verified: false,
    note: 'No equivale a una ficha de evento; un programa puede contener múltiples sesiones.'
  };
}
/** Devuelve candidatos de la lista pública de Badajoz, sin asignar fechas a ciegas. */
export function badajozCandidateSummary(html) {
  const text = String(html).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,' ')
    .replace(/<[^>]+>/g,' ').replace(/&nbsp;|&#160;/gi,' ')
    .replace(/&amp;/gi,'&').replace(/\s+/g,' ').trim();
  const section = text.match(/Eventos activos o pr[oó]ximos a comenzar([\s\S]{0,5000})/i)?.[1] || '';
  const dated = [...section.matchAll(/\b(?:Del\s+)?(?:[0-3]?\d-[01]?\d-20\d{2})(?:\s+al\s+[0-3]?\d-[01]?\d-20\d{2})?/gi)].slice(0,12);
  return {
    section_found: !!section,
    date_fragments: dated.map(x=>({date_text:x[0].slice(0,60), surrounding_text:section.slice(Math.max(0,x.index-90),Math.min(section.length,x.index+x[0].length+45)).slice(0,180), event_date_verified:false})),
    records_extracted:0,
    note:'Fragmentos textuales, no eventos individualizados: no se importan.'
  };
}
function fields(obj) {return obj && typeof obj === 'object' && !Array.isArray(obj) ? Object.keys(obj).slice(0, 35) : [];}
export function describeExtremadura(source, contentType, text) {
  if (source.type === 'xml') {
    return {format: 'xml', content_type: contentType,
      bytes_observed: new TextEncoder().encode(text).byteLength,
      rss_feed: /<rss\b|<feed\b/i.test(text),
      entries_observed: (text.match(/<item\b|<entry\b/gi) || []).length,
      dates_observed: (text.match(/<pubDate\b|<updated\b|<published\b/gi) || []).length};
  }
  if (source.type === 'wpjson') {
    let body;
    try {body = JSON.parse(text);} catch {return {format: 'unparseable_json', content_type: contentType};}
    const rows = Array.isArray(body) ? body : [];
    return {format: 'json', content_type: contentType, root_is_array: Array.isArray(body),
      returned_posts: rows.length, sample_fields: fields(rows[0]),
      date_fields_present: fields(rows[0]).filter(k=>/date|modified/i.test(k)),
      acf_fields: fields(rows[0]?.acf),
      content_signals: rows.slice(0, 5).map(row => ({
        post_id: Number.isSafeInteger(row?.id) ? row.id : null,
        post_type: typeof row?.type === 'string' ? row.type : null,
        has_content: typeof row?.content?.rendered === 'string' && row.content.rendered.length > 0,
        ...inspectEventSignals(typeof row?.content?.rendered === 'string' ? row.content.rendered : ''),
      })),
      publication_dates_not_event_dates: true,
      post_classification: rows.slice(0, 5).map(classifyCulturaPost),
      post_previews: rows.slice(0, 5).map(row => ({
        id: Number.isSafeInteger(row?.id) ? row.id : null,
        title: typeof row?.title?.rendered === 'string' ? row.title.rendered.replace(/<[^>]*>/g, '').slice(0, 125) : null,
        link: typeof row?.link === 'string' && /^https:\/\/cultura\.dip-caceres\.es\//i.test(row.link) ? row.link.slice(0, 300) : null,
        publication_date: typeof row?.date === 'string' ? row.date.slice(0, 22) : null,
        date_contexts: dateContexts(row?.content?.rendered || '', 3),
        event_verified: false,
      }))};
  }
  if (source.type === 'json') {
    let body;
    try {body = JSON.parse(text);} catch {return {format: 'unparseable_json', content_type: contentType};}
    const events = Array.isArray(body?.events) ? body.events : Array.isArray(body) ? body : [];
    const sample = events.find(x => x && typeof x === 'object') || null;
    return {format: 'json', root_fields: fields(body), events_array: Array.isArray(body?.events),
      returned_events: events.length, sample_fields: fields(sample),
      pagination: {
        total: Number.isSafeInteger(body?.total) ? body.total : null,
        total_pages: Number.isSafeInteger(body?.total_pages) ? body.total_pages : null,
        next_rest_url_available: typeof body?.next_rest_url === 'string',
      },
      date_fields_present: fields(sample).filter(k => /date|start|end/i.test(k))};
  }
  return {format: 'html', content_type: contentType,
    bytes_observed: new TextEncoder().encode(text).byteLength,
    indicative_markers: {
      calendar: /calendario|calendar|datepicker|eventos del d[ií]a/i.test(text),
      event: /eventos|evento de agenda|event/i.test(text),
      form: /<form[\s>]/i.test(text),
      pagination: /paginaci[oó]n|page=|p[aá]gina|rel=["']next["']/i.test(text),
      embedded_json_ld: /application\/ld\+json/i.test(text),
    },
    structure: inspectHtmlStructure(text, source.url),
    event_field_signals: inspectEventSignals(text),
    date_contexts: dateContexts(text, 6),
    candidate_links: candidateLinks(text, source.url, 7),
    ...(source.key === 'ext-dip-badajoz' ? {badajoz_candidates: badajozCandidateSummary(text)} : {}),
    ...(source.key === 'ext-junta' ? {junta_review: {events_extracted: 0, note: 'La página mezcla contenido institucional; se necesita identificar la plantilla de fichas antes de importar.'}} : {})};
}
async function inspect(source, fetcher, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const response = await fetcher(source.url, {
      headers: {Accept: ['json','wpjson'].includes(source.type) ? 'application/json' : source.type === 'xml' ? 'application/rss+xml, application/atom+xml, application/xml' : 'text/html'},
      signal: ctrl.signal,
    });
    if (!response.ok) return {key: source.key, name: source.name, ok: false, status: response.status};
    const contentType = response.headers?.get?.('content-type') || '';
    const body = await readLimited(response, 700_000);
    if (body.error) return {key: source.key, name: source.name, ok: false, error: body.error};
    const meta = describeExtremadura(source, contentType, body.text);
    if (source.type === 'wpjson') {
      const total = Number(response.headers?.get?.('x-wp-total'));
      const pages = Number(response.headers?.get?.('x-wp-totalpages'));
      meta.pagination = {
        total_posts: Number.isSafeInteger(total) && total >= 0 && response.headers?.get?.('x-wp-total') != null ? total : null,
        total_pages: Number.isSafeInteger(pages) && pages >= 0 && response.headers?.get?.('x-wp-totalpages') != null ? pages : null,
      };
    }
    return {key: source.key, name: source.name, ok: true, status: response.status, ...meta};
  } catch (error) {
    return {key: source.key, name: source.name, ok: false,
      error: error?.name === 'AbortError' ? 'timeout' : 'connection_failed'};
  } finally {clearTimeout(timer);}
}
export async function diagnoseExtremadura(fetcher = fetch) {
  const sources = await Promise.all(SOURCES.map(x => inspect(x, fetcher, 12000)));
  const caceresApi = sources.find(x => x.key === 'ext-dip-caceres');
  const caceresWeb = sources.find(x => x.key === 'ext-dip-caceres-web');
  const cultura = sources.filter(x => x.key.startsWith('ext-dip-caceres-cultura'));
  const culturaOk = cultura.some(x => x.ok);
  return {diagnostico: 'extremadura', inspected_at: new Date().toISOString(),
    escritura_d1: false, recoleccion_activada: false,
    note: 'Diagnóstico v6, solo lectura: incluye contexto de fechas, títulos de publicaciones y enlaces candidatos, NO eventos confirmados. Las fechas de publicación WordPress NO son fechas de celebración. Sin permisos de reutilización verificados.',
    caceres_public_web_available: !!caceresWeb?.ok, caceres_cultura_accessible: culturaOk, caceres_api_status: caceresApi?.status || null, sources};
}
