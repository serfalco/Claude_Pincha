// Reglas de calidad de la edición (las usa scripts/auto.mjs). Funciones puras: se prueban con `npm test`.
const sinTildes = (s = '') => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// ---------- Repetidas ----------
// Como máximo 2 de las Siete siguen de ayer sin un hecho nuevo. Con pocas novedades entran más: siempre son 7.
export const MAX_REPETIDAS = 2;

const COMUNES = new Set('estudiantes pincha club plata para sobre desde hasta contra entre tiene puede luego todos porque donde cuando antes despues ademas segun esta este como tras jugador contrato'.split(' '));
const claves = (s) => new Set((sinTildes(s).match(/[a-z0-9]{4,}/g) ?? []).filter((w) => !COMUNES.has(w)));

// La misma historia con otro "tema" (la IA a veces le cambia el nombre): comparten casi todas las palabras.
export const mismaHistoria = (a, b) => {
  const x = claves(`${a.titulo} ${a.texto}`), y = claves(`${b.titulo} ${b.texto}`);
  const comunes = [...x].filter((w) => y.has(w)).length;
  return comunes >= 4 && comunes / Math.min(x.size, y.size) >= 0.6;
};

// Una "novedad" vale si el título la cuenta. Con el título de siempre, para el lector es la misma noticia.
export const novedadEnTitulo = (n) => {
  const t = claves(n.titulo);
  return [...claves(n.novedad ?? '')].some((w) => t.has(w));
};

// Reparte las candidatas (ya ordenadas por importancia) en los 7 puestos. Cada una: { n, desde, repetida, relleno }.
// `desde` = primer puesto permitido (0 a 6). En cada puesto va la más importante que se pueda; las repetidas que
// pasan el máximo, y después el relleno, solo entran si no queda otra cosa.
export const ubicar = (cands, { puestos = 7, max = MAX_REPETIDAS } = {}) => {
  const quedan = [...cands];
  const siete = [];
  let repetidas = 0;
  for (let k = 0; k < puestos; k++) {
    const aptas = quedan.filter((c) => c.desde <= k);
    const c = aptas.find((x) => !x.relleno && (!x.repetida || repetidas < max)) ?? aptas.find((x) => !x.relleno) ?? aptas[0];
    if (!c) { siete.push(null); continue; }
    if (c.repetida) repetidas++;
    quedan.splice(quedan.indexOf(c), 1);
    siete.push(c.n);
  }
  return { siete, afuera: quedan, repetidas };
};

