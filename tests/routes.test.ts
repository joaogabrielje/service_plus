import { beforeEach, describe, expect, it, vi } from "vitest"
import { createPrismaMock, jsonRequest, sessionState, setSession } from "./helpers"

const prismaMock = vi.hoisted(() => ({ current: null as unknown as ReturnType<typeof createPrismaMock> }))

vi.mock("next-auth", () => ({
  getServerSession: vi.fn(async () => (sessionState.user ? { user: sessionState.user } : null)),
}))
vi.mock("@/lib/auth", () => ({ authOptions: {} }))
vi.mock("@/lib/prisma", () => ({
  get prisma() {
    return prismaMock.current
  },
}))
vi.mock("bcryptjs", () => ({
  default: { hash: vi.fn(async () => "hashed"), compare: vi.fn(async () => false) },
}))
vi.mock("@/lib/email", () => ({ sendEmail: vi.fn(async () => true), appBaseUrl: () => "http://localhost" }))

import * as customers from "@/app/api/customers/route"
import * as memberships from "@/app/api/memberships/route"
import * as register from "@/app/api/auth/register/route"
import * as attendances from "@/app/api/attendances/route"
import * as usersAll from "@/app/api/users/all/route"
import * as organizations from "@/app/api/organizations/route"
import * as queues from "@/app/api/queues/route"
import * as callNext from "@/app/api/queues/call-next/route"
import * as panel from "@/app/api/queues/panel/route"
import * as forward from "@/app/api/queues/forward/route"
import * as services from "@/app/api/services/route"
import * as desks from "@/app/api/desks/route"
import * as deskOpen from "@/app/api/desks/open/route"
import * as deskClose from "@/app/api/desks/close/route"
import * as queueReport from "@/app/api/reports/queue/route"
import * as health from "@/app/api/health/route"
import * as signupCompany from "@/app/api/auth/signup-company/route"
import * as orgPlan from "@/app/api/organizations/[id]/plan/route"
import { Prisma } from "@prisma/client"

const ADMIN = { id: "admin-1", role: "ADMIN", orgId: "org-1" }
const EMPLOYEE = { id: "emp-1", role: "EMPLOYEE", orgId: "org-1" }
const OWNER = { id: "owner-1", role: "OWNER", orgId: null }

beforeEach(() => {
  prismaMock.current = createPrismaMock()
  setSession(null)
})

describe("sem sessão", () => {
  it("rotas protegidas devolvem 401", async () => {
    const responses = await Promise.all([
      customers.GET(jsonRequest("/api/customers", "GET")),
      memberships.GET(jsonRequest("/api/memberships", "GET")),
      attendances.GET(),
      usersAll.GET(),
      queues.GET(jsonRequest("/api/queues", "GET")),
    ])
    for (const res of responses) expect(res.status).toBe(401)
    expect(prismaMock.current.customer.findMany).not.toHaveBeenCalled()
  })
})

describe("isolamento por empresa", () => {
  it("funcionário não lê clientes de outra empresa passando ?org=", async () => {
    setSession(EMPLOYEE)
    await customers.GET(jsonRequest("/api/customers?org=org-2", "GET"))
    const where = prismaMock.current.customer.findMany.mock.calls[0][0].where
    expect(where.orgId).toBe("org-1")
  })

  it("cliente é criado na empresa da sessão mesmo se o corpo pedir outra", async () => {
    setSession(ADMIN)
    const res = await customers.POST(jsonRequest("/api/customers", "POST", { name: "Cliente", orgId: "org-2" }))
    expect(res.status).toBeLessThan(300)
    const data = prismaMock.current.customer.create.mock.calls[0][0].data
    expect(data.orgId).toBe("org-1")
  })

  it("funcionário só vê os próprios atendimentos", async () => {
    setSession(EMPLOYEE)
    await attendances.GET()
    const where = prismaMock.current.attendance.findMany.mock.calls[0][0].where
    expect(where.userId).toBe("emp-1")
    expect(where.isDeleted).toBe(false)
  })
})

