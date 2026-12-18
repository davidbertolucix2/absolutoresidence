import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { fieldClass, labelClass, primaryBtn, secondaryBtn, YesWordmark } from '../../chrome';
import { SignatureField } from '../../SignatureField';
import { buildReservation } from '../../contracts';
import { formatCpf, formatDate, formatPhone } from '../../format';
import { COMMISSION_LABEL, contractCommission } from '../../commission';
import { useStore } from '../../store';
import { crmApi } from '../../crmApi';
import { PIX_LABEL, STAGE_LABEL, STAGE_TONE } from '../../crm';
import { MoneyField } from '../../MoneyField';
import { PixCard } from '../../PixCard';
import type { CommissionStatus, ContractStatus } from '../../types';
import {
  AVAILABLE_UNITS,
  COMMISSION_RATE,
  FLOORS,
  formatArea,
  formatBRL,
  getUnit,
  KIND_LABEL,
  KIND_SHORT,
  MAX_INSTALLMENTS,
  MOTO_BOX_PRICE,
  unitPlan,
} from '../../../data/units';
import { computeFlow, deriveKind, ENTRY_SHORTCUTS, FLOW_PRESETS, flowTitle, lineAmount, presetFlow, shareOf, type FlowInput, type FlowKind } from '../../../data/payment';
import { BRAND, DEVELOPMENT_LIST, getDevelopment, type DevelopmentId } from '../../../data/developments';

export const CONTRACT_LABEL: Record<ContractStatus, string> = {
  rascunho: 'Rascunho',
  enviado: 'Enviada à construtora',
  assinado: 'Reserva assinada',
  pago: 'Entrada confirmada',
};

const COMMISSION_STATUS: Record<CommissionStatus, string> = {
  pendente: 'Comissão pendente',
  a_receber: 'Comissão a receber',
  recebido: 'Comissão recebida',
  bloqueado: 'Comissão bloqueada',
};

