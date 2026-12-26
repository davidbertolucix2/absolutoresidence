import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { getAuthToken, googleClientId, setAuthToken, type AuthUser } from './googleAuth';
import type { SignatureMeta } from './SignatureField';
import { ADMIN_REP_ID, AUTH_EMAIL, AUTH_NAME, DEMO_MODE, DEMO_SESSION, clearSession, hashPassword, isAdminUser, loadSession, saveSession } from './auth';
import { blankRep, DEFAULT_COMPANY, makeAdminRep } from './seed';
import { computeFlow, migrateFlow, normalizeFlow, type FlowInput, type LegacyFlowInput } from '../data/payment';
import { getUnit, promoActive, salePrice, tableReserved } from '../data/units';
import { getDevelopment, type DevelopmentId } from '../data/developments';
import { clearAdminKey, crmApi, publicRep, setAdminKey, type CrmEntry, type RemoteStatus } from './crmApi';
import type {
  Client,
  ClientStatus,
  CommissionStatus,
  CompanyInfo,
  ContractRecord,
  ContractStatus,
  CrmStage,
  ManualUnit,
  RepProfile,
  Session,
  StoreData,
} from './types';
import { daysBetween, uid } from './format';

const STORAGE_KEY = 'absoluto-comercial-v1';
export const FOLLOWUP_DAYS = 7;

function emptyStore(): StoreData {
  return {
    session: null,
    company: DEFAULT_COMPANY,
    accounts: [],
    reps: [makeAdminRep()],
    clients: [],
    contracts: [],
  };
}

function migrateRep(rep: RepProfile): RepProfile {
  return { ...blankRep(rep.createdAt), ...rep, commercialEmail: rep.commercialEmail || rep.email };
}

function migrateClient(client: Client): Client {
  const defaults: Partial<Client> = {
    cpf: '',
    rg: '',
    birthDate: '',
    nationality: 'brasileira',
    maritalStatus: 'solteiro',
    spouseName: '',
    profession: '',
    address: '',
    city: '',
    state: 'SC',
    whatsapp: '',
    email: '',
    interestUnit: '',
    notes: '',
  };
  return { ...defaults, ...client, status: client.status ?? 'lead' };
}

function stageFromStatus(status: ContractStatus | undefined): CrmStage {
  if (status === 'pago') return 'vendida';
  if (status === 'assinado') return 'analise';
  return 'nova';
}

function migrateContract(contract: ContractRecord): ContractRecord {
  const signed = contract.signatureDataUrl ?? '';
  return {
    ...contract,
    flow: migrateFlow(contract.flow as LegacyFlowInput, contract.unitPrice),
    development: contract.development ?? 'absoluto',
    manualUnit: contract.manualUnit ?? null,
    stage: contract.stage ?? stageFromStatus(contract.status),
    reservation: contract.reservation ?? {
      signedAt: contract.signedAt ?? null,
      signatureDataUrl: signed,
      pix: 'pendente',
      pixInformedAt: null,
      pixConfirmedAt: null,
    },
    activity: contract.activity ?? [],
    lostReason: contract.lostReason ?? '',
    syncedAt: contract.syncedAt ?? null,
    status: contract.status ?? 'rascunho',
    commissionStatus: contract.commissionStatus ?? 'pendente',
    sentAt: contract.sentAt ?? null,
    signedAt: contract.signedAt ?? null,
    paidAt: contract.paidAt ?? null,
    receivedAt: contract.receivedAt ?? null,
    signatureDataUrl: contract.signatureDataUrl ?? '',
  };
}

function loadStore(): StoreData {
  const fallback = emptyStore();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const stored = DEMO_MODE ? DEMO_SESSION : loadSession();
    if (!raw) return { ...fallback, session: stored };
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    const reps = (parsed.reps ?? []).map(migrateRep);
    return {
      ...fallback,
      ...parsed,
      session: stored,
      // campo vazio salvo no navegador não apaga o dado oficial da construtora
      company: Object.fromEntries(
        Object.entries({ ...fallback.company, ...(parsed.company ?? {}) }).map(([k, v]) => [k, v === '' || v == null ? fallback.company[k as keyof CompanyInfo] : v]),
      ) as CompanyInfo,
      accounts: parsed.accounts ?? [],
      reps: reps.some((rep) => rep.id === ADMIN_REP_ID) ? reps : [makeAdminRep(), ...reps],
      clients: (parsed.clients ?? []).map(migrateClient),
      contracts: (parsed.contracts ?? []).map(migrateContract),
    };
  } catch {
    return DEMO_MODE ? { ...fallback, session: DEMO_SESSION } : fallback;
  }
}

