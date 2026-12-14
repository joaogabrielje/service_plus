import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAuth } from "@/lib/authz"
import { deskCloseSchema, parseJson } from "@/lib/validation"
import { isQueueManager } from "@/lib/queue-scope"

// Fechar o guichê. O atendente fecha o próprio; o gestor pode liberar o local de outra pessoa
// (por exemplo, quando alguém esqueceu aberto ou escolheu o local errado).
export async function POST(request: Request) {
  const auth = await requireAuth({ org: true })
  if (!auth.ok) return auth.response
  const { ctx } = auth
  const orgId = ctx.orgId
  if (!orgId) return NextResponse.json({ error: "Usuário não vinculado a uma empresa" }, { status: 403 })

  const parsed = await parseJson(request, deskCloseSchema)
  if (!parsed.ok) return parsed.response
  const { deskId } = parsed.data

  try {
    if (deskId) {
      const desk = await prisma.serviceDesk.findUnique({ where: { id: deskId }, select: { orgId: true, openedById: true } })
      if (!desk || desk.orgId !== orgId) return NextResponse.json({ error: "Local não encontrado" }, { status: 404 })
      if (desk.openedById !== ctx.userId && !isQueueManager(ctx)) {
        return NextResponse.json({ error: "Só o gestor libera o local de outra pessoa" }, { status: 403 })
      }
      await prisma.serviceDesk.updateMany({ where: { id: deskId }, data: { openedById: null, openedAt: null, serviceIds: [] } })
    } else {
      await prisma.serviceDesk.updateMany({
        where: { orgId, openedById: ctx.userId },
        data: { openedById: null, openedAt: null, serviceIds: [] },
      })
    }
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error("Error closing desk:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao fechar o guichê" }, { status: 500 })
  }
}
