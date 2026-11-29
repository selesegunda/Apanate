import test from 'node:test';
import assert from 'node:assert/strict';
import {diagnoseExtremadura, describeExtremadura, inspectHtmlStructure} from '../src/extremadura-diagnostico.js';
const response = (body, type = 'application/json') => ({ok:true,status:200,headers:{get:k=>k==='content-type'?type:null},text:async()=>body});
test('inspecciona tres fuentes y las alternativas de Cultura de Cáceres sin escribir D1 ni activar importación',async()=>{
  const urls=[];
  const fake=async url=>{urls.push(url);return url.includes('tribe/events') ? response(JSON.stringify({events:[{id:42,title:'Prueba',start_date:'2026-11-22'}],total:100,total_pages:100})) : url.includes('wp-json') ? response(JSON.stringify([{id:7,date:'2026-11-22'}])) : url.includes('/feed/') ? response('<rss><channel><item><pubDate>Hoy</pubDate></item></channel></rss>','application/rss+xml') : response('<html><form><h1>Eventos</h1></form></html>','text/html')};
  const result=await diagnoseExtremadura(fake);
  assert.equal(result.sources.length,7);
  assert.equal(result.escritura_d1,false);
  assert.equal(result.recoleccion_activada,false);
  assert.equal(result.sources[0].pagination.total_pages,100);
  assert.deepEqual(result.sources[0].sample_fields,['id','title','start_date']);
  assert.equal(result.sources[1].indicative_markers.calendar,false);
  assert.equal(result.sources[6].indicative_markers.form,true);
  assert.equal(urls.length,7);
});
test('distingue error de red y HTML de falso JSON',async()=>{
  const x=await diagnoseExtremadura(async url=>{if(url.includes('juntaex.es'))throw Error('not reachable');return response('<html>no json</html>')});
  assert.equal(x.sources[0].format,'unparseable_json');
  assert.equal(x.sources[6].ok,false);
  assert.equal(x.sources[6].error,'connection_failed');
});
test('no incluye contenido de fichas ni HTML en respuesta',()=>{
  const x=describeExtremadura({type:'html'},'text/html','<html><p>Dato privado</p>Evento</html>');
  assert.equal(JSON.stringify(x).includes('Dato privado'),false);
});

test('identifica rutas y metadatos sin devolver títulos ni HTML',()=>{
 const html = `<a href="/events/evento-cultural/">Evento privado</a><a href="/events/evento-cultural/">Repetido</a><a href="https://other.example/secret">Fuera</a><time datetime="2026-11-22">Fecha</time>`;
 const x=inspectHtmlStructure(html, 'https://eventos.dip-caceres.es/events/list/');
 assert.equal(x.event_link_candidates,2);
 assert.equal(x.distinct_event_paths,1);
 assert.equal(x.html_date_markers.time_tags,1);
 assert.equal(JSON.stringify(x).includes('Evento privado'),false);
 assert.equal(JSON.stringify(x).includes('other.example'),false);
});
test('un bloqueo HTTP 403 de la API no desencadena evasión de controles',async()=>{
 const fake=async url=> url.includes('wp-json') ? {ok:false,status:403,headers:{get:()=>null}} : response('<html><a href="/events/list/">Agenda</a></html>','text/html');
 const result=await diagnoseExtremadura(fake);
 assert.equal(result.sources[0].status,403);
 assert.equal(result.caceres_public_web_available,true);
 assert.equal(result.escritura_d1,false);
});

test('comprueba cultura, RSS y REST sin descargar ni publicar contenido de actividades', async () => {
 const fake = async url => url.includes('cultura.dip-caceres.es')
   ? url.includes('/feed/') ? response('<rss><channel><item><pubDate>2026</pubDate></item></channel></rss>','application/rss+xml')
   : url.includes('/wp-json/') ? response(JSON.stringify([{id:1,date:'2026-11-22',title:{rendered:'Título de prueba'}}]))
   : response('<html><a href="/nuestro-teatro-xi-edicion-2026/">Título de prueba</a></html>','text/html')
   : {ok:false,status:403,headers:{get:()=>null}};
 const x = await diagnoseExtremadura(fake);
 assert.equal(x.caceres_cultura_accessible,true);
 assert.equal(x.sources.find(z=>z.key==='ext-dip-caceres-cultura-feed').entries_observed,1);
 assert.equal(x.sources.find(z=>z.key==='ext-dip-caceres-cultura-rest').returned_posts,1);
 assert.equal(x.escritura_d1,false);
 assert.equal(x.sources.find(z=>z.key==='ext-dip-caceres-cultura-rest').post_previews[0].title,'Título de prueba');
});

