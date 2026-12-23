// Actualización automática SIN Claude: la corre GitHub Actions (.github/workflows/actualizar.yml) todos los días.
// Antes: npm run datos -- --aplicar && npm run cobertura. Después: npm run archivar && npm run build.
//
// Qué hace:
// 1. Partidos: último resultado y próximos desde cobertura/datos.json, solo si ESPN y futbolargentino coinciden.
// 2. Notipinchas (hoy.linea): las notas de las últimas 72 h de la cobertura, máx. 3 por medio, máx. 14.
// 3. Las 7 del Pincha, titular, resumen y foto: con un modelo de IA gratis (scripts/lib/ia.mjs), que solo puede
//    usar las notas de la cobertura. Las reglas de rotación, plazos y bajas las aplica este script, no la IA.
//    Se escribe con la nota completa. Una segunda pasada corrige la redacción; una tercera tiene que citar la frase de
//    la nota que prueba cada noticia. Después el código compara nombres, cifras, tiempos verbales y citas con la nota:
//    lo que no coincide no sale, y en su lugar va el título del medio, atribuido. El titular sale de las Siete ya controladas.
// 4. Traducciones (en, pt) con la misma IA, también revisadas. Si una falla, ese idioma muestra el español (nunca texto viejo).
// Sin IA (sin clave o si falla): partidos + Notipinchas con los títulos de los medios, y las Siete se arman con lo
// que sigue vigente de ayer más titulares atribuidos al medio. Es un respaldo: el sitio no queda congelado.
//
// Uso: node scripts/auto.mjs [--sin-ia] [--prueba]   (--prueba: no escribe nada, muestra el resultado)
import { readFile, writeFile, readdir, access, appendFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import site from '../site.config.mjs';
import { rotacion, CON_PLAZO, OTRO_DEPORTE, MAX_DIAS_NOTICIA, DESCANSO_NOTICIA, MAX_DIAS_FOTO, FOTO_SIN_REPETIR_DIAS, validarVerificacion } from '../src/lib/validar.mjs';
import { proveedores, pedirConRespaldo, tokens, consumo } from './lib/ia.mjs';
import { MAX_REPETIDAS, mismaHistoria, novedadEnTitulo, ubicar, sinRespaldo, problemas, citaReal, parecido, superada, previaVencida, cambiaTiempo, buscarRespaldo, sinMedio, VENCE_SOLA, aplicarGlosario } from './lib/edicion.mjs';
import { leerGOL, MIN_GOL } from './lib/gol.mjs';
import { sinHora } from '../src/lib/fechas.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const existe = (p) => access(join(root, p)).then(() => true, () => false);
const leer = async (rel, def) => ((await existe(rel)) ? JSON.parse(await readFile(join(root, rel), 'utf8')) : def);
const guardar = (rel, obj) => writeFile(join(root, rel), `${JSON.stringify(obj, null, 2)}\n`);
const prueba = process.argv.includes('--prueba');
const log = [];
const anotar = (s) => { log.push(s); console.log(s); };

const sinTildes = (s = '') => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const slug = (s) => sinTildes(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40).replace(/-$/, '');
const horaAR = (d) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: site.zonaHoraria, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(d)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00-03:00`;
};
const recortar = (s, n) => (s.length <= n ? s : `${s.slice(0, n).replace(/\s+\S*$/, '')}…`);

// ---------- Datos ----------
const IDIOMAS = site.idiomas.slice(1);
const home = await leer('data/home.json');
const homeAntes = { ...structuredClone(home.hoy), fechaEdicion: home.actualizado };
const trads = Object.fromEntries(await Promise.all(IDIOMAS.map(async (l) => [l, await leer(`data/i18n/home.${l}.json`, {})])));
const plantel = await leer('data/plantel.json', { bajas: [] });
const cob = await leer('cobertura/ultimas.json', { notas: [] });
const datos = await leer('cobertura/datos.json', {});
const banco = await leer('imagenes/indice.json');
const ahora = horaAR(Date.now());
const hoyF = ahora.slice(0, 10);
const archivos = (await readdir(join(root, 'data/dias'))).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f) && f.slice(0, 10) < hoyF).sort().reverse();
const previos = await Promise.all(archivos.slice(0, 30).map((f) => leer(`data/dias/${f}`)));
const es = (o) => (typeof o === 'string' ? o : o?.es ?? '');

// ---------- 1. Partidos (dos fuentes o nada) ----------
const torneoNuestro = (n = '', fecha) => {
  const s = sinTildes(n);
  if (/libertadores/.test(s)) return 'Copa Libertadores';
  if (/sudamericana/.test(s)) return 'Copa Sudamericana';
  if (/copa argentina|argentina cup/.test(s)) return 'Copa Argentina';
  if (/supercopa|super ?cup/.test(s)) return 'Supercopa Argentina';
  if (/recopa|campeones|champions/.test(s)) return 'Recopa de Campeones';
  if (/liga profesional|primera|argentine|torneo/.test(s)) return `Torneo ${Number(fecha.slice(5, 7)) <= 6 ? 'Apertura' : 'Clausura'} ${fecha.slice(0, 4)}`;
  return n;
};
const fa = datos.partidosFutbolargentino ?? [];
const mismoDia = (a, b) => a.rival === b.rival && a.fecha.slice(0, 10) === b.fecha.slice(0, 10);
let cambioTorneos = false;
const u = datos.ultimo;
if (u && /FULL_TIME|FINAL/.test(u.estado ?? '')) {
  const x = fa.find((p) => mismoDia(p, u));
  const confirmado = x && x.jugado && x.golesPropios === u.golesPropios && x.golesRival === u.golesRival;
  const h = home.ultimo;
  const distinto = !mismoDia(u, h) || h.golesPropios !== u.golesPropios || h.golesRival !== u.golesRival;
  if (distinto && confirmado && u.fecha >= h.fecha) {
    const previo = home.proximos.find((p) => mismoDia(p, u));
    home.ultimo = {
      rival: u.rival, golesPropios: u.golesPropios, golesRival: u.golesRival, fecha: u.fecha,
      torneo: previo ? [previo.torneo, previo.instancia].filter(Boolean).join(' · ') : torneoNuestro(u.torneo, u.fecha),
      condicion: u.condicion,
      goles: u.goles?.length === u.golesPropios ? u.goles : [],
    };
    cambioTorneos = true;
    anotar(`Último resultado: ${u.rival} ${u.golesPropios}-${u.golesRival} (ESPN + futbolargentino)`);
  } else if (distinto) anotar(`Último resultado: ESPN dice ${u.rival} ${u.golesPropios}-${u.golesRival} pero no está confirmado por futbolargentino: no se toca`);
}
{
  const antes = JSON.stringify(home.proximos);
  // Un partido con hora a confirmar (00:00) sigue en la lista todo su día.
  let lista = home.proximos.filter((p) => p.fecha > ahora || (sinHora(p.fecha) && p.fecha.slice(0, 10) >= hoyF));
  for (const p of datos.proximos ?? []) {
    if (!fa.some((x) => x.rival === p.rival && x.fecha === p.fecha)) { anotar(`Próximo: ${p.rival} ${p.fecha.slice(0, 16)} solo en ESPN (o con otra hora): no se toca`); continue; }
    const i = lista.findIndex((x) => mismoDia(x, p));
    if (i >= 0) lista[i] = { ...lista[i], fecha: p.fecha };
    else lista.push({ rival: p.rival, fecha: p.fecha, torneo: torneoNuestro(p.torneo, p.fecha), condicion: p.condicion, ...(p.estadio ? { estadio: p.estadio } : {}) });
  }
  lista = lista.sort((a, b) => a.fecha.localeCompare(b.fecha)).slice(0, 4);
  if (JSON.stringify(lista) !== antes) {
    home.proximos = lista;
    cambioTorneos = true;
    anotar(`Próximos: ${lista.map((p) => `${p.rival} ${p.fecha.slice(8, 10)}/${p.fecha.slice(5, 7)}`).join(', ') || 'ninguno confirmado'}`);
  }
}

// ---------- 2. Notipinchas (hoy.linea) ----------
const medio = (n) => (n.tipo === 'club' ? 'Club' : n.fuente.replace(/^Diario Hoy.*/i, 'Diario Hoy').replace(/^Diario El D[ií]a.*/i, 'El Día'));
const viejaPorUrl = new Map((home.hoy.linea ?? []).map((n, i) => [n.url, { n, i }]));
// Criterio del dueño (CRITERIO.md): fútbol de Estudiantes e info institucional/socios; nada de otros deportes.
// Las del club se miran también por el comienzo del texto: "Traspié en San Nicolás" era básquet y el título no lo decía.
// Las de los medios también por el resumen: "Estudiantes celebró doble triunfo y subió al podio" (El Día, 18/12) era básquet.
// Pistas de otro deporte que no nombran el deporte: en el fútbol no hay podios ni medallas.
const PISTA_OTRO_DEPORTE = /\bp[oó]dio|medall|liga federal|liga nacional de b|cuadrangular/i;
const fueraDeCriterio = (n) => {
  const t = `${n.titulo} ${(n.tipo === 'club' ? n.texto || n.resumen || '' : n.resumen || '').slice(0, 300)}`;
  return OTRO_DEPORTE.test(t) || PISTA_OTRO_DEPORTE.test(t);
};
// "Capitán de la Selección Sub 20" habla de un jugador, no de inferiores del club.
const SELECCION_JUVENIL = /selecci[oó]n[^.]{0,40}?sub[- ]?\d+/gi;
// Solo notas con la fecha del medio comprobada (cobertura.mjs abre las de Google Noticias): una nota vieja
// reindexada por Google no se publica nunca (Foster Gillett, 20/12/2026).
const vigentes = (cob.notas ?? []).filter((n) => n.fechaVerificada && Date.now() - Date.parse(n.fecha) <= 72 * 3600e3 && !fueraDeCriterio(n) && !previaVencida({ titulo: n.titulo, fecha: horaAR(n.fecha) }, hoyF));
// Medios de reserva (criterio del dueño): solo entran si no hay nada más, y al final de la lista.
const RESERVA = /^Diario Hoy$/i;
const principales = vigentes.filter((n) => !RESERVA.test(medio(n)));
const notas = principales.length >= 8 ? principales : [...principales, ...vigentes.filter((n) => RESERVA.test(medio(n)))];
const linea = [];
const porMedio = {};
for (const n of notas) {
  const f = medio(n);
  if ((porMedio[f] ?? 0) >= 3 || linea.length >= 14) continue;
  porMedio[f] = (porMedio[f] ?? 0) + 1;
  const vieja = viejaPorUrl.get(n.url);
  linea.push({ hora: horaAR(n.fecha), texto: vieja?.n.texto ?? n.titulo, fuente: f, url: n.url, _nueva: !vieja, _vieja: vieja?.i, _nota: n });
}
anotar(`Notipinchas: ${linea.length} notas (${Object.entries(porMedio).map(([f, c]) => `${f} ${c}`).join(' · ')})`);

// Titulares con intriga (criterio del dueño, 19/12/2026): el dato va en el título, nunca "un jugador del Pincha",
// "el motivo", "¿qué pasó?". "River avanza en su objetivo de fichar a un jugador del Pincha" no decía quién era.
const INTRIGA = /\b(un|una|otro|otra) (nuev[oa] )?(jugador|futbolista|refuerzo|defensor|zaguero|lateral|delantero|volante|mediocampista|arquero) (entra|apunta|suena|aparece|se suma|llega)\b|\b(un|una|otro|otra) (jugador|futbolista|figura|refuerzo|pieza|referente|crack|titular|juvenil|defensor|zaguero|lateral|delantero|atacante|volante|mediocampista|arquero|goleador|dirigente|histórico|ídolo)( clave)? (del|de|de la) (pincha|estudiantes|club|plantel|edlp|selecci[oó]n)\b|\b(dos|tres|varios) (jugadores|futbolistas|piezas|referentes) (clave|importantes)|^(el|la) (motivo|razón|elegido|elegida|nombre|sorpresa|verdad|bomba)\b|\b(el|la) (motivo|razón|verdad) (de|del|por)\b|\bsorpresa\b|\bbomba\b|inesperad|¿|\bqu[ée] (pas[óo]|dijo|se sabe|hay)\b|\blo que (dijo|se viene|hay que saber|nadie)\b|\brevel(a|ó|aron)\b|\bmisterio|\bpor qu[ée]\b|\b(este|esta|estos|estas) (jugador|futbolista|figura|refuerzo|club)/i;

// ---------- 3. Las Siete: candidatas, reglas y orden ----------
const { edadDe, temaEn, diaAntes } = rotacion(hoyF, previos);
const novedadUsada = (n) => previos.some((d) => (d.siete ?? []).some((x) => x.tema === n.tema && x.novedad === n.novedad));
const otrosUsados = new Set(previos.flatMap((d) => (d.siete ?? []).filter((n) => OTRO_DEPORTE.test(es(n.titulo))).map((n) => slug(es(n.titulo)))));
const vedados = [...new Set(previos.slice(0, DESCANSO_NOTICIA + 1).flatMap((d) => (d.siete ?? []).map((n) => n.tema)))]
  .filter((t) => t && !temaEn(diaAntes(hoyF, 1), t) && [...Array(DESCANSO_NOTICIA - 1)].some((_, j) => temaEn(diaAntes(hoyF, j + 2), t)));

const sieteAyer = (previos.find((d) => d.fecha === diaAntes(hoyF, 1))?.siete ?? []).map((n) => ({ tema: n.tema, titulo: es(n.titulo), texto: es(n.texto) }));

// Lo de ayer que sigue siendo cierto: sin "hoy" ni "mañana" y sin notas nuevas sobre lo mismo.
const nuevasDesdeAyer = notas.filter((n) => Date.parse(n.fecha) > Date.parse(homeAntes.fechaEdicion));
const vigentesDeAyer = (home.hoy.siete ?? [])
  .filter((n) => !VENCE_SOLA.test(`${n.titulo} ${n.texto}`) && !superada(n, nuevasDesdeAyer)).map(({ tema, titulo, texto, vence }) => ({ tema, titulo, texto, ...(vence ? { vence } : {}) }));

// Filtra y ordena: cada candidata va en un puesto >= su edad (baja un puesto por día); lo que tiene "vence" puede
// ir arriba. Máximo MAX_REPETIDAS de ayer, salvo que no haya con qué llegar a 7. Devuelve { siete, descartes }.
const elegirSiete = (cands) => {
  const descartes = [];
  const fuera = (n, motivo) => descartes.push(`"${n.titulo}": ${motivo}`);
  const vistos = new Set();
  const validas = [];
  let otros = 0;
  for (const c of cands) {
    if (!c?.titulo?.trim() || !c?.texto?.trim()) continue;
    const n = { tema: slug(c.tema || c.titulo), titulo: c.titulo.trim(), texto: c.texto.trim() };
    if (c.vence && !Number.isNaN(Date.parse(c.vence))) n.vence = c.vence;
    if (c.novedad?.trim()) n.novedad = c.novedad.trim();
    const deAyerIgual = !sieteAyer.some((a) => a.tema === n.tema) && sieteAyer.find((a) => mismaHistoria(a, n));
    if (deAyerIgual) n.tema = deAyerIgual.tema;
    if (vistos.has(n.tema)) { fuera(n, 'tema repetido'); continue; }
    if (validas.some(({ n: x }) => mismaHistoria(x, n) || parecido(n.titulo, x.titulo) >= 0.8)) { fuera(n, 'ya hay otra sobre lo mismo'); continue; }
    if (INTRIGA.test(n.titulo)) { fuera(n, 'titular con intriga: el dato tiene que estar en el título'); continue; }
    if (OTRO_DEPORTE.test(`${n.titulo} ${n.texto}`.replace(SELECCION_JUVENIL, ''))) { fuera(n, 'fuera del criterio (otro deporte o inferiores)'); continue; }
    if (n.novedad && (novedadUsada(n) || !novedadEnTitulo(n))) delete n.novedad;
    const edad = edadDe(n);
    // Sigue de ayer sin nada nuevo: va el texto de ayer, que ya se revisó. Reescribirlo solo agrega errores
    // (prueba del 23/12/2026: "viajará a Montevideo el 11" pasó a "iniciará la pretemporada el 11").
    const ayer = edad > 1 && !n.novedad && vigentesDeAyer.find((a) => a.tema === n.tema);
    if (ayer) Object.assign(n, { titulo: ayer.titulo, texto: ayer.texto });
    if (edad > MAX_DIAS_NOTICIA) { fuera(n, `lleva ${edad - 1} días (máx. ${MAX_DIAS_NOTICIA})`); continue; }
    if (edad === 1 && !n.novedad && vedados.includes(n.tema)) { fuera(n, 'salió hace poco (descanso)'); continue; }
    if (n.vence && Date.parse(n.vence) <= Date.parse(ahora)) { fuera(n, 'ya venció'); continue; }
    if (CON_PLAZO.test(`${n.titulo} ${n.texto}`) && !n.vence) { fuera(n, 'habla de un plazo sin "vence"'); continue; }
    if (OTRO_DEPORTE.test(`${n.titulo} ${n.texto}`)) {
      const dep = `${n.titulo} ${n.texto}`.match(OTRO_DEPORTE)[0];
      const nombreDep = /b[aá]squet|basket/i.test(dep) ? 'Básquet' : dep[0].toUpperCase() + dep.slice(1).toLowerCase();
      const pref = n.titulo.match(/^([^:]{1,25}):/)?.[1];
      if (!pref || !OTRO_DEPORTE.test(pref)) n.titulo = `${nombreDep}: ${n.titulo.replace(/^¡|!$/g, '')}`;
      n._otro = true;
      if (otros >= 1 || otrosUsados.has(slug(n.titulo))) { fuera(n, 'otro deporte o inferiores (máx. 1, una sola vez)'); continue; }
    }
    try { validarVerificacion({ actualizado: ahora, hoy: { siete: [n] } }, plantel); } catch (e) { fuera(n, `contradice data/plantel.json`); continue; }
    if (n._otro) otros++;
    vistos.add(n.tema);
    // Otros deportes e inferiores: solo el último puesto (lo primero es el fútbol profesional).
    validas.push({ n, desde: n._otro ? 6 : n.vence ? 0 : edad - 1, repetida: edad > 1, relleno: c._relleno });
  }
  const { siete: puestos, afuera, repetidas } = ubicar(validas);
  for (const { n, repetida } of afuera) fuera(n, repetida ? `ya salió ayer (máx. ${MAX_REPETIDAS} repetidas)` : 'hay otras más importantes');
  puestos.forEach((n) => n && delete n._otro);
  return { siete: puestos.filter(Boolean).length === 7 ? puestos : null, parcial: puestos.filter(Boolean), descartes, repetidas };
};

// Respaldo sin IA: titulares atribuidos al medio (nunca sin decir de dónde salen).
const candidatasSinIA = () => notas.filter((n) => !OTRO_DEPORTE.test(n.titulo)).map((n) => {
  const limpio = n.tipo === 'club' ? (n.texto || n.resumen || '').split(/(?<=\.)\s/)[0] : '';
  return { tema: slug(n.titulo.split(/\s+/).filter((w) => w.length > 3).slice(0, 4).join(' ')), titulo: recortar(n.titulo.replace(/[.:]$/, ''), 90), texto: limpio && limpio.length < 240 ? `${limpio} (${medio(n) === 'Club' ? 'el club' : medio(n)})` : `Lo cuenta ${medio(n) === 'Club' ? 'el club en su web' : medio(n)}.` };
});

// ---------- Foto de Hoy ----------
const actual = home.hoy.foto?.id;
let seguidos = 0;
for (const d of previos) { if (d.foto?.id === actual) seguidos++; else break; }
const limiteFoto = diaAntes(hoyF, FOTO_SIN_REPETIR_DIAS);
const usadas = new Set(previos.filter((d) => d.fecha >= limiteFoto).map((d) => d.foto?.id).filter(Boolean));
const espera = (banco.esperaDias ?? 7) * 864e5;
const fotosPosibles = banco.imagenes.filter((img) => img.alt?.trim() && img.publicada && Date.now() - Date.parse(`${img.publicada}T00:00:00-03:00`) >= espera && img.id !== actual && !usadas.has(img.id));
const cambiarFoto = actual && seguidos >= MAX_DIAS_FOTO;

// ---------- IA ----------
// Tope de tiempo: el job se corta a los 25 minutos y una edición sin corregir es mejor que ninguna (22/12/2026).
const inicioIA = Date.now();
const LIMITE = { edicion: inicioIA + 7 * 60e3, revision: inicioIA + 8 * 60e3, verificacion: inicioIA + 10 * 60e3, traduccion: inicioIA + 13 * 60e3 };
const opcionesIA = process.argv.includes('--sin-ia') ? [] : proveedores();
let ia = null; // la opción que respondió
const CRITERIO = (await existe('CRITERIO.md')) ? await readFile(join(root, 'CRITERIO.md'), 'utf8') : '';
const ESTILO = `- Cada título es una oración completa y natural, con sujeto y verbo conjugado, como la diría un hincha. Mal: "Tomás Palacios compra definitiva, contrato hasta 2030". Bien: "Estudiantes compró a Tomás Palacios y firmó hasta 2030". Mal: "Country Club abre puertas en verano, ingreso gratis socios". Bien: "El Country abre en verano, gratis para los socios".
- Con artículos y preposiciones, sin estilo telegrama; palabras de acá: arquero, plantel, hinchada (no "guardameta", "plantilla" ni "afición"); nada de frases infladas ("dio a conocer la incorporación de" → "presentó a").`;
const HECHOS = `- Contá lo que pasó con los mismos verbos y en el mismo tiempo que la nota. Lo que la nota anuncia para hoy o más adelante va en presente o futuro, con su hora si la dice.
- Respetá el tiempo de la nota: si dice que algo "se sortea", "se evalúa" o "se negocia", todavía no pasó. No lo pases a pasado ("sortearon") ni lo des por cerrado.
- Hay dos Medina: Alexander Medina es el DT y Cristian Medina es futbolista. Si la nota dice solo "Medina", escribí solo "Medina" y no mezcles una noticia con la otra.
- Quién lo dice: "confirmó", "dijo" o "aseguró" van solo si la nota cita a esa persona. Si lo cuenta el medio o sus fuentes, escribí "según 0221…".
- Una previa ("se sortea", "será cabeza de serie") no sirve si otra nota más nueva cuenta el resultado: contá el resultado.
- Título y texto cuentan lo mismo: el título no exagera ("se pierde parte de la pretemporada" no es "queda fuera") y el texto no da por hecho lo que el título anuncia. Cada fecha va con el hecho que le corresponde en la nota.`;
const REGLAS = `Sos el editor de "El Pincha Hoy", un sitio diario para hinchas de Estudiantes de La Plata. Escribís en español rioplatense, tono de hincha pero informativo, frases cortas y concretas.
Reglas que no se negocian:
- NUNCA inventes. Usá SOLO lo que dicen las notas que te paso (y los datos de partidos/plantel). Si algo no está, no lo pongas.
- Textos propios: reescribí con tus palabras, nunca copies frases de las notas.
- Si un dato está en duda o lo dice un solo medio, decilo así ("según El Día…").
- Lo que tiene plazo (venta de entradas, ventana de socios, inscripción) lleva "vence" con fecha y hora ISO -03:00 en que deja de ser cierto. Una venta "hasta agotar" se da por agotada salvo que una nota diga que sigue.
- No contradigas data/plantel.json (bajas): si alguien figura "afuera" no puede estar "en duda".
- Nada de otros deportes ni inferiores (básquet, vóley, Reserva…).
- No agregues lugares, fechas, cifras ni nombres que no estén en las notas.
- Puestos: el de un jugador de Estudiantes sale SOLO de puestos_del_plantel; el de un jugador de otro club, solo si lo dice la nota. Si no está, no lo nombres por el puesto ("el jugador", no "el delantero"). Ojo: lateral = defensor.
- Montos: si la nota no dice la moneda ni la cifra, no las pongas ("oferta millonaria", sin "millones de pesos").
- Las notas de "notipinchas_a_resumir" que no sean sobre el club Estudiantes de La Plata (universidades, alumnos, otro "Estudiantes"), que sean de otro deporte o de inferiores aunque no lo nombren (un "doble triunfo" o un "podio" sin partido de fútbol es otro deporte), o que sean previas de un partido ya jugado, marcalas con "texto": null.
- Estadios: "el UNO" es la cancha de Estudiantes; el Estadio Único Diego Armando Maradona es otro.
- No publiques cuotas ni precios de socio.
- TITULARES INFORMATIVOS, NUNCA MISTERIOSOS: el título dice el dato concreto (quién, qué, resultado, cifra), se entiende sin leer el texto y no deja nada para después. Si la nota sabe el nombre, el nombre va en el título. Prohibido: "un jugador del Pincha", "una figura", "el elegido", "el motivo", "¿qué pasó?", "sorpresa", "bomba", "lo que dijo", "revelan", títulos genéricos ("busca refuerzos y confirma renovaciones") o vagos ("se resolvió el conflicto" → decí cómo se resolvió). Si las notas no dicen el dato (por ej. no nombran al jugador), no inventes ni hagas intriga: elegí otra noticia.
${ESTILO}
${HECHOS}
Criterio del dueño del sitio (manda sobre todo lo anterior):
${CRITERIO}
Respondé SOLO un objeto JSON válido.`;

const contexto = (lim = { notas: 40, txt: 1200 }) => ({
  hoy: ahora,
  partidos: { ultimo: home.ultimo, proximos: home.proximos },
  puestos_del_plantel: (datos.puestos ?? []).map(({ jugador, puesto }) => `${jugador}: ${puesto}`),
  plantel: (plantel.bajas ?? []).filter((b) => b.estado !== 'disponible').map(({ jugador, equipo, estado, motivo, detalle }) => ({ jugador, equipo, estado, motivo, detalle })),
  siete_de_ayer: (home.hoy.siete ?? []).map((n) => ({ tema: n.tema, titulo: n.titulo, texto: n.texto, ...(n.vence ? { vence: n.vence } : {}), dias_seguidos_si_sigue: edadDe(n) })),
  temas_que_no_pueden_volver_hoy: vedados,
  notas: notas.slice(0, lim.notas).map((n, i) => ({ n: i + 1, fecha: horaAR(n.fecha), medio: medio(n), titulo: n.titulo, ...(n.cuerpo ? { texto: n.cuerpo.slice(0, lim.txt) } : { solo_titulo: true }), ...(n.confirman ? { confirman: n.confirman } : {}) })),
  notipinchas_a_resumir: linea.map((n, i) => ({ i, medio: n.fuente, titulo: n._nota.titulo, ...(n._nota.resumen ? { resumen: n._nota.resumen.slice(0, 200) } : {}) })),
  ...(cambiarFoto || !actual ? { fotos_posibles: fotosPosibles.slice(0, 40).map((f) => ({ id: f.id, alt: f.alt, nota: f.nota })) } : {}),
});
const PEDIDO = `Armá la edición de hoy. Devolvé este JSON:
{
 "siete": [ 12 noticias candidatas, ordenadas de más a menos importante para el hincha: { "tema": "slug-estable", "titulo": "corto e informativo: quién + qué pasó (con nombres y resultado), se entiende solo, sin intriga", "texto": "1-2 frases con la info completa", "vence": "ISO opcional", "novedad": "opcional", "notas": [números "n" de las notas de donde sale] } ],
 "linea": [ { "i": número de notipinchas_a_resumir, "texto": una frase propia que cuente el hecho, sin nombrar al medio ni decir "informó que" } … uno por cada ítem ],
 "foto": "id de fotos_posibles que acompañe el tema del día (solo si viene fotos_posibles), o null"
}
Sobre "siete":
- Si una noticia de siete_de_ayer sigue siendo la misma historia, usá EXACTAMENTE el mismo "tema" (aunque cambies el título). Si dias_seguidos_si_sigue es 8 o más, no la incluyas.
- "novedad" solo si hoy hay un hecho NUEVO confirmado en las notas sobre un tema de ayer (una frase: "el jugador recibió el alta"). Si no, no lo pongas.
- El lector entra todos los días: de siete_de_ayer salen como mucho 2. Al menos 9 candidatas tienen que ser temas que NO están en siete_de_ayer.
- "novedad" tiene que estar contada en el "titulo" (ej. "Palacios se opera los meniscos", no otra vez "Palacios firmó hasta 2030").
- No armes noticias con notas marcadas "solo_titulo": falta la información. Todas las noticias llevan "notas".
- Si dos notas se contradicen en un dato, no pongas ese dato.
- Cada noticia usa solo los datos de sus "notas": no le pases el club, el puesto ni la cifra de otra noticia.
- No uses ningún tema de temas_que_no_pueden_volver_hoy.
- Priorizá: entradas/socios en curso, fútbol profesional de Estudiantes (lesiones, mercado, declaraciones, calendario, rivales) e info institucional del club. Nada de otros deportes ni inferiores.
- No repitas lo que ya muestra el sitio aparte: fecha/hora del próximo partido y el último resultado.
- "tema": minúsculas, sin tildes, palabras unidas por guiones (ej. "jugador-lesion").`;

let salida;
let modo = 'sin IA';
// Primero, las notas ya escritas y controladas en GOL GOL GOL: no gastan IA. Se completa con lo vigente de ayer.
let deGOL = null;
try {
  const cands = await leerGOL();
  const e = elegirSiete([...cands, ...vigentesDeAyer]);
  const propias = (e.siete ?? []).filter((n) => cands.some((c) => c.titulo === n.titulo)).length;
  anotar(`GOL: ${cands.length} notas de menos de 72 h, ${propias} entran en las Siete`);
  if (e.siete && propias >= MIN_GOL) deGOL = e;
  else {
    e.descartes.slice(0, 10).forEach((d) => anotar(`  descartada ${d}`));
    anotar('⚠ Las notas de GOL no alcanzan: se escribe la edición acá, como siempre.');
  }
} catch (e) { anotar(`⚠ GOL no respondió (${e.message}): se escribe la edición acá, como siempre.`); }
if (deGOL) {
  salida = { siete: [], linea: [] };
  ia = opcionesIA[0]; // solo para traducir
  modo = 'notas de GOL';
} else if (opcionesIA.length) {
  try {
    const armar = (p) => {
      let lim = { notas: 40, txt: 1200 };
      let usuario = `${PEDIDO}\n\nDATOS:\n${JSON.stringify(contexto(lim))}`;
      while (tokens(REGLAS + usuario) > p.maxEntrada && lim.notas > 8) {
        lim = { notas: Math.floor(lim.notas * 0.7), txt: Math.floor(lim.txt * 0.6) };
        usuario = `${PEDIDO}\n\nDATOS:\n${JSON.stringify(contexto(lim))}`;
      }
      return [REGLAS, usuario];
    };
    const { r, p, errores } = await pedirConRespaldo(opcionesIA, armar, { hasta: LIMITE.edicion });
    salida = r; ia = p;
    if (errores.length) anotar(`⚠ Fallaron antes: ${errores.join(' | ')}`);
    modo = `IA (${ia.nombre} · ${ia.modelo})`;
  } catch (e) {
    anotar(`⚠ La IA no respondió (${e.message}). Sigue sin IA.`);
  }
} else anotar('Sin IA configurada (GEMINI_API_KEY o GITHUB_TOKEN): modo respaldo.');

// ---------- Segunda pasada (redacción), verificación con cita y control por código ----------
const textoNota = (n) => [n.titulo, n.resumen, n.cuerpo ?? n.texto].filter(Boolean).join('. ');
const pedirIA = (armar, opciones) => pedirConRespaldo([ia, ...opcionesIA.filter((x) => x !== ia)], armar, opciones);
const citadas = (c) => (Array.isArray(c.notas) ? c.notas : []).map((k) => notas[k - 1]).filter((n) => n?.cuerpo);
// Otras notas del mismo tema: si dicen otra cosa, el verificador lo tiene que ver.
const relacionadas = (c, propias) => notas.filter((n) => n.cuerpo && !propias.includes(n))
  .map((n) => ({ n, p: parecido(`${c.titulo}`, n.titulo) })).filter((x) => x.p >= 0.5).sort((x, y) => y.p - x.p).slice(0, 2).map((x) => x.n);
const revisar = async () => {
  // Si citó mal el número de nota, se corrige con la que respalda lo que dice.
  const conCuerpo = notas.map((n) => (n.cuerpo ? textoNota(n) : ''));
  const reubicar = (c) => {
    const t = `${c.titulo}. ${c.texto}`;
    if (citadas(c).length && !problemas(t, citadas(c).map(textoNota).join(' ')).length) return;
    const i = buscarRespaldo(t, conCuerpo);
    if (i >= 0) { c.notas = [i + 1]; anotar(`  Nota corregida para "${c.titulo}": ${notas[i].titulo}`); }
  };
  (salida.siete ?? []).forEach((c) => typeof c?.titulo === 'string' && typeof c?.texto === 'string' && reubicar(c));
  // Sin una nota leída completa no hay con qué comprobar la noticia.
  const cands = (salida.siete ?? []).filter((c) => {
    if (typeof c?.titulo !== 'string' || typeof c?.texto !== 'string') return false;
    if (!citadas(c).length) { anotar(`  descartada "${c.titulo}": no cita una nota con el texto completo`); return false; }
    return true;
  });
  const evidencia = new Map(cands.map((c) => [c, citadas(c).map(textoNota).join(' ')]));
  const errores = (c) => problemas(`${c.titulo}. ${c.texto}`, evidencia.get(c));
  const frases = (salida.linea ?? []).filter((x) => typeof x?.texto === 'string' && linea[x.i]);

  // 1. Redacción
  const sis = `Sos el corrector de "El Pincha Hoy", un sitio para hinchas de Estudiantes de La Plata. Recibís los textos ya escritos y los devolvés bien escritos, en español rioplatense.
${ESTILO}
${HECHOS}
- Corregí gramática, concordancia y puntuación. Lo que ya está bien, dejalo igual.
- NO agregues ningún dato (nombres, cifras, fechas, lugares, clubes). Compará cada noticia con sus "notas" y corregí lo que no coincida. "problemas" lista lo que hay que arreglar sí o sí: con un problema sin arreglar, la noticia no se publica.
- No saques el dato principal ni los nombres que sí están en las notas. Sin intriga: el título dice quién y qué.
- Títulos de hasta 80 caracteres.
Respondé SOLO JSON: { "siete": [ { "i": 0, "titulo": "", "texto": "" } ], "linea": [ { "i": 0, "texto": "" } ] }, con los mismos "i".`;
  const pedido = {
    siete: cands.map((c, i) => ({ i, titulo: c.titulo, texto: c.texto, notas: citadas(c).slice(0, 2).map((n) => textoNota(n).slice(0, 1200)), ...(errores(c).length ? { problemas: errores(c) } : {}) })),
    linea: frases.map((x) => ({ i: x.i, texto: x.texto, nota: textoNota(linea[x.i]._nota).slice(0, 400) })),
  };
  try {
    const { r } = await pedirIA(() => [sis, JSON.stringify(pedido)], { temperatura: 0.2, intentos: 1, hasta: LIMITE.revision });
    let cambios = 0;
    // Se acepta un cambio si no deja más problemas de los que había.
    const aceptar = (obj, clave, nuevo, ev) => {
      if (typeof nuevo !== 'string' || !nuevo.trim() || nuevo.trim() === obj[clave].trim()) return;
      const malos = problemas(nuevo, ev);
      if (!problemas(obj[clave], ev).length && cambiaTiempo(obj[clave], nuevo)) { anotar(`  Corrección rechazada (cambia el tiempo del hecho): "${nuevo}"`); return; }
      if (malos.length && malos.length >= problemas(obj[clave], ev).length) { anotar(`  Corrección rechazada (${malos.join('; ')}): "${nuevo}"`); return; }
      if (clave === 'titulo') anotar(`  Corregido: "${obj[clave]}" → "${nuevo.trim()}"`);
      obj[clave] = nuevo.trim();
      cambios++;
    };
    for (const x of r.siete ?? []) {
      const c = cands[x?.i];
      if (!c) continue;
      aceptar(c, 'titulo', x.titulo, evidencia.get(c));
      aceptar(c, 'texto', x.texto, evidencia.get(c));
    }
    for (const x of r.linea ?? []) {
      const f = frases.find((y) => y.i === x?.i);
      if (f) aceptar(f, 'texto', x.texto, textoNota(linea[f.i]._nota));
    }
    anotar(`Segunda pasada: ${cambios} textos corregidos`);
  } catch (e) {
    anotar(`⚠ Segunda pasada: ${e.message}. Quedan los textos de la primera.`);
  }

  // 2. Control por código
  let quedan = cands.filter((c) => {
    const malos = errores(c);
    if (malos.length) anotar(`  descartada "${c.titulo}": ${malos.join('; ')}`);
    return !malos.length;
  });

  // 3. Verificación: tiene que citar la frase de la nota que prueba la noticia, y la cita tiene que existir.
  const sisV = `Sos verificador de datos. Para cada noticia compará "titulo" y "texto" con sus "notas". Buscá diferencias: algo que todavía no pasó contado como hecho, una fecha cambiada, un jugador puesto en un club donde no está, un rumor contado como confirmado, algo exagerado o que la nota no dice, algo anunciado que según otra nota ya pasó, una declaración atribuida a quien no la hizo. "otras_notas" son del mismo tema: si contradicen un dato de la noticia, también es un error.
Respondé SOLO JSON: { "siete": [ { "i": 0, "correcta": true, "cita": "frase copiada palabra por palabra de una de sus notas que prueba el dato principal", "error": "qué está mal, si no es correcta" } ] }. La "cita" se copia tal cual, sin resumir ni cambiar palabras: el programa la busca en la nota y, si no está, la noticia se descarta. Ante la duda, "correcta": false.`;
  const objetadas = [];
  let citaFloja = [];
  const verificar = async (lista) => {
    const { r } = lista.length ? await pedirIA(() => [sisV, JSON.stringify({ ahora, siete: lista.map((c, i) => {
      const propias = citadas(c);
      return { i, titulo: c.titulo, texto: c.texto, notas: propias.slice(0, 2).map((n) => textoNota(n).slice(0, 2500)), otras_notas: relacionadas(c, propias).map((n) => textoNota(n).slice(0, 1200)) };
    }) })], { temperatura: 0, intentos: 2, hasta: LIMITE.verificacion }) : { r: {} };
    return lista.filter((c, i) => {
      const v = (r.siete ?? []).find((x) => x?.i === i);
      if (v && !citaReal(v.cita, evidencia.get(c))) anotar(`  cita dudosa para "${c.titulo}": "${String(v.cita).slice(0, 160)}"`);
      const motivo = !v ? 'sin verificar' : v.correcta !== true ? `el verificador dice: ${v.error || 'no es correcta'}` : !citaReal(v.cita, `${evidencia.get(c)} ${relacionadas(c, citadas(c)).map(textoNota).join(' ')}`) ? 'la cita que la prueba no está en la nota' : '';
      if (motivo) anotar(`  descartada "${c.titulo}": ${motivo}`);
      if (motivo && v?.correcta === true) citaFloja.push(c);
      if (v?.correcta === false && v.error) objetadas.push({ c, error: v.error });
      return !motivo;
    });
  };
  try {
    const orden = [...quedan];
    quedan = await verificar(quedan);
    // Dijo que es correcta pero parafraseó la cita (Arsenal, prueba del 23/12/2026): se le pide una vez más.
    if (citaFloja.length) {
      const otra = citaFloja;
      citaFloja = [];
      try {
        const ok = await verificar(otra);
        ok.forEach((c) => anotar(`  Recuperada: "${c.titulo}"`));
        quedan = orden.filter((c) => quedan.includes(c) || ok.includes(c));
      } catch (e) { anotar(`⚠ Segunda cita: ${e.message}. Quedan las que ya estaban comprobadas.`); }
    }
    // Una noticia importante no se pierde por un dato: se reescribe una vez sin lo objetado y se vuelve a controlar.
    if (objetadas.length) {
      try {
        const sisR = `Sos el corrector de "El Pincha Hoy". Cada noticia tiene un "error" que encontró el verificador. Reescribila sin ese error, usando solo sus "notas". Si las notas no coinciden en un dato (una cifra, un jugador incluido), sacá ese dato.
${ESTILO}
${HECHOS}
Respondé SOLO JSON: { "siete": [ { "i": 0, "titulo": "", "texto": "" } ] }, con los mismos "i".`;
        const { r } = await pedirIA(() => [sisR, JSON.stringify({ siete: objetadas.map(({ c, error }, i) => ({ i, titulo: c.titulo, texto: c.texto, error, notas: [...citadas(c), ...relacionadas(c, citadas(c))].slice(0, 3).map((n) => textoNota(n).slice(0, 1500)) })) })], { temperatura: 0.2, intentos: 1, hasta: LIMITE.verificacion });
        const arregladas = objetadas.map(({ c }, i) => {
          const x = (r.siete ?? []).find((y) => y?.i === i);
          if (typeof x?.titulo !== 'string' || typeof x?.texto !== 'string' || !x.titulo.trim() || !x.texto.trim()) return null;
          Object.assign(c, { titulo: x.titulo.trim(), texto: x.texto.trim() });
          return errores(c).length ? null : c;
        }).filter(Boolean);
        const recuperadas = await verificar(arregladas);
        recuperadas.forEach((c) => anotar(`  Recuperada: "${c.titulo}"`));
        quedan = orden.filter((c) => quedan.includes(c) || recuperadas.includes(c));
      } catch (e) { anotar(`⚠ Reescritura: ${e.message}. Quedan las que ya estaban comprobadas.`); }
    }
    anotar(`Verificación: ${quedan.length} de ${cands.length} noticias comprobadas contra su nota`);
  } catch (e) {
    // Sin verificar no se publica lo que escribió la IA: salen títulos de los medios, atribuidos.
    anotar(`⚠ Verificación: ${e.message}. No se usa ninguna noticia de la IA.`);
    quedan = [];
  }
  salida.siete = quedan;
};
if (salida && !deGOL) await revisar();

// Siete: lo de la IA; si no alcanza, se completa con lo vigente de ayer y titulares atribuidos.
let eleccion = deGOL ?? elegirSiete([...(salida?.siete ?? []), ...(salida ? [] : vigentesDeAyer)]);
if (!eleccion.siete) {
  const relleno = [...(salida ? vigentesDeAyer : []), ...candidatasSinIA().map((n) => ({ ...n, _relleno: Boolean(salida) }))];
  eleccion = elegirSiete([...eleccion.parcial.map((n) => ({ ...n })), ...(salida?.siete ?? []), ...relleno]);
  if (salida) anotar('⚠ La IA no dio 7 noticias válidas: se completó con lo de ayer y titulares de los medios.');
}
eleccion.descartes.slice(0, 15).forEach((d) => anotar(`  descartada ${d}`));
if (!eleccion.siete) {
  anotar(`✗ No se pudieron armar 7 noticias válidas (hay ${eleccion.parcial.length}). No se publica.`);
  await resumenFinal();
  process.exit(1);
}
const siete = eleccion.siete;
anotar(`Repetidas de ayer: ${eleccion.repetidas}${eleccion.repetidas > MAX_REPETIDAS ? ` (más de ${MAX_REPETIDAS}: no había otras noticias)` : ''}`);

// Titular, resumen, Notipinchas
// El titular y el resumen salen de las Siete ya controladas: es lo más visible y no puede tener datos propios.
home.hoy.titular = recortar(siete[0].titulo, 80);
home.hoy.resumen = siete.slice(0, 2).map((n) => n.texto.replace(/\s*\([^)]*\)$/, '')).join(' ');
if (Array.isArray(salida?.linea))
  for (const x of salida.linea) {
    const n = linea[x?.i];
    // Si la IA la resume como otro deporte, afuera aunque el titular del medio no lo dijera.
    if (n?._nueva && typeof x.texto === 'string' && (OTRO_DEPORTE.test(x.texto) || PISTA_OTRO_DEPORTE.test(x.texto))) { n._fuera = true; anotar(`  Notipinchas: fuera "${n._nota.titulo}" (otro deporte)`); continue; }
    if (n && x.texto === null && n._nueva) { n._fuera = true; anotar(`  Notipinchas: la IA descartó "${n._nota.titulo}" (no es del Pincha o es vieja)`); continue; }
    if (n?._nueva && typeof x.texto === 'string' && x.texto.trim()) n.texto = x.texto.trim();
  }
// Notipinchas: una frase que no coincide con su propia nota se cambia por el título del medio.
for (const n of linea) {
  if (n._fuera || n.texto === n._nota.titulo) continue;
  n.texto = sinMedio(n.texto, n.fuente);
  const malos = problemas(n.texto, textoNota(n._nota));
  if (malos.length) { anotar(`  Notipinchas: va el título del medio en vez de "${n.texto}" (${malos.join('; ')})`); n.texto = n._nota.titulo; n._nueva = true; delete n._vieja; }
}
for (let i = linea.length - 1; i >= 0; i--) if (linea[i]._fuera) linea.splice(i, 1);
home.hoy.siete = siete;
home.hoy.linea = linea.map(({ hora, texto, fuente, url }) => ({ hora, texto, fuente, url }));

// Foto
if (cambiarFoto || !actual) {
  const elegida = fotosPosibles.find((f) => f.id === salida?.foto)
    ?? fotosPosibles.find((f) => f.categoria === 'estadio-uno') ?? fotosPosibles[0];
  if (elegida) {
    for (const img of banco.imagenes) {
      if (img.id === actual) img.usos = (img.usos ?? []).filter((x) => x !== 'hoy');
      if (img.id === elegida.id) img.usos = [...new Set([...(img.usos ?? []), 'hoy'])];
    }
    home.hoy.foto = { id: elegida.id, alt: elegida.alt };
    anotar(`Foto de Hoy: ${elegida.id}`);
  } else {
    delete home.hoy.foto;
    anotar('⚠ No hay foto disponible con alt en imagenes/indice.json (no usada en 14 días): hoy va sin foto. Cargá "alt" a más fotos del banco.');
  }
}
home.actualizado = ahora;

// ---------- 4. Traducciones ----------
const PAUTAS = {
  en: 'inglés británico de fútbol (matchday, fixture, home/away)',
  pt: 'portugués de Brasil (rodada, mandante)',
  zh: 'chino simplificado (zh-CN), registro de prensa deportiva; clubes y jugadores en letras latinas, salvo nombres ya establecidos',
  hi: 'hindi (hi-IN) en devanagari, registro de prensa deportiva; términos de fútbol como se usan en India (फ़ाइनल, राउंड, अंक); clubes y jugadores en letras latinas',
};
const PUESTOS = {
  en: 'defensor = defender (nunca full-back), lateral = full-back, volante o mediocampista = midfielder',
  pt: 'lateral = lateral, volante o mediocampista = meio-campista, defensor = zagueiro o defensor',
};
const base = {
  titular: home.hoy.titular, resumen: home.hoy.resumen, foto_alt: home.hoy.foto?.alt ?? '',
  siete: siete.map((n) => ({ titulo: n.titulo, texto: n.texto })), linea: home.hoy.linea.map((n) => n.texto),
};
const texto = (x) => typeof x === 'string' && x.trim();
const completa = (tr) => tr && texto(tr.titular) && texto(tr.resumen) && tr.siete?.length === base.siete.length && tr.linea?.length === base.linea.length
  && tr.siete.every((x) => texto(x?.titulo) && texto(x?.texto)) && tr.linea.every(texto);
// Segunda pasada de cada traducción, contra el español. Si falla, queda la primera; los errores conocidos se corrigen igual.
const cifrasNuevas = (t, ev) => sinRespaldo(t, ev).cifras;
const revisarTraduccion = async (l, tr) => {
  let rev = tr;
  try {
    const sis = `Sos corrector nativo de ${PAUTAS[l]}. Recibís textos de un sitio de fútbol en español ("es") y su traducción ("traduccion"). Devolvé la traducción corregida:
- Que suene natural, como la escribiría un periodista deportivo nativo: títulos con sujeto y verbo, sin calcos del español ni palabras de otro idioma.
- Que diga lo mismo que el español: ni un dato de más ni de menos. Puestos: ${PUESTOS[l]}. Los colores de Estudiantes son rojo y blanco.
- No se traducen: Pincha, Pincharrata, el UNO, torneos, clubes, estadios ni personas. Lo que ya está bien, dejalo igual.
Respondé SOLO JSON con las mismas claves de "traduccion" y la misma cantidad de elementos en cada lista.`;
    const { r } = await pedirIA(() => [sis, JSON.stringify({ es: base, traduccion: tr })], { temperatura: 0.2, intentos: 1, hasta: LIMITE.revision });
    if (!completa(r)) throw new Error('no respeta la estructura');
    rev = r;
  } catch (e) {
    anotar(`⚠ Revisión ${l}: ${e.message}. Queda la primera traducción.`);
  }
  let cambios = 0;
  // Una corrección con una cifra que no está en el español ni en la primera traducción no se acepta.
  const elegir = (nuevo, viejo, orig) => {
    const v = cifrasNuevas(nuevo, `${viejo} ${orig}`).length ? viejo : nuevo;
    const final = aplicarGlosario(l, v, orig);
    if (final !== viejo) cambios++;
    return final;
  };
  const out = {
    ...tr,
    titular: elegir(rev.titular, tr.titular, base.titular), resumen: elegir(rev.resumen, tr.resumen, base.resumen),
    siete: tr.siete.map((x, i) => ({ titulo: elegir(rev.siete[i].titulo, x.titulo, base.siete[i].titulo), texto: elegir(rev.siete[i].texto, x.texto, base.siete[i].texto) })),
    linea: tr.linea.map((x, i) => elegir(rev.linea[i], x, base.linea[i])),
  };
  anotar(`Revisión ${l}: ${cambios} textos corregidos`);
  return out;
};
for (const l of IDIOMAS) {
  const t = trads[l];
  t.hoy ??= {};
  let tr;
  if (ia && salida) {
    try {
      const sis = `Traducís el sitio "El Pincha Hoy" (hinchas de Estudiantes de La Plata) al ${PAUTAS[l]}. No se traducen: Pincha, Pincharrata, el UNO, nombres de torneos (Torneo Clausura, Copa Libertadores, Supercopa Argentina), clubes, estadios ni personas. Números en el formato del idioma, pero los años van sin separador (2030, nunca "2,030"); los títulos siguen siendo informativos, con el nombre y el dato, sin intriga; montos en pesos como ARS, pero NUNCA agregues una moneda ni una cifra que no esté en el texto ("oferta millonaria" → "big-money offer", no "million-ARS"). Los puestos van en el idioma de destino (${PUESTOS[l]}). "Albirrojo/a" son los colores de Estudiantes, rojo y blanco (${l === 'pt' ? 'alvirrubro/a' : 'red-and-white'}); nunca azul. Respondé SOLO JSON con exactamente las mismas claves y la misma cantidad de elementos en cada lista.`;
      // Primero la opción que ya respondió; si se satura, las demás.
      ({ r: tr } = await pedirIA(() => [sis, JSON.stringify(base)], { temperatura: 0.2, hasta: LIMITE.traduccion }));
      if (!completa(tr)) throw new Error('la traducción no respeta la estructura');
      tr = await revisarTraduccion(l, tr);
    } catch (e) {
      anotar(`⚠ Traducción ${l}: ${e.message}. Ese idioma muestra el español de hoy.`);
      tr = undefined;
    }
  }
  if (tr) {
    // Años: la IA a veces los formatea como número ("2,030"). 19/12/2026.
    const anio = (x) => (typeof x === 'string' ? x.replace(/\b2[,.\u00a0\u202f]0([0-4]\d)\b/g, '20$1') : x);
    tr = JSON.parse(JSON.stringify(tr), (_, v) => anio(v));
    t.hoy = { titular: tr.titular, resumen: tr.resumen, siete: tr.siete.map(({ titulo, texto }) => ({ titulo, texto })), linea: tr.linea.map((texto) => ({ texto })), ...(home.hoy.foto ? { foto: { alt: tr.foto_alt || home.hoy.foto.alt } } : {}) };
  } else {
    // Sin traducción: nunca dejar textos viejos en otro idioma (se combinan por posición). Lo que ya estaba
    // traducido y sigue igual (Notipinchas de ayer) se conserva; el resto queda en español.
    const vieja = t.hoy;
    const viejaSiete = new Map((homeAntes.siete ?? []).map((n, i) => [`${n.tema}|${n.titulo}|${n.texto}`, vieja.siete?.[i]]));
    t.hoy = {
      ...(home.hoy.titular === homeAntes.titular && vieja.titular ? { titular: vieja.titular } : {}),
      ...(home.hoy.resumen === homeAntes.resumen && vieja.resumen ? { resumen: vieja.resumen } : {}),
      siete: siete.map((n) => viejaSiete.get(`${n.tema}|${n.titulo}|${n.texto}`) ?? {}),
      linea: linea.map((n) => (n._vieja != null && vieja.linea?.[n._vieja] ? vieja.linea[n._vieja] : {})),
      ...(home.hoy.foto && home.hoy.foto.id === actual && vieja.foto ? { foto: vieja.foto } : {}),
    };
  }
  if (cambioTorneos) {
    // Los nombres de torneos no se traducen: se copian tal cual.
    t.ultimo = { ...(t.ultimo ?? {}), torneo: home.ultimo.torneo };
    t.proximos = home.proximos.map((p) => ({ torneo: p.torneo, ...(p.instancia ? { instancia: p.instancia } : {}) }));
  }
}

// ---------- Guardar ----------
anotar(`Modo: ${modo}`);
if (consumo.pedidos) anotar(`Consumo de IA: ${consumo.pedidos} pedidos, ${consumo.entrada} tokens de entrada y ${consumo.salida} de salida${consumo.neuronas ? `; Cloudflare: unas ${Math.round(consumo.neuronas)} de 10.000 neuronas del día` : ''}`);
anotar(`Titular: ${home.hoy.titular}`);
siete.forEach((n, i) => anotar(`  ${i + 1}. ${n.titulo} [${n.tema}, día ${edadDe(n)}${n.vence ? `, vence ${n.vence.slice(0, 16)}` : ''}]`));
if (!prueba) {
  await guardar('data/home.json', home);
  for (const l of IDIOMAS) await guardar(`data/i18n/home.${l}.json`, trads[l]);
  await guardar('imagenes/indice.json', banco);
  await writeFile(join(root, 'cobertura/mensaje.txt'), `Actualización ${ahora.slice(0, 10)} ${ahora.slice(11, 16)} (automática, ${modo}): ${home.hoy.titular}\n`);
} else {
  console.log('\n(--prueba: no se escribió nada)');
  console.log(JSON.stringify({ es: base, ...Object.fromEntries(IDIOMAS.map((l) => [l, trads[l].hoy])) }, null, 1));
}
await resumenFinal();

async function resumenFinal() {
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `## Actualización automática\n\n${log.map((l) => `- ${l.trim()}`).join('\n')}\n`);
}
