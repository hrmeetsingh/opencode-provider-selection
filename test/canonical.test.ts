import { describe, expect, it } from "vitest"
import {
  buildOpenRouterReference,
  findCatalogByCanonical,
  findCatalogModel,
  normalizeModelID,
  resolveModelIdentity,
  sameModel,
} from "../src/shared/canonical.js"
import type { Catalog } from "../src/shared/types.js"

describe("canonical matching", () => {
  it("normalizes aliases, namespaces, separators, and release dates", () => {
    expect(normalizeModelID("~anthropic/claude-sonnet-latest")).toBe("claude-sonnet-latest")
    expect(normalizeModelID("anthropic/claude-sonnet-4.5")).toBe("claude-sonnet-4-5")
    expect(normalizeModelID("claude-sonnet-4-5-20250929")).toBe("claude-sonnet-4-5")
    expect(normalizeModelID("claude-sonnet-4-5-2025-09-29")).toBe("claude-sonnet-4-5")
    expect(normalizeModelID("  OpenAI/GPT-5.2  ")).toBe("gpt-5-2")
    expect(normalizeModelID("latest")).toBe("latest")
  })

  it("looks up catalog entries through provider aliases", () => {
    const catalog: Catalog = {
      "openrouter": {
        "anthropic/claude-sonnet-4.5": { canonical: "anthropic/claude-sonnet-4-5", input: 3 },
      },
    }
    const provider = { id: "openrouter", name: "OpenRouter", canonical: "openrouter" }
    expect(
      findCatalogModel(catalog, provider, { id: "x", modelID: "anthropic/claude-sonnet-4.5" })?.input,
    ).toBe(3)
  })

  it("finds a priced entry by canonical ID", () => {
    const catalog: Catalog = {
      a: { one: { canonical: "vendor/model-1", input: 1, output: 2 } },
      b: { two: { canonical: "vendor/model-1", input: 5, output: 6 } },
    }
    expect(findCatalogByCanonical(catalog, "Vendor/Model-1")?.input).toBe(1)
  })

  it("prefers concrete OpenRouter entries over alias markers", () => {
    const catalog: Catalog = {
      openrouter: {
        "~anthropic/claude-sonnet-latest": { canonical: "anthropic/claude-sonnet-4-5" },
        "anthropic/claude-sonnet-4.5": { canonical: "anthropic/claude-sonnet-4-5" },
      },
    }
    const reference = buildOpenRouterReference(catalog, ["openrouter"])
    expect(reference.get("claude-sonnet-latest")).toBe("anthropic/claude-sonnet-4-5")
  })

  it("matches canonical and normalized versioned IDs", () => {
    const catalog: Catalog = {}
    const current = resolveModelIdentity(
      { id: "a", name: "A" },
      { id: "anthropic/claude-sonnet-4.5", modelID: "anthropic/claude-sonnet-4.5" },
      { catalog },
    )
    const provider = resolveModelIdentity(
      { id: "b", name: "B" },
      { id: "claude-sonnet-4-5", modelID: "claude-sonnet-4-5" },
      { catalog },
    )
    expect(sameModel(current, provider)).toBe(true)
  })

  it("does not match generic unversioned names across providers", () => {
    const current = resolveModelIdentity(
      { id: "a", name: "A" },
      { id: "latest", modelID: "latest" },
      { catalog: {} },
    )
    const provider = resolveModelIdentity(
      { id: "b", name: "B" },
      { id: "latest", modelID: "latest" },
      { catalog: {} },
    )
    expect(sameModel(current, provider)).toBe(false)
  })
})