describe("papéis", () => {
  it("funcionário não gerencia vínculos (403)", async () => {
    setSession(EMPLOYEE)
    const res = await memberships.POST(jsonRequest("/api/memberships", "POST", { userId: "u2", role: "ADMIN" }))
    expect(res.status).toBe(403)
    expect(prismaMock.current.membership.create).not.toHaveBeenCalled()
  })

  it("ninguém vira OWNER pela API", async () => {
    setSession(ADMIN)
    const res = await memberships.POST(jsonRequest("/api/memberships", "POST", { userId: "u2", role: "OWNER" }))
    expect(res.status).toBe(400)
    expect(prismaMock.current.membership.create).not.toHaveBeenCalled()
  })

  it("ADMIN não mexe em vínculo de outra empresa", async () => {
    setSession(ADMIN)
    const res = await memberships.GET(jsonRequest("/api/memberships?orgId=org-2", "GET"))
    expect(res.status).toBe(200)
    const where = prismaMock.current.membership.findMany.mock.calls[0][0].where
    expect(where.orgId).toBe("org-1")
  })

  it("só OWNER lista todos os usuários", async () => {
    setSession(ADMIN)
    expect((await usersAll.GET()).status).toBe(403)
    setSession(OWNER)
    expect((await usersAll.GET()).status).toBe(200)
  })

  it("só OWNER cria empresa", async () => {
    setSession(ADMIN)
    const form = new FormData()
    form.set("name", "Nova")
    form.set("cnpj", "11222333000181")
    const res = await organizations.POST(new Request("http://localhost/api/organizations", { method: "POST", body: form }))
    expect(res.status).toBe(403)
    expect(prismaMock.current.organization.create).not.toHaveBeenCalled()
  })
})

describe("cadastro público", () => {
  it("ignora empresa e papel enviados", async () => {
    const res = await register.POST(
      jsonRequest("/api/auth/register", "POST", {
        name: "Ana",
        email: "ana@exemplo.com",
        password: "senha-forte-1",
        orgId: "org-1",
        role: "ADMIN",
      }),
    )
    expect(res.status).toBe(201)
    const data = prismaMock.current.user.create.mock.calls[0][0].data
    expect(data).toEqual({ name: "Ana", email: "ana@exemplo.com", password: "hashed" })
    expect(prismaMock.current.membership.create).not.toHaveBeenCalled()
  })
})

describe("fila", () => {
  it("funcionário não remove da fila o atendimento de outra pessoa", async () => {
    setSession(EMPLOYEE)
    prismaMock.current.queue.findUnique.mockResolvedValue({
      id: "q1",
      orgId: "org-1",
      isDeleted: false,
      attendantId: "outra-pessoa",
    })
    const res = await queues.DELETE(jsonRequest("/api/queues?id=q1", "DELETE"))
    expect(res.status).toBe(403)
    expect(prismaMock.current.queue.update).not.toHaveBeenCalled()
  })

  it("gestor remove da fila mesmo com outro atendente", async () => {
    setSession(ADMIN)
    prismaMock.current.queue.findUnique.mockResolvedValue({
      id: "q1",
      orgId: "org-1",
      isDeleted: false,
      attendantId: "outra-pessoa",
    })
    const res = await queues.DELETE(jsonRequest("/api/queues?id=q1", "DELETE"))
    expect(res.status).toBe(200)
  })
})

