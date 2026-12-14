// Senhas da fila, no estilo de consultório. Cada serviço tem a sua sigla (TR001, PS001...);
// sem serviço, vale a fila geral: A001 para atendimento normal e P001 para prioridade.
// A contagem é por sigla e reinicia todo dia (fuso da empresa).

import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { dayKey } from "@/lib/timezone"
import { formatTicket } from "@/lib/ticket-format"

export { formatTicket, normalizePrefix, SERVICE_PREFIX_PATTERN, ticketPrefix } from "@/lib/ticket-format"

/** O que a tela da fila recebe junto com cada item. */
export const queueInclude = {
  customer: { select: { id: true, name: true, phone1: true, city: true } },
  attendant: { select: { id: true, name: true } },
  service: { select: { id: true, name: true, prefix: true } },
  targetUser: { select: { id: true, name: true } },
  steps: {
    orderBy: { createdAt: "asc" as const },
    take: 12,
    select: {
      id: true,
      action: true,
      createdAt: true,
      note: true,
      service: { select: { prefix: true, name: true } },
      targetUser: { select: { name: true } },
      actor: { select: { name: true } },
    },
  },
} as const

/** Data (sem hora) do dia atual no fuso da empresa, como o Prisma grava em coluna DATE. */
export function ticketDateFor(now = new Date()): Date {
  return new Date(`${dayKey(now)}T00:00:00.000Z`)
}

type QueueCreateData = Omit<
  Prisma.QueueUncheckedCreateInput,
  "ticketCode" | "ticketNumber" | "ticketDate" | "ticketPrefix"
>

/**
 * Cria o item da fila já com a próxima senha do dia para a sigla.
 */
export async function createWithTicket<T extends Prisma.QueueInclude>(
  data: QueueCreateData,
  prefix: string,
  include: T,
) {
  const ticketDate = ticketDateFor()

  // Conta pela sigla. Senhas antigas (criadas antes da coluna ticket_prefix existir) ficam com a
  // sigla vazia, então também olhamos o começo do código, senão o número repetiria o delas.
  const last = await prisma.queue.findFirst({
    where: {
      orgId: data.orgId,
      ticketDate,
      OR: [{ ticketPrefix: prefix }, { ticketPrefix: null, ticketCode: { startsWith: prefix } }],
    },
    orderBy: { ticketNumber: "desc" },
    select: { ticketNumber: true },
  })
  let ticketNumber = (last?.ticketNumber ?? 0) + 1

  // Se duas pessoas gerarem senha ao mesmo tempo, o índice único barra a repetição e a
  // próxima tentativa usa o número seguinte.
  for (let attempt = 0; attempt < 10; attempt++, ticketNumber++) {
    try {
      return await prisma.queue.create({
        data: {
          ...data,
          ticketDate,
          ticketNumber,
          ticketPrefix: prefix,
          ticketCode: formatTicket(prefix, ticketNumber),
        },
        include,
      })
    } catch (error) {
      const duplicate = error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002"
      if (!duplicate) throw error
    }
  }
  throw new Error("Não foi possível gerar a senha")
}

export type QueueStepAction = "CREATED" | "CALLED" | "STARTED" | "FORWARDED" | "DONE" | "NO_SHOW"

/** Registra uma etapa no histórico da senha. Uma falha aqui não desfaz a ação principal. */
export async function recordStep(step: {
  queueId: string
  action: QueueStepAction
  serviceId?: string | null
  targetUserId?: string | null
  actorId?: string | null
  note?: string | null
}) {
  try {
    await prisma.queueStep.create({ data: step })
  } catch (error) {
    console.error("Error recording queue step:", error instanceof Error ? error.message : error)
  }
}
