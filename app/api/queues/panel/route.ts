import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAuth, resolveOrgId } from "@/lib/authz"
import { dayRange } from "@/lib/timezone"

// Dados do painel da recepção. Mostra só a senha e o guichê, nunca o nome de quem espera,
// porque a tela fica à vista de todos.
export async function GET(request: Request) {
  const auth = await requireAuth({ org: true })
  if (!auth.ok) return auth.response
  const orgId = resolveOrgId(auth.ctx, new URL(request.url).searchParams.get("orgId"))
  if (!orgId) return NextResponse.json({ current: null, recent: [], waiting: 0 })

  try {
    const [called, waiting, organization] = await Promise.all([
      prisma.queue.findMany({
        where: { orgId, isDeleted: false, calledAt: { gte: dayRange(new Date()).start }, ticketCode: { not: null } },
        orderBy: { calledAt: "desc" },
        take: 6,
        select: { id: true, ticketCode: true, counter: true, calledAt: true },
      }),
      prisma.queue.count({ where: { orgId, isDeleted: false, status: "WAITING" } }),
      prisma.organization.findUnique({ where: { id: orgId }, select: { name: true } }),
    ])
    return NextResponse.json({
      organization: organization?.name ?? null,
      current: called[0] ?? null,
      recent: called.slice(1),
      waiting,
    })
  } catch (error) {
    console.error("Error loading panel:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao carregar o painel" }, { status: 500 })
  }
}
