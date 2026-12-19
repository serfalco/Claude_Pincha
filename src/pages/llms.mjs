// /llms.txt (https://llmstxt.org): el sitio resumido en Markdown para asistentes de IA (ChatGPT, Perplexity, Gemini, Claude…).
// Lleva la edición del día con su fecha y los links a las secciones y al archivo, para que la IA pueda citar la fuente exacta.
const tx = (v) => (v && typeof v === 'object' ? v.es : v);
const linea = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

export const llmsTxt = ({ site, t, base, dias, abs, ruta }) => {
  const fecha = base.actualizado.slice(0, 10);
  const u = base.ultimo;
  const p = base.proximos?.[0];
  const out = [
    `# ${site.nombre}`,
    '',
    `> ${t.descripcion}`,
    '',
    `Sitio de hinchas de ${site.equipo} (Argentina), sin relación oficial con el club. Se actualiza todos los días a las 7 (hora argentina, UTC-3). Idiomas: español (${abs(ruta('es'))}), inglés (${abs(ruta('en'))}) y portugués (${abs(ruta('pt'))}). Criterio editorial: ${abs(ruta('es', 'quienes-somos'))}`,
    '',
    `## Hoy (${fecha})`,
    '',
    `- Titular: ${linea(base.hoy.titular)}`,
    ...(u ? [`- Último resultado: Estudiantes ${u.golesPropios}-${u.golesRival} ${u.rival} (${u.torneo}, ${u.fecha.slice(0, 10)})`] : []),
    ...(p ? [`- Próximo partido: vs ${p.rival} (${p.torneo}, ${p.fecha})`] : []),
    '',
    '### Las 7 del Pincha',
    '',
    ...(base.hoy.siete ?? []).map((n, i) => `${i + 1}. **${linea(n.titulo)}**: ${linea(n.texto)}`),
    '',
    '## Secciones',
    '',
    `- [Portada](${abs(ruta('es'))}): las 7 noticias del día, resultado, próximo partido y tabla`,
    `- [Notipinchas en los medios](${abs(ruta('es', 'notipinchas'))}): notas de los últimos días con link a cada fuente`,
    `- [Archivo día por día](${abs(ruta('es', 'dias'))}): cada edición guardada con su fecha`,
    `- [El Pincha en el mundo](${abs(ruta('es', 'mundo'))}): filiales de Estudiantes fuera de la Argentina`,
    `- [Quiénes somos](${abs(ruta('es', 'quienes-somos'))}): qué publicamos y cómo`,
    '',
    '## Últimas ediciones',
    '',
    ...dias.slice(0, 14).map((d) => `- [${d.fecha}: ${linea(tx(d.titular))}](${abs(ruta('es', `dia/${d.fecha}`))})`),
    '',
    '## Optional',
    '',
    `- [Sitemap](${abs('/sitemap.xml')})`,
    ...(site.redes ?? []).map((r) => `- [${site.nombre} en X](${r})`),
    '',
  ];
  return out.join('\n');
};
