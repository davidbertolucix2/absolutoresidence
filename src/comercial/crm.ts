import type { CrmStage, PixStatus } from './types';

export const CRM_STAGES: { id: CrmStage; label: string; hint: string; tone: string }[] = [
  { id: 'nova', label: 'Nova', hint: 'Chegou do corretor', tone: '#e9c776' },
  { id: 'analise', label: 'Em análise', hint: 'Reserva assinada, conferir sinal e fluxo', tone: '#8fb8ff' },
  { id: 'aprovada', label: 'Aprovada', hint: 'Fluxo aceito pela construtora', tone: '#79d2ad' },
  { id: 'contrato', label: 'Contrato enviado', hint: 'Instrumento enviado para assinatura', tone: '#c3a6ff' },
  { id: 'vendida', label: 'Venda fechada', hint: 'Contrato assinado e entrada confirmada', tone: '#4fbf7f' },
  { id: 'perdida', label: 'Perdida', hint: 'Recusada ou desistência', tone: '#e07a6b' },
];

export const STAGE_LABEL = Object.fromEntries(CRM_STAGES.map((s) => [s.id, s.label])) as Record<CrmStage, string>;
export const STAGE_TONE = Object.fromEntries(CRM_STAGES.map((s) => [s.id, s.tone])) as Record<CrmStage, string>;

export const PIX_LABEL: Record<PixStatus, string> = {
  pendente: 'Sinal pendente',
  informado: 'Sinal informado pelo corretor',
  confirmado: 'Sinal confirmado',
};

/** Dias desde a última movimentação: propostas paradas viram alerta no CRM. */
export const STALE_DAYS = 3;
