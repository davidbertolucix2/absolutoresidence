import { useEffect, useMemo, useRef, useState } from 'react';
import { BuildingMirror } from '../../BuildingMirror';
import { Link } from 'react-router-dom';
import { applyLiveTable, formatBRL, KIND_SHORT, tableMeta, UNITS, type UnitKind, type UnitStatus } from '../../../data/units';
import { contractCommission } from '../../commission';
import { useStore } from '../../store';
import { YesWordmark } from '../../chrome';
import { ADMIN_REP_ID } from '../../auth';
import { crmApi } from '../../crmApi';
import { CRM_STAGES, STALE_DAYS } from '../../crm';
import { daysBetween } from '../../format';
import { DEVELOPMENT_LIST, getDevelopment } from '../../../data/developments';

const TONE: Record<UnitStatus, string> = { disponivel: '#79d2ad', reservado: '#e9c776', vendido: '#4a4f59' };
const KINDS: UnitKind[] = ['studio', 'apto', 'loft'];
const mi = (v: number) => (v >= 1e6 ? `R$ ${(v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} mi` : formatBRL(v));

/** Painel da gestão: VGV que ainda temos, vendas, funil do CRM, corretores e pendências financeiras. */
export function AdminOverview() {
  const { data, mergeRemote } = useStore();
  const [tick, setTick] = useState(0);
  const [online, setOnline] = useState({ crm: false, table: false });
  const mergeRef = useRef(mergeRemote);
  mergeRef.current = mergeRemote;

  useEffect(() => {
    document.title = 'Painel — YES Construtora';
    crmApi.list().then((res) => {
      if (res.ok) {
        mergeRef.current(res.data.entries);
        setOnline((o) => ({ ...o, crm: true }));
      }
    });
    crmApi.table('absoluto', true).then((res) => {
      if (res.ok) {
        applyLiveTable({ units: res.data.units as Record<string, { status: UnitStatus; price: number | null }>, updatedAt: res.data.updatedAt, cub: res.data.cub });
        setOnline((o) => ({ ...o, table: true }));
        setTick((t) => t + 1);
      }
    });
  }, []);

  const inv = useMemo(() => {
    const by: Record<UnitStatus, { n: number; vgv: number }> = { disponivel: { n: 0, vgv: 0 }, reservado: { n: 0, vgv: 0 }, vendido: { n: 0, vgv: 0 } };
    const kinds = Object.fromEntries(KINDS.map((k) => [k, { free: 0, vgv: 0, area: 0, total: 0, sold: 0 }])) as Record<UnitKind, { free: number; vgv: number; area: number; total: number; sold: number }>;
    for (const u of UNITS) {
      by[u.status].n++;
      by[u.status].vgv += u.status === 'vendido' ? 0 : u.price ?? 0;
      kinds[u.kind].total++;
      if (u.status === 'disponivel') {
        kinds[u.kind].free++;
        kinds[u.kind].vgv += u.price ?? 0;
        kinds[u.kind].area += u.area;
      }
      if (u.status === 'vendido') kinds[u.kind].sold++;
    }
    return { by, kinds };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick]);

  const contracts = data.contracts;
  const won = contracts.filter((c) => c.stage === 'vendida');
  const lost = contracts.filter((c) => c.stage === 'perdida');
  const active = contracts.filter((c) => c.stage !== 'vendida' && c.stage !== 'perdida');
  const vgvWon = won.reduce((a, c) => a + c.total, 0);
  const conversion = won.length + lost.length ? Math.round((won.length / (won.length + lost.length)) * 100) : null;
  const ticket = won.length ? vgvWon / won.length : 0;
  const pixToCheck = contracts.filter((c) => c.reservation.pix === 'informado');
  const pixOk = contracts.filter((c) => c.reservation.pix === 'confirmado');
  const commissionDue = contracts.filter((c) => c.commissionStatus === 'a_receber').reduce((a, c) => a + contractCommission(c), 0);
  const awaitingSign = contracts.filter((c) => c.signature?.status === 'enviado');
  const stale = active.filter((c) => daysBetween(c.activity[c.activity.length - 1]?.at ?? c.createdAt) >= STALE_DAYS);
  const noPix = active.filter((c) => c.reservation.signedAt && c.reservation.pix === 'pendente' && daysBetween(c.reservation.signedAt) >= 2);

  const months = useMemo(() => {
    const out: { label: string; key: string; n: number; vgv: number; won: number }[] = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      out.push({ key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''), n: 0, vgv: 0, won: 0 });
    }
    for (const c of contracts) {
      const m = out.find((o) => c.createdAt.startsWith(o.key));
      if (m) {
        m.n++;
        m.vgv += c.total;
        if (c.stage === 'vendida') m.won++;
      }
    }
    return out;
  }, [contracts]);
  const maxN = Math.max(1, ...months.map((m) => m.n));

  const reps = data.reps
    .filter((r) => r.id !== ADMIN_REP_ID)
    .map((r) => {
      const mine = contracts.filter((c) => c.repId === r.id);
      const sold = mine.filter((c) => c.stage === 'vendida');
      return { r, n: mine.length, sold: sold.length, vgv: sold.reduce((a, c) => a + c.total, 0), pipe: mine.filter((c) => c.stage !== 'vendida' && c.stage !== 'perdida').reduce((a, c) => a + c.total, 0) };
    })
    .filter((x) => x.n > 0)
    .sort((a, b) => b.vgv - a.vgv || b.pipe - a.pipe)
    .slice(0, 8);

  // VGV vendido x VGV total: venda do CRM pelo valor real; vendas antigas (sem preço na tabela) pelo R$/m² médio da tipologia
  const vgv = useMemo(() => {
    const rate: Record<string, { v: number; a: number }> = {};
    for (const u of UNITS) {
      if (u.price) {
        rate[u.kind] ??= { v: 0, a: 0 };
        rate[u.kind].v += u.price;
        rate[u.kind].a += u.area;
      }
    }
    const crmSold: Record<string, number> = {};
    for (const c of won) if ((c.development ?? 'absoluto') === 'absoluto' && c.unitId) crmSold[c.unitId] = c.total;
    let sold = 0;
    let estimated = 0;
    for (const u of UNITS) {
      if (u.status !== 'vendido') continue;
      if (crmSold[u.id]) sold += crmSold[u.id];
      else {
        const r = rate[u.kind];
        const v = r && r.a ? (r.v / r.a) * u.area : 0;
        sold += v;
        estimated += v;
      }
    }
    const total = sold + inv.by.disponivel.vgv + inv.by.reservado.vgv;
    return { sold, total, estimated, left: total - sold, pct: total ? Math.round((sold / total) * 100) : 0 };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, won.length, vgvWon]);

  const totalUnits = UNITS.length;
  const soldPct = Math.round((inv.by.vendido.n / totalUnits) * 100);

  return (
    <div>
      <div className="hidden lg:block">
        <YesWordmark sub="Painel da gestão" />
      </div>
      <h1 className="ov-serif text-3xl sm:text-4xl lg:mt-6">Painel comercial</h1>
      <p className="mt-2 text-sm text-[color:var(--ov-muted)]">
        {online.table ? `Tabela ao vivo${tableMeta().updatedAt ? ` · atualizada ${new Date(tableMeta().updatedAt!).toLocaleDateString('pt-BR')}` : ''}` : 'Tabela de vendas embutida (banco não conectado)'} ·{' '}
        {online.crm ? 'CRM online' : 'CRM deste navegador'}
      </p>

      <VgvCandles sold={vgv.sold} total={vgv.total} left={vgv.left} pct={vgv.pct} estimated={vgv.estimated > 0} />

      {/* VGV */}
      <div className="mt-3 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Kpi label="VGV a vender" value={mi(inv.by.disponivel.vgv)} hint={`${inv.by.disponivel.n} unidades disponíveis`} accent />
        <Kpi label="VGV reservado" value={mi(inv.by.reservado.vgv)} hint={`${inv.by.reservado.n} unidades reservadas`} />
        <Kpi label="VGV em estoque" value={mi(inv.by.disponivel.vgv + inv.by.reservado.vgv)} hint="disponível + reservado, preço de tabela" />
        <Kpi label="Vendido pelo CRM" value={mi(vgvWon)} hint={`${won.length} venda(s) · ticket ${ticket ? mi(ticket) : '—'}`} />
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Kpi label="Unidades vendidas" value={`${inv.by.vendido.n} de ${totalUnits}`} hint={`${soldPct}% do empreendimento`} bar={soldPct} />
        <Kpi label="Em negociação" value={String(active.length)} hint={mi(active.reduce((a, c) => a + c.total, 0))} />
        <Kpi label="Conversão" value={conversion == null ? '—' : `${conversion}%`} hint="vendidas ÷ (vendidas + perdidas)" />
        <Kpi label="Comissões a pagar" value={formatBRL(commissionDue)} hint="8% sobre entradas confirmadas" />
      </div>

      {/* pendências */}
      {pixToCheck.length || noPix.length || stale.length || awaitingSign.length ? (
        <section className="mt-6 grid grid-cols-[minmax(0,1fr)] [&>*]:min-w-0 gap-3 md:grid-cols-4">
          <Alert n={pixToCheck.length} text="sinal(is) Pix para conferir" to="/admin/propostas" />
          <Alert n={noPix.length} text="reserva(s) assinada(s) sem sinal há 2+ dias" to="/admin/propostas" />
          <Alert n={awaitingSign.length} text="contrato(s) aguardando assinatura" to="/admin/propostas" />
          <Alert n={stale.length} text={`proposta(s) parada(s) há ${STALE_DAYS}+ dias`} to="/admin/propostas" />
        </section>
      ) : null}

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] [&>*]:min-w-0 gap-6 xl:grid-cols-2">
        {/* tipologias */}
        <section className="ov-card p-5">
          <h2 className="ov-serif text-2xl">Estoque por tipologia</h2>
          <div className="-mx-1 mt-4 overflow-x-auto px-1">
          <table className="w-full min-w-[440px] text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-widest text-[color:var(--ov-muted)]">
                <th className="py-2">Tipologia</th>
                <th className="py-2 text-right">Livres</th>
                <th className="py-2 text-right">VGV livre</th>
                <th className="py-2 text-right">R$/m² médio</th>
                <th className="py-2 text-right">Vendidas</th>
              </tr>
            </thead>
            <tbody>
              {KINDS.map((k) => {
                const x = inv.kinds[k];
                return (
                  <tr key={k} className="border-t border-[color:var(--ov-line)]">
                    <td className="py-2">{KIND_SHORT[k]}</td>
                    <td className="py-2 text-right">
                      {x.free}/{x.total}
                    </td>
                    <td className="py-2 text-right tabular-nums">{mi(x.vgv)}</td>
                    <td className="py-2 text-right tabular-nums">{x.area ? formatBRL(x.vgv / x.area) : '—'}</td>
                    <td className="py-2 text-right">{x.sold}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
          <div className="mt-4 flex h-3 overflow-hidden rounded-full">
            {(['vendido', 'reservado', 'disponivel'] as UnitStatus[]).map((s) => (
              <div key={s} style={{ width: `${(inv.by[s].n / totalUnits) * 100}%`, background: TONE[s] }} title={`${s}: ${inv.by[s].n}`} />
            ))}
          </div>
          <p className="mt-2 flex gap-4 text-xs text-[color:var(--ov-muted)]">
            {(['disponivel', 'reservado', 'vendido'] as UnitStatus[]).map((s) => (
              <span key={s}>
                <i className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: TONE[s] }} />
                {s} {inv.by[s].n}
              </span>
            ))}
          </p>
        </section>

        {/* espelho do prédio */}
        <section className="ov-card p-5 xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="ov-serif text-2xl">Espelho de vendas</h2>
            <Link to="/admin/tabela" className="text-xs font-semibold text-[color:var(--ov-gold-2)]">
              Editar tabela →
            </Link>
          </div>
          <BuildingMirror adminHref="/admin/tabela" />
        </section>

        {/* funil */}
        <section className="ov-card p-5">
          <div className="flex items-center justify-between">
            <h2 className="ov-serif text-2xl">Funil do CRM</h2>
            <Link to="/admin/propostas" className="text-xs font-semibold text-[color:var(--ov-gold-2)]">
              Abrir CRM →
            </Link>
          </div>
          <div className="mt-4 space-y-2">
            {CRM_STAGES.map((s) => {
              const items = contracts.filter((c) => c.stage === s.id);
              const max = Math.max(1, ...CRM_STAGES.map((x) => contracts.filter((c) => c.stage === x.id).length));
              return (
                <div key={s.id} className="grid grid-cols-[120px_1fr_110px] items-center gap-3 text-sm">
                  <span>{s.label}</span>
                  <div className="h-6 rounded-md bg-white/5">
                    <div className="h-6 rounded-md" style={{ width: `${(items.length / max) * 100}%`, background: s.tone, minWidth: items.length ? 8 : 0 }} />
                  </div>
                  <span className="text-right tabular-nums text-[color:var(--ov-muted)]">
                    {items.length} · {mi(items.reduce((a, c) => a + c.total, 0))}
                  </span>
                </div>
              );
            })}
          </div>
          <p className="mt-4 text-xs text-[color:var(--ov-muted)]">
            Sinais confirmados: {pixOk.length} ({formatBRL(pixOk.length * (data.company.reservationAmount || 1000))}) · por empreendimento:{' '}
            {DEVELOPMENT_LIST.map((d) => `${d.short} ${contracts.filter((c) => getDevelopment(c.development).id === d.id).length}`).join(' · ')}
          </p>
        </section>

        {/* propostas por mês */}
        <section className="ov-card p-5">
          <h2 className="ov-serif text-2xl">Propostas por mês</h2>
          <div className="mt-6 flex h-40 items-end gap-3">
            {months.map((m) => (
              <div key={m.key} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-xs tabular-nums">{m.n || ''}</span>
                <div className="relative w-full rounded-t-md bg-[color:var(--ov-gold)]/30" style={{ height: `${(m.n / maxN) * 110}px`, minHeight: m.n ? 6 : 2 }}>
                  <div className="absolute bottom-0 w-full rounded-t-md bg-[color:var(--ov-gold)]" style={{ height: m.n ? `${(m.won / m.n) * 100}%` : 0 }} />
                </div>
                <span className="text-[11px] uppercase text-[color:var(--ov-muted)]">{m.label}</span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-[color:var(--ov-muted)]">Barra clara: propostas recebidas · dourado: viraram venda.</p>
        </section>
      </div>

      {/* corretores */}
      <section className="ov-card mt-6 p-5">
        <h2 className="ov-serif text-2xl">Corretores</h2>
        {reps.length === 0 ? (
          <p className="mt-3 text-sm text-[color:var(--ov-muted)]">Nenhuma proposta de corretor ainda.</p>
        ) : (
          <div className="-mx-1 mt-4 overflow-x-auto px-1">
          <table className="w-full min-w-[440px] text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-widest text-[color:var(--ov-muted)]">
                <th className="py-2">Corretor</th>
                <th className="py-2 text-right">Propostas</th>
                <th className="py-2 text-right">Vendas</th>
                <th className="py-2 text-right">VGV vendido</th>
                <th className="py-2 text-right">Em negociação</th>
              </tr>
            </thead>
            <tbody>
              {reps.map((x) => (
                <tr key={x.r.id} className="border-t border-[color:var(--ov-line)]">
                  <td className="py-2">{x.r.fullName}</td>
                  <td className="py-2 text-right">{x.n}</td>
                  <td className="py-2 text-right">{x.sold}</td>
                  <td className="py-2 text-right tabular-nums">{mi(x.vgv)}</td>
                  <td className="py-2 text-right tabular-nums">{mi(x.pipe)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
      </section>
    </div>
  );
}

function Kpi({ label, value, hint, accent, bar }: { label: string; value: string; hint: string; accent?: boolean; bar?: number }) {
  return (
    <article className={`ov-card min-w-0 p-4 sm:p-5 ${accent ? 'border-[color:var(--ov-gold)]/60' : ''}`}>
      <p className="text-[10px] font-semibold uppercase tracking-widest text-[color:var(--ov-muted)] sm:text-[11px]">{label}</p>
      <p className={`ov-serif mt-2 truncate text-2xl sm:text-3xl ${accent ? 'text-[color:var(--ov-gold-2)]' : ''}`}>{value}</p>
      {bar != null ? (
        <div className="mt-2 h-1.5 rounded-full bg-white/10">
          <div className="h-1.5 rounded-full bg-[color:var(--ov-gold)]" style={{ width: `${bar}%` }} />
        </div>
      ) : null}
      <p className="mt-1 text-xs text-[color:var(--ov-muted)]">{hint}</p>
    </article>
  );
}

/** Duas velas: VGV vendido e VGV total do empreendimento. */
function VgvCandles({ sold, total, left, pct, estimated }: { sold: number; total: number; left: number; pct: number; estimated: boolean }) {
  return (
    <section className="ov-card mt-6 flex items-end gap-5 p-4 sm:gap-8 sm:p-5">
      <div className="flex h-40 shrink-0 items-end gap-3 sm:h-44 sm:gap-4">
        <Candle label="Vendido" value={sold} pct={pct} solid />
        <Candle label="Total" value={total} pct={100} />
      </div>
      <div className="min-w-0 flex-1 pb-1">
        <p className="text-[10px] font-semibold uppercase tracking-widest text-[color:var(--ov-muted)] sm:text-[11px]">VGV do empreendimento</p>
        <p className="ov-serif mt-1 text-3xl text-[color:var(--ov-gold-2)] sm:text-4xl">{pct}%</p>
        <p className="text-xs text-[color:var(--ov-muted)]">já vendido</p>
        <div className="mt-3 space-y-1 text-sm">
          <p className="flex justify-between gap-2"><span className="text-[color:var(--ov-muted)]">Vendido</span><b className="tabular-nums">{mi(sold)}</b></p>
          <p className="flex justify-between gap-2"><span className="text-[color:var(--ov-muted)]">Falta vender</span><b className="tabular-nums">{mi(left)}</b></p>
          <p className="flex justify-between gap-2"><span className="text-[color:var(--ov-muted)]">Total</span><b className="tabular-nums">{mi(total)}</b></p>
        </div>
        {estimated ? <p className="mt-2 text-[10px] leading-snug text-[color:var(--ov-muted)]">Vendas anteriores ao CRM estimadas pelo R$/m² da tabela atual.</p> : null}
      </div>
    </section>
  );
}

function Candle({ label, value, pct, solid }: { label: string; value: number; pct: number; solid?: boolean }) {
  return (
    <div className="flex h-full w-12 flex-col items-center sm:w-14">
      <div className="relative w-full flex-1">
        <div className="absolute inset-x-0 bottom-0 rounded-md border border-[color:var(--ov-gold)]/35 bg-white/[.03]" style={{ height: '100%' }} />
        <div
          className={`absolute inset-x-0 bottom-0 rounded-md ${solid ? 'bg-[linear-gradient(180deg,var(--ov-gold-2),var(--ov-gold))]' : 'bg-[color:var(--ov-gold)]/25'}`}
          style={{ height: `${Math.max(pct, 2)}%` }}
        />
        <span className={`absolute inset-x-0 text-center text-[10px] font-bold tabular-nums ${solid && pct > 18 ? 'text-[#16120c]' : 'text-[color:var(--ov-cream)]'}`} style={{ bottom: solid && pct > 18 ? `calc(${pct}% - 18px)` : `calc(${Math.max(pct, 2)}% + 4px)` }}>
          {value >= 1e6 ? `${(value / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}mi` : `${Math.round(value / 1e3)}mil`}
        </span>
      </div>
      <p className="mt-1.5 text-[10px] font-semibold uppercase tracking-wider text-[color:var(--ov-muted)]">{label}</p>
    </div>
  );
}

function Alert({ n, text, to }: { n: number; text: string; to: string }) {
  if (!n) return <div className="hidden md:block" />;
  return (
    <Link to={to} className="rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4 text-sm">
      <b className="ov-serif mr-2 text-2xl">{n}</b>
      {text}
    </Link>
  );
}
