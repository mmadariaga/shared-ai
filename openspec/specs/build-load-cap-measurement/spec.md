# build-load-cap-measurement Specification

## Purpose

Measure the initial instruction load of Build-family roles on both harnesses and guard the conditional loads that keep startup separate from execution.

## Requirements

### Requirement: Build-family start loads are measured against recorded character caps

The test suite SHALL measure the characters loaded at start by each build-family coordinator card and worker card, for both Claude Code and opencode, and SHALL fail when a measured load differs from its recorded cap.

#### Scenario: A start-load regression fails the suite

- **WHEN** the start load of a build-family card changes its size
- **THEN** the suite fails the assertion that compares the measured characters with the recorded cap

#### Scenario: Build's initial load excludes Implement and answer-only instructions

- **WHEN** the measurement resolves the Build coordinator's initial load on either harness
- **THEN** it excludes the conditional Implement card and its execution-only dependencies, as well as the policies loaded only for a conflict, publication target, or pending answer round

### Requirement: The measurement rejects a side loaded too early

The measurement SHALL fail when a subagent-free build role does not load the author side at start, when a build-family coordinator loads the author side at start, when any build role loads the receiver side or the budget side at start through its card, and when a budget skill introduces the receiver side or the budget side at start.

#### Scenario: A role that loads the receiver side at start fails

- **WHEN** a review worker's start load includes `sai/policies/worker-report-receiver.md`
- **THEN** the measurement fails with a message that the receiver side loads at start

#### Scenario: A skill that introduces the budget side at start fails

- **WHEN** a budget skill file introduces `sai/policies/worker-report-budget.md` into the start load of a review worker
- **THEN** the measurement fails with a message that the budget side loads at start
