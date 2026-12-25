import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequestGet} from '../functions/api/hoy.js';
test('Hoy no presenta una inscripción o fecha no confirmada como plan de hoy',async()=>{
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const row={evento_id:'1',titulo:'Concierto gratuito',fecha_inicio:today,fecha_fin:today,nombre_provincia:'Córdoba',nombre_localidad:'Córdoba',precio_original:'Gratis',enlace_contenido:'https://example.test/concierto',datos_originales_json:'{}'};
 let queried=0;
 const db={prepare(sql){assert.match(sql,/^\s*SELECT/);assert.match(sql,/junta-andalucia-agenda/);return {bind(...args){assert.deepEqual(args,['Córdoba',today,today]);queried++;return {all:async()=>({results:[row]})}}}}};
 const response=await onRequestGet({request:new Request('https://apanatehoy.es/api/hoy?tipo=plan&province=C%C3%B3rdoba&city=C%C3%B3rdoba'),env:{ACTIVIDADES_DB:db}});
 assert.equal(response.status,200);const body=await response.json();assert.equal(queried,1);assert.deepEqual(body.events,[]);
});
