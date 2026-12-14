import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAuth } from "@/lib/authz"

// Lista de todos os usuários da plataforma: só para o OWNER (tela de editar empresa).
export async function GET() {
  const auth = await requireAuth({ roles: ["OWNER"] })
  if (!auth.ok) return auth.response

  try {
    const users = await prisma.user.findMany({
      where: { status: "ACTIVE" },
      select: {
        id: true,
        name: true,
        email: true,
        createdAt: true,
        memberships: {
          where: { isDeleted: false },
          select: { orgId: true, role: true, organization: { select: { name: true } } },
        },
      },
      orderBy: { name: "asc" },
    })
    return NextResponse.json(users)
  } catch (error) {
    console.error("Erro ao buscar usuários:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
