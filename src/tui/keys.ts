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
  context.renderer.keyInput.on("keypress", dispatch)
  return () => {
    context.renderer.keyInput.off("keypress", dispatch)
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

export function isUp(event: KeyEvent): boolean {
  return event.name === "up" || event.name === "arrow_up"
}

export function isDown(event: KeyEvent): boolean {
  return event.name === "down" || event.name === "arrow_down"
}

export function isLeft(event: KeyEvent): boolean {
  return event.name === "left" || event.name === "arrow_left"
}

export function isRight(event: KeyEvent): boolean {
  return event.name === "right" || event.name === "arrow_right"
}

export function consume(event: KeyEvent): void {
  event.preventDefault()
  event.stopPropagation()
}
