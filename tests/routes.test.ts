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
    prismaMock.current.queue.findFirst
      .mockResolvedValueOnce({ ticketNumber: 3 })
      .mockResolvedValueOnce({ ticketNumber: 4 })
    prismaMock.current.queue.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError("duplicada", { code: "P2002", clientVersion: "5.22.0" }),
    )
    const res = await queues.POST(jsonRequest("/api/queues", "POST", {}))
    expect(res.status).toBe(201)
    expect((await res.json()).item.ticketCode).toBe("A005")
  })

  it("chamar próxima pega a mais antiga e passa para quem chamou", async () => {
    setSession(EMPLOYEE)
    prismaMock.current.queue.findFirst.mockResolvedValue({ id: "q9" })
    prismaMock.current.queue.findUnique.mockResolvedValue({ id: "q9", ticketCode: "A003" })
    const res = await callNext.POST(jsonRequest("/api/queues/call-next", "POST", { counter: "Guichê 2" }))
    expect(res.status).toBe(200)
    const args = prismaMock.current.queue.updateMany.mock.calls[0][0]
    expect(args.where).toMatchObject({ id: "q9", status: "WAITING" })
    expect(args.data).toMatchObject({ status: "IN_PROGRESS", attendantId: "emp-1", counter: "Guichê 2" })
    const order = prismaMock.current.queue.findFirst.mock.calls[0][0].orderBy
    expect(order).toEqual([{ priority: "desc" }, { createdAt: "asc" }])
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
  })
})
