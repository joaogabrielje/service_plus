import { orgPlanState } from "@/lib/plan-limits"
import { SITE } from "@/lib/site"

// Aviso do período de teste no topo do painel. Empresa sem plano (antiga) não vê nada.
export async function PlanBanner({ orgId }: { orgId: string | null | undefined }) {
  if (!orgId) return null
  let state
  try {
    state = await orgPlanState(orgId)
  } catch {
    return null
  }
  if (!state.plan || state.plan.id !== "trial" || !state.trialEndsAt) return null

  const contact = SITE.contactEmail ? (
    <a href={`mailto:${SITE.contactEmail}`} className="font-medium underline">
      Fale com a gente
    </a>
  ) : (
    "Fale com a gente"
  )

  if (state.trialExpired) {
    return (
      <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
        O período de teste terminou, e novas senhas estão bloqueadas. {contact} para escolher um plano.
      </div>
    )
  }
  const daysLeft = Math.max(1, Math.ceil((state.trialEndsAt.getTime() - Date.now()) / 86400000))
  return (
    <div className="mb-4 rounded-md border border-cyan-200 bg-cyan-50 px-4 py-3 text-sm text-cyan-900">
      Teste grátis: {daysLeft === 1 ? "falta 1 dia" : `faltam ${daysLeft} dias`}. {contact} para escolher um plano.
    </div>
  )
}
