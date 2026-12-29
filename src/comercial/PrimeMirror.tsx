// Espelho de vendas do Prime Residence: 5 pavimentos, 2 apartamentos por andar (01 frente, 02 fundos).
import { Link } from 'react-router-dom';
import { formatBRL, promoActive, salePrice } from '../data/units';
import { PRIME_AREA, PRIME_FLOORS, PRIME_TABLE_LABEL, PRIME_UNITS, type PrimeUnit } from '../data/prime';

const TONE = {
  disponivel: 'border-emerald-400/40 bg-emerald-400/[.07]',
  reservado: 'border-amber-400/50 bg-amber-400/[.08]',
  vendido: 'border-[color:var(--ov-line)] bg-white/[.02] opacity-60',
} as const;

export function PrimeMirror({ reserved = {}, proposeHref }: { reserved?: Record<string, unknown>; proposeHref?: (u: PrimeUnit) => string }) {
  const free = PRIME_UNITS.filter((u) => u.status === 'disponivel' && !reserved[u.id]).length;
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="ov-serif text-2xl">Prime Residence</p>
          <p className="text-sm text-[color:var(--ov-muted)]">
            {PRIME_TABLE_LABEL} · {free} de {PRIME_UNITS.length} disponíveis · aprox. {PRIME_AREA.toLocaleString('pt-BR')} m² · 2 dorm. (1 suíte)
          </p>
        </div>
        <div className="flex flex-wrap gap-3 text-xs text-[color:var(--ov-muted)]">
          <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-emerald-400" /> Disponível</span>
          <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-amber-400" /> Reservado</span>
          <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-white/30" /> Vendido</span>
        </div>
      </div>
      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-2">
          {PRIME_FLOORS.map((floor) => (
            <div key={floor} className="grid grid-cols-[44px_minmax(0,1fr)_minmax(0,1fr)] items-stretch gap-2">
              <span className="flex items-center justify-center rounded-xl border border-[color:var(--ov-line)] text-sm font-semibold">{floor}º</span>
              {PRIME_UNITS.filter((u) => u.floor === floor).map((u) => {
                const status = u.status === 'disponivel' && reserved[u.id] ? 'reservado' : u.status;
                const promo = status === 'disponivel' && promoActive(u.promo);
                const body = (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{u.id}</span>
                      <span className="text-[11px] uppercase tracking-wider text-[color:var(--ov-muted)]">{u.side}</span>
                    </div>
                    {status === 'vendido' ? (
                      <p className="mt-1 text-xs text-[color:var(--ov-muted)]">Vendido</p>
                    ) : (
                      <>
                        <p className="mt-1 text-sm font-semibold text-[color:var(--ov-gold-2)]">
                          {formatBRL(salePrice(u) ?? 0)}
                          {promo ? <span className="ml-1 rounded-full bg-[color:var(--ov-gold)] px-1.5 text-[10px] text-[#16120c]">%</span> : null}
                        </p>
                        <p className="text-[11px] text-[color:var(--ov-muted)]">
                          {status === 'reservado' ? 'Reservado' : `Box ${u.box} · depósito ${u.deposit}`}
                        </p>
                      </>
                    )}
                  </>
                );
                const cls = `block rounded-xl border p-3 transition ${TONE[status]}`;
                return status === 'disponivel' && proposeHref ? (
                  <Link key={u.id} to={proposeHref(u)} className={`${cls} hover:border-[color:var(--ov-gold)]`} title="Fazer proposta">
                    {body}
                  </Link>
                ) : (
                  <div key={u.id} className={cls}>
                    {body}
                  </div>
                );
              })}
            </div>
          ))}
          <p className="pt-1 text-xs text-[color:var(--ov-muted)]">Toque numa unidade disponível para montar a proposta.</p>
        </div>
        <figure className="ov-card self-start overflow-hidden p-3">
          <a href="/prime/galeria/planta.webp" target="_blank" rel="noreferrer">
            <img src="/prime/galeria/planta-sm.webp" alt="Planta humanizada do pavimento" className="w-full rounded-lg bg-white object-contain" />
          </a>
          <figcaption className="mt-2 text-xs text-[color:var(--ov-muted)]">Planta humanizada do pavimento tipo. Toque para ampliar.</figcaption>
        </figure>
      </div>
    </div>
  );
}
