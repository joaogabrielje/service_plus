import React from "react"
import { getServerSession } from "next-auth"
import { redirect } from "next/navigation"
import { authOptions } from "@/lib/auth"
import { Sidebar } from "@/components/sidebar"
import { DashboardHeader } from "@/components/header"
import { ReadonlyBanner } from "@/components/readonly-banner"
import { PlanBanner } from "@/components/plan-banner"

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = await getServerSession(authOptions)

  // Sem sessão válida (ou conta desativada): volta para o login.
  if (!session?.user?.id) {
    redirect("/auth/login")
  }

  return (
    <div className="min-h-screen bg-background">
      <Sidebar />
      <div className="lg:ml-64">
        <DashboardHeader />
        <main className="p-6">
          <PlanBanner orgId={session.user.orgId} />
          <ReadonlyBanner />
          {children}
        </main>
      </div>
    </div>
  )
}
