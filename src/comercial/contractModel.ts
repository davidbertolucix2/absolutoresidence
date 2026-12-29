// Modelo oficial de contrato da YES Construtora ("Contrato de promessa de compra e venda de unidades
// autônomas para entrega futura — ABSOLUTO"), preenchido com a proposta do CRM.
// O texto das cláusulas segue o modelo enviado pela construtora; as marcações "EXCLUIR ISSO" do modelo
// (observação do pavimento e legenda das vagas G1/G2/G3) foram retiradas.
import { dacaoTitle, DACAO_LABEL, dacaoValue, type FlowLine, type FlowResult } from '../data/payment';
import { DELIVERY, formatBRL, LOFT_FLOOR, MOTO_BOX_PRICE, type Unit } from '../data/units';
import { getPrimeUnit, PRIME_AREA, PRIME_DELIVERY } from '../data/prime';
import type { Client, CompanyInfo, ContractRecord, MaritalStatus, RepProfile } from './types';

export type Clause = { heading: string; body: string };

// ------------------------------------------------------------------ números por extenso
const UNI = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
const DEZ = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const CEN = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];

function ate999(n: number, fem = false): string {
  if (n === 0) return '';
  if (n === 100) return 'cem';
  const c = Math.floor(n / 100);
  const r = n % 100;
  const parts: string[] = [];
  if (c) parts.push(CEN[c]);
  if (r) {
    if (r < 20) parts.push(fem && r === 1 ? 'uma' : fem && r === 2 ? 'duas' : UNI[r]);
    else {
      const d = Math.floor(r / 10);
      const u = r % 10;
      parts.push(u ? `${DEZ[d]} e ${fem && u === 1 ? 'uma' : fem && u === 2 ? 'duas' : UNI[u]}` : DEZ[d]);
    }
  }
  return parts.join(' e ');
}

export function inteiroExtenso(n: number, fem = false): string {
  n = Math.floor(Math.abs(n));
  if (n === 0) return 'zero';
  const grupos: [number, string, string][] = [
    [1_000_000_000, 'bilhão', 'bilhões'],
    [1_000_000, 'milhão', 'milhões'],
    [1000, 'mil', 'mil'],
  ];
  const parts: string[] = [];
  let resto = n;
  for (const [valor, sing, plur] of grupos) {
    const q = Math.floor(resto / valor);
    if (q) {
      parts.push(valor === 1000 && q === 1 ? 'mil' : `${ate999(q, fem && valor === 1000)} ${q === 1 ? sing : plur}`);
      resto %= valor;
    }
  }
  if (resto) parts.push(ate999(resto, fem));
  // "e" antes do último grupo quando ele é < 100 ou centena redonda
  if (parts.length > 1 && (resto < 100 || resto % 100 === 0) && resto) {
    const last = parts.pop()!;
    return `${parts.join(', ')} e ${last}`;
  }
  return parts.join(', ');
}

/** "R$ 474.000,00 (quatrocentos e setenta e quatro mil reais)". */
export function reaisExtenso(value: number): string {
  const cents = Math.round(value * 100);
  const reais = Math.floor(cents / 100);
  const cent = cents % 100;
  const milhaoRedondo = reais >= 1_000_000 && reais % 1_000_000 === 0;
  const r = reais ? `${inteiroExtenso(reais)}${milhaoRedondo ? ' de' : ''} ${reais === 1 ? 'real' : 'reais'}` : '';
  const c = cent ? `${inteiroExtenso(cent)} ${cent === 1 ? 'centavo' : 'centavos'}` : '';
  return [r, c].filter(Boolean).join(' e ') || 'zero reais';
}

const money = (value: number) => `${formatBRL(value, 2)} (${reaisExtenso(value)})`;
const qtd = (n: number) => `${String(n).padStart(2, '0')} (${inteiroExtenso(n, true)})`;
const fmtDate = (d: Date) => d.toLocaleDateString('pt-BR');
const addMonths = (d: Date, n: number) => {
  const x = new Date(d.getFullYear(), d.getMonth() + n, d.getDate());
  return x;
};
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

const MARITAL: Record<MaritalStatus, string> = {
  solteiro: 'solteiro(a)',
  casado: 'casado(a)',
  uniao_estavel: 'em união estável',
  divorciado: 'divorciado(a)',
  viuvo: 'viúvo(a)',
};
const blank = (value: string | undefined, fallback = '____________') => (value && value.trim() ? value.trim() : fallback);

// Área real privativa dos lofts de meio (45,38 m² ou 42,62 m² conforme o modelo). Preencher quando a
// construtora confirmar qual unidade tem qual área.
export const LOFT_MID_AREA: Record<string, number | null> = { '1102': 45.38, '1103': 45.38, '1104': 45.38, '1105': 45.38 }; // confirmado pela YES em 17/12/2026

// ------------------------------------------------------------------ partes
export function vendedoraText(company: CompanyInfo): string {
  return (
    `${blank(company.legalName)}, inscrita no CNPJ sob o nº ${blank(company.cnpj)}, estabelecida na ${blank(company.address)}` +
    `${company.representative ? `, ${company.representative}` : ''}.`
  );
}

export function compradorText(client: Client): string {
  const addr = [client.address, client.city, client.state].filter(Boolean).join(', ');
  const spouse =
    (client.maritalStatus === 'casado' || client.maritalStatus === 'uniao_estavel') && client.spouseName.trim()
      ? `${client.maritalStatus === 'casado' ? 'casado(a) com' : 'em união estável com'} ${client.spouseName.trim()}`
      : MARITAL[client.maritalStatus] ?? 'estado civil ____________';
  return (
    `${blank(client.name).toUpperCase()}, ${blank(client.nationality, 'brasileiro(a)')}, ${spouse}, ${blank(client.profession, 'profissão ____________')}, ` +
    `inscrito(a) no CPF sob o nº ${blank(client.cpf, '000.000.000-00')}, portador(a) da carteira de identidade de nº ${blank(client.rg)}, ` +
    `residente e domiciliado(a) em ${blank(addr)}, e-mail ${blank(client.email)}, telefone ${blank(client.whatsapp)}, ao final firmado(a).`
  );
}

// ------------------------------------------------------------------ unidade
function unidadeText(unit: Unit | null, record: ContractRecord): string {
  if (!unit) {
    const m = record.manualUnit;
    return `a) A unidade de nº ${blank(m?.label || record.unitId)}${m?.description ? ` (${m.description})` : ''}, com as características constantes do memorial descritivo do empreendimento.`;
  }
  const meio = `o ${unit.position - 1}º do meio`;
  const lado = unit.position === 1 ? 'de frente' : 'de fundos';
  const ref = 'a contar da frente para os fundos de quem olhar para a edificação da referida avenida';
  if (unit.floor === LOFT_FLOOR) {
    if (unit.position === 1 || unit.position === 6) {
      return `a) A unidade, sendo 01 LOFT de nº ${unit.id} – localizado no ${unit.floor}º pavimento, ${lado}, ${ref}, possuindo internamente: living integrado – sala, cozinha e churrasqueira, 01 dormitório e banheiro social. Superior com hall e 01 suíte, área real privativa de 68,35m².`;
    }
    const area = LOFT_MID_AREA[unit.id];
    const areaTxt = area ? `${area.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}m²` : '____m² (45,38m² ou 42,62m², a confirmar pela PROMITENTE VENDEDORA)';
    return `a) A unidade, sendo 01 LOFT de nº ${unit.id} – localizado no ${unit.floor}º pavimento, ${meio}, ${ref}, possuindo internamente: living integrado – sala, cozinha e churrasqueira e banheiro social. Superior com 01 dormitório, área real privativa de ${areaTxt}.`;
  }
  if (unit.kind === 'apto') {
    return `a) A unidade, sendo 01 APARTAMENTO de nº ${unit.id} – localizado no ${unit.floor}º pavimento, ${lado}, ${ref}, possuindo internamente: living integrado – sala e cozinha, 02 dormitórios, sacada com churrasqueira, banheiro social, área real privativa de 52m².`;
  }
  return `a) A unidade, sendo 01 STUDIO de nº ${unit.id} – localizado no ${unit.floor}º pavimento, ${meio}, ${ref}, possuindo internamente: living integrado – sala, cozinha e churrasqueira, 01 dormitório, banheiro social, área real privativa de 31,5m².`;
}