describe("senhas", () => {
  it("primeira senha normal do dia é A001 e preferencial é P001", async () => {
    setSession(EMPLOYEE)
    const normal = await queues.POST(jsonRequest("/api/queues", "POST", { visitorName: "Maria" }))
    expect(normal.status).toBe(201)
    expect((await normal.json()).item.ticketCode).toBe("A001")

    const pref = await queues.POST(jsonRequest("/api/queues", "POST", { priority: 5 }))
    expect((await pref.json()).item.ticketCode).toBe("P001")
  })

  it("continua a numeração do dia", async () => {
    setSession(EMPLOYEE)
    prismaMock.current.queue.findFirst.mockResolvedValue({ ticketNumber: 11 })
    const res = await queues.POST(jsonRequest("/api/queues", "POST", {}))
    const data = prismaMock.current.queue.create.mock.calls[0][0].data
    expect(res.status).toBe(201)
    expect(data.ticketCode).toBe("A012")
    expect(data.orgId).toBe("org-1")
  })

  it("se duas senhas saem juntas, a segunda pega o número seguinte", async () => {
    setSession(EMPLOYEE)
    prismaMock.current.queue.findFirst.mockResolvedValueOnce({ ticketNumber: 3 })
    prismaMock.current.queue.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError("duplicada", { code: "P2002", clientVersion: "5.22.0" }),
    )
    const res = await queues.POST(jsonRequest("/api/queues", "POST", {}))
    expect(res.status).toBe(201)
    expect((await res.json()).item.ticketCode).toBe("A005")
  })

  it("conta também as senhas antigas sem sigla gravada", async () => {
    setSession(EMPLOYEE)
    await queues.POST(jsonRequest("/api/queues", "POST", {}))
    const where = prismaMock.current.queue.findFirst.mock.calls[0][0].where
    expect(where.OR).toEqual([{ ticketPrefix: "A" }, { ticketPrefix: null, ticketCode: { startsWith: "A" } }])
  })

  it("chamar próxima pega a mais antiga e passa para quem chamou", async () => {
    setSession(EMPLOYEE)
    prismaMock.current.queue.findFirst.mockResolvedValue({ id: "q9" })
    prismaMock.current.queue.findUnique.mockResolvedValue({ id: "q9", ticketCode: "A003" })
    const res = await callNext.POST(jsonRequest("/api/queues/call-next", "POST", { counter: "Guichê 2" }))
    expect(res.status).toBe(200)
    const args = prismaMock.current.queue.updateMany.mock.calls[0][0]
    expect(args.where).toMatchObject({ id: "q9", status: "WAITING" })
    expect(args.data).toMatchObject({ status: "CALLED", attendantId: "emp-1", counter: "Guichê 2" })
    const order = prismaMock.current.queue.findFirst.mock.calls[0][0].orderBy
    expect(order).toEqual([{ priority: "desc" }, { queuedAt: "asc" }])
  })

  it("chamar próxima com fila vazia avisa", async () => {
    setSession(EMPLOYEE)
    const res = await callNext.POST(jsonRequest("/api/queues/call-next", "POST", {}))
    expect(res.status).toBe(404)
  })

  it("o painel não expõe nomes", async () => {
    setSession(EMPLOYEE)
    await panel.GET(jsonRequest("/api/queues/panel", "GET"))
    const select = prismaMock.current.queue.findMany.mock.calls[0][0].select
    expect(Object.keys(select).sort()).toEqual(["calledAt", "counter", "id", "ticketCode"])
    // As próximas 3 são as que esperam há mais tempo, também sem nome.
    const next = prismaMock.current.queue.findMany.mock.calls[1][0]
    expect(Object.keys(next.select).sort()).toEqual(["id", "ticketCode"])
    expect(next.orderBy).toEqual({ queuedAt: "asc" })
    expect(next.take).toBe(3)
    expect(prismaMock.current.organization.findUnique).not.toHaveBeenCalled()
  })

  it("fluxo do guichê: chamada, iniciar atendimento e chamar de novo", async () => {
    setSession(EMPLOYEE)
    const called = { id: "q2", orgId: "org-1", status: "CALLED", isDeleted: false, attendantId: EMPLOYEE.id, serviceId: null, targetUserId: null, calledAt: new Date("2026-12-14T10:00:00Z"), counter: "Guichê 2" }
    prismaMock.current.queue.findUnique.mockResolvedValue(called)
    const start = await queues.PATCH(jsonRequest("/api/queues", "PATCH", { id: "q2", status: "IN_PROGRESS" }))
    expect(start.status).toBe(200)
    const data = prismaMock.current.queue.update.mock.calls[0][0].data
    expect(data.status).toBe("IN_PROGRESS")
    expect(data.calledAt).toEqual(called.calledAt)
    expect(prismaMock.current.queueStep.create.mock.calls[0][0].data.action).toBe("STARTED")

    const recall = await queues.PATCH(jsonRequest("/api/queues", "PATCH", { id: "q2", recall: true }))
    expect(recall.status).toBe(200)
    expect(prismaMock.current.queue.update.mock.calls[1][0].data.calledAt).not.toEqual(called.calledAt)
  })

  it("guichê aberto só para alguns serviços chama só deles", async () => {
    setSession(EMPLOYEE)
    prismaMock.current.serviceAttendant.findMany.mockResolvedValue([{ serviceId: "s-tr" }, { serviceId: "s-ps" }])
    prismaMock.current.queue.findFirst.mockResolvedValue(null)
    await callNext.POST(jsonRequest("/api/queues/call-next", "POST", { serviceIds: ["s-ps"] }))
    const where = prismaMock.current.queue.findFirst.mock.calls[0][0].where
    expect(where.AND[1]).toEqual({ OR: [{ targetUserId: EMPLOYEE.id }, { serviceId: { in: ["s-ps"] }, targetUserId: null }] })

    const denied = await callNext.POST(jsonRequest("/api/queues/call-next", "POST", { serviceIds: ["s-outro"] }))
    expect(denied.status).toBe(403)
  })

  it("atendente marca que a pessoa não compareceu", async () => {
    setSession(EMPLOYEE)
    prismaMock.current.queue.findUnique.mockResolvedValue({
      id: "q1", orgId: "org-1", status: "IN_PROGRESS", isDeleted: false, attendantId: EMPLOYEE.id, serviceId: null, targetUserId: null,
    })
    const res = await queues.PATCH(jsonRequest("/api/queues", "PATCH", { id: "q1", status: "NO_SHOW" }))
    expect(res.status).toBe(200)
    expect(prismaMock.current.queue.update.mock.calls[0][0].data.status).toBe("NO_SHOW")
    expect(prismaMock.current.queueStep.create.mock.calls[0][0].data.action).toBe("NO_SHOW")
  })
})

