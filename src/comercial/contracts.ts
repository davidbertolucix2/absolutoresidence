import { formatArea, formatBRL, getUnit, KIND_LABEL, tableMeta, type Unit } from '../data/units';
import { computeFlow, dacaoTitle, flowTitle, type FlowResult } from '../data/payment';
import { BRAND, getDevelopment, type Development } from '../data/developments';
import { getPrimeUnit } from '../data/prime';
import type { Client, CompanyInfo, ContractRecord, RepProfile } from './types';
import { contractCommission } from './commission';
import { DEFAULT_COMPANY } from './seed';
import { compradorText, vendedoraText, yesContractClauses } from './contractModel';

export type ContractDoc = {
  record: ContractRecord;
  title: string;
  unit: Unit | null;
  development: Development;
  unitLabel: string;
  unitFacts: { label: string; value: string }[];
  flow: FlowResult;
  client: Client;
  rep: RepProfile;
  company: CompanyInfo;
  commission: number;
  clauses: { heading: string; body: string }[];
};

const blank = (value: string | undefined, fallback = '____________') => (value && value.trim() ? value.trim() : fallback);

function partiesText(company: CompanyInfo, client: Client): string {
  return `PROMITENTE VENDEDORA: ${vendedoraText(company)}\n\nPROMITENTE(S) COMPRADOR(A, ES, AS): ${compradorText(client)}`;
}

export function unitDescriptor(record: ContractRecord): { unit: Unit | null; development: Development; label: string; facts: { label: string; value: string }[] } {
  const development = getDevelopment(record.development);
  if (development.hasTable) {
    const unit = getUnit(record.unitId) ?? null;
    if (unit) {
      return {
        unit,
        development,
        label: `Unidade ${unit.id}`,
        facts: [
          { label: 'Unidade', value: unit.id },
          { label: 'Pavimento', value: `${unit.floor}º` },
          { label: 'Tipologia', value: KIND_LABEL[unit.kind] },
          { label: 'Área', value: formatArea(unit.area) },
          { label: 'Box', value: unit.box },
        ],
      };
    }
  }
  const prime = development.id === 'prime' ? getPrimeUnit(record.unitId) : undefined;
  if (prime) {
    return {
      unit: null,
      development,
      label: `Apartamento ${prime.id}`,
      facts: [
        { label: 'Unidade', value: prime.id },
        { label: 'Pavimento', value: `${prime.floor}º · ${prime.side.toLowerCase()}` },
        { label: 'Tipologia', value: '2 dormitórios · 1 suíte' },
        { label: 'Área', value: `aprox. ${formatArea(prime.area)}` },
        { label: 'Box · depósito', value: `${prime.box} · ${prime.deposit}` },
      ],
    };
  }
  const manual = record.manualUnit;
  return {
    unit: null,
    development,
    label: `Unidade ${manual?.label || record.unitId}`,
    facts: [
      { label: 'Unidade', value: manual?.label || record.unitId },
      { label: 'Descrição', value: manual?.description || 'a confirmar pela construtora' },
      { label: 'Valor informado', value: formatBRL(record.unitPrice) },
    ],
  };
}

/** Termo de reserva: o que o corretor e o cliente veem e assinam (sem o contrato completo). */
export function buildReservation(record: ContractRecord, client: Client, rep: RepProfile, company: CompanyInfo = DEFAULT_COMPANY) {
  const info = unitDescriptor(record);
  const flow = computeFlow(record.unitPrice, record.flow);
  const amount = company.reservationAmount || BRAND.reservationAmount;
  return {
    title: `Termo de reserva · ${info.development.name}`,
    info,
    flow,
    parties: partiesText(company, client),
    body:
      `Pelo presente termo, o(a) PROMISSÁRIO(A) COMPRADOR(A) manifesta interesse na aquisição da ${info.label.toLowerCase()} do empreendimento ${info.development.name} ` +
      `(${info.development.city}), conforme proposta ${record.number} no valor de ${formatBRL(flow.total, 2)} (${flowTitle(record.flow).toLowerCase()}), ` +
      `e solicita a RESERVA da unidade mediante o pagamento de sinal de ${formatBRL(amount, 2)} via Pix, em favor de ${company.pixName || BRAND.reservationPayee}.\n\n` +
      `${flow.dacao > 0 ? `A proposta inclui dação em pagamento de ${formatBRL(flow.dacao, 2)} (${(record.flow.dacao || []).map(dacaoTitle).join('; ')}), sujeita à avaliação da PROMITENTE VENDEDORA.\n\n` : ''}` +
      `A reserva é válida por 48 (quarenta e oito) horas a contar desta data e fica condicionada ao pagamento do sinal nesse prazo e à aprovação da proposta pela PROMITENTE VENDEDORA. Sem o pagamento do sinal no prazo, a reserva e a proposta perdem o efeito automaticamente. ` +
      'A PROMITENTE VENDEDORA poderá aprovar a proposta ou apresentar contraproposta. Aprovada a proposta ou aceita a contraproposta, as partes seguem diretamente para o instrumento particular de promessa de compra e venda e para o pagamento da entrada, sem necessidade de nova assinatura deste termo. ' +
      `O valor do sinal será abatido da entrada. Caso a proposta não seja aprovada e a contraproposta não seja aceita pelo(a) PROMISSÁRIO(A) COMPRADOR(A), o sinal será devolvido integralmente. Intermediação: ${blank(rep.fullName)}${rep.creci ? `, CRECI ${rep.creci}` : ''}.`,
    amount,
  };
}

export function buildContract(
  record: ContractRecord,
  client: Client,
  rep: RepProfile,
  company: CompanyInfo = DEFAULT_COMPANY,
): ContractDoc | null {
  const info = unitDescriptor(record);
  const flow = computeFlow(record.unitPrice, record.flow);
  const isAbsoluto = info.development.id === 'absoluto';
  const clauses = yesContractClauses({
    record,
    client,
    rep,
    company,
    flow,
    unit: info.unit,
    developmentName: info.development.name,
    isAbsoluto,
    developmentId: info.development.id,
    cub: tableMeta().cub,
  });
  return {
    record,
    title: `CONTRATO DE PROMESSA DE COMPRA E VENDA DE UNIDADES AUTÔNOMAS PARA ENTREGA FUTURA — “${info.development.short.toUpperCase()}”`,
    unit: info.unit,
    development: info.development,
    unitLabel: info.label,
    unitFacts: info.facts,
    flow,
    client,
    rep,
    company,
    commission: contractCommission(record),
    clauses,
  };
}
