# O que falta para vender o Attendance Hub

Atualizado em 15/12/2026. Dividido por dificuldade de execução.

## Fácil (feito em 15/12/2026)

- Tabela de guichês, salas e consultórios criada no banco de produção.
- Site e README falam do produto certo (filas e senhas), sem depoimentos inventados nem promessas sem prova.
- Páginas de Termos de uso (`/termos`) e Política de privacidade (`/privacidade`), com aviso no cadastro.
- Relatório da fila para gestores: espera média e máxima, atendimento médio, desistências, por serviço e por horário.
- Estrutura de planos (`lib/plans.ts`) e seção de planos no site, com preço "sob consulta" até definir.
- Verificação de saúde em `/api/health` para um monitor de queda.

## Médio

Feito:

- Cadastro de empresa pelo próprio cliente (`/auth/criar-empresa`), com 14 dias de teste e aviso no painel.
- Plano gravado na empresa e limites aplicados (serviços, atendentes, locais). O dono da plataforma troca o plano na tela da empresa. Empresas antigas, sem plano, seguem sem limite.
- Exportar o relatório da fila em planilha (CSV que abre no Excel).
- Alerta de erros com Sentry, pronto para ligar: só falta a chave (`SENTRY_DSN` e `NEXT_PUBLIC_SENTRY_DSN`).
- Teste automático em navegador (Playwright) no CI: site público, login, cadastro de empresa, emitir e chamar senha, painel sem nomes e bloqueio do relatório para atendente.

Depende do dono, quando decidir vender:

- Hospedagem paga: Vercel Pro (o plano grátis não permite uso comercial) e Neon pago (banco não dorme e tem restauração por data).
- Preencher razão social, CNPJ, e-mail de contato e encarregado (variáveis `NEXT_PUBLIC_*`) e revisar os termos com advogado.
- Ligar o monitor de queda (UptimeRobot ou similar em `/api/health`) e criar o projeto no Sentry.

## Difícil

- Cobrança recorrente com Pix, boleto e cartão (Asaas, Mercado Pago ou Stripe), com aviso e suspensão por falta de pagamento e nota fiscal.
- Totem de autoatendimento com impressão de senha em impressora térmica.
- Aviso por WhatsApp ou SMS quando a senha estiver perto de ser chamada.
- Painel e telas em tempo real (sem consultar a cada 2 segundos).
- Várias unidades por empresa com gestão central.
- Agendamento com hora marcada entrando na mesma fila.

## Extremo

- Integração com sistemas de clínicas e hospitais (prontuário, padrões HL7/FHIR) e com o login gov.br para órgãos públicos.
- Funcionamento sem internet no local, com sincronização depois.
- Aplicativo de celular com senha virtual e acompanhamento da fila.
- Alta disponibilidade com SLA em contrato, certificação de segurança e auditoria de LGPD.
- Previsão de espera e de equipe necessária a partir do histórico.
