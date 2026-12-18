// Acesso individual com Google (corretores e equipe YES).
//
//   GET  /api/auth?config=1                    { googleClientId } — se vazio, o login Google está desligado
//   POST /api/auth { action: 'google', credential }   valida o token do Google e devolve { token, user }
//   GET  /api/auth?me=1   (Authorization: Bearer)     dados atualizados do próprio usuário (+ token renovado)
//   POST /api/auth { action: 'profile', ... } (Bearer) o próprio usuário completa nome, telefone, CRECI, banco
//   GET  /api/auth?users=1                (gestão)     lista de acessos
//   POST /api/auth { action: 'set', email, status?, role? }  (gestão) aprova, bloqueia, torna gestão
//   POST /api/auth { action: 'invite', email, name? }         (gestão) convida alguém para a equipe da gestão
//
// Áreas separadas: { action: 'google', area: 'admin' } só aceita conta da gestão aprovada;
// area 'membros' só aceita corretor. A sessão leva o papel, e cada API confere o papel no servidor.
//
// Usuários em "yes:users" (e-mail → cadastro). Quem está em ADMIN_EMAILS ou foi convidado pela gestão
// entra como gestão. Qualquer outra conta Google entra na área do corretor já liberada (sem aprovação);
// a gestão pode bloquear quem não deve vender.
import { createPublicKey, createVerify } from 'node:crypto';
import { hasRedis, isAdminLive, nowIso, parse, readBody, redis } from './_lib/redis.js';
import { sessionOf, signSession } from './_lib/session.js';

const USERS = 'yes:users';
const CLIENT_ID = () => process.env.GOOGLE_CLIENT_ID || '';
const ADMIN_EMAILS = () => (process.env.ADMIN_EMAILS || '').toLowerCase().split(/[,\s;]+/).filter(Boolean);
const PROFILE_FIELDS = ['fullName', 'phone', 'creci', 'cpf', 'city', 'pix', 'bank', 'commercialEmail'];

let certs = { at: 0, keys: [] };
async function googleKeys() {
  if (Date.now() - certs.at < 3600_000 && certs.keys.length) return certs.keys;
  const res = await fetch('https://www.googleapis.com/oauth2/v3/certs');
  const json = await res.json();
  certs = { at: Date.now(), keys: json.keys || [] };
  return certs.keys;
}

/** Valida o ID token do Google (RS256, emissor, público, validade, e-mail verificado). */
export async function verifyGoogle(credential) {
  const [h, p, s] = String(credential || '').split('.');
  if (!h || !p || !s) throw new Error('token inválido');
  const header = JSON.parse(Buffer.from(h, 'base64url').toString());
  const payload = JSON.parse(Buffer.from(p, 'base64url').toString());
  const jwk = (await googleKeys()).find((k) => k.kid === header.kid);
  if (!jwk || header.alg !== 'RS256') throw new Error('chave do Google não encontrada');
  const ok = createVerify('RSA-SHA256').update(`${h}.${p}`).verify(createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(s, 'base64url'));
  if (!ok) throw new Error('assinatura inválida');
  if (!['accounts.google.com', 'https://accounts.google.com'].includes(payload.iss)) throw new Error('emissor inválido');
  if (payload.aud !== CLIENT_ID()) throw new Error('token de outro aplicativo');
  if (!payload.exp || payload.exp * 1000 < Date.now()) throw new Error('token expirado');
  if (!payload.email || payload.email_verified === false) throw new Error('e-mail do Google não verificado');
  return payload;
}

const publicUser = (u) => ({ email: u.email, name: u.name, fullName: u.fullName || u.name, picture: u.picture || null, role: u.role, status: u.status, phone: u.phone || '', creci: u.creci || '', cpf: u.cpf || '', city: u.city || '', pix: u.pix || '', bank: u.bank || '', commercialEmail: u.commercialEmail || u.email, createdAt: u.createdAt, lastLogin: u.lastLogin || null, invitedAt: u.invitedAt || null });
const tokenFor = (u) => signSession({ email: u.email, role: u.role, status: u.status, name: u.fullName || u.name });

