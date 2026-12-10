# opencode-provider-selection

An OpenCode V2 plugin that shows every connected provider serving your current model, compares their prices side by side, and switches the session's provider without changing the model.

---

<p align="center">
  <img src="./images/ProviderSelection.png" alt="Provider selection" width="80%">
</p>

---

<p align="center">
  <img src="./images/ModelPricingDetailed.png" alt="Provider selection detailed" width="80%">
</p>

---

- `/provider-selection` opens a keyboard-driven list of connected providers for the model in the current session.
- Each row shows input, output, and combined USD prices per 1M tokens, plus context size.
- `c` opens a side-by-side comparison of the cheapest provider against any other connected provider, with cache pricing, output limits, variants, and price deltas.
- Selecting a provider switches the session model and then offers to save it as the project default.
- A reset row can reset the session, the project default, or both.

## Requirements

- OpenCode V2 (tested with 2.4.6)
- At least one provider connected for the current project
- A session with a selected chat model

## Install

Add the package to a project or global `opencode.json(c)`:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["opencode-provider-selection"]
}
```

Or install it globally with the OpenCode CLI:

```sh
opencode plugin add opencode-provider-selection@latest
```

A single `plugins` entry loads both the server and TUI parts of this package. OpenCode reloads plugins when its configuration changes; run `/reload` if the command does not appear immediately.

For local development, point `plugins` at the checkout instead:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["/absolute/path/to/opencode-provider-selection"]
}
```

## Usage

Open a session whose model you want to keep, then run:

```text
/provider-selection
```

You can also run **Choose provider** from the command palette.

The list contains only providers that are connected and enabled for the current project and serve the same underlying model. Rows are sorted by combined input + output price per 1M tokens, cheapest first. The provider currently used by the session is marked **● current**.

### Keyboard shortcuts

| Context | Key | Action |
| --- | --- | --- |
| List | `Up` / `Down` | Move between providers and the reset row |
| List | `Enter` | Switch to the selected provider, or open the reset choices |
| List | `c` | Compare the cheapest provider against another side by side |
| List | `Esc` / `q` | Close |
| Compare | `Left` / `Right` | Cycle the right-hand provider |
| Compare | `Tab` | Switch focus between the cheapest and comparison panes |
| Compare | `Enter` | Use the focused provider |
| Compare | `Esc` | Return to the list |
| Compare | `q` | Close |

Clicking a list row selects it.

### Switching providers

Selecting a provider calls OpenCode's session model switch with the same underlying model on the chosen provider. If the current variant exists on the target provider, it is kept for the session.

After a successful switch, the plugin asks **Save project default?**:

- **Save** writes the root `"model": "provider/model"` key to the `opencode.jsonc` (or `opencode.json`) file at the project root, creating `opencode.jsonc` when neither exists. Existing comments and formatting are preserved.
- **Not now** leaves configuration untouched.

This is a project default, not a user-global setting. It applies to new sessions in this project; the current session keeps the provider you just selected. Variants are deliberately not written to the project default. Only the project-root `opencode.jsonc`/`opencode.json` is read or written; `.opencode` configs and ancestor configs are left untouched.

### Reset

The last row, **Reset provider selection…**, asks every time what to reset:

| Choice | Behavior |
| --- | --- |
| **Reset session model** | Switches the current session to the effective default model |
| **Reset project default** | Removes the root `model` key from the project-root config; disabled when no project default is set |
| **Reset both** | Removes the project default, waits for OpenCode to reload its config, then resets the session |
| **Cancel** | Returns to the list without changing anything |

Reset only affects this session and the project-root `model` key.

> **Limitation:** OpenCode has no public API for clearing a session's model override. "Reset session model" therefore switches the session to the effective default (the project default when set, otherwise OpenCode's default) rather than removing the override itself.

## Matching and pricing

The current model is identified using OpenCode's model metadata plus the optional [models.dev](https://models.dev) catalog. A provider is listed when it exposes an enabled chat model that matches the current model through:

1. the same provider and model ID,
2. a matching `canonical_model_id`,
3. or an identical model ID, before or after normalization, that contains a version digit.

Normalization lowercases and trims the ID, drops OpenRouter's leading `~`, strips everything before the first `/` (a leading vendor namespace), normalizes dots and underscores to dashes, collapses repeated dashes, removes a trailing release date, and trims leading and trailing dashes. OpenRouter's models.dev entries can supply canonical IDs for providers whose own entries lack them. OpenRouter is only a reference catalog: it is never forced or selected automatically.

Prices are shown in USD per 1M tokens. OpenCode's cost data is used first, with any missing component filled from the provider's models.dev entry or another entry for the same canonical model. The ranking uses:

```text
total = input + output
```

Unknown totals sort last, and the row is marked `tiered` when a model defines more than one cost entry. In that case the displayed price comes from the untiered entry, or from the smallest context tier when every entry is tiered. If models.dev is unavailable, the list falls back to OpenCode data and shows a note; when the cached catalog is stale, the note warns that prices may have changed.

## Development

```sh
npm install
npm run typecheck
npm test
npm run test:watch
```

Useful source locations:

- `src/index.ts` — server plugin, RPC handlers, and catalog usage
- `src/tui.tsx` — TUI entrypoint and slash command
- `src/tui/run.tsx` — switch, save, and reset flows
- `src/tui/list.tsx` / `src/tui/compare.tsx` — list and comparison views
- `src/rpc.ts` — shared zod RPC contract
- `src/shared/` — model matching and pricing
- `test/` — unit tests for matching, pricing, candidates, config writes, and the catalog

The package ships `src`, `images`, `README.md`, and `LICENSE`; OpenCode loads the TypeScript entrypoints directly.

## License

MIT © 2026 hrmeetsingh
