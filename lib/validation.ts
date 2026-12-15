import { z } from "zod"
import { NextResponse } from "next/server"
import { ASSIGNABLE_ROLES } from "@/lib/roles"
import { isPriorityReason } from "@/lib/priority"
import { normalizePrefix, SERVICE_PREFIX_PATTERN } from "@/lib/ticket-format"

const trimmed = (max = 255) => z.string().trim().max(max)
const optionalText = (max = 255) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null))

export const emailSchema = z.string().trim().toLowerCase().email("E-mail inválido").max(254)
export const passwordSchema = z
  .string()
  .min(8, "A senha deve ter pelo menos 8 caracteres")
  .max(128, "A senha deve ter no máximo 128 caracteres")
export const idSchema = z.string().trim().min(1).max(64)
export const assignableRoleSchema = z.enum(ASSIGNABLE_ROLES, {
  errorMap: () => ({ message: "Função inválida" }),
})

export const registerSchema = z.object({
  name: trimmed(120).min(2, "Nome deve ter pelo menos 2 caracteres"),
  email: emailSchema,
  password: passwordSchema,
})

/** Cadastro de empresa pelo próprio cliente (período de teste). */
export const companySignupSchema = z.object({
  name: trimmed(120).min(2, "Nome deve ter pelo menos 2 caracteres"),
  email: emailSchema,
  password: passwordSchema,
  companyName: trimmed(160).min(2, "Informe o nome da empresa"),
  cnpj: z.string().trim().max(20),
  phone: optionalText(30),
  city: optionalText(120),
  state: optionalText(2),
  acceptTerms: z.literal(true, { errorMap: () => ({ message: "Aceite os termos de uso para continuar" }) }),
  // Campo escondido: robôs costumam preencher. Pessoas deixam vazio.
  website: z.string().max(200).optional(),
})

export const forgotPasswordSchema = z.object({ email: emailSchema })
export const resetPasswordSchema = z.object({
  token: z.string().trim().min(32).max(128),
  password: passwordSchema,
})
export const setPasswordSchema = z.object({
  password: passwordSchema,
  currentPassword: z.string().max(128).optional(),
})

const isoDate = z
  .string()
  .refine((v) => !Number.isNaN(new Date(v).getTime()), "Data inválida")

export const attendanceCreateSchema = z
  .object({
    checkIn: isoDate,
    checkOut: isoDate.optional().nullable(),
    customerId: idSchema.optional().nullable(),
    supportTypeId: idSchema.optional().nullable(),
    supportMode: z.enum(["remoto", "presencial"]).optional().nullable().or(z.literal("")),
    notes: optionalText(2000),
  })
  .refine((d) => !d.checkOut || new Date(d.checkOut) > new Date(d.checkIn), {
    message: "A data e hora de saída deve ser posterior à data e hora de entrada",
    path: ["checkOut"],
  })

export const attendanceUpdateSchema = z
  .object({
    checkIn: isoDate.optional(),
    checkOut: isoDate.optional().nullable(),
  })
  .refine((d) => !d.checkOut || !d.checkIn || new Date(d.checkOut) > new Date(d.checkIn), {
    message: "A data e hora de saída deve ser posterior à data e hora de entrada",
    path: ["checkOut"],
  })

export const customerSchema = z.object({
  orgId: idSchema.optional(),
  name: trimmed(160).min(3, "Nome é obrigatório e deve ter pelo menos 3 caracteres"),
  email: z
    .string()
    .trim()
    .max(254)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || z.string().email().safeParse(v).success, "E-mail inválido"),
  cpfCnpj: optionalText(20),
  phone1: optionalText(30),
  phone2: optionalText(30),
  address: optionalText(),
  number: optionalText(20),
  neighborhood: optionalText(120),
  city: optionalText(120),
  state: optionalText(2),
  cep: optionalText(10),
  tipoPessoa: z.enum(["FISICA", "JURIDICA"]).optional().nullable().or(z.literal("").transform(() => null)),
  obs: optionalText(2000),
  tags: z.array(trimmed(40)).max(20).optional().default([]),
  preferredContact: optionalText(30),
})

export const supportTypeCreateSchema = z.object({
  name: trimmed(80).min(3, "Nome deve ter pelo menos 3 caracteres"),
  orgId: idSchema.optional(),
})
export const supportTypeUpdateSchema = z.object({
  id: idSchema,
  name: trimmed(80).min(3).optional(),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
})

export const membershipCreateSchema = z.object({
  userId: idSchema,
  orgId: idSchema.optional(),
  role: assignableRoleSchema,
})
export const membershipUpdateSchema = z.object({
  userId: idSchema,
  orgId: idSchema.optional(),
  role: assignableRoleSchema.optional(),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
})

export const companyUserCreateSchema = z.object({
  name: trimmed(120).min(2, "Nome deve ter pelo menos 2 caracteres"),
  email: emailSchema,
  role: assignableRoleSchema,
  orgId: idSchema.optional(),
})
export const companyUserUpdateSchema = z.object({
  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
  role: assignableRoleSchema.optional(),
})

export const linkUserSchema = z.union([
  z.object({ userId: idSchema, orgId: idSchema, role: assignableRoleSchema }),
  z.object({ email: emailSchema, password: z.string().min(1).max(128), role: assignableRoleSchema.optional() }),
])

