import { MAX_INSTALLMENTS, MOTO_BOX_PRICE, formatBRL } from './units';

// Tabela 11/2026: "Entrada + saldo em até 72x direto com a construtora", valores corrigidos pelo CUB/SC.
// O corretor digita tudo em REAIS (entrada, reforços, chaves e desconto). As parcelas mensais
// recebem o saldo que sobra, e os centavos da divisão vão para a última parcela de cada grupo:
// a soma do fluxo é sempre exatamente igual ao valor da proposta.

export type FlowKind = 'avista' | 'mensal' | 'reforcos' | 'personalizado';

export type FlowInput = {
  kind: FlowKind;
  discount: number; // desconto negociado, em R$
  entry: number; // entrada total, em R$
  entrySplits: number; // entrada dividida em N vezes (1 = ato)
  months: number; // parcelas mensais do saldo (≤ 72)
  balloons: number; // quantidade de reforços anuais (balões)
  balloonsTotal: number; // soma de todos os reforços, em R$
  keys: number; // parcela das chaves, em R$
  motoBox: boolean;
};

/** Formato antigo (percentuais), mantido só para migrar propostas já salvas. */
export type LegacyFlowInput = Partial<FlowInput> & {
  discountPct?: number;
  entryPct?: number;
  balloonsPct?: number;
  keysPct?: number;
};

type PresetShape = { entryPct: number; entrySplits: number; months: number; balloons: number; balloonsPct: number; keysPct: number };

export const FLOW_PRESETS: Record<FlowKind, { label: string; hint: string; shape: PresetShape }> = {
  avista: {
    label: 'À vista',
    hint: 'Pagamento integral na assinatura. Desconto sob aprovação da construtora.',
    shape: { entryPct: 100, entrySplits: 1, months: 0, balloons: 0, balloonsPct: 0, keysPct: 0 },
  },
  mensal: {
    label: 'Entrada + 72x',
    hint: 'Entrada e saldo em até 72 parcelas mensais direto com a construtora, corrigidas pelo CUB/SC.',
    shape: { entryPct: 20, entrySplits: 1, months: 72, balloons: 0, balloonsPct: 0, keysPct: 0 },
  },
  reforcos: {
    label: 'Entrada + mensais + reforços',
    hint: 'Parte do saldo em reforços anuais para baixar a parcela mensal.',
    shape: { entryPct: 20, entrySplits: 1, months: 60, balloons: 5, balloonsPct: 20, keysPct: 0 },
  },
  personalizado: {
    label: 'Personalizado',
    hint: 'Monte o fluxo com o cliente: entrada, parcelas, reforços e chaves em reais (até 72 meses).',
    shape: { entryPct: 10, entrySplits: 3, months: 48, balloons: 4, balloonsPct: 20, keysPct: 10 },
  },
};

/** Valores sugeridos ao trocar de fluxo, arredondados para o milhar. O corretor ajusta em reais. */
export const ENTRY_SHORTCUTS = [50000, 100000, 150000, 200000];

const roundTo = (value: number, step: number) => Math.round(value / step) * step;
const toCents = (value: number) => Math.round((Number.isFinite(value) ? value : 0) * 100);
const fromCents = (cents: number) => cents / 100;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, Number.isFinite(value) ? value : 0));

export function presetFlow(kind: FlowKind, price = 0, motoBox = false, discount = 0): FlowInput {
  const { shape } = FLOW_PRESETS[kind];
  const total = Math.max(0, price + (motoBox ? MOTO_BOX_PRICE : 0) - discount);
  if (kind === 'avista') {
    return { kind, discount, entry: total, entrySplits: 1, months: 0, balloons: 0, balloonsTotal: 0, keys: 0, motoBox };
  }
  return {
    kind,
    discount,
    entry: roundTo((total * shape.entryPct) / 100, 1000),
    entrySplits: shape.entrySplits,
    months: shape.months,
    balloons: shape.balloons,
    balloonsTotal: shape.balloons ? roundTo((total * shape.balloonsPct) / 100, 1000) : 0,
    keys: roundTo((total * shape.keysPct) / 100, 1000),
    motoBox,
  };
}

