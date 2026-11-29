# design-coordinator-text Specification

## Purpose
TBD - created by archiving change fix-design-reconciliation-label. Update Purpose after archive.

## Requirements

### Requirement: Pre-gate completion leaves task list unchanged

The design coordinator documentation SHALL state that a pre-gate completed result never reconciles the rendered task list.

#### Scenario: Pre-gate completed does not trigger reconciliation

- **WHEN** the design worker returns pre-gate completed
- **THEN** the coordinator leaves the task list exactly as last rendered

### Requirement: Post-gate terminals reconcile explicitly

The design coordinator documentation SHALL state that a successful post-gate terminal reconciles every unmarked step, with no evidence-marked carve-out.

#### Scenario: Post-gate success reconciles unmarked steps

- **WHEN** the feedback gate proceeds through Continue to a successful post-gate terminal
- **THEN** the coordinator reconciles every unmarked step