function persist(data: StoreData) {
  try {
    const { session: _session, ...rest } = data;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(rest));
  } catch {
    window.alert('Não foi possível salvar no navegador (limite de armazenamento).');
  }
}

export type ClientInput = Omit<Client, 'id' | 'createdAt' | 'lastTouchAt' | 'repId'> & { id?: string };
export type SignupInput = { fullName: string; email: string; password: string; phone: string; creci: string };

type StoreApi = {
  data: StoreData;
  session: Session | null;
  currentRep: RepProfile | null;
  isStaff: boolean;
  signup: (input: SignupInput) => Promise<string | null>;
  login: (user: string, pass: string) => Promise<string | null>;
  logout: () => void;
  /** Login com Google: cria/atualiza o corretor local a partir do cadastro central. */
  loginGoogle: (user: AuthUser, token: string) => void;
  updateRep: (id: string, patch: Partial<RepProfile>) => void;
  setRepStatus: (id: string, status: RepProfile['status'], note?: string) => void;
  saveCompany: (company: CompanyInfo) => void;
  upsertClient: (client: ClientInput) => Client | null;
  touchClient: (id: string) => void;
  setClientStatus: (id: string, status: ClientStatus) => void;
  clientsOf: (repId: string) => Client[];
  followupsOf: (repId: string) => Client[];
  createContract: (input: { clientId: string; unitId: string; flow: FlowInput; development?: DevelopmentId; manualUnit?: ManualUnit | null }) => ContractRecord | null;
  signReservation: (id: string, signatureDataUrl: string, meta?: SignatureMeta) => void;
  informPix: (id: string) => void;
  syncContract: (id: string, override?: ContractRecord) => Promise<boolean>;
  mergeRemote: (entries: CrmEntry[]) => void;
  applyRemoteStatuses: (map: Record<string, RemoteStatus>) => void;
  /** corretor registra a resposta do cliente à contraproposta (o servidor aplica os valores) */
  decideCounter: (id: string, decision: 'aceita' | 'recusada') => Promise<string | null>;
  updateCrm: (id: string, patch: Partial<ContractRecord>, note?: string) => Promise<boolean>;
  removeCrm: (id: string) => Promise<boolean>;
  /** Dados de teste: apaga propostas/contratos/comissões no servidor e neste aparelho. */
  removeCrmMany: (ids: string[] | 'all') => Promise<{ ok: boolean; removed: number; error?: string }>;
  deleteClient: (id: string) => void;
  deleteRep: (id: string) => void;
  wipeLocal: (what: { contracts?: boolean; clients?: boolean; reps?: boolean }) => void;
  deleteContract: (id: string) => void;
  sendContract: (id: string) => void;
  signContract: (id: string, signatureDataUrl: string) => void;
  markContractPaid: (id: string) => void;
  setCommissionStatus: (id: string, status: CommissionStatus) => void;
  markBatchPaid: () => void;
  contractsOf: (repId: string) => ContractRecord[];
  reservedUnits: () => Record<string, ContractRecord>;
  saveAccount: (patch: Partial<RepProfile>) => void;
  exportWorkspace: () => string;
  importWorkspace: (json: string) => void;
};

