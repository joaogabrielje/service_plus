import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"
import { prisma } from "@/lib/prisma"
import { parseJson, resetPasswordSchema } from "@/lib/validation"
import { consumePasswordResetToken } from "@/lib/password-reset"

export async function POST(request: Request) {
  const parsed = await parseJson(request, resetPasswordSchema)
  if (!parsed.ok) return parsed.response

  try {
    const userId = await consumePasswordResetToken(parsed.data.token)
    if (!userId) {
      return NextResponse.json({ error: "Link inválido ou expirado. Peça um novo." }, { status: 400 })
    }
    const hash = await bcrypt.hash(parsed.data.password, 12)
    await prisma.user.update({ where: { id: userId }, data: { password: hash } })
    // Encerra sessões abertas (banco) depois da troca de senha.
    await prisma.session.deleteMany({ where: { userId } })
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error("[reset-password] erro:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao redefinir a senha." }, { status: 500 })
  }
}
