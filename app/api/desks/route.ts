import { NextResponse } from "next/server"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { canManageOrg, requireAuth, resolveOrgId } from "@/lib/authz"
import { deskCreateSchema, deskUpdateSchema, parseJson } from "@/lib/validation"
import { isQueueManager } from "@/lib/queue-scope"
import { isDeskHeld, isMissingDeskTable } from "@/lib/desks"
import { planLimitError } from "@/lib/plan-limits"

// Locais de atendimento da empresa. Todos da empresa leem (para abrir o guichê);
// só ADMIN/OWNER cadastram, renomeiam e desativam.

const deskSelect = {
  id: true,
  name: true,
  isActive: true,
  openedById: true,
  openedAt: true,
  serviceIds: true,
  openedBy: { select: { id: true, name: true } },
} as const

type DeskRow = Prisma.ServiceDeskGetPayload<{ select: typeof deskSelect }>

function present(desk: DeskRow, userId: string) {
  const held = isDeskHeld(desk)
  return {
    id: desk.id,
    name: desk.name,
    isActive: desk.isActive,
    openBy: held && desk.openedBy ? { id: desk.openedBy.id, name: desk.openedBy.name } : null,
    openedAt: held ? desk.openedAt : null,
    serviceIds: held ? desk.serviceIds : [],
    mine: held && desk.openedById === userId,
  }
}

function duplicateName(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002"
}

export async function GET(request: Request) {
  const auth = await requireAuth({ org: true })
  if (!auth.ok) return auth.response
  const { ctx } = auth
  const orgId = resolveOrgId(ctx, new URL(request.url).searchParams.get("orgId"))
  if (!orgId) return NextResponse.json({ desks: [], myDesk: null })

  try {
    const rows = await prisma.serviceDesk.findMany({
      where: { orgId, ...(isQueueManager(ctx) ? {} : { isActive: true }) },
      select: deskSelect,
      orderBy: { name: "asc" },
    })
    const desks = rows.map((d) => present(d, ctx.userId))
    const myDesk = desks.find((d) => d.mine && d.isActive) ?? null
    return NextResponse.json({ desks, myDesk })
  } catch (error) {
    // Sem a tabela ainda, a tela do atendente cai no modo antigo (digitar o local).
    if (isMissingDeskTable(error)) return NextResponse.json({ desks: [], myDesk: null })
    console.error("Error fetching desks:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao buscar os locais de atendimento" }, { status: 500 })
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
  const parsed = await parseJson(request, deskCreateSchema)
  if (!parsed.ok) return parsed.response

  try {
    const limit = await planLimitError(orgId, "desks")
    if (limit) return NextResponse.json({ error: limit }, { status: 403 })
    const desk = await prisma.serviceDesk.create({ data: { orgId, name: parsed.data.name }, select: deskSelect })
    return NextResponse.json({ desk: present(desk, ctx.userId) }, { status: 201 })
  } catch (error) {
    if (duplicateName(error)) return NextResponse.json({ error: "Já existe um local com esse nome" }, { status: 409 })
    console.error("Error creating desk:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao cadastrar o local" }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  const auth = await requireAuth({ org: true, roles: ["ADMIN", "OWNER"] })
  if (!auth.ok) return auth.response
  const { ctx } = auth
  const parsed = await parseJson(request, deskUpdateSchema)
  if (!parsed.ok) return parsed.response
  const { id, ...fields } = parsed.data

  try {
    const existing = await prisma.serviceDesk.findUnique({ where: { id }, select: { orgId: true, isActive: true } })
    if (!existing || !canManageOrg(ctx, existing.orgId)) {
      return NextResponse.json({ error: "Local não encontrado" }, { status: 404 })
    }
    if (fields.isActive === true && !existing.isActive) {
      const limit = await planLimitError(existing.orgId, "desks")
      if (limit) return NextResponse.json({ error: limit }, { status: 403 })
    }
    // Desativar um local também o libera, para ninguém continuar chamando para ele.
    const data = fields.isActive === false ? { ...fields, openedById: null, openedAt: null, serviceIds: [] } : fields
    const desk = await prisma.serviceDesk.update({ where: { id }, data, select: deskSelect })
    return NextResponse.json({ desk: present(desk, ctx.userId) })
  } catch (error) {
    if (duplicateName(error)) return NextResponse.json({ error: "Já existe um local com esse nome" }, { status: 409 })
    console.error("Error updating desk:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao alterar o local" }, { status: 500 })
  }
}
