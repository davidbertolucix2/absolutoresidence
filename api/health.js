// Diagnóstico do banco: GET /api/health  (com ?key=<senha do CRM>&test=1 grava e lê um registro de teste)
import { ADMIN_KEY, backend, nowIso, redis } from './_lib/redis.js';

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
    } catch (error) {
      out.test = { ok: false, error: String(error && error.message ? error.message : error) };
    }
  }
  if (req.query.probe && ADMIN_KEY && req.query.key === ADMIN_KEY && out.backend === 'blob') {
    const { get, head } = await import('@vercel/blob');
    const path = `kv/${String(req.query.probe).replace(/[^\w.:-]/g, '_')}.json`;
    try {
      const g = await get(path, { access: 'private', useCache: false });
      const h = await head(path).catch((e) => ({ error: String(e.message) }));
      out.probe = { path, getEtag: g && g.blob && g.blob.etag, headEtag: h && (h.etag || h.error), size: g && g.blob && g.blob.size, keys: g && g.blob ? Object.keys(g.blob) : null };
    } catch (e) {
      out.probe = { error: String(e.message) };
    }
  }
  res.status(200).json(out);
}
