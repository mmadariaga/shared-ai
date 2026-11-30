# routed-phase-panel-binding Specification

## Purpose
TBD

## Requirements

### Requirement: Routed worker bindings SHALL load matching harness panel-render mechanics

Generated Claude Code and opencode bindings for routed phases SHALL load no harness `panel-render.md` instructions and SHALL identify no `sai/policies/todo-structure.md` policy, because no routed phase declares a `progress_plan`.

#### Scenario: A routed binding is generated
- **WHEN** the worker matrix generates a binding for spec, design, implementation, review, security, performance, or accessibility
- **THEN** the binding references no panel-render instructions and includes no panel tool call

#### Scenario: An apply binding is generated
- **WHEN** the worker matrix generates either apply binding
- **THEN** the binding includes no progress panel instructions and no placeholder block

#### Scenario: No adapter plan is declared
- **WHEN** a command declares no `progress_plan`
- **THEN** no plan-based task list is rendered
