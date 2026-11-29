/** Vista previa REAL, limitada y de solo lectura. No consulta ni modifica D1. */
import { extractCaceresPosts, extractBadajozDayCards, inspectJuntaAgenda } from './extremadura-extractores.js';
import { identityForBadajoz } from './extremadura-identidades.js';

const ENDPOINTS = Object.freeze({
  caceres: 'https://cultura.dip-caceres.es/wp-json/wp/v2/posts',
  badajoz: 'https://www.dip-badajoz.es/eventos/index.php',
  junta: 'https://www.juntaex.es/actualidad/agenda',
});
const TIMEOUT_MS = 12000;
const MAX_RESPONSE_BYTES = 600000;

async function requestText(url, fetcher) {
  const response = await fetcher(url, {
    headers: { Accept: 'application/json, text/html;q=0.9', 'User-Agent': 'Apanate-Agenda-Importer/1.0' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const size = Number(response.headers?.get?.('content-length'));
  if (Number.isFinite(size) && size > MAX_RESPONSE_BYTES) throw new Error('Respuesta demasiado grande');
  const text = await response.text();
  if (text.length > MAX_RESPONSE_BYTES) throw new Error('Respuesta demasiado grande');
  return { text, response };
}

function sanitizeError(error) { return String(error?.message || error).slice(0, 160); }
const compact = row => ({
  fuente_clave: row.fuente_clave, evento_id: row.evento_id,
  titulo: row.titulo, enlace_contenido: row.enlace_contenido,
  tipo_candidato: row.tipo_candidato, fecha_publicacion: row.fecha_publicacion,
  fecha_inicio: row.fecha_inicio, fecha_evento_verificada: row.fecha_evento_verificada,
});

/** Consulta una página de WordPress, sin excluir publicaciones, y sin convertir fechas de publicación en sesiones. */
export async function previewCaceres(page, fetcher = fetch) {
  if (!Number.isInteger(page) || page < 1 || page > 1000) throw new Error('Página inválida');
  const url = new URL(ENDPOINTS.caceres);
  url.searchParams.set('page', String(page));
  url.searchParams.set('per_page', '5');
  const { text, response } = await requestText(url.toString(), fetcher);
  const posts = JSON.parse(text);
  const rows = extractCaceresPosts(posts);
  return {
    fuente: 'ext-dip-caceres-cultura-rest',
    pagina: page, recibidos: posts.length, documentos_con_id: rows.length,
    paginas_totales: Number(response.headers?.get?.('x-wp-totalpages')) || null,
    publicaciones_totales: Number(response.headers?.get?.('x-wp-total')) || null,
    candidatos: rows.slice(0, 5).map(compact),
    sesiones_confirmadas: 0,
    nota: 'Los 5 documentos se conservan sin filtrar; su fecha de publicación no es la del evento.',
  };
}

/** Badajoz: obtiene una fecha concreta para ver fichas completas, no solo el calendario. */
export async function previewBadajoz(year, month, day, fetcher = fetch) {
  if (!Number.isInteger(year) || year < 2000 || year > 2100 ||
      !Number.isInteger(month) || month < 1 || month > 12 ||
      !Number.isInteger(day) || day < 1 || day > 31 ||
      new Date(Date.UTC(year, month - 1, day)).getUTCDate() !== day) throw new Error('Fecha inválida');
  const url = new URL(ENDPOINTS.badajoz);
  for (const [key, value] of Object.entries({ anyo: year, mes: month, dia: day })) {
    url.searchParams.set(key, String(value));
  }
  const { text } = await requestText(url.toString(), fetcher);
  const cards = extractBadajozDayCards(text, url.toString());
  const identities = await Promise.all(cards.slice(0, 5).map(identityForBadajoz));
  return {
    fuente: 'ext-dip-badajoz', fecha_consultada: `${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`,
    fichas_candidatas: cards.length,
    muestras: cards.slice(0, 5).map(({titulo, fecha_inicio, fecha_fin, lugar_celebracion, enlace_contenido, lista_para_d1}, idx) => ({
      titulo, fecha_inicio, fecha_fin, lugar_celebracion, enlace_contenido, lista_para_d1,
      identidad_candidata: identities[idx].id, tipo_identidad: identities[idx].motivo
    })),
    nota: 'Las huellas por contenido NO son identificadores oficiales; si cambian título, fecha o lugar pueden duplicarse. Sigue sin habilitar D1.',
  };
}

/** La agenda de la Junta sigue siendo institucional: muestra el bloqueo, no inventa eventos. */
export async function previewJunta(fetcher = fetch) {
  const { text } = await requestText(ENDPOINTS.junta, fetcher);
  const review = inspectJuntaAgenda(text);
  return { fuente: 'ext-junta', agenda_institucional: review.agenda_institucional,
    fichas_culturales_verificadas: 0,
    nota: 'No se importan noticias ni actos institucionales como planes culturales.' };
}

export async function previewExtremadura({page = 1, year = 2026, month = 11, day = 22} = {}, fetcher = fetch) {
  const results = await Promise.allSettled([
    previewCaceres(page, fetcher), previewBadajoz(year, month, day, fetcher), previewJunta(fetcher),
  ]);
  const labels = ['caceres', 'badajoz', 'junta'];
  const fuentes = Object.fromEntries(results.map((result, idx) => [labels[idx], result.status === 'fulfilled'
    ? { ok: true, ...result.value }
    : { ok: false, error: sanitizeError(result.reason) }]));
  return { diagnostico: 'extremadura-vista-previa', inspeccion: new Date().toISOString(),
    escritura_d1: false, recoleccion_activada: false, fuentes };
}
