// Prime Residence (Campo Bom/RS). Fonte: "12.2026 TABELA DE IMÓVEIS - PRIME.pdf" (YES Construtora, atualizada em 16/12/2026),
// pasta "Prime Residence" do Drive da construtora. Unidades fora da tabela = vendidas.
// A gestão atualiza preço e situação em Gestão › Tabela › Prime (api/tables?dev=prime); estes valores são a base.
import { promoActive, type Promo, type UnitStatus } from './units';

export type PrimeUnit = {
  id: string; // "101"
  floor: number;
  side: 'Frente' | 'Fundos';
  area: number; // m² aproximados
  bedrooms: number;
  suites: number;
  box: string;
  deposit: string;
  price: number | null;
  status: UnitStatus;
  promo?: Promo | null;
};

export const PRIME_TABLE_DATE = '16/12/2026';
export const PRIME_TABLE_LABEL = 'Tabela de vendas 12/2026';
export const PRIME_ADDRESS = 'Av. Independência, 1435 · Bairro E · Campo Bom/RS · 93700-000';
export const PRIME_MATRICULA = 'Matrícula geral 29.593 do Registro de Imóveis de Campo Bom/RS';
export const PRIME_DELIVERY = 'dezembro de 2027';
export const PRIME_AREA = 69.55;
export const PRIME_INDEX = 'CUB R16-A';
export const PRIME_FLOORS = [5, 4, 3, 2, 1] as const;

/** Plano de pagamento da tabela (valores corrigidos pelo CUB R16-A). */
export const PRIME_PAYMENT = [
  { title: '20% de entrada', text: 'Na assinatura do contrato.' },
  { title: '24 parcelas', text: 'Mensais, corrigidas pelo CUB.' },
  { title: '3 reforços', text: 'Corrigidos pelo CUB.' },
  { title: '36% financiados', text: 'Financiamento bancário após a entrega.' },
  { title: 'ou 30× direto', text: 'Plano direto com a construtora.' },
];

export const PRIME_FEATURES = [
  'Estilo contemporâneo',
  'Torre única',
  '2 dormitórios, sendo 1 suíte',
  'Depósito privativo',
  'Espaço gourmet',
  'Fitness center',
  'Kids place',
  'Solarium',
  'Green área e paisagismo',
  'Bicicletário',
  'Espera para split',
  'Piso cerâmico retificado',
  'Aberturas em alumínio anodizado',
];

type Row = [id: string, side: PrimeUnit['side'], box: string, price: number];
const AVAILABLE: Row[] = [
  ['101', 'Frente', '01', 545000],
  ['102', 'Fundos', '04', 545000],
  ['202', 'Fundos', '05', 545000],
  ['302', 'Fundos', '06', 545000],
  ['401', 'Frente', '08', 545000],
  ['402', 'Fundos', '03', 545000],
];

export const PRIME_UNITS: PrimeUnit[] = [...PRIME_FLOORS]
  .reverse()
  .flatMap((floor) =>
    [1, 2].map((pos) => {
      const id = `${floor}0${pos}`;
      const row = AVAILABLE.find((r) => r[0] === id);
      const side: PrimeUnit['side'] = pos === 1 ? 'Frente' : 'Fundos';
      return {
        id,
        floor,
        side: row ? row[1] : side,
        area: PRIME_AREA,
        bedrooms: 2,
        suites: 1,
        box: row ? row[2] : '—',
        deposit: id,
        price: row ? row[3] : null,
        status: (row ? 'disponivel' : 'vendido') as UnitStatus,
      };
    }),
  );

/** Seed da tabela no servidor (api/_lib/seed-prime.js é gerado a partir disto). */
export function primeSeed(): Record<string, { status: UnitStatus; price: number | null }> {
  return Object.fromEntries(PRIME_UNITS.map((u) => [u.id, { status: u.status, price: u.price }]));
}

export type PrimeLive = { units: Record<string, { status: UnitStatus; price: number | null; promo?: Promo | null }>; updatedAt: string | null };

let primeUpdatedAt: string | null = null;

/** Aplica a tabela publicada pela gestão (mesmo mecanismo do Absoluto). Muta PRIME_UNITS. */
export function applyPrimeTable(table: PrimeLive) {
  for (const unit of PRIME_UNITS) {
    const row = table.units[unit.id];
    if (!row) continue;
    unit.status = row.status;
    unit.price = row.status === 'vendido' ? null : row.price ?? unit.price;
    unit.promo = row.status !== 'vendido' && promoActive(row.promo) ? row.promo : null;
  }
  primeUpdatedAt = table.updatedAt;
}

export const primeTableUpdatedAt = () => primeUpdatedAt;

export function getPrimeUnit(id: string | null | undefined): PrimeUnit | undefined {
  return id ? PRIME_UNITS.find((u) => u.id === id) : undefined;
}

export const primeAvailable = () => PRIME_UNITS.filter((u) => u.status !== 'vendido' && u.price != null);

export function primeMinPrice(): number | null {
  const prices = primeAvailable().map((u) => u.price as number);
  return prices.length ? Math.min(...prices) : null;
}

export function primeUnitDescription(u: PrimeUnit): string {
  return `Apartamento ${u.id} · ${u.floor}º pavimento · ${u.side.toLowerCase()} · aprox. ${u.area.toLocaleString('pt-BR')} m² · 2 dormitórios (1 suíte) · box ${u.box} · depósito ${u.deposit}`;
}
