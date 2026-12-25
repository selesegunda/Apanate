import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const code=await fs.readFile(new URL('../functions/api/planes-gratis.js',import.meta.url),'utf8');
const {readAndaluciaD1,onRequestGet}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
const sample=(evento_id,titulo,precio_original='Gratuito')=>({evento_id,titulo,descripcion_html:'<p>Actividad de la Junta</p>',tematica:'Cultura',categoria:'',precio_original,nombre_localidad:'Sevilla',nombre_provincia:'Sevilla',lugar_celebracion:'Parque',enlace_contenido:'https://www.juntadeandalucia.es/actividad/'+evento_id,fecha_inicio:'2026-11-22',fecha_fin:'2026-11-22',hora_inicio:'10:00',datos_originales_json:'{}'});
const rows=[sample('1','Talleres de adornos navideños'),sample('2','Premios Andalucía Joven 2020'),sample('3','Festival Familiar FUNNY',''),sample('1','Talleres de adornos navideños')];
function mock(data=rows){let query='',bindings=[];return {db:{prepare(sql){query=sql;return {bind(...v){bindings=v;return {async all(){return {results:data}}}}}}},get(){return {query,bindings}}}}
function diag(){return {received:0,missingTitle:0,missingDate:0,missingPlace:0,missingLink:0,accepted:0,classified:{gratis:0,condicional:0,pendiente:0,pago:0}}}
test('consulta solo SELECT, provincia y fechas parametrizadas',async()=>{const m=mock();const events=await readAndaluciaD1(m.db,'2026-11-22','2026-12-22','Sevilla',diag());assert.match(m.get().query.trim(),/^SELECT/i);assert.doesNotMatch(m.get().query,/\b(?:INSERT|DELETE|UPDATE)\b/i);assert.deepEqual(m.get().bindings,['Sevilla','2026-12-22','2026-11-22']);assert.equal(events.length,2)});
test('descarta convocatoria y evita duplicados',async()=>{const m=mock(),d=diag();const events=await readAndaluciaD1(m.db,'2026-11-22','2026-12-22','Sevilla',d);assert.equal(d.excludedAdministrative,1);assert.equal(events.filter(x=>x.title.includes('adornos')).length,1)});
test('no inventa gratuidad',async()=>{const m=mock();const events=await readAndaluciaD1(m.db,'2026-11-22','2026-12-22','Sevilla',diag());assert.equal(events.find(x=>x.title.includes('FUNNY')).status,'pendiente');assert.equal(events.find(x=>x.title.includes('adornos')).status,'gratis')});
test('sin base devuelve error explícito',async()=>{await assert.rejects(()=>readAndaluciaD1(null,'2026-11-22','2026-12-22','Sevilla',diag()),/binding/)});

test('conserva planes de título poco descriptivo, ceremonias culturales y datos incompletos',async()=>{
 const data=[
  {...sample('10','En el aire',''),nombre_localidad:null,enlace_contenido:null},
  sample('11','Gala de premios del teatro'),
  {...sample('12','Taller de cerámica'),descripcion_html:'Inscripción previa para el taller'},
  sample('13','Consulta de expedientes'),
  sample('14','Jornada técnica: riesgos laborales')
 ];
 const d=diag(),events=await readAndaluciaD1(mock(data).db,'2026-11-22','2026-12-22','Sevilla',d);
 assert.deepEqual(events.map(x=>x.title),['En el aire','Gala de premios del teatro','Taller de cerámica']);
 assert.equal(events[0].city,'');assert.equal(events[0].url,'');assert.equal(events[0].status,'pendiente');
 assert.equal(d.excludedAdministrative,1);assert.equal(d.excludedUnclear,1);
 assert.equal(d.dateNeedsVerification,3);assert.ok(events.every(e=>e.dateUnverified&&e.description.includes('Fecha por confirmar')));
});
test('provincia: conserva fichas sin municipio, no atribuye fichas sin provincia ni de otra provincia',async()=>{
 const data=[{...sample('1','Exposición'),nombre_localidad:null},{...sample('2','Concierto'),nombre_provincia:null},{...sample('3','Teatro'),nombre_provincia:'Cádiz'}];
 const m=mock(data),d=diag(),events=await readAndaluciaD1(m.db,'2026-11-22','2026-12-22','Sevilla',d);
 assert.equal(events.length,1);assert.equal(events[0].city,'');assert.equal(d.wrongProvince,2);
 const regional=await readAndaluciaD1(m.db,'2026-11-22','2026-12-22','Andalucía',diag());
 assert.equal(regional.length,3);assert.match(regional[1].province,/Provincia no indicada/);
});
test('conserva sesiones del mismo evento con horarios distintos y elimina copias exactas',async()=>{
 const a=sample('1','Concierto'),b={...a,hora_inicio:'18:00'};
 const events=await readAndaluciaD1(mock([a,b,a]).db,'2026-11-22','2026-12-22','Sevilla',diag());
 assert.deepEqual(events.map(e=>e.time),['10:00','18:00']);
});
test('agenda de Córdoba: la API transmite la fecha pendiente y los contadores sin consultar fuentes externas',async()=>{
 const data=[{...sample('1','Concierto'),nombre_provincia:'Córdoba',nombre_localidad:'Córdoba'},{...sample('2','Convocatoria de becas'),nombre_provincia:'Córdoba',nombre_localidad:'Córdoba'}];
 const r=await onRequestGet({request:new Request('https://apanatehoy.es/api/planes-gratis?province=C%C3%B3rdoba&from=2026-11-22&to=2026-11-22'),env:{ACTIVIDADES_DB:mock(data).db}});
 assert.equal(r.status,200);const body=await r.json();assert.equal(body.events.length,1);assert.equal(body.events[0].dateUnverified,true);
 assert.equal(body.diagnostic[0].excludedAdministrative,1);assert.equal(body.stats.total,1);
});
