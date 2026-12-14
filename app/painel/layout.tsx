import React from "react"
import { getServerSession } from "next-auth"
import { redirect } from "next/navigation"
import { authOptions } from "@/lib/auth"

export const metadata = { title: "Painel de senhas" }

// Tela cheia, sem menu: feita para ficar aberta numa TV ou monitor da recepção.
export default async function PainelLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) redirect("/auth/login?callbackUrl=/painel")
  return <div className="min-h-screen bg-slate-50 text-slate-800">{children}</div>
}
