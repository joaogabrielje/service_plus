"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useSession } from "next-auth/react"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"

// Título de cada área do painel; vale também para as subpáginas (ex.: /dashboard/customers/new).
const PAGE_TITLES: Array<[string, string]> = [
  ["/dashboard/attendances", "Atendimentos"],
  ["/dashboard/customers", "Clientes"],
  ["/dashboard/queues/recepcao", "Fila · Recepção"],
  ["/dashboard/queues/atendimento", "Fila · Atendimento"],
  ["/dashboard/queues/gestor", "Fila · Gestor"],
  ["/dashboard/queues", "Fila"],
  ["/dashboard/reports", "Relatórios"],
  ["/dashboard/users/manage", "Gestão de Usuários"],
  ["/dashboard/users", "Usuários"],
  ["/dashboard/permissions", "Permissões"],
  ["/dashboard/services", "Serviços da fila"],
  ["/dashboard/organizations", "Empresas"],
  ["/dashboard", "Dashboard"],
]

export function pageTitle(pathname: string | null): string {
  const path = pathname || "/dashboard"
  const match = PAGE_TITLES.find(([href]) => path === href || path.startsWith(`${href}/`))
  return match ? match[1] : "Dashboard"
}

function getInitials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2)
}

export function DashboardHeader() {
  const { data: session } = useSession()
  const pathname = usePathname()
  const isOwner = session?.user?.role === "OWNER"

  return (
    // pl-16 no celular deixa espaço para o botão do menu, que fica fixo no canto esquerdo.
    <header className="bg-background border-b border-border pl-16 pr-4 lg:px-6 sticky top-0 z-30 h-[65px]">
      <div className="flex items-center justify-between gap-4 h-full w-full">
        <div className="flex min-w-0 items-center gap-4">
          <h1 className="truncate text-xl sm:text-2xl font-bold text-foreground">{pageTitle(pathname)}</h1>
          {isOwner && (
            <Button asChild variant="outline" className="hidden sm:inline-flex border border-secondary">
              <Link href="/dashboard/organizations">Gerenciar Empresas</Link>
            </Button>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <Avatar>
            {session?.user?.image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={session.user.image}
                alt={session.user.name || "Avatar"}
                className="w-full h-full object-cover rounded-full"
              />
            )}
            <AvatarFallback className="bg-primary text-primary-foreground">
              {session?.user?.name ? getInitials(session.user.name) : "U"}
            </AvatarFallback>
          </Avatar>
          <div className="hidden md:block max-w-[220px]">
            <p className="truncate text-sm font-medium text-foreground">{session?.user?.name || "Usuário"}</p>
            <p className="truncate text-xs text-muted-foreground">{session?.user?.email}</p>
          </div>
        </div>
      </div>
    </header>
  )
}
