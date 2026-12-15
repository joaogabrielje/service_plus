import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { canAssignRole, canManageOrg, requireAuth } from "@/lib/authz"
import { linkRequestDecisionSchema, parseJson } from "@/lib/validation"
import { planLimitError } from "@/lib/plan-limits"

// Aprovar ou recusar uma solicitação de vínculo.
export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth({ org: true, roles: ["ADMIN", "OWNER"] })
  if (!auth.ok) return auth.response

  const parsed = await parseJson(request, linkRequestDecisionSchema)
  if (!parsed.ok) return parsed.response
  const role = parsed.data.role ?? "EMPLOYEE"
  if (!canAssignRole(auth.ctx, role)) return NextResponse.json({ error: "Função inválida" }, { status: 400 })

  try {
    const linkRequest = await prisma.organizationLinkRequest.findUnique({ where: { id: params.id } })
    if (!linkRequest || linkRequest.status !== "PENDING" || !canManageOrg(auth.ctx, linkRequest.orgId)) {
      return NextResponse.json({ error: "Solicitação não encontrada" }, { status: 404 })
    }

    if (parsed.data.action === "REJECT") {
      await prisma.organizationLinkRequest.update({ where: { id: linkRequest.id }, data: { status: "REJECTED" } })
      return NextResponse.json({ success: true, status: "REJECTED" })
    }

    const limit = await planLimitError(linkRequest.orgId, "attendants")
    if (limit) return NextResponse.json({ error: limit }, { status: 403 })
    await prisma.$transaction([
      prisma.membership.upsert({
        where: { userId_orgId: { userId: linkRequest.userId, orgId: linkRequest.orgId } },
        update: { role, status: "ACTIVE", isDeleted: false },
        create: { userId: linkRequest.userId, orgId: linkRequest.orgId, role, status: "ACTIVE" },
      }),
      prisma.organizationLinkRequest.update({ where: { id: linkRequest.id }, data: { status: "APPROVED" } }),
    ])
    return NextResponse.json({ success: true, status: "APPROVED" })
  } catch (error) {
    console.error("Error deciding link request:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao processar solicitação" }, { status: 500 })
  }
}