async function getUser(email) {
  return parse(await redis(['HGET', USERS, email]));
}
async function saveUser(u) {
  await redis(['HSET', USERS, u.email, JSON.stringify(u)]);
  return u;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET' && req.query.config) {
      res.status(200).json({ ok: true, googleClientId: CLIENT_ID() || null });
      return;
    }
    if (!hasRedis()) {
      res.status(501).json({ error: 'Banco não configurado.' });
      return;
    }
    if (req.method === 'GET' && req.query.me) {
      const s = sessionOf(req);
      const u = s && (await getUser(s.email));
      if (!u) {
        res.status(401).json({ error: 'Sessão expirada. Entre de novo.' });
        return;
      }
      res.status(200).json({ ok: true, user: publicUser(u), token: tokenFor(u) });
      return;
    }
    if (req.method === 'GET' && req.query.users) {
      if (!(await isAdminLive(req))) {
        res.status(401).json({ error: 'Só a gestão vê os acessos.' });
        return;
      }
      const flat = (await redis(['HGETALL', USERS])) || [];
      const users = [];
      for (let i = 1; i < flat.length; i += 2) {
        const u = parse(flat[i]);
        if (u) users.push(publicUser(u));
      }
      users.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      res.status(200).json({ ok: true, users });
      return;
    }
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Método não permitido.' });
      return;
    }
    const body = readBody(req) || {};

    if (body.action === 'google') {
      if (!CLIENT_ID()) {
        res.status(501).json({ error: 'Login com Google ainda não configurado.' });
        return;
      }
      let g;
      try {
        g = await verifyGoogle(body.credential);
      } catch (e) {
        res.status(401).json({ error: `Não foi possível validar o login do Google (${e.message}).` });
        return;
      }
      const email = String(g.email).toLowerCase();
      const now = nowIso();
      const isBoss = ADMIN_EMAILS().includes(email);
      const area = body.area === 'admin' ? 'admin' : 'membros';
      let u = await getUser(email);
      const role = isBoss ? 'gestao' : u ? u.role : 'corretor';
      if (area === 'admin' && !(role === 'gestao' && (isBoss || (u && u.status === 'aprovado')))) {
        res.status(403).json({ error: 'Esta conta Google não tem acesso ao painel da gestão. Peça um convite à gestão da YES.' });
        return;
      }
      if (area === 'membros' && role === 'gestao') {
        res.status(403).json({ error: 'Esta é uma conta da gestão. Ela entra só pelo painel da gestão, não pela área do corretor.' });
        return;
      }
      if (!u) {
        u = { email, name: g.name || email, fullName: g.name || '', picture: g.picture || null, role: isBoss ? 'gestao' : 'corretor', status: 'aprovado', createdAt: now };
      }
      // corretor não precisa de aprovação: só fica de fora quem a gestão bloqueou
      if (u.role === 'corretor' && u.status === 'pendente') u.status = 'aprovado';
      if (isBoss) {
        u.role = 'gestao';
        u.status = 'aprovado';
      }
      u.picture = g.picture || u.picture || null;
      u.lastLogin = now;
      await saveUser(u);
      res.status(200).json({ ok: true, user: publicUser(u), token: tokenFor(u) });
      return;
    }

    if (body.action === 'profile') {
      const s = sessionOf(req);
      const u = s && (await getUser(s.email));
      if (!u) {
        res.status(401).json({ error: 'Sessão expirada. Entre de novo.' });
        return;
      }
      for (const key of PROFILE_FIELDS) if (key in body) u[key] = String(body[key] ?? '').slice(0, 300);
      await saveUser(u);
      res.status(200).json({ ok: true, user: publicUser(u), token: tokenFor(u) });
      return;
    }

    if (body.action === 'set') {
      if (!(await isAdminLive(req))) {
        res.status(401).json({ error: 'Só a gestão altera acessos.' });
        return;
      }
      const u = await getUser(String(body.email || '').toLowerCase());
      if (!u) {
        res.status(404).json({ error: 'Acesso não encontrado.' });
        return;
      }
      if (['pendente', 'aprovado', 'bloqueado'].includes(body.status)) u.status = body.status;
      if (['corretor', 'gestao'].includes(body.role)) u.role = body.role;
      if (body.remove) {
        await redis(['HDEL', USERS, u.email]);
        res.status(200).json({ ok: true, removed: true });
        return;
      }
      await saveUser(u);
      res.status(200).json({ ok: true, user: publicUser(u) });
      return;
    }

    if (body.action === 'invite') {
      if (!(await isAdminLive(req))) {
        res.status(401).json({ error: 'Só a gestão convida.' });
        return;
      }
      const email = String(body.email || '').trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
        res.status(400).json({ error: 'E-mail inválido.' });
        return;
      }
      const role = 'gestao'; // convite é só para a equipe da gestão; corretor entra sozinho com Google
      const now = nowIso();
      const u = (await getUser(email)) || { email, name: '', fullName: '', picture: null, createdAt: now };
      const name = String(body.name || '').trim().slice(0, 120);
      if (name) {
        u.name = u.name || name;
        u.fullName = name;
      }
      u.role = role;
      u.status = 'aprovado';
      u.invitedAt = now;
      await saveUser(u);
      res.status(200).json({ ok: true, user: publicUser(u) });
      return;
    }

    res.status(400).json({ error: 'Ação desconhecida.' });
  } catch (error) {
    res.status(500).json({ error: String(error && error.message ? error.message : error) });
  }
}
