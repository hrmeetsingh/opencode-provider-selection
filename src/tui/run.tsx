/** @jsxImportSource @opentui/solid */
import type { Context } from "@opencode/plugin/tui/context"
import { ProviderSelectionRpc } from "../rpc.js"
import type { CandidateRpc, CandidatesResult, ModelRefRpc, ProjectStateRpc } from "../rpc.js"
import { ProviderCompare } from "./compare.js"
import { catalogNote } from "./format.js"
import { clearKeys } from "./keys.js"
import { ProviderList } from "./list.js"

const TITLE = "Provider selection"

function message(error: unknown): string {
  if (error instanceof Error) return error.message
  return String(error)
}

function toast(context: Context, text: string, variant: "info" | "success" | "warning" | "error" = "info") {
  context.ui.toast.show({ title: TITLE, message: text, variant })
}

function sessionID(context: Context): string | undefined {
  const route = context.ui.router.current()
  return route.type === "session" ? route.sessionID : undefined
}

/**
 * The session record is authoritative after a provider switch; the prompt's
 * local selection can lag behind until its next commit.
 */
async function currentModel(context: Context): Promise<ModelRefRpc | undefined> {
  const id = sessionID(context)
  if (id) {
    try {
      await context.data.session.sync(id)
      const model = context.data.session.get(id)?.model
      if (model) {
        return {
          providerID: model.providerID,
          modelID: model.id,
          variant: model.variant,
        }
      }
    } catch {
      // Fall back to the prompt selection when the session is not loaded yet.
    }
  }
  return context.ui.model.current()
}

async function switchSession(
  context: Context,
  selection: ModelRefRpc,
  success: string,
): Promise<boolean> {
  const id = sessionID(context)
  if (!id) {
    toast(context, "Open a session before choosing a provider.", "warning")
    return false
  }
  try {
    await context.client.session.switchModel({
      sessionID: id,
      model: {
        providerID: selection.providerID,
        id: selection.modelID,
        ...(selection.variant ? { variant: selection.variant } : {}),
      },
    })
    toast(context, success, "success")
    return true
  } catch (error) {
    toast(context, `Could not switch model: ${message(error)}`, "error")
    return false
  }
}

async function switchToCandidate(context: Context, candidate: CandidateRpc): Promise<boolean> {
  const current = await currentModel(context)
  const variant =
    current?.variant && candidate.variants.includes(current.variant) ? current.variant : undefined
  return switchSession(
    context,
    { providerID: candidate.providerID, modelID: candidate.modelID, variant },
    `Switched to ${candidate.providerName} · ${candidate.modelName}`,
  )
}

async function saveProjectDefault(context: Context, candidate: CandidateRpc): Promise<void> {
  try {
    const result = await context.client.rpc(ProviderSelectionRpc).saveProject({
      providerID: candidate.providerID,
      modelID: candidate.modelID,
    })
    if (result.ok) {
      toast(
        context,
        `Saved project default: ${result.model} (${context.ui.format.path(result.path)})`,
        "success",
      )
    } else {
      toast(context, `Could not save project default: ${result.message}`, "error")
    }
  } catch (error) {
    toast(context, `Could not save project default: ${message(error)}`, "error")
  }
}

async function confirmProjectDefault(context: Context, candidate: CandidateRpc): Promise<void> {
  try {
    const confirmed = await context.ui.dialog.confirm({
      title: "Save project default?",
      message: `Use ${candidate.providerID}/${candidate.modelID} for new sessions in this project?`,
      label: { confirm: "Save", cancel: "Not now" },
    })
    if (confirmed) await saveProjectDefault(context, candidate)
  } catch (error) {
    toast(context, `Could not open the confirmation: ${message(error)}`, "error")
  }
}

/** Waits for the host to reload config, so a removed project default is no longer effective. */
function waitForConfigUpdate(context: Context, timeout = 2000): Promise<void> {
  return new Promise((resolve) => {
    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      off()
      resolve()
    }
    const timer = setTimeout(finish, timeout)
    const off = context.data.on("config.updated", finish)
  })
}

async function resetSession(context: Context): Promise<boolean> {
  let model: ModelRefRpc | null
  try {
    model = (await context.client.rpc(ProviderSelectionRpc).defaultModel({})).model
  } catch (error) {
    toast(context, `Could not read the default model: ${message(error)}`, "error")
    return false
  }
  if (!model) {
    toast(context, "OpenCode has no default model to reset this session to.", "warning")
    return false
  }
  return switchSession(
    context,
    model,
    `Reset session to ${model.providerID}/${model.modelID}`,
  )
}

