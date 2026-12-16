// Retorno das plataformas de assinatura: quando o contrato é finalizado, a proposta é atualizada no CRM.
//   D4Sign  envia POST form-urlencoded: uuid, type_post (1 = documento finalizado, 3 = cancelado, 4 = assinado por um signatário), email
//   DocuSign (Connect, JSON): { event: 'envelope-completed' | 'envelope-declined' | 'envelope-voided', data: { envelopeId } }
import { CRM_HASH, hasRedis, nowIso, parse, readBody, redis } from './_lib/redis.js';
import { SIGN_INDEX, webhookToken } from './sign.js';

export default async function handler(req, res) {
  if (req.query.token !== webhookToken()) {
    res.status(401).json({ error: 'token inválido' });
    return;
  }
  if (!hasRedis() || req.method !== 'POST') {
    res.status(200).json({ ok: true });
    return;
  }
  const body = readBody(req);
  let docId = null;
  let status = null;
  let note = null;
  if (req.query.provider === 'docusign') {
    docId = body.data && body.data.envelopeId;
    const map = { 'envelope-completed': 'assinado', 'envelope-declined': 'recusado', 'envelope-voided': 'cancelado' };
    status = map[body.event] || null;
    note = status ? `DocuSign: ${body.event}` : null;
  } else {
    docId = body.uuid;
    const type = String(body.type_post || '');
    if (type === '1') status = 'assinado';
    else if (type === '3') status = 'cancelado';
    note = type === '4' ? `D4Sign: ${body.email || 'signatário'} assinou` : status ? `D4Sign: documento ${status}` : null;
  }
  if (!docId) {
    res.status(200).json({ ok: true });
    return;
  }
  const recordId = await redis(['HGET', SIGN_INDEX, String(docId)]);
  const entry = recordId && parse(await redis(['HGET', CRM_HASH, recordId]));
  if (entry && (status || note)) {
    const record = { ...entry.record };
    if (status) record.signature = { ...(record.signature || {}), status, signedAt: status === 'assinado' ? nowIso() : record.signature?.signedAt || null };
    if (status === 'assinado' && record.stage !== 'vendida' && record.stage !== 'perdida') record.stage = 'contrato';
    if (note) record.activity = [...(record.activity || []), { at: nowIso(), by: 'Assinatura eletrônica', text: note }];
    record.syncedAt = nowIso();
    await redis(['HSET', CRM_HASH, record.id, JSON.stringify({ ...entry, record })]);
  }
  res.status(200).json({ ok: true });
}
