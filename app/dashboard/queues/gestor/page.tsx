"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { ArrowRightLeft, ListOrdered, Settings } from "lucide-react"
import { priorityLabel } from "@/lib/priority"
import {
  ForwardForm,
  QueueTabs,
  STATUS_LABEL,
  STATUS_VARIANT,
  forwardBody,
  formatTime,
  personName,
  printTicket,
  sendJson,
  stepsTrail,
  useIsQueueManager,
  useQueueData,
  waitingMinutes,
  type QueueItem,
  type QueueStatus,
} from "@/components/queue/queue-shared"

const GROUPS: QueueStatus[] = ["IN_PROGRESS", "WAITING", "DONE", "NO_SHOW"]

// Tela do gestor (ADMIN/OWNER): vê todas as filas de uma vez, quanto tempo cada uma espera
// e quem está atendendo, e pode mexer em qualquer senha.
export default function GestorPage() {
  const { userId, isManager, ready } = useIsQueueManager()
  const { queue, services, professionals, loaded, loadError, reload } = useQueueData(10000)
  const [filter, setFilter] = useState("all")
  const [forwarding, setForwarding] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState("")
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(timer)
  }, [])

  if (ready && !isManager) {
    return (
      <div className="space-y-6">
        <QueueTabs />
        <Alert>
          <AlertDescription>Esta tela é do administrador. Use Recepção para emitir senhas ou Atendimento para chamar.</AlertDescription>
        </Alert>
      </div>
    )
  }

  async function run(key: string, url: string, method: "POST" | "PATCH" | "DELETE", body: unknown, fallback: string) {
    setBusy(key)
    setError("")
    try {
      const { ok, data } = await sendJson(url, method, body)
      if (!ok) setError(data.error || fallback)
      await reload()
      return ok
    } finally {
      setBusy(null)
    }
  }

  const patch = (item: QueueItem, body: Record<string, unknown>) =>
    run(item.id, "/api/queues", "PATCH", { id: item.id, ...body }, "Não foi possível atualizar")

  async function remove(item: QueueItem) {
    if (!confirm(`Remover a senha ${item.ticketCode ?? ""} da fila?`)) return
    await run(item.id, `/api/queues?id=${encodeURIComponent(item.id)}`, "DELETE", undefined, "Não foi possível remover")
  }

  const lanes = [
    ...services.map((s) => ({ id: s.id, prefix: s.prefix, name: s.name })),
    { id: "general", prefix: "A / P", name: "Fila geral" },
  ]
  const inLane = (q: QueueItem, id: string) => (id === "general" ? !q.service : q.service?.id === id)
  const shown = queue.filter((q) => filter === "all" || inLane(q, filter))

  return (
    <div className="space-y-6">
      <QueueTabs />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Gestor da fila</h1>
          <p className="text-muted-foreground">Todas as filas de hoje. Atualiza sozinha a cada 10 segundos.</p>
        </div>
        <Button asChild variant="outline">
          <Link href="/dashboard/services">
            <Settings className="mr-2 h-4 w-4" /> Serviços e atendentes
          </Link>
        </Button>
      </div>

      {(error || loadError) && (
        <Alert variant="destructive">
          <AlertDescription>{error || loadError}</AlertDescription>
        </Alert>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {lanes.map((lane) => {
          const items = queue.filter((q) => inLane(q, lane.id))
          const waiting = items.filter((q) => q.status === "WAITING")
          const serving = items.filter((q) => q.status === "IN_PROGRESS")
          const longest = waiting.reduce((max, q) => Math.max(max, waitingMinutes(q, now)), 0)
          if (lane.id === "general" && items.length === 0 && services.length > 0) return null
          return (
            <button
              key={lane.id}
              type="button"
              onClick={() => setFilter(filter === lane.id ? "all" : lane.id)}
              className={`rounded-xl border-2 p-4 text-left transition-colors ${
                filter === lane.id ? "border-primary bg-cyan-50" : "border-border bg-card hover:border-cyan-300"
              }`}
            >
              <p className="text-2xl font-black text-primary">{lane.prefix}</p>
              <p className="font-semibold text-foreground">{lane.name}</p>
              <p className="mt-2 text-sm text-muted-foreground">
                {waiting.length} aguardando · {serving.length} em atendimento
              </p>
              <p className="text-xs text-muted-foreground">{waiting.length > 0 ? `Espera mais longa: ${longest} min` : "Sem espera"}</p>
            </button>
          )
        })}
      </div>

      {!loaded ? (
        <p className="text-muted-foreground">Carregando fila...</p>
      ) : shown.length === 0 ? (
        <Card>
          <CardContent className="py-10 flex flex-col items-center text-muted-foreground">
            <ListOrdered className="h-10 w-10 mb-2" />
            Nenhuma senha {filter === "all" ? "hoje" : "nesta fila"}.
          </CardContent>
        </Card>
      ) : (
        GROUPS.map((status) => {
          const items = shown.filter((q) => q.status === status)
          if (items.length === 0) return null
          return (
            <Card key={status}>
              <CardHeader>
                <CardTitle>
                  {STATUS_LABEL[status]} ({items.length})
                </CardTitle>
                {status === "WAITING" && <CardDescription>Na ordem da lei: urgência, idosos 80+, demais prioridades, doadores de sangue e depois os demais.</CardDescription>}
              </CardHeader>
              <CardContent className="space-y-3">
                {items.map((item) => {
                  const label = priorityLabel(item)
                  const trail = stepsTrail(item)
                  const isBusy = busy === item.id
                  const open = item.status === "WAITING" || item.status === "IN_PROGRESS"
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
                              {label && <Badge variant={(item.priority ?? 0) >= 10 ? "destructive" : "secondary"}>{label}</Badge>}
                              {item.targetUser && <Badge variant="outline">Para {item.targetUser.id === userId ? "você" : item.targetUser.name || "profissional"}</Badge>}
                            </div>
                            <p className="text-xs text-muted-foreground">
                              Chegou às {formatTime(item.createdAt)}
                              {item.status === "WAITING" ? ` · esperando há ${waitingMinutes(item, now)} min` : ""}
                              {item.attendant ? ` · com ${item.attendant.name || "atendente"}` : ""}
                              {item.counter ? ` (${item.counter})` : ""}
                            </p>
                            {trail && <p className="text-xs text-muted-foreground">Etapas: {trail}</p>}
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {item.status === "WAITING" && (
                            <Button size="sm" disabled={isBusy} onClick={() => patch(item, { status: "IN_PROGRESS" })}>
                              Chamar
                            </Button>
                          )}
                          {item.status === "IN_PROGRESS" && (
                            <Button size="sm" disabled={isBusy} onClick={() => patch(item, { status: "DONE" })}>
                              Concluir
                            </Button>
                          )}
                          {(item.status === "IN_PROGRESS" || item.status === "NO_SHOW") && (
                            <Button size="sm" variant="outline" disabled={isBusy} onClick={() => patch(item, { status: "WAITING" })}>
                              Devolver à fila
                            </Button>
                          )}
                          {open && (
                            <Button size="sm" variant="outline" disabled={isBusy} onClick={() => setForwarding(forwarding === item.id ? null : item.id)}>
                              <ArrowRightLeft className="mr-1 h-4 w-4" /> Encaminhar
                            </Button>
                          )}
                          {item.status === "WAITING" && item.ticketCode && (
                            <Button size="sm" variant="ghost" disabled={isBusy} onClick={() => printTicket(item)}>
                              Imprimir
                            </Button>
                          )}
                          {open && (
                            <Button size="sm" variant="ghost" disabled={isBusy} onClick={() => remove(item)}>
                              Remover
                            </Button>
                          )}
                        </div>
                      </div>
                      {forwarding === item.id && (
                        <ForwardForm
                          item={item}
                          services={services}
                          professionals={professionals}
                          busy={isBusy}
                          onCancel={() => setForwarding(null)}
                          onSend={async (draft) => {
                            const ok = await run(item.id, "/api/queues/forward", "POST", forwardBody(item.id, draft), "Não foi possível encaminhar")
                            if (ok) setForwarding(null)
                          }}
                        />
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
