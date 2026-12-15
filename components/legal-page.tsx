import Link from "next/link"
import type { ReactNode } from "react"
import { Ticket } from "lucide-react"
import { SITE } from "@/lib/site"
import { SiteFooter } from "@/components/site-footer"

export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border">
        <div className="container mx-auto flex items-center px-4 py-4">
          <Link href="/" className="flex items-center space-x-2">
            <Ticket className="h-7 w-7 text-primary" />
            <span className="text-lg font-bold">{SITE.name}</span>
          </Link>
        </div>
      </header>
      <main className="container mx-auto max-w-3xl px-4 py-12">
        <h1 className="mb-2 text-3xl font-bold">{title}</h1>
        <p className="mb-8 text-sm text-muted-foreground">Última atualização: {SITE.legalUpdatedAt}</p>
        <div className="space-y-6 leading-relaxed [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1">
          {children}
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}
