import type { CrmStage, PixStatus } from './types';

export const CRM_STAGES: { id: CrmStage; label: string; hint: string; tone: string }[] = [
  { id: 'nova', label: 'Nova', hint: 'Chegou do corretor', tone: '#e9c776' },
  { id: 'analise', label: 'Em análise', hint: 'Reserva assinada, conferir sinal e fluxo', tone: '#8fb8ff' },
  { id: 'contraproposta', label: 'Contraproposta', hint: 'Valores ajustados pela construtora, aguardando o cliente', tone: '#f0a35e' },
  { id: 'aprovada', label: 'Aprovada', hint: 'Valores fechados: gerar o contrato', tone: '#79d2ad' },
  { id: 'contrato', label: 'Contrato', hint: 'Contrato gerado e encaminhado para assinatura', tone: '#c3a6ff' },
  { id: 'vendida', label: 'Venda fechada', hint: 'Contrato assinado e entrada confirmada', tone: '#4fbf7f' },
  { id: 'perdida', label: 'Encerrada', hint: 'Recusada, expirada ou desistência', tone: '#e07a6b' },
];

export const STAGE_LABEL = Object.fromEntries(CRM_STAGES.map((s) => [s.id, s.label])) as Record<CrmStage, string>;
export const STAGE_TONE = Object.fromEntries(CRM_STAGES.map((s) => [s.id, s.tone])) as Record<CrmStage, string>;

/** Como o corretor vê cada etapa (um selo só, que muda a cada ação da gestão). */
export const REP_STAGE_LABEL: Record<CrmStage, string> = {
  nova: 'Aguardando aprovação',
  analise: 'Em análise',
  contraproposta: 'Contraproposta',
  aprovada: 'Aprovada',
  contrato: 'Contrato',
  vendida: 'Venda fechada',
  perdida: 'Encerrada',
};

/** Reserva sem Pix cai depois deste prazo (a proposta encerra, o cliente continua cadastrado). */
export const RESERVATION_HOURS = 48;

export function expiresAt(record: { createdAt: string }): Date {
  return new Date(new Date(record.createdAt).getTime() + RESERVATION_HOURS * 3_600_000);
}

export const PIX_LABEL: Record<PixStatus, string> = {
  pendente: 'Sinal pendente',
  informado: 'Sinal informado pelo corretor',
  confirmado: 'Sinal confirmado',
};

/** Dias desde a última movimentação: propostas paradas viram alerta no CRM. */
export const STALE_DAYS = 3;
