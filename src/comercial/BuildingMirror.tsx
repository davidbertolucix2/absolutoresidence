// Espelho de vendas desenhado como o prédio do Absoluto: um andar por linha (do 15º ao 6º),
// 6 unidades por andar na ordem da fachada (06 · 05 · 04 | circulação | 03 · 02 · 01),
// pontas mais largas (apartamentos de 2 dormitórios), studios no meio e o 11º andar com pé-direito
// duplo (lofts duplex). Em cima o coroamento, embaixo o embasamento (lazer e garagens).
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, X } from 'lucide-react';
import { FLOORS, KIND_LABEL, KIND_SHORT, LOFT_FLOOR, UNITS, formatArea, formatBRL, promoActive, promoDaysLeft, salePrice, unitPlan, type Unit } from '../data/units';

const FACADE_ORDER = [6, 5, 4, 0, 3, 2, 1]; // 0 = núcleo de circulação
const COLS = '1.35fr 1fr 1fr 0.42fr 1fr 1fr 1.35fr';

type State = 'disponivel' | 'reservado' | 'vendido';

const STYLE: Record<State, { bg: string; fg: string; border: string; label: string }> = {
  disponivel: { bg: 'rgba(52, 211, 153, 0.16)', fg: '#22c58b', border: 'rgba(52, 211, 153, 0.55)', label: 'Disponível' },
  reservado: { bg: 'rgba(201, 169, 110, 0.22)', fg: 'var(--ov-gold-2)', border: 'rgba(201, 169, 110, 0.7)', label: 'Reservado' },
  vendido: { bg: 'rgba(248, 113, 113, 0.16)', fg: '#f05252', border: 'rgba(248, 113, 113, 0.55)', label: 'Vendido' },
};

const shortPrice = (v: number | null) => (v ? `${Math.round(v / 1000).toLocaleString('pt-BR')} mil` : '');

