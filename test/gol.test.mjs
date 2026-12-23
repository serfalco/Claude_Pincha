import test from 'node:test';
import assert from 'node:assert/strict';
import { leerGOL, CLUB } from '../scripts/lib/gol.mjs';

const ahora = Date.parse('2026-12-23T12:00:00Z');
const con = (d) => async () => ({ ok: true, json: async () => d });
const nota = { id: 'n-1', titulo: 'Título', corto: 'Texto.', texto: 'Texto. Más.' };

test('GOL: toma título y versión corta, con el id como tema', async () => {
  const n = await leerGOL(con({ club: CLUB, revisado: '2026-12-23T11:00:00Z', notas: [nota, { id: 'n-2', titulo: 'Sin texto' }] }), ahora);
  assert.deepEqual(n, [{ tema: 'n-1', titulo: 'Título', texto: 'Texto.' }]);
});

test('GOL caído, frenado o de otro club: error, y sigue el proceso de siempre', async () => {
  await assert.rejects(leerGOL(async () => ({ ok: false, status: 503 }), ahora), /503/);
  await assert.rejects(leerGOL(con({ club: CLUB, revisado: '2026-12-22T11:00:00Z', notas: [nota] }), ahora), /no revisa/);
  await assert.rejects(leerGOL(con({ club: 'boca-juniors', revisado: '2026-12-23T11:00:00Z', notas: [nota] }), ahora), /inesperada/);
});
