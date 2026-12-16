# routed-backfill-command Specification

## Purpose

Define the routed coordinator/worker architecture for `/sai-backfill`: a minimal-lifecycle phase adapter whose coordinator owns lifecycle routing, ask presentation, sai-workflow schema validation, and every final artifact write into `openspec/changes/{name}/`, while the dispatched `sai-backfill-worker` owns the read-only technical flow — interview, delegated conflict scanning, and draft composition returned as payload content — never writing a file or mutating git, with end-to-end worker registration and the openspec prerequisite REQUIREMENT carried by the coordinator card.

## Requirements

### Requirement: Minimal lifecycle adapter

The backfill coordinator SHALL be a goal-driven card with Goal, Start, run, Obstacles, and Close sections, and SHALL NOT load `sai/orchestration/command-runner.md`, `sai/orchestration/worker-core.md`, `bounded-recovery.md`, `stop-options.md`, or `unattended-runtime-recovery.md`. It SHALL follow `sai/policies/subagent-coordinator.md`, loaded through its worker binding, for every backfill worker report of the ordinary route. Before the first dispatch it SHALL open, besides the transfer directory, a separate report directory with `subagent-reports.js open --harness <claude|opencode>` and keep it as invocation-scoped state; reports and drafts SHALL never share one directory, and an exit 2 of that call SHALL stop the run before any dispatch. It SHALL take the guard `snapshot` that opens the worker's window before it creates the worker, then create exactly one `sai-backfill-worker` through the backfill-worker binding with a creation message of the `--report-dir <report dir>` line, then the chat-language lines of `sai/policies/chat-language.md` § Workers when a chat language is resolved, then the `--transfer-dir <transfer dir>` line, followed by `arguments_value` byte-for-byte, with no ready-only prompt and no `event: ready`; it SHALL continue that worker with each exact answer value or validation report. The run SHALL declare no progress plan, no progress event, no acknowledgement literal, and no recovery ledger. Before reading any field of a worker response, the coordinator SHALL receive the returned reference with `subagent-reports.js receive --dir <report directory> --path <path> --sha256 <sha256> --kind terminal --command backfill`, which checks the duplicate, validates the report with `worker-report-validator.js`, and records the reference in the ledger in one call, and act only on the accepted payload; when `subagent-reports.js` cannot be resolved the run SHALL stop on that obstacle without reading the report. A worker without a valid report SHALL be a `worker` obstacle; the first invalid report SHALL go back to the same worker with the validator's errors, a second consecutive invalid report SHALL replace it, and each SHALL count as one `worker` attempt. A draft set that `validate-backfill-drafts.js validate` rejects (reference verification, schema validation, the delta-header preflight, or the OpenSpec CLI validation by rejection) SHALL be a `draft` obstacle. Both SHALL be handled under `sai/policies/obstacle-escalation.md` with the attempt count kept in the conversation. A validation result with reason `openspec-cli-unavailable` SHALL NOT be a `draft` obstacle: it SHALL be force majeure that escalates at once with an option to install or restore the CLI and re-run validation, requests no correction from the worker, and spends no `draft` attempt, even when the drafts are also invalid. The interview questions, the worker's stop texts, a transfer-directory blocker, a preflight tooling failure, a reported unavailable or denied transfer helper, and the completion handoff SHALL remain planned stops or planned asks. A replacement worker SHALL be created with a creation message that carries a hand-over written by the coordinator that carries the original `arguments_value` with the `--report-dir` and `--transfer-dir` lines, the interview answers already given, the confirmed change name, the latest references, and the symptom, never draft content. At close the coordinator SHALL close the transfer directory, and the report directory unless the run stopped on an unresolved obstacle, which keeps it.

#### Scenario: A backfill run carries no progress or recovery machinery

- **WHEN** the backfill coordinator card is read
- **THEN** it declares no progress plan, defines no progress event or acknowledgement literal, keeps no recovery ledger, and fetches none of the command runner, worker core, bounded-recovery, stop-options, or unattended-runtime-recovery contracts

