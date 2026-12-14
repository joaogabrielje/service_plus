"use client"

import { useState } from "react"
import Link from "next/link"
import { AttendanceList } from "@/components/attendance-list"
import { StatsCards } from "@/components/stats-cards"
import { AdminStatusBanner } from "@/components/admin-status-banner"
import { Button } from "@/components/ui/button"
import { Plus } from "lucide-react"

export default function DashboardPage() {
  const [refreshKey, setRefreshKey] = useState(0)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Visão geral</h1>
          <p className="text-muted-foreground">Horas e atendimentos de hoje, da semana e do mês</p>
        </div>
        <Button asChild>
          <Link href="/dashboard/attendances">
            <Plus className="mr-2 h-4 w-4" /> Registrar atendimento
          </Link>
        </Button>
      </div>
      <AdminStatusBanner />
      <StatsCards refresh={refreshKey} />
      <AttendanceList refresh={refreshKey} maxHeightClass="max-h-[70vh]" onChange={() => setRefreshKey((k) => k + 1)} />
    </div>
  )
}
