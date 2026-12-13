# plan-spec-design-segments Specification

## Purpose
The internal spec and design coordinators write or refine a change's specs and design within one `/sai-plan` run.

## Requirements

### Requirement: Spec and design coordinators load only the policies that never stop a run

The coordinators `sai/commands/spec/coordinator.md` and `sai/commands/design/coordinator.md` SHALL use the plan segment cycle, their worker bindings, and their own artifact and step checks. They SHALL load none of `command-runner`, `worker-core`, `bounded-recovery`, `stop-options`, `unattended-runtime-recovery`, `no-commit-guard`, or `composition`. On Claude Code and opencode, `/sai-plan` SHALL be the command entry point for these segments; neither segment SHALL have a standalone wrapper or open or close a Plan session.

#### Scenario: no shared stopping contract is loaded

- **WHEN** the fetch directives of the spec and design coordinators are listed
- **THEN** none of them names `command-runner`, `worker-core`, `bounded-recovery`, `stop-options`, `unattended-runtime-recovery`, `no-commit-guard`, or `composition`

### Requirement: The spec segment verifies its document before dispatch

When Plan supplies a document, the spec segment SHALL verify a stored file against its hash and validate full dispatchability before any worker dispatch. It SHALL use `change-document.js` and resolve pending flagged lines under `block-hygiene-judgment.md`. A failed check SHALL end the run with the cause. The segment accepts a change name without a document under the Plan input contract.

#### Scenario: a mismatched document hash stops before dispatch

- **WHEN** the spec segment verifies a stored document whose contents do not match its supplied hash
- **THEN** the run reports the failure and dispatches no worker

### Requirement: The spec and design segments refine from Plan's feedback

When `/sai-plan` receives feedback, both segments SHALL receive it verbatim. Each SHALL apply what concerns its own artifacts and run its mechanical checks. Feedback that does not hold against the artifacts or the code SHALL leave the artifacts unchanged for it and be named, with the reason, in the report.

#### Scenario: spec feedback runs the full cycle

- **WHEN** `/sai-plan {name} {feedback}` runs on a change with existing specs
- **THEN** the worker applies the feedback, the checks run, and the segment leaves its paths on disk for the plan stage without a review round or a commit

### Requirement: The design segment uses the approved specs

The design segment SHALL require `proposal.md` and at least one file under `specs/`, unless `.openspec.yaml` declares `skip_specs: true`. If required artifacts are missing, it SHALL print `Cannot start /sai-plan for {name}: missing {list of the absent items}.` and dispatch nothing. Invoking `/sai-plan` SHALL approve the specs without asking: the design worker SHALL write `approval.specs.approved_at` in `.openspec.yaml` only when it is absent or empty, and `approval.specs.notes` as an empty string only when the key is absent, preserving every other key.

#### Scenario: an existing approval is preserved

- **WHEN** the design segment runs on a change whose `.openspec.yaml` already carries `approval.specs.approved_at`
- **THEN** the existing timestamp is kept unchanged

#### Scenario: missing specs stop design

- **WHEN** the design segment finds missing required artifacts
- **THEN** it names the absent items and dispatches no design worker

### Requirement: Spec and design steps are delivered by spec-steps@1 and design-steps@1

The spec steps SHALL be delivered by pointer through the linear machine `spec-steps@1` with the steps `spec-intake` (inline, no file), `research`, `proposal`, `specs`, and `validation`, each filed at `sai/commands/spec/steps/{step}.md`. The design steps SHALL be delivered through `design-steps@1` with the steps `design-intake` (inline, no file), `research`, `design`, and `tasks`, each filed at `sai/commands/design/steps/{step}.md`. The coordinator SHALL `reset` the machine at segment start, open the task message with the returned `Active step:` pointer, emit each report's `step_ids`, and send the next pointer, falling back to the static step order when the store fails. `spec-standalone@1`, `design-standalone@1`, and the `--with-overview` option SHALL NOT exist.

#### Scenario: design-steps@1 has no overview step

- **WHEN** the `design-steps@1` machine's `STAGE_FILES` are read
- **THEN** they map `design-intake` to `none` and `research`, `design`, and `tasks` to their step files, with no `overview` entry

#### Scenario: a store failure falls back to the static order

- **WHEN** a `reset` or an emit to `spec-steps@1` fails during a spec segment
- **THEN** the coordinator sends the next pointer from the static step order and the run continues

### Requirement: Spec and design report without closing the Plan session

A completed spec segment SHALL print the decision summary, consistency warnings, assumptions, scope observations, skipped checks, and status of its plan paths. A completed design segment SHALL report design and tasks, plan test coverage, modified tests, and steps with closure criteria. The design segment SHALL NOT print an Architecture Snapshot. Each segment SHALL record its completion on the shared run and SHALL print no command closing line of its own.

#### Scenario: a completed segment keeps the Plan session open

- **WHEN** either internal segment completes
- **THEN** Plan receives its segment report and the session stays open without a segment closing line

### Requirement: Segments run no review round and make no commit

The spec and design segments SHALL run no review round of their own and SHALL make no commit. Their paths SHALL stay on disk for the plan stage. The design segment's workers SHALL stay alive until the plan stage closes, because the expert feedback goes to the design worker.

#### Scenario: a completed design segment inside the plan run leaves its paths uncommitted

- **WHEN** the design segment completes inside `/sai-plan`
- **THEN** it makes no commit, and its workers stay alive until the plan stage closes
