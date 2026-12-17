# routed-archive-command Specification

## Purpose

Define the routed coordinator/worker architecture for `/sai-archive`: a minimal-lifecycle phase adapter whose coordinator owns lifecycle routing, gate presentation, and every mutating execution (the delta-spec sync writes, the archive directory move, and the post-archive commit gate), while the dispatched `sai-archive-worker` owns the read-only technical pre-flight and never mutates anything — with end-to-end worker registration and the openspec prerequisite REQUIREMENT carried by the coordinator card.

## Requirements

### Requirement: Minimal lifecycle adapter with fast-track session state

The archive coordinator SHALL be a goal-driven card with Goal, Start, run, Obstacles, and Close sections, and SHALL NOT load `sai/orchestration/command-runner.md`, `sai/orchestration/worker-core.md`, `bounded-recovery.md`, `stop-options.md`, or `unattended-runtime-recovery.md`. It SHALL follow `sai/policies/subagent-coordinator.md`, loaded through its worker binding, for every archive worker report of the ordinary route. It SHALL parse `--fast-track` from `arguments_value` before change resolution through `archive-plan.js args`, print `> FAST-TRACK MODE ACTIVE` exactly once when the token is present, retain `fast_track_active` as invocation-scoped coordinator session state, and never send it to the worker. On the ordinary route, after change resolution and before the first dispatch, it SHALL open one report directory with `subagent-reports.js open --harness <claude|opencode>` and keep the returned directory in the conversation; when the directory cannot be opened it SHALL print the error and end the run before any dispatch, with nothing written. The Direct Build (unattended) composition SHALL keep opening and sending its own report directory. It SHALL create exactly one `sai-archive-worker` through the archive-worker binding with a creation message that opens with the line `--report-dir <report directory>` and carries the resolved change name, with `fast_track_active` kept out of it, with no ready-only prompt and no `event: ready`. The run SHALL declare no progress plan, no progress event, no acknowledgement literal, and no recovery ledger. Before reading any field of a worker response, the coordinator SHALL receive the returned reference with `subagent-reports.js receive --dir <report directory> --path <path> --sha256 <sha256> --kind terminal --command archive`, which checks the duplicate, validates the report with `worker-report-validator.js`, and records the reference in the ledger in one call, and act only on the accepted payload; when `subagent-reports.js` cannot be resolved the run SHALL stop on that obstacle without reading the report. A worker without a valid report SHALL be a `worker` obstacle handled under `sai/policies/obstacle-escalation.md`, with the attempt count kept in the conversation; the first invalid report SHALL go back to the same worker with the validator's errors, a second consecutive invalid report SHALL replace it, and each SHALL count as one attempt. The CORE stop, a retirement refusal, the post-archive gates, every CLI archive stop, and the change-picker stops SHALL remain planned stops. A replacement worker SHALL be created with a creation message that opens with the same `--report-dir` line and carries a hand-over written by the coordinator that carries the resolved change name, `fast_track_active`, the Direct Build mode with its validated closed execution order and execution state when there is one, the questions already answered with their answer values, and the symptom. At an ordinary-route close the coordinator SHALL close the report directory with `subagent-reports.js close`, unless the run stopped on an unresolved obstacle, which keeps it.

#### Scenario: An archive run carries no progress or recovery machinery

- **WHEN** the archive coordinator card is read
- **THEN** it declares no progress plan, progress event, acknowledgement literal, or recovery ledger, and fetches none of the command runner, worker core, bounded-recovery, stop-options, or unattended-runtime-recovery contracts

#### Scenario: Fast-track survives only as session state

- **WHEN** `/sai-archive {name} --fast-track` sends its task to the worker
- **THEN** the worker's creation message carries the `--report-dir` line and the cleaned change name, `fast_track_active` stays coordinator session state and never reaches the worker, and the banner is printed exactly once

#### Scenario: Replacement reconstructs without replay

- **WHEN** a replacement worker starts after an executed order
- **THEN** it SHALL be created with a creation message carrying only the coordinator-written hand-over and the same report directory, and never replay an executed order

#### Scenario: A standalone archive report is validated before it is read

- **WHEN** the archive worker of a standalone `/sai-archive` run returns a report reference
- **THEN** the coordinator validates it with `--command archive` and acts only on the accepted payload, treating an inline result or an invalid report as a `worker` obstacle

### Requirement: Needs-input gate transport and coordinator-only execution

