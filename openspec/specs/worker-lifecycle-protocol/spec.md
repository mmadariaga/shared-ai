# Worker Lifecycle Protocol Specification

## Purpose

Define the lifecycle every routed worker shares: terminal statuses, the progress report, the closed report payloads, changed-file aggregation, resumable sessions, replacement by hand-over, and where each part of the protocol is written down.

## Requirements

### Requirement: Canonical shared protocol ownership
The coordinator side of the agent-to-subagent protocol (report directory and expected file, watch, receive, invalid reports and hung workers, continuation, dispose, budget helpers) SHALL be defined once in `sai/policies/subagent-coordinator.md`, and the worker side (envelope, save and close, long commands, ping, shell hygiene, liveness, budget agents) once in `sai/policies/subagent-worker.md`. The report schema and role fields SHALL live in the `--help` of `sai/tools/worker-report-validator.js`, each tool's flags and outputs in its own `--help`, and cache warming in `sai/policies/cache-warming.md`. The harness bindings SHALL carry only the harness calls (create, continue, stop) and fetch the coordinator policy; phase contracts SHALL NOT restate any of these. The retired policies `worker-lifecycle.md`, `worker-report-receiver.md`, `worker-report-transport.md`, `worker-report-author.md`, and `worker-report-budget.md` SHALL NOT be referenced.

#### Scenario: Protocol mechanics are changed
- **WHEN** a maintainer changes how a coordinator watches, receives, continues, or disposes a worker
- **THEN** the change is made in `sai/policies/subagent-coordinator.md`, and the bindings and cards only point to it

#### Scenario: Worker-side mechanics are changed
- **WHEN** a maintainer changes how a worker saves its report or logs a long command
- **THEN** the change is made in `sai/policies/subagent-worker.md`

#### Scenario: Warming mechanics are changed
- **WHEN** a maintainer changes how an agent arms or wakes
- **THEN** the change is made in `sai/policies/cache-warming.md`

### Requirement: implementation-worker-terminal-statuses

Every routed worker SHALL retain exactly the four terminal statuses.

#### Scenario: four statuses present
- **WHEN** a worker saves a terminal report
- **THEN** the status field SHALL be exactly one of: `completed`, `needs_input`, `failed`, or `cancelled`
- **AND** no other status value SHALL be accepted

### Requirement: Structured worker result
Every routed worker SHALL save a structured report with exactly one lifecycle status, a concise summary, a complete changed-file list, and the role fields its command defines in the validator's `--help`. A `needs_input` report SHALL additionally include a user-facing question and a closed option set when the decision is closed-choice, and it keeps the worker alive: its answer reaches the same worker as a continuation. The worker-authored report SHALL NOT contain a continuation reference, a harness identifier, or the contents of durable artifacts. A `failed` report SHALL include a concise blocking summary. A `cancelled` report SHALL be a deliberate clean stop rather than an execution failure. The coordinator SHALL accumulate the ordered union of `changed_files` from every accepted report of the invocation and SHALL retain it across continuations and replacement workers, without reading git or artifacts to reconstruct it. `changed_files` SHALL include every authorized write since dispatch or the preceding report.

#### Scenario: Successful worker result
- **WHEN** a worker completes its work and verification
- **THEN** its report has status `completed`, a concise summary, and the files changed since the preceding report

#### Scenario: Worker requests a closed choice
- **WHEN** a phase decision requires a closed user choice
- **THEN** the worker's `needs_input` report carries the question, ordered option labels and values, and the changed-file list, and the coordinator holds the worker's handle as its own state

#### Scenario: Ordered union across continuation and replacement
- **WHEN** a continuation or a replacement worker reports changed files after earlier reports
- **THEN** the coordinator appends each new path and keeps the first occurrence of each path

#### Scenario: User declines a one-change selection
- **WHEN** the coordinator forwards an answer other than `yes` to the one-change selection question
- **THEN** the worker returns `cancelled` with a concise clean-stop summary and does not request the same selection again

### Requirement: Progress reports advance the step machine
A worker of a phase that declares a progress plan SHALL save a progress report (`event: progress`, `step_ids`, `changed_files`) into the expected file of a message when newly completed plan steps are available, and the run SHALL still close with exactly one terminal report. The kind SHALL be read from the report's content, never from its file name. After `receive` accepts a progress report the coordinator SHALL advance the machine with `sai-state emit --progress --report-dir <dir> --report-file <expected file>` (no hash) and SHALL send the next `Active step` pointer as the worker's next message; there is no fixed acknowledgement value. The progress extension SHALL NOT change the four terminal statuses.

