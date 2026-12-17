// Leitura mecânica (sem IA) da tabela de vendas da construtora — versão do servidor.
// Mesma regra de src/comercial/tableImport.ts: cada linha com número de unidade conhecida vira
// { id, status, price }; o preço é o maior valor em reais da linha ("R$ 684mil", "R$ 1.165mi", "674.000,00").

const MONEY = /(?:R\$\s*)?\d+(?:[.,]\d+)*\s*(?:mil|mi|milh(?:ão|ões))\b|(?:R\$\s*)?\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|(?:R\$\s*)\d+(?:,\d{1,2})?|\b\d{5,7}(?:,\d{1,2})?\b/gi;
const UNIT_CELL = /^(?:apto\.?|apt\.?|apartamento|unidade|un\.?|loft|studio|sala|n[ºo°]\.?)?\s*(\d{3,4})(?:\s*[-–]\s*\D.*)?$/i;

function parseMoney(raw) {
  const numeric = String(raw).replace(/[^\d,.]/g, '');
  let normalized = numeric;
  if (numeric.includes(',')) normalized = numeric.replace(/\./g, '').replace(',', '.');
  else if (/\.\d{3}(\.|$)/.test(numeric)) normalized = numeric.replace(/\./g, '');
  const value = Number(normalized);
  return Number.isFinite(value) ? Math.round(value) : 0;
}

export function moneyValue(raw) {
  const t = String(raw).replace(/R\$/i, '').trim().toLowerCase();
  const short = t.match(/^([\d.,]+)\s*(mil|mi|milh)/);
  if (short) {
    if (short[2] === 'mil') return Math.round(Number(short[1].replace(/\./g, '').replace(',', '.')) * 1000);
    return Math.round(Number(short[1].replace(',', '.')) * 1_000_000);
  }
  return parseMoney(t);
}

function statusOf(text) {
  const t = text.toLowerCase();
  if (/vendid|\bvend\b|permut/.test(t)) return 'vendido';
  if (/reservad|\breserva\b|bloquead/.test(t)) return 'reservado';
  if (/dispon|\blivre\b|à venda|a venda/.test(t)) return 'disponivel';
  return undefined;
}

export function parseTableText(text, knownIds) {
  const byId = new Map();
  if (knownIds) text = text.replace(/(^|\s)(\d{3,4})(?=\s+\d{2}(?:[,.]\d+)?\s)/g, (m, sp, id) => (knownIds.has(id) ? `\n${id}` : m));
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const cells = line.split(/\s*[;\t|]\s*|,(?=\s*[A-Za-zÀ-ú"])/).map((c) => c.replace(/^"|"$/g, '').trim());
    const segments = [];
    cells.forEach((cell, i) => {
      const m = cell.match(UNIT_CELL);
      if (m && (!knownIds || knownIds.has(m[1]))) segments.push({ id: m[1], rest: '' });
      else if (segments.length) segments[segments.length - 1].rest += ` | ${cell}`;
      else if (i === 0) {
        const lead = cell.match(/^(?:apto\.?\s*|unidade\s*)?(\d{3,4})\s+(.*)$/i);
        if (lead && (!knownIds || knownIds.has(lead[1]))) segments.push({ id: lead[1], rest: lead[2] });
      }
    });
    for (const { id, rest } of segments) {
      const prices = (rest.match(MONEY) || []).map(moneyValue).filter((v) => v >= 50_000);
      const price = prices.length ? Math.max(...prices) : undefined;
      const status = statusOf(rest) ?? (price ? 'disponivel' : undefined);
      if (!byId.has(id)) byId.set(id, { id, status, price });
    }
  }
  return [...byId.values()];
}

/** Texto de um PDF, uma linha por linha da tabela (células separadas por " | "). */
export async function pdfToText(bytes) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  // worker no mesmo processo (a Vercel não precisa empacotar o arquivo do worker separado)
  if (!globalThis.pdfjsWorker) globalThis.pdfjsWorker = await import('pdfjs-dist/legacy/build/pdf.worker.mjs');
  const task = pdfjs.getDocument({ data: new Uint8Array(bytes), disableFontFace: true, useSystemFonts: false, isEvalSupported: false });
  const doc = await task.promise;
  const lines = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const content = await (await doc.getPage(p)).getTextContent();
    const rows = new Map();
    for (const it of content.items) {
      if (!it.str || !it.str.trim()) continue;
      const y = it.transform[5];
      const key = [...rows.keys()].find((k) => Math.abs(k - y) <= 3) ?? y;
      (rows.get(key) || rows.set(key, []).get(key)).push({ x: it.transform[4], s: it.str.trim() });
    }
    [...rows.entries()].sort((a, b) => b[0] - a[0]).forEach(([, parts]) => lines.push(parts.sort((a, b) => a.x - b.x).map((q) => q.s).join(' | ')));
  }
  await task.destroy();
  return lines.join('\n');
}
