import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pedirConRespaldo } from '../scripts/lib/ia.mjs';

const ok = () => new Response(JSON.stringify({ choices: [{ message: { content: '{"a":1}' } }] }));
const armar = () => ['s', 'u'];

test('una opción sin cupo no se vuelve a probar en la misma corrida', async (t) => {
  const pedidos = [];
  t.mock.method(globalThis, 'fetch', async (url) => { pedidos.push(url); return url === 'lleno' ? new Response('', { status: 429 }) : ok(); });
  const lista = [{ nombre: 'A', url: 'lleno' }, { nombre: 'B', url: 'libre' }];
  for (let i = 0; i < 2; i++) assert.equal((await pedirConRespaldo(lista, armar, { intentos: 2, espera: 0 })).p.nombre, 'B');
  assert.deepEqual(pedidos, ['lleno', 'lleno', 'libre', 'libre']);
});
test('sin cupo del día no se reintenta', async (t) => {
  const f = t.mock.method(globalThis, 'fetch', async (url) => (url === 'cupo' ? new Response('you have used up your daily free allocation', { status: 429 }) : ok()));
  const lista = [{ nombre: 'E', url: 'cupo' }, { nombre: 'F', url: 'libre' }];
  await pedirConRespaldo(lista, armar); await pedirConRespaldo(lista, armar);
  assert.equal(f.mock.calls.filter((c) => c.arguments[0] === 'cupo').length, 1);
});
test('pasado el tope de tiempo no se pide nada', async (t) => {
  const f = t.mock.method(globalThis, 'fetch', async () => ok());
  await assert.rejects(pedirConRespaldo([{ nombre: 'C', url: 'x' }], armar, { hasta: Date.now() - 1 }), /se acabó el tiempo/);
  assert.equal(f.mock.callCount(), 0);
});
test('no espera un reintento que no entra en el tope', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 429 }));
  const t0 = Date.now();
  await assert.rejects(pedirConRespaldo([{ nombre: 'D', url: 'x' }], armar, { hasta: t0 + 5000 }));
  assert.ok(Date.now() - t0 < 1000);
});
