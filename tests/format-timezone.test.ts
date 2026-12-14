import { describe, expect, it } from "vitest"
import { durationHours, formatDateTimeLocal, formatGrowth, formatHours, growthPercent } from "@/lib/format"
import { dayKey, dayRange, monthLabel, monthRange, weekRange } from "@/lib/timezone"

const TZ = "America/Sao_Paulo"

describe("lib/format", () => {
  it("formata horas com minutos de dois dígitos", () => {
    expect(formatHours(3.0833)).toBe("3h 05m")
    expect(formatHours(48)).toBe("48h 00m")
    expect(formatHours(0)).toBe("0h 00m")
    expect(formatHours(Number.NaN)).toBe("0h 00m")
    expect(formatHours(1.9999)).toBe("2h 00m")
  })

  it("calcula a duração só quando há saída depois da entrada", () => {
    expect(durationHours("2026-12-14T14:00:00Z", "2026-12-14T16:30:00Z")).toBe(2.5)
    expect(durationHours("2026-12-14T14:00:00Z", null)).toBe(0)
    expect(durationHours("2026-12-14T14:00:00Z", "2026-12-14T13:00:00Z")).toBe(0)
  })

  it("não inventa crescimento quando não há base", () => {
    expect(growthPercent(10, 0)).toBeNull()
    expect(formatGrowth(null)).toBe("—")
    expect(formatGrowth(growthPercent(15, 10))).toBe("+50.0%")
  })

  it("mostra a data do campo datetime-local em pt-BR", () => {
    expect(formatDateTimeLocal("2025-10-02T14:14")).toBe("02/10/2025 14:14")
  })
})

describe("lib/timezone", () => {
  it("23h30 em São Paulo ainda é o mesmo dia, embora já seja o dia seguinte em UTC", () => {
    const late = new Date("2026-12-14T23:30:00-03:00")
    expect(dayKey(late, TZ)).toBe("2026-12-14")
    const { start, end } = dayRange(late, TZ)
    expect(start.toISOString()).toBe("2026-12-14T03:00:00.000Z")
    expect(end.toISOString()).toBe("2026-12-15T03:00:00.000Z")
  })

  it("semana começa no domingo", () => {
    // 14/12/2026 é uma segunda-feira.
    const { start, end } = weekRange(new Date("2026-12-14T10:00:00-03:00"), 0, TZ)
    expect(start.toISOString()).toBe("2026-12-13T03:00:00.000Z")
    expect(end.toISOString()).toBe("2026-12-20T03:00:00.000Z")
    const prev = weekRange(new Date("2026-12-14T10:00:00-03:00"), 1, TZ)
    expect(prev.end.toISOString()).toBe(start.toISOString())
  })

  it("limites do mês, inclusive na virada do ano", () => {
    const now = new Date("2026-01-01T01:00:00-03:00")
    const current = monthRange(now, 0, TZ)
    expect(current.start.toISOString()).toBe("2026-01-01T03:00:00.000Z")
    expect(current.end.toISOString()).toBe("2026-02-01T03:00:00.000Z")
    const previous = monthRange(now, 1, TZ)
    expect([previous.year, previous.month]).toEqual([2025, 12])
    expect(previous.end.toISOString()).toBe(current.start.toISOString())
    expect(monthLabel(previous.year, previous.month)).toBe("dez/2025")
  })
})