describe("serviços e encaminhamento", () => {
  it("senha de serviço usa a sigla e conta por sigla", async () => {
    setSession(EMPLOYEE)
    prismaMock.current.service.findFirst.mockResolvedValue({ id: "s-tr", prefix: "TR" })
    prismaMock.current.queue.findFirst.mockResolvedValue({ ticketNumber: 106 })
    const res = await queues.POST(
      jsonRequest("/api/queues", "POST", { serviceId: "s-tr", priorityReason: "IDOSO_80" }),
    )
    expect(res.status).toBe(201)
    const numbering = prismaMock.current.queue.findFirst.mock.calls[0][0].where
    expect(numbering).toMatchObject({ orgId: "org-1" })
    expect(numbering.OR[0]).toEqual({ ticketPrefix: "TR" })
    const data = prismaMock.current.queue.create.mock.calls[0][0].data
    expect(data).toMatchObject({ ticketCode: "TR107", ticketPrefix: "TR", serviceId: "s-tr", priority: 7, priorityReason: "IDOSO_80" })
    expect(prismaMock.current.service.findFirst.mock.calls[0][0].where).toMatchObject({ orgId: "org-1", isActive: true })
    expect(prismaMock.current.queueStep.create).toHaveBeenCalled()
  })

  it("não aceita serviço de outra empresa ou desativado", async () => {
    setSession(EMPLOYEE)
    const res = await queues.POST(jsonRequest("/api/queues", "POST", { serviceId: "s-outra" }))
    expect(res.status).toBe(400)
    expect(prismaMock.current.queue.create).not.toHaveBeenCalled()
  })

  it("funcionário vê só os serviços dele na lista", async () => {
    setSession(EMPLOYEE)
    prismaMock.current.serviceAttendant.findMany.mockResolvedValue([{ serviceId: "s-tr" }])
    const res = await queues.GET(jsonRequest("/api/queues", "GET"))
    expect(res.status).toBe(200)
    const where = prismaMock.current.queue.findMany.mock.calls[0][0].where
    expect(JSON.stringify(where)).toContain("s-tr")
    expect(where.AND[2]).toEqual({
      OR: [{ attendantId: "emp-1" }, { OR: [{ targetUserId: "emp-1" }, { serviceId: { in: ["s-tr"] }, targetUserId: null }] }],
    })
  })

  it("chamar próxima de um serviço que não é dele é recusado", async () => {
    setSession(EMPLOYEE)
    prismaMock.current.serviceAttendant.findMany.mockResolvedValue([{ serviceId: "s-tr" }])
    const res = await callNext.POST(jsonRequest("/api/queues/call-next", "POST", { serviceId: "s-ps" }))
    expect(res.status).toBe(403)
    expect(prismaMock.current.queue.updateMany).not.toHaveBeenCalled()
  })

  it("funcionário não chama senha de outro serviço pelo botão da senha", async () => {
    setSession(EMPLOYEE)
    prismaMock.current.serviceAttendant.findMany.mockResolvedValue([{ serviceId: "s-tr" }])
    prismaMock.current.queue.findUnique.mockResolvedValue({
      id: "q1", orgId: "org-1", isDeleted: false, status: "WAITING", attendantId: null, serviceId: "s-ps", targetUserId: null,
    })
    const res = await queues.PATCH(jsonRequest("/api/queues", "PATCH", { id: "q1", status: "IN_PROGRESS" }))
    expect(res.status).toBe(403)
    expect(prismaMock.current.queue.update).not.toHaveBeenCalled()
  })

  it("encaminhar mantém a senha e volta para aguardando no destino", async () => {
    setSession(EMPLOYEE)
    prismaMock.current.queue.findUnique.mockResolvedValue({
      id: "q1", orgId: "org-1", isDeleted: false, status: "IN_PROGRESS", attendantId: "emp-1", serviceId: "s-tr", targetUserId: null, ticketCode: "TR107",
    })
    prismaMock.current.service.findFirst.mockResolvedValue({ id: "s-ps", prefix: "PS" })
    prismaMock.current.membership.findFirst.mockResolvedValue({ id: "m-doc" })
    const res = await forward.POST(
      jsonRequest("/api/queues/forward", "POST", { id: "q1", serviceId: "s-ps", targetUserId: "doc-1", position: "end" }),
    )
    expect(res.status).toBe(200)
    const data = prismaMock.current.queue.update.mock.calls[0][0].data
    expect(data).toMatchObject({ status: "WAITING", serviceId: "s-ps", targetUserId: "doc-1", attendantId: null, calledAt: null })
    expect(data).not.toHaveProperty("ticketCode")
    expect(prismaMock.current.queueStep.create.mock.calls[0][0].data).toMatchObject({ action: "FORWARDED", serviceId: "s-ps" })
  })

  it("encaminhar no começo põe antes do primeiro que aguarda no destino", async () => {
    setSession(ADMIN)
    prismaMock.current.queue.findUnique.mockResolvedValue({
      id: "q1", orgId: "org-1", isDeleted: false, status: "IN_PROGRESS", attendantId: "x", serviceId: null, targetUserId: null,
    })
    prismaMock.current.service.findFirst.mockResolvedValue({ id: "s-ps", prefix: "PS" })
    const first = new Date("2026-12-14T12:00:00Z")
    prismaMock.current.queue.findFirst.mockResolvedValue({ queuedAt: first })
    await forward.POST(jsonRequest("/api/queues/forward", "POST", { id: "q1", serviceId: "s-ps", position: "start" }))
    const data = prismaMock.current.queue.update.mock.calls[0][0].data
    expect(data.queuedAt.getTime()).toBeLessThan(first.getTime())
  })

  it("funcionário não encaminha a senha de outra pessoa", async () => {
    setSession(EMPLOYEE)
    prismaMock.current.queue.findUnique.mockResolvedValue({
      id: "q1", orgId: "org-1", isDeleted: false, status: "IN_PROGRESS", attendantId: "outra", serviceId: null, targetUserId: null,
    })
    const res = await forward.POST(jsonRequest("/api/queues/forward", "POST", { id: "q1" }))
    expect(res.status).toBe(403)
  })

  it("só gestor cria serviço; sigla vira maiúscula", async () => {
    setSession(EMPLOYEE)
    expect((await services.POST(jsonRequest("/api/services", "POST", { name: "Triagem", prefix: "tr" }))).status).toBe(403)
    setSession(ADMIN)
    prismaMock.current.service.create.mockResolvedValue({ id: "s1", name: "Triagem", prefix: "TR", isActive: true, attendants: [] })
    const res = await services.POST(jsonRequest("/api/services", "POST", { name: "Triagem", prefix: "tr" }))
    expect(res.status).toBe(201)
    expect(prismaMock.current.service.create.mock.calls[0][0].data).toMatchObject({ orgId: "org-1", prefix: "TR" })
  })

  it("sigla repetida dá 409", async () => {
    setSession(ADMIN)
    prismaMock.current.service.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("duplicada", { code: "P2002", clientVersion: "5.22.0" }),
    )
    const res = await services.POST(jsonRequest("/api/services", "POST", { name: "Triagem 2", prefix: "TR" }))
    expect(res.status).toBe(409)
  })

  it("ADMIN não altera serviço de outra empresa", async () => {
    setSession(ADMIN)
    prismaMock.current.service.findUnique.mockResolvedValue({ orgId: "org-2" })
    const res = await services.PATCH(jsonRequest("/api/services", "PATCH", { id: "s9", isActive: false }))
    expect(res.status).toBe(404)
  })

  it("painel filtra por sigla e continua sem nomes", async () => {
    setSession(EMPLOYEE)
    await panel.GET(jsonRequest("/api/queues/panel?servicos=tr,ps,1", "GET"))
    const args = prismaMock.current.queue.findMany.mock.calls[0][0]
    expect(args.where.service).toEqual({ prefix: { in: ["TR", "PS"] } })
    expect(Object.keys(args.select).sort()).toEqual(["calledAt", "counter", "id", "ticketCode"])
  })
})

