"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useSession } from "next-auth/react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { MonitorPlay } from "lucide-react"
import { priorityLabel } from "@/lib/priority"

// Peças comuns às três telas da fila (recepção, atendimento e gestor), no modelo dos
// sistemas de senha de mercado: a recepção emite, o atendente chama e o gestor acompanha.

export type QueueStatus = "WAITING" | "CALLED" | "IN_PROGRESS" | "DONE" | "NO_SHOW"

export interface Person {
  id: string
  name: string | null
}

export interface ServiceOption {
  id: string
  name: string
  prefix: string
  isActive: boolean
  attendants: Person[]
}

export interface QueueStep {
  id: string
  action: "CREATED" | "CALLED" | "STARTED" | "FORWARDED" | "DONE" | "NO_SHOW"
  createdAt: string
  note: string | null
  service: { prefix: string; name: string } | null
  targetUser: { name: string | null } | null
  actor: { name: string | null } | null
}

export interface QueueItem {
  id: string
  status: QueueStatus
  priority: number | null
  priorityReason: string | null
  createdAt: string
  queuedAt?: string | null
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

export const STATUS_LABEL: Record<QueueStatus, string> = {
  WAITING: "Aguardando",
  CALLED: "Chamada",
  IN_PROGRESS: "Em atendimento",
  DONE: "Encerrado",
  NO_SHOW: "Não compareceu",
}

export const STATUS_VARIANT: Record<QueueStatus, "secondary" | "default" | "outline" | "destructive"> = {
  WAITING: "secondary",
  CALLED: "default",
  IN_PROGRESS: "default",
  DONE: "outline",
  NO_SHOW: "destructive",
}

export const COUNTER_KEY = "attendancehub.counter"
export const DESK_KEY = "attendancehub.desk"

/** Guichê aberto neste navegador: onde a pessoa atende e quais serviços está chamando. */
export interface Desk {
  /** Local cadastrado pelo gestor (quando a empresa tem locais). Sem id = digitado neste navegador. */
  id?: string
  label: string
  serviceIds: string[]
}

/** Local de atendimento cadastrado pelo gestor, como a API devolve. */
export interface DeskOption {
  id: string
  name: string
  isActive: boolean
  openBy: { id: string; name: string | null } | null
  serviceIds: string[]
  mine: boolean
}

export function loadDesk(): Desk | null {
  try {
    const raw = localStorage.getItem(DESK_KEY)
    if (!raw) return null
    const desk = JSON.parse(raw) as Desk
    return desk && typeof desk.label === "string" && desk.label ? { label: desk.label, serviceIds: desk.serviceIds || [] } : null
  } catch {
    return null
  }
}

export function saveDesk(desk: Desk | null) {
  if (desk) {
    localStorage.setItem(DESK_KEY, JSON.stringify(desk))
    localStorage.setItem(COUNTER_KEY, desk.label)
  } else localStorage.removeItem(DESK_KEY)
}

export const selectClass = "w-full h-10 rounded-md border border-input bg-background px-3 text-sm"

export function formatTime(value: string) {
  return new Date(value).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
}

export function personName(item: QueueItem) {
  return item.customer?.name || item.visitorName || "Sem nome"
}

/** Minutos desde que a senha entrou na fila atual. */
export function waitingMinutes(item: QueueItem, now = Date.now()) {
  const since = new Date(item.queuedAt || item.createdAt).getTime()
  return Math.max(0, Math.floor((now - since) / 60000))
}

// Caminho da senha entre as etapas, ex.: "TR → PS → Dra. Ana".
export function stepsTrail(item: QueueItem): string | null {
  const stops = (item.steps || [])
    .filter((s) => s.action === "CREATED" || s.action === "FORWARDED")
    .map((s) => [s.service?.prefix, s.targetUser?.name].filter(Boolean).join(" · ") || "Geral")
  return stops.length > 1 ? stops.join(" → ") : null
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)
}

// Abre uma janela pequena só com a senha, no tamanho de uma impressora de cupom.
export function printTicket(item: QueueItem) {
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

export async function sendJson(url: string, method: "POST" | "PATCH" | "DELETE", body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  return { ok: res.ok, data }
}

/** Fila, serviços e profissionais, atualizados sozinhos enquanto a aba está aberta. */
export function useQueueData(intervalMs = 10000) {
  const [queue, setQueue] = useState<QueueItem[]>([])
  const [services, setServices] = useState<ServiceOption[]>([])
  const [professionals, setProfessionals] = useState<Person[]>([])
  const [myServiceIds, setMyServiceIds] = useState<string[]>([])
  const [waitingByService, setWaitingByService] = useState<Record<string, number>>({})
  const [loaded, setLoaded] = useState(false)
  const [loadError, setLoadError] = useState("")

  const loadServices = useCallback(() => {
    fetch("/api/services", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { services: [], professionals: [] }))
      .then((data: { services?: ServiceOption[]; professionals?: Person[]; waitingByService?: Record<string, number> }) => {
        setServices((data.services || []).filter((s) => s.isActive))
        setProfessionals(data.professionals || [])
        setWaitingByService(data.waitingByService || {})
      })
      .catch(() => {})
  }, [])

  const reload = useCallback(async () => {
    loadServices()
    try {
      const res = await fetch("/api/queues", { cache: "no-store" })
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        setQueue(data.queue || [])
        setMyServiceIds(data.myServiceIds || [])
        setLoadError("")
      } else setLoadError(data.error || "Não foi possível carregar a fila")
    } catch {
      setLoadError("Não foi possível carregar a fila")
    } finally {
      setLoaded(true)
    }
  }, [loadServices])

  useEffect(() => {
    reload()
  }, [reload])

  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") reload()
    }, intervalMs)
    return () => clearInterval(timer)
  }, [reload, intervalMs])

  // Mostra na hora a senha que a ação devolveu, sem esperar a próxima atualização da lista.
  const applyItem = useCallback((item: QueueItem | null | undefined) => {
    if (!item?.id) return
    setQueue((list) => (list.some((q) => q.id === item.id) ? list.map((q) => (q.id === item.id ? item : q)) : [...list, item]))
  }, [])

  return { queue, services, professionals, myServiceIds, waitingByService, loaded, loadError, reload, applyItem }
}

