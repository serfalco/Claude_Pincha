import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ubicar, mismaHistoria, novedadEnTitulo, sinRespaldo, pasadosNuevos, aplicarGlosario } from '../scripts/lib/edicion.mjs';
import { verificarFechas } from '../scripts/cobertura.mjs';

const nueva = (n) => ({ n, desde: 0 });
const vieja = (n, edad = 2) => ({ n, desde: edad - 1, repetida: true });

test('como máximo 2 repetidas si hay novedades', () => {
  const r = ubicar([vieja('v1'), vieja('v2'), vieja('v3'), ...'abcdef'.split('').map(nueva)]);
  assert.deepEqual(r.siete, ['a', 'v1', 'v2', 'b', 'c', 'd', 'e']);
  assert.equal(r.repetidas, 2);
});
test('con pocas novedades se completan las 7 con más repetidas, y el relleno va último', () => {
  const r = ubicar([nueva('a'), nueva('b'), { n: 'r', desde: 0, relleno: true }, vieja('v2'), vieja('v3', 3), vieja('v4', 4), vieja('v5', 5)]);
  assert.equal(r.siete.filter(Boolean).length, 7);
  assert.equal(r.siete[6], 'r');
  ['v2', 'v3', 'v4', 'v5'].forEach((v, i) => assert.ok(r.siete.indexOf(v) >= i + 1));
});
test('la misma historia con otro tema se reconoce; dos renovaciones distintas no', () => {
  const castro = { titulo: 'Negociaciones avanzan para renovar a Alexis Castro', texto: 'El volante está cerca de firmar una extensión con el Pincha.' };
  assert.ok(mismaHistoria(castro, { titulo: 'Avanzan negociaciones para renovar a Alexis Castro', texto: 'El volante está cerca de firmar una extensión de varios años.' }));
  assert.ok(!mismaHistoria(castro, { titulo: 'José Sosa firma un año más con el Pincha', texto: 'El mediocampista de 41 años renovó su contrato por una temporada.' }));
});
test('la novedad tiene que estar en el título', () => {
  assert.ok(!novedadEnTitulo({ novedad: 'intervención de meniscos', titulo: 'Tomás Palacios compra definitiva, contrato hasta 2030' }));
  assert.ok(novedadEnTitulo({ novedad: 'se opera los meniscos', titulo: 'Palacios se opera los meniscos y arranca después' }));
});
test('detecta nombres y cifras que no están en la nota', () => {
  const r = sinRespaldo('El club negocia por Mancuso, defensor del Inter de Milán, por 5 millones.', 'Estudiantes abrió negociaciones para comprar a Eros Mancuso');
  assert.deepEqual(r, { nombres: ['Inter', 'Milán'], cifras: ['5'] });
});
test('no deja dar por hecho lo que no pasó', () => {
  assert.deepEqual(pasadosNuevos('Estudiantes y Gimnasia sortearon la Copa', 'Atentos: se sortea la Copa Argentina'), ['sortearon']);
  assert.deepEqual(pasadosNuevos('Estudiantes compró a Palacios', 'compra definitiva. Estudiantes compró el pase'), []);
});
test('glosario', () => {
  assert.equal(aplicarGlosario('en', 'the white\u2011and\u2011blue family', 'la familia albirroja'), 'the red-and-white family');
  assert.equal(aplicarGlosario('en', 'the blue-and-white shirt', 'la camiseta azul y blanca'), 'the blue-and-white shirt');
  assert.equal(aplicarGlosario('pt', 'O midfielder da família albirroja', ''), 'O meio-campista da família alvirrubra');
  assert.equal(aplicarGlosario('pt', 'comprou a passagem de Tomás Palacios', ''), 'comprou o passe de Tomás Palacios');
});
test('fechas: no insiste con un medio que bloquea y nunca aprueba sin fecha', async (t) => {
  const pedidos = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    pedidos.push(url);
    if (url.includes('bloquea')) return new Response('', { status: 403 });
    return new Response(url.includes('sinfecha') ? '<p>hola</p>' : `<meta property="article:published_time" content="${new Date().toISOString()}">`);
  });
  const nota = (fuente, url) => ({ fuente, url, fecha: new Date().toISOString(), agregador: true });
  const notas = [1, 2, 3, 4].map((i) => nota('B', `https://bloquea.test/${i}`)).concat(nota('C', 'https://sinfecha.test/1'), nota('D', 'https://ok.test/1'));
  await verificarFechas(notas, 72, { pausa: 0, espera: 0 });
  assert.deepEqual(notas.map((n) => n.fechaVerificada), [false, false, false, false, false, true]);
  assert.equal(pedidos.filter((u) => u.includes('bloquea')).length, 2);
});
