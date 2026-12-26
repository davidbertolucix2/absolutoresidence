// CRM de propostas da YES Construtora: cada proposta enviada pelo corretor cai aqui e aparece
// no painel da gestão (/admin/propostas), em qualquer aparelho.
//
// Banco: Upstash Redis (ou Vercel KV, que usa o mesmo protocolo REST). Configure na Vercel:
//   KV_REST_API_URL e KV_REST_API_TOKEN   (criados automaticamente pela integração Upstash/Vercel KV)
//   CRM_ADMIN_KEY                          (senha que a gestão digita uma vez no painel)
//
//   POST   /api/crm                 corretor envia/atualiza a própria proposta (sessão Google de corretor aprovado)
//   GET    /api/crm?ids=a,b         corretor consulta a etapa das próprias propostas (sessão de corretor)
//   GET    /api/crm?mine=1          corretor baixa as próprias propostas completas (contraproposta, avisos)
//   POST   /api/crm { action: 'decide', id, decision: 'aceita'|'recusada' }  corretor registra a resposta do cliente à contraproposta
//   POST   /api/crm { action: 'push', subscription, area }                  aparelho se inscreve para receber avisos
// Reserva sem Pix: depois de 48 h com o sinal pendente, a proposta encerra sozinha e a unidade volta a ficar livre
// (o cliente continua cadastrado). Sinal "informado" pelo corretor não expira: a gestão confere à mão.
//   GET    /api/crm?reserved=1      unidades reservadas, para bloquear na escolha (sem senha)
//   GET    /api/crm                 gestão lista tudo            (header x-admin-key)
//   PATCH  /api/crm                 gestão muda etapa, Pix, notas (header x-admin-key)
//   DELETE /api/crm?id=x            gestão remove                 (header x-admin-key)
//   DELETE /api/crm  { ids: [...] }  gestão remove várias (dados de teste)
//   DELETE /api/crm  { all: true, confirm: 'APAGAR' }  gestão apaga todas as propostas
// Proposta excluída vira "lápide": se o aparelho do corretor reenviar, ela não volta, e o aparelho
// a remove ao consultar as etapas. A unidade reservada/vendida pelo CRM volta a ficar disponível.

import { CRM_HASH as HASH, ADMIN_KEY, brokerSession, hasRedis, isAdminLive, nowIso, parse, readBody, redis } from './_lib/redis.js';
import { setUnitStatus } from './_lib/tables.js';
import { notifyBroker, notifyGestao, saveSubscription, VAPID_PUBLIC } from './_lib/notify.js';

const DELETED = 'yes:crm:deleted';
const MAX_BODY = 600_000; // assinatura em PNG cabe com folga

