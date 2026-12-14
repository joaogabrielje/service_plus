import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { attendanceScope, requireAuth } from "@/lib/authz"
import { durationHours, growthPercent } from "@/lib/format"
import { dayKey, monthLabel, monthRange, weekRange } from "@/lib/timezone"

type Scope = ReturnType<typeof attendanceScope> & { isDeleted: false }

export async function GET(request: Request) {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response

  const reportType = new URL(request.url).searchParams.get("type")
  // OWNER: tudo; ADMIN: a empresa; demais: só os próprios registros.
  const scope: Scope = { ...attendanceScope(auth.ctx), isDeleted: false }
  const now = new Date()

  try {
    switch (reportType) {
      case "productivity":
        return await getProductivityReport(scope, now)
      case "customers":
        return await getCustomerAnalysis(scope, now)
      case "kpi":
        return await getKPIData(scope, now)
      default:
        return NextResponse.json({ error: "Tipo de relatório não especificado" }, { status: 400 })
    }
  } catch (error) {
    console.error("Error generating report:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}

async function getProductivityReport(baseWhereClause: Scope, now: Date) {
  // Últimos 6 meses de dados
  const months = []
  for (let i = 5; i >= 0; i--) {
    const range = monthRange(now, i)

    const attendances = await prisma.attendance.findMany({
      where: {
        ...baseWhereClause,
        checkIn: { gte: range.start, lt: range.end },
      },
    })

    const totalHours = attendances.reduce((total, a) => total + durationHours(a.checkIn, a.checkOut), 0)

    months.push({
      month: monthLabel(range.year, range.month),
      hours: Math.round(totalHours * 100) / 100,
      attendances: attendances.length,
      // Média por dia trabalhado (dias distintos com atendimento no fuso da empresa).
      avgHoursPerDay: (() => {
        const days = new Set(attendances.map((a) => dayKey(a.checkIn))).size
        return days > 0 ? Math.round((totalHours / days) * 100) / 100 : 0
      })()
    })
  }

  // Dados da semana atual vs semana anterior
  const thisWeek = weekRange(now)
  const lastWeek = weekRange(now, 1)

  const thisWeekAttendances = await prisma.attendance.findMany({
    where: {
      ...baseWhereClause,
      checkIn: { gte: thisWeek.start, lt: thisWeek.end },
    },
  })

  const lastWeekAttendances = await prisma.attendance.findMany({
    where: {
      ...baseWhereClause,
      checkIn: { gte: lastWeek.start, lt: lastWeek.end },
    },
  })

  const calculateHours = (attendances: Array<{ checkIn: Date; checkOut: Date | null }>) =>
    attendances.reduce((total, att) => total + durationHours(att.checkIn, att.checkOut), 0)

  return NextResponse.json({
    monthlyData: months,
    weekComparison: {
      thisWeek: Math.round(calculateHours(thisWeekAttendances) * 100) / 100,
      lastWeek: Math.round(calculateHours(lastWeekAttendances) * 100) / 100,
      thisWeekAttendances: thisWeekAttendances.length,
      lastWeekAttendances: lastWeekAttendances.length,
    }
  })
}

async function getCustomerAnalysis(scope: Scope, now: Date) {
  // Últimos 3 meses
  const threeMonthsAgo = monthRange(now, 2).start
  
  const attendances = await prisma.attendance.findMany({
    where: {
      ...scope,
      checkIn: { gte: threeMonthsAgo },
      customer: { isNot: null }
    },
    include: {
      customer: true,
      supportType: true,
    },
  })

  // Análise por cliente
  const customerStats = attendances.reduce((acc: any, att) => {
    if (!att.customer) return acc
    
    const customerId = att.customer.id
    if (!acc[customerId]) {
      acc[customerId] = {
        customer: att.customer,
        totalAttendances: 0,
        totalHours: 0,
        supportTypes: {},
        avgRating: 0,
        ratings: []
      }
    }
    
    acc[customerId].totalAttendances++
    
    if (att.checkOut) {
      acc[customerId].totalHours += durationHours(att.checkIn, att.checkOut)
    }
    
    if (att.supportType) {
      const typeName = typeof att.supportType === 'object' ? att.supportType.name : att.supportType
      acc[customerId].supportTypes[typeName] = (acc[customerId].supportTypes[typeName] || 0) + 1
    }
    
    if (att.rating) {
      acc[customerId].ratings.push(att.rating)
    }
    
    return acc
  }, {})

  // Calcular médias e ordenar
  const customerData = Object.values(customerStats).map((stat: any) => {
    const avgRating = stat.ratings.length > 0 
      ? stat.ratings.reduce((sum: number, rating: number) => sum + rating, 0) / stat.ratings.length
      : 0
    
    return {
      ...stat,
      totalHours: Math.round(stat.totalHours * 100) / 100,
      avgHours: stat.totalAttendances > 0 ? Math.round((stat.totalHours / stat.totalAttendances) * 100) / 100 : 0,
      avgRating: Math.round(avgRating * 100) / 100,
      topSupportType: Object.keys(stat.supportTypes).reduce((a, b) => 
        stat.supportTypes[a] > stat.supportTypes[b] ? a : b, Object.keys(stat.supportTypes)[0] || 'N/A'
      )
    }
  }).sort((a, b) => b.totalHours - a.totalHours)

  // Análise por tipo de suporte
  const supportTypeStats = attendances.reduce((acc: any, att) => {
    if (att.supportType) {
      const typeName = typeof att.supportType === 'object' ? att.supportType.name : att.supportType
      if (!acc[typeName]) {
        acc[typeName] = { count: 0, totalHours: 0 }
      }
      acc[typeName].count++
      if (att.checkOut) {
        acc[typeName].totalHours += durationHours(att.checkIn, att.checkOut)
      }
    }
    return acc
  }, {})

  const supportTypeData = Object.entries(supportTypeStats).map(([name, stats]: [string, any]) => ({
    name,
    count: stats.count,
    totalHours: Math.round(stats.totalHours * 100) / 100,
    avgHours: stats.count > 0 ? Math.round((stats.totalHours / stats.count) * 100) / 100 : 0
  })).sort((a, b) => b.count - a.count)

  return NextResponse.json({
    topCustomers: customerData.slice(0, 10),
    allCustomers: customerData,
    supportTypes: supportTypeData,
    totalCustomers: customerData.length,
    totalAttendances: attendances.length
  })
}

async function getKPIData(scope: Scope, now: Date) {
  const thisMonth = monthRange(now)
  const lastMonth = monthRange(now, 1)

  // Dados do mês atual
  const currentMonthAttendances = await prisma.attendance.findMany({
    where: {
      ...scope,
      checkIn: { gte: thisMonth.start, lt: thisMonth.end },
    },
    include: { customer: true, supportType: true }
  })

  // Dados do mês passado
  const lastMonthAttendances = await prisma.attendance.findMany({
    where: {
      ...scope,
      checkIn: { gte: lastMonth.start, lt: lastMonth.end },
    },
  })

  const calculateHours = (attendances: Array<{ checkIn: Date; checkOut: Date | null }>) =>
    attendances.reduce((total, att) => total + durationHours(att.checkIn, att.checkOut), 0)

  const currentHours = calculateHours(currentMonthAttendances)
  const lastHours = calculateHours(lastMonthAttendances)
  const hoursGrowth = growthPercent(currentHours, lastHours)

  const attendancesGrowth = growthPercent(currentMonthAttendances.length, lastMonthAttendances.length)

  const uniqueCustomers = new Set(currentMonthAttendances.map(att => att.customer?.id).filter(Boolean)).size
  const lastMonthCustomers = new Set(lastMonthAttendances.map(att => att.customerId).filter(Boolean)).size
  const customerGrowth = growthPercent(uniqueCustomers, lastMonthCustomers)

  // Ratings médios
  const ratingsThisMonth = currentMonthAttendances.filter(att => att.rating).map(att => att.rating as number)
  const avgRating = ratingsThisMonth.length > 0 
    ? ratingsThisMonth.reduce((sum, rating) => sum + rating, 0) / ratingsThisMonth.length
    : 0

  return NextResponse.json({
    kpis: {
      totalHours: Math.round(currentHours * 100) / 100,
      hoursGrowth: hoursGrowth === null ? null : Math.round(hoursGrowth * 100) / 100,
      totalAttendances: currentMonthAttendances.length,
      attendancesGrowth: attendancesGrowth === null ? null : Math.round(attendancesGrowth * 100) / 100,
      uniqueCustomers,
      customerGrowth: customerGrowth === null ? null : Math.round(customerGrowth * 100) / 100,
      avgRating: Math.round(avgRating * 100) / 100,
      avgHoursPerAttendance: currentMonthAttendances.length > 0 
        ? Math.round((currentHours / currentMonthAttendances.length) * 100) / 100 
        : 0
    }
  })
}