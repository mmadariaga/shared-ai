# plan-coordinator-agent Specification

## Purpose

Define the routed `sai-plan-coordinator` agent that runs the `/sai-plan` coordinator contract as a subagent of the `/sai-explore` Plan - Unattended route, including its report contract, its restricted delegation, and its unchanged standalone behavior.

## Requirements

### Requirement: The plan coordinator is a pinned worker-matrix role

The worker matrix SHALL declare the role `plan-coordinator` with worker name `sai-plan-coordinator`, contract `sai/commands/plan/coordinator.md`, and binding stem `plan-coordinator`, and SHALL materialize one binding and one managed agent file for it on Claude Code and on opencode. The role SHALL be validated by position after the expert review role, and the manifest SHALL declare its Claude Code model and effort and its opencode model and variant as for every other role.

#### Scenario: both harnesses materialize the coordinator

- **WHEN** the installer expands the worker matrix for either harness
- **THEN** it produces a `plan-coordinator-worker.md` binding and a `sai-plan-coordinator.md` managed agent whose body fetches `@sai/commands/plan/coordinator.md`

#### Scenario: an unpinned contract fails validation

- **WHEN** the `sai-plan-coordinator` entry names a worker contract other than `sai/commands/plan/coordinator.md`
- **THEN** manifest validation rejects the matrix entry

### Requirement: Subagent mode is detected from the report directory line

A task message whose first line is `--report-dir <path>` SHALL mark subagent mode. The coordinator SHALL strip that line, keep the directory for the whole run, save every report there, and keep its own report directory apart from the run directory it opens for the plan workers. Without that line the coordinator SHALL run its existing standalone behavior.

#### Scenario: the report directory line selects subagent mode

- **WHEN** the coordinator's task message opens with `--report-dir <path>`
- **THEN** it saves its reports in that directory and opens a separate run directory for the run

#### Scenario: a standalone invocation stays in the main session

- **WHEN** `/sai-plan` invokes the coordinator without a report directory line
- **THEN** the run behaves as before, with no report transport and no separate report directory

### Requirement: The coordinator reports progress, questions, and its close

In subagent mode the coordinator SHALL report each segment transition as `progress-sai-1.yaml` or `progress-sai-2.yaml`, with `step_ids` naming that segment (`sai-1` or `sai-2`) and its committed paths, and SHALL end its turn on it, starting the next segment or its close only when the route continues it. Its only question is the force-majeure escalation, reported as `needs_input`. Its close SHALL be `completed`, carrying `closing_report` with the reports and the closing line verbatim and `build_command` with the `/sai-build` line that closing names; a run a segment failure ends SHALL be `failed` with the reports so far and no `build_command`.

#### Scenario: a segment transition is a progress report

- **WHEN** the spec segment completes or counts as done
- **THEN** the coordinator saves `progress-sai-1.yaml` with the segment's committed paths and returns its reference

#### Scenario: a completed run carries its closing text and build command

- **WHEN** both segments complete
- **THEN** the `completed` report carries the run's closing text in `closing_report` and its `/sai-build` line in `build_command`

#### Scenario: a failed run carries no build command

- **WHEN** a segment fails and ends the run
- **THEN** the `failed` report carries the reports printed so far in `closing_report` and no `build_command`

### Requirement: The coordinator accepts an abort continuation

A message that tells the coordinator to abandon the run SHALL end it as `cancelled`: it SHALL dispose every worker and helper the run still holds, close the run with the outcome `stopped`, and report `cancelled` with a `closing_report` naming what ended.

#### Scenario: an abort ends the run and its workers

- **WHEN** the coordinator receives an abort continuation
- **THEN** it ends its workers and helpers, closes the run as stopped, and reports `cancelled` with the closing text

### Requirement: The plan-coordinator profile delegates to the plan roles

The `plan-coordinator` capability profile SHALL inherit `coordinator` and replace its grants with native writes, shell `*`, task stop, and no question capability, and SHALL delegate only to the executor, the explorer, the budget agents, the spec-proposal worker, the design worker, the plan RED worker, and the adversarial expert reviewer. On Claude Code its `tools` line SHALL carry each target as `Agent(<target>)`, never bare `Agent`; a command's `allowed-tools` keeps the bare name.

#### Scenario: Claude Code receives restricted delegation targets

- **WHEN** the `plan-coordinator` profile is translated for Claude Code
- **THEN** its tools line names `Agent(<target>)` for each plan worker, the expert reviewer, the executor, the explorer, and the budget agents, and names no bare `Agent`

#### Scenario: a delegation target outside the profile is rejected

- **WHEN** a plan-coordinator delegation target is not one the profile grants
- **THEN** the translation rejects the target instead of granting a general dispatch tool
