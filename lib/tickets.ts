// Senhas da fila, no estilo de consultório: A001, A002... para atendimento normal
// e P001, P002... para preferencial/urgente. A contagem reinicia todo dia (fuso da empresa).

import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { dayKey } from "@/lib/timezone"

export const PREFERENTIAL_PRIORITY = 5

/** O que a tela da fila recebe junto com cada item. */
export const queueInclude = {
  customer: { select: { id: true, name: true, phone1: true, city: true } },
  attendant: { select: { id: true, name: true } },
} as const


export function ticketPrefix(priority?: number | null): "A" | "P" {
  return (priority ?? 0) >= PREFERENTIAL_PRIORITY ? "P" : "A"
}

export function formatTicket(prefix: string, number: number): string {
  return `${prefix}${String(number).padStart(3, "0")}`
}

/** Data (sem hora) do dia atual no fuso da empresa, como o Prisma grava em coluna DATE. */
export function ticketDateFor(now = new Date()): Date {
  return new Date(`${dayKey(now)}T00:00:00.000Z`)
}

type QueueCreateData = Omit<Prisma.QueueUncheckedCreateInput, "ticketCode" | "ticketNumber" | "ticketDate">

/**
 * Cria o item da fila já com a próxima senha do dia. Se duas pessoas gerarem senha
 * ao mesmo tempo, o índice único barra a repetição e tentamos de novo com o número seguinte.
 */
export async function createWithTicket<T extends Prisma.QueueInclude>(data: QueueCreateData, include: T) {
  const prefix = ticketPrefix(data.priority)
  const ticketDate = ticketDateFor()

  for (let attempt = 0; attempt < 5; attempt++) {
    const last = await prisma.queue.findFirst({
      where: { orgId: data.orgId, ticketDate, ticketCode: { startsWith: prefix } },
      orderBy: { ticketNumber: "desc" },
      select: { ticketNumber: true },
    })
    const ticketNumber = (last?.ticketNumber ?? 0) + 1
    try {
      return await prisma.queue.create({
        data: { ...data, ticketDate, ticketNumber, ticketCode: formatTicket(prefix, ticketNumber) },
        include,
      })
    } catch (error) {
      const duplicate = error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002"
      if (!duplicate) throw error
    }
  }
  throw new Error("Não foi possível gerar a senha")
}