/** Converte propostas antigas (em %) para reais, usando o preço de tabela congelado. */
export function migrateFlow(raw: LegacyFlowInput, unitPrice: number): FlowInput {
  const kind: FlowKind = raw.kind ?? 'mensal';
  if (typeof raw.entry === 'number') {
    return {
      kind,
      discount: raw.discount ?? 0,
      entry: raw.entry,
      entrySplits: raw.entrySplits ?? 1,
      months: raw.months ?? 0,
      balloons: raw.balloons ?? 0,
      balloonsTotal: raw.balloonsTotal ?? 0,
      keys: raw.keys ?? 0,
      motoBox: Boolean(raw.motoBox),
    };
  }
  const gross = unitPrice + (raw.motoBox ? MOTO_BOX_PRICE : 0);
  const discount = fromCents(toCents((gross * (raw.discountPct ?? 0)) / 100));
  const total = gross - discount;
  const pct = (p?: number) => fromCents(toCents((total * (p ?? 0)) / 100));
  return {
    kind,
    discount,
    entry: kind === 'avista' ? total : pct(raw.entryPct),
    entrySplits: raw.entrySplits ?? 1,
    months: raw.months ?? 0,
    balloons: raw.balloons ?? 0,
    balloonsTotal: raw.balloons ? pct(raw.balloonsPct) : 0,
    keys: pct(raw.keysPct),
    motoBox: Boolean(raw.motoBox),
  };
}

export type FlowLine = {
  key: 'entrada' | 'mensais' | 'reforcos' | 'chaves' | 'avista';
  label: string;
  count: number;
  each: number; // valor de cada parcela
  last: number; // valor da última parcela (igual a "each" quando a divisão é exata)
  total: number;
  when: string;
};

export type FlowResult = {
  tablePrice: number;
  motoBox: number;
  gross: number;
  discount: number;
  total: number;
  lines: FlowLine[];
  sumCheck: number;
  balanced: boolean;
  warnings: string[];
};

export function normalizeFlow(input: FlowInput, totalHint?: number): FlowInput {
  if (input.kind === 'avista') {
    const discount = Math.max(0, input.discount || 0);
    return { ...input, discount, entry: totalHint ?? input.entry, entrySplits: 1, months: 0, balloons: 0, balloonsTotal: 0, keys: 0 };
  }
  const balloons = Math.round(clamp(input.balloons, 0, 6));
  return {
    ...input,
    discount: Math.max(0, input.discount || 0),
    entry: Math.max(0, input.entry || 0),
    entrySplits: Math.round(clamp(input.entrySplits, 1, 12)),
    months: Math.round(clamp(input.months, 0, MAX_INSTALLMENTS)),
    balloons,
    balloonsTotal: balloons > 0 ? Math.max(0, input.balloonsTotal || 0) : 0,
    keys: Math.max(0, input.keys || 0),
  };
}

/** Divide um valor em N parcelas iguais em centavos; a diferença de arredondamento vai para a última. */
function split(totalCents: number, count: number) {
  const n = Math.max(1, count);
  const eachCents = Math.floor(totalCents / n);
  const lastCents = totalCents - eachCents * (n - 1);
  return { each: fromCents(eachCents), last: fromCents(lastCents) };
}

