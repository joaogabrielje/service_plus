"use client"

import * as Sentry from "@sentry/nextjs"
import { useEffect } from "react"

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    Sentry.captureException(error)
  }, [error])

  return (
    <html lang="pt-BR">
      <body style={{ fontFamily: "sans-serif", padding: 40, textAlign: "center" }}>
        <h1>Algo deu errado</h1>
        <p>Tente de novo. Se continuar, fale com o suporte.</p>
        <button onClick={reset} style={{ marginTop: 16, padding: "8px 16px" }}>
          Tentar de novo
        </button>
      </body>
    </html>
  )
}
