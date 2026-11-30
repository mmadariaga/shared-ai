# Coordinator Progress Ownership Specification

## Purpose

Define the coordinator's ownership of the invocation-scoped progress plan: plan state, marking rules, survival across continuation and replacement, changed-file union integration, deterministic rendering, and terminal reconciliation.

## Requirements

### Requirement: plan-held-invocation-scoped

The coordinator SHALL hold the authoritative progress plan in invocation-scoped state, initialized at invocation start from the phase's declaration, and SHALL keep the marked set (the step ids reported by progress events) alongside it.

#### Scenario: plan initialized at dispatch

- **WHEN** a routed invocation begins with a declared plan
- **THEN** the coordinator SHALL initialize its invocation-scoped plan state from the phase declaration before dispatch

#### Scenario: marks accumulate

- **WHEN** progress events report step ids over the run
- **THEN** the coordinator SHALL accumulate the marked set in first-reported order and SHALL never reset it

### Requirement: marks-only-from-events

The coordinator SHALL mark a progress step completed only when its id appears in a worker progress event's `step_ids`. It SHALL NOT mark steps from its own reasoning, from artifacts, or from terminal payloads, and it SHALL render no task list.

#### Scenario: step marked on event
- **WHEN** a progress event lists a declared step id
- **THEN** the coordinator SHALL mark that step completed in its invocation-scoped state and render nothing

#### Scenario: unknown step id ignored
- **WHEN** a progress event lists a step id that is not in the declared plan
- **THEN** the coordinator SHALL ignore the id without failing and without amending the plan

### Requirement: plan-survives-reconstruction

The progress plan and its marked set SHALL survive same-worker continuation and replacement-worker reconstruction: the coordinator retains both in invocation-scoped state, and no reconstruction field carries plan content because the step ids are canonical in the phase contracts — a replacement worker enumerates the same ids from its own phase contract. The replacement worker SHALL NOT receive the plan or the marked set.

#### Scenario: continuation keeps plan state

- **WHEN** the same worker is continued after a progress event
- **THEN** the coordinator SHALL retain the plan and marked set unchanged

#### Scenario: replacement worker knows canonical ids

- **WHEN** a replacement worker is dispatched with the original envelope
- **THEN** the coordinator SHALL retain the plan and marked set, and the replacement SHALL report step ids from its own phase contract without receiving a plan reconstruction field

### Requirement: progress-changed-files-union

Every path in a progress event's `changed_files` SHALL be added to the coordinator's invocation-scoped changed-file union in first-seen order, exactly as terminal-payload and notice paths are. The union SHALL never be reset by a progress event, and the contract's non-reset enumeration (input, feedback, notice, continuation, recovery) SHALL include progress events.

#### Scenario: progress paths join the union

- **WHEN** a progress event reports paths written since the preceding result
- **THEN** the coordinator SHALL add each path to the invocation-scoped union in first-seen order

#### Scenario: union survives progress and terminal

- **WHEN** a path was reported only on a progress event and the run later returns `completed`
- **THEN** the path SHALL still appear in the terminal changed-file report and the union SHALL NOT have been reset

### Requirement: Coordinator-owned progress and result handling

The implementation coordinator SHALL own progress-result validation while remaining blind to implementation artifacts. Technical generation and active-step artifact writes SHALL remain worker-owned.

#### Scenario: Progress result is routed
- **WHEN** the worker returns a progress or terminal lifecycle result
- **THEN** the coordinator validates the result without reading implementation artifacts.
