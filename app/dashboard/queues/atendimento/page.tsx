"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { ReadonlyWrapper } from "@/components/readonly-wrapper"
import { ArrowRightLeft, Megaphone, UserX } from "lucide-react"
import { priorityLabel } from "@/lib/priority"
import {
  COUNTER_KEY,
  ForwardForm,
  QueueTabs,
  forwardBody,
  formatTime,
  personName,
  selectClass,
  sendJson,
  stepsTrail,
  useIsQueueManager,
  useQueueData,
  waitingMinutes,
  type QueueItem,
} from "@/components/queue/queue-shared"

// Tela do atendente (guichê, sala ou consultório): escolhe de qual serviço chamar,
// chama a próxima pela ordem da lei e resolve a senha que está com ele.
export default function AtendimentoPage() {
  const { userId, isManager } = useIsQueueManager()
  const { queue, services, professionals, myServiceIds, loaded, loadError, reload } = useQueueData(10000)
  const [counter, setCounter] = useState("")
  const [callServiceId, setCallServiceId] = useState("")
  const [forwarding, setForwarding] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState("")
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    setCounter(localStorage.getItem(COUNTER_KEY) || "")
    const timer = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(timer)
  }, [])

  function saveCounter(value: string) {
    setCounter(value)
    localStorage.setItem(COUNTER_KEY, value)
  }

  async function run(key: string, url: string, method: "POST" | "PATCH", body: unknown, fallback: string) {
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

  const myServices = services.filter((s) => myServiceIds.includes(s.id))
  const callServices = isManager ? services : myServices
  const inScope = (q: QueueItem) => !callServiceId || q.service?.id === callServiceId || q.targetUser?.id === userId
  const current = queue.filter((q) => q.status === "IN_PROGRESS" && q.attendant?.id === userId)
  const waiting = queue.filter((q) => q.status === "WAITING" && inScope(q))
  const forMe = waiting.filter((q) => q.targetUser?.id === userId).length

  const callNext = () =>
    run("next", "/api/queues/call-next", "POST", { counter, serviceId: callServiceId || null }, "Não foi possível chamar a próxima senha")
  const patch = (item: QueueItem, body: Record<string, unknown>, fallback: string) =>
    run(item.id, "/api/queues", "PATCH", { id: item.id, counter, ...body }, fallback)

  return (
    <div className="space-y-6">
      <QueueTabs />

      <div>
        <h1 className="text-3xl font-bold text-foreground">Atendimento</h1>
        <p className="text-muted-foreground">
          {isManager
            ? "Você pode chamar de qualquer serviço."
            : myServices.length > 0
              ? `Você atende ${myServices.map((s) => `${s.prefix} · ${s.name}`).join(", ")} e as senhas encaminhadas a você.`
              : "Você ainda não está em nenhum serviço, então atende a fila geral e as senhas encaminhadas a você. O administrador coloca você num serviço em Serviços da fila."}
        </p>
      </div>

      {(error || loadError) && (
        <Alert variant="destructive">
          <AlertDescription>{error || loadError}</AlertDescription>
        </Alert>
      )}

      <ReadonlyWrapper message="Você precisa estar vinculado a uma empresa para atender a fila.">
        <div className="grid grid-cols-1 xl:grid-cols-5 gap-6 items-start">
          <div className="space-y-6 xl:col-span-3">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Megaphone className="h-5 w-5" /> Chamar
                </CardTitle>
                <CardDescription>
                  {waiting.length === 0
                    ? "Ninguém aguardando para você agora."
                    : `${waiting.length} ${waiting.length === 1 ? "senha aguardando" : "senhas aguardando"}${forMe ? `, ${forMe} encaminhada${forMe === 1 ? "" : "s"} a você` : ""}. A próxima segue a ordem da lei.`}
                </CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                <div className="space-y-2">
                  <Label htmlFor="at-counter">Seu guichê ou sala</Label>
                  <Input id="at-counter" value={counter} maxLength={30} placeholder="Ex.: Guichê 2" onChange={(e) => saveCounter(e.target.value)} />
                </div>
                {callServices.length > 0 && (
                  <div className="space-y-2">
                    <Label htmlFor="at-service">Chamar de</Label>
                    <select id="at-service" className={selectClass} value={callServiceId} onChange={(e) => setCallServiceId(e.target.value)}>
                      <option value="">{isManager ? "Todos os serviços" : "Todos os meus"}</option>
                      {callServices.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.prefix} · {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <Button size="lg" className="h-14 text-lg sm:col-span-2" onClick={callNext} disabled={busy === "next" || waiting.length === 0}>
                  {busy === "next" ? "Chamando..." : "Chamar próxima"}
                </Button>
                {!counter && <p className="sm:col-span-2 text-xs text-muted-foreground">Preencha o guichê para o painel mostrar onde a pessoa deve ir.</p>}
              </CardContent>
            </Card>

            {current.map((item) => {
              const label = priorityLabel(item)
              const trail = stepsTrail(item)
              const isBusy = busy === item.id
              return (
                <Card key={item.id} className="border-primary">
                  <CardHeader>
                    <CardDescription>Em atendimento com você{item.counter ? ` · ${item.counter}` : ""}</CardDescription>
                    <CardTitle className="flex flex-wrap items-baseline gap-3">
                      <span className="text-5xl font-black tabular-nums text-primary">{item.ticketCode ?? "—"}</span>
                      <span className="text-xl">{personName(item)}</span>
                    </CardTitle>
                    <div className="flex flex-wrap gap-2">
                      {item.service && <Badge variant="outline">{item.service.name}</Badge>}
                      {label && <Badge variant={(item.priority ?? 0) >= 10 ? "destructive" : "secondary"}>{label}</Badge>}
                      {item.calledAt && <Badge variant="outline">Chamada às {formatTime(item.calledAt)}</Badge>}
                    </div>
                    {trail && <p className="text-xs text-muted-foreground">Etapas: {trail}</p>}
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="flex flex-wrap gap-2">
                      <Button disabled={isBusy} onClick={() => patch(item, { status: "DONE" }, "Não foi possível concluir")}>
                        Concluir
                      </Button>
                      <Button variant="outline" disabled={isBusy} onClick={() => setForwarding(forwarding === item.id ? null : item.id)}>
                        <ArrowRightLeft className="mr-2 h-4 w-4" /> Encaminhar
                      </Button>
                      {item.ticketCode && (
                        <Button variant="outline" disabled={isBusy} onClick={() => patch(item, { recall: true }, "Não foi possível chamar de novo")}>
                          Chamar de novo
                        </Button>
                      )}
                      <Button variant="outline" disabled={isBusy} onClick={() => patch(item, { status: "NO_SHOW" }, "Não foi possível marcar")}>
                        <UserX className="mr-2 h-4 w-4" /> Não compareceu
                      </Button>
                      <Button variant="ghost" disabled={isBusy} onClick={() => patch(item, { status: "WAITING" }, "Não foi possível devolver")}>
                        Devolver à fila
                      </Button>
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
                  </CardContent>
                </Card>
              )
            })}
          </div>

          <Card className="xl:col-span-2">
            <CardHeader>
              <CardTitle>Aguardando ({waiting.length})</CardTitle>
              <CardDescription>Na ordem em que serão chamadas. Atualiza sozinha a cada 10 segundos.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {!loaded ? (
                <p className="text-muted-foreground">Carregando...</p>
              ) : waiting.length === 0 ? (
                <p className="text-muted-foreground">Ninguém na fila.</p>
              ) : (
                waiting.map((item) => {
                  const label = priorityLabel(item)
                  return (
                    <div key={item.id} className="flex items-center justify-between gap-3 rounded-lg border p-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="w-16 shrink-0 text-xl font-black tabular-nums">{item.ticketCode ?? "—"}</span>
                        <div className="min-w-0">
                          <p className="truncate font-medium">{personName(item)}</p>
                          <p className="text-xs text-muted-foreground">
                            {waitingMinutes(item, now)} min{label ? ` · ${label}` : ""}
                            {item.service ? ` · ${item.service.prefix}` : ""}
                            {item.targetUser ? (item.targetUser.id === userId ? " · para você" : ` · para ${item.targetUser.name || "profissional"}`) : ""}
                          </p>
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy === item.id}
                        onClick={() => patch(item, { status: "IN_PROGRESS" }, "Não foi possível chamar")}
                      >
                        Chamar
                      </Button>
                    </div>
                  )
                })
              )}
            </CardContent>
          </Card>
        </div>
      </ReadonlyWrapper>
    </div>
  )
}
