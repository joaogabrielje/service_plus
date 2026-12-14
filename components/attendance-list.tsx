"use client"

import { useCallback, useEffect, useState } from "react"
import { useSession } from "next-auth/react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { AlertTriangle, Calendar, Clock, Loader2 } from "lucide-react"
import { format, isSameDay } from "date-fns"
import { ptBR } from "date-fns/locale"
import type { Attendance } from "@/types"
import {
  LONG_ATTENDANCE_HOURS,
  capitalize,
  durationHours,
  formatHours,
  toDateTimeLocal,
} from "@/lib/format"

interface AttendanceListProps {
  refresh?: number
  /** Altura máxima da lista com rolagem (ex.: ao lado do formulário). */
  maxHeightClass?: string
  /** Avisa a tela quando um registro muda (para atualizar os totais). */
  onChange?: () => void
}

type Row = Attendance & { user?: { id: string; name: string | null; email: string | null } | null }

export function AttendanceList({ refresh, maxHeightClass, onChange }: AttendanceListProps) {
  const { data: session } = useSession()
  const role = session?.user?.role
  const isManager = role === "ADMIN" || role === "OWNER"

  const [attendances, setAttendances] = useState<Row[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState("")
  const [actionError, setActionError] = useState("")
  const [busyId, setBusyId] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editCheckIn, setEditCheckIn] = useState("")
  const [editCheckOut, setEditCheckOut] = useState("")

  const fetchAttendances = useCallback(async () => {
    setError("")
    try {
      const response = await fetch("/api/attendances")
      const data = await response.json().catch(() => ({}))
      if (response.ok) setAttendances(data.attendances || [])
      else setError(data.error || "Erro ao carregar atendimentos")
    } catch {
      setError("Erro ao carregar atendimentos")
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchAttendances()
  }, [fetchAttendances, refresh])

  async function save(id: string, body: { checkIn?: string; checkOut?: string | null }) {
    setActionError("")
    setBusyId(id)
    try {
      const res = await fetch(`/api/attendances/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setActionError(data.error || "Não foi possível salvar")
        return false
      }
      await fetchAttendances()
      onChange?.()
      return true
    } finally {
      setBusyId(null)
    }
  }

  function startEdit(a: Row) {
    setActionError("")
    setEditingId(a.id)
    setEditCheckIn(toDateTimeLocal(a.checkIn))
    setEditCheckOut(a.checkOut ? toDateTimeLocal(a.checkOut) : "")
  }

  async function saveEdit(a: Row) {
    if (!editCheckIn) {
      setActionError("Informe a entrada")
      return
    }
    const checkIn = new Date(editCheckIn)
    const checkOut = editCheckOut ? new Date(editCheckOut) : null
    if (checkOut && checkOut <= checkIn) {
      setActionError("A saída precisa ser depois da entrada")
      return
    }
    const hours = durationHours(checkIn, checkOut)
    if (hours > LONG_ATTENDANCE_HOURS && !confirm(`Este atendimento ficaria com ${formatHours(hours)}. Está certo?`)) return
    const ok = await save(a.id, { checkIn: checkIn.toISOString(), checkOut: checkOut ? checkOut.toISOString() : null })
    if (ok) setEditingId(null)
  }

  async function remove(a: Row) {
    if (!confirm("Excluir este atendimento? Ele deixa de contar nos relatórios.")) return
    setActionError("")
    setBusyId(a.id)
    try {
      const res = await fetch(`/api/attendances/${a.id}`, { method: "DELETE" })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) setActionError(data.error || "Não foi possível excluir")
      else {
        await fetchAttendances()
        onChange?.()
      }
    } finally {
      setBusyId(null)
    }
  }

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-8">
          <Loader2 className="h-8 w-8 animate-spin" />
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="flex flex-col">
      <CardHeader>
        <CardTitle className="flex items-center">
          <Calendar className="mr-2 h-5 w-5" />
          Histórico de Atendimentos
        </CardTitle>
        <CardDescription>
          {isManager ? "Registros de entrada e saída da equipe" : "Seus registros de entrada e saída"}
        </CardDescription>
      </CardHeader>
      <CardContent className={`flex-1 overflow-y-auto ${maxHeightClass ?? ""}`}>
        {error && <div className="text-center py-8 text-muted-foreground">{error}</div>}
        {actionError && (
          <Alert variant="destructive" className="mb-4">
            <AlertDescription>{actionError}</AlertDescription>
          </Alert>
        )}

        {!error && attendances.length === 0 && (
          <div className="text-center py-8 text-muted-foreground">Nenhum atendimento registrado ainda.</div>
        )}

        {!error && attendances.length > 0 && (
          <div className="space-y-4">
            {attendances.map((attendance) => {
              const checkIn = new Date(attendance.checkIn)
              const checkOut = attendance.checkOut ? new Date(attendance.checkOut) : null
              const hours = durationHours(checkIn, checkOut)
              const isLong = hours > LONG_ATTENDANCE_HOURS
              const canEdit = isManager || attendance.userId === session?.user?.id
              const busy = busyId === attendance.id
              const editing = editingId === attendance.id

              return (
                <div key={attendance.id} className="p-4 border border-border rounded-lg">
                  <div className="flex items-start gap-4">
                    <Clock className="h-5 w-5 mt-0.5 shrink-0 text-muted-foreground" />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{format(checkIn, "dd/MM/yyyy", { locale: ptBR })}</p>
                      <p className="text-sm text-muted-foreground">
                        Entrada: {format(checkIn, "HH:mm")}
                        {checkOut && (
                          <>
                            {" • "}Saída:{" "}
                            {isSameDay(checkIn, checkOut)
                              ? format(checkOut, "HH:mm")
                              : format(checkOut, "dd/MM 'às' HH:mm", { locale: ptBR })}
                          </>
                        )}
                      </p>
                      <div className="text-xs text-muted-foreground mt-1 space-y-0.5">
                        {attendance.user && (
                          <p>
                            <span className="font-semibold">Funcionário:</span> {attendance.user.name || attendance.user.email}
                          </p>
                        )}
                        <p>
                          <span className="font-semibold">Cliente:</span> {attendance.customer?.name || "-"}
                        </p>
                        <p>
                          <span className="font-semibold">Atendimento:</span> {attendance.supportType?.name || "-"}
                        </p>
                        <p>
                          <span className="font-semibold">Modo:</span> {capitalize(attendance.supportMode) || "-"}
                        </p>
                      </div>
                      {attendance.notes && (
                        <p className="text-xs mt-1 break-words">
                          <span className="font-semibold">Obs:</span> {attendance.notes}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 mt-3">
                    {checkOut ? (
                      <Badge variant={isLong ? "destructive" : "default"}>{formatHours(hours)}</Badge>
                    ) : (
                      <Badge variant="secondary">Em andamento</Badge>
                    )}
                    {isLong && (
                      <span className="inline-flex items-center text-xs text-destructive">
                        <AlertTriangle className="mr-1 h-3 w-3" /> Duração alta, confira a saída
                      </span>
                    )}
                  </div>

                  {canEdit && !editing && (
                    <div className="flex flex-wrap gap-2 mt-3">
                      {!checkOut && (
                        <Button
                          size="sm"
                          disabled={busy}
                          onClick={() => save(attendance.id, { checkOut: new Date().toISOString() })}
                        >
                          Registrar saída agora
                        </Button>
                      )}
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => startEdit(attendance)}>
                        Corrigir horários
                      </Button>
                      <Button size="sm" variant="ghost" disabled={busy} onClick={() => remove(attendance)}>
                        Excluir
                      </Button>
                    </div>
                  )}

                  {editing && (
                    <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <label className="text-xs space-y-1">
                        <span>Entrada</span>
                        <Input type="datetime-local" value={editCheckIn} onChange={(e) => setEditCheckIn(e.target.value)} />
                      </label>
                      <label className="text-xs space-y-1">
                        <span>Saída</span>
                        <Input
                          type="datetime-local"
                          value={editCheckOut}
                          min={editCheckIn}
                          onChange={(e) => setEditCheckOut(e.target.value)}
                        />
                      </label>
                      <div className="sm:col-span-2 flex gap-2">
                        <Button size="sm" disabled={busy} onClick={() => saveEdit(attendance)}>
                          Salvar
                        </Button>
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => setEditingId(null)}>
                          Cancelar
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}

        <div className="mt-4 flex justify-center">
          <Button variant="outline" onClick={fetchAttendances}>
            Atualizar
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
