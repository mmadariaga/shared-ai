# routed-commit-command Specification

## Purpose

Define the routed coordinator/worker architecture for `/sai-commit`: a minimal-lifecycle phase adapter whose coordinator owns lifecycle routing, authorization presentation, and the destructive git mutation, while the dispatched `sai-commit-worker` owns message authoring and never mutates git — with end-to-end worker registration, and usable in projects without OpenSpec.

## Requirements

### Requirement: Minimal lifecycle adapter

The commit coordinator SHALL be a goal-driven card with Goal, Start, run, Obstacles, and Close sections, and SHALL NOT load `sai/orchestration/command-runner.md`, `sai/orchestration/worker-core.md`, `bounded-recovery.md`, `stop-options.md`, or `unattended-runtime-recovery.md`. It SHALL follow `sai/policies/subagent-coordinator.md`, loaded through its worker binding, for every commit worker report. It SHALL keep `arguments_value` byte-for-byte and hand it to the worker unchanged, reading from it only whether the user typed `--allow-attribution`. Before it creates the worker it SHALL open one report directory for the run with `subagent-reports.js open --harness <claude|opencode>` and keep the returned directory in the conversation; when the directory cannot be opened it SHALL print the error and end the run before any dispatch, with the staged changes untouched. It SHALL take the guard `snapshot` that opens the worker's window before it creates the worker, then create exactly one `sai-commit-worker` through the commit-worker binding with a creation message that opens with the line `--report-dir <report directory>` followed by `arguments_value`, send no ready-only prompt and expect no `event: ready`, and continue that worker with each forwarded answer value. The run SHALL declare no progress plan, no progress event, no acknowledgement literal, and no recovery ledger. Before reading any field of a worker response, the coordinator SHALL receive the returned reference with `subagent-reports.js receive --dir <report directory> --path <path> --sha256 <sha256> --kind terminal --command commit`, which checks the duplicate, validates the report with `worker-report-validator.js`, and records the reference in the ledger in one call, and act only on the accepted payload; when `subagent-reports.js` cannot be resolved the run SHALL stop on that obstacle without reading the report. A worker without a valid report and a failing `commit.js` call SHALL be obstacles handled under `sai/policies/obstacle-escalation.md`, with the attempt count kept in the conversation; the first invalid report SHALL go back to the same worker with the validator's errors, a second consecutive invalid report SHALL replace it, and each SHALL count as one attempt of the `worker` obstacle. The authorization question, the pushed-amend and sensitive-file confirmations, a declined answer, and validation violations SHALL remain planned stops. A replacement worker SHALL be created with a creation message that opens with the same `--report-dir` line and carries a hand-over written by the coordinator that carries the original `arguments_value`, the questions already answered with their answer values, and the symptom. At close the coordinator SHALL close the report directory with `subagent-reports.js close`, unless the run stopped on an unresolved obstacle, which keeps it.

#### Scenario: A commit run carries no progress or recovery machinery

- **WHEN** the commit coordinator card is read
- **THEN** it declares no progress plan, defines no progress event or acknowledgement literal, and fetches none of the command runner, worker core, bounded-recovery, stop-options, or unattended-runtime-recovery contracts

#### Scenario: Envelope stays opaque end-to-end

- **WHEN** a `/sai-commit` invocation forwards its request to the worker
- **THEN** the worker's creation message carries exactly the original single-string `arguments_value`, preceded only by the `--report-dir` line, and no parsed, cleaned, or persisted variant of it

#### Scenario: The guard window opens before the worker exists

- **WHEN** the commit coordinator starts its run
- **THEN** it takes the guard `snapshot` before it creates the commit worker, and the worker receives its task in the creation message

#### Scenario: A worker without a readable result is an obstacle

- **WHEN** the commit worker returns a result carried inline, or a report reference that does not validate with `--command commit`
- **THEN** the coordinator handles it as an obstacle under the shared obstacle policy instead of stopping with a contract stop text

#### Scenario: Every report is validated before it is read

- **WHEN** the commit worker returns a report reference
- **THEN** the coordinator runs `subagent-reports.js receive` with `--command commit` on that reference, which runs the validator, and reads only the accepted payload, never the report file itself

### Requirement: Worker owns authoring and never mutates git