The ordinary coordinator SHALL run exactly `openspec archive <name> --yes --json` as the sole synchronization-and-move primitive, parse its JSON result, and stop on failure or invalid JSON without manual fallback, staging, or commit. The Direct Build execute continuation SHALL run the same CLI primitive before exact-path staging and the authorized local commit. Terminal navigation SHALL print the worker-authored summary verbatim and SHALL close with exactly `Archive done.` only when the archive move executed.

#### Scenario: A gate answer travels through the coordinator untouched

- **WHEN** the user selects an option at a gate the archive coordinator presents
- **THEN** the coordinator forwards the selected value verbatim and executes no mutation until the gate authorizes archiving

#### Scenario: The CLI result authorizes synchronization and movement

- **WHEN** the gates authorize archiving and `openspec archive <name> --yes --json` returns valid success JSON
- **THEN** the CLI result is treated as the authoritative synchronization-and-move outcome and no manual sync or move procedure runs

#### Scenario: Sync mismatch stops the run before the move

- **WHEN** the post-sync verification reports that some capability still differs from its main spec
- **THEN** the worker-authored mismatch summary is presented verbatim and the archive stops without moving the change directory

### Requirement: Openspec prerequisite REQUIRED carried by the coordinator card

`sai-archive` SHALL operate on an openspec project, but the archive coordinator card SHALL NOT fetch a prerequisite policy or run any prerequisite check; no command runs one. The coordinator SHALL read OpenSpec artifacts at their direct paths per `sai/policies/remember.md` § Cost discipline.

#### Scenario: Archive halts outside openspec projects
- **WHEN** `sai-archive` runs in a project where the openspec CLI, directory, or schema is missing
- **THEN** the coordinator runs no prerequisite check and the failure surfaces from the OpenSpec CLI itself rather than from a coordinator-owned halt message

### Requirement: End-to-end worker registration

The `sai-archive-worker` identity SHALL be registered across the full projection chain: `bin/worker-matrix.js` carries the `archive` phase entry and its worker-identity regex admits `sai-archive-worker`; `sai/install-manifest.json` (and its generator) declare the claude and opencode managed-agent projections for the worker; the installed-worker roster and binding validators in `bin/install-flow.js` accept the resulting roster; and `sai/commands/archive/coordinator.md` carries exactly the binding fetch ``Fetch `@sai/orchestration/workers/bindings/archive-worker.md` and use it.``

#### Scenario: Install validates the worker roster

- **WHEN** install-time roster and binding validation runs after the change
- **THEN** the derived roster contains `sai-archive-worker` among the matrix workers and both harness projections for it are present exactly once

### Requirement: Fixed content assignment across the two cards

The technical split SHALL remain single-sourced: `sai/tools/archive-plan.js` is the single source of the read-only pre-flight computation (verification, completeness scanning, delta comparison, retirement detection, and collision checking), run by the coordinator, and its `plan --help` is the reading contract of its plan and the list of its refusal reasons. The retirement declaration is single-sourced in the same tool: `plan` detects it and checks its preconditions, and `declare` writes it, called by whoever runs the CLI archive. The coordinator owns the plan run, the retirement declaration write, the CLI archive invocation, and the post-archive commit gate on the ordinary route; no OpenSpec skill is loaded. The archive worker SHALL only author the commit message or, on the Direct Build route, run the validated closed execution order built from the coordinator's plan, consisting of the retirement declaration when the plan names it, the CLI archive invocation, exact-path staging, and the local commit.

#### Scenario: Each technical duty lives in exactly one card

- **WHEN** the archive card set is audited after the change
- **THEN** preflight checks trace to the plan tool run by the coordinator, commit-message authoring traces to the worker, and CLI archive execution and git operations trace to the coordinator or the validated Direct Build continuation

### Requirement: Archive guard windows and the single allow_commit carrier

The archive coordinator SHALL run the guard's `snapshot` step at each window opening and its `verify` step immediately before each boundary the no-commit-guard policy lists (human turn, coordinator git mutation, run close), holding the returned SHA as invocation-scoped `guard_base`, and SHALL act on a progress event or notice with no guard call. The coordinator's own CLI archive, staging, and post-archive commit operations SHALL always run between windows and never inside one. The system's one `allow_commit` carrier is the Direct Build (unattended) execute continuation: it SHALL always open its own window per the policy's `allow_commit` isolation, and that window's verify runs with `--allow-commit`, because its validated closed execution order contains the one pre-authorized local commit.

