-- Transforma memberships.role (texto livre) em enum.
-- Valores antigos: "USER" e qualquer valor desconhecido viram "EMPLOYEE".

-- CreateEnum
CREATE TYPE "MembershipRole" AS ENUM ('OWNER', 'ADMIN', 'EMPLOYEE', 'EXTERNAL');

-- Normaliza dados existentes
UPDATE "memberships" SET "role" = UPPER(TRIM("role"));
UPDATE "memberships" SET "role" = 'EMPLOYEE'
  WHERE "role" NOT IN ('OWNER', 'ADMIN', 'EMPLOYEE', 'EXTERNAL');

-- AlterTable
ALTER TABLE "memberships"
  ALTER COLUMN "role" TYPE "MembershipRole" USING ("role"::"MembershipRole"),
  ALTER COLUMN "role" SET DEFAULT 'EMPLOYEE';
