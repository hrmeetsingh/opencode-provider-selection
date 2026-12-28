/** @jsxImportSource @opentui/solid */
import { Plugin } from "@opencode/plugin/tui"
import { installKeys } from "./tui/keys.js"
import { runProviderSelection } from "./tui/run.js"

export default Plugin.define({
  id: "provider-selection.tui",
  setup(context) {
    const stopKeys = installKeys(context)
    context.keymap.layer(() => ({
      mode: "global",
      commands: [
        {
          id: "provider-selection.open",
          title: "Choose provider",
          description: "Compare connected providers serving the current model",
          group: "Provider selection",
          palette: true,
          slash: { name: "provider-selection" },
          run: () => runProviderSelection(context),
        },
      ],
    }))
    return stopKeys
  },
})
