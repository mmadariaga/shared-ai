# status-picker Specification

## Purpose

The status-picker capability defines the dedicated change-name picker that `/sai-status` runs in its own card (`sai/commands/status/body.md` § Step 1) to resolve a missing change name. A trimmed, non-empty invocation-envelope `arguments_value` is authoritative; when it is empty, the capability uses `openspec list --json` and adds a "See all" option on the 2+ branch for bulk status.
## Requirements
### Requirement: sai-status uses a dedicated status-picker

`sai-status` SHALL resolve a missing change name in its own card's Step 1 (`sai/commands/status/body.md`) rather than through the shared `change-picker.md`. The status card SHALL use the invocation envelope's only request field: a trimmed, non-empty `arguments_value` is authoritative and the 0/1/N fallback runs only when it is empty. `openspec list --json` SHALL remain the sole source for that fallback, followed by resolved-name substitution. Resolution SHALL NOT scan conversation history or require a labelled line. No other `sai-*` command SHALL load the status card.

#### Scenario: sai-status resolves in its own card
- **WHEN** `/sai-status` is invoked
- **THEN** it resolves the change name in Step 1 of `sai/commands/status/body.md`, and does not fetch `change-picker.md`

#### Scenario: change name already provided is a no-op
- **WHEN** `/sai-status` is invoked with a non-empty trimmed `arguments_value`
- **THEN** the status picker is a no-op — no `openspec list --json` call or user prompt is made, and the single-change panel is rendered for the provided change

### Requirement: status-picker 0-change and 1-change branches match change-picker

On the zero-changes and exactly-one-change branches, the status card SHALL behave identically to `change-picker.md` when `arguments_value` is empty: zero changes SHALL stop and print the "No active changes found. Run `/sai-explore` to create one." message; exactly one change SHALL ask "Use change '{name}'?" with yes/no semantics and the same decline/stop behavior. Neither branch SHALL offer a "See all" option.

#### Scenario: zero active changes
- **WHEN** the status card's Step 1 runs with an empty `arguments_value` and `openspec list --json` returns an empty `changes` array
- **THEN** it stops and prints "No active changes found. Run `/sai-explore` to create one." with no "See all" option

#### Scenario: exactly one active change
- **WHEN** the status card's Step 1 runs with an empty `arguments_value` and `openspec list --json` returns exactly one change
- **THEN** it asks "Use change '{name}'?" with yes/no options, resolving to that change on yes and declining on anything else, with no "See all" option

### Requirement: status-picker 2+ branch offers "See all" as the first option

On the two-or-more-changes branch, the status card SHALL present a closed-choice prompt whose FIRST option is "See all", followed by one option per active change name in the order returned by `openspec list --json`. Selecting a specific change SHALL resolve that change name and fall through to the standard single-change `sai-status` panel, identical to the change-picker N branch. Selecting "See all" SHALL print exactly `> BULK-MODE ACTIVE` and trigger the bulk status table. The prompt SHALL be presented through the harness's native option-picker where one exists, with a plain-text fallback listing "See all" as option 1 followed by the changes, identically across opencode and Claude Code.

#### Scenario: See all is the first option
- **WHEN** the status card's Step 1 runs with an empty `arguments_value` and `openspec list --json` returns two or more changes
- **THEN** the prompt's first option is "See all" and the remaining options are the change names in list order

#### Scenario: selecting a specific change renders the single-change panel
- **WHEN** the user selects one of the change-name options
- **THEN** that change is resolved and the standard single-change `sai-status` panel is rendered, exactly as the change-picker N branch would produce

#### Scenario: selecting See all triggers the bulk table
- **WHEN** the user selects the "See all" option
- **THEN** the agent prints exactly `> BULK-MODE ACTIVE` and renders the bulk status table for all active changes instead of a single-change panel

#### Scenario: supported-harness presentation
- **WHEN** the 2+ prompt is presented under opencode or Claude Code
- **THEN** the option set and its semantics are identical across the two supported harnesses, using each harness's native option-picker with a plain-text fallback and no harness-specific branch

### Requirement: status-picker preserves the read-only invariant

The status card's Step 1 SHALL NOT create, modify, or delete any file under `openspec/` or elsewhere. Its only side effects SHALL be running `sai/tools/change-picker.js` with the read-only `openspec list --json` call that tool makes, local file reads, presenting the picker prompt, and — on "See all" — printing the `> BULK-MODE ACTIVE` signal line as conversation text.

#### Scenario: no writes during resolution or See all
- **WHEN** the status card's Step 1 runs any branch, including "See all"
- **THEN** no file under any `openspec/` path (nor `.openspec.yaml`) is created, modified, or deleted

#### Scenario: the tool invocation adds no write
- **WHEN** the status card resolves a change name by running `node <tool-path> resolve "<arguments_value>" --bulk-option --json --cwd <project-root>`
- **THEN** the only observable effect is the tool's read-only `openspec list --json` call and its reported outcome

