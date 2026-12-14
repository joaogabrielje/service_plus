import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { canManageOrg, requireAuth, resolveOrgId } from "@/lib/authz"
import { parseJson, supportTypeCreateSchema, supportTypeUpdateSchema } from "@/lib/validation"

export async function GET(request: Request) {
  const auth = await requireAuth({ org: true })
  if (!auth.ok) return auth.response

  const orgId = resolveOrgId(auth.ctx, new URL(request.url).searchParams.get("orgId"))
  if (!orgId) return NextResponse.json({ types: [] })

  try {
    const types = await prisma.supportType.findMany({
      where: { status: "ACTIVE", isDeleted: false, orgId },
      orderBy: { name: "asc" },
    })
    return NextResponse.json({ types })
  } catch (error) {
    console.error("Error fetching support types:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao buscar tipos" }, { status: 500 })
  }
}

// Qualquer membro da empresa pode criar um tipo (usado no formulário de atendimento).
export async function POST(request: Request) {
  const auth = await requireAuth({ org: true })
  if (!auth.ok) return auth.response

  const parsed = await parseJson(request, supportTypeCreateSchema)
  if (!parsed.ok) return parsed.response
  const orgId = resolveOrgId(auth.ctx, parsed.data.orgId)
  if (!orgId) return NextResponse.json({ error: "Usuário não vinculado a uma empresa" }, { status: 403 })

  try {
    const exists = await prisma.supportType.findFirst({
      where: { name: parsed.data.name, orgId, isDeleted: false },
    })
    if (exists) return NextResponse.json({ error: "Tipo já existe" }, { status: 400 })
    const type = await prisma.supportType.create({
      data: { name: parsed.data.name, orgId, status: "ACTIVE", isDeleted: false },
    })
    return NextResponse.json({ type }, { status: 201 })
  } catch (error) {
    console.error("Error creating support type:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao criar tipo" }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  const auth = await requireAuth({ org: true, roles: ["ADMIN", "OWNER"] })
  if (!auth.ok) return auth.response

  const parsed = await parseJson(request, supportTypeUpdateSchema)
  if (!parsed.ok) return parsed.response
  const { id, name, status } = parsed.data

  try {
    const existing = await prisma.supportType.findUnique({ where: { id } })
    if (!existing || !canManageOrg(auth.ctx, existing.orgId)) {
      return NextResponse.json({ error: "Tipo não encontrado" }, { status: 404 })
    }
    const updated = await prisma.supportType.update({
      where: { id },
      data: { ...(name ? { name } : {}), ...(status ? { status } : {}) },
    })
    return NextResponse.json({ updated })
  } catch (error) {
    console.error("Error updating support type:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao editar tipo" }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  const auth = await requireAuth({ org: true, roles: ["ADMIN", "OWNER"] })
  if (!auth.ok) return auth.response

  const id = new URL(request.url).searchParams.get("id")
  if (!id) return NextResponse.json({ error: "ID não informado" }, { status: 400 })

  try {
    const existing = await prisma.supportType.findUnique({ where: { id } })
    if (!existing || !canManageOrg(auth.ctx, existing.orgId)) {
      return NextResponse.json({ error: "Tipo não encontrado" }, { status: 404 })
    }
    await prisma.supportType.update({ where: { id }, data: { isDeleted: true, status: "INACTIVE" } })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error deleting support type:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao excluir tipo" }, { status: 500 })
  }
}
