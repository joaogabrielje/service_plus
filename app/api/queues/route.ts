import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAuth, resolveOrgId } from "@/lib/authz"
import { parseJson, queueCreateSchema, queueUpdateSchema } from "@/lib/validation"
import { dayRange } from "@/lib/timezone"

const queueInclude = {
  customer: { select: { id: true, name: true, phone1: true, city: true } },
  attendant: { select: { id: true, name: true } },
} as const

// Fila de atendimento da empresa: aguardando e em andamento (e os concluídos de hoje).
export async function GET(request: Request) {
  const auth = await requireAuth({ org: true })
  if (!auth.ok) return auth.response
  const orgId = resolveOrgId(auth.ctx, new URL(request.url).searchParams.get("orgId"))
  if (!orgId) return NextResponse.json({ queue: [] })

  // "Hoje" no fuso da empresa; o servidor roda em UTC.
  const startOfToday = dayRange(new Date()).start

  try {
    const queue = await prisma.queue.findMany({
      where: {
        orgId,
        isDeleted: false,
        OR: [{ status: { in: ["WAITING", "IN_PROGRESS"] } }, { status: "DONE", updatedAt: { gte: startOfToday } }],
      },
      include: queueInclude,
      orderBy: [{ priority: "desc" }, { createdAt: "asc" }],
    })
    return NextResponse.json({ queue })
  } catch (error) {
    console.error("Error fetching queue:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao buscar fila" }, { status: 500 })
  }
}

// Coloca um cliente da empresa na fila.
export async function POST(request: Request) {
  const auth = await requireAuth({ org: true })
  if (!auth.ok) return auth.response
  const orgId = auth.ctx.orgId
  if (!orgId) return NextResponse.json({ error: "Usuário não vinculado a uma empresa" }, { status: 403 })

  const parsed = await parseJson(request, queueCreateSchema)
  if (!parsed.ok) return parsed.response

  try {
    const customer = await prisma.customer.findFirst({
      where: { id: parsed.data.customerId, orgId, isDeleted: false },
      select: { id: true },
    })
    if (!customer) return NextResponse.json({ error: "Cliente não encontrado" }, { status: 400 })

    const alreadyQueued = await prisma.queue.findFirst({
      where: { orgId, customerId: customer.id, isDeleted: false, status: { in: ["WAITING", "IN_PROGRESS"] } },
      select: { id: true },
    })
    if (alreadyQueued) return NextResponse.json({ error: "Cliente já está na fila" }, { status: 409 })

    const item = await prisma.queue.create({
      data: {
        orgId,
        customerId: customer.id,
        priority: parsed.data.priority ?? 0,
        scheduledAt: parsed.data.scheduledAt ? new Date(parsed.data.scheduledAt) : null,
      },
      include: queueInclude,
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

    const isManager = ctx.role === "ADMIN" || ctx.role === "OWNER"
    if (item.attendantId && item.attendantId !== ctx.userId && !isManager) {
      return NextResponse.json({ error: "Este atendimento está com outra pessoa" }, { status: 403 })
    }

    let attendantId = item.attendantId
    if (status === "IN_PROGRESS" && !attendantId) attendantId = ctx.userId
    if (status === "WAITING") attendantId = null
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
      data: { ...(status ? { status } : {}), attendantId },
      include: queueInclude,
    })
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
    // Mesma regra do PATCH: o item de outro atendente só sai da fila pela mão dele ou de um gestor.
    const isManager = ctx.role === "ADMIN" || ctx.role === "OWNER"
    if (item.attendantId && item.attendantId !== ctx.userId && !isManager) {
      return NextResponse.json({ error: "Este atendimento está com outra pessoa" }, { status: 403 })
    }
    await prisma.queue.update({ where: { id }, data: { isDeleted: true } })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error removing from queue:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao remover da fila" }, { status: 500 })
  }
}
