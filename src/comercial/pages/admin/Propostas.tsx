import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fieldClass, primaryBtn, secondaryBtn, YesWordmark } from '../../chrome';
import { buildContract } from '../../contracts';
import { daysBetween, formatDate, whatsappHref } from '../../format';
import { useStore } from '../../store';
import { crmApi, getAdminKey, setAdminKey } from '../../crmApi';
import { SignPanel } from '../../SignPanel';
import { ClientEditor } from '../../ClientEditor';
import { Link, useSearchParams } from 'react-router-dom';
import { FlowEditor } from '../../FlowEditor';
import { markSeen } from '../../notify';
import { CRM_STAGES, PIX_LABEL, STAGE_LABEL, STAGE_TONE, STALE_DAYS } from '../../crm';
import type { ContractRecord, CrmStage } from '../../types';
import type { Clause } from '../../contractModel';
import { formatBRL, unitPlan } from '../../../data/units';
import { computeFlow, dacaoTitle, flowTitle, lineAmount, type FlowInput } from '../../../data/payment';
import { BRAND, DEVELOPMENT_LIST, getDevelopment, type DevelopmentId } from '../../../data/developments';

type Conn = { state: 'loading' | 'online' | 'local' | 'auth'; message: string; at: string | null };

const lastMove = (record: ContractRecord) => record.activity[record.activity.length - 1]?.at ?? record.createdAt;

