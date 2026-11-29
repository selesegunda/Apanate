import test from 'node:test';
import assert from 'node:assert/strict';
import {readAgendaPage,fixEncoding,parseDetail} from '../src/agenda-cultural-andalucia.js';

test('repara texto y precios mojibake sin cambiar texto sano', () => {
  assert.equal(fixEncoding('4 â‚¬'),'4 €');
  assert.equal(fixEncoding('Lope exprÃ©s'),'Lope exprés');
  assert.equal(fixEncoding('Lope exprés'),'Lope exprés');
});
test('detecta precio separado de su etiqueta', () => {
  const e=parseDetail('<h1>Plenilunio</h1><p>24 de Noviembre del 2026</p><div>Precio</div><div>4 €</div>',{url:'https://www.juntadeandalucia.es/cultura/agendaculturaldeandalucia/evento/plenilunio-3',title:'Plenilunio'},'Sevilla');
  assert.equal(e.price,'4 €');
  assert.deepEqual(e.dates,{start:'2026-11-24',end:null});
});
test('procesa en grupos de 5 sin perder los enlaces restantes', async () => {
  const listing=Array.from({length:12},(_,i)=>`<a href="/cultura/agendaculturaldeandalucia/evento/actividad-${i}">Actividad ${i}</a>`).join('');
  const fetcher=async url=>({ok:true,text:async()=>url.includes('/por-provincia/')?listing:'<h1>Actividad</h1><p>24 de Noviembre del 2026</p>'});
  const runs=await Promise.all([0,5,10].map(offset=>readAgendaPage(fetcher,'sevilla',0,offset)));
  assert.deepEqual(runs.map(r=>r.processed),[5,5,2]);
  assert.deepEqual(runs.map(r=>r.hasMore),[true,true,false]);
  assert.equal(new Set(runs.flatMap(r=>r.events.map(e=>e.url))).size,12);
  await assert.rejects(()=>readAgendaPage(fetcher,'sevilla',0,12),/Desplazamiento fuera/);
});

test('confirma provincia por ubicación antes de la fecha, no por pie de página', async () => {
  const mk=(place)=>`<h1>Actividad</h1><a>calle Mayor, ${place}</a><p>24 de Noviembre del 2026</p><footer>Agenda Cultural de Andalucía, Sevilla</footer>`;
  const link={url:'https://www.juntadeandalucia.es/cultura/agendaculturaldeandalucia/evento/prueba',title:'Actividad'};
  assert.equal(parseDetail(mk('La Rinconada. Sevilla'),link,'Sevilla').provinceMatch,'coincide');
  const other=parseDetail(mk('Almería'),link,'Sevilla');
  assert.equal(other.province,'Almería');
  assert.equal(other.provinceMatch,'otra_provincia');
  const unknown=parseDetail('<h1>Actividad</h1><p>24 de Noviembre del 2026</p><footer>Sevilla</footer>',link,'Sevilla');
  assert.equal(unknown.province,null);
  assert.equal(unknown.provinceMatch,'sin_confirmar');
});
