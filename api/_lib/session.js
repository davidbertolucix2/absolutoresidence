// Sessão assinada (HMAC-SHA256) depois do login com Google. Sem dependências.
// Token = base64url(payload).base64url(assinatura); payload = { email, role, exp }.
import { createHmac, createHash, timingSafeEqual } from 'node:crypto';

const SECRET = () => process.env.SESSION_SECRET || createHash('sha256').update(`yes-session:${process.env.CRM_ADMIN_KEY || ''}`).digest('hex');
const b64 = (buf) => Buffer.from(buf).toString('base64url');

export function signSession(payload, days = 30) {
  const body = b64(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + days * 86400 }));
  const sig = b64(createHmac('sha256', SECRET()).update(body).digest());
  return `${body}.${sig}`;
}

export function readSession(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  const expected = b64(createHmac('sha256', SECRET()).update(body).digest());
  const a = Buffer.from(sig || '');
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!payload.exp || payload.exp < Date.now() / 1000) return null;
    return payload;
  } catch {
    return null;
  }
}

export function sessionOf(req) {
  const auth = req.headers.authorization || '';
  return readSession(auth.startsWith('Bearer ') ? auth.slice(7) : '');
}
