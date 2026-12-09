import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import {
  ProjectConfigError,
  clearProjectModel,
  readProjectModel,
  writeProjectModel,
} from "../src/server/project-config.js"

const directories: string[] = []

async function workspace(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "provider-selection-"))
  directories.push(directory)
  return directory
}

afterEach(async () => {
  await Promise.all(directories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })))
})

describe("project config", () => {
  it("writes, reads, and clears the root model while preserving comments", async () => {
    const root = await workspace()
    const path = join(root, "opencode.jsonc")
    await writeFile(
      path,
      `{
  // project settings
  "$schema": "https://opencode.ai/config.json",
  "theme": "tokyonight",
  "model": "opencode/tinsel-alpha-free",
}
`,
    )

    expect(await readProjectModel(root)).toEqual({
      path,
      model: "opencode/tinsel-alpha-free",
      targetPath: path,
    })

    const written = await writeProjectModel(root, "openrouter", "anthropic/claude-sonnet-4.5")
    expect(written).toEqual({ path, model: "openrouter/anthropic/claude-sonnet-4.5" })

    const text = await readFile(path, "utf8")
    expect(text).toContain("// project settings")
    expect(text).toContain('"theme": "tokyonight"')
    expect(text).toContain('"model": "openrouter/anthropic/claude-sonnet-4.5"')
    expect(await readProjectModel(root)).toEqual({
      path,
      model: "openrouter/anthropic/claude-sonnet-4.5",
      targetPath: path,
    })

    expect(await clearProjectModel(root)).toEqual({ path, removed: true })
    const cleared = await readFile(path, "utf8")
    expect(cleared).toContain("// project settings")
    expect(cleared).not.toContain('"model"')
    expect(await readProjectModel(root)).toEqual({ path: null, model: null, targetPath: path })
    expect(await clearProjectModel(root)).toEqual({ path, removed: false })
  })

  it("updates an existing opencode.json when no jsonc file exists", async () => {
    const root = await workspace()
    const path = join(root, "opencode.json")
    await writeFile(path, '{\n  "model": "old/model"\n}\n')

    expect((await readProjectModel(root)).targetPath).toBe(path)
    await writeProjectModel(root, "new", "model-1")
    expect(JSON.parse(await readFile(path, "utf8"))).toEqual({ model: "new/model-1" })
  })

  it("creates opencode.jsonc with a schema when no config exists", async () => {
    const root = await workspace()
    const path = join(root, "opencode.jsonc")

    expect(await readProjectModel(root)).toEqual({ path: null, model: null, targetPath: path })
    await writeProjectModel(root, "opencode", "tinsel-alpha-free")

    const text = await readFile(path, "utf8")
    expect(text).toContain('"$schema": "https://opencode.ai/config.json"')
    expect(text).toContain('"model": "opencode/tinsel-alpha-free"')
    expect((await readProjectModel(root)).model).toBe("opencode/tinsel-alpha-free")
  })

  it("reads the object form of model", async () => {
    const root = await workspace()
    await writeFile(
      join(root, "opencode.jsonc"),
      '{\n  "model": { "providerID": "openrouter", "model": "anthropic/claude-sonnet-4.5", "variant": "high" }\n}\n',
    )
    expect((await readProjectModel(root)).model).toBe(
      "openrouter/anthropic/claude-sonnet-4.5#high",
    )
  })

  it("rejects malformed IDs", async () => {
    const root = await workspace()
    await expect(writeProjectModel(root, "open/router", "model-1")).rejects.toBeInstanceOf(
      ProjectConfigError,
    )
    await expect(writeProjectModel(root, "openrouter", "model#high")).rejects.toBeInstanceOf(
      ProjectConfigError,
    )
    await expect(writeProjectModel(root, "open router", "model-1")).rejects.toBeInstanceOf(
      ProjectConfigError,
    )
  })

  it("refuses to rewrite invalid JSONC", async () => {
    const root = await workspace()
    const path = join(root, "opencode.jsonc")
    const broken = '{ "model": "old/model", // no closing brace\n'
    await writeFile(path, broken)

    await expect(writeProjectModel(root, "new", "model-1")).rejects.toBeInstanceOf(ProjectConfigError)
    expect(await readFile(path, "utf8")).toBe(broken)
  })
})
