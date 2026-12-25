# plan-red-worker Specification

## Purpose
Defines `sai-2-red-worker`, the dedicated plan RED agent that writes, once for the whole change inside `/sai-2-design`, the interface stubs and the failing tests that the build later turns green.

## Requirements

### Requirement: The plan RED is its own managed worker

`sai-2-red-worker` SHALL be a `worker-matrix` entry of phase `design-red` with its own per-harness model, binding stem `design-red`, and the pinned contract `sai/commands/design/red-worker.md`, accepted by `bin/worker-matrix.js` as a pinned role beside the RED and GREEN roles of `/sai-3-implement`. The installer SHALL materialize its agent file and its routed binding for Claude Code and opencode, and the model customization menu SHALL list it under `/sai-2-design` with `sai-2-design-worker`. It SHALL NOT reuse `sai-3-red-worker`.

#### Scenario: Installed roster

- **WHEN** the installer projects the worker matrix for Claude Code or opencode
- **THEN** it materializes `sai-2-red-worker` as the fourteenth managed worker, with its own model and its `design-red-worker.md` binding

### Requirement: The plan RED card delegates the shared worker rules

`sai/commands/design/red-worker.md` SHALL fetch `sai/commands/implement/worker-common.md` for the shared worker rules, SHALL take its step file through `red-steps@1` (the same `red-step.md` the fix RED follows, under its plan brief), and SHALL report under the `implement` command of `sai/tools/worker-report-validator.js`. One step brief SHALL cover the first pending scenario-bearing step, answered in one report whose `test_command` is the command of the first `plan_tests` entry, which runs only that step's tests. A `completed` step report SHALL also carry `plan_tests`, a list with one entry for the active step and each revised finished step holding `step`, the `test_command` that runs only that step's tests, and `tests` (each with `path`, `name`, and the boolean `regression_guard`), and MAY carry `modified_tests`, a list of `{path, reason}` entries for the existing tests it modified. The validator SHALL accept `plan_tests` and `modified_tests` only on a `completed` `implement` report and SHALL reject a `plan_tests` entry with an unknown key, a step that is not a positive integer, an empty `test_command`, an empty `tests` list, or a test without a non-empty `path` and `name`. The report SHALL be the only record of the plan test facts: a deterministic tool writes them into `tasks.md` from it.

#### Scenario: Report of a plan brief

- **WHEN** the plan RED finishes its step brief
- **THEN** it saves one `implement` report whose `test_command` is the command of the first `plan_tests` entry, which runs only that step's tests, and whose `plan_tests` lists the step and any revised finished steps

#### Scenario: A plan_tests entry without tests is rejected

- **WHEN** a plan RED report carries a `plan_tests` entry whose `tests` list is empty
- **THEN** `worker-report-validator.js` rejects the report

#### Scenario: A later step changes an earlier stub

- **WHEN** a new scenario forces a change to an earlier stub or test
- **THEN** RED corrects it, reruns the affected tests and reports revised assignments and reasons

### Requirement: The plan RED delivers its own test evidence

The plan RED SHALL run the commands its proof rests on and SHALL deliver their evidence bound to its accepted report: the test command it ran, each test's outcome with an assertion failure rather than a compile, import, or fixture error, the regression guards it declared, and its scenario coverage result. Design SHALL verify that evidence against the report and the project root and SHALL run a check itself only when the evidence cannot establish it. The plan RED SHALL be disposed at a successful design segment close, and a replacement SHALL follow `sai/policies/subagent-coordinator.md`.

#### Scenario: RED proves its own expected failures

- **WHEN** the plan RED completes its brief
- **THEN** its accepted report carries the command, outcome, and evidence of each plan test, and Design verifies them without rerunning what the evidence establishes

#### Scenario: an unproven claim is rerun

- **WHEN** a plan RED report claims a failing test without evidence bound to the current test inputs
- **THEN** Design runs that check before accepting the report

### Requirement: The plan RED reports an unwritable test as a question

When a test for a scenario that `tasks.md` lists cannot be written as a meaningful assertion, the plan RED SHALL write every other test of its brief and SHALL report `needs_input` naming the step, the scenario, and the reason, with the options `closure` (the step becomes a step without tests, closed by a criterion) and `rewrite` (the plan names another scenario).

#### Scenario: A test cannot be pinned

- **WHEN** the behavior of a scenario a step lists is not observable
- **THEN** the plan RED writes the rest of its brief and reports `needs_input` naming the step and the scenario, with the options `closure` and `rewrite`

### Requirement: Telemetry attributes the plan RED to the design segment

`sai/tools/change-telemetry.js` SHALL attribute `sai-2-red-worker` to the `design` segment of `/sai-plan` and of the explore Plan route, by agent name, and SHALL keep `sai-3-red-worker` and `sai-3-green-worker` in the implement segment.

#### Scenario: Plan run telemetry

- **WHEN** the collector reads a `/sai-plan` execution in which `sai-2-red-worker` ran
- **THEN** that worker's row is counted in the design segment

### Requirement: The plan RED names each test with its scenario title

For every step of `tasks.md` that lists `**Scenarios**`, the plan RED SHALL write one test per scenario whose name contains the scenario's literal title as words separated by spaces (in a description string, display name, or docstring where the language's identifiers cannot carry it), so the scenario coverage check of the design coordinator matches it. A test for an edge behavior of the step SHALL be named by that behavior's title. A test of behavior that already works and must keep passing SHALL be written to pass now and flagged `regression_guard: true` in the report.

#### Scenario: A scenario title in a test name

- **WHEN** a step lists the scenario `Archived tasks are exempt`
- **THEN** the plan RED writes a test whose name contains `Archived tasks are exempt` as words separated by spaces

#### Scenario: A behavior that already holds

- **WHEN** a scenario of a step describes behavior the current code already satisfies
- **THEN** the plan RED writes a passing test for it and flags it `regression_guard: true` in `plan_tests`

### Requirement: The plan RED decides the public interfaces from the spec scenarios
The plan RED SHALL decide the public interfaces of the change while it writes the stubs and the failing tests from the scenarios of the change's spec files, or from `proposal.md` under `skip_specs: true`.

#### Scenario: Interfaces decided in code
- **WHEN** the plan RED writes the stubs and tests of a change
- **THEN** it records the public interfaces through the stubs and tests, and no Target State section is read or written

### Requirement: The plan RED owns the design Decisions once it starts
The plan RED SHALL correct a Decision of `design.md` that does not work in the real code, record the reason in `design.md`, and declare the correction in its report. When the correction would change the specs or the scope of `proposal.md`, it SHALL return `needs_input` instead.

#### Scenario: Decision corrected in place
- **WHEN** a Decision of `design.md` does not work in the real code
- **THEN** the plan RED corrects it in `design.md` with the reason and declares the correction in its report

### Requirement: The plan RED writes tasks.md after its tests fail
The plan RED SHALL complete the provisional `tasks.md` after its failing tests are confirmed. Each Step SHALL be sized as one logical commit, cite the existing tests it turns green, and carry the verified Test Command or sentinel in `## Implementation Context`.

#### Scenario: tasks.md written from the failing tests
- **WHEN** the plan RED has confirmed the expected failures of its tests
- **THEN** it completes `tasks.md` through accepted write-back with one checkbox per Step, a `**Tests**` citation for each tested Step, and the verified Test Command in `## Implementation Context`
