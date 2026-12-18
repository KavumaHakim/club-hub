// Club Hub's only server code. Static files are served by the assets binding (wrangler.jsonc); only /api/*
// reaches this Worker. /api/hf/chat forwards AI requests to Hugging Face with the HF_TOKEN secret, so the token
// never ships in the page. Callers must send a valid Supabase session.

interface Env {
  HF_TOKEN: string;
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
}

const HF_URL = 'https://router.huggingface.co/v1/chat/completions';
// Gemma 4 26B-A4B: a Mixture-of-Experts with ~4B active params per token, so fast and cheap. Pinned here so a
// signed-in user can't spend the token on pricier models. No ":provider" suffix: the router picks a live provider
// (Novita, the old pin, stopped serving it in Dec 2026).
const HF_MODEL = 'google/gemma-4-26B-A4B-it';
const MAX_TOKENS = 12288; // the largest any caller asks for
// The Capacitor app runs on https://localhost; the website calls same-origin and needs no CORS.
const NATIVE_ORIGINS = ['https://localhost', 'capacitor://localhost'];

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get('Origin') ?? '';
    const cors: Record<string, string> = NATIVE_ORIGINS.includes(origin)
      ? {
          'Access-Control-Allow-Origin': origin,
          'Access-Control-Allow-Headers': 'Authorization, Content-Type',
          'Access-Control-Allow-Methods': 'POST',
          Vary: 'Origin',
        }
      : {};
    const error = (status: number, message: string) =>
      Response.json({ error: message }, { status, headers: cors });

    if (new URL(request.url).pathname !== '/api/hf/chat') return error(404, 'Not found');
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST') return error(405, 'Use POST');
    if (!env.HF_TOKEN) return error(503, 'AI is not configured');

    const auth = request.headers.get('Authorization') ?? '';
    if (!auth.startsWith('Bearer ')) return error(401, 'Sign in to use AI features');
    // shortcut: one Supabase round trip per AI call; verify the JWT locally if AI traffic grows.
    const user = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
      headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: auth },
    });
    if (!user.ok) return error(401, 'Sign in to use AI features');

    let body: { messages?: unknown; temperature?: unknown; max_tokens?: unknown };
    try {
      body = await request.json();
    } catch {
      return error(400, 'Body must be JSON');
    }
    if (!Array.isArray(body.messages)) return error(400, 'messages must be an array');

    const upstream = await fetch(HF_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.HF_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: HF_MODEL,
        messages: body.messages,
        temperature: typeof body.temperature === 'number' ? body.temperature : 0.7,
        max_tokens: Math.min(Number(body.max_tokens) || 4096, MAX_TOKENS),
        stream: false,
      }),
    });
    if (!upstream.ok) {
      // Shows in `wrangler tail` and the dashboard logs; the caller gets the same status and body.
      const text = await upstream.text();
      console.error(`Hugging Face ${upstream.status}: ${text.slice(0, 500)}`);
      return new Response(text, {
        status: upstream.status,
        headers: { 'Content-Type': upstream.headers.get('Content-Type') ?? 'application/json', ...cors },
      });
    }
    return new Response(upstream.body, {
      status: upstream.status,
      headers: { 'Content-Type': upstream.headers.get('Content-Type') ?? 'application/json', ...cors },
    });
  },
};
