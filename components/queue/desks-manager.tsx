"use client"

import { useCallback, useEffect, useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { DoorOpen } from "lucide-react"
import { DESK_KINDS } from "@/lib/desks-shared"
import { selectClass, sendJson, type DeskOption } from "@/components/queue/queue-shared"

// Locais de atendimento cadastrados pelo gestor. O atendente escolhe um desta lista ao abrir o
// guichê, e cada local fica com uma pessoa por vez. Aqui o gestor também libera um local que
// ficou aberto (alguém esqueceu de fechar ou escolheu errado).
export function DesksManager() {
  const [desks, setDesks] = useState<DeskOption[]>([])
  const [kind, setKind] = useState<string>(DESK_KINDS[0])
  const [number, setNumber] = useState("")
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")

  const load = useCallback(async () => {
    const res = await fetch("/api/desks", { cache: "no-store" }).catch(() => null)
    const data = res ? await res.json().catch(() => ({})) : {}
    if (res?.ok) setDesks(data.desks || [])
    else setError(data.error || "Não foi possível carregar os locais")
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function act(key: string, url: string, method: "POST" | "PATCH", body: unknown, ok: string) {
    setBusy(key)
    setError("")
    setMessage("")
    try {
      const res = await sendJson(url, method, body)
      if (!res.ok) {
        setError(res.data.error || "Não foi possível salvar")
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
    const name = `${kind} ${number.trim()}`.trim()
    if (!number.trim()) {
      setError("Informe o número ou nome do local")
      return
    }
    if (await act("new", "/api/desks", "POST", { name }, `${name} cadastrado.`)) setNumber("")
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <DoorOpen className="h-5 w-5" /> Locais de atendimento
        </CardTitle>
        <CardDescription>
          Guichês, salas, mesas e consultórios da empresa. Ao abrir o guichê, cada atendente escolhe um local desta
          lista, e um local aberto por alguém não pode ser escolhido por outra pessoa. Sem nenhum local cadastrado, o
          atendente digita o local.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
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
        <form onSubmit={create} className="grid grid-cols-1 sm:grid-cols-[10rem_1fr_auto] gap-4 items-end">
          <div className="space-y-2">
            <Label htmlFor="new-desk-kind">Tipo</Label>
            <select id="new-desk-kind" className={selectClass} value={kind} onChange={(e) => setKind(e.target.value)}>
              {DESK_KINDS.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="new-desk-number">Número ou nome</Label>
            <Input id="new-desk-number" value={number} maxLength={20} placeholder="Ex.: 1" onChange={(e) => setNumber(e.target.value)} />
          </div>
          <Button type="submit" disabled={busy === "new"}>
            {busy === "new" ? "Cadastrando..." : "Cadastrar local"}
          </Button>
        </form>

        {desks.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum local cadastrado ainda.</p>
        ) : (
          <div className="space-y-2">
            {desks.map((d) => (
              <div key={d.id} className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 ${d.isActive ? "" : "opacity-60"}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{d.name}</span>
                  {!d.isActive ? (
                    <Badge variant="outline">Desativado</Badge>
                  ) : d.openBy ? (
                    <Badge>Aberto por {d.openBy.name || "funcionário"}</Badge>
                  ) : (
                    <Badge variant="secondary">Livre</Badge>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {d.openBy && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy === d.id}
                      onClick={() => act(d.id, "/api/desks/close", "POST", { deskId: d.id }, `${d.name} liberado.`)}
                    >
                      Liberar
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy === d.id}
                    onClick={() =>
                      act(d.id, "/api/desks", "PATCH", { id: d.id, isActive: !d.isActive }, d.isActive ? `${d.name} desativado.` : `${d.name} ativado.`)
                    }
                  >
                    {d.isActive ? "Desativar" : "Ativar"}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
