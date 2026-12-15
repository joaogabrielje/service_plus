"use client"

import type React from "react"

import { SessionProvider } from "next-auth/react"

export function AuthProvider({ children }: { children: React.ReactNode }) {
  // Renova a sessão a cada 50 s: o cookie volta com a conferência no banco em dia, e as chamadas
  // à API no meio do caminho não precisam consultar o banco de novo (ver lib/auth.ts).
  return <SessionProvider refetchInterval={50}>{children}</SessionProvider>
}
