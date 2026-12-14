// Prioridade no atendimento conforme a lei brasileira (conferido em planalto.gov.br em 14/12/2026).
//
// - Lei 10.048/2000, art. 1º (redação da Lei 14.626/2023): têm atendimento prioritário as pessoas com
//   deficiência, com transtorno do espectro autista, idosas com 60 anos ou mais, gestantes, lactantes,
//   pessoas com criança de colo, obesos, pessoas com mobilidade reduzida e doadores de sangue.
// - Mesmo artigo, § 1º (Lei 14.364/2022): acompanhantes são atendidos junto com o titular da prioridade.
// - § 2º: doadores de sangue são atendidos depois de todos os demais prioritários, apresentando
//   comprovante de doação com validade de 120 dias.
// - § 4º: sem guichê exclusivo, os prioritários são atendidos logo após o atendimento em andamento,
//   antes de quaisquer outras pessoas. Por isso a ordem da fila é sempre por nível de prioridade.
// - Estatuto da Pessoa Idosa (Lei 10.741/2003), art. 3º, § 2º (redação da Lei 14.423/2022): entre as
//   pessoas idosas, os maiores de 80 anos têm prioridade especial sobre os demais idosos; na saúde
//   (art. 15, § 7º) isso vale exceto em emergência.
//
// O nível numérico fica na coluna `priority` da fila e define a ordem: maior primeiro, depois quem
// entrou antes na fila da etapa.

export const PRIORITY_LEVEL = {
  /** Emergência: escolha da empresa, fica acima de tudo (a lei da pessoa idosa ressalva emergências). */
  URGENT: 10,
  /** Pessoa idosa com 80 anos ou mais. */
  ELDERLY_80: 7,
  /** Demais prioridades da Lei 10.048. */
  LEGAL: 5,
  /** Doador de sangue: depois de todos os demais prioritários. */
  BLOOD_DONOR: 3,
  NORMAL: 0,
} as const

export interface PriorityReason {
  label: string
  /** Texto curto para etiqueta e cupom. */
  short: string
  level: number
  /** Lembrete mostrado a quem gera a senha. */
  hint?: string
  /** Só existe em senhas antigas; não aparece para escolher. */
  legacy?: boolean
}

export const PRIORITY_REASONS = {
  NORMAL: { label: "Normal", short: "Normal", level: PRIORITY_LEVEL.NORMAL },
  IDOSO_80: {
    label: "Pessoa idosa com 80 anos ou mais",
    short: "Idoso 80+",
    level: PRIORITY_LEVEL.ELDERLY_80,
    hint: "Prioridade especial sobre os demais idosos (Estatuto da Pessoa Idosa, art. 3º, § 2º).",
  },
  IDOSO_60: { label: "Pessoa idosa (60 a 79 anos)", short: "Idoso 60+", level: PRIORITY_LEVEL.LEGAL },
  PCD: { label: "Pessoa com deficiência", short: "PcD", level: PRIORITY_LEVEL.LEGAL },
  TEA: { label: "Pessoa com autismo (TEA)", short: "TEA", level: PRIORITY_LEVEL.LEGAL },
  GESTANTE: { label: "Gestante", short: "Gestante", level: PRIORITY_LEVEL.LEGAL },
  LACTANTE: { label: "Lactante", short: "Lactante", level: PRIORITY_LEVEL.LEGAL },
  CRIANCA_COLO: { label: "Pessoa com criança de colo", short: "Criança de colo", level: PRIORITY_LEVEL.LEGAL },
  OBESO: { label: "Pessoa obesa", short: "Obeso", level: PRIORITY_LEVEL.LEGAL },
  MOBILIDADE_REDUZIDA: { label: "Pessoa com mobilidade reduzida", short: "Mobilidade reduzida", level: PRIORITY_LEVEL.LEGAL },
  DOADOR_SANGUE: {
    label: "Doador de sangue",
    short: "Doador de sangue",
    level: PRIORITY_LEVEL.BLOOD_DONOR,
    hint: "Peça o comprovante de doação dos últimos 120 dias. É atendido depois dos demais prioritários.",
  },
  URGENCIA: {
    label: "Urgência (emergência)",
    short: "Urgente",
    level: PRIORITY_LEVEL.URGENT,
    hint: "Passa na frente de todos. Use só em emergência.",
  },
  PREFERENCIAL: { label: "Preferencial", short: "Preferencial", level: PRIORITY_LEVEL.LEGAL, legacy: true },
} as const satisfies Record<string, PriorityReason>

export type PriorityReasonKey = keyof typeof PRIORITY_REASONS

export const SELECTABLE_REASONS = (Object.keys(PRIORITY_REASONS) as PriorityReasonKey[]).filter(
  (key) => !("legacy" in PRIORITY_REASONS[key]),
)

export function isPriorityReason(value: unknown): value is PriorityReasonKey {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(PRIORITY_REASONS, value)
}

/**
 * Motivo e nível de uma nova senha. Aceita o motivo (novo) ou o número antigo de prioridade
 * (0 normal, 5 preferencial, 10 urgente), para telas e integrações que ainda mandam só o número.
 */
export function resolvePriority(input: { priorityReason?: string | null; priority?: number | null }): {
  priority: number
  priorityReason: PriorityReasonKey | null
} {
  if (isPriorityReason(input.priorityReason)) {
    const key = input.priorityReason
    return { priority: PRIORITY_REASONS[key].level, priorityReason: key === "NORMAL" ? null : key }
  }
  const legacy = input.priority ?? 0
  if (legacy >= PRIORITY_LEVEL.URGENT) return { priority: PRIORITY_LEVEL.URGENT, priorityReason: "URGENCIA" }
  if (legacy >= PRIORITY_LEVEL.LEGAL) return { priority: PRIORITY_LEVEL.LEGAL, priorityReason: "PREFERENCIAL" }
  return { priority: PRIORITY_LEVEL.NORMAL, priorityReason: null }
}

/** Etiqueta para mostrar na fila e no cupom. Null para atendimento normal. */
export function priorityLabel(item: { priority?: number | null; priorityReason?: string | null }): string | null {
  if (isPriorityReason(item.priorityReason) && item.priorityReason !== "NORMAL") {
    return PRIORITY_REASONS[item.priorityReason].short
  }
  const level = item.priority ?? 0
  if (level >= PRIORITY_LEVEL.URGENT) return "Urgente"
  if (level > 0) return "Preferencial"
  return null
}

/** Ordem de chamada: maior nível primeiro; no mesmo nível, quem entrou antes na fila da etapa. */
export const QUEUE_ORDER = [{ priority: "desc" as const }, { queuedAt: "asc" as const }]

/** Mesma ordem, em memória (para testes e listas já carregadas). */
export function compareQueue(
  a: { priority?: number | null; queuedAt: Date | string },
  b: { priority?: number | null; queuedAt: Date | string },
): number {
  const byLevel = (b.priority ?? 0) - (a.priority ?? 0)
  if (byLevel !== 0) return byLevel
  return new Date(a.queuedAt).getTime() - new Date(b.queuedAt).getTime()
}
