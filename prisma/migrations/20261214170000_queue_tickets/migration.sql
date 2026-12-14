-- Senhas numeradas na fila (ex.: A012) e chamada no painel da recepção.
-- Só acrescenta colunas e libera o cliente cadastrado como opcional; não mexe nos dados existentes.

-- A senha pode ser entregue a quem ainda não tem cadastro.
ALTER TABLE "queue" ALTER COLUMN "customer_id" DROP NOT NULL;

ALTER TABLE "queue"
  ADD COLUMN "visitor_name" VARCHAR(120),
  ADD COLUMN "ticket_code" VARCHAR(10),
  ADD COLUMN "ticket_number" INTEGER,
  ADD COLUMN "ticket_date" DATE,
  ADD COLUMN "called_at" TIMESTAMPTZ(6),
  ADD COLUMN "counter" VARCHAR(30);

-- Uma senha não se repete na mesma empresa no mesmo dia.
CREATE UNIQUE INDEX "queue_org_id_ticket_date_ticket_code_key" ON "queue"("org_id", "ticket_date", "ticket_code");
