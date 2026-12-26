// Tabela de vendas ao vivo de cada empreendimento.
//   GET  /api/tables?dev=absoluto            pública: preço e situação de cada unidade + CUB vigente
//   GET  /api/tables?dev=absoluto&log=1      gestão: histórico de alterações          (x-admin-key)
//   POST /api/tables                         gestão: alterações                        (x-admin-key)
//        { dev, action: 'set', changes: { '601': { status, price } } }
//        { dev, action: 'reajuste', pct, kind?, floors?, status? }
//        { dev, action: 'cub', cub }          novo CUB/SC → reajusta pela variação sobre o CUB anterior
//        { dev, action: 'import', rows: [{ id, status, price }] }   planilha da construtora (CSV)
//        { action: 'config', autoEnabled, autoPct }                 valorização automática mensal
//        { dev, action: 'drive-sync' }                              ler agora a tabela do Drive
//        { action: 'drive-pause', paused }                          pausar/retomar a leitura automática do Drive
//        { dev, action: 'promo', ids: ['601'], amount: 100000, until: '2027-01-31' }   promoção (R$ a menos) até a data
//        { dev, action: 'promo-clear', ids: ['601'] }                                  encerra a promoção
// A tabela do Drive é conferida sozinha a cada 15 minutos (quando alguém abre o site/CRM) e todo dia pelo cron.
import { hasRedis, isAdminLive, readBody } from './_lib/redis.js';
import { STATUSES, applyPct, getConfig, getLog, getTable, saveConfig, saveTable } from './_lib/tables.js';
import { getSyncState, syncFromDrive, syncIfStale } from './_lib/drive-sync.js';

/** Confere o Drive sem atrasar demais a resposta (no máximo 8 s; se passar, segue com a tabela atual). */
async function quickSync(dev) {
  if (dev !== 'absoluto') return;
  try {
    await Promise.race([syncIfStale(dev), new Promise((resolve) => setTimeout(resolve, 8000))]);
  } catch {
    /* a tabela atual continua valendo; o erro aparece no estado da sincronização */
  }
}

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
        if (!(await isAdminLive(req))) {
          res.status(401).json({ error: 'Senha do CRM incorreta.' });
          return;
        }
        res.status(200).json({ ok: true, log: await getLog(dev), config: await getConfig(), drive: await getSyncState() });
        return;
      }
      await quickSync(dev);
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
    if (!(await isAdminLive(req))) {
      res.status(401).json({ error: 'Senha do CRM incorreta.' });
      return;
    }
    const body = readBody(req);
    const config = await getConfig();

    if (body.action === 'drive-sync') {
      const result = await syncFromDrive(String(body.dev || 'absoluto'), { force: true });
      res.status(result.ok ? 200 : 422).json({ ...result, drive: await getSyncState() });
      return;
    }
    if (body.action === 'drive-pause') {
      const state = await getSyncState();
      const { redis: r } = await import('./_lib/redis.js');
      await r(['SET', 'yes:tables:drive-sync', JSON.stringify({ ...state, paused: Boolean(body.paused) })]);
      res.status(200).json({ ok: true, drive: { ...state, paused: Boolean(body.paused) } });
      return;
    }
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
        if (change.status && STATUSES.includes(change.status)) {
          if (row.status !== change.status) delete row.crmAt; // decisão manual da gestão vale sobre a do CRM
          row.status = change.status;
        }
        if (change.price !== undefined && change.price !== null && change.price !== '') {
          const price = Number(change.price);
          if (Number.isFinite(price) && price > 0) row.price = Math.round(price);
        }
        const after = `${row.status} ${row.price != null ? brl(row.price) : '—'}`;
        if (before !== after) lines.push(`${id}: ${before} → ${after}`);
      }
      if (body.action === 'import' && body.source) table.source = String(body.source).slice(0, 120);
      log = { by: 'gestão', text: `${body.action === 'import' ? `Tabela nova${body.source ? ` (${String(body.source).slice(0, 80)})` : ''}` : 'Edição manual'}: ${lines.length} unidade(s). ${lines.slice(0, 12).join('; ')}${lines.length > 12 ? '…' : ''}` };
    } else if (body.action === 'promo' || body.action === 'promo-clear') {
      const ids = (Array.isArray(body.ids) ? body.ids : []).map(String).filter((id) => table.units[id]);
      if (!ids.length) {
        res.status(400).json({ error: 'Marque as unidades da promoção.' });
        return;
      }
      if (body.action === 'promo') {
        const amount = Math.round(Number(body.amount));
        const until = String(body.until || '');
        if (!(amount > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(until)) {
          res.status(400).json({ error: 'Informe o valor do desconto e a data de término.' });
          return;
        }
        for (const id of ids) table.units[id].promo = { amount, until, at: new Date().toISOString() };
        log = { by: 'gestão', text: `Promoção de ${brl(amount)} a menos até ${until.split('-').reverse().join('/')}: ${ids.join(', ')}.` };
      } else {
        for (const id of ids) delete table.units[id].promo;
        log = { by: 'gestão', text: `Promoção encerrada: ${ids.join(', ')}.` };
      }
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