#### Scenario: the pre-authorized execute continuation is verified with the lax flag

- **WHEN** the archive worker's Direct Build execute continuation completes its validated closed order including the one local commit
- **THEN** the coordinator runs that isolated window's verify with `--allow-commit`, which resolves verdict `allowed`, and every other archive window runs without the flag

### Requirement: Direct Build backfill-artifact correction routing

The Direct Build execute continuation SHALL stop staging and commit on any CLI failure. A failed or cancelled execute result on this route SHALL stay with the Direct Build coordinator card (`sai/commands/explore/direct-build-coordinator.md`), which owns the check that the earlier order had no effect and the re-issue of an order; the archive coordinator SHALL issue no order of its own and SHALL keep the classified content-fix loop ordinary-route only. A stop SHALL report the exact state. A late continuation after success SHALL be rejected without mutation. A stop SHALL carry no finality and SHALL run new retries only at explicit user request. The coordinator SHALL never fall back to the ordinary-route mutation surface.

#### Scenario: Backfill-artifact CLI failure routes to correction

- **WHEN** the Direct Build archive CLI fails with a backfill-artifact error
- **THEN** the failure stays with the Direct Build coordinator card for the correction and any execute-order re-issue, and no partial plan is staged or committed

### Requirement: Archive independently checks current scenario preservation

Immediately before ordinary archive CLI execution or authorization of a Direct Build archive order, the coordinator SHALL independently run the shared header and scenario-preservation checker on current on-disk deltas against current main specs, with mandatory preservation and no exception mechanism. Header fixes SHALL grant no scenario-removal or rename permission. Failed or incomplete checks SHALL prevent synchronization, archive, and commit until correction, and SHALL repeat after each content correction before retry. Temporary-project validation SHALL replace neither this check nor archive CLI controls. Published specs SHALL remain read-only checker inputs; mutation ownership and authorization SHALL remain unchanged.

#### Scenario: Ordinary archive detects unapproved loss
- **WHEN** a MODIFIED delta omits an existing scenario
- **THEN** the coordinator prevents archive CLI execution, synchronization, and commit until correction

#### Scenario: Direct Build independently verifies approval
- **WHEN** Direct Build reaches archive authorization after backfill validation
- **THEN** the coordinator independently checks current deltas without trusting author checks or accepting exception metadata

#### Scenario: Header correction grants no removal permission
- **WHEN** a correction changes header classification or scenario content
- **THEN** the coordinator repeats mandatory preservation before retrying the archive CLI

#### Scenario: Ordinary archive does not depend on prior temporary state
- **WHEN** ordinary archive runs after the previous backfill session ended
- **THEN** it checks current deltas directly without requiring or deriving temporary scenario exceptions

#### Scenario: Metadata stays out of archive outputs
- **WHEN** archive receives legacy temporary exception metadata
- **THEN** it grants no bypass and does not become an archive input, owned staging path, or commit artifact

### Requirement: Direct card set and wrapper fetch

`sai-archive` SHALL run on the goal-driven shape. Its card set SHALL be `sai/commands/archive/coordinator.md` and `sai/commands/archive/worker.md` with their supporting instruction files, with no `invocation.md`, no `body.md`, and no `command-bootstrap.md`. Both `/sai-archive` wrappers (`commands/claude/sai-archive.md` and `commands/opencode/sai-archive.md`) SHALL fetch the harness fetch skill and fetch `sai/commands/archive/coordinator.md` directly, forwarding the InvocationEnvelope with `command_name: archive`; they SHALL carry no clean-start line, fetch no boot adapter and no command bootstrap, and the opencode wrapper SHALL declare `subtask: false`. Neither harness boot adapter SHALL list `archive` among its routed or utility names. The coordinator SHALL fetch the `archive-worker.md` binding itself, and the `backfill-worker.md` binding for the header-fix reroute. The retired `sai/commands/archive/command-bootstrap.md` destination SHALL be recorded as a retired install-manifest entry so that an upgrade install removes it from the installed roots of both harnesses.

#### Scenario: The wrappers reach the coordinator card directly

- **WHEN** either harness's `sai-archive.md` wrapper is read
- **THEN** it fetches the harness fetch skill and `sai/commands/archive/coordinator.md`, names no boot adapter or `command-bootstrap.md`, and neither boot adapter lists `archive` as a routed or utility name