#### Scenario: Envelope stays opaque end-to-end

- **WHEN** a `/sai-backfill` invocation forwards its request to the worker
- **THEN** the worker's creation message carries exactly the original single-string `arguments_value`, preceded only by the `--report-dir` line, the chat-language lines when a chat language is resolved, and the `--transfer-dir` line, in that order, and no parsed, cleaned, or persisted variant of it

#### Scenario: The guard window opens before the worker exists

- **WHEN** the backfill coordinator starts its ordinary route
- **THEN** it takes the guard `snapshot` before it creates the backfill worker, and the worker receives its task in the creation message

#### Scenario: A CLI rejection is a draft obstacle

- **WHEN** the OpenSpec CLI validation rejects the draft set
- **THEN** the coordinator counts a `draft` attempt and returns the diagnostic to the same worker for correction

#### Scenario: An unavailable CLI escalates at once

- **WHEN** the validation result carries reason `openspec-cli-unavailable`
- **THEN** the coordinator escalates at once as force majeure, requests no correction from the worker, and counts no `draft` attempt

#### Scenario: An invalid standalone report goes back to the same worker

- **WHEN** the backfill worker of a standalone run returns a report reference that does not validate with `--command backfill`
- **THEN** the coordinator reads no field of it, sends the validator's errors to the same worker for a corrected report that performs no work again, and counts one `worker` attempt

### Requirement: Worker owns the read-only technical flow and never mutates

The dispatched `sai-backfill-worker` SHALL perform the entire technical flow of `sai/commands/backfill/instructions.md` up to artifact composition: the STOP condition check, diff-source selection, read-only diff computation (`git diff`, `git diff --staged`, `git diff HEAD`, `git ls-files --others --exclude-standard` only) and its summary, optional intent capture, in-memory intent reconciliation and item classification, the fixed and adaptive interview, generated reconciliation questions, the scope-drift report, conflict detection through delegated `budget-explorer` subagents, change-name derivation and confirmation, and draft composition. The worker SHALL NEVER write any repository file — it writes each draft only as a transfer file through `subagent-reports.js put` outside the repository and returns `{path, sha256, destination}` references in the `draft_references` field of its terminal `completed` report together with the confirmed change name, never the draft content, and it saves that report in the report directory, kept apart from the transfer directory — and SHALL NEVER run a state-changing git command. The `@skills/budget-ro/SKILL.md` load lives in the worker card, the selected diff reaches the helper as a `diff.patch` file the worker writes into the helper's directory by redirecting its read-only git reads, and every delegation prompt and output contract (the diff-only prompt without usable intent, the enriched intent block otherwise; exactly `path`, `what_would_change` ≤30 words, `why` ≤20 words; ≤10 tool calls) is preserved verbatim.

#### Scenario: Drafts arrive as content, not files

- **WHEN** a backfill run reaches artifact generation
- **THEN** the worker returns, inside a validated report, references to transfer files for draft `.openspec.yaml`, `proposal.md`, and capability specs, and no repository file exists on disk from the worker session

#### Scenario: Conflict scanning stays delegated and capped

- **WHEN** the worker runs Phase 4 conflict detection
- **THEN** it dispatches `budget-explorer` subagents with the instruction's verbatim prompts and output contracts, and performs no direct bulk spec reading in its own session beyond the contract

#### Scenario: Stop texts survive the transport unchanged

- **WHEN** `$ARGUMENTS` is empty, or the user aborts at the conflict gate
- **THEN** the worker returns a terminal report whose summary is exactly `Change name required. Run: /sai-backfill <name>` or exactly `Backfill aborted. No files written.` respectively

### Requirement: Needs-input interview transport with byte-faithful forwarding

