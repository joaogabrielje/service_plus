import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { requireAuth } from "@/lib/authz"
import { parseJson } from "@/lib/validation"
import { PLANS } from "@/lib/plans"

const planIds = PLANS.map((p) => p.id) as [string, ...string[]]
const schema = z.object({
  // null = sem plano (sem limites), como as empresas antigas.
  plan: z.enum(planIds).nullable(),
  trialEndsAt: z.string().datetime().nullable().optional(),
})

// Só o proprietário da plataforma muda o plano de uma empresa (até existir a cobrança automática).
export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth({ roles: ["OWNER"] })
  if (!auth.ok) return auth.response
  const parsed = await parseJson(request, schema)
  if (!parsed.ok) return parsed.response

  try {
    const exists = await prisma.organization.findUnique({ where: { id: params.id }, select: { id: true } })
    if (!exists) return NextResponse.json({ error: "Empresa não encontrada" }, { status: 404 })
    const { plan } = parsed.data
    const trialEndsAt = plan === "trial" && parsed.data.trialEndsAt ? new Date(parsed.data.trialEndsAt) : null
    const org = await prisma.organization.update({
      where: { id: params.id },
      data: { plan, trialEndsAt },
      select: { id: true, plan: true, trialEndsAt: true },
    })
    return NextResponse.json({ organization: org })
  } catch (error) {
    console.error("Error updating organization plan:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao mudar o plano" }, { status: 500 })
  }
}
