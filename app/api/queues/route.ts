import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAuth, resolveOrgId } from "@/lib/authz"
import { parseJson, queueCreateSchema, queueUpdateSchema } from "@/lib/validation"
import { dayRange } from "@/lib/timezone"
import { createWithTicket, queueInclude, recordStep, ticketPrefix } from "@/lib/tickets"
import { QUEUE_ORDER, resolvePriority } from "@/lib/priority"
import { currentDesk } from "@/lib/desks"
import { canActOnItem, isQueueManager, myServiceIds, visibleWhere } from "@/lib/queue-scope"
import { resolveDestination } from "@/lib/queue-destination"
import { planBlockError } from "@/lib/plan-limits"

// Fila de atendimento: aguardando e em andamento (e os concluídos de hoje).
// Gestor vê tudo; funcionário vê só os serviços dele e o que foi encaminhado a ele.
export async function GET(request: Request) {
  const auth = await requireAuth({ org: true })
  if (!auth.ok) return auth.response
  const { ctx } = auth
  const orgId = resolveOrgId(ctx, new URL(request.url).searchParams.get("orgId"))
  if (!orgId) return NextResponse.json({ queue: [], myServiceIds: [] })

  // "Hoje" no fuso da empresa; o servidor roda em UTC.
  const startOfToday = dayRange(new Date()).start

  try {
    const serviceIds = ctx.orgId === orgId ? await myServiceIds(ctx.userId, orgId) : []
    const queue = await prisma.queue.findMany({
      where: {
        AND: [
          { orgId, isDeleted: false },
          {
            OR: [
              { status: { in: ["WAITING", "CALLED", "IN_PROGRESS"] } },
              { status: { in: ["DONE", "NO_SHOW"] }, updatedAt: { gte: startOfToday } },
            ],
          },
          visibleWhere(ctx, serviceIds),
        ],
      },
      include: queueInclude,
      orderBy: QUEUE_ORDER,
    })
    return NextResponse.json({ queue, myServiceIds: serviceIds, isManager: isQueueManager(ctx) })
  } catch (error) {
    console.error("Error fetching queue:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao buscar fila" }, { status: 500 })
  }
}

// Gera uma senha: cliente cadastrado, nome digitado ou sem nome, no serviço escolhido.
export async function POST(request: Request) {
  const auth = await requireAuth({ org: true })
  if (!auth.ok) return auth.response
  const orgId = auth.ctx.orgId
  if (!orgId) return NextResponse.json({ error: "Usuário não vinculado a uma empresa" }, { status: 403 })

  const parsed = await parseJson(request, queueCreateSchema)
  if (!parsed.ok) return parsed.response

  const { customerId, visitorName } = parsed.data

  try {
    const blocked = await planBlockError(orgId)
    if (blocked) return NextResponse.json({ error: blocked }, { status: 403 })
    if (customerId) {
      const customer = await prisma.customer.findFirst({
        where: { id: customerId, orgId, isDeleted: false },
        select: { id: true },
      })
      if (!customer) return NextResponse.json({ error: "Cliente não encontrado" }, { status: 400 })

      const alreadyQueued = await prisma.queue.findFirst({
        where: { orgId, customerId, isDeleted: false, status: { in: ["WAITING", "CALLED", "IN_PROGRESS"] } },
        select: { id: true, ticketCode: true },
      })
      if (alreadyQueued) {
        const code = alreadyQueued.ticketCode ? ` com a senha ${alreadyQueued.ticketCode}` : ""
        return NextResponse.json({ error: `Cliente já está na fila${code}` }, { status: 409 })
      }
    }

    const destination = await resolveDestination(orgId, parsed.data.serviceId, parsed.data.targetUserId)
    if (!destination.ok) return NextResponse.json({ error: destination.error }, { status: 400 })

    const { priority, priorityReason } = resolvePriority(parsed.data)
    // Sigla do serviço (TR001); sem serviço, fila geral A001 / P001.
    const prefix = destination.servicePrefix ?? ticketPrefix(priority)

    const item = await createWithTicket(
      {
        orgId,
        customerId: customerId || null,
        visitorName: customerId ? null : visitorName,
        priority,
        priorityReason,
        serviceId: destination.serviceId,
        targetUserId: destination.targetUserId,
        scheduledAt: parsed.data.scheduledAt ? new Date(parsed.data.scheduledAt) : null,
      },
      prefix,
      queueInclude,
    )
    await recordStep({
      queueId: item.id,
      action: "CREATED",
      serviceId: destination.serviceId,
      targetUserId: destination.targetUserId,
      actorId: auth.ctx.userId,
    })
    return NextResponse.json({ item }, { status: 201 })
  } catch (error) {
    console.error("Error adding to queue:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao adicionar na fila" }, { status: 500 })
  }
}

