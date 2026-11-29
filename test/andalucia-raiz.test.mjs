import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {discoverRootLinks,previewAndaluciaRoot,previewAndaluciaTopic} from '../src/andalucia-raiz.js';
const sample=`<a href="/aaiicc/agendaculturaldeandalucia/actividades/por-temas/exposiciones">Exposiciones</a>
<a href="/cultura/agendaculturaldeandalucia/planes-de-ocio/por-temas/fiestas-y-tradiciones">Fiestas y tradiciones</a>
<a href="/aaiicc/agendaculturaldeandalucia/planes-de-ocio/teatro-2026">Teatro regional</a>
<a href="/aaiicc/agendaculturaldeandalucia/evento/actividad-de-museo">Taller museo</a>
<a href="/aaiicc/agendaculturaldeandalucia/evento/actividad-de-museo">Repetido</a>
<a href="https://otro.com/aaiicc/agendaculturaldeandalucia/evento/externo">No</a>`;
const fake=async url=>({ok:true,text:async()=>url.includes('/evento/')?'<h1>Taller museo</h1><p>Precio: Gratis</p>':sample});
test('descubre temáticas, planes y eventos variados, elimina duplicados y host ajeno',()=>{
 const result=discoverRootLinks(sample);assert.equal(result.length,4);assert.equal(result.filter(x=>x.kind==='tema').length,2);assert.equal(result.filter(x=>x.kind==='plan').length,1);assert.equal(result.filter(x=>x.kind==='evento').length,1);
});
test('raíz temáticas y eventos sin consultar fichas por defecto',async()=>{
 const result=await previewAndaluciaRoot(fake,{origen:'actividades'});
 assert.equal(result.readOnly,true);assert.equal(result.writesD1,false);assert.equal(result.totalPlans,1);assert.equal(result.totalEvents,1);assert.equal(result.details.length,0);assert.equal(result.topics.length,2);
});
test('sin provincia del listado no inventa ninguna al analizar fichas',async()=>{
 const result=await previewAndaluciaRoot(fake,{origen:'planes',detail:true});
 assert.equal(result.details.length,1);assert.equal(result.details[0].listingProvince,null);assert.equal(result.details[0].provinceStatus,'sin_confirmar');
});
test('selección temática detecta planes y eventos directos',async()=>{
 const result=await previewAndaluciaTopic(fake,{ruta:'actividades/por-temas/exposiciones',detail:true});
 assert.equal(result.items.length,2);assert.equal(result.results.length,2);assert.equal(result.results[0].events.length,1);
});
test('evita rutas y límites no autorizados',async()=>{
 await assert.rejects(previewAndaluciaTopic(fake,{ruta:'../../admin'}));
 await assert.rejects(previewAndaluciaRoot(fake,{limit:50}));
});