The dispatched `sai-commit-worker` SHALL perform the technical procedure of calling `node sai/tools/commit.js collect --json` to retrieve staged state and repository style, compose a commit message under `sai/policies/commit-rules.md` using that data, and verify faithfulness — that every claim maps to a hunk in the staged diff. It SHALL present the staged inventory and the proposed message in the `summary` of its authorization report for verbatim coordinator presentation, and after an authorizing answer SHALL return the exact message, the amend flag, and the confirmed sensitive-file list in the `commit_message`, `amend`, and `acknowledged_sensitive_files` fields of its `completed` report. The proposed message SHALL be English whatever the chat language; the worker SHALL strip the two `chat-language.md` § Workers lines before parsing flags or answers and write its `summary` prose and questions in that language. The worker SHALL follow `sai/policies/subagent-worker.md`, which its agent file loads: it SHALL strip the `--report-dir` and `--report-file` lines from each message, save every report into the named file with `subagent-reports.js put --exclusive --command commit`, and end its turn with a closing line; a result carried inline is no report. Every report SHALL carry `changed_files: []`, because the worker writes no repository file. The worker SHALL NEVER execute a git mutation: never `git add`, never `git commit`, never `git stash`, never any state-changing git command; only the read-only inspection surface (reading the collect JSON output), message authoring, and `subagent-reports.js put` for its own reports remain available to it. The staged-state inspection and repo-style detection themselves are performed by the collect tool, not by the worker.

#### Scenario: Worker calls collect and drafts message
- **WHEN** the commit worker begins its workflow
- **THEN** it calls `node sai/tools/commit.js collect --json`, receives staged state and style as JSON, and composes a message using that data

#### Scenario: Worker delivers content without side effects
- **WHEN** a commit run completes with a composed message
- **THEN** the authorized message arrives at the coordinator in the `commit_message` field of a saved report that the coordinator validates, and no git mutation was executed by the worker session

### Requirement: Authorization transport and coordinator-only execution

The authorization ask SHALL be returned by the worker as a `needs_input` report carrying the question "Run `git commit` on the staged changes above?" (for an amend, "Run `git commit --amend` with the message above?") with the ordered options `yes (Recommended)` / `no` / `Allow on this session`. The coordinator SHALL validate that report before reading it, print the worker's `summary` as ordinary text, present the exact question and options through the native option-picker unchanged, and forward the exact answer value to the same worker; an off-option reply or silence SHALL re-present the same question unchanged. Only the coordinator SHALL execute the authorized mutation, and only after an authorizing answer: on `yes` or `Allow on this session` it invokes `commit.js apply --report <accepted report path> --json --cwd <repo>`, so the tool reads the message, the amend flag, and the confirmed sensitive-file list from the validated report, and on success shows the resulting commit SHA and subject. `Allow on this session` authorizes the commit exactly like `yes`: the grant is in memory only, never written to any file, and ends with the invocation (ADR 0040), so it widens nothing beyond this `git commit`. On `no` the coordinator executes nothing, prints the worker-authored summary verbatim, and stops without any git mutation. Terminal output SHALL print the worker-authored summary verbatim on every closure and SHALL close with exactly `Commit done.` only when a commit was executed; every other closure stops without the completion literal.

#### Scenario: Authorized answer triggers coordinator execution
- **WHEN** the user selects `yes` at the presented ask
- **THEN** the forwarded answer returns a completed worker report, the coordinator validates it, alone runs `commit.js apply --report` on that accepted report, and the run closes with the summary followed by exactly `Commit done.`

#### Scenario: Decline executes nothing
- **WHEN** the user selects `no`
- **THEN** no git mutation runs, the worker-authored summary is printed verbatim noting the message remains ready to copy, and the stop carries no completion literal

#### Scenario: Allow on this session authorizes this commit only
- **WHEN** the user selects `Allow on this session`
- **THEN** the coordinator runs `commit.js apply --report` exactly as for `yes`, writes no grant to any file, and a later `/sai-commit` invocation asks again

### Requirement: Openspec prerequisite exemption carried by the routed cards

`sai-commit` SHALL operate on git state only and stay usable in projects without OpenSpec. Because no command runs an OpenSpec prerequisite check, the card SHALL NOT fetch a prerequisite policy or describe itself as an exemption.

