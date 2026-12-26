// Oferta, dação em pagamento e fluxo de pagamento: o mesmo editor serve ao corretor (montar a proposta)
// e à gestão (fazer a contraproposta e dizer em quanto aceita cada bem).
import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { fieldClass, labelClass } from './chrome';
import { MoneyField, MoneyInput } from './MoneyField';
import { COMMISSION_RATE, formatBRL, MAX_INSTALLMENTS } from '../data/units';
import {
  BALLOON_EVERY,
  blankDacao,
  computeFlow,
  DACAO_LABEL,
  deriveKind,
  ENTRY_SHORTCUTS,
  FLOW_PRESETS,
  KEYS_MAX_SHARE,
  lineAmount,
  presetFlow,
  shareOf,
  type DacaoItem,
  type DacaoType,
  type FlowInput,
  type FlowKind,
  type FlowResult,
} from '../data/payment';

type Props = {
  /** preço da unidade hoje (tabela, já com promoção) */
  price: number;
  flow: FlowInput;
  onChange: (flow: FlowInput) => void;
  mode: 'corretor' | 'gestao';
  /** caixinha "mostrar minha comissão" (só o corretor) */
  commission?: boolean;
  onCommission?: (show: boolean) => void;
};

export function FlowEditor({ price, flow, onChange, mode, commission = false, onCommission }: Props) {
  const result = price > 0 ? computeFlow(price, flow) : null;
  const setField = (key: keyof FlowInput, value: number | boolean) => {
    const next = { ...flow, [key]: value } as FlowInput;
    onChange({ ...next, kind: deriveKind(next) });
  };
  // oferta e dação não mexem no que já foi digitado: as mensais absorvem a diferença
  const reshape = (patch: Partial<FlowInput>) => onChange({ ...flow, ...patch });
  const pickPreset = (kind: FlowKind) => onChange(presetFlow(kind, price, flow.motoBox, { offer: flow.offer, dacao: flow.dacao, discount: flow.discount }));

  return (
    <div className="space-y-4">
      <MoneyField
        label="Oferta pelo valor da unidade (em dinheiro)"
        value={flow.offer}
        onChange={(v) => reshape({ offer: v, discount: 0 })}
        hint={
          result
            ? flow.offer
              ? `Tabela ${formatBRL(result.gross)} · oferta ${shareOf(flow.offer, result.gross)} da tabela`
              : `Vazio = valor de tabela (${formatBRL(result.gross)})`
            : undefined
        }
      />

      <DacaoEditor items={flow.dacao} onChange={(dacao) => reshape({ dacao })} mode={mode} />

      <div>
        <p className={labelClass}>Fluxo de pagamento</p>
        <div className="grid grid-cols-[minmax(0,1fr)] [&>*]:min-w-0 gap-2 sm:grid-cols-2">
          {(Object.keys(FLOW_PRESETS) as FlowKind[]).map((kind) => (
            <button
              key={kind}
              type="button"
              onClick={() => pickPreset(kind)}
              className={`rounded-2xl border p-3 text-left transition ${
                flow.kind === kind ? 'border-[color:var(--ov-gold)] bg-[color:var(--ov-gold)]/10' : 'border-[color:var(--ov-line)] hover:border-[color:var(--ov-gold)]/60'
              }`}
            >
              <p className="text-sm font-semibold">{FLOW_PRESETS[kind].label}</p>
              <p className="mt-0.5 text-[11px] text-[color:var(--ov-muted)]">{FLOW_PRESETS[kind].hint}</p>
            </button>
          ))}
        </div>
      </div>

      {flow.kind !== 'avista' ? (
        <>
          <div className="grid grid-cols-[minmax(0,1fr)] [&>*]:min-w-0 gap-3 sm:grid-cols-2">
            <MoneyField
              label="Entrada"
              value={flow.entry}
              onChange={(v) => setField('entry', v)}
              shortcuts={ENTRY_SHORTCUTS}
              hint={result ? `${shareOf(flow.entry, result.total)} do valor da proposta` : undefined}
            />
            <div className="grid grid-cols-2 gap-3">
              <NumField label="Entrada em (x)" value={flow.entrySplits} min={1} max={12} onChange={(v) => setField('entrySplits', v)} />
              <NumField label={`Mensais (até ${MAX_INSTALLMENTS})`} value={flow.months} max={MAX_INSTALLMENTS} onChange={(v) => setField('months', v)} />
            </div>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)] [&>*]:min-w-0 gap-3 sm:grid-cols-[1fr_1fr_1.3fr]">
            <NumField label="Reforços (qtd.)" value={flow.balloons} max={Math.floor(MAX_INSTALLMENTS / (flow.balloonEvery || 12))} onChange={(v) => setField('balloons', v)} />
            <label className="block">
              <span className={labelClass}>Periodicidade</span>
              <select className={fieldClass} value={flow.balloonEvery || 12} onChange={(e) => setField('balloonEvery', Number(e.target.value))}>
                {BALLOON_EVERY.map((b) => (
                  <option key={b.months} value={b.months}>
                    {b.label}
                  </option>
                ))}
              </select>
            </label>
            <MoneyField
              label="Reforços · soma de todos"
              value={flow.balloonsTotal}
              onChange={(v) => setField('balloonsTotal', v)}
              hint={flow.balloons ? `${flow.balloons} de ${formatBRL(flow.balloonsTotal / Math.max(1, flow.balloons), 2)}` : 'Informe a quantidade'}
            />
          </div>
          <MoneyField
            label="Parcela das chaves"
            value={flow.keys}
            onChange={(v) => setField('keys', v)}
            hint={result ? `Até 12% do valor da proposta: ${formatBRL(result.total * KEYS_MAX_SHARE, 2)}` : 'Até 12% do valor da proposta'}
          />
        </>
      ) : null}

      {result ? <FlowSummary result={result} entrySplits={flow.kind === 'avista' ? 1 : flow.entrySplits} mode={mode} commission={commission} onCommission={onCommission} /> : null}
    </div>
  );
}