// ---------- Datos sin respaldo ----------
// Nombres propios y cifras de un texto que no están en su evidencia (las notas de donde salió).
// La primera palabra de cada frase no cuenta: va en mayúscula aunque no sea un nombre.
export const sinRespaldo = (texto, evidencia) => {
  const ev = sinTildes(evidencia);
  const enEv = new Set(ev.match(/[a-z0-9]+/g) ?? []);
  // "19:30" y "19.30" son la misma hora: valen el número entero (1930, 6.500) y sus partes.
  const cifrasEv = new Set((ev.match(/\d[\d.,:]*/g) ?? []).flatMap((x) => [x.replace(/\D/g, ''), ...x.split(/\D+/)]));
  const nombres = [...texto.matchAll(/(^|[.!?:;]\s+|["“”«(¡¿]\s*)?([A-ZÁÉÍÓÚÑÜ][\p{L}]{2,})/gu)]
    .filter((m) => m.index > 0 && m[1] === undefined && !enEv.has(sinTildes(m[2]))).map((m) => m[2]);
  const cifras = (texto.match(/\d[\d.,]*/g) ?? []).map((x) => x.replace(/[.,]+$/, '')).filter((x) => !cifrasEv.has(x.replace(/\D/g, '')));
  return { nombres: [...new Set(nombres)], cifras: [...new Set(cifras)] };
};

// ---------- Control final: lo que no coincide con la nota no sale ----------
// El 22/12/2026 salió que un sorteo de la tarde "se realizó hoy". Estos controles no dependen de la IA.
const SUFIJO = /(ió|ó|aron|ieron|ad[oa]s?|id[oa]s?)$/u;
const IRREGULARES = new Set('fue fueron hizo hicieron dijo dijeron tuvo tuvieron puso pusieron quiso trajo pudo'.split(' '));
const palabras = (s) => s.toLowerCase().match(/\p{L}+/gu) ?? [];
// Verbos en pasado del texto que la nota no tiene en pasado (ni como participio: "fue confirmado").
export const pasadosSinRespaldo = (texto, evidencia) => {
  const ev = new Set(palabras(evidencia));
  const raices = new Set([...ev].filter((w) => SUFIJO.test(w)).map((w) => w.replace(SUFIJO, '')));
  return [...new Set(palabras(texto).filter((w) => {
    if (ev.has(w)) return false;
    if (IRREGULARES.has(w)) return true;
    return /\p{L}{2,}(ó|aron|ieron)$/u.test(w) && !raices.has(w.replace(SUFIJO, ''));
  }))];
};
// Parte del texto que habla de lo mismo que la nota (0 a 1). Detecta el resumen de una nota puesto en otra.
export const parecido = (texto, evidencia) => {
  const raiz = (s) => new Set([...claves(s)].map((w) => w.slice(0, 5)));
  const t = raiz(texto), ev = raiz(evidencia);
  return t.size ? [...t].filter((w) => ev.has(w)).length / t.size : 1;
};
// Nombres que no hace falta que estén en la nota: el club, la ciudad y los meses.
const PROPIOS = 'Estudiantes La Plata Pincha Pincharrata UNO enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre';
// Lista de motivos por los que un texto no puede salir; vacía si está todo respaldado.
export const problemas = (texto, evidencia) => {
  const { nombres } = sinRespaldo(texto, `${evidencia} ${PROPIOS}`);
  const { cifras } = sinRespaldo(texto, evidencia);
  const pasados = pasadosSinRespaldo(texto, evidencia);
  const limites = limitesCambiados(texto, evidencia);
  return [
    ...(nombres.length ? [`nombres que no están en la nota: ${nombres.join(', ')}`] : []),
    ...(cifras.length ? [`cifras que no están en la nota: ${cifras.join(', ')}`] : []),
    ...(pasados.length ? [`da por hecho algo que la nota no cuenta en pasado: ${pasados.join(', ')}`] : []),
    ...(limites.length ? [`fecha cambiada: ${limites.join(', ')}`] : []),
    ...(parecido(texto, evidencia) < 0.5 ? ['habla de otra cosa que la nota'] : []),
  ];
};
// Previas que ya vencieron: el 23/12/2026 salió "Se sortea la Copa" porque una nota del día anterior al sorteo seguía
// entre las fuentes. Si el título anuncia algo para "hoy", "mañana" o "se sortea" y no es de hoy, no sirve más.
const ANUNCIA = /(?<!\p{L})(se (sortea|sortean|juega|juegan|disputa|disputan)|hoy|mañana|en vivo|en directo|minuto a minuto)(?!\p{L})/iu;
const YA_PASO = /\p{L}{2,}(ó|aron|ieron)(?!\p{L})/u;
export const previaVencida = ({ titulo, fecha }, hoy) => {
  const t = titulo.replace(/diario hoy/gi, '');
  return fecha.slice(0, 10) < hoy && ANUNCIA.test(t) && !YA_PASO.test(t);
};
// Una corrección de redacción no puede cambiar el tiempo del hecho: "Se sorteó…" → "Se sortea…" (23/12/2026).
export const cambiaTiempo = (viejo, nuevo) => {
  const pasados = (s) => palabras(s).filter((w) => /\p{L}{3,}(ó|aron|ieron)$/u.test(w));
  const raiz = (w) => sinTildes(w.replace(/(ó|aron|ieron)$/u, ''));
  // "renueva" y "renovó" son el mismo verbo: se compara también sin el diptongo.
  const despues = new Set(palabras(nuevo).flatMap((w) => [w, w.replace('ue', 'o'), w.replace('ie', 'e')]));
  return pasados(viejo).some((w) => !despues.has(w) && [...despues].some((x) => !SUFIJO.test(x) && new RegExp(`^${raiz(w)}(a|e|an|en|ará|erá|irá|arán|erán|irán)$`, 'u').test(x)));
};
// La IA a veces cita el número de otra nota (23/12/2026: perdió el cruce con Arsenal, que sí estaba en las notas).
// Si lo que citó no respalda la noticia, se busca la que sí: la más parecida que no deje ningún problema.
export const buscarRespaldo = (texto, evidencias) => evidencias
  .map((ev, i) => ({ i, p: parecido(texto, ev) })).filter(({ i, p }) => p >= 0.6 && !problemas(texto, evidencias[i]).length)
  .sort((a, b) => b.p - a.p)[0]?.i ?? -1;
// "El Día informó que Boca ofertó" → "Boca ofertó": el sitio ya muestra el medio al lado.
export const sinMedio = (texto, medio) => {
  const r = texto.replace(new RegExp(`^(el diario |la radio )?${medio.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\p{L}+ que `, 'iu'), '');
  return r === texto ? texto : r[0].toUpperCase() + r.slice(1);
};
// La cita que da el verificador tiene que estar, palabra por palabra, en la nota.
export const citaReal = (cita, evidencia) => {
  const norm = (s) => sinTildes(s).replace(/[^a-z0-9]+/g, ' ').trim();
  const ev = norm(evidencia);
  // La IA a veces corta la cita con "…" o le cambia una palabra: tiene que coincidir casi toda, de a 4 palabras seguidas.
  const tramos = String(cita ?? '').split(/…|\.\.\.|\[|\]/).map((x) => norm(x).split(' ')).filter((x) => x.length >= 4)
    .flatMap((w) => w.slice(3).map((_, i) => w.slice(i, i + 4).join(' ')));
  return tramos.length > 0 && tramos.filter((x) => ev.includes(x)).length / tramos.length >= 0.7;
};
// Límites de fecha cambiados: "entrena hasta el 28" cuando la nota dice que vuelve el 28 (22/12/2026).
export const limitesCambiados = (texto, evidencia) => {
  const ev = sinTildes(evidencia);
  return [...sinTildes(texto).matchAll(/\b(hasta|desde|antes|despues|a partir)\b (?:de |del |el |las )*(\d+)/g)]
    .filter(([, limite, n]) => !new RegExp(`\\b${limite}\\b[^.\\d]{0,20}\\b${n}\\b`).test(ev)).map(([x]) => x);
};
// Lo de ayer puede quedar viejo: si después salió una nota que nombra a los mismos, no se usa para completar.
export const superada = (vieja, notasNuevas) => {
  const comunes = new Set(palabras(PROPIOS));
  const nombres = [...new Set((vieja.titulo.match(/[A-ZÁÉÍÓÚÑ]\p{L}{2,}(?= [A-ZÁÉÍÓÚÑ])|(?<=\S )[A-ZÁÉÍÓÚÑ]\p{L}{2,}/gu) ?? []).map((w) => w.toLowerCase()))].filter((w) => !comunes.has(w));
  return nombres.length > 0 && notasNuevas.some((n) => {
    const t = new Set(palabras(n.titulo));
    return nombres.filter((w) => t.has(w)).length >= Math.min(2, nombres.length);
  });
};
// Una noticia de ayer que dice "hoy" o "mañana" ya no es cierta.
export const VENCE_SOLA = /\b(hoy|mañana|esta (mañana|tarde|noche)|en las próximas horas)(?![\p{L}])/iu;

// ---------- Traducciones ----------
// Errores que la IA ya cometió: se corrigen siempre, sin depender de que ella los vea.
const GLOSARIO = {
  en: [
    [/\b(?:white|blue)[-\u2010\u2011 ]and[-\u2010\u2011 ](?:white|blue)\b/gi, 'red-and-white', /azul/i],
    [/\balbirroj[oa]s?\b/gi, 'red-and-white'],
    [/\bInter de Mil[áa]n\b/g, 'Inter Milan'],
  ],
  pt: [
    [/\bmidfielders\b/gi, 'meio-campistas'], [/\bmidfielder\b/gi, 'meio-campista'],
    [/\b(?:full-back|right-back|left-back)\b/gi, 'lateral'], [/\bdefender\b/g, 'defensor'],
    [/\balbirroj(o|a)(s?)\b/gi, 'alvirrubr$1$2'],
    [/\bInter de Mil[áa]n\b/g, 'Inter de Milão'],
    // "El pase" de un jugador es "o passe"; "passagem" es otra cosa.
    [/\b(a|da|na) passagem d([eo])\b/g, (_, art, d) => `${{ a: 'o', da: 'do', na: 'no' }[art]} passe d${d}`],
  ],
};
// `es` es el texto original: una regla con excepción no se aplica si el original la justifica.
export const aplicarGlosario = (idioma, texto, es = '') =>
  (GLOSARIO[idioma] ?? []).reduce((s, [de, a, salvo]) => (salvo?.test(es) ? s : s.replace(de, a)), texto);