function boxText(unit: Unit | null, moto: boolean): string {
  const raw = unit?.box && unit.box !== '—' && unit.box !== 'a definir' ? unit.box : '';
  let quem: string;
  const m = raw.match(/^(\d+)-(G\d)$/i);
  if (m) quem = `O box de estacionamento de nº ${m[1]} do ${m[2].toUpperCase()}`;
  else if (/duplo/i.test(raw)) quem = `O box de estacionamento duplo de nº ${raw.replace(/\s*duplo/i, '')}`;
  else if (/ e /.test(raw)) quem = `Os boxes de estacionamento de nº ${raw}`;
  else quem = `O box de estacionamento de nº ${raw || '____'}`;
  return (
    `b) ${quem} – coberto, medindo no mínimo 2,40m de largura por 4,50m de comprimento. O(A, S) PROMITENTE(S) COMPRADOR(A, ES, AS) declara(m) estar(em) ciente(s), compreendendo e concordando com o tamanho do box de estacionamento objeto deste contrato no qual está(ão) adquirindo (sujeito a alterações de tamanho), também fazendo parte integrante deste contrato o mapa da situação e localização do box que deverá conter rubrica do(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS). Compatível com 01 (um) veículo de passeio de médio porte.` +
    (moto ? `\n\nc) 01 (um) box para motocicleta, com área aproximada de 2m², pelo valor de ${money(MOTO_BOX_PRICE)}, já incluído no preço do item 05.` : '')
  );
}

// ------------------------------------------------------------------ preço
function cubTxt(value: number, cub: number | null) {
  return cub ? `${(value / cub).toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} CUB/SC (Sinduscon/SC)` : '____ CUB/SC (Sinduscon/SC)';
}

function bloco(title: string, line: FlowLine, cub: number | null, vencimento: string, extra = ''): string {
  const last = line.count > 1 && Math.abs(line.last - line.each) >= 0.005 ? `, sendo a última de ${money(line.last)}` : '';
  return (
    `${title}\n${money(line.total)} - ${cubTxt(line.total, cub)}.\n` +
    `Número de parcelas: ${qtd(line.count)} parcela(s) com valor nominal nesta data de ${money(line.each)} - ${cubTxt(line.each, cub)}${last}${extra}.\n` +
    vencimento
  );
}

function precoText(flow: FlowResult, record: ContractRecord, company: CompanyInfo, cub: number | null, date: Date): string {
  const parts: string[] = [`Valor total, real e jurídico deste contrato nesta data: ${money(flow.total)}.`];
  if (flow.discount > 0 || flow.motoBox || flow.dacao > 0) {
    parts.push(
      `Composição: preço de tabela da unidade ${formatBRL(flow.tablePrice, 2)}${flow.motoBox ? ` + box para motocicleta ${formatBRL(MOTO_BOX_PRICE, 2)}` : ''}${flow.discount > 0 ? `; valor negociado ${formatBRL(flow.total, 2)}` : ''}${flow.dacao > 0 ? `, sendo ${formatBRL(flow.money, 2)} em moeda corrente e ${formatBRL(flow.dacao, 2)} em dação em pagamento` : ''}.`,
    );
  }
  const banco = `, a ser pago através de TED no ${company.bank || 'banco indicado pela PROMITENTE VENDEDORA'}, ficando a quitação vinculada a efetivação da transferência`;
  let mesesEntrada = 0;
  for (const line of flow.lines) {
    if (line.key === 'avista') {
      parts.push(bloco('PARCELA ÚNICA', line, cub, `Data do vencimento da parcela: ${fmtDate(date)}`, banco));
    } else if (line.key === 'entrada') {
      mesesEntrada = line.count;
      const sinal = record.reservation?.signedAt ? ` O sinal de reserva de ${money(1000)}, pago via Pix, integra o ATO.` : '';
      const venc = line.count > 1 ? `Data do vencimento da primeira parcela: ${fmtDate(date)}; as demais, nos mesmos dias dos meses subsequentes.` : `Data do vencimento da parcela: ${fmtDate(date)}`;
      parts.push(bloco('ATO', line, cub, venc + sinal, banco));
    } else if (line.key === 'mensais') {
      const first = addMonths(date, Math.max(1, mesesEntrada));
      parts.push(
        bloco('PARCELAS MENSAIS', line, cub, `Data do vencimento da primeira parcela: ${fmtDate(first)}.\nAs demais parcelas terão vencimento nos mesmos dias do calendário civil dos meses imediatamente subseqüentes.`),
      );
    } else if (line.key === 'dacao') {
      const bens = (record.flow.dacao || [])
        .map((d, i) => `${String.fromCharCode(97 + i)}) ${DACAO_LABEL[d.type]}: ${dacaoTitle(d)}, recebido(a) pelo valor de ${money(dacaoValue(d))}`)
        .join(';\n');
      parts.push(
        `DAÇÃO EM PAGAMENTO\n${money(line.total)} - ${cubTxt(line.total, cub)}.\nO(A,S) PROMITENTE(S) COMPRADOR(A, ES, AS) entrega(m) à PROMITENTE VENDEDORA, como parte do pagamento do preço, o(s) seguinte(s) bem(ns), livre(s) e desembaraçado(s) de quaisquer ônus, dívidas, multas, tributos ou restrições:\n${bens}.\nA transferência da propriedade e a entrega da posse do(s) bem(ns) ocorrerão na assinatura deste instrumento, ficando o(a,s) PROMITENTE(S) COMPRADOR(A, ES, AS) responsável(is) pelos débitos anteriores à entrega e pela evicção. Constatado ônus, vício ou divergência que reduza o valor do bem, a diferença deverá ser paga em moeda corrente em até 30 (trinta) dias da comunicação.`,
      );
    } else if (line.key === 'reforcos') {
      const every = record.flow.balloonEvery || 12;
      parts.push(
        bloco(
          'PARCELA DE REFORÇO',
          line,
          cub,
          `Data do vencimento da primeira parcela: ${fmtDate(addMonths(date, every))}; as demais, a cada ${String(every).padStart(2, '0')} (${inteiroExtenso(every)}) meses.`,
        ),
      );
    } else if (line.key === 'chaves') {
      parts.push(
        bloco(
          'PARCELA CHAVES',
          line,
          cub,
          `Data do vencimento da parcela: Até ${DELIVERY}, ou antes, desta data, caso informado(s) o(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) acerca da individualização das unidades. Fica facultado ao(s) PROMITENTE(S) COMPRADOR(A, ES, AS) pagar(em) referida parcela através de financiamento bancário, a ser obtido por sua conta e risco, desde que contrate(m) o financiamento até a data de vencimento da parcela, qual seja, 30 (trinta) dias da informação da individualização.`,
        ),
      );
    }
  }
  const total = flow.total;
  parts.push(
    `a) As parcelas mencionadas neste item serão representadas por notas promissórias emitidas nesta data e vinculadas ao cumprimento do presente contrato, que serão pagas através do boleto bancário ou depósito em conta.\nInformações bancárias: ${company.bank}, ficando a quitação vinculada a efetivação da transferência.\nEm tempo, reserva-se à empresa o direito de alterar a modalidade de cobrança, sem aviso prévio.`,
    'b) O preço, certo e ajustado, da compra e venda objeto da presente promessa é o indicado acima neste campo, e será pago pelo(a,s) PROMITENTE(S) COMPRADOR(A, ES, AS) à PROMITENTE VENDEDORA, nas condições também ali indicadas, observadas igualmente as disposições que seguem.',
    'c) Para a manutenção do equilíbrio econômico-financeiro do presente negócio, o preço e o saldo devedor deverá ser reajustado mensal e cumulativamente a partir do dia primeiro do mês de assinatura deste instrumento, conforme o CUB/SC (Sinduscon/SC), salvo variação a menor (deflação do índice). Quando ocorrer a variação a menor do CUB, fica estipulado que o valor das parcelas vincendas corresponderá ao valor da última parcela paga, até que o índice ora pactuado seja influenciado pela inflação, corrigindo-se então as parcelas vincendas, a partir da verificação de variação maior (inflação do índice).',
    'd) Ditas parcelas, nos respectivos vencimentos, acrescidas da correção monetária e dos encargos contratuais que sejam devidos, deverão ser pagas pelo PROMITENTE(S) COMPRADOR(A, ES, AS) à PROMITENTE VENDEDORA, conforme descrito acima.',
    'e) Fica certo e aceito que o não recebimento pelo(a,s) PROMITENTE(S) COMPRADOR(A, ES, AS) do documento de cobrança bancária (boleto bancário) não poderá ser invocado como justa causa para o não pagamento de qualquer das parcelas do preço em seu respectivo vencimento.\nEm tempo, o documento de cobrança (boleto bancário) poderá ser enviado por email ou WhatsApp e o pagamento podendo ser diretamente via PIX conforme as informações citadas acima.',
    'f) Não cabe à PROMITENTE VENDEDORA realizar a cobrança das parcelas vincendas, sendo o pagamento pontual, uma obrigação exclusiva do(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS), de modo que, ao não fazê-lo, incorrerá automaticamente em mora, nos termos da cláusula 12.',
    'g) O pagamento de qualquer das parcelas do preço não gerará, em hipótese alguma, a presunção de que tenham sido pagas aquelas com vencimento anterior. Por igual, o pagamento de qualquer parcela não implicará, salvo manifestação expressa da PROMITENTE VENDEDORA, renúncia à atualização monetária, aos juros e/ou à multa que lhe couberem.',
    'h) Sempre que houver qualquer pagamento relacionado à presente promessa de compra e venda pelo(a,s) PROMITENTE(S) COMPRADOR(A, ES, AS) através de cheque, pix e/ou depósito em conta, a dívida somente se considerará quitada após a compensação exitosa do referido cheque que deverá ser nominal, pagável nesta praça e de emissão do(s) PROMITENTE(S) COMPRADOR(A, ES, AS). Havendo dificuldade na compensação do cheque, as conseqüências serão de integral e exclusiva responsabilidade do(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) considerando-se como atraso o período ocorrido entre o vencimento da prestação e a data em que o cheque entregue for efetivamente compensado, sujeitando-o(a, s) ao pagamento dos encargos moratórios previstos neste instrumento.',
    `i) Em relação às parcelas vincendas do preço, observar-se-á o seguinte, quanto à correção monetária do valor das mesmas e à incidência de juros compensatórios desde esta data e até a data do efetivo pagamento, quando este ocorrer anteriormente e posteriormente à expedição da carta de habite-se, as parcelas do preço serão corrigidas monetariamente, mensalmente, de acordo com a variação do Índice Nacional de Custo da Construção – Disponibilidade Interna (CUB/SC), calculado pela Fundação Getúlio Vargas, sendo o valor deste contrato de ${money(total)} – ${cubTxt(total, cub)}.`,
    'j) Na hipótese de extinção de qualquer dos índices de correção monetária eleitos nos termos deste item letra H, as respectivas parcelas passarão a ser corrigidas de acordo com a variação dos índices oficiais que vieram a substituí-los e, não tendo sido atribuído qualquer índice em substituição, conforme abaixo indicado: IGPM, IPCA, poupança.',
    'k) Ocorrendo as hipóteses previstas no “caput” desta cláusula, também em relação aos substitutivos acima eleitos, fica desde já acordada a aplicação de índice que melhor reflita a variação do custo da construção e/ou a desvalorização da moeda corrente, desde que o mesmo seja calculado por instituição de reconhecida idoneidade.',
    'l) A comunicação da substituição de índices deverá ser feita pela PROMITENTE VENDEDORA ao(s) PROMITENTE(S) COMPRADOR(A, ES, AS) por escrito, e terá efeito meramente ratificatório, razão pela qual a substituição se operará a partir do fato que lhe deu origem e não da comunicação.',
    'm) Desde que esteja(m) adimplente(s) em relação às obrigações decorrentes do presente instrumento, pecuniárias ou não, o(a,s) PROMITENTE(S) COMPRADOR(A, ES, AS) poderá(ão) antecipar o pagamento das parcelas vincendas do preço, devendo fazê-lo, sempre, até o dia 05 (cinco) do respectivo mês, hipótese em que a correção monetária e os demais encargos serão calculados, relativamente ao valor a ser antecipado.',
    'n) Independentemente da opção por parcelas de reforço, o(a,s) PROMITENTE(S) COMPRADOR(A, ES, AS) poderá(ão), a qualquer tempo, efetuar pagamentos extraordinários para abatimento do saldo devedor, diretamente com a PROMITENTE VENDEDORA, aplicando-se a correção monetária até a data do pagamento.',
    'o) Após a quitação do saldo será efetuada a revisão dos valores pagos, sendo emitido pela PROMITENTE VENDEDORA o recibo geral de quitação. O referido recibo será fornecido no prazo máximo de 10 (dez) dias úteis da data de solicitação da(o, s) PROMITENTE(S) COMPRADOR(A, ES, AS), depois da quitação do preço.',
  );
  return parts.join('\n\n');
}

