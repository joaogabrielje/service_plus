// Relatório da fila: tempo de espera, tempo de atendimento, desistências e horários de pico.
//
// Usa o histórico de etapas de cada senha (queue_step):
// - espera = da entrada na fila do serviço (CREATED ou FORWARDED) até a chamada (CALLED);
// - atendimento = do início (STARTED, ou a chamada quando não houve início) até a saída do serviço
//   (FORWARDED para outro serviço, DONE ou NO_SHOW após o início).
// Uma senha encaminhada conta uma passagem em cada serviço por onde passou.

import { APP_TIMEZONE, zonedHour } from "@/lib/timezone"

export interface ReportStep {
  action: string
  serviceId: string | null
  createdAt: Date
}

export interface ReportTicket {
  status: string
  createdAt: Date
  steps: ReportStep[]
}

export interface ServiceStat {
  serviceId: string | null
  name: string
  visits: number
  done: number
  noShow: number
  avgWaitMin: number | null
  avgServiceMin: number | null
}

export interface QueueReport {
  tickets: number
  done: number
  noShow: number
  open: number
  avgWaitMin: number | null
  maxWaitMin: number | null
  avgServiceMin: number | null
  byService: ServiceStat[]
  byHour: { hour: number; tickets: number }[]
}

interface Acc {
  visits: number
  done: number
  noShow: number
  waits: number[]
  services: number[]
}

const minutes = (from: Date, to: Date) => Math.max(0, (to.getTime() - from.getTime()) / 60000)
const avg = (values: number[]) =>
  values.length === 0 ? null : Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10

export function computeQueueReport(
  tickets: ReportTicket[],
  serviceNames: Record<string, string>,
  timeZone = APP_TIMEZONE,
): QueueReport {
  const perService = new Map<string | null, Acc>()
  const acc = (id: string | null) => {
    let a = perService.get(id)
    if (!a) {
      a = { visits: 0, done: 0, noShow: 0, waits: [], services: [] }
      perService.set(id, a)
    }
    return a
  }
  const allWaits: number[] = []
  const allServices: number[] = []
  const hours = new Array<number>(24).fill(0)
  let done = 0
  let noShow = 0

  for (const ticket of tickets) {
    if (ticket.status === "DONE") done++
    else if (ticket.status === "NO_SHOW") noShow++
    hours[zonedHour(ticket.createdAt, timeZone)]++

    const steps = [...ticket.steps].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    let service: string | null = null
    let enteredAt: Date | null = null
    let calledAt: Date | null = null
    let startedAt: Date | null = null

    const closeService = (at: Date) => {
      const begin = startedAt ?? calledAt
      if (begin) {
        const value = minutes(begin, at)
        acc(service).services.push(value)
        allServices.push(value)
      }
    }

    for (const step of steps) {
      switch (step.action) {
        case "CREATED":
        case "FORWARDED":
          if (step.action === "FORWARDED") closeService(step.createdAt)
          service = step.serviceId
          enteredAt = step.createdAt
          calledAt = null
          startedAt = null
          acc(service).visits++
          break
        case "CALLED":
          // Chamar de novo a mesma senha não conta outra espera.
          if (enteredAt && !calledAt) {
            const value = minutes(enteredAt, step.createdAt)
            acc(service).waits.push(value)
            allWaits.push(value)
          }
          calledAt = calledAt ?? step.createdAt
          break
        case "STARTED":
          startedAt = startedAt ?? step.createdAt
          break
        case "DONE":
          closeService(step.createdAt)
          acc(service).done++
          break
        case "NO_SHOW":
          // Sem início do atendimento, não houve tempo de atendimento: só conta a desistência.
          if (startedAt) closeService(step.createdAt)
          acc(service).noShow++
          break
      }
    }
  }

  const byService: ServiceStat[] = [...perService.entries()]
    .map(([serviceId, a]) => ({
      serviceId,
      name: serviceId ? serviceNames[serviceId] ?? "Serviço removido" : "Fila geral",
      visits: a.visits,
      done: a.done,
      noShow: a.noShow,
      avgWaitMin: avg(a.waits),
      avgServiceMin: avg(a.services),
    }))
    .sort((a, b) => b.visits - a.visits)

  return {
    tickets: tickets.length,
    done,
    noShow,
    open: tickets.length - done - noShow,
    avgWaitMin: avg(allWaits),
    maxWaitMin: allWaits.length ? Math.round(Math.max(...allWaits) * 10) / 10 : null,
    avgServiceMin: avg(allServices),
    byService,
    byHour: hours.map((count, hour) => ({ hour, tickets: count })),
  }
}

const csvCell = (value: string | number | null) => {
  if (value === null) return ""
  const text = typeof value === "number" ? value.toString().replace(".", ",") : value
  // Evita que a planilha trate o texto como fórmula.
  const safe = /^[=+\-@]/.test(text) && typeof value === "string" ? `'${text}` : text
  return /[";\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

/** Planilha (CSV com ; e BOM, abre direto no Excel em português). */
export function queueReportCsv(report: QueueReport, periodLabel: string): string {
  const rows: (string | number | null)[][] = [
    ["Relatório da fila", periodLabel],
    [],
    ["Serviço", "Passagens", "Concluídas", "Desistências", "Espera média (min)", "Atendimento médio (min)"],
    ...report.byService.map((s) => [s.name, s.visits, s.done, s.noShow, s.avgWaitMin, s.avgServiceMin]),
    ["Total", report.tickets, report.done, report.noShow, report.avgWaitMin, report.avgServiceMin],
    [],
    ["Maior espera (min)", report.maxWaitMin],
    [],
    ["Hora", "Senhas"],
    ...report.byHour.filter((h) => h.tickets > 0).map((h) => [`${h.hour}h`, h.tickets]),
  ]
  return "﻿" + rows.map((r) => r.map(csvCell).join(";")).join("\r\n") + "\r\n"
}
