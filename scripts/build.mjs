// Build estático sin dependencias: datos JSON + plantillas JS → HTML final en /dist, en cada idioma.
// Resultado: HTML completo desde el servidor (ideal para SEO), CSS inline y cero JavaScript en el navegador.
import { readFile, writeFile, mkdir, cp, rm, access, readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import site from '../site.config.mjs';
import { layout } from '../src/layout.mjs';
import { toString } from '../src/lib/html.mjs';
import { validarHome, validarHistorial, validarVerificacion } from '../src/lib/validar.mjs';
import { combinar, pendientes } from '../src/lib/traducir.mjs';
import home from '../src/pages/home.mjs';
import dia from '../src/pages/dia.mjs';
import dias from '../src/pages/dias.mjs';
import mundo from '../src/pages/mundo.mjs';
import notipinchas from '../src/pages/notipinchas.mjs';
import partido from '../src/pages/partido.mjs';
import nosotros from '../src/pages/nosotros.mjs';
import { llmsTxt } from '../src/pages/llms.mjs';
import { slugPartido } from '../src/lib/partido.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const existe = (p) => access(p).then(() => true, () => false);
const leerJSON = async (rel) => JSON.parse(await readFile(join(root, rel), 'utf8'));
const minCSS = (css) =>
  css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').replace(/\s*([{}:;,>])\s*/g, '$1').replace(/;}/g, '}').trim();

const [idiomaBase] = site.idiomas;
const textos = Object.fromEntries(
  await Promise.all(site.idiomas.map(async (l) => [l, (await import(`../src/i18n/${l}.mjs`)).default]))
);
// Ruta de una página en un idioma: "" → "/", "dia/2026-11-07" → "/en/dia/2026-11-07/".
const ruta = (lang, slug = '') => `/${lang === idiomaBase ? '' : `${lang}/`}${slug ? `${slug}/` : ''}`;
const abs = (path) => new URL(path, site.url).href;

// Banco de imágenes: solo llegan al sitio (/img/) las versiones web que genera scripts/imagenes.py
// para las fotos con "usos" en imagenes/indice.json. Los originales quedan en el repo.
// Que cada foto usada exista y tenga alt lo valida src/components/foto.mjs al armar la página.
const publicarImagenes = async () => {
  const web = join(root, 'imagenes/web');
  if (await existe(web)) await cp(web, join(dist, 'img'), { recursive: true, filter: (f) => !/(^|\/)\.[^/]+$|(og|placa)\/indice\.json$/.test(f) });
};

// Imagen para compartir de un día (la genera scripts/imagenes.py). ?v= cambia si cambió la foto: WhatsApp no la cachea vieja.
const ogRegistro = await readFile(join(root, 'imagenes/web/og/indice.json'), 'utf8').then(JSON.parse, () => ({}));
const ogDe = (fecha) => {
  const clave = ogRegistro[fecha];
  if (!clave) return undefined;
  let h = 0;
  for (const c of clave) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `/img/og/${fecha}.jpg?v=${h.toString(36)}`;
};

// Placa vertical de las 7 (1080×1920, para estados de WhatsApp e historias). La genera scripts/imagenes.py.

