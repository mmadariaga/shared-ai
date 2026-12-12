# mode-specific-explore-todo Specification

## Purpose
TBD - created by archiving change mode-specific-explore-todo. Update Purpose after archive.

## Requirements

### Requirement: Use named route projections

The route projection SHALL identify the Direct Build route (`Direct build`, identity `direct-build`), the Plan hand-off (`Plan`, identity `plan`), and the no-route stop (`Parar`, identity `stop`) using their stable identities, and SHALL preserve the Direct Build route's ordered steps and completion transitions in conversation state.

#### Scenario: route stages remain ordered

- **WHEN** a selected route is tracked
- **THEN** its fixed existing steps appear in order under the corresponding route identity

### Requirement: Selected slices use temporary mode-specific route projections

The explore coordinator SHALL track a temporary route projection for the selected crystallized slice in conversation state. The projection MUST replace only the selected slice's three baseline evidence entries, preserve the research item and non-selected slices, and MUST NOT create a generic `Implementation` item, alter evidence state, create milestone stamps, or render any panel entry.

#### Scenario: Route projection replaces only the active slice

- **WHEN** crystallization resolves one slice and one execution mode
- **THEN** the coordinator tracks that mode's route for the selected slice while leaving other slices and the underlying evidence ledger unchanged

### Requirement: Direct Build exposes only high-level stages

The `Direct build` route SHALL contain exactly `Build/Implement`, `Backfill`, and `Archive` in that order. Internal review, the Step 2b suite gate, the Step 6c expert checkpoint, authorization, ADR/DDR, preparation, the CLI archive invocation, staging, and commit SHALL remain substeps and MUST NOT become additional route steps. `Build/Implement` SHALL become completed only after the implementer and functional fix loop converge and the suite gate is green or skipped because no test suite was found. `Backfill` SHALL become completed only after a clean backfill execution, or the no-specs draft acceptance, and the Step 6c expert checkpoint is handled. `Build/Implement` MUST NOT be interpreted as `/sai-build`.

#### Scenario: Direct Build advances through high-level stages

- **WHEN** the implementer and functional-fix work, backfill execution, and archive execution each return cleanly
- **THEN** the route completes `Build/Implement`, then `Backfill`, then `Archive`, while the CLI archive invocation remains an internal Archive substep

#### Scenario: A stopped suite gate keeps Build/Implement open

- **WHEN** the Step 2b suite gate stops the route
- **THEN** `Build/Implement` does not become completed and `Backfill` does not start

### Requirement: Non-clean route outcomes remain retryable and slice-scoped

Failed, cancelled, STOP-bearing, coordinator-disproved, and unrecovered outcomes SHALL leave the active route item pending, preserve earlier completed items, start no later item, and keep the selected slice retryable. Route state MUST remain conversation-only and independent for each slice.

#### Scenario: A failed route does not complete

- **WHEN** a route result is failed, cancelled, STOP-bearing, coordinator-disproved, or unrecovered
- **THEN** the active item remains pending, no later item starts, and retrying the selected slice does not change another slice's route state

### Requirement: Plan selections expose a hand-off only

A `Plan` or `Parar` selection SHALL expose no slice route. `Plan` SHALL record only the `Plan hand-off` step, SHALL complete it when the hand-off is emitted, SHALL dispatch no worker, SHALL authorize no delegated work, and SHALL inject no supervised or fast-track marker. `Parar` SHALL record no route.

#### Scenario: Plan hand-off completes without delegation

- **WHEN** the selector resolves Plan
- **THEN** it prints the hand-off, marks only `Plan hand-off` completed, and performs no delegated dispatch
