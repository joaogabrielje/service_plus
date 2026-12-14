import { describe, expect, it } from "vitest"
import {
  attendanceCreateSchema,
  linkRequestCreateSchema,
  membershipCreateSchema,
  registerSchema,
} from "@/lib/validation"

describe("registerSchema", () => {
  it("descarta empresa e papel enviados pelo formulário", () => {
    const result = registerSchema.safeParse({
      name: "Ana",
      email: "ANA@Exemplo.com ",
      password: "senha-forte-1",
      orgId: "org-1",
      role: "ADMIN",
    })
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data).toEqual({ name: "Ana", email: "ana@exemplo.com", password: "senha-forte-1" })
    }
  })
  it("recusa senha curta", () => {
    expect(registerSchema.safeParse({ name: "Ana", email: "a@b.com", password: "123" }).success).toBe(false)
  })
})

describe("membershipCreateSchema", () => {
  it("não aceita OWNER nem papéis inventados", () => {
    expect(membershipCreateSchema.safeParse({ userId: "u1", role: "OWNER" }).success).toBe(false)
    expect(membershipCreateSchema.safeParse({ userId: "u1", role: "SUPERUSER" }).success).toBe(false)
  })
})

describe("attendanceCreateSchema", () => {
  it("recusa saída antes da entrada", () => {
    const result = attendanceCreateSchema.safeParse({
      checkIn: "2026-01-02T10:00:00.000Z",
      checkOut: "2026-01-02T09:00:00.000Z",
    })
    expect(result.success).toBe(false)
  })
})

describe("linkRequestCreateSchema", () => {
  it("exige CNPJ ou empresa", () => {
    expect(linkRequestCreateSchema.safeParse({}).success).toBe(false)
    expect(linkRequestCreateSchema.safeParse({ cnpj: "11.222.333/0001-81" }).success).toBe(true)
  })
})
