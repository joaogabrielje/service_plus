import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"
import { prisma } from "@/lib/prisma"
import { canAssignRole, canManageOrg, requireAuth } from "@/lib/authz"
import { linkUserSchema, parseJson } from "@/lib/validation"
import { planLimitError } from "@/lib/plan-limits"

// Vincula um usuário existente a uma empresa.
// - { userId, orgId, role }: ADMIN da empresa (ou OWNER) vincula diretamente.
// - { email, password, role? }: o próprio usuário digita a senha na frente do administrador,
//   o que confirma que ele concorda; só vale para quem ainda não tem empresa.
export async function POST(request: Request) {
  const auth = await requireAuth({ org: true, roles: ["ADMIN", "OWNER"] })
  if (!auth.ok) return auth.response
  const { ctx } = auth

  const parsed = await parseJson(request, linkUserSchema)
  if (!parsed.ok) return parsed.response
  const data = parsed.data

  try {
    if ("userId" in data) {
      if (!canManageOrg(ctx, data.orgId)) {
        return NextResponse.json({ error: "Sem permissão para esta empresa" }, { status: 403 })
      }
      if (!canAssignRole(ctx, data.role)) return NextResponse.json({ error: "Função inválida" }, { status: 400 })

      const user = await prisma.user.findUnique({ where: { id: data.userId }, select: { id: true } })
      if (!user) return NextResponse.json({ error: "Usuário não encontrado." }, { status: 404 })

      const existing = await prisma.membership.findUnique({
        where: { userId_orgId: { userId: data.userId, orgId: data.orgId } },
      })
      if (existing && !existing.isDeleted && existing.status === "ACTIVE") {
        return NextResponse.json({ error: "Usuário já vinculado à organização." }, { status: 400 })
      }
      const limit = await planLimitError(data.orgId, "attendants")
      if (limit) return NextResponse.json({ error: limit }, { status: 403 })
      const membership = existing
        ? await prisma.membership.update({
            where: { id: existing.id },
            data: { role: data.role, status: "ACTIVE", isDeleted: false },
            include: { user: { select: { id: true, name: true, email: true, status: true } } },
          })
        : await prisma.membership.create({
            data: { userId: data.userId, orgId: data.orgId, role: data.role, status: "ACTIVE" },
            include: { user: { select: { id: true, name: true, email: true, status: true } } },
          })
      return NextResponse.json(membership, { status: 201 })
    }

    const orgId = ctx.orgId
    if (!orgId) return NextResponse.json({ error: "Sem empresa vinculada." }, { status: 403 })
    const role = data.role ?? "EMPLOYEE"
    if (!canAssignRole(ctx, role)) return NextResponse.json({ error: "Função inválida" }, { status: 400 })

    const user = await prisma.user.findFirst({
      where: { email: { equals: data.email, mode: "insensitive" } },
    })
    const valid = user?.password ? await bcrypt.compare(data.password, user.password) : false
    if (!user || !valid) {
      return NextResponse.json({ error: "E-mail ou senha do usuário inválidos." }, { status: 400 })
    }

    const hasMembership = await prisma.membership.findFirst({
      where: { userId: user.id, isDeleted: false, status: "ACTIVE" },
      select: { id: true },
    })
    if (hasMembership) {
      return NextResponse.json({ error: "Usuário já está vinculado a uma empresa." }, { status: 409 })
    }
    const limit = await planLimitError(orgId, "attendants")
    if (limit) return NextResponse.json({ error: limit }, { status: 403 })

    await prisma.membership.upsert({
      where: { userId_orgId: { userId: user.id, orgId } },
      update: { role, status: "ACTIVE", isDeleted: false },
      create: { userId: user.id, orgId, role, status: "ACTIVE" },
    })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[users/link] erro:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro ao criar vínculo." }, { status: 500 })
  }
}
