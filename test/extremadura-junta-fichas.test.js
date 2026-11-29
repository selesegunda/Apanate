import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectJuntaResults,validJuntaPage,inspectJuntaCulturalPage} from '../src/extremadura-junta-fichas.js';
const sample=`<nav><p>Evento de agenda</p></nav><h2>Resultados de búsqueda</h2><p>Se han encontrado 2 resultados</p><h3><a href="/actualidad/2026/muestra-cultural">Festival de teatro</a></h3><p>Turismo y cultura</p><span>Evento de agenda</span><h3><a href="/actualidad/2026/otra-noticia">Noticia de turismo</a></h3><p>Turismo y cultura</p><span>Noticia</span><h3><a href="/actualidad/2026/acto">MÉRIDA. Sede oficial</a></h3><p>Turismo y cultura Evento de agenda El consejero asiste a la presentación.</p>`;
test('separa cada ficha y su categoría, sin absorber la siguiente noticia',()=>{
 const r=inspectJuntaResults(sample);
 assert.equal(r.fichas_candidatas,2);
 assert.equal(r.muestras[0].titulo,'Festival de teatro');
 assert.equal(r.muestras[0].enlace_contenido,'https://www.juntaex.es/actualidad/2026/muestra-cultural');
 assert.equal(r.muestras[0].fecha_inicio,null);
 assert.equal(r.muestras[0].apta_para_importacion,false);
 assert.equal(r.muestras[1].posible_acto_institucional,true);
});
test('el filtro general Evento de agenda no se confunde con ficha',()=>{
 assert.equal(inspectJuntaResults('<p>Evento de agenda</p><h3><a href="/noticia">Hola mundo</a></h3><p>Noticia</p>').fichas_candidatas,0);
});
test('no acepta URLs externas ni javascript',()=>{
 const html='<h3><a href="https://malicioso.test/a">Concierto</a></h3><p>Evento de agenda</p><h3><a href="javascript:alert(1)">Música</a></h3><p>Evento de agenda</p>';
 assert.equal(inspectJuntaResults(html).fichas_candidatas,0);
});
test('no atribuye fechas ni municipios por proximidad',()=>{
 const r=inspectJuntaResults('<h3><a href="/ficha">Acto cultural</a></h3><div>Mérida 22/11/2026 Evento de agenda</div>');
 assert.equal(r.muestras[0].fecha_inicio,null);assert.equal(r.muestras[0].localidad,null);
});
test('deduplica enlace y respeta límite',()=>{
 const h='<h3><a href="/ficha">Evento uno</a></h3><div>Evento de agenda</div>';
 assert.equal(inspectJuntaResults(h+h,1).fichas_candidatas,1);
});
test('elimina scripts del texto',()=>{
 const r=inspectJuntaResults('<h3><a href="/ficha">Concierto <script>x()</script></a></h3><p>Evento de agenda</p>');
 assert.equal(r.muestras[0].titulo,'Concierto');
});
test('validación estricta de páginas',()=>{
 assert.deepEqual(validJuntaPage({start:20,delta:15}),{start:20,delta:15});
 for(const v of [{start:-1},{start:401},{delta:31},{start:'0'},{delta:0}]) assert.throws(()=>validJuntaPage(v));
});
test('mantiene endpoint solo lectura y consulta categoría adecuada',async()=>{
 let req;
 const fetcher=async (url,opts)=>{if(!req)req={url,opts};return {ok:true,status:200,headers:new Headers({'content-type':'text/html'}),text:async()=>sample};};
 const r=await inspectJuntaCulturalPage({fetcher});
 assert.equal(new URL(req.url).searchParams.get('category'),'117634');
 assert.equal(new URL(req.url).searchParams.get('modified'),'past-month');
 assert.equal(r.escritura_d1,false);assert.equal(r.recoleccion_activada,false);
 assert.equal(r.fichas_culturales_verificadas,0);
 assert.equal(r.fichas_candidatas,2);
});
test('HTTP 403 no se elude',async()=>{
 const r=await inspectJuntaCulturalPage({fetcher:async()=>({ok:false,status:403})});assert.equal(r.status,403);
});
test('rechaza respuesta que no sea HTML',async()=>{
 const r=await inspectJuntaCulturalPage({fetcher:async()=>({ok:true,status:200,headers:new Headers({'content-type':'application/json'})})});assert.equal(r.ok,false);
});
test('rechaza exceso de tamaño',async()=>{
 const r=await inspectJuntaCulturalPage({fetcher:async()=>({ok:true,status:200,headers:new Headers({'content-type':'text/html'}),text:async()=> 'x'.repeat(850001)})});assert.equal(r.ok,false);
});

