import { describe, expect, it } from "vitest"
import {
  PRIORITY_LEVEL,
  PRIORITY_REASONS,
  SELECTABLE_REASONS,
  compareQueue,
  priorityLabel,
  resolvePriority,
} from "@/lib/priority"
import { callableWhere, canActOnItem, visibleWhere } from "@/lib/queue-scope"
import { normalizePrefix, ticketPrefix } from "@/lib/ticket-format"
import type { AuthContext } from "@/lib/authz"

describe("prioridade legal", () => {
  it("todos os grupos da Lei 10.048 (red. 14.626/2023) podem ser escolhidos", () => {
    for (const key of ["IDOSO_60", "PCD", "TEA", "GESTANTE", "LACTANTE", "CRIANCA_COLO", "OBESO", "MOBILIDADE_REDUZIDA", "DOADOR_SANGUE"]) {
      expect(SELECTABLE_REASONS).toContain(key)
    }
    expect(SELECTABLE_REASONS).not.toContain("PREFERENCIAL")
  })

  it("80+ vem antes dos demais idosos e doador de sangue depois de todos os prioritários", () => {
    expect(PRIORITY_REASONS.IDOSO_80.level).toBeGreaterThan(PRIORITY_REASONS.IDOSO_60.level)
    for (const key of SELECTABLE_REASONS) {
      if (key === "NORMAL" || key === "DOADOR_SANGUE") continue
      expect(PRIORITY_REASONS[key].level).toBeGreaterThan(PRIORITY_REASONS.DOADOR_SANGUE.level)
    }
    expect(PRIORITY_REASONS.DOADOR_SANGUE.level).toBeGreaterThan(PRIORITY_LEVEL.NORMAL)
  })

  it("ordena a fila pela lei e, no mesmo nível, por ordem de chegada", () => {
    const t = (min: number) => new Date(Date.UTC(2026, 11, 14, 12, min))
    const fila = [
      { id: "normal", priority: 0, queuedAt: t(1) },
      { id: "doador", priority: PRIORITY_LEVEL.BLOOD_DONOR, queuedAt: t(2) },
      { id: "gestante", priority: PRIORITY_LEVEL.LEGAL, queuedAt: t(5) },
      { id: "pcd", priority: PRIORITY_LEVEL.LEGAL, queuedAt: t(3) },
      { id: "idoso80", priority: PRIORITY_LEVEL.ELDERLY_80, queuedAt: t(9) },
      { id: "urgente", priority: PRIORITY_LEVEL.URGENT, queuedAt: t(10) },
    ]
    expect([...fila].sort(compareQueue).map((i) => i.id)).toEqual([
      "urgente",
      "idoso80",
      "pcd",
      "gestante",
      "doador",
      "normal",
    ])
  })

  it("aceita o motivo novo e o número antigo", () => {
    expect(resolvePriority({ priorityReason: "IDOSO_80" })).toEqual({ priority: 7, priorityReason: "IDOSO_80" })
    expect(resolvePriority({ priorityReason: "NORMAL" })).toEqual({ priority: 0, priorityReason: null })
    expect(resolvePriority({ priority: 5 })).toEqual({ priority: 5, priorityReason: "PREFERENCIAL" })
    expect(resolvePriority({ priority: 10 })).toEqual({ priority: 10, priorityReason: "URGENCIA" })
    expect(resolvePriority({})).toEqual({ priority: 0, priorityReason: null })
  })

  it("etiqueta mostra o motivo e reconhece senhas antigas", () => {
    expect(priorityLabel({ priority: 3, priorityReason: "DOADOR_SANGUE" })).toBe("Doador de sangue")
    expect(priorityLabel({ priority: 5, priorityReason: null })).toBe("Preferencial")
    expect(priorityLabel({ priority: 10, priorityReason: null })).toBe("Urgente")
    expect(priorityLabel({ priority: 0, priorityReason: null })).toBeNull()
  })
})

describe("siglas", () => {
  it("fila geral continua A e P", () => {
    expect(ticketPrefix(0)).toBe("A")
    expect(ticketPrefix(3)).toBe("P")
    expect(ticketPrefix(5)).toBe("P")
  })

  it("sigla de serviço vira maiúscula sem acento", () => {
    expect(normalizePrefix("tr")).toBe("TR")
    expect(normalizePrefix("Psí 1")).toBe("PSI")
  })
})

describe("quem vê e quem chama", () => {
  const emp: AuthContext = { userId: "u1", email: null, role: "EMPLOYEE", orgId: "org-1" }
  const admin: AuthContext = { userId: "a1", email: null, role: "ADMIN", orgId: "org-1" }
  const waiting = (over: Partial<{ attendantId: string | null; serviceId: string | null; targetUserId: string | null }>) => ({
    attendantId: null,
    serviceId: null,
    targetUserId: null,
    status: "WAITING",
    ...over,
  })

  it("funcionário com serviço chama só os dele e os encaminhados a ele", () => {
    expect(callableWhere(emp, ["s-tr"])).toEqual({
      OR: [{ targetUserId: "u1" }, { serviceId: { in: ["s-tr"] }, targetUserId: null }],
    })
    expect(canActOnItem(emp, waiting({ serviceId: "s-tr" }), ["s-tr"])).toBe(true)
    expect(canActOnItem(emp, waiting({ serviceId: "s-ps" }), ["s-tr"])).toBe(false)
    expect(canActOnItem(emp, waiting({ serviceId: "s-tr", targetUserId: "outro" }), ["s-tr"])).toBe(false)
    expect(canActOnItem(emp, waiting({ serviceId: "s-ps", targetUserId: "u1" }), ["s-tr"])).toBe(true)
  })

  it("funcionário sem serviço fica com a fila geral", () => {
    expect(canActOnItem(emp, waiting({}), [])).toBe(true)
    expect(canActOnItem(emp, waiting({ serviceId: "s-tr" }), [])).toBe(false)
  })

  it("gestor vê tudo, mas não chama a senha encaminhada a outra pessoa no 'chamar próxima'", () => {
    expect(visibleWhere(admin, [])).toEqual({})
    expect(callableWhere(admin, [])).toEqual({ OR: [{ targetUserId: "a1" }, { targetUserId: null }] })
    expect(canActOnItem(admin, waiting({ serviceId: "s-ps", attendantId: "outro" }), [])).toBe(true)
  })
})