const StoreContext = createContext<StoreApi | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<StoreData>(() => loadStore());

  const commit = useCallback((updater: (prev: StoreData) => StoreData) => {
    setData((prev) => {
      const next = updater(prev);
      persist(next);
      return next;
    });
  }, []);

  // Carteira no banco central (login com Google): baixa ao entrar e envia o que mudar.
  const clientsSynced = useRef('');
  useEffect(() => {
    if (!getAuthToken() || !data.session) return;
    let cancelled = false;
    void fetch('/api/clients', { headers: { Authorization: `Bearer ${getAuthToken()}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((body: { clients?: Client[] } | null) => {
        if (cancelled || !body?.clients?.length) return;
        commit((prev) => {
          const byId = new Map(prev.clients.map((c) => [c.id, c]));
          for (const remote of body.clients!) {
            const local = byId.get(remote.id);
            if (!local || (remote.lastTouchAt || '') > (local.lastTouchAt || '')) byId.set(remote.id, { ...local, ...remote });
          }
          return { ...prev, clients: [...byId.values()] };
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [data.session?.email, commit]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!getAuthToken() || !data.session?.repId) return;
    const mine = data.clients.filter((c) => c.repId === data.session!.repId);
    const sig = JSON.stringify(mine);
    if (sig === clientsSynced.current) return;
    const t = window.setTimeout(() => {
      void fetch('/api/clients', { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getAuthToken()}` }, body: JSON.stringify({ clients: mine }) })
        .then((r) => {
          if (r.ok) clientsSynced.current = sig;
        })
        .catch(() => undefined);
    }, 1500);
    return () => window.clearTimeout(t);
  }, [data.clients, data.session?.repId]); // eslint-disable-line react-hooks/exhaustive-deps

  const currentRep = useMemo(() => {
    if (!data.session) return null;
    return data.reps.find((rep) => rep.id === data.session?.repId) ?? null;
  }, [data.reps, data.session]);

  const isStaff = Boolean(data.session?.staff);

  const api = useMemo<StoreApi>(() => {
    const seeAll = (repId: string) => repId === ADMIN_REP_ID || isStaff;
    const pushEntry = async (record: ContractRecord): Promise<boolean> => {
      const client = data.clients.find((item) => item.id === record.clientId) ?? null;
      const rep = data.reps.find((item) => item.id === record.repId) ?? currentRep;
      const result = await crmApi.submit({ record, client, rep: rep ? publicRep(rep) : null });
      if (result.ok) {
        const syncedAt = result.data.entry.record.syncedAt ?? new Date().toISOString();
        const number = result.data.entry.record.number || record.number; // número oficial dado pelo CRM
        setData((prev) => {
          const next = { ...prev, contracts: prev.contracts.map((item) => (item.id === record.id ? { ...item, syncedAt, number } : item)) };
          persist(next);
          return next;
        });
      }
      return result.ok;
    };
    const startSession = (session: Session) => {
      saveSession(session);
      setData((prev) => ({ ...prev, session }));
    };

    return {
      data,
      session: data.session,
      currentRep,
      isStaff,
      signup: async ({ fullName, email, password, phone, creci }) => {
        const mail = email.trim().toLowerCase();
        if (!fullName.trim()) return 'Informe seu nome.';
        if (!/^\S+@\S+\.\S+$/.test(mail)) return 'E-mail inválido.';
        if (password.length < 6) return 'A senha precisa ter pelo menos 6 caracteres.';
        if (mail === AUTH_EMAIL || data.accounts.some((acc) => acc.email === mail)) {
          return 'Já existe uma conta com este e-mail neste navegador. Use “Entrar”.';
        }
        const now = new Date().toISOString();
        const rep: RepProfile = {
          ...blankRep(now),
          id: uid('rep'),
          email: mail,
          commercialEmail: mail,
          fullName: fullName.trim(),
          phone,
          creci: creci.trim(),
          bank: { ...blankRep(now).bank, holder: fullName.trim() },
          status: 'aprovado',
        };
        const passHash = await hashPassword(mail, password);
        commit((prev) => ({
          ...prev,
          reps: [...prev.reps, rep],
          accounts: [...prev.accounts, { email: mail, passHash, repId: rep.id }],
        }));
        startSession({ repId: rep.id, email: mail, name: rep.fullName, staff: false });
        return null;
      },
      login: async (user, pass) => {
        if (isAdminUser(user)) {
          // a senha da gestão é a senha do CRM, conferida no servidor
          try {
            const res = await fetch('/api/crm', { headers: { 'x-admin-key': pass } });
            if (res.status === 401) return 'Senha da gestão incorreta.';
            if (!res.ok && res.status !== 501) return 'Não foi possível conferir a senha agora. Tente de novo.';
          } catch {
            return 'Sem conexão para conferir a senha.';
          }
          setAdminKey(pass);
          setAuthToken(null); // senha da gestão: nenhuma sessão de corretor fica junto
          startSession({ repId: ADMIN_REP_ID, email: AUTH_EMAIL, name: AUTH_NAME, staff: true });
          return null;
        }
        // corretores entram só com Google (sessão validada no servidor)
        if (googleClientId()) return 'Corretores entram com a conta Google.';
        const mail = user.trim().toLowerCase();
        const account = data.accounts.find((acc) => acc.email === mail);
        if (!account) return 'Conta não encontrada neste navegador. Crie seu cadastro.';
        const hash = await hashPassword(mail, pass);
        if (hash !== account.passHash) return 'Senha incorreta.';
        const rep = data.reps.find((item) => item.id === account.repId);
        if (!rep) return 'Cadastro não encontrado.';
        if (rep.status === 'recusado') return 'Acesso bloqueado pela gestão comercial.';
        startSession({ repId: rep.id, email: mail, name: rep.fullName, staff: false });
        return null;
      },
      loginGoogle: (user, token) => {
        setAuthToken(token);
        if (user.role !== 'gestao') clearAdminKey(); // aparelho de corretor nunca guarda a senha da gestão
        const repId = `rep-g-${user.email.replace(/[^a-z0-9]/gi, '-')}`;
        const now = new Date().toISOString();
        const status: RepProfile['status'] = user.status === 'aprovado' ? 'aprovado' : user.status === 'bloqueado' ? 'recusado' : 'pendente';
        commit((prev) => {
          const existing = prev.reps.find((r) => r.id === repId);
          const base = existing ?? { ...blankRep(now), id: repId, email: user.email, commercialEmail: user.commercialEmail || user.email };
          const rep: RepProfile = {
            ...base,
            fullName: user.fullName || user.name || base.fullName,
            phone: user.phone || base.phone,
            creci: user.creci || base.creci,
            cpf: user.cpf || base.cpf,
            status,
            approvedAt: status === 'aprovado' ? base.approvedAt ?? now : null,
          };
          return { ...prev, reps: existing ? prev.reps.map((r) => (r.id === repId ? rep : r)) : [...prev.reps, rep] };
        });
        startSession({ repId, email: user.email, name: user.fullName || user.name, staff: user.role === 'gestao' && user.status === 'aprovado' });
      },
      logout: () => {
        if (DEMO_MODE) {
          // na demonstração o acesso fica sempre aberto: "Sair" só volta ao site
          window.location.assign('/');
          return;
        }
        clearSession();
        setAuthToken(null);
        clearAdminKey();
        setData((prev) => ({ ...prev, session: null }));
      },
      updateRep: (id, patch) =>
        commit((prev) => ({ ...prev, reps: prev.reps.map((rep) => (rep.id === id ? { ...rep, ...patch } : rep)) })),
      setRepStatus: (id, status, note = '') =>
        commit((prev) => ({
          ...prev,
          reps: prev.reps.map((rep) =>
            rep.id === id
              ? { ...rep, status, rejectionNote: note, approvedAt: status === 'aprovado' ? new Date().toISOString() : rep.approvedAt }
              : rep,
          ),
        })),
      saveCompany: (company) => commit((prev) => ({ ...prev, company })),
      upsertClient: (input) => {
        if (!currentRep) return null;
        const now = new Date().toISOString();
        const existing = input.id ? data.clients.find((c) => c.id === input.id) : null;
        const { id: _ignored, ...fields } = input;
        const client: Client = {
          ...fields,
          id: existing?.id ?? uid('cli'),
          repId: existing?.repId ?? currentRep.id,
          createdAt: existing?.createdAt ?? now,
          lastTouchAt: existing?.lastTouchAt ?? now,
        };
        commit((prev) => ({
          ...prev,
          clients: existing ? prev.clients.map((item) => (item.id === existing.id ? client : item)) : [...prev.clients, client],
        }));
        return client;
      },
      touchClient: (id) => {
        const now = new Date().toISOString();
        commit((prev) => ({ ...prev, clients: prev.clients.map((c) => (c.id === id ? { ...c, lastTouchAt: now } : c)) }));
      },
      setClientStatus: (id, status) =>
        commit((prev) => ({ ...prev, clients: prev.clients.map((c) => (c.id === id ? { ...c, status } : c)) })),
      clientsOf: (repId) => data.clients.filter((client) => seeAll(repId) || client.repId === repId),
      followupsOf: (repId) =>
        data.clients.filter(
          (client) =>
            (seeAll(repId) || client.repId === repId) &&
            (client.status === 'lead' || client.status === 'visita' || client.status === 'proposta') &&
            daysBetween(client.lastTouchAt) >= FOLLOWUP_DAYS,
        ),
      createContract: ({ clientId, unitId, flow, development = 'absoluto', manualUnit = null }) => {
        if (!currentRep) return null;
        const client = data.clients.find((item) => item.id === clientId);
        const dev = getDevelopment(development);
        const unit = dev.hasTable ? getUnit(unitId) : undefined;
        // preço do dia: tabela já com a promoção ativa (fica congelado na proposta)
        const price = dev.hasTable ? salePrice(unit) : manualUnit?.price ?? null;
        if (!client || price == null || price <= 0) return null;
        const normalized = normalizeFlow(flow);
        const result = computeFlow(price, normalized);
        const createdAt = new Date().toISOString();
        const seq = data.contracts.filter((item) => (item.development ?? 'absoluto') === dev.id).length + 1;
        const record: ContractRecord = {
          id: uid('ctr'),
          number: `${dev.prefix}-${new Date().getFullYear()}-${String(seq).padStart(3, '0')}`,
          repId: currentRep.id,
          clientId,
          unitId: dev.hasTable ? unitId : manualUnit?.label || 'a definir',
          unitPrice: price,
          flow: normalized,
          total: result.total,
          createdAt,
          status: 'enviado',
          commissionStatus: 'pendente',
          sentAt: createdAt,
          signedAt: null,
          paidAt: null,
          receivedAt: null,
          signatureDataUrl: '',
          development: dev.id,
          manualUnit: dev.hasTable ? null : manualUnit,
          stage: 'nova',
          reservation: { signedAt: null, signatureDataUrl: '', pix: 'pendente', pixInformedAt: null, pixConfirmedAt: null },
          activity: [{ at: createdAt, by: currentRep.fullName, text: `Proposta enviada · ${dev.name} · unidade ${dev.hasTable ? unitId : manualUnit?.label}` }],
          lostReason: '',
          syncedAt: null,
          promo: unit && promoActive(unit.promo) ? { amount: unit.promo.amount, until: unit.promo.until } : null,
        };
        commit((prev) => ({
          ...prev,
          contracts: [...prev.contracts, record],
          clients: prev.clients.map((item) =>
            item.id === clientId
              ? { ...item, status: item.status === 'fechado' ? item.status : 'proposta', interestUnit: record.unitId, lastTouchAt: createdAt }
              : item,
          ),
        }));
        void pushEntry(record);
        return record;
      },
      signReservation: (id, signatureDataUrl, meta) => {
        const now = new Date().toISOString();
        const current = data.contracts.find((item) => item.id === id);
        if (!current) return;
        const updated: ContractRecord = {
          ...current,
          status: 'assinado',
          signedAt: now,
          signatureDataUrl,
          stage: current.stage === 'nova' ? 'analise' : current.stage,
          reservation: { ...current.reservation, signedAt: now, signatureDataUrl, ...(meta ?? {}) },
          activity: [
            ...current.activity,
            {
              at: now,
              by: currentRep?.fullName ?? 'Corretor',
              text: meta ? `Reserva assinada eletronicamente por ${meta.signerName} (CPF ${meta.signerCpf})` : 'Reserva assinada pelo cliente',
            },
          ],
        };
        commit((prev) => ({
          ...prev,
          contracts: prev.contracts.map((item) => (item.id === id ? updated : item)),
          // CPF digitado na assinatura completa o cadastro do cliente, se faltava
          clients: prev.clients.map((client) =>
            client.id === current.clientId
              ? { ...client, lastTouchAt: now, cpf: client.cpf || meta?.signerCpf || client.cpf, name: client.name || meta?.signerName || client.name }
              : client,
          ),
        }));
        void pushEntry(updated);
      },
      informPix: (id) => {
        const now = new Date().toISOString();
        const current = data.contracts.find((item) => item.id === id);
        if (!current || current.reservation.pix === 'confirmado') return;
        const updated: ContractRecord = {
          ...current,
          reservation: { ...current.reservation, pix: 'informado', pixInformedAt: now },
          activity: [...current.activity, { at: now, by: currentRep?.fullName ?? 'Corretor', text: 'Corretor informou o Pix do sinal (R$ 1.000)' }],
        };
        commit((prev) => ({ ...prev, contracts: prev.contracts.map((item) => (item.id === id ? updated : item)) }));
        void pushEntry(updated);
      },
      syncContract: async (id, override) => {
        const record = override ?? data.contracts.find((item) => item.id === id);
        return record ? pushEntry(record) : false;
      },
      mergeRemote: (entries) =>
        commit((prev) => {
          const contracts = [...prev.contracts];
          const clients = [...prev.clients];
          const reps = [...prev.reps];
          for (const entry of entries) {
            const record = migrateContract(entry.record);
            const at = contracts.findIndex((item) => item.id === record.id);
            if (at >= 0) contracts[at] = record;
            else contracts.push(record);
            if (entry.client) {
              const ci = clients.findIndex((item) => item.id === entry.client!.id);
              const client = migrateClient(entry.client);
              if (ci >= 0) clients[ci] = client;
              else clients.push(client);
            }
            if (entry.rep && !reps.some((rep) => rep.id === entry.rep!.id)) {
              reps.push({ ...blankRep(record.createdAt), ...entry.rep, commercialEmail: entry.rep.email });
            }
          }
          return { ...prev, contracts, clients, reps };
        }),
      decideCounter: async (id, decision) => {
        const res = await crmApi.decide(id, decision);
        if (!res.ok) return res.error;
        const record = migrateContract(res.data.entry.record);
        commit((prev) => ({ ...prev, contracts: prev.contracts.map((item) => (item.id === id ? record : item)) }));
        return null;
      },
      applyRemoteStatuses: (map) =>
        commit((prev) => ({
          ...prev,
          // proposta excluída pela gestão (teste) some também do aparelho do corretor
          contracts: prev.contracts.filter((item) => !map[item.id]?.deleted).map((item) => {
            const remote = map[item.id];
            if (!remote) return item;
            return {
              ...item,
              stage: remote.stage ?? item.stage,
              status: remote.status ?? item.status,
              lostReason: remote.lostReason ?? item.lostReason,
              commissionStatus: remote.commissionStatus ?? item.commissionStatus,
              reservation: { ...item.reservation, pix: remote.pix ?? item.reservation.pix },
              adminUpdatedAt: remote.adminUpdatedAt ?? item.adminUpdatedAt,
              adminAction: remote.adminAction ?? item.adminAction,
            };
          }),
        })),
      updateCrm: async (id, patch, note) => {
        const now = new Date().toISOString();
        const activity = note ? { at: now, by: data.session?.name ?? 'Gestão', text: note } : undefined;
        commit((prev) => ({
          ...prev,
          contracts: prev.contracts.map((item) =>
            item.id === id
              ? {
                  ...item,
                  ...patch,
                  reservation: patch.reservation ? { ...item.reservation, ...patch.reservation } : item.reservation,
                  activity: activity ? [...item.activity, activity] : item.activity,
                }
              : item,
          ),
        }));
        const result = await crmApi.patch(id, patch, activity);
        return result.ok;
      },
      removeCrm: async (id) => {
        commit((prev) => ({ ...prev, contracts: prev.contracts.filter((item) => item.id !== id) }));
        const result = await crmApi.remove(id);
        return result.ok;
      },
      removeCrmMany: async (ids) => {
        const all = ids === 'all';
        const list = all ? [] : ids;
        commit((prev) => ({ ...prev, contracts: all ? [] : prev.contracts.filter((item) => !list.includes(item.id)) }));
        const result = all ? await crmApi.removeAll() : list.length ? await crmApi.removeMany(list) : { ok: true as const, data: { ok: true as const, removed: 0 } };
        return result.ok ? { ok: true, removed: result.data.removed } : { ok: result.code === 501, removed: 0, error: result.error };
      },
      deleteClient: (id) => {
        if (getAuthToken()) void fetch(`/api/clients?id=${encodeURIComponent(id)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${getAuthToken()}` } }).catch(() => undefined);
        commit((prev) => ({ ...prev, clients: prev.clients.filter((c) => c.id !== id), contracts: prev.contracts.filter((c) => c.clientId !== id) }));
      },
      deleteRep: (id) =>
        commit((prev) => ({
          ...prev,
          reps: prev.reps.filter((rep) => rep.id !== id),
          accounts: prev.accounts.filter((acc) => acc.repId !== id),
        })),
      wipeLocal: (what) =>
        commit((prev) => ({
          ...prev,
          contracts: what.contracts ? [] : prev.contracts,
          clients: what.clients ? [] : prev.clients,
          reps: what.reps ? prev.reps.filter((rep) => rep.id === ADMIN_REP_ID || rep.id === prev.session?.repId) : prev.reps,
        })),
      deleteContract: (id) =>
        commit((prev) => ({ ...prev, contracts: prev.contracts.filter((item) => item.id !== id || item.status !== 'rascunho') })),
      sendContract: (id) => {
        const now = new Date().toISOString();
        commit((prev) => ({
          ...prev,
          contracts: prev.contracts.map((item) =>
            item.id === id && item.status === 'rascunho' ? { ...item, status: 'enviado' as ContractStatus, sentAt: now } : item,
          ),
        }));
      },
      signContract: (id, signatureDataUrl) => {
        const now = new Date().toISOString();
        commit((prev) => {
          const contract = prev.contracts.find((item) => item.id === id);
          return {
            ...prev,
            contracts: prev.contracts.map((item) =>
              item.id === id
                ? { ...item, status: 'assinado' as ContractStatus, signedAt: now, signatureDataUrl, reservation: { ...item.reservation, signedAt: now, signatureDataUrl } }
                : item,
            ),
            clients: prev.clients.map((client) =>
              contract && client.id === contract.clientId ? { ...client, status: 'fechado', lastTouchAt: now } : client,
            ),
          };
        });
      },
      markContractPaid: (id) => {
        const now = new Date().toISOString();
        commit((prev) => ({
          ...prev,
          contracts: prev.contracts.map((item) =>
            item.id === id
              ? {
                  ...item,
                  status: 'pago' as ContractStatus,
                  stage: 'vendida' as CrmStage,
                  paidAt: now,
                  commissionStatus: item.commissionStatus === 'bloqueado' ? item.commissionStatus : ('a_receber' as CommissionStatus),
                }
              : item,
          ),
        }));
      },
      setCommissionStatus: (id, status) => {
        const now = new Date().toISOString();
        commit((prev) => ({
          ...prev,
          contracts: prev.contracts.map((item) =>
            item.id === id ? { ...item, commissionStatus: status, receivedAt: status === 'recebido' ? now : item.receivedAt } : item,
          ),
        }));
      },
      markBatchPaid: () => {
        const now = new Date().toISOString();
        commit((prev) => ({
          ...prev,
          contracts: prev.contracts.map((item) =>
            item.commissionStatus === 'a_receber' ? { ...item, commissionStatus: 'recebido', receivedAt: now } : item,
          ),
        }));
      },
      contractsOf: (repId) => data.contracts.filter((item) => seeAll(repId) || item.repId === repId),
      reservedUnits: () => {
        const map: Record<string, ContractRecord> = {};
        // reservas marcadas na tabela de vendas (gestão ou automação do CRM)
        for (const id of Object.keys(tableReserved())) map[id] = { id: `tabela-${id}`, number: 'Tabela', unitId: id } as ContractRecord;
        for (const item of data.contracts) {
          if ((item.development ?? 'absoluto') !== 'absoluto' || item.stage === 'perdida') continue;
          if (item.status === 'assinado' || item.status === 'pago') map[item.unitId] = item;
        }
        return map;
      },
      saveAccount: (patch) => {
        if (!currentRep) return;
        commit((prev) => {
          const reps = prev.reps.map((rep) => (rep.id === currentRep.id ? { ...rep, ...patch } : rep));
          const updated = reps.find((rep) => rep.id === currentRep.id);
          const session = prev.session && updated ? { ...prev.session, name: updated.fullName } : prev.session;
          if (session) saveSession(session);
          return { ...prev, reps, session };
        });
      },
      exportWorkspace: () =>
        JSON.stringify(
          { company: data.company, accounts: data.accounts, reps: data.reps, clients: data.clients, contracts: data.contracts },
          null,
          2,
        ),
      importWorkspace: (json) => {
        const parsed = JSON.parse(json) as Partial<StoreData>;
        commit((prev) => ({
          ...prev,
          company: parsed.company ?? prev.company,
          accounts: parsed.accounts ?? prev.accounts,
          reps: (parsed.reps ?? prev.reps).map(migrateRep),
          clients: (parsed.clients ?? prev.clients).map(migrateClient),
          contracts: (parsed.contracts ?? prev.contracts).map(migrateContract),
        }));
      },
    };
  }, [commit, currentRep, data, isStaff]);

  return <StoreContext.Provider value={api}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore precisa do StoreProvider');
  return ctx;
}
