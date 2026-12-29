import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { fieldClass, labelClass, primaryBtn, secondaryBtn, YesWordmark } from '../../chrome';
import { SignatureField } from '../../SignatureField';
import { buildReservation } from '../../contracts';
import { formatCpf, formatDate, formatPhone } from '../../format';
import { useStore } from '../../store';
import { crmApi } from '../../crmApi';
import { expiresAt, PIX_LABEL, REP_STAGE_LABEL, STAGE_TONE } from '../../crm';
import { MoneyField } from '../../MoneyField';
import { PixCard } from '../../PixCard';
import { FlowEditor } from '../../FlowEditor';
import { DEFAULT_COMPANY } from '../../seed';
import { isUnread, markSeen } from '../../notify';
import type { ContractRecord, ContractStatus, CrmStage } from '../../types';
import { AVAILABLE_UNITS, FLOORS, formatArea, formatBRL, getUnit, KIND_LABEL, KIND_SHORT, MOTO_BOX_PRICE, promoActive, promoDaysLeft, salePrice, unitPlan } from '../../../data/units';
import { computeFlow, dacaoTitle, flowTitle, lineAmount, presetFlow, type FlowInput } from '../../../data/payment';
import { BRAND, DEVELOPMENT_LIST, getDevelopment, type DevelopmentId } from '../../../data/developments';
import { PRIME_FLOORS, PRIME_TABLE_LABEL, PRIME_UNITS, getPrimeUnit, primeUnitDescription } from '../../../data/prime';

export const CONTRACT_LABEL: Record<ContractStatus, string> = {
  rascunho: 'Rascunho',
  enviado: 'Enviada à construtora',
  assinado: 'Reserva assinada',
  pago: 'Entrada confirmada',
};

type Filter = 'todas' | 'aguardando' | 'contraproposta' | 'aprovadas' | 'encerradas';
const FILTERS: { id: Filter; label: string; stages: CrmStage[] }[] = [
  { id: 'todas', label: 'Todas', stages: [] },
  { id: 'aguardando', label: 'Aguardando aprovação', stages: ['nova', 'analise'] },
  { id: 'contraproposta', label: 'Contraproposta', stages: ['contraproposta'] },
  { id: 'aprovadas', label: 'Aprovadas', stages: ['aprovada', 'contrato', 'vendida'] },
  { id: 'encerradas', label: 'Encerradas', stages: ['perdida'] },
];

