"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { PLANS } from "@/lib/plans"

function toDateInput(value: string | null | undefined) {
  return value ? new Date(value).toISOString().slice(0, 10) : ""
}

// Proprietário muda o plano da empresa à mão enquanto não há cobrança automática.
export function OrgPlanEditor({
  orgId,
  plan,
  trialEndsAt,
}: {
  orgId: string
  plan: string | null | undefined
  trialEndsAt: string | null | undefined
}) {
  const [value, setValue] = useState(plan ?? "")
  const [until, setUntil] = useState(toDateInput(trialEndsAt))
  const [message, setMessage] = useState("")
  const [saving, setSaving] = useState(false)

  const save = async () => {
    setSaving(true)
    setMessage("")
    try {
      const body = {
        plan: value || null,
        trialEndsAt: value === "trial" && until ? new Date(`${until}T23:59:59-03:00`).toISOString() : null,
      }
      const res = await fetch(`/api/organizations/${orgId}/plan`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => ({}))
      setMessage(res.ok ? "Plano salvo." : data.error || "Erro ao salvar o plano")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mt-8 space-y-3 rounded-md border border-border p-4">
      <h2 className="text-lg font-semibold">Plano</h2>
      <select className="w-full rounded border border-border p-2" value={value} onChange={(e) => setValue(e.target.value)}>
        <option value="">Sem plano (sem limites)</option>
        {PLANS.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
      {value === "trial" && (
        <label className="block text-sm">
          Teste termina em
          <input type="date" className="mt-1 w-full rounded border border-border p-2" value={until} onChange={(e) => setUntil(e.target.value)} />
        </label>
      )}
      <Button type="button" onClick={save} disabled={saving}>
        Salvar plano
      </Button>
      {message && <p className="text-sm text-muted-foreground">{message}</p>}
    </div>
  )
}