export function AdminPropostas() {
  const { data, mergeRemote, updateCrm, removeCrm, markContractPaid } = useStore();
  const [conn, setConn] = useState<Conn>({ state: 'loading', message: '', at: null });
  const [keyInput, setKeyInput] = useState(getAdminKey());
  const [dev, setDev] = useState<DevelopmentId | 'todos'>('todos');
  const [view, setView] = useState<'funil' | 'lista'>('funil');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [lostReason, setLostReason] = useState('');
  const [params] = useSearchParams();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Clause[]>([]);

  // aviso do sino: ?ver=id abre a ficha da proposta
  useEffect(() => {
    const ver = params.get('ver');
    if (!ver) return;
    setOpenId(ver);
    markSeen('admin', 'gestao', ver);
    setTimeout(() => document.getElementById('ficha')?.scrollIntoView({ behavior: 'smooth' }), 300);
  }, [params]);
  useEffect(() => {
    setEditing(false);
    if (openId) markSeen('admin', 'gestao', openId);
  }, [openId]);

  useEffect(() => {
    document.title = 'CRM de propostas — YES Construtora';
  }, []);

  // ref: mergeRemote muda a cada alteração do store; sem isso o efeito abaixo entraria em laço
  const mergeRef = useRef(mergeRemote);
  mergeRef.current = mergeRemote;
  const refresh = useCallback(async () => {
    const res = await crmApi.list();
    const at = new Date().toISOString();
    if (res.ok) {
      mergeRef.current(res.data.entries);
      setConn({ state: 'online', message: `${res.data.entries.length} proposta(s) no CRM online`, at });
    } else if (res.code === 401) {
      setConn({ state: 'auth', message: res.error, at });
    } else {
      setConn({ state: 'local', message: res.code === 501 ? res.error : 'CRM online indisponível: mostrando as propostas deste navegador.', at });
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 60_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const clientOf = (record: ContractRecord) => data.clients.find((c) => c.id === record.clientId);
  const repOf = (record: ContractRecord) => data.reps.find((r) => r.id === record.repId);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.contracts
      .filter((r) => dev === 'todos' || (r.development ?? 'absoluto') === dev)
      .filter((r) => {
        if (!q) return true;
        const hay = [r.number, r.unitId, clientOf(r)?.name, clientOf(r)?.cpf, repOf(r)?.fullName].join(' ').toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [data.contracts, data.clients, data.reps, dev, query]);

  const open = data.contracts.find((r) => r.id === openId) ?? null;
  const openClient = open ? clientOf(open) : undefined;
  const openRep = open ? repOf(open) : undefined;
  const doc = open && openClient && openRep ? buildContract(open, openClient, openRep, data.company) : null;
  const clauses: Clause[] = editing ? draft : open?.contractDraft?.clauses ?? doc?.clauses ?? [];

  const approve = (record: ContractRecord) => void updateCrm(record.id, { stage: 'aprovada', counter: record.counter ?? null }, `Proposta aprovada pela construtora (${formatBRL(record.total, 2)}). Seguir para o contrato e a entrada.`);
  const sendCounter = (record: ContractRecord, flow: FlowInput, note: string) => {
    const total = computeFlow(record.unitPrice, flow).total;
    const counter = { unitPrice: record.unitPrice, flow, total, note: note.trim(), at: new Date().toISOString(), by: data.session?.name ?? 'Gestão' };
    void updateCrm(record.id, { stage: 'contraproposta', counter }, `Contraproposta da construtora: ${formatBRL(total, 2)}${note.trim() ? ` · ${note.trim()}` : ''}`);
  };
  const saveDraft = (record: ContractRecord) => {
    void updateCrm(record.id, { contractDraft: { clauses: draft, editedAt: new Date().toISOString(), by: data.session?.name ?? 'Gestão' } }, 'Contrato revisado e salvo pela gestão');
    setEditing(false);
  };

  const active = list.filter((r) => r.stage !== 'perdida' && r.stage !== 'vendida');
  const won = list.filter((r) => r.stage === 'vendida');
  const decided = list.filter((r) => r.stage === 'vendida' || r.stage === 'perdida').length;
  const pixToCheck = list.filter((r) => r.reservation.pix === 'informado').length;
  const stale = active.filter((r) => daysBetween(lastMove(r)) >= STALE_DAYS).length;

  const move = (record: ContractRecord, stage: CrmStage) => {
    if (stage === 'perdida' && !lostReason.trim()) {
      document.getElementById('motivo')?.focus();
      return;
    }
    const patch: Partial<ContractRecord> = { stage, lostReason: stage === 'perdida' ? lostReason.trim() : record.lostReason };
    if (stage === 'vendida' && record.status !== 'pago') {
      markContractPaid(record.id); // libera a comissão do corretor
      patch.status = 'pago';
      patch.paidAt = new Date().toISOString();
      patch.commissionStatus = record.commissionStatus === 'bloqueado' ? 'bloqueado' : 'a_receber';
    }
    void updateCrm(record.id, patch, `Etapa: ${STAGE_LABEL[record.stage]} → ${STAGE_LABEL[stage]}${stage === 'perdida' ? ` (${lostReason.trim()})` : ''}`);
    setLostReason('');
  };

  const confirmPix = (record: ContractRecord) =>
    void updateCrm(record.id, { reservation: { ...record.reservation, pix: 'confirmado', pixConfirmedAt: new Date().toISOString() } }, 'Sinal de R$ 1.000 confirmado na conta');

  const addNote = (record: ContractRecord) => {
    if (!note.trim()) return;
    void updateCrm(record.id, {}, note.trim());
    setNote('');
  };

  return (
    <div>
      <div className="print:hidden">
        <div className="hidden lg:block">
          <YesWordmark sub="CRM de propostas" />
        </div>
        <h1 className="ov-serif text-3xl sm:text-4xl lg:mt-6">Propostas</h1>
        <p className="mt-2 hidden max-w-2xl text-[color:var(--ov-muted)] sm:block">
          Tudo que os corretores enviam cai aqui: unidade, fluxo, reserva assinada e sinal Pix. O espelho do contrato fica só nesta tela.
        </p>

        <div
          className={`mt-5 flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-3 text-sm ${
            conn.state === 'online' ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-[color:var(--ov-line)] bg-white/5'
          }`}
        >
          <span className="font-semibold">{conn.state === 'online' ? '● Online' : conn.state === 'loading' ? '○ Conectando…' : conn.state === 'auth' ? '🔒 Senha do CRM' : '○ Modo local'}</span>
          <span className="text-[color:var(--ov-muted)]">{conn.message}</span>
          {conn.at ? <span className="text-xs text-[color:var(--ov-muted)]">· atualizado {new Date(conn.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span> : null}
          {conn.state === 'auth' ? (
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                setAdminKey(keyInput);
                void refresh();
              }}
            >
              <input className={`${fieldClass} !py-2`} type="password" placeholder="Senha do CRM" value={keyInput} onChange={(e) => setKeyInput(e.target.value)} />
              <button className={primaryBtn} type="submit">
                Entrar
              </button>
            </form>
          ) : (
            <button type="button" className="ml-auto text-xs font-semibold text-[color:var(--ov-gold-2)]" onClick={() => void refresh()}>
              Atualizar
            </button>
          )}
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Stat label="Em negociação" value={String(active.length)} hint={formatBRL(active.reduce((a, r) => a + r.total, 0))} />
          <Stat label="Sinal a conferir" value={String(pixToCheck)} hint="Pix informado pelo corretor" />
          <Stat label="Vendas fechadas" value={String(won.length)} hint={formatBRL(won.reduce((a, r) => a + r.total, 0))} />
          <Stat label="Conversão" value={decided ? `${Math.round((won.length / decided) * 100)}%` : '—'} hint="vendidas ÷ decididas" />
          <Stat label="Paradas" value={String(stale)} hint={`sem movimento há ${STALE_DAYS}+ dias`} />
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-2">
          {(['todos', ...DEVELOPMENT_LIST.map((d) => d.id)] as const).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setDev(id)}
              className={`rounded-full px-4 py-2 text-xs font-semibold uppercase tracking-wide ${dev === id ? 'bg-[color:var(--ov-gold)] text-[#16120c]' : 'bg-white/5'}`}
            >
              {id === 'todos' ? 'Todos' : getDevelopment(id).name}
            </button>
          ))}
          <input className={`${fieldClass} !w-64 !py-2`} placeholder="Buscar cliente, CPF, unidade, corretor" value={query} onChange={(e) => setQuery(e.target.value)} />
          <Link to="/membros/propostas" className={`${primaryBtn} !py-2 text-xs`}>
            + Nova proposta (equipe YES)
          </Link>
          <div className="ml-auto flex gap-1 rounded-full bg-white/5 p-1">
            {(['funil', 'lista'] as const).map((v) => (
              <button key={v} type="button" onClick={() => setView(v)} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${view === v ? 'bg-[color:var(--ov-cream)] text-[#16120c]' : ''}`}>
                {v === 'funil' ? 'Funil' : 'Lista'}
              </button>
            ))}
          </div>
        </div>

        {view === 'funil' ? (
          <div className="mt-6 flex flex-col gap-3 pb-4 lg:flex-row lg:overflow-x-auto">
            {CRM_STAGES.map((stage) => {
              const items = list.filter((r) => r.stage === stage.id);
              return (
                <section key={stage.id} className={`w-full rounded-2xl border border-[color:var(--ov-line)] bg-[color:var(--ov-bg-2)] p-3 lg:w-72 lg:shrink-0 ${items.length === 0 ? 'hidden lg:block' : ''}`}>
                  <header className="mb-3 flex items-center justify-between px-1">
                    <span className="flex items-center gap-2 text-sm font-semibold">
                      <i className="h-2 w-2 rounded-full" style={{ background: stage.tone }} />
                      {stage.label}
                    </span>
                    <span className="text-xs text-[color:var(--ov-muted)]">
                      {items.length} · {formatBRL(items.reduce((a, r) => a + r.total, 0))}
                    </span>
                  </header>
                  <div className="space-y-2">
                    {items.map((r) => (
                      <Card key={r.id} record={r} clientName={clientOf(r)?.name} repName={repOf(r)?.fullName} onOpen={() => setOpenId(r.id)} active={r.id === openId} />
                    ))}
                    {items.length === 0 ? <p className="px-1 text-xs text-[color:var(--ov-muted)]">{stage.hint}</p> : null}
                  </div>
                </section>
              );
            })}
          </div>
        ) : (
          <div className="ov-card mt-6 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-widest text-[color:var(--ov-muted)]">
                  {['Proposta', 'Empreend.', 'Unid.', 'Cliente', 'Corretor', 'Valor', 'Sinal', 'Etapa', 'Data'].map((h) => (
                    <th key={h} className="px-4 py-3">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {list.map((r) => (
                  <tr key={r.id} className="cursor-pointer border-t border-[color:var(--ov-line)] hover:bg-white/5" onClick={() => setOpenId(r.id)}>
                    <td className="px-4 py-3 font-semibold">{r.number}</td>
                    <td className="px-4 py-3">{getDevelopment(r.development).short}</td>
                    <td className="px-4 py-3">{r.unitId}</td>
                    <td className="px-4 py-3">{clientOf(r)?.name ?? '—'}</td>
                    <td className="px-4 py-3">{repOf(r)?.fullName ?? '—'}</td>
                    <td className="px-4 py-3 tabular-nums">{formatBRL(r.total)}</td>
                    <td className="px-4 py-3 text-xs">{PIX_LABEL[r.reservation.pix]}</td>
                    <td className="px-4 py-3">
                      <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold text-[#14110c]" style={{ background: STAGE_TONE[r.stage] }}>
                        {STAGE_LABEL[r.stage]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs">{formatDate(r.createdAt)}</td>
                  </tr>
                ))}
                {list.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-6 text-[color:var(--ov-muted)]">
                      Nenhuma proposta com esses filtros.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {open && doc ? (
        <div id="ficha" className="mt-10 space-y-6">
          {/* gestão da proposta */}
          <section className="ov-card grid grid-cols-[minmax(0,1fr)] [&>*]:min-w-0 gap-6 p-4 print:hidden sm:p-6 lg:grid-cols-[1.1fr_0.9fr]">
            <div>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="ov-kicker">
                    {doc.development.name} · {open.number}
                  </p>
                  <h2 className="ov-serif mt-1 text-2xl sm:text-3xl">
                    {doc.unitLabel} · {openClient?.name}
                  </h2>
                  <p className="mt-1 text-sm text-[color:var(--ov-muted)]">
                    Corretor {openRep?.fullName}
                    {openRep?.creci ? ` · CRECI ${openRep.creci}` : ''}
                  </p>
                </div>
                <button type="button" className={secondaryBtn} onClick={() => setOpenId(null)}>
                  Fechar
                </button>
              </div>

              <div className="mt-5 flex flex-wrap gap-2">
                {CRM_STAGES.filter((s) => s.id !== 'contraproposta' || open.stage === 'contraproposta').map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => move(open, s.id)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${open.stage === s.id ? 'text-[#14110c]' : 'border-[color:var(--ov-line)]'}`}
                    style={open.stage === s.id ? { background: s.tone, borderColor: s.tone } : undefined}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              <input id="motivo" className={`${fieldClass} mt-3`} placeholder="Motivo (obrigatório para encerrar)" value={lostReason} onChange={(e) => setLostReason(e.target.value)} />
              {['nova', 'analise', 'contraproposta'].includes(open.stage) ? <Decision key={`d-${open.id}-${open.counter?.at ?? ''}`} record={open} onApprove={() => approve(open)} onCounter={(flow, note) => sendCounter(open, flow, note)} /> : null}
              {open.lostReason ? <p className="mt-2 text-xs text-[color:var(--ov-danger)]">Motivo registrado: {open.lostReason}</p> : null}

              <div className="mt-5 rounded-2xl border border-[color:var(--ov-line)] p-4 text-sm">
                <p className="font-semibold">Reserva e sinal</p>
                <p className="mt-1 text-[color:var(--ov-muted)]">
                  {open.reservation.signedAt ? `Reserva assinada em ${formatDate(open.reservation.signedAt)}` : 'Reserva ainda não assinada pelo cliente'} · {PIX_LABEL[open.reservation.pix]}
                  {open.reservation.pixConfirmedAt ? ` em ${formatDate(open.reservation.pixConfirmedAt)}` : ''}
                </p>
                {open.reservation.pix !== 'confirmado' ? (
                  <button type="button" className={`${primaryBtn} mt-3`} onClick={() => confirmPix(open)}>
                    Confirmar sinal recebido ({formatBRL(data.company.reservationAmount || BRAND.reservationAmount)})
                  </button>
                ) : null}
              </div>

              <div className="mt-5 flex flex-wrap gap-2">
                {openClient?.whatsapp ? (
                  <a className={secondaryBtn} href={whatsappHref(openClient.whatsapp, `Olá ${openClient.name.split(' ')[0]}! Aqui é da ${BRAND.name}, sobre a proposta ${open.number}.`)} target="_blank" rel="noreferrer">
                    WhatsApp do cliente
                  </a>
                ) : null}
                {openRep?.phone ? (
                  <a className={secondaryBtn} href={whatsappHref(openRep.phone, `Olá ${openRep.fullName.split(' ')[0]}! Sobre a proposta ${open.number} (${doc.unitLabel}).`)} target="_blank" rel="noreferrer">
                    WhatsApp do corretor
                  </a>
                ) : null}
                <button type="button" className={secondaryBtn} onClick={() => window.print()}>
                  Imprimir espelho / PDF
                </button>
                <button
                  type="button"
                  className="ov-btn text-[color:var(--ov-danger)]"
                  onClick={() => {
                    if (window.confirm(`Excluir a proposta ${open.number} do CRM? Não dá para desfazer.`)) {
                      void removeCrm(open.id);
                      setOpenId(null);
                    }
                  }}
                >
                  Excluir
                </button>
              </div>
            </div>

            <div>
              <p className="font-semibold">Histórico</p>
              <ol className="mt-3 max-h-72 space-y-3 overflow-y-auto border-l border-[color:var(--ov-line)] pl-4 text-sm">
                {open.activity
                  .slice()
                  .reverse()
                  .map((a) => (
                    <li key={`${a.at}${a.text}`}>
                      <p>{a.text}</p>
                      <p className="text-xs text-[color:var(--ov-muted)]">
                        {a.by} · {new Date(a.at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}
                      </p>
                    </li>
                  ))}
              </ol>
              <div className="mt-3 flex gap-2">
                <input className={fieldClass} placeholder="Anotação (ligação, visita, contraproposta…)" value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addNote(open)} />
                <button type="button" className={primaryBtn} onClick={() => addNote(open)}>
                  Salvar
                </button>
              </div>
            </div>
          </section>

          {openClient ? <ClientEditor key={`c-${open.id}`} recordId={open.id} client={openClient} by={data.session?.name ?? 'Gestão'} onEntry={(entry) => mergeRef.current([entry])} /> : null}

          <SignPanel key={open.id} doc={doc} onEntry={(entry) => mergeRef.current([entry])} />

          {/* contrato: só a gestão revisa, edita, salva, baixa ou encaminha */}
          <section className="ov-card flex flex-wrap items-center gap-2 p-4 print:hidden">
            <p className="mr-auto text-sm">
              <b>Contrato</b>
              <span className="text-[color:var(--ov-muted)]">
                {' '}
                · {open.contractDraft ? `revisado por ${open.contractDraft.by} em ${formatDate(open.contractDraft.editedAt)}` : 'gerado do modelo da YES com os valores da proposta'}
              </span>
            </p>
            {editing ? (
              <>
                <button type="button" className={primaryBtn} onClick={() => saveDraft(open)}>
                  Salvar contrato
                </button>
                <button type="button" className={secondaryBtn} onClick={() => setEditing(false)}>
                  Cancelar
                </button>
                <button type="button" className="ov-btn text-xs text-[color:var(--ov-muted)]" onClick={() => doc && setDraft(doc.clauses.map((c) => ({ ...c })))}>
                  Voltar ao texto do modelo
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className={secondaryBtn}
                  onClick={() => {
                    setDraft(clauses.map((c) => ({ ...c })));
                    setEditing(true);
                  }}
                >
                  Editar contrato
                </button>
                <button type="button" className={secondaryBtn} onClick={() => doc && downloadWord(doc.title, open, openClient?.name ?? '', clauses, doc)}>
                  Baixar Word
                </button>
                <button type="button" className={secondaryBtn} onClick={() => window.print()}>
                  PDF / imprimir
                </button>
                <button type="button" className={primaryBtn} onClick={() => doc && void forwardContract(doc.title, open, openClient?.name ?? '', openClient?.email ?? '', clauses, doc)}>
                  Encaminhar
                </button>
              </>
            )}
          </section>

          {/* espelho do contrato: unidade e fluxo em cima, cláusulas, assinaturas */}
          <article className="rounded-3xl bg-[#f7f3ec] p-6 text-[#14110c] shadow-2xl print:rounded-none print:p-0 print:shadow-none sm:p-12">
            <div className="flex items-start justify-between gap-4">
              <YesWordmark dark sub={doc.development.name} />
              <div className="text-right text-xs font-semibold uppercase tracking-widest">
                <p>{open.number}</p>
                <p className="mt-1 opacity-60">Espelho do contrato · uso interno</p>
              </div>
            </div>
            <h2 className="ov-serif mt-8 text-2xl sm:text-3xl">{doc.title}</h2>
            <p className="mt-2 text-sm opacity-70">
              {openClient?.name} · proposta de {formatDate(open.createdAt)} · {flowTitle(open.flow)}
            </p>

            <div className="mt-6 grid grid-cols-[minmax(0,1fr)] [&>*]:min-w-0 gap-6 sm:grid-cols-[180px_1fr]">
              {doc.unit ? (
                <img src={unitPlan(doc.unit)} alt={`Planta ${doc.unit.id}`} className="w-full rounded-xl border border-black/10 bg-white object-contain" />
              ) : (
                <div className="grid aspect-square place-items-center rounded-xl border border-dashed border-black/20 text-center text-xs opacity-60">Planta a anexar</div>
              )}
              <div>
                <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                  {doc.unitFacts.slice(0, 4).map((f) => (
                    <div key={f.label}>
                      <p className="text-[10px] font-semibold uppercase tracking-widest opacity-55">{f.label}</p>
                      <p className="mt-0.5 font-semibold">{f.value}</p>
                    </div>
                  ))}
                </div>
                <table className="mt-5 w-full text-sm">
                  <thead>
                    <tr className="border-b border-black/15 text-left text-[11px] uppercase tracking-widest opacity-60">
                      <th className="py-2">Fluxo</th>
                      <th className="py-2 text-right">Parcelas</th>
                      <th className="py-2 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {doc.flow.lines.map((line) => (
                      <tr key={line.key} className="border-b border-black/5">
                        <td className="py-2">
                          {line.label}
                          <span className="block text-xs opacity-60">{line.when}</span>
                        </td>
                        <td className="py-2 text-right tabular-nums">{lineAmount(line)}</td>
                        <td className="py-2 text-right tabular-nums">{formatBRL(line.total, 2)}</td>
                      </tr>
                    ))}
                    {doc.flow.discount > 0 ? (
                      <tr>
                        <td className="pt-2 text-xs opacity-70">Tabela {formatBRL(doc.flow.gross, 2)} · desconto</td>
                        <td />
                        <td className="pt-2 text-right text-xs tabular-nums opacity-70">− {formatBRL(doc.flow.discount, 2)}</td>
                      </tr>
                    ) : null}
                    <tr>
                      <td className="pt-3 font-semibold">Valor total</td>
                      <td />
                      <td className="pt-3 text-right text-base font-semibold tabular-nums">{formatBRL(doc.flow.total, 2)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {open.flow.dacao?.length ? (
              <div className="mt-4 rounded-xl border border-black/10 bg-white/60 p-3 text-xs">
                <b>Dação em pagamento:</b>{' '}
                {open.flow.dacao.map((d) => `${dacaoTitle(d)} (${formatBRL(d.accepted ?? d.value, 2)}${d.accepted != null && d.accepted !== d.value ? `; avaliação ${formatBRL(d.value, 2)}` : ''})`).join(' · ')}
              </div>
            ) : null}
            <div className="mt-10 space-y-5 text-sm leading-relaxed">
              {clauses.map((clause, i) =>
                editing ? (
                  <section key={i} className="print:hidden">
                    <input
                      className="w-full rounded-lg border border-black/15 bg-white px-3 py-2 font-semibold"
                      value={clause.heading}
                      onChange={(e) => setDraft((d) => d.map((c, j) => (j === i ? { ...c, heading: e.target.value } : c)))}
                    />
                    <textarea
                      className="mt-1 w-full rounded-lg border border-black/15 bg-white px-3 py-2 leading-relaxed"
                      rows={Math.min(30, Math.max(4, Math.ceil(clause.body.length / 90)))}
                      value={clause.body}
                      onChange={(e) => setDraft((d) => d.map((c, j) => (j === i ? { ...c, body: e.target.value } : c)))}
                    />
                  </section>
                ) : (
                  <section key={i}>
                    <h3 className="font-semibold">{clause.heading}</h3>
                    <p className="mt-1 whitespace-pre-wrap opacity-80">{clause.body}</p>
                  </section>
                ),
              )}
            </div>

            <div className="mt-10 grid grid-cols-[minmax(0,1fr)] [&>*]:min-w-0 gap-8 text-sm sm:grid-cols-2">
              <div>
                {open.reservation.signatureDataUrl ? <img src={open.reservation.signatureDataUrl} alt="Assinatura do comprador" className="h-20 w-60 object-contain" /> : <div className="h-20" />}
                <p className="border-t border-black/30 pt-2">{openClient?.name}</p>
                <p className="text-xs opacity-60">
                  Promissário(a) comprador(a){open.reservation.signedAt ? ` · assinatura da reserva em ${formatDate(open.reservation.signedAt)}` : ''}
                </p>
                {open.reservation.signerName ? (
                  <p className="text-[11px] opacity-70">
                    Reserva assinada eletronicamente por {open.reservation.signerName} · CPF {open.reservation.signerCpf}
                  </p>
                ) : null}
              </div>
              <div>
                <div className="h-20" />
                <p className="border-t border-black/30 pt-2">{data.company.legalName}</p>
                <p className="text-xs opacity-60">Promitente vendedora · CNPJ {data.company.cnpj}</p>
              </div>
              <div>
                <div className="h-14" />
                <p className="border-t border-black/30 pt-2">{openRep?.fullName}</p>
                <p className="text-xs opacity-60">Corretor(a){openRep?.creci ? ` · CRECI ${openRep.creci}` : ''}</p>
              </div>
              <div className="grid grid-cols-2 gap-6">
                {[1, 2].map((n) => (
                  <div key={n}>
                    <div className="h-14" />
                    <p className="border-t border-black/30 pt-2">Testemunha {n}</p>
                    <p className="text-xs opacity-60">CPF ______________</p>
                  </div>
                ))}
              </div>
            </div>
            <p className="mt-8 text-[11px] leading-relaxed opacity-55">
              Gerado automaticamente a partir do modelo de contrato da YES Construtora e da proposta do corretor. Conferir os dados antes de enviar para assinatura.
            </p>
          </article>
        </div>
      ) : null}
    </div>
  );
}

