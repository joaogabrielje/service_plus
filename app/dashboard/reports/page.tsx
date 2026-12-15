"use client"

import { useEffect, useState } from "react"
import { useSession } from "next-auth/react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Users, TrendingUp, Activity, Ticket } from "lucide-react"
import { KPIDashboard } from "@/components/reports/kpi-dashboard"
import { ProductivityReport } from "@/components/reports/productivity-report"
import { CustomerAnalysis } from "@/components/reports/customer-analysis"
import { QueueReport } from "@/components/reports/queue-report"

export default function ReportsPage() {
	const { data: session } = useSession()
	const role = session?.user?.role
	const isManager = role === "ADMIN" || role === "OWNER"
	const [activeTab, setActiveTab] = useState("kpi")

	// Gestor abre direto no relatório da fila.
	useEffect(() => {
		if (isManager) setActiveTab((tab) => (tab === "kpi" ? "queue" : tab))
	}, [isManager])

	return (
		<div className="space-y-6">
			<div>
				<h1 className="text-3xl font-bold text-foreground">Relatórios</h1>
				<p className="text-muted-foreground">Análise detalhada de performance e atividades</p>
			</div>

			<Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
				<TabsList className={`grid h-auto w-full ${isManager ? "grid-cols-4" : "grid-cols-3"}`}>
					{isManager && (
						<TabsTrigger value="queue" className="flex items-center gap-1 sm:gap-2 px-1 text-xs sm:text-sm">
							<Ticket className="h-4 w-4" />
							Fila
						</TabsTrigger>
					)}
					<TabsTrigger value="kpi" className="flex items-center gap-1 sm:gap-2 px-1 text-xs sm:text-sm">
						<Activity className="h-4 w-4" />
						KPIs
					</TabsTrigger>
					<TabsTrigger value="productivity" className="flex items-center gap-1 sm:gap-2 px-1 text-xs sm:text-sm">
						<TrendingUp className="h-4 w-4" />
						Produtividade
					</TabsTrigger>
					<TabsTrigger value="customers" className="flex items-center gap-1 sm:gap-2 px-1 text-xs sm:text-sm">
						<Users className="h-4 w-4" />
						Clientes
					</TabsTrigger>
				</TabsList>

				{isManager && (
					<TabsContent value="queue" className="space-y-6">
						<QueueReport />
					</TabsContent>
				)}

				<TabsContent value="kpi" className="space-y-6">
					<KPIDashboard />
				</TabsContent>

				<TabsContent value="productivity" className="space-y-6">
					<ProductivityReport />
				</TabsContent>

				<TabsContent value="customers" className="space-y-6">
					<CustomerAnalysis />
				</TabsContent>
			</Tabs>
		</div>
	)
}
