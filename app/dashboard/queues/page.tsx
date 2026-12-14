"use client"

import { useCallback, useEffect, useState } from "react"
import { useSession } from "next-auth/react"
import Link from "next/link"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { ReadonlyWrapper } from "@/components/readonly-wrapper"
import { ListOrdered, Megaphone, MonitorPlay, Printer, RefreshCw, Ticket } from "lucide-react"

type QueueStatus = "WAITING" | "IN_PROGRESS" | "DONE"

interface QueueItem {
  id: string
  status: QueueStatus
  priority: number | null
  createdAt: string
  ticketCode: string | null
  visitorName: string | null
  calledAt: string | null
  counter: string | null
  customer: { id: string; name: string; phone1: string | null; city: string | null } | null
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

const COUNTER_KEY = "attendancehub.counter"

function formatTime(value: string) {
  return new Date(value).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
}

function personName(item: QueueItem) {
  return item.customer?.name || item.visitorName || "Sem nome"
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)
}

// Abre uma janela pequena só com a senha, no tamanho de uma impressora de cupom.
function printTicket(item: QueueItem) {
  if (!item.ticketCode) return
  const win = window.open("", "_blank", "width=320,height=420")
  if (!win) return
  const when = new Date(item.createdAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })
  const kind = (item.priority ?? 0) >= 5 ? "Preferencial" : "Normal"
  win.document.write(`<!DOCTYPE html><html><head><title>Senha ${escapeHtml(item.ticketCode)}</title>
<style>body{font-family:system-ui,sans-serif;text-align:center;margin:16px}h1{font-size:64px;margin:8px 0}p{margin:4px 0}</style>
</head><body><p>Sua senha</p><h1>${escapeHtml(item.ticketCode)}</h1><p>${kind}</p><p>${escapeHtml(when)}</p>
<p>Aguarde ser chamado no painel.</p><script>window.onload=function(){window.print()}</script></body></html>`)
  win.document.close()
}