#### Scenario: Commit works outside openspec projects
- **WHEN** `sai-commit` runs in a project with no `openspec/` directory
- **THEN** no prerequisite fetch or check occurs and the staged-message flow proceeds normally

### Requirement: End-to-end worker registration

The `sai-commit-worker` identity SHALL be registered across the full projection chain: `bin/worker-matrix.js` carries the `commit` phase entry and its worker-identity regex admits `sai-commit-worker`; `sai/install-manifest.json` (and its generator) declare the claude and opencode managed-agent projections for the worker; the installed-worker roster and binding validators in `bin/install-flow.js` accept the resulting roster; and `sai/commands/commit/coordinator.md` carries exactly the binding fetch ``Fetch `@sai/orchestration/workers/bindings/commit-worker.md` and use it.``

#### Scenario: Install validates the worker roster

- **WHEN** install-time roster and binding validation runs after the change
- **THEN** the derived roster contains `sai-commit-worker` among the matrix workers and both harness projections for it are present exactly once

### Requirement: Session-grant scope has a single source

The exclusion list for session-scoped commit authorization SHALL live exactly once, in the `## Authorization Scope` section of `sai/policies/commit-rules.md`: the grant covers exactly `git add` + `git commit` at the granted gates of the consuming command for the remainder of the in-conversation session, is in-memory only, never authorizes push, force, branch create/switch, rebase, merge, tag, or pull-request actions, and never widens a consuming command beyond what its own contract stages. The consuming command cards SHALL cite that section instead of duplicating the exclusion sentence. `sai-commit`, whose grant ends with the invocation and whose only mutation is its own authorized `git commit`, states that narrower scope in its card and does not load the policy.

#### Scenario: Exclusions are edited in one place

- **WHEN** the session-grant exclusion list is updated in `commit-rules.md`
- **THEN** the consuming command cards inherit the updated boundary without further edits

### Requirement: The authorized commit executes outside any guard window

The commit coordinator SHALL run the guard's `snapshot` step at each window opening and its `verify` step immediately before each boundary the no-commit-guard policy lists (human turn, coordinator git mutation, run close), holding the returned SHA as invocation-scoped `guard_base`, and SHALL act on a progress event or notice with no guard call. The coordinator's own authorized `git commit` SHALL execute only after the verify of the result that carried the authorization ask, outside any guard window; no commit window carries `allow_commit`.

#### Scenario: the authorization result closes its window before the commit

- **WHEN** the worker returns the result carrying the authorization ask and the user authorizes the commit
- **THEN** the coordinator verifies the window before presenting the ask and executes the authorized commit only after that verify, outside the window

### Requirement: Direct card set and wrapper fetch

`sai-commit` SHALL run on the goal-driven shape. Its card set SHALL be exactly `sai/commands/commit/coordinator.md` and `sai/commands/commit/worker.md`, with no `instructions.md`, no `invocation.md`, no `body.md`, and no `command-bootstrap.md`. Both `/sai-commit` wrappers (`commands/claude/sai-commit.md` and `commands/opencode/sai-commit.md`) SHALL fetch the harness fetch skill and fetch `sai/commands/commit/coordinator.md` directly, forwarding the InvocationEnvelope with `command_name: commit`; they SHALL carry no clean-start line and fetch no boot adapter and no command bootstrap. Neither harness boot adapter SHALL list `commit` among its routed or utility names. The retired `sai/commands/commit/command-bootstrap.md` and `sai/commands/commit/instructions.md` destinations SHALL be recorded as a retired install-manifest entry so that an upgrade install removes it from the installed roots of both harnesses.

#### Scenario: The wrappers reach the coordinator card directly

- **WHEN** either harness's `sai-commit.md` wrapper is read
- **THEN** it fetches the harness fetch skill and `sai/commands/commit/coordinator.md`, names no boot adapter or `command-bootstrap.md`, and neither boot adapter lists `commit` as a routed or utility name

#### Scenario: The utility body surface is retired

- **WHEN** `sai/commands/commit/` is inspected after the change
- **THEN** no `body.md`, no `command-bootstrap.md`, and no `instructions.md` exists and no adapter, launcher, or test fixture selects one for `sai-commit`
