// Las Siete salen de GOL GOL GOL (decisión del dueño, 23/12/2026): Estudiantes se escribe una sola vez, allá,
// con sus propios controles. Acá se eligen y se acortan sin IA. Si GOL no responde o no alcanza, sigue el proceso de siempre.
export const URL_GOL = 'https://golgolgol.com.ar/api/headlines?club=estudiantes-la-plata';
export const MIN_GOL = 5; // con menos notas propias de GOL no se arma la edición con él
const MAX_HORAS = 72;
const MAX_TEXTO = 280;

// Corta en oraciones sin partir iniciales ("A. Medina") ni abreviaturas.
const oraciones = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
  .split(/(?<=[a-záéíóúñü0-9)»"”]{2}[.!?]["”»]?)\s+(?=[¿¡"“«]?\p{Lu})/u).filter(Boolean);

// Una o dos frases enteras. Nunca corta una por la mitad: si la primera ya es larga, va sola.
export const resumir = (cuerpo) => {
  const [a, b] = oraciones(cuerpo);
  if (!a) return '';
  return b && `${a} ${b}`.length <= MAX_TEXTO ? `${a} ${b}` : a;
};

export const candidatasDeGOL = (items, ahora = Date.now()) => (Array.isArray(items) ? items : [])
  .filter((i) => i?.title && Number.isFinite(Date.parse(i.at)) && ahora - Date.parse(i.at) <= MAX_HORAS * 3600e3)
  .map((i) => ({ titulo: i.title.trim(), texto: resumir(i.body || i.sub), fecha: i.at }))
  .filter((n) => n.texto)
  .sort((x, y) => Date.parse(y.fecha) - Date.parse(x.fecha));

export const leerGOL = async (pedir = fetch) => {
  const r = await pedir(URL_GOL, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`GOL respondió ${r.status}`);
  return candidatasDeGOL((await r.json()).items);
};
