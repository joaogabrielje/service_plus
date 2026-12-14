import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { attendanceScope, requireAuth } from "@/lib/authz"
import { durationHours } from "@/lib/format"
import { dayKey, dayRange, monthRange, weekRange, zonedParts } from "@/lib/timezone"

type Row = { checkIn: Date; checkOut: Date | null }

const totalHours = (rows: Row[]) => rows.reduce((sum, a) => sum + durationHours(a.checkIn, a.checkOut), 0)
const round2 = (n: number) => Math.round(n * 100) / 100

export async function GET() {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response

  try {
    const now = new Date()
    const today = dayRange(now)
    const week = weekRange(now)
    const month = monthRange(now)

    // OWNER: tudo; ADMIN: a empresa; demais: só os próprios registros.
    const where = { ...attendanceScope(auth.ctx), isDeleted: false }
    const select = { checkIn: true, checkOut: true } as const

    // O mês contém hoje; a semana pode começar no mês anterior.
    const [monthRows, weekRows] = await Promise.all([
      prisma.attendance.findMany({ where: { ...where, checkIn: { gte: month.start, lt: month.end } }, select }),
      prisma.attendance.findMany({ where: { ...where, checkIn: { gte: week.start, lt: week.end } }, select }),
    ])
    const todayRows = monthRows.filter((a) => a.checkIn >= today.start && a.checkIn < today.end)

    // Presença: dias com atendimento até hoje, no fuso da empresa.
    const daysElapsed = zonedParts(now).day
    const daysWithAttendance = new Set(monthRows.map((a) => dayKey(a.checkIn))).size
    const attendanceRate = Math.min(100, Math.round((daysWithAttendance / daysElapsed) * 100))

    return NextResponse.json({
      stats: {
        todayHours: round2(totalHours(todayRows)),
        weekHours: round2(totalHours(weekRows)),
        monthHours: round2(totalHours(monthRows)),
        attendanceRate,
        daysWithAttendance,
        totalDaysInMonth: daysElapsed,
      },
    })
  } catch (error) {
    console.error("Error fetching stats:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
