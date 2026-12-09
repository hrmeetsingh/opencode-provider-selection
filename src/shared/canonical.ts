import type { Catalog, CatalogModel, ModelRecord, ProviderRecord } from "./types.js"

export interface ModelIdentity {
  readonly providerID: string
  /** The ID used to switch models (Model.Info.id). */
  readonly modelID: string
  readonly canonical?: string
  readonly normalizedID: string
}

export interface CanonicalContext {
  readonly catalog: Catalog
  readonly openRouterReference?: ReadonlyMap<string, string>
}

/**
 * Normalizes a model ID for cross-provider fallback matching.
 *
 * - lowercases and trims
 * - drops OpenRouter's leading "~" alias marker
 * - drops a leading vendor namespace ("anthropic/…")
 * - normalizes dots/underscores to dashes
 * - strips a trailing release date (YYYYMMDD or YYYY-MM-DD)
 *
 * "latest", "preview", and other version words are intentionally kept: they
 * identify moving aliases, which should only match through canonical metadata.
 */
export function normalizeModelID(value: string): string {
  let id = value.trim().toLowerCase()
  if (id.startsWith("~")) id = id.slice(1)
  const slash = id.indexOf("/")
  if (slash >= 0) id = id.slice(slash + 1)
  id = id.replace(/[._]/g, "-")
  id = id.replace(/-+/g, "-")
  id = id.replace(/-(?:19|20)\d{2}-?(?:0[1-9]|1[0-2])-?(?:0[1-9]|[12]\d|3[01])$/, "")
  id = id.replace(/-(?:19|20)\d{6}$/, "")
  return id.replace(/^-+|-+$/g, "")
}

function hasVersionDigit(value: string): boolean {
  return /\d/.test(value)
}

export function providerKeys(provider: ProviderRecord): string[] {
  const keys = [provider.canonical, provider.integrationID, provider.id].filter(
    (key): key is string => typeof key === "string" && key.length > 0,
  )
  return [...new Set(keys)]
}

export function findCatalogModel(
  catalog: Catalog,
  provider: ProviderRecord,
  model: Pick<ModelRecord, "id" | "modelID">,
): CatalogModel | undefined {
  const modelIDs = [model.modelID, model.id].filter((id): id is string => typeof id === "string" && id.length > 0)
  for (const key of providerKeys(provider)) {
    const slice = catalog[key]
    if (!slice) continue
    for (const modelID of modelIDs) {
      const entry = slice[modelID]
      if (entry) return entry
    }
  }
  return undefined
}

function canonicalEqual(left: string, right: string): boolean {
  const a = left.trim().toLowerCase()
  const b = right.trim().toLowerCase()
  if (a === b) return true
  const normalizedA = normalizeModelID(a)
  const normalizedB = normalizeModelID(b)
  return normalizedA.length > 0 && normalizedA === normalizedB && hasVersionDigit(normalizedA)
}

/** Finds any catalog entry whose canonical ID matches, preferring entries with complete cost data. */
export function findCatalogByCanonical(catalog: Catalog, canonical: string): CatalogModel | undefined {
  let partial: CatalogModel | undefined
  let fallback: CatalogModel | undefined
  for (const slice of Object.values(catalog)) {
    for (const entry of Object.values(slice)) {
      if (!entry.canonical || !canonicalEqual(entry.canonical, canonical)) continue
      fallback ??= entry
      if (entry.input !== undefined && entry.output !== undefined) return entry
      if (entry.input !== undefined || entry.output !== undefined) partial ??= entry
    }
  }
  return partial ?? fallback
}

/**
 * Builds a normalized-ID -> canonical-ID map from OpenRouter's models.dev slice.
 * When OpenRouter is connected it acts as a reference catalog for models whose
 * own provider entry does not carry canonical_model_id.
 */
export function buildOpenRouterReference(catalog: Catalog, keys: readonly string[]): Map<string, string> {
  const slice = keys.map((key) => catalog[key]).find((value): value is Record<string, CatalogModel> => !!value)
  const reference = new Map<string, string>()
  if (!slice) return reference
  const aliasPriority = new Map<string, boolean>()

  for (const [modelID, entry] of Object.entries(slice)) {
    if (!entry.canonical) continue
    const normalized = normalizeModelID(modelID)
    if (!normalized) continue
    const isAlias = modelID.startsWith("~")
    const existingAlias = aliasPriority.get(normalized)
    if (!reference.has(normalized) || (existingAlias === true && !isAlias)) {
      reference.set(normalized, entry.canonical)
      aliasPriority.set(normalized, isAlias)
    }
  }
  return reference
}

export function resolveModelIdentity(
  provider: ProviderRecord,
  model: Pick<ModelRecord, "id" | "modelID">,
  context: CanonicalContext,
): ModelIdentity {
  const catalogID = model.modelID ?? model.id
  const entry = findCatalogModel(context.catalog, provider, model)
  const normalizedID = normalizeModelID(catalogID)
  const canonical = entry?.canonical ?? context.openRouterReference?.get(normalizedID)
  return {
    providerID: provider.id,
    modelID: model.id,
    canonical,
    normalizedID,
  }
}

/** True when two identities are the same underlying model version. */
export function sameModel(left: ModelIdentity, right: ModelIdentity): boolean {
  if (left.providerID === right.providerID && left.modelID === right.modelID) return true
  if (left.canonical && right.canonical && canonicalEqual(left.canonical, right.canonical)) return true
  if (left.modelID === right.modelID && hasVersionDigit(left.modelID)) return true
  if (
    left.normalizedID.length > 0 &&
    right.normalizedID.length > 0 &&
    hasVersionDigit(left.normalizedID) &&
    left.normalizedID === right.normalizedID
  ) {
    return true
  }
  return false
}
