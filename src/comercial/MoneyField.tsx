import { useEffect, useState } from 'react';
import { fieldClass, labelClass } from './chrome';

const fmt = (value: number) => (value ? value.toLocaleString('pt-BR', { maximumFractionDigits: 2 }) : '');

/** Campo em reais: aceita "50000", "50.000", "50 mil", "1,2 mi" e mostra com separador de milhar. */
export function parseMoney(raw: string): number {
  const text = raw.trim().toLowerCase();
  if (!text) return 0;
  const mult = /(\d|\s)(mi|milh(ão|ões|ao|oes)|mm)$/.test(text) ? 1_000_000 : /(\d|\s)(mil|k)$/.test(text) ? 1000 : 1;
  const numeric = text.replace(/[^\d,.]/g, '');
  let normalized = numeric;
  if (numeric.includes(',')) normalized = numeric.replace(/\./g, '').replace(',', '.');
  else if (/\.\d{3}(\.|$)/.test(numeric)) normalized = numeric.replace(/\./g, '');
  const value = Number(normalized);
  return Number.isFinite(value) ? Math.round(value * mult * 100) / 100 : 0;
}

export function MoneyField({
  label,
  value,
  onChange,
  hint,
  shortcuts,
  placeholder = '0',
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  hint?: string;
  shortcuts?: number[];
  placeholder?: string;
}) {
  const [text, setText] = useState(fmt(value));
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setText(fmt(value));
  }, [value, focused]);
  return (
    <label className="block">
      <span className={labelClass}>{label}</span>
      <div className="relative">
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm text-[color:var(--ov-muted)]">R$</span>
        <input
          className={`${fieldClass} pl-11 tabular-nums`}
          inputMode="decimal"
          placeholder={placeholder}
          value={text}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            setText(fmt(value));
          }}
          onChange={(e) => {
            setText(e.target.value);
            onChange(parseMoney(e.target.value));
          }}
        />
      </div>
      {shortcuts?.length ? (
        <span className="mt-2 flex flex-wrap gap-1.5">
          {shortcuts.map((amount) => (
            <button
              key={amount}
              type="button"
              onClick={() => onChange(amount)}
              className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                Math.abs(value - amount) < 0.01 ? 'border-[color:var(--ov-gold)] bg-[color:var(--ov-gold)]/15 text-[color:var(--ov-gold-2)]' : 'border-[color:var(--ov-line)] text-[color:var(--ov-muted)]'
              }`}
            >
              {amount >= 1_000_000 ? `${(amount / 1_000_000).toLocaleString('pt-BR')} mi` : `${amount / 1000} mil`}
            </button>
          ))}
        </span>
      ) : null}
      {hint ? <span className="mt-1 block text-[11px] text-[color:var(--ov-muted)]">{hint}</span> : null}
    </label>
  );
}
