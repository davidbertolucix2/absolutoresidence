// Dados de teste: excluir propostas, contratos e comissões (no servidor e neste aparelho), clientes e
// corretores de teste, sem entrar nos números do painel. A unidade reservada/vendida por uma proposta
// excluída volta a ficar disponível na tabela.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { fieldClass, primaryBtn, secondaryBtn } from '../../chrome';
import { crmApi } from '../../crmApi';
import { ADMIN_REP_ID } from '../../auth';
import { useStore } from '../../store';
import { formatBRL } from '../../../data/units';
import { getDevelopment } from '../../../data/developments';

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');

export function AdminLimpeza() {
  const { data, mergeRemote, removeCrmMany, deleteClient, deleteRep, wipeLocal } = useStore();
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmAll, setConfirmAll] = useState('');
  const mergeRef = useRef(mergeRemote);
  mergeRef.current = mergeRemote;

  const refresh = useCallback(async () => {
    const res = await crmApi.list();
    if (res.ok) mergeRef.current(res.data.entries);
    else if (res.code === 401) setMsg('Digite a senha do CRM no painel de Propostas para apagar também no servidor.');
  }, []);
  useEffect(() => {
    document.title = 'Dados de teste — YES Construtora';
    void refresh();
  }, [refresh]);

  const records = useMemo(() => [...data.contracts].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [data.contracts]);
  const clientName = (id: string) => data.clients.find((c) => c.id === id)?.name ?? '—';
  const repName = (id: string) => data.reps.find((r) => r.id === id)?.fullName ?? '—';
  const reps = data.reps.filter((r) => r.id !== ADMIN_REP_ID && r.id !== data.session?.repId);
  const toggle = (id: string) => setSel((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    return n;
  });

  const removeSelected = async () => {
    if (!sel.size || !window.confirm(`Excluir ${sel.size} proposta(s) com contrato e comissão? Não dá para desfazer.`)) return;
    setBusy(true);
    const out = await removeCrmMany([...sel]);
    setBusy(false);
    setSel(new Set());
    setMsg(out.ok ? `${sel.size} proposta(s) excluída(s).` : `Excluídas deste aparelho, mas o servidor recusou: ${out.error}`);
  };

  const removeAll = async () => {
    if (confirmAll !== 'APAGAR') return;
    setBusy(true);
    const out = await removeCrmMany('all');
    setBusy(false);
    setConfirmAll('');
    setMsg(out.ok ? `Todas as propostas foram apagadas (${out.removed} no servidor).` : `Apagadas deste aparelho, mas o servidor recusou: ${out.error}`);
  };

  const card = 'ov-card space-y-3 p-5';
  return (
    <div className="space-y-6">
      <div>
        <p className="ov-kicker">Fase de testes</p>
        <h1 className="ov-serif mt-2 text-3xl sm:text-4xl">Dados de teste</h1>
        <p className="mt-2 hidden sm:block max-w-3xl text-sm text-[color:var(--ov-muted)]">
          Exclua o que foi criado para testar. Proposta excluída leva junto o contrato, a reserva e a comissão, some do painel, dos números de VGV e também do
          aparelho do corretor. Se ela tinha reservado ou vendido uma unidade, a unidade volta a ficar disponível.
        </p>
        {msg ? <p className="mt-3 text-sm text-[color:var(--ov-gold-2)]">{msg}</p> : null}
      </div>

      <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="ov-serif text-xl">Propostas, contratos e comissões ({records.length})</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={secondaryBtn} onClick={() => setSel(sel.size === records.length ? new Set() : new Set(records.map((r) => r.id)))}>
              {sel.size === records.length && records.length ? 'Desmarcar todas' : 'Marcar todas'}
            </button>
            <button type="button" className={`${primaryBtn} inline-flex items-center gap-2`} disabled={!sel.size || busy} onClick={() => void removeSelected()}>
              <Trash2 size={15} /> Excluir selecionadas ({sel.size})
            </button>
          </div>
        </div>
        {records.length === 0 ? <p className="text-sm text-[color:var(--ov-muted)]">Nenhuma proposta.</p> : null}
        <ul className="max-h-[28rem] divide-y divide-[color:var(--ov-line)] overflow-y-auto">
          {records.map((r) => (
            <li key={r.id}>
              <label className="flex cursor-pointer items-center gap-3 py-2.5 text-sm">
                <input type="checkbox" checked={sel.has(r.id)} onChange={() => toggle(r.id)} />
                <span className="w-24 shrink-0 font-semibold">{r.number}</span>
                <span className="hidden w-32 shrink-0 text-[color:var(--ov-muted)] sm:inline">
                  {getDevelopment(r.development ?? 'absoluto').name} · {r.unitId}
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {clientName(r.clientId)} <span className="text-[color:var(--ov-muted)]">· {repName(r.repId)}</span>
                </span>
                <span className="hidden w-28 text-right sm:block">{formatBRL(r.total)}</span>
                <span className="w-24 text-right text-xs text-[color:var(--ov-muted)]">{fmtDate(r.createdAt)}</span>
              </label>
            </li>
          ))}
        </ul>
        <div className="rounded-xl border border-[color:var(--ov-danger)]/40 p-4">
          <p className="text-sm font-semibold">Apagar todas as propostas</p>
          <p className="mt-1 text-xs text-[color:var(--ov-muted)]">Zera o CRM para começar de verdade. Digite APAGAR para liberar o botão.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <input className={`${fieldClass} !w-40 !py-2`} value={confirmAll} onChange={(e) => setConfirmAll(e.target.value.toUpperCase())} placeholder="APAGAR" />
            <button type="button" className={primaryBtn} disabled={confirmAll !== 'APAGAR' || busy} onClick={() => void removeAll()}>
              Apagar tudo
            </button>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] [&>*]:min-w-0 gap-6 lg:grid-cols-2">
        <section className={card}>
          <div className="flex items-center justify-between gap-2">
            <p className="ov-serif text-xl">Clientes ({data.clients.length})</p>
            <button
              type="button"
              className={secondaryBtn}
              disabled={!data.clients.length}
              onClick={() => window.confirm('Apagar todos os clientes deste aparelho (e as propostas deles neste aparelho)?') && wipeLocal({ clients: true, contracts: true })}
            >
              Apagar todos
            </button>
          </div>
          <ul className="max-h-80 divide-y divide-[color:var(--ov-line)] overflow-y-auto text-sm">
            {data.clients.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-2 py-2">
                <span className="truncate">
                  {c.name} <span className="text-[color:var(--ov-muted)]">· {c.whatsapp || c.email || c.cpf || ''}</span>
                </span>
                <button type="button" aria-label={`Excluir ${c.name}`} className="rounded-full p-2 hover:bg-white/10" onClick={() => window.confirm(`Excluir o cliente ${c.name}?`) && deleteClient(c.id)}>
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className={card}>
          <div className="flex items-center justify-between gap-2">
            <p className="ov-serif text-xl">Corretores ({reps.length})</p>
            <button type="button" className={secondaryBtn} disabled={!reps.length} onClick={() => window.confirm('Apagar todos os corretores cadastrados neste aparelho?') && wipeLocal({ reps: true })}>
              Apagar todos
            </button>
          </div>
          <ul className="max-h-80 divide-y divide-[color:var(--ov-line)] overflow-y-auto text-sm">
            {reps.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2 py-2">
                <span className="truncate">
                  {r.fullName} <span className="text-[color:var(--ov-muted)]">· {r.email}</span>
                </span>
                <button type="button" aria-label={`Excluir ${r.fullName}`} className="rounded-full p-2 hover:bg-white/10" onClick={() => window.confirm(`Excluir o corretor ${r.fullName}?`) && deleteRep(r.id)}>
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
          </ul>
          <p className="text-xs text-[color:var(--ov-muted)]">Os cadastros de corretor ainda ficam em cada aparelho (até as contas individuais entrarem).</p>
        </section>
      </div>
    </div>
  );
}
