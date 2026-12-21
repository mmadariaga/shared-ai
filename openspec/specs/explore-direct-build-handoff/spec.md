# explore-direct-build-handoff Specification

## Purpose

TBD - created by archiving change explore-direct-build-handoff. Update Purpose after archive.

## Requirements

### Requirement: Direct Build hand-off
`/sai-explore` SHALL hand a Direct Build change off to `/sai-direct-build` when the user chooses `Direct build`. The hand-off SHALL print one `/sai-direct-build` command in URL form or placeholder form, as the Plan route does, and SHALL start no worker. Explore SHALL use the first pending slice's own importable URL only when the issue reflects the latest document, including expert amendments. Otherwise it SHALL instruct the user to replace the entire placeholder with the complete current document; the placeholder alone is not valid input.

#### Scenario: Unpublished amendments
- **WHEN** publication of expert amendments is skipped or cancelled and the issue still holds the old version
- **THEN** Explore uses `--placeholder` even if the issue URL matches the slice

#### Scenario: Direct build chosen
- **WHEN** the user answers the route question with the `Direct build` label
- **THEN** `/sai-explore` prints the `/sai-direct-build` hand-off block and ends the turn without starting a worker

### Requirement: Route recommendation
The route question SHALL keep the fixed order `Direct build`, `Plan`, `Parar`. It SHALL append ` (Recommended)` to the label of exactly one of the first two options. `Parar` SHALL never be recommended. `Plan` SHALL be recommended when any Plan criterion applies, including a large change, careful design, tests-first implementation, new specs and tests, or a bug needing new specs or tests; otherwise `Direct build` SHALL be recommended for a bug or a small, clear change without specs; when neither set of criteria matches, `Plan` SHALL be recommended.

#### Scenario: Small change without specs
- **WHEN** the crystallized change is a small, clear change without specs and no Plan criterion applies
- **THEN** the route question labels `Direct build` with ` (Recommended)`

#### Scenario: Plan criterion applies
- **WHEN** a bug needs new specs or tests, or the change is large
- **THEN** the route question labels `Plan` with ` (Recommended)` and does not label `Direct build` as recommended

### Requirement: Recommended label selection
A route label carrying the ` (Recommended)` suffix SHALL select the same route as the label without the suffix. A typed route name or a free-text answer SHALL NOT select a route.

#### Scenario: Recommended label chosen
- **WHEN** the user selects the label `Plan (Recommended)`
- **THEN** `/sai-explore` treats the answer as the `Plan` route

### Requirement: Hand-off target
`change-document.js plan-handoff` SHALL accept `--target sai-plan` and `--target sai-direct-build`, with `sai-plan` as the default. Any other target SHALL be refused with a usage error.

#### Scenario: Direct Build target
- **WHEN** `plan-handoff` runs with `--target sai-direct-build`
- **THEN** the returned block names `/sai-direct-build` in its URL or placeholder form

#### Scenario: Unknown target
- **WHEN** `plan-handoff` runs with a target other than `sai-plan` or `sai-direct-build`
- **THEN** the command exits with a usage error

### Requirement: Issue intake without declared-clean
The issue intake SHALL NOT offer a `declared-clean` option. The drift check SHALL run only when the issue has at least one agreed section; an explicit user statement that the issue has drifted SHALL select `drift` and skip validation; otherwise the intake SHALL run `validate` without asking.

#### Scenario: Issue with no agreed section
- **WHEN** the issue has no agreed section
- **THEN** the intake runs no drift check

#### Scenario: Issue with agreed sections and no drift statement
- **WHEN** the issue has at least one agreed section and the user states no drift
- **THEN** the intake answers `validate` and compares each agreed section with the current code
