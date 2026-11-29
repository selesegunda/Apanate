import test from 'node:test';
import assert from 'node:assert/strict';
import {htmlToText, extractCaceresPosts, inspectBadajozListings, inspectJuntaAgenda, summariseCandidates} from '../src/extremadura-extractores.js';
const posts=[
 {id:30730,link:'https://cultura.dip-caceres.es/nuestro-teatro/',date:'2026-11-04T12:56:29',title:{rendered:'Nuestro Teatro. XI Edición. 2026'},content:{rendered:'<p>Del 7 de noviembre al 12 de diciembre en 21 localidades</p>'}},
 {id:30784,link:'https://cultura.dip-caceres.es/fallo/',date:'2026-11-20T10:41:43',title:{rendered:'Fallo del jurado del III Premio de Novela Gráfica'},content:{rendered:'<p>El 30 de octubre</p>'}},
 {id:30616,link:'https://cultura.dip-caceres.es/expo/',date:'2026-10-21T13:37:58',title:{rendered:'ERROR 422 · BEATRIZ CASTELA'},content:{rendered:'<p>Exposición del 22 de octubre al 21 de noviembre, entrada libre</p>'}},
];
test('limpia HTML y entidades comunes',()=>assert.equal(htmlToText('<p>C&aacute;ceres &amp; teatro</p>'),'Cáceres & teatro'));
test('rechaza estructuras inválidas',()=>assert.throws(()=>extractCaceresPosts({}),/lista/));
test('clasifica noticia, teatro, exposición sin inventar sesiones',()=>{
 const got=extractCaceresPosts(posts);
 assert.deepEqual(got.map(x=>x.tipo_candidato),['actividad_por_validar','noticia_o_convocatoria','actividad_por_validar']);
 for (const row of got) {assert.equal(row.fecha_inicio,null);assert.equal(row.municipio,null);assert.equal(row.precio_original,null);assert.equal(row.fecha_evento_verificada,false);}
 assert.equal(got[0].fecha_publicacion,'2026-11-04T12:56:29');
 assert.equal(got[0].evento_id,'30730');
});
test('conserva documento original sin alterar',()=>assert.equal(extractCaceresPosts(posts)[0].datos_originales,posts[0]));
test('descarta WP sin id o enlace',()=>assert.equal(extractCaceresPosts([{id:null,title:{rendered:'X'}}, ...posts]).length,3));
test('Badajoz conserva indicios sin crear eventos falsos',()=>{
 const r=inspectBadajozListings('<div>Eventos activos o próximos a comenzar</div><p>Énfasis en la forma</p><p>Del 16-10-2025 al 29-11-2026</p><div>Eventos del día 22 de Noviembre</div>');
 assert.equal(r.seccion_encontrada,true);assert.equal(r.registros_individuales_verificados,0);assert.ok(r.fechas_textuales.length);
});
test('Badajoz no inventa si no hay sección',()=>assert.equal(inspectBadajozListings('<p>sin eventos</p>').fragmentos.length,0));
test('Junta diferencia agenda institucional',()=>assert.equal(inspectJuntaAgenda('<h1>Agenda institucional</h1>').agenda_institucional,true));
test('Junta no presume eventos culturales por fecha',()=>assert.equal(inspectJuntaAgenda('22/11/2026').registros_individuales_verificados,0));
test('resumen mantiene bandera sin escritura',()=>assert.equal(summariseCandidates(extractCaceresPosts(posts),inspectBadajozListings(''),inspectJuntaAgenda('')).escritura_d1,false));
import {extractBadajozDayCards, splitCaceresCandidates} from '../src/extremadura-extractores.js';
test('Badajoz extrae Inicio Fin y Lugar de ficha, no del calendario',()=>{
 const html=`<div>Eventos activos o próximos a comenzar</div><p>29-11-2026</p><h2>Eventos del día</h2><h3>22 de Noviembre</h3><article><h4>Efecto Dulcinea. El monólogo</h4><p>Inicio: 22-11-2026</p><p>Fin: 22-11-2026</p><p>Una representación teatral para todos los públicos.</p><p>Lugar: Calamonte, teatro municipal</p><button>Cerrar</button></article><footer>Pie de Página</footer>`;
 const out=extractBadajozDayCards(html);
 assert.equal(out.length,1); assert.equal(out[0].titulo,'Efecto Dulcinea. El monólogo');
 assert.equal(out[0].fecha_inicio,'2026-11-22');
 assert.equal(out[0].fecha_fin,'2026-11-22');
 assert.equal(out[0].lugar_celebracion,'Calamonte, teatro municipal');
 assert.equal(out[0].lista_para_d1,false);
});
test('Badajoz no convierte fechas del listado en fichas',()=>assert.deepEqual(extractBadajozDayCards('<p>Eventos activos o próximos a comenzar 22-11-2026</p>'),[]));
test('Badajoz no inventa fechas inválidas',()=>assert.equal(extractBadajozDayCards('<h2>Eventos del día</h2><h3>Concierto</h3><p>Inicio: 31-02-2026</p>').length,0));
test('Cáceres separa sin perder documentos',()=>{
 const result=splitCaceresCandidates(posts);
 assert.equal(result.candidatos.length,2);assert.equal(result.documentos_no_evento.length,1);
 assert.equal(result.total_recibidos,3);assert.equal(result.escritura_d1,false);
});
