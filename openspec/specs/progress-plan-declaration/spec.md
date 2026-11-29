# Progress Plan Declaration Specification

## Purpose

Define the phase-adapter progress plan declaration, the canonical per-phase step ids, and the coordinator's rendering-only role over the declared plan.

## Requirements

### Requirement: plan-ids-canonical-in-phase-contracts

The step ids of a progress plan SHALL be canonical per phase: every phase worker whose phase contract declares a `progress_plan` SHALL enumerate the ids it may report, and the phase contract SHALL declare the same ids in the same order. Neither side learns the plan through the dispatch envelope, which SHALL contain only `arguments_value`. The worker SHALL not add, remove, reorder, or rename steps; unknown ids SHALL be ignored.

#### Scenario: audit worker reports canonical ids

- **WHEN** an audit worker is dispatched for a phase whose phase contract declares a plan
- **THEN** the worker SHALL report only the step ids its audit phase contract enumerates
- **AND** the phase contract's plan SHALL declare the same ids in the same order

#### Scenario: planning and audit envelopes stay closed

- **WHEN** any phase with a declared plan dispatches its worker
- **THEN** the dispatch SHALL pass only `arguments_value`
- **AND** the plan SHALL NOT be carried in the envelope

#### Scenario: any worker invents a step

- **WHEN** a planning or audit worker emits a progress event whose `step_ids` contain a value not declared in the plan
- **THEN** the coordinator SHALL ignore that value
- **AND** it SHALL NOT extend or amend the plan

### Requirement: coordinator-rendering-only

The coordinator SHALL render the declared progress plan as a live task list and mark progress steps only from worker progress events. It SHALL never derive, infer, or extend the plan: no step is added, removed, renamed, reordered, or re-labelled by the coordinator. Deriving each rendered step's state (`pending`, `in_progress`, `completed`) from plan order and the marked set is a rendering action over declared content, not plan derivation.

#### Scenario: coordinator never derives plan content

- **WHEN** the coordinator renders the task list
- **THEN** every rendered progress step SHALL come from the declared plan and no step SHALL be invented by the coordinator

### Requirement: Routed phase progress plan declaration

A routed phase MAY declare a static, ordered worker progress plan. A routed phase that declares no worker `progress_plan` SHALL run without worker progress events and without a worker-derived task list. `/sai-merge` runs outside the shared orchestration and SHALL render no adaptive TODO.

#### Scenario: routed phase declares a plan

- **WHEN** a routed phase declares a `progress_plan`
- **THEN** the coordinator SHALL treat it as the authoritative progress plan for the invocation
- **AND** SHALL NOT alter its order, ids, or labels

#### Scenario: routed phase declares no plan

- **WHEN** a routed phase declares no `progress_plan`
- **THEN** the coordinator SHALL run the invocation without worker progress events or a worker-derived task list and SHALL NOT synthesize a worker plan
