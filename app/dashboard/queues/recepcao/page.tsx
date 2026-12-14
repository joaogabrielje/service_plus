"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { ReadonlyWrapper } from "@/components/readonly-wrapper"
import { CheckCircle2, Printer } from "lucide-react"
import { PRIORITY_REASONS, SELECTABLE_REASONS, type PriorityReasonKey } from "@/lib/priority"
import {
  QueueTabs,
  printTicket,
  personName,
  selectClass,
  sendJson,
  useIsQueueManager,
  useQueueData,
  type QueueItem,
} from "@/components/queue/queue-shared"

interface CustomerOption {
  id: string
  name: string
}

const GENERAL = "geral"

// Tela da recepção (ou totem): como nos sistemas de mercado, quem recebe a pessoa escolhe
// o serviço, diz se ela tem prioridade pela lei e entrega a senha. Não chama ninguém.
export default function RecepcaoPage() {
  const { isManager } = useIsQueueManager()
  const { services, waitingByService, loaded, reload } = useQueueData(15000)
  const [customers, setCustomers] = useState<CustomerOption[]>([])
  const [serviceId, setServiceId] = useState<string | null>(null)
  const [isPriority, setIsPriority] = useState(false)
  const [reason, setReason] = useState<PriorityReasonKey>("NORMAL")
  const [customerId, setCustomerId] = useState("")
  const [visitorName, setVisitorName] = useState("")
  const [issued, setIssued] = useState<QueueItem | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    fetch("/api/customers")
      .then((res) => (res.ok ? res.json() : { customers: [] }))
      .then((data) => setCustomers(data.customers || []))
      .catch(() => {})
  }, [])

  // Sem serviços cadastrados, a única opção é a fila geral; já vem marcada.
  useEffect(() => {
    if (loaded && services.length === 0) setServiceId(GENERAL)
  }, [loaded, services.length])

  const waitingBy = (id: string | null) => waitingByService[id ?? "geral"] ?? 0

  const priorityReasons = SELECTABLE_REASONS.filter((k) => k !== "NORMAL")
  const chosen = isPriority ? reason : "NORMAL"
  const ready = serviceId !== null && (!isPriority || reason !== "NORMAL")
  const hint = isPriority && reason !== "NORMAL" ? ((PRIORITY_REASONS[reason] as { hint?: string }).hint ?? null) : null

  function reset() {
    setServiceId(services.length === 0 ? GENERAL : null)
    setIsPriority(false)
    setReason("NORMAL")
    setCustomerId("")
    setVisitorName("")
  }

  async function issue() {
    if (!ready) return
    setBusy(true)
    setError("")
    try {
      const { ok, data } = await sendJson("/api/queues", "POST", {
        customerId: customerId || null,
        visitorName: customerId ? null : visitorName || null,
        priorityReason: chosen,
        serviceId: serviceId === GENERAL ? null : serviceId,
      })
      if (!ok) {
        setError(data.error || "Não foi possível emitir a senha")
        return
      }
      setIssued(data.item)
      reset()
      reload()
    } finally {
      setBusy(false)
    }
  }

  const tile = (active: boolean) =>
    `flex flex-col items-start rounded-xl border-2 p-4 text-left transition-colors ${
      active ? "border-primary bg-cyan-50" : "border-border bg-card hover:border-cyan-300"
    }`

  return (
    <div className="space-y-6">
      <QueueTabs />

      <div>
        <h1 className="text-3xl font-bold text-foreground">Recepção</h1>
        <p className="text-muted-foreground">Escolha o serviço, diga se a pessoa tem prioridade e entregue a senha. Ela espera a chamada no painel da TV.</p>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {issued?.ticketCode && (
        <Card className="border-primary">
          <CardContent className="flex flex-wrap items-center justify-between gap-4 py-6">
            <div className="flex items-center gap-4">
              <CheckCircle2 className="h-10 w-10 text-primary" />
              <div>
                <p className="text-sm text-muted-foreground">
                  Senha emitida{issued.service ? ` para ${issued.service.name}` : " na fila geral"}
                  {issued.customer || issued.visitorName ? ` · ${personName(issued)}` : ""}
                </p>
                <p className="text-6xl font-black tabular-nums text-primary">{issued.ticketCode}</p>
              </div>
            </div>
            <div className="flex gap-2">
              <Button size="lg" onClick={() => printTicket(issued)}>
                <Printer className="mr-2 h-5 w-5" /> Imprimir
              </Button>
              <Button size="lg" variant="outline" onClick={() => setIssued(null)}>
                Próxima pessoa
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <ReadonlyWrapper message="Você precisa estar vinculado a uma empresa para emitir senhas.">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>1. Qual serviço?</CardTitle>
              <CardDescription>
                {services.length === 0
                  ? "Ainda não há serviços cadastrados, então a senha vai para a fila geral (A ou P)."
                  : "O número da senha começa com a sigla do serviço."}
                {services.length === 0 && isManager && (
                  <>
                    {" "}
                    <Link href="/dashboard/services" className="underline">
                      Cadastrar serviços
                    </Link>
                  </>
                )}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {services.map((s) => (
                <button key={s.id} type="button" className={tile(serviceId === s.id)} onClick={() => setServiceId(s.id)}>
                  <span className="text-3xl font-black text-primary">{s.prefix}</span>
                  <span className="text-lg font-semibold text-foreground">{s.name}</span>
                  <span className="text-xs text-muted-foreground">{waitingBy(s.id)} aguardando</span>
                </button>
              ))}
              {(services.length === 0 || isManager) && (
                <button type="button" className={tile(serviceId === GENERAL)} onClick={() => setServiceId(GENERAL)}>
                  <span className="text-3xl font-black text-primary">A / P</span>
                  <span className="text-lg font-semibold text-foreground">Fila geral</span>
                  <span className="text-xs text-muted-foreground">{waitingBy(null)} aguardando</span>
                </button>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>2. Tem prioridade?</CardTitle>
              <CardDescription>
                Pela Lei 10.048/2000 e pelo Estatuto da Pessoa Idosa. O acompanhante é atendido junto com a pessoa prioritária.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <button type="button" className={tile(!isPriority)} onClick={() => { setIsPriority(false); setReason("NORMAL") }}>
                  <span className="text-lg font-semibold text-foreground">Não, normal</span>
                </button>
                <button type="button" className={tile(isPriority)} onClick={() => setIsPriority(true)}>
                  <span className="text-lg font-semibold text-foreground">Sim, prioridade</span>
                </button>
              </div>
              {isPriority && (
                <div className="flex flex-wrap gap-2">
                  {priorityReasons.map((key) => (
                    <Button
                      key={key}
                      type="button"
                      variant={reason === key ? "default" : "outline"}
                      onClick={() => setReason(key)}
                    >
                      {PRIORITY_REASONS[key].label}
                    </Button>
                  ))}
                </div>
              )}
              {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>3. Nome (opcional)</CardTitle>
              <CardDescription>Só a equipe vê o nome. O painel da TV mostra apenas a senha.</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="rc-customer">Cliente cadastrado</Label>
                <select id="rc-customer" className={selectClass} value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                  <option value="">Nenhum</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="rc-name">Ou nome</Label>
                <Input
                  id="rc-name"
                  value={visitorName}
                  maxLength={120}
                  disabled={!!customerId}
                  placeholder="Opcional"
                  onChange={(e) => setVisitorName(e.target.value)}
                />
              </div>
            </CardContent>
          </Card>

          <Button size="lg" className="h-14 w-full text-lg" disabled={!ready || busy} onClick={issue}>
            {busy ? "Emitindo..." : !serviceId ? "Escolha o serviço" : isPriority && reason === "NORMAL" ? "Escolha o motivo da prioridade" : "Emitir senha"}
          </Button>
        </div>
      </ReadonlyWrapper>
    </div>
  )
}
