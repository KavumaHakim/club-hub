// Club Hub's only server code. Static files are served by the assets binding (wrangler.jsonc); only /api/*
// reaches this Worker. It keeps AI keys out of the page, where they get read and revoked:
//   POST /api/ai/chat                                  -> Workers AI (Gemma 4), no key needed
//   GET  /api/gemini/models                            -> Gemini model list, with the GEMINI_API_KEY secret
//   POST /api/gemini/models/<flash model>:generateContent -> Gemini, with the GEMINI_API_KEY secret
// Every call needs a valid Supabase session.

interface Env {
  AI: { run(model: string, input: Record<string, unknown>): Promise<unknown> };
  GEMINI_API_KEY: string;
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
}

// Gemma 4 26B-A4B: a Mixture-of-Experts with ~4B active params per token, so fast and cheap.
const AI_MODEL = '@cf/google/gemma-4-26b-a4b-it';
const MAX_TOKENS = 12288; // the largest any caller asks for
const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/';
// Flash models only, so a signed-in user can't spend the key on pricier ones.
const GEMINI_GENERATE = /^models\/gemini-[\w.-]*flash[\w.-]*:generateContent$/;
// The Capacitor app runs on https://localhost; the website calls same-origin and needs no CORS.
const NATIVE_ORIGINS = ['https://localhost', 'capacitor://localhost'];

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get('Origin') ?? '';
    const cors: Record<string, string> = NATIVE_ORIGINS.includes(origin)
      ? {
          'Access-Control-Allow-Origin': origin,
          'Access-Control-Allow-Headers': 'Authorization, Content-Type',
          'Access-Control-Allow-Methods': 'GET, POST',
          Vary: 'Origin',
        }
      : {};
    const error = (status: number, message: string) =>
      Response.json({ error: message }, { status, headers: cors });

    const path = new URL(request.url).pathname;
    const isChat = path === '/api/ai/chat';
    const geminiPath = path.startsWith('/api/gemini/') ? path.slice('/api/gemini/'.length) : null;
    if (!isChat && geminiPath === null) return error(404, 'Not found');
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    const auth = request.headers.get('Authorization') ?? '';
    if (!auth.startsWith('Bearer ')) return error(401, 'Sign in to use AI features');
    // shortcut: one Supabase round trip per AI call; verify the JWT locally if AI traffic grows.
    const user = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
      headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: auth },
    }).catch(() => null);
    if (!user) return error(503, 'Could not check your sign-in, try again');
    if (!user.ok) return error(401, 'Sign in to use AI features');

    if (isChat) {
      if (request.method !== 'POST') return error(405, 'Use POST');
      let body: { messages?: unknown; temperature?: unknown; max_tokens?: unknown };
      try {
        body = await request.json();
      } catch {
        return error(400, 'Body must be JSON');
      }
      if (!Array.isArray(body.messages)) return error(400, 'messages must be an array');
      try {
        // Same OpenAI-style reply ({ choices: [{ message }] }) the app already reads.
        const result = await env.AI.run(AI_MODEL, {
          messages: body.messages,
          temperature: typeof body.temperature === 'number' ? body.temperature : 0.7,
          max_tokens: Math.min(Number(body.max_tokens) || 4096, MAX_TOKENS),
          chat_template_kwargs: { enable_thinking: false }, // answers only; reasoning costs time and tokens
        });
        return Response.json(result, { headers: cors });
      } catch (err) {
        console.error('Workers AI failed:', err instanceof Error ? err.message : err);
        return error(502, 'AI is unavailable right now');
      }
    }

    // Gemini: the list of models, or one generateContent call on a Flash model.
    const isList = geminiPath === 'models' && request.method === 'GET';
    const isGenerate = GEMINI_GENERATE.test(geminiPath!) && request.method === 'POST';
    if (!isList && !isGenerate) return error(404, 'Not found');
    if (!env.GEMINI_API_KEY) return error(503, 'Gemini is not configured');
    const upstream = await fetch(GEMINI_URL + geminiPath, {
      method: request.method,
      headers: { 'x-goog-api-key': env.GEMINI_API_KEY, 'Content-Type': 'application/json' },
      body: isGenerate ? await request.text() : undefined,
    });
    if (!upstream.ok) console.error(`Gemini ${upstream.status}: ${(await upstream.clone().text()).slice(0, 500)}`);
    const headers: Record<string, string> = {
      'Content-Type': upstream.headers.get('Content-Type') ?? 'application/json',
      ...cors,
    };
    const retryAfter = upstream.headers.get('Retry-After'); // the app backs off on 429 with it
    if (retryAfter) headers['Retry-After'] = retryAfter;
    return new Response(upstream.body, { status: upstream.status, headers });
  },
};
