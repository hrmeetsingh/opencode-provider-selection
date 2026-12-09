import { describe, expect, it } from "vitest"
import { slimCatalog } from "../src/server/catalog.js"

describe("slimCatalog", () => {
  it("keeps canonical IDs and prices and drops empty entries", () => {
    const catalog = slimCatalog({
      openrouter: {
        models: {
          "anthropic/claude-sonnet-4.5": {
            id: "anthropic/claude-sonnet-4.5",
            canonical_model_id: "anthropic/claude-sonnet-4-5",
            cost: { input: 3.5, output: 16, cache_read: 0.35, cache_write: 4.375 },
          },
          "no-data": { id: "no-data" },
        },
      },
      empty: { models: {} },
    })

    expect(catalog).toEqual({
      openrouter: {
        "anthropic/claude-sonnet-4.5": {
          canonical: "anthropic/claude-sonnet-4-5",
          input: 3.5,
          output: 16,
          cacheRead: 0.35,
          cacheWrite: 4.375,
        },
      },
    })
  })

  it("ignores non-numeric and non-object input", () => {
    const catalog = slimCatalog({
      a: {
        models: {
          one: { cost: { input: 1, output: 2 } },
          two: { cost: { input: "3" as unknown as number, output: 4 } },
        },
      },
      b: null as never,
    })

    expect(catalog.a?.one?.input).toBe(1)
    expect(catalog.a?.two?.input).toBeUndefined()
    expect(catalog.a?.two?.output).toBe(4)
    expect(catalog.b).toBeUndefined()
  })
})
