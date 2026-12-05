// CRM de propostas da YES Construtora: cada proposta enviada pelo corretor cai aqui e aparece
// no painel da gestão (/admin/propostas), em qualquer aparelho.
//
// Banco: Upstash Redis (ou Vercel KV, que usa o mesmo protocolo REST). Configure na Vercel:
//   KV_REST_API_URL e KV_REST_API_TOKEN   (criados automaticamente pela integração Upstash/Vercel KV)
//   CRM_ADMIN_KEY                          (senha que a gestão digita uma vez no painel)
//
//   POST   /api/crm                 corretor envia/atualiza a proposta (sem senha)
//   GET    /api/crm?ids=a,b         corretor consulta a etapa das próprias propostas (sem senha)
//   GET    /api/crm?reserved=1      unidades reservadas, para bloquear na escolha (sem senha)
//   GET    /api/crm                 gestão lista tudo            (header x-admin-key)
//   PATCH  /api/crm                 gestão muda etapa, Pix, notas (header x-admin-key)
//   DELETE /api/crm?id=x            gestão remove                 (header x-admin-key)

const HASH = 'yes:crm:proposals';
const MAX_BODY = 600_000; // assinatura em PNG cabe com folga

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const ADMIN_KEY = process.env.CRM_ADMIN_KEY;

// Campos que só a gestão altera: o envio do corretor nunca sobrescreve.
const ADMIN_FIELDS = ['stage', 'lostReason', 'status', 'paidAt', 'commissionStatus', 'receivedAt'];

async function redis(command) {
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

const parse = (raw) => {
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return parse(req.body) || {};
  return {};
}

const isAdmin = (req) => Boolean(ADMIN_KEY) && req.headers['x-admin-key'] === ADMIN_KEY;
const nowIso = () => new Date().toISOString();

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!URL_ || !TOKEN) {
    res.status(501).json({ error: 'CRM sem banco: configure KV_REST_API_URL e KV_REST_API_TOKEN na Vercel.' });
    return;
  }
  try {
    if (req.method === 'POST') {
      const body = readBody(req);
      const entry = body && body.entry;
      const id = entry && entry.record && entry.record.id;
      if (!id || JSON.stringify(entry).length > MAX_BODY) {
        res.status(400).json({ error: 'Proposta inválida.' });
        return;
      }
      const current = parse(await redis(['HGET', HASH, id]));
      const record = { ...entry.record };
      if (current) {
        for (const key of ADMIN_FIELDS) if (key in current.record) record[key] = current.record[key];
        // Pix confirmado pela gestão não volta para "informado"
        if (current.record.reservation && current.record.reservation.pix === 'confirmado') {
          record.reservation = { ...record.reservation, pix: 'confirmado', pixConfirmedAt: current.record.reservation.pixConfirmedAt };
        }
        const seen = new Set((record.activity || []).map((a) => `${a.at}|${a.text}`));
        record.activity = [...(record.activity || []), ...(current.record.activity || []).filter((a) => !seen.has(`${a.at}|${a.text}`))].sort((a, b) =>
          a.at.localeCompare(b.at),
        );
      }
      record.syncedAt = nowIso();
      const saved = { record, client: entry.client || null, rep: entry.rep || null };
      await redis(['HSET', HASH, id, JSON.stringify(saved)]);
      res.status(200).json({ ok: true, entry: saved });
      return;
    }

    if (req.method === 'GET' && req.query.reserved) {
      // unidades já reservadas (reserva assinada e proposta não perdida): somem para os outros corretores
      const flat = (await redis(['HGETALL', HASH])) || [];
      const units = {};
      for (let i = 1; i < flat.length; i += 2) {
        const entry = parse(flat[i]);
        const r = entry && entry.record;
        if (!r || r.stage === 'perdida' || !(r.reservation && r.reservation.signedAt)) continue;
        units[`${r.development || 'absoluto'}:${r.unitId}`] = r.number;
      }
      res.status(200).json({ ok: true, units });
      return;
    }

    if (req.method === 'GET') {
      const ids = String(req.query.ids || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 100);
      if (ids.length) {
        const rows = await redis(['HMGET', HASH, ...ids]);
        const out = {};
        rows.forEach((raw, i) => {
          const entry = parse(raw);
          if (entry) {
            const r = entry.record;
            out[ids[i]] = { stage: r.stage, status: r.status, pix: r.reservation && r.reservation.pix, lostReason: r.lostReason || '', commissionStatus: r.commissionStatus };
          }
        });
        res.status(200).json({ ok: true, statuses: out });
        return;
      }
      if (!isAdmin(req)) {
        res.status(401).json({ error: ADMIN_KEY ? 'Senha do CRM incorreta.' : 'Configure CRM_ADMIN_KEY na Vercel.' });
        return;
      }
      const flat = (await redis(['HGETALL', HASH])) || [];
      const entries = [];
      for (let i = 1; i < flat.length; i += 2) {
        const entry = parse(flat[i]);
        if (entry) entries.push(entry);
      }
      entries.sort((a, b) => String(b.record.createdAt).localeCompare(String(a.record.createdAt)));
      res.status(200).json({ ok: true, entries });
      return;
    }

    if (req.method === 'PATCH') {
      if (!isAdmin(req)) {
        res.status(401).json({ error: 'Senha do CRM incorreta.' });
        return;
      }
      const { id, patch, note } = readBody(req);
      const current = parse(await redis(['HGET', HASH, id]));
      if (!current) {
        res.status(404).json({ error: 'Proposta não encontrada.' });
        return;
      }
      const record = { ...current.record, ...(patch || {}) };
      if (patch && patch.reservation) record.reservation = { ...current.record.reservation, ...patch.reservation };
      if (note) record.activity = [...(current.record.activity || []), note];
      record.syncedAt = nowIso();
      const saved = { ...current, record };
      await redis(['HSET', HASH, id, JSON.stringify(saved)]);
      res.status(200).json({ ok: true, entry: saved });
      return;
    }

    if (req.method === 'DELETE') {
      if (!isAdmin(req)) {
        res.status(401).json({ error: 'Senha do CRM incorreta.' });
        return;
      }
      await redis(['HDEL', HASH, String(req.query.id || '')]);
      res.status(200).json({ ok: true });
      return;
    }

    res.setHeader('Allow', 'GET, POST, PATCH, DELETE');
    res.status(405).json({ error: 'Método não permitido.' });
  } catch (error) {
    res.status(500).json({ error: String((error && error.message) || error) });
  }
}
