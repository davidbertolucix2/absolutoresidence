// Leitura mecânica (sem IA) da tabela de vendas enviada pela construtora: PDF, Excel ou CSV.
// Cada linha que tiver o número de uma unidade conhecida vira { unidade, situação, preço }.
// O preço é o maior valor em reais da linha (o total da unidade; parcelas e áreas são menores).
import { parseMoney } from './MoneyField';
import type { UnitStatus } from '../data/units';

export type ImportRow = { id: string; status?: UnitStatus; price?: number };

const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs';
const PDFJS_WORKER = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';
const SHEETJS = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/+esm';

const MONEY = /(?:R\$\s*)?\d+(?:[.,]\d+)*\s*(?:mil|mi|milh(?:ão|ões))\b|(?:R\$\s*)?\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|(?:R\$\s*)\d+(?:,\d{1,2})?|\b\d{5,7}(?:,\d{1,2})?\b/gi;

/** Valor em reais, aceitando o formato das tabelas da YES: "R$ 684mil", "R$ 1.165mi", "674.000,00". */
export function moneyValue(raw: string): number {
  const t = raw.replace(/R\$/i, '').trim().toLowerCase();
  const short = t.match(/^([\d.,]+)\s*(mil|mi|milh)/);
  if (short) {
    const digits = short[1];
    if (short[2] === 'mil') return Math.round(Number(digits.replace(/\./g, '').replace(',', '.')) * 1000);
    // milhão: "1.165mi" e "1,165mi" = 1,165 milhão
    return Math.round(Number(digits.replace(',', '.')) * 1_000_000);
  }
  return parseMoney(t);
}
const UNIT_CELL = /^(?:apto\.?|apt\.?|apartamento|unidade|un\.?|loft|studio|sala|n[ºo°]\.?)?\s*(\d{3,4})(?:\s*[-–]\s*\D.*)?$/i;

function statusOf(text: string): UnitStatus | undefined {
  const t = text.toLowerCase();
  if (/vendid|\bvend\b|permut/.test(t)) return 'vendido';
  if (/reservad|\breserva\b|bloquead/.test(t)) return 'reservado';
  if (/dispon|\blivre\b|à venda|a venda/.test(t)) return 'disponivel';
  return undefined;
}

/** Interpreta texto em linhas (CSV, TSV, linhas de PDF com células separadas por |). */
export function parseTableText(text: string, knownIds?: Set<string>): ImportRow[] {
  const byId = new Map<string, ImportRow>();
  // tabela "corrida" numa linha só (texto copiado do PDF): quebra antes de cada número de unidade conhecida
  if (knownIds) text = text.replace(/(^|\s)(\d{3,4})(?=\s+\d{2}(?:[,.]\d+)?\s)/g, (m, sp, id) => (knownIds.has(id) ? `\n${id}` : m));
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const cells = line.split(/\s*[;\t|]\s*|,(?=\s*[A-Za-zÀ-ú"])/).map((c) => c.replace(/^"|"$/g, '').trim());
    // uma linha pode trazer duas tabelas lado a lado (ex.: studios à esquerda, lofts à direita):
    // cada célula com número de unidade abre um trecho próprio
    const segments: { id: string; rest: string }[] = [];
    cells.forEach((cell, i) => {
      const m = cell.match(UNIT_CELL);
      if (m && (!knownIds || knownIds.has(m[1]))) segments.push({ id: m[1], rest: '' });
      else if (segments.length) segments[segments.length - 1].rest += ` | ${cell}`;
      else if (i === 0) {
        // linha sem separadores: "601 52 Apto 2 07-G1 R$ 684mil"
        const lead = cell.match(/^(?:apto\.?\s*|unidade\s*)?(\d{3,4})\s+(.*)$/i);
        if (lead && (!knownIds || knownIds.has(lead[1]))) segments.push({ id: lead[1], rest: lead[2] });
      }
    });
    for (const { id, rest } of segments) {
      const prices = (rest.match(MONEY) || []).map((v) => moneyValue(v)).filter((v) => v >= 50_000);
      const price = prices.length ? Math.max(...prices) : undefined;
      const status = statusOf(rest) ?? (price ? 'disponivel' : undefined);
      if (!byId.has(id)) byId.set(id, { id, status, price });
    }
  }
  return [...byId.values()];
}

async function pdfText(file: File): Promise<string> {
  const pdfjs = await import(/* @vite-ignore */ PDFJS);
  pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const lines: string[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    // agrupa os pedaços de texto pela altura (mesma linha da tabela), da esquerda para a direita
    const rows = new Map<number, { x: number; s: string }[]>();
    for (const item of content.items as { str: string; transform: number[] }[]) {
      if (!item.str || !item.str.trim()) continue;
      const y = Math.round(item.transform[5] / 3) * 3;
      const x = item.transform[4];
      const key = [...rows.keys()].find((k) => Math.abs(k - y) <= 3) ?? y;
      (rows.get(key) || rows.set(key, []).get(key)!).push({ x, s: item.str.trim() });
    }
    [...rows.entries()]
      .sort((a, b) => b[0] - a[0])
      .forEach(([, parts]) => lines.push(parts.sort((a, b) => a.x - b.x).map((p) => p.s).join(' | ')));
  }
  return lines.join('\n');
}

async function sheetText(file: File): Promise<string> {
  const XLSX = await import(/* @vite-ignore */ SHEETJS);
  const wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: 'array' });
  return wb.SheetNames.map((name: string) => XLSX.utils.sheet_to_csv(wb.Sheets[name], { FS: ';', blankrows: false })).join('\n');
}

/** Lê o arquivo enviado e devolve as linhas reconhecidas e o texto bruto (para conferência). */
export async function readTableFile(file: File, knownIds: Set<string>): Promise<{ rows: ImportRow[]; text: string }> {
  const name = file.name.toLowerCase();
  const text = name.endsWith('.pdf') ? await pdfText(file) : /\.(xlsx|xls|ods)$/.test(name) ? await sheetText(file) : await file.text();
  return { rows: parseTableText(text, knownIds), text };
}
