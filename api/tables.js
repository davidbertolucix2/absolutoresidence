// Tabela de vendas ao vivo de cada empreendimento.
//   GET  /api/tables?dev=absoluto            pública: preço e situação de cada unidade + CUB vigente
//   GET  /api/tables?dev=absoluto&log=1      gestão: histórico de alterações          (x-admin-key)
//   POST /api/tables                         gestão: alterações                        (x-admin-key)
//        { dev, action: 'set', changes: { '601': { status, price } } }
//        { dev, action: 'reajuste', pct, kind?, floors?, status? }
//        { dev, action: 'cub', cub }          novo CUB/SC → reajusta pela variação sobre o CUB anterior
//        { dev, action: 'import', rows: [{ id, status, price }] }   planilha da construtora (CSV)
//        { action: 'config', autoEnabled, autoPct }                 valorização automática mensal
import { hasRedis, isAdmin, readBody } from './_lib/redis.js';
import { STATUSES, applyPct, getConfig, getLog, getTable, saveConfig, saveTable } from './_lib/tables.js';

const DEVS = ['absoluto', 'prime'];
const brl = (v) => `R$ ${Math.round(v).toLocaleString('pt-BR')}`;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!hasRedis()) {
    res.status(501).json({ error: 'Tabela ao vivo sem banco: conecte o Vercel Blob (BLOB_READ_WRITE_TOKEN) ou o Upstash na Vercel.' });
    return;
  }
  try {
    if (req.method === 'GET') {
      const dev = String(req.query.dev || 'absoluto');
      if (!DEVS.includes(dev)) {
        res.status(404).json({ error: 'Empreendimento desconhecido.' });
        return;
      }
      if (req.query.log) {
        if (!isAdmin(req)) {
          res.status(401).json({ error: 'Senha do CRM incorreta.' });
          return;
        }
        res.status(200).json({ ok: true, log: await getLog(dev), config: await getConfig() });
        return;
      }
      const [table, config] = await Promise.all([getTable(dev), getConfig()]);
      // site e área do corretor: cache de 1 min na Vercel (poucas leituras no banco gratuito); a gestão pede &fresh
      if (!req.query.fresh) res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
      res.status(200).json({ ok: true, units: table.units, updatedAt: table.updatedAt, source: table.source || null, cub: config.cub, autoEnabled: config.autoEnabled, autoPct: config.autoPct });
      return;
    }

    if (req.method !== 'POST') {
      res.setHeader('Allow', 'GET, POST');
      res.status(405).json({ error: 'Método não permitido.' });
      return;
    }
    if (!isAdmin(req)) {
      res.status(401).json({ error: 'Senha do CRM incorreta.' });
      return;
    }
    const body = readBody(req);
    const config = await getConfig();

    if (body.action === 'config') {
      const next = { ...config, autoEnabled: Boolean(body.autoEnabled), autoPct: Number(body.autoPct) || 0 };
      await saveConfig(next);
      res.status(200).json({ ok: true, config: next });
      return;
    }

    const dev = String(body.dev || 'absoluto');
    if (!DEVS.includes(dev)) {
      res.status(400).json({ error: 'Empreendimento desconhecido.' });
      return;
    }
    const table = await getTable(dev);
    let log;

    if (body.action === 'set' || body.action === 'import') {
      const changes = body.action === 'set' ? body.changes || {} : Object.fromEntries((body.rows || []).map((r) => [String(r.id), r]));
      const lines = [];
      for (const [id, change] of Object.entries(changes)) {
        const row = table.units[id] || (table.units[id] = { status: 'disponivel', price: null });
        const before = `${row.status} ${row.price != null ? brl(row.price) : '—'}`;
        if (change.status && STATUSES.includes(change.status)) row.status = change.status;
        if (change.price !== undefined && change.price !== null && change.price !== '') {
          const price = Number(change.price);
          if (Number.isFinite(price) && price > 0) row.price = Math.round(price);
        }
        const after = `${row.status} ${row.price != null ? brl(row.price) : '—'}`;
        if (before !== after) lines.push(`${id}: ${before} → ${after}`);
      }
      if (body.action === 'import' && body.source) table.source = String(body.source).slice(0, 120);
      log = { by: 'gestão', text: `${body.action === 'import' ? `Tabela nova${body.source ? ` (${String(body.source).slice(0, 80)})` : ''}` : 'Edição manual'}: ${lines.length} unidade(s). ${lines.slice(0, 12).join('; ')}${lines.length > 12 ? '…' : ''}` };
    } else if (body.action === 'reajuste') {
      const pct = Number(body.pct);
      if (!Number.isFinite(pct) || Math.abs(pct) > 50) {
        res.status(400).json({ error: 'Percentual inválido.' });
        return;
      }
      const count = applyPct(table, pct, { dev, kind: body.kind || null, floors: body.floors || null, status: body.status || null });
      log = { by: 'gestão', text: `Reajuste de ${pct.toLocaleString('pt-BR')}% em ${count} unidade(s)${body.kind ? ` (${body.kind})` : ''}.` };
    } else if (body.action === 'cub') {
      const cub = Number(body.cub);
      if (!Number.isFinite(cub) || cub <= 0) {
        res.status(400).json({ error: 'Informe o CUB/SC em reais por m².' });
        return;
      }
      const previous = config.cub;
      let count = 0;
      let pct = 0;
      if (previous && body.apply !== false) {
        pct = (cub / previous - 1) * 100;
        count = applyPct(table, pct, { dev, step: 1 });
      }
      await saveConfig({ ...config, cub, cubDate: new Date().toISOString().slice(0, 10) });
      log = {
        by: 'gestão',
        text: previous
          ? `CUB/SC ${previous.toLocaleString('pt-BR')} → ${cub.toLocaleString('pt-BR')} (${pct.toFixed(2).replace('.', ',')}%): ${count} unidade(s) corrigida(s).`
          : `CUB/SC de referência definido: R$ ${cub.toLocaleString('pt-BR')}/m².`,
      };
    } else {
      res.status(400).json({ error: 'Ação desconhecida.' });
      return;
    }

    await saveTable(dev, table, log);
    res.status(200).json({ ok: true, units: table.units, updatedAt: table.updatedAt, log });
  } catch (error) {
    res.status(500).json({ error: String((error && error.message) || error) });
  }
}