#### Scenario: Progress precedes the terminal report
- **WHEN** a planned worker completes one or more steps before its terminal result
- **THEN** it saves a progress report for that message, the coordinator advances the machine and sends the next pointer, and the run later closes with one terminal report

#### Scenario: No plan or no new step
- **WHEN** a worker has no declared progress plan, or no newly completed step since its preceding report
- **THEN** it saves no progress report

### Requirement: Closed payloads carry no time field

Every terminal status and progress report SHALL carry no time field, including pre-resolution and no-plan results. The CLI tools stamp each response with a top-level `received_at` in `YYYY-MM-DDTHH:MM:SS±HH:MM` form, which the coordinator forwards verbatim. A worker payload that carries `received_at` or `validated_at` has it ignored like any unknown field, with no new rejection.

#### Scenario: A time field in a worker payload is ignored
- **WHEN** a worker payload carries a `received_at` or `validated_at` field
- **THEN** the validator ignores it as an unknown field and accepts or rejects the payload on its closed shape alone

### Requirement: Resumable worker sessions

The coordinator SHALL continue an existing worker through the handle its binding captured, keeping durable OpenSpec artifacts as the authoritative workflow state. A worker's `completed` status closes its current message but not its resumability: it ends when the run closes, the segment boundary is crossed, or a new worker replaces it, unless the command names a later last use. At those points, and at the worker's last use, the coordinator disposes the worker under `subagent-coordinator.md` § Dispose, whatever the warming setting; a worker paused on a pending `needs_input` question is not disposed until its answer arrives. A continuation SHALL be sent only after the worker's turn has ended, or after a report received through `ended: delivered` (the ping is the one exception).

#### Scenario: Resume available worker

- **WHEN** the binding holds a worker handle for the current invocation
- **THEN** the coordinator continues that worker instead of starting a duplicate

#### Scenario: Replaced worker is disposed

- **WHEN** the coordinator replaces a worker
- **THEN** it disposes the replaced worker before the replacement receives its first message, and the replaced worker is never resumed

### Requirement: Replacement by hand-over
When an invalid report or a dead worker leaves a worker unusable (`subagent-coordinator.md` § Invalid reports and hung workers), the coordinator SHALL create a new worker in a new report directory with a hand-over summary it writes from the run state and the durable artifacts, never from a retired worker's report files. The worker session identifier SHALL be kept only in conversation-scoped coordinator state or the run state of the current invocation, SHALL never be written into OpenSpec artifacts, and SHALL NOT be reused by a new command invocation or chat.

#### Scenario: Second invalid report replaces the worker
- **WHEN** a worker produces a second consecutive invalid report
- **THEN** the coordinator disposes it and creates a replacement with a hand-over in a new report directory

#### Scenario: Handles stay out of artifacts
- **WHEN** a run records its workers
- **THEN** the handles live in the run state, not in an OpenSpec artifact

### Requirement: user-facing-question-content-contract

Every `needs_input` question SHALL comply with the question-context policy (`@sai/policies/question-context.md`). Compliance is satisfied at the worker source; coordinators SHALL NOT rephrase, enrich, or restructure the forwarded question.

#### Scenario: needs_input question complies with the policy
- **WHEN** a worker authors a `needs_input` report
- **THEN** its `question` complies with the question-context policy, and the coordinator forwards it exactly as authored

### Requirement: Merge strategy revision uses the existing worker lifecycle

A merge strategy revision SHALL use the existing `needs_input` lifecycle status with an empty `options` list. The user's free-form context or correction SHALL continue the same worker and SHALL not introduce a new status, progress event, continuation field, or mutation channel.

#### Scenario: Revision continues the same worker
- **WHEN** the user answers `revise-strategy` and supplies a correction
- **THEN** the coordinator forwards the exact answer to the same worker and the worker returns a rebuilt strategy proposal without writing or staging

### Requirement: A worker SHALL run long commands through the logging wrapper

A worker SHALL run a command that can outlast a few minutes (a test suite, a build, a scan) through `node sai/tools/run-logged.js --dir <its report dir> --log <name>.log -- <command>`, which appends the output to a log in the worker's report directory and touches `<dir>/heartbeat` at start and every 10 minutes, so the coordinator's watch counts the running command as activity. The worker reads the log for the output. No card SHALL name a scratch folder or a writable-paths file for this purpose. The rule SHALL be the same on Claude Code and opencode.

#### Scenario: A worker runs the test suite
- **WHEN** a worker runs the test suite
- **THEN** it runs it through `run-logged.js` into its report directory and reads the log

#### Scenario: A silent long command stays alive
- **WHEN** the wrapped command prints nothing for more than 10 minutes
- **THEN** the wrapper's heartbeat keeps the worker's directory active
