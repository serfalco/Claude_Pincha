// Disparador puntual de "Actualizar el sitio (sin Claude)".
// Los cron de GitHub Actions llegan a atrasarse más de 15 horas (dic 2026); los de Cloudflare son puntuales.
// Este Worker, a la hora de cada cron, pide a GitHub que corra .github/workflows/actualizar.yml (workflow_dispatch).
// El workflow ya se fija si hoy se actualizó: si se dispara de más, no hace nada.
// Secreto necesario: GITHUB_TOKEN (token fine-grained solo de este repo, permiso "Actions: Read and write").
const REPO = 'serfalco/Claude_Pincha';
const WORKFLOW = 'actualizar.yml';

async function disparar(env) {
  if (!env.GITHUB_TOKEN) throw new Error('Falta el secreto GITHUB_TOKEN');
  const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${env.GITHUB_TOKEN}`,
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      'user-agent': 'elpinchahoy-disparador',
    },
    body: JSON.stringify({ ref: 'main' }),
  });
  if (r.status !== 204) throw new Error(`GitHub respondió ${r.status}: ${(await r.text()).slice(0, 300)}`);
}

export default {
  async scheduled(evento, env, ctx) {
    ctx.waitUntil(disparar(env).then(() => console.log(`Disparado ${WORKFLOW} (${evento.cron})`)));
  },
  // Sin rutas públicas: el Worker solo trabaja con el cron.
  async fetch() {
    return new Response('El Pincha Hoy · disparador de la actualización diaria', { status: 200 });
  },
};
