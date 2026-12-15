import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAuth } from "@/lib/authz"
import { parseJson, queueCallNextSchema } from "@/lib/validation"
import { queueInclude, recordStep } from "@/lib/tickets"
import { QUEUE_ORDER } from "@/lib/priority"
import { callableWhere, isQueueManager, myServiceIds } from "@/lib/queue-scope"
import { currentDesk, orgUsesDesks } from "@/lib/desks"

// "Chamar próxima": pega, entre as senhas que esta pessoa pode chamar, a de maior prioridade legal
// e, no mesmo nível, a que entrou antes na fila. Passa para quem clicou e mostra no painel
// como "chamada"; o atendimento começa quando a pessoa chega ao guichê.
export async function POST(request: Request) {
  const auth = await requireAuth({ org: true })
  if (!auth.ok) return auth.response
  const { ctx } = auth
  const orgId = ctx.orgId
  if (!orgId) return NextResponse.json({ error: "Usuário não vinculado a uma empresa" }, { status: 403 })

  const parsed = await parseJson(request, queueCallNextSchema)
  if (!parsed.ok) return parsed.response

  try {
    const [serviceIds, desk] = await Promise.all([myServiceIds(ctx.userId, orgId), currentDesk(ctx.userId, orgId)])
    // Empresa com locais cadastrados: só chama quem abriu um local, e a senha vai para esse local.
    if (!desk && (await orgUsesDesks(orgId))) {
      return NextResponse.json({ error: "Abra um guichê antes de chamar" }, { status: 409 })
    }
    const counter = desk?.name ?? parsed.data.counter
    let scope = callableWhere(ctx, serviceIds)
    const onlyService = parsed.data.serviceId
    const openServices = parsed.data.serviceIds ?? (desk && desk.serviceIds.length > 0 ? desk.serviceIds : undefined)
    if (!onlyService && openServices && openServices.length > 0) {
      if (!isQueueManager(ctx) && openServices.some((id) => !serviceIds.includes(id))) {
        return NextResponse.json({ error: "Você não atende um dos serviços escolhidos" }, { status: 403 })
      }
      // Guichê aberto só para alguns serviços: as senhas deles e as encaminhadas a esta pessoa.
      scope = { OR: [{ targetUserId: ctx.userId }, { serviceId: { in: openServices }, targetUserId: null }] }
    }
    if (onlyService) {
      if (!isQueueManager(ctx) && !serviceIds.includes(onlyService)) {
        return NextResponse.json({ error: "Você não atende este serviço" }, { status: 403 })
      }
      // Do serviço escolhido: as senhas dele que não foram encaminhadas a outra pessoa.
      scope = { serviceId: onlyService, OR: [{ targetUserId: null }, { targetUserId: ctx.userId }] }
    }

    // Dois atendentes podem clicar juntos: só fica com a senha quem a tirar de WAITING primeiro.
    for (let attempt = 0; attempt < 5; attempt++) {
      const next = await prisma.queue.findFirst({
        where: { AND: [{ orgId, isDeleted: false, status: "WAITING" }, scope] },
        orderBy: QUEUE_ORDER,
        select: { id: true, serviceId: true },
      })
      if (!next) return NextResponse.json({ error: "Não há ninguém aguardando" }, { status: 404 })

      const taken = await prisma.queue.updateMany({
        where: { id: next.id, status: "WAITING", isDeleted: false },
        data: {
          // Fica "chamada" no painel até o atendente iniciar o atendimento ou marcar que não veio.
          status: "CALLED",
          attendantId: ctx.userId,
          calledAt: new Date(),
          counter,
        },
      })
      if (taken.count === 1) {
        await recordStep({ queueId: next.id, action: "CALLED", serviceId: next.serviceId, actorId: ctx.userId })
        const item = await prisma.queue.findUnique({ where: { id: next.id }, include: queueInclude })
        return NextResponse.json({ item })
      }
    }
    return NextResponse.json({ error: "A fila mudou, tente de novo" }, { status: 409 })
  } catch (error) {
    console.error("Error calling next ticket:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao chamar a próxima senha" }, { status: 500 })
  }
}