describe("locais de atendimento (guichês)", () => {
  it("só o gestor cadastra locais", async () => {
    setSession(EMPLOYEE)
    const denied = await desks.POST(jsonRequest("/api/desks", "POST", { name: "Guichê 1" }))
    expect(denied.status).toBe(403)
    setSession(ADMIN)
    const res = await desks.POST(jsonRequest("/api/desks", "POST", { name: "Guichê 1" }))
    expect(res.status).toBe(201)
    expect(prismaMock.current.serviceDesk.create.mock.calls[0][0].data).toEqual({ orgId: "org-1", name: "Guichê 1" })
  })

  it("não abre um local que outra pessoa já abriu hoje", async () => {
    setSession(EMPLOYEE)
    prismaMock.current.serviceDesk.findUnique.mockResolvedValue({
      id: "d1", orgId: "org-1", name: "Guichê 2", isActive: true, openedById: "outra", openedAt: new Date(), openedBy: { name: "Maria" },
    })
    const res = await deskOpen.POST(jsonRequest("/api/desks/open", "POST", { deskId: "d1" }))
    expect(res.status).toBe(409)
    expect((await res.json()).error).toContain("Guichê 2 já está aberto por Maria")
    expect(prismaMock.current.serviceDesk.updateMany).not.toHaveBeenCalled()
  })

  it("local aberto ontem e esquecido fica livre hoje", async () => {
    setSession(EMPLOYEE)
    const ontem = new Date(Date.now() - 36 * 60 * 60 * 1000)
    prismaMock.current.serviceDesk.findUnique.mockResolvedValue({
      id: "d1", orgId: "org-1", name: "Guichê 2", isActive: true, openedById: "outra", openedAt: ontem, openedBy: { name: "Maria" },
    })
    const res = await deskOpen.POST(jsonRequest("/api/desks/open", "POST", { deskId: "d1" }))
    expect(res.status).toBe(200)
    const take = prismaMock.current.serviceDesk.updateMany.mock.calls[1][0]
    expect(take.data.openedById).toBe(EMPLOYEE.id)
  })

  it("abrir um local fecha o que a pessoa tinha aberto antes", async () => {
    setSession(EMPLOYEE)
    prismaMock.current.serviceDesk.findUnique.mockResolvedValue({
      id: "d2", orgId: "org-1", name: "Sala 3", isActive: true, openedById: null, openedAt: null, openedBy: null,
    })
    prismaMock.current.serviceAttendant.findMany.mockResolvedValue([{ serviceId: "s-tr" }])
    const res = await deskOpen.POST(jsonRequest("/api/desks/open", "POST", { deskId: "d2", serviceIds: ["s-tr"] }))
    expect(res.status).toBe(200)
    const [close, take] = prismaMock.current.serviceDesk.updateMany.mock.calls.map((c) => c[0])
    expect(close.where).toEqual({ openedById: EMPLOYEE.id, id: { not: "d2" } })
    expect(take.data).toMatchObject({ openedById: EMPLOYEE.id, serviceIds: ["s-tr"] })

    const denied = await deskOpen.POST(jsonRequest("/api/desks/open", "POST", { deskId: "d2", serviceIds: ["s-outro"] }))
    expect(denied.status).toBe(403)
  })

  it("só o gestor libera o local de outra pessoa", async () => {
    setSession(EMPLOYEE)
    prismaMock.current.serviceDesk.findUnique.mockResolvedValue({ orgId: "org-1", openedById: "outra" })
    const denied = await deskClose.POST(jsonRequest("/api/desks/close", "POST", { deskId: "d1" }))
    expect(denied.status).toBe(403)
    setSession(ADMIN)
    const res = await deskClose.POST(jsonRequest("/api/desks/close", "POST", { deskId: "d1" }))
    expect(res.status).toBe(200)
    expect(prismaMock.current.serviceDesk.updateMany.mock.calls[0][0].data.openedById).toBeNull()
  })

  it("com locais cadastrados, só chama quem abriu um local, e a senha vai para ele", async () => {
    setSession(EMPLOYEE)
    prismaMock.current.serviceDesk.count.mockResolvedValue(2)
    const blocked = await callNext.POST(jsonRequest("/api/queues/call-next", "POST", { counter: "Guichê 9" }))
    expect(blocked.status).toBe(409)
    expect(prismaMock.current.queue.updateMany).not.toHaveBeenCalled()

    prismaMock.current.serviceDesk.findFirst.mockResolvedValue({ id: "d1", name: "Guichê 2", serviceIds: ["s-tr"] })
    prismaMock.current.serviceAttendant.findMany.mockResolvedValue([{ serviceId: "s-tr" }, { serviceId: "s-ps" }])
    prismaMock.current.queue.findFirst.mockResolvedValue({ id: "q1", serviceId: "s-tr" })
    const res = await callNext.POST(jsonRequest("/api/queues/call-next", "POST", { counter: "Guichê 9" }))
    expect(res.status).toBe(200)
    expect(prismaMock.current.queue.updateMany.mock.calls[0][0].data.counter).toBe("Guichê 2")
    const where = prismaMock.current.queue.findFirst.mock.calls[0][0].where
    expect(where.AND[1]).toEqual({ OR: [{ targetUserId: EMPLOYEE.id }, { serviceId: { in: ["s-tr"] }, targetUserId: null }] })
  })
})