Every user-facing decision of the instruction SHALL be returned by the worker as a `needs_input` report saved in the report directory — one question at a time, in the instruction's order — validated by the coordinator with `--command backfill` before it reads any field, and presented by the coordinator by the report's shape with unchanged wording: a report with `options` (the three-option diff-source selection, the two-option intent-capture choice under the canonical prompt string, the conflict decision with options `proceed (Recommended)` / `abort`, the change-name confirmation with `yes` / `no`) through the native option-picker per `sai/policies/remember.md` § Closed-choice prompts, with the report's `summary` (diff summary, conflict report, proposed name) as the plain text before the picker; a report with an empty `options` array (the base-commit request, Question 1, Question 2, every generated reconciliation question, and the single clean intent follow-up) printed once as plain text, ending the turn, never routed through the picker. The coordinator SHALL keep only `{question, options, answer_value}` for a replacement hand-over and forward each answer value verbatim to the same worker. A free-text reply that maps to no option SHALL be re-asked without writing anything, except at the intent-capture choice, where the free text SHALL be forwarded as the statement of intent.

#### Scenario: A closed-choice answer travels untouched

- **WHEN** the user selects an option at the diff-source, intent-capture, conflict, or name-confirmation ask
- **THEN** the coordinator presents the exact question and ordered options of the validated report through the native option-picker and forwards the selected value verbatim through the binding continuation

#### Scenario: Free text at the intent-capture choice is the statement

- **WHEN** the user types free text that maps to neither option at the intent-capture choice
- **THEN** the coordinator forwards it verbatim to the same worker, which captures it as the candidate statement, and nothing is re-asked

#### Scenario: Open-ended questions render once as conversation text

- **WHEN** the worker returns an interview question with empty options
- **THEN** the coordinator renders that question string exactly once as ordinary conversation text, ends the turn, and forwards the user's full response verbatim

### Requirement: Worker-drafts and coordinator-validates-and-writes split

The ordinary backfill worker SHALL compose only temporary drafts. The coordinator SHALL verify all references and validate the complete set before any final write: canonical metadata with date-only created and optional validated backlog_origin, the applicable POST-HOC RECORD opening and required ordered proposal headings, and concrete sai-workflow delta requirements with SHALL/MUST and WHEN/THEN scenarios. Only metadata, proposal, and capability specs SHALL be allowed; design.md, tasks.md, and implementation.md SHALL remain prohibited. The coordinator SHALL run `validate-backfill-drafts.js validate`, which performs the mandatory header and preservation preflight followed by shared receiver-side OpenSpec CLI validation of the complete latest set in a private temporary project. It SHALL write only through `validate-backfill-drafts.js write`, which rechecks the accepted fingerprint against drafts, references, current main specs, configuration, and schemas and verifies every reference again before its first write. Any failed or incomplete check SHALL write nothing and return diagnostics to the same worker; corrected drafts SHALL repeat all checks. Only fully valid and fresh drafts SHALL be written byte-for-byte by the coordinator.

#### Scenario: Invalid drafts write nothing
- **WHEN** schema, reference, preservation, CLI validation, or freshness checking fails or is incomplete
- **THEN** the coordinator writes no repository file and returns diagnostics for correction and complete repeated validation

#### Scenario: Validated drafts are written coordinator-side
- **WHEN** the complete draft set validates and accepted-input freshness and references pass immediately before writing
- **THEN** the coordinator's `write` copies only metadata, proposal, and capability specs byte-for-byte and prints each written destination

### Requirement: Openspec prerequisite REQUIRED carried by the coordinator card

`sai-backfill` SHALL operate on an openspec project, but the backfill coordinator card SHALL NOT fetch a prerequisite policy or run any prerequisite check; no command runs one. A missing OpenSpec SHALL surface as an ordinary error at first use, escalated per `sai/policies/obstacle-escalation.md`. The coordinator SHALL read OpenSpec artifacts at their direct paths per `sai/policies/remember.md` § Cost discipline.

