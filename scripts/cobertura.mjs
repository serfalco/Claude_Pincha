// Cobertura por RSS: junta lo que publican el club y los medios sobre Estudiantes, sin dependencias.
// Uso: npm run cobertura [-- --horas 72]
// Salida: cobertura/ultimas.json (no se publica) + resumen en consola.
// La actualización automática arranca por acá: el club manda, los medios confirman.
import { writeFile, mkdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// local: medio de La Plata; ahí "Estudiantes" a secas ya es el Pincha.
const gnews = (id, nombre, q, local = false) => ({
  id, nombre, tipo: 'medio', filtrar: true, agregador: true, local,
  url: `https://news.google.com/rss/search?q=${q}+when:3d&hl=es-419&gl=AR&ceid=AR:es-419`,
});

// tipo: 'club' (oficial) | 'medio'. filtrar: true si el feed es general y hay que quedarse con lo del Pincha.
export const FUENTES = [
  // El club usa WordPress: su API trae el texto completo de cada nota (el RSS solo trae título y resumen).
  // Si la API falla, se cae al RSS.
  {
    id: 'club', nombre: 'Estudiantes de La Plata', tipo: 'club', filtrar: false, wp: true,
    url: 'https://estudiantesdelaplata.com/wp-json/wp/v2/posts?per_page=30&_fields=date_gmt,link,title,excerpt,content,categories',
    rss: 'https://estudiantesdelaplata.com/feed/',
  },
  { id: '0221', nombre: '0221', tipo: 'medio', url: 'https://www.0221.com.ar/rss/pages/estudiantes.xml', filtrar: false },
  { id: 'eldia', nombre: 'El Día', tipo: 'medio', url: 'https://www.eldia.com/rss/estudiantes', filtrar: false },
  { id: 'puntocapital', nombre: 'Punto Capital', tipo: 'medio', url: 'https://www.puntocapitalnoticias.com/feed/', filtrar: true },
  { id: 'perfil', nombre: 'Perfil', tipo: 'medio', url: 'https://www.perfil.com/feed/deportes', filtrar: true },
  { id: 'lanacion', nombre: 'La Nación', tipo: 'medio', url: 'https://www.lanacion.com.ar/arc/outboundfeeds/rss/category/deportes/futbol/', filtrar: true },
  { id: 'infobae', nombre: 'Infobae', tipo: 'medio', url: 'https://www.infobae.com/arc/outboundfeeds/rss/category/deportes/', filtrar: true },
  // Google Noticias suma a TyC, ESPN, DSports, Minuto Uno y otros sin RSS útil. El título trae " - Medio" al final.
  // Por sitio: medios que bloquean su RSS (Olé, Clarín: 403; Infocielo, Diario Hoy) y medios cuyo feed general
  // trae pocas notas y deja afuera las del Pincha (Perfil, La Nación, Punto Capital). Los feeds directos van
  // antes en la lista: si una nota aparece en los dos, queda el link original del medio.
  gnews('gnews', 'Google Noticias', '%22Estudiantes+de+La+Plata%22'),
  // El RSS propio de El Día se queda trabado días enteros (noviembre 2026): Google Noticias lo cubre igual.
  gnews('eldia-gn', 'El Día', 'site:eldia.com+Estudiantes', true),
  // Entradas y socios aparte: en la búsqueda general quedan tapadas por las notas del partido, y ahí es donde
  // más cambia el estado (una venta que se agota en minutos).
  gnews('entradas-gn', 'Google Noticias', 'Estudiantes+(entradas+OR+plateas+OR+agotadas+OR+socios)'),
  // Cielosports (deportes de Infocielo): cielosports.com bloquea el acceso automático y redirige a la sección
  // de Infocielo. Se lee esa página directo (no tiene RSS) y, si falla, queda Google Noticias por sitio abajo.
  {
    id: 'infocielo-web', nombre: 'Infocielo', tipo: 'medio', filtrar: true, local: true,
    html: 'https://www.infocielo.com', url: 'https://www.infocielo.com/cielosports/estudiantes',
  },
  gnews('infocielo', 'Infocielo', 'site:infocielo.com+Estudiantes', true),
  gnews('diariohoy', 'Diario Hoy', 'site:diariohoy.net+Estudiantes', true),
  gnews('ole', 'Olé', 'site:ole.com.ar+Estudiantes'),
  gnews('clarin', 'Clarín', 'site:clarin.com+Estudiantes'),
  gnews('perfil-gn', 'Perfil', 'site:perfil.com+Estudiantes'),
  gnews('lanacion-gn', 'La Nación', 'site:lanacion.com.ar+Estudiantes'),
  gnews('puntocapital-gn', 'Punto Capital', 'site:puntocapitalnoticias.com+Estudiantes', true),
  gnews('tyc', 'TyC Sports', 'site:tycsports.com+Estudiantes'),
];

// Google Noticias firma algunos medios con otro nombre: se unifican para contar bien la variedad de fuentes.
const MEDIOS = { 'punto capital noticias': 'Punto Capital', 'la nacion': 'La Nación', 'clarin.com': 'Clarín', 'ole': 'Olé', 'diario el dia': 'El Día', 'diario el dia de la plata': 'El Día', 'eldia.com': 'El Día', 'tycsports.com': 'TyC Sports', 'perfil.com': 'Perfil' };
const medio = (m) => MEDIOS[m.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()] ?? m;

// Medios de reserva: se leen, pero solo se usan si no hay nada más (criterio del dueño, dic 2026).
const RESERVA = /^diario hoy/i;

const SI = /\b(estudiantes de la plata|estudiantes lp|el pincha|los pinchas|pincharratas?|edlp|el le[oó]n)\b/i;
const ESTUDIANTES = /\bestudiantes\b/i;
// Otros "Estudiantes" que no son el nuestro.
const NO = /estudiantes de (r[ií]o cuarto|caseros|buenos aires|m[eé]rida)|estudiantes (universitarios|secundarios|internacionales)|estudiantes de (doctorado|posgrado|grado|medicina|derecho|ingenier[ií]a)|centro de estudiantes/i;
// Notas de medios locales donde "estudiantes" son alumnos (educación, universidades, memoria). Ver CRITERIO.md.
const ALUMNOS = /\b(universidad(es)?|universitari[oa]s?|ucalp|unlp|facultad(es)?|escuelas?|colegios?|alumn[oa]s|docentes|promedios?|becas?|egresad[oa]s|secundari[oa]s?|movilidad acad[eé]mica|dictadura|aulas?|\d+ estudiantes)\b/i;
const PREVIA = /qu[eé] canal|c[oó]mo ver|d[oó]nde ver|a qu[eé] hora|formaciones|datos clave|minuto a minuto|en vivo/i;
const RESULTADO = /\b(venci[oó]|derrot[oó]|gole[oó]|empat[oó]|cay[oó] (ante|con|frente)|perdi[oó] (ante|con|frente)|se consagr[oó])/i;
const SOCIOS = /\b(entradas?|ventanas?|ranking|socios?|abono|venta|populares|plateas|cuota|asamblea)\b/i;

// Algunos feeds (El Día) traen el CDATA escapado o como comentario: se normaliza antes de limpiar.
const limpiar = (s = '') =>
  s.replace(/&lt;!\[CDATA\[([\s\S]*?)\]\]&gt;/g, '$1').replace(/<!--\[CDATA\[([\s\S]*?)\]\]-->/g, '$1')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ')
    .replace(/&(#\d+|#x[\da-f]+|amp|lt|gt|quot|apos|nbsp);/gi, (m, e) =>
      ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' })[e.toLowerCase()] ??
      String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)))
    .replace(/\s+/g, ' ').trim();

