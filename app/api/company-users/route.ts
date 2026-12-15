import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { canAssignRole, canManageOrg, requireAuth, resolveOrgId } from "@/lib/authz"
import { companyUserCreateSchema, parseJson } from "@/lib/validation"
import { createPasswordResetToken, INVITE_TOKEN_TTL_MINUTES, sendInviteEmail } from "@/lib/password-reset"
import { planLimitError } from "@/lib/plan-limits"

const MANAGERS = ["ADMIN", "OWNER"] as const

export async function GET(request: Request) {
  const auth = await requireAuth({ org: true, roles: MANAGERS })
  if (!auth.ok) return auth.response
  const { ctx } = auth

  const requested = new URL(request.url).searchParams.get("orgId")
  // OWNER sem empresa escolhida vê todos os usuários da plataforma.
  const ownerSeesAll = ctx.role === "OWNER" && (!requested || requested === "all")

  try {
    if (ownerSeesAll) {
      const users = await prisma.user.findMany({
        select: {
          id: true,
          name: true,
          email: true,
          status: true,
          createdAt: true,
          memberships: {
            where: { isDeleted: false },
            select: { role: true, orgId: true, organization: { select: { name: true } } },
            orderBy: { createdAt: "asc" },
          },
        },
        orderBy: { createdAt: "desc" },
      })
      return NextResponse.json({
        users: users.map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          status: u.status,
          createdAt: u.createdAt,
          role: u.memberships[0]?.role ?? null,
          organizationId: u.memberships[0]?.orgId ?? null,
          organizationName: u.memberships[0]?.organization?.name ?? null,
        })),
      })
    }

    const orgId = resolveOrgId(ctx, requested)
    if (!orgId || !canManageOrg(ctx, orgId)) {
      return NextResponse.json({ error: "Sem permissão para esta empresa" }, { status: 403 })
    }
    const memberships = await prisma.membership.findMany({
      where: { orgId, isDeleted: false },
      include: {
        user: { select: { id: true, name: true, email: true, status: true, createdAt: true } },
        organization: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
    })
    return NextResponse.json({
      users: memberships.map((m) => ({
        id: m.user.id,
        name: m.user.name,
        email: m.user.email,
        status: m.status === "ACTIVE" && m.user.status === "ACTIVE" ? "ACTIVE" : "INACTIVE",
        createdAt: m.user.createdAt,
        role: m.role,
        organizationId: m.orgId,
        organizationName: m.organization.name,
      })),
    })
  } catch (error) {
    console.error("Error fetching company users:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}

// Cria o usuário sem senha e envia um convite por e-mail para ele definir a própria senha.
export async function POST(request: Request) {
  const auth = await requireAuth({ org: true, roles: MANAGERS })
  if (!auth.ok) return auth.response
  const { ctx } = auth

  const parsed = await parseJson(request, companyUserCreateSchema)
  if (!parsed.ok) return parsed.response
  const { name, email, role } = parsed.data

  const orgId = resolveOrgId(ctx, parsed.data.orgId)
  if (!orgId || !canManageOrg(ctx, orgId)) {
    return NextResponse.json({ error: "Selecione uma empresa válida" }, { status: 400 })
  }
  if (!canAssignRole(ctx, role)) {
    return NextResponse.json({ error: "Função inválida" }, { status: 400 })
  }

  try {
    const existingUser = await prisma.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" } },
      select: { id: true },
    })
    if (existingUser) {
      return NextResponse.json(
        { error: "Este e-mail já tem conta. Peça para a pessoa solicitar vínculo com a empresa." },
        { status: 400 },
      )
    }

    const org = await prisma.organization.findUnique({ where: { id: orgId }, select: { name: true } })
    if (!org) return NextResponse.json({ error: "Empresa não encontrada" }, { status: 404 })
    const limit = await planLimitError(orgId, "attendants")
    if (limit) return NextResponse.json({ error: limit }, { status: 403 })

    const newUser = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({ data: { name, email, status: "ACTIVE" } })
      await tx.membership.create({ data: { userId: user.id, orgId, role, status: "ACTIVE" } })
      return user
    })

    const token = await createPasswordResetToken(newUser.id, INVITE_TOKEN_TTL_MINUTES)
    const inviteSent = await sendInviteEmail(newUser.email, org.name, token)

    return NextResponse.json({
      message: inviteSent
        ? "Usuário criado. Enviamos um convite por e-mail para ele criar a senha."
        : "Usuário criado, mas o e-mail de convite não foi enviado. Peça para ele usar \"Esqueceu a senha?\" na tela de login.",
      inviteSent,
      user: { id: newUser.id, name: newUser.name, email: newUser.email },
    })
  } catch (error) {
    console.error("Error creating company user:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
