# Progress Harness Bindings Specification

## Purpose

Define how each harness binding maps progress events to its native task-list mechanism, the shared neutral semantic policy, the neutral installed binding, and the coordinator-only emission invariant.

## Requirements

### Requirement: one-shared-semantic-policy

No harness SHALL map progress events to a native task-list mechanism. The neutral policy `sai/policies/todo-structure.md` is retired, and no binding references it.

#### Scenario: both harnesses share the policy
- **WHEN** a progress event is handled on either harness
- **THEN** no task-list tool call is made and no neutral list policy is loaded
