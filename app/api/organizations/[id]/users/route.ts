import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { canManageOrg, requireAuth } from "@/lib/authz"

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth({ org: true, roles: ["ADMIN", "OWNER"] })
  if (!auth.ok) return auth.response
  if (!canManageOrg(auth.ctx, params.id)) {
    return NextResponse.json({ error: "Sem permissão para esta empresa" }, { status: 403 })
  }

  try {
    const memberships = await prisma.membership.findMany({
      where: { orgId: params.id, isDeleted: false },
      include: { user: { select: { id: true, name: true, email: true, status: true, createdAt: true } } },
      orderBy: { createdAt: "desc" },
    })
    return NextResponse.json(memberships)
  } catch (error) {
    console.error("Erro ao buscar usuários da organização:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
