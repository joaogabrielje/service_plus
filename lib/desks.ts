// Locais de atendimento (guichê, sala, mesa, consultório).
//
// Como nos sistemas de senha de mercado: o gestor cadastra os locais da empresa e o atendente,
// ao começar o dia, escolhe um deles na lista. Cada local fica com uma pessoa por vez, então
// não dá para dois atendentes abrirem o mesmo "Guichê 2" nem chamar para um local que não existe.
// Um local aberto vale só no dia: no dia seguinte ele aparece livre de novo.

import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { dayRange } from "@/lib/timezone"

export { DESK_KINDS } from "@/lib/desks-shared"

export interface DeskHolder {
  openedById: string | null
  openedAt: Date | null
}

/** Início do dia atual (no fuso da empresa): aberturas de antes disso já não valem. */
export function deskDayStart(now = new Date()): Date {
  return dayRange(now).start
}

/** O local está aberto por alguém hoje? */
export function isDeskHeld(desk: DeskHolder, now = new Date()): boolean {
  return !!desk.openedById && !!desk.openedAt && desk.openedAt >= deskDayStart(now)
}

/**
 * Tabela de locais ainda não criada no banco (migração pendente). Nesse caso a fila funciona
 * como antes, sem locais cadastrados, em vez de travar a chamada de senhas.
 */
export function isMissingDeskTable(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2021"
}

/** Local que esta pessoa abriu hoje, se houver. */
export async function currentDesk(userId: string, orgId: string) {
  try {
    return await prisma.serviceDesk.findFirst({
      where: { orgId, openedById: userId, isActive: true, openedAt: { gte: deskDayStart() } },
      select: { id: true, name: true, serviceIds: true },
    })
  } catch (error) {
    if (isMissingDeskTable(error)) return null
    throw error
  }
}

/** A empresa já cadastrou locais? Se sim, só se chama senha com um local aberto. */
export async function orgUsesDesks(orgId: string): Promise<boolean> {
  try {
    const count = await prisma.serviceDesk.count({ where: { orgId, isActive: true } })
    return count > 0
  } catch (error) {
    if (isMissingDeskTable(error)) return false
    throw error
  }
}
