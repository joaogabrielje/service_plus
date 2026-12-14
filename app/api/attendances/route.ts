import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { attendanceScope, requireAuth } from "@/lib/authz"
import { attendanceCreateSchema, parseJson } from "@/lib/validation"

export async function GET() {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response
  const { ctx } = auth

  try {
    const isManager = ctx.role === "ADMIN" || ctx.role === "OWNER"
    const attendances = await prisma.attendance.findMany({
      where: { ...attendanceScope(ctx), isDeleted: false },
      orderBy: { checkIn: "desc" },
      take: 100,
      include: {
        customer: true,
        supportType: true,
        user: isManager ? { select: { id: true, name: true, email: true } } : false,
      },
    })
    return NextResponse.json({ attendances })
  } catch (error) {
    console.error("Error fetching attendances:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const auth = await requireAuth({ org: true })
  if (!auth.ok) return auth.response
  const { ctx } = auth
  if (!ctx.orgId) {
    return NextResponse.json({ error: "Usuário não vinculado a uma empresa" }, { status: 403 })
  }

  const parsed = await parseJson(request, attendanceCreateSchema)
  if (!parsed.ok) return parsed.response
  const { checkIn, checkOut, customerId, supportTypeId, supportMode, notes } = parsed.data

  try {
    // Cliente e tipo de atendimento precisam ser da mesma empresa do usuário.
    if (customerId) {
      const customer = await prisma.customer.findFirst({
        where: { id: customerId, orgId: ctx.orgId, isDeleted: false },
        select: { id: true },
      })
      if (!customer) return NextResponse.json({ error: "Cliente não encontrado" }, { status: 400 })
    }
    if (supportTypeId) {
      const type = await prisma.supportType.findFirst({
        where: { id: supportTypeId, orgId: ctx.orgId, isDeleted: false },
        select: { id: true },
      })
      if (!type) return NextResponse.json({ error: "Tipo de atendimento não encontrado" }, { status: 400 })
    }

    const attendance = await prisma.attendance.create({
      data: {
        userId: ctx.userId,
        orgId: ctx.orgId,
        customerId: customerId || null,
        supportTypeId: supportTypeId || null,
        checkIn: new Date(checkIn),
        checkOut: checkOut ? new Date(checkOut) : null,
        supportMode: supportMode || null,
        notes: notes || null,
      },
    })

    if (attendance.customerId) {
      await prisma.customer.update({
        where: { id: attendance.customerId },
        data: { lastContactedAt: attendance.checkIn },
      })
    }

    return NextResponse.json({ attendance }, { status: 201 })
  } catch (error) {
    console.error("Error creating attendance:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
