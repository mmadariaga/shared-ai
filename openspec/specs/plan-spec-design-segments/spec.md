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

### Requirement: Spec and design return their outcomes to Plan

A completed spec segment SHALL return its decision summary, consistency warnings, assumptions, scope observations, and skipped checks to Plan. A completed design segment SHALL return its design and tasks outcome, plan test coverage, modified tests, and steps with closure criteria. Neither segment SHALL print a user-facing segment report or a command closing line of its own: Plan presents one concise consolidated report. Each segment SHALL record its completion on the shared run and SHALL hand over its artifacts, accepted report data, and verified research references.

#### Scenario: a completed segment returns its outcome instead of a report

- **WHEN** either internal segment completes
- **THEN** Plan receives its outcome and evidence, the session stays open without a segment closing line, and Plan alone prints the run's report

### Requirement: Segments run no review round and make no commit

The spec and design segments SHALL run no review round of their own and SHALL make no commit. Their paths SHALL stay on disk for the plan stage. Each segment SHALL dispatch a worker only for work it has to produce: the design segment SHALL dispatch the plan RED worker only when at least one step of `tasks.md` lists `**Scenarios**`, and SHALL supply that brief with its own scenario and interface inputs.

#### Scenario: a completed design segment inside the plan run leaves its paths uncommitted

- **WHEN** the design segment completes inside `/sai-plan`
- **THEN** it makes no commit and leaves its paths, and the plan RED paths when it dispatched one, on disk for the plan stage

#### Scenario: a plan with no scenario-bearing step dispatches no RED worker

- **WHEN** every step of `tasks.md` carries a closure criterion and none lists scenarios
- **THEN** the design segment creates no plan RED worker, runs no write-back, and says that no plan tests were needed

### Requirement: Workers are disposed at their last use

The spec segment SHALL dispose its worker when the segment closes. The design segment SHALL dispose the plan RED worker, when it created one, and the design worker at a successful segment close after the final proof the run requires: under an `expert=no` answer Design supplies that proof before it closes. With an `auto` or `ask` answer, the design worker SHALL be retained through the expert pass and any final verification corrections that need its answers, and SHALL then be disposed; its disposal point SHALL NOT extend past the work that needs its answers. A pending `needs_input` question, a replacement, a dismissal, and a stop SHALL keep their existing rules under `sai/policies/worker-lifecycle.md`.

#### Scenario: no expert lets Design and RED close with the segment

- **WHEN** the design segment completes with the `expert=no` answer and its final proof passes
- **THEN** the design worker and the plan RED worker are disposed before the plan stage starts

#### Scenario: an expert keeps Design for its feedback

- **WHEN** the design segment completes with an `auto` or `ask` answer
- **THEN** the plan RED worker is disposed, the design worker stays alive for the expert feedback and any related verification corrections, and it is disposed after that work

#### Scenario: an unanswered question keeps its worker

- **WHEN** a segment worker reports `needs_input` and the question is escalated to the user
- **THEN** that worker is not disposed until the answer arrives

### Requirement: Design validates the integrated plan without an expert

With the `expert=no` answer, the design segment SHALL own the final validation of the integrated plan before it closes: the integrated result after any RED write-back, including the applicable whole-solution compile. It SHALL reuse still-valid proof, SHALL continue the same design worker when more work is needed, and SHALL never accept pre-write-back proof for changed inputs. A failed final check SHALL stop the run immediately, with no final commit and no publication, and Design SHALL be disposed at its close. With an expert answer, the expert agent owns that final validation and Plan verifies the evidence.

#### Scenario: a failed final check under no stops at once

- **WHEN** Design's final validation fails and the answer is `no`
- **THEN** the run stops without a correction round, a final commit, or a publication

#### Scenario: proof from before the write-back is not reused

- **WHEN** the plan RED's accepted report wrote back new tests after Design's earlier checks
- **THEN** Design validates the resulting tree again, or proves that the change left its inputs unchanged