describe("tabela de locais ainda não criada no banco", () => {
  it("a chamada continua funcionando como antes", async () => {
    setSession(EMPLOYEE)
    const missing = new Prisma.PrismaClientKnownRequestError("The table `public.service_desk` does not exist", {
      code: "P2021",
      clientVersion: "5.22.0",
    })
    prismaMock.current.serviceDesk.findFirst.mockRejectedValue(missing)
    prismaMock.current.serviceDesk.count.mockRejectedValue(missing)
    prismaMock.current.serviceDesk.findMany.mockRejectedValue(missing)
    prismaMock.current.queue.findFirst.mockResolvedValue({ id: "q1", serviceId: null })
    const res = await callNext.POST(jsonRequest("/api/queues/call-next", "POST", { counter: "Guichê 3" }))
    expect(res.status).toBe(200)
    expect(prismaMock.current.queue.updateMany.mock.calls[0][0].data.counter).toBe("Guichê 3")
    const list = await desks.GET(jsonRequest("/api/desks", "GET"))
    expect(await list.json()).toEqual({ desks: [], myDesk: null })
  })
})

describe("relatório da fila", () => {
  it("funcionário não vê o relatório da empresa", async () => {
    setSession(EMPLOYEE)
    const res = await queueReport.GET(jsonRequest("/api/reports/queue?days=7", "GET"))
    expect(res.status).toBe(403)
  })

  it("gestor vê só a própria empresa e o período pedido", async () => {
    setSession(ADMIN)
    const t0 = new Date("2026-12-15T12:00:00Z")
    const at = (min: number) => new Date(t0.getTime() + min * 60000)
    prismaMock.current.queue.findMany.mockResolvedValueOnce([
      {
        status: "DONE",
        createdAt: t0,
        steps: [
          { action: "CREATED", serviceId: "svc-tr", createdAt: t0 },
          { action: "CALLED", serviceId: "svc-tr", createdAt: at(10) },
          { action: "STARTED", serviceId: "svc-tr", createdAt: at(11) },
          { action: "DONE", serviceId: "svc-tr", createdAt: at(21) },
        ],
      },
    ])
    prismaMock.current.service.findMany.mockResolvedValueOnce([{ id: "svc-tr", name: "Triagem" }])
    const res = await queueReport.GET(jsonRequest("/api/reports/queue?days=7", "GET"))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.days).toBe(7)
    expect(body.report.avgWaitMin).toBe(10)
    expect(body.report.avgServiceMin).toBe(10)
    expect(body.report.byService[0].name).toBe("Triagem")
    const where = prismaMock.current.queue.findMany.mock.calls[0][0].where
    expect(where.orgId).toBe("org-1")
    expect(where.isDeleted).toBe(false)
    const span = (new Date(where.createdAt.lt).getTime() - new Date(where.createdAt.gte).getTime()) / 86400000
    expect(Math.round(span)).toBe(7)
  })

  it("período desconhecido vira hoje", async () => {
    setSession(ADMIN)
    const res = await queueReport.GET(jsonRequest("/api/reports/queue?days=999", "GET"))
    expect((await res.json()).days).toBe(1)
  })
})

