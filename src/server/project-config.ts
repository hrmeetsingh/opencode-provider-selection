import { applyEdits, modify, parse } from "jsonc-parser"
import type { ParseError } from "jsonc-parser"
import { randomBytes } from "node:crypto"
import { chmod, mkdir, readFile, rename, stat, unlink, writeFile } from "node:fs/promises"
import { dirname, join, resolve, sep } from "node:path"
import type { ProjectModelState, ProjectModelWrite } from "../shared/types.js"

const CONFIG_FILES = ["opencode.jsonc", "opencode.json"] as const
const NEW_CONFIG_FILE = "opencode.jsonc"
const NEW_CONFIG_CONTENT = `{\n  "$schema": "https://opencode.ai/config.json"\n}\n`

const FORMATTING = {
  insertSpaces: true,
  tabSize: 2,
  eol: "\n",
} as const

export class ProjectConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "ProjectConfigError"
  }
}

async function exists(path: string): Promise<boolean> {
  try {
    const info = await stat(path)
    return info.isFile()
  } catch {
    return false
  }
}

async function targetFor(root: string): Promise<string> {
  for (const name of CONFIG_FILES) {
    const candidate = join(root, name)
    if (await exists(candidate)) return candidate
  }
  return join(root, NEW_CONFIG_FILE)
}

function inside(root: string, path: string): boolean {
  const base = resolve(root)
  const target = resolve(path)
  return target === base || target.startsWith(base + sep)
}

function parseConfig(text: string, path: string): Record<string, unknown> {
  const errors: ParseError[] = []
  const value = parse(text, errors, { allowTrailingComma: true, disallowComments: false })
  if (errors.length > 0) {
    throw new ProjectConfigError(`${path} is not valid JSONC`)
  }
  if (value === undefined || value === null) return {}
  if (typeof value !== "object" || Array.isArray(value)) {
    throw new ProjectConfigError(`${path} must contain a JSON object`)
  }
  return value as Record<string, unknown>
}

function modelEntry(value: unknown): string | null {
  if (typeof value === "string" && value.trim().length > 0) return value.trim()
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const record = value as Record<string, unknown>
    const providerID = record.providerID
    const model = record.model
    if (typeof providerID === "string" && providerID.length > 0 && typeof model === "string" && model.length > 0) {
      const variant = typeof record.variant === "string" && record.variant.length > 0 ? `#${record.variant}` : ""
      return `${providerID}/${model}${variant}`
    }
  }
  return null
}

async function readTarget(path: string): Promise<{ text: string; data: Record<string, unknown> } | undefined> {
  if (!(await exists(path))) return undefined
  let text: string
  try {
    text = await readFile(path, "utf8")
  } catch (error) {
    throw new ProjectConfigError(`Could not read ${path}: ${(error as Error).message}`)
  }
  return { text, data: parseConfig(text, path) }
}

async function atomicWrite(path: string, contents: string): Promise<void> {
  const directory = dirname(path)
  await mkdir(directory, { recursive: true })
  const temp = join(
    directory,
    `.${path.split(sep).pop() ?? "opencode.jsonc"}.${process.pid}.${randomBytes(4).toString("hex")}.tmp`,
  )
  let mode: number | undefined
  try {
    mode = (await stat(path)).mode & 0o777
  } catch {
    mode = undefined
  }
  try {
    await writeFile(temp, contents, { encoding: "utf8", mode: mode ?? 0o644 })
    if (mode !== undefined) await chmod(temp, mode)
    await rename(temp, path)
  } catch (error) {
    await unlink(temp).catch(() => undefined)
    throw error
  }
}

/** Reads the project's root `model` setting. */
export async function readProjectModel(root: string): Promise<ProjectModelState> {
  const targetPath = await targetFor(root)
  if (!inside(root, targetPath)) throw new ProjectConfigError("Project config is outside the project")
  const current = await readTarget(targetPath)
  if (!current) return { path: null, model: null, targetPath }
  const model = modelEntry(current.data.model)
  return { path: model ? targetPath : null, model, targetPath }
}

/** Writes the project's root `model` setting, preserving comments and formatting. */
export async function writeProjectModel(
  root: string,
  providerID: string,
  modelID: string,
): Promise<ProjectModelWrite> {
  const provider = providerID.trim()
  const model = modelID.trim()
  if (!provider || !model) throw new ProjectConfigError("Provider and model IDs are required")
  if (provider.includes("/")) throw new ProjectConfigError("Provider IDs cannot contain a slash")
  if (provider.includes("#") || model.includes("#")) {
    throw new ProjectConfigError("Provider and model IDs cannot contain #")
  }
  if (/\s/.test(provider) || /\s/.test(model)) {
    throw new ProjectConfigError("Provider and model IDs cannot contain whitespace")
  }

  const targetPath = await targetFor(root)
  if (!inside(root, targetPath)) throw new ProjectConfigError("Project config is outside the project")

  const current = await readTarget(targetPath)
  const text = current?.text ?? NEW_CONFIG_CONTENT
  if (current) parseConfig(text, targetPath)

  const value = `${provider}/${model}`
  const edits = modify(text, ["model"], value, { formattingOptions: FORMATTING })
  const next = applyEdits(text, edits)
  if (next === text) return { path: targetPath, model: value }

  await atomicWrite(targetPath, next.endsWith("\n") ? next : `${next}\n`)
  return { path: targetPath, model: value }
}

/** Removes the project's root `model` setting. */
export async function clearProjectModel(root: string): Promise<{ path: string; removed: boolean }> {
  const targetPath = await targetFor(root)
  if (!inside(root, targetPath)) throw new ProjectConfigError("Project config is outside the project")
  const current = await readTarget(targetPath)
  if (!current || !("model" in current.data)) return { path: targetPath, removed: false }

  const edits = modify(current.text, ["model"], undefined, { formattingOptions: FORMATTING })
  const next = applyEdits(current.text, edits)
  await atomicWrite(targetPath, next.endsWith("\n") ? next : `${next}\n`)
  return { path: targetPath, removed: true }
}
