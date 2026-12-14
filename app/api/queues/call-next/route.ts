import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAuth } from "@/lib/authz"
import { parseJson, queueCallNextSchema } from "@/lib/validation"
import { queueInclude } from "@/lib/tickets"

// "Chamar próxima": pega a senha que espera há mais tempo (preferenciais primeiro),
// passa para quem clicou e mostra no painel da recepção.
export async function POST(request: Request) {
  const auth = await requireAuth({ org: true })
  if (!auth.ok) return auth.response
  const { ctx } = auth
  if (!ctx.orgId) return NextResponse.json({ error: "Usuário não vinculado a uma empresa" }, { status: 403 })

  const parsed = await parseJson(request, queueCallNextSchema)
  if (!parsed.ok) return parsed.response

  try {
    // Dois atendentes podem clicar juntos: só fica com a senha quem a tirar de WAITING primeiro.
    for (let attempt = 0; attempt < 5; attempt++) {
      const next = await prisma.queue.findFirst({
        where: { orgId: ctx.orgId, isDeleted: false, status: "WAITING" },
        orderBy: [{ priority: "desc" }, { createdAt: "asc" }],
        select: { id: true },
      })
      if (!next) return NextResponse.json({ error: "Não há ninguém aguardando" }, { status: 404 })

      const taken = await prisma.queue.updateMany({
        where: { id: next.id, status: "WAITING", isDeleted: false },
        data: {
          status: "IN_PROGRESS",
          attendantId: ctx.userId,
          calledAt: new Date(),
          counter: parsed.data.counter,
        },
      })
      if (taken.count === 1) {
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