async function clearProjectDefault(context: Context): Promise<boolean> {
  try {
    const result = await context.client.rpc(ProviderSelectionRpc).clearProject({})
    if (!result.ok) {
      toast(context, `Could not clear the project default: ${result.message ?? "unknown error"}`, "error")
      return false
    }
    toast(
      context,
      result.removed
        ? `Cleared project default (${context.ui.format.path(result.path)})`
        : "No project default was set.",
      "success",
    )
    return true
  } catch (error) {
    toast(context, `Could not clear the project default: ${message(error)}`, "error")
    return false
  }
}

export async function runProviderSelection(context: Context): Promise<void> {
  const current = await currentModel(context)
  if (!current) {
    toast(context, "Select a model before choosing a provider.", "warning")
    return
  }

  let result: CandidatesResult
  try {
    result = await context.client.rpc(ProviderSelectionRpc).candidates(current)
  } catch (error) {
    toast(
      context,
      `Provider selection is unavailable. Is the plugin in opencode.json? ${message(error)}`,
      "error",
    )
    return
  }

  if (result.candidates.length === 0) {
    await context.ui.dialog.alert({
      title: "No providers",
      message: `No connected provider serves ${current.providerID}/${current.modelID}. Connect another provider or choose a different model.`,
    })
    return
  }

  const note = catalogNote(result.catalog)
  const currentIndex = result.candidates.findIndex((candidate) => candidate.current)
  const startIndex = currentIndex >= 0 ? currentIndex : 0

  const choose = async (candidate: CandidateRpc) => {
    context.ui.dialog.clear()
    if (await switchToCandidate(context, candidate)) {
      await confirmProjectDefault(context, candidate)
    }
  }

  const openList = (index = startIndex) => {
    context.ui.dialog.show(
      () => (
        <ProviderList
          context={context}
          candidates={result.candidates}
          initialIndex={index}
          catalogNote={note}
          onSelect={(candidate) => {
            void choose(candidate)
          }}
          onCompare={(_candidate, position) => {
            openCompare(position)
          }}
          onReset={() => {
            void openReset()
          }}
          onClose={() => context.ui.dialog.clear()}
        />
      ),
      () => clearKeys(),
    )
    context.ui.dialog.set({ size: "large", centered: true })
  }

  const openCompare = (listIndex: number) => {
    const initialRight = result.candidates.length > 1 ? 1 : 0
    context.ui.dialog.show(
      () => (
        <ProviderCompare
          context={context}
          candidates={result.candidates}
          initialRight={initialRight}
          catalogNote={note}
          onSelect={(candidate) => {
            void choose(candidate)
          }}
          onBack={() => openList(listIndex)}
          onClose={() => context.ui.dialog.clear()}
        />
      ),
      () => clearKeys(),
    )
    context.ui.dialog.set({ size: "xlarge", centered: true })
  }

  const openReset = async () => {
    context.ui.dialog.clear()

    let project: ProjectStateRpc | undefined
    try {
      project = await context.client.rpc(ProviderSelectionRpc).project({})
    } catch {
      project = undefined
    }
    const projectModel = project?.model ?? null

    const choice = await context.ui.dialog.select({
      title: "Reset provider selection",
      placeholder: "Choose what to reset",
      options: [
        {
          title: "Reset session model",
          value: "session",
          description: "Switch this session to the effective default model",
        },
        {
          title: "Reset project default",
          value: "project",
          description: projectModel
            ? `Remove ${projectModel} from the project config`
            : "No project default is set",
          disabled: !projectModel,
        },
        {
          title: "Reset both",
          value: "both",
          description: "Reset the session and remove the project default",
        },
        {
          title: "Cancel",
          value: "cancel",
          description: "Leave everything unchanged",
        },
      ],
    })

    if (choice === undefined || choice === "cancel") {
      openList(result.candidates.length)
      return
    }

    if (choice === "project" || choice === "both") {
      const cleared = await clearProjectDefault(context)
      if (!cleared) return
      // The effective default is still the project model until the host reloads.
      if (choice === "both") await waitForConfigUpdate(context)
    }
    if (choice === "session" || choice === "both") {
      await resetSession(context)
    }
  }

  openList()
}
