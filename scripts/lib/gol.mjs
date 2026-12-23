// Las Siete salen de GOL GOL GOL (decisión del dueño, 23/12/2026): allá se lee, se junta y se redacta una sola vez,
// con sus controles. Acá solo se eligen 7 y se traducen. Para el sitio de otro club alcanza con cambiar CLUB.
// Si GOL no responde, está frenado o no alcanza, la edición se escribe acá, como siempre.
export const CLUB = 'estudiantes-la-plata';
export const URL_GOL = `https://golgolgol.com.ar/api/edicion?club=${CLUB}`;
export const MIN_GOL = 5; // con menos notas propias de GOL no se arma la edición con él
const MAX_FRENADO = 12 * 3600e3;

export const leerGOL = async (pedir = fetch, ahora = Date.now()) => {
  const r = await pedir(URL_GOL, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`respondió ${r.status}`);
  const d = await r.json();
  if (d.club !== CLUB || !Array.isArray(d.notas)) throw new Error('respuesta inesperada');
  if (!(ahora - Date.parse(d.revisado) <= MAX_FRENADO)) throw new Error(`no revisa noticias desde ${d.revisado}`);
  // El id no cambia aunque GOL reescriba el título: con él se cuentan los días que lleva cada noticia.
  return d.notas.filter((n) => n?.id && n.titulo && n.corto).map((n) => ({ tema: n.id, titulo: n.titulo, texto: n.corto }));
};