export const linkRequestCreateSchema = z
  .object({
    orgId: idSchema.optional(),
    cnpj: z.string().trim().max(20).optional(),
  })
  .refine((d) => d.orgId || d.cnpj, { message: "Informe o CNPJ da empresa" })

export const linkRequestDecisionSchema = z.object({
  action: z.enum(["APPROVE", "REJECT"]),
  role: assignableRoleSchema.optional(),
})

// A senha pode sair para um cliente cadastrado, para um nome digitado na hora ou sem nome.
const priorityReasonSchema = z
  .string()
  .refine(isPriorityReason, { message: "Motivo de prioridade inválido" })
  .optional()
  .nullable()

export const queueCreateSchema = z.object({
  customerId: idSchema.optional().nullable(),
  visitorName: optionalText(120),
  /** Número antigo (0 normal, 5 preferencial, 10 urgente). Prefira priorityReason. */
  priority: z.coerce.number().int().min(0).max(10).optional().nullable(),
  priorityReason: priorityReasonSchema,
  serviceId: idSchema.optional().nullable(),
  targetUserId: idSchema.optional().nullable(),
  scheduledAt: isoDate.optional().nullable(),
})
export const queueUpdateSchema = z.object({
  id: idSchema,
  status: z.enum(["WAITING", "CALLED", "IN_PROGRESS", "DONE", "NO_SHOW"]).optional(),
  attendantId: idSchema.optional().nullable(),
  /** Chama de novo no painel a senha que já está em atendimento. */
  recall: z.boolean().optional(),
  counter: optionalText(30),
})
export const queueCallNextSchema = z.object({
  counter: optionalText(30),
  /** Chamar só deste serviço. Vazio = todos os serviços da pessoa. */
  serviceId: idSchema.optional().nullable(),
  /** Serviços que o guichê está atendendo agora (parte dos serviços da pessoa). */
  serviceIds: z.array(idSchema).max(30).optional(),
})
export const queueForwardSchema = z.object({
  id: idSchema,
  /** Serviço de destino. Vazio = fila geral (ou só o profissional, se informado). */
  serviceId: idSchema.optional().nullable(),
  /** Profissional que vai receber a senha. */
  targetUserId: idSchema.optional().nullable(),
  position: z.enum(["start", "end"]).default("end"),
  note: optionalText(200),
})

const serviceName = trimmed(60).min(2, "Nome do serviço é obrigatório")
const servicePrefix = z
  .string()
  .transform(normalizePrefix)
  .refine((v) => SERVICE_PREFIX_PATTERN.test(v), { message: "A sigla deve ter de 1 a 3 letras" })

export const serviceCreateSchema = z.object({
  name: serviceName,
  prefix: servicePrefix,
  attendantIds: z.array(idSchema).max(200).optional(),
})
export const serviceUpdateSchema = z.object({
  id: idSchema,
  name: serviceName.optional(),
  prefix: servicePrefix.optional(),
  isActive: z.boolean().optional(),
  attendantIds: z.array(idSchema).max(200).optional(),
})

export const organizationFieldsSchema = z.object({
  name: trimmed(160).min(2, "Nome é obrigatório"),
  cnpj: z.string().trim().max(20),
  ie: optionalText(30),
  cep: optionalText(10),
  address: trimmed(255).min(1, "Endereço é obrigatório"),
  state: optionalText(2),
  city: optionalText(120),
  number: optionalText(20),
  email: optionalText(254),
  phone: optionalText(30),
  primaryColor: optionalText(20),
  secondaryColor: optionalText(20),
})

/** Lê e valida o corpo JSON. Em caso de erro devolve uma resposta 400 com a primeira mensagem. */
export async function parseJson<T extends z.ZodTypeAny>(
  request: Request,
  schema: T,
): Promise<{ ok: true; data: z.output<T> } | { ok: false; response: NextResponse }> {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return { ok: false, response: NextResponse.json({ error: "Corpo da requisição inválido" }, { status: 400 }) }
  }
  return parseData(body, schema)
}

export function parseData<T extends z.ZodTypeAny>(
  body: unknown,
  schema: T,
): { ok: true; data: z.output<T> } | { ok: false; response: NextResponse } {
  const result = schema.safeParse(body)
  if (!result.success) {
    const message = result.error.issues[0]?.message || "Dados inválidos"
    return { ok: false, response: NextResponse.json({ error: message }, { status: 400 }) }
  }
  return { ok: true, data: result.data }
}

export function formDataToObject(formData: FormData, keys: string[]): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {}
  for (const key of keys) {
    const value = formData.get(key)
    out[key] = typeof value === "string" ? value : undefined
  }
  return out
}

const deskName = z
  .string()
  .trim()
  .min(1, "Informe o nome do local")
  .max(30, "Nome do local muito longo")
export const deskCreateSchema = z.object({ name: deskName })
export const deskUpdateSchema = z.object({
  id: idSchema,
  name: deskName.optional(),
  isActive: z.boolean().optional(),
})
export const deskOpenSchema = z.object({
  deskId: idSchema,
  /** Serviços que vai atender neste local (parte dos serviços da pessoa). Vazio = todos. */
  serviceIds: z.array(idSchema).max(30).optional(),
})
export const deskCloseSchema = z.object({
  /** Só o gestor informa: libera um local aberto por outra pessoa. */
  deskId: idSchema.optional(),
})
