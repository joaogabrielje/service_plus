import { Resend } from "resend"

export function appBaseUrl(): string {
  return (process.env.NEXTAUTH_URL || process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000").replace(/\/$/, "")
}

/** Envia e-mail pelo Resend. Retorna false (sem lançar) quando não está configurado ou falha. */
export async function sendEmail(to: string, subject: string, html: string): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) {
    console.error("[email] RESEND_API_KEY não configurada; e-mail não enviado")
    return false
  }
  try {
    const resend = new Resend(apiKey)
    const { error } = await resend.emails.send({
      from: process.env.RESEND_FROM || "noreply@serviceplus.com",
      to,
      subject,
      html,
    })
    if (error) {
      console.error("[email] Falha ao enviar:", error.name)
      return false
    }
    return true
  } catch (error) {
    console.error("[email] Falha ao enviar:", error instanceof Error ? error.message : "erro desconhecido")
    return false
  }
}