import {inspectJuntaDetail,inspectJuntaDetailsForCandidates} from '../src/extremadura-junta-fichas.js';
const sampleDetail=`<html><h1>BADAJOZ. Pabellón La Granadilla</h1><p>Fecha de actualización: 29/4/2023</p><div>Imprimir Enviar Compartir</div><p>El director general de Deportes asiste a la final de la Copa.</p><h3>Datos de interés</h3><h4>Fecha del evento</h4><p>30 de abril de 2023</p><h4>Hora del evento</h4><p>12:00</p><h3>Otros eventos relacionados:</h3><p>12 de diciembre de 2026</p></html>`;
test('ficha separa fecha evento de fecha actualización y eventos relacionados',()=>{
 const r=inspectJuntaDetail(sampleDetail);
 assert.equal(r.fecha_evento,'2023-04-30');
 assert.equal(r.hora_evento,'12:00');
 assert.equal(r.posible_acto_institucional,true);
 assert.equal(r.apta_para_importacion,false);
 assert.equal(r.titulo_real_actividad_verificado,false);
 assert.equal(r.titulo_publicado,'BADAJOZ. Pabellón La Granadilla');
});
test('no asigna fecha de actualización ni fechas vecinas como evento',()=>{
 const r=inspectJuntaDetail('<h1>Sala Trajano</h1><p>Fecha de actualización: 22/11/2026</p><h3>Otros eventos relacionados:</h3>25 de noviembre de 2026');
 assert.equal(r.fecha_evento,null);
});
test('valida fechas imposibles y nunca inventa horarios',()=>{
 const r=inspectJuntaDetail('<h1>Prueba</h1>Fecha del evento 31 de febrero de 2026');
 assert.equal(r.fecha_evento,null);assert.equal(r.hora_evento,null);
});
test('consulta detalle oficial sin prometer importación',async()=>{
 const results=await inspectJuntaDetailsForCandidates([{enlace_contenido:'https://www.juntaex.es/w/final-copa-europea-de-baloncesto-silla-de-ruedas'}],{fetcher:async()=>({ok:true,status:200,headers:new Headers({'content-type':'text/html'}),text:async()=>sampleDetail})});
 assert.equal(results.length,1);assert.equal(results[0].fecha_evento,'2023-04-30');assert.equal(results[0].apta_para_importacion,false);
});
test('ignora enlaces de terceros y maneja errores HTTP',async()=>{
 const r=await inspectJuntaDetailsForCandidates([{enlace_contenido:'https://otro.es/ficha'},{enlace_contenido:'https://www.juntaex.es/w/ficha'}],{fetcher:async()=>({ok:false,status:403})});
 assert.equal(r.length,1);assert.equal(r[0].status,403);
});


test('no confunde la navegación con título de actividad',()=>{
 const html='<title>Junta de Extremadura</title><h1>Navegación</h1><p>Fecha del evento 11 de noviembre de 2026</p>';
 assert.equal(inspectJuntaDetail(html).titulo_publicado,null);
 assert.equal(inspectJuntaDetail(html).fecha_evento,'2026-11-11');
});
test('prefiere título de metadatos a cabecera genérica',()=>{
 const html='<meta property="og:title" content="CÁCERES. Gran Teatro"><h1>Navegación</h1><p>Fecha del evento 14 de noviembre de 2026</p>';
 const r=inspectJuntaDetail(html);
 assert.equal(r.titulo_publicado,'CÁCERES. Gran Teatro');
 assert.equal(r.titulo_es_nombre_de_actividad_verificado,false);
});
test('la modificación reciente no verifica celebración ni autoriza D1',async()=>{
 const r=await inspectJuntaCulturalPage({fetcher:async()=>({ok:true,status:200,headers:new Headers({'content-type':'text/html'}),text:async()=>'<h3><a href="/w/ficha">Concierto</a></h3><p>Turismo y cultura Evento de agenda</p>'})});
 assert.equal(r.modo,'publicaciones_modificadas_ultimo_mes');
 assert.match(r.advertencia_recencia,/NO confirma/);
 assert.equal(r.escritura_d1,false);
});
