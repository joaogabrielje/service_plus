import type { NextAuthOptions } from "next-auth"
import CredentialsProvider from "next-auth/providers/credentials"
import GoogleProvider from "next-auth/providers/google"
import { PrismaAdapter } from "@next-auth/prisma-adapter"
import { prisma } from "@/lib/prisma"
import bcrypt from "bcryptjs"

const providers: NextAuthOptions["providers"] = []

if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
  providers.push(
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      // Liga o Google à conta que já existe com o mesmo e-mail (cadastrada com senha).
      // Só é aceito com e-mail verificado pelo Google (checado no callback signIn).
      allowDangerousEmailAccountLinking: true,
      authorization: {
        params: {
          prompt: "select_account consent",
          access_type: "offline",
          response_type: "code",
        },
      },
    }),
  )
}

providers.push(
  CredentialsProvider({
    name: "credentials",
    credentials: {
      email: { label: "Email", type: "email" },
      password: { label: "Password", type: "password" },
    },
    async authorize(credentials) {
      const email = credentials?.email?.trim()
      const password = credentials?.password
      if (!email || !password) return null

      const user = await prisma.user.findFirst({
        where: { email: { equals: email, mode: "insensitive" } },
      })
      // Nunca registrar senha, hash ou dados do usuário em log.
      if (!user || !user.password || user.status !== "ACTIVE") return null

      const isPasswordValid = await bcrypt.compare(password, user.password)
      if (!isPasswordValid) return null

      return { id: user.id, email: user.email, name: user.name }
    },
  }),
)

export const authOptions: NextAuthOptions = {
  debug: process.env.NODE_ENV === "development" && process.env.NEXTAUTH_DEBUG === "true",
  adapter: PrismaAdapter(prisma),
  providers,
  session: {
    strategy: "jwt",
  },
  callbacks: {
    async signIn({ user, account, profile }) {
      if (account?.provider === "google" && (profile as { email_verified?: boolean } | undefined)?.email_verified !== true) {
        return false
      }
      // Bloqueia contas desativadas (vale para Google e credenciais).
      if (user?.id) {
        const dbUser = await prisma.user.findUnique({ where: { id: user.id }, select: { status: true } })
        if (dbUser && dbUser.status !== "ACTIVE") return false
      }
      return true
    },
    async jwt({ token, user, profile }) {
      if (user) {
        token.id = user.id
        const picture = user.image || (profile as { picture?: string } | undefined)?.picture
        if (picture) {
          token.image = picture
          if (!user.image) {
            await prisma.user
              .update({ where: { id: user.id }, data: { image: picture } })
              .catch(() => undefined)
          }
        }
      }

      // Recarrega status, empresa e papel a cada renovação do token,
      // para que desativações e trocas de papel valham sem novo login.
      if (token.id) {
        try {
          const dbUser = await prisma.user.findUnique({
            where: { id: token.id as string },
            select: { status: true },
          })
          if (!dbUser || dbUser.status !== "ACTIVE") {
            token.id = undefined
            token.orgId = undefined
            token.role = undefined
            return token
          }
          const membership = await prisma.membership.findFirst({
            where: { userId: token.id as string, isDeleted: false, status: "ACTIVE" },
            orderBy: { createdAt: "asc" },
          })
          token.orgId = membership?.orgId
          token.role = membership?.role
        } catch {
          token.orgId = undefined
          token.role = undefined
        }
      }
      return token
    },
    async session({ session, token }) {
      if (token && session.user) {
        session.user.id = token.id as string
        session.user.orgId = (token.orgId as string | undefined) ?? null
        session.user.role = (token.role as string | undefined) ?? null
        session.user.image = (token.image as string | undefined) ?? session.user.image
      }
      return session
    },
  },
  pages: {
    signIn: "/auth/login",
  },
}

export const isGoogleEnabled = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)
