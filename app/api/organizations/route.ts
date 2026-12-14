import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAuth } from "@/lib/authz"
import { parseOrganizationForm } from "@/lib/organization-form"

export async function GET() {
  const auth = await requireAuth({ org: true, roles: ["ADMIN", "OWNER"] })
  if (!auth.ok) return auth.response
  const { ctx } = auth

  try {
    const organizations = await prisma.organization.findMany({
      where: {
        isDeleted: false,
        status: "ACTIVE",
        ...(ctx.role === "OWNER" ? {} : { id: ctx.orgId! }),
      },
      select: {
        id: true,
        name: true,
        slug: true,
        cnpj: true,
        city: true,
        status: true,
        createdAt: true,
        _count: { select: { memberships: { where: { isDeleted: false, status: "ACTIVE" } } } },
      },
      orderBy: { name: "asc" },
    })
    return NextResponse.json({
      organizations: organizations.map(({ _count, ...org }) => ({ ...org, userCount: _count.memberships })),
    })
  } catch (error) {
    console.error("Error fetching organizations:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao buscar empresas" }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const auth = await requireAuth({ roles: ["OWNER"] })
  if (!auth.ok) return auth.response

  try {
    const parsed = parseOrganizationForm(await request.formData())
    if (!parsed.ok) return parsed.response

    const exists = await prisma.organization.findFirst({
      where: { OR: [{ cnpj: parsed.data.cnpj }, { slug: parsed.data.slug }] },
      select: { cnpj: true },
    })
    if (exists) {
      const msg = exists.cnpj === parsed.data.cnpj ? "CNPJ já cadastrado" : "Já existe uma empresa com este nome"
      return NextResponse.json({ error: msg }, { status: 400 })
    }

    const org = await prisma.organization.create({ data: { ...parsed.data, logoUrl: null } })
    return NextResponse.json(org, { status: 201 })
  } catch (error) {
    console.error("Error creating organization:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao criar empresa" }, { status: 500 })
  }
}
