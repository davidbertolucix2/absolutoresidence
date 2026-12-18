// Banco do CRM e das tabelas.
// 1) Upstash Redis / Vercel KV (KV_REST_API_URL + KV_REST_API_TOKEN), se configurado.
// 2) Senão, Vercel Blob privado (BLOB_READ_WRITE_TOKEN, plano gratuito da Vercel): cada chave
//    vira um arquivo JSON e os comandos usados pelo sistema são emulados (ver blob-kv.js).
import { blobCommand } from './blob-kv.js';
import { sessionOf } from './session.js';

export const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
export const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
export const ADMIN_KEY = process.env.CRM_ADMIN_KEY;

const hasUpstash = () => Boolean(URL_ && TOKEN);
const hasBlob = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);
export const hasRedis = () => hasUpstash() || hasBlob();
export const backend = () => (hasUpstash() ? 'upstash' : hasBlob() ? 'blob' : 'none');

export async function redis(command) {
  if (!hasUpstash()) return blobCommand(command);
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

// Gestão: senha geral do CRM (x-admin-key) ou login Google de quem tem papel "gestao" aprovado.
export const isAdmin = (req) => {
  if (ADMIN_KEY && req.headers['x-admin-key'] === ADMIN_KEY) return true;
  const s = sessionOf(req);
  return Boolean(s && s.role === 'gestao' && s.status === 'aprovado');
};
// Cadastro atual no banco: bloqueio, aprovação ou troca de papel valem na hora, mesmo com sessão antiga.
async function liveUser(s) {
  if (!s || !s.email) return null;
  return parse(await redis(['HGET', 'yes:users', String(s.email).toLowerCase()]));
}

// Área do corretor: sessão Google de corretor ou de gestão, aprovada no banco agora.
// A senha geral da gestão NÃO serve aqui (não tem dono para a carteira nem para as propostas).
export const brokerSession = async (req) => {
  const s = sessionOf(req);
  if (!s || !['corretor', 'gestao'].includes(s.role)) return null;
  const u = await liveUser(s);
  return u && ['corretor', 'gestao'].includes(u.role) && u.status === 'aprovado' ? s : null;
};

// Gestão: senha da gestão, ou sessão Google de quem é gestão aprovada no banco agora.
export const isAdminLive = async (req) => {
  if (ADMIN_KEY && req.headers['x-admin-key'] === ADMIN_KEY) return true;
  const s = sessionOf(req);
  if (!s || s.role !== 'gestao') return false;
  const u = await liveUser(s);
  return Boolean(u && u.role === 'gestao' && u.status === 'aprovado');
};
export const nowIso = () => new Date().toISOString();
export const CRM_HASH = 'yes:crm:proposals';
