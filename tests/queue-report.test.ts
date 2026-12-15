import { describe, expect, it } from "vitest"
import { computeQueueReport, type ReportTicket } from "@/lib/queue-report"

const t0 = new Date("2026-12-15T12:00:00Z") // 9h em São Paulo
const at = (min: number) => new Date(t0.getTime() + min * 60000)
const names = { tr: "Triagem", ps: "Psicologia" }

describe("relatório da fila", () => {
  it("separa espera e atendimento por serviço numa senha encaminhada", () => {
    const ticket: ReportTicket = {
      status: "DONE",
      createdAt: t0,
      steps: [
        { action: "CREATED", serviceId: "tr", createdAt: t0 },
        { action: "CALLED", serviceId: "tr", createdAt: at(5) },
        { action: "STARTED", serviceId: "tr", createdAt: at(6) },
        { action: "FORWARDED", serviceId: "ps", createdAt: at(16) },
        { action: "CALLED", serviceId: "ps", createdAt: at(46) },
        { action: "STARTED", serviceId: "ps", createdAt: at(47) },
        { action: "DONE", serviceId: "ps", createdAt: at(97) },
      ],
    }
    const r = computeQueueReport([ticket], names)
    expect(r.tickets).toBe(1)
    expect(r.done).toBe(1)
    const tr = r.byService.find((s) => s.serviceId === "tr")!
    const ps = r.byService.find((s) => s.serviceId === "ps")!
    expect(tr).toMatchObject({ name: "Triagem", visits: 1, avgWaitMin: 5, avgServiceMin: 10, done: 0 })
    expect(ps).toMatchObject({ name: "Psicologia", visits: 1, avgWaitMin: 30, avgServiceMin: 50, done: 1 })
    expect(r.avgWaitMin).toBe(17.5)
    expect(r.maxWaitMin).toBe(30)
    expect(r.byHour[9].tickets).toBe(1)
  })

  it("desistência sem início não conta tempo de atendimento", () => {
    const r = computeQueueReport(
      [
        {
          status: "NO_SHOW",
          createdAt: t0,
          steps: [
            { action: "CREATED", serviceId: null, createdAt: t0 },
            { action: "CALLED", serviceId: null, createdAt: at(8) },
            { action: "CALLED", serviceId: null, createdAt: at(10) },
            { action: "NO_SHOW", serviceId: null, createdAt: at(12) },
          ],
        },
      ],
      names,
    )
    expect(r.noShow).toBe(1)
    expect(r.avgWaitMin).toBe(8) // chamar de novo não conta outra espera
    expect(r.avgServiceMin).toBeNull()
    expect(r.byService[0]).toMatchObject({ name: "Fila geral", noShow: 1 })
  })

  it("senha ainda aguardando entra no total sem tempos", () => {
    const r = computeQueueReport(
      [{ status: "WAITING", createdAt: t0, steps: [{ action: "CREATED", serviceId: "tr", createdAt: t0 }] }],
      names,
    )
    expect(r.open).toBe(1)
    expect(r.avgWaitMin).toBeNull()
  })
})
