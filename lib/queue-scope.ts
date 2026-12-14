// Quem vê e quem chama cada senha.
//
// - Gestor (ADMIN/OWNER) vê a fila inteira da empresa.
// - Funcionário vinculado a serviços vê as senhas desses serviços, as encaminhadas direto a ele
//   e as que está atendendo.
// - Funcionário sem serviço vinculado (ex.: recepção) vê a fila geral, sem serviço.
// - Senha encaminhada a um profissional só é chamada por ele (ou por um gestor, pela própria senha).

import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import type { AuthContext } from "@/lib/authz"

export function isQueueManager(ctx: Pick<AuthContext, "role">): boolean {
  return ctx.role === "ADMIN" || ctx.role === "OWNER"
}

/** Serviços ativos da empresa a que a pessoa está vinculada. */
export async function myServiceIds(userId: string, orgId: string): Promise<string[]> {
  const links = await prisma.serviceAttendant.findMany({
    where: { userId, service: { orgId, isActive: true } },
    select: { serviceId: true },
  })
  return links.map((l) => l.serviceId)
}

/** Senhas aguardando que esta pessoa pode chamar (sem contar as que já são dela). */
export function callableWhere(ctx: AuthContext, serviceIds: string[]): Prisma.QueueWhereInput {
  const forMe: Prisma.QueueWhereInput = { targetUserId: ctx.userId }
  if (serviceIds.length > 0) {
    return { OR: [forMe, { serviceId: { in: serviceIds }, targetUserId: null }] }
  }
  if (isQueueManager(ctx)) return { OR: [forMe, { targetUserId: null }] }
  return { OR: [forMe, { serviceId: null, targetUserId: null }] }
}

/** Senhas que aparecem na tela da fila para esta pessoa. */
export function visibleWhere(ctx: AuthContext, serviceIds: string[]): Prisma.QueueWhereInput {
  if (isQueueManager(ctx)) return {}
  return { OR: [{ attendantId: ctx.userId }, callableWhere(ctx, serviceIds)] }
}

interface ScopedItem {
  attendantId: string | null
  serviceId: string | null
  targetUserId: string | null
  status: string
}

/** Pode mexer na senha (chamar, concluir, encaminhar, remover)? */
export function canActOnItem(ctx: AuthContext, item: ScopedItem, serviceIds: string[]): boolean {
  if (isQueueManager(ctx)) return true
  if (item.attendantId) return item.attendantId === ctx.userId
  if (item.targetUserId) return item.targetUserId === ctx.userId
  if (serviceIds.length > 0) return !!item.serviceId && serviceIds.includes(item.serviceId)
  return !item.serviceId
}