function Card({ record, clientName, repName, onOpen, active }: { record: ContractRecord; clientName?: string; repName?: string; onOpen: () => void; active: boolean }) {
  const idle = daysBetween(lastMove(record));
  return (
    <button
      type="button"
      onClick={() => {
        onOpen();
        setTimeout(() => document.getElementById('ficha')?.scrollIntoView({ behavior: 'smooth' }), 60);
      }}
      className={`w-full rounded-xl border bg-[color:var(--ov-bg)] p-3 text-left text-sm transition hover:border-[color:var(--ov-gold)] ${active ? 'border-[color:var(--ov-gold)]' : 'border-[color:var(--ov-line)]'}`}
    >
      <p className="flex justify-between gap-2 text-xs text-[color:var(--ov-muted)]">
        <span>
          {getDevelopment(record.development).short} · {record.number}
        </span>
        {idle >= STALE_DAYS && record.stage !== 'vendida' && record.stage !== 'perdida' ? <span className="text-[color:var(--ov-danger)]">{idle}d parada</span> : null}
      </p>
      <p className="mt-1 font-semibold">
        Unid. {record.unitId} · {clientName ?? 'Cliente'}
      </p>
      <p className="text-[color:var(--ov-gold-2)]">{formatBRL(record.total)}</p>
      <p className="mt-1 text-[11px] text-[color:var(--ov-muted)]">
        {repName ?? 'Corretor'}{record.signature ? ` · contrato ${record.signature.status}` : ''} · {record.reservation.pix === 'confirmado' ? 'sinal ✓' : record.reservation.pix === 'informado' ? 'sinal a conferir' : record.reservation.signedAt ? 'aguardando sinal' : 'sem reserva'}
      </p>
    </button>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <article className="ov-card min-w-0 p-4 sm:p-5">
      <p className="text-[10px] font-semibold uppercase tracking-widest text-[color:var(--ov-muted)] sm:text-[11px]">{label}</p>
      <p className="ov-serif mt-2 text-2xl text-[color:var(--ov-gold-2)] sm:text-3xl">{value}</p>
      <p className="mt-1 truncate text-xs text-[color:var(--ov-muted)]">{hint}</p>
    </article>
  );
}

