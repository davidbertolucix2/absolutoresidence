// Sincronização automática da tabela de vendas com o Drive da construtora (sem IA).
//
// A administração da YES continua fazendo como hoje: salva o PDF/planilha da tabela na pasta do
// Drive ("MM.AAAA TABELA DE VENDAS - ABSOLUTO.pdf"). O sistema procura o arquivo mais recente, e se
// ele mudou (conteúdo diferente do último lido), lê unidade, preço e situação e atualiza a tabela
// do CRM, da área do corretor e do site.
//
// Regras:
// - unidade que está no arquivo → disponível com o preço do arquivo (ou a situação escrita nele);
// - unidade que não está no arquivo → vendida (a tabela da YES só lista o que está à venda);
// - reserva ou venda feita no CRM não é desfeita pelo arquivo (fica o aviso no histórico);
// - se o arquivo não for reconhecido (poucas unidades, preços fora do normal), nada muda e fica o aviso.
import { createHash } from 'node:crypto';
import { nowIso, parse, redis } from './redis.js';
import { getTable, saveTable } from './tables.js';
import { parseTableText, pdfToText } from './table-parse.js';

export const DRIVE_ROOT = '1iK9-QZ55adlVK46H233cpEoIp_W4E7tv';
export const SYNC_KEY = 'yes:tables:drive-sync';
const FOLDERS = { absoluto: DRIVE_ROOT };
const decode = (s) => s.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

export async function getSyncState() {
  return parse(await redis(['GET', SYNC_KEY])) || {};
}
async function saveSyncState(state) {
  await redis(['SET', SYNC_KEY, JSON.stringify(state)]);
}

