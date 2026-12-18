// Política de privacidade (LGPD — Lei 13.709/2018) do site, da área do corretor e do painel da YES.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BRAND } from '../data/developments';
import { YesLayout } from './YesSite';

export const PRIVACY_EMAIL = 'contratos@entercap.com.br';
const UPDATED = '18 de dezembro de 2026';

const SECTIONS: { title: string; body: string[] }[] = [
  {
    title: '1. Quem cuida dos seus dados',
    body: [
      `YES CONSTRUTORA LTDA, CNPJ 12.231.327/0001-53, com sede na Rua Eurípedes Aurélio da Silva, 510, Vila Eunice Nova, Cachoeirinha/RS, é a controladora dos dados pessoais tratados neste site, na área do corretor e no painel comercial. Contato para assuntos de privacidade: ${PRIVACY_EMAIL} ou WhatsApp ${BRAND.phoneLabel}.`,
    ],
  },
  {
    title: '2. Quais dados tratamos',
    body: [
      'Visitantes do site: não pedimos cadastro. Quando você toca em “Fale com o comercial” ou preenche a lista de interesse, a conversa acontece no WhatsApp com o que você mesmo escrever.',
      'Clientes (compradores): nome, CPF, RG, data de nascimento, nacionalidade, estado civil e dados do cônjuge, profissão, endereço, telefone, e-mail, unidade de interesse, condições de pagamento, assinatura da reserva e do contrato e comprovante do sinal.',
      'Corretores e equipe: nome, e-mail da conta Google, foto do perfil Google, telefone, CRECI, CPF, cidade e dados bancários ou chave Pix para pagamento de comissões, além do registro de acessos.',
    ],
  },
  {
    title: '3. Para que usamos',
    body: [
      'Montar e analisar propostas, reservar unidades, receber o sinal, elaborar e assinar o contrato de promessa de compra e venda e acompanhar a venda (art. 7º, V, da LGPD — procedimentos preliminares e execução de contrato).',
      'Cumprir obrigações legais e fiscais e registros do imóvel (art. 7º, II).',
      'Calcular e pagar comissões e controlar o acesso de corretores ao sistema (art. 7º, V e IX — execução de contrato e legítimo interesse).',
      'Não vendemos dados e não usamos os dados para publicidade de terceiros.',
    ],
  },
  {
    title: '4. Com quem compartilhamos',
    body: [
      'Somente com quem precisa para a venda acontecer: o corretor que atende o cliente; a plataforma de assinatura eletrônica escolhida (D4Sign ou DocuSign); o banco que recebe o Pix do sinal; cartório e Registro de Imóveis; e os provedores que hospedam o sistema (Vercel, com servidores no Brasil e nos EUA) e o login (Google). Esses fornecedores tratam os dados por nossa conta e com obrigação de sigilo.',
    ],
  },
  {
    title: '5. Por quanto tempo guardamos',
    body: [
      'Dados de propostas e contratos: pelo prazo do contrato e pelos prazos legais depois dele (prescrição civil e obrigações fiscais). Propostas não concretizadas: até 2 anos, para histórico comercial, salvo pedido de exclusão. Contas de corretores: enquanto houver parceria e pelos prazos de comissões e obrigações legais.',
    ],
  },
  {
    title: '6. Seus direitos',
    body: [
      'Você pode pedir a qualquer momento: confirmação de que tratamos seus dados, acesso, correção, anonimização ou eliminação do que não for necessário, portabilidade, informação sobre compartilhamentos e revisão de consentimento (art. 18 da LGPD). Peça pelo e-mail ou WhatsApp acima; respondemos em até 15 dias. Você também pode reclamar à ANPD (www.gov.br/anpd).',
    ],
  },
  {
    title: '7. Segurança',
    body: [
      'Conexão sempre criptografada (HTTPS), acesso ao painel só para a equipe autorizada, login individual de cada corretor, cada corretor vê apenas os próprios clientes e o banco de dados é privado. Se acontecer um incidente que possa trazer risco, avisaremos os titulares e a ANPD.',
    ],
  },
  {
    title: '8. Cookies e armazenamento no aparelho',
    body: [
      'O site não usa cookies de publicidade nem de rastreamento. A área do corretor e o painel guardam no seu aparelho apenas o necessário para funcionar: sessão de login, preferências (tema claro/escuro, tutorial já visto) e rascunhos. As fontes do site são carregadas do Google Fonts e o login usa o Google, que podem registrar o acesso conforme as políticas do Google.',
    ],
  },
  {
    title: '9. Mudanças nesta política',
    body: ['Esta política pode ser atualizada; a data da última versão fica no topo da página.'],
  },
];

export function PrivacyPage() {
  return (
    <YesLayout title="Política de privacidade — YES Construtora">
      <section className="ov-wrap max-w-3xl pb-24 pt-32">
        <p className="ov-kicker">LGPD</p>
        <h1 className="ov-serif mt-3 text-4xl sm:text-5xl">Política de privacidade</h1>
        <p className="mt-3 text-sm text-[color:var(--ov-muted)]">Atualizada em {UPDATED}.</p>
        <div className="mt-10 space-y-8">
          {SECTIONS.map((s) => (
            <div key={s.title}>
              <h2 className="text-lg font-semibold">{s.title}</h2>
              {s.body.map((p) => (
                <p key={p.slice(0, 30)} className="mt-3 text-sm leading-relaxed text-[color:var(--ov-cream)]/80">
                  {p}
                </p>
              ))}
            </div>
          ))}
        </div>
      </section>
    </YesLayout>
  );
}

const NOTICE_KEY = 'yes-privacy-notice';
/** Aviso discreto de privacidade no site (sem cookies de rastreamento; fecha e não volta). */
export function PrivacyNotice() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try {
      setShow(!localStorage.getItem(NOTICE_KEY));
    } catch {
      setShow(false);
    }
  }, []);
  if (!show) return null;
  const close = () => {
    try {
      localStorage.setItem(NOTICE_KEY, '1');
    } catch {
      /* sem storage */
    }
    setShow(false);
  };
  return (
    <div className="fixed bottom-24 left-4 right-4 z-40 mx-auto max-w-xl rounded-2xl border border-[color:var(--ov-line)] bg-[#0b0b0c]/95 p-4 text-xs text-[#efe7d6] shadow-2xl backdrop-blur sm:right-auto">
      <p>
        Este site não usa cookies de publicidade ou rastreamento. Seus dados só são tratados para atender você na compra do imóvel.{' '}
        <Link to="/privacidade" className="text-[color:var(--ov-gold-2)] underline">
          Política de privacidade
        </Link>
      </p>
      <button type="button" onClick={close} className="mt-2 rounded-full bg-[color:var(--ov-gold)] px-4 py-1.5 font-semibold text-[#14110c]">
        Entendi
      </button>
    </div>
  );
}
