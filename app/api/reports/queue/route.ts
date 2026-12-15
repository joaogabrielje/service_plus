import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAuth } from "@/lib/authz"
import { computeQueueReport, queueReportCsv } from "@/lib/queue-report"
import { dayKey, dayRange } from "@/lib/timezone"

const PERIODS = [1, 7, 30]

// Relatório da fila da empresa (só gestores): hoje, últimos 7 ou últimos 30 dias.
export async function GET(request: Request) {
  const auth = await requireAuth({ org: true, roles: ["ADMIN", "OWNER"] })
  if (!auth.ok) return auth.response
  const orgId = auth.ctx.orgId
  if (!orgId) return NextResponse.json({ error: "Usuário não vinculado a uma empresa" }, { status: 403 })

  const url = new URL(request.url)
  const requested = Number(url.searchParams.get("days") ?? "1")
  const days = PERIODS.includes(requested) ? requested : 1
  const today = dayRange(new Date())
  const start = days === 1 ? today.start : dayRange(new Date(today.start.getTime() + 12 * 3600000 - (days - 1) * 86400000)).start

  try {
    const [tickets, services] = await Promise.all([
      prisma.queue.findMany({
        where: { orgId, isDeleted: false, createdAt: { gte: start, lt: today.end } },
        select: {
          status: true,
          createdAt: true,
          steps: { select: { action: true, serviceId: true, createdAt: true } },
        },
      }),
      prisma.service.findMany({ where: { orgId }, select: { id: true, name: true } }),
    ])
    const names = Object.fromEntries(services.map((s) => [s.id, s.name]))
    const report = computeQueueReport(tickets, names)
    if (url.searchParams.get("format") === "csv") {
      const first = dayKey(start)
      const last = dayKey(new Date(today.end.getTime() - 1))
      const label = first === last ? first : `${first} a ${last}`
      return new NextResponse(queueReportCsv(report, label), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="relatorio-fila-${first}-a-${last}.csv"`,
          "Cache-Control": "no-store",
        },
      })
    }
    return NextResponse.json({ days, start, end: today.end, report })
  } catch (error) {
    console.error("Error generating queue report:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao gerar o relatório da fila" }, { status: 500 })
  }
}
