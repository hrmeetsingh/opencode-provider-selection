/** @jsxImportSource @opentui/solid */
import type { Context } from "@opencode/plugin/tui/context"
import type { ScrollBoxRenderable } from "@opentui/core"
import { For, Show, createEffect, createSignal } from "solid-js"
import type { CandidateRpc } from "../rpc.js"
import { formatCost, formatLimit } from "../shared/pricing.js"
import { modelTitle, statusLabel } from "./format.js"
import { consume, isDown, isEnter, isEscape, isUp, useKeys } from "./keys.js"

export interface ProviderListProps {
  readonly context: Context
  readonly candidates: readonly CandidateRpc[]
  readonly initialIndex: number
  readonly catalogNote?: string
  readonly onSelect: (candidate: CandidateRpc) => void
  readonly onCompare: (candidate: CandidateRpc, index: number) => void
  readonly onReset: () => void
  readonly onClose: () => void
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

export function ProviderList(props: ProviderListProps) {
  const theme = props.context.theme
  const resetIndex = () => props.candidates.length
  const [index, setIndex] = createSignal(clamp(props.initialIndex, 0, resetIndex()))
  let scroll: ScrollBoxRenderable | undefined

  const move = (delta: number) => {
    const count = props.candidates.length + 1
    setIndex((current) => (current + delta + count) % count)
  }

  const selected = () => props.candidates[index()]

  const activate = () => {
    const candidate = selected()
    if (candidate) props.onSelect(candidate)
    else props.onReset()
  }

  const compare = () => {
    const candidate = selected()
    if (candidate) props.onCompare(candidate, index())
  }

  useKeys((event) => {
    if (event.eventType === "release") return
    if (isUp(event)) {
      move(-1)
      consume(event)
    } else if (isDown(event)) {
      move(1)
      consume(event)
    } else if (isEnter(event)) {
      activate()
      consume(event)
    } else if (isEscape(event)) {
      props.onClose()
      consume(event)
    } else if (event.name === "c" && !event.ctrl && !event.meta) {
      compare()
      consume(event)
    } else if (event.name === "q" && !event.ctrl && !event.meta) {
      props.onClose()
      consume(event)
    }
  })

  createEffect(() => {
    const current = index()
    const id = current === resetIndex() ? "provider-row-reset" : `provider-row-${current}`
    scroll?.scrollChildIntoView(id, { align: "nearest", inset: 1 })
  })

  return (
    <box flexDirection="column" flexGrow={1} height="100%" padding={1}>
      <box flexDirection="column" paddingBottom={1}>
        <text>
          <strong>Provider selection</strong>
        </text>
        <box flexDirection="row" overflow="hidden">
          <text fg={theme.text.muted} wrapMode="none">
            Connected providers serving{" "}
          </text>
          <text fg={theme.text.base} wrapMode="none">
            {modelTitle(props.candidates)}
          </text>
        </box>
        <text fg={theme.text.faint} wrapMode="none">
          Sorted by input + output per 1M tokens
        </text>
      </box>

      <scrollbox
        ref={(value) => {
          scroll = value
        }}
        flexGrow={1}
        focusable={false}
        scrollX={false}
        scrollY
      >
        <For each={props.candidates}>
          {(candidate, position) => {
            const isSelected = () => index() === position()
            return (
              <box
                id={`provider-row-${position()}`}
                flexDirection="column"
                height={2}
                paddingLeft={1}
                paddingRight={1}
                backgroundColor={isSelected() ? theme.background.raised.high : undefined}
                onMouseDown={() => setIndex(position())}
              >
                <box flexDirection="row" overflow="hidden">
                  <text
                    fg={isSelected() ? theme.text.action.primary.base : theme.text.muted}
                    wrapMode="none"
                  >
                    {isSelected() ? "▸ " : "  "}
                  </text>
                  <text wrapMode="none">
                    <strong>{candidate.providerName}</strong>
                  </text>
                  <text fg={theme.text.muted} wrapMode="none">
                    {" · "}
                    {candidate.modelName}
                  </text>
                  <Show when={candidate.current}>
                    <text fg={theme.text.feedback.success.base} wrapMode="none">
                      {"  ● current"}
                    </text>
                  </Show>
                  <Show when={statusLabel(candidate)}>
                    <text fg={theme.text.feedback.warning.base} wrapMode="none">
                      {"  "}
                      {statusLabel(candidate)}
                    </text>
                  </Show>
                </box>
                <box flexDirection="row" overflow="hidden">
                  <text fg={theme.text.muted} wrapMode="none">
                    in{" "}
                  </text>
                  <text fg={theme.text.base} wrapMode="none">
                    {formatCost(candidate.input)}
                  </text>
                  <text fg={theme.text.muted} wrapMode="none">
                    {" /1M · out "}
                  </text>
                  <text fg={theme.text.base} wrapMode="none">
                    {formatCost(candidate.output)}
                  </text>
                  <text fg={theme.text.muted} wrapMode="none">
                    {" /1M · total "}
                  </text>
                  <text fg={theme.text.action.primary.base} wrapMode="none">
                    {formatCost(candidate.total)}
                  </text>
                  <text fg={theme.text.muted} wrapMode="none">
                    {" /1M"}
                  </text>
                  <Show when={typeof candidate.context === "number"}>
                    <text fg={theme.text.faint} wrapMode="none">
                      {" · "}
                      {formatLimit(candidate.context)}
                      {" ctx"}
                    </text>
                  </Show>
                  <Show when={candidate.tiered}>
                    <text fg={theme.text.faint} wrapMode="none">
                      {" · tiered"}
                    </text>
                  </Show>
                </box>
              </box>
            )
          }}
        </For>

        <box
          id="provider-row-reset"
          flexDirection="column"
          height={2}
          marginTop={1}
          paddingLeft={1}
          paddingRight={1}
          backgroundColor={index() === resetIndex() ? theme.background.raised.high : undefined}
          onMouseDown={() => setIndex(resetIndex())}
        >
          <box flexDirection="row" overflow="hidden">
            <text
              fg={index() === resetIndex() ? theme.text.feedback.warning.base : theme.text.muted}
              wrapMode="none"
            >
              {index() === resetIndex() ? "▸ " : "  "}
            </text>
            <text fg={theme.text.feedback.warning.base} wrapMode="none">
              Reset provider selection…
            </text>
          </box>
          <text fg={theme.text.faint} wrapMode="none">
            Choose session model, project default, both, or cancel
          </text>
        </box>
      </scrollbox>

      <box flexDirection="column" paddingTop={1} border={["top"]} borderColor={theme.border.base}>
        <text fg={theme.text.muted} wrapMode="none">
          ↑/↓ move · Enter use · c compare · Esc close
        </text>
        <Show when={props.catalogNote}>
          <text fg={theme.text.feedback.warning.base} wrapMode="none">
            {props.catalogNote}
          </text>
        </Show>
      </box>
    </box>
  )
}
