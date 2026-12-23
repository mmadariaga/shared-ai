# worker-dispatch-prompt-template Specification

## Purpose
Define the create call of routed worker bindings, which carries the caller's first message, and their answer-only continuations.

## Requirements

### Requirement: Routed worker bindings create the worker with the caller's first message

Each Claude Code and opencode worker binding SHALL create its worker with one create call whose `prompt` argument names only the placeholder `<first message>`: the binding carries no worker-specific dispatch prompt, no ready-only text, and no task content of its own. The coordinator SHALL replace the placeholder with its first message to that worker: the `--report-dir` line, the `--harness` line on a cross-routed worker, any extra envelope line its card names (such as backfill's `--transfer-dir` or Direct Build's `--direct-build`, `--document-file`, `--document-hash`, and `Scratch folder:` lines), then the step pointer or the brief, so the worker starts its task in its first turn and returns no `event: ready`. The installer SHALL validate every binding's create prompt against that one placeholder (`FIRST_MESSAGE` of `bin/worker-matrix.js`). The binding SHALL NOT define, serialize, concatenate, or reinterpret a wrapper-echo field; phase-specific parsing of the envelope remains owned by the coordinator and the worker contract.

#### Scenario: Every current binding carries the first-message placeholder

- **WHEN** the active binding files are inspected
- **THEN** each initial `Agent` or `subagent` create call SHALL carry `prompt: "<first message>"` and no other prompt text
- **AND** the Claude binding SHALL retain background `Agent` dispatch semantics, while the opencode binding SHALL query the route of `sai/policies/claude-dispatch.md` before every creation, use background `subagent` dispatch semantics (`background: true`) when it answers `opencode`, and use that policy's `start` with the same first message when it answers `claude`

#### Scenario: The first message carries the task

- **WHEN** a coordinator creates a routed worker
- **THEN** the creation message SHALL open with the `--report-dir` line, followed by the `--harness` line when the worker is cross-routed and any extra envelope line of the card, then the step pointer or the brief
- **AND** the worker SHALL start its task in that turn, with no ready-only turn before it, and phase-specific worker resolution SHALL continue to own interpretation of `arguments_value`

#### Scenario: Continuation prompts are not initial dispatches

- **WHEN** a binding's calls are parsed
- **THEN** only the create call without a `sessionID` SHALL be validated as the initial dispatch
- **AND** continuation calls carrying the captured handle SHALL not be mistaken for it

#### Scenario: Binding prompt drift is installer-validated

- **WHEN** Claude or opencode worker projections are installed or validated
- **THEN** an installer-owned binding check SHALL validate every initial create prompt against the `<first message>` placeholder
- **AND** a mismatch SHALL fail before the projection writes or activates the affected binding

### Requirement: Binding continuations remain answer-only and harness-native

The first-message create call SHALL NOT change continuation behavior. Every binding SHALL continue the captured worker only after its turn has ended (`sai/policies/subagent-coordinator.md` § Continue): Claude bindings through `SendMessage` after the worker's `completed` task notification; opencode bindings through `subagent(agent: ..., sessionID: ..., background: true)` with the agent used at creation and the captured `sessionID` on the opencode route, and through `claude-dispatch.js continue` on the Claude route after the earlier turn's dispatch shell completed. A report received through `ended: delivered` counts as an ended turn, valid or not, on every route, and a `busy` answer keeps its own rule. Each binding's § Continue SHALL carry the handle check beside its continuation call. Continuations SHALL forward only the selected answer or the coordinator's next message, opened by the `--report-dir` and `--report-file` envelope lines, followed by the warming switch of `sai/policies/cache-warming.md` for a natively created worker. The Claude binding template SHALL fetch `sai/policies/opencode-dispatch.md`: a worker whose route query answered `opencode` SHALL be created, continued, and disposed as that policy says, with the same messages, each continuation being a new `opencode run` turn on the captured `sessionID` instead of `SendMessage` and carrying no warming switch. The opencode binding template SHALL fetch `sai/policies/claude-dispatch.md`: a worker whose route query answered `claude` SHALL be created, continued, and disposed as that policy says, each continuation being a new `continue` turn on the captured `sessionID` that starts only after the dispatch shell of the earlier turn completed or the report of that turn was received through `ended: delivered`, and it SHALL carry no warming switch.

#### Scenario: Feedback continues the same worker

- **WHEN** a routed worker returns `needs_input`
- **THEN** the binding SHALL reuse its captured continuation reference and forward only the selected value
- **AND** the continuation SHALL not package the contract template, binding metadata, or artifacts as new worker input

#### Scenario: Continuation carries the warming line

- **WHEN** the coordinator continues a worker that is not opencode-routed or Claude-routed and whose resolved `subagent` timings are not `off`
- **THEN** the continuation forwards the answer followed only by the warming line

#### Scenario: opencode-routed worker continuation

- **WHEN** the Claude binding continues a worker whose route query answered `opencode`
- **THEN** it runs a new `opencode-dispatch.js continue --session <sessionID>` turn with the same message and no warming line, instead of `SendMessage`

#### Scenario: Claude-routed worker continuation

- **WHEN** the opencode binding continues a worker whose route query answered `claude`
- **THEN** it runs a new `claude-dispatch.js continue --session <sessionID>` turn with the same message only after the earlier turn's shell completed or the report of that turn was received through `ended: delivered`, and carries no warming line

#### Scenario: Claude continuation waits for the completed notification

- **WHEN** a Claude Code worker answers a continuation by repeating its previous handback and the `completed` notification of that turn has not arrived
- **THEN** the binding waits for that notification and sends the same `SendMessage` once more

#### Scenario: Claude continuation on the handback

- **WHEN** a Claude Code coordinator holds a worker's handback and the `completed` notification of that turn has not arrived
- **THEN** the binding sends the next `SendMessage` at once
