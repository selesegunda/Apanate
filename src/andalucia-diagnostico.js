/**
 * Diagnóstico de solo lectura de la API andaluza.
 * Nunca importa eventos ni escribe en D1.
 * La respuesta expone únicamente metadatos y nombres de campos, no fichas.
 */
const BASE = 'https://datos.juntadeandalucia.es/api/v0/schedule';
const ENDPOINTS = Object.freeze({count: `${BASE}/count`, spec: `${BASE}/openapi.json`});

function describe(value) {
  if (Array.isArray(value)) return {type: 'array', length: value.length,
    keys_first_element: value[0] && typeof value[0] === 'object' ? Object.keys(value[0]).slice(0, 35) : []};
  if (value && typeof value === 'object') return {type: 'object', keys: Object.keys(value).slice(0, 35)};
  return {type: typeof value, value: typeof value === 'number' ? value : undefined};
}

async function readSmallJson(url, fetcher, timeoutMs, maxBytes) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetcher(url, {headers: {Accept: 'application/json'}, signal: controller.signal});
    if (!response.ok) return {ok: false, http_status: response.status};
    const size = Number(response.headers?.get?.('content-length'));
    if (Number.isFinite(size) && size > maxBytes) return {ok: false, error: 'document_too_large'};
    const text = await response.text();
    if (text.length > maxBytes) return {ok: false, error: 'document_too_large'};
    let json;
    try {json = JSON.parse(text);} catch {return {ok: false, error: 'invalid_json'};}
    return {ok: true, json};
  } catch (error) {
    return {ok: false, error: error?.name === 'AbortError' ? 'timeout' : 'connection_failed'};
  } finally {
    clearTimeout(timer);
  }
}

export async function diagnoseAndalucia(fetcher = fetch) {
  const [count, spec] = await Promise.all([
    readSmallJson(ENDPOINTS.count, fetcher, 10000, 100_000),
    readSmallJson(ENDPOINTS.spec, fetcher, 10000, 1_000_000),
  ]);
  const result = {
    fuente: 'Junta de Andalucía · Agenda de eventos',
    licencia: 'CC BY 4.0',
    inspected_at: new Date().toISOString(),
    count: count.ok ? {ok: true, structure: describe(count.json),
      count_value: typeof count.json === 'number' ? count.json : null} : count,
    openapi: spec.ok ? {ok: true, version: String(spec.json.openapi ?? ''),
      paths: Object.keys(spec.json.paths ?? {}).slice(0, 40),
      search_parameters: Object.entries(spec.json.paths ?? {})
        .filter(([p]) => p.endsWith('/search'))
        .flatMap(([, methods]) => (methods.get?.parameters ?? []).map(p => p.name)).slice(0, 30),
    } : spec,
    escritura_d1: false,
  };
  return result;
}


/** Muestreo solo de metadatos: no devuelve descripciones ni datos personales. */
function outline(value, depth = 0) {
  if (Array.isArray(value)) return {tipo: 'array', longitud: value.length, primero: depth < 3 && value.length ? outline(value[0], depth+1) : null};
  if (value && typeof value === 'object') {
    const campos = {};
    for (const [key, val] of Object.entries(value).slice(0, 35)) {
      campos[key] = depth < 3 ? outline(val, depth+1) : typeof val;
    }
    return {tipo: 'object', campos};
  }
  return {tipo: value === null ? 'null' : typeof value};
}

