import { expect, type Page } from "@playwright/test"

export const E2E_PASSWORD = "senha-e2e-123"

export async function login(page: Page, email: string, password = E2E_PASSWORD) {
  await page.goto("/auth/login")
  await page.getByLabel("Email").fill(email)
  await page.getByLabel("Senha").fill(password)
  await page.getByRole("button", { name: "Entrar", exact: true }).click()
  await expect(page).toHaveURL(/\/dashboard/)
}

/** CNPJ válido diferente a cada execução (só para testes). */
export function testCnpj(): string {
  const base = String(Date.now()).slice(-8).padStart(8, "0") + "0001"
  const digit = (nums: string, weights: number[]) => {
    const sum = nums.split("").reduce((acc, n, i) => acc + Number(n) * weights[i], 0)
    const rest = sum % 11
    return rest < 2 ? 0 : 11 - rest
  }
  const d1 = digit(base, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])
  const d2 = digit(base + d1, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])
  return `${base}${d1}${d2}`
}
