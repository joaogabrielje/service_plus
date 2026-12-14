import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"
import { prisma } from "@/lib/prisma"
import { parseJson, registerSchema } from "@/lib/validation"

// Cadastro público: cria só a conta. Empresa e papel nunca vêm do formulário;
// o vínculo acontece por convite de um administrador ou por solicitação aprovada.
export async function POST(request: Request) {
  try {
    const parsed = await parseJson(request, registerSchema)
    if (!parsed.ok) return parsed.response
    const { name, email, password } = parsed.data

    const existingUser = await prisma.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" } },
      select: { id: true },
    })
    if (existingUser) {
      return NextResponse.json({ error: "Já existe uma conta com este e-mail" }, { status: 400 })
    }

    const hashedPassword = await bcrypt.hash(password, 12)
    const user = await prisma.user.create({
      data: { name, email, password: hashedPassword },
      select: { id: true, name: true, email: true },
    })

    return NextResponse.json({ message: "Usuário criado com sucesso", user }, { status: 201 })
  } catch (error) {
    console.error("Registration error:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
