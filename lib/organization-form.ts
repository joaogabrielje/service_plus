import { NextResponse } from "next/server"
import { validarCNPJ } from "@/utils/validateCnpj"
import { formDataToObject, organizationFieldsSchema, parseData } from "@/lib/validation"

const FIELDS = [
  "name", "cnpj", "ie", "cep", "address", "state", "city", "number", "email", "phone", "primaryColor", "secondaryColor",
]

const LOGO_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
}
export const MAX_LOGO_BYTES = 2 * 1024 * 1024

export function slugify(name: string) {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
}

/** Valida os campos do formulário de empresa. CNPJ é guardado só com dígitos. */
export function parseOrganizationForm(formData: FormData) {
  const parsed = parseData(formDataToObject(formData, FIELDS), organizationFieldsSchema)
  if (!parsed.ok) return parsed
  const cnpj = parsed.data.cnpj.replace(/\D/g, "")
  if (!validarCNPJ(cnpj)) {
    return { ok: false as const, response: NextResponse.json({ error: "CNPJ inválido" }, { status: 400 }) }
  }
  return { ok: true as const, data: { ...parsed.data, cnpj, slug: slugify(parsed.data.name) } }
}

/** Logo opcional: só PNG, JPEG ou WEBP de até 2 MB (SVG é recusado porque pode conter script). */
export function validateLogo(file: FormDataEntryValue | null):
  | { ok: true; file: File | null; ext: string | null }
  | { ok: false; error: string } {
  if (!file || typeof file === "string" || file.size === 0) return { ok: true, file: null, ext: null }
  const ext = LOGO_TYPES[file.type]
  if (!ext) return { ok: false, error: "Logo deve ser PNG, JPG ou WEBP" }
  if (file.size > MAX_LOGO_BYTES) return { ok: false, error: "Logo deve ter no máximo 2 MB" }
  return { ok: true, file, ext }
}
