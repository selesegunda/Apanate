import fs from 'node:fs';
import assert from 'node:assert/strict';
const src=fs.readFileSync(new URL('../../functions/api/planes-gratis.js',import.meta.url));
const {readCadizD1,onRequestGet}=await import('data:text/javascript;base64,'+src.toString('base64'));
const data=Array.from({length:60},(_,i)=>({title:'Actividad '+i,province:'Cádiz',city:i%2?'Jerez de la Frontera':'Cádiz',start:'2026-12-22',end:'2027-01-25',status:i%3===0?'gratis':i%3===1?'pago':'pendiente',url:'https://example.org/'+i,source:'Prueba',schedule_type:'programa'}));
const db={prepare(q){return {bind(){return {all:async()=>({results:q.includes('FROM cadiz_captacion')?data.map(x=>({datos:JSON.stringify(x)})):[]})}}}}};
const d={accepted:0,classified:{gratis:0,pago:0,pendiente:0,condicional:0}};
assert.equal((await readCadizD1(db,'2026-12-22','2027-01-25',d)).length,60);
async function get(q){const request=new Request('https://apanate.pages.dev/api/planes-gratis?province=C%C3%A1diz&from=2026-12-22&to=2027-01-25&scope=province'+q);return (await onRequestGet({request,env:{ACTIVIDADES_DB:db}})).json()}
const first=await get('');assert.equal(first.pagination.total,60);assert.equal(first.events.length,24);
const second=await get('&offset=24');assert.equal(second.events.length,24);
const third=await get('&offset=48');assert.equal(third.events.length,12);
const free=await get('&price=gratis');assert.equal(free.pagination.total,20);
assert.equal(new Set([...first.events,...second.events,...third.events].map(x=>x.title)).size,60);
console.log('Cádiz: lector D1, paginación y filtro de precio OK');
