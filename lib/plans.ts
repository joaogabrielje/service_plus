// Planos do Attendance Hub. Hoje servem para a página de preços; a cobrança e o bloqueio por
// limite entram depois (ver docs/roadmap-venda.md). Preço null = "sob consulta".
// Limite null = sem limite.

export type PlanId = "trial" | "essencial" | "profissional" | "rede"

export interface PlanLimits {
  services: number | null
  attendants: number | null
  desks: number | null
  units: number | null
}

export interface Plan {
  id: PlanId
  name: string
  description: string
  monthlyPriceCents: number | null
  trialDays?: number
  limits: PlanLimits
  features: string[]
  highlight?: boolean
}

export const PLANS: Plan[] = [
  {
    id: "trial",
    name: "Teste",
    description: "Para conhecer o sistema com a sua equipe.",
    monthlyPriceCents: 0,
    trialDays: 14,
    limits: { services: 3, attendants: 3, desks: 3, units: 1 },
    features: ["Senhas por serviço", "Prioridade legal", "Painel de TV com voz"],
  },
  {
    id: "essencial",
    name: "Essencial",
    description: "Uma unidade com recepção e poucos guichês.",
    monthlyPriceCents: null,
    limits: { services: 5, attendants: 10, desks: 5, units: 1 },
    features: ["Tudo do Teste", "Encaminhamento entre setores", "Relatório da fila"],
  },
  {
    id: "profissional",
    name: "Profissional",
    description: "Clínicas e órgãos com vários setores e salas.",
    monthlyPriceCents: null,
    limits: { services: null, attendants: 40, desks: 30, units: 1 },
    features: ["Tudo do Essencial", "Guichês, salas e consultórios ilimitados por setor", "Suporte prioritário"],
    highlight: true,
  },
  {
    id: "rede",
    name: "Rede",
    description: "Várias unidades com gestão central.",
    monthlyPriceCents: null,
    limits: { services: null, attendants: null, desks: null, units: null },
    features: ["Tudo do Profissional", "Várias unidades", "Implantação acompanhada"],
  },
]

export const DEFAULT_PLAN: PlanId = "trial"

export function getPlan(id: string | null | undefined): Plan {
  return PLANS.find((p) => p.id === id) ?? PLANS.find((p) => p.id === DEFAULT_PLAN)!
}

/** true quando ainda cabe mais um item dentro do limite do plano. */
export function withinLimit(plan: Plan, key: keyof PlanLimits, current: number): boolean {
  const limit = plan.limits[key]
  return limit === null || current < limit
}

export function formatPlanPrice(plan: Plan): string {
  if (plan.monthlyPriceCents === null) return "Sob consulta"
  if (plan.monthlyPriceCents === 0) return plan.trialDays ? `Grátis por ${plan.trialDays} dias` : "Grátis"
  return `${(plan.monthlyPriceCents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}/mês`
}
