import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { forgotPasswordSchema, parseJson } from "@/lib/validation"
import { createPasswordResetToken, sendPasswordResetEmail } from "@/lib/password-reset"

// Sempre responde igual, exista ou não a conta, para não revelar quais e-mails estão cadastrados.
export async function POST(request: Request) {
  const parsed = await parseJson(request, forgotPasswordSchema)
  if (!parsed.ok) return parsed.response

  try {
    const user = await prisma.user.findFirst({
      where: { email: { equals: parsed.data.email, mode: "insensitive" }, status: "ACTIVE" },
      select: { id: true, email: true },
    })
    if (user) {
      const token = await createPasswordResetToken(user.id)
      await sendPasswordResetEmail(user.email, token)
    }
  } catch (error) {
    console.error("[forgot-password] erro:", error instanceof Error ? error.message : error)
  }
  return NextResponse.json({ ok: true })
}
