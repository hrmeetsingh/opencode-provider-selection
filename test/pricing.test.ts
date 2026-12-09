import { describe, expect, it } from "vitest"
import {
  baseCost,
  comparePrice,
  costValues,
  formatCost,
  formatDelta,
  formatLimit,
  formatPerMillion,
  totalCost,
} from "../src/shared/pricing.js"

describe("pricing", () => {
  it("prefers an untiered cost entry", () => {
    const cost = [
      { tier: { type: "context" as const, size: 200_000 }, input: 6, output: 22 },
      { input: 3, output: 15 },
    ]
    expect(baseCost(cost)).toEqual({ input: 3, output: 15 })
  })

  it("uses the smallest tier when every entry is tiered", () => {
    const cost = [
      { tier: { type: "context" as const, size: 400_000 }, input: 6, output: 22 },
      { tier: { type: "context" as const, size: 200_000 }, input: 3, output: 15 },
    ]
    expect(baseCost(cost)?.input).toBe(3)
  })

  it("extracts cache prices", () => {
    expect(
      costValues({ input: 1, output: 2, cache: { read: 0.1, write: 0.2 } }),
    ).toEqual({ input: 1, output: 2, cacheRead: 0.1, cacheWrite: 0.2 })
  })

  it("requires both input and output for a total", () => {
    expect(totalCost(3, 15)).toBe(18)
    expect(totalCost(3, undefined)).toBeUndefined()
    expect(totalCost(Number.NaN, 1)).toBeUndefined()
  })

  it("sorts unknown prices last", () => {
    expect(comparePrice(undefined, undefined)).toBe(0)
    expect(comparePrice(undefined, 1)).toBe(1)
    expect(comparePrice(1, undefined)).toBe(-1)
    expect(comparePrice(1, 2)).toBe(-1)
  })

  it("formats prices, limits, and deltas", () => {
    expect(formatCost(3)).toBe("$3.00")
    expect(formatCost(0.0035)).toBe("$0.0035")
    expect(formatCost(undefined)).toBe("—")
    expect(formatPerMillion(3)).toBe("$3.00 /1M")
    expect(formatLimit(200_000)).toBe("200K")
    expect(formatLimit(1_000_000)).toBe("1M")
    expect(formatLimit(1_500)).toBe("1.5K")
    expect(formatDelta(18, 18)).toBe("cheapest")
    expect(formatDelta(27, 18)).toBe("+$9.00 /1M (+50%)")
    expect(formatDelta(undefined, 18)).toBe("—")
  })
})