/** Arquivos da pasta pública do Drive (nome e id), pela visualização incorporada. */
async function listFolder(folder) {
  const html = await (await fetch(`https://drive.google.com/embeddedfolderview?id=${folder}`, { headers: { 'user-agent': 'Mozilla/5.0' } })).text();
  const out = [];
  for (const chunk of html.split('class="flip-entry"').slice(1)) {
    const id = chunk.match(/id="entry-([\w-]+)"/)?.[1];
    const title = chunk.match(/class="flip-entry-title"[^>]*>([\s\S]*?)<\/div>/)?.[1];
    if (id && title && !/\/folders\//.test(chunk.match(/href="([^"]+)"/)?.[1] || '')) out.push({ id, name: decode(title.trim()) });
  }
  return out;
}

const order = (name) => {
  const m = name.match(/(\d{1,2})[._-](\d{4})/);
  return m ? Number(m[2]) * 100 + Number(m[1]) : 0;
};

/** Escolhe a tabela mais recente pelo "MM.AAAA" no nome. */
export function pickTable(files) {
  return files.filter((f) => /tabela/i.test(f.name) && /\.(pdf|csv|txt)$/i.test(f.name)).sort((a, b) => order(b.name) - order(a.name))[0] || null;
}

async function download(id) {
  const res = await fetch(`https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`, { headers: { 'user-agent': 'Mozilla/5.0' }, redirect: 'follow' });
  const type = res.headers.get('content-type') || '';
  if (!res.ok || /text\/html/.test(type)) throw new Error('o Drive não liberou o arquivo');
  return Buffer.from(await res.arrayBuffer());
}

/** Aplica as linhas lidas na tabela. Devolve { changes, warnings }. Exportada para testes. */
export function applyRows(table, rows, { since } = {}) {
  const listed = new Map(rows.map((r) => [r.id, r]));
  const changes = [];
  const warnings = [];
  for (const [id, unit] of Object.entries(table.units)) {
    const row = listed.get(id);
    // reserva/venda registrada pelo CRM só é desfeita pelo CRM ou por edição manual na tela da tabela
    const crmRecent = Boolean(unit.crmAt);
    let status = row ? row.status || 'disponivel' : 'vendido';
    const price = row && row.price != null ? row.price : unit.price;
    if (crmRecent && unit.status !== 'disponivel' && status === 'disponivel') {
      warnings.push(`${id}: está ${unit.status} no CRM e aparece à venda na tabela do Drive — mantido ${unit.status}`);
      status = unit.status;
    }
    const nextPrice = status === 'vendido' ? null : price;
    if (unit.status !== status || unit.price !== nextPrice) {
      changes.push(`${id}: ${unit.status}${unit.price ? ` ${unit.price}` : ''} → ${status}${nextPrice ? ` ${nextPrice}` : ''}`);
      unit.status = status;
      unit.price = nextPrice;
    }
  }
  return { changes, warnings };
}

/**
 * Confere o Drive e atualiza a tabela se o arquivo mudou.
 * force: lê de novo mesmo sem mudança. Devolve um resumo para a tela e o log.
 */
export async function syncFromDrive(dev = 'absoluto', { force = false } = {}) {
  const folder = FOLDERS[dev];
  if (!folder) return { ok: false, reason: 'empreendimento sem pasta no Drive' };
  const state = await getSyncState();
  const checkedAt = nowIso();
  const file = pickTable(await listFolder(folder));
  if (!file) {
    await saveSyncState({ ...state, checkedAt, error: 'nenhum arquivo de tabela na pasta' });
    return { ok: false, reason: 'nenhum arquivo com “tabela” no nome na pasta do Drive' };
  }
  let bytes;
  let hash;
  let text;
  try {
    bytes = await download(file.id);
    hash = createHash('sha256').update(bytes).digest('hex');
    if (!force && state.hash === hash) {
      await saveSyncState({ ...state, checkedAt, error: null });
      return { ok: true, unchanged: true, file: file.name };
    }
    text = /\.pdf$/i.test(file.name) ? await pdfToText(bytes) : bytes.toString('utf8');
  } catch (e) {
    const error = `não foi possível ler “${file.name}”: ${e && e.message ? e.message : e}`;
    await saveSyncState({ ...state, checkedAt, error });
    return { ok: false, reason: error, file: file.name };
  }
  const table = await getTable(dev);
  const known = new Set(Object.keys(table.units));
  const rows = parseTableText(text, known);
  const bad = rows.filter((r) => r.price != null && (r.price < 100_000 || r.price > 10_000_000));
  if (rows.length < 5 || bad.length) {
    const error = rows.length < 5 ? `arquivo “${file.name}” não reconhecido (${rows.length} unidade(s) lidas)` : `preços fora do normal em ${bad.map((r) => r.id).join(', ')}`;
    await saveSyncState({ ...state, checkedAt, error });
    await redis(['LPUSH', `yes:tables:${dev}:log`, JSON.stringify({ at: checkedAt, by: 'Drive', text: `Tabela do Drive não aplicada: ${error}.` })]);
    return { ok: false, reason: error, file: file.name };
  }
  const { changes, warnings } = applyRows(table, rows, { since: state.syncedAt });
  table.source = file.name.replace(/\.[a-z0-9]+$/i, '');
  const summary = changes.length ? `${changes.length} unidade(s) atualizada(s)` : 'sem mudanças';
  await saveTable(dev, table, {
    by: 'Drive',
    text: `Tabela do Drive (${file.name}): ${summary}.${changes.length ? ` ${changes.slice(0, 12).join('; ')}${changes.length > 12 ? '…' : ''}` : ''}${warnings.length ? ` Atenção: ${warnings.join('; ')}.` : ''}`,
  });
  await saveSyncState({ fileId: file.id, file: file.name, hash, checkedAt, syncedAt: checkedAt, units: rows.length, changes: changes.length, warnings, error: null });
  return { ok: true, file: file.name, units: rows.length, changes, warnings };
}

/** Sincroniza se a última conferência tem mais de `minutes` minutos (chamado ao abrir a tabela). */
export async function syncIfStale(dev = 'absoluto', minutes = 15) {
  const state = await getSyncState();
  if (state.paused) return null;
  if (state.checkedAt && Date.now() - Date.parse(state.checkedAt) < minutes * 60_000) return null;
  return syncFromDrive(dev);
}
