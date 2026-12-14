import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { canManageOrg, requireAuth, type AuthContext } from "@/lib/authz"
import { attendanceUpdateSchema, parseJson } from "@/lib/validation"

// Quem registrou o atendimento pode alterá-lo; administradores da empresa (e o OWNER) também.
async function findEditable(ctx: AuthContext, id: string) {
  const attendance = await prisma.attendance.findUnique({ where: { id } })
  if (!attendance || attendance.isDeleted) return null
  if (attendance.userId === ctx.userId || canManageOrg(ctx, attendance.orgId)) return attendance
  return null
}

export async function PUT(request: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response

  const parsed = await parseJson(request, attendanceUpdateSchema)
  if (!parsed.ok) return parsed.response

  try {
    const existing = await findEditable(auth.ctx, params.id)
    if (!existing) return NextResponse.json({ error: "Atendimento não encontrado" }, { status: 404 })

    const checkIn = parsed.data.checkIn ? new Date(parsed.data.checkIn) : existing.checkIn
    // Só mexe na saída se ela veio no corpo (null limpa; ausente mantém a atual).
    const checkOut =
      parsed.data.checkOut === undefined
        ? existing.checkOut
        : parsed.data.checkOut
          ? new Date(parsed.data.checkOut)
          : null
    if (checkOut && checkOut <= checkIn) {
      return NextResponse.json(
        { error: "A data e hora de saída deve ser posterior à data e hora de entrada" },
        { status: 400 },
      )
    }

    const attendance = await prisma.attendance.update({
      where: { id: existing.id },
      data: { checkIn, checkOut },
    })
    return NextResponse.json({ attendance })
  } catch (error) {
    console.error("Error updating attendance:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response

  try {
    const existing = await findEditable(auth.ctx, params.id)
    if (!existing) return NextResponse.json({ error: "Atendimento não encontrado" }, { status: 404 })

    // Exclusão lógica: mantém o histórico para relatórios e auditoria.
    await prisma.attendance.update({
      where: { id: existing.id },
      data: { isDeleted: true, status: "INACTIVE" },
    })
    return NextResponse.json({ message: "Atendimento excluído com sucesso" })
  } catch (error) {
    console.error("Error deleting attendance:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
