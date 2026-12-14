import { describe, expect, it, vi } from "vitest"

vi.mock("next-auth", () => ({ getServerSession: vi.fn(async () => null) }))
vi.mock("@/lib/auth", () => ({ authOptions: {} }))

import {
  attendanceScope,
  canAssignRole,
  canManageOrg,
  canReadOrg,
  checkAccess,
  resolveOrgId,
  type AuthContext,
} from "@/lib/authz"

const owner: AuthContext = { userId: "o", email: null, role: "OWNER", orgId: null }
const admin: AuthContext = { userId: "a", email: null, role: "ADMIN", orgId: "org-1" }
const employee: AuthContext = { userId: "e", email: null, role: "EMPLOYEE", orgId: "org-1" }
const external: AuthContext = { userId: "x", email: null, role: "EXTERNAL", orgId: "org-1" }
const noCompany: AuthContext = { userId: "n", email: null, role: null, orgId: null }

describe("canManageOrg", () => {
  it("OWNER gerencia qualquer empresa", () => {
    expect(canManageOrg(owner, "org-9")).toBe(true)
  })
  it("ADMIN só gerencia a própria empresa", () => {
    expect(canManageOrg(admin, "org-1")).toBe(true)
    expect(canManageOrg(admin, "org-2")).toBe(false)
  })
  it("funcionário e externo não gerenciam", () => {
    expect(canManageOrg(employee, "org-1")).toBe(false)
    expect(canManageOrg(external, "org-1")).toBe(false)
  })
  it("sem empresa informada é negado", () => {
    expect(canManageOrg(owner, null)).toBe(false)
  })
})

describe("canReadOrg", () => {
  it("só a própria empresa, salvo OWNER", () => {
    expect(canReadOrg(employee, "org-1")).toBe(true)
    expect(canReadOrg(employee, "org-2")).toBe(false)
    expect(canReadOrg(owner, "org-2")).toBe(true)
  })
})

describe("resolveOrgId", () => {
  it("ignora a empresa pedida por quem não é OWNER", () => {
    expect(resolveOrgId(admin, "org-2")).toBe("org-1")
    expect(resolveOrgId(employee, "org-2")).toBe("org-1")
  })
  it("OWNER pode escolher a empresa", () => {
    expect(resolveOrgId(owner, "org-2")).toBe("org-2")
  })
})

describe("attendanceScope", () => {
  it("OWNER vê tudo, ADMIN a empresa, demais só os próprios", () => {
    expect(attendanceScope(owner)).toEqual({})
    expect(attendanceScope(admin)).toEqual({ orgId: "org-1" })
    expect(attendanceScope(employee)).toEqual({ userId: "e" })
    expect(attendanceScope(external)).toEqual({ userId: "x" })
  })
})

describe("canAssignRole", () => {
  it("ninguém atribui OWNER pela aplicação", () => {
    expect(canAssignRole(owner, "OWNER")).toBe(false)
    expect(canAssignRole(admin, "OWNER")).toBe(false)
  })
  it("ADMIN e OWNER atribuem os outros papéis", () => {
    expect(canAssignRole(admin, "ADMIN")).toBe(true)
    expect(canAssignRole(owner, "EMPLOYEE")).toBe(true)
  })
  it("funcionário não atribui papel", () => {
    expect(canAssignRole(employee, "EMPLOYEE")).toBe(false)
  })
})

describe("checkAccess", () => {
  it("bloqueia papel não permitido com 403", () => {
    const result = checkAccess(employee, { roles: ["ADMIN", "OWNER"] })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.response.status).toBe(403)
  })
  it("exige empresa quando pedido", () => {
    const result = checkAccess(noCompany, { org: true })
    expect(result.ok).toBe(false)
  })
  it("OWNER passa mesmo sem empresa", () => {
    expect(checkAccess(owner, { org: true, roles: ["OWNER"] }).ok).toBe(true)
  })
})
