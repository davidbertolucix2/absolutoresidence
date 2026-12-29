// Tabela de vendas por empreendimento: preço e situação (disponível, reservado, vendido) de cada unidade.
// Atualizada de forma mecânica: pela gestão (edição, reajuste %, CUB, importação de planilha),
// pelo CRM (reserva assinada → reservado; venda fechada → vendido; perdida → disponível)
// e pelo agendamento mensal de valorização (api/cron.js). Sem IA em nenhum passo.
import { redis, parse, nowIso } from './redis.js';
import seedAbsoluto from './seed-absoluto.js';
import seedPrime from './seed-prime.js';

const SEEDS = { absoluto: seedAbsoluto, prime: seedPrime };
export const TABLE_KEY = (dev) => `yes:tables:${dev}`;
export const LOG_KEY = (dev) => `yes:tables:${dev}:log`;
export const CONFIG_KEY = 'yes:tables:config';
export const STATUSES = ['disponivel', 'reservado', 'vendido'];

export const DEFAULT_CONFIG = { autoEnabled: false, autoPct: 0, cub: null, cubDate: null, lastRun: null };

export async function getConfig() {
  return { ...DEFAULT_CONFIG, ...(parse(await redis(['GET', CONFIG_KEY])) || {}) };
}
export async function saveConfig(config) {
  await redis(['SET', CONFIG_KEY, JSON.stringify(config)]);
}

export async function getTable(dev) {
  const saved = parse(await redis(['GET', TABLE_KEY(dev)]));
  if (saved) return saved;
  const seed = SEEDS[dev];
  if (!seed) return { units: {}, updatedAt: null, source: 'vazia' };
  return { units: JSON.parse(JSON.stringify(seed.units)), updatedAt: null, source: seed.source };
}

export async function saveTable(dev, table, log) {
  table.updatedAt = nowIso();
  await redis(['SET', TABLE_KEY(dev), JSON.stringify(table)]);
  if (log) {
    await redis(['LPUSH', LOG_KEY(dev), JSON.stringify({ at: table.updatedAt, ...log })]);
    await redis(['LTRIM', LOG_KEY(dev), '0', '299']);
  }
  return table;
}

export async function getLog(dev) {
  const rows = (await redis(['LRANGE', LOG_KEY(dev), '0', '99'])) || [];
  return rows.map(parse).filter(Boolean);
}

/** Tipologia pela posição (Absoluto: 11º = lofts; finais 01 e 06 = 2 dormitórios; meio = studios). */
export function kindOfUnit(dev, id) {
  if (dev !== 'absoluto') return null;
  const n = Number(id);
  const floor = Math.floor(n / 100);
  const pos = n % 100;
  if (floor === 11) return 'loft';
  return pos === 1 || pos === 6 ? 'apto' : 'studio';
}

const round = (value, step) => Math.round(value / step) * step;

/** Reajusta em pct% as unidades não vendidas que passam no filtro. Arredonda para R$ 1.000. */
export function applyPct(table, pct, filter = {}) {
  let count = 0;
  for (const [id, row] of Object.entries(table.units)) {
    if (row.status === 'vendido' || row.price == null) continue;
    if (filter.status && row.status !== filter.status) continue;
    if (filter.ids && !filter.ids.includes(id)) continue;
    if (filter.floors && !filter.floors.includes(Math.floor(Number(id) / 100))) continue;
    if (filter.kind && kindOfUnit(filter.dev, id) !== filter.kind) continue;
    row.price = round(row.price * (1 + pct / 100), filter.step || 1000);
    count++;
  }
  return count;
}

/** Muda a situação de uma unidade; devolve true se mudou. `onlyFrom` limita a mudança (ex.: só se estava disponível). */
export async function setUnitStatus(dev, unitId, status, { onlyFrom, by = 'crm', reason = '', requireCrm = false } = {}) {
  if (!SEEDS[dev] && !parse(await redis(['GET', TABLE_KEY(dev)]))) return false;
  const table = await getTable(dev);
  const row = table.units[unitId];
  if (!row || row.status === status) return false;
  if (onlyFrom && !onlyFrom.includes(row.status)) return false;
  if (requireCrm && !row.crmAt) return false; // só desfaz o que o próprio CRM marcou
  const from = row.status;
  row.status = status;
  // marca a origem: a sincronização com o Drive não desfaz reserva/venda feita no CRM
  if (by === 'crm' && status !== 'disponivel') row.crmAt = nowIso();
  else delete row.crmAt;
  await saveTable(dev, table, { by, text: `Unidade ${unitId}: ${from} → ${status}${reason ? ` (${reason})` : ''}` });
  return true;
}