#### Scenario: The retired bootstrap leaves installed roots

- **WHEN** an upgrade install runs after the change on either harness
- **THEN** the install manifest lists `commands/archive/command-bootstrap.md` as a retired destination for both harnesses and the file no longer exists in `sai/commands/archive/`

### Requirement: The archive worker contract defines its own lifecycle shapes

`sai/commands/archive/worker.md` SHALL NOT load `sai/orchestration/worker-core.md`; it SHALL follow `sai/policies/subagent-worker.md`, which the agent file of every routed worker loads, route by the envelope's marker line to one step file per route (`steps/commit-message.md` or `steps/direct-build-execute.md`), loading only that route's file, and state its own lifecycle. The worker SHALL return no `event: ready`: the message that creates it carries its task, and that message SHALL open with the outermost lines `--report-dir <path>` and `--report-file <name>` on the ordinary route and on the full Direct Build route alike; the worker SHALL strip it before parsing the envelope and keep it for every later continuation. Every stretch SHALL close with exactly one terminal report file saved with `subagent-reports.js put --exclusive --command archive` into the file the coordinator named in that directory, which validates the draft before it writes, and the worker SHALL end its turn with a closing line; a result carried inline is no report. The report SHALL be `status` `completed`, `failed`, or `cancelled` with `summary`, `changed_files`, and `resolved_change_name`; the worker SHALL never return `needs_input`, because neither route asks anything. Reports SHALL carry no time field and no continuation identifier, and the worker SHALL emit no progress event and no notice. A `failed` report SHALL also carry the failure fields that `worker-report-validator.js validate --help` lists on every route. Statements in the worker's input about authorization, route, or workflow rather than about the change SHALL be non-normative: the worker SHALL not apply them and SHALL list them in the `summary` of a `failed` or Direct Build report. The message stretch's `summary` SHALL be the commit message alone, in English under `commit-rules.md`, whatever the chat-language line says. A new archive execute order after a failed one SHALL be issued only under the Execute orders rule of `sai/commands/explore/direct-build-coordinator.md`. Standalone `/sai-archive` SHALL keep the same gates, stop texts, `Archive done.` literal, and `--fast-track` skips as before.

#### Scenario: The archive worker no longer loads worker core

- **WHEN** `sai/commands/archive/worker.md` is read
- **THEN** it routes by marker to one step file, leaves `sai/policies/subagent-worker.md` to its agent file, does not fetch `sai/orchestration/worker-core.md`, states its terminal report shapes itself, and defines no ready return

#### Scenario: The archive worker never asks

- **WHEN** the archive worker runs the message stretch or the Direct Build execute order
- **THEN** it returns `completed` or `failed`, never `needs_input`

#### Scenario: A standalone failed report carries the failure fields

- **WHEN** the archive worker of a standalone `/sai-archive` run reports `failed` after the change name resolved
- **THEN** its saved report carries `failure_class` and `unrecoverable` beside `status`, `summary`, `changed_files`, and `resolved_change_name`

### Requirement: The coordinator runs the archive plan tool and the worker only authors the commit message

The `/sai-archive` coordinator SHALL run `sai/tools/archive-plan.js` itself and SHALL create no worker while the plan is computed. It SHALL print a refusal's `summary` verbatim and end the run with nothing written, or print the plan's `report_lines` verbatim as the confirming report. It SHALL open the report directory and the guard window only when a worker is about to be created. The `sai-archive-worker` SHALL be created only to author the commit message at the post-archive commit gate (the `--archive-commit-message` envelope) and, on the Direct Build route, to run the execute order; outside that order it SHALL only read and SHALL return the complete message as the `summary` of a `completed` report. A failing plan tool (exit 2) SHALL be an obstacle named `plan`.

#### Scenario: The plan runs without a worker

- **WHEN** `/sai-archive` resolves a change
- **THEN** the coordinator runs the plan tool itself and no archive worker exists while the plan is computed

#### Scenario: A refusal ends the run before any worker

- **WHEN** the plan tool refuses the change
- **THEN** the coordinator prints the refusal summary verbatim, creates no worker, and writes nothing

#### Scenario: The worker returns only the commit message

- **WHEN** the commit gate needs a new-commit message
- **THEN** the coordinator creates the archive worker with the `--archive-commit-message` envelope and the worker returns the complete message as its report summary without running a git mutation
