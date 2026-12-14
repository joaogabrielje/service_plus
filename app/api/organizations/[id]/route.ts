import { NextResponse } from "next/server"
import fs from "fs"
import path from "path"
import { prisma } from "@/lib/prisma"
import { canManageOrg, requireAuth } from "@/lib/authz"
import { parseOrganizationForm, validateLogo } from "@/lib/organization-form"

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth({ org: true, roles: ["ADMIN", "OWNER"] })
  if (!auth.ok) return auth.response
  if (!canManageOrg(auth.ctx, params.id)) {
    return NextResponse.json({ error: "Empresa não encontrada" }, { status: 404 })
  }

  try {
    const org = await prisma.organization.findUnique({ where: { id: params.id } })
    if (!org) return NextResponse.json({ error: "Empresa não encontrada" }, { status: 404 })
    return NextResponse.json(org)
  } catch (error) {
    console.error("Error fetching organization:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth({ roles: ["OWNER"] })
  if (!auth.ok) return auth.response

  try {
    const formData = await request.formData()
    const parsed = parseOrganizationForm(formData)
    if (!parsed.ok) return parsed.response
    const logo = validateLogo(formData.get("logo"))
    if (!logo.ok) return NextResponse.json({ error: logo.error }, { status: 400 })

    const current = await prisma.organization.findUnique({ where: { id: params.id }, select: { id: true } })
    if (!current) return NextResponse.json({ error: "Empresa não encontrada" }, { status: 404 })

    const duplicate = await prisma.organization.findFirst({
      where: { OR: [{ cnpj: parsed.data.cnpj }, { slug: parsed.data.slug }], NOT: { id: params.id } },
      select: { cnpj: true },
    })
    if (duplicate) {
      const msg = duplicate.cnpj === parsed.data.cnpj ? "CNPJ já cadastrado" : "Já existe uma empresa com este nome"
      return NextResponse.json({ error: msg }, { status: 400 })
    }

    let logoUrl: string | undefined
    if (logo.file && logo.ext) {
      // Observação: na Vercel o disco é somente leitura; para produção use um storage externo.
      const fileName = `${parsed.data.slug}-${Date.now()}.${logo.ext}`
      const logosDir = path.join(process.cwd(), "public", "logos")
      fs.mkdirSync(logosDir, { recursive: true })
      fs.writeFileSync(path.join(logosDir, fileName), Buffer.from(await logo.file.arrayBuffer()))
      logoUrl = `/logos/${fileName}`
    }

    const org = await prisma.organization.update({
      where: { id: params.id },
      data: { ...parsed.data, ...(logoUrl ? { logoUrl } : {}) },
    })
    return NextResponse.json(org)
  } catch (error) {
    console.error("Error updating organization:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
