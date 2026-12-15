"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import type { QueueReport as Report } from "@/lib/queue-report"

const PERIODS = [
  { days: 1, label: "Hoje" },
  { days: 7, label: "7 dias" },
  { days: 30, label: "30 dias" },
]

function formatMin(value: number | null): string {
  if (value === null) return "—"
  if (value < 60) return `${value.toLocaleString("pt-BR")} min`
  const h = Math.floor(value / 60)
  const m = Math.round(value % 60)
  return m ? `${h} h ${m} min` : `${h} h`
}

export function QueueReport() {
  const [days, setDays] = useState(1)
  const [report, setReport] = useState<Report | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    fetch(`/api/reports/queue?days=${days}`, { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}))
        if (cancelled) return
        if (!res.ok) throw new Error(data.error || "Não foi possível carregar o relatório")
        setReport(data.report)
      })
      .catch((e: Error) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [days])

  const busiest = report ? Math.max(1, ...report.byHour.map((h) => h.tickets)) : 1
  const hours = report ? report.byHour.filter((h) => h.hour >= 6 && h.hour <= 22) : []

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {PERIODS.map((p) => (
          <Button key={p.days} size="sm" variant={days === p.days ? "default" : "outline"} onClick={() => setDays(p.days)}>
            {p.label}
          </Button>
        ))}
        <a href={`/api/reports/queue?days=${days}&format=csv`} className="ml-auto">
          <Button size="sm" variant="outline">
            Baixar planilha
          </Button>
        </a>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}
      {loading && !report && <p className="text-sm text-muted-foreground">Carregando…</p>}

      {report && (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
            {[
              ["Senhas", report.tickets.toLocaleString("pt-BR")],
              ["Atendidas", report.done.toLocaleString("pt-BR")],
              ["Desistências", report.noShow.toLocaleString("pt-BR")],
              ["Espera média", formatMin(report.avgWaitMin)],
              ["Maior espera", formatMin(report.maxWaitMin)],
              ["Atendimento médio", formatMin(report.avgServiceMin)],
            ].map(([label, value]) => (
              <Card key={label}>
                <CardContent className="pt-6">
                  <p className="text-sm text-muted-foreground">{label}</p>
                  <p className="text-2xl font-bold">{value}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Por serviço</CardTitle>
              <CardDescription>Uma senha encaminhada conta uma passagem em cada serviço.</CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              {report.byService.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhuma senha no período.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-muted-foreground">
                      <th className="py-2 pr-4">Serviço</th>
                      <th className="py-2 pr-4">Passagens</th>
                      <th className="py-2 pr-4">Concluídas</th>
                      <th className="py-2 pr-4">Desistências</th>
                      <th className="py-2 pr-4">Espera média</th>
                      <th className="py-2">Atendimento médio</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.byService.map((s) => (
                      <tr key={s.serviceId ?? "geral"} className="border-b last:border-0">
                        <td className="py-2 pr-4 font-medium">{s.name}</td>
                        <td className="py-2 pr-4">{s.visits}</td>
                        <td className="py-2 pr-4">{s.done}</td>
                        <td className="py-2 pr-4">{s.noShow}</td>
                        <td className="py-2 pr-4">{formatMin(s.avgWaitMin)}</td>
                        <td className="py-2">{formatMin(s.avgServiceMin)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Senhas por horário</CardTitle>
              <CardDescription>Mostra os horários de maior movimento, das 6h às 22h.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex h-40 items-end gap-1">
                {hours.map((h) => (
                  <div key={h.hour} className="flex flex-1 flex-col items-center gap-1" title={`${h.hour}h: ${h.tickets} senhas`}>
                    <div className="w-full rounded-t bg-primary" style={{ height: `${(h.tickets / busiest) * 100}%`, minHeight: h.tickets ? 4 : 0 }} />
                    <span className="text-[10px] text-muted-foreground">{h.hour}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
