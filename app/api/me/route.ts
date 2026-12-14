import { NextResponse } from "next/server"
import { requireAuth } from "@/lib/authz"
import { prisma } from "@/lib/prisma"

export async function GET() {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response
  const user = await prisma.user.findUnique({
    where: { id: auth.ctx.userId },
    select: { id: true, name: true, email: true, image: true, password: true },
  })
  if (!user) return NextResponse.json({ error: "Não autenticado" }, { status: 401 })
  const { password, ...rest } = user
  return NextResponse.json({
    user: { ...rest, role: auth.ctx.role, orgId: auth.ctx.orgId, hasPassword: Boolean(password) },
  })
}
