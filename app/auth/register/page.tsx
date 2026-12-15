import { RegisterForm } from "@/components/register-form"
import { Ticket } from "lucide-react"
import Link from "next/link"

export default function RegisterPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-muted/50 px-4">
      <div className="w-full max-w-md space-y-8">
        <div className="text-center">
          <Link href="/" className="inline-flex items-center space-x-2 mb-8">
            <Ticket className="h-8 w-8 text-primary" />
            <span className="text-2xl font-bold">Attendance Hub</span>
          </Link>
        </div>
        <RegisterForm />
        <p className="text-center text-sm text-muted-foreground">
          Quer usar na sua empresa?{" "}
          <Link href="/auth/criar-empresa" className="text-primary hover:underline">
            Cadastre a empresa e teste grátis
          </Link>
        </p>
      </div>
    </div>
  )
}
