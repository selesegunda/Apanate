import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const code=await fs.readFile(new URL('../functions/api/planes-gratis.js',import.meta.url),'utf8');
const {readSevillaSnapshot}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
const request=new Request('https://apanate.example/api/planes-gratis');
const e={title:'Taller de prueba',source:'Fuente de prueba',source_reuse:'approved',city:'Sevilla',province:'Sevilla',start:'2026-12-19',end:'2026-12-26',status:'gratis',url:'https://test.example/taller'};
const d=()=>({received:0,accepted:0,outOfRange:0,classified:{gratis:0,condicional:0,pago:0,pendiente:0}});
const assets=(events,generated=new Date().toISOString())=>({fetch:async()=>Response.json({version:1,generated,window:['2026-12-19','2026-12-26'],events})});
test('solo fuentes aprobadas, Sevilla capital y enlace HTTPS',async()=>{
 const items=await readSevillaSnapshot(assets([e,{...e,source_reuse:'review'},{...e,city:'Camas'},{...e,url:'http://test.example/x'},{...e,availability:'revisar'}]),request,'2026-12-19','2026-12-26',d());
 assert.equal(items.length,1);assert.equal(items[0].status,'gratis');
});
test('no convierte precio desconocido en gratuito',async()=>{
 const items=await readSevillaSnapshot(assets([{...e,status:'pendiente'}]),request,'2026-12-19','2026-12-26',d());
 assert.equal(items[0].freeType,'pendiente');
});
test('rechaza snapshot caducado',async()=>{
 await assert.rejects(readSevillaSnapshot(assets([e],'2020-01-01T00:00:00Z'),request,'2026-12-19','2026-12-26',d()),/caducado/);
});