export function MembersProposals() {
  const store = useStore();
  const { currentRep, clientsOf, contractsOf, createContract, signReservation, informPix, syncContract, applyRemoteStatuses, upsertClient, reservedUnits, data } = store;
  const rep = currentRep!;
  const [params, setParams] = useSearchParams();
  const clients = clientsOf(rep.id);
  const records = contractsOf(rep.id).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const [remoteReserved, setRemoteReserved] = useState<Record<string, string>>({});
  const localReserved = reservedUnits();
  const reserved: Record<string, unknown> = { ...localReserved };
  Object.keys(remoteReserved).forEach((key) => {
    const [dev, unitKey] = key.split(':');
    if (dev === 'absoluto') reserved[unitKey] = remoteReserved[key];
  });

  const [devId, setDevId] = useState<DevelopmentId>((params.get('empreendimento') as DevelopmentId) || 'absoluto');
  const dev = getDevelopment(devId);
  const [clientId, setClientId] = useState(params.get('cliente') || clients[0]?.id || '');
  const [unitId, setUnitId] = useState(params.get('unidade') || '');
  const [manualLabel, setManualLabel] = useState('');
  const [manualDesc, setManualDesc] = useState('');
  const [manualPrice, setManualPrice] = useState(0);
  const [flow, setFlow] = useState<FlowInput>(() => presetFlow('mensal'));
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [quickName, setQuickName] = useState('');
  const [quickPhone, setQuickPhone] = useState('');
  const [quickCpf, setQuickCpf] = useState('');
  const [syncing, setSyncing] = useState(false);
  const polled = useRef(false);

  useEffect(() => {
    document.title = 'Propostas — YES Construtora';
  }, []);

  useEffect(() => {
    if (!clientId && clients[0]) setClientId(clients[0].id);
  }, [clients, clientId]);

  // unidades reservadas por qualquer corretor (CRM central)
  useEffect(() => {
    crmApi.reserved().then((res) => {
      if (res.ok) setRemoteReserved(res.data.units);
    });
  }, []);

  // etapa de cada proposta no CRM da construtora
  useEffect(() => {
    if (polled.current || !records.length) return;
    polled.current = true;
    crmApi.statuses(records.map((r) => r.id)).then((res) => {
      if (res.ok) applyRemoteStatuses(res.data.statuses);
    });
  }, [records, applyRemoteStatuses]);

  const unit = dev.hasTable ? getUnit(unitId) : undefined;
  const price = dev.hasTable ? unit?.price ?? 0 : manualPrice;
  const result = price > 0 ? computeFlow(price, flow) : null;
  const commission = result ? result.total * COMMISSION_RATE : 0;

  // ao trocar unidade/valor, refaz o preset com valores redondos em reais (o corretor ajusta depois)
  const lastPrice = useRef(0);
  useEffect(() => {
    if (!price || price === lastPrice.current) return;
    lastPrice.current = price;
    setFlow((current) => presetFlow(current.kind, price, current.motoBox, current.discount));
  }, [price]);

  const preview = useMemo(() => {
    const record = records.find((item) => item.id === previewId);
    if (!record) return null;
    const client = data.clients.find((item) => item.id === record.clientId);
    const owner = data.reps.find((item) => item.id === record.repId) ?? rep;
    if (!client) return null;
    return { record, client, doc: buildReservation(record, client, owner, data.company) };
  }, [records, previewId, data.clients, data.company, data.reps, rep]);

  const pickPreset = (kind: FlowKind) => setFlow((current) => presetFlow(kind, price, current.motoBox, current.discount));
  const setField = (key: keyof FlowInput, value: number | boolean) =>
    setFlow((current) => {
      // o tipo acompanha o que foi montado, para o contrato descrever exatamente o combinado
      const next = { ...current, [key]: value } as FlowInput;
      return { ...next, kind: deriveKind(next) };
    });

  const addQuickClient = () => {
    if (!quickName.trim()) return;
    const created = upsertClient({
      name: quickName.trim(),
      cpf: quickCpf,
      rg: '',
      birthDate: '',
      nationality: 'brasileira',
      maritalStatus: 'solteiro',
      spouseName: '',
      profession: '',
      address: '',
      city: '',
      state: 'SC',
      whatsapp: quickPhone,
      email: '',
      interestUnit: unitId,
      notes: '',
      status: 'proposta',
    });
    if (created) {
      setClientId(created.id);
      setQuickName('');
      setQuickPhone('');
      setQuickCpf('');
    }
  };

  const canSubmit = Boolean(clientId && result && result.balanced && !result.warnings.length && (dev.hasTable ? unit : manualLabel.trim() && manualPrice > 0));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;
    const created = createContract({
      clientId,
      unitId: dev.hasTable ? unitId : manualLabel.trim(),
      flow,
      development: dev.id,
      manualUnit: dev.hasTable ? null : { label: manualLabel.trim(), description: manualDesc.trim(), price: manualPrice },
    });
    if (created) {
      setPreviewId(created.id);
      setParams({}, { replace: true });
      setTimeout(() => document.getElementById('reserva')?.scrollIntoView({ behavior: 'smooth' }), 80);
    }
  };

  const resync = async (id: string) => {
    setSyncing(true);
    await syncContract(id);
    setSyncing(false);
  };

  return (
    <div>
      <div>
        <p className="ov-kicker">{BRAND.name} · Propostas</p>
        <h1 className="ov-serif mt-2 text-3xl sm:text-4xl">Monte a proposta</h1>
        <p className="mt-3 max-w-2xl text-[color:var(--ov-muted)]">
          Escolha o empreendimento, o cliente, a unidade e o fluxo em reais. A proposta vai direto para o CRM da construtora; o cliente assina a reserva e paga o sinal de{' '}
          {formatBRL(data.company.reservationAmount || BRAND.reservationAmount)} por Pix.
        </p>
      </div>

      <div className="mt-8 grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
        <form className="space-y-5" onSubmit={submit}>
          {/* 0. Empreendimento */}
          <section className="ov-card space-y-3 p-5">
            <h2 className="ov-serif text-xl">1 · Empreendimento</h2>
            <div className="grid gap-2 sm:grid-cols-2">
              {DEVELOPMENT_LIST.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setDevId(item.id);
                    setUnitId('');
                    lastPrice.current = 0;
                  }}
                  className={`rounded-2xl border p-4 text-left transition ${
                    devId === item.id ? 'border-[color:var(--ov-gold)] bg-[color:var(--ov-gold)]/10' : 'border-[color:var(--ov-line)] hover:border-[color:var(--ov-gold)]/60'
                  }`}
                >
                  <p className="ov-serif text-lg">{item.name}</p>
                  <p className="text-xs text-[color:var(--ov-muted)]">
                    {item.city} · {item.status}
                  </p>
                </button>
              ))}
            </div>
            <p className="text-xs text-[color:var(--ov-muted)]">{dev.note}</p>
          </section>

          {/* 1. Cliente */}
          <section className="ov-card space-y-3 p-5">
            <h2 className="ov-serif text-xl">2 · Cliente</h2>
            <select className={fieldClass} value={clientId} onChange={(e) => setClientId(e.target.value)}>
              {clients.length === 0 ? <option value="">Nenhum cliente — adicione abaixo</option> : null}
              {clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.name}
                  {client.cpf ? ` · ${client.cpf}` : ''}
                </option>
              ))}
            </select>
            <div className="grid gap-2 sm:grid-cols-[1fr_150px_150px_auto]">
              <input className={fieldClass} placeholder="Novo cliente: nome completo" value={quickName} onChange={(e) => setQuickName(e.target.value)} />
              <input className={fieldClass} placeholder="CPF" value={quickCpf} onChange={(e) => setQuickCpf(formatCpf(e.target.value))} />
              <input className={fieldClass} placeholder="WhatsApp" value={quickPhone} onChange={(e) => setQuickPhone(formatPhone(e.target.value))} />
              <button type="button" className={secondaryBtn} onClick={addQuickClient} disabled={!quickName.trim()}>
                Adicionar
              </button>
            </div>
            <p className="text-xs text-[color:var(--ov-muted)]">
              RG, estado civil e endereço completam a qualificação da reserva em{' '}
              <Link to="/membros/carteira" className="underline">
                Clientes
              </Link>
              .
            </p>
          </section>

          {/* 2. Unidade */}
          <section className="ov-card space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="ov-serif text-xl">3 · Unidade</h2>
              {dev.hasTable ? (
                <Link to="/membros/unidades" className="text-xs font-semibold text-[color:var(--ov-gold-2)]">
                  Ver no prédio →
                </Link>
              ) : null}
            </div>
            {dev.hasTable ? (
              <>
                <select className={fieldClass} value={unitId} onChange={(e) => setUnitId(e.target.value)} required>
                  <option value="">Selecione a unidade</option>
                  {FLOORS.map((floor) => {
                    const list = AVAILABLE_UNITS.filter((u) => u.floor === floor);
                    if (!list.length) return null;
                    return (
                      <optgroup key={floor} label={`${floor}º pavimento`}>
                        {list.map((u) => (
                          <option key={u.id} value={u.id} disabled={Boolean(reserved[u.id])}>
                            {u.id} · {KIND_SHORT[u.kind]} · {formatArea(u.area)} · {formatBRL(u.price ?? 0)}
                            {reserved[u.id] ? ' · reservada' : ''}
                          </option>
                        ))}
                      </optgroup>
                    );
                  })}
                </select>
                {unit ? (
                  <div className="grid gap-4 sm:grid-cols-[150px_1fr]">
                    <img src={unitPlan(unit)} alt={`Planta da unidade ${unit.id}`} className="w-full rounded-xl bg-white object-contain" />
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                      <dt className="text-[color:var(--ov-muted)]">Tipologia</dt>
                      <dd>{KIND_LABEL[unit.kind]}</dd>
                      <dt className="text-[color:var(--ov-muted)]">Pavimento</dt>
                      <dd>{unit.floor}º</dd>
                      <dt className="text-[color:var(--ov-muted)]">Área privativa</dt>
                      <dd>{formatArea(unit.area)}</dd>
                      <dt className="text-[color:var(--ov-muted)]">Box</dt>
                      <dd>{unit.box}</dd>
                      <dt className="text-[color:var(--ov-muted)]">Tabela</dt>
                      <dd className="font-semibold text-[color:var(--ov-gold-2)]">{formatBRL(unit.price ?? 0)}</dd>
                    </dl>
                  </div>
                ) : null}
                <label className="flex items-center gap-3 text-sm">
                  <input type="checkbox" checked={flow.motoBox} onChange={(e) => setField('motoBox', e.target.checked)} className="h-4 w-4 accent-[#c9a96e]" />
                  Incluir box para moto (2 m² · {formatBRL(MOTO_BOX_PRICE)})
                </label>
              </>
            ) : (
              <div className="grid gap-3 sm:grid-cols-[140px_1fr_200px]">
                <label className="block">
                  <span className={labelClass}>Unidade</span>
                  <input className={fieldClass} placeholder="Ex.: 804" value={manualLabel} onChange={(e) => setManualLabel(e.target.value)} />
                </label>
                <label className="block">
                  <span className={labelClass}>Descrição</span>
                  <input className={fieldClass} placeholder="Tipologia, andar, área, vaga" value={manualDesc} onChange={(e) => setManualDesc(e.target.value)} />
                </label>
                <MoneyField label="Valor da unidade" value={manualPrice} onChange={setManualPrice} />
              </div>
            )}
          </section>

          {/* 3. Fluxo */}
          <section className="ov-card space-y-4 p-5">
            <h2 className="ov-serif text-xl">4 · Fluxo de pagamento</h2>
            <div className="grid gap-2 sm:grid-cols-2">
              {(Object.keys(FLOW_PRESETS) as FlowKind[]).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => pickPreset(kind)}
                  className={`rounded-2xl border p-4 text-left transition ${
                    flow.kind === kind ? 'border-[color:var(--ov-gold)] bg-[color:var(--ov-gold)]/10' : 'border-[color:var(--ov-line)] hover:border-[color:var(--ov-gold)]/60'
                  }`}
                >
                  <p className="font-semibold">{FLOW_PRESETS[kind].label}</p>
                  <p className="mt-1 text-xs text-[color:var(--ov-muted)]">{FLOW_PRESETS[kind].hint}</p>
                </button>
              ))}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <MoneyField label="Desconto" value={flow.discount} onChange={(v) => setField('discount', v)} hint={result && flow.discount ? `${shareOf(flow.discount, result.gross)} do valor` : 'Sujeito à aprovação'} />
              {flow.kind !== 'avista' ? (
                <MoneyField
                  label="Entrada"
                  value={flow.entry}
                  onChange={(v) => setField('entry', v)}
                  shortcuts={ENTRY_SHORTCUTS}
                  hint={result ? `${shareOf(flow.entry, result.total)} do valor da proposta` : undefined}
                />
              ) : null}
            </div>
            {flow.kind !== 'avista' ? (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <NumField label="Entrada em (x)" value={flow.entrySplits} min={1} max={12} onChange={(v) => setField('entrySplits', v)} />
                  <NumField label={`Mensais (até ${MAX_INSTALLMENTS})`} value={flow.months} max={MAX_INSTALLMENTS} onChange={(v) => setField('months', v)} />
                  <NumField label="Reforços anuais (qtd.)" value={flow.balloons} max={6} onChange={(v) => setField('balloons', v)} />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <MoneyField
                    label="Reforços · soma de todos"
                    value={flow.balloonsTotal}
                    onChange={(v) => setField('balloonsTotal', v)}
                    hint={flow.balloons ? `${flow.balloons} reforço(s) de ${formatBRL(flow.balloonsTotal / Math.max(1, flow.balloons), 2)}` : 'Informe a quantidade de reforços'}
                  />
                  <MoneyField label="Parcela das chaves" value={flow.keys} onChange={(v) => setField('keys', v)} />
                </div>
              </>
            ) : null}

            {result ? (
              <div className="rounded-2xl border border-[color:var(--ov-line)] p-4 text-sm">
                <table className="w-full">
                  <tbody>
                    {result.lines.map((line) => (
                      <tr key={line.key} className="border-b border-white/5 last:border-0">
                        <td className="py-2">
                          {line.label}
                          {line.key === 'mensais' ? <span className="block text-[11px] text-[color:var(--ov-muted)]">recebe o saldo automaticamente</span> : null}
                        </td>
                        <td className="py-2 text-right tabular-nums">{lineAmount(line)}</td>
                        <td className="hidden py-2 pl-4 text-right tabular-nums text-[color:var(--ov-muted)] sm:table-cell">{formatBRL(line.total, 2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="mt-3 flex flex-wrap items-end justify-between gap-2 border-t border-[color:var(--ov-line)] pt-3">
                  <div>
                    <p className="text-xs uppercase tracking-widest text-[color:var(--ov-muted)]">Valor da proposta</p>
                    <p className="ov-serif text-2xl text-[color:var(--ov-gold-2)]">{formatBRL(result.total, 2)}</p>
                    {result.discount > 0 ? <p className="text-xs text-[color:var(--ov-muted)]">Tabela {formatBRL(result.gross, 2)} − desconto {formatBRL(result.discount, 2)}</p> : null}
                  </div>
                  <div className="text-right">
                    <p className="text-xs uppercase tracking-widest text-[color:var(--ov-muted)]">Sua comissão (8%)</p>
                    <p className="ov-serif text-xl">{formatBRL(commission, 2)}</p>
                  </div>
                </div>
                <p className={`mt-3 rounded-xl px-3 py-2 text-xs font-semibold ${result.balanced && !result.warnings.length ? 'bg-emerald-500/10 text-emerald-300' : 'bg-red-500/10 text-[color:var(--ov-danger)]'}`}>
                  {result.balanced && !result.warnings.length
                    ? `✓ Fluxo fecha: soma das parcelas = ${formatBRL(result.sumCheck, 2)}`
                    : result.warnings.join(' ') || 'Ajuste o fluxo para fechar o valor.'}
                </p>
                <p className="mt-2 text-xs text-[color:var(--ov-muted)]">Parcelas corrigidas mensalmente pelo CUB/SC. Descontos e reforços sujeitos à aprovação da construtora.</p>
              </div>
            ) : (
              <p className="text-sm text-[color:var(--ov-muted)]">{dev.hasTable ? 'Selecione a unidade para ver o fluxo.' : 'Informe o valor da unidade para ver o fluxo.'}</p>
            )}
            <button type="submit" className={`${primaryBtn} w-full`} disabled={!canSubmit}>
              Enviar proposta à construtora
            </button>
          </section>
        </form>

        <aside>
          <h2 className="ov-serif text-xl">Suas propostas</h2>
          <ul className="mt-4 space-y-2">
            {records.length === 0 ? <li className="text-sm text-[color:var(--ov-muted)]">Nenhuma proposta ainda.</li> : null}
            {records.map((item) => {
              const client = data.clients.find((c) => c.id === item.clientId);
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewId(item.id);
                                      setTimeout(() => document.getElementById('reserva')?.scrollIntoView({ behavior: 'smooth' }), 60);
                    }}
                    className={`w-full rounded-2xl border p-4 text-left ${previewId === item.id ? 'border-[color:var(--ov-gold)]' : 'border-[color:var(--ov-line)]'}`}
                  >
                    <p className="flex items-center justify-between gap-2 font-semibold">
                      <span>
                        {item.number} · {getDevelopment(item.development).short} {item.unitId}
                      </span>
                      <span className="shrink-0 rounded-full px-2 py-0.5 text-[10px] uppercase tracking-wide text-[#14110c]" style={{ background: STAGE_TONE[item.stage] }}>
                        {STAGE_LABEL[item.stage]}
                      </span>
                    </p>
                    <p className="text-sm text-[color:var(--ov-muted)]">
                      {client?.name ?? 'Cliente'} · {flowTitle(item.flow)} · {formatBRL(item.total)}
                    </p>
                    <p className="mt-1 text-xs text-[color:var(--ov-gold-2)]">
                      {PIX_LABEL[item.reservation.pix]} · {COMMISSION_STATUS[item.commissionStatus]} · {formatBRL(contractCommission(item), 2)}
                    </p>
                    <p className="mt-1 text-[11px] text-[color:var(--ov-muted)]">{item.syncedAt ? '☁ No CRM da construtora' : '⚠ Ainda não chegou ao CRM — toque e reenvie'}</p>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="mt-4 text-xs text-[color:var(--ov-muted)]">Comissão: {COMMISSION_LABEL}, liberada quando a construtora confirma a entrada.</p>
        </aside>
      </div>

      {preview ? (
        <article id="reserva" className="mt-12 scroll-mt-24 rounded-3xl bg-[#f7f3ec] p-6 text-[#14110c] shadow-2xl sm:p-12">
          <div className="flex items-start justify-between gap-4">
            <YesWordmark dark sub={preview.doc.info.development.name} />
            <div className="text-right text-xs font-semibold uppercase tracking-widest">
              <p>{preview.record.number}</p>
              <p className="mt-1 opacity-60">{STAGE_LABEL[preview.record.stage]}</p>
            </div>
          </div>
          <h2 className="ov-serif mt-8 text-2xl sm:text-3xl">{preview.doc.title}</h2>
          <p className="mt-2 text-sm opacity-70">
            {preview.client.name} · {formatDate(preview.record.createdAt)} · {preview.doc.info.label}
          </p>

          <div className="mt-6 grid grid-cols-2 gap-3 rounded-2xl border border-black/10 bg-white/60 p-4 text-sm sm:grid-cols-4">
            {preview.doc.info.facts.slice(0, 3).map((fact) => (
              <Info key={fact.label} label={fact.label} value={fact.value} />
            ))}
            <Info label="Valor da proposta" value={formatBRL(preview.doc.flow.total, 2)} />
          </div>

          <section className="mt-8 text-sm leading-relaxed">
            <h3 className="font-semibold">Das partes</h3>
            <p className="mt-1 whitespace-pre-wrap opacity-80">{preview.doc.parties}</p>
          </section>
          <section className="mt-5 text-sm leading-relaxed">
            <h3 className="font-semibold">Da reserva</h3>
            <p className="mt-1 whitespace-pre-wrap opacity-80">{preview.doc.body}</p>
          </section>

          <div className="mt-10 grid gap-8 text-sm sm:grid-cols-2">
            <div>
              {preview.record.reservation.signatureDataUrl ? (
                <img src={preview.record.reservation.signatureDataUrl} alt="Assinatura do cliente" className="h-20 w-60 object-contain" />
              ) : (
                <div className="h-20" />
              )}
              <p className="border-t border-black/30 pt-2">{preview.client.name}</p>
              <p className="text-xs opacity-60">
                Reservante{preview.record.reservation.signedAt ? ` · assinado em ${formatDate(preview.record.reservation.signedAt)}` : ''}
              </p>
              {preview.record.reservation.signerName ? (
                <p className="text-[11px] opacity-70">
                  Assinado eletronicamente por {preview.record.reservation.signerName} · CPF {preview.record.reservation.signerCpf}
                  {preview.record.reservation.signatureMethod === 'desenho' ? ' · assinatura desenhada' : ''}
                </p>
              ) : null}
            </div>
            <div>
              <div className="h-20" />
              <p className="border-t border-black/30 pt-2">{rep.fullName}</p>
              <p className="text-xs opacity-60">Corretor(a){rep.creci ? ` · CRECI ${rep.creci}` : ''}</p>
            </div>
          </div>

          <div className="mt-8 space-y-5 border-t border-black/10 pt-6">
            {!preview.record.reservation.signedAt ? (
              <>
                <p className="text-xs font-semibold uppercase tracking-widest opacity-60">Assinatura do cliente</p>
                <SignatureField
                  key={preview.record.id}
                  defaultName={preview.client.name}
                  defaultCpf={preview.client.cpf}
                  onSign={(dataUrl, meta) => signReservation(preview.record.id, dataUrl, meta)}
                />
              </>
            ) : (
              <>
                <PixCard
                  pixKey={data.company.pixKey}
                  name={data.company.pixName || BRAND.reservationPayee}
                  city={data.company.pixCity || 'Porto Belo'}
                  amount={preview.doc.amount}
                  txid={preview.record.number.replace(/\W/g, '')}
                  message={`Reserva ${preview.doc.info.development.short} ${preview.record.unitId}`}
                  shareTitle={`Reserva ${preview.doc.info.development.name} · ${preview.doc.info.label}`}
                  clientPhone={preview.client.whatsapp}
                />
                <div className="flex flex-wrap items-center gap-3">
                  {preview.record.reservation.pix === 'pendente' ? (
                    <button type="button" className={primaryBtn} onClick={() => informPix(preview.record.id)}>
                      Cliente pagou o sinal
                    </button>
                  ) : (
                    <span className="rounded-full bg-black/5 px-3 py-2 text-xs font-semibold">{PIX_LABEL[preview.record.reservation.pix]}</span>
                  )}
                  <span className="text-xs opacity-60">A construtora confere o Pix e dá andamento ao contrato.</span>
                </div>
              </>
            )}
            {!preview.record.syncedAt ? (
              <div className="flex flex-wrap items-center gap-3 rounded-xl bg-amber-100 p-3 text-xs">
                <span>Esta proposta ainda não chegou ao CRM da construtora (sem internet ou CRM em configuração).</span>
                <button type="button" className="ov-btn border border-black/15 !py-1.5 text-[#14110c]" disabled={syncing} onClick={() => resync(preview.record.id)}>
                  {syncing ? 'Enviando…' : 'Reenviar agora'}
                </button>
              </div>
            ) : null}
            {preview.record.stage === 'perdida' && preview.record.lostReason ? <p className="text-xs text-red-700">Motivo informado pela construtora: {preview.record.lostReason}</p> : null}
          </div>
        </article>
      ) : null}
    </div>
  );
}

function NumField({
  label,
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
}) {
  return (
    <label className="block">
      <span className={labelClass}>{label}</span>
      <input
        className={fieldClass}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        step={step}
        value={Number.isFinite(value) ? value : 0}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-widest opacity-55">{label}</p>
      <p className="mt-0.5 font-semibold">{value}</p>
    </div>
  );
}