// ------------------------------------------------------------------ contrato completo
export function yesContractClauses(args: {
  record: ContractRecord;
  client: Client;
  rep: RepProfile;
  company: CompanyInfo;
  flow: FlowResult;
  unit: Unit | null;
  developmentName: string;
  isAbsoluto: boolean;
  developmentId?: string;
  cub: number | null;
  date?: Date;
}): Clause[] {
  const { record, client, rep, company, flow, unit, developmentName, isAbsoluto } = args;
  const isPrime = args.developmentId === 'prime';
  // o CUB guardado no sistema é o CUB/SC do Absoluto; o Prime corrige pelo CUB R16-A do RS (preenchido pela gestão no contrato)
  const cub = isPrime ? null : args.cub;
  const date = args.date ?? new Date();
  const empreendimento = isPrime
    ? 'Será edificado na Avenida Independência, nº 1435, bairro E, Campo Bom/RS, CEP 93700-000, no imóvel devidamente descrito na matrícula geral sob o nº 29.593 do Registro de Imóveis de Campo Bom/RS.\nDescrição sucinta do empreendimento: O condomínio PRIME RESIDENCE terá fins exclusivamente residenciais e constituir-se-á de 01 (uma) torre única com 05 (cinco) pavimentos de 02 (dois) apartamentos cada, totalizando 10 (dez) apartamentos de 02 (dois) dormitórios, sendo 01 (uma) suíte, cada um com depósito e box de estacionamento coberto. Área de lazer composta por espaço gourmet, fitness center, kids place, solarium, green área e bicicletário.\na) A PROMITENTE VENDEDORA está implantando, sobre o terreno descrito e caracterizado acima, o empreendimento ali também descrito, no qual faz(em) parte a(s) unidade(s) objeto(s) da presente promessa de compra e venda, indicados no item 04.'
    : isAbsoluto
    ? 'Será edificado sob o LOTE nº 04 da rua Sebastião Gonçalves Filho, 728 com área superficial de 375m² devidamente descrito na matrícula sob o nº 13.892 do Registro de Imóveis da Comarca de Porto Belo/SC e o LOTE nº 16 da avenida Francisco Severiano dos Santos, 717 com área superficial de 375m² devidamente descrito na matrícula sob o nº 13.904 do Registro de Imóveis da Comarca de Porto Belo/SC.\nTotal da metragem superficial de 750m², com frentes para as ruas mencionadas acima, sem benfeitorias.\nRegistro da Incorporação Imobiliária: deverá ser feita em até 180 (cento e oitenta) dias após a aprovação total dos projetos nos órgãos competentes, sendo que o projeto arquitetônico já se encontra aprovado, tramitando no processo sob o nº 6959/2025 no Município de Porto Belo/SC e também tramitando junto ao Corpo de Bombeiros responsável.\nDescrição sucinta de empreendimento: O condomínio ABSOLUTO, terá fins, exclusivamente residenciais e comerciais e constituir-se-à de 01 (uma) torre residencial, constituída de pavimento térreo com hall de entrada, loja e box de estacionamento com rampa de acesso e vaga PCD – G1, G2 e G3.\nÁrea/embasamento que será feito a área de lazer do empreendimento, composta pela seguinte infraestrutura: salão de festas, academia, brinquedoteca, bangalôs, piscina com raia integrada, piscina infantil e adulto, prainha, deck solarium, gourmet externo, coworking, smart market, bar molhado, estar pergolado, estar com poltronas, estar com mesas externas, estar float, lavanderia, pet place, pizza wine bar, fireplace. Dez andares tipo composto de 01 apartamento de frente com 02 dormitórios, 04 studios de meio e 01 apartamento de fundos com 02 dormitórios. Um andar de loft.\na) A PROMITENTE VENDEDORA está implantando, sobre o terreno descrito e caracterizado acima, o empreendimento ali também descrito, no qual faz(em) parte a(s) unidade(s) objeto(s) da presente promessa de compra e venda, indicados no item 04.'
    : `O empreendimento ${developmentName.toUpperCase()} será edificado no terreno descrito no memorial de incorporação, com matrícula, endereço e registro da incorporação a serem indicados pela PROMITENTE VENDEDORA.\na) A PROMITENTE VENDEDORA está implantando, sobre o terreno, o empreendimento no qual faz(em) parte a(s) unidade(s) objeto(s) da presente promessa de compra e venda, indicados no item 04.`;

  const alteracoes =
    'O(A, S) PROMITENTE(S) COMPRADOR(A, ES, AS) está(ão) ciente que a PROMITENTE VENDEDORA poderá alterar o projeto do empreendimento, manifestando, neste ato, em caráter irrevogável e irretratável, como condição do presente negócio, concordância a que sejam procedidas ditas alterações, desde que as mesmas não impliquem na redução da área privativa das unidades objeto deste contrato fora dos limites aqui autorizados – aproximadamente 5% (cinco por cento), podendo representar alteração; e não impliquem em alteração do conceito do empreendimento. Eventuais alterações implicarão na re-ratificação da incorporação imobiliária, o que será feito pela PROMITENTE VENDEDORA independentemente de qualquer consulta ao(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) e sem que lhe(s) caiba(m) o direito de pleitear qualquer indenização ou, de qualquer modo, rever o presente contrato ou seus termos e condições.\nCaso se efetive a alteração do projeto e do memorial de incorporação na forma prevista acima, desde logo, o(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS), também em caráter irrevogável e irretratável, como condição do presente negócio, autoriza(m) o Senhor Oficial do Registro de Imóveis competente a registrar a alteração do memorial de incorporação e documentos o mesmo afeto, que venha a ser requerida pela PROMITENTE VENDEDORA.';

  const corretor = `o) As partes declaram que a presente negociação foi intermediada pelo(a) corretor(a) de imóveis ${blank(rep.fullName)}${rep.creci ? `, CRECI ${rep.creci}` : ', CRECI ________'}.`;

  const clauses: Clause[] = [
    { heading: '1. PROMITENTE VENDEDORA', body: vendedoraText(company) },
    {
      heading: '2. PROMITENTE(S) COMPRADOR(A, ES, AS)',
      body:
        `${compradorText(client)}\n\nTodos os termos acima definidos, quando usados de forma singular, no âmbito deste contrato e seus anexos significarão as forma plural e vice-versa. Outrossim, independente da qualificação de gênero das partes, tratar-se-à sempre como A PROMITENTE VENDEDORA e A PROMITENTE COMPRADORA.\nPelo presente instrumento particular, as partes ajustam este INSTRUMENTO PARTICULAR DE CONTRATO DE PROMESSA DE COMPRA E VENDA E OUTRAS AVENÇAS, com observância das normas dispostas nos artigos 481 e seguintes, do Código Civil, e Lei Federal n° 4.591/64, regido pelas Cláusulas e condições seguintes:`,
    },
    { heading: '3. EMPREENDIMENTO', body: empreendimento },
    { heading: '4. UNIDADE(S) OBJETO(S) DA PROMESSA DE COMPRA E VENDA', body: isPrime ? `${primeUnidadeText(record)}\n\n${alteracoes}` : `${unidadeText(unit, record)}\n\n${boxText(unit, flow.motoBox > 0)}\n\n${alteracoes}` },
    { heading: '5. PREÇO E CONDIÇÕES DE PAGAMENTO', body: `${precoText(flow, record, company, cub, date)}\n\n${corretor}` },
    {
      heading: '6. PRAZO DE INÍCIO E CONCLUSÃO DAS OBRAS',
      body: isPrime
        ? `As obras encontram-se em andamento, ficando a conclusão física das unidades prevista para ${PRIME_DELIVERY}.`
        : isAbsoluto
        ? 'O início das obras está previsto para o mês de novembro de 2026, ficando condicionado à liberação do alvará de construção – após a liberação a PROMITENTE VENDEDORA tem até 30 (trinta) dias para iniciar as obras, ficando a conclusão física das unidades prevista para dezembro de 2029.'
        : 'O início das obras e a conclusão física das unidades seguirão o cronograma informado pela PROMITENTE VENDEDORA no memorial do empreendimento, condicionados à liberação do alvará de construção.',
    },
    ...CLAUSULAS_FIXAS(isAbsoluto),
    {
      heading: '25. DO FORO',
      body: `As partes elegem o Foro de Porto Belo/SC para dirimir quaisquer dúvidas oriundas deste contrato.\nE, por estarem justos e contratados assinam o presente instrumento em 02 (duas) vias de igual teor e reconhecida em cartório e forma juntamente com as testemunhas abaixo.\n\nPorto Belo/SC, ${date.getDate()} de ${MESES[date.getMonth()]} de ${date.getFullYear()}.`,
    },
    {
      heading: 'ANEXO I – LOCALIZAÇÃO DO BOX DE ESTACIONAMENTO',
      body: `Box: ${isPrime ? getPrimeUnit(record.unitId)?.box || '____' : unit?.box && unit.box !== '—' ? unit.box : '____'}. O mapa de situação e localização do box, rubricado pelas partes, integra este contrato.`,
    },
  ];
  return isPrime ? clauses.map((c) => ({ heading: c.heading, body: localizePrime(c.body) })) : clauses;
}

