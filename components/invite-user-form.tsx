"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Loader2 } from "lucide-react"
import { ROLE_LABELS } from "@/lib/roles"

interface InviteUserFormProps {
  onCreated?: () => void
}

// Administrador cadastra alguém da equipe. A pessoa recebe um e-mail para criar a própria senha.
export function InviteUserForm({ onCreated }: InviteUserFormProps) {
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [role, setRole] = useState("EMPLOYEE")
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [isLoading, setIsLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setError("")
    setSuccess("")
    try {
      const response = await fetch("/api/company-users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, role }),
      })
      const data = await response.json()
      if (response.ok) {
        setSuccess(data.message || "Usuário cadastrado.")
        setName("")
        setEmail("")
        setRole("EMPLOYEE")
        onCreated?.()
      } else {
        setError(data.error || "Erro ao cadastrar usuário")
      }
    } catch {
      setError("Erro ao cadastrar usuário. Tente novamente.")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle className="text-2xl">Cadastrar Usuário</CardTitle>
        <CardDescription>A pessoa recebe um e-mail com o link para criar a senha.</CardDescription>
      </CardHeader>
      <CardContent>
        <form className="space-y-4" onSubmit={handleSubmit}>
          <div className="space-y-2">
            <Label htmlFor="invite-name">Nome</Label>
            <Input id="invite-name" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="invite-email">E-mail</Label>
            <Input id="invite-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="invite-role">Função</Label>
            <select
              id="invite-role"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="w-full border border-input rounded px-3 py-2 bg-transparent"
            >
              <option value="EMPLOYEE">{ROLE_LABELS.EMPLOYEE}</option>
              <option value="ADMIN">{ROLE_LABELS.ADMIN}</option>
              <option value="EXTERNAL">{ROLE_LABELS.EXTERNAL}</option>
            </select>
          </div>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          {success && (
            <Alert>
              <AlertDescription>{success}</AlertDescription>
            </Alert>
          )}
          <Button type="submit" className="w-full" disabled={isLoading}>
            {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Cadastrar Usuário
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