#### Scenario: Backfill halts outside openspec projects
- **WHEN** `sai-backfill` runs in a project where the openspec CLI, directory, or schema is missing
- **THEN** the coordinator runs no prerequisite check and dispatches the worker; schema validation of the drafts remains coordinator-owned

### Requirement: End-to-end worker registration

The `sai-backfill-worker` identity SHALL be registered across the full projection chain: `bin/worker-matrix.js` carries the `backfill` phase entry and its worker-identity regex admits `sai-backfill-worker`; `sai/install-manifest.json` (and its generator) declare the claude and opencode managed-agent projections for the worker; the installed-worker roster and binding validators in `bin/install-flow.js` accept the resulting roster; and `sai/commands/backfill/coordinator.md` carries exactly the binding fetch ``Fetch `@sai/orchestration/workers/bindings/backfill-worker.md` and use it.``

#### Scenario: Install validates the worker roster

- **WHEN** install-time roster and binding validation runs after the change
- **THEN** the derived roster contains `sai-backfill-worker` among the matrix workers and both harness projections for it are present exactly once

### Requirement: Terminal completion literal and Ready-to-Archive handoff

On a run closed by validated artifacts written into `openspec/changes/{name}/`, terminal navigation SHALL print the worker-authored summary verbatim, then print exactly `Backfill complete in openspec/changes/{name}/.` with the confirmed name substituted — today's established MANDATORY STOP text, preserved — then print the `## Ready to Archive` block (change name plus "**Open a new chat** and run `/sai-archive {name}` (--fast-track).") with the confirmed name substituted, as the LAST output of the command: no tool call, no follow-up command, and no further prose follows it, and the coordinator never invokes or prefetches anything from the archive flow. Every other closure prints the worker-authored summary verbatim and stops without the completion literal, without the block, and without any file write.

#### Scenario: Completed run ends with the block last

- **WHEN** validated artifacts have been written into `openspec/changes/{name}/`
- **THEN** the output closes with the exact `Backfill complete in openspec/changes/{name}/.` line followed by the `## Ready to Archive` block, and nothing is printed after the block

#### Scenario: Non-completing closures carry neither literal nor block

- **WHEN** a run stops at the STOP condition, an abort answer, or a validation failure loop
- **THEN** the worker-authored summary is printed verbatim with no completion literal and no Ready-to-Archive block, and no file was written

### Requirement: Fixed content assignment across the two cards

The split of today's technical content SHALL be fixed and single-sourced: `sai/commands/backfill/instructions.md` belongs to the WORKER as read-only inspection, interviewing, reconciliation, delegation, and draft-composition procedure plus every user-facing ask, whose asks travel as `needs_input` reports and whose drafts travel as transfer-file references; remember is fetched by the COORDINATOR, the `budget-ro` skill load and every `budget-explorer` dispatch belong to the WORKER session, and schema validation plus every final file write belong HERE, in this coordinator. Neither card SHALL perform the other's half.

#### Scenario: Each technical duty lives in exactly one card

- **WHEN** the backfill card set is audited after the change
- **THEN** every check, question, and draft traces to the worker's instruction load and schema validation plus every final write traces to the coordinator card

### Requirement: Backfill guard windows are draft-write-only

The backfill coordinator SHALL run the guard's `snapshot` step at each window opening and its `verify` step immediately before each boundary the no-commit-guard policy lists (human turn, coordinator git mutation, run close), holding the returned SHA as invocation-scoped `guard_base`, and SHALL act on a progress event or notice with no guard call. Both the ordinary route and the Direct Build (unattended) execute continuation are draft-write-only guard windows — the backfill worker never commits, so no backfill window carries `allow_commit` — and the coordinator's own schema validation and final writes always run between windows and never inside one.

#### Scenario: a backfill window never authorizes HEAD movement

- **WHEN** a backfill window spanning a dispatch or execute continuation closes with a verify
- **THEN** the window carries no `allow_commit`, any HEAD movement during it resolves as a violation to remediate, and the coordinator's final validated writes run only between windows

