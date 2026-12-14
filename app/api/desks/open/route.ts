import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAuth } from "@/lib/authz"
import { deskOpenSchema, parseJson } from "@/lib/validation"
import { isQueueManager, myServiceIds } from "@/lib/queue-scope"
import { deskDayStart, isDeskHeld } from "@/lib/desks"

// Abrir o guichê: o atendente escolhe um local cadastrado e os serviços que vai atender nele.
// Só uma pessoa por local; quem abre um novo local fecha o que tinha aberto antes.
export async function POST(request: Request) {
  const auth = await requireAuth({ org: true })
  if (!auth.ok) return auth.response
  const { ctx } = auth
  const orgId = ctx.orgId
  if (!orgId) return NextResponse.json({ error: "Usuário não vinculado a uma empresa" }, { status: 403 })

  const parsed = await parseJson(request, deskOpenSchema)
  if (!parsed.ok) return parsed.response
  const { deskId } = parsed.data

  try {
    const desk = await prisma.serviceDesk.findUnique({
      where: { id: deskId },
      select: { id: true, orgId: true, name: true, isActive: true, openedById: true, openedAt: true, openedBy: { select: { name: true } } },
    })
    if (!desk || desk.orgId !== orgId || !desk.isActive) {
      return NextResponse.json({ error: "Local não encontrado" }, { status: 404 })
    }
    if (isDeskHeld(desk) && desk.openedById !== ctx.userId) {
      const who = desk.openedBy?.name ? ` por ${desk.openedBy.name}` : ""
      return NextResponse.json({ error: `${desk.name} já está aberto${who}. Escolha outro local ou peça ao gestor para liberar.` }, { status: 409 })
    }

    const requested = Array.from(new Set(parsed.data.serviceIds ?? []))
    if (requested.length > 0) {
      const allowed = isQueueManager(ctx)
        ? (await prisma.service.findMany({ where: { orgId, isActive: true }, select: { id: true } })).map((s) => s.id)
        : await myServiceIds(ctx.userId, orgId)
      if (requested.some((id) => !allowed.includes(id))) {
        return NextResponse.json({ error: "Você não atende um dos serviços escolhidos" }, { status: 403 })
      }
    }

    const opened = await prisma.$transaction(async (tx) => {
      // Fecha o local que esta pessoa tinha aberto antes (se for outro).
      await tx.serviceDesk.updateMany({
        where: { openedById: ctx.userId, id: { not: deskId } },
        data: { openedById: null, openedAt: null, serviceIds: [] },
      })
      // Só fica com o local se ele continuar livre (dois atendentes podem clicar juntos).
      return tx.serviceDesk.updateMany({
        where: {
          id: deskId,
          isActive: true,
          OR: [{ openedById: null }, { openedById: ctx.userId }, { openedAt: null }, { openedAt: { lt: deskDayStart() } }],
        },
        data: { openedById: ctx.userId, openedAt: new Date(), serviceIds: requested },
      })
    })
    if (opened.count !== 1) {
      return NextResponse.json({ error: `${desk.name} acabou de ser aberto por outra pessoa` }, { status: 409 })
    }
    return NextResponse.json({ desk: { id: desk.id, name: desk.name, serviceIds: requested } })
  } catch (error) {
    console.error("Error opening desk:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao abrir o guichê" }, { status: 500 })
  }
}