describe("verificação de saúde", () => {
  it("responde ok quando o banco responde", async () => {
    const res = await health.GET()
    expect(res.status).toBe(200)
    expect((await res.json()).database).toBe("ok")
  })

  it("responde 503 quando o banco não responde", async () => {
    prismaMock.current.$queryRaw.mockRejectedValueOnce(new Error("down"))
    const res = await health.GET()
    expect(res.status).toBe(503)
  })
})

describe("cadastro de empresa pelo cliente", () => {
  const body = {
    name: "Ana Souza",
    email: "ana@clinica.com.br",
    password: "senha-forte-123",
    companyName: "Clínica Boa Saúde",
    cnpj: "11.222.333/0001-81",
    acceptTerms: true,
  }

  it("cria conta, empresa no teste e vínculo de administradora", async () => {
    const res = await signupCompany.POST(jsonRequest("/api/auth/signup-company", "POST", body))
    expect(res.status).toBe(201)
    const org = prismaMock.current.organization.create.mock.calls[0][0].data
    expect(org).toMatchObject({ name: "Clínica Boa Saúde", cnpj: "11222333000181", slug: "clinica-boa-saude", plan: "trial" })
    const days = (org.trialEndsAt.getTime() - Date.now()) / 86400000
    expect(Math.round(days)).toBe(14)
    expect(prismaMock.current.membership.create.mock.calls[0][0].data).toMatchObject({ role: "ADMIN", status: "ACTIVE" })
    expect(prismaMock.current.user.create.mock.calls[0][0].data.password).toBe("hashed")
  })

  it("recusa CNPJ inválido e termos não aceitos", async () => {
    expect((await signupCompany.POST(jsonRequest("/x", "POST", { ...body, cnpj: "11.111.111/1111-11" }))).status).toBe(400)
    expect((await signupCompany.POST(jsonRequest("/x", "POST", { ...body, acceptTerms: false }))).status).toBe(400)
    expect(prismaMock.current.organization.create).not.toHaveBeenCalled()
  })

  it("e-mail ou CNPJ já cadastrado dá 409", async () => {
    prismaMock.current.user.findFirst.mockResolvedValueOnce({ id: "u1" })
    expect((await signupCompany.POST(jsonRequest("/x", "POST", body))).status).toBe(409)
    prismaMock.current.organization.findUnique.mockResolvedValueOnce({ id: "o1" })
    expect((await signupCompany.POST(jsonRequest("/x", "POST", body))).status).toBe(409)
  })

  it("robô que preenche o campo escondido não cria nada", async () => {
    const res = await signupCompany.POST(jsonRequest("/x", "POST", { ...body, website: "http://spam" }))
    expect(res.status).toBe(201)
    expect(prismaMock.current.user.create).not.toHaveBeenCalled()
  })
})

