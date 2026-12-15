// Alerta de erros (Sentry) no navegador. Desligado enquanto NEXT_PUBLIC_SENTRY_DSN estiver vazio.
import * as Sentry from "@sentry/nextjs"

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN

if (dsn) {
  Sentry.init({ dsn, tracesSampleRate: 0, sendDefaultPii: false })
}
