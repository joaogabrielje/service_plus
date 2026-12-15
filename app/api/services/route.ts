import { NextResponse } from "next/server"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { canManageOrg, requireAuth, resolveOrgId } from "@/lib/authz"
import { parseJson, serviceCreateSchema, serviceUpdateSchema } from "@/lib/validation"
import { isQueueManager, myServiceIds } from "@/lib/queue-scope"
import { planLimitError } from "@/lib/plan-limits"

// Serviços (setores) da fila, cada um com sua sigla de senha e seus atendentes.
// Todos da empresa leem (para gerar e encaminhar senhas); só ADMIN/OWNER criam e alteram.

const serviceSelect = {
  id: true,
  name: true,
  prefix: true,
  isActive: true,
  attendants: { select: { user: { select: { id: true, name: true } } } },
} as const

type ServiceRow = Prisma.ServiceGetPayload<{ select: typeof serviceSelect }>

function present(service: ServiceRow) {
  return {
    id: service.id,
    name: service.name,
    prefix: service.prefix,
    isActive: service.isActive,
    attendants: service.attendants.map((a) => a.user),
  }
}

/** Pessoas da empresa que podem atender senhas (para vincular a serviços e receber encaminhamentos). */
async function professionals(orgId: string) {
  const memberships = await prisma.membership.findMany({
    where: { orgId, isDeleted: false, status: "ACTIVE", role: { in: ["OWNER", "ADMIN", "EMPLOYEE"] } },
    select: { user: { select: { id: true, name: true } } },
    orderBy: { createdAt: "asc" },
  })
  return memberships.map((m) => m.user)
}

/** Garante que todos os ids são de profissionais ativos da empresa. */
async function validAttendants(orgId: string, ids: string[]): Promise<string[] | null> {
  const unique = Array.from(new Set(ids))
  if (unique.length === 0) return []
  const count = await prisma.membership.count({
    where: {
      orgId,
      userId: { in: unique },
      isDeleted: false,
      status: "ACTIVE",
      role: { in: ["OWNER", "ADMIN", "EMPLOYEE"] },
    },
  })
  return count === unique.length ? unique : null
}

function duplicatePrefix(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002"
}

export async function GET(request: Request) {
  const auth = await requireAuth({ org: true })
  if (!auth.ok) return auth.response
  const { ctx } = auth
  const orgId = resolveOrgId(ctx, new URL(request.url).searchParams.get("orgId"))
  if (!orgId) return NextResponse.json({ services: [], professionals: [], myServiceIds: [] })

  try {
    const manager = isQueueManager(ctx)
    const [services, people, mine, waiting] = await Promise.all([
      prisma.service.findMany({
        where: { orgId, ...(manager ? {} : { isActive: true }) },
        select: serviceSelect,
        orderBy: { name: "asc" },
      }),
      professionals(orgId),
      ctx.orgId === orgId ? myServiceIds(ctx.userId, orgId) : Promise.resolve([]),
      // Quantas senhas esperam em cada serviço (só números, para a recepção e o atendente).
      prisma.queue.groupBy({
        by: ["serviceId"],
        where: { orgId, isDeleted: false, status: "WAITING" },
        _count: { _all: true },
      }),
    ])
    const waitingByService: Record<string, number> = {}
    for (const row of waiting) waitingByService[row.serviceId ?? "geral"] = row._count._all
    return NextResponse.json({ services: services.map(present), professionals: people, myServiceIds: mine, waitingByService })
  } catch (error) {
    console.error("Error fetching services:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao buscar serviços" }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const auth = await requireAuth({ org: true, roles: ["ADMIN", "OWNER"] })
  if (!auth.ok) return auth.response
  const { ctx } = auth
  const orgId = resolveOrgId(ctx, new URL(request.url).searchParams.get("orgId"))
  if (!orgId || !canManageOrg(ctx, orgId)) {
    return NextResponse.json({ error: "Sem permissão para esta empresa" }, { status: 403 })
  }

  const parsed = await parseJson(request, serviceCreateSchema)
  if (!parsed.ok) return parsed.response

  try {
    const limit = await planLimitError(orgId, "services")
    if (limit) return NextResponse.json({ error: limit }, { status: 403 })
    const attendantIds = await validAttendants(orgId, parsed.data.attendantIds ?? [])
    if (!attendantIds) return NextResponse.json({ error: "Atendente não é da empresa" }, { status: 400 })

    const service = await prisma.service.create({
      data: {
        orgId,
        name: parsed.data.name,
        prefix: parsed.data.prefix,
        attendants: { create: attendantIds.map((userId) => ({ userId })) },
      },
      select: serviceSelect,
    })
    return NextResponse.json({ service: present(service) }, { status: 201 })
  } catch (error) {
    if (duplicatePrefix(error)) {
      return NextResponse.json({ error: "Já existe um serviço com essa sigla" }, { status: 409 })
    }
    console.error("Error creating service:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao criar serviço" }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  const auth = await requireAuth({ org: true, roles: ["ADMIN", "OWNER"] })
  if (!auth.ok) return auth.response
  const { ctx } = auth

  const parsed = await parseJson(request, serviceUpdateSchema)
  if (!parsed.ok) return parsed.response
  const { id, attendantIds, ...fields } = parsed.data

  try {
    const existing = await prisma.service.findUnique({ where: { id }, select: { orgId: true, isActive: true } })
    if (!existing || !canManageOrg(ctx, existing.orgId)) {
      return NextResponse.json({ error: "Serviço não encontrado" }, { status: 404 })
    }
    if (fields.isActive === true && !existing.isActive) {
      const limit = await planLimitError(existing.orgId, "services")
      if (limit) return NextResponse.json({ error: limit }, { status: 403 })
    }

    let validIds: string[] | null = null
    if (attendantIds) {
      validIds = await validAttendants(existing.orgId, attendantIds)
      if (!validIds) return NextResponse.json({ error: "Atendente não é da empresa" }, { status: 400 })
    }

    const service = await prisma.$transaction(async (tx) => {
      if (validIds) {
        await tx.serviceAttendant.deleteMany({ where: { serviceId: id, userId: { notIn: validIds } } })
        for (const userId of validIds) {
          await tx.serviceAttendant.upsert({
            where: { serviceId_userId: { serviceId: id, userId } },
            create: { serviceId: id, userId },
            update: {},
          })
        }
      }
      return tx.service.update({ where: { id }, data: fields, select: serviceSelect })
    })
    return NextResponse.json({ service: present(service) })
  } catch (error) {
    if (duplicatePrefix(error)) {
      return NextResponse.json({ error: "Já existe um serviço com essa sigla" }, { status: 409 })
    }
    console.error("Error updating service:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao atualizar serviço" }, { status: 500 })
  }
}