### Requirement: Backfill checks scenario preservation at author and receiver boundaries

Claude Code and opencode SHALL apply shared mandatory scenario preservation to standalone backfill and Direct Build. The worker SHALL check its complete temporary draft specs against current main specs before returning completed references, including corrections. The receiver SHALL independently verify references and repeat checking before mandatory complete-set OpenSpec CLI validation. No approval, block, diff, worker declaration, or fast-track flag SHALL authorize scenario removal or renaming inside MODIFIED. A deliberate replacement SHALL use an explicitly selected distinct, non-colliding requirement name; the worker SHALL never invent one. Published specs SHALL remain read-only inputs, and failed or incomplete checks SHALL authorize no repository writes.

#### Scenario: Author detects accidental scenario loss
- **WHEN** a temporary MODIFIED draft omits an original scenario
- **THEN** the author corrects it before returning completed references

#### Scenario: Receiver independently checks the complete set
- **WHEN** the coordinator receives a completed or corrected set
- **THEN** it independently verifies references, checks preservation, and performs complete-set CLI validation before writes

#### Scenario: A worker cannot authorize its own exception
- **WHEN** a worker proposes scenario removal or renaming through an exception
- **THEN** the receiver rejects the unsupported exception and requires preservation or an explicitly selected distinct replacement name

#### Scenario: Fast-track preserves independent approval
- **WHEN** fast-track is active and an exception is proposed
- **THEN** mandatory preservation still rejects the missing scenario without any approval bypass

#### Scenario: Correction repeats the checks
- **WHEN** draft content changes after feedback
- **THEN** author and receiver checks and complete-set CLI validation repeat on the latest references

### Requirement: Direct card set and wrapper fetch

`sai-backfill` SHALL run on the goal-driven shape. Its card set SHALL be `sai/commands/backfill/coordinator.md` and `sai/commands/backfill/worker.md` with its instruction file, with no `invocation.md`, no `body.md`, and no `command-bootstrap.md`. Both `/sai-backfill` wrappers (`commands/claude/sai-backfill.md` and `commands/opencode/sai-backfill.md`) SHALL fetch the harness fetch skill and fetch `sai/commands/backfill/coordinator.md` directly, forwarding the InvocationEnvelope with `command_name: backfill`; they SHALL carry no clean-start line, fetch no boot adapter and no command bootstrap, and the opencode wrapper SHALL declare `subtask: false`. Neither harness boot adapter SHALL list `backfill` among its routed or utility names. The coordinator SHALL fetch the `backfill-worker.md` binding itself. The retired `sai/commands/backfill/command-bootstrap.md` destination SHALL be recorded as a retired install-manifest entry so that an upgrade install removes it from the installed roots of both harnesses.

#### Scenario: The wrappers reach the coordinator card directly

- **WHEN** either harness's `sai-backfill.md` wrapper is read
- **THEN** it fetches the harness fetch skill and `sai/commands/backfill/coordinator.md`, names no boot adapter or `command-bootstrap.md`, and neither boot adapter lists `backfill` as a routed or utility name

#### Scenario: The retired bootstrap leaves installed roots

- **WHEN** an upgrade install runs after the change on either harness
- **THEN** the install manifest lists `commands/backfill/command-bootstrap.md` as a retired destination for both harnesses and the file no longer exists in `sai/commands/backfill/`

### Requirement: Standalone backfill keeps its interview

A standalone `/sai-backfill` run SHALL keep its interview as user questions that the coordinator presents. An unattended envelope (a detected crystallized block, a parsed diff-source token, and `--fast-track`), as Direct Build sends it, SHALL return zero `needs_input` results, and the coordinator SHALL route directly from the dispatch to validation and execution, presenting worker-authored payload content unaltered as ordinary conversation text. With `--fast-track`, a standalone run SHALL skip exactly the generated reconciliation questions, the spec-conflict decision, and the change-name confirmation, and SHALL ask every other question it asks without the flag.

