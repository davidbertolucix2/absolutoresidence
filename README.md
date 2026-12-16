# Absoluto Residence

Landing page + área do corretor do **Absoluto Residence** (YES Construtora · Porto Belo/SC).

- Site: `/` — hero full screen com parallax, conceito, lazer em rolagem horizontal, **escolha do andar e da unidade** (fachada interativa → planta do pavimento → planta da unidade, valor e simulação), tipologias, tabela de vendas, localização.
- Área do corretor: `/entrar` → `/membros` (cadastro aberto) e `/admin` (gestão).
- Botão **Fazer proposta** (hero, menu e cada unidade) leva para `/membros/propostas?unidade=XXX`; quem não tem conta cria na hora e volta direto para a proposta.

## Dados

- Unidades, áreas, boxes e valores: `src/data/units.ts` (tabela de vendas 11/2026, atualizada em 04/11/2026). Unidade fora da tabela = vendida.
- Fluxos de pagamento: `src/data/payment.ts` (à vista, entrada + 72x, entrada + mensais + reforços, personalizado; correção CUB/SC).
- Contrato: `src/comercial/contracts.ts` — muda conforme a unidade (andar, tipologia, área, box, loft/mezanino) e o fluxo escolhido (cláusula de preço e pagamento).
- Comissão: 8% do valor de venda (`COMMISSION_RATE` em `src/data/units.ts`).
- Imagens e plantas: `public/img` e `public/plantas` (pasta “Absoluto Residence SC” do Drive).

Para atualizar a tabela, edite a lista `AVAILABLE` em `src/data/units.ts`.

## Área do corretor

> **Modo demonstração ligado** (`DEMO_MODE` em `src/comercial/auth.ts`): `/admin` e `/membros` abrem direto, sem login, com acesso total. Para voltar a exigir login, troque para `false`.

Base: área de membros da Lume, adaptada para imóveis.

- Cadastro aberto (nome, e-mail, senha, WhatsApp, CRECI). Conta já entra aprovada; a gestão pode bloquear.
- Clientes (CRM): dados do comprador para o contrato, etapas (lead → visita → proposta → fechado), follow-up de 7 dias.
- Propostas: empreendimento (Absoluto ou Prime) + cliente + unidade + fluxo **em reais** (entrada, reforços, chaves e desconto em R$; as mensais recebem o saldo e os centavos vão para a última parcela, então a soma fecha exatamente). Ao enviar, a proposta vai para o CRM da construtora.
- Reserva: o corretor vê só o termo de reserva (qualificação das partes + texto da reserva + assinatura). Depois da assinatura abre o Pix de R$ 1.000 (QR Code + copia e cola, botão Compartilhar) para Marcio Hasan. O contrato completo não aparece para o corretor.
- CRM da gestão (`/admin/propostas`): funil por etapa (Nova → Em análise → Aprovada → Contrato enviado → Venda fechada / Perdida), filtro por empreendimento, busca, alertas de proposta parada, confirmação do sinal Pix, histórico com anotações, WhatsApp do cliente/corretor e **espelho do contrato** (unidade + fluxo em cima, cláusulas, assinatura da reserva), com impressão/PDF só aqui.
- Material de divulgação (`/membros/material`): pastas do Drive (etapas da obra, perspectivas, plantas, posts, portfólio/vídeos), destaques e atualizações da obra. As pastas são lidas ao vivo do Drive por `api/drive-folders.js` (reativado) (cache de 5 min): toda pasta nova dentro de “Absoluto Residence SC” aparece sozinha. Descrições, capas, destaques e atualizações em `src/data/materials.ts`. Opcional: `GOOGLE_API_KEY` na Vercel para usar a API oficial do Drive.
- Gestão (`admin`): corretores, comissões (lote semanal), dados da construtora para o contrato, backup JSON.

Os dados ficam no `localStorage` do navegador (como na Lume). Para centralizar entre aparelhos é preciso um banco (ex.: Supabase ou Vercel KV).

Login da gestão: o mesmo da Lume (`src/comercial/auth.ts`). Troque a senha antes de divulgar.

## Site YES Construtora

- `/` site institucional da YES; `/absoluto` (+ `/absoluto/projeto`, `/lazer`, `/unidades`, `/localizacao`) landing do Absoluto; `/prime` e os próximos lançamentos usam a página padrão.
- Novo empreendimento: incluir em `src/data/developments.ts` (aparece no site, no seletor de proposta e no CRM).
- WhatsApp comercial: +55 51 99779-8693 (botão flutuante em todas as páginas públicas).

## Tabela de vendas ao vivo e automação (sem IA)

`api/tables.js` guarda preço e situação de cada unidade no Redis. `/admin/tabela`: edição por unidade, reajuste %, correção pelo CUB/SC, importação de CSV e histórico.
A situação muda sozinha pelo CRM (reserva assinada → reservado; venda fechada → vendido; perdida/excluída → disponível).
Valorização automática: `api/cron.js` (Vercel Cron, dia 1º às 06h de Brasília) aplica o % configurado. Opcional: `CRON_SECRET`.

## Assinatura eletrônica (D4Sign e DocuSign)

`api/sign.js` gera o PDF do contrato (modelo YES), envia e acompanha; `api/sign-webhook.js` recebe o retorno e marca o contrato como assinado no CRM.
- D4Sign: `D4SIGN_TOKEN_API`, `D4SIGN_CRYPT_KEY`, `D4SIGN_SAFE_UUID` (opcional `D4SIGN_ENV=sandbox`).
- DocuSign: `DOCUSIGN_INTEGRATION_KEY`, `DOCUSIGN_USER_ID`, `DOCUSIGN_ACCOUNT_ID`, `DOCUSIGN_PRIVATE_KEY` (opcional `DOCUSIGN_ENV=demo`); dar consentimento ao app uma vez.
- Opcional: `SIGN_WEBHOOK_SECRET`.

## CRM online (propostas em qualquer aparelho)

`api/crm.js` guarda as propostas num Redis (Upstash ou Vercel KV). Na Vercel:

1. Storage → criar banco **Upstash Redis** (gratuito) e conectar ao projeto: cria `KV_REST_API_URL` e `KV_REST_API_TOKEN`.
2. Settings → Environment Variables → `CRM_ADMIN_KEY` = senha que a gestão digita uma vez em `/admin/propostas`.
3. Redeploy.

Sem essas variáveis tudo continua funcionando no navegador e a tela mostra “Modo local”.

Chave Pix do sinal: Gestão → Empresa (ou fixe em `DEFAULT_COMPANY`, `src/comercial/seed.ts`, para valer em todos os aparelhos).

## Rodar

```bash
npm install
npm run dev
```

## Deploy

Vercel → importar o repositório → Framework Vite → Build `npm run build` → Output `dist`.
Variável opcional: `VITE_SITE_URL=https://absolutoresidence.vercel.app`.
