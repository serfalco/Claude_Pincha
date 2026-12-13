// futbol-horarios: reloj de los proyectos de fútbol (El Pincha Hoy, golgolgol).
// Dispara workflows de GitHub Actions a horario exacto: los cron de GitHub se atrasan horas
// (13/12/2026: más de 15 h). Los cron de cada workflow quedan de respaldo y cada workflow
// se fija solo si ya corrió ese día, así que un disparo de más no hace daño.
//
// Cómo funciona: Cloudflare despierta a este Worker con UN solo cron (ver wrangler.toml).
// En cada vuelta se mira la AGENDA y se dispara solo lo que coincide con el día, la hora
// y el minuto (UTC). Para sumar un horario: una línea en AGENDA y, si el minuto u hora
// es nuevo, agregarlo a la expresión del cron. Ver docs "Mapa de cuentas, repos y horarios".
//
// Secreto: GH_TOKEN = token fine-grained de GitHub (dueño serfalco) con permiso
// "Actions: Read and write" sobre los repos de la AGENDA.
// Horarios en UTC (Argentina = UTC-3).
const AGENDA = [
  // [día (0=dom, -1=todos), hora UTC, minuto, repo, workflow, qué es]
  [-1, 10, 7, 'serfalco/Claude_Pincha', 'actualizar.yml', 'El Pincha Hoy: edición del día (07:07 ART)'],
  [-1, 12, 7, 'serfalco/Claude_Pincha', 'actualizar.yml', 'El Pincha Hoy: reintento si faltó la IA (09:07 ART)'],
  [-1, 15, 7, 'serfalco/Claude_Pincha', 'actualizar.yml', 'El Pincha Hoy: reintento si faltó la IA (12:07 ART)'],
  // golgolgol: pendiente definir qué corre y a qué hora (ver docs).
];

const tocaAhora = (t) => {
  const d = new Date(t);
  return AGENDA.filter(([dia, h, m]) => (dia === -1 || d.getUTCDay() === dia) && d.getUTCHours() === h && d.getUTCMinutes() === m);
};

const gh = (env, path, init = {}) => fetch(`https://api.github.com/${path}`, {
  ...init,
  headers: { Authorization: `Bearer ${env.GH_TOKEN}`, Accept: 'application/vnd.github+json', 'User-Agent': 'futbol-horarios', 'X-GitHub-Api-Version': '2022-11-28' },
});

async function disparar(env, repo, wf) {
  const r = await gh(env, `repos/${repo}/actions/workflows/${wf}/dispatches`, { method: 'POST', body: JSON.stringify({ ref: 'main' }) });
  return r.status === 204 ? 'ok' : `HTTP ${r.status} ${(await r.text()).slice(0, 200)}`;
}

export default {
  async scheduled(event, env) {
    if (!env.GH_TOKEN) { console.log('Falta el secreto GH_TOKEN: no se dispara nada'); return; }
    for (const [, , , repo, wf, que] of tocaAhora(event.scheduledTime)) console.log(que, repo, wf, await disparar(env, repo, wf));
  },
  // Página de control (solo lectura): agenda y si GitHub acepta el token en cada repo. No dispara nada.
  async fetch(req, env) {
    const repos = [...new Set(AGENDA.map((a) => a[3]))];
    const pruebas = await Promise.all(repos.map(async (repo) => {
      if (!env.GH_TOKEN) return `${repo}: sin token`;
      const g = await gh(env, `repos/${repo}/actions/workflows`);
      return `${repo}: ${g.ok ? `ok (${(await g.json()).total_count} workflows)` : `NO, HTTP ${g.status}`}`;
    }));
    const dias = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
    const lineas = AGENDA.map(([dia, h, m, repo, wf, que]) => `${(dia === -1 ? 'todos' : dias[dia]).padEnd(6)} ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} UTC  ${que}  →  ${repo} · ${wf}`);
    return new Response(`futbol-horarios\n\nToken de GitHub cargado: ${env.GH_TOKEN ? 'sí' : 'NO'}\n${pruebas.join('\n')}\n\n${lineas.join('\n')}\n`,
      { headers: { 'content-type': 'text/plain; charset=utf-8' } });
  },
};
