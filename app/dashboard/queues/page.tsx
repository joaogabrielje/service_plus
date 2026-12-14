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
import { ArrowRightLeft, ListOrdered, Megaphone, MonitorPlay, Printer, RefreshCw, Ticket } from "lucide-react"
import { PRIORITY_REASONS, SELECTABLE_REASONS, priorityLabel, type PriorityReasonKey } from "@/lib/priority"

type QueueStatus = "WAITING" | "IN_PROGRESS" | "DONE"

interface Person {
  id: string
  name: string | null
}

interface ServiceOption {
  id: string
  name: string
  prefix: string
  isActive: boolean
  attendants: Person[]
}

interface QueueStep {
  id: string
  action: "CREATED" | "CALLED" | "FORWARDED" | "DONE"
  createdAt: string
  note: string | null
  service: { prefix: string; name: string } | null
  targetUser: { name: string | null } | null
  actor: { name: string | null } | null
}

interface QueueItem {
  id: string
  status: QueueStatus
  priority: number | null
  priorityReason: string | null
  createdAt: string
  ticketCode: string | null
  visitorName: string | null
  calledAt: string | null
  counter: string | null
  customer: { id: string; name: string; phone1: string | null; city: string | null } | null
  attendant: { id: string; name: string | null } | null
  service: { id: string; name: string; prefix: string } | null
  targetUser: { id: string; name: string | null } | null
  steps?: QueueStep[]
}

