// Confere o destino de uma senha (serviço e/ou profissional) dentro da empresa.

import { prisma } from "@/lib/prisma"

export type DestinationResult =
  | { ok: true; serviceId: string | null; servicePrefix: string | null; targetUserId: string | null }
  | { ok: false; error: string }

export async function resolveDestination(
  orgId: string,
  serviceId: string | null | undefined,
  targetUserId: string | null | undefined,
): Promise<DestinationResult> {
  let servicePrefix: string | null = null
  if (serviceId) {
    const service = await prisma.service.findFirst({
      where: { id: serviceId, orgId, isActive: true },
      select: { id: true, prefix: true },
    })
    if (!service) return { ok: false, error: "Serviço não encontrado ou desativado" }
    servicePrefix = service.prefix
  }
  if (targetUserId) {
    const member = await prisma.membership.findFirst({
      where: {
        userId: targetUserId,
        orgId,
        isDeleted: false,
        status: "ACTIVE",
        role: { in: ["OWNER", "ADMIN", "EMPLOYEE"] },
      },
      select: { id: true },
    })
    if (!member) return { ok: false, error: "Profissional não é da empresa" }
  }
  return { ok: true, serviceId: serviceId || null, servicePrefix, targetUserId: targetUserId || null }
}
