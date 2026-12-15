import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { companySignupSchema, parseJson } from "@/lib/validation"
import { slugify } from "@/lib/organization-form"
import { validarCNPJ } from "@/utils/validateCnpj"
import { DEFAULT_PLAN, getPlan } from "@/lib/plans"

// Cadastro de empresa pelo próprio cliente: cria a conta, a empresa no plano de teste e
// deixa a pessoa como administradora. Depois ela entra e configura serviços e locais.
export async function POST(request: Request) {
  const parsed = await parseJson(request, companySignupSchema)
  if (!parsed.ok) return parsed.response
  const data = parsed.data

  // Robô preencheu o campo escondido: responde como sucesso e não cria nada.
  if (data.website) return NextResponse.json({ ok: true }, { status: 201 })

  const cnpj = data.cnpj.replace(/\D/g, "")
  if (!validarCNPJ(cnpj)) return NextResponse.json({ error: "CNPJ inválido" }, { status: 400 })

  try {
    const [existingUser, existingOrg] = await Promise.all([
      prisma.user.findFirst({ where: { email: { equals: data.email, mode: "insensitive" } }, select: { id: true } }),
      prisma.organization.findUnique({ where: { cnpj }, select: { id: true } }),
    ])
    if (existingUser) {
      return NextResponse.json({ error: "Já existe uma conta com este e-mail. Entre com ela." }, { status: 409 })
    }
    if (existingOrg) {
      return NextResponse.json(
        { error: "Esta empresa já está cadastrada. Peça acesso ao administrador dela." },
        { status: 409 },
      )
    }

    const plan = getPlan(DEFAULT_PLAN)
    const trialEndsAt = new Date(Date.now() + (plan.trialDays ?? 14) * 86400000)
    const base = slugify(data.companyName) || "empresa"
    const slugTaken = await prisma.organization.findUnique({ where: { slug: base }, select: { id: true } })
    const slug = slugTaken ? `${base}-${cnpj.slice(-4)}` : base
    const password = await bcrypt.hash(data.password, 12)

    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { name: data.name, email: data.email, password, status: "ACTIVE" },
        select: { id: true, email: true },
      })
      const org = await tx.organization.create({
        data: {
          name: data.companyName,
          cnpj,
          slug,
          address: "",
          city: data.city,
          state: data.state?.toUpperCase() ?? null,
          phone: data.phone,
          email: data.email,
          plan: plan.id,
          trialEndsAt,
        },
        select: { id: true, name: true, trialEndsAt: true },
      })
      await tx.membership.create({ data: { userId: user.id, orgId: org.id, role: "ADMIN", status: "ACTIVE" } })
      return { user, org }
    })

    return NextResponse.json({ ok: true, organization: result.org }, { status: 201 })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "Empresa ou e-mail já cadastrado" }, { status: 409 })
    }
    console.error("Company signup error:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao criar a empresa. Tente novamente." }, { status: 500 })
  }
}