test('v4 detecta campos de evento sin inventar la fecha de actividad', async () => {
 const {inspectEventSignals} = await import('../src/extremadura-diagnostico.js');
 const x = inspectEventSignals('<p>Inicio: 10-11-2026 Fin: 12-11-2026 Lugar: Badajoz Precio: gratuito</p>');
 assert.equal(x.inicio_labels,1);
 assert.equal(x.fin_labels,1);
 assert.equal(x.lugar_labels,1);
 assert.equal(x.dates_visible_unique,2);
 assert.equal(x.date_strings_are_event_dates_verified,false);
});
test('v4 revisa noviembre y paginación, y preserva las fechas editoriales por separado', async () => {
 const urls = [];
 const mock = async (url) => {
   urls.push(url);
   if(url.includes('wp-json/wp/v2'))return {ok:true,status:200,headers:{get:k=>({'content-type':'application/json','x-wp-total':'82','x-wp-totalpages':'17'}[k]??null)},text:async()=>JSON.stringify([{id:23,type:'post',date:'2026-11-22',acf:{municipio:'Cáceres'},content:{rendered:'<p>Inicio: 20-12-2026 Lugar: Mérida</p>'}}])};
   if(url.includes('tribe/events'))return response('{"events":[]}');
   if(url.includes('/feed/'))return response('<rss></rss>','application/rss+xml');
   return response('<html>Inicio: 22-11-2026 Fin: 24-11-2026 Lugar: Mérida</html>','text/html');
 };
 const result=await diagnoseExtremadura(mock);
 assert.ok(urls.some(u=>u.includes('anyo=2026&mes=11')));
 assert.ok(urls.some(u=>u.includes('start=0&delta=20')));
 const wp = result.sources.find(x=>x.key==='ext-dip-caceres-cultura-rest');
 assert.equal(wp.pagination.total_posts,82);
 assert.equal(wp.publication_dates_not_event_dates,true);
 assert.deepEqual(wp.acf_fields,['municipio']);
 assert.equal(wp.content_signals[0].dates_visible_unique,1);
});

test('v5 fechas en contexto: no afirma que sean fechas de eventos', async () => {
 const {dateContexts} = await import('../src/extremadura-diagnostico.js');
 const x = dateContexts('<h2>Festival</h2><p>Comienza el 25 de noviembre de 2026 en pueblo</p><p>Publicado 2026-11-10</p>');
 assert.equal(x.length,2);
 assert.equal(x[0].date_literal,'25 de noviembre de 2026');
 assert.equal(x[0].event_date_verified,false);
});
test('v5 enlaces: evita ficheros adjuntos y dominios externos', async () => {
 const {candidateLinks} = await import('../src/extremadura-diagnostico.js');
 const x = candidateLinks('<a href="/agenda/actividad-1">Visita teatral</a><a href="/ficheros/agenda/foto.jpg">Foto</a><a href="https://otro.es/eventos/hola">externo</a>', 'https://www.dip-badajoz.es/eventos/');
 assert.equal(x.length,1);
 assert.equal(x[0].event_verified,false);
});
test('v5 WordPress muestra títulos y fecha editorial sin convertirla en sesión', async () => {
 const {describeExtremadura} = await import('../src/extremadura-diagnostico.js');
 const row = {id:23,date:'2026-11-22T11:00:00',title:{rendered:'Teatro en pueblos'},link:'https://cultura.dip-caceres.es/teatro/',content:{rendered:'<p>Actuación el 27 de noviembre de 2026</p>'}};
 const x = describeExtremadura({type:'wpjson'},'application/json',JSON.stringify([row]));
 assert.equal(x.post_previews[0].publication_date,'2026-11-22T11:00:00');
 assert.equal(x.post_previews[0].event_verified,false);
 assert.equal(x.post_previews[0].date_contexts[0].date_literal,'27 de noviembre de 2026');
});


test('v6 separa noticias y candidatas a actividad sin confirmar sesiones',async()=>{
 const {classifyCulturaPost} = await import('../src/extremadura-diagnostico.js');
 const base = {id:1,link:'https://cultura.dip-caceres.es/teatro/',content:{rendered:'<p>Del 7 de noviembre al 12 de diciembre, 21 localidades</p>'}};
 const x=classifyCulturaPost({...base,title:{rendered:'Nuestro Teatro. XI Edición. 2026'}});
 assert.equal(x.classification,'actividad_por_validar');
 assert.equal(x.event_date_verified,false);
 const y=classifyCulturaPost({...base,title:{rendered:'Fallo del jurado del Premio'}});
 assert.equal(y.classification,'noticia_o_convocatoria');
 const z=classifyCulturaPost({...base,title:{rendered:'Convocatoria abierta'}});
 assert.equal(z.classification,'noticia_o_convocatoria');
});
test('v6 identifica zona de eventos de Badajoz sin producir fichas falsas',async()=>{
 const {badajozCandidateSummary} = await import('../src/extremadura-diagnostico.js');
 const x=badajozCandidateSummary('<h2>Eventos activos o próximos a comenzar</h2><p>Énfasis en la forma Del 16-10-2025 al 29-11-2026</p>');
 assert.equal(x.section_found,true);
 assert.ok(x.date_fragments.length>0);
 assert.equal(x.records_extracted,0);
});
