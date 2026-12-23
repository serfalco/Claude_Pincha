import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ubicar, mismaHistoria, novedadEnTitulo, sinRespaldo, problemas, citaReal, superada, previaVencida, cambiaTiempo, buscarRespaldo, sinMedio, VENCE_SOLA, aplicarGlosario } from '../scripts/lib/edicion.mjs';
import { verificarFechas, cuerpoNota } from '../scripts/cobertura.mjs';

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
// Los errores publicados el 22/12/2026, contra lo que decían las notas.
const SORTEO = 'Estudiantes y Gimnasia, atentos: Se sortea el Torneo y la Copa Argentina. El sorteo del Torneo será desde las 11 y el de la Copa Argentina 2027, desde las 14, en Ezeiza. Boca y River serán cabezas de serie. Estudiantes conocerá a su rival.';
test('un sorteo pendiente no puede salir como hecho', () => {
  assert.match(problemas('El sorteo de la Copa Argentina 2027 se realizó hoy y el Pincha quedó cabeza de serie junto a Gimnasia.', SORTEO).join(), /realizó, quedó/);
  assert.match(problemas('El sorteo de la Copa Argentina dejó a Estudiantes y a Gimnasia como cabezas de serie.', SORTEO).join(), /dejó/);
  assert.deepEqual(problemas('Hoy se sortea la Copa Argentina, desde las 14, en Ezeiza.', SORTEO), []);
});
test('lo que la nota cuenta en pasado sí puede salir', () => {
  assert.deepEqual(problemas('Estudiantes compró a Tomás Palacios.', 'Tomás Palacios fue comprado por Estudiantes'), []);
});
test('el resumen de una nota no puede ir en otra', () => {
  const vitalicios = 'Estudiantes homenajeó a sus nuevos vitalicios. El presidente Verón entregó los diplomas a los socios en UNO.';
  assert.match(problemas('Verón encabezó la Navidad solidaria del Pincha en varios barrios.', vitalicios).join(), /otra cosa/);
});
test('la cita del verificador tiene que existir en la nota', () => {
  assert.ok(citaReal('el de la Copa Argentina 2027, desde las 14', SORTEO));
  assert.ok(!citaReal('el sorteo se realizó esta mañana en Ezeiza', SORTEO));
  assert.ok(!citaReal('', SORTEO));
});
test('la cita puede venir cortada, pero no inventada', () => {
  assert.ok(citaReal('El sorteo del Torneo será desde las 11 … desde las 14, en Ezeiza', SORTEO));
});
test('la misma hora escrita distinto vale', () => {
  assert.deepEqual(problemas('El coro canta a las 19:30 en UNO.', 'El coro canta el martes a partir de las 19.30 en UNO.'), []);
});
// Las otras noticias mal del 22/12/2026. Notas resumidas con los datos de cada original.
const CASOS = [
  ['pretemporada: vuelve el 28, no entrena hasta el 28', 'El club entrenará en La Plata hasta el 28 de diciembre y luego se trasladará a Montevideo.', 'Estudiantes retomará los entrenamientos el 28 de diciembre en City Bell. El club viajará a Montevideo el 11 de enero.', /hasta el 28/],
  ['Mancuso: abrió negociaciones, no volvió a negociar', 'El club volvió a trabajar en la compra del defensor Mancuso.', 'Estudiantes abrió negociaciones y trabaja en la compra del defensor Eros Mancuso.', /volvió/],
  ['coro: es a la noche', 'El coro de Estudiantes cerró el año con un concierto en UNO.', 'El coro de Estudiantes cierra el año con un concierto hoy a las 19.30 en UNO.', /cerró/],
  ['rivales sin definir', 'Se definieron los posibles rivales de Estudiantes en la Copa Argentina.', SORTEO, /definieron/],
];
for (const [nombre, texto, nota, motivo] of CASOS) test(`caso 22/12: ${nombre}`, () => assert.match(problemas(texto, nota).join(), motivo));
// Este lo tiene que ver el verificador: todas las palabras están en la nota y el código solo no alcanza.
test('caso 22/12: Medina no es del plantel (solo lo ve el verificador)', { todo: 'depende de la IA' }, () => {
  assert.ok(problemas('El video mostró a Cristian Medina en la pretemporada de Estudiantes.', 'El video de Cristian Medina, sin club, se mostró durante la pretemporada de Estudiantes.').length);
});
test('una noticia de ayer con novedades hoy no se usa para completar', () => {
  const vieja = { titulo: 'Cristian Medina entrenó con un short de Estudiantes e ilusionó a los hinchas' };
  assert.ok(superada(vieja, [{ titulo: 'Cristian Medina, a un paso de Inter Miami' }]));
  assert.ok(!superada(vieja, [{ titulo: 'Estudiantes sigue con Alexander Medina' }]));
  assert.ok(!superada({ titulo: 'Vinculan a Sergio Rochet con Estudiantes' }, [{ titulo: 'Estudiantes conoce su rival' }]));
});
test('lo de ayer que dice "hoy" no se repite', () => {
  assert.ok(VENCE_SOLA.test('Hoy se sortean el Torneo y la Copa')); assert.ok(VENCE_SOLA.test('se juega mañana.'));
  assert.ok(!VENCE_SOLA.test('Tomás Palacios se opera el 26 de diciembre'));
});
test('texto completo de la nota', () => {
  const p = 'El sorteo será a las 14 en el predio de la AFA. '.repeat(6);
  assert.match(cuerpoNota(`<nav><p>${'menú '.repeat(30)}</p></nav><article><p>${p}</p></article>`), /^El sorteo/);
  assert.match(cuerpoNota(`<script type="application/ld+json">{"articleBody":"${p}"}</script>`), /^El sorteo/);
  assert.equal(cuerpoNota('<p>corto</p>'), undefined);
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
// Los errores del 23/12/2026.
test('caso 23/12: una previa de ayer no se usa como noticia', () => {
  const ayer = '2026-12-22T09:00:00-03:00', hoy = '2026-12-23';
  assert.ok(previaVencida({ titulo: 'Se sortea la Copa Argentina 2027: Estudiantes y Gimnasia como cabezas de serie', fecha: ayer }, hoy));
  assert.ok(previaVencida({ titulo: 'Estudiantes conoce el fixture: seguí el sorteo en vivo', fecha: ayer }, hoy));
  assert.ok(!previaVencida({ titulo: 'Se sortea la Copa Argentina 2027', fecha: '2026-12-23T06:00:00-03:00' }, hoy));
  assert.ok(!previaVencida({ titulo: 'Se sorteó el fixture de la Copa Argentina', fecha: ayer }, hoy));
  assert.ok(!previaVencida({ titulo: 'Palacios se opera el 26 de diciembre - Diario Hoy', fecha: ayer }, hoy));
});
test('caso 23/12: la redacción no cambia "se sorteó" por "se sortea"', () => {
  assert.ok(cambiaTiempo('Se sorteó el fixture y Estudiantes quedó como cabeza de serie', 'Se sortea el fixture y Estudiantes queda como cabeza de serie'));
  assert.ok(cambiaTiempo('Castro renovó su contrato', 'Castro renueva su contrato'));
  assert.ok(!cambiaTiempo('Falleció Alberto Poletti, ídolo del Pincha', 'Estudiantes perdió a Alberto Poletti, ídolo del arco'));
  assert.ok(!cambiaTiempo('Boca presentó una oferta', 'Boca ofreció 4,5 millones'));
});
test('caso 23/12: si citó otra nota, se encuentra la correcta', () => {
  const notas = ['El sorteo de la Liga: Estudiantes debuta con Boca en UNO.', 'Estudiantes enfrentará a Arsenal de Sarandí en los 32avos de final de la Copa Argentina 2027, según el sorteo.', ''];
  assert.equal(buscarRespaldo('Estudiantes enfrentará a Arsenal de Sarandí en los 32avos de la Copa Argentina 2027.', notas), 1);
  assert.equal(buscarRespaldo('Estudiantes enfrentará a Racing en la Copa Argentina 2027.', notas), -1);
});
test('Notipinchas: sin "El Día informó que"', () => {
  assert.equal(sinMedio('El Día informó que Boca avanzó con una oferta.', 'El Día'), 'Boca avanzó con una oferta.');
  assert.equal(sinMedio('El Día del Hincha se festeja en UNO.', 'El Día'), 'El Día del Hincha se festeja en UNO.');
});
