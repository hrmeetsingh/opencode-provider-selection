import type { Catalog, CatalogModel, CatalogResponse } from "../shared/types.js"

const MODELS_DEV_URL = "https://models.dev/api.json"
const CACHE_TTL = 24 * 60 * 60 * 1000
const FAILURE_COOLDOWN = 5 * 60 * 1000
const FETCH_TIMEOUT = 4_000

interface CacheEntry {
  readonly catalog: Catalog
  readonly fetchedAt: number
}

interface ModelsDevCost {
  readonly input?: number
  readonly output?: number
  readonly cache_read?: number
  readonly cache_write?: number
}

interface ModelsDevModel {
  readonly id?: string
  readonly canonical_model_id?: string
  readonly cost?: ModelsDevCost
}

interface ModelsDevProvider {
  readonly models?: Record<string, ModelsDevModel>
}

type ModelsDevResponse = Record<string, ModelsDevProvider>

let cache: CacheEntry | undefined
let failureAt = 0
let pending: Promise<CatalogResponse> | undefined

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value)
}

/** Reduces models.dev's large response to the fields the plugin reads. */
export function slimCatalog(input: ModelsDevResponse): Catalog {
  const catalog: Catalog = {}
  for (const [providerID, provider] of Object.entries(input)) {
    if (!provider || typeof provider !== "object" || !provider.models) continue
    const models: Record<string, CatalogModel> = {}
    for (const [key, model] of Object.entries(provider.models)) {
      if (!model || typeof model !== "object") continue
      const cost = model.cost
      const entry: CatalogModel = {
        canonical: typeof model.canonical_model_id === "string" ? model.canonical_model_id : undefined,
        input: isFiniteNumber(cost?.input) ? cost.input : undefined,
        output: isFiniteNumber(cost?.output) ? cost.output : undefined,
        cacheRead: isFiniteNumber(cost?.cache_read) ? cost.cache_read : undefined,
        cacheWrite: isFiniteNumber(cost?.cache_write) ? cost.cache_write : undefined,
      }
      if (
        entry.canonical === undefined &&
        entry.input === undefined &&
        entry.output === undefined &&
        entry.cacheRead === undefined &&
        entry.cacheWrite === undefined
      ) {
        continue
      }
      models[key] = entry
    }
    if (Object.keys(models).length > 0) catalog[providerID] = models
  }
  return catalog
}

function staleSnapshot(): CatalogResponse {
  if (cache) {
    return { providers: cache.catalog, fetchedAt: cache.fetchedAt, stale: true }
  }
  return { providers: {}, fetchedAt: 0, unavailable: true }
}

async function fetchCatalog(): Promise<CatalogResponse> {
  try {
    const response = await fetch(MODELS_DEV_URL, {
      headers: { accept: "application/json", "user-agent": "opencode-provider-selection" },
      signal: AbortSignal.timeout(FETCH_TIMEOUT),
    })
    if (!response.ok) throw new Error(`models.dev returned ${response.status}`)
    const data = (await response.json()) as ModelsDevResponse
    const catalog = slimCatalog(data)
    if (Object.keys(catalog).length === 0) throw new Error("models.dev returned no providers")
    cache = { catalog, fetchedAt: Date.now() }
    failureAt = 0
    return { providers: catalog, fetchedAt: cache.fetchedAt }
  } catch {
    failureAt = Date.now()
    return staleSnapshot()
  }
}

/**
 * Returns the models.dev catalog, fetching it at most once per day.
 *
 * The catalog is only a reference: when it is unavailable, candidate building
 * still works with OpenCode's own model metadata, just with less cross-provider
 * matching and fewer price fallbacks.
 */
export async function loadCatalog(): Promise<CatalogResponse> {
  const now = Date.now()
  if (cache && now - cache.fetchedAt < CACHE_TTL) {
    return { providers: cache.catalog, fetchedAt: cache.fetchedAt }
  }
  if (failureAt && now - failureAt < FAILURE_COOLDOWN) {
    return staleSnapshot()
  }
  pending ??= fetchCatalog().finally(() => {
    pending = undefined
  })
  return pending
}

/** Test hook: replace the in-memory cache. */
export function setCatalogForTesting(value: CacheEntry | undefined, failedAt = 0): void {
  cache = value
  failureAt = failedAt
}