/** Prime (Campo Bom/RS): cidade, foro, índice de correção e prazo de entrega do empreendimento. */
function localizePrime(text: string): string {
  return text
    .replace(/CUB\/SC \(Sinduscon\/SC\)/g, 'CUB R16-A (Sinduscon/RS)')
    .replace(/CUB\/SC/g, 'CUB R16-A/RS')
    .replace(/Porto Belo\/SC/g, 'Campo Bom/RS')
    .replace(new RegExp(DELIVERY, 'g'), PRIME_DELIVERY);
}

function primeUnidadeText(record: ContractRecord): string {
  const u = getPrimeUnit(record.unitId);
  if (!u) return `a) A unidade de nº ${blank(record.manualUnit?.label || record.unitId)}, com as características constantes do memorial descritivo do empreendimento.`;
  const area = `${PRIME_AREA.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}m²`;
  return (
    `a) A unidade, sendo 01 APARTAMENTO de nº ${u.id} – localizado no ${u.floor}º pavimento, ${u.side === 'Frente' ? 'de frente' : 'de fundos'}, possuindo internamente: living integrado – sala e cozinha, 02 dormitórios, sendo 01 suíte, banheiro social, área privativa aproximada de ${area}, com o DEPÓSITO de nº ${u.deposit}. Todas as frações podem sofrer variação mínima de tamanho em virtude do desmembramento.\n\n` +
    `b) O box de estacionamento de nº ${u.box} – coberto, compatível com 01 (um) veículo de passeio de médio porte. O(A, S) PROMITENTE(S) COMPRADOR(A, ES, AS) declara(m) estar(em) ciente(s) e de acordo com o tamanho e a localização do box (sujeito a alterações de tamanho), fazendo parte integrante deste contrato o mapa de situação e localização do box, rubricado pelas partes.`
  );
}

