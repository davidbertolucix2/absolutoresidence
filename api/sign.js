// Assinatura eletrônica do contrato pelo CRM (D4Sign ou DocuSign).
//   GET  /api/sign?action=providers                 quais plataformas estão configuradas (x-admin-key)
//   POST /api/sign  { provider, recordId, title, footer, blocks, signers, message }
//        gera o PDF do contrato, envia para assinatura e grava o andamento na proposta   (x-admin-key)
//   GET  /api/sign?action=status&id=<recordId>      consulta a plataforma e atualiza a proposta (x-admin-key)
//   GET  /api/sign?action=download&id=<recordId>&key=<senha>   baixa o PDF assinado
import { createHash } from 'node:crypto';
import { ADMIN_KEY, CRM_HASH, hasRedis, isAdminLive, nowIso, parse, readBody, redis } from './_lib/redis.js';
import { buildPdf } from './_lib/pdf.js';
import { PROVIDERS, providers } from './_lib/sign.js';

export const SIGN_INDEX = 'yes:sign:index';
export const webhookToken = () => process.env.SIGN_WEBHOOK_SECRET || createHash('sha256').update(`yes-sign:${ADMIN_KEY || ''}`).digest('hex').slice(0, 32);

async function getEntry(id) {
  return parse(await redis(['HGET', CRM_HASH, id]));
}
async function saveSignature(entry, signature, note) {
  const record = { ...entry.record, signature: { ...(entry.record.signature || {}), ...signature }, syncedAt: nowIso() };
  if (note) record.activity = [...(record.activity || []), { at: nowIso(), by: 'Assinatura eletrônica', text: note }];
  const saved = { ...entry, record };
  await redis(['HSET', CRM_HASH, record.id, JSON.stringify(saved)]);
  return saved;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const admin = (await isAdminLive(req)) || (req.query.key && ADMIN_KEY && req.query.key === ADMIN_KEY);
  if (!admin) {
    res.status(401).json({ error: 'Senha do CRM incorreta.' });
    return;
  }
  if (req.method === 'GET' && req.query.action === 'providers') {
    res.status(200).json({ ok: true, providers: providers(), crm: hasRedis() });
    return;
  }
  if (!hasRedis()) {
    res.status(501).json({ error: 'Ative o banco do CRM (Upstash) antes da assinatura eletrônica.' });
    return;
  }
  try {
    if (req.method === 'POST') {
      const body = readBody(req);
      const provider = PROVIDERS[body.provider];
      if (!provider || !providers()[body.provider]) {
        res.status(400).json({ error: `${body.provider === 'docusign' ? 'DocuSign' : 'D4Sign'} ainda não configurado na Vercel.` });
        return;
      }
      const entry = await getEntry(String(body.recordId || ''));
      if (!entry) {
        res.status(404).json({ error: 'Proposta não está no CRM online.' });
        return;
      }
      const signers = (body.signers || []).filter((s) => s && s.email && s.name).slice(0, 10);
      if (!signers.length) {
        res.status(400).json({ error: 'Informe ao menos um signatário com nome e e-mail.' });
        return;
      }
      const blocks = Array.isArray(body.blocks) ? body.blocks : [];
      // linhas de assinatura com âncoras invisíveis para o DocuSign posicionar cada assinatura
      blocks.push({ type: 'h', text: 'Assinaturas' });
      signers.forEach((s, i) => blocks.push({ type: 'sig', text: `${s.name}\n${s.label || s.role || ''}`.trim(), anchor: `[[ass${i + 1}]]` }));
      const pdf = buildPdf({ title: String(body.title || 'Contrato'), footer: String(body.footer || ''), blocks });
      const host = req.headers['x-forwarded-host'] || req.headers.host;
      const webhookUrl = `https://${host}/api/sign-webhook?provider=${body.provider}&token=${webhookToken()}`;
      const sent = await provider.send({ pdf, name: `${String(body.title || 'Contrato').slice(0, 90)}.pdf`, signers, message: body.message, webhookUrl });
      await redis(['HSET', SIGN_INDEX, sent.docId, entry.record.id]);
      const saved = await saveSignature(
        entry,
        { provider: body.provider, docId: sent.docId, status: 'enviado', sentAt: nowIso(), signedAt: null, signers: signers.map((s) => ({ name: s.name, email: s.email, role: s.role || '' })) },
        `Contrato enviado para assinatura via ${body.provider === 'docusign' ? 'DocuSign' : 'D4Sign'} (${signers.map((s) => s.email).join(', ')})`,
      );
      res.status(200).json({ ok: true, entry: saved });
      return;
    }

    if (req.method === 'GET') {
      const entry = await getEntry(String(req.query.id || ''));
      const sig = entry && entry.record.signature;
      if (!sig || !sig.docId) {
        res.status(404).json({ error: 'Esta proposta ainda não foi enviada para assinatura.' });
        return;
      }
      const provider = PROVIDERS[sig.provider];
      if (req.query.action === 'status') {
        const st = await provider.status(sig.docId);
        let saved = entry;
        if (st.status !== sig.status) saved = await saveSignature(entry, { status: st.status, signedAt: st.status === 'assinado' ? nowIso() : sig.signedAt }, `Assinatura: ${st.status}`);
        res.status(200).json({ ok: true, status: st.status, raw: st.raw, entry: saved });
        return;
      }
      if (req.query.action === 'download') {
        const file = await provider.download(sig.docId);
        if (file.url) {
          res.writeHead(302, { Location: file.url });
          res.end();
          return;
        }
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${entry.record.number}-assinado.pdf"`);
        res.status(200).send(file.pdf);
        return;
      }
    }
    res.status(400).json({ error: 'Ação desconhecida.' });
  } catch (error) {
    res.status(502).json({ error: String((error && error.message) || error) });
  }
}
