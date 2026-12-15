# Progress Minimum Threshold Specification

## Purpose

Define the minimum-threshold rule for rendering a declared progress plan as a task list, and the single-sourced constant that both harnesses reference.

## Requirements

### Requirement: no-list-below-three-steps

No declared progress plan SHALL be rendered as a task list on either harness, whatever its step count. The coordinator SHALL process progress events normally and SHALL render no list.

#### Scenario: two-step plan renders nothing
- **WHEN** a declared plan has two steps
- **THEN** neither harness renders a task list and progress events are still processed and acknowledged

#### Scenario: three-step plan renders
- **WHEN** a declared plan has three or more steps
- **THEN** neither harness renders a task list and progress events are still processed and acknowledged
