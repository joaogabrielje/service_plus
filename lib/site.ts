// Dados públicos de quem vende o Attendance Hub. Preencha nas variáveis de ambiente da Vercel
// (NEXT_PUBLIC_*). Enquanto estiverem vazias, as páginas mostram "[a preencher]".

const fill = (value: string | undefined) => (value && value.trim() ? value.trim() : null)

export const SITE = {
  name: "Attendance Hub",
  url: fill(process.env.NEXT_PUBLIC_SITE_URL) ?? "https://attendance-hub.com.br",
  companyName: fill(process.env.NEXT_PUBLIC_COMPANY_NAME),
  companyDocument: fill(process.env.NEXT_PUBLIC_COMPANY_CNPJ),
  contactEmail: fill(process.env.NEXT_PUBLIC_CONTACT_EMAIL),
  dpoEmail: fill(process.env.NEXT_PUBLIC_DPO_EMAIL) ?? fill(process.env.NEXT_PUBLIC_CONTACT_EMAIL),
  legalUpdatedAt: "15 de dezembro de 2026",
}

export const PENDING = "[a preencher]"