export default function QueuesPage() {
  const { data: session } = useSession()
  const userId = session?.user?.id
  const isManager = session?.user?.role === "ADMIN" || session?.user?.role === "OWNER"

  const [queue, setQueue] = useState<QueueItem[]>([])
  const [customers, setCustomers] = useState<CustomerOption[]>([])
  const [customerId, setCustomerId] = useState("")
  const [visitorName, setVisitorName] = useState("")
  const [priority, setPriority] = useState("0")
  const [counter, setCounter] = useState("")
  const [lastTicket, setLastTicket] = useState<QueueItem | null>(null)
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
    setCounter(localStorage.getItem(COUNTER_KEY) || "")
  }, [loadQueue])

  // Vários atendentes usam a mesma fila: atualiza sozinha a cada 15s enquanto a aba está aberta.
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") loadQueue(true)
    }, 15000)
    return () => clearInterval(timer)
  }, [loadQueue])

  function saveCounter(value: string) {
    setCounter(value)
    localStorage.setItem(COUNTER_KEY, value)
  }

  async function generateTicket(e: React.FormEvent) {
    e.preventDefault()
    setError("")
    setBusyId("new")
    try {
      const res = await fetch("/api/queues", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: customerId || null,
          visitorName: customerId ? null : visitorName,
          priority: Number(priority),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) setError(data.error || "Não foi possível gerar a senha")
      else {
        setLastTicket(data.item)
        setCustomerId("")
        setVisitorName("")
        setPriority("0")
        await loadQueue()
      }
    } finally {
      setBusyId(null)
    }
  }

  async function callNext() {
    setError("")
    setBusyId("next")
    try {
      const res = await fetch("/api/queues/call-next", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ counter }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) setError(data.error || "Não foi possível chamar a próxima senha")
      await loadQueue()
    } finally {
      setBusyId(null)
    }
  }

  async function update(id: string, body: { status?: QueueStatus; recall?: boolean }) {
    setError("")
    setBusyId(id)
    try {
      const res = await fetch("/api/queues", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, counter, ...body }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) setError(data.error || "Não foi possível atualizar")
      else await loadQueue()
    } finally {
      setBusyId(null)
    }
  }

  async function removeItem(id: string) {
    if (!confirm("Remover esta senha da fila?")) return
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

  const queuedIds = new Set(
    queue.filter(q => q.status !== "DONE" && q.customer).map(q => q.customer!.id),
  )
  const available = customers.filter(c => !queuedIds.has(c.id))
  const waitingCount = queue.filter(q => q.status === "WAITING").length
  const groups: QueueStatus[] = ["IN_PROGRESS", "WAITING", "DONE"]

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Fila de atendimento</h1>
          <p className="text-muted-foreground">
            Gere a senha na chegada, chame a próxima e acompanhe no painel. Atualiza sozinha a cada 15 segundos.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link href="/painel" target="_blank">
              <MonitorPlay className="mr-2 h-4 w-4" /> Abrir painel da recepção
            </Link>
          </Button>
          <Button variant="outline" onClick={() => loadQueue()} disabled={loading}>
            <RefreshCw className="mr-2 h-4 w-4" /> Atualizar
          </Button>
        </div>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <ReadonlyWrapper message="Você precisa estar vinculado a uma empresa para usar a fila.">
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Megaphone className="h-5 w-5" /> Chamar
              </CardTitle>
              <CardDescription>
                {waitingCount === 0
                  ? "Ninguém aguardando agora."
                  : `${waitingCount} ${waitingCount === 1 ? "senha aguardando" : "senhas aguardando"}. Preferenciais são chamadas primeiro.`}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col sm:flex-row gap-4 sm:items-end">
              <div className="flex-1 space-y-2">
                <Label htmlFor="queue-counter">Seu guichê ou sala</Label>
                <Input
                  id="queue-counter"
                  value={counter}
                  maxLength={30}
                  placeholder="Ex.: Guichê 2"
                  onChange={e => saveCounter(e.target.value)}
                />
              </div>
              <Button size="lg" onClick={callNext} disabled={busyId === "next" || waitingCount === 0}>
                {busyId === "next" ? "Chamando..." : "Chamar próxima"}
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Ticket className="h-5 w-5" /> Gerar senha
              </CardTitle>
              <CardDescription>
                Cliente cadastrado, nome digitado ou sem nome.{" "}
                <Link href="/dashboard/customers/new" className="underline">Cadastrar cliente</Link>
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={generateTicket} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="queue-customer">Cliente cadastrado</Label>
                  <select
                    id="queue-customer"
                    className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                    value={customerId}
                    onChange={e => setCustomerId(e.target.value)}
                  >
                    <option value="">Nenhum</option>
                    {available.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="queue-name">Ou nome</Label>
                  <Input
                    id="queue-name"
                    value={visitorName}
                    maxLength={120}
                    disabled={!!customerId}
                    placeholder="Opcional"
                    onChange={e => setVisitorName(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="queue-priority">Tipo</Label>
                  <select
                    id="queue-priority"
                    className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                    value={priority}
                    onChange={e => setPriority(e.target.value)}
                  >
                    <option value="0">Normal (A)</option>
                    <option value="5">Preferencial (P)</option>
                    <option value="10">Urgente (P, na frente)</option>
                  </select>
                </div>
                <div className="flex items-end">
                  <Button type="submit" className="w-full" disabled={busyId === "new"}>
                    {busyId === "new" ? "Gerando..." : "Gerar senha"}
                  </Button>
                </div>
              </form>

              {lastTicket?.ticketCode && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/40 bg-primary/5 p-4">
                  <div>
                    <p className="text-xs text-muted-foreground">Senha gerada para {personName(lastTicket)}</p>
                    <p className="text-4xl font-black tabular-nums">{lastTicket.ticketCode}</p>
                  </div>
                  <Button type="button" variant="outline" onClick={() => printTicket(lastTicket)}>
                    <Printer className="mr-2 h-4 w-4" /> Imprimir
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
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
                      <div className="flex min-w-0 items-center gap-4">
                        <span className="w-16 shrink-0 text-2xl font-black tabular-nums">{item.ticketCode ?? "—"}</span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold break-words">{personName(item)}</span>
                            <Badge variant={STATUS_VARIANT[item.status]}>{STATUS_LABEL[item.status]}</Badge>
                            {(item.priority ?? 0) >= 10 ? (
                              <Badge variant="destructive">Urgente</Badge>
                            ) : (item.priority ?? 0) >= 5 ? (
                              <Badge variant="secondary">Preferencial</Badge>
                            ) : null}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            Chegou às {formatTime(item.createdAt)}
                            {item.calledAt ? ` · chamada às ${formatTime(item.calledAt)}` : ""}
                            {item.customer?.phone1 ? ` · ${item.customer.phone1}` : ""}
                            {item.attendant ? ` · com ${item.attendant.name || "atendente"}` : ""}
                            {item.counter ? ` (${item.counter})` : ""}
                          </p>
                        </div>
                      </div>
                      {item.status !== "DONE" && canAct && (
                        <div className="flex flex-wrap gap-2">
                          {item.status === "WAITING" && (
                            <Button size="sm" disabled={busy} onClick={() => update(item.id, { status: "IN_PROGRESS" })}>
                              Chamar esta
                            </Button>
                          )}
                          {item.status === "IN_PROGRESS" && (
                            <>
                              <Button size="sm" disabled={busy} onClick={() => update(item.id, { status: "DONE" })}>
                                Concluir
                              </Button>
                              {item.ticketCode && (
                                <Button size="sm" variant="outline" disabled={busy} onClick={() => update(item.id, { recall: true })}>
                                  Chamar de novo
                                </Button>
                              )}
                              <Button size="sm" variant="outline" disabled={busy} onClick={() => update(item.id, { status: "WAITING" })}>
                                Devolver à fila
                              </Button>
                            </>
                          )}
                          {item.status === "WAITING" && item.ticketCode && (
                            <Button size="sm" variant="ghost" disabled={busy} onClick={() => printTicket(item)}>
                              Imprimir
                            </Button>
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
