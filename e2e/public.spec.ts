import { expect, test } from "@playwright/test"

test("página inicial e páginas legais abrem", async ({ page }) => {
  await page.goto("/")
  await expect(page.getByRole("link", { name: /Testar grátis/i }).first()).toBeVisible()

  await page.goto("/termos")
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/Termos/i)

  await page.goto("/privacidade")
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/Privacidade/i)
})

test("o sistema responde no endereço de saúde", async ({ request }) => {
  const res = await request.get("/api/health")
  expect(res.status()).toBe(200)
})

test("entrar com senha errada mostra o aviso", async ({ page }) => {
  await page.goto("/auth/login")
  await page.getByLabel("Email").fill("admin@e2e.test")
  await page.getByLabel("Senha").fill("senha-errada-999")
  await page.getByRole("button", { name: "Entrar", exact: true }).click()
  await expect(page.getByText("Email ou senha inválidos")).toBeVisible()
})
