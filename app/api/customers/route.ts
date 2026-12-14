import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { canManageOrg, requireAuth, resolveOrgId } from "@/lib/authz"
import { customerSchema, parseJson } from "@/lib/validation"

// Listar clientes da empresa da sessão (OWNER pode escolher a empresa com ?org=).
export async function GET(request: Request) {
  const auth = await requireAuth({ org: true })
  if (!auth.ok) return auth.response

  const requested = new URL(request.url).searchParams.get("org")
  const orgId = resolveOrgId(auth.ctx, requested)
  if (!orgId) return NextResponse.json({ customers: [] })

  try {
    const customers = await prisma.customer.findMany({
      where: { orgId, isDeleted: false },
      orderBy: { name: "asc" },
    })
    return NextResponse.json({ customers })
  } catch (error) {
    console.error("Error fetching customers:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao buscar clientes" }, { status: 500 })
  }
}

// Criar cliente sempre na empresa da sessão.
export async function POST(request: Request) {
  const auth = await requireAuth({ org: true })
  if (!auth.ok) return auth.response

  const parsed = await parseJson(request, customerSchema)
  if (!parsed.ok) return parsed.response
  const { orgId: requestedOrg, ...data } = parsed.data

  const orgId = resolveOrgId(auth.ctx, requestedOrg)
  if (!orgId) return NextResponse.json({ error: "Usuário não vinculado a uma empresa" }, { status: 403 })

  try {
    const customer = await prisma.customer.create({
      data: {
        ...data,
        userId: auth.ctx.userId,
        orgId,
        isDeleted: false,
        status: "ACTIVE",
      },
    })
    return NextResponse.json({ customer }, { status: 201 })
  } catch (error) {
    console.error("Error creating customer:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao cadastrar cliente" }, { status: 500 })
  }
}

// Exclusão lógica: só administradores da empresa do cliente (ou OWNER).
export async function DELETE(request: Request) {
  const auth = await requireAuth({ org: true, roles: ["ADMIN", "OWNER"] })
  if (!auth.ok) return auth.response

  const id = new URL(request.url).searchParams.get("id")
  if (!id) return NextResponse.json({ error: "ID não informado" }, { status: 400 })

  try {
    const customer = await prisma.customer.findUnique({ where: { id }, select: { id: true, orgId: true } })
    if (!customer || !canManageOrg(auth.ctx, customer.orgId)) {
      return NextResponse.json({ error: "Cliente não encontrado" }, { status: 404 })
    }
    await prisma.customer.update({ where: { id }, data: { isDeleted: true, status: "INACTIVE" } })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error deleting customer:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao excluir cliente" }, { status: 500 })
  }
}
