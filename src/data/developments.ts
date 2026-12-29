// Empreendimentos da YES Construtora atendidos pela área do corretor.
// Absoluto tem tabela completa (src/data/units.ts). O Prime tem a sua em src/data/prime.ts (guardada como unidade
// "manual" na proposta: número, descrição e valor vêm da tabela). Empreendimentos novos sem tabela: o corretor digita.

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
  path: string; // página no site da YES
  tagline: string;
  customPage: boolean; // true = página própria (Absoluto); false = página padrão de empreendimento
};

export const BRAND = {
  name: 'YES Construtora',
  instagram: '@yesconstrutora',
  instagramUrl: 'https://www.instagram.com/yesconstrutora',
  // o sinal de reserva cai na conta da YES Construtora (Bradesco, Pix celular)
  reservationPayee: 'YES CONSTRUTORA LTDA',
  whatsapp: '5551997798693',
  phoneLabel: '(51) 99779-8693',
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
    status: 'Lançamento · tabela vigente',
    note: 'Unidades, boxes e valores da tabela de vendas vigente (atualizada pela YES no Drive).',
    cover: '/img/fachada-frontal.jpg',
    path: '/absoluto',
    tagline: 'Residencial neoclássico com lazer de resort, studios, apartamentos de 2 dormitórios e lofts duplex.',
    customPage: true,
  },
  prime: {
    id: 'prime',
    name: 'Prime Residence',
    short: 'Prime',
    city: 'Campo Bom/RS',
    prefix: 'PRM',
    hasTable: false,
    status: 'Tabela 12/2026 · entrega dez/2027',
    note: 'Unidades, boxes e valores da tabela de vendas vigente do Prime (atualizada pela YES no Drive).',
    cover: '/prime/galeria/fachada-lateral-sm.webp',
    path: '/prime',
    tagline: 'Alto padrão em Campo Bom: 2 dormitórios com suíte, depósito privativo, espaço gourmet, fitness, kids e solarium.',
    customPage: true,
  },
};

export const DEVELOPMENT_LIST = Object.values(DEVELOPMENTS);

export function getDevelopment(id: string | null | undefined): Development {
  return DEVELOPMENTS[(id as DevelopmentId) in DEVELOPMENTS ? (id as DevelopmentId) : 'absoluto'];
}

/** Empreendimento pela URL (/prime, /novo-empreendimento…). Para lançar um novo, basta incluí-lo em DEVELOPMENTS. */
export function developmentByPath(path: string): Development | undefined {
  return DEVELOPMENT_LIST.find((d) => d.path === path);
}
