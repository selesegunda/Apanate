import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const code=await fs.readFile(new URL('../functions/api/planes-gratis.js',import.meta.url),'utf8');
const {readSevillaD1}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
const diag=()=>({received:0,accepted:0,outOfRange:0,classified:{gratis:0,condicional:0,pago:0,pendiente:0}});
const base={title:'Taller demostración',start:'2026-12-20',end:'2026-12-26',city:'Sevilla',province:'Sevilla',status:'gratis',source:'Junta de Andalucía',source_id:'junta-navidad',source_reuse:'review',availability:'no_verificada',url:'https://www.juntadeandalucia.es/organismos/culturapatrimoniohistoricoydeporte/areas/cultura/museos-arte/programacion-actividades/paginas/programacion-navidad-2026.html'};
const row=(x,flag=x.source_reuse)=>({reutilizacion:flag,datos:JSON.stringify(x)});
const fake=(rows)=>({prepare(sql){assert.match(sql,/^SELECT/);assert.match(sql,/sevilla_captacion/);return {bind(...args){assert.deepEqual(args,['Sevilla','2026-12-26','2026-12-20']);return {all:async()=>({results:rows})}}}}});
test('admite programa Junta con atribución y excluye fuente no revisada',async()=>{
 const result=await readSevillaD1(fake([row(base),row({...base,source_id:'diario'}),row({...base,url:'https://ejemplo.test/'}),row({...base,availability:'revisar'}),row({...base,source_reuse:'excluded'},'excluded')]),'2026-12-20','2026-12-26',diag());
 assert.equal(result.length,1);assert.match(result[0].reuseAttribution,/Portal de la Junta de Andalucía/);
});
test('preserva precio pendiente, valida capital, fecha y https',async()=>{
 const result=await readSevillaD1(fake([row({...base,status:'pendiente'}),row({...base,city:'Camas'}),row({...base,start:'2026-12-32'}),row({...base,url:'http://ejemplo.test/',source_reuse:'approved'})]),'2026-12-20','2026-12-26',diag());
 assert.equal(result.length,1);assert.equal(result[0].status,'pendiente');
});
test('no falla silenciosamente si falta D1',async()=>{await assert.rejects(readSevillaD1(null,'2026-12-20','2026-12-26',diag()),/ACTIVIDADES_DB/);});
