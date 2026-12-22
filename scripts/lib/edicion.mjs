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
  const cifrasEv = new Set((ev.match(/\d[\d.,]*/g) ?? []).map((x) => x.replace(/\D/g, '')));
  const nombres = [...texto.matchAll(/(^|[.!?:;]\s+|["“”«(¡¿]\s*)?([A-ZÁÉÍÓÚÑÜ][\p{L}]{2,})/gu)]
    .filter((m) => m[1] === undefined && !enEv.has(sinTildes(m[2]))).map((m) => m[2]);
  const cifras = (texto.match(/\d[\d.,]*/g) ?? []).map((x) => x.replace(/[.,]+$/, '')).filter((x) => !cifrasEv.has(x.replace(/\D/g, '')));
  return { nombres: [...new Set(nombres)], cifras: [...new Set(cifras)] };
};

// Verbos que un corrector pasó a pasado cuando la nota no lo da por hecho ("se sortea" → "sortearon", 22/12/2026).
export const pasadosNuevos = (nuevo, evidencia) => {
  const pal = (s) => s.toLowerCase().match(/\p{L}+/gu) ?? [];
  const ev = [...new Set(pal(evidencia))];
  return pal(nuevo).filter((w) => {
    const raiz = w.match(/^(\p{L}{4,}?)(?:ó|aron|ieron)$/u)?.[1];
    return raiz && !ev.includes(w) && ev.some((e) => e.startsWith(raiz) && !/(ó|aron|ieron)$/.test(e));
  });
};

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