export function BuildingMirror({
  reserved = {},
  proposeHref,
  adminHref,
  picked,
  onPick,
}: {
  /** unidades reservadas (além das marcadas na tabela): id → número da proposta */
  reserved?: Record<string, string | true>;
  /** link para abrir proposta da unidade (área do corretor) */
  proposeHref?: (unit: Unit) => string;
  /** link de gestão (painel) */
  adminHref?: string;
  /** modo de seleção (promoções da gestão): unidades marcadas */
  picked?: Set<string>;
  onPick?: (unit: Unit) => void;
}) {
  const [selected, setSelected] = useState<Unit | null>(null);
  const stateOf = (u: Unit): State => (u.status === 'vendido' ? 'vendido' : u.status === 'reservado' || reserved[u.id] ? 'reservado' : 'disponivel');
  const counts = useMemo(() => {
    const c = { disponivel: 0, reservado: 0, vendido: 0 } as Record<State, number>;
    UNITS.forEach((u) => (c[stateOf(u)] += 1));
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reserved]);

  const sel = selected ? UNITS.find((u) => u.id === selected.id) ?? selected : null;
  const selState = sel ? stateOf(sel) : null;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] [&>*]:min-w-0 gap-5 lg:grid-cols-[minmax(0,560px)_1fr] lg:items-start">
      <div className="min-w-0">
        <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {(Object.keys(STYLE) as State[]).map((s) => (
            <span key={s} className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-sm border" style={{ background: STYLE[s].bg, borderColor: STYLE[s].border }} />
              {STYLE[s].label} <b className="tabular-nums">{counts[s]}</b>
            </span>
          ))}
        </div>

        {/* prédio */}
        <div className="mx-auto w-full max-w-[560px] select-none">
          {/* coroamento neoclássico */}
          <div className="mx-[6%] h-3 rounded-t-md border border-b-0 border-[color:var(--ov-line)] bg-[color:var(--ov-bg-2)]" />
          <div className="mx-[3%] h-2 border border-b-0 border-[color:var(--ov-line)] bg-[color:var(--ov-bg-2)]" />
          <div className="relative rounded-sm border border-[color:var(--ov-line)] bg-[color:var(--ov-bg-2)] p-1.5 sm:p-2">
            {[...FLOORS].reverse().map((floor) => {
              const loft = floor === LOFT_FLOOR;
              return (
                <div key={floor} className="relative">
                  <div className="grid items-stretch gap-1 border-b border-[color:var(--ov-line)]/60 py-1 last:border-b-0" style={{ gridTemplateColumns: COLS }}>
                    {FACADE_ORDER.map((pos) => {
                      if (pos === 0)
                        return (
                          <div key="core" className="flex items-center justify-center rounded-[3px] bg-[repeating-linear-gradient(0deg,transparent_0_5px,rgba(127,127,140,.14)_5px_6px)]">
                            <span className="text-[9px] font-semibold text-[color:var(--ov-muted)] sm:text-[10px]">{floor}º</span>
                          </div>
                        );
                      const u = UNITS.find((x) => x.floor === floor && x.position === pos);
                      if (!u) return <div key={pos} />;
                      const st = STYLE[stateOf(u)];
                      const active = sel?.id === u.id;
                      return (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => (onPick ? onPick(u) : setSelected(u))}
                          aria-label={`Unidade ${u.id}, ${KIND_SHORT[u.kind]}, ${st.label}`}
                          className={`relative flex min-w-0 flex-col items-center justify-center rounded-[3px] border px-0.5 text-center leading-tight transition ${
                            loft ? 'h-[70px] sm:h-[84px]' : 'h-[34px] sm:h-[42px]'
                          } ${active && !onPick ? 'ring-2 ring-[color:var(--ov-cream)]' : ''} ${picked?.has(u.id) ? 'ring-2 ring-[color:var(--ov-gold)] ring-offset-1 ring-offset-[color:var(--ov-bg-2)]' : ''}`}
                          style={{ background: st.bg, borderColor: st.border, color: st.fg }}
                        >
                          {loft ? <span className="absolute inset-x-1 top-1/2 border-t border-dashed opacity-30" style={{ borderColor: st.fg }} /> : null}
                          <span className="text-[10px] font-bold tabular-nums sm:text-xs">{u.id}</span>
                          {stateOf(u) === 'disponivel' && u.price ? <span className="hidden text-[9px] opacity-90 sm:block">{shortPrice(salePrice(u))}</span> : null}
                          {promoActive(u.promo) && stateOf(u) !== 'vendido' ? (
                            <span className="absolute -right-1 -top-1 rounded-full bg-[color:var(--ov-gold)] px-1 text-[7px] font-bold uppercase leading-3 text-[#14110c] sm:text-[8px]">%</span>
                          ) : null}
                          {picked?.has(u.id) ? <span className="absolute -left-1 -top-1 grid h-3.5 w-3.5 place-items-center rounded-full bg-[color:var(--ov-gold)] text-[8px] font-bold text-[#14110c]">✓</span> : null}
                          {loft ? <span className="text-[8px] font-semibold uppercase tracking-wider opacity-80 sm:text-[9px]">Loft</span> : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
          {/* embasamento */}
          <div className="mx-[-2%] rounded-b-md border border-t-0 border-[color:var(--ov-line)] bg-[color:var(--ov-bg-2)] px-3 py-2.5 text-center text-[10px] font-semibold uppercase tracking-widest text-[color:var(--ov-muted)]">
            Lazer e garagens
          </div>
          <p className="mt-2 text-center text-[11px] text-[color:var(--ov-muted)]">Vista da fachada · pontas: 2 dormitórios · meio: studios · 11º: lofts duplex</p>
        </div>
      </div>

      {/* detalhe da unidade */}
      <div className="min-w-0 lg:sticky lg:top-6">
        {sel && selState ? (
          <div className="ov-card overflow-hidden">
            <div className="flex items-start justify-between gap-3 p-5">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-widest" style={{ color: STYLE[selState].fg }}>
                  {STYLE[selState].label}
                </p>
                <p className="ov-serif mt-1 text-3xl">Unidade {sel.id}</p>
                <p className="text-sm text-[color:var(--ov-muted)]">
                  {KIND_LABEL[sel.kind]} · {sel.floor}º pavimento
                </p>
              </div>
              <button type="button" aria-label="Fechar" onClick={() => setSelected(null)} className="rounded-full p-1.5 text-[color:var(--ov-muted)]">
                <X size={18} />
              </button>
            </div>
            <img src={unitPlan(sel)} alt={`Planta da unidade ${sel.id}`} loading="lazy" className="max-h-56 w-full bg-white object-contain" />
            <div className="grid grid-cols-3 gap-3 p-5 text-sm">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-widest text-[color:var(--ov-muted)]">Área</p>
                <p className="font-semibold">{formatArea(sel.area)}</p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-widest text-[color:var(--ov-muted)]">Box</p>
                <p className="font-semibold">{sel.box}</p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-widest text-[color:var(--ov-muted)]">Valor</p>
                <p className="font-semibold">{selState === 'vendido' || !sel.price ? '—' : formatBRL(salePrice(sel) ?? sel.price)}</p>
                {selState !== 'vendido' && promoActive(sel.promo) ? (
                  <p className="text-[11px] text-[color:var(--ov-gold-2)]">
                    Promoção −{formatBRL(sel.promo.amount)} · {promoDaysLeft(sel.promo)} dia(s)
                  </p>
                ) : null}
              </div>
            </div>
            <div className="border-t border-[color:var(--ov-line)] p-4">
              {selState === 'disponivel' && proposeHref ? (
                <Link to={proposeHref(sel)} className="ov-btn ov-btn-gold w-full">
                  Fazer proposta desta unidade <ArrowRight size={16} />
                </Link>
              ) : null}
              {selState === 'reservado' ? <p className="text-sm text-[color:var(--ov-muted)]">Reservada{typeof reserved[sel.id] === 'string' ? ` (proposta ${reserved[sel.id]})` : ''}. Escolha outra unidade.</p> : null}
              {selState === 'vendido' ? <p className="text-sm text-[color:var(--ov-muted)]">Vendida.</p> : null}
              {adminHref ? (
                <Link to={adminHref} className="ov-btn ov-btn-ghost mt-2 w-full">
                  Editar na tabela de vendas
                </Link>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="ov-card p-5 text-sm text-[color:var(--ov-muted)]">Toque numa unidade do prédio para ver a planta, a área, o box e o valor{proposeHref ? ' e abrir a proposta' : ''}.</div>
        )}
      </div>
    </div>
  );
}
