import { NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { isRole, type Role } from "@/lib/roles"

/** Dados de quem está chamando a API, sempre vindos da sessão (nunca do corpo da requisição). */
export interface AuthContext {
  userId: string
  email: string | null
  role: Role | null
  orgId: string | null
}

export type AuthResult = { ok: true; ctx: AuthContext } | { ok: false; response: NextResponse }

export function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status })
}

export async function getAuthContext(): Promise<AuthContext | null> {
  const session = await getServerSession(authOptions)
  const user = session?.user as
    | { id?: string; email?: string | null; role?: string | null; orgId?: string | null }
    | undefined
  if (!user?.id) return null
  return {
    userId: user.id,
    email: user.email ?? null,
    role: isRole(user.role) ? user.role : null,
    orgId: user.orgId ?? null,
  }
}

interface RequireOptions {
  /** Exige vínculo ativo com uma empresa (orgId na sessão). */
  org?: boolean
  /** Papéis permitidos. Vazio = qualquer usuário logado. */
  roles?: readonly Role[]
}

/** Exige sessão (e opcionalmente empresa e papel). Retorna 401/403 prontos para devolver. */
export async function requireAuth(options: RequireOptions = {}): Promise<AuthResult> {
  const ctx = await getAuthContext()
  if (!ctx) return { ok: false, response: jsonError("Não autorizado", 401) }
  return checkAccess(ctx, options)
}

export function checkAccess(ctx: AuthContext, options: RequireOptions = {}): AuthResult {
  if (options.roles && options.roles.length > 0) {
    if (!ctx.role || !options.roles.includes(ctx.role)) {
      return { ok: false, response: jsonError("Sem permissão para esta ação", 403) }
    }
  }
  // OWNER é administrador da plataforma e pode não ter empresa própria.
  if (options.org && !ctx.orgId && ctx.role !== "OWNER") {
    return { ok: false, response: jsonError("Usuário não vinculado a uma empresa", 403) }
  }
  return { ok: true, ctx }
}

/** OWNER gerencia qualquer empresa; ADMIN só a própria; os demais nenhuma. */
export function canManageOrg(ctx: AuthContext, orgId: string | null | undefined): boolean {
  if (!orgId) return false
  if (ctx.role === "OWNER") return true
  return ctx.role === "ADMIN" && ctx.orgId === orgId
}

/** Pode ler dados da empresa: OWNER qualquer uma; demais apenas a própria. */
export function canReadOrg(ctx: AuthContext, orgId: string | null | undefined): boolean {
  if (!orgId) return false
  if (ctx.role === "OWNER") return true
  return ctx.orgId === orgId
}

/**
 * Empresa sobre a qual a ação vai acontecer. Para quem não é OWNER é sempre a empresa da sessão,
 * mesmo que outra seja pedida. OWNER pode escolher uma empresa (ou usar a própria).
 */
export function resolveOrgId(ctx: AuthContext, requested?: string | null): string | null {
  if (ctx.role === "OWNER") return requested || ctx.orgId
  return ctx.orgId
}

/** Filtro de atendimentos/relatórios por papel: OWNER tudo, ADMIN a empresa, demais só os próprios. */
export function attendanceScope(ctx: AuthContext): { orgId?: string; userId?: string } {
  if (ctx.role === "OWNER") return {}
  if (ctx.role === "ADMIN" && ctx.orgId) return { orgId: ctx.orgId }
  return { userId: ctx.userId }
}

/** Papéis que quem chama pode atribuir a outra pessoa. OWNER nunca é atribuível. */
export function canAssignRole(ctx: AuthContext, role: Role): boolean {
  if (role === "OWNER") return false
  return ctx.role === "OWNER" || ctx.role === "ADMIN"
}
