// Acesso ao Upstash Redis / Vercel KV pelo protocolo REST (sem dependências).
export const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
export const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
export const ADMIN_KEY = process.env.CRM_ADMIN_KEY;

export const hasRedis = () => Boolean(URL_ && TOKEN);

export async function redis(command) {
  const response = await fetch(URL_, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(command),
  });
  if (!response.ok) throw new Error(`Redis ${response.status}`);
  const body = await response.json();
  if (body.error) throw new Error(body.error);
  return body.result;
}

export const parse = (raw) => {
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    const json = parse(req.body);
    if (json) return json;
    return Object.fromEntries(new URLSearchParams(req.body));
  }
  return {};
}

export const isAdmin = (req) => Boolean(ADMIN_KEY) && req.headers['x-admin-key'] === ADMIN_KEY;
export const nowIso = () => new Date().toISOString();
export const CRM_HASH = 'yes:crm:proposals';
