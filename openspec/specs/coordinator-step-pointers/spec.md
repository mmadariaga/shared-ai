# coordinator-step-pointers Specification

## Purpose
Define the coordinator-owned step-pointer convention: the declared step machine's `STAGE_FILES` as the routing source, the exactly-two-line progress continuation carrying one `Active step:` pointer, which continuations carry none, and how the convention applies across the routed phases.

## Requirements

### Requirement: Spec coordinator routes steps through its declared step machine

The spec coordinator card SHALL drive the `spec-steps@1` step machine and declare no static `step_pointer_map`. That machine's `STAGE_FILES` mapping — fully known at dispatch, immutable for the invocation, and never carried in a task message or hand-over file — covers every spec step id with its just-in-time instruction pointer: `spec-intake` to none, and `research`, `proposal`, `specs`, and `validation` each to their file under `sai/commands/spec/steps/`. The mapping SHALL contain no `review` entry.

#### Scenario: the map is fully known at dispatch

- **WHEN** the spec coordinator activates
- **THEN** its machine's `STAGE_FILES` mapping is already complete and static, with no runtime discovery, extension, or amendment of entries

### Requirement: Progress continuations carry exactly one pointer line

While the declared step machine is in force, every progress-event continuation payload the coordinator sends SHALL be exactly two lines: the protocol continuation line first, then one pointer line `Active step: <id> — follow <path>` whose id and path come from that machine's `STAGE_FILES` mapping through the machine's own deterministic derivation. With every declared step marked, the machine reports `next.follow: none` with its hint that all steps are complete, and that pointer is the only closing signal: no pointer line names a step file.

#### Scenario: validation completion hands over review

- **WHEN** the worker's progress event marks `validation` as complete, leaving every declared spec step marked
- **THEN** the machine reports `next.follow: none` with its hint that all steps are complete, and the continuation carries no pointer to a step file
- **AND** no pointer line names `review` or `sai/commands/spec/steps/review.md`

#### Scenario: fully marked plan yields the exact none-line

- **WHEN** a progress event marks the last previously unmarked declared step, leaving every declared step marked
- **THEN** the machine reports `next.follow: none` with its hint that all steps are complete, and no pointer line names a step file

### Requirement: Pointer-less continuations leave the active step unchanged

Artifact-feedback continuations, `continue_after_recovery` continuations, and picker-answer forwarding continuations SHALL carry no pointer line, so the worker's active step file persists across them in the same worker's continuous session.

#### Scenario: forwarded feedback adds no pointer

- **WHEN** the coordinator forwards supplied feedback text to the same worker after an accepted-findings edit round
- **THEN** the continuation carries no `Active step:` line and the worker continues under the step file already active in its session

#### Scenario: recovery diagnosis adds no pointer

- **WHEN** the coordinator forwards the ordered recovery diagnosis with exactly `continue_after_recovery`
- **THEN** the continuation carries no pointer line and recovery proceeds without reopening or renaming any progress step

#### Scenario: forwarded picker answer leaves the step unchanged

- **WHEN** the review coordinator forwards a selected option value to the same worker after a `needs_input` pause
- **THEN** the continuation carries no `Active step:` line and the worker continues under the step file already active in its session

### Requirement: The step-pointer convention covers every routed phase's step machine

The spec and design coordinators SHALL declare no `step_pointer_map`, and their step ids SHALL be routed by the `spec-steps@1` and `design-steps@1` machines, whose segment-start `reset` pointer opens the task message. The implement and review coordinators SHALL deliver the same two-line continuation through their step machines per `@sai/policies/stage-machine.md` § Step machines. The security, performance, and accessibility audits SHALL be served by the shared audit coordinator `sai/commands/audit/coordinator.md`, which declares no `step_machine` adapter field, resets `{audit}-steps@1`, opens the task message with the first pointer line from that `reset`, and sends `Active step: <stage> — follow <next.follow>` after each `step-done`. A routed phase that drives no step machine SHALL send a progress continuation of exactly `continue_after_progress`.

#### Scenario: undeclared phases remain byte-for-byte unchanged

- **WHEN** a routed phase drives no step machine
- **THEN** its continuations carry no pointer lines and its observable continuation behavior is unchanged

#### Scenario: the audit coordinator drives its step machine from its card

- **WHEN** the shared audit coordinator activates for accessibility
- **THEN** it declares no `step_pointer_map` and no `step_machine` field, and its step ids are routed by `accessibility-steps@1`, which it resets in the session `accessibility-{name}`

#### Scenario: implement and review coordinators deliver pointers through their machines

- **WHEN** the implement or review coordinator activates and sends a step continuation, or the shared audit coordinator answers a `step-done`
- **THEN** the pointer line is derived from its step machine, and its earlier task disclosure opened with the first filed step's pointer line
