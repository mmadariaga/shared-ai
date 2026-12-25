# plan-red-rotation Specification

## Purpose

TBD - created by archiving change rotate-plan-red-by-step. Update Purpose after archive.

## Requirements

### Requirement: Step-wise Plan RED turns

Plan RED SHALL complete the `tasks.md` of a change one scenario-bearing step per turn, in the order of the pending steps. A successful turn SHALL report `completed` with that step's `plan_tests`.

#### Scenario: One step per turn

- **WHEN** the provisional `tasks.md` has a pending scenario-bearing step
- **THEN** Plan RED SHALL write that step's stubs and tests and report the step as `completed`

#### Scenario: No pending step

- **WHEN** no pending step remains
- **THEN** the same worker SHALL close `tasks.md` without rotation in the last turn, or in one closure turn if no tests apply

#### Scenario: Resume during closure

- **WHEN** the marker stands and every scenario-bearing step has accepted tests and a command
- **THEN** Plan RED SHALL resume closure without replaying steps and only final accepted write-back SHALL remove the marker and temporary scenario fields

### Requirement: Context rotation between steps

The coordinator SHALL measure the Plan RED context between steps. When the measured context exceeds the threshold and another step is pending, the current worker SHALL write a hand-off and a successor SHALL continue from the brief and that hand-off. Rotation SHALL NOT happen in the middle of a step.

#### Scenario: Rotation above threshold

- **WHEN** a step turn completes with a measured context above the threshold and a step is pending
- **THEN** the coordinator SHALL start a successor worker that continues from the brief and the hand-off

#### Scenario: Feedback after rotation

- **WHEN** feedback or a gate failure arrives after rotation
- **THEN** the latest successor SHALL handle it with the accumulated test assignments of all finished steps

#### Scenario: Context at the threshold

- **WHEN** the measured context equals the threshold
- **THEN** the same worker SHALL continue

#### Scenario: Context measurement fails

- **WHEN** the context measurement fails
- **THEN** the same worker SHALL continue and the coordinator SHALL print a one-line notice

#### Scenario: Missing hand-off

- **WHEN** the hand-off is missing or empty at rotation
- **THEN** the coordinator SHALL write the hand-off and the rotation SHALL continue

### Requirement: Provisional plan resume

An interrupted plan with a provisional `tasks.md` SHALL resume at its first pending step and SHALL NOT be treated as complete. `/sai-build` SHALL refuse a provisional `tasks.md`.

#### Scenario: Interrupted plan

- **WHEN** a plan is interrupted with a provisional `tasks.md` carrying the incomplete-plan marker
- **THEN** the next Plan RED run SHALL resume at the first pending step
- **AND** `/sai-build` SHALL refuse the change

### Requirement: Step reshaping

Plan RED MAY split, merge, or reorder pending steps and SHALL record the reason in its report. Each scenario SHALL stay in exactly one step, and finished step numbers SHALL remain unchanged.

#### Scenario: Reshaping pending steps

- **WHEN** Plan RED splits, merges, or reorders pending steps
- **THEN** every scenario SHALL belong to exactly one step and the finished step numbers SHALL NOT change
