// Diagnóstico do banco: GET /api/health  (com ?key=<senha do CRM>&test=1 grava e lê um registro de teste)
import { ADMIN_KEY, backend, nowIso, redis } from './_lib/redis.js';
import { blobDebug } from './_lib/blob-kv.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const out = { backend: backend(), adminKey: Boolean(ADMIN_KEY), at: nowIso() };
  if (req.query.test && ADMIN_KEY && req.query.key === ADMIN_KEY && out.backend !== 'none') {
    try {
      const stamp = nowIso();
      const t0 = Date.now();
      await redis(['SET', 'yes:health', stamp]);
      const t1 = Date.now();
      const back = await redis(['GET', 'yes:health']);
      out.test = { ok: back === stamp, writeMs: t1 - t0, readMs: Date.now() - t1 };
      // segunda rodada: grava de novo e confere na hora (pega cache velho)
      const stamp2 = `${stamp}#2`;
      await redis(['SET', 'yes:health', stamp2]);
      out.test.ok2 = (await redis(['GET', 'yes:health'])) === stamp2;
      out.test.expected = stamp2;
      if (out.backend === 'blob') out.debug = await blobDebug('yes:health');
    } catch (error) {
      out.test = { ok: false, error: String(error && error.message ? error.message : error) };
    }
    if (out.backend === 'blob' && !out.debug) out.debug = await blobDebug('yes:health').catch((e) => String(e));
  }
  res.status(200).json(out);
}
