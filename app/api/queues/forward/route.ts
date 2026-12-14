import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAuth } from "@/lib/authz"
import { parseJson, queueForwardSchema } from "@/lib/validation"
import { queueInclude, recordStep } from "@/lib/tickets"
import { canActOnItem, isQueueManager, myServiceIds } from "@/lib/queue-scope"
import { resolveDestination } from "@/lib/queue-destination"

// Encaminha a senha para a próxima etapa: outro serviço, um profissional, ou os dois.
// A senha continua com o mesmo código; entra no fim da fila de destino ou no começo
// (no começo do seu nível de prioridade, porque a ordem da lei vem antes).
export async function POST(request: Request) {
  const auth = await requireAuth({ org: true })
  if (!auth.ok) return auth.response
  const { ctx } = auth

  const parsed = await parseJson(request, queueForwardSchema)
  if (!parsed.ok) return parsed.response
  const { id, position, note } = parsed.data

  try {
    const item = await prisma.queue.findUnique({ where: { id } })
    const sameOrg = item && (ctx.role === "OWNER" || item.orgId === ctx.orgId)
    if (!item || item.isDeleted || !sameOrg) {
      return NextResponse.json({ error: "Item não encontrado" }, { status: 404 })
    }
    if (item.status === "DONE") {
      return NextResponse.json({ error: "Esta senha já foi concluída" }, { status: 400 })
    }
    const serviceIds = isQueueManager(ctx) ? [] : await myServiceIds(ctx.userId, item.orgId)
    if (!canActOnItem(ctx, item, serviceIds)) {
      const msg = item.attendantId ? "Este atendimento está com outra pessoa" : "Esta senha não é dos seus serviços"
      return NextResponse.json({ error: msg }, { status: 403 })
    }

    const destination = await resolveDestination(item.orgId, parsed.data.serviceId, parsed.data.targetUserId)
    if (!destination.ok) return NextResponse.json({ error: destination.error }, { status: 400 })

    let queuedAt = new Date()
    if (position === "start") {
      const first = await prisma.queue.findFirst({
        where: {
          orgId: item.orgId,
          isDeleted: false,
          status: "WAITING",
          id: { not: item.id },
          serviceId: destination.serviceId,
          targetUserId: destination.targetUserId,
        },
        orderBy: { queuedAt: "asc" },
        select: { queuedAt: true },
      })
      if (first) queuedAt = new Date(first.queuedAt.getTime() - 1000)
    }

    const updated = await prisma.queue.update({
      where: { id },
      data: {
        status: "WAITING",
        serviceId: destination.serviceId,
        targetUserId: destination.targetUserId,
        attendantId: null,
        calledAt: null,
        counter: null,
        queuedAt,
      },
      include: queueInclude,
    })
    await recordStep({
      queueId: id,
      action: "FORWARDED",
      serviceId: destination.serviceId,
      targetUserId: destination.targetUserId,
      actorId: ctx.userId,
      note,
    })
    return NextResponse.json({ item: updated })
  } catch (error) {
    console.error("Error forwarding ticket:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao encaminhar a senha" }, { status: 500 })
  }
}
