# progress-render-act Specification

## Purpose
TBD

## Requirements

### Requirement: State-changing progress events SHALL re-render the routed phase task list

A routed phase MUST validate the progress result and register its declared marks and ordered duplicate-free `changed_files` union before issuing continuation calls. It MUST then issue the same-worker `continue_after_progress` continuation, with no task-list update and no presentation call. The coordinator MUST process the continuation result before its next Result Loop iteration. Existing guard windows SHALL remain unchanged.

#### Scenario: A progress event marks a new declared step
- **WHEN** a worker progress event reports at least one declared step id that is not already marked
- **THEN** the coordinator validates and registers the event, then issues the same-worker continuation without a task-list update

#### Scenario: A malformed progress event starts neither call
- **WHEN** validation rejects a progress payload
- **THEN** the coordinator follows the existing malformed-result route without marking steps, rendering progress, or issuing `continue_after_progress`

### Requirement: No-op progress events MUST NOT render the task list

Progress events containing only undeclared or already-marked ids MUST be ignored for marking and MUST issue no presentation call.

#### Scenario: A progress event changes no marked state
- **WHEN** every reported id is undeclared or already marked
- **THEN** the coordinator performs no progress render and continues the worker without extending the plan
