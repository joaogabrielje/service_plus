// Formato das senhas, sem acesso ao banco (pode ser usado nas telas).

/** Sigla da fila geral, para senhas sem serviço. */
export function ticketPrefix(priority?: number | null): "A" | "P" {
  return (priority ?? 0) > 0 ? "P" : "A"
}

/** Sigla de um serviço: 1 a 3 letras maiúsculas, sem acento. */
export const SERVICE_PREFIX_PATTERN = /^[A-Z]{1,3}$/

export function normalizePrefix(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z]/g, "")
}

export function formatTicket(prefix: string, number: number): string {
  return `${prefix}${String(number).padStart(3, "0")}`
}
