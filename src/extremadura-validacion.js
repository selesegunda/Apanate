/** Verificación limitada, pública y de solo lectura; no autoriza importación. */
import {previewBadajoz, previewCaceres, previewJunta} from './extremadura-vista-previa.js';
const result = x => x.status === 'fulfilled' ? {ok:true,...x.value} : {ok:false,error:String(x.reason?.message||x.reason).slice(0,150)};
export async function validateExtremadura({page=1,year=2026,month=11,day=22}={}, fetcher=fetch) {
  if (!Number.isSafeInteger(page)||page<1||page>58) throw Error('Página inválida');
  const d=new Date(Date.UTC(year,month-1,day));
  if(d.getUTCFullYear()!==year || d.getUTCMonth()!==month-1 || d.getUTCDate()!==day) throw Error('Fecha inválida');
  d.setUTCDate(d.getUTCDate()+1);
  const [ca, b1,b2, ju] = (await Promise.allSettled([
    previewCaceres(page,fetcher),previewBadajoz(year,month,day,fetcher),
    previewBadajoz(d.getUTCFullYear(),d.getUTCMonth()+1,d.getUTCDate(),fetcher),previewJunta(fetcher)
  ])).map(result);
  const ids=x=>new Set(x.ok?x.muestras.map(r=>r.identidad_candidata).filter(Boolean):[]);
  const a=ids(b1),b=ids(b2), shared=[...a].filter(x=>b.has(x));
  return {diagnostico:'extremadura-validacion-identidades-v1',escritura_d1:false,recoleccion_activada:false,
    caceres:ca.ok?{ok:true,pagina:ca.pagina,recibidos:ca.recibidos,paginas_totales:ca.paginas_totales,
      publicaciones_totales:ca.publicaciones_totales,id_publicaciones:ca.candidatos.map(x=>x.evento_id),sesiones_confirmadas:0}:ca,
    badajoz:{dia_1:b1,dia_2:b2,identidades_iguales_en_dos_dias:shared,posibles_duplicados_detectados:shared.length,
      nota:'Son huellas provisionales, no IDs oficiales ni prueba de estabilidad tras correcciones.'},
    junta:ju.ok?{ok:true,agenda_institucional:ju.agenda_institucional,fichas_culturales_verificadas:0}:ju,
    pendientes:['Permisos de reutilización por fuente','Reconciliación de IDs si cambian fichas','Fechas reales y localidades sin inferencias']};
}
