/** @jsxImportSource @opentui/solid */
import type { Context } from "@opencode/plugin/tui/context"
import { Show, createSignal } from "solid-js"
import type { CandidateRpc } from "../rpc.js"
import {
  cacheReadLabel,
  cacheWriteLabel,
  contextLabel,
  deltaLabel,
  inputLabel,
  outputLabel,
  outputLimitLabel,
  providerModel,
  statusLabel,
  totalLabel,
  variantLabel,
} from "./format.js"
import { consume, isEnter, isEscape, isLeft, isRight, useKeys } from "./keys.js"

export interface ProviderCompareProps {
  readonly context: Context
  readonly candidates: readonly CandidateRpc[]
  /** Index of the initially shown right-hand provider; defaults to the second cheapest. */
  readonly initialRight: number
  readonly catalogNote?: string
  readonly onSelect: (candidate: CandidateRpc) => void
  readonly onBack: () => void
  readonly onClose: () => void
}

type Focus = "left" | "right"

function DetailRow(props: {
  readonly theme: Context["theme"]
  readonly label: string
  readonly value: string
  readonly accent?: boolean
}) {
  return (
    <box flexDirection="row" height={1}>
      <box width={14} flexShrink={0}>
        <text fg={props.theme.text.muted} wrapMode="none">
          {props.label}
        </text>
      </box>
      <text
        fg={props.accent ? props.theme.text.action.primary.base : props.theme.text.base}
        wrapMode="none"
        truncate
      >
        {props.value}
      </text>
    </box>
  )
}

function DetailPane(props: {
  readonly theme: Context["theme"]
  readonly candidate: CandidateRpc | undefined
  readonly focused: boolean
  readonly label: string
  readonly cheapest: CandidateRpc
}) {
  const accent = () =>
    props.focused ? props.theme.text.action.primary.base : props.theme.border.base

  return (
    <box
      flexDirection="column"
      flexGrow={1}
      flexBasis={0}
      border
      borderStyle="rounded"
      borderColor={accent()}
      title={` ${props.label} `}
      titleColor={accent()}
      padding={1}
    >
      <Show
        when={props.candidate}
        fallback={
          <box flexDirection="column" flexGrow={1} justifyContent="center" alignItems="center">
            <text fg={props.theme.text.muted}>No other connected provider</text>
            <text fg={props.theme.text.muted}>serves this model.</text>
          </box>
        }
      >
        {(candidate) => (
          <>
            <text wrapMode="word">
              <strong>{candidate().modelName}</strong>
            </text>
            <text fg={props.theme.text.muted} wrapMode="none" truncate>
              {providerModel(candidate())}
            </text>
            <Show when={candidate().current}>
              <text fg={props.theme.text.feedback.success.base} wrapMode="none">
                ● current session
              </text>
            </Show>
            <box height={1} />
            <DetailRow theme={props.theme} label="Input" value={inputLabel(candidate())} />
            <DetailRow theme={props.theme} label="Output" value={outputLabel(candidate())} />
            <DetailRow theme={props.theme} label="Total" value={totalLabel(candidate())} accent />
            <DetailRow theme={props.theme} label="Cache read" value={cacheReadLabel(candidate())} />
            <DetailRow theme={props.theme} label="Cache write" value={cacheWriteLabel(candidate())} />
            <DetailRow theme={props.theme} label="Context" value={contextLabel(candidate())} />
            <DetailRow theme={props.theme} label="Max output" value={outputLimitLabel(candidate())} />
            <DetailRow theme={props.theme} label="Variants" value={variantLabel(candidate())} />
            <Show when={statusLabel(candidate())}>
              <DetailRow theme={props.theme} label="Status" value={statusLabel(candidate())} />
            </Show>
            <box height={1} />
            <DetailRow
              theme={props.theme}
              label={props.label === "Cheapest" ? "Baseline" : "Delta"}
              value={
                props.label === "Cheapest"
                  ? "Cheapest connected provider"
                  : deltaLabel(candidate(), props.cheapest)
              }
            />
          </>
        )}
      </Show>
    </box>
  )
}

export function ProviderCompare(props: ProviderCompareProps) {
  const theme = props.context.theme
  const total = props.candidates.length
  const count = total - 1
  const [rightIndex, setRightIndex] = createSignal(
    count > 0 ? Math.min(Math.max(props.initialRight, 1), total - 1) : undefined,
  )
  const [focus, setFocus] = createSignal<Focus>("left")

  const right = () => {
    const index = rightIndex()
    return index === undefined ? undefined : props.candidates[index]
  }

  const rightLabel = () => {
    const index = rightIndex()
    return index === undefined ? "Compare" : `Compare ${index}/${total - 1}`
  }

  const cycle = (delta: number) => {
    if (count < 1) return
    const index = rightIndex() ?? 1
    const offset = index - 1
    setRightIndex(((offset + delta + count) % count) + 1)
  }

  const toggle = () => {
    if (focus() === "left") {
      if (right()) setFocus("right")
    } else {
      setFocus("left")
    }
  }

  const use = () => {
    if (focus() === "left") {
      props.onSelect(props.candidates[0])
      return
    }
    const candidate = right()
    if (candidate) props.onSelect(candidate)
  }

  useKeys((event) => {
    if (event.eventType === "release") return
    if (isLeft(event)) {
      cycle(-1)
      consume(event)
    } else if (isRight(event)) {
      cycle(1)
      consume(event)
    } else if (event.name === "tab") {
      toggle()
      consume(event)
    } else if (isEnter(event)) {
      use()
      consume(event)
    } else if (isEscape(event)) {
      props.onBack()
      consume(event)
    } else if (event.name === "q" && !event.ctrl && !event.meta) {
      props.onClose()
      consume(event)
    }
  })

  return (
    <box flexDirection="column" flexGrow={1} height="100%" padding={1}>
      <box flexDirection="column" paddingBottom={1}>
        <text>
          <strong>Compare providers</strong>
        </text>
        <text fg={theme.text.muted} wrapMode="none" truncate>
          Cheapest on the left. Use ←/→ to cycle the right pane, Tab to switch focus.
        </text>
      </box>

      <box flexDirection="row" flexGrow={1} gap={1}>
        <DetailPane
          theme={theme}
          candidate={props.candidates[0]}
          focused={focus() === "left"}
          label="Cheapest"
          cheapest={props.candidates[0]}
        />
        <DetailPane
          theme={theme}
          candidate={right()}
          focused={focus() === "right"}
          label={rightLabel()}
          cheapest={props.candidates[0]}
        />
      </box>

      <box flexDirection="column" paddingTop={1} border={["top"]} borderColor={theme.border.base}>
        <text fg={theme.text.muted} wrapMode="none">
          ←/→ cycle right · Tab focus · Enter use focused · Esc back
        </text>
        <Show when={count < 1}>
          <text fg={theme.text.feedback.warning.base} wrapMode="none">
            Connect another provider to compare alternatives.
          </text>
        </Show>
        <Show when={props.catalogNote}>
          <text fg={theme.text.feedback.warning.base} wrapMode="none">
            {props.catalogNote}
          </text>
        </Show>
      </box>
    </box>
  )
}
