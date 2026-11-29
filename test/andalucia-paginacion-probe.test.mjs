import {test} from 'node:test';
import assert from 'node:assert/strict';
import {probeAndaluciaPages} from '../src/andalucia-paginacion-probe.js';
const root='https://www.juntadeandalucia.es/cultura/agendaculturaldeandalucia/';
const ev=(i)=>`<a href="${root}evento/evento-${i}">Evento ${i}</a>`;
const next=(page)=>`<a href="${root}actividades/por-provincia/sevilla?page=${page}">Cargar más</a>`;
const docs=[`<h2>5 Actividades</h2>${ev(1)}${ev(2)}${next(1)}`,`<h2>5 Actividades</h2>${ev(3)}${ev(4)}${next(2)}`,`<h2>5 Actividades</h2>${ev(5)}`];
const fetcher=async url=>({ok:true,text:async()=>docs[Number(new URL(url).searchParams.get('page')||0)]});
test('recorre hasta la última página sin pedir una página inexistente',async()=>{
 const urls=[]; const f=async url=>{urls.push(url);return fetcher(url)};
 const result=await probeAndaluciaPages(f,{maxPages:3});
 assert.equal(result.uniqueEventLinks,5);assert.equal(result.pagesRead,3);
 assert.equal(result.stopReason,'no_next_link');assert.equal(urls.length,3);
});
test('se detiene por presupuesto y nunca toca D1',async()=>{
 const result=await probeAndaluciaPages(fetcher,{maxPages:2});
 assert.equal(result.stopReason,'page_limit');assert.equal(result.writesD1,false);
});
test('rechaza provincias y presupuestos inválidos',async()=>{
 await assert.rejects(()=>probeAndaluciaPages(fetcher,{provincia:'x'}));
 await assert.rejects(()=>probeAndaluciaPages(fetcher,{maxPages:20}));
});
test('registra error de fuente, sin fabricar resultados',async()=>{
 const result=await probeAndaluciaPages(async()=>({ok:false,status:503}),{});
 assert.equal(result.ok,false);assert.equal(result.stopReason,'fetch_error');
});
