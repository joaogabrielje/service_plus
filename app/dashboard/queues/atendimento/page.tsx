"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { ReadonlyWrapper } from "@/components/readonly-wrapper"
import { ArrowRightLeft, DoorClosed, DoorOpen, Megaphone, Play, UserX } from "lucide-react"
import Link from "next/link"
import { priorityLabel } from "@/lib/priority"
import { DESK_KINDS as DESK_KIND_LIST } from "@/lib/desks-shared"
import {
  COUNTER_KEY,
  ForwardForm,
  QueueTabs,
  forwardBody,
  formatTime,
  loadDesk,
  personName,
  saveDesk,
  selectClass,
  sendJson,
  stepsTrail,
  useIsQueueManager,
  useQueueData,
  waitingMinutes,
  type Desk,
  type DeskOption,
  type QueueItem,
} from "@/components/queue/queue-shared"

const DESK_KINDS: readonly string[] = DESK_KIND_LIST

// Tela do atendente, no padrão dos sistemas de senha (SGA Livre, Qmatic, Wavetec, Q-Flow):
// 1) abre o guichê escolhendo um dos locais que o gestor cadastrou e os serviços que vai atender
//    (cada local fica com uma pessoa por vez);
// 2) chama a próxima, que aparece no painel; pode chamar de novo;
// 3) quando a pessoa chega, inicia o atendimento, ou marca que ela não compareceu;
// 4) encerra, ou encaminha para outro serviço ou profissional.
export default function AtendimentoPage() {
  const { userId, isManager } = useIsQueueManager()
  const { queue, services, professionals, myServiceIds, loaded, loadError, reload, applyItem } = useQueueData(5000)
  const [desk, setDesk] = useState<Desk | null>(null)
  const [deskReady, setDeskReady] = useState(false)
  // Locais cadastrados pelo gestor. Com locais, o atendente escolhe da lista; sem, digita (modo antigo).
  const [desks, setDesks] = useState<DeskOption[]>([])
  const [deskId, setDeskId] = useState("")
  const [kind, setKind] = useState(DESK_KINDS[0])
  const [number, setNumber] = useState("")
  const [picked, setPicked] = useState<string[]>([])
  const [forwarding, setForwarding] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState("")
  const [now, setNow] = useState(() => Date.now())

  const loadDesks = useCallback(async () => {
    const res = await fetch("/api/desks", { cache: "no-store" }).catch(() => null)
    const data = res ? await res.json().catch(() => ({})) : {}
    const list: DeskOption[] = (res?.ok ? data.desks || [] : []).filter((d: DeskOption) => d.isActive)
    setDesks(list)
    if (list.length > 0) {
      // O servidor é quem sabe qual local está aberto com esta pessoa (o gestor pode ter liberado).
      const mineDesk = list.find((d) => d.mine)
      setDesk(mineDesk ? { id: mineDesk.id, label: mineDesk.name, serviceIds: mineDesk.serviceIds } : null)
    } else {
      setDesk(loadDesk())
    }
    setDeskReady(true)
  }, [])

  useEffect(() => {
    loadDesks()
    // Sugere o último guichê usado (quando ainda não há locais cadastrados).
    const last = localStorage.getItem(COUNTER_KEY) || ""
    const match = last.match(/^(\S+)\s+(.+)$/)
    if (match && DESK_KINDS.includes(match[1])) {
      setKind(match[1])
      setNumber(match[2])
    }
    const timer = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(timer)
  }, [loadDesks])

  const myServices = services.filter((s) => myServiceIds.includes(s.id))
  const deskServices = isManager ? services : myServices
  const usesDesks = desks.length > 0
  const freeDesks = desks.filter((d) => !d.openBy || d.mine)

  // Sugere o primeiro local livre.
  useEffect(() => {
    if (!deskId && freeDesks.length > 0) setDeskId(freeDesks[0].id)
  }, [deskId, freeDesks])

  // Ao abrir o guichê, vêm marcados todos os serviços da pessoa.
  const prefilled = useRef(false)
  useEffect(() => {
    if (prefilled.current || deskServices.length === 0) return
    prefilled.current = true
    setPicked(deskServices.map((s) => s.id))
  }, [deskServices])

  async function openDesk() {
    const serviceIds = picked.filter((id) => deskServices.some((s) => s.id === id))
    setError("")
    if (usesDesks) {
      if (!deskId) {
        setError("Escolha o local onde vai atender")
        return
      }
      setBusy("desk")
      try {
        const { ok, data } = await sendJson("/api/desks/open", "POST", { deskId, serviceIds })
        if (!ok) setError(data.error || "Não foi possível abrir o guichê")
        else {
          localStorage.setItem(COUNTER_KEY, data.desk.name)
          setDesk({ id: data.desk.id, label: data.desk.name, serviceIds: data.desk.serviceIds })
        }
        await loadDesks()
      } finally {
        setBusy(null)
      }
      return
    }
    const label = `${kind} ${number.trim()}`.trim()
    if (!number.trim()) {
      setError("Informe o número ou nome do guichê")
      return
    }
    const next = { label, serviceIds }
    saveDesk(next)
    setDesk(next)
  }

  async function closeDesk() {
    if (desk?.id) {
      setBusy("desk")
      try {
        const { ok, data } = await sendJson("/api/desks/close", "POST", {})
        if (!ok) {
          setError(data.error || "Não foi possível fechar o guichê")
          return
        }
      } finally {
        setBusy(null)
      }
      setDesk(null)
      loadDesks()
      return
    }
    saveDesk(null)
    setDesk(null)
  }

  async function run(key: string, url: string, method: "POST" | "PATCH", body: unknown, fallback: string) {
    setBusy(key)
    setError("")
    try {
      const { ok, data } = await sendJson(url, method, body)
      if (!ok) {
        setError(data.error || fallback)
        // O gestor pode ter liberado o local: confere de novo.
        if (data.error === "Abra um guichê antes de chamar") loadDesks()
      }
      // A tela mostra na hora o que a ação devolveu; a lista completa vem logo depois.
      if (ok) applyItem(data.item)
      reload()
      return ok
    } finally {
      setBusy(null)
    }
  }

  const open = desk?.serviceIds ?? []
  // Senhas que este guichê chama: dos serviços abertos (ou todos os meus) e as encaminhadas a mim.
  const inScope = (q: QueueItem) =>
    q.targetUser?.id === userId || (!q.targetUser && (open.length === 0 || (!!q.service && open.includes(q.service.id))))
  const mine = queue.filter((q) => (q.status === "CALLED" || q.status === "IN_PROGRESS") && q.attendant?.id === userId)
  const waiting = queue.filter((q) => q.status === "WAITING" && inScope(q))
  const forMe = waiting.filter((q) => q.targetUser?.id === userId).length
  const openNames = deskServices.filter((s) => open.includes(s.id)).map((s) => s.prefix)

  const callNext = () =>
    run(
      "next",
      "/api/queues/call-next",
      "POST",
      desk?.id ? {} : { counter: desk?.label, serviceIds: open.length > 0 ? open : undefined },
      "Não foi possível chamar a próxima senha",
    )
  const patch = (item: QueueItem, body: Record<string, unknown>, fallback: string) =>
    run(item.id, "/api/queues", "PATCH", { id: item.id, ...(desk?.id ? {} : { counter: desk?.label }), ...body }, fallback)

  return (
    <div className="space-y-6">
      <QueueTabs />

      <div>
        <h1 className="text-3xl font-bold text-foreground">Atendimento</h1>
        <p className="text-muted-foreground">
          Abra o guichê, chame a próxima senha e, quando a pessoa chegar, inicie o atendimento.
        </p>
      </div>

      {(error || loadError) && (
        <Alert variant="destructive">
          <AlertDescription>{error || loadError}</AlertDescription>
        </Alert>
      )}

      <ReadonlyWrapper message="Você precisa estar vinculado a uma empresa para atender a fila.">
        {!deskReady ? null : !desk ? (
          <Card className="max-w-2xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <DoorOpen className="h-5 w-5" /> Abrir guichê
              </CardTitle>
              <CardDescription>Diga onde você está atendendo. O painel da TV mostra esse nome quando chamar a senha.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {usesDesks ? (
                <div className="space-y-2">
                  <Label htmlFor="desk-pick">Local</Label>
                  <select id="desk-pick" className={selectClass} value={deskId} onChange={(e) => setDeskId(e.target.value)}>
                    {desks.map((d) => (
                      <option key={d.id} value={d.id} disabled={!!d.openBy && !d.mine}>
                        {d.name}
                        {d.openBy && !d.mine ? ` (aberto por ${d.openBy.name || "outra pessoa"})` : ""}
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-muted-foreground">
                    {freeDesks.length === 0
                      ? "Todos os locais estão abertos. Peça ao gestor para liberar um ou cadastrar outro."
                      : "Os locais são cadastrados pelo gestor. Um local aberto por outra pessoa não pode ser escolhido."}
                  </p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="desk-kind">Local</Label>
                      <select id="desk-kind" className={selectClass} value={kind} onChange={(e) => setKind(e.target.value)}>
                        {DESK_KINDS.map((k) => (
                          <option key={k} value={k}>
                            {k}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="desk-number">Número ou nome</Label>
                      <Input id="desk-number" value={number} maxLength={20} placeholder="Ex.: 2" onChange={(e) => setNumber(e.target.value)} />
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {isManager ? (
                      <>
                        Para cada um escolher só entre os locais certos, cadastre os locais em{" "}
                        <Link href="/dashboard/services" className="underline">
                          Serviços da fila
                        </Link>
                        .
                      </>
                    ) : (
                      "Quando o gestor cadastrar os locais, você vai escolher da lista."
                    )}
                  </p>
                </>
              )}
              {deskServices.length > 0 ? (
                <div className="space-y-2">
                  <Label>Serviços que vai atender</Label>
                  <div className="flex flex-wrap gap-2">
                    {deskServices.map((s) => {
                      const on = picked.includes(s.id)
                      return (
                        <Button
                          key={s.id}
                          type="button"
                          variant={on ? "default" : "outline"}
                          onClick={() => setPicked(on ? picked.filter((id) => id !== s.id) : [...picked, s.id])}
                        >
                          {s.prefix} · {s.name}
                        </Button>
                      )
                    })}
                  </div>
                  <p className="text-xs text-muted-foreground">Senhas encaminhadas direto a você chegam sempre.</p>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Você ainda não está em nenhum serviço, então atende a fila geral (A e P). O administrador coloca você num serviço em Serviços da fila.
                </p>
              )}
              <Button size="lg" className="w-full" onClick={openDesk} disabled={busy === "desk" || (usesDesks && freeDesks.length === 0)}>
                {busy === "desk" ? "Abrindo..." : "Abrir guichê"}
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-5 gap-6 items-start">
            <div className="space-y-6 xl:col-span-3">
              <Card>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
                  <div className="flex items-center gap-3">
                    <DoorOpen className="h-6 w-6 text-primary" />
                    <div>
                      <p className="text-lg font-semibold">{desk.label} aberto</p>
                      <p className="text-sm text-muted-foreground">
                        {openNames.length > 0 ? `Atendendo ${openNames.join(", ")}` : deskServices.length > 0 ? "Atendendo todos os seus serviços" : "Atendendo a fila geral"}
                        {" e as senhas encaminhadas a você"}
                      </p>
                    </div>
                  </div>
                  <Button variant="outline" onClick={closeDesk} disabled={mine.length > 0 || busy === "desk"} title={mine.length > 0 ? "Encerre a senha atual antes" : undefined}>
                    <DoorClosed className="mr-2 h-4 w-4" /> Fechar guichê
                  </Button>
                </CardContent>
              </Card>

              {mine.length === 0 ? (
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
                  <CardContent>
                    <Button size="lg" className="h-16 w-full text-xl" onClick={callNext} disabled={busy === "next"}>
                      {busy === "next" ? "Chamando..." : "Chamar próxima"}
                    </Button>
                  </CardContent>
                </Card>
              ) : (
                mine.map((item) => {
                  const label = priorityLabel(item)
                  const trail = stepsTrail(item)
                  const isBusy = busy === item.id
                  const calledOnly = item.status === "CALLED"
                  return (
                    <Card key={item.id} className="border-primary">
                      <CardHeader>
                        <CardDescription>
                          {calledOnly
                            ? `Chamada no painel${item.calledAt ? ` às ${formatTime(item.calledAt)}` : ""}. Aguardando a pessoa chegar.`
                            : `Em atendimento com você${item.counter ? ` · ${item.counter}` : ""}`}
                        </CardDescription>
                        <CardTitle className="flex flex-wrap items-baseline gap-3">
                          <span className="text-5xl font-black tabular-nums text-primary">{item.ticketCode ?? "—"}</span>
                          <span className="text-xl">{personName(item)}</span>
                        </CardTitle>
                        <div className="flex flex-wrap gap-2">
                          {item.service && <Badge variant="outline">{item.service.name}</Badge>}
                          {label && <Badge variant={(item.priority ?? 0) >= 10 ? "destructive" : "secondary"}>{label}</Badge>}
                        </div>
                        {trail && <p className="text-xs text-muted-foreground">Etapas: {trail}</p>}
                      </CardHeader>
                      <CardContent className="space-y-3">
                        {calledOnly ? (
                          <div className="flex flex-wrap gap-2">
                            <Button size="lg" disabled={isBusy} onClick={() => patch(item, { status: "IN_PROGRESS" }, "Não foi possível iniciar")}>
                              <Play className="mr-2 h-4 w-4" /> Iniciar atendimento
                            </Button>
                            <Button size="lg" variant="outline" disabled={isBusy} onClick={() => patch(item, { recall: true }, "Não foi possível chamar de novo")}>
                              <Megaphone className="mr-2 h-4 w-4" /> Chamar de novo
                            </Button>
                            <Button size="lg" variant="outline" disabled={isBusy} onClick={() => patch(item, { status: "NO_SHOW" }, "Não foi possível marcar")}>
                              <UserX className="mr-2 h-4 w-4" /> Não compareceu
                            </Button>
                          </div>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            <Button size="lg" disabled={isBusy} onClick={() => patch(item, { status: "DONE" }, "Não foi possível encerrar")}>
                              Encerrar atendimento
                            </Button>
                            <Button size="lg" variant="outline" disabled={isBusy} onClick={() => setForwarding(forwarding === item.id ? null : item.id)}>
                              <ArrowRightLeft className="mr-2 h-4 w-4" /> Encaminhar
                            </Button>
                            <Button variant="ghost" disabled={isBusy} onClick={() => patch(item, { status: "WAITING" }, "Não foi possível devolver")}>
                              Devolver à fila
                            </Button>
                          </div>
                        )}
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
                })
              )}
            </div>

            <Card className="xl:col-span-2">
              <CardHeader>
                <CardTitle>Aguardando ({waiting.length})</CardTitle>
                <CardDescription>Na ordem em que serão chamadas. Atualiza sozinha a cada 5 segundos.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {!loaded ? (
                  <p className="text-muted-foreground">Carregando...</p>
                ) : waiting.length === 0 ? (
                  <p className="text-muted-foreground">Ninguém na fila.</p>
                ) : (
                  waiting.map((item, index) => {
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
                        {index === 0 && mine.length === 0 && <Badge variant="secondary">Próxima</Badge>}
                      </div>
                    )
                  })
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </ReadonlyWrapper>
    </div>
  )
}
