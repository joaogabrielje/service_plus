// Locais de atendimento (guichê, sala, mesa, consultório).
//
// Como nos sistemas de senha de mercado: o gestor cadastra os locais da empresa e o atendente,
// ao começar o dia, escolhe um deles na lista. Cada local fica com uma pessoa por vez, então
// não dá para dois atendentes abrirem o mesmo "Guichê 2" nem chamar para um local que não existe.
// Um local aberto vale só no dia: no dia seguinte ele aparece livre de novo.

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

/** Local que esta pessoa abriu hoje, se houver. */
export async function currentDesk(userId: string, orgId: string) {
  return prisma.serviceDesk.findFirst({
    where: { orgId, openedById: userId, isActive: true, openedAt: { gte: deskDayStart() } },
    select: { id: true, name: true, serviceIds: true },
  })
}

/** A empresa já cadastrou locais? Se sim, só se chama senha com um local aberto. */
export async function orgUsesDesks(orgId: string): Promise<boolean> {
  const count = await prisma.serviceDesk.count({ where: { orgId, isActive: true } })
  return count > 0
}
