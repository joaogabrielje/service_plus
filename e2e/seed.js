// Cria os dados fixos dos testes no navegador. Só para banco de TESTE vazio (CI ou local).
// Recusa rodar se o banco parecer de produção.
const { PrismaClient } = require("@prisma/client")
const bcrypt = require("bcryptjs")

const url = process.env.DATABASE_URL || ""
if (!/localhost|127\.0\.0\.1|host=\/tmp/.test(url) && process.env.E2E_ALLOW_SEED !== "1") {
  console.error("Seed de teste recusado: DATABASE_URL não é local.")
  process.exit(1)
}

const PASSWORD = "senha-e2e-123"

async function main() {
  const prisma = new PrismaClient()
  try {
    const hash = await bcrypt.hash(PASSWORD, 10)
    const org = await prisma.organization.upsert({
      where: { cnpj: "45723174000110" },
      update: {},
      create: { name: "Empresa E2E", cnpj: "45723174000110", address: "", slug: "empresa-e2e" },
    })
    const people = [
      { email: "admin@e2e.test", name: "Gestora E2E", role: "ADMIN" },
      { email: "atendente@e2e.test", name: "Atendente E2E", role: "EMPLOYEE" },
    ]
    for (const p of people) {
      const user = await prisma.user.upsert({
        where: { email: p.email },
        update: { password: hash, status: "ACTIVE" },
        create: { email: p.email, name: p.name, password: hash, status: "ACTIVE", emailVerified: new Date() },
      })
      await prisma.membership.upsert({
        where: { userId_orgId: { userId: user.id, orgId: org.id } },
        update: { role: p.role, status: "ACTIVE", isDeleted: false },
        create: { userId: user.id, orgId: org.id, role: p.role, status: "ACTIVE" },
      })
    }
    console.log("Seed E2E pronto")
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
