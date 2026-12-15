"use client"

import type React from "react"
import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { signIn } from "next-auth/react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { getPlan, DEFAULT_PLAN } from "@/lib/plans"

const trialDays = getPlan(DEFAULT_PLAN).trialDays ?? 14

function formatCnpj(value: string) {
  const d = value.replace(/\D/g, "").slice(0, 14)
  return d
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2")
}

export function CompanySignupForm() {
  const router = useRouter()
  const [form, setForm] = useState({
    companyName: "",
    cnpj: "",
    city: "",
    state: "",
    phone: "",
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
    website: "",
  })
  const [acceptTerms, setAcceptTerms] = useState(false)
  const [error, setError] = useState("")
  const [isLoading, setIsLoading] = useState(false)

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: key === "cnpj" ? formatCnpj(e.target.value) : e.target.value }))

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    if (form.password !== form.confirmPassword) return setError("As senhas não coincidem")
    if (form.password.length < 8) return setError("A senha deve ter pelo menos 8 caracteres")
    if (!acceptTerms) return setError("Aceite os termos de uso para continuar")

    setIsLoading(true)
    try {
      const { confirmPassword: _confirm, ...body } = form
      const res = await fetch("/api/auth/signup-company", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, acceptTerms }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || "Erro ao criar a empresa")
        return
      }
      const login = await signIn("credentials", { email: form.email, password: form.password, redirect: false })
      router.push(login?.error ? "/auth/login?message=Empresa criada. Entre com seu e-mail e senha." : "/dashboard/services")
    } catch {
      setError("Erro ao criar a empresa. Tente novamente.")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Card className="w-full max-w-lg">
      <CardHeader className="text-center">
        <CardTitle className="text-2xl">Cadastrar minha empresa</CardTitle>
        <CardDescription>Teste grátis por {trialDays} dias. Sem cartão de crédito.</CardDescription>
      </CardHeader>
      <CardContent>
        <form className="space-y-4" onSubmit={handleSubmit}>
          <div className="space-y-2">
            <Label htmlFor="companyName">Nome da empresa ou órgão</Label>
            <Input id="companyName" value={form.companyName} onChange={set("companyName")} required />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="cnpj">CNPJ</Label>
              <Input id="cnpj" inputMode="numeric" placeholder="00.000.000/0000-00" value={form.cnpj} onChange={set("cnpj")} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="phone">Telefone (opcional)</Label>
              <Input id="phone" type="tel" value={form.phone} onChange={set("phone")} />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-[1fr_6rem]">
            <div className="space-y-2">
              <Label htmlFor="city">Cidade (opcional)</Label>
              <Input id="city" value={form.city} onChange={set("city")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="state">UF</Label>
              <Input id="state" maxLength={2} value={form.state} onChange={set("state")} />
            </div>
          </div>
          <hr className="border-border" />
          <div className="space-y-2">
            <Label htmlFor="name">Seu nome</Label>
            <Input id="name" value={form.name} onChange={set("name")} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">Seu e-mail</Label>
            <Input id="email" type="email" value={form.email} onChange={set("email")} required />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="password">Senha</Label>
              <Input id="password" type="password" placeholder="Mínimo de 8 caracteres" value={form.password} onChange={set("password")} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Confirmar senha</Label>
              <Input id="confirmPassword" type="password" value={form.confirmPassword} onChange={set("confirmPassword")} required />
            </div>
          </div>
          {/* Campo escondido contra robôs. */}
          <input
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            className="hidden"
            value={form.website}
            onChange={set("website")}
          />
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={acceptTerms} onChange={(e) => setAcceptTerms(e.target.checked)} />
            <span>
              Li e aceito os{" "}
              <Link href="/termos" target="_blank" className="text-primary hover:underline">Termos de uso</Link> e a{" "}
              <Link href="/privacidade" target="_blank" className="text-primary hover:underline">Política de privacidade</Link>.
            </span>
          </label>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <Button type="submit" className="w-full" disabled={isLoading}>
            {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Criar empresa e começar o teste
          </Button>
        </form>
        <div className="mt-4 space-y-1 text-center text-sm">
          <p>
            Já tem conta? <Link href="/auth/login" className="text-primary hover:underline">Entrar</Link>
          </p>
          <p>
            Vai trabalhar numa empresa já cadastrada?{" "}
            <Link href="/auth/register" className="text-primary hover:underline">Criar só a sua conta</Link>
          </p>
        </div>
      </CardContent>
    </Card>
  )
}
