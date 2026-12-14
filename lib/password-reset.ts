import { createHash, randomBytes } from "crypto"
import { prisma } from "@/lib/prisma"
import { appBaseUrl, sendEmail } from "@/lib/email"

const RESET_PREFIX = "password-reset:"
export const RESET_TOKEN_TTL_MINUTES = 30
export const INVITE_TOKEN_TTL_MINUTES = 60 * 24 * 3

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex")
}

/** Cria um token de uso único (guardado só como hash) e devolve o token em texto para o link. */
export async function createPasswordResetToken(userId: string, ttlMinutes = RESET_TOKEN_TTL_MINUTES) {
  const token = randomBytes(32).toString("hex")
  const identifier = `${RESET_PREFIX}${userId}`
  await prisma.verificationToken.deleteMany({ where: { identifier } })
  await prisma.verificationToken.create({
    data: {
      identifier,
      token: hashToken(token),
      expires: new Date(Date.now() + ttlMinutes * 60 * 1000),
    },
  })
  return token
}

/** Valida o token e devolve o id do usuário. O token é apagado (uso único). */
export async function consumePasswordResetToken(token: string): Promise<string | null> {
  const record = await prisma.verificationToken.findUnique({ where: { token: hashToken(token) } })
  if (!record || !record.identifier.startsWith(RESET_PREFIX)) return null
  await prisma.verificationToken.delete({ where: { token: record.token } })
  if (record.expires.getTime() < Date.now()) return null
  return record.identifier.slice(RESET_PREFIX.length)
}

export function resetUrl(token: string) {
  return `${appBaseUrl()}/auth/reset-password?token=${token}`
}

export async function sendPasswordResetEmail(email: string, token: string) {
  const url = resetUrl(token)
  return sendEmail(
    email,
    "Redefinição de senha",
    `<p>Olá,</p><p>Para redefinir sua senha, clique no link abaixo. Ele vale por ${RESET_TOKEN_TTL_MINUTES} minutos.</p><p><a href="${url}">${url}</a></p><p>Se você não pediu, ignore este e-mail.</p>`,
  )
}

export async function sendInviteEmail(email: string, orgName: string, token: string) {
  const url = resetUrl(token)
  const safeOrg = orgName.replace(/[<>&"]/g, "")
  return sendEmail(
    email,
    `Convite para ${safeOrg} no AttendanceHub`,
    `<p>Olá,</p><p>Você foi adicionado à empresa <strong>${safeOrg}</strong> no AttendanceHub.</p><p>Crie sua senha pelo link abaixo (válido por 3 dias):</p><p><a href="${url}">${url}</a></p>`,
  )
}
