// Tutorial guiado ("next") e ajuda "?" da área do corretor e do painel da gestão.
//
// - Boas-vindas no primeiro acesso: pode pular.
// - Tour passo a passo destacando cada item do menu: obrigatório no primeiro acesso (só "Próximo"/"Voltar").
// - A cada atualização do sistema, acrescente o passo novo com `since` = versão nova e suba TOUR_VERSION:
//   quem já fez o tour vê só os passos novos.
// - Botão "?" em todas as telas: explica a seção aberta e permite refazer o tour.
import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { HelpCircle, PlayCircle, X } from 'lucide-react';
import { primaryBtn, secondaryBtn } from './chrome';

export type TourArea = 'membros' | 'admin';
type Step = { target: string; title: string; body: string; since: number };

/** Versão atual do tour de cada área. Ao adicionar um passo, use since = nova versão e suba aqui. */
export const TOUR_VERSION: Record<TourArea, number> = { membros: 1, admin: 3 };

/** Vídeo de boas-vindas (fica pronto no fim do projeto). Vazio = o vídeo não aparece. */
export const WELCOME_VIDEO: Partial<Record<TourArea, string>> = { membros: '/video/tutorial-corretor.mp4?v=4' };

export const TOURS: Record<TourArea, Step[]> = {
  membros: [
    { target: 'nav-inicio', since: 1, title: 'Início', body: 'Seu resumo: propostas em andamento, comissões a receber e os clientes que pedem retorno hoje.' },
    { target: 'nav-clientes', since: 1, title: 'Clientes', body: 'Sua carteira. Cadastre cada cliente uma vez (nome, CPF, contato) e acompanhe o retorno. Só você vê os seus clientes.' },
    { target: 'nav-propostas', since: 1, title: 'Propostas', body: 'Monte a proposta: escolha a unidade, a entrada e as parcelas (a conta fecha sozinha), colha a assinatura da reserva e gere o Pix de R$ 1.000 para o cliente pagar. A proposta vai direto para a YES.' },
    { target: 'nav-unidades', since: 1, title: 'Unidades', body: 'Disponibilidade em tempo real: o que está à venda, reservado e vendido, com preço e planta. Atualiza sozinho quando a YES muda a tabela.' },
    { target: 'nav-material', since: 1, title: 'Material', body: 'Fotos, vídeos, plantas e posts do empreendimento. Abra aqui mesmo e compartilhe no WhatsApp, status, Instagram ou Facebook com um toque.' },
    { target: 'nav-conta', since: 1, title: 'Conta', body: 'Seus dados de corretor: CRECI, telefone e dados bancários para receber a comissão.' },
    { target: 'install', since: 1, title: 'App no celular', body: 'Instale o app YES Corretor: ele abre direto aqui, em tela cheia. O botão some quando o app já está instalado.' },
    { target: 'theme', since: 1, title: 'Modo claro ou escuro', body: 'Troque entre automático (segue o seu celular), claro e escuro. Vale para este aparelho.' },
    { target: 'help', since: 1, title: 'Ajuda', body: 'Ficou com dúvida em alguma tela? Toque no “?” para ver o que ela faz ou refazer este tour.' },
  ],
  admin: [
    { target: 'nav-painel', since: 1, title: 'Painel', body: 'Visão geral das vendas: VGV que falta vender, reservado e vendido, estoque por tipologia, espelho do prédio, funil e alertas.' },
    { target: 'nav-propostas', since: 1, title: 'Propostas · CRM', body: 'Todas as propostas dos corretores chegam aqui. Mude a etapa (negociação, reserva, contrato, vendida), confirme o Pix, complete os dados do comprador, gere o contrato e envie para assinatura.' },
    { target: 'nav-tabela', since: 1, title: 'Tabela de vendas', body: 'Preço e situação de cada unidade. Atualiza sozinha pela tabela do Drive; aqui também dá para editar unidade, reajustar por % ou CUB e subir uma tabela em PDF/Excel.' },
    { target: 'nav-corretores', since: 1, title: 'Corretores', body: 'Quem tem acesso. Corretores entram sozinhos com Google; aqui você bloqueia quem não deve vender e convida a equipe da gestão.' },
    { target: 'nav-clientes', since: 3, title: 'Clientes', body: 'Todos os clientes cadastrados pelos corretores, com o corretor de cada um. Dá para filtrar por corretor e exportar a lista.' },
    { target: 'nav-ranking', since: 1, title: 'Ranking', body: 'Corretores ordenados por VGV vendido. Só a gestão vê; os corretores não têm acesso.' },
    { target: 'nav-empresa', since: 1, title: 'Empresa', body: 'Dados da YES usados nos contratos e no Pix: razão social, CNPJ, endereço, representante, banco e chave Pix.' },
    { target: 'nav-testes', since: 1, title: 'Dados de teste', body: 'Apague propostas, clientes e corretores criados para testar, sem afetar os números reais.' },
    { target: 'nav-corretores', since: 2, title: 'Convites', body: 'Novo: convide a equipe da gestão pelo e-mail Google. O convite sai pronto para mandar no WhatsApp ou por e-mail. Corretores não precisam de convite.' },
    { target: 'install', since: 2, title: 'Instalar aplicativo', body: 'Instale o app YES Gestão no computador ou no celular: abre direto no painel, em janela própria.' },
    { target: 'theme', since: 1, title: 'Modo claro ou escuro', body: 'Automático (segue o computador ou celular), claro ou escuro.' },
    { target: 'help', since: 1, title: 'Ajuda', body: 'Em qualquer tela, o “?” explica o que ela faz e permite refazer este tour.' },
  ],
};

