# Attendance Hub - Gestão de filas e senhas

Sistema SaaS de filas e senhas para clínicas, órgãos públicos e atendimento ao público, feito com Next.js, TypeScript, Tailwind CSS e Prisma.

## Funcionalidades

- **Senhas por serviço**: cada setor tem sua sigla e numeração do dia (TR001, PS002).
- **Prioridade legal**: ordem conforme a Lei 10.048/2000 e o Estatuto da Pessoa Idosa (`lib/priority.ts`).
- **Encaminhamento** entre setores ou direto para um profissional, com histórico de etapas.
- **Telas por papel**: recepção, atendimento e gestão.
- **Guichês, salas e consultórios** cadastrados pelo gestor, um atendente por local.
- **Painel de TV** com voz e sem nomes (`/painel`).
- **Relatório da fila**: espera, atendimento, desistências e horários de pico.
- Atendimentos, clientes, usuários, convites e troca de senha por e-mail.

O que falta para vender está em [`docs/roadmap-venda.md`](docs/roadmap-venda.md).

## 🛠️ Tecnologias

- **Next.js 14** - Framework React com App Router
- **TypeScript** - Tipagem estática
- **Tailwind CSS** - Estilização utilitária
- **Prisma** - ORM para PostgreSQL
- **NextAuth.js** - Autenticação
- **Shadcn/ui** - Componentes de interface
- **Date-fns** - Manipulação de datas

## 📦 Instalação

1. Clone o repositório e instale as dependências: `npm install` (já roda `prisma generate`).
2. Copie `.env.example` para `.env` e preencha:
   - `DATABASE_URL`, `NEXTAUTH_URL`, `NEXTAUTH_SECRET` (obrigatórias)
   - `RESEND_API_KEY` e `RESEND_FROM` para os e-mails de convite e de "esqueci a senha"
   - `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` se quiser login com Google
3. Aplique as migrações: `npx prisma migrate deploy` (em produção, faça backup do banco antes).
4. Crie o proprietário da plataforma (uma vez):
   `OWNER_EMAIL=voce@empresa.com OWNER_PASSWORD='uma-senha-longa' OWNER_ORG_ID=<id-da-empresa> node scripts/create-owner.js`
5. Inicie: `npm run dev`

## 👥 Papéis

- **Proprietário (OWNER)**: administra a plataforma. Só é criado pelo script acima, nunca pela tela.
- **Administrador (ADMIN)**: gerencia a própria empresa, convida pessoas e aprova pedidos de acesso.
- **Funcionário (EMPLOYEE)**: registra atendimentos e usa a fila.
- **Externo (EXTERNAL)**: acesso limitado aos próprios registros.

Quem se cadastra pela tela pública não entra em empresa nenhuma: pede acesso pelo CNPJ em `/external` ou recebe convite de um administrador.

## 🗄️ Estrutura do Banco

O sistema utiliza as seguintes tabelas:

- **users** - Dados dos usuários
- **organizations** - Organizações/empresas
- **memberships** - Relacionamento usuário-organização
- **attendance** - Registros de entrada e saída

## 📱 Como Usar

1. Acesse a landing page e clique em "Começar Grátis"
2. Crie sua conta ou faça login
3. No dashboard, registre sua entrada clicando em "Agora" no campo de entrada
4. Ao final do expediente, registre sua saída
5. Visualize suas estatísticas e histórico de atendimentos

## 🔧 Scripts Disponíveis

- `npm run dev` - Inicia o servidor de desenvolvimento
- `npm run build` - Gera build de produção
- `npm run start` - Inicia servidor de produção
- `npm run db:generate` - Gera cliente Prisma
- `npm run lint` - Verifica o código
- `npm run typecheck` - Checa os tipos
- `npm test` - Roda os testes de permissão e validação
- `npm run test:e2e` - Testes no navegador (Playwright). Rodam no CI; para rodar local, veja `playwright.config.ts`
- `npm run db:studio` - Abre Prisma Studio

## 📄 Licença

Este projeto está sob a licença MIT.

## Monitoramento

`GET /api/health` responde 200 quando o site e o banco respondem e 503 quando o banco não responde. Aponte um monitor de queda (UptimeRobot, Better Stack) para essa rota.

Alerta de erros: crie um projeto Next.js no Sentry e coloque a chave (DSN) em `SENTRY_DSN` e `NEXT_PUBLIC_SENTRY_DSN` na Vercel. Sem a chave o Sentry fica desligado. Para mapas de código legíveis nos erros, defina também `SENTRY_ORG`, `SENTRY_PROJECT` e `SENTRY_AUTH_TOKEN`.

## Planos e cadastro de empresa

Empresas novas se cadastram em `/auth/criar-empresa` e ganham 14 dias de teste. Os limites de cada plano ficam em `lib/plans.ts`. O dono da plataforma (papel OWNER) troca o plano de uma empresa na tela de edição dela. Empresas criadas antes disso ficam sem plano e sem limite.
