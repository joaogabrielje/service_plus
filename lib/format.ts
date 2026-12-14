// Formatação de durações e datas usada nas telas.

/** Horas decimais -> "3h 05m". */
export function formatHours(hours: number): string {
  if (!Number.isFinite(hours) || hours <= 0) return "0h 00m"
  const totalMinutes = Math.round(hours * 60)
  const h = Math.floor(totalMinutes / 60)
  const m = totalMinutes % 60
  return `${h}h ${String(m).padStart(2, "0")}m`
}

/** Duração entre entrada e saída, em horas decimais (0 se não houver saída válida). */
export function durationHours(checkIn: Date | string, checkOut?: Date | string | null): number {
  if (!checkOut) return 0
  const diff = new Date(checkOut).getTime() - new Date(checkIn).getTime()
  return diff > 0 ? diff / 3_600_000 : 0
}

/** Atendimentos acima deste limite provavelmente têm a saída digitada errada. */
export const LONG_ATTENDANCE_HOURS = 12

/** Variação percentual; null quando não há base de comparação. */
export function growthPercent(current: number, previous: number): number | null {
  if (!previous) return null
  return ((current - previous) / previous) * 100
}

export function formatGrowth(value: number | null): string {
  if (value === null) return "—"
  return `${value >= 0 ? "+" : ""}${value.toFixed(1)}%`
}

/** Valor de <input type="datetime-local"> a partir de uma data. */
export function toDateTimeLocal(value: Date | string): string {
  const d = new Date(value)
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** "2025-10-02T14:14" -> "02/10/2025 14:14". */
export function formatDateTimeLocal(value: string): string {
  const [date, time] = value.split("T")
  if (!date || !time) return value
  const [y, m, d] = date.split("-")
  return `${d}/${m}/${y} ${time}`
}

export function capitalize(value?: string | null): string {
  if (!value) return ""
  return value.charAt(0).toUpperCase() + value.slice(1)
}
