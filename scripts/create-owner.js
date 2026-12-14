// Cria (ou promove) o administrador da plataforma (papel OWNER).
// Uso: OWNER_EMAIL=voce@empresa.com OWNER_PASSWORD='senha-forte' OWNER_ORG_ID=<id da empresa> node scripts/create-owner.js
// A senha não é exibida nem gravada em log.
const { PrismaClient } = require("@prisma/client")
const bcrypt = require("bcryptjs")

async function main() {
  const email = (process.env.OWNER_EMAIL || "").trim().toLowerCase()
  const password = process.env.OWNER_PASSWORD || ""
  const orgId = (process.env.OWNER_ORG_ID || "").trim()
  const name = process.env.OWNER_NAME || "Administrador da plataforma"

  if (!email || !orgId) throw new Error("Defina OWNER_EMAIL e OWNER_ORG_ID.")
  if (password.length < 12) throw new Error("OWNER_PASSWORD precisa ter pelo menos 12 caracteres.")

  const prisma = new PrismaClient()
  try {
    const org = await prisma.organization.findUnique({ where: { id: orgId } })
    if (!org) throw new Error("Empresa não encontrada para OWNER_ORG_ID.")

    const hashed = await bcrypt.hash(password, 12)
    const user = await prisma.user.upsert({
      where: { email },
      update: { password: hashed, status: "ACTIVE" },
      create: { name, email, password: hashed, status: "ACTIVE", emailVerified: new Date() },
    })
    await prisma.membership.upsert({
      where: { userId_orgId: { userId: user.id, orgId } },
      update: { role: "OWNER", status: "ACTIVE", isDeleted: false },
      create: { userId: user.id, orgId, role: "OWNER", status: "ACTIVE" },
    })
    console.log(`OWNER pronto: ${email} na empresa ${org.name}`)
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((err) => {
  console.error(err.message)
  process.exit(1)
})