/** Texto do "?" por tela (pelo início do endereço). */
const HELP: { prefix: string; title: string; body: string[] }[] = [
  { prefix: '/membros/carteira', title: 'Clientes', body: ['Cadastre o cliente uma vez e use em todas as propostas.', 'Marque o status (novo, em negociação, retornar) para lembrar de quem chamar.', 'Os clientes são seus: outros corretores não veem.'] },
  { prefix: '/membros/propostas', title: 'Propostas', body: ['Escolha empreendimento, unidade e cliente.', 'Digite a entrada e as parcelas em reais; o sistema mostra quanto falta para fechar o valor.', 'O cliente assina a reserva na tela e paga o Pix de R$ 1.000 (QR Code ou copia e cola, com botão de compartilhar).', 'A proposta vai para a YES e você acompanha a etapa aqui.'] },
  { prefix: '/membros/unidades', title: 'Unidades', body: ['Verde: à venda. Amarelo: reservado. Cinza: vendido.', 'Toque numa unidade para ver planta, área, box e preço.', 'Atualiza sozinho quando a YES muda a tabela.'] },
  { prefix: '/membros/material', title: 'Material', body: ['Abra as pastas e toque num arquivo para ver em tela cheia.', 'WhatsApp, Status e Instagram: no celular enviam o arquivo; Facebook envia o link com prévia.', '“Copiar link” gera uma página com a imagem e o WhatsApp da YES.'] },
  { prefix: '/membros/conta', title: 'Conta', body: ['Mantenha CRECI, telefone e dados bancários atualizados: são usados no pagamento da comissão.'] },
  { prefix: '/membros', title: 'Início', body: ['Resumo das suas propostas e comissões.', 'Os clientes para retornar hoje aparecem aqui.'] },
  { prefix: '/admin/propostas', title: 'Propostas · CRM', body: ['Arraste a proposta pelas etapas (ou mude no detalhe).', 'Confirme o Pix quando cair na conta: a unidade fica reservada.', '“Dados do comprador”: complete o que faltar antes do contrato.', 'O espelho do contrato sai no modelo da YES; “Assinatura eletrônica” envia por D4Sign ou DocuSign e o PDF assinado volta para cá.'] },
  { prefix: '/admin/tabela', title: 'Tabela de vendas', body: ['A tabela do Drive é lida sozinha (a cada 15 min e todo dia); “Ler o Drive agora” força a leitura.', 'Toque numa unidade para mudar preço ou situação.', 'Reajuste em % por tipologia ou pela variação do CUB/SC.', '“Subir tabela nova” aceita PDF, Excel ou CSV e mostra o que vai mudar antes de gravar.'] },
  { prefix: '/admin/cadastros', title: 'Corretores', body: ['Corretores entram sozinhos com a conta Google, já liberados. Bloqueie quem não deve vender.', 'Convidar: só para a equipe da gestão. Digite o e-mail Google e envie o convite por WhatsApp ou e-mail.', '“Tornar gestão” dá acesso a este painel (e tira da área do corretor).'] },
  { prefix: '/admin/clientes', title: 'Clientes', body: ['Lista completa dos clientes, com o corretor que cadastrou.', 'O mesmo cliente pode aparecer com mais de um corretor: a linha fica marcada.'] },
  { prefix: '/admin/ranking', title: 'Ranking', body: ['VGV vendido por corretor. Só a gestão vê.'] },
  { prefix: '/admin/empresa', title: 'Empresa', body: ['Dados que entram no contrato e no Pix da reserva. Confira antes de gerar contratos.'] },
  { prefix: '/admin/testes', title: 'Dados de teste', body: ['Exclua o que foi criado para testar. A unidade reservada por uma proposta excluída volta a ficar disponível.'] },
  { prefix: '/admin', title: 'Painel', body: ['VGV a vender, reservado e vendido; estoque por tipologia; espelho de vendas; funil; propostas por mês; alertas.'] },
];

