import { defineConfig, devices } from "@playwright/test"

// Testes no navegador de verdade. Rodam no GitHub Actions (job "e2e" em .github/workflows/ci.yml)
// contra um banco Postgres vazio, com o app já compilado (npm run build).
// Para rodar na sua máquina: suba um banco de teste, defina DATABASE_URL, rode
// `npx prisma migrate deploy && node e2e/seed.js && npm run build`, depois `npx playwright test`.
const port = Number(process.env.E2E_PORT || 3100)
const baseURL = process.env.E2E_BASE_URL || `http://localhost:${port}`

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `npx next start -p ${port}`,
        url: `${baseURL}/api/health`,
        timeout: 120_000,
        reuseExistingServer: !process.env.CI,
      },
})
