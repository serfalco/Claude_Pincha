// Identidad del sitio para buscadores e IA (schema.org). Un solo lugar para no repetirla en cada página.
// @id fijo: las páginas se refieren al medio y al club con {"@id": …} y Google/IA los unen en una entidad.
export const idOrg = (site) => `${site.url}/#organizacion`;
export const idEquipo = (site) => `${site.url}/#equipo`;

export const organizacionLd = (site, t, ruta) => ({
  '@context': 'https://schema.org',
  '@type': 'NewsMediaOrganization',
  '@id': idOrg(site),
  name: site.nombre,
  url: site.url,
  logo: { '@type': 'ImageObject', url: new URL('/icon-512.png', site.url).href, width: 512, height: 512 },
  description: t.descripcion,
  ...(site.redes?.length ? { sameAs: site.redes } : {}),
  ...(ruta ? { publishingPrinciples: new URL(ruta('quienes-somos'), site.url).href, ethicsPolicy: new URL(ruta('quienes-somos'), site.url).href } : {}),
  knowsAbout: { '@id': idEquipo(site) },
});

export const equipoLd = (site) => ({
  '@context': 'https://schema.org',
  '@type': 'SportsTeam',
  '@id': idEquipo(site),
  name: site.equipo,
  alternateName: ['Estudiantes', 'Pincha', 'EDLP'],
  sport: 'Association football',
  location: { '@type': 'Place', name: 'La Plata, Buenos Aires, Argentina' },
  ...(site.equipoRefs?.length ? { url: site.equipoRefs[0], sameAs: site.equipoRefs } : {}),
});
