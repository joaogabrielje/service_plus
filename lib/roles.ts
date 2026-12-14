// Papéis de um vínculo (membership). Mantém em sincronia com o enum MembershipRole do Prisma.
export const ROLES = ["OWNER", "ADMIN", "EMPLOYEE", "EXTERNAL"] as const
export type Role = (typeof ROLES)[number]

/** Papéis que podem ser atribuídos pela aplicação. OWNER só é criado por script. */
export const ASSIGNABLE_ROLES = ["ADMIN", "EMPLOYEE", "EXTERNAL"] as const
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number]

export const ROLE_LABELS: Record<Role, string> = {
  OWNER: "Proprietário",
  ADMIN: "Administrador",
  EMPLOYEE: "Funcionário",
  EXTERNAL: "Externo",
}

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value)
}

export function isManagerRole(role: unknown): role is "OWNER" | "ADMIN" {
  return role === "OWNER" || role === "ADMIN"
}
