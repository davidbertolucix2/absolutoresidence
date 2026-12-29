import type { FlowInput } from '../data/payment';
import type { DevelopmentId } from '../data/developments';

export type RepStatus = 'pendente' | 'aprovado' | 'recusado';
export type ClientStatus = 'lead' | 'visita' | 'proposta' | 'fechado' | 'perdido';
export type PixType = 'cpf' | 'cnpj' | 'email' | 'telefone' | 'aleatoria';
export type AccountType = 'corrente' | 'poupanca';
export type ContractStatus = 'rascunho' | 'enviado' | 'assinado' | 'pago';
export type CommissionStatus = 'pendente' | 'a_receber' | 'recebido' | 'bloqueado';
export type MaritalStatus = 'solteiro' | 'casado' | 'uniao_estavel' | 'divorciado' | 'viuvo';

export type CompanyInfo = {
  legalName: string;
  cnpj: string;
  address: string;
  email: string;
  // representante legal que assina pela construtora
  representative: string;
  // conta para TED/boletos citada no contrato
  bank: string;
  commercialPhone: string;
  // Pix do sinal de reserva (R$ 1.000 por reserva, conta da YES Construtora no Bradesco)
  pixKey: string;
  pixName: string;
  pixCity: string;
  reservationAmount: number;
};

export type SignatureStatus = 'enviado' | 'assinado' | 'recusado' | 'cancelado';
export type ContractSignature = {
  provider: 'd4sign' | 'docusign';
  docId: string;
  status: SignatureStatus;
  sentAt: string | null;
  signedAt: string | null;
  signers: { name: string; email: string; role: string }[];
};

/** Etapas do funil de propostas no CRM da gestão. */
export type CrmStage = 'nova' | 'analise' | 'contraproposta' | 'aprovada' | 'contrato' | 'vendida' | 'perdida';
export type PixStatus = 'pendente' | 'informado' | 'confirmado';

export type Reservation = {
  signedAt: string | null;
  signatureDataUrl: string;
  /** quem assinou (digitado pelo cliente na hora) e como: estilo de letra ou desenho */
  signerName?: string;
  signerCpf?: string;
  signatureMethod?: 'estilo' | 'desenho';
  signatureFont?: string;
  pix: PixStatus;
  pixInformedAt: string | null;
  pixConfirmedAt: string | null;
};

export type Activity = { at: string; by: string; text: string };

/** Contraproposta da construtora: valores ajustados pela gestão (oferta, dação aceita, fluxo). */
export type CounterOffer = {
  unitPrice: number;
  flow: FlowInput;
  total: number;
  note: string;
  at: string;
  by: string;
};

/** Contrato revisado/editado pela gestão (texto final que sai para assinatura). */
export type ContractDraft = {
  clauses: { heading: string; body: string }[];
  editedAt: string;
  by: string;
};

/** Unidade fora da tabela do Absoluto: Prime (preenchida pela tabela do Prime) ou empreendimento sem tabela (digitada). */
export type ManualUnit = { label: string; description: string; price: number };

export type RepAddress = {
  zip: string;
  street: string;
  number: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
};

export type RepBank = {
  bankName: string;
  agency: string;
  account: string;
  accountType: AccountType;
  holder: string;
  pixType: PixType;
  pixKey: string;
};

export type RepProfile = {
  id: string;
  email: string;
  commercialEmail: string;
  fullName: string;
  creci: string;
  cpf: string;
  phone: string;
  address: RepAddress;
  regionCity: string;
  regionState: string;
  bank: RepBank;
  status: RepStatus;
  rejectionNote: string;
  createdAt: string;
  approvedAt: string | null;
  bio: string;
};

export type Client = {
  id: string;
  repId: string;
  name: string;
  cpf: string;
  rg: string;
  birthDate: string;
  nationality: string;
  maritalStatus: MaritalStatus;
  spouseName: string;
  profession: string;
  address: string;
  city: string;
  state: string;
  whatsapp: string;
  email: string;
  interestUnit: string;
  notes: string;
  status: ClientStatus;
  createdAt: string;
  lastTouchAt: string;
};

export type ContractRecord = {
  id: string;
  number: string;
  repId: string;
  clientId: string;
  unitId: string;
  unitPrice: number; // preço de tabela congelado no momento da proposta
  flow: FlowInput;
  total: number; // valor final (com box moto e desconto)
  createdAt: string;
  status: ContractStatus;
  commissionStatus: CommissionStatus;
  sentAt: string | null;
  signedAt: string | null;
  paidAt: string | null;
  receivedAt: string | null;
  signatureDataUrl: string;
  // CRM
  development: DevelopmentId;
  manualUnit: ManualUnit | null;
  stage: CrmStage;
  reservation: Reservation;
  activity: Activity[];
  lostReason: string;
  syncedAt: string | null;
  signature?: ContractSignature | null;
  /** promoção vigente quando a proposta foi feita (preço congelado já com o desconto) */
  promo?: { amount: number; until: string } | null;
  counter?: CounterOffer | null;
  /** resposta do cliente à contraproposta, registrada pelo corretor */
  clientDecision?: 'aceita' | 'recusada' | null;
  /** última ação da gestão (o sino do corretor compara com o que ele já viu) */
  adminUpdatedAt?: string | null;
  adminAction?: string;
  /** última ação do corretor (o sino da gestão) */
  repUpdatedAt?: string | null;
  repAction?: string;
  contractDraft?: ContractDraft | null;
};

export type Session = {
  repId: string;
  email: string;
  name: string;
  staff: boolean;
};

export type Account = {
  email: string;
  passHash: string;
  repId: string;
};

export type StoreData = {
  session: Session | null;
  company: CompanyInfo;
  accounts: Account[];
  reps: RepProfile[];
  clients: Client[];
  contracts: ContractRecord[];
};
