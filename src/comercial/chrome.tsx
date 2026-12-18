import { BrandMark } from '../BrandMark';

export const fieldClass =
  'w-full px-4 py-3 rounded-xl border border-[color:var(--ov-line)] bg-[color:var(--ov-bg)] text-base sm:text-sm text-[color:var(--ov-cream)] placeholder:text-[color:var(--ov-muted)]';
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

/** Marca da YES Construtora no CRM: logo oficial do kit de marca (branca ou preta, sem alterar o desenho). */
export function YesWordmark({ dark = false, sub = 'Área comercial' }: { dark?: boolean; sub?: string }) {
  return (
    <span className={`inline-flex items-center gap-3 ${dark ? 'text-[#0b0b0c]' : 'text-[color:var(--ov-cream)]'}`}>
      <img src={dark ? '/img/marca/yes-logo-preta.png' : '/img/marca/yes-logo-branca.png'} alt="YES Construtora" className={`h-8 w-auto ${dark ? '' : 'logo-auto'}`} />
      {sub ? <span className="border-l border-current/30 pl-3 text-[9px] font-semibold uppercase leading-tight tracking-[0.28em] opacity-70">{sub}</span> : null}
    </span>
  );
}
