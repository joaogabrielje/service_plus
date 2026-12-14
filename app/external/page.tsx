"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { signOut, useSession } from "next-auth/react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Building2, Clock } from "lucide-react"

interface MyRequest {
  id: string
  status: string
  createdAt: string | null
  organization: { id: string; name: string }
}

const STATUS_LABEL: Record<string, string> = {
  PENDING: "Aguardando aprovação",
  APPROVED: "Aprovado",
  REJECTED: "Recusado",
}

// Tela para quem ainda não está em nenhuma empresa: pede acesso pelo CNPJ.
export default function ExternalPage() {
  const { data: session, update } = useSession()
  const [requests, setRequests] = useState<MyRequest[]>([])
  const [cnpj, setCnpj] = useState("")
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [sending, setSending] = useState(false)

  const load = useCallback(async () => {
    const res = await fetch("/api/link-request")
    const data = await res.json().catch(() => ({}))
    if (res.ok) setRequests(data.requests || [])
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError("")
    setSuccess("")
    setSending(true)
    try {
      const res = await fetch("/api/link-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cnpj }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) setError(data.error || "Não foi possível enviar a solicitação")
      else {
        setSuccess(`Pedido enviado para ${data.organization?.name || "a empresa"}. Um administrador vai analisar.`)
        setCnpj("")
        await load()
      }
    } finally {
      setSending(false)
    }
  }

  const hasCompany = Boolean(session?.user?.orgId)
  const approved = requests.some(r => r.status === "APPROVED")

  return (
    <div className="min-h-screen bg-muted/50 px-4 py-10">
      <div className="mx-auto w-full max-w-2xl space-y-6">
        <div className="flex items-center justify-between">
          <Link href="/" className="inline-flex items-center space-x-2">
            <Clock className="h-7 w-7 text-primary" />
            <span className="text-xl font-bold">AttendanceHub</span>
          </Link>
          <Button variant="ghost" onClick={() => signOut({ callbackUrl: "/auth/login" })}>
            Sair
          </Button>
        </div>

        {hasCompany || approved ? (
          <Alert>
            <AlertDescription>
              {hasCompany ? "Você já faz parte de uma empresa." : "Seu acesso foi aprovado."}{" "}
              <Link
                href="/dashboard"
                className="underline"
                onClick={() => {
                  // Recarrega a sessão para pegar a empresa e a função novas.
                  void update()
                }}
              >
                Ir para o painel
              </Link>
            </AlertDescription>
          </Alert>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="h-5 w-5" /> Pedir acesso a uma empresa
            </CardTitle>
            <CardDescription>
              Informe o CNPJ da empresa onde você trabalha. Um administrador dela vai aprovar seu acesso.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {error && (
              <Alert variant="destructive" className="mb-4">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            {success && (
              <Alert className="mb-4">
                <AlertDescription>{success}</AlertDescription>
              </Alert>
            )}
            <form onSubmit={submit} className="flex flex-col sm:flex-row gap-3 sm:items-end">
              <div className="flex-1 space-y-2">
                <Label htmlFor="cnpj">CNPJ da empresa</Label>
                <Input
                  id="cnpj"
                  inputMode="numeric"
                  placeholder="00.000.000/0000-00"
                  value={cnpj}
                  onChange={e => setCnpj(e.target.value)}
                  required
                />
              </div>
              <Button type="submit" disabled={sending || cnpj.replace(/\D/g, "").length !== 14}>
                {sending ? "Enviando..." : "Enviar pedido"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Meus pedidos</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {requests.length === 0 && <p className="text-sm text-muted-foreground">Você ainda não pediu acesso a nenhuma empresa.</p>}
            {requests.map(r => (
              <div key={r.id} className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <p className="font-semibold">{r.organization.name}</p>
                  {r.createdAt && (
                    <p className="text-xs text-muted-foreground">
                      Enviado em {new Date(r.createdAt).toLocaleDateString("pt-BR")}
                    </p>
                  )}
                </div>
                <Badge variant={r.status === "APPROVED" ? "default" : r.status === "REJECTED" ? "destructive" : "secondary"}>
                  {STATUS_LABEL[r.status] || r.status}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
