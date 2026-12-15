-- Plano da empresa e fim do período de teste.
-- Só acrescenta duas colunas que aceitam vazio; nenhum dado existente é alterado ou apagado.
-- Empresas que já existem ficam sem plano, ou seja, sem limites.

-- AlterTable
ALTER TABLE "organizations" ADD COLUMN "plan" VARCHAR(20),
ADD COLUMN "trial_ends_at" TIMESTAMPTZ(6);
