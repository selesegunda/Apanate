/**
 * Identidades candidatas de Extremadura: no son IDs oficiales.
 * No escribe en D1 ni autoriza importar datos sin validación de origen/licencia.
 */
const normalize = (value) => typeof value === 'string'
  ? value.normalize('NFKC').toLocaleLowerCase('es').replace(/\s+/g, ' ').trim()
  : '';
function validISO(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y,m-1,d));
  return date.getUTCFullYear()===y && date.getUTCMonth()===m-1 && date.getUTCDate()===d;
}
function hex(buffer) { return Array.from(new Uint8Array(buffer), b => b.toString(16).padStart(2,'0')).join(''); }
async function digest(data) {
  const bytes = new TextEncoder().encode(data);
  return hex(await crypto.subtle.digest('SHA-256', bytes));
}
/**
 * Devuelve una identidad por contenido, NO un identificador oficial o permanente.
 * Título, día de comienzo y lugar son obligatorios. No se usa posición de la ficha
 * ni URL con selector de día, que provocarían duplicados en un calendario.
 */
export async function identityForBadajoz(row) {
  if (!row || row.fuente_clave !== 'ext-dip-badajoz') return {id:null, motivo:'fuente_no_valida'};
  const title=normalize(row.titulo), place=normalize(row.lugar_celebracion);
  if (title.length < 4 || place.length < 4 || !validISO(row.fecha_inicio))
    return {id:null,motivo:'faltan_titulo_fecha_o_lugar'};
  if (row.fecha_fin && (!validISO(row.fecha_fin) || row.fecha_fin < row.fecha_inicio))
    return {id:null,motivo:'fecha_fin_invalida'};
  const parts=[row.fuente_clave,title,row.fecha_inicio,place];
  const sha=await digest(JSON.stringify(parts));
  return {id:`provisional-${sha.slice(0,32)}`,motivo:'huella_contenido_no_id_oficial',
    advertencia:'La corrección del título, lugar o fecha puede generar otra identidad; no activa D1.'};
}
export function identityForCaceres(row) {
  const id=String(row?.evento_id ?? '');
  if (row?.fuente_clave !== 'ext-dip-caceres-cultura-rest' || !/^[1-9]\d*$/.test(id))
    return {id:null,motivo:'id_wordpress_no_valido'};
  return {id, motivo:'id_wordpress_estable_por_publicacion_no_por_sesion'};
}
