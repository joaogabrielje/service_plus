import type { Metadata } from "next"
import Link from "next/link"
import { Ticket } from "lucide-react"
import { CompanySignupForm } from "@/components/company-signup-form"
import { SITE } from "@/lib/site"

export const metadata: Metadata = { title: `Cadastrar empresa · ${SITE.name}` }

export default function CompanySignupPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/50 px-4 py-10">
      <div className="w-full max-w-lg space-y-8">
        <div className="text-center">
          <Link href="/" className="mb-4 inline-flex items-center space-x-2">
            <Ticket className="h-8 w-8 text-primary" />
            <span className="text-2xl font-bold">{SITE.name}</span>
          </Link>
        </div>
        <CompanySignupForm />
      </div>
    </div>
  )
}
