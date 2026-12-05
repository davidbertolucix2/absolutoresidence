// Empreendimentos da YES Construtora atendidos pela área do corretor.
// Absoluto tem tabela completa (src/data/units.ts). Para os demais, enquanto a tabela não chega,
// o corretor informa a unidade e o valor à mão e a gestão valida no CRM.

export type DevelopmentId = 'absoluto' | 'prime';

export type Development = {
  id: DevelopmentId;
  name: string;
  short: string;
  city: string;
  prefix: string; // prefixo do número da proposta
  hasTable: boolean;
  status: string;
  note: string;
  cover: string;
};

export const BRAND = {
  name: 'YES Construtora',
  instagram: '@yesconstrutora',
  instagramUrl: 'https://www.instagram.com/yesconstrutora/',
  // dono da Absoluto — recebe o sinal de reserva via Pix
  reservationPayee: 'Mario Hassan',
  reservationAmount: 1000,
};

export const DEVELOPMENTS: Record<DevelopmentId, Development> = {
  absoluto: {
    id: 'absoluto',
    name: 'Absoluto Residence',
    short: 'Absoluto',
    city: 'Porto Belo/SC',
    prefix: 'ABS',
    hasTable: true,
    status: 'Lançamento · tabela 11/2026',
    note: 'Unidades, boxes e valores da tabela de vendas 11/2026.',
    cover: '/img/fachada-frontal.jpg',
  },
  prime: {
    id: 'prime',
    name: 'Prime',
    short: 'Prime',
    city: 'Santa Catarina',
    prefix: 'PRM',
    hasTable: false,
    status: 'Tabela em preparação',
    note: 'Tabela ainda não cadastrada: informe a unidade e o valor combinado. A gestão valida no CRM.',
    cover: '/img/hall.jpg',
  },
};

export const DEVELOPMENT_LIST = Object.values(DEVELOPMENTS);

export function getDevelopment(id: string | null | undefined): Development {
  return DEVELOPMENTS[(id as DevelopmentId) in DEVELOPMENTS ? (id as DevelopmentId) : 'absoluto'];
}