describe("limites do plano", () => {
  it("empresa sem plano não tem limite", async () => {
    setSession(ADMIN)
    prismaMock.current.service.count.mockResolvedValue(500)
    prismaMock.current.service.create.mockResolvedValue({ id: "s1", name: "X", prefix: "X", isActive: true, attendants: [] })
    const res = await services.POST(jsonRequest("/api/services", "POST", { name: "Triagem", prefix: "tr" }))
    expect(res.status).toBe(201)
  })

  it("plano Essencial para no 5º serviço", async () => {
    setSession(ADMIN)
    prismaMock.current.organization.findUnique.mockResolvedValue({ plan: "essencial", trialEndsAt: null })
    prismaMock.current.service.count.mockResolvedValue(5)
    const res = await services.POST(jsonRequest("/api/services", "POST", { name: "Triagem", prefix: "tr" }))
    expect(res.status).toBe(403)
    expect((await res.json()).error).toContain("até 5 serviços")
    expect(prismaMock.current.service.create).not.toHaveBeenCalled()
  })

  it("plano Teste limita locais de atendimento", async () => {
    setSession(ADMIN)
    prismaMock.current.organization.findUnique.mockResolvedValue({ plan: "trial", trialEndsAt: new Date(Date.now() + 86400000) })
    prismaMock.current.serviceDesk.count.mockResolvedValue(3)
    const res = await desks.POST(jsonRequest("/api/desks", "POST", { name: "Guichê 4" }))
    expect(res.status).toBe(403)
  })

  it("teste vencido bloqueia novas senhas", async () => {
    setSession(EMPLOYEE)
    prismaMock.current.organization.findUnique.mockResolvedValue({ plan: "trial", trialEndsAt: new Date(Date.now() - 1000) })
    const res = await queues.POST(jsonRequest("/api/queues", "POST", {}))
    expect(res.status).toBe(403)
    expect((await res.json()).error).toContain("período de teste terminou")
  })

  it("só o proprietário muda o plano", async () => {
    setSession(ADMIN)
    const denied = await orgPlan.PATCH(jsonRequest("/x", "PATCH", { plan: "rede" }), { params: { id: "org-1" } })
    expect(denied.status).toBe(403)
    setSession(OWNER)
    prismaMock.current.organization.findUnique.mockResolvedValue({ id: "org-1" })
    const ok = await orgPlan.PATCH(jsonRequest("/x", "PATCH", { plan: "rede" }), { params: { id: "org-1" } })
    expect(ok.status).toBe(200)
    expect(prismaMock.current.organization.update.mock.calls[0][0].data).toEqual({ plan: "rede", trialEndsAt: null })
  })
})

describe("planilha do relatório da fila", () => {
  it("baixa CSV com separador ; e BOM", async () => {
    setSession(ADMIN)
    prismaMock.current.service.findMany.mockResolvedValueOnce([{ id: "svc-tr", name: "Triagem" }])
    const res = await queueReport.GET(jsonRequest("/api/reports/queue?days=7&format=csv", "GET"))
    expect(res.status).toBe(200)
    expect(res.headers.get("Content-Type")).toContain("text/csv")
    expect(res.headers.get("Content-Disposition")).toContain("relatorio-fila-")
    const bytes = new Uint8Array(await res.arrayBuffer())
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
    const text = new TextDecoder().decode(bytes)
    expect(text).toContain("Serviço;Passagens;Concluídas")
  })
})