const storeKey = (area: TourArea, user: string) => `yes-tour:${area}:${user || 'anon'}`;
function seenVersion(area: TourArea, user: string): number {
  try {
    return Number(localStorage.getItem(storeKey(area, user)) || 0);
  } catch {
    return TOUR_VERSION[area];
  }
}
function markSeen(area: TourArea, user: string) {
  try {
    localStorage.setItem(storeKey(area, user), String(TOUR_VERSION[area]));
  } catch {
    /* sem storage */
  }
}

/** Primeiro elemento visível com data-tour=target (menu lateral no computador, menu de cima no celular). */
function findTarget(target: string): HTMLElement | null {
  const all = Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${target}"]`));
  // getBoundingClientRect em vez de offsetParent: elementos "fixed" (botão de ajuda) também contam
  return (
    all.find((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
    }) ?? null
  );
}

const tourEvents = new EventTarget();
export const restartTour = () => tourEvents.dispatchEvent(new Event('restart'));

/** Boas-vindas + tour obrigatório no primeiro acesso (e passos novos depois de cada atualização). */
export function GuidedTour({ area, user, name }: { area: TourArea; user: string; name?: string }) {
  const [phase, setPhase] = useState<'off' | 'welcome' | 'tour'>('off');
  const [steps, setSteps] = useState<Step[]>([]);
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);

  useEffect(() => {
    const seen = seenVersion(area, user);
    if (seen >= TOUR_VERSION[area]) return;
    const pending = TOURS[area].filter((s) => s.since > seen);
    setSteps(pending);
    setI(0);
    // primeiro acesso: boas-vindas; atualização: direto nos passos novos
    setPhase(seen === 0 ? 'welcome' : 'tour');
  }, [area, user]);

  useEffect(() => {
    const restart = () => {
      setSteps(TOURS[area]);
      setI(0);
      setPhase('tour');
    };
    tourEvents.addEventListener('restart', restart);
    return () => tourEvents.removeEventListener('restart', restart);
  }, [area]);

  // passos cujo alvo não existe nesta tela/aparelho (ex.: botão de instalar já instalado) são pulados
  const visible = useMemo(() => (phase === 'tour' ? steps.filter((s) => findTarget(s.target)) : []), [phase, steps]);
  const step = visible[i];

  const measure = useCallback(() => {
    if (!step) return;
    const el = findTarget(step.target);
    if (!el) return;
    el.scrollIntoView({ block: 'nearest', inline: 'center' });
    setRect(el.getBoundingClientRect());
  }, [step]);

  useLayoutEffect(() => {
    measure();
    const t = window.setTimeout(measure, 250);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [measure]);

  const finish = () => {
    markSeen(area, user);
    setPhase('off');
  };

  if (phase === 'welcome') {
    const video = WELCOME_VIDEO[area];
    return (
      <div className="fixed inset-0 z-[95] grid place-items-center bg-black/80 p-4" role="dialog" aria-modal="true">
        <div className="ov-card w-full max-w-lg space-y-4 !bg-[color:var(--ov-bg-2)] p-6 sm:p-8">
          <p className="ov-kicker">{area === 'admin' ? 'Painel da gestão' : 'Área do corretor'}</p>
          <h2 className="ov-serif text-3xl">Bem-vindo{name ? `, ${name.split(' ')[0]}` : ''}!</h2>
          <p className="text-sm text-[color:var(--ov-muted)]">
            {area === 'admin'
              ? 'Este é o painel da YES Construtora: propostas, tabela de vendas, contratos, corretores e comissões num lugar só. Vamos passar rapidinho por cada parte do menu.'
              : 'Aqui você consulta as unidades, monta propostas, colhe a reserva com Pix e compartilha o material do empreendimento. Vamos passar rapidinho por cada parte do menu.'}
          </p>
          {video ? (
            <video src={video} controls playsInline className="mx-auto aspect-[9/16] max-h-[52vh] rounded-xl bg-black" preload="metadata" />
          ) : null}
          <div className="flex flex-wrap justify-end gap-2">
            {video ? (
              <span className="mr-auto inline-flex items-center gap-1 text-xs text-[color:var(--ov-muted)]">
                <PlayCircle size={14} /> O vídeo é opcional
              </span>
            ) : null}
            <button type="button" className={secondaryBtn} onClick={() => setPhase('tour')}>
              Pular boas-vindas
            </button>
            <button type="button" className={primaryBtn} onClick={() => setPhase('tour')}>
              Começar o tour
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase !== 'tour') return null;
  if (!step) return null; // alvo ainda carregando

  const pad = 6;
  const box = rect ? { top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 } : null;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
  const cardW = Math.min(340, vw - 24);
  let cardTop = box ? box.top + box.height + 12 : vh / 2 - 100;
  let cardLeft = box ? box.left : vw / 2 - cardW / 2;
  if (box && vw >= 1024 && box.left < 260 && box.width < 280 && box.left + box.width + cardW + 24 < vw) {
    // item do menu lateral: cartão à direita
    cardTop = box.top;
    cardLeft = box.left + box.width + 14;
  }
  if (cardTop + 220 > vh) cardTop = Math.max(12, (box ? box.top : vh) - 230);
  cardLeft = Math.min(Math.max(12, cardLeft), vw - cardW - 12);
  const last = i === visible.length - 1;

  return (
    <div className="fixed inset-0 z-[95]" role="dialog" aria-modal="true" aria-label="Tutorial">
      {/* escurece tudo menos o item destacado (4 faixas); cliques fora não fazem nada (tour obrigatório) */}
      {box ? (
        <>
          <div className="absolute left-0 right-0 top-0 bg-black/70" style={{ height: Math.max(0, box.top) }} />
          <div className="absolute bottom-0 left-0 right-0 bg-black/70" style={{ top: box.top + box.height }} />
          <div className="absolute left-0 bg-black/70" style={{ top: box.top, height: box.height, width: Math.max(0, box.left) }} />
          <div className="absolute right-0 bg-black/70" style={{ top: box.top, height: box.height, left: box.left + box.width }} />
          <div className="pointer-events-none absolute rounded-xl border-2 border-[color:var(--ov-gold)] transition-all duration-300" style={box} />
          <div className="absolute" style={box} />
        </>
      ) : (
        <div className="absolute inset-0 bg-black/70" />
      )}
      <div className="ov-card absolute space-y-3 !bg-[color:var(--ov-bg-2)] p-5 shadow-2xl transition-all duration-300" style={{ top: cardTop, left: cardLeft, width: cardW }}>
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[color:var(--ov-gold)]">
          {i + 1} de {visible.length}
        </p>
        <p className="ov-serif text-2xl">{step.title}</p>
        <p className="text-sm leading-relaxed text-[color:var(--ov-cream)]/85">{step.body}</p>
        <div className="flex items-center justify-between gap-2 pt-1">
          <button type="button" className={`${secondaryBtn} !px-4 !py-2 text-xs`} disabled={i === 0} onClick={() => setI((n) => Math.max(0, n - 1))}>
            Voltar
          </button>
          <button type="button" className={`${primaryBtn} !px-5 !py-2 text-xs`} onClick={() => (last ? finish() : setI((n) => n + 1))}>
            {last ? 'Concluir' : 'Próximo'}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Botão "?" fixo: explica a tela aberta e permite refazer o tour. */
export function HelpButton({ className = '' }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const help = HELP.find((h) => pathname === h.prefix || pathname.startsWith(`${h.prefix}/`)) ?? HELP.find((h) => pathname.startsWith(h.prefix));
  return (
    <>
      <button
        type="button"
        data-tour="help"
        aria-label="Ajuda desta tela"
        onClick={() => setOpen(true)}
        className={`fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-40 lg:bottom-[max(1.25rem,env(safe-area-inset-bottom))] lg:right-5 grid h-12 w-12 place-items-center rounded-full bg-[color:var(--ov-gold)] text-[#14110c] shadow-2xl print:hidden ${className}`}
      >
        <HelpCircle size={24} />
      </button>
      {open ? (
        <div className="fixed inset-0 z-[90] flex items-end justify-end bg-black/50 p-4 sm:items-center sm:justify-center" onClick={() => setOpen(false)}>
          <div className="ov-card w-full max-w-md space-y-3 !bg-[color:var(--ov-bg-2)] p-6" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Ajuda">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="ov-kicker">Ajuda</p>
                <p className="ov-serif mt-1 text-2xl">{help?.title ?? 'Esta tela'}</p>
              </div>
              <button type="button" aria-label="Fechar" onClick={() => setOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <ul className="list-disc space-y-2 pl-5 text-sm text-[color:var(--ov-cream)]/85">
              {(help?.body ?? ['Use o menu para navegar entre as partes do sistema.']).map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
            {pathname.startsWith('/membros') && WELCOME_VIDEO.membros ? (
              <video src={WELCOME_VIDEO.membros} controls playsInline preload="none" className="mx-auto aspect-[9/16] max-h-[50vh] rounded-xl bg-black" />
            ) : null}
            <button
              type="button"
              className={`${secondaryBtn} w-full`}
              onClick={() => {
                setOpen(false);
                restartTour();
              }}
            >
              Ver o tour do menu de novo
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