// Cláusulas 7 a 24 do modelo (texto fixo).
const CLAUSULAS_FIXAS = (isAbsoluto: boolean): Clause[] => [
  {
    heading: '7. EM TEMPO',
    body: 'As partes ajustam que:\nO(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) declara(m) ter ciência de que a eficácia deste instrumento estará sujeita à: aprovação, pela PROMITENTE VENDEDORA, no prazo de até 30 (trinta) dias contados desta data, do cadastro do(s) PROMITENTE(S) COMPRADOR(A,ES, AS) junto aos órgãos de proteção ao crédito, e da análise, a crédito exclusivo da PROMITENTE VENDEDORA, da capacidade de pagamento do(s) PROMITENTE(S) COMPRADOR(A, ES, AS), uma vez que o presente negócio constitui-se em promessa de compra e venda, com pagamento do preço e prazo de forma parcelada.\nPelo presente instrumento particular e na melhor forma em direito admitida, de um lado, a PROMITENTE VENDEDORA e, de outro, o(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS), identificados e qualificados anteriormente, têm justa e acordada a presente promessa de compra e venda, entendido que o presente negócio jurídico se regulará pelas disposições contidas nos campos antecedentes e nas cláusulas e condições que seguem, mutuamente aceitos e outorgados.',
  },
  {
    heading: '8. DA PROMESSA DE COMPRA E VENDA',
    body: 'Agora, então, a PROMITENTE VENDEDORA promete vender ao(a,s) PROMITENTE(S) COMPRADOR(A, ES, AS), que, por sua vez, promete(m) comprar, para entrega futura, pronta(s) e acabada(s), a(s) unidade(s) indicada(s) no item 04, fazendo-o pelo preço e condições ajustados e indicados no item 05, observadas e atendidas aos demais itens e condições deste contrato, inclusive quanto aos critérios de correção monetária e incidência de juros relativos às parcelas vincendas do preço.',
  },
  {
    heading: '9. DA IMISSÃO NA POSSE EM DATA FUTURA',
    body: [
      `a) O(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) terá(ão) seu imóvel objeto deste contrato com a posse prevista para o mês de ${isAbsoluto ? 'dezembro de 2029' : 'conclusão indicado no item 06'}.`,
      'b) O atraso na entrega do imóvel, com prazo de até 06 (seis) meses, será tolerado pelo(a, s) o(a,s) PROMITENTE(S) COMPRADOR(A, ES, AS), após esse prazo correrá por conta da PROMITENTE VENDEDORA a multa por mês de atraso, equivalente a 0,3% (zero vírgula três por cento) do valor do contrato real, na data desta assinatura, jurídico e total mencionado no item 5 – preço e condições de pagamento.',
      'c) A entrega do imóvel terá efeito somente para fins de vistoria do mesmo e cumprimento do contrato, sendo que a posse definitiva se dará apenas mediante a liberação do habite-se pela Prefeitura Municipal, podendo os trâmites deste processo se estender por até 60 (sessenta) dias, após a data de entrega do imóvel, não acarretando qualquer tipo de multa, nem as referentes do atraso mencionadas na letra B do Parágrafo 9, para a PROMITENTE VENDEDORA em favor do(s) PROMITENTE(S) COMPRADOR(A, ES, AS).',
      'd) Em razão dos trâmites e exigências legais para liberação do habite-se entre elas a necessidade de vistoria em todos os imóveis para comprovação de fiel execução de acordo com o projeto aprovado, bem como dos prazos e datas para tais procedimentos serem estabelecidos pelo órgão público, as chaves do imóvel, após sua entrega e vistoria, ficarão sob guarda e responsabilidade da construtora, durante o processo de liberação do habite-se e serão entregues ao(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) na ocasião de aprovação e emissão deste documento pela Prefeitura Municipal de Porto Belo/SC.',
      'e) O(a, s) PROMITENTE COMPRADOR(A, ES, AS) será(ão) imitido(s) na posse da(s) unidade(s) na data indicada no item 06, ficando desde logo certo e ajustado que a imissão do(a, s) mesmo(a, s) na posse será precedida de vistoria da(s) unidade(s) e ficará, sempre, condicionada a que esteja(m) rigorosamente em dia com as obrigações que lhes decorre(m) do presente contrato, respeitado o disposto no item 21 letra “i” e seus subitens deste instrumento.',
      'f) Assim, se houver diferença entre o valor liberado pela instituição financeira e o saldo devedor do contrato, esta diferença deverá ser paga com recursos próprios como condição para a posse e/ou a quitação de algum saldo remanescente proveniente do agente bancário.',
      'g) Até a data em que seja(m) imitido(a, s) na posse da(s) unidade(s) que lhe(s) são, por este instrumento, prometida(s) a venda, não poderá(ão) o(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) ter acesso à(s) mesma(s) ou às obras do empreendimento não lhe(s) sendo permitido, ademais, a guarda, alojamento ou instalação de móveis, utensílios, máquinas e semelhantes, ou quaisquer elementos de decoração no imóvel.',
      'h) A partir da data em que o(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) for(em) imitido(s) na posse da(s) unidade(s) ou a partir da data em que tal pudesse ter ocorrido, caso não tenha(m) sido imitido(a, s) na posse por não haver(em) quitado suas obrigações, passarão a correr exclusivamente por conta dele(a, s), PROMITENTE(S) COMPRADOR(A, ES, AS) todos os tributos, tarifas e despesas de condomínio ou quaisquer outras que venham a incidir sobre ou relativamente à(s) unidade(s) ora prometida(s) à venda, ainda que não lançadas em nome do(a, s) mesmo(a, s).',
      'i) O(A,S) PROMITENTE(S) COMPRADOR(A, ES, AS) realizará a troca de titularidade dos tributos perante o Poder Público e/ou entes equiparados para o seu nome, no prazo máximo e irrevogável de (quinze) dias, contados da imissão na posse, sendo que, caso não efetuem neste prazo, poderá a PROMITENTE VENDEDORA realizar tal ato.',
      'j) No caso de haver débitos decorrentes de tais tributos, fica instituído ao(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) o pagamento de multa em favor da PROMITENTE VENDEDORA fixado em 10% (dez por cento) sob o valor do débito, podendo ainda a PROMITENTE VENDEDORA utilizar-se dos meios legais para que o(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) proceda com a regularização de seus débitos.',
      'k) As providências e despesas relativas à ligação dos troncos de energia elétrica, gás e outros dependentes de serviços públicos ou prestados por empresas concessionárias de serviços públicos, bem com as ligações necessárias para a utilização de tais serviços na(s) unidades(s) autônoma(s) objeto da presente promessa de compra e venda, serão de exclusiva responsabilidade e conta do(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) que somente poderá(ão) diligenciar em tal sentido após ter(em) sido imitido(s) na posse.',
      'l) Resolvem ambas as partes que por ventura ultrapassar o prazo de 06 (seis) meses de atraso da entrega do apartamento, objeto desse contrato, a PROMITENTE VENDEDORA terá o prazo dilatado, por mais 30 (trinta) dias, no qual não será cobrada multa por atraso como mencionado nesta cláusula, item “b”.',
    ].join('\n'),
  },
  {
    heading: '10. DAS BENFEITORIAS',
    body: 'O(A,S) PROMITENTE(S) COMPRADOR(A, ES, AS) não está(ão) autorizado(s) a efetuar qualquer benfeitoria voluptuária no imóvel objeto deste contrato, antes de seu pagamento total e liberação de habite-se pela Prefeitura Municipal.\nDesde já a PROMITENTE VENDEDORA está autorizada a providenciar e executar quaisquer benfeitorias necessárias e úteis nas unidades ou no condomínio, decorrente de exigências para a devida liberação de habite-se pela Prefeitura Municipal.',
  },
  {
    heading: '11. DOS IMPOSTOS, TAXAS E DEMAIS ENCARGOS CONDOMINIAIS',
    body: [
      'a) O condomínio será entregue à empresa administradora de condomínios para a realização de vistoria e aprovação dos espaços de uso comum, bem como para a convocação da primeira assembleia condominial.',
      'b) A continuidade da contratação da referida administradora, a escolha de outra empresa ou a opção pela não contratação de uma administradora constituem decisões de livre deliberação dos proprietários, a serem tomadas em assembleia condominial.',
      'c) Caberá aos proprietários, em conjunto com a administradora inicialmente contratada, adotar as providências necessárias à imediata instalação formal do condomínio, bem como deliberar e implementar as medidas indispensáveis ao cumprimento das obrigações financeiras e demais responsabilidades condominiais.',
      'd) A PROMITENTE VENDEDORA, não responde pelos procedimentos pertinentes à administração do condomínio, não cabendo a ela o cumprimento de necessidades e obrigações de condomínio, nem a responsabilidade por eventuais dívidas geradas e adquiridas após a posse do imóvel por parte do(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS).',
      'e) Através deste contrato o(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) autoriza(m) a PROMITENTE VENDEDORA a protocolar junto a Prefeitura Municipal de Porto Belo/SC uma cópia deste documento devidamente reconhecido em cartório para que possa efetuar a averbação do referido imóvel já em seu nome.',
    ].join('\n'),
  },
  {
    heading: '12. DO ATRASO NO PAGAMENTO DAS PARCELAS',
    body: 'A impontualidade do(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) no pagamento de qualquer uma das prestações e ou saldo devedor, referidos no campo 05 importará, além da sua atualização monetária “pro rata die” com base na variação do índice aplicável, INCC-M (FGV) , CUB-SC, IGP-M (FGV) ou INPC, na incidência de juros de mora de 1% (um por cento) ao mês ou fração e de uma pena convencional de 10% (dez por cento), mais 10% em caso de intervenção de advogado e/ou empresa de cobrança, podendo o título ser encaminhado a protesto e negativação junto aos órgãos de crédito.\nDecorrido o prazo de que trata o parágrafo anterior, sem que seja purgada a mora, ficará rescindido de pleno direito o presente contrato, mediante a retenção e abatimento dos valores das quantias na forma da Lei n° 13.786/2018 (Lei dos Distratos), bem como descritas na Cláusula Décima Primeira, ficando a VENDEDORA liberada para negociar o imóvel com terceiros.\nNa hipótese de o(a,s) PROMITENTE(S) COMPRADOR(A, ES, AS) deixar de pagar, no prazo e nas condições pactuadas, 04 (quatro) parcelas, consecutivas ou não, será facultado à PROMITENTE VENDEDORA, a seu critério e independentemente de aviso, interpelação judicial ou extrajudicial, considerar todas as obrigações remanescentes deste contrato antecipadamente vencidas e exigíveis, tornando-se de pleno direito imediatamente devidas e exigíveis todas as parcelas vincendas, inclusive eventuais encargos, multas e demais valores devidos, sendo encaminhado automaticamente a rescisão deste contrato pela parte faltosa.\nA PROMITENTE VENDEDORA poderá se constituir condição resolutiva expressa do negócio nos termos do artigo 127 e 128 do CCB, assim cobrando honorários advocatícios de 20% (vinte por cento) do montante, caso haja necessidade de recorrer a juízo para a devida cobrança.',
  },
  {
    heading: '13. DA MANUTENÇÃO DA OBRA',
    body: 'a) A PROMITENTE VENDEDORA não responderá por desgastes de materiais em decorrência de falta de manutenção própria a qual deve ser feita pelo(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) tais como desgastes de rejuntes, fissuras em paredes causadas por movimentação do respectivo edifício, desgaste de pintura por causa das chuvas ou do mau uso dos proprietários, churrasqueiras trincadas através do calor que sofrem (não se eximindo quando forem rachadura profundas), desgaste de pedras e revestimentos de trânsito alto como estacionamentos, pinturas de portões e grades de ferro que venham a enferrujar devido à má manutenção das mesmas. Garantias estruturais serão de 05 (cinco) anos e garantia de materiais aplicados na obra serão de 01 (um) ano, sujeita a exames que comprovem a má qualidade do material, não havendo garantia nos casos de mau uso e falta de manutenção.\nb) A construtora não se responsabiliza por danos, comprovados, causados por contratação de serviços de terceiros, sem anuência expressa da mesma, e que venham danificar ou alterar as características originais do imóvel, cabeamento ou fiação. Ex: instalação de qualquer tipo de antenas, aquecedores, ar condicionado, ou qualquer outro serviço que altere as instalações originais do projeto. A construtora somente se responsabiliza por danos provocados por pessoas diretamente a ela ligadas ou por conta contratadas.',
  },
  {
    heading: '14. MEMORIAL DESCRITIVO DO EMPREENDIMENTO',
    body: isAbsoluto
      ? 'EXTERNO\n- Fachada com pintura neoclássica – com tinta impermeável, grafiato ou projetado com cimento. Vidro e detalhes em molduras;\n- Esquadrias em alumínio branco linha suprema. Pingadeiras;\n- Box de estacionamento com piso polido;\n- Muros com capeamentos de algerosa;\n- Calçada em bloco PVS;\nHALL DE ENTRADA\n- Forro em gesso;\n- Piso revestido com porcelanato de alta qualidade, medindo 80x80cm;\n- Paredes com textura na cor clara;\n- Porta de entrada em alumínio na cor preta;\n- Janela com vidro fixo;\n- Elevador TKE ou Elotech.\nUNIDADES / APARTAMENTOS / STUDIOS / LOFTS\n- Piso cerâmico retificado acetinado classe A, 80x80 ou 60x60 – cozinha, sala, corredor e sacada;\n- Parede com azulejo branco brilhoso ou acetinado classe A, 45x60 – paredes da cozinha (próximas à pia), banheiros e área de serviço.\n- Pintura com tinta acrílica cinza claro – paredes da sala, corredor e quartos;\n- Forro em gesso, sem negativos – em todo o apto;\n- Janelas em alumínio anodizado branco, vidros: 6mm de espessura com persianas;\n- Portas laminadas, cor branca acetinada;\n- Rodapés: laminados, cor branca, altura de 7cm;\n- Porta de entrada na cor branca, sendo a frente adesivada em preto (lado hall elevador) e soleira em granito;\n- Banheiro com vaso sanitário cor branco;\n- Quartos com 01 espera para ar condicionado Split;\n- Interruptores e tomadas na cor branca;\n- Sala com espera para ar condicionado Split;\nÁREA GOURMET EXTERNO/SALÃO DE FESTAS\nO ambiente será equipado com: 01 churrasqueira; 03 mesas de madeira para quatro lugares; 03 bancos altos; quadros decorativos dispostos nas paredes; 01 das paredes será revestida com papel de parede; 01 espera para a instalação de uma televisão.\nLAZER EMBASAMENTO\n- Bangalôs; Piscina com raia integrada; Piscina infantil; Piscina adulto; Prainha; Cowork; Smart Market; Bar molhado; Estar com pergolado; Estar com poltronas; Estar com mesas externas; Estar float; Lavanderia; Pet Place; Pizza wine bar; Fireplace.\nÁREA FITNESS/ACADEMIA DE GINÁSTICA\nO ambiente será equipado com: 01 esteira moderna; 02 bicicletas ergométricas; 01 kit de musculação completo; 01 kit de pesos soltos; 01 espera para a instalação de ar-condicionado Split.\nKIDS PLACE/BRINQUEDOTECA\n- 02 puffs; 01 painel com espera para instalação de 01 televisão.\nBICICLETÁRIO\n- Espaço destinado embaixo da rampa de subida.\nSOLARIUM/PERGOLADO\nO ambiente será equipado com: 02 bancos de jardim; 02 mesas de ferro com quatro cadeiras cada.\nELEVADOR\n- 02 elevadores; com velocidade eficiente; botões acessíveis.\nCENTRAL DE GÁS\nESCADARIA\n- Degraus pintados com tinta apropriada para piso e adesivo antiderrapante.\nEM TEMPO\n- Os acessórios não serão fornecidos pela construtora, tais como: acabamento de registros, chuveiros, pia pedestal, misturador, papeleiros, saboneteiras e porta toalha, caixas de correio, cerca elétrica.\n- A escadaria interna do prédio será feita em concreto queimado, desempenado e com pintura. Não será colocado piso nas escadarias.\na) A(s) unidades(s) ora prometida(s) à venda será(ao) entregue pela PROMITENTE VENDEDORA ao(à, s) PROMITENTE(S) COMPRADOR(A, ES, AS) com observância ao Memorial Descritivo Padrão do empreendimento, o qual, devidamente rubricado pelas partes, é parte integrante e indissociável deste contrato.\nb) A PROMITENTE VENDEDORA não realizará quaisquer alterações/personalizações por solicitação do(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) nas unidades aqui prometidas à venda.\nc) O(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) tem(êm) total e pleno conhecimento de que os materiais e acabamentos indicados no Memorial Descritivo Padrão, a critério da PROMITENTE VENDEDORA, poderão ser substituídos por outros a eles similares em termos de qualidade.\nd) O Memorial Descritivo Padrão prevalece, para todos os efeitos, sobre quaisquer outros documentos anteriormente produzidos pela PROMITENTE VENDEDORA, em especial aos materiais e mecanismos de publicidade, que têm caráter meramente ilustrativo e/ou exemplificativo, no que se consideram, também quaisquer anúncios, folhetos, reportagens, maquetes, plantões de venda e eventuais unidades decoradas.'
      : 'As unidades serão entregues conforme o Memorial Descritivo Padrão do empreendimento, rubricado pelas partes, parte integrante e indissociável deste contrato. A PROMITENTE VENDEDORA não realizará personalizações por solicitação do(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS), e os materiais poderão ser substituídos por similares em qualidade. O Memorial prevalece sobre materiais de publicidade, de caráter meramente ilustrativo.',
  },
  {
    heading: '15. DA CONCLUSÃO DA(S) UNIDADE(S) AUTÔNOMA(S)',
    body: 'A conclusão da(s) unidade(s) autônoma(s) objeto deste contrato pela PROMITENTE VENDEDORA ao(à, s) PROMITENTE(S) COMPRADOR(A, ES, AS) se considerará efetivada uma vez que estejam atendidas, cumulativamente, as seguintes condições:\na) Os eventos indicados no item 15 deverão ocorrer na data indicada no item 06, admitida uma tolerância de 180 (cento e oitenta dias), para mais ou para menos, a critério da PROMITENTE VENDEDORA, por qualquer que seja o motivo.\nb) Afora o prazo de tolerância mencionado na letra A supra, será admitida a prorrogação de mais 90 (noventa) dias na entrega das unidades em caso de força maior ou caso fortuito, incluir-se-ão, exemplificativamente: inabilitação do empreendimento, suspensão por motivos ambientais - chuvas não sazonais, judiciais, atrasos na emissão de licenças, alvarás, registros, especialmente se motivados pela morosidade dos órgãos reguladores, racionamento de água, eventos climáticos excessivos que impactem no andamento da obra, greves que afetem, direta ou indiretamente, o setor da construção civil, interdição de estradas, racionamentos de energia, guerras, revoluções, embargos de obra, mudanças na política econômica que afetem o setor da construção civil, falta de materiais, mão de obra ou equipamentos no mercado, de modo que, o período em que a obra permanecer paralisada, não será computado no prazo acima, item a.\nc) Nos casos de descontinuidade das obras ante casos fortuitos ou de força maior, os prazos previstos serão prorrogados, automaticamente, por tanto tempo quanto for o da paralisação havida, mais o necessário para a retomada do curso normal das obras.\nd) A multa ora estipulada, se aplicável, será quitada de uma só vez pela PROMITENTE VENDEDORA, por meio de compensação com os valores ainda devidos pelo(s) PROMITENTE(S) COMPRADOR(A, ES, AS) por força do presente instrumento, ou, em não havendo saldo do preço a pagar, no prazo de até 30 (trinta) dias, contados da data de expedição do Habite-se.\ne) Ficam ressalvadas, contudo, eventuais alterações que venham a ser introduzidas em decorrência de necessidades técnicas, exigências dos poderes públicos, empresas concessionárias de serviços públicos, corpo de bombeiros ou, ainda, alterações de pequena expressão, assim entendidas todas aquelas que impliquem em alteração, para mais ou para menos, e que não excedam a 5% (cinco por cento) da área privativa ou total da(s) unidade(s) cuja promessa de compra e venda é objeto deste instrumento.',
  },
  {
    heading: '16. DA ENTREGA DO IMÓVEL',
    body: 'a) No ato da entrega do imóvel o(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) receberá(ão) um termo de entrega, com todos os itens a serem vistoriados, devendo o mesmo ser preenchido e assinado na ocasião da vistoria, sendo que a entrega definitiva das unidades será somente mediante a liberação do habite-se pela Prefeitura Municipal, conforme especificado no item 9 letra B.\nb) A limpeza do imóvel, na ocasião da entrega, será superficial, somente para remoção de indícios de materiais de construção e mão de obra (caliças, manchas de tinta e restos de acabamentos). A limpeza doméstica (manchas e marcas em pisos, azulejos e vidros, bem como poeira e demais sujeiras ocasionadas por poluição urbana (vento ou chuva) será de inteira responsabilidade do(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS).',
  },
  {
    heading: '17. DA RESPONSABILIDADE POR DEFEITOS',
    body: 'a) Conforme item 9 letra F, o(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) juntamente com a PROMITENTE VENDEDORA, procederá(ão), previamente à imissão na posse da(s) unidade(s) objeto da presente promessa de compra e venda, a vistoria na mesma, onde assim irá verificar se há defeitos na unidade ou não.\nb) Desde logo, então, o(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) assume(m) a obrigação de vistoriar a unidade, na data e horário aprazados pela PROMITENTE VENDEDORA, dos quais deverão ser notificados com no mínimo 10 (dez) dias de antecedência. Caso o(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) não queira(m) proceder à vistoria ou não compareça(m) para tanto no imóvel na data e horário aprazados pela PROMITENTE VENDEDORA, dar-se-à(ão) a(s) unidade(s) como aceita(s), em caráter irrevogável e irretratável, no estado em que se encontrar(em), tendo-as como aceita(s) pelo(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS), ficando a PROMITENTE VENDEDORA completamente eximida de proceder a quaisquer reparos, correções, complementações ou ajustes, sejam eles de que natureza forem.\nc) Quanto a possíveis defeitos inexistentes na data da entrega da(s) unidade(s) e que venham a surgir, observados os termos e condições constantes no Manual de Uso do Proprietário, recebido através de email, será observado, obrigatoriamente, sob pena de restar isentada de qualquer responsabilidade a PROMITENTE VENDEDORA, o seguinte: o(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) solicitará(ão), por escrito, mediante email ou WhatsApp - diretamente à construtora, a intervenção da PROMITENTE VENDEDORA, especificando com detalhes a natureza e a origem do defeito eventualmente verificado.\nd) Caso seja constatado que o defeito reclamado não decorreu de mau uso da unidade ou de suas instalações, equipamentos ou componentes, ou de atos praticados pelo(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) ou terceiros, a PROMITENTE VENDEDORA executará, por si ou por terceiros, os necessários reparos, correndo por sua conta as despesas a tanto inerentes.\ne) Fica certo e ajustado que as solicitações de assistência técnica solicitadas pelo(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) e que sejam consideradas indevidas pela PROMITENTE VENDEDORA serão cobradas diretamente deste(a, s), através de boleto bancário já autorizado pelo(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) considerando-se as horas despendidas com a visita, atendimento, materiais e intervenções que eventualmente tenham sido realizadas.',
  },
  {
    heading: '18. DAS GARANTIAS E OBRIGAÇÕES',
    body: 'Será enviado através de email ao(à, s) PROMITENTE(S) COMPRADOR(A, ES, AS) o Manual de Uso e Manutenção do imóvel, que deverá ser observado no que diz respeito à cobertura e prazos de vigência da garantia, de acordo com a natureza do item a ser reclamado, conforme estabelecido pelo SINDUSCON/SC.\nA garantia se estende exclusivamente para vícios ocultos de construção e defeitos de fabricação. A construtora não se responsabiliza por danos, problemas ou defeitos oriundos de reformas e/ou alterações de iniciativa dos proprietários e moradores, bem como por aqueles causados por mau uso de falta de manutenção.\nA construtora fica descomprometida junto aos moradores e proprietários dos imóveis, por eventuais acordos particulares de contratação de mão de obra dos profissionais terceirizados ou de outras empresas, seja a contratação antes ou depois da entrega das unidades aos proprietários.',
  },
  {
    heading: '19. DA CESSÃO E TRANSFERÊNCIA DOS DIREITOS CONTRATUAIS',
    body: 'É vedado ao(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) prometer, ceder ou transferir, gratuita ou onerosamente, a qualquer título, sem anuência prévia ou por escrito da PROMITENTE VENDEDORA, os direitos, ações e, obrigações que lhe(s) decorre(m) do presente contrato e deste negócio jurídico, sob pena do vencimento antecipado, independentemente de qualquer interpelação ou notificação, das parcelas do preço ainda vincendas à época da cessão, da promessa de cessão ou transferência.\nNa hipótese de cessão e transferência dos direitos contratuais deste instrumento, deverá obrigatoriamente constar a anuência da construtora, sob pena de não ser reconhecida a respectiva cessão, implicando em infração contratual, possibilitando, inclusive a sua rescisão. Neste caso a construtora se reserva o direito de cobrar uma taxa de 2% (dois por cento) do valor do primeiro contrato de venda assinado, permanecendo a transação de valor mais elevado a título de Cessão e Transferência de direitos.\nA anuência ficará condicionada ao pagamento, para a PROMITENTE VENDEDORA, de uma taxa remuneratória, no montante equivalente a 2% (dois por cento) do valor atualizado do presente contrato para fazer frente ao pagamento das despesas administrativas inerentes à celebração do novo negócio e assistência contábil.',
  },
  {
    heading: '20. INADIMPLEMENTO E RESCISÃO',
    body: [
      'a) Se o(s) PROMITENTE(S) COMPRADOR(A, ES, AS) deixar(em) de efetuar, nos respectivos vencimentos, o pagamento de qualquer das parcelas mencionadas no quadro resumo, o(s) mesmo(s) será(ão) notificado(s) pela PROMITENTE VENDEDORA, judicial ou extrajudicialmente, sempre no endereço indicado no quadro resumo deste instrumento, para, no prazo de 15 (quinze) dias, liquidar o total do débito acrescido dos encargos abaixo elencados, sob pena de, não o fazendo, rescindir-se automaticamente e de pleno direito o contrato, ficando a PROMITENTE VENDEDORA liberada para negociar o imóvel com terceiros.\nAtualização monetária do débito pelos índices aqui eleitos:\n- juros de mora de 1% (um por cento) ao mês ou fração de mês desde a data do vencimento até aquela na qual venha a se efetivar o pagamento;\n- multa de 2% (dois por cento) sobre o valor total da parcela impaga (principal corrigido);\n- despesas judiciais e extrajudiciais provocadas pelo atraso.',
      'b) O(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) tem conhecimento e concorda(m) expressamente que, em não sendo efetuado o pagamento de qualquer parcela integrante do preço de aquisição do imóvel deste, a PROMITENTE VENDEDORA poderá, após prévia comunicação nesse sentido, respeitando-se os prazos legais, inserir o nome dele(s) PROMITENTE(S) COMPRADOR(A, ES, AS) nos cadastros dos órgãos de proteção ao crédito como SERASA, SPC e outros.',
      'c) A multa moratória será imediatamente elevada ao maior limite que venha a ser admitido em lei, na data da entrada em vigor de legislação que altere aquela em vigor atualmente.',
      'd) A falta de pagamento de prestações ou parcelas no respectivo vencimento, o descumprimento de qualquer das obrigações ora assumidas ou a infração de qualquer das normas aqui estabelecidas, por parte do(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) dará à PROMITENTE VENDEDORA o direito de, a seu crédito, adotar uma das seguintes providencias:\n- Considerar o presente instrumento rescindido automaticamente e de pleno direito;\n- Considerar as parcelas vincendas, devidas em sua totalidade e por antecipação, conforme preceitua o artigo 1425, III do Código Civil Brasileiro, tornando-se exigíveis, então, todas as parcelas vencidas e não pagas e as vincendas do preço, acrescidas da correção monetária, juros, multa, encargos referidos no “caput” desta cláusula.\n- No caso de rescisão ou desfazimento deste Contrato por iniciativa, por culpa ou por fato imputável do(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) caberá a PROMITENTE VENDEDORA:\nFazer a retenção do percentual de até 50%, dos valores pagos, corrigidos com base no índice estabelecido neste instrumento para a correção monetária das parcelas do preço do imóvel, e cumulativamente os valores integrais pagos a títulos de corretagem, gestão comercial, assessorias, despesas tributárias, outras que incidam sobre a rescisão, as quais serão computados da quantia a ser devolvida.',
      'e) Fica estabelecido que na hipótese de não compensação do(s) cheque(s) emitido(s) pelo(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) para o pagamento da “Parcela de Entrada” ou “Parcela Ato”, sem a respectiva quitação em moeda corrente nacional, ou por meio de TED, desde que expressamente autorizada pela PROMITENTE VENDEDORA, no prazo de até 48h (quarenta e oito) contadas da devolução do mencionado cheque, implicará na automática rescisão deste instrumento, a critério exclusivo da PROMITENTE VENDEDORA, que operar-se-á independentemente de aviso ou notificação, uma vez que estará caracterizado o desinteresse do(s) PROMITENTE(S) COMPRADOR(A, ES, AS) na continuidade do negócio. Em tal hipótese, as partes retornarão aos status que antes, ficando PROMITENTE VENDEDORA, expressamente liberada para negociar a unidade com terceiros, pelo preço e condições que ela livremente estipular. Fica, no entanto, ressalvado à PROMITENTE VENDEDORA o direito de efetuar da apresentação do cheque mencionado uma segunda vez, ou ainda efetuar a cobrança judicial dos valores em aberto, bem como informar aos órgãos de proteção ao crédito sobre o inadimplemento do(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) caso não opte pelo distrato do presente.',
      'f) No caso de rescisão, serão apuradas as quantias pagas pelo(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) atualizadas de acordo com o critério utilizado para o pagamento das prestações, e delas serão descontadas as seguintes despesas, também atualizadas monetariamente:\n- Corretagem acordada no momento venda, aproximadamente 5% a 6% conforme mercado;\n- Contribuição ao PIS à taxa vigente na ocasião, sobre os valores até então recebidos pela PROMITENTE VENDEDORA;\n- Contribuição ao COFINS à taxa vigente na ocasião, sobre os valores até então recebidos pela PROMITENTE VENDEDORA;\n- Outros impostos, tributos ou contribuições incidentes sobre este negócio imobiliário, ainda que venham a ser criados no curso deste contrato;\n- Multa compensatória de 5% (cinco por cento) sobre o valor total deste contrato (art. 410 Código Civil Brasileiro);\n- Outras despesas comprovadas pela PROMITENTE VENDEDORA.',
      'g) Fica estabelecido que a devolução acima referida será efetuada nas mesmas condições e prazos estipulados para o pagamento das parcelas do preço, conforme o item 05 deste contrato, ou seja, em tantas parcelas quantos forem os meses decorridos desde a data da assinatura do instrumento até a data de sua rescisão.',
      'h) Ocorrendo a rescisão, após a imissão da posse pela COMPRADORES caberá a desocupação imediata do imóvel à PROMITENTE VENDEDORA, sob pena de esbulho possessório, de pagamento de aluguéis mensais pela ocupação correspondente a 0,5% sobre o valor do imóvel atualizado pelo INCC-M (FGV), ressarcimento da utilização do condomínio, luz, gás, IPTU e demais taxas que venham a surgir, assim como a perda das benfeitorias introduzidas no imóvel, com a renúncia de retenção e indenização, também serão acrescidas as seguintes despesas:\n- 0,5% (zero vírgula cinco por cento) do preço atualizado de venda estipulado neste contrato, por mês de fruição do imóvel objeto do presente;\n- despesas efetuadas pela PROMITENTE VENDEDORA para a recuperação do imóvel, bem como aquelas realizadas para retorná-lo às condições de conservação e habitabilidade em que foram entregues ao(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS).\n- todos os valores em atraso relativos à IPTU, despesas condominiais e de gás, água e energia elétrica.',
      'i) Ainda na hipótese de rescisão deste contrato, o(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) perderá(ão) em favor da PROMITENTE VENDEDORA, as benfeitorias úteis e as voluptuárias que vier(em) a introduzir no imóvel.',
      'j) O recebimento de qualquer importância devida pelo(s) PROMITENTE(S) COMPRADOR(A, ES, AS), depois de seu vencimento, ainda que com os acréscimos moratórios correspondentes, constituirá o ato de mera tolerância da PROMITENTE VENDEDORA que não poderá ser invocada como precedente, nem implicará em novação ou modificação da presente avença.',
      'k) Recorrendo a PROMITENTE VENDEDORA à justiça ou se, simplesmente contratar advogado para a satisfação de obrigações não atendidas, suportará(ão) o(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS), ainda, as despesas judiciais, extrajudiciais e os honorários de advogado desde já arbitrados em 10% (dez por cento) sobre o valor do débito, em caso de cobrança extrajudicial, e em 20% (vinte por cento) sobre o valor da causa, no caso de cobrança judicial.',
    ].join('\n'),
  },
  {
    heading: '21. DO FINANCIAMENTO',
    body: [
      'Este item somente será aplicável às aquisições com pagamento parcial por meio de recursos provenientes de financiamento bancário.',
      'a) O(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) poderá(ão) optar por liquidar a totalidade do saldo devedor existente na data da conclusão de obras, por meio de financiamento concedido por qualquer entidade financeira, cuja obtenção será de responsabilidade única e exclusiva dele(s), PROMITENTE(S) COMPRADOR(A, ES, AS), assim como todas as despesas decorrentes, tais como cópias, certidões, autenticações, avaliações, e tudo que for exigido pelo agente financiador.',
      'b) O financiamento não poderá acarretar ônus de qualquer natureza para a PROMITENTE VENDEDORA, nem justificar atraso no pagamento da referida parcela do preço e demais obrigações contratuais pecuniárias.',
      'c) O(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) declara(m) ter ciência de todas as normas e condições que atualmente regem a concessão de financiamentos habitacionais, inclusive daquelas relativas a concessão de financiamento pela faixa regulada do SFH, SFI ou pela Carteira Hipotecária, especialmente no que concerne à renda familiar exigida e valor da prestação para o montante a ser financiado.',
      'd) O(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) declara(m) que tem condições de cumprir todas as exigências para a obtenção do tipo de financiamento que vier a escolher e que tem ciência de que o agente financeiro, a seu exclusivo critério, reserva-se o direitos de recusar a concessão do financiamento se o(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) não apresentar(em) as condições jurídicas ou sócio-econômicas exigidas para a assinatura do contrato formalizador do empréstimo.',
      'e) Se, por qualquer motivo, o(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) não obtiver(em) o financiamento tratado nessa cláusula, a parcela de preço a ele correspondente deverá ser liquidada pelo(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS), devidamente reajustada na forma pactuada neste instrumento, com recursos próprios dele(a, s), PROMITENTE(S) COMPRADOR(A, ES, AS), na data fixada no Quadro Resumo, sob as penas previstas na cláusula que trata do inadimplemento.',
      'f) Se eventualmente o(s) PROMITENTE(S) COMPRADOR(A, ES, AS) não obtendo o financiamento referido no “caput” desta cláusula, vier a solicitar à PROMITENTE VENDEDORA o parcelamento do saldo devedor existente na ocasião e que deverá ser pago à vista, ficará a único e exclusivo critério da PROMITENTE VENDEDORA permitir que o(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) efetue(m) tal pagamento de forma diferida e nas condições a serem acordadas com a PROMITENTE VENDEDORA. Nessa hipótese, o(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) fica(m) obrigado(s), e desde já concorda, em que atender todas as solicitações e assinar quaisquer aditamentos ao presente, que se façam necessários, sob pena de, não o fazendo, prevalecerem as condições ajustadas no quadro resumo, para todos os efeitos.',
      'g) O(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) confessa(m) e reconhece(m), desde já, dever à PROMITENTE VENDEDORA todas as parcelas vincendas após a assinatura do contrato de financiamento, mesmo que naquele contrato conste a quitação integral do preço, considerando-se para a amortização do saldo devedor para com a PROMITENTE VENDEDORA, somente os recibos correspondentes por ela emitidos.',
      'h) Após a quitação do preço, a escritura pública de compra e venda será assinada pelas partes, sendo lavrada em Tabelionato a ser indicado pela PROMITENTE VENDEDORA, na cidade de localização do imóvel, em até 06 (seis) meses a contar da data em que for solicitada por qualquer das partes a respectiva outorga à outra.',
      'i) A PROMITENTE VENDEDORA poderá, a qualquer tempo, principalmente e, concomitantemente quando da emissão da posse de que trata o item 09, havendo ou não saldo devedor, optarem por outorgar antecipadamente a escritura pública de compra e venda ao(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS), notificando-os para tanto com, no mínimo, 30 (trinta) dias de antecedência.',
      'j) As despesas relativas à outorga da escritura pública de compra e venda e transferência da propriedade da(s) unidade(s) ora prometida(s) à venda, inclusive aquelas tendentes à constituição da hipoteca ou alienação fiduciária, se for o caso, serão de responsabilidade exclusiva do(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS), que não poderá(ão) se eximir de pagá-las. Dentre as despesas de que aqui se cuida estão aquelas com tabelionato, registro de imóveis e imposto de transmissão de bens imóveis.',
    ].join('\n'),
  },
  {
    heading: '22. DA ESCRITURAÇÃO DEFINITIVA',
    body: 'A documentação necessária para a escrituração será disponibilizada ao(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) em até 03 (três) meses após a data de entrega/posse do respectivo imóvel, através de protocolo pela PROMITENTE VENDEDORA ou por parte do Registro de Imóveis da presente localidade.\nTodas as despesas oriundas da transmissão correrão por conta do(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS), inclusive certidões atualizadas – débitos municipais, simplificadas e todos demais documentos exigidos pelo tabelionato/cartório.',
  },
  { heading: '23. DAS DISPOSIÇÕES GERAIS', body: 'O presente contrato é celebrado pelas partes em caráter irrevogável, irretratável, obrigatório a elas, seus herdeiros e sucessores a qualquer título.' },
  {
    heading: '24. DA LEITURA E COMPREENSÃO DESTE CONTRATO',
    body: 'O presente contrato foi lido em voz alta aos contratantes e testemunhas, juntamente com o memorial descritivo da obra que acompanha o presente contrato, assim ficando as partes cientes e de acordo com todas as cláusulas mencionadas acima.\nO(a, s) PROMITENTE(S) COMPRADOR(A, ES, AS) declara(m), neste ato que as cláusulas e condições doravante descritas neste instrumento são de inteira e integral compreensão e alcance dos objetivos da presente transação, pelo que nada poderá ser alegado, futuramente sobre não ter tido conhecimento ou ter sido surpreendido; que as obrigações assumidas por eles neste instrumento estão de acordo com a sua capacidade econômico-financeiro; que obriga-se a guardar, tanto na execução como na conclusão do presente instrumento os princípios de probidade e de boa fé.',
  },
];
