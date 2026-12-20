import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const code=await fs.readFile(new URL('../functions/api/planes-gratis.js',import.meta.url),'utf8');
const {readSevillaD1}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
const diag=()=>({received:0,accepted:0,outOfRange:0,classified:{gratis:0,condicional:0,pago:0,pendiente:0}});
const base={title:'Taller demostración',start:'2026-12-20',end:'2026-12-26',city:'Sevilla',province:'Sevilla',status:'gratis',source:'Junta de Andalucía',source_id:'junta-navidad',source_reuse:'review',availability:'no_verificada',url:'https://www.juntadeandalucia.es/organismos/culturapatrimoniohistoricoydeporte/areas/cultura/museos-arte/programacion-actividades/paginas/programacion-navidad-2026.html'};
const row=(x,flag=x.source_reuse)=>({reutilizacion:flag,datos:JSON.stringify(x)});
const fake=(rows)=>({prepare(sql){assert.match(sql,/^SELECT/);assert.match(sql,/sevilla_captacion/);return {bind(...args){assert.deepEqual(args,['Sevilla','2026-12-26','2026-12-20']);return {all:async()=>({results:rows})}}}}});
test('publica hechos aunque la licencia del texto siga en revisión',async()=>{
 const raw={...base,source_id:'cajasol',source:'Fundación Cajasol',url:'https://fundacioncajasol.com/evento/taller/',description:'Texto protegido',image:'https://ejemplo.test/cartel.jpg',place:'Fundación Cajasol',time:'12:00'};
 const d=diag();
 const result=await readSevillaD1(fake([row(base),row(raw),row({...raw,availability:'revisar'}),row({...raw,source_reuse:'excluded'},'excluded')]),'2026-12-20','2026-12-26',d);
 assert.equal(result.length,2);assert.match(result[0].reuseAttribution,/Portal de la Junta de Andalucía/);
 assert.equal(result[1].source,raw.source);assert.equal(result[1].url,raw.url);
 assert.equal(result[1].time,'12:00');assert.equal(result[1].place,raw.place);
 assert.notEqual(result[1].description,raw.description);assert.equal(result[1].image,undefined);
 assert.equal(result[1].reuseLicense,undefined);assert.equal(d.factualOnly,1);assert.equal(d.pendingAvailability,1);
});
test('prensa: conserva anotaciones manuales, no admite minería no autorizada',async()=>{
 const press={...base,source_id:'diario',url:'https://www.diariodesevilla.es/vivirensevilla/evento.html'};
 const d=diag();
 const result=await readSevillaD1(fake([row(press),row({...press,extraction:'manual_verified'}),row({...press,url:'https://www.abc.es/sevilla/evento.html'})]),'2026-12-20','2026-12-26',d);
 assert.equal(result.length,1);assert.equal(d.pendingReuse,2);
});
test('exclusiones y eventos permanentes falsos siguen fuera',async()=>{
 const d=diag();
 const result=await readSevillaD1(fake([row({...base,exclusion:'duplicado'}),row({...base,source_id:'lagoh',start:'2024-12-20',end:'2029-12-26'})]),'2026-12-20','2026-12-26',d);
 assert.equal(result.length,0);
});
test('preserva precio pendiente, valida capital, fecha y https',async()=>{
 const result=await readSevillaD1(fake([row({...base,status:'pendiente'}),row({...base,city:'Camas'}),row({...base,start:'2026-12-32'}),row({...base,url:'http://ejemplo.test/',source_reuse:'approved'})]),'2026-12-20','2026-12-26',diag());
 assert.equal(result.length,1);assert.equal(result[0].status,'pendiente');
});
test('no falla silenciosamente si falta D1',async()=>{await assert.rejects(readSevillaD1(null,'2026-12-20','2026-12-26',diag()),/ACTIVIDADES_DB/);});