/** Lee hasta un tope, incluyendo errores HTTP para saber qué exige la API. */
async function inspectResponse(url, fetcher, timeoutMs = 12000, limit = 16000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetcher(url, {
      headers: { Accept: 'application/json' }, signal: controller.signal,
    });
    const reader = response.body?.getReader?.();
    let text = '';
    if (reader) {
      const decoder = new TextDecoder();
      while (text.length < limit) {
        const {value, done} = await reader.read();
        if (done) break;
        text += decoder.decode(value, {stream: true});
      }
      await reader.cancel().catch(() => {});
    } else {
      text = await response.text();
    }
    text = text.slice(0, limit);
    let json;
    try { json = JSON.parse(text); } catch { json = null; }
    return {
      ok: response.ok, http_status: response.status,
      ...(!response.ok ? {error_detail: json ?? text.slice(0, 1800)} : {}),
      ...(response.ok ? {structure: json !== null ? outline(json) : {tipo:'texto_parcial', primeras_letras: text.slice(0, 180)}} : {}),
    };
  } catch (error) {
    return {ok:false, error: error?.name === 'AbortError' ? 'timeout' : 'connection_failed'};
  } finally {
    clearTimeout(timer);
  }
}

export async function sampleAndalucia(fetcher = fetch) {
  const [count, spec, esquema] = await Promise.all([
    readSmallJson(`${BASE}/count`, fetcher, 12000, 100_000),
    readSmallJson(`${BASE}/openapi.json`, fetcher, 12000, 1_000_000),
    // Solo un acceso a /all; extrae unas fichas y cancela la descarga.
    inspectAndaluciaRecords(fetcher),
  ]);
  const total = count.ok ? count.json?.count?.result : null;
  const paths = spec.ok ? spec.json?.paths ?? {} : {};
  const contracts = Object.entries(paths)
    .filter(([path]) => /\/(search|search\/not_restrictive|all)$/.test(path))
    .map(([path, methods]) => ({
      path, metodos: Object.entries(methods).filter(([m]) => ['get','post'].includes(m))
        .map(([method, operation]) => ({
          method,
          parametros: (operation.parameters ?? []).map(p => ({
            name: p.name, required: Boolean(p.required), in: p.in,
            type: p.schema?.type ?? null, default: p.schema?.default ?? null,
          })),
          requiere_body: Boolean(operation.requestBody?.required),
        })),
    }));
  return {
    fuente: 'Junta de Andalucía · Agenda de eventos',
    comprobacion: 'solo_lectura_sin_filtros_editoriales',
    contador: count.ok ? {valor: typeof total === 'number' ? total : null, estructura: outline(count.json)} : count,
    contratos_openapi: spec.ok ? contracts : {error: spec.error ?? spec.http_status},
    muestras: [{endpoint: 'all', ok: esquema.ok, registros_examinados: esquema.registros_examinados ?? 0}],
    esquema_fichas: esquema,
    escritura_d1: false,
  };
}

/**
 * Extrae una muestra pequeña de objetos de la exportación /all sin descargar
 * ni guardar el conjunto completo. Los campos de texto largos no se exponen.
 * El análisis es solo lectura y no puede escribir en D1.
 */