function FlowSummary({
  result,
  entrySplits,
  mode,
  commission,
  onCommission,
}: {
  result: FlowResult;
  entrySplits: number;
  mode: 'corretor' | 'gestao';
  commission: boolean;
  onCommission?: (show: boolean) => void;
}) {
  const ok = result.balanced && !result.warnings.length;
  const fee = result.total * COMMISSION_RATE;
  return (
    <div className="rounded-2xl border border-[color:var(--ov-line)] p-4 text-sm">
      <table className="w-full">
        <tbody>
          {result.lines.map((line) => (
            <tr key={line.key} className="border-b border-white/5 last:border-0">
              <td className="py-2">
                {line.label}
                {line.key === 'mensais' ? <span className="block text-[11px] text-[color:var(--ov-muted)]">recebe o saldo automaticamente</span> : null}
              </td>
              <td className="py-2 text-right tabular-nums">{lineAmount(line)}</td>
              <td className="hidden py-2 pl-4 text-right tabular-nums text-[color:var(--ov-muted)] sm:table-cell">{formatBRL(line.total, 2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-3 border-t border-[color:var(--ov-line)] pt-3">
        <p className="text-xs uppercase tracking-widest text-[color:var(--ov-muted)]">Valor da proposta</p>
        <p className="ov-serif text-2xl text-[color:var(--ov-gold-2)]">{formatBRL(result.total, 2)}</p>
        <p className="text-xs text-[color:var(--ov-muted)]">
          {result.dacao > 0 ? `Dinheiro ${formatBRL(result.money, 2)} + dação ${formatBRL(result.dacao, 2)} · ` : ''}
          Tabela {formatBRL(result.gross, 2)}
          {result.discount > 0 ? ` (−${formatBRL(result.discount, 2)})` : ''}
        </p>
      </div>
      <p className={`mt-3 rounded-xl px-3 py-2 text-xs font-semibold ${ok ? 'bg-emerald-500/10 text-emerald-300' : 'bg-red-500/10 text-[color:var(--ov-danger)]'}`}>
        {ok ? `✓ Fluxo fecha: soma = ${formatBRL(result.sumCheck, 2)}` : result.warnings.join(' ') || 'Ajuste o fluxo para fechar o valor.'}
      </p>
      {result.notes.length ? <p className="mt-2 rounded-xl bg-amber-400/10 px-3 py-2 text-xs text-amber-300">{result.notes.join(' ')}</p> : null}
      <p className="mt-2 text-xs text-[color:var(--ov-muted)]">
        Parcelas corrigidas mensalmente pelo CUB/SC. Abatimentos no saldo podem ser feitos a qualquer momento, direto com a construtora, mesmo sem a opção de reforços.
      </p>
      {mode === 'corretor' ? (
        <div className="mt-3 border-t border-[color:var(--ov-line)] pt-3">
          <label className="flex items-center gap-2 text-xs text-[color:var(--ov-muted)]">
            <input type="checkbox" className="h-4 w-4 accent-[#c9a96e]" checked={commission} onChange={(e) => onCommission?.(e.target.checked)} />
            Mostrar minha comissão
          </label>
          {commission ? (
            <p className="mt-2 text-sm">
              Comissão de 5%, a combinar com a construtora: <b>{formatBRL(fee, 2)}</b>
              {entrySplits > 1 ? (
                <span className="text-[color:var(--ov-muted)]">
                  {' '}
                  · paga em {entrySplits}× de {formatBRL(fee / entrySplits, 2)}, junto com as parcelas da entrada
                </span>
              ) : null}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

const TYPES: DacaoType[] = ['imovel', 'terreno', 'veiculo'];

export function DacaoEditor({ items, onChange, mode }: { items: DacaoItem[]; onChange: (items: DacaoItem[]) => void; mode: 'corretor' | 'gestao' }) {
  const [open, setOpen] = useState(items.length > 0);
  const set = (id: string, patch: Partial<DacaoItem>) => onChange(items.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  if (!open && !items.length) {
    return (
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          onChange([blankDacao('veiculo')]);
        }}
        className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-[color:var(--ov-line)] px-4 py-3 text-sm font-semibold text-[color:var(--ov-muted)] hover:border-[color:var(--ov-gold)] hover:text-[color:var(--ov-cream)]"
      >
        <Plus size={16} /> Dação em pagamento (imóvel, terreno ou veículo)
      </button>
    );
  }
  return (
    <div className="space-y-3 rounded-2xl border border-[color:var(--ov-line)] p-3 sm:p-4">
      <p className="text-sm font-semibold">Dação em pagamento</p>
      {items.map((item) => (
        <div key={item.id} className="space-y-3 rounded-xl bg-white/[.03] p-3">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-[180px_minmax(0,1fr)_auto]">
            <label className="block">
              <span className={labelClass}>Tipo</span>
              <select className={fieldClass} value={item.type} onChange={(e) => set(item.id, { type: e.target.value as DacaoType })}>
                {TYPES.map((t) => (
                  <option key={t} value={t}>
                    {DACAO_LABEL[t]}
                  </option>
                ))}
              </select>
            </label>
            <label className="order-3 col-span-2 block sm:order-none sm:col-span-1">
              <span className={labelClass}>{item.type === 'veiculo' ? 'Valor FIPE' : 'Valor de avaliação'}</span>
              <MoneyInput value={item.value} onChange={(v) => set(item.id, { value: v })} label="Valor de avaliação" />
            </label>
            <button
              type="button"
              aria-label="Remover bem"
              onClick={() => onChange(items.filter((x) => x.id !== item.id))}
              className="mt-6 grid h-11 w-11 place-items-center self-start rounded-xl text-[color:var(--ov-muted)] hover:text-[color:var(--ov-danger)]"
            >
              <Trash2 size={17} />
            </button>
          </div>
          {item.type === 'veiculo' ? (
            <div className="grid grid-cols-[minmax(0,1fr)] [&>*]:min-w-0 gap-2 sm:grid-cols-[130px_100px_1fr]">
              <TextField label="Placa" value={item.plate} onChange={(v) => set(item.id, { plate: v.toUpperCase().slice(0, 8) })} placeholder="ABC1D23" />
              <TextField label="Ano" value={item.year} onChange={(v) => set(item.id, { year: v.replace(/[^\d/]/g, '').slice(0, 9) })} placeholder="2022" />
              <TextField label="Marca e modelo" value={item.model} onChange={(v) => set(item.id, { model: v })} placeholder="Honda CB 500X" />
            </div>
          ) : (
            <div className="grid grid-cols-[minmax(0,1fr)] [&>*]:min-w-0 gap-2 sm:grid-cols-2">
              <TextField label="Localização" value={item.location} onChange={(v) => set(item.id, { location: v })} placeholder="Rua, bairro, cidade" />
              {item.type === 'imovel' ? <TextField label="Descrição do imóvel" value={item.description} onChange={(v) => set(item.id, { description: v })} placeholder="Apartamento 2 dorm., 70 m², vaga" /> : null}
            </div>
          )}
          {item.type === 'veiculo' ? (
            <a href="https://veiculos.fipe.org.br/" target="_blank" rel="noreferrer" className="inline-block text-[11px] font-semibold text-[color:var(--ov-gold-2)] underline">
              Consultar a tabela FIPE
            </a>
          ) : null}
          {mode === 'gestao' ? (
            <label className="block rounded-xl border border-[color:var(--ov-gold)]/40 p-3">
              <span className={labelClass}>Valor que a construtora aceita</span>
              <MoneyInput value={item.accepted ?? 0} onChange={(v) => set(item.id, { accepted: v || null })} placeholder={item.value ? `Avaliação ${formatBRL(item.value)}` : 'R$ 0,00'} label="Valor aceito" />
              <span className="mt-1 block text-[11px] text-[color:var(--ov-muted)]">Vazio = aceita pela avaliação informada.</span>
            </label>
          ) : item.accepted != null ? (
            <p className="text-xs text-[color:var(--ov-gold-2)]">Aceito pela construtora por {formatBRL(item.accepted, 2)}</p>
          ) : null}
        </div>
      ))}
      <button type="button" onClick={() => onChange([...items, blankDacao('veiculo')])} className="flex items-center gap-1.5 text-xs font-semibold text-[color:var(--ov-gold-2)]">
        <Plus size={14} /> Adicionar outro bem
      </button>
    </div>
  );
}

function TextField({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <label className="block">
      <span className={labelClass}>{label}</span>
      <input className={fieldClass} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

/** Campo de quantidade: pode ficar vazio enquanto digita (sem zero preso). */
export function NumField({ label, value, onChange, min = 0, max = 100 }: { label: string; value: number; onChange: (value: number) => void; min?: number; max?: number }) {
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? (value ? String(value) : '');
  return (
    <label className="block">
      <span className={labelClass}>{label}</span>
      <input
        className={`${fieldClass} tabular-nums`}
        inputMode="numeric"
        placeholder="0"
        value={shown}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, '').slice(0, 3);
          setText(digits);
          const n = digits ? Math.min(max, Math.max(min, Number(digits))) : min;
          onChange(n);
        }}
        onBlur={() => setText(null)}
      />
    </label>
  );
}
