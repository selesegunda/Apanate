import test from 'node:test';
import assert from 'node:assert/strict';
import {PLAN_PROVINCES,extractPlanLinks,parsePlanEvent,previewPlan,previewAllPlans,planUrl} from '../src/andalucia-planes-ocio.js';
const listing=`<a href="/aaiicc/agendaculturaldeandalucia/evento/la-esencia-del-musico">La esencia del músico</a>
<a href="/cultura/agendaculturaldeandalucia/evento/la-esencia-del-musico">Duplicado</a>
<a href="/aaiicc/agendaculturaldeandalucia/espacios/gran-teatro-falla">Teatro</a>
<a href="/aaiicc/agendaculturaldeandalucia/evento/lope-expres">Lope exprés</a>`;
const cadiz=`<h1>La esencia del músico</h1><a>Plaza Fragela s/n, Cádiz. Cádiz</a><p>25 de Noviembre del 2026 - 26 de Noviembre del 2026</p><div>Sesiones a las 17:00, 18:00, 19:00 y 20:00 horas</div><div>Precio</div><div>15 €</div><footer>Sevilla</footer>`;
test('ocho rutas reales diferenciadas, sin inventar una pauta única',()=>{
 assert.equal(Object.keys(PLAN_PROVINCES).length,8);
 assert.match(planUrl('huelva'),/agenda-de-conciertos-en-huelva/);
 assert.match(planUrl('jaen'),/conciertos-en-jaen/);
});
test('normaliza alias y evita enlaces repetidos y espacios',()=>{
 const links=extractPlanLinks(listing);
 assert.equal(links.length,2); assert.equal(links[0].id,'la-esencia-del-musico');
});
test('extrae fechas, horas y precio sin confundir el pie de página',()=>{
 const e=parsePlanEvent(cadiz,{id:'la-esencia-del-musico',title:'La esencia',url:planUrl('cadiz')},'cadiz');
 assert.equal(e.province,'Cádiz'); assert.equal(e.provinceStatus,'coincide');
 assert.deepEqual([e.start,e.end],['2026-11-25','2026-11-26']);
 assert.deepEqual(e.times,['17:00','18:00','19:00','20:00']); assert.equal(e.price,'15 €');
});
test('no adjudica localidad del plan a fichas sin provincia',()=>{
 const e=parsePlanEvent('<h1>Acto cultural</h1><p>25 de Noviembre del 2026</p><footer>Sevilla</footer>',{id:'acto',title:'Acto',url:'https://example.com'},'cadiz');
 assert.equal(e.province,null); assert.equal(e.priceStatus,'desconocido');
});
test('diagnóstico paginado, sin D1',async()=>{
 const fetcher=async url=>({ok:true,text:async()=>url.includes('/evento/')?cadiz:listing});
 const r=await previewPlan(fetcher,'cadiz',0,1);
 assert.equal(r.totalLinks,2); assert.equal(r.nextOffset,1);
 assert.equal(r.events.length,1); assert.equal(r.writesD1,false);
});
test('inspecciona las ocho provincias y mantiene errores individuales',async()=>{
 const fetcher=async url=>({ok:!url.includes('conciertos-en-jaen'),status:503,text:async()=>url.includes('/evento/')?cadiz:listing});
 const all=await previewAllPlans(fetcher);
 assert.equal(all.results.length,8);assert.match(all.results.find(r=>r.province==='jaen').error,/503/);
});