interface ForwardDraft {
  serviceId: string
  targetUserId: string
  position: "start" | "end"
  note: string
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

// Caminho da senha entre as etapas, ex.: "TR → PS → Dra. Ana".
function stepsTrail(item: QueueItem): string | null {
  const stops = (item.steps || [])
    .filter((s) => s.action === "CREATED" || s.action === "FORWARDED")
    .map((s) => [s.service?.prefix, s.targetUser?.name].filter(Boolean).join(" · ") || "Geral")
  return stops.length > 1 ? stops.join(" → ") : null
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
  const kind = priorityLabel(item) ?? "Normal"
  const service = item.service ? `<p>${escapeHtml(item.service.name)}</p>` : ""
  win.document.write(`<!DOCTYPE html><html><head><title>Senha ${escapeHtml(item.ticketCode)}</title>
<style>body{font-family:system-ui,sans-serif;text-align:center;margin:16px}h1{font-size:64px;margin:8px 0}p{margin:4px 0}</style>
</head><body><p>Sua senha</p><h1>${escapeHtml(item.ticketCode)}</h1>${service}<p>${escapeHtml(kind)}</p><p>${escapeHtml(when)}</p>
<p>Aguarde ser chamado no painel.</p><script>window.onload=function(){window.print()}</script></body></html>`)
  win.document.close()
}

export default function QueuesPage() {
  const { data: session } = useSession()
  const userId = session?.user?.id
  const isManager = session?.user?.role === "ADMIN" || session?.user?.role === "OWNER"

  const [queue, setQueue] = useState<QueueItem[]>([])
  const [customers, setCustomers] = useState<CustomerOption[]>([])
  const [services, setServices] = useState<ServiceOption[]>([])
  const [professionals, setProfessionals] = useState<Person[]>([])
  const [myServiceIds, setMyServiceIds] = useState<string[]>([])
  const [customerId, setCustomerId] = useState("")
  const [visitorName, setVisitorName] = useState("")
  const [reason, setReason] = useState<PriorityReasonKey>("NORMAL")
  const [newServiceId, setNewServiceId] = useState("")
  const [counter, setCounter] = useState("")
  const [callServiceId, setCallServiceId] = useState("")
  const [viewFilter, setViewFilter] = useState("all")
  const [lastTicket, setLastTicket] = useState<QueueItem | null>(null)
  const [forwarding, setForwarding] = useState<string | null>(null)
  const [forward, setForward] = useState<ForwardDraft>({ serviceId: "", targetUserId: "", position: "end", note: "" })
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
        setMyServiceIds(data.myServiceIds || [])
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
    fetch("/api/services")
      .then(res => (res.ok ? res.json() : { services: [], professionals: [] }))
      .then((data: { services?: ServiceOption[]; professionals?: Person[] }) => {
        setServices((data.services || []).filter((s: ServiceOption) => s.isActive))
        setProfessionals(data.professionals || [])
      })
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

  async function post(url: string, body: unknown, busyKey: string, fallback: string) {
    setError("")
    setBusyId(busyKey)
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) setError(data.error || fallback)
      await loadQueue()
      return res.ok ? data : null
    } finally {
      setBusyId(null)
    }
  }

  async function generateTicket(e: React.FormEvent) {
    e.preventDefault()
    const data = await post(
      "/api/queues",
      {
        customerId: customerId || null,
        visitorName: customerId ? null : visitorName,
        priorityReason: reason,
        serviceId: newServiceId || null,
      },
      "new",
      "Não foi possível gerar a senha",
    )
    if (data) {
      setLastTicket(data.item)
      setCustomerId("")
      setVisitorName("")
      setReason("NORMAL")
    }
  }

  async function callNext() {
    await post(
      "/api/queues/call-next",
      { counter, serviceId: callServiceId || null },
      "next",
      "Não foi possível chamar a próxima senha",
    )
  }

  function openForward(item: QueueItem) {
    setForwarding(item.id)
    setForward({ serviceId: "", targetUserId: "", position: "end", note: "" })
  }

  async function sendForward(id: string) {
    const data = await post(
      "/api/queues/forward",
      {
        id,
        serviceId: forward.serviceId || null,
        targetUserId: forward.targetUserId || null,
        position: forward.position,
        note: forward.note || null,
      },
      id,
      "Não foi possível encaminhar",
    )
    if (data) setForwarding(null)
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
  const myServices = services.filter(s => myServiceIds.includes(s.id))
  // Serviços que esta pessoa pode escolher em "Chamar próxima".
  const callServices = isManager ? services : myServices
  const shown = queue.filter(q => {
    if (viewFilter === "all") return true
    if (viewFilter === "mine") return q.targetUser?.id === userId || q.attendant?.id === userId
    if (viewFilter === "general") return !q.service
    return q.service?.id === viewFilter
  })
  const waitingCount = queue.filter(q => q.status === "WAITING").length
  const groups: QueueStatus[] = ["IN_PROGRESS", "WAITING", "DONE"]
  const reasonHint = PRIORITY_REASONS[reason] && "hint" in PRIORITY_REASONS[reason] ? PRIORITY_REASONS[reason].hint : null
  const forwardService = services.find(s => s.id === forward.serviceId)
  // Ao escolher um serviço, a lista de profissionais mostra quem atende nele.
  const forwardPeople = forwardService && forwardService.attendants.length > 0 ? forwardService.attendants : professionals

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Fila de atendimento</h1>
          <p className="text-muted-foreground">
            {isManager
              ? "Você vê a fila de todos os serviços. Atualiza sozinha a cada 15 segundos."
              : myServices.length > 0
                ? `Você vê as senhas de ${myServices.map(s => s.name).join(", ")} e as encaminhadas a você.`
                : "Gere a senha na chegada, chame a próxima e acompanhe no painel. Atualiza sozinha a cada 15 segundos."}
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
                  : `${waitingCount} ${waitingCount === 1 ? "senha aguardando" : "senhas aguardando"}. A ordem segue a lei: urgência, idosos 80+, demais prioridades, doadores de sangue e depois os demais.`}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
              <div className="space-y-2">
                <Label htmlFor="queue-counter">Seu guichê ou sala</Label>
                <Input
                  id="queue-counter"
                  value={counter}
                  maxLength={30}
                  placeholder="Ex.: Guichê 2"
                  onChange={e => saveCounter(e.target.value)}
                />
              </div>
              {callServices.length > 0 && (
                <div className="space-y-2">
                  <Label htmlFor="queue-call-service">Chamar de</Label>
                  <select
                    id="queue-call-service"
                    className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                    value={callServiceId}
                    onChange={e => setCallServiceId(e.target.value)}
                  >
                    <option value="">{isManager && myServices.length === 0 ? "Todos os serviços" : "Todos os meus"}</option>
                    {callServices.map(s => (
                      <option key={s.id} value={s.id}>{s.prefix} · {s.name}</option>
                    ))}
                  </select>
                </div>
              )}
              <Button size="lg" className="sm:col-span-2" onClick={callNext} disabled={busyId === "next" || waitingCount === 0}>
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
                {services.length > 0 && (
                  <div className="space-y-2">
                    <Label htmlFor="queue-service">Serviço</Label>
                    <select
                      id="queue-service"
                      className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                      value={newServiceId}
                      onChange={e => setNewServiceId(e.target.value)}
                    >
                      <option value="">Fila geral (A / P)</option>
                      {services.map(s => (
                        <option key={s.id} value={s.id}>{s.prefix} · {s.name}</option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="space-y-2">
                  <Label htmlFor="queue-priority">Prioridade</Label>
                  <select
                    id="queue-priority"
                    className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                    value={reason}
                    onChange={e => setReason(e.target.value as PriorityReasonKey)}
                  >
                    {SELECTABLE_REASONS.map(key => (
                      <option key={key} value={key}>{PRIORITY_REASONS[key].label}</option>
                    ))}
                  </select>
                </div>
                {(reasonHint || reason !== "NORMAL") && (
                  <p className="sm:col-span-2 text-xs text-muted-foreground">
                    {reasonHint ? `${reasonHint} ` : ""}
                    {reason !== "NORMAL" ? "O acompanhante é atendido junto com a pessoa prioritária." : ""}
                  </p>
                )}
                <div className="sm:col-span-2">
                  <Button type="submit" className="w-full" disabled={busyId === "new"}>
                    {busyId === "new" ? "Gerando..." : "Gerar senha"}
                  </Button>
                </div>
              </form>

              {lastTicket?.ticketCode && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/40 bg-primary/5 p-4">
                  <div>
                    <p className="text-xs text-muted-foreground">
                      Senha gerada para {personName(lastTicket)}
                      {lastTicket.service ? ` · ${lastTicket.service.name}` : ""}
                    </p>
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

      {(services.length > 0 || queue.some(q => q.targetUser)) && (
        <div className="flex flex-wrap gap-2">
          {[
            { id: "all", label: "Todas" },
            { id: "mine", label: "Comigo" },
            ...(isManager ? [{ id: "general", label: "Fila geral" }] : []),
            ...(isManager ? services : myServices).map(s => ({ id: s.id, label: `${s.prefix} · ${s.name}` })),
          ].map(f => (
            <Button key={f.id} size="sm" variant={viewFilter === f.id ? "default" : "outline"} onClick={() => setViewFilter(f.id)}>
              {f.label}
            </Button>
          ))}
        </div>
      )}

      {loading && queue.length === 0 ? (
        <p className="text-muted-foreground">Carregando fila...</p>
      ) : shown.length === 0 ? (
        <Card>
          <CardContent className="py-10 flex flex-col items-center text-muted-foreground">
            <ListOrdered className="h-10 w-10 mb-2" />
            A fila está vazia.
          </CardContent>
        </Card>
      ) : (
        groups.map(status => {
          const items = shown.filter(q => q.status === status)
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
                  const label = priorityLabel(item)
                  const trail = stepsTrail(item)
                  return (
                    <div key={item.id} className="rounded-lg border p-3 space-y-3">
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-4">
                          <span className="w-20 shrink-0 text-2xl font-black tabular-nums">{item.ticketCode ?? "—"}</span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold break-words">{personName(item)}</span>
                              <Badge variant={STATUS_VARIANT[item.status]}>{STATUS_LABEL[item.status]}</Badge>
                              {item.service && <Badge variant="outline">{item.service.name}</Badge>}
                              {label && (
                                <Badge variant={(item.priority ?? 0) >= 10 ? "destructive" : "secondary"}>{label}</Badge>
                              )}
                              {item.targetUser && (
                                <Badge variant="outline">
                                  {item.targetUser.id === userId ? "Encaminhada a você" : `Para ${item.targetUser.name || "profissional"}`}
                                </Badge>
                              )}
                            </div>
                            <p className="text-xs text-muted-foreground">
                              Chegou às {formatTime(item.createdAt)}
                              {item.calledAt ? ` · chamada às ${formatTime(item.calledAt)}` : ""}
                              {item.customer?.phone1 ? ` · ${item.customer.phone1}` : ""}
                              {item.attendant ? ` · com ${item.attendant.name || "atendente"}` : ""}
                              {item.counter ? ` (${item.counter})` : ""}
                            </p>
                            {trail && <p className="text-xs text-muted-foreground">Etapas: {trail}</p>}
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
                            <Button size="sm" variant="outline" disabled={busy} onClick={() => openForward(item)}>
                              <ArrowRightLeft className="mr-1 h-4 w-4" /> Encaminhar
                            </Button>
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

                      {forwarding === item.id && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 rounded-md bg-muted/40 p-3">
                          <div className="space-y-1">
                            <Label htmlFor={`fw-service-${item.id}`}>Para o serviço</Label>
                            <select
                              id={`fw-service-${item.id}`}
                              className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                              value={forward.serviceId}
                              onChange={e => setForward({ ...forward, serviceId: e.target.value, targetUserId: "" })}
                            >
                              <option value="">Fila geral / só o profissional</option>
                              {services.map(s => (
                                <option key={s.id} value={s.id}>{s.prefix} · {s.name}</option>
                              ))}
                            </select>
                          </div>
                          <div className="space-y-1">
                            <Label htmlFor={`fw-user-${item.id}`}>Para o profissional (opcional)</Label>
                            <select
                              id={`fw-user-${item.id}`}
                              className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                              value={forward.targetUserId}
                              onChange={e => setForward({ ...forward, targetUserId: e.target.value })}
                            >
                              <option value="">Qualquer um do serviço</option>
                              {forwardPeople.map(p => (
                                <option key={p.id} value={p.id}>{p.name || "Sem nome"}</option>
                              ))}
                            </select>
                          </div>
                          <div className="space-y-1">
                            <Label htmlFor={`fw-position-${item.id}`}>Posição na fila</Label>
                            <select
                              id={`fw-position-${item.id}`}
                              className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                              value={forward.position}
                              onChange={e => setForward({ ...forward, position: e.target.value as "start" | "end" })}
                            >
                              <option value="end">No fim da fila</option>
                              <option value="start">No começo da fila</option>
                            </select>
                          </div>
                          <div className="space-y-1">
                            <Label htmlFor={`fw-note-${item.id}`}>Observação (opcional)</Label>
                            <Input
                              id={`fw-note-${item.id}`}
                              value={forward.note}
                              maxLength={200}
                              onChange={e => setForward({ ...forward, note: e.target.value })}
                            />
                          </div>
                          <p className="md:col-span-2 text-xs text-muted-foreground">
                            A senha {item.ticketCode ?? ""} continua a mesma. No começo da fila ela ainda fica atrás de quem tem prioridade maior pela lei.
                          </p>
                          <div className="md:col-span-2 flex flex-wrap gap-2">
                            <Button size="sm" disabled={busy} onClick={() => sendForward(item.id)}>
                              {busy ? "Encaminhando..." : "Encaminhar"}
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => setForwarding(null)}>
                              Cancelar
                            </Button>
                          </div>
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
