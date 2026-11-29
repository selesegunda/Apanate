import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeAndalucia } from '../src/andalucia-colector.js';

test('normaliza sin inventar precio ni municipio',()=>{
  const value=normalizeAndalucia({id:'148173', title:'Actividad', date_registration:[{start_date_registration:'2026-11-22',end_date_registration:'2026-11-25'}], province:[{province:'Sevilla'}],cost:null,coordinates:[{latitude:'4114648.5',longitude:'447628.6'}]});
  assert.equal(value.id,'148173');
  assert.equal(value.province,'Sevilla');
  assert.equal(value.municipality,null);
  assert.equal(value.price,null);
  assert.deepEqual(value.sessions,[{start:'2026-11-22',end:'2026-11-25'}]);
  assert.equal(value.raw.coordinates[0].latitude,'4114648.5');
});
test('varias provincias no se convierten en una provincia inventada',()=>{
  assert.equal(normalizeAndalucia({id:'1',province:[{province:'Sevilla'},{province:'Málaga'}]}).province,null);
});
test('conserva la actividad sin fecha utilizable',()=>{
  const x=normalizeAndalucia({id:22,date_registration:[{start_date_registration:'fecha pendiente'}]});
  assert.equal(x.id,'22');assert.deepEqual(x.sessions,[]);
});
test('omite fechas imposibles y admite fechas españolas',()=>{
  const x=normalizeAndalucia({id:'2',date_registration:[{start_date_registration:'31/02/2026'},{start_date_registration:'23/11/2026'}]});
  assert.deepEqual(x.sessions,[{start:'2026-11-23',end:null}]);
});
test('rechaza fichas sin identificador sin eliminar otras',()=>{
  assert.equal(normalizeAndalucia({title:'Sin id'}),null);
});
