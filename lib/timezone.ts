// Limites de dia, semana e mês no fuso da empresa, não no fuso do servidor (UTC na Vercel).
// Sem isso, depois das 21h no Brasil o "hoje" do servidor já é o dia seguinte.

export const APP_TIMEZONE = process.env.APP_TIMEZONE || "America/Sao_Paulo"

interface ZonedParts {
  year: number
  month: number // 1-12
  day: number
  weekday: number // 0 = domingo
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

function getParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    weekday: "short",
    hourCycle: "h23",
  }).formatToParts(date)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ""
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    hour: Number(get("hour")),
    minute: Number(get("minute")),
    second: Number(get("second")),
    weekday: WEEKDAYS.indexOf(get("weekday")),
  }
}

export function zonedParts(date: Date, timeZone = APP_TIMEZONE): ZonedParts {
  const p = getParts(date, timeZone)
  return { year: p.year, month: p.month, day: p.day, weekday: p.weekday }
}

/** Hora (0-23) no fuso da empresa. */
export function zonedHour(date: Date, timeZone = APP_TIMEZONE): number {
  return getParts(date, timeZone).hour % 24
}

/** Diferença (ms) entre o relógio do fuso e o UTC naquele instante. */
function offsetMs(date: Date, timeZone: string): number {
  const p = getParts(date, timeZone)
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
  return asUtc - Math.floor(date.getTime() / 1000) * 1000
}

/** Instante em que o relógio do fuso marca a data/hora dada (mês 1-12; dia pode transbordar). */
export function zonedTime(year: number, month: number, day: number, hour = 0, minute = 0, timeZone = APP_TIMEZONE): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute)
  const first = guess - offsetMs(new Date(guess), timeZone)
  // Segunda passada cobre mudanças de horário de verão.
  return new Date(guess - offsetMs(new Date(first), timeZone))
}

export interface Range {
  start: Date
  end: Date // exclusivo
}

export function dayRange(date: Date, timeZone = APP_TIMEZONE): Range {
  const p = zonedParts(date, timeZone)
  return { start: zonedTime(p.year, p.month, p.day, 0, 0, timeZone), end: zonedTime(p.year, p.month, p.day + 1, 0, 0, timeZone) }
}

/** Semana de domingo a sábado. weeksAgo = 1 para a semana anterior. */
export function weekRange(date: Date, weeksAgo = 0, timeZone = APP_TIMEZONE): Range {
  const p = zonedParts(date, timeZone)
  const startDay = p.day - p.weekday - weeksAgo * 7
  return {
    start: zonedTime(p.year, p.month, startDay, 0, 0, timeZone),
    end: zonedTime(p.year, p.month, startDay + 7, 0, 0, timeZone),
  }
}

/** Mês corrente (monthsAgo = 0) ou anteriores. */
export function monthRange(date: Date, monthsAgo = 0, timeZone = APP_TIMEZONE): Range & { year: number; month: number } {
  const p = zonedParts(date, timeZone)
  const first = new Date(Date.UTC(p.year, p.month - 1 - monthsAgo, 1))
  const year = first.getUTCFullYear()
  const month = first.getUTCMonth() + 1
  return {
    year,
    month,
    start: zonedTime(year, month, 1, 0, 0, timeZone),
    end: zonedTime(year, month + 1, 1, 0, 0, timeZone),
  }
}

/** Chave "aaaa-mm-dd" do dia no fuso, para contar dias distintos. */
export function dayKey(date: Date, timeZone = APP_TIMEZONE): string {
  const p = zonedParts(date, timeZone)
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`
}

const MONTHS_PT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"]

export function monthLabel(year: number, month: number): string {
  return `${MONTHS_PT[month - 1]}/${year}`
}
