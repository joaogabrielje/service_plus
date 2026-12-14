"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { useSession } from "next-auth/react"

// "Fila" no menu abre a tela de cada papel: o gestor vê todas as filas, quem está num
// serviço vai direto para o atendimento e os demais (recepção) para a emissão de senhas.
export default function QueuesPage() {
  const router = useRouter()
  const { data: session, status } = useSession()

  useEffect(() => {
    if (status === "loading") return
    const role = session?.user?.role
    if (role === "ADMIN" || role === "OWNER") {
      router.replace("/dashboard/queues/gestor")
      return
    }
    fetch("/api/services", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { myServiceIds: [] }))
      .then((data: { myServiceIds?: string[] }) => {
        router.replace((data.myServiceIds || []).length > 0 ? "/dashboard/queues/atendimento" : "/dashboard/queues/recepcao")
      })
      .catch(() => router.replace("/dashboard/queues/recepcao"))
  }, [status, session, router])

  return <p className="text-muted-foreground">Abrindo a fila...</p>
}
