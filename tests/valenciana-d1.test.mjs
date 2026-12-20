import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const code=await fs.readFile(new URL('../functions/api/planes-gratis.js',import.meta.url),'utf8');
const {readValencianaD1,onRequestGet}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
const diag=()=>({received:0,accepted:0,outOfRange:0,classified:{gratis:0,condicional:0,pago:0,pendiente:0}});
const base={title:'Taller',start:'2026-12-20',end:'2026-12-26',city:'Elche',province:'Alicante',status:'pendiente',source:'Elx Cultura',source_id:'elche',url:'https://elxcultura.es/agenda/taller/',description:'texto que no se debe copiar',image:'https://example.test/x.jpg'};
const row=x=>({datos:JSON.stringify(x),ultima_vista:'2026-12-20T10:00:00Z'});
const fake=rows=>({prepare(sql){assert.match(sql,/^SELECT/);
 if(sql.includes('valenciana_fuentes'))return {all:async()=>({results:[{fuente:'elche',datos:'{"status":"ok","count":1}',actualizacion:'2026-12-20'}]})};
 assert.match(sql,/valenciana_captacion/);
 return{bind(...args){assert.deepEqual(args,['Alicante','2026-12-26','2026-12-20']);return {all:async()=>({results:rows})}}};
}});
test('proyecta solo hechos, no texto ajeno ni imagen; respeta provincia, cancelaciones y fechas',async()=>{
 const result=await readValencianaD1(fake([row(base),row({...base,cancelled:true}),row({...base,province:'Valencia'}),row({...base,start:'2026-12-32'}),row({...base,url:'http://example.test'})]),'2026-12-20','2026-12-26','Alicante',diag());
 assert.equal(result.length,1);assert.equal(result[0].status,'pendiente');
 assert.notEqual(result[0].description,base.description);assert.equal(result[0].image,undefined);
});
test('endpoint provincial: fusiona versiones con precio conocido aunque otra fuente sea pendiente',async()=>{
 const db=fake([row(base),row({...base,city:'Elx',status:'gratis',source:'Ayuntamiento de Alicante'})]);
 const res=await onRequestGet({request:new Request('https://example.test/api/planes-gratis?province=Alicante&city=Elche&from=2026-12-20&to=2026-12-26'),env:{ACTIVIDADES_DB:db}});
 const body=await res.json();assert.equal(body.stats.total,1);assert.equal(body.stats.gratis,1);assert.equal(body.deduplication.duplicates,1);
});
test('diferencia programa, sesión y recurrencia y respeta el día verificado',async()=>{
 const rows=[row({...base,title:'Programa',schedule_type:'programa'}),row({...base,title:'Mercado',schedule_type:'recurrente',weekdays:[4],time:'Cada viernes'}),row({...base,title:'Mercado lunes',schedule_type:'recurrente',weekdays:[0]}),row({...base,title:'Mercado sin día',schedule_type:'recurrente',time:'Consultar días'})];
 const d=diag();const db={prepare(sql){if(sql.includes('valenciana_fuentes'))return {all:async()=>({results:[]})};return{bind(){return {all:async()=>({results:rows})}}}}};
 const result=await readValencianaD1(db,'2026-12-25','2026-12-25','Alicante',d);
 assert.equal(result.length,3);assert.equal(result[0].scheduleType,'programa');assert.match(result[0].description,/no significa/);assert.equal(result[1].scheduleType,'recurrente');assert.equal(d.outOfRange,1);
});
