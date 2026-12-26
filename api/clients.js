// Carteira de clientes de cada corretor no banco central (login com Google).
// O corretor só lê e grava os próprios clientes; a gestão pode ler a carteira de qualquer um.
//   GET    /api/clients                      (Bearer)  meus clientes
//   GET    /api/clients?of=email@x           (gestão)  clientes de um corretor
//   GET    /api/clients?all=1                (gestão)  todos os clientes de todos os corretores (com o dono)
//   PUT    /api/clients { clients: [...] }   (Bearer)  grava/atualiza (mescla por id)
//   DELETE /api/clients?id=...               (Bearer)  exclui um cliente
import { brokerSession, CRM_HASH, hasRedis, isAdminLive, parse, readBody, redis } from './_lib/redis.js';

const keyOf = (email) => `yes:clients:${String(email).toLowerCase()}`;
const MAX = 2000;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!hasRedis()) {
    res.status(501).json({ error: 'Banco não configurado.' });
    return;
  }
  // carteira: só o próprio corretor (sessão de corretor aprovado); a gestão só lê (?of=) com acesso de gestão
  const s = await brokerSession(req);
  try {
    if (req.method === 'GET' && req.query.all) {
      if (!(await isAdminLive(req))) {
        res.status(401).json({ error: 'Acesso da gestão.' });
        return;
      }
      // dono = corretor que cadastrou. O mesmo cliente pode estar com mais de um corretor (fica uma linha para cada).
      const users = (await redis(['HGETALL', 'yes:users'])) || [];
      const owners = {};
      for (let i = 1; i < users.length; i += 2) {
        const u = parse(users[i]);
        if (u && u.email) owners[String(u.email).toLowerCase()] = u.name || u.email;
      }
      const out = [];
      const seen = new Set();
      for (const email of Object.keys(owners)) {
        const flat = (await redis(['HGETALL', keyOf(email)])) || [];
        for (let i = 1; i < flat.length; i += 2) {
          const c = parse(flat[i]);
          if (!c) continue;
          seen.add(`${email}|${c.id}`);
          out.push({ ...c, ownerEmail: email, ownerName: owners[email] });
        }
      }
      // clientes que chegaram junto com propostas (corretor que ainda não sincronizou a carteira)
      const crm = (await redis(['HGETALL', CRM_HASH])) || [];
      for (let i = 1; i < crm.length; i += 2) {
        const e = parse(crm[i]);
        if (!e || !e.client || !e.client.id) continue;
        const email = String(e.ownerEmail || (e.rep && e.rep.email) || '').toLowerCase();
        if (seen.has(`${email}|${e.client.id}`)) continue;
        seen.add(`${email}|${e.client.id}`);
        out.push({ ...e.client, ownerEmail: email, ownerName: (e.rep && e.rep.fullName) || owners[email] || email });
      }
      res.status(200).json({ ok: true, clients: out });
      return;
    }
    if (req.method === 'GET') {
      const email = req.query.of ? ((await isAdminLive(req)) ? String(req.query.of) : null) : s && s.email;
      if (!email) {
        res.status(401).json({ error: 'Entre com a sua conta.' });
        return;
      }
      const flat = (await redis(['HGETALL', keyOf(email)])) || [];
      const clients = [];
      for (let i = 1; i < flat.length; i += 2) {
        const c = parse(flat[i]);
        if (c) clients.push(c);
      }
      res.status(200).json({ ok: true, clients });
      return;
    }
    if (!s) {
      res.status(401).json({ error: 'Entre com a sua conta.' });
      return;
    }
    if (req.method === 'PUT') {
      const body = readBody(req) || {};
      const list = Array.isArray(body.clients) ? body.clients.slice(0, MAX) : [];
      const pairs = [];
      for (const c of list) {
        if (!c || typeof c.id !== 'string') continue;
        const json = JSON.stringify(c);
        if (json.length > 20000) continue;
        pairs.push(c.id, json);
      }
      if (pairs.length) await redis(['HSET', keyOf(s.email), ...pairs]);
      res.status(200).json({ ok: true, saved: pairs.length / 2 });
      return;
    }
    if (req.method === 'DELETE') {
      if (req.query.id) await redis(['HDEL', keyOf(s.email), String(req.query.id)]);
      res.status(200).json({ ok: true });
      return;
    }
    res.status(405).json({ error: 'Método não permitido.' });
  } catch (error) {
    res.status(500).json({ error: String(error && error.message ? error.message : error) });
  }
}
