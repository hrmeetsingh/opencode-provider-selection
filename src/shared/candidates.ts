import {
  buildOpenRouterReference,
  findCatalogByCanonical,
  findCatalogModel,
  providerKeys,
  resolveModelIdentity,
  sameModel,
} from "./canonical.js"
import type { CanonicalContext, ModelIdentity } from "./canonical.js"
import { baseCost, comparePrice, costValues, totalCost } from "./pricing.js"
import type {
  Candidate,
  Catalog,
  CurrentModel,
  ModelRecord,
  ProviderRecord,
} from "./types.js"

export interface CandidateSource {
  readonly current: CurrentModel
  /** Providers connected or enabled for the current location. */
  readonly providers: readonly ProviderRecord[]
  /** Chat-capable models from those providers. */
  readonly models: readonly ModelRecord[]
  readonly catalog: Catalog
}

export interface CandidateResult {
  readonly current: ModelIdentity
  readonly candidates: readonly Candidate[]
}

function priceOf(
  provider: ProviderRecord,
  model: ModelRecord,
  context: CanonicalContext,
  identity: ModelIdentity,
) {
  const direct = costValues(baseCost(model.cost))
  let input = direct.input
  let output = direct.output
  let cacheRead = direct.cacheRead
  let cacheWrite = direct.cacheWrite

  const entry = findCatalogModel(context.catalog, provider, model)
  // A provider entry can exist only for its canonical identity while another
  // provider (or the same model's canonical entry) carries the prices. Fall
  // back per component so partial pricing still fills in.
  const missing =
    input === undefined ||
    output === undefined ||
    cacheRead === undefined ||
    cacheWrite === undefined
  const canonicalEntry =
    missing && identity.canonical
      ? findCatalogByCanonical(context.catalog, identity.canonical)
      : undefined

  input ??= entry?.input ?? canonicalEntry?.input
  output ??= entry?.output ?? canonicalEntry?.output
  cacheRead ??= entry?.cacheRead ?? canonicalEntry?.cacheRead
  cacheWrite ??= entry?.cacheWrite ?? canonicalEntry?.cacheWrite

  return { input, output, cacheRead, cacheWrite, tiered: (model.cost?.length ?? 0) > 1 }
}

function rankCandidate(candidate: Candidate): readonly [number, string, string, string] {
  return [
    candidate.total ?? Number.POSITIVE_INFINITY,
    candidate.providerName.toLowerCase(),
    candidate.modelName.toLowerCase(),
    candidate.modelID,
  ]
}

function betterDuplicate(left: Candidate, right: Candidate): Candidate {
  // Prefer the exact current model ID, then the plain (non-alias) ID, then the
  // cheaper entry. This keeps one row per provider when a provider exposes both
  // an alias and a concrete model for the same underlying model.
  if (left.current !== right.current) return left.current ? left : right
  const leftAlias = left.modelID.startsWith("~")
  const rightAlias = right.modelID.startsWith("~")
  if (leftAlias !== rightAlias) return leftAlias ? right : left
  return comparePrice(left.total, right.total) <= 0 ? left : right
}

function reference(source: CandidateSource, providers: ReadonlyMap<string, ProviderRecord>) {
  if (!source.catalog.openrouter) return undefined
  const provider = providers.get("openrouter")
  return buildOpenRouterReference(source.catalog, provider ? providerKeys(provider) : ["openrouter"])
}

/**
 * Builds the list of connected providers that serve the current model.
 *
 * Prices come from OpenCode's cost data first; models.dev fills any missing
 * components (and supplies canonical identity). When OpenRouter is present in
 * the catalog, its entries also teach providers whose own entries lack
 * canonical_model_id how to match.
 */
export function buildCandidates(source: CandidateSource): CandidateResult {
  const providers = new Map(source.providers.map((provider) => [provider.id, provider]))
  const context: CanonicalContext = {
    catalog: source.catalog,
    openRouterReference: reference(source, providers),
  }

  const currentProvider = providers.get(source.current.providerID)
  const currentId = resolveModelIdentity(
    currentProvider ?? { id: source.current.providerID, name: source.current.providerID },
    { id: source.current.modelID, modelID: source.current.modelID },
    context,
  )

  const byProvider = new Map<string, Candidate>()
  for (const model of source.models) {
    if (model.enabled === false) continue
    if (model.type && model.type !== "chat") continue
    const provider = providers.get(model.providerID)
    if (!provider) continue

    const identity = resolveModelIdentity(provider, model, context)
    // TUI surfaces may report either Model.Info.id (the switch ID) or
    // Model.Info.modelID (the catalog ID) for the current model.
    const isCurrent =
      model.providerID === source.current.providerID &&
      (model.id === source.current.modelID || model.modelID === source.current.modelID)
    if (!isCurrent && !sameModel(currentId, identity)) continue

    const price = priceOf(provider, model, context, identity)
    const total = totalCost(price.input, price.output)

    const candidate: Candidate = {
      providerID: provider.id,
      providerName: provider.name,
      modelID: model.id,
      modelName: model.name,
      canonical: identity.canonical,
      input: price.input,
      output: price.output,
      cacheRead: price.cacheRead,
      cacheWrite: price.cacheWrite,
      total,
      context: model.limit?.context,
      outputLimit: model.limit?.output,
      status: model.status,
      tiered: price.tiered,
      current: isCurrent,
      variant: isCurrent ? source.current.variant : undefined,
      variants: (model.variants ?? []).map((variant) => variant.id),
    }

    const existing = byProvider.get(provider.id)
    byProvider.set(provider.id, existing ? betterDuplicate(existing, candidate) : candidate)
  }

  const candidates = [...byProvider.values()].sort((left, right) => {
    const l = rankCandidate(left)
    const r = rankCandidate(right)
    if (l[0] !== r[0]) return l[0] - r[0]
    const byProviderName = l[1].localeCompare(r[1])
    if (byProviderName !== 0) return byProviderName
    const byModelName = l[2].localeCompare(r[2])
    if (byModelName !== 0) return byModelName
    return l[3].localeCompare(r[3])
  })

  return { current: currentId, candidates }
}
