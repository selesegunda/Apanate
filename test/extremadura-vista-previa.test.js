import test from 'node:test';
import assert from 'node:assert/strict';
import { previewCaceres, previewBadajoz, previewJunta, previewExtremadura } from '../src/extremadura-vista-previa.js';
const headers = o => ({ get: name => o[name.toLowerCase()] || null });
const mock = body => async () => ({ok: true, status:200, headers:headers({}),text: async()=>body});
const WP = JSON.stringify([{id:30730, date:'2026-11-04', link:'https://cultura.dip-caceres.es/nuestro-teatro/', title:{rendered:'Nuestro Teatro 2026'}, content:{rendered:'<p>7 de noviembre</p>'}}]);
test('WordPress no usa publicación como fecha de sesión', async()=> {
 const x=await previewCaceres(1,mock(WP));
 assert.equal(x.recibidos,1);assert.equal(x.candidatos[0].fecha_inicio,null);
 assert.equal(x.candidatos[0].fecha_publicacion,'2026-11-04');
 assert.equal(x.sesiones_confirmadas,0);
});
test('Cáceres obtiene página y per_page correctamente',async()=>{
 let seen;await previewCaceres(5,async url=>{seen=url;return {ok:true,headers:headers({'x-wp-totalpages':'58','x-wp-total':'287'}),text:async()=>WP}});
 assert.match(seen,/page=5/);assert.match(seen,/per_page=5/);
});
test('Badajoz solo acepta fichas con Inicio explícito',async()=>{
 const x=await previewBadajoz(2026,11,22,mock('<p>22-11-2026</p>'));
 assert.equal(x.fichas_candidatas,0);
});
test('Badajoz convierte ficha etiquetada en candidato, sin activar D1',async()=>{
 const html='<div>Eventos del día</div><h3>Concierto</h3><p>Inicio: 22-11-2026</p><p>Fin: 22-11-2026</p><p>Lugar: Teatro</p>';
 const x=await previewBadajoz(2026,11,22,mock(html));
 assert.equal(x.fichas_candidatas,1); assert.equal(x.muestras[0].lista_para_d1,false);
});
test('Junta se mantiene sin eventos verificados',async()=>{
 const x=await previewJunta(mock('<h1>Agenda institucional</h1>'));
 assert.equal(x.agenda_institucional,true);assert.equal(x.fichas_culturales_verificadas,0);
});
test('Diagnóstico aísla fallos por fuente',async()=>{
 const x=await previewExtremadura({},async url=>{
 if (url.includes('dip-badajoz')) throw new Error('HTTP 500');
 return {ok:true,headers:headers({}),text:async()=>url.includes('wp-json')?WP:'<h1>Agenda institucional</h1>'};
 });
 assert.equal(x.fuentes.caceres.ok,true);assert.equal(x.fuentes.badajoz.ok,false);
 assert.equal(x.fuentes.junta.ok,true);assert.equal(x.escritura_d1,false);
});
test('Parámetros fecha inválidos rechazados',async()=>{
 await assert.rejects(()=>previewBadajoz(2026,2,31,mock('')), /Fecha inválida/);
});
