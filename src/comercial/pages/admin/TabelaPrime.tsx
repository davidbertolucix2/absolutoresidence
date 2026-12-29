// Gestão › Tabela › Prime: preço, situação e promoção das 10 unidades do Prime Residence (api/tables?dev=prime).
import { useCallback, useEffect, useState } from 'react';
import { crmApi } from '../../crmApi';
import { primaryBtn, secondaryBtn, fieldClass } from '../../chrome';
import { MoneyInput } from '../../MoneyField';
import { formatBRL, promoActive, type Promo, type UnitStatus } from '../../../data/units';
import { applyPrimeTable, PRIME_TABLE_LABEL, PRIME_UNITS, primeSeed } from '../../../data/prime';

type Row = { status: UnitStatus; price: number | null; promo?: Promo | null };
type Log = { at: string; by: string; text: string };

const STATUS_LABEL: Record<UnitStatus, string> = { disponivel: 'Disponível', reservado: 'Reservado', vendido: 'Vendido' };

export function AdminTabelaPrime() {
  const [units, setUnits] = useState<Record<string, Row>>(primeSeed());
  const [draft, setDraft] = useState<Record<string, Row>>({});
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [log, setLog] = useState<Log[]>([]);
  const [msg, setMsg] = useState('');
  const [pct, setPct] = useState('');
  const [promoIds, setPromoIds] = useState<string[]>([]);
  const [promoAmount, setPromoAmount] = useState(0);
  const [promoUntil, setPromoUntil] = useState('');

  const load = useCallback(async () => {
    const res = await crmApi.table('prime', true);
    if (!res.ok) {
      setMsg(res.error);
      return;
    }
    const rows = Object.keys(res.data.units).length ? (res.data.units as Record<string, Row>) : primeSeed();
    setUnits(rows);
    setDraft({});
    setUpdatedAt(res.data.updatedAt);
    applyPrimeTable({ units: rows, updatedAt: res.data.updatedAt });
    const lg = await crmApi.tableLog('prime');
    if (lg.ok) setLog(lg.data.log);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const post = async (body: Record<string, unknown>, done: string) => {
    setMsg('Salvando…');
    const res = await crmApi.tablePost({ dev: 'prime', ...body });
    if (!res.ok) {
      setMsg(res.error);
      return false;
    }
    setMsg(res.data.log?.text || done);
    await load();
    return true;
  };

  const row = (id: string): Row => ({ ...units[id], ...draft[id] });
  const edit = (id: string, patch: Partial<Row>) => setDraft((d) => ({ ...d, [id]: { ...row(id), ...patch } }));
  const dirty = Object.keys(draft).length > 0;
  const free = PRIME_UNITS.filter((u) => units[u.id]?.status === 'disponivel').length;

  return (
    <div className="mt-6 space-y-6">
      <div className="rounded-2xl border border-[color:var(--ov-line)] px-4 py-3 text-sm">
        <b>Prime Residence · Campo Bom/RS</b>{' '}
        <span className="text-[color:var(--ov-muted)]">
          · {free} de {PRIME_UNITS.length} disponíveis · {updatedAt ? `atualizada em ${new Date(updatedAt).toLocaleString('pt-BR')}` : `${PRIME_TABLE_LABEL} (Drive, 16/12/2026)`}
        </span>
        <p className="mt-1 text-xs text-[color:var(--ov-muted)]">
          Valores corrigidos pelo CUB R16-A (RS). Reserva assinada vira reservado e venda fechada vira vendido sozinhas pelo CRM, como no Absoluto.
        </p>
      </div>
      {msg ? <p className="text-sm text-[color:var(--ov-muted)]">{msg}</p> : null}

      <div className="ov-card overflow-x-auto p-0">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="text-left text-xs uppercase tracking-wider text-[color:var(--ov-muted)]">
            <tr>
              <th className="p-3">Apto</th>
              <th className="p-3">Posição</th>
              <th className="p-3">Box · depósito</th>
              <th className="p-3">Situação</th>
              <th className="p-3">Preço</th>
              <th className="p-3">Promoção</th>
            </tr>
          </thead>
          <tbody>
            {PRIME_UNITS.map((u) => {
              const r = row(u.id);
              return (
                <tr key={u.id} className={`border-t border-[color:var(--ov-line)] ${draft[u.id] ? 'bg-[color:var(--ov-gold)]/5' : ''}`}>
                  <td className="p-3 font-semibold">{u.id}</td>
                  <td className="p-3">
                    {u.floor}º · {u.side}
                  </td>
                  <td className="p-3 text-[color:var(--ov-muted)]">
                    {u.box} · {u.deposit}
                  </td>
                  <td className="p-3">
                    <select className={`${fieldClass} !py-1.5`} value={r.status} onChange={(e) => edit(u.id, { status: e.target.value as UnitStatus })}>
                      {(Object.keys(STATUS_LABEL) as UnitStatus[]).map((s) => (
                        <option key={s} value={s}>
                          {STATUS_LABEL[s]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="p-3">
                    <MoneyInput value={r.price ?? 0} onChange={(v) => edit(u.id, { price: v })} className={`${fieldClass} !py-1.5`} />
                  </td>
                  <td className="p-3 text-xs">
                    {promoActive(units[u.id]?.promo) ? (
                      <span className="text-[color:var(--ov-gold-2)]">
                        −{formatBRL(units[u.id]!.promo!.amount)} até {units[u.id]!.promo!.until.split('-').reverse().join('/')}
                      </span>
                    ) : (
                      <label className="inline-flex items-center gap-1.5 text-[color:var(--ov-muted)]">
                        <input
                          type="checkbox"
                          className="accent-[#c9a96e]"
                          checked={promoIds.includes(u.id)}
                          disabled={r.status === 'vendido'}
                          onChange={(e) => setPromoIds((ids) => (e.target.checked ? [...ids, u.id] : ids.filter((x) => x !== u.id)))}
                        />
                        marcar
                      </label>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className={primaryBtn}
          disabled={!dirty}
          onClick={() =>
            post(
              {
                action: 'set',
                changes: Object.fromEntries(Object.entries(draft).map(([id, r]) => [id, { status: r.status, price: r.price || undefined }])),
              },
              'Tabela do Prime salva.',
            )
          }
        >
          Salvar alterações
        </button>
        {dirty ? (
          <button type="button" className={secondaryBtn} onClick={() => setDraft({})}>
            Descartar
          </button>
        ) : null}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="ov-card space-y-3 p-5">
          <h3 className="ov-serif text-xl">Reajuste</h3>
          <p className="text-xs text-[color:var(--ov-muted)]">Aplica o percentual em todas as unidades não vendidas (ex.: variação do CUB R16-A no mês). Arredonda para R$ 1.000.</p>
          <div className="flex gap-2">
            <input className={fieldClass} inputMode="decimal" placeholder="Ex.: 0,45" value={pct} onChange={(e) => setPct(e.target.value)} />
            <button
              type="button"
              className={secondaryBtn}
              disabled={!pct.trim()}
              onClick={() => post({ action: 'reajuste', pct: Number(pct.replace(',', '.')) }, 'Reajuste aplicado.').then((ok) => ok && setPct(''))}
            >
              Aplicar %
            </button>
          </div>
        </div>
        <div className="ov-card space-y-3 p-5">
          <h3 className="ov-serif text-xl">Promoção</h3>
          <p className="text-xs text-[color:var(--ov-muted)]">
            Marque as unidades na tabela acima ({promoIds.length ? promoIds.join(', ') : 'nenhuma marcada'}), informe o desconto e até quando vale. Só corretores e gestão veem.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <MoneyInput value={promoAmount} onChange={setPromoAmount} className={fieldClass} />
            <input type="date" className={fieldClass} value={promoUntil} onChange={(e) => setPromoUntil(e.target.value)} />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={primaryBtn}
              disabled={!promoIds.length || !(promoAmount > 0) || !promoUntil}
              onClick={() => post({ action: 'promo', ids: promoIds, amount: promoAmount, until: promoUntil }, 'Promoção criada.').then((ok) => ok && setPromoIds([]))}
            >
              Criar promoção
            </button>
            {PRIME_UNITS.some((u) => promoActive(units[u.id]?.promo)) ? (
              <button
                type="button"
                className={secondaryBtn}
                onClick={() => post({ action: 'promo-clear', ids: PRIME_UNITS.filter((u) => promoActive(units[u.id]?.promo)).map((u) => u.id) }, 'Promoções encerradas.')}
              >
                Encerrar promoções
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {log.length ? (
        <div className="ov-card p-5">
          <h3 className="ov-serif text-xl">Histórico</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {log.slice(0, 20).map((l, i) => (
              <li key={i} className="border-b border-[color:var(--ov-line)] pb-2">
                <span className="text-xs text-[color:var(--ov-muted)]">{new Date(l.at).toLocaleString('pt-BR')} · {l.by}</span>
                <br />
                {l.text}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
