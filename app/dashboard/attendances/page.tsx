"use client"

import { useState } from "react"
import { AttendanceForm } from "@/components/attendance-form"
import { AttendanceList } from "@/components/attendance-list"
import { AdminStatusBanner } from "@/components/admin-status-banner"

export default function AttendancesPage() {
  const [refreshKey, setRefreshKey] = useState(0)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Atendimentos</h1>
        <p className="text-muted-foreground">Registre entradas e saídas e corrija o histórico</p>
      </div>
      <AdminStatusBanner />
      {/* Sem altura fixa: o formulário cresce o quanto precisar e a lista rola ao lado. */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
        <AttendanceForm onSuccess={() => setRefreshKey((prev) => prev + 1)} />
        <AttendanceList refresh={refreshKey} maxHeightClass="xl:max-h-[75vh]" />
      </div>
    </div>
  )
}
