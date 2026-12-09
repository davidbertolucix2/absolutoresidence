import { BrandMark } from '../BrandMark';

export const fieldClass =
  'w-full px-4 py-3 rounded-xl border border-[color:var(--ov-line)] bg-[color:var(--ov-bg)] text-sm text-[color:var(--ov-cream)] placeholder:text-[color:var(--ov-muted)]';
export const labelClass = 'block text-xs font-semibold uppercase tracking-wide text-[color:var(--ov-muted)] mb-1.5';
export const primaryBtn = 'ov-btn ov-btn-gold disabled:opacity-50';
export const secondaryBtn = 'ov-btn ov-btn-ghost';

export function Wordmark({ dark = false }: { dark?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${dark ? 'text-[#14110c]' : 'text-[color:var(--ov-cream)]'}`}>
      <BrandMark className="h-8 w-8" />
      <span className="leading-none">
        <span className="ov-serif block text-xl tracking-[0.18em]">ABSOLUTO</span>
        <span className="block text-[9px] font-semibold uppercase tracking-[0.42em] opacity-70">Residence</span>
      </span>
    </span>
  );
}

/** Marca da YES Construtora para o CRM (logo do Instagram @yesconstrutora em /img/yes-logo.png). */
export function YesWordmark({ dark = false, sub = 'Área comercial' }: { dark?: boolean; sub?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${dark ? 'text-[#14110c]' : 'text-[color:var(--ov-cream)]'}`}>
      <img
        src="/img/yes-logo.png"
        alt=""
        className="h-9 w-9 rounded-full object-cover"
        onError={(e) => {
          e.currentTarget.style.display = 'none';
        }}
      />
      <span className="leading-none">
        <span className="ov-serif block text-xl tracking-[0.14em]">YES</span>
        <span className="block text-[9px] font-semibold uppercase tracking-[0.32em] opacity-70">Construtora · {sub}</span>
      </span>
    </span>
  );
}
