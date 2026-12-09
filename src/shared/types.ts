/** Minimal structural types for the OpenCode model/provider data we consume. */

export interface ModelCost {
  readonly tier?: {
    readonly type: "context"
    readonly size: number
  }
  readonly input?: number
  readonly output?: number
  readonly cache?: {
    readonly read?: number
    readonly write?: number
  }
}

export interface ModelRecord {
  readonly id: string
  readonly modelID?: string
  readonly providerID: string
  readonly name: string
  readonly family?: string
  readonly type?: string
  readonly status?: string
  readonly enabled?: boolean
  readonly cost?: readonly ModelCost[]
  readonly limit?: {
    readonly context?: number
    readonly output?: number
  }
  readonly variants?: readonly {
    readonly id: string
  }[]
}

export interface ProviderRecord {
  readonly id: string
  readonly canonical?: string
  readonly integrationID?: string
  readonly name: string
  readonly activation?: string
}

/** One model entry from models.dev, reduced to the fields we use. */
export interface CatalogModel {
  readonly canonical?: string
  readonly input?: number
  readonly output?: number
  readonly cacheRead?: number
  readonly cacheWrite?: number
}

/** provider ID -> model ID -> slim models.dev entry */
export type Catalog = Record<string, Record<string, CatalogModel>>

export interface CurrentModel {
  readonly providerID: string
  readonly modelID: string
  readonly variant?: string
}

export interface Candidate {
  readonly providerID: string
  readonly providerName: string
  /** The ID passed to session.switchModel. */
  readonly modelID: string
  readonly modelName: string
  readonly canonical?: string
  readonly input?: number
  readonly output?: number
  readonly cacheRead?: number
  readonly cacheWrite?: number
  readonly total?: number
  readonly context?: number
  readonly outputLimit?: number
  readonly status?: string
  readonly tiered: boolean
  readonly current: boolean
  readonly variant?: string
  readonly variants: readonly string[]
}

export interface ProjectModelState {
  /** The nearest project config that defines a root "model" key, if any. */
  readonly path: string | null
  readonly model: string | null
  /** The file a save would write to. */
  readonly targetPath: string
}

export interface ProjectModelWrite {
  readonly path: string
  readonly model: string
}

export interface CatalogResponse {
  readonly providers: Catalog
  readonly fetchedAt: number
  readonly stale?: boolean
  readonly unavailable?: boolean
}