#### Scenario: A standalone run asks its interview

- **WHEN** `/sai-backfill {name} --staged` runs without a crystallized block
- **THEN** the coordinator presents the worker's interview questions to the user and forwards each answer verbatim to the same worker

#### Scenario: Direct Build stays unattended

- **WHEN** Direct Build dispatches backfill with a crystallized block, `--staged`, and `--fast-track`
- **THEN** the worker returns no `needs_input` result and the coordinator presents the worker-authored payload content without asking

### Requirement: The backfill worker contract defines its own lifecycle shapes

`sai/commands/backfill/worker.md` SHALL NOT load `sai/orchestration/worker-core.md`; it SHALL load `sai/policies/public-chat.md`, follow `sai/policies/subagent-worker.md`, which the agent file of every routed worker loads, keep only its `--command backfill` contract and its backfill-specific report fields, and route by the first line of the message to the one file of that route: `instructions.md` for the ordinary and prepare routes, `steps/delta-header-fix.md` for `--fix-delta-headers`, and `steps/direct-build-execute.md` for `--direct-build-execute` and the correction that may follow it. The worker SHALL return no `event: ready`: the message that creates it carries its task, and that message SHALL open with the outermost lines `--report-dir <path>` and `--report-file <name>`; an ordinary or Direct Build dispatch SHALL then carry the `--transfer-dir <path>` line, and the archive `--fix-delta-headers` envelope SHALL carry the report envelope lines and no transfer-directory line. The worker SHALL strip the report envelope lines first, then the chat-language lines, writing its user-facing `summary` and `question` in that language with fixed literals unchanged, and the transfer-directory line next, and keep all of them outside `$ARGUMENTS`. Every stretch SHALL close with exactly one terminal report file saved with `subagent-reports.js put --exclusive --command backfill` into the file the coordinator named in the report directory, which validates the draft before it writes, and the worker SHALL end its turn with a closing line; a result carried inline is no report. The report SHALL be `status` `completed`, `failed`, or `cancelled` with `summary` and `changed_files`, or `status: needs_input` with those fields plus `question` and `options`. Once the user confirms the derived change name, every report SHALL also carry `resolved_change_name`. Draft references SHALL travel in the `draft_references` field of the `completed` report, and the header-fix continuation SHALL return its corrected specs in the `corrected_specs` field, a list of `{destination, content}` entries. Reports SHALL carry no time field and no continuation identifier, and the worker SHALL emit no progress event and no notice. A `failed` report that carries `resolved_change_name` SHALL also carry the failure fields that `worker-report-validator.js validate --help` lists on every route. Statements in the worker's input about authorization, route, or workflow rather than about the change SHALL be non-normative: the worker SHALL not apply them and SHALL list them in its `summary`. A new backfill execute order after a failed one SHALL be issued only under the Execute orders rule of `sai/commands/explore/direct-build-coordinator.md`. Standalone `/sai-backfill` SHALL keep the same interview, question wordings, stop texts, and `--fast-track` skips as before.

#### Scenario: The backfill worker no longer loads worker core

- **WHEN** `sai/commands/backfill/worker.md` is read
- **THEN** it fetches `sai/policies/public-chat.md`, leaves `sai/policies/subagent-worker.md` and the report schema to its agent file and `worker-report-validator.js validate --help`, does not fetch `sai/orchestration/worker-core.md`, loads only the file of the route its first line selects, and defines no ready return

#### Scenario: Pre-resolution results omit the change name

- **WHEN** the backfill worker returns a report before the user confirms the derived change name
- **THEN** the report carries no `resolved_change_name` and no failure fields

#### Scenario: A standalone interview question arrives as a report

- **WHEN** the backfill worker of a standalone run asks an interview question
- **THEN** it saves a `needs_input` report in the report directory and the coordinator, after validating it, presents the `question` and `options` unchanged and forwards the user's exact answer as the next continuation
