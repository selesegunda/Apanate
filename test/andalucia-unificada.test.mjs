import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {previewAndaluciaUnified} from '../src/andalucia-raiz.js';
const root='https://www.juntadeandalucia.es/aaiicc/agendaculturaldeandalucia';
const a=(path,title)=>`<a href="/aaiicc/agendaculturaldeandalucia/${path}">${title}</a>`;
const pages={
 [`${root}/actividades/por-temas`]:a('actividades/por-temas/exposiciones','Exposiciones')+a('evento/muestra','Muestra'),
 [`${root}/planes-de-ocio/por-temas`]:a('planes-de-ocio/por-temas/espectaculos','Espectáculos')+a('planes-de-ocio/agenda-de-conciertos-en-cadiz-2026-programacion-y-entradas','Conciertos Cádiz')+a('planes-de-ocio/talleres','Talleres'),
 [`${root}/actividades/por-temas/exposiciones`]:a('planes-de-ocio/exposiciones','Exposiciones de Andalucía'),
 [`${root}/planes-de-ocio/por-temas/espectaculos`]:a('planes-de-ocio/talleres','Talleres'),
 [`${root}/planes-de-ocio/agenda-de-conciertos-en-cadiz-2026-programacion-y-entradas`]:a('evento/concierto','Concierto')+a('evento/muestra','Muestra'),
 [`${root}/planes-de-ocio/talleres`]:a('evento/taller','Taller'),
 [`${root}/planes-de-ocio/exposiciones`]:a('evento/muestra','Muestra'),
};
const fetcher=async url=>({ok:url in pages,status:url in pages?200:404,text:async()=>pages[url]});
test('Cádiz es un plan del catálogo, no fuente propia; eventos sin duplicar',async()=>{
 const r=await previewAndaluciaUnified(fetcher,{maxTopics:2,maxPlans:3});
 assert.equal(r.readOnly,true);assert.equal(r.writesD1,false);
 assert.ok(r.plansInspected.some(x=>x.title==='Conciertos Cádiz'));
 assert.deepEqual(new Set(r.events.map(x=>x.id)),new Set(['muestra','concierto','taller']));
 assert.equal(r.uniqueEventLinks,3);
});
test('respeta presupuesto y no consulta fichas',async()=>{
 const requested=[];
 await previewAndaluciaUnified(async u=>{requested.push(u);return fetcher(u);},{maxTopics:0,maxPlans:1});
 assert.equal(requested.length,3);
 assert.ok(requested.every(url=>!url.includes('/evento/')));
 await assert.rejects(previewAndaluciaUnified(fetcher,{maxPlans:100}));
});