const build = async () => {
  await rm(dist, { recursive: true, force: true });
  await mkdir(dist, { recursive: true });
  await cp(join(root, 'public'), dist, { recursive: true });
  await publicarImagenes();

  const css = minCSS(await readFile(join(root, 'src/styles.css'), 'utf8'));
  const sitemap = [];
  const avisos = [];

  // Genera una página en todos los idiomas. render(ctx, lang) → { title, description, jsonLd, body }
  // indexar: false → la página se publica con noindex y no entra al sitemap (p. ej. un día todavía sin hechos).
  const pagina = async (slug, lastmod, render, { indexar = true } = {}) => {
    const alternates = site.idiomas.map((lang) => ({
      lang, path: ruta(lang, slug), abs: abs(ruta(lang, slug)), nombre: textos[lang].nombreIdioma, etiqueta: textos[lang].etiqueta, ogLocale: textos[lang].ogLocale,
    }));
    for (const lang of site.idiomas) {
      const alts = alternates.map((a) => ({ ...a, actual: a.lang === lang, href: a.path }));
      const actual = alts.find((a) => a.actual);
      const ctx = { site, t: textos[lang], alternates: alts, home: ruta(lang), ruta: (s) => ruta(lang, s), campania: porIdioma[lang].club?.campania, mundo: mundoPorIdioma[lang] };
      const p = await render(ctx, lang);
      const out = join(dist, actual.path, 'index.html');
      await mkdir(dirname(out), { recursive: true });
      await writeFile(out, toString(layout({ site, t: textos[lang], css, url: actual.abs, alternates: alts, indexar, ...p })));
      if (indexar) sitemap.push({ loc: actual.abs, lastmod, alternates });
    }
  };

  // Datos base + traducción de cada idioma (si falta algo, queda en español y se avisa).
  const traducidos = async (nombre, validar = (d) => d) => {
    const base = validar(await leerJSON(`data/${nombre}.json`));
    const out = { [idiomaBase]: base };
    for (const lang of site.idiomas.slice(1)) {
      const archivo = `data/i18n/${nombre}.${lang}.json`;
      const trad = (await existe(join(root, archivo))) ? await leerJSON(archivo) : undefined;
      pendientes(base, trad).forEach((p) => avisos.push(`${lang}: sin traducir ${nombre}.${p} (se muestra en español)`));
      out[lang] = validar(combinar(base, trad));
    }
    return out;
  };

  // Sección global (se lee antes: la portada usa los nombres de las filiales para el globo)
  const mundoPorIdioma = await traducidos('mundo');

  // Home
  const porIdioma = await traducidos('home', validarHome);
  const base = porIdioma[idiomaBase];
  const plantel = (await existe(join(root, 'data/plantel.json'))) ? await leerJSON('data/plantel.json') : undefined;
  validarVerificacion(base, plantel);
  if (plantel && (Date.parse(base.actualizado) - Date.parse(plantel.actualizado)) / 36e5 > 72)
    avisos.push(`data/plantel.json no se revisa desde ${plantel.actualizado.slice(0, 10)}: chequear suspendidos y lesionados`);

  // Historial día por día
  const dirDias = join(root, 'data/dias');
  const archivos = (await existe(dirDias)) ? (await readdir(dirDias)).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().reverse() : [];
  const listaDias = await Promise.all(archivos.map((f) => leerJSON(`data/dias/${f}`)));
  // Un día tiene contenido si trae las 7 noticias o notas de los medios: se indexa y entra al sitemap.
  // (Antes solo contaba "linea": los días con 7 noticias y sin notas salían con noindex.)
  const conContenido = (d) => d.linea.length > 0 || (d.siete?.length ?? 0) > 0;
  const hayHistorial = listaDias.some(conContenido);
  validarHistorial(base, listaDias);

  await pagina('', base.actualizado.slice(0, 10), (ctx, lang) => ({
    ...home({ ...ctx, enlaceDia: hayHistorial ? ctx.ruta('dias') : undefined }, porIdioma[lang]),
    og: ogDe(base.actualizado.slice(0, 10)),
    ogAlt: porIdioma[lang].hoy.foto?.alt,
  }));

  // El archivo de un día guarda las notas fechadas ese día: a las 7 de la mañana es una sola (21/12/2026).
  // Mientras es la edición vigente, su página muestra las mismas notas que la portada (el post de X enlaza ahí).
  const medios = base.hoy.linea?.map((n, i) => ({ ...n, texto: Object.fromEntries(site.idiomas.map((l) => [l, porIdioma[l].hoy.linea[i].texto])) }));
  for (const [i, d] of listaDias.entries()) {
    await pagina(`dia/${d.fecha}`, d.fecha, (ctx) =>
      dia({ ...ctx, og: ogDe(d.fecha), medios: d.fecha === base.actualizado.slice(0, 10) ? medios : undefined }, d, {
        anterior: listaDias[i + 1] && ctx.ruta(`dia/${listaDias[i + 1].fecha}`),
        siguiente: listaDias[i - 1] && ctx.ruta(`dia/${listaDias[i - 1].fecha}`),
        todos: ctx.ruta('dias'),
      }),
      { indexar: conContenido(d) }
    );
  }
  // Partidos: los próximos, el último y los que quedaron en el historial. Una URL fija por partido.
  const conocidos = new Map();
  for (const d of [...listaDias].reverse()) if (d.ultimo) conocidos.set(slugPartido(d.ultimo), { base: d.ultimo, dia: d.fecha });
  if (base.ultimo) conocidos.set(slugPartido(base.ultimo), { ...conocidos.get(slugPartido(base.ultimo)), base: base.ultimo, clave: 'ultimo' });
  base.proximos.forEach((p, i) => conocidos.set(slugPartido(p), { base: p, clave: 'proximos', i }));
  const conFecha = new Set(listaDias.filter(conContenido).map((d) => d.fecha));
  for (const [slug, m] of conocidos) {
    const fechaPartido = m.base.fecha.slice(0, 10);
    await pagina(slug, m.clave === 'proximos' ? base.actualizado.slice(0, 10) : fechaPartido, (ctx, lang) => {
      const data = porIdioma[lang];
      const p = m.clave === 'proximos' ? data.proximos[m.i] : m.clave === 'ultimo' ? data.ultimo : m.base;
      return partido(ctx, p, {
        enVivo: m.clave === 'proximos' && m.i === 0,
        siete: m.clave === 'proximos' ? data.hoy.siete ?? [] : [],
        dia: conFecha.has(fechaPartido) ? ctx.ruta(`dia/${fechaPartido}`) : undefined,
        data,
      });
    });
  }
  await pagina('notipinchas', base.actualizado.slice(0, 10), (ctx, lang) =>
    notipinchas({ ...ctx, enlaceDia: hayHistorial ? ctx.ruta('dias') : undefined }, porIdioma[lang])
  );
  // Sección global
  await pagina('mundo', mundoPorIdioma[idiomaBase].actualizado.slice(0, 10), (ctx, lang) => mundo(ctx, mundoPorIdioma[lang]));

  // Quiénes somos: criterio editorial y contacto (confianza para lectores, buscadores e IA)
  await pagina('quienes-somos', base.actualizado.slice(0, 10), (ctx) => nosotros(ctx, { actualizado: base.actualizado }));

  if (listaDias.length) {
    await pagina('dias', listaDias[0].fecha, (ctx) => dias(ctx, listaDias.map((d) => ({ dia: d, href: ctx.ruta(`dia/${d.fecha}`) }))));
  }

  await writeFile(
    join(dist, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${sitemap
  .map(
    (u) =>
      `  <url><loc>${u.loc}</loc><lastmod>${u.lastmod}</lastmod>${u.alternates
        .map((a) => `<xhtml:link rel="alternate" hreflang="${a.lang}" href="${a.abs}"/>`)
        .join('')}<xhtml:link rel="alternate" hreflang="x-default" href="${u.alternates[0].abs}"/></url>`
  )
  .join('\n')}
</urlset>
`
  );
  // llms.txt: resumen del sitio en Markdown para asistentes de IA (llmstxt.org). Se rehace con cada edición.
  await writeFile(join(dist, 'llms.txt'), llmsTxt({ site, t: textos[idiomaBase], base, dias: listaDias.filter(conContenido), abs, ruta }));
  await writeFile(join(dist, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${abs('/sitemap.xml')}\n`);

  avisos.forEach((a) => console.warn(`⚠ ${a}`));
  console.log(`✓ dist/ generado: ${sitemap.length} URL(s) en el sitemap (${site.idiomas.join(', ')}; ${listaDias.length} día(s) en el historial)`);
};

build().catch((e) => {
  console.error(e.stack ?? e.message);
  process.exit(1);
});
