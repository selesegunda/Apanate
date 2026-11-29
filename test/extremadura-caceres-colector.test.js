import test from 'node:test';
import assert from 'node:assert/strict';
import {nextPageDecision, fetchCaceresPage, collectCaceresPage} from '../src/extremadura-caceres-colector.js';
const p = (id) => ({ id, link:`https://cultura.dip-caceres.es/post-${id}`,title:{rendered:`Exposición ${id}`},content:{rendered:'<p>Muestra cultural</p>'},date:'2026-11-20T10:00:00' });
const response = (posts, pages=2, total=11) => ({ok:true,headers:new Headers({'x-wp-totalpages':String(pages),'x-wp-total':String(total)}),text:async()=>JSON.stringify(posts)});
test('Bloqueado por defecto: no requiere ni consulta D1', async()=>{assert.deepEqual((await collectCaceresPage(null)).state,'disabled')});
test('Página siguiente y cierre',()=>{assert.deepEqual(nextPageDecision({page:1,received:10,totalPages:2,totalPosts:11}),{complete:false,nextPage:2});assert.deepEqual(nextPageDecision({page:2,received:1,totalPages:2,totalPosts:11}),{complete:true,nextPage:1})});
test('No avanza con página intermedia vacía',()=>assert.throws(()=>nextPageDecision({page:1,received:0,totalPages:2,totalPosts:11}),/vacía/));
test('Rechaza tamaño o totales incoherentes',()=>{assert.throws(()=>nextPageDecision({page:1,received:11,totalPages:2,totalPosts:11}));assert.throws(()=>nextPageDecision({page:3,received:1,totalPages:2,totalPosts:11}))});
test('Preserva fecha publicación pero no sesiones',async()=>{let url='';const data=await fetchCaceresPage(1,async u=>{url=u;return response([p(123)])});assert.match(url,/per_page=10/);assert.equal(data.records[0].evento_id,'123');assert.equal(data.records[0].fecha_inicio,null);assert.equal(data.records[0].fecha_publicacion,'2026-11-20T10:00:00')});
test('Rechaza documentos incompletos',async()=>{await assert.rejects(fetchCaceresPage(1,async()=>response([{id:3,title:{rendered:'Sin URL'}}])),/sin identificador/)});
test('Rechaza IDs duplicados',async()=>{await assert.rejects(fetchCaceresPage(1,async()=>response([p(42),p(42)])),/duplicados/)});
test('Rechaza HTTP no satisfactorio',async()=>{await assert.rejects(fetchCaceresPage(1,async()=>({ok:false,status:403})),/403/)});
test('No se puede habilitar sin D1 válida',async()=>{await assert.rejects(collectCaceresPage(null,{enabled:true}),/D1/)});
function mockDb() {
 const state={pagina_siguiente:1,proximo_ciclo:null}; const docs=new Map(); const calls=[];
 const db={
   calls,docs,state,
   prepare(sql){ const entry={sql,params:[],bind(...params){this.params=params;return this},async run(){calls.push({sql,params:this.params}); if(sql.includes('UPDATE estado_extremadura_caceres')) { state.pagina_siguiente=this.params[0]; state.proximo_ciclo=this.params[2]; } return {success:true};},async first(){return {...state}}}; return entry; },
   async batch(entries){for(const e of entries){calls.push({sql:e.sql,params:e.params});if(e.sql.includes('INSERT INTO eventos')) docs.set(e.params[1],e.params);}},
 }; return db;
}
test('Una página en D1 guarda originales sin fabricar sesiones; avanza después del guardado', async()=>{
 const db=mockDb(); const fetcher=async()=>response(Array.from({length:10},(_,i)=>p(i+1)),2,11);
 const out=await collectCaceresPage(db,{enabled:true,fetcher,now:()=>new Date('2026-11-22T10:00:00Z')});
 assert.equal(out.state,'in_progress'); assert.equal(out.stored_documents,10); assert.equal(out.stored_sessions,0);
 assert.equal(db.docs.size,10); assert.equal(db.state.pagina_siguiente,2);
 assert.equal(db.docs.get('1')[6],null); // sin precio inventado
 assert.equal(db.calls.some(x=>x.sql.includes('INSERT INTO sesiones')),false);
});
test('Segunda página cierra ciclo y una repetición no duplica los documentos',async()=>{
 const db=mockDb(); const now=()=>new Date('2026-11-22T10:00:00Z');
 const f=async url=>response(url.includes('page=2')?[p(11)]:Array.from({length:10},(_,i)=>p(i+1)),2,11);
 await collectCaceresPage(db,{enabled:true,fetcher:f,now});
 const second=await collectCaceresPage(db,{enabled:true,fetcher:f,now});
 assert.equal(second.state,'complete'); assert.equal(db.state.pagina_siguiente,1);
 assert.equal(db.docs.size,11);
 const waiting=await collectCaceresPage(db,{enabled:true,fetcher:()=>{throw Error('No debería consultar')} ,now});
 assert.equal(waiting.state,'waiting');
});
test('Ante error de red no se avanza el cursor',async()=>{
 const db=mockDb(); await assert.rejects(collectCaceresPage(db,{enabled:true,fetcher:async()=>({ok:false,status:503}),now:()=>new Date('2026-11-22T10:00:00Z')}),/503/);
 assert.equal(db.state.pagina_siguiente,1); assert.equal(db.docs.size,0);
});