export function useIsQueueManager() {
  const { data: session } = useSession()
  const role = session?.user?.role
  return { userId: session?.user?.id, isManager: role === "ADMIN" || role === "OWNER", ready: !!session }
}

// Abas no topo das telas da fila: cada papel tem a sua tela.
export function QueueTabs() {
  const pathname = usePathname()
  const { isManager } = useIsQueueManager()
  const tabs = [
    { href: "/dashboard/queues/recepcao", label: "Recepção", hint: "Emitir senha" },
    { href: "/dashboard/queues/atendimento", label: "Atendimento", hint: "Chamar e atender" },
    ...(isManager ? [{ href: "/dashboard/queues/gestor", label: "Gestor", hint: "Ver todas as filas" }] : []),
  ]
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <nav className="inline-flex flex-wrap gap-1 rounded-lg border bg-muted p-1" aria-label="Telas da fila">
        {tabs.map((t) => {
          const active = pathname === t.href
          return (
            <Link
              key={t.href}
              href={t.href}
              className={`rounded-md px-4 py-2 text-sm transition-colors ${
                active ? "bg-primary text-primary-foreground shadow" : "text-foreground hover:bg-background"
              }`}
            >
              <span className="font-semibold">{t.label}</span>
              <span className={`ml-2 hidden sm:inline text-xs ${active ? "opacity-90" : "text-muted-foreground"}`}>{t.hint}</span>
            </Link>
          )
        })}
      </nav>
      <Button asChild variant="outline">
        <Link href="/painel" target="_blank">
          <MonitorPlay className="mr-2 h-4 w-4" /> Painel da TV
        </Link>
      </Button>
    </div>
  )
}

export interface ForwardDraft {
  serviceId: string
  targetUserId: string
  position: "start" | "end"
  note: string
}

export const EMPTY_FORWARD: ForwardDraft = { serviceId: "", targetUserId: "", position: "end", note: "" }

// Formulário de encaminhamento: a senha mantém o mesmo código e vai para outro serviço ou profissional.
export function ForwardForm({
  item,
  services,
  professionals,
  busy,
  onSend,
  onCancel,
}: {
  item: QueueItem
  services: ServiceOption[]
  professionals: Person[]
  busy: boolean
  onSend: (draft: ForwardDraft) => void
  onCancel: () => void
}) {
  const [draft, setDraft] = useState<ForwardDraft>(EMPTY_FORWARD)
  const service = services.find((s) => s.id === draft.serviceId)
  // Ao escolher um serviço, a lista mostra quem atende nele.
  const people = service && service.attendants.length > 0 ? service.attendants : professionals
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 rounded-md border bg-muted/40 p-3">
      <div className="space-y-1">
        <Label htmlFor={`fw-service-${item.id}`}>Para o serviço</Label>
        <select
          id={`fw-service-${item.id}`}
          className={selectClass}
          value={draft.serviceId}
          onChange={(e) => setDraft({ ...draft, serviceId: e.target.value, targetUserId: "" })}
        >
          <option value="">Fila geral / só o profissional</option>
          {services.map((s) => (
            <option key={s.id} value={s.id}>
              {s.prefix} · {s.name}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1">
        <Label htmlFor={`fw-user-${item.id}`}>Para o profissional (opcional)</Label>
        <select
          id={`fw-user-${item.id}`}
          className={selectClass}
          value={draft.targetUserId}
          onChange={(e) => setDraft({ ...draft, targetUserId: e.target.value })}
        >
          <option value="">Qualquer um do serviço</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name || "Sem nome"}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1">
        <Label htmlFor={`fw-position-${item.id}`}>Posição na fila</Label>
        <select
          id={`fw-position-${item.id}`}
          className={selectClass}
          value={draft.position}
          onChange={(e) => setDraft({ ...draft, position: e.target.value as "start" | "end" })}
        >
          <option value="end">No fim da fila</option>
          <option value="start">No começo da fila</option>
        </select>
      </div>
      <div className="space-y-1">
        <Label htmlFor={`fw-note-${item.id}`}>Observação (opcional)</Label>
        <Input
          id={`fw-note-${item.id}`}
          value={draft.note}
          maxLength={200}
          onChange={(e) => setDraft({ ...draft, note: e.target.value })}
        />
      </div>
      <p className="md:col-span-2 text-xs text-muted-foreground">
        A senha {item.ticketCode ?? ""} continua a mesma. No começo da fila ela ainda fica atrás de quem tem prioridade maior pela lei.
      </p>
      <div className="md:col-span-2 flex flex-wrap gap-2">
        <Button size="sm" disabled={busy} onClick={() => onSend(draft)}>
          {busy ? "Encaminhando..." : "Encaminhar"}
        </Button>
        <Button size="sm" variant="outline" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </div>
  )
}

export function forwardBody(id: string, draft: ForwardDraft) {
  return {
    id,
    serviceId: draft.serviceId || null,
    targetUserId: draft.targetUserId || null,
    position: draft.position,
    note: draft.note || null,
  }
}