export function MembersProposals() {
  const store = useStore();
  const { currentRep, clientsOf, contractsOf, createContract, signReservation, informPix, syncContract, applyRemoteStatuses, upsertClient, reservedUnits, decideCounter, data } = store;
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
  // Prime: reservas do CRM (todos os corretores), da tabela e as assinadas neste aparelho
  const primeReserved: Record<string, unknown> = {};
  PRIME_UNITS.filter((u) => u.status === 'reservado').forEach((u) => (primeReserved[u.id] = 'Tabela'));
  Object.keys(remoteReserved).forEach((key) => {
    const [dev, unitKey] = key.split(':');
    if (dev === 'prime') primeReserved[unitKey] = remoteReserved[key];
  });
  records.forEach((r) => {
    if (r.development === 'prime' && r.stage !== 'perdida' && (r.status === 'assinado' || r.status === 'pago')) primeReserved[r.unitId] = r.number;
  });

  const [devId, setDevId] = useState<DevelopmentId>((params.get('empreendimento') as DevelopmentId) || 'absoluto');
  const dev = getDevelopment(devId);
  const [clientId, setClientId] = useState(params.get('cliente') || clients[0]?.id || '');
  const [unitId, setUnitId] = useState(params.get('unidade') || '');
  const [manualLabel, setManualLabel] = useState('');
  const [manualDesc, setManualDesc] = useState('');
  const [manualPrice, setManualPrice] = useState(0);
  const [primeId, setPrimeId] = useState(params.get('empreendimento') === 'prime' ? params.get('unidade') || '' : '');
  const primeUnit = devId === 'prime' ? getPrimeUnit(primeId) : undefined;
  // Prime: a unidade escolhida na tabela preenche número, descrição e valor (preço da tabela, com promoção se houver)
  useEffect(() => {
    if (devId !== 'prime') return;
    const u = getPrimeUnit(primeId);
    setManualLabel(u ? u.id : '');
    setManualDesc(u ? primeUnitDescription(u) : '');
    setManualPrice(u ? salePrice(u) ?? 0 : 0);
  }, [devId, primeId]);
  const [flow, setFlow] = useState<FlowInput>(() => presetFlow('mensal'));
  const [previewId, setPreviewId] = useState<string | null>(params.get('ver'));
  const [filter, setFilter] = useState<Filter>('todas');
  const [showFee, setShowFee] = useState(false);
  const [deciding, setDeciding] = useState(false);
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
  const price = dev.hasTable ? salePrice(unit) ?? 0 : manualPrice;
  const result = price > 0 ? computeFlow(price, flow) : null;

  // aviso do sino: abrir a proposta pelo link (?ver=) marca como vista
  useEffect(() => {
    const ver = params.get('ver');
    if (ver) {
      setPreviewId(ver);
      setTimeout(() => document.getElementById('reserva')?.scrollIntoView({ behavior: 'smooth' }), 120);
    }
  }, [params]);

  // ao trocar unidade/valor, refaz o preset com valores redondos em reais (o corretor ajusta depois)
  const lastPrice = useRef(0);
  useEffect(() => {
    if (!price || price === lastPrice.current) return;
    lastPrice.current = price;
    // outra unidade: a oferta digitada para a anterior não vale mais; a dação continua
    setFlow((current) => presetFlow(current.kind, price, current.motoBox, { dacao: current.dacao }));
  }, [price]);

  const preview = useMemo(() => {
    const record = records.find((item) => item.id === previewId);
    if (!record) return null;
    const client = data.clients.find((item) => item.id === record.clientId);
    const owner = data.reps.find((item) => item.id === record.repId) ?? rep;
    if (!client) return null;
    return { record, client, doc: buildReservation(record, client, owner, data.company) };
  }, [records, previewId, data.clients, data.company, data.reps, rep]);

  const openPreview = (id: string) => {
    setPreviewId(id);
    markSeen('membros', data.session?.email ?? '', id);
    setTimeout(() => document.getElementById('reserva')?.scrollIntoView({ behavior: 'smooth' }), 60);
  };
  const visible = records.filter((item) => filter === 'todas' || FILTERS.find((f) => f.id === filter)!.stages.includes(item.stage));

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

  const canSubmit = Boolean(clientId && result && result.balanced && !result.warnings.length && (dev.hasTable ? unit : dev.id === 'prime' ? primeUnit && !primeReserved[primeUnit.id] && manualPrice > 0 : manualLabel.trim() && manualPrice > 0));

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
      </div>

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] [&>*]:min-w-0 gap-6 xl:grid-cols-[1.15fr_0.85fr]">
        <form className="space-y-5" onSubmit={submit}>
          {/* 0. Empreendimento */}
          <section className="ov-card space-y-3 p-5">
            <h2 className="ov-serif text-xl">1 · Empreendimento</h2>
            <div className="grid grid-cols-[minmax(0,1fr)] [&>*]:min-w-0 gap-2 sm:grid-cols-2">
              {DEVELOPMENT_LIST.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setDevId(item.id);
                    setUnitId('');
                    setPrimeId('');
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
            <div className="grid grid-cols-[minmax(0,1fr)] [&>*]:min-w-0 gap-2 sm:grid-cols-[1fr_150px_150px_auto]">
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
              {dev.hasTable || dev.id === 'prime' ? (
                <Link to={dev.id === 'prime' ? '/membros/unidades?empreendimento=prime' : '/membros/unidades'} className="text-xs font-semibold text-[color:var(--ov-gold-2)]">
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
                            {u.id} · {KIND_SHORT[u.kind]} · {formatArea(u.area)} · {formatBRL(salePrice(u) ?? 0)}
                            {promoActive(u.promo) ? ' · promoção' : ''}
                            {reserved[u.id] ? ' · reservada' : ''}
                          </option>
                        ))}
                      </optgroup>
                    );
                  })}
                </select>
                {unit ? (
                  <div className="grid grid-cols-[minmax(0,1fr)] [&>*]:min-w-0 gap-4 sm:grid-cols-[150px_1fr]">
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
                      <dt className="text-[color:var(--ov-muted)]">{promoActive(unit.promo) ? 'Promoção' : 'Tabela'}</dt>
                      <dd className="font-semibold text-[color:var(--ov-gold-2)]">
                        {formatBRL(salePrice(unit) ?? 0)}
                        {promoActive(unit.promo) ? (
                          <span className="block text-[11px] font-normal text-[color:var(--ov-muted)]">
                            <s>{formatBRL(unit.price ?? 0)}</s> · −{formatBRL(unit.promo.amount)} · {promoDaysLeft(unit.promo)} dia(s)
                          </span>
                        ) : null}
                      </dd>
                    </dl>
                  </div>
                ) : null}
                <label className="flex items-center gap-3 text-sm">
                  <input type="checkbox" checked={flow.motoBox} onChange={(e) => setFlow((f) => ({ ...f, motoBox: e.target.checked }))} className="h-4 w-4 accent-[#c9a96e]" />
                  Incluir box para sua moto ({formatBRL(MOTO_BOX_PRICE)})
                </label>
              </>
            ) : dev.id === 'prime' ? (
              <>
                <select className={fieldClass} value={primeId} onChange={(e) => setPrimeId(e.target.value)} required>
                  <option value="">Selecione a unidade · {PRIME_TABLE_LABEL}</option>
                  {PRIME_FLOORS.map((floor) => {
                    const list = PRIME_UNITS.filter((u) => u.floor === floor && u.status !== 'vendido' && u.price != null);
                    if (!list.length) return null;
                    return (
                      <optgroup key={floor} label={`${floor}º pavimento`}>
                        {list.map((u) => (
                          <option key={u.id} value={u.id} disabled={Boolean(primeReserved[u.id])}>
                            {u.id} · {u.side} · {formatArea(u.area)} · box {u.box} · {formatBRL(salePrice(u) ?? 0)}
                            {promoActive(u.promo) ? ' · promoção' : ''}
                            {primeReserved[u.id] ? ' · reservada' : ''}
                          </option>
                        ))}
                      </optgroup>
                    );
                  })}
                </select>
                {primeUnit ? (
                  <div className="grid grid-cols-[minmax(0,1fr)] [&>*]:min-w-0 gap-4 sm:grid-cols-[200px_1fr]">
                    <img src="/prime/galeria/planta-sm.webp" alt="Planta humanizada do Prime" className="w-full rounded-xl bg-white object-contain" />
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                      <dt className="text-[color:var(--ov-muted)]">Tipologia</dt>
                      <dd>2 dormitórios · 1 suíte</dd>
                      <dt className="text-[color:var(--ov-muted)]">Pavimento</dt>
                      <dd>
                        {primeUnit.floor}º · {primeUnit.side.toLowerCase()}
                      </dd>
                      <dt className="text-[color:var(--ov-muted)]">Área</dt>
                      <dd>aprox. {formatArea(primeUnit.area)}</dd>
                      <dt className="text-[color:var(--ov-muted)]">Box e depósito</dt>
                      <dd>
                        Box {primeUnit.box} · depósito {primeUnit.deposit}
                      </dd>
                      <dt className="text-[color:var(--ov-muted)]">{promoActive(primeUnit.promo) ? 'Promoção' : 'Tabela'}</dt>
                      <dd className="font-semibold text-[color:var(--ov-gold-2)]">
                        {formatBRL(salePrice(primeUnit) ?? 0)}
                        {promoActive(primeUnit.promo) ? (
                          <span className="block text-[11px] font-normal text-[color:var(--ov-muted)]">
                            <s>{formatBRL(primeUnit.price ?? 0)}</s> · −{formatBRL(primeUnit.promo.amount)} · {promoDaysLeft(primeUnit.promo)} dia(s)
                          </span>
                        ) : null}
                      </dd>
                    </dl>
                  </div>
                ) : null}
                <p className="text-xs text-[color:var(--ov-muted)]">Tabela corrigida pelo CUB R16-A. Plano da construtora: 20% de entrada, 24 parcelas, 3 reforços e 36% financiados após a entrega, ou 30× direto.</p>
              </>
            ) : (
              <div className="grid grid-cols-[minmax(0,1fr)] [&>*]:min-w-0 gap-3 sm:grid-cols-[140px_1fr_200px]">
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
            <h2 className="ov-serif text-xl">4 · Oferta e pagamento</h2>
            {price > 0 ? (
              <FlowEditor price={price} flow={flow} onChange={setFlow} mode="corretor" commission={showFee} onCommission={setShowFee} />
            ) : (
              <p className="text-sm text-[color:var(--ov-muted)]">{dev.hasTable ? 'Selecione a unidade para montar a oferta.' : 'Informe o valor da unidade para montar a oferta.'}</p>
            )}
            <button type="submit" className={`${primaryBtn} w-full`} disabled={!canSubmit}>
              Enviar proposta à construtora
            </button>
          </section>
        </form>

        <aside>
          <h2 className="ov-serif text-xl">Suas propostas</h2>
          <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto pb-1">
            {FILTERS.map((f) => {
              const n = f.stages.length ? records.filter((r) => f.stages.includes(r.stage)).length : records.length;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-semibold ${filter === f.id ? 'bg-[color:var(--ov-gold)] text-[#16120c]' : 'bg-white/5 text-[color:var(--ov-muted)]'}`}
                >
                  {f.label} {n ? `· ${n}` : ''}
                </button>
              );
            })}
          </div>
          <ul className="mt-3 space-y-2">
            {visible.length === 0 ? <li className="text-sm text-[color:var(--ov-muted)]">{records.length ? 'Nenhuma proposta neste filtro.' : 'Nenhuma proposta ainda.'}</li> : null}
            {visible.map((item) => {
              const client = data.clients.find((c) => c.id === item.clientId);
              const unread = isUnread('membros', data.session?.email ?? '', item);
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => openPreview(item.id)}
                    className={`relative w-full rounded-2xl border p-4 text-left ${previewId === item.id ? 'border-[color:var(--ov-gold)]' : 'border-[color:var(--ov-line)]'}`}
                  >
                    <p className="flex items-center justify-between gap-2 font-semibold">
                      <span className="min-w-0 truncate">
                        {item.number} · {getDevelopment(item.development).short} {item.unitId}
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5">
                        {unread ? <i className="h-2 w-2 rounded-full bg-[color:var(--ov-danger)]" aria-label="Novidade" /> : null}
                        <span className="rounded-full px-2 py-0.5 text-[10px] uppercase tracking-wide text-[#14110c]" style={{ background: STAGE_TONE[item.stage] }}>
                          {REP_STAGE_LABEL[item.stage]}
                        </span>
                      </span>
                    </p>
                    <p className="truncate text-sm text-[color:var(--ov-muted)]">
                      {client?.name ?? 'Cliente'} · {flowTitle(item.flow)} · {formatBRL(item.total)}
                    </p>
                    <p className="mt-1 text-xs text-[color:var(--ov-gold-2)]">
                      {unread && item.adminAction ? item.adminAction : item.stage === 'perdida' ? item.lostReason || 'Encerrada' : PIX_LABEL[item.reservation.pix]}
                    </p>
                    {!item.syncedAt ? <p className="mt-1 text-[11px] text-[color:var(--ov-muted)]">⚠ Ainda não chegou à construtora: toque e reenvie</p> : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>
      </div>

      {preview ? (
        <article id="reserva" className="mt-12 scroll-mt-24 rounded-3xl bg-[#f7f3ec] p-6 text-[#14110c] shadow-2xl sm:p-12">
          <div className="flex items-start justify-between gap-4">
            <YesWordmark dark sub={preview.doc.info.development.name} />
            <div className="text-right text-xs font-semibold uppercase tracking-widest">
              <p>{preview.record.number}</p>
              <p className="mt-1 opacity-60">{REP_STAGE_LABEL[preview.record.stage]}</p>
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

          {preview.record.counter && preview.record.stage === 'contraproposta' ? (
            <CounterBox
              record={preview.record}
              busy={deciding}
              onDecide={async (decision) => {
                const msg =
                  decision === 'aceita'
                    ? 'Confirmar que o cliente ACEITOU a contraproposta? A proposta segue para o contrato e a entrada.'
                    : 'Confirmar que o cliente RECUSOU a contraproposta? A proposta encerra e o sinal é devolvido integralmente.';
                if (!window.confirm(msg)) return;
                setDeciding(true);
                const error = await decideCounter(preview.record.id, decision);
                setDeciding(false);
                if (error) window.alert(error);
              }}
            />
          ) : null}
          {preview.record.flow.dacao?.length ? (
            <div className="mt-4 rounded-2xl border border-black/10 bg-white/60 p-4 text-sm">
              <p className="text-[10px] font-semibold uppercase tracking-widest opacity-55">Dação em pagamento</p>
              <ul className="mt-1 space-y-1">
                {preview.record.flow.dacao.map((d) => (
                  <li key={d.id} className="flex justify-between gap-3">
                    <span>{dacaoTitle(d)}</span>
                    <b className="tabular-nums">{formatBRL(d.accepted ?? d.value, 2)}</b>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <section className="mt-8 text-sm leading-relaxed">
            <h3 className="font-semibold">Das partes</h3>
            <p className="mt-1 whitespace-pre-wrap opacity-80">{preview.doc.parties}</p>
          </section>
          <section className="mt-5 text-sm leading-relaxed">
            <h3 className="font-semibold">Da reserva</h3>
            <p className="mt-1 whitespace-pre-wrap opacity-80">{preview.doc.body}</p>
          </section>

          <div className="mt-10 grid grid-cols-[minmax(0,1fr)] [&>*]:min-w-0 gap-8 text-sm sm:grid-cols-2">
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
                  pixKey={data.company.pixKey || DEFAULT_COMPANY.pixKey}
                  name={data.company.pixName || DEFAULT_COMPANY.pixName || BRAND.reservationPayee}
                  city={data.company.pixCity || DEFAULT_COMPANY.pixCity}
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
                  <span className="text-xs opacity-60">
                    A construtora confere o Pix e dá andamento ao contrato.
                    {preview.record.reservation.pix === 'pendente' && ['nova', 'analise', 'contraproposta'].includes(preview.record.stage)
                      ? ` Sem o Pix, a reserva cai em ${expiresAt(preview.record).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })} (48 h).`
                      : ''}
                  </span>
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

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-widest opacity-55">{label}</p>
      <p className="mt-0.5 font-semibold">{value}</p>
    </div>
  );
}

function CounterBox({ record, busy, onDecide }: { record: ContractRecord; busy: boolean; onDecide: (decision: 'aceita' | 'recusada') => void }) {
  const counter = record.counter!;
  const flow = computeFlow(counter.unitPrice, counter.flow);
  return (
    <section className="mt-6 rounded-2xl border-2 border-[#f0a35e] bg-white p-4 text-sm sm:p-5">
      <p className="text-[10px] font-semibold uppercase tracking-widest text-[#b4641c]">Contraproposta da construtora</p>
      <p className="ov-serif mt-1 text-2xl">{formatBRL(flow.total, 2)}</p>
      <p className="text-xs opacity-60">
        Proposta enviada {formatBRL(record.total, 2)}
        {flow.dacao > 0 ? ` · dinheiro ${formatBRL(flow.money, 2)} + bens ${formatBRL(flow.dacao, 2)}` : ''}
      </p>
      <table className="mt-3 w-full">
        <tbody>
          {flow.lines.map((line) => (
            <tr key={line.key} className="border-b border-black/5 last:border-0">
              <td className="py-1.5">{line.label}</td>
              <td className="py-1.5 text-right tabular-nums">{lineAmount(line)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {counter.flow.dacao.length ? (
        <ul className="mt-2 space-y-0.5 text-xs opacity-75">
          {counter.flow.dacao.map((d) => (
            <li key={d.id}>
              {dacaoTitle(d)}: aceito por {formatBRL(d.accepted ?? d.value, 2)}
              {d.accepted != null && d.accepted !== d.value ? ` (avaliação ${formatBRL(d.value, 2)})` : ''}
            </li>
          ))}
        </ul>
      ) : null}
      {counter.note ? <p className="mt-3 rounded-xl bg-black/5 p-3 text-xs">{counter.note}</p> : null}
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" disabled={busy} className="ov-btn ov-btn-gold" onClick={() => onDecide('aceita')}>
          Cliente aceitou
        </button>
        <button type="button" disabled={busy} className="ov-btn border border-black/15 text-[#14110c]" onClick={() => onDecide('recusada')}>
          Cliente recusou
        </button>
      </div>
      <p className="mt-2 text-[11px] opacity-60">Aceita: segue direto para o contrato e a entrada (sem assinar a reserva de novo). Recusada: o sinal é devolvido integralmente.</p>
    </section>
  );
}
