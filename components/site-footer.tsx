import Link from "next/link"
import { Ticket } from "lucide-react"
import { SITE } from "@/lib/site"

export function SiteFooter() {
  const year = new Date().getFullYear()
  return (
    <footer className="border-t border-border px-4 py-12">
      <div className="container mx-auto">
        <div className="grid gap-8 md:grid-cols-3">
          <div>
            <div className="mb-4 flex items-center space-x-2">
              <Ticket className="h-6 w-6 text-primary" />
              <span className="text-lg font-bold">{SITE.name}</span>
            </div>
            <p className="text-muted-foreground">Gestão de filas e senhas com prioridade legal e painel de chamada.</p>
          </div>
          <div>
            <h3 className="mb-4 font-semibold">Produto</h3>
            <ul className="space-y-2 text-muted-foreground">
              <li><Link href="/#recursos" className="hover:text-foreground">Recursos</Link></li>
              <li><Link href="/#planos" className="hover:text-foreground">Planos</Link></li>
              <li><Link href="/auth/login" className="hover:text-foreground">Entrar</Link></li>
            </ul>
          </div>
          <div>
            <h3 className="mb-4 font-semibold">Legal e contato</h3>
            <ul className="space-y-2 text-muted-foreground">
              <li><Link href="/termos" className="hover:text-foreground">Termos de uso</Link></li>
              <li><Link href="/privacidade" className="hover:text-foreground">Política de privacidade</Link></li>
              {SITE.contactEmail && (
                <li><a href={`mailto:${SITE.contactEmail}`} className="hover:text-foreground">{SITE.contactEmail}</a></li>
              )}
            </ul>
          </div>
        </div>
        <div className="mt-8 border-t border-border pt-8 text-center text-muted-foreground">
          <p>
            &copy; {year} {SITE.companyName ?? SITE.name}
            {SITE.companyDocument ? ` · CNPJ ${SITE.companyDocument}` : ""}. Todos os direitos reservados.
          </p>
        </div>
      </div>
    </footer>
  )
}