const campo = (xml, tag) => xml.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i'))?.[1];

export const parsear = (xml) =>
  [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)].map(([it]) => ({
    titulo: limpiar(campo(it, 'title')),
    // Si <link> no está bien cerrado se usa el guid o la URL que sigue a <link>.
    url: limpiar(campo(it, 'link') ?? campo(it, 'guid') ?? it.match(/<link>\s*(https?:\/\/\S+?)\s*</i)?.[1]),
    fecha: new Date(limpiar(campo(it, 'pubDate') ?? campo(it, 'dc:date') ?? '')),
    resumen: limpiar(campo(it, 'description')).slice(0, 280),
    // Google Noticias indica el sitio del medio: sirve para buscar el link original (WebSearch con ese dominio).
    sitio: it.match(/<source[^>]*url="([^"]+)"/i)?.[1],
  }));

// Categorías del club que son de socios: Venta de Entradas, Socios, Abonos.
const CATEGORIAS_SOCIOS = [53, 230, 57];
const desdeWP = (posts) =>
  posts.map((p) => ({
    titulo: limpiar(p.title?.rendered),
    url: p.link,
    fecha: new Date(`${p.date_gmt}Z`),
    resumen: limpiar(p.excerpt?.rendered).slice(0, 280),
    texto: limpiar(p.content?.rendered).slice(0, 2000),
    socios: (p.categories ?? []).some((c) => CATEGORIAS_SOCIOS.includes(c)) || undefined,
  }));

