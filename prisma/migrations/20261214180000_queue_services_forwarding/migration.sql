-- Serviços (setores) com sigla própria, atendentes por serviço, encaminhamento de senhas
-- e motivo da prioridade legal. Só acrescenta tabelas e colunas; nenhum dado existente é apagado.

-- AlterTable
ALTER TABLE "queue" ADD COLUMN     "priority_reason" VARCHAR(30),
ADD COLUMN     "queued_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "service_id" TEXT,
ADD COLUMN     "target_user_id" TEXT,
ADD COLUMN     "ticket_prefix" VARCHAR(4);

-- CreateTable
CREATE TABLE "service" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "org_id" TEXT NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "prefix" VARCHAR(4) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "service_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_attendant" (
    "service_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "service_attendant_pkey" PRIMARY KEY ("service_id","user_id")
);

-- CreateTable
CREATE TABLE "queue_step" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "queue_id" TEXT NOT NULL,
    "action" VARCHAR(20) NOT NULL,
    "service_id" TEXT,
    "target_user_id" TEXT,
    "actor_id" TEXT,
    "note" VARCHAR(200),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "queue_step_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "service_org_id_prefix_key" ON "service"("org_id", "prefix");

-- CreateIndex
CREATE INDEX "service_attendant_user_id_idx" ON "service_attendant"("user_id");

-- CreateIndex
CREATE INDEX "queue_step_queue_id_created_at_idx" ON "queue_step"("queue_id", "created_at");

-- CreateIndex
CREATE INDEX "queue_org_id_status_service_id_idx" ON "queue"("org_id", "status", "service_id");

-- AddForeignKey
ALTER TABLE "queue" ADD CONSTRAINT "queue_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "service"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "queue" ADD CONSTRAINT "queue_target_user_id_fkey" FOREIGN KEY ("target_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service" ADD CONSTRAINT "service_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_attendant" ADD CONSTRAINT "service_attendant_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "service"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_attendant" ADD CONSTRAINT "service_attendant_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "queue_step" ADD CONSTRAINT "queue_step_queue_id_fkey" FOREIGN KEY ("queue_id") REFERENCES "queue"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "queue_step" ADD CONSTRAINT "queue_step_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "service"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "queue_step" ADD CONSTRAINT "queue_step_target_user_id_fkey" FOREIGN KEY ("target_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "queue_step" ADD CONSTRAINT "queue_step_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Senhas que já existem continuam iguais: a posição na fila é a hora de chegada,
-- a sigla é a letra do código (A ou P) e o tipo antigo vira motivo da prioridade.
UPDATE "queue" SET "queued_at" = "created_at";
UPDATE "queue" SET "ticket_prefix" = regexp_replace("ticket_code", '[0-9]+$', '') WHERE "ticket_code" IS NOT NULL;
UPDATE "queue" SET "priority_reason" = 'URGENCIA' WHERE "priority" >= 10;
UPDATE "queue" SET "priority_reason" = 'PREFERENCIAL' WHERE "priority" >= 5 AND "priority" < 10;
