import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeRecord } from './src/index.js';

test('conserva eventos aunque precio o localidad sean desconocidos', () => {
  const row = { id_evento: 123, titulo: 'Actividad', precio: null, nombre_localidad: null };
  assert.deepEqual(normalizeRecord(row), row);
});

test('rechaza solo entradas que no sean registros', () => {
  assert.equal(normalizeRecord(null), null);
  assert.equal(normalizeRecord('texto'), null);
  assert.equal(normalizeRecord([]), null);
});
