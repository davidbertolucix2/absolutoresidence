import { fieldClass, labelClass } from './chrome';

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

/** "R$ 1.234,56" a partir do valor; vazio quando zero (nada de zero preso no campo). */
export function maskMoney(value: number): string {
  if (!value) return '';
  return `R$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Máscara de calculadora: cada dígito entra pela direita (1 → 0,01 · 100000 → 1.000,00). */
export function digitsToMoney(raw: string): number {
  const digits = raw.replace(/\D/g, '').replace(/^0+/, '').slice(0, 13);
  return digits ? Number(digits) / 100 : 0;
}

/** Campo monetário com R$, ponto de milhar e vírgula dos centavos enquanto digita. */
export function MoneyInput({
  value,
  onChange,
  className = '',
  placeholder = 'R$ 0,00',
  id,
  disabled,
  label,
}: {
  value: number;
  onChange: (value: number) => void;
  className?: string;
  placeholder?: string;
  id?: string;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <input
      id={id}
      disabled={disabled}
      aria-label={label}
      className={`${fieldClass} tabular-nums ${className}`}
      inputMode="numeric"
      autoComplete="off"
      placeholder={placeholder}
      value={maskMoney(value)}
      onChange={(e) => {
        // colar "50 mil" ou "1.250.000" também funciona
        const text = e.target.value;
        const pasted = /mil|mi\b|k\b|\d[.,]\d{3}\b/i.test(text) && !text.startsWith('R$');
        onChange(pasted ? parseMoney(text) : digitsToMoney(text));
      }}
    />
  );
}

export function MoneyField({
  label,
  value,
  onChange,
  hint,
  shortcuts,
  placeholder = 'R$ 0,00',
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  hint?: string;
  shortcuts?: number[];
  placeholder?: string;
}) {
  return (
    <label className="block">
      <span className={labelClass}>{label}</span>
      <MoneyInput value={value} onChange={onChange} placeholder={placeholder} />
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