// Muda o status de um item. "Atender" assume o item para quem clicou.
export async function PATCH(request: Request) {
  const auth = await requireAuth({ org: true })
  if (!auth.ok) return auth.response
  const { ctx } = auth

  const parsed = await parseJson(request, queueUpdateSchema)
  if (!parsed.ok) return parsed.response
  const { id, status } = parsed.data

  try {
    const item = await prisma.queue.findUnique({ where: { id } })
    const sameOrg = item && (ctx.role === "OWNER" || item.orgId === ctx.orgId)
    if (!item || item.isDeleted || !sameOrg) {
      return NextResponse.json({ error: "Item não encontrado" }, { status: 404 })
    }

    const isManager = isQueueManager(ctx)
    const serviceIds = isManager ? [] : await myServiceIds(ctx.userId, item.orgId)
    if (!canActOnItem(ctx, item, serviceIds)) {
      const msg = item.attendantId ? "Este atendimento está com outra pessoa" : "Esta senha não é dos seus serviços"
      return NextResponse.json({ error: msg }, { status: 403 })
    }

    // Fluxo dos sistemas de senha: aguardando → chamada (no painel) → em atendimento → encerrada,
    // ou não compareceu. Chamar direto "em atendimento" (sem passar pelo painel) também vale.
    let attendantId = item.attendantId
    let calledAt = item.calledAt
    let counter = item.counter
    let called = false
    let started = false
    const fromWaiting = item.status === "WAITING" || item.status === "NO_SHOW"
    if ((status === "CALLED" || status === "IN_PROGRESS") && !attendantId) attendantId = ctx.userId
    if (parsed.data.recall && item.status !== "CALLED" && item.status !== "IN_PROGRESS") {
      return NextResponse.json({ error: "Só dá para chamar de novo uma senha já chamada" }, { status: 400 })
    }
    // Chamar (ou chamar de novo) põe a senha no painel da TV.
    if (((status === "CALLED" || status === "IN_PROGRESS") && fromWaiting) || parsed.data.recall) {
      calledAt = new Date()
      called = !parsed.data.recall
      // Com um local aberto, a senha vai para ele; sem local, vale o que a tela mandou.
      const desk = await currentDesk(ctx.userId, item.orgId)
      if (desk) counter = desk.name
      else if (parsed.data.counter) counter = parsed.data.counter
    }
    if (status === "IN_PROGRESS" && item.status === "CALLED") started = true
    if (status === "WAITING") {
      attendantId = null
      calledAt = null
      counter = null
    }
    if (parsed.data.attendantId !== undefined && isManager) {
      if (parsed.data.attendantId) {
        const member = await prisma.membership.findFirst({
          where: { userId: parsed.data.attendantId, orgId: item.orgId, isDeleted: false, status: "ACTIVE" },
          select: { id: true },
        })
        if (!member) return NextResponse.json({ error: "Atendente não é da empresa" }, { status: 400 })
      }
      attendantId = parsed.data.attendantId
    }

    const updated = await prisma.queue.update({
      where: { id },
      data: { ...(status ? { status } : {}), attendantId, calledAt, counter },
      include: queueInclude,
    })
    if (called) {
      await recordStep({ queueId: id, action: "CALLED", serviceId: item.serviceId, actorId: ctx.userId })
    } else if (started) {
      await recordStep({ queueId: id, action: "STARTED", serviceId: item.serviceId, actorId: ctx.userId })
    } else if ((status === "DONE" || status === "NO_SHOW") && item.status !== status) {
      await recordStep({ queueId: id, action: status, serviceId: item.serviceId, actorId: ctx.userId })
    }
    return NextResponse.json({ item: updated })
  } catch (error) {
    console.error("Error updating queue:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao atualizar fila" }, { status: 500 })
  }
}

// Remove da fila (exclusão lógica).
export async function DELETE(request: Request) {
  const auth = await requireAuth({ org: true })
  if (!auth.ok) return auth.response
  const { ctx } = auth

  const id = new URL(request.url).searchParams.get("id")
  if (!id) return NextResponse.json({ error: "ID não informado" }, { status: 400 })

  try {
    const item = await prisma.queue.findUnique({ where: { id } })
    const sameOrg = item && (ctx.role === "OWNER" || item.orgId === ctx.orgId)
    if (!item || item.isDeleted || !sameOrg) {
      return NextResponse.json({ error: "Item não encontrado" }, { status: 404 })
    }
    // Mesma regra do PATCH: só quem está com a senha, quem atende o serviço dela ou um gestor.
    const serviceIds = isQueueManager(ctx) ? [] : await myServiceIds(ctx.userId, item.orgId)
    if (!canActOnItem(ctx, item, serviceIds)) {
      const msg = item.attendantId ? "Este atendimento está com outra pessoa" : "Esta senha não é dos seus serviços"
      return NextResponse.json({ error: msg }, { status: 403 })
    }
    await prisma.queue.update({ where: { id }, data: { isDeleted: true } })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error removing from queue:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao remover da fila" }, { status: 500 })
  }
}
