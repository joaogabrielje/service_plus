import { expect, test } from "@playwright/test"
import { login } from "./helpers"

test("emitir senha, chamar e ver no painel sem o nome da pessoa", async ({ page }) => {
  await login(page, "admin@e2e.test")

  // Sigla de 1 a 3 letras, diferente a cada execução.
  const prefix = "Q" + String.fromCharCode(65 + (Date.now() % 26)) + String.fromCharCode(65 + Math.floor(Date.now() / 26) % 26)
  const service = await page.request.post("/api/services", { data: { name: `Triagem ${prefix}`, prefix } })
  expect(service.ok(), await service.text()).toBeTruthy()
  const serviceId: string = (await service.json()).service?.id
  expect(serviceId).toBeTruthy()

  const visitor = "Maria Visitante E2E"
  const ticket = await page.request.post("/api/queues", { data: { serviceId, visitorName: visitor } })
  expect(ticket.ok(), await ticket.text()).toBeTruthy()
  const ticketBody = await ticket.json()
  const code: string = ticketBody.item?.ticketCode ?? ticketBody.ticketCode
  expect(code.startsWith(prefix)).toBeTruthy()

  const called = await page.request.post("/api/queues/call-next", { data: { serviceId, counter: "Guichê 1" } })
  expect(called.ok(), await called.text()).toBeTruthy()
  expect((await called.json()).item.ticketCode).toBe(code)

  await page.goto("/painel")
  await expect(page.getByText(code).first()).toBeVisible()
  await expect(page.getByText("Guichê 1").first()).toBeVisible()
  await expect(page.getByText(visitor)).toHaveCount(0)
})

test("atendente não abre a tela de relatórios da gestão", async ({ page }) => {
  await login(page, "atendente@e2e.test")
  const res = await page.request.get("/api/reports/queue?days=7")
  expect(res.status()).toBe(403)
})
