import test from 'node:test';
import assert from 'node:assert/strict';
import { diagnoseAndalucia } from './src/andalucia-diagnostico.js';

test('diagnóstico inspecciona únicamente metadatos; no requiere D1', async () => {
  const calls = [];
  const fakeFetch = async url => {
    calls.push(url);
    const body = url.endsWith('/count') ? {total: 27} : {
      openapi: '3.0.2', paths: {'/all': {}, '/search': {get: {parameters: [{name: 'size'}]}}},
    };
    return {ok: true, headers: {get: () => null}, text: async () => JSON.stringify(body)};
  };
  const x = await diagnoseAndalucia(fakeFetch);
  assert.equal(x.count.ok, true);
  assert.equal(x.count.structure.type, 'object');
  assert.equal(x.openapi.version, '3.0.2');
  assert.deepEqual(x.openapi.search_parameters, ['size']);
  assert.equal(x.escritura_d1, false);
  assert.equal(calls.length, 2);
  assert.ok(calls.every(url => url.startsWith('https://datos.juntadeandalucia.es/api/v0/schedule/')));
});

test('informa de errores de acceso sin afirmar que no hay eventos', async () => {
  const fakeFetch = async () => {throw new Error('No route to host');};
  const x = await diagnoseAndalucia(fakeFetch);
  assert.equal(x.count.ok, false);
  assert.equal(x.openapi.ok, false);
  assert.equal(x.count.error, 'connection_failed');
});