/** Aprovar como está, ou montar a contraproposta (valores e quanto a construtora aceita em cada bem). */
function Decision({ record, onApprove, onCounter }: { record: ContractRecord; onApprove: () => void; onCounter: (flow: FlowInput, note: string) => void }) {
  const [mode, setMode] = useState<'idle' | 'counter'>('idle');
  const [flow, setFlow] = useState<FlowInput>(() => record.counter?.flow ?? record.flow);
  const [note, setNote] = useState(record.counter?.note ?? '');
  const result = computeFlow(record.unitPrice, flow);
  const ok = result.balanced && !result.warnings.length;
  return (
    <div className="mt-5 rounded-2xl border border-[color:var(--ov-gold)]/50 p-4 text-sm">
      <p className="font-semibold">Resposta da construtora</p>
      {record.counter ? (
        <p className="mt-1 text-xs text-[color:var(--ov-muted)]">
          Contraproposta enviada em {formatDate(record.counter.at)}: {formatBRL(record.counter.total, 2)} · aguardando o cliente pelo corretor
        </p>
      ) : (
        <p className="mt-1 text-xs text-[color:var(--ov-muted)]">Proposta do corretor: {formatBRL(record.total, 2)}</p>
      )}
      {mode === 'idle' ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {record.stage !== 'contraproposta' ? (
            <button type="button" className={primaryBtn} onClick={onApprove}>
              Aprovar como está
            </button>
          ) : null}
          <button type="button" className={secondaryBtn} onClick={() => setMode('counter')}>
            {record.counter ? 'Ajustar contraproposta' : 'Fazer contraproposta'}
          </button>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          <FlowEditor price={record.unitPrice} flow={flow} onChange={setFlow} mode="gestao" />
          <textarea className={fieldClass} rows={2} placeholder="Recado para o corretor e o cliente (opcional)" value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            <button type="button" className={primaryBtn} disabled={!ok} onClick={() => onCounter(flow, note)}>
              Enviar contraproposta ({formatBRL(result.total, 2)})
            </button>
            <button type="button" className={secondaryBtn} onClick={() => setMode('idle')}>
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

type Doc = NonNullable<ReturnType<typeof buildContract>>;

const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Contrato em HTML compatível com o Word (.doc): abre e edita no Word, Google Docs ou LibreOffice. */
function contractHtml(title: string, record: ContractRecord, clientName: string, clauses: Clause[], doc: Doc) {
  const rows = doc.flow.lines.map((l) => `<tr><td>${esc(l.label)}<br><small>${esc(l.when)}</small></td><td align="right">${esc(lineAmount(l))}</td><td align="right">${esc(formatBRL(l.total, 2))}</td></tr>`).join('');
  const body = clauses.map((c) => `<h3>${esc(c.heading)}</h3>${esc(c.body).split('\n').map((p) => `<p>${p || '&nbsp;'}</p>`).join('')}`).join('');
  return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt;line-height:1.4}h1{font-size:14pt}h3{font-size:11pt;margin:14pt 0 4pt}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ccc;padding:4pt;font-size:10pt}small{color:#666}</style></head><body>
<h1>${esc(title)}</h1><p>${esc(record.number)} · ${esc(doc.development.name)} · ${esc(doc.unitLabel)} · ${esc(clientName)}</p>
<table><tr><th align="left">Fluxo</th><th align="right">Parcelas</th><th align="right">Total</th></tr>${rows}<tr><td><b>Valor total</b></td><td></td><td align="right"><b>${esc(formatBRL(doc.flow.total, 2))}</b></td></tr></table>
${body}
<p>&nbsp;</p><p>_______________________________<br>${esc(clientName)} · Promissário(a) comprador(a)</p>
<p>_______________________________<br>${esc(doc.company.legalName)} · Promitente vendedora</p>
<p>_______________________________<br>${esc(doc.rep.fullName)} · Corretor(a)</p>
<p>_______________________________ &nbsp; _______________________________<br>Testemunha 1 &nbsp; Testemunha 2</p></body></html>`;
}

function contractFile(title: string, record: ContractRecord, clientName: string, clauses: Clause[], doc: Doc) {
  const name = `Contrato ${record.number} ${clientName}`.replace(/[^\p{L}\p{N} ._-]/gu, '').trim() + '.doc';
  return new File(['\ufeff' + contractHtml(title, record, clientName, clauses, doc)], name, { type: 'application/msword' });
}

function downloadWord(title: string, record: ContractRecord, clientName: string, clauses: Clause[], doc: Doc) {
  const file = contractFile(title, record, clientName, clauses, doc);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}

/** Encaminhar: no celular abre o compartilhar (WhatsApp, e-mail…); no computador baixa o arquivo e abre o e-mail. */
async function forwardContract(title: string, record: ContractRecord, clientName: string, clientEmail: string, clauses: Clause[], doc: Doc) {
  const file = contractFile(title, record, clientName, clauses, doc);
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  try {
    if (nav.canShare?.({ files: [file] })) {
      await nav.share({ title, text: `${title} · ${record.number}`, files: [file] });
      return;
    }
  } catch {
    return; // cancelou
  }
  downloadWord(title, record, clientName, clauses, doc);
  window.location.href = `mailto:${encodeURIComponent(clientEmail)}?subject=${encodeURIComponent(`Contrato ${record.number} · ${doc.development.name}`)}&body=${encodeURIComponent(`Olá ${clientName.split(' ')[0] || ''},\n\nSegue em anexo o contrato da ${doc.unitLabel} (${doc.development.name}) para conferência e assinatura.\n\nYES Construtora`)}`;
}
