# Progress Plan Declaration Specification

## Purpose

Define the phase-adapter progress plan declaration, the canonical per-phase step ids, and the coordinator's rendering-only role over the declared plan.

## Requirements

### Requirement: Routed phase progress plan declaration

No routed phase SHALL declare a worker `progress_plan`, and no coordinator SHALL render a plan-derived task list. `/sai-merge` runs outside the shared orchestration and SHALL render no adaptive TODO.

#### Scenario: routed phase declares a plan
- **WHEN** a routed phase is inspected
- **THEN** it declares no `progress_plan` and the coordinator renders no task list

#### Scenario: routed phase declares no plan
- **WHEN** a routed phase declares no `progress_plan`
- **THEN** the coordinator runs the invocation without a worker-derived task list and SHALL NOT synthesize a worker plan
