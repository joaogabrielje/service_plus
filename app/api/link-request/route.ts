import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAuth } from "@/lib/authz"
import { linkRequestCreateSchema, parseJson } from "@/lib/validation"

// Minhas solicitações de vínculo (para a tela de acesso externo).
export async function GET() {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response

  const requests = await prisma.organizationLinkRequest.findMany({
    where: { userId: auth.ctx.userId },
    select: {
      id: true,
      status: true,
      createdAt: true,
      organization: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 20,
  })
  return NextResponse.json({ requests })
}

// Usuário logado pede para entrar numa empresa, informando o CNPJ dela.
export async function POST(request: Request) {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response

  const parsed = await parseJson(request, linkRequestCreateSchema)
  if (!parsed.ok) return parsed.response

  try {
    const digits = parsed.data.cnpj?.replace(/\D/g, "")
    const org = await prisma.organization.findFirst({
      where: {
        isDeleted: false,
        status: "ACTIVE",
        ...(parsed.data.orgId
          ? { id: parsed.data.orgId }
          : { OR: [{ cnpj: digits }, { cnpj: parsed.data.cnpj }] }),
      },
      select: { id: true, name: true },
    })
    if (!org) return NextResponse.json({ error: "Empresa não encontrada" }, { status: 404 })

    const member = await prisma.membership.findFirst({
      where: { userId: auth.ctx.userId, orgId: org.id, isDeleted: false, status: "ACTIVE" },
      select: { id: true },
    })
    if (member) return NextResponse.json({ error: "Você já faz parte desta empresa" }, { status: 409 })

    const existing = await prisma.organizationLinkRequest.findFirst({
      where: { userId: auth.ctx.userId, orgId: org.id, status: "PENDING" },
    })
    if (existing) return NextResponse.json({ error: "Solicitação já enviada" }, { status: 409 })

    const linkRequest = await prisma.organizationLinkRequest.create({
      data: { userId: auth.ctx.userId, orgId: org.id, status: "PENDING" },
      select: { id: true, status: true },
    })
    return NextResponse.json({ success: true, linkRequest, organization: org }, { status: 201 })
  } catch (error) {
    console.error("Error creating link request:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao enviar solicitação" }, { status: 500 })
  }
}
