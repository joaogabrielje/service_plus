"use client"

import { useCallback, useEffect, useState } from "react"
import { useSession } from "next-auth/react"
import Link from "next/link"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { ReadonlyWrapper } from "@/components/readonly-wrapper"
import { ListOrdered, RefreshCw } from "lucide-react"

type QueueStatus = "WAITING" | "IN_PROGRESS" | "DONE"

interface QueueItem {
  id: string
  status: QueueStatus
  priority: number | null
  createdAt: string
  customer: { id: string; name: string; phone1: string | null; city: string | null }
  attendant: { id: string; name: string | null } | null
}

interface CustomerOption {
  id: string
  name: string
}

const STATUS_LABEL: Record<QueueStatus, string> = {
  WAITING: "Aguardando",
  IN_PROGRESS: "Em atendimento",
  DONE: "Concluído",
}

const STATUS_VARIANT: Record<QueueStatus, "secondary" | "default" | "outline"> = {
  WAITING: "secondary",
  IN_PROGRESS: "default",
  DONE: "outline",
}

function formatTime(value: string) {
  return new Date(value).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
}

export default function QueuesPage() {
  const { data: session } = useSession()
  const userId = session?.user?.id
  const isManager = session?.user?.role === "ADMIN" || session?.user?.role === "OWNER"

  const [queue, setQueue] = useState<QueueItem[]>([])
  const [customers, setCustomers] = useState<CustomerOption[]>([])
  const [customerId, setCustomerId] = useState("")
  const [priority, setPriority] = useState("0")
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState("")

  const loadQueue = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const res = await fetch("/api/queues")
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        setQueue(data.queue || [])
        if (!silent) setError("")
      } else if (!silent) setError(data.error || "Não foi possível carregar a fila")
    } catch {
      if (!silent) setError("Não foi possível carregar a fila")
    } finally {
      if (!silent) setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadQueue()
    fetch("/api/customers")
      .then(res => (res.ok ? res.json() : { customers: [] }))
      .then(data => setCustomers(data.customers || []))
  }, [loadQueue])

  // Vários atendentes usam a mesma fila: atualiza sozinha a cada 15s enquanto a aba está aberta.
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") loadQueue(true)
    }, 15000)
    return () => clearInterval(timer)
  }, [loadQueue])

  async function addToQueue(e: React.FormEvent) {
    e.preventDefault()
    if (!customerId) return
    setError("")
    setBusyId("new")
    try {
      const res = await fetch("/api/queues", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customerId, priority: Number(priority) }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) setError(data.error || "Não foi possível adicionar na fila")
      else {
        setCustomerId("")
        setPriority("0")
        await loadQueue()
      }
    } finally {
      setBusyId(null)
    }
  }

  async function changeStatus(id: string, status: QueueStatus) {
    setError("")
    setBusyId(id)
    try {
      const res = await fetch("/api/queues", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) setError(data.error || "Não foi possível atualizar")
      else await loadQueue()
    } finally {
      setBusyId(null)
    }
  }

  async function removeItem(id: string) {
    if (!confirm("Remover este cliente da fila?")) return
    setError("")
    setBusyId(id)
    try {
      const res = await fetch(`/api/queues?id=${encodeURIComponent(id)}`, { method: "DELETE" })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) setError(data.error || "Não foi possível remover")
      else await loadQueue()
    } finally {
      setBusyId(null)
    }
  }

  const queuedIds = new Set(queue.filter(q => q.status !== "DONE").map(q => q.customer.id))
  const available = customers.filter(c => !queuedIds.has(c.id))
  const groups: QueueStatus[] = ["IN_PROGRESS", "WAITING", "DONE"]

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Fila de atendimento</h1>
          <p className="text-muted-foreground">Quem está esperando, quem está sendo atendido e o que foi concluído hoje. Atualiza sozinha a cada 15 segundos.</p>
        </div>
        <Button variant="outline" onClick={() => loadQueue()} disabled={loading}>
          <RefreshCw className="mr-2 h-4 w-4" /> Atualizar
        </Button>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <ReadonlyWrapper message="Você precisa estar vinculado a uma empresa para usar a fila.">
        <Card>
          <CardHeader>
            <CardTitle>Adicionar à fila</CardTitle>
            <CardDescription>
              Escolha um cliente já cadastrado.{" "}
              <Link href="/dashboard/customers/new" className="underline">Cadastrar novo cliente</Link>
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={addToQueue} className="flex flex-col md:flex-row gap-4 md:items-end">
              <div className="flex-1 space-y-2">
                <Label htmlFor="queue-customer">Cliente</Label>
                <select
                  id="queue-customer"
                  className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                  value={customerId}
                  onChange={e => setCustomerId(e.target.value)}
                  required
                >
                  <option value="">Selecione...</option>
                  {available.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="w-full md:w-40 space-y-2">
                <Label htmlFor="queue-priority">Prioridade</Label>
                <select
                  id="queue-priority"
                  className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                  value={priority}
                  onChange={e => setPriority(e.target.value)}
                >
                  <option value="0">Normal</option>
                  <option value="5">Alta</option>
                  <option value="10">Urgente</option>
                </select>
              </div>
              <Button type="submit" disabled={!customerId || busyId === "new"}>
                {busyId === "new" ? "Adicionando..." : "Adicionar"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </ReadonlyWrapper>

      {loading && queue.length === 0 ? (
        <p className="text-muted-foreground">Carregando fila...</p>
      ) : queue.length === 0 ? (
        <Card>
          <CardContent className="py-10 flex flex-col items-center text-muted-foreground">
            <ListOrdered className="h-10 w-10 mb-2" />
            A fila está vazia.
          </CardContent>
        </Card>
      ) : (
        groups.map(status => {
          const items = queue.filter(q => q.status === status)
          if (items.length === 0) return null
          return (
            <Card key={status}>
              <CardHeader>
                <CardTitle>{STATUS_LABEL[status]} ({items.length})</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {items.map(item => {
                  const mine = item.attendant?.id === userId
                  const canAct = !item.attendant || mine || isManager
                  const busy = busyId === item.id
                  return (
                    <div key={item.id} className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-lg border p-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold">{item.customer.name}</span>
                          <Badge variant={STATUS_VARIANT[item.status]}>{STATUS_LABEL[item.status]}</Badge>
                          {(item.priority ?? 0) >= 10 ? (
                            <Badge variant="destructive">Urgente</Badge>
                          ) : (item.priority ?? 0) >= 5 ? (
                            <Badge variant="secondary">Alta</Badge>
                          ) : null}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Entrou às {formatTime(item.createdAt)}
                          {item.customer.phone1 ? ` · ${item.customer.phone1}` : ""}
                          {item.attendant ? ` · com ${item.attendant.name || "atendente"}` : ""}
                        </p>
                      </div>
                      {item.status !== "DONE" && canAct && (
                        <div className="flex flex-wrap gap-2">
                          {item.status === "WAITING" && (
                            <Button size="sm" disabled={busy} onClick={() => changeStatus(item.id, "IN_PROGRESS")}>
                              Atender
                            </Button>
                          )}
                          {item.status === "IN_PROGRESS" && (
                            <>
                              <Button size="sm" disabled={busy} onClick={() => changeStatus(item.id, "DONE")}>
                                Concluir
                              </Button>
                              <Button size="sm" variant="outline" disabled={busy} onClick={() => changeStatus(item.id, "WAITING")}>
                                Devolver à fila
                              </Button>
                            </>
                          )}
                          <Button size="sm" variant="ghost" disabled={busy} onClick={() => removeItem(item.id)}>
                            Remover
                          </Button>
                        </div>
                      )}
                    </div>
                  )
                })}
              </CardContent>
            </Card>
          )
        })
      )}
    </div>
  )
}
