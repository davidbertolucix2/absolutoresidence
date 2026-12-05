import {
  ADDRESS,
  BUILDER,
  DELIVERY,
  formatArea,
  formatBRL,
  getUnit,
  KIND_LABEL,
  LOFT_FLOOR,
  MATRICULAS,
  MOTO_BOX_PRICE,
  TABLE_LABEL,
  WORK_START,
  type Unit,
} from '../data/units';
import { computeFlow, flowTitle, type FlowResult } from '../data/payment';
import { BRAND, getDevelopment, type Development } from '../data/developments';
import type { Client, CompanyInfo, ContractRecord, MaritalStatus, RepProfile } from './types';
import { formatDate } from './format';
import { contractCommission } from './commission';
import { DEFAULT_COMPANY } from './seed';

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

const MARITAL: Record<MaritalStatus, string> = {
  solteiro: 'solteiro(a)',
  casado: 'casado(a)',
  uniao_estavel: 'em união estável',
  divorciado: 'divorciado(a)',
  viuvo: 'viúvo(a)',
};

const blank = (value: string | undefined, fallback = '____________') => (value && value.trim() ? value.trim() : fallback);

function extenso(n: number): string {
  // número de parcelas por extenso (1–72), para reforçar o instrumento
  const u = ['zero', 'uma', 'duas', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
  const d = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta'];
  if (n < 20) return u[n];
  const t = Math.floor(n / 10);
  const r = n % 10;
  return r === 0 ? d[t] : `${d[t]} e ${u[r]}`;
}

function paymentClause(flow: FlowResult, record: ContractRecord): string {
  const parts: string[] = [];
  parts.push(
    `O preço certo e ajustado para a aquisição é de ${formatBRL(flow.total, 2)}, composto pelo preço de tabela da unidade (${formatBRL(flow.tablePrice, 2)}, ${TABLE_LABEL})` +
      (flow.motoBox ? `, acrescido de box para motocicleta (${formatBRL(MOTO_BOX_PRICE, 2)})` : '') +
      (flow.discount > 0 ? `, deduzido desconto comercial de ${formatBRL(flow.discount, 2)}` : '') +
      `, a ser pago na modalidade “${flowTitle(record.flow)}”, da seguinte forma:`,
  );
  flow.lines.forEach((line, index) => {
    const letter = String.fromCharCode(97 + index);
    const tail = line.count > 1 && Math.abs(line.last - line.each) >= 0.005 ? `, sendo a última de ${formatBRL(line.last, 2)}` : '';
    const count =
      line.count > 1 ? `${line.count} (${extenso(line.count)}) parcelas de ${formatBRL(line.each, 2)}${tail}` : `1 (uma) parcela de ${formatBRL(line.each, 2)}`;
    parts.push(`${letter}) ${line.label}: ${count}, totalizando ${formatBRL(line.total, 2)}, com vencimento ${line.when};`);
  });
  if (record.flow.kind === 'avista') {
    parts.push('Parágrafo único. Quitado o preço, fica a PROMITENTE VENDEDORA obrigada a outorgar a escritura definitiva após a averbação da construção e a individualização da matrícula.');
  } else {
    parts.push(
      'Parágrafo primeiro. As parcelas são pagas diretamente à PROMITENTE VENDEDORA, em boletos ou Pix por ela indicados, e o saldo não poderá exceder 72 (setenta e duas) parcelas mensais, conforme tabela vigente.',
    );
    parts.push(
      'Parágrafo segundo. Todas as parcelas vincendas serão corrigidas monetariamente, desde a data deste instrumento até o efetivo pagamento, pela variação do CUB/SC (Custo Unitário Básico da Construção Civil — Sinduscon/SC), aplicada mensalmente.',
    );
    parts.push(
      'Parágrafo terceiro. O atraso no pagamento de qualquer parcela sujeitará o PROMISSÁRIO COMPRADOR a multa de 2% (dois por cento), juros de mora de 1% (um por cento) ao mês pro rata die e correção monetária, sem prejuízo das demais disposições deste contrato.',
    );
  }
  return parts.join('\n');
}

function partiesText(company: CompanyInfo, client: Client, devName: string): string {
  const buyerAddress = [client.address, client.city, client.state].filter(Boolean).join(', ');
  const spouse =
    (client.maritalStatus === 'casado' || client.maritalStatus === 'uniao_estavel') && client.spouseName.trim()
      ? `, ${client.maritalStatus === 'casado' ? 'casado(a) com' : 'em união estável com'} ${client.spouseName.trim()}`
      : `, ${MARITAL[client.maritalStatus] ?? 'estado civil ____________'}`;
  return (
    `PROMITENTE VENDEDORA: ${blank(company.legalName, BUILDER)}, inscrita no CNPJ sob nº ${blank(company.cnpj)}, com sede em ${blank(company.address)}` +
    `${company.email ? `, e-mail ${company.email}` : ''}, incorporadora e construtora do empreendimento ${devName.toUpperCase()}.\n\n` +
    `PROMISSÁRIO(A) COMPRADOR(A): ${blank(client.name)}, ${blank(client.nationality, 'brasileiro(a)')}${spouse}, ${blank(client.profession, 'profissão ____________')}, ` +
    `portador(a) do RG nº ${blank(client.rg)} e inscrito(a) no CPF sob nº ${blank(client.cpf)}, nascido(a) em ${client.birthDate ? formatDate(client.birthDate) : '___/___/____'}, ` +
    `residente em ${blank(buyerAddress)}, e-mail ${blank(client.email)}, telefone ${blank(client.whatsapp)}.`
  );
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
    parties: partiesText(company, client, info.development.name),
    body:
      `Pelo presente termo, o(a) PROMISSÁRIO(A) COMPRADOR(A) manifesta interesse na aquisição da ${info.label.toLowerCase()} do empreendimento ${info.development.name} ` +
      `(${info.development.city}), conforme proposta ${record.number} no valor de ${formatBRL(flow.total, 2)} (${flowTitle(record.flow).toLowerCase()}), ` +
      `e solicita a RESERVA da unidade mediante o pagamento de sinal de ${formatBRL(amount, 2)} via Pix, em favor de ${company.pixName || BRAND.reservationPayee}.\n\n` +
      'A reserva fica condicionada à confirmação do sinal e à aprovação da proposta pela PROMITENTE VENDEDORA, que enviará o instrumento particular de promessa de compra e venda para assinatura. ' +
      `O valor do sinal será abatido da entrada; não aprovada a proposta, será devolvido integralmente. Intermediação: ${blank(rep.fullName)}${rep.creci ? `, CRECI ${rep.creci}` : ''}.`,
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
  const unit = info.unit;
  const flow = computeFlow(record.unitPrice, record.flow);
  const isLoft = unit?.floor === LOFT_FLOOR;
  const devName = info.development.name;
  const objectText = unit
    ? `Pelo presente instrumento, a PROMITENTE VENDEDORA promete vender ao PROMISSÁRIO COMPRADOR, e este promete comprar, a unidade autônoma nº ${unit.id}, ` +
      `localizada no ${unit.floor}º pavimento, tipologia ${KIND_LABEL[unit.kind]}${isLoft ? ' (com mezanino)' : ''}, com área privativa aproximada de ${formatArea(unit.area)}, ` +
      `${unit.bedrooms} ${unit.bedrooms > 1 ? 'dormitórios' : 'dormitório'}, vinculada ao box de garagem ${unit.box}`
    : `Pelo presente instrumento, a PROMITENTE VENDEDORA promete vender ao PROMISSÁRIO COMPRADOR, e este promete comprar, a unidade autônoma nº ${record.manualUnit?.label || record.unitId} ` +
      `do empreendimento ${devName}${record.manualUnit?.description ? ` (${record.manualUnit.description})` : ''}, com as características constantes do memorial descritivo`;

  const clauses = [
    {
      heading: '1. Das partes',
      body: partiesText(company, client, devName),
    },
    {
      heading: '2. Do empreendimento',
      body:
        info.development.id === 'absoluto'
          ? `O ABSOLUTO RESIDENCE, edifício residencial em estilo neoclássico, está sendo erguido na ${ADDRESS}, sobre o terreno objeto das ${MATRICULAS}, ` +
            'sob o regime da incorporação imobiliária (Lei nº 4.591/1964). Os projetos encontram-se em aprovação junto aos órgãos competentes.'
          : `O empreendimento ${devName.toUpperCase()}, da ${BUILDER}, localizado em ${info.development.city}, é comercializado sob o regime da incorporação imobiliária (Lei nº 4.591/1964). ` +
            'Endereço, matrículas e registro da incorporação serão indicados pela PROMITENTE VENDEDORA no instrumento definitivo.',
    },
    {
      heading: '3. Do objeto',
      body:
        objectText +
        `${flow.motoBox ? ', e um box para motocicleta de aproximadamente 2 m², a ser indicado pela PROMITENTE VENDEDORA' : ''}, com a correspondente fração ideal de terreno e das áreas comuns.\n\n` +
        'Parágrafo único. As áreas e frações ideais poderão sofrer pequena variação em virtude do desmembramento e da individualização das matrículas, o que o PROMISSÁRIO COMPRADOR declara conhecer e aceitar, nos limites legais.',
    },
    { heading: '4. Do preço e da forma de pagamento', body: paymentClause(flow, record) },
    {
      heading: '5. Do prazo de obra e da entrega',
      body: info.development.id !== 'absoluto'
        ? 'Os prazos de início de obra e de entrega serão os informados pela PROMITENTE VENDEDORA no memorial do empreendimento, admitida a tolerância de 180 (cento e oitenta) dias corridos, nos termos do art. 43-A da Lei nº 4.591/1964.'
        : `O início das obras está previsto para ${WORK_START}, e a entrega da unidade está prevista para ${DELIVERY}, admitida a tolerância de 180 (cento e oitenta) dias corridos, ` +
        'nos termos do art. 43-A da Lei nº 4.591/1964. A posse será transmitida mediante a expedição do habite-se e a quitação das parcelas vencidas até a data da entrega.',
    },
    {
      heading: '6. Do padrão construtivo',
      body:
        'A unidade será entregue conforme o Memorial Descritivo do empreendimento, parte integrante deste contrato. Imagens, maquetes e plantas humanizadas são ilustrativas: mobiliário, decoração e paisagismo não fazem parte da entrega, salvo quando constarem do memorial.',
    },
    {
      heading: '7. Das áreas de lazer',
      body: info.development.id !== 'absoluto'
        ? 'O condomínio contará com as áreas comuns descritas no memorial descritivo e no material de vendas do empreendimento.'
        : 'O condomínio contará com as áreas comuns descritas no memorial e no material de vendas, entre elas: piscina adulto com raia integrada, piscina infantil, prainha, bar molhado, bangalôs, deck solarium, academia, salão de festas, gourmet externo, pizza wine bar, fireplace, coworking, smart market, brinquedoteca, lavanderia e pet place.',
    },
    {
      heading: '8. Da cessão',
      body: 'A cessão dos direitos deste contrato a terceiros depende de anuência prévia e por escrito da PROMITENTE VENDEDORA e da quitação das parcelas vencidas.',
    },
    {
      heading: '9. Do desfazimento',
      body:
        'Na hipótese de desfazimento por iniciativa ou inadimplemento do PROMISSÁRIO COMPRADOR, aplicam-se as regras da Lei nº 13.786/2018 (art. 67-A da Lei nº 4.591/1964), inclusive quanto à retenção da comissão de corretagem e da pena convencional ali previstas.',
    },
    {
      heading: '10. Da intermediação',
      body:
        `A venda foi intermediada por ${blank(rep.fullName)}${rep.creci ? `, CRECI ${rep.creci}` : ''}, corretor(a) credenciado(a) ao programa comercial da ${BUILDER}. ` +
        `A remuneração da intermediação é de responsabilidade da PROMITENTE VENDEDORA, correspondendo a ${formatBRL(contractCommission(record), 2)} (8% do valor de venda), conforme política comercial vigente.`,
    },
    {
      heading: '11. Da proteção de dados',
      body: 'As partes tratarão os dados pessoais aqui informados exclusivamente para a execução deste contrato e das obrigações legais correlatas, nos termos da Lei nº 13.709/2018 (LGPD).',
    },
    {
      heading: '12. Do foro',
      body: 'As partes elegem o foro da Comarca de Porto Belo/SC para dirimir quaisquer questões oriundas deste instrumento, com renúncia a qualquer outro, por mais privilegiado que seja.',
    },
  ];

  return {
    record,
    title: `Instrumento particular de promessa de compra e venda — ${devName} · ${info.label}`,
    unit,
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

