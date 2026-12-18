import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { applyLiveTable, FLOORS, formatBRL, KIND_SHORT, tableMeta, UNITS, type UnitKind, type UnitStatus } from '../../../data/units';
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

  const totalUnits = UNITS.length;
  const soldPct = Math.round((inv.by.vendido.n / totalUnits) * 100);

  return (
    <div>
      <YesWordmark sub="Painel da gestão" />
      <h1 className="ov-serif mt-6 text-4xl">Painel comercial</h1>
      <p className="mt-2 text-sm text-[color:var(--ov-muted)]">
        {online.table ? `Tabela ao vivo${tableMeta().updatedAt ? ` · atualizada ${new Date(tableMeta().updatedAt!).toLocaleDateString('pt-BR')}` : ''}` : 'Tabela de vendas embutida (banco não conectado)'} ·{' '}
        {online.crm ? 'CRM online' : 'CRM deste navegador'}
      </p>

      {/* VGV */}
      <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="VGV a vender" value={mi(inv.by.disponivel.vgv)} hint={`${inv.by.disponivel.n} unidades disponíveis`} accent />
        <Kpi label="VGV reservado" value={mi(inv.by.reservado.vgv)} hint={`${inv.by.reservado.n} unidades reservadas`} />
        <Kpi label="VGV em estoque" value={mi(inv.by.disponivel.vgv + inv.by.reservado.vgv)} hint="disponível + reservado, preço de tabela" />
        <Kpi label="Vendido pelo CRM" value={mi(vgvWon)} hint={`${won.length} venda(s) · ticket ${ticket ? mi(ticket) : '—'}`} />
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Unidades vendidas" value={`${inv.by.vendido.n} de ${totalUnits}`} hint={`${soldPct}% do empreendimento`} bar={soldPct} />
        <Kpi label="Em negociação" value={String(active.length)} hint={mi(active.reduce((a, c) => a + c.total, 0))} />
        <Kpi label="Conversão" value={conversion == null ? '—' : `${conversion}%`} hint="vendidas ÷ (vendidas + perdidas)" />
        <Kpi label="Comissões a pagar" value={formatBRL(commissionDue)} hint="8% sobre entradas confirmadas" />
      </div>

      {/* pendências */}
      {pixToCheck.length || noPix.length || stale.length || awaitingSign.length ? (
        <section className="mt-6 grid gap-3 md:grid-cols-4">
          <Alert n={pixToCheck.length} text="sinal(is) Pix para conferir" to="/admin/propostas" />
          <Alert n={noPix.length} text="reserva(s) assinada(s) sem sinal há 2+ dias" to="/admin/propostas" />
          <Alert n={awaitingSign.length} text="contrato(s) aguardando assinatura" to="/admin/propostas" />
          <Alert n={stale.length} text={`proposta(s) parada(s) há ${STALE_DAYS}+ dias`} to="/admin/propostas" />
        </section>
      ) : null}

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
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

        {/* mapa por andar */}
        <section className="ov-card p-5">
          <div className="flex items-center justify-between">
            <h2 className="ov-serif text-2xl">Espelho de vendas</h2>
            <Link to="/admin/tabela" className="text-xs font-semibold text-[color:var(--ov-gold-2)]">
              Editar tabela →
            </Link>
          </div>
          <div className="mt-4 grid gap-1">
            {[...FLOORS].reverse().map((f) => (
              <div key={f} className="grid grid-cols-[34px_repeat(6,1fr)] items-center gap-1 text-[10px]">
                <span className="text-right text-[color:var(--ov-muted)]">{f}º</span>
                {UNITS.filter((u) => u.floor === f).map((u) => (
                  <span key={u.id} className="rounded px-1 py-1.5 text-center font-semibold text-[#14110c]" style={{ background: TONE[u.status], color: u.status === 'vendido' ? '#b8bcc4' : '#14110c' }} title={`${u.id} · ${u.status}${u.price ? ` · ${formatBRL(u.price)}` : ''}`}>
                    {u.id}
                  </span>
                ))}
              </div>
            ))}
          </div>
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
    <article className={`ov-card p-5 ${accent ? 'border-[color:var(--ov-gold)]/60' : ''}`}>
      <p className="text-[11px] font-semibold uppercase tracking-widest text-[color:var(--ov-muted)]">{label}</p>
      <p className={`ov-serif mt-2 text-3xl ${accent ? 'text-[color:var(--ov-gold-2)]' : ''}`}>{value}</p>
      {bar != null ? (
        <div className="mt-2 h-1.5 rounded-full bg-white/10">
          <div className="h-1.5 rounded-full bg-[color:var(--ov-gold)]" style={{ width: `${bar}%` }} />
        </div>
      ) : null}
      <p className="mt-1 text-xs text-[color:var(--ov-muted)]">{hint}</p>
    </article>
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
