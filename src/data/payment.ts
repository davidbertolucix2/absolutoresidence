import { MAX_INSTALLMENTS, MOTO_BOX_PRICE, formatBRL } from './units';

// Entrada + saldo em até 100x direto com a construtora, valores corrigidos pelo CUB/SC.
// O corretor digita tudo em REAIS: a OFERTA em dinheiro (o valor que o cliente propõe pela unidade),
// a dação em pagamento (imóvel, terreno ou veículo), entrada, reforços e chaves. As parcelas mensais
// recebem o saldo que sobra, e os centavos da divisão vão para a última parcela de cada grupo:
// a soma do fluxo é sempre exatamente igual ao valor da proposta.

export type FlowKind = 'avista' | 'mensal' | 'reforcos' | 'personalizado';

export type DacaoType = 'imovel' | 'terreno' | 'veiculo';
export const DACAO_LABEL: Record<DacaoType, string> = { imovel: 'Imóvel', terreno: 'Terreno', veiculo: 'Veículo' };

/** Bem dado como parte do pagamento. "value" é a avaliação do cliente/corretor; "accepted" é o valor que a construtora aceita. */
export type DacaoItem = {
  id: string;
  type: DacaoType;
  location: string; // imóvel e terreno
  description: string; // imóvel
  plate: string; // veículo
  model: string; // veículo
  year: string; // veículo
  value: number; // avaliação informada (FIPE, no caso de veículo)
  accepted: number | null; // valor aceito pela construtora (gestão), null = ainda não avaliado
};

export const blankDacao = (type: DacaoType = 'veiculo'): DacaoItem => ({
  id: Math.random().toString(36).slice(2, 10),
  type,
  location: '',
  description: '',
  plate: '',
  model: '',
  year: '',
  value: 0,
  accepted: null,
});

export const dacaoValue = (item: DacaoItem) => (item.accepted != null ? item.accepted : item.value);

export function dacaoTitle(item: DacaoItem): string {
  if (item.type === 'veiculo') return [item.model || 'Veículo', item.year, item.plate && `placa ${item.plate.toUpperCase()}`].filter(Boolean).join(' · ');
  if (item.type === 'imovel') return [item.description || 'Imóvel', item.location].filter(Boolean).join(' · ');
  return ['Terreno', item.location].filter(Boolean).join(' · ');
}

/** Periodicidade dos reforços, em meses. */
export const BALLOON_EVERY: { months: number; label: string }[] = [
  { months: 12, label: 'Anual' },
  { months: 6, label: 'Semestral' },
  { months: 4, label: 'Quadrimestral' },
  { months: 3, label: 'Trimestral' },
  { months: 2, label: 'Bimestral' },
];
const BALLOON_PLURAL: Record<number, string> = { 12: 'anuais', 6: 'semestrais', 4: 'quadrimestrais', 3: 'trimestrais', 2: 'bimestrais' };
export const everyLabel = (months: number) => (BALLOON_EVERY.find((b) => b.months === months)?.label ?? `a cada ${months} meses`).toLowerCase();

/** Parcela das chaves: no máximo 12% do valor da proposta. */
export const KEYS_MAX_SHARE = 0.12;

export type FlowInput = {
  kind: FlowKind;
  /** oferta em dinheiro pela unidade (R$). 0 = valor de tabela (+ box). */
  offer: number;
  /** bens dados como parte do pagamento */
  dacao: DacaoItem[];
  discount: number; // diferença tabela − proposta (derivada; mantida para propostas antigas)
  entry: number; // entrada total, em R$
  entrySplits: number; // entrada dividida em N vezes (1 = ato)
  months: number; // parcelas mensais do saldo (≤ 72)
  balloons: number; // quantidade de reforços
  balloonEvery: number; // reforço a cada N meses (12 = anual)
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
    label: 'Entrada + mensais',
    hint: `Entrada e saldo em até ${MAX_INSTALLMENTS} parcelas mensais direto com a construtora, corrigidas pelo CUB/SC.`,
    shape: { entryPct: 20, entrySplits: 1, months: 72, balloons: 0, balloonsPct: 0, keysPct: 0 },
  },
  reforcos: {
    label: 'Entrada + mensais + reforços',
    hint: 'Parte do saldo em reforços (anuais, semestrais…) para baixar a parcela mensal.',
    shape: { entryPct: 20, entrySplits: 1, months: 60, balloons: 5, balloonsPct: 20, keysPct: 0 },
  },
  personalizado: {
    label: 'Personalizado',
    hint: `Monte o fluxo com o cliente: entrada, parcelas, reforços e chaves em reais (até ${MAX_INSTALLMENTS} meses).`,
    shape: { entryPct: 10, entrySplits: 2, months: 48, balloons: 4, balloonsPct: 20, keysPct: 10 },
  },
};

