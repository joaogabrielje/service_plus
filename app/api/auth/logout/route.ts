import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthContext } from "@/lib/authz"

export async function POST() {
  try {
    const ctx = await getAuthContext()
    if (ctx) {
      await prisma.session.deleteMany({ where: { userId: ctx.userId } })
    }
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Erro no logout:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro no logout" }, { status: 500 })
  }
}