// Campos que só a gestão (ou o servidor) altera: o envio do corretor nunca sobrescreve.
const ADMIN_FIELDS = ['stage', 'lostReason', 'status', 'paidAt', 'commissionStatus', 'receivedAt', 'counter', 'clientDecision', 'adminUpdatedAt', 'adminAction', 'contractDraft', 'signature'];
// Valores da proposta ficam como chegaram (ou como a contraproposta aceita definiu): reenvio não muda.
const LOCKED_FIELDS = ['flow', 'unitPrice', 'total', 'promo', 'unitId', 'development', 'manualUnit', 'createdAt'];
const RESERVATION_MS = 48 * 3600 * 1000;
const brl = (v) => `R$ ${Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Encerra reservas com sinal pendente há mais de 48 h. Devolve as entradas já atualizadas. */
async function expireStale(entries) {
  const now = Date.now();
  for (const entry of entries) {
    const r = entry && entry.record;
    if (!r || !['nova', 'analise', 'contraproposta'].includes(r.stage)) continue;
    if (!r.reservation || r.reservation.pix !== 'pendente') continue;
    if (now - new Date(r.createdAt).getTime() < RESERVATION_MS) continue;
    const at = nowIso();
    r.stage = 'perdida';
    r.lostReason = 'Expirada: sinal Pix não pago em 48 h';
    r.activity = [...(r.activity || []), { at, by: 'Sistema', text: 'Proposta e reserva encerradas: sinal não pago em 48 h. O cliente continua cadastrado.' }];
    r.adminUpdatedAt = at;
    r.adminAction = 'Reserva expirada (48 h sem Pix)';
    await redis(['HSET', HASH, r.id, JSON.stringify(entry)]);
    await syncTable(r, 'perdida');
  }
  return entries;
}

async function allEntries() {
  const flat = (await redis(['HGETALL', HASH])) || [];
  const entries = [];
  for (let i = 1; i < flat.length; i += 2) {
    const entry = parse(flat[i]);
    if (entry && entry.record) entries.push(entry);
  }
  return expireStale(entries);
}

const who = (entry) => `${entry.record.number} · unidade ${entry.record.unitId}${entry.client && entry.client.name ? ` · ${entry.client.name}` : ''}`;

/** Reflete a etapa da proposta na tabela de vendas (mecânico, sem IA). Erros aqui não derrubam o CRM. */
async function syncTable(record, stage) {
  try {
    const dev = record.development || 'absoluto';
    if (stage === 'vendida') await setUnitStatus(dev, record.unitId, 'vendido', { onlyFrom: ['disponivel', 'reservado'], reason: `venda ${record.number}` });
    else if (stage === 'perdida') await setUnitStatus(dev, record.unitId, 'disponivel', { onlyFrom: ['reservado'], reason: `proposta ${record.number} perdida` });
    else if (record.reservation && record.reservation.signedAt)
      await setUnitStatus(dev, record.unitId, 'reservado', { onlyFrom: ['disponivel'], reason: `reserva ${record.number}` });
  } catch {
    /* tabela ainda não configurada */
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!hasRedis()) {
    res.status(501).json({ error: 'CRM sem banco: configure KV_REST_API_URL e KV_REST_API_TOKEN na Vercel.' });
    return;
  }
  try {
    if (req.method === 'POST' && readBody(req).action === 'push') {
      const body = readBody(req);
      const admin = body.area === 'admin' && (await isAdminLive(req));
      const broker = admin ? null : await brokerSession(req);
      if (!admin && !broker) {
        res.status(401).json({ error: 'Entre para receber avisos.' });
        return;
      }
      const ok = await saveSubscription(admin ? 'gestao' : broker.email, body.subscription);
      res.status(ok ? 200 : 400).json(ok ? { ok: true } : { error: 'Inscrição inválida.' });
      return;
    }

    if (req.method === 'POST' && readBody(req).action === 'decide') {
      const broker = await brokerSession(req);
      if (!broker) {
        res.status(401).json({ error: 'Entre com a sua conta de corretor.' });
        return;
      }
      const { id, decision } = readBody(req);
      const current = parse(await redis(['HGET', HASH, String(id)]));
      const owner = String(broker.email).toLowerCase();
      if (!current || (current.ownerEmail && current.ownerEmail !== owner)) {
        res.status(404).json({ error: 'Proposta não encontrada.' });
        return;
      }
      const r = current.record;
      if (r.stage !== 'contraproposta' || !r.counter || !['aceita', 'recusada'].includes(decision)) {
        res.status(409).json({ error: 'Esta proposta não está aguardando resposta de contraproposta.' });
        return;
      }
      const at = nowIso();
      const by = (current.rep && current.rep.fullName) || owner;
      r.clientDecision = decision;
      if (decision === 'aceita') {
        r.flow = r.counter.flow;
        r.unitPrice = r.counter.unitPrice;
        r.total = r.counter.total;
        r.stage = 'aprovada';
        r.activity = [...(r.activity || []), { at, by, text: `Cliente aceitou a contraproposta (${brl(r.total)}). Seguir para o contrato e a entrada.` }];
        r.repAction = 'Cliente aceitou a contraproposta';
      } else {
        r.stage = 'perdida';
        r.lostReason = 'Cliente recusou a contraproposta: devolver o sinal integralmente';
        r.activity = [...(r.activity || []), { at, by, text: 'Cliente recusou a contraproposta. O sinal deve ser devolvido integralmente.' }];
        r.repAction = 'Cliente recusou a contraproposta';
        await syncTable(r, 'perdida');
      }
      r.repUpdatedAt = at;
      r.syncedAt = at;
      await redis(['HSET', HASH, r.id, JSON.stringify(current)]);
      await notifyGestao(`${r.repAction} · ${r.number}`, `${r.repAction}.\n${who(current)}`);
      res.status(200).json({ ok: true, entry: current });
      return;
    }

    if (req.method === 'POST') {
      const broker = await brokerSession(req);
      if (!broker) {
        res.status(401).json({ error: 'Só corretores aprovados enviam propostas. Entre com a sua conta Google na área do corretor.' });
        return;
      }
      const body = readBody(req);
      const entry = body && body.entry;
      const id = entry && entry.record && entry.record.id;
      if (!id || JSON.stringify(entry).length > MAX_BODY) {
        res.status(400).json({ error: 'Proposta inválida.' });
        return;
      }
      if (await redis(['HGET', DELETED, id])) {
        res.status(200).json({ ok: true, deleted: true });
        return;
      }
      const current = parse(await redis(['HGET', HASH, id]));
      const owner = String(broker.email).toLowerCase();
      if (current && current.ownerEmail && current.ownerEmail !== owner) {
        res.status(403).json({ error: 'Esta proposta é de outro corretor.' });
        return;
      }
      const record = { ...entry.record };
      // número da proposta único entre todos os corretores: o servidor numera na primeira chegada
      if (current) record.number = current.record.number;
      else {
        const m = String(record.number || '').match(/^([A-Z]+)-(\d{4})-/);
        const prefix = m ? m[1] : 'PRP';
        const year = m ? m[2] : String(new Date().getFullYear());
        const seq = Number(await redis(['INCR', `yes:crm:seq:${prefix}-${year}`]));
        record.number = `${prefix}-${year}-${String(seq).padStart(3, '0')}`;
      }
      // o que mudou, para avisar a gestão
      let repAction = '';
      if (!current) repAction = 'Nova proposta';
      else if (record.reservation && record.reservation.pix === 'informado' && current.record.reservation && current.record.reservation.pix === 'pendente') repAction = 'Corretor informou o Pix do sinal';
      else if (record.reservation && record.reservation.signedAt && !(current.record.reservation && current.record.reservation.signedAt)) repAction = 'Reserva assinada pelo cliente';
      if (current) {
        for (const key of ADMIN_FIELDS) if (key in current.record) record[key] = current.record[key];
        for (const key of LOCKED_FIELDS) if (key in current.record) record[key] = current.record[key];
        if (current.record.repUpdatedAt && !repAction) {
          record.repUpdatedAt = current.record.repUpdatedAt;
          record.repAction = current.record.repAction;
        }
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
      if (repAction) {
        record.repUpdatedAt = record.syncedAt;
        record.repAction = repAction;
      }
      const saved = { record, client: entry.client || null, rep: entry.rep ? { ...entry.rep, email: owner } : { email: owner }, ownerEmail: owner };
      // dados do cliente corrigidos pela gestão não são sobrescritos por um reenvio do corretor
      if (current && current.clientEditedAt) {
        saved.client = current.client;
        saved.clientEditedAt = current.clientEditedAt;
      }
      await redis(['HSET', HASH, id, JSON.stringify(saved)]);
      await syncTable(record, record.stage);
      if (repAction) {
        const brokerName = (saved.rep && saved.rep.fullName) || owner;
        await notifyGestao(`${repAction} · ${record.number}`, `${repAction} por ${brokerName}.\n${who(saved)}\nValor: ${brl(record.total)}`);
      }
      res.status(200).json({ ok: true, entry: saved });
      return;
    }

    if (req.method === 'GET' && req.query.vapid) {
      res.status(200).json({ ok: true, key: VAPID_PUBLIC });
      return;
    }

    if (req.method === 'GET' && req.query.mine) {
      const broker = await brokerSession(req);
      if (!broker) {
        res.status(401).json({ error: 'Entre com a sua conta de corretor.' });
        return;
      }
      const owner = String(broker.email).toLowerCase();
      const entries = (await allEntries()).filter((e) => e.ownerEmail === owner);
      entries.sort((a, b) => String(b.record.createdAt).localeCompare(String(a.record.createdAt)));
      res.status(200).json({ ok: true, entries });
      return;
    }

    if (req.method === 'GET' && req.query.reserved) {
      // unidades já reservadas (reserva assinada e proposta não perdida): somem para os outros corretores
      const units = {};
      for (const entry of await allEntries()) {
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
        const broker = await brokerSession(req);
        if (!broker) {
          res.status(401).json({ error: 'Entre com a sua conta de corretor.' });
          return;
        }
        const owner = String(broker.email).toLowerCase();
        const rows = await redis(['HMGET', HASH, ...ids]);
        const gone = await redis(['HMGET', DELETED, ...ids]);
        const out = {};
        rows.forEach((raw, i) => {
          const entry = parse(raw);
          if (!entry && gone && gone[i]) out[ids[i]] = { deleted: true };
          if (entry && (!entry.ownerEmail || entry.ownerEmail === owner)) {
            const r = entry.record;
            out[ids[i]] = { stage: r.stage, status: r.status, pix: r.reservation && r.reservation.pix, lostReason: r.lostReason || '', commissionStatus: r.commissionStatus, adminUpdatedAt: r.adminUpdatedAt || null, adminAction: r.adminAction || '' };
          }
        });
        res.status(200).json({ ok: true, statuses: out });
        return;
      }
      if (!(await isAdminLive(req))) {
        res.status(401).json({ error: ADMIN_KEY ? 'Senha do CRM incorreta.' : 'Configure CRM_ADMIN_KEY na Vercel.' });
        return;
      }
      const entries = await allEntries();
      entries.sort((a, b) => String(b.record.createdAt).localeCompare(String(a.record.createdAt)));
      res.status(200).json({ ok: true, entries });
      return;
    }

    if (req.method === 'PATCH') {
      if (!(await isAdminLive(req))) {
        res.status(401).json({ error: 'Senha do CRM incorreta.' });
        return;
      }
      const { id, patch, note, client } = readBody(req);
      const current = parse(await redis(['HGET', HASH, id]));
      if (!current) {
        res.status(404).json({ error: 'Proposta não encontrada.' });
        return;
      }
      const record = { ...current.record, ...(patch || {}) };
      if (patch && patch.reservation) record.reservation = { ...current.record.reservation, ...patch.reservation };
      if (note) record.activity = [...(current.record.activity || []), note];
      record.syncedAt = nowIso();
      // ação que o corretor precisa ver (o sino dele): etapa, contraproposta, sinal, situação
      const visible = patch && ['stage', 'counter', 'reservation', 'status', 'lostReason'].some((k) => k in patch);
      if (visible) {
        record.adminUpdatedAt = record.syncedAt;
        record.adminAction = (note && note.text) || 'Proposta atualizada pela construtora';
      }
      const saved = { ...current, record };
      if (client && typeof client === 'object') {
        saved.client = { ...(current.client || {}), ...client, id: (current.client && current.client.id) || client.id };
        saved.clientEditedAt = nowIso();
      }
      await redis(['HSET', HASH, id, JSON.stringify(saved)]);
      if (patch && patch.stage && patch.stage !== current.record.stage) await syncTable(record, patch.stage);
      if (visible && current.ownerEmail) await notifyBroker(current.ownerEmail, `${record.adminAction} · ${record.number}`, `${record.adminAction}.\n${who(saved)}`);
      res.status(200).json({ ok: true, entry: saved });
      return;
    }

    if (req.method === 'DELETE') {
      if (!(await isAdminLive(req))) {
        res.status(401).json({ error: 'Senha do CRM incorreta.' });
        return;
      }
      const body = readBody(req) || {};
      let ids = req.query.id ? [String(req.query.id)] : Array.isArray(body.ids) ? body.ids.map(String) : [];
      if (body.all) {
        if (body.confirm !== 'APAGAR') {
          res.status(400).json({ error: 'Para apagar tudo, confirme com APAGAR.' });
          return;
        }
        const flat = (await redis(['HGETALL', HASH])) || [];
        ids = flat.filter((_, i) => i % 2 === 0);
      }
      ids = ids.filter(Boolean).slice(0, 2000);
      if (!ids.length) {
        res.status(200).json({ ok: true, removed: 0 });
        return;
      }
      const rows = await redis(['HMGET', HASH, ...ids]);
      const removed = rows.map(parse).filter(Boolean);
      await redis(['HDEL', HASH, ...ids]);
      const stamp = nowIso();
      await redis(['HSET', DELETED, ...ids.flatMap((id) => [id, stamp])]);
      // devolve à venda as unidades que essas propostas reservaram/venderam pelo CRM
      for (const entry of removed) {
        const r = entry.record;
        if (!r || !r.unitId) continue;
        try {
          await setUnitStatus(r.development || 'absoluto', r.unitId, 'disponivel', { onlyFrom: ['reservado', 'vendido'], requireCrm: true, reason: `proposta ${r.number} excluída` });
        } catch {
          /* tabela ainda não configurada */
        }
      }
      res.status(200).json({ ok: true, removed: removed.length });
      return;
    }

    res.setHeader('Allow', 'GET, POST, PATCH, DELETE');
    res.status(405).json({ error: 'Método não permitido.' });
  } catch (error) {
    res.status(500).json({ error: String((error && error.message) || error) });
  }
}
