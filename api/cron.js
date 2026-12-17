// Agendamento diário (Vercel Cron, 09:00 UTC — ver vercel.json):
// 1) confere a tabela de vendas no Drive e atualiza o sistema se o arquivo mudou;
// 2) valorização automática mensal: se a gestão ligou, aplica o % configurado às unidades não vendidas
//    (no máximo uma vez por mês).
import { hasRedis } from './_lib/redis.js';
import { applyPct, getConfig, getTable, saveConfig, saveTable } from './_lib/tables.js';
import { getSyncState, syncFromDrive } from './_lib/drive-sync.js';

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
  let drive = null;
  try {
    drive = (await getSyncState()).paused ? { skipped: 'pausada' } : await syncFromDrive('absoluto');
  } catch (error) {
    drive = { ok: false, error: String(error && error.message ? error.message : error) };
  }
  const config = await getConfig();
  const month = new Date().toISOString().slice(0, 7);
  if (!config.autoEnabled || !config.autoPct) {
    res.status(200).json({ ok: true, drive, skipped: 'valorização automática desligada' });
    return;
  }
  if (config.lastRun === month && !req.query.force) {
    res.status(200).json({ ok: true, drive, skipped: `já aplicada em ${month}` });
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
  res.status(200).json({ ok: true, drive, month, result });
}
