import type { Context } from "@opencode/plugin/tui/context"
import type { KeyEvent } from "@opentui/core"

type Handler = (event: KeyEvent) => void

interface KeyState {
  active?: Handler
  renderers: WeakSet<object>
}

/**
 * The host does not dispose plugin dialog components when a dialog closes, so
 * component-scoped listeners would survive and steal keys from the prompt.
 * Keep one process-wide listener and route keys to whichever dialog is open.
 */
const state: KeyState = (() => {
  const key = Symbol.for("opencode-provider-selection.key-state")
  const root = globalThis as Record<symbol, unknown>
  const existing = root[key] as KeyState | undefined
  if (existing) return existing
  const created: KeyState = { renderers: new WeakSet() }
  root[key] = created
  return created
})()

/** Installs the process-wide key dispatcher once and returns its teardown. */
export function installKeys(context: Context): () => void {
  if (state.renderers.has(context.renderer)) return () => undefined
  state.renderers.add(context.renderer)
  const dispatch = (event: KeyEvent) => {
    if (event.eventType === "release") return
    state.active?.(event)
  }
  // OpenCode's keymap attaches with prependListener, so a normal listener runs
  // too late: the host can consume Up/Down (prompt history, dialog navigation,
  // etc.) before the dialog sees them. Prepend so the dialog gets first claim
  // and can stop propagation while it is open.
  const keyInput = context.renderer.keyInput
  if (typeof keyInput.prependListener === "function") {
    keyInput.prependListener("keypress", dispatch)
  } else {
    keyInput.on("keypress", dispatch)
  }
  return () => {
    keyInput.off("keypress", dispatch)
    state.renderers.delete(context.renderer)
    state.active = undefined
  }
}

/** Makes this dialog the only receiver of plugin keys. */
export function useKeys(handler: Handler): void {
  state.active = handler
}

/** Stops routing keys to the dialog that just closed. */
export function clearKeys(): void {
  state.active = undefined
}

export function isEnter(event: KeyEvent): boolean {
  return event.name === "return" || event.name === "enter"
}

export function isEscape(event: KeyEvent): boolean {
  return event.name === "escape" || event.name === "esc"
}

function normalizedName(event: KeyEvent): string {
  return String(event.name ?? "")
    .toLowerCase()
    .replace(/[_-]/g, "")
}

export function isUp(event: KeyEvent): boolean {
  const name = normalizedName(event)
  return name === "up" || name === "arrowup" || name === "kpup"
}

export function isDown(event: KeyEvent): boolean {
  const name = normalizedName(event)
  return name === "down" || name === "arrowdown" || name === "kpdown"
}

export function isLeft(event: KeyEvent): boolean {
  const name = normalizedName(event)
  return name === "left" || name === "arrowleft" || name === "kpleft"
}

export function isRight(event: KeyEvent): boolean {
  const name = normalizedName(event)
  return name === "right" || name === "arrowright" || name === "kpright"
}

export function consume(event: KeyEvent): void {
  event.preventDefault()
  event.stopPropagation()
}
