import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { canAssignRole, canManageOrg, requireAuth, resolveOrgId } from "@/lib/authz"
import { membershipCreateSchema, membershipUpdateSchema, parseJson } from "@/lib/validation"
import { planLimitError } from "@/lib/plan-limits"

const MANAGERS = ["ADMIN", "OWNER"] as const

// Vincular usuário a empresa (ADMIN na própria empresa; OWNER em qualquer uma).
export async function POST(request: Request) {
  const auth = await requireAuth({ org: true, roles: MANAGERS })
  if (!auth.ok) return auth.response
  const parsed = await parseJson(request, membershipCreateSchema)
  if (!parsed.ok) return parsed.response

  const { userId, role } = parsed.data
  const orgId = resolveOrgId(auth.ctx, parsed.data.orgId)
  if (!orgId || !canManageOrg(auth.ctx, orgId)) {
    return NextResponse.json({ error: "Sem permissão para esta empresa" }, { status: 403 })
  }
  if (!canAssignRole(auth.ctx, role)) {
    return NextResponse.json({ error: "Função inválida" }, { status: 400 })
  }

  try {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } })
    if (!user) return NextResponse.json({ error: "Usuário não encontrado" }, { status: 404 })

    const exists = await prisma.membership.findUnique({ where: { userId_orgId: { userId, orgId } } })
    if (exists && !exists.isDeleted && exists.status === "ACTIVE") {
      return NextResponse.json({ error: "Usuário já vinculado à empresa" }, { status: 400 })
    }
    const limit = await planLimitError(orgId, "attendants")
    if (limit) return NextResponse.json({ error: limit }, { status: 403 })
    const membership = exists
      ? await prisma.membership.update({
          where: { id: exists.id },
          data: { role, status: "ACTIVE", isDeleted: false },
        })
      : await prisma.membership.create({ data: { userId, orgId, role, status: "ACTIVE" } })
    return NextResponse.json({ membership }, { status: 201 })
  } catch (error) {
    console.error("Error creating membership:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao vincular usuário" }, { status: 500 })
  }
}

// Listar vínculos da empresa (ADMIN a própria; OWNER qualquer uma via ?orgId=).
export async function GET(request: Request) {
  const auth = await requireAuth({ org: true, roles: MANAGERS })
  if (!auth.ok) return auth.response

  const orgId = resolveOrgId(auth.ctx, new URL(request.url).searchParams.get("orgId"))
  if (!orgId || !canManageOrg(auth.ctx, orgId)) {
    return NextResponse.json({ error: "Sem permissão para esta empresa" }, { status: 403 })
  }

  try {
    const memberships = await prisma.membership.findMany({
      where: { orgId, isDeleted: false },
      include: {
        user: { select: { id: true, name: true, email: true, status: true } },
        organization: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: "asc" },
    })
    return NextResponse.json({ memberships })
  } catch (error) {
    console.error("Error listing memberships:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao listar vínculos" }, { status: 500 })
  }
}

// Editar papel/status de um vínculo.
export async function PATCH(request: Request) {
  const auth = await requireAuth({ org: true, roles: MANAGERS })
  if (!auth.ok) return auth.response
  const parsed = await parseJson(request, membershipUpdateSchema)
  if (!parsed.ok) return parsed.response

  const { userId, role, status } = parsed.data
  const orgId = resolveOrgId(auth.ctx, parsed.data.orgId)
  if (!orgId || !canManageOrg(auth.ctx, orgId)) {
    return NextResponse.json({ error: "Sem permissão para esta empresa" }, { status: 403 })
  }
  if (role && !canAssignRole(auth.ctx, role)) {
    return NextResponse.json({ error: "Função inválida" }, { status: 400 })
  }
  if (userId === auth.ctx.userId) {
    return NextResponse.json({ error: "Você não pode alterar o próprio vínculo" }, { status: 400 })
  }

  try {
    const existing = await prisma.membership.findUnique({ where: { userId_orgId: { userId, orgId } } })
    if (!existing || existing.isDeleted) {
      return NextResponse.json({ error: "Vínculo não encontrado" }, { status: 404 })
    }
    if (existing.role === "OWNER") {
      return NextResponse.json({ error: "O vínculo do proprietário não pode ser alterado aqui" }, { status: 403 })
    }
    const updated = await prisma.membership.update({
      where: { id: existing.id },
      data: { ...(role ? { role } : {}), ...(status ? { status } : {}) },
    })
    return NextResponse.json({ updated })
  } catch (error) {
    console.error("Error updating membership:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao editar vínculo" }, { status: 500 })
  }
}

// Exclusão lógica do vínculo.
export async function DELETE(request: Request) {
  const auth = await requireAuth({ org: true, roles: MANAGERS })
  if (!auth.ok) return auth.response

  const params = new URL(request.url).searchParams
  const userId = params.get("userId")
  const orgId = resolveOrgId(auth.ctx, params.get("orgId"))
  if (!userId || !orgId) return NextResponse.json({ error: "IDs obrigatórios" }, { status: 400 })
  if (!canManageOrg(auth.ctx, orgId)) {
    return NextResponse.json({ error: "Sem permissão para esta empresa" }, { status: 403 })
  }
  if (userId === auth.ctx.userId) {
    return NextResponse.json({ error: "Você não pode remover o próprio vínculo" }, { status: 400 })
  }

  try {
    const existing = await prisma.membership.findUnique({ where: { userId_orgId: { userId, orgId } } })
    if (!existing || existing.isDeleted) {
      return NextResponse.json({ error: "Vínculo não encontrado" }, { status: 404 })
    }
    if (existing.role === "OWNER") {
      return NextResponse.json({ error: "O vínculo do proprietário não pode ser removido aqui" }, { status: 403 })
    }
    await prisma.membership.update({
      where: { id: existing.id },
      data: { status: "INACTIVE", isDeleted: true },
    })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error deleting membership:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao desvincular" }, { status: 500 })
  }
}
