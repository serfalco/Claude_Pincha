import { html } from '../lib/html.mjs';
import { header } from '../components/header.mjs';
import { footer } from '../components/footer.mjs';
import { organizacionLd, idOrg } from '../lib/ld.mjs';

// /quienes-somos/: qué es el sitio, cómo se arma y cómo corregir. Da confianza a lectores, buscadores e IA
// (es la "publishingPrinciples" del schema de la organización). Textos en src/i18n/<idioma>.mjs › nosotros.
export default (ctx, { actualizado }) => {
  const { site, t } = ctx;
  const n = t.nosotros;
  const url = new URL(ctx.ruta('quienes-somos'), site.url).href;
  return {
    title: n.title,
    description: n.descripcion,
    jsonLd: [
      { '@context': 'https://schema.org', '@type': 'AboutPage', name: n.title, url, inLanguage: t.locale, description: n.descripcion, about: { '@id': idOrg(site) } },
      organizacionLd(site, t, ctx.ruta),
    ],
    body: html`
${header(ctx)}
<main>
  <section id="hoy" class="hoy" aria-labelledby="nosotros-titulo">
    <div class="wrap">
      <h1 id="nosotros-titulo" class="hoy__titular">${n.h1}</h1>
      <p class="hoy__resumen">${n.lede}</p>
    </div>
  </section>
  ${n.bloques.map(
    (b, i) => html`<section class="wrap block" aria-labelledby="nosotros-${i}">
    <article class="card campania">
      <h2 id="nosotros-${i}" class="campania__titulo">${b.titulo}</h2>
      ${b.parrafos.map((p) => html`<p>${p}</p>`)}
    </article>
  </section>`
  )}
  <section class="wrap block">
    <p><a class="link" href="${ctx.home}">${n.volver} →</a></p>
  </section>
</main>
${footer({ actualizado }, ctx)}`,
  };
};
