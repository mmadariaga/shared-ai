# route-owned-todo Specification

## Purpose
TBD - created by archiving change explore-deferred-route-todo. Update Purpose after archive.

## Requirements

### Requirement: Route-owned authoritative entries with no baseline

The route state SHALL hold only the chosen route steps in conversation state with no baseline evidence items. The stage state SHALL be recorded at block emission, and no list SHALL render from emission until a later route-choice reply resolves the route. Old reviewed, research, and slice-crystallization references SHALL mark, clear, or render nothing.

#### Scenario: Panel stays empty until choice resolution

- **WHEN** a crystallization turn emits its block and records the recordedList
- **THEN** no list renders during the block-emission turn, and the route steps first appear only after a later explicit route choice resolves for that slice

### Requirement: Direct Build route creates Build Implement Backfill Archive entries

A `Direct build` choice SHALL create exactly Build/Implement, Backfill, and Archive route steps in that order with Build/Implement in progress. The display label Build/Implement SHALL be a Build-route label only and SHALL never mean the sai-build composition ran.

#### Scenario: Direct Build choice initializes three-stage list

- **WHEN** the deferred choice resolves to `Direct build` for a slice
- **THEN** the route state shows Build/Implement in progress with Backfill and Archive pending

### Requirement: The Plan answer creates only a hand-off entry

A `Plan` answer SHALL create exactly one `Plan hand-off` route step and mark it completed when the hand-off is emitted. It SHALL dispatch no worker, create no Build or Archive entry, and authorize no delegated work.

#### Scenario: Plan choice completes on hand-off emission

- **WHEN** the deferred choice resolves to `Plan` for a slice
- **THEN** the route state holds only `Plan hand-off` and completes it when the hand-off emits
