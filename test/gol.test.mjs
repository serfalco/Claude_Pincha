import test from 'node:test';
import assert from 'node:assert/strict';
import { resumir, candidatasDeGOL, leerGOL } from '../scripts/lib/gol.mjs';

test('resumir: una o dos frases enteras, sin partir iniciales', () => {
  assert.equal(resumir('El técnico A. Medina sigue en el club. Firma en enero. Después viaja.'), 'El técnico A. Medina sigue en el club. Firma en enero.');
  const larga = `${'Palabra larga '.repeat(20)}fin. Segunda frase.`;
  assert.equal(resumir(larga), larga.replace(' Segunda frase.', ''));
  assert.equal(resumir(''), '');
});

test('candidatas: solo las de 72 horas con texto, la más nueva primero', () => {
  const ahora = Date.parse('2026-12-23T12:00:00Z');
  const n = candidatasDeGOL([
    { title: 'Vieja', body: 'Texto viejo.', at: '2026-12-19T12:00:00Z' },
    { title: 'Sin texto', at: '2026-12-23T10:00:00Z' },
    { title: 'Segunda', body: 'Dos cosas.', at: '2026-12-22T12:00:00Z' },
    { title: 'Primera', sub: 'Una cosa.', at: '2026-12-23T11:00:00Z' },
  ], ahora);
  assert.deepEqual(n.map((x) => x.titulo), ['Primera', 'Segunda']);
});

test('si GOL falla, avisa con un error y sigue el proceso de siempre', async () => {
  await assert.rejects(leerGOL(async () => ({ ok: false, status: 503 })), /503/);
});
