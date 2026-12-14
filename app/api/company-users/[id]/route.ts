import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { canAssignRole, requireAuth, type AuthContext } from "@/lib/authz"
import { companyUserUpdateSchema, parseJson } from "@/lib/validation"

const MANAGERS = ["ADMIN", "OWNER"] as const

/** Vínculo do usuário alvo na empresa de quem chama (ADMIN) ou em qualquer empresa (OWNER). */
async function findTargetMemberships(ctx: AuthContext, targetUserId: string) {
  return prisma.membership.findMany({
    where: {
      userId: targetUserId,
      isDeleted: false,
      ...(ctx.role === "OWNER" ? {} : { orgId: ctx.orgId ?? "__none__" }),
    },
  })
}

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth({ org: true, roles: MANAGERS })
  if (!auth.ok) return auth.response
  const { ctx } = auth

  const parsed = await parseJson(request, companyUserUpdateSchema)
  if (!parsed.ok) return parsed.response
  const { status, role } = parsed.data

  if (params.id === ctx.userId) {
    return NextResponse.json({ error: "Você não pode alterar o próprio usuário aqui" }, { status: 400 })
  }

  try {
    const memberships = await findTargetMemberships(ctx, params.id)
    if (ctx.role !== "OWNER" && memberships.length === 0) {
      return NextResponse.json({ error: "Usuário não encontrado na sua empresa" }, { status: 404 })
    }
    if (memberships.some((m) => m.role === "OWNER")) {
      return NextResponse.json({ error: "O proprietário não pode ser alterado aqui" }, { status: 403 })
    }

    if (status) {
      if (ctx.role === "OWNER") {
        // OWNER ativa/desativa a conta inteira.
        await prisma.user.update({ where: { id: params.id }, data: { status } })
      } else {
        // ADMIN só ativa/desativa o vínculo com a própria empresa.
        await prisma.membership.updateMany({
          where: { userId: params.id, orgId: ctx.orgId!, isDeleted: false },
          data: { status },
        })
      }
    }

    if (role) {
      if (!canAssignRole(ctx, role)) return NextResponse.json({ error: "Função inválida" }, { status: 400 })
      await prisma.membership.updateMany({
        where: { id: { in: memberships.map((m) => m.id) } },
        data: { role },
      })
    }

    return NextResponse.json({ message: "Usuário atualizado com sucesso" })
  } catch (error) {
    console.error("Error updating user:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth({ org: true, roles: MANAGERS })
  if (!auth.ok) return auth.response
  const { ctx } = auth

  if (params.id === ctx.userId) {
    return NextResponse.json({ error: "Não é possível excluir seu próprio usuário" }, { status: 400 })
  }

  try {
    const memberships = await findTargetMemberships(ctx, params.id)
    if (ctx.role !== "OWNER" && memberships.length === 0) {
      return NextResponse.json({ error: "Usuário não encontrado na sua empresa" }, { status: 404 })
    }
    if (memberships.some((m) => m.role === "OWNER")) {
      return NextResponse.json({ error: "O proprietário não pode ser removido aqui" }, { status: 403 })
    }

    if (ctx.role === "OWNER") {
      await prisma.user.update({ where: { id: params.id }, data: { status: "INACTIVE" } })
      await prisma.membership.updateMany({
        where: { userId: params.id },
        data: { isDeleted: true, status: "INACTIVE" },
      })
    } else {
      await prisma.membership.updateMany({
        where: { userId: params.id, orgId: ctx.orgId! },
        data: { isDeleted: true, status: "INACTIVE" },
      })
    }
    return NextResponse.json({ message: "Usuário removido com sucesso" })
  } catch (error) {
    console.error("Error deleting user:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