const esDelPincha = (n, local) => {
  const t = `${n.titulo} ${n.resumen}`;
  if (NO.test(t) && !SI.test(t)) return false;
  // "Estudiantes de La Plata" también son los alumnos de la ciudad: sin nada de fútbol, afuera.
  if (ALUMNOS.test(t) && !/pincha|f[uú]tbol|club|hincha|plantel|partido|refuerzo|ver[oó]n|medina/i.test(t) && !/\bUNO\b/.test(t)) return false;
  if (local && ESTUDIANTES.test(t)) return true;
  return SI.test(t) || (ESTUDIANTES.test(n.titulo) && (/la plata|libertadores|palmeiras/i.test(t) || /\bUNO\b/.test(t)));
};

const clave = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, '').split(' ').filter((w) => w.length > 3).slice(0, 8).join(' ');

const UA = 'Mozilla/5.0 (compatible; ElPinchaHoy/1.0; +https://elpinchahoy.com.ar)';
const bajar = async (url) => {
  const r = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.text();
};

// Sección HTML sin RSS (Infocielo): la portada de la sección no trae fechas, así que se abre cada nota
// y se toman título, fecha y resumen de sus metadatos.
const meta = (html, prop) =>
  html.match(new RegExp(`<meta[^>]+(?:property|name|itemprop)=["']${prop}["'][^>]*content=["']([^"']*)["']`, 'i'))?.[1] ??
  html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name|itemprop)=["']${prop}["']`, 'i'))?.[1];
export const linksSeccion = (html, base, max = 15) => [
  ...new Set([...html.matchAll(/href=["']((?:https?:\/\/(?:www\.)?infocielo\.com)?\/deportes\/[a-z0-9-]{12,})["'#?]/gi)]
    .map(([, u]) => new URL(u, base).href)),
].slice(0, max);
export const notaHTML = (html, url) => ({
  titulo: limpiar(meta(html, 'og:title') ?? campo(html, 'title')).replace(/\s+[|–-]\s+(Infocielo|Cielosports?)$/i, ''),
  url,
  // Solo la fecha de publicación: la de modificación no prueba que la nota sea nueva.
  fecha: fechaPublicacion(html, url) ?? new Date(NaN),
  resumen: limpiar(meta(html, 'og:description') ?? meta(html, 'description')).slice(0, 280),
});

// Fecha de publicación que declara la propia nota (metadatos, JSON-LD, <time>, o /2026/12/19/ en la URL).
export const fechaPublicacion = (html, url = '') => {
  const crudo = meta(html, 'article:published_time') ?? meta(html, 'datePublished') ?? meta(html, 'pubdate') ??
    meta(html, 'publish-date') ?? html.match(/"datePublished"\s*:\s*"([^"]+)"/)?.[1] ??
    html.match(/<time[^>]+itemprop=["']datePublished["'][^>]*datetime=["']([^"']+)["']/i)?.[1] ??
    html.match(/<time[^>]+datetime=["']([^"']+)["'][^>]*itemprop=["']datePublished["']/i)?.[1];
  const d = crudo ? new Date(crudo) : undefined;
  if (d && !Number.isNaN(d.getTime())) return d;
  const m = url.match(/\/(20\d\d)[/-](\d\d)[/-](\d\d)\//);
  return m ? new Date(`${m[1]}-${m[2]}-${m[3]}T12:00:00-03:00`) : undefined;
};

// Texto completo de la nota. La IA escribía a partir del título y 200 caracteres de resumen, y completaba lo que
// faltaba (22/12/2026: dio por hecho un sorteo que era a la tarde). Sin texto, la nota no alcanza para una de las Siete.
export const cuerpoNota = (html) => {
  const deLD = html.match(/"articleBody"\s*:\s*"((?:[^"\\]|\\.)*)"/)?.[1];
  let texto = '';
  if (deLD) { try { texto = limpiar(JSON.parse(`"${deLD.replace(/[\n\r\t]/g, ' ')}"`)); } catch { /* se usa el HTML */ } }
  if (texto.length < 300) {
    const sin = html.replace(/<(script|style|nav|footer|aside|header|form)\b[\s\S]*?<\/\1>/gi, ' ');
    const zona = sin.match(/<article\b[\s\S]*<\/article>/i)?.[0] ?? sin;
    const p = [...zona.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map((m) => limpiar(m[1])).filter((x) => x.length > 40).join(' ');
    if (p.length > texto.length) texto = p;
  }
  return texto.length >= 200 ? texto.slice(0, 4000) : undefined;
};
const traerCuerpos = async (notas) => {
  const faltan = notas.filter((n) => !n.cuerpo && !(n.tipo === 'club' && n.texto)).slice(0, 40);
  for (let i = 0; i < faltan.length; i += 4) {
    if (i) await dormir(500);
    await Promise.all(faltan.slice(i, i + 4).map(async (n) => { try { n.cuerpo = cuerpoNota(await bajar(n.url)); } catch { /* queda sin cuerpo */ } }));
  }
  for (const n of notas) if (n.tipo === 'club' && n.texto) n.cuerpo ??= n.texto;
};

// Google Noticias pone su propia fecha (la de cuando indexó la nota), que puede ser de hoy aunque la nota sea
// de hace meses: el 20/12/2026 entró a las Siete "Avanza el acuerdo con Foster Gillett" (Infocielo), una nota vieja.
// Por eso cada nota de Google se abre en el medio y vale la fecha que pone el medio. Si no se puede comprobar, no se publica.
// El link de Google se decodifica con el mismo pedido que hace news.google.com al abrirlo (batchexecute "garturlreq").
export const linkOriginal = async (url) => {
  const id = url.match(/news\.google\.com\/(?:rss\/)?articles\/([^?/]+)/)?.[1];
  if (!id) return url;
  const html = await bajar(`https://news.google.com/rss/articles/${id}`);
  const sg = html.match(/data-n-a-sg=["']([^"']+)["']/)?.[1];
  const ts = html.match(/data-n-a-ts=["']([^"']+)["']/)?.[1];
  if (!sg || !ts) throw new Error('Google no dio la firma del link');
  const req = [[['Fbv4je', JSON.stringify(['garturlreq', [['X', 'X', ['X', 'X'], null, null, 1, 1, 'US:en', null, 1, null, null, null, null, null, 0, 1], 'X', 'X', 1, [1, 1, 1], 1, 1, null, 0, 0, null, 0], id, Number(ts), sg]), null, 'generic']]];
  const r = await fetch('https://news.google.com/_/DotsSplashUi/data/batchexecute', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded;charset=UTF-8', 'user-agent': UA },
    body: `f.req=${encodeURIComponent(JSON.stringify(req))}`,
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`batchexecute HTTP ${r.status}`);
  const partes = (await r.text()).split('\n\n');
  const original = JSON.parse(JSON.parse(partes[1] ?? partes[0].replace(/^\)\]\}'\n?/, ''))[0][2])[1];
  if (!/^https?:\/\//.test(original ?? '')) throw new Error('Google no devolvió el link original');
  return original;
};

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
// Ante un 429 ("demasiados pedidos") espera y prueba una vez más.
const conReintento = async (fn, espera = 20000) => {
  try { return await fn(); } catch (e) {
    if (!/HTTP 429/.test(e.message)) throw e;
    await dormir(espera);
    return fn();
  }
};

// Marca cada nota con fechaVerificada. Las de feeds propios del medio o del club ya traen la fecha del medio.
// Las de Google Noticias se abren: si la fecha del medio tiene más de `horas`, o no se puede leer, quedan afuera.
// De a pocas y con pausa: Google corta con HTTP 429 si se le pide todo junto (21/12/2026: 22 notas perdidas).
// Un medio que no deja abrir sus notas (HTTP 403) dos veces no se vuelve a pedir en esta corrida: sus notas quedan
// afuera igual, y no gastan los pedidos a Google que necesitan las demás.
export const verificarFechas = async (notas, horas = 72, { lotes = 2, pausa = 1500, espera = 20000 } = {}) => {
  const bloqueos = {};
  const desde = Date.now() - horas * 3600e3;
  const pendientes = notas.filter((n) => n.agregador);
  for (const n of notas) if (!n.agregador) n.fechaVerificada = true;
  for (let i = 0; i < pendientes.length; i += lotes) {
    if (i && pendientes.slice(i, i + lotes).some((n) => !(bloqueos[n.fuente] >= 2))) await dormir(pausa);
    await Promise.all(pendientes.slice(i, i + lotes).map(async (n) => {
      try {
        if (bloqueos[n.fuente] >= 2) throw new Error('el medio no deja abrir sus notas');
        const original = await conReintento(() => linkOriginal(n.url), espera);
        const pagina = await bajar(original);
        const f = fechaPublicacion(pagina, original);
        if (!f) throw new Error('la nota no dice su fecha');
        n.url = original;
        n.cuerpo = cuerpoNota(pagina);
        n.fechaGoogle = n.fecha;
        n.fecha = f.toISOString();
        n.fechaVerificada = f.getTime() >= desde;
        if (!n.fechaVerificada) n.motivo = `el medio la publicó el ${n.fecha.slice(0, 10)}`;
      } catch (e) {
        if (/^HTTP 403$/.test(e.message)) bloqueos[n.fuente] = (bloqueos[n.fuente] ?? 0) + 1;
        n.fechaVerificada = false;
        n.motivo = `fecha sin comprobar (${e.message})`;
      }
    }));
  }
  return notas;
};

const desdeHTML = async (f) => {
  const links = linksSeccion(await bajar(f.url), f.html);
  if (!links.length) throw new Error('la sección no trajo links a notas (¿cambió la página?)');
  const notas = await Promise.all(links.map((u) => bajar(u).then((h) => notaHTML(h, u), () => undefined)));
  return notas.filter(Boolean);
};

const leer = async (f) => {
  try {
    let crudos, aviso;
    if (f.wp) {
      try {
        crudos = desdeWP(JSON.parse(await bajar(f.url)));
      } catch (e) {
        aviso = `API falló (${e.message}), se usó el RSS`;
        crudos = parsear(await bajar(f.rss));
      }
    } else if (f.html) crudos = await desdeHTML(f);
    else crudos = parsear(await (f.agregador ? conReintento(() => bajar(f.url)) : bajar(f.url)));
    let items = crudos.filter((n) => n.titulo && n.url && !Number.isNaN(n.fecha.getTime()));
    if (f.agregador) {
      items = items.map((n) => {
        const m = n.titulo.match(/^(.*) - ([^-]+)$/);
        return m ? { ...n, titulo: m[1].trim(), medio: medio(m[2].trim()) } : n;
      });
      // Lo que el club ya publica en su feed no hace falta repetirlo desde el agregador.
      items = items.filter((n) => !/estudiantes de la plata$/i.test(n.medio ?? ''));
    }
    return { f, aviso, total: crudos.length, items: f.filtrar ? items.filter((n) => esDelPincha(n, f.local)) : items };
  } catch (e) {
    return { f, error: e.message, items: [] };
  }
};

const main = async () => {
  const i = process.argv.indexOf('--horas');
  const horas = i > 0 ? Number(process.argv[i + 1]) : 72;
  const desde = Date.now() - horas * 3600e3;

  // Las búsquedas de Google van de a una y con pausa; el resto, a la vez. Se mantiene el orden de FUENTES.
  const directas = Promise.all(FUENTES.map((f) => (f.agregador ? null : leer(f))));
  const deGoogle = new Map();
  for (const f of FUENTES.filter((x) => x.agregador)) {
    if (deGoogle.size) await dormir(1500);
    deGoogle.set(f, await leer(f));
  }
  const resultados = (await directas).map((r, k) => r ?? deGoogle.get(FUENTES[k]));
  const vistos = new Map();
  for (const { f, items } of resultados) {
    for (const n of items) {
      if (n.fecha.getTime() < desde) continue;
      const k = clave(n.titulo);
      const nota = { ...n, fecha: n.fecha.toISOString(), fuente: n.medio ?? f.nombre, via: n.medio ? f.nombre : undefined, agregador: f.agregador || undefined, tipo: f.tipo, socios: n.socios ?? SOCIOS.test(`${n.titulo} ${n.resumen}`) };
      const prev = vistos.get(k);
      // Si dos fuentes cuentan lo mismo, queda la oficial (o la primera) y se anota la confirmación.
      // Un medio de reserva (Diario Hoy) nunca le gana a otro: si lo cuenta otro, queda el otro.
      if (prev && RESERVA.test(prev.fuente) && !RESERVA.test(nota.fuente)) {
        vistos.set(k, { ...nota, confirman: [...new Set([...(prev.confirman ?? []), prev.fuente])] });
      } else if (prev) prev.confirman = [...new Set([...(prev.confirman ?? []), nota.fuente])];
      else vistos.set(k, nota);
    }
  }
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  // Previas ("qué canal", "cómo ver", "datos clave") de partidos que no están en proximos: son viejas o recicladas.
  const home = await readFile(join(root, 'data/home.json'), 'utf8').then((t) => JSON.parse(t), () => null);
  const proximos = home && (home.proximos ?? []);
  const norm = (t = '') => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ');
  const rivales = (proximos ?? []).map((p) => norm(p.rival).trim()).filter(Boolean);
  const previaVieja = (n) => proximos && PREVIA.test(n.titulo) && !rivales.some((r) => norm(n.titulo).includes(r));
  // Crónicas de un resultado que no es el último partido, cuando el último fue hace más de 72 h: notas recicladas.
  const ultimo = home?.ultimo;
  const ultimoViejo = ultimo && Date.now() - Date.parse(ultimo.fecha) > 72 * 3600e3;
  const cronicaVieja = (n) => ultimoViejo && RESULTADO.test(n.titulo) && !norm(n.titulo).includes(norm(ultimo.rival).trim());
  const viejas = (n) => previaVieja(n) || cronicaVieja(n);
  const descartadas = [...vistos.values()].filter(viejas);
  if (descartadas.length) console.log(`Previas o crónicas de partidos que no son el último ni el próximo (descartadas): ${descartadas.map((n) => `“${n.titulo}”`).join(' · ')}`);
  const juntas = [...vistos.values()].filter((n) => !viejas(n));
  // Regla del dueño (20/12/2026): si no está comprobado que la nota tiene menos de 72 h, no se publica.
  await verificarFechas(juntas, horas);
  const sinComprobar = juntas.filter((n) => !n.fechaVerificada);
  if (sinComprobar.length) console.log(`Notas de Google Noticias descartadas por fecha (${sinComprobar.length}):\n${sinComprobar.map((n) => `  · “${n.titulo}” — ${n.fuente}: ${n.motivo}`).join('\n')}\n`);
  const notas = juntas.filter((n) => n.fechaVerificada).sort((a, b) => b.fecha.localeCompare(a.fecha));

  await traerCuerpos(notas);
  console.log(`Notas con el texto completo: ${notas.filter((n) => n.cuerpo).length} de ${notas.length}`);

  const out = join(root, 'cobertura', 'ultimas.json');
  await mkdir(dirname(out), { recursive: true });
  const estado = resultados.map(({ f, items, error, aviso, total }) => ({
    fuente: f.agregador && f.id !== 'gnews' ? `${f.nombre} (Google)` : f.nombre,
    ok: !error, notas: items.length, error, aviso, total,
    dedicado: !f.filtrar,
    ultima: items.reduce((m, n) => (n.fecha > m ? n.fecha : m), new Date(0)).toISOString(),
  }));
  await writeFile(out, JSON.stringify({ generado: new Date().toISOString(), horas, estado, notas }, null, 2));

  for (const e of estado) console.log(`${e.ok ? '✓' : '✗'} ${e.fuente.padEnd(24)} ${e.ok ? `${e.notas} notas` : e.error}`);
  console.log(`\n${notas.length} notas en las últimas ${horas} h (${notas.filter((n) => n.tipo === 'club').length} del club, ${notas.filter((n) => n.socios).length} de socios/entradas) → cobertura/ultimas.json\n`);
  const porFuente = Object.entries(notas.reduce((a, n) => ({ ...a, [n.fuente]: (a[n.fuente] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]);
  console.log(`Fuentes distintas: ${porFuente.length} → ${porFuente.slice(0, 12).map(([f, c]) => `${f} ${c}`).join(' · ')}\n`);
  // Salud: no hay historial entre corridas (cada una arranca de cero), así que se mira lo que se ve hoy.
  const horasDesde = (iso) => Math.round((Date.now() - new Date(iso)) / 3600e3);
  const alertas = estado.flatMap((e) => [
    ...(e.error ? [`✗ ${e.fuente}: ${e.error}`] : []),
    ...(e.aviso ? [`⚠ ${e.fuente}: ${e.aviso}`] : []),
    ...(e.ok && !e.total ? [`⚠ ${e.fuente}: el feed respondió vacío (¿cambió la URL?)`] : []),
    // Los feeds propios del Pincha (club, 0221, El Día) publican todos los días: 36 h sin nada es raro.
    ...(e.ok && e.total && e.dedicado && horasDesde(e.ultima) > 36 ? [`⚠ ${e.fuente}: última nota hace ${horasDesde(e.ultima)} h (¿feed trabado?)`] : []),
  ]);
  console.log(alertas.length ? `Salud de las fuentes:\n${alertas.map((a) => `  ${a}`).join('\n')}\n` : 'Salud de las fuentes: ✓ todas responden y los feeds propios están al día\n');

  await revisarVigencia(root, notas);

  for (const n of notas.slice(0, 15)) console.log(`${n.fecha.slice(5, 16).replace('T', ' ')}Z  ${n.tipo === 'club' ? '[CLUB]' : '      '}${n.socios ? '[SOCIOS]' : ''} ${n.titulo} — ${n.fuente}`);
};

// Revisar vigencia: cruza lo que hoy dice el sitio (las Siete y data/plantel.json) con las notas que
// cuentan un cambio de estado (se agotó, expulsado, suspendido, alta, lesión). No decide nada: avisa qué releer.
export const CAMBIO = /agotad|se agot|volaron|sin stock|sold out|esgotad|cerr[oó] la venta|suspendid|sancion|expulsad|expuls[oó]|tarjeta roja|\broja\b|se pierde|no podr[aá] (jugar|estar)|desgarr|lesi[oó]n|operad|alta m[eé]dica|recibi[oó] el alta|descartad|baja|reprogram|cambi[oó] (el )?horario|postergad|suspendi[oó]/i;
const VACIAS = new Set('estudiantes pincha final palmeiras copa libertadores para sobre desde hasta contra entre tiene puede luego todos todas porque donde cuando antes despues ademas segun clientes pierna'.split(' '));
const TEMAS = ['plateas', 'platea', 'entradas', 'entrada', 'venta', 'ventana', 'populares', 'socios', 'abono', 'pasajes', 'micros'];
const sinTildes = (x) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const palabras = (x) => new Set(sinTildes(x).match(/[a-z]{5,}/g)?.filter((w) => !VACIAS.has(w)) ?? []);
const revisarVigencia = async (root, notas) => {
  const leer = (rel) => readFile(join(root, rel), 'utf8').then(JSON.parse, () => undefined);
  const [home, plantel] = await Promise.all([leer('data/home.json'), leer('data/plantel.json')]);
  const cambios = notas.filter((n) => CAMBIO.test(`${n.titulo} ${n.resumen ?? ''}`));
  const avisos = [];
  for (const [i, s] of (home?.hoy?.siete ?? []).entries()) {
    const claves = palabras(`${s.titulo} ${s.texto}`);
    // Pesan doble los nombres propios de la noticia y las palabras de entradas: con una sola alcanza.
    const fuertes = new Set([...(`${s.titulo} ${s.texto}`.match(/\b[A-ZÁÉÍÓÚÑ][a-záéíóúñ]{4,}/g) ?? []).map(sinTildes), ...TEMAS]);
    for (const n of cambios) {
      const comunes = [...palabras(`${n.titulo} ${n.resumen ?? ''}`)].filter((w) => claves.has(w));
      const peso = comunes.reduce((a, w) => a + (fuertes.has(w) ? 2 : 1), 0);
      if (peso >= 2 && new Date(n.fecha) > new Date(home.actualizado) - 36 * 3600e3)
        avisos.push(`Siete n.º ${i + 1} "${s.titulo}" ↔ ${n.fecha.slice(5, 16).replace('T', ' ')}Z ${n.titulo} — ${n.fuente} (${comunes.slice(0, 4).join(', ')})`);
    }
  }
  for (const b of plantel?.bajas ?? []) {
    const nombres = (b.alias ?? [b.jugador]).map(sinTildes);
    for (const n of notas) {
      const t = sinTildes(`${n.titulo} ${n.resumen ?? ''}`);
      if (nombres.some((x) => t.includes(x))) avisos.push(`plantel: ${b.jugador} (${b.estado}) ↔ ${n.titulo} — ${n.fuente}`);
    }
  }
  const bajasNuevas = cambios.filter((n) => /suspendid|sancion|expuls|roja|se pierde|no podr[aá]/i.test(n.titulo));
  console.log(`Revisar vigencia (abrir la nota y confirmar antes de publicar):${avisos.length ? '' : ' nada que cruce con lo publicado'}`);
  [...new Set(avisos)].slice(0, 20).forEach((a) => console.log(`  ⚠ ${a}`));
  if (bajasNuevas.length) {
    console.log('Bajas o sanciones mencionadas en las notas (¿están en data/plantel.json?):');
    bajasNuevas.slice(0, 10).forEach((n) => console.log(`  · ${n.titulo} — ${n.fuente}`));
  }
  console.log(`En data/plantel.json: ${(plantel?.bajas ?? []).map((b) => `${b.jugador} (${b.equipo}, ${b.estado})`).join(' · ') || 'vacío'}\n`);
};

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
