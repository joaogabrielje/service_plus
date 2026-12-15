-- Locais de atendimento (guichê, sala, mesa, consultório) cadastrados pelo gestor.
-- Só cria uma tabela nova; nenhum dado existente é alterado ou apagado.

-- CreateTable
CREATE TABLE "service_desk" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "org_id" TEXT NOT NULL,
    "name" VARCHAR(30) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "opened_by_id" TEXT,
    "opened_at" TIMESTAMPTZ(6),
    "service_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "service_desk_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "service_desk_opened_by_id_key" ON "service_desk"("opened_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "service_desk_org_id_name_key" ON "service_desk"("org_id", "name");

-- AddForeignKey
ALTER TABLE "service_desk" ADD CONSTRAINT "service_desk_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_desk" ADD CONSTRAINT "service_desk_opened_by_id_fkey" FOREIGN KEY ("opened_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

