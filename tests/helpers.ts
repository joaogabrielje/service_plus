import { vi } from "vitest"

export type FakeUser = { id: string; role?: string | null; orgId?: string | null; email?: string }

// Sessão falsa controlada pelos testes (null = não logado).
export const sessionState: { user: FakeUser | null } = { user: null }

export function setSession(user: FakeUser | null) {
  sessionState.user = user
}

export function jsonRequest(url: string, method: string, body?: unknown) {
  return new Request(`http://localhost${url}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

// Prisma falso: cada modelo é um objeto de funções mockadas.
/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyFn = (...args: any[]) => Promise<any>
const fn = (impl: AnyFn) => vi.fn<AnyFn>(impl)

function model() {
  return {
    findMany: fn(async () => []),
    findFirst: fn(async () => null),
    findUnique: fn(async () => null),
    create: fn(async ({ data }) => ({ id: "new-id", ...data })),
    update: fn(async ({ data }) => ({ id: "upd-id", ...data })),
    upsert: fn(async () => ({ id: "ups-id" })),
    delete: fn(async () => ({})),
    deleteMany: fn(async () => ({ count: 0 })),
    updateMany: fn(async () => ({ count: 1 })),
    count: fn(async () => 0),
    groupBy: fn(async () => []),
  }
}

export function createPrismaMock() {
  const mock = {
    user: model(),
    membership: model(),
    customer: model(),
    attendance: model(),
    supportType: model(),
    organization: model(),
    organizationLinkRequest: model(),
    queue: model(),
    queueStep: model(),
    service: model(),
    serviceAttendant: model(),
    serviceDesk: model(),
    verificationToken: model(),
    session: model(),
    $queryRaw: vi.fn(async () => [{ ok: 1 }]),
    $transaction: vi.fn(async (arg: unknown) => {
      if (typeof arg === "function") return (arg as (tx: unknown) => unknown)(mock)
      return Promise.all(arg as Promise<unknown>[])
    }),
  }
  return mock
}
