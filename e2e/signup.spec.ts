import { expect, test } from "@playwright/test"
import { testCnpj } from "./helpers"

test("cliente cria a empresa sozinho e entra no teste grátis", async ({ page }) => {
  const stamp = Date.now()
  await page.goto("/auth/criar-empresa")
  await page.getByLabel("Nome da empresa ou órgão").fill(`Clínica Teste ${stamp}`)
  await page.getByLabel("CNPJ").fill(testCnpj())
  await page.getByLabel("Seu nome").fill("Pessoa Teste")
  await page.getByLabel("Seu e-mail").fill(`dono-${stamp}@e2e.test`)
  await page.getByLabel("Senha", { exact: true }).fill("senha-e2e-123")
  await page.getByLabel("Confirmar senha").fill("senha-e2e-123")
  await page.getByRole("checkbox").check()
  await page.getByRole("button", { name: /Criar empresa/ }).click()

  await expect(page).toHaveURL(/\/dashboard\/services/)
  await expect(page.getByText(/teste grátis/i).first()).toBeVisible()
})