/** Valores sugeridos ao trocar de fluxo, arredondados para o milhar. O corretor ajusta em reais. */
export const ENTRY_SHORTCUTS = [50000, 100000, 150000, 200000];

const roundTo = (value: number, step: number) => Math.round(value / step) * step;
const toCents = (value: number) => Math.round((Number.isFinite(value) ? value : 0) * 100);
const fromCents = (cents: number) => cents / 100;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, Number.isFinite(value) ? value : 0));

/** Valor em dinheiro da proposta: a oferta digitada, ou a tabela (+ box) menos o desconto antigo. */
export function moneyOf(input: Pick<FlowInput, 'offer' | 'discount' | 'motoBox'>, unitPrice: number): number {
  const gross = unitPrice + (input.motoBox ? MOTO_BOX_PRICE : 0);
  if (input.offer > 0) return input.offer;
  return Math.max(0, gross - (input.discount || 0));
}

export const dacaoTotal = (items: DacaoItem[] | undefined) => (items ?? []).reduce((acc, item) => acc + Math.max(0, dacaoValue(item) || 0), 0);

export function presetFlow(kind: FlowKind, price = 0, motoBox = false, keep?: Partial<Pick<FlowInput, 'offer' | 'dacao' | 'discount'>>): FlowInput {
  const { shape } = FLOW_PRESETS[kind];
  const offer = keep?.offer ?? 0;
  const dacao = keep?.dacao ?? [];
  const discount = keep?.discount ?? 0;
  // o fluxo divide só o dinheiro; a dação entra pelo valor do bem
  const money = moneyOf({ offer, discount, motoBox }, price);
  const base = { kind, offer, dacao, discount, motoBox, balloonEvery: 12 };
  if (kind === 'avista') {
    return { ...base, entry: money, entrySplits: 1, months: 0, balloons: 0, balloonsTotal: 0, keys: 0 };
  }
  return {
    ...base,
    entry: roundTo((money * shape.entryPct) / 100, 1000),
    entrySplits: shape.entrySplits,
    months: shape.months,
    balloons: shape.balloons,
    balloonsTotal: shape.balloons ? roundTo((money * shape.balloonsPct) / 100, 1000) : 0,
    keys: roundTo((money * shape.keysPct) / 100, 1000),
  };
}