export async function inspectAndaluciaRecords(fetcher = fetch, options = {}) {
  const maxRecords = options.maxRecords ?? 12;
  const maxChars = options.maxChars ?? 750_000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  let reader;
  try {
    const response = await fetcher(`${BASE}/all?format=json`, {
      headers: { Accept: 'application/json' }, signal: controller.signal,
    });
    if (!response.ok) return { ok: false, http_status: response.status };
    if (!response.body?.getReader) return { ok: false, error: 'sin_lectura_streaming' };
    reader = response.body.getReader();
    const decoder = new TextDecoder();
    let consumed = 0, started = false, collecting = false;
    let nesting = 0, quoted = false, escaped = false, current = '';
    const rows = [];
    let endOfArray = false;
    while (rows.length < maxRecords && consumed < maxChars) {
      const {value, done} = await reader.read();
      if (done) break;
      const chunk = decoder.decode(value, {stream: true});
      consumed += chunk.length;
      if (consumed > maxChars) break;
      for (const char of chunk) {
        if (!started) {
          if (/\s/.test(char)) continue;
          if (char !== '[') return {ok:false, error:'json_no_es_array'};
          started = true;
          continue;
        }
        if (!collecting) {
          if (char === '{') {
            collecting = true; nesting = 1; current = '{'; quoted = false; escaped = false;
          } else if (char === ']') {
            endOfArray = true;
            break;
          } else if (!/[\s,]/.test(char)) {
            return {ok:false, error:'elemento_no_es_objeto'};
          }
          continue;
        }
        current += char;
        if (quoted) {
          if (escaped) escaped = false;
          else if (char === '\\') escaped = true;
          else if (char === '"') quoted = false;
        } else if (char === '"') quoted = true;
        else if (char === '{' || char === '[') nesting++;
        else if (char === '}' || char === ']') nesting--;
        if (nesting === 0) {
          try { rows.push(JSON.parse(current)); }
          catch { return {ok:false, error:'ficha_json_invalida'}; }
          collecting = false; current = '';
          if (rows.length >= maxRecords) break;
        }
      }
      if (endOfArray) break;
    }
    const fields = {};
    for (const row of rows) {
      for (const [key,val] of Object.entries(row)) {
        const entry = fields[key] ??= {tipos: [], presentes: 0, con_valor: 0};
        entry.presentes++;
        const type = Array.isArray(val) ? 'array' : val === null ? 'null' : typeof val;
        if (!entry.tipos.includes(type)) entry.tipos.push(type);
        if (val !== null && val !== '') entry.con_valor++;
        if (entry.ejemplo === undefined && val !== null && val !== '' &&
            /(?:provinc|municip|local|locat|town|city|lugar|place|fecha|date|start|end|cost|precio|price|free|amount|enlace|url|link|postal|zip|coord|lat|lon|^id$)/i.test(key)) {
          if (typeof val === 'string') entry.ejemplo = val.slice(0, 90);
          else if (typeof val === 'number' || typeof val === 'boolean') entry.ejemplo = val;
          else if (Array.isArray(val)) entry.ejemplo = {tipo:'array',longitud:val.length, primero_tipo:typeof val[0]};
          else if (typeof val === 'object') entry.ejemplo = {claves:Object.keys(val).slice(0, 10)};
        }
      }
    }
    // Inspección específica de estructuras anidadas, sin exponer textos libres.
    // Se muestran claves y valores tipados solo de fechas, provincias y coordenadas.
    const compuestos = {};
    for (const key of ['date_registration','province','coordinates','more_info','image','organisms','themes','matter']) {
      const examples = rows.filter(row => Array.isArray(row[key]) && row[key].length)
        .slice(0, 3).map(row => {
          const item = row[key][0];
          if (!item || typeof item !== 'object') return {tipo: typeof item};
          const campos = {};
          for (const [name, v] of Object.entries(item).slice(0, 16)) {
            const safeKey = /^(date|start|end|from|to|day|month|year|province|name|id|code|latitude|longitude|lat|lon|lng|x|y|type|value|label|title|url|link|href|location|municipality|city|place)$/i.test(name);
            campos[name] = {tipo: Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v};
            if (safeKey && (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean')) {
              campos[name].ejemplo = String(v).slice(0, 95);
            }
          }
          return {campos};
        });
      compuestos[key] = {registros_con_lista: rows.filter(row => Array.isArray(row[key]) && row[key].length).length, ejemplos: examples};
    }
    return {
      ok: rows.length > 0, registros_examinados: rows.length,
      detalle_campos_compuestos: compuestos,
      caracteres_leidos_aprox: consumed,
      muestra_parcial: !endOfArray,
      nota: 'Esquema obtenido de una muestra, no es un recuento del conjunto completo.',
      campos: fields,
    };
  } catch (err) {
    return {ok:false, error:err?.name === 'AbortError' ? 'timeout' : String(err?.message || 'fallo_lectura').slice(0,130)};
  } finally {
    clearTimeout(timer);
    await reader?.cancel?.().catch(() => {});
  }
}
