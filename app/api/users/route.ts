import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAuth } from "@/lib/authz"

// Usuários ativos da empresa de quem chama. Criação, edição e remoção ficam em /api/company-users.
export async function GET() {
  const auth = await requireAuth({ org: true })
  if (!auth.ok) return auth.response
  const orgId = auth.ctx.orgId
  if (!orgId) return NextResponse.json([])

  try {
    const users = await prisma.user.findMany({
      where: {
        status: "ACTIVE",
        memberships: { some: { orgId, isDeleted: false, status: "ACTIVE" } },
      },
      select: {
        id: true,
        name: true,
        email: true,
        image: true,
        createdAt: true,
        memberships: {
          where: { orgId, isDeleted: false, status: "ACTIVE" },
          select: { role: true },
          take: 1,
        },
      },
      orderBy: { name: "asc" },
    })
    return NextResponse.json(
      users.map(({ memberships, ...user }) => ({ ...user, role: memberships[0]?.role ?? null })),
    )
  } catch (error) {
    console.error("Error fetching users:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao buscar usuários" }, { status: 500 })
  }
}
