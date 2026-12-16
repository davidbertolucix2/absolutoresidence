import { ADMIN_REP_ID, AUTH_EMAIL, AUTH_NAME } from './auth';
import type { CompanyInfo, RepProfile } from './types';

// Dados do cartão CNPJ (emitido em 20/05/2026), do modelo de contrato do Absoluto e da conta Bradesco da YES.
export const DEFAULT_COMPANY: CompanyInfo = {
  legalName: 'YES CONSTRUTORA LTDA',
  cnpj: '12.231.327/0001-53',
  address: 'Rua Eurípedes Aurélio da Silva, 510, bairro Vila Eunice Nova, Cachoeirinha/RS, CEP 94920-250',
  email: 'contratos@entercap.com.br',
  representative:
    'neste ato representada por sua sócia SHEILA COELHO REIS, brasileira, solteira, maior, empresária, inscrita no CPF sob o nº 953.230.900-49, portadora do RG 2067596029, residente e domiciliada na cidade de Cachoeirinha/RS',
  bank: 'Banco BRADESCO (237), agência 1604, conta 62094-7, em nome da PROMITENTE VENDEDORA, ou PIX (celular) 51 99779-8693, também em nome da PROMITENTE VENDEDORA',
  commercialPhone: '+55 51 99779-8693',
  pixKey: '+5551997798693',
  pixName: 'YES CONSTRUTORA LTDA',
  pixCity: 'CACHOEIRINHA',
  reservationAmount: 1000,
};

export const emptyAddress = {
  zip: '',
  street: '',
  number: '',
  complement: '',
  neighborhood: '',
  city: '',
  state: 'SC',
};

export const emptyBank = {
  bankName: '',
  agency: '',
  account: '',
  accountType: 'corrente' as const,
  holder: '',
  pixType: 'cpf' as const,
  pixKey: '',
};

export function blankRep(now = new Date().toISOString()): RepProfile {
  return {
    id: '',
    email: '',
    commercialEmail: '',
    fullName: '',
    creci: '',
    cpf: '',
    phone: '',
    address: { ...emptyAddress },
    regionCity: 'Porto Belo',
    regionState: 'SC',
    bank: { ...emptyBank },
    status: 'aprovado',
    rejectionNote: '',
    createdAt: now,
    approvedAt: now,
    bio: '',
  };
}

export function makeAdminRep(now = new Date().toISOString()): RepProfile {
  return {
    ...blankRep(now),
    id: ADMIN_REP_ID,
    email: AUTH_EMAIL,
    commercialEmail: AUTH_EMAIL,
    fullName: AUTH_NAME,
    bio: 'Conta da gestão comercial do Absoluto Residence.',
  };
}
