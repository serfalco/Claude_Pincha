// Modelo de lenguaje para la actualización automática, sin depender de Claude. Sin dependencias.
// Usa cualquier API compatible con OpenAI (chat/completions). Orden:
//   1. Gemini (Google AI Studio, plan gratis): secret GEMINI_API_KEY.
//   1b. Workers AI de Cloudflare (gratis, respaldo): secret CLOUDFLARE_AI_TOKEN + CLOUDFLARE_ACCOUNT_ID.
//   2. GitHub Models: solo con USAR_GITHUB_MODELS=1 (en dic 2026 dejó de responder bien).
//   3. Cualquier otra compatible: IA_URL + IA_KEY + IA_MODELO (Groq, OpenRouter, Workers AI…).
// Sin ninguna → null: el script sigue en modo sin IA.
// Devuelve la lista de opciones en orden: si una está saturada o falla, se prueba la siguiente.
export const proveedores = () => {
  const env = process.env;
  if (env.SIN_IA === '1') return [];
  const lista = [];
  if (env.IA_URL && env.IA_KEY)
    lista.push({ nombre: 'propio', url: env.IA_URL, key: env.IA_KEY, modelo: env.IA_MODELO, maxEntrada: Number(env.IA_MAX_ENTRADA || 100000) });
  // Gemini va primero: su cupo es solo de este sitio. El de Cloudflare se comparte con GOL GOL GOL (el 23/12/2026 una
  // edición gastó 6.486 de las 10.000 neuronas y lo dejó sin IA a la mañana).
  if (env.GEMINI_API_KEY)
    for (const modelo of [...new Set([env.IA_MODELO || 'gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-pro-latest'])])
      lista.push({ nombre: 'Gemini', url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', key: env.GEMINI_API_KEY, modelo, maxEntrada: 200000, pausa: 13000 });
  // Workers AI de Cloudflare (plan gratis: 10.000 neuronas por día; una edición usa unas pocas miles).
  // El secret puede venir con texto de más (ej. el comando curl de ejemplo): se queda solo con el token.
  const cfToken = (env.CLOUDFLARE_AI_TOKEN ?? '').match(/Bearer\s+([^\s"']+)/)?.[1] ?? (env.CLOUDFLARE_AI_TOKEN ?? '').trim();
  if (env.CLOUDFLARE_ACCOUNT_ID && cfToken)
    for (const modelo of [env.IA_MODELO_CF || '@cf/openai/gpt-oss-120b', '@cf/meta/llama-3.3-70b-instruct-fp8-fast'])
      lista.push({ nombre: 'Cloudflare', url: `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/ai/v1/chat/completions`, key: cfToken, modelo, maxEntrada: 100000, pausa: 2000 });
  // GitHub Models (dic 2026) responde "OK" en vez de JSON: solo si se pide explícitamente.
  if (env.GITHUB_TOKEN && env.USAR_GITHUB_MODELS === '1')
    lista.push({ nombre: 'GitHub Models', url: 'https://models.github.ai/inference/chat/completions', key: env.GITHUB_TOKEN, modelo: env.IA_MODELO_GH || 'openai/gpt-4.1-mini', maxEntrada: 7000, pausa: 5000 });
  return lista;
};

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
// Aproximación: ~3,5 caracteres por token en español.
export const tokens = (s) => Math.ceil(s.length / 3.5);

// Lo que gastó la corrida. Precio de gpt-oss-120b en Workers AI (dic 2026): 31.818 neuronas por millón de tokens de
// entrada y 68.182 por millón de salida; el plan gratis da 10.000 por día y se renueva a las 00:00 UTC (21:00 ART).
export const consumo = { pedidos: 0, entrada: 0, salida: 0, neuronas: 0 };
let ultimaLlamada = 0;
// Opciones que fallaron en esta corrida (sin cupo o caídas): no se vuelven a probar, cada una cuesta minutos.
const caidas = new Set();
// Prueba cada opción de la lista hasta que una responda. Devuelve { r, p } (respuesta y opción usada).
export const pedirConRespaldo = async (lista, armar, opciones) => {
  const errores = [];
  const vivas = lista.filter((p) => !caidas.has(p));
  for (const p of vivas) {
    if (opciones?.hasta && Date.now() >= opciones.hasta) { errores.push('se acabó el tiempo para la IA'); break; }
    try { const [sis, usu] = armar(p); const r = await pedirJSON(p, sis, usu, opciones); if (errores.length) console.log(`⚠ IA de respaldo: ${errores.join(' | ')}`); return { r, p, errores }; }
    catch (e) { if (e.sinCupo || (opciones?.intentos ?? 3) > 1 && (e.reintentar || e.name === 'TimeoutError')) caidas.add(p); errores.push(`${p.nombre} ${p.modelo}: ${e.message.slice(0, 120)}`); }
  }
  throw new Error(errores.join(' | ') || 'sin IA');
};
// Pide una respuesta JSON. Reintenta ante 429/5xx. Devuelve el objeto o tira error.
export const pedirJSON = async (p, sistema, usuario, { intentos = 3, temperatura = 0.4, hasta = Infinity, espera = 30000 } = {}) => {
  let error;
  for (let i = 0; i < intentos; i++) {
    const falta = (p.pausa ?? 0) - (Date.now() - ultimaLlamada);
    if (falta > 0) await esperar(falta);
    ultimaLlamada = Date.now();
    try {
      const r = await fetch(p.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${p.key}` },
        body: JSON.stringify({
          model: p.modelo, temperature: temperatura, max_tokens: 8000, response_format: { type: 'json_object' },
          messages: [{ role: 'system', content: sistema }, { role: 'user', content: usuario }],
        }),
        signal: AbortSignal.timeout(Math.max(1000, Math.min(180000, hasta - Date.now()))),
      });
      if (r.status === 429 || r.status >= 500) {
        const t = await r.text();
        // Sin cupo del día (Cloudflare: 10.000 neuronas): esperar no sirve, se pasa a la siguiente opción.
        const sinCupo = /daily free allocation/i.test(t);
        throw Object.assign(new Error(`HTTP ${r.status}: ${t.slice(0, 200)}`), { reintentar: !sinCupo, sinCupo });
      }
      if (!r.ok) throw new Error(`HTTP ${r.status}: ${(await r.text()).slice(0, 300)}`);
      const j = await r.json();
      const { prompt_tokens: ent = 0, completion_tokens: sal = 0 } = j.usage ?? {};
      consumo.pedidos++; consumo.entrada += ent; consumo.salida += sal;
      if (/gpt-oss-120b/.test(p.modelo)) consumo.neuronas += ent * 0.031818 + sal * 0.068182;
      const txt = j.choices?.[0]?.message?.content ?? '';
      const a = txt.indexOf('{'), b = txt.lastIndexOf('}');
      if (a < 0 || b < a) throw Object.assign(new Error(`respuesta sin JSON: ${txt.slice(0, 200)}`), { reintentar: true });
      return JSON.parse(txt.slice(a, b + 1));
    } catch (e) {
      error = e;
      if (!e.reintentar && !(e instanceof SyntaxError) && e.name !== 'TimeoutError') break;
      const pausa = espera * (i + 1);
      if (Date.now() + pausa >= hasta) break;
      if (i < intentos - 1) await esperar(pausa);
    }
  }
  throw error;
};
