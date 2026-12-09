import { Rpc } from "@opencode/plugin/rpc"
import { z } from "zod"

const modelRef = z.object({
  providerID: z.string().min(1),
  modelID: z.string().min(1),
  variant: z.string().min(1).optional(),
})

const candidate = z.object({
  providerID: z.string(),
  providerName: z.string(),
  modelID: z.string(),
  modelName: z.string(),
  canonical: z.string().optional(),
  input: z.number().optional(),
  output: z.number().optional(),
  cacheRead: z.number().optional(),
  cacheWrite: z.number().optional(),
  total: z.number().optional(),
  context: z.number().optional(),
  outputLimit: z.number().optional(),
  status: z.string().optional(),
  tiered: z.boolean(),
  current: z.boolean(),
  variant: z.string().optional(),
  variants: z.array(z.string()),
})

const catalogStatus = z.object({
  fetchedAt: z.number(),
  stale: z.boolean(),
  unavailable: z.boolean(),
})

const projectState = z.object({
  path: z.string().nullable(),
  model: z.string().nullable(),
  targetPath: z.string(),
})

export const ProviderSelectionRpc = Rpc.define({
  id: "provider-selection",
  methods: {
    candidates: {
      input: modelRef,
      output: z.object({
        current: modelRef,
        candidates: z.array(candidate),
        catalog: catalogStatus,
      }),
    },
    project: {
      input: z.object({}),
      output: projectState,
    },
    saveProject: {
      input: z.object({
        providerID: z.string().min(1),
        modelID: z.string().min(1),
      }),
      output: z.discriminatedUnion("ok", [
        z.object({
          ok: z.literal(true),
          path: z.string(),
          model: z.string(),
        }),
        z.object({
          ok: z.literal(false),
          message: z.string(),
          path: z.string().optional(),
        }),
      ]),
    },
    clearProject: {
      input: z.object({}),
      output: z.object({
        ok: z.boolean(),
        path: z.string(),
        removed: z.boolean(),
        message: z.string().optional(),
      }),
    },
    defaultModel: {
      input: z.object({}),
      output: z.object({
        model: modelRef.nullable(),
      }),
    },
  },
  events: {},
})

export type ModelRefRpc = z.infer<typeof modelRef>
export type CandidateRpc = z.infer<typeof candidate>
export type CatalogStatusRpc = z.infer<typeof catalogStatus>
export type ProjectStateRpc = z.infer<typeof projectState>
export type CandidatesResult = z.infer<(typeof ProviderSelectionRpc.methods)["candidates"]["output"]>
export type SaveProjectResult = z.infer<(typeof ProviderSelectionRpc.methods)["saveProject"]["output"]>
export type ClearProjectResult = z.infer<(typeof ProviderSelectionRpc.methods)["clearProject"]["output"]>
export type DefaultModelResult = z.infer<(typeof ProviderSelectionRpc.methods)["defaultModel"]["output"]>
