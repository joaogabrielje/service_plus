// Aplica os limites do plano (lib/plans.ts) gravado na empresa.
// Empresa sem plano (criada pelo proprietário antes dos planos) não tem limite.

import { prisma } from "@/lib/prisma"
import { getPlan, type Plan, type PlanLimits } from "@/lib/plans"

export interface OrgPlanState {
  plan: Plan | null
  trialEndsAt: Date | null
  trialExpired: boolean
}

const LIMIT_LABEL: Record<keyof PlanLimits, string> = {
  services: "serviços",
  attendants: "pessoas na equipe",
  desks: "locais de atendimento",
  units: "unidades",
}

export const TRIAL_ENDED_MESSAGE =
  "O período de teste terminou. Fale com a gente para escolher um plano e continuar usando."

export async function orgPlanState(orgId: string, now = new Date()): Promise<OrgPlanState> {
  const org = await prisma.organization.findUnique({ where: { id: orgId }, select: { plan: true, trialEndsAt: true } })
  if (!org?.plan) return { plan: null, trialEndsAt: null, trialExpired: false }
  const plan = getPlan(org.plan)
  const trialExpired = plan.id === "trial" && !!org.trialEndsAt && org.trialEndsAt.getTime() <= now.getTime()
  return { plan, trialEndsAt: org.trialEndsAt, trialExpired }
}

async function currentCount(orgId: string, key: keyof PlanLimits): Promise<number> {
  switch (key) {
    case "services":
      return prisma.service.count({ where: { orgId, isActive: true } })
    case "desks":
      return prisma.serviceDesk.count({ where: { orgId, isActive: true } })
    case "attendants":
      return prisma.membership.count({ where: { orgId, isDeleted: false, status: "ACTIVE" } })
    case "units":
      return 1
  }
}

/** Mensagem de erro quando a empresa não pode criar mais um item desse tipo; null quando pode. */
export async function planLimitError(orgId: string, key: keyof PlanLimits): Promise<string | null> {
  const state = await orgPlanState(orgId)
  if (!state.plan) return null
  if (state.trialExpired) return TRIAL_ENDED_MESSAGE
  const limit = state.plan.limits[key]
  if (limit === null) return null
  const count = await currentCount(orgId, key)
  if (count < limit) return null
  return `O plano ${state.plan.name} permite até ${limit} ${LIMIT_LABEL[key]}. Fale com a gente para ampliar.`
}

/** Mensagem de erro quando a empresa não pode emitir senhas (teste terminado); null quando pode. */
export async function planBlockError(orgId: string): Promise<string | null> {
  const state = await orgPlanState(orgId)
  return state.trialExpired ? TRIAL_ENDED_MESSAGE : null
}