export function computeFlow(unitPrice: number, raw: FlowInput): FlowResult {
  const motoBox = raw.motoBox ? MOTO_BOX_PRICE : 0;
  const grossC = toCents(unitPrice + motoBox);
  const discountC = Math.min(grossC, toCents(Math.max(0, raw.discount || 0)));
  const totalC = grossC - discountC;
  const input = normalizeFlow(raw, fromCents(totalC));
  const warnings: string[] = [];
  const lines: FlowLine[] = [];
  const base = { tablePrice: unitPrice, motoBox, gross: fromCents(grossC), discount: fromCents(discountC), total: fromCents(totalC) };

  if (discountC > grossC * 0.3) warnings.push('Desconto acima de 30% do valor: precisa de aprovação especial da construtora.');

  if (input.kind === 'avista') {
    lines.push({ key: 'avista', label: 'Pagamento à vista', count: 1, each: base.total, last: base.total, total: base.total, when: 'na assinatura' });
    return { ...base, lines, sumCheck: base.total, balanced: true, warnings };
  }

  const entryC = toCents(input.entry);
  const balloonsC = toCents(input.balloonsTotal);
  const keysC = toCents(input.keys);
  const monthlyC = totalC - entryC - balloonsC - keysC;

  if (entryC > 0) {
    const s = split(entryC, input.entrySplits);
    lines.push({
      key: 'entrada',
      label: input.entrySplits > 1 ? 'Entrada parcelada' : 'Entrada',
      count: input.entrySplits,
      ...s,
      total: fromCents(entryC),
      when: input.entrySplits > 1 ? `ato + ${input.entrySplits - 1} mensal(is) consecutiva(s)` : 'na assinatura',
    });
  }
  if (monthlyC > 0) {
    if (input.months <= 0) {
      warnings.push(`Sobram ${formatBRL(fromCents(monthlyC), 2)} sem parcelas: informe o número de mensais.`);
    } else {
      lines.push({
        key: 'mensais',
        label: 'Parcelas mensais',
        count: input.months,
        ...split(monthlyC, input.months),
        total: fromCents(monthlyC),
        when: input.entrySplits > 1 ? `a partir do ${input.entrySplits + 1}º mês` : '30 dias após a assinatura',
      });
    }
  }
  if (monthlyC < 0) {
    warnings.push(`Entrada + reforços + chaves passam o valor da proposta em ${formatBRL(fromCents(-monthlyC), 2)}.`);
  }
  if (balloonsC > 0) {
    lines.push({ key: 'reforcos', label: 'Reforços anuais', count: input.balloons, ...split(balloonsC, input.balloons), total: fromCents(balloonsC), when: 'a cada 12 meses' });
  }
  if (keysC > 0) {
    lines.push({ key: 'chaves', label: 'Parcela das chaves', count: 1, each: fromCents(keysC), last: fromCents(keysC), total: fromCents(keysC), when: 'na entrega das chaves' });
  }
  const lastMonth = Math.max(input.months + input.entrySplits - 1, input.balloons * 12);
  if (lastMonth > MAX_INSTALLMENTS) warnings.push(`O fluxo passa de ${MAX_INSTALLMENTS} meses.`);

  const sumC = lines.reduce((acc, line) => acc + toCents(line.each) * (line.count - 1) + toCents(line.last), 0);
  const balanced = sumC === totalC;
  if (!balanced && !warnings.length) warnings.push('A soma do fluxo não fecha com o valor da proposta.');
  return { ...base, lines, sumCheck: fromCents(sumC), balanced, warnings };
}

/** "60× R$ 5.000,00" ou "60× R$ 5.000,00 (última R$ 5.000,07)". */
export function lineAmount(line: FlowLine): string {
  if (line.count <= 1) return formatBRL(line.each, 2);
  const tail = Math.abs(line.last - line.each) >= 0.005 ? ` (última ${formatBRL(line.last, 2)})` : '';
  return `${line.count}× ${formatBRL(line.each, 2)}${tail}`;
}

export function flowSummary(result: FlowResult): string {
  return result.lines.map((line) => `${lineAmount(line)} (${line.label.toLowerCase()})`).join(' + ');
}

/** Nome do fluxo como foi combinado (ex.: "Entrada + 48x", "Entrada + mensais + reforços"). */
export function flowTitle(input: Pick<FlowInput, 'kind' | 'months'>): string {
  if (input.kind === 'mensal') return `Entrada + ${input.months}x`;
  return FLOW_PRESETS[input.kind].label;
}

/** Ao editar os campos, o tipo do fluxo acompanha o que foi montado. */
export function deriveKind(input: FlowInput): FlowKind {
  if (input.kind === 'avista') return 'avista';
  if (input.keys > 0 || input.entrySplits > 1) return 'personalizado';
  if (input.balloons > 0 && input.balloonsTotal > 0) return 'reforcos';
  return 'mensal';
}

/** Percentual de um valor sobre o total, para mostrar como dica ao lado do campo em reais. */
export function shareOf(value: number, total: number): string {
  if (!total) return '0%';
  return `${((value / total) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
}