/** Converte propostas antigas (em %) para reais, usando o preço de tabela congelado. */
export function migrateFlow(raw: LegacyFlowInput, unitPrice: number): FlowInput {
  const kind: FlowKind = raw.kind ?? 'mensal';
  if (typeof raw.entry === 'number') {
    return {
      kind,
      offer: raw.offer ?? 0,
      dacao: Array.isArray(raw.dacao) ? raw.dacao.map((d) => ({ ...blankDacao(d.type), ...d })) : [],
      balloonEvery: raw.balloonEvery ?? 12,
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
    offer: 0,
    dacao: [],
    balloonEvery: 12,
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
  key: 'entrada' | 'mensais' | 'reforcos' | 'chaves' | 'avista' | 'dacao';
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
  gross: number; // tabela + box
  discount: number; // gross − total (quando a proposta fica abaixo da tabela)
  money: number; // parte em dinheiro
  dacao: number; // parte em bens
  total: number; // valor da proposta = dinheiro + dação
  lines: FlowLine[];
  sumCheck: number;
  balanced: boolean;
  /** impedem o envio */
  warnings: string[];
  /** avisos que não impedem o envio */
  notes: string[];
};

export function normalizeFlow(input: FlowInput, moneyHint?: number): FlowInput {
  const offer = Math.max(0, input.offer || 0);
  const dacao = (input.dacao ?? []).map((d) => ({ ...blankDacao(d.type), ...d, value: Math.max(0, d.value || 0) }));
  const balloonEvery = BALLOON_EVERY.some((b) => b.months === input.balloonEvery) ? input.balloonEvery : 12;
  if (input.kind === 'avista') {
    return { ...input, offer, dacao, balloonEvery, discount: Math.max(0, input.discount || 0), entry: moneyHint ?? input.entry, entrySplits: 1, months: 0, balloons: 0, balloonsTotal: 0, keys: 0 };
  }
  const balloons = Math.round(clamp(input.balloons, 0, Math.floor(MAX_INSTALLMENTS / balloonEvery)));
  return {
    ...input,
    offer,
    dacao,
    balloonEvery,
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
  const moneyC = toCents(moneyOf({ offer: raw.offer || 0, discount: raw.discount || 0, motoBox: raw.motoBox }, unitPrice));
  const dacaoC = toCents(dacaoTotal(raw.dacao));
  const totalC = moneyC + dacaoC; // valor da proposta
  const discountC = Math.max(0, grossC - totalC);
  const input = normalizeFlow(raw, fromCents(moneyC));
  const warnings: string[] = [];
  const notes: string[] = [];
  const lines: FlowLine[] = [];
  const base = {
    tablePrice: unitPrice,
    motoBox,
    gross: fromCents(grossC),
    discount: fromCents(discountC),
    money: fromCents(moneyC),
    dacao: fromCents(dacaoC),
    total: fromCents(totalC),
  };

  if (discountC > grossC * 0.3) notes.push('Proposta mais de 30% abaixo da tabela: a construtora avalia com atenção.');
  const dacaoLine = (): FlowLine | null =>
    dacaoC > 0
      ? { key: 'dacao', label: input.dacao.length > 1 ? 'Dação em pagamento (bens)' : 'Dação em pagamento', count: 1, each: fromCents(dacaoC), last: fromCents(dacaoC), total: fromCents(dacaoC), when: 'na assinatura do contrato' }
      : null;

  if (input.kind === 'avista') {
    if (moneyC > 0) lines.push({ key: 'avista', label: 'Pagamento à vista', count: 1, each: base.money, last: base.money, total: base.money, when: 'na assinatura' });
    const d = dacaoLine();
    if (d) lines.push(d);
    return { ...base, lines, sumCheck: base.total, balanced: true, warnings, notes };
  }
  const d0 = dacaoLine();
  if (d0) lines.push(d0);

  const entryC = toCents(input.entry);
  const balloonsC = toCents(input.balloonsTotal);
  const keysC = toCents(input.keys);
  const monthlyC = moneyC - entryC - balloonsC - keysC;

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
    warnings.push(`Entrada + reforços + chaves passam o valor em dinheiro em ${formatBRL(fromCents(-monthlyC), 2)}.`);
  }
  if (balloonsC > 0) {
    lines.push({
      key: 'reforcos',
      label: `Reforços ${BALLOON_PLURAL[input.balloonEvery] ?? `a cada ${input.balloonEvery} meses`}`,
      count: input.balloons,
      ...split(balloonsC, input.balloons),
      total: fromCents(balloonsC),
      when: input.balloonEvery === 12 ? 'a cada 12 meses' : `a cada ${input.balloonEvery} meses`,
    });
  }
  if (keysC > Math.round(totalC * KEYS_MAX_SHARE)) {
    warnings.push(`A parcela das chaves pode ser no máximo 12% do valor da proposta (${formatBRL(fromCents(Math.round(totalC * KEYS_MAX_SHARE)), 2)}).`);
  }
  if (keysC > 0) {
    lines.push({ key: 'chaves', label: 'Parcela das chaves', count: 1, each: fromCents(keysC), last: fromCents(keysC), total: fromCents(keysC), when: 'na entrega das chaves' });
  }
  const lastMonth = Math.max(input.months + input.entrySplits - 1, input.balloons * input.balloonEvery);
  if (lastMonth > MAX_INSTALLMENTS) warnings.push(`O fluxo passa de ${MAX_INSTALLMENTS} meses.`);

  const sumC = lines.reduce((acc, line) => acc + toCents(line.each) * (line.count - 1) + toCents(line.last), 0);
  const balanced = sumC === totalC;
  if (!balanced && !warnings.length) warnings.push('A soma do fluxo não fecha com o valor da proposta.');
  return { ...base, lines, sumCheck: fromCents(sumC), balanced, warnings, notes };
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
  if (input.kind === 'mensal') return input.months ? `Entrada + ${input.months}x` : 'Entrada';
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
