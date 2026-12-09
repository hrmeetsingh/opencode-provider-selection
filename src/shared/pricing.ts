import type { ModelCost } from "./types.js"

export interface CostValues {
  readonly input?: number
  readonly output?: number
  readonly cacheRead?: number
  readonly cacheWrite?: number
}

/** Picks base-tier pricing: the untiered entry, or the smallest tier when every entry is tiered. */
export function baseCost(cost: readonly ModelCost[] | undefined): ModelCost | undefined {
  if (!cost || cost.length === 0) return undefined
  const untiered = cost.filter((entry) => !entry.tier)
  const pool = untiered.length > 0 ? untiered : cost
  return [...pool].sort((left, right) => (left.tier?.size ?? 0) - (right.tier?.size ?? 0))[0]
}

export function costValues(cost: ModelCost | undefined): CostValues {
  return {
    input: cost?.input,
    output: cost?.output,
    cacheRead: cost?.cache?.read,
    cacheWrite: cost?.cache?.write,
  }
}

/** Input + output per 1M tokens. Unknown when either component is missing. */
export function totalCost(input: number | undefined, output: number | undefined): number | undefined {
  if (typeof input !== "number" || typeof output !== "number") return undefined
  if (!Number.isFinite(input) || !Number.isFinite(output)) return undefined
  return input + output
}

export function comparePrice(left: number | undefined, right: number | undefined): number {
  if (left === undefined && right === undefined) return 0
  if (left === undefined) return 1
  if (right === undefined) return -1
  return left - right
}

export function formatCost(value: number | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—"
  const absolute = Math.abs(value)
  if (absolute > 0 && absolute < 0.01) return `${value < 0 ? "-" : ""}$${absolute.toFixed(4)}`
  return `${value < 0 ? "-" : ""}$${absolute.toFixed(2)}`
}

export function formatPerMillion(value: number | undefined): string {
  return `${formatCost(value)} /1M`
}

export function formatLimit(value: number | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—"
  const compact = (n: number, suffix: string) => {
    const text = Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, "")
    return `${text}${suffix}`
  }
  if (value >= 1_000_000) return compact(value / 1_000_000, "M")
  if (value >= 1_000) return compact(value / 1_000, "K")
  return String(value)
}

/** Difference from the cheapest candidate, e.g. "+$8.00 /1M (+44%)". */
export function formatDelta(total: number | undefined, cheapest: number | undefined): string {
  if (typeof total !== "number" || typeof cheapest !== "number") return "—"
  const difference = total - cheapest
  if (difference === 0) return "cheapest"
  const sign = difference > 0 ? "+" : "-"
  const amount = `${sign}${formatCost(Math.abs(difference))} /1M`
  if (cheapest <= 0) return amount
  const percent = Math.round((Math.abs(difference) / cheapest) * 100)
  return `${amount} (${sign}${percent}%)`
}
