import { Plugin } from "@opencode/plugin"
import { ProviderSelectionRpc } from "./rpc.js"
import { loadCatalog } from "./server/catalog.js"
import { ProjectConfigError, clearProjectModel, readProjectModel, writeProjectModel } from "./server/project-config.js"
import { buildCandidates } from "./shared/candidates.js"
import type { ModelRecord, ProviderRecord } from "./shared/types.js"

function errorMessage(error: unknown): string {
  if (error instanceof ProjectConfigError) return error.message
  if (error instanceof Error) return error.message
  return String(error)
}

/** RPC outputs must be valid JSON; zod optional keys may still hold undefined. */
function jsonSafe<T>(value: T): T {
  if (Array.isArray(value)) return value.map((entry) => jsonSafe(entry)) as T
  if (value !== null && typeof value === "object") {
    const result: Record<string, unknown> = {}
    for (const [key, entry] of Object.entries(value)) {
      if (entry !== undefined) result[key] = jsonSafe(entry)
    }
    return result as T
  }
  return value
}

export default Plugin.define({
  id: "provider-selection",
  async setup(context) {
    const directory = context.location.directory
    const projectRoot = context.location.project.directory
    const location = { directory }

    // Warm the optional models.dev reference in the background so the first
    // command does not wait on the network.
    void loadCatalog()

    const registration = await context.rpc.register(ProviderSelectionRpc, {
      candidates: async (input) => {
        const [providers, models, catalog] = await Promise.all([
          context.provider.list({ location }),
          context.model.list({ location, types: ["chat"] }),
          loadCatalog(),
        ])

        const providerRecords: ProviderRecord[] = providers.data
          .filter((provider) => provider.activation !== "disabled")
          .map((provider) => ({
            id: provider.id,
            canonical: provider.canonical,
            integrationID: provider.integrationID,
            name: provider.name,
            activation: provider.activation,
          }))

        const modelRecords: ModelRecord[] = models.data.map((model) => ({
          id: model.id,
          modelID: model.modelID,
          providerID: model.providerID,
          name: model.name,
          family: model.family,
          type: model.type,
          status: model.status,
          enabled: model.enabled,
          cost: model.cost,
          limit: model.limit,
          variants: model.variants,
        }))

        const result = buildCandidates({
          current: input,
          providers: providerRecords,
          models: modelRecords,
          catalog: catalog.providers,
        })

        return jsonSafe({
          current: input,
          candidates: result.candidates.map((candidate) => ({
            ...candidate,
            variants: [...candidate.variants],
          })),
          catalog: {
            fetchedAt: catalog.fetchedAt,
            stale: catalog.stale === true,
            unavailable: catalog.unavailable === true,
          },
        })
      },

      project: async () => jsonSafe(await readProjectModel(projectRoot)),

      saveProject: async (input) => {
        const models = await context.model.list({ location, types: ["chat"] })
        const model = models.data.find(
          (entry) => entry.providerID === input.providerID && entry.id === input.modelID,
        )
        if (!model) {
          return jsonSafe({
            ok: false as const,
            message: `Provider ${input.providerID} does not serve ${input.modelID} in this project`,
          })
        }
        try {
          const written = await writeProjectModel(projectRoot, input.providerID, input.modelID)
          return jsonSafe({ ok: true as const, path: written.path, model: written.model })
        } catch (error) {
          return jsonSafe({ ok: false as const, message: errorMessage(error) })
        }
      },

      clearProject: async () => {
        try {
          const result = await clearProjectModel(projectRoot)
          return jsonSafe({ ok: true, ...result })
        } catch (error) {
          return jsonSafe({
            ok: false,
            path: "",
            removed: false,
            message: errorMessage(error),
          })
        }
      },

      defaultModel: async () => {
        const result = await context.model.default({ location })
        if (!result.data) return jsonSafe({ model: null })
        return jsonSafe({
          model: {
            providerID: result.data.providerID,
            modelID: result.data.id,
          },
        })
      },
    })

    return () => registration.dispose()
  },
})
