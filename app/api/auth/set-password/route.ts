import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"
import { prisma } from "@/lib/prisma"
import { requireAuth } from "@/lib/authz"
import { parseJson, setPasswordSchema } from "@/lib/validation"

// Define a senha de quem entrou com o Google. Se a conta já tem senha, exige a senha atual.
export async function POST(request: Request) {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response
  const parsed = await parseJson(request, setPasswordSchema)
  if (!parsed.ok) return parsed.response

  try {
    const user = await prisma.user.findUnique({
      where: { id: auth.ctx.userId },
      select: { id: true, password: true },
    })
    if (!user) return NextResponse.json({ error: "Usuário não encontrado." }, { status: 404 })

    if (user.password) {
      const current = parsed.data.currentPassword || ""
      if (!current || !(await bcrypt.compare(current, user.password))) {
        return NextResponse.json({ error: "Senha atual incorreta." }, { status: 400 })
      }
    }

    const hash = await bcrypt.hash(parsed.data.password, 12)
    await prisma.user.update({ where: { id: user.id }, data: { password: hash } })
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error("[set-password] erro:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao definir senha." }, { status: 500 })
  }
}
