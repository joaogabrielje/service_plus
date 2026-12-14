"use client"

import { useCallback, useEffect, useState } from "react"
import { useSession } from "next-auth/react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { ASSIGNABLE_ROLES, ROLE_LABELS } from "@/lib/roles"
import { Shield } from "lucide-react"

interface Member {
  id: string
  role: string
  status: string
  user: { id: string; name: string | null; email: string | null; status: string }
}

interface PendingRequest {
  id: string
  createdAt: string | null
  user: { id: string; name: string | null; email: string | null }
  organization: { id: string; name: string }
}

const selectClass = "h-9 rounded-md border border-input bg-background px-2 text-sm"

export default function PermissionsPage() {
  const { data: session, status } = useSession()
  const role = session?.user?.role
  const isManager = role === "ADMIN" || role === "OWNER"

  if (status === "loading") return <p className="text-muted-foreground">Carregando...</p>
  if (!isManager) {
    return (
      <Alert variant="destructive">
        <AlertDescription>Somente administradores podem gerenciar permissões.</AlertDescription>
      </Alert>
    )
  }
  return <PermissionsContent currentUserId={session?.user?.id} />
}

function PermissionsContent({ currentUserId }: { currentUserId?: string }) {
  const [members, setMembers] = useState<Member[]>([])
  const [requests, setRequests] = useState<PendingRequest[]>([])
  const [requestRoles, setRequestRoles] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")

  const load = useCallback(async () => {
    const [membersRes, requestsRes] = await Promise.all([fetch("/api/memberships"), fetch("/api/link-request/pending")])
    const membersData = await membersRes.json().catch(() => ({}))
    const requestsData = await requestsRes.json().catch(() => ({}))
    if (membersRes.ok) setMembers(membersData.memberships || [])
    else setError(membersData.error || "Não foi possível carregar a equipe")
    if (requestsRes.ok) setRequests(requestsData.requests || [])
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function updateMember(userId: string, changes: { role?: string; status?: string }) {
    setError("")
    setMessage("")
    setBusyId(userId)
    try {
      const res = await fetch("/api/memberships", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, ...changes }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) setError(data.error || "Não foi possível salvar")
      else {
        setMessage("Permissão atualizada.")
        await load()
      }
    } finally {
      setBusyId(null)
    }
  }

  async function decide(id: string, action: "APPROVE" | "REJECT") {
    setError("")
    setMessage("")
    setBusyId(id)
    try {
      const res = await fetch(`/api/link-request/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, role: requestRoles[id] || "EMPLOYEE" }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) setError(data.error || "Não foi possível processar a solicitação")
      else {
        setMessage(action === "APPROVE" ? "Solicitação aprovada." : "Solicitação recusada.")
        await load()
      }
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-foreground flex items-center gap-2">
          <Shield className="h-7 w-7" /> Permissões
        </h1>
        <p className="text-muted-foreground">Defina a função de cada pessoa da empresa e responda aos pedidos de acesso.</p>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {message && (
        <Alert>
          <AlertDescription>{message}</AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Pedidos de acesso ({requests.length})</CardTitle>
          <CardDescription>Pessoas que pediram para entrar na empresa pelo CNPJ.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {requests.length === 0 && <p className="text-sm text-muted-foreground">Nenhum pedido pendente.</p>}
          {requests.map(r => (
            <div key={r.id} className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-lg border p-3">
              <div>
                <p className="font-semibold">{r.user.name || r.user.email}</p>
                <p className="text-xs text-muted-foreground">
                  {r.user.email} · {r.organization.name}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Função ao aprovar"
                  className={selectClass}
                  value={requestRoles[r.id] || "EMPLOYEE"}
                  onChange={e => setRequestRoles(prev => ({ ...prev, [r.id]: e.target.value }))}
                >
                  {ASSIGNABLE_ROLES.map(value => (
                    <option key={value} value={value}>{ROLE_LABELS[value]}</option>
                  ))}
                </select>
                <Button size="sm" disabled={busyId === r.id} onClick={() => decide(r.id, "APPROVE")}>
                  Aprovar
                </Button>
                <Button size="sm" variant="outline" disabled={busyId === r.id} onClick={() => decide(r.id, "REJECT")}>
                  Recusar
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Equipe ({members.length})</CardTitle>
          <CardDescription>Administrador gerencia a empresa; funcionário registra atendimentos; externo só vê os próprios registros.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {members.map(m => {
            const locked = m.role === "OWNER" || m.user.id === currentUserId
            return (
              <div key={m.id} className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-lg border p-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">{m.user.name || m.user.email}</span>
                    {m.status !== "ACTIVE" && <Badge variant="secondary">Inativo</Badge>}
                    {m.user.id === currentUserId && <Badge variant="outline">Você</Badge>}
                  </div>
                  <p className="text-xs text-muted-foreground">{m.user.email}</p>
                </div>
                {locked ? (
                  <Badge variant="outline">{ROLE_LABELS[m.role as keyof typeof ROLE_LABELS] || m.role}</Badge>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Função"
                      className={selectClass}
                      value={m.role}
                      disabled={busyId === m.user.id}
                      onChange={e => updateMember(m.user.id, { role: e.target.value })}
                    >
                      {ASSIGNABLE_ROLES.map(value => (
                        <option key={value} value={value}>{ROLE_LABELS[value]}</option>
                      ))}
                    </select>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === m.user.id}
                      onClick={() => updateMember(m.user.id, { status: m.status === "ACTIVE" ? "INACTIVE" : "ACTIVE" })}
                    >
                      {m.status === "ACTIVE" ? "Desativar" : "Reativar"}
                    </Button>
                  </div>
                )}
              </div>
            )
          })}
        </CardContent>
      </Card>
    </div>
  )
}
