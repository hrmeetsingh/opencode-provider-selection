import { describe, expect, it } from "vitest"
import { buildCandidates } from "../src/shared/candidates.js"
import type { Catalog, ModelRecord, ProviderRecord } from "../src/shared/types.js"

const providers: ProviderRecord[] = [
  { id: "opencode", name: "OpenCode", activation: "enabled" },
  { id: "openrouter", name: "OpenRouter", activation: "enabled" },
  { id: "gateway", name: "Gateway", activation: "enabled" },
]

function model(partial: Partial<ModelRecord> & Pick<ModelRecord, "id" | "providerID">): ModelRecord {
  return {
    modelID: partial.id,
    name: partial.id,
    type: "chat",
    enabled: true,
    ...partial,
  }
}

describe("buildCandidates", () => {
  it("matches the same model across providers and sorts by combined price", () => {
    const catalog: Catalog = {
      opencode: {
        "sonnet-4-5": {
          canonical: "anthropic/claude-sonnet-4-5",
          input: 3,
          output: 15,
          cacheRead: 0.3,
          cacheWrite: 3.75,
        },
      },
      openrouter: {
        "anthropic/claude-sonnet-4.5": {
          canonical: "anthropic/claude-sonnet-4-5",
          input: 3.5,
          output: 16,
        },
      },
    }

    const models: ModelRecord[] = [
      model({ id: "sonnet-4-5", providerID: "opencode", name: "Claude Sonnet 4.5", cost: [] }),
      model({
        id: "anthropic/claude-sonnet-4.5",
        providerID: "openrouter",
        name: "Claude Sonnet 4.5",
        cost: [{ input: 3.5, output: 16 }],
      }),
      model({
        id: "claude-sonnet-4-5",
        providerID: "gateway",
        name: "Claude Sonnet 4.5",
        cost: [{ input: 2, output: 10 }],
      }),
      model({ id: "claude-sonnet-4-5", providerID: "missing", name: "Ignored" }),
      model({ id: "sonnet-4-5", providerID: "opencode", name: "Disabled", enabled: false }),
      model({ id: "sonnet-4-5", providerID: "opencode", name: "Embedding", type: "embedding" }),
    ]

    const result = buildCandidates({
      current: { providerID: "openrouter", modelID: "anthropic/claude-sonnet-4.5" },
      providers,
      models,
      catalog,
    })

    expect(result.candidates.map((candidate) => candidate.providerID)).toEqual([
      "gateway",
      "opencode",
      "openrouter",
    ])
    expect(result.candidates.map((candidate) => candidate.total)).toEqual([12, 18, 19.5])
    expect(result.candidates.find((candidate) => candidate.current)?.providerID).toBe("openrouter")
    expect(result.candidates.find((candidate) => candidate.providerID === "opencode")?.input).toBe(3)
    expect(result.candidates.find((candidate) => candidate.providerID === "opencode")?.cacheWrite).toBe(3.75)
  })

  it("uses OpenRouter's catalog as a canonical reference for other providers", () => {
    const catalog: Catalog = {
      openrouter: {
        "~anthropic/claude-sonnet-latest": {
          canonical: "anthropic/claude-sonnet-4-5",
          input: 3,
          output: 15,
        },
        "anthropic/claude-sonnet-4.5": {
          canonical: "anthropic/claude-sonnet-4-5",
          input: 3.5,
          output: 16,
        },
      },
      proxy: {},
    }

    const proxyProviders: ProviderRecord[] = [
      { id: "openrouter", name: "OpenRouter", activation: "enabled" },
      { id: "proxy", name: "Proxy", activation: "enabled" },
    ]

    const result = buildCandidates({
      current: { providerID: "proxy", modelID: "~anthropic/claude-sonnet-latest" },
      providers: proxyProviders,
      models: [
        model({
          id: "~anthropic/claude-sonnet-latest",
          providerID: "proxy",
          cost: [{ input: 2.5, output: 12 }],
        }),
        model({
          id: "anthropic/claude-sonnet-4.5",
          providerID: "openrouter",
          cost: [{ input: 3.5, output: 16 }],
        }),
      ],
      catalog,
    })

    expect(result.candidates).toHaveLength(2)
    expect(result.candidates.filter((candidate) => candidate.current)).toHaveLength(1)
    expect(result.candidates.every((candidate) => candidate.canonical === "anthropic/claude-sonnet-4-5")).toBe(
      true,
    )
  })

  it("falls back to a canonical catalog entry when the provider has no price", () => {
    const catalog: Catalog = {
      alpha: { "shared-1": { canonical: "vendor/shared-1" } },
      beta: {
        "shared-1": { canonical: "vendor/shared-1", input: 4, output: 8 },
      },
    }

    const result = buildCandidates({
      current: { providerID: "alpha", modelID: "shared-1" },
      providers: [
        { id: "alpha", name: "Alpha", activation: "enabled" },
        { id: "beta", name: "Beta", activation: "enabled" },
      ],
      models: [
        model({ id: "shared-1", providerID: "alpha", cost: [] }),
        model({ id: "shared-1", providerID: "beta", cost: [] }),
      ],
      catalog,
    })

    expect(result.candidates).toHaveLength(2)
    expect(result.candidates.every((candidate) => candidate.input === 4)).toBe(true)
    expect(result.candidates.every((candidate) => candidate.output === 8)).toBe(true)
  })

  it("fills missing price components from a canonical catalog entry", () => {
    const catalog: Catalog = {
      alpha: { "shared-1": { canonical: "vendor/shared-1", input: 1 } },
      beta: { "shared-1": { canonical: "vendor/shared-1", input: 4, output: 8 } },
    }

    const result = buildCandidates({
      current: { providerID: "alpha", modelID: "shared-1" },
      providers: [
        { id: "alpha", name: "Alpha", activation: "enabled" },
        { id: "beta", name: "Beta", activation: "enabled" },
      ],
      models: [
        model({ id: "shared-1", providerID: "alpha", cost: [] }),
        model({ id: "shared-1", providerID: "beta", cost: [] }),
      ],
      catalog,
    })

    expect(result.candidates).toHaveLength(2)
    const alpha = result.candidates.find((candidate) => candidate.providerID === "alpha")
    const beta = result.candidates.find((candidate) => candidate.providerID === "beta")
    // Alpha's own entry supplies input; the complete canonical entry supplies output.
    expect(alpha?.input).toBe(1)
    expect(alpha?.output).toBe(8)
    // Beta has no own price, so it uses the canonical entry untouched.
    expect(beta?.input).toBe(4)
    expect(beta?.output).toBe(8)
  })

  it("keeps one row per provider and prefers the concrete alias", () => {
    const catalog: Catalog = {
      openrouter: {
        "~anthropic/claude-sonnet-latest": {
          canonical: "anthropic/claude-sonnet-4-5",
          input: 3,
          output: 15,
        },
        "anthropic/claude-sonnet-4.5": {
          canonical: "anthropic/claude-sonnet-4-5",
          input: 3.5,
          output: 16,
        },
      },
    }

    const result = buildCandidates({
      current: { providerID: "openrouter", modelID: "anthropic/claude-sonnet-4.5" },
      providers: [{ id: "openrouter", name: "OpenRouter", activation: "enabled" }],
      models: [
        model({
          id: "~anthropic/claude-sonnet-latest",
          providerID: "openrouter",
          cost: [{ input: 3, output: 15 }],
        }),
        model({
          id: "anthropic/claude-sonnet-4.5",
          providerID: "openrouter",
          cost: [{ input: 3.5, output: 16 }],
        }),
      ],
      catalog,
    })

    expect(result.candidates).toHaveLength(1)
    expect(result.candidates[0]?.modelID).toBe("anthropic/claude-sonnet-4.5")
    expect(result.candidates[0]?.current).toBe(true)
  })

  it("sorts providers without a complete price last", () => {
    const result = buildCandidates({
      current: { providerID: "a", modelID: "model-1" },
      providers: [
        { id: "a", name: "Alpha", activation: "enabled" },
        { id: "b", name: "Beta", activation: "enabled" },
      ],
      models: [
        model({ id: "model-1", providerID: "a", cost: [{ input: 1 }] }),
        model({ id: "model-1", providerID: "b", cost: [{ input: 2, output: 3 }] }),
      ],
      catalog: {},
    })

    expect(result.candidates.map((candidate) => candidate.providerID)).toEqual(["b", "a"])
    expect(result.candidates[1]?.total).toBeUndefined()
  })
})
