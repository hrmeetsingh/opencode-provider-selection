import type { CandidateRpc, CatalogStatusRpc } from "../rpc.js"
import { formatCost, formatDelta, formatLimit, formatPerMillion } from "../shared/pricing.js"

export function totalLabel(candidate: CandidateRpc | undefined): string {
  return candidate ? formatPerMillion(candidate.total) : "—"
}

export function inputLabel(candidate: CandidateRpc | undefined): string {
  return candidate ? formatPerMillion(candidate.input) : "—"
}

export function outputLabel(candidate: CandidateRpc | undefined): string {
  return candidate ? formatPerMillion(candidate.output) : "—"
}

export function cacheReadLabel(candidate: CandidateRpc | undefined): string {
  return candidate ? formatPerMillion(candidate.cacheRead) : "—"
}

export function cacheWriteLabel(candidate: CandidateRpc | undefined): string {
  return candidate ? formatPerMillion(candidate.cacheWrite) : "—"
}

export function contextLabel(candidate: CandidateRpc | undefined): string {
  if (!candidate) return "—"
  return typeof candidate.context === "number" ? `${formatLimit(candidate.context)} tokens` : "—"
}

export function outputLimitLabel(candidate: CandidateRpc | undefined): string {
  if (!candidate) return "—"
  return typeof candidate.outputLimit === "number" ? `${formatLimit(candidate.outputLimit)} tokens` : "—"
}

export function variantLabel(candidate: CandidateRpc | undefined): string {
  if (!candidate || candidate.variants.length === 0) return "—"
  return candidate.variants.join(", ")
}

export function statusLabel(candidate: CandidateRpc | undefined): string {
  if (!candidate?.status || candidate.status === "active") return ""
  return candidate.status
}

export function deltaLabel(candidate: CandidateRpc | undefined, cheapest: CandidateRpc | undefined): string {
  return formatDelta(candidate?.total, cheapest?.total)
}

export function catalogNote(status: CatalogStatusRpc): string | undefined {
  if (status.unavailable) return "models.dev is unavailable; prices and matching come from OpenCode only"
  if (status.stale) return "models.dev cache is stale; prices may have changed"
  return undefined
}

/** One line of the price summary used by the main list. */
export function priceSummary(candidate: CandidateRpc): string {
  return `in ${formatCost(candidate.input)} /1M · out ${formatCost(candidate.output)} /1M · total ${formatCost(candidate.total)} /1M`
}

export function shortPriceSummary(candidate: CandidateRpc): string {
  return `in ${formatPerMillion(candidate.input)} · out ${formatPerMillion(candidate.output)} · total ${formatPerMillion(candidate.total)}`
}

export function providerModel(candidate: CandidateRpc): string {
  return `${candidate.providerID}/${candidate.modelID}`
}

export function modelTitle(candidates: readonly CandidateRpc[]): string {
  const first = candidates[0]
  if (!first) return "current model"
  return first.canonical ?? first.modelID
}
