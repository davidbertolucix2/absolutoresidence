// Valorização automática mensal (Vercel Cron, dia 1 às 09:00 UTC — ver vercel.json).
// Se a gestão ligou a valorização automática, aplica o % configurado às unidades não vendidas
// de todos os empreendimentos com tabela. Roda no máximo uma vez por mês.
import { hasRedis } from './_lib/redis.js';
import { applyPct, getConfig, getTable, saveConfig, saveTable } from './_lib/tables.js';

const DEVS = ['absoluto'];

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.authorization !== `Bearer ${secret}`) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }
  if (!hasRedis()) {
    res.status(200).json({ ok: false, skipped: 'sem banco' });
    return;
  }
  const config = await getConfig();
  const month = new Date().toISOString().slice(0, 7);
  if (!config.autoEnabled || !config.autoPct) {
    res.status(200).json({ ok: true, skipped: 'valorização automática desligada' });
    return;
  }
  if (config.lastRun === month && !req.query.force) {
    res.status(200).json({ ok: true, skipped: `já aplicada em ${month}` });
    return;
  }
  const result = {};
  for (const dev of DEVS) {
    const table = await getTable(dev);
    const count = applyPct(table, config.autoPct, { dev });
    await saveTable(dev, table, { by: 'automático', text: `Valorização mensal de ${String(config.autoPct).replace('.', ',')}% em ${count} unidade(s) (${month}).` });
    result[dev] = count;
  }
  await saveConfig({ ...config, lastRun: month });
  res.status(200).json({ ok: true, month, result });
}
