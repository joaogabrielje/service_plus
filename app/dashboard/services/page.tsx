"use client"

import { useCallback, useEffect, useState } from "react"
import { useSession } from "next-auth/react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { normalizePrefix } from "@/lib/ticket-format"
import { Layers } from "lucide-react"
import { DesksManager } from "@/components/queue/desks-manager"

interface Person {
  id: string
  name: string | null
}

interface Service {
  id: string
  name: string
  prefix: string
  isActive: boolean
  attendants: Person[]
}

export default function ServicesPage() {
  const { data: session, status } = useSession()
  const role = session?.user?.role
  const isManager = role === "ADMIN" || role === "OWNER"

  if (status === "loading") return <p className="text-muted-foreground">Carregando...</p>
  if (!isManager) {
    return (
      <Alert variant="destructive">
        <AlertDescription>Somente administradores configuram os serviços da fila.</AlertDescription>
      </Alert>
    )
  }
  return <ServicesContent />
}

function ServicesContent() {
  const [services, setServices] = useState<Service[]>([])
  const [people, setPeople] = useState<Person[]>([])
  const [name, setName] = useState("")
  const [prefix, setPrefix] = useState("")
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState<{ name: string; prefix: string; attendantIds: string[] }>({
    name: "",
    prefix: "",
    attendantIds: [],
  })
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")

  const load = useCallback(async () => {
    const res = await fetch("/api/services")
    const data = await res.json().catch(() => ({}))
    if (res.ok) {
      setServices(data.services || [])
      setPeople(data.professionals || [])
    } else setError(data.error || "Não foi possível carregar os serviços")
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function send(method: "POST" | "PATCH", body: unknown, key: string, ok: string) {
    setError("")
    setMessage("")
    setBusy(key)
    try {
      const res = await fetch("/api/services", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || "Não foi possível salvar")
        return false
      }
      setMessage(ok)
      await load()
      return true
    } finally {
      setBusy(null)
    }
  }

  async function create(e: React.FormEvent) {
    e.preventDefault()
    if (await send("POST", { name, prefix }, "new", "Serviço criado. Agora escolha quem atende nele.")) {
      setName("")
      setPrefix("")
    }
  }

  function startEdit(service: Service) {
    setEditing(service.id)
    setDraft({ name: service.name, prefix: service.prefix, attendantIds: service.attendants.map((a) => a.id) })
  }

  async function saveEdit(id: string) {
    if (await send("PATCH", { id, ...draft }, id, "Serviço atualizado.")) setEditing(null)
  }

  function toggleAttendant(userId: string) {
    setDraft((d) => ({
      ...d,
      attendantIds: d.attendantIds.includes(userId)
        ? d.attendantIds.filter((x) => x !== userId)
        : [...d.attendantIds, userId],
    }))
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Serviços da fila</h1>
        <p className="text-muted-foreground">
          Cada serviço tem a sua sigla de senha (ex.: Triagem TR001, Psicologia PS001) e os atendentes que o
          atendem. O funcionário só vê e chama as senhas dos serviços dele e as encaminhadas a ele. Sem nenhum
          serviço, a fila funciona como antes, com senhas A (normal) e P (prioridade).
        </p>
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
          <CardTitle className="flex items-center gap-2">
            <Layers className="h-5 w-5" /> Novo serviço
          </CardTitle>
          <CardDescription>A sigla tem de 1 a 3 letras e não se repete na empresa.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={create} className="grid grid-cols-1 sm:grid-cols-[1fr_8rem_auto] gap-4 items-end">
            <div className="space-y-2">
              <Label htmlFor="service-name">Nome</Label>
              <Input
                id="service-name"
                value={name}
                maxLength={60}
                placeholder="Ex.: Triagem"
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="service-prefix">Sigla</Label>
              <Input
                id="service-prefix"
                value={prefix}
                maxLength={3}
                placeholder="TR"
                onChange={(e) => setPrefix(normalizePrefix(e.target.value).slice(0, 3))}
                required
              />
            </div>
            <Button type="submit" disabled={busy === "new"}>
              {busy === "new" ? "Criando..." : "Criar serviço"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <DesksManager />

      {services.length === 0 ? (
        <p className="text-muted-foreground">Nenhum serviço ainda.</p>
      ) : (
        <div className="space-y-3">
          {services.map((service) => (
            <Card key={service.id} className={service.isActive ? "" : "opacity-60"}>
              <CardContent className="py-4 space-y-3">
                {editing === service.id ? (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_8rem] gap-4">
                      <div className="space-y-2">
                        <Label htmlFor={`name-${service.id}`}>Nome</Label>
                        <Input
                          id={`name-${service.id}`}
                          value={draft.name}
                          maxLength={60}
                          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor={`prefix-${service.id}`}>Sigla</Label>
                        <Input
                          id={`prefix-${service.id}`}
                          value={draft.prefix}
                          maxLength={3}
                          onChange={(e) => setDraft({ ...draft, prefix: normalizePrefix(e.target.value).slice(0, 3) })}
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <p className="text-sm font-medium">Quem atende neste serviço</p>
                      {people.length === 0 ? (
                        <p className="text-sm text-muted-foreground">Nenhum funcionário na empresa.</p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                          {people.map((p) => (
                            <label key={p.id} className="flex items-center gap-2 text-sm">
                              <input
                                type="checkbox"
                                checked={draft.attendantIds.includes(p.id)}
                                onChange={() => toggleAttendant(p.id)}
                              />
                              {p.name || "Sem nome"}
                            </label>
                          ))}
                        </div>
                      )}
                      <p className="text-xs text-muted-foreground">
                        Mudar a sigla vale para as próximas senhas; as já entregues continuam com o código delas.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" disabled={busy === service.id} onClick={() => saveEdit(service.id)}>
                        Salvar
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setEditing(null)}>
                        Cancelar
                      </Button>
                    </div>
                  </>
                ) : (
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-2xl font-black tabular-nums">{service.prefix}</span>
                        <span className="font-semibold">{service.name}</span>
                        {!service.isActive && <Badge variant="outline">Desativado</Badge>}
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {service.attendants.length === 0
                          ? "Ninguém atende ainda (só os administradores veem as senhas)."
                          : `Atendem: ${service.attendants.map((a) => a.name || "Sem nome").join(", ")}`}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" onClick={() => startEdit(service)}>
                        Editar
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy === service.id}
                        onClick={() =>
                          send(
                            "PATCH",
                            { id: service.id, isActive: !service.isActive },
                            service.id,
                            service.isActive ? "Serviço desativado." : "Serviço ativado.",
                          )
                        }
                      >
                        {service.isActive ? "Desativar" : "Ativar"}
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
