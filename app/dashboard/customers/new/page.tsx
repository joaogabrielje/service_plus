"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft } from "lucide-react"
import { CustomerForm } from "@/components/customer-form"
import { ReadonlyWrapper } from "@/components/readonly-wrapper"

export default function NewCustomerPage() {
  const router = useRouter()

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div>
        <Link href="/dashboard/customers" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="mr-1 h-4 w-4" /> Voltar para clientes
        </Link>
        <h1 className="text-3xl font-bold text-foreground mt-2">Novo cliente</h1>
        <p className="text-muted-foreground">Cadastre um cliente para usar nos atendimentos e na fila.</p>
      </div>
      <ReadonlyWrapper message="Você precisa estar vinculado a uma empresa para cadastrar clientes.">
        <CustomerForm onCreated={() => router.push("/dashboard/customers")} />
      </ReadonlyWrapper>
    </div>
  )
}
